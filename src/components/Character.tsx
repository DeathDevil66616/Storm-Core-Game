import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BlockType, getBlockPrimaryColor } from '../world/BlockRegistry';
import { isToolItem, getToolDef } from '../world/ToolRegistry';
import { getArmorDef, EquippedArmorState, isShieldItem } from '../world/ArmorRegistry';
import {
  getActiveAtlasTexture,
  getOrCreateMultiBoxBlockGeometry,
} from '../world/TextureAtlas';
import { PlayerAnimationBridge } from '../world/animation/PlayerAnimationBridge';
import type { FirstPersonTelemetry, DodgeAnimType, CounterAttackDir, CounterAttackHandMode } from './FirstPersonHand';
import {
  computeBlendedDampingRates,
  computeContinuousHeadHorizonWeight,
  computeContinuousIkGateWeights,
  rampDown01,
  smootherstep01,
  smoothRange01,
} from '../world/animation/AnimationSmoothing';
import { SHADOW_QUALITY_PRESETS } from '../world/shaders/types';
import { usePlayerStore } from '../store/playerStore';
import { useInventoryStore } from '../store/inventoryStore';
import { useSettingsStore } from '../store/settingsStore';
import { PerformanceProfiler } from '../utils/PerformanceProfiler';
import {
  ActiveExpressionState,
  BOTTOM_CATALOG,
  CharacterAppearanceConfig,
  COAT_CATALOG,
  DEFAULT_CHARACTER_APPEARANCE,
  DRESS_CATALOG,
  FacialExpressionId,
  getAgeGroupProfile,
  getBodyBuildProfile,
  getBodyHeightProfile,
  SHIRT_CATALOG,
  SHOE_CATALOG,
} from '../character/CharacterCustomizationTypes';
import {
  getCharacterFabricTexture,
  getCharacterHairTexture,
  getCharacterSkinTextures,
} from '../character/CharacterProceduralTextures';
import { getSharedCharacterRigGeometries } from '../character/RigGeometryCache';
import {
  FREESTYLE_ARM_KEYS,
  _swimBaseEuler,
  _swimBaseQuatL,
  _swimBaseQuatR,
  _swimFreeQuatL,
  _swimFreeQuatR,
  _ikScabbardEuler,
  _ikScabbardQuat,
  _ikScabbardPos,
  _ikHiltLocal,
  _ikHiltTarget,
  _ikScabbardHoldTarget,
  _ikShoulderL,
  _eyeWorldPosScratch,
  _ikShoulderR,
  _ikPoleL,
  _ikPoleR,
  _ikEulerOut,
  _pkAxisX,
  _pkArmQuatR,
  _pkForearmQuatR,
  _pkToolQuat,
  _pkHolsterQuat,
  _pkTiltQuat,
  _pkLocalToolQuat,
  _pkEuler,
  _pkElbowPos,
  _pkHandPos,
  _pkLeftGripTarget,
  _pkHolsterPos,
  _pkGripOffset,
  _axPoleR,
  _shPoleL,
  _axChestQuat,
  _axHolsterPos,
  _axHolsterQuat,
  _axFlipQuat,
  _axArmQuat,
  _axForearmQuat,
  _axToolQuat,
  _axLocalToolQuat,
  _axGripOffset,
  _axElbowPos,
  _axHandPos,
  _axSecondGripTarget,
  _axEuler,
  _axAxisY,
  _axAxisZ,
  _legBodyQuat,
  _legInvBodyQuat,
  _legHipOffL,
  _legHipOffR,
  _legToFoot,
  _legEuler,
  _flBodyEuler,
  _flBodyQuat,
  _flInvBodyQuat,
  _flLegEuler,
  _flLegQuat,
  _flCalfQuat,
  _flKneeQuat,
  _flHipLocal,
  _flAnkleLocal,
  _flTmpVec,
  _flToTarget,
  _headBodyEuler,
  _headBodyQuat,
  _headBodyInvQuat,
  _headLocalEuler,
  _headLocalQuat,
  _headWorldQuat,
  _headWorldEuler,
  _bowPoleL,
  _bowAimPoleL,
  _bowAimPoleR,
  _bowClipPoleR,
  _bowMidCarryPoleR,
  _bowHandoffPoleR,
  _bowSideUpPoleR,
  _bowQuiverPoleR,
  _bowNockArcPoleR,
  _bowScratchPoleR,
  _ikQuatOutL,
  _ikQuatOutR,
  _armBaseQuatL,
  _armBaseQuatR,
  _bowArmTargetQuatL,
  _bowArmTargetQuatR,
  _bowArmSyncEuler,
  _bowChestQuat,
  _bowEuler,
  _bowAimDir,
  _bowArrowAimDir,
  _bowArrowCurDir,
  _bowHandTargetL,
  _bowHandTargetR,
  _bowWp0,
  _bowWp1,
  _bowWp2,
  _bowWp3,
  _bowQuiverMouth,
  _bowQuiverApex,
  _bowQuiverMountPos,
  _bowQuiverMountQuat,
  _bowQuiverLocalQuat,
  _bowMountedLocalQuat,
  _bowQuiverLocalDir,
  _bowUpperTipLocal,
  _bowLowerTipLocal,
  _bowPullVertexLocal,
  _bowMidPosLocal,
  _bowSegDir,
  _bowUpAxis,
  _bowWorldUp,
  _bowStrQuat,
  _bowHandArmQuat,
  _bowHandForeQuat,
  _bowTargetBodyQuat,
  _bowTargetReadyQuat,
  _bowUnclipQ1,
  _bowUnclipQ2,
  _bowTangent,
  _bowTangentQuat,
  _bowLocalQuatOut,
  _bowArrowTargetQuat,
  _bowArrowLocalQuatOut,
  _bowArrowAimQuat,
  _bowArrowFlipUpQuat,
  _bowArrowFlipMidQuat,
  _bowArrowQuiverQuat,
  _bowArrowTmpQuat,
  _bowTmpQuat,
  _bowForeAxisX,
  _bowShoulderOffsetTmp,
  _bowReleaseAnchorOffset,
  solveBowBodyQuaternion,
  solveForearmLocalQuatFromArmQuat,
  ease5,
  sampleCatmullRomVec3,
  slerpChain4Quat,
  buildArrowFlipQuats,
  unwrapAngleNear,
  pickNearestArmEuler,
  solveTwoBoneArmIK,
  solveFreestyleArmIK,
} from '../character/CharacterMathAndIK';
import {
  getPixelArtBodiceMaterials,
  getPixelArtBustTexture,
  getPixelArtShoeTexture,
  getPixelArtSkirtTexture,
  resolveFeminineOutfitSpec,
} from '../character/CharacterPixelArtClothes';
import {
  getMedievalBottomTexture,
  getMedievalCoatTexture,
  getMedievalShoeTexture,
  getMedievalSleeveTexture,
  getMedievalTorsoMaterials,
} from '../character/MedievalCartoonClothes';
import { CharacterFaceRenderer } from '../character/CharacterFaceRenderer';
import { getCharacterFaceCanvasTexture } from '../character/CharacterProceduralFace';
import { CharacterHairRenderer } from '../character/CharacterHairRenderer';
import { HairPhysicsSolver } from '../character/HairPhysicsSystem';
import { BeardVoxelBlock, HairPhysicsUniformsContext } from '../character/VoxelHairCommons';
import { BodyToolHolsters, SheathedToolMesh } from './BodyToolHolsters';
import {
  ARROW_ITEM_ID,
  QUIVER_ITEM_ID,
  getQuiverArrowCount,
  getQuiverDrawSpeedMult,
  hasQuiverEquipped,
  isArcheryItem,
  isArrowItem,
  isBowItem,
  isQuiverItem,
} from '../world/ArcheryRegistry';
import { ArrowMesh, BowMesh, QuiverBackMesh } from './ArcheryMeshes';
import {
  type BowStage,
  BOW_BASE_NOCK_DURATION_S,
  BOW_RELEASE_DURATION_S,
  solveTwoBoneArmIKQuat,
  shouldShowStowedBowOnBack,
} from '../world/BowMechanics';
import { useInputStore } from '../store/inputStore';
import { SoundEngine } from '../audio/SoundEngine';
import {
  createMenuAmbientIdleSample,
  sampleMenuAmbientIdle,
} from '../character/MenuAmbientIdleSystem';
import {
  type IdleFidgetHolsterState,
  createIdleFidgetRuntime,
  createIdleFidgetSample,
  stepIdleFidget,
} from '../character/IdleFidgetSystem';
import {
  CharacterBloodController,
  patchCharacterBloodMaterials,
} from '../character/CharacterBloodSystem';
import {
  RagdollPoseSnapshot,
  createRagdollState,
  initRagdollFromPose,
  resetRagdollState,
  stepRagdollPhysics,
} from '../character/RagdollPhysics';

const REMOVED_HEAD_ACCESSORY_IDS = new Set([
  'retro80s_shutter_shades',
  'modern_aviator_sunglasses',
  'medieval_monocle_gold',
  'retro90s_round_grunge_glasses',
  'modern_cyber_visor_glasses',
]);



const EMPTY_NPC_TOOLS = { sword: 0, pickaxe: 0, shovel: 0, axe: 0, bow: 0 };
const EMPTY_NPC_ARMOR: Partial<EquippedArmorState> = {};

export interface CharacterProps {
  isMoving: boolean;
  isCrouching: boolean;
  isNpc?: boolean;
  selectedBlock?: number;
  equippedTools?: {
    sword?: number;
    pickaxe?: number;
    shovel?: number;
    axe?: number;
    bow?: number;
  };
  equippedHolsters?: {
    sword?: number;
    pickaxe?: number;
    shovel?: number;
    axe?: number;
  };
  equippedArmor?: Partial<EquippedArmorState>;
  swordUnsheatheTrigger?: number;
  telemetryRef?: React.MutableRefObject<FirstPersonTelemetry>;
  appearanceOverride?: CharacterAppearanceConfig;
  expressionOverride?: FacialExpressionId;
  eyeGazeOverride?: { mode: 'auto' | 'manual'; x: number; y: number };
  previewPose?: 'idle' | 'walk' | 'run' | 'jump_standing' | 'jump_walk' | 'jump_run' | 'mount' | 'petting';
  menuAmbientIdle?: boolean;
}

export const Character = React.memo(
  React.forwardRef<THREE.Group, CharacterProps>((props, ref) => {
    const storeAppearance = usePlayerStore((s) =>
      props.isNpc || props.appearanceOverride ? null : s.characterAppearance
    );
    const storeEquippedTools = useInventoryStore((s) =>
      props.isNpc || props.equippedTools ? null : s.equippedTools
    );
    const storeEquippedHolsters = useInventoryStore((s) =>
      props.isNpc || props.equippedHolsters ? null : s.equippedHolsters
    );
    const storeEquippedArmor = useInventoryStore((s) =>
      props.isNpc || props.equippedArmor ? null : s.equippedArmor
    );
    const activeEquippedTools = props.isNpc
      ? props.equippedTools || EMPTY_NPC_TOOLS
      : props.equippedTools || storeEquippedTools || EMPTY_NPC_TOOLS;
    const activeEquippedHolsters = props.isNpc
      ? props.equippedHolsters || EMPTY_NPC_TOOLS
      : props.equippedHolsters || storeEquippedHolsters || EMPTY_NPC_TOOLS;
    const activeEquippedArmor = props.isNpc
      ? props.equippedArmor || EMPTY_NPC_ARMOR
      : props.equippedArmor || storeEquippedArmor || EMPTY_NPC_ARMOR;
    const helmetDef = activeEquippedArmor?.helmet ? getArmorDef(activeEquippedArmor.helmet) : undefined;
    const chestplateDef = activeEquippedArmor?.chestplate ? getArmorDef(activeEquippedArmor.chestplate) : undefined;
    const leggingsDef = activeEquippedArmor?.leggings ? getArmorDef(activeEquippedArmor.leggings) : undefined;
    const bootsDef = activeEquippedArmor?.boots ? getArmorDef(activeEquippedArmor.boots) : undefined;
    const hasRoundShield =
      isShieldItem(activeEquippedArmor?.shield) || isShieldItem(props.selectedBlock);
    const hasGameplayQuiver = hasQuiverEquipped(activeEquippedArmor);
    const npcQuiverArrowCount = Math.min(5, props.equippedArmor?.quiverArrows ?? 4);
    const quiverVisualArrowSlots = useInventoryStore((s) =>
      props.isNpc
        ? npcQuiverArrowCount
        : Math.min(5, getQuiverArrowCount(s.equippedArmor))
    );
    const resolvedQuiverArrowCount = props.isNpc ? npcQuiverArrowCount : quiverVisualArrowSlots;
    const shadowsEnabled = useSettingsStore((s) => s.shadowsEnabled);
    const shadowQuality = useSettingsStore((s) => s.shadowQuality);
    const rawCfg = props.appearanceOverride || storeAppearance;
  const cfg: CharacterAppearanceConfig = useMemo(() => ({
    ...DEFAULT_CHARACTER_APPEARANCE,
    ...(rawCfg || {}),
    headwear: 'none',
    accessories: Array.isArray(rawCfg?.accessories)
      ? rawCfg.accessories.filter((a: any) => !REMOVED_HEAD_ACCESSORY_IDS.has(typeof a === 'string' ? a : a?.id))
      : [],
    skinDetails: Array.isArray(rawCfg?.skinDetails) ? rawCfg.skinDetails : [],
    hairStyle: rawCfg?.hairStyle || DEFAULT_CHARACTER_APPEARANCE.hairStyle || 'default',
    beardStyle: rawCfg?.beardStyle || 'none',
    ageGroup: rawCfg?.ageGroup || DEFAULT_CHARACTER_APPEARANCE.ageGroup || '18-25',
    bodyHeight: rawCfg?.bodyHeight || DEFAULT_CHARACTER_APPEARANCE.bodyHeight || 'medium',
    bodyBuild: rawCfg?.bodyBuild || DEFAULT_CHARACTER_APPEARANCE.bodyBuild || 'standard',
    gender: rawCfg?.gender || DEFAULT_CHARACTER_APPEARANCE.gender || 'male',
    bustSize: rawCfg?.bustSize !== undefined ? rawCfg.bustSize : DEFAULT_CHARACTER_APPEARANCE.bustSize,
    eyelashStyle: rawCfg?.eyelashStyle || DEFAULT_CHARACTER_APPEARANCE.eyelashStyle,
    eyelinerEnabled: rawCfg?.eyelinerEnabled !== undefined ? rawCfg.eyelinerEnabled : DEFAULT_CHARACTER_APPEARANCE.eyelinerEnabled,
    eyeshadowStyle: rawCfg?.eyeshadowStyle || DEFAULT_CHARACTER_APPEARANCE.eyeshadowStyle,
    eyeshadowColorHex: rawCfg?.eyeshadowColorHex || DEFAULT_CHARACTER_APPEARANCE.eyeshadowColorHex,
    blushIntensity: rawCfg?.blushIntensity !== undefined ? rawCfg.blushIntensity : DEFAULT_CHARACTER_APPEARANCE.blushIntensity,
    blushColorHex: rawCfg?.blushColorHex || DEFAULT_CHARACTER_APPEARANCE.blushColorHex,
    lipstickFinish: rawCfg?.lipstickFinish || DEFAULT_CHARACTER_APPEARANCE.lipstickFinish,
    dressStyle: rawCfg?.dressStyle || DEFAULT_CHARACTER_APPEARANCE.dressStyle || 'none',
    dressColorHex: rawCfg?.dressColorHex || DEFAULT_CHARACTER_APPEARANCE.dressColorHex || '#be185d',
    dressSecondaryHex: rawCfg?.dressSecondaryHex || DEFAULT_CHARACTER_APPEARANCE.dressSecondaryHex || '#fde047',
  }), [rawCfg]);

  // Articulated Skeleton Rig Refs (Actions & Stuff / Fresh Animations Kinematics)
  const bodyScaleGroupRef = useRef<THREE.Group>(null);
  const bodyGroupRef = useRef<THREE.Group>(null);
  const pelvisGroupRef = useRef<THREE.Group>(null);
  const chestRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const headVisualsRef = useRef<THREE.Group>(null);
  const eyeSocketRef = useRef<THREE.Group>(null);

  // Arms: Upper Arm (Shoulder) + Forearm (Elbow)
  const leftArmRef = useRef<THREE.Group>(null);
  const leftForearmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const rightForearmRef = useRef<THREE.Group>(null);

  // Legs: Thigh (Hip) + Calf (Knee) + Foot (Ankle)
  const leftLegRef = useRef<THREE.Group>(null);
  const leftCalfRef = useRef<THREE.Group>(null);
  const leftFootRef = useRef<THREE.Group>(null);

  const rightLegRef = useRef<THREE.Group>(null);
  const rightCalfRef = useRef<THREE.Group>(null);
  const rightFootRef = useRef<THREE.Group>(null);

  // Accessory Pointers
  const capePivotRef = useRef<THREE.Group>(null);
  const coatTailRef = useRef<THREE.Group>(null);
  const hairBackFlowRef = useRef<THREE.Group>(null);
  const torchFlameRef = useRef<THREE.Group>(null);
  const heldFireRef = useRef<THREE.Group>(null);
  const beardChinGroupRef = useRef<THREE.Group>(null);
  const mustacheGroupRef = useRef<THREE.Group>(null);
  const faceMeshRef = useRef<THREE.Mesh>(null);
  const skirtFrontRef = useRef<THREE.Group>(null);
  const skirtBackRef = useRef<THREE.Group>(null);
  const dressTrainRef = useRef<THREE.Group>(null);
  const leftBustRef = useRef<THREE.Group>(null);
  const rightBustRef = useRef<THREE.Group>(null);
  const bustPhysRef = useRef({
    yL: 0,
    vyL: 0,
    yR: 0,
    vyR: 0,
    z: 0,
    vz: 0,
    x: 0,
    vx: 0,
    prevBodyY: 1.125,
    prevVelY: 0,
    prevYaw: 0,
  });

  // Sword, Pickaxe, Axe & Shovel Holster / Hand Refs
  const swordInScabbardRef = useRef<THREE.Group>(null);
  const scabbardPivotRef = useRef<THREE.Group>(null);
  const swordInRightHandRef = useRef<THREE.Group>(null);
  const pickaxeInHolsterRef = useRef<THREE.Group>(null);
  const pickaxeHolsterPivotRef = useRef<THREE.Group>(null);
  const pickaxeInRightHandRef = useRef<THREE.Group>(null);
  const axeInHolsterRef = useRef<THREE.Group>(null);
  const axeHolsterPivotRef = useRef<THREE.Group>(null);
  const axeInRightHandRef = useRef<THREE.Group>(null);
  const shovelInHolsterRef = useRef<THREE.Group>(null);
  const shovelHolsterPivotRef = useRef<THREE.Group>(null);
  const shovelInLeftHandRef = useRef<THREE.Group>(null);
  const shovelInRightHandRef = useRef<THREE.Group>(null);
  const bowInLeftHandRef = useRef<THREE.Group>(null);
  const bowInRightHandRef = useRef<THREE.Group>(null);
  const bowInQuiverRef = useRef<THREE.Group>(null);
  const bowRootRef = useRef<THREE.Group>(null);
  const bowUpperLimbRef = useRef<THREE.Group>(null);
  const bowLowerLimbRef = useRef<THREE.Group>(null);
  const bowUpperStringRef = useRef<THREE.Mesh>(null);
  const bowLowerStringRef = useRef<THREE.Mesh>(null);
  const bowNockedArrowRef = useRef<THREE.Group>(null);
  const arrowInRightHandRef = useRef<THREE.Group>(null);
  const leftShieldRef = useRef<THREE.Group>(null);
  const rightHeldMiscRef = useRef<THREE.Group>(null);
  const lastPickaxeIdRef = useRef<number>(0);
  const lastAxeIdRef = useRef<number>(0);
  const lastShovelIdRef = useRef<number>(0);
  const hairPhysicsRef = useRef<HairPhysicsSolver | null>(null);
  if (!hairPhysicsRef.current) {
    hairPhysicsRef.current = new HairPhysicsSolver();
  }
  const hairPhysicsContextValue = useMemo(
    () => ({
      uniforms: hairPhysicsRef.current!.uniforms,
      depthMaterial: hairPhysicsRef.current!.depthMaterial,
    }),
    []
  );
  useEffect(() => {
    return () => {
      hairPhysicsRef.current?.dispose();
    };
  }, []);
  const menuAmbientSampleRef = useRef(createMenuAmbientIdleSample());
  const idleFidgetRuntimeRef = useRef(createIdleFidgetRuntime());
  const idleFidgetSampleRef = useRef(createIdleFidgetSample());
  const idleHolsterStateRef = useRef<IdleFidgetHolsterState>({
    hasSheathedSword: false,
    hasSheathedPickaxe: false,
    hasSheathedAxe: false,
    hasSheathedShovel: false,
  });
  const bloodControllerRef = useRef<CharacterBloodController | null>(null);
  if (!bloodControllerRef.current) {
    bloodControllerRef.current = new CharacterBloodController();
  }
  const lastBloodResetCountRef = useRef(0);
  const ragdollStateRef = useRef(createRagdollState());
  const ragPoseScratchRef = useRef<RagdollPoseSnapshot>({
    bodyY: 1.125,
    bodyZ: 0,
    bodyRotX: 0,
    bodyRotY: 0,
    bodyRotZ: 0,
    chestRotX: 0,
    chestRotY: 0,
    headRotX: 0,
    headRotY: 0,
    headRotZ: 0,
    armLX: 0,
    armLY: 0,
    armLZ: 0.08,
    forearmLX: -0.16,
    armRX: 0,
    armRY: 0,
    armRZ: -0.08,
    forearmRX: -0.16,
    thighLX: 0,
    kneeLX: 0,
    footLX: 0,
    legLY: 0,
    legLZ: 0,
    thighRX: 0,
    kneeRX: 0,
    footRX: 0,
    legRY: 0,
    legRZ: 0,
  });

  useEffect(() => {
    hairPhysicsRef.current?.reset();
  }, [cfg.hairStyle]);

  const animState = useRef({
    walkTime: 0,
    crouchLerp: 0,
    moveEase: 0,
    moveLerp: 0,
    moveAxisFwd: 1,
    moveAxisRight: 0,
    swingProgress: 0,
    isSwinging: false,
    lastSwingCount: 0,
    swordComboIndex: 0 as 0 | 1 | 2,
    swordComboResetTimer: 0,
    swordQueuedCombo: false,
    swordSwingSoundPlayed: false,
    punchComboIndex: 0 as 0 | 1 | 2 | 3,
    punchComboResetTimer: 0,
    punchQueuedCombo: false,
    punchSwingIsCombat: false,
    punchSoundPlayed: false,
    brawlerStanceTimer: 0,
    brawlerStanceBlend: 0,
    brawlerStanceLegBlend: 0,
    currentSwingToolType: 'none' as 'none' | 'sword' | 'pickaxe' | 'axe' | 'shovel',
    mountPoseLerp: 0,
    seatPoseLerp: 0,
    // Jump, Descent & Safe Landing Kinematics
    wasOnGround: true,
    isAirborne: false,
    airTime: 0,
    timeSinceLanding: 99,
    jumpPeakRiseVel: 9.0,
    peakFallSpeed: 0,
    jumpType: 'standing' as 'standing' | 'walk' | 'run',
    jumpPushLeg: 0, // 0 = left leg pushes off ground, 1 = right leg pushes off ground
    jumpLeadLeg: 1, // 0 = left leg goes into air & prepares to land, 1 = right leg
    lastJumpLandLeg: 1, // landing foot of previous jump (becomes push-off foot on sequential jump)
    landingLeadLeg: 1,
    landingProgress: 0,
    landingTimer: 0,
    landingDuration: 0.34,
    landingImpactScale: 0.55,
    jumpLerp: 0,
    landingLerp: 0,
    fallPeakY: 0,
    peakFallDist: 0,
    fallMode: 'none' as 'none' | 'controlled' | 'desperate',
    controlledFallLerp: 0,
    desperateFallLerp: 0,
    fallFlailPhase: 0,
    sprintEase: 0,
    sprintLerp: 0,
    fastSprintEase: 0,
    fastSprintLerp: 0,
    prevSprintTier: 0 as 0 | 1 | 2,
    sprintSurgeActive: false,
    sprintSurgeElapsed: 0,
    sprintSurgeDuration: 0.36,
    sprintSurgeIntensity: 0,
    sprintSurgeIsFast: false,
    sprintSurgePushLeg: 0 as 0 | 1,
    sprintSurgeLerp: 0,
    stepDownLerp: 0,
    prevPreviewJumpCycle: 0,
    // Abrupt Run-to-Stop Braking Deceleration (Plant-and-Complete-Final-Step)
    runMomentum: 0,
    wasMovingLastFrame: false,
    stopBrakeActive: false,
    stopBrakeElapsed: 0,
    stopBrakeDuration: 0.52,
    stopBrakeLerp: 0,
    stopBrakeIntensity: 0,
    stopBrakeLeadLeg: 0,
    stopBrakeProgress: 0,
    // Swimming & Swimmer's Dive Jump Kinematics
    swimLerp: 0,
    diveLerp: 0,
    submergedLerp: 0,
    swimTime: 0,
    swimStyleClock: 0,
    swimMoveLerp: 0,
    swimHeadingYaw: 0,
    swimBackTimer: 0,
    swimBackWasActive: false,
    swimBackBrakeNeed: 0,
    swimBackStraightLerp: 0,
    swimBackDriveLerp: 0,
    swimBackTime: 0,
    // Warrior Cross-Draw Sword Unsheathe, Reverse Sheathe & Dedicated Tool Draw Animations
    swordUnsheatheTimer: 0,
    isUnsheathingSword: false,
    swordDrawMode: 'scabbard' as 'scabbard' | 'quick',
    prevSwordTrigger: 0,
    prevSwordSelected: false,
    prevSwordId: 0,
    swordPlayedAudio: false,
    swordFlourishPlayed: false,
    isSheathingSword: false,
    swordSheatheTimer: 0,
    sheatheMode: 'scabbard' as 'scabbard' | 'quick',
    sheatheSoundPlayed: false,
    sheatheExitArmRX: -0.62,
    sheatheExitArmRY: 0.14,
    sheatheExitArmRZ: -0.24,
    sheatheExitForearmRX: -0.62,
    sheatheExitArmLX: -0.45,
    sheatheExitArmLY: 0.18,
    sheatheExitArmLZ: 0.18,
    sheatheExitForearmLX: -0.62,
    sheatheExitCaptured: false,
    drawExitArmRX: -0.95,
    drawExitArmRY: -0.15,
    drawExitArmRZ: -0.18,
    drawExitForearmRX: -0.45,
    drawExitArmLX: -0.58,
    drawExitArmLY: 0.28,
    drawExitArmLZ: 0.16,
    drawExitForearmLX: -0.68,
    drawExitCaptured: false,
    isDrawingTool: false,
    toolDrawTimer: 0,
    drawingToolType: 'none' as 'none' | 'pickaxe' | 'axe' | 'shovel',
    prevNonSwordToolKey: '',
    deferredToolDrawKey: '',
    // Dedicated Pickaxe Draw (unhook pointing up -> orient), 2-Handed Active Mining Stance (6s idle timeout), & Grip-Near-Head Holster
    isDrawingPickaxe: false,
    pickaxeDrawTimer: 0,
    pickaxeDrawMode: 'holster' as 'holster' | 'quick',
    pickaxeDrawSoundPlayed: false,
    isHolsteringPickaxe: false,
    pickaxeHolsterTimer: 0,
    pickaxeHolsterMode: 'holster' as 'holster' | 'quick',
    pickaxeHolsterSoundPlayed: false,
    prevPickaxeSelected: false,
    prevPickaxeId: 0,
    deferredPickaxeDrawId: 0,
    deferredSwordDrawId: 0,
    pickaxeTwoHandTimer: 0,
    pickaxeTwoHandBlend: 0,
    pickDrawExitArmRX: -0.20,
    pickDrawExitArmRY: 0.05,
    pickDrawExitArmRZ: -0.22,
    pickDrawExitForearmRX: -0.52,
    pickDrawExitToolPosX: 0,
    pickDrawExitToolPosY: -0.60,
    pickDrawExitToolPosZ: 0.02,
    pickDrawExitToolRotX: 0.25,
    pickDrawExitToolRotY: 0,
    pickDrawExitToolRotZ: -0.10,
    pickDrawExitCaptured: false,
    pickHolsterExitArmRX: -0.20,
    pickHolsterExitArmRY: 0.05,
    pickHolsterExitArmRZ: -0.22,
    pickHolsterExitForearmRX: -0.52,
    pickHolsterExitCaptured: false,
    // Dedicated Axe Back-Draw (0.25s firm handle hold -> unlatch -> pull), 2H Horizontal Chop, & Back Holster Return
    isDrawingAxe: false,
    axeDrawTimer: 0,
    axeDrawMode: 'holster' as 'holster' | 'quick',
    axeDrawSoundPlayed: false,
    isHolsteringAxe: false,
    axeHolsterTimer: 0,
    axeHolsterMode: 'holster' as 'holster' | 'quick',
    axeHolsterSoundPlayed: false,
    prevAxeSelected: false,
    prevAxeId: 0,
    deferredAxeDrawId: 0,
    axDrawExitArmRX: -1.85,
    axDrawExitArmRY: 0.22,
    axDrawExitArmRZ: -0.42,
    axDrawExitForearmRX: -1.10,
    axDrawExitToolPosX: 0,
    axDrawExitToolPosY: -0.315,
    axDrawExitToolPosZ: 0.015,
    axDrawExitToolRotX: 1.40,
    axDrawExitToolRotY: 0,
    axDrawExitToolRotZ: 0,
    axDrawExitCaptured: false,
    axHolsterExitArmRX: -1.85,
    axHolsterExitArmRY: 0.22,
    axHolsterExitArmRZ: -0.42,
    axHolsterExitForearmRX: -1.10,
    axHolsterExitCaptured: false,
    // Dedicated Shovel Left-Arm Back-Draw -> Pass Left-to-Right (always forward), 2H Dig (0.5s lock + scoop up, 6s 2H idle), & Back Return
    isDrawingShovel: false,
    shovelDrawTimer: 0,
    shovelDrawMode: 'holster' as 'holster' | 'quick',
    shovelDrawSoundPlayed: false,
    isHolsteringShovel: false,
    shovelHolsterTimer: 0,
    shovelHolsterMode: 'holster' as 'holster' | 'quick',
    shovelHolsterSoundPlayed: false,
    prevShovelSelected: false,
    prevShovelId: 0,
    deferredShovelDrawId: 0,
    shovelTwoHandTimer: 0,
    shovelTwoHandBlend: 0,
    shLeftExitArmLX: -1.85,
    shLeftExitArmLY: -0.22,
    shLeftExitArmLZ: 0.42,
    shLeftExitForearmLX: -1.10,
    shLeftExitToolPosX: 0,
    shLeftExitToolPosY: -0.315,
    shLeftExitToolPosZ: 0.015,
    shLeftExitToolRotX: 1.40,
    shLeftExitToolRotY: 0,
    shLeftExitToolRotZ: 0,
    shLeftExitCaptured: false,
    shPassExitArmRX: -0.45,
    shPassExitArmRY: 0.25,
    shPassExitArmRZ: -0.20,
    shPassExitForearmRX: -0.60,
    shPassExitToolPosX: 0,
    shPassExitToolPosY: -0.315,
    shPassExitToolPosZ: 0.015,
    shPassExitToolRotX: 1.60,
    shPassExitToolRotY: 0.06,
    shPassExitToolRotZ: 0.04,
    shPassExitCaptured: false,
    shHolsterPassToolPosX: 0,
    shHolsterPassToolPosY: -0.315,
    shHolsterPassToolPosZ: 0.015,
    shHolsterPassToolRotX: 1.56,
    shHolsterPassToolRotY: 0,
    shHolsterPassToolRotZ: 0,
    shHolsterPassCaptured: false,
    shHolsterExitArmLX: -1.85,
    shHolsterExitArmLY: -0.22,
    shHolsterExitArmLZ: 0.42,
    shHolsterExitForearmLX: -1.10,
    shHolsterExitCaptured: false,
    // Smoothed Skeletal State Channels (eliminates inter-state snapping)
    smInitialized: false,
    smBodyX: 0,
    smBodyY: 1.125,
    smBodyZ: 0,
    smBodyRotX: 0,
    smBodyRotY: 0,
    smBodyRotZ: 0,
    smChestRotX: 0,
    smChestRotY: 0,
    smChestRotZ: 0,
    smHeadRotX: 0,
    smHeadRotY: 0,
    smHeadRotZ: 0,
    smArmLX: 0,
    smArmLY: 0,
    smArmLZ: 0.08,
    smForearmLX: -0.16,
    smArmRX: 0,
    smArmRY: 0,
    smArmRZ: -0.08,
    smForearmRX: -0.16,
    smShoulderLX: 0.338,
    smShoulderLY: 0.345,
    smShoulderLZ: 0,
    smShoulderRX: -0.338,
    smShoulderRY: 0.345,
    smShoulderRZ: 0,
    smThighLX: 0,
    smKneeLX: 0,
    smFootLX: 0,
    smLegLY: 0,
    smLegLZ: 0,
    smThighRX: 0,
    smKneeRX: 0,
    smFootRX: 0,
    smLegRY: 0,
    smLegRZ: 0,
    smLegPosZ: 0,
    smScabbardPosX: 0.284,
    smScabbardPosY: -0.26,
    smScabbardPosZ: 0.04,
    smScabbardRotX: 0.48,
    smScabbardRotY: 0.12,
    smScabbardRotZ: -0.16,
    smSwordHandPosX: 0,
    smSwordHandPosY: -0.315,
    smSwordHandPosZ: 0.015,
    smSwordHandRotX: 1.84,
    smSwordHandRotY: 0.18,
    smSwordHandRotZ: 0.12,
    smPickHandPosX: 0,
    smPickHandPosY: -0.315,
    smPickHandPosZ: 0.015,
    smPickHandRotX: 1.72,
    smPickHandRotY: 0.06,
    smPickHandRotZ: -0.04,
    smPickHandScale: 1.0,
    smPickHolsterPosX: 0,
    smPickHolsterPosY: 0,
    smPickHolsterRotZ: 0,
    smAxeHandPosX: 0,
    smAxeHandPosY: -0.315,
    smAxeHandPosZ: 0.015,
    smAxeHandRotX: 1.68,
    smAxeHandRotY: 0.14,
    smAxeHandRotZ: 0.16,
    smAxeHandScale: 1.0,
    smAxeHolsterPosY: 0,
    smAxeHolsterPosZ: 0,
    smShovelRightPosX: 0,
    smShovelRightPosY: -0.315,
    smShovelRightPosZ: 0.015,
    smShovelRightRotX: 1.60,
    smShovelRightRotY: 0.06,
    smShovelRightRotZ: 0.04,
    smShovelRightScale: 1.0,
    smShovelLeftPosX: 0,
    smShovelLeftPosY: -0.315,
    smShovelLeftPosZ: 0.015,
    smShovelLeftRotX: 1.56,
    smShovelLeftRotY: 0.0,
    smShovelLeftRotZ: 0.0,
    smShovelLeftScale: 1.0,
    smShovelHolsterPosY: 0,
    smShovelHolsterPosZ: 0,
    smToolStanceBlend: 0,
    // Dynamic Facial Animations & Natural Blinking + Eye Gaze Saccades
    blinkTimer: 1.5 + Math.random() * 3.0,
    blinkDuration: 0.20,
    blinkElapsed: 0,
    isBlinking: false,
    currentFaceKey: '',
    lastStaticFaceSig: '',
    lastFaceExpr: '',
    lastFaceBlink: -1,
    lastFaceGazeX: -999,
    lastFaceGazeY: -999,
    lastFaceTexture: null as THREE.Texture | null,
    gazeX: 0,
    gazeY: 0,
    saccadeX: 0,
    saccadeY: 0,
    saccadeTimer: 0.8 + Math.random() * 2.0,
    // Sword Pullback Recoil, Stylized Hit Impact & Moving vs Stationary Leg Blend
    lastHitImpactCount: 0,
    swordHitTimer: 0,
    swordHitDuration: 0.28,
    swordHitStrength: 0,
    swordHitstopTimer: 0,
    swordApexPulseDone: false,
    combatStanceLegBlend: 0,
    // 4-Direction Stamina Dodge + 4-Direction Roll + Dodge Counter-Attack State
    lastDodgeCount: 0,
    dodgeType: 'none' as DodgeAnimType,
    prevDodgeType: 'none' as DodgeAnimType,
    dodgeBlend: 0,
    lastCounterCount: 0,
    counterAttackDir: 'none' as CounterAttackDir,
    counterAttackBlend: 0,
    counterHandMode: 'unarmed' as CounterAttackHandMode,
    lastKickCount: 0,
    kickComboIndex: 0 as 0 | 1 | 2,
    kickBlend: 0,
    battleExprTimer: 0,
    // Simple Round Shield Defense & Sword-vs-Sword Parry State
    shieldBlockBlend: 0,
    lastBlockImpactCount: 0,
    blockImpactTimer: 0,
    blockImpactDuration: 0.24,
    lastParryTriggerCount: 0,
    isParryingSword: false,
    parryTimer: 0,
    parryDuration: 0.34,
    parrySide: 1 as 1 | -1,
    prevFinisherRole: 'none' as 'none' | 'attacker' | 'victim',
    footLockL: { active: false, wx: 0, wy: 0, wz: 0, wasPlanted: false },
    footLockR: { active: false, wx: 0, wy: 0, wz: 0, wasPlanted: false },
    smIkHipDrop: 0,
    prevTrackCharYaw: 0,
    hasTrackCharYaw: false,
    turnYawVelSmooth: 0,
    turnBlend: 0,
    turnPhase: 0,
    turnDirSign: 1,
    // MGSV:TPP Stealth Stances, Dynamic Wall Cover & Reactions
    crouchEase: 0,
    proneEase: 0,
    proneLerp: 0,
    proneMoveTime: 0,
    wasProneLastFrame: false,
    proneEntrySmooth: 0,
    lastProneEntryProg: 0,
    lastProneEntrySpeedNorm: 0,
    footLockGateSmooth: 0,
    stationaryPinGateSmooth: 0,
    coverEase: 0,
    coverLerp: 0,
    coverPeekSmooth: 0,
    coverGlanceTime: 0,
    dolphinDiveLerp: 0,
    lastDolphinDiveProg: 0,
    proneGetupLerp: 0,
    lastProneGetupProg: 0,
    lastProneGetupToCrouch: false,
    wallKnockLerp: 0,
    lastWallKnockProg: 0,
    decoyThrowLerp: 0,
    lastDecoyThrowProg: 0,
    cqcActionLerp: 0,
    lastCqcActionProg: 0,
    unconsciousLerp: 0,
    heldUpLerp: 0,
    // Bow, Arrows & Quiver State Machine
    bowStage: 'idle' as BowStage,
    bowHasArrow: false,
    bowEquipProgress: 0,
    bowNockTimer: 0,
    bowReturnProgress: 0,
    bowDrawTime: 0,
    bowDrawForce: 0,
    bowHoldTime: 0,
    bowReleaseTimer: 0,
    bowReleaseProgress: 0,
    bowReleaseRecoil: 0,
    bowStanceBlend: 0,
    bowReadyBlend: 0,
    bowAimBlend: 0,
    bowCreakPlayed: false,
    bowEmptyCooldown: 0,
    prevBowSelected: false,
    prevBowId: 0,
    bowReturnBeforeHolster: false,
    isHolsteringBow: false,
    bowHolsterTimer: 0,
    bowHolsterMode: 'quiver' as 'quiver' | 'quick',
    deferredBowDrawId: 0,
    bowReleaseFreezeCaptured: false,
    bowReleaseFrozenPos: new THREE.Vector3(),
    smBowLeftQuat: new THREE.Quaternion(),
    smBowRightQuat: new THREE.Quaternion(),
    smBowArrowQuat: new THREE.Quaternion(),
    smArmLQuat: new THREE.Quaternion(),
    smArmRQuat: new THREE.Quaternion(),
    useBowQuatL: false,
    useBowQuatR: false,
    smBowQuatInitialized: false,
    lastBowPressCount: 0,
    bowQuickShotPending: false,
    lastBowCancelCount: 0,
    bowHudLastHeld: false,
    bowHudLastStage: 'idle' as BowStage,
    bowHudLastForce: -1,
    bowHudLastArrows: -1,
    bowHudLastQuiver: false,
  });

  const staticFaceSig = useMemo(() => {
    const faceDetailsKey = (cfg.skinDetails || [])
      .map((d: any) => (typeof d === 'string' ? d : d?.id || ''))
      .join(',');
    const resolvedRightEye = cfg.heterochromiaRightEyeHex || cfg.eyeColorHex || '';
    return `${cfg.gender || 'male'}_${cfg.eyelashStyle || 'natural'}_${cfg.eyelinerEnabled ? 1 : 0}_${cfg.eyeshadowStyle || 'none'}_${cfg.eyeshadowColorHex || ''}_${Math.round((cfg.blushIntensity ?? 0.1) * 10)}_${cfg.blushColorHex || ''}_${cfg.lipstickFinish || 'natural'}_${cfg.ageGroup || '18-25'}_${cfg.eyeStyle || ''}_${cfg.eyebrowStyle || ''}_${cfg.noseStyle || ''}_${cfg.mouthStyle || ''}_${cfg.eyeColorHex || ''}_${resolvedRightEye}_${cfg.eyebrowColorHex || ''}_${cfg.skinToneHex || ''}_${cfg.lipColorHex || ''}_${faceDetailsKey}`;
  }, [cfg]);

  const bridge = PlayerAnimationBridge.getInstance();

  // Procedural Skin, Hair & Fabric Textures
  const skinTextures = useMemo(
    () =>
      getCharacterSkinTextures(
        cfg.skinToneHex,
        cfg.skinUndertoneHex,
        cfg.skinDetails,
        cfg.vitiligoContrast,
        cfg.skinDetailIntensity,
        cfg.ageGroup
      ),
    [
      cfg.skinToneHex,
      cfg.skinUndertoneHex,
      cfg.skinDetails,
      cfg.vitiligoContrast,
      cfg.skinDetailIntensity,
      cfg.ageGroup,
    ]
  );

  const hairStyle = cfg.hairStyle || 'default';
  const isCurlyOrBraidedHair =
    hairStyle.includes('braid') ||
    hairStyle.includes('curl') ||
    hairStyle.includes('perm') ||
    hairStyle.includes('afro') ||
    hairStyle.includes('ringlets');

  const hairTexture = useMemo(
    () => getCharacterHairTexture(cfg.hairColorHex || '#2b2d42', cfg.hairHighlightHex || '#3d405b', isCurlyOrBraidedHair),
    [cfg.hairColorHex, cfg.hairHighlightHex, isCurlyOrBraidedHair]
  );

  const beardStyle = cfg.beardStyle || 'none';
  const beardPrimaryHex = cfg.beardColorHex || cfg.hairColorHex || '#2b2d42';
  const beardSecondaryHex = cfg.beardHighlightHex || cfg.hairHighlightHex || '#3d405b';
  const isCurlyOrBraidedBeard =
    beardStyle.includes('braid') ||
    beardStyle.includes('curl') ||
    beardStyle.includes('ring') ||
    beardStyle.includes('pharaoh');

  const beardTexture = useMemo(
    () => getCharacterHairTexture(beardPrimaryHex, beardSecondaryHex, isCurlyOrBraidedBeard),
    [beardPrimaryHex, beardSecondaryHex, isCurlyOrBraidedBeard]
  );

  const activeDressMeta = useMemo(
    () =>
      cfg.dressStyle && cfg.dressStyle !== 'none'
        ? DRESS_CATALOG.find((d) => d.id === cfg.dressStyle) || null
        : null,
    [cfg.dressStyle]
  );
  const hasDress = Boolean(activeDressMeta && activeDressMeta.id !== 'none');

  const shirtMeta = useMemo(
    () => SHIRT_CATALOG.find((s) => s.id === cfg.shirtStyle) || SHIRT_CATALOG[0] || { fabricPattern: 'cotton' },
    [cfg.shirtStyle]
  );
  const coatMeta = useMemo(
    () => COAT_CATALOG.find((c) => c.id === cfg.coatStyle) || COAT_CATALOG[0] || { fabricPattern: 'cotton' },
    [cfg.coatStyle]
  );
  const bottomMeta = useMemo(
    () => BOTTOM_CATALOG.find((b) => b.id === cfg.bottomStyle) || BOTTOM_CATALOG[0] || { fabricPattern: 'cotton' },
    [cfg.bottomStyle]
  );
  const shoeMeta = useMemo(
    () => SHOE_CATALOG.find((s) => s.id === cfg.shoeStyle) || SHOE_CATALOG[0] || { fabricPattern: 'leather' },
    [cfg.shoeStyle]
  );

  const activeTopId = hasDress ? activeDressMeta!.id : cfg.shirtStyle;
  const activeTopPrimary = hasDress
    ? cfg.dressColorHex || activeDressMeta!.defaultColor
    : cfg.shirtColorHex;
  const activeTopSecondary = hasDress
    ? cfg.dressSecondaryHex || activeDressMeta!.defaultSecondary
    : cfg.shirtSecondaryHex;

  const activeBottomId = hasDress ? activeDressMeta!.id : cfg.bottomStyle;
  const activeBottomPrimary = hasDress
    ? cfg.dressColorHex || activeDressMeta!.defaultColor
    : cfg.bottomColorHex;
  const activeBottomSecondary = hasDress
    ? cfg.dressSecondaryHex || activeDressMeta!.defaultSecondary
    : cfg.bottomSecondaryHex;

  const activeOutfitSpec = useMemo(
    () =>
      resolveFeminineOutfitSpec(
        activeTopId,
        activeTopPrimary,
        activeTopSecondary,
        cfg.skinToneHex || '#e0ac69',
        cfg.skinUndertoneHex || '#c68642'
      ),
    [activeTopId, activeTopPrimary, activeTopSecondary, cfg.skinToneHex, cfg.skinUndertoneHex]
  );

  const pixelBodiceMaterials = useMemo(
    () =>
      getPixelArtBodiceMaterials(
        activeTopId,
        activeTopPrimary,
        activeTopSecondary,
        cfg.skinToneHex || '#e0ac69',
        cfg.skinUndertoneHex || '#c68642'
      ),
    [activeTopId, activeTopPrimary, activeTopSecondary, cfg.skinToneHex, cfg.skinUndertoneHex]
  );

  const pixelBustTexture = useMemo(
    () =>
      getPixelArtBustTexture(
        activeTopId,
        activeTopPrimary,
        activeTopSecondary,
        cfg.skinToneHex || '#e0ac69',
        cfg.skinUndertoneHex || '#c68642'
      ),
    [activeTopId, activeTopPrimary, activeTopSecondary, cfg.skinToneHex, cfg.skinUndertoneHex]
  );

  const isPixelSkirtStyle =
    hasDress ||
    cfg.bottomStyle === 'skirt_pleated' ||
    cfg.bottomStyle === 'flared_midi_skirt' ||
    cfg.bottomStyle === 'flowing_maxi_skirt' ||
    cfg.bottomStyle === 'ballgown_hoop_skirt';

  const pixelSkirtMainTex = useMemo(
    () =>
      isPixelSkirtStyle
        ? getPixelArtSkirtTexture(activeBottomId, activeBottomPrimary, activeBottomSecondary, 'main')
        : null,
    [isPixelSkirtStyle, activeBottomId, activeBottomPrimary, activeBottomSecondary]
  );
  const pixelSkirtRuffleTex = useMemo(
    () =>
      isPixelSkirtStyle
        ? getPixelArtSkirtTexture(activeBottomId, activeBottomPrimary, activeBottomSecondary, 'ruffle')
        : null,
    [isPixelSkirtStyle, activeBottomId, activeBottomPrimary, activeBottomSecondary]
  );
  const pixelSkirtUnderskirtTex = useMemo(
    () =>
      isPixelSkirtStyle
        ? getPixelArtSkirtTexture(activeBottomId, activeBottomPrimary, activeBottomSecondary, 'underskirt')
        : null,
    [isPixelSkirtStyle, activeBottomId, activeBottomPrimary, activeBottomSecondary]
  );
  const pixelSkirtApronTex = useMemo(
    () =>
      activeDressMeta?.hasApron
        ? getPixelArtSkirtTexture(activeBottomId, activeBottomPrimary, activeBottomSecondary, 'apron')
        : null,
    [activeDressMeta?.hasApron, activeBottomId, activeBottomPrimary, activeBottomSecondary]
  );

  const medievalTorsoMats = useMemo(
    () =>
      !hasDress
        ? getMedievalTorsoMaterials(
            cfg.shirtStyle,
            cfg.shirtColorHex,
            cfg.shirtSecondaryHex,
            cfg.skinToneHex || '#e0ac69',
            cfg.skinUndertoneHex || '#c68642'
          )
        : null,
    [hasDress, cfg.shirtStyle, cfg.shirtColorHex, cfg.shirtSecondaryHex, cfg.skinToneHex, cfg.skinUndertoneHex]
  );

  const medievalSleeveUpperTex = useMemo(
    () =>
      !hasDress
        ? getMedievalSleeveTexture(
            cfg.shirtStyle,
            cfg.shirtColorHex,
            cfg.shirtSecondaryHex,
            cfg.skinToneHex || '#e0ac69',
            cfg.skinUndertoneHex || '#c68642',
            'upper'
          )
        : null,
    [hasDress, cfg.shirtStyle, cfg.shirtColorHex, cfg.shirtSecondaryHex, cfg.skinToneHex, cfg.skinUndertoneHex]
  );

  const medievalSleeveLowerTex = useMemo(
    () =>
      !hasDress
        ? getMedievalSleeveTexture(
            cfg.shirtStyle,
            cfg.shirtColorHex,
            cfg.shirtSecondaryHex,
            cfg.skinToneHex || '#e0ac69',
            cfg.skinUndertoneHex || '#c68642',
            'lower'
          )
        : null,
    [hasDress, cfg.shirtStyle, cfg.shirtColorHex, cfg.shirtSecondaryHex, cfg.skinToneHex, cfg.skinUndertoneHex]
  );

  const shirtTexture = useMemo(
    () =>
      getCharacterFabricTexture(
        shirtMeta?.fabricPattern || 'cotton',
        activeTopPrimary,
        activeTopSecondary
      ),
    [shirtMeta?.fabricPattern, activeTopPrimary, activeTopSecondary]
  );

  const medievalCoatBodyTex = useMemo(
    () => getMedievalCoatTexture(cfg.coatStyle, cfg.coatColorHex, cfg.coatSecondaryHex, 'body'),
    [cfg.coatStyle, cfg.coatColorHex, cfg.coatSecondaryHex]
  );
  const medievalCoatSleeveTex = useMemo(
    () => getMedievalCoatTexture(cfg.coatStyle, cfg.coatColorHex, cfg.coatSecondaryHex, 'sleeve'),
    [cfg.coatStyle, cfg.coatColorHex, cfg.coatSecondaryHex]
  );
  const medievalCoatTailTex = useMemo(
    () => getMedievalCoatTexture(cfg.coatStyle, cfg.coatColorHex, cfg.coatSecondaryHex, 'tail'),
    [cfg.coatStyle, cfg.coatColorHex, cfg.coatSecondaryHex]
  );

  const coatTextureFallback = useMemo(
    () =>
      getCharacterFabricTexture(
        coatMeta?.fabricPattern || 'cotton',
        cfg.coatColorHex,
        cfg.coatSecondaryHex
      ),
    [coatMeta?.fabricPattern, cfg.coatColorHex, cfg.coatSecondaryHex]
  );
  const coatTexture = medievalCoatBodyTex || coatTextureFallback;
  const coatSleeveTexture = medievalCoatSleeveTex || coatTexture;
  const coatTailTexture = medievalCoatTailTex || coatTexture;

  const medievalPelvisTex = useMemo(
    () =>
      !hasDress && !isPixelSkirtStyle
        ? getMedievalBottomTexture(cfg.bottomStyle, cfg.bottomColorHex, cfg.bottomSecondaryHex, 'pelvis')
        : null,
    [hasDress, isPixelSkirtStyle, cfg.bottomStyle, cfg.bottomColorHex, cfg.bottomSecondaryHex]
  );
  const medievalUpperLegTex = useMemo(
    () =>
      !hasDress && !isPixelSkirtStyle
        ? getMedievalBottomTexture(cfg.bottomStyle, cfg.bottomColorHex, cfg.bottomSecondaryHex, 'upperLeg')
        : null,
    [hasDress, isPixelSkirtStyle, cfg.bottomStyle, cfg.bottomColorHex, cfg.bottomSecondaryHex]
  );
  const medievalLowerLegTex = useMemo(
    () =>
      !hasDress && !isPixelSkirtStyle
        ? getMedievalBottomTexture(cfg.bottomStyle, cfg.bottomColorHex, cfg.bottomSecondaryHex, 'lowerLeg')
        : null,
    [hasDress, isPixelSkirtStyle, cfg.bottomStyle, cfg.bottomColorHex, cfg.bottomSecondaryHex]
  );

  const bottomTextureFallback = useMemo(
    () =>
      getCharacterFabricTexture(
        bottomMeta?.fabricPattern || 'cotton',
        activeBottomPrimary,
        activeBottomSecondary
      ),
    [bottomMeta?.fabricPattern, activeBottomPrimary, activeBottomSecondary]
  );
  const bottomTexture = medievalUpperLegTex || bottomTextureFallback;
  const bottomPelvisTexture = medievalPelvisTex || bottomTexture;
  const bottomLowerLegTexture = medievalLowerLegTex || bottomTexture;

  const medievalShoeUpperTex = useMemo(
    () => getMedievalShoeTexture(cfg.shoeStyle, cfg.shoeColorHex, cfg.shoeSoleHex, 'upper'),
    [cfg.shoeStyle, cfg.shoeColorHex, cfg.shoeSoleHex]
  );
  const medievalShoeShaftTex = useMemo(
    () => getMedievalShoeTexture(cfg.shoeStyle, cfg.shoeColorHex, cfg.shoeSoleHex, 'shaft'),
    [cfg.shoeStyle, cfg.shoeColorHex, cfg.shoeSoleHex]
  );

  const shoeTextureFallback = useMemo(
    () =>
      getCharacterFabricTexture(
        shoeMeta?.fabricPattern || 'leather',
        cfg.shoeColorHex,
        cfg.shoeSoleHex
      ),
    [shoeMeta?.fabricPattern, cfg.shoeColorHex, cfg.shoeSoleHex]
  );
  const shoeTexture = medievalShoeShaftTex || shoeTextureFallback;

  const pixelShoeTexture = useMemo(
    () => getPixelArtShoeTexture(cfg.shoeStyle, cfg.shoeColorHex, cfg.shoeSoleHex),
    [cfg.shoeStyle, cfg.shoeColorHex, cfg.shoeSoleHex]
  );
  const activeShoeMap = pixelShoeTexture || medievalShoeUpperTex || shoeTextureFallback;
  const activeBottomMap = isPixelSkirtStyle && pixelSkirtMainTex ? pixelSkirtMainTex : bottomPelvisTexture;

  const wideSkirtArmClearance =
    (hasDress && activeDressMeta?.category === 'muito_grande') || cfg.bottomStyle === 'ballgown_hoop_skirt'
      ? 0.22
      : hasDress || isPixelSkirtStyle
      ? 0.08
      : 0;

  const hasCoat = cfg.coatStyle !== 'none';
  const isSleevelessCoat = cfg.coatStyle === 'med_coat_paladin_pauldrons';

  // Shared singleton culled 3D shell & joint geometries across Player + all NPC rigs
  const geometries = getSharedCharacterRigGeometries();

  useEffect(() => {
    const grp = bodyGroupRef.current;
    if (!grp) return;
    const preset = SHADOW_QUALITY_PRESETS[shadowQuality];
    const castEntity = Boolean(shadowsEnabled && preset?.castEntities);
    const recvEntity = Boolean(shadowsEnabled);
    grp.traverse((obj: any) => {
      if (obj.isMesh) {
        let isHair = false;
        let p = obj.parent;
        while (p && p !== grp) {
          if (p.name === 'character-hair-group') {
            isHair = true;
            break;
          }
          p = p.parent;
        }
        obj.castShadow = castEntity && !isHair;
        obj.receiveShadow = recvEntity;
      }
    });
  }, [shadowsEnabled, shadowQuality, cfg]);

  const runCharacterFrameRef = useRef<(state: { clock: THREE.Clock }, rawDelta: number) => void>(() => {});

  useEffect(() => {
    const tel = props.telemetryRef?.current;
    if (!tel) return;
    tel.stepCharacter = (s, d) => runCharacterFrameRef.current(s, d);
    return () => {
      if (props.telemetryRef?.current) {
        props.telemetryRef.current.stepCharacter = undefined;
      }
    };
  }, [props.telemetryRef]);

  useEffect(() => {
    const rootGrp = bodyScaleGroupRef.current;
    const bloodCtrl = bloodControllerRef.current;
    if (!rootGrp || !bloodCtrl) return;
    const excludeObjs: THREE.Object3D[] = [
      hairBackFlowRef.current,
      leftShieldRef.current,
      swordInRightHandRef.current,
      pickaxeInRightHandRef.current,
      axeInRightHandRef.current,
      shovelInRightHandRef.current,
      shovelInLeftHandRef.current,
      bowInLeftHandRef.current,
      bowInRightHandRef.current,
      bowInQuiverRef.current,
      arrowInRightHandRef.current,
      rightHeldMiscRef.current,
      scabbardPivotRef.current,
      pickaxeHolsterPivotRef.current,
      axeHolsterPivotRef.current,
      shovelHolsterPivotRef.current,
      swordInScabbardRef.current,
      pickaxeInHolsterRef.current,
      axeInHolsterRef.current,
      shovelInHolsterRef.current,
    ].filter((o): o is THREE.Group => Boolean(o));

    const dynamicJointObjs: THREE.Object3D[] = [
      chestRef.current,
      leftForearmRef.current,
      rightForearmRef.current,
      leftCalfRef.current,
      rightCalfRef.current,
      leftFootRef.current,
      rightFootRef.current,
    ].filter((o): o is THREE.Group => Boolean(o));

    const patchHandle = patchCharacterBloodMaterials(
      rootGrp,
      {
        torsoRoot: bodyGroupRef.current,
        headRoot: headRef.current,
        leftArmRoot: leftArmRef.current,
        rightArmRoot: rightArmRef.current,
        leftLegRoot: leftLegRef.current,
        rightLegRoot: rightLegRef.current,
      },
      dynamicJointObjs,
      excludeObjs,
      bloodCtrl
    );
    return () => {
      patchHandle.dispose();
    };
  }, [
    cfg,
    activeEquippedArmor?.helmet,
    activeEquippedArmor?.chestplate,
    activeEquippedArmor?.leggings,
    activeEquippedArmor?.boots,
    activeEquippedArmor?.shield,
    activeEquippedArmor?.quiver,
    props.selectedBlock,
    activeEquippedTools?.sword,
    activeEquippedTools?.pickaxe,
    activeEquippedTools?.axe,
    activeEquippedTools?.shovel,
    activeEquippedTools?.bow,
  ]);

  const runCharacterFrame = (state: { clock: THREE.Clock }, rawDelta: number) => {
    const charT0 = performance.now();
    try {
    const bodyGrp = bodyGroupRef.current;
    if (bodyGrp && !props.telemetryRef) {
      const p1 = bodyGrp.parent;
      if (p1 && (!p1.visible || (p1.parent && !p1.parent.visible))) {
        const animHidden = animState.current;
        const hiddenBlk = props.selectedBlock ?? 0;
        const hiddenTool = hiddenBlk > 0 && isToolItem(hiddenBlk) ? getToolDef(hiddenBlk) : null;
        const hType = hiddenTool?.type ?? 'none';
        animHidden.isUnsheathingSword = false;
        animHidden.isSheathingSword = false;
        animHidden.deferredSwordDrawId = 0;
        animHidden.isDrawingPickaxe = false;
        animHidden.isHolsteringPickaxe = false;
        animHidden.deferredPickaxeDrawId = 0;
        animHidden.isDrawingAxe = false;
        animHidden.isHolsteringAxe = false;
        animHidden.deferredAxeDrawId = 0;
        animHidden.isDrawingShovel = false;
        animHidden.isHolsteringShovel = false;
        animHidden.deferredShovelDrawId = 0;
        animHidden.prevSwordSelected = hType === 'sword';
        animHidden.prevPickaxeSelected = hType === 'pickaxe';
        animHidden.prevAxeSelected = hType === 'axe';
        animHidden.prevShovelSelected = hType === 'shovel';
        animHidden.prevSwordId = hType === 'sword' ? hiddenBlk : 0;
        animHidden.prevPickaxeId = hType === 'pickaxe' ? hiddenBlk : 0;
        animHidden.prevAxeId = hType === 'axe' ? hiddenBlk : 0;
        animHidden.prevShovelId = hType === 'shovel' ? hiddenBlk : 0;
        animHidden.prevSwordTrigger = props.swordUnsheatheTrigger ?? 0;
        animHidden.bowStage = 'idle';
        animHidden.bowEquipProgress = 0;
        animHidden.bowReturnProgress = 0;
        animHidden.bowDrawTime = 0;
        animHidden.bowDrawForce = 0;
        animHidden.bowNockTimer = 0;
        animHidden.bowReleaseTimer = 0;
        animHidden.bowReleaseProgress = 0;
        animHidden.bowHasArrow = false;
        animHidden.bowReadyBlend = 0;
        animHidden.bowAimBlend = 0;
        animHidden.isHolsteringBow = false;
        animHidden.bowHolsterTimer = 0;
        animHidden.deferredBowDrawId = 0;
        animHidden.bowReleaseFreezeCaptured = false;
        animHidden.prevBowSelected = isBowItem(hiddenBlk);
        animHidden.prevBowId = isBowItem(hiddenBlk) ? hiddenBlk : 0;
        return;
      }
    }
    const delta = Math.min(rawDelta, 0.05);
    const anim = animState.current;
    const t = props.telemetryRef?.current;
    const playerState = usePlayerStore.getState();
    const settingsState = useSettingsStore.getState();

    // Progressive slow-forming localized blood stains (drain incoming sword hit queue + grow every frame)
    const bloodCtrl = bloodControllerRef.current;
    if (bloodCtrl) {
      if (t && (t.bloodResetCount ?? 0) !== lastBloodResetCountRef.current) {
        lastBloodResetCountRef.current = t.bloodResetCount ?? 0;
        bloodCtrl.reset();
      }
      if (t?.bloodHitsQueue && t.bloodHitsQueue.length > 0) {
        while (t.bloodHitsQueue.length > 0) {
          const evt = t.bloodHitsQueue.shift();
          if (evt) bloodCtrl.addBloodHit(evt);
        }
      }
      bloodCtrl.step(delta);
    }

    const activeFinisherRole = t?.finisherRole ?? 'none';
    const activeFinisherProg = THREE.MathUtils.clamp(t?.finisherProgress ?? 0, 0, 1);
    const activeFinisherVariant = t?.finisherVariant ?? 0;
    const isRagdollActive = Boolean(t?.ragdollActive);
    if (anim.prevFinisherRole === 'attacker' && activeFinisherRole !== 'attacker') {
      anim.smBodyRotY = Math.atan2(Math.sin(anim.smBodyRotY), Math.cos(anim.smBodyRotY));
    }
    anim.prevFinisherRole = activeFinisherRole;

    // Sync 1st-person head mesh visibility without touching any animation state (reveal head when ragdolled!)
    if (headVisualsRef.current) {
      headVisualsRef.current.visible = props.isNpc || isRagdollActive ? true : t?.cameraMode !== '1st';
    }

    // Track real combat hit reactions & hitstop bite
    if (t && (t.hitImpactCount ?? 0) !== anim.lastHitImpactCount) {
      anim.lastHitImpactCount = t.hitImpactCount ?? 0;
      anim.swordHitTimer = anim.swordHitDuration;
      anim.swordHitStrength = THREE.MathUtils.clamp(t.hitImpactStrength ?? 1.0, 0.5, 1.3);
      anim.swordHitstopTimer = 0.038 * anim.swordHitStrength;
    }
    if (anim.swordHitTimer > 0) {
      anim.swordHitTimer = Math.max(0, anim.swordHitTimer - delta);
    }

    // Track shield block impact recoil & sword-vs-sword parry clash triggers
    if (t && (t.blockImpactCount ?? 0) !== anim.lastBlockImpactCount) {
      anim.lastBlockImpactCount = t.blockImpactCount ?? 0;
      anim.blockImpactTimer = anim.blockImpactDuration;
    }
    if (anim.blockImpactTimer > 0) {
      anim.blockImpactTimer = Math.max(0, anim.blockImpactTimer - delta);
    }

    if (t && (t.parryTriggerCount ?? 0) !== anim.lastParryTriggerCount) {
      anim.lastParryTriggerCount = t.parryTriggerCount ?? 0;
      anim.isParryingSword = true;
      anim.parryTimer = anim.parryDuration;
      anim.parrySide = anim.lastParryTriggerCount % 2 === 0 ? 1 : -1;
      anim.isSwinging = false;
      anim.swingProgress = 0;
      anim.swordQueuedCombo = false;
    }
    if (anim.isParryingSword) {
      anim.parryTimer = Math.max(0, anim.parryTimer - delta);
      if (t) {
        t.parryProgress = 1 - anim.parryTimer / anim.parryDuration;
      }
      if (anim.parryTimer <= 0) {
        anim.isParryingSword = false;
        if (t) t.parryProgress = 0;
      }
    } else if (t) {
      t.parryProgress = 0;
    }

    const isRollType = (d: DodgeAnimType) =>
      d === 'roll_front' || d === 'roll_back' || d === 'roll_left' || d === 'roll_right';

    // Track separated 4-direction dodges, 4-direction rolls & dodge counter-attack transitions cleanly
    const activeDodgeType: DodgeAnimType = t?.dodgeType ?? 'none';
    if (t && (t.dodgeTriggerCount ?? 0) !== anim.lastDodgeCount) {
      anim.lastDodgeCount = t.dodgeTriggerCount ?? 0;
      if (activeDodgeType !== 'none') {
        anim.isSwinging = false;
        anim.swingProgress = 0;
        anim.swordQueuedCombo = false;
      }
    }
    if (isRollType(anim.dodgeType) && !isRollType(activeDodgeType)) {
      anim.smBodyRotX = Math.atan2(Math.sin(anim.smBodyRotX), Math.cos(anim.smBodyRotX));
      anim.smBodyRotZ = Math.atan2(Math.sin(anim.smBodyRotZ), Math.cos(anim.smBodyRotZ));
    }
    anim.prevDodgeType = anim.dodgeType;
    anim.dodgeType = activeDodgeType;
    anim.dodgeBlend = THREE.MathUtils.damp(
      anim.dodgeBlend,
      activeDodgeType !== 'none' ? 1.0 : 0.0,
      activeDodgeType !== 'none' ? 36.0 : 20.0,
      delta
    );

    const activeCounterDir: CounterAttackDir = t?.counterAttackDir ?? 'none';
    if (t && (t.counterAttackTriggerCount ?? 0) !== anim.lastCounterCount) {
      anim.lastCounterCount = t.counterAttackTriggerCount ?? 0;
      if (activeCounterDir !== 'none') {
        anim.isSwinging = false;
        anim.swingProgress = 0;
        anim.swordQueuedCombo = false;
      }
    }
    anim.counterAttackDir = activeCounterDir;
    if (activeCounterDir !== 'none' && t?.counterAttackHandMode) {
      anim.counterHandMode = t.counterAttackHandMode;
    }
    anim.counterAttackBlend = THREE.MathUtils.damp(
      anim.counterAttackBlend,
      activeCounterDir !== 'none' ? 1.0 : 0.0,
      activeCounterDir !== 'none' ? 42.0 : 18.0,
      delta
    );

    const activeKickNow = Boolean(t?.kickActive);
    if (t && (t.kickTriggerCount ?? 0) !== anim.lastKickCount) {
      anim.lastKickCount = t.kickTriggerCount ?? 0;
      if (activeKickNow) {
        anim.isSwinging = false;
        anim.swingProgress = 0;
        anim.swordQueuedCombo = false;
      }
    }
    if (activeKickNow && t?.kickComboIndex !== undefined) {
      anim.kickComboIndex = t.kickComboIndex;
    }
    anim.kickBlend = THREE.MathUtils.damp(
      anim.kickBlend,
      activeKickNow ? 1.0 : 0.0,
      activeKickNow ? 44.0 : 20.0,
      delta
    );

    const currentBlockIdPre = props.selectedBlock ?? 0;
    const currentToolPre = currentBlockIdPre > 0 && isToolItem(currentBlockIdPre) ? getToolDef(currentBlockIdPre) : null;
    const currentToolTypePre = currentToolPre?.type ?? 'none';
    const isUnarmedCombatReadyPre = currentToolTypePre === 'none' && currentBlockIdPre <= 0;

    if (anim.swordComboResetTimer > 0 && !anim.isSwinging) {
      anim.swordComboResetTimer = Math.max(0, anim.swordComboResetTimer - delta);
      if (anim.swordComboResetTimer === 0) {
        anim.swordComboIndex = 0;
      }
    }
    if (anim.punchComboResetTimer > 0 && !anim.isSwinging) {
      anim.punchComboResetTimer = Math.max(0, anim.punchComboResetTimer - delta);
      if (anim.punchComboResetTimer === 0) {
        anim.punchComboIndex = 0;
      }
    }
    if (t?.inCombat && isUnarmedCombatReadyPre) {
      anim.brawlerStanceTimer = Math.max(anim.brawlerStanceTimer, 0.55);
    } else if (anim.brawlerStanceTimer > 0 && !(anim.isSwinging && anim.currentSwingToolType === 'none' && anim.punchSwingIsCombat)) {
      anim.brawlerStanceTimer = Math.max(0, anim.brawlerStanceTimer - delta);
    }

    const triggerPre = props.swordUnsheatheTrigger ?? 0;
    const isSwordPre = currentToolTypePre === 'sword';
    const isPickPre = currentToolTypePre === 'pickaxe';
    const isAxePre = currentToolTypePre === 'axe';
    const isShovelPre = currentToolTypePre === 'shovel';
    const startingTransitionThisFrame =
      (isSwordPre && (!anim.prevSwordSelected || triggerPre !== anim.prevSwordTrigger || (anim.prevSwordId > 0 && currentBlockIdPre !== anim.prevSwordId))) ||
      (!isSwordPre && anim.prevSwordSelected) ||
      (isPickPre && (!anim.prevPickaxeSelected || (anim.prevPickaxeId > 0 && currentBlockIdPre !== anim.prevPickaxeId))) ||
      (!isPickPre && anim.prevPickaxeSelected) ||
      (isAxePre && (!anim.prevAxeSelected || (anim.prevAxeId > 0 && currentBlockIdPre !== anim.prevAxeId))) ||
      (!isAxePre && anim.prevAxeSelected) ||
      (isShovelPre && (!anim.prevShovelSelected || (anim.prevShovelId > 0 && currentBlockIdPre !== anim.prevShovelId))) ||
      (!isShovelPre && anim.prevShovelSelected);
    const anyToolTransitioningPre =
      startingTransitionThisFrame ||
      anim.isUnsheathingSword ||
      anim.isSheathingSword ||
      anim.deferredSwordDrawId > 0 ||
      anim.isDrawingPickaxe ||
      anim.isHolsteringPickaxe ||
      anim.deferredPickaxeDrawId > 0 ||
      anim.isDrawingAxe ||
      anim.isHolsteringAxe ||
      anim.deferredAxeDrawId > 0 ||
      anim.isDrawingShovel ||
      anim.isHolsteringShovel ||
      anim.deferredShovelDrawId > 0;
    if (startingTransitionThisFrame) {
      anim.isSwinging = false;
      anim.swingProgress = 0;
      anim.swordQueuedCombo = false;
      anim.punchQueuedCombo = false;
    }

    if (t && t.swingTriggerCount !== anim.lastSwingCount) {
      anim.lastSwingCount = t.swingTriggerCount;
      if (!anyToolTransitioningPre) {
        const canRestartSwing =
          !anim.isSwinging ||
          (anim.currentSwingToolType === 'pickaxe'
            ? anim.swingProgress >= 0.84
            : anim.currentSwingToolType === 'axe'
            ? anim.swingProgress >= 0.82
            : anim.currentSwingToolType === 'shovel'
            ? anim.swingProgress >= 0.88
            : anim.currentSwingToolType === 'sword'
            ? anim.swingProgress >= 0.54
            : anim.punchSwingIsCombat
            ? anim.swingProgress >= 0.48
            : true);
        if (currentToolTypePre === 'pickaxe') {
          anim.pickaxeTwoHandTimer = 6.0;
        }
        if (currentToolTypePre === 'shovel') {
          anim.shovelTwoHandTimer = 6.0;
        }
        if (canRestartSwing) {
          if (currentToolTypePre === 'sword') {
            if (anim.isSwinging || anim.swordComboResetTimer > 0) {
              anim.swordComboIndex = ((anim.swordComboIndex + 1) % 3) as 0 | 1 | 2;
            } else {
              anim.swordComboIndex = 0;
            }
            anim.swordComboResetTimer = 1.12;
            anim.swordQueuedCombo = false;
            anim.swordSwingSoundPlayed = false;
            anim.punchSwingIsCombat = false;
          } else if (isUnarmedCombatReadyPre) {
            if (anim.isSwinging || anim.punchComboResetTimer > 0) {
              anim.punchComboIndex = ((anim.punchComboIndex + 1) % 4) as 0 | 1 | 2 | 3;
            } else {
              anim.punchComboIndex = 0;
            }
            anim.punchComboResetTimer = 1.18;
            anim.punchQueuedCombo = false;
            anim.punchSoundPlayed = false;
            anim.punchSwingIsCombat = true;
            anim.brawlerStanceTimer = 3.2;
          } else {
            anim.swordComboIndex = 0;
            anim.punchSwingIsCombat = false;
          }
          anim.currentSwingToolType = currentToolTypePre;
          anim.isSwinging = true;
          anim.swingProgress = 0;
          anim.swordApexPulseDone = false;
        } else if (currentToolTypePre === 'sword' && anim.isSwinging && anim.swingProgress >= 0.12) {
          anim.swordQueuedCombo = true;
        } else if (isUnarmedCombatReadyPre && anim.isSwinging && anim.punchSwingIsCombat && anim.swingProgress >= 0.14) {
          anim.punchQueuedCombo = true;
        }
      }
    }
    if (anim.isSwinging) {
      let swingDelta = delta;
      if (
        (anim.currentSwingToolType === 'sword' || (anim.currentSwingToolType === 'none' && anim.punchSwingIsCombat)) &&
        anim.swordHitstopTimer > 0
      ) {
        anim.swordHitstopTimer = Math.max(0, anim.swordHitstopTimer - delta);
        swingDelta = delta * (anim.currentSwingToolType === 'sword' ? 0.18 : 0.22);
      }
      const swingRate =
        anim.currentSwingToolType === 'sword'
          ? (anim.swordComboIndex === 2 ? 1.34 : anim.swordComboIndex === 1 ? 1.72 : 1.66)
          : anim.currentSwingToolType === 'pickaxe'
          ? 1.54
          : anim.currentSwingToolType === 'axe'
          ? 1.65
          : anim.currentSwingToolType === 'shovel'
          ? 0.78
          : anim.punchSwingIsCombat
          ? (anim.punchComboIndex === 0
              ? 2.38
              : anim.punchComboIndex === 1
              ? 1.92
              : anim.punchComboIndex === 2
              ? 1.88
              : 1.76)
          : 4.20;
      anim.swingProgress += swingDelta * swingRate;
      if (
        anim.currentSwingToolType === 'sword' &&
        !anim.swordApexPulseDone &&
        anim.swingProgress >= (anim.swordComboIndex === 2 ? 0.60 : 0.54)
      ) {
        anim.swordApexPulseDone = true;
        if (anim.swordHitTimer <= 0.02) {
          anim.swordHitTimer = 0.18;
          anim.swordHitStrength = anim.swordComboIndex === 2 ? 0.58 : 0.44;
        }
      }
      if (
        anim.currentSwingToolType === 'none' &&
        anim.punchSwingIsCombat &&
        !anim.punchSoundPlayed &&
        anim.swingProgress >= (anim.punchComboIndex === 0 ? 0.14 : 0.18)
      ) {
        anim.punchSoundPlayed = true;
        if (!props.isNpc) {
          SoundEngine.playUnarmedPunchWhooshSound(
            anim.punchComboIndex,
            anim.punchComboIndex === 0 ? 0.64 : 0.78
          );
        }
      }
      if (
        anim.currentSwingToolType === 'sword' &&
        anim.swordQueuedCombo &&
        anim.swingProgress >= 0.56 &&
        currentToolTypePre === 'sword'
      ) {
        anim.swordQueuedCombo = false;
        anim.swordSwingSoundPlayed = false;
        anim.swordApexPulseDone = false;
        anim.swordComboIndex = ((anim.swordComboIndex + 1) % 3) as 0 | 1 | 2;
        anim.swordComboResetTimer = 1.12;
        anim.swingProgress = 0.04;
      } else if (
        anim.currentSwingToolType === 'none' &&
        anim.punchSwingIsCombat &&
        anim.punchQueuedCombo &&
        anim.swingProgress >= 0.50 &&
        isUnarmedCombatReadyPre
      ) {
        anim.punchQueuedCombo = false;
        anim.punchSoundPlayed = false;
        anim.punchComboIndex = ((anim.punchComboIndex + 1) % 4) as 0 | 1 | 2 | 3;
        anim.punchComboResetTimer = 1.18;
        anim.brawlerStanceTimer = 3.2;
        anim.swingProgress = 0.04;
      } else if (anim.swingProgress >= 1.0) {
        anim.swingProgress = 0;
        anim.isSwinging = false;
        if (anim.currentSwingToolType === 'sword') {
          anim.swordComboResetTimer = 0.96;
          anim.swordQueuedCombo = false;
          anim.swordSwingSoundPlayed = false;
          anim.swordApexPulseDone = false;
        } else if (anim.currentSwingToolType === 'none' && anim.punchSwingIsCombat) {
          anim.punchComboResetTimer = 0.95;
          anim.punchQueuedCombo = false;
          anim.punchSoundPlayed = false;
          anim.punchSwingIsCombat = false;
        }
      }
    }

    const elapsed = state.clock.getElapsedTime();
    if (!props.isNpc) {
      bridge.update(delta, elapsed);
    }
    const useAmbientMenuIdle = Boolean(props.menuAmbientIdle) && !props.isMoving;
    const ambientSample = useAmbientMenuIdle
      ? sampleMenuAmbientIdle(elapsed, menuAmbientSampleRef.current)
      : null;

    // Torch & Held Fire animations
    if (torchFlameRef.current) {
      const flickerY = 1.28 + Math.sin(elapsed * 14.0) * 0.14 + Math.cos(elapsed * 21.0) * 0.07;
      const swayX = Math.sin(elapsed * 11.0) * 0.08;
      const swayZ = Math.cos(elapsed * 12.5) * 0.08;
      torchFlameRef.current.scale.set(1.22 + swayX * 0.3, flickerY, 1.22 + swayZ * 0.3);
      torchFlameRef.current.rotation.set(swayZ, elapsed * 1.5, swayX);
    }
    if (heldFireRef.current) {
      const flickerY = 1.38 + Math.sin(elapsed * 13.0) * 0.16 + Math.cos(elapsed * 19.0) * 0.09;
      const swayX = Math.sin(elapsed * 10.5) * 0.09;
      const swayZ = Math.cos(elapsed * 11.8) * 0.09;
      heldFireRef.current.scale.set(1.34 + swayX * 0.35, flickerY, 1.34 + swayZ * 0.35);
      heldFireRef.current.rotation.set(swayZ, elapsed * 1.2, swayX);
    }

    // Determine effective movement/pose state (supports both live gameplay & Studio preview poses)
    const isPreviewWalk = props.previewPose === 'walk' || props.previewPose === 'run';
    const isPreviewRun = props.previewPose === 'run';
    const isPreviewMount = props.previewPose === 'mount';
    const isPreviewPetting = props.previewPose === 'petting';

    const isProneEffective = Boolean(t?.isProne);
    const isWallCoverEffective = Boolean(t?.isWallCover) && !isProneEffective;
    const isCrouchEffective =
      !isProneEffective && (t ? Boolean(t.isCrouching) : Boolean(props.isCrouching));
    const targetCrouch = isCrouchEffective ? 1 : 0;
    const isMovingEffective = Boolean(props.isMoving) || Boolean(t?.isMoving) || isPreviewWalk;
    const targetMove = isMovingEffective ? 1 : 0;

    anim.crouchEase = THREE.MathUtils.damp(
      anim.crouchEase,
      targetCrouch,
      targetCrouch > anim.crouchEase ? 14.5 : 15.5,
      delta
    );
    anim.crouchLerp = THREE.MathUtils.damp(
      anim.crouchLerp,
      anim.crouchEase,
      anim.crouchEase > anim.crouchLerp ? 15.0 : 16.0,
      delta
    );
    anim.moveEase = THREE.MathUtils.damp(
      anim.moveEase,
      targetMove,
      targetMove > anim.moveEase ? 18.5 : 14.0,
      delta
    );
    anim.moveLerp = THREE.MathUtils.damp(
      anim.moveLerp,
      anim.moveEase,
      anim.moveEase > anim.moveLerp ? 19.0 : 15.0,
      delta
    );
    const proneHoldForGetup = t?.proneGetupActive
      ? rampDown01(0.14, 0.34, t.proneGetupProgress ?? 0)
      : 0;
    const targetProneFlag = Math.max(isProneEffective ? 1 : 0, proneHoldForGetup);
    anim.proneEase = THREE.MathUtils.damp(
      anim.proneEase,
      targetProneFlag,
      targetProneFlag > anim.proneEase ? 11.5 : 13.5,
      delta
    );
    anim.proneLerp = THREE.MathUtils.damp(
      anim.proneLerp,
      anim.proneEase,
      anim.proneEase > anim.proneLerp ? 12.0 : 14.0,
      delta
    );
    const enteredProneFromMove =
      isProneEffective && !anim.wasProneLastFrame && isMovingEffective && !t?.dolphinDiveActive;
    if (enteredProneFromMove) {
      // Align crawl limb cycle to live upright stride polarity for a seamless moving drop
      anim.proneMoveTime = anim.walkTime;
    }
    const proneEntryTelemetryActive = Boolean(t?.proneEntryActive);
    if (proneEntryTelemetryActive) {
      anim.lastProneEntryProg = THREE.MathUtils.clamp(t?.proneEntryProgress ?? 0, 0, 1);
      anim.lastProneEntrySpeedNorm = THREE.MathUtils.clamp(t?.proneEntrySpeedNorm ?? 0, 0, 1.2);
    } else if (enteredProneFromMove) {
      anim.lastProneEntryProg = 0;
      anim.lastProneEntrySpeedNorm = THREE.MathUtils.clamp(
        anim.moveLerp * (0.32 + 0.68 * anim.sprintLerp),
        0,
        1.0
      );
    }
    anim.proneEntrySmooth = THREE.MathUtils.damp(
      anim.proneEntrySmooth,
      proneEntryTelemetryActive ? 1 : 0,
      proneEntryTelemetryActive ? 22.0 : 9.5,
      delta
    );
    if (!proneEntryTelemetryActive && anim.proneEntrySmooth < 0.01) {
      anim.lastProneEntryProg = 0;
      anim.lastProneEntrySpeedNorm = 0;
    }
    anim.wasProneLastFrame = isProneEffective;

    const targetCoverFlag = isWallCoverEffective ? 1 : 0;
    anim.coverEase = THREE.MathUtils.damp(
      anim.coverEase,
      targetCoverFlag,
      targetCoverFlag > anim.coverEase ? 14.0 : 14.5,
      delta
    );
    anim.coverLerp = THREE.MathUtils.damp(
      anim.coverLerp,
      anim.coverEase,
      anim.coverEase > anim.coverLerp ? 14.5 : 15.0,
      delta
    );
    const targetPeekDir = isWallCoverEffective ? (t?.wallPeekDir ?? 0) : 0;
    anim.coverPeekSmooth = THREE.MathUtils.damp(anim.coverPeekSmooth, targetPeekDir, 10.5, delta);
    if (anim.coverLerp > 0.1) {
      anim.coverGlanceTime += delta;
    }
    if (anim.proneLerp > 0.05) {
      const slideCadenceBoost = 1 + anim.proneEntrySmooth * anim.lastProneEntrySpeedNorm * 0.42;
      if (isMovingEffective || anim.moveLerp > 0.08) {
        anim.proneMoveTime += delta * 5.0 * slideCadenceBoost * (0.28 + 0.72 * anim.moveLerp);
      } else {
        const neutralPronePhase = Math.round(anim.proneMoveTime / Math.PI) * Math.PI;
        anim.proneMoveTime = THREE.MathUtils.damp(anim.proneMoveTime, neutralPronePhase, 6.0, delta);
      }
    }
    const targetDiveFlag = Boolean(t?.dolphinDiveActive) ? 1 : 0;
    if (targetDiveFlag > 0.5) {
      anim.lastDolphinDiveProg = THREE.MathUtils.clamp(t?.dolphinDiveProgress ?? 0, 0, 1);
    }
    anim.dolphinDiveLerp = THREE.MathUtils.damp(
      anim.dolphinDiveLerp,
      targetDiveFlag,
      targetDiveFlag > 0.5 ? 20.0 : 12.0,
      delta
    );
    if (targetDiveFlag < 0.5 && anim.dolphinDiveLerp < 0.01) {
      anim.lastDolphinDiveProg = 0;
    }
    const targetProneGetupFlag = Boolean(t?.proneGetupActive) ? 1 : 0;
    if (targetProneGetupFlag > 0.5) {
      anim.lastProneGetupProg = THREE.MathUtils.clamp(t?.proneGetupProgress ?? 0, 0, 1);
      anim.lastProneGetupToCrouch = Boolean(t?.proneGetupToCrouch);
    }
    anim.proneGetupLerp = THREE.MathUtils.damp(
      anim.proneGetupLerp,
      targetProneGetupFlag,
      targetProneGetupFlag > 0.5 ? 22.0 : 13.0,
      delta
    );
    if (targetProneGetupFlag < 0.5 && anim.proneGetupLerp < 0.01) {
      anim.lastProneGetupProg = 0;
    }
    const rawWallKnock = THREE.MathUtils.clamp(t?.wallKnockProgress ?? 0, 0, 1);
    const wallKnockActiveNow = rawWallKnock > 0 && rawWallKnock < 1;
    if (wallKnockActiveNow) {
      anim.lastWallKnockProg = rawWallKnock;
    }
    anim.wallKnockLerp = THREE.MathUtils.damp(
      anim.wallKnockLerp,
      wallKnockActiveNow ? 1 : 0,
      wallKnockActiveNow ? 26.0 : 14.0,
      delta
    );
    if (!wallKnockActiveNow && anim.wallKnockLerp < 0.01) {
      anim.lastWallKnockProg = 0;
    }
    const rawDecoyThrow = THREE.MathUtils.clamp(t?.decoyThrowProgress ?? 0, 0, 1);
    const decoyThrowActiveNow = rawDecoyThrow > 0 && rawDecoyThrow < 1;
    if (decoyThrowActiveNow) {
      anim.lastDecoyThrowProg = rawDecoyThrow;
    }
    anim.decoyThrowLerp = THREE.MathUtils.damp(
      anim.decoyThrowLerp,
      decoyThrowActiveNow ? 1 : 0,
      decoyThrowActiveNow ? 28.0 : 14.0,
      delta
    );
    if (!decoyThrowActiveNow && anim.decoyThrowLerp < 0.01) {
      anim.lastDecoyThrowProg = 0;
    }
    const cqcActionActiveNow = Boolean(t?.cqcActionActive);
    if (cqcActionActiveNow) {
      anim.lastCqcActionProg = THREE.MathUtils.clamp(t?.cqcActionProgress ?? 0.5, 0, 1);
    }
    anim.cqcActionLerp = THREE.MathUtils.damp(
      anim.cqcActionLerp,
      cqcActionActiveNow ? 1 : 0,
      cqcActionActiveNow ? 26.0 : 14.0,
      delta
    );
    if (!cqcActionActiveNow && anim.cqcActionLerp < 0.01) {
      anim.lastCqcActionProg = 0;
    }
    anim.unconsciousLerp = THREE.MathUtils.damp(
      anim.unconsciousLerp,
      Boolean(t?.isUnconscious) ? 1 : 0,
      Boolean(t?.isUnconscious) ? 11.0 : 9.0,
      delta
    );
    anim.heldUpLerp = THREE.MathUtils.damp(
      anim.heldUpLerp,
      Boolean(t?.isHeldUp) ? 1 : 0,
      Boolean(t?.isHeldUp) ? 16.0 : 12.0,
      delta
    );

    const isToolBusyPre =
      anim.isUnsheathingSword ||
      anim.isSheathingSword ||
      anim.deferredSwordDrawId > 0 ||
      anim.isDrawingPickaxe ||
      anim.isHolsteringPickaxe ||
      anim.deferredPickaxeDrawId > 0 ||
      anim.isDrawingAxe ||
      anim.isHolsteringAxe ||
      anim.deferredAxeDrawId > 0 ||
      anim.isDrawingShovel ||
      anim.isHolsteringShovel ||
      anim.deferredShovelDrawId > 0 ||
      anim.isHolsteringBow ||
      anim.deferredBowDrawId > 0 ||
      anim.bowStage === 'equipping' ||
      anim.bowStage === 'nock' ||
      anim.bowStage === 'return_arrow';
    const isGroundedPre = t ? t.onGround : true;
    const inSwimOrDivePre = Boolean(t?.isSwimmableWater) || Boolean(t?.waterDiveActive);
    const isMountedPre = Boolean(t?.isMountedOnHorse) || isPreviewMount;
    const isSeatedPre = !props.isNpc && !props.appearanceOverride && Boolean(playerState.seatedFurniture);
    const isFlyingPre = Boolean(t?.isFlying);
    const isIdleFidgetEligible =
      !useAmbientMenuIdle &&
      (!props.previewPose || props.previewPose === 'idle') &&
      isGroundedPre &&
      !inSwimOrDivePre &&
      anim.swimLerp < 0.05 &&
      anim.diveLerp < 0.05 &&
      !isMountedPre &&
      !isSeatedPre &&
      !isFlyingPre &&
      !isMovingEffective &&
      anim.moveLerp < 0.04 &&
      !isCrouchEffective &&
      anim.crouchLerp < 0.05 &&
      !isProneEffective &&
      anim.proneLerp < 0.05 &&
      !isWallCoverEffective &&
      anim.coverLerp < 0.05 &&
      !anim.isSwinging &&
      !anim.isParryingSword &&
      anim.dodgeBlend < 0.02 &&
      anim.counterAttackBlend < 0.02 &&
      anim.kickBlend < 0.02 &&
      anim.turnBlend < 0.05 &&
      anim.dolphinDiveLerp < 0.02 &&
      anim.proneGetupLerp < 0.02 &&
      anim.wallKnockLerp < 0.02 &&
      anim.decoyThrowLerp < 0.02 &&
      anim.cqcActionLerp < 0.02 &&
      anim.unconsciousLerp < 0.02 &&
      anim.heldUpLerp < 0.02 &&
      activeFinisherRole === 'none' &&
      !isRagdollActive &&
      !t?.isBlocking &&
      !t?.inCombat &&
      anim.brawlerStanceBlend < 0.05 &&
      anim.combatStanceLegBlend < 0.05 &&
      !isToolBusyPre &&
      anim.jumpLerp < 0.05 &&
      anim.controlledFallLerp < 0.05 &&
      anim.desperateFallLerp < 0.05 &&
      anim.landingLerp < 0.05 &&
      anim.stopBrakeLerp < 0.05 &&
      anim.mountPoseLerp < 0.05 &&
      anim.seatPoseLerp < 0.05 &&
      (anim.bowStage === 'idle' || anim.bowStage === 'ready') &&
      anim.bowAimBlend < 0.04;
    const idleLegLenScale = getBodyHeightProfile(cfg.bodyHeight).limbLengthMult;
    const selBlockIdPre = props.selectedBlock ?? 0;
    const idleHolsters = idleHolsterStateRef.current;
    const swordIdPre = activeEquippedTools?.sword ?? 0;
    const pickIdPre = activeEquippedTools?.pickaxe ?? 0;
    const axeIdPre = activeEquippedTools?.axe ?? 0;
    const shovelIdPre = activeEquippedTools?.shovel ?? 0;
    idleHolsters.hasSheathedSword =
      (activeEquippedHolsters?.sword ?? 0) > 0 && swordIdPre > 0 && selBlockIdPre !== swordIdPre;
    idleHolsters.hasSheathedPickaxe =
      (activeEquippedHolsters?.pickaxe ?? 0) > 0 && pickIdPre > 0 && selBlockIdPre !== pickIdPre;
    idleHolsters.hasSheathedAxe =
      (activeEquippedHolsters?.axe ?? 0) > 0 && axeIdPre > 0 && selBlockIdPre !== axeIdPre;
    idleHolsters.hasSheathedShovel =
      (activeEquippedHolsters?.shovel ?? 0) > 0 && shovelIdPre > 0 && selBlockIdPre !== shovelIdPre;
    const idleFidgetSample = idleFidgetSampleRef.current;
    const isIdleFidgetActive = stepIdleFidget(
      idleFidgetRuntimeRef.current,
      delta,
      isIdleFidgetEligible,
      selBlockIdPre > 0,
      hasRoundShield,
      idleLegLenScale,
      idleFidgetSample,
      Math.random,
      idleHolsters
    );

    const rawLocalFwd = isPreviewWalk ? 1 : (t?.localMoveZ ?? 1);
    const rawLocalRight = isPreviewWalk ? 0 : (t?.localMoveX ?? 0);
    if (isMovingEffective) {
      anim.moveAxisFwd = THREE.MathUtils.damp(anim.moveAxisFwd, rawLocalFwd, 18.0, delta);
      anim.moveAxisRight = THREE.MathUtils.damp(anim.moveAxisRight, rawLocalRight, 18.0, delta);
    } else if (anim.moveLerp < 0.04) {
      anim.moveAxisFwd = THREE.MathUtils.damp(anim.moveAxisFwd, 1, 9.0, delta);
      anim.moveAxisRight = THREE.MathUtils.damp(anim.moveAxisRight, 0, 9.0, delta);
    }
    const rawFwdW = Math.max(0, anim.moveAxisFwd);
    const rawBackW = Math.max(0, -anim.moveAxisFwd);
    const rawRightW = Math.max(0, anim.moveAxisRight);
    const rawLeftW = Math.max(0, -anim.moveAxisRight);
    const dirWeightSum = rawFwdW + rawBackW + rawRightW + rawLeftW;
    const wFwd = dirWeightSum > 0.001 ? rawFwdW / dirWeightSum : 1;
    const wBack = dirWeightSum > 0.001 ? rawBackW / dirWeightSum : 0;
    const wRight = dirWeightSum > 0.001 ? rawRightW / dirWeightSum : 0;
    const wLeft = dirWeightSum > 0.001 ? rawLeftW / dirWeightSum : 0;
    const wSide = wLeft + wRight;
    const diagFwd = Math.min(wFwd, wSide) * 2.0;
    const diagBack = Math.min(wBack, wSide) * 2.0;
    const sideDirSign = wLeft - wRight; // +1 = Left (+X), -1 = Right (-X)

    const breathOffset = Math.sin(elapsed * 2.2) * 0.012 * (1 - anim.moveLerp * 0.6);

    // =========================================================================
    // DYNAMIC GAME-DRIVEN FACIAL EXPRESSION EVALUATION & ANIMATION
    // =========================================================================
    const isAggressiveKickNow = Boolean(t?.kickActive) || anim.kickBlend > 0.05;
    const isCombatSwingNow =
      anim.isSwinging &&
      (anim.currentSwingToolType === 'sword' ||
        (anim.currentSwingToolType === 'none' && anim.punchSwingIsCombat));
    const isAggressiveStrike =
      isAggressiveKickNow ||
      anim.counterAttackBlend > 0.05 ||
      anim.counterAttackDir !== 'none' ||
      isCombatSwingNow ||
      anim.isParryingSword ||
      activeFinisherRole === 'attacker';

    if (isAggressiveStrike) {
      anim.battleExprTimer = Math.max(anim.battleExprTimer, 4.5);
    } else if (t?.inCombat || anim.shieldBlockBlend > 0.25 || anim.brawlerStanceTimer > 0.1) {
      anim.battleExprTimer = Math.max(anim.battleExprTimer, 1.8);
    } else if (anim.battleExprTimer > 0) {
      anim.battleExprTimer = Math.max(0, anim.battleExprTimer - delta);
    }

    const activeMode: FacialExpressionId = props.expressionOverride || cfg.expressionMode || 'auto';
    let targetExpr: ActiveExpressionState = 'neutral';

    if (activeMode !== 'auto') {
      targetExpr = activeMode;
    } else if (props.isNpc) {
      const npcFallVy = t?.vel?.y ?? 0;
      if (t?.isUnconscious) {
        targetExpr = 'exhausted_intense';
      } else if (t?.isHeldUp) {
        targetExpr = 'scared_intense';
      } else if (t?.activeExpression && t.activeExpression !== 'auto') {
        targetExpr = t.activeExpression as ActiveExpressionState;
      } else if (npcFallVy < -10.5) {
        targetExpr = 'scared';
      } else if (isAggressiveStrike) {
        targetExpr = 'angry_intense';
      } else if (anim.shieldBlockBlend > 0.30 || t?.inCombat || anim.battleExprTimer > 0) {
        targetExpr = 'angry';
      } else {
        targetExpr = 'neutral';
      }
    } else {
      const nowMs = Date.now();
      const timeSinceDamage = nowMs - playerState.lastDamageTime;
      const acuteDamageFlinch = timeSinceDamage < 550;
      const moderateDamage = timeSinceDamage < 1400 || playerState.playerHealth <= 7;
      const mildHurt = settingsState.gameMode === 'survival' && playerState.playerHealth <= 10;

      const fallVy = t?.vel?.y ?? 0;
      const isFallingVeryFast = fallVy < -13.5;
      const isFallingFast = fallVy < -10.5;

      const isStaminaDepleted =
        Boolean(t?.isStaminaDepleted) ||
        (!props.appearanceOverride && playerState.isPlayerStaminaDepleted);

      const isCriticalAirOrStarving =
        (playerState.isUnderwater && playerState.playerAir < 5) ||
        (settingsState.gameMode === 'survival' && playerState.playerHunger <= 2);
      const isLowAirOrStarving =
        (playerState.isUnderwater && playerState.playerAir < 10) ||
        (settingsState.gameMode === 'survival' && playerState.playerHunger <= 4);

      const isInBattleSustained =
        Boolean(t?.inCombat) ||
        anim.brawlerStanceTimer > 0.05 ||
        anim.shieldBlockBlend > 0.25 ||
        anim.battleExprTimer > 0 ||
        nowMs - playerState.lastAnimalHitTime < 4500;

      const isActiveMining =
        (anim.isSwinging && !isCombatSwingNow) || playerState.miningProgress > 0.35;
      const isMining = isActiveMining || playerState.miningProgress > 0.02;

      const isPettingNow = (t?.pettingProgress ?? 0) > 0.15 || isPreviewPetting;
      const isRidingOrGentlePet =
        (t?.pettingProgress ?? 0) > 0.01 ||
        Boolean(t?.isMountedOnHorse) ||
        isPreviewMount;

      if (acuteDamageFlinch) {
        targetExpr = 'hurt_intense';
      } else if (isFallingVeryFast) {
        targetExpr = 'scared_intense';
      } else if (isFallingFast) {
        targetExpr = 'scared';
      } else if (isAggressiveStrike) {
        targetExpr = 'angry_intense';
      } else if (isInBattleSustained) {
        targetExpr =
          settingsState.gameMode === 'survival' && playerState.playerHealth <= 6
            ? 'angry_intense'
            : 'angry';
      } else if (moderateDamage) {
        targetExpr = 'hurt';
      } else if (mildHurt) {
        targetExpr = 'hurt_mild';
      } else if (isStaminaDepleted) {
        targetExpr = Math.sin(elapsed * 3.4) >= 0 ? 'deep_inhale' : 'deep_exhale';
      } else if (isCriticalAirOrStarving) {
        targetExpr = 'exhausted_intense';
      } else if (isLowAirOrStarving) {
        targetExpr = 'exhausted';
      } else if (isActiveMining) {
        targetExpr = 'determined_intense';
      } else if (isMining) {
        targetExpr = 'determined';
      } else if (isPettingNow) {
        targetExpr = 'happy_intense';
      } else if (isRidingOrGentlePet) {
        targetExpr = 'happy';
      } else {
        targetExpr = 'neutral';
      }
    }

    // =========================================================================
    // DYNAMIC FACIAL ANIMATIONS (Natural Blinking Loop & Game-driven Reactions)
    // =========================================================================
    if (!anim.isBlinking) {
      anim.blinkTimer -= delta;
      if (anim.blinkTimer <= 0) {
        anim.isBlinking = true;
        anim.blinkElapsed = 0;
        anim.blinkDuration = 0.20;
      }
    } else {
      anim.blinkElapsed += delta;
      if (anim.blinkElapsed >= anim.blinkDuration) {
        anim.isBlinking = false;
        anim.blinkElapsed = 0;
        // Next blink in 3.0s to 5.2s (with 20% chance of natural double-blink)
        const isDoubleBlink = Math.random() < 0.20;
        anim.blinkTimer = isDoubleBlink ? 0.32 : 3.0 + Math.random() * 2.2;
      }
    }

    let liveBlinkProgress = 0;
    if (t?.isUnconscious) {
      liveBlinkProgress = 1;
    } else if (anim.isBlinking) {
      const halfDur = anim.blinkDuration * 0.5;
      if (anim.blinkElapsed < halfDur) {
        liveBlinkProgress = anim.blinkElapsed / halfDur;
      } else {
        liveBlinkProgress = 1 - (anim.blinkElapsed - halfDur) / halfDur;
      }
    }

    // =========================================================================
    // EYE GAZE TRACKING (Automatic Human Saccades + Gameplay Lead / Manual)
    // =========================================================================
    const gazeMode = props.eyeGazeOverride?.mode || cfg.eyeGazeMode || 'auto';
    let targetGazeX = 0;
    let targetGazeY = 0;

    if (gazeMode === 'manual') {
      targetGazeX = props.eyeGazeOverride ? props.eyeGazeOverride.x : (cfg.eyeGazeX ?? 0);
      targetGazeY = props.eyeGazeOverride ? props.eyeGazeOverride.y : (cfg.eyeGazeY ?? 0);
    } else if (ambientSample) {
      targetGazeX = THREE.MathUtils.clamp(ambientSample.gazeX + Math.sin(elapsed * 0.7) * 0.08, -1, 1);
      targetGazeY = THREE.MathUtils.clamp(ambientSample.gazeY + Math.cos(elapsed * 0.55) * 0.05, -1, 1);
    } else if (!props.isNpc && anim.bowAimBlend > 0.12) {
      // Lock archer eye gaze steadily onto camera crosshair aim direction
      anim.saccadeX = 0;
      anim.saccadeY = 0;
      targetGazeX = THREE.MathUtils.clamp((t?.headYawRelative ?? 0) * 0.85, -0.78, 0.78);
      targetGazeY = THREE.MathUtils.clamp(-(t?.pitch ?? 0) * 0.65, -0.58, 0.58);
    } else {
      anim.saccadeTimer -= delta;
      if (anim.saccadeTimer <= 0) {
        anim.saccadeTimer = 1.4 + Math.random() * 2.5;
        if (Math.random() < 0.44) {
          anim.saccadeX = 0;
          anim.saccadeY = 0;
        } else {
          const angle = Math.random() * Math.PI * 2;
          const mag = 0.35 + Math.random() * 0.55;
          anim.saccadeX = Math.cos(angle) * mag;
          anim.saccadeY = Math.sin(angle) * mag * 0.72;
        }
      }
      const headLeadX = THREE.MathUtils.clamp((t?.headYawRelative ?? 0) * 0.95, -0.72, 0.72);
      const headLeadY = THREE.MathUtils.clamp(-(t?.pitch ?? 0) * 0.65, -0.55, 0.55);
      const fallVy = t?.vel?.y ?? 0;
      const vertSituation = fallVy < -6.5 ? 0.55 : fallVy > 2.2 ? -0.35 : 0;

      targetGazeX = anim.saccadeX * 0.75 + headLeadX;
      targetGazeY = anim.saccadeY * 0.75 + headLeadY + vertSituation;

      if (isIdleFidgetActive && idleFidgetSample.gazeWeight > 0.005) {
        targetGazeX = THREE.MathUtils.lerp(
          targetGazeX,
          idleFidgetSample.gazeX,
          idleFidgetSample.gazeWeight
        );
        targetGazeY = THREE.MathUtils.lerp(
          targetGazeY,
          idleFidgetSample.gazeY,
          idleFidgetSample.gazeWeight
        );
      }
    }

    const rawTargetLen = Math.hypot(targetGazeX, targetGazeY);
    if (rawTargetLen > 1) {
      targetGazeX /= rawTargetLen;
      targetGazeY /= rawTargetLen;
    }

    const gazeSpeed = gazeMode === 'manual' ? 20.0 : 14.0;
    anim.gazeX = THREE.MathUtils.damp(anim.gazeX, targetGazeX, gazeSpeed, delta);
    anim.gazeY = THREE.MathUtils.damp(anim.gazeY, targetGazeY, gazeSpeed, delta);

    const rawQGazeX = Math.round(anim.gazeX * 6) / 6;
    const rawQGazeY = Math.round(anim.gazeY * 6) / 6;
    const qGazeX = Object.is(rawQGazeX, -0) ? 0 : rawQGazeX;
    const qGazeY = Object.is(rawQGazeY, -0) ? 0 : rawQGazeY;

    // Quantize blink into 5 discrete stages for cached texture swapping
    const quantizedBlink = Math.round(liveBlinkProgress * 4) / 4;

    if (faceMeshRef.current) {
      const mat = faceMeshRef.current.material as THREE.MeshStandardMaterial;
      if (mat) {
        if (
          anim.lastStaticFaceSig !== staticFaceSig ||
          anim.lastFaceExpr !== targetExpr ||
          anim.lastFaceBlink !== quantizedBlink ||
          anim.lastFaceGazeX !== qGazeX ||
          anim.lastFaceGazeY !== qGazeY ||
          mat.map !== anim.lastFaceTexture
        ) {
          const expectedTexture = getCharacterFaceCanvasTexture(
            cfg,
            targetExpr,
            quantizedBlink,
            qGazeX,
            qGazeY
          );
          anim.lastStaticFaceSig = staticFaceSig;
          anim.lastFaceExpr = targetExpr;
          anim.lastFaceBlink = quantizedBlink;
          anim.lastFaceGazeX = qGazeX;
          anim.lastFaceGazeY = qGazeY;
          anim.lastFaceTexture = expectedTexture;
          if (mat.map !== expectedTexture) {
            mat.map = expectedTexture;
            mat.needsUpdate = true;
          }
        }
      }
    }

    // Beard & Mustache natural breathing + jaw articulation sync for speech/expressions
    let jawDrop = 0;
    let lipLift = 0;
    if (targetExpr === 'speech_a') {
      jawDrop = -0.016;
      lipLift = 0.004;
    } else if (targetExpr === 'speech_o' || targetExpr === 'speech_kg') {
      jawDrop = -0.012;
    } else if (targetExpr === 'speech_e' || targetExpr === 'speech_tdn') {
      jawDrop = -0.009;
    } else if (targetExpr === 'speech_i' || targetExpr === 'speech_sz' || targetExpr === 'speech_chj') {
      jawDrop = -0.005;
      lipLift = 0.003;
    } else if (targetExpr === 'speech_u' || targetExpr === 'speech_fv') {
      jawDrop = -0.006;
    } else if (targetExpr === 'deep_inhale') {
      jawDrop = -0.011;
    } else if (targetExpr === 'deep_exhale') {
      jawDrop = -0.006;
    } else if (targetExpr === 'surprised_intense' || targetExpr === 'hurt_intense' || targetExpr === 'scared_intense') {
      jawDrop = -0.015;
    } else if (targetExpr === 'angry_intense') {
      jawDrop = -0.004;
    } else if (targetExpr === 'surprised' || targetExpr === 'hurt' || targetExpr === 'happy_intense') {
      jawDrop = -0.009;
    }

    if (beardChinGroupRef.current) {
      const breathMul = targetExpr === 'deep_inhale' || targetExpr === 'deep_exhale' ? 1.8 : 1.0;
      beardChinGroupRef.current.rotation.x = Math.sin(elapsed * (targetExpr === 'deep_inhale' || targetExpr === 'deep_exhale' ? 3.4 : 2.3)) * 0.02 * breathMul + Math.abs(jawDrop) * 2.4;
      beardChinGroupRef.current.position.y = -0.022 + Math.sin(elapsed * (targetExpr === 'deep_inhale' || targetExpr === 'deep_exhale' ? 3.4 : 2.3)) * 0.003 * breathMul + jawDrop;
    }
    if (mustacheGroupRef.current) {
      mustacheGroupRef.current.position.y = -0.035 + Math.sin(elapsed * 2.3) * 0.003 + lipLift;
    }

    // =========================================================================
    // BODY & LIMB SKELETAL KINEMATICS (Actions & Stuff / Fresh Animations)
    // =========================================================================
    const bodyDelta = props.isNpc ? null : bridge.getBoneTransform('body');
    const headDelta = props.isNpc ? null : bridge.getBoneTransform('head');
    const leftArmDelta = props.isNpc ? null : bridge.getBoneTransform('arm_left');
    const rightArmDelta = props.isNpc ? null : bridge.getBoneTransform('arm_right');

    const dirSprintMask = isPreviewWalk
      ? 1.0
      : THREE.MathUtils.clamp(wFwd + diagFwd * 0.5 + wSide * 0.35 * (1 - wBack), 0, 1);
    const rawSprintTierNum: 0 | 1 | 2 =
      isPreviewRun || props.previewPose === 'jump_run'
        ? 2
        : t?.sprintTier === 'fast'
        ? 2
        : t?.sprintTier === 'run'
        ? 1
        : t?.sprintTier === 'walk'
        ? 0
        : t?.isSprinting
        ? 2
        : 0;
    const rawSprintLevel =
      rawSprintTierNum === 2 ? 1.0 : rawSprintTierNum === 1 ? 0.56 : 0.0;
    const targetSprint = rawSprintLevel * dirSprintMask;
    const targetFastSprint = (rawSprintTierNum === 2 ? 1.0 : 0.0) * dirSprintMask;
    anim.sprintEase = THREE.MathUtils.damp(
      anim.sprintEase,
      targetSprint,
      targetSprint > anim.sprintEase ? 16.0 : 12.5,
      delta
    );
    anim.sprintLerp = THREE.MathUtils.damp(
      anim.sprintLerp,
      anim.sprintEase,
      anim.sprintEase > anim.sprintLerp ? 18.0 : 14.5,
      delta
    );
    anim.fastSprintEase = THREE.MathUtils.damp(
      anim.fastSprintEase,
      targetFastSprint,
      targetFastSprint > anim.fastSprintEase ? 17.5 : 13.5,
      delta
    );
    anim.fastSprintLerp = THREE.MathUtils.damp(
      anim.fastSprintLerp,
      anim.fastSprintEase,
      anim.fastSprintEase > anim.fastSprintLerp ? 19.0 : 15.0,
      delta
    );
    const isSprinting = anim.sprintLerp > 0.4;

    const isPreviewJumpStanding = props.previewPose === 'jump_standing';
    const isPreviewJumpWalk = props.previewPose === 'jump_walk';
    const isPreviewJumpRun = props.previewPose === 'jump_run';
    const isPreviewJump = isPreviewJumpStanding || isPreviewJumpWalk || isPreviewJumpRun;

    // Synthetic jump arc for Studio preview jumps so takeoff, apex, safe-landing prep & touchdown play naturally
    let previewJumpCycle = 0;
    let previewInLandingTouch = false;
    let effectiveVertVel = t?.vel?.y ?? 0;
    if (isPreviewJump) {
      previewJumpCycle = (elapsed * 1.08) % 1.0;
      if (previewJumpCycle < 0.88) {
        const u = previewJumpCycle / 0.88;
        effectiveVertVel = (0.45 - u) * 12.0;
      } else {
        effectiveVertVel = 0;
        previewInLandingTouch = true;
      }
      if (anim.prevPreviewJumpCycle < 0.88 && previewJumpCycle >= 0.88) {
        anim.landingDuration = 0.24;
        anim.landingTimer = 0.24;
        anim.landingImpactScale = isPreviewJumpRun ? 0.85 : 0.65;
      }
      anim.prevPreviewJumpCycle = previewJumpCycle;
    } else {
      anim.prevPreviewJumpCycle = 0;
    }

    const isGrounded = t ? t.onGround : true;
    const isGroundedEffective = isPreviewJump ? previewInLandingTouch : isGrounded;
    const vertVel = effectiveVertVel;
    const inSwimOrDiveNow =
      !isPreviewJump && (Boolean(t?.isSwimmableWater) || Boolean(t?.waterDiveActive));
    const isMountedState = Boolean(t?.isMountedOnHorse) || isPreviewMount;
    const isSeatedNow = !props.isNpc && !props.appearanceOverride && Boolean(playerState.seatedFurniture);
    const isFlyingNow = Boolean(t?.isFlying);

    // Track airborne fall distance & ground clearance for basic 4-block vs desperate belly-down fall
    if (!isGroundedEffective && !inSwimOrDiveNow && !isFlyingNow && !isPreviewJump) {
      const curPosY = t?.pos?.y ?? 0;
      if (anim.wasOnGround) {
        anim.fallPeakY = curPosY;
        anim.peakFallDist = 0;
      } else {
        anim.fallPeakY = Math.max(anim.fallPeakY, curPosY);
        anim.peakFallDist = Math.max(anim.peakFallDist, anim.fallPeakY - curPosY);
      }
    } else {
      anim.fallPeakY = t?.pos?.y ?? 0;
      anim.peakFallDist = 0;
    }

    const groundClearanceNow =
      t?.groundClearance !== undefined
        ? t.groundClearance
        : t?.sampleGroundY && t?.pos
          ? Math.max(0, t.pos.y - t.sampleGroundY(t.pos.x, t.pos.z, t.pos.y))
          : anim.airTime > 0.62
            ? 6.0
            : 1.5;
    const fallDistNow = Math.max(t?.fallDistance ?? 0, anim.peakFallDist);
    const totalDropSpan = Math.max(fallDistNow + groundClearanceNow, fallDistNow);
    const canFallAnim =
      !isGroundedEffective &&
      !inSwimOrDiveNow &&
      !isFlyingNow &&
      !isMountedState &&
      !isSeatedNow &&
      !isPreviewJump &&
      !isPreviewPetting &&
      !isPreviewMount &&
      !isRagdollActive &&
      activeFinisherRole === 'none' &&
      anim.dodgeBlend < 0.15;

    if (!canFallAnim) {
      anim.fallMode = 'none';
    } else if (totalDropSpan > 4.85 && (vertVel < 1.0 || anim.airTime > 0.24)) {
      anim.fallMode = 'desperate';
    } else if (
      anim.fallMode !== 'desperate' &&
      totalDropSpan > 2.35 &&
      (vertVel < 0.8 || anim.airTime > 0.22)
    ) {
      anim.fallMode = 'controlled';
    }

    anim.controlledFallLerp = THREE.MathUtils.damp(
      anim.controlledFallLerp,
      anim.fallMode === 'controlled' ? 1.0 : 0.0,
      anim.fallMode === 'controlled' ? 11.0 : 16.0,
      delta
    );
    anim.desperateFallLerp = THREE.MathUtils.damp(
      anim.desperateFallLerp,
      anim.fallMode === 'desperate' ? 1.0 : 0.0,
      anim.fallMode === 'desperate' ? 8.5 : 18.0,
      delta
    );
    if (anim.desperateFallLerp > 0.01) {
      anim.fallFlailPhase += delta * (9.5 + Math.min(4.5, anim.peakFallSpeed * 0.22));
    }

    // Detect jump vs. step-down state transitions smoothly without single-frame snaps
    const isTrueJump =
      !inSwimOrDiveNow &&
      ((isPreviewJump && !previewInLandingTouch) ||
        vertVel > 1.1 ||
        (anim.airTime > 0.18 && groundClearanceNow > 0.9 && !isGroundedEffective));
    const isStepDown =
      !inSwimOrDiveNow &&
      !isGroundedEffective &&
      !isPreviewJump &&
      anim.fallMode === 'none' &&
      !isTrueJump &&
      vertVel <= 0.1 &&
      vertVel > -6.5 &&
      isMovingEffective;

    if (isStepDown) {
      anim.stepDownLerp = THREE.MathUtils.damp(anim.stepDownLerp, 1.0, 14.0, delta);
    } else {
      anim.stepDownLerp = THREE.MathUtils.damp(anim.stepDownLerp, 0.0, 12.5, delta);
    }

    if (inSwimOrDiveNow) {
      anim.isAirborne = false;
      anim.airTime = 0;
      anim.peakFallSpeed = 0;
      anim.jumpLerp = THREE.MathUtils.damp(anim.jumpLerp, 0.0, 15.0, delta);
      anim.landingTimer = 0;
    } else if (!isGroundedEffective && anim.wasOnGround) {
      const isSequentialJump = anim.timeSinceLanding < 0.85 || anim.landingTimer > 0;
      if (isSequentialJump) {
        anim.jumpPushLeg = anim.lastJumpLandLeg;
        anim.jumpLeadLeg = 1 - anim.jumpPushLeg;
      } else if (isMovingEffective || isPreviewJumpWalk || isPreviewJumpRun) {
        const gaitPhase = ((anim.walkTime % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        anim.jumpPushLeg = gaitPhase < Math.PI ? 0 : 1;
        anim.jumpLeadLeg = 1 - anim.jumpPushLeg;
      } else {
        anim.jumpPushLeg = anim.lastJumpLandLeg;
        anim.jumpLeadLeg = 1 - anim.jumpPushLeg;
      }
      anim.isAirborne = true;
      anim.airTime = 0;
      anim.jumpPeakRiseVel = Math.max(5.4, vertVel > 1.0 ? vertVel : 9.0);
      anim.peakFallSpeed = 0;
      anim.jumpType =
        isPreviewJumpRun || anim.sprintLerp > 0.4
          ? 'run'
          : isPreviewJumpWalk || isMovingEffective
            ? 'walk'
            : 'standing';
      // Softly preserve residual jump blend instead of snapping to 0 on sequential jumps
      anim.jumpLerp = Math.min(anim.jumpLerp * 0.45, 0.35);
    } else if (!isGroundedEffective) {
      anim.airTime += delta;
      if (vertVel > anim.jumpPeakRiseVel) {
        anim.jumpPeakRiseVel = vertVel;
      }
      if (vertVel < 0) {
        anim.peakFallSpeed = Math.max(anim.peakFallSpeed, -vertVel);
      }
      if (isTrueJump && anim.fallMode === 'none') {
        anim.jumpLerp = THREE.MathUtils.damp(anim.jumpLerp, 1.0, 20.0, delta);
      } else {
        // Stepping down a block or entering controlled/desperate fall: blend out jump pose smoothly
        anim.jumpLerp = THREE.MathUtils.damp(anim.jumpLerp, 0.0, anim.fallMode === 'desperate' ? 13.0 : 9.5, delta);
      }
    } else {
      const prevAirTime = anim.airTime;
      anim.airTime = 0;
      anim.timeSinceLanding += delta;
      // On ground: blend out jump pose smoothly into landing absorption
      anim.jumpLerp = THREE.MathUtils.damp(anim.jumpLerp, 0.0, 16.5, delta);
      if (!anim.wasOnGround) {
        anim.lastJumpLandLeg = anim.jumpLeadLeg;
        anim.landingLeadLeg = anim.jumpLeadLeg;
        anim.timeSinceLanding = 0;
        if (prevAirTime > 0.12 && isMovingEffective) {
          // Continue walk/run stride smoothly from whichever foot just landed
          anim.walkTime = anim.jumpLeadLeg === 0 ? 0.12 : Math.PI + 0.12;
        }
        if (!isPreviewJump) {
          // Just touched down: scale shock absorption by actual fall velocity
          anim.isAirborne = false;
          const impact = THREE.MathUtils.clamp(
            0.42 + Math.max(0, anim.peakFallSpeed - 2.0) * 0.075,
            0.42,
            1.12
          );
          anim.landingImpactScale = anim.stepDownLerp > 0.3 ? Math.min(0.45, impact) : impact;
          anim.landingDuration = anim.stepDownLerp > 0.3 ? 0.24 : 0.36;
          anim.landingTimer = anim.landingDuration;
          anim.peakFallSpeed = 0;
        }
      }
    }
    if (anim.landingTimer > 0) {
      anim.landingTimer = Math.max(0, anim.landingTimer - delta);
      const lu = 1 - anim.landingTimer / Math.max(0.05, anim.landingDuration);
      anim.landingProgress = lu;
      const landEnv =
        lu < 0.24
          ? smootherstep01(lu / 0.24)
          : 1 - smootherstep01((lu - 0.24) / 0.76);
      anim.landingLerp = Math.max(0, landEnv) * anim.landingImpactScale;
    } else {
      anim.landingProgress = 1;
      anim.landingLerp = 0;
    }
    anim.wasOnGround = isGroundedEffective && !inSwimOrDiveNow;

    // Abrupt Run-to-Stop Braking Detection (plant front foot, throw weight back, complete last step forward without foot slip)
    if (isGroundedEffective && isMovingEffective && anim.sprintLerp > 0.35 && !isCrouchEffective && !isMountedState) {
      anim.runMomentum = THREE.MathUtils.damp(anim.runMomentum, anim.sprintLerp, 7.0, delta);
    } else if (isGroundedEffective) {
      anim.runMomentum = THREE.MathUtils.damp(anim.runMomentum, 0.0, 4.2, delta);
    }

    const useTelemetryBrake = t?.sprintBrakeActive !== undefined;
    if (useTelemetryBrake) {
      const teleActive = Boolean(t?.sprintBrakeActive) && !isPreviewJump && !isCrouchEffective && !isMountedState;
      if (teleActive && !anim.stopBrakeActive) {
        anim.stopBrakeLeadLeg = Math.cos(anim.walkTime) >= 0 ? 0 : 1;
      }
      anim.stopBrakeActive = teleActive;
      if (teleActive) {
        anim.stopBrakeProgress = THREE.MathUtils.clamp(t?.sprintBrakeProgress ?? 0, 0, 1);
        anim.stopBrakeIntensity = THREE.MathUtils.clamp(t?.sprintBrakeIntensity ?? 0.75, 0.55, 1.0);
      }
    } else {
      if (
        isGroundedEffective &&
        anim.wasMovingLastFrame &&
        !isMovingEffective &&
        anim.runMomentum > 0.42 &&
        !isCrouchEffective &&
        !isMountedState &&
        !isPreviewJump
      ) {
        anim.stopBrakeActive = true;
        anim.stopBrakeDuration = 0.52;
        anim.stopBrakeElapsed = 0;
        anim.stopBrakeIntensity = THREE.MathUtils.clamp(anim.runMomentum, 0.55, 1.0);
        anim.stopBrakeLeadLeg = Math.cos(anim.walkTime) >= 0 ? 0 : 1;
      }
      if (isMovingEffective || !isGroundedEffective || isCrouchEffective || isMountedState) {
        anim.stopBrakeActive = false;
      } else if (anim.stopBrakeActive) {
        anim.stopBrakeElapsed = Math.min(anim.stopBrakeDuration, anim.stopBrakeElapsed + delta);
        anim.stopBrakeProgress = anim.stopBrakeElapsed / anim.stopBrakeDuration;
        if (anim.stopBrakeElapsed >= anim.stopBrakeDuration) {
          anim.stopBrakeActive = false;
        }
      }
    }
    anim.wasMovingLastFrame = isMovingEffective;

    let targetBrakeLerp = 0;
    if (anim.stopBrakeActive) {
      const bu = anim.stopBrakeProgress;
      if (bu < 0.12) {
        targetBrakeLerp = Math.sin((bu / 0.12) * Math.PI * 0.5);
      } else if (bu <= 0.94) {
        targetBrakeLerp = 1.0;
      } else {
        targetBrakeLerp = Math.cos(((bu - 0.94) / 0.06) * Math.PI * 0.5);
      }
    }
    anim.stopBrakeLerp = THREE.MathUtils.damp(
      anim.stopBrakeLerp,
      targetBrakeLerp,
      targetBrakeLerp > anim.stopBrakeLerp ? 26.0 : 20.0,
      delta
    );

    // Sprint Launch Surge Detection: Walk->Run (light torso/dorsal lunge + grounded leg push-off) & Walk/Run->Fast Sprint (stronger athletic lunge)
    const canSprintSurge =
      isGroundedEffective &&
      !inSwimOrDiveNow &&
      !isCrouchEffective &&
      !isMountedState &&
      !isPreviewJump &&
      isMovingEffective &&
      dirSprintMask > 0.25;
    const effSprintTierNow: 0 | 1 | 2 = canSprintSurge ? rawSprintTierNum : 0;

    if (canSprintSurge && effSprintTierNow > anim.prevSprintTier) {
      const gaitPhase = ((anim.walkTime % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      anim.sprintSurgeActive = true;
      anim.sprintSurgeElapsed = 0;
      anim.sprintSurgeIsFast = effSprintTierNow === 2;
      anim.sprintSurgeDuration = effSprintTierNow === 2 ? 0.30 : 0.26;
      anim.sprintSurgeIntensity = effSprintTierNow === 2 ? 1.0 : 0.72;
      anim.sprintSurgePushLeg = gaitPhase < Math.PI ? 0 : 1;
      if (anim.moveLerp < 0.22) {
        anim.walkTime = anim.sprintSurgePushLeg === 0 ? 0.55 : Math.PI + 0.55;
      }
    }
    anim.prevSprintTier = effSprintTierNow;

    if (!canSprintSurge || effSprintTierNow === 0) {
      anim.sprintSurgeActive = false;
    } else if (anim.sprintSurgeActive) {
      anim.sprintSurgeElapsed = Math.min(anim.sprintSurgeDuration, anim.sprintSurgeElapsed + delta);
      if (anim.sprintSurgeElapsed >= anim.sprintSurgeDuration) {
        anim.sprintSurgeActive = false;
      }
    }

    let targetSurgeLerp = 0;
    if (anim.sprintSurgeActive) {
      const su = anim.sprintSurgeElapsed / Math.max(0.05, anim.sprintSurgeDuration);
      const surgeAttackDur = anim.sprintSurgeIsFast ? 0.22 : 0.26;
      const attackPow = anim.sprintSurgeIsFast ? 2.8 : 2.2;
      if (su < surgeAttackDur) {
        targetSurgeLerp = 1 - Math.pow(1 - su / surgeAttackDur, attackPow);
      } else {
        const rem = THREE.MathUtils.clamp(1 - (su - surgeAttackDur) / (1 - surgeAttackDur), 0, 1);
        targetSurgeLerp = rem * rem * (3 - 2 * rem);
      }
    }
    anim.sprintSurgeLerp = THREE.MathUtils.damp(
      anim.sprintSurgeLerp,
      targetSurgeLerp,
      targetSurgeLerp > anim.sprintSurgeLerp ? (anim.sprintSurgeIsFast ? 48.0 : 38.0) : 18.0,
      delta
    );

    // Dynamic Turn-In-Place Angular Velocity & Alternating Step Phase
    const curCharYaw = t?.charYaw ?? t?.yaw ?? 0;
    let rawTurnVel = t?.turnAngularVel;
    if (rawTurnVel === undefined) {
      if (anim.hasTrackCharYaw && delta > 0.0005) {
        const dy = Math.atan2(
          Math.sin(curCharYaw - anim.prevTrackCharYaw),
          Math.cos(curCharYaw - anim.prevTrackCharYaw)
        );
        rawTurnVel = dy / delta;
      } else {
        rawTurnVel = 0;
      }
    }
    anim.prevTrackCharYaw = curCharYaw;
    anim.hasTrackCharYaw = true;

    const canTurnStep =
      !props.previewPose &&
      !isRagdollActive &&
      activeFinisherRole === 'none' &&
      isGroundedEffective &&
      !inSwimOrDiveNow &&
      !isMountedState &&
      !isSeatedNow &&
      !isMovingEffective &&
      anim.moveLerp < 0.25 &&
      anim.stopBrakeLerp < 0.15 &&
      anim.dodgeBlend < 0.1 &&
      anim.counterAttackBlend < 0.1;

    const effRawTurnVel = canTurnStep ? rawTurnVel : 0;
    anim.turnYawVelSmooth = THREE.MathUtils.damp(
      anim.turnYawVelSmooth,
      effRawTurnVel,
      Math.abs(effRawTurnVel) > 0.15 ? 18.0 : 14.0,
      delta
    );

    const absTurnVel = Math.abs(anim.turnYawVelSmooth);
    const turnSwingMask = anim.isSwinging ? 0.35 : 1.0;
    if (canTurnStep && absTurnVel > 0.22) {
      anim.turnDirSign = anim.turnYawVelSmooth >= 0 ? 1 : -1;
      anim.turnPhase += delta * (5.6 + Math.min(5.4, absTurnVel * 1.15));
      const targetTurnBlend = THREE.MathUtils.clamp((absTurnVel - 0.16) / 1.1, 0.28, 1.0) * turnSwingMask;
      anim.turnBlend = THREE.MathUtils.damp(anim.turnBlend, targetTurnBlend, 18.0, delta);
    } else if (canTurnStep && anim.turnBlend > 0.02) {
      const remHalf = anim.turnPhase % Math.PI;
      if (remHalf > 0.08 && remHalf < Math.PI - 0.08) {
        anim.turnPhase += Math.min(Math.PI - remHalf, delta * 7.8);
      }
      anim.turnBlend = THREE.MathUtils.damp(anim.turnBlend, 0.0, 9.5, delta);
    } else {
      anim.turnBlend = THREE.MathUtils.damp(anim.turnBlend, 0.0, 20.0, delta);
    }
    anim.turnPhase = ((anim.turnPhase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

    // Perfil etário + Formato de corpo (Estatura, Biotipo & Proporções Femininas/Masculinas)
    const ageProf = getAgeGroupProfile(cfg.ageGroup);
    const heightProf = getBodyHeightProfile(cfg.bodyHeight);
    const buildProf = getBodyBuildProfile(cfg.bodyBuild);
    const isFemBody = cfg.gender === 'female';
    const femTorsoX = isFemBody ? 0.88 : 1.0;
    const femTorsoZ = isFemBody ? 0.92 : 1.0;
    const femPelvisX = isFemBody ? 1.08 : 1.0;
    const femPelvisZ = isFemBody ? 1.05 : 1.0;
    const femArm = isFemBody ? 0.84 : 1.0;
    const femForearm = isFemBody ? 0.80 : 1.0;
    const femLeg = isFemBody ? 0.93 : 1.0;
    const femHeadW = isFemBody ? 0.95 : 1.0;

    const overallScale = heightProf.heightScale;
    const legLenScale = heightProf.limbLengthMult;
    const torsoScaleX = buildProf.torsoX * heightProf.torsoWidthMult * femTorsoX;
    const torsoScaleY = buildProf.torsoY * heightProf.torsoYMult;
    const torsoScaleZ = buildProf.torsoZ * (heightProf.id === 'dwarf' ? 1.10 : 1.0) * femTorsoZ;
    const pelvisScaleX = buildProf.pelvisX * heightProf.torsoWidthMult * femPelvisX;
    const pelvisScaleZ = buildProf.pelvisZ * (heightProf.id === 'dwarf' ? 1.08 : 1.0) * femPelvisZ;
    const armThickX = buildProf.armThick * heightProf.armThickMult * femArm;
    const armThickZ = buildProf.armThick * heightProf.armThickMult * femArm;
    const armLenY = legLenScale * (heightProf.id === 'dwarf' ? 1.05 : 1.0);
    const forearmRatio = (buildProf.forearmThick * femForearm) / Math.max(0.01, buildProf.armThick * femArm);
    const legThickX = buildProf.legThick * heightProf.legThickMult * femLeg;
    const legThickZ = buildProf.legThick * heightProf.legThickMult * femLeg;
    const headProportionScale = 0.88;
    const headScaleX = heightProf.headScaleMult * buildProf.headWidth * femHeadW * headProportionScale;
    const headScaleY = heightProf.headScaleMult * headProportionScale;
    const headScaleZ = heightProf.headScaleMult * buildProf.headDepth * headProportionScale;

    const ageSpineCurve = ageProf.spineCurve;
    const ageBodyLean = ageProf.bodyLean;
    const ageKneeFlex = ageProf.kneeFlex;
    const torsoTopRise = 0.66 * (torsoScaleY - 1);
    const chestWaistBaseY = 0.285 * (torsoScaleY - 1);
    const chestAgePosY = chestWaistBaseY - 0.22 * (1 - Math.cos(ageSpineCurve));
    const chestAgePosZ = 0.22 * Math.sin(ageSpineCurve);

    // Thoracic breathing (Fluid ribcage expansion + deep exhausted breath heave)
    const isHeavyBreathing = targetExpr === 'deep_inhale' || targetExpr === 'deep_exhale';
    const breathWave = isHeavyBreathing
      ? activeMode === 'auto'
        ? Math.sin(elapsed * 3.4)
        : targetExpr === 'deep_inhale'
          ? 0.92 + Math.sin(elapsed * 3.2) * 0.14
          : -0.65 + Math.sin(elapsed * 3.2) * 0.14
      : Math.sin(elapsed * 1.8);
    const breathAmpScale = isHeavyBreathing ? 1.85 : 1 - anim.moveLerp * 0.7;
    const breathExpandX = breathWave * 0.024 * breathAmpScale;
    const breathExpandZ = breathWave * 0.028 * breathAmpScale;
    const breathLift = breathWave * 0.005 * breathAmpScale;
    const breathArmFlare = breathWave * 0.018 * breathAmpScale;

    const chestScaleXNow = torsoScaleX * (1 + breathExpandX);
    const chestScaleYNow = torsoScaleY * (1 + breathLift * 0.5);
    const chestScaleZNow = torsoScaleZ * (1 + breathExpandZ);

    // Torso top stays anchored to head/neck; shoulder pivot sits inside the square upper-shoulder block so arms stay seated in the torso
    const torsoTopAgeY = chestAgePosY + 0.375 * chestScaleYNow * Math.cos(ageSpineCurve);
    const torsoTopAgeZ = chestAgePosZ + 0.375 * chestScaleYNow * Math.sin(ageSpineCurve);
    const shoulderPivotLocalY = 0.345;
    const shoulderAgeY = chestAgePosY + shoulderPivotLocalY * chestScaleYNow * Math.cos(ageSpineCurve);
    const shoulderAgeZ = chestAgePosZ + shoulderPivotLocalY * chestScaleYNow * Math.sin(ageSpineCurve);
    const headChinOffset = 0.25 * (headScaleY - 1);
    const headAgePosY =
      torsoTopAgeY +
      0.25 * Math.cos(ageSpineCurve * 0.70) +
      headChinOffset -
      torsoTopRise * 0.0;
    const headAgePosZ = torsoTopAgeZ + 0.14 * Math.sin(ageSpineCurve);

    // Diagonal stride weighting & body angle adaptation (pelvis aligns toward travel diagonal while head stays locked forward)
    const diagFwdShift = diagFwd * THREE.MathUtils.lerp(0.62, 0.95, anim.sprintLerp);
    const diagBackShift = diagBack * 0.65;
    const effWFwd = wFwd + wSide * diagFwdShift;
    const effWBack = wBack + wSide * diagBackShift;
    const effWLeft = wLeft * Math.max(0, 1 - diagFwdShift - diagBackShift);
    const effWRight = wRight * Math.max(0, 1 - diagFwdShift - diagBackShift);
    const effWSide = effWLeft + effWRight;

    // Piecewise 3-tier locomotion weights (0.0 = Walk, 0.56 = Run, 1.0 = Fast Sprint)
    const runRampT = THREE.MathUtils.clamp(anim.sprintLerp / 0.56, 0, 1);
    const fastGaitW = THREE.MathUtils.clamp((anim.sprintLerp - 0.56) / 0.44, 0, 1);
    const walkGaitW = 1 - runRampT;
    const runGaitW = runRampT * (1 - fastGaitW);

    // Movement Cadence (Natural relaxed Walk -> Smoother Athletic Run -> Controlled Powerful Sprint)
    const walkFreq = 5.8 * ageProf.walkAnimMult;
    const backWalkFreq = 5.6 * ageProf.walkAnimMult;
    const sideWalkFreq = 6.2 * ageProf.walkAnimMult;
    const dirWalkFreq = walkFreq * effWFwd + backWalkFreq * effWBack + sideWalkFreq * effWSide;
    const runJogFreq = 8.2 * THREE.MathUtils.lerp(ageProf.walkAnimMult, ageProf.sprintAnimMult, 0.55);
    const fastSprintFreq = 10.4 * ageProf.sprintAnimMult;
    const baseWalkFreq =
      dirWalkFreq * walkGaitW + runJogFreq * runGaitW + fastSprintFreq * fastGaitW;
    const swingSpeed = THREE.MathUtils.lerp(baseWalkFreq, 4.75, anim.crouchLerp);

    if (anim.moveLerp > 0.03 && isGroundedEffective) {
      anim.walkTime += delta * swingSpeed * (0.28 + 0.72 * anim.moveLerp);
    } else if (isGroundedEffective && !isPreviewJump) {
      anim.walkTime = anim.walkTime % (Math.PI * 2);
    }

    // Dynamic joint offsets so square shoulders remain firmly seated into the torso on every body build
    const shoulderX =
      0.240 * chestScaleXNow +
      0.098 * armThickX +
      (hasCoat && !isSleevelessCoat ? 0.018 * chestScaleXNow : 0);
    const hipX = Math.max(0.125 * pelvisScaleX, 0.122 * legThickX + 0.004);

    if (bodyScaleGroupRef.current) {
      bodyScaleGroupRef.current.scale.set(overallScale, overallScale, overallScale);
    }
    if (chestRef.current) {
      chestRef.current.scale.set(chestScaleXNow, chestScaleYNow, chestScaleZNow);
      chestRef.current.position.set(0, chestAgePosY, chestAgePosZ);
    }
    if (pelvisGroupRef.current) {
      pelvisGroupRef.current.scale.set(pelvisScaleX, 1, pelvisScaleZ);
    }
    if (leftArmRef.current) {
      leftArmRef.current.scale.set(armThickX, armLenY, armThickZ);
    }
    if (rightArmRef.current) {
      rightArmRef.current.scale.set(armThickX, armLenY, armThickZ);
    }
    if (leftForearmRef.current) {
      leftForearmRef.current.scale.set(forearmRatio, 1, forearmRatio);
    }
    if (rightForearmRef.current) {
      rightForearmRef.current.scale.set(forearmRatio, 1, forearmRatio);
    }
    if (leftLegRef.current) {
      leftLegRef.current.scale.set(legThickX, legLenScale, legThickZ);
      leftLegRef.current.position.x = hipX;
    }
    if (rightLegRef.current) {
      rightLegRef.current.scale.set(legThickX, legLenScale, legThickZ);
      rightLegRef.current.position.x = -hipX;
    }

    // Subtle, light, natural cosine step oscillation (zero jagged V-notch bounce)
    const stepSin = Math.sin(anim.walkTime);
    const stepCos = Math.cos(anim.walkTime);
    const doubleStepCos = -Math.cos(anim.walkTime * 2);
    const fwdBounceAmp =
      0.005 * walkGaitW +
      0.011 * THREE.MathUtils.lerp(1.0, ageProf.sprintStrideMult, 0.55) * runGaitW +
      0.016 * ageProf.sprintStrideMult * fastGaitW;
    const fwdBounce = doubleStepCos * fwdBounceAmp;
    const stepBounce =
      (fwdBounce * effWFwd + doubleStepCos * 0.004 * effWBack + doubleStepCos * 0.005 * effWSide) *
      anim.moveLerp;
    // Pelvis shifts gently laterally toward whichever stance foot bears body weight
    const hipWeightShiftX =
      (stepSin * (0.022 * walkGaitW + 0.016 * runGaitW + 0.015 * fastGaitW) * (effWFwd + effWBack * 0.85) +
        (effWLeft - effWRight) * stepCos * 0.012) *
      anim.moveLerp;
    const fwdSway =
      stepSin * (0.018 * walkGaitW + 0.026 * runGaitW + 0.036 * ageProf.sprintStrideMult * fastGaitW);
    const backSway = -stepSin * 0.016;
    const leftSway = -0.042 - stepSin * 0.020;
    const rightSway = 0.042 + stepSin * 0.020;

    const camDirYawScale = t?.cameraMode === '1st' ? 0.68 : 1.0;
    const diagFwdYawMag = THREE.MathUtils.lerp(0.42, 0.58, anim.sprintLerp);
    const diagBackYawMag = 0.36;
    const pureSideYawMag = 0.20 * (1 - diagFwd) * (1 - diagBack);
    const dirBodyYawY =
      sideDirSign *
      (diagFwd * diagFwdYawMag - diagBack * diagBackYawMag + wSide * pureSideYawMag) *
      anim.moveLerp *
      camDirYawScale;
    const dirBodyBankZ =
      -sideDirSign *
      (diagFwd * THREE.MathUtils.lerp(0.040, 0.110, anim.sprintLerp) + diagBack * 0.036) *
      anim.moveLerp;
    const dirChestCounterY = -dirBodyYawY * THREE.MathUtils.lerp(0.62, 0.44, anim.sprintLerp);
    const dirHeadCounterY = -(dirBodyYawY + dirChestCounterY) * (t?.cameraMode === '1st' ? 1.0 : 0.94);

    // Negative rotation.y brings +X left hip forward when Left leg is forward (walkTime = 0)
    const fwdHipTwist =
      -stepCos *
      THREE.MathUtils.lerp(
        0.046 * walkGaitW + 0.056 * runGaitW + 0.068 * ageProf.sprintStrideMult * fastGaitW,
        0.068,
        anim.crouchLerp
      );
    const backHipTwist = stepCos * 0.032;
    const leftHipTwist = -0.08 + stepCos * 0.030;
    const rightHipTwist = 0.08 - stepCos * 0.030;
    const stealthBladeWeight = anim.crouchLerp * (1 - effWSide * 0.55) * (1 - anim.moveLerp * 0.65);
    const stealthBladeHipY = -0.18 * stealthBladeWeight;
    const hipTwistY =
      (fwdHipTwist * effWFwd + backHipTwist * effWBack + leftHipTwist * effWLeft + rightHipTwist * effWRight) *
        anim.moveLerp +
      dirBodyYawY +
      stealthBladeHipY;
    const fwdChestTwist =
      stepCos *
      THREE.MathUtils.lerp(
        0.056 * walkGaitW + 0.076 * runGaitW + 0.095 * ageProf.sprintStrideMult * fastGaitW,
        0.082,
        anim.crouchLerp
      );
    const backChestTwist = -stepCos * 0.036;
    const leftChestTwist = 0.08 - stepCos * 0.028;
    const rightChestTwist = -0.08 + stepCos * 0.028;
    const stealthBladeChestY = 0.06 * stealthBladeWeight;
    const chestTwistY =
      (fwdChestTwist * effWFwd + backChestTwist * effWBack + leftChestTwist * effWLeft + rightChestTwist * effWRight) *
        anim.moveLerp *
        (1 - anim.stopBrakeLerp) +
      dirChestCounterY * (1 - anim.stopBrakeLerp) +
      stealthBladeChestY;
    // Upright vertical posture during Walk (0.015), athletic forward tilt in Run (0.135), sporty lean in Fast Sprint (0.25)
    const fwdLean =
      0.015 * walkGaitW +
      0.135 * THREE.MathUtils.lerp(1.0, ageProf.sprintStrideMult, 0.55) * runGaitW +
      0.25 * ageProf.sprintStrideMult * fastGaitW;
    const forwardLeanX =
      (fwdLean * effWFwd - 0.030 * effWBack + 0.030 * effWSide) *
      anim.moveLerp *
      (1 - anim.crouchLerp * 0.78);

    // Continuous airborne progression across the entire jump arc (zero static holds at launch, apex, or pre-landing)
    const jumpRiseSpan = Math.max(5.2, anim.jumpPeakRiseVel);
    const rawJumpFlightU =
      !isGroundedEffective && anim.jumpLerp > 0.01
        ? Math.max(
            0,
            ((jumpRiseSpan - vertVel) / (jumpRiseSpan * 2)) * 0.78 +
              (anim.airTime / 0.72) * 0.22
          )
        : 0;
    const flightU = THREE.MathUtils.clamp(rawJumpFlightU, 0, 1);
    const extendedFall = Math.max(0, rawJumpFlightU - 1.0);
    const launchBell =
      !isGroundedEffective && anim.jumpLerp > 0.01
        ? Math.sin(Math.pow(flightU, 0.74) * Math.PI)
        : 0;
    const takeoffImpulse =
      !isGroundedEffective && anim.jumpLerp > 0.01
        ? Math.pow(Math.max(0, 1 - flightU / 0.62), 1.35)
        : 0;
    const descentProgress =
      !isGroundedEffective && anim.jumpLerp > 0.01
        ? 0.32 * flightU + 0.68 * (0.5 - 0.5 * Math.cos(flightU * Math.PI))
        : 0;
    const apexFloat = launchBell;
    const jumpTwistSign = anim.jumpLeadLeg === 0 ? 1 : -1; // Left leg forward -> pelvis +Y, chest -Y
    const jumpTwistMag =
      anim.jumpType === 'run' ? 0.088 : anim.jumpType === 'walk' ? 0.058 : 0.036;
    const jumpHipYawY = jumpTwistSign * jumpTwistMag * launchBell * anim.jumpLerp;
    const jumpChestYawY = -jumpHipYawY * 1.25;
    const jumpRollZ =
      -jumpTwistSign * (0.036 * takeoffImpulse + 0.024 * launchBell) * anim.jumpLerp;
    const jumpChestLeanX =
      (-(anim.jumpType === 'run' ? 0.02 : 0.085) * launchBell + 0.08 * descentProgress) *
      anim.jumpLerp;
    const landingMoveAtten = 1 - anim.moveLerp * 0.30;
    const brakeT = anim.stopBrakeLerp * (1 - anim.jumpLerp);
    const landT = anim.landingLerp * (1 - anim.jumpLerp);
    const surgeW = anim.sprintSurgeLerp * anim.sprintSurgeIntensity * (1 - brakeT) * (1 - anim.jumpLerp);
    const surgePushIsLeft = anim.sprintSurgePushLeg === 0;
    const fastAthleticW = anim.fastSprintLerp * anim.moveLerp * effWFwd * (1 - brakeT) * (1 - anim.jumpLerp);
    const surgeBodyPitchX = (anim.sprintSurgeIsFast ? 0.23 : 0.14) * surgeW;
    const surgeChestPitchX = (anim.sprintSurgeIsFast ? 0.25 : 0.17) * surgeW;
    const surgeBodyDropY = (anim.sprintSurgeIsFast ? 0.024 : 0.012) * surgeW * legLenScale;
    const fastAthleticChestX = 0.072 * fastAthleticW;
    const fastAthleticDropY = 0.010 * fastAthleticW * legLenScale;
    // Contralateral chest coil: when Left leg pushes back (Right leg drives forward), Left arm & Left shoulder punch forward (negative chest Y)
    const surgeTwistY = (surgePushIsLeft ? -0.18 : 0.18) * surgeW;
    const surgeBodyRollZ = (surgePushIsLeft ? -0.048 : 0.048) * surgeW;
    const hipSwayZ =
      (fwdSway * effWFwd + backSway * effWBack + leftSway * effWLeft + rightSway * effWRight) * anim.moveLerp +
      dirBodyBankZ +
      surgeBodyRollZ;

    // Plant-and-Complete-Final-Step Braking Kinematics (front foot locks on floor while body advances over it & rear leg steps beside)
    const smooth01 = (v: number) => {
      const c = THREE.MathUtils.clamp(v, 0, 1);
      return c * c * (3 - 2 * c);
    };
    const brkU = anim.stopBrakeActive ? anim.stopBrakeProgress : 1.0;
    const brkAmp = anim.stopBrakeIntensity || 0.75;
    const brkLeadIsLeft = anim.stopBrakeLeadLeg === 0;
    const brkP1 = smooth01(brkU / 0.28);
    const brkS = THREE.MathUtils.clamp((brkU - 0.28) / 0.58, 0, 1);
    const brkSEase = smooth01(brkS);
    const brkRecover = smooth01((brkS - 0.12) / 0.88);
    const brkSettle = brkU > 0.72 ? Math.sin(((brkU - 0.72) / 0.28) * Math.PI) * 0.028 * brkAmp : 0;

    const brakeBodyLeanRaw =
      brkU <= 0.28 ? -0.20 * brkAmp * brkP1 : -0.20 * brkAmp * (1 - brkRecover) + brkSettle;
    const brakeBodyLeanX = brakeBodyLeanRaw * brakeT;
    const brakeChestLeanX =
      (brkU <= 0.28
        ? -0.06 * brkAmp * brkP1
        : -0.06 * brkAmp * (1 - brkRecover) + brkSettle * 0.6) * brakeT;
    const brakeBodyYawY =
      (brkLeadIsLeft ? -0.09 : 0.09) * brkAmp * (brkU <= 0.28 ? brkP1 : 1 - brkRecover) * brakeT;

    const maxBrakeReachZ = 0.36 * brkAmp * legLenScale;
    const nominalFrontAnkleZ =
      brkU <= 0.28
        ? maxBrakeReachZ * Math.sin(brkP1 * Math.PI * 0.5)
        : maxBrakeReachZ * (1 - Math.sin(brkS * Math.PI * 0.5));
    const targetFrontAnkleZ =
      brkU > 0.28 && t?.sprintBrakeRemainingZ !== undefined && t.sprintBrakeActive
        ? Math.min(t.sprintBrakeRemainingZ, nominalFrontAnkleZ)
        : nominalFrontAnkleZ;

    const brakeFrontKneeX =
      brkU <= 0.28
        ? 0.18 * brkAmp * brkP1
        : (0.18 * (1 - brkSEase) + Math.sin(brkS * Math.PI) * 0.18) * brkAmp;
    const brakeHipZ = -0.375 * Math.sin(brakeBodyLeanRaw);
    const brakeLimbSpan = Math.max(
      0.25,
      2 * 0.375 * legLenScale * Math.cos(brakeFrontKneeX * 0.5)
    );
    const brakeIkSin = THREE.MathUtils.clamp((brakeHipZ - targetFrontAnkleZ) / brakeLimbSpan, -0.94, 0.94);
    const worldBrakeFrontThigh = Math.asin(brakeIkSin) - brakeFrontKneeX * 0.5;
    const brakeFrontThighX = worldBrakeFrontThigh - brakeBodyLeanRaw;
    const worldBrakeFrontShin = worldBrakeFrontThigh + brakeFrontKneeX;
    const brakeFrontFootX =
      -worldBrakeFrontShin -
      (brkU < 0.36 ? Math.sin((brkU / 0.36) * Math.PI) * 0.16 * brkAmp : 0);

    const rearStepArc = Math.sin(brkS * Math.PI);
    const brakeRearThighX =
      brkU <= 0.28
        ? 0.44 * brkAmp * brkP1
        : (0.44 * (1 - brkSEase) - 0.15 * rearStepArc) * brkAmp;
    const brakeRearKneeX =
      brkU <= 0.28
        ? 0.48 * brkAmp * brkP1
        : (0.48 * (1 - brkSEase) + 0.46 * rearStepArc) * brkAmp;
    const brakeRearFootX =
      brkU <= 0.28
        ? -0.30 * brkAmp * brkP1
        : (-0.30 * (1 - brkSEase) + 0.10 * rearStepArc) * brkAmp;

    const brakeArmDecay = brkU <= 0.28 ? brkP1 : 1 - brkSEase;
    const brakeFrontArmX = 0.42 * brkAmp * brakeArmDecay;
    const brakeOppArmX = -0.36 * brkAmp * brakeArmDecay;
    const brakeFrontForearmX = -0.34 * brkAmp * brakeArmDecay;
    const brakeOppForearmX = -0.44 * brkAmp * brakeArmDecay;
    const brakeArmOut = 0.18 * brkAmp * brakeArmDecay;

    // Mathematical posture, deep MGSV stealth crouch, landing absorption & braking drop calculations (feet never sink or float)
    const crouchPelvisPitch = 0.40;
    const crouchChestHunch = 0.38;
    const crouchThighAngle = -0.76;
    const crouchKneeAngle = 1.38;
    const ageThighAngle = -ageKneeFlex * 0.55 * (1 - anim.crouchLerp * 0.85);
    const ageKneeAngle = ageKneeFlex * 1.10 * (1 - anim.crouchLerp * 0.85);
    const ageFootAngle = -ageThighAngle - ageKneeAngle;
    const hipHeightStanding = 0.750;
    const hipHeightAgeBent =
      0.375 * Math.cos(ageThighAngle) + 0.375 * Math.cos(ageThighAngle + ageKneeAngle);
    // Low MGSV stealth idle lead leg reach (worldThigh -1.04, worldShin +0.82 -> 0.446) vs moving deep crouch (~0.495)
    const hipHeightStealthCrouch = THREE.MathUtils.lerp(
      0.375 * (Math.cos(-1.04) + Math.cos(0.82)),
      0.495,
      anim.moveLerp
    );
    const hipHeightBent = THREE.MathUtils.lerp(
      hipHeightAgeBent,
      hipHeightStealthCrouch,
      anim.crouchLerp
    );
    const crouchDropY = (hipHeightStanding - hipHeightBent) * legLenScale;
    const landDropY =
      (hipHeightStanding -
        (0.375 * Math.cos(-0.42 * landT * landingMoveAtten) +
          0.375 * Math.cos(0.32 * landT * landingMoveAtten))) *
      legLenScale;
    const brakeDropY =
      (0.375 * (1 - Math.cos(brakeBodyLeanRaw)) +
        (hipHeightStanding -
          0.375 * (Math.cos(worldBrakeFrontThigh) + Math.cos(worldBrakeFrontShin))) *
          legLenScale) *
      brakeT;
    const standingBodyY = 0.375 + 0.750 * legLenScale;

    const cfW = anim.controlledFallLerp * (1 - anim.desperateFallLerp);
    const controlledLeadIsLeft = anim.jumpLeadLeg === 0;
    const controlledApproach = cfW > 0.005 ? smooth01((1.6 - groundClearanceNow) / 1.2) : 0;
    const jumpPoseW = anim.jumpLerp * (1 - cfW) * (1 - anim.desperateFallLerp);

    const jumpBodyLeanX =
      THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(
          anim.jumpType === 'run' ? 0.18 : anim.jumpType === 'walk' ? 0.11 : -0.04,
          anim.jumpType === 'run' ? 0.15 : anim.jumpType === 'walk' ? 0.09 : 0.03,
          1 - takeoffImpulse
        ),
        0.13,
        descentProgress
      ) * jumpPoseW;
    const controlledFallBodyLeanX = (0.18 + 0.04 * controlledApproach) * cfW;
    const landBodyLeanX = 0.17 * landT * landingMoveAtten;

    // -------------------------------------------------------------------------
    // SWIMMER'S DIVE JUMP + MULTI-STYLE SWIMMING KINEMATICS
    // Styles: Classic Dive -> Mermaid (Undulation) -> Gym Freestyle / Submerged Turtle
    // -------------------------------------------------------------------------
    const isDivingTarget =
      !isMountedState && !isSeatedNow && !isPreviewPetting && !isPreviewMount && Boolean(t?.waterDiveActive);
    const isSwimmingTarget =
      !isMountedState && !isSeatedNow && !isPreviewPetting && !isPreviewMount && !isDivingTarget && Boolean(t?.isSwimmableWater);
    const isSubmergedTarget = isSwimmingTarget && Boolean(t?.isSubmerged);

    anim.diveLerp = THREE.MathUtils.damp(
      anim.diveLerp,
      isDivingTarget ? 1.0 : 0.0,
      isDivingTarget ? 15.0 : 12.0,
      delta
    );
    anim.swimLerp = THREE.MathUtils.damp(
      anim.swimLerp,
      isSwimmingTarget ? 1.0 : 0.0,
      isSwimmingTarget ? 10.5 : 13.0,
      delta
    );
    anim.submergedLerp = THREE.MathUtils.damp(
      anim.submergedLerp,
      isSubmergedTarget ? 1.0 : 0.0,
      5.0,
      delta
    );

    const waterPoseW = Math.min(1.0, anim.diveLerp + anim.swimLerp);
    const diveFrac =
      waterPoseW > 0.001 ? THREE.MathUtils.clamp(anim.diveLerp / (anim.diveLerp + anim.swimLerp), 0, 1) : 0;
    const swimFrac = 1.0 - diveFrac;

    const allowBackSwim = (t?.cameraMode ?? '3rd') !== '1st';
    const wantsBackSwim =
      isSwimmingTarget && isMovingEffective && allowBackSwim && anim.moveAxisFwd < -0.25;

    const swimMovingTarget = isSwimmingTarget && isMovingEffective && !wantsBackSwim ? 1.0 : 0.0;
    anim.swimMoveLerp = THREE.MathUtils.damp(
      anim.swimMoveLerp,
      swimMovingTarget,
      swimMovingTarget > anim.swimMoveLerp ? 7.0 : 4.8,
      delta
    );
    const sm = anim.swimMoveLerp;

    if (wantsBackSwim) {
      if (!anim.swimBackWasActive) {
        anim.swimBackBrakeNeed = THREE.MathUtils.clamp(
          Math.max(anim.swimMoveLerp, Math.abs(anim.swimHeadingYaw) * 1.15),
          0.12,
          1.0
        );
        anim.swimBackTimer = 0;
        anim.swimBackWasActive = true;
      }
      anim.swimBackTimer += delta;
      const brakeDur = 0.08 + anim.swimBackBrakeNeed * 0.28;
      const straightDur = 0.18 + anim.swimBackBrakeNeed * 0.12;
      const totalPrepDur = brakeDur + straightDur;
      const straightTarget = smooth01((anim.swimBackTimer - brakeDur * 0.40) / straightDur);
      const driveTarget = anim.swimBackTimer >= totalPrepDur * 0.86 ? 1.0 : 0.0;

      anim.swimBackStraightLerp = THREE.MathUtils.damp(anim.swimBackStraightLerp, straightTarget, 8.0, delta);
      anim.swimBackDriveLerp = THREE.MathUtils.damp(anim.swimBackDriveLerp, driveTarget, 4.6, delta);
      anim.swimBackTime += delta * (2.55 + 0.45 * anim.swimBackDriveLerp);
    } else {
      anim.swimBackWasActive = false;
      anim.swimBackStraightLerp = THREE.MathUtils.damp(anim.swimBackStraightLerp, 0.0, 5.5, delta);
      anim.swimBackDriveLerp = THREE.MathUtils.damp(anim.swimBackDriveLerp, 0.0, 6.2, delta);
      if (!isSwimmingTarget) {
        anim.swimBackTimer = 0;
        anim.swimBackBrakeNeed = 0;
      }
    }
    const swimBackBrakeW =
      wantsBackSwim && anim.swimBackTimer < 0.38
        ? Math.sin(Math.min(1, anim.swimBackTimer / (0.08 + anim.swimBackBrakeNeed * 0.28)) * Math.PI) *
          anim.swimBackBrakeNeed *
          (1 - anim.swimBackDriveLerp)
        : 0;
    const swimBackTotalW = THREE.MathUtils.clamp(
      Math.max(anim.swimBackStraightLerp, anim.swimBackDriveLerp),
      0,
      1
    );
    const swimBackDriveW = anim.swimBackDriveLerp;

    const targetSwimHeading =
      isSwimmingTarget && isMovingEffective && !wantsBackSwim && !(t?.cameraMode === '1st' && anim.moveAxisFwd < -0.2)
        ? THREE.MathUtils.clamp(
            Math.atan2(sideDirSign * wSide, Math.max(0.18, wFwd)) * (t?.cameraMode === '1st' ? 0.55 : 0.82),
            -0.96,
            0.96
          )
        : 0;
    anim.swimHeadingYaw = THREE.MathUtils.damp(
      anim.swimHeadingYaw,
      targetSwimHeading,
      wantsBackSwim ? 6.4 : 4.8,
      delta
    );

    if (anim.swimLerp > 0.01) {
      const swimFreq = THREE.MathUtils.lerp(2.05, isSprinting ? 4.45 : 3.35, sm);
      anim.swimTime += delta * swimFreq;
      if (sm > 0.18) {
        anim.swimStyleClock += delta * (isSprinting ? 1.25 : 1.0);
      }
    } else if (waterPoseW < 0.01) {
      anim.swimStyleClock = 0;
    }

    // Normalized swimming style blending weights: Mermaid + Freestyle + Turtle = 1.0
    const postDiveM = THREE.MathUtils.clamp(t?.postDiveMermaidFactor ?? 0, 0, 1);
    const postDiveMermaidEnv = postDiveM > 0.001
      ? (postDiveM < 0.45 ? smooth01(postDiveM / 0.45) : 1.0)
      : 0.0;
    const mCyclePos = anim.swimStyleClock % 10.8;
    const periodicMermaidRaw =
      mCyclePos > 7.2
        ? Math.pow(Math.sin(((mCyclePos - 7.2) / 3.6) * Math.PI), 0.72) * sm
        : 0.0;
    const mermaidW = THREE.MathUtils.clamp(Math.max(postDiveMermaidEnv, periodicMermaidRaw), 0, 1);
    const remSwimW = 1.0 - mermaidW;
    const turtleW = remSwimW * anim.submergedLerp;
    const freestyleW = remSwimW * (1.0 - anim.submergedLerp);

    // Dive Pose Geometry (Airborne classic swimmer's pike-into-streamline dive)
    const diveProg = THREE.MathUtils.clamp(t?.waterDiveProgress ?? 0, 0, 1);
    const divePitchPhase = smooth01(diveProg / 0.46);
    const diveArmExtend = smooth01(diveProg / 0.28);
    const diveBodyRotX = THREE.MathUtils.lerp(0.68, 2.08, divePitchPhase);
    const diveChestRotX = -0.09 * Math.sin(diveProg * Math.PI * 0.85);
    const diveHeadRotX = THREE.MathUtils.lerp(-0.55, -0.34, diveArmExtend);
    const diveArmX = THREE.MathUtils.lerp(-1.42, -3.02, diveArmExtend);
    const diveArmInZ = THREE.MathUtils.lerp(0.14, 0.24, diveArmExtend); // Left = -diveArmInZ, Right = +diveArmInZ (hands meet ahead of skull)
    const diveForearmX = THREE.MathUtils.lerp(-0.24, -0.04, diveArmExtend);
    const diveThighX = THREE.MathUtils.lerp(0.24, 0.04, divePitchPhase);
    const diveKneeX = THREE.MathUtils.lerp(0.28, 0.05, divePitchPhase);
    const diveFootX = THREE.MathUtils.lerp(0.28, 0.62, divePitchPhase);

    // Mermaid Swim Pose Geometry (Undulating traveling dolphin wave from ribs -> pelvis -> knees -> ankles)
    const mPhase = anim.swimTime * 1.15;
    const mChestWave = Math.sin(mPhase);
    const mHipWave = Math.sin(mPhase - 0.85);
    const mKneeWave = Math.sin(mPhase - 1.75);
    const mFootWave = Math.sin(mPhase - 2.45);
    const mTorpedoBlend = smooth01(postDiveM / 0.55); // Sleek overhead streamline right after dive entry, opening into flowing sweeps
    const mBodyRotX = 1.55 + mHipWave * 0.14;
    const mBodyYShift = mChestWave * 0.028;
    const mChestRotX = mChestWave * 0.22 - mHipWave * 0.08;
    const mHeadRotX = -0.46 - mChestWave * 0.16;
    const mArmX = THREE.MathUtils.lerp(-2.30 - Math.cos(mPhase) * 0.48, -2.96 + mChestWave * 0.08, mTorpedoBlend);
    const mArmOutZ = THREE.MathUtils.lerp(0.32 + Math.sin(mPhase) * 0.26, -0.20, mTorpedoBlend);
    const mForearmX = THREE.MathUtils.lerp(-0.34 - Math.sin(mPhase) * 0.22, -0.06, mTorpedoBlend);
    const mThighX = 0.08 + mHipWave * 0.34;
    const mKneeX = 0.24 + Math.max(-0.18, mKneeWave * 0.48);
    const mFootX = 0.62 + mFootWave * 0.32;
    const mLegZ = -0.065; // Left leg pulled tightly against Right leg (+0.065 for right leg)

    // Gym Freestyle Crawl Pose Geometry (2-Bone Biomechanical Arm Stroke + Shoulder Roll + 6-Beat Kick)
    const fCycleU = (((anim.swimTime * 1.05) / (Math.PI * 2)) % 1 + 1) % 1;
    const fCycleUR = (fCycleU + 0.5) % 1;
    const fPhaseRaw = fCycleU * Math.PI * 2;
    const fKickPhase = anim.swimTime * 3.15;
    const fRollAngle = -Math.sin(fPhaseRaw) * 0.26;
    const fChestTwistY = -Math.sin(fPhaseRaw) * 0.24;
    const fBodyRotX = 1.54 + Math.cos(fKickPhase) * 0.03;
    const fBodyYShift = Math.sin(fKickPhase * 0.5) * 0.015;
    // Periodic side breath turn every 2 stroke cycles on Left-shoulder-up roll
    const fBreathGate = Math.max(0, Math.sin(anim.swimTime * 0.525 - 0.4));
    const fHeadRotX = -0.78 + fBreathGate * 0.12;
    const fHeadRotY = -fRollAngle * 0.52 + fBreathGate * fRollAngle * 1.35;

    const fFreeForearmLX = solveFreestyleArmIK(fCycleU, true, _swimFreeQuatL);
    const fFreeForearmRX = solveFreestyleArmIK(fCycleUR, false, _swimFreeQuatR);
    const freestyleArmW = waterPoseW * swimFrac * sm * freestyleW * (1 - swimBackTotalW);
    const otherSwimW = mermaidW + turtleW;
    const invOtherSwimW = otherSwimW > 0.001 ? 1 / otherSwimW : 0;

    const fThighL = 0.08 + Math.sin(fKickPhase) * 0.24;
    const fKneeL = 0.16 + Math.max(0, Math.sin(fKickPhase - 0.7)) * 0.32;
    const fFootL = 0.56 + Math.sin(fKickPhase - 1.1) * 0.20;
    const fThighR = 0.08 - Math.sin(fKickPhase) * 0.24;
    const fKneeR = 0.16 + Math.max(0, -Math.sin(fKickPhase - 0.7)) * 0.32;
    const fFootR = 0.56 - Math.sin(fKickPhase - 1.1) * 0.20;

    // Submerged Turtle / Breaststroke Dig Pose Geometry (Wide scooping open arms + wide frog-kick legs)
    const tPhase = anim.swimTime * 0.88;
    const tBodyRotX = 1.50 + Math.cos(tPhase) * 0.09;
    const tBodyYShift = -Math.sin(tPhase) * 0.032;
    const tChestRotX = Math.cos(tPhase) * 0.10;
    const tHeadRotX = -0.66 - Math.cos(tPhase) * 0.10;
    const tArmX = -1.72 - Math.cos(tPhase) * 1.05;
    const tArmOutZ = 0.68 + Math.sin(tPhase) * 0.52;
    const tArmYawY = Math.sin(tPhase) * 0.28;
    const tForearmX = -0.66 - Math.sin(tPhase) * 0.34 + Math.cos(tPhase) * 0.22;
    const tFrogOpen = 0.5 - 0.5 * Math.cos(tPhase + 0.5);
    const tFrogKickDrive = Math.max(0, Math.sin(tPhase - 0.25));
    const tThighX = 0.06 - tFrogKickDrive * 0.42 + Math.max(0, -Math.sin(tPhase - 0.25)) * 0.16;
    const tKneeX = 0.14 + Math.max(0, Math.sin(tPhase - 0.1)) * 1.06;
    const tFootX = 0.54 - tFrogKickDrive * 0.38;
    const tLegOutZ = 0.10 + tFrogOpen * 0.48 + tFrogKickDrive * 0.16;

    // Combine Normalized Swimming Styles (Mermaid + Freestyle + Turtle)
    const swimActiveBodyRotX = mBodyRotX * mermaidW + fBodyRotX * freestyleW + tBodyRotX * turtleW;
    const swimActiveBodyRollY = fRollAngle * freestyleW;
    const swimActiveChestRotX = mChestRotX * mermaidW + tChestRotX * turtleW;
    const swimActiveChestTwistY = fChestTwistY * freestyleW;
    const swimActiveHeadRotX = mHeadRotX * mermaidW + fHeadRotX * freestyleW + tHeadRotX * turtleW;
    const swimActiveHeadRotY = fHeadRotY * freestyleW;
    const swimActiveYShift = mBodyYShift * mermaidW + fBodyYShift * freestyleW + tBodyYShift * turtleW;

    // Stationary Buoyant Treading Water Pose (smoothly transitions upright when stopped in water)
    const treadPhase = elapsed * 2.55;
    const treadBodyRotX = 0.26 + Math.sin(treadPhase * 0.7) * 0.04;
    const treadBobY = Math.sin(treadPhase) * 0.032;
    const treadHeadRotX = (t ? THREE.MathUtils.clamp(-t.pitch, -0.55, 0.55) : 0) - 0.18;
    const treadArmLX = -0.58 + Math.sin(treadPhase) * 0.16;
    const treadArmRX = -0.58 - Math.sin(treadPhase) * 0.16;
    const treadArmLZ = 0.36 + Math.cos(treadPhase) * 0.18;
    const treadArmRZ = -(0.36 - Math.cos(treadPhase) * 0.18);
    const treadForearmLX = -0.52 + Math.cos(treadPhase) * 0.14;
    const treadForearmRX = -0.52 - Math.cos(treadPhase) * 0.14;
    const treadThighL = -0.22 + Math.sin(treadPhase * 1.15) * 0.24;
    const treadThighR = -0.22 - Math.sin(treadPhase * 1.15) * 0.24;
    const treadKneeL = 0.46 + Math.max(0, Math.cos(treadPhase * 1.15)) * 0.28;
    const treadKneeR = 0.46 + Math.max(0, -Math.cos(treadPhase * 1.15)) * 0.28;
    const treadFootL = 0.34 + Math.sin(treadPhase * 1.15) * 0.12;
    const treadFootR = 0.34 - Math.sin(treadPhase * 1.15) * 0.12;

    // Blend Stationary Tread <-> Active Multi-Style Swim
    const waterLookPitchBias =
      t && isSwimmingTarget && t.isSubmerged ? THREE.MathUtils.clamp(-t.pitch * 0.55 * sm, -0.45, 0.45) : 0;
    const fwdSwimBodyRotX = THREE.MathUtils.lerp(treadBodyRotX, swimActiveBodyRotX, sm) + waterLookPitchBias;
    const swimDiagWeight = sm * (1 - swimBackTotalW);
    const swimDiagRotZ = -anim.swimHeadingYaw * Math.sin(Math.max(0, fwdSwimBodyRotX)) * swimDiagWeight;
    const swimDiagYawY = anim.swimHeadingYaw * Math.cos(fwdSwimBodyRotX) * swimDiagWeight;
    const swimDiagBankRoll = -anim.swimHeadingYaw * 0.22 * swimDiagWeight;
    const swimDiagHeadCounterY = anim.swimHeadingYaw * 0.62 * swimDiagWeight;

    // 3rd/2nd-Person Backward Swim (Stage 1: Water Drag Brake -> Stage 2: Straight Level Alignment -> Stage 3: Arms in Retreat + Legs Forward)
    const bt = anim.swimBackTime;
    const backDiagYaw = -sideDirSign * wSide * 0.26 * swimBackDriveW;
    const backDiagBank = -sideDirSign * wSide * 0.06 * swimBackDriveW;
    const backStageStraightRotX = 0.08;
    const backStageDriveRotX = -0.14 + Math.cos(bt) * 0.055;
    const backSwimBodyRotX = THREE.MathUtils.lerp(backStageStraightRotX, backStageDriveRotX, swimBackDriveW);
    const backSwimBodyRotY = backDiagYaw;
    const backSwimBodyRotZ = backDiagBank;
    const backSwimChestRotX = (-0.04 + Math.sin(bt) * 0.055) * swimBackDriveW;
    const backSwimChestRotY = Math.sin(bt) * 0.06 * swimBackDriveW - backDiagYaw * 0.42;
    const backSwimHeadRotX =
      (t ? THREE.MathUtils.clamp(-t.pitch * 0.45, -0.4, 0.4) : 0) -
      0.08 +
      (0.06 - Math.cos(bt) * 0.04) * swimBackDriveW;
    const backSwimHeadRotY = -backDiagYaw * 0.55;
    const backSwimYShift = (Math.sin(bt) * 0.036 - 0.02) * swimBackDriveW;

    const backStraightArmX = 0.22;
    const backDriveArmLX = 0.56 + Math.sin(bt) * 0.26;
    const backDriveArmRX = 0.56 - Math.sin(bt) * 0.26;
    const backDriveArmLZ = 0.30 + (0.5 + 0.5 * Math.cos(bt)) * 0.28;
    const backDriveArmRZ = -(0.30 + (0.5 - 0.5 * Math.cos(bt)) * 0.28);
    const backDriveArmLY = -0.18 * Math.cos(bt);
    const backDriveArmRY = -0.18 * Math.cos(bt);
    const backDriveForearmLX = -0.58 - Math.cos(bt) * 0.24;
    const backDriveForearmRX = -0.58 + Math.cos(bt) * 0.24;

    const backArmLX = THREE.MathUtils.lerp(backStraightArmX, backDriveArmLX, swimBackDriveW);
    const backArmRX = THREE.MathUtils.lerp(backStraightArmX, backDriveArmRX, swimBackDriveW);
    const backArmLY = backDriveArmLY * swimBackDriveW;
    const backArmRY = backDriveArmRY * swimBackDriveW;
    const backArmLZ = THREE.MathUtils.lerp(0.20, backDriveArmLZ, swimBackDriveW);
    const backArmRZ = THREE.MathUtils.lerp(-0.20, backDriveArmRZ, swimBackDriveW);
    const backForearmLX = THREE.MathUtils.lerp(-0.30, backDriveForearmLX, swimBackDriveW);
    const backForearmRX = THREE.MathUtils.lerp(-0.30, backDriveForearmRX, swimBackDriveW);

    const backThighL = THREE.MathUtils.lerp(0.04, -0.62 - Math.sin(bt * 1.35) * 0.26, swimBackDriveW);
    const backThighR = THREE.MathUtils.lerp(0.04, -0.62 + Math.sin(bt * 1.35) * 0.26, swimBackDriveW);
    const backKneeL = THREE.MathUtils.lerp(0.10, 0.42 + Math.max(0, Math.cos(bt * 1.35)) * 0.42, swimBackDriveW);
    const backKneeR = THREE.MathUtils.lerp(0.10, 0.42 + Math.max(0, -Math.cos(bt * 1.35)) * 0.42, swimBackDriveW);
    const backFootL = THREE.MathUtils.lerp(0.32, 0.44 + Math.sin(bt * 1.35 - 0.5) * 0.24, swimBackDriveW);
    const backFootR = THREE.MathUtils.lerp(0.32, 0.44 - Math.sin(bt * 1.35 - 0.5) * 0.24, swimBackDriveW);

    const swimFinalBodyRotX = THREE.MathUtils.lerp(fwdSwimBodyRotX, backSwimBodyRotX, swimBackTotalW);
    const swimFinalBodyRollY =
      THREE.MathUtils.lerp(swimActiveBodyRollY * sm + swimDiagYawY + swimDiagBankRoll, backSwimBodyRotY, swimBackTotalW);
    const swimFinalBodyRotZ = THREE.MathUtils.lerp(swimDiagRotZ, backSwimBodyRotZ, swimBackTotalW);
    const swimFinalChestRotX = THREE.MathUtils.lerp(swimActiveChestRotX * sm, backSwimChestRotX, swimBackTotalW);
    const swimFinalChestTwistY = THREE.MathUtils.lerp(swimActiveChestTwistY * sm, backSwimChestRotY, swimBackTotalW);
    const swimFinalHeadRotX = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(treadHeadRotX, swimActiveHeadRotX, sm),
      backSwimHeadRotX,
      swimBackTotalW
    );
    const swimFinalHeadRotY = THREE.MathUtils.lerp(
      swimActiveHeadRotY * sm + swimDiagHeadCounterY,
      backSwimHeadRotY,
      swimBackTotalW
    );

    // Complementary non-freestyle swim arm Euler base (Freestyle itself uses quaternion SLERP below for branch-free high-elbow IK)
    const nonFreeSwimArmX = otherSwimW > 0.001 ? (mArmX * mermaidW + tArmX * turtleW) * invOtherSwimW : mArmX;
    const nonFreeSwimArmLY = otherSwimW > 0.001 ? (tArmYawY * turtleW) * invOtherSwimW : 0;
    const nonFreeSwimArmRY = -nonFreeSwimArmLY;
    const nonFreeSwimArmLZ = otherSwimW > 0.001 ? (mArmOutZ * mermaidW + tArmOutZ * turtleW) * invOtherSwimW : mArmOutZ;
    const nonFreeSwimArmRZ = -nonFreeSwimArmLZ;
    const nonFreeSwimForearmX = otherSwimW > 0.001 ? (mForearmX * mermaidW + tForearmX * turtleW) * invOtherSwimW : mForearmX;

    const nonFreeSmWeight = otherSwimW > 0.001 ? sm * Math.min(1, otherSwimW + (1 - sm)) : 0;
    const fwdSwimArmLX = THREE.MathUtils.lerp(treadArmLX, nonFreeSwimArmX, nonFreeSmWeight);
    const fwdSwimArmRX = THREE.MathUtils.lerp(treadArmRX, nonFreeSwimArmX, nonFreeSmWeight);
    const fwdSwimArmLY = nonFreeSwimArmLY * nonFreeSmWeight;
    const fwdSwimArmRY = nonFreeSwimArmRY * nonFreeSmWeight;
    const fwdSwimArmLZ = THREE.MathUtils.lerp(treadArmLZ, nonFreeSwimArmLZ, nonFreeSmWeight);
    const fwdSwimArmRZ = THREE.MathUtils.lerp(treadArmRZ, nonFreeSwimArmRZ, nonFreeSmWeight);
    const fwdSwimForearmLX = THREE.MathUtils.lerp(treadForearmLX, nonFreeSwimForearmX, nonFreeSmWeight);
    const fwdSwimForearmRX = THREE.MathUtils.lerp(treadForearmRX, nonFreeSwimForearmX, nonFreeSmWeight);

    // Blend Forward/Tread Swim Arms -> Water Drag Brake Arms -> Backward Swim Arms
    const swimArmLX = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(fwdSwimArmLX, -0.68, swimBackBrakeW),
      backArmLX,
      swimBackTotalW
    );
    const swimArmRX = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(fwdSwimArmRX, -0.68, swimBackBrakeW),
      backArmRX,
      swimBackTotalW
    );
    const swimArmLY = THREE.MathUtils.lerp(fwdSwimArmLY, backArmLY, swimBackTotalW);
    const swimArmRY = THREE.MathUtils.lerp(fwdSwimArmRY, backArmRY, swimBackTotalW);
    const swimArmLZ = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(fwdSwimArmLZ, 0.52, swimBackBrakeW),
      backArmLZ,
      swimBackTotalW
    );
    const swimArmRZ = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(fwdSwimArmRZ, -0.52, swimBackBrakeW),
      backArmRZ,
      swimBackTotalW
    );
    const swimForearmLX = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(fwdSwimForearmLX, -0.48, swimBackBrakeW),
      backForearmLX,
      swimBackTotalW
    );
    const swimForearmRX = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(fwdSwimForearmRX, -0.48, swimBackBrakeW),
      backForearmRX,
      swimBackTotalW
    );

    const fwdSwimThighL = THREE.MathUtils.lerp(
      treadThighL,
      mThighX * mermaidW + fThighL * freestyleW + tThighX * turtleW,
      sm
    );
    const fwdSwimThighR = THREE.MathUtils.lerp(
      treadThighR,
      mThighX * mermaidW + fThighR * freestyleW + tThighX * turtleW,
      sm
    );
    const fwdSwimKneeL = THREE.MathUtils.lerp(
      treadKneeL,
      mKneeX * mermaidW + fKneeL * freestyleW + tKneeX * turtleW,
      sm
    );
    const fwdSwimKneeR = THREE.MathUtils.lerp(
      treadKneeR,
      mKneeX * mermaidW + fKneeR * freestyleW + tKneeX * turtleW,
      sm
    );
    const fwdSwimFootL = THREE.MathUtils.lerp(
      treadFootL,
      mFootX * mermaidW + fFootL * freestyleW + tFootX * turtleW,
      sm
    );
    const fwdSwimFootR = THREE.MathUtils.lerp(
      treadFootR,
      mFootX * mermaidW + fFootR * freestyleW + tFootX * turtleW,
      sm
    );
    const fwdSwimLegZ = THREE.MathUtils.lerp(
      0.08,
      mLegZ * mermaidW + -0.02 * freestyleW + tLegOutZ * turtleW,
      sm
    );

    const swimThighL = THREE.MathUtils.lerp(fwdSwimThighL, backThighL, swimBackTotalW);
    const swimThighR = THREE.MathUtils.lerp(fwdSwimThighR, backThighR, swimBackTotalW);
    const swimKneeL = THREE.MathUtils.lerp(fwdSwimKneeL, backKneeL, swimBackTotalW);
    const swimKneeR = THREE.MathUtils.lerp(fwdSwimKneeR, backKneeR, swimBackTotalW);
    const swimFootL = THREE.MathUtils.lerp(fwdSwimFootL, backFootL, swimBackTotalW);
    const swimFootR = THREE.MathUtils.lerp(fwdSwimFootR, backFootR, swimBackTotalW);
    const swimLegZ = THREE.MathUtils.lerp(fwdSwimLegZ, 0.055, swimBackTotalW);

    // Final Dive <-> Swim combined Water Target Values
    const wTargetBodyRotX = diveBodyRotX * diveFrac + swimFinalBodyRotX * swimFrac;
    const wTargetBodyRotY = swimFinalBodyRollY * swimFrac;
    const wTargetBodyRotZ = swimFinalBodyRotZ * swimFrac;
    const wTargetChestRotX = diveChestRotX * diveFrac + swimFinalChestRotX * swimFrac;
    const wTargetChestRotY = swimFinalChestTwistY * swimFrac;
    const wTargetHeadRotX = diveHeadRotX * diveFrac + swimFinalHeadRotX * swimFrac;
    const wTargetHeadRotY = swimFinalHeadRotY * swimFrac;

    const fwdSwimBodyY =
      THREE.MathUtils.lerp(0.80, 0.58, sm) * legLenScale +
      THREE.MathUtils.lerp(treadBobY, swimActiveYShift, sm);
    const backSwimBodyY =
      THREE.MathUtils.lerp(0.76, 0.70, swimBackDriveW) * legLenScale + backSwimYShift;
    const wTargetBodyY =
      (standingBodyY - 0.12 * divePitchPhase) * diveFrac +
      THREE.MathUtils.lerp(fwdSwimBodyY, backSwimBodyY, swimBackTotalW) * swimFrac;

    const wTargetArmLX = diveArmX * diveFrac + swimArmLX * swimFrac;
    const wTargetArmRX = diveArmX * diveFrac + swimArmRX * swimFrac;
    const wTargetArmLY = swimArmLY * swimFrac;
    const wTargetArmRY = swimArmRY * swimFrac;
    const wTargetArmLZ = -diveArmInZ * diveFrac + swimArmLZ * swimFrac;
    const wTargetArmRZ = diveArmInZ * diveFrac + swimArmRZ * swimFrac;
    const wTargetForearmLX = diveForearmX * diveFrac + swimForearmLX * swimFrac;
    const wTargetForearmRX = diveForearmX * diveFrac + swimForearmRX * swimFrac;

    const wTargetThighL = diveThighX * diveFrac + swimThighL * swimFrac;
    const wTargetThighR = diveThighX * diveFrac + swimThighR * swimFrac;
    const wTargetKneeL = diveKneeX * diveFrac + swimKneeL * swimFrac;
    const wTargetKneeR = diveKneeX * diveFrac + swimKneeR * swimFrac;
    const wTargetFootL = diveFootX * diveFrac + swimFootL * swimFrac;
    const wTargetFootR = diveFootX * diveFrac + swimFootR * swimFrac;
    const wTargetLegZ = -0.055 * diveFrac + swimLegZ * swimFrac;

    // Compute ground/air/water target transforms for body & head (later blended with mount/seat & damped)
    const airMaskLand = (1 - anim.jumpLerp) * (1 - cfW);
    const strideLowerY =
      (0.028 * walkGaitW + 0.062 * runGaitW + 0.088 * fastGaitW) *
      anim.moveLerp *
      airMaskLand *
      (1 - brakeT) *
      (1 - anim.crouchLerp * 0.85) *
      legLenScale;
    const stealthStepBounce = stepBounce * (1 - anim.crouchLerp * 0.82);
    const baseY =
      standingBodyY -
      crouchDropY -
      landDropY -
      brakeDropY -
      strideLowerY +
      stealthStepBounce * (1 - brakeT) * airMaskLand -
      anim.stepDownLerp * 0.04;
    const extraY = (bodyDelta?.position?.[1] ?? 0) * (1 - anim.moveLerp * 0.5);
    const landBodyPosY = baseY - surgeBodyDropY - fastAthleticDropY + extraY;
    const landBodyRotX =
      THREE.MathUtils.lerp(0, crouchPelvisPitch, anim.crouchLerp) +
      ageBodyLean * (1 - anim.crouchLerp * 0.5) +
      forwardLeanX * (1 - brakeT) * airMaskLand +
      surgeBodyPitchX +
      brakeBodyLeanX +
      jumpBodyLeanX +
      controlledFallBodyLeanX +
      landBodyLeanX +
      (bodyDelta?.rotation?.[0] ?? 0) * anim.moveLerp;
    const controlledFallYawY = (controlledLeadIsLeft ? -0.08 : 0.08) * cfW;
    const landBodyRotY =
      hipTwistY * (1 - brakeT) * airMaskLand +
      jumpHipYawY +
      controlledFallYawY +
      brakeBodyYawY +
      (bodyDelta?.rotation?.[1] ?? 0) * anim.moveLerp +
      (ambientSample ? ambientSample.bodyYaw * (1 - anim.moveLerp) : 0);
    const idleSwayAtten = 1 - idleFidgetRuntimeRef.current.blend * 0.75;
    // Route slow stationary chest breath-sway strictly to upper torso (chestRef.rotation.z) so pelvis & feet stay rock-steady
    const idleWeightSwayZ =
      !ambientSample ? Math.sin(elapsed * 0.85) * 0.009 * (1 - anim.moveLerp) * (1 - anim.crouchLerp * 0.82) * idleSwayAtten : 0;
    const controlledFallRollZ = Math.sin(elapsed * 3.8) * 0.025 * cfW;
    const landBodyRotZ =
      hipSwayZ * (1 - anim.crouchLerp * 0.45) * (1 - brakeT) * airMaskLand +
      jumpRollZ +
      controlledFallRollZ +
      (bodyDelta?.rotation?.[2] ?? 0) * anim.moveLerp +
      (ambientSample ? ambientSample.bodyRollZ * (1 - anim.moveLerp) : 0);

    let targetBodyX =
      hipWeightShiftX *
      (1 - anim.crouchLerp * 0.45) *
      (1 - brakeT) *
      airMaskLand *
      (1 - waterPoseW) *
      (1 - anim.dodgeBlend) *
      (1 - anim.counterAttackBlend) *
      (1 - anim.kickBlend) *
      (activeFinisherRole === 'none' ? 1 : 0);
    let targetBodyY = THREE.MathUtils.lerp(landBodyPosY, wTargetBodyY, waterPoseW);
    let targetBodyZ = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(0, -0.055, anim.crouchLerp),
      0.04 * swimFrac * (1 - swimBackTotalW),
      waterPoseW
    );
    let targetBodyRotX = THREE.MathUtils.lerp(landBodyRotX, wTargetBodyRotX, waterPoseW);
    let targetBodyRotY = THREE.MathUtils.lerp(landBodyRotY, wTargetBodyRotY, waterPoseW);
    let targetBodyRotZ = THREE.MathUtils.lerp(landBodyRotZ, wTargetBodyRotZ, waterPoseW);

    const pitchClamp = t?.cameraMode === '1st' ? 1.05 : 0.85;
    const lookPitch = t ? THREE.MathUtils.clamp(-t.pitch, -pitchClamp, pitchClamp) : 0;
    // headRef is a child of bodyGroupRef (sibling of chestRef), so counter only crouchPelvisPitch
    const crouchCounterX = -(crouchPelvisPitch * 0.96) * anim.crouchLerp;
    const headLookYaw = t?.headYawRelative ?? 0;
    if (headRef.current) {
      headRef.current.scale.set(headScaleX, headScaleY, headScaleZ);
      headRef.current.position.set(0, headAgePosY, headAgePosZ);
    }
    const landHeadX =
      lookPitch * (1 - cfW * 0.65) +
      crouchCounterX -
      ageBodyLean * 0.65 * (1 - anim.crouchLerp * 0.5) +
      ageSpineCurve * 0.10 * (1 - anim.crouchLerp * 0.5) -
      forwardLeanX * 0.45 * (1 - brakeT) * airMaskLand -
      surgeBodyPitchX * 0.55 -
      brakeBodyLeanX * 0.72 -
      takeoffImpulse * jumpPoseW * 0.08 +
      descentProgress * jumpPoseW * 0.13 +
      (0.32 + 0.08 * controlledApproach) * cfW -
      landBodyLeanX * 0.32 +
      (headDelta?.rotation?.[0] ?? 0) * anim.moveLerp +
      (ambientSample ? ambientSample.headPitch * (1 - anim.moveLerp) : 0);
    const landHeadY =
      headLookYaw -
      dirBodyYawY * airMaskLand * (1 - brakeT) -
      (hipTwistY - dirBodyYawY) * airMaskLand * (1 - brakeT) -
      stealthBladeHipY * (1 - airMaskLand) -
      stealthBladeChestY -
      jumpHipYawY * 0.90 -
      controlledFallYawY * 0.85 -
      brakeBodyYawY * 0.85 +
      (headDelta?.rotation?.[1] ?? 0) * anim.moveLerp +
      (ambientSample ? ambientSample.headYaw * (1 - anim.moveLerp) : 0);
    const landHeadZ =
      -hipSwayZ * airMaskLand * (1 - brakeT) -
      jumpRollZ -
      controlledFallRollZ -
      idleWeightSwayZ * 0.72;

    let targetHeadRotX = THREE.MathUtils.lerp(landHeadX, wTargetHeadRotX, waterPoseW);
    let targetHeadRotY = THREE.MathUtils.lerp(landHeadY, wTargetHeadRotY, waterPoseW);
    let targetHeadRotZ = THREE.MathUtils.lerp(landHeadZ, -wTargetBodyRotY * 0.25, waterPoseW);

    // Secondary physics for Cape, Coat Tails, and Long Hair
    const isMounted = Boolean(t?.isMountedOnHorse) || isPreviewMount;
    const horseWalkPhase = isPreviewMount ? elapsed * 8.0 : t?.horseWalkPhase ?? 0;
    const horseGallop = isPreviewMount ? 0.7 : t?.horseGallopFactor ?? 0;
    const horseRear = t?.horseRearProgress ?? 0;
    const airFallFlare =
      !isGroundedEffective && !inSwimOrDiveNow && vertVel < -0.5
        ? THREE.MathUtils.clamp((-vertVel - 0.5) * 0.042, 0, 0.42)
        : 0;
    const airRiseTrail = takeoffImpulse * anim.jumpLerp * 0.12;

    if (capePivotRef.current) {
      const landCapeLift = isMounted
        ? 0.42 + horseGallop * 0.45 + Math.sin(horseWalkPhase * 2) * 0.12
        : 0.12 +
          anim.moveLerp * THREE.MathUtils.lerp(0.34, 0.62, anim.sprintLerp) +
          Math.abs(Math.sin(anim.walkTime)) * 0.14 * anim.moveLerp +
          brakeT * 0.18 +
          airRiseTrail +
          airFallFlare;
      const swimCapeLift = 0.06 + Math.sin(anim.swimTime * 1.15 - 0.9) * 0.11 * sm;
      capePivotRef.current.rotation.x =
        THREE.MathUtils.lerp(landCapeLift, swimCapeLift, waterPoseW) + Math.sin(elapsed * 2.6) * 0.03;
      capePivotRef.current.rotation.z = THREE.MathUtils.lerp(
        Math.cos(anim.walkTime) * 0.06 * anim.moveLerp,
        Math.sin(anim.swimTime) * 0.05 * sm,
        waterPoseW
      );
    }

    if (coatTailRef.current) {
      const landTailFlare = isMounted
        ? 0.35 + horseGallop * 0.22
        : anim.moveLerp * THREE.MathUtils.lerp(0.20, 0.30, anim.sprintLerp) +
          Math.abs(Math.sin(anim.walkTime)) * 0.12 * anim.moveLerp +
          airFallFlare * 0.65;
      const swimTailFlare = 0.08 + Math.sin(anim.swimTime * 1.15 - 1.1) * 0.10 * sm;
      coatTailRef.current.rotation.x = THREE.MathUtils.lerp(landTailFlare, swimTailFlare, waterPoseW);
    }

    const stepHairPhysics = () => {
      if (!headRef.current || !hairPhysicsRef.current) return;
      hairPhysicsRef.current.step({
        delta,
        elapsed,
        headObject: headRef.current,
        bodyObject: bodyGroupRef.current,
        hairBackFlowGroup: hairBackFlowRef.current,
        worldVelocityHint: t?.vel ?? null,
        onGround: isGroundedEffective,
        isMoving: isMovingEffective,
        isSprinting,
        isMounted,
        horseGallop,
        horseWalkPhase,
        landingLerp: anim.landingLerp,
        walkTime: anim.walkTime,
        moveLerp: anim.moveLerp,
        sprintLerp: anim.sprintLerp,
        previewPose: props.previewPose,
      });
    };

    // Second-order damped spring physics for female bust bounce/sway during walking, running, jumping & breathing
    const bustSizeCur = THREE.MathUtils.clamp(cfg.bustSize ?? 0.55, 0, 1);
    const bustDepthCur = cfg.gender === 'female' && bustSizeCur > 0.03 ? 0.024 + bustSizeCur * 0.096 : 0;
    const bustRestY = 0.125 - bustSizeCur * 0.015;
    const bustRestZ = 0.125 + bustDepthCur * 0.14;
    const stepBustPhysics = (bodyYNow: number, bodyTwistNow: number, impactDrive = 0) => {
      const bp = bustPhysRef.current;
      const dt = Math.min(delta, 0.04);
      if (dt <= 0 || bustDepthCur <= 0) return;

      const velYNow = (bodyYNow - bp.prevBodyY) / dt;
      const accY = THREE.MathUtils.clamp((velYNow - bp.prevVelY) / dt, -22, 22);
      const velYaw = THREE.MathUtils.clamp((bodyTwistNow - bp.prevYaw) / dt, -8, 8);
      bp.prevBodyY = bodyYNow;
      bp.prevVelY = velYNow;
      bp.prevYaw = bodyTwistNow;

      // Larger bust has slightly lower natural resonant frequency & fuller travel; small bust is firmer
      const ampScale = 0.25 + bustSizeCur * 0.85;
      const stiffnessY = THREE.MathUtils.lerp(185, 112, bustSizeCur);
      const dampingY = THREE.MathUtils.lerp(15.0, 9.6, bustSizeCur);
      const stiffnessZ = THREE.MathUtils.lerp(165, 108, bustSizeCur);
      const dampingZ = THREE.MathUtils.lerp(14.0, 10.0, bustSizeCur);

      // Gait vertical double-pulse (every footstep sends upward shock through ribcage) + subtle L/R stride phase offset
      const strideFootImpact =
        -Math.cos(anim.walkTime * 2) * (0.45 + anim.sprintLerp * 1.45) * anim.moveLerp;
      const asymL = Math.sin(anim.walkTime) * (0.32 + anim.sprintLerp * 0.72) * anim.moveLerp;
      const asymR = -asymL;
      const breathPushY = breathWave * 0.08 * breathAmpScale;
      const landJolt = -anim.landingLerp * 1.6;
      const mountDrive = isMounted ? Math.sin(horseWalkPhase * 2) * (0.45 + horseGallop * 1.25) : 0;

      const driveCommonY = (-accY * 0.065 + strideFootImpact + breathPushY + landJolt + mountDrive + impactDrive) * ampScale;
      const driveYL = driveCommonY + asymL * 0.55 * ampScale;
      const driveYR = driveCommonY + asymR * 0.55 * ampScale;

      const ayL = -stiffnessY * bp.yL - dampingY * bp.vyL + driveYL;
      bp.vyL += ayL * dt;
      bp.yL = THREE.MathUtils.clamp(bp.yL + bp.vyL * dt, -0.022, 0.022);

      const ayR = -stiffnessY * bp.yR - dampingY * bp.vyR + driveYR;
      bp.vyR += ayR * dt;
      bp.yR = THREE.MathUtils.clamp(bp.yR + bp.vyR * dt, -0.022, 0.022);

      const forwardBounceDrive =
        (Math.abs(bp.vyL + bp.vyR) * 0.16 +
          (isSprinting ? 0.18 : 0.06) * anim.moveLerp +
          Math.abs(accY) * 0.015) *
        ampScale;
      const az = -stiffnessZ * bp.z - dampingZ * bp.vz + forwardBounceDrive;
      bp.vz += az * dt;
      bp.z = THREE.MathUtils.clamp(bp.z + bp.vz * dt, -0.006, 0.016);

      const lateralDrive = (-velYaw * 0.06 - hipSwayZ * 1.8) * ampScale;
      const ax = -140 * bp.x - 11.5 * bp.vx + lateralDrive;
      bp.vx += ax * dt;
      bp.x = THREE.MathUtils.clamp(bp.x + bp.vx * dt, -0.011, 0.011);

      if (leftBustRef.current) {
        leftBustRef.current.position.set(0.116 + bp.x, bustRestY + bp.yL, bustRestZ + bp.z);
        leftBustRef.current.rotation.set(-bp.yL * 6.8, 0.05 + bp.x * 2.5, -bp.x * 3.8);
        leftBustRef.current.scale.set(
          1 - bp.yL * 1.1,
          1 + bp.yL * 1.8,
          1 + bp.z * 2.4
        );
      }
      if (rightBustRef.current) {
        rightBustRef.current.position.set(-0.116 + bp.x, bustRestY + bp.yR, bustRestZ + bp.z);
        rightBustRef.current.rotation.set(-bp.yR * 6.8, -0.05 + bp.x * 2.5, -bp.x * 3.8);
        rightBustRef.current.scale.set(
          1 - bp.yR * 1.1,
          1 + bp.yR * 1.8,
          1 + bp.z * 2.4
        );
      }
    };

    // Distinct 3-Gait Forward Locomotion (C1-smooth ankle/knee curves, late-swing peak forward extension & clean ground strike):
    // 1) Walk: Confident smooth stroll with extended late-swing reach & natural heel-to-toe roll
    // 2) Run: Fluid athletic stride compensating torso lean so feet peak forward in swing & strike ground level
    // 3) Fast Sprint: Long-striding powerful sprint with high forward knee drive & crisp ground pawback
    const walkReachAgeMult = THREE.MathUtils.lerp(1.0, ageProf.walkAnimMult, 0.35);
    const runReachAgeMult = THREE.MathUtils.lerp(walkReachAgeMult, ageProf.sprintStrideMult, 0.55);
    const sprintReachAgeMult = ageProf.sprintStrideMult;
    const gaitBodyLeanBias = forwardLeanX;

    const computeWalkGait = (phase: number) => {
      const p = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const wStrikeThigh = -0.48 * walkReachAgeMult;
      const wSwingReachExtra = 0.11 * walkReachAgeMult;
      const wBackReach = 0.34 * walkReachAgeMult;
      const wStrikeKnee = 0.06;
      const wPushKnee = 0.24;
      const wStrikeFootWorld = -0.16; // gentle heel-strike toe lift
      const wPushFootWorld = 0.34;   // smooth toe push-off
      const leanComp = gaitBodyLeanBias;

      if (p < Math.PI) {
        const s = p / Math.PI; // 0 -> 1
        const stanceProg = s * 0.82 + 0.18 * (0.5 - 0.5 * Math.cos(s * Math.PI));
        const thighX = THREE.MathUtils.lerp(wStrikeThigh, wBackReach, stanceProg);
        const acceptYield = Math.sin(Math.min(1, s / 0.48) * Math.PI) * 0.075;
        const pushEase = s > 0.60 ? smooth01((s - 0.60) / 0.40) : 0;
        const kneeX = wStrikeKnee * (1 - s) + acceptYield + pushEase * wPushKnee;

        let worldFootPitch = 0;
        if (s < 0.16) {
          worldFootPitch = THREE.MathUtils.lerp(wStrikeFootWorld, 0, smooth01(s / 0.16));
        } else if (s > 0.60) {
          worldFootPitch = THREE.MathUtils.lerp(0, wPushFootWorld, pushEase);
        }
        const footX = worldFootPitch - leanComp - thighX - kneeX;
        return { thighX, kneeX, footX };
      } else {
        const w = (p - Math.PI) / Math.PI; // 0 -> 1
        const swingEase = 0.5 - 0.5 * Math.cos(Math.pow(w, 0.84) * Math.PI);
        const thighX =
          THREE.MathUtils.lerp(wBackReach, wStrikeThigh, swingEase) -
          Math.sin(w * w * Math.PI) * wSwingReachExtra;
        const baseKnee = THREE.MathUtils.lerp(wPushKnee, wStrikeKnee, smooth01(w));
        const kneeX = baseKnee + Math.sin(Math.pow(w, 0.72) * Math.PI) * 0.38;
        const worldFootPitch =
          THREE.MathUtils.lerp(wPushFootWorld, wStrikeFootWorld, Math.pow(w, 0.76)) -
          Math.sin(w * Math.PI) * 0.05;
        const footX = worldFootPitch - leanComp - thighX - kneeX;
        return { thighX, kneeX, footX };
      }
    };

    const computeSpringGait = (
      phase: number,
      gStrikeThigh: number,
      gSwingReachExtra: number,
      gBackReach: number,
      gStanceCushion: number,
      gPushKnee: number,
      gPushFootWorld: number,
      gSwingKnee: number,
      gPreStrikeKnee: number,
      gStrikeFootWorld: number,
      gSwingClear: number
    ) => {
      const p = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const leanComp = gaitBodyLeanBias;
      if (p < Math.PI) {
        const s = p / Math.PI;
        const stanceProg = s * 0.80 + 0.20 * (0.5 - 0.5 * Math.cos(s * Math.PI));
        const thighX = THREE.MathUtils.lerp(gStrikeThigh, gBackReach, stanceProg);
        const cushion = Math.sin(Math.min(1, s / 0.54) * Math.PI) * gStanceCushion;
        const pushEase = s > 0.58 ? smooth01((s - 0.58) / 0.42) : 0;
        const kneeX = gPreStrikeKnee * (1 - s) + cushion + pushEase * gPushKnee;

        let worldFootPitch = 0;
        if (s < 0.16) {
          worldFootPitch = THREE.MathUtils.lerp(gStrikeFootWorld, 0, smooth01(s / 0.16));
        } else if (s > 0.58) {
          worldFootPitch = THREE.MathUtils.lerp(0, gPushFootWorld, pushEase);
        }
        const footX = worldFootPitch - leanComp - thighX - kneeX;
        return { thighX, kneeX, footX };
      } else {
        const w = (p - Math.PI) / Math.PI;
        const swingEase = 0.5 - 0.5 * Math.cos(Math.pow(w, 0.80) * Math.PI);
        const thighX =
          THREE.MathUtils.lerp(gBackReach, gStrikeThigh, swingEase) -
          Math.sin(w * w * Math.PI) * gSwingReachExtra;
        const baseKnee = THREE.MathUtils.lerp(gPushKnee, gPreStrikeKnee, smooth01(w));
        const kneeX = baseKnee + Math.sin(Math.pow(w, 0.66) * Math.PI) * gSwingKnee;
        const worldFootPitch =
          THREE.MathUtils.lerp(gPushFootWorld, gStrikeFootWorld, Math.pow(w, 0.72)) -
          Math.sin(w * Math.PI) * gSwingClear;
        const footX = worldFootPitch - leanComp - thighX - kneeX;
        return { thighX, kneeX, footX };
      }
    };

    const computeForwardGait = (phase: number) => {
      const wG = walkGaitW > 0.002 ? computeWalkGait(phase) : null;
      const rG =
        runGaitW > 0.002
          ? computeSpringGait(
              phase,
              -0.66 * runReachAgeMult,
              0.24 * runReachAgeMult,
              0.40 * runReachAgeMult,
              0.22 * runReachAgeMult,
              0.22 * runReachAgeMult,
              0.42,
              0.84 * runReachAgeMult,
              0.14,
              -0.12,
              0.07
            )
          : null;
      const fG =
        fastGaitW > 0.002
          ? computeSpringGait(
              phase,
              -0.78 * sprintReachAgeMult,
              0.34 * sprintReachAgeMult,
              0.48 * sprintReachAgeMult,
              0.26 * sprintReachAgeMult,
              0.26 * sprintReachAgeMult,
              0.48,
              1.04 * sprintReachAgeMult,
              0.16,
              -0.10,
              0.09
            )
          : null;
      return {
        thighX: (wG ? wG.thighX * walkGaitW : 0) + (rG ? rG.thighX * runGaitW : 0) + (fG ? fG.thighX * fastGaitW : 0),
        kneeX: (wG ? wG.kneeX * walkGaitW : 0) + (rG ? rG.kneeX * runGaitW : 0) + (fG ? fG.kneeX * fastGaitW : 0),
        footX: (wG ? wG.footX * walkGaitW : 0) + (rG ? rG.footX * runGaitW : 0) + (fG ? fG.footX * fastGaitW : 0),
      };
    };

    const rawLeftFwd = computeForwardGait(anim.walkTime);
    const rawRightFwd = computeForwardGait(anim.walkTime + Math.PI);

    // Backward Walk Gait (toe-first rear contact, upright counterweight, smooth front-to-back sweep)
    const backFwdReach = -0.34 * walkReachAgeMult;
    const backBackReach = 0.44 * walkReachAgeMult;
    const computeBackwardGait = (phase: number) => {
      const p = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      if (p < Math.PI) {
        const s = p / Math.PI;
        const stanceProg = s * 0.88 + 0.12 * (0.5 - 0.5 * Math.cos(s * Math.PI));
        const thighX = THREE.MathUtils.lerp(backBackReach, backFwdReach, stanceProg);
        const cushion = Math.sin(Math.min(1, s / 0.58) * Math.PI) * 0.14;
        let kneeX = 0.14 * (1 - s) + cushion;
        let footX = -thighX - kneeX;
        if (s < 0.20) {
          const touchBlend = s / 0.20;
          const easeTouch = touchBlend * touchBlend * (3 - 2 * touchBlend);
          footX = THREE.MathUtils.lerp(0.18, footX, easeTouch);
        }
        if (s > 0.72) {
          const rel = (s - 0.72) / 0.28;
          const relEase = rel * rel * (3 - 2 * rel);
          kneeX += relEase * 0.14;
          footX = -thighX - kneeX - relEase * 0.16;
        }
        return { thighX, kneeX, footX };
      } else {
        const w = (p - Math.PI) / Math.PI;
        const swingEase = 0.5 - 0.5 * Math.cos(w * Math.PI);
        const thighX = THREE.MathUtils.lerp(backFwdReach, backBackReach, swingEase);
        const midArc = Math.sin(w * Math.PI);
        const kneeX = 0.14 + 0.44 * midArc;
        const frontLiftFoot = -backFwdReach - 0.14 - 0.16;
        const rearReachFoot = 0.18;
        const footX =
          w < 0.22
            ? THREE.MathUtils.lerp(frontLiftFoot, -0.14, w / 0.22)
            : THREE.MathUtils.lerp(-0.14 * midArc, rearReachFoot, Math.pow((w - 0.22) / 0.78, 1.15));
        return { thighX, kneeX, footX };
      }
    };

    const rawLeftBack = wBack > 0.002 ? computeBackwardGait(anim.walkTime) : rawLeftFwd;
    const rawRightBack = wBack > 0.002 ? computeBackwardGait(anim.walkTime + Math.PI) : rawRightFwd;

    // Lateral Side-Walk Strafe Gait (athletic non-crossing lead & trail step for Left and Right)
    const computeStrafeLeg = (phase: number, isLead: boolean, sideSign: number) => {
      const p = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const wideAbduct = isLead ? 0.36 : 0.32;
      const nearCenter = 0.045;
      if (p < Math.PI) {
        const s = p / Math.PI;
        const ease = s * 0.72 + 0.28 * (0.5 - 0.5 * Math.cos(s * Math.PI));
        const abduct = isLead
          ? THREE.MathUtils.lerp(wideAbduct, nearCenter, ease)
          : THREE.MathUtils.lerp(nearCenter, wideAbduct, ease);
        const legZ = sideSign * abduct;
        const thighX = -0.10 * walkReachAgeMult;
        const kneeX = 0.16 + Math.sin(s * Math.PI) * 0.14;
        const footX = -thighX - kneeX;
        const legY = sideSign * (isLead ? 0.14 : 0.06);
        return { thighX, kneeX, footX, legZ, legY };
      } else {
        const w = (p - Math.PI) / Math.PI;
        const ease = 0.5 - 0.5 * Math.cos(w * Math.PI);
        const abduct = isLead
          ? THREE.MathUtils.lerp(nearCenter, wideAbduct, ease)
          : THREE.MathUtils.lerp(wideAbduct, nearCenter, ease);
        const legZ = sideSign * abduct;
        const liftSin = Math.sin(w * Math.PI);
        const thighX = (-0.10 - 0.18 * liftSin) * walkReachAgeMult;
        const kneeX = 0.16 + 0.38 * liftSin;
        const footX = -thighX - kneeX - 0.18 * liftSin;
        const legY = sideSign * (isLead ? 0.14 : 0.06);
        return { thighX, kneeX, footX, legZ, legY };
      }
    };

    const strafeLL = effWLeft > 0.002 ? computeStrafeLeg(anim.walkTime, true, 1) : null;
    const strafeLR = effWLeft > 0.002 ? computeStrafeLeg(anim.walkTime + Math.PI, false, -1) : null;
    const strafeRL = effWRight > 0.002 ? computeStrafeLeg(anim.walkTime + Math.PI, false, 1) : null;
    const strafeRR = effWRight > 0.002 ? computeStrafeLeg(anim.walkTime, true, -1) : null;

    const diagLegY = sideDirSign * (diagFwd * 0.14 - diagBack * 0.14);
    const diagAbduct = (diagFwd * 0.055 + diagBack * 0.045);

    const blendLeftThigh =
      rawLeftFwd.thighX * effWFwd +
      rawLeftBack.thighX * effWBack +
      (strafeLL ? strafeLL.thighX * effWLeft : 0) +
      (strafeRL ? strafeRL.thighX * effWRight : 0);
    const blendLeftKnee =
      rawLeftFwd.kneeX * effWFwd +
      rawLeftBack.kneeX * effWBack +
      (strafeLL ? strafeLL.kneeX * effWLeft : 0) +
      (strafeRL ? strafeRL.kneeX * effWRight : 0);
    const blendLeftFoot =
      rawLeftFwd.footX * effWFwd +
      rawLeftBack.footX * effWBack +
      (strafeLL ? strafeLL.footX * effWLeft : 0) +
      (strafeRL ? strafeRL.footX * effWRight : 0);
    const blendLeftLegZ =
      (strafeLL ? strafeLL.legZ * effWLeft : 0) +
      (strafeRL ? strafeRL.legZ * effWRight : 0) +
      diagAbduct * Math.max(0, sideDirSign);
    const blendLeftLegY =
      (strafeLL ? strafeLL.legY * effWLeft : 0) +
      (strafeRL ? strafeRL.legY * effWRight : 0) +
      diagLegY;

    const blendRightThigh =
      rawRightFwd.thighX * effWFwd +
      rawRightBack.thighX * effWBack +
      (strafeLR ? strafeLR.thighX * effWLeft : 0) +
      (strafeRR ? strafeRR.thighX * effWRight : 0);
    const blendRightKnee =
      rawRightFwd.kneeX * effWFwd +
      rawRightBack.kneeX * effWBack +
      (strafeLR ? strafeLR.kneeX * effWLeft : 0) +
      (strafeRR ? strafeRR.kneeX * effWRight : 0);
    const blendRightFoot =
      rawRightFwd.footX * effWFwd +
      rawRightBack.footX * effWBack +
      (strafeLR ? strafeLR.footX * effWLeft : 0) +
      (strafeRR ? strafeRR.footX * effWRight : 0);
    const blendRightLegZ =
      (strafeLR ? strafeLR.legZ * effWLeft : 0) +
      (strafeRR ? strafeRR.legZ * effWRight : 0) -
      diagAbduct * Math.max(0, -sideDirSign);
    const blendRightLegY =
      (strafeLR ? strafeLR.legY * effWLeft : 0) +
      (strafeRR ? strafeRR.legY * effWRight : 0) +
      diagLegY;

    // MGSV: The Phantom Pain Deep Low Stealth Crouch Gait & Asymmetric Tactical Stance
    const computeStealthFwdLeg = (phase: number) => {
      const p = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const cStrikeThigh = -1.06 * walkReachAgeMult;
      const cBackThigh = 0.20 * walkReachAgeMult;
      if (p < Math.PI) {
        const s = p / Math.PI;
        const stanceProg = s * 0.84 + 0.16 * (0.5 - 0.5 * Math.cos(s * Math.PI));
        const worldThigh = THREE.MathUtils.lerp(cStrikeThigh, cBackThigh, stanceProg);
        // Deep compressed load-bearing knee bend across stealth crouch stride
        const worldShin = THREE.MathUtils.lerp(0.68, 1.22, s) + Math.sin(s * Math.PI) * 0.12;
        let worldFootPitch = 0;
        if (s < 0.18) {
          worldFootPitch = THREE.MathUtils.lerp(-0.08, 0, smooth01(s / 0.18));
        } else if (s > 0.62) {
          worldFootPitch = THREE.MathUtils.lerp(0, 0.28, smooth01((s - 0.62) / 0.38));
        }
        return {
          thighX: worldThigh - crouchPelvisPitch,
          kneeX: worldShin - worldThigh,
          footX: worldFootPitch - worldShin,
        };
      } else {
        const w = (p - Math.PI) / Math.PI;
        const swingEase = 0.5 - 0.5 * Math.cos(Math.pow(w, 0.86) * Math.PI);
        const worldThigh =
          THREE.MathUtils.lerp(cBackThigh, cStrikeThigh, swingEase) -
          Math.sin(w * Math.PI) * 0.15;
        const baseShin = THREE.MathUtils.lerp(1.22, 0.68, smooth01(w));
        const worldShin = baseShin + Math.sin(Math.pow(w, 0.78) * Math.PI) * 0.48;
        const worldFootPitch = THREE.MathUtils.lerp(0.28, -0.08, Math.pow(w, 0.76));
        return {
          thighX: worldThigh - crouchPelvisPitch,
          kneeX: worldShin - worldThigh,
          footX: worldFootPitch - worldShin,
        };
      }
    };

    const computeStealthBackLeg = (phase: number) => {
      const p = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      if (p < Math.PI) {
        const s = p / Math.PI;
        const worldThigh = THREE.MathUtils.lerp(0.18, -0.96, s);
        const worldShin = THREE.MathUtils.lerp(1.24, 0.70, s) + Math.sin(s * Math.PI) * 0.10;
        const worldFootPitch = s < 0.25 ? THREE.MathUtils.lerp(0.20, 0, s / 0.25) : 0;
        return {
          thighX: worldThigh - crouchPelvisPitch,
          kneeX: worldShin - worldThigh,
          footX: worldFootPitch - worldShin,
        };
      } else {
        const w = (p - Math.PI) / Math.PI;
        const worldThigh = THREE.MathUtils.lerp(-0.96, 0.18, 0.5 - 0.5 * Math.cos(w * Math.PI));
        const worldShin =
          THREE.MathUtils.lerp(0.70, 1.24, smooth01(w)) + Math.sin(w * Math.PI) * 0.44;
        const worldFootPitch = THREE.MathUtils.lerp(-0.10, 0.20, w);
        return {
          thighX: worldThigh - crouchPelvisPitch,
          kneeX: worldShin - worldThigh,
          footX: worldFootPitch - worldShin,
        };
      }
    };

    const computeStealthStrafeLeg = (phase: number, isLead: boolean, sideSign: number) => {
      const p = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const wideAbduct = isLead ? 0.36 : 0.32;
      const nearCenter = 0.06;
      if (p < Math.PI) {
        const s = p / Math.PI;
        const ease = s * 0.72 + 0.28 * (0.5 - 0.5 * Math.cos(s * Math.PI));
        const abduct = isLead
          ? THREE.MathUtils.lerp(wideAbduct, nearCenter, ease)
          : THREE.MathUtils.lerp(nearCenter, wideAbduct, ease);
        const worldThigh = -0.84;
        const worldShin = 1.04 + Math.sin(s * Math.PI) * 0.10;
        return {
          thighX: worldThigh - crouchPelvisPitch,
          kneeX: worldShin - worldThigh,
          footX: -worldShin,
          legZ: sideSign * abduct,
          legY: sideSign * (isLead ? 0.12 : 0.05),
        };
      } else {
        const w = (p - Math.PI) / Math.PI;
        const ease = 0.5 - 0.5 * Math.cos(w * Math.PI);
        const abduct = isLead
          ? THREE.MathUtils.lerp(nearCenter, wideAbduct, ease)
          : THREE.MathUtils.lerp(wideAbduct, nearCenter, ease);
        const liftSin = Math.sin(w * Math.PI);
        const worldThigh = -0.84 - 0.18 * liftSin;
        const worldShin = 1.04 + 0.42 * liftSin;
        return {
          thighX: worldThigh - crouchPelvisPitch,
          kneeX: worldShin - worldThigh,
          footX: -worldShin - 0.12 * liftSin,
          legZ: sideSign * abduct,
          legY: sideSign * (isLead ? 0.12 : 0.05),
        };
      }
    };

    const crouchW = anim.crouchLerp;
    let stealthLeftThigh = -1.44;
    let stealthLeftKnee = 1.86;
    let stealthLeftFoot = -0.82;
    let stealthLeftLegZ = 0.085;
    let stealthLeftLegY = -0.06;
    let stealthRightThigh = -0.58;
    let stealthRightKnee = 1.54;
    let stealthRightFoot = -1.12;
    let stealthRightLegZ = -0.105;
    let stealthRightLegY = 0.09;

    if (crouchW > 0.005) {
      const sFwdL = computeStealthFwdLeg(anim.walkTime);
      const sFwdR = computeStealthFwdLeg(anim.walkTime + Math.PI);
      const sBackL = wBack > 0.002 ? computeStealthBackLeg(anim.walkTime) : sFwdL;
      const sBackR = wBack > 0.002 ? computeStealthBackLeg(anim.walkTime + Math.PI) : sFwdR;
      const sStrLL = effWLeft > 0.002 ? computeStealthStrafeLeg(anim.walkTime, true, 1) : null;
      const sStrLR = effWLeft > 0.002 ? computeStealthStrafeLeg(anim.walkTime + Math.PI, false, -1) : null;
      const sStrRL = effWRight > 0.002 ? computeStealthStrafeLeg(anim.walkTime + Math.PI, false, 1) : null;
      const sStrRR = effWRight > 0.002 ? computeStealthStrafeLeg(anim.walkTime, true, -1) : null;

      const sMoveThighL =
        sFwdL.thighX * effWFwd +
        sBackL.thighX * effWBack +
        (sStrLL ? sStrLL.thighX * effWLeft : 0) +
        (sStrRL ? sStrRL.thighX * effWRight : 0);
      const sMoveKneeL =
        sFwdL.kneeX * effWFwd +
        sBackL.kneeX * effWBack +
        (sStrLL ? sStrLL.kneeX * effWLeft : 0) +
        (sStrRL ? sStrRL.kneeX * effWRight : 0);
      const sMoveFootL =
        sFwdL.footX * effWFwd +
        sBackL.footX * effWBack +
        (sStrLL ? sStrLL.footX * effWLeft : 0) +
        (sStrRL ? sStrRL.footX * effWRight : 0);
      const sMoveLegZL =
        (sStrLL ? sStrLL.legZ * effWLeft : 0) +
        (sStrRL ? sStrRL.legZ * effWRight : 0) +
        diagAbduct * Math.max(0, sideDirSign);
      const sMoveLegYL =
        (sStrLL ? sStrLL.legY * effWLeft : 0) +
        (sStrRL ? sStrRL.legY * effWRight : 0) +
        diagLegY;

      const sMoveThighR =
        sFwdR.thighX * effWFwd +
        sBackR.thighX * effWBack +
        (sStrLR ? sStrLR.thighX * effWLeft : 0) +
        (sStrRR ? sStrRR.thighX * effWRight : 0);
      const sMoveKneeR =
        sFwdR.kneeX * effWFwd +
        sBackR.kneeX * effWBack +
        (sStrLR ? sStrLR.kneeX * effWLeft : 0) +
        (sStrRR ? sStrRR.kneeX * effWRight : 0);
      const sMoveFootR =
        sFwdR.footX * effWFwd +
        sBackR.footX * effWBack +
        (sStrLR ? sStrLR.footX * effWLeft : 0) +
        (sStrRR ? sStrRR.footX * effWRight : 0);
      const sMoveLegZR =
        (sStrLR ? sStrLR.legZ * effWLeft : 0) +
        (sStrRR ? sStrRR.legZ * effWRight : 0) -
        diagAbduct * Math.max(0, -sideDirSign);
      const sMoveLegYR =
        (sStrLR ? sStrLR.legY * effWLeft : 0) +
        (sStrRR ? sStrRR.legY * effWRight : 0) +
        diagLegY;

      stealthLeftThigh = THREE.MathUtils.lerp(stealthLeftThigh, sMoveThighL, anim.moveLerp);
      stealthLeftKnee = THREE.MathUtils.lerp(stealthLeftKnee, sMoveKneeL, anim.moveLerp);
      stealthLeftFoot = THREE.MathUtils.lerp(stealthLeftFoot, sMoveFootL, anim.moveLerp);
      stealthLeftLegZ = THREE.MathUtils.lerp(stealthLeftLegZ, sMoveLegZL + 0.04, anim.moveLerp);
      stealthLeftLegY = THREE.MathUtils.lerp(stealthLeftLegY, sMoveLegYL, anim.moveLerp);

      stealthRightThigh = THREE.MathUtils.lerp(stealthRightThigh, sMoveThighR, anim.moveLerp);
      stealthRightKnee = THREE.MathUtils.lerp(stealthRightKnee, sMoveKneeR, anim.moveLerp);
      stealthRightFoot = THREE.MathUtils.lerp(stealthRightFoot, sMoveFootR, anim.moveLerp);
      stealthRightLegZ = THREE.MathUtils.lerp(stealthRightLegZ, sMoveLegZR - 0.04, anim.moveLerp);
      stealthRightLegY = THREE.MathUtils.lerp(stealthRightLegY, sMoveLegYR, anim.moveLerp);
    }

    let leftGait = {
      thighX: THREE.MathUtils.lerp(blendLeftThigh * anim.moveLerp, stealthLeftThigh, crouchW),
      kneeX: THREE.MathUtils.lerp(blendLeftKnee * anim.moveLerp, stealthLeftKnee, crouchW),
      footX: THREE.MathUtils.lerp(blendLeftFoot * anim.moveLerp, stealthLeftFoot, crouchW),
      legZ: THREE.MathUtils.lerp(blendLeftLegZ * anim.moveLerp, stealthLeftLegZ, crouchW),
      legY: THREE.MathUtils.lerp(blendLeftLegY * anim.moveLerp, stealthLeftLegY, crouchW),
    };
    let rightGait = {
      thighX: THREE.MathUtils.lerp(blendRightThigh * anim.moveLerp, stealthRightThigh, crouchW),
      kneeX: THREE.MathUtils.lerp(blendRightKnee * anim.moveLerp, stealthRightKnee, crouchW),
      footX: THREE.MathUtils.lerp(blendRightFoot * anim.moveLerp, stealthRightFoot, crouchW),
      legZ: THREE.MathUtils.lerp(blendRightLegZ * anim.moveLerp, stealthRightLegZ, crouchW),
      legY: THREE.MathUtils.lerp(blendRightLegY * anim.moveLerp, stealthRightLegY, crouchW),
    };

    // Exact Human Contralateral Arm-Leg Synchronization (reversed for backward walk, poised lateral guard for strafing)
    const armPhaseScale = effWFwd * 1.0 - effWBack * 0.65 + (effWLeft - effWRight) * 0.28;
    const leftArmWave = Math.cos(anim.walkTime) * armPhaseScale;
    const rightArmWave = -Math.cos(anim.walkTime) * armPhaseScale;

    const armFwdAmp =
      0.29 * walkReachAgeMult * walkGaitW +
      0.68 * runReachAgeMult * runGaitW +
      1.04 * sprintReachAgeMult * fastGaitW;
    const armBackAmp =
      0.26 * walkReachAgeMult * walkGaitW +
      0.54 * runReachAgeMult * runGaitW +
      0.80 * sprintReachAgeMult * fastGaitW;

    const ageArmForwardHang = -ageSpineCurve * 0.28;
    const ageArmElbowRest = -ageSpineCurve * 0.34;

    const leftArmSwingAngle =
      leftArmWave < 0 ? leftArmWave * armFwdAmp : leftArmWave * armBackAmp;
    const rightArmSwingAngle =
      rightArmWave < 0 ? rightArmWave * armFwdAmp : rightArmWave * armBackAmp;

    const strafeArmRaise = effWSide * -0.14;
    let leftUpperArmX =
      ageArmForwardHang +
      (leftArmSwingAngle + strafeArmRaise) * anim.moveLerp +
      (ambientSample ? ambientSample.leftArmPitch * (1 - anim.moveLerp) : 0);
    let rightUpperArmX =
      ageArmForwardHang +
      (rightArmSwingAngle + strafeArmRaise) * anim.moveLerp +
      (ambientSample ? ambientSample.rightArmPitch * (1 - anim.moveLerp) : 0);

    // Relaxed hanging pendulum forearm in Walk (-0.045..-0.14) vs athletic carried elbow in Run (-0.42..-0.76) vs Fast Sprint pump (-0.58..-1.24)
    const armLagRad = 0.54 * walkGaitW + 0.38 * runGaitW + 0.30 * fastGaitW;
    const leftForearmLagWave = Math.cos(anim.walkTime - armLagRad) * armPhaseScale;
    const rightForearmLagWave = -Math.cos(anim.walkTime - armLagRad) * armPhaseScale;
    const leftForwardPump = 0.5 - 0.5 * THREE.MathUtils.clamp(leftForearmLagWave, -1, 1);
    const rightForwardPump = 0.5 - 0.5 * THREE.MathUtils.clamp(rightForearmLagWave, -1, 1);
    const elbowBaseFlex =
      (-0.045 * walkGaitW - 0.42 * runGaitW - 0.58 * sprintReachAgeMult * fastGaitW) -
      0.14 * effWSide -
      0.08 * effWBack;
    const elbowPumpFlex =
      (-0.095 * walkGaitW - 0.34 * runGaitW - 0.66 * sprintReachAgeMult * fastGaitW) *
      (1 - 0.45 * effWSide);

    let leftForearmX =
      ageArmElbowRest +
      (elbowBaseFlex + leftForwardPump * elbowPumpFlex) * anim.moveLerp +
      (-0.14 - breathArmFlare * 0.4 + (ambientSample ? ambientSample.leftForearmFlex : 0)) * (1 - anim.moveLerp);
    let rightForearmX =
      ageArmElbowRest +
      (elbowBaseFlex + rightForwardPump * elbowPumpFlex) * anim.moveLerp +
      (-0.14 - breathArmFlare * 0.4 + (ambientSample ? ambientSample.rightForearmFlex : 0)) * (1 - anim.moveLerp);

    const armSwingOut = Math.max(
      0.02,
      ((THREE.MathUtils.lerp(0.055, 0.13, anim.sprintLerp) + 0.045 * effWBack + 0.075 * effWSide) * anim.moveLerp +
        0.06 +
        (isFemBody ? 0.042 : 0) +
        (hasCoat && !isSleevelessCoat ? 0.022 : 0) +
        breathArmFlare +
        buildProf.armAbductionOut +
        wideSkirtArmClearance) *
        (1 - crouchW * 0.42) +
        brakeArmOut * brakeT +
        (takeoffImpulse * 0.10 + descentProgress * 0.24) * anim.jumpLerp
    );

    // Explosive Sprint Launch Surge: Powerful rear-leg triple-extension impulse, forward knee drive & aggressive contralateral shoulder/arm punch
    let surgeShoulderProtractL = 0;
    let surgeShoulderProtractR = 0;
    let surgeShoulderLiftL = 0;
    let surgeShoulderLiftR = 0;
    let surgeArmDriveY_L = 0;
    let surgeArmDriveY_R = 0;
    let surgeArmDriveZ_L = 0;
    let surgeArmDriveZ_R = 0;
    if (surgeW > 0.004) {
      const sLegAmp = anim.sprintSurgeIsFast ? 1.0 : 0.74;
      const sArmAmp = anim.sprintSurgeIsFast ? 1.0 : 0.72;
      const pushGait = surgePushIsLeft ? leftGait : rightGait;
      const swingGait = surgePushIsLeft ? rightGait : leftGait;
      // Grounded push leg extends violently backward through knee + ankle; lead leg punches forward
      pushGait.thighX += 0.62 * sLegAmp * surgeW;
      pushGait.kneeX = THREE.MathUtils.lerp(pushGait.kneeX, 0.05, 0.88 * sLegAmp * surgeW);
      pushGait.footX += 0.62 * sLegAmp * surgeW;
      swingGait.thighX -= 0.52 * sLegAmp * surgeW;
      swingGait.kneeX += 0.58 * sLegAmp * surgeW;
      swingGait.footX -= 0.16 * sLegAmp * surgeW;

      // Contralateral aggressive arm punch & shoulder drive: Left leg pushes back -> Left arm & shoulder punch forward, Right arm & shoulder rip back
      if (surgePushIsLeft) {
        leftUpperArmX -= 0.72 * sArmAmp * surgeW;
        leftForearmX -= 0.64 * sArmAmp * surgeW;
        rightUpperArmX += 0.56 * sArmAmp * surgeW;
        rightForearmX -= 0.36 * sArmAmp * surgeW;
        surgeShoulderProtractL = 0.058 * sArmAmp * surgeW;
        surgeShoulderProtractR = -0.048 * sArmAmp * surgeW;
        surgeShoulderLiftL = 0.032 * sArmAmp * surgeW;
        surgeShoulderLiftR = -0.015 * sArmAmp * surgeW;
        surgeArmDriveY_L = -0.22 * sArmAmp * surgeW;
        surgeArmDriveY_R = 0.16 * sArmAmp * surgeW;
        surgeArmDriveZ_L = -0.055 * sArmAmp * surgeW;
        surgeArmDriveZ_R = -0.035 * sArmAmp * surgeW;
      } else {
        rightUpperArmX -= 0.72 * sArmAmp * surgeW;
        rightForearmX -= 0.64 * sArmAmp * surgeW;
        leftUpperArmX += 0.56 * sArmAmp * surgeW;
        leftForearmX -= 0.36 * sArmAmp * surgeW;
        surgeShoulderProtractR = 0.058 * sArmAmp * surgeW;
        surgeShoulderProtractL = -0.048 * sArmAmp * surgeW;
        surgeShoulderLiftR = 0.032 * sArmAmp * surgeW;
        surgeShoulderLiftL = -0.015 * sArmAmp * surgeW;
        surgeArmDriveY_R = 0.22 * sArmAmp * surgeW;
        surgeArmDriveY_L = -0.16 * sArmAmp * surgeW;
        surgeArmDriveZ_R = 0.055 * sArmAmp * surgeW;
        surgeArmDriveZ_L = 0.035 * sArmAmp * surgeW;
      }
    }

    // Abrupt Run-to-Stop Deceleration Pose (front foot anchored ahead while body advances over it & rear leg completes final step)
    if (brakeT > 0.005) {
      if (brkLeadIsLeft) {
        leftGait.thighX = THREE.MathUtils.lerp(leftGait.thighX, brakeFrontThighX, brakeT);
        leftGait.kneeX = THREE.MathUtils.lerp(leftGait.kneeX, brakeFrontKneeX, brakeT);
        leftGait.footX = THREE.MathUtils.lerp(leftGait.footX, brakeFrontFootX, brakeT);
        rightGait.thighX = THREE.MathUtils.lerp(rightGait.thighX, brakeRearThighX, brakeT);
        rightGait.kneeX = THREE.MathUtils.lerp(rightGait.kneeX, brakeRearKneeX, brakeT);
        rightGait.footX = THREE.MathUtils.lerp(rightGait.footX, brakeRearFootX, brakeT);

        // Counterbalance arms in opposition to braking legs, then smoothly settle upright
        leftUpperArmX = THREE.MathUtils.lerp(leftUpperArmX, brakeFrontArmX, brakeT);
        rightUpperArmX = THREE.MathUtils.lerp(rightUpperArmX, brakeOppArmX, brakeT);
        leftForearmX = THREE.MathUtils.lerp(leftForearmX, brakeFrontForearmX, brakeT);
        rightForearmX = THREE.MathUtils.lerp(rightForearmX, brakeOppForearmX, brakeT);
      } else {
        rightGait.thighX = THREE.MathUtils.lerp(rightGait.thighX, brakeFrontThighX, brakeT);
        rightGait.kneeX = THREE.MathUtils.lerp(rightGait.kneeX, brakeFrontKneeX, brakeT);
        rightGait.footX = THREE.MathUtils.lerp(rightGait.footX, brakeFrontFootX, brakeT);
        leftGait.thighX = THREE.MathUtils.lerp(leftGait.thighX, brakeRearThighX, brakeT);
        leftGait.kneeX = THREE.MathUtils.lerp(leftGait.kneeX, brakeRearKneeX, brakeT);
        leftGait.footX = THREE.MathUtils.lerp(leftGait.footX, brakeRearFootX, brakeT);

        rightUpperArmX = THREE.MathUtils.lerp(rightUpperArmX, brakeFrontArmX, brakeT);
        leftUpperArmX = THREE.MathUtils.lerp(leftUpperArmX, brakeOppArmX, brakeT);
        rightForearmX = THREE.MathUtils.lerp(rightForearmX, brakeFrontForearmX, brakeT);
        leftForearmX = THREE.MathUtils.lerp(leftForearmX, brakeOppForearmX, brakeT);
      }
    }

    // Apply Continuous Jump Takeoff Push-Off, Mid-Air Flow & Safe-Landing Reach Kinematics
    if (anim.jumpLerp > 0.01) {
      const jl = anim.jumpLerp;
      const jType = anim.jumpType;
      const leadIsLeft = anim.jumpLeadLeg === 0;
      const pushEnv = takeoffImpulse;
      const bell = launchBell;
      const reach = descentProgress;

      // Live wind-resistance motion if falling past a normal 1-block jump arc
      const fallWind = Math.min(0.14, extendedFall * 0.14);
      const fallWaveA = Math.sin(elapsed * 5.6) * fallWind;
      const fallWaveB = Math.cos(elapsed * 4.8) * fallWind;

      let jAirThigh = 0, jAirKnee = 0, jAirFoot = 0;
      let jPushThigh = 0, jPushKnee = 0, jPushFoot = 0;
      let jArmLeadSideX = 0, jArmPushSideX = 0;
      let jForearmLeadSideX = 0, jForearmPushSideX = 0;

      if (jType === 'standing') {
        // Push leg extends on takeoff then continuously sweeps forward beneath the body toward landing
        jPushThigh = THREE.MathUtils.lerp(0.28, -0.20, reach);
        jPushKnee = 0.06 * pushEnv + 0.44 * bell + 0.46 * reach;
        jPushFoot = 0.46 * pushEnv + 0.12 * bell - 0.06 * reach;

        // Air leg rises continuously to apex drive then unfolds forward/down toward landing contact
        jAirThigh = THREE.MathUtils.lerp(-0.34, -0.44, reach) - 0.38 * bell;
        jAirKnee = THREE.MathUtils.lerp(0.56, 0.36, reach) + 0.56 * bell;
        jAirFoot = 0.16 * bell - 0.12 * reach;

        // Arms sweep upward smoothly on rise, then arc down and forward into landing readiness
        jArmLeadSideX = THREE.MathUtils.lerp(-0.18, -0.18, reach) - 0.34 * bell;
        jForearmLeadSideX = THREE.MathUtils.lerp(-0.34, -0.48, reach) - 0.22 * bell;
        jArmPushSideX = THREE.MathUtils.lerp(-0.28, -0.18, reach) - 0.66 * bell;
        jForearmPushSideX = THREE.MathUtils.lerp(-0.44, -0.48, reach) - 0.34 * bell;
      } else if (jType === 'walk') {
        // Walking jump: grounded stance foot pushes back/down then flows smoothly forward into landing stride
        jPushThigh = THREE.MathUtils.lerp(0.58, -0.20, reach);
        jPushKnee = 0.08 * pushEnv + 0.48 * bell + 0.46 * reach;
        jPushFoot = 0.54 * pushEnv + 0.14 * bell - 0.06 * reach;

        jAirThigh = THREE.MathUtils.lerp(-0.56, -0.44, reach) - 0.38 * bell;
        jAirKnee = THREE.MathUtils.lerp(0.54, 0.34, reach) + 0.44 * bell;
        jAirFoot = 0.08 * bell - 0.12 * reach;

        // Contralateral arm-leg wave sweeps smoothly without stopping at apex
        jArmLeadSideX = THREE.MathUtils.lerp(0.26, -0.18, reach) + 0.28 * bell;
        jForearmLeadSideX = THREE.MathUtils.lerp(-0.24, -0.46, reach) - 0.12 * bell;
        jArmPushSideX = THREE.MathUtils.lerp(-0.46, -0.18, reach) - 0.54 * bell;
        jForearmPushSideX = THREE.MathUtils.lerp(-0.48, -0.48, reach) - 0.30 * bell;
      } else {
        // Running jump: explosive push-off leg sweeps continuously forward; lead knee drives up and unfolds smoothly
        jPushThigh = THREE.MathUtils.lerp(0.86, -0.20, reach);
        jPushKnee = 0.08 * pushEnv + 0.56 * bell + 0.46 * reach;
        jPushFoot = 0.64 * pushEnv + 0.16 * bell - 0.06 * reach;

        jAirThigh = THREE.MathUtils.lerp(-0.82, -0.44, reach) - 0.44 * bell;
        jAirKnee = THREE.MathUtils.lerp(0.72, 0.34, reach) + 0.52 * bell;
        jAirFoot = -0.06 * bell - 0.12 * reach;

        jArmLeadSideX = THREE.MathUtils.lerp(0.42, -0.18, reach) + 0.34 * bell;
        jForearmLeadSideX = THREE.MathUtils.lerp(-0.32, -0.48, reach) - 0.14 * bell;
        jArmPushSideX = THREE.MathUtils.lerp(-0.68, -0.18, reach) - 0.58 * bell;
        jForearmPushSideX = THREE.MathUtils.lerp(-0.64, -0.48, reach) - 0.34 * bell;
      }

      const jThighL = (leadIsLeft ? jAirThigh : jPushThigh) + fallWaveB * 0.25;
      const jKneeL = (leadIsLeft ? jAirKnee : jPushKnee) + fallWaveA * 0.22;
      const jFootL = leadIsLeft ? jAirFoot : jPushFoot;
      const jThighR = (leadIsLeft ? jPushThigh : jAirThigh) - fallWaveB * 0.25;
      const jKneeR = (leadIsLeft ? jPushKnee : jAirKnee) - fallWaveA * 0.22;
      const jFootR = leadIsLeft ? jPushFoot : jAirFoot;

      const floatBreath = Math.sin(elapsed * 6.2) * 0.032;
      const jArmLX = (leadIsLeft ? jArmLeadSideX : jArmPushSideX) + floatBreath + fallWaveA;
      const jArmRX = (leadIsLeft ? jArmPushSideX : jArmLeadSideX) - floatBreath - fallWaveA;
      const jForearmLX = (leadIsLeft ? jForearmLeadSideX : jForearmPushSideX) - Math.abs(fallWaveB) * 0.3;
      const jForearmRX = (leadIsLeft ? jForearmPushSideX : jForearmLeadSideX) - Math.abs(fallWaveB) * 0.3;

      leftGait = {
        thighX: THREE.MathUtils.lerp(leftGait.thighX, jThighL, jl),
        kneeX: THREE.MathUtils.lerp(leftGait.kneeX, jKneeL, jl),
        footX: THREE.MathUtils.lerp(leftGait.footX, jFootL, jl),
        legZ: THREE.MathUtils.lerp(leftGait.legZ, 0, jl),
        legY: THREE.MathUtils.lerp(leftGait.legY, 0, jl),
      };
      rightGait = {
        thighX: THREE.MathUtils.lerp(rightGait.thighX, jThighR, jl),
        kneeX: THREE.MathUtils.lerp(rightGait.kneeX, jKneeR, jl),
        footX: THREE.MathUtils.lerp(rightGait.footX, jFootR, jl),
        legZ: THREE.MathUtils.lerp(rightGait.legZ, 0, jl),
        legY: THREE.MathUtils.lerp(rightGait.legY, 0, jl),
      };

      leftUpperArmX = THREE.MathUtils.lerp(leftUpperArmX, jArmLX, jl);
      rightUpperArmX = THREE.MathUtils.lerp(rightUpperArmX, jArmRX, jl);
      leftForearmX = THREE.MathUtils.lerp(leftForearmX, jForearmLX, jl);
      rightForearmX = THREE.MathUtils.lerp(rightForearmX, jForearmRX, jl);
    }

    // Controlled Basic Fall (e.g. 4-block drop: calm, balanced, knows where it will land)
    if (cfW > 0.005) {
      const leadThighF = -0.34 + 0.08 * controlledApproach;
      const leadKneeF = 0.46 - 0.16 * controlledApproach;
      const leadFootF = -0.10 + 0.14 * controlledApproach;
      const trailThighF = -0.10;
      const trailKneeF = 0.72 - 0.12 * controlledApproach;
      const trailFootF = 0.08;
      const swayF = Math.sin(elapsed * 3.8) * 0.045;

      leftGait.thighX = THREE.MathUtils.lerp(leftGait.thighX, controlledLeadIsLeft ? leadThighF : trailThighF, cfW);
      leftGait.kneeX = THREE.MathUtils.lerp(leftGait.kneeX, controlledLeadIsLeft ? leadKneeF : trailKneeF, cfW);
      leftGait.footX = THREE.MathUtils.lerp(leftGait.footX, controlledLeadIsLeft ? leadFootF : trailFootF, cfW);
      leftGait.legZ = THREE.MathUtils.lerp(leftGait.legZ, 0.06, cfW);
      leftGait.legY = THREE.MathUtils.lerp(leftGait.legY, 0.05, cfW);

      rightGait.thighX = THREE.MathUtils.lerp(rightGait.thighX, controlledLeadIsLeft ? trailThighF : leadThighF, cfW);
      rightGait.kneeX = THREE.MathUtils.lerp(rightGait.kneeX, controlledLeadIsLeft ? trailKneeF : leadKneeF, cfW);
      rightGait.footX = THREE.MathUtils.lerp(rightGait.footX, controlledLeadIsLeft ? trailFootF : leadFootF, cfW);
      rightGait.legZ = THREE.MathUtils.lerp(rightGait.legZ, -0.06, cfW);
      rightGait.legY = THREE.MathUtils.lerp(rightGait.legY, -0.05, cfW);

      leftUpperArmX = THREE.MathUtils.lerp(leftUpperArmX, -0.32 + swayF, cfW);
      rightUpperArmX = THREE.MathUtils.lerp(rightUpperArmX, -0.32 - swayF, cfW);
      leftForearmX = THREE.MathUtils.lerp(leftForearmX, -0.64, cfW);
      rightForearmX = THREE.MathUtils.lerp(rightForearmX, -0.64, cfW);
    }

    // Step-Down transition (descida suave de 1 bloco sem congelamento no ar)
    if (anim.stepDownLerp > 0.01) {
      const sdl = anim.stepDownLerp;
      const leadIsLeft = anim.jumpLeadLeg === 0;
      if (leadIsLeft) {
        leftGait.thighX = THREE.MathUtils.lerp(leftGait.thighX, -0.32, sdl);
        leftGait.kneeX = THREE.MathUtils.lerp(leftGait.kneeX, 0.24, sdl);
        rightGait.thighX = THREE.MathUtils.lerp(rightGait.thighX, 0.24, sdl);
      } else {
        rightGait.thighX = THREE.MathUtils.lerp(rightGait.thighX, -0.32, sdl);
        rightGait.kneeX = THREE.MathUtils.lerp(rightGait.kneeX, 0.24, sdl);
        leftGait.thighX = THREE.MathUtils.lerp(leftGait.thighX, 0.24, sdl);
      }
    }

    // Safe Landing Shock Absorption: landing foot receives weight first & shares cushion with trailing foot before rebounding
    if (landT > 0.005) {
      const lAmt = landT * landingMoveAtten;
      const earlyBias = THREE.MathUtils.clamp(1 - anim.landingProgress / 0.55, 0, 1);
      const leadThighTgt = -0.42 - 0.04 * earlyBias;
      const leadKneeTgt = 0.74 + 0.06 * earlyBias;
      const leadFootTgt = -0.32 - 0.02 * earlyBias;
      const trailThighTgt = -0.42 + 0.07 * earlyBias;
      const trailKneeTgt = 0.74 - 0.10 * earlyBias;
      const trailFootTgt = -0.32 + 0.03 * earlyBias;

      const landLeft = anim.landingLeadLeg === 0;
      leftGait.thighX = THREE.MathUtils.lerp(leftGait.thighX, landLeft ? leadThighTgt : trailThighTgt, lAmt);
      leftGait.kneeX = THREE.MathUtils.lerp(leftGait.kneeX, landLeft ? leadKneeTgt : trailKneeTgt, lAmt);
      leftGait.footX = THREE.MathUtils.lerp(leftGait.footX, landLeft ? leadFootTgt : trailFootTgt, lAmt);

      rightGait.thighX = THREE.MathUtils.lerp(rightGait.thighX, landLeft ? trailThighTgt : leadThighTgt, lAmt);
      rightGait.kneeX = THREE.MathUtils.lerp(rightGait.kneeX, landLeft ? trailKneeTgt : leadKneeTgt, lAmt);
      rightGait.footX = THREE.MathUtils.lerp(rightGait.footX, landLeft ? trailFootTgt : leadFootTgt, lAmt);

      leftUpperArmX = THREE.MathUtils.lerp(leftUpperArmX, 0.20, lAmt * 0.60);
      rightUpperArmX = THREE.MathUtils.lerp(rightUpperArmX, 0.20, lAmt * 0.60);
      leftForearmX = THREE.MathUtils.lerp(leftForearmX, -0.50, lAmt * 0.62);
      rightForearmX = THREE.MathUtils.lerp(rightForearmX, -0.50, lAmt * 0.62);
    }

    const pettingProg = isPreviewPetting ? (elapsed * 0.85) % 1.0 : t?.pettingProgress ?? 0;
    const mountTrans = isPreviewMount ? 1.0 : t?.mountTransitionProgress ?? 0;
    const isSeatedOnChair = !props.isNpc && !props.appearanceOverride && Boolean(playerState.seatedFurniture);

    anim.mountPoseLerp = THREE.MathUtils.damp(
      anim.mountPoseLerp,
      isMounted ? 1.0 : 0.0,
      isMounted ? 15.0 : 12.0,
      delta
    );
    anim.seatPoseLerp = THREE.MathUtils.damp(
      anim.seatPoseLerp,
      isSeatedOnChair && !isMounted ? 1.0 : 0.0,
      isSeatedOnChair ? 15.0 : 13.0,
      delta
    );
    const mountW = anim.mountPoseLerp;
    const seatW = anim.seatPoseLerp * (1 - mountW);
    const locomotionW = Math.max(0, 1 - mountW - seatW);
    targetBodyX *= locomotionW;

    // Base Leg Rotations (Ground/Jump <-> Dive/Swim)
    const airFade = (1 - anim.jumpLerp) * (1 - cfW) * (1 - waterPoseW);
    const waterCrouchFade = 1 - waterPoseW;
    let targetLeftThighX = THREE.MathUtils.lerp(
      leftGait.thighX + ageThighAngle * airFade,
      wTargetThighL,
      waterPoseW
    );
    let targetLeftKneeX = THREE.MathUtils.lerp(
      leftGait.kneeX + ageKneeAngle * airFade,
      wTargetKneeL,
      waterPoseW
    );
    let targetLeftFootX = THREE.MathUtils.lerp(
      leftGait.footX + ageFootAngle * airFade,
      wTargetFootL,
      waterPoseW
    );
    let targetRightThighX = THREE.MathUtils.lerp(
      rightGait.thighX + ageThighAngle * airFade,
      wTargetThighR,
      waterPoseW
    );
    let targetRightKneeX = THREE.MathUtils.lerp(
      rightGait.kneeX + ageKneeAngle * airFade,
      wTargetKneeR,
      waterPoseW
    );
    let targetRightFootX = THREE.MathUtils.lerp(
      rightGait.footX + ageFootAngle * airFade,
      wTargetFootR,
      waterPoseW
    );
    let targetLeftLegZ = THREE.MathUtils.lerp(leftGait.legZ * (1 - waterPoseW), wTargetLegZ, waterPoseW);
    let targetRightLegZ = THREE.MathUtils.lerp(rightGait.legZ * (1 - waterPoseW), -wTargetLegZ, waterPoseW);
    let targetLeftLegY = leftGait.legY * (1 - waterPoseW);
    let targetRightLegY = rightGait.legY * (1 - waterPoseW);
    let targetLegPosZ = THREE.MathUtils.lerp(0, 0.032, anim.crouchLerp * waterCrouchFade);

    // Base Chest & Shoulder Targets (Head turns first; chest subtly follows past ~8° neck lead)
    const headExcessYaw = Math.max(0, Math.abs(headLookYaw) - 0.14);
    const gazeChestFollowY =
      Math.sign(headLookYaw) *
      Math.min(0.28, headExcessYaw * 0.34) *
      (1 - waterPoseW) *
      (1 - anim.dodgeBlend) *
      (1 - anim.counterAttackBlend) *
      (1 - anim.kickBlend) *
      (activeFinisherRole === 'none' ? 1 : 0) *
      (1 - anim.moveLerp * 0.75);
    const landChestTwistY =
      chestTwistY * airMaskLand +
      gazeChestFollowY +
      surgeTwistY +
      jumpChestYawY * (1 - cfW) +
      (controlledLeadIsLeft ? 0.10 : -0.10) * cfW +
      (ambientSample ? ambientSample.chestYaw * (1 - anim.moveLerp) : 0);
    const effectiveChestTwistY = THREE.MathUtils.lerp(landChestTwistY, wTargetChestRotY, waterPoseW);
    const chestShoulderShiftX = shoulderX * Math.max(0.86, Math.cos(effectiveChestTwistY));
    const chestShoulderShiftZ = Math.sin(effectiveChestTwistY) * shoulderX;
    const breathChestPitch = -breathWave * 0.013 * breathAmpScale * (1 - waterPoseW) * (1 - anim.crouchLerp * 0.35);
    const breathShoulderRise = breathWave * 0.0032 * breathAmpScale * (1 - waterPoseW) * (1 - anim.crouchLerp * 0.45);
    const landChestX =
      ageSpineCurve * (1 - anim.crouchLerp * 0.5) +
      crouchChestHunch * anim.crouchLerp * (1 - anim.jumpLerp * 0.5) +
      breathChestPitch +
      surgeChestPitchX +
      fastAthleticChestX +
      brakeChestLeanX +
      jumpChestLeanX * (1 - cfW) +
      0.10 * cfW +
      0.08 * landT +
      (ambientSample ? ambientSample.chestPitch * (1 - anim.moveLerp) : 0);
    let targetChestRotX = THREE.MathUtils.lerp(landChestX, wTargetChestRotX, waterPoseW);
    let targetChestRotY = effectiveChestTwistY;
    let targetChestRotZ =
      idleWeightSwayZ *
      (1 - waterPoseW) *
      (1 - anim.dodgeBlend) *
      (1 - anim.counterAttackBlend) *
      (1 - anim.kickBlend) *
      (activeFinisherRole === 'none' ? 1 : 0);

    const shoulderLiftMag = 0.004 * walkGaitW + 0.010 * runGaitW + 0.015 * fastGaitW;
    const shoulderWalkLiftL =
      (stepSin * 0.004 - stepCos * shoulderLiftMag * armPhaseScale) * anim.moveLerp * (1 - anim.jumpLerp) * (1 - waterPoseW);
    const shoulderWalkLiftR =
      (-stepSin * 0.004 + stepCos * shoulderLiftMag * armPhaseScale) * anim.moveLerp * (1 - anim.jumpLerp) * (1 - waterPoseW);
    const surgeShoulderMask = (1 - anim.jumpLerp) * (1 - waterPoseW);
    const stealthShoulderTuck = crouchW * (1 - waterPoseW) * (1 - anim.jumpLerp);
    let targetShoulderLX = chestShoulderShiftX;
    let targetShoulderLY = shoulderAgeY + breathShoulderRise + shoulderWalkLiftL + surgeShoulderLiftL * surgeShoulderMask - 0.022 * stealthShoulderTuck;
    let targetShoulderLZ = shoulderAgeZ - chestShoulderShiftZ + surgeShoulderProtractL * surgeShoulderMask + 0.014 * stealthShoulderTuck;
    let targetShoulderRX = -chestShoulderShiftX;
    let targetShoulderRY = shoulderAgeY + breathShoulderRise + shoulderWalkLiftR + surgeShoulderLiftR * surgeShoulderMask - 0.022 * stealthShoulderTuck;
    let targetShoulderRZ = shoulderAgeZ + chestShoulderShiftZ + surgeShoulderProtractR * surgeShoulderMask + 0.010 * stealthShoulderTuck;

    // -------------------------------------------------------------
    // SWORD, PICKAXE, AXE & SHOVEL DRAW / HOLSTER STATE MACHINES
    // -------------------------------------------------------------
    const activeToolId = props.selectedBlock ?? 0;
    const isTool = activeToolId > 0 ? isToolItem(activeToolId) : false;
    const toolDef = activeToolId > 0 ? getToolDef(activeToolId) : null;
    const toolType = toolDef?.type;

    const isSwordSelected = toolType === 'sword';
    const hasSwordHolster = (activeEquippedHolsters?.sword ?? 0) > 0;
    const hasScabbardSword = hasSwordHolster && (activeEquippedTools?.sword ?? 0) > 0;
    const isSelectedSwordFromScabbard =
      isSwordSelected && hasScabbardSword && activeEquippedTools?.sword === activeToolId;

    const triggerCount = props.swordUnsheatheTrigger ?? 0;
    const swordJustSelected = isSwordSelected && !anim.prevSwordSelected;
    const swordJustDeselected = !isSwordSelected && anim.prevSwordSelected;
    const triggerFired = triggerCount !== anim.prevSwordTrigger;

    const UNSHEATHE_DURATION = anim.swordDrawMode === 'scabbard' ? 1.24 : 0.42;
    const SHEATHE_DURATION = hasScabbardSword ? 1.06 : 0.28;

    const isPickaxeSelected = toolType === 'pickaxe';
    const hasPickaxeHolster = (activeEquippedHolsters?.pickaxe ?? 0) > 0;
    const hasHolsterPickaxe = hasPickaxeHolster && (activeEquippedTools?.pickaxe ?? 0) > 0;
    const isSelectedPickaxeFromHolster =
      isPickaxeSelected && hasHolsterPickaxe && activeEquippedTools?.pickaxe === activeToolId;

    const PICKAXE_DRAW_DUR = 1.12;

    const isAxeSelected = toolType === 'axe';
    const hasAxeHolster = (activeEquippedHolsters?.axe ?? 0) > 0;
    const hasHolsterAxe = hasAxeHolster && (activeEquippedTools?.axe ?? 0) > 0;
    const isSelectedAxeFromHolster =
      isAxeSelected && hasHolsterAxe && activeEquippedTools?.axe === activeToolId;

    const AXE_DRAW_DUR = 1.18;
    const AXE_HOLSTER_DUR = 0.96;

    const isShovelSelected = toolType === 'shovel';
    const hasShovelHolster = (activeEquippedHolsters?.shovel ?? 0) > 0;
    const hasHolsterShovel = hasShovelHolster && (activeEquippedTools?.shovel ?? 0) > 0;
    const isSelectedShovelFromHolster =
      isShovelSelected && hasHolsterShovel && activeEquippedTools?.shovel === activeToolId;

    const SHOVEL_DRAW_DUR = 1.48;
    const SHOVEL_HOLSTER_DUR = 1.12;

    const isBowSelected = isBowItem(activeToolId);
    const hasQuiverBow = hasGameplayQuiver && isBowItem(activeEquippedTools?.bow);
    const isBowSelectedEffective = isBowSelected || anim.bowReturnBeforeHolster;
    const BOW_HOLSTER_DUR = 2.10;

    // Pre-step progress checks for strict holster-before-draw completion across all 5 holstered tools
    const prevSwordSheatheProg = anim.isSheathingSword
      ? Math.min(1.0, anim.swordSheatheTimer / (anim.sheatheMode === 'scabbard' ? 1.06 : 0.28))
      : 1.0;
    const prevPickHolsterProg = anim.isHolsteringPickaxe
      ? Math.min(1.0, anim.pickaxeHolsterTimer / (anim.pickaxeHolsterMode === 'holster' ? 0.90 : 0.24))
      : 1.0;
    const prevAxeHolsterProg = anim.isHolsteringAxe
      ? Math.min(1.0, anim.axeHolsterTimer / (anim.axeHolsterMode === 'holster' ? AXE_HOLSTER_DUR : 0.24))
      : 1.0;
    const prevShovelHolsterProg = anim.isHolsteringShovel
      ? Math.min(1.0, anim.shovelHolsterTimer / (anim.shovelHolsterMode === 'holster' ? SHOVEL_HOLSTER_DUR : 0.24))
      : 1.0;
    const prevBowHolsterProg = anim.isHolsteringBow
      ? Math.min(1.0, anim.bowHolsterTimer / (anim.bowHolsterMode === 'quiver' ? BOW_HOLSTER_DUR : 0.48))
      : 1.0;

    const swordSwappedTier =
      isSwordSelected && anim.prevSwordSelected && anim.prevSwordId > 0 && activeToolId !== anim.prevSwordId;
    const pickSwappedTier =
      isPickaxeSelected && anim.prevPickaxeSelected && anim.prevPickaxeId > 0 && activeToolId !== anim.prevPickaxeId;
    const axeSwappedTier =
      isAxeSelected && anim.prevAxeSelected && anim.prevAxeId > 0 && activeToolId !== anim.prevAxeId;
    const shovelSwappedTier =
      isShovelSelected && anim.prevShovelSelected && anim.prevShovelId > 0 && activeToolId !== anim.prevShovelId;

    const pickaxeJustSelected = isPickaxeSelected && !anim.prevPickaxeSelected;
    const pickaxeJustDeselected = !isPickaxeSelected && anim.prevPickaxeSelected;
    const axeJustSelected = isAxeSelected && !anim.prevAxeSelected;
    const axeJustDeselected = !isAxeSelected && anim.prevAxeSelected;
    const shovelJustSelected = isShovelSelected && !anim.prevShovelSelected;
    const shovelJustDeselected = !isShovelSelected && anim.prevShovelSelected;
    const bowJustSelected = isBowSelected && !anim.prevBowSelected;
    const bowJustDeselected = !isBowSelected && anim.prevBowSelected;

    // PASS 1: Process ALL outgoing deselections & tier swaps FIRST so outgoing holsters activate immediately
    if (swordJustDeselected || swordSwappedTier) {
      const swordWasPendingOnly = anim.deferredSwordDrawId > 0 && !anim.isUnsheathingSword;
      anim.deferredSwordDrawId = swordSwappedTier ? activeToolId : 0;
      if (!swordWasPendingOnly) {
        const wasUnsheathingScabbard =
          anim.isUnsheathingSword && anim.swordDrawMode === 'scabbard';
        const prevUnsheatheU = wasUnsheathingScabbard
          ? Math.min(1.0, anim.swordUnsheatheTimer / 1.24)
          : 1.0;

        anim.isUnsheathingSword = false;
        anim.isSheathingSword = true;
        anim.sheatheMode =
          hasScabbardSword && anim.prevSwordId === activeEquippedTools?.sword ? 'scabbard' : 'quick';
        anim.sheatheSoundPlayed = false;
        anim.sheatheExitCaptured = false;

        if (wasUnsheathingScabbard && anim.sheatheMode === 'scabbard' && prevUnsheatheU < 0.64) {
          const fracOut = THREE.MathUtils.clamp(prevUnsheatheU / 0.64, 0, 1);
          const startSheatheU = THREE.MathUtils.lerp(0.80, 0.44, fracOut);
          anim.swordSheatheTimer = startSheatheU * SHEATHE_DURATION;
        } else {
          anim.swordSheatheTimer = 0;
        }
      }
      if (swordSwappedTier) {
        anim.prevSwordTrigger = triggerCount;
      }
    }

    if (pickaxeJustDeselected || pickSwappedTier) {
      const pickWasPendingOnly = anim.deferredPickaxeDrawId > 0 && !anim.isDrawingPickaxe;
      anim.deferredPickaxeDrawId = pickSwappedTier ? activeToolId : 0;
      if (!pickWasPendingOnly) {
        const wasDrawing = anim.isDrawingPickaxe && anim.pickaxeDrawMode === 'holster';
        const prevDrawU = wasDrawing ? Math.min(1.0, anim.pickaxeDrawTimer / PICKAXE_DRAW_DUR) : 1.0;

        anim.isDrawingPickaxe = false;
        anim.isHolsteringPickaxe = true;
        anim.pickaxeHolsterMode =
          hasHolsterPickaxe && anim.prevPickaxeId === activeEquippedTools?.pickaxe ? 'holster' : 'quick';
        anim.pickaxeHolsterSoundPlayed = false;
        anim.pickHolsterExitCaptured = false;
        anim.pickaxeTwoHandTimer = 0;

        if (wasDrawing && anim.pickaxeHolsterMode === 'holster' && prevDrawU < 0.56) {
          const fracOut = THREE.MathUtils.clamp((prevDrawU - 0.24) / 0.32, 0, 1);
          const startHolsterU = THREE.MathUtils.lerp(0.78, 0.28, fracOut);
          anim.pickaxeHolsterTimer = startHolsterU * 0.90;
        } else {
          anim.pickaxeHolsterTimer = 0;
        }
      }
    }

    if (axeJustDeselected || axeSwappedTier) {
      const axeWasPendingOnly = anim.deferredAxeDrawId > 0 && !anim.isDrawingAxe;
      anim.deferredAxeDrawId = axeSwappedTier ? activeToolId : 0;
      if (!axeWasPendingOnly) {
        const wasDrawing = anim.isDrawingAxe && anim.axeDrawMode === 'holster';
        const prevDrawU = wasDrawing ? Math.min(1.0, anim.axeDrawTimer / AXE_DRAW_DUR) : 1.0;

        anim.isDrawingAxe = false;
        anim.isHolsteringAxe = true;
        anim.axeHolsterMode =
          hasHolsterAxe && anim.prevAxeId === activeEquippedTools?.axe ? 'holster' : 'quick';
        anim.axeHolsterSoundPlayed = false;
        anim.axHolsterExitCaptured = false;

        if (wasDrawing && anim.axeHolsterMode === 'holster' && prevDrawU < 0.70) {
          const fracOut = THREE.MathUtils.clamp((prevDrawU - 0.22) / 0.48, 0, 1);
          const startHolsterU = THREE.MathUtils.lerp(0.78, 0.38, fracOut);
          anim.axeHolsterTimer = startHolsterU * AXE_HOLSTER_DUR;
        } else {
          anim.axeHolsterTimer = 0;
        }
      }
    }

    if (shovelJustDeselected || shovelSwappedTier) {
      const shovelWasPendingOnly = anim.deferredShovelDrawId > 0 && !anim.isDrawingShovel;
      anim.deferredShovelDrawId = shovelSwappedTier ? activeToolId : 0;
      if (!shovelWasPendingOnly) {
        const wasDrawing = anim.isDrawingShovel && anim.shovelDrawMode === 'holster';
        const prevDrawU = wasDrawing ? Math.min(1.0, anim.shovelDrawTimer / SHOVEL_DRAW_DUR) : 1.0;

        anim.isDrawingShovel = false;
        anim.isHolsteringShovel = true;
        anim.shovelHolsterMode =
          hasHolsterShovel && anim.prevShovelId === activeEquippedTools?.shovel ? 'holster' : 'quick';
        anim.shovelHolsterSoundPlayed = false;
        anim.shHolsterPassCaptured = false;
        anim.shHolsterExitCaptured = false;
        anim.shovelTwoHandTimer = 0;

        if (wasDrawing && anim.shovelHolsterMode === 'holster' && prevDrawU < 0.56) {
          const fracOut = THREE.MathUtils.clamp((prevDrawU - 0.18) / 0.38, 0, 1);
          const startHolsterU = THREE.MathUtils.lerp(0.84, 0.54, fracOut);
          anim.shovelHolsterTimer = startHolsterU * SHOVEL_HOLSTER_DUR;
        } else {
          anim.shovelHolsterTimer = 0;
        }
      }
    }

    if (bowJustDeselected) {
      const bowWasPendingOnly = anim.deferredBowDrawId > 0 && anim.bowStanceBlend < 0.05;
      anim.deferredBowDrawId = 0;
      if (!bowWasPendingOnly) {
        const hasArrowOut =
          anim.bowHasArrow ||
          anim.bowStage === 'nock' ||
          anim.bowStage === 'draw' ||
          anim.bowStage === 'hold';
        if (hasArrowOut && (hasQuiverBow || hasGameplayQuiver)) {
          anim.bowReturnBeforeHolster = true;
          anim.bowStage = 'return_arrow';
          anim.bowReturnProgress = 0;
          anim.bowHasArrow = false;
        } else {
          const prevEquipU =
            anim.bowStage === 'equipping' && hasGameplayQuiver
              ? THREE.MathUtils.clamp(anim.bowEquipProgress, 0, 1)
              : 1.0;
          anim.isHolsteringBow = true;
          anim.bowHolsterMode = hasQuiverBow || hasGameplayQuiver ? 'quiver' : 'quick';
          if (anim.bowHolsterMode === 'quiver' && prevEquipU < 0.16) {
            anim.bowHolsterTimer = 0.86 * BOW_HOLSTER_DUR;
          } else if (anim.bowHolsterMode === 'quiver' && prevEquipU < 0.78) {
            const fracOut = THREE.MathUtils.clamp((prevEquipU - 0.16) / 0.62, 0, 1);
            const startHolsterU = THREE.MathUtils.lerp(0.86, 0.28, fracOut);
            anim.bowHolsterTimer = startHolsterU * BOW_HOLSTER_DUR;
          } else {
            anim.bowHolsterTimer = 0;
          }
          anim.bowReleaseFreezeCaptured = false;
        }
      }
    }

    // Recompute active outgoing holsters AFTER Pass 1 so Pass 2 always sees same-frame holsters!
    const busySheathingSword = anim.isSheathingSword && prevSwordSheatheProg < 0.995;
    const busyHolsteringPickaxe = anim.isHolsteringPickaxe && prevPickHolsterProg < 0.995;
    const busyHolsteringAxe = anim.isHolsteringAxe && prevAxeHolsterProg < 0.995;
    const busyHolsteringShovel = anim.isHolsteringShovel && prevShovelHolsterProg < 0.995;
    const busyHolsteringBow =
      anim.bowReturnBeforeHolster || (anim.isHolsteringBow && prevBowHolsterProg < 0.995);

    // PASS 2: Process incoming selections — strictly defer if ANY other tool holster is currently busy
    if ((swordJustSelected || triggerFired) && !swordSwappedTier && isSwordSelected) {
      const wasSheathingScabbard =
        anim.isSheathingSword && anim.sheatheMode === 'scabbard' && hasScabbardSword;
      const otherHolsterBusy =
        busyHolsteringPickaxe || busyHolsteringAxe || busyHolsteringShovel || busyHolsteringBow;

      if (otherHolsterBusy) {
        anim.deferredSwordDrawId = activeToolId;
        anim.prevSwordTrigger = triggerCount;
      } else {
        anim.deferredSwordDrawId = 0;
        anim.isSheathingSword = false;
        anim.isUnsheathingSword = true;
        anim.swordDrawMode = hasScabbardSword ? 'scabbard' : 'quick';
        if (wasSheathingScabbard && prevSwordSheatheProg >= 0.44 && prevSwordSheatheProg < 0.80) {
          const depth = (prevSwordSheatheProg - 0.44) / 0.36;
          const resumeU = THREE.MathUtils.lerp(0.64, 0.24, depth);
          anim.swordUnsheatheTimer = resumeU * 1.24;
          anim.swordPlayedAudio = false;
        } else {
          anim.swordUnsheatheTimer = 0;
          anim.swordPlayedAudio = false;
        }
        anim.swordFlourishPlayed = false;
        anim.drawExitCaptured = false;
        anim.prevSwordTrigger = triggerCount;
        anim.prevSwordId = activeToolId;
      }
    }
    if (isSwordSelected && anim.deferredSwordDrawId === 0 && !anim.isSheathingSword) {
      anim.prevSwordId = activeToolId;
    } else if (!isSwordSelected) {
      anim.deferredSwordDrawId = 0;
    }
    anim.prevSwordSelected = isSwordSelected;

    if (pickaxeJustSelected && !pickSwappedTier) {
      const wasHolstering =
        anim.isHolsteringPickaxe && anim.pickaxeHolsterMode === 'holster' && hasHolsterPickaxe;
      const otherHolsterBusy =
        busySheathingSword || busyHolsteringAxe || busyHolsteringShovel || busyHolsteringBow;

      if (otherHolsterBusy) {
        anim.deferredPickaxeDrawId = activeToolId;
      } else {
        anim.deferredPickaxeDrawId = 0;
        anim.isHolsteringPickaxe = false;
        anim.isDrawingPickaxe = true;
        anim.pickaxeDrawMode = hasHolsterPickaxe ? 'holster' : 'quick';
        if (wasHolstering && prevPickHolsterProg >= 0.28 && prevPickHolsterProg < 0.78) {
          const depth = (prevPickHolsterProg - 0.28) / 0.50;
          const resumeU = THREE.MathUtils.lerp(0.56, 0.24, depth);
          anim.pickaxeDrawTimer = resumeU * PICKAXE_DRAW_DUR;
          anim.pickaxeDrawSoundPlayed = false;
        } else {
          anim.pickaxeDrawTimer = 0;
          anim.pickaxeDrawSoundPlayed = false;
        }
        anim.pickDrawExitCaptured = false;
        anim.pickaxeTwoHandTimer = 0;
        anim.prevPickaxeId = activeToolId;
      }
    }
    if (isPickaxeSelected && anim.deferredPickaxeDrawId === 0 && !anim.isHolsteringPickaxe) {
      anim.prevPickaxeId = activeToolId;
    } else if (!isPickaxeSelected) {
      anim.deferredPickaxeDrawId = 0;
    }
    anim.prevPickaxeSelected = isPickaxeSelected;

    if (axeJustSelected && !axeSwappedTier) {
      const wasHolstering =
        anim.isHolsteringAxe && anim.axeHolsterMode === 'holster' && hasHolsterAxe;
      const otherHolsterBusy =
        busySheathingSword || busyHolsteringPickaxe || busyHolsteringShovel || busyHolsteringBow;

      if (otherHolsterBusy) {
        anim.deferredAxeDrawId = activeToolId;
      } else {
        anim.deferredAxeDrawId = 0;
        anim.isHolsteringAxe = false;
        anim.isDrawingAxe = true;
        anim.axeDrawMode = hasHolsterAxe ? 'holster' : 'quick';
        if (wasHolstering && prevAxeHolsterProg >= 0.38 && prevAxeHolsterProg < 0.78) {
          const depth = (prevAxeHolsterProg - 0.38) / 0.40;
          const resumeU = THREE.MathUtils.lerp(0.70, 0.44, depth);
          anim.axeDrawTimer = resumeU * AXE_DRAW_DUR;
          anim.axeDrawSoundPlayed = false;
        } else {
          anim.axeDrawTimer = 0;
          anim.axeDrawSoundPlayed = false;
        }
        anim.axDrawExitCaptured = false;
        anim.prevAxeId = activeToolId;
      }
    }
    if (isAxeSelected && anim.deferredAxeDrawId === 0 && !anim.isHolsteringAxe) {
      anim.prevAxeId = activeToolId;
    } else if (!isAxeSelected) {
      anim.deferredAxeDrawId = 0;
    }
    anim.prevAxeSelected = isAxeSelected;

    if (shovelJustSelected && !shovelSwappedTier) {
      const wasHolstering =
        anim.isHolsteringShovel && anim.shovelHolsterMode === 'holster' && hasHolsterShovel;
      const otherHolsterBusy =
        busySheathingSword || busyHolsteringPickaxe || busyHolsteringAxe || busyHolsteringBow;

      if (otherHolsterBusy) {
        anim.deferredShovelDrawId = activeToolId;
      } else {
        anim.deferredShovelDrawId = 0;
        anim.isHolsteringShovel = false;
        anim.isDrawingShovel = true;
        anim.shovelDrawMode = hasHolsterShovel ? 'holster' : 'quick';
        if (wasHolstering && prevShovelHolsterProg >= 0.54 && prevShovelHolsterProg < 0.84) {
          const depth = (prevShovelHolsterProg - 0.54) / 0.30;
          const resumeU = THREE.MathUtils.lerp(0.56, 0.35, depth);
          anim.shovelDrawTimer = resumeU * SHOVEL_DRAW_DUR;
          anim.shovelDrawSoundPlayed = false;
        } else {
          anim.shovelDrawTimer = 0;
          anim.shovelDrawSoundPlayed = false;
        }
        anim.shLeftExitCaptured = false;
        anim.shPassExitCaptured = false;
        anim.shovelTwoHandTimer = 0;
        anim.prevShovelId = activeToolId;
      }
    }
    if (isShovelSelected && anim.deferredShovelDrawId === 0 && !anim.isHolsteringShovel) {
      anim.prevShovelId = activeToolId;
    } else if (!isShovelSelected) {
      anim.deferredShovelDrawId = 0;
    }
    anim.prevShovelSelected = isShovelSelected;

    if (anim.bowReturnBeforeHolster) {
      const qSpeed = getQuiverDrawSpeedMult(activeEquippedArmor);
      anim.bowReturnProgress += delta / (1.15 / qSpeed);
      if (anim.bowReturnProgress >= 1.0) {
        anim.bowStage = 'idle';
        anim.bowReturnBeforeHolster = false;
        anim.isHolsteringBow = true;
        anim.bowHolsterMode = hasQuiverBow || hasGameplayQuiver ? 'quiver' : 'quick';
        anim.bowHolsterTimer = 0;
        anim.bowReleaseFreezeCaptured = false;
      }
    }

    if (bowJustSelected) {
      const otherHolsterBusy =
        busySheathingSword || busyHolsteringPickaxe || busyHolsteringAxe || busyHolsteringShovel;
      if (otherHolsterBusy) {
        anim.deferredBowDrawId = activeToolId;
      } else {
        anim.deferredBowDrawId = 0;
        anim.isHolsteringBow = false;
        anim.bowReturnBeforeHolster = false;
        anim.bowHolsterTimer = 0;
        anim.bowReleaseFreezeCaptured = false;
        anim.prevBowId = activeToolId;
      }
    }
    if (isBowSelectedEffective && anim.deferredBowDrawId === 0 && !anim.isHolsteringBow && !anim.bowReturnBeforeHolster) {
      anim.prevBowId = activeToolId;
    } else if (!isBowSelectedEffective) {
      anim.deferredBowDrawId = 0;
    }
    anim.prevBowSelected = isBowSelectedEffective;

    // Advance Draw & Holster Timers
    if (anim.isUnsheathingSword) {
      anim.swordUnsheatheTimer += delta;
      if (anim.swordUnsheatheTimer >= UNSHEATHE_DURATION) {
        anim.isUnsheathingSword = false;
        anim.swordUnsheatheTimer = UNSHEATHE_DURATION;
      }
    }
    const unsheatheProgress = anim.isUnsheathingSword
      ? Math.min(1.0, anim.swordUnsheatheTimer / UNSHEATHE_DURATION)
      : (isSwordSelected ? 1.0 : 0.0);

    const activeSheatheDur = anim.sheatheMode === 'scabbard' ? 1.06 : 0.28;
    if (anim.isSheathingSword) {
      anim.swordSheatheTimer += delta;
      if (anim.swordSheatheTimer >= activeSheatheDur) {
        anim.isSheathingSword = false;
        anim.swordSheatheTimer = activeSheatheDur;
      }
    }
    const sheatheProgress = anim.isSheathingSword
      ? Math.min(1.0, anim.swordSheatheTimer / activeSheatheDur)
      : 1.0;

    const pickaxeDrawDur = anim.pickaxeDrawMode === 'holster' ? PICKAXE_DRAW_DUR : 0.36;
    if (anim.isDrawingPickaxe) {
      anim.pickaxeDrawTimer += delta;
      if (anim.pickaxeDrawTimer >= pickaxeDrawDur) {
        anim.isDrawingPickaxe = false;
        anim.pickaxeDrawTimer = pickaxeDrawDur;
      }
    }
    const pickaxeDrawProgress = anim.isDrawingPickaxe
      ? Math.min(1.0, anim.pickaxeDrawTimer / pickaxeDrawDur)
      : (isPickaxeSelected ? 1.0 : 0.0);

    const activePickHolsterDur = anim.pickaxeHolsterMode === 'holster' ? 0.90 : 0.24;
    if (anim.isHolsteringPickaxe) {
      anim.pickaxeHolsterTimer += delta;
      if (anim.pickaxeHolsterTimer >= activePickHolsterDur) {
        anim.isHolsteringPickaxe = false;
        anim.pickaxeHolsterTimer = activePickHolsterDur;
      }
    }
    const pickaxeHolsterProgress = anim.isHolsteringPickaxe
      ? Math.min(1.0, anim.pickaxeHolsterTimer / activePickHolsterDur)
      : 1.0;

    const axeDrawDur = anim.axeDrawMode === 'holster' ? AXE_DRAW_DUR : 0.36;
    if (anim.isDrawingAxe) {
      anim.axeDrawTimer += delta;
      if (anim.axeDrawTimer >= axeDrawDur) {
        anim.isDrawingAxe = false;
        anim.axeDrawTimer = axeDrawDur;
      }
    }
    const axeDrawProgress = anim.isDrawingAxe
      ? Math.min(1.0, anim.axeDrawTimer / axeDrawDur)
      : (isAxeSelected ? 1.0 : 0.0);

    const activeAxeHolsterDur = anim.axeHolsterMode === 'holster' ? AXE_HOLSTER_DUR : 0.24;
    if (anim.isHolsteringAxe) {
      anim.axeHolsterTimer += delta;
      if (anim.axeHolsterTimer >= activeAxeHolsterDur) {
        anim.isHolsteringAxe = false;
        anim.axeHolsterTimer = activeAxeHolsterDur;
      }
    }
    const axeHolsterProgress = anim.isHolsteringAxe
      ? Math.min(1.0, anim.axeHolsterTimer / activeAxeHolsterDur)
      : 1.0;

    const shovelDrawDur = anim.shovelDrawMode === 'holster' ? SHOVEL_DRAW_DUR : 0.36;
    if (anim.isDrawingShovel) {
      anim.shovelDrawTimer += delta;
      if (anim.shovelDrawTimer >= shovelDrawDur) {
        anim.isDrawingShovel = false;
        anim.shovelDrawTimer = shovelDrawDur;
      }
    }
    const shovelDrawProgress = anim.isDrawingShovel
      ? Math.min(1.0, anim.shovelDrawTimer / shovelDrawDur)
      : (isShovelSelected ? 1.0 : 0.0);

    const activeShovelHolsterDur = anim.shovelHolsterMode === 'holster' ? SHOVEL_HOLSTER_DUR : 0.24;
    if (anim.isHolsteringShovel) {
      anim.shovelHolsterTimer += delta;
      if (anim.shovelHolsterTimer >= activeShovelHolsterDur) {
        anim.isHolsteringShovel = false;
        anim.shovelHolsterTimer = activeShovelHolsterDur;
      }
    }
    const shovelHolsterProgress = anim.isHolsteringShovel
      ? Math.min(1.0, anim.shovelHolsterTimer / activeShovelHolsterDur)
      : 1.0;

    const activeBowHolsterDur = anim.bowHolsterMode === 'quiver' ? BOW_HOLSTER_DUR : 0.48;
    if (anim.isHolsteringBow) {
      anim.bowHolsterTimer += delta;
      if (anim.bowHolsterTimer >= activeBowHolsterDur) {
        anim.isHolsteringBow = false;
        anim.bowHolsterTimer = activeBowHolsterDur;
      }
    }
    const bowHolsterProgress = anim.isHolsteringBow
      ? Math.min(1.0, anim.bowHolsterTimer / activeBowHolsterDur)
      : 1.0;

    // Strict hierarchy: only trigger deferred draw once EVERY active holster return reaches 100% completion
    const swordHolsterActiveNow = anim.isSheathingSword;
    const pickHolsterActiveNow = anim.isHolsteringPickaxe;
    const axeHolsterActiveNow = anim.isHolsteringAxe;
    const shovelHolsterActiveNow = anim.isHolsteringShovel;
    const bowHolsterActiveNow = anim.isHolsteringBow || anim.bowReturnBeforeHolster;

    if (
      isSwordSelected &&
      anim.deferredSwordDrawId > 0 &&
      !swordHolsterActiveNow &&
      !pickHolsterActiveNow &&
      !axeHolsterActiveNow &&
      !shovelHolsterActiveNow &&
      !bowHolsterActiveNow
    ) {
      anim.deferredSwordDrawId = 0;
      anim.isSheathingSword = false;
      anim.isUnsheathingSword = true;
      anim.swordDrawMode = hasScabbardSword ? 'scabbard' : 'quick';
      anim.swordUnsheatheTimer = 0;
      anim.swordPlayedAudio = false;
      anim.swordFlourishPlayed = false;
      anim.drawExitCaptured = false;
      anim.prevSwordId = activeToolId;
    }
    if (
      isPickaxeSelected &&
      anim.deferredPickaxeDrawId > 0 &&
      !swordHolsterActiveNow &&
      !pickHolsterActiveNow &&
      !axeHolsterActiveNow &&
      !shovelHolsterActiveNow &&
      !bowHolsterActiveNow
    ) {
      anim.deferredPickaxeDrawId = 0;
      anim.isHolsteringPickaxe = false;
      anim.isDrawingPickaxe = true;
      anim.pickaxeDrawMode = hasHolsterPickaxe ? 'holster' : 'quick';
      anim.pickaxeDrawTimer = 0;
      anim.pickaxeDrawSoundPlayed = false;
      anim.pickDrawExitCaptured = false;
      anim.pickaxeTwoHandTimer = 0;
      anim.prevPickaxeId = activeToolId;
    }
    if (
      isAxeSelected &&
      anim.deferredAxeDrawId > 0 &&
      !swordHolsterActiveNow &&
      !pickHolsterActiveNow &&
      !axeHolsterActiveNow &&
      !shovelHolsterActiveNow &&
      !bowHolsterActiveNow
    ) {
      anim.deferredAxeDrawId = 0;
      anim.isHolsteringAxe = false;
      anim.isDrawingAxe = true;
      anim.axeDrawMode = hasHolsterAxe ? 'holster' : 'quick';
      anim.axeDrawTimer = 0;
      anim.axeDrawSoundPlayed = false;
      anim.axDrawExitCaptured = false;
      anim.prevAxeId = activeToolId;
    }
    if (
      isShovelSelected &&
      anim.deferredShovelDrawId > 0 &&
      !swordHolsterActiveNow &&
      !pickHolsterActiveNow &&
      !axeHolsterActiveNow &&
      !shovelHolsterActiveNow &&
      !bowHolsterActiveNow
    ) {
      anim.deferredShovelDrawId = 0;
      anim.isHolsteringShovel = false;
      anim.isDrawingShovel = true;
      anim.shovelDrawMode = hasHolsterShovel ? 'holster' : 'quick';
      anim.shovelDrawTimer = 0;
      anim.shovelDrawSoundPlayed = false;
      anim.shLeftExitCaptured = false;
      anim.shPassExitCaptured = false;
      anim.shovelTwoHandTimer = 0;
      anim.prevShovelId = activeToolId;
    }
    if (
      isBowSelected &&
      anim.deferredBowDrawId > 0 &&
      !swordHolsterActiveNow &&
      !pickHolsterActiveNow &&
      !axeHolsterActiveNow &&
      !shovelHolsterActiveNow &&
      !bowHolsterActiveNow
    ) {
      anim.deferredBowDrawId = 0;
      anim.isHolsteringBow = false;
      anim.bowHolsterTimer = 0;
      anim.bowReleaseFreezeCaptured = false;
      anim.prevBowId = activeToolId;
    }

    const anyToolHolsteringNow =
      anim.isSheathingSword ||
      anim.isHolsteringPickaxe ||
      anim.isHolsteringAxe ||
      anim.isHolsteringShovel ||
      anim.isHolsteringBow ||
      anim.bowReturnBeforeHolster;
    const anyDeferredToolDraw =
      anim.deferredSwordDrawId > 0 ||
      anim.deferredPickaxeDrawId > 0 ||
      anim.deferredAxeDrawId > 0 ||
      anim.deferredShovelDrawId > 0 ||
      anim.deferredBowDrawId > 0;
    const isSwordDrawnOrDrawing =
      isSwordSelected && anim.deferredSwordDrawId === 0 && !anim.isSheathingSword && !anyToolHolsteringNow;
    const isSwordReady = isSwordDrawnOrDrawing && !anim.isUnsheathingSword;
    const isPickaxeReady =
      isPickaxeSelected && anim.deferredPickaxeDrawId === 0 && !anim.isDrawingPickaxe && !anyToolHolsteringNow;
    const isAxeReady =
      isAxeSelected && anim.deferredAxeDrawId === 0 && !anim.isDrawingAxe && !anyToolHolsteringNow;
    const isShovelReady =
      isShovelSelected && anim.deferredShovelDrawId === 0 && !anim.isDrawingShovel && !anyToolHolsteringNow;

    if (t) {
      t.isToolBusy =
        anim.isUnsheathingSword ||
        anim.isSheathingSword ||
        anim.deferredSwordDrawId > 0 ||
        anim.isDrawingPickaxe ||
        anim.isHolsteringPickaxe ||
        anim.deferredPickaxeDrawId > 0 ||
        anim.isDrawingAxe ||
        anim.isHolsteringAxe ||
        anim.deferredAxeDrawId > 0 ||
        anim.isDrawingShovel ||
        anim.isHolsteringShovel ||
        anim.deferredShovelDrawId > 0 ||
        anim.isHolsteringBow ||
        anim.deferredBowDrawId > 0;
    }

    // 6-second 2-Handed Active Mining / Digging Idle Timers
    if (isPickaxeReady) {
      if (anim.isSwinging && anim.currentSwingToolType === 'pickaxe') {
        anim.pickaxeTwoHandTimer = 6.0;
      } else if (anim.pickaxeTwoHandTimer > 0) {
        anim.pickaxeTwoHandTimer = Math.max(0, anim.pickaxeTwoHandTimer - delta);
      }
    } else if (!isPickaxeSelected) {
      anim.pickaxeTwoHandTimer = 0;
    }
    const targetTwoHandPick =
      isPickaxeReady &&
      (anim.pickaxeTwoHandTimer > 0 || (anim.isSwinging && anim.currentSwingToolType === 'pickaxe'))
        ? 1.0
        : 0.0;
    anim.pickaxeTwoHandBlend = THREE.MathUtils.damp(
      anim.pickaxeTwoHandBlend,
      targetTwoHandPick,
      targetTwoHandPick > 0.5 ? 12.0 : 3.2,
      delta
    );

    if (isShovelReady) {
      if (anim.isSwinging && anim.currentSwingToolType === 'shovel') {
        anim.shovelTwoHandTimer = 6.0;
      } else if (anim.shovelTwoHandTimer > 0) {
        anim.shovelTwoHandTimer = Math.max(0, anim.shovelTwoHandTimer - delta);
      }
    } else if (!isShovelSelected) {
      anim.shovelTwoHandTimer = 0;
    }
    const targetTwoHandShovel =
      isShovelReady &&
      (anim.shovelTwoHandTimer > 0 || (anim.isSwinging && anim.currentSwingToolType === 'shovel'))
        ? 1.0
        : 0.0;
    anim.shovelTwoHandBlend = THREE.MathUtils.damp(
      anim.shovelTwoHandBlend,
      targetTwoHandShovel,
      targetTwoHandShovel > 0.5 ? 12.0 : 3.2,
      delta
    );

    anim.isDrawingTool = false;
    anim.toolDrawTimer = 0;
    anim.drawingToolType = 'none';
    anim.prevNonSwordToolKey = '';
    anim.deferredToolDrawKey = '';

    // Dynamic Scabbard Position, Abrupt Forward-Tilt & Tip-Up Rotation, plus Blade Slide
    let targetScabbardPosX = 0.284;
    let targetScabbardPosY = -0.26;
    let targetScabbardPosZ = 0.04;
    let targetScabbardRotX = 0.48;
    let targetScabbardRotY = 0.12;
    let targetScabbardRotZ = -0.16;
    let scabbardSlideY = 0;

    if (anim.isUnsheathingSword && anim.swordDrawMode === 'scabbard') {
      const u = unsheatheProgress;
      if (u < 0.24) {
        // Phase 1: Left hand grabs scabbard & tilts its bottom tip UPWARD while bringing mouth slightly forward-center
        const p1 = 1 - Math.pow(1 - u / 0.24, 2.8);
        targetScabbardPosX = THREE.MathUtils.lerp(0.284, 0.14, p1);
        targetScabbardPosY = THREE.MathUtils.lerp(-0.26, 0.06, p1);
        targetScabbardPosZ = THREE.MathUtils.lerp(0.04, 0.24, p1);
        targetScabbardRotX = THREE.MathUtils.lerp(0.48, 1.62, p1);
        targetScabbardRotY = THREE.MathUtils.lerp(0.12, 0.16, p1);
        targetScabbardRotZ = THREE.MathUtils.lerp(-0.16, 1.16, p1);
        scabbardSlideY = 0;
      } else if (u < 0.64) {
        // Phase 2: Pull sword horizontally to the right (-X) out of scabbard in front of body
        const p2 = smooth01((u - 0.24) / 0.40);
        targetScabbardPosX = THREE.MathUtils.lerp(0.14, 0.24, p2);
        targetScabbardPosY = THREE.MathUtils.lerp(0.06, 0.12, p2);
        targetScabbardPosZ = THREE.MathUtils.lerp(0.24, 0.12, p2);
        targetScabbardRotX = THREE.MathUtils.lerp(1.62, 1.56, p2);
        targetScabbardRotY = 0.16;
        targetScabbardRotZ = THREE.MathUtils.lerp(1.16, 1.12, p2);
        scabbardSlideY = p2 * 0.98;
      } else {
        // Phase 3 & 4: Scabbard eases smoothly back to left hip while right arm draws sword to guard
        const p3 = smooth01((u - 0.64) / 0.36);
        targetScabbardPosX = THREE.MathUtils.lerp(0.24, 0.284, p3);
        targetScabbardPosY = THREE.MathUtils.lerp(0.12, -0.26, p3);
        targetScabbardPosZ = THREE.MathUtils.lerp(0.12, 0.04, p3);
        targetScabbardRotX = THREE.MathUtils.lerp(1.56, 0.48, p3);
        targetScabbardRotY = THREE.MathUtils.lerp(0.16, 0.12, p3);
        targetScabbardRotZ = THREE.MathUtils.lerp(1.12, -0.16, p3);
      }
    } else if (anim.isSheathingSword && anim.sheatheMode === 'scabbard') {
      const p = sheatheProgress;
      if (p < 0.28) {
        // Stage 1: Left hand raises scabbard forward & tilts bottom tip upward to present mouth
        const s1 = smooth01(p / 0.28);
        targetScabbardPosX = THREE.MathUtils.lerp(0.284, 0.24, s1);
        targetScabbardPosY = THREE.MathUtils.lerp(-0.26, 0.12, s1);
        targetScabbardPosZ = THREE.MathUtils.lerp(0.04, 0.12, s1);
        targetScabbardRotX = THREE.MathUtils.lerp(0.48, 1.56, s1);
        targetScabbardRotY = THREE.MathUtils.lerp(0.12, 0.16, s1);
        targetScabbardRotZ = THREE.MathUtils.lerp(-0.16, 1.12, s1);
        scabbardSlideY = 0.98;
      } else if (p < 0.44) {
        // Stage 2: Steadying scabbard throat as blade tip aligns cleanly at entry
        const s2 = smooth01((p - 0.28) / 0.16);
        targetScabbardPosX = THREE.MathUtils.lerp(0.24, 0.21, s2);
        targetScabbardPosY = THREE.MathUtils.lerp(0.12, 0.10, s2);
        targetScabbardPosZ = THREE.MathUtils.lerp(0.12, 0.17, s2);
        targetScabbardRotX = THREE.MathUtils.lerp(1.56, 1.60, s2);
        targetScabbardRotY = 0.16;
        targetScabbardRotZ = THREE.MathUtils.lerp(1.12, 1.14, s2);
        scabbardSlideY = 0.98;
      } else if (p < 0.80) {
        // Stage 3: Sword slides cleanly all the way into scabbard (0.98 -> 0) with final seat click
        const s3 = smooth01((p - 0.44) / 0.36);
        targetScabbardPosX = THREE.MathUtils.lerp(0.21, 0.14, s3);
        targetScabbardPosY = THREE.MathUtils.lerp(0.10, 0.06, s3);
        targetScabbardPosZ = THREE.MathUtils.lerp(0.17, 0.24, s3);
        targetScabbardRotX = THREE.MathUtils.lerp(1.60, 1.62, s3);
        targetScabbardRotY = 0.16;
        targetScabbardRotZ = THREE.MathUtils.lerp(1.14, 1.16, s3);
        scabbardSlideY = (1 - s3) * 0.98;
      } else {
        // Stage 4: Release hilt & lower seated scabbard naturally back to left hip
        const s4 = smooth01((p - 0.80) / 0.20);
        targetScabbardPosX = THREE.MathUtils.lerp(0.14, 0.284, s4);
        targetScabbardPosY = THREE.MathUtils.lerp(0.06, -0.26, s4);
        targetScabbardPosZ = THREE.MathUtils.lerp(0.24, 0.04, s4);
        targetScabbardRotX = THREE.MathUtils.lerp(1.62, 0.48, s4);
        targetScabbardRotY = THREE.MathUtils.lerp(0.16, 0.12, s4);
        targetScabbardRotZ = THREE.MathUtils.lerp(1.16, -0.16, s4);
        scabbardSlideY = 0;
      }
    } else if (anim.moveLerp > 0.05) {
      // Subtle inertial hip sway of scabbard while running/walking
      targetScabbardRotX += Math.sin(anim.walkTime) * 0.06 * anim.moveLerp * (0.6 + anim.sprintLerp * 0.7);
      targetScabbardRotZ -= Math.cos(anim.walkTime) * 0.04 * anim.moveLerp;
    }

    if (swordInScabbardRef.current) {
      if (anim.isUnsheathingSword && anim.swordDrawMode === 'scabbard' && isSelectedSwordFromScabbard) {
        if (unsheatheProgress < 0.64) {
          swordInScabbardRef.current.visible = true;
          swordInScabbardRef.current.position.y = scabbardSlideY;
        } else {
          swordInScabbardRef.current.visible = false;
          swordInScabbardRef.current.position.y = 0;
        }
      } else if (anim.isSheathingSword && anim.sheatheMode === 'scabbard') {
        if (sheatheProgress >= 0.44) {
          swordInScabbardRef.current.visible = true;
          swordInScabbardRef.current.position.y = scabbardSlideY;
        } else {
          swordInScabbardRef.current.visible = false;
          swordInScabbardRef.current.position.y = 0;
        }
      } else if (isSelectedSwordFromScabbard && isSwordDrawnOrDrawing) {
        swordInScabbardRef.current.visible = false;
        swordInScabbardRef.current.position.y = 0;
      } else {
        swordInScabbardRef.current.visible = true;
        swordInScabbardRef.current.position.y = 0;
      }
    }

    // Sword in Right Hand Pose (Seated in right fist [0, -0.315, 0.015], pointing blade forward on a diagonal)
    let targetSwordPosX = 0;
    let targetSwordPosY = -0.315;
    let targetSwordPosZ = 0.015;
    let targetSwordRotX = 1.84;
    let targetSwordRotY = 0.18;
    let targetSwordRotZ = 0.12;
    let swordVisible = false;

    const hitU = anim.swordHitTimer > 0 ? 1 - anim.swordHitTimer / anim.swordHitDuration : 0;
    const hitEnv =
      anim.swordHitTimer > 0
        ? Math.exp(-hitU * 4.5) * Math.sin(Math.min(1, hitU * 1.45) * Math.PI) * anim.swordHitStrength
        : 0;
    const hitBladeVib =
      anim.swordHitTimer > 0
        ? Math.exp(-hitU * 9.0) * Math.sin(hitU * 40.0) * 0.052 * anim.swordHitStrength
        : 0;

    if (anim.isSheathingSword) {
      if (anim.sheatheMode === 'quick') {
        swordVisible = sheatheProgress < 0.75;
        const sq = smooth01(sheatheProgress);
        targetSwordRotX = THREE.MathUtils.lerp(1.84, 0.75, sq);
        targetSwordRotY = THREE.MathUtils.lerp(0.18, -0.45, sq);
        targetSwordRotZ = THREE.MathUtils.lerp(0.12, -0.50, sq);
      } else if (sheatheProgress < 0.44) {
        swordVisible = true;
        if (sheatheProgress < 0.28) {
          // Stage 1: Turn blade outward-right and align horizontally left toward scabbard mouth
          const s1 = smooth01(sheatheProgress / 0.28);
          targetSwordRotX = THREE.MathUtils.lerp(1.84, 0.26, s1);
          targetSwordRotY = THREE.MathUtils.lerp(0.18, -0.18, s1);
          targetSwordRotZ = THREE.MathUtils.lerp(0.12, -1.42, s1);
        } else {
          // Stage 2: Guide blade tip straight into scabbard throat alignment
          const s2 = smooth01((sheatheProgress - 0.28) / 0.16);
          targetSwordRotX = THREE.MathUtils.lerp(0.26, 0.16, s2);
          targetSwordRotY = THREE.MathUtils.lerp(-0.18, -0.10, s2);
          targetSwordRotZ = THREE.MathUtils.lerp(-1.42, -1.52, s2);
        }
      }
      if (anim.sheatheMode === 'scabbard' && sheatheProgress >= 0.42 && !anim.sheatheSoundPlayed) {
        anim.sheatheSoundPlayed = true;
        if (!props.isNpc) SoundEngine.playSwordSheatheSound(0.78);
      }
    } else if (isSwordDrawnOrDrawing) {
      if (!anim.isUnsheathingSword) {
        swordVisible = true;
        if (anim.isParryingSword) {
          const pu = THREE.MathUtils.clamp(1 - anim.parryTimer / anim.parryDuration, 0, 1);
          const pSide = anim.parrySide;
          if (pu < 0.28) {
            const p1 = 1 - Math.pow(1 - pu / 0.28, 2.6);
            targetSwordPosZ = THREE.MathUtils.lerp(0.015, 0.038, p1);
            targetSwordRotX = THREE.MathUtils.lerp(1.84, 0.86, p1);
            targetSwordRotY = THREE.MathUtils.lerp(0.18, -0.58 * pSide, p1);
            targetSwordRotZ = THREE.MathUtils.lerp(0.12, -1.16 * pSide, p1);
          } else if (pu < 0.58) {
            const clashPulse = Math.sin(((pu - 0.28) / 0.30) * Math.PI);
            const vib = Math.sin(pu * 52) * 0.055 * (1 - (pu - 0.28) / 0.30);
            targetSwordPosZ = 0.038 - clashPulse * 0.034;
            targetSwordRotX = 0.86 - clashPulse * 0.18 + vib;
            targetSwordRotY = -0.58 * pSide;
            targetSwordRotZ = -1.16 * pSide + vib * 0.8;
          } else {
            const r = smooth01((pu - 0.58) / 0.42);
            targetSwordPosZ = THREE.MathUtils.lerp(0.038, 0.015, r);
            targetSwordRotX = THREE.MathUtils.lerp(0.86, 1.84, r);
            targetSwordRotY = THREE.MathUtils.lerp(-0.58 * pSide, 0.18, r);
            targetSwordRotZ = THREE.MathUtils.lerp(-1.16 * pSide, 0.12, r);
          }
        } else if (anim.isSwinging && anim.currentSwingToolType === 'sword') {
          const sp = anim.swingProgress;
          const combo = anim.swordComboIndex;
          const slashAudioAt = combo === 2 ? 0.32 : combo === 1 ? 0.22 : 0.26;
          if (sp >= slashAudioAt && !anim.swordSwingSoundPlayed) {
            anim.swordSwingSoundPlayed = true;
            if (!props.isNpc) SoundEngine.playSwordSlashSound(combo, combo === 2 ? 0.85 : 0.74);
          }
          if (combo === 0) {
            // Wide open right-side windup -> full-extension aggressive diagonal cleave -> strong guard return
            if (sp < 0.28) {
              const u0 = sp / 0.28;
              const w = u0 < 0.74 ? smooth01(u0 / 0.74) : 1.0 - Math.sin(((u0 - 0.74) / 0.26) * Math.PI) * 0.035;
              targetSwordPosZ -= 0.030 * w;
              targetSwordRotX = THREE.MathUtils.lerp(1.84, 1.16, w);
              targetSwordRotY = THREE.MathUtils.lerp(0.18, -0.58, w);
              targetSwordRotZ = THREE.MathUtils.lerp(0.12, -0.74, w);
            } else if (sp < 0.58) {
              const s = 1 - Math.pow(1 - (sp - 0.28) / 0.30, 2.45);
              targetSwordRotX = THREE.MathUtils.lerp(1.16, 2.34, s);
              targetSwordRotY = THREE.MathUtils.lerp(-0.58, 0.88, s);
              targetSwordRotZ = THREE.MathUtils.lerp(-0.74, -0.82, s);
            } else {
              const r = smooth01((sp - 0.58) / 0.42);
              targetSwordRotX = THREE.MathUtils.lerp(2.34, 1.84, r);
              targetSwordRotY = THREE.MathUtils.lerp(0.88, 0.18, r);
              targetSwordRotZ = THREE.MathUtils.lerp(-0.82, 0.12, r);
            }
          } else if (combo === 1) {
            // Deep cross-left load -> wide tearing backhand arc outward -> guard recovery
            if (sp < 0.24) {
              const u1 = sp / 0.24;
              const w = u1 < 0.74 ? smooth01(u1 / 0.74) : 1.0 - Math.sin(((u1 - 0.74) / 0.26) * Math.PI) * 0.035;
              targetSwordPosZ -= 0.024 * w;
              targetSwordRotX = THREE.MathUtils.lerp(1.84, 2.10, w);
              targetSwordRotY = THREE.MathUtils.lerp(0.18, 0.72, w);
              targetSwordRotZ = THREE.MathUtils.lerp(0.12, -0.56, w);
            } else if (sp < 0.56) {
              const s = 1 - Math.pow(1 - (sp - 0.24) / 0.32, 2.35);
              targetSwordRotX = THREE.MathUtils.lerp(2.10, 2.24, s);
              targetSwordRotY = THREE.MathUtils.lerp(0.72, -0.92, s);
              targetSwordRotZ = THREE.MathUtils.lerp(-0.56, 0.96, s);
            } else {
              const r = smooth01((sp - 0.56) / 0.44);
              targetSwordRotX = THREE.MathUtils.lerp(2.24, 1.84, r);
              targetSwordRotY = THREE.MathUtils.lerp(-0.92, 0.18, r);
              targetSwordRotZ = THREE.MathUtils.lerp(0.96, 0.12, r);
            }
          } else {
            // Fierce high open raise -> full-body diagonal execution chop -> bite & recovery
            if (sp < 0.34) {
              const u2 = sp / 0.34;
              const w = u2 < 0.76 ? smooth01(u2 / 0.76) : 1.0 - Math.sin(((u2 - 0.76) / 0.24) * Math.PI) * 0.035;
              targetSwordPosZ -= 0.032 * w;
              targetSwordRotX = THREE.MathUtils.lerp(1.84, 1.08, w);
              targetSwordRotY = THREE.MathUtils.lerp(0.18, -0.24, w);
              targetSwordRotZ = THREE.MathUtils.lerp(0.12, -0.36, w);
            } else if (sp < 0.62) {
              const s = 1 - Math.pow(1 - (sp - 0.34) / 0.28, 2.55);
              targetSwordRotX = THREE.MathUtils.lerp(1.08, 2.66, s);
              targetSwordRotY = THREE.MathUtils.lerp(-0.24, 0.56, s);
              targetSwordRotZ = THREE.MathUtils.lerp(-0.36, 0.32, s);
            } else if (sp < 0.72) {
              const b = Math.sin(((sp - 0.62) / 0.10) * Math.PI);
              targetSwordRotX = 2.66 + b * 0.09;
              targetSwordRotY = 0.56;
              targetSwordRotZ = 0.32;
            } else {
              const r = smooth01((sp - 0.72) / 0.28);
              targetSwordRotX = THREE.MathUtils.lerp(2.66, 1.84, r);
              targetSwordRotY = THREE.MathUtils.lerp(0.56, 0.18, r);
              targetSwordRotZ = THREE.MathUtils.lerp(0.32, 0.12, r);
            }
          }
        }
        if (hitEnv > 0.001 || Math.abs(hitBladeVib) > 0.0005) {
          targetSwordPosZ -= 0.026 * hitEnv;
          targetSwordRotX -= 0.16 * hitEnv + hitBladeVib;
          targetSwordRotZ += (anim.swordComboIndex === 1 ? -0.12 : 0.12) * hitEnv + hitBladeVib * 0.65;
        }
      } else if (anim.swordDrawMode === 'quick') {
        swordVisible = true;
        const eq = 1 - Math.pow(1 - unsheatheProgress, 3);
        targetSwordRotX = THREE.MathUtils.lerp(0.85, 1.84, eq);
        targetSwordRotY = THREE.MathUtils.lerp(-0.42, 0.18, eq);
        targetSwordRotZ = THREE.MathUtils.lerp(-0.45, 0.12, eq);
      } else if (unsheatheProgress >= 0.64 || !isSelectedSwordFromScabbard) {
        swordVisible = true;
        if (unsheatheProgress < 0.85) {
          // Phase 3: Blade exited scabbard horizontally-right; right arm pulls outward & rotates blade forward
          const p3 = smooth01((unsheatheProgress - 0.64) / 0.21);
          targetSwordRotX = THREE.MathUtils.lerp(0.24, 1.42, p3);
          targetSwordRotY = THREE.MathUtils.lerp(-0.18, 0.10, p3);
          targetSwordRotZ = THREE.MathUtils.lerp(-1.42, -0.18, p3);
        } else {
          // Phase 4: Snap smoothly into diagonal-forward ready guard
          const p4 = 1 - Math.pow(1 - (unsheatheProgress - 0.85) / 0.15, 2.8);
          const settleOvershoot = Math.sin(p4 * Math.PI) * 0.10;
          targetSwordRotX = THREE.MathUtils.lerp(1.42, 1.84, p4) + settleOvershoot;
          targetSwordRotY = THREE.MathUtils.lerp(0.10, 0.18, p4);
          targetSwordRotZ = THREE.MathUtils.lerp(-0.18, 0.12, p4);
        }
      }
    }

    if (swordInRightHandRef.current) {
      swordInRightHandRef.current.visible = swordVisible;
    }

    if (anim.isUnsheathingSword) {
      const audioDrawAt = anim.swordDrawMode === 'scabbard' ? 0.22 : 0.05;
      const audioFlourishAt = anim.swordDrawMode === 'scabbard' ? 0.64 : 0.35;
      if (unsheatheProgress >= audioDrawAt && !anim.swordPlayedAudio) {
        anim.swordPlayedAudio = true;
        if (!props.isNpc) SoundEngine.playSwordUnsheatheSound(anim.swordDrawMode === 'scabbard' ? 0.95 : 0.55);
      }
      if (unsheatheProgress >= audioFlourishAt && !anim.swordFlourishPlayed) {
        anim.swordFlourishPlayed = true;
        if (!props.isNpc) SoundEngine.playSwordFlourishSound(0.85);
      }
    }

    // -------------------------------------------------------------
    // LEFT & RIGHT ARM TARGET COMPUTATION (with MGSV Stealth CQC Tuck)
    // -------------------------------------------------------------
    const lateralArmSwayZ = Math.sin(anim.walkTime) * 0.055 * effWSide * anim.moveLerp;
    const armMedialArcL = (leftArmWave < 0 ? leftArmWave * 0.052 : 0) * effWFwd * anim.moveLerp;
    const armMedialArcR = (rightArmWave < 0 ? -rightArmWave * 0.052 : 0) * effWFwd * anim.moveLerp;
    const armSwingTwistL = leftArmWave * THREE.MathUtils.lerp(0.065, 0.11, anim.sprintLerp) * effWFwd * anim.moveLerp;
    const armSwingTwistR = -rightArmWave * THREE.MathUtils.lerp(0.065, 0.11, anim.sprintLerp) * effWFwd * anim.moveLerp;
    const stealthArmW = crouchW * (1 - waterPoseW) * (1 - anim.jumpLerp * 0.72) * (1 - brakeT);
    const stealthBreathArm = breathWave * 0.012 * (1 - anim.moveLerp);
    // Low-profile MGSV arms dropped near waist/thighs rather than raised across chest
    const stealthArmLX = -0.14 + leftArmWave * 0.18 * anim.moveLerp + stealthBreathArm;
    const stealthArmLY = -0.10 - 0.03 * anim.moveLerp;
    const stealthArmLZ = Math.max(0.055, 0.075 + (isFemBody ? 0.02 : 0));
    const stealthForearmLX = -0.38 - Math.max(0, -leftArmWave) * 0.12 * anim.moveLerp;
    const stealthArmRX = -0.06 + rightArmWave * 0.18 * anim.moveLerp - stealthBreathArm;
    const stealthArmRY = 0.08 + 0.03 * anim.moveLerp;
    const stealthArmRZ = -Math.max(0.055, 0.075 + (isFemBody ? 0.02 : 0));
    const stealthForearmRX = -0.44 - Math.max(0, -rightArmWave) * 0.12 * anim.moveLerp;

    let leftArmTargetX = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(leftUpperArmX, stealthArmLX, stealthArmW),
      wTargetArmLX,
      waterPoseW
    );
    let leftArmTargetY = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(armSwingTwistL + surgeArmDriveY_L, stealthArmLY, stealthArmW),
      wTargetArmLY,
      waterPoseW
    );
    let leftArmTargetZ = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(
        armSwingOut + lateralArmSwayZ + armMedialArcL + surgeArmDriveZ_L + (leftArmDelta?.rotation?.[2] ?? 0) * anim.moveLerp,
        stealthArmLZ,
        stealthArmW
      ),
      wTargetArmLZ,
      waterPoseW
    );
    let leftForearmTargetX = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(leftForearmX, stealthForearmLX, stealthArmW),
      wTargetForearmLX,
      waterPoseW
    );

    let bowMeshVisible = false;
    let bowRightMeshVisible = false;
    let bowQuiverMountVisible = false;
    let bowRightHandArrowVisible = false;
    let bowNockedArrowVisible = false;
    let bowLimbFlex = 0;
    let bowStringPullZ = 0;
    let bowStringTwang = 0;
    let bowUseQuatL = false;
    let bowUseQuatR = false;
    const bowRootPosX = 0;
    const bowRootPosY = -0.315;
    const bowRootPosZ = 0.015;

    let rightArmTargetX = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(rightUpperArmX, stealthArmRX, stealthArmW),
      wTargetArmRX,
      waterPoseW
    );
    let rightArmTargetY = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(armSwingTwistR + surgeArmDriveY_R, stealthArmRY, stealthArmW),
      wTargetArmRY,
      waterPoseW
    );
    let rightArmTargetZ = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(
        -armSwingOut + lateralArmSwayZ + armMedialArcR + surgeArmDriveZ_R + (rightArmDelta?.rotation?.[2] ?? 0) * anim.moveLerp,
        stealthArmRZ,
        stealthArmW
      ),
      wTargetArmRZ,
      waterPoseW
    );
    let rightForearmTargetX = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(rightForearmX, stealthForearmRX, stealthArmW),
      wTargetForearmRX,
      waterPoseW
    );

    // Unconditionally damp sword combat leg stance blend EVERY frame (prevents freeze at 1.0 after sheathing)
    const combatStanceFade = (1 - waterPoseW) * locomotionW;
    const swordCombatLegEntryReady =
      isSwordDrawnOrDrawing &&
      (!anim.isUnsheathingSword || anim.swordDrawMode === 'quick' || unsheatheProgress >= 0.54);
    const wantStationaryCombatLegs =
      swordCombatLegEntryReady &&
      !isMovingEffective &&
      anim.moveLerp < 0.12 &&
      waterPoseW < 0.35 &&
      locomotionW > 0.4;
    anim.combatStanceLegBlend = THREE.MathUtils.damp(
      anim.combatStanceLegBlend,
      wantStationaryCombatLegs ? 1.0 : 0.0,
      wantStationaryCombatLegs ? 7.2 : anim.isSheathingSword ? 6.8 : 13.0,
      delta
    );
    let activeCombatSquatDrop = 0;
    let activeCombatBodyZ = 0;

    // 1. Right-Handed Sword Unsheathe & Reverse Sheathe (2-Bone IK with outward elbows) + Ready Guard & 3-Hit Combo
    if (anim.isUnsheathingSword && waterPoseW < 0.35 && locomotionW > 0.4) {
      const u = unsheatheProgress;
      const moveMask = 1 - anim.moveLerp * 0.78;
      if (anim.swordDrawMode === 'quick') {
        const eq = 1 - Math.pow(1 - u, 3);
        rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, -0.46, eq);
        rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, 0.24, eq);
        rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, -0.24, eq);
        rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, -0.64, eq);
        leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, -0.44, eq);
        leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, -0.22, eq);
        leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, 0.22, eq);
        leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, -0.78, eq);
        targetBodyRotX += 0.055 * eq * moveMask;
        targetBodyRotY += -0.22 * eq * moveMask;
        targetBodyRotZ += 0.012 * eq * moveMask;
        targetChestRotX += 0.035 * eq;
        targetChestRotY += -0.10 * eq;
        activeCombatSquatDrop = Math.max(activeCombatSquatDrop, 0.025 * eq * legLenScale);
      } else if (u < 0.64) {
        // Phase 1 (0..0.24) & Phase 2 (0.24..0.64): Exact 2-Bone IK locking Left Hand on Scabbard & Right Hand on Hilt (Elbows strictly OUTWARD)
        const reachWeight = u < 0.16 ? smooth01(u / 0.16) : 1.0;
        const athleticDip = u < 0.24 ? smooth01(u / 0.24) : 1 - smooth01((u - 0.24) / 0.40);

        const protractR = Math.max(0.24, shoulderX * 0.80);
        const protractL = Math.max(0.24, shoulderX * 0.82);
        targetShoulderRX = THREE.MathUtils.lerp(-shoulderX, -protractR, reachWeight);
        targetShoulderRY = THREE.MathUtils.lerp(shoulderAgeY, shoulderAgeY - 0.025, reachWeight);
        targetShoulderRZ = THREE.MathUtils.lerp(shoulderAgeZ, shoulderAgeZ + 0.06, reachWeight);

        targetShoulderLX = THREE.MathUtils.lerp(shoulderX, protractL, reachWeight);
        targetShoulderLY = THREE.MathUtils.lerp(shoulderAgeY, shoulderAgeY - 0.015, reachWeight);
        targetShoulderLZ = THREE.MathUtils.lerp(shoulderAgeZ, shoulderAgeZ + 0.04, reachWeight);

        _ikScabbardPos.set(targetScabbardPosX, targetScabbardPosY, targetScabbardPosZ);
        _ikScabbardEuler.set(targetScabbardRotX, targetScabbardRotY, targetScabbardRotZ, 'XYZ');
        _ikScabbardQuat.setFromEuler(_ikScabbardEuler);

        _ikHiltLocal.set(0, -0.10, 0);
        _ikScabbardHoldTarget.copy(_ikHiltLocal).applyQuaternion(_ikScabbardQuat).add(_ikScabbardPos);
        _ikShoulderL.set(targetShoulderLX, targetShoulderLY, targetShoulderLZ);
        const ikForearmL = solveTwoBoneArmIK(
          _ikShoulderL,
          _ikScabbardHoldTarget,
          _ikPoleL,
          0.345,
          0.315,
          _ikEulerOut
        );
        leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, unwrapAngleNear(_ikEulerOut.x, leftArmTargetX), reachWeight);
        leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, unwrapAngleNear(_ikEulerOut.y, leftArmTargetY), reachWeight);
        leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, unwrapAngleNear(_ikEulerOut.z, leftArmTargetZ), reachWeight);
        leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, ikForearmL, reachWeight);

        _ikHiltLocal.set(0, 0.13 + scabbardSlideY, 0);
        _ikHiltTarget.copy(_ikHiltLocal).applyQuaternion(_ikScabbardQuat).add(_ikScabbardPos);
        _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);
        const ikForearmR = solveTwoBoneArmIK(
          _ikShoulderR,
          _ikHiltTarget,
          _ikPoleR,
          0.345,
          0.315,
          _ikEulerOut
        );
        rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, unwrapAngleNear(_ikEulerOut.x, rightArmTargetX), reachWeight);
        rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, unwrapAngleNear(_ikEulerOut.y, rightArmTargetY), reachWeight);
        rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, unwrapAngleNear(_ikEulerOut.z, rightArmTargetZ), reachWeight);
        rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, ikForearmR, reachWeight);

        anim.drawExitArmRX = rightArmTargetX;
        anim.drawExitArmRY = rightArmTargetY;
        anim.drawExitArmRZ = rightArmTargetZ;
        anim.drawExitForearmRX = rightForearmTargetX;
        anim.drawExitArmLX = leftArmTargetX;
        anim.drawExitArmLY = leftArmTargetY;
        anim.drawExitArmLZ = leftArmTargetZ;
        anim.drawExitForearmLX = leftForearmTargetX;
        anim.drawExitCaptured = true;

        const coilDir = u < 0.24 ? smooth01(u / 0.24) : THREE.MathUtils.lerp(1, -0.35, smooth01((u - 0.24) / 0.40));
        // Keep planted feet locked without sinking (use 2-bone IK squat drop + torso twist instead of FK leg offsets)
        activeCombatSquatDrop = Math.max(activeCombatSquatDrop, athleticDip * 0.022 * legLenScale);
        targetBodyRotY += coilDir * 0.045 * moveMask;
        targetChestRotY += coilDir * 0.135;
        targetChestRotX += athleticDip * 0.055;
      } else if (u < 0.85) {
        // Phase 3: Sword completely clear of scabbard; torso turns smoothly toward left-foot-forward combat guard
        const e3 = smooth01((u - 0.64) / 0.21);
        const startRX = unwrapAngleNear(anim.drawExitCaptured ? anim.drawExitArmRX : -0.82, -0.64);
        const startRY = unwrapAngleNear(anim.drawExitCaptured ? anim.drawExitArmRY : -0.18, -0.16);
        const startRZ = unwrapAngleNear(anim.drawExitCaptured ? anim.drawExitArmRZ : -0.44, -0.52);
        const startRF = anim.drawExitCaptured ? anim.drawExitForearmRX : -0.48;

        const startLX = unwrapAngleNear(anim.drawExitCaptured ? anim.drawExitArmLX : -0.52, -0.38);
        const startLY = unwrapAngleNear(anim.drawExitCaptured ? anim.drawExitArmLY : -0.18, -0.18);
        const startLZ = unwrapAngleNear(anim.drawExitCaptured ? anim.drawExitArmLZ : 0.24, 0.24);
        const startLF = anim.drawExitCaptured ? anim.drawExitForearmLX : -0.64;

        rightArmTargetX = THREE.MathUtils.lerp(startRX, -0.64, e3);
        rightArmTargetY = THREE.MathUtils.lerp(startRY, -0.16, e3);
        rightArmTargetZ = THREE.MathUtils.lerp(startRZ, -0.52, e3);
        rightForearmTargetX = THREE.MathUtils.lerp(startRF, -0.78, e3);

        leftArmTargetX = THREE.MathUtils.lerp(startLX, -0.38, e3);
        leftArmTargetY = THREE.MathUtils.lerp(startLY, -0.18, e3);
        leftArmTargetZ = THREE.MathUtils.lerp(startLZ, 0.24, e3);
        leftForearmTargetX = THREE.MathUtils.lerp(startLF, -0.66, e3);

        targetBodyRotY += THREE.MathUtils.lerp(-0.016, -0.13, e3) * moveMask;
        targetChestRotY += THREE.MathUtils.lerp(-0.047, -0.05, e3);
        targetBodyRotX += 0.032 * e3 * moveMask;
        targetChestRotX += 0.020 * e3;
        targetBodyRotZ += 0.007 * e3 * moveMask;
        activeCombatSquatDrop = Math.max(activeCombatSquatDrop, 0.014 * e3 * legLenScale);
      } else {
        // Phase 4: Settle seamlessly into exact Combat Guard pose (0.000 seam at u=1.0)
        const e4 = 1 - Math.pow(1 - (u - 0.85) / 0.15, 2.8);
        rightArmTargetX = THREE.MathUtils.lerp(-0.64, -0.46, e4);
        rightArmTargetY = THREE.MathUtils.lerp(-0.16, 0.24, e4);
        rightArmTargetZ = THREE.MathUtils.lerp(-0.52, -0.24, e4);
        rightForearmTargetX = THREE.MathUtils.lerp(-0.78, -0.64, e4);

        leftArmTargetX = THREE.MathUtils.lerp(-0.38, -0.44, e4);
        leftArmTargetY = THREE.MathUtils.lerp(-0.18, -0.22, e4);
        leftArmTargetZ = THREE.MathUtils.lerp(0.24, 0.22, e4);
        leftForearmTargetX = THREE.MathUtils.lerp(-0.66, -0.78, e4);

        targetBodyRotY += THREE.MathUtils.lerp(-0.13, -0.22, e4) * moveMask;
        targetChestRotY += THREE.MathUtils.lerp(-0.05, -0.10, e4);
        targetBodyRotX += THREE.MathUtils.lerp(0.032, 0.055, e4) * moveMask;
        targetChestRotX += THREE.MathUtils.lerp(0.020, 0.035, e4);
        targetBodyRotZ += THREE.MathUtils.lerp(0.007, 0.012, e4) * moveMask;
        activeCombatSquatDrop = Math.max(activeCombatSquatDrop, THREE.MathUtils.lerp(0.014, 0.025, e4) * legLenScale);
      }
    } else if (anim.isSheathingSword && waterPoseW < 0.35 && locomotionW > 0.4) {
      const p = sheatheProgress;
      const moveMask = 1 - anim.moveLerp * 0.78;
      if (anim.sheatheMode === 'quick') {
        const sq = smooth01(p);
        rightArmTargetX = THREE.MathUtils.lerp(-0.46, rightArmTargetX, sq);
        rightArmTargetY = THREE.MathUtils.lerp(0.24, rightArmTargetY, sq);
        rightArmTargetZ = THREE.MathUtils.lerp(-0.24, rightArmTargetZ, sq);
        rightForearmTargetX = THREE.MathUtils.lerp(-0.64, rightForearmTargetX, sq);
        leftArmTargetX = THREE.MathUtils.lerp(-0.44, leftArmTargetX, sq);
        leftArmTargetY = THREE.MathUtils.lerp(-0.22, leftArmTargetY, sq);
        leftArmTargetZ = THREE.MathUtils.lerp(0.22, leftArmTargetZ, sq);
        leftForearmTargetX = THREE.MathUtils.lerp(-0.78, leftForearmTargetX, sq);
        targetBodyRotY += THREE.MathUtils.lerp(-0.22, 0.0, sq) * moveMask;
        targetChestRotY += THREE.MathUtils.lerp(-0.10, 0.0, sq);
        targetBodyRotX += THREE.MathUtils.lerp(0.055, 0.0, sq) * moveMask;
        targetChestRotX += THREE.MathUtils.lerp(0.035, 0.0, sq);
        activeCombatSquatDrop = Math.max(activeCombatSquatDrop, 0.025 * (1 - sq) * legLenScale);
      } else if (p < 0.28) {
        // Stage 1: Starts seamlessly from Combat Guard -> open blade outward & grab scabbard with left hand
        const s1 = smooth01(p / 0.28);
        rightArmTargetX = THREE.MathUtils.lerp(-0.46, -0.66, s1);
        rightArmTargetY = THREE.MathUtils.lerp(0.24, -0.18, s1);
        rightArmTargetZ = THREE.MathUtils.lerp(-0.24, -0.52, s1);
        rightForearmTargetX = THREE.MathUtils.lerp(-0.64, -0.78, s1);

        _ikScabbardPos.set(targetScabbardPosX, targetScabbardPosY, targetScabbardPosZ);
        _ikScabbardEuler.set(targetScabbardRotX, targetScabbardRotY, targetScabbardRotZ, 'XYZ');
        _ikScabbardQuat.setFromEuler(_ikScabbardEuler);
        _ikHiltLocal.set(0, -0.10, 0);
        _ikScabbardHoldTarget.copy(_ikHiltLocal).applyQuaternion(_ikScabbardQuat).add(_ikScabbardPos);
        const protractL = Math.max(0.24, shoulderX * 0.82);
        targetShoulderLX = THREE.MathUtils.lerp(shoulderX, protractL, s1);
        targetShoulderLY = THREE.MathUtils.lerp(shoulderAgeY, shoulderAgeY - 0.015, s1);
        targetShoulderLZ = THREE.MathUtils.lerp(shoulderAgeZ, shoulderAgeZ + 0.04, s1);
        _ikShoulderL.set(targetShoulderLX, targetShoulderLY, targetShoulderLZ);
        const ikForearmL = solveTwoBoneArmIK(
          _ikShoulderL,
          _ikScabbardHoldTarget,
          _ikPoleL,
          0.345,
          0.315,
          _ikEulerOut
        );
        leftArmTargetX = THREE.MathUtils.lerp(-0.44, unwrapAngleNear(_ikEulerOut.x, -0.44), s1);
        leftArmTargetY = THREE.MathUtils.lerp(-0.22, unwrapAngleNear(_ikEulerOut.y, -0.22), s1);
        leftArmTargetZ = THREE.MathUtils.lerp(0.22, unwrapAngleNear(_ikEulerOut.z, 0.22), s1);
        leftForearmTargetX = THREE.MathUtils.lerp(-0.78, ikForearmL, s1);

        targetBodyRotY += THREE.MathUtils.lerp(-0.22, 0.02, s1) * moveMask;
        targetChestRotY += THREE.MathUtils.lerp(-0.10, 0.08, s1);
        targetBodyRotX += THREE.MathUtils.lerp(0.055, 0.02, s1) * moveMask;
        targetChestRotX += THREE.MathUtils.lerp(0.035, 0.03, s1);
        targetBodyRotZ += THREE.MathUtils.lerp(0.012, 0.0, s1) * moveMask;
        activeCombatSquatDrop = Math.max(activeCombatSquatDrop, THREE.MathUtils.lerp(0.025, 0.010, s1) * legLenScale);
      } else if (p < 0.44) {
        // Stage 2: Smoothly guide sword tip into lifted scabbard mouth (blending from Stage 1 pose into IK throat target)
        const s2 = smooth01((p - 0.28) / 0.16);
        const protractR = Math.max(0.24, shoulderX * 0.80);
        const protractL = Math.max(0.24, shoulderX * 0.82);
        targetShoulderRX = THREE.MathUtils.lerp(-shoulderX, -protractR, s2);
        targetShoulderRY = THREE.MathUtils.lerp(shoulderAgeY, shoulderAgeY - 0.025, s2);
        targetShoulderRZ = THREE.MathUtils.lerp(shoulderAgeZ, shoulderAgeZ + 0.06, s2);
        targetShoulderLX = protractL;
        targetShoulderLY = shoulderAgeY - 0.015;
        targetShoulderLZ = shoulderAgeZ + 0.04;

        _ikScabbardPos.set(targetScabbardPosX, targetScabbardPosY, targetScabbardPosZ);
        _ikScabbardEuler.set(targetScabbardRotX, targetScabbardRotY, targetScabbardRotZ, 'XYZ');
        _ikScabbardQuat.setFromEuler(_ikScabbardEuler);

        _ikHiltLocal.set(0, -0.10, 0);
        _ikScabbardHoldTarget.copy(_ikHiltLocal).applyQuaternion(_ikScabbardQuat).add(_ikScabbardPos);
        _ikShoulderL.set(targetShoulderLX, targetShoulderLY, targetShoulderLZ);
        const ikForearmL = solveTwoBoneArmIK(
          _ikShoulderL,
          _ikScabbardHoldTarget,
          _ikPoleL,
          0.345,
          0.315,
          _ikEulerOut
        );
        leftArmTargetX = unwrapAngleNear(_ikEulerOut.x, anim.smArmLX);
        leftArmTargetY = unwrapAngleNear(_ikEulerOut.y, anim.smArmLY);
        leftArmTargetZ = unwrapAngleNear(_ikEulerOut.z, anim.smArmLZ);
        leftForearmTargetX = ikForearmL;

        _ikHiltLocal.set(0, 0.13 + 0.98, 0);
        _ikHiltTarget.copy(_ikHiltLocal).applyQuaternion(_ikScabbardQuat).add(_ikScabbardPos);
        _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);
        const ikForearmR = solveTwoBoneArmIK(
          _ikShoulderR,
          _ikHiltTarget,
          _ikPoleR,
          0.345,
          0.315,
          _ikEulerOut
        );
        rightArmTargetX = THREE.MathUtils.lerp(-0.66, unwrapAngleNear(_ikEulerOut.x, -0.66), s2);
        rightArmTargetY = THREE.MathUtils.lerp(-0.18, unwrapAngleNear(_ikEulerOut.y, -0.18), s2);
        rightArmTargetZ = THREE.MathUtils.lerp(-0.52, unwrapAngleNear(_ikEulerOut.z, -0.52), s2);
        rightForearmTargetX = THREE.MathUtils.lerp(-0.78, ikForearmR, s2);

        targetBodyRotY += THREE.MathUtils.lerp(0.02, -0.02, s2) * moveMask;
        targetChestRotY += THREE.MathUtils.lerp(0.08, -0.03, s2);
      } else if (p < 0.80) {
        // Stage 3: Full 2-Bone IK pushing sword horizontally-left all the way down into scabbard
        const s3 = smooth01((p - 0.44) / 0.36);
        const seatDip = Math.sin(Math.min(1, s3 / 0.85) * Math.PI) * 0.024;

        const protractR = Math.max(0.24, shoulderX * 0.80);
        const protractL = Math.max(0.24, shoulderX * 0.82);
        targetShoulderRX = -protractR;
        targetShoulderRY = shoulderAgeY - 0.025;
        targetShoulderRZ = shoulderAgeZ + 0.06;
        targetShoulderLX = protractL;
        targetShoulderLY = shoulderAgeY - 0.015;
        targetShoulderLZ = shoulderAgeZ + 0.04;

        _ikScabbardPos.set(targetScabbardPosX, targetScabbardPosY, targetScabbardPosZ);
        _ikScabbardEuler.set(targetScabbardRotX, targetScabbardRotY, targetScabbardRotZ, 'XYZ');
        _ikScabbardQuat.setFromEuler(_ikScabbardEuler);

        _ikHiltLocal.set(0, -0.10, 0);
        _ikScabbardHoldTarget.copy(_ikHiltLocal).applyQuaternion(_ikScabbardQuat).add(_ikScabbardPos);
        _ikShoulderL.set(targetShoulderLX, targetShoulderLY, targetShoulderLZ);
        const ikForearmL = solveTwoBoneArmIK(
          _ikShoulderL,
          _ikScabbardHoldTarget,
          _ikPoleL,
          0.345,
          0.315,
          _ikEulerOut
        );
        leftArmTargetX = unwrapAngleNear(_ikEulerOut.x, anim.smArmLX);
        leftArmTargetY = unwrapAngleNear(_ikEulerOut.y, anim.smArmLY);
        leftArmTargetZ = unwrapAngleNear(_ikEulerOut.z, anim.smArmLZ);
        leftForearmTargetX = ikForearmL;

        _ikHiltLocal.set(0, 0.13 + scabbardSlideY, 0);
        _ikHiltTarget.copy(_ikHiltLocal).applyQuaternion(_ikScabbardQuat).add(_ikScabbardPos);
        _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);
        const ikForearmR = solveTwoBoneArmIK(
          _ikShoulderR,
          _ikHiltTarget,
          _ikPoleR,
          0.345,
          0.315,
          _ikEulerOut
        );
        rightArmTargetX = unwrapAngleNear(_ikEulerOut.x, anim.smArmRX);
        rightArmTargetY = unwrapAngleNear(_ikEulerOut.y, anim.smArmRY);
        rightArmTargetZ = unwrapAngleNear(_ikEulerOut.z, anim.smArmRZ);
        rightForearmTargetX = ikForearmR;

        anim.sheatheExitArmRX = rightArmTargetX;
        anim.sheatheExitArmRY = rightArmTargetY;
        anim.sheatheExitArmRZ = rightArmTargetZ;
        anim.sheatheExitForearmRX = rightForearmTargetX;
        anim.sheatheExitArmLX = leftArmTargetX;
        anim.sheatheExitArmLY = leftArmTargetY;
        anim.sheatheExitArmLZ = leftArmTargetZ;
        anim.sheatheExitForearmLX = leftForearmTargetX;
        anim.sheatheExitCaptured = true;

        const coil = THREE.MathUtils.lerp(-0.02, 0.06, s3);
        activeCombatSquatDrop = Math.max(activeCombatSquatDrop, seatDip * 0.72 * legLenScale);
        targetBodyRotY += coil * moveMask;
        targetChestRotY += coil * 1.25;
        targetChestRotX += seatDip * 1.25;
      } else {
        // Stage 4: Release seated hilt & return both arms smoothly to neutral/next-item stance
        const s4 = smooth01((p - 0.80) / 0.20);
        const protractR = Math.max(0.24, shoulderX * 0.80);
        const protractL = Math.max(0.24, shoulderX * 0.82);
        targetShoulderRX = THREE.MathUtils.lerp(-protractR, -shoulderX, s4);
        targetShoulderRY = THREE.MathUtils.lerp(shoulderAgeY - 0.025, shoulderAgeY, s4);
        targetShoulderRZ = THREE.MathUtils.lerp(shoulderAgeZ + 0.06, shoulderAgeZ, s4);
        targetShoulderLX = THREE.MathUtils.lerp(protractL, shoulderX, s4);
        targetShoulderLY = THREE.MathUtils.lerp(shoulderAgeY - 0.015, shoulderAgeY, s4);
        targetShoulderLZ = THREE.MathUtils.lerp(shoulderAgeZ + 0.04, shoulderAgeZ, s4);

        const exRX = anim.sheatheExitCaptured ? anim.sheatheExitArmRX : -0.62;
        const exRY = anim.sheatheExitCaptured ? anim.sheatheExitArmRY : 0.18;
        const exRZ = anim.sheatheExitCaptured ? anim.sheatheExitArmRZ : -0.26;
        const exRF = anim.sheatheExitCaptured ? anim.sheatheExitForearmRX : -0.64;

        const exLX = anim.sheatheExitCaptured ? anim.sheatheExitArmLX : -0.45;
        const exLY = anim.sheatheExitCaptured ? anim.sheatheExitArmLY : -0.18;
        const exLZ = anim.sheatheExitCaptured ? anim.sheatheExitArmLZ : 0.22;
        const exLF = anim.sheatheExitCaptured ? anim.sheatheExitForearmLX : -0.60;

        rightArmTargetX = THREE.MathUtils.lerp(exRX, rightArmTargetX, s4);
        rightArmTargetY = THREE.MathUtils.lerp(exRY, rightArmTargetY, s4);
        rightArmTargetZ = THREE.MathUtils.lerp(exRZ, rightArmTargetZ, s4);
        rightForearmTargetX = THREE.MathUtils.lerp(exRF, rightForearmTargetX, s4);

        leftArmTargetX = THREE.MathUtils.lerp(exLX, leftArmTargetX, s4);
        leftArmTargetY = THREE.MathUtils.lerp(exLY, leftArmTargetY, s4);
        leftArmTargetZ = THREE.MathUtils.lerp(exLZ, leftArmTargetZ, s4);
        leftForearmTargetX = THREE.MathUtils.lerp(exLF, leftForearmTargetX, s4);

        targetBodyRotY += 0.06 * (1 - s4) * moveMask;
        targetChestRotY += 0.075 * (1 - s4);
      }
    } else {
      if (isSwordReady && (combatStanceFade > 0.05 || (anim.isSwinging && anim.currentSwingToolType === 'sword'))) {
        // Right-Handed Swordsman Full-Body Guard + 3-Hit Kinetic-Chain Combo
        // Stationary: Exact 2-bone planted-foot solver keeps both feet locked to fixed ground anchors while pelvis/hips/torso/head drive strikes.
        // Moving: Stance legs blend smoothly to 0 so natural walking/running leg stride operates unhindered beneath combat upper body.
        const breathMoveAtten = 1 - anim.moveLerp;
        const guardBob = Math.sin(elapsed * 2.3) * 0.024 * breathMoveAtten + anim.moveLerp * Math.sin(anim.walkTime * 2) * 0.045;
        const guardSway = Math.cos(elapsed * 1.15) * 0.016 * breathMoveAtten;

        // Ready Combat Guard Baseline Pose
        let idleRX = -0.46 + guardBob;
        let idleRY = 0.24;
        let idleRZ = -0.24 - Math.cos(elapsed * 2.3) * 0.014 * breathMoveAtten;
        let forearmRIdle = -0.64 - guardBob * 0.45;

        let leftCounterArmX = -0.44 + guardBob * 0.5;
        let leftCounterArmY = -0.22;
        let leftCounterArmZ = 0.22 + guardSway * 0.5;
        let leftCounterForearm = -0.78 - guardBob * 0.4;

        let combatBodyZ = 0.0;
        let combatBodyRotX = 0.055;
        let combatBodyRotY = -0.22 + guardSway * 0.4;
        let combatBodyRotZ = 0.012;
        let combatChestRotY = -0.10;
        let combatChestRotX = 0.035;
        let combatSquatDrop = 0.025 * legLenScale;

        let combatHeadPitch = 0.045 + Math.sin(elapsed * 2.3) * 0.012 * breathMoveAtten;
        let combatHeadRoll = -0.018;

        let pullbackShoulderRetract = 0;
        if (anim.isParryingSword) {
          const pu = THREE.MathUtils.clamp(1 - anim.parryTimer / anim.parryDuration, 0, 1);
          const pSide = anim.parrySide;
          if (pu < 0.28) {
            const p1 = 1 - Math.pow(1 - pu / 0.28, 2.5);
            pullbackShoulderRetract = -0.02 * p1;
            idleRX = THREE.MathUtils.lerp(-0.46, -1.32, p1);
            idleRY = THREE.MathUtils.lerp(0.24, 0.78 * pSide, p1);
            idleRZ = THREE.MathUtils.lerp(-0.24, 0.34 * pSide, p1);
            forearmRIdle = THREE.MathUtils.lerp(-0.64, -1.28, p1);

            leftCounterArmX = THREE.MathUtils.lerp(-0.44, -0.78, p1);
            leftCounterArmY = THREE.MathUtils.lerp(-0.22, -0.34, p1);
            leftCounterArmZ = THREE.MathUtils.lerp(0.22, 0.28, p1);
            leftCounterForearm = THREE.MathUtils.lerp(-0.78, -1.04, p1);

            combatBodyZ = -0.04 * p1;
            combatBodyRotX = THREE.MathUtils.lerp(0.055, 0.095, p1);
            combatBodyRotY = THREE.MathUtils.lerp(-0.22, -0.14 * pSide, p1);
            combatBodyRotZ = THREE.MathUtils.lerp(0.012, -0.05 * pSide, p1);
            combatChestRotY = THREE.MathUtils.lerp(-0.10, -0.26 * pSide, p1);
            combatChestRotX = THREE.MathUtils.lerp(0.035, 0.12, p1);
            combatSquatDrop = THREE.MathUtils.lerp(0.025, 0.068, p1) * legLenScale;

            combatHeadPitch = THREE.MathUtils.lerp(0.045, 0.08, p1);
            combatHeadRoll = THREE.MathUtils.lerp(-0.018, 0.05 * pSide, p1);
          } else if (pu < 0.58) {
            const clashPulse = Math.sin(((pu - 0.28) / 0.30) * Math.PI);
            pullbackShoulderRetract = 0.028 * clashPulse;
            idleRX = -1.32 + clashPulse * 0.16;
            idleRY = 0.78 * pSide - clashPulse * 0.14 * pSide;
            idleRZ = 0.34 * pSide;
            forearmRIdle = -1.28 - clashPulse * 0.18;

            leftCounterArmX = -0.78 - clashPulse * 0.10;
            leftCounterArmY = -0.34;
            leftCounterArmZ = 0.28;
            leftCounterForearm = -1.04;

            combatBodyZ = -0.04 - clashPulse * 0.035;
            combatBodyRotX = 0.095 - clashPulse * 0.05;
            combatBodyRotY = -0.14 * pSide;
            combatBodyRotZ = -0.05 * pSide;
            combatChestRotY = -0.26 * pSide - clashPulse * 0.12 * pSide;
            combatChestRotX = 0.12 - clashPulse * 0.06;
            combatSquatDrop = (0.068 + clashPulse * 0.02) * legLenScale;

            combatHeadPitch = 0.08 - clashPulse * 0.03;
            combatHeadRoll = 0.05 * pSide;
          } else {
            const r = smooth01((pu - 0.58) / 0.42);
            idleRX = THREE.MathUtils.lerp(-1.32, -0.46, r);
            idleRY = THREE.MathUtils.lerp(0.78 * pSide, 0.24, r);
            idleRZ = THREE.MathUtils.lerp(0.34 * pSide, -0.24, r);
            forearmRIdle = THREE.MathUtils.lerp(-1.28, -0.64, r);

            leftCounterArmX = THREE.MathUtils.lerp(-0.78, -0.44, r);
            leftCounterArmY = THREE.MathUtils.lerp(-0.34, -0.22, r);
            leftCounterArmZ = THREE.MathUtils.lerp(0.28, 0.22, r);
            leftCounterForearm = THREE.MathUtils.lerp(-1.04, -0.78, r);

            combatBodyZ = THREE.MathUtils.lerp(-0.04, 0, r);
            combatBodyRotX = THREE.MathUtils.lerp(0.095, 0.055, r);
            combatBodyRotY = THREE.MathUtils.lerp(-0.14 * pSide, -0.22, r);
            combatBodyRotZ = THREE.MathUtils.lerp(-0.05 * pSide, 0.012, r);
            combatChestRotY = THREE.MathUtils.lerp(-0.26 * pSide, -0.10, r);
            combatChestRotX = THREE.MathUtils.lerp(0.12, 0.035, r);
            combatSquatDrop = THREE.MathUtils.lerp(0.068, 0.025, r) * legLenScale;

            combatHeadPitch = THREE.MathUtils.lerp(0.08, 0.045, r);
            combatHeadRoll = THREE.MathUtils.lerp(0.05 * pSide, -0.018, r);
          }
        } else if (anim.isSwinging && anim.currentSwingToolType === 'sword') {
          const sp = anim.swingProgress;
          const combo = anim.swordComboIndex;
          if (combo === 0) {
            // Hit 0: Wide Open Right-Side Windup -> Full-Extension Aggressive Diagonal Slash -> Balanced Guard Return
            if (sp < 0.28) {
              const u0 = sp / 0.28;
              const w = u0 < 0.74 ? smooth01(u0 / 0.74) : 1.0 - Math.sin(((u0 - 0.74) / 0.26) * Math.PI) * 0.035;
              pullbackShoulderRetract = 0.055 * w;
              idleRX = THREE.MathUtils.lerp(-0.46, -1.55, w);
              idleRY = THREE.MathUtils.lerp(0.24, -1.18, w);
              idleRZ = THREE.MathUtils.lerp(-0.24, -1.12, w);
              forearmRIdle = THREE.MathUtils.lerp(-0.64, -0.78, w);

              leftCounterArmX = THREE.MathUtils.lerp(-0.44, -0.68, w);
              leftCounterArmY = THREE.MathUtils.lerp(-0.22, -0.34, w);
              leftCounterArmZ = THREE.MathUtils.lerp(0.22, 0.36, w);
              leftCounterForearm = THREE.MathUtils.lerp(-0.78, -0.88, w);

              combatBodyZ = -0.070 * w;
              combatBodyRotX = THREE.MathUtils.lerp(0.055, -0.065, w);
              combatBodyRotY = THREE.MathUtils.lerp(-0.22, -0.42, w);
              combatBodyRotZ = THREE.MathUtils.lerp(0.012, 0.068, w);
              combatChestRotY = THREE.MathUtils.lerp(-0.10, -0.62, w);
              combatChestRotX = THREE.MathUtils.lerp(0.035, -0.16, w);
              combatSquatDrop = THREE.MathUtils.lerp(0.025, 0.048, w) * legLenScale;

              combatHeadPitch = THREE.MathUtils.lerp(0.045, -0.055, w);
              combatHeadRoll = THREE.MathUtils.lerp(-0.018, 0.085, w);
            } else if (sp < 0.58) {
              const s = 1 - Math.pow(1 - (sp - 0.28) / 0.30, 2.45);
              idleRX = THREE.MathUtils.lerp(-1.55, -0.08, s);
              idleRY = THREE.MathUtils.lerp(-1.18, 1.18, s);
              idleRZ = THREE.MathUtils.lerp(-1.12, 0.26, s);
              forearmRIdle = THREE.MathUtils.lerp(-0.78, -0.12, s);

              leftCounterArmX = THREE.MathUtils.lerp(-0.68, 0.62, s);
              leftCounterArmY = THREE.MathUtils.lerp(-0.34, 0.28, s);
              leftCounterArmZ = THREE.MathUtils.lerp(0.36, 0.42, s);
              leftCounterForearm = THREE.MathUtils.lerp(-0.88, -0.32, s);

              combatBodyZ = THREE.MathUtils.lerp(-0.070, 0.145, s);
              combatBodyRotX = THREE.MathUtils.lerp(-0.065, 0.135, s);
              combatBodyRotY = THREE.MathUtils.lerp(-0.42, 0.34, s);
              combatBodyRotZ = THREE.MathUtils.lerp(0.068, -0.065, s);
              combatChestRotY = THREE.MathUtils.lerp(-0.62, 0.68, s);
              combatChestRotX = THREE.MathUtils.lerp(-0.16, 0.26, s);
              combatSquatDrop = THREE.MathUtils.lerp(0.048, 0.082, s) * legLenScale;

              combatHeadPitch = THREE.MathUtils.lerp(-0.055, 0.095, s);
              combatHeadRoll = THREE.MathUtils.lerp(0.085, -0.085, s);
            } else {
              const r = smooth01((sp - 0.58) / 0.42);
              idleRX = THREE.MathUtils.lerp(-0.08, -0.46, r);
              idleRY = THREE.MathUtils.lerp(1.18, 0.24, r);
              idleRZ = THREE.MathUtils.lerp(0.26, -0.24, r);
              forearmRIdle = THREE.MathUtils.lerp(-0.12, -0.64, r);

              leftCounterArmX = THREE.MathUtils.lerp(0.62, -0.44, r);
              leftCounterArmY = THREE.MathUtils.lerp(0.28, -0.22, r);
              leftCounterArmZ = THREE.MathUtils.lerp(0.42, 0.22, r);
              leftCounterForearm = THREE.MathUtils.lerp(-0.32, -0.78, r);

              combatBodyZ = THREE.MathUtils.lerp(0.145, 0, r);
              combatBodyRotX = THREE.MathUtils.lerp(0.135, 0.055, r);
              combatBodyRotY = THREE.MathUtils.lerp(0.34, -0.22, r);
              combatBodyRotZ = THREE.MathUtils.lerp(-0.065, 0.012, r);
              combatChestRotY = THREE.MathUtils.lerp(0.68, -0.10, r);
              combatChestRotX = THREE.MathUtils.lerp(0.26, 0.035, r);
              combatSquatDrop = THREE.MathUtils.lerp(0.082, 0.025, r) * legLenScale;

              combatHeadPitch = THREE.MathUtils.lerp(0.095, 0.045, r);
              combatHeadRoll = THREE.MathUtils.lerp(-0.085, -0.018, r);
            }
          } else if (combo === 1) {
            // Hit 1: Deep Cross-Body Left Coil -> Explosive Open Outward Backhand Rip -> Guard
            if (sp < 0.24) {
              const u1 = sp / 0.24;
              const w = u1 < 0.74 ? smooth01(u1 / 0.74) : 1.0 - Math.sin(((u1 - 0.74) / 0.26) * Math.PI) * 0.035;
              pullbackShoulderRetract = 0.036 * w;
              idleRX = THREE.MathUtils.lerp(-0.46, -0.12, w);
              idleRY = THREE.MathUtils.lerp(0.24, 1.16, w);
              idleRZ = THREE.MathUtils.lerp(-0.24, 0.24, w);
              forearmRIdle = THREE.MathUtils.lerp(-0.64, -0.48, w);

              leftCounterArmX = THREE.MathUtils.lerp(-0.44, 0.38, w);
              leftCounterArmY = THREE.MathUtils.lerp(-0.22, 0.20, w);
              leftCounterArmZ = THREE.MathUtils.lerp(0.22, 0.28, w);
              leftCounterForearm = THREE.MathUtils.lerp(-0.78, -0.52, w);

              combatBodyZ = 0.062 * w;
              combatBodyRotX = THREE.MathUtils.lerp(0.055, 0.125, w);
              combatBodyRotY = THREE.MathUtils.lerp(-0.22, 0.32, w);
              combatBodyRotZ = THREE.MathUtils.lerp(0.012, -0.068, w);
              combatChestRotY = THREE.MathUtils.lerp(-0.10, 0.60, w);
              combatChestRotX = THREE.MathUtils.lerp(0.035, 0.22, w);
              combatSquatDrop = THREE.MathUtils.lerp(0.025, 0.068, w) * legLenScale;

              combatHeadPitch = THREE.MathUtils.lerp(0.045, 0.095, w);
              combatHeadRoll = THREE.MathUtils.lerp(-0.018, -0.068, w);
            } else if (sp < 0.56) {
              const s = 1 - Math.pow(1 - (sp - 0.24) / 0.32, 2.35);
              idleRX = THREE.MathUtils.lerp(-0.12, -1.78, s);
              idleRY = THREE.MathUtils.lerp(1.16, -1.16, s);
              idleRZ = THREE.MathUtils.lerp(0.24, -1.18, s);
              forearmRIdle = THREE.MathUtils.lerp(-0.48, -0.10, s);

              leftCounterArmX = THREE.MathUtils.lerp(0.38, -0.68, s);
              leftCounterArmY = THREE.MathUtils.lerp(0.20, -0.28, s);
              leftCounterArmZ = THREE.MathUtils.lerp(0.28, 0.44, s);
              leftCounterForearm = THREE.MathUtils.lerp(-0.52, -0.82, s);

              combatBodyZ = THREE.MathUtils.lerp(0.062, 0.120, s);
              combatBodyRotX = THREE.MathUtils.lerp(0.125, -0.035, s);
              combatBodyRotY = THREE.MathUtils.lerp(0.32, -0.40, s);
              combatBodyRotZ = THREE.MathUtils.lerp(-0.068, 0.072, s);
              combatChestRotY = THREE.MathUtils.lerp(0.60, -0.64, s);
              combatChestRotX = THREE.MathUtils.lerp(0.22, -0.16, s);
              combatSquatDrop = THREE.MathUtils.lerp(0.068, 0.024, s) * legLenScale;

              combatHeadPitch = THREE.MathUtils.lerp(0.095, -0.055, s);
              combatHeadRoll = THREE.MathUtils.lerp(-0.068, 0.082, s);
            } else {
              const r = smooth01((sp - 0.56) / 0.44);
              idleRX = THREE.MathUtils.lerp(-1.78, -0.46, r);
              idleRY = THREE.MathUtils.lerp(-1.16, 0.24, r);
              idleRZ = THREE.MathUtils.lerp(-1.18, -0.24, r);
              forearmRIdle = THREE.MathUtils.lerp(-0.10, -0.64, r);

              leftCounterArmX = THREE.MathUtils.lerp(-0.68, -0.44, r);
              leftCounterArmY = THREE.MathUtils.lerp(-0.28, -0.22, r);
              leftCounterArmZ = THREE.MathUtils.lerp(0.44, 0.22, r);
              leftCounterForearm = THREE.MathUtils.lerp(-0.82, -0.78, r);

              combatBodyZ = THREE.MathUtils.lerp(0.120, 0, r);
              combatBodyRotX = THREE.MathUtils.lerp(-0.035, 0.055, r);
              combatBodyRotY = THREE.MathUtils.lerp(-0.40, -0.22, r);
              combatBodyRotZ = THREE.MathUtils.lerp(0.072, 0.012, r);
              combatChestRotY = THREE.MathUtils.lerp(-0.64, -0.10, r);
              combatChestRotX = THREE.MathUtils.lerp(-0.16, 0.035, r);
              combatSquatDrop = THREE.MathUtils.lerp(0.024, 0.025, r) * legLenScale;

              combatHeadPitch = THREE.MathUtils.lerp(-0.055, 0.045, r);
              combatHeadRoll = THREE.MathUtils.lerp(0.082, -0.018, r);
            }
          } else {
            // Hit 2: Fierce High-Opening Overhead Gather -> Full-Body Weight Slam Cleave -> Heavy Bite & Guard
            if (sp < 0.34) {
              const u2 = sp / 0.34;
              const w = u2 < 0.76 ? smooth01(u2 / 0.76) : 1.0 - Math.sin(((u2 - 0.76) / 0.24) * Math.PI) * 0.035;
              pullbackShoulderRetract = 0.060 * w;
              idleRX = THREE.MathUtils.lerp(-0.46, -2.68, w);
              idleRY = THREE.MathUtils.lerp(0.24, -0.42, w);
              idleRZ = THREE.MathUtils.lerp(-0.24, -0.56, w);
              forearmRIdle = THREE.MathUtils.lerp(-0.64, -0.86, w);

              leftCounterArmX = THREE.MathUtils.lerp(-0.44, -0.82, w);
              leftCounterArmY = THREE.MathUtils.lerp(-0.22, -0.46, w);
              leftCounterArmZ = THREE.MathUtils.lerp(0.22, 0.26, w);
              leftCounterForearm = THREE.MathUtils.lerp(-0.78, -1.04, w);

              combatBodyZ = -0.080 * w;
              combatBodyRotX = THREE.MathUtils.lerp(0.055, -0.065, w);
              combatBodyRotY = THREE.MathUtils.lerp(-0.22, -0.34, w);
              combatBodyRotZ = THREE.MathUtils.lerp(0.012, 0.045, w);
              combatChestRotY = THREE.MathUtils.lerp(-0.10, -0.40, w);
              combatChestRotX = THREE.MathUtils.lerp(0.035, -0.32, w);
              combatSquatDrop = THREE.MathUtils.lerp(0.025, 0.055, w) * legLenScale;

              combatHeadPitch = THREE.MathUtils.lerp(0.045, -0.085, w);
              combatHeadRoll = THREE.MathUtils.lerp(-0.018, 0.048, w);
            } else if (sp < 0.62) {
              const s = 1 - Math.pow(1 - (sp - 0.34) / 0.28, 2.55);
              idleRX = THREE.MathUtils.lerp(-2.68, 0.38, s);
              idleRY = THREE.MathUtils.lerp(-0.42, 0.78, s);
              idleRZ = THREE.MathUtils.lerp(-0.56, 0.12, s);
              forearmRIdle = THREE.MathUtils.lerp(-0.86, -0.10, s);

              leftCounterArmX = THREE.MathUtils.lerp(-0.82, 0.68, s);
              leftCounterArmY = THREE.MathUtils.lerp(-0.46, 0.28, s);
              leftCounterArmZ = THREE.MathUtils.lerp(0.26, 0.46, s);
              leftCounterForearm = THREE.MathUtils.lerp(-1.04, -0.28, s);

              combatBodyZ = THREE.MathUtils.lerp(-0.080, 0.170, s);
              combatBodyRotX = THREE.MathUtils.lerp(-0.065, 0.180, s);
              combatBodyRotY = THREE.MathUtils.lerp(-0.34, 0.32, s);
              combatBodyRotZ = THREE.MathUtils.lerp(0.045, -0.068, s);
              combatChestRotY = THREE.MathUtils.lerp(-0.40, 0.52, s);
              combatChestRotX = THREE.MathUtils.lerp(-0.32, 0.44, s);
              combatSquatDrop = THREE.MathUtils.lerp(0.055, 0.105, s) * legLenScale;

              combatHeadPitch = THREE.MathUtils.lerp(-0.085, 0.135, s);
              combatHeadRoll = THREE.MathUtils.lerp(0.048, -0.072, s);
            } else if (sp < 0.72) {
              const b = Math.sin(((sp - 0.62) / 0.10) * Math.PI);
              idleRX = 0.38 + b * 0.08;
              idleRY = 0.78;
              idleRZ = 0.12;
              forearmRIdle = -0.10;

              leftCounterArmX = 0.68;
              leftCounterArmY = 0.28;
              leftCounterArmZ = 0.46;
              leftCounterForearm = -0.28;

              combatBodyZ = 0.170;
              combatBodyRotX = 0.180 + b * 0.03;
              combatBodyRotY = 0.32;
              combatBodyRotZ = -0.068;
              combatChestRotY = 0.52;
              combatChestRotX = 0.44 + b * 0.05;
              combatSquatDrop = (0.105 + b * 0.018) * legLenScale;

              combatHeadPitch = 0.135 + b * 0.035;
              combatHeadRoll = -0.072;
            } else {
              const r = smooth01((sp - 0.72) / 0.28);
              idleRX = THREE.MathUtils.lerp(0.38, -0.46, r);
              idleRY = THREE.MathUtils.lerp(0.78, 0.24, r);
              idleRZ = THREE.MathUtils.lerp(0.12, -0.24, r);
              forearmRIdle = THREE.MathUtils.lerp(-0.10, -0.64, r);

              leftCounterArmX = THREE.MathUtils.lerp(0.68, -0.44, r);
              leftCounterArmY = THREE.MathUtils.lerp(0.28, -0.22, r);
              leftCounterArmZ = THREE.MathUtils.lerp(0.46, 0.22, r);
              leftCounterForearm = THREE.MathUtils.lerp(-0.28, -0.78, r);

              combatBodyZ = THREE.MathUtils.lerp(0.170, 0, r);
              combatBodyRotX = THREE.MathUtils.lerp(0.180, 0.055, r);
              combatBodyRotY = THREE.MathUtils.lerp(0.32, -0.22, r);
              combatBodyRotZ = THREE.MathUtils.lerp(-0.068, 0.012, r);
              combatChestRotY = THREE.MathUtils.lerp(0.52, -0.10, r);
              combatChestRotX = THREE.MathUtils.lerp(0.44, 0.035, r);
              combatSquatDrop = THREE.MathUtils.lerp(0.105, 0.025, r) * legLenScale;

              combatHeadPitch = THREE.MathUtils.lerp(0.135, 0.045, r);
              combatHeadRoll = THREE.MathUtils.lerp(-0.072, -0.018, r);
            }
          }
        }

        // Stylized Hit Impact Absorb & Rebound across arm, chest, shoulder, and head
        if (hitEnv > 0.001) {
          const swingDirSign = anim.swordComboIndex === 1 ? -1 : 1;
          idleRX -= 0.16 * hitEnv;
          idleRZ -= 0.07 * hitEnv * swingDirSign;
          forearmRIdle -= 0.20 * hitEnv;
          leftCounterArmX += 0.08 * hitEnv;
          combatChestRotX += 0.085 * hitEnv;
          combatChestRotY -= 0.10 * hitEnv * swingDirSign;
          combatHeadPitch += 0.045 * hitEnv;
          pullbackShoulderRetract -= 0.024 * hitEnv;
        }

        const isSwordSwingingNow =
          anim.isParryingSword || (anim.isSwinging && anim.currentSwingToolType === 'sword');
        const swordBlend = combatStanceFade;
        // Legs stay strictly in walk/run gait while moving; adapt smoothly to combat stance when stationary
        const stanceLegW =
          anim.combatStanceLegBlend *
          combatStanceFade *
          (1 - anim.jumpLerp * 0.90) *
          (1 - anim.crouchLerp * 0.70);
        const torsoCombatW = isSwordSwingingNow
          ? combatStanceFade
          : combatStanceFade * (1 - anim.moveLerp * 0.68);

        // Arms & Active Off-Hand Counterbalance / Guard
        rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, idleRX, swordBlend);
        rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, idleRY, swordBlend);
        rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, idleRZ, swordBlend);
        rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, forearmRIdle, swordBlend);

        leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, leftCounterArmX, torsoCombatW);
        leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, leftCounterArmY, torsoCombatW);
        leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, leftCounterArmZ, torsoCombatW);
        leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, leftCounterForearm, torsoCombatW);

        // Pelvis vs Chest Yaw Split: keep pelvis square to stride while moving, route twist through upper chest!
        const pelvisYawScale = 0.14 + 0.86 * stanceLegW;
        const appliedBodyYaw = combatBodyRotY * torsoCombatW * pelvisYawScale;
        const appliedChestYaw = (combatChestRotY + combatBodyRotY * (1 - pelvisYawScale) * 0.88) * torsoCombatW;
        activeCombatBodyZ += combatBodyZ * stanceLegW;
        activeCombatSquatDrop = Math.max(activeCombatSquatDrop, combatSquatDrop * stanceLegW);
        targetBodyRotX += combatBodyRotX * torsoCombatW * (0.35 + 0.65 * stanceLegW);
        targetBodyRotY += appliedBodyYaw;
        targetBodyRotZ += combatBodyRotZ * torsoCombatW * (0.30 + 0.70 * stanceLegW);
        targetChestRotX += (combatChestRotX + combatBodyRotX * (1 - stanceLegW) * 0.55) * torsoCombatW;
        targetChestRotY += appliedChestYaw;

        targetShoulderLZ += pullbackShoulderRetract * 0.35 * swordBlend;
        targetShoulderRZ -= pullbackShoulderRetract * swordBlend;
        targetShoulderRX -= pullbackShoulderRetract * 0.5 * swordBlend;
        targetShoulderRZ += Math.sin(appliedChestYaw) * 0.045;
        targetShoulderLZ -= Math.sin(appliedChestYaw) * 0.035;

        // Head Counter-Rotation & Gaze Lock (headRef stays upright & level, no diagonal head tilt)
        targetHeadRotY -= appliedBodyYaw * 0.90;
        targetHeadRotX += (combatHeadPitch - (combatBodyRotX + combatChestRotX) * 0.62) * torsoCombatW;
        targetHeadRotZ -= combatBodyRotZ * 0.92 * torsoCombatW;
      }
    }

    // Unified 2-Bone Foot-Anchor + Stepping Arc Solver for Sword Draw, Guard & Sheathe Transitions
    // Eliminates leg teleportation, sliding & ground sinking across draw -> combat stance -> sheathe.
    const unifiedStanceLegW =
      anim.combatStanceLegBlend *
      combatStanceFade *
      (1 - anim.jumpLerp * 0.90) *
      (1 - anim.crouchLerp * 0.70) *
      (1 - anim.moveLerp * 0.92);
    const drawSquatLegMask =
      combatStanceFade *
      (1 - anim.jumpLerp * 0.90) *
      (1 - anim.crouchLerp * 0.75) *
      (1 - anim.moveLerp * 0.92);
    const drawSquatW = activeCombatSquatDrop > 0.001 ? drawSquatLegMask : 0;
    const totalStanceIkW = Math.max(unifiedStanceLegW, drawSquatW);

    if (totalStanceIkW > 0.004) {
      const segLen = 0.375 * legLenScale;
      const maxSpan = 1.965 * segLen;
      const uS = unifiedStanceLegW;

      // Interpolate floor anchors smoothly between neutral standing & split guard + add stepping foot lift during transitions
      const anchorXL = THREE.MathUtils.lerp(hipX, 0.145, uS);
      const anchorZL = THREE.MathUtils.lerp(0, 0.215 * legLenScale, uS);
      const anchorXR = THREE.MathUtils.lerp(-hipX, -0.175, uS);
      const anchorZR = THREE.MathUtils.lerp(0, -0.225 * legLenScale, uS);

      const stepLiftPhase = Math.sin(uS * Math.PI);
      const stepLiftL = stepLiftPhase * 0.062 * legLenScale * drawSquatLegMask;
      const stepLiftR = stepLiftPhase * 0.018 * legLenScale * drawSquatLegMask;

      targetBodyZ += activeCombatBodyZ;

      _legBodyQuat.setFromEuler(_legEuler.set(targetBodyRotX, targetBodyRotY, targetBodyRotZ, 'XYZ'));
      _legHipOffL.set(hipX, -0.375, 0).applyQuaternion(_legBodyQuat);
      _legHipOffR.set(-hipX, -0.375, 0).applyQuaternion(_legBodyQuat);

      const dxL = anchorXL - _legHipOffL.x;
      const dzL = anchorZL - (targetBodyZ + _legHipOffL.z);
      const dxR = anchorXR - _legHipOffR.x;
      const dzR = anchorZR - (targetBodyZ + _legHipOffR.z);

      const horizL = Math.hypot(dxL, dzL);
      const horizR = Math.hypot(dxR, dzR);
      const maxHipYL = Math.sqrt(Math.max(0.04, maxSpan * maxSpan - horizL * horizL)) + stepLiftL;
      const maxHipYR = Math.sqrt(Math.max(0.04, maxSpan * maxSpan - horizR * horizR)) + stepLiftR;

      const baseSquatBodyY = targetBodyY - activeCombatSquatDrop * drawSquatLegMask;
      const curHipYL = baseSquatBodyY + _legHipOffL.y;
      const curHipYR = baseSquatBodyY + _legHipOffR.y;
      const reachClampDrop = Math.max(0, curHipYL - maxHipYL, curHipYR - maxHipYR);
      const finalCombatBodyY = baseSquatBodyY - reachClampDrop;
      targetBodyY = THREE.MathUtils.lerp(targetBodyY, finalCombatBodyY, totalStanceIkW);

      _legInvBodyQuat.copy(_legBodyQuat).invert();

      // Solve Left (Front/Stepping) Leg
      _legToFoot.set(dxL, stepLiftL - (finalCombatBodyY + _legHipOffL.y), dzL).applyQuaternion(_legInvBodyQuat);
      const dL = Math.min(1.975 * segLen, Math.hypot(_legToFoot.x, _legToFoot.y, _legToFoot.z));
      const kL = 2 * Math.acos(THREE.MathUtils.clamp(dL / (2 * segLen), 0.18, 0.996));
      const cLegYL = THREE.MathUtils.lerp(0, THREE.MathUtils.clamp(0.10 - targetBodyRotY * 0.72, -0.32, 0.32), uS);
      const pyL = -segLen * (1 + Math.cos(kL));
      const pzL = -segLen * Math.sin(kL);
      const sinZ_L = THREE.MathUtils.clamp(
        (_legToFoot.x - pzL * Math.sin(cLegYL)) / Math.max(0.05, -pyL * Math.cos(cLegYL)),
        -0.88,
        0.88
      );
      const cLegZL = Math.asin(sinZ_L);
      const x1L = -pyL * sinZ_L;
      const y2L = pyL * Math.cos(cLegZL);
      const z2L = -x1L * Math.sin(cLegYL) + pzL * Math.cos(cLegYL);
      const rawThighL = Math.atan2(_legToFoot.z, _legToFoot.y) - Math.atan2(z2L, y2L);
      const cThighL = Math.atan2(Math.sin(rawThighL), Math.cos(rawThighL));
      const cFootL = -targetBodyRotX - cThighL - kL + stepLiftPhase * 0.14;

      // Solve Right (Rear/Pivot) Leg
      _legToFoot.set(dxR, stepLiftR - (finalCombatBodyY + _legHipOffR.y), dzR).applyQuaternion(_legInvBodyQuat);
      const dR = Math.min(1.975 * segLen, Math.hypot(_legToFoot.x, _legToFoot.y, _legToFoot.z));
      const kR = 2 * Math.acos(THREE.MathUtils.clamp(dR / (2 * segLen), 0.18, 0.996));
      const cLegYR = THREE.MathUtils.lerp(0, THREE.MathUtils.clamp(-0.34 - targetBodyRotY * 0.72, -0.44, 0.25), uS);
      const pyR = -segLen * (1 + Math.cos(kR));
      const pzR = -segLen * Math.sin(kR);
      const sinZ_R = THREE.MathUtils.clamp(
        (_legToFoot.x - pzR * Math.sin(cLegYR)) / Math.max(0.05, -pyR * Math.cos(cLegYR)),
        -0.88,
        0.88
      );
      const cLegZR = Math.asin(sinZ_R);
      const x1R = -pyR * sinZ_R;
      const y2R = pyR * Math.cos(cLegZR);
      const z2R = -x1R * Math.sin(cLegYR) + pzR * Math.cos(cLegYR);
      const rawThighR = Math.atan2(_legToFoot.z, _legToFoot.y) - Math.atan2(z2R, y2R);
      const cThighR = Math.atan2(Math.sin(rawThighR), Math.cos(rawThighR));
      const cFootR = -targetBodyRotX - cThighR - kR;

      targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, cThighL, totalStanceIkW);
      targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, kL, totalStanceIkW);
      targetLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, cFootL, totalStanceIkW);
      targetLeftLegY = THREE.MathUtils.lerp(targetLeftLegY, cLegYL, totalStanceIkW);
      targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, cLegZL, totalStanceIkW);

      targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, cThighR, totalStanceIkW);
      targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, kR, totalStanceIkW);
      targetRightFootX = THREE.MathUtils.lerp(targetRightFootX, cFootR, totalStanceIkW);
      targetRightLegY = THREE.MathUtils.lerp(targetRightLegY, cLegYR, totalStanceIkW);
      targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, cLegZR, totalStanceIkW);
    }

    // 2. Right & Left Arms: Petting, Pickaxe, Axe, Shovel (Dedicated Draw/Holster/2H Mechanics) & Unarmed Strikes
    let targetPickHandPosX = 0;
    let targetPickHandPosY = -0.315;
    let targetPickHandPosZ = 0.015;
    let targetPickHandRotX = 1.72;
    let targetPickHandRotY = 0.06;
    let targetPickHandRotZ = -0.04;
    let targetPickHandScale = 1.0;
    let targetPickHolsterPosX = 0;
    let targetPickHolsterPosY = 0;
    let targetPickHolsterRotZ = 0;
    let pickaxeHandVisible = false;
    let pickaxeHolsterVisible = !(isSelectedPickaxeFromHolster && anim.deferredPickaxeDrawId === 0 && !anyToolHolsteringNow);

    let targetAxeHandPosX = 0;
    let targetAxeHandPosY = -0.315;
    let targetAxeHandPosZ = 0.015;
    let targetAxeHandRotX = 1.68;
    let targetAxeHandRotY = 0.14;
    let targetAxeHandRotZ = 0.16;
    let targetAxeHandScale = 1.0;
    let targetAxeHolsterPosY = 0;
    let targetAxeHolsterPosZ = 0;
    let axeHandVisible = false;
    let axeHolsterVisible = !(isSelectedAxeFromHolster && anim.deferredAxeDrawId === 0 && !anyToolHolsteringNow);

    let targetShovelRightPosX = 0;
    let targetShovelRightPosY = -0.315;
    let targetShovelRightPosZ = 0.015;
    let targetShovelRightRotX = 1.96;
    let targetShovelRightRotY = 0.06;
    let targetShovelRightRotZ = 0.02;
    let targetShovelRightScale = 1.0;
    let targetShovelLeftPosX = 0;
    let targetShovelLeftPosY = -0.315;
    let targetShovelLeftPosZ = 0.015;
    let targetShovelLeftRotX = 1.88;
    let targetShovelLeftRotY = -0.04;
    let targetShovelLeftRotZ = 0.0;
    let targetShovelLeftScale = 1.0;
    let targetShovelHolsterPosY = 0;
    let targetShovelHolsterPosZ = 0;
    let shovelLeftVisible = false;
    let shovelRightVisible = false;
    let shovelHolsterVisible = !(isSelectedShovelFromHolster && anim.deferredShovelDrawId === 0 && !anyToolHolsteringNow);

    const busySwordScabbard = anim.isUnsheathingSword || (anim.isSheathingSword && anim.sheatheMode === 'scabbard' && sheatheProgress < 0.82);

    if (pettingProg > 0.001) {
      const env =
        Math.sin(Math.min(1, pettingProg * 3.2) * (Math.PI * 0.5)) *
        Math.sin(Math.min(1, (1 - pettingProg) * 3.5) * (Math.PI * 0.5));
      const strokeWave = Math.sin(pettingProg * Math.PI * 3.0);
      rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, -1.22 + strokeWave * 0.24, env);
      rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, 0.22 + Math.cos(pettingProg * Math.PI * 3.0) * 0.18, env);
      rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, -0.14, env);
    } else if (
      anim.isDrawingPickaxe &&
      waterPoseW < 0.35 &&
      locomotionW > 0.4 &&
      !busySwordScabbard
    ) {
      // Dedicated Pickaxe Draw: Reach right hand to shaft -> Unhook upward keeping head UP -> Pull & orient forward
      const u = pickaxeDrawProgress;
      if (anim.pickaxeDrawMode === 'quick') {
        pickaxeHandVisible = true;
        const eq = 1 - Math.pow(1 - u, 3);
        rightArmTargetX = THREE.MathUtils.lerp(0.18, -0.44, eq);
        rightArmTargetY = THREE.MathUtils.lerp(0.02, 0.16, eq);
        rightArmTargetZ = THREE.MathUtils.lerp(-0.22, -0.18, eq);
        rightForearmTargetX = THREE.MathUtils.lerp(-0.54, -0.56, eq);
        targetPickHandRotX = THREE.MathUtils.lerp(0.45, 1.72, eq);
        targetPickHandRotY = THREE.MathUtils.lerp(0.0, 0.06, eq);
        targetPickHandRotZ = THREE.MathUtils.lerp(-0.18, -0.04, eq);
      } else if (u < 0.56) {
        const reachW = u < 0.24 ? smooth01(u / 0.24) : 1.0;
        const unhookW = u < 0.24 ? 0.0 : smooth01((u - 0.24) / 0.32);

        if (u >= 0.24 && !anim.pickaxeDrawSoundPlayed) {
          anim.pickaxeDrawSoundPlayed = true;
          if (!props.isNpc) SoundEngine.playPickaxeUnhookSound(0.78);
        }

        pickaxeHolsterVisible = true;
        pickaxeHandVisible = false;
        targetPickHolsterPosX = THREE.MathUtils.lerp(0, -0.065, unhookW);
        targetPickHolsterPosY = THREE.MathUtils.lerp(0, 0.32, unhookW);
        targetPickHolsterRotZ = THREE.MathUtils.lerp(0, -0.14, unhookW);

        targetShoulderRY = THREE.MathUtils.lerp(shoulderAgeY, shoulderAgeY - 0.032, reachW);
        targetShoulderRX = THREE.MathUtils.lerp(-shoulderX, -shoulderX * 0.96, reachW);
        targetBodyRotY += -0.05 * reachW;
        targetChestRotY += -0.06 * reachW;

        _pkHolsterPos.set(-0.282, -0.26, 0.02);
        _pkHolsterQuat.setFromEuler(_pkEuler.set(0.06, 0, 0.06, 'XYZ'));
        _pkGripOffset.set(targetPickHolsterPosX, targetPickHolsterPosY, 0).applyQuaternion(_pkHolsterQuat);
        _pkHolsterPos.add(_pkGripOffset);
        _pkTiltQuat.setFromEuler(_pkEuler.set(0, 0, targetPickHolsterRotZ, 'XYZ'));
        _pkHolsterQuat.multiply(_pkTiltQuat);

        _ikHiltTarget.set(0, -0.095, 0).applyQuaternion(_pkHolsterQuat).add(_pkHolsterPos);
        _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);
        const ikForearmR = solveTwoBoneArmIK(
          _ikShoulderR,
          _ikHiltTarget,
          _ikPoleR,
          0.345,
          0.315,
          _ikEulerOut
        );
        rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, unwrapAngleNear(_ikEulerOut.x, rightArmTargetX), reachW);
        rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, unwrapAngleNear(_ikEulerOut.y, rightArmTargetY), reachW);
        rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, unwrapAngleNear(_ikEulerOut.z, rightArmTargetZ), reachW);
        rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, ikForearmR, reachW);

        _pkArmQuatR.setFromEuler(_pkEuler.set(rightArmTargetX, rightArmTargetY, rightArmTargetZ, 'XYZ'));
        _pkForearmQuatR.copy(_pkArmQuatR).multiply(_pkTiltQuat.setFromAxisAngle(_pkAxisX, rightForearmTargetX));
        _pkLocalToolQuat.copy(_pkForearmQuatR).invert().multiply(_pkHolsterQuat);
        _pkEuler.setFromQuaternion(_pkLocalToolQuat, 'XYZ');
        _pkGripOffset.set(0, -0.319, 0).applyQuaternion(_pkLocalToolQuat);

        anim.pickDrawExitArmRX = rightArmTargetX;
        anim.pickDrawExitArmRY = rightArmTargetY;
        anim.pickDrawExitArmRZ = rightArmTargetZ;
        anim.pickDrawExitForearmRX = rightForearmTargetX;
        anim.pickDrawExitToolPosX = _pkGripOffset.x;
        anim.pickDrawExitToolPosY = -0.315 + _pkGripOffset.y;
        anim.pickDrawExitToolPosZ = 0.015 + _pkGripOffset.z;
        anim.pickDrawExitToolRotX = _pkEuler.x;
        anim.pickDrawExitToolRotY = _pkEuler.y;
        anim.pickDrawExitToolRotZ = _pkEuler.z;
        anim.pickDrawExitCaptured = true;
      } else if (u < 0.84) {
        const p3 = smooth01((u - 0.56) / 0.28);
        pickaxeHolsterVisible = false;
        pickaxeHandVisible = true;

        const stAX = unwrapAngleNear(anim.pickDrawExitCaptured ? anim.pickDrawExitArmRX : -0.10, -0.44);
        const stAY = unwrapAngleNear(anim.pickDrawExitCaptured ? anim.pickDrawExitArmRY : -0.04, 0.16);
        const stAZ = unwrapAngleNear(anim.pickDrawExitCaptured ? anim.pickDrawExitArmRZ : -0.20, -0.18);
        const stAF = anim.pickDrawExitCaptured ? anim.pickDrawExitForearmRX : -0.58;

        const stPX = anim.pickDrawExitCaptured ? anim.pickDrawExitToolPosX : 0;
        const stPY = anim.pickDrawExitCaptured ? anim.pickDrawExitToolPosY : -0.58;
        const stPZ = anim.pickDrawExitCaptured ? anim.pickDrawExitToolPosZ : 0.02;
        const stRX = unwrapAngleNear(anim.pickDrawExitCaptured ? anim.pickDrawExitToolRotX : 0.25, 1.72);
        const stRY = unwrapAngleNear(anim.pickDrawExitCaptured ? anim.pickDrawExitToolRotY : 0.0, 0.06);
        const stRZ = unwrapAngleNear(anim.pickDrawExitCaptured ? anim.pickDrawExitToolRotZ : -0.12, -0.04);

        targetShoulderRY = THREE.MathUtils.lerp(shoulderAgeY - 0.032, shoulderAgeY, p3);
        rightArmTargetX = THREE.MathUtils.lerp(stAX, -0.50, p3);
        rightArmTargetY = THREE.MathUtils.lerp(stAY, 0.14, p3);
        rightArmTargetZ = THREE.MathUtils.lerp(stAZ, -0.24, p3);
        rightForearmTargetX = THREE.MathUtils.lerp(stAF, -0.62, p3);

        targetPickHandPosX = THREE.MathUtils.lerp(stPX, 0, p3);
        targetPickHandPosY = THREE.MathUtils.lerp(stPY, -0.315, p3);
        targetPickHandPosZ = THREE.MathUtils.lerp(stPZ, 0.015, p3);
        targetPickHandRotX = THREE.MathUtils.lerp(stRX, 1.72, p3);
        targetPickHandRotY = THREE.MathUtils.lerp(stRY, 0.06, p3);
        targetPickHandRotZ = THREE.MathUtils.lerp(stRZ, -0.04, p3);
        targetPickHandScale = THREE.MathUtils.lerp(0.90 / 1.18, 1.0, p3);

        targetBodyRotY += THREE.MathUtils.lerp(-0.05, 0.0, p3);
        targetChestRotY += THREE.MathUtils.lerp(-0.06, 0.0, p3);
      } else {
        const p4 = 1 - Math.pow(1 - (u - 0.84) / 0.16, 2.5);
        pickaxeHolsterVisible = false;
        pickaxeHandVisible = true;
        rightArmTargetX = THREE.MathUtils.lerp(-0.50, -0.44, p4);
        rightArmTargetY = THREE.MathUtils.lerp(0.14, 0.16, p4);
        rightArmTargetZ = THREE.MathUtils.lerp(-0.24, -0.18, p4);
        rightForearmTargetX = THREE.MathUtils.lerp(-0.62, -0.56, p4);
      }
    } else if (anim.isHolsteringPickaxe && waterPoseW < 0.35 && locomotionW > 0.4) {
      const p = pickaxeHolsterProgress;
      if (anim.pickaxeHolsterMode === 'quick') {
        pickaxeHandVisible = p < 0.72;
        pickaxeHolsterVisible = false;
        const sq = smooth01(p);
        rightArmTargetX = THREE.MathUtils.lerp(-0.44, rightArmTargetX, sq);
        rightArmTargetY = THREE.MathUtils.lerp(0.16, rightArmTargetY, sq);
        rightArmTargetZ = THREE.MathUtils.lerp(-0.18, rightArmTargetZ, sq);
        rightForearmTargetX = THREE.MathUtils.lerp(-0.56, rightForearmTargetX, sq);
        targetPickHandRotX = THREE.MathUtils.lerp(1.72, 0.65, sq);
      } else if (p < 0.28) {
        const s1 = smooth01(p / 0.28);
        pickaxeHandVisible = true;
        pickaxeHolsterVisible = false;

        targetShoulderRY = THREE.MathUtils.lerp(shoulderAgeY, shoulderAgeY - 0.032, s1);
        targetShoulderRX = THREE.MathUtils.lerp(-shoulderX, -shoulderX * 0.96, s1);
        targetBodyRotY += -0.05 * s1;
        targetChestRotY += -0.06 * s1;

        _pkHolsterPos.set(-0.282, -0.26, 0.02);
        _pkHolsterQuat.setFromEuler(_pkEuler.set(0.06, 0, 0.06, 'XYZ'));
        _pkGripOffset.set(-0.065, 0.32, 0).applyQuaternion(_pkHolsterQuat);
        _pkHolsterPos.add(_pkGripOffset);
        _pkTiltQuat.setFromEuler(_pkEuler.set(0, 0, -0.14, 'XYZ'));
        _pkHolsterQuat.multiply(_pkTiltQuat);

        _ikHiltTarget.set(0, -0.085, 0).applyQuaternion(_pkHolsterQuat).add(_pkHolsterPos);
        _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);
        const ikForearmR = solveTwoBoneArmIK(
          _ikShoulderR,
          _ikHiltTarget,
          _ikPoleR,
          0.345,
          0.315,
          _ikEulerOut
        );
        const endArmRX = unwrapAngleNear(_ikEulerOut.x, -0.44);
        const endArmRY = unwrapAngleNear(_ikEulerOut.y, 0.16);
        const endArmRZ = unwrapAngleNear(_ikEulerOut.z, -0.18);

        rightArmTargetX = THREE.MathUtils.lerp(-0.44, endArmRX, s1);
        rightArmTargetY = THREE.MathUtils.lerp(0.16, endArmRY, s1);
        rightArmTargetZ = THREE.MathUtils.lerp(-0.18, endArmRZ, s1);
        rightForearmTargetX = THREE.MathUtils.lerp(-0.56, ikForearmR, s1);

        _pkArmQuatR.setFromEuler(_pkEuler.set(endArmRX, endArmRY, endArmRZ, 'XYZ'));
        _pkForearmQuatR.copy(_pkArmQuatR).multiply(_pkTiltQuat.setFromAxisAngle(_pkAxisX, ikForearmR));
        _pkLocalToolQuat.copy(_pkForearmQuatR).invert().multiply(_pkHolsterQuat);
        _pkEuler.setFromQuaternion(_pkLocalToolQuat, 'XYZ');
        _pkGripOffset.set(0, -0.328, 0).applyQuaternion(_pkLocalToolQuat);

        targetPickHandPosX = THREE.MathUtils.lerp(0, _pkGripOffset.x, s1);
        targetPickHandPosY = THREE.MathUtils.lerp(-0.315, -0.315 + _pkGripOffset.y, s1);
        targetPickHandPosZ = THREE.MathUtils.lerp(0.015, 0.015 + _pkGripOffset.z, s1);
        targetPickHandRotX = THREE.MathUtils.lerp(1.72, unwrapAngleNear(_pkEuler.x, 1.72), s1);
        targetPickHandRotY = THREE.MathUtils.lerp(0.06, unwrapAngleNear(_pkEuler.y, 0.06), s1);
        targetPickHandRotZ = THREE.MathUtils.lerp(-0.04, unwrapAngleNear(_pkEuler.z, -0.04), s1);
        targetPickHandScale = THREE.MathUtils.lerp(1.0, 0.90 / 1.18, s1);
      } else if (p < 0.78) {
        const s2 = smooth01((p - 0.28) / 0.50);
        pickaxeHandVisible = false;
        pickaxeHolsterVisible = true;

        if (p >= 0.52 && !anim.pickaxeHolsterSoundPlayed) {
          anim.pickaxeHolsterSoundPlayed = true;
          if (!props.isNpc) SoundEngine.playPickaxeHolsterSound(0.78);
        }

        targetPickHolsterPosX = THREE.MathUtils.lerp(-0.065, 0, s2);
        targetPickHolsterPosY = THREE.MathUtils.lerp(0.32, 0, s2);
        targetPickHolsterRotZ = THREE.MathUtils.lerp(-0.14, 0, s2);

        targetShoulderRY = shoulderAgeY - 0.032;
        targetShoulderRX = -shoulderX * 0.96;
        targetBodyRotY += -0.05;
        targetChestRotY += -0.06;

        _pkHolsterPos.set(-0.282, -0.26, 0.02);
        _pkHolsterQuat.setFromEuler(_pkEuler.set(0.06, 0, 0.06, 'XYZ'));
        _pkGripOffset.set(targetPickHolsterPosX, targetPickHolsterPosY, 0).applyQuaternion(_pkHolsterQuat);
        _pkHolsterPos.add(_pkGripOffset);
        _pkTiltQuat.setFromEuler(_pkEuler.set(0, 0, targetPickHolsterRotZ, 'XYZ'));
        _pkHolsterQuat.multiply(_pkTiltQuat);

        _ikHiltTarget.set(0, -0.085, 0).applyQuaternion(_pkHolsterQuat).add(_pkHolsterPos);
        _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);
        const ikForearmR = solveTwoBoneArmIK(
          _ikShoulderR,
          _ikHiltTarget,
          _ikPoleR,
          0.345,
          0.315,
          _ikEulerOut
        );
        rightArmTargetX = unwrapAngleNear(_ikEulerOut.x, anim.smArmRX);
        rightArmTargetY = unwrapAngleNear(_ikEulerOut.y, anim.smArmRY);
        rightArmTargetZ = unwrapAngleNear(_ikEulerOut.z, anim.smArmRZ);
        rightForearmTargetX = ikForearmR;

        anim.pickHolsterExitArmRX = rightArmTargetX;
        anim.pickHolsterExitArmRY = rightArmTargetY;
        anim.pickHolsterExitArmRZ = rightArmTargetZ;
        anim.pickHolsterExitForearmRX = rightForearmTargetX;
        anim.pickHolsterExitCaptured = true;
      } else {
        const s3 = smooth01((p - 0.78) / 0.22);
        pickaxeHandVisible = false;
        pickaxeHolsterVisible = true;

        targetShoulderRY = THREE.MathUtils.lerp(shoulderAgeY - 0.032, shoulderAgeY, s3);
        targetShoulderRX = THREE.MathUtils.lerp(-shoulderX * 0.96, -shoulderX, s3);

        const exRX = anim.pickHolsterExitCaptured ? anim.pickHolsterExitArmRX : -0.18;
        const exRY = anim.pickHolsterExitCaptured ? anim.pickHolsterExitArmRY : 0.04;
        const exRZ = anim.pickHolsterExitCaptured ? anim.pickHolsterExitArmRZ : -0.18;
        const exRF = anim.pickHolsterExitCaptured ? anim.pickHolsterExitForearmRX : -0.45;

        rightArmTargetX = THREE.MathUtils.lerp(exRX, rightArmTargetX, s3);
        rightArmTargetY = THREE.MathUtils.lerp(exRY, rightArmTargetY, s3);
        rightArmTargetZ = THREE.MathUtils.lerp(exRZ, rightArmTargetZ, s3);
        rightForearmTargetX = THREE.MathUtils.lerp(exRF, rightForearmTargetX, s3);

        targetBodyRotY += -0.05 * (1 - s3);
        targetChestRotY += -0.06 * (1 - s3);
      }
    } else if (
      anim.isDrawingAxe &&
      waterPoseW < 0.35 &&
      locomotionW > 0.4 &&
      !busySwordScabbard
    ) {
      // Dedicated Axe Back-Draw: Reach to handle -> Hold firmly 0.25s (1/4s) -> Unlatch -> Pull out -> Over-shoulder ready
      const u = axeDrawProgress;
      if (anim.axeDrawMode === 'quick') {
        axeHandVisible = true;
        const eq = 1 - Math.pow(1 - u, 3);
        rightArmTargetX = THREE.MathUtils.lerp(0.16, -0.46, eq);
        rightArmTargetY = THREE.MathUtils.lerp(0.02, 0.20, eq);
        rightArmTargetZ = THREE.MathUtils.lerp(-0.22, -0.22, eq);
        rightForearmTargetX = THREE.MathUtils.lerp(-0.54, -0.52, eq);
        targetAxeHandRotX = THREE.MathUtils.lerp(0.55, 1.68, eq);
        targetAxeHandRotY = THREE.MathUtils.lerp(0.0, 0.14, eq);
        targetAxeHandRotZ = THREE.MathUtils.lerp(-0.14, 0.16, eq);
      } else if (u < 0.70) {
        // 0.00..0.22: Reach right hand behind right shoulder onto leather handle wrap
        // 0.22..0.44 (0.26s >= 1/4s): Hold handle firmly, slight tension + unlatch at 0.41
        // 0.44..0.70: Pull axe straight up-out of back support by handle
        const reachW = u < 0.22 ? smooth01(u / 0.22) : 1.0;
        const latchT = u >= 0.38 && u < 0.44 ? smooth01((u - 0.38) / 0.06) : (u >= 0.44 ? 1.0 : 0.0);
        const pullW = u < 0.44 ? 0.0 : smooth01((u - 0.44) / 0.26);

        if (u >= 0.41 && !anim.axeDrawSoundPlayed) {
          anim.axeDrawSoundPlayed = true;
          if (!props.isNpc) SoundEngine.playAxeUnhookSound(0.78);
        }

        axeHolsterVisible = true;
        axeHandVisible = false;
        targetAxeHolsterPosY = latchT * 0.025 + pullW * 0.415;
        targetAxeHolsterPosZ = -latchT * 0.028 - pullW * 0.017;

        targetChestRotY += -0.09 * reachW;
        targetBodyRotY += -0.05 * reachW;
        targetShoulderRX = THREE.MathUtils.lerp(-shoulderX, -shoulderX * 0.94, reachW);

        _axChestQuat.setFromEuler(_axEuler.set(targetChestRotX, targetChestRotY, 0, 'XYZ'));
        _axHolsterPos.set(-0.06 * chestScaleXNow, 0.09 * chestScaleYNow, -0.176 * chestScaleZNow);
        _axHolsterQuat.setFromEuler(_axEuler.set(-0.08, 0.04, 0.58, 'XYZ'));
        _axGripOffset
          .set(0, targetAxeHolsterPosY * chestScaleYNow, targetAxeHolsterPosZ * chestScaleZNow)
          .applyQuaternion(_axHolsterQuat);
        _axHolsterPos.add(_axGripOffset).applyQuaternion(_axChestQuat);
        _axHolsterPos.y += chestAgePosY;
        _axHolsterPos.z += chestAgePosZ;
        _axHolsterQuat.premultiply(_axChestQuat);

        // Right fist grips the top leather handle (0, +0.18, 0) cleanly
        _ikHiltTarget.set(0, 0.18 * chestScaleYNow, 0).applyQuaternion(_axHolsterQuat).add(_axHolsterPos);
        _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);
        const ikForearmR = solveTwoBoneArmIK(
          _ikShoulderR,
          _ikHiltTarget,
          _axPoleR,
          0.345,
          0.315,
          _ikEulerOut
        );
        rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, unwrapAngleNear(_ikEulerOut.x, rightArmTargetX), reachW);
        rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, unwrapAngleNear(_ikEulerOut.y, rightArmTargetY), reachW);
        rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, unwrapAngleNear(_ikEulerOut.z, rightArmTargetZ), reachW);
        rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, ikForearmR, reachW);

        // Zero-pop handoff quaternion & local grip offset at u=0.70
        _axFlipQuat.setFromAxisAngle(_axAxisZ, Math.PI).multiply(_pkTiltQuat.setFromAxisAngle(_axAxisY, Math.PI * 0.5));
        _axToolQuat.copy(_axHolsterQuat).multiply(_axFlipQuat);
        _axArmQuat.setFromEuler(_axEuler.set(rightArmTargetX, rightArmTargetY, rightArmTargetZ, 'XYZ'));
        _axForearmQuat.copy(_axArmQuat).multiply(_pkTiltQuat.setFromAxisAngle(_pkAxisX, rightForearmTargetX));
        _axLocalToolQuat.copy(_axForearmQuat).invert().multiply(_axToolQuat);
        _axEuler.setFromQuaternion(_axLocalToolQuat, 'XYZ');
        _axGripOffset.set(0, -0.036, 0).applyQuaternion(_axLocalToolQuat);

        anim.axDrawExitArmRX = rightArmTargetX;
        anim.axDrawExitArmRY = rightArmTargetY;
        anim.axDrawExitArmRZ = rightArmTargetZ;
        anim.axDrawExitForearmRX = rightForearmTargetX;
        anim.axDrawExitToolPosX = _axGripOffset.x;
        anim.axDrawExitToolPosY = -0.315 + _axGripOffset.y;
        anim.axDrawExitToolPosZ = 0.015 + _axGripOffset.z;
        anim.axDrawExitToolRotX = _axEuler.x;
        anim.axDrawExitToolRotY = _axEuler.y;
        anim.axDrawExitToolRotZ = _axEuler.z;
        anim.axDrawExitCaptured = true;
      } else {
        // 0.70..1.00: Carry cleared axe over right shoulder forward into ready stance
        const p4 = 1 - Math.pow(1 - (u - 0.70) / 0.30, 2.2);
        axeHolsterVisible = false;
        axeHandVisible = true;

        const stAX = unwrapAngleNear(anim.axDrawExitCaptured ? anim.axDrawExitArmRX : -2.10, -0.46);
        const stAY = unwrapAngleNear(anim.axDrawExitCaptured ? anim.axDrawExitArmRY : 0.25, 0.20);
        const stAZ = unwrapAngleNear(anim.axDrawExitCaptured ? anim.axDrawExitArmRZ : -0.42, -0.22);
        const stAF = anim.axDrawExitCaptured ? anim.axDrawExitForearmRX : -1.15;

        const stPX = anim.axDrawExitCaptured ? anim.axDrawExitToolPosX : 0;
        const stPY = anim.axDrawExitCaptured ? anim.axDrawExitToolPosY : -0.315;
        const stPZ = anim.axDrawExitCaptured ? anim.axDrawExitToolPosZ : 0.015;
        const stRX = unwrapAngleNear(anim.axDrawExitCaptured ? anim.axDrawExitToolRotX : 1.40, 1.68);
        const stRY = unwrapAngleNear(anim.axDrawExitCaptured ? anim.axDrawExitToolRotY : 0.0, 0.14);
        const stRZ = unwrapAngleNear(anim.axDrawExitCaptured ? anim.axDrawExitToolRotZ : 0.0, 0.16);

        targetShoulderRX = THREE.MathUtils.lerp(-shoulderX * 0.94, -shoulderX, p4);
        targetChestRotY += THREE.MathUtils.lerp(-0.09, 0.0, p4);
        targetBodyRotY += THREE.MathUtils.lerp(-0.05, 0.0, p4);

        rightArmTargetX = THREE.MathUtils.lerp(stAX, -0.46, p4);
        rightArmTargetY = THREE.MathUtils.lerp(stAY, 0.20, p4);
        rightArmTargetZ = THREE.MathUtils.lerp(stAZ, -0.22, p4);
        rightForearmTargetX = THREE.MathUtils.lerp(stAF, -0.52, p4);

        targetAxeHandPosX = THREE.MathUtils.lerp(stPX, 0, p4);
        targetAxeHandPosY = THREE.MathUtils.lerp(stPY, -0.315, p4);
        targetAxeHandPosZ = THREE.MathUtils.lerp(stPZ, 0.015, p4);
        targetAxeHandRotX = THREE.MathUtils.lerp(stRX, 1.68, p4);
        targetAxeHandRotY = THREE.MathUtils.lerp(stRY, 0.14, p4);
        targetAxeHandRotZ = THREE.MathUtils.lerp(stRZ, 0.16, p4);
        targetAxeHandScale = THREE.MathUtils.lerp(0.90 / 1.18, 1.0, p4);
      }
    } else if (anim.isHolsteringAxe && waterPoseW < 0.35 && locomotionW > 0.4) {
      // Dedicated Axe Back Return: Carry up behind right shoulder -> Slot firmly into back mount ("executando uma encaixada")
      const p = axeHolsterProgress;
      if (anim.axeHolsterMode === 'quick') {
        axeHandVisible = p < 0.72;
        axeHolsterVisible = false;
        const sq = smooth01(p);
        rightArmTargetX = THREE.MathUtils.lerp(-0.46, rightArmTargetX, sq);
        rightArmTargetY = THREE.MathUtils.lerp(0.20, rightArmTargetY, sq);
        rightArmTargetZ = THREE.MathUtils.lerp(-0.22, rightArmTargetZ, sq);
        rightForearmTargetX = THREE.MathUtils.lerp(-0.52, rightForearmTargetX, sq);
        targetAxeHandRotX = THREE.MathUtils.lerp(1.68, 0.65, sq);
      } else if (p < 0.38) {
        const s1 = smooth01(p / 0.38);
        axeHandVisible = true;
        axeHolsterVisible = false;

        targetChestRotY += -0.09 * s1;
        targetBodyRotY += -0.05 * s1;
        targetShoulderRX = THREE.MathUtils.lerp(-shoulderX, -shoulderX * 0.94, s1);

        _axChestQuat.setFromEuler(_axEuler.set(targetChestRotX, targetChestRotY, 0, 'XYZ'));
        _axHolsterPos.set(-0.06 * chestScaleXNow, 0.09 * chestScaleYNow, -0.176 * chestScaleZNow);
        _axHolsterQuat.setFromEuler(_axEuler.set(-0.08, 0.04, 0.58, 'XYZ'));
        _axGripOffset.set(0, 0.44 * chestScaleYNow, -0.045 * chestScaleZNow).applyQuaternion(_axHolsterQuat);
        _axHolsterPos.add(_axGripOffset).applyQuaternion(_axChestQuat);
        _axHolsterPos.y += chestAgePosY;
        _axHolsterPos.z += chestAgePosZ;
        _axHolsterQuat.premultiply(_axChestQuat);

        _ikHiltTarget.set(0, 0.18 * chestScaleYNow, 0).applyQuaternion(_axHolsterQuat).add(_axHolsterPos);
        _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);
        const ikForearmR = solveTwoBoneArmIK(
          _ikShoulderR,
          _ikHiltTarget,
          _axPoleR,
          0.345,
          0.315,
          _ikEulerOut
        );
        const endArmRX = unwrapAngleNear(_ikEulerOut.x, -0.46);
        const endArmRY = unwrapAngleNear(_ikEulerOut.y, 0.20);
        const endArmRZ = unwrapAngleNear(_ikEulerOut.z, -0.22);

        rightArmTargetX = THREE.MathUtils.lerp(-0.46, endArmRX, s1);
        rightArmTargetY = THREE.MathUtils.lerp(0.20, endArmRY, s1);
        rightArmTargetZ = THREE.MathUtils.lerp(-0.22, endArmRZ, s1);
        rightForearmTargetX = THREE.MathUtils.lerp(-0.52, ikForearmR, s1);

        _axFlipQuat.setFromAxisAngle(_axAxisZ, Math.PI).multiply(_pkTiltQuat.setFromAxisAngle(_axAxisY, Math.PI * 0.5));
        _axToolQuat.copy(_axHolsterQuat).multiply(_axFlipQuat);
        _axArmQuat.setFromEuler(_axEuler.set(endArmRX, endArmRY, endArmRZ, 'XYZ'));
        _axForearmQuat.copy(_axArmQuat).multiply(_pkTiltQuat.setFromAxisAngle(_pkAxisX, ikForearmR));
        _axLocalToolQuat.copy(_axForearmQuat).invert().multiply(_axToolQuat);
        _axEuler.setFromQuaternion(_axLocalToolQuat, 'XYZ');
        _axGripOffset.set(0, -0.036, 0).applyQuaternion(_axLocalToolQuat);

        targetAxeHandPosX = THREE.MathUtils.lerp(0, _axGripOffset.x, s1);
        targetAxeHandPosY = THREE.MathUtils.lerp(-0.315, -0.315 + _axGripOffset.y, s1);
        targetAxeHandPosZ = THREE.MathUtils.lerp(0.015, 0.015 + _axGripOffset.z, s1);
        targetAxeHandRotX = THREE.MathUtils.lerp(1.68, unwrapAngleNear(_axEuler.x, 1.68), s1);
        targetAxeHandRotY = THREE.MathUtils.lerp(0.14, unwrapAngleNear(_axEuler.y, 0.14), s1);
        targetAxeHandRotZ = THREE.MathUtils.lerp(0.16, unwrapAngleNear(_axEuler.z, 0.16), s1);
        targetAxeHandScale = THREE.MathUtils.lerp(1.0, 0.90 / 1.18, s1);
      } else if (p < 0.78) {
        const s2 = smooth01((p - 0.38) / 0.40);
        axeHandVisible = false;
        axeHolsterVisible = true;

        if (p >= 0.62 && !anim.axeHolsterSoundPlayed) {
          anim.axeHolsterSoundPlayed = true;
          if (!props.isNpc) SoundEngine.playAxeHolsterSound(0.78);
        }

        const seatEase = s2 < 0.75 ? smooth01(s2 / 0.75) : 1.0;
        const clickT = s2 >= 0.75 ? smooth01((s2 - 0.75) / 0.25) : 0.0;
        targetAxeHolsterPosY = THREE.MathUtils.lerp(0.44, 0.018, seatEase) * (1 - clickT);
        targetAxeHolsterPosZ = THREE.MathUtils.lerp(-0.045, -0.022, seatEase) * (1 - clickT);

        targetChestRotY += -0.09;
        targetBodyRotY += -0.05;
        targetShoulderRX = -shoulderX * 0.94;

        _axChestQuat.setFromEuler(_axEuler.set(targetChestRotX, targetChestRotY, 0, 'XYZ'));
        _axHolsterPos.set(-0.06 * chestScaleXNow, 0.09 * chestScaleYNow, -0.176 * chestScaleZNow);
        _axHolsterQuat.setFromEuler(_axEuler.set(-0.08, 0.04, 0.58, 'XYZ'));
        _axGripOffset
          .set(0, targetAxeHolsterPosY * chestScaleYNow, targetAxeHolsterPosZ * chestScaleZNow)
          .applyQuaternion(_axHolsterQuat);
        _axHolsterPos.add(_axGripOffset).applyQuaternion(_axChestQuat);
        _axHolsterPos.y += chestAgePosY;
        _axHolsterPos.z += chestAgePosZ;
        _axHolsterQuat.premultiply(_axChestQuat);

        _ikHiltTarget.set(0, 0.18 * chestScaleYNow, 0).applyQuaternion(_axHolsterQuat).add(_axHolsterPos);
        _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);
        const ikForearmR = solveTwoBoneArmIK(
          _ikShoulderR,
          _ikHiltTarget,
          _axPoleR,
          0.345,
          0.315,
          _ikEulerOut
        );
        rightArmTargetX = unwrapAngleNear(_ikEulerOut.x, anim.smArmRX);
        rightArmTargetY = unwrapAngleNear(_ikEulerOut.y, anim.smArmRY);
        rightArmTargetZ = unwrapAngleNear(_ikEulerOut.z, anim.smArmRZ);
        rightForearmTargetX = ikForearmR;

        anim.axHolsterExitArmRX = rightArmTargetX;
        anim.axHolsterExitArmRY = rightArmTargetY;
        anim.axHolsterExitArmRZ = rightArmTargetZ;
        anim.axHolsterExitForearmRX = rightForearmTargetX;
        anim.axHolsterExitCaptured = true;
      } else {
        const s3 = smooth01((p - 0.78) / 0.22);
        axeHandVisible = false;
        axeHolsterVisible = true;

        targetShoulderRX = THREE.MathUtils.lerp(-shoulderX * 0.94, -shoulderX, s3);
        targetChestRotY += -0.09 * (1 - s3);
        targetBodyRotY += -0.05 * (1 - s3);

        const exRX = anim.axHolsterExitCaptured ? anim.axHolsterExitArmRX : -2.05;
        const exRY = anim.axHolsterExitCaptured ? anim.axHolsterExitArmRY : 0.22;
        const exRZ = anim.axHolsterExitCaptured ? anim.axHolsterExitArmRZ : -0.42;
        const exRF = anim.axHolsterExitCaptured ? anim.axHolsterExitForearmRX : -1.10;

        rightArmTargetX = THREE.MathUtils.lerp(exRX, rightArmTargetX, s3);
        rightArmTargetY = THREE.MathUtils.lerp(exRY, rightArmTargetY, s3);
        rightArmTargetZ = THREE.MathUtils.lerp(exRZ, rightArmTargetZ, s3);
        rightForearmTargetX = THREE.MathUtils.lerp(exRF, rightForearmTargetX, s3);
      }
    } else if (
      anim.isDrawingShovel &&
      waterPoseW < 0.35 &&
      locomotionW > 0.4 &&
      !busySwordScabbard
    ) {
      // Dedicated Shovel Left-Arm Back-Draw -> Pass Left-to-Right keeping blade ALWAYS oriented forward
      const u = shovelDrawProgress;
      if (anim.shovelDrawMode === 'quick') {
        shovelRightVisible = true;
        shovelLeftVisible = false;
        const eq = 1 - Math.pow(1 - u, 3);
        rightArmTargetX = THREE.MathUtils.lerp(0.16, -0.44, eq);
        rightArmTargetY = THREE.MathUtils.lerp(0.02, 0.14, eq);
        rightArmTargetZ = THREE.MathUtils.lerp(-0.18, -0.16, eq);
        rightForearmTargetX = THREE.MathUtils.lerp(-0.50, -0.52, eq);
        targetShovelRightRotX = THREE.MathUtils.lerp(0.75, 1.96, eq);
        targetShovelRightRotY = THREE.MathUtils.lerp(0.0, 0.06, eq);
        targetShovelRightRotZ = THREE.MathUtils.lerp(-0.12, 0.02, eq);
      } else if (u < 0.56) {
        // 0.00..0.18: Left arm reaches behind left shoulder to handle
        // 0.18..0.35 (0.25s): Hold firmly + unlatch
        // 0.35..0.56: Pull shovel up-out by handle
        const reachW = u < 0.18 ? smooth01(u / 0.18) : 1.0;
        const latchT = u >= 0.30 && u < 0.35 ? smooth01((u - 0.30) / 0.05) : (u >= 0.35 ? 1.0 : 0.0);
        const pullW = u < 0.35 ? 0.0 : smooth01((u - 0.35) / 0.21);

        if (u >= 0.32 && !anim.shovelDrawSoundPlayed) {
          anim.shovelDrawSoundPlayed = true;
          if (!props.isNpc) SoundEngine.playShovelUnhookSound(0.75);
        }

        shovelHolsterVisible = true;
        shovelLeftVisible = false;
        shovelRightVisible = false;
        targetShovelHolsterPosY = latchT * 0.025 + pullW * 0.435;
        targetShovelHolsterPosZ = -latchT * 0.028 - pullW * 0.017;

        targetChestRotY += 0.09 * reachW;
        targetBodyRotY += 0.05 * reachW;
        targetShoulderLX = THREE.MathUtils.lerp(shoulderX, shoulderX * 0.94, reachW);

        _axChestQuat.setFromEuler(_axEuler.set(targetChestRotX, targetChestRotY, 0, 'XYZ'));
        _axHolsterPos.set(0.06 * chestScaleXNow, 0.09 * chestScaleYNow, -0.210 * chestScaleZNow);
        _axHolsterQuat.setFromEuler(_axEuler.set(-0.08, -0.04, -0.58, 'XYZ'));
        _axGripOffset
          .set(0, targetShovelHolsterPosY * chestScaleYNow, targetShovelHolsterPosZ * chestScaleZNow)
          .applyQuaternion(_axHolsterQuat);
        _axHolsterPos.add(_axGripOffset).applyQuaternion(_axChestQuat);
        _axHolsterPos.y += chestAgePosY;
        _axHolsterPos.z += chestAgePosZ;
        _axHolsterQuat.premultiply(_axChestQuat);

        _ikHiltTarget.set(0, 0.18 * chestScaleYNow, 0).applyQuaternion(_axHolsterQuat).add(_axHolsterPos);
        _ikShoulderL.set(targetShoulderLX, targetShoulderLY, targetShoulderLZ);
        const ikForearmL = solveTwoBoneArmIK(
          _ikShoulderL,
          _ikHiltTarget,
          _shPoleL,
          0.345,
          0.315,
          _ikEulerOut
        );
        leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, unwrapAngleNear(_ikEulerOut.x, leftArmTargetX), reachW);
        leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, unwrapAngleNear(_ikEulerOut.y, leftArmTargetY), reachW);
        leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, unwrapAngleNear(_ikEulerOut.z, leftArmTargetZ), reachW);
        leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, ikForearmL, reachW);

        // Zero-pop handoff into shovelInLeftHandRef (scoop -Z preserved via RotZ(PI))
        _axFlipQuat.setFromAxisAngle(_axAxisZ, Math.PI);
        _axToolQuat.copy(_axHolsterQuat).multiply(_axFlipQuat);
        _axArmQuat.setFromEuler(_axEuler.set(leftArmTargetX, leftArmTargetY, leftArmTargetZ, 'XYZ'));
        _axForearmQuat.copy(_axArmQuat).multiply(_pkTiltQuat.setFromAxisAngle(_pkAxisX, leftForearmTargetX));
        _axLocalToolQuat.copy(_axForearmQuat).invert().multiply(_axToolQuat);
        _axEuler.setFromQuaternion(_axLocalToolQuat, 'XYZ');
        _axGripOffset.set(0, -0.036, 0).applyQuaternion(_axLocalToolQuat);

        anim.shLeftExitArmLX = leftArmTargetX;
        anim.shLeftExitArmLY = leftArmTargetY;
        anim.shLeftExitArmLZ = leftArmTargetZ;
        anim.shLeftExitForearmLX = leftForearmTargetX;
        anim.shLeftExitToolPosX = _axGripOffset.x;
        anim.shLeftExitToolPosY = -0.315 + _axGripOffset.y;
        anim.shLeftExitToolPosZ = 0.015 + _axGripOffset.z;
        anim.shLeftExitToolRotX = _axEuler.x;
        anim.shLeftExitToolRotY = _axEuler.y;
        anim.shLeftExitToolRotZ = _axEuler.z;
        anim.shLeftExitCaptured = true;
      } else if (u < 0.78) {
        // 0.56..0.78: Left arm brings shovel forward keeping blade oriented FORWARD; Right arm reaches shaft & passes Left -> Right
        const p4 = smooth01((u - 0.56) / 0.22);
        shovelHolsterVisible = false;
        shovelLeftVisible = true;
        shovelRightVisible = false;

        const stLX = unwrapAngleNear(anim.shLeftExitCaptured ? anim.shLeftExitArmLX : -2.10, -0.58);
        const stLY = unwrapAngleNear(anim.shLeftExitCaptured ? anim.shLeftExitArmLY : -0.25, -0.26);
        const stLZ = unwrapAngleNear(anim.shLeftExitCaptured ? anim.shLeftExitArmLZ : 0.42, 0.16);
        const stLF = anim.shLeftExitCaptured ? anim.shLeftExitForearmLX : -1.12;

        const stPX = anim.shLeftExitCaptured ? anim.shLeftExitToolPosX : 0;
        const stPY = anim.shLeftExitCaptured ? anim.shLeftExitToolPosY : -0.315;
        const stPZ = anim.shLeftExitCaptured ? anim.shLeftExitToolPosZ : 0.015;
        const stRX = unwrapAngleNear(anim.shLeftExitCaptured ? anim.shLeftExitToolRotX : 1.50, 2.22);
        const stRY = unwrapAngleNear(anim.shLeftExitCaptured ? anim.shLeftExitToolRotY : 0.0, -0.06);
        const stRZ = unwrapAngleNear(anim.shLeftExitCaptured ? anim.shLeftExitToolRotZ : 0.0, -0.04);

        targetShoulderLX = THREE.MathUtils.lerp(shoulderX * 0.94, shoulderX * 0.86, p4);
        targetChestRotY += THREE.MathUtils.lerp(0.09, 0.0, p4);
        targetBodyRotY += THREE.MathUtils.lerp(0.05, 0.0, p4);

        leftArmTargetX = THREE.MathUtils.lerp(stLX, -0.58, p4);
        leftArmTargetY = THREE.MathUtils.lerp(stLY, -0.26, p4);
        leftArmTargetZ = THREE.MathUtils.lerp(stLZ, 0.16, p4);
        leftForearmTargetX = THREE.MathUtils.lerp(stLF, -0.62, p4);

        targetShovelLeftPosX = THREE.MathUtils.lerp(stPX, 0, p4);
        targetShovelLeftPosY = THREE.MathUtils.lerp(stPY, -0.315, p4);
        targetShovelLeftPosZ = THREE.MathUtils.lerp(stPZ, 0.015, p4);
        targetShovelLeftRotX = THREE.MathUtils.lerp(stRX, 2.22, p4);
        targetShovelLeftRotY = THREE.MathUtils.lerp(stRY, -0.06, p4);
        targetShovelLeftRotZ = THREE.MathUtils.lerp(stRZ, -0.04, p4);
        targetShovelLeftScale = THREE.MathUtils.lerp(0.90 / 1.18, 1.0, p4);

        // Right arm reaches across toward lower shaft grip (0, -0.04, 0) of left-held shovel
        _ikShoulderL.set(targetShoulderLX, targetShoulderLY, targetShoulderLZ);
        _axArmQuat.setFromEuler(_axEuler.set(leftArmTargetX, leftArmTargetY, leftArmTargetZ, 'XYZ'));
        _axElbowPos.set(0, -0.345, 0).applyQuaternion(_axArmQuat).add(_ikShoulderL);
        _axForearmQuat.copy(_axArmQuat).multiply(_pkTiltQuat.setFromAxisAngle(_pkAxisX, leftForearmTargetX));
        _axHandPos
          .set(targetShovelLeftPosX, targetShovelLeftPosY, targetShovelLeftPosZ)
          .applyQuaternion(_axForearmQuat)
          .add(_axElbowPos);
        _axToolQuat
          .copy(_axForearmQuat)
          .multiply(_pkTiltQuat.setFromEuler(_axEuler.set(targetShovelLeftRotX, targetShovelLeftRotY, targetShovelLeftRotZ, 'XYZ')));

        _axSecondGripTarget.set(0, -0.04, 0).applyQuaternion(_axToolQuat).add(_axHandPos);
        _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);
        const ikForearmR = solveTwoBoneArmIK(
          _ikShoulderR,
          _axSecondGripTarget,
          _ikPoleR,
          0.345,
          0.315,
          _ikEulerOut
        );
        const reachRightW = smooth01(p4);
        rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, unwrapAngleNear(_ikEulerOut.x, rightArmTargetX), reachRightW);
        rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, unwrapAngleNear(_ikEulerOut.y, rightArmTargetY), reachRightW);
        rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, unwrapAngleNear(_ikEulerOut.z, rightArmTargetZ), reachRightW);
        rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, ikForearmR, reachRightW);

        // Compute exact handoff into shovelInRightHandRef at u=0.78
        _axArmQuat.setFromEuler(_axEuler.set(rightArmTargetX, rightArmTargetY, rightArmTargetZ, 'XYZ'));
        _axForearmQuat.copy(_axArmQuat).multiply(_pkTiltQuat.setFromAxisAngle(_pkAxisX, rightForearmTargetX));
        _axLocalToolQuat.copy(_axForearmQuat).invert().multiply(_axToolQuat);
        _axEuler.setFromQuaternion(_axLocalToolQuat, 'XYZ');
        _axGripOffset.set(0, 0.04, 0).applyQuaternion(_axLocalToolQuat);

        anim.shPassExitArmRX = rightArmTargetX;
        anim.shPassExitArmRY = rightArmTargetY;
        anim.shPassExitArmRZ = rightArmTargetZ;
        anim.shPassExitForearmRX = rightForearmTargetX;
        anim.shPassExitToolPosX = _axGripOffset.x;
        anim.shPassExitToolPosY = -0.315 + _axGripOffset.y;
        anim.shPassExitToolPosZ = 0.015 + _axGripOffset.z;
        anim.shPassExitToolRotX = _axEuler.x;
        anim.shPassExitToolRotY = _axEuler.y;
        anim.shPassExitToolRotZ = _axEuler.z;
        anim.shPassExitCaptured = true;
      } else {
        // 0.78..1.00: Right hand owns forward-oriented shovel & settles; Left arm returns cleanly to neutral
        const p5 = 1 - Math.pow(1 - (u - 0.78) / 0.22, 2.2);
        shovelHolsterVisible = false;
        shovelLeftVisible = false;
        shovelRightVisible = true;

        const stRX = unwrapAngleNear(anim.shPassExitCaptured ? anim.shPassExitArmRX : -0.52, -0.44);
        const stRY = unwrapAngleNear(anim.shPassExitCaptured ? anim.shPassExitArmRY : 0.26, 0.14);
        const stRZ = unwrapAngleNear(anim.shPassExitCaptured ? anim.shPassExitArmRZ : -0.22, -0.16);
        const stRF = anim.shPassExitCaptured ? anim.shPassExitForearmRX : -0.60;

        const stPX = anim.shPassExitCaptured ? anim.shPassExitToolPosX : 0;
        const stPY = anim.shPassExitCaptured ? anim.shPassExitToolPosY : -0.315;
        const stPZ = anim.shPassExitCaptured ? anim.shPassExitToolPosZ : 0.015;
        const stTRX = unwrapAngleNear(anim.shPassExitCaptured ? anim.shPassExitToolRotX : 2.15, 1.96);
        const stTRY = unwrapAngleNear(anim.shPassExitCaptured ? anim.shPassExitToolRotY : 0.04, 0.06);
        const stTRZ = unwrapAngleNear(anim.shPassExitCaptured ? anim.shPassExitToolRotZ : 0.0, 0.02);

        targetShoulderLX = THREE.MathUtils.lerp(shoulderX * 0.86, shoulderX, p5);
        leftArmTargetX = THREE.MathUtils.lerp(-0.58, leftArmTargetX, p5);
        leftArmTargetY = THREE.MathUtils.lerp(-0.26, leftArmTargetY, p5);
        leftArmTargetZ = THREE.MathUtils.lerp(0.16, leftArmTargetZ, p5);
        leftForearmTargetX = THREE.MathUtils.lerp(-0.62, leftForearmTargetX, p5);

        rightArmTargetX = THREE.MathUtils.lerp(stRX, -0.44, p5);
        rightArmTargetY = THREE.MathUtils.lerp(stRY, 0.14, p5);
        rightArmTargetZ = THREE.MathUtils.lerp(stRZ, -0.16, p5);
        rightForearmTargetX = THREE.MathUtils.lerp(stRF, -0.52, p5);

        targetShovelRightPosX = THREE.MathUtils.lerp(stPX, 0, p5);
        targetShovelRightPosY = THREE.MathUtils.lerp(stPY, -0.315, p5);
        targetShovelRightPosZ = THREE.MathUtils.lerp(stPZ, 0.015, p5);
        targetShovelRightRotX = THREE.MathUtils.lerp(stTRX, 1.96, p5);
        targetShovelRightRotY = THREE.MathUtils.lerp(stTRY, 0.06, p5);
        targetShovelRightRotZ = THREE.MathUtils.lerp(stTRZ, 0.02, p5);
      }
    } else if (anim.isHolsteringShovel && waterPoseW < 0.35 && locomotionW > 0.4) {
      // Dedicated Shovel Back Return: Pass Right-to-Left in front -> Left arm slots shovel down into back mount
      const p = shovelHolsterProgress;
      if (anim.shovelHolsterMode === 'quick') {
        shovelRightVisible = p < 0.72;
        shovelLeftVisible = false;
        shovelHolsterVisible = false;
        const sq = smooth01(p);
        rightArmTargetX = THREE.MathUtils.lerp(-0.44, rightArmTargetX, sq);
        rightArmTargetY = THREE.MathUtils.lerp(0.14, rightArmTargetY, sq);
        rightArmTargetZ = THREE.MathUtils.lerp(-0.16, rightArmTargetZ, sq);
        rightForearmTargetX = THREE.MathUtils.lerp(-0.52, rightForearmTargetX, sq);
        targetShovelRightRotX = THREE.MathUtils.lerp(1.96, 0.70, sq);
      } else if (p < 0.24) {
        // Stage 1: Right hand brings shovel center-front while left hand grips upper shaft
        const s1 = smooth01(p / 0.24);
        shovelRightVisible = true;
        shovelLeftVisible = false;
        shovelHolsterVisible = false;

        rightArmTargetX = THREE.MathUtils.lerp(-0.44, -0.54, s1);
        rightArmTargetY = THREE.MathUtils.lerp(0.14, 0.28, s1);
        rightArmTargetZ = THREE.MathUtils.lerp(-0.16, -0.18, s1);
        rightForearmTargetX = THREE.MathUtils.lerp(-0.52, -0.62, s1);
        targetShovelRightRotX = THREE.MathUtils.lerp(1.96, 2.22, s1);
        targetShovelRightRotY = THREE.MathUtils.lerp(0.06, 0.02, s1);
        targetShovelRightRotZ = THREE.MathUtils.lerp(0.02, 0.0, s1);

        _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);
        _axArmQuat.setFromEuler(_axEuler.set(rightArmTargetX, rightArmTargetY, rightArmTargetZ, 'XYZ'));
        _axElbowPos.set(0, -0.345, 0).applyQuaternion(_axArmQuat).add(_ikShoulderR);
        _axForearmQuat.copy(_axArmQuat).multiply(_pkTiltQuat.setFromAxisAngle(_pkAxisX, rightForearmTargetX));
        _axHandPos.set(0, -0.315, 0.015).applyQuaternion(_axForearmQuat).add(_axElbowPos);
        _axToolQuat
          .copy(_axForearmQuat)
          .multiply(_pkTiltQuat.setFromEuler(_axEuler.set(targetShovelRightRotX, targetShovelRightRotY, targetShovelRightRotZ, 'XYZ')));

        _axSecondGripTarget.set(0, 0.05, 0).applyQuaternion(_axToolQuat).add(_axHandPos);
        _ikShoulderL.set(targetShoulderLX, targetShoulderLY, targetShoulderLZ);
        const ikForearmL = solveTwoBoneArmIK(
          _ikShoulderL,
          _axSecondGripTarget,
          _ikPoleL,
          0.345,
          0.315,
          _ikEulerOut
        );
        leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, unwrapAngleNear(_ikEulerOut.x, leftArmTargetX), s1);
        leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, unwrapAngleNear(_ikEulerOut.y, leftArmTargetY), s1);
        leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, unwrapAngleNear(_ikEulerOut.z, leftArmTargetZ), s1);
        leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, ikForearmL, s1);

        _axArmQuat.setFromEuler(_axEuler.set(leftArmTargetX, leftArmTargetY, leftArmTargetZ, 'XYZ'));
        _axForearmQuat.copy(_axArmQuat).multiply(_pkTiltQuat.setFromAxisAngle(_pkAxisX, leftForearmTargetX));
        _axLocalToolQuat.copy(_axForearmQuat).invert().multiply(_axToolQuat);
        _axEuler.setFromQuaternion(_axLocalToolQuat, 'XYZ');
        _axGripOffset.set(0, -0.05, 0).applyQuaternion(_axLocalToolQuat);

        anim.shHolsterPassToolPosX = _axGripOffset.x;
        anim.shHolsterPassToolPosY = -0.315 + _axGripOffset.y;
        anim.shHolsterPassToolPosZ = 0.015 + _axGripOffset.z;
        anim.shHolsterPassToolRotX = _axEuler.x;
        anim.shHolsterPassToolRotY = _axEuler.y;
        anim.shHolsterPassToolRotZ = _axEuler.z;
        anim.shHolsterPassCaptured = true;
      } else if (p < 0.54) {
        // Stage 2: Left arm lifts shovel over left shoulder above back support; right arm lowers cleanly
        const s2 = smooth01((p - 0.24) / 0.30);
        shovelRightVisible = false;
        shovelLeftVisible = true;
        shovelHolsterVisible = false;

        targetChestRotY += 0.09 * s2;
        targetBodyRotY += 0.05 * s2;
        targetShoulderLX = THREE.MathUtils.lerp(shoulderX, shoulderX * 0.94, s2);

        _axChestQuat.setFromEuler(_axEuler.set(targetChestRotX, targetChestRotY, 0, 'XYZ'));
        _axHolsterPos.set(0.06 * chestScaleXNow, 0.09 * chestScaleYNow, -0.210 * chestScaleZNow);
        _axHolsterQuat.setFromEuler(_axEuler.set(-0.08, -0.04, -0.58, 'XYZ'));
        _axGripOffset.set(0, 0.46 * chestScaleYNow, -0.045 * chestScaleZNow).applyQuaternion(_axHolsterQuat);
        _axHolsterPos.add(_axGripOffset).applyQuaternion(_axChestQuat);
        _axHolsterPos.y += chestAgePosY;
        _axHolsterPos.z += chestAgePosZ;
        _axHolsterQuat.premultiply(_axChestQuat);

        _ikHiltTarget.set(0, 0.18 * chestScaleYNow, 0).applyQuaternion(_axHolsterQuat).add(_axHolsterPos);
        _ikShoulderL.set(targetShoulderLX, targetShoulderLY, targetShoulderLZ);
        const ikForearmL = solveTwoBoneArmIK(
          _ikShoulderL,
          _ikHiltTarget,
          _shPoleL,
          0.345,
          0.315,
          _ikEulerOut
        );
        const endArmLX = unwrapAngleNear(_ikEulerOut.x, -0.58);
        const endArmLY = unwrapAngleNear(_ikEulerOut.y, -0.22);
        const endArmLZ = unwrapAngleNear(_ikEulerOut.z, 0.22);

        const stLX = unwrapAngleNear(anim.smArmLX, endArmLX);
        const stLY = unwrapAngleNear(anim.smArmLY, endArmLY);
        const stLZ = unwrapAngleNear(anim.smArmLZ, endArmLZ);
        leftArmTargetX = THREE.MathUtils.lerp(stLX, endArmLX, s2);
        leftArmTargetY = THREE.MathUtils.lerp(stLY, endArmLY, s2);
        leftArmTargetZ = THREE.MathUtils.lerp(stLZ, endArmLZ, s2);
        leftForearmTargetX = THREE.MathUtils.lerp(-0.62, ikForearmL, s2);

        rightArmTargetX = THREE.MathUtils.lerp(-0.54, rightArmTargetX, s2);
        rightArmTargetY = THREE.MathUtils.lerp(0.28, rightArmTargetY, s2);
        rightArmTargetZ = THREE.MathUtils.lerp(-0.18, rightArmTargetZ, s2);
        rightForearmTargetX = THREE.MathUtils.lerp(-0.62, rightForearmTargetX, s2);

        _axFlipQuat.setFromAxisAngle(_axAxisZ, Math.PI);
        _axToolQuat.copy(_axHolsterQuat).multiply(_axFlipQuat);
        _axArmQuat.setFromEuler(_axEuler.set(endArmLX, endArmLY, endArmLZ, 'XYZ'));
        _axForearmQuat.copy(_axArmQuat).multiply(_pkTiltQuat.setFromAxisAngle(_pkAxisX, ikForearmL));
        _axLocalToolQuat.copy(_axForearmQuat).invert().multiply(_axToolQuat);
        _axEuler.setFromQuaternion(_axLocalToolQuat, 'XYZ');
        _axGripOffset.set(0, -0.036, 0).applyQuaternion(_axLocalToolQuat);

        const pStPX = anim.shHolsterPassCaptured ? anim.shHolsterPassToolPosX : 0;
        const pStPY = anim.shHolsterPassCaptured ? anim.shHolsterPassToolPosY : -0.315;
        const pStPZ = anim.shHolsterPassCaptured ? anim.shHolsterPassToolPosZ : 0.015;
        const pStRX = unwrapAngleNear(anim.shHolsterPassCaptured ? anim.shHolsterPassToolRotX : 2.15, _axEuler.x);
        const pStRY = unwrapAngleNear(anim.shHolsterPassCaptured ? anim.shHolsterPassToolRotY : 0.0, _axEuler.y);
        const pStRZ = unwrapAngleNear(anim.shHolsterPassCaptured ? anim.shHolsterPassToolRotZ : 0.0, _axEuler.z);

        targetShovelLeftPosX = THREE.MathUtils.lerp(pStPX, _axGripOffset.x, s2);
        targetShovelLeftPosY = THREE.MathUtils.lerp(pStPY, -0.315 + _axGripOffset.y, s2);
        targetShovelLeftPosZ = THREE.MathUtils.lerp(pStPZ, 0.015 + _axGripOffset.z, s2);
        targetShovelLeftRotX = THREE.MathUtils.lerp(pStRX, _axEuler.x, s2);
        targetShovelLeftRotY = THREE.MathUtils.lerp(pStRY, _axEuler.y, s2);
        targetShovelLeftRotZ = THREE.MathUtils.lerp(pStRZ, _axEuler.z, s2);
        targetShovelLeftScale = THREE.MathUtils.lerp(1.0, 0.90 / 1.18, s2);
      } else if (p < 0.84) {
        // Stage 3: Slot shovel smoothly down into back support
        const s3 = smooth01((p - 0.54) / 0.30);
        shovelRightVisible = false;
        shovelLeftVisible = false;
        shovelHolsterVisible = true;

        if (p >= 0.68 && !anim.shovelHolsterSoundPlayed) {
          anim.shovelHolsterSoundPlayed = true;
          if (!props.isNpc) SoundEngine.playShovelHolsterSound(0.75);
        }

        const seatEase = s3 < 0.75 ? smooth01(s3 / 0.75) : 1.0;
        const clickT = s3 >= 0.75 ? smooth01((s3 - 0.75) / 0.25) : 0.0;
        targetShovelHolsterPosY = THREE.MathUtils.lerp(0.46, 0.018, seatEase) * (1 - clickT);
        targetShovelHolsterPosZ = THREE.MathUtils.lerp(-0.045, -0.022, seatEase) * (1 - clickT);

        targetChestRotY += 0.09;
        targetBodyRotY += 0.05;
        targetShoulderLX = shoulderX * 0.94;

        _axChestQuat.setFromEuler(_axEuler.set(targetChestRotX, targetChestRotY, 0, 'XYZ'));
        _axHolsterPos.set(0.06 * chestScaleXNow, 0.09 * chestScaleYNow, -0.210 * chestScaleZNow);
        _axHolsterQuat.setFromEuler(_axEuler.set(-0.08, -0.04, -0.58, 'XYZ'));
        _axGripOffset
          .set(0, targetShovelHolsterPosY * chestScaleYNow, targetShovelHolsterPosZ * chestScaleZNow)
          .applyQuaternion(_axHolsterQuat);
        _axHolsterPos.add(_axGripOffset).applyQuaternion(_axChestQuat);
        _axHolsterPos.y += chestAgePosY;
        _axHolsterPos.z += chestAgePosZ;
        _axHolsterQuat.premultiply(_axChestQuat);

        _ikHiltTarget.set(0, 0.18 * chestScaleYNow, 0).applyQuaternion(_axHolsterQuat).add(_axHolsterPos);
        _ikShoulderL.set(targetShoulderLX, targetShoulderLY, targetShoulderLZ);
        const ikForearmL = solveTwoBoneArmIK(
          _ikShoulderL,
          _ikHiltTarget,
          _shPoleL,
          0.345,
          0.315,
          _ikEulerOut
        );
        leftArmTargetX = unwrapAngleNear(_ikEulerOut.x, anim.smArmLX);
        leftArmTargetY = unwrapAngleNear(_ikEulerOut.y, anim.smArmLY);
        leftArmTargetZ = unwrapAngleNear(_ikEulerOut.z, anim.smArmLZ);
        leftForearmTargetX = ikForearmL;

        anim.shHolsterExitArmLX = leftArmTargetX;
        anim.shHolsterExitArmLY = leftArmTargetY;
        anim.shHolsterExitArmLZ = leftArmTargetZ;
        anim.shHolsterExitForearmLX = leftForearmTargetX;
        anim.shHolsterExitCaptured = true;
      } else {
        // Stage 4: Release handle & lower left arm cleanly
        const s4 = smooth01((p - 0.84) / 0.16);
        shovelRightVisible = false;
        shovelLeftVisible = false;
        shovelHolsterVisible = true;

        targetShoulderLX = THREE.MathUtils.lerp(shoulderX * 0.94, shoulderX, s4);
        targetChestRotY += 0.09 * (1 - s4);
        targetBodyRotY += 0.05 * (1 - s4);

        const exLX = anim.shHolsterExitCaptured ? anim.shHolsterExitArmLX : -2.05;
        const exLY = anim.shHolsterExitCaptured ? anim.shHolsterExitArmLY : -0.22;
        const exLZ = anim.shHolsterExitCaptured ? anim.shHolsterExitArmLZ : 0.42;
        const exLF = anim.shHolsterExitCaptured ? anim.shHolsterExitForearmLX : -1.10;

        leftArmTargetX = THREE.MathUtils.lerp(exLX, leftArmTargetX, s4);
        leftArmTargetY = THREE.MathUtils.lerp(exLY, leftArmTargetY, s4);
        leftArmTargetZ = THREE.MathUtils.lerp(exLZ, leftArmTargetZ, s4);
        leftForearmTargetX = THREE.MathUtils.lerp(exLF, leftForearmTargetX, s4);
      }
    } else if (!anim.isUnsheathingSword && !anim.isSheathingSword && !anim.isDrawingPickaxe && !anim.isHolsteringPickaxe && !anim.isDrawingAxe && !anim.isHolsteringAxe && !anim.isDrawingShovel && !anim.isHolsteringShovel && !anyDeferredToolDraw) {
      const itemIdleFade = (1 - waterPoseW) * locomotionW;
      const isBowSelectedNow = isBowItem(activeToolId);
      const isHoldingRightItem = !isSwordSelected && !isBowSelectedNow && activeToolId > 0;
      if (isPickaxeReady) {
        pickaxeHandVisible = true;
      } else if (isAxeReady) {
        axeHandVisible = true;
      } else if (isShovelReady) {
        shovelRightVisible = true;
      }

      // Tool-specific Ready Stances (right elbow strictly OUTWARD)
      let readyArmX = 0;
      let readyArmY = 0;
      let readyArmZ = 0;
      let readyForearmX = 0;
      if (isHoldingRightItem) {
        if (toolType === 'pickaxe') {
          const twoW = anim.pickaxeTwoHandBlend;
          const bob = Math.sin(elapsed * 2.1) * 0.022 * (1 - anim.moveLerp);
          readyArmX = THREE.MathUtils.lerp(-0.44, -0.74 + bob, twoW);
          readyArmY = THREE.MathUtils.lerp(0.16, 0.44, twoW);
          readyArmZ = THREE.MathUtils.lerp(-0.18, -0.22, twoW);
          readyForearmX = THREE.MathUtils.lerp(-0.56, -0.86 - bob * 0.6, twoW);
          targetPickHandRotX = THREE.MathUtils.lerp(1.72, 1.56, twoW);
          targetPickHandRotY = THREE.MathUtils.lerp(0.06, 0.14, twoW);
          targetPickHandRotZ = THREE.MathUtils.lerp(-0.04, 0.28, twoW);
        } else if (toolType === 'axe') {
          const bob = Math.sin(elapsed * 2.1) * 0.018 * (1 - anim.moveLerp);
          readyArmX = -0.46 + bob;
          readyArmY = 0.20;
          readyArmZ = -0.22;
          readyForearmX = -0.52 - bob * 0.5;
          targetAxeHandRotX = 1.68;
          targetAxeHandRotY = 0.14;
          targetAxeHandRotZ = 0.16;
        } else if (toolType === 'shovel') {
          const twoW = anim.shovelTwoHandBlend;
          const bob = Math.sin(elapsed * 2.1) * 0.018 * (1 - anim.moveLerp);
          // 1-handed forward-oriented carry <-> 2-handed active digging ready stance
          readyArmX = THREE.MathUtils.lerp(-0.44 + bob, -0.60 + bob, twoW);
          readyArmY = THREE.MathUtils.lerp(0.14, 0.28, twoW);
          readyArmZ = THREE.MathUtils.lerp(-0.16, -0.18, twoW);
          readyForearmX = THREE.MathUtils.lerp(-0.52 - bob * 0.4, -0.68 - bob * 0.4, twoW);
          targetShovelRightRotX = THREE.MathUtils.lerp(1.96, 2.36, twoW);
          targetShovelRightRotY = THREE.MathUtils.lerp(0.06, 0.08, twoW);
          targetShovelRightRotZ = THREE.MathUtils.lerp(0.02, 0.04, twoW);
        } else {
          readyArmX = -0.28;
          readyArmY = 0.10;
          readyArmZ = -0.12;
          readyForearmX = -0.28;
        }
      }

      if (isPickaxeReady && (anim.pickaxeTwoHandBlend > 0.01 || (anim.isSwinging && anim.currentSwingToolType === 'pickaxe'))) {
        const stanceBlend = anim.isSwinging && anim.currentSwingToolType === 'pickaxe'
          ? Math.max(anim.pickaxeTwoHandBlend, itemIdleFade)
          : anim.pickaxeTwoHandBlend * itemIdleFade;

        rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX + readyArmX * itemIdleFade * (1 - anim.pickaxeTwoHandBlend), readyArmX, stanceBlend);
        rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY + readyArmY * itemIdleFade * (1 - anim.pickaxeTwoHandBlend), readyArmY, stanceBlend);
        rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ + readyArmZ * itemIdleFade * (1 - anim.pickaxeTwoHandBlend), readyArmZ, stanceBlend);
        rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX + readyForearmX * itemIdleFade * (1 - anim.pickaxeTwoHandBlend), readyForearmX, stanceBlend);

        targetBodyRotY += -0.22 * stanceBlend;
        targetChestRotY += -0.08 * stanceBlend;
        targetChestRotX += 0.06 * stanceBlend;
        targetHeadRotY += 0.22 * stanceBlend;
      } else if (isShovelReady && (anim.shovelTwoHandBlend > 0.01 || (anim.isSwinging && anim.currentSwingToolType === 'shovel'))) {
        const stanceBlend = anim.isSwinging && anim.currentSwingToolType === 'shovel'
          ? Math.max(anim.shovelTwoHandBlend, itemIdleFade)
          : anim.shovelTwoHandBlend * itemIdleFade;

        rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX + readyArmX * itemIdleFade * (1 - anim.shovelTwoHandBlend), readyArmX, stanceBlend);
        rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY + readyArmY * itemIdleFade * (1 - anim.shovelTwoHandBlend), readyArmY, stanceBlend);
        rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ + readyArmZ * itemIdleFade * (1 - anim.shovelTwoHandBlend), readyArmZ, stanceBlend);
        rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX + readyForearmX * itemIdleFade * (1 - anim.shovelTwoHandBlend), readyForearmX, stanceBlend);

        targetBodyRotY += -0.10 * stanceBlend;
        targetHeadRotY += 0.10 * stanceBlend;
      } else {
        rightArmTargetX += readyArmX * itemIdleFade;
        rightArmTargetY += readyArmY * itemIdleFade;
        rightArmTargetZ += readyArmZ * itemIdleFade;
        rightForearmTargetX += readyForearmX * itemIdleFade;
      }

      if (anim.isSwinging && !isSwordSelected) {
        const sp = anim.swingProgress;
        const swingTool = anim.currentSwingToolType;
        if (swingTool === 'pickaxe') {
          let sArmX = -0.74;
          let sArmY = 0.44;
          let sArmZ = -0.22;
          let sForearm = -0.86;
          let sToolX = 1.56;
          let sToolY = 0.14;
          let sToolZ = 0.28;
          let sChestX = 0;
          let sBodyY = 0;
          if (sp < 0.56) {
            const w = smooth01(sp / 0.56);
            sArmX = THREE.MathUtils.lerp(-0.74, -1.82, w);
            sArmY = THREE.MathUtils.lerp(0.44, 0.34, w);
            sArmZ = THREE.MathUtils.lerp(-0.22, -0.16, w);
            sForearm = THREE.MathUtils.lerp(-0.86, -0.60, w);
            sToolX = THREE.MathUtils.lerp(1.56, 1.12, w);
            sToolY = THREE.MathUtils.lerp(0.14, 0.08, w);
            sToolZ = THREE.MathUtils.lerp(0.28, 0.10, w);
            sChestX = -0.18 * w;
            sBodyY = -0.08 * w;
          } else if (sp < 0.74) {
            const d = 1 - Math.pow(1 - (sp - 0.56) / 0.18, 2.8);
            sArmX = THREE.MathUtils.lerp(-1.82, -0.52, d);
            sArmY = THREE.MathUtils.lerp(0.34, 0.46, d);
            sArmZ = THREE.MathUtils.lerp(-0.16, -0.18, d);
            sForearm = THREE.MathUtils.lerp(-0.60, -0.32, d);
            sToolX = THREE.MathUtils.lerp(1.12, 2.18, d);
            sToolY = THREE.MathUtils.lerp(0.08, 0.12, d);
            sToolZ = THREE.MathUtils.lerp(0.10, 0.22, d);
            sChestX = THREE.MathUtils.lerp(-0.18, 0.22, d);
            sBodyY = THREE.MathUtils.lerp(-0.08, 0.08, d);
          } else if (sp < 0.86) {
            const b = Math.sin(((sp - 0.74) / 0.12) * Math.PI);
            const r = smooth01((sp - 0.74) / 0.12);
            sArmX = THREE.MathUtils.lerp(-0.52, -0.64, r) - b * 0.16;
            sArmY = THREE.MathUtils.lerp(0.46, 0.45, r);
            sArmZ = THREE.MathUtils.lerp(-0.18, -0.20, r);
            sForearm = THREE.MathUtils.lerp(-0.32, -0.58, r) - b * 0.14;
            sToolX = THREE.MathUtils.lerp(2.18, 1.80, r) - b * 0.20;
            sToolY = THREE.MathUtils.lerp(0.12, 0.13, r);
            sToolZ = THREE.MathUtils.lerp(0.22, 0.25, r);
            sChestX = THREE.MathUtils.lerp(0.22, 0.10, r) - b * 0.05;
            sBodyY = THREE.MathUtils.lerp(0.08, 0.03, r);
          } else {
            const r = smooth01((sp - 0.86) / 0.14);
            sArmX = THREE.MathUtils.lerp(-0.64, -0.74, r);
            sArmY = THREE.MathUtils.lerp(0.45, 0.44, r);
            sArmZ = THREE.MathUtils.lerp(-0.20, -0.22, r);
            sForearm = THREE.MathUtils.lerp(-0.58, -0.86, r);
            sToolX = THREE.MathUtils.lerp(1.80, 1.56, r);
            sToolY = THREE.MathUtils.lerp(0.13, 0.14, r);
            sToolZ = THREE.MathUtils.lerp(0.25, 0.28, r);
            sChestX = THREE.MathUtils.lerp(0.10, 0, r);
            sBodyY = THREE.MathUtils.lerp(0.03, 0, r);
          }
          rightArmTargetX = sArmX;
          rightArmTargetY = sArmY;
          rightArmTargetZ = sArmZ;
          rightForearmTargetX = sForearm;
          targetPickHandRotX = sToolX;
          targetPickHandRotY = sToolY;
          targetPickHandRotZ = sToolZ;
          targetChestRotX += sChestX;
          targetBodyRotY += sBodyY;
          targetHeadRotY -= sBodyY;
        } else if (swingTool === 'axe') {
          // Axe: Heavy realistic two-handed horizontal chop with cutting edge (+Z) turned LEFT (+X)
          let aArmX = -0.46;
          let aArmY = 0.20;
          let aArmZ = -0.22;
          let aForearm = -0.52;
          let aChestY = 0;
          let aChestX = 0;
          let aBodyY = 0;
          let aToolRotX = 1.68;
          let aToolRotY = 0.14;
          let aToolRotZ = 0.16;

          if (sp < 0.36) {
            const w = smooth01(sp / 0.36);
            aArmX = THREE.MathUtils.lerp(-0.46, -1.24, w);
            aArmY = THREE.MathUtils.lerp(0.20, -0.52, w);
            aArmZ = THREE.MathUtils.lerp(-0.22, -0.72, w);
            aForearm = THREE.MathUtils.lerp(-0.52, -0.74, w);
            aChestY = -0.42 * w;
            aChestX = -0.06 * w;
            aBodyY = -0.18 * w;
            aToolRotX = THREE.MathUtils.lerp(1.68, 1.54, w);
            aToolRotY = THREE.MathUtils.lerp(0.14, 0.96, w);
            aToolRotZ = THREE.MathUtils.lerp(0.16, -0.28, w);
          } else if (sp < 0.60) {
            const c = 1 - Math.pow(1 - (sp - 0.36) / 0.24, 2.35);
            aArmX = THREE.MathUtils.lerp(-1.24, -0.96, c);
            aArmY = THREE.MathUtils.lerp(-0.52, 0.72, c);
            aArmZ = THREE.MathUtils.lerp(-0.72, -0.12, c);
            aForearm = THREE.MathUtils.lerp(-0.74, -0.28, c);
            aChestY = THREE.MathUtils.lerp(-0.42, 0.44, c);
            aChestX = 0.14 * Math.sin(c * Math.PI);
            aBodyY = THREE.MathUtils.lerp(-0.18, 0.16, c);
            aToolRotX = THREE.MathUtils.lerp(1.54, 1.48, c);
            aToolRotY = THREE.MathUtils.lerp(0.96, 1.46, c);
            aToolRotZ = THREE.MathUtils.lerp(-0.28, 0.24, c);
          } else if (sp < 0.74) {
            const b = Math.sin(((sp - 0.60) / 0.14) * Math.PI);
            const r = smooth01((sp - 0.60) / 0.14);
            aArmX = THREE.MathUtils.lerp(-0.96, -0.82, r) - b * 0.06;
            aArmY = THREE.MathUtils.lerp(0.72, 0.54, r) - b * 0.06;
            aArmZ = THREE.MathUtils.lerp(-0.12, -0.16, r);
            aForearm = THREE.MathUtils.lerp(-0.28, -0.44, r) - b * 0.08;
            aChestY = THREE.MathUtils.lerp(0.44, 0.28, r);
            aChestX = THREE.MathUtils.lerp(0.08, 0.04, r);
            aBodyY = THREE.MathUtils.lerp(0.16, 0.10, r);
            aToolRotX = THREE.MathUtils.lerp(1.48, 1.54, r);
            aToolRotY = THREE.MathUtils.lerp(1.46, 1.32, r);
            aToolRotZ = THREE.MathUtils.lerp(0.24, 0.18, r) - b * 0.06;
          } else {
            const r = smooth01((sp - 0.74) / 0.26);
            aArmX = THREE.MathUtils.lerp(-0.82, -0.46, r);
            aArmY = THREE.MathUtils.lerp(0.54, 0.20, r);
            aArmZ = THREE.MathUtils.lerp(-0.16, -0.22, r);
            aForearm = THREE.MathUtils.lerp(-0.44, -0.52, r);
            aChestY = THREE.MathUtils.lerp(0.28, 0, r);
            aChestX = THREE.MathUtils.lerp(0.04, 0, r);
            aBodyY = THREE.MathUtils.lerp(0.10, 0, r);
            aToolRotX = THREE.MathUtils.lerp(1.54, 1.68, r);
            aToolRotY = THREE.MathUtils.lerp(1.32, 0.14, r);
            aToolRotZ = THREE.MathUtils.lerp(0.18, 0.16, r);
          }

          const chopBlend = sp < 0.78 ? 1.0 : 1.0 - smooth01((sp - 0.78) / 0.22);
          targetAxeHandPosY = THREE.MathUtils.lerp(-0.315, -0.375, chopBlend);
          rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, aArmX, chopBlend);
          rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, aArmY, chopBlend);
          rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, aArmZ, chopBlend);
          rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, aForearm, chopBlend);
          targetAxeHandRotX = aToolRotX;
          targetAxeHandRotY = aToolRotY;
          targetAxeHandRotZ = aToolRotZ;
          targetChestRotY += aChestY;
          targetChestRotX += aChestX;
          targetBodyRotY += aBodyY;
          targetHeadRotY -= aBodyY * 0.85;
        } else if (swingTool === 'shovel') {
          // Shovel: Two-handed deep downward plunge (0.16..0.32) -> 0.50s travada/lock (0.32..0.71) -> upward scoop with bowl UP (0.71..0.89) -> 2H settle
          const aimTilt = THREE.MathUtils.clamp(-(t?.pitch ?? 0), -0.45, 0.72);
          let sArmX = -0.60;
          let sArmY = 0.28;
          let sArmZ = -0.18;
          let sForearm = -0.68;
          let sChestX = 0;
          let sChestY = 0;
          let sToolRotX = 2.36;
          let sToolRotY = 0.08;
          let sToolRotZ = 0.04;
          let sPlungeEnv = 0;

          if (sp < 0.16) {
            const w = smooth01(sp / 0.16);
            sArmX = THREE.MathUtils.lerp(-0.60, -0.94 + aimTilt * 0.20, w);
            sArmY = THREE.MathUtils.lerp(0.28, 0.26, w);
            sArmZ = THREE.MathUtils.lerp(-0.18, -0.16, w);
            sForearm = THREE.MathUtils.lerp(-0.68, -0.92, w);
            sChestX = -0.05 * w;
            sToolRotX = THREE.MathUtils.lerp(2.36, 2.08 + aimTilt * 0.20, w);
            sToolRotY = THREE.MathUtils.lerp(0.08, 0.04, w);
            sToolRotZ = THREE.MathUtils.lerp(0.04, 0.0, w);
            sPlungeEnv = 0;
          } else if (sp < 0.32) {
            // Plunge spade blade steeply downward into the ground
            const d = 1 - Math.pow(1 - (sp - 0.16) / 0.16, 2.1);
            sArmX = THREE.MathUtils.lerp(-0.94 + aimTilt * 0.20, 0.14 + aimTilt * 0.34, d);
            sArmY = THREE.MathUtils.lerp(0.26, 0.22, d);
            sArmZ = THREE.MathUtils.lerp(-0.16, -0.14, d);
            sForearm = THREE.MathUtils.lerp(-0.92, -0.08, d);
            sChestX = THREE.MathUtils.lerp(-0.05, 0.34 + aimTilt * 0.16, d);
            sChestY = 0.06 * d;
            sToolRotX = THREE.MathUtils.lerp(2.08 + aimTilt * 0.20, 2.76 + aimTilt * 0.24, d);
            sToolRotY = THREE.MathUtils.lerp(0.04, 0.02, d);
            sToolRotZ = 0.0;
            sPlungeEnv = d;
          } else if (sp < 0.71) {
            // 0.50-second lock ("travada de meio segundo") deep in soil
            const holdP = smooth01((sp - 0.32) / 0.39);
            sArmX = 0.14 + aimTilt * 0.34 + holdP * 0.05;
            sArmY = 0.22;
            sArmZ = -0.14;
            sForearm = -0.08 - holdP * 0.03;
            sChestX = 0.34 + aimTilt * 0.16 + holdP * 0.04;
            sChestY = 0.06;
            sToolRotX = 2.76 + aimTilt * 0.24 + holdP * 0.04;
            sToolRotY = 0.02;
            sToolRotZ = 0.0;
            sPlungeEnv = 1.0;
          } else if (sp < 0.89) {
            // Lift shovel up with concave bowl ("concha") strictly oriented UPWARD
            const l = smooth01((sp - 0.71) / 0.18);
            sArmX = THREE.MathUtils.lerp(0.19 + aimTilt * 0.34, -0.62, l);
            sArmY = THREE.MathUtils.lerp(0.22, 0.26, l);
            sArmZ = THREE.MathUtils.lerp(-0.14, -0.16, l);
            sForearm = THREE.MathUtils.lerp(-0.11, -0.64, l);
            sChestX = THREE.MathUtils.lerp(0.38 + aimTilt * 0.16, -0.04, l);
            sChestY = THREE.MathUtils.lerp(0.06, 0.0, l);
            sToolRotX = THREE.MathUtils.lerp(2.80 + aimTilt * 0.24, 2.48, l);
            sToolRotY = THREE.MathUtils.lerp(0.02, 0.06, l);
            sToolRotZ = 0.0;
            sPlungeEnv = 1.0 - l;
          } else {
            // Smooth settle into 2-handed active idle
            const r = smooth01((sp - 0.89) / 0.11);
            sArmX = THREE.MathUtils.lerp(-0.62, -0.60, r);
            sArmY = THREE.MathUtils.lerp(0.26, 0.28, r);
            sArmZ = THREE.MathUtils.lerp(-0.16, -0.18, r);
            sForearm = THREE.MathUtils.lerp(-0.64, -0.68, r);
            sChestX = THREE.MathUtils.lerp(-0.04, 0, r);
            sToolRotX = THREE.MathUtils.lerp(2.48, 2.36, r);
            sToolRotY = THREE.MathUtils.lerp(0.06, 0.08, r);
            sToolRotZ = THREE.MathUtils.lerp(0.0, 0.04, r);
            sPlungeEnv = 0;
          }

          rightArmTargetX = sArmX;
          rightArmTargetY = sArmY;
          rightArmTargetZ = sArmZ;
          rightForearmTargetX = sForearm;
          targetShovelRightRotX = sToolRotX;
          targetShovelRightRotY = sToolRotY;
          targetShovelRightRotZ = sToolRotZ;
          targetChestRotX += sChestX;
          targetChestRotY += sChestY;
          if (sPlungeEnv > 0.005) {
            const plungeWeight = sPlungeEnv * (1 - waterPoseW) * locomotionW;
            targetBodyY -= 0.095 * legLenScale * plungeWeight;
            targetBodyRotX += 0.14 * plungeWeight;
          }
        } else {
          // Block / Non-Weapon Item Hold Tap
          if (sp < 0.22) {
            const w = smooth01(sp / 0.22);
            rightArmTargetX += -0.42 * w;
            rightArmTargetY += -0.18 * w;
            rightArmTargetZ += -0.18 * w;
            rightForearmTargetX += -0.82 * w;
            targetChestRotY -= 0.14 * w;
          } else if (sp < 0.56) {
            const p = 1 - Math.pow(1 - (sp - 0.22) / 0.34, 2.2);
            rightArmTargetX += THREE.MathUtils.lerp(-0.42, -1.48, p);
            rightArmTargetY += THREE.MathUtils.lerp(-0.18, 0.28, p);
            rightArmTargetZ += THREE.MathUtils.lerp(-0.18, -0.02, p);
            rightForearmTargetX += THREE.MathUtils.lerp(-0.82, -0.14, p);
            targetChestRotY += THREE.MathUtils.lerp(-0.14, 0.22, p);
            targetChestRotX += 0.10 * p;
          } else {
            const r = smooth01((sp - 0.56) / 0.44);
            rightArmTargetX += THREE.MathUtils.lerp(-1.48, 0, r);
            rightArmTargetY += THREE.MathUtils.lerp(0.28, 0, r);
            rightArmTargetZ += THREE.MathUtils.lerp(-0.02, 0, r);
            rightForearmTargetX += THREE.MathUtils.lerp(-0.14, 0, r);
            targetChestRotY += THREE.MathUtils.lerp(0.22, 0, r);
            targetChestRotX += THREE.MathUtils.lerp(0.10, 0, r);
          }
        }
      }

      // 2.5 Freestyle Street-Boxer Stance & 4-Hit Full-Body Biomechanical Punch System
      // (Active whenever bare-handed in combat or throwing unarmed punches; blends feet, pivots, knees, hips, ribs, shoulders, & arms)
      const isThrowingBrawlPunch =
        anim.isSwinging &&
        anim.currentSwingToolType === 'none' &&
        anim.punchSwingIsCombat &&
        waterPoseW < 0.35 &&
        locomotionW > 0.4;
      const wantBrawlerStance =
        activeToolId <= 0 &&
        !isSwordSelected &&
        waterPoseW < 0.35 &&
        locomotionW > 0.4 &&
        (isThrowingBrawlPunch || anim.brawlerStanceTimer > 0 || Boolean(t?.inCombat));

      anim.brawlerStanceBlend = THREE.MathUtils.damp(
        anim.brawlerStanceBlend,
        wantBrawlerStance ? 1.0 : 0.0,
        wantBrawlerStance ? 18.0 : 7.5,
        delta
      );

      const brawlerLegMask =
        (wantBrawlerStance ? 1 : 0) *
        (isThrowingBrawlPunch ? rampDown01(0.18, 0.48, anim.moveLerp) : rampDown01(0.05, 0.18, anim.moveLerp)) *
        rampDown01(0.06, 0.24, anim.jumpLerp);
      anim.brawlerStanceLegBlend = THREE.MathUtils.damp(
        anim.brawlerStanceLegBlend,
        brawlerLegMask,
        brawlerLegMask > anim.brawlerStanceLegBlend ? (isThrowingBrawlPunch ? 24.0 : 14.0) : 20.0,
        delta
      );

      if (anim.brawlerStanceBlend > 0.005 && activeToolId <= 0 && waterPoseW < 0.35 && locomotionW > 0.4) {
        const bw = anim.brawlerStanceBlend;
        const brawlMoveAtten = 1 - anim.moveLerp * 0.65;
        const rhythmWave = Math.sin(elapsed * 3.15) * brawlMoveAtten;
        const rhythmSway = Math.cos(elapsed * 1.58) * brawlMoveAtten;

        // Baseline Loose Freestyle Street-Boxer Guard
        let bArmLX = -0.92 + rhythmWave * 0.045;
        let bArmLY = -0.22 + rhythmSway * 0.04;
        let bArmLZ = 0.22;
        let bForearmL = -1.32 - rhythmWave * 0.055;

        let bArmRX = -1.02 - rhythmWave * 0.03;
        let bArmRY = 0.34;
        let bArmRZ = -0.26;
        let bForearmR = -1.68 + rhythmWave * 0.04;

        let bBodyZ = 0.0;
        let bBodyX = 0.0;
        let bBodyRotX = 0.055;
        let bBodyRotY = -0.30 + rhythmSway * 0.055;
        let bBodyRotZ = rhythmSway * 0.022;
        let bChestRotX = 0.075 + rhythmWave * 0.02;
        let bChestRotY = -0.14 + rhythmSway * 0.04;
        let bSquatDrop = (0.046 + (0.5 - 0.5 * Math.cos(elapsed * 3.15)) * 0.012 * brawlMoveAtten) * legLenScale;

        let bShoulderProL = 0.018;
        let bShoulderProR = -0.014;
        let bShoulderLiftL = 0.006;
        let bShoulderLiftR = 0.010;

        let bAnchorXL = 0.135;
        let bAnchorZL = 0.235 * legLenScale;
        let bAnchorXR = -0.185;
        let bAnchorZR = -0.245 * legLenScale;
        let bFootYawL = 0.12;
        let bFootYawR = -0.38;
        let bFootLiftL = 0.0;
        let bFootLiftR = 0.0;
        let bFootPitchBiasL = 0.0;
        let bFootPitchBiasR = 0.0;

        let bHeadPitch = 0.055;
        let bHeadRoll = -0.02;

        if (isThrowingBrawlPunch) {
          const sp = anim.swingProgress;
          const combo = anim.punchComboIndex;

          if (combo === 0) {
            // Punch 0: Snappy Street Whip-Jab (quick step-in weight snap + left shoulder roll guarding jaw)
            if (sp < 0.15) {
              const u = smooth01(sp / 0.15);
              bArmLX = THREE.MathUtils.lerp(-0.92, -0.78, u);
              bArmLY = THREE.MathUtils.lerp(-0.22, -0.10, u);
              bForearmL = THREE.MathUtils.lerp(-1.32, -1.52, u);
              bArmRX = THREE.MathUtils.lerp(-1.02, -1.14, u);
              bForearmR = THREE.MathUtils.lerp(-1.68, -1.78, u);
              bBodyRotY = THREE.MathUtils.lerp(-0.30, -0.36, u);
              bChestRotY = THREE.MathUtils.lerp(-0.14, -0.22, u);
              bSquatDrop = THREE.MathUtils.lerp(0.046, 0.058, u) * legLenScale;
            } else if (sp < 0.36) {
              const s = 1 - Math.pow(1 - (sp - 0.15) / 0.21, 2.7);
              bArmLX = THREE.MathUtils.lerp(-0.78, -1.58, s);
              bArmLY = THREE.MathUtils.lerp(-0.10, -0.14, s);
              bArmLZ = THREE.MathUtils.lerp(0.22, 0.04, s);
              bForearmL = THREE.MathUtils.lerp(-1.52, -0.08, s);

              bArmRX = -1.16;
              bArmRY = 0.38;
              bArmRZ = -0.24;
              bForearmR = -1.80;

              bBodyZ = THREE.MathUtils.lerp(0.0, 0.075, s);
              bBodyRotX = THREE.MathUtils.lerp(0.055, 0.11, s);
              bBodyRotY = THREE.MathUtils.lerp(-0.36, 0.16, s);
              bBodyRotZ = THREE.MathUtils.lerp(0.0, 0.048, s);
              bChestRotX = THREE.MathUtils.lerp(0.075, 0.14, s);
              bChestRotY = THREE.MathUtils.lerp(-0.22, 0.38, s);
              bSquatDrop = THREE.MathUtils.lerp(0.058, 0.068, s) * legLenScale;

              bShoulderProL = THREE.MathUtils.lerp(0.018, 0.068, s);
              bShoulderProR = THREE.MathUtils.lerp(-0.014, -0.032, s);
              bShoulderLiftL = 0.028 * s;

              bAnchorZL = (0.235 + 0.085 * s) * legLenScale;
              bFootLiftR = 0.038 * s;
              bFootPitchBiasR = 0.22 * s;
              bFootYawR = THREE.MathUtils.lerp(-0.38, -0.18, s);
              bHeadPitch = THREE.MathUtils.lerp(0.055, 0.095, s);
              bHeadRoll = 0.045 * s;
            } else if (sp < 0.56) {
              const f = smooth01((sp - 0.36) / 0.20);
              const snap = Math.sin(f * Math.PI) * 0.05;
              bArmLX = -1.58 - snap;
              bArmLY = -0.14;
              bArmLZ = 0.04;
              bForearmL = -0.08;
              bArmRX = -1.16; bArmRY = 0.38; bArmRZ = -0.24; bForearmR = -1.80;

              bBodyZ = 0.075 * (1 - f * 0.25);
              bBodyRotX = 0.11;
              bBodyRotY = 0.16;
              bBodyRotZ = 0.048;
              bChestRotX = 0.14;
              bChestRotY = 0.38;
              bSquatDrop = 0.068 * legLenScale;
              bShoulderProL = 0.068;
              bShoulderProR = -0.032;
              bShoulderLiftL = 0.028;
              bAnchorZL = 0.320 * legLenScale;
              bFootLiftR = 0.038 * (1 - f * 0.35);
              bFootPitchBiasR = 0.22 * (1 - f * 0.35);
              bFootYawR = -0.18;
              bHeadPitch = 0.095;
              bHeadRoll = 0.045;
            } else {
              const r = smooth01((sp - 0.56) / 0.44);
              bArmLX = THREE.MathUtils.lerp(-1.58, -0.92, r);
              bArmLY = THREE.MathUtils.lerp(-0.14, -0.22, r);
              bArmLZ = THREE.MathUtils.lerp(0.04, 0.22, r);
              bForearmL = THREE.MathUtils.lerp(-0.08, -1.32, r);
              bArmRX = THREE.MathUtils.lerp(-1.16, -1.02, r);
              bArmRY = THREE.MathUtils.lerp(0.38, 0.34, r);
              bArmRZ = THREE.MathUtils.lerp(-0.24, -0.26, r);
              bForearmR = THREE.MathUtils.lerp(-1.80, -1.68, r);

              bBodyZ = THREE.MathUtils.lerp(0.056, 0, r);
              bBodyRotX = THREE.MathUtils.lerp(0.11, 0.055, r);
              bBodyRotY = THREE.MathUtils.lerp(0.16, -0.30, r);
              bBodyRotZ = THREE.MathUtils.lerp(0.048, 0, r);
              bChestRotX = THREE.MathUtils.lerp(0.14, 0.075, r);
              bChestRotY = THREE.MathUtils.lerp(0.38, -0.14, r);
              bSquatDrop = THREE.MathUtils.lerp(0.068, 0.046, r) * legLenScale;
              bShoulderProL = THREE.MathUtils.lerp(0.068, 0.018, r);
              bShoulderProR = THREE.MathUtils.lerp(-0.032, -0.014, r);
              bShoulderLiftL = THREE.MathUtils.lerp(0.028, 0.006, r);
              bAnchorZL = THREE.MathUtils.lerp(0.320, 0.235, r) * legLenScale;
              bFootLiftR = THREE.MathUtils.lerp(0.024, 0, r);
              bFootPitchBiasR = THREE.MathUtils.lerp(0.14, 0, r);
              bFootYawR = THREE.MathUtils.lerp(-0.18, -0.38, r);
              bHeadPitch = THREE.MathUtils.lerp(0.095, 0.055, r);
              bHeadRoll = THREE.MathUtils.lerp(0.045, -0.02, r);
            }
          } else if (combo === 1) {
            // Punch 1: Heavy Stepping Right Cross (rear right foot pivots onto toes, hips coil & whip, right shoulder explodes through center)
            if (sp < 0.18) {
              const u = smooth01(sp / 0.18);
              bArmRX = THREE.MathUtils.lerp(-1.02, 0.16, u);
              bArmRY = THREE.MathUtils.lerp(0.34, -0.18, u);
              bArmRZ = THREE.MathUtils.lerp(-0.26, -0.22, u);
              bForearmR = THREE.MathUtils.lerp(-1.68, -1.54, u);

              bArmLX = THREE.MathUtils.lerp(-0.92, -1.04, u);
              bArmLY = THREE.MathUtils.lerp(-0.22, -0.14, u);
              bForearmL = THREE.MathUtils.lerp(-1.32, -1.46, u);

              bBodyZ = -0.03 * u;
              bBodyRotY = THREE.MathUtils.lerp(-0.30, -0.52, u);
              bBodyRotZ = THREE.MathUtils.lerp(0, 0.06, u);
              bChestRotX = THREE.MathUtils.lerp(0.075, 0.02, u);
              bChestRotY = THREE.MathUtils.lerp(-0.14, -0.30, u);
              bSquatDrop = THREE.MathUtils.lerp(0.046, 0.064, u) * legLenScale;
              bShoulderProR = THREE.MathUtils.lerp(-0.014, -0.048, u);
              bShoulderProL = THREE.MathUtils.lerp(0.018, 0.036, u);
            } else if (sp < 0.40) {
              const s = 1 - Math.pow(1 - (sp - 0.18) / 0.22, 2.7);
              bArmRX = THREE.MathUtils.lerp(0.16, -1.56, s);
              bArmRY = THREE.MathUtils.lerp(-0.18, 0.24, s);
              bArmRZ = THREE.MathUtils.lerp(-0.22, 0.08, s);
              bForearmR = THREE.MathUtils.lerp(-1.54, -0.05, s);

              bArmLX = THREE.MathUtils.lerp(-1.04, -1.06, s);
              bArmLY = THREE.MathUtils.lerp(-0.14, -0.44, s);
              bArmLZ = THREE.MathUtils.lerp(0.22, 0.28, s);
              bForearmL = THREE.MathUtils.lerp(-1.46, -1.72, s);

              bBodyZ = THREE.MathUtils.lerp(-0.03, 0.125, s);
              bBodyX = 0.04 * s;
              bBodyRotX = THREE.MathUtils.lerp(0.055, 0.165, s);
              bBodyRotY = THREE.MathUtils.lerp(-0.52, 0.34, s);
              bBodyRotZ = THREE.MathUtils.lerp(0.06, -0.075, s);
              bChestRotX = THREE.MathUtils.lerp(0.02, 0.20, s);
              bChestRotY = THREE.MathUtils.lerp(-0.30, 0.56, s);
              bSquatDrop = THREE.MathUtils.lerp(0.064, 0.095, s) * legLenScale;

              bShoulderProR = THREE.MathUtils.lerp(-0.048, 0.078, s);
              bShoulderProL = THREE.MathUtils.lerp(0.036, -0.045, s);
              bShoulderLiftR = 0.030 * s;

              bAnchorZL = 0.265 * legLenScale;
              bAnchorZR = THREE.MathUtils.lerp(-0.245, -0.175, s) * legLenScale;
              bFootYawL = THREE.MathUtils.lerp(0.12, 0.04, s);
              bFootYawR = THREE.MathUtils.lerp(-0.38, 0.24, s);
              bFootLiftR = 0.085 * s;
              bFootPitchBiasR = 0.44 * s;

              bHeadPitch = THREE.MathUtils.lerp(0.055, 0.115, s);
              bHeadRoll = -0.065 * s;
            } else if (sp < 0.60) {
              const f = smooth01((sp - 0.40) / 0.20);
              bArmRX = -1.56 - Math.sin(f * Math.PI) * 0.04;
              bArmRY = 0.24;
              bArmRZ = 0.08;
              bForearmR = -0.05;
              bArmLX = -1.06; bArmLY = -0.44; bArmLZ = 0.28; bForearmL = -1.72;

              bBodyZ = THREE.MathUtils.lerp(0.125, 0.095, f);
              bBodyX = 0.04 * (1 - f * 0.2);
              bBodyRotX = 0.165 - 0.02 * f;
              bBodyRotY = 0.34 - 0.08 * f;
              bBodyRotZ = -0.075;
              bChestRotX = 0.20;
              bChestRotY = 0.56 - 0.12 * f;
              bSquatDrop = 0.095 * legLenScale;
              bShoulderProR = 0.078;
              bShoulderProL = -0.045;
              bShoulderLiftR = 0.030;
              bAnchorZL = 0.265 * legLenScale;
              bAnchorZR = -0.175 * legLenScale;
              bFootYawR = 0.24;
              bFootLiftR = 0.085 * (1 - f * 0.25);
              bFootPitchBiasR = 0.44 * (1 - f * 0.25);
              bHeadPitch = 0.115;
              bHeadRoll = -0.065;
            } else {
              const r = smooth01((sp - 0.60) / 0.40);
              bArmRX = THREE.MathUtils.lerp(-1.56, -1.02, r);
              bArmRY = THREE.MathUtils.lerp(0.24, 0.34, r);
              bArmRZ = THREE.MathUtils.lerp(0.08, -0.26, r);
              bForearmR = THREE.MathUtils.lerp(-0.05, -1.68, r);
              bArmLX = THREE.MathUtils.lerp(-1.06, -0.92, r);
              bArmLY = THREE.MathUtils.lerp(-0.44, -0.22, r);
              bArmLZ = THREE.MathUtils.lerp(0.28, 0.22, r);
              bForearmL = THREE.MathUtils.lerp(-1.72, -1.32, r);

              bBodyZ = THREE.MathUtils.lerp(0.095, 0, r);
              bBodyX = THREE.MathUtils.lerp(0.032, 0, r);
              bBodyRotX = THREE.MathUtils.lerp(0.145, 0.055, r);
              bBodyRotY = THREE.MathUtils.lerp(0.26, -0.30, r);
              bBodyRotZ = THREE.MathUtils.lerp(-0.075, 0, r);
              bChestRotX = THREE.MathUtils.lerp(0.20, 0.075, r);
              bChestRotY = THREE.MathUtils.lerp(0.44, -0.14, r);
              bSquatDrop = THREE.MathUtils.lerp(0.095, 0.046, r) * legLenScale;
              bShoulderProR = THREE.MathUtils.lerp(0.078, -0.014, r);
              bShoulderProL = THREE.MathUtils.lerp(-0.045, 0.018, r);
              bShoulderLiftR = THREE.MathUtils.lerp(0.030, 0.010, r);
              bAnchorZL = THREE.MathUtils.lerp(0.265, 0.235, r) * legLenScale;
              bAnchorZR = THREE.MathUtils.lerp(-0.175, -0.245, r) * legLenScale;
              bFootYawR = THREE.MathUtils.lerp(0.24, -0.38, r);
              bFootLiftR = THREE.MathUtils.lerp(0.064, 0, r);
              bFootPitchBiasR = THREE.MathUtils.lerp(0.33, 0, r);
              bHeadPitch = THREE.MathUtils.lerp(0.115, 0.055, r);
              bHeadRoll = THREE.MathUtils.lerp(-0.065, -0.02, r);
            }
          } else if (combo === 2) {
            // Punch 2: Wide Freestyle Lead Hook / Haymaker (drops onto front thigh, whips hips & ribs violently across with left elbow flared)
            if (sp < 0.20) {
              const u = smooth01(sp / 0.20);
              bArmLX = THREE.MathUtils.lerp(-0.92, -0.82, u);
              bArmLY = THREE.MathUtils.lerp(-0.22, 0.54, u);
              bArmLZ = THREE.MathUtils.lerp(0.22, 0.56, u);
              bForearmL = THREE.MathUtils.lerp(-1.32, -1.24, u);

              bArmRX = THREE.MathUtils.lerp(-1.02, -1.20, u);
              bArmRY = 0.38;
              bForearmR = THREE.MathUtils.lerp(-1.68, -1.78, u);

              bBodyX = 0.04 * u;
              bBodyRotX = THREE.MathUtils.lerp(0.055, 0.12, u);
              bBodyRotY = THREE.MathUtils.lerp(-0.30, 0.16, u);
              bBodyRotZ = THREE.MathUtils.lerp(0, 0.085, u);
              bChestRotX = THREE.MathUtils.lerp(0.075, 0.14, u);
              bChestRotY = THREE.MathUtils.lerp(-0.14, 0.30, u);
              bSquatDrop = THREE.MathUtils.lerp(0.046, 0.088, u) * legLenScale;
              bShoulderProL = THREE.MathUtils.lerp(0.018, -0.042, u);
            } else if (sp < 0.42) {
              const s = 1 - Math.pow(1 - (sp - 0.20) / 0.22, 2.5);
              bArmLX = THREE.MathUtils.lerp(-0.82, -1.54, s);
              bArmLY = THREE.MathUtils.lerp(0.54, -0.82, s);
              bArmLZ = THREE.MathUtils.lerp(0.56, -0.18, s);
              bForearmL = THREE.MathUtils.lerp(-1.24, -1.16, s);

              bArmRX = -1.24;
              bArmRY = 0.40;
              bArmRZ = -0.22;
              bForearmR = -1.80;

              bBodyX = THREE.MathUtils.lerp(0.04, -0.065, s);
              bBodyZ = THREE.MathUtils.lerp(0.0, 0.085, s);
              bBodyRotX = THREE.MathUtils.lerp(0.12, 0.145, s);
              bBodyRotY = THREE.MathUtils.lerp(0.16, -0.52, s);
              bBodyRotZ = THREE.MathUtils.lerp(0.085, -0.105, s);
              bChestRotX = THREE.MathUtils.lerp(0.14, 0.16, s);
              bChestRotY = THREE.MathUtils.lerp(0.30, -0.72, s);
              bSquatDrop = THREE.MathUtils.lerp(0.088, 0.068, s) * legLenScale;

              bShoulderProL = THREE.MathUtils.lerp(-0.042, 0.062, s);
              bShoulderProR = THREE.MathUtils.lerp(-0.014, -0.045, s);
              bShoulderLiftL = 0.034 * s;

              bFootYawL = THREE.MathUtils.lerp(0.12, -0.34, s);
              bFootLiftL = 0.062 * s;
              bFootPitchBiasL = 0.32 * s;
              bAnchorXL = THREE.MathUtils.lerp(0.135, 0.18, s);
              bAnchorZL = 0.265 * legLenScale;

              bHeadPitch = THREE.MathUtils.lerp(0.055, 0.09, s);
              bHeadRoll = -0.075 * s;
            } else if (sp < 0.62) {
              const f = smooth01((sp - 0.42) / 0.20);
              bArmLX = -1.54;
              bArmLY = THREE.MathUtils.lerp(-0.82, -0.96, f);
              bArmLZ = -0.18;
              bForearmL = -1.16;
              bArmRX = -1.24; bArmRY = 0.40; bArmRZ = -0.22; bForearmR = -1.80;

              bBodyX = -0.065 * (1 - f * 0.2);
              bBodyZ = 0.085 * (1 - f * 0.25);
              bBodyRotX = 0.145;
              bBodyRotY = -0.52;
              bBodyRotZ = -0.105;
              bChestRotX = 0.16;
              bChestRotY = -0.72;
              bSquatDrop = 0.068 * legLenScale;
              bShoulderProL = 0.062;
              bShoulderLiftL = 0.034;
              bFootYawL = -0.34;
              bFootLiftL = 0.062 * (1 - f * 0.3);
              bFootPitchBiasL = 0.32 * (1 - f * 0.3);
              bAnchorXL = 0.18;
              bAnchorZL = 0.265 * legLenScale;
              bHeadPitch = 0.09;
              bHeadRoll = -0.075;
            } else {
              const r = smooth01((sp - 0.62) / 0.38);
              bArmLX = THREE.MathUtils.lerp(-1.54, -0.92, r);
              bArmLY = THREE.MathUtils.lerp(-0.96, -0.22, r);
              bArmLZ = THREE.MathUtils.lerp(-0.18, 0.22, r);
              bForearmL = THREE.MathUtils.lerp(-1.16, -1.32, r);
              bArmRX = THREE.MathUtils.lerp(-1.24, -1.02, r);
              bArmRY = THREE.MathUtils.lerp(0.40, 0.34, r);
              bArmRZ = THREE.MathUtils.lerp(-0.22, -0.26, r);
              bForearmR = THREE.MathUtils.lerp(-1.80, -1.68, r);

              bBodyX = THREE.MathUtils.lerp(-0.052, 0, r);
              bBodyZ = THREE.MathUtils.lerp(0.064, 0, r);
              bBodyRotX = THREE.MathUtils.lerp(0.145, 0.055, r);
              bBodyRotY = THREE.MathUtils.lerp(-0.52, -0.30, r);
              bBodyRotZ = THREE.MathUtils.lerp(-0.105, 0, r);
              bChestRotX = THREE.MathUtils.lerp(0.16, 0.075, r);
              bChestRotY = THREE.MathUtils.lerp(-0.72, -0.14, r);
              bSquatDrop = THREE.MathUtils.lerp(0.068, 0.046, r) * legLenScale;
              bShoulderProL = THREE.MathUtils.lerp(0.062, 0.018, r);
              bShoulderLiftL = THREE.MathUtils.lerp(0.034, 0.006, r);
              bFootYawL = THREE.MathUtils.lerp(-0.34, 0.12, r);
              bFootLiftL = THREE.MathUtils.lerp(0.044, 0, r);
              bFootPitchBiasL = THREE.MathUtils.lerp(0.22, 0, r);
              bAnchorXL = THREE.MathUtils.lerp(0.18, 0.135, r);
              bAnchorZL = THREE.MathUtils.lerp(0.265, 0.235, r) * legLenScale;
              bHeadPitch = THREE.MathUtils.lerp(0.09, 0.055, r);
              bHeadRoll = THREE.MathUtils.lerp(-0.075, -0.02, r);
            }
          } else {
            // Punch 3: Rising Street Overhand-Uppercut (deep leg/oblique coil -> explosive floor-to-fist upward rip)
            if (sp < 0.24) {
              const u = smooth01(sp / 0.24);
              bArmRX = THREE.MathUtils.lerp(-1.02, 0.42, u);
              bArmRY = THREE.MathUtils.lerp(0.34, -0.26, u);
              bArmRZ = THREE.MathUtils.lerp(-0.26, -0.34, u);
              bForearmR = THREE.MathUtils.lerp(-1.68, -1.42, u);

              bArmLX = THREE.MathUtils.lerp(-0.92, -1.10, u);
              bArmLY = THREE.MathUtils.lerp(-0.22, -0.32, u);
              bForearmL = THREE.MathUtils.lerp(-1.32, -1.68, u);

              bBodyX = -0.05 * u;
              bBodyRotX = THREE.MathUtils.lerp(0.055, 0.22, u);
              bBodyRotY = THREE.MathUtils.lerp(-0.30, -0.48, u);
              bBodyRotZ = THREE.MathUtils.lerp(0, 0.125, u);
              bChestRotX = THREE.MathUtils.lerp(0.075, 0.28, u);
              bChestRotY = THREE.MathUtils.lerp(-0.14, -0.36, u);
              bSquatDrop = THREE.MathUtils.lerp(0.046, 0.135, u) * legLenScale;
              bShoulderLiftR = -0.022 * u;
              bHeadPitch = THREE.MathUtils.lerp(0.055, -0.04, u);
              bHeadRoll = 0.06 * u;
            } else if (sp < 0.48) {
              const s = 1 - Math.pow(1 - (sp - 0.24) / 0.24, 2.75);
              bArmRX = THREE.MathUtils.lerp(0.42, -1.96, s);
              bArmRY = THREE.MathUtils.lerp(-0.26, 0.30, s);
              bArmRZ = THREE.MathUtils.lerp(-0.34, 0.14, s);
              bForearmR = THREE.MathUtils.lerp(-1.42, -1.06, s);

              bArmLX = -1.06;
              bArmLY = -0.38;
              bArmLZ = 0.36;
              bForearmL = -1.72;

              bBodyX = THREE.MathUtils.lerp(-0.05, 0.055, s);
              bBodyZ = THREE.MathUtils.lerp(0.0, 0.115, s);
              bBodyRotX = THREE.MathUtils.lerp(0.22, -0.04, s);
              bBodyRotY = THREE.MathUtils.lerp(-0.48, 0.36, s);
              bBodyRotZ = THREE.MathUtils.lerp(0.125, -0.095, s);
              bChestRotX = THREE.MathUtils.lerp(0.28, -0.18, s);
              bChestRotY = THREE.MathUtils.lerp(-0.36, 0.54, s);
              bSquatDrop = THREE.MathUtils.lerp(0.135, 0.015, s) * legLenScale;

              bShoulderProR = THREE.MathUtils.lerp(-0.02, 0.065, s);
              bShoulderProL = -0.035 * s;
              bShoulderLiftR = THREE.MathUtils.lerp(-0.022, 0.056, s);

              bAnchorZL = 0.26 * legLenScale;
              bAnchorZR = THREE.MathUtils.lerp(-0.245, -0.165, s) * legLenScale;
              bFootYawR = THREE.MathUtils.lerp(-0.38, 0.22, s);
              bFootLiftR = 0.095 * s;
              bFootPitchBiasR = 0.48 * s;

              bHeadPitch = THREE.MathUtils.lerp(-0.04, -0.08, s);
              bHeadRoll = THREE.MathUtils.lerp(0.06, -0.07, s);
            } else if (sp < 0.66) {
              const f = smooth01((sp - 0.48) / 0.18);
              bArmRX = -1.96 - Math.sin(f * Math.PI) * 0.06;
              bArmRY = 0.30;
              bArmRZ = 0.14;
              bForearmR = -1.06;
              bArmLX = -1.06; bArmLY = -0.38; bArmLZ = 0.36; bForearmL = -1.72;

              bBodyX = 0.055 * (1 - f * 0.25);
              bBodyZ = 0.115 * (1 - f * 0.25);
              bBodyRotX = -0.04;
              bBodyRotY = 0.36;
              bBodyRotZ = -0.095;
              bChestRotX = -0.18;
              bChestRotY = 0.54;
              bSquatDrop = 0.015 * legLenScale;
              bShoulderProR = 0.065;
              bShoulderProL = -0.035;
              bShoulderLiftR = 0.056;
              bAnchorZL = 0.26 * legLenScale;
              bAnchorZR = -0.165 * legLenScale;
              bFootYawR = 0.22;
              bFootLiftR = 0.095 * (1 - f * 0.35);
              bFootPitchBiasR = 0.48 * (1 - f * 0.35);
              bHeadPitch = -0.08;
              bHeadRoll = -0.07;
            } else {
              const r = smooth01((sp - 0.66) / 0.34);
              bArmRX = THREE.MathUtils.lerp(-1.96, -1.02, r);
              bArmRY = THREE.MathUtils.lerp(0.30, 0.34, r);
              bArmRZ = THREE.MathUtils.lerp(0.14, -0.26, r);
              bForearmR = THREE.MathUtils.lerp(-1.06, -1.68, r);
              bArmLX = THREE.MathUtils.lerp(-1.06, -0.92, r);
              bArmLY = THREE.MathUtils.lerp(-0.38, -0.22, r);
              bArmLZ = THREE.MathUtils.lerp(0.36, 0.22, r);
              bForearmL = THREE.MathUtils.lerp(-1.72, -1.32, r);

              bBodyX = THREE.MathUtils.lerp(0.041, 0, r);
              bBodyZ = THREE.MathUtils.lerp(0.086, 0, r);
              bBodyRotX = THREE.MathUtils.lerp(-0.04, 0.055, r);
              bBodyRotY = THREE.MathUtils.lerp(0.36, -0.30, r);
              bBodyRotZ = THREE.MathUtils.lerp(-0.095, 0, r);
              bChestRotX = THREE.MathUtils.lerp(-0.18, 0.075, r);
              bChestRotY = THREE.MathUtils.lerp(0.54, -0.14, r);
              bSquatDrop = THREE.MathUtils.lerp(0.015, 0.046, r) * legLenScale;
              bShoulderProR = THREE.MathUtils.lerp(0.065, -0.014, r);
              bShoulderProL = THREE.MathUtils.lerp(-0.035, 0.018, r);
              bShoulderLiftR = THREE.MathUtils.lerp(0.056, 0.010, r);
              bAnchorZL = THREE.MathUtils.lerp(0.26, 0.235, r) * legLenScale;
              bAnchorZR = THREE.MathUtils.lerp(-0.165, -0.245, r) * legLenScale;
              bFootYawR = THREE.MathUtils.lerp(0.22, -0.38, r);
              bFootLiftR = THREE.MathUtils.lerp(0.062, 0, r);
              bFootPitchBiasR = THREE.MathUtils.lerp(0.31, 0, r);
              bHeadPitch = THREE.MathUtils.lerp(-0.08, 0.055, r);
              bHeadRoll = THREE.MathUtils.lerp(-0.07, -0.02, r);
            }
          }

          // Impact punch recoil feedback when landing bare-knuckle hits
          if (hitEnv > 0.001) {
            if (combo === 0 || combo === 2) {
              bArmLX += 0.14 * hitEnv;
              bForearmL -= 0.16 * hitEnv;
            } else {
              bArmRX += 0.14 * hitEnv;
              bForearmR -= 0.16 * hitEnv;
            }
            bChestRotX += 0.06 * hitEnv;
          }
        }

        const brawlTorsoW = isThrowingBrawlPunch ? bw : bw * (1 - anim.moveLerp * 0.65);
        const brawlLegW =
          anim.brawlerStanceLegBlend *
          bw *
          (1 - anim.jumpLerp * 0.90) *
          (1 - anim.crouchLerp * 0.70);

        leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, bArmLX, brawlTorsoW);
        leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, bArmLY, brawlTorsoW);
        leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, bArmLZ, brawlTorsoW);
        leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, bForearmL, brawlTorsoW);

        rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, bArmRX, brawlTorsoW);
        rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, bArmRY, brawlTorsoW);
        rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, bArmRZ, brawlTorsoW);
        rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, bForearmR, brawlTorsoW);

        const bPelvisYawScale = 0.22 + 0.78 * brawlLegW;
        const bAppliedBodyYaw = bBodyRotY * brawlTorsoW * bPelvisYawScale;
        const bAppliedChestYaw = (bChestRotY + bBodyRotY * (1 - bPelvisYawScale) * 0.85) * brawlTorsoW;
        targetBodyX += bBodyX * brawlLegW;
        targetBodyZ += bBodyZ * brawlLegW;
        targetBodyRotX += bBodyRotX * brawlTorsoW * (0.40 + 0.60 * brawlLegW);
        targetBodyRotY += bAppliedBodyYaw;
        targetBodyRotZ += bBodyRotZ * brawlTorsoW * (0.35 + 0.65 * brawlLegW);
        targetChestRotX += (bChestRotX + bBodyRotX * (1 - brawlLegW) * 0.45) * brawlTorsoW;
        targetChestRotY += bAppliedChestYaw;

        targetShoulderLZ += bShoulderProL * brawlTorsoW;
        targetShoulderRZ += bShoulderProR * brawlTorsoW;
        targetShoulderLY += bShoulderLiftL * brawlTorsoW;
        targetShoulderRY += bShoulderLiftR * brawlTorsoW;

        // Exact 2-Bone Planted & Pivoting Foot Solver for Realistic Brawler Footwork
        if (brawlLegW > 0.005) {
          const segLen = 0.375 * legLenScale;
          const maxSpan = 1.965 * segLen;

          _legBodyQuat.setFromEuler(_legEuler.set(targetBodyRotX, targetBodyRotY, targetBodyRotZ, 'XYZ'));
          _legHipOffL.set(0.125, -0.375, 0).applyQuaternion(_legBodyQuat);
          _legHipOffR.set(-0.125, -0.375, 0).applyQuaternion(_legBodyQuat);

          const dxL = bAnchorXL - (targetBodyX + _legHipOffL.x);
          const dzL = bAnchorZL - (targetBodyZ + _legHipOffL.z);
          const dxR = bAnchorXR - (targetBodyX + _legHipOffR.x);
          const dzR = bAnchorZR - (targetBodyZ + _legHipOffR.z);

          const horizL = Math.hypot(dxL, dzL);
          const horizR = Math.hypot(dxR, dzR);
          const maxHipYL = Math.sqrt(Math.max(0.04, maxSpan * maxSpan - horizL * horizL)) + bFootLiftL;
          const maxHipYR = Math.sqrt(Math.max(0.04, maxSpan * maxSpan - horizR * horizR)) + bFootLiftR;

          const baseSquatBodyY = targetBodyY - bSquatDrop * brawlLegW;
          const curHipYL = baseSquatBodyY + _legHipOffL.y;
          const curHipYR = baseSquatBodyY + _legHipOffR.y;
          const reachClampDrop = Math.max(0, curHipYL - maxHipYL, curHipYR - maxHipYR);
          const finalBrawlBodyY = baseSquatBodyY - reachClampDrop;
          targetBodyY = THREE.MathUtils.lerp(targetBodyY, finalBrawlBodyY, brawlLegW);

          _legInvBodyQuat.copy(_legBodyQuat).invert();

          // Left (Lead) Leg IK
          _legToFoot.set(dxL, bFootLiftL - (finalBrawlBodyY + _legHipOffL.y), dzL).applyQuaternion(_legInvBodyQuat);
          const dL = Math.min(1.975 * segLen, Math.hypot(_legToFoot.x, _legToFoot.y, _legToFoot.z));
          const kL = 2 * Math.acos(THREE.MathUtils.clamp(dL / (2 * segLen), 0.18, 0.996));
          const cLegYL = THREE.MathUtils.clamp(bFootYawL - targetBodyRotY * 0.72, -0.52, 0.42);
          const pyL = -segLen * (1 + Math.cos(kL));
          const pzL = -segLen * Math.sin(kL);
          const sinZ_L = THREE.MathUtils.clamp(
            (_legToFoot.x - pzL * Math.sin(cLegYL)) / Math.max(0.05, -pyL * Math.cos(cLegYL)),
            -0.88,
            0.88
          );
          const cLegZL = Math.asin(sinZ_L);
          const x1L = -pyL * sinZ_L;
          const y2L = pyL * Math.cos(cLegZL);
          const z2L = -x1L * Math.sin(cLegYL) + pzL * Math.cos(cLegYL);
          const rawThighL = Math.atan2(_legToFoot.z, _legToFoot.y) - Math.atan2(z2L, y2L);
          const cThighL = Math.atan2(Math.sin(rawThighL), Math.cos(rawThighL));
          const cFootL = -targetBodyRotX - cThighL - kL + bFootPitchBiasL;

          // Right (Rear) Leg IK
          _legToFoot.set(dxR, bFootLiftR - (finalBrawlBodyY + _legHipOffR.y), dzR).applyQuaternion(_legInvBodyQuat);
          const dR = Math.min(1.975 * segLen, Math.hypot(_legToFoot.x, _legToFoot.y, _legToFoot.z));
          const kR = 2 * Math.acos(THREE.MathUtils.clamp(dR / (2 * segLen), 0.18, 0.996));
          const cLegYR = THREE.MathUtils.clamp(bFootYawR - targetBodyRotY * 0.72, -0.52, 0.48);
          const pyR = -segLen * (1 + Math.cos(kR));
          const pzR = -segLen * Math.sin(kR);
          const sinZ_R = THREE.MathUtils.clamp(
            (_legToFoot.x - pzR * Math.sin(cLegYR)) / Math.max(0.05, -pyR * Math.cos(cLegYR)),
            -0.88,
            0.88
          );
          const cLegZR = Math.asin(sinZ_R);
          const x1R = -pyR * sinZ_R;
          const y2R = pyR * Math.cos(cLegZR);
          const z2R = -x1R * Math.sin(cLegYR) + pzR * Math.cos(cLegYR);
          const rawThighR = Math.atan2(_legToFoot.z, _legToFoot.y) - Math.atan2(z2R, y2R);
          const cThighR = Math.atan2(Math.sin(rawThighR), Math.cos(rawThighR));
          const cFootR = -targetBodyRotX - cThighR - kR + bFootPitchBiasR;

          targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, cThighL, brawlLegW);
          targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, kL, brawlLegW);
          targetLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, cFootL, brawlLegW);
          targetLeftLegY = THREE.MathUtils.lerp(targetLeftLegY, cLegYL, brawlLegW);
          targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, cLegZL, brawlLegW);

          targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, cThighR, brawlLegW);
          targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, kR, brawlLegW);
          targetRightFootX = THREE.MathUtils.lerp(targetRightFootX, cFootR, brawlLegW);
          targetRightLegY = THREE.MathUtils.lerp(targetRightLegY, cLegYR, brawlLegW);
          targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, cLegZR, brawlLegW);
        }

        // Chin-Tucked Brawler Gaze Lock (eyes fixed forward & level while hips & ribs whip beneath)
        targetHeadRotY -= bAppliedBodyYaw * 0.90;
        targetHeadRotX += (bHeadPitch - (bBodyRotX + bChestRotX) * 0.56) * brawlTorsoW;
        targetHeadRotZ -= bBodyRotZ * 0.92 * brawlTorsoW;
      }

      // Shovel 2-Handed Digging Leg Stance: Left leg slightly forward, Right leg slightly back (deeper crouch on plunge)
      const shovelLegStanceW =
        isShovelReady && waterPoseW < 0.35 && locomotionW > 0.4
          ? (anim.isSwinging && anim.currentSwingToolType === 'shovel' ? 1.0 : anim.shovelTwoHandBlend * 0.72) * (1 - anim.moveLerp * 0.75)
          : 0.0;
      if (shovelLegStanceW > 0.01) {
        const isShovelPlunging =
          anim.isSwinging && anim.currentSwingToolType === 'shovel' && anim.swingProgress >= 0.16 && anim.swingProgress < 0.89;
        const plungeExtra = isShovelPlunging ? 0.20 : 0.0;
        targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, targetLeftThighX * 0.35 - 0.28 - plungeExtra * 0.65, shovelLegStanceW);
        targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, targetLeftKneeX * 0.35 + 0.26 + plungeExtra, shovelLegStanceW);
        targetLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, 0.02 - plungeExtra * 0.35, shovelLegStanceW);
        targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, targetRightThighX * 0.35 + 0.26 + plungeExtra * 0.45, shovelLegStanceW);
        targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, targetRightKneeX * 0.35 + 0.18 + plungeExtra * 0.85, shovelLegStanceW);
        targetRightFootX = THREE.MathUtils.lerp(targetRightFootX, -0.24 - plungeExtra * 0.45, shovelLegStanceW);
      }

      // Two-Handed Left-Hand IK Locking for Pickaxe (active 6s idle + swing), Axe (horizontal chop), & Shovel (dig + 6s 2H idle)
      const pickTwoHandW =
        isPickaxeReady && waterPoseW < 0.35 && locomotionW > 0.4
          ? (anim.isSwinging && anim.currentSwingToolType === 'pickaxe' ? 1.0 : anim.pickaxeTwoHandBlend)
          : 0.0;
      const axeTwoHandW =
        isAxeReady && waterPoseW < 0.35 && locomotionW > 0.4 &&
        anim.isSwinging && anim.currentSwingToolType === 'axe'
          ? (anim.swingProgress < 0.78 ? 1.0 : 1.0 - smooth01((anim.swingProgress - 0.78) / 0.22))
          : 0.0;
      const shovelTwoHandW =
        isShovelReady && waterPoseW < 0.35 && locomotionW > 0.4
          ? (anim.isSwinging && anim.currentSwingToolType === 'shovel' ? 1.0 : anim.shovelTwoHandBlend)
          : 0.0;

      const wantShieldBlockTarget =
        Boolean(t?.isBlocking) &&
        hasRoundShield &&
        !anim.isSheathingSword &&
        !anim.isUnsheathingSword &&
        !anim.isDrawingShovel &&
        !anim.isHolsteringShovel &&
        !anim.isDrawingPickaxe &&
        !anim.isHolsteringPickaxe &&
        !anim.isDrawingAxe &&
        !anim.isHolsteringAxe
          ? rampDown01(0.16, 0.42, waterPoseW) *
            smoothRange01(0.24, 0.56, locomotionW) *
            rampDown01(0.04, 0.24, anim.dodgeBlend) *
            rampDown01(0.04, 0.24, anim.counterAttackBlend)
          : 0.0;
      anim.shieldBlockBlend = THREE.MathUtils.damp(
        anim.shieldBlockBlend,
        wantShieldBlockTarget,
        wantShieldBlockTarget > anim.shieldBlockBlend ? 17.5 : 12.0,
        delta
      );

      const activeTwoHandW = Math.max(pickTwoHandW, axeTwoHandW, shovelTwoHandW) * (1 - anim.shieldBlockBlend);
      if (activeTwoHandW > 0.01) {
        const protractL = Math.max(0.24, shoulderX * 0.82);
        const protractR = Math.max(0.24, shoulderX * 0.84);
        targetShoulderLX = THREE.MathUtils.lerp(targetShoulderLX, protractL, activeTwoHandW);
        targetShoulderRX = THREE.MathUtils.lerp(targetShoulderRX, -protractR, activeTwoHandW);

        const hPosX = pickTwoHandW > 0.01 ? targetPickHandPosX : axeTwoHandW > 0.01 ? targetAxeHandPosX : targetShovelRightPosX;
        const hPosY = pickTwoHandW > 0.01 ? targetPickHandPosY : axeTwoHandW > 0.01 ? targetAxeHandPosY : targetShovelRightPosY;
        const hPosZ = pickTwoHandW > 0.01 ? targetPickHandPosZ : axeTwoHandW > 0.01 ? targetAxeHandPosZ : targetShovelRightPosZ;
        const hRotX = pickTwoHandW > 0.01 ? targetPickHandRotX : axeTwoHandW > 0.01 ? targetAxeHandRotX : targetShovelRightRotX;
        const hRotY = pickTwoHandW > 0.01 ? targetPickHandRotY : axeTwoHandW > 0.01 ? targetAxeHandRotY : targetShovelRightRotY;
        const hRotZ = pickTwoHandW > 0.01 ? targetPickHandRotZ : axeTwoHandW > 0.01 ? targetAxeHandRotZ : targetShovelRightRotZ;
        const shaftGripY = pickTwoHandW > 0.01 ? 0.125 : axeTwoHandW > 0.01 ? -0.095 : 0.145;

        _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);
        _pkArmQuatR.setFromEuler(_pkEuler.set(rightArmTargetX, rightArmTargetY, rightArmTargetZ, 'XYZ'));
        _pkElbowPos.set(0, -0.345, 0).applyQuaternion(_pkArmQuatR).add(_ikShoulderR);
        _pkForearmQuatR.copy(_pkArmQuatR).multiply(_pkTiltQuat.setFromAxisAngle(_pkAxisX, rightForearmTargetX));
        _pkHandPos.set(hPosX, hPosY, hPosZ).applyQuaternion(_pkForearmQuatR).add(_pkElbowPos);
        _pkToolQuat.copy(_pkForearmQuatR).multiply(_pkTiltQuat.setFromEuler(_pkEuler.set(hRotX, hRotY, hRotZ, 'XYZ')));
        _pkLeftGripTarget.set(0, shaftGripY, 0).applyQuaternion(_pkToolQuat).add(_pkHandPos);

        _ikShoulderL.set(targetShoulderLX, targetShoulderLY, targetShoulderLZ);
        const ikForearmL = solveTwoBoneArmIK(
          _ikShoulderL,
          _pkLeftGripTarget,
          _ikPoleL,
          0.345,
          0.315,
          _ikEulerOut
        );
        leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, unwrapAngleNear(_ikEulerOut.x, leftArmTargetX), activeTwoHandW);
        leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, unwrapAngleNear(_ikEulerOut.y, leftArmTargetY), activeTwoHandW);
        leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, unwrapAngleNear(_ikEulerOut.z, leftArmTargetZ), activeTwoHandW);
        leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, ikForearmL, activeTwoHandW);
      }

      // Dedicated Simple Round Shield Left-Arm Guard Pose & Impact Brace Recoil
      if (anim.shieldBlockBlend > 0.005) {
        const bw = anim.shieldBlockBlend;
        const impU = anim.blockImpactTimer > 0 ? 1 - anim.blockImpactTimer / anim.blockImpactDuration : 0;
        const impEnv = anim.blockImpactTimer > 0 ? Math.exp(-impU * 4.2) * Math.sin(impU * Math.PI) : 0;

        leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, -0.96 + impEnv * 0.22, bw);
        leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, -0.90 + impEnv * 0.16, bw);
        leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, 0.20 - impEnv * 0.08, bw);
        leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, -1.28 + impEnv * 0.16, bw);

        targetShoulderLX += (0.04 - impEnv * 0.025) * bw;
        targetShoulderLZ += (0.045 - impEnv * 0.03) * bw;
        targetBodyRotY += (0.14 - impEnv * 0.06) * bw;
        targetChestRotY += (0.20 - impEnv * 0.10) * bw;
        targetChestRotX += (0.08 - impEnv * 0.05) * bw;
        targetHeadRotY -= 0.18 * bw;
        targetHeadRotX += 0.04 * bw;

        // Brace legs cleanly when stationary (walk/run stride runs unhindered while moving)
        if (!isMovingEffective && anim.moveLerp < 0.10 && !isSwordReady) {
          const braceW = bw * (1 - anim.moveLerp * 8) * (1 - anim.jumpLerp * 0.85);
          if (braceW > 0.01) {
            targetBodyY -= (0.045 + impEnv * 0.02) * legLenScale * braceW;
            targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, -0.26, braceW);
            targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, 0.34, braceW);
            targetLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, -0.08, braceW);
            targetLeftLegY = THREE.MathUtils.lerp(targetLeftLegY, 0.14, braceW);
            targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, 0.24, braceW);
            targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, 0.28, braceW);
            targetRightFootX = THREE.MathUtils.lerp(targetRightFootX, -0.22, braceW);
            targetRightLegY = THREE.MathUtils.lerp(targetRightLegY, -0.26, braceW);
          }
        }
      }
    }

    // Separate Bow, Quiver & Arrow Animation Block (runs independently of non-bow deferred draws so outgoing bow holster never disappears!)
    const bowAnimFreeOfOtherTools =
      pettingProg <= 0.001 &&
      !anim.isUnsheathingSword &&
      !anim.isSheathingSword &&
      !anim.isDrawingPickaxe &&
      !anim.isHolsteringPickaxe &&
      !anim.isDrawingAxe &&
      !anim.isHolsteringAxe &&
      !anim.isDrawingShovel &&
      !anim.isHolsteringShovel;

    if (bowAnimFreeOfOtherTools) {
      // Dedicated Recurve Bow, Quiver Mount, R->L Handoff, Straight Arrow Extraction, 80° Aim & 1.0s Release Hold
      const canBowPoseRenderNow =
        isBowSelectedEffective &&
        anim.deferredBowDrawId === 0 &&
        !anim.isHolsteringBow &&
        waterPoseW < 0.35 &&
        locomotionW > 0.45 &&
        anim.proneLerp < 0.15 &&
        anim.dolphinDiveLerp < 0.1 &&
        anim.proneGetupLerp < 0.1 &&
        anim.dodgeBlend < 0.15 &&
        anim.counterAttackBlend < 0.15 &&
        anim.kickBlend < 0.15;

      const quiverSpeedMult = getQuiverDrawSpeedMult(activeEquippedArmor);
      const nockDuration = BOW_BASE_NOCK_DURATION_S / quiverSpeedMult;

      if (!props.isNpc && t) {
        if (!anim.bowReturnBeforeHolster) {
          anim.bowStage = t.bowStage ?? 'idle';
          anim.bowHasArrow = Boolean(t.bowHasArrow);
          anim.bowEquipProgress = t.bowEquipProgress ?? 0;
          anim.bowReturnProgress = t.bowReturnProgress ?? 0;
          anim.bowReleaseProgress = t.bowReleaseProgress ?? 0;
          anim.bowDrawForce = t.bowDrawForce ?? 0;
          anim.bowNockTimer = (t.bowNockProgress ?? 0) * nockDuration;
          anim.bowReleaseRecoil = t.bowReleaseRecoil ?? 0;
          anim.bowReleaseTimer =
            anim.bowStage === 'release'
              ? Math.max(0, 1 - anim.bowReleaseProgress) * BOW_RELEASE_DURATION_S
              : 0;
        }
      } else if (!anim.bowReturnBeforeHolster) {
        const npcArrows = hasGameplayQuiver ? (activeEquippedArmor?.quiverArrows ?? 24) : 0;
        const npcDrawing = Boolean(t?.bowDrawActive);
        if (!isBowSelectedEffective || !canBowPoseRenderNow || npcArrows <= 0) {
          anim.bowStage = 'idle';
          anim.bowHasArrow = false;
          anim.bowEquipProgress = 0;
          anim.bowNockTimer = 0;
          anim.bowReturnProgress = 0;
          anim.bowDrawTime = 0;
          anim.bowDrawForce = 0;
          anim.bowReleaseProgress = 0;
        } else if (npcDrawing) {
          anim.bowHasArrow = true;
          anim.bowDrawTime = Math.min(1.0, anim.bowDrawTime + delta);
          const f = anim.bowDrawTime;
          anim.bowDrawForce = THREE.MathUtils.clamp((f * f + f * 2.0) / 3.0, 0, 1);
          anim.bowStage = anim.bowDrawTime >= 0.995 ? 'hold' : 'draw';
        } else {
          anim.bowHasArrow = true;
          anim.bowDrawTime = 0;
          anim.bowDrawForce = 0;
          anim.bowStage = 'ready';
        }
      }

      if (anim.bowStage !== 'release' || !canBowPoseRenderNow) {
        anim.bowReleaseFreezeCaptured = false;
      }

      const activeBowVisualPose = canBowPoseRenderNow && isBowSelectedEffective;
      anim.bowStanceBlend = THREE.MathUtils.damp(
        anim.bowStanceBlend,
        activeBowVisualPose ? 1.0 : 0.0,
        activeBowVisualPose ? 14.0 : 10.0,
        delta
      );
      const wantTwoHandedBowPose =
        activeBowVisualPose &&
        (anim.bowStage === 'nock' ||
          anim.bowStage === 'return_arrow' ||
          anim.bowStage === 'draw' ||
          anim.bowStage === 'hold' ||
          anim.bowStage === 'release' ||
          (anim.bowStage === 'ready' && anim.bowHasArrow));
      anim.bowReadyBlend = THREE.MathUtils.damp(
        anim.bowReadyBlend,
        wantTwoHandedBowPose ? 1.0 : 0.0,
        wantTwoHandedBowPose ? 14.0 : 9.0,
        delta
      );
      const wantRaisedAimPose =
        activeBowVisualPose &&
        (anim.bowStage === 'draw' || anim.bowStage === 'hold' || anim.bowStage === 'release');
      anim.bowAimBlend = THREE.MathUtils.damp(
        anim.bowAimBlend,
        wantRaisedAimPose ? 1.0 : 0.0,
        wantRaisedAimPose ? 14.0 : 11.0,
        delta
      );

      bowMeshVisible = false;
      bowRightMeshVisible = false;
      bowQuiverMountVisible = false;
      bowRightHandArrowVisible = false;
      bowNockedArrowVisible = false;
      bowLimbFlex = 0;
      bowStringPullZ = 0;
      bowStringTwang = 0;

      const upperArmLen = 0.345 * armLenY;
      const lowerArmLen = 0.315 * armLenY;

      // Helper transforms of quiver mouth, apex, and bow-on-quiver mount in bodyGroupRef space
      _bowChestQuat.setFromEuler(_bowEuler.set(targetChestRotX, targetChestRotY, targetChestRotZ, 'XYZ'));
      _bowQuiverMouth
        .set(0, 0.36, 0)
        .applyQuaternion(_bowQuiverLocalQuat)
        .add(_bowWp0.set(-0.175, 0.055, -0.198));
      _bowQuiverMouth.x *= chestScaleXNow;
      _bowQuiverMouth.y *= chestScaleYNow;
      _bowQuiverMouth.z *= chestScaleZNow;
      _bowQuiverMouth.applyQuaternion(_bowChestQuat);
      _bowQuiverMouth.y += chestAgePosY;
      _bowQuiverMouth.z += chestAgePosZ;

      _bowQuiverApex
        .set(-0.04, 0.80, -0.015)
        .applyQuaternion(_bowQuiverLocalQuat)
        .add(_bowWp0.set(-0.175, 0.055, -0.198));
      _bowQuiverApex.x *= chestScaleXNow;
      _bowQuiverApex.y *= chestScaleYNow;
      _bowQuiverApex.z *= chestScaleZNow;
      _bowQuiverApex.applyQuaternion(_bowChestQuat);
      _bowQuiverApex.y += chestAgePosY;
      _bowQuiverApex.z += chestAgePosZ;

      _bowQuiverMountPos
        .set(-0.098, 0.02, -0.012)
        .applyQuaternion(_bowQuiverLocalQuat)
        .add(_bowWp0.set(-0.175, 0.055, -0.198));
      _bowQuiverMountPos.x *= chestScaleXNow;
      _bowQuiverMountPos.y *= chestScaleYNow;
      _bowQuiverMountPos.z *= chestScaleZNow;
      _bowQuiverMountPos.applyQuaternion(_bowChestQuat);
      _bowQuiverMountPos.y += chestAgePosY;
      _bowQuiverMountPos.z += chestAgePosZ;

      _bowQuiverMountQuat
        .copy(_bowChestQuat)
        .multiply(_bowQuiverLocalQuat)
        .multiply(_bowMountedLocalQuat);

      // Shared chest-front handoff target & bow orientation (matches equip handoff & holster start seamlessly)
      const handoffPosX = 0.04;
      const handoffPosY = targetShoulderLY - 0.13;
      const handoffPosZ = 0.48;
      _bowAimDir.set(0.20, -0.04, 0.98).normalize();
      solveBowBodyQuaternion(_bowAimDir, 0.22, _bowTargetReadyQuat);

      // Wide-clearance intermediate bow orientations (Q1 off quiver, Q2 beside right chest) so +-0.56m limbs never clip body
      _bowAimDir.set(-0.68, 0.22, 0.70).normalize();
      solveBowBodyQuaternion(_bowAimDir, 0.22, _bowUnclipQ1);
      _bowAimDir.set(-0.22, 0.08, 0.97).normalize();
      solveBowBodyQuaternion(_bowAimDir, 0.16, _bowUnclipQ2);

      const wasLeftBowVis = bowInLeftHandRef.current?.visible ?? false;
      const wasRightBowVis = bowInRightHandRef.current?.visible ?? false;
      const wasArrowVis = arrowInRightHandRef.current?.visible ?? false;

      if (anim.isHolsteringBow && waterPoseW < 0.45 && locomotionW > 0.35) {
        // SWAP SLOT HOLSTERING: Left hand passes bow to Right hand at chest front -> smooth wide spline onto Quiver
        if (anim.bowHolsterMode === 'quiver') {
          const p = THREE.MathUtils.clamp(bowHolsterProgress, 0, 1);
          _ikShoulderL.set(targetShoulderLX, targetShoulderLY, targetShoulderLZ);
          _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);

          // Gentle shoulder twist while carrying back onto quiver
          const backReachBlend =
            p < 0.28 ? 0 : p < 0.86 ? ease5(Math.min(1, (p - 0.28) / 0.28)) : 1 - ease5((p - 0.86) / 0.14);
          targetChestRotY -= 0.10 * backReachBlend;
          if (Math.abs(backReachBlend) > 0.005) {
            _bowTmpQuat.setFromAxisAngle(_bowUpAxis, -0.10 * backReachBlend);
            _bowShoulderOffsetTmp.set(targetShoulderLX, 0, targetShoulderLZ - chestAgePosZ).applyQuaternion(_bowTmpQuat);
            targetShoulderLX = _bowShoulderOffsetTmp.x;
            targetShoulderLZ = chestAgePosZ + _bowShoulderOffsetTmp.z;
            _bowShoulderOffsetTmp.set(targetShoulderRX, 0, targetShoulderRZ - chestAgePosZ).applyQuaternion(_bowTmpQuat);
            targetShoulderRX = _bowShoulderOffsetTmp.x;
            targetShoulderRZ = chestAgePosZ + _bowShoulderOffsetTmp.z;
            _ikShoulderL.set(targetShoulderLX, targetShoulderLY, targetShoulderLZ);
            _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);
          }

          // Recompute quiver mount with shoulder twist so holster end aligns accurately
          _bowChestQuat.setFromEuler(_bowEuler.set(targetChestRotX, targetChestRotY, targetChestRotZ, 'XYZ'));
          _bowQuiverMountPos
            .set(-0.098, 0.02, -0.012)
            .applyQuaternion(_bowQuiverLocalQuat)
            .add(_bowWp0.set(-0.175, 0.055, -0.198));
          _bowQuiverMountPos.x *= chestScaleXNow;
          _bowQuiverMountPos.y *= chestScaleYNow;
          _bowQuiverMountPos.z *= chestScaleZNow;
          _bowQuiverMountPos.applyQuaternion(_bowChestQuat);
          _bowQuiverMountPos.y += chestAgePosY;
          _bowQuiverMountPos.z += chestAgePosZ;
          _bowQuiverMountQuat.copy(_bowChestQuat).multiply(_bowQuiverLocalQuat).multiply(_bowMountedLocalQuat);

          if (p < 0.28) {
            // Left hand moves bow smoothly from ready carry to chest-front handoff P3; Right hand reaches from outside-right to take grip
            const u = ease5(p / 0.28);
            bowMeshVisible = true;
            const hChestMidX = (targetShoulderLX + targetShoulderRX) * 0.5;
            const hChestMidY = (targetShoulderLY + targetShoulderRY) * 0.5;
            const hChestMidZ = (targetShoulderLZ + targetShoulderRZ) * 0.5;
            _bowHandTargetL
              .set(
                hChestMidX + Math.sin(0.22) * 0.30,
                hChestMidY - 0.12 - 0.04 * 0.30,
                hChestMidZ + 0.28 + Math.cos(0.22) * 0.30
              )
              .lerp(_bowWp0.set(handoffPosX, handoffPosY, handoffPosZ), u);
            leftForearmTargetX = solveTwoBoneArmIKQuat(_ikShoulderL, _bowHandTargetL, _bowPoleL, upperArmLen, lowerArmLen, _ikQuatOutL);
            _bowArmTargetQuatL.copy(_ikQuatOutL);
            bowUseQuatL = true;

            _bowHandTargetR
              .set(targetShoulderRX - 0.14, targetShoulderRY - 0.26, targetShoulderRZ + 0.18)
              .lerp(_bowWp0.set(handoffPosX, handoffPosY, handoffPosZ), u);
            rightForearmTargetX = solveTwoBoneArmIKQuat(_ikShoulderR, _bowHandTargetR, _bowHandoffPoleR, upperArmLen, lowerArmLen, _ikQuatOutR);
            _bowArmTargetQuatR.copy(_ikQuatOutR);
            bowUseQuatR = true;

            _bowTargetBodyQuat.copy(_bowTargetReadyQuat);
            anim.smBowLeftQuat.slerp(_bowTargetBodyQuat, Math.min(1, delta * 18.0));
          } else if (p < 0.86) {
            // Continuous 4-point Catmull-Rom + spherical De Casteljau rotation all the way onto quiver hooks
            bowRightMeshVisible = true;
            const u = ease5((p - 0.28) / 0.58);

            // Left arm smoothly returns from P3 pose to base idle/walk left arm via quaternion slerp
            const lRelax = ease5(Math.min(1, (p - 0.28) / 0.30));
            const baseForeL = leftForearmTargetX;
            _armBaseQuatL.setFromEuler(_bowArmSyncEuler.set(leftArmTargetX, leftArmTargetY, leftArmTargetZ, 'XYZ'));
            const fLH = solveTwoBoneArmIKQuat(
              _ikShoulderL,
              _bowWp0.set(handoffPosX, handoffPosY, handoffPosZ),
              _bowPoleL,
              upperArmLen,
              lowerArmLen,
              _ikQuatOutL
            );
            _bowArmTargetQuatL.copy(_ikQuatOutL).slerp(_armBaseQuatL, lRelax);
            bowUseQuatL = true;
            leftForearmTargetX = THREE.MathUtils.lerp(fLH, baseForeL, lRelax);

            _bowWp3.set(handoffPosX, handoffPosY, handoffPosZ);
            _bowWp2.set(-0.54, targetShoulderRY - 0.10, 0.24);
            _bowWp1.set(-0.56, targetShoulderRY - 0.12, -0.06);
            sampleCatmullRomVec3(_bowWp3, _bowWp2, _bowWp1, _bowQuiverMountPos, u, _bowHandTargetR);
            slerpChain4Quat(_bowTargetReadyQuat, _bowUnclipQ2, _bowUnclipQ1, _bowQuiverMountQuat, u, _bowTargetBodyQuat);

            if (u < 0.55) {
              _bowScratchPoleR.copy(_bowHandoffPoleR).lerp(_bowMidCarryPoleR, u / 0.55).normalize();
            } else {
              _bowScratchPoleR.copy(_bowMidCarryPoleR).lerp(_bowClipPoleR, (u - 0.55) / 0.45).normalize();
            }
            rightForearmTargetX = solveTwoBoneArmIKQuat(
              _ikShoulderR,
              _bowHandTargetR,
              _bowScratchPoleR,
              upperArmLen,
              lowerArmLen,
              _ikQuatOutR
            );
            _bowArmTargetQuatR.copy(_ikQuatOutR);
            bowUseQuatR = true;

            if (!wasRightBowVis) {
              anim.smBowRightQuat.copy(wasLeftBowVis ? anim.smBowLeftQuat : _bowTargetBodyQuat);
            }
            anim.smBowRightQuat.slerp(_bowTargetBodyQuat, Math.min(1, delta * 22.0));
          } else {
            // Bow is clipped onto quiver! Right hand peels smoothly outward & returns into base idle/walk arm via quaternion slerp
            bowQuiverMountVisible = hasQuiverBow;
            const u = ease5((p - 0.86) / 0.14);
            const baseForeR = rightForearmTargetX;
            _armBaseQuatR.setFromEuler(_bowArmSyncEuler.set(rightArmTargetX, rightArmTargetY, rightArmTargetZ, 'XYZ'));

            _bowWp1.set(-0.46, targetShoulderRY - 0.20, -0.10);
            _bowHandTargetR.copy(_bowQuiverMountPos).lerp(_bowWp1, Math.min(1, u * 1.45));
            if (u < 0.55) {
              _bowScratchPoleR.copy(_bowClipPoleR).lerp(_bowMidCarryPoleR, u / 0.55).normalize();
            } else {
              _bowScratchPoleR.copy(_bowMidCarryPoleR).lerp(_bowHandoffPoleR, (u - 0.55) / 0.45).normalize();
            }
            const fR = solveTwoBoneArmIKQuat(
              _ikShoulderR,
              _bowHandTargetR,
              _bowScratchPoleR,
              upperArmLen,
              lowerArmLen,
              _ikQuatOutR
            );
            const rRelax = ease5(THREE.MathUtils.clamp((u - 0.25) / 0.75, 0, 1));
            _bowArmTargetQuatR.copy(_ikQuatOutR).slerp(_armBaseQuatR, rRelax);
            bowUseQuatR = true;
            rightForearmTargetX = THREE.MathUtils.lerp(fR, baseForeR, rRelax);
          }
        } else {
          bowQuiverMountVisible = hasQuiverBow;
        }
      } else if (isBowSelectedEffective && anim.bowStanceBlend > 0.004 && anim.deferredBowDrawId === 0) {
        const bwStance = anim.bowStanceBlend;
        const readyW = anim.bowReadyBlend;
        const aimW = anim.bowAimBlend;
        const isFirstPersonView = !props.isNpc && t?.cameraMode === '1st';
        const aimPitch = THREE.MathUtils.clamp(t?.pitch ?? 0, -1.05, 1.05);

        if (anim.bowStage === 'equipping' && hasGameplayQuiver) {
          // EQUIPPING (2.20s): Smooth reach back -> continuous Catmull-Rom unclip arc -> chest-front R->L handoff -> ready poise
          const eqU = THREE.MathUtils.clamp(anim.bowEquipProgress, 0, 1);
          _ikShoulderL.set(targetShoulderLX, targetShoulderLY, targetShoulderLZ);
          _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);

          const reachTwist =
            eqU < 0.48 ? ease5(eqU / 0.28) : Math.max(0, 1 - ease5((eqU - 0.48) / 0.30));
          targetChestRotY -= 0.10 * reachTwist;
          if (Math.abs(reachTwist) > 0.005) {
            _bowTmpQuat.setFromAxisAngle(_bowUpAxis, -0.10 * reachTwist);
            _bowShoulderOffsetTmp.set(targetShoulderLX, 0, targetShoulderLZ - chestAgePosZ).applyQuaternion(_bowTmpQuat);
            targetShoulderLX = _bowShoulderOffsetTmp.x;
            targetShoulderLZ = chestAgePosZ + _bowShoulderOffsetTmp.z;
            _bowShoulderOffsetTmp.set(targetShoulderRX, 0, targetShoulderRZ - chestAgePosZ).applyQuaternion(_bowTmpQuat);
            targetShoulderRX = _bowShoulderOffsetTmp.x;
            targetShoulderRZ = chestAgePosZ + _bowShoulderOffsetTmp.z;
            _ikShoulderL.set(targetShoulderLX, targetShoulderLY, targetShoulderLZ);
            _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);
          }

          // Recompute quiver mount with reachTwist applied so unclip point aligns cleanly
          _bowChestQuat.setFromEuler(_bowEuler.set(targetChestRotX, targetChestRotY, targetChestRotZ, 'XYZ'));
          _bowQuiverMountPos
            .set(-0.098, 0.02, -0.012)
            .applyQuaternion(_bowQuiverLocalQuat)
            .add(_bowWp0.set(-0.175, 0.055, -0.198));
          _bowQuiverMountPos.x *= chestScaleXNow;
          _bowQuiverMountPos.y *= chestScaleYNow;
          _bowQuiverMountPos.z *= chestScaleZNow;
          _bowQuiverMountPos.applyQuaternion(_bowChestQuat);
          _bowQuiverMountPos.y += chestAgePosY;
          _bowQuiverMountPos.z += chestAgePosZ;
          _bowQuiverMountQuat.copy(_bowChestQuat).multiply(_bowQuiverLocalQuat).multiply(_bowMountedLocalQuat);

          if (eqU < 0.16) {
            // Bow clipped on quiver; Right hand sweeps smoothly outward behind right shoulder to grasp grip
            bowQuiverMountVisible = hasQuiverBow;
            const s = ease5(eqU / 0.16);
            const invS = 1 - s;
            const pAx = targetShoulderRX - 0.14;
            const pAy = targetShoulderRY - 0.30;
            const pAz = targetShoulderRZ + 0.06;
            const pBx = -0.46;
            const pBy = targetShoulderRY - 0.20;
            const pBz = -0.10;
            _bowHandTargetR.set(
              invS * invS * pAx + 2 * invS * s * pBx + s * s * _bowQuiverMountPos.x,
              invS * invS * pAy + 2 * invS * s * pBy + s * s * _bowQuiverMountPos.y,
              invS * invS * pAz + 2 * invS * s * pBz + s * s * _bowQuiverMountPos.z
            );
            if (s < 0.45) {
              _bowScratchPoleR.copy(_bowHandoffPoleR).lerp(_bowMidCarryPoleR, s / 0.45).normalize();
            } else {
              _bowScratchPoleR.copy(_bowMidCarryPoleR).lerp(_bowClipPoleR, (s - 0.45) / 0.55).normalize();
            }
            const fR = solveTwoBoneArmIKQuat(
              _ikShoulderR,
              _bowHandTargetR,
              _bowScratchPoleR,
              upperArmLen,
              lowerArmLen,
              _ikQuatOutR
            );
            _armBaseQuatR.setFromEuler(_bowArmSyncEuler.set(rightArmTargetX, rightArmTargetY, rightArmTargetZ, 'XYZ'));
            _bowArmTargetQuatR.copy(_armBaseQuatR).slerp(_ikQuatOutR, bwStance);
            bowUseQuatR = true;
            rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, fR, bwStance);
          } else if (eqU < 0.78) {
            // Single continuous Catmull-Rom unclip + wide right-side carry + continuous spherical De Casteljau orientation
            bowRightMeshVisible = true;
            const u = ease5((eqU - 0.16) / 0.62);
            _bowWp1.set(-0.56, targetShoulderRY - 0.12, -0.06);
            _bowWp2.set(-0.54, targetShoulderRY - 0.10, 0.24);
            _bowWp3.set(handoffPosX, handoffPosY, handoffPosZ);
            sampleCatmullRomVec3(_bowQuiverMountPos, _bowWp1, _bowWp2, _bowWp3, u, _bowHandTargetR);
            slerpChain4Quat(_bowQuiverMountQuat, _bowUnclipQ1, _bowUnclipQ2, _bowTargetReadyQuat, u, _bowTargetBodyQuat);

            if (u < 0.45) {
              _bowScratchPoleR.copy(_bowClipPoleR).lerp(_bowMidCarryPoleR, u / 0.45).normalize();
            } else {
              _bowScratchPoleR.copy(_bowMidCarryPoleR).lerp(_bowHandoffPoleR, (u - 0.45) / 0.55).normalize();
            }
            rightForearmTargetX = solveTwoBoneArmIKQuat(
              _ikShoulderR,
              _bowHandTargetR,
              _bowScratchPoleR,
              upperArmLen,
              lowerArmLen,
              _ikQuatOutR
            );
            _bowArmTargetQuatR.copy(_ikQuatOutR);
            bowUseQuatR = true;

            if (!wasRightBowVis) {
              anim.smBowRightQuat.copy(_bowQuiverMountQuat);
            }
            anim.smBowRightQuat.slerp(_bowTargetBodyQuat, Math.min(1, delta * 22.0));

            // Left arm rises fluidly after u > 0.36 to meet bow at chest front P3
            if (u > 0.36) {
              const lMeet = ease5((u - 0.36) / 0.64);
              _bowHandTargetL
                .set(targetShoulderLX + 0.04, targetShoulderLY - 0.36, targetShoulderLZ + 0.12)
                .lerp(_bowWp3, lMeet);
              const fL = solveTwoBoneArmIKQuat(
                _ikShoulderL,
                _bowHandTargetL,
                _bowPoleL,
                upperArmLen,
                lowerArmLen,
                _ikQuatOutL
              );
              _armBaseQuatL.setFromEuler(_bowArmSyncEuler.set(leftArmTargetX, leftArmTargetY, leftArmTargetZ, 'XYZ'));
              _bowArmTargetQuatL.copy(_armBaseQuatL).slerp(_ikQuatOutL, lMeet);
              bowUseQuatL = true;
              leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, fL, lMeet);
            }
          } else {
            // Bow handed off to Left Hand! Left moves smoothly into exact ready position; Right withdraws outward ready to reach for quiver arrow
            bowMeshVisible = true;
            const s = ease5((eqU - 0.78) / 0.22);
            const readyChestMidX = (targetShoulderLX + targetShoulderRX) * 0.5;
            const readyChestMidY = (targetShoulderLY + targetShoulderRY) * 0.5;
            const readyChestMidZ = (targetShoulderLZ + targetShoulderRZ) * 0.5;
            const readyPitchEnd = isFirstPersonView ? -0.08 : -0.04;
            _bowAimDir
              .set(
                Math.sin(0.22) * Math.cos(readyPitchEnd),
                Math.sin(readyPitchEnd),
                Math.cos(0.22) * Math.cos(readyPitchEnd)
              )
              .normalize();
            solveBowBodyQuaternion(_bowAimDir, 0.22, _bowTmpQuat);
            _bowWp0
              .set(readyChestMidX, readyChestMidY - 0.12, readyChestMidZ + 0.28)
              .addScaledVector(_bowAimDir, 0.30);

            _bowHandTargetL.set(handoffPosX, handoffPosY, handoffPosZ).lerp(_bowWp0, s);
            leftForearmTargetX = solveTwoBoneArmIKQuat(_ikShoulderL, _bowHandTargetL, _bowPoleL, upperArmLen, lowerArmLen, _ikQuatOutL);
            _bowArmTargetQuatL.copy(_ikQuatOutL);
            bowUseQuatL = true;

            _bowTargetBodyQuat.copy(_bowTargetReadyQuat).slerp(_bowTmpQuat, s);
            if (!wasLeftBowVis) {
              anim.smBowLeftQuat.copy(wasRightBowVis ? anim.smBowRightQuat : _bowTargetBodyQuat);
            }
            anim.smBowLeftQuat.slerp(_bowTargetBodyQuat, Math.min(1, delta * 20.0));

            _bowHandTargetR
              .set(handoffPosX, handoffPosY, handoffPosZ)
              .lerp(_bowWp1.set(-0.44, targetShoulderRY - 0.12, 0.12), s);
            rightForearmTargetX = solveTwoBoneArmIKQuat(_ikShoulderR, _bowHandTargetR, _bowHandoffPoleR, upperArmLen, lowerArmLen, _ikQuatOutR);
            _bowArmTargetQuatR.copy(_ikQuatOutR);
            bowUseQuatR = true;
          }
        } else {
          // Held in Left Hand: relaxed idle, nock, ready, 80°-turned draw/hold, 1.0s frozen release, or return_arrow
          bowMeshVisible = true;
          const idleBreath = Math.sin(elapsed * 2.1) * 0.008 * (1 - anim.moveLerp);
          const readyWalkBobY = Math.sin(anim.walkTime * 2.0) * 0.010 * anim.moveLerp * (1 - aimW);
          const readyWalkBobX = Math.cos(anim.walkTime) * 0.007 * anim.moveLerp * (1 - aimW);

          // 80° right-oriented shooting stance (-1.40 rad = -0.78 pelvis - 0.62 chest) while head & eyes remain forward at camera aim
          const archerBodyYaw = (-0.78 * aimW - 0.10 * (1 - aimW) * readyW) * bwStance;
          const archerChestYaw = (-0.62 * aimW - 0.08 * (1 - aimW) * readyW) * bwStance;
          const archerChestTiltX =
            (anim.bowStage === 'release' ? -0.025 * anim.bowReleaseRecoil : 0.025) * aimW -
            aimPitch * 0.16 * aimW;

          targetBodyRotY += archerBodyYaw;
          targetChestRotY += archerChestYaw;
          targetChestRotX += archerChestTiltX;
          // Head is sibling of chestRef: counter-rotate only pelvis twist so face always aims at camera!
          targetHeadRotY -= archerBodyYaw;
          targetHeadRotX += aimPitch * 0.12 * aimW;

          // Keep left & right shoulders locked cleanly onto rotated chest corners
          if (Math.abs(archerChestYaw) > 0.002) {
            _bowTmpQuat.setFromAxisAngle(_bowUpAxis, archerChestYaw);
            _bowShoulderOffsetTmp.set(targetShoulderLX, 0, targetShoulderLZ - chestAgePosZ).applyQuaternion(_bowTmpQuat);
            targetShoulderLX = _bowShoulderOffsetTmp.x;
            targetShoulderLZ = chestAgePosZ + _bowShoulderOffsetTmp.z;
            _bowShoulderOffsetTmp.set(targetShoulderRX, 0, targetShoulderRZ - chestAgePosZ).applyQuaternion(_bowTmpQuat);
            targetShoulderRX = _bowShoulderOffsetTmp.x;
            targetShoulderRZ = chestAgePosZ + _bowShoulderOffsetTmp.z;
          }
          targetShoulderLZ += 0.016 * aimW;
          targetShoulderRZ -= 0.018 * aimW;

          // Recompute quiver mouth & apex with updated archerChestYaw so nock & return_arrow stay aligned to torso
          _bowChestQuat.setFromEuler(_bowEuler.set(targetChestRotX, targetChestRotY, targetChestRotZ, 'XYZ'));
          _bowQuiverMouth
            .set(0, 0.36, 0)
            .applyQuaternion(_bowQuiverLocalQuat)
            .add(_bowWp0.set(-0.175, 0.055, -0.198));
          _bowQuiverMouth.x *= chestScaleXNow;
          _bowQuiverMouth.y *= chestScaleYNow;
          _bowQuiverMouth.z *= chestScaleZNow;
          _bowQuiverMouth.applyQuaternion(_bowChestQuat);
          _bowQuiverMouth.y += chestAgePosY;
          _bowQuiverMouth.z += chestAgePosZ;

          _bowQuiverApex
            .set(-0.04, 0.80, -0.015)
            .applyQuaternion(_bowQuiverLocalQuat)
            .add(_bowWp0.set(-0.175, 0.055, -0.198));
          _bowQuiverApex.x *= chestScaleXNow;
          _bowQuiverApex.y *= chestScaleYNow;
          _bowQuiverApex.z *= chestScaleZNow;
          _bowQuiverApex.applyQuaternion(_bowChestQuat);
          _bowQuiverApex.y += chestAgePosY;
          _bowQuiverApex.z += chestAgePosZ;

          // Aim direction in bodyGroupRef space: ready across-chest -> straight onto camera pitch/yaw during aim
          const readyPitch =
            (isFirstPersonView ? -0.08 : -0.04) +
            Math.sin(elapsed * 2.1) * 0.016 * (1 - anim.moveLerp) +
            Math.sin(anim.walkTime) * 0.025 * anim.moveLerp;
          const blendedPitch = THREE.MathUtils.lerp(readyPitch, aimPitch * 0.88, aimW);
          const readyYawInBody = 0.22 - archerBodyYaw;
          const aimYawInBody = -archerBodyYaw;
          const targetAimYaw = THREE.MathUtils.lerp(readyYawInBody, aimYawInBody, aimW);
          _bowAimDir
            .set(
              Math.sin(targetAimYaw) * Math.cos(blendedPitch),
              Math.sin(blendedPitch),
              Math.cos(targetAimYaw) * Math.cos(blendedPitch)
            )
            .normalize();

          const liveReadyCant = 0.22 + Math.cos(elapsed * 1.7) * 0.022 * (1 - anim.moveLerp);
          const bowCantRad = THREE.MathUtils.lerp(liveReadyCant, isFirstPersonView ? 0.24 : 0.18, aimW);
          solveBowBodyQuaternion(_bowAimDir, bowCantRad, _bowTargetBodyQuat);
          if (!wasLeftBowVis) {
            anim.smBowLeftQuat.copy(wasRightBowVis ? anim.smBowRightQuat : _bowTargetBodyQuat);
          }
          const leftBowSlerpRate = aimW > 0.15 ? 26.0 : 18.0;
          anim.smBowLeftQuat.slerp(_bowTargetBodyQuat, Math.min(1, delta * leftBowSlerpRate));

          // Subtle physical bow hold tremor at high tension + quick limb/string recoil snap
          const drawTremorStrength =
            anim.bowStage === 'draw' || anim.bowStage === 'hold'
              ? THREE.MathUtils.clamp((anim.bowDrawForce - 0.78) / 0.22, 0, 1)
              : 0;
          const holdTremor =
            drawTremorStrength > 0
              ? (Math.sin(elapsed * 42.0) * 0.0038 + Math.cos(elapsed * 59.0) * 0.0018) *
                drawTremorStrength
              : 0;
          const releaseKick =
            anim.bowStage === 'release'
              ? Math.sin(Math.min(1, (1 - anim.bowReleaseProgress) * 3.5) * Math.PI) *
                0.024 *
                anim.bowReleaseRecoil
              : 0;

          // Straight Left Bow Arm pointing directly where the bow aims; Right Arm & chest-front clearance adapt to the draw
          const chestFrontX = Math.sin(targetChestRotY);
          const chestFrontZ = Math.cos(targetChestRotY);
          const chestRightX = -chestFrontZ;
          const chestRightZ = chestFrontX;
          const chestMidX = (targetShoulderLX + targetShoulderRX) * 0.5;
          const chestMidY = (targetShoulderLY + targetShoulderRY) * 0.5;
          const chestMidZ = (targetShoulderLZ + targetShoulderRZ) * 0.5;

          const readyFrontClear = 0.28;
          const readyExtendDist = 0.30;
          _bowWp0
            .set(
              chestMidX + chestFrontX * readyFrontClear + readyWalkBobX,
              chestMidY - 0.12 + idleBreath + readyWalkBobY,
              chestMidZ + chestFrontZ * readyFrontClear
            )
            .addScaledVector(_bowAimDir, readyExtendDist);

          const straightAimReach = isFirstPersonView ? 0.58 : 0.56;
          _bowWp1
            .set(
              targetShoulderLX + chestFrontX * 0.19,
              targetShoulderLY + 0.03 + aimPitch * 0.04,
              targetShoulderLZ + chestFrontZ * 0.19
            )
            .addScaledVector(_bowAimDir, straightAimReach - releaseKick);

          _bowHandTargetL.copy(_bowWp0).lerp(_bowWp1, aimW);
          _bowHandTargetL.y += holdTremor;
          _bowHandTargetL.x += holdTremor * 0.5;

          _bowAimPoleL.set(
            chestFrontX * 0.72 + _bowAimDir.x * 0.28,
            -0.45,
            chestFrontZ * 0.72 + _bowAimDir.z * 0.28
          );
          _bowAimPoleR.set(
            chestFrontX * 0.42 - _bowAimDir.x * 0.64 + chestRightX * 0.38,
            THREE.MathUtils.lerp(-0.34, -0.14, aimW),
            chestFrontZ * 0.42 - _bowAimDir.z * 0.64 + chestRightZ * 0.38
          ).normalize();

          _ikShoulderL.set(targetShoulderLX, targetShoulderLY, targetShoulderLZ);
          const bowForearmL = solveTwoBoneArmIKQuat(
            _ikShoulderL,
            _bowHandTargetL,
            _bowAimPoleL,
            upperArmLen,
            lowerArmLen,
            _ikQuatOutL
          );
          _armBaseQuatL.setFromEuler(_bowArmSyncEuler.set(leftArmTargetX, leftArmTargetY, leftArmTargetZ, 'XYZ'));
          _bowArmTargetQuatL.copy(_armBaseQuatL).slerp(_ikQuatOutL, bwStance);
          bowUseQuatL = true;
          leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, bowForearmL, bwStance);

          // Bow limb flex & 2-segment string pull distance (snaps to 0 immediately on release with brief twang)
          bowLimbFlex = anim.bowDrawForce * 0.28;
          bowStringPullZ = anim.bowHasArrow ? 0.02 + anim.bowDrawForce * 0.56 : 0;
          if (anim.bowStage === 'release') {
            bowLimbFlex = 0;
            bowStringPullZ = 0;
            const relElapsed = anim.bowReleaseProgress * BOW_RELEASE_DURATION_S;
            if (relElapsed < 0.32) {
              bowStringTwang =
                Math.sin(relElapsed * 64.0) * Math.exp(-relElapsed * 12.0) * 0.055 * anim.bowReleaseRecoil;
            }
          }

          // Exact string nock vertex in bodyGroupRef space from Left-Arm FK + solved Bow quaternion
          _bowHandArmQuat.copy(_bowArmTargetQuatL);
          _bowMidPosLocal.set(0, -upperArmLen, 0).applyQuaternion(_bowHandArmQuat).add(_ikShoulderL);
          _bowHandForeQuat.copy(_bowHandArmQuat).multiply(_bowTmpQuat.setFromAxisAngle(_bowForeAxisX, leftForearmTargetX));
          _bowHandTargetL.set(bowRootPosX, bowRootPosY, bowRootPosZ).applyQuaternion(_bowHandForeQuat).add(_bowMidPosLocal);
          _bowPullVertexLocal
            .set(-0.012, 0.052, -0.075 - bowStringPullZ)
            .applyQuaternion(anim.smBowLeftQuat)
            .add(_bowHandTargetL);

          _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);

          if (anim.bowStage === 'nock') {
            // Smooth quiver extraction -> dedicated outside-body wrist/arm flip arcing tip FROM BELOW -> UP -> FORWARD onto bow!
            const nockU = THREE.MathUtils.clamp(anim.bowNockTimer / Math.max(0.05, nockDuration), 0, 1);
            solveBowBodyQuaternion(_bowAimDir, bowCantRad, _bowArrowAimQuat);
            buildArrowFlipQuats(_bowAimDir, _bowArrowAimQuat, _bowChestQuat);

            if (nockU < 0.24) {
              const s = ease5(nockU / 0.24);
              const invS = 1 - s;
              const pAx = -0.44;
              const pAy = targetShoulderRY - 0.12;
              const pAz = 0.12;
              const pBx = -0.48;
              const pBy = targetShoulderRY + 0.10;
              const pBz = -0.02;
              _bowHandTargetR.set(
                invS * invS * pAx + 2 * invS * s * pBx + s * s * _bowQuiverMouth.x,
                invS * invS * pAy + 2 * invS * s * pBy + s * s * _bowQuiverMouth.y,
                invS * invS * pAz + 2 * invS * s * pBz + s * s * _bowQuiverMouth.z
              );
              bowRightHandArrowVisible = false;
              if (s < 0.45) {
                _bowScratchPoleR.copy(_bowHandoffPoleR).lerp(_bowSideUpPoleR, s / 0.45).normalize();
              } else {
                _bowScratchPoleR.copy(_bowSideUpPoleR).lerp(_bowQuiverPoleR, (s - 0.45) / 0.55).normalize();
              }
            } else if (nockU < 0.44) {
              const s = ease5((nockU - 0.24) / 0.20);
              _bowHandTargetR.copy(_bowQuiverMouth).lerp(_bowQuiverApex, s);
              bowRightHandArrowVisible = true;
              _bowArrowTargetQuat.copy(_bowArrowQuiverQuat);
              _bowScratchPoleR.copy(_bowQuiverPoleR);
            } else {
              const tArc = ease5((nockU - 0.44) / 0.56);
              _bowWp1.set(-0.62, targetShoulderRY + 0.12, 0.04);
              _bowWp2.set(-0.34, targetShoulderRY - 0.04, 0.38);
              sampleCatmullRomVec3(_bowQuiverApex, _bowWp1, _bowWp2, _bowPullVertexLocal, tArc, _bowHandTargetR);
              slerpChain4Quat(
                _bowArrowQuiverQuat,
                _bowArrowFlipMidQuat,
                _bowArrowFlipUpQuat,
                _bowArrowAimQuat,
                tArc,
                _bowArrowTargetQuat
              );
              bowRightHandArrowVisible = nockU < 0.96;
              bowNockedArrowVisible = nockU >= 0.96;
              if (tArc < 0.48) {
                _bowScratchPoleR.copy(_bowQuiverPoleR).lerp(_bowNockArcPoleR, tArc / 0.48).normalize();
              } else {
                _bowScratchPoleR.copy(_bowNockArcPoleR).lerp(_bowAimPoleR, (tArc - 0.48) / 0.52).normalize();
              }
            }

            if (bowRightHandArrowVisible) {
              if (!wasArrowVis) {
                anim.smBowArrowQuat.copy(_bowArrowTargetQuat);
              } else {
                anim.smBowArrowQuat.slerp(_bowArrowTargetQuat, Math.min(1, delta * 22.0));
              }
            }

            const bowForearmR = solveTwoBoneArmIKQuat(
              _ikShoulderR,
              _bowHandTargetR,
              _bowScratchPoleR,
              upperArmLen,
              lowerArmLen,
              _ikQuatOutR
            );
            _armBaseQuatR.setFromEuler(_bowArmSyncEuler.set(rightArmTargetX, rightArmTargetY, rightArmTargetZ, 'XYZ'));
            _bowArmTargetQuatR.copy(_armBaseQuatR).slerp(_ikQuatOutR, bwStance);
            bowUseQuatR = true;
            rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, bowForearmR, bwStance);
          } else if (anim.bowStage === 'return_arrow') {
            // EXIT AIM: Reverse the dedicated outside-body arc smoothly & slide straight down into Quiver
            const retU = THREE.MathUtils.clamp(anim.bowReturnProgress, 0, 1);
            solveBowBodyQuaternion(_bowAimDir, bowCantRad, _bowArrowAimQuat);
            buildArrowFlipQuats(_bowAimDir, _bowArrowAimQuat, _bowChestQuat);

            if (retU < 0.56) {
              const tArc = ease5(retU / 0.56);
              _bowWp2.set(-0.34, targetShoulderRY - 0.04, 0.38);
              _bowWp1.set(-0.62, targetShoulderRY + 0.12, 0.04);
              sampleCatmullRomVec3(_bowPullVertexLocal, _bowWp2, _bowWp1, _bowQuiverApex, tArc, _bowHandTargetR);
              slerpChain4Quat(
                _bowArrowAimQuat,
                _bowArrowFlipUpQuat,
                _bowArrowFlipMidQuat,
                _bowArrowQuiverQuat,
                tArc,
                _bowArrowTargetQuat
              );
              bowRightHandArrowVisible = true;
              if (tArc < 0.52) {
                _bowScratchPoleR.copy(_bowAimPoleR).lerp(_bowNockArcPoleR, tArc / 0.52).normalize();
              } else {
                _bowScratchPoleR.copy(_bowNockArcPoleR).lerp(_bowQuiverPoleR, (tArc - 0.52) / 0.48).normalize();
              }
            } else if (retU < 0.78) {
              const s = ease5((retU - 0.56) / 0.22);
              _bowHandTargetR.copy(_bowQuiverApex).lerp(_bowQuiverMouth, s);
              bowRightHandArrowVisible = true;
              _bowArrowTargetQuat.copy(_bowArrowQuiverQuat);
              _bowScratchPoleR.copy(_bowQuiverPoleR);
            } else {
              const s = ease5((retU - 0.78) / 0.22);
              bowRightHandArrowVisible = false;
              const invS = 1 - s;
              const pBx = -0.48;
              const pBy = targetShoulderRY + 0.10;
              const pBz = -0.02;
              const pCx = targetShoulderRX - 0.10;
              const pCy = targetShoulderRY - 0.56;
              const pCz = targetShoulderRZ + 0.06;
              _bowHandTargetR.set(
                invS * invS * _bowQuiverMouth.x + 2 * invS * s * pBx + s * s * pCx,
                invS * invS * _bowQuiverMouth.y + 2 * invS * s * pBy + s * s * pCy,
                invS * invS * _bowQuiverMouth.z + 2 * invS * s * pBz + s * s * pCz
              );
              if (s < 0.55) {
                _bowScratchPoleR.copy(_bowQuiverPoleR).lerp(_bowSideUpPoleR, s / 0.55).normalize();
              } else {
                _bowScratchPoleR.copy(_bowSideUpPoleR).lerp(_bowHandoffPoleR, (s - 0.55) / 0.45).normalize();
              }
            }

            if (bowRightHandArrowVisible) {
              if (!wasArrowVis) {
                anim.smBowArrowQuat.copy(_bowArrowTargetQuat);
              } else {
                anim.smBowArrowQuat.slerp(_bowArrowTargetQuat, Math.min(1, delta * 22.0));
              }
            }

            const bowForearmR = solveTwoBoneArmIKQuat(
              _ikShoulderR,
              _bowHandTargetR,
              _bowScratchPoleR,
              upperArmLen,
              lowerArmLen,
              _ikQuatOutR
            );
            const retBlendOut =
              retU >= 0.78 ? (1 - ease5((retU - 0.78) / 0.22) * 0.45) * bwStance : bwStance;
            _armBaseQuatR.setFromEuler(_bowArmSyncEuler.set(rightArmTargetX, rightArmTargetY, rightArmTargetZ, 'XYZ'));
            _bowArmTargetQuatR.copy(_armBaseQuatR).slerp(_ikQuatOutR, retBlendOut);
            bowUseQuatR = true;
            rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, bowForearmR, retBlendOut);
          } else if (anim.bowStage === 'release') {
            // POST-SHOT FREEZE (1.0s): Right hand snaps cleanly off string & freezes drawn follow-through pose in front of chest
            if (!anim.bowReleaseFreezeCaptured) {
              const drawnPullZ = 0.02 + Math.max(0.18, anim.bowReleaseRecoil) * 0.56;
              anim.bowReleaseFrozenPos
                .set(-0.012, 0.052, -0.075 - drawnPullZ)
                .applyQuaternion(anim.smBowLeftQuat)
                .add(_bowHandTargetL)
                .addScaledVector(_bowAimDir, -0.075)
                .addScaledVector(_bowWorldUp, 0.022);
              anim.bowReleaseFrozenPos.x += chestFrontX * 0.035;
              anim.bowReleaseFrozenPos.z += chestFrontZ * 0.035;
              anim.bowReleaseFreezeCaptured = true;
            }
            const relOpenU = THREE.MathUtils.clamp(anim.bowReleaseProgress / 0.14, 0, 1);
            _bowHandTargetR
              .copy(_bowPullVertexLocal)
              .lerp(anim.bowReleaseFrozenPos, ease5(relOpenU));
            const bowForearmR = solveTwoBoneArmIKQuat(
              _ikShoulderR,
              _bowHandTargetR,
              _bowAimPoleR,
              upperArmLen,
              lowerArmLen,
              _ikQuatOutR
            );
            _armBaseQuatR.setFromEuler(_bowArmSyncEuler.set(rightArmTargetX, rightArmTargetY, rightArmTargetZ, 'XYZ'));
            _bowArmTargetQuatR.copy(_armBaseQuatR).slerp(_ikQuatOutR, bwStance);
            bowUseQuatR = true;
            rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, bowForearmR, bwStance);
          } else if (
            anim.bowStage === 'draw' ||
            anim.bowStage === 'hold' ||
            (anim.bowStage === 'ready' && anim.bowHasArrow)
          ) {
            // Arrow is nocked on string; Right arm adapts cleanly to the draw while staying strictly in front of chest
            bowNockedArrowVisible = anim.bowHasArrow;
            _bowHandTargetR.copy(_bowPullVertexLocal);
            _bowHandTargetR.y += holdTremor * 0.7;

            const rDx = _bowHandTargetR.x - _ikShoulderR.x;
            const rDy = _bowHandTargetR.y - _ikShoulderR.y;
            const rDz = _bowHandTargetR.z - _ikShoulderR.z;
            const rDist = Math.sqrt(rDx * rDx + rDy * rDy + rDz * rDz);
            const maxBowRightReach = (upperArmLen + lowerArmLen) * 0.945;
            if (rDist > maxBowRightReach && rDist > 1e-4) {
              const sReach = maxBowRightReach / rDist;
              _bowHandTargetR.set(
                _ikShoulderR.x + rDx * sReach,
                _ikShoulderR.y + rDy * sReach,
                _ikShoulderR.z + rDz * sReach
              );
            }
            const rFrontDot =
              (_bowHandTargetR.x - chestMidX) * chestFrontX +
              (_bowHandTargetR.z - chestMidZ) * chestFrontZ;
            const minBowFrontDot = 0.17 * aimW;
            if (rFrontDot < minBowFrontDot) {
              const pushFront = minBowFrontDot - rFrontDot;
              _bowHandTargetR.x += chestFrontX * pushFront;
              _bowHandTargetR.z += chestFrontZ * pushFront;
            }

            const bowForearmR = solveTwoBoneArmIKQuat(
              _ikShoulderR,
              _bowHandTargetR,
              _bowAimPoleR,
              upperArmLen,
              lowerArmLen,
              _ikQuatOutR
            );
            _armBaseQuatR.setFromEuler(_bowArmSyncEuler.set(rightArmTargetX, rightArmTargetY, rightArmTargetZ, 'XYZ'));
            _bowArmTargetQuatR.copy(_armBaseQuatR).slerp(_ikQuatOutR, bwStance);
            bowUseQuatR = true;
            rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, bowForearmR, bwStance);
          } else {
            // Relaxed holding bow in left hand (after exiting aim or when quiver empty)
            const relaxBreathR = Math.sin(elapsed * 2.1 + 0.6) * 0.012 * (1 - anim.moveLerp);
            _armBaseQuatR.setFromEuler(_bowArmSyncEuler.set(rightArmTargetX, rightArmTargetY, rightArmTargetZ, 'XYZ'));
            _bowTmpQuat.setFromEuler(_bowEuler.set(0.04 + relaxBreathR, 0.0, -0.10, 'XYZ'));
            _bowArmTargetQuatR.copy(_armBaseQuatR).slerp(_bowTmpQuat, bwStance * 0.65);
            bowUseQuatR = true;
            rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, -0.20, bwStance * 0.65);
          }

          // Planted Stationary Archer Split-Foot Stance (yields automatically to dynamic turnStepW when rotating camera!)
          const bowLegW =
            aimW *
            (1 - anim.moveLerp * 0.92) *
            (1 - anim.turnBlend * 0.92) *
            (1 - anim.jumpLerp * 0.90) *
            (1 - anim.crouchLerp * 0.70);
          if (bowLegW > 0.01) {
            const segLen = 0.375 * legLenScale;
            const maxSpan = 1.965 * segLen;
            const bAnchorXL = THREE.MathUtils.lerp(hipX, 0.14, bowLegW);
            const bAnchorZL = THREE.MathUtils.lerp(0, 0.22 * legLenScale, bowLegW);
            const bAnchorXR = THREE.MathUtils.lerp(-hipX, -0.18, bowLegW);
            const bAnchorZR = THREE.MathUtils.lerp(0, -0.22 * legLenScale, bowLegW);

            _legBodyQuat.setFromEuler(_legEuler.set(targetBodyRotX, targetBodyRotY, targetBodyRotZ, 'XYZ'));
            _legHipOffL.set(hipX, -0.375, 0).applyQuaternion(_legBodyQuat);
            _legHipOffR.set(-hipX, -0.375, 0).applyQuaternion(_legBodyQuat);

            const dxL = bAnchorXL - _legHipOffL.x;
            const dzL = bAnchorZL - (targetBodyZ + _legHipOffL.z);
            const dxR = bAnchorXR - _legHipOffR.x;
            const dzR = bAnchorZR - (targetBodyZ + _legHipOffR.z);

            const maxHipYL = Math.sqrt(Math.max(0.04, maxSpan * maxSpan - (dxL * dxL + dzL * dzL)));
            const maxHipYR = Math.sqrt(Math.max(0.04, maxSpan * maxSpan - (dxR * dxR + dzR * dzR)));
            const baseArcherBodyY = targetBodyY - 0.036 * legLenScale * bowLegW;
            const dropClamp = Math.max(0, baseArcherBodyY + _legHipOffL.y - maxHipYL, baseArcherBodyY + _legHipOffR.y - maxHipYR);
            const solvedArcherY = baseArcherBodyY - dropClamp;
            targetBodyY = THREE.MathUtils.lerp(targetBodyY, solvedArcherY, bowLegW);

            _legInvBodyQuat.copy(_legBodyQuat).invert();

            _legToFoot.set(dxL, -(solvedArcherY + _legHipOffL.y), dzL).applyQuaternion(_legInvBodyQuat);
            const dL = Math.min(1.975 * segLen, Math.hypot(_legToFoot.x, _legToFoot.y, _legToFoot.z));
            const kL = 2 * Math.acos(THREE.MathUtils.clamp(dL / (2 * segLen), 0.18, 0.996));
            const cLegYL = THREE.MathUtils.clamp(0.18 - targetBodyRotY * 0.72, -0.25, 0.72);
            const pyL = -segLen * (1 + Math.cos(kL));
            const pzL = -segLen * Math.sin(kL);
            const sinZ_L = THREE.MathUtils.clamp((_legToFoot.x - pzL * Math.sin(cLegYL)) / Math.max(0.05, -pyL * Math.cos(cLegYL)), -0.88, 0.88);
            const cLegZL = Math.asin(sinZ_L);
            const cThighL = Math.atan2(_legToFoot.z, _legToFoot.y) - Math.atan2(-(-pyL * sinZ_L) * Math.sin(cLegYL) + pzL * Math.cos(cLegYL), pyL * Math.cos(cLegZL));
            const normThighL = Math.atan2(Math.sin(cThighL), Math.cos(cThighL));

            _legToFoot.set(dxR, -(solvedArcherY + _legHipOffR.y), dzR).applyQuaternion(_legInvBodyQuat);
            const dR = Math.min(1.975 * segLen, Math.hypot(_legToFoot.x, _legToFoot.y, _legToFoot.z));
            const kR = 2 * Math.acos(THREE.MathUtils.clamp(dR / (2 * segLen), 0.18, 0.996));
            const cLegYR = THREE.MathUtils.clamp(-0.36 - targetBodyRotY * 0.72, -0.45, 0.45);
            const pyR = -segLen * (1 + Math.cos(kR));
            const pzR = -segLen * Math.sin(kR);
            const sinZ_R = THREE.MathUtils.clamp((_legToFoot.x - pzR * Math.sin(cLegYR)) / Math.max(0.05, -pyR * Math.cos(cLegYR)), -0.88, 0.88);
            const cLegZR = Math.asin(sinZ_R);
            const cThighR = Math.atan2(_legToFoot.z, _legToFoot.y) - Math.atan2(-(-pyR * sinZ_R) * Math.sin(cLegYR) + pzR * Math.cos(cLegYR), pyR * Math.cos(cLegZR));
            const normThighR = Math.atan2(Math.sin(cThighR), Math.cos(cThighR));

            targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, normThighL, bowLegW);
            targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, kL, bowLegW);
            targetLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, -targetBodyRotX - normThighL - kL, bowLegW);
            targetLeftLegY = THREE.MathUtils.lerp(targetLeftLegY, cLegYL, bowLegW);
            targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, cLegZL, bowLegW);

            targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, normThighR, bowLegW);
            targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, kR, bowLegW);
            targetRightFootX = THREE.MathUtils.lerp(targetRightFootX, -targetBodyRotX - normThighR - kR, bowLegW);
            targetRightLegY = THREE.MathUtils.lerp(targetRightLegY, cLegYR, bowLegW);
            targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, cLegZR, bowLegW);
          }
        }
      }
    }

    // Unbreakable stowed-bow invariant: if bow is equipped with quiver and not in either hand, ALWAYS show it mounted on the quiver
    if (
      shouldShowStowedBowOnBack({
        hasQuiverBow,
        bowInLeftHandVisible: bowMeshVisible,
        bowInRightHandVisible: bowRightMeshVisible,
      })
    ) {
      bowQuiverMountVisible = true;
    }

    // 2.8. Controlled 4-Block Balance Arms & Desperate Belly-Down High-Fall Flail
    if (cfW > 0.005 && !anim.isSwinging && anim.shieldBlockBlend < 0.25) {
      const cfArmW = cfW * (1 - anim.shieldBlockBlend) * locomotionW;
      const swayF = Math.sin(elapsed * 3.8) * 0.045;
      leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, -0.32 + swayF, cfArmW);
      leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, -0.14, cfArmW);
      leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, 0.36, cfArmW);
      leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, -0.62, cfArmW);
      if (activeToolId <= 0) {
        rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, -0.32 - swayF, cfArmW);
        rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, 0.14, cfArmW);
        rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, -0.36, cfArmW);
        rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, -0.62, cfArmW);
      }
    }

    const dfW =
      anim.desperateFallLerp *
      (1 - waterPoseW) *
      (1 - anim.dodgeBlend) *
      (1 - anim.counterAttackBlend) *
      (activeFinisherRole === 'none' ? 1 : 0) *
      (isRagdollActive ? 0 : 1) *
      locomotionW;
    if (dfW > 0.005) {
      const fp = anim.fallFlailPhase;
      const dfBodyY = 0.90 * legLenScale + Math.sin(fp * 1.35) * 0.028;
      const dfBodyRotX = 1.52 + Math.sin(fp * 0.72) * 0.07; // Belly-down toward ground
      const dfBodyRotY = Math.cos(fp * 0.68) * 0.12;
      const dfBodyRotZ = Math.sin(fp * 0.85) * 0.14;
      const dfChestRotX = -0.16 + Math.cos(fp * 1.1) * 0.08;
      const dfChestRotY = Math.sin(fp * 0.95) * 0.24;
      const dfHeadRotX = -0.78 + Math.sin(fp * 1.4) * 0.09; // Crane head up/forward to see rushing ground
      const dfHeadRotY = Math.sin(fp * 0.78) * 0.20;
      const dfHeadRotZ = Math.cos(fp * 0.92) * 0.10;

      const dfArmLX = -1.78 + Math.sin(fp) * 0.54;
      const dfArmRX = -1.78 + Math.sin(fp + 2.25) * 0.54;
      const dfArmLZ = 0.78 + Math.cos(fp * 1.15) * 0.34;
      const dfArmRZ = -(0.78 + Math.cos(fp * 1.15 + 1.8) * 0.34);
      const dfArmLY = Math.sin(fp * 0.9) * 0.26;
      const dfArmRY = -Math.sin(fp * 0.9 + 1.4) * 0.26;
      const dfForearmLX = -0.68 - Math.cos(fp * 1.2) * 0.36;
      const dfForearmRX = -0.68 - Math.cos(fp * 1.2 + 2.1) * 0.36;

      const dfThighLX = 0.14 + Math.sin(fp * 1.25) * 0.34;
      const dfThighRX = 0.14 - Math.sin(fp * 1.25 + 0.35) * 0.34;
      const dfKneeLX = 0.56 + Math.max(0, Math.cos(fp * 1.25)) * 0.52;
      const dfKneeRX = 0.56 + Math.max(0, -Math.cos(fp * 1.25 + 0.35)) * 0.52;
      const dfFootLX = 0.42 + Math.sin(fp * 1.25 - 0.6) * 0.26;
      const dfFootRX = 0.42 - Math.sin(fp * 1.25 - 0.2) * 0.26;

      targetBodyX = THREE.MathUtils.lerp(targetBodyX, 0, dfW);
      targetBodyY = THREE.MathUtils.lerp(targetBodyY, dfBodyY, dfW);
      targetBodyZ = THREE.MathUtils.lerp(targetBodyZ, 0.04, dfW);
      targetBodyRotX = THREE.MathUtils.lerp(targetBodyRotX, dfBodyRotX, dfW);
      targetBodyRotY = THREE.MathUtils.lerp(targetBodyRotY, dfBodyRotY, dfW);
      targetBodyRotZ = THREE.MathUtils.lerp(targetBodyRotZ, dfBodyRotZ, dfW);
      targetChestRotX = THREE.MathUtils.lerp(targetChestRotX, dfChestRotX, dfW);
      targetChestRotY = THREE.MathUtils.lerp(targetChestRotY, dfChestRotY, dfW);
      targetHeadRotX = THREE.MathUtils.lerp(targetHeadRotX, dfHeadRotX, dfW);
      targetHeadRotY = THREE.MathUtils.lerp(targetHeadRotY, dfHeadRotY, dfW);
      targetHeadRotZ = THREE.MathUtils.lerp(targetHeadRotZ, dfHeadRotZ, dfW);

      leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, dfArmLX, dfW);
      leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, dfArmLY, dfW);
      leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, dfArmLZ, dfW);
      leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, dfForearmLX, dfW);
      rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, dfArmRX, dfW);
      rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, dfArmRY, dfW);
      rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, dfArmRZ, dfW);
      rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, dfForearmRX, dfW);

      targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, dfThighLX, dfW);
      targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, dfKneeLX, dfW);
      targetLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, dfFootLX, dfW);
      targetLeftLegY = THREE.MathUtils.lerp(targetLeftLegY, 0.06, dfW);
      targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, 0.14, dfW);

      targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, dfThighRX, dfW);
      targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, dfKneeRX, dfW);
      targetRightFootX = THREE.MathUtils.lerp(targetRightFootX, dfFootRX, dfW);
      targetRightLegY = THREE.MathUtils.lerp(targetRightLegY, -0.06, dfW);
      targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, -0.14, dfW);
    }

    // 3. Blend Mounted Horse Riding Pose (smoothly blended instead of abrupt early return)
    if (mountW > 0.002) {
      let mBodyY = 0.74 * legLenScale + breathLift;
      let mBodyZ = 0.02;
      let mBodyRotX = 0.07;
      let mBodyRotY = 0;
      let mBodyRotZ = 0;
      let mThighLX = -0.58, mLegLZ = 0.38, mLegLY = 0.14;
      let mThighRX = -0.58, mLegRZ = -0.38, mLegRY = -0.14;
      let mArmLX = -0.78, mArmLY = -0.18, mArmLZ = 0.12;
      let mArmRX = -0.78, mArmRY = 0.18, mArmRZ = -0.12;
      let mKnee = 0.72;

      if (mountTrans > 0 && mountTrans < 1) {
        if (mountTrans < 0.36) {
          const p1 = Math.sin((mountTrans / 0.36) * (Math.PI * 0.5));
          mThighLX = THREE.MathUtils.lerp(0, -1.25, p1);
          mLegLZ = THREE.MathUtils.lerp(0, 0.24, p1);
          mThighRX = THREE.MathUtils.lerp(0, 0.38, p1);
          mArmLX = THREE.MathUtils.lerp(0, -1.18, p1);
          mArmRX = THREE.MathUtils.lerp(0, -1.26, p1);
          mBodyRotX = THREE.MathUtils.lerp(0, 0.36, p1);
          mBodyRotY = THREE.MathUtils.lerp(0, -0.35, p1);
          mBodyY = 0.76 * legLenScale + p1 * 0.14;
        } else if (mountTrans < 0.78) {
          const p2 = (mountTrans - 0.36) / 0.42;
          const swingArc = Math.sin(p2 * Math.PI);
          mThighLX = THREE.MathUtils.lerp(-1.25, -0.58, p2);
          mLegLZ = THREE.MathUtils.lerp(0.24, 0.38, p2);
          mThighRX = THREE.MathUtils.lerp(0.38, -0.58, p2) - swingArc * 0.65;
          mLegRZ = -swingArc * 1.15 - p2 * 0.38;
          mArmLX = THREE.MathUtils.lerp(-1.18, -0.82, p2);
          mArmRX = THREE.MathUtils.lerp(-1.26, -0.82, p2);
          mBodyRotX = THREE.MathUtils.lerp(0.36, 0.12, p2) + swingArc * 0.16;
          mBodyRotY = THREE.MathUtils.lerp(-0.35, 0, p2);
          mBodyY = 0.76 * legLenScale + (1 - p2) * 0.14 + swingArc * 0.22;
        } else {
          const p3 = (mountTrans - 0.78) / 0.22;
          const settleDip = Math.sin(p3 * Math.PI) * -0.06;
          mBodyRotX = 0.08 - settleDip * 0.5;
          mBodyY = 0.76 * legLenScale + settleDip;
        }
        mLegLY = 0.12;
        mLegRY = -0.12;
        mArmLY = -0.16;
        mArmRY = 0.16;
        mArmLZ = 0.10;
        mArmRZ = -0.10;
      } else {
        const gaitRhythm = Math.sin(horseWalkPhase);
        const gaitBounce = Math.cos(horseWalkPhase * 2) * 0.028 * (0.25 + horseGallop * 0.75);
        mBodyY = 0.74 * legLenScale + gaitBounce + breathLift;
        mBodyRotX = 0.07 + horseGallop * 0.18 - horseRear * 0.28;
        mBodyRotZ = gaitRhythm * 0.022 * horseGallop;
        mThighLX = -0.58 + gaitRhythm * 0.06 * horseGallop;
        mThighRX = -0.58 - gaitRhythm * 0.06 * horseGallop;
        mArmLX = -0.78 + gaitRhythm * 0.07 * (0.3 + horseGallop * 0.7);
        const swingSin = anim.isSwinging ? Math.sin(Math.sqrt(anim.swingProgress) * Math.PI) : 0;
        if (pettingProg > 0.001) {
          const strokeWave = Math.sin(pettingProg * Math.PI * 3.0);
          mArmRX = -1.15 + strokeWave * 0.22;
          mArmRY = 0.18 + strokeWave * 0.15;
          mArmRZ = -0.10;
        } else {
          mArmRX = -0.78 - gaitRhythm * 0.07 * (0.3 + horseGallop * 0.7) - swingSin * 1.15;
          mArmRY = 0.18 - swingSin * 0.3;
          mArmRZ = -0.12;
        }
      }

      targetBodyY = THREE.MathUtils.lerp(targetBodyY, mBodyY, mountW);
      targetBodyZ = THREE.MathUtils.lerp(targetBodyZ, mBodyZ, mountW);
      targetBodyRotX = THREE.MathUtils.lerp(targetBodyRotX, mBodyRotX, mountW);
      targetBodyRotY = THREE.MathUtils.lerp(targetBodyRotY, mBodyRotY, mountW);
      targetBodyRotZ = THREE.MathUtils.lerp(targetBodyRotZ, mBodyRotZ, mountW);
      targetChestRotX = THREE.MathUtils.lerp(targetChestRotX, ageSpineCurve, mountW);
      targetChestRotY = THREE.MathUtils.lerp(targetChestRotY, 0, mountW);
      targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, mThighLX, mountW);
      targetLeftLegY = THREE.MathUtils.lerp(targetLeftLegY, mLegLY, mountW);
      targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, mLegLZ, mountW);
      targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, mKnee, mountW);
      targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, mThighRX, mountW);
      targetRightLegY = THREE.MathUtils.lerp(targetRightLegY, mLegRY, mountW);
      targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, mLegRZ, mountW);
      targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, mKnee, mountW);
      targetLegPosZ = THREE.MathUtils.lerp(targetLegPosZ, 0.08, mountW);
      leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, mArmLX, mountW);
      leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, mArmLY, mountW);
      leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, mArmLZ, mountW);
      rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, mArmRX, mountW);
      rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, mArmRY, mountW);
      rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, mArmRZ, mountW);
      targetShoulderLX = THREE.MathUtils.lerp(targetShoulderLX, shoulderX, mountW);
      targetShoulderLY = THREE.MathUtils.lerp(targetShoulderLY, shoulderAgeY, mountW);
      targetShoulderLZ = THREE.MathUtils.lerp(targetShoulderLZ, shoulderAgeZ, mountW);
      targetShoulderRX = THREE.MathUtils.lerp(targetShoulderRX, -shoulderX, mountW);
      targetShoulderRY = THREE.MathUtils.lerp(targetShoulderRY, shoulderAgeY, mountW);
      targetShoulderRZ = THREE.MathUtils.lerp(targetShoulderRZ, shoulderAgeZ, mountW);
    }

    // 4. Blend Chair Seated Pose (smoothly blended with zero snap)
    if (seatW > 0.002) {
      const swingSin = anim.isSwinging ? Math.sin(Math.sqrt(anim.swingProgress) * Math.PI) : 0;
      targetBodyY = THREE.MathUtils.lerp(targetBodyY, 0.66 * legLenScale + breathLift, seatW);
      targetBodyZ = THREE.MathUtils.lerp(targetBodyZ, -0.02, seatW);
      targetBodyRotX = THREE.MathUtils.lerp(targetBodyRotX, -0.04, seatW);
      targetBodyRotY = THREE.MathUtils.lerp(targetBodyRotY, 0, seatW);
      targetBodyRotZ = THREE.MathUtils.lerp(targetBodyRotZ, 0, seatW);
      targetChestRotX = THREE.MathUtils.lerp(targetChestRotX, ageSpineCurve, seatW);
      targetChestRotY = THREE.MathUtils.lerp(targetChestRotY, 0, seatW);
      targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, -1.44, seatW);
      targetLeftLegY = THREE.MathUtils.lerp(targetLeftLegY, 0.08, seatW);
      targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, 0.04, seatW);
      targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, 1.44, seatW);
      targetLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, 0, seatW);
      targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, -1.44, seatW);
      targetRightLegY = THREE.MathUtils.lerp(targetRightLegY, -0.08, seatW);
      targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, -0.04, seatW);
      targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, 1.44, seatW);
      targetRightFootX = THREE.MathUtils.lerp(targetRightFootX, 0, seatW);
      targetLegPosZ = THREE.MathUtils.lerp(targetLegPosZ, 0.14, seatW);
      leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, -0.54, seatW);
      leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, -0.16, seatW);
      leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, 0.10, seatW);
      leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, -0.35, seatW);
      rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, -0.54 - swingSin * 1.1, seatW);
      rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, 0.16 - swingSin * 0.25, seatW);
      rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, -0.10, seatW);
      rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, -0.35, seatW);
    }

    // 4.5. Separated 4-Direction Stamina Dodges (Left, Right, Back, Front Slip) & 4-Direction 360° Rolls
    if (anim.dodgeBlend > 0.004 && anim.dodgeType !== 'none') {
      const dw = anim.dodgeBlend;
      const du = THREE.MathUtils.clamp(t?.dodgeProgress ?? 0, 0, 1);
      const dArc = Math.sin(du * Math.PI);
      const dLaunch = du < 0.24 ? smooth01(du / 0.24) : 1 - smooth01((du - 0.24) / 0.76);
      const crouchAwareY = standingBodyY - crouchDropY * 0.82;
      const dCrouchKnee = 0.28 * anim.crouchLerp;
      const dCrouchThigh = -0.18 * anim.crouchLerp;

      let dBodyY = targetBodyY;
      let dBodyZ = targetBodyZ;
      let dBodyRotX = targetBodyRotX;
      let dBodyRotY = targetBodyRotY;
      let dBodyRotZ = targetBodyRotZ;
      let dChestRotX = targetChestRotX;
      let dChestRotY = targetChestRotY;
      let dHeadRotX = targetHeadRotX;
      let dHeadRotY = targetHeadRotY;
      let dHeadRotZ = targetHeadRotZ;
      let dArmLX = leftArmTargetX, dArmLY = leftArmTargetY, dArmLZ = leftArmTargetZ, dForearmL = leftForearmTargetX;
      let dArmRX = rightArmTargetX, dArmRY = rightArmTargetY, dArmRZ = rightArmTargetZ, dForearmR = rightForearmTargetX;
      let dThighLX = targetLeftThighX, dKneeL = targetLeftKneeX, dFootL = targetLeftFootX, dLegLY = targetLeftLegY, dLegLZ = targetLeftLegZ;
      let dThighRX = targetRightThighX, dKneeR = targetRightKneeX, dFootR = targetRightFootX, dLegRY = targetRightLegY, dLegRZ = targetRightLegZ;

      if (anim.dodgeType === 'left') {
        // Explosive Sidestep Left (+X): right push-off, compact torso bank, knees loaded
        dBodyY = crouchAwareY - 0.145 * dArc * legLenScale;
        dBodyRotX = 0.14 * dArc + 0.08 * anim.crouchLerp;
        dBodyRotY = 0.18 * dArc;
        dBodyRotZ = -0.22 * dArc;
        dChestRotX = 0.12 * dArc;
        dChestRotY = 0.24 * dArc;
        dHeadRotX = lookPitch - 0.12 * dArc;
        dHeadRotY = headLookYaw - 0.36 * dArc;
        dHeadRotZ = 0.18 * dArc;

        dThighLX = -0.54 * dArc + dCrouchThigh;
        dKneeL = 0.78 * dArc + dCrouchKnee;
        dFootL = -0.24 * dArc;
        dLegLY = 0.16 * dArc;
        dLegLZ = 0.18 * dArc;

        dThighRX = 0.22 * dArc + dCrouchThigh;
        dKneeR = 0.36 * dArc + dCrouchKnee;
        dFootR = -0.45 * dArc;
        dLegRY = -0.12 * dArc;
        dLegRZ = -0.42 * dLaunch;

        dArmLX = -0.96; dArmLY = -0.34; dArmLZ = 0.32; dForearmL = -1.32;
        dArmRX = -0.74; dArmRY = 0.32; dArmRZ = -0.26; dForearmR = -1.16;
      } else if (anim.dodgeType === 'right') {
        // Explosive Sidestep Right (-X): left push-off, compact torso bank, right guard lock
        dBodyY = crouchAwareY - 0.145 * dArc * legLenScale;
        dBodyRotX = 0.14 * dArc + 0.08 * anim.crouchLerp;
        dBodyRotY = -0.18 * dArc;
        dBodyRotZ = 0.22 * dArc;
        dChestRotX = 0.12 * dArc;
        dChestRotY = -0.24 * dArc;
        dHeadRotX = lookPitch - 0.12 * dArc;
        dHeadRotY = headLookYaw + 0.36 * dArc;
        dHeadRotZ = -0.18 * dArc;

        dThighRX = -0.54 * dArc + dCrouchThigh;
        dKneeR = 0.78 * dArc + dCrouchKnee;
        dFootR = -0.24 * dArc;
        dLegRY = -0.16 * dArc;
        dLegRZ = -0.18 * dArc;

        dThighLX = 0.22 * dArc + dCrouchThigh;
        dKneeL = 0.36 * dArc + dCrouchKnee;
        dFootL = -0.45 * dArc;
        dLegLY = 0.12 * dArc;
        dLegLZ = 0.42 * dLaunch;

        dArmLX = -0.74; dArmLY = -0.32; dArmLZ = 0.26; dForearmL = -1.16;
        dArmRX = -0.96; dArmRY = 0.34; dArmRZ = -0.32; dForearmR = -1.32;
      } else if (anim.dodgeType === 'back') {
        // 3-Phase Back Dodge: (1) Recoil Coil Backward -> (2) Explosive Leg Drive Impulse Backward -> (3) Touchdown & Body Stabilization
        if (du < 0.24) {
          const p1 = ease5(du / 0.24);
          dBodyY = crouchAwareY - 0.175 * p1 * legLenScale;
          dBodyZ = -0.055 * p1;
          dBodyRotX = -0.25 * p1 + 0.06 * anim.crouchLerp;
          dBodyRotY = -0.10 * p1;
          dBodyRotZ = 0.03 * p1;
          dChestRotX = -0.14 * p1;
          dChestRotY = -0.10 * p1;
          dHeadRotX = lookPitch + 0.20 * p1;
          dHeadRotY = headLookYaw + 0.16 * p1;

          dThighLX = -0.56 * p1 + dCrouchThigh;
          dKneeL = 0.96 * p1 + dCrouchKnee;
          dFootL = -0.34 * p1;
          dThighRX = -0.38 * p1 + dCrouchThigh;
          dKneeR = 0.78 * p1 + dCrouchKnee;
          dFootR = -0.36 * p1;

          dArmLX = -0.68; dArmLY = -0.22; dArmLZ = 0.26; dForearmL = -1.36;
          dArmRX = -0.54; dArmRY = 0.20; dArmRZ = -0.22; dForearmR = -1.22;
        } else if (du < 0.70) {
          const p2 = (du - 0.24) / 0.46;
          const liftFade = 1 - ease5(Math.min(1, p2 * 1.9));
          const flightArc = Math.sin(p2 * Math.PI);
          const pushSnap = Math.sin(Math.min(1, p2 / 0.45) * Math.PI * 0.5);
          const legPrep = p2 >= 0.42 ? smooth01((p2 - 0.42) / 0.58) : 0;

          dBodyY = crouchAwareY + (-0.175 * liftFade + 0.088 * flightArc) * legLenScale;
          dBodyZ = -0.055 - 0.045 * flightArc;
          dBodyRotX = THREE.MathUtils.lerp(-0.25, -0.30, pushSnap) * (1 - 0.55 * legPrep) + 0.04 * anim.crouchLerp;
          dBodyRotY = -0.10 - 0.06 * flightArc;
          dBodyRotZ = 0.04 * flightArc;
          dChestRotX = THREE.MathUtils.lerp(-0.14, 0.16, smooth01(p2));
          dChestRotY = -0.10 * (1 - legPrep * 0.4);
          dHeadRotX = lookPitch + 0.20 * (1 - p2) - 0.08 * flightArc;
          dHeadRotY = headLookYaw + 0.18 * flightArc;

          // Explosive leg extension pushing body backward, then tucking cleanly under hips for landing
          dThighLX = THREE.MathUtils.lerp(-0.56, -0.12, pushSnap) * (1 - legPrep) - 0.48 * legPrep + dCrouchThigh * 0.5;
          dKneeL = THREE.MathUtils.lerp(0.96, 0.22, pushSnap) * (1 - legPrep) + 0.78 * legPrep + dCrouchKnee * 0.5;
          dFootL = THREE.MathUtils.lerp(-0.34, 0.34, pushSnap) * (1 - legPrep) - 0.26 * legPrep;

          dThighRX = THREE.MathUtils.lerp(-0.38, 0.28, pushSnap) * (1 - legPrep) - 0.22 * legPrep + dCrouchThigh * 0.5;
          dKneeR = THREE.MathUtils.lerp(0.78, 0.24, pushSnap) * (1 - legPrep) + 0.58 * legPrep + dCrouchKnee * 0.5;
          dFootR = THREE.MathUtils.lerp(-0.36, 0.46, pushSnap) * (1 - legPrep) - 0.24 * legPrep;

          dArmLX = -1.04; dArmLY = -0.26; dArmLZ = 0.34; dForearmL = -1.16;
          dArmRX = -0.92; dArmRY = 0.24; dArmRZ = -0.30; dForearmR = -1.04;
        } else {
          const p3 = (du - 0.70) / 0.30;
          const rec = 1 - ease5(p3);
          const landCushion = Math.sin(p3 * Math.PI);

          dBodyY = crouchAwareY - 0.115 * landCushion * legLenScale;
          dBodyZ = -0.055 * rec;
          dBodyRotX = -0.14 * rec + 0.16 * landCushion + 0.06 * anim.crouchLerp;
          dBodyRotY = -0.10 * rec;
          dChestRotX = 0.18 * landCushion;
          dChestRotY = -0.06 * rec;
          dHeadRotX = lookPitch * (1 - rec) - 0.08 * landCushion;
          dHeadRotY = headLookYaw * (1 - rec * 0.4);

          dThighLX = -0.48 * rec - 0.22 * landCushion + dCrouchThigh * rec;
          dKneeL = 0.78 * rec + 0.46 * landCushion + dCrouchKnee * rec;
          dFootL = -0.26 * rec - 0.24 * landCushion;

          dThighRX = -0.22 * rec - 0.14 * landCushion + dCrouchThigh * rec;
          dKneeR = 0.58 * rec + 0.38 * landCushion + dCrouchKnee * rec;
          dFootR = -0.24 * rec - 0.24 * landCushion;

          dArmLX = THREE.MathUtils.lerp(leftArmTargetX, -0.82, rec);
          dArmLY = THREE.MathUtils.lerp(leftArmTargetY, -0.20, rec);
          dArmLZ = THREE.MathUtils.lerp(leftArmTargetZ, 0.28, rec);
          dForearmL = THREE.MathUtils.lerp(leftForearmTargetX, -1.16, rec);
          dArmRX = THREE.MathUtils.lerp(rightArmTargetX, -0.74, rec);
          dArmRY = THREE.MathUtils.lerp(rightArmTargetY, 0.18, rec);
          dArmRZ = THREE.MathUtils.lerp(rightArmTargetZ, -0.24, rec);
          dForearmR = THREE.MathUtils.lerp(rightForearmTargetX, -1.04, rec);
        }
      } else if (anim.dodgeType === 'front') {
        // Dedicated Forward Slip / Low Shoulder Dash (completely distinct from roll):
        // Rapid shoulder-dip forward penetration under enemy high swing, coiled knees ready to spring or counter
        const dipCurve = du < 0.22 ? smooth01(du / 0.22) : du < 0.68 ? 1.0 : 1.0 - smooth01((du - 0.68) / 0.32);
        const springDrive = Math.sin(Math.min(1, du / 0.85) * Math.PI);
        dBodyY = crouchAwareY - (0.22 * dipCurve + 0.03 * dLaunch) * legLenScale;
        dBodyZ = 0.11 * springDrive;
        dBodyRotX = 0.40 * dipCurve;
        dBodyRotY = -0.26 * dipCurve;
        dBodyRotZ = -0.09 * dipCurve;
        dChestRotX = 0.26 * dipCurve;
        dChestRotY = -0.22 * dipCurve;
        dHeadRotX = lookPitch - 0.48 * dipCurve;
        dHeadRotY = headLookYaw + 0.42 * dipCurve;
        dHeadRotZ = 0.10 * dipCurve;

        dThighLX = -0.84 * dipCurve + dCrouchThigh;
        dKneeL = 1.04 * dipCurve + dCrouchKnee;
        dFootL = -0.20 * dipCurve;
        dLegLY = 0.10 * dipCurve;
        dLegLZ = 0.08 * dipCurve;

        dThighRX = 0.72 * springDrive + dCrouchThigh * 0.5;
        dKneeR = 0.54 * dipCurve + dCrouchKnee;
        dFootR = -0.50 * springDrive;
        dLegRY = -0.10 * dipCurve;
        dLegRZ = -0.08 * dipCurve;

        // Compact high-rib boxing guard during forward slip (never tucking into somersault)
        dArmLX = -1.24; dArmLY = -0.36; dArmLZ = 0.24; dForearmL = -1.48;
        dArmRX = -0.44 - 0.32 * dipCurve; dArmRY = 0.28; dArmRZ = -0.26; dForearmR = -1.32;
      } else if (anim.dodgeType === 'roll_front') {
        // Realistic Ground-Hugging Diagonal Martial-Arts Shoulder Roll (Ukemi)
        if (du < 0.18) {
          const pPre = ease5(du / 0.18);
          dBodyY = crouchAwareY - 0.50 * pPre * legLenScale;
          dBodyZ = 0.12 * pPre;
          dBodyRotX = 0.72 * pPre;
          dBodyRotY = -0.34 * pPre;
          dBodyRotZ = 0.32 * pPre;
          dChestRotX = 0.38 * pPre;
          dChestRotY = -0.22 * pPre;
          dHeadRotX = lookPitch + 0.42 * pPre;
          dHeadRotY = 0.28 * pPre;
          dHeadRotZ = -0.24 * pPre;
          // Lead left leg loads deeply, right hand reaches toward ground to guide diagonal shoulder entry
          dThighLX = -0.92 * pPre; dKneeL = 1.48 * pPre; dFootL = -0.32 * pPre;
          dThighRX = 0.58 * pPre; dKneeR = 0.48 * pPre; dFootR = -0.36 * pPre;
          dArmLX = -1.16 * pPre; dArmLY = -0.34 * pPre; dForearmL = -1.42 * pPre;
          dArmRX = -1.68 * pPre; dArmRY = 0.24 * pPre; dForearmR = -0.24 * pPre;
        } else if (du < 0.74) {
          const rSpin = ease5((du - 0.18) / 0.56);
          const tuck = Math.sin(rSpin * Math.PI);
          dBodyY = crouchAwareY - (0.50 * (1 - tuck) + 0.68 * tuck) * legLenScale;
          dBodyZ = 0.12 * (1 - rSpin * 1.4);
          dBodyRotX = 0.72 * (1 - rSpin) + rSpin * Math.PI * 2;
          dBodyRotY = -0.34 * (1 - rSpin) - 0.20 * tuck;
          dBodyRotZ = 0.32 + 0.10 * tuck;
          dChestRotX = 0.58 * tuck;
          dChestRotY = -0.28 * tuck;
          dHeadRotX = 0.62 * tuck;
          dHeadRotY = 0.26 * tuck;
          dHeadRotZ = -0.24 * tuck;

          dThighLX = -1.62 * tuck - 0.52 * (1 - tuck);
          dKneeL = 2.08 * tuck + 0.88 * (1 - tuck);
          dFootL = -0.38 * tuck;
          dThighRX = -1.44 * tuck - 0.36 * (1 - tuck);
          dKneeR = 1.98 * tuck + 0.72 * (1 - tuck);
          dFootR = -0.36 * tuck;

          dArmLX = -1.46; dArmLY = -0.44; dArmLZ = 0.20; dForearmL = -1.64;
          dArmRX = THREE.MathUtils.lerp(-1.68, -0.78, rSpin);
          dArmRY = THREE.MathUtils.lerp(0.24, 0.44, tuck);
          dArmRZ = -0.22;
          dForearmR = THREE.MathUtils.lerp(-0.24, -1.56, Math.min(1, rSpin * 1.6));
        } else {
          const rec = 1 - ease5((du - 0.74) / 0.26);
          dBodyY = crouchAwareY - 0.24 * rec * legLenScale;
          dBodyZ = 0.04 * rec;
          dBodyRotX = Math.PI * 2 + 0.16 * rec;
          dBodyRotY = -0.14 * rec;
          dBodyRotZ = 0.18 * rec;
          dChestRotX = 0.22 * rec;
          dChestRotY = -0.14 * rec;
          dHeadRotX = lookPitch * (1 - rec) + 0.12 * rec;
          dThighLX = -0.76 * rec; dKneeL = 1.12 * rec; dFootL = -0.28 * rec;
          dThighRX = 0.34 * rec; dKneeR = 0.64 * rec; dFootR = -0.36 * rec;
          dArmLX = THREE.MathUtils.lerp(leftArmTargetX, -0.82, rec);
          dForearmL = THREE.MathUtils.lerp(leftForearmTargetX, -1.18, rec);
          dArmRX = THREE.MathUtils.lerp(rightArmTargetX, -0.62, rec);
          dForearmR = THREE.MathUtils.lerp(rightForearmTargetX, -0.98, rec);
        }
      } else if (anim.dodgeType === 'roll_back') {
        // Realistic Low Sit-Back & Ground-Push Backward Shoulder Roll
        if (du < 0.18) {
          const pPre = ease5(du / 0.18);
          dBodyY = crouchAwareY - 0.54 * pPre * legLenScale;
          dBodyZ = -0.10 * pPre;
          dBodyRotX = -0.68 * pPre;
          dBodyRotY = 0.18 * pPre;
          dBodyRotZ = -0.18 * pPre;
          dChestRotX = 0.42 * pPre;
          dHeadRotX = 0.54 * pPre;
          dThighLX = -1.24 * pPre; dKneeL = 1.82 * pPre; dFootL = -0.30 * pPre;
          dThighRX = -1.10 * pPre; dKneeR = 1.68 * pPre; dFootR = -0.32 * pPre;
          // Hands reach up/back past shoulders to catch floor
          dArmLX = -2.18 * pPre; dArmLY = -0.18 * pPre; dForearmL = -0.88 * pPre;
          dArmRX = -2.12 * pPre; dArmRY = 0.18 * pPre; dForearmR = -0.92 * pPre;
        } else if (du < 0.74) {
          const rSpin = ease5((du - 0.18) / 0.56);
          const tuck = Math.sin(rSpin * Math.PI);
          dBodyY = crouchAwareY - (0.54 * (1 - tuck) + 0.66 * tuck) * legLenScale;
          dBodyZ = -0.12 * (1 - rSpin);
          dBodyRotX = -0.68 * (1 - rSpin) - rSpin * Math.PI * 2;
          dBodyRotY = 0.18 * tuck;
          dBodyRotZ = -0.22 * tuck;
          dChestRotX = 0.52 * tuck;
          dChestRotY = 0.18 * tuck;
          dHeadRotX = 0.58 * tuck;
          dHeadRotY = -0.16 * tuck;

          dThighLX = -1.78 * tuck - 0.52 * (1 - tuck);
          dKneeL = 2.12 * tuck + 0.88 * (1 - tuck);
          dFootL = -0.34 * tuck;
          dThighRX = -1.64 * tuck - 0.44 * (1 - tuck);
          dKneeR = 2.04 * tuck + 0.80 * (1 - tuck);
          dFootR = -0.34 * tuck;

          // Push forcefully off the floor with palms during back half of rotation
          const pushPhase = smooth01(rSpin);
          dArmLX = THREE.MathUtils.lerp(-2.18, -0.78, pushPhase);
          dArmLY = -0.26; dArmLZ = 0.24;
          dForearmL = THREE.MathUtils.lerp(-0.88, -1.42, tuck);
          dArmRX = THREE.MathUtils.lerp(-2.12, -0.72, pushPhase);
          dArmRY = 0.26; dArmRZ = -0.24;
          dForearmR = THREE.MathUtils.lerp(-0.92, -1.38, tuck);
        } else {
          const rec = 1 - ease5((du - 0.74) / 0.26);
          dBodyY = crouchAwareY - 0.20 * rec * legLenScale;
          dBodyRotX = -Math.PI * 2 - 0.16 * rec;
          dChestRotX = 0.20 * rec;
          dHeadRotX = lookPitch * (1 - rec) + 0.10 * rec;
          dThighLX = -0.68 * rec; dKneeL = 1.04 * rec; dFootL = -0.26 * rec;
          dThighRX = 0.28 * rec; dKneeR = 0.56 * rec; dFootR = -0.36 * rec;
          dArmLX = THREE.MathUtils.lerp(leftArmTargetX, -0.84, rec);
          dForearmL = THREE.MathUtils.lerp(leftForearmTargetX, -1.16, rec);
          dArmRX = THREE.MathUtils.lerp(rightArmTargetX, -0.72, rec);
          dForearmR = THREE.MathUtils.lerp(rightForearmTargetX, -1.04, rec);
        }
      } else if (anim.dodgeType === 'roll_left') {
        // Ground-Hugging Lateral Shoulder Barrel Roll Left (+X)
        if (du < 0.18) {
          const pPre = ease5(du / 0.18);
          dBodyY = crouchAwareY - 0.54 * pPre * legLenScale;
          dBodyRotX = 0.34 * pPre;
          dBodyRotY = 0.22 * pPre;
          dBodyRotZ = -0.66 * pPre;
          dChestRotX = 0.42 * pPre;
          dHeadRotX = lookPitch + 0.24 * pPre;
          dHeadRotZ = 0.30 * pPre;
          dThighLX = -1.04 * pPre; dKneeL = 1.56 * pPre; dLegLZ = 0.24 * pPre;
          dThighRX = -0.76 * pPre; dKneeR = 1.28 * pPre; dLegRZ = -0.16 * pPre;
          dArmLX = -1.36 * pPre; dArmLY = -0.44 * pPre; dForearmL = -1.56 * pPre;
          dArmRX = -1.04 * pPre; dArmRY = 0.36 * pPre; dForearmR = -1.36 * pPre;
        } else if (du < 0.74) {
          const rSpin = ease5((du - 0.18) / 0.56);
          const tuck = Math.sin(rSpin * Math.PI);
          dBodyY = crouchAwareY - (0.54 * (1 - tuck) + 0.68 * tuck) * legLenScale;
          dBodyRotX = 0.34 * tuck;
          dBodyRotY = 0.22 * tuck;
          dBodyRotZ = -0.66 * (1 - rSpin) - rSpin * Math.PI * 2;
          dChestRotX = 0.54 * tuck;
          dChestRotY = 0.20 * tuck;
          dHeadRotX = 0.48 * tuck;
          dHeadRotZ = 0.32 * tuck;

          dThighLX = -1.52 * tuck - 0.46 * (1 - tuck);
          dKneeL = 1.96 * tuck + 0.78 * (1 - tuck);
          dFootL = -0.34 * tuck;
          dLegLZ = 0.24 * tuck;
          dThighRX = -1.30 * tuck - 0.34 * (1 - tuck);
          dKneeR = 1.84 * tuck + 0.68 * (1 - tuck);
          dFootR = -0.34 * tuck;
          dLegRZ = -0.16 * tuck;

          dArmLX = -1.44; dArmLY = -0.48; dArmLZ = 0.18; dForearmL = -1.64;
          dArmRX = -1.02; dArmRY = 0.44; dArmRZ = -0.22; dForearmR = -1.54;
        } else {
          const rec = 1 - ease5((du - 0.74) / 0.26);
          dBodyY = crouchAwareY - 0.22 * rec * legLenScale;
          dBodyRotZ = -Math.PI * 2 - 0.20 * rec;
          dChestRotX = 0.20 * rec;
          dHeadRotX = lookPitch * (1 - rec) + 0.10 * rec;
          dHeadRotZ = 0.16 * rec;
          dThighLX = -0.66 * rec; dKneeL = 1.04 * rec; dLegLZ = 0.26 * rec;
          dThighRX = 0.22 * rec; dKneeR = 0.58 * rec; dLegRZ = -0.22 * rec;
          dArmLX = THREE.MathUtils.lerp(leftArmTargetX, -0.84, rec);
          dForearmL = THREE.MathUtils.lerp(leftForearmTargetX, -1.20, rec);
          dArmRX = THREE.MathUtils.lerp(rightArmTargetX, -0.66, rec);
          dForearmR = THREE.MathUtils.lerp(rightForearmTargetX, -1.04, rec);
        }
      } else if (anim.dodgeType === 'roll_right') {
        // Ground-Hugging Lateral Shoulder Barrel Roll Right (-X)
        if (du < 0.18) {
          const pPre = ease5(du / 0.18);
          dBodyY = crouchAwareY - 0.54 * pPre * legLenScale;
          dBodyRotX = 0.34 * pPre;
          dBodyRotY = -0.22 * pPre;
          dBodyRotZ = 0.66 * pPre;
          dChestRotX = 0.42 * pPre;
          dHeadRotX = lookPitch + 0.24 * pPre;
          dHeadRotZ = -0.30 * pPre;
          dThighLX = -0.76 * pPre; dKneeL = 1.28 * pPre; dLegLZ = 0.16 * pPre;
          dThighRX = -1.04 * pPre; dKneeR = 1.56 * pPre; dLegRZ = -0.24 * pPre;
          dArmLX = -1.04 * pPre; dArmLY = -0.36 * pPre; dForearmL = -1.36 * pPre;
          dArmRX = -1.36 * pPre; dArmRY = 0.44 * pPre; dForearmR = -1.56 * pPre;
        } else if (du < 0.74) {
          const rSpin = ease5((du - 0.18) / 0.56);
          const tuck = Math.sin(rSpin * Math.PI);
          dBodyY = crouchAwareY - (0.54 * (1 - tuck) + 0.68 * tuck) * legLenScale;
          dBodyRotX = 0.34 * tuck;
          dBodyRotY = -0.22 * tuck;
          dBodyRotZ = 0.66 * (1 - rSpin) + rSpin * Math.PI * 2;
          dChestRotX = 0.54 * tuck;
          dChestRotY = -0.20 * tuck;
          dHeadRotX = 0.48 * tuck;
          dHeadRotZ = -0.32 * tuck;

          dThighLX = -1.30 * tuck - 0.34 * (1 - tuck);
          dKneeL = 1.84 * tuck + 0.68 * (1 - tuck);
          dFootL = -0.34 * tuck;
          dLegLZ = 0.16 * tuck;
          dThighRX = -1.52 * tuck - 0.46 * (1 - tuck);
          dKneeR = 1.96 * tuck + 0.78 * (1 - tuck);
          dFootR = -0.34 * tuck;
          dLegRZ = -0.24 * tuck;

          dArmLX = -1.02; dArmLY = -0.44; dArmLZ = 0.22; dForearmL = -1.54;
          dArmRX = -1.44; dArmRY = 0.48; dArmRZ = -0.18; dForearmR = -1.64;
        } else {
          const rec = 1 - ease5((du - 0.74) / 0.26);
          dBodyY = crouchAwareY - 0.22 * rec * legLenScale;
          dBodyRotZ = Math.PI * 2 + 0.20 * rec;
          dChestRotX = 0.20 * rec;
          dHeadRotX = lookPitch * (1 - rec) + 0.10 * rec;
          dHeadRotZ = -0.16 * rec;
          dThighLX = 0.22 * rec; dKneeL = 0.58 * rec; dLegLZ = 0.22 * rec;
          dThighRX = -0.66 * rec; dKneeR = 1.04 * rec; dLegRZ = -0.26 * rec;
          dArmLX = THREE.MathUtils.lerp(leftArmTargetX, -0.66, rec);
          dForearmL = THREE.MathUtils.lerp(leftForearmTargetX, -1.04, rec);
          dArmRX = THREE.MathUtils.lerp(rightArmTargetX, -0.84, rec);
          dForearmR = THREE.MathUtils.lerp(rightForearmTargetX, -1.20, rec);
        }
      }

      targetBodyY = THREE.MathUtils.lerp(targetBodyY, dBodyY, dw);
      targetBodyZ = THREE.MathUtils.lerp(targetBodyZ, dBodyZ, dw);
      targetBodyRotX = THREE.MathUtils.lerp(targetBodyRotX, dBodyRotX, dw);
      targetBodyRotY = THREE.MathUtils.lerp(targetBodyRotY, dBodyRotY, dw);
      targetBodyRotZ = THREE.MathUtils.lerp(targetBodyRotZ, dBodyRotZ, dw);
      targetChestRotX = THREE.MathUtils.lerp(targetChestRotX, dChestRotX, dw);
      targetChestRotY = THREE.MathUtils.lerp(targetChestRotY, dChestRotY, dw);
      targetHeadRotX = THREE.MathUtils.lerp(targetHeadRotX, dHeadRotX, dw);
      targetHeadRotY = THREE.MathUtils.lerp(targetHeadRotY, dHeadRotY, dw);
      targetHeadRotZ = THREE.MathUtils.lerp(targetHeadRotZ, dHeadRotZ, dw);

      leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, dArmLX, dw);
      leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, dArmLY, dw);
      leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, dArmLZ, dw);
      leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, dForearmL, dw);
      rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, dArmRX, dw);
      rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, dArmRY, dw);
      rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, dArmRZ, dw);
      rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, dForearmR, dw);

      targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, dThighLX, dw);
      targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, dKneeL, dw);
      targetLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, dFootL, dw);
      targetLeftLegY = THREE.MathUtils.lerp(targetLeftLegY, dLegLY, dw);
      targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, dLegLZ, dw);
      targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, dThighRX, dw);
      targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, dKneeR, dw);
      targetRightFootX = THREE.MathUtils.lerp(targetRightFootX, dFootR, dw);
      targetRightLegY = THREE.MathUtils.lerp(targetRightLegY, dLegRY, dw);
      targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, dLegRZ, dw);
    }

    // 4.6. Dodge Counter-Attack Choreography (Coherent with Direction, Velocity, Posture & Weapon/Hand)
    // Exclusively triggered out of directional dodges (left, right, back, front) — NEVER from stationary or roll.
    if (anim.counterAttackBlend > 0.004 && anim.counterAttackDir !== 'none') {
      const cw = anim.counterAttackBlend;
      const cu = THREE.MathUtils.clamp(t?.counterAttackProgress ?? 0, 0, 1);
      const cDir = anim.counterAttackDir;
      const handMode = anim.counterHandMode;
      const crouchW = THREE.MathUtils.clamp(
        t?.counterAttackCrouching ? Math.max(anim.crouchLerp, 0.78) : anim.crouchLerp,
        0,
        1
      );
      const speedN = THREE.MathUtils.clamp(t?.counterAttackSpeedNorm ?? 0, 0, 1.35);
      const speedAmp = 0.85 + 0.35 * speedN;

      // 3-Beat Kinetic Envelope: 0..0.18 coil from dodge stance -> 0.18..0.50 explosive snap -> 0.50..1.0 recovery
      let kCoil = 0;
      let kSnap = 0;
      let kRec = 0;
      if (cu < 0.18) {
        kCoil = smooth01(cu / 0.18);
      } else if (cu < 0.50) {
        kCoil = 1;
        kSnap = 1 - Math.pow(1 - (cu - 0.18) / 0.32, 3.0);
      } else {
        kCoil = 1;
        kSnap = 1;
        kRec = smooth01((cu - 0.50) / 0.50);
      }
      const strikeEnv = cu < 0.18 ? kCoil * 0.15 : cu < 0.50 ? kSnap : 1 - kRec;
      const hitPushBack = hitEnv * 0.14;

      let cBodyY = standingBodyY - 0.18 * legLenScale * (1 - kRec * 0.75);
      let cBodyZ = targetBodyZ;
      let cBodyRotX = 0.14;
      let cBodyRotY = 0;
      let cBodyRotZ = 0;
      let cChestRotX = 0.12;
      let cChestRotY = 0;
      let cArmLX = leftArmTargetX, cArmLY = leftArmTargetY, cArmLZ = leftArmTargetZ, cForearmL = leftForearmTargetX;
      let cArmRX = rightArmTargetX, cArmRY = rightArmTargetY, cArmRZ = rightArmTargetZ, cForearmR = rightForearmTargetX;
      let cThighLX = targetLeftThighX, cKneeL = targetLeftKneeX, cFootL = targetLeftFootX, cLegLY = targetLeftLegY, cLegLZ = targetLeftLegZ;
      let cThighRX = targetRightThighX, cKneeR = targetRightKneeX, cFootR = targetRightFootX, cLegRY = targetRightLegY, cLegRZ = targetRightLegZ;

      // Step 1: Lower-body push-off & spine counter-torque coherent with which dodge side initiated the riposte
      if (cDir === 'left') {
        // Plant wide left leg (+X), unwind torso clockwise back toward enemy
        const torque = THREE.MathUtils.lerp(-0.22 * kCoil, 0.30, kSnap) * (1 - kRec * 0.72);
        cBodyY = standingBodyY - (0.19 - 0.05 * kSnap) * (1 - kRec * 0.78) * legLenScale;
        cBodyZ = 0.05 * speedAmp * strikeEnv;
        cBodyRotX = THREE.MathUtils.lerp(0.18 * kCoil, 0.24 * speedAmp, kSnap) * (1 - kRec * 0.65);
        cBodyRotY = THREE.MathUtils.lerp(0.24 * kCoil, -0.26, kSnap) * (1 - kRec * 0.75);
        cBodyRotZ = THREE.MathUtils.lerp(-0.22 * kCoil, 0.15, kSnap) * (1 - kRec * 0.8);
        cChestRotX = 0.14 * strikeEnv;
        cChestRotY = torque;

        cThighLX = THREE.MathUtils.lerp(-0.56 * kCoil, -0.66 * speedAmp, kSnap) * (1 - kRec * 0.55);
        cKneeL = THREE.MathUtils.lerp(0.84 * kCoil, 0.82, kSnap) * (1 - kRec * 0.55);
        cFootL = -0.18 * strikeEnv;
        cLegLY = 0.18 * strikeEnv;
        cLegLZ = 0.24 * strikeEnv;

        cThighRX = THREE.MathUtils.lerp(0.24 * kCoil, 0.54 * speedAmp, kSnap) * (1 - kRec * 0.55);
        cKneeR = THREE.MathUtils.lerp(0.42 * kCoil, 0.36, kSnap) * (1 - kRec * 0.55);
        cFootR = -0.38 * strikeEnv;
        cLegRY = -0.12 * strikeEnv;
        cLegRZ = -0.16 * strikeEnv;
      } else if (cDir === 'right') {
        // Plant wide right leg (-X), whip hips & chest across toward left/center
        const torque = THREE.MathUtils.lerp(0.24 * kCoil, -0.32, kSnap) * (1 - kRec * 0.72);
        cBodyY = standingBodyY - (0.19 - 0.05 * kSnap) * (1 - kRec * 0.78) * legLenScale;
        cBodyZ = 0.05 * speedAmp * strikeEnv;
        cBodyRotX = THREE.MathUtils.lerp(0.18 * kCoil, 0.24 * speedAmp, kSnap) * (1 - kRec * 0.65);
        cBodyRotY = THREE.MathUtils.lerp(-0.24 * kCoil, 0.28, kSnap) * (1 - kRec * 0.75);
        cBodyRotZ = THREE.MathUtils.lerp(0.22 * kCoil, -0.16, kSnap) * (1 - kRec * 0.8);
        cChestRotX = 0.14 * strikeEnv;
        cChestRotY = torque;

        cThighLX = THREE.MathUtils.lerp(0.24 * kCoil, -0.48 * speedAmp, kSnap) * (1 - kRec * 0.55);
        cKneeL = THREE.MathUtils.lerp(0.42 * kCoil, 0.68, kSnap) * (1 - kRec * 0.55);
        cFootL = -0.22 * strikeEnv;
        cLegLY = 0.16 * strikeEnv;
        cLegLZ = 0.14 * strikeEnv;

        cThighRX = THREE.MathUtils.lerp(-0.56 * kCoil, 0.38 * speedAmp, kSnap) * (1 - kRec * 0.55);
        cKneeR = THREE.MathUtils.lerp(0.84 * kCoil, 0.44, kSnap) * (1 - kRec * 0.55);
        cFootR = -0.36 * strikeEnv;
        cLegRY = -0.18 * strikeEnv;
        cLegRZ = -0.24 * strikeEnv;
      } else if (cDir === 'back') {
        // Coiled rear-leg hop recovery -> explosive forward fencer lunge
        cBodyY = standingBodyY - THREE.MathUtils.lerp(0.24 * kCoil, 0.21, kSnap) * (1 - kRec * 0.78) * legLenScale;
        cBodyZ = THREE.MathUtils.lerp(-0.06 * kCoil, 0.12 * speedAmp, kSnap) * (1 - kRec * 0.72);
        cBodyRotX = THREE.MathUtils.lerp(-0.08 * kCoil, 0.30 * speedAmp, kSnap) * (1 - kRec * 0.65);
        cBodyRotY = THREE.MathUtils.lerp(-0.24 * kCoil, 0.22, kSnap) * (1 - kRec * 0.75);
        cBodyRotZ = -0.05 * strikeEnv;
        cChestRotX = THREE.MathUtils.lerp(0.06 * kCoil, 0.20 * speedAmp, kSnap) * (1 - kRec * 0.68);
        cChestRotY = THREE.MathUtils.lerp(-0.22 * kCoil, 0.28, kSnap) * (1 - kRec * 0.72);

        cThighLX = THREE.MathUtils.lerp(-0.42 * kCoil, -0.84 * speedAmp, kSnap) * (1 - kRec * 0.55);
        cKneeL = THREE.MathUtils.lerp(0.68 * kCoil, 0.94, kSnap) * (1 - kRec * 0.55);
        cFootL = -0.14 * strikeEnv;
        cLegLY = 0.14 * strikeEnv;
        cLegLZ = 0.08 * strikeEnv;

        cThighRX = THREE.MathUtils.lerp(0.46 * kCoil, 0.72 * speedAmp, kSnap) * (1 - kRec * 0.55);
        cKneeR = THREE.MathUtils.lerp(0.64 * kCoil, 0.28, kSnap) * (1 - kRec * 0.55);
        cFootR = -0.46 * strikeEnv;
        cLegRY = -0.20 * strikeEnv;
        cLegRZ = -0.10 * strikeEnv;
      } else {
        // 'front': Low aerodynamic slip rising through legs into an ascending close-quarters counter
        cBodyY = standingBodyY - THREE.MathUtils.lerp(0.28 * kCoil, 0.08, kSnap) * (1 - kRec * 0.65) * legLenScale;
        cBodyZ = (0.10 + 0.04 * kSnap) * speedAmp * (1 - kRec * 0.72);
        cBodyRotX = THREE.MathUtils.lerp(0.42 * kCoil, 0.12, kSnap) * (1 - kRec * 0.65);
        cBodyRotY = THREE.MathUtils.lerp(-0.28 * kCoil, 0.26, kSnap) * (1 - kRec * 0.75);
        cBodyRotZ = THREE.MathUtils.lerp(-0.08 * kCoil, 0.12, kSnap) * (1 - kRec * 0.75);
        cChestRotX = THREE.MathUtils.lerp(0.24 * kCoil, -0.12, kSnap) * (1 - kRec * 0.7);
        cChestRotY = THREE.MathUtils.lerp(-0.24 * kCoil, 0.30, kSnap) * (1 - kRec * 0.72);

        cThighLX = THREE.MathUtils.lerp(-0.82 * kCoil, -0.52 * speedAmp, kSnap) * (1 - kRec * 0.55);
        cKneeL = THREE.MathUtils.lerp(1.06 * kCoil, 0.62, kSnap) * (1 - kRec * 0.55);
        cFootL = -0.16 * strikeEnv;
        cLegLY = 0.12 * strikeEnv;

        cThighRX = THREE.MathUtils.lerp(0.58 * kCoil, 0.42 * speedAmp, kSnap) * (1 - kRec * 0.55);
        cKneeR = THREE.MathUtils.lerp(0.74 * kCoil, 0.34, kSnap) * (1 - kRec * 0.55);
        cFootR = -0.36 * strikeEnv;
        cLegRY = -0.14 * strikeEnv;
      }

      // Posture & Velocity Coherence: crouched counters stay grounded low with bent knees
      if (crouchW > 0.01) {
        cBodyY -= 0.24 * crouchW * legLenScale;
        cBodyRotX += 0.14 * crouchW;
        cChestRotX += 0.10 * crouchW;
        cThighLX -= 0.24 * crouchW;
        cKneeL += 0.42 * crouchW;
        cThighRX -= 0.20 * crouchW;
        cKneeR += 0.42 * crouchW;
      }
      cBodyRotX += 0.06 * speedN * strikeEnv;

      // Step 2: Weapon / Hand-Coherent Strike Choreography
      const sReach = THREE.MathUtils.lerp(1.0, 1.14, THREE.MathUtils.clamp(speedN, 0, 1));
      if (handMode === 'sword') {
        if (cDir === 'left') {
          // Inside Cross-Slash (Left->Right diagonal cut from left dodge)
          if (cu < 0.18) {
            cArmRX = THREE.MathUtils.lerp(rightArmTargetX, -1.66, kCoil);
            cArmRY = THREE.MathUtils.lerp(rightArmTargetY, -0.58, kCoil);
            cArmRZ = THREE.MathUtils.lerp(rightArmTargetZ, 0.24, kCoil);
            cForearmR = THREE.MathUtils.lerp(rightForearmTargetX, -1.14, kCoil);
            targetSwordRotX = THREE.MathUtils.lerp(1.84, 1.62, kCoil);
            targetSwordRotY = THREE.MathUtils.lerp(0.18, -0.24, kCoil);
            targetSwordRotZ = THREE.MathUtils.lerp(0.12, 0.72, kCoil);
          } else if (cu < 0.50) {
            cArmRX = THREE.MathUtils.lerp(-1.66, -0.78 * sReach, kSnap) + hitPushBack;
            cArmRY = THREE.MathUtils.lerp(-0.58, 0.48, kSnap);
            cArmRZ = THREE.MathUtils.lerp(0.24, -0.46, kSnap);
            cForearmR = THREE.MathUtils.lerp(-1.14, -0.22, kSnap) - hitEnv * 0.24;
            targetSwordPosZ = 0.035 - 0.025 * hitEnv;
            targetSwordRotX = THREE.MathUtils.lerp(1.62, 2.38, kSnap) - hitEnv * 0.16 + hitBladeVib;
            targetSwordRotY = THREE.MathUtils.lerp(-0.24, 0.34, kSnap);
            targetSwordRotZ = THREE.MathUtils.lerp(0.72, -0.52, kSnap) + hitBladeVib * 0.5;
          } else {
            cArmRX = THREE.MathUtils.lerp(-0.78 * sReach, -0.94, kRec);
            cArmRY = THREE.MathUtils.lerp(0.48, 0.26, kRec);
            cArmRZ = THREE.MathUtils.lerp(-0.46, -0.06, kRec);
            cForearmR = THREE.MathUtils.lerp(-0.22, -0.56, kRec);
            targetSwordRotX = THREE.MathUtils.lerp(2.38, 1.84, kRec);
            targetSwordRotY = THREE.MathUtils.lerp(0.34, 0.18, kRec);
            targetSwordRotZ = THREE.MathUtils.lerp(-0.52, 0.12, kRec);
          }
          cArmLX = THREE.MathUtils.lerp(-0.96, -0.42, kSnap) * (1 - kRec) + leftArmTargetX * kRec;
          cArmLY = THREE.MathUtils.lerp(-0.28, -0.34, kSnap);
          cArmLZ = THREE.MathUtils.lerp(0.26, 0.52, kSnap);
          cForearmL = THREE.MathUtils.lerp(-1.32, -0.82, kSnap);
        } else if (cDir === 'right') {
          // Coiled Backhand Crescent Riposte (Right->Left whip from right dodge)
          cChestRotY = THREE.MathUtils.lerp(-0.24 * kCoil, 0.36, kSnap) * (1 - kRec * 0.72);
          if (cu < 0.18) {
            cArmRX = THREE.MathUtils.lerp(rightArmTargetX, -1.78, kCoil);
            cArmRY = THREE.MathUtils.lerp(rightArmTargetY, 0.56, kCoil);
            cArmRZ = THREE.MathUtils.lerp(rightArmTargetZ, -0.44, kCoil);
            cForearmR = THREE.MathUtils.lerp(rightForearmTargetX, -1.36, kCoil);
            targetSwordRotX = THREE.MathUtils.lerp(1.84, 1.66, kCoil);
            targetSwordRotY = THREE.MathUtils.lerp(0.18, 0.38, kCoil);
            targetSwordRotZ = THREE.MathUtils.lerp(0.12, -0.78, kCoil);
          } else if (cu < 0.50) {
            cArmRX = THREE.MathUtils.lerp(-1.78, -1.18 * sReach, kSnap) + hitPushBack;
            cArmRY = THREE.MathUtils.lerp(0.56, -0.62, kSnap);
            cArmRZ = THREE.MathUtils.lerp(-0.44, 0.28, kSnap);
            cForearmR = THREE.MathUtils.lerp(-1.36, -0.18, kSnap) - hitEnv * 0.24;
            targetSwordPosZ = 0.035 - 0.025 * hitEnv;
            targetSwordRotX = THREE.MathUtils.lerp(1.66, 2.34, kSnap) - hitEnv * 0.16 + hitBladeVib;
            targetSwordRotY = THREE.MathUtils.lerp(0.38, -0.32, kSnap);
            targetSwordRotZ = THREE.MathUtils.lerp(-0.78, 0.68, kSnap) + hitBladeVib * 0.5;
          } else {
            cArmRX = THREE.MathUtils.lerp(-1.18 * sReach, -0.94, kRec);
            cArmRY = THREE.MathUtils.lerp(-0.62, 0.26, kRec);
            cArmRZ = THREE.MathUtils.lerp(0.28, -0.06, kRec);
            cForearmR = THREE.MathUtils.lerp(-0.18, -0.56, kRec);
            targetSwordRotX = THREE.MathUtils.lerp(2.34, 1.84, kRec);
            targetSwordRotY = THREE.MathUtils.lerp(-0.32, 0.18, kRec);
            targetSwordRotZ = THREE.MathUtils.lerp(0.68, 0.12, kRec);
          }
          cArmLX = THREE.MathUtils.lerp(-0.74, -0.28, kSnap) * (1 - kRec) + leftArmTargetX * kRec;
          cArmLY = -0.32;
          cArmLZ = 0.42;
          cForearmL = -0.92;
        } else if (cDir === 'back') {
          // Explosive Fencer Lunge Thrust
          if (cu < 0.18) {
            cArmRX = THREE.MathUtils.lerp(rightArmTargetX, 0.22, kCoil);
            cArmRY = THREE.MathUtils.lerp(rightArmTargetY, 0.22, kCoil);
            cArmRZ = THREE.MathUtils.lerp(rightArmTargetZ, -0.22, kCoil);
            cForearmR = THREE.MathUtils.lerp(rightForearmTargetX, -1.48, kCoil);
            targetSwordRotX = THREE.MathUtils.lerp(1.84, 1.56, kCoil);
            targetSwordRotY = THREE.MathUtils.lerp(0.18, 0.04, kCoil);
            targetSwordRotZ = THREE.MathUtils.lerp(0.12, 0.04, kCoil);
          } else if (cu < 0.50) {
            cArmRX = THREE.MathUtils.lerp(0.22, -1.56 * sReach, kSnap) + hitPushBack;
            cArmRY = THREE.MathUtils.lerp(0.22, 0.08, kSnap);
            cArmRZ = THREE.MathUtils.lerp(-0.22, 0.04, kSnap);
            cForearmR = THREE.MathUtils.lerp(-1.48, -0.06, kSnap) - hitEnv * 0.22;
            targetSwordPosZ = 0.048 - 0.032 * hitEnv;
            targetSwordRotX = 1.56 - hitEnv * 0.12 + hitBladeVib;
            targetSwordRotY = 0.04;
            targetSwordRotZ = 0.04 + hitBladeVib * 0.4;
          } else {
            cArmRX = THREE.MathUtils.lerp(-1.56 * sReach, -0.94, kRec);
            cArmRY = THREE.MathUtils.lerp(0.08, 0.26, kRec);
            cArmRZ = THREE.MathUtils.lerp(0.04, -0.06, kRec);
            cForearmR = THREE.MathUtils.lerp(-0.06, -0.56, kRec);
            targetSwordPosZ = THREE.MathUtils.lerp(0.048, 0.015, kRec);
            targetSwordRotX = THREE.MathUtils.lerp(1.56, 1.84, kRec);
            targetSwordRotY = THREE.MathUtils.lerp(0.04, 0.18, kRec);
            targetSwordRotZ = THREE.MathUtils.lerp(0.04, 0.12, kRec);
          }
          cArmLX = THREE.MathUtils.lerp(-0.92, 0.44, kSnap) * (1 - kRec) + leftArmTargetX * kRec;
          cArmLZ = 0.36;
          cForearmL = THREE.MathUtils.lerp(-1.28, -0.56, kSnap);
        } else {
          // 'front': Rising Under-Guard Uppercut Slash
          if (cu < 0.18) {
            cArmRX = THREE.MathUtils.lerp(rightArmTargetX, 0.28, kCoil);
            cArmRY = THREE.MathUtils.lerp(rightArmTargetY, 0.28, kCoil);
            cArmRZ = THREE.MathUtils.lerp(rightArmTargetZ, -0.34, kCoil);
            cForearmR = THREE.MathUtils.lerp(rightForearmTargetX, -0.92, kCoil);
            targetSwordRotX = THREE.MathUtils.lerp(1.84, 2.42, kCoil);
            targetSwordRotY = THREE.MathUtils.lerp(0.18, 0.26, kCoil);
            targetSwordRotZ = THREE.MathUtils.lerp(0.12, -0.34, kCoil);
          } else if (cu < 0.50) {
            cArmRX = THREE.MathUtils.lerp(0.28, -2.26, kSnap) + hitPushBack;
            cArmRY = THREE.MathUtils.lerp(0.28, -0.24, kSnap);
            cArmRZ = THREE.MathUtils.lerp(-0.34, 0.26, kSnap);
            cForearmR = THREE.MathUtils.lerp(-0.92, -0.28, kSnap) - hitEnv * 0.24;
            targetSwordPosZ = 0.032 - 0.024 * hitEnv;
            targetSwordRotX = THREE.MathUtils.lerp(2.42, 1.38, kSnap) - hitEnv * 0.16 + hitBladeVib;
            targetSwordRotY = THREE.MathUtils.lerp(0.26, -0.22, kSnap);
            targetSwordRotZ = THREE.MathUtils.lerp(-0.34, 0.42, kSnap) + hitBladeVib * 0.5;
          } else {
            cArmRX = THREE.MathUtils.lerp(-2.26, -0.94, kRec);
            cArmRY = THREE.MathUtils.lerp(-0.24, 0.26, kRec);
            cArmRZ = THREE.MathUtils.lerp(0.26, -0.06, kRec);
            cForearmR = THREE.MathUtils.lerp(-0.28, -0.56, kRec);
            targetSwordRotX = THREE.MathUtils.lerp(1.38, 1.84, kRec);
            targetSwordRotY = THREE.MathUtils.lerp(-0.22, 0.18, kRec);
            targetSwordRotZ = THREE.MathUtils.lerp(0.42, 0.12, kRec);
          }
          cArmLX = THREE.MathUtils.lerp(-1.24, -0.46, kSnap) * (1 - kRec) + leftArmTargetX * kRec;
          cArmLZ = 0.34;
          cForearmL = THREE.MathUtils.lerp(-1.48, -0.88, kSnap);
        }
      } else if (handMode === 'axe') {
        // Two-Handed Axe Counter-Cleaves (blade always turned LEFT: RotY ~ 1.1..1.45)
        if (cDir === 'left' || cDir === 'right') {
          const isLeft = cDir === 'left';
          if (cu < 0.18) {
            cArmRX = THREE.MathUtils.lerp(rightArmTargetX, -1.48, kCoil);
            cArmRY = THREE.MathUtils.lerp(rightArmTargetY, isLeft ? -0.42 : 0.48, kCoil);
            cArmRZ = THREE.MathUtils.lerp(rightArmTargetZ, isLeft ? 0.28 : -0.34, kCoil);
            cForearmR = THREE.MathUtils.lerp(rightForearmTargetX, -1.04, kCoil);
            targetAxeHandRotX = 1.62;
            targetAxeHandRotY = isLeft ? 1.18 : 1.38;
            targetAxeHandRotZ = isLeft ? 0.72 : -0.82;
          } else if (cu < 0.50) {
            cArmRX = THREE.MathUtils.lerp(-1.48, -0.94, kSnap) + hitPushBack;
            cArmRY = THREE.MathUtils.lerp(isLeft ? -0.42 : 0.48, isLeft ? 0.52 : -0.54, kSnap);
            cArmRZ = THREE.MathUtils.lerp(isLeft ? 0.28 : -0.34, isLeft ? -0.38 : 0.28, kSnap);
            cForearmR = THREE.MathUtils.lerp(-1.04, -0.26, kSnap) - hitEnv * 0.20;
            targetAxeHandRotX = THREE.MathUtils.lerp(1.62, 2.18, kSnap) - hitEnv * 0.14;
            targetAxeHandRotY = isLeft ? 1.32 : 1.42;
            targetAxeHandRotZ = THREE.MathUtils.lerp(isLeft ? 0.72 : -0.82, isLeft ? -0.56 : 0.58, kSnap);
          } else {
            cArmRX = THREE.MathUtils.lerp(-0.94, -0.58, kRec);
            cArmRY = THREE.MathUtils.lerp(isLeft ? 0.52 : -0.54, 0.22, kRec);
            cArmRZ = THREE.MathUtils.lerp(isLeft ? -0.38 : 0.28, -0.10, kRec);
            cForearmR = THREE.MathUtils.lerp(-0.26, -0.68, kRec);
            targetAxeHandRotX = THREE.MathUtils.lerp(2.18, 1.68, kRec);
            targetAxeHandRotY = THREE.MathUtils.lerp(isLeft ? 1.32 : 1.42, 0.14, kRec);
            targetAxeHandRotZ = THREE.MathUtils.lerp(isLeft ? -0.56 : 0.58, 0.16, kRec);
          }
        } else if (cDir === 'back') {
          if (cu < 0.18) {
            cArmRX = THREE.MathUtils.lerp(rightArmTargetX, -2.38, kCoil);
            cArmRY = 0.24 * kCoil;
            cArmRZ = -0.14 * kCoil;
            cForearmR = THREE.MathUtils.lerp(rightForearmTargetX, -1.16, kCoil);
            targetAxeHandRotX = 1.24; targetAxeHandRotY = 1.16; targetAxeHandRotZ = 0.08;
          } else if (cu < 0.50) {
            cArmRX = THREE.MathUtils.lerp(-2.38, -0.56, kSnap) + hitPushBack;
            cArmRY = THREE.MathUtils.lerp(0.24, 0.08, kSnap);
            cArmRZ = THREE.MathUtils.lerp(-0.14, -0.02, kSnap);
            cForearmR = THREE.MathUtils.lerp(-1.16, -0.22, kSnap) - hitEnv * 0.20;
            targetAxeHandRotX = THREE.MathUtils.lerp(1.24, 2.46, kSnap) - hitEnv * 0.14;
            targetAxeHandRotY = 1.18; targetAxeHandRotZ = 0.12;
          } else {
            cArmRX = THREE.MathUtils.lerp(-0.56, -0.58, kRec);
            cArmRY = THREE.MathUtils.lerp(0.08, 0.22, kRec);
            cArmRZ = THREE.MathUtils.lerp(-0.02, -0.10, kRec);
            cForearmR = THREE.MathUtils.lerp(-0.22, -0.68, kRec);
            targetAxeHandRotX = THREE.MathUtils.lerp(2.46, 1.68, kRec);
            targetAxeHandRotY = THREE.MathUtils.lerp(1.18, 0.14, kRec);
            targetAxeHandRotZ = THREE.MathUtils.lerp(0.12, 0.16, kRec);
          }
        } else {
          // 'front' rising under-chop
          if (cu < 0.18) {
            cArmRX = THREE.MathUtils.lerp(rightArmTargetX, 0.16, kCoil);
            cArmRY = 0.34; cArmRZ = -0.28; cForearmR = -0.96;
            targetAxeHandRotX = 2.34; targetAxeHandRotY = 1.24; targetAxeHandRotZ = -0.22;
          } else if (cu < 0.50) {
            cArmRX = THREE.MathUtils.lerp(0.16, -1.96, kSnap) + hitPushBack;
            cArmRY = THREE.MathUtils.lerp(0.34, -0.16, kSnap);
            cArmRZ = THREE.MathUtils.lerp(-0.28, 0.14, kSnap);
            cForearmR = THREE.MathUtils.lerp(-0.96, -0.28, kSnap) - hitEnv * 0.20;
            targetAxeHandRotX = THREE.MathUtils.lerp(2.34, 1.42, kSnap) - hitEnv * 0.14;
            targetAxeHandRotY = 1.26; targetAxeHandRotZ = 0.28;
          } else {
            cArmRX = THREE.MathUtils.lerp(-1.96, -0.58, kRec);
            cArmRY = THREE.MathUtils.lerp(-0.16, 0.22, kRec);
            cArmRZ = THREE.MathUtils.lerp(0.14, -0.10, kRec);
            cForearmR = THREE.MathUtils.lerp(-0.28, -0.68, kRec);
            targetAxeHandRotX = THREE.MathUtils.lerp(1.42, 1.68, kRec);
            targetAxeHandRotY = THREE.MathUtils.lerp(1.26, 0.14, kRec);
            targetAxeHandRotZ = THREE.MathUtils.lerp(0.28, 0.16, kRec);
          }
        }
      } else if (handMode === 'pickaxe') {
        // Two-Handed Pickaxe Armor-Piercing Hook Counter
        if (cDir === 'left' || cDir === 'right') {
          const isLeft = cDir === 'left';
          if (cu < 0.18) {
            cArmRX = -1.52; cArmRY = isLeft ? -0.36 : 0.44; cArmRZ = isLeft ? 0.24 : -0.28; cForearmR = -1.04;
            targetPickHandRotX = 1.52; targetPickHandRotY = 0.12; targetPickHandRotZ = isLeft ? 0.52 : -0.58;
          } else if (cu < 0.50) {
            cArmRX = THREE.MathUtils.lerp(-1.52, -0.92, kSnap) + hitPushBack;
            cArmRY = THREE.MathUtils.lerp(isLeft ? -0.36 : 0.44, isLeft ? 0.46 : -0.48, kSnap);
            cArmRZ = THREE.MathUtils.lerp(isLeft ? 0.24 : -0.28, isLeft ? -0.32 : 0.24, kSnap);
            cForearmR = THREE.MathUtils.lerp(-1.04, -0.24, kSnap) - hitEnv * 0.20;
            targetPickHandRotX = THREE.MathUtils.lerp(1.52, 2.34, kSnap) - hitEnv * 0.14;
            targetPickHandRotY = 0.10;
            targetPickHandRotZ = THREE.MathUtils.lerp(isLeft ? 0.52 : -0.58, isLeft ? -0.44 : 0.48, kSnap);
          } else {
            cArmRX = THREE.MathUtils.lerp(-0.92, -0.66, kRec);
            cArmRY = THREE.MathUtils.lerp(isLeft ? 0.46 : -0.48, 0.30, kRec);
            cArmRZ = THREE.MathUtils.lerp(isLeft ? -0.32 : 0.24, -0.18, kRec);
            cForearmR = THREE.MathUtils.lerp(-0.24, -0.78, kRec);
            targetPickHandRotX = THREE.MathUtils.lerp(2.34, 1.72, kRec);
            targetPickHandRotZ = THREE.MathUtils.lerp(isLeft ? -0.44 : 0.48, -0.04, kRec);
          }
        } else {
          const isBack = cDir === 'back';
          if (cu < 0.18) {
            cArmRX = isBack ? -2.44 : 0.14;
            cArmRY = 0.26; cArmRZ = -0.16; cForearmR = -1.12;
            targetPickHandRotX = isBack ? 1.24 : 2.32;
          } else if (cu < 0.50) {
            cArmRX = THREE.MathUtils.lerp(isBack ? -2.44 : 0.14, isBack ? -0.52 : -1.94, kSnap) + hitPushBack;
            cArmRY = THREE.MathUtils.lerp(0.26, 0.08, kSnap);
            cForearmR = THREE.MathUtils.lerp(-1.12, -0.24, kSnap) - hitEnv * 0.20;
            targetPickHandRotX = THREE.MathUtils.lerp(isBack ? 1.24 : 2.32, isBack ? 2.52 : 1.44, kSnap) - hitEnv * 0.14;
          } else {
            cArmRX = THREE.MathUtils.lerp(isBack ? -0.52 : -1.94, -0.66, kRec);
            cArmRY = THREE.MathUtils.lerp(0.08, 0.30, kRec);
            cForearmR = THREE.MathUtils.lerp(-0.24, -0.78, kRec);
            targetPickHandRotX = THREE.MathUtils.lerp(isBack ? 2.52 : 1.44, 1.72, kRec);
          }
        }
      } else if (handMode === 'shovel') {
        // Two-Handed Shovel Sweeping Bash / Bayonet Thrust / Rising Scoop
        if (cDir === 'left' || cDir === 'right') {
          const isLeft = cDir === 'left';
          if (cu < 0.18) {
            cArmRX = -1.36; cArmRY = isLeft ? -0.34 : 0.42; cForearmR = -1.04;
            targetShovelRightRotX = 1.74; targetShovelRightRotZ = isLeft ? 0.64 : -0.68;
          } else if (cu < 0.50) {
            cArmRX = THREE.MathUtils.lerp(-1.36, -0.88, kSnap) + hitPushBack;
            cArmRY = THREE.MathUtils.lerp(isLeft ? -0.34 : 0.42, isLeft ? 0.48 : -0.50, kSnap);
            cForearmR = THREE.MathUtils.lerp(-1.04, -0.26, kSnap) - hitEnv * 0.18;
            targetShovelRightRotX = THREE.MathUtils.lerp(1.74, 2.22, kSnap) - hitEnv * 0.12;
            targetShovelRightRotZ = THREE.MathUtils.lerp(isLeft ? 0.64 : -0.68, isLeft ? -0.52 : 0.52, kSnap);
          } else {
            cArmRX = THREE.MathUtils.lerp(-0.88, -0.60, kRec);
            cArmRY = THREE.MathUtils.lerp(isLeft ? 0.48 : -0.50, 0.28, kRec);
            cForearmR = THREE.MathUtils.lerp(-0.26, -0.68, kRec);
            targetShovelRightRotX = THREE.MathUtils.lerp(2.22, 1.96, kRec);
            targetShovelRightRotZ = THREE.MathUtils.lerp(isLeft ? -0.52 : 0.52, 0.02, kRec);
          }
        } else if (cDir === 'back') {
          // Bayonet Shovel Thrust
          if (cu < 0.18) {
            cArmRX = 0.16; cArmRY = 0.24; cForearmR = -1.42;
            targetShovelRightRotX = 1.54;
          } else if (cu < 0.50) {
            cArmRX = THREE.MathUtils.lerp(0.16, -1.48 * sReach, kSnap) + hitPushBack;
            cArmRY = THREE.MathUtils.lerp(0.24, 0.06, kSnap);
            cForearmR = THREE.MathUtils.lerp(-1.42, -0.10, kSnap) - hitEnv * 0.18;
            targetShovelRightRotX = 1.54 - hitEnv * 0.10;
          } else {
            cArmRX = THREE.MathUtils.lerp(-1.48 * sReach, -0.60, kRec);
            cArmRY = THREE.MathUtils.lerp(0.06, 0.28, kRec);
            cForearmR = THREE.MathUtils.lerp(-0.10, -0.68, kRec);
            targetShovelRightRotX = THREE.MathUtils.lerp(1.54, 1.96, kRec);
          }
        } else {
          // 'front' rising scoop uppercut
          if (cu < 0.18) {
            cArmRX = 0.24; cArmRY = 0.30; cForearmR = -0.94;
            targetShovelRightRotX = 2.46;
          } else if (cu < 0.50) {
            cArmRX = THREE.MathUtils.lerp(0.24, -2.02, kSnap) + hitPushBack;
            cArmRY = THREE.MathUtils.lerp(0.30, -0.12, kSnap);
            cForearmR = THREE.MathUtils.lerp(-0.94, -0.26, kSnap) - hitEnv * 0.18;
            targetShovelRightRotX = THREE.MathUtils.lerp(2.46, 1.62, kSnap) - hitEnv * 0.12;
          } else {
            cArmRX = THREE.MathUtils.lerp(-2.02, -0.60, kRec);
            cArmRY = THREE.MathUtils.lerp(-0.12, 0.28, kRec);
            cForearmR = THREE.MathUtils.lerp(-0.26, -0.68, kRec);
            targetShovelRightRotX = THREE.MathUtils.lerp(1.62, 1.96, kRec);
          }
        }
      } else {
        // 'unarmed': Crisp Martial / Boxing Counters matching dodge side (Left slip -> Right cross, Right slip -> Left hook, Back -> Rear straight, Front -> Rising uppercut)
        if (cDir === 'left') {
          if (cu < 0.18) {
            cArmRX = THREE.MathUtils.lerp(rightArmTargetX, 0.18, kCoil);
            cArmRY = -0.22; cArmRZ = -0.16; cForearmR = -1.44;
          } else if (cu < 0.50) {
            cArmRX = THREE.MathUtils.lerp(0.18, -1.62 * sReach, kSnap) + hitPushBack;
            cArmRY = THREE.MathUtils.lerp(-0.22, 0.28, kSnap);
            cArmRZ = THREE.MathUtils.lerp(-0.16, 0.04, kSnap);
            cForearmR = THREE.MathUtils.lerp(-1.44, -0.06, kSnap) - hitEnv * 0.24;
          } else {
            cArmRX = THREE.MathUtils.lerp(-1.62 * sReach, -0.62, kRec);
            cArmRY = THREE.MathUtils.lerp(0.28, 0.14, kRec);
            cArmRZ = -0.06;
            cForearmR = THREE.MathUtils.lerp(-0.06, -1.16, kRec);
          }
          cArmLX = -1.14; cArmLY = -0.34; cArmLZ = 0.28; cForearmL = -1.62;
        } else if (cDir === 'right') {
          // Mirror Boxing Counter: Left Lead Hook while Right Hand Guards Chin!
          cChestRotY = THREE.MathUtils.lerp(-0.24 * kCoil, 0.36, kSnap) * (1 - kRec * 0.72);
          if (cu < 0.18) {
            cArmLX = THREE.MathUtils.lerp(leftArmTargetX, -0.78, kCoil);
            cArmLY = 0.44; cArmLZ = 0.36; cForearmL = -1.34;
          } else if (cu < 0.50) {
            cArmLX = THREE.MathUtils.lerp(-0.78, -1.48 * sReach, kSnap) + hitPushBack;
            cArmLY = THREE.MathUtils.lerp(0.44, -0.58, kSnap);
            cArmLZ = THREE.MathUtils.lerp(0.36, -0.12, kSnap);
            cForearmL = THREE.MathUtils.lerp(-1.34, -0.92, kSnap) - hitEnv * 0.24;
          } else {
            cArmLX = THREE.MathUtils.lerp(-1.48 * sReach, -0.74, kRec);
            cArmLY = THREE.MathUtils.lerp(-0.58, -0.32, kRec);
            cArmLZ = 0.26;
            cForearmL = THREE.MathUtils.lerp(-0.92, -1.24, kRec);
          }
          cArmRX = -1.16; cArmRY = 0.34; cArmRZ = -0.28; cForearmR = -1.64;
        } else if (cDir === 'back') {
          // Explosive Rear Straight Cross off Backstep
          if (cu < 0.18) {
            cArmRX = 0.24; cArmRY = -0.24; cArmRZ = -0.18; cForearmR = -1.48;
          } else if (cu < 0.50) {
            cArmRX = THREE.MathUtils.lerp(0.24, -1.64 * sReach, kSnap) + hitPushBack;
            cArmRY = THREE.MathUtils.lerp(-0.24, 0.24, kSnap);
            cArmRZ = THREE.MathUtils.lerp(-0.18, 0.02, kSnap);
            cForearmR = THREE.MathUtils.lerp(-1.48, -0.05, kSnap) - hitEnv * 0.24;
          } else {
            cArmRX = THREE.MathUtils.lerp(-1.64 * sReach, -0.64, kRec);
            cArmRY = THREE.MathUtils.lerp(0.24, 0.14, kRec);
            cForearmR = THREE.MathUtils.lerp(-0.05, -1.14, kRec);
          }
          cArmLX = -1.12; cArmLY = -0.30; cArmLZ = 0.28; cForearmL = -1.52;
        } else {
          // 'front': Rising Body-Momentum Boxing Uppercut
          if (cu < 0.18) {
            cArmRX = 0.36; cArmRY = 0.18; cArmRZ = -0.24; cForearmR = -1.56;
          } else if (cu < 0.50) {
            cArmRX = THREE.MathUtils.lerp(0.36, -1.78, kSnap) + hitPushBack;
            cArmRY = THREE.MathUtils.lerp(0.18, -0.18, kSnap);
            cArmRZ = THREE.MathUtils.lerp(-0.24, 0.12, kSnap);
            cForearmR = THREE.MathUtils.lerp(-1.56, -1.12, kSnap) - hitEnv * 0.22;
          } else {
            cArmRX = THREE.MathUtils.lerp(-1.78, -0.68, kRec);
            cArmRY = THREE.MathUtils.lerp(-0.18, 0.18, kRec);
            cForearmR = THREE.MathUtils.lerp(-1.12, -1.24, kRec);
          }
          cArmLX = -1.18; cArmLY = -0.34; cArmLZ = 0.26; cForearmL = -1.56;
        }
      }

      // Two-Handed Left-Hand Shaft IK Lock during Counter-Attacks with Axe, Pickaxe, or Shovel
      if (handMode === 'axe' || handMode === 'pickaxe' || handMode === 'shovel') {
        const protractL = Math.max(0.24, shoulderX * 0.82);
        const protractR = Math.max(0.24, shoulderX * 0.84);
        targetShoulderLX = THREE.MathUtils.lerp(targetShoulderLX, protractL, cw);
        targetShoulderRX = THREE.MathUtils.lerp(targetShoulderRX, -protractR, cw);

        const hPosX = handMode === 'pickaxe' ? targetPickHandPosX : handMode === 'axe' ? targetAxeHandPosX : targetShovelRightPosX;
        const hPosY = handMode === 'pickaxe' ? targetPickHandPosY : handMode === 'axe' ? targetAxeHandPosY : targetShovelRightPosY;
        const hPosZ = handMode === 'pickaxe' ? targetPickHandPosZ : handMode === 'axe' ? targetAxeHandPosZ : targetShovelRightPosZ;
        const hRotX = handMode === 'pickaxe' ? targetPickHandRotX : handMode === 'axe' ? targetAxeHandRotX : targetShovelRightRotX;
        const hRotY = handMode === 'pickaxe' ? targetPickHandRotY : handMode === 'axe' ? targetAxeHandRotY : targetShovelRightRotY;
        const hRotZ = handMode === 'pickaxe' ? targetPickHandRotZ : handMode === 'axe' ? targetAxeHandRotZ : targetShovelRightRotZ;
        const shaftGripY = handMode === 'pickaxe' ? 0.125 : handMode === 'axe' ? -0.095 : 0.145;

        _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);
        _pkArmQuatR.setFromEuler(_pkEuler.set(cArmRX, cArmRY, cArmRZ, 'XYZ'));
        _pkElbowPos.set(0, -0.345, 0).applyQuaternion(_pkArmQuatR).add(_ikShoulderR);
        _pkForearmQuatR.copy(_pkArmQuatR).multiply(_pkTiltQuat.setFromAxisAngle(_pkAxisX, cForearmR));
        _pkHandPos.set(hPosX, hPosY, hPosZ).applyQuaternion(_pkForearmQuatR).add(_pkElbowPos);
        _pkToolQuat.copy(_pkForearmQuatR).multiply(_pkTiltQuat.setFromEuler(_pkEuler.set(hRotX, hRotY, hRotZ, 'XYZ')));
        _pkLeftGripTarget.set(0, shaftGripY, 0).applyQuaternion(_pkToolQuat).add(_pkHandPos);

        _ikShoulderL.set(targetShoulderLX, targetShoulderLY, targetShoulderLZ);
        const ikForearmL = solveTwoBoneArmIK(
          _ikShoulderL,
          _pkLeftGripTarget,
          _ikPoleL,
          0.345,
          0.315,
          _ikEulerOut
        );
        cArmLX = unwrapAngleNear(_ikEulerOut.x, cArmLX);
        cArmLY = unwrapAngleNear(_ikEulerOut.y, cArmLY);
        cArmLZ = unwrapAngleNear(_ikEulerOut.z, cArmLZ);
        cForearmL = ikForearmL;
      }

      // Head Gaze Counter-Rotation (keeps eyes fixed forward on the enemy during torso coil & whip)
      const cHeadRotX = lookPitch - (cBodyRotX + cChestRotX) * 0.56 - 0.12 * crouchW;
      const cHeadRotY = headLookYaw - cBodyRotY * 0.90;
      const cHeadRotZ = -cBodyRotZ * 0.54;

      targetBodyY = THREE.MathUtils.lerp(targetBodyY, cBodyY, cw);
      targetBodyZ = THREE.MathUtils.lerp(targetBodyZ, cBodyZ, cw);
      targetBodyRotX = THREE.MathUtils.lerp(targetBodyRotX, cBodyRotX, cw);
      targetBodyRotY = THREE.MathUtils.lerp(targetBodyRotY, cBodyRotY, cw);
      targetBodyRotZ = THREE.MathUtils.lerp(targetBodyRotZ, cBodyRotZ, cw);
      targetChestRotX = THREE.MathUtils.lerp(targetChestRotX, cChestRotX, cw);
      targetChestRotY = THREE.MathUtils.lerp(targetChestRotY, cChestRotY, cw);
      targetHeadRotX = THREE.MathUtils.lerp(targetHeadRotX, cHeadRotX, cw);
      targetHeadRotY = THREE.MathUtils.lerp(targetHeadRotY, cHeadRotY, cw);
      targetHeadRotZ = THREE.MathUtils.lerp(targetHeadRotZ, cHeadRotZ, cw);

      leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, cArmLX, cw);
      leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, cArmLY, cw);
      leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, cArmLZ, cw);
      leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, cForearmL, cw);
      rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, cArmRX, cw);
      rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, cArmRY, cw);
      rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, cArmRZ, cw);
      rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, cForearmR, cw);

      targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, cThighLX, cw);
      targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, cKneeL, cw);
      targetLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, cFootL, cw);
      targetLeftLegY = THREE.MathUtils.lerp(targetLeftLegY, cLegLY, cw);
      targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, cLegLZ, cw);
      targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, cThighRX, cw);
      targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, cKneeR, cw);
      targetRightFootX = THREE.MathUtils.lerp(targetRightFootX, cFootR, cw);
      targetRightLegY = THREE.MathUtils.lerp(targetRightLegY, cLegRY, cw);
      targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, cLegRZ, cw);
    }

    // 4.61. Dedicated 3-Hit Kick Combo Choreography (Front Push -> Roundhouse Whip -> Turning Side Thrust)
    const kickMask =
      anim.kickBlend *
      rampDown01(0.04, 0.30, anim.dodgeBlend) *
      rampDown01(0.04, 0.30, anim.counterAttackBlend);
    if (kickMask > 0.004) {
      const kw = kickMask;
      const ku = THREE.MathUtils.clamp(t?.kickProgress ?? 0, 0, 1);
      const kCombo = anim.kickComboIndex;
      const crouchAwareKickY = standingBodyY - crouchDropY * 0.45;
      const hasHeldHandItem = activeToolId > 0 || Boolean(props.selectedBlock && props.selectedBlock > 0);

      let kBodyY = crouchAwareKickY;
      let kBodyX = 0;
      let kBodyZ = 0;
      let kBodyRotX = 0;
      let kBodyRotY = 0;
      let kBodyRotZ = 0;
      let kChestRotX = 0;
      let kChestRotY = 0;

      let kThighLX = 0, kKneeL = 0, kFootL = 0, kLegLY = 0, kLegLZ = 0;
      let kThighRX = 0, kKneeR = 0, kFootR = 0, kLegRY = 0, kLegRZ = 0;

      let kArmLX = leftArmTargetX, kArmLY = leftArmTargetY, kArmLZ = leftArmTargetZ, kForearmL = leftForearmTargetX;
      let kArmRX = rightArmTargetX, kArmRY = rightArmTargetY, kArmRZ = rightArmTargetZ, kForearmR = rightForearmTargetX;

      if (kCombo === 0) {
        // Kick 0: Front Push / Snap Kick (Right leg chambers & snaps forward; Left leg anchors cleanly)
        const pCham = ku < 0.22 ? ease5(ku / 0.22) : ku < 0.68 ? 1 : 1 - ease5((ku - 0.68) / 0.32);
        const pSnap =
          ku < 0.16
            ? 0
            : ku < 0.36
            ? ease5((ku - 0.16) / 0.20)
            : ku < 0.50
            ? 1
            : ku < 0.78
            ? 1 - ease5((ku - 0.50) / 0.28)
            : 0;

        kThighLX = -0.14 * pCham;
        kKneeL = 0.24 * pCham;
        kLegLY = 0.16 * pCham;
        kLegLZ = 0.06 * pCham;

        const stanceH0 = 0.375 * Math.cos(kThighLX) + 0.375 * Math.cos(kThighLX + kKneeL);
        kBodyY = crouchAwareKickY - Math.max(0, 0.750 - stanceH0) * legLenScale;
        kBodyZ = 0.08 * pSnap;
        kBodyRotX = -0.10 * pCham - 0.14 * pSnap;
        kBodyRotY = 0.14 * pCham + 0.16 * pSnap;
        kBodyRotZ = -0.06 * pSnap;
        kChestRotX = -0.06 * pSnap;
        kChestRotY = -0.18 * pSnap;

        kFootL = -kBodyRotX - kThighLX - kKneeL;

        kThighRX = -1.36 * pCham - 0.26 * pSnap;
        kKneeR = 1.88 * pCham - 1.82 * pSnap;
        kFootR = 0.30 * pCham - 0.58 * pSnap;
        kLegRY = -0.06 * pSnap;
        kLegRZ = -0.05 * pCham;

        if (!hasHeldHandItem) {
          kArmLX = -1.16 * pCham; kArmLY = -0.26 * pCham; kArmLZ = 0.24 * pCham; kForearmL = -1.52 * pCham;
          kArmRX = -0.84 * pCham + 1.42 * pSnap; kArmRY = 0.22 * pCham; kArmRZ = -0.22 * pCham - 0.14 * pSnap;
          kForearmR = -1.48 * pCham + 1.02 * pSnap;
        } else {
          kArmLX = leftArmTargetX - 0.22 * pSnap;
          kArmRX = rightArmTargetX + 0.28 * pSnap;
        }
      } else if (kCombo === 1) {
        // Kick 1: Left Mid-High Roundhouse Whip Kick (Right foot pivots outward; Left shin whips horizontally)
        const pCham = ku < 0.24 ? ease5(ku / 0.24) : ku < 0.68 ? 1 : 1 - ease5((ku - 0.68) / 0.32);
        const pWhip =
          ku < 0.18
            ? 0
            : ku < 0.38
            ? 1 - Math.pow(1 - (ku - 0.18) / 0.20, 2.6)
            : ku < 0.52
            ? 1
            : ku < 0.80
            ? 1 - ease5((ku - 0.52) / 0.28)
            : 0;

        kThighRX = -0.16 * pCham;
        kKneeR = 0.28 * pCham;
        kLegRY = 0.56 * pCham;
        kLegRZ = -0.08 * pCham;

        const stanceH1 = 0.375 * Math.cos(kThighRX) + 0.375 * Math.cos(kThighRX + kKneeR);
        kBodyY = crouchAwareKickY - Math.max(0, 0.750 - stanceH1) * legLenScale;
        kBodyX = -0.05 * pWhip;
        kBodyZ = 0.05 * pWhip;
        kBodyRotX = -0.10 * pCham - 0.08 * pWhip;
        kBodyRotY = -0.44 * pCham - 0.42 * pWhip;
        kBodyRotZ = 0.16 * pCham + 0.14 * pWhip;
        kChestRotX = 0.06 * pWhip;
        kChestRotY = 0.18 * pWhip;

        kFootR = -kBodyRotX - kThighRX - kKneeR;

        kThighLX = -1.16 * pCham - 0.30 * pWhip;
        kKneeL = 1.72 * pCham - 1.64 * pWhip;
        kFootL = 0.42 * pWhip;
        kLegLY = -0.34 * pWhip;
        kLegLZ = 0.62 * pCham + 0.22 * pWhip;

        if (!hasHeldHandItem) {
          kArmLX = -0.82 * pCham + 1.24 * pWhip; kArmLY = -0.24 * pCham; kArmLZ = 0.24 * pCham + 0.22 * pWhip;
          kForearmL = -1.42 * pCham + 0.92 * pWhip;
          kArmRX = -1.18 * pCham; kArmRY = 0.34 * pCham; kArmRZ = -0.24 * pCham; kForearmR = -1.62 * pCham;
        } else {
          kArmLX = leftArmTargetX + 0.24 * pWhip;
          kArmRX = rightArmTargetX - 0.16 * pWhip;
        }
      } else {
        // Kick 2: Heavy Turning Right Side-Thrust Kick (Left leg anchors & turns; Right heel drives cleanly through target)
        const pCham = ku < 0.26 ? ease5(ku / 0.26) : ku < 0.72 ? 1 : 1 - ease5((ku - 0.72) / 0.28);
        const pThrust =
          ku < 0.20
            ? 0
            : ku < 0.40
            ? 1 - Math.pow(1 - (ku - 0.20) / 0.20, 2.5)
            : ku < 0.58
            ? 1
            : ku < 0.84
            ? 1 - ease5((ku - 0.58) / 0.26)
            : 0;

        kThighLX = -0.20 * pCham;
        kKneeL = 0.36 * pCham;
        kLegLY = 0.72 * pCham;
        kLegLZ = 0.10 * pCham;

        const stanceH2 = 0.375 * Math.cos(kThighLX) + 0.375 * Math.cos(kThighLX + kKneeL);
        kBodyY = crouchAwareKickY - Math.max(0, 0.750 - stanceH2) * legLenScale;
        kBodyX = 0.06 * pThrust;
        kBodyZ = 0.09 * pThrust;
        kBodyRotX = -0.08 * pCham - 0.08 * pThrust;
        kBodyRotY = 0.62 * pCham + 0.42 * pThrust;
        kBodyRotZ = -0.20 * pCham - 0.16 * pThrust;
        kChestRotX = 0.06 * pThrust;
        kChestRotY = -0.20 * pThrust;

        kFootL = -kBodyRotX - kThighLX - kKneeL;

        kThighRX = -0.78 * pCham - 0.38 * pThrust;
        kKneeR = 1.94 * pCham - 1.88 * pThrust;
        kFootR = -0.34 * pThrust;
        kLegRY = 0.36 * pCham;
        kLegRZ = -0.84 * pCham - 0.28 * pThrust;

        if (!hasHeldHandItem) {
          kArmLX = -1.24 * pCham; kArmLY = -0.32 * pCham; kArmLZ = 0.28 * pCham; kForearmL = -1.62 * pCham;
          kArmRX = -0.78 * pCham + 1.28 * pThrust; kArmRY = 0.24 * pCham; kArmRZ = -0.26 * pCham - 0.24 * pThrust;
          kForearmR = -1.46 * pCham + 0.96 * pThrust;
        } else {
          kArmLX = leftArmTargetX - 0.18 * pThrust;
          kArmRX = rightArmTargetX + 0.26 * pThrust;
        }
      }

      const kHeadRotX = lookPitch - (kBodyRotX + kChestRotX) * 0.55;
      const kHeadRotY = headLookYaw - kBodyRotY * 0.92;
      const kHeadRotZ = -kBodyRotZ * 0.95;

      targetBodyX = THREE.MathUtils.lerp(targetBodyX, kBodyX, kw);
      targetBodyY = THREE.MathUtils.lerp(targetBodyY, kBodyY, kw);
      targetBodyZ = THREE.MathUtils.lerp(targetBodyZ, kBodyZ, kw);
      targetBodyRotX = THREE.MathUtils.lerp(targetBodyRotX, kBodyRotX, kw);
      targetBodyRotY = THREE.MathUtils.lerp(targetBodyRotY, kBodyRotY, kw);
      targetBodyRotZ = THREE.MathUtils.lerp(targetBodyRotZ, kBodyRotZ, kw);
      targetChestRotX = THREE.MathUtils.lerp(targetChestRotX, kChestRotX, kw);
      targetChestRotY = THREE.MathUtils.lerp(targetChestRotY, kChestRotY, kw);
      targetHeadRotX = THREE.MathUtils.lerp(targetHeadRotX, kHeadRotX, kw);
      targetHeadRotY = THREE.MathUtils.lerp(targetHeadRotY, kHeadRotY, kw);
      targetHeadRotZ = THREE.MathUtils.lerp(targetHeadRotZ, kHeadRotZ, kw);

      leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, kArmLX, kw);
      leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, kArmLY, kw);
      leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, kArmLZ, kw);
      leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, kForearmL, kw);
      rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, kArmRX, kw);
      rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, kArmRY, kw);
      rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, kArmRZ, kw);
      rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, kForearmR, kw);

      targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, kThighLX, kw);
      targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, kKneeL, kw);
      targetLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, kFootL, kw);
      targetLeftLegY = THREE.MathUtils.lerp(targetLeftLegY, kLegLY, kw);
      targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, kLegLZ, kw);
      targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, kThighRX, kw);
      targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, kKneeR, kw);
      targetRightFootX = THREE.MathUtils.lerp(targetRightFootX, kFootR, kw);
      targetRightLegY = THREE.MathUtils.lerp(targetRightLegY, kLegRY, kw);
      targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, kLegRZ, kw);
    }

    // 4.62. Dynamic Turn-In-Place Leg Stepping, Grounded Stance Pivot & Weight Shift
    const turnStepW =
      anim.turnBlend *
      locomotionW *
      (1 - waterPoseW) *
      (1 - anim.jumpLerp) *
      (1 - cfW) *
      (1 - anim.desperateFallLerp) *
      (1 - anim.landingLerp * 0.75) *
      (1 - anim.stopBrakeLerp) *
      (1 - anim.dodgeBlend) *
      (1 - anim.counterAttackBlend) *
      (1 - anim.kickBlend) *
      (activeFinisherRole === 'none' ? 1 : 0) *
      (1 - anim.moveLerp * 0.85);

    if (turnStepW > 0.004) {
      const tp = anim.turnPhase;
      const tDir = anim.turnDirSign; // +1 = turning LEFT (+Y), -1 = turning RIGHT (-Y)
      const leadIsLeft = tDir > 0;
      const half = tp < Math.PI ? 0 : 1;
      const u = (tp % Math.PI) / Math.PI;
      const lift = Math.sin(u * Math.PI);
      const sweep = 0.5 - 0.5 * Math.cos(u * Math.PI);

      // Lead foot steps out/into the turn on half 0, plants and unwinds on half 1
      // Trail foot anchors/pivots on half 0, lifts and squares up on half 1 (100% C0-continuous across π & 2π)
      const leadThigh = half === 0 ? -0.25 * lift - 0.04 * u : -0.04 * (1 - sweep);
      const leadKnee = half === 0 ? 0.08 + 0.56 * lift + 0.08 * u : 0.16 * (1 - sweep) + 0.08 * sweep;
      const leadLegZMag = half === 0 ? 0.085 * lift + 0.035 * u : 0.035 * (1 - sweep);
      const leadLegY = tDir * (half === 0 ? 0.25 * sweep : 0.25 * (1 - sweep));
      const leadLift = half === 0 ? lift : 0;

      const trailThigh = half === 0 ? -0.04 * sweep : -0.04 * (1 - sweep) - 0.23 * lift;
      const trailKnee = half === 0 ? 0.08 + 0.10 * sweep : THREE.MathUtils.lerp(0.18, 0.08, sweep) + 0.54 * lift;
      const trailLegZMag = half === 0 ? -0.02 * sweep : -0.02 * (1 - sweep) + 0.075 * lift;
      const trailLegY = -tDir * (half === 0 ? 0.21 * sweep : 0.21 * (1 - sweep));
      const trailLift = half === 1 ? lift : 0;

      const tLeftThigh = leadIsLeft ? leadThigh : trailThigh;
      const tLeftKnee = leadIsLeft ? leadKnee : trailKnee;
      const tLeftLegZ = leadIsLeft ? leadLegZMag : trailLegZMag;
      const tLeftLegY = leadIsLeft ? leadLegY : trailLegY;
      const tLeftLift = leadIsLeft ? leadLift : trailLift;

      const tRightThigh = leadIsLeft ? trailThigh : leadThigh;
      const tRightKnee = leadIsLeft ? trailKnee : leadKnee;
      const tRightLegZ = -(leadIsLeft ? trailLegZMag : leadLegZMag);
      const tRightLegY = leadIsLeft ? trailLegY : leadLegY;
      const tRightLift = leadIsLeft ? trailLift : leadLift;

      // Exact hip drop from planted stance leg so sole stays firmly on ground without floating/sinking
      const stanceThigh = half === 0 ? trailThigh : leadThigh;
      const stanceKnee = half === 0 ? trailKnee : leadKnee;
      const stanceHipH = 0.375 * Math.cos(stanceThigh) + 0.375 * Math.cos(stanceThigh + stanceKnee);
      const turnHipDrop = Math.max(0, 0.750 - stanceHipH) * legLenScale;

      // Weight shifts laterally onto whichever foot is planted
      const stanceSideX = half === 0 ? -tDir : tDir;
      const turnWeightShiftX = stanceSideX * 0.032 * lift;
      const turnBodyRollZ = stanceSideX * 0.022 * lift;
      const turnPelvisYaw = -tDir * 0.065 * Math.sin(tp);
      const turnChestLeadYaw = tDir * 0.075 * (0.4 + 0.6 * lift);

      targetBodyX += turnWeightShiftX * turnStepW;
      targetBodyY -= turnHipDrop * turnStepW;
      targetBodyRotZ += turnBodyRollZ * turnStepW;
      targetBodyRotY += turnPelvisYaw * turnStepW;
      targetChestRotY += turnChestLeadYaw * turnStepW;
      targetHeadRotY -= turnPelvisYaw * 0.92 * turnStepW;
      targetHeadRotZ -= turnBodyRollZ * turnStepW;

      const tLeftFoot = -targetBodyRotX - tLeftThigh - tLeftKnee + 0.14 * tLeftLift;
      const tRightFoot = -targetBodyRotX - tRightThigh - tRightKnee + 0.14 * tRightLift;

      targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, tLeftThigh + crouchThighAngle * anim.crouchLerp * 0.35, turnStepW);
      targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, tLeftKnee + crouchKneeAngle * anim.crouchLerp * 0.35, turnStepW);
      targetLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, tLeftFoot, turnStepW);
      targetLeftLegY = THREE.MathUtils.lerp(targetLeftLegY, tLeftLegY, turnStepW);
      targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, tLeftLegZ, turnStepW);

      targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, tRightThigh + crouchThighAngle * anim.crouchLerp * 0.35, turnStepW);
      targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, tRightKnee + crouchKneeAngle * anim.crouchLerp * 0.35, turnStepW);
      targetRightFootX = THREE.MathUtils.lerp(targetRightFootX, tRightFoot, turnStepW);
      targetRightLegY = THREE.MathUtils.lerp(targetRightLegY, tRightLegY, turnStepW);
      targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, tRightLegZ, turnStepW);

      // Subtle natural arm counterbalance when unarmed & idle
      const canTurnArms =
        !anim.isSwinging &&
        !isSwordDrawnOrDrawing &&
        !isPickaxeReady &&
        !isAxeReady &&
        !isShovelReady &&
        !isBowSelectedEffective &&
        !anim.isHolsteringBow &&
        anim.shieldBlockBlend < 0.05 &&
        anim.combatStanceLegBlend < 0.1 &&
        anim.brawlerStanceLegBlend < 0.1 &&
        pettingProg <= 0.01 &&
        activeToolId <= 0;
      if (canTurnArms) {
        const armCounterSwing = (half === 0 ? -tDir : tDir) * 0.12 * lift;
        leftArmTargetX += armCounterSwing * turnStepW;
        rightArmTargetX -= armCounterSwing * turnStepW;
        leftArmTargetZ += 0.045 * lift * turnStepW;
        rightArmTargetZ -= 0.045 * lift * turnStepW;
        leftForearmTargetX -= 0.10 * lift * turnStepW;
        rightForearmTargetX -= 0.10 * lift * turnStepW;
      }
    }

    // 4.63. MGSV Wall/Block Cover, Corner Peek, Wall Knock, Decoy Toss, Prone Crawl, Dolphin Dive, CQC & NPC Unconscious/Held-Up
    const stealthCoverW =
      anim.coverLerp *
      (1 - waterPoseW) *
      (1 - anim.dodgeBlend) *
      (1 - anim.counterAttackBlend) *
      (1 - anim.kickBlend) *
      (1 - anim.proneLerp) *
      (activeFinisherRole === 'none' ? 1 : 0);

    if (stealthCoverW > 0.005) {
      const peek = anim.coverPeekSmooth; // -1 left corner, +1 right corner
      const absPeek = Math.abs(peek);
      const leftPeek = smooth01((-peek - 0.04) / 0.96);
      const rightPeek = smooth01((peek - 0.04) / 0.96);
      const anyPeek = smooth01((absPeek - 0.04) / 0.96);
      const isLowCover = (t?.wallHeight ?? 2) <= 1 || isCrouchEffective;
      const wallSidleSin = Math.sin(anim.walkTime) * anim.moveLerp;
      const idleGlanceYaw =
        THREE.MathUtils.clamp((t?.headYawRelative ?? 0) * 0.45, -0.65, 0.65) +
        Math.sin(anim.coverGlanceTime * 0.85) * 0.24;
      const wallGlanceYaw = THREE.MathUtils.lerp(idleGlanceYaw, peek * 0.56, anyPeek);

      // Pull back flush against wall behind character (-Z), press chest upright/flat, compact legs
      const coverBodyY = isLowCover
        ? standingBodyY - 0.30 * legLenScale
        : standingBodyY - 0.055 * legLenScale;
      const coverBodyRotX = isLowCover ? 0.14 : -0.05;
      const coverBodyRotZ = -peek * 0.21;
      const coverBodyX = peek * 0.24;
      const coverBodyZ = -0.11 + absPeek * 0.05;

      // Smooth C1-continuous transition between flat-wall brace and corner-grip peeking
      const idleArmL = 0.26 + wallSidleSin * 0.08;
      const idleArmR = 0.26 - wallSidleSin * 0.08;
      const cLeftArmX =
        idleArmL + leftPeek * (-0.34 - idleArmL) + rightPeek * (0.32 - idleArmL);
      const cRightArmX =
        idleArmR + rightPeek * (-0.34 - idleArmR) + leftPeek * (0.32 - idleArmR);
      const idleForearm = -0.44 - Math.abs(wallSidleSin) * 0.12;
      const cLeftForearm =
        idleForearm + leftPeek * (-0.88 - idleForearm) + rightPeek * (-1.04 - idleForearm);
      const cRightForearm =
        idleForearm + rightPeek * (-0.88 - idleForearm) + leftPeek * (-1.04 - idleForearm);

      targetBodyX = THREE.MathUtils.lerp(targetBodyX, coverBodyX, stealthCoverW);
      targetBodyY = THREE.MathUtils.lerp(targetBodyY, coverBodyY, stealthCoverW);
      targetBodyZ = THREE.MathUtils.lerp(targetBodyZ, coverBodyZ, stealthCoverW);
      targetBodyRotX = THREE.MathUtils.lerp(targetBodyRotX, coverBodyRotX, stealthCoverW);
      targetBodyRotY = THREE.MathUtils.lerp(targetBodyRotY, peek * 0.14, stealthCoverW);
      targetBodyRotZ = THREE.MathUtils.lerp(targetBodyRotZ, coverBodyRotZ, stealthCoverW);
      targetChestRotX = THREE.MathUtils.lerp(targetChestRotX, isLowCover ? 0.16 : -0.04, stealthCoverW);
      targetChestRotY = THREE.MathUtils.lerp(targetChestRotY, peek * 0.36, stealthCoverW);
      targetHeadRotX = THREE.MathUtils.lerp(targetHeadRotX, lookPitch * 0.55 - 0.04, stealthCoverW);
      targetHeadRotY = THREE.MathUtils.lerp(targetHeadRotY, wallGlanceYaw, stealthCoverW);

      targetShoulderLZ += 0.028 * stealthCoverW;
      targetShoulderRZ += 0.028 * stealthCoverW;

      leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, cLeftArmX, stealthCoverW);
      leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, -0.16 + peek * 0.18, stealthCoverW);
      leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, 0.15, stealthCoverW);
      leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, cLeftForearm, stealthCoverW);

      rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, cRightArmX, stealthCoverW);
      rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, 0.16 + peek * 0.18, stealthCoverW);
      rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, -0.15, stealthCoverW);
      rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, cRightForearm, stealthCoverW);

      const cThighL = isLowCover ? -1.04 : -0.14 + wallSidleSin * 0.20;
      const cKneeL = isLowCover ? 1.72 : 0.24 + Math.max(0, wallSidleSin) * 0.22;
      const cThighR = isLowCover ? -0.44 : -0.14 - wallSidleSin * 0.20;
      const cKneeR = isLowCover ? 1.48 : 0.24 + Math.max(0, -wallSidleSin) * 0.22;
      targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, cThighL, stealthCoverW);
      targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, cKneeL, stealthCoverW);
      targetLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, -(cThighL + cKneeL + coverBodyRotX), stealthCoverW);
      targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, 0.055 + absPeek * 0.08, stealthCoverW);
      targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, cThighR, stealthCoverW);
      targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, cKneeR, stealthCoverW);
      targetRightFootX = THREE.MathUtils.lerp(targetRightFootX, -(cThighR + cKneeR + coverBodyRotX), stealthCoverW);
      targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, -(0.055 + absPeek * 0.08), stealthCoverW);
    }

    // Wall Knock lure gesture (2 crisp rearward knocks against wall)
    if (anim.wallKnockLerp > 0.005) {
      const wallKnockU = anim.lastWallKnockProg;
      const env = Math.sin(smooth01(wallKnockU) * Math.PI) * anim.wallKnockLerp;
      const rap = Math.sin(wallKnockU * Math.PI * 4.0);
      rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, 0.44 + rap * 0.22, env);
      rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, -0.18, env);
      rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, -1.18 - rap * 0.22, env);
      targetHeadRotY += 0.28 * env;
    }

    // Decoy throw arm toss
    if (anim.decoyThrowLerp > 0.005) {
      const decoyU = anim.lastDecoyThrowProg;
      const env = Math.sin(smooth01(decoyU) * Math.PI) * anim.decoyThrowLerp;
      const throwArc = THREE.MathUtils.lerp(-1.95, 0.35, smooth01(decoyU / 0.72));
      const chestTurn = THREE.MathUtils.lerp(-0.28, 0.26, smooth01((decoyU - 0.18) / 0.44));
      rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, throwArc, env);
      rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, -0.22, env);
      rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, -0.35, env);
      targetChestRotY = THREE.MathUtils.lerp(targetChestRotY, chestTurn, env);
    }

    // MGSV Prone, Speed-Aware Moving Drop/Slide & Contralateral Belly Crawl
    const pgu = THREE.MathUtils.clamp(
      t?.proneGetupActive ? (t.proneGetupProgress ?? 0) : anim.lastProneGetupProg,
      0,
      1
    );
    const diveProneMask =
      anim.dolphinDiveLerp * (1 - smooth01((anim.lastDolphinDiveProg - 0.72) / 0.24));
    const getupProneMask = anim.proneGetupLerp * smooth01((pgu - 0.16) / 0.24);
    const proneW =
      anim.proneLerp *
      (1 - waterPoseW) *
      (1 - anim.unconsciousLerp) *
      (1 - Math.min(1, diveProneMask)) *
      (1 - Math.min(1, getupProneMask)) *
      (activeFinisherRole === 'none' ? 1 : 0);
    if (proneW > 0.005) {
      const pt = anim.proneMoveTime;
      const movePr = anim.moveLerp;
      const crawlSin = Math.sin(pt);
      const crawlCos = Math.cos(pt);
      const proneBreath = Math.sin(elapsed * 2.1) * (1 - movePr * 0.7);
      const crawlElbowPullL = -2.02 + crawlSin * 0.42 * movePr + proneBreath * 0.015;
      const crawlElbowPullR = -2.02 - crawlSin * 0.42 * movePr + proneBreath * 0.015;
      const crawlForearmL = -1.32 - crawlCos * 0.32 * movePr;
      const crawlForearmR = -1.32 + crawlCos * 0.32 * movePr;

      const crawlThighL = 0.04 - Math.max(0, -crawlSin) * 0.36 * movePr;
      const crawlKneeL = 0.14 + Math.max(0, -crawlSin) * 0.72 * movePr;
      const crawlLegZL = 0.07 + Math.max(0, -crawlSin) * 0.28 * movePr;

      const crawlThighR = 0.04 - Math.max(0, crawlSin) * 0.36 * movePr;
      const crawlKneeR = 0.14 + Math.max(0, crawlSin) * 0.72 * movePr;
      const crawlLegZR = -(0.07 + Math.max(0, crawlSin) * 0.28 * movePr);

      // Continuous kneel-catch / kinetic slide arc when going prone while standing, walking, running, or fast-sprinting
      const nonDiveProneFactor =
        rampDown01(0.02, 0.22, anim.dolphinDiveLerp) * rampDown01(0.02, 0.22, anim.proneGetupLerp);
      const dropArc = Math.sin(THREE.MathUtils.clamp(proneW, 0, 1) * Math.PI) * nonDiveProneFactor;
      const entryFade =
        anim.proneEntrySmooth *
        (1 - smootherstep01(THREE.MathUtils.clamp((anim.lastProneEntryProg - 0.15) / 0.85, 0, 1)));
      const slideIntensity = THREE.MathUtils.clamp(
        Math.max(
          entryFade * anim.lastProneEntrySpeedNorm,
          movePr * (0.26 + 0.74 * anim.sprintLerp) * dropArc
        ),
        0,
        1.15
      );
      const entryBell =
        Math.max(
          dropArc,
          anim.proneEntrySmooth * Math.sin(THREE.MathUtils.clamp(anim.lastProneEntryProg, 0, 1) * Math.PI)
        ) * nonDiveProneFactor;
      const torsoPitchCurve = smootherstep01(proneW);
      const torsoPitchW = THREE.MathUtils.lerp(proneW, torsoPitchCurve, nonDiveProneFactor);

      // Walk/Run/Fast Sprint -> Prone flows through a forward chest-skim & forearm reach instead of stiff kneeling in place
      const slideReachArm = slideIntensity * entryBell;
      const kneelReachArm = (1 - Math.min(1, slideIntensity)) * dropArc;

      targetBodyX = THREE.MathUtils.lerp(targetBodyX, 0, proneW);
      targetBodyY =
        THREE.MathUtils.lerp(targetBodyY, (0.22 + proneBreath * 0.008) * legLenScale, proneW) -
        (0.095 * kneelReachArm + 0.045 * slideReachArm) * legLenScale;
      targetBodyZ = THREE.MathUtils.lerp(targetBodyZ, 0.04, proneW) + 0.08 * slideReachArm;
      targetBodyRotX = THREE.MathUtils.lerp(targetBodyRotX, 1.48, torsoPitchW) - 0.14 * slideReachArm;
      targetBodyRotY =
        THREE.MathUtils.lerp(targetBodyRotY, -crawlSin * 0.08 * movePr, proneW) +
        0.08 * slideReachArm * Math.sign(crawlSin || 1);
      targetBodyRotZ =
        THREE.MathUtils.lerp(targetBodyRotZ, crawlSin * 0.08 * movePr, proneW) +
        0.06 * slideReachArm;

      targetChestRotX =
        THREE.MathUtils.lerp(targetChestRotX, -0.18 + proneBreath * 0.025, proneW) - 0.12 * slideReachArm;
      targetChestRotY = THREE.MathUtils.lerp(targetChestRotY, -crawlSin * 0.14 * movePr, proneW);
      targetHeadRotX =
        THREE.MathUtils.lerp(targetHeadRotX, -1.24 + lookPitch * 0.42, proneW) + 0.12 * slideReachArm;
      targetHeadRotY = THREE.MathUtils.lerp(targetHeadRotY, headLookYaw * 0.75 + crawlSin * 0.10 * movePr, proneW);
      targetHeadRotZ = THREE.MathUtils.lerp(targetHeadRotZ, 0, proneW);

      leftArmTargetX =
        THREE.MathUtils.lerp(leftArmTargetX, crawlElbowPullL, proneW) -
        0.40 * kneelReachArm -
        0.34 * slideReachArm;
      leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, -0.26, proneW);
      leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, 0.22, proneW) + 0.05 * slideReachArm;
      leftForearmTargetX =
        THREE.MathUtils.lerp(leftForearmTargetX, crawlForearmL, proneW) -
        0.18 * kneelReachArm +
        0.46 * slideReachArm;

      rightArmTargetX =
        THREE.MathUtils.lerp(rightArmTargetX, crawlElbowPullR, proneW) -
        0.44 * kneelReachArm -
        0.38 * slideReachArm;
      rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, 0.26, proneW);
      rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, -0.22, proneW) - 0.05 * slideReachArm;
      rightForearmTargetX =
        THREE.MathUtils.lerp(rightForearmTargetX, crawlForearmR, proneW) -
        0.18 * kneelReachArm +
        0.46 * slideReachArm;

      targetLeftThighX =
        THREE.MathUtils.lerp(targetLeftThighX, crawlThighL, proneW) -
        0.36 * kneelReachArm +
        0.10 * slideReachArm;
      targetLeftKneeX =
        THREE.MathUtils.lerp(targetLeftKneeX, crawlKneeL, proneW) +
        0.74 * kneelReachArm +
        0.18 * slideReachArm;
      targetLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, 0.34, proneW) + 0.12 * slideReachArm;
      targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, crawlLegZL, proneW);

      targetRightThighX =
        THREE.MathUtils.lerp(targetRightThighX, crawlThighR, proneW) -
        0.16 * kneelReachArm -
        0.12 * slideReachArm;
      targetRightKneeX =
        THREE.MathUtils.lerp(targetRightKneeX, crawlKneeR, proneW) +
        0.84 * kneelReachArm +
        0.38 * slideReachArm;
      targetRightFootX = THREE.MathUtils.lerp(targetRightFootX, 0.34, proneW) + 0.12 * slideReachArm;
      targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, crawlLegZR, proneW);
    }

    // Realistic MGSV Dolphin Dive (1. Sprint coil & rear-leg push-off -> 2. Airborne Superman extension -> 3. Forearm/chest impact absorption -> 4. Belly slide settle into prone)
    const diveW = anim.dolphinDiveLerp * (1 - waterPoseW) * (activeFinisherRole === 'none' ? 1 : 0);
    if (diveW > 0.005) {
      const du = THREE.MathUtils.clamp(
        t?.dolphinDiveActive ? (t.dolphinDiveProgress ?? 0) : anim.lastDolphinDiveProg,
        0,
        1
      );
      let dBodyY = 0.22 * legLenScale;
      let dBodyZ = 0.04;
      let dBodyRotX = 1.48;
      let dBodyRotY = 0;
      let dBodyRotZ = 0;
      let dChestRotX = -0.18;
      let dChestRotY = 0;
      let dHeadRotX = -1.24;
      let dHeadRotY = 0;
      let dArmLX = -2.02;
      let dArmRX = -2.02;
      let dArmLY = -0.26;
      let dArmRY = 0.26;
      let dArmZMag = 0.22;
      let dForearmLX = -1.32;
      let dForearmRX = -1.32;
      let dShoulderZ = 0;
      let dLeftThighX = 0.04;
      let dRightThighX = 0.04;
      let dLeftKneeX = 0.14;
      let dRightKneeX = 0.14;
      let dLeftFootX = 0.34;
      let dRightFootX = 0.34;
      let dLegZMag = 0.07;

      if (du < 0.16) {
        // Phase 1: Seamless transition out of live running/sprinting posture into forward launch extension
        const p = smootherstep01(du / 0.16);
        const coilBell = Math.sin(p * Math.PI);
        dBodyY = THREE.MathUtils.lerp(targetBodyY / Math.max(0.01, legLenScale), 0.94, p) * legLenScale;
        dBodyZ = THREE.MathUtils.lerp(targetBodyZ, 0.12, p);
        dBodyRotX = THREE.MathUtils.lerp(targetBodyRotX, 1.08, p);
        dBodyRotZ = THREE.MathUtils.lerp(targetBodyRotZ, 0, p) - 0.05 * coilBell;
        dChestRotX = THREE.MathUtils.lerp(targetChestRotX, -0.10, p);
        dChestRotY = THREE.MathUtils.lerp(targetChestRotY, 0, p) + 0.10 * coilBell;
        dHeadRotX = THREE.MathUtils.lerp(targetHeadRotX, -0.92, p);
        dArmLX = THREE.MathUtils.lerp(leftArmTargetX, -2.52, p);
        dArmRX = THREE.MathUtils.lerp(rightArmTargetX, -2.60, p);
        dArmLY = THREE.MathUtils.lerp(leftArmTargetY, -0.22, p);
        dArmRY = THREE.MathUtils.lerp(rightArmTargetY, 0.22, p);
        dArmZMag = THREE.MathUtils.lerp((Math.abs(leftArmTargetZ) + Math.abs(rightArmTargetZ)) * 0.5, 0.24, p);
        dForearmLX = THREE.MathUtils.lerp(leftForearmTargetX, -0.22, p);
        dForearmRX = THREE.MathUtils.lerp(rightForearmTargetX, -0.18, p);
        dLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, 0.10, p);
        dLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, 0.26, p);
        dRightThighX = THREE.MathUtils.lerp(targetRightThighX, 0.36, p);
        dRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, 0.12, p);
        dLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, 0.46, p);
        dRightFootX = THREE.MathUtils.lerp(targetRightFootX, 0.46, p);
        dLegZMag = THREE.MathUtils.lerp(Math.abs(targetLeftLegZ), 0.10, p);
      } else if (du < 0.52) {
        // Phase 2: Full horizontal Superman flight & athletic extension (exact C1/C2 continuity at 0.16 and 0.52)
        const p = (du - 0.16) / 0.36;
        const arc = Math.sin(p * Math.PI);
        const sP = smootherstep01(p);
        dBodyY = (THREE.MathUtils.lerp(0.94, 0.30, sP) + arc * 0.18) * legLenScale;
        dBodyZ = THREE.MathUtils.lerp(0.12, 0.08, sP);
        dBodyRotX = THREE.MathUtils.lerp(1.08, 1.38, sP);
        dBodyRotZ = arc * 0.07;
        dChestRotX = THREE.MathUtils.lerp(-0.10, -0.20, sP) - 0.10 * arc;
        dChestRotY = -0.06 * arc;
        dHeadRotX = THREE.MathUtils.lerp(-0.92, -1.16, sP);
        dArmLX = THREE.MathUtils.lerp(-2.52, -2.54, sP) - 0.12 * arc;
        dArmRX = THREE.MathUtils.lerp(-2.60, -2.56, sP) - 0.12 * arc;
        dArmLY = -0.22;
        dArmRY = 0.22;
        dArmZMag = THREE.MathUtils.lerp(0.24, 0.25, sP);
        dForearmLX = THREE.MathUtils.lerp(-0.22, -0.20, sP) + 0.06 * arc;
        dForearmRX = THREE.MathUtils.lerp(-0.18, -0.20, sP) + 0.06 * arc;
        dLeftThighX = THREE.MathUtils.lerp(0.10, 0.18, sP) + 0.08 * arc;
        dRightThighX = THREE.MathUtils.lerp(0.36, 0.14, sP);
        dLeftKneeX = THREE.MathUtils.lerp(0.26, 0.18, sP) - 0.04 * arc;
        dRightKneeX = THREE.MathUtils.lerp(0.12, 0.20, sP);
        dLeftFootX = 0.46 + 0.04 * arc;
        dRightFootX = THREE.MathUtils.lerp(0.46, 0.44, sP);
        dLegZMag = 0.10;
      } else if (du < 0.76) {
        // Phase 3: Forearm-first catch, chest shock compression, hip impact drop & knee rebound
        const p = smootherstep01((du - 0.52) / 0.24);
        const shock = Math.sin(p * Math.PI);
        dBodyY = (THREE.MathUtils.lerp(0.30, 0.21, p) - shock * 0.045) * legLenScale;
        dBodyZ = THREE.MathUtils.lerp(0.08, 0.05, p);
        dBodyRotX = THREE.MathUtils.lerp(1.38, 1.50, p);
        dBodyRotZ = shock * -0.06;
        dChestRotX = THREE.MathUtils.lerp(-0.20, -0.16, p) + shock * 0.22;
        dHeadRotX = THREE.MathUtils.lerp(-1.16, -1.26, p) + shock * 0.14;
        dArmLX = THREE.MathUtils.lerp(-2.54, -1.96, p);
        dArmRX = THREE.MathUtils.lerp(-2.56, -2.02, p);
        dArmLY = THREE.MathUtils.lerp(-0.22, -0.24, p);
        dArmRY = THREE.MathUtils.lerp(0.22, 0.24, p);
        dArmZMag = THREE.MathUtils.lerp(0.25, 0.22, p);
        dForearmLX = THREE.MathUtils.lerp(-0.20, -1.42, p);
        dForearmRX = THREE.MathUtils.lerp(-0.20, -1.36, p);
        dShoulderZ = shock * 0.028;
        dLeftThighX = THREE.MathUtils.lerp(0.18, 0.06, p);
        dRightThighX = THREE.MathUtils.lerp(0.14, 0.04, p);
        dLeftKneeX = THREE.MathUtils.lerp(0.18, 0.24, p) + shock * 0.16;
        dRightKneeX = 0.20 + shock * 0.08;
        dLeftFootX = THREE.MathUtils.lerp(0.46, 0.36, p);
        dRightFootX = THREE.MathUtils.lerp(0.44, 0.34, p);
        dLegZMag = THREE.MathUtils.lerp(0.10, 0.08, p);
      } else {
        // Phase 4: Slide settle directly into exact live prone ready pose
        const p = smootherstep01((du - 0.76) / 0.24);
        dBodyY = THREE.MathUtils.lerp(0.21, 0.22, p) * legLenScale;
        dBodyZ = THREE.MathUtils.lerp(0.05, 0.04, p);
        dBodyRotX = THREE.MathUtils.lerp(1.50, 1.48, p);
        dChestRotX = THREE.MathUtils.lerp(-0.16, -0.18, p);
        dHeadRotX = THREE.MathUtils.lerp(-1.26, -1.24 + lookPitch * 0.42, p);
        dHeadRotY = THREE.MathUtils.lerp(0, headLookYaw * 0.75, p);
        dArmLX = THREE.MathUtils.lerp(-1.96, -2.02, p);
        dArmRX = THREE.MathUtils.lerp(-2.02, -2.02, p);
        dArmLY = THREE.MathUtils.lerp(-0.24, -0.26, p);
        dArmRY = THREE.MathUtils.lerp(0.24, 0.26, p);
        dArmZMag = 0.22;
        dForearmLX = THREE.MathUtils.lerp(-1.42, -1.32, p);
        dForearmRX = THREE.MathUtils.lerp(-1.36, -1.32, p);
        dLeftThighX = THREE.MathUtils.lerp(0.06, 0.04, p);
        dRightThighX = 0.04;
        dLeftKneeX = THREE.MathUtils.lerp(0.24, 0.14, p);
        dRightKneeX = THREE.MathUtils.lerp(0.20, 0.14, p);
        dLeftFootX = THREE.MathUtils.lerp(0.36, 0.34, p);
        dRightFootX = 0.34;
        dLegZMag = THREE.MathUtils.lerp(0.08, 0.07, p);
      }

      targetBodyX = THREE.MathUtils.lerp(targetBodyX, 0, diveW);
      targetBodyY = THREE.MathUtils.lerp(targetBodyY, dBodyY, diveW);
      targetBodyZ = THREE.MathUtils.lerp(targetBodyZ, dBodyZ, diveW);
      targetBodyRotX = THREE.MathUtils.lerp(targetBodyRotX, dBodyRotX, diveW);
      targetBodyRotY = THREE.MathUtils.lerp(targetBodyRotY, dBodyRotY, diveW);
      targetBodyRotZ = THREE.MathUtils.lerp(targetBodyRotZ, dBodyRotZ, diveW);
      targetChestRotX = THREE.MathUtils.lerp(targetChestRotX, dChestRotX, diveW);
      targetChestRotY = THREE.MathUtils.lerp(targetChestRotY, dChestRotY, diveW);
      targetHeadRotX = THREE.MathUtils.lerp(targetHeadRotX, dHeadRotX, diveW);
      targetHeadRotY = THREE.MathUtils.lerp(targetHeadRotY, dHeadRotY, diveW);
      targetShoulderLZ += dShoulderZ * diveW;
      targetShoulderRZ += dShoulderZ * diveW;

      leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, dArmLX, diveW);
      rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, dArmRX, diveW);
      leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, dArmLY, diveW);
      rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, dArmRY, diveW);
      leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, dArmZMag, diveW);
      rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, -dArmZMag, diveW);
      leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, dForearmLX, diveW);
      rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, dForearmRX, diveW);

      targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, dLeftThighX, diveW);
      targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, dRightThighX, diveW);
      targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, dLeftKneeX, diveW);
      targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, dRightKneeX, diveW);
      targetLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, dLeftFootX, diveW);
      targetRightFootX = THREE.MathUtils.lerp(targetRightFootX, dRightFootX, diveW);
      targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, dLegZMag, diveW);
      targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, -dLegZMag, diveW);
    }

    // MGSV Snake 3-Phase Prone Get-Up (C2 continuous + flows directly into moving locomotion when walking/running):
    const getupW =
      anim.proneGetupLerp *
      (1 - waterPoseW) *
      (1 - anim.dolphinDiveLerp) *
      (1 - anim.unconsciousLerp) *
      (activeFinisherRole === 'none' ? 1 : 0);
    if (getupW > 0.005) {
      let gBodyX = 0;
      let gBodyY = 0.22 * legLenScale;
      let gBodyZ = 0.04;
      let gBodyRotX = 1.48;
      let gBodyRotY = 0;
      let gBodyRotZ = 0;
      let gChestRotX = -0.18;
      let gChestRotY = 0;
      let gHeadRotX = -1.24;
      let gHeadRotY = 0;
      let gArmLX = -2.02;
      let gArmRX = -2.02;
      let gArmLY = -0.26;
      let gArmRY = 0.26;
      let gArmLZ = 0.22;
      let gArmRZ = -0.22;
      let gForearmLX = -1.32;
      let gForearmRX = -1.32;
      let gShoulderZ = 0;
      let gLeftThighX = 0.04;
      let gLeftKneeX = 0.14;
      let gLeftFootX = 0.34;
      let gLeftLegZ = 0.07;
      let gRightThighX = 0.04;
      let gRightKneeX = 0.14;
      let gRightFootX = 0.34;
      let gRightLegZ = -0.07;

      const movingGetupMix = anim.moveLerp * 0.26;

      if (pgu < 0.34) {
        // Phase 1: Arms retract under chest and press torso up off floor
        const p = smootherstep01(pgu / 0.34);
        const shift = Math.sin(p * Math.PI);
        gBodyX = -0.03 * shift;
        gBodyY = THREE.MathUtils.lerp(0.22, 0.40, p) * legLenScale;
        gBodyZ = THREE.MathUtils.lerp(0.04, 0.01, p);
        gBodyRotX = THREE.MathUtils.lerp(1.48, 0.94, p);
        gBodyRotY = -0.08 * shift;
        gBodyRotZ = -0.07 * shift;
        gChestRotX = THREE.MathUtils.lerp(-0.18, -0.32, p);
        gChestRotY = 0.10 * shift;
        gHeadRotX = THREE.MathUtils.lerp(-1.24, -0.64, p);
        gHeadRotY = -0.08 * shift;
        gArmLX = THREE.MathUtils.lerp(-2.02, -1.04, p);
        gArmRX = THREE.MathUtils.lerp(-2.02, -1.08, p);
        gArmLY = THREE.MathUtils.lerp(-0.26, -0.10, p);
        gArmRY = THREE.MathUtils.lerp(0.26, 0.10, p);
        gArmLZ = THREE.MathUtils.lerp(0.22, 0.27, p);
        gArmRZ = THREE.MathUtils.lerp(-0.22, -0.27, p);
        gForearmLX = THREE.MathUtils.lerp(-1.32, -0.28, p);
        gForearmRX = THREE.MathUtils.lerp(-1.32, -0.32, p);
        gShoulderZ = 0.022 * p;
        gLeftThighX = THREE.MathUtils.lerp(0.04, -0.18, p);
        gLeftKneeX = THREE.MathUtils.lerp(0.14, 0.42, p);
        gLeftFootX = THREE.MathUtils.lerp(0.34, 0.28, p);
        gLeftLegZ = THREE.MathUtils.lerp(0.07, 0.09, p);
        gRightThighX = THREE.MathUtils.lerp(0.04, -0.28, p);
        gRightKneeX = THREE.MathUtils.lerp(0.14, 0.58, p);
        gRightFootX = THREE.MathUtils.lerp(0.34, 0.24, p);
        gRightLegZ = THREE.MathUtils.lerp(-0.07, -0.09, p);
      } else if (pgu < 0.68) {
        // Phase 2: Legs tuck underneath torso into coiled half-kneel push stance (blending toward live stride when moving)
        const p = smootherstep01((pgu - 0.34) / 0.34);
        const driveArc = Math.sin(p * Math.PI);
        gBodyX = 0.03 * driveArc;
        gBodyY = THREE.MathUtils.lerp(0.40, 0.66, p) * legLenScale;
        gBodyZ = THREE.MathUtils.lerp(0.01, -0.02, p);
        gBodyRotX = THREE.MathUtils.lerp(0.94, 0.56, p);
        gBodyRotY = THREE.MathUtils.lerp(0, 0.10, p);
        gBodyRotZ = 0.05 * driveArc;
        gChestRotX = THREE.MathUtils.lerp(-0.32, 0.12, p);
        gChestRotY = THREE.MathUtils.lerp(0, -0.12, p);
        gHeadRotX = THREE.MathUtils.lerp(-0.64, -0.58, p);
        gHeadRotY = THREE.MathUtils.lerp(0, 0.08, p);
        gArmLX = THREE.MathUtils.lerp(-1.04, -0.76, p);
        gArmRX = THREE.MathUtils.lerp(-1.08, -0.84, p);
        gArmLY = -0.10;
        gArmRY = 0.10;
        gArmLZ = THREE.MathUtils.lerp(0.27, 0.20, p);
        gArmRZ = THREE.MathUtils.lerp(-0.27, -0.22, p);
        gForearmLX = THREE.MathUtils.lerp(-0.28, -0.68, p);
        gForearmRX = THREE.MathUtils.lerp(-0.32, -0.74, p);
        gShoulderZ = THREE.MathUtils.lerp(0.022, 0.014, p);
        gLeftThighX = THREE.MathUtils.lerp(-0.18, THREE.MathUtils.lerp(-0.72, targetLeftThighX, movingGetupMix * p), p);
        gLeftKneeX = THREE.MathUtils.lerp(0.42, THREE.MathUtils.lerp(1.26, targetLeftKneeX, movingGetupMix * p), p);
        gLeftFootX = THREE.MathUtils.lerp(0.28, THREE.MathUtils.lerp(0.24, targetLeftFootX, movingGetupMix * p), p);
        gLeftLegZ = 0.09;
        gRightThighX = THREE.MathUtils.lerp(-0.28, THREE.MathUtils.lerp(-1.68, targetRightThighX, movingGetupMix * p), p);
        gRightKneeX = THREE.MathUtils.lerp(0.58, THREE.MathUtils.lerp(1.56, targetRightKneeX, movingGetupMix * p), p);
        gRightFootX = THREE.MathUtils.lerp(0.24, THREE.MathUtils.lerp(-0.44, targetRightFootX, movingGetupMix * p), p);
        gRightLegZ = THREE.MathUtils.lerp(-0.09, -0.10, p);
      } else {
        // Phase 3: Seamless convergence onto exact live stance/walk/run targets (0.000 seam)
        const p = smootherstep01((pgu - 0.68) / 0.32);
        const pushBell = Math.sin(p * Math.PI) * (1 - anim.moveLerp * 0.45);
        const startThighL = THREE.MathUtils.lerp(-0.72, targetLeftThighX, movingGetupMix);
        const startKneeL = THREE.MathUtils.lerp(1.26, targetLeftKneeX, movingGetupMix);
        const startFootL = THREE.MathUtils.lerp(0.24, targetLeftFootX, movingGetupMix);
        const startThighR = THREE.MathUtils.lerp(-1.68, targetRightThighX, movingGetupMix);
        const startKneeR = THREE.MathUtils.lerp(1.56, targetRightKneeX, movingGetupMix);
        const startFootR = THREE.MathUtils.lerp(-0.44, targetRightFootX, movingGetupMix);

        gBodyX = THREE.MathUtils.lerp(0, targetBodyX, p);
        gBodyY = THREE.MathUtils.lerp(0.66 * legLenScale, targetBodyY, p);
        gBodyZ = THREE.MathUtils.lerp(-0.02, targetBodyZ, p);
        gBodyRotX = THREE.MathUtils.lerp(0.56, targetBodyRotX, p);
        gBodyRotY = THREE.MathUtils.lerp(0.10, targetBodyRotY, p);
        gBodyRotZ = THREE.MathUtils.lerp(0, targetBodyRotZ, p);
        gChestRotX = THREE.MathUtils.lerp(0.12, targetChestRotX, p) + pushBell * 0.07;
        gChestRotY = THREE.MathUtils.lerp(-0.12, targetChestRotY, p);
        gHeadRotX = THREE.MathUtils.lerp(-0.58, targetHeadRotX, p);
        gHeadRotY = THREE.MathUtils.lerp(0.08, targetHeadRotY, p);
        gArmLX = THREE.MathUtils.lerp(-0.76, leftArmTargetX, p) + pushBell * 0.54;
        gArmRX = THREE.MathUtils.lerp(-0.84, rightArmTargetX, p) + pushBell * 0.60;
        gArmLY = THREE.MathUtils.lerp(-0.10, leftArmTargetY, p);
        gArmRY = THREE.MathUtils.lerp(0.10, rightArmTargetY, p);
        gArmLZ = THREE.MathUtils.lerp(0.20, leftArmTargetZ, p) + pushBell * 0.08;
        gArmRZ = THREE.MathUtils.lerp(-0.22, rightArmTargetZ, p) - pushBell * 0.08;
        gForearmLX = THREE.MathUtils.lerp(-0.68, leftForearmTargetX, p) + pushBell * 0.30;
        gForearmRX = THREE.MathUtils.lerp(-0.74, rightForearmTargetX, p) + pushBell * 0.32;
        gShoulderZ = 0.014 * (1 - p);
        gLeftThighX = THREE.MathUtils.lerp(startThighL, targetLeftThighX, p);
        gLeftKneeX = THREE.MathUtils.lerp(startKneeL, targetLeftKneeX, p);
        gLeftFootX = THREE.MathUtils.lerp(startFootL, targetLeftFootX, p);
        gLeftLegZ = THREE.MathUtils.lerp(0.09, targetLeftLegZ, p);
        gRightThighX = THREE.MathUtils.lerp(startThighR, targetRightThighX, p);
        gRightKneeX = THREE.MathUtils.lerp(startKneeR, targetRightKneeX, p);
        gRightFootX = THREE.MathUtils.lerp(startFootR, targetRightFootX, p);
        gRightLegZ = THREE.MathUtils.lerp(-0.10, targetRightLegZ, p);
      }

      targetBodyX = THREE.MathUtils.lerp(targetBodyX, gBodyX, getupW);
      targetBodyY = THREE.MathUtils.lerp(targetBodyY, gBodyY, getupW);
      targetBodyZ = THREE.MathUtils.lerp(targetBodyZ, gBodyZ, getupW);
      targetBodyRotX = THREE.MathUtils.lerp(targetBodyRotX, gBodyRotX, getupW);
      targetBodyRotY = THREE.MathUtils.lerp(targetBodyRotY, gBodyRotY, getupW);
      targetBodyRotZ = THREE.MathUtils.lerp(targetBodyRotZ, gBodyRotZ, getupW);
      targetChestRotX = THREE.MathUtils.lerp(targetChestRotX, gChestRotX, getupW);
      targetChestRotY = THREE.MathUtils.lerp(targetChestRotY, gChestRotY, getupW);
      targetHeadRotX = THREE.MathUtils.lerp(targetHeadRotX, gHeadRotX, getupW);
      targetHeadRotY = THREE.MathUtils.lerp(targetHeadRotY, gHeadRotY, getupW);
      targetShoulderLZ += gShoulderZ * getupW;
      targetShoulderRZ += gShoulderZ * getupW;

      leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, gArmLX, getupW);
      rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, gArmRX, getupW);
      leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, gArmLY, getupW);
      rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, gArmRY, getupW);
      leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, gArmLZ, getupW);
      rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, gArmRZ, getupW);
      leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, gForearmLX, getupW);
      rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, gForearmRX, getupW);

      targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, gLeftThighX, getupW);
      targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, gLeftKneeX, getupW);
      targetLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, gLeftFootX, getupW);
      targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, gLeftLegZ, getupW);
      targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, gRightThighX, getupW);
      targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, gRightKneeX, getupW);
      targetRightFootX = THREE.MathUtils.lerp(targetRightFootX, gRightFootX, getupW);
      targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, gRightLegZ, getupW);
    }

    // Silent CQC Sleeper Choke / Quick Takedown Swing
    if (anim.cqcActionLerp > 0.005) {
      const cu = anim.lastCqcActionProg;
      const env = Math.sin(smooth01(cu) * Math.PI) * anim.cqcActionLerp;
      const reach = Math.sin(Math.min(1, cu * 1.45) * Math.PI * 0.5);
      const chestCqcYaw = THREE.MathUtils.lerp(0.34, -0.28, smooth01((cu - 0.25) / 0.45));
      targetBodyZ += 0.16 * env;
      targetChestRotY = THREE.MathUtils.lerp(targetChestRotY, chestCqcYaw, env);
      leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, -1.35 * reach, env);
      leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, -0.45, env);
      leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, -1.25, env);
      rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, -1.42 * reach, env);
      rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, 0.45, env);
      rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, -1.18, env);
    }

    // NPC Knocked Out / Unconscious Sprawl (distinct from bloody death)
    const koW = anim.unconsciousLerp;
    if (koW > 0.005) {
      targetBodyY = THREE.MathUtils.lerp(targetBodyY, 0.18 * legLenScale, koW);
      targetBodyRotX = THREE.MathUtils.lerp(targetBodyRotX, 1.50, koW);
      targetBodyRotZ = THREE.MathUtils.lerp(targetBodyRotZ, 0.34, koW);
      targetChestRotX = THREE.MathUtils.lerp(targetChestRotX, 0.08, koW);
      targetChestRotY = THREE.MathUtils.lerp(targetChestRotY, -0.12, koW);
      targetHeadRotX = THREE.MathUtils.lerp(targetHeadRotX, -0.24, koW);
      targetHeadRotY = THREE.MathUtils.lerp(targetHeadRotY, 0.42, koW);
      targetHeadRotZ = THREE.MathUtils.lerp(targetHeadRotZ, 0.28, koW);

      leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, -0.65, koW);
      leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, 0.58, koW);
      leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, -0.52, koW);
      rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, -1.42, koW);
      rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, -0.42, koW);
      rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, -0.68, koW);

      targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, -0.22, koW);
      targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, 0.48, koW);
      targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, 0.18, koW);
      targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, 0.06, koW);
      targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, 0.16, koW);
      targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, -0.10, koW);
    }

    // NPC Held-Up Surrender ("Parado!" - Both hands high, trembling)
    const heldW = anim.heldUpLerp * (1 - koW);
    if (heldW > 0.005) {
      const tremble = Math.sin(elapsed * 14.0) * 0.035;
      targetBodyY = THREE.MathUtils.lerp(targetBodyY, standingBodyY - 0.04 * legLenScale, heldW);
      targetBodyRotX = THREE.MathUtils.lerp(targetBodyRotX, 0.05, heldW);
      targetChestRotX = THREE.MathUtils.lerp(targetChestRotX, -0.06, heldW);
      targetHeadRotY = THREE.MathUtils.lerp(targetHeadRotY, Math.sin(elapsed * 2.4) * 0.22, heldW);
      leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, -2.58 + tremble, heldW);
      leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, 0.26, heldW);
      leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, -0.34, heldW);
      rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, -2.58 - tremble, heldW);
      rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, -0.26, heldW);
      rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, -0.34, heldW);
      targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, -0.14, heldW);
      targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, 0.24, heldW);
      targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, -0.14, heldW);
      targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, 0.24, heldW);
    }

    // 4.64. Organic Standing Idle Fidgets (triggers after 10s still, random 10-30s intervals)
    if (isIdleFidgetActive) {
      targetBodyX += idleFidgetSample.bodyX;
      targetBodyY += idleFidgetSample.bodyYOffset;
      targetBodyZ += idleFidgetSample.bodyZ;
      targetBodyRotX += idleFidgetSample.bodyRotX;
      targetBodyRotY += idleFidgetSample.bodyRotY;
      targetBodyRotZ += idleFidgetSample.bodyRotZ;
      targetChestRotX += idleFidgetSample.chestRotX;
      targetChestRotY += idleFidgetSample.chestRotY;
      targetHeadRotX += idleFidgetSample.headRotX;
      targetHeadRotY += idleFidgetSample.headRotY;
      targetHeadRotZ += idleFidgetSample.headRotZ;
      targetShoulderLY += idleFidgetSample.shoulderLiftL;
      targetShoulderRY += idleFidgetSample.shoulderLiftR;
      targetShoulderLZ += idleFidgetSample.shoulderProL;
      targetShoulderRZ += idleFidgetSample.shoulderProR;

      if (idleFidgetSample.leftArmWeight > 0.002) {
        const wL = idleFidgetSample.leftArmWeight;
        leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, idleFidgetSample.leftArmX, wL);
        leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, idleFidgetSample.leftArmY, wL);
        leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, idleFidgetSample.leftArmZ, wL);
        leftForearmTargetX = THREE.MathUtils.lerp(
          leftForearmTargetX,
          idleFidgetSample.leftForearmX,
          wL
        );
      }
      if (idleFidgetSample.rightArmWeight > 0.002) {
        const wR = idleFidgetSample.rightArmWeight;
        rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, idleFidgetSample.rightArmX, wR);
        rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, idleFidgetSample.rightArmY, wR);
        rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, idleFidgetSample.rightArmZ, wR);
        rightForearmTargetX = THREE.MathUtils.lerp(
          rightForearmTargetX,
          idleFidgetSample.rightForearmX,
          wR
        );
      }
      if (idleFidgetSample.legWeight > 0.002) {
        const wLeg = idleFidgetSample.legWeight;
        targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, idleFidgetSample.leftThighX, wLeg);
        targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, idleFidgetSample.leftKneeX, wLeg);
        targetLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, idleFidgetSample.leftFootX, wLeg);
        targetLeftLegY = THREE.MathUtils.lerp(targetLeftLegY, idleFidgetSample.leftLegY, wLeg);
        targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, idleFidgetSample.leftLegZ, wLeg);
        targetRightThighX = THREE.MathUtils.lerp(
          targetRightThighX,
          idleFidgetSample.rightThighX,
          wLeg
        );
        targetRightKneeX = THREE.MathUtils.lerp(
          targetRightKneeX,
          idleFidgetSample.rightKneeX,
          wLeg
        );
        targetRightFootX = THREE.MathUtils.lerp(
          targetRightFootX,
          idleFidgetSample.rightFootX,
          wLeg
        );
        targetRightLegY = THREE.MathUtils.lerp(targetRightLegY, idleFidgetSample.rightLegY, wLeg);
        targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, idleFidgetSample.rightLegZ, wLeg);
      }

      // Holster / Sheathed Weapon Displacements & Exact 2-Bone Arm IK
      targetScabbardPosX += idleFidgetSample.scabbardPosOffsetX;
      targetScabbardPosY += idleFidgetSample.scabbardPosOffsetY;
      targetScabbardPosZ += idleFidgetSample.scabbardPosOffsetZ;
      targetScabbardRotX += idleFidgetSample.scabbardRotOffsetX;
      targetScabbardRotY += idleFidgetSample.scabbardRotOffsetY;
      targetScabbardRotZ += idleFidgetSample.scabbardRotOffsetZ;
      targetPickHolsterPosX += idleFidgetSample.pickHolsterPosX;
      targetPickHolsterPosY += idleFidgetSample.pickHolsterPosY;
      targetPickHolsterRotZ += idleFidgetSample.pickHolsterRotZ;
      targetAxeHolsterPosY += idleFidgetSample.axeHolsterPosY;
      targetAxeHolsterPosZ += idleFidgetSample.axeHolsterPosZ;
      targetShovelHolsterPosY += idleFidgetSample.shovelHolsterPosY;
      targetShovelHolsterPosZ += idleFidgetSample.shovelHolsterPosZ;

      if (
        idleFidgetSample.swordSlideY > 0.0005 &&
        swordInScabbardRef.current &&
        hasScabbardSword &&
        !isSelectedSwordFromScabbard &&
        !anim.isUnsheathingSword &&
        !anim.isSheathingSword
      ) {
        swordInScabbardRef.current.position.y = idleFidgetSample.swordSlideY;
      }

      const hIkMode = idleFidgetSample.holsterIkMode;
      if (hIkMode !== 'none') {
        const upperArmIkLen = 0.345 * armLenY;
        const lowerArmIkLen = 0.315 * armLenY;
        _axChestQuat.setFromEuler(_axEuler.set(targetChestRotX, targetChestRotY, 0, 'XYZ'));

        if (hIkMode === 'sword_left_hilt' || hIkMode === 'sword_half_draw' || hIkMode === 'sword_left_scabbard') {
          _ikScabbardPos.set(targetScabbardPosX, targetScabbardPosY, targetScabbardPosZ);
          _ikScabbardEuler.set(targetScabbardRotX, targetScabbardRotY, targetScabbardRotZ, 'XYZ');
          _ikScabbardQuat.setFromEuler(_ikScabbardEuler);

          const wIkL = idleFidgetSample.holsterIkWeightL;
          if (wIkL > 0.002) {
            if (hIkMode === 'sword_left_hilt') {
              _ikHiltLocal.set(
                idleFidgetSample.holsterTargetOffsetX,
                0.20 + idleFidgetSample.holsterTargetOffsetY,
                idleFidgetSample.holsterTargetOffsetZ
              );
            } else if (hIkMode === 'sword_half_draw') {
              _ikHiltLocal.set(0, -0.09, 0);
              targetShoulderLX = THREE.MathUtils.lerp(
                targetShoulderLX,
                Math.max(0.24, shoulderX * 0.86),
                wIkL
              );
            } else {
              _ikHiltLocal.set(0, -0.03, 0.02);
            }
            _ikScabbardHoldTarget.copy(_ikHiltLocal).applyQuaternion(_ikScabbardQuat).add(_ikScabbardPos);
            _ikScabbardHoldTarget.set(
              _ikScabbardHoldTarget.x * chestScaleXNow,
              _ikScabbardHoldTarget.y * chestScaleYNow,
              _ikScabbardHoldTarget.z * chestScaleZNow
            );
            _ikScabbardHoldTarget.applyQuaternion(_axChestQuat);
            _ikScabbardHoldTarget.y += chestAgePosY;
            _ikScabbardHoldTarget.z += chestAgePosZ;

            _ikShoulderL.set(targetShoulderLX, targetShoulderLY, targetShoulderLZ);
            const ikForearmL = solveTwoBoneArmIK(
              _ikShoulderL,
              _ikScabbardHoldTarget,
              _ikPoleL,
              upperArmIkLen,
              lowerArmIkLen,
              _ikEulerOut
            );
            leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, unwrapAngleNear(_ikEulerOut.x, leftArmTargetX), wIkL);
            leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, unwrapAngleNear(_ikEulerOut.y, leftArmTargetY), wIkL);
            leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, unwrapAngleNear(_ikEulerOut.z, leftArmTargetZ), wIkL);
            leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, ikForearmL, wIkL);
          }

          const wIkR = idleFidgetSample.holsterIkWeightR;
          if (hIkMode === 'sword_half_draw' && wIkR > 0.002) {
            targetShoulderRX = THREE.MathUtils.lerp(
              targetShoulderRX,
              -Math.max(0.24, shoulderX * 0.80),
              wIkR
            );
            _ikHiltLocal.set(0, 0.14 + idleFidgetSample.swordSlideY, 0);
            _ikHiltTarget.copy(_ikHiltLocal).applyQuaternion(_ikScabbardQuat).add(_ikScabbardPos);
            _ikHiltTarget.set(
              _ikHiltTarget.x * chestScaleXNow,
              _ikHiltTarget.y * chestScaleYNow,
              _ikHiltTarget.z * chestScaleZNow
            );
            _ikHiltTarget.applyQuaternion(_axChestQuat);
            _ikHiltTarget.y += chestAgePosY;
            _ikHiltTarget.z += chestAgePosZ;

            _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);
            const ikForearmR = solveTwoBoneArmIK(
              _ikShoulderR,
              _ikHiltTarget,
              _ikPoleR,
              upperArmIkLen,
              lowerArmIkLen,
              _ikEulerOut
            );
            rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, unwrapAngleNear(_ikEulerOut.x, rightArmTargetX), wIkR);
            rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, unwrapAngleNear(_ikEulerOut.y, rightArmTargetY), wIkR);
            rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, unwrapAngleNear(_ikEulerOut.z, rightArmTargetZ), wIkR);
            rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, ikForearmR, wIkR);
          }
        } else if (hIkMode === 'pickaxe_right_head') {
          const wIkR = idleFidgetSample.holsterIkWeightR;
          if (wIkR > 0.002) {
            _pkHolsterPos.set(-0.282, -0.26, 0.02);
            _pkHolsterQuat.setFromEuler(_pkEuler.set(0.06, 0, 0.06, 'XYZ'));
            _pkGripOffset.set(targetPickHolsterPosX, targetPickHolsterPosY, 0).applyQuaternion(_pkHolsterQuat);
            _pkHolsterPos.add(_pkGripOffset);
            _pkTiltQuat.setFromEuler(_pkEuler.set(0, 0, targetPickHolsterRotZ, 'XYZ'));
            _pkHolsterQuat.multiply(_pkTiltQuat);

            _ikHiltTarget
              .set(
                idleFidgetSample.holsterTargetOffsetX,
                idleFidgetSample.holsterTargetOffsetY,
                idleFidgetSample.holsterTargetOffsetZ
              )
              .applyQuaternion(_pkHolsterQuat)
              .add(_pkHolsterPos);
            _ikHiltTarget.set(
              _ikHiltTarget.x * chestScaleXNow,
              _ikHiltTarget.y * chestScaleYNow,
              _ikHiltTarget.z * chestScaleZNow
            );
            _ikHiltTarget.applyQuaternion(_axChestQuat);
            _ikHiltTarget.y += chestAgePosY;
            _ikHiltTarget.z += chestAgePosZ;

            _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);
            const ikForearmR = solveTwoBoneArmIK(
              _ikShoulderR,
              _ikHiltTarget,
              _ikPoleR,
              upperArmIkLen,
              lowerArmIkLen,
              _ikEulerOut
            );
            rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, unwrapAngleNear(_ikEulerOut.x, rightArmTargetX), wIkR);
            rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, unwrapAngleNear(_ikEulerOut.y, rightArmTargetY), wIkR);
            rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, unwrapAngleNear(_ikEulerOut.z, rightArmTargetZ), wIkR);
            rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, ikForearmR, wIkR);
          }
        } else if (hIkMode === 'axe_right_grip') {
          const wIkR = idleFidgetSample.holsterIkWeightR;
          if (wIkR > 0.002) {
            targetShoulderRX = THREE.MathUtils.lerp(targetShoulderRX, -shoulderX * 0.94, wIkR);
            _axHolsterPos.set(-0.06 * chestScaleXNow, 0.09 * chestScaleYNow, -0.176 * chestScaleZNow);
            _axHolsterQuat.setFromEuler(_axEuler.set(-0.08, 0.04, 0.58, 'XYZ'));
            _axGripOffset
              .set(0, targetAxeHolsterPosY * chestScaleYNow, targetAxeHolsterPosZ * chestScaleZNow)
              .applyQuaternion(_axHolsterQuat);
            _axHolsterPos.add(_axGripOffset).applyQuaternion(_axChestQuat);
            _axHolsterPos.y += chestAgePosY;
            _axHolsterPos.z += chestAgePosZ;
            _axHolsterQuat.premultiply(_axChestQuat);

            _ikHiltTarget.set(0, 0.18 * chestScaleYNow, 0).applyQuaternion(_axHolsterQuat).add(_axHolsterPos);
            _ikShoulderR.set(targetShoulderRX, targetShoulderRY, targetShoulderRZ);
            const ikForearmR = solveTwoBoneArmIK(
              _ikShoulderR,
              _ikHiltTarget,
              _axPoleR,
              upperArmIkLen,
              lowerArmIkLen,
              _ikEulerOut
            );
            rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, unwrapAngleNear(_ikEulerOut.x, rightArmTargetX), wIkR);
            rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, unwrapAngleNear(_ikEulerOut.y, rightArmTargetY), wIkR);
            rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, unwrapAngleNear(_ikEulerOut.z, rightArmTargetZ), wIkR);
            rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, ikForearmR, wIkR);
          }
        } else if (hIkMode === 'shovel_left_grip') {
          const wIkL = idleFidgetSample.holsterIkWeightL;
          if (wIkL > 0.002) {
            targetShoulderLX = THREE.MathUtils.lerp(targetShoulderLX, shoulderX * 0.94, wIkL);
            _axHolsterPos.set(0.06 * chestScaleXNow, 0.09 * chestScaleYNow, -0.210 * chestScaleZNow);
            _axHolsterQuat.setFromEuler(_axEuler.set(-0.08, -0.04, -0.58, 'XYZ'));
            _axGripOffset
              .set(0, targetShovelHolsterPosY * chestScaleYNow, targetShovelHolsterPosZ * chestScaleZNow)
              .applyQuaternion(_axHolsterQuat);
            _axHolsterPos.add(_axGripOffset).applyQuaternion(_axChestQuat);
            _axHolsterPos.y += chestAgePosY;
            _axHolsterPos.z += chestAgePosZ;
            _axHolsterQuat.premultiply(_axChestQuat);

            _ikHiltTarget.set(0, 0.18 * chestScaleYNow, 0).applyQuaternion(_axHolsterQuat).add(_axHolsterPos);
            _ikShoulderL.set(targetShoulderLX, targetShoulderLY, targetShoulderLZ);
            const ikForearmL = solveTwoBoneArmIK(
              _ikShoulderL,
              _ikHiltTarget,
              _shPoleL,
              upperArmIkLen,
              lowerArmIkLen,
              _ikEulerOut
            );
            leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, unwrapAngleNear(_ikEulerOut.x, leftArmTargetX), wIkL);
            leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, unwrapAngleNear(_ikEulerOut.y, leftArmTargetY), wIkL);
            leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, unwrapAngleNear(_ikEulerOut.z, leftArmTargetZ), wIkL);
            leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, ikForearmL, wIkL);
          }
        }
      }
    }

    // 4.65. Analytical 2-Bone Foot-Lock IK (Continuous Gates — Zero Threshold Snaps)
    const ikGates = computeContinuousIkGateWeights({
      isRagdollActive,
      finisherActive: activeFinisherRole !== 'none',
      hasPreviewPose: Boolean(props.previewPose),
      isIdlePreview: !props.previewPose || props.previewPose === 'idle',
      hasGroundSampler: Boolean(t?.sampleGroundY),
      isGroundedEffective,
      locomotionW,
      waterPoseW,
      jumpLerp: anim.jumpLerp,
      controlledFallLerp: anim.controlledFallLerp,
      desperateFallLerp: anim.desperateFallLerp,
      stepDownLerp: anim.stepDownLerp,
      landingLerp: anim.landingLerp,
      stopBrakeLerp: anim.stopBrakeLerp,
      dodgeBlend: anim.dodgeBlend,
      counterAttackBlend: anim.counterAttackBlend,
      kickBlend: anim.kickBlend,
      proneLerp: anim.proneLerp,
      coverLerp: anim.coverLerp,
      dolphinDiveLerp: anim.dolphinDiveLerp,
      proneGetupLerp: anim.proneGetupLerp,
      unconsciousLerp: anim.unconsciousLerp,
      heldUpLerp: anim.heldUpLerp,
      combatStanceLegBlend: anim.combatStanceLegBlend,
      brawlerStanceLegBlend: anim.brawlerStanceLegBlend,
      totalStanceIkW,
      bowAimBlend: anim.bowAimBlend,
      moveLerp: anim.moveLerp,
    });
    anim.footLockGateSmooth = THREE.MathUtils.damp(anim.footLockGateSmooth, ikGates.footLockGate, 24.0, delta);
    anim.stationaryPinGateSmooth = THREE.MathUtils.damp(
      anim.stationaryPinGateSmooth,
      ikGates.stationaryPinGate,
      22.0,
      delta
    );

    if (anim.footLockGateSmooth <= 0.01 || !t?.sampleGroundY) {
      anim.footLockL.active = false;
      anim.footLockL.wasPlanted = false;
      anim.footLockR.active = false;
      anim.footLockR.wasPlanted = false;
      anim.smIkHipDrop = THREE.MathUtils.damp(anim.smIkHipDrop, 0, 14.0, delta);

      if (anim.stationaryPinGateSmooth > 0.01) {
        const activeFidgetId = idleFidgetRuntimeRef.current.activeId;
        const singleLegGesturing =
          isIdleFidgetActive &&
          (activeFidgetId === 'kick_grass_pebble' ||
            activeFidgetId === 'scuff_foot_ground' ||
            activeFidgetId === 'sigh_weight_shift_heel_tap');
        const gestureSide = idleFidgetRuntimeRef.current.sideSign; // +1 = Left foot gesturing, -1 = Right foot gesturing
        const pinL = !singleLegGesturing || gestureSide < 0;
        const pinR = !singleLegGesturing || gestureSide > 0;
        const pinBlend = anim.stationaryPinGateSmooth;

        if ((pinL || pinR) && pinBlend > 0.01) {
          const segLen = 0.375 * legLenScale;
          const maxSpan = 1.972 * segLen;
          const crouchZ = -0.022 * anim.crouchLerp * legLenScale;
          const anchorXL = hipX;
          const anchorZL = crouchZ;
          const anchorXR = -hipX;
          const anchorZR = crouchZ;

          _legBodyQuat.setFromEuler(_legEuler.set(targetBodyRotX, targetBodyRotY, targetBodyRotZ, 'XYZ'));
          _legInvBodyQuat.copy(_legBodyQuat).invert();
          _legHipOffL.set(hipX, -0.375, targetLegPosZ).applyQuaternion(_legBodyQuat);
          _legHipOffR.set(-hipX, -0.375, targetLegPosZ).applyQuaternion(_legBodyQuat);

          const dxL = anchorXL - (targetBodyX + _legHipOffL.x);
          const dzL = anchorZL - (targetBodyZ + _legHipOffL.z);
          const dxR = anchorXR - (targetBodyX + _legHipOffR.x);
          const dzR = anchorZR - (targetBodyZ + _legHipOffR.z);

          const horizL = Math.hypot(dxL, dzL);
          const horizR = Math.hypot(dxR, dzR);
          const maxHipYL = Math.sqrt(Math.max(0.04, maxSpan * maxSpan - horizL * horizL));
          const maxHipYR = Math.sqrt(Math.max(0.04, maxSpan * maxSpan - horizR * horizR));

          const curHipYL = targetBodyY + _legHipOffL.y;
          const curHipYR = targetBodyY + _legHipOffR.y;
          const dropNeeded = Math.max(
            0,
            pinL ? curHipYL - maxHipYL : 0,
            pinR ? curHipYR - maxHipYR : 0
          );
          const solvedBodyY = targetBodyY - dropNeeded * pinBlend;
          targetBodyY = solvedBodyY;

          if (pinL) {
            _legToFoot.set(dxL, -(solvedBodyY + _legHipOffL.y), dzL).applyQuaternion(_legInvBodyQuat);
            const dL = Math.min(1.982 * segLen, Math.hypot(_legToFoot.x, _legToFoot.y, _legToFoot.z));
            const kL = 2 * Math.acos(THREE.MathUtils.clamp(dL / (2 * segLen), 0.18, 0.999));
            const keepYawL = THREE.MathUtils.clamp(targetLeftLegY, -0.38, 0.38);
            const pyL = -segLen * (1 + Math.cos(kL));
            const pzL = -segLen * Math.sin(kL);
            const sinZ_L = THREE.MathUtils.clamp(
              (_legToFoot.x - pzL * Math.sin(keepYawL)) / Math.max(0.05, -pyL * Math.cos(keepYawL)),
              -0.75,
              0.75
            );
            const cLegZL = Math.asin(sinZ_L);
            const x1L = -pyL * sinZ_L;
            const y2L = pyL * Math.cos(cLegZL);
            const z2L = -x1L * Math.sin(keepYawL) + pzL * Math.cos(keepYawL);
            const rawThighL = Math.atan2(_legToFoot.z, _legToFoot.y) - Math.atan2(z2L, y2L);
            const cThighL = Math.atan2(Math.sin(rawThighL), Math.cos(rawThighL));
            const cFootL = -targetBodyRotX - cThighL - kL;

            targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, cThighL, pinBlend);
            targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, kL, pinBlend);
            targetLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, cFootL, pinBlend);
            targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, cLegZL, pinBlend);
          }

          if (pinR) {
            _legToFoot.set(dxR, -(solvedBodyY + _legHipOffR.y), dzR).applyQuaternion(_legInvBodyQuat);
            const dR = Math.min(1.982 * segLen, Math.hypot(_legToFoot.x, _legToFoot.y, _legToFoot.z));
            const kR = 2 * Math.acos(THREE.MathUtils.clamp(dR / (2 * segLen), 0.18, 0.999));
            const keepYawR = THREE.MathUtils.clamp(targetRightLegY, -0.38, 0.38);
            const pyR = -segLen * (1 + Math.cos(kR));
            const pzR = -segLen * Math.sin(kR);
            const sinZ_R = THREE.MathUtils.clamp(
              (_legToFoot.x - pzR * Math.sin(keepYawR)) / Math.max(0.05, -pyR * Math.cos(keepYawR)),
              -0.75,
              0.75
            );
            const cLegZR = Math.asin(sinZ_R);
            const x1R = -pyR * sinZ_R;
            const y2R = pyR * Math.cos(cLegZR);
            const z2R = -x1R * Math.sin(keepYawR) + pzR * Math.cos(keepYawR);
            const rawThighR = Math.atan2(_legToFoot.z, _legToFoot.y) - Math.atan2(z2R, y2R);
            const cThighR = Math.atan2(Math.sin(rawThighR), Math.cos(rawThighR));
            const cFootR = -targetBodyRotX - cThighR - kR;

            targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, cThighR, pinBlend);
            targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, kR, pinBlend);
            targetRightFootX = THREE.MathUtils.lerp(targetRightFootX, cFootR, pinBlend);
            targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, cLegZR, pinBlend);
          }
        }
      }
    } else if (t?.sampleGroundY) {
      const rootWX = t.pos.x;
      const rootWY = t.pos.y;
      const rootWZ = t.pos.z;
      const rootYaw = t.charYaw ?? t.yaw ?? 0;
      const cosY = Math.cos(rootYaw);
      const sinY = Math.sin(rootYaw);
      const L1 = 0.375 * legLenScale;
      const L2 = 0.36 * legLenScale;
      const maxReach = (L1 + L2) * 0.992;
      const softReach = (L1 + L2) * 0.975;
      const moveScaleIK = anim.footLockGateSmooth;
      const twoPi = Math.PI * 2;
      // Shorter stance contact duty factor when running/sprinting vs walking
      const contactEndP = THREE.MathUtils.lerp(Math.PI * 0.86, Math.PI * 0.54, anim.sprintLerp);
      const maxPinHoriz = 0.56 * legLenScale;

      _flBodyEuler.set(targetBodyRotX, targetBodyRotY, targetBodyRotZ, 'XYZ');
      _flBodyQuat.setFromEuler(_flBodyEuler);
      _flInvBodyQuat.copy(_flBodyQuat).invert();

      let extraHipDrop = 0;

      // Pass 1: Capture strike anchor, track floor height smoothly, keep foot pinned cleanly within physical reach
      for (let legIdx = 0; legIdx < 2; legIdx++) {
        const isL = legIdx === 0;
        const lock = isL ? anim.footLockL : anim.footLockR;
        const phaseRaw = isL ? anim.walkTime : anim.walkTime + Math.PI;
        const p = ((phaseRaw % twoPi) + twoPi) % twoPi;
        const isPlanted = p >= 0.02 && p <= contactEndP;
        const sideSign = isL ? 1 : -1;
        const thighX = isL ? targetLeftThighX : targetRightThighX;
        const legY = isL ? targetLeftLegY : targetRightLegY;
        const legZ = isL ? targetLeftLegZ : targetRightLegZ;
        const kneeX = isL ? targetLeftKneeX : targetRightKneeX;

        _flHipLocal.set(sideSign * hipX, -0.375, targetLegPosZ).applyQuaternion(_flBodyQuat);
        _flHipLocal.x += targetBodyX;
        _flHipLocal.y += targetBodyY;
        _flHipLocal.z += targetBodyZ;

        _flLegEuler.set(thighX, legY, legZ, 'XYZ');
        _flLegQuat.setFromEuler(_flLegEuler);
        _flTmpVec.set(0, -L1, 0).applyQuaternion(_flLegQuat);
        _flKneeQuat.setFromAxisAngle(_pkAxisX, kneeX);
        _flCalfQuat.copy(_flLegQuat).multiply(_flKneeQuat);
        _flAnkleLocal.set(0, -L2, 0).applyQuaternion(_flCalfQuat).add(_flTmpVec);
        _flAnkleLocal.applyQuaternion(_flBodyQuat).add(_flHipLocal);

        const fkWX = rootWX + (_flAnkleLocal.x * cosY + _flAnkleLocal.z * sinY) * overallScale;
        const fkWY = rootWY + _flAnkleLocal.y * overallScale;
        const fkWZ = rootWZ + (-_flAnkleLocal.x * sinY + _flAnkleLocal.z * cosY) * overallScale;

        if (isPlanted && !lock.wasPlanted) {
          const strikeGY = t.sampleGroundY(fkWX, fkWZ, rootWY);
          const clampedGY = THREE.MathUtils.clamp(
            strikeGY,
            rootWY - 0.42 * overallScale,
            rootWY + 0.36 * overallScale
          );
          lock.wx = fkWX;
          lock.wy = clampedGY + 0.018 * overallScale * legLenScale;
          lock.wz = fkWZ;
          lock.active = true;
        }
        lock.wasPlanted = isPlanted;

        if (lock.active && isPlanted) {
          const liveGY = t.sampleGroundY(lock.wx, lock.wz, rootWY);
          const clampedLiveGY = THREE.MathUtils.clamp(
            liveGY,
            rootWY - 0.42 * overallScale,
            rootWY + 0.36 * overallScale
          );
          lock.wy = THREE.MathUtils.damp(
            lock.wy,
            clampedLiveGY + 0.018 * overallScale * legLenScale,
            34.0,
            delta
          );

          const hipWX = rootWX + (_flHipLocal.x * cosY + _flHipLocal.z * sinY) * overallScale;
          const hipWZ = rootWZ + (-_flHipLocal.x * sinY + _flHipLocal.z * cosY) * overallScale;
          const offX = (lock.wx - hipWX) / overallScale;
          const offZ = (lock.wz - hipWZ) / overallScale;
          const dHoriz = Math.hypot(offX, offZ);

          if (dHoriz > maxPinHoriz && dHoriz > 1e-4) {
            const clampScale = maxPinHoriz / dHoriz;
            lock.wx = hipWX + offX * clampScale * overallScale;
            lock.wz = hipWZ + offZ * clampScale * overallScale;
          }
          const clampedHoriz = Math.min(dHoriz, maxPinHoriz);
          const dwY = (lock.wy - rootWY) / overallScale;
          const dTotal = Math.hypot(clampedHoriz, dwY - _flHipLocal.y);
          if (dTotal > softReach) {
            const isTerrainStepDown = lock.wy < rootWY - 0.035 * overallScale;
            const maxAllowedDrop = (isTerrainStepDown ? 0.095 : 0.075) * legLenScale;
            extraHipDrop = Math.max(extraHipDrop, Math.min(maxAllowedDrop, dTotal - softReach));
          }
        } else {
          lock.active = false;
          if (!isPlanted) {
            // Swing leg terrain step clearance: lift swinging knee over elevated voxel steps
            const rawGY = t.sampleGroundY(fkWX, fkWZ, rootWY);
            const stepClearDelta = rawGY + 0.045 * overallScale * legLenScale - fkWY;
            if (stepClearDelta > 0.01 && rawGY <= rootWY + 0.45 * overallScale) {
              const liftAmt = THREE.MathUtils.clamp(stepClearDelta * 2.1, 0, 0.72) * moveScaleIK;
              if (isL) {
                targetLeftKneeX = Math.min(1.85, targetLeftKneeX + liftAmt);
                targetLeftThighX -= liftAmt * 0.48;
              } else {
                targetRightKneeX = Math.min(1.85, targetRightKneeX + liftAmt);
                targetRightThighX -= liftAmt * 0.48;
              }
            }
          }
        }
      }

      anim.smIkHipDrop = THREE.MathUtils.damp(anim.smIkHipDrop, extraHipDrop * moveScaleIK, 18.0, delta);
      if (anim.smIkHipDrop > 0.0005) {
        targetBodyY -= anim.smIkHipDrop;
      }

      // Pass 2: Analytical 2-bone leg IK keeping sole pressed on floor (preserving Δy when clamping reach)
      for (let legIdx = 0; legIdx < 2; legIdx++) {
        const isL = legIdx === 0;
        const lock = isL ? anim.footLockL : anim.footLockR;
        if (!lock.active) continue;
        const phaseRaw = isL ? anim.walkTime : anim.walkTime + Math.PI;
        const p = ((phaseRaw % twoPi) + twoPi) % twoPi;
        const isPlanted = p >= 0.02 && p <= contactEndP;
        if (!isPlanted) continue;

        const plantIn = smooth01((p - 0.02) / 0.14);
        const plantOut =
          p > contactEndP - 0.26 ? 1 - smooth01((p - (contactEndP - 0.26)) / 0.26) : 1;
        const plantWeight = Math.min(plantIn, plantOut);

        const sideSign = isL ? 1 : -1;
        _flHipLocal.set(sideSign * hipX, -0.375, targetLegPosZ).applyQuaternion(_flBodyQuat);
        _flHipLocal.x += targetBodyX;
        _flHipLocal.y += targetBodyY;
        _flHipLocal.z += targetBodyZ;

        const dwX = (lock.wx - rootWX) / overallScale;
        const dwY = (lock.wy - rootWY) / overallScale;
        const dwZ = (lock.wz - rootWZ) / overallScale;
        const locX = dwX * cosY - dwZ * sinY;
        const locZ = dwX * sinY + dwZ * cosY;

        const surgeIkMask =
          anim.sprintSurgeLerp > 0.05 &&
          (isL ? anim.sprintSurgePushLeg === 0 : anim.sprintSurgePushLeg === 1)
            ? 1 - anim.sprintSurgeLerp * anim.sprintSurgeIntensity * 0.92
            : 1;
        const ikW = plantWeight * moveScaleIK * surgeIkMask;
        if (ikW <= 0.01) continue;

        _flToTarget.set(locX - _flHipLocal.x, dwY - _flHipLocal.y, locZ - _flHipLocal.z);
        _flToTarget.applyQuaternion(_flInvBodyQuat);

        const rawDist = _flToTarget.length();
        if (rawDist < 1e-4) continue;
        if (rawDist > maxReach) {
          const safeDy = THREE.MathUtils.clamp(_flToTarget.y, -maxReach * 0.985, -0.18 * legLenScale);
          const maxHorizForY = Math.sqrt(Math.max(0.002, maxReach * maxReach - safeDy * safeDy));
          const horizNow = Math.hypot(_flToTarget.x, _flToTarget.z);
          _flToTarget.y = safeDy;
          if (horizNow > maxHorizForY && horizNow > 1e-4) {
            const hScale = maxHorizForY / horizNow;
            _flToTarget.x *= hScale;
            _flToTarget.z *= hScale;
          }
        } else if (rawDist < 0.22 * legLenScale) {
          _flToTarget.multiplyScalar((0.22 * legLenScale) / rawDist);
        }

        const downPlane = Math.max(0.14, Math.hypot(_flToTarget.y < 0 ? -_flToTarget.y : 0.14, _flToTarget.x));
        const dSagittal = THREE.MathUtils.clamp(Math.hypot(_flToTarget.z, downPlane), 0.22 * legLenScale, maxReach);
        const aimPitch = -Math.atan2(_flToTarget.z, downPlane);
        const cosAlpha = THREE.MathUtils.clamp(
          (L1 * L1 + dSagittal * dSagittal - L2 * L2) / (2 * L1 * dSagittal),
          -1,
          1
        );
        const cosKnee = THREE.MathUtils.clamp(
          (L1 * L1 + L2 * L2 - dSagittal * dSagittal) / (2 * L1 * L2),
          -1,
          1
        );
        const ikThighX = aimPitch - Math.acos(cosAlpha);
        const ikKneeX = THREE.MathUtils.clamp(Math.PI - Math.acos(cosKnee), 0.10, 2.05);
        const ikLegZ = THREE.MathUtils.clamp(
          Math.atan2(_flToTarget.x, Math.hypot(_flToTarget.y, _flToTarget.z)),
          -0.46,
          0.46
        );
        const sStance = p / Math.PI;
        const fkFoot = isL ? targetLeftFootX : targetRightFootX;
        const flatWorldFootX = -targetBodyRotX - ikThighX - ikKneeX;
        const heelRollKeep = sStance < 0.16 ? 1 - smooth01(sStance / 0.16) : 0;
        const toeOffKeep = sStance > 0.60 ? smooth01((sStance - 0.60) / 0.30) : 0;
        const ikFootX = THREE.MathUtils.lerp(flatWorldFootX, fkFoot, Math.max(heelRollKeep, toeOffKeep));

        if (isL) {
          targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, ikThighX, ikW);
          targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, ikKneeX, ikW);
          targetLeftLegY *= 1 - ikW * 0.72;
          targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, ikLegZ, ikW);
          targetLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, ikFootX, ikW);
        } else {
          targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, ikThighX, ikW);
          targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, ikKneeX, ikW);
          targetRightLegY *= 1 - ikW * 0.72;
          targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, ikLegZ, ikW);
          targetRightFootX = THREE.MathUtils.lerp(targetRightFootX, ikFootX, ikW);
        }
      }
    }

    // 4.7. Creative Multi-Variant Lethal Sword Finisher Choreographies (0..4)
    if (activeFinisherRole === 'attacker') {
      const fu = activeFinisherProg;
      const fv = activeFinisherVariant;
      if (swordInRightHandRef.current) {
        swordInRightHandRef.current.visible = true;
      }
      if (swordInScabbardRef.current) {
        swordInScabbardRef.current.visible = false;
      }

      if (fv === 1) {
        // Variant 1: Pommel Bash Guard-Break -> Overhead Collar/Neck Impale -> Blade Rip
        if (fu < 0.24) {
          const p1 = smooth01(fu / 0.24);
          const strike = Math.sin(p1 * Math.PI);
          targetBodyY = standingBodyY - 0.08 * strike * legLenScale;
          targetBodyZ = 0.08 * strike;
          targetBodyRotX = 0.14 * strike;
          targetBodyRotY = THREE.MathUtils.lerp(-0.22, 0.36, p1);
          targetChestRotY = THREE.MathUtils.lerp(-0.34, 0.44, p1);
          rightArmTargetX = -1.24; rightArmTargetY = THREE.MathUtils.lerp(-0.35, 0.72, p1); rightArmTargetZ = -0.20;
          rightForearmTargetX = -1.28;
          leftArmTargetX = -0.82; leftArmTargetY = -0.32; leftArmTargetZ = 0.24; leftForearmTargetX = -0.96;
          targetLeftThighX = -0.52 * p1; targetLeftKneeX = 0.68 * p1;
          targetRightThighX = 0.40 * p1; targetRightKneeX = 0.26 * p1;
          targetSwordRotX = 0.32; targetSwordRotY = 0; targetSwordRotZ = 0.28;
        } else if (fu < 0.52) {
          const p2 = smooth01((fu - 0.24) / 0.28);
          const raise = p2 < 0.45 ? p2 / 0.45 : 1 - (p2 - 0.45) / 0.55;
          targetBodyY = standingBodyY - (0.06 + 0.14 * (1 - raise)) * legLenScale;
          targetBodyZ = 0.12 * (1 - raise);
          targetBodyRotX = THREE.MathUtils.lerp(-0.08, 0.28, p2);
          targetBodyRotY = THREE.MathUtils.lerp(0.36, -0.10, p2);
          targetChestRotY = THREE.MathUtils.lerp(0.44, 0.28, p2);
          if (p2 < 0.42) {
            const c2 = ease5(p2 / 0.42);
            rightArmTargetX = THREE.MathUtils.lerp(-1.24, -2.56, c2);
            rightArmTargetY = THREE.MathUtils.lerp(0.72, -0.18, c2);
            rightForearmTargetX = THREE.MathUtils.lerp(-1.28, -0.68, c2);
            targetSwordRotX = THREE.MathUtils.lerp(0.32, Math.PI + 0.42, c2);
          } else {
            const d2 = 1 - Math.pow(1 - (p2 - 0.42) / 0.58, 2.8);
            rightArmTargetX = THREE.MathUtils.lerp(-2.56, -1.16, d2);
            rightArmTargetY = THREE.MathUtils.lerp(-0.18, 0.18, d2);
            rightArmTargetZ = 0.12 * d2;
            rightForearmTargetX = THREE.MathUtils.lerp(-0.68, -0.12, d2);
            targetSwordRotX = Math.PI + 0.44;
          }
          leftArmTargetX = -0.44; leftArmTargetY = -0.22; leftArmTargetZ = 0.42; leftForearmTargetX = -1.04;
          targetLeftThighX = -0.78; targetLeftKneeX = 0.88;
          targetRightThighX = 0.56; targetRightKneeX = 0.28; targetRightFootX = -0.48;
          targetSwordPosZ = 0.032;
        } else if (fu < 0.80) {
          const tEnv = Math.sin(((fu - 0.52) / 0.28) * Math.PI);
          targetBodyY = standingBodyY - 0.20 * legLenScale;
          targetBodyZ = 0.14;
          targetBodyRotX = 0.28 + tEnv * 0.04;
          targetChestRotX = 0.16;
          targetChestRotY = 0.28;
          targetHeadRotX = 0.16;
          rightArmTargetX = -1.16 + tEnv * 0.08;
          rightArmTargetY = 0.18 + tEnv * 0.12;
          rightForearmTargetX = -0.12;
          leftArmTargetX = -0.78; leftArmTargetY = -0.42; leftArmTargetZ = 0.22; leftForearmTargetX = -0.78;
          targetLeftThighX = -0.78; targetLeftKneeX = 0.88;
          targetRightThighX = 0.56; targetRightKneeX = 0.28; targetRightFootX = -0.48;
          targetSwordRotX = Math.PI + 0.44;
          targetSwordRotZ = tEnv * 0.34;
        } else {
          const p4 = ease5((fu - 0.80) / 0.20);
          targetBodyY = THREE.MathUtils.lerp(standingBodyY - 0.20 * legLenScale, standingBodyY, p4);
          targetBodyZ = THREE.MathUtils.lerp(0.14, 0, p4);
          targetBodyRotX = THREE.MathUtils.lerp(0.28, 0.05, p4);
          rightArmTargetX = THREE.MathUtils.lerp(-1.16, -0.46, p4);
          rightForearmTargetX = THREE.MathUtils.lerp(-0.12, -0.64, p4);
          leftArmTargetX = THREE.MathUtils.lerp(-0.78, -0.44, p4);
          leftForearmTargetX = THREE.MathUtils.lerp(-0.78, -0.78, p4);
          targetLeftThighX = THREE.MathUtils.lerp(-0.78, 0, p4);
          targetLeftKneeX = THREE.MathUtils.lerp(0.88, 0, p4);
          targetRightThighX = THREE.MathUtils.lerp(0.56, 0, p4);
          targetRightKneeX = THREE.MathUtils.lerp(0.28, 0, p4);
          targetSwordRotX = THREE.MathUtils.lerp(Math.PI + 0.44, 1.84, p4);
        }
      } else if (fv === 2) {
        // Variant 2: Wide Belly Slash -> Step-Inside Reverse-Grip Downward Spine Plunge
        if (fu < 0.30) {
          const p1 = ease5(fu / 0.30);
          const wind = p1 < 0.45 ? p1 / 0.45 : 0;
          const cut = p1 >= 0.45 ? (p1 - 0.45) / 0.55 : 0;
          targetBodyY = standingBodyY - 0.11 * legLenScale;
          targetBodyZ = 0.06 * cut;
          targetBodyRotX = 0.14;
          targetBodyRotY = p1 < 0.45 ? -0.48 * wind : THREE.MathUtils.lerp(-0.48, 0.46, cut);
          targetChestRotY = p1 < 0.45 ? -0.54 * wind : THREE.MathUtils.lerp(-0.54, 0.56, cut);
          rightArmTargetX = -1.28;
          rightArmTargetY = p1 < 0.45 ? -0.78 * wind : THREE.MathUtils.lerp(-0.78, 0.86, cut);
          rightArmTargetZ = -0.34;
          rightForearmTargetX = p1 < 0.45 ? -0.68 : -0.18;
          leftArmTargetX = -0.68; leftArmTargetZ = 0.38; leftForearmTargetX = -0.92;
          targetLeftThighX = -0.58; targetLeftKneeX = 0.72;
          targetRightThighX = 0.46; targetRightKneeX = 0.28;
          targetSwordRotX = Math.PI * 0.55; targetSwordRotZ = 1.28;
        } else if (fu < 0.56) {
          const p2 = smooth01((fu - 0.30) / 0.26);
          if (p2 < 0.46) {
            const lift = ease5(p2 / 0.46);
            targetBodyY = standingBodyY - 0.06 * legLenScale;
            targetBodyZ = 0.14 * lift;
            targetBodyRotY = THREE.MathUtils.lerp(0.46, -0.06, lift);
            targetChestRotY = THREE.MathUtils.lerp(0.56, 0.14, lift);
            rightArmTargetX = THREE.MathUtils.lerp(-1.28, -2.42, lift);
            rightArmTargetY = THREE.MathUtils.lerp(0.86, 0.08, lift);
            rightArmTargetZ = -0.14;
            rightForearmTargetX = THREE.MathUtils.lerp(-0.18, -0.54, lift);
            targetSwordRotX = THREE.MathUtils.lerp(Math.PI * 0.55, 0.06, lift);
            targetSwordRotZ = THREE.MathUtils.lerp(1.28, 0, lift);
          } else {
            const plunge = 1 - Math.pow(1 - (p2 - 0.46) / 0.54, 3.0);
            targetBodyY = standingBodyY - (0.06 + 0.18 * plunge) * legLenScale;
            targetBodyZ = 0.16;
            targetBodyRotX = 0.30 * plunge;
            rightArmTargetX = THREE.MathUtils.lerp(-2.42, -0.92, plunge);
            rightArmTargetY = 0.08;
            rightArmTargetZ = 0.08;
            rightForearmTargetX = THREE.MathUtils.lerp(-0.54, -0.22, plunge);
            targetSwordRotX = 0.12;
          }
          leftArmTargetX = -1.24; leftArmTargetY = -0.24; leftArmTargetZ = 0.18; leftForearmTargetX = -0.52;
          targetLeftThighX = -0.82; targetLeftKneeX = 0.94;
          targetRightThighX = 0.58; targetRightKneeX = 0.28;
        } else if (fu < 0.80) {
          const shudder = Math.sin(fu * 48) * 0.015;
          targetBodyY = standingBodyY - 0.24 * legLenScale;
          targetBodyZ = 0.16;
          targetBodyRotX = 0.30 + shudder;
          rightArmTargetX = -0.92; rightForearmTargetX = -0.22;
          leftArmTargetX = -1.26; leftForearmTargetX = -0.54;
          targetLeftThighX = -0.82; targetLeftKneeX = 0.94;
          targetRightThighX = 0.58; targetRightKneeX = 0.28;
          targetSwordRotX = 0.12;
        } else {
          const p4 = ease5((fu - 0.80) / 0.20);
          targetBodyY = THREE.MathUtils.lerp(standingBodyY - 0.24 * legLenScale, standingBodyY, p4);
          targetBodyZ = THREE.MathUtils.lerp(0.16, 0, p4);
          targetBodyRotX = THREE.MathUtils.lerp(0.30, 0.05, p4);
          rightArmTargetX = THREE.MathUtils.lerp(-0.92, -0.46, p4);
          rightForearmTargetX = THREE.MathUtils.lerp(-0.22, -0.64, p4);
          leftArmTargetX = THREE.MathUtils.lerp(-1.26, -0.44, p4);
          leftForearmTargetX = THREE.MathUtils.lerp(-0.54, -0.78, p4);
          targetLeftThighX = THREE.MathUtils.lerp(-0.82, 0, p4);
          targetLeftKneeX = THREE.MathUtils.lerp(0.94, 0, p4);
          targetRightThighX = THREE.MathUtils.lerp(0.58, 0, p4);
          targetRightKneeX = THREE.MathUtils.lerp(0.28, 0, p4);
          targetSwordRotX = THREE.MathUtils.lerp(0.12, 1.84, p4);
        }
      } else if (fv === 3) {
        // Variant 3: Low Duck Thigh Sweep -> Two-Handed Overhead Chest Plunge
        if (fu < 0.30) {
          const p1 = ease5(fu / 0.30);
          const sweep = Math.sin(p1 * Math.PI);
          targetBodyY = standingBodyY - 0.24 * sweep * legLenScale;
          targetBodyRotX = 0.26 * sweep;
          targetBodyRotY = THREE.MathUtils.lerp(-0.42, 0.44, p1);
          targetChestRotY = THREE.MathUtils.lerp(-0.48, 0.48, p1);
          rightArmTargetX = -0.74; rightArmTargetY = THREE.MathUtils.lerp(-0.72, 0.78, p1); rightArmTargetZ = -0.36;
          rightForearmTargetX = -0.34;
          leftArmTargetX = -0.62; leftArmTargetZ = 0.34; leftForearmTargetX = -1.12;
          targetLeftThighX = -0.92 * sweep; targetLeftKneeX = 1.24 * sweep;
          targetRightThighX = 0.46 * sweep; targetRightKneeX = 0.56 * sweep;
          targetSwordRotX = Math.PI * 0.52; targetSwordRotZ = -1.24;
        } else if (fu < 0.58) {
          const p2 = smooth01((fu - 0.30) / 0.28);
          if (p2 < 0.48) {
            const hoist = ease5(p2 / 0.48);
            targetBodyY = standingBodyY - 0.05 * hoist * legLenScale;
            targetBodyZ = 0.08 * hoist;
            targetBodyRotX = THREE.MathUtils.lerp(0.10, -0.14, hoist);
            targetBodyRotY = THREE.MathUtils.lerp(0.44, 0, hoist);
            targetChestRotY = THREE.MathUtils.lerp(0.48, 0.05, hoist);
            rightArmTargetX = THREE.MathUtils.lerp(-0.74, -2.52, hoist);
            rightArmTargetY = THREE.MathUtils.lerp(0.78, 0.22, hoist);
            rightArmTargetZ = 0.14 * hoist;
            rightForearmTargetX = THREE.MathUtils.lerp(-0.34, -0.72, hoist);
            leftArmTargetX = THREE.MathUtils.lerp(-0.62, -2.38, hoist);
            leftArmTargetY = THREE.MathUtils.lerp(0, -0.38, hoist);
            leftArmTargetZ = -0.12 * hoist;
            leftForearmTargetX = THREE.MathUtils.lerp(-1.12, -0.68, hoist);
            targetSwordRotX = THREE.MathUtils.lerp(Math.PI * 0.52, Math.PI + 0.52, hoist);
            targetSwordRotZ = THREE.MathUtils.lerp(-1.24, 0, hoist);
          } else {
            const plunge = 1 - Math.pow(1 - (p2 - 0.48) / 0.52, 2.8);
            targetBodyY = standingBodyY - (0.05 + 0.22 * plunge) * legLenScale;
            targetBodyZ = 0.16;
            targetBodyRotX = THREE.MathUtils.lerp(-0.14, 0.32, plunge);
            rightArmTargetX = THREE.MathUtils.lerp(-2.52, -1.12, plunge);
            rightArmTargetY = 0.22; rightArmTargetZ = 0.16;
            rightForearmTargetX = THREE.MathUtils.lerp(-0.72, -0.16, plunge);
            leftArmTargetX = THREE.MathUtils.lerp(-2.38, -1.16, plunge);
            leftArmTargetY = -0.44; leftArmTargetZ = -0.16;
            leftForearmTargetX = THREE.MathUtils.lerp(-0.68, -0.22, plunge);
            targetSwordRotX = Math.PI + 0.54;
          }
          targetLeftThighX = -0.84; targetLeftKneeX = 0.96;
          targetRightThighX = 0.54; targetRightKneeX = 0.32;
        } else if (fu < 0.82) {
          const tw = Math.sin(((fu - 0.58) / 0.24) * Math.PI);
          targetBodyY = standingBodyY - 0.27 * legLenScale;
          targetBodyZ = 0.16;
          targetBodyRotX = 0.32 + tw * 0.04;
          rightArmTargetX = -1.12; rightArmTargetY = 0.22 + tw * 0.10; rightArmTargetZ = 0.16; rightForearmTargetX = -0.16;
          leftArmTargetX = -1.16; leftArmTargetY = -0.44; leftArmTargetZ = -0.16; leftForearmTargetX = -0.22;
          targetLeftThighX = -0.84; targetLeftKneeX = 0.96;
          targetRightThighX = 0.54; targetRightKneeX = 0.32;
          targetSwordRotX = Math.PI + 0.54; targetSwordRotZ = tw * 0.36;
        } else {
          const p4 = ease5((fu - 0.82) / 0.18);
          targetBodyY = THREE.MathUtils.lerp(standingBodyY - 0.27 * legLenScale, standingBodyY, p4);
          targetBodyZ = THREE.MathUtils.lerp(0.16, 0, p4);
          targetBodyRotX = THREE.MathUtils.lerp(0.32, 0.05, p4);
          rightArmTargetX = THREE.MathUtils.lerp(-1.12, -0.46, p4);
          rightForearmTargetX = THREE.MathUtils.lerp(-0.16, -0.64, p4);
          leftArmTargetX = THREE.MathUtils.lerp(-1.16, -0.44, p4);
          leftForearmTargetX = THREE.MathUtils.lerp(-0.22, -0.78, p4);
          targetLeftThighX = THREE.MathUtils.lerp(-0.84, 0, p4);
          targetLeftKneeX = THREE.MathUtils.lerp(0.96, 0, p4);
          targetRightThighX = THREE.MathUtils.lerp(0.54, 0, p4);
          targetRightKneeX = THREE.MathUtils.lerp(0.32, 0, p4);
          targetSwordRotX = THREE.MathUtils.lerp(Math.PI + 0.54, 1.84, p4);
        }
      } else if (fv === 4) {
        // Variant 4: 360° Tactical Pivot Spin & Half-Sword Heart Thrust
        if (fu < 0.34) {
          const p1 = ease5(fu / 0.34);
          const arch = Math.sin(p1 * Math.PI);
          targetBodyY = standingBodyY - 0.10 * arch * legLenScale;
          targetBodyRotX = 0.10 * arch;
          targetBodyRotY = -Math.PI * 2 * p1;
          targetChestRotY = -0.24 * arch;
          rightArmTargetX = THREE.MathUtils.lerp(-0.46, 0.18, p1);
          rightArmTargetY = 0.18; rightArmTargetZ = -0.18;
          rightForearmTargetX = THREE.MathUtils.lerp(-0.64, -1.48, p1);
          leftArmTargetX = -1.04; leftArmTargetY = -0.48; leftArmTargetZ = 0.22; leftForearmTargetX = -0.64;
          targetLeftThighX = -0.48 * arch; targetLeftKneeX = 0.68 * arch;
          targetRightThighX = 0.36 * arch; targetRightKneeX = 0.42 * arch;
          targetSwordRotX = Math.PI + 0.08;
        } else if (fu < 0.56) {
          const p2 = 1 - Math.pow(1 - (fu - 0.34) / 0.22, 2.8);
          targetBodyY = standingBodyY - (0.08 + 0.10 * p2) * legLenScale;
          targetBodyZ = 0.18 * p2;
          targetBodyRotX = 0.22 * p2;
          targetBodyRotY = -Math.PI * 2 + 0.10 * p2;
          targetChestRotY = THREE.MathUtils.lerp(-0.24, 0.36, p2);
          targetHeadRotY = -0.32 * p2;
          rightArmTargetX = THREE.MathUtils.lerp(0.18, -1.46, p2);
          rightArmTargetY = THREE.MathUtils.lerp(0.18, 0.04, p2);
          rightArmTargetZ = THREE.MathUtils.lerp(-0.18, 0.16, p2);
          rightForearmTargetX = THREE.MathUtils.lerp(-1.48, -0.05, p2);
          // Half-sword guide left hand extends straight along thrust
          leftArmTargetX = THREE.MathUtils.lerp(-1.04, -1.32, p2);
          leftArmTargetY = -0.58; leftArmTargetZ = 0.10;
          leftForearmTargetX = THREE.MathUtils.lerp(-0.64, -0.32, p2);
          targetLeftThighX = -0.88 * p2; targetLeftKneeX = 0.94 * p2;
          targetRightThighX = 0.68 * p2; targetRightKneeX = 0.22 * p2; targetRightFootX = -0.54 * p2;
          targetSwordPosZ = 0.038; targetSwordRotX = Math.PI + 0.04;
        } else if (fu < 0.78) {
          const tw = Math.sin(((fu - 0.56) / 0.22) * Math.PI);
          targetBodyY = standingBodyY - 0.18 * legLenScale;
          targetBodyZ = 0.18;
          targetBodyRotX = 0.22;
          targetBodyRotY = -Math.PI * 2 + 0.10;
          targetChestRotY = 0.36;
          targetHeadRotY = -0.30;
          rightArmTargetX = -1.46; rightArmTargetY = 0.04 + tw * 0.16; rightArmTargetZ = 0.16; rightForearmTargetX = -0.05;
          leftArmTargetX = -1.32; leftArmTargetY = -0.58; leftForearmTargetX = -0.32;
          targetLeftThighX = -0.88; targetLeftKneeX = 0.94;
          targetRightThighX = 0.68; targetRightKneeX = 0.22; targetRightFootX = -0.54;
          targetSwordPosZ = 0.038; targetSwordRotX = Math.PI + 0.04; targetSwordRotZ = tw * 0.44;
        } else {
          const p4 = ease5((fu - 0.78) / 0.22);
          targetBodyY = THREE.MathUtils.lerp(standingBodyY - 0.18 * legLenScale, standingBodyY, p4);
          targetBodyZ = THREE.MathUtils.lerp(0.18, 0, p4);
          targetBodyRotX = THREE.MathUtils.lerp(0.22, 0.05, p4);
          targetBodyRotY = THREE.MathUtils.lerp(-Math.PI * 2 + 0.10, -Math.PI * 2 - 0.18, p4);
          targetChestRotY = THREE.MathUtils.lerp(0.36, -0.10, p4);
          rightArmTargetX = THREE.MathUtils.lerp(-1.46, -0.46, p4);
          rightArmTargetY = THREE.MathUtils.lerp(0.04, 0.24, p4);
          rightArmTargetZ = THREE.MathUtils.lerp(0.16, -0.24, p4);
          rightForearmTargetX = THREE.MathUtils.lerp(-0.05, -0.64, p4);
          leftArmTargetX = THREE.MathUtils.lerp(-1.32, -0.44, p4);
          leftForearmTargetX = THREE.MathUtils.lerp(-0.32, -0.78, p4);
          targetLeftThighX = THREE.MathUtils.lerp(-0.88, 0, p4);
          targetLeftKneeX = THREE.MathUtils.lerp(0.94, 0, p4);
          targetRightThighX = THREE.MathUtils.lerp(0.68, 0, p4);
          targetRightKneeX = THREE.MathUtils.lerp(0.22, 0, p4);
          targetSwordRotX = THREE.MathUtils.lerp(Math.PI + 0.04, 1.84, p4);
        }
      } else {
        // Variant 0 (Default): Step-In Deep Lunge Chest Impale, Twist Hold & Clean Withdrawal
        if (fu < 0.22) {
          const p1 = smooth01(fu / 0.22);
          targetBodyY = THREE.MathUtils.lerp(targetBodyY, standingBodyY - 0.09 * legLenScale, p1);
          targetBodyZ = THREE.MathUtils.lerp(targetBodyZ, -0.08, p1);
          targetBodyRotX = THREE.MathUtils.lerp(targetBodyRotX, 0.06, p1);
          targetBodyRotY = THREE.MathUtils.lerp(targetBodyRotY, -0.28, p1);
          targetChestRotX = THREE.MathUtils.lerp(targetChestRotX, 0.08, p1);
          targetChestRotY = THREE.MathUtils.lerp(targetChestRotY, -0.32, p1);

          targetShoulderRX = THREE.MathUtils.lerp(targetShoulderRX, -shoulderX * 0.92, p1);
          rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, 0.22, p1);
          rightArmTargetY = THREE.MathUtils.lerp(rightArmTargetY, 0.14, p1);
          rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, -0.14, p1);
          rightForearmTargetX = THREE.MathUtils.lerp(rightForearmTargetX, -1.46, p1);

          leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, -0.78, p1);
          leftArmTargetY = THREE.MathUtils.lerp(leftArmTargetY, -0.32, p1);
          leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, 0.28, p1);
          leftForearmTargetX = THREE.MathUtils.lerp(leftForearmTargetX, -0.84, p1);

          targetLeftThighX = THREE.MathUtils.lerp(targetLeftThighX, -0.58, p1);
          targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, 0.72, p1);
          targetLeftFootX = THREE.MathUtils.lerp(targetLeftFootX, -0.14, p1);
          targetRightThighX = THREE.MathUtils.lerp(targetRightThighX, 0.44, p1);
          targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, 0.30, p1);
          targetRightFootX = THREE.MathUtils.lerp(targetRightFootX, -0.38, p1);

          targetSwordPosZ = THREE.MathUtils.lerp(0.015, 0.025, p1);
          targetSwordRotX = THREE.MathUtils.lerp(targetSwordRotX, Math.PI + 0.08, p1);
          targetSwordRotY = THREE.MathUtils.lerp(targetSwordRotY, 0.0, p1);
          targetSwordRotZ = THREE.MathUtils.lerp(targetSwordRotZ, 0.0, p1);
        } else if (fu < 0.44) {
          const p2 = 1 - Math.pow(1 - (fu - 0.22) / 0.22, 2.8);
          targetBodyY = THREE.MathUtils.lerp(standingBodyY - 0.09 * legLenScale, standingBodyY - 0.15 * legLenScale, p2);
          targetBodyZ = THREE.MathUtils.lerp(-0.08, 0.15, p2);
          targetBodyRotX = THREE.MathUtils.lerp(0.06, 0.20, p2);
          targetBodyRotY = THREE.MathUtils.lerp(-0.28, 0.08, p2);
          targetChestRotX = THREE.MathUtils.lerp(0.08, 0.12, p2);
          targetChestRotY = THREE.MathUtils.lerp(-0.32, 0.34, p2);
          targetHeadRotX = THREE.MathUtils.lerp(targetHeadRotX, -0.12, p2);
          targetHeadRotY = THREE.MathUtils.lerp(targetHeadRotY, -0.34, p2);

          targetShoulderRX = THREE.MathUtils.lerp(-shoulderX * 0.92, -shoulderX * 0.72, p2);
          rightArmTargetX = THREE.MathUtils.lerp(0.22, -1.44, p2);
          rightArmTargetY = THREE.MathUtils.lerp(0.14, 0.02, p2);
          rightArmTargetZ = THREE.MathUtils.lerp(-0.14, 0.18, p2);
          rightForearmTargetX = THREE.MathUtils.lerp(-1.46, -0.06, p2);

          leftArmTargetX = THREE.MathUtils.lerp(-0.78, -0.32, p2);
          leftArmTargetY = THREE.MathUtils.lerp(-0.32, -0.18, p2);
          leftArmTargetZ = THREE.MathUtils.lerp(0.28, 0.48, p2);
          leftForearmTargetX = THREE.MathUtils.lerp(-0.84, -0.92, p2);

          targetLeftThighX = THREE.MathUtils.lerp(-0.58, -0.82, p2);
          targetLeftKneeX = THREE.MathUtils.lerp(0.72, 0.88, p2);
          targetLeftFootX = THREE.MathUtils.lerp(-0.14, -0.08, p2);
          targetRightThighX = THREE.MathUtils.lerp(0.44, 0.62, p2);
          targetRightKneeX = THREE.MathUtils.lerp(0.30, 0.24, p2);
          targetRightFootX = THREE.MathUtils.lerp(-0.38, -0.52, p2);

          targetSwordPosZ = THREE.MathUtils.lerp(0.025, 0.036, p2);
          targetSwordRotX = Math.PI + 0.05;
          targetSwordRotY = 0.0;
          targetSwordRotZ = 0.0;
        } else if (fu < 0.72) {
          const twistEnv = Math.sin(((fu - 0.44) / 0.28) * Math.PI);
          const tremor = Math.sin(fu * 65.0) * 0.008;
          targetBodyY = standingBodyY - 0.15 * legLenScale;
          targetBodyZ = 0.16 + twistEnv * 0.02;
          targetBodyRotX = 0.21 + tremor;
          targetBodyRotY = 0.08;
          targetChestRotX = 0.13;
          targetChestRotY = 0.34 - twistEnv * 0.05;
          targetHeadRotX = -0.14;
          targetHeadRotY = -0.32;

          targetShoulderRX = -shoulderX * 0.72;
          rightArmTargetX = -1.44 + tremor;
          rightArmTargetY = 0.02 + twistEnv * 0.14;
          rightArmTargetZ = 0.18;
          rightForearmTargetX = -0.06;

          leftArmTargetX = -0.32;
          leftArmTargetY = -0.18;
          leftArmTargetZ = 0.48;
          leftForearmTargetX = -0.92;

          targetLeftThighX = -0.82;
          targetLeftKneeX = 0.88;
          targetLeftFootX = -0.08;
          targetRightThighX = 0.62;
          targetRightKneeX = 0.24;
          targetRightFootX = -0.52;

          targetSwordPosZ = 0.036;
          targetSwordRotX = Math.PI + 0.05;
          targetSwordRotY = twistEnv * 0.18;
          targetSwordRotZ = twistEnv * 0.42;
        } else {
          const p4 = smooth01((fu - 0.72) / 0.28);
          targetBodyY = THREE.MathUtils.lerp(standingBodyY - 0.15 * legLenScale, standingBodyY, p4);
          targetBodyZ = THREE.MathUtils.lerp(0.16, 0.0, p4);
          targetBodyRotX = THREE.MathUtils.lerp(0.21, 0.05, p4);
          targetBodyRotY = THREE.MathUtils.lerp(0.08, -0.22, p4);
          targetChestRotX = THREE.MathUtils.lerp(0.13, 0.03, p4);
          targetChestRotY = THREE.MathUtils.lerp(0.34, -0.10, p4);
          targetHeadRotX = THREE.MathUtils.lerp(-0.14, 0.04, p4);
          targetHeadRotY = THREE.MathUtils.lerp(-0.32, 0.26, p4);

          targetShoulderRX = THREE.MathUtils.lerp(-shoulderX * 0.72, -shoulderX, p4);
          rightArmTargetX = THREE.MathUtils.lerp(-1.44, -0.46, p4);
          rightArmTargetY = THREE.MathUtils.lerp(0.02, 0.24, p4);
          rightArmTargetZ = THREE.MathUtils.lerp(0.18, -0.24, p4);
          rightForearmTargetX = THREE.MathUtils.lerp(-0.06, -0.64, p4);

          leftArmTargetX = THREE.MathUtils.lerp(-0.32, -0.44, p4);
          leftArmTargetY = THREE.MathUtils.lerp(-0.18, -0.22, p4);
          leftArmTargetZ = THREE.MathUtils.lerp(0.48, 0.22, p4);
          leftForearmTargetX = THREE.MathUtils.lerp(-0.92, -0.78, p4);

          targetLeftThighX = THREE.MathUtils.lerp(-0.82, 0, p4);
          targetLeftKneeX = THREE.MathUtils.lerp(0.88, 0, p4);
          targetLeftFootX = THREE.MathUtils.lerp(-0.08, 0, p4);
          targetRightThighX = THREE.MathUtils.lerp(0.62, 0, p4);
          targetRightKneeX = THREE.MathUtils.lerp(0.24, 0, p4);
          targetRightFootX = THREE.MathUtils.lerp(-0.52, 0, p4);

          targetSwordPosZ = THREE.MathUtils.lerp(0.036, 0.015, p4);
          targetSwordRotX = THREE.MathUtils.lerp(Math.PI + 0.05, 1.84, p4);
          targetSwordRotY = THREE.MathUtils.lerp(0, 0.18, p4);
          targetSwordRotZ = THREE.MathUtils.lerp(0, 0.12, p4);
        }
      }
    } else if (activeFinisherRole === 'victim' && !isRagdollActive) {
      const fu = activeFinisherProg;
      const fv = activeFinisherVariant;
      if (fv === 1) {
        // Victim Variant 1: Jaw Pommel Recoil -> Kneel Collarbone Impale -> Back Slump
        if (fu < 0.30) {
          const hit = fu < 0.14 ? 0 : smooth01((fu - 0.14) / 0.16);
          targetBodyY = standingBodyY - 0.05 * hit * legLenScale;
          targetBodyRotX = -0.14 * hit;
          targetBodyRotY = 0.24 * hit;
          targetHeadRotX = -0.18 * hit;
          targetHeadRotY = 0.56 * hit;
          targetHeadRotZ = 0.24 * hit;
          leftArmTargetX = -0.52; leftArmTargetZ = 0.36;
          rightArmTargetX = -0.46; rightArmTargetZ = -0.36;
        } else if (fu < 0.80) {
          const k = Math.min(1, (fu - 0.30) / 0.18);
          const ek = ease5(k);
          const shudder = Math.sin(fu * 56) * 0.022;
          targetBodyY = standingBodyY - 0.22 * ek * legLenScale;
          targetBodyZ = -0.06 * ek;
          targetBodyRotX = -0.24 * ek + shudder * 0.35;
          targetChestRotX = -0.18 * ek;
          targetHeadRotX = -0.44 * ek;
          targetHeadRotZ = 0.14 * ek + shudder;
          leftArmTargetX = -1.04 * ek; leftArmTargetY = -0.42 * ek; leftForearmTargetX = -1.16 * ek;
          rightArmTargetX = -0.96 * ek; rightArmTargetY = 0.42 * ek; rightForearmTargetX = -1.12 * ek;
          targetLeftThighX = -0.62 * ek; targetLeftKneeX = 1.18 * ek;
          targetRightThighX = 0.34 * ek; targetRightKneeX = 0.92 * ek;
        } else {
          const p3 = ease5((fu - 0.80) / 0.20);
          targetBodyY = standingBodyY - (0.22 + 0.12 * p3) * legLenScale;
          targetBodyZ = -0.06 - 0.12 * p3;
          targetBodyRotX = THREE.MathUtils.lerp(-0.24, -0.48, p3);
          targetHeadRotX = THREE.MathUtils.lerp(-0.44, 0.22, p3);
          leftArmTargetX = THREE.MathUtils.lerp(-1.04, -0.34, p3); leftForearmTargetX = -0.46;
          rightArmTargetX = THREE.MathUtils.lerp(-0.96, -0.28, p3); rightForearmTargetX = -0.42;
          targetLeftThighX = -0.62; targetLeftKneeX = 1.18;
          targetRightThighX = 0.34; targetRightKneeX = 0.92;
        }
      } else if (fv === 2) {
        // Victim Variant 2: Doubled-Over Gut Slash -> Back/Spine Pinning Shudder
        if (fu < 0.38) {
          const hit = fu < 0.18 ? 0 : ease5((fu - 0.18) / 0.20);
          targetBodyY = standingBodyY - 0.14 * hit * legLenScale;
          targetBodyRotX = 0.50 * hit;
          targetChestRotX = 0.32 * hit;
          targetHeadRotX = 0.26 * hit;
          leftArmTargetX = -0.84 * hit; leftArmTargetY = -0.58 * hit; leftForearmTargetX = -1.36 * hit;
          rightArmTargetX = -0.80 * hit; rightArmTargetY = 0.58 * hit; rightForearmTargetX = -1.32 * hit;
          targetLeftThighX = -0.36 * hit; targetLeftKneeX = 0.64 * hit;
          targetRightThighX = -0.24 * hit; targetRightKneeX = 0.52 * hit;
        } else if (fu < 0.80) {
          const jolt = Math.min(1, (fu - 0.38) / 0.12);
          const ej = ease5(jolt);
          const shudder = Math.sin(fu * 62) * 0.025;
          targetBodyY = standingBodyY - (0.14 + 0.16 * ej) * legLenScale;
          targetBodyRotX = THREE.MathUtils.lerp(0.50, 0.66, ej) + shudder * 0.3;
          targetChestRotX = 0.28;
          targetHeadRotX = THREE.MathUtils.lerp(0.26, -0.34, ej);
          leftArmTargetX = -0.64; leftArmTargetZ = 0.42; leftForearmTargetX = -0.88;
          rightArmTargetX = -0.60; rightArmTargetZ = -0.42; rightForearmTargetX = -0.84;
          targetLeftThighX = -0.52; targetLeftKneeX = 1.06;
          targetRightThighX = -0.38; targetRightKneeX = 0.96;
        } else {
          const p3 = ease5((fu - 0.80) / 0.20);
          targetBodyY = standingBodyY - (0.30 + 0.14 * p3) * legLenScale;
          targetBodyRotX = THREE.MathUtils.lerp(0.66, 0.88, p3);
          targetHeadRotX = 0.18 * p3;
          targetLeftThighX = -0.52; targetLeftKneeX = 1.06;
          targetRightThighX = -0.38; targetRightKneeX = 0.96;
        }
      } else if (fv === 3) {
        // Victim Variant 3: Thigh Cut Kneeling Drop -> Overhead Chest Plunge
        if (fu < 0.36) {
          const drop = fu < 0.16 ? 0 : ease5((fu - 0.16) / 0.20);
          targetBodyY = standingBodyY - 0.36 * drop * legLenScale;
          targetBodyRotX = 0.16 * drop;
          targetHeadRotX = -0.18 * drop;
          leftArmTargetX = -0.68 * drop; leftArmTargetZ = 0.44 * drop; leftForearmTargetX = -1.12 * drop;
          rightArmTargetX = -0.62 * drop; rightArmTargetZ = -0.44 * drop; rightForearmTargetX = -1.06 * drop;
          targetLeftThighX = -0.16 * drop; targetLeftKneeX = 1.56 * drop; targetLeftFootX = 0.42 * drop;
          targetRightThighX = -0.12 * drop; targetRightKneeX = 1.54 * drop; targetRightFootX = 0.42 * drop;
        } else if (fu < 0.82) {
          const ej = ease5(Math.min(1, (fu - 0.36) / 0.14));
          const shudder = Math.sin(fu * 60) * 0.025;
          targetBodyY = standingBodyY - (0.36 + 0.04 * ej) * legLenScale;
          targetBodyZ = -0.06 * ej;
          targetBodyRotX = THREE.MathUtils.lerp(0.16, -0.32, ej) + shudder * 0.3;
          targetChestRotX = -0.18 * ej;
          targetHeadRotX = -0.44 * ej;
          targetHeadRotZ = shudder;
          leftArmTargetX = -0.98 * ej; leftArmTargetY = -0.46 * ej; leftArmTargetZ = 0.26; leftForearmTargetX = -1.24 * ej;
          rightArmTargetX = -0.92 * ej; rightArmTargetY = 0.46 * ej; rightArmTargetZ = -0.26; rightForearmTargetX = -1.18 * ej;
          targetLeftThighX = -0.16; targetLeftKneeX = 1.56; targetLeftFootX = 0.42;
          targetRightThighX = -0.12; targetRightKneeX = 1.54; targetRightFootX = 0.42;
        } else {
          const p3 = ease5((fu - 0.82) / 0.18);
          targetBodyY = standingBodyY - (0.40 + 0.08 * p3) * legLenScale;
          targetBodyZ = -0.06 - 0.10 * p3;
          targetBodyRotX = THREE.MathUtils.lerp(-0.32, -0.58, p3);
          targetLeftThighX = -0.16; targetLeftKneeX = 1.56;
          targetRightThighX = -0.12; targetRightKneeX = 1.54;
        }
      } else if (fv === 4) {
        // Victim Variant 4: Lateral Recoil -> Half-Sword Heart Thrust & Side Slump
        if (fu < 0.36) {
          const p1 = ease5(fu / 0.36);
          targetBodyRotZ = 0.10 * p1;
          targetBodyRotY = -0.18 * p1;
          targetHeadRotY = 0.22 * p1;
          leftArmTargetX = -0.78 * p1; leftArmTargetZ = 0.40; leftForearmTargetX = -1.04 * p1;
          rightArmTargetX = -0.58 * p1; rightArmTargetZ = -0.34;
        } else if (fu < 0.78) {
          const ej = 1 - Math.pow(1 - Math.min(1, (fu - 0.36) / 0.10), 2.5);
          const shudder = Math.sin(fu * 62) * 0.025;
          targetBodyY = standingBodyY - 0.05 * ej * legLenScale;
          targetBodyZ = -0.10 * ej;
          targetBodyRotX = -0.24 * ej;
          targetBodyRotZ = -0.14 * ej + shudder * 0.4;
          targetChestRotY = -0.18 * ej;
          targetHeadRotX = -0.38 * ej;
          targetHeadRotZ = 0.22 * ej + shudder;
          leftArmTargetX = -0.92 * ej; leftArmTargetY = -0.44 * ej; leftForearmTargetX = -1.24 * ej;
          rightArmTargetX = -0.76 * ej; rightArmTargetY = 0.42 * ej; rightForearmTargetX = -1.14 * ej;
          targetLeftThighX = 0.18 * ej; targetLeftKneeX = 0.30 * ej;
          targetRightThighX = 0.28 * ej; targetRightKneeX = 0.36 * ej;
        } else {
          const p3 = ease5((fu - 0.78) / 0.22);
          targetBodyY = standingBodyY - (0.05 + 0.18 * p3) * legLenScale;
          targetBodyZ = -0.10 - 0.10 * p3;
          targetBodyRotX = THREE.MathUtils.lerp(-0.24, -0.42, p3);
          targetBodyRotZ = THREE.MathUtils.lerp(-0.14, -0.34, p3);
          targetHeadRotX = THREE.MathUtils.lerp(-0.38, 0.22, p3);
          leftArmTargetX = THREE.MathUtils.lerp(-0.92, -0.28, p3); leftForearmTargetX = -0.42;
          rightArmTargetX = THREE.MathUtils.lerp(-0.76, -0.24, p3); rightForearmTargetX = -0.38;
          targetLeftThighX = -0.24 * p3; targetLeftKneeX = 0.54 * p3;
          targetRightThighX = -0.12 * p3; targetRightKneeX = 0.46 * p3;
        }
      } else {
        // Victim Variant 0 (Default): Shock Arch -> Knee Buckle
        if (fu < 0.26) {
          const p1 = smooth01(fu / 0.26);
          targetBodyRotX = THREE.MathUtils.lerp(targetBodyRotX, -0.05, p1);
          targetChestRotX = THREE.MathUtils.lerp(targetChestRotX, -0.04, p1);
          targetHeadRotX = THREE.MathUtils.lerp(targetHeadRotX, -0.10, p1);
          leftArmTargetX = THREE.MathUtils.lerp(leftArmTargetX, -0.58, p1);
          leftArmTargetZ = THREE.MathUtils.lerp(leftArmTargetZ, 0.34, p1);
          rightArmTargetX = THREE.MathUtils.lerp(rightArmTargetX, -0.48, p1);
          rightArmTargetZ = THREE.MathUtils.lerp(rightArmTargetZ, -0.36, p1);
        } else if (fu < 0.72) {
          const jolt = Math.min(1, (fu - 0.26) / 0.12);
          const eJolt = 1 - Math.pow(1 - jolt, 2.4);
          const shudder = Math.sin(fu * 58.0) * 0.025;
          targetBodyY = standingBodyY - 0.03 * eJolt * legLenScale;
          targetBodyZ = -0.08 * eJolt;
          targetBodyRotX = -0.22 * eJolt + shudder * 0.35;
          targetChestRotX = -0.16 * eJolt;
          targetChestRotY = 0.05 * Math.sin(fu * 14.0);
          targetHeadRotX = -0.34 * eJolt;
          targetHeadRotZ = 0.08 * eJolt + shudder;

          leftArmTargetX = -0.92 * eJolt;
          leftArmTargetY = -0.52 * eJolt;
          leftArmTargetZ = 0.22;
          leftForearmTargetX = -1.28 * eJolt;

          rightArmTargetX = -0.82 * eJolt;
          rightArmTargetY = 0.48 * eJolt;
          rightArmTargetZ = -0.22;
          rightForearmTargetX = -1.22 * eJolt;

          targetLeftThighX = 0.16 * eJolt;
          targetLeftKneeX = 0.26 * eJolt;
          targetRightThighX = 0.24 * eJolt;
          targetRightKneeX = 0.32 * eJolt;
        } else {
          const p3 = smooth01((fu - 0.72) / 0.28);
          targetBodyY = standingBodyY - (0.03 + 0.16 * p3) * legLenScale;
          targetBodyZ = -0.08 - 0.10 * p3;
          targetBodyRotX = THREE.MathUtils.lerp(-0.22, -0.44, p3);
          targetChestRotX = THREE.MathUtils.lerp(-0.16, 0.12, p3);
          targetHeadRotX = THREE.MathUtils.lerp(-0.34, 0.24, p3);

          leftArmTargetX = THREE.MathUtils.lerp(-0.92, -0.32, p3);
          leftArmTargetY = THREE.MathUtils.lerp(-0.52, -0.14, p3);
          leftForearmTargetX = THREE.MathUtils.lerp(-1.28, -0.45, p3);
          rightArmTargetX = THREE.MathUtils.lerp(-0.82, -0.26, p3);
          rightArmTargetY = THREE.MathUtils.lerp(0.48, 0.14, p3);
          rightForearmTargetX = THREE.MathUtils.lerp(-1.22, -0.42, p3);

          targetLeftThighX = THREE.MathUtils.lerp(0.16, -0.22, p3);
          targetLeftKneeX = THREE.MathUtils.lerp(0.26, 0.56, p3);
          targetRightThighX = THREE.MathUtils.lerp(0.24, -0.14, p3);
          targetRightKneeX = THREE.MathUtils.lerp(0.32, 0.48, p3);
        }
      }
    }

    // Smoothly stabilize upright head horizon without diagonal tilt snaps
    const headHorizonW = computeContinuousHeadHorizonWeight({
      isRagdollActive,
      finisherActive: activeFinisherRole !== 'none',
      waterPoseW,
      dodgeBlend: anim.dodgeBlend,
      desperateFallLerp: anim.desperateFallLerp,
      proneLerp: anim.proneLerp,
      dolphinDiveLerp: anim.dolphinDiveLerp,
      proneGetupLerp: anim.proneGetupLerp,
      unconsciousLerp: anim.unconsciousLerp,
      targetBodyRotX,
      targetBodyRotZ,
    });
    if (headHorizonW > 0.005) {
      _headBodyEuler.set(targetBodyRotX, targetBodyRotY, targetBodyRotZ, 'XYZ');
      _headBodyQuat.setFromEuler(_headBodyEuler);
      _headBodyInvQuat.copy(_headBodyQuat).invert();
      _headLocalEuler.set(targetHeadRotX, targetHeadRotY, 0, 'YXZ');
      _headLocalQuat.setFromEuler(_headLocalEuler);
      _headWorldQuat.copy(_headBodyQuat).multiply(_headLocalQuat);
      _headWorldEuler.setFromQuaternion(_headWorldQuat, 'YXZ');
      _headWorldEuler.z = 0;
      _headWorldQuat.setFromEuler(_headWorldEuler);
      _headLocalQuat.copy(_headBodyInvQuat).multiply(_headWorldQuat);
      _headLocalEuler.setFromQuaternion(_headLocalQuat, 'YXZ');
      targetHeadRotX = THREE.MathUtils.lerp(targetHeadRotX, _headLocalEuler.x, headHorizonW);
      targetHeadRotY = THREE.MathUtils.lerp(targetHeadRotY, _headLocalEuler.y, headHorizonW);
      targetHeadRotZ = THREE.MathUtils.lerp(targetHeadRotZ, _headLocalEuler.z, headHorizonW);
    }

    // -------------------------------------------------------------
    // 5. CONTINUOUS SKELETAL DAMPING & APPLICATION (Zero-Snap Transitions)
    // -------------------------------------------------------------
    if (!anim.smInitialized) {
      anim.smInitialized = true;
      anim.smBodyX = targetBodyX;
      anim.smBodyY = targetBodyY;
      anim.smBodyZ = targetBodyZ;
      anim.smBodyRotX = targetBodyRotX;
      anim.smBodyRotY = targetBodyRotY;
      anim.smBodyRotZ = targetBodyRotZ;
      anim.smChestRotX = targetChestRotX;
      anim.smChestRotY = targetChestRotY;
      anim.smChestRotZ = targetChestRotZ;
      anim.smHeadRotX = targetHeadRotX;
      anim.smHeadRotY = targetHeadRotY;
      anim.smHeadRotZ = targetHeadRotZ;
      anim.smArmLX = leftArmTargetX;
      anim.smArmLY = leftArmTargetY;
      anim.smArmLZ = leftArmTargetZ;
      anim.smForearmLX = leftForearmTargetX;
      anim.smArmRX = rightArmTargetX;
      anim.smArmRY = rightArmTargetY;
      anim.smArmRZ = rightArmTargetZ;
      anim.smForearmRX = rightForearmTargetX;
      anim.smShoulderLX = targetShoulderLX;
      anim.smShoulderLY = targetShoulderLY;
      anim.smShoulderLZ = targetShoulderLZ;
      anim.smShoulderRX = targetShoulderRX;
      anim.smShoulderRY = targetShoulderRY;
      anim.smShoulderRZ = targetShoulderRZ;
      anim.smThighLX = targetLeftThighX;
      anim.smKneeLX = targetLeftKneeX;
      anim.smFootLX = targetLeftFootX;
      anim.smLegLY = targetLeftLegY;
      anim.smLegLZ = targetLeftLegZ;
      anim.smThighRX = targetRightThighX;
      anim.smKneeRX = targetRightKneeX;
      anim.smFootRX = targetRightFootX;
      anim.smLegRY = targetRightLegY;
      anim.smLegRZ = targetRightLegZ;
      anim.smLegPosZ = targetLegPosZ;
      anim.smScabbardPosX = targetScabbardPosX;
      anim.smScabbardPosY = targetScabbardPosY;
      anim.smScabbardPosZ = targetScabbardPosZ;
      anim.smScabbardRotX = targetScabbardRotX;
      anim.smScabbardRotY = targetScabbardRotY;
      anim.smScabbardRotZ = targetScabbardRotZ;
      anim.smSwordHandPosX = targetSwordPosX;
      anim.smSwordHandPosY = targetSwordPosY;
      anim.smSwordHandPosZ = targetSwordPosZ;
      anim.smSwordHandRotX = targetSwordRotX;
      anim.smSwordHandRotY = targetSwordRotY;
      anim.smSwordHandRotZ = targetSwordRotZ;
      anim.smPickHandPosX = targetPickHandPosX;
      anim.smPickHandPosY = targetPickHandPosY;
      anim.smPickHandPosZ = targetPickHandPosZ;
      anim.smPickHandRotX = targetPickHandRotX;
      anim.smPickHandRotY = targetPickHandRotY;
      anim.smPickHandRotZ = targetPickHandRotZ;
      anim.smPickHandScale = targetPickHandScale;
      anim.smPickHolsterPosX = targetPickHolsterPosX;
      anim.smPickHolsterPosY = targetPickHolsterPosY;
      anim.smPickHolsterRotZ = targetPickHolsterRotZ;
      anim.smAxeHandPosX = targetAxeHandPosX;
      anim.smAxeHandPosY = targetAxeHandPosY;
      anim.smAxeHandPosZ = targetAxeHandPosZ;
      anim.smAxeHandRotX = targetAxeHandRotX;
      anim.smAxeHandRotY = targetAxeHandRotY;
      anim.smAxeHandRotZ = targetAxeHandRotZ;
      anim.smAxeHandScale = targetAxeHandScale;
      anim.smAxeHolsterPosY = targetAxeHolsterPosY;
      anim.smAxeHolsterPosZ = targetAxeHolsterPosZ;
      anim.smShovelRightPosX = targetShovelRightPosX;
      anim.smShovelRightPosY = targetShovelRightPosY;
      anim.smShovelRightPosZ = targetShovelRightPosZ;
      anim.smShovelRightRotX = targetShovelRightRotX;
      anim.smShovelRightRotY = targetShovelRightRotY;
      anim.smShovelRightRotZ = targetShovelRightRotZ;
      anim.smShovelRightScale = targetShovelRightScale;
      anim.smShovelLeftPosX = targetShovelLeftPosX;
      anim.smShovelLeftPosY = targetShovelLeftPosY;
      anim.smShovelLeftPosZ = targetShovelLeftPosZ;
      anim.smShovelLeftRotX = targetShovelLeftRotX;
      anim.smShovelLeftRotY = targetShovelLeftRotY;
      anim.smShovelLeftRotZ = targetShovelLeftRotZ;
      anim.smShovelLeftScale = targetShovelLeftScale;
      anim.smShovelHolsterPosY = targetShovelHolsterPosY;
      anim.smShovelHolsterPosZ = targetShovelHolsterPosZ;
    } else {
      const isFinisherFast = activeFinisherRole !== 'none';
      const isCounterFast = anim.counterAttackDir !== 'none' || anim.counterAttackBlend > 0.04;
      const dodgeFastW = Math.max(
        isFinisherFast ? 1 : 0,
        anim.dodgeType !== 'none' ? 1 : anim.dodgeBlend,
        isCounterFast ? Math.max(anim.counterAttackBlend, anim.counterAttackDir !== 'none' ? 1 : 0) : 0,
        anim.kickBlend
      );
      const stealthTransW = Math.max(
        anim.dolphinDiveLerp,
        anim.proneGetupLerp,
        anim.proneEntrySmooth,
        THREE.MathUtils.clamp(Math.abs(anim.proneLerp - anim.proneEase) * 4.5, 0, 1),
        THREE.MathUtils.clamp(Math.abs(anim.crouchLerp - anim.crouchEase) * 4.5, 0, 1),
        THREE.MathUtils.clamp(Math.abs(anim.coverLerp - anim.coverEase) * 4.5, 0, 1)
      );
      const swordLegLockW =
        isSwordReady || anim.isUnsheathingSword || anim.isSheathingSword
          ? anim.combatStanceLegBlend * rampDown01(0.18, 0.45, waterPoseW) * smoothRange01(0.25, 0.55, locomotionW)
          : 0;
      const brawlerFastW =
        activeToolId <= 0
          ? Math.max(
              anim.isSwinging && anim.currentSwingToolType === 'none' && anim.punchSwingIsCombat ? 1 : 0,
              anim.brawlerStanceLegBlend
            ) *
            rampDown01(0.18, 0.45, waterPoseW) *
            smoothRange01(0.25, 0.55, locomotionW)
          : 0;
      const isBowCombatIK =
        isBowSelectedEffective &&
        (anim.bowStage === 'draw' ||
          anim.bowStage === 'hold' ||
          anim.bowStage === 'release');
      const isBowTransitionIK =
        anim.isHolsteringBow ||
        (isBowSelectedEffective &&
          (anim.bowStage === 'equipping' ||
            anim.bowStage === 'nock' ||
            anim.bowStage === 'return_arrow'));
      const isIKLockedPhase =
        isFinisherFast ||
        isBowCombatIK ||
        (anim.isUnsheathingSword && anim.swordDrawMode === 'scabbard' && unsheatheProgress < 0.64) ||
        (anim.isSheathingSword && anim.sheatheMode === 'scabbard' && sheatheProgress >= 0.28 && sheatheProgress < 0.80) ||
        (anim.isDrawingPickaxe && anim.pickaxeDrawMode === 'holster' && pickaxeDrawProgress < 0.56) ||
        (anim.isHolsteringPickaxe && anim.pickaxeHolsterMode === 'holster' && pickaxeHolsterProgress >= 0.28 && pickaxeHolsterProgress < 0.78) ||
        (anim.isDrawingAxe && anim.axeDrawMode === 'holster' && axeDrawProgress < 0.70) ||
        (anim.isHolsteringAxe && anim.axeHolsterMode === 'holster' && axeHolsterProgress >= 0.38 && axeHolsterProgress < 0.78) ||
        (anim.isDrawingShovel && anim.shovelDrawMode === 'holster' && shovelDrawProgress < 0.78) ||
        (anim.isHolsteringShovel && anim.shovelHolsterMode === 'holster' && shovelHolsterProgress >= 0.54 && shovelHolsterProgress < 0.84) ||
        (isPickaxeReady && (anim.pickaxeTwoHandBlend > 0.05 || (anim.isSwinging && anim.currentSwingToolType === 'pickaxe'))) ||
        (isAxeReady && anim.isSwinging && anim.currentSwingToolType === 'axe') ||
        (isShovelReady && (anim.shovelTwoHandBlend > 0.05 || (anim.isSwinging && anim.currentSwingToolType === 'shovel'))) ||
        (isCounterFast && (anim.counterHandMode === 'pickaxe' || anim.counterHandMode === 'axe' || anim.counterHandMode === 'shovel'));
      const toolActiveW =
        anim.isParryingSword ||
        anim.isSwinging ||
        anim.isUnsheathingSword ||
        anim.isSheathingSword ||
        anim.isDrawingPickaxe ||
        anim.isHolsteringPickaxe ||
        anim.isDrawingAxe ||
        anim.isHolsteringAxe ||
        anim.isDrawingShovel ||
        anim.isHolsteringShovel
          ? 1
          : 0;
      const footLockW =
        anim.footLockL.active || anim.footLockR.active ? anim.footLockGateSmooth : 0;
      const rates = computeBlendedDampingRates({
        dodgeFastW,
        stealthTransW,
        combatSwingW: anim.isSwinging && anim.currentSwingToolType === 'sword' ? 1 : 0,
        brawlerFastW,
        swordLegLockW,
        footLockW,
        sprintSurgeW: anim.sprintSurgeLerp,
        sprintSurgeIsFast: anim.sprintSurgeIsFast,
        waterPoseW,
        ikLockedW: isIKLockedPhase ? 1 : 0,
        bowTransitionW: isBowTransitionIK ? 1 : 0,
        bowAimW: anim.bowAimBlend,
        shieldBlockW: anim.shieldBlockBlend,
        turnW: anim.turnBlend,
        toolActiveW,
      });
      const { bodyRate, limbRate, legRate, headRate, toolRate, scabbardRate } = rates;

      anim.smBodyX = THREE.MathUtils.damp(anim.smBodyX, targetBodyX, bodyRate, delta);
      anim.smBodyY = THREE.MathUtils.damp(anim.smBodyY, targetBodyY, bodyRate, delta);
      anim.smBodyZ = THREE.MathUtils.damp(anim.smBodyZ, targetBodyZ, bodyRate, delta);
      anim.smBodyRotX = THREE.MathUtils.damp(anim.smBodyRotX, targetBodyRotX, bodyRate, delta);
      anim.smBodyRotY = THREE.MathUtils.damp(anim.smBodyRotY, targetBodyRotY, bodyRate, delta);
      anim.smBodyRotZ = THREE.MathUtils.damp(anim.smBodyRotZ, targetBodyRotZ, bodyRate, delta);
      anim.smChestRotX = THREE.MathUtils.damp(anim.smChestRotX, targetChestRotX, bodyRate, delta);
      anim.smChestRotY = THREE.MathUtils.damp(anim.smChestRotY, targetChestRotY, bodyRate, delta);
      anim.smChestRotZ = THREE.MathUtils.damp(anim.smChestRotZ, targetChestRotZ, bodyRate, delta);
      anim.smHeadRotX = THREE.MathUtils.damp(anim.smHeadRotX, targetHeadRotX, headRate, delta);
      anim.smHeadRotY = THREE.MathUtils.damp(anim.smHeadRotY, targetHeadRotY, headRate, delta);
      anim.smHeadRotZ = THREE.MathUtils.damp(anim.smHeadRotZ, targetHeadRotZ, headRate, delta);

      const limbSlerpAlpha = 1 - Math.exp(-limbRate * delta);
      const prevUseBowQuatL = anim.useBowQuatL;
      const prevUseBowQuatR = anim.useBowQuatR;
      anim.useBowQuatL = bowUseQuatL;
      anim.useBowQuatR = bowUseQuatR;

      if (bowUseQuatL) {
        if (!prevUseBowQuatL) {
          anim.smArmLQuat.setFromEuler(_bowArmSyncEuler.set(anim.smArmLX, anim.smArmLY, anim.smArmLZ, 'XYZ'));
        }
        anim.smArmLQuat.slerp(_bowArmTargetQuatL, limbSlerpAlpha);
        _bowArmSyncEuler.setFromQuaternion(anim.smArmLQuat, 'XYZ');
        anim.smArmLX = _bowArmSyncEuler.x;
        anim.smArmLY = _bowArmSyncEuler.y;
        anim.smArmLZ = _bowArmSyncEuler.z;
      } else {
        anim.smArmLX = THREE.MathUtils.damp(anim.smArmLX, leftArmTargetX, limbRate, delta);
        anim.smArmLY = THREE.MathUtils.damp(anim.smArmLY, leftArmTargetY, limbRate, delta);
        anim.smArmLZ = THREE.MathUtils.damp(anim.smArmLZ, leftArmTargetZ, limbRate, delta);
        anim.smArmLQuat.setFromEuler(_bowArmSyncEuler.set(anim.smArmLX, anim.smArmLY, anim.smArmLZ, 'XYZ'));
      }
      anim.smForearmLX = THREE.MathUtils.damp(anim.smForearmLX, leftForearmTargetX, limbRate, delta);

      if (bowUseQuatR) {
        if (!prevUseBowQuatR) {
          anim.smArmRQuat.setFromEuler(_bowArmSyncEuler.set(anim.smArmRX, anim.smArmRY, anim.smArmRZ, 'XYZ'));
        }
        anim.smArmRQuat.slerp(_bowArmTargetQuatR, limbSlerpAlpha);
        _bowArmSyncEuler.setFromQuaternion(anim.smArmRQuat, 'XYZ');
        anim.smArmRX = _bowArmSyncEuler.x;
        anim.smArmRY = _bowArmSyncEuler.y;
        anim.smArmRZ = _bowArmSyncEuler.z;
      } else {
        anim.smArmRX = THREE.MathUtils.damp(anim.smArmRX, rightArmTargetX, limbRate, delta);
        anim.smArmRY = THREE.MathUtils.damp(anim.smArmRY, rightArmTargetY, limbRate, delta);
        anim.smArmRZ = THREE.MathUtils.damp(anim.smArmRZ, rightArmTargetZ, limbRate, delta);
        anim.smArmRQuat.setFromEuler(_bowArmSyncEuler.set(anim.smArmRX, anim.smArmRY, anim.smArmRZ, 'XYZ'));
      }
      anim.smForearmRX = THREE.MathUtils.damp(anim.smForearmRX, rightForearmTargetX, limbRate, delta);

      anim.smShoulderLX = THREE.MathUtils.damp(anim.smShoulderLX, targetShoulderLX, isIKLockedPhase ? 48.0 : 28.0, delta);
      anim.smShoulderLY = THREE.MathUtils.damp(anim.smShoulderLY, targetShoulderLY, isIKLockedPhase ? 48.0 : 28.0, delta);
      anim.smShoulderLZ = THREE.MathUtils.damp(anim.smShoulderLZ, targetShoulderLZ, isIKLockedPhase ? 48.0 : 28.0, delta);
      anim.smShoulderRX = THREE.MathUtils.damp(anim.smShoulderRX, targetShoulderRX, isIKLockedPhase ? 48.0 : 28.0, delta);
      anim.smShoulderRY = THREE.MathUtils.damp(anim.smShoulderRY, targetShoulderRY, isIKLockedPhase ? 48.0 : 28.0, delta);
      anim.smShoulderRZ = THREE.MathUtils.damp(anim.smShoulderRZ, targetShoulderRZ, isIKLockedPhase ? 48.0 : 28.0, delta);

      anim.smThighLX = THREE.MathUtils.damp(anim.smThighLX, targetLeftThighX, legRate, delta);
      anim.smKneeLX = THREE.MathUtils.damp(anim.smKneeLX, targetLeftKneeX, legRate, delta);
      anim.smFootLX = THREE.MathUtils.damp(anim.smFootLX, targetLeftFootX, legRate, delta);
      anim.smLegLY = THREE.MathUtils.damp(anim.smLegLY, targetLeftLegY, legRate, delta);
      anim.smLegLZ = THREE.MathUtils.damp(anim.smLegLZ, targetLeftLegZ, legRate, delta);

      anim.smThighRX = THREE.MathUtils.damp(anim.smThighRX, targetRightThighX, legRate, delta);
      anim.smKneeRX = THREE.MathUtils.damp(anim.smKneeRX, targetRightKneeX, legRate, delta);
      anim.smFootRX = THREE.MathUtils.damp(anim.smFootRX, targetRightFootX, legRate, delta);
      anim.smLegRY = THREE.MathUtils.damp(anim.smLegRY, targetRightLegY, legRate, delta);
      anim.smLegRZ = THREE.MathUtils.damp(anim.smLegRZ, targetRightLegZ, legRate, delta);
      anim.smLegPosZ = THREE.MathUtils.damp(anim.smLegPosZ, targetLegPosZ, 24.0, delta);

      anim.smScabbardPosX = THREE.MathUtils.damp(anim.smScabbardPosX, targetScabbardPosX, scabbardRate, delta);
      anim.smScabbardPosY = THREE.MathUtils.damp(anim.smScabbardPosY, targetScabbardPosY, scabbardRate, delta);
      anim.smScabbardPosZ = THREE.MathUtils.damp(anim.smScabbardPosZ, targetScabbardPosZ, scabbardRate, delta);
      anim.smScabbardRotX = THREE.MathUtils.damp(anim.smScabbardRotX, targetScabbardRotX, scabbardRate, delta);
      anim.smScabbardRotY = THREE.MathUtils.damp(anim.smScabbardRotY, targetScabbardRotY, scabbardRate, delta);
      anim.smScabbardRotZ = THREE.MathUtils.damp(anim.smScabbardRotZ, targetScabbardRotZ, scabbardRate, delta);

      anim.smSwordHandPosX = THREE.MathUtils.damp(anim.smSwordHandPosX, targetSwordPosX, toolRate, delta);
      anim.smSwordHandPosY = THREE.MathUtils.damp(anim.smSwordHandPosY, targetSwordPosY, toolRate, delta);
      anim.smSwordHandPosZ = THREE.MathUtils.damp(anim.smSwordHandPosZ, targetSwordPosZ, toolRate, delta);
      anim.smSwordHandRotX = THREE.MathUtils.damp(anim.smSwordHandRotX, targetSwordRotX, toolRate, delta);
      anim.smSwordHandRotY = THREE.MathUtils.damp(anim.smSwordHandRotY, targetSwordRotY, toolRate, delta);
      anim.smSwordHandRotZ = THREE.MathUtils.damp(anim.smSwordHandRotZ, targetSwordRotZ, toolRate, delta);

      anim.smPickHandPosX = THREE.MathUtils.damp(anim.smPickHandPosX, targetPickHandPosX, toolRate, delta);
      anim.smPickHandPosY = THREE.MathUtils.damp(anim.smPickHandPosY, targetPickHandPosY, toolRate, delta);
      anim.smPickHandPosZ = THREE.MathUtils.damp(anim.smPickHandPosZ, targetPickHandPosZ, toolRate, delta);
      anim.smPickHandRotX = THREE.MathUtils.damp(anim.smPickHandRotX, targetPickHandRotX, toolRate, delta);
      anim.smPickHandRotY = THREE.MathUtils.damp(anim.smPickHandRotY, targetPickHandRotY, toolRate, delta);
      anim.smPickHandRotZ = THREE.MathUtils.damp(anim.smPickHandRotZ, targetPickHandRotZ, toolRate, delta);
      anim.smPickHandScale = THREE.MathUtils.damp(anim.smPickHandScale, targetPickHandScale, toolRate, delta);
      anim.smPickHolsterPosX = THREE.MathUtils.damp(anim.smPickHolsterPosX, targetPickHolsterPosX, scabbardRate, delta);
      anim.smPickHolsterPosY = THREE.MathUtils.damp(anim.smPickHolsterPosY, targetPickHolsterPosY, scabbardRate, delta);
      anim.smPickHolsterRotZ = THREE.MathUtils.damp(anim.smPickHolsterRotZ, targetPickHolsterRotZ, scabbardRate, delta);

      anim.smAxeHandPosX = THREE.MathUtils.damp(anim.smAxeHandPosX, targetAxeHandPosX, toolRate, delta);
      anim.smAxeHandPosY = THREE.MathUtils.damp(anim.smAxeHandPosY, targetAxeHandPosY, toolRate, delta);
      anim.smAxeHandPosZ = THREE.MathUtils.damp(anim.smAxeHandPosZ, targetAxeHandPosZ, toolRate, delta);
      anim.smAxeHandRotX = THREE.MathUtils.damp(anim.smAxeHandRotX, targetAxeHandRotX, toolRate, delta);
      anim.smAxeHandRotY = THREE.MathUtils.damp(anim.smAxeHandRotY, targetAxeHandRotY, toolRate, delta);
      anim.smAxeHandRotZ = THREE.MathUtils.damp(anim.smAxeHandRotZ, targetAxeHandRotZ, toolRate, delta);
      anim.smAxeHandScale = THREE.MathUtils.damp(anim.smAxeHandScale, targetAxeHandScale, toolRate, delta);
      anim.smAxeHolsterPosY = THREE.MathUtils.damp(anim.smAxeHolsterPosY, targetAxeHolsterPosY, scabbardRate, delta);
      anim.smAxeHolsterPosZ = THREE.MathUtils.damp(anim.smAxeHolsterPosZ, targetAxeHolsterPosZ, scabbardRate, delta);

      anim.smShovelRightPosX = THREE.MathUtils.damp(anim.smShovelRightPosX, targetShovelRightPosX, toolRate, delta);
      anim.smShovelRightPosY = THREE.MathUtils.damp(anim.smShovelRightPosY, targetShovelRightPosY, toolRate, delta);
      anim.smShovelRightPosZ = THREE.MathUtils.damp(anim.smShovelRightPosZ, targetShovelRightPosZ, toolRate, delta);
      anim.smShovelRightRotX = THREE.MathUtils.damp(anim.smShovelRightRotX, targetShovelRightRotX, toolRate, delta);
      anim.smShovelRightRotY = THREE.MathUtils.damp(anim.smShovelRightRotY, targetShovelRightRotY, toolRate, delta);
      anim.smShovelRightRotZ = THREE.MathUtils.damp(anim.smShovelRightRotZ, targetShovelRightRotZ, toolRate, delta);
      anim.smShovelRightScale = THREE.MathUtils.damp(anim.smShovelRightScale, targetShovelRightScale, toolRate, delta);

      anim.smShovelLeftPosX = THREE.MathUtils.damp(anim.smShovelLeftPosX, targetShovelLeftPosX, toolRate, delta);
      anim.smShovelLeftPosY = THREE.MathUtils.damp(anim.smShovelLeftPosY, targetShovelLeftPosY, toolRate, delta);
      anim.smShovelLeftPosZ = THREE.MathUtils.damp(anim.smShovelLeftPosZ, targetShovelLeftPosZ, toolRate, delta);
      anim.smShovelLeftRotX = THREE.MathUtils.damp(anim.smShovelLeftRotX, targetShovelLeftRotX, toolRate, delta);
      anim.smShovelLeftRotY = THREE.MathUtils.damp(anim.smShovelLeftRotY, targetShovelLeftRotY, toolRate, delta);
      anim.smShovelLeftRotZ = THREE.MathUtils.damp(anim.smShovelLeftRotZ, targetShovelLeftRotZ, toolRate, delta);
      anim.smShovelLeftScale = THREE.MathUtils.damp(anim.smShovelLeftScale, targetShovelLeftScale, toolRate, delta);
      anim.smShovelHolsterPosY = THREE.MathUtils.damp(anim.smShovelHolsterPosY, targetShovelHolsterPosY, scabbardRate, delta);
      anim.smShovelHolsterPosZ = THREE.MathUtils.damp(anim.smShovelHolsterPosZ, targetShovelHolsterPosZ, scabbardRate, delta);
    }

    // -------------------------------------------------------------
    // 5.5. ARTICULATED POST-FINISHER RAGDOLL SIMULATION
    // -------------------------------------------------------------
    const rag = ragdollStateRef.current;
    if (isRagdollActive) {
      if (!rag.active) {
        const snap = ragPoseScratchRef.current;
        snap.bodyY = anim.smBodyY;
        snap.bodyZ = anim.smBodyZ;
        snap.bodyRotX = anim.smBodyRotX;
        snap.bodyRotY = anim.smBodyRotY;
        snap.bodyRotZ = anim.smBodyRotZ;
        snap.chestRotX = anim.smChestRotX;
        snap.chestRotY = anim.smChestRotY;
        snap.headRotX = anim.smHeadRotX;
        snap.headRotY = anim.smHeadRotY;
        snap.headRotZ = anim.smHeadRotZ;
        snap.armLX = anim.smArmLX;
        snap.armLY = anim.smArmLY;
        snap.armLZ = anim.smArmLZ;
        snap.forearmLX = anim.smForearmLX;
        snap.armRX = anim.smArmRX;
        snap.armRY = anim.smArmRY;
        snap.armRZ = anim.smArmRZ;
        snap.forearmRX = anim.smForearmRX;
        snap.thighLX = anim.smThighLX;
        snap.kneeLX = anim.smKneeLX;
        snap.footLX = anim.smFootLX;
        snap.legLY = anim.smLegLY;
        snap.legLZ = anim.smLegLZ;
        snap.thighRX = anim.smThighRX;
        snap.kneeRX = anim.smKneeRX;
        snap.footRX = anim.smFootRX;
        snap.legRY = anim.smLegRY;
        snap.legRZ = anim.smLegRZ;
        const ragRootYaw = t?.charYaw ?? t?.yaw ?? 0;
        initRagdollFromPose(
          rag,
          snap,
          ragRootYaw,
          t?.ragdollImpulseX ?? 0,
          t?.ragdollImpulseZ ?? 0,
          overallScale,
          {
            hipX,
            shoulderX,
            legLenScale,
            armLenScale: armLenY,
            velWorldY: t?.vel?.y ?? 0.55,
          }
        );
      }
      stepRagdollPhysics(
        rag,
        delta,
        t?.pos.x ?? 0,
        t?.pos.y ?? 0,
        t?.pos.z ?? 0,
        t?.charYaw ?? t?.yaw ?? 0,
        overallScale,
        t?.sampleGroundY
      );
      if (bodyGroupRef.current) {
        bodyGroupRef.current.position.set(rag.pelvisX, rag.pelvisY, rag.pelvisZ);
        bodyGroupRef.current.rotation.set(rag.bodyRotX, rag.bodyRotY, rag.bodyRotZ);
      }
      if (chestRef.current) {
        chestRef.current.rotation.x = rag.chestRotX;
        chestRef.current.rotation.y = rag.chestRotY;
      }
      if (headRef.current) {
        headRef.current.rotation.set(rag.headRotX, rag.headRotY, rag.headRotZ);
      }
      if (leftLegRef.current) {
        leftLegRef.current.rotation.set(rag.thighLX, rag.legLY, rag.legLZ);
        leftLegRef.current.position.z = 0;
      }
      if (leftCalfRef.current) {
        leftCalfRef.current.rotation.set(rag.kneeLX, 0, 0);
      }
      if (leftFootRef.current) {
        leftFootRef.current.rotation.set(rag.footLX, 0, 0);
      }
      if (rightLegRef.current) {
        rightLegRef.current.rotation.set(rag.thighRX, rag.legRY, rag.legRZ);
        rightLegRef.current.position.z = 0;
      }
      if (rightCalfRef.current) {
        rightCalfRef.current.rotation.set(rag.kneeRX, 0, 0);
      }
      if (rightFootRef.current) {
        rightFootRef.current.rotation.set(rag.footRX, 0, 0);
      }
      if (leftArmRef.current) {
        leftArmRef.current.position.set(shoulderX, shoulderAgeY, shoulderAgeZ);
        leftArmRef.current.rotation.set(rag.armLX, rag.armLY, rag.armLZ);
      }
      if (leftForearmRef.current) {
        leftForearmRef.current.rotation.x = rag.forearmLX;
      }
      if (rightArmRef.current) {
        rightArmRef.current.position.set(-shoulderX, shoulderAgeY, shoulderAgeZ);
        rightArmRef.current.rotation.set(rag.armRX, rag.armRY, rag.armRZ);
      }
      if (rightForearmRef.current) {
        rightForearmRef.current.rotation.x = rag.forearmRX;
      }
      if (swordInRightHandRef.current) swordInRightHandRef.current.visible = false;
      if (pickaxeInRightHandRef.current) pickaxeInRightHandRef.current.visible = false;
      if (axeInRightHandRef.current) axeInRightHandRef.current.visible = false;
      if (shovelInRightHandRef.current) shovelInRightHandRef.current.visible = false;
      if (shovelInLeftHandRef.current) shovelInLeftHandRef.current.visible = false;
      if (bowInLeftHandRef.current) bowInLeftHandRef.current.visible = false;
      if (bowInRightHandRef.current) bowInRightHandRef.current.visible = false;
      if (arrowInRightHandRef.current) arrowInRightHandRef.current.visible = false;
      if (bowInQuiverRef.current) {
        bowInQuiverRef.current.visible = hasQuiverBow;
      }
      if (rightHeldMiscRef.current) rightHeldMiscRef.current.visible = false;
      if (skirtFrontRef.current) {
        skirtFrontRef.current.rotation.x = Math.min(-0.08, Math.min(rag.thighLX, rag.thighRX) * 0.85 - 0.08);
      }
      if (skirtBackRef.current) {
        skirtBackRef.current.rotation.x = Math.max(0.08, Math.max(rag.thighLX, rag.thighRX) * 0.85 + 0.08);
      }
      stepHairPhysics();
      return;
    } else if (rag.active) {
      resetRagdollState(rag);
      if (bodyGroupRef.current) {
        bodyGroupRef.current.position.x = 0;
      }
    }

    if (bodyGroupRef.current) {
      bodyGroupRef.current.position.x = anim.smBodyX;
      bodyGroupRef.current.position.y = anim.smBodyY;
      bodyGroupRef.current.position.z = anim.smBodyZ;
      bodyGroupRef.current.rotation.set(anim.smBodyRotX, anim.smBodyRotY, anim.smBodyRotZ);
    }
    if (chestRef.current) {
      chestRef.current.rotation.x = anim.smChestRotX;
      chestRef.current.rotation.y = anim.smChestRotY;
      chestRef.current.rotation.z = anim.smChestRotZ;
    }
    if (headRef.current) {
      const neckPivotR = 0.355 * torsoScaleY;
      const ageBaseChestPitch = ageSpineCurve * (1 - anim.crouchLerp * 0.5);
      const neckDeltaY = neckPivotR * (Math.cos(anim.smChestRotX) - Math.cos(ageBaseChestPitch));
      const neckDeltaZ = neckPivotR * (Math.sin(anim.smChestRotX) - Math.sin(ageBaseChestPitch));
      headRef.current.position.set(
        -neckPivotR * Math.sin(anim.smChestRotZ),
        headAgePosY + neckDeltaY,
        headAgePosZ + neckDeltaZ
      );
      headRef.current.rotation.order = 'YXZ';
      headRef.current.rotation.set(anim.smHeadRotX, anim.smHeadRotY, anim.smHeadRotZ);
    }
    if (leftLegRef.current) {
      leftLegRef.current.rotation.set(anim.smThighLX, anim.smLegLY, anim.smLegLZ);
      leftLegRef.current.position.z = anim.smLegPosZ;
    }
    if (leftCalfRef.current) {
      leftCalfRef.current.rotation.set(anim.smKneeLX, 0, 0);
    }
    if (leftFootRef.current) {
      leftFootRef.current.rotation.set(anim.smFootLX, 0, 0);
    }
    if (rightLegRef.current) {
      rightLegRef.current.rotation.set(anim.smThighRX, anim.smLegRY, anim.smLegRZ);
      rightLegRef.current.position.z = anim.smLegPosZ;
    }
    if (rightCalfRef.current) {
      rightCalfRef.current.rotation.set(anim.smKneeRX, 0, 0);
    }
    if (rightFootRef.current) {
      rightFootRef.current.rotation.set(anim.smFootRX, 0, 0);
    }

    // Articulated Flared Skirt Sway, Train & Leg-Clearance Kinematics
    const fwdSwing = Math.min(anim.smThighLX, anim.smThighRX);
    const backSwing = Math.max(anim.smThighLX, anim.smThighRX);
    if (skirtFrontRef.current) {
      skirtFrontRef.current.rotation.x = Math.min(-0.08, fwdSwing * 0.85 - 0.08);
    }
    if (skirtBackRef.current) {
      skirtBackRef.current.rotation.x = Math.max(0.08, backSwing * 0.85 + 0.08);
    }
    if (dressTrainRef.current) {
      const landTrainX =
        0.16 +
        Math.max(0, backSwing * 0.65) +
        anim.moveLerp * (isSprinting ? 0.34 : 0.16) +
        Math.sin(elapsed * 2.2) * 0.025;
      const swimTrainX = 0.06 + Math.sin(anim.swimTime * 1.15 - 1.2) * 0.10 * sm;
      dressTrainRef.current.rotation.x = THREE.MathUtils.lerp(landTrainX, swimTrainX, waterPoseW);
      dressTrainRef.current.rotation.z = THREE.MathUtils.lerp(
        Math.sin(anim.walkTime) * 0.045 * anim.moveLerp,
        Math.sin(anim.swimTime) * 0.04 * sm,
        waterPoseW
      );
    }

    if (scabbardPivotRef.current) {
      scabbardPivotRef.current.position.set(anim.smScabbardPosX, anim.smScabbardPosY, anim.smScabbardPosZ);
      scabbardPivotRef.current.rotation.set(anim.smScabbardRotX, anim.smScabbardRotY, anim.smScabbardRotZ);
    }
    if (swordInRightHandRef.current) {
      swordInRightHandRef.current.position.set(anim.smSwordHandPosX, anim.smSwordHandPosY, anim.smSwordHandPosZ);
      swordInRightHandRef.current.rotation.set(anim.smSwordHandRotX, anim.smSwordHandRotY, anim.smSwordHandRotZ);
    }
    if (pickaxeInHolsterRef.current) {
      pickaxeInHolsterRef.current.visible = pickaxeHolsterVisible;
      pickaxeInHolsterRef.current.position.set(anim.smPickHolsterPosX, anim.smPickHolsterPosY, 0);
      pickaxeInHolsterRef.current.rotation.set(0, 0, anim.smPickHolsterRotZ);
    }
    if (pickaxeInRightHandRef.current) {
      pickaxeInRightHandRef.current.visible = pickaxeHandVisible;
      pickaxeInRightHandRef.current.position.set(anim.smPickHandPosX, anim.smPickHandPosY, anim.smPickHandPosZ);
      pickaxeInRightHandRef.current.rotation.set(anim.smPickHandRotX, anim.smPickHandRotY, anim.smPickHandRotZ);
      pickaxeInRightHandRef.current.scale.setScalar(anim.smPickHandScale);
    }
    if (axeInHolsterRef.current) {
      axeInHolsterRef.current.visible = axeHolsterVisible;
      axeInHolsterRef.current.position.set(0, anim.smAxeHolsterPosY, anim.smAxeHolsterPosZ);
    }
    if (axeInRightHandRef.current) {
      axeInRightHandRef.current.visible = axeHandVisible;
      axeInRightHandRef.current.position.set(anim.smAxeHandPosX, anim.smAxeHandPosY, anim.smAxeHandPosZ);
      axeInRightHandRef.current.rotation.set(anim.smAxeHandRotX, anim.smAxeHandRotY, anim.smAxeHandRotZ);
      axeInRightHandRef.current.scale.setScalar(anim.smAxeHandScale);
    }
    if (shovelInHolsterRef.current) {
      shovelInHolsterRef.current.visible = shovelHolsterVisible;
      shovelInHolsterRef.current.position.set(0, anim.smShovelHolsterPosY, anim.smShovelHolsterPosZ);
    }
    if (shovelInLeftHandRef.current) {
      shovelInLeftHandRef.current.visible = shovelLeftVisible;
      shovelInLeftHandRef.current.position.set(anim.smShovelLeftPosX, anim.smShovelLeftPosY, anim.smShovelLeftPosZ);
      shovelInLeftHandRef.current.rotation.set(anim.smShovelLeftRotX, anim.smShovelLeftRotY, anim.smShovelLeftRotZ);
      shovelInLeftHandRef.current.scale.setScalar(anim.smShovelLeftScale);
    }
    if (shovelInRightHandRef.current) {
      shovelInRightHandRef.current.visible = shovelRightVisible;
      shovelInRightHandRef.current.position.set(anim.smShovelRightPosX, anim.smShovelRightPosY, anim.smShovelRightPosZ);
      shovelInRightHandRef.current.rotation.set(anim.smShovelRightRotX, anim.smShovelRightRotY, anim.smShovelRightRotZ);
      shovelInRightHandRef.current.scale.setScalar(anim.smShovelRightScale);
    }
    const hideRightMisc =
      anim.isSheathingSword ||
      anim.isHolsteringPickaxe ||
      anim.isHolsteringAxe ||
      anim.isHolsteringShovel ||
      anim.isHolsteringBow ||
      isBowSelected;
    if (rightHeldMiscRef.current) {
      rightHeldMiscRef.current.visible = !hideRightMisc;
    }

    if (bowInQuiverRef.current) {
      bowInQuiverRef.current.visible = bowQuiverMountVisible;
    }
    if (bowInLeftHandRef.current) {
      bowInLeftHandRef.current.visible = bowMeshVisible;
      bowInLeftHandRef.current.position.set(bowRootPosX, bowRootPosY, bowRootPosZ);
      if (bowMeshVisible) {
        solveForearmLocalQuatFromArmQuat(
          anim.smArmLQuat,
          anim.smForearmLX,
          anim.smBowLeftQuat,
          _bowLocalQuatOut
        );
        bowInLeftHandRef.current.quaternion.copy(_bowLocalQuatOut);
      }
    }
    if (bowInRightHandRef.current) {
      bowInRightHandRef.current.visible = bowRightMeshVisible;
      bowInRightHandRef.current.position.set(bowRootPosX, bowRootPosY, bowRootPosZ);
      if (bowRightMeshVisible) {
        solveForearmLocalQuatFromArmQuat(
          anim.smArmRQuat,
          anim.smForearmRX,
          anim.smBowRightQuat,
          _bowLocalQuatOut
        );
        bowInRightHandRef.current.quaternion.copy(_bowLocalQuatOut);
      }
    }
    if (arrowInRightHandRef.current) {
      arrowInRightHandRef.current.visible = bowRightHandArrowVisible;
      arrowInRightHandRef.current.position.set(0, -0.315, 0.015);
      if (bowRightHandArrowVisible) {
        solveForearmLocalQuatFromArmQuat(
          anim.smArmRQuat,
          anim.smForearmRX,
          anim.smBowArrowQuat,
          _bowArrowLocalQuatOut
        );
        arrowInRightHandRef.current.quaternion.copy(_bowArrowLocalQuatOut);
      }
    }
    if (bowNockedArrowRef.current) {
      bowNockedArrowRef.current.visible = bowNockedArrowVisible;
      bowNockedArrowRef.current.position.set(-0.012, 0.052, -0.075 - bowStringPullZ);
    }
    if (bowUpperStringRef.current && bowLowerStringRef.current) {
      // Exact upper/lower horn tips rotated around limb pivots (0, +-0.105, 0) by +-bowLimbFlex
      const cosF = Math.cos(bowLimbFlex);
      const sinF = Math.sin(bowLimbFlex);
      const tipLocalY = 0.435;
      const tipLocalZ = -0.088;
      // Rotate (0, tipLocalY, tipLocalZ) around X by +bowLimbFlex: y' = y*cosF - z*sinF, z' = y*sinF + z*cosF
      //Wait: THREE +X rotation maps +Y toward +Z and -Z toward +Y: y' = y*cosF - z*sinF, z' = y*sinF + z*cosF.
      // We want upper limb top to bend BACKWARD (-Z) on +draw, so negate sinF or use -bowLimbFlex if needed:
      // Wait: upperLimbRef.rotation.x = bowLimbFlex -> rotates (0, +0.435, -0.088) -> z' = 0.435*sinF - 0.088*cosF (moves toward +Z if +bowLimbFlex).
      // To make upper bow limb bend BACKWARD (-Z) when drawn, use negative rotation on upper limb & positive on lower limb!
      if (bowUpperLimbRef.current && bowLowerLimbRef.current) {
        bowUpperLimbRef.current.rotation.x = -bowLimbFlex;
        bowLowerLimbRef.current.rotation.x = bowLimbFlex;
      }
      const upperTipY = 0.105 + tipLocalY * cosF + tipLocalZ * sinF;
      const upperTipZ = -tipLocalY * sinF + tipLocalZ * cosF;
      const lowerTipY = -0.105 - tipLocalY * cosF - tipLocalZ * sinF;
      const lowerTipZ = upperTipZ;

      const pullY = 0.052;
      const pullZ = -0.075 - bowStringPullZ + bowStringTwang;
      const pullX = -0.012 * (bowNockedArrowVisible ? 1 : 0);

      _bowUpperTipLocal.set(0, upperTipY, upperTipZ);
      _bowLowerTipLocal.set(0, lowerTipY, lowerTipZ);
      _bowPullVertexLocal.set(pullX, pullY, pullZ);

      // Position & orient Upper String Segment
      _bowSegDir.subVectors(_bowUpperTipLocal, _bowPullVertexLocal);
      const upperLen = Math.max(0.05, _bowSegDir.length());
      _bowSegDir.divideScalar(upperLen);
      _bowStrQuat.setFromUnitVectors(_bowUpAxis, _bowSegDir);
      _bowMidPosLocal.addVectors(_bowPullVertexLocal, _bowUpperTipLocal).multiplyScalar(0.5);
      bowUpperStringRef.current.position.copy(_bowMidPosLocal);
      bowUpperStringRef.current.quaternion.copy(_bowStrQuat);
      bowUpperStringRef.current.scale.set(1, upperLen, 1);

      // Position & orient Lower String Segment
      _bowSegDir.subVectors(_bowPullVertexLocal, _bowLowerTipLocal);
      const lowerLen = Math.max(0.05, _bowSegDir.length());
      _bowSegDir.divideScalar(lowerLen);
      _bowStrQuat.setFromUnitVectors(_bowUpAxis, _bowSegDir);
      _bowMidPosLocal.addVectors(_bowLowerTipLocal, _bowPullVertexLocal).multiplyScalar(0.5);
      bowLowerStringRef.current.position.copy(_bowMidPosLocal);
      bowLowerStringRef.current.quaternion.copy(_bowStrQuat);
      bowLowerStringRef.current.scale.set(1, lowerLen, 1);
    }

    if (leftShieldRef.current) {
      const bw = anim.shieldBlockBlend;
      const impU = anim.blockImpactTimer > 0 ? 1 - anim.blockImpactTimer / anim.blockImpactDuration : 0;
      const impEnv = anim.blockImpactTimer > 0 ? Math.exp(-impU * 4.2) * Math.sin(impU * Math.PI) : 0;
      leftShieldRef.current.position.set(0.156 - impEnv * 0.022, -0.175, 0.015 + 0.012 * bw);
      leftShieldRef.current.rotation.set(0, 0.36 * bw - impEnv * 0.16, -Math.PI / 2 - 0.34 * bw);
    }

    const swimArmMaskL =
      !isBowSelected &&
      !anim.isHolsteringBow &&
      !anim.isUnsheathingSword &&
      !anim.isSheathingSword &&
      !anim.isHolsteringPickaxe &&
      !anim.isDrawingShovel &&
      !anim.isHolsteringShovel &&
      !(isSwordReady && (anim.isSwinging || anim.isParryingSword)) &&
      !(isPickaxeReady && anim.isSwinging) &&
      !(isAxeReady && anim.isSwinging) &&
      !(isShovelReady && anim.isSwinging)
        ? freestyleArmW *
          rampDown01(0.02, 0.18, anim.shieldBlockBlend) *
          rampDown01(0.02, 0.18, anim.bowAimBlend) *
          rampDown01(0.02, 0.18, isPickaxeReady ? anim.pickaxeTwoHandBlend : 0) *
          rampDown01(0.02, 0.18, isShovelReady ? anim.shovelTwoHandBlend : 0)
        : 0;
    const swimArmMaskR =
      pettingProg <= 0.001 &&
      !isBowSelected &&
      !anim.isHolsteringBow &&
      !anim.isUnsheathingSword &&
      !anim.isSheathingSword &&
      !anim.isDrawingPickaxe &&
      !anim.isHolsteringPickaxe &&
      !anim.isDrawingAxe &&
      !anim.isHolsteringAxe &&
      !anim.isDrawingShovel &&
      !anim.isHolsteringShovel &&
      !anim.isSwinging
        ? freestyleArmW * rampDown01(0.02, 0.18, anim.bowAimBlend)
        : 0;

    if (leftArmRef.current) {
      leftArmRef.current.position.set(anim.smShoulderLX, anim.smShoulderLY, anim.smShoulderLZ);
      if (swimArmMaskL > 0.001) {
        _swimBaseEuler.set(anim.smArmLX, anim.smArmLY, anim.smArmLZ, 'XYZ');
        _swimBaseQuatL.setFromEuler(_swimBaseEuler);
        _swimBaseQuatL.slerp(_swimFreeQuatL, swimArmMaskL);
        leftArmRef.current.quaternion.copy(_swimBaseQuatL);
      } else if (anim.useBowQuatL) {
        leftArmRef.current.quaternion.copy(anim.smArmLQuat);
      } else {
        leftArmRef.current.rotation.set(anim.smArmLX, anim.smArmLY, anim.smArmLZ);
      }
    }
    if (leftForearmRef.current) {
      if (swimArmMaskL > 0.001) {
        leftForearmRef.current.rotation.x = THREE.MathUtils.lerp(
          anim.smForearmLX,
          fFreeForearmLX,
          swimArmMaskL
        );
      } else {
        leftForearmRef.current.rotation.x = anim.smForearmLX;
      }
    }

    if (rightArmRef.current) {
      rightArmRef.current.position.set(anim.smShoulderRX, anim.smShoulderRY, anim.smShoulderRZ);
      if (swimArmMaskR > 0.001) {
        _swimBaseEuler.set(anim.smArmRX, anim.smArmRY, anim.smArmRZ, 'XYZ');
        _swimBaseQuatR.setFromEuler(_swimBaseEuler);
        _swimBaseQuatR.slerp(_swimFreeQuatR, swimArmMaskR);
        rightArmRef.current.quaternion.copy(_swimBaseQuatR);
      } else if (anim.useBowQuatR) {
        rightArmRef.current.quaternion.copy(anim.smArmRQuat);
      } else {
        rightArmRef.current.rotation.set(anim.smArmRX, anim.smArmRY, anim.smArmRZ);
      }
    }
    if (rightForearmRef.current) {
      if (swimArmMaskR > 0.001) {
        rightForearmRef.current.rotation.x = THREE.MathUtils.lerp(
          anim.smForearmRX,
          fFreeForearmRX,
          swimArmMaskR
        );
      } else {
        rightForearmRef.current.rotation.x = anim.smForearmRX;
      }
    }

    stepBustPhysics(
      anim.smBodyY,
      hipTwistY * (1 - waterPoseW) * locomotionW,
      mountW > 0.1 ? Math.sin(horseWalkPhase * 2) * 0.4 * mountW : 0
    );
    stepHairPhysics();

    if (!props.isNpc && t && t.cameraMode === '1st' && eyeSocketRef.current && bodyGroupRef.current) {
      const rootGrp = bodyGroupRef.current.parent?.parent ?? bodyGroupRef.current;
      rootGrp.updateMatrixWorld(true);
      eyeSocketRef.current.getWorldPosition(_eyeWorldPosScratch);
      if (!t.eyeWorldPos) {
        t.eyeWorldPos = new THREE.Vector3();
      }
      t.eyeWorldPos.copy(_eyeWorldPosScratch);
    }
    } finally {
      PerformanceProfiler.accumulateStage('entityVisualMs', performance.now() - charT0);
    }
  };
  runCharacterFrameRef.current = runCharacterFrame;

  useFrame((state, rawDelta) => {
    if (props.telemetryRef) return;
    runCharacterFrame(state, rawDelta);
  });

  const rightEyeColor = cfg.heterochromiaRightEyeHex || cfg.eyeColorHex;
  const dressSleeveStyle = activeDressMeta?.sleeveStyle;
  const isBareShoulderTop =
    dressSleeveStyle === 'sleeveless' ||
    dressSleeveStyle === 'straps' ||
    dressSleeveStyle === 'off_shoulder_puff';
  const isPuffShortSleeveTop =
    dressSleeveStyle === 'puff_short' ||
    dressSleeveStyle === 'off_shoulder_puff' ||
    (!hasDress &&
      (cfg.shirtStyle === 'medieval_princess_bodice' ||
        cfg.shirtStyle === 'modern_fitted_blouse' ||
        cfg.shirtStyle === 'fem_peasant_chemise'));
  const isBellNobleSleeveTop =
    dressSleeveStyle === 'bell_noble' || (!hasDress && cfg.shirtStyle === 'fem_noble_velvet_bodice');

  const isLongSleeveShirt =
    isBellNobleSleeveTop ||
    (!hasDress && cfg.shirtStyle.startsWith('med_'));

  const isSkirtBottom =
    hasDress ||
    cfg.bottomStyle === 'skirt_pleated' ||
    cfg.bottomStyle === 'flared_midi_skirt' ||
    cfg.bottomStyle === 'flowing_maxi_skirt' ||
    cfg.bottomStyle === 'ballgown_hoop_skirt';

  const isShortBottom = isSkirtBottom;

  const activeSilhouette = hasDress
    ? activeDressMeta!.skirtSilhouette
    : cfg.bottomStyle === 'ballgown_hoop_skirt'
    ? 'grand_tulle'
    : cfg.bottomStyle === 'flowing_maxi_skirt'
    ? 'decote_slit'
    : cfg.bottomStyle === 'flared_midi_skirt'
    ? 'vaidoso_ruffle'
    : 'vaidoso_doll';

  const isGrandBallgownSkirt =
    activeSilhouette === 'grand_imperial' ||
    activeSilhouette === 'grand_tulle' ||
    activeSilhouette === 'grand_pannier';

  const skirtLength = isGrandBallgownSkirt
    ? 0.72
    : activeSilhouette === 'noble_court' || activeSilhouette === 'decote_slit'
    ? 0.68
    : activeSilhouette === 'peasant_apron' || activeSilhouette === 'peasant_floral'
    ? 0.62
    : cfg.bottomStyle === 'flared_midi_skirt' || activeSilhouette === 'vaidoso_ruffle'
    ? 0.50
    : 0.36;

  const isFemaleChar = cfg.gender === 'female';
  const bustSizeVal = THREE.MathUtils.clamp(cfg.bustSize ?? 0.55, 0, 1);
  const hasBust = isFemaleChar && bustSizeVal > 0.03;
  const bustDepth = hasBust ? 0.024 + bustSizeVal * 0.096 : 0;
  const bustCupW = 0.192 + bustSizeVal * 0.026;
  const bustCupH = 0.140 + bustSizeVal * 0.042;
  const bustY = 0.125 - bustSizeVal * 0.015;
  const bustForwardShift = hasBust ? bustDepth * 0.84 : 0;
  const isLowCutNeckline =
    activeOutfitSpec?.neckline === 'sweetheart' ||
    activeOutfitSpec?.neckline === 'deep_v' ||
    activeOutfitSpec?.neckline === 'off_shoulder' ||
    activeOutfitSpec?.neckline === 'corset_strapless' ||
    activeOutfitSpec?.neckline === 'square_noble' ||
    activeOutfitSpec?.neckline === 'peasant_laced';

  const isTallBoot =
    cfg.shoeStyle === 'med_boots_riding' ||
    cfg.shoeStyle === 'med_boots_nordic_fur' ||
    cfg.shoeStyle === 'med_boots_steel_sabatons' ||
    cfg.shoeStyle === 'med_boots_noble_buckled';

  return (
    <group ref={ref}>
      <group ref={bodyScaleGroupRef}>
        <group ref={bodyGroupRef} position={[0, 1.125, 0]}>
        {/* ================================================================= */}
        {/* 1. CABEÇA: ROSTO COM DETALHES DE PELE, EXPRESSÕES, CABELOS & CHAPÉU */}
        {/* ================================================================= */}
        <group ref={headRef} position={[0, 0.595, 0]}>
          <group ref={eyeSocketRef} position={[0, 0.015, 0.16]} />
          <group ref={headVisualsRef}>
          {/* Head Base with Procedural Skin Details (Front face culled cleanly to avoid z-fighting; no self-shadow acne) */}
          <mesh geometry={geometries.headBox} castShadow receiveShadow={false}>
            <meshStandardMaterial map={skinTextures.faceTexture} roughness={0.78} />
          </mesh>

          {/* 3D Sculpted Ears (Aligned with lowered face features) */}
          <mesh position={[0.258, -0.05, -0.02]} castShadow>
            <boxGeometry args={[0.032, 0.11, 0.075]} />
            <meshStandardMaterial map={skinTextures.limbTexture} roughness={0.8} />
          </mesh>
          <mesh position={[-0.258, -0.05, -0.02]} castShadow>
            <boxGeometry args={[0.032, 0.11, 0.075]} />
            <meshStandardMaterial map={skinTextures.limbTexture} roughness={0.8} />
          </mesh>

          {/* Clean 2D Drawn Face: Over 2,000+ Combinations, Zero Bulky 3D Mesh Protrusions */}
          <CharacterFaceRenderer
            meshRef={faceMeshRef}
            appearance={cfg}
            eyeStyle={cfg.eyeStyle}
            eyebrowStyle={cfg.eyebrowStyle}
            noseStyle={cfg.noseStyle}
            mouthStyle={cfg.mouthStyle}
            eyeColorHex={cfg.eyeColorHex}
            rightEyeColorHex={rightEyeColor}
            eyebrowColorHex={cfg.eyebrowColorHex}
            skinToneHex={cfg.skinToneHex}
            skinUndertoneHex={cfg.skinUndertoneHex}
            lipColorHex={cfg.lipColorHex}
            expression={
              props.expressionOverride && props.expressionOverride !== 'auto'
                ? props.expressionOverride
                : cfg.expressionMode && cfg.expressionMode !== 'auto'
                  ? cfg.expressionMode
                  : props.previewPose === 'petting' || props.previewPose === 'mount'
                    ? 'happy'
                    : 'neutral'
            }
            blinkProgress={0}
            gazeX={
              props.eyeGazeOverride?.mode === 'manual'
                ? props.eyeGazeOverride.x
                : cfg.eyeGazeMode === 'manual'
                  ? cfg.eyeGazeX ?? 0
                  : 0
            }
            gazeY={
              props.eyeGazeOverride?.mode === 'manual'
                ? props.eyeGazeOverride.y
                : cfg.eyeGazeMode === 'manual'
                  ? cfg.eyeGazeY ?? 0
                  : 0
            }
          />

          {/* =============================================================== */}
          {/* 3D SCULPTED BEARDS & MUSTACHES (Synced with Facial Expressions) */}
          {/* 56 Distinct 3D Card-Wrapped Styles Across All 4 Eras            */}
          {/* =============================================================== */}
          {beardStyle !== 'none' && (
            <group>
              {/* UPPER LIP MUSTACHE & UPPER CHEEK RIG */}
              <group ref={mustacheGroupRef} position={[0, -0.035, 0]}>
                {/* 1. CLASSIC SWEEPING FULL MUSTACHE (Shared by full historical/modern beards) */}
                {(beardStyle === 'medieval_dwarven_braided_beard' ||
                  beardStyle === 'medieval_wizard_flowing_beard' ||
                  beardStyle === 'medieval_forked_viking_beard' ||
                  beardStyle === 'medieval_blacksmith_singed_full' ||
                  beardStyle === 'medieval_king_imperial_tri_braid' ||
                  beardStyle === 'medieval_pirate_beaded_dread_beard' ||
                  beardStyle === 'medieval_highlander_wild_bush' ||
                  beardStyle === 'medieval_paladin_chiseled_jaw' ||
                  beardStyle === 'medieval_druid_leaf_woven_beard' ||
                  beardStyle === 'ancient_philosopher_sage_beard' ||
                  beardStyle === 'ancient_spartan_full_beard' ||
                  beardStyle === 'ancient_babylonian_curled_beard' ||
                  beardStyle === 'ancient_assyrian_winged_tiered_beard' ||
                  beardStyle === 'ancient_persian_immortal_twin_fork' ||
                  beardStyle === 'ancient_roman_hadrian_cropped_beard' ||
                  beardStyle === 'ancient_carthaginian_hannibal_ring_beard' ||
                  beardStyle === 'ancient_sumerian_spiral_locks_beard' ||
                  beardStyle === 'modern_boxed_lumberjack_beard' ||
                  beardStyle === 'modern_faded_ducktail_beard' ||
                  beardStyle === 'modern_garibaldi_wide_full_beard' ||
                  beardStyle === 'modern_french_fork_short_beard' ||
                  beardStyle === 'modern_viking_hipster_bun_beard') && (
                  <group position={[0, -0.105, 0.264]}>
                    <BeardVoxelBlock
                      position={[0.076, -0.006, 0]}
                      size={[0.148, 0.044, 0.032]}
                      rotation={[0, 0, -0.22]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.076, -0.006, 0]}
                      size={[0.148, 0.044, 0.032]}
                      rotation={[0, 0, 0.22]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 2. MUSKETEER VAN DYKE / VERDI / PETITE HANDLEBAR UPTURNED MUSTACHE */}
                {(beardStyle === 'medieval_knight_royal_vandyke' ||
                  beardStyle === 'modern_verdi_rounded_beard_waxed' ||
                  beardStyle === 'modern_handlebar_petite_goatee' ||
                  beardStyle === 'modern_balbo_disconnected_beard') && (
                  <group position={[0, -0.104, 0.264]}>
                    <BeardVoxelBlock
                      position={[0.068, 0, 0]}
                      size={[0.132, 0.032, 0.026]}
                      rotation={[0, 0, -0.16]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.068, 0, 0]}
                      size={[0.132, 0.032, 0.026]}
                      rotation={[0, 0, 0.16]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {/* Upturned Waxed Tips */}
                    <BeardVoxelBlock
                      position={[0.148, 0.015, 0.004]}
                      size={[0.048, 0.022, 0.022]}
                      rotation={[0, 0, 0.45]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.148, 0.015, 0.004]}
                      size={[0.048, 0.022, 0.022]}
                      rotation={[0, 0, -0.45]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 3. MEDIEVAL ALCHEMIST ULTRA-LONG NEEDLE WAXED MUSTACHE */}
                {beardStyle === 'medieval_alchemist_waxed_point' && (
                  <group position={[0, -0.104, 0.266]}>
                    <BeardVoxelBlock
                      position={[0.060, 0, 0]}
                      size={[0.118, 0.024, 0.022]}
                      rotation={[0, 0, -0.06]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.060, 0, 0]}
                      size={[0.118, 0.024, 0.022]}
                      rotation={[0, 0, 0.06]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {/* Long Horizontal Needle Spikes */}
                    <BeardVoxelBlock
                      position={[0.205, 0.018, 0.006]}
                      size={[0.184, 0.014, 0.015]}
                      rotation={[0, 0, 0.18]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.205, 0.018, 0.006]}
                      size={[0.184, 0.014, 0.015]}
                      rotation={[0, 0, -0.18]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 4. MEDIEVAL BARD SPIRAL LOOP-CURLED DANDY MUSTACHE */}
                {beardStyle === 'medieval_bard_dandy_curl_anchor' && (
                  <group position={[0, -0.104, 0.265]}>
                    <BeardVoxelBlock
                      position={[0, 0, 0]}
                      size={[0.20, 0.028, 0.024]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {/* Curled Spiral Loops on Ends */}
                    <BeardVoxelBlock
                      position={[0.138, 0.015, 0.004]}
                      size={[0.045, 0.045, 0.024]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.138, 0.015, 0.004]}
                      size={[0.045, 0.045, 0.024]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 5. ANCIENT ZEUS OLYMPIAN CLOUD MUSTACHE */}
                {beardStyle === 'ancient_greek_zeus_thunder_beard' && (
                  <group position={[0, -0.102, 0.268]}>
                    <BeardVoxelBlock
                      position={[0.094, -0.008, 0]}
                      size={[0.182, 0.062, 0.048]}
                      rotation={[0, 0, -0.25]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.094, -0.008, 0]}
                      size={[0.182, 0.062, 0.048]}
                      rotation={[0, 0, 0.25]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 6. ANCIENT CELTIC BOAR-TUSK GIANT DROOPING MUSTACHE */}
                {beardStyle === 'ancient_celtic_boar_tusk_mustache' && (
                  <group position={[0, -0.104, 0.266]}>
                    <BeardVoxelBlock
                      position={[0, 0.005, 0]}
                      size={[0.21, 0.048, 0.036]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {/* Massive Drooping Plumes Past the Jaw */}
                    <BeardVoxelBlock
                      position={[0.136, -0.115, 0.005]}
                      size={[0.072, 0.23, 0.042]}
                      rotation={[0, 0, 0.18]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.136, -0.115, 0.005]}
                      size={[0.072, 0.23, 0.042]}
                      rotation={[0, 0, -0.18]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {/* Gold Clasp Rings on Mustache Plumes */}
                    <mesh position={[0.148, -0.18, 0.005]} rotation={[0, 0, 0.18]}>
                      <boxGeometry args={[0.08, 0.024, 0.048]} />
                      <meshStandardMaterial color={beardSecondaryHex} metalness={0.85} roughness={0.22} />
                    </mesh>
                    <mesh position={[-0.148, -0.18, 0.005]} rotation={[0, 0, -0.18]}>
                      <boxGeometry args={[0.08, 0.024, 0.048]} />
                      <meshStandardMaterial color={beardSecondaryHex} metalness={0.85} roughness={0.22} />
                    </mesh>
                  </group>
                )}

                {/* 7. ANCIENT NOMAD STEPPE / ORACLE LONG TENDRIL MUSTACHE */}
                {(beardStyle === 'ancient_nomad_steppe_fu_manchu' ||
                  beardStyle === 'ancient_oracle_silver_wisps_beard') && (
                  <group position={[0, -0.104, 0.264]}>
                    <BeardVoxelBlock
                      position={[0, 0.005, 0]}
                      size={[0.175, 0.028, 0.024]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0.098, -0.155, 0.004]}
                      size={[0.028, 0.295, 0.024]}
                      rotation={[0, 0, 0.05]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.098, -0.155, 0.004]}
                      size={[0.028, 0.295, 0.024]}
                      rotation={[0, 0, -0.05]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 8. RETRO 80s MAGNUM CHEVRON / ACTION HERO / BEARDSTACHE */}
                {(beardStyle === 'retro80s_magnum_chevron_mustache' ||
                  beardStyle === 'retro80s_action_hero_heavy_stubble' ||
                  beardStyle === 'modern_chevron_stubble_beardstache') && (
                  <group position={[0, -0.104, 0.265]}>
                    <BeardVoxelBlock
                      position={[0, 0.004, 0]}
                      size={[0.19, 0.044, 0.032]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0.105, -0.014, -0.002]}
                      size={[0.068, 0.034, 0.030]}
                      rotation={[0, 0, -0.28]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.105, -0.014, -0.002]}
                      size={[0.068, 0.034, 0.030]}
                      rotation={[0, 0, 0.28]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 9. RETRO 80s WALRUS ULTRA-BUSHY MUSTACHE */}
                {beardStyle === 'retro80s_walrus_bushy_mustache' && (
                  <group position={[0, -0.108, 0.268]}>
                    <BeardVoxelBlock
                      position={[0, 0, 0]}
                      size={[0.23, 0.068, 0.048]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0.125, -0.024, -0.005]}
                      size={[0.078, 0.058, 0.042]}
                      rotation={[0, 0, -0.35]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.125, -0.024, -0.005]}
                      size={[0.078, 0.058, 0.042]}
                      rotation={[0, 0, 0.35]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 10. RETRO 80s BIKER HORSESHOE MUSTACHE */}
                {beardStyle === 'retro80s_handlebar_biker_mustache' && (
                  <group position={[0, -0.104, 0.264]}>
                    <BeardVoxelBlock
                      position={[0, 0.004, 0]}
                      size={[0.195, 0.040, 0.030]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0.098, -0.076, -0.002]}
                      size={[0.042, 0.132, 0.028]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.098, -0.076, -0.002]}
                      size={[0.042, 0.132, 0.028]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 11. MUTTON CHOPS SIDEBURNS + STACHE OR WRESTLER CONNECTED CHOPS */}
                {(beardStyle === 'retro80s_mutton_chops_sideburns' ||
                  beardStyle === 'retro80s_wrestler_connected_chops') && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.105, 0.264]}
                      size={[0.24, 0.044, 0.032]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0.215, -0.085, 0.14]}
                      size={[0.105, 0.24, 0.26]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.215, -0.085, 0.14]}
                      size={[0.105, 0.24, 0.26]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {beardStyle === 'retro80s_wrestler_connected_chops' && (
                      <>
                        {/* Cheek Bridges Fusing Sideburns to Horseshoe Mustache */}
                        <BeardVoxelBlock
                          position={[0.145, -0.148, 0.246]}
                          size={[0.132, 0.075, 0.044]}
                          rotation={[0, 0.35, 0.18]}
                          color={beardPrimaryHex}
                          highlightColor={beardSecondaryHex}
                          texture={beardTexture}
                        />
                        <BeardVoxelBlock
                          position={[-0.145, -0.148, 0.246]}
                          size={[0.132, 0.075, 0.044]}
                          rotation={[0, -0.35, -0.18]}
                          color={beardPrimaryHex}
                          highlightColor={beardSecondaryHex}
                          texture={beardTexture}
                        />
                      </>
                    )}
                  </group>
                )}

                {/* 12. RETRO 80s GLAM ROCK BLADE SIDEBURNS */}
                {beardStyle === 'retro80s_glam_rock_sideburns_blade' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0.248, -0.045, 0.14]}
                      size={[0.045, 0.26, 0.18]}
                      rotation={[0.22, 0, 0]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.248, -0.045, 0.14]}
                      size={[0.045, 0.26, 0.18]}
                      rotation={[0.22, 0, 0]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {/* Forward Cheekbone Blade Tips */}
                    <BeardVoxelBlock
                      position={[0.225, -0.135, 0.215]}
                      size={[0.075, 0.045, 0.075]}
                      rotation={[0, -0.38, -0.25]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.225, -0.135, 0.215]}
                      size={[0.075, 0.045, 0.075]}
                      rotation={[0, 0.38, 0.25]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 13. SYNTHWAVE PENCIL STACHE / BOYBAND LINE / ROYALE / CIRCLE / STUBBLE STACHE */}
                {(beardStyle === 'modern_designer_stubble' ||
                  beardStyle === 'retro90s_grunge_anchor_goatee' ||
                  beardStyle === 'retro80s_synthwave_neon_pencil_stache' ||
                  beardStyle === 'retro90s_nu_metal_braided_goatee' ||
                  beardStyle === 'retro90s_britpop_scruff_parka' ||
                  beardStyle === 'retro90s_boyband_sculpted_line_beard' ||
                  beardStyle === 'modern_royale_imperial_chin_strip' ||
                  beardStyle === 'modern_circle_beard_corporate' ||
                  beardStyle === 'modern_klingon_cyber_geometric_beard') && (
                  <BeardVoxelBlock
                    position={[0, -0.106, 0.261]}
                    size={[
                      beardStyle === 'retro80s_synthwave_neon_pencil_stache' ||
                      beardStyle === 'retro90s_boyband_sculpted_line_beard'
                        ? 0.165
                        : 0.18,
                      beardStyle === 'retro80s_synthwave_neon_pencil_stache' ||
                      beardStyle === 'retro90s_boyband_sculpted_line_beard'
                        ? 0.016
                        : 0.028,
                      0.018,
                    ]}
                    color={beardPrimaryHex}
                    highlightColor={beardSecondaryHex}
                    texture={beardTexture}
                  />
                )}
              </group>

              {/* LOWER JAW & CHIN BEARD RIG (Moves with lower jaw during expressions!) */}
              <group ref={beardChinGroupRef} position={[0, -0.022, 0]}>
                {/* 1. MEDIEVAL DWARVEN / VIKING BRAIDED BEARD WITH GOLD RINGS */}
                {(beardStyle === 'medieval_dwarven_braided_beard' ||
                  beardStyle === 'medieval_forked_viking_beard') && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.195, 0.13]}
                      size={[0.535, 0.17, 0.29]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {beardStyle === 'medieval_dwarven_braided_beard' && (
                      <>
                        <BeardVoxelBlock
                          position={[0, -0.39, 0.22]}
                          size={[0.15, 0.34, 0.10]}
                          color={beardPrimaryHex}
                          highlightColor={beardSecondaryHex}
                          texture={beardTexture}
                        />
                        <mesh position={[0, -0.49, 0.22]}>
                          <boxGeometry args={[0.162, 0.04, 0.11]} />
                          <meshStandardMaterial color={beardSecondaryHex} metalness={0.85} roughness={0.22} />
                        </mesh>
                      </>
                    )}
                    <BeardVoxelBlock
                      position={[0.13, -0.36, 0.20]}
                      size={[0.105, 0.28, 0.085]}
                      rotation={[0, 0, 0.14]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <mesh position={[0.145, -0.44, 0.20]} rotation={[0, 0, 0.14]}>
                      <boxGeometry args={[0.115, 0.035, 0.095]} />
                      <meshStandardMaterial color={beardSecondaryHex} metalness={0.85} roughness={0.22} />
                    </mesh>
                    <BeardVoxelBlock
                      position={[-0.13, -0.36, 0.20]}
                      size={[0.105, 0.28, 0.085]}
                      rotation={[0, 0, -0.14]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <mesh position={[-0.145, -0.44, 0.20]} rotation={[0, 0, -0.14]}>
                      <boxGeometry args={[0.115, 0.035, 0.095]} />
                      <meshStandardMaterial color={beardSecondaryHex} metalness={0.85} roughness={0.22} />
                    </mesh>
                  </group>
                )}

                {/* 2. MEDIEVAL WIZARD / SAGE LONG FLOWING BEARD */}
                {beardStyle === 'medieval_wizard_flowing_beard' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.195, 0.14]}
                      size={[0.525, 0.16, 0.27]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.36, 0.21]}
                      size={[0.38, 0.26, 0.11]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.56, 0.20]}
                      size={[0.26, 0.24, 0.085]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.71, 0.19]}
                      size={[0.14, 0.14, 0.065]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 3. MEDIEVAL BLACKSMITH SINGED FULL BEARD WITH IRON CLASP */}
                {beardStyle === 'medieval_blacksmith_singed_full' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.20, 0.14]}
                      size={[0.54, 0.18, 0.29]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.33, 0.21]}
                      size={[0.44, 0.20, 0.14]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {/* Heavy Forged Iron Center Clasp */}
                    <mesh position={[0, -0.44, 0.215]} castShadow>
                      <boxGeometry args={[0.20, 0.055, 0.15]} />
                      <meshStandardMaterial color={beardSecondaryHex} metalness={0.8} roughness={0.35} />
                    </mesh>
                    <BeardVoxelBlock
                      position={[0, -0.51, 0.21]}
                      size={[0.24, 0.11, 0.12]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 4. MEDIEVAL MONK / FRIAR CHIN CURTAIN (NO MUSTACHE) */}
                {beardStyle === 'medieval_monk_friar_chin_curtain' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.205, 0.13]}
                      size={[0.538, 0.13, 0.285]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.28, 0.21]}
                      size={[0.38, 0.10, 0.11]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 5. MEDIEVAL KING IMPERIAL TRI-BRAID WITH GOLD CROWNS */}
                {beardStyle === 'medieval_king_imperial_tri_braid' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.195, 0.14]}
                      size={[0.535, 0.17, 0.285]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {[-0.14, 0, 0.14].map((bx, idx) => {
                      const len = idx === 1 ? 0.38 : 0.30;
                      const by = idx === 1 ? -0.40 : -0.36;
                      return (
                        <group key={idx} position={[bx, by, 0.215]}>
                          <BeardVoxelBlock
                            position={[0, 0, 0]}
                            size={[0.095, len, 0.088]}
                            color={beardPrimaryHex}
                            highlightColor={beardSecondaryHex}
                            texture={beardTexture}
                          />
                          <mesh position={[0, -len * 0.32, 0]}>
                            <boxGeometry args={[0.108, 0.032, 0.098]} />
                            <meshStandardMaterial color={beardSecondaryHex} metalness={0.9} roughness={0.18} />
                          </mesh>
                          <mesh position={[0, len * 0.22, 0]}>
                            <boxGeometry args={[0.105, 0.026, 0.095]} />
                            <meshStandardMaterial color={beardSecondaryHex} metalness={0.9} roughness={0.18} />
                          </mesh>
                        </group>
                      );
                    })}
                  </group>
                )}

                {/* 6. MEDIEVAL PIRATE 4-DREADLOCK BEARD WITH SILVER BEADS */}
                {beardStyle === 'medieval_pirate_beaded_dread_beard' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.195, 0.14]}
                      size={[0.525, 0.15, 0.275]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {[-0.15, -0.05, 0.05, 0.15].map((dx, idx) => (
                      <group
                        key={idx}
                        position={[dx, -0.38, 0.22]}
                        rotation={[0, 0, (idx - 1.5) * 0.06]}
                      >
                        <BeardVoxelBlock
                          position={[0, 0, 0]}
                          size={[0.056, 0.32, 0.056]}
                          color={beardPrimaryHex}
                          highlightColor={beardSecondaryHex}
                          texture={beardTexture}
                        />
                        <mesh position={[0, -0.06, 0]}>
                          <boxGeometry args={[0.068, 0.028, 0.068]} />
                          <meshStandardMaterial color={beardSecondaryHex} metalness={0.88} roughness={0.2} />
                        </mesh>
                        <mesh position={[0, -0.13, 0]}>
                          <boxGeometry args={[0.068, 0.028, 0.068]} />
                          <meshStandardMaterial color={beardSecondaryHex} metalness={0.88} roughness={0.2} />
                        </mesh>
                      </group>
                    ))}
                  </group>
                )}

                {/* 7. MEDIEVAL ALCHEMIST / BARD / KNIGHT VAN DYKE POINTED CHIN */}
                {(beardStyle === 'medieval_knight_royal_vandyke' ||
                  beardStyle === 'medieval_alchemist_waxed_point' ||
                  beardStyle === 'medieval_bard_dandy_curl_anchor') && (
                  <group position={[0, -0.22, 0.258]}>
                    <BeardVoxelBlock
                      position={[0, 0.04, 0]}
                      size={[0.035, 0.055, 0.02]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.02, 0.005]}
                      size={[
                        beardStyle === 'medieval_alchemist_waxed_point' ? 0.075 : 0.11,
                        0.11,
                        0.042,
                      ]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.09, 0.01]}
                      size={[0.055, 0.075, 0.035]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 8. MEDIEVAL HIGHLANDER WILD FLARED BUSH BEARD */}
                {beardStyle === 'medieval_highlander_wild_bush' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.195, 0.135]}
                      size={[0.57, 0.19, 0.31]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.33, 0.20]}
                      size={[0.48, 0.22, 0.16]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0.20, -0.36, 0.182]}
                      size={[0.16, 0.22, 0.13]}
                      rotation={[0, 0, 0.25]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.20, -0.36, 0.182]}
                      size={[0.16, 0.22, 0.13]}
                      rotation={[0, 0, -0.25]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 9. MEDIEVAL PALADIN CHISELED JAW WITH GOLDEN CHIN GUARD */}
                {beardStyle === 'medieval_paladin_chiseled_jaw' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.195, 0.14]}
                      size={[0.53, 0.16, 0.28]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.29, 0.225]}
                      size={[0.30, 0.15, 0.11]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {/* Golden Paladin Crest Chin Plate */}
                    <mesh position={[0, -0.35, 0.268]}>
                      <boxGeometry args={[0.16, 0.055, 0.035]} />
                      <meshStandardMaterial color={beardSecondaryHex} metalness={0.88} roughness={0.2} />
                    </mesh>
                  </group>
                )}

                {/* 10. MEDIEVAL EXECUTIONER HEAVY MUTTON GOATEE */}
                {beardStyle === 'medieval_executioner_mutton_goatee' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0.215, -0.12, 0.14]}
                      size={[0.11, 0.24, 0.27]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.215, -0.12, 0.14]}
                      size={[0.11, 0.24, 0.27]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.24, 0.225]}
                      size={[0.36, 0.12, 0.11]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.33, 0.24]}
                      size={[0.16, 0.12, 0.09]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 11. MEDIEVAL DRUID LEAF-WOVEN LONG FOREST BEARD */}
                {beardStyle === 'medieval_druid_leaf_woven_beard' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.195, 0.14]}
                      size={[0.53, 0.16, 0.28]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.37, 0.21]}
                      size={[0.36, 0.28, 0.105]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.57, 0.20]}
                      size={[0.22, 0.24, 0.085]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {/* Woven 3D Forest Leaves (matte organic finish) */}
                    {[
                      [0.11, -0.28, 0.268, 0.4],
                      [-0.10, -0.36, 0.268, -0.4],
                      [0.08, -0.46, 0.258, 0.35],
                      [-0.06, -0.55, 0.252, -0.35],
                    ].map(([lx, ly, lz, rot], idx) => (
                      <mesh key={idx} position={[lx, ly, lz]} rotation={[0, 0, rot]}>
                        <boxGeometry args={[0.065, 0.032, 0.022]} />
                        <meshLambertMaterial color={beardSecondaryHex} envMapIntensity={0} reflectivity={0} />
                      </mesh>
                    ))}
                  </group>
                )}

                {/* 12. ANCIENT GREEK PHILOSOPHER CURLY BEARD */}
                {beardStyle === 'ancient_philosopher_sage_beard' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.19, 0.13]}
                      size={[0.53, 0.16, 0.28]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {[-0.15, -0.05, 0.05, 0.15].map((cx, idx) => (
                      <BeardVoxelBlock
                        key={idx}
                        position={[cx, -0.29, 0.222]}
                        size={[0.108, 0.115, 0.098]}
                        color={beardPrimaryHex}
                        highlightColor={beardSecondaryHex}
                        texture={beardTexture}
                      />
                    ))}
                    {[-0.09, 0.0, 0.09].map((cx, idx) => (
                      <BeardVoxelBlock
                        key={idx}
                        position={[cx, -0.36, 0.210]}
                        size={[0.098, 0.095, 0.088]}
                        color={beardPrimaryHex}
                        highlightColor={beardSecondaryHex}
                        texture={beardTexture}
                      />
                    ))}
                  </group>
                )}

                {/* 13. ANCIENT OLYMPIAN ZEUS THUNDER CLOUD BEARD */}
                {beardStyle === 'ancient_greek_zeus_thunder_beard' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.195, 0.14]}
                      size={[0.56, 0.18, 0.30]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {[-0.18, -0.06, 0.06, 0.18].map((cx, idx) => (
                      <BeardVoxelBlock
                        key={idx}
                        position={[cx, -0.31, 0.228]}
                        size={[0.128, 0.145, 0.122]}
                        color={beardPrimaryHex}
                        highlightColor={beardSecondaryHex}
                        texture={beardTexture}
                      />
                    ))}
                    {[-0.12, 0, 0.12].map((cx, idx) => (
                      <BeardVoxelBlock
                        key={idx}
                        position={[cx, -0.42, 0.216]}
                        size={[0.128, 0.135, 0.112]}
                        color={beardPrimaryHex}
                        highlightColor={beardSecondaryHex}
                        texture={beardTexture}
                      />
                    ))}
                  </group>
                )}

                {/* 14. ANCIENT ROMAN EMPEROR HADRIAN CROPPED CURL BEARD */}
                {beardStyle === 'ancient_roman_hadrian_cropped_beard' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.19, 0.138]}
                      size={[0.525, 0.155, 0.275]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {[-0.14, -0.05, 0.05, 0.14].map((cx, idx) => (
                      <BeardVoxelBlock
                        key={idx}
                        position={[cx, -0.255, 0.236]}
                        size={[0.098, 0.074, 0.072]}
                        color={beardPrimaryHex}
                        highlightColor={beardSecondaryHex}
                        texture={beardTexture}
                      />
                    ))}
                  </group>
                )}

                {/* 15. ANCIENT PHARAOH CEREMONIAL GOLDEN POSTICHE OR DOUBLE SERPENT BEARD */}
                {(beardStyle === 'ancient_pharaoh_golden_goatee' ||
                  beardStyle === 'ancient_egyptian_double_serpent_beard') && (
                  <group>
                    <mesh position={[0.254, -0.13, 0.14]}>
                      <boxGeometry args={[0.015, 0.22, 0.022]} />
                      <meshStandardMaterial color={beardSecondaryHex} metalness={0.88} roughness={0.2} />
                    </mesh>
                    <mesh position={[-0.254, -0.13, 0.14]}>
                      <boxGeometry args={[0.015, 0.22, 0.022]} />
                      <meshStandardMaterial color={beardSecondaryHex} metalness={0.88} roughness={0.2} />
                    </mesh>
                    {(beardStyle === 'ancient_egyptian_double_serpent_beard'
                      ? [-0.055, 0.055]
                      : [0]
                    ).map((px, pIdx) => (
                      <group key={pIdx} position={[px, 0, 0]}>
                        <BeardVoxelBlock
                          position={[0, -0.32, 0.245]}
                          size={[0.072, 0.26, 0.072]}
                          rotation={[0.12, 0, 0]}
                          color={beardPrimaryHex}
                          highlightColor={beardSecondaryHex}
                          texture={beardTexture}
                        />
                        {[-0.24, -0.31, -0.38].map((ry, idx) => (
                          <mesh key={idx} position={[0, ry, 0.246]} rotation={[0.12, 0, 0]}>
                            <boxGeometry args={[0.082, 0.022, 0.082]} />
                            <meshStandardMaterial color={beardSecondaryHex} metalness={0.9} roughness={0.18} />
                          </mesh>
                        ))}
                        <mesh position={[0, -0.45, 0.275]} castShadow>
                          <boxGeometry args={[0.072, 0.045, 0.085]} />
                          <meshStandardMaterial color={beardSecondaryHex} metalness={0.9} roughness={0.18} />
                        </mesh>
                      </group>
                    ))}
                  </group>
                )}

                {/* 16. ANCIENT SPARTAN CHISELED POINTED WARRIOR BEARD OR MODERN DUCKTAIL */}
                {(beardStyle === 'ancient_spartan_full_beard' ||
                  beardStyle === 'modern_faded_ducktail_beard') && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.19, 0.14]}
                      size={[0.525, 0.15, 0.27]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.28, 0.245]}
                      size={[0.28, 0.14, 0.11]}
                      rotation={[0.28, 0, 0]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.35, 0.285]}
                      size={[0.16, 0.10, 0.085]}
                      rotation={[0.38, 0, 0]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 17. ANCIENT BABYLONIAN OR ASSYRIAN 5-TIERED ROYAL GOLD BEARD */}
                {(beardStyle === 'ancient_babylonian_curled_beard' ||
                  beardStyle === 'ancient_assyrian_winged_tiered_beard') && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.195, 0.14]}
                      size={[0.528, 0.16, 0.28]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[
                        0,
                        beardStyle === 'ancient_assyrian_winged_tiered_beard' ? -0.41 : -0.35,
                        0.215,
                      ]}
                      size={[
                        0.35,
                        beardStyle === 'ancient_assyrian_winged_tiered_beard' ? 0.38 : 0.26,
                        0.105,
                      ]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {(beardStyle === 'ancient_assyrian_winged_tiered_beard'
                      ? [-0.26, -0.33, -0.40, -0.47, -0.54]
                      : [-0.27, -0.35, -0.43]
                    ).map((ry, idx) => (
                      <mesh key={idx} position={[0, ry, 0.218]}>
                        <boxGeometry args={[0.36, 0.022, 0.112]} />
                        <meshStandardMaterial color={beardSecondaryHex} metalness={0.88} roughness={0.2} />
                      </mesh>
                    ))}
                  </group>
                )}

                {/* 18. ANCIENT PERSIAN IMMORTAL TWIN TWISTED HORNS BEARD */}
                {beardStyle === 'ancient_persian_immortal_twin_fork' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.195, 0.14]}
                      size={[0.528, 0.16, 0.28]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {[-0.095, 0.095].map((hx, idx) => (
                      <group
                        key={idx}
                        position={[hx, -0.34, 0.23]}
                        rotation={[0.18, 0, idx === 0 ? -0.12 : 0.12]}
                      >
                        <BeardVoxelBlock
                          position={[0, 0, 0]}
                          size={[0.095, 0.22, 0.09]}
                          color={beardPrimaryHex}
                          highlightColor={beardSecondaryHex}
                          texture={beardTexture}
                        />
                        <mesh position={[0, -0.11, 0]}>
                          <boxGeometry args={[0.068, 0.045, 0.068]} />
                          <meshStandardMaterial color={beardSecondaryHex} metalness={0.9} roughness={0.2} />
                        </mesh>
                      </group>
                    ))}
                  </group>
                )}

                {/* 19. ANCIENT CARTHAGINIAN HANNIBAL BRONZE-RINGED BEARD */}
                {beardStyle === 'ancient_carthaginian_hannibal_ring_beard' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.195, 0.14]}
                      size={[0.53, 0.16, 0.28]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {[-0.115, 0, 0.115].map((cx, idx) => (
                      <group key={idx} position={[cx, -0.32, 0.225]}>
                        <BeardVoxelBlock
                          position={[0, 0, 0]}
                          size={[0.112, 0.165, 0.092]}
                          color={beardPrimaryHex}
                          highlightColor={beardSecondaryHex}
                          texture={beardTexture}
                        />
                        <mesh position={[0, -0.04, 0]}>
                          <boxGeometry args={[0.118, 0.028, 0.098]} />
                          <meshStandardMaterial color={beardSecondaryHex} metalness={0.85} roughness={0.25} />
                        </mesh>
                      </group>
                    ))}
                  </group>
                )}

                {/* 20. ANCIENT SUMERIAN GILGAMESH 6 SPIRAL LOCKS BEARD */}
                {beardStyle === 'ancient_sumerian_spiral_locks_beard' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.195, 0.14]}
                      size={[0.53, 0.15, 0.28]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {[-0.175, -0.105, -0.035, 0.035, 0.105, 0.175].map((sx, idx) => (
                      <group key={idx} position={[sx, -0.37, 0.22]}>
                        <BeardVoxelBlock
                          position={[0, 0, 0]}
                          size={[0.068, 0.28, 0.072]}
                          color={beardPrimaryHex}
                          highlightColor={beardSecondaryHex}
                          texture={beardTexture}
                        />
                        <mesh position={[0, -0.12, 0]}>
                          <boxGeometry args={[0.072, 0.022, 0.078]} />
                          <meshStandardMaterial color={beardSecondaryHex} metalness={0.88} roughness={0.2} />
                        </mesh>
                      </group>
                    ))}
                  </group>
                )}

                {/* 21. ANCIENT NOMAD STEPPE CHIN BRAID OR ORACLE 3 SILVER WISPS */}
                {(beardStyle === 'ancient_nomad_steppe_fu_manchu' ||
                  beardStyle === 'ancient_oracle_silver_wisps_beard') && (
                  <group>
                    {(beardStyle === 'ancient_oracle_silver_wisps_beard'
                      ? [-0.11, 0, 0.11]
                      : [0]
                    ).map((wx, idx) => (
                      <BeardVoxelBlock
                        key={idx}
                        position={[wx, idx === 1 ? -0.39 : -0.35, 0.25]}
                        size={[0.048, idx === 1 ? 0.36 : 0.28, 0.042]}
                        color={beardPrimaryHex}
                        highlightColor={beardSecondaryHex}
                        texture={beardTexture}
                      />
                    ))}
                  </group>
                )}

                {/* 22. RETRO 90s GRUNGE SOUL PATCH / SYNTHWAVE TRIANGLE PATCH */}
                {(beardStyle === 'retro90s_soul_patch_chin_tuft' ||
                  beardStyle === 'retro80s_synthwave_neon_pencil_stache') && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.175, 0.258]}
                      size={[0.052, 0.042, 0.022]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {beardStyle === 'retro90s_soul_patch_chin_tuft' && (
                      <BeardVoxelBlock
                        position={[0, -0.245, 0.254]}
                        size={[0.135, 0.068, 0.036]}
                        color={beardPrimaryHex}
                        highlightColor={beardSecondaryHex}
                        texture={beardTexture}
                      />
                    )}
                  </group>
                )}

                {/* 23. RETRO 90s NU-METAL LONG BRAIDED GOATEE WITH BANDS */}
                {beardStyle === 'retro90s_nu_metal_braided_goatee' && (
                  <group position={[0, -0.22, 0.255]}>
                    <BeardVoxelBlock
                      position={[0, -0.02, 0]}
                      size={[0.13, 0.09, 0.045]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.18, 0.005]}
                      size={[0.055, 0.26, 0.048]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {[-0.10, -0.18, -0.26].map((by, idx) => (
                      <mesh key={idx} position={[0, by, 0.005]}>
                        <boxGeometry args={[0.065, 0.02, 0.056]} />
                        <meshLambertMaterial color={beardSecondaryHex} envMapIntensity={0} reflectivity={0} />
                      </mesh>
                    ))}
                  </group>
                )}

                {/* 24. RETRO 90s SKATER THIN CHIN STRAP */}
                {beardStyle === 'retro90s_skater_chin_strap_thin' && (
                  <BeardVoxelBlock
                    position={[0, -0.225, 0.135]}
                    size={[0.528, 0.048, 0.282]}
                    color={beardPrimaryHex}
                    highlightColor={beardSecondaryHex}
                    texture={beardTexture}
                  />
                )}

                {/* 25. RETRO 90s BRITPOP SCRUFF BEARD WITH BUSHY SIDEBURNS */}
                {beardStyle === 'retro90s_britpop_scruff_parka' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0.242, -0.06, 0.14]}
                      size={[0.055, 0.22, 0.18]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.242, -0.06, 0.14]}
                      size={[0.055, 0.22, 0.18]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.195, 0.138]}
                      size={[0.522, 0.14, 0.272]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 26. RETRO 90s BOYBAND SCULPTED LASER-LINE BEARD */}
                {beardStyle === 'retro90s_boyband_sculpted_line_beard' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.23, 0.14]}
                      size={[0.522, 0.036, 0.278]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.19, 0.258]}
                      size={[0.022, 0.09, 0.018]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0.082, -0.17, 0.256]}
                      size={[0.018, 0.11, 0.016]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.082, -0.17, 0.256]}
                      size={[0.018, 0.11, 0.016]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 27. RETRO 90s INDUSTRIAL SPIKED TWIN GOATEE */}
                {beardStyle === 'retro90s_industrial_spiked_twin_goatee' && (
                  <group position={[0, -0.24, 0.252]}>
                    {[-0.065, 0.065].map((sx, idx) => (
                      <group key={idx} position={[sx, -0.05, 0]} rotation={[0.15, 0, idx === 0 ? -0.08 : 0.08]}>
                        <BeardVoxelBlock
                          position={[0, 0, 0]}
                          size={[0.052, 0.16, 0.048]}
                          color={beardPrimaryHex}
                          highlightColor={beardSecondaryHex}
                          texture={beardTexture}
                        />
                        <mesh position={[0, -0.02, 0]}>
                          <boxGeometry args={[0.062, 0.024, 0.056]} />
                          <meshStandardMaterial color={beardSecondaryHex} metalness={0.9} roughness={0.2} />
                        </mesh>
                      </group>
                    ))}
                  </group>
                )}

                {/* 28. MODERN LUMBERJACK / GARIBALDI WIDE ROUNDED / VERDI ROUNDED BEARD */}
                {(beardStyle === 'modern_boxed_lumberjack_beard' ||
                  beardStyle === 'modern_garibaldi_wide_full_beard' ||
                  beardStyle === 'modern_verdi_rounded_beard_waxed') && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.19, 0.13]}
                      size={[
                        beardStyle === 'modern_garibaldi_wide_full_beard' ? 0.555 : 0.532,
                        0.17,
                        0.285,
                      ]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.30, 0.205]}
                      size={[
                        beardStyle === 'modern_garibaldi_wide_full_beard'
                          ? 0.48
                          : beardStyle === 'modern_verdi_rounded_beard_waxed'
                            ? 0.34
                            : 0.42,
                        beardStyle === 'modern_garibaldi_wide_full_beard' ? 0.18 : 0.15,
                        0.13,
                      ]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 29. MODERN DESIGNER STUBBLE / 80s ACTION HERO STUBBLE / BEARDSTACHE */}
                {(beardStyle === 'modern_designer_stubble' ||
                  beardStyle === 'retro80s_action_hero_heavy_stubble' ||
                  beardStyle === 'modern_chevron_stubble_beardstache') && (
                  <BeardVoxelBlock
                    position={[0, -0.185, 0.135]}
                    size={[0.514, 0.145, 0.262]}
                    color={beardPrimaryHex}
                    highlightColor={beardSecondaryHex}
                    texture={beardTexture}
                  />
                )}

                {/* 30. RETRO 90s GRUNGE ANCHOR GOATEE / CIRCLE BEARD / BALBO / ROYALE / PETITE */}
                {(beardStyle === 'retro90s_grunge_anchor_goatee' ||
                  beardStyle === 'modern_circle_beard_corporate' ||
                  beardStyle === 'modern_balbo_disconnected_beard' ||
                  beardStyle === 'modern_royale_imperial_chin_strip' ||
                  beardStyle === 'modern_handlebar_petite_goatee') && (
                  <group position={[0, -0.18, 0.255]}>
                    {(beardStyle === 'retro90s_grunge_anchor_goatee' ||
                      beardStyle === 'modern_circle_beard_corporate') && (
                      <>
                        <BeardVoxelBlock
                          position={[0.078, 0.025, 0]}
                          size={[0.024, 0.085, 0.018]}
                          color={beardPrimaryHex}
                          highlightColor={beardSecondaryHex}
                          texture={beardTexture}
                        />
                        <BeardVoxelBlock
                          position={[-0.078, 0.025, 0]}
                          size={[0.024, 0.085, 0.018]}
                          color={beardPrimaryHex}
                          highlightColor={beardSecondaryHex}
                          texture={beardTexture}
                        />
                      </>
                    )}
                    {beardStyle !== 'modern_handlebar_petite_goatee' && (
                      <BeardVoxelBlock
                        position={[0, 0.0, 0]}
                        size={[0.036, 0.075, 0.022]}
                        color={beardPrimaryHex}
                        highlightColor={beardSecondaryHex}
                        texture={beardTexture}
                      />
                    )}
                    {beardStyle !== 'modern_royale_imperial_chin_strip' && (
                      <BeardVoxelBlock
                        position={[0, -0.056, 0.004]}
                        size={[
                          beardStyle === 'modern_balbo_disconnected_beard'
                            ? 0.26
                            : beardStyle === 'modern_handlebar_petite_goatee'
                              ? 0.11
                              : 0.185,
                          0.072,
                          0.035,
                        ]}
                        color={beardPrimaryHex}
                        highlightColor={beardSecondaryHex}
                        texture={beardTexture}
                      />
                    )}
                  </group>
                )}

                {/* 31. MODERN FRENCH FORK SHORT SPLIT BEARD */}
                {beardStyle === 'modern_french_fork_short_beard' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.19, 0.135]}
                      size={[0.525, 0.15, 0.275]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0.075, -0.29, 0.23]}
                      size={[0.095, 0.12, 0.085]}
                      rotation={[0, 0, 0.12]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[-0.075, -0.29, 0.23]}
                      size={[0.095, 0.12, 0.085]}
                      rotation={[0, 0, -0.12]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}

                {/* 32. MODERN CYBER-GEOMETRIC BEARD WITH GLOWING / METALLIC TRIM */}
                {beardStyle === 'modern_klingon_cyber_geometric_beard' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.195, 0.14]}
                      size={[0.528, 0.155, 0.278]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.28, 0.24]}
                      size={[0.24, 0.12, 0.095]}
                      rotation={[0.25, 0, 0]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {/* Glowing / Metallic Cyber Trim Lines */}
                    <mesh position={[0, -0.125, 0.258]}>
                      <boxGeometry args={[0.38, 0.012, 0.015]} />
                      <meshStandardMaterial
                        color={beardSecondaryHex}
                        emissive={beardSecondaryHex}
                        emissiveIntensity={0.45}
                        metalness={0.8}
                        roughness={0.2}
                      />
                    </mesh>
                    <mesh position={[0, -0.33, 0.275]}>
                      <boxGeometry args={[0.18, 0.016, 0.025]} />
                      <meshStandardMaterial
                        color={beardSecondaryHex}
                        emissive={beardSecondaryHex}
                        emissiveIntensity={0.45}
                        metalness={0.8}
                        roughness={0.2}
                      />
                    </mesh>
                  </group>
                )}

                {/* 33. MODERN VIKING HIPSTER CHIN-BUN KNOT BEARD */}
                {beardStyle === 'modern_viking_hipster_bun_beard' && (
                  <group>
                    <BeardVoxelBlock
                      position={[0, -0.19, 0.135]}
                      size={[0.525, 0.16, 0.275]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    <BeardVoxelBlock
                      position={[0, -0.28, 0.22]}
                      size={[0.24, 0.12, 0.11]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                    {/* Elastic Tie Band + Chin Bun Knot */}
                    <mesh position={[0, -0.34, 0.23]}>
                      <boxGeometry args={[0.125, 0.024, 0.105]} />
                      <meshStandardMaterial color={beardSecondaryHex} metalness={0.6} roughness={0.3} />
                    </mesh>
                    <BeardVoxelBlock
                      position={[0, -0.39, 0.235]}
                      size={[0.145, 0.095, 0.12]}
                      color={beardPrimaryHex}
                      highlightColor={beardSecondaryHex}
                      texture={beardTexture}
                    />
                  </group>
                )}
              </group>
            </group>
          )}

          {/* =============================================================== */}
          {/* 3D SCULPTED HAIRSTYLES (53 Multi-Layered Styles across 4 Eras)  */}
          {/* =============================================================== */}
          <group name="character-hair-group">
            <HairPhysicsUniformsContext.Provider value={hairPhysicsContextValue}>
              <CharacterHairRenderer
                hairStyle={cfg.hairStyle}
                hairTexture={hairTexture}
                hairColorHex={cfg.hairColorHex}
                hairHighlightHex={cfg.hairHighlightHex}
                hairCardLengthScale={cfg.hairCardLengthScale ?? 1.0}
                hairCardWidthScale={cfg.hairCardWidthScale ?? 1.0}
                hairBackFlowRef={hairBackFlowRef}
              />
            </HairPhysicsUniformsContext.Provider>
          </group>

          {/* EQUIPPED 3D ARMOR HELMET */}
          {helmetDef && (
            <group name="equipped-3d-helmet">
              {/* Main Helmet Crown */}
              <mesh position={[0, 0.175, 0]} castShadow>
                <boxGeometry args={[0.55, 0.21, 0.55]} />
                <meshStandardMaterial
                  color={helmetDef.primaryColor}
                  metalness={helmetDef.metalness}
                  roughness={helmetDef.roughness}
                  emissive={helmetDef.glowColor ?? '#000000'}
                  emissiveIntensity={helmetDef.glowColor ? 0.16 : 0}
                />
              </mesh>
              {/* Forehead Brow Band */}
              <mesh position={[0, 0.085, 0.24]} castShadow>
                <boxGeometry args={[0.56, 0.055, 0.095]} />
                <meshStandardMaterial
                  color={helmetDef.trimColor}
                  metalness={helmetDef.metalness}
                  roughness={helmetDef.roughness}
                />
              </mesh>
              {/* Nasal Bridge Guard */}
              <mesh position={[0, 0.005, 0.275]} castShadow>
                <boxGeometry args={[0.055, 0.14, 0.032]} />
                <meshStandardMaterial
                  color={helmetDef.accentColor}
                  metalness={helmetDef.metalness}
                  roughness={helmetDef.roughness}
                />
              </mesh>
              {/* Central Crest Ridge */}
              <mesh position={[0, 0.295, -0.01]} castShadow>
                <boxGeometry args={[0.085, 0.055, 0.57]} />
                <meshStandardMaterial
                  color={helmetDef.accentColor}
                  metalness={helmetDef.metalness}
                  roughness={helmetDef.roughness}
                  emissive={helmetDef.glowColor ?? '#000000'}
                  emissiveIntensity={helmetDef.glowColor ? 0.25 : 0}
                />
              </mesh>
              {/* Side Cheek Plates */}
              <mesh position={[0.258, -0.035, -0.025]} castShadow>
                <boxGeometry args={[0.05, 0.24, 0.34]} />
                <meshStandardMaterial
                  color={helmetDef.primaryColor}
                  metalness={helmetDef.metalness}
                  roughness={helmetDef.roughness}
                />
              </mesh>
              <mesh position={[-0.258, -0.035, -0.025]} castShadow>
                <boxGeometry args={[0.05, 0.24, 0.34]} />
                <meshStandardMaterial
                  color={helmetDef.primaryColor}
                  metalness={helmetDef.metalness}
                  roughness={helmetDef.roughness}
                />
              </mesh>
              {/* Back Nape Guard */}
              <mesh position={[0, -0.045, -0.245]} castShadow>
                <boxGeometry args={[0.55, 0.31, 0.085]} />
                <meshStandardMaterial
                  color={helmetDef.trimColor}
                  metalness={helmetDef.metalness}
                  roughness={helmetDef.roughness}
                />
              </mesh>
            </group>
          )}
          </group>

        </group>

        {/* ================================================================= */}
        {/* 2. PARTES DE CIMA: CORPETE PIXEL ART + SEIOS COM FÍSICA REALISTA  */}
        {/* ================================================================= */}
        <group ref={chestRef}>
          {/* Base Shirt / Dress Bodice Shell */}
          {!hasCoat && (pixelBodiceMaterials || medievalTorsoMats) ? (
            <mesh
              position={[0, 0.045, 0]}
              geometry={geometries.shirtTorsoStandalone}
              material={(pixelBodiceMaterials || medievalTorsoMats)!}
              castShadow
              receiveShadow
            />
          ) : (
            <mesh
              position={[0, 0.045, 0]}
              geometry={hasCoat ? geometries.shirtTorsoWithCoat : geometries.shirtTorsoStandalone}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial
                map={medievalTorsoMats?.[4]?.map || shirtTexture}
                roughness={shirtMeta.fabricPattern === 'metal' || shirtMeta.fabricPattern === 'chainmail' ? 0.34 : 0.82}
                metalness={shirtMeta.fabricPattern === 'metal' || shirtMeta.fabricPattern === 'chainmail' ? 0.68 : 0.06}
              />
            </mesh>
          )}

          {/* 3D Shirt Collar / Neckline Detail (Omitted on custom feminine pixel-art & cartoon medieval necklines) */}
          {!pixelBodiceMaterials && !medievalTorsoMats && (
            <mesh position={[0, 0.365, 0.134]}>
              <boxGeometry args={[0.24, 0.045, 0.018]} />
              <meshStandardMaterial color={activeTopSecondary} roughness={0.75} />
            </mesh>
          )}

          {/* Off-shoulder ruffled pixel neckline collar */}
          {!hasCoat && activeOutfitSpec?.neckline === 'off_shoulder' && (
            <mesh position={[0, 0.175, 0.132]} castShadow>
              <boxGeometry args={[0.506, 0.042, 0.018]} />
              <meshStandardMaterial color={activeTopSecondary} roughness={0.62} />
            </mesh>
          )}

          {/* Thin Straps on Gala Strappy Dresses */}
          {!hasCoat && dressSleeveStyle === 'straps' && (
            <group>
              <mesh position={[0.145, 0.285, 0]}>
                <boxGeometry args={[0.032, 0.19, 0.264]} />
                <meshStandardMaterial color={activeTopPrimary} roughness={0.55} />
              </mesh>
              <mesh position={[-0.145, 0.285, 0]}>
                <boxGeometry args={[0.032, 0.19, 0.264]} />
                <meshStandardMaterial color={activeTopPrimary} roughness={0.55} />
              </mesh>
            </group>
          )}

          {/* Royal Jewel Brooch at Bodice Center */}
          {!hasCoat && activeDressMeta?.hasBrooch && (
            <group position={[0, 0.14, 0.136 + bustForwardShift * 0.55]}>
              <mesh castShadow>
                <boxGeometry args={[0.056, 0.056, 0.018]} />
                <meshStandardMaterial color="#facc15" metalness={0.86} roughness={0.2} />
              </mesh>
              <mesh position={[0, 0, 0.009]}>
                <boxGeometry args={[0.032, 0.032, 0.01]} />
                <meshStandardMaterial color={activeTopSecondary} metalness={0.45} roughness={0.18} />
              </mesh>
            </group>
          )}

          {/* Contoured 3D Female Bust / Breasts with Realistic Spring Bounce & Sway Physics */}
          {hasBust && (
            <group>
              {[1, -1].map((side) => (
                <group
                  key={side}
                  ref={side === 1 ? leftBustRef : rightBustRef}
                  position={[side * 0.116, bustY, 0.125 + bustDepth * 0.14]}
                >
                  {/* Main Bust Cup */}
                  <mesh
                    position={[0, 0, bustDepth * 0.21]}
                    rotation={[0.09, side * 0.06, 0]}
                    castShadow
                    receiveShadow
                  >
                    <boxGeometry args={[bustCupW, bustCupH, bustDepth * 0.96]} />
                    <meshStandardMaterial
                      map={pixelBustTexture || shirtTexture}
                      roughness={
                        pixelBustTexture
                          ? 0.58
                          : shirtMeta.fabricPattern === 'metal' || shirtMeta.fabricPattern === 'chainmail'
                          ? 0.38
                          : 0.84
                      }
                      metalness={
                        !pixelBustTexture &&
                        (shirtMeta.fabricPattern === 'metal' || shirtMeta.fabricPattern === 'chainmail')
                          ? 0.65
                          : 0.05
                      }
                    />
                  </mesh>
                  {/* Upper Décolleté Slope Bevel (Exposed Skin for Low-Cut Dresses!) */}
                  <mesh
                    position={[-side * 0.002, bustCupH * 0.43, bustDepth * 0.02]}
                    rotation={[-0.44, 0, 0]}
                    castShadow
                  >
                    <boxGeometry args={[bustCupW * 0.94, 0.068, Math.max(0.032, bustDepth * 0.56)]} />
                    <meshStandardMaterial
                      map={
                        !hasCoat && isLowCutNeckline
                          ? skinTextures.limbTexture
                          : pixelBustTexture || shirtTexture
                      }
                      roughness={0.72}
                    />
                  </mesh>
                  {/* Under-Bust Contour Support Shadow */}
                  <mesh
                    position={[-side * 0.002, -bustCupH * 0.42, bustDepth * 0.08]}
                    rotation={[0.32, 0, 0]}
                  >
                    <boxGeometry args={[bustCupW * 0.92, 0.042, Math.max(0.032, bustDepth * 0.58)]} />
                    <meshStandardMaterial
                      map={pixelBustTexture || shirtTexture}
                      color="#d4d4d8"
                      roughness={0.84}
                    />
                  </mesh>
                </group>
              ))}
              {/* Contiguous Sternum / Cleavage Bridge */}
              <mesh position={[0, bustY + 0.005, 0.125 + bustDepth * 0.15]}>
                <boxGeometry args={[0.088, bustCupH * 0.72, Math.max(0.025, bustDepth * 0.50)]} />
                <meshStandardMaterial
                  map={
                    !hasCoat && isLowCutNeckline
                      ? skinTextures.limbTexture
                      : pixelBustTexture || shirtTexture
                  }
                  color={!hasCoat && isLowCutNeckline ? '#f5d0c5' : '#e4e4e7'}
                  roughness={0.82}
                />
              </mesh>
            </group>
          )}

          {/* Medieval Tavern Corset Cinch */}
          {!hasDress && cfg.shirtStyle === 'medieval_tavern_corset_blouse' && !hasCoat && (
            <mesh position={[0, -0.15, 0]} castShadow>
              <boxGeometry args={[0.514, 0.30, 0.268]} />
              <meshStandardMaterial color={cfg.shirtSecondaryHex} roughness={0.62} />
            </mesh>
          )}

          {/* Pixel-Art Waist Sash / Corset Ribbon */}
          {!hasCoat && (hasDress || cfg.shirtStyle === 'medieval_princess_bodice' || cfg.shirtStyle === 'modern_fitted_blouse' || cfg.shirtStyle === 'fem_noble_velvet_bodice') && (
            <mesh position={[0, -0.258, 0]}>
              <boxGeometry args={[0.508, 0.056, 0.266]} />
              <meshStandardMaterial color={activeTopSecondary} roughness={0.52} />
            </mesh>
          )}

          {/* 3D Sculpted Fur Shoulder Collar Trim on Viking Fur Tunic */}
          {!hasDress && !hasCoat && cfg.shirtStyle === 'med_viking_fur_tunic' && (
            <mesh position={[0, 0.355, -0.005]} castShadow>
              <boxGeometry args={[0.56, 0.085, 0.30]} />
              <meshStandardMaterial color={cfg.shirtSecondaryHex} roughness={0.92} />
            </mesh>
          )}

        {/* LAYERED COAT / JACKET WORN OVER THE SHIRT */}
        {hasCoat && (
          <group>
            {/* Outer Coat Back, Shoulders & Sides (Open Front so Inner Shirt is visible!) */}
            <mesh
              position={[0, 0.005, 0]}
              geometry={geometries.coatBackAndSides}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial
                map={coatTexture}
                roughness={coatMeta.fabricPattern === 'leather' || coatMeta.fabricPattern === 'windbreaker' ? 0.48 : 0.82}
              />
            </mesh>

            {/* Left & Right Open Coat Front Panels */}
            <mesh
              position={[0.185, 0.005, 0.138 + bustForwardShift * 0.92]}
              geometry={geometries.coatFrontPanel}
              castShadow
            >
              <meshStandardMaterial map={coatTexture} roughness={0.75} />
            </mesh>
            <mesh
              position={[-0.185, 0.005, 0.138 + bustForwardShift * 0.92]}
              geometry={geometries.coatFrontPanel}
              castShadow
            >
              <meshStandardMaterial map={coatTexture} roughness={0.75} />
            </mesh>

            {/* 3D Angled Coat Lapels / Collar */}
            <mesh
              position={[0.115, 0.16, 0.152 + bustForwardShift * 0.92]}
              rotation={[0, 0, 0.22]}
              geometry={geometries.coatLapel}
              castShadow
            >
              <meshStandardMaterial color={cfg.coatSecondaryHex} roughness={0.7} />
            </mesh>
            <mesh
              position={[-0.115, 0.16, 0.152 + bustForwardShift * 0.92]}
              rotation={[0, 0, -0.22]}
              geometry={geometries.coatLapel}
              castShadow
            >
              <meshStandardMaterial color={cfg.coatSecondaryHex} roughness={0.7} />
            </mesh>

            {/* Fur Shoulder Mantle for Medieval Royal Ermine & Nordic Fur Mantles */}
            {(cfg.coatStyle === 'med_coat_royal_ermine' ||
              cfg.coatStyle === 'med_coat_nordic_fur') && (
              <mesh position={[0, 0.36, -0.01]} castShadow>
                <boxGeometry args={[0.60, 0.11, 0.34]} />
                <meshStandardMaterial color={cfg.coatSecondaryHex} roughness={0.95} />
              </mesh>
            )}

            {/* Paladin Plate Sculpted Shoulder Pauldrons */}
            {cfg.coatStyle === 'med_coat_paladin_pauldrons' && (
              <>
                <mesh position={[0.32, 0.36, 0]} rotation={[0, 0, -0.18]} castShadow>
                  <boxGeometry args={[0.22, 0.12, 0.33]} />
                  <meshStandardMaterial
                    color={cfg.coatSecondaryHex}
                    metalness={0.82}
                    roughness={0.24}
                  />
                </mesh>
                <mesh position={[-0.32, 0.36, 0]} rotation={[0, 0, 0.18]} castShadow>
                  <boxGeometry args={[0.22, 0.12, 0.33]} />
                  <meshStandardMaterial
                    color={cfg.coatSecondaryHex}
                    metalness={0.82}
                    roughness={0.24}
                  />
                </mesh>
              </>
            )}

            {/* Medieval Coat / Cloak / Brigandine Lower Flowing Tail */}
            {(cfg.coatStyle === 'med_coat_royal_ermine' ||
              cfg.coatStyle === 'med_coat_nordic_fur' ||
              cfg.coatStyle === 'med_coat_brigandine_long' ||
              cfg.coatStyle === 'med_coat_ranger_cloak') && (
              <group ref={coatTailRef} position={[0, -0.36, -0.138]}>
                <mesh position={[0, -0.16, 0]} geometry={geometries.coatTailFlap} castShadow>
                  <meshStandardMaterial map={coatTailTexture} roughness={0.8} />
                </mesh>
              </group>
            )}
          </group>
        )}

        {/* TORSO ACCESSORIES (Cape, Amulet, Crossbody Bag, Belt Scabbard, Walkman) */}
        {cfg.accessories.includes('medieval_traveler_cape') && (
          <group ref={capePivotRef} position={[0, 0.36, -0.15]}>
            <mesh position={[0, -0.44, -0.02]} castShadow>
              <boxGeometry args={[0.58, 0.92, 0.032]} />
              <meshStandardMaterial color={cfg.accessoryColorHex} roughness={0.86} />
            </mesh>
          </group>
        )}

        {cfg.accessories.includes('ancient_gold_amulet') && (
          <mesh position={[0, 0.25, 0.148 + bustForwardShift * 0.55]} castShadow>
            <boxGeometry args={[0.32, 0.09, 0.025]} />
            <meshStandardMaterial color="#eab308" metalness={0.85} roughness={0.22} />
          </mesh>
        )}

        {cfg.accessories.includes('modern_crossbody_bag') && (
          <group>
            <mesh position={[0, 0.02, 0.152 + bustForwardShift]} rotation={[0, 0, 0.62]}>
              <boxGeometry args={[0.055, 0.78, 0.022]} />
              <meshStandardMaterial color="#18181b" roughness={0.7} />
            </mesh>
            <mesh position={[-0.12, -0.12, 0.165 + bustForwardShift * 0.4]} castShadow>
              <boxGeometry args={[0.19, 0.14, 0.065]} />
              <meshStandardMaterial color={cfg.accessoryColorHex} roughness={0.55} />
            </mesh>
          </group>
        )}

        {cfg.accessories.includes('retro80s_walkman_belt') && (
          <mesh position={[0.265, -0.32, 0.04]} castShadow>
            <boxGeometry args={[0.065, 0.13, 0.095]} />
            <meshStandardMaterial color="#2563eb" metalness={0.4} roughness={0.4} />
          </mesh>
        )}

        {cfg.accessories.includes('medieval_sword_scabbard') && (
          <group position={[0.28, -0.36, -0.02]} rotation={[0.48, 0, 0.12]}>
            <mesh position={[0, -0.18, 0]} castShadow>
              <boxGeometry args={[0.045, 0.56, 0.08]} />
              <meshStandardMaterial color="#451a03" roughness={0.7} />
            </mesh>
            <mesh position={[0, 0.12, 0]} castShadow>
              <boxGeometry args={[0.04, 0.04, 0.18]} />
              <meshStandardMaterial color="#eab308" metalness={0.85} roughness={0.25} />
            </mesh>
          </group>
        )}

        {/* MEDIEVAL ARCHER QUIVER WITH 3D ARROWS (suppressed when gameplay Leather Quiver is equipped) */}
        {!hasGameplayQuiver && cfg.accessories.includes('medieval_archer_quiver') && (
          <group position={[-0.12, 0.08, -0.18]} rotation={[0, 0, -0.35]}>
            <mesh position={[0, 0, 0]} castShadow>
              <boxGeometry args={[0.14, 0.52, 0.12]} />
              <meshStandardMaterial color="#5c2d16" roughness={0.75} />
            </mesh>
            {[-0.03, 0.0, 0.03].map((ax, idx) => (
              <group key={idx} position={[ax, 0.30, 0]}>
                <mesh>
                  <boxGeometry args={[0.018, 0.18, 0.018]} />
                  <meshStandardMaterial color="#d6d3d1" />
                </mesh>
                <mesh position={[0, 0.08, 0]}>
                  <boxGeometry args={[0.042, 0.06, 0.012]} />
                  <meshStandardMaterial color={cfg.accessoryColorHex} />
                </mesh>
              </group>
            ))}
          </group>
        )}

        {/* MEDIEVAL HERALDIC HEATER SHIELD ON BACK */}
        {cfg.accessories.includes('medieval_heater_shield_back') && (
          <group position={[0, 0.04, -0.19]} rotation={[0, 0, 0.12]}>
            <mesh castShadow>
              <boxGeometry args={[0.46, 0.58, 0.045]} />
              <meshStandardMaterial color={cfg.accessoryColorHex} roughness={0.5} />
            </mesh>
            <mesh position={[0, 0, -0.026]}>
              <boxGeometry args={[0.38, 0.48, 0.012]} />
              <meshStandardMaterial color="#eab308" metalness={0.85} roughness={0.25} />
            </mesh>
          </group>
        )}

        {/* MEDIEVAL ALCHEMIST GLOWING POTION BELT */}
        {cfg.accessories.includes('medieval_alchemist_potion_belt') && (
          <group position={[0, -0.33, 0]}>
            {[
              { x: -0.18, z: 0.15, col: '#ef4444' },
              { x: -0.09, z: 0.155, col: '#10b981' },
              { x: 0.16, z: 0.15, col: '#38bdf8' },
            ].map((p, idx) => (
              <group key={idx} position={[p.x, 0, p.z]}>
                <mesh castShadow>
                  <boxGeometry args={[0.055, 0.085, 0.055]} />
                  <meshBasicMaterial color={p.col} />
                </mesh>
                <mesh position={[0, 0.05, 0]}>
                  <boxGeometry args={[0.032, 0.025, 0.032]} />
                  <meshStandardMaterial color="#a16207" />
                </mesh>
              </group>
            ))}
          </group>
        )}

        {/* ANCIENT WINGED SCARAB PECTORAL */}
        {cfg.accessories.includes('ancient_scarab_pectoral') && (
          <group position={[0, 0.22, 0.152 + bustForwardShift * 0.6]}>
            <mesh castShadow>
              <boxGeometry args={[0.09, 0.11, 0.025]} />
              <meshStandardMaterial color="#0284c7" metalness={0.6} roughness={0.25} />
            </mesh>
            <mesh position={[0.13, 0.02, -0.004]} rotation={[0, 0, 0.15]} castShadow>
              <boxGeometry args={[0.18, 0.065, 0.018]} />
              <meshStandardMaterial color="#eab308" metalness={0.9} roughness={0.2} />
            </mesh>
            <mesh position={[-0.13, 0.02, -0.004]} rotation={[0, 0, -0.15]} castShadow>
              <boxGeometry args={[0.18, 0.065, 0.018]} />
              <meshStandardMaterial color="#eab308" metalness={0.9} roughness={0.2} />
            </mesh>
          </group>
        )}

        {/* ANCIENT PHILOSOPHER SCROLL AT WAIST */}
        {cfg.accessories.includes('ancient_philosopher_scroll') && (
          <group position={[-0.275, -0.32, 0.04]} rotation={[0.3, 0, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.065, 0.24, 0.065]} />
              <meshStandardMaterial color="#fef3c7" roughness={0.8} />
            </mesh>
            <mesh>
              <boxGeometry args={[0.072, 0.035, 0.072]} />
              <meshStandardMaterial color="#dc2626" roughness={0.6} />
            </mesh>
          </group>
        )}

        {/* RETRO 80s STEREO BOOMBOX ON BACK */}
        {cfg.accessories.includes('retro80s_boombox_backpack') && (
          <group position={[0, 0.08, -0.22]}>
            <mesh castShadow>
              <boxGeometry args={[0.56, 0.30, 0.15]} />
              <meshStandardMaterial color="#3f3f46" metalness={0.65} roughness={0.35} />
            </mesh>
            {/* Left & Right Chrome Woofers */}
            <mesh position={[0.17, -0.02, -0.08]}>
              <boxGeometry args={[0.15, 0.15, 0.02]} />
              <meshStandardMaterial color="#18181b" metalness={0.8} roughness={0.2} />
            </mesh>
            <mesh position={[-0.17, -0.02, -0.08]}>
              <boxGeometry args={[0.15, 0.15, 0.02]} />
              <meshStandardMaterial color="#18181b" metalness={0.8} roughness={0.2} />
            </mesh>
            {/* Cassette Deck Center */}
            <mesh position={[0, -0.01, -0.08]}>
              <boxGeometry args={[0.14, 0.09, 0.02]} />
              <meshStandardMaterial color={cfg.accessoryColorHex} />
            </mesh>
          </group>
        )}

        {/* RETRO 80s/90s NEON FANNY PACK */}
        {cfg.accessories.includes('retro80s_fanny_pack_neon') && (
          <mesh position={[0, -0.33, 0.165]} castShadow>
            <boxGeometry args={[0.26, 0.11, 0.08]} />
            <meshStandardMaterial color={cfg.accessoryColorHex} roughness={0.5} />
          </mesh>
        )}

        {/* RETRO 90s SKATEBOARD STRAPPED TO BACK */}
        {cfg.accessories.includes('retro90s_skateboard_back') && (
          <group position={[0, 0.02, -0.19]} rotation={[0, 0, 0.28]}>
            <mesh castShadow>
              <boxGeometry args={[0.22, 0.78, 0.028]} />
              <meshStandardMaterial color={cfg.accessoryColorHex} roughness={0.6} />
            </mesh>
            {/* Trucks & 4 Wheels */}
            {[-0.22, 0.22].map((ty, idx) => (
              <group key={idx} position={[0, ty, -0.035]}>
                <mesh>
                  <boxGeometry args={[0.18, 0.035, 0.035]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.25} />
                </mesh>
                <mesh position={[0.09, 0, -0.01]}>
                  <boxGeometry args={[0.04, 0.055, 0.055]} />
                  <meshStandardMaterial color="#facc15" />
                </mesh>
                <mesh position={[-0.09, 0, -0.01]}>
                  <boxGeometry args={[0.04, 0.055, 0.055]} />
                  <meshStandardMaterial color="#facc15" />
                </mesh>
              </group>
            ))}
          </group>
        )}

        {/* MODERN EXPLORER 3D BACKPACK */}
        {cfg.accessories.includes('modern_explorer_backpack') && (
          <group position={[0, 0.02, -0.22]}>
            <mesh castShadow>
              <boxGeometry args={[0.42, 0.52, 0.18]} />
              <meshStandardMaterial color={cfg.accessoryColorHex} roughness={0.75} />
            </mesh>
            <mesh position={[0, -0.08, -0.11]} castShadow>
              <boxGeometry args={[0.32, 0.26, 0.06]} />
              <meshStandardMaterial color="#27272a" roughness={0.8} />
            </mesh>
            {/* Top Bedroll */}
            <mesh position={[0, 0.30, -0.02]} castShadow>
              <boxGeometry args={[0.46, 0.11, 0.11]} />
              <meshStandardMaterial color="#d97706" roughness={0.85} />
            </mesh>
          </group>
        )}

        {/* MODERN GUITAR ON BACK */}
        {cfg.accessories.includes('modern_guitar_case_back') && (
          <group position={[0.04, 0.06, -0.20]} rotation={[0, 0, -0.35]}>
            {/* Guitar Body */}
            <mesh position={[0, -0.18, 0]} castShadow>
              <boxGeometry args={[0.34, 0.42, 0.09]} />
              <meshStandardMaterial color={cfg.accessoryColorHex} roughness={0.4} />
            </mesh>
            {/* Soundhole / Pickguard */}
            <mesh position={[0, -0.14, -0.048]}>
              <boxGeometry args={[0.11, 0.11, 0.01]} />
              <meshBasicMaterial color="#09090b" />
            </mesh>
            {/* Guitar Neck & Headstock */}
            <mesh position={[0, 0.24, 0]} castShadow>
              <boxGeometry args={[0.065, 0.48, 0.035]} />
              <meshStandardMaterial color="#451a03" roughness={0.6} />
            </mesh>
          </group>
        )}

        {/* MEDIEVAL GLOWING LANTERN AT BELT */}
        {cfg.accessories.includes('medieval_lantern_hip') && (
          <group position={[-0.28, -0.36, 0.08]}>
            <mesh position={[0, 0.06, 0]}>
              <boxGeometry args={[0.10, 0.025, 0.10]} />
              <meshStandardMaterial color="#27272a" metalness={0.8} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0, 0]} castShadow>
              <boxGeometry args={[0.082, 0.11, 0.082]} />
              <meshBasicMaterial color="#fbbf24" />
            </mesh>
            <mesh position={[0, -0.06, 0]}>
              <boxGeometry args={[0.10, 0.025, 0.10]} />
              <meshStandardMaterial color="#27272a" metalness={0.8} roughness={0.3} />
            </mesh>
          </group>
        )}

        {/* MEDIEVAL SPELLBOOK / GRIMOIRE TOME AT HIP */}
        {cfg.accessories.includes('medieval_spellbook_tome_hip') && (
          <group position={[0.275, -0.34, 0.06]} rotation={[0.15, 0, -0.18]}>
            <mesh castShadow>
              <boxGeometry args={[0.065, 0.22, 0.17]} />
              <meshStandardMaterial color="#581c87" roughness={0.6} />
            </mesh>
            <mesh position={[0.005, 0, 0]}>
              <boxGeometry args={[0.052, 0.20, 0.155]} />
              <meshStandardMaterial color="#fef3c7" roughness={0.85} />
            </mesh>
            <mesh position={[-0.035, 0, 0]}>
              <boxGeometry args={[0.015, 0.08, 0.08]} />
              <meshStandardMaterial color="#facc15" metalness={0.9} roughness={0.2} />
            </mesh>
          </group>
        )}

        {/* ANCIENT APOLLO GOLDEN LYRE ON BACK */}
        {cfg.accessories.includes('ancient_lyre_instrument_back') && (
          <group position={[0, 0.06, -0.19]}>
            <mesh position={[0, -0.12, 0]} castShadow>
              <boxGeometry args={[0.28, 0.14, 0.05]} />
              <meshStandardMaterial color="#eab308" metalness={0.88} roughness={0.22} />
            </mesh>
            <mesh position={[0.12, 0.06, 0]} castShadow>
              <boxGeometry args={[0.045, 0.26, 0.045]} />
              <meshStandardMaterial color="#eab308" metalness={0.88} roughness={0.22} />
            </mesh>
            <mesh position={[-0.12, 0.06, 0]} castShadow>
              <boxGeometry args={[0.045, 0.26, 0.045]} />
              <meshStandardMaterial color="#eab308" metalness={0.88} roughness={0.22} />
            </mesh>
            <mesh position={[0, 0.18, 0]}>
              <boxGeometry args={[0.30, 0.035, 0.045]} />
              <meshStandardMaterial color="#eab308" metalness={0.88} roughness={0.22} />
            </mesh>
          </group>
        )}

        {/* RETRO 80s SYNTHWAVE KEYTAR ON BACK */}
        {cfg.accessories.includes('retro80s_keytar_synth_back') && (
          <group position={[0, 0.04, -0.20]} rotation={[0, 0, 0.42]}>
            <mesh position={[0, -0.08, 0]} castShadow>
              <boxGeometry args={[0.24, 0.46, 0.065]} />
              <meshStandardMaterial color={cfg.accessoryColorHex} roughness={0.35} />
            </mesh>
            {/* Piano Keys Strip */}
            <mesh position={[0.04, -0.08, -0.036]}>
              <boxGeometry args={[0.10, 0.36, 0.015]} />
              <meshBasicMaterial color="#f8fafc" />
            </mesh>
            {/* Synth Neck */}
            <mesh position={[0, 0.26, 0]} castShadow>
              <boxGeometry args={[0.075, 0.26, 0.045]} />
              <meshStandardMaterial color="#18181b" roughness={0.5} />
            </mesh>
          </group>
        )}

        {/* RETRO 90s PORTABLE CD PLAYER DISCMAN */}
        {cfg.accessories.includes('retro90s_portable_cd_discman') && (
          <mesh position={[-0.265, -0.33, 0.05]} rotation={[0, 0, 0.2]} castShadow>
            <boxGeometry args={[0.055, 0.15, 0.15]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.25} />
          </mesh>
        )}

        {/* MEDIEVAL PAULDRON FALCON OR MODERN TACTICAL HOLOGRAPHIC DRONE AT SHOULDER */}
        {(cfg.accessories.includes('modern_drone_companion_shoulder') ||
          cfg.accessories.includes('medieval_pauldron_falcon')) && (
          <group position={[0.38, 0.52, -0.04]}>
            <mesh castShadow>
              <boxGeometry args={[0.16, 0.075, 0.16]} />
              <meshStandardMaterial color="#18181b" metalness={0.7} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0, 0.084]}>
              <boxGeometry args={[0.08, 0.04, 0.012]} />
              <meshBasicMaterial color={cfg.accessoryColorHex} />
            </mesh>
            <mesh position={[0.11, 0.03, 0]}>
              <boxGeometry args={[0.09, 0.015, 0.09]} />
              <meshBasicMaterial color="#38bdf8" />
            </mesh>
            <mesh position={[-0.11, 0.03, 0]}>
              <boxGeometry args={[0.09, 0.015, 0.09]} />
              <meshBasicMaterial color="#38bdf8" />
            </mesh>
          </group>
        )}

        {/* MODERN TACTICAL HOLSTER AT THIGH/HIP */}
        {cfg.accessories.includes('modern_tactical_holster_thigh') && (
          <group>
            <mesh position={[0, 0.02, 0.152]} rotation={[0, 0, -0.58]}>
              <boxGeometry args={[0.05, 0.82, 0.02]} />
              <meshStandardMaterial color="#27272a" roughness={0.7} />
            </mesh>
            <mesh position={[0.26, -0.28, -0.02]} castShadow>
              <boxGeometry args={[0.11, 0.24, 0.28]} />
              <meshStandardMaterial color={cfg.accessoryColorHex} roughness={0.65} />
            </mesh>
          </group>
        )}

        {/* PHYSICAL LEATHER TOOL HOLSTERS, QUIVER & WEAPON MOUNTS */}
        <BodyToolHolsters
          equippedTools={activeEquippedTools}
          equippedHolsters={activeEquippedHolsters}
          equippedArmor={activeEquippedArmor}
          quiverArrowCount={resolvedQuiverArrowCount}
          selectedBlock={props.selectedBlock}
          swordDrawRef={swordInScabbardRef}
          scabbardPivotRef={scabbardPivotRef}
          pickaxeDrawRef={pickaxeInHolsterRef}
          pickaxeHolsterPivotRef={pickaxeHolsterPivotRef}
          axeDrawRef={axeInHolsterRef}
          axeHolsterPivotRef={axeHolsterPivotRef}
          shovelDrawRef={shovelInHolsterRef}
          shovelHolsterPivotRef={shovelHolsterPivotRef}
          bowInQuiverRef={bowInQuiverRef}
        />

        {/* EQUIPPED 3D ARMOR CHESTPLATE (TORSO CUIRASS) */}
        {chestplateDef && (
          <group name="equipped-3d-chestplate">
            <mesh position={[0, 0.045, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.54, 0.66, 0.292]} />
              <meshStandardMaterial
                color={chestplateDef.primaryColor}
                metalness={chestplateDef.metalness}
                roughness={chestplateDef.roughness}
                emissive={chestplateDef.glowColor ?? '#000000'}
                emissiveIntensity={chestplateDef.glowColor ? 0.14 : 0}
              />
            </mesh>
            {/* Front Sternum Crest */}
            <mesh position={[0, 0.145, 0.148]} castShadow>
              <boxGeometry args={[0.175, 0.26, 0.03]} />
              <meshStandardMaterial
                color={chestplateDef.accentColor}
                metalness={chestplateDef.metalness}
                roughness={chestplateDef.roughness}
                emissive={chestplateDef.glowColor ?? '#000000'}
                emissiveIntensity={chestplateDef.glowColor ? 0.24 : 0}
              />
            </mesh>
            {/* Collar Gorget Trim */}
            <mesh position={[0, 0.365, 0.01]} castShadow>
              <boxGeometry args={[0.38, 0.048, 0.298]} />
              <meshStandardMaterial
                color={chestplateDef.trimColor}
                metalness={chestplateDef.metalness}
                roughness={chestplateDef.roughness}
              />
            </mesh>
            {/* Armored Waist Belt */}
            <mesh position={[0, -0.245, 0]} castShadow>
              <boxGeometry args={[0.556, 0.088, 0.308]} />
              <meshStandardMaterial
                color={chestplateDef.trimColor}
                metalness={chestplateDef.metalness}
                roughness={chestplateDef.roughness}
              />
            </mesh>
            {/* Back Spine Plate */}
            <mesh position={[0, 0.075, -0.148]} castShadow>
              <boxGeometry args={[0.36, 0.44, 0.026]} />
              <meshStandardMaterial
                color={chestplateDef.accentColor}
                metalness={chestplateDef.metalness}
                roughness={chestplateDef.roughness}
              />
            </mesh>
          </group>
        )}
        </group>

        {/* ================================================================= */}
        {/* LEFT ARM (Square Shoulder Seated Flush in Torso + Articulated Elbow) */}
        {/* ================================================================= */}
        <group ref={leftArmRef} position={[0.338, 0.345, 0]}>
          {/* Upper Arm Mesh */}
          <mesh position={[0, -0.1575, 0]} geometry={geometries.armUpperSkin} castShadow receiveShadow>
            <meshStandardMaterial map={skinTextures.limbTexture} roughness={0.8} />
          </mesh>
          {/* Base Shirt / Dress Sleeve (Upper) */}
          {(!hasCoat || isSleevelessCoat) && !isBareShoulderTop && (
            <>
              {isPuffShortSleeveTop ? (
                <group>
                  <mesh position={[0, -0.065, 0]} castShadow>
                    <boxGeometry args={[0.305, 0.20, 0.305]} />
                    <meshStandardMaterial
                      map={pixelSkirtMainTex || shirtTexture}
                      color={dressSleeveStyle === 'puff_short' && activeDressMeta?.id === 'dress_campones_tavern_apron' ? '#fef3c7' : '#ffffff'}
                      roughness={0.72}
                    />
                  </mesh>
                  <mesh position={[0, -0.165, 0]}>
                    <boxGeometry args={[0.262, 0.03, 0.262]} />
                    <meshStandardMaterial color={activeTopSecondary} roughness={0.6} />
                  </mesh>
                </group>
              ) : (
                <mesh
                  position={[0, -0.1575, 0]}
                  geometry={geometries.shirtSleeveUpper}
                  castShadow
                >
                  <meshStandardMaterial
                    map={pixelSkirtMainTex && hasDress ? pixelSkirtMainTex : medievalSleeveUpperTex || shirtTexture}
                    roughness={shirtMeta.fabricPattern === 'metal' || shirtMeta.fabricPattern === 'chainmail' ? 0.34 : 0.78}
                    metalness={shirtMeta.fabricPattern === 'metal' || shirtMeta.fabricPattern === 'chainmail' ? 0.65 : 0.05}
                    polygonOffset
                    polygonOffsetFactor={-1}
                    polygonOffsetUnits={-1}
                  />
                </mesh>
              )}
            </>
          )}
          {/* Off-shoulder draped puff cuff below bare shoulder */}
          {(!hasCoat || isSleevelessCoat) && dressSleeveStyle === 'off_shoulder_puff' && (
            <group position={[0, -0.19, 0]}>
              <mesh castShadow>
                <boxGeometry args={[0.288, 0.145, 0.288]} />
                <meshStandardMaterial map={pixelSkirtMainTex || shirtTexture} roughness={0.68} />
              </mesh>
              <mesh position={[0, -0.075, 0]}>
                <boxGeometry args={[0.26, 0.025, 0.26]} />
                <meshStandardMaterial color={activeTopSecondary} roughness={0.55} />
              </mesh>
            </group>
          )}
          {/* Outer Coat Sleeve (Upper) */}
          {hasCoat && !isSleevelessCoat && (
            <mesh position={[0, -0.1575, 0]} geometry={geometries.coatSleeveUpper} castShadow>
              <meshStandardMaterial
                map={coatSleeveTexture}
                roughness={0.72}
                polygonOffset
                polygonOffsetFactor={-2}
                polygonOffsetUnits={-2}
              />
            </mesh>
          )}
          {/* EQUIPPED 3D CHESTPLATE LEFT SHOULDER PAULDRON */}
          {chestplateDef && (
            <group position={[0, -0.075, 0]}>
              <mesh castShadow>
                <boxGeometry args={[0.296, 0.21, 0.296]} />
                <meshStandardMaterial
                  color={chestplateDef.primaryColor}
                  metalness={chestplateDef.metalness}
                  roughness={chestplateDef.roughness}
                  emissive={chestplateDef.glowColor ?? '#000000'}
                  emissiveIntensity={chestplateDef.glowColor ? 0.14 : 0}
                />
              </mesh>
              <mesh position={[0, -0.095, 0]}>
                <boxGeometry args={[0.308, 0.036, 0.308]} />
                <meshStandardMaterial
                  color={chestplateDef.accentColor}
                  metalness={chestplateDef.metalness}
                  roughness={chestplateDef.roughness}
                />
              </mesh>
            </group>
          )}

          {/* Left Forearm Group (Elbow Pivot at y = -0.345) */}
          <group ref={leftForearmRef} position={[0, -0.345, 0]}>
            {/* Flexible Elbow Joint Ligament (Rotates smoothly on X axis, preventing hollow gaps) */}
            <mesh rotation={[0, 0, Math.PI / 2]} geometry={geometries.jointElbowCylinder} castShadow receiveShadow>
              <meshStandardMaterial
                map={hasCoat && !isSleevelessCoat ? coatSleeveTexture : isLongSleeveShirt ? medievalSleeveLowerTex || shirtTexture : skinTextures.limbTexture}
                roughness={0.78}
              />
            </mesh>
            <mesh position={[0, -0.1875, 0]} geometry={geometries.armLowerSkin} castShadow receiveShadow>
              <meshStandardMaterial map={skinTextures.limbTexture} roughness={0.8} />
            </mesh>
            {(!hasCoat || isSleevelessCoat) && isLongSleeveShirt && (
              <>
                <mesh
                  position={[0, -0.1875, 0]}
                  geometry={geometries.shirtSleeveLower}
                  castShadow
                >
                  <meshStandardMaterial
                    map={pixelSkirtMainTex && isBellNobleSleeveTop ? pixelSkirtMainTex : medievalSleeveLowerTex || shirtTexture}
                    roughness={shirtMeta.fabricPattern === 'metal' || shirtMeta.fabricPattern === 'chainmail' ? 0.34 : 0.78}
                    metalness={shirtMeta.fabricPattern === 'metal' || shirtMeta.fabricPattern === 'chainmail' ? 0.65 : 0.05}
                    polygonOffset
                    polygonOffsetFactor={-1}
                    polygonOffsetUnits={-1}
                  />
                </mesh>
                {isBellNobleSleeveTop && (
                  <group position={[0, -0.23, 0]}>
                    <mesh castShadow>
                      <boxGeometry args={[0.31, 0.19, 0.31]} />
                      <meshStandardMaterial map={pixelSkirtMainTex || shirtTexture} roughness={0.72} />
                    </mesh>
                    <mesh position={[0, -0.095, 0]}>
                      <boxGeometry args={[0.32, 0.032, 0.32]} />
                      <meshStandardMaterial color={activeTopSecondary} roughness={0.48} />
                    </mesh>
                  </group>
                )}
              </>
            )}
            {hasCoat && !isSleevelessCoat && (
              <mesh position={[0, -0.1875, 0]} geometry={geometries.coatSleeveLower} castShadow>
                <meshStandardMaterial
                  map={coatSleeveTexture}
                  roughness={0.72}
                  polygonOffset
                  polygonOffsetFactor={-2}
                  polygonOffsetUnits={-2}
                />
              </mesh>
            )}
            {/* Ancient Golden Arm Bracer (Left Wrist) */}
            {cfg.accessories.includes('ancient_golden_arm_bracers') && (
              <mesh position={[0, -0.22, 0]} castShadow>
                <boxGeometry args={[0.262, 0.14, 0.262]} />
                <meshStandardMaterial color="#eab308" metalness={0.88} roughness={0.22} />
              </mesh>
            )}
            {/* Modern Smartwatch on Left Wrist */}
            {cfg.accessories.includes('modern_smartwatch_band') && (
              <group position={[0, -0.24, 0]}>
                <mesh>
                  <boxGeometry args={[0.26, 0.055, 0.26]} />
                  <meshStandardMaterial color="#18181b" roughness={0.5} />
                </mesh>
                <mesh position={[0, 0, 0.134]}>
                  <boxGeometry args={[0.09, 0.075, 0.015]} />
                  <meshBasicMaterial color={cfg.accessoryColorHex} />
                </mesh>
              </group>
            )}
            {/* EQUIPPED 3D CHESTPLATE LEFT VAMBRACE */}
            {chestplateDef && (
              <mesh position={[0, -0.20, 0]} castShadow>
                <boxGeometry args={[0.272, 0.21, 0.272]} />
                <meshStandardMaterial
                  color={chestplateDef.trimColor}
                  metalness={chestplateDef.metalness}
                  roughness={chestplateDef.roughness}
                />
              </mesh>
            )}

            {/* EQUIPPED 3D SIMPLE SMALL ROUND SHIELD (Left Forearm Outer Face) */}
            {hasRoundShield && (
              <group
                ref={leftShieldRef}
                name="equipped-round-shield-left-arm"
                position={[0.156, -0.175, 0.015]}
                rotation={[0, 0, -Math.PI / 2]}
              >
                {/* Oak Wood Round Board */}
                <mesh castShadow receiveShadow>
                  <cylinderGeometry args={[0.245, 0.245, 0.032, 24]} />
                  <meshStandardMaterial color="#854d0e" roughness={0.82} metalness={0.05} />
                </mesh>
                {/* Subtle Oak Plank Seam Slats for Handcrafted Relief */}
                <mesh position={[-0.085, 0.004, 0]} castShadow>
                  <boxGeometry args={[0.012, 0.030, 0.44]} />
                  <meshStandardMaterial color="#5c3309" roughness={0.88} />
                </mesh>
                <mesh position={[0.085, 0.004, 0]} castShadow>
                  <boxGeometry args={[0.012, 0.030, 0.44]} />
                  <meshStandardMaterial color="#5c3309" roughness={0.88} />
                </mesh>
                {/* Forged Iron Outer Rim */}
                <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
                  <torusGeometry args={[0.245, 0.022, 8, 24]} />
                  <meshStandardMaterial color="#475569" metalness={0.82} roughness={0.32} />
                </mesh>
                {/* Central Iron Boss (Umbo) */}
                <mesh position={[0, 0.022, 0]} castShadow>
                  <cylinderGeometry args={[0.055, 0.082, 0.030, 16]} />
                  <meshStandardMaterial color="#94a3b8" metalness={0.88} roughness={0.24} />
                </mesh>
                <mesh position={[0, 0.034, 0]} scale={[1, 0.6, 1]} castShadow>
                  <sphereGeometry args={[0.052, 14, 10]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.90} roughness={0.20} />
                </mesh>
                {/* 4 Iron Rim Rivets */}
                <mesh position={[0.195, 0.016, 0]}>
                  <boxGeometry args={[0.024, 0.018, 0.024]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} />
                </mesh>
                <mesh position={[-0.195, 0.016, 0]}>
                  <boxGeometry args={[0.024, 0.018, 0.024]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} />
                </mesh>
                <mesh position={[0, 0.016, 0.195]}>
                  <boxGeometry args={[0.024, 0.018, 0.024]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} />
                </mesh>
                <mesh position={[0, 0.016, -0.195]}>
                  <boxGeometry args={[0.024, 0.018, 0.024]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} />
                </mesh>
                {/* Inner Leather Arm Strap */}
                <mesh position={[0, -0.022, 0]} castShadow>
                  <boxGeometry args={[0.16, 0.022, 0.055]} />
                  <meshStandardMaterial color="#451a03" roughness={0.88} />
                </mesh>
              </group>
            )}

            {/* Dedicated Shovel Held in Left Hand (Left-Arm Back Draw & Pass Left->Right / Return Right->Left) */}
            {(() => {
              const selectedToolDef =
                props.selectedBlock && isToolItem(props.selectedBlock)
                  ? getToolDef(props.selectedBlock)
                  : null;
              if (selectedToolDef?.type === 'shovel') {
                lastShovelIdRef.current = selectedToolDef.id;
              }
              const shovelDef =
                selectedToolDef?.type === 'shovel'
                  ? selectedToolDef
                  : activeEquippedTools?.shovel && activeEquippedTools.shovel > 0
                  ? getToolDef(activeEquippedTools.shovel)
                  : lastShovelIdRef.current > 0
                  ? getToolDef(lastShovelIdRef.current)
                  : null;
              if (!shovelDef || shovelDef.type !== 'shovel') return null;
              return (
                <group
                  ref={shovelInLeftHandRef}
                  position={[0, -0.315, 0.015]}
                  rotation={[1.88, -0.04, 0.0]}
                  visible={false}
                >
                  <group scale={[1.18, 1.18, 1.18]}>
                    <mesh position={[0, 0.18, 0]} castShadow>
                      <boxGeometry args={[0.036, 0.62, 0.036]} />
                      <meshStandardMaterial color={shovelDef.handleColor} roughness={0.78} />
                    </mesh>
                    <mesh position={[0, 0.02, 0]}>
                      <boxGeometry args={[0.042, 0.22, 0.042]} />
                      <meshStandardMaterial color="#4a2b16" roughness={0.85} />
                    </mesh>
                    <mesh position={[0, -0.145, 0]}>
                      <boxGeometry args={[0.10, 0.036, 0.036]} />
                      <meshStandardMaterial color="#ca8a04" metalness={0.82} roughness={0.25} />
                    </mesh>
                    <mesh position={[0, 0.47, 0]} castShadow>
                      <boxGeometry args={[0.056, 0.070, 0.056]} />
                      <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.28} />
                    </mesh>
                    <mesh position={[0, 0.59, 0]} castShadow>
                      <boxGeometry args={[0.16, 0.22, 0.026]} />
                      <meshStandardMaterial color={shovelDef.primaryColor} metalness={0.75} roughness={0.28} />
                    </mesh>
                    {/* Raised Scoop Rims on -Z bowl side */}
                    <mesh position={[-0.071, 0.585, -0.011]}>
                      <boxGeometry args={[0.018, 0.19, 0.018]} />
                      <meshStandardMaterial color={shovelDef.primaryColor} metalness={0.75} roughness={0.28} />
                    </mesh>
                    <mesh position={[0.071, 0.585, -0.011]}>
                      <boxGeometry args={[0.018, 0.19, 0.018]} />
                      <meshStandardMaterial color={shovelDef.primaryColor} metalness={0.75} roughness={0.28} />
                    </mesh>
                    <mesh position={[0, 0.71, 0]} castShadow>
                      <boxGeometry args={[0.13, 0.040, 0.020]} />
                      <meshStandardMaterial color={shovelDef.accentColor} metalness={0.85} roughness={0.18} />
                    </mesh>
                    {/* Center Spine on +Z back */}
                    <mesh position={[0, 0.585, 0.013]}>
                      <boxGeometry args={[0.026, 0.18, 0.022]} />
                      <meshStandardMaterial color="#334155" metalness={0.80} roughness={0.25} />
                    </mesh>
                  </group>
                </group>
              );
            })()}

            {/* RECURVE HUNTING BOW HELD IN LEFT HAND (Articulated Limbs, Dynamic String & Nocked Arrow) */}
            <group
              ref={bowInLeftHandRef}
              position={[0, -0.315, 0.015]}
              rotation={[1.48, 0.06, 0.22]}
              visible={false}
            >
              <BowMesh
                bowRootRef={bowRootRef}
                upperLimbRef={bowUpperLimbRef}
                lowerLimbRef={bowLowerLimbRef}
                upperStringRef={bowUpperStringRef}
                lowerStringRef={bowLowerStringRef}
                nockedArrowRef={bowNockedArrowRef}
              />
            </group>

          </group>
        </group>

        {/* ================================================================= */}
        {/* RIGHT ARM (Square Shoulder Seated Flush in Torso + Articulated Elbow) */}
        {/* ================================================================= */}
        <group ref={rightArmRef} position={[-0.338, 0.345, 0]}>
          {/* Upper Arm Mesh */}
          <mesh position={[0, -0.1575, 0]} geometry={geometries.armUpperSkin} castShadow receiveShadow>
            <meshStandardMaterial map={skinTextures.limbTexture} roughness={0.8} />
          </mesh>
          {(!hasCoat || isSleevelessCoat) && !isBareShoulderTop && (
            <>
              {isPuffShortSleeveTop ? (
                <group>
                  <mesh position={[0, -0.065, 0]} castShadow>
                    <boxGeometry args={[0.305, 0.20, 0.305]} />
                    <meshStandardMaterial
                      map={pixelSkirtMainTex || shirtTexture}
                      color={dressSleeveStyle === 'puff_short' && activeDressMeta?.id === 'dress_campones_tavern_apron' ? '#fef3c7' : '#ffffff'}
                      roughness={0.72}
                    />
                  </mesh>
                  <mesh position={[0, -0.165, 0]}>
                    <boxGeometry args={[0.262, 0.03, 0.262]} />
                    <meshStandardMaterial color={activeTopSecondary} roughness={0.6} />
                  </mesh>
                </group>
              ) : (
                <mesh
                  position={[0, -0.1575, 0]}
                  geometry={geometries.shirtSleeveUpper}
                  castShadow
                >
                  <meshStandardMaterial
                    map={pixelSkirtMainTex && hasDress ? pixelSkirtMainTex : medievalSleeveUpperTex || shirtTexture}
                    roughness={shirtMeta.fabricPattern === 'metal' || shirtMeta.fabricPattern === 'chainmail' ? 0.34 : 0.78}
                    metalness={shirtMeta.fabricPattern === 'metal' || shirtMeta.fabricPattern === 'chainmail' ? 0.65 : 0.05}
                    polygonOffset
                    polygonOffsetFactor={-1}
                    polygonOffsetUnits={-1}
                  />
                </mesh>
              )}
            </>
          )}
          {(!hasCoat || isSleevelessCoat) && dressSleeveStyle === 'off_shoulder_puff' && (
            <group position={[0, -0.19, 0]}>
              <mesh castShadow>
                <boxGeometry args={[0.288, 0.145, 0.288]} />
                <meshStandardMaterial map={pixelSkirtMainTex || shirtTexture} roughness={0.68} />
              </mesh>
              <mesh position={[0, -0.075, 0]}>
                <boxGeometry args={[0.26, 0.025, 0.26]} />
                <meshStandardMaterial color={activeTopSecondary} roughness={0.55} />
              </mesh>
            </group>
          )}
          {hasCoat && !isSleevelessCoat && (
            <mesh position={[0, -0.1575, 0]} geometry={geometries.coatSleeveUpper} castShadow>
              <meshStandardMaterial
                map={coatSleeveTexture}
                roughness={0.72}
                polygonOffset
                polygonOffsetFactor={-2}
                polygonOffsetUnits={-2}
              />
            </mesh>
          )}
          {/* EQUIPPED 3D CHESTPLATE RIGHT SHOULDER PAULDRON */}
          {chestplateDef && (
            <group position={[0, -0.075, 0]}>
              <mesh castShadow>
                <boxGeometry args={[0.296, 0.21, 0.296]} />
                <meshStandardMaterial
                  color={chestplateDef.primaryColor}
                  metalness={chestplateDef.metalness}
                  roughness={chestplateDef.roughness}
                  emissive={chestplateDef.glowColor ?? '#000000'}
                  emissiveIntensity={chestplateDef.glowColor ? 0.14 : 0}
                />
              </mesh>
              <mesh position={[0, -0.095, 0]}>
                <boxGeometry args={[0.308, 0.036, 0.308]} />
                <meshStandardMaterial
                  color={chestplateDef.accentColor}
                  metalness={chestplateDef.metalness}
                  roughness={chestplateDef.roughness}
                />
              </mesh>
            </group>
          )}

          {/* Right Forearm Group (Elbow Pivot at y = -0.345) */}
          <group ref={rightForearmRef} position={[0, -0.345, 0]}>
            {/* Flexible Elbow Joint Ligament (Rotates smoothly on X axis, preventing hollow gaps) */}
            <mesh rotation={[0, 0, Math.PI / 2]} geometry={geometries.jointElbowCylinder} castShadow receiveShadow>
              <meshStandardMaterial
                map={hasCoat && !isSleevelessCoat ? coatSleeveTexture : isLongSleeveShirt ? medievalSleeveLowerTex || shirtTexture : skinTextures.limbTexture}
                roughness={0.78}
              />
            </mesh>
            <mesh position={[0, -0.1875, 0]} geometry={geometries.armLowerSkin} castShadow receiveShadow>
              <meshStandardMaterial map={skinTextures.limbTexture} roughness={0.8} />
            </mesh>
            {(!hasCoat || isSleevelessCoat) && isLongSleeveShirt && (
              <>
                <mesh
                  position={[0, -0.1875, 0]}
                  geometry={geometries.shirtSleeveLower}
                  castShadow
                >
                  <meshStandardMaterial
                    map={pixelSkirtMainTex && isBellNobleSleeveTop ? pixelSkirtMainTex : medievalSleeveLowerTex || shirtTexture}
                    roughness={shirtMeta.fabricPattern === 'metal' || shirtMeta.fabricPattern === 'chainmail' ? 0.34 : 0.78}
                    metalness={shirtMeta.fabricPattern === 'metal' || shirtMeta.fabricPattern === 'chainmail' ? 0.65 : 0.05}
                    polygonOffset
                    polygonOffsetFactor={-1}
                    polygonOffsetUnits={-1}
                  />
                </mesh>
                {isBellNobleSleeveTop && (
                  <group position={[0, -0.23, 0]}>
                    <mesh castShadow>
                      <boxGeometry args={[0.31, 0.19, 0.31]} />
                      <meshStandardMaterial map={pixelSkirtMainTex || shirtTexture} roughness={0.72} />
                    </mesh>
                    <mesh position={[0, -0.095, 0]}>
                      <boxGeometry args={[0.32, 0.032, 0.32]} />
                      <meshStandardMaterial color={activeTopSecondary} roughness={0.48} />
                    </mesh>
                  </group>
                )}
              </>
            )}
            {hasCoat && !isSleevelessCoat && (
              <mesh position={[0, -0.1875, 0]} geometry={geometries.coatSleeveLower} castShadow>
                <meshStandardMaterial
                  map={coatSleeveTexture}
                  roughness={0.72}
                  polygonOffset
                  polygonOffsetFactor={-2}
                  polygonOffsetUnits={-2}
                />
              </mesh>
            )}
            {/* Ancient Golden Arm Bracer (Right Wrist) */}
            {cfg.accessories.includes('ancient_golden_arm_bracers') && (
              <mesh position={[0, -0.22, 0]} castShadow>
                <boxGeometry args={[0.262, 0.14, 0.262]} />
                <meshStandardMaterial color="#eab308" metalness={0.88} roughness={0.22} />
              </mesh>
            )}
            {/* EQUIPPED 3D CHESTPLATE RIGHT VAMBRACE */}
            {chestplateDef && (
              <mesh position={[0, -0.20, 0]} castShadow>
                <boxGeometry args={[0.272, 0.21, 0.272]} />
                <meshStandardMaterial
                  color={chestplateDef.trimColor}
                  metalness={chestplateDef.metalness}
                  roughness={chestplateDef.roughness}
                />
              </mesh>
            )}

          <group ref={rightHeldMiscRef}>
          {/* Held 3D Torch */}
          {props.selectedBlock === 5 && (
            <group position={[0, -0.28, 0.22]} rotation={[0.45, 0, 0]}>
              <mesh position={[0, 0, 0]} castShadow>
                <boxGeometry args={[0.07, 0.38, 0.07]} />
                <meshStandardMaterial color="#854a23" roughness={0.7} />
              </mesh>
              <mesh position={[0, 0.18, 0]} castShadow>
                <boxGeometry args={[0.09, 0.04, 0.09]} />
                <meshStandardMaterial color="#3f3f46" metalness={0.7} roughness={0.3} />
              </mesh>
              <mesh position={[0, 0.22, 0]} castShadow>
                <boxGeometry args={[0.105, 0.09, 0.105]} />
                <meshStandardMaterial color="#27272a" emissive="#7c2d12" emissiveIntensity={0.45} roughness={0.9} />
              </mesh>
              <group ref={torchFlameRef} position={[0, 0.20, 0]}>
                <mesh position={[0, 0.05, 0]}>
                  <boxGeometry args={[0.175, 0.20, 0.175]} />
                  <meshStandardMaterial
                    color="#ea580c"
                    emissive="#dc2626"
                    emissiveIntensity={2.8}
                    transparent
                    opacity={0.82}
                  />
                </mesh>
                <mesh position={[0, 0.14, 0]} rotation={[0, Math.PI * 0.25, 0]}>
                  <boxGeometry args={[0.145, 0.22, 0.145]} />
                  <meshStandardMaterial
                    color="#f97316"
                    emissive="#ea580c"
                    emissiveIntensity={3.4}
                    transparent
                    opacity={0.88}
                  />
                </mesh>
                <mesh position={[0, 0.24, 0]}>
                  <boxGeometry args={[0.105, 0.20, 0.105]} />
                  <meshStandardMaterial color="#facc15" emissive="#f59e0b" emissiveIntensity={3.9} />
                </mesh>
                <mesh position={[0, 0.34, 0]} rotation={[0, Math.PI * 0.25, 0]}>
                  <boxGeometry args={[0.068, 0.15, 0.068]} />
                  <meshStandardMaterial color="#fefce8" emissive="#fde047" emissiveIntensity={4.5} />
                </mesh>
              </group>
            </group>
          )}

          {/* Held 3D Fire */}
          {props.selectedBlock === BlockType.FIRE && (
            <group ref={heldFireRef} position={[0, -0.25, 0.22]}>
              <mesh position={[0, 0.0, 0]}>
                <boxGeometry args={[0.185, 0.17, 0.185]} />
                <meshStandardMaterial
                  color="#dc2626"
                  emissive="#b91c1c"
                  emissiveIntensity={2.7}
                  transparent
                  opacity={0.84}
                />
              </mesh>
              <mesh position={[0, 0.08, 0]} rotation={[0, Math.PI * 0.25, 0]}>
                <boxGeometry args={[0.145, 0.18, 0.145]} />
                <meshStandardMaterial
                  color="#f97316"
                  emissive="#ea580c"
                  emissiveIntensity={3.4}
                  transparent
                  opacity={0.9}
                />
              </mesh>
              <mesh position={[0, 0.16, 0]}>
                <boxGeometry args={[0.10, 0.15, 0.10]} />
                <meshStandardMaterial color="#facc15" emissive="#f59e0b" emissiveIntensity={4.0} />
              </mesh>
              <mesh position={[0, 0.23, 0]} rotation={[0, Math.PI * 0.25, 0]}>
                <boxGeometry args={[0.062, 0.11, 0.062]} />
                <meshStandardMaterial color="#fefce8" emissive="#fde047" emissiveIntensity={4.6} />
              </mesh>
            </group>
          )}

          {/* Held 3D Arrow Preview */}
          {isArrowItem(props.selectedBlock) && (
            <group position={[0, -0.315, -0.18]} rotation={[0.18, 0, 0]}>
              <ArrowMesh nockAtOrigin scale={0.96} />
            </group>
          )}

          {/* Held 3D Quiver Preview */}
          {isQuiverItem(props.selectedBlock) && (
            <group position={[0, -0.26, 0.16]} rotation={[0.35, 0.3, 0.2]} scale={[0.72, 0.72, 0.72]}>
              <QuiverBackMesh visibleArrowCount={resolvedQuiverArrowCount} />
            </group>
          )}

          {/* Held 3D Block / 3D Medieval Furniture */}
          {props.selectedBlock &&
            props.selectedBlock > 0 &&
            props.selectedBlock !== 5 &&
            props.selectedBlock !== BlockType.FIRE &&
            !isToolItem(props.selectedBlock) &&
            !isShieldItem(props.selectedBlock) &&
            !isArcheryItem(props.selectedBlock) &&
            (() => {
              const multiBoxGeom = getOrCreateMultiBoxBlockGeometry(props.selectedBlock);
              if (multiBoxGeom) {
                return (
                  <mesh
                    position={[0, -0.27, 0.23]}
                    rotation={[0.2, 0.4, 0]}
                    scale={[0.3, 0.3, 0.3]}
                    geometry={multiBoxGeom}
                    castShadow
                  >
                    <meshStandardMaterial
                      map={getActiveAtlasTexture()}
                      vertexColors
                      roughness={0.68}
                    />
                  </mesh>
                );
              }
              return (
                <mesh position={[0, -0.28, 0.22]} rotation={[0.2, 0.4, 0]} castShadow>
                  <boxGeometry args={[0.22, 0.22, 0.22]} />
                  <meshStandardMaterial
                    color={getBlockPrimaryColor(props.selectedBlock)}
                    roughness={0.7}
                  />
                </mesh>
              );
            })()}
          </group>

          {/* Arrow Drawn by Right Hand During Quiver/Pouch Extraction -> Nock */}
          <group
            ref={arrowInRightHandRef}
            position={[0, -0.315, 0.015]}
            rotation={[0, 0, 0]}
            visible={false}
          >
            <ArrowMesh nockAtOrigin scale={0.96} />
          </group>

          {/* Dedicated Heroic Sword Held in Right Hand (Gripped squarely in palm, blade angled forward on diagonal) */}
          {(() => {
            const selectedToolDef =
              props.selectedBlock && isToolItem(props.selectedBlock)
                ? getToolDef(props.selectedBlock)
                : null;
            const swordDef =
              selectedToolDef?.type === 'sword'
                ? selectedToolDef
                : activeEquippedTools?.sword && activeEquippedTools.sword > 0
                ? getToolDef(activeEquippedTools.sword)
                : null;
            if (!swordDef) return null;
            return (
              <group
                ref={swordInRightHandRef}
                position={[0, -0.315, 0.015]}
                rotation={[1.84, 0.18, 0.12]}
                visible={false}
              >
                <group scale={[1.18, 1.18, 1.18]}>
                  {/* Leather Wrapped Hilt centered inside palm (y = 0) */}
                  <mesh position={[0, 0, 0]} castShadow>
                    <boxGeometry args={[0.044, 0.22, 0.044]} />
                    <meshStandardMaterial color={swordDef.handleColor} roughness={0.78} />
                  </mesh>
                  {/* Sculpted Gold Pommel at Butt (-Y) */}
                  <mesh position={[0, -0.135, 0]} castShadow>
                    <boxGeometry args={[0.080, 0.056, 0.080]} />
                    <meshStandardMaterial color="#ca8a04" metalness={0.86} roughness={0.22} />
                  </mesh>
                  <mesh position={[0, -0.135, 0]}>
                    <boxGeometry args={[0.088, 0.022, 0.088]} />
                    <meshStandardMaterial color="#eab308" metalness={0.90} roughness={0.20} />
                  </mesh>
                  {/* Broad Crossguard with Gold Quillons (Aligned in Z cut-plane) */}
                  <mesh position={[0, 0.12, 0]} castShadow>
                    <boxGeometry args={[0.058, 0.046, 0.28]} />
                    <meshStandardMaterial color="#334155" metalness={0.82} roughness={0.24} />
                  </mesh>
                  <mesh position={[0, 0.12, -0.13]}>
                    <boxGeometry args={[0.062, 0.054, 0.038]} />
                    <meshStandardMaterial color="#ca8a04" metalness={0.88} roughness={0.20} />
                  </mesh>
                  <mesh position={[0, 0.12, 0.13]}>
                    <boxGeometry args={[0.062, 0.054, 0.038]} />
                    <meshStandardMaterial color="#ca8a04" metalness={0.88} roughness={0.20} />
                  </mesh>
                  {/* Main Formidable Blade (+Y, wide cutting edge along Z) */}
                  <mesh position={[0, 0.50, 0]} castShadow>
                    <boxGeometry args={[0.024, 0.76, 0.072]} />
                    <meshStandardMaterial
                      color={swordDef.primaryColor}
                      metalness={0.82}
                      roughness={0.20}
                      emissive={swordDef.glowColor || '#000000'}
                      emissiveIntensity={swordDef.glowColor ? 0.5 : 0}
                    />
                  </mesh>
                  {/* Central Fuller & Blood Groove */}
                  <mesh position={[0, 0.49, 0]}>
                    <boxGeometry args={[0.030, 0.70, 0.026]} />
                    <meshStandardMaterial color={swordDef.accentColor} metalness={0.88} roughness={0.18} />
                  </mesh>
                  {/* Tapered Piercing Tip */}
                  <mesh position={[0, 0.935, 0]} castShadow>
                    <boxGeometry args={[0.022, 0.11, 0.048]} />
                    <meshStandardMaterial color={swordDef.accentColor} metalness={0.86} roughness={0.20} />
                  </mesh>
                </group>
              </group>
            );
          })()}

          {/* Dedicated Pickaxe Held in Right Hand (Supports Draw Unhook, 2-Handed Mining, & Grip-Near-Head Holster Return) */}
          {(() => {
            const selectedToolDef =
              props.selectedBlock && isToolItem(props.selectedBlock)
                ? getToolDef(props.selectedBlock)
                : null;
            if (selectedToolDef?.type === 'pickaxe') {
              lastPickaxeIdRef.current = selectedToolDef.id;
            }
            const pickDef =
              selectedToolDef?.type === 'pickaxe'
                ? selectedToolDef
                : activeEquippedTools?.pickaxe && activeEquippedTools.pickaxe > 0
                ? getToolDef(activeEquippedTools.pickaxe)
                : lastPickaxeIdRef.current > 0
                ? getToolDef(lastPickaxeIdRef.current)
                : null;
            if (!pickDef || pickDef.type !== 'pickaxe') return null;
            return (
              <group
                ref={pickaxeInRightHandRef}
                position={[0, -0.315, 0.015]}
                rotation={[1.72, 0.06, -0.04]}
                visible={false}
              >
                <group scale={[1.18, 1.18, 1.18]}>
                  {/* Wooden Handle / Shaft extending along +Y (grip centered at y = 0) */}
                  <mesh position={[0, 0.18, 0]} castShadow>
                    <boxGeometry args={[0.036, 0.62, 0.036]} />
                    <meshStandardMaterial color={pickDef.handleColor} roughness={0.78} />
                  </mesh>
                  {/* Leather Grip Wrap at palm */}
                  <mesh position={[0, 0.02, 0]}>
                    <boxGeometry args={[0.042, 0.22, 0.042]} />
                    <meshStandardMaterial color="#4a2b16" roughness={0.85} />
                  </mesh>
                  {/* Brass Butt Cap at -Y */}
                  <mesh position={[0, -0.14, 0]} castShadow>
                    <boxGeometry args={[0.048, 0.034, 0.048]} />
                    <meshStandardMaterial color="#ca8a04" metalness={0.86} roughness={0.22} />
                  </mesh>
                  <mesh position={[0, 0.48, 0]} castShadow>
                    <boxGeometry args={[0.068, 0.075, 0.068]} />
                    <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.28} />
                  </mesh>
                  <mesh position={[0, 0.47, 0.12]} rotation={[-0.18, 0, 0]} castShadow>
                    <boxGeometry args={[0.048, 0.048, 0.18]} />
                    <meshStandardMaterial color={pickDef.primaryColor} metalness={0.76} roughness={0.26} />
                  </mesh>
                  <mesh position={[0, 0.47, -0.12]} rotation={[0.18, 0, 0]} castShadow>
                    <boxGeometry args={[0.048, 0.048, 0.18]} />
                    <meshStandardMaterial color={pickDef.primaryColor} metalness={0.76} roughness={0.26} />
                  </mesh>
                  <mesh position={[0, 0.44, 0.22]}>
                    <boxGeometry args={[0.038, 0.034, 0.052]} />
                    <meshStandardMaterial color={pickDef.accentColor} metalness={0.86} roughness={0.18} />
                  </mesh>
                  <mesh position={[0, 0.44, -0.22]}>
                    <boxGeometry args={[0.038, 0.034, 0.052]} />
                    <meshStandardMaterial color={pickDef.accentColor} metalness={0.86} roughness={0.18} />
                  </mesh>
                </group>
              </group>
            );
          })()}

          {/* Dedicated Axe / Battleaxe Held in Right Hand (0.25s Firm Handle Hold Draw -> 2H Horizontal Chop -> Back Return) */}
          {(() => {
            const selectedToolDef =
              props.selectedBlock && isToolItem(props.selectedBlock)
                ? getToolDef(props.selectedBlock)
                : null;
            if (selectedToolDef?.type === 'axe') {
              lastAxeIdRef.current = selectedToolDef.id;
            }
            const axeDef =
              selectedToolDef?.type === 'axe'
                ? selectedToolDef
                : activeEquippedTools?.axe && activeEquippedTools.axe > 0
                ? getToolDef(activeEquippedTools.axe)
                : lastAxeIdRef.current > 0
                ? getToolDef(lastAxeIdRef.current)
                : null;
            if (!axeDef || axeDef.type !== 'axe') return null;
            const isBattleaxe = axeDef.tier === 'storm' || axeDef.tier === 'diamond';
            return (
              <group
                ref={axeInRightHandRef}
                position={[0, -0.315, 0.015]}
                rotation={[1.68, 0.14, 0.16]}
                visible={false}
              >
                <group scale={[1.18, 1.18, 1.18]}>
                  <mesh position={[0, 0.18, 0]} castShadow>
                    <boxGeometry args={[0.036, 0.62, 0.036]} />
                    <meshStandardMaterial color={axeDef.handleColor} roughness={0.78} />
                  </mesh>
                  <mesh position={[0, 0.02, 0]}>
                    <boxGeometry args={[0.042, 0.22, 0.042]} />
                    <meshStandardMaterial color="#4a2b16" roughness={0.85} />
                  </mesh>
                  <mesh position={[0, -0.14, 0]} castShadow>
                    <boxGeometry args={[0.048, 0.034, 0.048]} />
                    <meshStandardMaterial color="#ca8a04" metalness={0.86} roughness={0.22} />
                  </mesh>
                  <mesh position={[0, 0.46, 0]} castShadow>
                    <boxGeometry args={[0.065, 0.085, 0.065]} />
                    <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.28} />
                  </mesh>
                  <mesh position={[0, 0.45, 0.105]} castShadow>
                    <boxGeometry args={[0.042, isBattleaxe ? 0.21 : 0.17, 0.17]} />
                    <meshStandardMaterial color={axeDef.primaryColor} metalness={0.76} roughness={0.26} />
                  </mesh>
                  <mesh position={[0, 0.45, 0.195]} castShadow>
                    <boxGeometry args={[0.022, isBattleaxe ? 0.23 : 0.19, 0.034]} />
                    <meshStandardMaterial color={axeDef.accentColor} metalness={0.86} roughness={0.18} />
                  </mesh>
                  {isBattleaxe ? (
                    <>
                      <mesh position={[0, 0.45, -0.105]} castShadow>
                        <boxGeometry args={[0.042, 0.21, 0.17]} />
                        <meshStandardMaterial color={axeDef.primaryColor} metalness={0.76} roughness={0.26} />
                      </mesh>
                      <mesh position={[0, 0.45, -0.195]} castShadow>
                        <boxGeometry args={[0.022, 0.23, 0.034]} />
                        <meshStandardMaterial color={axeDef.accentColor} metalness={0.86} roughness={0.18} />
                      </mesh>
                    </>
                  ) : (
                    <mesh position={[0, 0.46, -0.055]} castShadow>
                      <boxGeometry args={[0.056, 0.065, 0.068]} />
                      <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.28} />
                    </mesh>
                  )}
                </group>
              </group>
            );
          })()}

          {/* Dedicated Shovel Held in Right Hand (2H Digging + 0.5s Lock + Upward Scoop + 6s Idle Timeout) */}
          {(() => {
            const selectedToolDef =
              props.selectedBlock && isToolItem(props.selectedBlock)
                ? getToolDef(props.selectedBlock)
                : null;
            if (selectedToolDef?.type === 'shovel') {
              lastShovelIdRef.current = selectedToolDef.id;
            }
            const shovelDef =
              selectedToolDef?.type === 'shovel'
                ? selectedToolDef
                : activeEquippedTools?.shovel && activeEquippedTools.shovel > 0
                ? getToolDef(activeEquippedTools.shovel)
                : lastShovelIdRef.current > 0
                ? getToolDef(lastShovelIdRef.current)
                : null;
            if (!shovelDef || shovelDef.type !== 'shovel') return null;
            return (
              <group
                ref={shovelInRightHandRef}
                position={[0, -0.315, 0.015]}
                rotation={[1.96, 0.06, 0.02]}
                visible={false}
              >
                <group scale={[1.18, 1.18, 1.18]}>
                  <mesh position={[0, 0.18, 0]} castShadow>
                    <boxGeometry args={[0.036, 0.62, 0.036]} />
                    <meshStandardMaterial color={shovelDef.handleColor} roughness={0.78} />
                  </mesh>
                  <mesh position={[0, 0.02, 0]}>
                    <boxGeometry args={[0.042, 0.22, 0.042]} />
                    <meshStandardMaterial color="#4a2b16" roughness={0.85} />
                  </mesh>
                  <mesh position={[0, -0.145, 0]}>
                    <boxGeometry args={[0.10, 0.036, 0.036]} />
                    <meshStandardMaterial color="#ca8a04" metalness={0.82} roughness={0.25} />
                  </mesh>
                  <mesh position={[0, 0.47, 0]} castShadow>
                    <boxGeometry args={[0.056, 0.070, 0.056]} />
                    <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.28} />
                  </mesh>
                  <mesh position={[0, 0.59, 0]} castShadow>
                    <boxGeometry args={[0.16, 0.22, 0.026]} />
                    <meshStandardMaterial color={shovelDef.primaryColor} metalness={0.75} roughness={0.28} />
                  </mesh>
                  {/* Raised Scoop Rims on -Z bowl side */}
                  <mesh position={[-0.071, 0.585, -0.011]}>
                    <boxGeometry args={[0.018, 0.19, 0.018]} />
                    <meshStandardMaterial color={shovelDef.primaryColor} metalness={0.75} roughness={0.28} />
                  </mesh>
                  <mesh position={[0.071, 0.585, -0.011]}>
                    <boxGeometry args={[0.018, 0.19, 0.018]} />
                    <meshStandardMaterial color={shovelDef.primaryColor} metalness={0.75} roughness={0.28} />
                  </mesh>
                  <mesh position={[0, 0.71, 0]} castShadow>
                    <boxGeometry args={[0.13, 0.040, 0.020]} />
                    <meshStandardMaterial color={shovelDef.accentColor} metalness={0.85} roughness={0.18} />
                  </mesh>
                  {/* Center Spine on +Z back */}
                  <mesh position={[0, 0.585, 0.013]}>
                    <boxGeometry args={[0.026, 0.18, 0.022]} />
                    <meshStandardMaterial color="#334155" metalness={0.80} roughness={0.25} />
                  </mesh>
                </group>
              </group>
            );
          })()}

          {/* Recurve Bow Held Temporarily by Right Hand During Quiver Unclip <-> L/R Chest Handoff */}
          <group
            ref={bowInRightHandRef}
            position={[0, -0.315, 0.015]}
            visible={false}
          >
            <BowMesh />
          </group>

          {/* Held 3D Tool / Sword above; Misc blocks/torches moved inside rightHeldMiscRef */}
          </group>
        </group>

        {/* ================================================================= */}
        {/* 3. PARTES DE BAIXO, VESTIDOS PIXEL ART & SAPATOS                 */}
        {/* ================================================================= */}
        <group ref={pelvisGroupRef}>
          {/* Pelvis Hip Block */}
          <mesh position={[0, -0.332, 0]} geometry={geometries.pelvisHipBlock} castShadow receiveShadow>
            <meshStandardMaterial
              map={activeBottomMap}
              roughness={bottomMeta.fabricPattern === 'metal' ? 0.32 : 0.82}
              metalness={bottomMeta.fabricPattern === 'metal' ? 0.65 : 0.05}
            />
          </mesh>
          {/* 3D Outer Waistband / Sash */}
          <mesh position={[0, -0.292, 0]} geometry={geometries.pelvisWaistband} castShadow>
            {medievalPelvisTex ? (
              <meshStandardMaterial map={medievalPelvisTex} roughness={0.62} />
            ) : (
              <meshStandardMaterial color={activeBottomSecondary} roughness={0.62} />
            )}
          </mesh>
          {/* Trouser Belt Buckle (hidden on feminine dresses and pixel skirts) */}
          {!isPixelSkirtStyle && (
            <mesh position={[0, -0.292, 0.140]}>
              <boxGeometry args={[0.088, 0.072, 0.014]} />
              <meshStandardMaterial color="#eab308" metalness={0.85} roughness={0.22} />
            </mesh>
          )}

          {/* 3D Satin Waist Bows (Front & Back) for Vaidosos & Princesa Dresses */}
          {hasDress && activeDressMeta?.hasBow && (
            <group position={[0, -0.292, 0]}>
              {/* Front Ribbon Bow */}
              <group position={[0, 0, 0.144]}>
                <mesh position={[-0.048, 0.008, 0]} rotation={[0, 0, 0.25]} castShadow>
                  <boxGeometry args={[0.08, 0.05, 0.022]} />
                  <meshStandardMaterial color={activeBottomSecondary} roughness={0.45} />
                </mesh>
                <mesh position={[0.048, 0.008, 0]} rotation={[0, 0, -0.25]} castShadow>
                  <boxGeometry args={[0.08, 0.05, 0.022]} />
                  <meshStandardMaterial color={activeBottomSecondary} roughness={0.45} />
                </mesh>
                <mesh position={[0, 0.005, 0.006]}>
                  <boxGeometry args={[0.036, 0.038, 0.026]} />
                  <meshStandardMaterial color={activeBottomSecondary} roughness={0.4} />
                </mesh>
              </group>
              {/* Back Oversized Satin Bow & Tails */}
              <group position={[0, 0, -0.146]}>
                <mesh position={[-0.075, 0.015, 0]} rotation={[0, 0, -0.22]} castShadow>
                  <boxGeometry args={[0.125, 0.075, 0.03]} />
                  <meshStandardMaterial color={activeBottomSecondary} roughness={0.45} />
                </mesh>
                <mesh position={[0.075, 0.015, 0]} rotation={[0, 0, 0.22]} castShadow>
                  <boxGeometry args={[0.125, 0.075, 0.03]} />
                  <meshStandardMaterial color={activeBottomSecondary} roughness={0.45} />
                </mesh>
                <mesh position={[0, 0.01, -0.006]}>
                  <boxGeometry args={[0.048, 0.048, 0.032]} />
                  <meshStandardMaterial color={activeBottomSecondary} roughness={0.4} />
                </mesh>
                <mesh position={[-0.04, -0.11, -0.02]} rotation={[0.18, 0, -0.15]} castShadow>
                  <boxGeometry args={[0.055, 0.22, 0.02]} />
                  <meshStandardMaterial color={activeBottomSecondary} roughness={0.48} />
                </mesh>
                <mesh position={[0.04, -0.11, -0.02]} rotation={[0.18, 0, 0.15]} castShadow>
                  <boxGeometry args={[0.055, 0.22, 0.02]} />
                  <meshStandardMaterial color={activeBottomSecondary} roughness={0.48} />
                </mesh>
              </group>
            </group>
          )}

          {/* 3D Pixel-Art Skirt & Dress Assembly (5 Dress Silhouettes + Recreated Skirts) */}
          {isSkirtBottom && (
            <group position={[0, -0.34, 0]}>
              {isGrandBallgownSkirt ? (
                /* 1. VESTIDOS MUITO GRANDES (Crinolina Gigante 3 Camadas + Anquinhas + Cauda Real) */
                <group>
                  {/* Tier 1: Sculpted Upper Hip Bell / Panniers */}
                  <mesh position={[0, -0.11, 0]} castShadow receiveShadow>
                    <boxGeometry
                      args={[
                        activeSilhouette === 'grand_pannier' ? 0.98 : 0.84,
                        0.22,
                        activeSilhouette === 'grand_pannier' ? 0.56 : 0.60,
                      ]}
                    />
                    <meshStandardMaterial map={activeBottomMap} roughness={0.76} />
                  </mesh>
                  {/* Baroque Side Pannier Wings */}
                  {activeSilhouette === 'grand_pannier' && (
                    <>
                      <mesh position={[0.48, -0.14, 0]} rotation={[0, 0, 0.18]} castShadow>
                        <boxGeometry args={[0.16, 0.24, 0.44]} />
                        <meshStandardMaterial map={pixelSkirtRuffleTex || activeBottomMap} roughness={0.7} />
                      </mesh>
                      <mesh position={[-0.48, -0.14, 0]} rotation={[0, 0, -0.18]} castShadow>
                        <boxGeometry args={[0.16, 0.24, 0.44]} />
                        <meshStandardMaterial map={pixelSkirtRuffleTex || activeBottomMap} roughness={0.7} />
                      </mesh>
                    </>
                  )}
                  {/* Tier 2: Wide Mid Hoop Crinoline */}
                  <mesh position={[0, -0.33, 0]} castShadow receiveShadow>
                    <boxGeometry
                      args={[
                        activeSilhouette === 'grand_pannier' ? 1.18 : 1.06,
                        0.26,
                        0.76,
                      ]}
                    />
                    <meshStandardMaterial map={activeBottomMap} roughness={0.76} />
                  </mesh>
                  {/* Tier 3: Giant Floor-Sweeping Lower Bell + Underskirt */}
                  <mesh position={[0, -0.56, 0]} castShadow receiveShadow>
                    <boxGeometry
                      args={[
                        activeSilhouette === 'grand_pannier' ? 1.32 : 1.22,
                        0.28,
                        0.90,
                      ]}
                    />
                    <meshStandardMaterial
                      map={
                        activeSilhouette === 'grand_imperial'
                          ? pixelSkirtUnderskirtTex || activeBottomMap
                          : activeBottomMap
                      }
                      roughness={0.74}
                    />
                  </mesh>
                  {/* Tier 3 Scalloped Ruffle Trim Ring */}
                  <mesh position={[0, -0.68, 0]}>
                    <boxGeometry
                      args={[
                        activeSilhouette === 'grand_pannier' ? 1.35 : 1.25,
                        0.06,
                        0.93,
                      ]}
                    />
                    <meshStandardMaterial
                      map={pixelSkirtRuffleTex || activeBottomMap}
                      roughness={0.65}
                    />
                  </mesh>
                  {/* Split Royal Front Overskirt Panels */}
                  {activeSilhouette === 'grand_imperial' && (
                    <group>
                      <mesh position={[0.32, -0.36, 0.37]} rotation={[-0.12, 0, 0.16]} castShadow>
                        <boxGeometry args={[0.42, 0.66, 0.05]} />
                        <meshStandardMaterial map={activeBottomMap} roughness={0.72} />
                      </mesh>
                      <mesh position={[-0.32, -0.36, 0.37]} rotation={[-0.12, 0, -0.16]} castShadow>
                        <boxGeometry args={[0.42, 0.66, 0.05]} />
                        <meshStandardMaterial map={activeBottomMap} roughness={0.72} />
                      </mesh>
                    </group>
                  )}
                  {/* Articulated Front & Back Overskirt Swish */}
                  <group ref={skirtFrontRef} position={[0, -0.05, 0.28]}>
                    <mesh position={[0, -0.26, 0.05]} rotation={[-0.16, 0, 0]}>
                      <boxGeometry args={[0.56, 0.48, 0.036]} />
                      <meshStandardMaterial map={pixelSkirtRuffleTex || activeBottomMap} roughness={0.72} />
                    </mesh>
                  </group>
                  <group ref={skirtBackRef} position={[0, -0.05, -0.28]}>
                    <mesh position={[0, -0.26, -0.05]} rotation={[0.16, 0, 0]}>
                      <boxGeometry args={[0.66, 0.50, 0.036]} />
                      <meshStandardMaterial map={activeBottomMap} roughness={0.74} />
                    </mesh>
                  </group>
                </group>
              ) : activeSilhouette === 'noble_court' ? (
                /* 5. VESTIDO DA NOBREZA (Sobressaia de Veludo Aberta + Saiote Brocado Dourado) */
                <group>
                  {/* Inner Gleaming Gold Damask Underskirt */}
                  <mesh position={[0, -skirtLength * 0.5, 0]} castShadow receiveShadow>
                    <boxGeometry args={[0.64, skirtLength, 0.40]} />
                    <meshStandardMaterial map={pixelSkirtUnderskirtTex || activeBottomMap} roughness={0.68} />
                  </mesh>
                  {/* Left & Right Velvet Court Overskirt Split */}
                  <mesh position={[0.31, -skirtLength * 0.48, 0]} rotation={[0, 0, 0.16]} castShadow>
                    <boxGeometry args={[0.12, skirtLength * 0.96, 0.44]} />
                    <meshStandardMaterial map={activeBottomMap} roughness={0.82} />
                  </mesh>
                  <mesh position={[-0.31, -skirtLength * 0.48, 0]} rotation={[0, 0, -0.16]} castShadow>
                    <boxGeometry args={[0.12, skirtLength * 0.96, 0.44]} />
                    <meshStandardMaterial map={activeBottomMap} roughness={0.82} />
                  </mesh>
                  {/* Hip Peplum Royal Flounces */}
                  <mesh position={[0, -0.09, 0]} castShadow>
                    <boxGeometry args={[0.68, 0.16, 0.42]} />
                    <meshStandardMaterial map={activeBottomMap} roughness={0.8} />
                  </mesh>
                  <group ref={skirtFrontRef} position={[0, 0, 0.16]}>
                    <mesh position={[-0.20, -skirtLength * 0.48, 0.04]} rotation={[0, 0, -0.1]} castShadow>
                      <boxGeometry args={[0.20, skirtLength * 0.94, 0.036]} />
                      <meshStandardMaterial map={activeBottomMap} roughness={0.8} />
                    </mesh>
                    <mesh position={[0.20, -skirtLength * 0.48, 0.04]} rotation={[0, 0, 0.1]} castShadow>
                      <boxGeometry args={[0.20, skirtLength * 0.94, 0.036]} />
                      <meshStandardMaterial map={activeBottomMap} roughness={0.8} />
                    </mesh>
                  </group>
                  <group ref={skirtBackRef} position={[0, 0, -0.18]}>
                    <mesh position={[0, -skirtLength * 0.5, -0.04]} castShadow>
                      <boxGeometry args={[0.66, skirtLength, 0.045]} />
                      <meshStandardMaterial map={activeBottomMap} roughness={0.8} />
                    </mesh>
                  </group>
                </group>
              ) : activeSilhouette === 'decote_slit' ? (
                /* 2. VESTIDOS DECOTADOS & SAIAS COM FENDA */
                <group>
                  <mesh position={[0.278, -skirtLength * 0.5, 0]} rotation={[0, 0, 0.12]} castShadow receiveShadow>
                    <boxGeometry args={[0.055, skirtLength, 0.34]} />
                    <meshStandardMaterial map={activeBottomMap} roughness={0.68} />
                  </mesh>
                  <mesh position={[-0.278, -skirtLength * 0.5, 0]} rotation={[0, 0, -0.12]} castShadow receiveShadow>
                    <boxGeometry args={[0.055, skirtLength, 0.34]} />
                    <meshStandardMaterial map={activeBottomMap} roughness={0.68} />
                  </mesh>
                  {/* Split Front Panels Creating an Elegant Thigh Slit */}
                  <group ref={skirtFrontRef} position={[0, 0, 0.132]}>
                    <mesh position={[0, -0.11, 0.015]} castShadow>
                      <boxGeometry args={[0.54, 0.22, 0.038]} />
                      <meshStandardMaterial map={activeBottomMap} roughness={0.68} />
                    </mesh>
                    <mesh position={[-0.16, -skirtLength * 0.62, 0.016]} rotation={[0, 0, -0.08]} castShadow>
                      <boxGeometry args={[0.25, skirtLength * 0.72, 0.038]} />
                      <meshStandardMaterial map={activeBottomMap} roughness={0.68} />
                    </mesh>
                    <mesh position={[0.19, -skirtLength * 0.60, 0.016]} rotation={[0, 0, 0.12]} castShadow>
                      <boxGeometry args={[0.18, skirtLength * 0.68, 0.038]} />
                      <meshStandardMaterial map={activeBottomMap} roughness={0.68} />
                    </mesh>
                  </group>
                  <group ref={skirtBackRef} position={[0, 0, -0.132]}>
                    <mesh position={[0, -skirtLength * 0.5, -0.016]} castShadow receiveShadow>
                      <boxGeometry args={[0.56, skirtLength, 0.04]} />
                      <meshStandardMaterial map={activeBottomMap} roughness={0.68} />
                    </mesh>
                  </group>
                </group>
              ) : (
                /* 3 & 4. VESTIDOS VAIDOSOS / RENDADOS / CAMPONESES / SAIAS RECRIADAS */
                <group>
                  {/* Side Flared Skirt Panels */}
                  <mesh position={[0.285, -skirtLength * 0.5, 0]} rotation={[0, 0, 0.17]} castShadow receiveShadow>
                    <boxGeometry args={[0.055, skirtLength, 0.36]} />
                    <meshStandardMaterial map={activeBottomMap} roughness={0.78} />
                  </mesh>
                  <mesh position={[-0.285, -skirtLength * 0.5, 0]} rotation={[0, 0, -0.17]} castShadow receiveShadow>
                    <boxGeometry args={[0.055, skirtLength, 0.36]} />
                    <meshStandardMaterial map={activeBottomMap} roughness={0.78} />
                  </mesh>

                  {/* Layered Petticoat Ruffle Flounce for Vaidosos & Midi Skirts */}
                  {(activeSilhouette === 'vaidoso_ruffle' || activeSilhouette === 'vaidoso_doll') && (
                    <mesh position={[0, -skirtLength * 0.72, 0]} castShadow>
                      <boxGeometry args={[0.66, skirtLength * 0.36, 0.42]} />
                      <meshStandardMaterial map={pixelSkirtRuffleTex || activeBottomMap} roughness={0.72} />
                    </mesh>
                  )}

                  {/* Front Panel (with 3D Cream Apron on Peasant Dress) */}
                  <group ref={skirtFrontRef} position={[0, 0, 0.132]}>
                    <mesh position={[0, -skirtLength * 0.5, 0.016]} castShadow receiveShadow>
                      <boxGeometry args={[0.57, skirtLength, 0.038]} />
                      <meshStandardMaterial map={activeBottomMap} roughness={0.78} />
                    </mesh>
                    {pixelSkirtApronTex && (
                      <mesh position={[0, -skirtLength * 0.44, 0.04]} castShadow>
                        <boxGeometry args={[0.38, skirtLength * 0.84, 0.022]} />
                        <meshStandardMaterial map={pixelSkirtApronTex} roughness={0.86} />
                      </mesh>
                    )}
                    <mesh position={[0, -skirtLength + 0.028, 0.02]}>
                      <boxGeometry args={[0.585, 0.048, 0.042]} />
                      <meshStandardMaterial
                        map={pixelSkirtRuffleTex || activeBottomMap}
                        roughness={0.7}
                      />
                    </mesh>
                  </group>

                  {/* Back Panel */}
                  <group ref={skirtBackRef} position={[0, 0, -0.132]}>
                    <mesh position={[0, -skirtLength * 0.5, -0.016]} castShadow receiveShadow>
                      <boxGeometry args={[0.57, skirtLength, 0.038]} />
                      <meshStandardMaterial map={activeBottomMap} roughness={0.78} />
                    </mesh>
                    <mesh position={[0, -skirtLength + 0.028, -0.02]}>
                      <boxGeometry args={[0.585, 0.048, 0.042]} />
                      <meshStandardMaterial
                        map={pixelSkirtRuffleTex || activeBottomMap}
                        roughness={0.7}
                      />
                    </mesh>
                  </group>
                </group>
              )}

              {/* Sweeping Royal / Gala Back Train (Articulated with walk & sprint) */}
              {hasDress && activeDressMeta?.hasTrain && (
                <group ref={dressTrainRef} position={[0, -0.08, -0.22]}>
                  <mesh position={[0, -0.34, -0.14]} rotation={[0.38, 0, 0]} castShadow receiveShadow>
                    <boxGeometry args={[isGrandBallgownSkirt ? 0.78 : 0.56, 0.68, 0.04]} />
                    <meshStandardMaterial map={activeBottomMap} roughness={0.72} />
                  </mesh>
                </group>
              )}
            </group>
          )}
        </group>

        {/* ================================================================= */}
        {/* LEFT LEG (Articulated Thigh, Knee Calf & Ankle Foot with Ligaments) */}
        {/* ================================================================= */}
        <group ref={leftLegRef} position={[0.125, -0.375, 0]}>
          {/* Flexible Hip Joint Socket Ligament (Seals Pelvis-to-Thigh Junction) */}
          <mesh rotation={[0, 0, Math.PI / 2]} geometry={geometries.jointHipCylinder} castShadow receiveShadow>
            <meshStandardMaterial map={isSkirtBottom ? skinTextures.limbTexture : bottomTexture} roughness={0.82} />
          </mesh>
          {/* Upper Leg Skin (Thigh) */}
          <mesh position={[0, -0.1875, 0]} geometry={geometries.legUpperSkin} castShadow receiveShadow>
            <meshStandardMaterial map={skinTextures.limbTexture} roughness={0.8} />
          </mesh>
          {/* Upper Pant / Shorts Shell (Hidden under flared skirts so bare thighs show cleanly) */}
          {!isSkirtBottom && (
            <mesh
              position={[0, -0.1875, 0]}
              geometry={geometries.pantLegUpper}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial
                map={bottomTexture}
                roughness={bottomMeta.fabricPattern === 'metal' ? 0.32 : 0.82}
                metalness={bottomMeta.fabricPattern === 'metal' ? 0.65 : 0.05}
              />
            </mesh>
          )}
          {/* 3D Side Hip Tassets for Armored Knight Greaves */}
          {!isSkirtBottom && cfg.bottomStyle === 'med_knight_greaves' && (
            <mesh position={[0.145, -0.18, 0]} geometry={geometries.cargoPocket3D} castShadow>
              <meshStandardMaterial map={bottomTexture} metalness={0.68} roughness={0.32} />
            </mesh>
          )}

          {/* EQUIPPED 3D LEGGINGS LEFT THIGH & TASSET */}
          {leggingsDef && (
            <group>
              <mesh position={[0, -0.185, 0]} castShadow>
                <boxGeometry args={[0.278, 0.365, 0.278]} />
                <meshStandardMaterial
                  color={leggingsDef.primaryColor}
                  metalness={leggingsDef.metalness}
                  roughness={leggingsDef.roughness}
                  emissive={leggingsDef.glowColor ?? '#000000'}
                  emissiveIntensity={leggingsDef.glowColor ? 0.14 : 0}
                />
              </mesh>
              <mesh position={[0.142, -0.105, 0]} castShadow>
                <boxGeometry args={[0.04, 0.21, 0.265]} />
                <meshStandardMaterial
                  color={leggingsDef.trimColor}
                  metalness={leggingsDef.metalness}
                  roughness={leggingsDef.roughness}
                />
              </mesh>
            </group>
          )}

          {/* Left Calf Group (Knee Pivot at y = -0.375) */}
          <group ref={leftCalfRef} position={[0, -0.375, 0]}>
            {/* Flexible Knee Joint Ligament (Patellar Tendon, seals knee bend) */}
            <mesh rotation={[0, 0, Math.PI / 2]} geometry={geometries.jointKneeCylinder} castShadow receiveShadow>
              <meshStandardMaterial
                map={isShortBottom ? skinTextures.limbTexture : bottomLowerLegTexture}
                roughness={bottomMeta.fabricPattern === 'metal' ? 0.32 : 0.82}
                metalness={bottomMeta.fabricPattern === 'metal' ? 0.65 : 0.05}
              />
            </mesh>
            <mesh position={[0, -0.1875, 0]} geometry={geometries.legLowerSkin} castShadow receiveShadow>
              <meshStandardMaterial map={skinTextures.limbTexture} roughness={0.8} />
            </mesh>
            {!isShortBottom && (
              <mesh
                position={[0, -0.1875, 0]}
                geometry={geometries.pantLegLower}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial
                  map={bottomLowerLegTexture}
                  roughness={bottomMeta.fabricPattern === 'metal' ? 0.32 : 0.82}
                  metalness={bottomMeta.fabricPattern === 'metal' ? 0.65 : 0.05}
                />
              </mesh>
            )}
            {/* EQUIPPED 3D LEGGINGS LEFT KNEE GUARD & SHIN GREAVE */}
            {leggingsDef && (
              <group>
                <mesh position={[0, -0.02, 0.01]} castShadow>
                  <boxGeometry args={[0.286, 0.105, 0.29]} />
                  <meshStandardMaterial
                    color={leggingsDef.accentColor}
                    metalness={leggingsDef.metalness}
                    roughness={leggingsDef.roughness}
                  />
                </mesh>
                <mesh position={[0, -0.14, 0]} castShadow>
                  <boxGeometry args={[0.272, 0.175, 0.272]} />
                  <meshStandardMaterial
                    color={leggingsDef.primaryColor}
                    metalness={leggingsDef.metalness}
                    roughness={leggingsDef.roughness}
                  />
                </mesh>
              </group>
            )}
            {/* EQUIPPED 3D BOOTS LEFT ANKLE CUFF */}
            {bootsDef && (
              <mesh position={[0, -0.285, 0]} castShadow>
                <boxGeometry args={[0.292, 0.13, 0.292]} />
                <meshStandardMaterial
                  color={bootsDef.primaryColor}
                  metalness={bootsDef.metalness}
                  roughness={bootsDef.roughness}
                  emissive={bootsDef.glowColor ?? '#000000'}
                  emissiveIntensity={bootsDef.glowColor ? 0.14 : 0}
                />
              </mesh>
            )}
            {/* Tall Boot / Greave Shaft */}
            {isTallBoot && (
              <mesh position={[0, -0.15, 0]} geometry={geometries.bootShaftHigh} castShadow>
                <meshStandardMaterial
                  map={shoeTexture}
                  roughness={shoeMeta.fabricPattern === 'metal' ? 0.3 : 0.65}
                  metalness={shoeMeta.fabricPattern === 'metal' ? 0.72 : 0.1}
                />
              </mesh>
            )}
            {/* Fur Boot Cuff */}
            {cfg.shoeStyle === 'med_boots_nordic_fur' && (
              <mesh position={[0, -0.02, 0]} castShadow>
                <boxGeometry args={[0.295, 0.08, 0.295]} />
                <meshStandardMaterial color={cfg.shoeSoleHex} roughness={0.95} />
              </mesh>
            )}

            {/* Left Foot Group (Ankle Pivot at y = -0.36) */}
            <group ref={leftFootRef} position={[0, -0.36, 0]}>
              <mesh rotation={[0, 0, Math.PI / 2]} geometry={geometries.jointAnkleCylinder} castShadow>
                <meshStandardMaterial
                  map={activeShoeMap}
                  roughness={shoeMeta.fabricPattern === 'metal' ? 0.32 : 0.68}
                  metalness={shoeMeta.fabricPattern === 'metal' ? 0.72 : 0.08}
                />
              </mesh>
              <mesh position={[0, -0.015, 0.025]} geometry={geometries.shoeUpper} castShadow>
                <meshStandardMaterial
                  map={activeShoeMap}
                  roughness={shoeMeta.fabricPattern === 'metal' ? 0.3 : 0.62}
                  metalness={shoeMeta.fabricPattern === 'metal' ? 0.72 : 0.08}
                />
              </mesh>
              <mesh position={[0, -0.065, 0.025]} geometry={geometries.shoeSole} castShadow>
                <meshStandardMaterial color={cfg.shoeSoleHex} roughness={0.85} />
              </mesh>
              {/* EQUIPPED 3D BOOTS LEFT SABATON */}
              {bootsDef && (
                <group>
                  <mesh position={[0, -0.015, 0.028]} castShadow>
                    <boxGeometry args={[0.298, 0.105, 0.348]} />
                    <meshStandardMaterial
                      color={bootsDef.primaryColor}
                      metalness={bootsDef.metalness}
                      roughness={bootsDef.roughness}
                    />
                  </mesh>
                  <mesh position={[0, -0.068, 0.028]} castShadow>
                    <boxGeometry args={[0.308, 0.042, 0.358]} />
                    <meshStandardMaterial
                      color={bootsDef.trimColor}
                      metalness={bootsDef.metalness}
                      roughness={bootsDef.roughness}
                    />
                  </mesh>
                </group>
              )}
              {cfg.shoeStyle === 'ballet_flats' && (
                <group position={[0, 0.035, 0.145]}>
                  <mesh position={[-0.038, 0, 0]} rotation={[0, 0, 0.2]} castShadow>
                    <boxGeometry args={[0.065, 0.035, 0.028]} />
                    <meshStandardMaterial color={cfg.shoeSoleHex} roughness={0.45} />
                  </mesh>
                  <mesh position={[0.038, 0, 0]} rotation={[0, 0, -0.2]} castShadow>
                    <boxGeometry args={[0.065, 0.035, 0.028]} />
                    <meshStandardMaterial color={cfg.shoeSoleHex} roughness={0.45} />
                  </mesh>
                </group>
              )}
              {cfg.shoeStyle === 'heeled_ankle_boots' && (
                <group>
                  <mesh position={[0, -0.055, -0.095]} castShadow>
                    <boxGeometry args={[0.15, 0.075, 0.09]} />
                    <meshStandardMaterial color={cfg.shoeSoleHex} roughness={0.55} />
                  </mesh>
                  <mesh position={[0, 0.06, 0]} castShadow>
                    <boxGeometry args={[0.284, 0.09, 0.284]} />
                    <meshStandardMaterial map={activeShoeMap} roughness={0.6} />
                  </mesh>
                </group>
              )}
              {cfg.shoeStyle === 'princess_glass_heels' && (
                <group>
                  <mesh position={[0, -0.058, -0.105]} castShadow>
                    <boxGeometry args={[0.08, 0.095, 0.068]} />
                    <meshStandardMaterial color={cfg.shoeSoleHex} metalness={0.35} roughness={0.25} />
                  </mesh>
                  <mesh position={[0, 0.038, 0.155]} castShadow>
                    <boxGeometry args={[0.095, 0.045, 0.025]} />
                    <meshStandardMaterial color="#facc15" metalness={0.85} roughness={0.2} />
                  </mesh>
                </group>
              )}
            </group>
          </group>
        </group>

        {/* ================================================================= */}
        {/* RIGHT LEG (Articulated Thigh, Knee Calf & Ankle Foot with Ligaments) */}
        {/* ================================================================= */}
        <group ref={rightLegRef} position={[-0.125, -0.375, 0]}>
          {/* Flexible Hip Joint Socket Ligament (Seals Pelvis-to-Thigh Junction) */}
          <mesh rotation={[0, 0, Math.PI / 2]} geometry={geometries.jointHipCylinder} castShadow receiveShadow>
            <meshStandardMaterial map={isSkirtBottom ? skinTextures.limbTexture : bottomTexture} roughness={0.82} />
          </mesh>
          {/* Upper Leg Skin (Thigh) */}
          <mesh position={[0, -0.1875, 0]} geometry={geometries.legUpperSkin} castShadow receiveShadow>
            <meshStandardMaterial map={skinTextures.limbTexture} roughness={0.8} />
          </mesh>
          {/* Upper Pant / Shorts Shell */}
          {!isSkirtBottom && (
            <mesh
              position={[0, -0.1875, 0]}
              geometry={geometries.pantLegUpper}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial
                map={bottomTexture}
                roughness={bottomMeta.fabricPattern === 'metal' ? 0.32 : 0.82}
                metalness={bottomMeta.fabricPattern === 'metal' ? 0.65 : 0.05}
              />
            </mesh>
          )}
          {/* 3D Side Hip Tassets for Armored Knight Greaves */}
          {!isSkirtBottom && cfg.bottomStyle === 'med_knight_greaves' && (
            <mesh position={[-0.145, -0.18, 0]} geometry={geometries.cargoPocket3D} castShadow>
              <meshStandardMaterial map={bottomTexture} metalness={0.68} roughness={0.32} />
            </mesh>
          )}

          {/* EQUIPPED 3D LEGGINGS RIGHT THIGH & TASSET */}
          {leggingsDef && (
            <group>
              <mesh position={[0, -0.185, 0]} castShadow>
                <boxGeometry args={[0.278, 0.365, 0.278]} />
                <meshStandardMaterial
                  color={leggingsDef.primaryColor}
                  metalness={leggingsDef.metalness}
                  roughness={leggingsDef.roughness}
                  emissive={leggingsDef.glowColor ?? '#000000'}
                  emissiveIntensity={leggingsDef.glowColor ? 0.14 : 0}
                />
              </mesh>
              <mesh position={[-0.142, -0.105, 0]} castShadow>
                <boxGeometry args={[0.04, 0.21, 0.265]} />
                <meshStandardMaterial
                  color={leggingsDef.trimColor}
                  metalness={leggingsDef.metalness}
                  roughness={leggingsDef.roughness}
                />
              </mesh>
            </group>
          )}

          {/* Right Calf Group (Knee Pivot at y = -0.375) */}
          <group ref={rightCalfRef} position={[0, -0.375, 0]}>
            {/* Flexible Knee Joint Ligament (Patellar Tendon, seals knee bend) */}
            <mesh rotation={[0, 0, Math.PI / 2]} geometry={geometries.jointKneeCylinder} castShadow receiveShadow>
              <meshStandardMaterial
                map={isShortBottom ? skinTextures.limbTexture : bottomLowerLegTexture}
                roughness={bottomMeta.fabricPattern === 'metal' ? 0.32 : 0.82}
                metalness={bottomMeta.fabricPattern === 'metal' ? 0.65 : 0.05}
              />
            </mesh>
            <mesh position={[0, -0.1875, 0]} geometry={geometries.legLowerSkin} castShadow receiveShadow>
              <meshStandardMaterial map={skinTextures.limbTexture} roughness={0.8} />
            </mesh>
            {!isShortBottom && (
              <mesh
                position={[0, -0.1875, 0]}
                geometry={geometries.pantLegLower}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial
                  map={bottomLowerLegTexture}
                  roughness={bottomMeta.fabricPattern === 'metal' ? 0.32 : 0.82}
                  metalness={bottomMeta.fabricPattern === 'metal' ? 0.65 : 0.05}
                />
              </mesh>
            )}
            {/* EQUIPPED 3D LEGGINGS RIGHT KNEE GUARD & SHIN GREAVE */}
            {leggingsDef && (
              <group>
                <mesh position={[0, -0.02, 0.01]} castShadow>
                  <boxGeometry args={[0.286, 0.105, 0.29]} />
                  <meshStandardMaterial
                    color={leggingsDef.accentColor}
                    metalness={leggingsDef.metalness}
                    roughness={leggingsDef.roughness}
                  />
                </mesh>
                <mesh position={[0, -0.14, 0]} castShadow>
                  <boxGeometry args={[0.272, 0.175, 0.272]} />
                  <meshStandardMaterial
                    color={leggingsDef.primaryColor}
                    metalness={leggingsDef.metalness}
                    roughness={leggingsDef.roughness}
                  />
                </mesh>
              </group>
            )}
            {/* EQUIPPED 3D BOOTS RIGHT ANKLE CUFF */}
            {bootsDef && (
              <mesh position={[0, -0.285, 0]} castShadow>
                <boxGeometry args={[0.292, 0.13, 0.292]} />
                <meshStandardMaterial
                  color={bootsDef.primaryColor}
                  metalness={bootsDef.metalness}
                  roughness={bootsDef.roughness}
                  emissive={bootsDef.glowColor ?? '#000000'}
                  emissiveIntensity={bootsDef.glowColor ? 0.14 : 0}
                />
              </mesh>
            )}
            {/* Tall Boot / Greave Shaft */}
            {isTallBoot && (
              <mesh position={[0, -0.15, 0]} geometry={geometries.bootShaftHigh} castShadow>
                <meshStandardMaterial
                  map={shoeTexture}
                  roughness={shoeMeta.fabricPattern === 'metal' ? 0.3 : 0.65}
                  metalness={shoeMeta.fabricPattern === 'metal' ? 0.72 : 0.1}
                />
              </mesh>
            )}
            {/* Fur Boot Cuff */}
            {cfg.shoeStyle === 'med_boots_nordic_fur' && (
              <mesh position={[0, -0.02, 0]} castShadow>
                <boxGeometry args={[0.295, 0.08, 0.295]} />
                <meshStandardMaterial color={cfg.shoeSoleHex} roughness={0.95} />
              </mesh>
            )}

            {/* Right Foot Group (Ankle Pivot at y = -0.36) */}
            <group ref={rightFootRef} position={[0, -0.36, 0]}>
              <mesh rotation={[0, 0, Math.PI / 2]} geometry={geometries.jointAnkleCylinder} castShadow>
                <meshStandardMaterial
                  map={activeShoeMap}
                  roughness={shoeMeta.fabricPattern === 'metal' ? 0.32 : 0.68}
                  metalness={shoeMeta.fabricPattern === 'metal' ? 0.72 : 0.08}
                />
              </mesh>
              <mesh position={[0, -0.015, 0.025]} geometry={geometries.shoeUpper} castShadow>
                <meshStandardMaterial
                  map={activeShoeMap}
                  roughness={shoeMeta.fabricPattern === 'metal' ? 0.3 : 0.62}
                  metalness={shoeMeta.fabricPattern === 'metal' ? 0.72 : 0.08}
                />
              </mesh>
              <mesh position={[0, -0.065, 0.025]} geometry={geometries.shoeSole} castShadow>
                <meshStandardMaterial color={cfg.shoeSoleHex} roughness={0.85} />
              </mesh>
              {/* EQUIPPED 3D BOOTS RIGHT SABATON */}
              {bootsDef && (
                <group>
                  <mesh position={[0, -0.015, 0.028]} castShadow>
                    <boxGeometry args={[0.298, 0.105, 0.348]} />
                    <meshStandardMaterial
                      color={bootsDef.primaryColor}
                      metalness={bootsDef.metalness}
                      roughness={bootsDef.roughness}
                    />
                  </mesh>
                  <mesh position={[0, -0.068, 0.028]} castShadow>
                    <boxGeometry args={[0.308, 0.042, 0.358]} />
                    <meshStandardMaterial
                      color={bootsDef.trimColor}
                      metalness={bootsDef.metalness}
                      roughness={bootsDef.roughness}
                    />
                  </mesh>
                </group>
              )}
              {cfg.shoeStyle === 'ballet_flats' && (
                <group position={[0, 0.035, 0.145]}>
                  <mesh position={[-0.038, 0, 0]} rotation={[0, 0, 0.2]} castShadow>
                    <boxGeometry args={[0.065, 0.035, 0.028]} />
                    <meshStandardMaterial color={cfg.shoeSoleHex} roughness={0.45} />
                  </mesh>
                  <mesh position={[0.038, 0, 0]} rotation={[0, 0, -0.2]} castShadow>
                    <boxGeometry args={[0.065, 0.035, 0.028]} />
                    <meshStandardMaterial color={cfg.shoeSoleHex} roughness={0.45} />
                  </mesh>
                </group>
              )}
              {cfg.shoeStyle === 'heeled_ankle_boots' && (
                <group>
                  <mesh position={[0, -0.055, -0.095]} castShadow>
                    <boxGeometry args={[0.15, 0.075, 0.09]} />
                    <meshStandardMaterial color={cfg.shoeSoleHex} roughness={0.55} />
                  </mesh>
                  <mesh position={[0, 0.06, 0]} castShadow>
                    <boxGeometry args={[0.284, 0.09, 0.284]} />
                    <meshStandardMaterial map={activeShoeMap} roughness={0.6} />
                  </mesh>
                </group>
              )}
              {cfg.shoeStyle === 'princess_glass_heels' && (
                <group>
                  <mesh position={[0, -0.058, -0.105]} castShadow>
                    <boxGeometry args={[0.08, 0.095, 0.068]} />
                    <meshStandardMaterial color={cfg.shoeSoleHex} metalness={0.35} roughness={0.25} />
                  </mesh>
                  <mesh position={[0, 0.038, 0.155]} castShadow>
                    <boxGeometry args={[0.095, 0.045, 0.025]} />
                    <meshStandardMaterial color="#facc15" metalness={0.85} roughness={0.2} />
                  </mesh>
                </group>
              )}
            </group>
          </group>
        </group>
      </group>
      </group>
    </group>
  );
  })
);
Character.displayName = 'Character';
