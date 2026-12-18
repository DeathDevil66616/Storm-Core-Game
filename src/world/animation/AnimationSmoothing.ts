export function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smooth01(v: number): number {
  const c = clamp01(v);
  return c * c * (3 - 2 * c);
}

export function smootherstep01(v: number): number {
  const c = clamp01(v);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

export function smoothRange01(edge0: number, edge1: number, x: number): number {
  if (Math.abs(edge1 - edge0) < 1e-6) return x >= edge1 ? 1 : 0;
  return smooth01((x - edge0) / (edge1 - edge0));
}

export function rampDown01(start: number, end: number, x: number): number {
  return 1 - smoothRange01(start, end, x);
}

export interface JumpEvaluationInput {
  actionJump: boolean;
  actionJumpAt: number;
  nowMs: number;
  onGround: boolean;
  isFlying: boolean;
  isProneOrDive: boolean;
  inWaterOrLava: boolean;
  mountedOrSeated: boolean;
  velY: number;
  groundClearance: number;
  isMovingNow: boolean;
  jumpStartedMoving: boolean;
  maxAirBufferMs?: number;
  maxGroundedAgeMs?: number;
}

export interface JumpEvaluationResult {
  shouldJump: boolean;
  shouldConsumeJump: boolean;
  reason:
    | 'none'
    | 'execute'
    | 'blocked_state'
    | 'airborne_buffer_hold'
    | 'airborne_discarded'
    | 'stopped_midair_discarded'
    | 'stale_expired';
}

/**
 * Prevents mid-air repeated jump taps from latching indefinitely and causing
 * phantom/stationary jumps after landing, while preserving tight pre-land
 * jump buffering for intentional continuous hops.
 */
export function evaluateJumpExecution(input: JumpEvaluationInput): JumpEvaluationResult {
  if (!input.actionJump) {
    return { shouldJump: false, shouldConsumeJump: false, reason: 'none' };
  }

  if (input.isFlying || input.inWaterOrLava || input.mountedOrSeated || input.isProneOrDive) {
    return { shouldJump: false, shouldConsumeJump: true, reason: 'blocked_state' };
  }

  const maxAirBufferMs = input.maxAirBufferMs ?? 95;
  const maxGroundedAgeMs = input.maxGroundedAgeMs ?? 180;
  const ageMs = input.actionJumpAt > 0 ? Math.max(0, input.nowMs - input.actionJumpAt) : 0;

  if (!input.onGround) {
    if (input.jumpStartedMoving && !input.isMovingNow) {
      return { shouldJump: false, shouldConsumeJump: true, reason: 'stopped_midair_discarded' };
    }
    const nearLanding = input.velY < -0.5 && input.groundClearance <= 0.75;
    if (nearLanding && ageMs <= maxAirBufferMs) {
      return { shouldJump: false, shouldConsumeJump: false, reason: 'airborne_buffer_hold' };
    }
    return { shouldJump: false, shouldConsumeJump: true, reason: 'airborne_discarded' };
  }

  if (input.actionJumpAt > 0 && ageMs > maxGroundedAgeMs) {
    return { shouldJump: false, shouldConsumeJump: true, reason: 'stale_expired' };
  }

  if (input.jumpStartedMoving && !input.isMovingNow && ageMs > 36) {
    return { shouldJump: false, shouldConsumeJump: true, reason: 'stopped_midair_discarded' };
  }

  return { shouldJump: true, shouldConsumeJump: true, reason: 'execute' };
}

export interface ProneEntryProfile {
  entrySpeedNorm: number;
  duration: number;
  initialSlideSpeed: number;
}

/**
 * Computes realistic kinetic slide momentum and duration when going prone
 * from stationary, walk, run, or fast-sprint movement.
 */
export function computeProneEntryProfile(entrySpeed: number): ProneEntryProfile {
  const safeSpeed = Math.max(0, entrySpeed);
  const entrySpeedNorm = clamp01((safeSpeed - 0.8) / 10.0);
  const duration = lerpNum(0.42, 0.64, smootherstep01(entrySpeedNorm));
  const slideRetention = lerpNum(0.84, 0.90, entrySpeedNorm);
  const initialSlideSpeed = safeSpeed > 0.8 ? safeSpeed * slideRetention : 0;
  return {
    entrySpeedNorm,
    duration,
    initialSlideSpeed,
  };
}

export function evaluateProneEntrySpeed(
  elapsed: number,
  duration: number,
  initialSlideSpeed: number,
  crawlTargetSpeed: number
): number {
  if (initialSlideSpeed <= crawlTargetSpeed) {
    return crawlTargetSpeed;
  }
  const u = clamp01(elapsed / Math.max(0.05, duration));
  const decel = smootherstep01(clamp01((u - 0.04) / 0.92));
  return lerpNum(initialSlideSpeed, crawlTargetSpeed, decel);
}

export interface GroundVelocityStepOptions {
  dt: number;
  curVx: number;
  curVz: number;
  targetVx: number;
  targetVz: number;
  onGround: boolean;
  moving: boolean;
  isProne: boolean;
  isCrouching: boolean;
  isSprinting: boolean;
  proneSliding: boolean;
}

export function stepHorizontalVelocity(opts: GroundVelocityStepOptions): { vx: number; vz: number } {
  const { dt, curVx, curVz, targetVx, targetVz, onGround, moving, isProne, isCrouching, isSprinting, proneSliding } =
    opts;
  const safeDt = Math.max(0, Math.min(0.1, dt));
  if (safeDt <= 1e-6) {
    return { vx: curVx, vz: curVz };
  }

  const curSpeed = Math.hypot(curVx, curVz);
  const targetSpeed = Math.hypot(targetVx, targetVz);

  let rate: number;
  if (!onGround) {
    rate = moving ? 8.5 : 3.2;
  } else if (proneSliding) {
    rate = 14.0;
  } else if (!moving) {
    rate = isProne ? 11.5 : 16.5;
  } else {
    const dot = curVx * targetVx + curVz * targetVz;
    const isReversing = curSpeed > 0.6 && targetSpeed > 0.6 && dot < -0.15 * curSpeed * targetSpeed;
    if (isReversing) {
      rate = 20.0;
    } else if (isProne) {
      rate = 10.5;
    } else if (isCrouching) {
      rate = targetSpeed < curSpeed ? 9.5 : 13.5;
    } else if (targetSpeed < curSpeed - 0.5) {
      // Smooth kinetic glide when stepping down Fast Sprint -> Run -> Walk
      rate = 9.5;
    } else if (isSprinting) {
      rate = 14.0;
    } else {
      rate = 17.5;
    }
  }

  const alpha = 1 - Math.exp(-rate * safeDt);
  return {
    vx: curVx + (targetVx - curVx) * alpha,
    vz: curVz + (targetVz - curVz) * alpha,
  };
}

export interface HeadHorizonWeightInput {
  isRagdollActive: boolean;
  finisherActive: boolean;
  waterPoseW: number;
  dodgeBlend: number;
  desperateFallLerp: number;
  proneLerp: number;
  dolphinDiveLerp: number;
  proneGetupLerp: number;
  unconsciousLerp: number;
  targetBodyRotX: number;
  targetBodyRotZ: number;
}

export function computeContinuousHeadHorizonWeight(input: HeadHorizonWeightInput): number {
  if (input.isRagdollActive || input.finisherActive) return 0;
  const w =
    rampDown01(0.02, 0.25, input.waterPoseW) *
    rampDown01(0.02, 0.22, input.dodgeBlend) *
    rampDown01(0.04, 0.24, input.desperateFallLerp) *
    rampDown01(0.06, 0.34, input.proneLerp) *
    rampDown01(0.04, 0.28, input.dolphinDiveLerp) *
    rampDown01(0.04, 0.30, input.proneGetupLerp) *
    rampDown01(0.05, 0.28, input.unconsciousLerp) *
    rampDown01(0.55, 0.92, Math.abs(input.targetBodyRotX)) *
    rampDown01(0.45, 0.78, Math.abs(input.targetBodyRotZ));
  return clamp01(w);
}

export interface IkGateWeightInput {
  isRagdollActive: boolean;
  finisherActive: boolean;
  hasPreviewPose: boolean;
  isIdlePreview: boolean;
  hasGroundSampler: boolean;
  isGroundedEffective: boolean;
  locomotionW: number;
  waterPoseW: number;
  jumpLerp: number;
  controlledFallLerp: number;
  desperateFallLerp: number;
  stepDownLerp: number;
  landingLerp: number;
  stopBrakeLerp: number;
  dodgeBlend: number;
  counterAttackBlend: number;
  kickBlend: number;
  proneLerp: number;
  coverLerp: number;
  dolphinDiveLerp: number;
  proneGetupLerp: number;
  unconsciousLerp: number;
  heldUpLerp: number;
  combatStanceLegBlend: number;
  brawlerStanceLegBlend: number;
  totalStanceIkW: number;
  bowAimBlend: number;
  moveLerp: number;
}

export function computeContinuousIkGateWeights(input: IkGateWeightInput): {
  sharedBaseGate: number;
  footLockGate: number;
  stationaryPinGate: number;
} {
  if (input.isRagdollActive || input.finisherActive || !input.isGroundedEffective) {
    return { sharedBaseGate: 0, footLockGate: 0, stationaryPinGate: 0 };
  }

  const sharedBaseGate =
    smoothRange01(0.72, 0.94, input.locomotionW) *
    rampDown01(0.04, 0.22, input.waterPoseW) *
    rampDown01(0.02, 0.14, input.jumpLerp) *
    rampDown01(0.02, 0.14, input.controlledFallLerp) *
    rampDown01(0.02, 0.14, input.desperateFallLerp) *
    rampDown01(0.06, 0.24, input.stepDownLerp) *
    rampDown01(0.05, 0.22, input.landingLerp) *
    rampDown01(0.05, 0.22, input.stopBrakeLerp) *
    rampDown01(0.02, 0.14, input.dodgeBlend) *
    rampDown01(0.02, 0.14, input.counterAttackBlend) *
    rampDown01(0.02, 0.14, input.kickBlend) *
    rampDown01(0.03, 0.20, input.proneLerp) *
    rampDown01(0.04, 0.22, input.coverLerp) *
    rampDown01(0.03, 0.18, input.dolphinDiveLerp) *
    rampDown01(0.03, 0.18, input.proneGetupLerp) *
    rampDown01(0.03, 0.18, input.unconsciousLerp) *
    rampDown01(0.03, 0.18, input.heldUpLerp);

  const footLockGate =
    input.hasPreviewPose || !input.hasGroundSampler
      ? 0
      : sharedBaseGate *
        rampDown01(0.10, 0.36, input.combatStanceLegBlend) *
        rampDown01(0.10, 0.36, input.brawlerStanceLegBlend) *
        smoothRange01(0.10, 0.28, input.moveLerp);

  const stationaryPinGate =
    input.hasPreviewPose && !input.isIdlePreview
      ? 0
      : sharedBaseGate *
        rampDown01(0.01, 0.10, input.totalStanceIkW) *
        rampDown01(0.01, 0.10, input.brawlerStanceLegBlend) *
        rampDown01(0.02, 0.12, input.bowAimBlend) *
        rampDown01(0.02, 0.14, input.moveLerp);

  return {
    sharedBaseGate,
    footLockGate,
    stationaryPinGate,
  };
}

export interface DampingRatesInput {
  dodgeFastW: number;
  stealthTransW: number;
  combatSwingW: number;
  brawlerFastW: number;
  swordLegLockW: number;
  footLockW: number;
  sprintSurgeW: number;
  sprintSurgeIsFast: boolean;
  waterPoseW: number;
  ikLockedW: number;
  bowTransitionW: number;
  bowAimW: number;
  shieldBlockW: number;
  turnW: number;
  toolActiveW: number;
}

export interface BlendedDampingRates {
  bodyRate: number;
  limbRate: number;
  legRate: number;
  headRate: number;
  toolRate: number;
  scabbardRate: number;
}

/**
 * Smoothly blends skeletal damping rates without cliff discontinuities
 * (e.g., eliminates the 36 -> 95 jump when foot-lock activates).
 */
export function computeBlendedDampingRates(input: DampingRatesInput): BlendedDampingRates {
  const waterDamp = smoothRange01(0.18, 0.55, input.waterPoseW);
  const nonCombatMask = clamp01(1 - Math.max(input.dodgeFastW, input.ikLockedW, input.bowTransitionW));

  // Organic baseline rates softened slightly from robotic 34/32/36
  let bodyRate = lerpNum(28.0, 14.0, waterDamp * nonCombatMask);
  let limbRate = lerpNum(29.0, 15.0, waterDamp * nonCombatMask);
  let legRate = lerpNum(31.0, 15.0, waterDamp * nonCombatMask);
  let toolRate = lerpNum(24.0, 38.0, clamp01(input.toolActiveW));
  let scabbardRate = lerpNum(26.0, 50.0, clamp01(input.ikLockedW));

  const surgeRate = input.sprintSurgeIsFast ? 41.0 : 35.0;
  bodyRate = lerpNum(bodyRate, surgeRate, clamp01(input.sprintSurgeW) * 0.75);

  const lockBodyTarget = lerpNum(31.0, 38.0, clamp01(Math.max(input.swordLegLockW, input.footLockW)));
  bodyRate = lerpNum(bodyRate, lockBodyTarget, clamp01(Math.max(input.swordLegLockW, input.footLockW)));

  const footLegTarget = lerpNum(31.0, 56.0, clamp01(input.footLockW));
  legRate = lerpNum(legRate, footLegTarget, clamp01(input.footLockW));
  legRate = lerpNum(legRate, 39.0, clamp01(input.turnW));

  const combatUpperW = clamp01(Math.max(input.combatSwingW, input.brawlerFastW));
  bodyRate = lerpNum(bodyRate, 42.0, combatUpperW);
  limbRate = lerpNum(limbRate, 44.0, combatUpperW);
  legRate = lerpNum(legRate, 38.0, clamp01(Math.max(input.swordLegLockW, input.brawlerFastW)));

  const guardW = clamp01(Math.max(input.shieldBlockW, input.toolActiveW));
  limbRate = lerpNum(limbRate, 36.0, guardW * (1 - combatUpperW));

  bodyRate = lerpNum(bodyRate, 26.0, clamp01(input.stealthTransW));
  limbRate = lerpNum(limbRate, 27.0, clamp01(input.stealthTransW));
  legRate = lerpNum(legRate, 28.0, clamp01(input.stealthTransW));

  limbRate = lerpNum(limbRate, 26.0, clamp01(input.bowTransitionW));
  toolRate = lerpNum(toolRate, 28.0, clamp01(input.bowTransitionW));

  limbRate = lerpNum(limbRate, 48.0, clamp01(input.ikLockedW));
  toolRate = lerpNum(toolRate, 50.0, clamp01(input.ikLockedW));

  bodyRate = lerpNum(bodyRate, 50.0, clamp01(input.dodgeFastW));
  limbRate = lerpNum(limbRate, 46.0, clamp01(input.dodgeFastW));
  legRate = lerpNum(legRate, 46.0, clamp01(input.dodgeFastW));

  const headRate = lerpNum(bodyRate, 42.0, clamp01(input.bowAimW));

  return {
    bodyRate,
    limbRate,
    legRate,
    headRate,
    toolRate,
    scabbardRate,
  };
}
