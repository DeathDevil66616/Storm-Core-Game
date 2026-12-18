import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IDLE_INITIAL_WAIT_SEC,
  IDLE_MIN_INTERVAL_SEC,
  IDLE_MAX_INTERVAL_SEC,
  NO_IDLE_HOLSTERS,
  createIdleFidgetRuntime,
  createIdleFidgetSample,
  rollNextIdleIntervalSec,
  stepIdleFidget,
  type IdleFidgetHolsterState,
  type IdleFidgetId,
} from '../src/character/IdleFidgetSystem';

test('idle fidgets wait full 10 seconds stationary before first trigger', () => {
  const rt = createIdleFidgetRuntime();
  const sample = createIdleFidgetSample();

  // Advance 9.95 seconds at ~60fps: must stay inactive the entire time
  for (let i = 0; i < 597; i++) {
    const active = stepIdleFidget(rt, 1 / 60, true, false, false, 1.0, sample, () => 0.35);
    assert.equal(active, false, `Triggered early at step ${i} (stillTimer=${rt.stillTimer})`);
    assert.equal(rt.activeId, null);
  }
  assert.ok(rt.stillTimer < IDLE_INITIAL_WAIT_SEC);

  // Advance past 10.0s mark: should trigger immediately
  let triggered = false;
  for (let i = 0; i < 6; i++) {
    if (stepIdleFidget(rt, 1 / 60, true, false, false, 1.0, sample, () => 0.35)) {
      triggered = true;
      break;
    }
  }
  assert.equal(triggered, true);
  assert.ok(rt.activeId !== null);
});

test('subsequent idle intervals are strictly bounded between 10s and 30s and never repeat consecutively', () => {
  for (const r of [0, 0.01, 0.25, 0.5, 0.75, 0.999]) {
    const interval = rollNextIdleIntervalSec(() => r);
    assert.ok(
      interval >= IDLE_MIN_INTERVAL_SEC && interval <= IDLE_MAX_INTERVAL_SEC,
      `Interval ${interval} out of bounds [${IDLE_MIN_INTERVAL_SEC}, ${IDLE_MAX_INTERVAL_SEC}]`
    );
  }

  const rt = createIdleFidgetRuntime();
  const sample = createIdleFidgetSample();

  // Fixed rng sequence that keeps returning deterministic values to verify non-repeating selection
  const rng = () => 0.42;

  // Trigger first animation after 10s
  for (let i = 0; i < 610; i++) {
    stepIdleFidget(rt, 1 / 60, true, false, false, 1.0, sample, rng);
  }
  const firstId = rt.activeId;
  assert.ok(firstId !== null);

  // Finish first animation
  while (rt.activeId !== null) {
    stepIdleFidget(rt, 1 / 30, true, false, false, 1.0, sample, rng);
  }

  // Cooldown scheduled for 10 + 0.42 * 20 = 18.4s -> must stay inactive for at least 18.0s
  assert.ok(rt.cooldownTimer >= 18.3 && rt.cooldownTimer <= 18.5);
  for (let i = 0; i < 540; i++) {
    const active = stepIdleFidget(rt, 1 / 30, true, false, false, 1.0, sample, rng);
    assert.equal(active, false, `Re-triggered before 18.4s cooldown elapsed at i=${i}`);
  }

  // Finish remaining ~0.5s cooldown -> must pick a different animation than firstId
  let secondId: IdleFidgetId | null = null;
  for (let i = 0; i < 30; i++) {
    stepIdleFidget(rt, 1 / 30, true, false, false, 1.0, sample, rng);
    if (rt.activeId) {
      secondId = rt.activeId;
      break;
    }
  }
  assert.ok(secondId !== null);
  assert.notEqual(secondId, firstId, 'Next idle animation must never repeat the previous one');
});

test('all 12 base idle animations sample meaningful motion without holsters and cancel smoothly on movement', () => {
  const seen = new Set<IdleFidgetId>();

  for (let trial = 0; trial < 48; trial++) {
    const rt = createIdleFidgetRuntime();
    const sample = createIdleFidgetSample();
    rt.stillTimer = IDLE_INITIAL_WAIT_SEC;
    rt.cooldownTimer = 0;

    let callIdx = 0;
    const rng = () => {
      const idx = callIdx++;
      return idx === 0 ? (trial + 0.5) / 48 : 0.25;
    };

    // Trigger and sample midpoint
    stepIdleFidget(rt, 1 / 60, true, false, false, 1.0, sample, rng, NO_IDLE_HOLSTERS);
    assert.ok(rt.activeId !== null);
    assert.equal(rt.activeId.startsWith('holster_'), false, 'Holster variant picked without holsters');
    seen.add(rt.activeId);

    const stepsToMid = Math.floor((rt.duration * 0.45) / (1 / 30));
    for (let s = 0; s < stepsToMid; s++) {
      stepIdleFidget(rt, 1 / 30, true, false, false, 1.0, sample, rng, NO_IDLE_HOLSTERS);
    }

    const totalSignal =
      Math.abs(sample.bodyX) +
      Math.abs(sample.bodyYOffset) +
      Math.abs(sample.bodyRotY) +
      Math.abs(sample.chestRotX) +
      Math.abs(sample.chestRotY) +
      Math.abs(sample.headRotX) +
      Math.abs(sample.headRotY) +
      Math.abs(sample.headRotZ) +
      sample.leftArmWeight +
      sample.rightArmWeight +
      sample.legWeight;

    assert.ok(totalSignal > 0.1, `Animation ${rt.activeId} produced weak motion (${totalSignal})`);

    // Cancel immediately when eligibility turns false (e.g., player moves or crouches)
    const prevBlend = rt.blend;
    stepIdleFidget(rt, 1 / 30, false, false, false, 1.0, sample, rng, NO_IDLE_HOLSTERS);
    assert.equal(rt.stillTimer, 0);
    assert.equal(rt.cooldownTimer, IDLE_INITIAL_WAIT_SEC);
    assert.ok(rt.blend < prevBlend, 'Blend must start decaying immediately when moving');

    // Within 0.5s of movement/inactivity, blend returns cleanly to 0
    for (let k = 0; k < 20; k++) {
      stepIdleFidget(rt, 1 / 30, false, false, false, 1.0, sample, rng, NO_IDLE_HOLSTERS);
    }
    assert.equal(rt.activeId, null);
    assert.equal(rt.blend, 0);
  }

  assert.equal(seen.size, 12, `Expected all 12 base idle animations to be reachable, saw ${seen.size}`);
});

test('all 7 holster-aware idle animations trigger when weapons/tools are holstered and drive IK & displacements', () => {
  const allHolsters: IdleFidgetHolsterState = {
    hasSheathedSword: true,
    hasSheathedPickaxe: true,
    hasSheathedAxe: true,
    hasSheathedShovel: true,
  };
  const seen = new Set<IdleFidgetId>();
  let maxSwordSlide = 0;
  let maxPickLift = 0;
  let maxAxeTug = 0;
  let maxShovelTug = 0;

  for (let trial = 0; trial < 90; trial++) {
    const rt = createIdleFidgetRuntime();
    const sample = createIdleFidgetSample();
    rt.stillTimer = IDLE_INITIAL_WAIT_SEC;
    rt.cooldownTimer = 0;

    let callIdx = 0;
    const rng = () => (callIdx++ === 0 ? (trial + 0.5) / 90 : 0.25);

    stepIdleFidget(rt, 1 / 60, true, false, false, 1.0, sample, rng, allHolsters);
    assert.ok(rt.activeId !== null);
    seen.add(rt.activeId);

    // Sample across full duration to capture peaks
    const totalSteps = Math.ceil(rt.duration / (1 / 30));
    for (let s = 0; s < totalSteps; s++) {
      stepIdleFidget(rt, 1 / 30, true, false, false, 1.0, sample, rng, allHolsters);
      maxSwordSlide = Math.max(maxSwordSlide, sample.swordSlideY);
      maxPickLift = Math.max(maxPickLift, sample.pickHolsterPosY);
      maxAxeTug = Math.max(maxAxeTug, sample.axeHolsterPosY);
      maxShovelTug = Math.max(maxShovelTug, sample.shovelHolsterPosY);
    }
  }

  assert.equal(seen.size, 19, `Expected all 19 animations reachable with holsters, saw ${seen.size}`);
  assert.ok(maxSwordSlide > 0.1, `Expected sword half-draw slide > 0.1m, got ${maxSwordSlide}`);
  assert.ok(maxPickLift > 0.08, `Expected pickaxe unhook lift > 0.08m, got ${maxPickLift}`);
  assert.ok(maxAxeTug > 0.02, `Expected axe shoulder tug > 0.02m, got ${maxAxeTug}`);
  assert.ok(maxShovelTug > 0.02, `Expected shovel shoulder tug > 0.02m, got ${maxShovelTug}`);
});

test('held right-hand item and left-hand shield respect arm & holster constraints without clipping', () => {
  const allHolsters: IdleFidgetHolsterState = {
    hasSheathedSword: true,
    hasSheathedPickaxe: true,
    hasSheathedAxe: true,
    hasSheathedShovel: true,
  };

  // Right-hand tool equipped: no right-hand or two-hand holster animations may trigger
  for (let i = 0; i < 60; i++) {
    const r = (i + 0.5) / 60;
    const rt = createIdleFidgetRuntime();
    const sample = createIdleFidgetSample();
    rt.stillTimer = IDLE_INITIAL_WAIT_SEC;
    rt.cooldownTimer = 0;

    stepIdleFidget(rt, 1 / 60, true, true, false, 1.0, sample, () => r, allHolsters);
    assert.notEqual(rt.activeId, 'stretch_overhead_yawn');
    assert.notEqual(rt.activeId, 'stretch_back_twist');
    assert.notEqual(rt.activeId, 'holster_sword_half_draw_check');
    assert.notEqual(rt.activeId, 'holster_pickaxe_hip_rock');
    assert.notEqual(rt.activeId, 'holster_pickaxe_unhook_seat');
    assert.notEqual(rt.activeId, 'holster_axe_shoulder_tug');

    for (let s = 0; s < 35; s++) {
      stepIdleFidget(rt, 1 / 30, true, true, false, 1.0, sample, () => r, allHolsters);
      assert.equal(sample.rightArmWeight, 0, `Right arm must stay free during ${rt.activeId}`);
      assert.equal(sample.holsterIkWeightR, 0, `Right-hand holster IK must stay 0 during ${rt.activeId}`);
    }
  }

  // Left-hand shield equipped: no left-hand holster animations may trigger
  for (let i = 0; i < 60; i++) {
    const r = (i + 0.5) / 60;
    const rt = createIdleFidgetRuntime();
    const sample = createIdleFidgetSample();
    rt.stillTimer = IDLE_INITIAL_WAIT_SEC;
    rt.cooldownTimer = 0;

    stepIdleFidget(rt, 1 / 60, true, false, true, 1.0, sample, () => r, allHolsters);
    assert.notEqual(rt.activeId, 'holster_sword_hilt_rest');
    assert.notEqual(rt.activeId, 'holster_sword_half_draw_check');
    assert.notEqual(rt.activeId, 'holster_sword_belt_adjust');
    assert.notEqual(rt.activeId, 'holster_shovel_shoulder_check');

    for (let s = 0; s < 35; s++) {
      stepIdleFidget(rt, 1 / 30, true, false, true, 1.0, sample, () => r, allHolsters);
      assert.equal(sample.leftArmWeight, 0, `Left arm must stay free during ${rt.activeId}`);
      assert.equal(sample.holsterIkWeightL, 0, `Left-hand holster IK must stay 0 during ${rt.activeId}`);
    }
  }
});
