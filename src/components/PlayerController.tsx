import { useFrame, useThree } from '@react-three/fiber';
import { useRef, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Vector3, Euler, Group } from 'three';
import {
  FirstPersonHand,
  FirstPersonTelemetry,
  DodgeAnimType,
  CounterAttackDir,
  CounterAttackHandMode,
} from './FirstPersonHand';
import { useInputStore } from '../store/inputStore';
import { usePlayerStore } from '../store/playerStore';
import { useInventoryStore } from '../store/inventoryStore';
import { useWorldStore } from '../store/worldStore';
import {
  PlayerCharacterMount,
  HeldTorchLight,
} from './player/PlayerCharacterMount';
import {
  useStealthStore,
  type CqcPromptInfo,
  type MarkedNpcIndicator,
  type StealthAlertPhase,
  type SuspicionArcEntry,
} from '../store/stealthStore';
import { StealthSystem } from '../world/StealthSystem';
import { getAgeGroupProfile, getBodyHeightProfile } from '../character/CharacterCustomizationTypes';
import { getProceduralBlockType, getTerrainHeight, CHUNK_SIZE, BEDROCK_LEVEL_Y, MIN_WORLD_Y, SEA_LEVEL_Y, getBedrockZeroInternalY } from '../world/procedural';
import { getNearestKingdomSpec } from '../world/OverworldKingdoms';
import { findSafeInfernoCentralIslandDestination, INFERNO_CONFIG, sampleInfernoColumn } from '../world/inferno';
import { findSafeWorldSpawnPoint } from '../world/terrainGeography';
import { CattleHerdManager } from '../world/CattleHerdManager';
import { PoultryFlockManager } from '../world/PoultryFlockManager';
import { HorseManager } from '../world/HorseManager';
import { BirdFlockManager } from '../world/BirdFlockManager';
import { EntityPopulationManager } from '../world/EntityPopulationManager';
import { NPCManager, FINISHER_DURATION, FINISHER_VARIANT_SPECS, type NPCIncomingWeaponType } from '../world/NPCManager';
import { computeAnatomicalBloodHit, type BloodHitEvent } from '../character/CharacterBloodSystem';
import { getNPCPersonalityMeta } from '../world/NPCPersonalitySystem';
import { PerformanceProfiler } from '../utils/PerformanceProfiler';
import {
  computeProneEntryProfile,
  evaluateJumpExecution,
  evaluateProneEntrySpeed,
  lerpNum,
  smootherstep01,
  smooth01,
  stepHorizontalVelocity,
} from '../world/animation/AnimationSmoothing';
import {
  BLOCK_DEFS,
  BlockType,
  isSolidCollidableBlock,
  isWaterBlock,
  isLavaBlock,
  isSulfurLiquidBlock,
  isBloodBlock,
  isCorpsePartBlock,
  isFireBlock,
  isFloraBlock,
  isSmallCooccupiableFloraBlock,
  isFullBlockFloraBlock,
  getNaturalFloraSlotIndex,
  isFlammableBlock,
  isInfernoPortalBlock,
  isPebbleBlock,
  isStickOrBranchBlock,
  isAnimalSpawnItemBlock,
  isNpcSpawnItemBlock,
  isMossOrLichenGroundBlock,
  getBlockHardness,
  getBlockDropInfo,
  isEdibleSurvivalItem,
  getBlockId,
  decodeMedievalVariantBlock,
  isMedievalArchVariantBlock,
  decodeMedievalFurnitureBlock,
  isMedievalFurnitureBlock,
  isSittableFurnitureBlock,
  isWardrobeFurnitureBlock,
  getBlockLightEmission,
  isLightEmittingBlock,
} from '../world/BlockRegistry';
import {
  LocalBlockBounds,
  FULL_BLOCK_BOUNDS,
  getFloraSubSlotBounds,
  getBlockLocalBounds,
} from '../world/BlockBounds';
export { getBlockLocalBounds, type LocalBlockBounds };
import { FLORA_QUADRANT_OFFSETS } from '../world/renderables/Procedural3DFlora';
import { getEffectiveMiningSpeed, getEffectiveAttackDamage, isToolItem, getToolDef, isHolsterItem, getHolsterDef } from '../world/ToolRegistry';
import { isArmorItem, getArmorDef, getArmorDefenseStats, isShieldItem, WATER_FLASK_ID } from '../world/ArmorRegistry';
import {
  BOW_ITEM_ID,
  ARROW_ITEM_ID,
  QUIVER_ITEM_ID,
  isBowItem,
  isArrowItem,
  isQuiverItem,
  hasQuiverEquipped,
  getQuiverArrowCount,
  getQuiverDrawSpeedMult,
} from '../world/ArcheryRegistry';
import {
  createBowMechanicsState,
  createBowStepEvents,
  stepBowMechanics,
} from '../world/BowMechanics';
import { ArrowManager, type ArrowEntityTarget } from '../world/ArrowPhysics';
import { useArcheryStore } from '../store/archeryStore';
import { ModManager } from '../world/mods/ModManager';
import {
  emitBlockBreakFragments,
  emitBloodDroplets,
  registerFragmentSolidChecker,
} from './BlockBreakParticles';
import { GlobalClimateManager } from '../world/climate/GlobalClimateManager';
import {
  tryIgniteHellstonePortalAt,
  tryIgnitePortalFromPlacedHellstone,
  buildPortalDeactivationMutations,
  resolveInstantPortalCrossDestination,
  isPortalFrameBlock,
} from '../world/PortalSystem';
import { SoundEngine } from '../audio/SoundEngine';
import { triggerWorldGravityCollapse, spawnFallingBlockEntity } from './FallingBlocksRenderer';
import { WeatherSystem } from '../world/WeatherSystem';
import { ModifiedBlocksIndex } from '../world/ModifiedBlocksIndex';



const _FALL_PROBE_OFFSETS = [0, 0, 0.24, 0.24, -0.24, 0.24, 0.24, -0.24, -0.24, -0.24];

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.4, 'rgba(0, 0, 0, 0.35)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

const ID_BEDROCK = getBlockId('sc:bedrock');
const ID_SPONGE = getBlockId('sc:sponge');
const ID_TORCH = getBlockId('sc:torch');
const ID_INFERNO_PORTAL = getBlockId('sc:inferno_portal');

// Reusable singletons to prevent GC pressure and heap thrashing
const _moveVec = new Vector3();
const _moveEuler = new Euler(0, 0, 0, 'YXZ');
const _camTarget = new Vector3();
const _camOffset = new Vector3();
const _shoulderPivot = new Vector3();
const _forwardDir = new Vector3();
const _rightDir = new Vector3();
const _upDir = new Vector3(0, 1, 0);
const _rayDir = new Vector3();
const _rayPos = new Vector3();
const _prevRayPos = new Vector3();
const _rayStep = new Vector3();
const _rollAimEuler = new Euler(0, 0, 0, 'YXZ');
const _rollAimQuat = new THREE.Quaternion();
const _rollSpinQuat = new THREE.Quaternion();
const _rollAxisX = new Vector3(1, 0, 0);
const _rollAxisZ = new Vector3(0, 0, 1);
const _projVec = new Vector3();
const _suspicionArcsScratch: SuspicionArcEntry[] = [];
const _markedScratch: MarkedNpcIndicator[] = [];
const _arrowTargetsScratch: ArrowEntityTarget[] = [];
const _arrowOriginScratch = new Vector3();
const _arrowTargetScratch = new Vector3();

import {
  blockCache,
  heightCache,
  playerFrameEnvState,
  getPlayerDomainState,
  refreshFrameMods,
  clearPlayerControllerCaches,
  getPlayerControllerCacheStats,
  packBlockKey,
  packColKey,
  getCachedSurfaceHeight,
  getCachedPlayerBlock,
  PlayerEnvironmentScanner,
  type PlayerEnvironmentScanResult,
} from './player/PlayerEnvironmentScanner';

export {
  refreshFrameMods,
  clearPlayerControllerCaches,
  getPlayerControllerCacheStats,
  getCachedSurfaceHeight,
  getCachedPlayerBlock,
  PlayerEnvironmentScanner,
  type PlayerEnvironmentScanResult,
};

export function PlayerController() {
  const groupRef = useRef<Group>(null);
  
  // Restore saved player position from current world, or spawn safely on surface
  const initialPos = useMemo(() => {
    blockCache.clear();
    heightCache.clear();
    refreshFrameMods();
    const currentWorld = useWorldStore.getState().currentWorld;
    const saved = currentWorld?.playerPos;
    if (saved && typeof saved.x === 'number' && typeof saved.y === 'number' && typeof saved.z === 'number') {
      const bedrockZeroY = getBedrockZeroInternalY();
      if (saved.y < bedrockZeroY && saved.y > MIN_WORLD_Y + 2) {
        const dispY = saved.y - bedrockZeroY;
        const distOrigin = Math.hypot(saved.x, saved.z);
        // Migrate saved positions from the previous floating Central Island elevation (-300) to the new grounded elevation (-498 / -458)
        if (distOrigin <= INFERNO_CONFIG.CENTRAL_ISLAND.maxRadius && dispY > -345) {
          const infCol = sampleInfernoColumn(saved.x, saved.z);
          const minSafeDispY = infCol.floorSurfaceDisplayY + 1;
          const isNearSkull = Math.hypot(saved.x, saved.z + 38) <= 190;
          const shiftedDispY = dispY + (isNearSkull ? -158 : -198);
          return new Vector3(saved.x, bedrockZeroY + Math.max(minSafeDispY, shiftedDispY), saved.z);
        }
        return new Vector3(saved.x, saved.y, saved.z);
      }
      const isOrigin = Math.abs(saved.x) < 0.01 && Math.abs(saved.y) < 0.01 && Math.abs(saved.z) < 0.01;
      if (isOrigin) {
        const safeSpawn = findSafeWorldSpawnPoint();
        return new Vector3(safeSpawn.x, safeSpawn.y, safeSpawn.z);
      }
      const groundH = getTerrainHeight(saved.x, saved.z).height;
      const safeY = saved.y >= groundH ? saved.y : groundH + 2;
      return new Vector3(saved.x, safeY, saved.z);
    }

    const safeSpawn = findSafeWorldSpawnPoint();
    return new Vector3(safeSpawn.x, safeSpawn.y, safeSpawn.z);
  }, []);

  const pos = useRef(initialPos);
  const vel = useRef(new Vector3(0, 0, 0));
  const yaw = useRef(useWorldStore.getState().currentWorld?.playerYaw ?? Math.PI);
  const pitch = useRef(0);

  const lastTeleportTimestamp = useRef(0);
  const portalContactLockRef = useRef(false);
  const portalTeleportPendingRef = useRef(false);
  const portalTeleportDestRef = useRef<{ x: number; y: number; z: number; displayY: number } | null>(null);
  const portalTeleportStartTimeRef = useRef(0);
  const lastPortalTeleportTimeRef = useRef(0);
  const lastSavedPos = useRef(new Vector3(initialPos.x, initialPos.y, initialPos.z));
  const lastSaveTime = useRef(performance.now());
  const lastPosSyncTime = useRef(0);
  const lastBreakTime = useRef(0);
  const lastPlaceTime = useRef(0);
  const lastSwordSwingTimeRef = useRef(0);
  const prevFlyingRef = useRef(false);
  const flightTakeoffGraceRef = useRef(0);
  const prevSelectedToolBlockRef = useRef<number>(useInventoryStore.getState().selectedBlock);
  const prevActionBreakRef = useRef(false);

  // Survival & Progressive Mining refs
  const peakFallYRef = useRef<number | null>(null);
  const fallPeakYRef = useRef<number | null>(null);
  const fallDistTelemetryRef = useRef(0);
  const groundClearanceTelemetryRef = useRef(0);
  const survivalExhaustionRef = useRef(0);
  const survivalRegenTimerRef = useRef(0);
  const survivalStarveTimerRef = useRef(0);
  const survivalDrownTimerRef = useRef(0);
  const survivalHazardTimerRef = useRef(0);
  const sprintStaminaRef = useRef(100);
  const staminaDepletedRef = useRef(false);
  const survivalThirstExertionRef = useRef(0);
  const survivalDehydrationTimerRef = useRef(0);
  const survivalFatigueDeltaRef = useRef(0);
  const survivalSleepDeltaRef = useRef(0);
  const lastVitalsSyncTimeRef = useRef(0);
  const lastTempSyncTimeRef = useRef(0);
  const miningKeyRef = useRef('');
  const miningElapsedRef = useRef(0);
  const lastMiningSwingRef = useRef(0);
  const lastAmbienceScanRef = useRef(0);
  const wasInWaterSoundRef = useRef(false);
  const wasInLavaSoundRef = useRef(false);
  const wasInBloodSoundRef = useRef(false);
  const lastExplosionSoundRef = useRef(0);

  // First-person camera view-bobbing, smooth crouch eye height, and hand telemetry
  const eyeHeightSmoothRef = useRef(1.6);
  const fovSmoothRef = useRef(75);
  const camWalkPhaseRef = useRef(0);
  const camBobWeightRef = useRef(0);
  const camWasOnGroundRef = useRef(true);
  const camLandingDipRef = useRef(0);
  const airborneTimeRef = useRef(0);
  const wasCrouchingRef = useRef(false);
  const charYawSmoothRef = useRef((useWorldStore.getState().currentWorld?.playerYaw ?? Math.PI) + Math.PI);
  const targetCharYawRef = useRef((useWorldStore.getState().currentWorld?.playerYaw ?? Math.PI) + Math.PI);
  const shoulderDistActualRef = useRef(2.5);
  const headGazeYawRef = useRef(0);
  const diagWalkYawOffsetRef = useRef(0);
  const coverCamPeekOffsetXRef = useRef(0);
  const coverCamPeekOffsetZRef = useRef(0);
  const coverYawTransTimerRef = useRef(0);
  const battleTimerRef = useRef(0);
  const turnStateRef = useRef({
    lastCamYaw: useWorldStore.getState().currentWorld?.playerYaw ?? Math.PI,
    camStillTimer: 0,
    bodyTurning: false,
    turnLeadTimer: 0,
  });

  // Horse petting, mounting vault transition, and horseback riding state refs
  const pettingTimerRef = useRef(0);
  const mountAnimTimerRef = useRef(0);
  const mountStartPosRef = useRef(new Vector3());
  const mountStartYawRef = useRef(0);
  const horseSpeedRef = useRef(0);
  const horseVelYRef = useRef(0);
  const horseOnGroundRef = useRef(true);
  const sprintBrakeRef = useRef({
    active: false,
    elapsed: 0,
    duration: 0.52,
    intensity: 0,
    dirX: 0,
    dirZ: 0,
    lastDirX: 0,
    lastDirZ: 0,
    wasMoving: false,
    sprintMomentum: 0,
    stepDist: 0.36,
    remainingDist: 0.36,
    charScale: 1.0,
  });

  const camForwardFollowRef = useRef(0);
  const waterDiveRef = useRef({
    active: false,
    elapsed: 0,
    estimatedAirDur: 0.72,
    dirX: 0,
    dirZ: 1,
    entryBoostTimer: 0,
    postDiveMermaidTimer: 0,
    postDiveMermaidDuration: 1.35,
  });

  const bowMechStateRef = useRef(createBowMechanicsState());
  const bowStepEventsRef = useRef(createBowStepEvents());
  const bowHudLastRef = useRef({
    held: false,
    stage: 'idle',
    force: -1,
    arrows: -1,
    quiver: false,
  });

  const fpTelemetryRef = useRef<FirstPersonTelemetry>({
    pos: initialPos,
    vel: new Vector3(0, 0, 0),
    yaw: useWorldStore.getState().currentWorld?.playerYaw ?? Math.PI,
    pitch: 0,
    onGround: true,
    isMoving: false,
    isCrouching: false,
    isSprinting: false,
    sprintTier: 'walk',
    sprintIntensity: 0,
    isFlying: false,
    isInWater: false,
    isSubmerged: false,
    isSwimmableWater: false,
    waterDepth: 0,
    waterDiveActive: false,
    waterDiveProgress: 0,
    postDiveMermaidFactor: 0,
    swingTriggerCount: 0,
    walkPhase: 0,
    walkWeight: 0,
    localMoveX: 0,
    localMoveZ: 1,
    landingDip: 0,
    groundClearance: 0,
    fallDistance: 0,
    pettingProgress: 0,
    isMountedOnHorse: false,
    mountTransitionProgress: 0,
    horseWalkPhase: 0,
    horseGallopFactor: 0,
    horseRearProgress: 0,
    staminaRatio: 1,
    isStaminaDepleted: false,
    headYawRelative: 0,
    turnAngularVel: 0,
    isToolBusy: false,
    is1PToolBusy: false,
    cameraMode: '1st',
    hitImpactCount: 0,
    hitImpactStrength: 1.0,
    dodgeType: 'none',
    dodgeProgress: 0,
    dodgeDuration: 0.40,
    dodgeTriggerCount: 0,
    counterAttackDir: 'none',
    counterAttackProgress: 0,
    counterAttackDuration: 0.46,
    counterAttackTriggerCount: 0,
    counterAttackHandMode: 'unarmed',
    counterAttackCrouching: false,
    counterAttackSpeedNorm: 0,
    finisherRole: 'none',
    finisherProgress: 0,
    ragdollActive: false,
    ragdollImpulseX: 0,
    ragdollImpulseZ: 0,
    bloodHitsQueue: [],
    bloodResetCount: 0,
    isProne: false,
    isWallCover: false,
    wallCoverNx: 0,
    wallCoverNz: 1,
    wallPeekDir: 0,
    wallHeight: 0,
    dolphinDiveActive: false,
    dolphinDiveProgress: 0,
    proneGetupActive: false,
    proneGetupProgress: 0,
    proneGetupToCrouch: false,
    moveSpeedNorm: 0,
    proneEntryActive: false,
    proneEntryProgress: 0,
    proneEntrySpeedNorm: 0,
    wallKnockProgress: 0,
    decoyThrowProgress: 0,
    cqcActionActive: false,
    cqcActionProgress: 0,
  });

  const wasProneRef = useRef(false);
  const jumpStartedMovingRef = useRef(false);
  const proneEntryRef = useRef({
    active: false,
    elapsed: 0,
    duration: 0.44,
    entrySpeed: 0,
    entrySpeedNorm: 0,
    initialSlideSpeed: 0,
    fromCrouch: false,
    dirX: 0,
    dirZ: 1,
  });
  const dolphinDiveRef = useRef({
    active: false,
    elapsed: 0,
    duration: 0.74,
    dirX: 0,
    dirZ: 1,
    peakSpeed: 11.8,
    landedThud: false,
  });
  const proneGetupRef = useRef({
    active: false,
    elapsed: 0,
    duration: 0.74,
    toCrouch: false,
  });
  const wallKnockTimerRef = useRef(0);
  const decoyThrowTimerRef = useRef(0);
  const cqcActionTimerRef = useRef(0);
  const lastWallCoverActiveRef = useRef(false);
  const stepNoiseTimerRef = useRef(0);
  const mineNoiseTimerRef = useRef(0);

  const dodgeRef = useRef({
    active: false,
    type: 'none' as DodgeAnimType,
    elapsed: 0,
    duration: 0.40,
    dirX: 0,
    dirZ: 1,
    peakSpeed: 13.5,
    cooldownUntil: 0,
    staminaPauseUntil: 0,
    triggerCount: 0,
  });

  const counterRef = useRef({
    active: false,
    dir: 'none' as CounterAttackDir,
    elapsed: 0,
    duration: 0.46,
    lungeDirX: 0,
    lungeDirZ: -1,
    lungeSpeed: 9.0,
    handMode: 'unarmed' as CounterAttackHandMode,
    crouching: false,
    speedNorm: 0,
    triggerCount: 0,
    hitChecked: false,
    cooldownUntil: 0,
  });

  const kickRef = useRef({
    active: false,
    comboIndex: 0 as 0 | 1 | 2,
    elapsed: 0,
    duration: 0.44,
    lungeDirX: 0,
    lungeDirZ: -1,
    lungeSpeed: 4.6,
    hitChecked: false,
    cooldownUntil: 0,
    comboResetUntil: 0,
    triggerCount: 0,
  });

  const playerFinisherRef = useRef({
    active: false,
    role: 'none' as 'none' | 'attacker' | 'victim',
    partnerNpcId: null as string | null,
    attackerName: '',
    variant: 0,
    elapsed: 0,
    duration: FINISHER_DURATION,
    preHitDone: false,
    impaleDone: false,
    withdrawDone: false,
    alignX: 0,
    alignZ: 0,
    charYaw: 0,
    lookYaw: 0,
  });

  const playerRagdollRef = useRef({
    active: false,
    impulseX: 0,
    impulseZ: 0,
    deathTimer: 0,
    deathYaw: 0,
  });

  const playerBloodQueueRef = useRef<BloodHitEvent[]>([]);
  const playerBloodResetCountRef = useRef(0);
  const wasPlayerDeadRef = useRef(false);

  // Lightweight WAILA raycast state (zero per-frame heap allocations)
  const lastWailaTime = useRef(0);
  const lastWailaOrigin = useRef(new Vector3(NaN, NaN, NaN));
  const lastWailaYaw = useRef(NaN);
  const lastWailaPitch = useRef(NaN);
  const lastWailaKey = useRef('');
  const lastLookedAnimalKey = useRef('');
  const forceWailaUpdate = useRef(true);

  const { camera } = useThree();
  const shadowDiscRef = useRef<THREE.Mesh>(null);
  const targetBoxRef = useRef<THREE.LineSegments>(null);
  const heldTorchMainRef = useRef<THREE.PointLight>(null);
  const heldTorchFillRef = useRef<THREE.PointLight>(null);
  const contactShadowTexture = useMemo(() => createContactShadowTexture(), []);
  const targetOutlineGeometry = useMemo(() => {
    const box = new THREE.BoxGeometry(1.004, 1.004, 1.004);
    const edges = new THREE.EdgesGeometry(box);
    box.dispose();
    return edges;
  }, []);

  // Sync initial position to store
  useEffect(() => {
    refreshFrameMods();
    const surfH = getTerrainHeight(pos.current.x, pos.current.z).height;
    if (pos.current.y < surfH) {
      pos.current.y = surfH + 1.2;
    }
    for (let dy = 0; dy <= 8; dy += 0.5) {
      if (!testAABB(pos.current.x, pos.current.y + dy, pos.current.z, 1.6)) {
        pos.current.y += dy;
        break;
      }
    }
    portalContactLockRef.current = isTouchingInfernoPortal(
      pos.current.x,
      pos.current.y,
      pos.current.z,
      1.6,
      0.25,
      0.16
    );
    usePlayerStore.getState().setPlayerPosition({ x: pos.current.x, y: pos.current.y, z: pos.current.z });

    // Instantly sync camera position to initial player eye position so camera does not linger at (0, 0, 0)
    camera.position.set(pos.current.x, pos.current.y + 1.62, pos.current.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(0, yaw.current, 0);
    camera.updateMatrixWorld(true);

    const handleBeforeUnload = () => {
      usePlayerStore.getState().savePlayerPosition(pos.current);
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleBeforeUnload);

    NPCManager.getInstance().registerPlayerDefenseHandler((attack) => {
      const st = getPlayerDomainState();
      if (
        st.isPlayerDead ||
        playerFinisherRef.current.active ||
        playerRagdollRef.current.active
      ) {
        return 'dodged';
      }

      // 1. Dodge evasion window (player actively dodging)
      if (dodgeRef.current.active && dodgeRef.current.elapsed < dodgeRef.current.duration * 0.72) {
        return 'dodged';
      }

      // 2. Round shield block (blocks ANY type of incoming blow on left forearm)
      if (fpTelemetryRef.current.isBlocking) {
        fpTelemetryRef.current.blockImpactCount = (fpTelemetryRef.current.blockImpactCount ?? 0) + 1;
        if (st.gameMode === 'survival') {
          sprintStaminaRef.current = Math.max(0, sprintStaminaRef.current - 8);
          dodgeRef.current.staminaPauseUntil = performance.now() + 260;
          if (sprintStaminaRef.current <= 0) {
            staminaDepletedRef.current = true;
          }
        }
        const pushDx = pos.current.x - attack.attackerX;
        const pushDz = pos.current.z - attack.attackerZ;
        const pushLen = Math.hypot(pushDx, pushDz) || 1;
        vel.current.x += (pushDx / pushLen) * 2.6;
        vel.current.z += (pushDz / pushLen) * 2.6;
        SoundEngine.playShieldBlockSound(attack.damage >= 5, 0.90);
        return 'blocked_shield';
      }

      // 3. Sword-vs-Sword parry while player is swinging a sword
      const curTool = getToolDef(st.selectedBlock);
      if (
        attack.weaponType === 'sword' &&
        curTool?.type === 'sword' &&
        performance.now() - lastSwordSwingTimeRef.current < 360
      ) {
        fpTelemetryRef.current.parryTriggerCount = (fpTelemetryRef.current.parryTriggerCount ?? 0) + 1;
        const pushDx = pos.current.x - attack.attackerX;
        const pushDz = pos.current.z - attack.attackerZ;
        const pushLen = Math.hypot(pushDx, pushDz) || 1;
        vel.current.x += (pushDx / pushLen) * 2.2;
        vel.current.z += (pushDz / pushLen) * 2.2;
        SoundEngine.playSwordClashParrySound(0.92);
        return 'parried_sword';
      }

      // 4. Direct hit landed on player
      const pushDx = pos.current.x - attack.attackerX;
      const pushDz = pos.current.z - attack.attackerZ;
      const pushLen = Math.hypot(pushDx, pushDz) || 1;
      const toAtkX = -pushDx / pushLen;
      const toAtkZ = -pushDz / pushLen;

      if (attack.weaponType === 'sword') {
        const bloodHit = computeAnatomicalBloodHit({
          victimX: pos.current.x,
          victimY: pos.current.y,
          victimZ: pos.current.z,
          victimYaw: charYawSmoothRef.current,
          attackerX: attack.attackerX,
          attackerZ: attack.attackerZ,
          isCounterAttack: attack.isCounterAttack,
        });
        playerBloodQueueRef.current.push(bloodHit);
        emitBloodDroplets(
          pos.current.x + toAtkX * 0.2,
          pos.current.y + 1.15,
          pos.current.z + toAtkZ * 0.2,
          -toAtkX,
          0.42,
          -toAtkZ,
          attack.isCounterAttack ? 12 : 8
        );
      }

      const armorStats = getArmorDefenseStats(st.equippedArmor);
      const mitigatedAmount =
        armorStats && armorStats.damageReductionPct > 0
          ? Math.max(0.2, attack.damage * (1 - armorStats.damageReductionPct / 100))
          : attack.damage;

      if (
        st.gameMode === 'survival' &&
        attack.weaponType === 'sword' &&
        st.playerHealth - mitigatedAmount <= 0
      ) {
        const align = NPCManager.getInstance().beginNPCFinisherOnPlayer(
          attack.attackerId,
          { x: pos.current.x, y: pos.current.y, z: pos.current.z }
        );
        if (align) {
          dodgeRef.current.active = false;
          dodgeRef.current.type = 'none';
          counterRef.current.active = false;
          counterRef.current.dir = 'none';
          sprintBrakeRef.current.active = false;
          const pf = playerFinisherRef.current;
          pf.active = true;
          pf.role = 'victim';
          pf.partnerNpcId = attack.attackerId;
          pf.attackerName = attack.attackerName;
          pf.variant = align.variant;
          pf.elapsed = 0;
          pf.duration = align.duration;
          pf.preHitDone = false;
          pf.impaleDone = false;
          pf.withdrawDone = false;
          pf.alignX = align.alignPlayerX;
          pf.alignZ = align.alignPlayerZ;
          pf.charYaw = align.victimYaw;
          pf.lookYaw = align.attackerYaw;
          usePlayerStore.setState({ playerHealth: 1, lastDamageTime: Date.now() });
          fpTelemetryRef.current.hitImpactCount = (fpTelemetryRef.current.hitImpactCount ?? 0) + 1;
          fpTelemetryRef.current.hitImpactStrength = 1.1;
          SoundEngine.playSwordHitImpactSound(true, 0.85);
          return 'finisher';
        }
      }

      st.damagePlayer(attack.damage, `Golpe de ${attack.attackerName}`);
      vel.current.x += (pushDx / pushLen) * 3.8;
      vel.current.z += (pushDz / pushLen) * 3.8;
      if (fpTelemetryRef.current.onGround) vel.current.y = Math.max(vel.current.y, 1.8);
      fpTelemetryRef.current.hitImpactCount = (fpTelemetryRef.current.hitImpactCount ?? 0) + 1;
      fpTelemetryRef.current.hitImpactStrength = 0.85;
      SoundEngine.playSwordHitImpactSound(attack.weaponType === 'sword', 0.85);
      return 'hit';
    });

    return () => {
      NPCManager.getInstance().registerPlayerDefenseHandler(null);
      usePlayerStore.getState().savePlayerPosition(pos.current);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleBeforeUnload);
      contactShadowTexture.dispose();
      targetOutlineGeometry.dispose();
      clearPlayerControllerCaches();
    };
  }, [contactShadowTexture, targetOutlineGeometry]);

  const getBlock = (x: number, y: number, z: number): number => {
    return getCachedPlayerBlock(x, y, z);
  };

  const isSolid = (x: number, y: number, z: number) => {
    if (y <= MIN_WORLD_Y) return true;
    const bedrockZeroY = getBedrockZeroInternalY();
    if (y === bedrockZeroY) return true;
    if (playerFrameEnvState.hasMods) {
      const colKey = packColKey(x, z);
      if (ModifiedBlocksIndex.isColumnModified(playerFrameEnvState.worldId, playerFrameEnvState.mods, colKey)) {
        const mod = playerFrameEnvState.mods[`${x},${y},${z}`];
        if (mod !== undefined) return isSolidCollidableBlock(mod);
      }
    }
    const climateMod = GlobalClimateManager.getInstance().effectsSystem.getClimateModifiedBlock(x, y, z);
    if (climateMod) {
      return isSolidCollidableBlock(climateMod.appliedBlockId);
    }

    if (y > bedrockZeroY) {
      // Fast column height check for Overworld: avoid expensive tree/flora loops when in open air
      const surfH = getCachedSurfaceHeight(x, z).height;
      if (y > surfH + 18) return false; // Open air high above canopy
    }

    // Evaluate procedural/cached block (handles Overworld surface/caves and Inferno region)
    const b = getCachedPlayerBlock(x, y, z);
    return isSolidCollidableBlock(b);
  };

  const isHittable = (x: number, y: number, z: number) => {
    const b = getBlock(x, y, z);
    return b !== 0 && !isWaterBlock(b) && !isLavaBlock(b) && !isBloodBlock(b);
  };

  const getWaterSurfaceY = (x: number, y: number, z: number): number => {
    const b = getBlock(x, y, z);
    const cm = (window as any).chunkManager;
    if (isWaterBlock(b) || isBloodBlock(b)) {
      const bAbove = getBlock(x, y + 1, z);
      const hasAbove =
        isWaterBlock(bAbove) ||
        isBloodBlock(bAbove) ||
        Boolean(cm?.getWaterLayers && cm.getWaterLayers(x, y + 1, z) > 0);
      return hasAbove ? y + 1.0 : y + 0.9375;
    }
    if (cm && cm.getWaterLayers) {
      const layers = cm.getWaterLayers(x, y, z);
      if (layers > 0) {
        const bAbove = getBlock(x, y + 1, z);
        const hasAbove = isWaterBlock(bAbove) || cm.getWaterLayers(x, y + 1, z) > 0;
        return hasAbove ? y + 1.0 : y + Math.max(0.04, Math.min(0.92, (layers / 25) * 0.92));
      }
    }
    return -Infinity;
  };

  const isWater = (x: number, y: number, z: number): boolean => {
    return getWaterSurfaceY(x, y, z) > -10000;
  };

  const getWaterDepthInfo = (wx: number, wy: number, wz: number): { topY: number; depth: number } => {
    const bx = Math.floor(wx);
    const baseY = Math.floor(wy);
    const bz = Math.floor(wz);
    let topY = -Infinity;
    for (let dy = 0; dy <= 4; dy++) {
      const yCheck = baseY + dy;
      const sY = getWaterSurfaceY(bx, yCheck, bz);
      if (sY > -10000) {
        topY = Math.max(topY, sY);
        const aboveS = getWaterSurfaceY(bx, yCheck + 1, bz);
        if (aboveS <= -10000) {
          break;
        }
        if (dy === 4) {
          topY = Math.max(topY, yCheck + 2.0);
        }
      } else if (dy > 0 && topY > -10000) {
        break;
      }
    }
    const depth = topY > -10000 ? Math.max(0, topY - wy) : 0;
    return { topY, depth };
  };

  const isLava = (x: number, y: number, z: number): boolean => {
    const b = getBlock(x, y, z);
    if (isLavaBlock(b) || isSulfurLiquidBlock(b)) return true;
    const cm = (window as any).chunkManager;
    if (cm && cm.getLavaLayers && cm.getLavaLayers(x, y, z) > 0) return true;
    return false;
  };

  useEffect(() => {
    registerFragmentSolidChecker(isSolid);
    const applyKnockback = (kx: number, ky: number, kz: number) => {
      vel.current.x += kx;
      vel.current.y = Math.max(vel.current.y, ky);
      vel.current.z += kz;
    };
    CattleHerdManager.getInstance().setPlayerKnockbackHandler(applyKnockback);
    PoultryFlockManager.getInstance().setPlayerKnockbackHandler(applyKnockback);
    HorseManager.getInstance().setPlayerKnockbackHandler(applyKnockback);
    return () => {
      CattleHerdManager.getInstance().setPlayerKnockbackHandler(null);
      PoultryFlockManager.getInstance().setPlayerKnockbackHandler(null);
      HorseManager.getInstance().setPlayerKnockbackHandler(null);
    };
  }, []);

  const getTouchingInfernoPortalHit = (
    px: number,
    py: number,
    pz: number,
    h: number = 1.6,
    padXZ: number = 0.25,
    padY: number = 0.16
  ): { blockId: number; x: number; y: number; z: number } | null => {
    const r = 0.3;
    const minX = Math.floor(px - r - padXZ);
    const maxX = Math.floor(px + r + padXZ);
    const minY = Math.floor(py - padY);
    const maxY = Math.floor(py + h + padY);
    const minZ = Math.floor(pz - r - padXZ);
    const maxZ = Math.floor(pz + r + padXZ);

    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          const blk = getBlock(x, y, z);
          if (blk === ID_INFERNO_PORTAL || isInfernoPortalBlock(blk)) {
            return { blockId: blk, x, y, z };
          }
        }
      }
    }
    return null;
  };

  const getTouchingInfernoPortalBlockId = (
    px: number,
    py: number,
    pz: number,
    h: number = 1.6,
    padXZ: number = 0.25,
    padY: number = 0.16
  ): number => {
    const hit = getTouchingInfernoPortalHit(px, py, pz, h, padXZ, padY);
    return hit ? hit.blockId : 0;
  };

  const isTouchingInfernoPortal = (
    px: number,
    py: number,
    pz: number,
    h: number = 1.6,
    padXZ: number = 0.25,
    padY: number = 0.16
  ): boolean => {
    return getTouchingInfernoPortalBlockId(px, py, pz, h, padXZ, padY) > 0;
  };

  const getContextualBlockLocalBounds = (bId: number, x: number, y: number, z: number): LocalBlockBounds => {
    if (isCorpsePartBlock(bId)) {
      if (isCorpsePartBlock(getBlock(x, y + 1, z))) {
        return { minX: 0.08, maxX: 0.92, minY: 0.0, maxY: 1.0, minZ: 0.08, maxZ: 0.92 };
      }
      const below = getBlock(x, y - 1, z);
      if (isCorpsePartBlock(below) || isBloodBlock(below)) {
        return { minX: 0.10, maxX: 0.90, minY: 0.0, maxY: 0.65, minZ: 0.10, maxZ: 0.90 };
      }
    }
    return getBlockLocalBounds(bId);
  };

  let frameCollisionAccMs = 0;
  let frameEntityLogicAccMs = 0;

  const testAABB = (px: number, py: number, pz: number, h: number = 1.6) => {
    const colT0 = performance.now();
    try {
    const r = 0.3; // Player radius
    const eps = 0.001; // Epsilon to prevent edge catching

    const pMinX = px - r + eps;
    const pMaxX = px + r - eps;
    const pMinY = py + eps;
    const pMaxY = py + h - eps;
    const pMinZ = pz - r + eps;
    const pMaxZ = pz + r - eps;

    const minX = Math.floor(pMinX);
    const maxX = Math.floor(pMaxX);
    const minY = Math.floor(pMinY);
    const maxY = Math.floor(pMaxY);
    const minZ = Math.floor(pMinZ);
    const maxZ = Math.floor(pMaxZ);

    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          const bId = getBlock(x, y, z);
          if (!isSolidCollidableBlock(bId)) continue;

          // Check exact sub-block collision bounds for modified blocks or surface/canopy blocks
          const bounds = getContextualBlockLocalBounds(bId, x, y, z);

          if (
            pMaxX > x + bounds.minX &&
            pMinX < x + bounds.maxX &&
            pMaxY > y + bounds.minY &&
            pMinY < y + bounds.maxY &&
            pMaxZ > z + bounds.minZ &&
            pMinZ < z + bounds.maxZ
          ) {
            return true;
          }
        }
      }
    }
    return false;
    } finally {
      frameCollisionAccMs += performance.now() - colT0;
    }
  };

  const getHighestCollidingFloorY = (px: number, py: number, pz: number): number => {
    const colT0 = performance.now();
    try {
    const r = 0.3;
    const eps = 0.001;
    const pMinX = px - r + eps;
    const pMaxX = px + r - eps;
    // Only sample floor blocks near the player's feet so ceiling/wall blocks never corrupt floor height
    const pMinY = py - 0.06;
    const pMaxY = py + 0.52;
    const pMinZ = pz - r + eps;
    const pMaxZ = pz + r - eps;

    const minX = Math.floor(pMinX);
    const maxX = Math.floor(pMaxX);
    const minY = Math.floor(pMinY);
    const maxY = Math.floor(pMaxY);
    const minZ = Math.floor(pMinZ);
    const maxZ = Math.floor(pMaxZ);

    let bestTopY = -Infinity;
    let found = false;

    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          const bId = getBlock(x, y, z);
          if (!isSolidCollidableBlock(bId)) continue;
          const bounds = getContextualBlockLocalBounds(bId, x, y, z);
          const blockTopY = y + bounds.maxY;
          if (
            pMaxX > x + bounds.minX &&
            pMinX < x + bounds.maxX &&
            pMaxY > y + bounds.minY &&
            pMinY < blockTopY &&
            blockTopY <= py + 0.56 &&
            pMaxZ > z + bounds.minZ &&
            pMinZ < z + bounds.maxZ
          ) {
            if (!found || blockTopY > bestTopY) {
              bestTopY = blockTopY;
              found = true;
            }
          }
        }
      }
    }
    return found ? bestTopY : py;
    } finally {
      frameCollisionAccMs += performance.now() - colT0;
    }
  };

  const raycastBlockHitbox = (
    origX: number,
    origY: number,
    origZ: number,
    dirX: number,
    dirY: number,
    dirZ: number,
    maxReach: number
  ): {
    blockId: number;
    x: number;
    y: number;
    z: number;
    placeX: number;
    placeY: number;
    placeZ: number;
    face: string;
    distance: number;
    bounds: LocalBlockBounds;
    subSlot?: number;
    hitPointX: number;
    hitPointY: number;
    hitPointZ: number;
  } | null => {
    const step = 0.05;
    let lastCheckedX = NaN;
    let lastCheckedY = NaN;
    let lastCheckedZ = NaN;

    const invDirX = Math.abs(dirX) > 1e-6 ? 1 / dirX : 1e9;
    const invDirY = Math.abs(dirY) > 1e-6 ? 1 / dirY : 1e9;
    const invDirZ = Math.abs(dirZ) > 1e-6 ? 1 / dirZ : 1e9;

    const intersectBounds = (bx: number, by: number, bz: number, bounds: LocalBlockBounds) => {
      const tx1 = (bx + bounds.minX - origX) * invDirX;
      const tx2 = (bx + bounds.maxX - origX) * invDirX;
      const tMinX = Math.min(tx1, tx2);
      const tMaxX = Math.max(tx1, tx2);

      const ty1 = (by + bounds.minY - origY) * invDirY;
      const ty2 = (by + bounds.maxY - origY) * invDirY;
      const tMinY = Math.min(ty1, ty2);
      const tMaxY = Math.max(ty1, ty2);

      const tz1 = (bz + bounds.minZ - origZ) * invDirZ;
      const tz2 = (bz + bounds.maxZ - origZ) * invDirZ;
      const tMinZ = Math.min(tz1, tz2);
      const tMaxZ = Math.max(tz1, tz2);

      const tNear = Math.max(tMinX, tMinY, tMinZ);
      const tFar = Math.min(tMaxX, tMaxY, tMaxZ);
      if (tFar >= Math.max(0, tNear) && tNear <= maxReach) {
        let face = 'Topo (+Y)';
        let nx = 0;
        let ny = 1;
        let nz = 0;

        if (tNear === tMinY) {
          if (dirY < 0) {
            face = 'Topo (+Y)';
            ny = 1;
          } else {
            face = 'Base (-Y)';
            ny = -1;
          }
        } else if (tNear === tMinX) {
          ny = 0;
          if (dirX < 0) {
            face = 'Leste (+X)';
            nx = 1;
          } else {
            face = 'Oeste (-X)';
            nx = -1;
          }
        } else {
          ny = 0;
          if (dirZ < 0) {
            face = 'Sul (+Z)';
            nz = 1;
          } else {
            face = 'Norte (-Z)';
            nz = -1;
          }
        }
        return { tNear, face, nx, ny, nz };
      }
      return null;
    };

    for (let d = 0.0; d <= maxReach; d += step) {
      const rx = origX + dirX * d;
      const ry = origY + dirY * d;
      const rz = origZ + dirZ * d;
      const bx = Math.floor(rx);
      const by = Math.floor(ry);
      const bz = Math.floor(rz);

      if (bx === lastCheckedX && by === lastCheckedY && bz === lastCheckedZ) continue;
      lastCheckedX = bx;
      lastCheckedY = by;
      lastCheckedZ = bz;

      if (!isHittable(bx, by, bz)) continue;
      const bId = getBlock(bx, by, bz);
      if (bId <= 0) continue;

      const cluster = playerFrameEnvState.floraClusters[`${bx},${by},${bz}`];
      if (cluster) {
        let bestQ = -1;
        let bestTNear = Infinity;
        let bestFace = 'Topo (+Y)';
        let bestNx = 0;
        let bestNy = 1;
        let bestNz = 0;
        let bestBounds = FULL_BLOCK_BOUNDS;
        for (let q = 0; q < 4; q++) {
          const slotBlk = cluster[q];
          if (!slotBlk || slotBlk <= 0) continue;
          const qBounds = getFloraSubSlotBounds(q);
          const qHit = intersectBounds(bx, by, bz, qBounds);
          if (qHit && qHit.tNear < bestTNear) {
            bestQ = q;
            bestTNear = qHit.tNear;
            bestFace = qHit.face;
            bestNx = qHit.nx;
            bestNy = qHit.ny;
            bestNz = qHit.nz;
            bestBounds = qBounds;
          }
        }
        if (bestQ >= 0) {
          const clampedT = Math.max(0, bestTNear);
          return {
            blockId: cluster[bestQ],
            x: bx,
            y: by,
            z: bz,
            placeX: bx + bestNx,
            placeY: by + bestNy,
            placeZ: bz + bestNz,
            face: bestFace,
            distance: Math.round(clampedT * 10) / 10,
            bounds: bestBounds,
            subSlot: bestQ,
            hitPointX: origX + dirX * clampedT,
            hitPointY: origY + dirY * clampedT,
            hitPointZ: origZ + dirZ * clampedT,
          };
        }
        continue;
      }

      const bounds = getContextualBlockLocalBounds(bId, bx, by, bz);
      const res = intersectBounds(bx, by, bz, bounds);
      if (res) {
        const clampedT = Math.max(0, res.tNear);
        return {
          blockId: bId,
          x: bx,
          y: by,
          z: bz,
          placeX: bx + res.nx,
          placeY: by + res.ny,
          placeZ: bz + res.nz,
          face: res.face,
          distance: Math.round(clampedT * 10) / 10,
          bounds,
          hitPointX: origX + dirX * clampedT,
          hitPointY: origY + dirY * clampedT,
          hitPointZ: origZ + dirZ * clampedT,
        };
      }
    }
    return null;
  };

  useFrame((state, rawDelta) => {
    frameCollisionAccMs = 0;
    frameEntityLogicAccMs = 0;
    const pcT0 = performance.now();
    try {
    refreshFrameMods();
    const s = getPlayerDomainState();
    const delta = Math.min(rawDelta, 0.05);

    const inputState = useInputStore.getState();
    const heightProf = getBodyHeightProfile(s.characterAppearance?.bodyHeight);
    const standingHeight = Math.min(1.94, 1.6 * heightProf.eyeHeightRatio);
    const crouchHeight = Math.min(1.38, 1.05 * heightProf.eyeHeightRatio);
    const proneHeight = Math.min(0.62, 0.56 * heightProf.heightScale);
    const wantProneRaw =
      (inputState.proneToggled || dolphinDiveRef.current.active) &&
      !s.isFlying &&
      !s.mountedHorseId &&
      !s.seatedFurniture &&
      !s.isInWater;
    const wantCrouchRaw = !wantProneRaw && (s.holdingCrouch || s.crouchToggled) && !s.isFlying;
    const blockedInProne =
      !wantProneRaw &&
      wasProneRef.current &&
      !s.isFlying &&
      !s.mountedHorseId &&
      !s.seatedFurniture &&
      testAABB(pos.current.x, pos.current.y, pos.current.z, crouchHeight) &&
      !testAABB(pos.current.x, pos.current.y, pos.current.z, proneHeight);
    const blockedFromStanding =
      !wantCrouchRaw &&
      !wantProneRaw &&
      !blockedInProne &&
      (wasCrouchingRef.current || wasProneRef.current) &&
      !s.isFlying &&
      testAABB(pos.current.x, pos.current.y, pos.current.z, standingHeight) &&
      !testAABB(pos.current.x, pos.current.y, pos.current.z, crouchHeight);
    const isProne =
      (wantProneRaw || blockedInProne) &&
      !s.isFlying &&
      !s.mountedHorseId &&
      !s.seatedFurniture;
    const isCrouching = !isProne && (wantCrouchRaw || blockedFromStanding);
    const prevProneState = wasProneRef.current;
    const prevCrouchState = wasCrouchingRef.current;
    wasProneRef.current = isProne;
    wasCrouchingRef.current = isCrouching;
    const playerHeight = isProne ? proneHeight : isCrouching ? crouchHeight : standingHeight;

    if (isProne) {
      proneGetupRef.current.active = false;
      proneGetupRef.current.elapsed = 0;
    } else if (
      prevProneState &&
      !s.isFlying &&
      !s.mountedHorseId &&
      !s.seatedFurniture &&
      !s.isInWater &&
      !dolphinDiveRef.current.active
    ) {
      proneGetupRef.current.active = true;
      proneGetupRef.current.elapsed = 0;
      proneGetupRef.current.toCrouch = isCrouching;
      proneGetupRef.current.duration = isCrouching ? 0.64 : 0.80;
    }

    // Handle instant teleport command
    const tp = s.teleportTarget;
    if (tp && tp.timestamp > lastTeleportTimestamp.current) {
      lastTeleportTimestamp.current = tp.timestamp;
      pos.current.set(tp.x, tp.y, tp.z);
      vel.current.set(0, 0, 0);

      // Safe unstuck: ensure player isn't embedded in solid terrain
      for (let dy = 0; dy <= 12; dy += 0.5) {
        if (!testAABB(pos.current.x, pos.current.y + dy, pos.current.z, playerHeight)) {
          pos.current.y += dy;
          break;
        }
      }

      lastSavedPos.current.copy(pos.current);
      s.savePlayerPosition(pos.current);
      s.setPlayerPosition({ x: pos.current.x, y: pos.current.y, z: pos.current.z });
      const newCx = Math.floor(pos.current.x / CHUNK_SIZE);
      const newCz = Math.floor(pos.current.z / CHUNK_SIZE);
      s.setPlayerChunk(newCx, newCz);
      const cm = (window as any).chunkManager;
      if (cm && typeof cm.getIsInfernoRealm === 'function') {
        const destInferno = pos.current.y < getBedrockZeroInternalY();
        if (cm.getIsInfernoRealm() !== destInferno && typeof cm.setVerticalRealm === 'function') {
          cm.setVerticalRealm(destInferno, newCx, newCz);
        }
      }
    }

    // Controlled Portal do Inferno teleportation state machine (Seção 3.2):
    // 1. Detect contact -> 2. Confirm portal block -> 3. Check in-progress lock ->
    // 4. Calculate valid Central Island destination -> 5. Request chunk loading ->
    // 6. Confirm real terrain & player headroom -> 7. Execute teleport ->
    // 8. Confirm arrival -> 9. Release in-progress state (including on failure)
    if (portalTeleportPendingRef.current) {
      vel.current.set(0, 0, 0);
      const dest = portalTeleportDestRef.current;
      const cm = (window as any).chunkManager;
      const elapsed = performance.now() - portalTeleportStartTimeRef.current;

      if (!dest || !Number.isFinite(dest.x) || !Number.isFinite(dest.y) || !Number.isFinite(dest.z)) {
        // Step 9: Release in-progress state cleanly on invalid destination
        cm?.clearInfernoPreload?.();
        portalTeleportPendingRef.current = false;
        portalTeleportDestRef.current = null;
        portalContactLockRef.current = false;
      } else {
        const destReady =
          cm && typeof cm.isInfernoChunkReadyAtWorldPos === 'function'
            ? cm.isInfernoChunkReadyAtWorldPos(dest.x, dest.z)
            : elapsed > 120;

        // Step 5 & 6: Wait until destination chunk mesh is ready (or controlled timeout)
        if (destReady || elapsed > 900) {
          try {
            blockCache.clear();
            heightCache.clear();
            let targetY = dest.y;
            let foundClearSpace = false;

            // Step 6: Confirm real solid floor underneath and clear player headroom
            for (let dy = 0; dy <= 14; dy += 0.5) {
              const candidateY = dest.y + dy;
              const floorBlock = getBlock(Math.floor(dest.x), Math.floor(candidateY) - 1, Math.floor(dest.z));
              if (
                floorBlock > 0 &&
                !testAABB(dest.x, candidateY, dest.z, playerHeight)
              ) {
                targetY = candidateY;
                foundClearSpace = true;
                break;
              }
            }

            if (!foundClearSpace) {
              for (let dy = 0; dy <= 14; dy += 0.5) {
                if (!testAABB(dest.x, dest.y + dy, dest.z, playerHeight)) {
                  targetY = dest.y + dy;
                  foundClearSpace = true;
                  break;
                }
              }
            }

            if (foundClearSpace) {
              // Step 7: Execute teleport using the player movement & store API
              pos.current.set(dest.x, targetY, dest.z);
              vel.current.set(0, 0, 0);
              yaw.current = 0;
              pitch.current = 0.08;

              // Step 8: Confirm player arrived at the intended coordinates
              const arrived =
                Math.abs(pos.current.x - dest.x) < 0.01 &&
                Math.abs(pos.current.y - targetY) < 0.01 &&
                Math.abs(pos.current.z - dest.z) < 0.01;

              if (arrived) {
                lastSavedPos.current.copy(pos.current);
                s.savePlayerPosition(pos.current);
                s.setPlayerPosition({ x: pos.current.x, y: pos.current.y, z: pos.current.z });
                s.setPlayerYaw(yaw.current);
                const destCx = Math.floor(pos.current.x / CHUNK_SIZE);
                const destCz = Math.floor(pos.current.z / CHUNK_SIZE);
                s.setPlayerChunk(destCx, destCz);
                lastPortalTeleportTimeRef.current = performance.now();
                portalContactLockRef.current = true;
              } else {
                portalContactLockRef.current = false;
              }
            } else {
              portalContactLockRef.current = false;
            }
          } catch (_tpErr) {
            portalContactLockRef.current = false;
          } finally {
            // Step 9: Always release in-progress teleport state
            cm?.clearInfernoPreload?.();
            portalTeleportPendingRef.current = false;
            portalTeleportDestRef.current = null;
          }
        }
      }
    }

    // Detect Respawn & non-finisher Survival death transitions cleanly
    if (!s.isPlayerDead && wasPlayerDeadRef.current) {
      playerFinisherRef.current.active = false;
      playerFinisherRef.current.role = 'none';
      playerRagdollRef.current.active = false;
      playerRagdollRef.current.deathTimer = 0;
      playerBloodQueueRef.current.length = 0;
      playerBloodResetCountRef.current += 1;
    } else if (
      s.isPlayerDead &&
      !playerFinisherRef.current.active &&
      !playerRagdollRef.current.active
    ) {
      playerRagdollRef.current.active = true;
      playerRagdollRef.current.deathTimer = 0;
      const spdH = Math.hypot(vel.current.x, vel.current.z);
      playerRagdollRef.current.impulseX =
        spdH > 0.35 ? vel.current.x * 0.72 : -Math.sin(charYawSmoothRef.current) * 1.45;
      playerRagdollRef.current.impulseZ =
        spdH > 0.35 ? vel.current.z * 0.72 : -Math.cos(charYawSmoothRef.current) * 1.45;
      playerRagdollRef.current.deathYaw = charYawSmoothRef.current;
    }
    wasPlayerDeadRef.current = s.isPlayerDead;

    const pfState = playerFinisherRef.current;
    const prState = playerRagdollRef.current;

    if (pfState.active) {
      pfState.elapsed += delta;
      const pfU = Math.min(1, pfState.elapsed / Math.max(0.1, pfState.duration));
      if (pfState.role === 'victim') {
        const spec = FINISHER_VARIANT_SPECS[pfState.variant] ?? FINISHER_VARIANT_SPECS[0];
        const fwdX = Math.sin(charYawSmoothRef.current);
        const fwdZ = Math.cos(charYawSmoothRef.current);
        if (pfU >= spec.preHitAt && !pfState.preHitDone) {
          pfState.preHitDone = true;
          if (pfState.variant === 1) {
            SoundEngine.playSwordHitImpactSound(false, 0.85);
          } else if (pfState.variant === 2) {
            playerBloodQueueRef.current.push(
              computeAnatomicalBloodHit({
                victimX: pos.current.x, victimY: pos.current.y, victimZ: pos.current.z, victimYaw: charYawSmoothRef.current,
                hitX: pos.current.x + fwdX * 0.16, hitY: pos.current.y + 0.96, hitZ: pos.current.z + fwdZ * 0.16,
                attackerX: pos.current.x + fwdX, attackerZ: pos.current.z + fwdZ,
              })
            );
            emitBloodDroplets(pos.current.x + fwdX * 0.18, pos.current.y + 0.98, pos.current.z + fwdZ * 0.18, fwdX * 0.7, 0.45, fwdZ * 0.7, 10);
            SoundEngine.playSwordHitImpactSound(true, 0.88);
          } else if (pfState.variant === 3) {
            playerBloodQueueRef.current.push(
              computeAnatomicalBloodHit({
                victimX: pos.current.x, victimY: pos.current.y, victimZ: pos.current.z, victimYaw: charYawSmoothRef.current,
                hitX: pos.current.x + fwdX * 0.16, hitY: pos.current.y + 0.54, hitZ: pos.current.z + fwdZ * 0.16,
                attackerX: pos.current.x + fwdX, attackerZ: pos.current.z + fwdZ,
              })
            );
            emitBloodDroplets(pos.current.x + fwdX * 0.16, pos.current.y + 0.56, pos.current.z + fwdZ * 0.16, fwdX * 0.6, 0.3, fwdZ * 0.6, 9);
            SoundEngine.playSwordHitImpactSound(true, 0.88);
          }
        }
        if (pfU >= spec.impaleAt && !pfState.impaleDone) {
          pfState.impaleDone = true;
          const impaleY =
            pfState.variant === 1
              ? pos.current.y + 1.44
              : pfState.variant === 2
              ? pos.current.y + 1.18
              : pfState.variant === 3
              ? pos.current.y + 0.92
              : pos.current.y + 1.24;
          playerBloodQueueRef.current.push(
            computeAnatomicalBloodHit({
              victimX: pos.current.x,
              victimY: pos.current.y,
              victimZ: pos.current.z,
              victimYaw: charYawSmoothRef.current,
              hitX: pos.current.x + fwdX * 0.15,
              hitY: impaleY,
              hitZ: pos.current.z + fwdZ * 0.15,
              attackerX: pos.current.x + fwdX,
              attackerZ: pos.current.z + fwdZ,
              isFinisherImpale: true,
            })
          );
          emitBloodDroplets(pos.current.x + fwdX * 0.14, impaleY, pos.current.z + fwdZ * 0.14, fwdX * 0.45, 0.4, fwdZ * 0.45, 12);
          emitBloodDroplets(pos.current.x - fwdX * 0.2, impaleY - 0.04, pos.current.z - fwdZ * 0.2, -fwdX, 0.24, -fwdZ, 14);
          SoundEngine.playSwordFinisherImpaleSound(0.94);
        }
        if (pfU >= spec.withdrawAt && !pfState.withdrawDone) {
          pfState.withdrawDone = true;
          prState.active = true;
          prState.deathTimer = 0;
          const fX = Math.sin(pfState.charYaw);
          const fZ = Math.cos(pfState.charYaw);
          const rightX = -fZ;
          const rightZ = fX;
          if (pfState.variant === 2) {
            prState.impulseX = fX * 1.15 - rightX * 0.45;
            prState.impulseZ = fZ * 1.15 - rightZ * 0.45;
          } else if (pfState.variant === 3) {
            prState.impulseX = -rightX * 1.45 - fX * 0.75;
            prState.impulseZ = -rightZ * 1.45 - fZ * 0.75;
          } else if (pfState.variant === 4) {
            prState.impulseX = rightX * 1.95 - fX * 1.25;
            prState.impulseZ = rightZ * 1.95 - fZ * 1.25;
          } else {
            prState.impulseX = -fX * 2.15;
            prState.impulseZ = -fZ * 2.15;
          }
          prState.deathYaw = pfState.charYaw;
          emitBloodDroplets(pos.current.x + fX * 0.16, pos.current.y + 1.20, pos.current.z + fZ * 0.16, fX, 0.42, fZ, 10);
          SoundEngine.playSwordFinisherWithdrawSound(0.85);
          usePlayerStore.setState({ lastDamageTime: 0 });
          s.damagePlayer(999, `Finalizado por ${pfState.attackerName || 'espada'}`);
          pfState.active = false;
          pfState.role = 'none';
        }
      } else if (pfU >= 1.0) {
        pfState.active = false;
        pfState.role = 'none';
      }
    }

    if (prState.active) {
      prState.deathTimer += delta;
    }

    const finisherLocked = playerFinisherRef.current.active || playerRagdollRef.current.active;

    const modalOpen =
      !s.worldLoaded ||
      s.isInventoryOpen ||
      s.isCharacterStatusOpen ||
      s.isSettingsOpen ||
      s.isChatOpen ||
      s.isWorldSettingsOpen ||
      s.isCharacterCreatorOpen ||
      s.activeWardrobeModal !== null ||
      s.activeNpcModalId !== null ||
      s.isPlayerDead ||
      finisherLocked;

    if (modalOpen && s.actionJump) {
      s.consumeJump();
    }

    if (!s.worldLoaded) {
      vel.current.set(0, 0, 0);
    }

    // Apply Look
    if (s.lookDelta.x !== 0 || s.lookDelta.y !== 0) {
      if (!modalOpen) {
        yaw.current -= s.lookDelta.x * 0.005;
        pitch.current -= s.lookDelta.y * 0.005;
        pitch.current = Math.max(-Math.PI / 2 + 0.1, Math.min(Math.PI / 2 - 0.1, pitch.current));
      }
      s.resetLookDelta();
    }

    // Physics Params modulated by Storm Core Modding Engine
    const modPhysics = ModManager.getInstance().getCombinedPhysicsModifiers();
    const isSurvivalMode = s.gameMode === 'survival';
    const canUseShield = isShieldItem(s.equippedArmor?.shield) || isShieldItem(s.selectedBlock);
    const isShieldHoldInput = canUseShield && !modalOpen && Boolean(s.holdingBlock);
    const canSprintSurvival = !isSurvivalMode || s.playerHunger > 6;
    const rawRequestedSprintTier: 'walk' | 'run' | 'fast' =
      isCrouching || isProne || !canSprintSurvival || isShieldHoldInput
        ? 'walk'
        : s.holdingSprint
        ? s.holdingSprintTier === 'fast' || s.sprintTier === 'fast'
          ? 'fast'
          : 'run'
        : s.sprintTier !== 'walk'
        ? s.sprintTier
        : s.sprintToggled
        ? 'run'
        : 'walk';
    const wantsSprint = rawRequestedSprintTier !== 'walk';
    let sprintTierNow: 'walk' | 'run' | 'fast' =
      wantsSprint && (s.isFlying || !isSurvivalMode || !staminaDepletedRef.current)
        ? rawRequestedSprintTier
        : 'walk';
    let isSprinting = sprintTierNow !== 'walk';
    const walkSpeedMult = modPhysics.walkSpeedMultiplier || 1.0;
    const flySpeed =
      (rawRequestedSprintTier === 'fast' ? 28 : rawRequestedSprintTier === 'run' ? 20 : 12) *
      walkSpeedMult;
    const flyVerticalSpeed =
      (rawRequestedSprintTier === 'fast' ? 18.5 : rawRequestedSprintTier === 'run' ? 15.2 : 12) *
      walkSpeedMult;
    const gravity = 25 * (modPhysics.gravityMultiplier || 1.0);
    const jumpForce = 9 * (modPhysics.jumpForceMultiplier || 1.0);
    const playerRadius = 0.3;

    // Intent
    let rawMoveX = 0;
    let rawMoveZ = 0;
    if (modalOpen) {
      _moveVec.set(0, 0, 0);
    } else {
      _moveVec.set(s.joystickMove.x, 0, s.joystickMove.y);

      // Desktop keyboard support fallback
      if (_moveVec.lengthSq() === 0) {
        const keys = s.keys || {};
        if (keys['KeyW'] || keys['ArrowUp']) _moveVec.z -= 1;
        if (keys['KeyS'] || keys['ArrowDown']) _moveVec.z += 1;
        if (keys['KeyA'] || keys['ArrowLeft']) _moveVec.x -= 1;
        if (keys['KeyD'] || keys['ArrowRight']) _moveVec.x += 1;
        if (_moveVec.lengthSq() > 0) _moveVec.normalize();
      }
      rawMoveX = _moveVec.x;
      rawMoveZ = _moveVec.z;
    }

    // Handle Seated Medieval Furniture (Chairs, Benches, Thrones, Canopy Beds)
    let activeSeat = s.seatedFurniture;
    if (activeSeat) {
      const seatBlockNow = getBlock(activeSeat.x, activeSeat.y, activeSeat.z);
      const wantStandUp =
        !isSittableFurnitureBlock(seatBlockNow) ||
        s.actionJump ||
        s.holdingJump ||
        s.holdingCrouch ||
        s.actionDismountHorse;
      if (wantStandUp) {
        if (s.actionJump) s.consumeJump();
        if (s.actionDismountHorse) s.consumeDismountHorse();
        s.standUpFromFurniture();
        pos.current.set(activeSeat.x + 0.5, activeSeat.y + 0.65, activeSeat.z + 0.5);
        vel.current.set(0, 2.1, 0);
        activeSeat = null;
        forceWailaUpdate.current = true;
      }
    }

    // Handle Horse Taming (Carinho), Mounting, Dismounting, and Mounted Riding Physics
    let activeMount = s.mountedHorseId
      ? HorseManager.getInstance().getHorseById(s.mountedHorseId)
      : undefined;
    if (s.mountedHorseId && (!activeMount || activeMount.state === 'dead' || activeMount.health <= 0)) {
      HorseManager.getInstance().dismountCurrentHorse();
      activeMount = undefined;
      mountAnimTimerRef.current = 0;
    }

    if (s.actionDismountHorse) {
      s.consumeDismountHorse();
      if (activeMount) {
        const hYaw = activeMount.yaw;
        const sideOffsets = [
          { dx: Math.cos(hYaw) * 1.15, dz: -Math.sin(hYaw) * 1.15 },
          { dx: -Math.cos(hYaw) * 1.15, dz: Math.sin(hYaw) * 1.15 },
          { dx: -Math.sin(hYaw) * 1.25, dz: -Math.cos(hYaw) * 1.25 },
          { dx: 0, dz: 0 },
        ];
        let dismountX = activeMount.x;
        let dismountY = activeMount.y + 0.15;
        let dismountZ = activeMount.z;
        for (const off of sideOffsets) {
          const cx = activeMount.x + off.dx;
          const cz = activeMount.z + off.dz;
          const cy = activeMount.y + 0.1;
          if (!testAABB(cx, cy, cz, 1.6)) {
            dismountX = cx;
            dismountY = cy;
            dismountZ = cz;
            break;
          } else if (!testAABB(cx, cy + 1.0, cz, 1.6)) {
            dismountX = cx;
            dismountY = cy + 1.0;
            dismountZ = cz;
            break;
          }
        }
        pos.current.set(dismountX, dismountY, dismountZ);
        vel.current.set(0, 1.6, 0);
        HorseManager.getInstance().dismountCurrentHorse();
        activeMount = undefined;
        mountAnimTimerRef.current = 0;
        forceWailaUpdate.current = true;
      }
    }

    if (s.actionTameHorse) {
      s.consumeTameHorse();
      const targetHorseId =
        s.lookedAtAnimal?.kind === 'horse' ? s.lookedAtAnimal.id : null;
      let targetHorse = targetHorseId
        ? HorseManager.getInstance().getHorseById(targetHorseId)
        : undefined;
      if (!targetHorse) {
        _moveEuler.set(pitch.current, yaw.current, 0, 'YXZ');
        _rayDir.set(0, 0, -1).applyEuler(_moveEuler);
        const hHit = HorseManager.getInstance().raycastHorse(
          pos.current.x,
          pos.current.y + playerHeight,
          pos.current.z,
          _rayDir.x,
          _rayDir.y,
          _rayDir.z,
          6.5,
          true
        );
        targetHorse = hHit?.entity;
      }
      if (targetHorse && targetHorse.state !== 'dead') {
        pettingTimerRef.current = 0.92;
        HorseManager.getInstance().petHorse(
          targetHorse.id,
          pos.current.x,
          pos.current.y,
          pos.current.z
        );
        forceWailaUpdate.current = true;
      }
    }

    if (s.actionMountHorse || s.actionTameOrMountHorse) {
      if (s.actionMountHorse) s.consumeMountHorse();
      if (s.actionTameOrMountHorse) s.consumeTameOrMountHorse();

      // Check if player is looking at an NPC first
      const lookedNpcId =
        s.lookedAtAnimal?.kind === 'npc' ? s.lookedAtAnimal.id : null;
      let targetNpc = lookedNpcId
        ? NPCManager.getInstance().getNPCById(lookedNpcId)
        : undefined;
      if (!targetNpc) {
        _moveEuler.set(pitch.current, yaw.current, 0, 'YXZ');
        _rayDir.set(0, 0, -1).applyEuler(_moveEuler);
        const npcHit = NPCManager.getInstance().raycastNPC(
          pos.current.x,
          pos.current.y + playerHeight,
          pos.current.z,
          _rayDir.x,
          _rayDir.y,
          _rayDir.z,
          7.0,
          true
        );
        targetNpc = npcHit?.entity;
      }
      if (targetNpc) {
        NPCManager.getInstance().interactWithNPC(targetNpc.id, 'greet');
        s.setActiveNpcModalId(targetNpc.id);
        forceWailaUpdate.current = true;
      } else if (!activeMount) {
        const targetHorseId =
          s.lookedAtAnimal?.kind === 'horse' ? s.lookedAtAnimal.id : null;
        let targetHorse = targetHorseId
          ? HorseManager.getInstance().getHorseById(targetHorseId)
          : undefined;
        if (!targetHorse) {
          _moveEuler.set(pitch.current, yaw.current, 0, 'YXZ');
          _rayDir.set(0, 0, -1).applyEuler(_moveEuler);
          const hHit = HorseManager.getInstance().raycastHorse(
            pos.current.x,
            pos.current.y + playerHeight,
            pos.current.z,
            _rayDir.x,
            _rayDir.y,
            _rayDir.z,
            6.5,
            true
          );
          targetHorse = hHit?.entity;
        }
        if (targetHorse && targetHorse.state !== 'dead') {
          if (!targetHorse.isTamed) {
            pettingTimerRef.current = 0.92;
            HorseManager.getInstance().petHorse(
              targetHorse.id,
              pos.current.x,
              pos.current.y,
              pos.current.z
            );
          } else {
            const mounted = HorseManager.getInstance().mountHorse(targetHorse.id);
            if (mounted) {
              activeMount = mounted;
              mountStartPosRef.current.copy(pos.current);
              mountStartYawRef.current = yaw.current;
              mountAnimTimerRef.current = 0.72;
              horseSpeedRef.current = 0;
              horseVelYRef.current = 0;
              horseOnGroundRef.current = true;
              if (s.isFlying) s.toggleFlight();
            }
          }
          forceWailaUpdate.current = true;
        } else {
          // Check if player is looking at a Medieval Chair/Throne/Bench or Wardrobe when pressing [G]
          _moveEuler.set(pitch.current, yaw.current, 0, 'YXZ');
          _rayDir.set(0, 0, -1).applyEuler(_moveEuler);
          const furnHit = raycastBlockHitbox(
            pos.current.x,
            pos.current.y + playerHeight,
            pos.current.z,
            _rayDir.x,
            _rayDir.y,
            _rayDir.z,
            5.5
          );
          if (furnHit && furnHit.blockId > 0) {
            if (isSittableFurnitureBlock(furnHit.blockId)) {
              if (
                activeSeat &&
                activeSeat.x === furnHit.x &&
                activeSeat.y === furnHit.y &&
                activeSeat.z === furnHit.z
              ) {
                s.standUpFromFurniture();
                pos.current.set(furnHit.x + 0.5, furnHit.y + 0.65, furnHit.z + 0.5);
                activeSeat = null;
              } else {
                const decFurn = decodeMedievalFurnitureBlock(furnHit.blockId);
                const seatH = decFurn?.archetype.seatHeight ?? 0.5;
                if (s.isFlying) s.toggleFlight();
                const nextSeat = {
                  x: furnHit.x,
                  y: furnHit.y,
                  z: furnHit.z,
                  blockId: furnHit.blockId,
                  seatHeight: seatH,
                  yaw: yaw.current,
                };
                s.sitOnFurniture(nextSeat);
                activeSeat = nextSeat;
                pos.current.set(furnHit.x + 0.5, furnHit.y + seatH - 0.38, furnHit.z + 0.5);
                vel.current.set(0, 0, 0);
              }
              forceWailaUpdate.current = true;
            } else if (isWardrobeFurnitureBlock(furnHit.blockId)) {
              try {
                if (document.pointerLockElement) document.exitPointerLock?.();
              } catch {
                // ignore
              }
              s.openWardrobeModal(furnHit.x, furnHit.y, furnHit.z, furnHit.blockId);
              forceWailaUpdate.current = true;
            }
          } else if (activeSeat) {
            s.standUpFromFurniture();
            pos.current.set(activeSeat.x + 0.5, activeSeat.y + 0.65, activeSeat.z + 0.5);
            activeSeat = null;
          }
        }
      }
    }

    if (pettingTimerRef.current > 0) {
      pettingTimerRef.current = Math.max(0, pettingTimerRef.current - delta);
    }

    const moving = _moveVec.lengthSq() > 0.01;
    const dg = dodgeRef.current;
    const ct = counterRef.current;
    const kick = kickRef.current;
    const dd = dolphinDiveRef.current;
    const pg = proneGetupRef.current;
    const pe = proneEntryRef.current;

    if (wallKnockTimerRef.current > 0) {
      wallKnockTimerRef.current = Math.max(0, wallKnockTimerRef.current - delta);
    }
    if (decoyThrowTimerRef.current > 0) {
      decoyThrowTimerRef.current = Math.max(0, decoyThrowTimerRef.current - delta);
    }
    if (cqcActionTimerRef.current > 0) {
      cqcActionTimerRef.current = Math.max(0, cqcActionTimerRef.current - delta);
    }
    if (dd.active) {
      dd.elapsed += delta;
      if (dd.elapsed >= dd.duration * 0.52 && !dd.landedThud) {
        dd.landedThud = true;
        StealthSystem.getInstance().emitNoise(pos.current.x, pos.current.y, pos.current.z, 9.5, 0.58, 'dive', 1.4);
      }
      if (dd.elapsed >= dd.duration) {
        dd.active = false;
        dd.elapsed = 0;
      }
    }
    if (pg.active) {
      pg.elapsed += delta;
      if (s.isFlying || activeMount || activeSeat || s.isInWater || dd.active || dg.active) {
        pg.active = false;
        pg.elapsed = 0;
      } else if (pg.elapsed >= pg.duration) {
        pg.active = false;
        pg.elapsed = 0;
      }
    }
    const isProneOrDive = isProne || dd.active || (pg.active && pg.elapsed < 0.45);

    if (dg.active) {
      dg.elapsed += delta;
      if (dg.elapsed >= dg.duration) {
        dg.active = false;
        dg.type = 'none';
        dg.elapsed = 0;
      }
    }

    if (ct.active) {
      ct.elapsed += delta;
      if (ct.elapsed >= ct.duration) {
        ct.active = false;
        ct.dir = 'none';
        ct.elapsed = 0;
      }
    }

    if (kick.active) {
      kick.elapsed += delta;
      if (kick.elapsed >= kick.duration) {
        kick.active = false;
        kick.elapsed = 0;
      }
    }

    // MGSV Dolphin Dive (sprinting crouch -> horizontal dive into prone)
    if (inputState.actionDive) {
      inputState.consumeDive();
      const inWaterDive =
        s.isInWater ||
        isWater(Math.floor(pos.current.x), Math.floor(pos.current.y + 0.2), Math.floor(pos.current.z));
      const inLavaDive = isLava(
        Math.floor(pos.current.x),
        Math.floor(pos.current.y + 0.2),
        Math.floor(pos.current.z)
      );
      if (
        !modalOpen &&
        !s.isFlying &&
        !activeMount &&
        !activeSeat &&
        !inWaterDive &&
        !inLavaDive &&
        camWasOnGroundRef.current &&
        !dg.active &&
        !ct.active &&
        !kick.active &&
        !dd.active
      ) {
        const hasDir = Math.hypot(rawMoveX, rawMoveZ) > 0.1;
        _moveVec.set(hasDir ? rawMoveX : 0, 0, hasDir ? rawMoveZ : -1).normalize();
        _moveEuler.set(0, yaw.current, 0, 'YXZ');
        _moveVec.applyEuler(_moveEuler);

        dd.active = true;
        dd.elapsed = 0;
        dd.duration = 0.74;
        dd.dirX = _moveVec.x;
        dd.dirZ = _moveVec.z;
        dd.peakSpeed = 11.8;
        dd.landedThud = false;
        pe.active = false;
        pe.elapsed = 0;
        pg.active = false;
        pg.elapsed = 0;
        vel.current.y = 3.25;
        inputState.setProneToggled(true);
        SoundEngine.playDolphinDiveSound(0.85);
        StealthSystem.getInstance().emitNoise(pos.current.x, pos.current.y, pos.current.z, 11.5, 0.72, 'dive', 1.4);
        _moveVec.set(rawMoveX, 0, rawMoveZ);
      }
    }

    // Track kinetic entry slide when dropping to prone while stationary, walking, running, or fast-sprinting
    if (!isProne || dd.active || s.isFlying || activeMount || activeSeat || s.isInWater) {
      pe.active = false;
      pe.elapsed = 0;
      pe.entrySpeedNorm = 0;
      pe.initialSlideSpeed = 0;
    } else if (!prevProneState) {
      const hSpd = Math.hypot(vel.current.x, vel.current.z);
      const prof = computeProneEntryProfile(hSpd);
      pe.active = true;
      pe.elapsed = 0;
      pe.duration = prof.duration;
      pe.entrySpeed = hSpd;
      pe.entrySpeedNorm = prof.entrySpeedNorm;
      pe.initialSlideSpeed = prof.initialSlideSpeed;
      pe.fromCrouch = prevCrouchState;
      if (hSpd > 0.25) {
        pe.dirX = vel.current.x / hSpd;
        pe.dirZ = vel.current.z / hSpd;
      } else {
        pe.dirX = -Math.sin(yaw.current);
        pe.dirZ = -Math.cos(yaw.current);
      }
      if (prof.entrySpeedNorm > 0.35) {
        StealthSystem.getInstance().emitNoise(
          pos.current.x,
          pos.current.y,
          pos.current.z,
          4.2 + prof.entrySpeedNorm * 3.5,
          0.25 + prof.entrySpeedNorm * 0.25,
          prof.entrySpeedNorm > 0.7 ? 'sprint' : 'footstep',
          0.95
        );
      }
    } else if (pe.active) {
      pe.elapsed += delta;
      if (pe.elapsed >= pe.duration) {
        pe.active = false;
        pe.elapsed = 0;
        pe.entrySpeedNorm = 0;
        pe.initialSlideSpeed = 0;
      }
    }

    // MGSV Wall Knock (attract nearby guards while in cover or crouched)
    if (inputState.actionWallKnock) {
      inputState.consumeWallKnock();
      if (!modalOpen && !activeMount && !activeSeat && wallKnockTimerRef.current <= 0) {
        wallKnockTimerRef.current = 0.55;
        SoundEngine.playStealthWallKnockSound(0.85);
        StealthSystem.getInstance().emitNoise(
          pos.current.x,
          pos.current.y + 1.0,
          pos.current.z,
          13.5,
          0.85,
          'wall_knock',
          2.0
        );
        useStealthStore.getState().pushStealthFeedback('Batida na parede — atraindo atenção');
      }
    }

    // MGSV Decoy Toss (distract guards at throw impact point)
    if (inputState.actionThrowDecoy) {
      inputState.consumeThrowDecoy();
      if (!modalOpen && !activeMount && !activeSeat && decoyThrowTimerRef.current <= 0) {
        decoyThrowTimerRef.current = 0.42;
        _moveEuler.set(pitch.current, yaw.current, 0, 'YXZ');
        _rayDir.set(0, 0, -1).applyEuler(_moveEuler);
        const throwOriginY = pos.current.y + (isProne ? 0.42 : isCrouching ? 1.05 : 1.48);
        StealthSystem.getInstance().spawnDecoy(
          pos.current.x,
          throwOriginY,
          pos.current.z,
          _rayDir.x,
          _rayDir.y,
          _rayDir.z
        );
      }
    }

    // MGSV Contextual Hold-Up ("Parado!")
    if (inputState.actionHoldUp) {
      inputState.consumeHoldUp();
      if (!modalOpen && !activeMount && !activeSeat) {
        const stealthSys = StealthSystem.getInstance();
        const holdCand = NPCManager.getInstance().findBestCqcCandidate(
          pos.current.x,
          pos.current.y,
          pos.current.z,
          yaw.current,
          isCrouching || isProne || lastWallCoverActiveRef.current,
          stealthSys.getRuntime().reflexTimeLeft > 0
        );
        if (holdCand && (holdCand.action === 'holdup' || holdCand.action === 'takedown')) {
          if (NPCManager.getInstance().performCqcHoldUp(holdCand.npc.id, pos.current)) {
            cqcActionTimerRef.current = 0.35;
          }
        }
      }
    }

    const COUNTER_STAMINA_COST = 18;
    const freshBreakPress = Boolean(s.actionBreak) && !prevActionBreakRef.current;
    prevActionBreakRef.current = Boolean(s.actionBreak);
    const switchedToolEarly =
      s.selectedBlock !== prevSelectedToolBlockRef.current &&
      (isToolItem(prevSelectedToolBlockRef.current) || isToolItem(s.selectedBlock));

    // Separated Dodge (Esquiva: Left, Right, Back, Front — NEVER triggers a roll)
    if (s.actionDodge) {
      s.consumeDodge();
      const nowDodgeMs = performance.now();
      const inWaterDodge =
        s.isInWater ||
        isWater(Math.floor(pos.current.x), Math.floor(pos.current.y + 0.2), Math.floor(pos.current.z));
      const inLavaDodge = isLava(
        Math.floor(pos.current.x),
        Math.floor(pos.current.y + 0.2),
        Math.floor(pos.current.z)
      );
      if (
        !modalOpen &&
        !s.isFlying &&
        !activeMount &&
        !activeSeat &&
        !inWaterDodge &&
        !inLavaDodge &&
        camWasOnGroundRef.current &&
        !dg.active &&
        !ct.active &&
        nowDodgeMs >= dg.cooldownUntil &&
        (!isSurvivalMode || (!staminaDepletedRef.current && sprintStaminaRef.current >= 16))
      ) {
        const absX = Math.abs(rawMoveX);
        const absZ = Math.abs(rawMoveZ);
        let nextType: 'left' | 'right' | 'back' | 'front' = 'back';
        if (rawMoveZ < -0.25 && absZ >= absX * 0.75) {
          nextType = 'front';
        } else if (rawMoveX < -0.25 && absX >= absZ * 0.75) {
          nextType = 'left';
        } else if (rawMoveX > 0.25 && absX >= absZ * 0.75) {
          nextType = 'right';
        } else {
          nextType = 'back';
        }

        let localX = 0;
        let localZ = 0;
        if (nextType === 'front') {
          localX = rawMoveX * 0.45;
          localZ = -1;
        } else if (nextType === 'left') {
          localX = -1;
          localZ = rawMoveZ * 0.35;
        } else if (nextType === 'right') {
          localX = 1;
          localZ = rawMoveZ * 0.35;
        } else {
          localX = rawMoveX * 0.35;
          localZ = 1;
        }
        _moveVec.set(localX, 0, localZ).normalize();
        _moveEuler.set(0, yaw.current, 0, 'YXZ');
        _moveVec.applyEuler(_moveEuler);

        if (isSurvivalMode) {
          const staminaCost = 18;
          sprintStaminaRef.current = Math.max(0, sprintStaminaRef.current - staminaCost);
          if (sprintStaminaRef.current <= 0.5) {
            sprintStaminaRef.current = 0;
            staminaDepletedRef.current = true;
            isSprinting = false;
            sprintTierNow = 'walk';
          }
          survivalFatigueDeltaRef.current += 1.8;
          survivalThirstExertionRef.current += 0.20;
        } else {
          sprintStaminaRef.current = 100;
          staminaDepletedRef.current = false;
        }

        const crouchSpeedScale = isCrouching ? 0.84 : 1.0;
        dg.active = true;
        dg.type = nextType;
        dg.elapsed = 0;
        dg.duration = nextType === 'front' ? 0.41 : nextType === 'back' ? 0.48 : 0.42;
        dg.peakSpeed =
          (nextType === 'front'
            ? 14.6
            : nextType === 'left' || nextType === 'right'
            ? 13.8
            : 13.4) * crouchSpeedScale;
        dg.dirX = _moveVec.x;
        dg.dirZ = _moveVec.z;
        dg.cooldownUntil = nowDodgeMs + 480;
        dg.staminaPauseUntil = isSurvivalMode ? nowDodgeMs + 460 : 0;
        dg.triggerCount++;
        SoundEngine.playDodgeSound(nextType, 0.78);
        _moveVec.set(rawMoveX, 0, rawMoveZ);
      }
    }

    // Separated Omnidirectional Roll (Rolada: Front, Back, Left, Right — never eligible for counter-attack)
    if (s.actionRoll) {
      s.consumeRoll();
      const nowRollMs = performance.now();
      const inWaterRoll =
        s.isInWater ||
        isWater(Math.floor(pos.current.x), Math.floor(pos.current.y + 0.2), Math.floor(pos.current.z));
      const inLavaRoll = isLava(
        Math.floor(pos.current.x),
        Math.floor(pos.current.y + 0.2),
        Math.floor(pos.current.z)
      );
      if (
        !modalOpen &&
        !s.isFlying &&
        !activeMount &&
        !activeSeat &&
        !inWaterRoll &&
        !inLavaRoll &&
        camWasOnGroundRef.current &&
        !dg.active &&
        !ct.active &&
        nowRollMs >= dg.cooldownUntil &&
        (!isSurvivalMode || (!staminaDepletedRef.current && sprintStaminaRef.current >= 22))
      ) {
        const absX = Math.abs(rawMoveX);
        const absZ = Math.abs(rawMoveZ);
        let rollType: 'roll_front' | 'roll_back' | 'roll_left' | 'roll_right' = 'roll_front';
        if (rawMoveZ > 0.25 && absZ >= absX * 0.75) {
          rollType = 'roll_back';
        } else if (rawMoveX < -0.25 && absX > absZ) {
          rollType = 'roll_left';
        } else if (rawMoveX > 0.25 && absX > absZ) {
          rollType = 'roll_right';
        } else {
          rollType = 'roll_front';
        }

        let localX = 0;
        let localZ = -1;
        if (absX + absZ > 0.1) {
          localX = rawMoveX;
          localZ = rawMoveZ;
        }
        _moveVec.set(localX, 0, localZ).normalize();
        _moveEuler.set(0, yaw.current, 0, 'YXZ');
        _moveVec.applyEuler(_moveEuler);

        if (isSurvivalMode) {
          sprintStaminaRef.current = Math.max(0, sprintStaminaRef.current - 26);
          if (sprintStaminaRef.current <= 0.5) {
            sprintStaminaRef.current = 0;
            staminaDepletedRef.current = true;
            isSprinting = false;
            sprintTierNow = 'walk';
          }
          survivalFatigueDeltaRef.current += 3.0;
          survivalThirstExertionRef.current += 0.28;
        } else {
          sprintStaminaRef.current = 100;
          staminaDepletedRef.current = false;
        }

        dg.active = true;
        dg.type = rollType;
        dg.elapsed = 0;
        dg.duration = rollType === 'roll_back' ? 1.08 : rollType === 'roll_front' ? 1.04 : 1.02;
        dg.peakSpeed =
          rollType === 'roll_front'
            ? 13.0
            : rollType === 'roll_back'
            ? 11.8
            : 12.4;
        dg.dirX = _moveVec.x;
        dg.dirZ = _moveVec.z;
        dg.cooldownUntil = nowRollMs + Math.round(dg.duration * 1000) + 120;
        dg.staminaPauseUntil = isSurvivalMode ? nowRollMs + Math.round(dg.duration * 760) : 0;
        dg.triggerCount++;
        SoundEngine.playDodgeSound(rollType, 0.78);
        _moveVec.set(rawMoveX, 0, rawMoveZ);
      }
    }

    // Dodge Counter-Attack Trigger:
    // ONLY allowed while actively executing a directional dodge ('left' | 'right' | 'back' | 'front')
    // AND when player has enough stamina in Survival (unlimited in Creative).
    // Strictly BLOCKED when standing idle ('none') or rolling ('roll_*').
    const isDirectionalDodgeActive =
      dg.active &&
      (dg.type === 'left' || dg.type === 'right' || dg.type === 'back' || dg.type === 'front');
    if (
      isDirectionalDodgeActive &&
      (s.actionAttackAnimal || freshBreakPress) &&
      !modalOpen &&
      !s.isFlying &&
      !isProneOrDive &&
      !activeMount &&
      !activeSeat &&
      !switchedToolEarly &&
      !fpTelemetryRef.current.isToolBusy &&
      !ct.active
    ) {
      const nowCounterMs = performance.now();
      const hasCounterStamina =
        !isSurvivalMode || (!staminaDepletedRef.current && sprintStaminaRef.current >= COUNTER_STAMINA_COST);

      if (hasCounterStamina && nowCounterMs >= ct.cooldownUntil) {
        if (s.actionAttackAnimal) s.consumeAttackAnimal();

        if (isSurvivalMode) {
          sprintStaminaRef.current = Math.max(0, sprintStaminaRef.current - COUNTER_STAMINA_COST);
          if (sprintStaminaRef.current <= 0.5) {
            sprintStaminaRef.current = 0;
            staminaDepletedRef.current = true;
            isSprinting = false;
            sprintTierNow = 'walk';
          }
          survivalFatigueDeltaRef.current += 2.2;
          survivalThirstExertionRef.current += 0.24;
          dg.staminaPauseUntil = nowCounterMs + 420;
        }

        const rawToolType = getToolDef(s.selectedBlock)?.type;
        const handMode: CounterAttackHandMode =
          rawToolType === 'sword' ||
          rawToolType === 'axe' ||
          rawToolType === 'pickaxe' ||
          rawToolType === 'shovel'
            ? rawToolType
            : 'unarmed';
        const dodgeDir = dg.type as 'left' | 'right' | 'back' | 'front';
        const currentSpeed = Math.hypot(vel.current.x, vel.current.z);
        const speedNorm = THREE.MathUtils.clamp(currentSpeed / 11.0, 0, 1.35);

        // Compute coherent counter lunge direction (aim forward blended with dodge momentum)
        const aimFwdX = -Math.sin(yaw.current);
        const aimFwdZ = -Math.cos(yaw.current);
        const aimRightX = Math.cos(yaw.current);
        const aimRightZ = -Math.sin(yaw.current);

        let lDirX = aimFwdX;
        let lDirZ = aimFwdZ;
        if (dodgeDir === 'left') {
          // From left slip: drive diagonally forward-right back onto target
          lDirX = aimFwdX * 0.92 + aimRightX * 0.38;
          lDirZ = aimFwdZ * 0.92 + aimRightZ * 0.38;
        } else if (dodgeDir === 'right') {
          // From right slip: drive diagonally forward-left back onto target
          lDirX = aimFwdX * 0.92 - aimRightX * 0.38;
          lDirZ = aimFwdZ * 0.92 - aimRightZ * 0.38;
        } else if (dodgeDir === 'back') {
          // From backstep: explosive forward lunge to close gap
          lDirX = aimFwdX;
          lDirZ = aimFwdZ;
        } else {
          // From forward slip: continue forward surge with aim tracking
          lDirX = aimFwdX * 0.72 + dg.dirX * 0.28;
          lDirZ = aimFwdZ * 0.72 + dg.dirZ * 0.28;
        }
        const lLen = Math.hypot(lDirX, lDirZ) || 1;
        lDirX /= lLen;
        lDirZ /= lLen;

        const baseDur =
          handMode === 'sword'
            ? 0.44
            : handMode === 'axe'
            ? 0.54
            : handMode === 'pickaxe'
            ? 0.50
            : handMode === 'shovel'
            ? 0.52
            : 0.38;
        const baseLunge =
          (dodgeDir === 'back' ? 11.2 : dodgeDir === 'front' ? 10.6 : 9.4) *
          (0.85 + 0.35 * speedNorm) *
          (isCrouching ? 0.78 : 1.0);

        ct.active = true;
        ct.dir = dodgeDir;
        ct.elapsed = 0;
        ct.duration = baseDur;
        ct.lungeDirX = lDirX;
        ct.lungeDirZ = lDirZ;
        ct.lungeSpeed = baseLunge;
        ct.handMode = handMode;
        ct.crouching = isCrouching;
        ct.speedNorm = speedNorm;
        ct.hitChecked = false;
        ct.cooldownUntil = nowCounterMs + Math.round(baseDur * 850);
        ct.triggerCount++;

        // Hand off seamlessly from active dodge into counter-attack
        dg.active = false;
        dg.type = 'none';
        dg.elapsed = 0;
        lastBreakTime.current = nowCounterMs;
        if (handMode === 'sword') {
          lastSwordSwingTimeRef.current = nowCounterMs;
        }
        SoundEngine.playCounterAttackSound(handMode, 0.88);
      }
    }

    // Dedicated Kick Combat Trigger (works unarmed or while carrying any tool/block)
    if (s.actionKick) {
      s.consumeKick();
      const nowKickMs = performance.now();
      const inWaterKick =
        s.isInWater ||
        isWater(Math.floor(pos.current.x), Math.floor(pos.current.y + 0.2), Math.floor(pos.current.z));
      const inLavaKick = isLava(
        Math.floor(pos.current.x),
        Math.floor(pos.current.y + 0.2),
        Math.floor(pos.current.z)
      );
      const kickCost = kick.comboIndex === 1 ? 11 : 9;
      if (
        !modalOpen &&
        !s.isFlying &&
        !isProneOrDive &&
        !activeMount &&
        !activeSeat &&
        !inWaterKick &&
        !inLavaKick &&
        camWasOnGroundRef.current &&
        !dg.active &&
        !ct.active &&
        !pfState.active &&
        !prState.active &&
        !kick.active &&
        !(canUseShield && Boolean(s.holdingBlock)) &&
        nowKickMs >= kick.cooldownUntil &&
        (!isSurvivalMode || (!staminaDepletedRef.current && sprintStaminaRef.current >= kickCost))
      ) {
        const nextCombo: 0 | 1 | 2 =
          nowKickMs <= kick.comboResetUntil ? (((kick.comboIndex + 1) % 3) as 0 | 1 | 2) : 0;
        if (isSurvivalMode) {
          const actualCost = nextCombo === 2 ? 11 : 9;
          sprintStaminaRef.current = Math.max(0, sprintStaminaRef.current - actualCost);
          if (sprintStaminaRef.current <= 0.5) {
            sprintStaminaRef.current = 0;
            staminaDepletedRef.current = true;
            isSprinting = false;
            sprintTierNow = 'walk';
          }
          survivalFatigueDeltaRef.current += 1.6;
          survivalThirstExertionRef.current += 0.16;
          dg.staminaPauseUntil = nowKickMs + 280;
        }
        const aimX = -Math.sin(yaw.current);
        const aimZ = -Math.cos(yaw.current);
        kick.active = true;
        kick.comboIndex = nextCombo;
        kick.elapsed = 0;
        kick.duration = nextCombo === 2 ? 0.54 : nextCombo === 1 ? 0.48 : 0.44;
        kick.lungeDirX = aimX;
        kick.lungeDirZ = aimZ;
        kick.lungeSpeed = nextCombo === 2 ? 6.2 : nextCombo === 1 ? 5.2 : 4.6;
        kick.hitChecked = false;
        kick.cooldownUntil = nowKickMs + Math.round(kick.duration * 900);
        kick.comboResetUntil = nowKickMs + 1350;
        kick.triggerCount += 1;
        battleTimerRef.current = 5.5;
        SoundEngine.playKickWhooshSound(nextCombo, 0.86);
      }
    }

    const isBackpedaling =
      !s.isFlying &&
      !activeMount &&
      moving &&
      rawMoveZ > 0.25 &&
      rawMoveZ >= Math.abs(rawMoveX) * 0.75;
    const isSideStrafing =
      !s.isFlying &&
      !activeMount &&
      moving &&
      !isBackpedaling &&
      rawMoveZ >= -0.25 &&
      Math.abs(rawMoveX) > 0.45;
    if (isBackpedaling) {
      isSprinting = false;
      sprintTierNow = 'walk';
    }

    // Sprint stamina depletion & recovery (strictly Survival Mode only; Run drains 1/4 of Fast Sprint)
    if (!isSurvivalMode) {
      sprintStaminaRef.current = 100;
      staminaDepletedRef.current = false;
    } else {
      const isDrainingStamina =
        !modalOpen &&
        !s.isFlying &&
        !activeMount &&
        !activeSeat &&
        moving &&
        wantsSprint &&
        !isBackpedaling &&
        !dg.active &&
        !staminaDepletedRef.current;

      if (isDrainingStamina) {
        const staminaDrainRate = sprintTierNow === 'fast' ? 12.5 : 12.5 * 0.25;
        sprintStaminaRef.current = Math.max(0, sprintStaminaRef.current - delta * staminaDrainRate);
        if (sprintStaminaRef.current <= 0) {
          staminaDepletedRef.current = true;
          isSprinting = false;
          sprintTierNow = 'walk';
        }
      } else if (!dg.active && performance.now() >= dg.staminaPauseUntil) {
        const recoveryRate = staminaDepletedRef.current ? 10.5 : 22.0;
        sprintStaminaRef.current = Math.min(100, sprintStaminaRef.current + delta * recoveryRate);
        if (staminaDepletedRef.current && sprintStaminaRef.current >= 32) {
          staminaDepletedRef.current = false;
        }
      }
    }

    if (
      Math.abs(sprintStaminaRef.current - s.playerStamina) >= 2.0 ||
      (sprintStaminaRef.current <= 0.01 && s.playerStamina > 0.01) ||
      (sprintStaminaRef.current >= 99.9 && s.playerStamina < 99.9) ||
      staminaDepletedRef.current !== s.isPlayerStaminaDepleted
    ) {
      s.setPlayerStamina(sprintStaminaRef.current, staminaDepletedRef.current);
    }

    const ageProf = getAgeGroupProfile(s.characterAppearance?.ageGroup);
    const walkAgeFactor = THREE.MathUtils.lerp(1.0, ageProf.walkAnimMult, 0.5);
    const runAgeFactor = THREE.MathUtils.lerp(walkAgeFactor, ageProf.sprintMoveMult, 0.55);
    const rawTargetSpeed = isProne
      ? 1.55 * walkAgeFactor
      : isCrouching
      ? 2.55 * walkAgeFactor
      : sprintTierNow === 'fast'
      ? 10.8 * ageProf.sprintMoveMult
      : sprintTierNow === 'run'
      ? 7.2 * runAgeFactor
      : 3.7 * walkAgeFactor;
    const pgSpeedBlend = pg.active
      ? THREE.MathUtils.smoothstep(pg.elapsed / Math.max(0.01, pg.duration), 0.25, 0.95)
      : 1.0;
    const baseSpeed = pg.active
      ? THREE.MathUtils.lerp(1.55 * walkAgeFactor, rawTargetSpeed, pgSpeedBlend)
      : rawTargetSpeed;
    const dirSpeedMult = isBackpedaling ? 0.82 : isSideStrafing ? 0.90 : 1.0;
    const speed =
      baseSpeed *
      walkSpeedMult *
      dirSpeedMult *
      (isShieldHoldInput && !dg.active && !ct.active ? 0.76 : 1.0);

    const px = Math.floor(pos.current.x);
    const pyFeet = Math.floor(pos.current.y);
    const pyBody = Math.floor(pos.current.y + 0.65);
    const pz = Math.floor(pos.current.z);
    const bodyWaterTop = getWaterSurfaceY(px, pyBody, pz);
    const feetWaterTop = getWaterSurfaceY(px, pyFeet, pz);
    const waterInfo = getWaterDepthInfo(pos.current.x, pos.current.y, pos.current.z);
    const waterDepth = waterInfo.depth;
    const isBuoyantSubmerged = pos.current.y + 0.65 < bodyWaterTop || waterDepth > 0.65;
    const isLavaSubmerged = isLava(px, pyBody, pz);
    const inLava = isLavaSubmerged || isLava(px, pyFeet, pz);
    const inWater = !inLava && (isBuoyantSubmerged || pos.current.y + 0.18 < feetWaterTop || waterDepth > 0.18);
    const isSwimmableWater = inWater && waterDepth > 0.44 * heightProf.heightScale;
    const isCompletelySubmerged = isSwimmableWater && waterDepth >= 0.96 * heightProf.heightScale;
    if (s.isInWater !== inWater) {
      s.setIsInWater(inWater);
    }

    const wd = waterDiveRef.current;
    if (wd.entryBoostTimer > 0) {
      wd.entryBoostTimer = Math.max(0, wd.entryBoostTimer - delta);
    }
    if (inWater && wd.postDiveMermaidTimer > 0) {
      wd.postDiveMermaidTimer = Math.max(0, wd.postDiveMermaidTimer - delta);
    } else if (!inWater || s.isFlying || activeMount || activeSeat || inLava) {
      wd.postDiveMermaidTimer = 0;
    }

    if (wd.active) {
      if (inWater) {
        // Touched water in streamline dive pose -> slice smoothly into water and start Mermaid swim transition
        wd.active = false;
        wd.entryBoostTimer = 0.46;
        wd.postDiveMermaidTimer = wd.postDiveMermaidDuration;
        vel.current.y = Math.min(vel.current.y * 0.44, -1.65);
        SoundEngine.playWaterSplash(0.95);
      } else if (s.isFlying || inLava || activeMount || activeSeat) {
        wd.active = false;
      } else {
        wd.elapsed += delta;
      }
    }

    const sb = sprintBrakeRef.current;
    if (sb.active && sb.elapsed >= sb.duration) {
      sb.active = false;
      sb.sprintMomentum = 0;
    }

    if (pfState.active) {
      sb.active = false;
      const alignAlpha = Math.min(1, delta * 15);
      pos.current.x += (pfState.alignX - pos.current.x) * alignAlpha;
      pos.current.z += (pfState.alignZ - pos.current.z) * alignAlpha;
      let dLook = pfState.lookYaw - yaw.current;
      while (dLook > Math.PI) dLook -= Math.PI * 2;
      while (dLook < -Math.PI) dLook += Math.PI * 2;
      yaw.current += dLook * Math.min(1, delta * 16);
      pitch.current = THREE.MathUtils.damp(pitch.current, -0.06, 10, delta);
      vel.current.set(0, 0, 0);
    } else if (prState.active) {
      sb.active = false;
      vel.current.set(0, 0, 0);
    } else if (ct.active && !s.isFlying && !activeMount && !activeSeat && !inWater && !inLava) {
      sb.active = false;
      const cu = THREE.MathUtils.clamp(ct.elapsed / Math.max(0.01, ct.duration), 0, 1);
      const lungeEnv =
        cu < 0.18
          ? Math.sin((cu / 0.18) * (Math.PI * 0.5)) * 0.88
          : cu < 0.48
          ? 1.0 - 0.56 * ((cu - 0.18) / 0.30)
          : Math.pow(Math.max(0, 1.0 - (cu - 0.48) / 0.52), 1.8) * 0.44;
      vel.current.x = ct.lungeDirX * ct.lungeSpeed * lungeEnv;
      vel.current.z = ct.lungeDirZ * ct.lungeSpeed * lungeEnv;
    } else if (dg.active && !s.isFlying && !activeMount && !activeSeat && !inWater && !inLava) {
      sb.active = false;
      const du = THREE.MathUtils.clamp(dg.elapsed / Math.max(0.01, dg.duration), 0, 1);
      const isRollMove =
        dg.type === 'roll_front' ||
        dg.type === 'roll_back' ||
        dg.type === 'roll_left' ||
        dg.type === 'roll_right';
      let speedEnv: number;
      if (isRollMove) {
        speedEnv =
          du < 0.12
            ? Math.sin((du / 0.12) * (Math.PI * 0.5))
            : du < 0.80
            ? 1.0 - 0.34 * ((du - 0.12) / 0.68)
            : Math.pow(Math.max(0, 1.0 - (du - 0.80) / 0.20), 1.6) * 0.66;
      } else if (dg.type === 'back') {
        if (du < 0.22) {
          const p = du / 0.22;
          speedEnv = p * p * (3 - 2 * p) * 0.22;
        } else if (du < 0.44) {
          const p = (du - 0.22) / 0.22;
          speedEnv = THREE.MathUtils.lerp(0.22, 1.06, p * p * (3 - 2 * p));
        } else if (du < 0.72) {
          speedEnv = THREE.MathUtils.lerp(1.06, 0.52, (du - 0.44) / 0.28);
        } else {
          speedEnv = Math.pow(Math.max(0, 1.0 - (du - 0.72) / 0.28), 1.65) * 0.52;
        }
      } else {
        speedEnv =
          du < 0.16
            ? Math.sin((du / 0.16) * (Math.PI * 0.5))
            : du < 0.68
            ? 1.0 - 0.35 * ((du - 0.16) / 0.52)
            : Math.pow(Math.max(0, 1.0 - (du - 0.68) / 0.32), 1.75) * 0.65;
      }
      vel.current.x = dg.dirX * dg.peakSpeed * speedEnv;
      vel.current.z = dg.dirZ * dg.peakSpeed * speedEnv;
    } else if (kick.active && !s.isFlying && !activeMount && !activeSeat && !inWater && !inLava) {
      sb.active = false;
      const ku = THREE.MathUtils.clamp(kick.elapsed / Math.max(0.01, kick.duration), 0, 1);
      const kickEnv =
        ku < 0.16
          ? 0.22 * (ku / 0.16)
          : ku < 0.46
          ? Math.sin(((ku - 0.16) / 0.30) * Math.PI) * 0.92 + 0.15
          : Math.max(0, 1 - (ku - 0.46) / 0.24) * 0.18;
      vel.current.x = kick.lungeDirX * kick.lungeSpeed * kickEnv;
      vel.current.z = kick.lungeDirZ * kick.lungeSpeed * kickEnv;
    } else if (dd.active && !s.isFlying && !activeMount && !activeSeat && !inWater && !inLava) {
      sb.active = false;
      const du = THREE.MathUtils.clamp(dd.elapsed / Math.max(0.01, dd.duration), 0, 1);
      const diveEnv =
        du < 0.14
          ? THREE.MathUtils.lerp(0.72, 1.0, du / 0.14)
          : du < 0.52
          ? 1.0 - 0.18 * ((du - 0.14) / 0.38)
          : 0.82 * Math.pow(Math.max(0, 1 - (du - 0.52) / 0.48), 1.45);
      vel.current.x = dd.dirX * dd.peakSpeed * diveEnv;
      vel.current.z = dd.dirZ * dd.peakSpeed * diveEnv;
    } else if (moving) {
      sb.active = false;
      if (s.isFlying) {
        // Full 3D rotation based on pitch and yaw for flying (boosted significantly when sprinting)
        _moveEuler.set(pitch.current, yaw.current, 0, 'YXZ');
        _moveVec.applyEuler(_moveEuler);
        vel.current.x = _moveVec.x * flySpeed;
        vel.current.y = _moveVec.y * flySpeed;
        vel.current.z = _moveVec.z * flySpeed;
        sb.sprintMomentum = 0;
      } else {
        // Create a flat forward vector based solely on yaw rotation
        _moveEuler.set(0, yaw.current, 0, 'YXZ');
        _moveVec.applyEuler(_moveEuler);
        const diveEntryBoost = wd.entryBoostTimer > 0 ? 1.24 : 1.0;
        const effectiveSpeed = inLava
          ? speed * 0.42
          : inWater
          ? speed * (sprintTierNow === 'fast' ? 0.84 : sprintTierNow === 'run' ? 0.76 : 0.68) * diveEntryBoost
          : speed;
        if (inWater) {
          const targetVx = _moveVec.x * effectiveSpeed;
          const targetVz = _moveVec.z * effectiveSpeed;
          const cYawNow = charYawSmoothRef.current;
          const fwdSignDot = vel.current.x * Math.sin(cYawNow) + vel.current.z * Math.cos(cYawNow);
          const wantsBackIn3rd = isSwimmableWater && isBackpedaling && s.cameraMode !== '1st';
          if (wantsBackIn3rd && fwdSignDot > 0.25) {
            // Water weight brakes forward momentum smoothly before propelling backward
            vel.current.x = THREE.MathUtils.damp(vel.current.x, 0, 4.8, delta);
            vel.current.z = THREE.MathUtils.damp(vel.current.z, 0, 4.8, delta);
          } else {
            const waterAccelRate = wantsBackIn3rd ? 3.4 : 5.2;
            vel.current.x = THREE.MathUtils.damp(vel.current.x, targetVx, waterAccelRate, delta);
            vel.current.z = THREE.MathUtils.damp(vel.current.z, targetVz, waterAccelRate, delta);
          }
        } else {
          const isProneSlide = pe.active && !inLava && pe.initialSlideSpeed > effectiveSpeed;
          let targetVx = _moveVec.x * effectiveSpeed;
          let targetVz = _moveVec.z * effectiveSpeed;
          if (isProneSlide) {
            const slideSpd = evaluateProneEntrySpeed(
              pe.elapsed,
              pe.duration,
              pe.initialSlideSpeed,
              effectiveSpeed
            );
            const u = THREE.MathUtils.clamp(pe.elapsed / Math.max(0.05, pe.duration), 0, 1);
            const steerMix = smooth01(u) * 0.35;
            const dX = lerpNum(pe.dirX, _moveVec.x, steerMix);
            const dZ = lerpNum(pe.dirZ, _moveVec.z, steerMix);
            const dLen = Math.hypot(dX, dZ) || 1;
            targetVx = (dX / dLen) * slideSpd;
            targetVz = (dZ / dLen) * slideSpd;
          }
          const steppedVel = stepHorizontalVelocity({
            dt: delta,
            curVx: vel.current.x,
            curVz: vel.current.z,
            targetVx,
            targetVz,
            onGround: camWasOnGroundRef.current,
            moving: true,
            isProne,
            isCrouching,
            isSprinting,
            proneSliding: isProneSlide,
          });
          vel.current.x = steppedVel.vx;
          vel.current.z = steppedVel.vz;
        }

        const dirLen = Math.hypot(_moveVec.x, _moveVec.z);
        if (dirLen > 0.01) {
          sb.lastDirX = _moveVec.x / dirLen;
          sb.lastDirZ = _moveVec.z / dirLen;
        }
        if (camWasOnGroundRef.current && isSprinting && !isCrouching && !inWater && !inLava && !activeMount && !activeSeat) {
          const targetMomentum = sprintTierNow === 'fast' ? 1.0 : 0.56;
          sb.sprintMomentum = THREE.MathUtils.damp(sb.sprintMomentum, targetMomentum, 7.0, delta);
        } else if (camWasOnGroundRef.current) {
          sb.sprintMomentum = THREE.MathUtils.damp(sb.sprintMomentum, 0.0, 4.2, delta);
        }
      }
    } else {
      if (
        !sb.active &&
        sb.wasMoving &&
        camWasOnGroundRef.current &&
        sb.sprintMomentum > 0.42 &&
        !s.isFlying &&
        !inWater &&
        !inLava &&
        !isCrouching &&
        !isProne &&
        !pe.active &&
        !activeMount &&
        !activeSeat
      ) {
        const len = Math.hypot(sb.lastDirX, sb.lastDirZ);
        if (len > 0.01) {
          const hProf = getBodyHeightProfile(s.characterAppearance?.bodyHeight);
          sb.active = true;
          sb.elapsed = 0;
          sb.duration = 0.52;
          sb.intensity = THREE.MathUtils.clamp(sb.sprintMomentum, 0.55, 1.0);
          sb.dirX = sb.lastDirX / len;
          sb.dirZ = sb.lastDirZ / len;
          sb.charScale = hProf.heightScale;
          sb.stepDist = 0.36 * sb.intensity * hProf.heightScale * hProf.limbLengthMult;
          sb.remainingDist = sb.stepDist;
        }
      }

      if (s.isFlying || inWater || inLava || isCrouching || isProne || activeMount || activeSeat || !camWasOnGroundRef.current) {
        sb.active = false;
      }

      if (sb.active) {
        const prevU = sb.elapsed / sb.duration;
        sb.elapsed = Math.min(sb.duration, sb.elapsed + delta);
        const curU = sb.elapsed / sb.duration;
        let brakeSpeed = 0;
        if (curU <= 0.28) {
          const tPhase2Dur = (0.86 - 0.28) * sb.duration;
          const vMid = (sb.stepDist * Math.PI * 0.5) / tPhase2Dur;
          const v0 = Math.max(vMid * 1.35, 3.0 * sb.intensity);
          const p1 = curU / 0.28;
          brakeSpeed = THREE.MathUtils.lerp(v0, vMid, p1 * p1 * (3 - 2 * p1));
        } else if (prevU < 0.86) {
          const s0 = THREE.MathUtils.clamp((prevU - 0.28) / 0.58, 0, 1);
          const s1 = THREE.MathUtils.clamp((curU - 0.28) / 0.58, 0, 1);
          const dStep = sb.stepDist * (Math.sin(s1 * Math.PI * 0.5) - Math.sin(s0 * Math.PI * 0.5));
          brakeSpeed = delta > 1e-5 ? dStep / delta : 0;
        }
        vel.current.x = sb.dirX * brakeSpeed;
        vel.current.z = sb.dirZ * brakeSpeed;
      } else if (inWater && !s.isFlying && !activeMount && !activeSeat) {
        vel.current.x = THREE.MathUtils.damp(vel.current.x, 0, 3.6, delta);
        vel.current.z = THREE.MathUtils.damp(vel.current.z, 0, 3.6, delta);
      } else if (pe.active && !inLava && !s.isFlying && !activeMount && !activeSeat && pe.initialSlideSpeed > 0.25) {
        const slideStopSpd = evaluateProneEntrySpeed(pe.elapsed, pe.duration, pe.initialSlideSpeed, 0);
        const steppedSlide = stepHorizontalVelocity({
          dt: delta,
          curVx: vel.current.x,
          curVz: vel.current.z,
          targetVx: pe.dirX * slideStopSpd,
          targetVz: pe.dirZ * slideStopSpd,
          onGround: camWasOnGroundRef.current,
          moving: false,
          isProne,
          isCrouching,
          isSprinting: false,
          proneSliding: true,
        });
        vel.current.x = steppedSlide.vx;
        vel.current.z = steppedSlide.vz;
      } else if (!s.isFlying && !activeMount && !activeSeat) {
        const stoppedVel = stepHorizontalVelocity({
          dt: delta,
          curVx: vel.current.x,
          curVz: vel.current.z,
          targetVx: 0,
          targetVz: 0,
          onGround: camWasOnGroundRef.current,
          moving: false,
          isProne,
          isCrouching,
          isSprinting: false,
          proneSliding: false,
        });
        vel.current.x = Math.abs(stoppedVel.vx) < 0.015 ? 0 : stoppedVel.vx;
        vel.current.z = Math.abs(stoppedVel.vz) < 0.015 ? 0 : stoppedVel.vz;
        if (camWasOnGroundRef.current) {
          sb.sprintMomentum = THREE.MathUtils.damp(sb.sprintMomentum, 0.0, 4.5, delta);
        }
      } else {
        vel.current.x = 0;
        vel.current.z = 0;
        if (camWasOnGroundRef.current) {
          sb.sprintMomentum = THREE.MathUtils.damp(sb.sprintMomentum, 0.0, 4.5, delta);
        }
      }
      if (s.isFlying && flightTakeoffGraceRef.current <= 0) vel.current.y = 0;
    }
    if (s.isFlying && !prevFlyingRef.current) {
      flightTakeoffGraceRef.current = 0.38;
      vel.current.y = Math.max(vel.current.y, 4.8);
    } else if (flightTakeoffGraceRef.current > 0) {
      flightTakeoffGraceRef.current = Math.max(0, flightTakeoffGraceRef.current - delta);
    }
    prevFlyingRef.current = s.isFlying;
    sb.wasMoving = moving;

    if (!s.isFlying) {
      if (inLava) {
        // Dense, heavy magma fluid physics (slower and more viscous than water)
        if (!isProneOrDive && (s.holdingJump || s.actionJump)) {
          vel.current.y = 2.65; // Heavy upward swim in dense lava
          if (s.actionJump) s.consumeJump();
        } else if (s.holdingCrouch) {
          vel.current.y = -2.1; // Slow downward sink in lava
        } else {
          if (s.actionJump) s.consumeJump();
          vel.current.y *= 0.74;
          if (isLavaSubmerged) {
            vel.current.y = Math.min(vel.current.y + 1.4 * delta, 0.55);
          } else {
            vel.current.y = Math.max(vel.current.y - (gravity * 0.08) * delta, -1.35);
          }
        }
        vel.current.y = Math.max(-3.0, Math.min(2.8, vel.current.y));
      } else if (inWater) {
        // Fluid buoyancy, viscous water drag, 3D pitch swim steering & post-dive glide
        if (!isProneOrDive && (s.holdingJump || s.actionJump)) {
          vel.current.y = 3.8; // Swim upwards toward surface
          wd.entryBoostTimer = 0;
          if (s.actionJump) s.consumeJump();
        } else if (s.holdingCrouch) {
          vel.current.y = -3.4; // Dive downwards (triggers complete submergence & Turtle swim)
          wd.entryBoostTimer = 0;
        } else if (wd.entryBoostTimer > 0) {
          if (s.actionJump) s.consumeJump();
          // Hydrodynamic dive entry glide smoothly decelerating into buoyant swimming
          vel.current.y = THREE.MathUtils.damp(vel.current.y, 0.15, 4.5, delta);
        } else if (
          isSwimmableWater &&
          moving &&
          rawMoveZ < -0.15 &&
          (isCompletelySubmerged || pitch.current < -0.32)
        ) {
          // 3D underwater swimming: follow camera pitch smoothly (look down to dive, look up to rise, look level to cruise)
          const pitchDrive = Math.abs(pitch.current) < 0.08 ? 0 : Math.sin(pitch.current);
          const targetSwimVelY =
            pitchDrive * (sprintTierNow === 'fast' ? 4.4 : sprintTierNow === 'run' ? 3.8 : 3.2);
          vel.current.y = THREE.MathUtils.damp(vel.current.y, targetSwimVelY, 6.5, delta);
        } else {
          // Viscous water damping
          vel.current.y *= 0.86;
          if (isBuoyantSubmerged) {
            // Natural positive buoyancy when submerged
            vel.current.y = Math.min(vel.current.y + 2.0 * delta, 0.8);
          } else {
            // Gentle settling at water level
            vel.current.y = Math.max(vel.current.y - (gravity * 0.12) * delta, -2.0);
          }
        }
        vel.current.y = Math.max(-4.8, Math.min(4.2, vel.current.y));
      } else if (s.worldLoaded) {
        vel.current.y -= gravity * delta;
        vel.current.y = Math.max(-25, vel.current.y);
      } else {
        vel.current.y = 0;
      }
    } else {
      // In fly mode, holding jump moves up, holding crouch moves down (boosted when sprinting)
      if (s.holdingJump) {
         vel.current.y = flyVerticalSpeed;
      } else if (s.holdingCrouch) {
         vel.current.y = -flyVerticalSpeed;
      }
      // Consume jump here if flying so it doesn't trigger a ground jump
      if (s.actionJump) {
         s.consumeJump();
      }
    }

    let nextX = pos.current.x;
    let nextY = pos.current.y;
    let nextZ = pos.current.z;

    let onGround = false;
    let touchedPortalInStep = false;
    const preStepVelY = vel.current.y;

    // Y Collision
    const yStep = Math.max(-1.0, Math.min(1.0, vel.current.y * delta));
    nextY += yStep;
    if (isTouchingInfernoPortal(nextX, nextY, nextZ, playerHeight, 0.08, 0.08)) {
      touchedPortalInStep = true;
    }
    if (testAABB(nextX, nextY, nextZ, playerHeight)) {
      if (vel.current.y <= 0) {
        // Hit floor: feet stand on top of the solid block or sub-block (slab/carpet/3D model) beneath
        const blockY = Math.floor(nextY);
        nextY = getHighestCollidingFloorY(nextX, nextY, nextZ);
        onGround = true;
        // Dispatch mod step-on hook (e.g. Launch Pads)
        ModManager.getInstance().dispatchStepOn({
          x: Math.floor(nextX),
          y: blockY,
          z: Math.floor(nextZ),
          playerPos: { x: nextX, y: nextY, z: nextZ },
          applyImpulse: (ix, iy, iz) => {
            vel.current.x += ix;
            vel.current.y += iy;
            vel.current.z += iz;
          }
        });
        // Turn off flying only after takeoff grace period when descending onto floor without holding Jump
        if (s.isFlying && flightTakeoffGraceRef.current <= 0 && !s.holdingJump) {
          s.toggleFlight();
        }
      } else if (vel.current.y > 0) {
        // Hit ceiling: head hit bottom of block above
        const blockY = Math.floor(nextY + playerHeight);
        nextY = blockY - playerHeight - 0.002;
      }
      vel.current.y = 0;
    } else if (vel.current.y <= 0 && !s.isFlying && !inWater) {
      // Ground contact probe: prevents high-refresh-rate (120Hz-240Hz) micro-step detachment
      // where 25 * dt^2 < eps (0.001) caused onGround to alternate true/false every frame
      if (testAABB(nextX, nextY - 0.035, nextZ, playerHeight)) {
        nextY = getHighestCollidingFloorY(nextX, nextY - 0.035, nextZ);
        onGround = true;
        vel.current.y = 0;
      }
    }

    // Safety unstuck: only if deeply embedded inside solid ground
    if (testAABB(nextX, nextY + 0.02, nextZ, playerHeight)) {
      for (let dy = 0.25; dy <= 3; dy += 0.25) {
        if (!testAABB(nextX, nextY + dy, nextZ, playerHeight)) {
          nextY += dy;
          vel.current.y = 0;
          break;
        }
      }
    }

    if (onGround && wd.active) {
      wd.active = false;
    }

    const jumpEval = evaluateJumpExecution({
      actionJump: s.actionJump,
      actionJumpAt: s.actionJumpAt,
      nowMs: performance.now(),
      onGround,
      isFlying: s.isFlying,
      isProneOrDive,
      inWaterOrLava: inWater || inLava,
      mountedOrSeated: Boolean(activeMount || activeSeat),
      velY: vel.current.y,
      groundClearance: groundClearanceTelemetryRef.current,
      isMovingNow: moving,
      jumpStartedMoving: jumpStartedMovingRef.current,
    });
    if (jumpEval.shouldConsumeJump) {
      s.consumeJump();
    }
    if (onGround && !jumpEval.shouldJump) {
      jumpStartedMovingRef.current = false;
    }

    if (jumpEval.shouldJump) {
      jumpStartedMovingRef.current = moving;
      vel.current.y = jumpForce;
      onGround = false;

      // Detect if running jump arcs directly into swimmable water -> initiate classic Swimmer's Dive!
      if (isSprinting && moving && !isCrouching && !inWater && !inLava && !activeMount && !activeSeat) {
        const vx0 = vel.current.x;
        const vz0 = vel.current.z;
        const vy0 = jumpForce;
        const hLen = Math.hypot(vx0, vz0);
        if (hLen > 2.5) {
          let foundWaterHitT = -1;
          for (let k = 1; k <= 16; k++) {
            const tProbe = k * 0.095;
            const sx = nextX + vx0 * tProbe;
            const sz = nextZ + vz0 * tProbe;
            const sy = nextY + vy0 * tProbe - 0.5 * gravity * tProbe * tProbe;
            const probeWater = getWaterDepthInfo(sx, sy, sz);
            if (probeWater.topY > -10000 && sy <= probeWater.topY + 0.18) {
              foundWaterHitT = tProbe;
              break;
            }
            if (testAABB(sx, sy, sz, playerHeight * 0.65)) {
              break;
            }
          }
          if (foundWaterHitT > 0) {
            wd.active = true;
            wd.elapsed = 0;
            wd.estimatedAirDur = Math.max(0.45, foundWaterHitT);
            wd.dirX = vx0 / hLen;
            wd.dirZ = vz0 / hLen;
            // Subtle forward horizontal dive drive
            vel.current.x *= 1.08;
            vel.current.z *= 1.08;
          }
        }
      }

      const jumpGroundBlk =
        getBlock(Math.floor(nextX), Math.floor(nextY - 0.12), Math.floor(nextZ)) ||
        getBlock(Math.floor(nextX), Math.floor(nextY + 0.05), Math.floor(nextZ));
      SoundEngine.playBlockJumpSound(jumpGroundBlk);
      if (s.gameMode === 'survival') {
        survivalExhaustionRef.current +=
          sprintTierNow === 'fast' ? 0.22 : sprintTierNow === 'run' ? 0.115 : 0.08;
      }
    } else if (
      !wd.active &&
      !onGround &&
      !inWater &&
      !inLava &&
      !s.isFlying &&
      !activeMount &&
      !activeSeat &&
      isSprinting &&
      moving &&
      !isCrouching
    ) {
      // Mid-air cliff/ledge running jump over water also transitions smoothly into a streamline dive!
      const vx0 = vel.current.x;
      const vz0 = vel.current.z;
      const vy0 = vel.current.y;
      const hLen = Math.hypot(vx0, vz0);
      if (hLen > 3.2 && vy0 < 4.5) {
        for (let k = 1; k <= 14; k++) {
          const tProbe = k * 0.095;
          const sx = nextX + vx0 * tProbe;
          const sz = nextZ + vz0 * tProbe;
          const sy = nextY + vy0 * tProbe - 0.5 * gravity * tProbe * tProbe;
          const probeWater = getWaterDepthInfo(sx, sy, sz);
          if (probeWater.topY > -10000 && sy <= probeWater.topY + 0.15) {
            wd.active = true;
            wd.elapsed = Math.min(0.18, Math.max(0, airborneTimeRef.current));
            wd.estimatedAirDur = Math.max(0.45, wd.elapsed + tProbe);
            wd.dirX = vx0 / hLen;
            wd.dirZ = vz0 / hLen;
            break;
          }
          if (testAABB(sx, sy, sz, playerHeight * 0.65)) {
            break;
          }
        }
      }
    }

    // Survival Mode: Fall Damage, Air/Drowning, Hazard Blocks, Hunger & Health Regen
    if (s.gameMode === 'survival' && !s.isPlayerDead) {
      if (s.isFlying || inWater || inLava || portalTeleportPendingRef.current) {
        peakFallYRef.current = pos.current.y;
      } else if (!onGround) {
        if (peakFallYRef.current === null || pos.current.y > peakFallYRef.current) {
          peakFallYRef.current = pos.current.y;
        }
      } else if (onGround && peakFallYRef.current !== null) {
        const fallDistance = peakFallYRef.current - nextY;
        peakFallYRef.current = nextY;
        if (fallDistance > 3.6) {
          const dmg = Math.max(1, Math.round((fallDistance - 3.0) * 1.1));
          s.damagePlayer(dmg, 'Queda de lugar alto');
        }
      }

      // Underwater oxygen & drowning
      if (isBuoyantSubmerged && isSwimmableWater) {
        const nextAir = Math.max(0, s.playerAir - delta * 1.45);
        if (Math.abs(nextAir - s.playerAir) >= 0.05) {
          s.setPlayerAir(nextAir);
        }
        if (nextAir <= 0) {
          survivalDrownTimerRef.current += delta;
          if (survivalDrownTimerRef.current >= 1.0) {
            survivalDrownTimerRef.current = 0;
            s.damagePlayer(2, 'Afogamento');
          }
        }
      } else if (s.playerAir < s.playerMaxAir) {
        survivalDrownTimerRef.current = 0;
        const nextAir = Math.min(s.playerMaxAir, s.playerAir + delta * 6.5);
        s.setPlayerAir(nextAir);
      }

      // Lava / Fire / Cactus / Magma environmental hazard damage
      survivalHazardTimerRef.current += delta;
      if (survivalHazardTimerRef.current >= 0.65) {
        const footBlock = getBlock(px, pyFeet, pz);
        const belowFootBlock = getBlock(px, pyFeet - 1, pz);
        if (inLava) {
          survivalHazardTimerRef.current = 0;
          s.damagePlayer(4, 'Lava incandescente');
        } else if (footBlock === BlockType.FIRE || isFireBlock(footBlock)) {
          survivalHazardTimerRef.current = 0;
          s.damagePlayer(2, 'Queimadura por fogo');
        } else if (footBlock === 41 || belowFootBlock === 41) {
          survivalHazardTimerRef.current = 0;
          s.damagePlayer(1.5, 'Espinhos de cacto');
        }
      }

      // Hunger exhaustion from movement
      if (moving) {
        survivalExhaustionRef.current +=
          (sprintTierNow === 'fast' ? 0.11 : sprintTierNow === 'run' ? 0.044 : inWater ? 0.05 : 0.018) * delta;
      }
      if (survivalExhaustionRef.current >= 1.2) {
        survivalExhaustionRef.current -= 1.2;
        if (s.playerSaturation > 0) {
          s.setPlayerHunger(s.playerHunger, Math.max(0, s.playerSaturation - 0.5));
        } else if (s.playerHunger > 0) {
          s.setPlayerHunger(Math.max(0, s.playerHunger - 0.5));
        }
      }

      // Natural health regeneration when well-fed
      if (s.playerHunger >= 16 && s.playerHealth < s.playerMaxHealth) {
        survivalRegenTimerRef.current += delta;
        if (survivalRegenTimerRef.current >= 3.2) {
          survivalRegenTimerRef.current = 0;
          s.healPlayer(1);
          survivalExhaustionRef.current += 0.35;
        }
      } else {
        survivalRegenTimerRef.current = 0;
      }

      // Starvation when hunger is 0
      if (s.playerHunger <= 0) {
        survivalStarveTimerRef.current += delta;
        if (survivalStarveTimerRef.current >= 4.0) {
          survivalStarveTimerRef.current = 0;
          if (s.playerHealth > 1) {
            s.damagePlayer(1, 'Inanição');
          }
        }
      } else {
        survivalStarveTimerRef.current = 0;
      }

      // Thirst, Fatigue & Sleep simulation
      const heatThirstMult = s.playerTemperature > 0.65 ? 1.55 : 1.0;
      survivalThirstExertionRef.current +=
        (moving
          ? sprintTierNow === 'fast'
            ? 0.068
            : sprintTierNow === 'run'
            ? 0.036
            : 0.020
          : 0.012) *
        heatThirstMult *
        delta;
      if (survivalThirstExertionRef.current >= 0.85) {
        survivalThirstExertionRef.current -= 0.85;
        if (s.playerThirst > 0) {
          s.setPlayerThirst(Math.max(0, Math.round((s.playerThirst - 0.5) * 10) / 10));
        }
      }
      if (s.playerThirst <= 0) {
        survivalDehydrationTimerRef.current += delta;
        if (survivalDehydrationTimerRef.current >= 4.5) {
          survivalDehydrationTimerRef.current = 0;
          if (s.playerHealth > 1) {
            s.damagePlayer(1, 'Desidratação');
          }
        }
      } else {
        survivalDehydrationTimerRef.current = 0;
      }

      if (activeSeat) {
        const seatDec = decodeMedievalFurnitureBlock(activeSeat.blockId);
        const isBedRest =
          activeSeat.blockId === BlockType.CAMPING_TENT ||
          seatDec?.archetype.category === 'beds_bedrooms';
        survivalFatigueDeltaRef.current -= (isBedRest ? 12.0 : 4.0) * delta;
        survivalSleepDeltaRef.current += (isBedRest ? 15.0 : 3.5) * delta;
      } else if (moving) {
        survivalFatigueDeltaRef.current +=
          (sprintTierNow === 'fast' ? 0.52 : sprintTierNow === 'run' ? 0.20 : inWater ? 0.35 : 0.07) * delta;
        survivalSleepDeltaRef.current -=
          (sprintTierNow === 'fast' ? 0.14 : sprintTierNow === 'run' ? 0.10 : 0.07) * delta;
      } else {
        survivalFatigueDeltaRef.current -= 1.35 * delta;
        survivalSleepDeltaRef.current -= 0.045 * delta;
      }

      const nowVitalsMs = performance.now();
      if (nowVitalsMs - lastVitalsSyncTimeRef.current >= 450) {
        lastVitalsSyncTimeRef.current = nowVitalsMs;
        if (Math.abs(survivalFatigueDeltaRef.current) >= 0.25) {
          const nextFatigue = Math.max(
            0,
            Math.min(100, Math.round((s.playerFatigue + survivalFatigueDeltaRef.current) * 10) / 10)
          );
          survivalFatigueDeltaRef.current = 0;
          if (Math.abs(nextFatigue - s.playerFatigue) >= 0.2) {
            s.setPlayerFatigue(nextFatigue);
          }
        }
        if (Math.abs(survivalSleepDeltaRef.current) >= 0.25) {
          const nextSleep = Math.max(
            0,
            Math.min(100, Math.round((s.playerSleep + survivalSleepDeltaRef.current) * 10) / 10)
          );
          survivalSleepDeltaRef.current = 0;
          if (Math.abs(nextSleep - s.playerSleep) >= 0.2) {
            s.setPlayerSleep(nextSleep);
          }
        }
      }
    } else {
      peakFallYRef.current = pos.current.y;
      survivalFatigueDeltaRef.current = 0;
      survivalSleepDeltaRef.current = 0;
      survivalThirstExertionRef.current = 0;
      if (s.playerThirst < 20) s.setPlayerThirst(20);
      if (s.playerFatigue > 0) s.setPlayerFatigue(0);
      if (s.playerSleep < 100) s.setPlayerSleep(100);
    }

    // X Collision + Slab/Stair Step-Up + Minecraft Sneak Ledge Protection (Safe-Walk)
    const prevX = nextX;
    if (finisherLocked) vel.current.x = 0;
    nextX += vel.current.x * delta;
    if (isTouchingInfernoPortal(nextX, nextY, nextZ, playerHeight, 0.08, 0.08)) {
      touchedPortalInStep = true;
    }
    if (testAABB(nextX, nextY, nextZ, playerHeight)) {
      if (onGround && !s.isFlying && !testAABB(nextX, nextY + 0.56, nextZ, playerHeight)) {
        nextY += 0.52;
      } else {
        // Binary sub-step so player comes flush against obstacle surface
        let lo = prevX;
        let hi = nextX;
        for (let i = 0; i < 4; i++) {
          const mid = (lo + hi) * 0.5;
          if (testAABB(mid, nextY, nextZ, playerHeight)) {
            hi = mid;
          } else {
            lo = mid;
          }
        }
        nextX = lo;
        vel.current.x = 0;
      }
    } else if (isCrouching && onGround && !s.isFlying && vel.current.x !== 0) {
      // Prevent walking off block edges while sneaking on the ground
      if (!testAABB(nextX, nextY - 0.15, nextZ, playerHeight)) {
        nextX = prevX;
        vel.current.x = 0;
      }
    }

    // Z Collision + Slab/Stair Step-Up + Minecraft Sneak Ledge Protection (Safe-Walk)
    const prevZ = nextZ;
    if (finisherLocked) vel.current.z = 0;
    nextZ += vel.current.z * delta;
    if (isTouchingInfernoPortal(nextX, nextY, nextZ, playerHeight, 0.08, 0.08)) {
      touchedPortalInStep = true;
    }
    if (testAABB(nextX, nextY, nextZ, playerHeight)) {
      if (onGround && !s.isFlying && !testAABB(nextX, nextY + 0.56, nextZ, playerHeight)) {
        nextY += 0.52;
      } else {
        // Binary sub-step so player comes flush against obstacle surface
        let lo = prevZ;
        let hi = nextZ;
        for (let i = 0; i < 4; i++) {
          const mid = (lo + hi) * 0.5;
          if (testAABB(nextX, nextY, mid, playerHeight)) {
            hi = mid;
          } else {
            lo = mid;
          }
        }
        nextZ = lo;
        vel.current.z = 0;
      }
    } else if (isCrouching && onGround && !s.isFlying && vel.current.z !== 0) {
      // Prevent walking off block edges while sneaking on the ground
      if (!testAABB(nextX, nextY - 0.15, nextZ, playerHeight)) {
        nextZ = prevZ;
        vel.current.z = 0;
      }
    }

    if (activeMount) {
      // Mounted Horseback Movement, Vault Transition, Auto-Step-Up & Equestrian Leap
      if (mountAnimTimerRef.current > 0) {
        mountAnimTimerRef.current = Math.max(0, mountAnimTimerRef.current - delta);
        const mountTrans = 1 - mountAnimTimerRef.current / 0.72;
        activeMount.mountAnimProgress = mountTrans;
        const smoothT = mountTrans * mountTrans * (3 - 2 * mountTrans);
        const vaultArcY = Math.sin(mountTrans * Math.PI) * 0.56;
        const targetSaddleY = activeMount.y + 1.05;
        pos.current.set(
          THREE.MathUtils.lerp(mountStartPosRef.current.x, activeMount.x, smoothT),
          THREE.MathUtils.lerp(mountStartPosRef.current.y, targetSaddleY, smoothT) + vaultArcY,
          THREE.MathUtils.lerp(mountStartPosRef.current.z, activeMount.z, smoothT)
        );
        // Smoothly align camera yaw with horse's forward direction during mounting vault
        const desiredCamYaw = activeMount.yaw - Math.PI;
        let dYaw = desiredCamYaw - yaw.current;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        yaw.current += dYaw * Math.min(1, delta * 6.5);
        vel.current.set(0, 0, 0);
        onGround = true;
      } else {
        activeMount.mountAnimProgress = 1;
        let hx = activeMount.x;
        let hy = activeMount.y;
        let hz = activeMount.z;
        let hYaw = activeMount.yaw;

        // Rotate input vector by player camera yaw
        _moveEuler.set(0, yaw.current, 0, 'YXZ');
        _moveVec.applyEuler(_moveEuler);

        const isBackingUp = rawMoveZ > 0.25 && Math.abs(rawMoveX) < 0.55;
        const maxHorseSpeed = isBackingUp
          ? 5.0
          : sprintTierNow === 'fast'
          ? 20.5 * walkSpeedMult
          : sprintTierNow === 'run'
          ? 17.4 * walkSpeedMult
          : 14.2 * walkSpeedMult;
        const effectiveMaxSpeed = inLava
          ? maxHorseSpeed * 0.45
          : inWater
          ? maxHorseSpeed * 0.65
          : maxHorseSpeed;

        if (moving) {
          const targetYaw = isBackingUp
            ? yaw.current + Math.PI
            : Math.atan2(_moveVec.x, _moveVec.z);
          let dYaw = targetYaw - hYaw;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2;
          hYaw += dYaw * Math.min(1, delta * 9.5);
          horseSpeedRef.current = THREE.MathUtils.lerp(
            horseSpeedRef.current,
            isBackingUp ? -effectiveMaxSpeed : effectiveMaxSpeed,
            Math.min(1, delta * 7.5)
          );
        } else {
          horseSpeedRef.current = THREE.MathUtils.lerp(
            horseSpeedRef.current,
            0,
            Math.min(1, delta * 10.5)
          );
          if (Math.abs(horseSpeedRef.current) < 0.05) horseSpeedRef.current = 0;
          // Gently align horse neck toward rider's look direction when turning camera far
          const lookHorseYaw = yaw.current + Math.PI;
          let dYaw = lookHorseYaw - hYaw;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2;
          if (Math.abs(dYaw) > 0.45) {
            hYaw += dYaw * Math.min(1, delta * 2.8);
          }
        }

        const hVx = Math.sin(hYaw) * horseSpeedRef.current;
        const hVz = Math.cos(hYaw) * horseSpeedRef.current;

        // Vertical physics for horse
        if (inWater || inLava) {
          if (s.holdingJump || s.actionJump) {
            horseVelYRef.current = 4.2;
            if (s.actionJump) s.consumeJump();
          } else {
            horseVelYRef.current = Math.max(-2.5, horseVelYRef.current - gravity * 0.15 * delta);
          }
        } else {
          horseVelYRef.current = Math.max(-25, horseVelYRef.current - gravity * delta);
        }

        const horseCollisionH = 2.15;
        let hOnGround = false;
        const hyStep = Math.max(-1.0, Math.min(1.0, horseVelYRef.current * delta));
        hy += hyStep;
        if (testAABB(hx, hy, hz, horseCollisionH)) {
          if (horseVelYRef.current <= 0) {
            hy = getHighestCollidingFloorY(hx, hy, hz);
            hOnGround = true;
          } else {
            hy = Math.floor(hy + horseCollisionH) - horseCollisionH - 0.002;
          }
          horseVelYRef.current = 0;
        } else if (horseVelYRef.current <= 0 && !inWater) {
          if (testAABB(hx, hy - 0.04, hz, horseCollisionH)) {
            hy = getHighestCollidingFloorY(hx, hy - 0.04, hz);
            hOnGround = true;
            horseVelYRef.current = 0;
          }
        }

        // Equestrian Jump or Rearing on Space / Jump button
        if (hOnGround && (s.actionJump || s.holdingJump)) {
          if (s.actionJump) s.consumeJump();
          if (Math.abs(horseSpeedRef.current) < 1.2) {
            // Standing rear + leap!
            activeMount.rearTimer = Math.max(activeMount.rearTimer, 0.72);
            horseVelYRef.current = 9.4;
            SoundEngine.playHorseWhinnySound(0.75, false);
          } else {
            // High equestrian hurdle jump!
            horseVelYRef.current = 11.4;
            SoundEngine.playHorseHoofStep(0.85, true);
          }
          hOnGround = false;
        }

        // X collision with automatic 1-block step-up for smooth horseback traversal
        const prevHx = hx;
        hx += hVx * delta;
        if (testAABB(hx, hy, hz, horseCollisionH)) {
          if (hOnGround && !testAABB(hx, hy + 1.05, hz, horseCollisionH)) {
            hy = getHighestCollidingFloorY(hx, hy + 1.05, hz);
          } else {
            hx = prevHx;
          }
        }

        // Z collision with automatic 1-block step-up
        const prevHz = hz;
        hz += hVz * delta;
        if (testAABB(hx, hy, hz, horseCollisionH)) {
          if (hOnGround && !testAABB(hx, hy + 1.05, hz, horseCollisionH)) {
            hy = getHighestCollidingFloorY(hx, hy + 1.05, hz);
          } else {
            hz = prevHz;
          }
        }

        hx = Math.max(-5000, Math.min(5000, hx));
        hz = Math.max(-5000, Math.min(5000, hz));
        horseOnGroundRef.current = hOnGround;

        const entT0 = performance.now();
        HorseManager.getInstance().syncMountedHorseFromPlayer(
          activeMount.id,
          hx,
          hy,
          hz,
          hYaw,
          hVx,
          horseVelYRef.current,
          hVz,
          moving,
          isSprinting || Math.abs(horseSpeedRef.current) > 11.5,
          hOnGround,
          delta
        );
        frameEntityLogicAccMs += performance.now() - entT0;

        pos.current.set(hx, hy + 1.05, hz);
        vel.current.set(hVx, horseVelYRef.current, hVz);
        onGround = hOnGround;
        peakFallYRef.current = pos.current.y;
      }
    } else if (activeSeat) {
      const sHeight = activeSeat.seatHeight ?? 0.5;
      pos.current.set(
        activeSeat.x + 0.5,
        activeSeat.y + sHeight - 0.38,
        activeSeat.z + 0.5
      );
      vel.current.set(0, 0, 0);
      onGround = true;
      peakFallYRef.current = pos.current.y;
    } else {
      if (sb.active) {
        const curU = sb.elapsed / sb.duration;
        if (curU > 0.28) {
          const actualDot = (nextX - pos.current.x) * sb.dirX + (nextZ - pos.current.z) * sb.dirZ;
          const sP2 = THREE.MathUtils.clamp((curU - 0.28) / 0.58, 0, 1);
          const nominalRemaining = sb.stepDist * (1 - Math.sin(sP2 * Math.PI * 0.5));
          sb.remainingDist = Math.min(Math.max(0, sb.remainingDist - Math.max(0, actualDot)), nominalRemaining);
        }
      }
      pos.current.set(nextX, nextY, nextZ);
      // Remove the 15.5 clamping so player can explore!
      // Clamp to 5000 to prevent precision loss falling off the 10240 world edge
      pos.current.x = Math.max(-5000, Math.min(5000, pos.current.x));
      pos.current.z = Math.max(-5000, Math.min(5000, pos.current.z));
      if (pos.current.y < MIN_WORLD_Y - 10) {
        const bedrockZeroY = getBedrockZeroInternalY();
        if (pos.current.y < bedrockZeroY) {
          const safeInferno = findSafeInfernoCentralIslandDestination(
            playerFrameEnvState.hasMods ? (wx, wy, wz) => playerFrameEnvState.mods[`${wx},${wy},${wz}`] : undefined,
            undefined,
            bedrockZeroY
          );
          pos.current.set(safeInferno.x, safeInferno.y, safeInferno.z);
        } else {
          const safeSurfaceH = getTerrainHeight(pos.current.x, pos.current.z).height;
          pos.current.y = Math.max(2, safeSurfaceH + 2);
        }
        vel.current.set(0, 0, 0);
      }
    }

    // Dynamic MGSV Wall-Hugging Cover & Corner Peeking evaluation
    _moveEuler.set(0, yaw.current, 0, 'YXZ');
    _rayDir.set(rawMoveX, 0, rawMoveZ).applyEuler(_moveEuler);
    const wallCoverEligible =
      !modalOpen &&
      !s.isFlying &&
      !activeMount &&
      !activeSeat &&
      !isProne &&
      !inWater &&
      !inLava &&
      !dg.active &&
      !dd.active &&
      !ct.active &&
      !kick.active &&
      !pfState.active &&
      !prState.active &&
      onGround;
    const wc = StealthSystem.getInstance().evaluateWallCover(
      pos.current.x,
      pos.current.y,
      pos.current.z,
      moving ? _rayDir.x : 0,
      moving ? _rayDir.z : 0,
      yaw.current,
      wallCoverEligible,
      isCrouching,
      getBlock
    );
    if (lastWallCoverActiveRef.current !== wc.active) {
      coverYawTransTimerRef.current = 0.28;
    } else if (coverYawTransTimerRef.current > 0) {
      coverYawTransTimerRef.current = Math.max(0, coverYawTransTimerRef.current - delta);
    }
    lastWallCoverActiveRef.current = wc.active;
    if (wc.active && !moving && !(canUseShield && !modalOpen && !dg.active && !ct.active && !kick.active && Boolean(s.holdingBlock))) {
      const snapAlpha = 1 - Math.exp(-10.5 * delta);
      const tryX = THREE.MathUtils.lerp(pos.current.x, wc.snapX, snapAlpha);
      const tryZ = THREE.MathUtils.lerp(pos.current.z, wc.snapZ, snapAlpha);
      if (!testAABB(tryX, pos.current.y, tryZ, playerHeight)) {
        pos.current.x = tryX;
        pos.current.z = tryZ;
      }
    }

    // Instant Immersive Portal contact detection & bidirectional traversal (Overworld <-> Inferno)
    const nowTimeForPortal = performance.now();
    const portalHit =
      getTouchingInfernoPortalHit(pos.current.x, pos.current.y, pos.current.z, playerHeight, 0.22, 0.14) ||
      (touchedPortalInStep
        ? getTouchingInfernoPortalHit(pos.current.x, pos.current.y, pos.current.z, playerHeight, 0.45, 0.3)
        : null);
    const touchingPortal = portalHit !== null;

    if (touchingPortal && portalHit) {
      if (
        isInfernoPortalBlock(portalHit.blockId) &&
        !portalContactLockRef.current &&
        !portalTeleportPendingRef.current &&
        nowTimeForPortal - lastPortalTeleportTimeRef.current > 500
      ) {
        portalTeleportPendingRef.current = true;
        portalTeleportStartTimeRef.current = nowTimeForPortal;
        const cm = (window as any).chunkManager;
        try {
          const crossRes = resolveInstantPortalCrossDestination(
            pos.current.x,
            pos.current.y,
            pos.current.z,
            portalHit.x,
            portalHit.y,
            portalHit.z,
            yaw.current,
            vel.current.x,
            vel.current.z,
            getBlock,
            s.currentWorld?.modifiedBlocks
          );

          if (crossRes.autoCreatedMutations && crossRes.autoCreatedMutations.length > 0) {
            for (let i = 0; i < crossRes.autoCreatedMutations.length; i++) {
              const m = crossRes.autoCreatedMutations[i];
              blockCache.delete(packBlockKey(m.x, m.y, m.z));
            }
            s.updateBlocksBatch(crossRes.autoCreatedMutations);
            refreshFrameMods();
          }

          blockCache.clear();
          heightCache.clear();

          let finalX = crossRes.destX;
          let finalY = crossRes.destY;
          let finalZ = crossRes.destZ;

          if (testAABB(finalX, finalY, finalZ, playerHeight)) {
            // Nudge onto the clean counterpart portal threshold if step offset grazed a frame pillar
            finalX = portalHit.x + 0.5 + (crossRes.destX - pos.current.x);
            finalZ = portalHit.z + 0.5 + (crossRes.destZ - pos.current.z);
            for (let dy = 0; dy <= 4; dy += 0.5) {
              if (!testAABB(finalX, crossRes.destY + dy, finalZ, playerHeight)) {
                finalY = crossRes.destY + dy;
                break;
              }
            }
          }

          // Instantaneous position transfer preserving camera orientation (Immersive Portals style)
          pos.current.set(finalX, finalY, finalZ);
          vel.current.y = 0;

          lastSavedPos.current.copy(pos.current);
          s.savePlayerPosition(pos.current);
          s.setPlayerPosition({ x: pos.current.x, y: pos.current.y, z: pos.current.z });
          const destCx = Math.floor(pos.current.x / CHUNK_SIZE);
          const destCz = Math.floor(pos.current.z / CHUNK_SIZE);
          s.setPlayerChunk(destCx, destCz);

          if (cm && typeof cm.instantSwitchRealm === 'function') {
            cm.instantSwitchRealm(crossRes.destIsInferno, finalX, finalY, finalZ);
          }

          lastPortalTeleportTimeRef.current = nowTimeForPortal;
          portalContactLockRef.current = true;
          SoundEngine.playPortalTeleportSound();
        } catch (_err) {
          portalContactLockRef.current = false;
        } finally {
          cm?.clearInfernoPreload?.();
          portalTeleportPendingRef.current = false;
          portalTeleportDestRef.current = null;
        }
      }
    } else if (
      portalContactLockRef.current &&
      !portalTeleportPendingRef.current &&
      nowTimeForPortal - lastPortalTeleportTimeRef.current > 320
    ) {
      portalContactLockRef.current = false;
    }

    // Update Player Chunk & ensure vertical realm is synchronized with player altitude
    const currentCx = Math.floor(pos.current.x / CHUNK_SIZE);
    const currentCz = Math.floor(pos.current.z / CHUNK_SIZE);
    if (s.playerChunk.cx !== currentCx || s.playerChunk.cz !== currentCz) {
      s.setPlayerChunk(currentCx, currentCz);
    }
    if (!portalTeleportPendingRef.current) {
      const cmRealm = (window as any).chunkManager;
      if (cmRealm && typeof cmRealm.getIsInfernoRealm === 'function') {
        const actualInferno = pos.current.y < getBedrockZeroInternalY();
        if (cmRealm.getIsInfernoRealm() !== actualInferno && typeof cmRealm.setVerticalRealm === 'function') {
          cmRealm.setVerticalRealm(actualInferno, currentCx, currentCz);
        }
      }
    }

    // Auto-save player position periodically (every 1.5s) if moved > 0.2 blocks
    const now = performance.now();
    if (now - lastSaveTime.current > 1500) {
      lastSaveTime.current = now;
      if (pos.current.distanceToSquared(lastSavedPos.current) > 0.04) {
        lastSavedPos.current.copy(pos.current);
        s.savePlayerPosition(pos.current);
      }
    }

    // Sync position & orientation to store for ChunkManager, persistence, Coordinates HUD & Compass (every 100ms)
    if (!modalOpen && now - lastPosSyncTime.current > 100) {
      lastPosSyncTime.current = now;
      const curPos = s.playerPosition;
      const moveThresh = s.showCoordinatesHud ? 0.25 : 0.65;
      const blockChanged =
        s.showCoordinatesHud &&
        (Math.floor(curPos.x) !== Math.floor(pos.current.x) ||
          Math.floor(curPos.y) !== Math.floor(pos.current.y) ||
          Math.floor(curPos.z) !== Math.floor(pos.current.z));
      if (
        blockChanged ||
        Math.abs(curPos.x - pos.current.x) >= moveThresh ||
        Math.abs(curPos.y - pos.current.y) >= moveThresh ||
        Math.abs(curPos.z - pos.current.z) >= moveThresh
      ) {
        s.setPlayerPosition({ x: pos.current.x, y: pos.current.y, z: pos.current.z });
      }
      if (s.showCompassHud && Math.abs(s.playerYaw - yaw.current) >= 0.025) {
        s.setPlayerYaw(yaw.current);
      }
    }

    const prevSelBlk = prevSelectedToolBlockRef.current;
    const switchedToolThisFrame =
      s.selectedBlock !== prevSelBlk && (isToolItem(prevSelBlk) || isToolItem(s.selectedBlock));
    prevSelectedToolBlockRef.current = s.selectedBlock;
    if (switchedToolThisFrame) {
      lastSwordSwingTimeRef.current = 0;
    }
    // Counter-Attack Strike Hit Check (executes once during active counter-riposte apex)
    if (ct.active && !ct.hitChecked) {
      const cuHit = ct.elapsed / Math.max(0.01, ct.duration);
      if (cuHit >= 0.14 && cuHit <= 0.44) {
        _moveEuler.set(pitch.current, yaw.current, 0, 'YXZ');
        _rayDir.set(0, 0, -1).applyEuler(_moveEuler);
        const eyeYCounter = pos.current.y + playerHeight;
        const counterReach = Math.max(5.8, (modPhysics.reachDistance || 5.0) + 0.85);
        const cattleHitC = CattleHerdManager.getInstance().raycastCattle(
          pos.current.x, eyeYCounter, pos.current.z, _rayDir.x, _rayDir.y, _rayDir.z, counterReach, true
        );
        const poultryHitC = PoultryFlockManager.getInstance().raycastPoultry(
          pos.current.x, eyeYCounter, pos.current.z, _rayDir.x, _rayDir.y, _rayDir.z, counterReach, true
        );
        const horseHitC = HorseManager.getInstance().raycastHorse(
          pos.current.x, eyeYCounter, pos.current.z, _rayDir.x, _rayDir.y, _rayDir.z, counterReach, true
        );
        const npcHitC = NPCManager.getInstance().raycastNPC(
          pos.current.x, eyeYCounter, pos.current.z, _rayDir.x, _rayDir.y, _rayDir.z, counterReach, true, false
        );
        const cDistC = cattleHitC ? cattleHitC.distance : Infinity;
        const pDistC = poultryHitC ? poultryHitC.distance : Infinity;
        const hDistC = horseHitC ? horseHitC.distance : Infinity;
        const nDistC = npcHitC ? npcHitC.distance : Infinity;
        const closestCounterDist = Math.min(cDistC, pDistC, hDistC, nDistC);
        if (closestCounterDist < Infinity) {
          ct.hitChecked = true;
          const rawTool = getToolDef(s.selectedBlock)?.type;
          const isUnarmedCounter = !rawTool;
          const baseAttack = getEffectiveAttackDamage(s.selectedBlock, s.equippedTools);
          const counterDamage = isUnarmedCounter
            ? 2
            : Math.max(5, Math.round(baseAttack.damage * 1.65));
          let hitLanded = true;
          if (nDistC <= cDistC && nDistC <= pDistC && nDistC <= hDistC && npcHitC) {
            const wType: NPCIncomingWeaponType =
              rawTool === 'sword' || rawTool === 'axe' || rawTool === 'pickaxe' || rawTool === 'shovel'
                ? rawTool
                : 'unarmed';
            const outcome = NPCManager.getInstance().receivePlayerAttack({
              targetId: npcHitC.entity.id,
              damage: counterDamage,
              attackerPos: { x: pos.current.x, y: pos.current.y, z: pos.current.z },
              weaponType: wType,
              isCounterAttack: true,
              isSwordAttack: wType === 'sword',
              hitX: npcHitC.hitX,
              hitY: npcHitC.hitY,
              hitZ: npcHitC.hitZ,
            });
            hitLanded = outcome === 'hit' || outcome === 'finisher';
            if (outcome === 'finisher') {
              const victim = NPCManager.getInstance().getNPCById(npcHitC.entity.id);
              if (victim) {
                const vYaw = victim.finisherTargetYaw;
                const sep = (FINISHER_VARIANT_SPECS[victim.finisherVariant] ?? FINISHER_VARIANT_SPECS[0]).sep;
                dodgeRef.current.active = false;
                dodgeRef.current.type = 'none';
                ct.active = false;
                ct.dir = 'none';
                sprintBrakeRef.current.active = false;
                pfState.active = true;
                pfState.role = 'attacker';
                pfState.partnerNpcId = victim.id;
                pfState.attackerName = victim.name;
                pfState.variant = victim.finisherVariant;
                pfState.elapsed = 0;
                pfState.duration = victim.finisherDuration;
                pfState.preHitDone = false;
                pfState.impaleDone = false;
                pfState.withdrawDone = false;
                pfState.alignX = victim.finisherAlignX + Math.sin(vYaw) * sep;
                pfState.alignZ = victim.finisherAlignZ + Math.cos(vYaw) * sep;
                pfState.lookYaw = vYaw;
                pfState.charYaw = vYaw + Math.PI;
              }
            } else if (outcome === 'parried_sword' || outcome === 'blocked_shield') {
              fpTelemetryRef.current.hitImpactCount = (fpTelemetryRef.current.hitImpactCount ?? 0) + 1;
              fpTelemetryRef.current.hitImpactStrength = 0.72;
            }
          } else if (pDistC <= cDistC && pDistC <= hDistC && poultryHitC) {
            PoultryFlockManager.getInstance().attackPoultry(
              poultryHitC.entity.id, counterDamage, pos.current.x, pos.current.y, pos.current.z
            );
          } else if (hDistC <= cDistC && horseHitC) {
            HorseManager.getInstance().attackHorse(
              horseHitC.entity.id, counterDamage, pos.current.x, pos.current.y, pos.current.z
            );
          } else if (cattleHitC) {
            CattleHerdManager.getInstance().attackCattle(
              cattleHitC.entity.id, counterDamage, pos.current.x, pos.current.y, pos.current.z
            );
          }
          if (hitLanded) {
            s.recordAnimalHit();
            fpTelemetryRef.current.hitImpactCount = (fpTelemetryRef.current.hitImpactCount ?? 0) + 1;
            fpTelemetryRef.current.hitImpactStrength = 1.25;
            SoundEngine.playSwordHitImpactSound(true, 0.92);
          }
          forceWailaUpdate.current = true;
        } else if (cuHit >= 0.40) {
          ct.hitChecked = true;
        }
      }
    }

    // Dedicated Kick Strike Hit Check (executes at kick extension apex)
    if (kick.active && !kick.hitChecked) {
      const kuHit = kick.elapsed / Math.max(0.01, kick.duration);
      if (kuHit >= 0.20 && kuHit <= 0.56) {
        _moveEuler.set(pitch.current, yaw.current, 0, 'YXZ');
        _rayDir.set(0, 0, -1).applyEuler(_moveEuler);
        const eyeYKick = pos.current.y + playerHeight;
        const kickReach = Math.max(4.8, (modPhysics.reachDistance || 5.0) - 0.1);
        const cattleHitK = CattleHerdManager.getInstance().raycastCattle(
          pos.current.x, eyeYKick, pos.current.z, _rayDir.x, _rayDir.y, _rayDir.z, kickReach, true
        );
        const poultryHitK = PoultryFlockManager.getInstance().raycastPoultry(
          pos.current.x, eyeYKick, pos.current.z, _rayDir.x, _rayDir.y, _rayDir.z, kickReach, true
        );
        const horseHitK = HorseManager.getInstance().raycastHorse(
          pos.current.x, eyeYKick, pos.current.z, _rayDir.x, _rayDir.y, _rayDir.z, kickReach, true
        );
        const npcHitK = NPCManager.getInstance().raycastNPC(
          pos.current.x, eyeYKick, pos.current.z, _rayDir.x, _rayDir.y, _rayDir.z, kickReach, true, false
        );
        const cDistK = cattleHitK ? cattleHitK.distance : Infinity;
        const pDistK = poultryHitK ? poultryHitK.distance : Infinity;
        const hDistK = horseHitK ? horseHitK.distance : Infinity;
        const nDistK = npcHitK ? npcHitK.distance : Infinity;
        const closestKickDist = Math.min(cDistK, pDistK, hDistK, nDistK);
        if (closestKickDist < Infinity) {
          kick.hitChecked = true;
          const kickDamage = 2;
          let hitLanded = true;
          if (nDistK <= cDistK && nDistK <= pDistK && nDistK <= hDistK && npcHitK) {
            const outcome = NPCManager.getInstance().receivePlayerAttack({
              targetId: npcHitK.entity.id,
              damage: kickDamage,
              attackerPos: { x: pos.current.x, y: pos.current.y, z: pos.current.z },
              weaponType: 'unarmed',
              isCounterAttack: kick.comboIndex === 2,
              isSwordAttack: false,
              hitX: npcHitK.hitX,
              hitY: npcHitK.hitY,
              hitZ: npcHitK.hitZ,
            });
            hitLanded = outcome === 'hit' || outcome === 'finisher';
            if (outcome === 'blocked_shield') {
              fpTelemetryRef.current.hitImpactCount = (fpTelemetryRef.current.hitImpactCount ?? 0) + 1;
              fpTelemetryRef.current.hitImpactStrength = 0.72;
            }
          } else if (pDistK <= cDistK && pDistK <= hDistK && poultryHitK) {
            PoultryFlockManager.getInstance().attackPoultry(
              poultryHitK.entity.id, kickDamage, pos.current.x, pos.current.y, pos.current.z
            );
          } else if (hDistK <= cDistK && horseHitK) {
            HorseManager.getInstance().attackHorse(
              horseHitK.entity.id, kickDamage, pos.current.x, pos.current.y, pos.current.z
            );
          } else if (cattleHitK) {
            CattleHerdManager.getInstance().attackCattle(
              cattleHitK.entity.id, kickDamage, pos.current.x, pos.current.y, pos.current.z
            );
          }
          if (hitLanded) {
            s.recordAnimalHit();
            fpTelemetryRef.current.hitImpactCount = (fpTelemetryRef.current.hitImpactCount ?? 0) + 1;
            fpTelemetryRef.current.hitImpactStrength = kick.comboIndex === 2 ? 1.15 : 0.88;
            SoundEngine.playKickImpactSound(kick.comboIndex === 2, 0.90);
          }
          forceWailaUpdate.current = true;
        } else if (kuHit >= 0.48) {
          kick.hitChecked = true;
        }
      }
    }

    const isHoldingTool = isToolItem(s.selectedBlock);
    const toolUsageLocked =
      switchedToolThisFrame ||
      dg.active ||
      ct.active ||
      kick.active ||
      Boolean(fpTelemetryRef.current.isToolBusy) ||
      (s.cameraMode === '1st' && Boolean(fpTelemetryRef.current.is1PToolBusy));
    const isBlockingActionLock = canUseShield && !dg.active && !ct.active && !kick.active && Boolean(s.holdingBlock);

    // Raycast for Break/Place/AttackAnimal with survival progressive mining, 3D block drops, and exact hitbox intersection
    if (!modalOpen && !ct.active && !kick.active && (s.actionBreak || s.actionPlace || s.actionAttackAnimal)) {
      const nowTime = performance.now();
      _moveEuler.set(pitch.current, yaw.current, 0, 'YXZ');
      _rayDir.set(0, 0, -1).applyEuler(_moveEuler);
      const eyeY = pos.current.y + playerHeight;
      const maxReach = modPhysics.reachDistance || 5.0;
      const animalReach = Math.max(5.5, maxReach + 0.5);

      let hit = null;
      if (s.cameraMode === '3rd') {
        const camHit = raycastBlockHitbox(
          camera.position.x,
          camera.position.y,
          camera.position.z,
          _rayDir.x,
          _rayDir.y,
          _rayDir.z,
          maxReach + 3.5
        );
        if (camHit) {
          const distToPlayer = Math.hypot(
            camHit.x + 0.5 - pos.current.x,
            camHit.y + 0.5 - eyeY,
            camHit.z + 0.5 - pos.current.z
          );
          if (distToPlayer <= maxReach + 0.6) {
            hit = camHit;
          }
        }
      }
      if (!hit) {
        hit = raycastBlockHitbox(
          pos.current.x,
          eyeY,
          pos.current.z,
          _rayDir.x,
          _rayDir.y,
          _rayDir.z,
          maxReach
        );
      }

      // Handle Dedicated Animal Attack / Silent MGSV CQC Takedown ("Bater" button, F key, or screen tap)
      let attackedAnimalThisFrame = false;
      if (s.actionAttackAnimal) {
        s.consumeAttackAnimal();
        if (!isProneOrDive && !toolUsageLocked && !isBlockingActionLock && nowTime - lastBreakTime.current > 240) {
          const stealthSys = StealthSystem.getInstance();
          const cqcCand = NPCManager.getInstance().findBestCqcCandidate(
            pos.current.x,
            pos.current.y,
            pos.current.z,
            yaw.current,
            isCrouching || isProne || wc.active,
            stealthSys.getRuntime().reflexTimeLeft > 0
          );
          if (cqcCand && (cqcCand.action === 'takedown' || cqcCand.action === 'knock_out_ground')) {
            if (NPCManager.getInstance().performCqcTakedown(cqcCand.npc.id, pos.current)) {
              cqcActionTimerRef.current = 0.44;
              lastBreakTime.current = nowTime;
              attackedAnimalThisFrame = true;
              forceWailaUpdate.current = true;
            }
          }
          if (!attackedAnimalThisFrame) {
            fpTelemetryRef.current.swingTriggerCount++;
            battleTimerRef.current = 5.5;
            if (getToolDef(s.selectedBlock)?.type === 'sword') {
              lastSwordSwingTimeRef.current = nowTime;
            }
          const cattleHit = CattleHerdManager.getInstance().raycastCattle(
            pos.current.x,
            eyeY,
            pos.current.z,
            _rayDir.x,
            _rayDir.y,
            _rayDir.z,
            animalReach,
            true // allow generous frontal cone fallback when pressing Bater button
          );
          const poultryHit = PoultryFlockManager.getInstance().raycastPoultry(
            pos.current.x,
            eyeY,
            pos.current.z,
            _rayDir.x,
            _rayDir.y,
            _rayDir.z,
            animalReach,
            true // allow generous frontal cone fallback when pressing Bater button
          );
          const horseHit = HorseManager.getInstance().raycastHorse(
            pos.current.x,
            eyeY,
            pos.current.z,
            _rayDir.x,
            _rayDir.y,
            _rayDir.z,
            animalReach,
            true
          );
          const npcHit = NPCManager.getInstance().raycastNPC(
            pos.current.x,
            eyeY,
            pos.current.z,
            _rayDir.x,
            _rayDir.y,
            _rayDir.z,
            animalReach,
            true,
            false
          );

          const cDist = cattleHit ? cattleHit.distance : Infinity;
          const pDist = poultryHit ? poultryHit.distance : Infinity;
          const hDist = horseHit ? horseHit.distance : Infinity;
          const nDist = npcHit ? npcHit.distance : Infinity;
          const closestEntityDist = Math.min(cDist, pDist, hDist, nDist);

          if (closestEntityDist < Infinity && (!hit || closestEntityDist <= hit.distance + 0.6)) {
            lastBreakTime.current = nowTime;
            attackedAnimalThisFrame = true;
            let hitLanded = true;
            const rawTool = getToolDef(s.selectedBlock)?.type;
            const isUnarmed = !rawTool;
            const effectiveAttack = getEffectiveAttackDamage(s.selectedBlock, s.equippedTools);
            const attackDmg = isUnarmed ? 2 : effectiveAttack.damage;
            if (nDist <= cDist && nDist <= pDist && nDist <= hDist && npcHit) {
              const wType: NPCIncomingWeaponType =
                rawTool === 'sword' || rawTool === 'axe' || rawTool === 'pickaxe' || rawTool === 'shovel'
                  ? rawTool
                  : 'unarmed';
              const outcome = NPCManager.getInstance().receivePlayerAttack({
                targetId: npcHit.entity.id,
                damage: attackDmg,
                attackerPos: { x: pos.current.x, y: pos.current.y, z: pos.current.z },
                weaponType: wType,
                isCounterAttack: false,
                isSwordAttack: wType === 'sword',
                hitX: npcHit.hitX,
                hitY: npcHit.hitY,
                hitZ: npcHit.hitZ,
              });
              hitLanded = outcome === 'hit' || outcome === 'finisher';
              if (outcome === 'finisher') {
                const victim = NPCManager.getInstance().getNPCById(npcHit.entity.id);
                if (victim) {
                  const vYaw = victim.finisherTargetYaw;
                  const sep = (FINISHER_VARIANT_SPECS[victim.finisherVariant] ?? FINISHER_VARIANT_SPECS[0]).sep;
                  dodgeRef.current.active = false;
                  dodgeRef.current.type = 'none';
                  ct.active = false;
                  ct.dir = 'none';
                  sprintBrakeRef.current.active = false;
                  pfState.active = true;
                  pfState.role = 'attacker';
                  pfState.partnerNpcId = victim.id;
                  pfState.attackerName = victim.name;
                  pfState.variant = victim.finisherVariant;
                  pfState.elapsed = 0;
                  pfState.duration = victim.finisherDuration;
                  pfState.preHitDone = false;
                  pfState.impaleDone = false;
                  pfState.withdrawDone = false;
                  pfState.alignX = victim.finisherAlignX + Math.sin(vYaw) * sep;
                  pfState.alignZ = victim.finisherAlignZ + Math.cos(vYaw) * sep;
                  pfState.lookYaw = vYaw;
                  pfState.charYaw = vYaw + Math.PI;
                }
              } else if (outcome === 'parried_sword' || outcome === 'blocked_shield') {
                fpTelemetryRef.current.hitImpactCount = (fpTelemetryRef.current.hitImpactCount ?? 0) + 1;
                fpTelemetryRef.current.hitImpactStrength = 0.72;
              }
            } else if (pDist <= cDist && pDist <= hDist && poultryHit) {
              PoultryFlockManager.getInstance().attackPoultry(
                poultryHit.entity.id,
                attackDmg,
                pos.current.x,
                pos.current.y,
                pos.current.z
              );
            } else if (hDist <= cDist && horseHit) {
              HorseManager.getInstance().attackHorse(
                horseHit.entity.id,
                attackDmg,
                pos.current.x,
                pos.current.y,
                pos.current.z
              );
            } else if (cattleHit) {
              CattleHerdManager.getInstance().attackCattle(
                cattleHit.entity.id,
                attackDmg,
                pos.current.x,
                pos.current.y,
                pos.current.z
              );
            }
            if (hitLanded) {
              s.recordAnimalHit();
              fpTelemetryRef.current.hitImpactCount = (fpTelemetryRef.current.hitImpactCount ?? 0) + 1;
              const hitToolType = getToolDef(s.selectedBlock)?.type;
              fpTelemetryRef.current.hitImpactStrength =
                hitToolType === 'sword' ? 1.0 : 0.78;
              if (hitToolType === 'sword') {
                SoundEngine.playSwordHitImpactSound(false, 0.78);
              } else if (!hitToolType) {
                SoundEngine.playUnarmedPunchImpactSound(false, 0.78);
              }
            }
            forceWailaUpdate.current = true;
          }
          }
        }
      }

      // Handle Continuous / Progressive Block Breaking or Attacking Animals (Cattle, Poultry, Horses & NPCs)
      if (s.actionBreak && (toolUsageLocked || isBlockingActionLock || isBowItem(s.selectedBlock))) {
        if (miningKeyRef.current !== '') {
          miningKeyRef.current = '';
          miningElapsedRef.current = 0;
          s.setMiningState(0, null);
        }
      } else if (s.actionBreak && !attackedAnimalThisFrame) {
        const cattleHit = isProneOrDive
          ? null
          : CattleHerdManager.getInstance().raycastCattle(
              pos.current.x,
              eyeY,
              pos.current.z,
              _rayDir.x,
              _rayDir.y,
              _rayDir.z,
              animalReach
            );
        const poultryHit = isProneOrDive
          ? null
          : PoultryFlockManager.getInstance().raycastPoultry(
              pos.current.x,
              eyeY,
              pos.current.z,
              _rayDir.x,
              _rayDir.y,
              _rayDir.z,
              animalReach
            );
        const horseHit = isProneOrDive
          ? null
          : HorseManager.getInstance().raycastHorse(
              pos.current.x,
              eyeY,
              pos.current.z,
              _rayDir.x,
              _rayDir.y,
              _rayDir.z,
              animalReach
            );
        const npcHit = isProneOrDive
          ? null
          : NPCManager.getInstance().raycastNPC(
              pos.current.x,
              eyeY,
              pos.current.z,
              _rayDir.x,
              _rayDir.y,
              _rayDir.z,
              animalReach,
              false,
              false
            );

        const cDist = cattleHit ? cattleHit.distance : Infinity;
        const pDist = poultryHit ? poultryHit.distance : Infinity;
        const hDist = horseHit ? horseHit.distance : Infinity;
        const nDist = npcHit ? npcHit.distance : Infinity;
        const closestEntityDist = Math.min(cDist, pDist, hDist, nDist);

        if (closestEntityDist < Infinity && (!hit || closestEntityDist <= hit.distance)) {
          const swingHoldCooldown = getToolDef(s.selectedBlock)?.type === 'sword' ? 420 : 300;
          if (nowTime - lastBreakTime.current > swingHoldCooldown) {
            lastBreakTime.current = nowTime;
            fpTelemetryRef.current.swingTriggerCount++;
            if (getToolDef(s.selectedBlock)?.type === 'sword') {
              lastSwordSwingTimeRef.current = nowTime;
            }
            const rawTool = getToolDef(s.selectedBlock)?.type;
            const isUnarmed = !rawTool;
            const effectiveAttack = getEffectiveAttackDamage(s.selectedBlock, s.equippedTools);
            const attackDamage = isUnarmed ? 2 : effectiveAttack.damage;
            let hitLanded = true;

            if (nDist <= cDist && nDist <= pDist && nDist <= hDist && npcHit) {
              const wType: NPCIncomingWeaponType =
                rawTool === 'sword' || rawTool === 'axe' || rawTool === 'pickaxe' || rawTool === 'shovel'
                  ? rawTool
                  : 'unarmed';
              const outcome = NPCManager.getInstance().receivePlayerAttack({
                targetId: npcHit.entity.id,
                damage: attackDamage,
                attackerPos: { x: pos.current.x, y: pos.current.y, z: pos.current.z },
                weaponType: wType,
                isCounterAttack: false,
                isSwordAttack: wType === 'sword',
                hitX: npcHit.hitX,
                hitY: npcHit.hitY,
                hitZ: npcHit.hitZ,
              });
              hitLanded = outcome === 'hit' || outcome === 'finisher';
              if (outcome === 'finisher') {
                const victim = NPCManager.getInstance().getNPCById(npcHit.entity.id);
                if (victim) {
                  const vYaw = victim.finisherTargetYaw;
                  const sep = (FINISHER_VARIANT_SPECS[victim.finisherVariant] ?? FINISHER_VARIANT_SPECS[0]).sep;
                  dodgeRef.current.active = false;
                  dodgeRef.current.type = 'none';
                  ct.active = false;
                  ct.dir = 'none';
                  sprintBrakeRef.current.active = false;
                  pfState.active = true;
                  pfState.role = 'attacker';
                  pfState.partnerNpcId = victim.id;
                  pfState.attackerName = victim.name;
                  pfState.variant = victim.finisherVariant;
                  pfState.elapsed = 0;
                  pfState.duration = victim.finisherDuration;
                  pfState.preHitDone = false;
                  pfState.impaleDone = false;
                  pfState.withdrawDone = false;
                  pfState.alignX = victim.finisherAlignX + Math.sin(vYaw) * sep;
                  pfState.alignZ = victim.finisherAlignZ + Math.cos(vYaw) * sep;
                  pfState.lookYaw = vYaw;
                  pfState.charYaw = vYaw + Math.PI;
                }
              } else if (outcome === 'parried_sword' || outcome === 'blocked_shield') {
                fpTelemetryRef.current.hitImpactCount = (fpTelemetryRef.current.hitImpactCount ?? 0) + 1;
                fpTelemetryRef.current.hitImpactStrength = 0.72;
              }
            } else if (pDist <= cDist && pDist <= hDist && poultryHit) {
              PoultryFlockManager.getInstance().attackPoultry(
                poultryHit.entity.id,
                attackDamage,
                pos.current.x,
                pos.current.y,
                pos.current.z
              );
            } else if (hDist <= cDist && horseHit) {
              HorseManager.getInstance().attackHorse(
                horseHit.entity.id,
                attackDamage,
                pos.current.x,
                pos.current.y,
                pos.current.z
              );
            } else if (cattleHit) {
              CattleHerdManager.getInstance().attackCattle(
                cattleHit.entity.id,
                attackDamage,
                pos.current.x,
                pos.current.y,
                pos.current.z
              );
            }
            if (hitLanded) {
              s.recordAnimalHit();
              fpTelemetryRef.current.hitImpactCount = (fpTelemetryRef.current.hitImpactCount ?? 0) + 1;
              const hitToolType = getToolDef(s.selectedBlock)?.type;
              fpTelemetryRef.current.hitImpactStrength =
                hitToolType === 'sword' ? 1.05 : 0.80;
              if (hitToolType === 'sword') {
                SoundEngine.playSwordHitImpactSound(true, 0.80);
              } else if (!hitToolType) {
                SoundEngine.playUnarmedPunchImpactSound(true, 0.80);
              }
            }
            forceWailaUpdate.current = true;
          }
        } else if (hit && hit.blockId > 0) {
          const { x: bx, y: by, z: bz, blockId: currentBlock, subSlot: hitSubSlot } = hit;
          const isUnbreakable =
            currentBlock === ID_BEDROCK || by === getBedrockZeroInternalY() || by <= MIN_WORLD_Y;

          if (!isUnbreakable) {
            const targetKey = `${bx},${by},${bz},${hitSubSlot ?? -1},${currentBlock}`;
            const hardness = s.gameMode === 'creative' ? 0 : getBlockHardness(currentBlock);

            if (nowTime - lastMiningSwingRef.current > 210) {
              lastMiningSwingRef.current = nowTime;
              fpTelemetryRef.current.swingTriggerCount++;
            }

            let readyToBreak = false;
            if (s.gameMode === 'creative' || hardness <= 0.12) {
              if (nowTime - lastBreakTime.current > 170) {
                readyToBreak = true;
              }
            } else {
              if (miningKeyRef.current !== targetKey) {
                miningKeyRef.current = targetKey;
                miningElapsedRef.current = 0;
              }
              const blkDef = BLOCK_DEFS[currentBlock];
              const miningCalc = getEffectiveMiningSpeed(
                currentBlock,
                blkDef?.identifier || '',
                s.selectedBlock,
                s.equippedTools
              );
              miningElapsedRef.current += delta * miningCalc.speed;
              const progress = Math.min(1, miningElapsedRef.current / hardness);
              s.setMiningState(progress, { x: bx, y: by, z: bz, blockId: currentBlock });
              SoundEngine.playBlockMineHitSound(currentBlock, progress);
              if (progress >= 1) {
                readyToBreak = true;
                miningKeyRef.current = '';
                miningElapsedRef.current = 0;
                s.setMiningState(0, null);
              }
            }

            if (readyToBreak) {
              lastBreakTime.current = nowTime;
              if (getToolDef(s.selectedBlock)?.type === 'sword') {
                fpTelemetryRef.current.hitImpactCount = (fpTelemetryRef.current.hitImpactCount ?? 0) + 1;
                fpTelemetryRef.current.hitImpactStrength = 0.65;
                SoundEngine.playSwordHitImpactSound(false, 0.55);
              }
              if (s.gameMode === 'survival') {
                survivalExhaustionRef.current += 0.04;
                survivalFatigueDeltaRef.current += 0.45;
              }
              let cancelBreak = false;
              ModManager.getInstance().dispatchBlockBreak({
                x: bx,
                y: by,
                z: bz,
                blockId: currentBlock,
                playerPos: { x: pos.current.x, y: pos.current.y, z: pos.current.z },
                cancelDefaultBreak: () => {
                  cancelBreak = true;
                },
                dropItems: () => {},
                destroyBlock: (dx, dy, dz) => {
                  if (dy === getBedrockZeroInternalY() || dy <= MIN_WORLD_Y) return;
                  const prevBlk = getBlock(dx, dy, dz);
                  if (prevBlk === ID_BEDROCK) return;
                  const cm = (window as any).chunkManager;
                  const inSponge = Boolean(cm?.waterSimulator?.isInSpongeZone?.(dx, dy, dz));
                  const touchesNaturalWater =
                    !inSponge &&
                    (isWaterBlock(getBlock(dx, dy + 1, dz)) ||
                      isWaterBlock(getBlock(dx + 1, dy, dz)) ||
                      isWaterBlock(getBlock(dx - 1, dy, dz)) ||
                      isWaterBlock(getBlock(dx, dy, dz + 1)) ||
                      isWaterBlock(getBlock(dx, dy, dz - 1)));
                  blockCache.delete(packBlockKey(dx, dy, dz));
                  s.updateBlock(dx, dy, dz, touchesNaturalWater ? BlockType.WATER : 0);
                  if (prevBlk > 0) {
                    emitBlockBreakFragments(dx, dy, dz, prevBlk, getBlockLocalBounds(prevBlk));
                    if (nowTime - lastExplosionSoundRef.current > 180) {
                      lastExplosionSoundRef.current = nowTime;
                      SoundEngine.playExplosionSound();
                    }
                    if (s.blockDropsEnabled) {
                      const dropInfo = getBlockDropInfo(prevBlk);
                      if (dropInfo.dropBlockId > 0 && dropInfo.count > 0) {
                        s.spawnDroppedItem(dropInfo.dropBlockId, dropInfo.count, dx + 0.5, dy + 0.42, dz + 0.5);
                      }
                    }
                  }
                  if (cm) {
                    cm.notifyBlockChanged(dx, dy, dz);
                  }
                },
              });

              if (!cancelBreak) {
                emitBlockBreakFragments(bx, by, bz, currentBlock, hit.bounds);
                SoundEngine.playBlockBreakSound(currentBlock);
                const cm = (window as any).chunkManager;
                if (currentBlock === ID_SPONGE && cm) {
                  cm.removeSponge(bx, by, bz);
                }
                const deactMutations =
                  currentBlock === ID_INFERNO_PORTAL ||
                  isInfernoPortalBlock(currentBlock) ||
                  isPortalFrameBlock(currentBlock)
                    ? buildPortalDeactivationMutations(bx, by, bz, getBlock)
                    : [];
                const inSponge = Boolean(cm?.waterSimulator?.isInSpongeZone?.(bx, by, bz));
                const touchesNaturalWater =
                  !inSponge &&
                  currentBlock !== ID_INFERNO_PORTAL &&
                  !isInfernoPortalBlock(currentBlock) &&
                  (isWaterBlock(getBlock(bx, by + 1, bz)) ||
                    isWaterBlock(getBlock(bx + 1, by, bz)) ||
                    isWaterBlock(getBlock(bx - 1, by, bz)) ||
                    isWaterBlock(getBlock(bx, by, bz + 1)) ||
                    isWaterBlock(getBlock(bx, by, bz - 1)));
                blockCache.delete(packBlockKey(bx, by, bz));
                if (
                  s.seatedFurniture &&
                  s.seatedFurniture.x === bx &&
                  s.seatedFurniture.y === by &&
                  s.seatedFurniture.z === bz
                ) {
                  s.standUpFromFurniture();
                }
                if (isWardrobeFurnitureBlock(currentBlock)) {
                  if (s.openWardrobeCoords[`${bx},${by},${bz}`]) {
                    s.toggleWardrobeDoors(bx, by, bz);
                  }
                }
                if (hitSubSlot !== undefined && hitSubSlot >= 0) {
                  const existingCluster = s.currentWorld?.floraClusters?.[`${bx},${by},${bz}`];
                  if (existingCluster) {
                    const nextSlots: [number, number, number, number] = [
                      existingCluster[0],
                      existingCluster[1],
                      existingCluster[2],
                      existingCluster[3],
                    ];
                    nextSlots[hitSubSlot] = 0;
                    const anyLeft = nextSlots[0] > 0 || nextSlots[1] > 0 || nextSlots[2] > 0 || nextSlots[3] > 0;
                    s.updateFloraCluster(
                      bx,
                      by,
                      bz,
                      anyLeft ? nextSlots : null,
                      touchesNaturalWater ? BlockType.WATER : 0
                    );
                  } else {
                    s.updateBlock(bx, by, bz, touchesNaturalWater ? BlockType.WATER : 0);
                  }
                } else {
                  s.updateBlock(bx, by, bz, touchesNaturalWater ? BlockType.WATER : 0);
                }

                // Spawn realistic 3D dropped block/item AFTER block is cleared so it never gets trapped inside the broken block
                if (s.blockDropsEnabled) {
                  const dropInfo = getBlockDropInfo(currentBlock);
                  if (dropInfo.dropBlockId > 0 && dropInfo.count > 0) {
                    const belowSolid = isSolid(bx, by - 1, bz);
                    let outDx = hit.placeX - bx;
                    let outDz = hit.placeZ - bz;
                    if (outDx === 0 && outDz === 0 && belowSolid) {
                      const toPlayerX = pos.current.x - (bx + 0.5);
                      const toPlayerZ = pos.current.z - (bz + 0.5);
                      const len = Math.hypot(toPlayerX, toPlayerZ) || 1;
                      outDx = toPlayerX / len;
                      outDz = toPlayerZ / len;
                    }
                    const spawnX = bx + 0.5 + (belowSolid ? outDx * 0.26 : 0);
                    const spawnY = by + 0.34;
                    const spawnZ = bz + 0.5 + (belowSolid ? outDz * 0.26 : 0);
                    const dropVel = belowSolid
                      ? {
                          vx: outDx * 1.35 + (Math.random() - 0.5) * 0.5,
                          vy: 0.95 + Math.random() * 0.45,
                          vz: outDz * 1.35 + (Math.random() - 0.5) * 0.5,
                        }
                      : {
                          vx: (Math.random() - 0.5) * 0.9,
                          vy: 0.85 + Math.random() * 0.55,
                          vz: (Math.random() - 0.5) * 0.9,
                        };
                    s.spawnDroppedItem(
                      dropInfo.dropBlockId,
                      dropInfo.count,
                      spawnX,
                      spawnY,
                      spawnZ,
                      dropVel
                    );
                  }
                }
                if (deactMutations.length > 0) {
                  for (let i = 0; i < deactMutations.length; i++) {
                    const dm = deactMutations[i];
                    blockCache.delete(packBlockKey(dm.x, dm.y, dm.z));
                  }
                  s.updateBlocksBatch(deactMutations);
                }
                // Collapse any unsupported flora or ground ornament resting directly on top of a broken solid block
                let cleanedAboveFlora = false;
                if (hitSubSlot === undefined) {
                  const aboveCluster = s.currentWorld?.floraClusters?.[`${bx},${by + 1},${bz}`];
                  const aboveBlk = getBlock(bx, by + 1, bz);
                  if (aboveCluster) {
                    blockCache.delete(packBlockKey(bx, by + 1, bz));
                    s.updateFloraCluster(bx, by + 1, bz, null, 0);
                    if (s.blockDropsEnabled) {
                      for (let q = 0; q < 4; q++) {
                        if (aboveCluster[q] > 0) {
                          const dInfo = getBlockDropInfo(aboveCluster[q]);
                          if (dInfo.dropBlockId > 0 && dInfo.count > 0) {
                            s.spawnDroppedItem(dInfo.dropBlockId, dInfo.count, bx + 0.5, by + 1.3, bz + 0.5);
                          }
                        }
                      }
                    }
                    cleanedAboveFlora = true;
                  } else if (
                    aboveBlk > 0 &&
                    (isFloraBlock(aboveBlk) || isPebbleBlock(aboveBlk) || isMossOrLichenGroundBlock(aboveBlk))
                  ) {
                    blockCache.delete(packBlockKey(bx, by + 1, bz));
                    s.updateBlock(bx, by + 1, bz, 0);
                    if (s.blockDropsEnabled) {
                      const dInfo = getBlockDropInfo(aboveBlk);
                      if (dInfo.dropBlockId > 0 && dInfo.count > 0) {
                        s.spawnDroppedItem(dInfo.dropBlockId, dInfo.count, bx + 0.5, by + 1.3, bz + 0.5);
                      }
                    }
                    cleanedAboveFlora = true;
                  }
                }
                refreshFrameMods();
                // Collapse any unsupported blocks, pebbles, flora, or floating trees/columns above the broken block
                triggerWorldGravityCollapse(bx, by, bz, getBlock, (cx, cy, cz) => {
                  blockCache.delete(packBlockKey(cx, cy, cz));
                });
                refreshFrameMods();
                if (cm) {
                  cm.notifyBlockChanged(bx, by, bz);
                  if (cleanedAboveFlora) {
                    cm.notifyBlockChanged(bx, by + 1, bz);
                  }
                  for (let i = 0; i < deactMutations.length; i++) {
                    const dm = deactMutations[i];
                    cm.notifyBlockChanged(dm.x, dm.y, dm.z);
                  }
                }
              }
              forceWailaUpdate.current = true;
            }
          }
        } else {
          if (miningKeyRef.current !== '') {
            miningKeyRef.current = '';
            miningElapsedRef.current = 0;
            s.setMiningState(0, null);
          }
          const swingToolNow = getToolDef(s.selectedBlock)?.type;
          if (!isProneOrDive && swingToolNow === 'sword' && nowTime - lastBreakTime.current > 420) {
            lastBreakTime.current = nowTime;
            lastSwordSwingTimeRef.current = nowTime;
            fpTelemetryRef.current.swingTriggerCount++;
          } else if (!isProneOrDive && !swingToolNow && s.selectedBlock <= 0 && nowTime - lastBreakTime.current > 270) {
            lastBreakTime.current = nowTime;
            fpTelemetryRef.current.swingTriggerCount++;
          }
        }
      }

      // Handle Block Placing, Animal/Herd Spawning, or Survival Food Consumption
      const canPlace = s.actionPlace && nowTime - lastPlaceTime.current > 180;
      if (canPlace) {
        lastPlaceTime.current = nowTime;
        if (!(isHoldingTool && toolUsageLocked)) {
          fpTelemetryRef.current.swingTriggerCount++;
        }

        // Direct right-click interaction with NPC under crosshair
        const npcClickHit = NPCManager.getInstance().raycastNPC(
          pos.current.x,
          eyeY,
          pos.current.z,
          _rayDir.x,
          _rayDir.y,
          _rayDir.z,
          6.5,
          false
        );
        if (npcClickHit && (!hit || npcClickHit.distance <= hit.distance + 0.3)) {
          NPCManager.getInstance().interactWithNPC(npcClickHit.entity.id, 'greet');
          s.setActiveNpcModalId(npcClickHit.entity.id);
          s.consumePlace();
          return;
        }

        // Direct right-click interaction with Medieval Chairs/Thrones/Beds or Wardrobes (when not sneaking)
        if (hit && hit.blockId > 0 && !isCrouching) {
          if (isSittableFurnitureBlock(hit.blockId)) {
            if (
              activeSeat &&
              activeSeat.x === hit.x &&
              activeSeat.y === hit.y &&
              activeSeat.z === hit.z
            ) {
              s.standUpFromFurniture();
              pos.current.set(hit.x + 0.5, hit.y + 0.65, hit.z + 0.5);
              vel.current.set(0, 1.8, 0);
            } else {
              const decFurn = decodeMedievalFurnitureBlock(hit.blockId);
              const seatH = decFurn?.archetype.seatHeight ?? 0.5;
              if (activeMount) {
                HorseManager.getInstance().dismountCurrentHorse();
                activeMount = undefined;
              }
              if (s.isFlying) s.toggleFlight();
              s.sitOnFurniture({
                x: hit.x,
                y: hit.y,
                z: hit.z,
                blockId: hit.blockId,
                seatHeight: seatH,
                yaw: yaw.current,
              });
              pos.current.set(hit.x + 0.5, hit.y + seatH - 0.38, hit.z + 0.5);
              vel.current.set(0, 0, 0);
            }
            SoundEngine.playBlockPlaceSound(hit.blockId);
            s.consumePlace();
            forceWailaUpdate.current = true;
            return;
          }
          if (isWardrobeFurnitureBlock(hit.blockId)) {
            try {
              if (document.pointerLockElement) document.exitPointerLock?.();
            } catch {
              // ignore
            }
            SoundEngine.playBlockPlaceSound(hit.blockId);
            s.openWardrobeModal(hit.x, hit.y, hit.z, hit.blockId);
            s.consumePlace();
            forceWailaUpdate.current = true;
            return;
          }
        }

        // 0. Handle Animal & Herd/Flock Spawn Items (IDs 1745..1750)
        if (isAnimalSpawnItemBlock(s.selectedBlock)) {
          const hasSpawnItem =
            s.gameMode === 'creative' || (s.hotbarCounts[s.selectedSlotIndex] || 0) > 0;
          if (hasSpawnItem) {
            const spawnX = hit ? hit.placeX + 0.5 : pos.current.x + _rayDir.x * 3.5;
            const spawnY = hit ? hit.placeY : pos.current.y;
            const spawnZ = hit ? hit.placeZ + 0.5 : pos.current.z + _rayDir.z * 3.5;

            if (s.maxEntities > 0 && EntityPopulationManager.getInstance().canSpawn(1)) {
              if (s.selectedBlock === 1745) {
                CattleHerdManager.getInstance().spawnBullAt(spawnX, spawnY, spawnZ);
              } else if (s.selectedBlock === 1746) {
                CattleHerdManager.getInstance().spawnCowAt(spawnX, spawnY, spawnZ);
              } else if (s.selectedBlock === 1747) {
                CattleHerdManager.getInstance().spawnHerdAt(spawnX, spawnY, spawnZ);
              } else if (s.selectedBlock === 1748) {
                PoultryFlockManager.getInstance().spawnRoosterAt(spawnX, spawnY, spawnZ);
              } else if (s.selectedBlock === 1749) {
                PoultryFlockManager.getInstance().spawnHenAt(spawnX, spawnY, spawnZ);
              } else if (s.selectedBlock === 1750) {
                PoultryFlockManager.getInstance().spawnFlockAt(spawnX, spawnY, spawnZ);
              } else if (s.selectedBlock === 1751) {
                HorseManager.getInstance().spawnSingleHorseAt(spawnX, spawnY, spawnZ);
              } else if (s.selectedBlock === 1752) {
                HorseManager.getInstance().spawnHorseCoupleAt(spawnX, spawnY, spawnZ);
              }

              if (s.gameMode === 'survival') {
                s.consumeActiveHotbarItem(1);
              }
            }
          }
          s.consumePlace();
          return;
        }

        // 0.05 Handle NPC Summon Item (ID 1755, sc:spawn_npc)
        if (isNpcSpawnItemBlock(s.selectedBlock)) {
          const hasSpawnItem =
            s.gameMode === 'creative' || (s.hotbarCounts[s.selectedSlotIndex] || 0) > 0;
          if (hasSpawnItem && s.maxEntities > 0 && EntityPopulationManager.getInstance().canSpawn(1)) {
            const spawnX = hit ? hit.placeX + 0.5 : pos.current.x + _rayDir.x * 3.2;
            const spawnY = hit ? hit.placeY : pos.current.y;
            const spawnZ = hit ? hit.placeZ + 0.5 : pos.current.z + _rayDir.z * 3.2;
            const yawFacingPlayer = Math.atan2(pos.current.x - spawnX, pos.current.z - spawnZ);
            NPCManager.getInstance().spawnRandomNPCAt(spawnX, spawnY, spawnZ, yawFacingPlayer);
            SoundEngine.playUiClickSound(1.12);
            if (s.gameMode === 'survival') {
              s.consumeActiveHotbarItem(1);
            }
          }
          s.consumePlace();
          return;
        }

        // 0.1 Ferramentas, Suportes e Armaduras NUNCA devem ser colocados como blocos no mundo!
        if (isArmorItem(s.selectedBlock)) {
          const armorDef = getArmorDef(s.selectedBlock);
          if (armorDef) {
            const prevEquipped = s.equippedArmor[armorDef.slot] || 0;
            s.setEquippedArmor(armorDef.slot, armorDef.id);
            if (s.gameMode === 'survival') {
              s.consumeActiveHotbarItem(1);
              if (prevEquipped > 0) {
                s.addItemStackToInventory(prevEquipped, 1);
              }
            }
            SoundEngine.playUiClickSound(1.06);
          }
          s.consumePlace();
          return;
        }
        if (isHolsterItem(s.selectedBlock)) {
          const holsterDef = getHolsterDef(s.selectedBlock);
          if (holsterDef && s.equippedHolsters[holsterDef.slot] <= 0) {
            s.setEquippedHolster(holsterDef.slot, holsterDef.id);
            if (s.gameMode === 'survival') {
              s.consumeActiveHotbarItem(1);
            }
            SoundEngine.playUiClickSound(1.08);
          }
          s.consumePlace();
          return;
        }
        if (isQuiverItem(s.selectedBlock)) {
          const prevQuiver = s.equippedArmor.quiver || 0;
          if (prevQuiver <= 0) {
            s.setEquippedQuiver(QUIVER_ITEM_ID);
            if (s.gameMode === 'survival') {
              s.consumeActiveHotbarItem(1);
            }
            SoundEngine.playUiClickSound(1.08);
            useArcheryStore.getState().showBowFeedback('Aljava de Couro equipada nas costas!');
          } else {
            useArcheryStore.getState().showBowFeedback('Você já está com a Aljava equipada.');
          }
          s.consumePlace();
          return;
        }
        if (isArrowItem(s.selectedBlock)) {
          if (hasQuiverEquipped(s.equippedArmor)) {
            const loaded = s.depositArrowsToQuiver(64);
            if (loaded > 0) {
              SoundEngine.playBowNockSound(true, 0.72);
              const total = useInventoryStore.getState().getArrowAmmoCount();
              useArcheryStore.getState().showBowFeedback(`${loaded} flecha(s) colocada(s) na Aljava (${total}/64).`);
            } else {
              SoundEngine.playUiClickSound(0.70);
              const total = useInventoryStore.getState().getArrowAmmoCount();
              if (total >= 64) {
                useArcheryStore.getState().showBowFeedback('Aljava cheia (64/64 flechas).');
              } else {
                useArcheryStore.getState().showBowFeedback('Sem flechas extras no inventário.');
              }
            }
          } else {
            SoundEngine.playUiClickSound(0.62);
            useArcheryStore.getState().showBowFeedback('Equipe a Aljava de Couro primeiro!');
          }
          s.consumePlace();
          return;
        }
        if (isBowItem(s.selectedBlock)) {
          if (hasQuiverEquipped(s.equippedArmor) && (s.equippedTools.bow || 0) <= 0) {
            s.setEquippedTool('bow', BOW_ITEM_ID);
            if (s.gameMode === 'survival') {
              s.consumeActiveHotbarItem(1);
            }
            SoundEngine.playUiClickSound(1.08);
            useArcheryStore.getState().showBowFeedback('Arco pendurado na Aljava! Pressione M para sacar.');
          }
          s.consumePlace();
          return;
        }
        if (isShieldItem(s.selectedBlock)) {
          s.consumePlace();
          return;
        }
        if (isToolItem(s.selectedBlock)) {
          s.consumePlace();
          if (!isProneOrDive && !toolUsageLocked && !isBlockingActionLock) {
            fpTelemetryRef.current.swingTriggerCount++;
          }
          return;
        }

        // Check if player is drinking water directly with empty hand while in water / looking at water
        if (
          s.gameMode === 'survival' &&
          s.selectedBlock <= 0 &&
          inWater &&
          s.playerThirst < s.playerMaxThirst
        ) {
          s.drinkPlayer(6);
          SoundEngine.playEatSound(BlockType.WATER);
          s.consumePlace();
          return;
        }

        // Check if player is holding an edible/drinkable item in Survival Mode
        const edible = s.selectedBlock > 0 ? isEdibleSurvivalItem(s.selectedBlock) : null;
        const needsNutrition =
          edible?.edible &&
          ((edible.hungerRestore > 0 && s.playerHunger < s.playerMaxHunger) ||
            (edible.thirstRestore > 0 && s.playerThirst < s.playerMaxThirst));
        if (s.gameMode === 'survival' && edible?.edible && (needsNutrition || !hit)) {
          const isFlask = s.selectedBlock === WATER_FLASK_ID;
          if (needsNutrition && (isFlask || s.consumeActiveHotbarItem(1))) {
            if (isFlask && s.gameMode === 'survival' && !inWater) {
              // Flask restores thirst nicely; consume 1 flask unless swimming/refilling in water
              s.consumeActiveHotbarItem(1);
            }
            if (edible.hungerRestore > 0) s.feedPlayer(edible.hungerRestore, 2.5);
            if (edible.thirstRestore > 0) s.drinkPlayer(edible.thirstRestore);
            if (edible.healthRestore > 0) s.healPlayer(edible.healthRestore);
            SoundEngine.playEatSound(s.selectedBlock);
          }
        } else if (hit) {
          const { placeX: px, placeY: py, placeZ: pz } = hit;
          const placedBlockId = s.selectedBlock;
          const isSmallFlowerPlace = isSmallCooccupiableFloraBlock(placedBlockId);
          const isFullFloraPlace = isFullBlockFloraBlock(placedBlockId);

          // When holding a small flower and aiming directly at an existing flora block, place into that same block!
          const targetInSameBlock = isSmallFlowerPlace && isFloraBlock(hit.blockId);
          const tx = targetInSameBlock ? hit.x : px;
          const ty = targetInSameBlock ? hit.y : py;
          const tz = targetInSameBlock ? hit.z : pz;

          const inPlayerX = tx === Math.floor(pos.current.x);
          const inPlayerZ = tz === Math.floor(pos.current.z);
          const inPlayerY =
            ty >= Math.floor(pos.current.y) && ty < Math.floor(pos.current.y + playerHeight);

          const hasItemInSlot =
            placedBlockId > 0 &&
            (s.gameMode === 'creative' || (s.hotbarCounts[s.selectedSlotIndex] || 0) > 0);

          if (
            hasItemInSlot &&
            ty !== getBedrockZeroInternalY() &&
            ty > MIN_WORLD_Y &&
            !(inPlayerX && inPlayerY && inPlayerZ && isSolidCollidableBlock(placedBlockId))
          ) {
            let didPlace = false;
            blockCache.delete(packBlockKey(tx, ty, tz));
            if (isWaterBlock(placedBlockId)) {
              const cm = (window as any).chunkManager;
              const inSponge = Boolean(cm?.waterSimulator?.isInSpongeZone?.(px, py, pz));
              const touchesNaturalWater =
                !inSponge &&
                (isWaterBlock(getBlock(px + 1, py, pz)) ||
                  isWaterBlock(getBlock(px - 1, py, pz)) ||
                  isWaterBlock(getBlock(px, py, pz + 1)) ||
                  isWaterBlock(getBlock(px, py, pz - 1)) ||
                  isWaterBlock(getBlock(px, py + 1, pz)));
              if (touchesNaturalWater) {
                s.updateBlock(px, py, pz, BlockType.WATER);
                refreshFrameMods();
                if (cm) {
                  cm.notifyBlockChanged(px, py, pz);
                }
              } else if (cm) {
                cm.addWater(px, py, pz, 25);
              }
              didPlace = true;
            } else if (isLavaBlock(placedBlockId)) {
              if ((window as any).chunkManager) {
                (window as any).chunkManager.addLava(px, py, pz, 15);
              }
              didPlace = true;
            } else if (placedBlockId === ID_SPONGE) {
              s.updateBlock(px, py, pz, ID_SPONGE);
              refreshFrameMods();
              if ((window as any).chunkManager) {
                (window as any).chunkManager.addSponge(px, py, pz);
                (window as any).chunkManager.notifyBlockChanged(px, py, pz);
              }
              didPlace = true;
            } else if (
              placedBlockId === BlockType.FIRE ||
              isFireBlock(placedBlockId) ||
              placedBlockId === ID_INFERNO_PORTAL ||
              isInfernoPortalBlock(placedBlockId)
            ) {
              const portalActivation = !isWater(px, py, pz)
                ? tryIgniteHellstonePortalAt(px, py, pz, (wx, wy, wz) =>
                    wx === px && wy === py && wz === pz ? BlockType.FIRE : getBlock(wx, wy, wz)
                  )
                : null;

              if (portalActivation) {
                SoundEngine.playPortalActivateSound();
                for (let i = 0; i < portalActivation.mutations.length; i++) {
                  const m = portalActivation.mutations[i];
                  blockCache.delete(packBlockKey(m.x, m.y, m.z));
                }
                s.updateBlocksBatch(portalActivation.mutations);
                refreshFrameMods();
                if ((window as any).chunkManager) {
                  if (typeof (window as any).chunkManager.notifyPortalActivated === 'function') {
                    (window as any).chunkManager.notifyPortalActivated(portalActivation);
                  } else {
                    (window as any).chunkManager.notifyBlockChanged(px, py, pz);
                  }
                }
                didPlace = true;
              } else if (
                placedBlockId === ID_INFERNO_PORTAL ||
                isInfernoPortalBlock(placedBlockId)
              ) {
                s.updateBlock(px, py, pz, placedBlockId);
                refreshFrameMods();
                const cm = (window as any).chunkManager;
                if (cm) {
                  cm.notifyBlockChanged(px, py, pz);
                  cm.ensureOppositePortalPreviewChunks?.(
                    Math.floor(px / CHUNK_SIZE),
                    Math.floor(pz / CHUNK_SIZE),
                    false
                  );
                }
                didPlace = true;
              } else {
                const belowBlk = getBlock(px, py - 1, pz);
                const canIgniteHere =
                  !isWater(px, py, pz) &&
                  (isSolidCollidableBlock(belowBlk) ||
                    isPortalFrameBlock(getBlock(px + 1, py, pz)) ||
                    isPortalFrameBlock(getBlock(px - 1, py, pz)) ||
                    isPortalFrameBlock(getBlock(px, py, pz + 1)) ||
                    isPortalFrameBlock(getBlock(px, py, pz - 1)) ||
                    isPortalFrameBlock(getBlock(px, py + 1, pz)) ||
                    isFlammableBlock(getBlock(px + 1, py, pz)) ||
                    isFlammableBlock(getBlock(px - 1, py, pz)) ||
                    isFlammableBlock(getBlock(px, py, pz + 1)) ||
                    isFlammableBlock(getBlock(px, py, pz - 1)) ||
                    isFlammableBlock(getBlock(px, py + 1, pz)));
                if (canIgniteHere) {
                  s.updateBlock(px, py, pz, BlockType.FIRE);
                  refreshFrameMods();
                  if ((window as any).chunkManager) {
                    (window as any).chunkManager.notifyBlockChanged(px, py, pz);
                  }
                  didPlace = true;
                }
              }
            } else if (isSmallFlowerPlace || isFullFloraPlace) {
              const existingAtTarget = getBlock(tx, ty, tz);
              const existingCluster = s.currentWorld?.floraClusters?.[`${tx},${ty},${tz}`];
              const belowTargetBlk = getBlock(tx, ty - 1, tz);
              const isLilyOrAquatic =
                placedBlockId === 353 || placedBlockId === 354 || placedBlockId === 355;
              const hasSupport = isLilyOrAquatic
                ? isWaterBlock(belowTargetBlk) || isSolidCollidableBlock(belowTargetBlk)
                : isSolidCollidableBlock(belowTargetBlk);

              if (isFullFloraPlace) {
                // Block-filling plants (grasses, ferns, shrubs, patches, reeds, cacti) cannot mix or stack onto other plants
                if (
                  existingAtTarget === 0 &&
                  !existingCluster &&
                  !isFloraBlock(hit.blockId) &&
                  hasSupport
                ) {
                  s.updateBlock(tx, ty, tz, placedBlockId);
                  refreshFrameMods();
                  if ((window as any).chunkManager) {
                    (window as any).chunkManager.notifyBlockChanged(tx, ty, tz);
                  }
                  didPlace = true;
                }
              } else if (hasSupport) {
                // Small co-occupiable flower: up to 4 distinct quadrant sub-slots inside the same block
                const targetOccupiedByNonCluster =
                  existingAtTarget !== 0 &&
                  !existingCluster &&
                  !isSmallCooccupiableFloraBlock(existingAtTarget);

                if (!targetOccupiedByNonCluster) {
                  const localX = THREE.MathUtils.clamp((hit.hitPointX ?? tx + 0.5) - tx, 0.01, 0.99);
                  const localZ = THREE.MathUtils.clamp((hit.hitPointZ ?? tz + 0.5) - tz, 0.01, 0.99);
                  const clickedSlot = (localX >= 0.5 ? 1 : 0) + (localZ >= 0.5 ? 2 : 0);

                  const nextSlots: [number, number, number, number] = existingCluster
                    ? [existingCluster[0], existingCluster[1], existingCluster[2], existingCluster[3]]
                    : [0, 0, 0, 0];

                  if (!existingCluster && existingAtTarget > 0 && isSmallCooccupiableFloraBlock(existingAtTarget)) {
                    const natSlot = getNaturalFloraSlotIndex(tx, tz);
                    const keepSlot = natSlot !== clickedSlot ? natSlot : (natSlot + 1) & 3;
                    nextSlots[keepSlot] = existingAtTarget;
                  }

                  let chosenSlot = -1;
                  if (nextSlots[clickedSlot] === 0) {
                    chosenSlot = clickedSlot;
                  } else {
                    let bestDistSq = Infinity;
                    for (let q = 0; q < 4; q++) {
                      if (nextSlots[q] !== 0) continue;
                      const off = FLORA_QUADRANT_OFFSETS[q];
                      const qx = 0.5 + off.dx;
                      const qz = 0.5 + off.dz;
                      const d2 = (localX - qx) * (localX - qx) + (localZ - qz) * (localZ - qz);
                      if (d2 < bestDistSq) {
                        bestDistSq = d2;
                        chosenSlot = q;
                      }
                    }
                  }

                  if (chosenSlot !== -1) {
                    nextSlots[chosenSlot] = placedBlockId;
                    s.updateFloraCluster(tx, ty, tz, nextSlots);
                    refreshFrameMods();
                    if ((window as any).chunkManager) {
                      (window as any).chunkManager.notifyBlockChanged(tx, ty, tz);
                    }
                    didPlace = true;
                  }
                }
              }
            } else {
              const belowPlacedBlk = getBlock(px, py - 1, pz);
              const hasSolidSupportBelow = isSolidCollidableBlock(belowPlacedBlk);
              if (
                !hasSolidSupportBelow &&
                !isPortalFrameBlock(placedBlockId) &&
                placedBlockId !== 5
              ) {
                // Placed in mid-air without solid floor underneath: fall to the ground with real 3D gravity!
                if (
                  isFloraBlock(placedBlockId) ||
                  isPebbleBlock(placedBlockId) ||
                  isMossOrLichenGroundBlock(placedBlockId)
                ) {
                  s.spawnDroppedItem(placedBlockId, 1, px + 0.5, py + 0.35, pz + 0.5, {
                    vx: 0,
                    vy: -0.5,
                    vz: 0,
                  });
                } else {
                  spawnFallingBlockEntity(placedBlockId, px, py, pz, -0.5);
                }
                didPlace = true;
              } else {
                s.updateBlock(px, py, pz, placedBlockId);
                refreshFrameMods();
                const completedPortal = isPortalFrameBlock(placedBlockId)
                  ? tryIgnitePortalFromPlacedHellstone(px, py, pz, getBlock)
                  : null;
                if (completedPortal) {
                  SoundEngine.playPortalActivateSound();
                  for (let i = 0; i < completedPortal.mutations.length; i++) {
                    const m = completedPortal.mutations[i];
                    blockCache.delete(packBlockKey(m.x, m.y, m.z));
                  }
                  s.updateBlocksBatch(completedPortal.mutations);
                  refreshFrameMods();
                  if ((window as any).chunkManager) {
                    if (typeof (window as any).chunkManager.notifyPortalActivated === 'function') {
                      (window as any).chunkManager.notifyPortalActivated(completedPortal);
                    }
                  }
                }
                if ((window as any).chunkManager) {
                  (window as any).chunkManager.notifyBlockChanged(px, py, pz);
                }
                didPlace = true;
              }
            }

            if (didPlace) {
              SoundEngine.playBlockPlaceSound(placedBlockId);
              if (s.gameMode === 'survival') {
                s.consumeActiveHotbarItem(1);
              }
            }
            forceWailaUpdate.current = true;
          }
        }
      }
      if (s.actionPlace) s.consumePlace();
    } else if (!s.actionBreak && miningKeyRef.current !== '') {
      miningKeyRef.current = '';
      miningElapsedRef.current = 0;
      s.setMiningState(0, null);
    }

    // Lightweight WAILA (What Am I Looking At?) & Animal Crosshair Raycast — throttled at ~15Hz
    if (modalOpen) {
      if (targetBoxRef.current) targetBoxRef.current.visible = false;
      if (lastLookedAnimalKey.current !== '') {
        lastLookedAnimalKey.current = '';
        s.setLookedAtAnimal(null);
      }
    } else if (forceWailaUpdate.current || now - lastWailaTime.current > 65) {
      lastWailaTime.current = now;
      const eyeY = pos.current.y + playerHeight;
      _moveEuler.set(pitch.current, yaw.current, 0, 'YXZ');
      _rayDir.set(0, 0, -1).applyEuler(_moveEuler);
      const maxReach = modPhysics.reachDistance || 5.5;

      // Always check if an animal walked into or out of the crosshair (animals move even when player is still)
      const cattleHit = CattleHerdManager.getInstance().raycastCattle(
        pos.current.x,
        eyeY,
        pos.current.z,
        _rayDir.x,
        _rayDir.y,
        _rayDir.z,
        maxReach
      );
      const poultryHit = PoultryFlockManager.getInstance().raycastPoultry(
        pos.current.x,
        eyeY,
        pos.current.z,
        _rayDir.x,
        _rayDir.y,
        _rayDir.z,
        maxReach
      );
      const horseHit = HorseManager.getInstance().raycastHorse(
        pos.current.x,
        eyeY,
        pos.current.z,
        _rayDir.x,
        _rayDir.y,
        _rayDir.z,
        maxReach + 0.8
      );
      const birdHit = BirdFlockManager.getInstance().raycastBird(
        pos.current.x,
        eyeY,
        pos.current.z,
        _rayDir.x,
        _rayDir.y,
        _rayDir.z,
        48.0
      );
      const npcHit = NPCManager.getInstance().raycastNPC(
        pos.current.x,
        eyeY,
        pos.current.z,
        _rayDir.x,
        _rayDir.y,
        _rayDir.z,
        maxReach + 2.5
      );
      const cDistWaila = cattleHit ? cattleHit.distance : Infinity;
      const pDistWaila = poultryHit ? poultryHit.distance : Infinity;
      const hDistWaila = horseHit ? horseHit.distance : Infinity;
      const bDistWaila = birdHit ? birdHit.distance : Infinity;
      const nDistWaila = npcHit ? npcHit.distance : Infinity;
      const closestAnimalDist = Math.min(cDistWaila, pDistWaila, hDistWaila, bDistWaila, nDistWaila);

      if (!s.showWailaHud && closestAnimalDist === Infinity) {
        if (targetBoxRef.current) targetBoxRef.current.visible = false;
        if (lastWailaKey.current !== '') {
          lastWailaKey.current = '';
          s.setLookedAtBlock(null);
        }
        if (lastLookedAnimalKey.current !== '') {
          lastLookedAnimalKey.current = '';
          s.setLookedAtAnimal(null);
        }
      } else {
        const movedOrTurned =
          forceWailaUpdate.current ||
          closestAnimalDist < Infinity ||
          lastLookedAnimalKey.current !== '' ||
          Math.abs(pos.current.x - lastWailaOrigin.current.x) > 0.02 ||
          Math.abs(eyeY - lastWailaOrigin.current.y) > 0.02 ||
          Math.abs(pos.current.z - lastWailaOrigin.current.z) > 0.02 ||
          Math.abs(yaw.current - lastWailaYaw.current) > 0.003 ||
          Math.abs(pitch.current - lastWailaPitch.current) > 0.003;

        if (movedOrTurned) {
          forceWailaUpdate.current = false;
          lastWailaOrigin.current.set(pos.current.x, eyeY, pos.current.z);
          lastWailaYaw.current = yaw.current;
          lastWailaPitch.current = pitch.current;

          let hit = null;
          if (s.cameraMode === '3rd') {
            const camHit = raycastBlockHitbox(
              camera.position.x,
              camera.position.y,
              camera.position.z,
              _rayDir.x,
              _rayDir.y,
              _rayDir.z,
              maxReach + 3.5
            );
            if (camHit) {
              const distToPlayer = Math.hypot(
                camHit.x + 0.5 - pos.current.x,
                camHit.y + 0.5 - eyeY,
                camHit.z + 0.5 - pos.current.z
              );
              if (distToPlayer <= maxReach + 0.6) {
                hit = camHit;
              }
            }
          }
          if (!hit) {
            hit = raycastBlockHitbox(
              pos.current.x,
              eyeY,
              pos.current.z,
              _rayDir.x,
              _rayDir.y,
              _rayDir.z,
              maxReach
            );
          }

          // Update LookedAtAnimal if an animal or NPC is under the crosshair and not occluded by a closer block
          if (closestAnimalDist < Infinity && (!hit || closestAnimalDist <= hit.distance)) {
            if (targetBoxRef.current) targetBoxRef.current.visible = false;
            if (
              nDistWaila <= hDistWaila &&
              nDistWaila <= pDistWaila &&
              nDistWaila <= cDistWaila &&
              nDistWaila <= bDistWaila &&
              npcHit
            ) {
              const ent = npcHit.entity;
              const meta = getNPCPersonalityMeta(ent.personalityId);
              const distRound = Math.round(npcHit.distance * 10) / 10;
              const distBucket = Math.round(npcHit.distance);
              const aKey = `npc:${ent.id}:${ent.personalityId}:${ent.affinity}:${distBucket}:${ent.state}:${ent.isFollowingPlayer ? 1 : 0}`;
              if (aKey !== lastLookedAnimalKey.current) {
                lastLookedAnimalKey.current = aKey;
                s.setLookedAtAnimal({
                  id: ent.id,
                  kind: 'npc',
                  role: 'npc',
                  name: ent.name,
                  label: ent.name,
                  scientificName: meta.roleTitle,
                  personalityName: meta.name,
                  personalityBadgeColor: meta.badgeColor,
                  affinity: ent.affinity,
                  isFollowing: ent.isFollowingPlayer,
                  health: Math.max(0, Math.ceil(ent.health)),
                  maxHealth: ent.maxHealth,
                  distance: distRound,
                  state: ent.state,
                });
              }
            } else if (hDistWaila <= pDistWaila && hDistWaila <= cDistWaila && hDistWaila <= bDistWaila && horseHit) {
              const ent = horseHit.entity;
              const distRound = Math.round(horseHit.distance * 10) / 10;
              const distBucket = Math.round(horseHit.distance);
              const trustPct = Math.round((ent.trust / Math.max(1, ent.maxTrust)) * 10);
              const isBeingPetted = ent.petAnimTimer > 0;
              const roleLabel =
                ent.role === 'stallion'
                  ? ent.isTamed
                    ? 'Cavalo Garanhão (Domado)'
                    : 'Cavalo Garanhão Selvagem'
                  : ent.isTamed
                  ? 'Égua (Domada)'
                  : 'Égua Selvagem';
              const aKey = `horse:${ent.id}:${ent.health}:${distBucket}:${ent.state}:${ent.isTamed ? 1 : 0}:${trustPct}:${isBeingPetted ? 1 : 0}`;
              if (aKey !== lastLookedAnimalKey.current) {
                lastLookedAnimalKey.current = aKey;
                s.setLookedAtAnimal({
                  id: ent.id,
                  kind: 'horse',
                  role: ent.role,
                  name: roleLabel,
                  label: roleLabel,
                  health: Math.max(0, Math.ceil(ent.health)),
                  maxHealth: ent.maxHealth,
                  distance: distRound,
                  state: ent.state,
                  isTamed: ent.isTamed,
                  trust: ent.trust,
                  maxTrust: ent.maxTrust,
                  isBeingPetted,
                });
              }
            } else if (pDistWaila <= cDistWaila && pDistWaila <= bDistWaila && poultryHit) {
              const ent = poultryHit.entity;
              const distRound = Math.round(poultryHit.distance * 10) / 10;
              const distBucket = Math.round(poultryHit.distance);
              const roleLabel = ent.role === 'rooster' ? 'Galo Líder' : 'Galinha Caipira';
              const aKey = `poultry:${ent.id}:${ent.health}:${distBucket}:${ent.state}`;
              if (aKey !== lastLookedAnimalKey.current) {
                lastLookedAnimalKey.current = aKey;
                s.setLookedAtAnimal({
                  id: ent.id,
                  kind: 'poultry',
                  role: ent.role,
                  name: roleLabel,
                  label: roleLabel,
                  health: Math.max(0, Math.ceil(ent.health)),
                  maxHealth: ent.maxHealth,
                  distance: distRound,
                  state: ent.state,
                });
              }
            } else if (cDistWaila <= bDistWaila && cattleHit) {
              const ent = cattleHit.entity;
              const distRound = Math.round(cattleHit.distance * 10) / 10;
              const distBucket = Math.round(cattleHit.distance);
              const roleLabel = ent.role === 'bull' ? 'Boi Líder Protetor' : 'Vaca do Rebanho';
              const aKey = `cattle:${ent.id}:${ent.health}:${distBucket}:${ent.state}`;
              if (aKey !== lastLookedAnimalKey.current) {
                lastLookedAnimalKey.current = aKey;
                s.setLookedAtAnimal({
                  id: ent.id,
                  kind: 'cattle',
                  role: ent.role,
                  name: roleLabel,
                  label: roleLabel,
                  health: Math.max(0, Math.ceil(ent.health)),
                  maxHealth: ent.maxHealth,
                  distance: distRound,
                  state: ent.state,
                });
              }
            } else if (birdHit) {
              const ent = birdHit.entity;
              const distRound = Math.round(birdHit.distance * 10) / 10;
              const distBucket = Math.round(birdHit.distance * 0.5) * 2;
              const aKey = `bird:${ent.id}:${ent.health}:${distBucket}:${ent.state}`;
              if (aKey !== lastLookedAnimalKey.current) {
                lastLookedAnimalKey.current = aKey;
                s.setLookedAtAnimal({
                  id: ent.id,
                  kind: 'bird',
                  role: ent.category === 'high_raptor' ? 'raptor' : 'bird',
                  name: ent.namePt,
                  label: ent.namePt,
                  scientificName: ent.scientificName,
                  health: Math.max(0, Math.ceil(ent.health)),
                  maxHealth: ent.maxHealth,
                  distance: distRound,
                  state: ent.state,
                });
              }
            }
          } else {
            if (lastLookedAnimalKey.current !== '') {
              lastLookedAnimalKey.current = '';
              s.setLookedAtAnimal(null);
            }
          }

          if (s.showWailaHud && hit && hit.blockId > 0 && closestAnimalDist > hit.distance) {
            if (targetBoxRef.current) {
              const { bounds } = hit;
              const bw = Math.max(0.05, bounds.maxX - bounds.minX);
              const bh = Math.max(0.05, bounds.maxY - bounds.minY);
              const bd = Math.max(0.05, bounds.maxZ - bounds.minZ);
              targetBoxRef.current.scale.set(bw, bh, bd);
              targetBoxRef.current.position.set(
                hit.x + bounds.minX + bw * 0.5,
                hit.y + bounds.minY + bh * 0.5,
                hit.z + bounds.minZ + bd * 0.5
              );
              targetBoxRef.current.visible = true;
            }
            const nextKey = `${hit.blockId}:${hit.subSlot ?? -1}:${hit.x},${hit.y},${hit.z}:${hit.face}`;
            if (nextKey !== lastWailaKey.current) {
              lastWailaKey.current = nextKey;
              s.setLookedAtBlock({
                blockId: hit.blockId,
                x: hit.x,
                y: hit.y,
                z: hit.z,
                face: hit.face,
                distance: hit.distance,
              });
            }
          } else {
            if (targetBoxRef.current) {
              targetBoxRef.current.visible = false;
            }
            if (lastWailaKey.current !== '') {
              lastWailaKey.current = '';
              s.setLookedAtBlock(null);
            }
          }
        }
      }
    }

    // Smoothly interpolate eye height according to stature, sneak dip, seated/mount height, or horizontal swimming/diving position
    const eyeRatio = heightProf.eyeHeightRatio;
    const diveCamLerp = wd.active ? smootherstep01(wd.elapsed / 0.22) : 0;
    const ddProg = dd.active ? THREE.MathUtils.clamp(dd.elapsed / Math.max(0.01, dd.duration), 0, 1) : 0;
    const pgProg = pg.active ? THREE.MathUtils.clamp(pg.elapsed / Math.max(0.01, pg.duration), 0, 1) : 0;
    const peProg = pe.active ? THREE.MathUtils.clamp(pe.elapsed / Math.max(0.01, pe.duration), 0, 1) : 0;
    const proneEntryStartEye = pe.fromCrouch ? 0.88 : lerpNum(1.6, 1.32, pe.entrySpeedNorm);
    const proneEntryEyeHeight =
      THREE.MathUtils.lerp(proneEntryStartEye, 0.42, smootherstep01(peProg)) * eyeRatio;
    const diveEyeHeight =
      ddProg < 0.16
        ? THREE.MathUtils.lerp(0.88, 1.06, smootherstep01(ddProg / 0.16)) * eyeRatio
        : ddProg < 0.52
        ? THREE.MathUtils.lerp(1.06, 0.54, smootherstep01((ddProg - 0.16) / 0.36)) * eyeRatio
        : THREE.MathUtils.lerp(0.54, 0.42, smootherstep01((ddProg - 0.52) / 0.48)) * eyeRatio;
    const pgEndEyeRatio = pg.toCrouch ? 0.88 : 1.6;
    const getupEyeHeight =
      pgProg < 0.34
        ? THREE.MathUtils.lerp(0.42, 0.64, smootherstep01(pgProg / 0.34)) * eyeRatio
        : pgProg < 0.68
        ? THREE.MathUtils.lerp(0.64, pg.toCrouch ? 0.82 : 1.08, smootherstep01((pgProg - 0.34) / 0.34)) * eyeRatio
        : THREE.MathUtils.lerp(pg.toCrouch ? 0.82 : 1.08, pgEndEyeRatio, smootherstep01((pgProg - 0.68) / 0.32)) * eyeRatio;
    const targetEyeHeight = activeSeat
      ? 1.18 * eyeRatio
      : activeMount
      ? 1.42
      : wd.active
      ? THREE.MathUtils.lerp(1.52 * eyeRatio, 1.02 * eyeRatio, diveCamLerp)
      : isSwimmableWater
      ? isCompletelySubmerged
        ? (moving ? 0.80 : 0.96) * eyeRatio
        : (moving ? 0.90 : 1.08) * eyeRatio
      : dd.active
      ? diveEyeHeight
      : pg.active
      ? getupEyeHeight
      : pe.active
      ? proneEntryEyeHeight
      : isProne
      ? 0.42 * eyeRatio
      : isCrouching
      ? 0.88 * eyeRatio
      : 1.6 * eyeRatio;
    eyeHeightSmoothRef.current = THREE.MathUtils.damp(
      eyeHeightSmoothRef.current,
      targetEyeHeight,
      isSwimmableWater || wd.active || dd.active || pg.active || pe.active ? 10.0 : 11.5,
      delta
    );

    // Track true airborne time so landing knee dip ONLY triggers after a real jump/fall
    const footBlkNow = getBlock(Math.floor(pos.current.x), Math.floor(pos.current.y + 0.06), Math.floor(pos.current.z));
    const groundBlkNow = getBlock(Math.floor(pos.current.x), Math.floor(pos.current.y - 0.12), Math.floor(pos.current.z));
    const inBloodNow =
      isBloodBlock(footBlkNow) ||
      isBloodBlock(groundBlkNow) ||
      isCorpsePartBlock(footBlkNow) ||
      isCorpsePartBlock(groundBlkNow);

    if (wasInWaterSoundRef.current !== inWater) {
      wasInWaterSoundRef.current = inWater;
      SoundEngine.playWaterSplash(inWater ? 0.72 : 0.45);
    }
    if (wasInLavaSoundRef.current !== inLava) {
      wasInLavaSoundRef.current = inLava;
      SoundEngine.playLavaPop(inLava ? 0.85 : 0.5);
    }
    if (wasInBloodSoundRef.current !== inBloodNow) {
      wasInBloodSoundRef.current = inBloodNow;
      if (inBloodNow) {
        SoundEngine.playBloodPuddleSplash(0.8);
      }
    }

    if (!onGround && !s.isFlying && !inWater) {
      airborneTimeRef.current += delta;
      if (!inLava && !wd.active && !activeMount && !activeSeat) {
        const curAirY = pos.current.y;
        fallPeakYRef.current =
          fallPeakYRef.current === null ? curAirY : Math.max(fallPeakYRef.current, curAirY);
        fallDistTelemetryRef.current = Math.max(0, fallPeakYRef.current - curAirY);

        const startScanY = Math.floor(curAirY + 0.05);
        const minScanY = Math.max(MIN_WORLD_Y, startScanY - 20);
        let highestFloorY = -Infinity;
        const px = pos.current.x;
        const pz = pos.current.z;
        for (let pi = 0; pi < _FALL_PROBE_OFFSETS.length; pi += 2) {
          const bx = Math.floor(px + _FALL_PROBE_OFFSETS[pi]);
          const bz = Math.floor(pz + _FALL_PROBE_OFFSETS[pi + 1]);
          for (let by = startScanY; by >= minScanY; by--) {
            const blk = getBlock(bx, by, bz);
            if (blk !== 0 && (isSolid(bx, by, bz) || isWaterBlock(blk))) {
              const bnd = isWaterBlock(blk) ? null : getBlockLocalBounds(blk);
              const topY = by + (isWaterBlock(blk) ? 0.9 : bnd ? bnd.maxY : 1);
              if (topY <= curAirY + 0.08 && topY > highestFloorY) {
                highestFloorY = topY;
              }
              break;
            }
          }
        }
        groundClearanceTelemetryRef.current =
          highestFloorY > -Infinity ? Math.max(0, curAirY - highestFloorY) : 20.0;
      } else {
        fallPeakYRef.current = null;
        fallDistTelemetryRef.current = 0;
        groundClearanceTelemetryRef.current = 0;
      }
    } else {
      if (!camWasOnGroundRef.current && onGround && airborneTimeRef.current > 0.14) {
        if (preStepVelY < -3.8) {
          camLandingDipRef.current = -0.042;
        }
        SoundEngine.playBlockLandSound(
          groundBlkNow || footBlkNow,
          Math.max(1.0, Math.abs(preStepVelY) * 0.25)
        );
      }
      airborneTimeRef.current = 0;
      fallPeakYRef.current = null;
      fallDistTelemetryRef.current = 0;
      groundClearanceTelemetryRef.current = 0;
    }
    if (!onGround && sb.active) {
      sb.active = false;
      sb.sprintMomentum = 0;
    }
    camWasOnGroundRef.current = onGround;
    camLandingDipRef.current = THREE.MathUtils.lerp(
      camLandingDipRef.current,
      0.0,
      Math.min(1.0, delta * 10.0)
    );

    const isGroundedWalk = moving && onGround && !s.isFlying && !modalOpen && !activeMount;

    // Incremental multi-frame environmental & acoustic scan (Phase C optimization)
    const horizSpeed = Math.hypot(vel.current.x, vel.current.z);
    stepNoiseTimerRef.current = Math.max(0, stepNoiseTimerRef.current - delta);
    if (isGroundedWalk && horizSpeed > 0.25 && stepNoiseTimerRef.current <= 0) {
      stepNoiseTimerRef.current = isProne
        ? 0.52
        : isCrouching
        ? 0.42
        : sprintTierNow === 'fast'
        ? 0.24
        : sprintTierNow === 'run'
        ? 0.30
        : 0.36;
      const stepRadius =
        sprintTierNow === 'fast'
          ? 16.0
          : sprintTierNow === 'run'
          ? 10.5
          : isProne
          ? 1.6
          : isCrouching
          ? 2.4
          : 6.2;
      const stepStrength =
        sprintTierNow === 'fast'
          ? 0.88
          : sprintTierNow === 'run'
          ? 0.58
          : isProne
          ? 0.08
          : isCrouching
          ? 0.15
          : 0.36;
      StealthSystem.getInstance().emitNoise(
        pos.current.x,
        pos.current.y,
        pos.current.z,
        stepRadius,
        stepStrength,
        sprintTierNow === 'walk' ? 'footstep' : 'sprint',
        1.1
      );
    }
    mineNoiseTimerRef.current = Math.max(0, mineNoiseTimerRef.current - delta);
    if (s.actionBreak && miningKeyRef.current !== '' && mineNoiseTimerRef.current <= 0) {
      mineNoiseTimerRef.current = 0.5;
      StealthSystem.getInstance().emitNoise(pos.current.x, pos.current.y + 0.8, pos.current.z, 10.0, 0.48, 'mining', 1.2);
    }
    const envScan = PlayerEnvironmentScanner.stepFrame(px, pyFeet, pz, horizSpeed);
    if (now - lastAmbienceScanRef.current > 85) {
      lastAmbienceScanRef.current = now;
      const weatherSys = WeatherSystem.getInstance();
      SoundEngine.updateEnvironmentAmbience({
        isInferno: pos.current.y < getBedrockZeroInternalY(),
        playerY: pos.current.y,
        playerSpeed: horizSpeed,
        isUnderwater: s.isUnderwater,
        isInWater: inWater,
        nearbyLavaFactor: Math.min(1, envScan.lavaCount / 6),
        nearbyWaterFactor: Math.min(1, envScan.waterCount / 8),
        nearbyBloodFactor: Math.min(1, envScan.bloodCount / 4),
        nearbyFireFactor: Math.min(1, envScan.fireCount / 4),
        nearbyPortalFactor: Math.min(1, envScan.portalCount / 3),
        weatherIntensity: weatherSys?.rainIntensity ?? 0,
      });
    }

    // Update ambient & perceived player temperature (throttled ~500ms)
    if (now - lastTempSyncTimeRef.current >= 500) {
      lastTempSyncTimeRef.current = now;
      const isInfernoZone = pos.current.y < getBedrockZeroInternalY();
      const climateEval = GlobalClimateManager.getInstance().evaluateExactTemperatureAt(
        pos.current.x,
        pos.current.z
      );
      const diurnalOffset = Math.sin((s.timeOfDay - 0.25) * Math.PI * 2) * 4.5;
      const heatBoost = Math.min(28, envScan.fireCount * 3.5 + envScan.lavaCount * 6.5);
      const waterChill = inWater ? -6.5 : 0;
      const armorWarmth = getArmorDefenseStats(s.equippedArmor).thermalInsulation * 16;
      const infernoTemp = isInfernoZone ? 42.0 : climateEval.currentTemperatureCelsius;
      const ambientCelsius = infernoTemp + diurnalOffset + heatBoost + waterChill + armorWarmth;
      const tempNorm = Math.max(0, Math.min(1, (ambientCelsius + 22) / 68));
      if (
        Math.abs(tempNorm - s.playerTemperature) >= 0.015 ||
        Math.abs(ambientCelsius - s.playerAmbientTempCelsius) >= 0.4
      ) {
        s.setPlayerTemperature(tempNorm, ambientCelsius);
      }
    }
    const targetCamBob = isGroundedWalk
      ? isCrouching
        ? 0.18
        : sprintTierNow === 'fast'
        ? 0.92
        : sprintTierNow === 'run'
        ? 0.68
        : 0.42
      : 0.0;
    camBobWeightRef.current = THREE.MathUtils.lerp(
      camBobWeightRef.current,
      targetCamBob,
      Math.min(1.0, delta * 16.0)
    );

    const stepFreq = isCrouching
      ? 4.75
      : sprintTierNow === 'fast'
      ? 10.4 * ageProf.sprintAnimMult
      : sprintTierNow === 'run'
      ? 8.2 * THREE.MathUtils.lerp(ageProf.walkAnimMult, ageProf.sprintAnimMult, 0.55)
      : 5.8 * ageProf.walkAnimMult;
    if (camBobWeightRef.current > 0.01) {
      camWalkPhaseRef.current += delta * stepFreq;
    } else {
      const nearestRest = Math.round(camWalkPhaseRef.current / Math.PI) * Math.PI;
      camWalkPhaseRef.current = THREE.MathUtils.lerp(
        camWalkPhaseRef.current,
        nearestRest,
        Math.min(1.0, delta * 8.0)
      );
    }

    // Dynamic FOV boost when running or fast-flying
    const isActivelySprinting = isSprinting && (moving || (s.isFlying && (s.holdingJump || s.holdingCrouch)));
    const groundSprintFov =
      sprintTierNow === 'fast'
        ? 75 + 8 * ageProf.sprintMoveMult
        : 75 + 3.4 * THREE.MathUtils.lerp(1.0, ageProf.sprintMoveMult, 0.55);
    const flyBoostFov = sprintTierNow === 'fast' ? 89 : 84;
    const targetFov = isActivelySprinting
      ? s.isFlying
        ? flyBoostFov
        : groundSprintFov
      : s.isFlying && moving
      ? 79
      : 75;
    fovSmoothRef.current = THREE.MathUtils.lerp(
      fovSmoothRef.current,
      targetFov,
      Math.min(1.0, delta * 9.0)
    );
    if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
      const perspCam = camera as THREE.PerspectiveCamera;
      if (Math.abs(perspCam.fov - fovSmoothRef.current) > 0.04) {
        perspCam.fov = fovSmoothRef.current;
        perspCam.updateProjectionMatrix();
      }
    }

    // Sync zero-allocation telemetry for FirstPersonHand & Character
    const fp = fpTelemetryRef.current;
    const diveProgress = wd.active ? THREE.MathUtils.clamp(wd.elapsed / Math.max(0.35, wd.estimatedAirDur), 0, 1) : 0;
    const postDiveMermaidFactor = wd.postDiveMermaidTimer > 0
      ? THREE.MathUtils.clamp(wd.postDiveMermaidTimer / wd.postDiveMermaidDuration, 0, 1)
      : 0;
    fp.pos = pos.current;
    fp.vel = vel.current;
    fp.yaw = yaw.current;
    fp.pitch = pitch.current;
    fp.onGround = onGround;
    fp.isMoving = moving;
    fp.isCrouching = isCrouching && !activeMount;
    fp.isSprinting = isSprinting;
    fp.sprintTier = sprintTierNow;
    fp.sprintIntensity = sprintTierNow === 'fast' ? 1.0 : sprintTierNow === 'run' ? 0.56 : 0.0;
    fp.isFlying = s.isFlying;
    fp.isInWater = inWater;
    fp.isSubmerged = isCompletelySubmerged;
    fp.isSwimmableWater = isSwimmableWater;
    fp.waterDepth = waterDepth;
    fp.waterDiveActive = wd.active;
    fp.waterDiveProgress = diveProgress;
    fp.postDiveMermaidFactor = postDiveMermaidFactor;
    fp.walkPhase = camWalkPhaseRef.current;
    fp.walkWeight = camBobWeightRef.current;
    if (moving) {
      if (isSwimmableWater) {
        const rawLen = Math.hypot(rawMoveX, rawMoveZ) || 1;
        fp.localMoveZ = THREE.MathUtils.clamp(-rawMoveZ / rawLen, -1, 1);
        fp.localMoveX = THREE.MathUtils.clamp(rawMoveX / rawLen, -1, 1);
      } else {
        const hVel = Math.hypot(vel.current.x, vel.current.z);
        if (hVel > 0.15) {
          const cYaw = charYawSmoothRef.current;
          const fwdX = Math.sin(cYaw);
          const fwdZ = Math.cos(cYaw);
          const rightX = -Math.cos(cYaw);
          const rightZ = Math.sin(cYaw);
          fp.localMoveZ = THREE.MathUtils.clamp((vel.current.x * fwdX + vel.current.z * fwdZ) / hVel, -1, 1);
          fp.localMoveX = THREE.MathUtils.clamp((vel.current.x * rightX + vel.current.z * rightZ) / hVel, -1, 1);
        } else {
          const rawLen = Math.hypot(rawMoveX, rawMoveZ) || 1;
          fp.localMoveZ = THREE.MathUtils.clamp(-rawMoveZ / rawLen, -1, 1);
          fp.localMoveX = THREE.MathUtils.clamp(rawMoveX / rawLen, -1, 1);
        }
      }
    } else {
      fp.localMoveZ = 1;
      fp.localMoveX = 0;
    }
    fp.landingDip = camLandingDipRef.current;
    fp.groundClearance = groundClearanceTelemetryRef.current;
    fp.fallDistance = fallDistTelemetryRef.current;
    fp.pettingProgress =
      pettingTimerRef.current > 0 ? 1 - pettingTimerRef.current / 0.92 : 0;
    fp.isMountedOnHorse = Boolean(activeMount);
    fp.mountTransitionProgress =
      activeMount && mountAnimTimerRef.current > 0
        ? 1 - mountAnimTimerRef.current / 0.72
        : activeMount
        ? 1
        : 0;
    fp.horseWalkPhase = activeMount ? activeMount.walkPhase : 0;
    fp.horseGallopFactor = activeMount ? activeMount.gallopFactor : 0;
    fp.horseRearProgress = activeMount ? activeMount.rearProgress : 0;
    fp.staminaRatio = sprintStaminaRef.current / 100;
    fp.isStaminaDepleted = staminaDepletedRef.current;
    fp.sprintBrakeActive = sb.active;
    fp.sprintBrakeProgress = sb.active ? sb.elapsed / sb.duration : 0;
    fp.sprintBrakeIntensity = sb.intensity;
    fp.sprintBrakeRemainingZ = sb.active ? sb.remainingDist / Math.max(0.01, sb.charScale) : 0;
    fp.cameraMode = s.cameraMode;
    fp.dodgeType = dg.active ? dg.type : 'none';
    fp.dodgeProgress = dg.active ? THREE.MathUtils.clamp(dg.elapsed / Math.max(0.01, dg.duration), 0, 1) : 0;
    fp.dodgeDuration = dg.duration;
    fp.dodgeTriggerCount = dg.triggerCount;
    fp.counterAttackDir = ct.active ? ct.dir : 'none';
    fp.counterAttackProgress = ct.active ? THREE.MathUtils.clamp(ct.elapsed / Math.max(0.01, ct.duration), 0, 1) : 0;
    fp.counterAttackDuration = ct.duration;
    fp.counterAttackTriggerCount = ct.triggerCount;
    fp.counterAttackHandMode = ct.handMode;
    fp.counterAttackCrouching = ct.crouching;
    fp.counterAttackSpeedNorm = ct.speedNorm;
    fp.kickActive = kick.active;
    fp.kickProgress = kick.active ? THREE.MathUtils.clamp(kick.elapsed / Math.max(0.01, kick.duration), 0, 1) : 0;
    fp.kickDuration = kick.duration;
    fp.kickComboIndex = kick.comboIndex;
    fp.kickTriggerCount = kick.triggerCount;
    const isShieldBlockingNow =
      canUseShield &&
      !modalOpen &&
      !activeMount &&
      !activeSeat &&
      !inWater &&
      !inLava &&
      !dg.active &&
      !ct.active &&
      !kick.active &&
      !toolUsageLocked &&
      Boolean(s.holdingBlock);
    fp.isBlocking = isShieldBlockingNow;
    const nowPerfForCombat = performance.now();
    const isPlayerSwingingSwordNow =
      getToolDef(s.selectedBlock)?.type === 'sword' &&
      nowPerfForCombat - lastSwordSwingTimeRef.current < 480;
    const isPlayerRecoveringNow =
      staminaDepletedRef.current ||
      (nowPerfForCombat - lastSwordSwingTimeRef.current >= 480 &&
        nowPerfForCombat - lastSwordSwingTimeRef.current < 760);
    battleTimerRef.current = Math.max(0, battleTimerRef.current - delta);
    const hasEngagedHostile = NPCManager.getInstance().hasHostileEngagedPlayer(
      pos.current.x,
      pos.current.y,
      pos.current.z
    );
    if (
      kick.active ||
      ct.active ||
      pfState.active ||
      isPlayerSwingingSwordNow ||
      isShieldBlockingNow ||
      hasEngagedHostile ||
      Date.now() - s.lastAnimalHitTime < 1500
    ) {
      battleTimerRef.current = 5.5;
    }
    fp.inCombat =
      battleTimerRef.current > 0 ||
      kick.active ||
      ct.active ||
      pfState.active ||
      isShieldBlockingNow;
    NPCManager.getInstance().setPlayerCombatTelemetry(
      isPlayerSwingingSwordNow,
      isShieldBlockingNow,
      dg.active,
      sprintStaminaRef.current / 100,
      isPlayerRecoveringNow
    );
    fp.finisherRole = pfState.active ? pfState.role : 'none';
    fp.finisherProgress = pfState.active
      ? THREE.MathUtils.clamp(pfState.elapsed / Math.max(0.01, pfState.duration), 0, 1)
      : 0;
    fp.finisherVariant = pfState.active ? pfState.variant : 0;
    fp.ragdollActive = prState.active;
    fp.ragdollImpulseX = prState.impulseX;
    fp.ragdollImpulseZ = prState.impulseZ;
    fp.bloodHitsQueue = playerBloodQueueRef.current;
    fp.bloodResetCount = playerBloodResetCountRef.current;

    // Authoritative Bow Draw, Quiver Nock, Charge & Projectile Firing State Machine
    const bowEquippedNow = isBowItem(s.selectedBlock);
    const hasQuiverNow = hasQuiverEquipped(s.equippedArmor);
    const availableArrowsNow = getQuiverArrowCount(s.equippedArmor);
    const bowBlockedNow =
      modalOpen ||
      s.isPlayerDead ||
      prState.active ||
      pfState.active ||
      isProne ||
      dolphinDiveRef.current.active ||
      proneGetupRef.current.active ||
      isBlockingActionLock;
    const bowMech = bowMechStateRef.current;
    const bowEv = stepBowMechanics(
      bowMech,
      {
        dt: delta,
        bowEquipped: bowEquippedNow,
        blocked: bowBlockedNow,
        availableArrows: availableArrowsNow,
        hasQuiver: hasQuiverNow,
        holdingDraw: inputState.holdingBowDraw,
        pressCount: inputState.bowPressCount,
        cancelCount: inputState.bowCancelRequested,
        quiverSpeedMult: getQuiverDrawSpeedMult(s.equippedArmor),
        consumeArrow: (amt) => useInventoryStore.getState().consumeArrowAmmo(amt),
      },
      bowStepEventsRef.current
    );

    if (bowEv.startedEquip) {
      SoundEngine.playShovelUnhookSound(0.42);
    }
    if (bowEv.startedNock) {
      SoundEngine.playBowNockSound(hasQuiverNow);
    }
    if (bowEv.startedReturn) {
      SoundEngine.playBowNockSound(hasQuiverNow, 0.36);
    }
    if (bowEv.startedCreak) {
      SoundEngine.playBowDrawCreakSound();
    }
    if (bowEv.emptyDryFire === 'no_quiver') {
      SoundEngine.playUiClickSound(0.66);
      useArcheryStore
        .getState()
        .showBowFeedback('Equipe a Aljava de Couro nas costas e coloque flechas!');
    } else if (bowEv.emptyDryFire === 'no_arrows') {
      SoundEngine.playUiClickSound(0.66);
      useArcheryStore
        .getState()
        .showBowFeedback('Aljava vazia! Coloque flechas dentro da Aljava.');
    }
    if (bowEv.fired) {
      SoundEngine.playBowReleaseSound(bowEv.fireCharge);
      fp.bowFirePending = true;
      fp.bowFireCharge = bowEv.fireCharge;
    }

    fp.bowStage = bowMech.stage;
    fp.bowHasArrow = bowMech.hasArrow;
    fp.bowEquipProgress = bowEv.equipProgress;
    fp.bowNockProgress = bowEv.nockProgress;
    fp.bowReturnProgress = bowEv.returnProgress;
    fp.bowReleaseRecoil = bowMech.releaseRecoil;
    fp.bowReleaseProgress = bowEv.releaseProgress;
    fp.bowDrawActive =
      bowEquippedNow && (bowMech.stage === 'draw' || bowMech.stage === 'hold');
    fp.bowDrawForce = bowMech.drawForce;

    const bowHudPrev = bowHudLastRef.current;
    const bowForceDelta = Math.abs(bowMech.drawForce - bowHudPrev.force);
    if (
      bowEquippedNow !== bowHudPrev.held ||
      bowMech.stage !== bowHudPrev.stage ||
      availableArrowsNow !== bowHudPrev.arrows ||
      hasQuiverNow !== bowHudPrev.quiver ||
      bowMech.stage === 'equipping' ||
      bowMech.stage === 'nock' ||
      bowMech.stage === 'return_arrow' ||
      bowForceDelta >= 0.015
    ) {
      bowHudPrev.held = bowEquippedNow;
      bowHudPrev.stage = bowMech.stage;
      bowHudPrev.force = bowMech.drawForce;
      bowHudPrev.arrows = availableArrowsNow;
      bowHudPrev.quiver = hasQuiverNow;
      useArcheryStore.getState().setBowHudState({
        bowHeld: bowEquippedNow,
        bowStage: bowMech.stage,
        bowDrawForce: bowMech.drawForce,
        bowReloadProgress: bowMech.stage === 'nock' ? bowEv.nockProgress : 0,
        bowHasArrowNocked: bowMech.hasArrow,
        bowArrowCount: availableArrowsNow,
        bowHasQuiver: hasQuiverNow,
        bowSweetSpot: bowMech.drawForce >= 0.85,
      });
    }
    fp.isProne = isProne;
    fp.moveSpeedNorm = THREE.MathUtils.clamp(horizSpeed / 10.8, 0, 1.25);
    fp.proneEntryActive = pe.active;
    fp.proneEntryProgress = pe.active
      ? THREE.MathUtils.clamp(pe.elapsed / Math.max(0.01, pe.duration), 0, 1)
      : 0;
    fp.proneEntrySpeedNorm = pe.entrySpeedNorm;
    fp.isWallCover = wc.active;
    fp.wallCoverNx = wc.nx;
    fp.wallCoverNz = wc.nz;
    fp.wallPeekDir = wc.peekDir;
    fp.wallHeight = wc.wallHeight;
    fp.dolphinDiveActive = dd.active;
    fp.dolphinDiveProgress = dd.active
      ? THREE.MathUtils.clamp(dd.elapsed / Math.max(0.01, dd.duration), 0, 1)
      : 0;
    fp.proneGetupActive = pg.active;
    fp.proneGetupProgress = pg.active
      ? THREE.MathUtils.clamp(pg.elapsed / Math.max(0.01, pg.duration), 0, 1)
      : 0;
    fp.proneGetupToCrouch = pg.toCrouch;
    fp.wallKnockProgress =
      wallKnockTimerRef.current > 0 ? 1 - wallKnockTimerRef.current / 0.55 : 0;
    fp.decoyThrowProgress =
      decoyThrowTimerRef.current > 0 ? 1 - decoyThrowTimerRef.current / 0.42 : 0;
    fp.cqcActionActive = cqcActionTimerRef.current > 0;
    fp.cqcActionProgress =
      cqcActionTimerRef.current > 0 ? 1 - cqcActionTimerRef.current / 0.44 : 0;

    // Step StealthSystem, evaluate player concealment, and push throttled HUD telemetry
    const stealthSys = StealthSystem.getInstance();
    stealthSys.stepFrame(delta, getBlock);
    const hasHeavyArmor = Boolean(
      s.equippedArmor?.chestplate || s.equippedArmor?.leggings || s.equippedArmor?.helmet
    );
    stealthSys.updatePlayerStealthState({
      px: pos.current.x,
      py: pos.current.y,
      pz: pos.current.z,
      playerYaw: yaw.current,
      horizSpeed,
      isCrouching,
      isProne,
      isSprinting,
      isSprintFast: sprintTierNow === 'fast',
      isDiveActive: dd.active,
      selectedBlock: s.selectedBlock,
      hasHeavyArmor,
      getBlockFn: getBlock,
    });
    const npcMgr = NPCManager.getInstance();
    const reflexOnNow = stealthSys.getRuntime().reflexTimeLeft > 0;
    const cqcFound = modalOpen || activeMount || activeSeat
      ? null
      : npcMgr.findBestCqcCandidate(
          pos.current.x,
          pos.current.y,
          pos.current.z,
          yaw.current,
          isCrouching || isProne || wc.active,
          reflexOnNow
        );
    const cqcPromptHud: CqcPromptInfo | null =
      cqcFound && (!isProne || cqcFound.action === 'holdup')
        ? {
            npcId: cqcFound.npc.id,
            npcName: cqcFound.npc.name,
            action: cqcFound.action,
            distance: cqcFound.distance,
          }
        : null;

    _suspicionArcsScratch.length = 0;
    _markedScratch.length = 0;
    let alertPhaseNow: StealthAlertPhase = 'calm';
    const camForwardX = -Math.sin(yaw.current);
    const camForwardZ = -Math.cos(yaw.current);
    const camRightX = Math.cos(yaw.current);
    const camRightZ = -Math.sin(yaw.current);

    npcMgr.npcs.forEach((npc) => {
      if (npc.isDead) return;
      if (npc.alertState === 'combat') {
        alertPhaseNow = 'alert';
      } else if (
        alertPhaseNow === 'calm' &&
        (npc.alertState === 'investigating' || npc.alertState === 'suspicious')
      ) {
        alertPhaseNow = 'suspicious';
      }
      const dxN = npc.x - pos.current.x;
      const dzN = npc.z - pos.current.z;
      const distN = Math.hypot(dxN, dzN);

      if (
        (npc.alertState === 'suspicious' ||
          npc.alertState === 'investigating' ||
          npc.alertState === 'combat') &&
        distN < 34
      ) {
        const invN = 1 / Math.max(0.01, distN);
        const nxDir = dxN * invN;
        const nzDir = dzN * invN;
        const fwdDot = camForwardX * nxDir + camForwardZ * nzDir;
        const rightDot = camRightX * nxDir + camRightZ * nzDir;
        const relAngleRad = Math.atan2(rightDot, fwdDot);
        _suspicionArcsScratch.push({
          npcId: npc.id,
          relAngleRad,
          suspicion: npc.alertState === 'combat' ? 1 : npc.suspicion,
          state: npc.alertState,
          distance: distN,
        });
      }

      if (npc.isMarked && distN < 95) {
        _projVec.set(npc.x, npc.y + 2.15, npc.z);
        _projVec.project(camera);
        const inFront = _projVec.z < 1;
        const sx = THREE.MathUtils.clamp((inFront ? _projVec.x : -_projVec.x) * 0.5 + 0.5, 0.04, 0.96);
        const sy = THREE.MathUtils.clamp((inFront ? -_projVec.y : _projVec.y) * 0.5 + 0.5, 0.06, 0.92);
        _markedScratch.push({
          id: npc.id,
          name: npc.name,
          screenX: sx,
          screenY: sy,
          inFront,
          distance: distN,
          alertState: npc.alertState,
          suspicion: npc.suspicion,
          isMarked: true,
          hpRatio: npc.health / Math.max(1, npc.maxHealth),
        });
      }
    });

    stealthSys.pushHudTelemetry(
      _suspicionArcsScratch.slice(),
      _markedScratch.slice(),
      cqcPromptHud,
      alertPhaseNow,
      dd.active
    );
    fp.sampleGroundY = (wx: number, wz: number, curY: number): number => {
      const bx = Math.floor(wx);
      const bz = Math.floor(wz);
      const startY = Math.floor(curY + 1.15);
      const minY = Math.max(MIN_WORLD_Y, startY - 14);
      for (let by = startY; by >= minY; by--) {
        if (isSolid(bx, by, bz)) {
          const blk = getBlock(bx, by, bz);
          const bnd = getBlockLocalBounds(blk);
          return by + (bnd ? bnd.maxY : 1);
        }
      }
      return curY;
    };

    // Unified Character Orientation & Synchronous Skeletal Step (Identical body animations in 1st & 3rd person)
    const isSwordStrikeHold = !toolUsageLocked && nowPerfForCombat - lastSwordSwingTimeRef.current < 620;
    const isBowAimingNow =
      bowEquippedNow &&
      (bowMech.stage === 'draw' || bowMech.stage === 'hold' || bowMech.stage === 'release');
    const isAttackingOrMining =
      (!toolUsageLocked &&
        !isBlockingActionLock &&
        (Boolean(s.actionBreak) ||
          Boolean(s.actionPlace) ||
          Boolean(s.actionAttackAnimal))) ||
      miningKeyRef.current !== '' ||
      isSwordStrikeHold ||
      isBowAimingNow ||
      ct.active ||
      kick.active;

    const ts = turnStateRef.current;
    let camYawDelta = yaw.current - ts.lastCamYaw;
    while (camYawDelta > Math.PI) camYawDelta -= Math.PI * 2;
    while (camYawDelta < -Math.PI) camYawDelta += Math.PI * 2;
    ts.lastCamYaw = yaw.current;
    const camAngularSpeed = Math.abs(camYawDelta) / Math.max(0.001, delta);
    if (camAngularSpeed > 0.22) {
      ts.camStillTimer = 0;
    } else {
      ts.camStillTimer = Math.min(2.0, ts.camStillTimer + delta);
    }

    const desiredCamCharYaw = yaw.current + Math.PI;
    const isStationaryTurnEligible =
      !pfState.active &&
      !prState.active &&
      !activeMount &&
      !activeSeat &&
      !ct.active &&
      !dg.active &&
      !kick.active &&
      !wd.active &&
      !isSwimmableWater &&
      !moving &&
      !isAttackingOrMining &&
      !isShieldBlockingNow &&
      !isBowAimingNow &&
      onGround;

    const isBowAimTurnEligible =
      !pfState.active &&
      !prState.active &&
      !activeMount &&
      !activeSeat &&
      !ct.active &&
      !dg.active &&
      !kick.active &&
      !wd.active &&
      !isSwimmableWater &&
      !moving &&
      !isShieldBlockingNow &&
      !isSwordStrikeHold &&
      miningKeyRef.current === '' &&
      isBowAimingNow &&
      onGround;

    let bodyTurnVel = 0;

    const isDiagWalkInput =
      moving &&
      !pfState.active &&
      !prState.active &&
      !activeMount &&
      !activeSeat &&
      !ct.active &&
      !dg.active &&
      !kick.active &&
      !wd.active &&
      !s.isFlying &&
      !isSwimmableWater &&
      !isAttackingOrMining &&
      !isShieldBlockingNow &&
      !isBowAimingNow &&
      Math.abs(rawMoveX) > 0.15 &&
      Math.abs(rawMoveZ) > 0.15;
    const targetDiagWalkOffset = isDiagWalkInput
      ? rawMoveZ < 0
        ? -Math.atan2(rawMoveX, -rawMoveZ)
        : Math.atan2(rawMoveX, rawMoveZ)
      : 0;
    diagWalkYawOffsetRef.current = THREE.MathUtils.damp(
      diagWalkYawOffsetRef.current,
      targetDiagWalkOffset,
      isDiagWalkInput ? 16.0 : 14.0,
      delta
    );

    if (pfState.active) {
      ts.bodyTurning = false;
      ts.turnLeadTimer = 0;
      targetCharYawRef.current = pfState.charYaw;
    } else if (prState.active) {
      ts.bodyTurning = false;
      ts.turnLeadTimer = 0;
      targetCharYawRef.current = prState.deathYaw;
    } else if (activeMount) {
      ts.bodyTurning = false;
      ts.turnLeadTimer = 0;
      targetCharYawRef.current = activeMount.yaw;
    } else if (activeSeat) {
      ts.bodyTurning = false;
      ts.turnLeadTimer = 0;
      targetCharYawRef.current = activeSeat.yaw ?? desiredCamCharYaw;
    } else if (ct.active || dg.active || kick.active) {
      ts.bodyTurning = false;
      ts.turnLeadTimer = 0;
      targetCharYawRef.current = desiredCamCharYaw;
    } else if (dd.active) {
      ts.bodyTurning = false;
      ts.turnLeadTimer = 0;
      targetCharYawRef.current = Math.atan2(dd.dirX, dd.dirZ);
    } else if (
      wc.active &&
      !isAttackingOrMining &&
      !isShieldBlockingNow &&
      !isSwimmableWater
    ) {
      ts.bodyTurning = false;
      ts.turnLeadTimer = 0;
      targetCharYawRef.current = Math.atan2(wc.nx, wc.nz);
    } else if (wd.active) {
      ts.bodyTurning = false;
      ts.turnLeadTimer = 0;
      targetCharYawRef.current = Math.atan2(wd.dirX, wd.dirZ);
    } else if (isBowAimTurnEligible) {
      let relYaw = desiredCamCharYaw - charYawSmoothRef.current;
      while (relYaw > Math.PI) relYaw -= Math.PI * 2;
      while (relYaw < -Math.PI) relYaw += Math.PI * 2;
      const absRelYaw = Math.abs(relYaw);
      ts.turnLeadTimer = 0;

      if (!ts.bodyTurning && absRelYaw >= 0.11) {
        ts.bodyTurning = true;
      } else if (ts.bodyTurning && absRelYaw < 0.022 && camAngularSpeed < 0.16) {
        ts.bodyTurning = false;
      }

      targetCharYawRef.current = ts.bodyTurning ? desiredCamCharYaw : charYawSmoothRef.current;
    } else if (isStationaryTurnEligible) {
      let relYaw = desiredCamCharYaw - charYawSmoothRef.current;
      while (relYaw > Math.PI) relYaw -= Math.PI * 2;
      while (relYaw < -Math.PI) relYaw += Math.PI * 2;
      const absRelYaw = Math.abs(relYaw);

      const immediateTurnThreshold = s.cameraMode === '1st' ? 0.44 : 0.68;
      const settleTurnThreshold = s.cameraMode === '1st' ? 0.16 : 0.20;
      const settleDelaySec = s.cameraMode === '1st' ? 0.14 : 0.20;

      if (absRelYaw >= settleTurnThreshold) {
        ts.turnLeadTimer = Math.min(1.0, ts.turnLeadTimer + delta);
      } else {
        ts.turnLeadTimer = 0;
      }

      const headHasLed =
        Math.abs(headGazeYawRef.current) >= (s.cameraMode === '1st' ? 0.18 : 0.28) ||
        ts.turnLeadTimer >= 0.085;

      if (
        !ts.bodyTurning &&
        headHasLed &&
        (absRelYaw >= immediateTurnThreshold ||
          (absRelYaw >= settleTurnThreshold && ts.camStillTimer >= settleDelaySec))
      ) {
        ts.bodyTurning = true;
      } else if (ts.bodyTurning && absRelYaw < 0.018 && camAngularSpeed < 0.18) {
        ts.bodyTurning = false;
      }

      targetCharYawRef.current = ts.bodyTurning ? desiredCamCharYaw : charYawSmoothRef.current;
    } else if (
      isAttackingOrMining ||
      isShieldBlockingNow ||
      s.cameraMode === '1st' ||
      s.cameraMode === '2nd' ||
      s.cameraMode === '3rd'
    ) {
      ts.bodyTurning = false;
      ts.turnLeadTimer = 0;
      targetCharYawRef.current = desiredCamCharYaw + diagWalkYawOffsetRef.current;
    } else if (moving && (Math.abs(vel.current.x) > 0.05 || Math.abs(vel.current.z) > 0.05)) {
      ts.bodyTurning = false;
      ts.turnLeadTimer = 0;
      targetCharYawRef.current = Math.atan2(vel.current.x, vel.current.z);
    }

    if (prState.active) {
      charYawSmoothRef.current = prState.deathYaw;
    } else if (isBowAimTurnEligible) {
      if (ts.bodyTurning) {
        let diffYaw = targetCharYawRef.current - charYawSmoothRef.current;
        while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
        while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
        const absDiff = Math.abs(diffYaw);
        if (absDiff > 0.0015) {
          const maxTurnSpeed =
            s.cameraMode === '1st'
              ? absDiff > 1.2 ? 7.6 : 5.4
              : absDiff > 1.2 ? 6.4 : 4.6;
          const propSpeed = absDiff * 5.8;
          const minRate = Math.min(absDiff / Math.max(0.001, delta), 2.2);
          const stepRate = THREE.MathUtils.clamp(propSpeed, minRate, maxTurnSpeed);
          const yawStep = Math.sign(diffYaw) * Math.min(absDiff, stepRate * delta);
          charYawSmoothRef.current += yawStep;
          bodyTurnVel = yawStep / Math.max(0.001, delta);
        }
      }
    } else if (isStationaryTurnEligible) {
      if (ts.bodyTurning) {
        let diffYaw = targetCharYawRef.current - charYawSmoothRef.current;
        while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
        while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
        const absDiff = Math.abs(diffYaw);
        if (absDiff > 0.0015) {
          const maxTurnSpeed =
            s.cameraMode === '1st'
              ? absDiff > 1.4 ? 8.8 : 6.4
              : absDiff > 1.65 ? 7.4 : absDiff > 0.85 ? 5.6 : 4.4;
          const propSpeed = absDiff * 6.2;
          const minRate = Math.min(absDiff / Math.max(0.001, delta), 2.1);
          const stepRate = THREE.MathUtils.clamp(propSpeed, minRate, maxTurnSpeed);
          const yawStep = Math.sign(diffYaw) * Math.min(absDiff, stepRate * delta);
          charYawSmoothRef.current += yawStep;
          bodyTurnVel = yawStep / Math.max(0.001, delta);
        }
      }
    } else if (
      s.cameraMode === '1st' &&
      !activeMount &&
      !activeSeat &&
      !pfState.active &&
      !wc.active &&
      coverYawTransTimerRef.current <= 0
    ) {
      charYawSmoothRef.current = targetCharYawRef.current;
    } else {
      let diffYaw = targetCharYawRef.current - charYawSmoothRef.current;
      while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
      while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
      const turnSpeed =
        pfState.active || ct.active || dg.active || kick.active
          ? 28.0
          : isAttackingOrMining
          ? 24.0
          : wc.active || coverYawTransTimerRef.current > 0
          ? 11.5
          : wd.active
          ? 18.0
          : isSwimmableWater
          ? 14.0
          : 22.0;
      charYawSmoothRef.current += diffYaw * (1 - Math.exp(-turnSpeed * delta));
    }

    let targetGaze = 0;
    const isDiagBodyAligned = moving && Math.abs(diagWalkYawOffsetRef.current) > 0.005;
    if (
      (isStationaryTurnEligible || isBowAimTurnEligible || isDiagBodyAligned) &&
      !finisherLocked &&
      !activeMount &&
      !activeSeat &&
      !ct.active &&
      !dg.active &&
      !kick.active &&
      !wd.active
    ) {
      let relHeadYaw = desiredCamCharYaw - charYawSmoothRef.current;
      while (relHeadYaw > Math.PI) relHeadYaw -= Math.PI * 2;
      while (relHeadYaw < -Math.PI) relHeadYaw += Math.PI * 2;
      const maxNeckYaw = isBowAimTurnEligible
        ? 1.38
        : isStationaryTurnEligible && s.cameraMode === '1st'
        ? 0.52
        : 1.08;
      targetGaze = THREE.MathUtils.clamp(relHeadYaw, -maxNeckYaw, maxNeckYaw);
    }
    headGazeYawRef.current = THREE.MathUtils.damp(
      headGazeYawRef.current,
      targetGaze,
      isBowAimTurnEligible
        ? 30.0
        : isDiagBodyAligned
        ? 30.0
        : isStationaryTurnEligible
        ? s.cameraMode === '1st'
          ? 28.0
          : 18.0
        : 18.0,
      delta
    );
    fp.headYawRelative = finisherLocked ? 0 : headGazeYawRef.current;
    fp.turnAngularVel = isStationaryTurnEligible || isBowAimTurnEligible ? bodyTurnVel : 0;

    if (groupRef.current) {
      groupRef.current.visible = true;
      groupRef.current.position.copy(pos.current);
      groupRef.current.rotation.set(0, charYawSmoothRef.current, 0);
    }
    fp.charYaw = charYawSmoothRef.current;
    // Step Character animations & physics synchronously so eyeSocketRef world transform has zero frame lag
    fp.stepCharacter?.(state, delta);

    // Camera Update (Death Ragdoll Cam vs 1st Person centered strictly at Character Eyes vs 3rd Person Shoulder Surfing)
    _camTarget.copy(pos.current);
    const swimMotionElapsed = state.clock.getElapsedTime();
    const targetForwardFollow =
      wd.active || (isSwimmableWater && (moving || postDiveMermaidFactor > 0.05))
        ? (wd.active ? 0.30 : 0.24) * heightProf.heightScale
        : 0;
    camForwardFollowRef.current = THREE.MathUtils.damp(
      camForwardFollowRef.current,
      targetForwardFollow,
      8.0,
      delta
    );
    const targetCoverCamOffsetX = wc.active && wc.peekDir !== 0 ? -wc.nz * wc.peekDir * 0.42 : 0;
    const targetCoverCamOffsetZ = wc.active && wc.peekDir !== 0 ? wc.nx * wc.peekDir * 0.42 : 0;
    coverCamPeekOffsetXRef.current = THREE.MathUtils.damp(
      coverCamPeekOffsetXRef.current,
      targetCoverCamOffsetX,
      8.5,
      delta
    );
    coverCamPeekOffsetZRef.current = THREE.MathUtils.damp(
      coverCamPeekOffsetZRef.current,
      targetCoverCamOffsetZ,
      8.5,
      delta
    );

    if (prState.active) {
      // External pulled-back camera looking down at the player's ragdolled body
      const camPullBlend = THREE.MathUtils.clamp(prState.deathTimer / 0.45, 0.15, 1.0);
      const backYaw = prState.deathYaw + Math.PI * 0.22;
      const desiredDist = THREE.MathUtils.lerp(0.85, 2.35, camPullBlend);
      const dirX = Math.sin(backYaw);
      const dirZ = Math.cos(backYaw);
      const pivotX = pos.current.x;
      const pivotY = pos.current.y + 0.42;
      const pivotZ = pos.current.z;
      const desiredCamY = pivotY + THREE.MathUtils.lerp(0.65, 1.45, camPullBlend);
      let safeD = desiredDist;
      for (let d = 0.4; d <= desiredDist; d += 0.2) {
        const probeX = pivotX - dirX * d;
        const probeY = THREE.MathUtils.lerp(pivotY + 0.3, desiredCamY, d / desiredDist);
        const probeZ = pivotZ - dirZ * d;
        if (isSolid(Math.floor(probeX), Math.floor(probeY), Math.floor(probeZ))) {
          safeD = Math.max(0.55, d - 0.25);
          break;
        }
      }
      camera.position.set(
        pivotX - dirX * safeD,
        THREE.MathUtils.lerp(pivotY + 0.3, desiredCamY, safeD / desiredDist),
        pivotZ - dirZ * safeD
      );
      camera.lookAt(pivotX, pivotY, pivotZ);
      camera.updateMatrixWorld(true);
    } else if (s.cameraMode === '1st') {
      const bobW = camBobWeightRef.current;
      const wp = camWalkPhaseRef.current;
      const sinWp = Math.sin(wp);
      let bobRoll = sinWp * 0.0018 * bobW;

      if (isSwimmableWater) {
        bobRoll += Math.sin(swimMotionElapsed * 2.2) * (isCompletelySubmerged ? 0.012 : 0.026) * (moving ? 1.0 : 0.1);
      }
      if (activeMount) {
        const hPhase = activeMount.walkPhase;
        const hGallop = activeMount.gallopFactor;
        const mTrans = fp.mountTransitionProgress ?? 1;
        bobRoll +=
          Math.sin(hPhase) * 0.006 * hGallop +
          (mTrans < 1 ? Math.sin(mTrans * Math.PI * 2) * 0.055 : 0);
      }

      if (fp.eyeWorldPos) {
        _camTarget.copy(fp.eyeWorldPos);
        const headCellY = Math.floor(_camTarget.y + 0.08);
        if (isSolid(Math.floor(_camTarget.x), headCellY, Math.floor(_camTarget.z))) {
          _camTarget.y = Math.min(_camTarget.y, headCellY - 0.09);
        }
      } else {
        _camTarget.y += eyeHeightSmoothRef.current + camLandingDipRef.current;
      }

      let dodgeCamRoll = 0;
      let dodgeCamPitch = 0;
      let rollCamPitch = 0;
      let rollCamBank = 0;
      if (dg.active) {
        const du = THREE.MathUtils.clamp(dg.elapsed / Math.max(0.01, dg.duration), 0, 1);
        const dArc = Math.sin(du * Math.PI);
        if (dg.type === 'left') {
          dodgeCamRoll = 0.085 * dArc;
        } else if (dg.type === 'right') {
          dodgeCamRoll = -0.085 * dArc;
        } else if (dg.type === 'back') {
          dodgeCamPitch = 0.065 * dArc;
        } else if (dg.type === 'front') {
          dodgeCamPitch = -0.095 * dArc;
          dodgeCamRoll = -0.045 * dArc;
        } else if (
          dg.type === 'roll_front' ||
          dg.type === 'roll_back' ||
          dg.type === 'roll_left' ||
          dg.type === 'roll_right'
        ) {
          const rSpin = du < 0.16 ? 0 : du >= 0.78 ? 1 : (du - 0.16) / 0.62;
          const rEase = rSpin * rSpin * (3 - 2 * rSpin);
          if (dg.type === 'roll_front') {
            rollCamPitch = -rEase * Math.PI * 2;
            dodgeCamRoll = Math.sin(rSpin * Math.PI) * -0.14;
          } else if (dg.type === 'roll_back') {
            rollCamPitch = rEase * Math.PI * 2;
            dodgeCamRoll = Math.sin(rSpin * Math.PI) * 0.10;
          } else if (dg.type === 'roll_left') {
            rollCamBank = rEase * Math.PI * 2;
            dodgeCamPitch = -Math.sin(rSpin * Math.PI) * 0.14;
          } else {
            rollCamBank = -rEase * Math.PI * 2;
            dodgeCamPitch = -Math.sin(rSpin * Math.PI) * 0.14;
          }
        }
      } else if (ct.active) {
        const cu = THREE.MathUtils.clamp(ct.elapsed / Math.max(0.01, ct.duration), 0, 1);
        const strikePulse = cu >= 0.14 && cu < 0.54 ? Math.sin(((cu - 0.14) / 0.40) * Math.PI) : 0;
        if (ct.dir === 'left') {
          dodgeCamRoll = -0.065 * strikePulse;
          dodgeCamPitch = -0.03 * strikePulse;
        } else if (ct.dir === 'right') {
          dodgeCamRoll = 0.065 * strikePulse;
          dodgeCamPitch = -0.025 * strikePulse;
        } else if (ct.dir === 'back') {
          dodgeCamPitch = -0.055 * strikePulse;
        } else if (ct.dir === 'front') {
          dodgeCamPitch = 0.045 * strikePulse;
          dodgeCamRoll = 0.035 * strikePulse;
        }
      } else if (kick.active) {
        const ku = THREE.MathUtils.clamp(kick.elapsed / Math.max(0.01, kick.duration), 0, 1);
        const kPulse = ku >= 0.14 && ku < 0.54 ? Math.sin(((ku - 0.14) / 0.40) * Math.PI) : 0;
        if (kick.comboIndex === 0) {
          dodgeCamPitch = 0.045 * kPulse;
        } else if (kick.comboIndex === 1) {
          dodgeCamRoll = 0.055 * kPulse;
          dodgeCamPitch = 0.035 * kPulse;
        } else {
          dodgeCamRoll = -0.075 * kPulse;
          dodgeCamPitch = 0.048 * kPulse;
        }
      } else if (dd.active) {
        const du = THREE.MathUtils.clamp(dd.elapsed / Math.max(0.01, dd.duration), 0, 1);
        const launchEnv = du < 0.52 ? Math.sin((du / 0.52) * Math.PI) : 0;
        const impactEnv = du >= 0.48 && du < 0.85 ? Math.sin(((du - 0.48) / 0.37) * Math.PI) : 0;
        dodgeCamPitch = -0.075 * launchEnv + 0.085 * impactEnv;
        dodgeCamRoll = 0.032 * launchEnv - 0.045 * impactEnv;
      } else if (pg.active) {
        const pgu = THREE.MathUtils.clamp(pg.elapsed / Math.max(0.01, pg.duration), 0, 1);
        const armLiftImpulse = pgu < 0.34 ? Math.sin((pgu / 0.34) * Math.PI) : 0;
        const legDriveImpulse = pgu >= 0.34 && pgu < 0.68 ? Math.sin(((pgu - 0.34) / 0.34) * Math.PI) : 0;
        const finalPushImpulse = pgu >= 0.68 ? Math.sin(((pgu - 0.68) / 0.32) * Math.PI) : 0;
        dodgeCamPitch = 0.045 * armLiftImpulse - 0.055 * legDriveImpulse + 0.032 * finalPushImpulse;
        dodgeCamRoll = 0.038 * armLiftImpulse - 0.048 * legDriveImpulse + 0.020 * finalPushImpulse;
      }

      camera.position.copy(_camTarget);
      _rollAimEuler.set(
        THREE.MathUtils.clamp(pitch.current + dodgeCamPitch, -Math.PI / 2 + 0.08, Math.PI / 2 - 0.08),
        yaw.current,
        bobRoll + dodgeCamRoll,
        'YXZ'
      );
      _rollAimQuat.setFromEuler(_rollAimEuler);
      if (Math.abs(rollCamPitch) > 0.0005) {
        _rollSpinQuat.setFromAxisAngle(_rollAxisX, rollCamPitch);
        _rollAimQuat.multiply(_rollSpinQuat);
      }
      if (Math.abs(rollCamBank) > 0.0005) {
        _rollSpinQuat.setFromAxisAngle(_rollAxisZ, rollCamBank);
        _rollAimQuat.multiply(_rollSpinQuat);
      }
      camera.quaternion.copy(_rollAimQuat);
      camera.updateMatrixWorld(true);
    } else if (s.cameraMode === '2nd') {
      // 2nd Person: Front-facing Over-The-Shoulder Surfing ("Shoulder Surfing") looking back toward face & front
      const sideMult = (s.shoulderSide ?? 'right') === 'left' ? -1 : 1;
      const baseSideOffset = (activeMount ? 0.72 : 0.52) * sideMult;
      const baseHeightOffset = activeMount ? 0.38 : isSwimmableWater ? 0.22 : 0.16;
      const baseDist = activeMount ? 4.2 : (s.shoulderDistance ?? 2.5);

      _camTarget.y += eyeHeightSmoothRef.current - 0.05;
      if (camForwardFollowRef.current > 0.002) {
        _camTarget.x += Math.sin(charYawSmoothRef.current) * camForwardFollowRef.current;
        _camTarget.z += Math.cos(charYawSmoothRef.current) * camForwardFollowRef.current;
      }
      if (isSwimmableWater && moving) {
        _camTarget.y += Math.sin(swimMotionElapsed * 4.2) * 0.018;
      }

      _moveEuler.set(pitch.current, yaw.current, 0, 'YXZ');
      _forwardDir.set(0, 0, -1).applyEuler(_moveEuler);
      _rightDir.set(Math.cos(yaw.current), 0, -Math.sin(yaw.current));

      // Over-the-shoulder pivot in world space for 2nd-person shoulder surfing
      _shoulderPivot.copy(_camTarget)
        .addScaledVector(_rightDir, baseSideOffset)
        .addScaledVector(_upDir, baseHeightOffset);
      _shoulderPivot.x += coverCamPeekOffsetXRef.current;
      _shoulderPivot.z += coverCamPeekOffsetZRef.current;

      // Spring-arm collision detection forward along look direction (+_forwardDir)
      let safeDist = baseDist;
      const maxScanDist = baseDist + 0.2;
      for (let d = 0.35; d <= maxScanDist; d += 0.2) {
        const cx = Math.floor(_shoulderPivot.x + _forwardDir.x * d);
        const cy = Math.floor(_shoulderPivot.y + _forwardDir.y * d);
        const cz = Math.floor(_shoulderPivot.z + _forwardDir.z * d);
        if (isSolid(cx, cy, cz)) {
          safeDist = Math.max(0.45, d - 0.25);
          break;
        }
      }

      shoulderDistActualRef.current = THREE.MathUtils.damp(
        shoulderDistActualRef.current,
        safeDist,
        18.0,
        delta
      );
      const actualDist = shoulderDistActualRef.current;

      // Position camera at front shoulder-surfing pivot looking back toward character
      camera.position.copy(_shoulderPivot).addScaledVector(_forwardDir, actualDist);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(-pitch.current, yaw.current + Math.PI, 0);
      camera.updateMatrixWorld(true);
    } else {
      // 3rd Person: True Over-The-Shoulder Surfing ("Shoulder Surfing") with Forward-Locked Character Orientation
      const sideMult = (s.shoulderSide ?? 'right') === 'left' ? -1 : 1;
      const baseSideOffset = (activeMount ? 0.72 : 0.52) * sideMult;
      const baseHeightOffset = activeMount ? 0.38 : isSwimmableWater ? 0.22 : 0.16;
      const baseDist = activeMount ? 4.2 : (s.shoulderDistance ?? 2.5);

      _camTarget.y += eyeHeightSmoothRef.current - 0.05;
      if (camForwardFollowRef.current > 0.002) {
        _camTarget.x += Math.sin(charYawSmoothRef.current) * camForwardFollowRef.current;
        _camTarget.z += Math.cos(charYawSmoothRef.current) * camForwardFollowRef.current;
      }
      if (isSwimmableWater && moving) {
        _camTarget.y += Math.sin(swimMotionElapsed * 4.2) * 0.018;
      }

      _moveEuler.set(pitch.current, yaw.current, 0, 'YXZ');
      _forwardDir.set(0, 0, -1).applyEuler(_moveEuler);
      _rightDir.set(Math.cos(yaw.current), 0, -Math.sin(yaw.current));

      // Shoulder pivot in world space
      _shoulderPivot.copy(_camTarget)
        .addScaledVector(_rightDir, baseSideOffset)
        .addScaledVector(_upDir, baseHeightOffset);
      _shoulderPivot.x += coverCamPeekOffsetXRef.current;
      _shoulderPivot.z += coverCamPeekOffsetZRef.current;

      // Spring-arm collision detection: raycast from character eye/shoulder backwards along look direction
      let safeDist = baseDist;
      const maxScanDist = baseDist + 0.2;
      for (let d = 0.35; d <= maxScanDist; d += 0.2) {
        const cx = Math.floor(_shoulderPivot.x - _forwardDir.x * d);
        const cy = Math.floor(_shoulderPivot.y - _forwardDir.y * d);
        const cz = Math.floor(_shoulderPivot.z - _forwardDir.z * d);
        if (isSolid(cx, cy, cz)) {
          safeDist = Math.max(0.45, d - 0.25);
          break;
        }
      }

      // Silky-smooth exponential spring damping to avoid abrupt camera clipping
      shoulderDistActualRef.current = THREE.MathUtils.damp(
        shoulderDistActualRef.current,
        safeDist,
        18.0,
        delta
      );
      const actualDist = shoulderDistActualRef.current;

      // Position camera at shoulder pivot backing away along look vector
      camera.position.copy(_shoulderPivot).addScaledVector(_forwardDir, -actualDist);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(pitch.current, yaw.current, 0);
      camera.updateMatrixWorld(true);
    }

    // Retire duplicate viewmodel sync hook
    fp.syncHandTransform?.(state, delta, camera);

    // Bow Projectile Release Spawn + Real Ballistic Arrow Simulation + Survival Arrow Pickup
    const arrowMgr = ArrowManager.getInstance();
    if (fp.bowFirePending) {
      fp.bowFirePending = false;
      const fireCharge = fp.bowFireCharge ?? 0.5;
      _moveEuler.set(pitch.current, yaw.current, 0, 'YXZ');
      _rayDir.set(0, 0, -1).applyEuler(_moveEuler).normalize();

      if (s.cameraMode === '1st') {
        const muzzleProbe = raycastBlockHitbox(
          camera.position.x,
          camera.position.y,
          camera.position.z,
          _rayDir.x,
          _rayDir.y,
          _rayDir.z,
          0.55
        );
        const safeForward = muzzleProbe ? Math.max(0.04, muzzleProbe.distance - 0.08) : 0.45;
        _arrowOriginScratch.copy(camera.position).addScaledVector(_rayDir, safeForward);
      } else {
        const handSideSign = (s.shoulderSide ?? 'right') === 'left' ? 1 : -1;
        const sinY = Math.sin(yaw.current);
        const cosY = Math.cos(yaw.current);
        const anchorX = pos.current.x;
        const anchorY = pos.current.y + Math.max(0.72, eyeHeightSmoothRef.current - 0.10);
        const anchorZ = pos.current.z;
        const offsetX = -sinY * 0.40 + cosY * 0.14 * handSideSign;
        const offsetZ = -cosY * 0.40 - sinY * 0.14 * handSideSign;
        const offsetLen = Math.hypot(offsetX, offsetZ) || 1;
        const muzzleWallCheck = raycastBlockHitbox(
          anchorX,
          anchorY,
          anchorZ,
          offsetX / offsetLen,
          0,
          offsetZ / offsetLen,
          offsetLen + 0.12
        );
        const muzzleScale = muzzleWallCheck
          ? Math.max(0.15, (muzzleWallCheck.distance - 0.08) / offsetLen)
          : 1.0;
        _arrowOriginScratch.set(
          anchorX + offsetX * Math.min(1.0, muzzleScale),
          anchorY,
          anchorZ + offsetZ * Math.min(1.0, muzzleScale)
        );
        if (s.cameraMode === '3rd') {
          const aimBlockHit = raycastBlockHitbox(
            camera.position.x,
            camera.position.y,
            camera.position.z,
            _rayDir.x,
            _rayDir.y,
            _rayDir.z,
            54.0
          );
          let convDist = aimBlockHit ? aimBlockHit.distance : 36.0;
          const maxEntityRange = Math.min(convDist, 54.0);
          const npcAim = NPCManager.getInstance().raycastNPC(
            camera.position.x,
            camera.position.y,
            camera.position.z,
            _rayDir.x,
            _rayDir.y,
            _rayDir.z,
            maxEntityRange,
            false,
            false
          );
          if (npcAim && npcAim.distance < convDist) convDist = npcAim.distance;
          const horseAim = HorseManager.getInstance().raycastHorse(
            camera.position.x,
            camera.position.y,
            camera.position.z,
            _rayDir.x,
            _rayDir.y,
            _rayDir.z,
            maxEntityRange
          );
          if (horseAim && horseAim.distance < convDist) convDist = horseAim.distance;
          const cattleAim = CattleHerdManager.getInstance().raycastCattle(
            camera.position.x,
            camera.position.y,
            camera.position.z,
            _rayDir.x,
            _rayDir.y,
            _rayDir.z,
            maxEntityRange
          );
          if (cattleAim && cattleAim.distance < convDist) convDist = cattleAim.distance;
          const poultryAim = PoultryFlockManager.getInstance().raycastPoultry(
            camera.position.x,
            camera.position.y,
            camera.position.z,
            _rayDir.x,
            _rayDir.y,
            _rayDir.z,
            maxEntityRange
          );
          if (poultryAim && poultryAim.distance < convDist) convDist = poultryAim.distance;

          convDist = Math.max(2.2, convDist);
          _arrowTargetScratch.copy(camera.position).addScaledVector(_rayDir, convDist);
          _rayDir.copy(_arrowTargetScratch).sub(_arrowOriginScratch).normalize();
        }
      }

      arrowMgr.spawnArrow({
        x: _arrowOriginScratch.x,
        y: _arrowOriginScratch.y,
        z: _arrowOriginScratch.z,
        dirX: _rayDir.x,
        dirY: _rayDir.y,
        dirZ: _rayDir.z,
        charge: fireCharge,
        shooterId: 'player',
        canPickup: s.gameMode === 'survival',
      });
    }

    arrowMgr.stepFrame(delta, {
      getBlock,
      collectTargets: () => {
        _arrowTargetsScratch.length = 0;
        for (const npc of NPCManager.getInstance().npcs.values()) {
          if (npc.isDead) continue;
          _arrowTargetsScratch.push({
            kind: 'npc',
            id: npc.id,
            x: npc.x,
            y: npc.y,
            z: npc.z,
            radius: 0.42,
            height: npc.alertState === 'unconscious' ? 0.55 : 1.86,
            headMinYRatio: 0.74,
          });
        }
        for (const horse of HorseManager.getInstance().entities.values()) {
          if (horse.state === 'dead') continue;
          _arrowTargetsScratch.push({
            kind: 'horse',
            id: horse.id,
            x: horse.x,
            y: horse.y,
            z: horse.z,
            radius: 0.65,
            height: 1.55,
            headMinYRatio: 0.76,
          });
        }
        for (const cow of CattleHerdManager.getInstance().entities.values()) {
          if (cow.state === 'dead') continue;
          _arrowTargetsScratch.push({
            kind: 'cattle',
            id: cow.id,
            x: cow.x,
            y: cow.y,
            z: cow.z,
            radius: 0.62,
            height: 1.35,
            headMinYRatio: 0.76,
          });
        }
        for (const bird of PoultryFlockManager.getInstance().entities.values()) {
          if (bird.state === 'dead') continue;
          _arrowTargetsScratch.push({
            kind: 'poultry',
            id: bird.id,
            x: bird.x,
            y: bird.y,
            z: bird.z,
            radius: 0.30,
            height: 0.55,
            headMinYRatio: 0.72,
          });
        }
        for (const wildBird of BirdFlockManager.getInstance().entities.values()) {
          if (wildBird.state === 'dead') continue;
          _arrowTargetsScratch.push({
            kind: 'bird',
            id: wildBird.id,
            x: wildBird.x,
            y: wildBird.y,
            z: wildBird.z,
            radius: 0.25,
            height: 0.35,
            headMinYRatio: 0.70,
          });
        }
        return _arrowTargetsScratch;
      },
      onHitBlock: (info) => {
        SoundEngine.playArrowImpactBlockSound(info.blockId, info.impactSpeed);
        if (info.impactSpeed >= 18) {
          emitBlockBreakFragments(info.blockX, info.blockY, info.blockZ, info.blockId, FULL_BLOCK_BOUNDS);
        }
      },
      onHitEntity: (info) => {
        if (info.target.kind === 'npc') {
          const outcome = NPCManager.getInstance().receivePlayerAttack({
            targetId: info.target.id,
            damage: info.damage,
            attackerPos: { x: info.arrow.x, y: info.arrow.y, z: info.arrow.z },
            weaponType: 'arrow',
            isCounterAttack: false,
            isSwordAttack: false,
            hitX: info.hitX,
            hitY: info.hitY,
            hitZ: info.hitZ,
          });
          if (outcome === 'blocked_shield') {
            SoundEngine.playArrowImpactBlockSound(1, info.impactSpeed, 0.72);
            return false;
          }
          if (outcome === 'hit' || outcome === 'finisher') {
            useArcheryStore.getState().recordBowHit(info.isHeadshot);
            s.recordAnimalHit();
            SoundEngine.playArrowImpactFleshSound(info.isHeadshot);
            emitBloodDroplets(
              info.hitX,
              info.hitY,
              info.hitZ,
              info.arrow.vx * 0.06,
              0.28,
              info.arrow.vz * 0.06,
              info.isHeadshot ? 12 : 7
            );
            forceWailaUpdate.current = true;
          }
          return true;
        }

        if (info.target.kind === 'horse') {
          HorseManager.getInstance().attackHorse(info.target.id, info.damage, pos.current.x, pos.current.y, pos.current.z);
        } else if (info.target.kind === 'cattle') {
          CattleHerdManager.getInstance().attackCattle(info.target.id, info.damage, pos.current.x, pos.current.y, pos.current.z);
        } else if (info.target.kind === 'poultry') {
          PoultryFlockManager.getInstance().attackPoultry(info.target.id, info.damage, pos.current.x, pos.current.y, pos.current.z);
        } else if (info.target.kind === 'bird') {
          BirdFlockManager.getInstance().attackBird(info.target.id, info.damage, pos.current.x, pos.current.y, pos.current.z);
        }
        useArcheryStore.getState().recordBowHit(info.isHeadshot);
        s.recordAnimalHit();
        SoundEngine.playArrowImpactFleshSound(info.isHeadshot);
        emitBloodDroplets(
          info.hitX,
          info.hitY,
          info.hitZ,
          info.arrow.vx * 0.06,
          0.26,
          info.arrow.vz * 0.06,
          6
        );
        forceWailaUpdate.current = true;
        return true;
      },
    });

    if (s.gameMode === 'survival' && !s.isPlayerDead) {
      const pickedArrow = arrowMgr.collectNearbyPickup(pos.current.x, pos.current.y, pos.current.z);
      if (pickedArrow) {
        s.addItemStackToInventory(ARROW_ITEM_ID, 1);
        SoundEngine.playUiClickSound(1.22);
      }
    }

    // Update camera underwater state (for water vision effect) using exact water surface height (0.92)
    const camX = Math.floor(camera.position.x);
    const camY = Math.floor(camera.position.y);
    const camZ = Math.floor(camera.position.z);
    const camWaterTop = getWaterSurfaceY(camX, camY, camZ);
    const camUnderwater = camera.position.y < camWaterTop;
    if (s.isUnderwater !== camUnderwater) {
      s.setIsUnderwater(camUnderwater);
    }

    // Update contact drop shadow beneath player
    if (shadowDiscRef.current) {
      const px = Math.floor(pos.current.x);
      const py = Math.floor(pos.current.y);
      const pz = Math.floor(pos.current.z);
      let groundY = -999;
      for (let y = py; y >= py - 6; y--) {
        if (isSolid(px, y, pz)) {
          groundY = y + 1;
          break;
        }
      }
      if (groundY > -900) {
        const dist = pos.current.y - groundY;
        if (dist >= 0 && dist < 4.5) {
          shadowDiscRef.current.position.set(pos.current.x, groundY + 0.02, pos.current.z);
          const scale = THREE.MathUtils.lerp(0.85, 1.4, dist / 4.5);
          shadowDiscRef.current.scale.set(scale, scale, 1);
          (shadowDiscRef.current.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.42 * (1.0 - dist / 4.5));
          shadowDiscRef.current.visible = true;
        } else {
          shadowDiscRef.current.visible = false;
        }
      } else {
        shadowDiscRef.current.visible = false;
      }
    }

    // Synchronized, zero-overhead dynamic lighting for any held light-emitting block or item
    const heldEmission = getBlockLightEmission(s.selectedBlock);
    if (heldTorchMainRef.current && heldEmission) {
      const sinY = Math.sin(yaw.current);
      const cosY = Math.cos(yaw.current);
      const baseLightY = pos.current.y + (isCrouching ? 1.25 : 1.62);
      // Offset slightly forward and right along look direction unless blocked by a solid voxel
      let lx = pos.current.x - sinY * 0.32 + cosY * 0.22;
      let lz = pos.current.z - cosY * 0.32 - sinY * 0.22;
      if (isSolid(Math.floor(lx), Math.floor(baseLightY), Math.floor(lz))) {
        lx = pos.current.x;
        lz = pos.current.z;
      }
      const elapsed = state.clock.getElapsedTime();
      const flicker = heldEmission.flicker
        ? Math.sin(elapsed * 9.2) * (heldEmission.isFire ? 0.65 : 0.35) + Math.cos(elapsed * 15.7) * (heldEmission.isFire ? 0.35 : 0.2)
        : 0;

      heldTorchMainRef.current.position.set(lx, baseLightY, lz);
      heldTorchMainRef.current.distance = Math.max(heldEmission.distance, 42);
      heldTorchMainRef.current.decay = heldEmission.decay;
      heldTorchMainRef.current.color.setHex(heldEmission.colorHex);
      heldTorchMainRef.current.intensity = heldEmission.intensity + flicker;
    }

    } finally {
      const pcTotalMs = performance.now() - pcT0;
      const collMs = Math.min(pcTotalMs, frameCollisionAccMs);
      const entMs = Math.min(Math.max(0, pcTotalMs - collMs), frameEntityLogicAccMs);
      const physicsMs = Math.max(0, pcTotalMs - collMs - entMs);
      PerformanceProfiler.accumulateStage('collisionMs', collMs);
      if (entMs > 0) {
        PerformanceProfiler.accumulateStage('entityLogicMs', entMs);
      }
      PerformanceProfiler.accumulateStage('playerPhysicsMs', physicsMs);
    }
  });

  return (
    <>
      <PlayerCharacterMount characterGroupRef={groupRef} telemetryRef={fpTelemetryRef} />
      <FirstPersonHand telemetryRef={fpTelemetryRef} />

      {/* Contact Drop Shadow disc for instant grounding */}
      <mesh ref={shadowDiscRef} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <planeGeometry args={[1.0, 1.0]} />
        <meshBasicMaterial map={contactShadowTexture} transparent depthWrite={false} opacity={0.4} />
      </mesh>

      {/* Lightweight WAILA 3D Voxel Target Wireframe Box */}
      <lineSegments ref={targetBoxRef} geometry={targetOutlineGeometry} visible={false} renderOrder={3}>
        <lineBasicMaterial color="#000000" transparent opacity={0.45} depthWrite={false} />
      </lineSegments>

      {/* Mount held light source when player holds any light-emitting block */}
      <HeldTorchLight lightRef={heldTorchMainRef} />
    </>
  );
}
