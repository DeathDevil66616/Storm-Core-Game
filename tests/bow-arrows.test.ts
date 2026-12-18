import assert from 'node:assert/strict';
import test from 'node:test';
import { BlockType, isSolidCollidableBlock } from '../src/world/BlockRegistry';
import {
  BOW_ITEM_ID,
  ARROW_ITEM_ID,
  QUIVER_ITEM_ID,
  QUIVER_MAX_ARROWS,
  isBowItem,
  isArrowItem,
  isQuiverItem,
  isArcheryItem,
  hasQuiverEquipped,
  getQuiverDrawSpeedMult,
  getQuiverArrowCount,
  countArrowsInStorage,
} from '../src/world/ArcheryRegistry';
import { useInventoryStore } from '../src/store/inventoryStore';
import { useInputStore } from '../src/store/inputStore';
import { useSettingsStore } from '../src/store/settingsStore';
import { getHeadShellBoxGeometry } from '../src/character/CharacterProceduralTextures';
import {
  ArrowManager,
  ARROW_MIN_LAUNCH_SPEED,
  ARROW_MAX_LAUNCH_SPEED,
  computeArrowLaunchSpeed,
  computeArrowBaseDamage,
  computeArrowAnglesFromVelocity,
} from '../src/world/ArrowPhysics';
import {
  createBowMechanicsState,
  createBowStepEvents,
  stepBowMechanics,
  computeMinecraftBowForce,
  solveTwoBoneArmIKQuat,
  shouldShowStowedBowOnBack,
  BOW_EQUIP_DURATION_S,
  BOW_BASE_NOCK_DURATION_S,
  BOW_RETURN_ARROW_DURATION_S,
  BOW_RELEASE_DURATION_S,
} from '../src/world/BowMechanics';

function createTestWorld(blocks: Record<string, number>) {
  return (x: number, y: number, z: number): number => {
    if (y < 0) return BlockType.STONE;
    return blocks[`${x},${y},${z}`] ?? BlockType.AIR;
  };
}

test('ArcheryRegistry identifies bow, arrow, quiver, draw speed bonus, and arrow storage count', () => {
  assert.equal(isBowItem(BOW_ITEM_ID), true);
  assert.equal(isBowItem('sc:bow'), true);
  assert.equal(isBowItem(ARROW_ITEM_ID), false);

  assert.equal(isArrowItem(ARROW_ITEM_ID), true);
  assert.equal(isArrowItem('sc:arrow'), true);
  assert.equal(isQuiverItem(QUIVER_ITEM_ID), true);
  assert.equal(isQuiverItem('sc:quiver'), true);

  assert.equal(isArcheryItem(BOW_ITEM_ID), true);
  assert.equal(isArcheryItem(ARROW_ITEM_ID), true);
  assert.equal(isArcheryItem(QUIVER_ITEM_ID), true);
  assert.equal(isArcheryItem(BlockType.STONE), false);

  assert.equal(hasQuiverEquipped({ quiver: 0 }), false);
  assert.equal(hasQuiverEquipped({ quiver: QUIVER_ITEM_ID }), true);
  assert.equal(getQuiverDrawSpeedMult({ quiver: 0 }), 1.0);
  assert.ok(Math.abs(getQuiverDrawSpeedMult({ quiver: QUIVER_ITEM_ID }) - 1.32) < 1e-6);

  assert.equal(getQuiverArrowCount({ quiver: QUIVER_ITEM_ID, quiverArrows: 0 }), 0);
  assert.equal(getQuiverArrowCount({ quiver: QUIVER_ITEM_ID, quiverArrows: 18 }), 18);
  assert.equal(getQuiverArrowCount({ quiver: QUIVER_ITEM_ID, quiverArrows: 999 }), QUIVER_MAX_ARROWS);

  const count = countArrowsInStorage(
    [BOW_ITEM_ID, ARROW_ITEM_ID, 0, ARROW_ITEM_ID],
    [1, 12, 0, 5],
    [ARROW_ITEM_ID, BlockType.DIRT],
    [8, 64]
  );
  assert.equal(count, 25);
});

test('Quiver arrow loading enforces player placement inside quiver in Survival and Creative', () => {
  const prevMode = useSettingsStore.getState().gameMode;
  try {
    useSettingsStore.setState({ gameMode: 'survival' });
    useInventoryStore.getState().clearAllPlayerSlots();

    // Give survival player 20 arrows in inventory + equip quiver
    useInventoryStore.getState().addItemStackToInventory(ARROW_ITEM_ID, 20);
    assert.equal(useInventoryStore.getState().getArrowAmmoCount(), 0, 'Loose inventory arrows cannot be shot directly');

    useInventoryStore.getState().setEquippedQuiver(QUIVER_ITEM_ID);
    assert.equal(useInventoryStore.getState().getArrowAmmoCount(), 0, 'Newly equipped quiver starts empty');

    const added = useInventoryStore.getState().depositArrowsToQuiver(12);
    assert.equal(added, 12);
    assert.equal(useInventoryStore.getState().getArrowAmmoCount(), 12);

    // Firing 1 arrow consumes from quiver
    assert.equal(useInventoryStore.getState().consumeArrowAmmo(1), true);
    assert.equal(useInventoryStore.getState().getArrowAmmoCount(), 11);

    // Withdrawing returns arrows to inventory and empties quiver
    const withdrawn = useInventoryStore.getState().withdrawArrowsFromQuiver(QUIVER_MAX_ARROWS);
    assert.equal(withdrawn, 11);
    assert.equal(useInventoryStore.getState().getArrowAmmoCount(), 0);
    assert.equal(useInventoryStore.getState().consumeArrowAmmo(1), false, 'Empty quiver cannot fire arrows');

    // Creative mode still requires placing arrows inside quiver, without consuming on fire
    useSettingsStore.setState({ gameMode: 'creative' });
    assert.equal(useInventoryStore.getState().consumeArrowAmmo(1), false);
    const creativeAdded = useInventoryStore.getState().depositArrowsToQuiver(16);
    assert.ok(creativeAdded > 0);
    const beforeShot = useInventoryStore.getState().getArrowAmmoCount();
    assert.equal(useInventoryStore.getState().consumeArrowAmmo(1), true);
    assert.equal(useInventoryStore.getState().getArrowAmmoCount(), beforeShot);
  } finally {
    useInventoryStore.getState().clearAllPlayerSlots();
    useSettingsStore.setState({ gameMode: prevMode });
  }
});

test('Arrow launch speed & velocity-scaled damage follow realistic monotonic curve with 2x headshot multiplier', () => {
  const minSpeed = computeArrowLaunchSpeed(0.05);
  const midSpeed = computeArrowLaunchSpeed(0.5);
  const maxSpeed = computeArrowLaunchSpeed(1.0);

  assert.ok(minSpeed >= ARROW_MIN_LAUNCH_SPEED - 1e-6);
  assert.ok(midSpeed > minSpeed && midSpeed < maxSpeed);
  assert.ok(Math.abs(maxSpeed - ARROW_MAX_LAUNCH_SPEED) < 1e-6);

  const bodyDmg = computeArrowBaseDamage(maxSpeed, false);
  const headDmg = computeArrowBaseDamage(maxSpeed, true);
  assert.ok(bodyDmg >= 13.5 && bodyDmg <= 14.5);
  assert.ok(Math.abs(headDmg - bodyDmg * 2.0) < 0.2);

  const angles = computeArrowAnglesFromVelocity(0, -10, 10);
  assert.ok(angles.pitch < 0, 'Downward falling arrow must pitch nose downward');
});

test('ArrowManager simulates parabolic gravity drop, quadratic air drag, and heavy water drag', () => {
  const mgr = ArrowManager.getInstance();
  mgr.clearAll();

  const airArrow = mgr.spawnArrow({
    x: 0,
    y: 20,
    z: 0,
    dirX: 0,
    dirY: 0,
    dirZ: 1,
    charge: 1.0,
  });
  const initialSpeed = airArrow.vz;

  const airWorld = createTestWorld({});
  for (let i = 0; i < 30; i++) {
    mgr.stepFrame(1 / 60, { getBlock: airWorld });
  }

  assert.equal(airArrow.stuck, false);
  assert.ok(airArrow.y < 18.0, 'Arrow must drop along a parabolic arc under gravity');
  assert.ok(airArrow.vy < -5.0, 'Arrow downward velocity must increase under gravity');
  assert.ok(airArrow.pitch < -0.1, 'Arrow pitch must follow nose-down trajectory');
  assert.ok(airArrow.vz < initialSpeed, 'Quadratic air drag must decelerate forward velocity');

  mgr.clearAll();
  const waterBlocks: Record<string, number> = {};
  for (let z = -2; z <= 10; z++) {
    for (let y = 10; y <= 14; y++) {
      waterBlocks[`0,${y},${z}`] = BlockType.WATER;
    }
  }
  const waterWorld = createTestWorld(waterBlocks);
  const waterArrow = mgr.spawnArrow({
    x: 0.5,
    y: 12.5,
    z: 0.5,
    dirX: 0,
    dirY: 0,
    dirZ: 1,
    charge: 1.0,
  });

  for (let i = 0; i < 15; i++) {
    mgr.stepFrame(1 / 60, { getBlock: waterWorld });
  }
  assert.equal(waterArrow.inWater, true);
  assert.ok(waterArrow.vz < initialSpeed * 0.45, 'Underwater drag must heavily brake arrow velocity');
});

test('ArrowManager passes through non-solid flora, embeds in solid stone, and falls if support is broken', () => {
  const mgr = ArrowManager.getInstance();
  mgr.clearAll();

  assert.equal(isSolidCollidableBlock(BlockType.TALL_GRASS), false);

  const blocks: Record<string, number> = {
    '0,10,4': BlockType.TALL_GRASS,
    '0,10,8': BlockType.STONE,
  };
  let blockHits = 0;
  const arrow = mgr.spawnArrow({
    x: 0.5,
    y: 10.5,
    z: 0.5,
    dirX: 0,
    dirY: 0,
    dirZ: 1,
    charge: 1.0,
    canPickup: true,
  });

  for (let i = 0; i < 40 && !arrow.stuck; i++) {
    mgr.stepFrame(1 / 60, {
      getBlock: (x, y, z) => (y < 0 ? BlockType.STONE : blocks[`${x},${y},${z}`] ?? BlockType.AIR),
      onHitBlock: () => {
        blockHits++;
      },
    });
  }

  assert.equal(blockHits, 1);
  assert.equal(arrow.stuck, true);
  assert.equal(arrow.hitBlockX, 0);
  assert.equal(arrow.hitBlockY, 10);
  assert.equal(arrow.hitBlockZ, 8);
  assert.ok(arrow.z > 4.5 && arrow.z <= 8.05, 'Arrow must pass tall grass at z=4 and lodge on stone at z=8');

  // Cannot pick up immediately after impact (<0.45s), wait until age >= 0.45s
  assert.equal(mgr.collectNearbyPickup(arrow.x, arrow.y - 0.8, arrow.z), null);
  for (let i = 0; i < 20; i++) {
    mgr.stepFrame(0.03, {
      getBlock: (x, y, z) => (y < 0 ? BlockType.STONE : blocks[`${x},${y},${z}`] ?? BlockType.AIR),
    });
  }

  // Mine away the supporting stone block -> arrow must detach and fall
  delete blocks['0,10,8'];
  mgr.stepFrame(1 / 60, {
    getBlock: (x, y, z) => (y < 0 ? BlockType.STONE : blocks[`${x},${y},${z}`] ?? BlockType.AIR),
  });
  assert.equal(arrow.stuck, false, 'Stuck arrow must detach into gravity fall when support block is mined');
});

test('ArrowManager scores 2x headshots on NPCs and ricochets off blocking shields', () => {
  const mgr = ArrowManager.getInstance();
  mgr.clearAll();

  const world = createTestWorld({});
  let headshotFlag = false;
  let recordedDamage = 0;

  mgr.spawnArrow({
    x: 0.5,
    y: 11.6, // NPC feet at 10.0, height 1.86, head cutoff 10 + 1.86*0.74 = 11.376
    z: 0.5,
    dirX: 0,
    dirY: 0,
    dirZ: 1,
    charge: 1.0,
  });

  for (let i = 0; i < 20; i++) {
    mgr.stepFrame(1 / 60, {
      getBlock: world,
      collectTargets: () => [
        {
          kind: 'npc',
          id: 'guard-1',
          x: 0.5,
          y: 10.0,
          z: 6.5,
          radius: 0.42,
          height: 1.86,
          headMinYRatio: 0.74,
        },
      ],
      onHitEntity: (info) => {
        headshotFlag = info.isHeadshot;
        recordedDamage = info.damage;
        return true;
      },
    });
  }

  assert.equal(headshotFlag, true, 'Upper-head hit must register as headshot');
  assert.ok(recordedDamage >= 25.0, 'Full-draw headshot must deal >= 25 damage');
  assert.equal(mgr.getArrows().length, 0, 'Consumed entity arrow must despawn after strike');

  // Shield deflection bounce test (onHitEntity returns false)
  const deflectedArrow = mgr.spawnArrow({
    x: 0.5,
    y: 11.0,
    z: 0.5,
    dirX: 0,
    dirY: 0,
    dirZ: 1,
    charge: 1.0,
  });

  for (let i = 0; i < 20; i++) {
    mgr.stepFrame(1 / 60, {
      getBlock: world,
      collectTargets: () => [
        {
          kind: 'npc',
          id: 'shield-guard',
          x: 0.5,
          y: 10.0,
          z: 4.5,
          radius: 0.42,
          height: 1.86,
        },
      ],
      onHitEntity: () => false,
    });
  }

  assert.equal(mgr.getArrows().length, 1, 'Shield-deflected arrow must remain in world');
  assert.ok(deflectedArrow.vz < 0, 'Shield-deflected arrow must bounce backward');
});

test('InputStore tracks bowPressCount on quick taps while respecting prone and explicit cancels', () => {
  const store = useInputStore.getState();
  store.clearGameplayInputs();
  const initialPressCount = useInputStore.getState().bowPressCount;
  const initialCancelCount = useInputStore.getState().bowCancelRequested;

  // Quick tap: press and release within same frame
  store.setHoldingBowDraw(true);
  assert.equal(useInputStore.getState().holdingBowDraw, true);
  assert.equal(useInputStore.getState().bowPressCount, initialPressCount + 1);

  store.setHoldingBowDraw(false);
  assert.equal(useInputStore.getState().holdingBowDraw, false);
  assert.equal(useInputStore.getState().bowPressCount, initialPressCount + 1);
  assert.equal(useInputStore.getState().bowCancelRequested, initialCancelCount);

  // Explicit cancel increments bowCancelRequested and lowers draw
  store.setHoldingBowDraw(true);
  store.triggerCancelBowDraw();
  assert.equal(useInputStore.getState().holdingBowDraw, false);
  assert.equal(useInputStore.getState().bowCancelRequested, initialCancelCount + 1);

  // Prone blocks bow draw press
  store.setProneToggled(true);
  const beforePronePress = useInputStore.getState().bowPressCount;
  store.setHoldingBowDraw(true);
  assert.equal(useInputStore.getState().holdingBowDraw, false);
  assert.equal(useInputStore.getState().bowPressCount, beforePronePress);
  store.setProneToggled(false);
  store.clearGameplayInputs();
});

test('BowMechanics handles equipping, nock, ready, Minecraft draw curve, 1.0s release hold, arrow return on cancel, and empty feedback', () => {
  let ammo = 5;
  let pressCount = 0;
  let cancelCount = 0;
  const state = createBowMechanicsState(pressCount, cancelCount);
  const ev = createBowStepEvents();
  const step = (dt: number, holdingDraw: boolean, overrides?: Partial<Parameters<typeof stepBowMechanics>[1]>) =>
    stepBowMechanics(
      state,
      {
        dt,
        bowEquipped: true,
        blocked: false,
        availableArrows: ammo,
        hasQuiver: true,
        holdingDraw,
        pressCount,
        cancelCount,
        quiverSpeedMult: 1.32,
        consumeArrow: (amt) => {
          if (ammo < amt) return false;
          ammo -= amt;
          return true;
        },
        ...overrides,
      },
      ev
    );

  // 1. Equipping bow with quiver enters 'equipping' (2.20s), then automatically enters 'nock' -> 'ready'
  assert.equal(BOW_EQUIP_DURATION_S, 2.20);
  assert.equal(BOW_BASE_NOCK_DURATION_S, 1.45);
  assert.equal(BOW_RETURN_ARROW_DURATION_S, 1.15);
  step(0.016, false);
  assert.equal(state.stage, 'equipping');
  assert.equal(ev.startedEquip, true);

  const equipSteps = Math.ceil(BOW_EQUIP_DURATION_S / 0.05) + 1;
  for (let i = 0; i < equipSteps; i++) {
    step(0.05, false);
  }
  assert.equal(state.stage, 'nock');

  const nockSteps = Math.ceil(BOW_BASE_NOCK_DURATION_S / 1.32 / 0.05) + 1;
  for (let i = 0; i < nockSteps; i++) {
    step(0.05, false);
  }
  assert.equal(state.stage, 'ready');
  assert.equal(state.hasArrow, true);

  // 2. Quick tap (press + immediate release within 1 frame) fires reliably after brief lift and holds release for 1.0s!
  pressCount++;
  step(0.016, false);
  assert.equal(state.stage, 'draw');
  let firedQuick = false;
  for (let i = 0; i < 10; i++) {
    step(0.016, false);
    if (ev.fired) {
      firedQuick = true;
      break;
    }
  }
  assert.equal(firedQuick, true, 'Quick tap must fire arrow');
  assert.equal(ammo, 4, 'Quick tap must consume 1 arrow');
  assert.equal(state.stage, 'release');

  // Strict 1.0s post-release hold before auto-nocking next arrow
  for (let i = 0; i < 15; i++) {
    step(0.05, false);
  }
  assert.equal(state.stage, 'release', 'Archer must hold released arm pose for ~1.0s');
  for (let i = 0; i < Math.ceil(BOW_RELEASE_DURATION_S / 0.05); i++) {
    step(0.05, false);
    if (state.stage === 'nock') break;
  }
  assert.equal(state.stage, 'nock', 'After 1.0s release hold, archer must draw next arrow from quiver');

  for (let i = 0; i < nockSteps; i++) {
    step(0.05, false);
  }
  assert.equal(state.stage, 'ready');

  // 3. Hold for 1.0s along Minecraft (f^2 + 2f)/3 curve and release
  pressCount++;
  let sawCreak = false;
  for (let i = 0; i < 30; i++) {
    step(0.02, true);
    if (ev.startedCreak) sawCreak = true;
  }
  assert.equal(sawCreak, true);
  assert.equal(state.stage, 'draw');
  const expectedMidForce = computeMinecraftBowForce(0.6);
  assert.ok(Math.abs(state.drawForce - expectedMidForce) < 0.03);

  for (let i = 0; i < 25; i++) {
    step(0.02, true);
  }
  assert.equal(state.stage, 'hold');
  assert.ok(state.drawForce >= 0.99);

  // Release -> fires full-power arrow
  step(0.016, false);
  assert.equal(ev.fired, true);
  assert.ok(ev.fireCharge >= 0.99);
  assert.equal(ammo, 3);

  // Wait through 1.0s release + nock into 'ready'
  const releaseAndNockSteps =
    Math.ceil((BOW_RELEASE_DURATION_S + BOW_BASE_NOCK_DURATION_S / 1.32) / 0.05) + 2;
  for (let i = 0; i < releaseAndNockSteps; i++) {
    step(0.05, false);
  }
  assert.equal(state.stage, 'ready');

  // 4. Explicit cancel during draw returns arrow to quiver ('return_arrow') without consuming ammo
  pressCount++;
  step(0.05, true);
  step(0.05, true);
  assert.equal(state.stage, 'draw');
  cancelCount++;
  step(0.016, false);
  assert.equal(ev.fired, false);
  assert.equal(ev.startedReturn, true);
  assert.equal(state.stage, 'return_arrow');
  assert.equal(ammo, 3);

  const returnSteps = Math.ceil(BOW_RETURN_ARROW_DURATION_S / 0.05) + 1;
  for (let i = 0; i < returnSteps; i++) {
    step(0.05, false);
  }
  assert.equal(state.stage, 'ready');
  assert.equal(state.hasArrow, false);

  // Pressing draw again from un-nocked 'ready' re-nocks smoothly
  pressCount++;
  step(0.016, true);
  assert.equal(state.stage, 'nock');

  // 5. Missing quiver vs empty quiver emits specific dry-fire feedback reasons
  ammo = 0;
  for (let i = 0; i < nockSteps + 2; i++) step(0.05, false);
  pressCount++;
  step(0.016, true, { hasQuiver: false, availableArrows: 0 });
  assert.equal(ev.emptyDryFire, 'no_quiver');

  for (let i = 0; i < 12; i++) {
    step(0.08, false, { hasQuiver: true, availableArrows: 0 });
  }
  pressCount++;
  step(0.016, true, { hasQuiver: true, availableArrows: 0 });
  assert.equal(ev.emptyDryFire, 'no_arrows');
});

test('Dedicated bow tool slot requires equipped quiver and toggles cleanly via setActiveToolSlot', () => {
  useInventoryStore.getState().clearAllPlayerSlots();
  try {
    // Without quiver, equipping bow into dedicated bow slot is blocked
    useInventoryStore.getState().setEquippedTool('bow', BOW_ITEM_ID);
    assert.equal(useInventoryStore.getState().equippedTools.bow, 0);

    // Equip quiver -> bow slot accepts bow and activates/deactivates cleanly
    useInventoryStore.getState().setEquippedQuiver(QUIVER_ITEM_ID);
    useInventoryStore.getState().setEquippedTool('bow', BOW_ITEM_ID);
    assert.equal(useInventoryStore.getState().equippedTools.bow, BOW_ITEM_ID);

    useInventoryStore.getState().setActiveToolSlot('bow');
    assert.equal(useInventoryStore.getState().activeToolSlot, 'bow');
    assert.equal(useInventoryStore.getState().selectedBlock, BOW_ITEM_ID);

    useInventoryStore.getState().setActiveToolSlot('hotbar');
    assert.equal(useInventoryStore.getState().activeToolSlot, 'hotbar');

    // Removing quiver clears bow from dedicated slot back to inventory/fallback
    useInventoryStore.getState().setEquippedQuiver(0);
    assert.equal(useInventoryStore.getState().equippedTools.bow, 0);
  } finally {
    useInventoryStore.getState().clearAllPlayerSlots();
  }
});

test('getHeadShellBoxGeometry omits +Z front face to prevent coplanar z-fighting behind CharacterFaceRenderer', () => {
  const geom = getHeadShellBoxGeometry(0.5, 0.5, 0.5);
  const idx = geom.getIndex();
  const norm = geom.getAttribute('normal');
  assert.ok(idx, 'Head shell geometry must stay indexed');
  assert.ok(norm, 'Head shell geometry must retain normals');
  assert.equal(idx.count, 30, 'Head shell must render 5 box faces (30 indices) with +Z front face culled');
  assert.equal(geom.groups.length, 5, 'Head shell must contain 5 material groups');

  for (let i = 0; i < idx.count; i++) {
    const vIdx = idx.getX(i);
    assert.ok(norm.getZ(vIdx) <= 0.9, 'No kept vertex in headShell may face +Z');
  }
});

test('solveTwoBoneArmIKQuat maintains smooth unit quaternion continuity across right-arm equip and nock trajectories', () => {
  const normVec = (x: number, y: number, z: number) => {
    const l = Math.hypot(x, y, z) || 1;
    return { x: x / l, y: y / l, z: z / l };
  };
  const lerpVec = (
    a: { x: number; y: number; z: number },
    b: { x: number; y: number; z: number },
    t: number
  ) => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  });
  const ease5 = (t: number) => {
    const c = Math.max(0, Math.min(1, t));
    return c * c * c * (c * (c * 6 - 15) + 10);
  };
  const sampleCR = (
    p0: { x: number; y: number; z: number },
    p1: { x: number; y: number; z: number },
    p2: { x: number; y: number; z: number },
    p3: { x: number; y: number; z: number },
    t: number
  ) => {
    const scaled = Math.max(0, Math.min(1, t)) * 3;
    let a: { x: number; y: number; z: number };
    let b: { x: number; y: number; z: number };
    let c: { x: number; y: number; z: number };
    let d: { x: number; y: number; z: number };
    let s: number;
    if (scaled < 1) {
      a = { x: 2 * p0.x - p1.x, y: 2 * p0.y - p1.y, z: 2 * p0.z - p1.z };
      b = p0;
      c = p1;
      d = p2;
      s = scaled;
    } else if (scaled < 2) {
      a = p0;
      b = p1;
      c = p2;
      d = p3;
      s = scaled - 1;
    } else {
      a = p1;
      b = p2;
      c = p3;
      d = { x: 2 * p3.x - p2.x, y: 2 * p3.y - p2.y, z: 2 * p3.z - p2.z };
      s = scaled - 2;
    }
    const s2 = s * s;
    const s3 = s2 * s;
    const axis = (va: number, vb: number, vc: number, vd: number) =>
      0.5 * (2 * vb + (-va + vc) * s + (2 * va - 5 * vb + 4 * vc - vd) * s2 + (-va + 3 * vb - 3 * vc + vd) * s3);
    return {
      x: axis(a.x, b.x, c.x, d.x),
      y: axis(a.y, b.y, c.y, d.y),
      z: axis(a.z, b.z, c.z, d.z),
    };
  };

  const shoulderR = { x: -0.34, y: 1.48, z: 0 };
  const clipPole = normVec(-0.35, -0.90, -0.26);
  const midCarryPole = normVec(-0.18, -0.86, -0.48);
  const handoffPole = normVec(-0.56, -0.62, -0.55);
  const sideUpPole = normVec(-0.14, -0.96, 0.24);
  const quiverPole = normVec(-0.54, 0.22, 0.81);
  const nockArcPole = normVec(-0.20, -0.78, 0.59);
  const aimPole = normVec(-0.84, -0.22, -0.49);

  const quiverMountPos = { x: -0.175, y: 1.535, z: -0.198 };
  const equipWp1 = { x: -0.56, y: shoulderR.y - 0.12, z: -0.06 };
  const equipWp2 = { x: -0.54, y: shoulderR.y - 0.10, z: 0.24 };
  const handoffPos = { x: 0.02, y: 1.24, z: 0.34 };

  const quiverApex = { x: -0.34, y: shoulderR.y + 0.34, z: -0.22 };
  const nockWp1 = { x: -0.62, y: shoulderR.y + 0.12, z: 0.04 };
  const nockWp2 = { x: -0.34, y: shoulderR.y - 0.04, z: 0.38 };
  const pullVertex = { x: -0.04, y: 1.42, z: 0.36 };

  const assertSmoothCurve = (
    name: string,
    evalStep: (u: number) => { target: { x: number; y: number; z: number }; pole: { x: number; y: number; z: number } }
  ) => {
    let prevQ: { x: number; y: number; z: number; w: number } | null = null;
    for (let i = 0; i <= 80; i++) {
      const u = i / 80;
      const { target, pole } = evalStep(u);
      const q = { x: 0, y: 0, z: 0, w: 1 };
      const flexX = solveTwoBoneArmIKQuat(shoulderR, target, pole, 0.34, 0.34, q);
      assert.ok(Number.isFinite(flexX), `${name}: forearm angle must stay finite`);
      const qLen = Math.hypot(q.x, q.y, q.z, q.w);
      assert.ok(Math.abs(qLen - 1.0) < 1e-5, `${name}: quaternion must remain normalized (${qLen})`);
      if (prevQ) {
        const dotAbs = Math.abs(q.x * prevQ.x + q.y * prevQ.y + q.z * prevQ.z + q.w * prevQ.w);
        assert.ok(
          dotAbs > 0.96,
          `${name}: sudden arm twist detected at u=${u.toFixed(2)} (dot=${dotAbs.toFixed(4)})`
        );
      }
      prevQ = q;
    }
  };

  assertSmoothCurve('equip_carry', (uRaw) => {
    const u = ease5(uRaw);
    const rawPole =
      u < 0.45
        ? lerpVec(clipPole, midCarryPole, u / 0.45)
        : lerpVec(midCarryPole, handoffPole, (u - 0.45) / 0.55);
    return {
      target: sampleCR(quiverMountPos, equipWp1, equipWp2, handoffPos, u),
      pole: normVec(rawPole.x, rawPole.y, rawPole.z),
    };
  });

  assertSmoothCurve('nock_from_quiver', (u) => {
    if (u < 0.44) {
      const s = ease5(u / 0.44);
      const rawPole =
        s < 0.45
          ? lerpVec(handoffPole, sideUpPole, s / 0.45)
          : lerpVec(sideUpPole, quiverPole, (s - 0.45) / 0.55);
      return {
        target: lerpVec(handoffPos, quiverApex, s),
        pole: normVec(rawPole.x, rawPole.y, rawPole.z),
      };
    }
    const tArc = ease5((u - 0.44) / 0.56);
    const rawPole =
      tArc < 0.48
        ? lerpVec(quiverPole, nockArcPole, tArc / 0.48)
        : lerpVec(nockArcPole, aimPole, (tArc - 0.48) / 0.52);
    return {
      target: sampleCR(quiverApex, nockWp1, nockWp2, pullVertex, tArc),
      pole: normVec(rawPole.x, rawPole.y, rawPole.z),
    };
  });
});

test('shouldShowStowedBowOnBack enforces stowed bow visibility unless visibly held in hand or unequipped', () => {
  // Equipped quiver + bow not in hand (including idle, crouching, swinging another tool, deferred swaps)
  assert.equal(
    shouldShowStowedBowOnBack({
      hasQuiverBow: true,
      bowInLeftHandVisible: false,
      bowInRightHandVisible: false,
    }),
    true
  );

  // Hidden while gripped in left hand (aiming/ready) or right hand (unclipping/holstering)
  assert.equal(
    shouldShowStowedBowOnBack({
      hasQuiverBow: true,
      bowInLeftHandVisible: true,
      bowInRightHandVisible: false,
    }),
    false
  );
  assert.equal(
    shouldShowStowedBowOnBack({
      hasQuiverBow: true,
      bowInLeftHandVisible: false,
      bowInRightHandVisible: true,
    }),
    false
  );

  // Hidden only when no quiver+bow equipped
  assert.equal(
    shouldShowStowedBowOnBack({
      hasQuiverBow: false,
      bowInLeftHandVisible: false,
      bowInRightHandVisible: false,
    }),
    false
  );
});

