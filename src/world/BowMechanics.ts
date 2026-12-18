export type BowStage =
  | 'idle'
  | 'equipping'
  | 'nock'
  | 'ready'
  | 'draw'
  | 'hold'
  | 'release'
  | 'return_arrow';

export type BowEmptyReason = 'none' | 'no_quiver' | 'no_arrows';

export interface BowMechanicsState {
  stage: BowStage;
  prevEquipped: boolean;
  hasArrow: boolean;
  autoNockPending: boolean;
  equipTimer: number;
  nockTimer: number;
  returnTimer: number;
  drawTime: number;
  drawForce: number;
  holdTime: number;
  releaseTimer: number;
  releaseRecoil: number;
  quickShotPending: boolean;
  emptyCooldown: number;
  creakPlayed: boolean;
  lastPressCount: number;
  lastCancelCount: number;
}

export interface BowStepInput {
  dt: number;
  bowEquipped: boolean;
  blocked: boolean;
  availableArrows: number;
  hasQuiver: boolean;
  holdingDraw: boolean;
  pressCount: number;
  cancelCount: number;
  quiverSpeedMult: number;
  consumeArrow: (amount: number) => boolean;
}

export interface BowStepEvents {
  startedEquip: boolean;
  startedNock: boolean;
  startedReturn: boolean;
  startedCreak: boolean;
  fired: boolean;
  fireCharge: number;
  emptyDryFire: BowEmptyReason;
  equipProgress: number;
  nockDuration: number;
  nockProgress: number;
  returnProgress: number;
  releaseProgress: number;
}

export const BOW_EQUIP_DURATION_S = 2.20;
export const BOW_BASE_NOCK_DURATION_S = 1.45;
export const BOW_RETURN_ARROW_DURATION_S = 1.15;
export const BOW_FULL_DRAW_DURATION_S = 1.0;
export const BOW_RELEASE_DURATION_S = 1.0;
export const BOW_QUICK_SHOT_LIFT_TIME_S = 0.065;
export const BOW_MIN_RELEASE_CHARGE = 0.12;
export const BOW_EMPTY_COOLDOWN_S = 0.75;

export function createBowMechanicsState(
  initialPressCount = 0,
  initialCancelCount = 0
): BowMechanicsState {
  return {
    stage: 'idle',
    prevEquipped: false,
    hasArrow: false,
    autoNockPending: false,
    equipTimer: 0,
    nockTimer: 0,
    returnTimer: 0,
    drawTime: 0,
    drawForce: 0,
    holdTime: 0,
    releaseTimer: 0,
    releaseRecoil: 0,
    quickShotPending: false,
    emptyCooldown: 0,
    creakPlayed: false,
    lastPressCount: initialPressCount,
    lastCancelCount: initialCancelCount,
  };
}

export function createBowStepEvents(): BowStepEvents {
  return {
    startedEquip: false,
    startedNock: false,
    startedReturn: false,
    startedCreak: false,
    fired: false,
    fireCharge: 0,
    emptyDryFire: 'none',
    equipProgress: 0,
    nockDuration: BOW_BASE_NOCK_DURATION_S,
    nockProgress: 0,
    returnProgress: 0,
    releaseProgress: 0,
  };
}

/**
 * Classic Minecraft parabolic bow charge curve over 1.0s: (f^2 + 2f) / 3.
 */
export function computeMinecraftBowForce(drawTimeSec: number): number {
  const f = Math.max(0, Math.min(1, drawTimeSec / BOW_FULL_DRAW_DURATION_S));
  return Math.max(0, Math.min(1, (f * f + 2.0 * f) / 3.0));
}

/**
 * Deterministic, zero-allocation authoritative bow equip, quiver arrow nock,
 * Minecraft draw curve, 1.0s post-release hold, arrow-return on cancel, and projectile trigger.
 */
export function stepBowMechanics(
  state: BowMechanicsState,
  input: BowStepInput,
  outEvents?: BowStepEvents
): BowStepEvents {
  const ev = outEvents ?? createBowStepEvents();
  ev.startedEquip = false;
  ev.startedNock = false;
  ev.startedReturn = false;
  ev.startedCreak = false;
  ev.fired = false;
  ev.fireCharge = 0;
  ev.emptyDryFire = 'none';

  const dt = Math.min(Math.max(0, input.dt), 0.1);
  const speedMult = Math.max(0.5, input.quiverSpeedMult || 1.0);
  const nockDuration = BOW_BASE_NOCK_DURATION_S / speedMult;
  ev.equipProgress = 0;
  ev.nockDuration = nockDuration;
  ev.nockProgress = 0;
  ev.returnProgress = 0;
  ev.releaseProgress = 0;

  if (state.emptyCooldown > 0) {
    state.emptyCooldown = Math.max(0, state.emptyCooldown - dt);
  }

  const pressNow = input.pressCount !== state.lastPressCount;
  const cancelNow = input.cancelCount !== state.lastCancelCount;
  state.lastPressCount = input.pressCount;
  state.lastCancelCount = input.cancelCount;

  if (!input.bowEquipped || input.blocked) {
    state.stage = 'idle';
    state.hasArrow = false;
    state.equipTimer = 0;
    state.nockTimer = 0;
    state.returnTimer = 0;
    state.drawTime = 0;
    state.drawForce = 0;
    state.holdTime = 0;
    state.quickShotPending = false;
    state.creakPlayed = false;
    if (!input.bowEquipped) {
      state.prevEquipped = false;
      state.autoNockPending = false;
      state.releaseTimer = 0;
      state.releaseRecoil = 0;
    } else if (state.releaseTimer > 0) {
      state.releaseTimer = Math.max(0, state.releaseTimer - dt);
      if (state.releaseTimer <= 0) state.releaseRecoil = 0;
    }
    return ev;
  }

  if (cancelNow) {
    state.quickShotPending = false;
  } else if (pressNow) {
    state.quickShotPending = true;
  }

  // Rising edge: bow freshly drawn from quiver / selected
  if (!state.prevEquipped) {
    state.prevEquipped = true;
    state.autoNockPending = true;
    state.hasArrow = false;
    state.nockTimer = 0;
    state.returnTimer = 0;
    state.drawTime = 0;
    state.drawForce = 0;
    state.holdTime = 0;
    state.creakPlayed = false;
    if (input.hasQuiver) {
      state.stage = 'equipping';
      state.equipTimer = 0;
      ev.startedEquip = true;
    } else if (input.availableArrows > 0) {
      state.autoNockPending = false;
      state.stage = 'nock';
      ev.startedNock = true;
    } else {
      state.autoNockPending = false;
      state.stage = 'ready';
    }
  }

  // 1. Slow unclip from quiver & R->L chest-front handoff
  if (state.stage === 'equipping') {
    state.equipTimer += dt;
    if (state.equipTimer >= BOW_EQUIP_DURATION_S) {
      state.equipTimer = 0;
      ev.equipProgress = 1;
      if (input.availableArrows > 0 && state.autoNockPending) {
        state.autoNockPending = false;
        state.stage = 'nock';
        state.nockTimer = 0;
        ev.startedNock = true;
      } else {
        state.autoNockPending = false;
        state.stage = 'ready';
      }
    } else {
      ev.equipProgress = Math.max(0, Math.min(1, state.equipTimer / BOW_EQUIP_DURATION_S));
      return ev;
    }
  }

  // 2. Post-shot release follow-through: strict 1.0s frozen hold before pulling next arrow
  if (state.stage === 'release') {
    state.releaseTimer = Math.max(0, state.releaseTimer - dt);
    ev.releaseProgress = Math.max(
      0,
      Math.min(1, 1 - state.releaseTimer / BOW_RELEASE_DURATION_S)
    );
    if (state.releaseTimer <= 0) {
      state.releaseTimer = 0;
      state.releaseRecoil = 0;
      ev.releaseProgress = 0;
      state.autoNockPending = true;
      if (input.availableArrows > 0) {
        state.autoNockPending = false;
        state.stage = 'nock';
        state.nockTimer = 0;
        ev.startedNock = true;
      } else {
        state.autoNockPending = false;
        state.stage = 'ready';
      }
    } else {
      return ev;
    }
  }

  // 3. Returning nocked arrow smoothly back to quiver when exiting aim
  if (state.stage === 'return_arrow') {
    state.returnTimer += dt;
    if (state.returnTimer >= BOW_RETURN_ARROW_DURATION_S) {
      state.returnTimer = 0;
      state.hasArrow = false;
      state.autoNockPending = false;
      ev.returnProgress = 1;
      state.stage = 'ready';
    } else {
      ev.returnProgress = Math.max(
        0,
        Math.min(1, state.returnTimer / BOW_RETURN_ARROW_DURATION_S)
      );
      return ev;
    }
  }

  // 4. Pulling an arrow straight up out of quiver and bringing it onto the bowstring
  if (state.stage === 'nock') {
    if (cancelNow) {
      state.stage = 'return_arrow';
      state.returnTimer = Math.max(
        0,
        (1 - Math.min(1, state.nockTimer / Math.max(0.05, nockDuration))) *
          BOW_RETURN_ARROW_DURATION_S *
          0.6
      );
      state.nockTimer = 0;
      state.hasArrow = false;
      state.autoNockPending = false;
      state.quickShotPending = false;
      ev.startedReturn = true;
      ev.returnProgress = Math.max(
        0,
        Math.min(1, state.returnTimer / BOW_RETURN_ARROW_DURATION_S)
      );
      return ev;
    }
    if (input.availableArrows <= 0) {
      state.nockTimer = 0;
      state.hasArrow = false;
      state.stage = 'ready';
      state.quickShotPending = false;
      return ev;
    }
    state.nockTimer += dt;
    if (state.nockTimer >= nockDuration) {
      state.hasArrow = true;
      state.nockTimer = 0;
      state.drawTime = 0;
      state.drawForce = 0;
      state.holdTime = 0;
      state.stage = input.holdingDraw || state.quickShotPending ? 'draw' : 'ready';
      ev.nockProgress = 1;
    } else {
      ev.nockProgress = Math.max(0, Math.min(1, state.nockTimer / Math.max(0.05, nockDuration)));
      return ev;
    }
  }

  // 5. Ready / Draw / Hold / Fire
  if (!state.hasArrow) {
    if (state.autoNockPending && input.availableArrows > 0) {
      state.autoNockPending = false;
      state.stage = 'nock';
      state.nockTimer = 0;
      state.creakPlayed = false;
      ev.startedNock = true;
      return ev;
    }

    if (input.holdingDraw || state.quickShotPending) {
      if (input.availableArrows > 0) {
        state.stage = 'nock';
        state.nockTimer = 0;
        state.drawTime = 0;
        state.drawForce = 0;
        state.holdTime = 0;
        state.creakPlayed = false;
        ev.startedNock = true;
      } else {
        state.stage = 'ready';
        state.quickShotPending = false;
        if ((pressNow || input.holdingDraw) && state.emptyCooldown <= 0) {
          state.emptyCooldown = BOW_EMPTY_COOLDOWN_S;
          ev.emptyDryFire = input.hasQuiver ? 'no_arrows' : 'no_quiver';
        }
      }
    } else {
      state.stage = 'ready';
      state.drawTime = 0;
      state.drawForce = 0;
      state.holdTime = 0;
    }
    return ev;
  }

  // Has arrow nocked at bowstring
  if (cancelNow) {
    state.stage = 'return_arrow';
    state.returnTimer = 0;
    state.hasArrow = false;
    state.autoNockPending = false;
    state.drawTime = 0;
    state.drawForce = 0;
    state.holdTime = 0;
    state.creakPlayed = false;
    state.quickShotPending = false;
    ev.startedReturn = true;
    return ev;
  }

  if (input.holdingDraw) {
    state.drawTime = Math.min(BOW_FULL_DRAW_DURATION_S, state.drawTime + dt);
    state.drawForce = computeMinecraftBowForce(state.drawTime);
    if (state.drawTime >= 0.08) {
      state.quickShotPending = false;
    }
    if (state.drawForce >= 0.24 && !state.creakPlayed) {
      state.creakPlayed = true;
      ev.startedCreak = true;
    }
    if (state.drawTime >= 0.995) {
      state.stage = 'hold';
      state.holdTime += dt;
    } else {
      state.stage = 'draw';
      state.holdTime = 0;
    }
  } else if (state.quickShotPending && state.drawTime < BOW_QUICK_SHOT_LIFT_TIME_S) {
    state.drawTime = Math.min(BOW_QUICK_SHOT_LIFT_TIME_S + 0.005, state.drawTime + dt * 1.5);
    state.drawForce = computeMinecraftBowForce(state.drawTime);
    state.stage = 'draw';
    state.holdTime = 0;
  } else if (state.stage === 'draw' || state.stage === 'hold' || state.quickShotPending) {
    const releaseCharge = Math.max(BOW_MIN_RELEASE_CHARGE, state.drawForce);
    state.quickShotPending = false;
    const consumed = input.consumeArrow(1);
    if (consumed) {
      ev.fired = true;
      ev.fireCharge = releaseCharge;
      state.stage = 'release';
      state.releaseTimer = BOW_RELEASE_DURATION_S;
      state.releaseRecoil = releaseCharge;
      state.hasArrow = false;
      state.drawTime = 0;
      state.drawForce = 0;
      state.holdTime = 0;
      state.creakPlayed = false;
      ev.releaseProgress = 0;
    } else {
      state.hasArrow = false;
      state.stage = 'ready';
      state.drawTime = 0;
      state.drawForce = 0;
      state.holdTime = 0;
      state.creakPlayed = false;
      if (state.emptyCooldown <= 0) {
        state.emptyCooldown = BOW_EMPTY_COOLDOWN_S;
        ev.emptyDryFire = input.hasQuiver ? 'no_arrows' : 'no_quiver';
      }
    }
  } else {
    if (input.availableArrows <= 0) {
      state.hasArrow = false;
    }
    state.stage = 'ready';
    state.drawTime = 0;
    state.drawForce = 0;
    state.holdTime = 0;
  }

  return ev;
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface QuatLike {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface StowedBowVisibilityInput {
  hasQuiverBow: boolean;
  bowInLeftHandVisible: boolean;
  bowInRightHandVisible: boolean;
}

/**
 * Unbreakable visibility invariant for the quiver-mounted bow on the character's back:
 * whenever a bow is equipped with a quiver and is not visibly held in either hand,
 * the stowed bow mesh on the quiver MUST remain visible.
 */
export function shouldShowStowedBowOnBack(input: StowedBowVisibilityInput): boolean {
  return Boolean(input.hasQuiverBow && !input.bowInLeftHandVisible && !input.bowInRightHandVisible);
}

function basisToQuat(
  m00: number,
  m01: number,
  m02: number,
  m10: number,
  m11: number,
  m12: number,
  m20: number,
  m21: number,
  m22: number,
  out: QuatLike
): void {
  const trace = m00 + m11 + m22;
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1.0);
    out.w = 0.25 / s;
    out.x = (m21 - m12) * s;
    out.y = (m02 - m20) * s;
    out.z = (m10 - m01) * s;
  } else if (m00 > m11 && m00 > m22) {
    const s = 2.0 * Math.sqrt(1.0 + m00 - m11 - m22);
    out.w = (m21 - m12) / s;
    out.x = 0.25 * s;
    out.y = (m01 + m10) / s;
    out.z = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = 2.0 * Math.sqrt(1.0 + m11 - m00 - m22);
    out.w = (m02 - m20) / s;
    out.x = (m01 + m10) / s;
    out.y = 0.25 * s;
    out.z = (m12 + m21) / s;
  } else {
    const s = 2.0 * Math.sqrt(1.0 + m22 - m00 - m11);
    out.w = (m10 - m01) / s;
    out.x = (m02 + m20) / s;
    out.y = (m12 + m21) / s;
    out.z = 0.25 * s;
  }
}

/**
 * Singularity-free analytical 2-bone arm IK solver outputting a continuous unit quaternion
 * (zero heap allocations, zero Euler gimbal-lock flips around +-90 deg).
 * Upper arm bone extends along local -Y; negative local X forearm rotation bends hand toward local +Z.
 */
export function solveTwoBoneArmIKQuat(
  shoulderPos: Vec3Like,
  targetHandPos: Vec3Like,
  poleDir: Vec3Like,
  L1: number,
  L2: number,
  outArmQuat: QuatLike
): number {
  const tx = targetHandPos.x - shoulderPos.x;
  const ty = targetHandPos.y - shoulderPos.y;
  const tz = targetHandPos.z - shoulderPos.z;
  const rawDist = Math.hypot(tx, ty, tz);
  if (rawDist < 1e-4) {
    outArmQuat.x = 0;
    outArmQuat.y = 0;
    outArmQuat.z = 0;
    outArmQuat.w = 1;
    return -0.5;
  }

  const invRaw = 1 / rawDist;
  const dx = tx * invRaw;
  const dy = ty * invRaw;
  const dz = tz * invRaw;

  const maxReach = L1 + L2 - 0.004;
  const minReach = Math.abs(L1 - L2) + 0.02;
  const d = Math.max(minReach, Math.min(maxReach, rawDist));

  const cosAlpha = Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)));
  const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));
  const cosElbow = Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2)));
  const forearmFlexX = -(Math.PI - Math.acos(cosElbow));

  const dotP = poleDir.x * dx + poleDir.y * dy + poleDir.z * dz;
  let px = poleDir.x - dx * dotP;
  let py = poleDir.y - dy * dotP;
  let pz = poleDir.z - dz * dotP;
  let pLenSq = px * px + py * py + pz * pz;
  if (pLenSq < 1e-6) {
    // Fallback perpendicular axis: try -Z, then +Y
    px = -dx * (-dz);
    py = -dy * (-dz);
    pz = -1 - dz * (-dz);
    pLenSq = px * px + py * py + pz * pz;
    if (pLenSq < 1e-6) {
      px = -dx * dy;
      py = 1 - dy * dy;
      pz = -dz * dy;
      pLenSq = px * px + py * py + pz * pz;
    }
  }
  const invPLen = 1 / Math.sqrt(Math.max(1e-12, pLenSq));
  px *= invPLen;
  py *= invPLen;
  pz *= invPLen;

  // uY points elbow -> shoulder (so bone's -Y points shoulder -> elbow)
  const uyX = -(cosAlpha * dx + sinAlpha * px);
  const uyY = -(cosAlpha * dy + sinAlpha * py);
  const uyZ = -(cosAlpha * dz + sinAlpha * pz);

  // Analytical unit tangent in elbow bend plane: continuous even at sinAlpha -> 0
  let uzX = sinAlpha * dx - cosAlpha * px;
  let uzY = sinAlpha * dy - cosAlpha * py;
  let uzZ = sinAlpha * dz - cosAlpha * pz;
  const invUz = 1 / Math.max(1e-8, Math.hypot(uzX, uzY, uzZ));
  uzX *= invUz;
  uzY *= invUz;
  uzZ *= invUz;

  // uX = uY x uZ (= d x pPerp)
  let uxX = uyY * uzZ - uyZ * uzY;
  let uxY = uyZ * uzX - uyX * uzZ;
  let uxZ = uyX * uzY - uyY * uzX;
  const invUx = 1 / Math.max(1e-8, Math.hypot(uxX, uxY, uxZ));
  uxX *= invUx;
  uxY *= invUx;
  uxZ *= invUx;

  basisToQuat(uxX, uyX, uzX, uxY, uyY, uzY, uxZ, uyZ, uzZ, outArmQuat);
  return forearmFlexX;
}

