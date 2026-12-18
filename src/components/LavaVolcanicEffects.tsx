import React, { useMemo, useRef, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useWorldStore } from '../store/worldStore';
import { usePlayerStore } from '../store/playerStore';
import { IS_MOBILE_DEVICE } from '../utils/deviceProfile';
import { getProceduralBlockType, getBedrockZeroInternalY, MIN_WORLD_Y } from '../world/procedural';
import { INFERNO_CONFIG, sampleInfernoColumn, getMiniVolcanoCellCandidate } from '../world/inferno';
import { BlockType, isLavaBlock, isSulfurLiquidBlock, isSolidCollidableBlock, getBlockId } from '../world/BlockRegistry';
import { ModifiedBlocksIndex } from '../world/ModifiedBlocksIndex';
import {
  acquireSharedSmokeNoiseTexture,
  acquireSharedSmokePlaneGeometry,
  createRealSmokeMaterial,
  getSharedSmokePlaneGeometry,
  hideSmokeParticleInstance,
  releaseSharedSmokeNoiseTexture,
  releaseSharedSmokePlaneGeometry,
  writeSmokeParticleInstance,
} from '../utils/realSmokeShader';
import { PerformanceProfiler } from '../utils/PerformanceProfiler';
import { AdaptivePerformanceManager } from '../utils/AdaptivePerformanceManager';
import {
  MAX_LAVA_FRAGMENTS,
  MAX_SMOKE_PUFFS,
  MAX_ACTIVE_SURFACES,
  MAX_CONCURRENT_GEYSERS,
  MAX_MINI_VOLCANO_VENTS,
  MAX_CONCURRENT_MINI_GEYSERS,
  type LavaSurfacePoint,
  type MiniVolcanoVent,
  type LavaFragment,
  type GeyserSmokePuff,
  type ActiveGeyser,
  COLOR_WHITE_HOT,
  TEMP_COLOR,
  SMOKE_DARKEST,
  SMOKE_MID_DARK,
  SMOKE_CHARCOAL,
  SULFUR_SMOKE_DARK,
  SULFUR_SMOKE_MID,
  SULFUR_SMOKE_LIGHT,
  MINI_VOLC_SMOKE_DARK,
  MINI_VOLC_SMOKE_MID,
  MINI_VOLC_SMOKE_LIGHT,
  computeMiniVolcanoCraterInfo,
  computeCoolingFragmentColor,
} from './volcanic/LavaVolcanicHelpers';

let _exportedVolcanicParticleCount = 0;
export function getActiveVolcanicParticleCount(): number {
  return _exportedVolcanicParticleCount;
}

const _fluidInfoScratch = { height: 0, isSulfur: false };
const _aboveInfoScratch = { height: 0, isSulfur: false };

export const LavaVolcanicEffects: React.FC = () => {
  const fragmentMeshRef = useRef<THREE.InstancedMesh>(null);
  const smokeMeshRef = useRef<THREE.InstancedMesh>(null);

  const dummyObj = useMemo(() => new THREE.Object3D(), []);
  const zeroMatrix = useMemo(() => {
    const m = new THREE.Matrix4();
    m.makeScale(0, 0, 0);
    return m;
  }, []);

  // Pool of jumping & cooling lava fragments
  const fragments = useRef<LavaFragment[]>([]);
  const nextFragmentIdx = useRef(0);
  const activeFragmentCount = useRef(0);

  // Pool of dense, opaque dark-gray geyser smoke puffs
  const smokePuffs = useRef<GeyserSmokePuff[]>([]);
  const nextSmokeIdx = useRef(0);
  const activeSmokeCount = useRef(0);

  // Discovered active lava surfaces near the player
  const lavaSurfaces = useRef<LavaSurfacePoint[]>([]);
  const surfaceWriteIdx = useRef(0);

  // Discovered Mini Volcanoes near the player (continuous smoke + procedural gray smoke geysers)
  const miniVolcanoVents = useRef<MiniVolcanoVent[]>([]);
  const miniVolcCellCursor = useRef(0);
  const miniVolcModScanAcc = useRef(0);
  const miniVolcInfernoScanAcc = useRef(0);

  // Active volcanic geysers
  const geysers = useRef<ActiveGeyser[]>([]);
  const nextGeyserCooldown = useRef(1.2);
  const ambientSpawnAccum = useRef(0);
  const scanAngleRef = useRef(0);

  if (fragments.current.length === 0) {
    for (let i = 0; i < MAX_LAVA_FRAGMENTS; i++) {
      fragments.current.push({
        active: false,
        px: 0,
        py: 0,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        vrz: 0,
        sx: 0.14,
        sy: 0.14,
        sz: 0.14,
        age: 0,
        maxAge: 1,
        floorY: 0,
        isGeyserJet: false,
        isSulfur: false,
        isBubblePop: false,
      });
    }
  }

  if (smokePuffs.current.length === 0) {
    for (let i = 0; i < MAX_SMOKE_PUFFS; i++) {
      smokePuffs.current.push({
        active: false,
        px: 0,
        py: 0,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rotRad: 0,
        vRot: 0,
        baseScale: 0.85,
        maxScale: 2.25,
        age: 0,
        maxAge: 3.5,
        shade: 0.5,
        seed: i * 1.37,
        isSulfur: false,
        isGeyserPlume: true,
        isMiniVolcano: false,
        volumeOpacity: 1.0,
      });
    }
  }

  if (geysers.current.length === 0) {
    for (let i = 0; i < MAX_CONCURRENT_GEYSERS; i++) {
      geysers.current.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        age: 0,
        duration: 2.5,
        targetHeight: 8.0,
        jetVelocity: 12.0,
        intensity: 1.0,
        emitAccum: 0,
        smokeAccum: 0,
        isSulfur: false,
      });
    }
  }

  const unitBoxGeo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const smokePlaneGeo = useMemo(() => getSharedSmokePlaneGeometry(), []);

  // Unlit material for lava & sulfur liquid fragments so incandescent/boiling colors glow vividly
  const fragmentMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        toneMapped: false,
      }),
    []
  );

  // GPU-accelerated volumetric real smoke shader material (1 draw call, 2-triangle billboards, zero CPU matrix math)
  const smokeMat = useMemo(() => createRealSmokeMaterial(), []);

  useEffect(() => {
    acquireSharedSmokePlaneGeometry();
    acquireSharedSmokeNoiseTexture();
    if (fragmentMeshRef.current) {
      for (let i = 0; i < MAX_LAVA_FRAGMENTS; i++) {
        fragmentMeshRef.current.setMatrixAt(i, zeroMatrix);
        fragmentMeshRef.current.setColorAt(i, COLOR_WHITE_HOT);
      }
      fragmentMeshRef.current.instanceMatrix.needsUpdate = true;
      if (fragmentMeshRef.current.instanceColor) {
        fragmentMeshRef.current.instanceColor.needsUpdate = true;
      }
    }
    if (smokeMeshRef.current) {
      const sMatArr = smokeMeshRef.current.instanceMatrix.array as Float32Array;
      for (let i = 0; i < MAX_SMOKE_PUFFS; i++) {
        hideSmokeParticleInstance(sMatArr, i);
      }
      smokeMeshRef.current.instanceMatrix.needsUpdate = true;
    }
    const fBytes = fragmentMeshRef.current?.instanceMatrix?.array?.byteLength ?? MAX_LAVA_FRAGMENTS * 64;
    const sBytes = smokeMeshRef.current?.instanceMatrix?.array?.byteLength ?? MAX_SMOKE_PUFFS * 64;
    const boxPosBytes = unitBoxGeo.getAttribute('position')?.array?.byteLength ?? 0;
    PerformanceProfiler.setMemoryBufferBytes('lava_volcanic_buffers', 'particleBuffers', fBytes + sBytes + boxPosBytes);
    PerformanceProfiler.recordResourceCreated('geometries', 1);
    return () => {
      PerformanceProfiler.removeMemoryBufferEntry('lava_volcanic_buffers');
      PerformanceProfiler.recordResourceDisposed('geometries', 1);
      PerformanceProfiler.setParticleCounts({ volcanicParticles: 0 });
      unitBoxGeo.dispose();
      fragmentMat.dispose();
      smokeMat.dispose();
      releaseSharedSmokeNoiseTexture();
      releaseSharedSmokePlaneGeometry();
    };
  }, [zeroMatrix, unitBoxGeo, fragmentMat, smokeMat]);

  const spawnLavaFragment = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    sx: number,
    sy: number,
    sz: number,
    maxAge: number,
    floorY: number,
    isGeyserJet: boolean,
    isSulfur: boolean = false,
    isBubblePop: boolean = false
  ) => {
    let slotIdx: number;
    if (activeFragmentCount.current < MAX_LAVA_FRAGMENTS) {
      slotIdx = activeFragmentCount.current++;
    } else {
      slotIdx = nextFragmentIdx.current;
      nextFragmentIdx.current = (nextFragmentIdx.current + 1) % MAX_LAVA_FRAGMENTS;
    }
    const f = fragments.current[slotIdx];
    f.active = true;
    f.px = x;
    f.py = y;
    f.pz = z;
    f.vx = vx;
    f.vy = vy;
    f.vz = vz;
    f.rx = Math.random() * Math.PI * 2;
    f.ry = Math.random() * Math.PI * 2;
    f.rz = Math.random() * Math.PI * 2;
    f.vrx = isBubblePop ? (Math.random() - 0.5) * 4.5 : (Math.random() - 0.5) * 11.0;
    f.vry = isBubblePop ? (Math.random() - 0.5) * 4.5 : (Math.random() - 0.5) * 11.0;
    f.vrz = isBubblePop ? (Math.random() - 0.5) * 4.5 : (Math.random() - 0.5) * 11.0;
    f.sx = sx;
    f.sy = sy;
    f.sz = sz;
    f.age = 0;
    f.maxAge = maxAge;
    f.floorY = floorY;
    f.isGeyserJet = isGeyserJet;
    f.isSulfur = isSulfur;
    f.isBubblePop = isBubblePop;
  };

  const spawnSmokePuff = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    baseScale: number,
    maxScale: number,
    maxAge: number,
    isSulfur: boolean = false,
    isGeyserPlume: boolean = true,
    isMiniVolcano: boolean = false,
    volumeOpacity: number = 1.0
  ) => {
    let slotIdx: number;
    if (activeSmokeCount.current < MAX_SMOKE_PUFFS) {
      slotIdx = activeSmokeCount.current++;
    } else {
      slotIdx = nextSmokeIdx.current;
      nextSmokeIdx.current = (nextSmokeIdx.current + 1) % MAX_SMOKE_PUFFS;
    }
    const s = smokePuffs.current[slotIdx];
    s.active = true;
    s.px = x;
    s.py = y;
    s.pz = z;
    s.vx = vx;
    s.vy = vy;
    s.vz = vz;
    s.rotRad = Math.random() * Math.PI * 2;
    s.vRot = (Math.random() - 0.5) * 0.95;
    s.baseScale = baseScale;
    s.maxScale = maxScale;
    s.age = 0;
    s.maxAge = maxAge;
    s.shade = Math.random();
    s.seed = Math.random() * 100.0;
    s.isSulfur = isSulfur;
    s.isGeyserPlume = isGeyserPlume;
    s.isMiniVolcano = isMiniVolcano;
    s.volumeOpacity = volumeOpacity;
  };

  const worldId = useWorldStore(s => s.currentWorld?.id);
  const volcanicVersion = useWorldStore(s => s.modifiedVolcanicVersion);
  const { modMiniVolcanoes, modFluidBlocks } = useMemo(() => {
    const mods = useWorldStore.getState().currentWorld?.modifiedBlocks;
    return ModifiedBlocksIndex.getVolcanicLists(worldId, mods);
  }, [worldId, volcanicVersion]);

  useFrame(({ clock }, rawDelta) => {
    const volcFrameT0 = performance.now();
    const fMesh = fragmentMeshRef.current;
    const sMesh = smokeMeshRef.current;
    if (!fMesh || !sMesh) return;

    const worldState = useWorldStore.getState();
    const playerPos = usePlayerStore.getState().playerPosition;
    const bedrockZeroY = getBedrockZeroInternalY();
    const inInferno = playerPos.y < bedrockZeroY;
    const cm = (window as any).chunkManager;
    const hasOverworldDynamicLava = Boolean(cm && cm.activeLavaChunks && cm.activeLavaChunks.size > 0);

    _exportedVolcanicParticleCount = activeFragmentCount.current + activeSmokeCount.current;
    PerformanceProfiler.setParticleCounts({ volcanicParticles: _exportedVolcanicParticleCount });
    if (
      !inInferno &&
      !hasOverworldDynamicLava &&
      modFluidBlocks.length === 0 &&
      modMiniVolcanoes.length === 0 &&
      lavaSurfaces.current.length === 0 &&
      miniVolcanoVents.current.length === 0 &&
      activeFragmentCount.current === 0 &&
      activeSmokeCount.current === 0
    ) {
      if (fMesh.visible || fMesh.count !== 0) {
        fMesh.count = 0;
        fMesh.visible = false;
      }
      if (sMesh.visible || sMesh.count !== 0) {
        sMesh.count = 0;
        sMesh.visible = false;
      }
      PerformanceProfiler.accumulateStage('particleUpdatesMs', performance.now() - volcFrameT0);
      return;
    }

    const dt = Math.min(rawDelta, 0.05);
    const elapsedTime = clock.getElapsedTime();
    const mods = worldState.currentWorld?.modifiedBlocks;

    const getBlockAt = (bx: number, by: number, bz: number): number => {
      if (by <= MIN_WORLD_Y || by === bedrockZeroY) return 1;
      if (mods) {
        const m = ModifiedBlocksIndex.getBlockValueFast(worldId, mods, bx, by, bz);
        if (m !== undefined) return typeof m === 'number' ? m : getBlockId(m);
      }
      return getProceduralBlockType(bx, by, bz);
    };

    const fillFluidSurfaceInfoAt = (
      bx: number,
      by: number,
      bz: number,
      out: { height: number; isSulfur: boolean }
    ): { height: number; isSulfur: boolean } => {
      const blk = getBlockAt(bx, by, bz);
      if (isSulfurLiquidBlock(blk)) {
        out.height = 0.9375;
        out.isSulfur = true;
        return out;
      }
      if (cm && typeof cm.getLavaLayers === 'function') {
        const layers = cm.getLavaLayers(bx, by, bz);
        if (layers > 0) {
          out.height = Math.max(0.1875, Math.min(0.9375, layers / 16));
          out.isSulfur = false;
          return out;
        }
      }
      if (isLavaBlock(blk)) {
        out.height = 0.9375;
        out.isSulfur = false;
        return out;
      }
      out.height = 0;
      out.isSulfur = false;
      return out;
    };

    const getFluidSurfaceInfoAt = (bx: number, by: number, bz: number) =>
      fillFluidSurfaceInfoAt(bx, by, bz, _fluidInfoScratch);

    // 1. Incrementally scan nearby columns to maintain a fresh ring buffer of open lava & sulfur liquid surfaces
    const pxInt = Math.floor(playerPos.x);
    const pyInt = Math.floor(playerPos.y);
    const pzInt = Math.floor(playerPos.z);
    const skullLakeWy = bedrockZeroY + INFERNO_CONFIG.SKULL_FORTRESS.baseDisplayY;
    const oceanLavaWy = bedrockZeroY + INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y;

    const volcT0 = performance.now();
    const maxVolcDist = AdaptivePerformanceManager.visualState.volcanicSecondaryDistanceMeters;
    const maxVolcDistSq = maxVolcDist * maxVolcDist;

    // Prune surfaces that are too far or no longer open fluid
    const surfaces = lavaSurfaces.current;
    for (let i = surfaces.length - 1; i >= 0; i--) {
      const sp = surfaces[i];
      const dx = sp.x - playerPos.x;
      const dz = sp.z - playerPos.z;
      if (dx * dx + dz * dz > maxVolcDistSq) {
        surfaces.splice(i, 1);
      }
    }

    const tryRegisterFluidSurface = (wx: number, wy: number, wz: number): boolean => {
      const info = fillFluidSurfaceInfoAt(wx, wy, wz, _fluidInfoScratch);
      if (info.height <= 0) return false;
      const aboveInfo = fillFluidSurfaceInfoAt(wx, wy + 1, wz, _aboveInfoScratch);
      const aboveBlk = getBlockAt(wx, wy + 1, wz);
      if (aboveInfo.height === 0 && !isSolidCollidableBlock(aboveBlk)) {
        const surfaceY = wy + info.height;
        for (let k = 0; k < surfaces.length; k++) {
          if (surfaces[k].x === wx && surfaces[k].y === wy && surfaces[k].z === wz) {
            surfaces[k].surfaceY = surfaceY;
            surfaces[k].isSulfur = info.isSulfur;
            return true;
          }
        }
        if (surfaces.length < MAX_ACTIVE_SURFACES) {
          surfaces.push({ x: wx, y: wy, z: wz, surfaceY, isSulfur: info.isSulfur });
        } else {
          const idx = surfaceWriteIdx.current % MAX_ACTIVE_SURFACES;
          surfaceWriteIdx.current++;
          surfaces[idx] = { x: wx, y: wy, z: wz, surfaceY, isSulfur: info.isSulfur };
        }
        return true;
      }
      return false;
    };

    if (inInferno) {
      const dxSkull = playerPos.x;
      const dzSkull = playerPos.z + 42;
      const nearSkullFortress = dxSkull * dxSkull + dzSkull * dzSkull < 220 * 220;
      // Fast O(1) column-guided surface discovery in Inferno (avoids 42-step vertical 3D voxel loop)
      for (let sample = 0; sample < 12; sample++) {
        scanAngleRef.current = (scanAngleRef.current + 1.61803398875 * Math.PI * 2) % (Math.PI * 2);
        const isSkullSample = sample >= 9 && nearSkullFortress;
        const radius = isSkullSample
          ? 28.0 + Math.random() * 82.0
          : sample < 4
          ? 1.0 + Math.random() * 18.0
          : 2.0 + Math.pow(Math.random(), 0.7) * 68.0;
        const centerX = isSkullSample ? 0 : pxInt;
        const centerZ = isSkullSample ? -41 : pzInt;
        const wx = centerX + Math.round(Math.cos(scanAngleRef.current) * radius);
        const wz = centerZ + Math.round(Math.sin(scanAngleRef.current) * radius);

        const col = sampleInfernoColumn(wx, wz);
        let foundLocal = false;

        if (col.hasIsland) {
          const surfWy = bedrockZeroY + col.floorSurfaceDisplayY;
          if (Math.abs(surfWy - pyInt) <= 36) {
            if (
              tryRegisterFluidSurface(wx, surfWy, wz) ||
              tryRegisterFluidSurface(wx, surfWy - 1, wz) ||
              tryRegisterFluidSurface(wx, surfWy + 1, wz)
            ) {
              foundLocal = true;
            }
          }
          if (!foundLocal && col.hasUpperIsland && col.upperFloorSurfaceDisplayY !== undefined) {
            const upWy = bedrockZeroY + col.upperFloorSurfaceDisplayY;
            if (Math.abs(upWy - pyInt) <= 36) {
              if (
                tryRegisterFluidSurface(wx, upWy, wz) ||
                tryRegisterFluidSurface(wx, upWy - 1, wz) ||
                tryRegisterFluidSurface(wx, upWy + 1, wz)
              ) {
                foundLocal = true;
              }
            }
          }
        }
        if (foundLocal) continue;

        if (Math.abs(wx) <= 122 && wz >= -146 && wz <= 64) {
          if (tryRegisterFluidSurface(wx, skullLakeWy, wz)) {
            continue;
          }
        }
        if (Math.abs(pyInt - oceanLavaWy) <= 95) {
          tryRegisterFluidSurface(wx, oceanLavaWy, wz);
        }
      }
    } else if (hasOverworldDynamicLava || modFluidBlocks.length > 0) {
      for (let i = 0; i < modFluidBlocks.length; i++) {
        const fb = modFluidBlocks[i];
        if ((fb.x - playerPos.x) * (fb.x - playerPos.x) + (fb.z - playerPos.z) * (fb.z - playerPos.z) <= 84 * 84) {
          tryRegisterFluidSurface(fb.x, fb.y, fb.z);
        }
      }
    }

    // 2. Spawn ambient jumping lava fragments OR unstable bursting sulfur bubbles & splashes
    if (surfaces.length > 0) {
      const spawnRate = Math.min(46.0, 7.5 + surfaces.length * 0.52);
      ambientSpawnAccum.current += dt * spawnRate;

      while (ambientSpawnAccum.current >= 1.0) {
        ambientSpawnAccum.current -= 1.0;
        const surf = surfaces[Math.floor(Math.random() * surfaces.length)];

        // Verify surface is still open fluid before emitting
        const curInfo = getFluidSurfaceInfoAt(surf.x, surf.y, surf.z);
        if (curInfo.height <= 0) continue;

        const emitX = surf.x + 0.15 + Math.random() * 0.7;
        const emitY = surf.y + curInfo.height + 0.03;
        const emitZ = surf.z + 0.15 + Math.random() * 0.7;

        if (curInfo.isSulfur) {
          // Sulfur Liquid: Swelling & Bursting Bubbles (bolhas estourando) + unstable liquid droplets
          const isDomeBubble = Math.random() < 0.45;
          if (isDomeBubble) {
            // Swelling surface bubble dome that pops into small droplets
            const bSize = 0.16 + Math.random() * 0.16;
            spawnLavaFragment(
              emitX,
              emitY + 0.02,
              emitZ,
              (Math.random() - 0.5) * 0.25,
              0.85 + Math.random() * 0.75,
              (Math.random() - 0.5) * 0.25,
              bSize,
              bSize * 0.72,
              bSize,
              0.32 + Math.random() * 0.22,
              surf.y + curInfo.height,
              false,
              true,
              true
            );
            // Bursting spatter droplets shooting outward from the popped bubble + wisp of sulfurous steam
            for (let d = 0; d < 2; d++) {
              const ang = Math.random() * Math.PI * 2;
              const spd = 0.55 + Math.random() * 1.45;
              const dropSz = 0.065 + Math.random() * 0.075;
              spawnLavaFragment(
                emitX,
                emitY + 0.05,
                emitZ,
                Math.cos(ang) * spd,
                1.9 + Math.random() * 2.6,
                Math.sin(ang) * spd,
                dropSz,
                dropSz,
                dropSz,
                0.48 + Math.random() * 0.35,
                surf.y + curInfo.height,
                false,
                true,
                false
              );
            }
            if (Math.random() < 0.42) {
              spawnSmokePuff(
                emitX,
                emitY + 0.16,
                emitZ,
                (Math.random() - 0.5) * 0.28,
                0.85 + Math.random() * 0.75,
                (Math.random() - 0.5) * 0.28,
                0.48 + Math.random() * 0.26,
                1.25 + Math.random() * 0.55,
                1.5 + Math.random() * 0.9,
                true,
                false
              );
            }
          } else {
            // Unstable leaping sulfur droplet splash
            const jumpSpeedY = 2.2 + Math.pow(Math.random(), 0.65) * 4.2;
            const horizAngle = Math.random() * Math.PI * 2;
            const horizSpeed = 0.3 + Math.random() * 1.45;
            const baseSize = 0.075 + Math.random() * 0.105;
            spawnLavaFragment(
              emitX,
              emitY,
              emitZ,
              Math.cos(horizAngle) * horizSpeed,
              jumpSpeedY,
              Math.sin(horizAngle) * horizSpeed,
              baseSize * (0.8 + Math.random() * 0.4),
              baseSize * (0.8 + Math.random() * 0.5),
              baseSize * (0.8 + Math.random() * 0.4),
              0.55 + (jumpSpeedY / 7.0) * 0.65,
              surf.y + curInfo.height,
              false,
              true,
              false
            );
          }
        } else {
          // Parabolic jump velocity: lava fragments leap up and arc back down as they cool
          const jumpSpeedY = 2.6 + Math.pow(Math.random(), 0.65) * 4.8;
          const horizAngle = Math.random() * Math.PI * 2;
          const horizSpeed = 0.35 + Math.random() * 1.65;
          const vx = Math.cos(horizAngle) * horizSpeed;
          const vz = Math.sin(horizAngle) * horizSpeed;

          const baseSize = 0.085 + Math.random() * 0.115;
          const sx = baseSize * (0.75 + Math.random() * 0.55);
          const sy = baseSize * (0.75 + Math.random() * 0.55);
          const sz = baseSize * (0.75 + Math.random() * 0.55);
          const maxAge = 0.65 + (jumpSpeedY / 7.4) * 0.75;

          spawnLavaFragment(
            emitX,
            emitY,
            emitZ,
            vx,
            jumpSpeedY,
            vz,
            sx,
            sy,
            sz,
            maxAge,
            surf.y + curHOrDefault(curInfo.height),
            false,
            false,
            false
          );
        }
      }
    }

    // 3. Trigger Volcanic & Sulfur Geysers (elevating smoke + unstable sulfur liquid or lava upward)
    if (surfaces.length >= 1) {
      nextGeyserCooldown.current -= dt;
      if (nextGeyserCooldown.current <= 0) {
        let freeGeyser: ActiveGeyser | null = null;
        for (let i = 0; i < MAX_CONCURRENT_GEYSERS; i++) {
          if (!geysers.current[i].active) {
            freeGeyser = geysers.current[i];
            break;
          }
        }

        if (freeGeyser) {
          const surf = surfaces[Math.floor(Math.random() * surfaces.length)];
          const curInfo = getFluidSurfaceInfoAt(surf.x, surf.y, surf.z);
          if (curInfo.height > 0) {
            const tierRoll = Math.random();
            let targetHeight: number;
            let duration: number;
            let intensity: number;

            if (tierRoll < 0.35) {
              targetHeight = 4.2 + Math.random() * 2.5;
              duration = 1.7 + Math.random() * 0.7;
              intensity = 0.85;
            } else if (tierRoll < 0.75) {
              targetHeight = 7.2 + Math.random() * 4.5;
              duration = 2.4 + Math.random() * 0.9;
              intensity = 1.15;
            } else {
              targetHeight = 12.0 + Math.random() * 5.5;
              duration = 3.0 + Math.random() * 1.2;
              intensity = 1.48;
            }

            // Kinematics: v = sqrt(2 * g * h) with gravity = 15.0
            const jetVelocity = Math.sqrt(2.0 * 15.0 * targetHeight);

            freeGeyser.active = true;
            freeGeyser.x = surf.x + 0.5;
            freeGeyser.y = surf.y + curInfo.height;
            freeGeyser.z = surf.z + 0.5;
            freeGeyser.age = 0;
            freeGeyser.duration = duration;
            freeGeyser.targetHeight = targetHeight;
            freeGeyser.jetVelocity = jetVelocity;
            freeGeyser.intensity = intensity;
            freeGeyser.emitAccum = 0;
            freeGeyser.smokeAccum = 0;
            freeGeyser.isSulfur = curInfo.isSulfur;
          }
        }

        // Sulfur lakes have more frequent geyser activity
        let hasSulfurNearby = false;
        for (let si = 0; si < surfaces.length; si++) {
          if (surfaces[si].isSulfur) {
            hasSulfurNearby = true;
            break;
          }
        }
        nextGeyserCooldown.current = hasSulfurNearby
          ? 0.85 + Math.random() * 1.55
          : 1.8 + Math.random() * 2.6;
      }
    }

    // 4. Update active Volcanic & Sulfur Geysers (erupting liquid column + rising smoke plume)
    for (let i = 0; i < MAX_CONCURRENT_GEYSERS; i++) {
      const g = geysers.current[i];
      if (!g.active) continue;

      g.age += dt;
      if (g.age >= g.duration) {
        g.active = false;
        continue;
      }

      // Envelope: ramp up quickly, sustain high pressure, taper off at end
      const lifeRatio = g.age / g.duration;
      const pressureEnv =
        lifeRatio < 0.15
          ? lifeRatio / 0.15
          : lifeRatio > 0.78
          ? Math.max(0.15, (1.0 - lifeRatio) / 0.22)
          : 1.0 - 0.12 * Math.sin(g.age * 9.0);

      // Emit high-velocity geyser liquid fragments (sulfur liquid or lava)
      const jetFragmentRate = (g.isSulfur ? 56.0 : 48.0) * g.intensity * pressureEnv;
      g.emitAccum += dt * jetFragmentRate;

      while (g.emitAccum >= 1.0) {
        g.emitAccum -= 1.0;

        const radialAngle = Math.random() * Math.PI * 2;
        const radialOffset = Math.random() * 0.34;
        const gx = g.x + Math.cos(radialAngle) * radialOffset;
        const gz = g.z + Math.sin(radialAngle) * radialOffset;
        const gy = g.y + 0.05 + Math.random() * 0.25;

        // Vertical velocity reaches the geyser's target height tier
        const vy = g.jetVelocity * pressureEnv * (0.72 + Math.random() * 0.36);
        const spread = (0.35 + Math.random() * 1.35) * (0.65 + 0.35 * g.intensity);
        const vx = Math.cos(radialAngle) * spread;
        const vz = Math.sin(radialAngle) * spread;

        const chunkScale = (0.14 + Math.random() * 0.17) * (0.85 + 0.2 * g.intensity);
        const sx = chunkScale * (0.8 + Math.random() * 0.45);
        const sy = chunkScale * (0.95 + Math.random() * 0.65);
        const sz = chunkScale * (0.8 + Math.random() * 0.45);

        const flightTime = Math.min(2.6, (2.0 * vy) / 15.0 + 0.25);

        spawnLavaFragment(gx, gy, gz, vx, vy, vz, sx, sy, sz, flightTime, g.y, true, g.isSulfur, false);
      }

      // Emit dense volumetric smoke puffs rising upward with the erupting liquid column
      const smokeRate = (g.isSulfur ? 30.0 : 24.0) * g.intensity;
      g.smokeAccum += dt * smokeRate;

      while (g.smokeAccum >= 1.0) {
        g.smokeAccum -= 1.0;

        const angle = Math.random() * Math.PI * 2;
        const dist = Math.random() * 0.52;
        // Smoke forms both at the boiling vent base and high along the erupting column
        const heightFraction = Math.pow(Math.random(), 0.75);
        const spawnH = heightFraction * g.targetHeight * pressureEnv * 0.85;

        const sx = g.x + Math.cos(angle) * dist;
        const sy = g.y + 0.32 + spawnH;
        const sz = g.z + Math.sin(angle) * dist;

        const upwardVel = 2.0 + Math.random() * 2.5 + g.intensity * 0.65;
        const driftSpeed = 0.26 + Math.random() * 0.72;
        const vx = Math.cos(angle) * driftSpeed;
        const vz = Math.sin(angle) * driftSpeed;

        const baseScale = (0.85 + Math.random() * 0.55) * (0.85 + 0.22 * g.intensity);
        const maxScale = baseScale * (2.25 + Math.random() * 0.95);
        const maxAge = 2.8 + Math.random() * 2.1;

        spawnSmokePuff(sx, sy, sz, vx, upwardVel, vz, baseScale, maxScale, maxAge, g.isSulfur, true);
      }
    }

    // 4B. Scan & Update Mini Volcanoes: Continuous Gray Smoke + Procedural Gray Smoke Geysers
    // Uses the exact same volumetric smoke system as the Lava Geysers (realSmokeShader.ts),
    // altering only size (tamanho), volume (volume), and color to gray (cinza).
    const vents = miniVolcanoVents.current;
    for (let i = vents.length - 1; i >= 0; i--) {
      const v = vents[i];
      const dx = v.x + 0.5 - playerPos.x;
      const dy = v.y + 0.5 - playerPos.y;
      const dz = v.z + 0.5 - playerPos.z;
      if (dx * dx + dz * dz > 58 * 58 || Math.abs(dy) > 44 || getBlockAt(v.x, v.y, v.z) !== BlockType.MINI_VOLCANO) {
        vents.splice(i, 1);
      }
    }

    const tryRegisterMiniVolcano = (wx: number, wy: number, wz: number) => {
      const dx = wx + 0.5 - playerPos.x;
      const dy = wy + 0.5 - playerPos.y;
      const dz = wz + 0.5 - playerPos.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > 54 * 54 || Math.abs(dy) > 40) return;

      for (let k = 0; k < vents.length; k++) {
        if (vents[k].x === wx && vents[k].y === wy && vents[k].z === wz) {
          return;
        }
      }

      if (getBlockAt(wx, wy, wz) !== BlockType.MINI_VOLCANO) return;

      let targetSlot = -1;
      if (vents.length < MAX_MINI_VOLCANO_VENTS) {
        targetSlot = vents.length;
      } else {
        let maxDistSq = distSq;
        for (let k = 0; k < vents.length; k++) {
          const vdx = vents[k].x + 0.5 - playerPos.x;
          const vdz = vents[k].z + 0.5 - playerPos.z;
          const d2 = vdx * vdx + vdz * vdz;
          if (d2 > maxDistSq) {
            maxDistSq = d2;
            targetSlot = k;
          }
        }
        if (targetSlot === -1) return;
      }

      const info = computeMiniVolcanoCraterInfo(wx, wy, wz);
      const newVent: MiniVolcanoVent = {
        x: wx,
        y: wy,
        z: wz,
        craterX: info.craterX,
        craterY: info.craterY,
        craterZ: info.craterZ,
        craterScale: info.craterScale,
        contSmokeAccum: Math.random(),
        // Staggered initial cooldown so each mini volcano erupts occasionally and asynchronously
        geyserCooldown: 2.0 + Math.random() * 34.0,
        geyserActive: false,
        geyserAge: 0,
        geyserSmokeAccum: 0,
        geyserTargetHeight: 2.4,
        geyserIntensity: 1.0,
        geyserSizeScale: 1.0,
        geyserVolumeScale: 1.0,
        geyserDecayRate: 0.32,
        procFreq1: 1.4,
        procFreq2: 2.7,
        procFreq3: 0.55,
        procPhase1: 0,
        procPhase2: 0,
      };

      if (targetSlot === vents.length) {
        vents.push(newVent);
      } else {
        vents[targetSlot] = newVent;
      }
    };

    // Check memoized player-placed MINI_VOLCANO blocks periodically (zero Object.entries/split allocation)
    miniVolcModScanAcc.current += dt;
    if (miniVolcModScanAcc.current >= 0.45) {
      miniVolcModScanAcc.current = 0;
      for (let i = 0; i < modMiniVolcanoes.length; i++) {
        const mv = modMiniVolcanoes[i];
        tryRegisterMiniVolcano(mv.x, mv.y, mv.z);
      }
    }

    // Fast O(1) 3x3 cell sweep in Inferno for procedural MINI_VOLCANO blocks (throttled every 0.14s)
    if (inInferno) {
      miniVolcInfernoScanAcc.current += dt;
      if (miniVolcInfernoScanAcc.current >= 0.14 || vents.length === 0) {
        miniVolcInfernoScanAcc.current = 0;
        const pCellX = Math.floor(pxInt / 3);
        const pCellZ = Math.floor(pzInt / 3);
        const gridSpan = 35; // -17 .. +17 cells of 3x3 = -51m .. +51m
        const totalCells = gridSpan * gridSpan;

        for (let s = 0; s < 36; s++) {
          let ox: number;
          let oz: number;
          if (s < 8) {
            const innerIdx = (miniVolcCellCursor.current + s) % 121;
            ox = (innerIdx % 11) - 5;
            oz = Math.floor(innerIdx / 11) - 5;
          } else {
            const outerIdx = (miniVolcCellCursor.current + s) % totalCells;
            ox = (outerIdx % gridSpan) - 17;
            oz = Math.floor(outerIdx / gridSpan) - 17;
          }
          const cand = getMiniVolcanoCellCandidate(pCellX + ox, pCellZ + oz);
          const cdx = cand.wx - playerPos.x;
          const cdz = cand.wz - playerPos.z;
          if (cdx * cdx + cdz * cdz <= 54 * 54) {
            const col = sampleInfernoColumn(cand.wx, cand.wz);
            if (col.floraBlockId === BlockType.MINI_VOLCANO) {
              tryRegisterMiniVolcano(cand.wx, bedrockZeroY + col.floorSurfaceDisplayY + 1, cand.wz);
            }
            if (col.hasUpperIsland && col.upperFloraBlockId === BlockType.MINI_VOLCANO) {
              tryRegisterMiniVolcano(cand.wx, bedrockZeroY + col.upperFloorSurfaceDisplayY! + 1, cand.wz);
            }
          }
        }
        miniVolcCellCursor.current = (miniVolcCellCursor.current + 28) % totalCells;
      }
    }

    // Count currently active Mini Volcano geysers
    let activeMiniGeyserCount = 0;
    for (let i = 0; i < vents.length; i++) {
      if (vents[i].geyserActive) activeMiniGeyserCount++;
    }

    // Update each Mini Volcano: Continuous small gray smoke + Occasional procedural gray smoke geyser
    for (let i = 0; i < vents.length; i++) {
      const v = vents[i];
      const vdx = v.craterX - playerPos.x;
      const vdz = v.craterZ - playerPos.z;
      const horizDistSq = vdx * vdx + vdz * vdz;

      // A) Procedural Geyser State Machine (no fixed intensity, duration, volume, or size; stops naturally when pressure drops)
      if (!v.geyserActive) {
        v.geyserCooldown -= dt;
        if (v.geyserCooldown <= 0) {
          if (activeMiniGeyserCount < MAX_CONCURRENT_MINI_GEYSERS && horizDistSq <= 52 * 52) {
            v.geyserActive = true;
            v.geyserAge = 0;
            v.geyserSmokeAccum = 0.65;
            // Fully procedural continuous parameters per eruption (no fixed tiers)
            v.geyserIntensity = 0.48 + Math.pow(Math.random(), 1.05) * 1.12;
            v.geyserSizeScale = 0.68 + Math.random() * 0.64;
            v.geyserVolumeScale = 0.66 + Math.pow(Math.random(), 0.95) * 1.14;
            v.geyserTargetHeight = (1.25 + Math.pow(Math.random(), 1.15) * 3.35) * (0.76 + 0.28 * v.geyserIntensity);
            v.geyserDecayRate = 0.19 + Math.random() * 0.46;
            v.procFreq1 = 0.95 + Math.random() * 1.45;
            v.procFreq2 = 2.05 + Math.random() * 2.35;
            v.procFreq3 = 0.36 + Math.random() * 0.62;
            v.procPhase1 = Math.random() * Math.PI * 2;
            v.procPhase2 = Math.random() * Math.PI * 2;
            activeMiniGeyserCount++;
          } else {
            v.geyserCooldown = 2.5 + Math.random() * 6.5;
          }
        }
      } else {
        v.geyserAge += dt;
        // Procedural multi-wave pressure envelope that fluctuates and naturally stops when pressure drops
        const wave1 = 0.5 + 0.5 * Math.sin(v.geyserAge * v.procFreq1 + v.procPhase1);
        const wave2 = 0.5 + 0.5 * Math.cos(v.geyserAge * v.procFreq2 + v.procPhase2);
        const wave3 = 0.5 + 0.5 * Math.sin(v.geyserAge * v.procFreq3);
        const rampIn = Math.min(1.0, v.geyserAge / 0.20);
        const naturalDecay = Math.max(0.0, 1.0 - v.geyserAge * v.geyserDecayRate * (0.64 + 0.36 * wave3));
        const pressureEnv = rampIn * naturalDecay * (0.46 + 0.34 * wave1 + 0.20 * wave2);

        if (v.geyserAge > 0.32 && (pressureEnv <= 0.08 || naturalDecay <= 0.02)) {
          v.geyserActive = false;
          // Each mini volcano waits a long interval before its next geyser eruption ("bem de vez em quando, cada um")
          v.geyserCooldown = 16.0 + Math.random() * 32.0;
        } else {
          // Exact same geyser smoke puff emission as Lava Geysers (lines 823-850),
          // altering only size (tamanho), volume (volume), and color to gray (cinza):
          const smokeRate = 16.0 * v.geyserVolumeScale * (0.45 + 0.75 * pressureEnv);
          v.geyserSmokeAccum += dt * smokeRate;

          while (v.geyserSmokeAccum >= 1.0) {
            v.geyserSmokeAccum -= 1.0;

            const angle = Math.random() * Math.PI * 2;
            const heightFraction = Math.pow(Math.random(), 0.75);
            const spawnH = heightFraction * v.geyserTargetHeight * pressureEnv * 0.85;
            const dist = Math.random() * (0.07 + 0.11 * heightFraction) * v.craterScale * v.geyserSizeScale;

            const sx = v.craterX + Math.cos(angle) * dist;
            const sy = v.craterY + 0.06 + spawnH;
            const sz = v.craterZ + Math.sin(angle) * dist;

            const upwardVel = (1.35 + Math.random() * 1.65 + v.geyserIntensity * 0.45) * (0.72 + 0.42 * pressureEnv);
            const driftSpeed = (0.08 + Math.random() * 0.22) * v.geyserSizeScale;
            const vx = Math.cos(angle) * driftSpeed;
            const vz = Math.sin(angle) * driftSpeed;

            const baseScale =
              (0.25 + Math.random() * 0.16) *
              v.craterScale *
              v.geyserSizeScale *
              (0.82 + 0.22 * v.geyserIntensity);
            const maxScale = baseScale * (1.75 + Math.random() * 0.65);
            const maxAge = 1.60 + Math.random() * 1.25;

            spawnSmokePuff(
              sx,
              sy,
              sz,
              vx,
              upwardVel,
              vz,
              baseScale,
              maxScale,
              maxAge,
              false,
              true,
              true,
              Math.min(1.22, 0.74 + 0.34 * v.geyserVolumeScale)
            );
          }
        }
      }

      // B) Small, Realistic Continuous Gray Smoke from the Mini Volcano crater (within 44m)
      if (horizDistSq <= 44 * 44) {
        const contRate = v.geyserActive ? 0.65 : horizDistSq <= 24 * 24 ? 1.65 : 1.05;
        v.contSmokeAccum += dt * contRate;

        while (v.contSmokeAccum >= 1.0) {
          v.contSmokeAccum -= 1.0;

          const angle = Math.random() * Math.PI * 2;
          const dist = Math.random() * 0.06 * v.craterScale;
          const sx = v.craterX + Math.cos(angle) * dist;
          const sy = v.craterY + 0.03;
          const sz = v.craterZ + Math.sin(angle) * dist;

          const upwardVel = 0.40 + Math.random() * 0.30;
          const driftSpeed = 0.02 + Math.random() * 0.05;
          const vx = Math.cos(angle) * driftSpeed;
          const vz = Math.sin(angle) * driftSpeed;

          const baseScale = (0.13 + Math.random() * 0.06) * v.craterScale;
          const maxScale = baseScale * (1.42 + Math.random() * 0.36);
          const maxAge = 0.98 + Math.random() * 0.48;

          spawnSmokePuff(
            sx,
            sy,
            sz,
            vx,
            upwardVel,
            vz,
            baseScale,
            maxScale,
            maxAge,
            false,
            false,
            true,
            0.84
          );
        }
      }
    }

    // 5. Simulate and update InstancedMesh for Liquid Fragments & Bursting Bubbles (contiguous swap-remove compaction)
    const fArr = fragments.current;
    for (let i = 0; i < activeFragmentCount.current; i++) {
      const f = fArr[i];
      f.age += dt;
      if (f.age >= f.maxAge) {
        const lastIdx = activeFragmentCount.current - 1;
        if (i !== lastIdx) {
          fArr[i] = fArr[lastIdx];
          fArr[lastIdx] = f;
        }
        f.active = false;
        activeFragmentCount.current = lastIdx;
        i--;
        continue;
      }

      const progress = f.age / f.maxAge;

      if (f.isBubblePop) {
        // Swelling surface bubble dome that expands and bursts at the top
        f.py += f.vy * dt * (1.0 - progress * 0.7);
        const swell = progress < 0.75 ? 0.65 + (progress / 0.75) * 0.95 : (1.0 - progress) * 6.0;
        dummyObj.position.set(f.px, f.py, f.pz);
        dummyObj.rotation.set(0, f.ry, 0);
        dummyObj.scale.set(f.sx * swell, f.sy * swell, f.sz * swell);
        dummyObj.updateMatrix();
        fMesh.setMatrixAt(i, dummyObj.matrix);
      } else {
        // Gravity & aerodynamic drag
        f.vy -= 15.0 * dt;
        f.vx *= 1.0 - 0.35 * dt;
        f.vz *= 1.0 - 0.35 * dt;

        f.px += f.vx * dt;
        f.py += f.vy * dt;
        f.pz += f.vz * dt;

        f.rx += f.vrx * dt;
        f.ry += f.vry * dt;
        f.rz += f.vrz * dt;

        // Bounce or settle when falling back onto the fluid/ground surface
        if (f.vy < 0 && f.py <= f.floorY + 0.05) {
          f.py = f.floorY + 0.05;
          f.vy = -f.vy * 0.22;
          f.vx *= 0.45;
          f.vz *= 0.45;
        }

        const scaleFade = progress > 0.82 ? Math.max(0.05, (1.0 - progress) / 0.18) : 1.0;

        dummyObj.position.set(f.px, f.py, f.pz);
        dummyObj.rotation.set(f.rx, f.ry, f.rz);
        dummyObj.scale.set(f.sx * scaleFade, f.sy * scaleFade, f.sz * scaleFade);
        dummyObj.updateMatrix();
        fMesh.setMatrixAt(i, dummyObj.matrix);
      }

      computeCoolingFragmentColor(progress, f.isSulfur, f.isBubblePop, TEMP_COLOR);
      fMesh.setColorAt(i, TEMP_COLOR);
    }

    const activeFragTotal = activeFragmentCount.current;
    if (fMesh.count !== activeFragTotal) fMesh.count = activeFragTotal;
    const fShouldBeVisible = activeFragTotal > 0;
    if (fMesh.visible !== fShouldBeVisible) fMesh.visible = fShouldBeVisible;
    if (activeFragTotal > 0) {
      fMesh.instanceMatrix.needsUpdate = true;
      if (fMesh.instanceColor) fMesh.instanceColor.needsUpdate = true;
    }

    // 6. Simulate and update InstancedMesh for Volumetric Geyser & Sulfur Smoke Plumes (contiguous swap-remove compaction)
    const sArr = smokePuffs.current;
    const sMatArr = sMesh.instanceMatrix.array as Float32Array;
    for (let i = 0; i < activeSmokeCount.current; i++) {
      const s = sArr[i];
      s.age += dt;
      if (s.age >= s.maxAge) {
        const lastIdx = activeSmokeCount.current - 1;
        if (i !== lastIdx) {
          sArr[i] = sArr[lastIdx];
          sArr[lastIdx] = s;
        }
        s.active = false;
        activeSmokeCount.current = lastIdx;
        i--;
        continue;
      }

      const progress = s.age / s.maxAge;

      // Billowing upward rise with turbulent horizontal curl & aerodynamic drag
      const curlPhase = elapsedTime * 1.85 + s.seed;
      const curlScale = s.isMiniVolcano ? (s.isGeyserPlume ? 0.50 : 0.24) : 1.0;
      const curlX = Math.sin(curlPhase) * (0.14 + progress * 0.26) * curlScale;
      const curlZ = Math.cos(curlPhase * 0.89) * (0.14 + progress * 0.26) * curlScale;

      const minUpVel = s.isMiniVolcano && !s.isGeyserPlume ? 0.26 : 0.55;
      s.vy = Math.max(minUpVel, s.vy * (1.0 - 0.26 * dt));
      s.px += (s.vx + curlX) * dt;
      s.py += s.vy * dt;
      s.pz += (s.vz + curlZ) * dt;
      s.rotRad += s.vRot * dt;

      // Real smoke continuously expands as it billows upward (never shrinks into a tiny cube)
      const curScale = s.baseScale + (s.maxScale - s.baseScale) * Math.pow(progress, 0.68);

      // Smooth fade-in at vent and natural volumetric erosion/dissipation at top
      const fadeIn = progress < 0.12 ? progress / 0.12 : 1.0;
      const fadeOut = progress > 0.36 ? Math.max(0.0, 1.0 - (progress - 0.36) / 0.64) : 1.0;
      const baseOpacity = s.isMiniVolcano
        ? (s.isGeyserPlume ? 0.72 : 0.46) * s.volumeOpacity
        : s.isGeyserPlume
        ? 0.76
        : 0.48;
      const opacity = fadeIn * fadeOut * baseOpacity;

      // Gray palette for Mini Volcanoes ("para cinza"), sulfurous yellow-ochre for Sulfur Geysers, dark charcoal + lava glow for Lava Geysers
      let glowR: number;
      let glowG: number;
      let glowB: number;
      if (s.isMiniVolcano) {
        if (s.shade < 0.5) {
          TEMP_COLOR.lerpColors(MINI_VOLC_SMOKE_DARK, MINI_VOLC_SMOKE_MID, s.shade * 2.0);
        } else {
          TEMP_COLOR.lerpColors(MINI_VOLC_SMOKE_MID, MINI_VOLC_SMOKE_LIGHT, (s.shade - 0.5) * 2.0);
        }
        glowR = 0.80;
        glowG = 0.82;
        glowB = 0.86;
      } else if (s.isSulfur) {
        if (s.shade < 0.5) {
          TEMP_COLOR.lerpColors(SULFUR_SMOKE_DARK, SULFUR_SMOKE_MID, s.shade * 2.0);
        } else {
          TEMP_COLOR.lerpColors(SULFUR_SMOKE_MID, SULFUR_SMOKE_LIGHT, (s.shade - 0.5) * 2.0);
        }
        glowR = 0.98;
        glowG = 0.84;
        glowB = 0.22;
      } else {
        if (s.shade < 0.5) {
          TEMP_COLOR.lerpColors(SMOKE_DARKEST, SMOKE_MID_DARK, s.shade * 2.0);
        } else {
          TEMP_COLOR.lerpColors(SMOKE_MID_DARK, SMOKE_CHARCOAL, (s.shade - 0.5) * 2.0);
        }
        glowR = 1.0;
        glowG = 0.40;
        glowB = 0.08;
      }

      const underGlow = s.isMiniVolcano
        ? Math.max(0.0, 1.0 - progress * 2.2) * (s.isGeyserPlume ? 0.26 : 0.14)
        : Math.max(0.0, 1.0 - progress * 2.2) * (s.isGeyserPlume ? 0.88 : 0.52);

      writeSmokeParticleInstance(
        sMatArr,
        i,
        s.px,
        s.py,
        s.pz,
        curScale,
        TEMP_COLOR.r + progress * 0.06,
        TEMP_COLOR.g + progress * 0.06,
        TEMP_COLOR.b + progress * 0.05,
        opacity,
        s.rotRad,
        progress,
        s.seed,
        underGlow,
        glowR,
        glowG,
        glowB,
        s.isGeyserPlume ? 1.12 : 1.04
      );
    }

    const activeSmokeTotal = activeSmokeCount.current;
    if (sMesh.count !== activeSmokeTotal) sMesh.count = activeSmokeTotal;
    const sShouldBeVisible = activeSmokeTotal > 0;
    if (sMesh.visible !== sShouldBeVisible) sMesh.visible = sShouldBeVisible;
    if (activeSmokeTotal > 0) {
      smokeMat.uniforms.uTime.value = elapsedTime;
      sMesh.instanceMatrix.needsUpdate = true;
    }

    const volcElapsed = performance.now() - volcFrameT0;
    _exportedVolcanicParticleCount = activeFragTotal + activeSmokeTotal;
    PerformanceProfiler.setParticleCounts({ volcanicParticles: _exportedVolcanicParticleCount });
    PerformanceProfiler.accumulateStage('particleUpdatesMs', volcElapsed);
  });

  function curHOrDefault(h: number): number {
    return h > 0 ? h : 0.9375;
  }

  return (
    <group>
      {/* Jumping & Cooling Molten Lava & Sulfur Fragments */}
      <instancedMesh
        ref={fragmentMeshRef}
        args={[unitBoxGeo, fragmentMat, MAX_LAVA_FRAGMENTS]}
        count={0}
        visible={false}
        frustumCulled={false}
      />
      {/* Volumetric Real Geyser & Sulfur Smoke Plumes */}
      <instancedMesh
        ref={smokeMeshRef}
        args={[smokePlaneGeo, smokeMat, MAX_SMOKE_PUFFS]}
        count={0}
        visible={false}
        frustumCulled={false}
      />
    </group>
  );
};
