import assert from 'node:assert/strict';
import test from 'node:test';
import { BlockType } from '../src/world/BlockRegistry';
import { StealthSystem, hasVoxelLineOfSight } from '../src/world/StealthSystem';
import { NPCManager } from '../src/world/NPCManager';

function createFlatWorldReader(wallCoords: Set<string>, foliageCoords: Set<string> = new Set()) {
  return (bx: number, by: number, bz: number): number => {
    const key = `${bx},${by},${bz}`;
    if (by < 64) return BlockType.STONE;
    if (wallCoords.has(key)) return BlockType.STONE;
    if (foliageCoords.has(key)) return BlockType.TALL_GRASS;
    return BlockType.AIR;
  };
}

test('hasVoxelLineOfSight blocks vision behind solid stone but allows sight through foliage/air', () => {
  const mods: Record<string, number> = {
    '5,65,0': BlockType.STONE,
    '10,65,0': BlockType.TALL_GRASS,
  };
  const blocked = hasVoxelLineOfSight(0.5, 65.5, 0.5, 8.5, 65.5, 0.5, mods);
  assert.equal(blocked, false, 'Solid stone block at x=5 must occlude line of sight');

  const throughFoliage = hasVoxelLineOfSight(8.5, 65.5, 0.5, 13.5, 65.5, 0.5, mods);
  assert.equal(throughFoliage, true, 'Foliage block at x=10 must not hard-occlude raymarch');
});

test('evaluateWallCover attaches flush to nearby wall, detects corners, and triggers peekDir', () => {
  const stealth = StealthSystem.getInstance();
  stealth.reset();

  const walls = new Set<string>([
    '0,64,4',
    '0,65,4',
    '1,64,4',
    '1,65,4',
  ]);
  const getBlk = createFlatWorldReader(walls);

  const wc = stealth.evaluateWallCover(
    1.5,
    64.0,
    5.36,
    0,
    0,
    -Math.PI * 0.5,
    true,
    true,
    getBlk
  );

  assert.equal(wc.active, true);
  assert.equal(wc.nx, 0);
  assert.equal(wc.nz, 1);
  assert.equal(wc.wallHeight, 2);
  assert.equal(wc.atLeftEdge, true);
  assert.equal(wc.peekDir, -1);

  const disengaged = stealth.evaluateWallCover(
    1.5,
    64.0,
    5.36,
    0,
    1,
    0,
    true,
    true,
    getBlk
  );
  assert.equal(disengaged.active, false);
});

test('updatePlayerStealthState sharply drops visibility when prone inside tall grass foliage', () => {
  const stealth = StealthSystem.getInstance();
  stealth.reset();

  const foliage = new Set<string>(['2,64,2', '2,65,2']);
  const getBlk = createFlatWorldReader(new Set(), foliage);

  stealth.updatePlayerStealthState({
    px: 2.5,
    py: 64.0,
    pz: 2.5,
    playerYaw: 0,
    horizSpeed: 5.5,
    isCrouching: false,
    isProne: false,
    isSprinting: true,
    isSprintFast: false,
    isDiveActive: false,
    selectedBlock: 0,
    hasHeavyArmor: false,
    getBlockFn: getBlk,
  });
  const sprintVis = stealth.getRuntime().visibilityIndex;

  stealth.updatePlayerStealthState({
    px: 2.5,
    py: 64.0,
    pz: 2.5,
    playerYaw: 0,
    horizSpeed: 0,
    isCrouching: false,
    isProne: true,
    isSprinting: false,
    isSprintFast: false,
    isDiveActive: false,
    selectedBlock: 0,
    hasHeavyArmor: false,
    getBlockFn: getBlk,
  });
  const proneFoliageVis = stealth.getRuntime().visibilityIndex;

  assert.equal(stealth.getRuntime().inFoliage, true);
  assert.ok(
    proneFoliageVis + 35 < sprintVis,
    `Expected prone-in-foliage visibility (${proneFoliageVis}) to be far lower than sprinting (${sprintVis})`
  );
});

test('spawnDecoy bounces and emits decoy acoustic lure + Reflex Mode slows NPC timescale', () => {
  const stealth = StealthSystem.getInstance();
  stealth.reset();

  const getBlk = createFlatWorldReader(new Set());
  stealth.spawnDecoy(0, 65.5, 0, 1, 0, 0);

  for (let i = 0; i < 40; i++) {
    stealth.stepFrame(0.05, getBlk);
  }
  const noises = stealth.getActiveNoises();
  assert.ok(
    noises.some((n) => n.source === 'decoy' && n.radius >= 17),
    'Thrown decoy hitting floor should emit decoy lure noise'
  );

  assert.equal(stealth.getNpcTimeScale(), 1.0);
  const triggered = stealth.triggerReflexMode('npc-1');
  assert.equal(triggered, true);
  assert.equal(stealth.getNpcTimeScale(), 0.28);

  stealth.cancelReflexOnNeutralized('npc-1');
  assert.equal(stealth.getNpcTimeScale(), 1.0);
});

test('NPCManager supports CQC Hold-Up, silent CQC takedown, and target marking', () => {
  const mgr = NPCManager.getInstance();
  mgr.reset();

  const guard = mgr.spawnRandomNPCAt(10, 64, 10, 0);
  assert.ok(guard, 'Guard should spawn');
  guard.yaw = 0;
  guard.targetYaw = 0;

  const cand = mgr.findBestCqcCandidate(10, guard.y, 8.4, Math.PI, true, false);
  assert.ok(cand, 'Should detect CQC candidate behind guard');
  assert.equal(cand.npc.id, guard.id);

  assert.equal(mgr.performCqcHoldUp(guard.id, { x: 10, y: guard.y, z: 8.4 }), true);
  assert.equal(guard.alertState, 'held_up');

  assert.equal(mgr.performCqcTakedown(guard.id, { x: 10, y: guard.y, z: 8.4 }), true);
  assert.equal(guard.alertState, 'unconscious');
  assert.ok(guard.unconsciousTimer > 30);

  assert.equal(mgr.markNPC(guard.id), true);
  assert.equal(guard.isMarked, true);
});

test('NPCs do not become aggressive on sight unless aggroOnSight is explicitly enabled', () => {
  const mgr = NPCManager.getInstance();
  const stealth = StealthSystem.getInstance();
  mgr.reset();
  stealth.reset();

  const getBlk = createFlatWorldReader(new Set());
  stealth.updatePlayerStealthState({
    px: 10,
    py: 64,
    pz: 15,
    playerYaw: 0,
    horizSpeed: 0,
    isCrouching: false,
    isProne: false,
    isSprinting: false,
    isSprintFast: false,
    isDiveActive: false,
    selectedBlock: 0,
    hasHeavyArmor: false,
    getBlockFn: getBlk,
  });

  const passiveNpc = mgr.spawnRandomNPCAt(10, 64, 10, 0);
  passiveNpc.yaw = 0;
  passiveNpc.targetYaw = 0;

  for (let i = 0; i < 60; i++) {
    mgr.update(0.05, 10, 64, 15);
  }
  assert.equal(passiveNpc.aggroOnSight, false);
  assert.equal(passiveNpc.combatHostile, false);
  assert.equal(passiveNpc.combatTargetId, null);
  assert.equal(passiveNpc.alertState, 'calm');

  mgr.setNPCAggroOnSight(passiveNpc.id, true);
  passiveNpc.yaw = 0;
  passiveNpc.targetYaw = 0;
  for (let i = 0; i < 60; i++) {
    mgr.update(0.05, 10, 64, 15);
  }
  assert.equal(passiveNpc.combatHostile, true);
  assert.equal(passiveNpc.combatTargetId, 'player');
  assert.equal(passiveNpc.alertState, 'combat');
});
