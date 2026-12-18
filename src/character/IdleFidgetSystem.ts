import * as THREE from 'three';

export type IdleFidgetId =
  | 'scratch_head_nape'
  | 'scratch_cheek_chin'
  | 'scratch_ribs_torso'
  | 'quick_look_around'
  | 'sharp_over_shoulder_check'
  | 'kick_grass_pebble'
  | 'scuff_foot_ground'
  | 'stretch_overhead_yawn'
  | 'stretch_shoulder_neck_roll'
  | 'stretch_back_twist'
  | 'dust_off_shoulder_chest'
  | 'sigh_weight_shift_heel_tap'
  | 'holster_sword_hilt_rest'
  | 'holster_sword_half_draw_check'
  | 'holster_sword_belt_adjust'
  | 'holster_pickaxe_hip_rock'
  | 'holster_pickaxe_unhook_seat'
  | 'holster_axe_shoulder_tug'
  | 'holster_shovel_shoulder_check';

export type IdleHolsterIkMode =
  | 'none'
  | 'sword_left_hilt'
  | 'sword_half_draw'
  | 'sword_left_scabbard'
  | 'pickaxe_right_head'
  | 'axe_right_grip'
  | 'shovel_left_grip';

export interface IdleFidgetHolsterState {
  hasSheathedSword: boolean;
  hasSheathedPickaxe: boolean;
  hasSheathedAxe: boolean;
  hasSheathedShovel: boolean;
}

export const NO_IDLE_HOLSTERS: Readonly<IdleFidgetHolsterState> = {
  hasSheathedSword: false,
  hasSheathedPickaxe: false,
  hasSheathedAxe: false,
  hasSheathedShovel: false,
};

export interface IdleFidgetSample {
  bodyX: number;
  bodyYOffset: number;
  bodyZ: number;
  bodyRotX: number;
  bodyRotY: number;
  bodyRotZ: number;
  chestRotX: number;
  chestRotY: number;
  headRotX: number;
  headRotY: number;
  headRotZ: number;
  shoulderLiftL: number;
  shoulderLiftR: number;
  shoulderProL: number;
  shoulderProR: number;
  leftArmX: number;
  leftArmY: number;
  leftArmZ: number;
  leftForearmX: number;
  rightArmX: number;
  rightArmY: number;
  rightArmZ: number;
  rightForearmX: number;
  leftArmWeight: number;
  rightArmWeight: number;
  leftThighX: number;
  leftKneeX: number;
  leftFootX: number;
  leftLegY: number;
  leftLegZ: number;
  rightThighX: number;
  rightKneeX: number;
  rightFootX: number;
  rightLegY: number;
  rightLegZ: number;
  legWeight: number;
  gazeX: number;
  gazeY: number;
  gazeWeight: number;
  // Holster / Sheathed Weapon Interaction Fields
  holsterIkMode: IdleHolsterIkMode;
  holsterIkWeightL: number;
  holsterIkWeightR: number;
  holsterTargetOffsetX: number;
  holsterTargetOffsetY: number;
  holsterTargetOffsetZ: number;
  scabbardPosOffsetX: number;
  scabbardPosOffsetY: number;
  scabbardPosOffsetZ: number;
  scabbardRotOffsetX: number;
  scabbardRotOffsetY: number;
  scabbardRotOffsetZ: number;
  swordSlideY: number;
  pickHolsterPosX: number;
  pickHolsterPosY: number;
  pickHolsterRotZ: number;
  axeHolsterPosY: number;
  axeHolsterPosZ: number;
  shovelHolsterPosY: number;
  shovelHolsterPosZ: number;
}

export interface IdleFidgetRuntime {
  stillTimer: number;
  cooldownTimer: number;
  activeId: IdleFidgetId | null;
  elapsed: number;
  duration: number;
  sideSign: 1 | -1;
  lastId: IdleFidgetId | null;
  blend: number;
}

interface IdleFidgetDef {
  id: IdleFidgetId;
  duration: number;
  requiresEmptyRightHand?: boolean;
  requiresEmptyLeftHand?: boolean;
  requiresEmptyBothHands?: boolean;
  requiresHolster?: keyof IdleFidgetHolsterState;
  weight: number;
}

const IDLE_FIDGET_DEFS: readonly IdleFidgetDef[] = [
  { id: 'scratch_head_nape', duration: 3.1, weight: 1.2 },
  { id: 'scratch_cheek_chin', duration: 2.75, weight: 1.1 },
  { id: 'scratch_ribs_torso', duration: 2.85, weight: 1.0 },
  { id: 'quick_look_around', duration: 2.95, weight: 1.35 },
  { id: 'sharp_over_shoulder_check', duration: 2.65, weight: 1.15 },
  { id: 'kick_grass_pebble', duration: 3.05, weight: 1.3 },
  { id: 'scuff_foot_ground', duration: 3.65, weight: 1.35 },
  { id: 'stretch_overhead_yawn', duration: 4.05, requiresEmptyBothHands: true, weight: 1.25 },
  { id: 'stretch_shoulder_neck_roll', duration: 3.45, weight: 1.15 },
  { id: 'stretch_back_twist', duration: 3.35, requiresEmptyBothHands: true, weight: 1.05 },
  { id: 'dust_off_shoulder_chest', duration: 3.0, weight: 1.0 },
  { id: 'sigh_weight_shift_heel_tap', duration: 3.25, weight: 1.15 },
  // Holstered Weapon & Tool Idle Variants
  {
    id: 'holster_sword_hilt_rest',
    duration: 3.6,
    requiresHolster: 'hasSheathedSword',
    requiresEmptyLeftHand: true,
    weight: 2.5,
  },
  {
    id: 'holster_sword_half_draw_check',
    duration: 3.85,
    requiresHolster: 'hasSheathedSword',
    requiresEmptyBothHands: true,
    weight: 2.75,
  },
  {
    id: 'holster_sword_belt_adjust',
    duration: 3.15,
    requiresHolster: 'hasSheathedSword',
    requiresEmptyLeftHand: true,
    weight: 2.15,
  },
  {
    id: 'holster_pickaxe_hip_rock',
    duration: 3.4,
    requiresHolster: 'hasSheathedPickaxe',
    requiresEmptyRightHand: true,
    weight: 1.65,
  },
  {
    id: 'holster_pickaxe_unhook_seat',
    duration: 3.55,
    requiresHolster: 'hasSheathedPickaxe',
    requiresEmptyRightHand: true,
    weight: 1.55,
  },
  {
    id: 'holster_axe_shoulder_tug',
    duration: 3.05,
    requiresHolster: 'hasSheathedAxe',
    requiresEmptyRightHand: true,
    weight: 1.5,
  },
  {
    id: 'holster_shovel_shoulder_check',
    duration: 3.05,
    requiresHolster: 'hasSheathedShovel',
    requiresEmptyLeftHand: true,
    weight: 1.45,
  },
];

export const IDLE_INITIAL_WAIT_SEC = 10.0;
export const IDLE_MIN_INTERVAL_SEC = 10.0;
export const IDLE_MAX_INTERVAL_SEC = 30.0;

export function createIdleFidgetRuntime(): IdleFidgetRuntime {
  return {
    stillTimer: 0,
    cooldownTimer: IDLE_INITIAL_WAIT_SEC,
    activeId: null,
    elapsed: 0,
    duration: 3.0,
    sideSign: 1,
    lastId: null,
    blend: 0,
  };
}

export function createIdleFidgetSample(): IdleFidgetSample {
  return {
    bodyX: 0,
    bodyYOffset: 0,
    bodyZ: 0,
    bodyRotX: 0,
    bodyRotY: 0,
    bodyRotZ: 0,
    chestRotX: 0,
    chestRotY: 0,
    headRotX: 0,
    headRotY: 0,
    headRotZ: 0,
    shoulderLiftL: 0,
    shoulderLiftR: 0,
    shoulderProL: 0,
    shoulderProR: 0,
    leftArmX: 0,
    leftArmY: 0,
    leftArmZ: 0,
    leftForearmX: 0,
    rightArmX: 0,
    rightArmY: 0,
    rightArmZ: 0,
    rightForearmX: 0,
    leftArmWeight: 0,
    rightArmWeight: 0,
    leftThighX: 0,
    leftKneeX: 0,
    leftFootX: 0,
    leftLegY: 0,
    leftLegZ: 0,
    rightThighX: 0,
    rightKneeX: 0,
    rightFootX: 0,
    rightLegY: 0,
    rightLegZ: 0,
    legWeight: 0,
    gazeX: 0,
    gazeY: 0,
    gazeWeight: 0,
    holsterIkMode: 'none',
    holsterIkWeightL: 0,
    holsterIkWeightR: 0,
    holsterTargetOffsetX: 0,
    holsterTargetOffsetY: 0,
    holsterTargetOffsetZ: 0,
    scabbardPosOffsetX: 0,
    scabbardPosOffsetY: 0,
    scabbardPosOffsetZ: 0,
    scabbardRotOffsetX: 0,
    scabbardRotOffsetY: 0,
    scabbardRotOffsetZ: 0,
    swordSlideY: 0,
    pickHolsterPosX: 0,
    pickHolsterPosY: 0,
    pickHolsterRotZ: 0,
    axeHolsterPosY: 0,
    axeHolsterPosZ: 0,
    shovelHolsterPosY: 0,
    shovelHolsterPosZ: 0,
  };
}

function zeroSample(out: IdleFidgetSample): void {
  out.bodyX = 0;
  out.bodyYOffset = 0;
  out.bodyZ = 0;
  out.bodyRotX = 0;
  out.bodyRotY = 0;
  out.bodyRotZ = 0;
  out.chestRotX = 0;
  out.chestRotY = 0;
  out.headRotX = 0;
  out.headRotY = 0;
  out.headRotZ = 0;
  out.shoulderLiftL = 0;
  out.shoulderLiftR = 0;
  out.shoulderProL = 0;
  out.shoulderProR = 0;
  out.leftArmX = 0;
  out.leftArmY = 0;
  out.leftArmZ = 0;
  out.leftForearmX = 0;
  out.rightArmX = 0;
  out.rightArmY = 0;
  out.rightArmZ = 0;
  out.rightForearmX = 0;
  out.leftArmWeight = 0;
  out.rightArmWeight = 0;
  out.leftThighX = 0;
  out.leftKneeX = 0;
  out.leftFootX = 0;
  out.leftLegY = 0;
  out.leftLegZ = 0;
  out.rightThighX = 0;
  out.rightKneeX = 0;
  out.rightFootX = 0;
  out.rightLegY = 0;
  out.rightLegZ = 0;
  out.legWeight = 0;
  out.gazeX = 0;
  out.gazeY = 0;
  out.gazeWeight = 0;
  out.holsterIkMode = 'none';
  out.holsterIkWeightL = 0;
  out.holsterIkWeightR = 0;
  out.holsterTargetOffsetX = 0;
  out.holsterTargetOffsetY = 0;
  out.holsterTargetOffsetZ = 0;
  out.scabbardPosOffsetX = 0;
  out.scabbardPosOffsetY = 0;
  out.scabbardPosOffsetZ = 0;
  out.scabbardRotOffsetX = 0;
  out.scabbardRotOffsetY = 0;
  out.scabbardRotOffsetZ = 0;
  out.swordSlideY = 0;
  out.pickHolsterPosX = 0;
  out.pickHolsterPosY = 0;
  out.pickHolsterRotZ = 0;
  out.axeHolsterPosY = 0;
  out.axeHolsterPosZ = 0;
  out.shovelHolsterPosY = 0;
  out.shovelHolsterPosZ = 0;
}

function smooth01(x: number): number {
  const c = THREE.MathUtils.clamp(x, 0, 1);
  return c * c * (3 - 2 * c);
}

function smoother01(x: number): number {
  const c = THREE.MathUtils.clamp(x, 0, 1);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

/** Envelope 0 -> 1 over [0, riseEnd], holds 1 until fallStart, then 1 -> 0 over [fallStart, 1]. */
function windowBell(u: number, riseEnd: number, fallStart: number): number {
  if (u <= 0 || u >= 1) return 0;
  if (u < riseEnd) return smoother01(u / Math.max(0.001, riseEnd));
  if (u > fallStart) return 1 - smoother01((u - fallStart) / Math.max(0.001, 1 - fallStart));
  return 1;
}

export function rollNextIdleIntervalSec(rng: () => number = Math.random): number {
  return IDLE_MIN_INTERVAL_SEC + rng() * (IDLE_MAX_INTERVAL_SEC - IDLE_MIN_INTERVAL_SEC);
}

function pickRandomFidget(
  lastId: IdleFidgetId | null,
  hasRightHandItem: boolean,
  hasLeftShield: boolean,
  holsters: IdleFidgetHolsterState,
  rng: () => number = Math.random
): IdleFidgetDef {
  const bothEmpty = !hasRightHandItem && !hasLeftShield;
  let totalW = 0;
  for (let i = 0; i < IDLE_FIDGET_DEFS.length; i++) {
    const d = IDLE_FIDGET_DEFS[i];
    if (d.requiresEmptyBothHands && !bothEmpty) continue;
    if (d.requiresEmptyRightHand && hasRightHandItem) continue;
    if (d.requiresEmptyLeftHand && hasLeftShield) continue;
    if (d.requiresHolster && !holsters[d.requiresHolster]) continue;
    if (d.id === lastId) continue;
    totalW += d.weight;
  }
  let r = rng() * Math.max(0.001, totalW);
  for (let i = 0; i < IDLE_FIDGET_DEFS.length; i++) {
    const d = IDLE_FIDGET_DEFS[i];
    if (d.requiresEmptyBothHands && !bothEmpty) continue;
    if (d.requiresEmptyRightHand && hasRightHandItem) continue;
    if (d.requiresEmptyLeftHand && hasLeftShield) continue;
    if (d.requiresHolster && !holsters[d.requiresHolster]) continue;
    if (d.id === lastId) continue;
    r -= d.weight;
    if (r <= 0) return d;
  }
  return IDLE_FIDGET_DEFS[0];
}

/**
 * Steps the idle-fidget state machine and samples procedural offsets into `out` (zero-allocation).
 * - Waits 10 seconds stationary before first animation.
 * - Schedules each subsequent idle animation randomly between 10 and 30 seconds apart.
 * - Smoothly cancels back to 0 whenever the character moves or enters any active state.
 */
export function stepIdleFidget(
  rt: IdleFidgetRuntime,
  delta: number,
  eligible: boolean,
  hasRightHandItem: boolean,
  hasLeftShield: boolean,
  legLenScale: number,
  out: IdleFidgetSample,
  rng: () => number = Math.random,
  holsters: IdleFidgetHolsterState = NO_IDLE_HOLSTERS
): boolean {
  zeroSample(out);

  if (!eligible) {
    rt.stillTimer = 0;
    rt.cooldownTimer = IDLE_INITIAL_WAIT_SEC;
    rt.blend = THREE.MathUtils.damp(rt.blend, 0, 16.0, delta);
    if (rt.blend < 0.005) {
      rt.activeId = null;
      rt.elapsed = 0;
      rt.blend = 0;
      return false;
    }
  } else {
    rt.stillTimer += delta;
    if (!rt.activeId) {
      rt.cooldownTimer -= delta;
      if (rt.stillTimer >= IDLE_INITIAL_WAIT_SEC && rt.cooldownTimer <= 0) {
        const picked = pickRandomFidget(rt.lastId, hasRightHandItem, hasLeftShield, holsters, rng);
        rt.activeId = picked.id;
        rt.lastId = picked.id;
        rt.elapsed = 0;
        rt.duration = picked.duration;
        // Pick side intelligently so scratch/brush uses free hand when possible
        if (hasRightHandItem && !hasLeftShield) {
          rt.sideSign = 1; // left side free
        } else if (!hasRightHandItem && hasLeftShield) {
          rt.sideSign = -1; // right side free
        } else {
          rt.sideSign = rng() < 0.5 ? 1 : -1;
        }
      }
    }

    if (rt.activeId) {
      rt.elapsed += delta;
      rt.blend = THREE.MathUtils.damp(rt.blend, 1.0, 12.0, delta);
      if (rt.elapsed >= rt.duration) {
        rt.activeId = null;
        rt.elapsed = 0;
        rt.blend = 0;
        rt.cooldownTimer = rollNextIdleIntervalSec(rng);
        return false;
      }
    } else {
      rt.blend = THREE.MathUtils.damp(rt.blend, 0, 14.0, delta);
    }
  }

  if (!rt.activeId || rt.blend <= 0.003) {
    return false;
  }

  const u = THREE.MathUtils.clamp(rt.elapsed / Math.max(0.01, rt.duration), 0, 1);
  // side = +1 => Left limb / Left side; side = -1 => Right limb / Right side
  // Prefer free arm for one-handed gestures if right hand holds an item
  const freeArmSide: 1 | -1 = hasRightHandItem && !hasLeftShield ? 1 : !hasRightHandItem && hasLeftShield ? -1 : rt.sideSign;
  const s = rt.sideSign;

  switch (rt.activeId) {
    case 'scratch_head_nape': {
      const env = windowBell(u, 0.24, 0.74);
      const scratchPhase = Math.max(0, Math.min(1, (u - 0.22) / 0.52));
      const rub = Math.sin(scratchPhase * Math.PI * 5.0) * windowBell(u, 0.26, 0.72);
      const isLeft = freeArmSide > 0;
      out.bodyX = 0.018 * freeArmSide * env;
      out.bodyRotZ = -0.028 * freeArmSide * env;
      out.chestRotX = 0.04 * env;
      out.chestRotY = -0.08 * freeArmSide * env;
      out.headRotX = 0.16 * env + rub * 0.025;
      out.headRotY = -0.15 * freeArmSide * env;
      out.headRotZ = 0.12 * freeArmSide * env;
      out.gazeX = -0.35 * freeArmSide * env;
      out.gazeY = 0.25 * env;
      out.gazeWeight = env * 0.85;

      if (isLeft) {
        out.shoulderLiftL = 0.032 * env;
        out.leftArmX = -2.26 + rub * 0.14;
        out.leftArmY = -0.22;
        out.leftArmZ = 0.36 + rub * 0.05;
        out.leftForearmX = -1.72 - rub * 0.18;
        out.leftArmWeight = env;
      } else {
        out.shoulderLiftR = 0.032 * env;
        out.rightArmX = -2.26 + rub * 0.14;
        out.rightArmY = 0.22;
        out.rightArmZ = -(0.36 + rub * 0.05);
        out.rightForearmX = -1.72 - rub * 0.18;
        out.rightArmWeight = env;
      }
      break;
    }

    case 'scratch_cheek_chin': {
      const env = windowBell(u, 0.24, 0.74);
      const scratchPhase = Math.max(0, Math.min(1, (u - 0.22) / 0.52));
      const rub = Math.sin(scratchPhase * Math.PI * 5.0) * windowBell(u, 0.26, 0.72);
      const isLeft = freeArmSide > 0;
      out.bodyX = -0.016 * freeArmSide * env;
      out.bodyRotZ = 0.024 * freeArmSide * env;
      out.chestRotX = -0.03 * env;
      out.chestRotY = 0.07 * freeArmSide * env;
      out.headRotX = -0.06 * env + rub * 0.02;
      out.headRotY = 0.18 * freeArmSide * env;
      out.headRotZ = -0.10 * freeArmSide * env;
      out.gazeX = 0.42 * freeArmSide * env;
      out.gazeY = -0.32 * env;
      out.gazeWeight = env * 0.9;

      if (isLeft) {
        out.shoulderLiftL = 0.018 * env;
        out.shoulderProL = 0.022 * env;
        out.leftArmX = -1.32 + rub * 0.09;
        out.leftArmY = -0.34;
        out.leftArmZ = 0.12;
        out.leftForearmX = -1.88 - rub * 0.16;
        out.leftArmWeight = env;
      } else {
        out.shoulderLiftR = 0.018 * env;
        out.shoulderProR = 0.022 * env;
        out.rightArmX = -1.32 + rub * 0.09;
        out.rightArmY = 0.34;
        out.rightArmZ = -0.12;
        out.rightForearmX = -1.88 - rub * 0.16;
        out.rightArmWeight = env;
      }
      break;
    }

    case 'scratch_ribs_torso': {
      const env = windowBell(u, 0.24, 0.74);
      const scratchPhase = Math.max(0, Math.min(1, (u - 0.22) / 0.52));
      const rub = Math.sin(scratchPhase * Math.PI * 6.0) * windowBell(u, 0.25, 0.72);
      const isLeft = freeArmSide > 0;
      out.chestRotX = 0.06 * env;
      out.chestRotY = -0.12 * freeArmSide * env;
      out.headRotX = 0.28 * env;
      out.headRotY = -0.22 * freeArmSide * env;
      out.gazeX = -0.25 * freeArmSide * env;
      out.gazeY = 0.48 * env;
      out.gazeWeight = env * 0.85;

      if (isLeft) {
        out.shoulderProL = 0.024 * env;
        out.leftArmX = -0.58 + rub * 0.12;
        out.leftArmY = -0.58;
        out.leftArmZ = 0.14;
        out.leftForearmX = -1.28 - rub * 0.18;
        out.leftArmWeight = env;
      } else {
        out.shoulderProR = 0.024 * env;
        out.rightArmX = -0.58 + rub * 0.12;
        out.rightArmY = 0.58;
        out.rightArmZ = -0.14;
        out.rightForearmX = -1.28 - rub * 0.18;
        out.rightArmWeight = env;
      }
      break;
    }

    case 'quick_look_around': {
      // Quick snappy glance to one side with chest/body follow-through, brief secondary check opposite, settle
      let lookYaw = 0;
      let bodyTurn = 0;
      let chestTurn = 0;
      let lookPitch = 0;
      if (u < 0.16) {
        const p = smoother01(u / 0.16);
        lookYaw = s * 0.68 * p;
        chestTurn = s * 0.30 * p;
        bodyTurn = s * 0.18 * p;
        lookPitch = -0.05 * p;
      } else if (u < 0.44) {
        lookYaw = s * 0.68;
        chestTurn = s * 0.30;
        bodyTurn = s * 0.18;
        lookPitch = -0.05;
      } else if (u < 0.62) {
        const p = smoother01((u - 0.44) / 0.18);
        lookYaw = THREE.MathUtils.lerp(s * 0.68, -s * 0.44, p);
        chestTurn = THREE.MathUtils.lerp(s * 0.30, -s * 0.16, p);
        bodyTurn = THREE.MathUtils.lerp(s * 0.18, -s * 0.08, p);
        lookPitch = THREE.MathUtils.lerp(-0.05, 0.03, p);
      } else if (u < 0.78) {
        lookYaw = -s * 0.44;
        chestTurn = -s * 0.16;
        bodyTurn = -s * 0.08;
        lookPitch = 0.03;
      } else {
        const p = smoother01((u - 0.78) / 0.22);
        lookYaw = THREE.MathUtils.lerp(-s * 0.44, 0, p);
        chestTurn = THREE.MathUtils.lerp(-s * 0.16, 0, p);
        bodyTurn = THREE.MathUtils.lerp(-s * 0.08, 0, p);
        lookPitch = THREE.MathUtils.lerp(0.03, 0, p);
      }
      const env = windowBell(u, 0.12, 0.85);
      out.bodyRotY = bodyTurn;
      out.bodyRotZ = -bodyTurn * 0.12;
      out.chestRotY = chestTurn;
      out.chestRotX = lookPitch * 0.35;
      out.headRotY = lookYaw;
      out.headRotX = lookPitch;
      out.headRotZ = -lookYaw * 0.08;
      // Subtle foot pivot matching hip rotation
      out.leftLegY = bodyTurn * 0.45;
      out.rightLegY = bodyTurn * 0.45;
      out.leftKneeX = 0.06 * env;
      out.rightKneeX = 0.06 * env;
      out.leftThighX = -0.03 * env;
      out.rightThighX = -0.03 * env;
      out.leftFootX = -0.03 * env;
      out.rightFootX = -0.03 * env;
      out.legWeight = env * 0.8;
      out.gazeX = THREE.MathUtils.clamp(lookYaw * 1.15, -1, 1);
      out.gazeY = lookPitch * 1.4;
      out.gazeWeight = env;
      break;
    }

    case 'sharp_over_shoulder_check': {
      // Quick startled/alert over-the-shoulder look back
      let turnFrac = 0;
      if (u < 0.18) {
        turnFrac = smoother01(u / 0.18);
      } else if (u < 0.62) {
        turnFrac = 1.0;
      } else {
        turnFrac = 1 - smoother01((u - 0.62) / 0.38);
      }
      out.bodyRotY = s * 0.26 * turnFrac;
      out.bodyRotZ = -s * 0.035 * turnFrac;
      out.chestRotY = s * 0.44 * turnFrac;
      out.chestRotX = -0.04 * turnFrac;
      out.headRotY = s * 0.92 * turnFrac;
      out.headRotX = -0.03 * turnFrac;
      out.headRotZ = -s * 0.08 * turnFrac;
      out.shoulderProL = -s * 0.018 * turnFrac;
      out.shoulderProR = s * 0.018 * turnFrac;
      out.leftLegY = s * 0.18 * turnFrac;
      out.rightLegY = s * 0.18 * turnFrac;
      out.leftKneeX = 0.08 * turnFrac;
      out.rightKneeX = 0.08 * turnFrac;
      out.leftThighX = -0.04 * turnFrac;
      out.rightThighX = -0.04 * turnFrac;
      out.leftFootX = -0.04 * turnFrac;
      out.rightFootX = -0.04 * turnFrac;
      out.legWeight = turnFrac;
      out.gazeX = s * 0.9 * turnFrac;
      out.gazeY = -0.06 * turnFrac;
      out.gazeWeight = turnFrac;
      break;
    }

    case 'kick_grass_pebble': {
      // Shift weight onto stance leg, look down at grass, flick/kick foot lightly twice
      const env = windowBell(u, 0.20, 0.78);
      const kick1 = u >= 0.20 && u < 0.48 ? Math.sin(smooth01((u - 0.20) / 0.28) * Math.PI) : 0;
      const kick2 = u >= 0.48 && u < 0.76 ? Math.sin(smooth01((u - 0.48) / 0.28) * Math.PI) : 0;
      const cockBack =
        (u >= 0.14 && u < 0.30 ? Math.sin(((u - 0.14) / 0.16) * Math.PI) : 0) +
        (u >= 0.44 && u < 0.58 ? Math.sin(((u - 0.44) / 0.14) * Math.PI) * 0.85 : 0);
      const kickTotal = Math.max(kick1, kick2 * 0.85);
      const isLeftActive = s > 0;

      // Shift hips over the STANCE leg (opposite active leg)
      out.bodyX = -s * 0.048 * env;
      out.bodyYOffset = -0.014 * legLenScale * env;
      out.bodyRotZ = s * 0.045 * env;
      out.bodyRotX = 0.04 * env - kickTotal * 0.03;
      out.chestRotX = 0.10 * env;
      out.chestRotY = -s * 0.08 * env;
      out.headRotX = 0.46 * env;
      out.headRotY = s * 0.14 * env;
      out.gazeX = s * 0.22 * env;
      out.gazeY = 0.72 * env;
      out.gazeWeight = env;

      // Stance leg gently absorbs weight
      const stThigh = -0.08 * env;
      const stKnee = 0.16 * env;
      const stFoot = -0.08 * env;
      const stLegZ = -s * 0.04 * env;

      // Active leg cocks back slightly then flicks gently through grass
      const actThigh = 0.18 * cockBack - 0.34 * kickTotal - 0.06 * env;
      const actKnee = 0.42 * cockBack + 0.48 * kickTotal + 0.12 * env;
      const actFoot = -0.18 * kickTotal + 0.12 * cockBack;
      const actLegZ = s * (0.06 * env + 0.04 * kickTotal);
      const actLegY = s * 0.08 * kickTotal;

      if (isLeftActive) {
        out.leftThighX = actThigh;
        out.leftKneeX = actKnee;
        out.leftFootX = actFoot;
        out.leftLegZ = actLegZ;
        out.leftLegY = actLegY;
        out.rightThighX = stThigh;
        out.rightKneeX = stKnee;
        out.rightFootX = stFoot;
        out.rightLegZ = stLegZ;
      } else {
        out.rightThighX = actThigh;
        out.rightKneeX = actKnee;
        out.rightFootX = actFoot;
        out.rightLegZ = actLegZ;
        out.rightLegY = actLegY;
        out.leftThighX = stThigh;
        out.leftKneeX = stKnee;
        out.leftFootX = stFoot;
        out.leftLegZ = stLegZ;
      }
      out.legWeight = env;

      // Subtle relaxed arm counterbalance when hands are empty
      if (!hasLeftShield) {
        out.leftArmX = 0.08 * env + (isLeftActive ? kickTotal * 0.14 : -kickTotal * 0.10);
        out.leftArmZ = 0.14 * env;
        out.leftForearmX = -0.22 * env;
        out.leftArmWeight = env * 0.7;
      }
      if (!hasRightHandItem) {
        out.rightArmX = 0.08 * env + (isLeftActive ? -kickTotal * 0.10 : kickTotal * 0.14);
        out.rightArmZ = -0.14 * env;
        out.rightForearmX = -0.22 * env;
        out.rightArmWeight = env * 0.7;
      }
      break;
    }

    case 'scuff_foot_ground': {
      // Shift onto stance leg, look straight down at foot, rub/scuff sole across dirt & grass
      const env = windowBell(u, 0.20, 0.80);
      const scrubWindow = windowBell(u, 0.24, 0.76);
      const rubCycle = Math.max(0, Math.min(1, (u - 0.18) / 0.64));
      const sideSweep = Math.sin(rubCycle * Math.PI * 5.0) * scrubWindow;
      const fwdBackSweep = Math.cos(rubCycle * Math.PI * 2.5) * scrubWindow;
      const isLeftActive = s > 0;

      out.bodyX = -s * 0.056 * env;
      out.bodyYOffset = -0.020 * legLenScale * env;
      out.bodyRotZ = s * 0.052 * env - sideSweep * 0.018;
      out.bodyRotX = 0.055 * env;
      out.chestRotX = 0.14 * env;
      out.chestRotY = -s * 0.10 * env + sideSweep * 0.05;
      out.headRotX = 0.54 * env;
      out.headRotY = s * 0.16 * env + sideSweep * 0.08;
      out.gazeX = s * 0.24 * env + sideSweep * 0.14;
      out.gazeY = 0.82 * env;
      out.gazeWeight = env;

      const stThigh = -0.10 * env;
      const stKnee = 0.20 * env;
      const stFoot = -0.10 * env;
      const stLegZ = -s * 0.045 * env;

      // Active foot reaches slightly forward so toes skim ground, sweeping side-to-side & rotating ankle
      const actThigh = (-0.25 + fwdBackSweep * 0.08) * env;
      const actKnee = (0.32 - fwdBackSweep * 0.06) * env;
      const actFoot = (0.14 - fwdBackSweep * 0.08) * env;
      const actLegZ = s * 0.10 * env + sideSweep * 0.11;
      const actLegY = s * 0.10 * env + sideSweep * 0.24;

      if (isLeftActive) {
        out.leftThighX = actThigh;
        out.leftKneeX = actKnee;
        out.leftFootX = actFoot;
        out.leftLegZ = actLegZ;
        out.leftLegY = actLegY;
        out.rightThighX = stThigh;
        out.rightKneeX = stKnee;
        out.rightFootX = stFoot;
        out.rightLegZ = stLegZ;
      } else {
        out.rightThighX = actThigh;
        out.rightKneeX = actKnee;
        out.rightFootX = actFoot;
        out.rightLegZ = actLegZ;
        out.rightLegY = actLegY;
        out.leftThighX = stThigh;
        out.leftKneeX = stKnee;
        out.leftFootX = stFoot;
        out.leftLegZ = stLegZ;
      }
      out.legWeight = env;

      if (!hasLeftShield) {
        out.leftArmX = 0.06 * env;
        out.leftArmZ = 0.15 * env;
        out.leftForearmX = -0.24 * env;
        out.leftArmWeight = env * 0.65;
      }
      if (!hasRightHandItem) {
        out.rightArmX = 0.06 * env;
        out.rightArmZ = -0.15 * env;
        out.rightForearmX = -0.24 * env;
        out.rightArmWeight = env * 0.65;
      }
      break;
    }

    case 'stretch_overhead_yawn': {
      // Deep big stretch: arms reach overhead, ribs open, slight arch back, gentle side sway, relaxed exhale
      const rise = smooth01(u / 0.30);
      const holdEnv = windowBell(u, 0.28, 0.72);
      const sway = Math.sin(Math.max(0, Math.min(1, (u - 0.28) / 0.44)) * Math.PI * 2.0) * holdEnv;

      out.bodyYOffset = 0.016 * legLenScale * holdEnv;
      out.bodyZ = 0.028 * holdEnv;
      out.bodyRotX = -0.075 * holdEnv;
      out.bodyRotZ = sway * 0.045;
      out.chestRotX = -0.20 * holdEnv;
      out.chestRotY = sway * 0.12;
      out.headRotX = -0.28 * holdEnv;
      out.headRotZ = sway * 0.07;
      out.gazeX = sway * 0.25;
      out.gazeY = -0.48 * holdEnv;
      out.gazeWeight = holdEnv;

      out.shoulderLiftL = 0.042 * holdEnv;
      out.shoulderLiftR = 0.042 * holdEnv;

      // Arms sweep up overhead and bend gently at apex
      const armReach = -2.86 * holdEnv - 0.08 * Math.sin(rise * Math.PI) * (u < 0.5 ? 1 : 0);
      const forearmBend = -0.24 - 0.32 * holdEnv;
      out.leftArmX = armReach + sway * 0.08;
      out.leftArmY = -0.18 * holdEnv;
      out.leftArmZ = 0.30 * holdEnv;
      out.leftForearmX = forearmBend;
      out.leftArmWeight = holdEnv;

      out.rightArmX = armReach - sway * 0.08;
      out.rightArmY = 0.18 * holdEnv;
      out.rightArmZ = -0.30 * holdEnv;
      out.rightForearmX = forearmBend;
      out.rightArmWeight = holdEnv;
      break;
    }

    case 'stretch_shoulder_neck_roll': {
      // Slow neck tilt side-to-side + backward shoulder rolls + loose forearm shake
      const env = windowBell(u, 0.18, 0.82);
      const neckWave = Math.sin(u * Math.PI * 2.0) * env;
      const shAngle = u * Math.PI * 4.0;
      const shLift = Math.sin(shAngle) * 0.030 * env;
      const shPro = Math.cos(shAngle) * 0.024 * env;

      out.chestRotX = -0.05 * env + Math.sin(shAngle) * 0.03 * env;
      out.headRotZ = 0.26 * neckWave;
      out.headRotY = -0.14 * neckWave;
      out.headRotX = 0.08 * Math.abs(neckWave);
      out.shoulderLiftL = shLift;
      out.shoulderLiftR = shLift;
      out.shoulderProL = shPro;
      out.shoulderProR = shPro;
      out.gazeX = -0.25 * neckWave;
      out.gazeY = 0.10 * env;
      out.gazeWeight = env * 0.7;

      if (!hasLeftShield) {
        out.leftArmX = 0.12 * Math.cos(shAngle) * env;
        out.leftArmZ = 0.14 * env;
        out.leftForearmX = -0.26 * env;
        out.leftArmWeight = env * 0.75;
      }
      if (!hasRightHandItem) {
        out.rightArmX = 0.12 * Math.cos(shAngle) * env;
        out.rightArmZ = -0.14 * env;
        out.rightForearmX = -0.26 * env;
        out.rightArmWeight = env * 0.75;
      }
      break;
    }

    case 'stretch_back_twist': {
      // Twisting upper torso left then right with bent arms to stretch lower back
      const env = windowBell(u, 0.18, 0.82);
      const twist = Math.sin(u * Math.PI * 2.0) * env;

      out.bodyYOffset = -0.018 * legLenScale * env;
      out.bodyRotY = twist * 0.18;
      out.chestRotY = twist * 0.48;
      out.chestRotX = 0.04 * env;
      out.headRotY = twist * 0.28;
      out.gazeX = twist * 0.45;
      out.gazeWeight = env * 0.85;

      out.leftThighX = -0.08 * env;
      out.leftKneeX = 0.16 * env;
      out.leftFootX = -0.08 * env;
      out.leftLegZ = 0.05 * env;
      out.rightThighX = -0.08 * env;
      out.rightKneeX = 0.16 * env;
      out.rightFootX = -0.08 * env;
      out.rightLegZ = -0.05 * env;
      out.legWeight = env * 0.85;

      out.leftArmX = -0.62 - twist * 0.14;
      out.leftArmY = -0.18 + twist * 0.25;
      out.leftArmZ = 0.28;
      out.leftForearmX = -1.16;
      out.leftArmWeight = env;

      out.rightArmX = -0.62 + twist * 0.14;
      out.rightArmY = 0.18 + twist * 0.25;
      out.rightArmZ = -0.28;
      out.rightForearmX = -1.16;
      out.rightArmWeight = env;
      break;
    }

    case 'dust_off_shoulder_chest': {
      // Turn head to inspect shoulder/collar, reach opposite hand across and brush twice
      const env = windowBell(u, 0.22, 0.76);
      const brushPhase = Math.max(0, Math.min(1, (u - 0.24) / 0.50));
      const swipe = Math.sin(brushPhase * Math.PI * 4.0) * windowBell(u, 0.24, 0.74);
      const useLeftHand = freeArmSide > 0; // Left hand dusts Right shoulder, or Right hand dusts Left shoulder

      out.chestRotY = -0.12 * freeArmSide * env;
      out.chestRotX = 0.06 * env;
      out.headRotY = -0.44 * freeArmSide * env;
      out.headRotX = 0.34 * env;
      out.gazeX = -0.42 * freeArmSide * env;
      out.gazeY = 0.45 * env;
      out.gazeWeight = env;

      if (useLeftHand) {
        out.shoulderProL = 0.028 * env;
        out.leftArmX = -0.92 + swipe * 0.18;
        out.leftArmY = -0.62 - swipe * 0.12;
        out.leftArmZ = 0.08;
        out.leftForearmX = -1.32 - swipe * 0.18;
        out.leftArmWeight = env;
      } else {
        out.shoulderProR = 0.028 * env;
        out.rightArmX = -0.92 + swipe * 0.18;
        out.rightArmY = 0.62 + swipe * 0.12;
        out.rightArmZ = -0.08;
        out.rightForearmX = -1.32 - swipe * 0.18;
        out.rightArmWeight = env;
      }
      break;
    }

    case 'sigh_weight_shift_heel_tap': {
      // Shift hip lazily onto one leg, deep sigh chest rise/fall, free foot taps toe twice
      const env = windowBell(u, 0.22, 0.78);
      const sigh = Math.sin(smooth01(Math.min(1, u / 0.55)) * Math.PI);
      const tap1 = u >= 0.28 && u < 0.50 ? Math.sin(((u - 0.28) / 0.22) * Math.PI) : 0;
      const tap2 = u >= 0.52 && u < 0.74 ? Math.sin(((u - 0.52) / 0.22) * Math.PI) : 0;
      const tap = Math.max(tap1, tap2);
      const isLeftTap = s > 0;

      out.bodyX = -s * 0.044 * env;
      out.bodyYOffset = -0.015 * legLenScale * env + sigh * 0.010 * legLenScale;
      out.bodyRotZ = s * 0.045 * env;
      out.chestRotX = -0.09 * sigh + 0.05 * env;
      out.headRotX = -0.08 * sigh + 0.10 * env;
      out.headRotY = -s * 0.14 * env;
      out.headRotZ = s * 0.05 * env;
      out.shoulderLiftL = 0.024 * sigh;
      out.shoulderLiftR = 0.024 * sigh;
      out.gazeX = -s * 0.30 * env;
      out.gazeY = 0.12 * env;
      out.gazeWeight = env * 0.8;

      const stThigh = -0.08 * env;
      const stKnee = 0.16 * env;
      const stFoot = -0.08 * env;
      const actThigh = -0.14 * env;
      const actKnee = 0.26 * env;
      const actFoot = -0.12 * env - 0.24 * tap;

      if (isLeftTap) {
        out.leftThighX = actThigh;
        out.leftKneeX = actKnee;
        out.leftFootX = actFoot;
        out.leftLegZ = 0.06 * env;
        out.rightThighX = stThigh;
        out.rightKneeX = stKnee;
        out.rightFootX = stFoot;
        out.rightLegZ = -0.04 * env;
      } else {
        out.rightThighX = actThigh;
        out.rightKneeX = actKnee;
        out.rightFootX = actFoot;
        out.rightLegZ = -0.06 * env;
        out.leftThighX = stThigh;
        out.leftKneeX = stKnee;
        out.leftFootX = stFoot;
        out.leftLegZ = 0.04 * env;
      }
      out.legWeight = env;

      if (!hasLeftShield) {
        out.leftArmX = 0.04 * env;
        out.leftArmY = -0.18 * env;
        out.leftArmZ = 0.18 * env;
        out.leftForearmX = -0.46 * env;
        out.leftArmWeight = env * 0.75;
      }
      if (!hasRightHandItem) {
        out.rightArmX = 0.04 * env;
        out.rightArmY = 0.18 * env;
        out.rightArmZ = -0.18 * env;
        out.rightForearmX = -0.46 * env;
        out.rightArmWeight = env * 0.75;
      }
      break;
    }

    case 'holster_sword_hilt_rest': {
      // Rest left hand naturally on sword pommel/hilt, gentle pommel fidget/tap while scanning
      const env = windowBell(u, 0.22, 0.78);
      const tapPhase = Math.max(0, Math.min(1, (u - 0.26) / 0.48));
      const pat = Math.sin(tapPhase * Math.PI * 4.0) * windowBell(u, 0.26, 0.74);
      const scan = Math.sin(u * Math.PI * 2.0) * env;

      out.bodyX = -0.028 * env;
      out.bodyYOffset = -0.010 * legLenScale * env;
      out.bodyRotZ = 0.032 * env;
      out.chestRotY = 0.08 * env;
      out.chestRotX = 0.03 * env;
      out.headRotY = 0.22 * scan;
      out.headRotX = 0.06 * env;
      out.shoulderLiftL = -0.012 * env;
      out.gazeX = 0.44 * scan;
      out.gazeY = 0.08 * env;
      out.gazeWeight = env * 0.85;

      out.holsterIkMode = 'sword_left_hilt';
      out.holsterIkWeightL = env;
      out.holsterTargetOffsetX = 0.014;
      out.holsterTargetOffsetY = pat * 0.024;
      out.holsterTargetOffsetZ = 0.015;
      out.scabbardRotOffsetX = -0.11 * env - pat * 0.04;
      out.scabbardRotOffsetZ = 0.05 * env;
      break;
    }

    case 'holster_sword_half_draw_check': {
      // Left hand steadies scabbard while right hand reaches across, half-draws sword ~13cm, inspects blade, clicks back
      const env = windowBell(u, 0.20, 0.80);
      let slide = 0;
      let seatDip = 0;
      if (u >= 0.24 && u < 0.42) {
        slide = smooth01((u - 0.24) / 0.18) * 0.13;
      } else if (u >= 0.42 && u < 0.60) {
        slide = 0.13;
      } else if (u >= 0.60 && u < 0.74) {
        const push = smooth01((u - 0.60) / 0.14);
        slide = (1 - push) * 0.13;
        seatDip = Math.sin(push * Math.PI);
      }

      out.bodyYOffset = -0.014 * legLenScale * env;
      out.bodyRotY = 0.08 * env;
      out.chestRotY = 0.14 * env;
      out.chestRotX = 0.08 * env;
      out.shoulderProL = 0.022 * env;
      out.shoulderProR = 0.028 * env;
      out.headRotX = 0.36 * env;
      out.headRotY = 0.34 * env;
      out.headRotZ = -0.07 * env;
      out.gazeX = 0.48 * env;
      out.gazeY = 0.62 * env;
      out.gazeWeight = env;

      out.holsterIkMode = 'sword_half_draw';
      out.holsterIkWeightL = env;
      out.holsterIkWeightR = env;
      out.scabbardPosOffsetX = -0.09 * env;
      out.scabbardPosOffsetY = 0.10 * env - seatDip * 0.022;
      out.scabbardPosOffsetZ = 0.14 * env;
      out.scabbardRotOffsetX = 0.36 * env;
      out.scabbardRotOffsetZ = 0.36 * env;
      out.swordSlideY = slide;
      break;
    }

    case 'holster_sword_belt_adjust': {
      // Left hand grabs scabbard throat/body, tugs and adjusts belt weight twice while glancing down
      const env = windowBell(u, 0.20, 0.78);
      const tugPhase = Math.max(0, Math.min(1, (u - 0.22) / 0.52));
      const tug = Math.max(0, Math.sin(tugPhase * Math.PI * 3.0)) * windowBell(u, 0.22, 0.76);

      out.bodyRotZ = -0.028 * env;
      out.chestRotY = 0.10 * env;
      out.chestRotX = 0.06 * env;
      out.headRotX = 0.32 * env;
      out.headRotY = 0.34 * env;
      out.gazeX = 0.45 * env;
      out.gazeY = 0.56 * env;
      out.gazeWeight = env * 0.9;

      out.holsterIkMode = 'sword_left_scabbard';
      out.holsterIkWeightL = env;
      out.scabbardPosOffsetY = 0.036 * env + tug * 0.034;
      out.scabbardPosOffsetZ = 0.035 * env;
      out.scabbardRotOffsetX = 0.15 * env + tug * 0.11;
      out.scabbardRotOffsetZ = -0.06 * env;
      break;
    }

    case 'holster_pickaxe_hip_rock': {
      // Right hand rests on pickaxe head/collar on right hip and rocks it lightly in its leather ring
      const env = windowBell(u, 0.20, 0.80);
      const rockPhase = Math.max(0, Math.min(1, (u - 0.20) / 0.58));
      const rock = Math.sin(rockPhase * Math.PI * 4.0) * windowBell(u, 0.22, 0.78);

      out.bodyX = 0.030 * env;
      out.bodyYOffset = -0.010 * legLenScale * env;
      out.bodyRotZ = -0.034 * env;
      out.chestRotY = -0.08 * env;
      out.chestRotX = 0.04 * env;
      out.shoulderLiftR = -0.016 * env;
      out.headRotX = 0.28 * env;
      out.headRotY = -0.34 * env;
      out.gazeX = -0.45 * env;
      out.gazeY = 0.52 * env;
      out.gazeWeight = env * 0.9;

      out.holsterIkMode = 'pickaxe_right_head';
      out.holsterIkWeightR = env;
      out.holsterTargetOffsetY = 0.015;
      out.holsterTargetOffsetZ = 0.020;
      out.pickHolsterRotZ = rock * 0.14 - 0.04 * env;
      out.pickHolsterPosY = Math.abs(rock) * 0.014;
      break;
    }

    case 'holster_pickaxe_unhook_seat': {
      // Right hand grabs pickaxe collar, lifts it ~9cm up out of belt ring to check, then seats it back firmly
      const env = windowBell(u, 0.18, 0.82);
      let lift = 0;
      let bounce = 0;
      if (u >= 0.22 && u < 0.42) {
        lift = smooth01((u - 0.22) / 0.20);
      } else if (u >= 0.42 && u < 0.62) {
        lift = 1.0;
      } else if (u >= 0.62 && u < 0.78) {
        const drop = smooth01((u - 0.62) / 0.16);
        lift = 1 - drop;
        bounce = Math.sin(drop * Math.PI) * 0.012;
      }

      out.bodyRotZ = -0.026 * env;
      out.chestRotY = -0.10 * env;
      out.chestRotX = 0.05 * env;
      out.shoulderLiftR = 0.026 * lift - 0.014 * env;
      out.headRotX = 0.34 * env;
      out.headRotY = -0.38 * env;
      out.gazeX = -0.50 * env;
      out.gazeY = 0.58 * env;
      out.gazeWeight = env;

      out.holsterIkMode = 'pickaxe_right_head';
      out.holsterIkWeightR = env;
      out.holsterTargetOffsetY = -0.075;
      out.pickHolsterPosX = -0.032 * lift;
      out.pickHolsterPosY = 0.095 * lift - bounce;
      out.pickHolsterRotZ = -0.11 * lift;
      break;
    }

    case 'holster_axe_shoulder_tug': {
      // Right hand reaches behind right shoulder to axe grip, tugs twice to verify latch strap
      const env = windowBell(u, 0.22, 0.76);
      const tugPhase = Math.max(0, Math.min(1, (u - 0.24) / 0.50));
      const tug = Math.max(0, Math.sin(tugPhase * Math.PI * 3.0)) * windowBell(u, 0.25, 0.74);

      out.chestRotY = -0.12 * env;
      out.chestRotX = 0.05 * env;
      out.headRotY = 0.16 * env;
      out.headRotX = -0.06 * env;
      out.gazeX = 0.30 * env;
      out.gazeY = -0.15 * env;
      out.gazeWeight = env * 0.75;

      out.holsterIkMode = 'axe_right_grip';
      out.holsterIkWeightR = env;
      out.axeHolsterPosY = tug * 0.034;
      out.axeHolsterPosZ = -tug * 0.016;
      break;
    }

    case 'holster_shovel_shoulder_check': {
      // Left hand reaches behind left shoulder to shovel D-grip, nudges and seats it in back cradle
      const env = windowBell(u, 0.22, 0.76);
      const tugPhase = Math.max(0, Math.min(1, (u - 0.24) / 0.50));
      const tug = Math.max(0, Math.sin(tugPhase * Math.PI * 3.0)) * windowBell(u, 0.25, 0.74);

      out.chestRotY = 0.12 * env;
      out.chestRotX = 0.05 * env;
      out.headRotY = -0.16 * env;
      out.headRotX = -0.06 * env;
      out.gazeX = -0.30 * env;
      out.gazeY = -0.15 * env;
      out.gazeWeight = env * 0.75;

      out.holsterIkMode = 'shovel_left_grip';
      out.holsterIkWeightL = env;
      out.shovelHolsterPosY = tug * 0.034;
      out.shovelHolsterPosZ = -tug * 0.015;
      break;
    }
  }

  // Apply master blend multiplier cleanly so cancelling mid-animation glides smoothly back to neutral
  const b = rt.blend;
  if (b < 0.999) {
    out.bodyX *= b;
    out.bodyYOffset *= b;
    out.bodyZ *= b;
    out.bodyRotX *= b;
    out.bodyRotY *= b;
    out.bodyRotZ *= b;
    out.chestRotX *= b;
    out.chestRotY *= b;
    out.headRotX *= b;
    out.headRotY *= b;
    out.headRotZ *= b;
    out.shoulderLiftL *= b;
    out.shoulderLiftR *= b;
    out.shoulderProL *= b;
    out.shoulderProR *= b;
    out.leftArmWeight *= b;
    out.rightArmWeight *= b;
    out.legWeight *= b;
    out.gazeWeight *= b;
    out.holsterIkWeightL *= b;
    out.holsterIkWeightR *= b;
    out.scabbardPosOffsetX *= b;
    out.scabbardPosOffsetY *= b;
    out.scabbardPosOffsetZ *= b;
    out.scabbardRotOffsetX *= b;
    out.scabbardRotOffsetY *= b;
    out.scabbardRotOffsetZ *= b;
    out.swordSlideY *= b;
    out.pickHolsterPosX *= b;
    out.pickHolsterPosY *= b;
    out.pickHolsterRotZ *= b;
    out.axeHolsterPosY *= b;
    out.axeHolsterPosZ *= b;
    out.shovelHolsterPosY *= b;
    out.shovelHolsterPosZ *= b;
  }

  return true;
}
