import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateJumpExecution,
  computeProneEntryProfile,
  evaluateProneEntrySpeed,
  stepHorizontalVelocity,
  computeContinuousHeadHorizonWeight,
  computeContinuousIkGateWeights,
  computeBlendedDampingRates,
} from '../src/world/animation/AnimationSmoothing';

test('evaluateJumpExecution prevents phantom stationary hops after repeated mid-air jumps', () => {
  const base = {
    actionJump: true,
    actionJumpAt: 1000,
    nowMs: 1020,
    onGround: false,
    isFlying: false,
    isProneOrDive: false,
    inWaterOrLava: false,
    mountedOrSeated: false,
    velY: 3.5,
    groundClearance: 1.4,
    isMovingNow: true,
    jumpStartedMoving: true,
  };

  // Mid-air tap high off ground or ascending -> immediately discarded
  const ascRes = evaluateJumpExecution(base);
  assert.equal(ascRes.shouldJump, false);
  assert.equal(ascRes.shouldConsumeJump, true);
  assert.equal(ascRes.reason, 'airborne_discarded');

  // High off ground even while descending -> discarded
  const highDescRes = evaluateJumpExecution({
    ...base,
    velY: -4.0,
    groundClearance: 1.2,
  });
  assert.equal(highDescRes.shouldJump, false);
  assert.equal(highDescRes.shouldConsumeJump, true);
  assert.equal(highDescRes.reason, 'airborne_discarded');

  // Moving jump followed by releasing movement mid-air -> discarded even near ground
  const stoppedMidairRes = evaluateJumpExecution({
    ...base,
    velY: -2.0,
    groundClearance: 0.4,
    isMovingNow: false,
    jumpStartedMoving: true,
  });
  assert.equal(stoppedMidairRes.shouldJump, false);
  assert.equal(stoppedMidairRes.shouldConsumeJump, true);
  assert.equal(stoppedMidairRes.reason, 'stopped_midair_discarded');

  // Moving jump, landed, movement released while latch slightly aged (> 36ms) -> discarded
  const landedAfterStopRes = evaluateJumpExecution({
    ...base,
    onGround: true,
    nowMs: 1060,
    velY: 0,
    groundClearance: 0,
    isMovingNow: false,
    jumpStartedMoving: true,
  });
  assert.equal(landedAfterStopRes.shouldJump, false);
  assert.equal(landedAfterStopRes.shouldConsumeJump, true);
  assert.equal(landedAfterStopRes.reason, 'stopped_midair_discarded');
});

test('evaluateJumpExecution expires stale latches and preserves tight intentional pre-land hops', () => {
  // Tight pre-land hop while descending near ground (<= 95ms) holds buffer
  const holdRes = evaluateJumpExecution({
    actionJump: true,
    actionJumpAt: 1000,
    nowMs: 1065,
    onGround: false,
    isFlying: false,
    isProneOrDive: false,
    inWaterOrLava: false,
    mountedOrSeated: false,
    velY: -2.4,
    groundClearance: 0.45,
    isMovingNow: true,
    jumpStartedMoving: true,
  });
  assert.equal(holdRes.shouldJump, false);
  assert.equal(holdRes.shouldConsumeJump, false);
  assert.equal(holdRes.reason, 'airborne_buffer_hold');

  // Same near-ground pre-land tap once older than 95ms expires instead of holding
  const expiredAirRes = evaluateJumpExecution({
    actionJump: true,
    actionJumpAt: 1000,
    nowMs: 1120,
    onGround: false,
    isFlying: false,
    isProneOrDive: false,
    inWaterOrLava: false,
    mountedOrSeated: false,
    velY: -2.4,
    groundClearance: 0.45,
    isMovingNow: true,
    jumpStartedMoving: true,
  });
  assert.equal(expiredAirRes.shouldJump, false);
  assert.equal(expiredAirRes.shouldConsumeJump, true);
  assert.equal(expiredAirRes.reason, 'airborne_discarded');

  // Stale grounded latch (> 180ms) expires cleanly
  const staleGroundRes = evaluateJumpExecution({
    actionJump: true,
    actionJumpAt: 1000,
    nowMs: 1220,
    onGround: true,
    isFlying: false,
    isProneOrDive: false,
    inWaterOrLava: false,
    mountedOrSeated: false,
    velY: 0,
    groundClearance: 0,
    isMovingNow: false,
    jumpStartedMoving: false,
  });
  assert.equal(staleGroundRes.shouldJump, false);
  assert.equal(staleGroundRes.shouldConsumeJump, true);
  assert.equal(staleGroundRes.reason, 'stale_expired');

  // Intentional grounded stationary jump executes cleanly
  const intentionalRes = evaluateJumpExecution({
    actionJump: true,
    actionJumpAt: 1000,
    nowMs: 1016,
    onGround: true,
    isFlying: false,
    isProneOrDive: false,
    inWaterOrLava: false,
    mountedOrSeated: false,
    velY: 0,
    groundClearance: 0,
    isMovingNow: false,
    jumpStartedMoving: false,
  });
  assert.equal(intentionalRes.shouldJump, true);
  assert.equal(intentionalRes.shouldConsumeJump, true);
  assert.equal(intentionalRes.reason, 'execute');
});

test('computeProneEntryProfile and evaluateProneEntrySpeed give kinetic momentum scaling across walk/run/fast-sprint', () => {
  const stationary = computeProneEntryProfile(0);
  const walk = computeProneEntryProfile(3.7);
  const run = computeProneEntryProfile(7.2);
  const fastSprint = computeProneEntryProfile(10.8);

  assert.equal(stationary.initialSlideSpeed, 0);
  assert.ok(stationary.duration >= 0.41 && stationary.duration <= 0.43);

  assert.ok(walk.duration < run.duration && run.duration < fastSprint.duration);
  assert.ok(fastSprint.duration <= 0.65);
  assert.ok(walk.initialSlideSpeed < run.initialSlideSpeed && run.initialSlideSpeed < fastSprint.initialSlideSpeed);

  // Evaluate monotonic smooth deceleration from initial slide speed down to crawl speed (1.5)
  const crawlSpeed = 1.5;
  let prevSpeed = evaluateProneEntrySpeed(0, fastSprint.duration, fastSprint.initialSlideSpeed, crawlSpeed);
  assert.equal(prevSpeed, fastSprint.initialSlideSpeed);

  for (let step = 1; step <= 24; step++) {
    const t = (step / 24) * fastSprint.duration;
    const speed = evaluateProneEntrySpeed(t, fastSprint.duration, fastSprint.initialSlideSpeed, crawlSpeed);
    assert.ok(speed <= prevSpeed + 1e-6, `Expected monotonic deceleration at step ${step}: ${speed} <= ${prevSpeed}`);
    assert.ok(speed >= crawlSpeed - 1e-6);
    prevSpeed = speed;
  }
  assert.ok(Math.abs(prevSpeed - crawlSpeed) < 1e-4);
});

test('stepHorizontalVelocity smoothly ramps acceleration, gear steps, and deceleration without 1-frame snaps', () => {
  // Accelerate from rest smoothly
  let vx = 0;
  let vz = 0;
  for (let i = 0; i < 4; i++) {
    const next = stepHorizontalVelocity({
      dt: 1 / 60,
      curVx: vx,
      curVz: vz,
      targetVx: 7.2,
      targetVz: 0,
      onGround: true,
      moving: true,
      isProne: false,
      isCrouching: false,
      isSprinting: true,
      proneSliding: false,
    });
    assert.ok(next.vx > vx && next.vx < 7.2, `Frame ${i} should ramp smoothly (${next.vx})`);
    vx = next.vx;
    vz = next.vz;
  }

  // Stepping down Fast Sprint (10.8) -> Walk (3.7) should glide rather than snap to 3.7 on frame 1
  const stepDown = stepHorizontalVelocity({
    dt: 1 / 60,
    curVx: 10.8,
    curVz: 0,
    targetVx: 3.7,
    targetVz: 0,
    onGround: true,
    moving: true,
    isProne: false,
    isCrouching: false,
    isSprinting: false,
    proneSliding: false,
  });
  assert.ok(stepDown.vx > 8.0 && stepDown.vx < 10.8);

  // Stopping to rest decelerates smoothly rather than zeroing in 1 frame
  let stopVx = 7.2;
  const firstStopFrame = stepHorizontalVelocity({
    dt: 1 / 60,
    curVx: stopVx,
    curVz: 0,
    targetVx: 0,
    targetVz: 0,
    onGround: true,
    moving: false,
    isProne: false,
    isCrouching: false,
    isSprinting: false,
    proneSliding: false,
  });
  assert.ok(firstStopFrame.vx > 4.0 && firstStopFrame.vx < 7.2);

  // Converges close to 0 after ~0.35s
  stopVx = firstStopFrame.vx;
  for (let i = 0; i < 25; i++) {
    stopVx = stepHorizontalVelocity({
      dt: 1 / 60,
      curVx: stopVx,
      curVz: 0,
      targetVx: 0,
      targetVz: 0,
      onGround: true,
      moving: false,
      isProne: false,
      isCrouching: false,
      isSprinting: false,
      proneSliding: false,
    }).vx;
  }
  assert.ok(stopVx < 0.15, `Expected clean decay toward 0, got ${stopVx}`);
});

test('continuous head horizon, IK gate, and skeletal damping helpers avoid abrupt step discontinuities', () => {
  // Head horizon weight transitions smoothly from 1 to 0 as proneLerp rises
  let prevHeadW = 1;
  for (let i = 0; i <= 20; i++) {
    const proneLerp = i / 20;
    const w = computeContinuousHeadHorizonWeight({
      isRagdollActive: false,
      finisherActive: false,
      waterPoseW: 0,
      dodgeBlend: 0,
      desperateFallLerp: 0,
      proneLerp,
      dolphinDiveLerp: 0,
      proneGetupLerp: 0,
      unconsciousLerp: 0,
      targetBodyRotX: 0,
      targetBodyRotZ: 0,
    });
    assert.ok(w <= prevHeadW + 1e-6);
    assert.ok(Math.abs(w - prevHeadW) < 0.35, `Abrupt head weight step at proneLerp=${proneLerp}`);
    prevHeadW = w;
  }
  assert.equal(prevHeadW, 0);

  // IK gate weights cross-fade smoothly with moveLerp around 0.02..0.28 without boolean cliffs
  let prevFootGate = 0;
  let prevPinGate = 1;
  for (let i = 0; i <= 30; i++) {
    const moveLerp = (i / 30) * 0.4;
    const gates = computeContinuousIkGateWeights({
      isRagdollActive: false,
      finisherActive: false,
      hasPreviewPose: false,
      isIdlePreview: false,
      hasGroundSampler: true,
      isGroundedEffective: true,
      locomotionW: 1,
      waterPoseW: 0,
      jumpLerp: 0,
      controlledFallLerp: 0,
      desperateFallLerp: 0,
      stepDownLerp: 0,
      landingLerp: 0,
      stopBrakeLerp: 0,
      dodgeBlend: 0,
      counterAttackBlend: 0,
      kickBlend: 0,
      proneLerp: 0,
      coverLerp: 0,
      dolphinDiveLerp: 0,
      proneGetupLerp: 0,
      unconsciousLerp: 0,
      heldUpLerp: 0,
      combatStanceLegBlend: 0,
      brawlerStanceLegBlend: 0,
      totalStanceIkW: 0,
      bowAimBlend: 0,
      moveLerp,
    });
    assert.ok(gates.footLockGate >= prevFootGate - 1e-6);
    assert.ok(gates.stationaryPinGate <= prevPinGate + 1e-6);
    assert.ok(Math.abs(gates.footLockGate - prevFootGate) < 0.2);
    assert.ok(Math.abs(gates.stationaryPinGate - prevPinGate) < 0.25);
    prevFootGate = gates.footLockGate;
    prevPinGate = gates.stationaryPinGate;
  }

  // Blended damping rates ramp legRate smoothly as footLockW goes 0 -> 1 without 36 -> 95 cliff
  let prevLegRate = 0;
  for (let i = 0; i <= 20; i++) {
    const footLockW = i / 20;
    const rates = computeBlendedDampingRates({
      dodgeFastW: 0,
      stealthTransW: 0,
      combatSwingW: 0,
      brawlerFastW: 0,
      swordLegLockW: 0,
      footLockW,
      sprintSurgeW: 0,
      sprintSurgeIsFast: false,
      waterPoseW: 0,
      ikLockedW: 0,
      bowTransitionW: 0,
      bowAimW: 0,
      shieldBlockW: 0,
      turnW: 0,
      toolActiveW: 0,
    });
    if (i > 0) {
      assert.ok(Math.abs(rates.legRate - prevLegRate) < 3.5, `Step ${i} legRate jumped too sharply`);
    }
    prevLegRate = rates.legRate;
  }
});
