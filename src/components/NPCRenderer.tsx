import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, type RootState } from '@react-three/fiber';
import { Character } from './Character';
import type { FirstPersonTelemetry } from './FirstPersonHand';
import { NPCEntity, NPCManager } from '../world/NPCManager';
import { usePlayerStore } from '../store/playerStore';
import { useSettingsStore } from '../store/settingsStore';
import { AnimalTerrainCache } from '../world/AnimalTerrainCache';
import { AdaptivePerformanceManager } from '../utils/AdaptivePerformanceManager';
import { DEVICE_PERF_PROFILE } from '../utils/deviceProfile';

let nextNpcRenderSlot = 0;
const NPC_MAX_RENDER_DIST_SQ =
  DEVICE_PERF_PROFILE.npcMaxRenderDistance * DEVICE_PERF_PROFILE.npcMaxRenderDistance;
const _npcFrustumMat = new THREE.Matrix4();
const _npcFrustum = new THREE.Frustum();
const _npcCullSphere = new THREE.Sphere(new THREE.Vector3(), 2.8);
let _npcFrameTick = 0;
let _npcFrustumTick = -1;

function ensureNpcFrustum(camera: THREE.Camera): THREE.Frustum {
  if (_npcFrustumTick !== _npcFrameTick) {
    _npcFrustumTick = _npcFrameTick;
    _npcFrustumMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _npcFrustum.setFromProjectionMatrix(_npcFrustumMat);
  }
  return _npcFrustum;
}

type NpcStepCallback = (state: RootState, delta: number) => void;
const npcStepRegistry = new Map<string, NpcStepCallback>();

function createNpcShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.22)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

type StealthMarkerKind = 'question' | 'exclamation' | 'marked' | 'sleep' | 'holdup';

const stealthSpriteTexCache: Partial<Record<StealthMarkerKind, THREE.CanvasTexture>> = {};

function getStealthMarkerTexture(kind: StealthMarkerKind): THREE.CanvasTexture {
  const cached = stealthSpriteTexCache[kind];
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 64, 64);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (kind === 'question') {
      ctx.font = 'bold 48px sans-serif';
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.lineWidth = 6;
      ctx.strokeText('?', 32, 34);
      ctx.fillStyle = '#fde68a';
      ctx.fillText('?', 32, 34);
    } else if (kind === 'exclamation') {
      ctx.font = 'bold 50px sans-serif';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 6;
      ctx.strokeText('!', 32, 34);
      ctx.fillStyle = '#ef4444';
      ctx.fillText('!', 32, 34);
    } else if (kind === 'sleep') {
      ctx.font = 'bold 28px sans-serif';
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.lineWidth = 5;
      ctx.strokeText('Zzz', 32, 34);
      ctx.fillStyle = '#93c5fd';
      ctx.fillText('Zzz', 32, 34);
    } else if (kind === 'holdup') {
      ctx.beginPath();
      ctx.moveTo(32, 10);
      ctx.lineTo(50, 48);
      ctx.lineTo(14, 48);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(32, 12);
      ctx.lineTo(50, 32);
      ctx.lineTo(32, 52);
      ctx.lineTo(14, 32);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  stealthSpriteTexCache[kind] = tex;
  return tex;
}

interface NPCCharacterInstanceProps {
  npc: NPCEntity;
  shadowTexture: THREE.Texture;
}

const NPCCharacterInstance = React.memo(function NPCCharacterInstance({
  npc,
  shadowTexture,
}: NPCCharacterInstanceProps) {
  const rootRef = useRef<THREE.Group>(null);
  const shadowRef = useRef<THREE.Mesh>(null);
  const badgeSpriteRef = useRef<THREE.Sprite>(null);
  const lastBadgeKindRef = useRef<StealthMarkerKind | ''>('');
  const npcSlotRef = useRef<number>(-1);
  if (npcSlotRef.current < 0) {
    npcSlotRef.current = nextNpcRenderSlot++;
  }
  const accumDeltaRef = useRef(0);
  const cachedGroundRef = useRef<{ x: number; z: number; groundY: number | null }>({
    x: 0,
    z: 0,
    groundY: null,
  });

  const telemetryRef = useRef<FirstPersonTelemetry>({
    pos: new THREE.Vector3(npc.x, npc.y, npc.z),
    vel: new THREE.Vector3(npc.vx, npc.vy, npc.vz),
    yaw: npc.yaw,
    pitch: npc.pitch,
    onGround: npc.onGround,
    isMoving: npc.isMoving,
    isCrouching: npc.isCrouching,
    isSprinting: npc.isSprinting,
    isFlying: false,
    isInWater: false,
    isSubmerged: false,
    isSwimmableWater: false,
    waterDepth: 0,
    waterDiveActive: false,
    waterDiveProgress: 0,
    postDiveMermaidFactor: 0,
    swingTriggerCount: npc.swingTriggerCount,
    hitImpactCount: npc.hitImpactCount,
    hitImpactStrength: npc.hitImpactStrength,
    isBlocking: npc.isBlocking,
    blockImpactCount: npc.blockImpactCount,
    parryTriggerCount: npc.parryTriggerCount,
    dodgeType: npc.dodgeType,
    dodgeProgress: npc.dodgeProgress,
    dodgeDuration: npc.dodgeDuration,
    dodgeTriggerCount: npc.dodgeTriggerCount,
    counterAttackDir: npc.counterAttackDir,
    counterAttackProgress: npc.counterAttackProgress,
    counterAttackDuration: npc.counterAttackDuration,
    counterAttackTriggerCount: npc.counterAttackTriggerCount,
    counterAttackHandMode: npc.counterAttackHandMode,
    activeExpression: npc.activeExpression,
    walkPhase: npc.walkPhase,
    walkWeight: npc.isMoving ? 1 : 0,
    localMoveX: 0,
    localMoveZ: 1,
    landingDip: 0,
    headYawRelative: npc.headYawRelative,
    cameraMode: '3rd',
    finisherRole: npc.finisherRole,
    finisherProgress: npc.finisherProgress,
    finisherVariant: npc.finisherVariant,
    ragdollActive: npc.ragdollActive,
    ragdollImpulseX: npc.ragdollImpulseX,
    ragdollImpulseZ: npc.ragdollImpulseZ,
    bloodHitsQueue: [],
    bloodResetCount: npc.bloodResetCount,
    sampleGroundY: (wx: number, wz: number, curY: number) =>
      AnimalTerrainCache.getInstance().resolveSafeGroundY(wx, wz, curY) ?? curY,
  });

  useEffect(() => {
    const npcId = npc.id;
    const stepFn: NpcStepCallback = (state, delta) => {
      const live = NPCManager.getInstance().getNPCById(npcId);
      if (!live || !rootRef.current) return;

      const camPos = state.camera.position;
      const dxCam = live.x - camPos.x;
      const dyCam = live.y - camPos.y;
      const dzCam = live.z - camPos.z;
      const distSq = dxCam * dxCam + dyCam * dyCam + dzCam * dzCam;
      const isCritical =
        Boolean(live.combatTargetId) ||
        live.ragdollActive ||
        live.dodgeProgress > 0 ||
        live.counterAttackProgress > 0 ||
        Boolean(live.finisherRole && live.finisherRole !== 'none') ||
        live.alertState !== 'calm' ||
        live.isMarked;

      const adaptiveEntityScale = Math.max(
        0.45,
        Math.min(1.0, AdaptivePerformanceManager.visualState.maxSecondaryEntitiesScale ?? 1.0)
      );
      const effectiveNpcMaxDistSq = NPC_MAX_RENDER_DIST_SQ * adaptiveEntityScale * adaptiveEntityScale;
      if (!isCritical && distSq > effectiveNpcMaxDistSq) {
        if (rootRef.current.visible) rootRef.current.visible = false;
        if (shadowRef.current && shadowRef.current.visible) shadowRef.current.visible = false;
        if (badgeSpriteRef.current && badgeSpriteRef.current.visible) badgeSpriteRef.current.visible = false;
        accumDeltaRef.current = Math.min(0.25, accumDeltaRef.current + delta);
        return;
      }

      if (!isCritical && distSq > 64) {
        _npcCullSphere.center.set(live.x, live.y + 1.0, live.z);
        if (!ensureNpcFrustum(state.camera).intersectsSphere(_npcCullSphere)) {
          if (rootRef.current.visible) rootRef.current.visible = false;
          if (shadowRef.current && shadowRef.current.visible) shadowRef.current.visible = false;
          accumDeltaRef.current = Math.min(0.25, accumDeltaRef.current + delta);
          return;
        }
      }

      if (!rootRef.current.visible) rootRef.current.visible = true;
      rootRef.current.position.set(live.x, live.y, live.z);
      rootRef.current.rotation.set(0, live.yaw, 0);

      const stride = AdaptivePerformanceManager.resolveEntityUpdateStride(
        npcSlotRef.current,
        distSq,
        distSq < 64 * 64,
        isCritical
      );
      if (stride === 0) {
        accumDeltaRef.current = Math.min(0.25, accumDeltaRef.current + delta);
        return;
      }
      const stepDelta = Math.min(0.25, accumDeltaRef.current + delta);
      accumDeltaRef.current = 0;

      if (shadowRef.current) {
        if (live.ragdollActive) {
          shadowRef.current.visible = false;
        } else {
          const cg = cachedGroundRef.current;
          const dxG = live.x - cg.x;
          const dzG = live.z - cg.z;
          let groundY = cg.groundY;
          if (groundY === null || !live.onGround || dxG * dxG + dzG * dzG > 0.015) {
            groundY = AnimalTerrainCache.getInstance().resolveSafeGroundY(live.x, live.z, live.y) ?? live.y;
            cg.x = live.x;
            cg.z = live.z;
            cg.groundY = groundY;
          }
          const dist = Math.max(0, live.y - groundY);
          if (dist < 3.5) {
            shadowRef.current.visible = true;
            shadowRef.current.position.set(live.x, groundY + 0.02, live.z);
            const s = THREE.MathUtils.lerp(0.9, 1.35, dist / 3.5);
            shadowRef.current.scale.set(s, s, 1);
          } else {
            shadowRef.current.visible = false;
          }
        }
      }

      const t = telemetryRef.current;
      t.pos.set(live.x, live.y, live.z);
      t.vel.set(live.vx, live.vy, live.vz);
      t.yaw = live.yaw;
      t.charYaw = live.yaw;
      t.pitch = live.pitch;
      t.headYawRelative = live.headYawRelative;
      t.onGround = live.onGround;
      t.isMoving = live.isMoving;
      t.isSprinting = live.isSprinting;
      t.isCrouching = live.isCrouching;
      t.walkPhase = live.walkPhase;
      t.walkWeight = live.isMoving ? 1 : 0;
      const hSpd = Math.hypot(live.vx, live.vz);
      if (live.isMoving && hSpd > 0.08) {
        const fwdX = Math.sin(live.yaw);
        const fwdZ = Math.cos(live.yaw);
        const rightX = -Math.cos(live.yaw);
        const rightZ = Math.sin(live.yaw);
        t.localMoveZ = THREE.MathUtils.clamp((live.vx * fwdX + live.vz * fwdZ) / hSpd, -1, 1);
        t.localMoveX = THREE.MathUtils.clamp((live.vx * rightX + live.vz * rightZ) / hSpd, -1, 1);
      } else {
        t.localMoveZ = 1;
        t.localMoveX = 0;
      }
      t.cameraMode = '3rd';
      t.swingTriggerCount = live.swingTriggerCount;
      t.hitImpactCount = live.hitImpactCount;
      t.hitImpactStrength = live.hitImpactStrength;
      t.isBlocking = live.isBlocking;
      t.inCombat = Boolean(live.combatTargetId);
      t.blockImpactCount = live.blockImpactCount;
      t.parryTriggerCount = live.parryTriggerCount;
      t.dodgeType = live.dodgeType;
      t.dodgeProgress = live.dodgeProgress;
      t.dodgeDuration = live.dodgeDuration;
      t.dodgeTriggerCount = live.dodgeTriggerCount;
      t.counterAttackDir = live.counterAttackDir;
      t.counterAttackProgress = live.counterAttackProgress;
      t.counterAttackDuration = live.counterAttackDuration;
      t.counterAttackTriggerCount = live.counterAttackTriggerCount;
      t.counterAttackHandMode = live.counterAttackHandMode;
      t.activeExpression = live.activeExpression;
      t.finisherRole = live.finisherRole;
      t.finisherProgress = live.finisherProgress;
      t.finisherVariant = live.finisherVariant;
      t.ragdollActive = live.ragdollActive;
      t.ragdollImpulseX = live.ragdollImpulseX;
      t.ragdollImpulseZ = live.ragdollImpulseZ;
      t.isUnconscious = live.alertState === 'unconscious';
      t.isHeldUp = live.alertState === 'held_up';
      t.bloodResetCount = live.bloodResetCount;
      if (!t.bloodHitsQueue) t.bloodHitsQueue = [];
      while (live.pendingBloodHits.length > 0) {
        t.bloodHitsQueue.push(live.pendingBloodHits.shift()!);
      }

      const badge = badgeSpriteRef.current;
      if (badge) {
        let desiredKind: StealthMarkerKind | '' = '';
        if (!live.isDead && live.finisherRole === 'none') {
          if (live.alertState === 'combat') desiredKind = 'exclamation';
          else if (live.alertState === 'suspicious' || live.alertState === 'investigating') desiredKind = 'question';
          else if (live.alertState === 'unconscious') desiredKind = 'sleep';
          else if (live.alertState === 'held_up') desiredKind = 'holdup';
          else if (live.isMarked) desiredKind = 'marked';
        }
        if (!desiredKind || distSq > 4900) {
          if (badge.visible) badge.visible = false;
        } else {
          if (!badge.visible) badge.visible = true;
          if (lastBadgeKindRef.current !== desiredKind) {
            lastBadgeKindRef.current = desiredKind;
            const mat = badge.material as THREE.SpriteMaterial;
            mat.map = getStealthMarkerTexture(desiredKind);
            mat.depthTest = !live.isMarked && desiredKind !== 'exclamation';
            mat.needsUpdate = true;
          }
          const yOff = live.alertState === 'unconscious' ? 0.85 : 2.18;
          const bob = desiredKind === 'sleep' ? Math.sin(state.clock.elapsedTime * 2.2) * 0.06 : 0;
          badge.position.set(live.x, live.y + yOff + bob, live.z);
          const sScale = desiredKind === 'marked' ? 0.34 : 0.44;
          badge.scale.set(sScale, sScale, 1);
        }
      }

      t.stepCharacter?.(state, stepDelta);
    };

    npcStepRegistry.set(npcId, stepFn);
    return () => {
      npcStepRegistry.delete(npcId);
    };
  }, [npc.id]);

  return (
    <>
      <group
        ref={rootRef}
        position={[npc.x, npc.y, npc.z]}
        rotation={[0, npc.yaw, 0]}
      >
        <Character
          isNpc
          isMoving={false}
          isCrouching={false}
          selectedBlock={npc.selectedBlock}
          equippedTools={npc.equippedTools}
          equippedHolsters={npc.equippedHolsters}
          equippedArmor={npc.equippedArmor}
          swordUnsheatheTrigger={npc.swordUnsheatheTrigger}
          appearanceOverride={npc.appearance}
          expressionOverride={npc.expressionOverride}
          telemetryRef={telemetryRef}
        />
      </group>
      <mesh
        ref={shadowRef}
        position={[npc.x, npc.y + 0.02, npc.z]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={2}
      >
        <planeGeometry args={[0.95, 0.95]} />
        <meshBasicMaterial
          map={shadowTexture}
          transparent
          depthWrite={false}
          opacity={0.42}
        />
      </mesh>
      <sprite ref={badgeSpriteRef} visible={false} renderOrder={9}>
        <spriteMaterial transparent depthWrite={false} />
      </sprite>
    </>
  );
});

function didNpcVisualPropsChange(a: NPCEntity, b: NPCEntity): boolean {
  return (
    a.id !== b.id ||
    a.selectedBlock !== b.selectedBlock ||
    a.swordUnsheatheTrigger !== b.swordUnsheatheTrigger ||
    a.expressionOverride !== b.expressionOverride ||
    a.appearance !== b.appearance ||
    a.equippedTools !== b.equippedTools ||
    a.equippedHolsters !== b.equippedHolsters ||
    a.equippedArmor !== b.equippedArmor
  );
}

export function NPCRenderer() {
  const maxEntities = useSettingsStore((s) => s.maxEntities);
  const [npcSnapshot, setNpcSnapshot] = useState<NPCEntity[]>(() =>
    NPCManager.getInstance()
      .getAllNPCs()
      .map((n) => ({ ...n }))
  );

  const shadowTexture = useMemo(() => createNpcShadowTexture(), []);

  useEffect(() => {
    const sync = () => {
      const liveList = NPCManager.getInstance().getAllNPCs();
      setNpcSnapshot((prev) => {
        if (prev.length === liveList.length) {
          let anyVisualChanged = false;
          for (let i = 0; i < liveList.length; i++) {
            if (didNpcVisualPropsChange(prev[i], liveList[i])) {
              anyVisualChanged = true;
              break;
            }
          }
          if (!anyVisualChanged) return prev;
        }

        const prevById = new Map<string, NPCEntity>();
        for (let i = 0; i < prev.length; i++) {
          prevById.set(prev[i].id, prev[i]);
        }
        return liveList.map((live) => {
          const existing = prevById.get(live.id);
          if (existing && !didNpcVisualPropsChange(existing, live)) {
            return existing;
          }
          return { ...live };
        });
      });
    };
    sync();
    return NPCManager.getInstance().subscribe(sync);
  }, []);

  useEffect(() => {
    return () => {
      shadowTexture.dispose();
    };
  }, [shadowTexture]);

  useFrame((state, delta) => {
    if (useSettingsStore.getState().maxEntities <= 0) return;
    _npcFrameTick++;
    const playerPos = usePlayerStore.getState().playerPosition;
    NPCManager.getInstance().update(delta, playerPos);
    npcStepRegistry.forEach((step) => {
      step(state, delta);
    });
  });

  if (maxEntities <= 0 || npcSnapshot.length === 0) return null;

  return (
    <group name="npc-world-layer">
      {npcSnapshot.map((npc) => (
        <NPCCharacterInstance
          key={npc.id}
          npc={npc}
          shadowTexture={shadowTexture}
        />
      ))}
    </group>
  );
}
