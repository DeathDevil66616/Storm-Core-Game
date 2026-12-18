import { EngineRuntimeBridge } from '../engine/EngineRuntimeBridge';
import {
  BlockType,
  getBlockLightEmission,
  isWaterBlock,
  isLavaBlock,
  isSolidCollidableBlock,
} from './BlockRegistry';
import { getProceduralBlockType } from './procedural';
import { SoundEngine } from '../audio/SoundEngine';
import {
  useStealthStore,
  type CqcPromptInfo,
  type MarkedNpcIndicator,
  type StealthAlertPhase,
  type StealthStance,
  type SuspicionArcEntry,
} from '../store/stealthStore';

export type StealthNoiseSource =
  | 'footstep'
  | 'sprint'
  | 'dive'
  | 'wall_knock'
  | 'decoy'
  | 'combat'
  | 'mining'
  | 'alert_shout';

export interface StealthNoiseEvent {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  strength: number; // 0..1
  source: StealthNoiseSource;
  age: number;
  maxAge: number;
}

export interface ThrownDecoy {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  bounces: number;
  age: number;
  maxAge: number;
  settled: boolean;
}

export interface WallCoverProbe {
  active: boolean;
  nx: number;
  nz: number;
  wallBlockX: number;
  wallBlockZ: number;
  wallHeight: number; // 1 = low block cover, 2 = full wall
  atLeftEdge: boolean;
  atRightEdge: boolean;
  peekDir: -1 | 0 | 1;
  snapX: number;
  snapZ: number;
}

export interface PlayerStealthRuntime {
  stance: StealthStance;
  isCrouching: boolean;
  isProne: boolean;
  inFoliage: boolean;
  inShadow: boolean;
  visibilityIndex: number; // 0..100
  camouflageIndex: number; // 0..100
  noiseLevel: number; // 0..100
  wallCover: WallCoverProbe;
  reflexTimeLeft: number;
  reflexCooldown: number;
  reflexTriggerNpcId: string | null;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
}

const FOLIAGE_BLOCK_SET = new Set<number>([
  BlockType.SHORT_GRASS,
  BlockType.TALL_GRASS,
  BlockType.FERN,
  BlockType.LARGE_FERN,
  BlockType.DEAD_BUSH,
  BlockType.SUGAR_CANE,
  BlockType.REEDS,
  BlockType.CATTAILS,
  BlockType.MEADOW_GRASS,
  BlockType.PRAIRIE_GRASS,
  BlockType.SAVANNA_GRASS,
  BlockType.DRY_GRASS,
  BlockType.YELLOW_GRASS,
  BlockType.COARSE_GRASS,
  BlockType.DENSE_GRASS,
  BlockType.FINE_GRASS,
  BlockType.STEPPE_GRASS,
  BlockType.ALPINE_GRASS,
  BlockType.TUNDRA_GRASS,
  BlockType.WILDFLOWER,
  BlockType.MEADOW_FLOWER,
  BlockType.FOREST_FLOWER,
  BlockType.TROPICAL_FLOWER,
  BlockType.ALPINE_FLOWER,
  BlockType.TUNDRA_FLOWER,
  BlockType.DESERT_FLOWER,
  BlockType.PRAIRIE_FLOWER,
  BlockType.SMALL_FLOWER,
  BlockType.FLOWER_PATCH,
  BlockType.DENSE_FLOWER_PATCH,
  BlockType.CLOVER,
  BlockType.GROUND_FERN,
  BlockType.HORSETAIL,
  BlockType.WILD_HERB,
  BlockType.FLOWER_MEADOW,
  BlockType.FERN_PATCH,
  BlockType.HERB_PATCH,
  BlockType.FOREST_UNDERSTORY,
  BlockType.SHRUB,
  BlockType.DENSE_SHRUB,
  BlockType.DRY_SHRUB,
  BlockType.DESERT_SHRUB,
  BlockType.THORN_SHRUB,
  BlockType.SAVANNA_SHRUB,
  BlockType.MEDITERRANEAN_SHRUB,
  BlockType.TEMPERATE_SHRUB,
  BlockType.BERRY_SHRUB,
  BlockType.ALPINE_SHRUB,
  BlockType.TUNDRA_SHRUB,
  BlockType.WILLOW_SHRUB,
  BlockType.HEATH,
  BlockType.HEATH_FLOWER,
  BlockType.DWARF_SHRUB,
  BlockType.OAK_LEAVES,
  BlockType.BIRCH_LEAVES,
  BlockType.SPRUCE_LEAVES,
  BlockType.ACACIA_LEAVES,
  BlockType.JUNGLE_LEAVES,
  BlockType.WET_GRASS,
  BlockType.MARSH_GRASS,
  BlockType.SWAMP_GRASS,
]);

export function isConcealingFoliageBlock(blockId: number): boolean {
  if (blockId <= 0) return false;
  return FOLIAGE_BLOCK_SET.has(blockId);
}

export function getWorldBlockFast(
  bx: number,
  by: number,
  bz: number,
  mods?: Record<string, number>
): number {
  if (mods) {
    const m = mods[`${bx},${by},${bz}`];
    if (m !== undefined) return m;
  }
  return getProceduralBlockType(bx, by, bz);
}

export function isOpaqueSightBlock(blockId: number): boolean {
  if (blockId <= 0) return false;
  if (isWaterBlock(blockId) || isLavaBlock(blockId)) return false;
  if (FOLIAGE_BLOCK_SET.has(blockId)) return false;
  if (blockId === BlockType.TORCH) return false;
  return isSolidCollidableBlock(blockId);
}

/**
 * Zero-allocation 3D voxel line-of-sight raymarch.
 * Returns true if unobstructed between (x1,y1,z1) and (x2,y2,z2).
 */
export function hasVoxelLineOfSight(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  mods?: Record<string, number>
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.65) return true;

  const stepSize = 0.42;
  const steps = Math.min(84, Math.floor(dist / stepSize));
  const invDist = 1 / dist;
  const ux = dx * invDist;
  const uy = dy * invDist;
  const uz = dz * invDist;

  let prevBx = 999999;
  let prevBy = 999999;
  let prevBz = 999999;

  for (let i = 1; i < steps; i++) {
    const t = i * stepSize;
    const px = x1 + ux * t;
    const py = y1 + uy * t;
    const pz = z1 + uz * t;
    const bx = Math.floor(px);
    const by = Math.floor(py);
    const bz = Math.floor(pz);
    if (bx === prevBx && by === prevBy && bz === prevBz) continue;
    prevBx = bx;
    prevBy = by;
    prevBz = bz;

    const blk = getWorldBlockFast(bx, by, bz, mods);
    if (isOpaqueSightBlock(blk)) {
      return false;
    }
  }
  return true;
}

const CARDINAL_DIRS = [
  { nx: 1, nz: 0 },
  { nx: -1, nz: 0 },
  { nx: 0, nz: 1 },
  { nx: 0, nz: -1 },
] as const;

export class StealthSystem {
  private static instance: StealthSystem | null = null;

  private noiseSeq = 1;
  private noises: StealthNoiseEvent[] = [];
  private decoys: ThrownDecoy[] = Array.from({ length: 6 }, () => ({
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    bounces: 0,
    age: 0,
    maxAge: 2.2,
    settled: false,
  }));

  private runtime: PlayerStealthRuntime = {
    stance: 'stand',
    isCrouching: false,
    isProne: false,
    inFoliage: false,
    inShadow: false,
    visibilityIndex: 45,
    camouflageIndex: 55,
    noiseLevel: 0,
    wallCover: {
      active: false,
      nx: 0,
      nz: 1,
      wallBlockX: 0,
      wallBlockZ: 0,
      wallHeight: 0,
      atLeftEdge: false,
      atRightEdge: false,
      peekDir: 0,
      snapX: 0,
      snapZ: 0,
    },
    reflexTimeLeft: 0,
    reflexCooldown: 0,
    reflexTriggerNpcId: null,
    playerX: 0,
    playerY: 72,
    playerZ: 0,
    playerYaw: 0,
  };

  private lastHudSyncMs = 0;
  private lastVisibilitySent = -1;
  private lastNoiseSent = -1;
  private lastStanceSent: StealthStance = 'stand';
  private lastReflexSent = false;
  private lastAlertSent: StealthAlertPhase = 'calm';
  private lastCoverPeekSent: -1 | 0 | 1 = 0;
  private lastEdgeLeftSent = false;
  private lastEdgeRightSent = false;
  private lastCqcKey = '';

  public static getInstance(): StealthSystem {
    if (!StealthSystem.instance) {
      StealthSystem.instance = new StealthSystem();
    }
    return StealthSystem.instance;
  }

  public getRuntime(): PlayerStealthRuntime {
    return this.runtime;
  }

  public getActiveDecoys(): readonly ThrownDecoy[] {
    return this.decoys;
  }

  public getActiveNoises(): readonly StealthNoiseEvent[] {
    return this.noises;
  }

  public getNpcTimeScale(): number {
    return this.runtime.reflexTimeLeft > 0 ? 0.28 : 1.0;
  }

  public reset(): void {
    this.noises.length = 0;
    for (let i = 0; i < this.decoys.length; i++) {
      this.decoys[i].active = false;
    }
    this.runtime.reflexTimeLeft = 0;
    this.runtime.reflexCooldown = 0;
    this.runtime.reflexTriggerNpcId = null;
    this.runtime.wallCover.active = false;
    this.runtime.noiseLevel = 0;
    this.lastCqcKey = '';
  }

  public emitNoise(
    x: number,
    y: number,
    z: number,
    radius: number,
    strength: number,
    source: StealthNoiseSource,
    maxAge: number = 1.6
  ): void {
    if (this.noises.length >= 24) {
      this.noises.shift();
    }
    this.noises.push({
      id: this.noiseSeq++,
      x,
      y,
      z,
      radius,
      strength: Math.max(0, Math.min(1, strength)),
      source,
      age: 0,
      maxAge,
    });
    if (source !== 'alert_shout') {
      this.runtime.noiseLevel = Math.min(
        100,
        Math.max(this.runtime.noiseLevel, Math.round(strength * 100))
      );
    }
  }

  public spawnDecoy(
    originX: number,
    originY: number,
    originZ: number,
    dirX: number,
    dirY: number,
    dirZ: number
  ): boolean {
    let slot: ThrownDecoy | null = null;
    for (let i = 0; i < this.decoys.length; i++) {
      if (!this.decoys[i].active) {
        slot = this.decoys[i];
        break;
      }
    }
    if (!slot) slot = this.decoys[0];
    const speed = 13.5;
    slot.active = true;
    slot.x = originX + dirX * 0.4;
    slot.y = originY + dirY * 0.4;
    slot.z = originZ + dirZ * 0.4;
    slot.vx = dirX * speed;
    slot.vy = dirY * speed + 3.2;
    slot.vz = dirZ * speed;
    slot.bounces = 0;
    slot.age = 0;
    slot.maxAge = 2.4;
    slot.settled = false;
    useStealthStore.getState().pushStealthFeedback('Isca arremessada');
    return true;
  }

  public triggerReflexMode(npcId: string): boolean {
    if (this.runtime.reflexTimeLeft > 0 || this.runtime.reflexCooldown > 0) {
      return false;
    }
    this.runtime.reflexTimeLeft = 2.1;
    this.runtime.reflexCooldown = 12.0;
    this.runtime.reflexTriggerNpcId = npcId;
    SoundEngine.playStealthReflexSlowMoSound(0.92);
    useStealthStore.getState().pushStealthFeedback('MODO REFLEXO — Neutralize antes do alerta!');
    return true;
  }

  public cancelReflexOnNeutralized(npcId: string): void {
    if (this.runtime.reflexTimeLeft > 0 && this.runtime.reflexTriggerNpcId === npcId) {
      this.runtime.reflexTimeLeft = 0;
      this.runtime.reflexTriggerNpcId = null;
      useStealthStore.getState().pushStealthFeedback('Ameaça neutralizada a tempo');
    }
  }

  public stepFrame(
    dt: number,
    getBlockFn?: (bx: number, by: number, bz: number) => number
  ): void {
    // Age noises
    for (let i = this.noises.length - 1; i >= 0; i--) {
      const n = this.noises[i];
      n.age += dt;
      if (n.age >= n.maxAge) {
        this.noises.splice(i, 1);
      }
    }

    // Reflex timers (real-time dt)
    if (this.runtime.reflexTimeLeft > 0) {
      this.runtime.reflexTimeLeft = Math.max(0, this.runtime.reflexTimeLeft - dt);
      if (this.runtime.reflexTimeLeft <= 0) {
        this.runtime.reflexTriggerNpcId = null;
      }
    }
    if (this.runtime.reflexCooldown > 0) {
      this.runtime.reflexCooldown = Math.max(0, this.runtime.reflexCooldown - dt);
    }

    // Natural acoustic decay
    this.runtime.noiseLevel = Math.max(0, this.runtime.noiseLevel - dt * 52);

    // Step thrown decoy physics
    const mods = EngineRuntimeBridge.getCurrentWorld()?.modifiedBlocks;
    const readBlock =
      getBlockFn ?? ((bx: number, by: number, bz: number) => getWorldBlockFast(bx, by, bz, mods));

    for (let i = 0; i < this.decoys.length; i++) {
      const d = this.decoys[i];
      if (!d.active) continue;
      d.age += dt;
      if (d.age >= d.maxAge) {
        d.active = false;
        continue;
      }
      if (d.settled) continue;

      d.vy -= 21.0 * dt;
      const nx = d.x + d.vx * dt;
      const ny = d.y + d.vy * dt;
      const nz = d.z + d.vz * dt;

      const blkX = readBlock(Math.floor(nx), Math.floor(d.y), Math.floor(d.z));
      if (isOpaqueSightBlock(blkX)) {
        d.vx *= -0.45;
        d.vz *= 0.72;
        if (d.bounces < 2) {
          d.bounces += 1;
          this.emitNoise(d.x, d.y, d.z, 17.0, 0.85, 'decoy', 2.0);
        }
      } else {
        d.x = nx;
      }

      const blkZ = readBlock(Math.floor(d.x), Math.floor(d.y), Math.floor(nz));
      if (isOpaqueSightBlock(blkZ)) {
        d.vz *= -0.45;
        d.vx *= 0.72;
        if (d.bounces < 2) {
          d.bounces += 1;
          this.emitNoise(d.x, d.y, d.z, 17.0, 0.85, 'decoy', 2.0);
        }
      } else {
        d.z = nz;
      }

      const blkY = readBlock(Math.floor(d.x), Math.floor(ny), Math.floor(d.z));
      if (isOpaqueSightBlock(blkY)) {
        if (Math.abs(d.vy) > 2.6 && d.bounces < 2) {
          d.vy = Math.abs(d.vy) * 0.36;
          d.vx *= 0.58;
          d.vz *= 0.58;
          d.bounces += 1;
          this.emitNoise(d.x, d.y, d.z, 18.0, 0.92, 'decoy', 2.2);
        } else {
          if (d.bounces === 0) {
            this.emitNoise(d.x, d.y, d.z, 18.0, 0.92, 'decoy', 2.2);
          }
          d.y = Math.floor(ny) + 1.04;
          d.vx = 0;
          d.vy = 0;
          d.vz = 0;
          d.settled = true;
        }
      } else {
        d.y = ny;
      }
    }
  }

  /**
   * Probes nearby solid blocks for MGSV dynamic wall-hugging cover & corner peeking.
   * Zero heap allocations — mutates runtime.wallCover in place.
   */
  public evaluateWallCover(
    px: number,
    py: number,
    pz: number,
    moveWorldX: number,
    moveWorldZ: number,
    camYaw: number,
    eligible: boolean,
    isCrouching: boolean,
    getBlockFn: (bx: number, by: number, bz: number) => number
  ): WallCoverProbe {
    const wc = this.runtime.wallCover;
    if (!eligible) {
      wc.active = false;
      wc.peekDir = 0;
      wc.atLeftEdge = false;
      wc.atRightEdge = false;
      return wc;
    }

    const baseBlockY = Math.floor(py + 0.32);
    const highBlockY = Math.floor(py + 1.25);

    let bestNx = 0;
    let bestNz = 0;
    let bestDist = 999;
    let bestWallBx = 0;
    let bestWallBz = 0;
    let bestWallHeight = 0;

    for (let i = 0; i < 4; i++) {
      const dir = CARDINAL_DIRS[i];
      // Wall lies opposite outward normal: -dir.nx, -dir.nz
      const probeX = px - dir.nx * 0.56;
      const probeZ = pz - dir.nz * 0.56;
      const bx = Math.floor(probeX);
      const bz = Math.floor(probeZ);

      const lowBlk = getBlockFn(bx, baseBlockY, bz);
      if (!isOpaqueSightBlock(lowBlk)) continue;

      const highBlk = getBlockFn(bx, highBlockY, bz);
      const hasFullWall = isOpaqueSightBlock(highBlk);
      // Standing players need at least 2-block wall or crouched behind 1-block low wall
      if (!hasFullWall && !isCrouching) continue;

      // Face coordinate of block facing player:
      // If outward normal is +1 -> face at bx + 1; if -1 -> face at bx
      const faceX = dir.nx > 0 ? bx + 1 : bx;
      const faceZ = dir.nz > 0 ? bz + 1 : bz;
      const gap =
        dir.nx !== 0
          ? Math.abs(px - faceX)
          : Math.abs(pz - faceZ);

      const maxGap = wc.active ? 0.72 : 0.58;
      if (gap > maxGap) continue;

      // Player should either be pressing toward the wall, moving sideways along it, or stationary next to it
      const moveLen = Math.hypot(moveWorldX, moveWorldZ);
      let score = gap;
      if (moveLen > 0.1) {
        const mnX = moveWorldX / moveLen;
        const mnZ = moveWorldZ / moveLen;
        const dotAway = mnX * dir.nx + mnZ * dir.nz;
        // Pulling directly away from wall disengages cover cleanly!
        if (dotAway > 0.58) continue;
        // Pressing toward wall strongly prefers that wall
        if (dotAway < -0.3) score -= 0.28;
      } else if (!wc.active && !isCrouching) {
        // When standing idle without pressing into wall, don't randomly snap unless crouched or already in cover
        continue;
      }

      if (wc.active && wc.nx === dir.nx && wc.nz === dir.nz) {
        score -= 0.16; // Hysteresis against flickering between corner walls
      }

      if (score < bestDist) {
        bestDist = score;
        bestNx = dir.nx;
        bestNz = dir.nz;
        bestWallBx = bx;
        bestWallBz = bz;
        bestWallHeight = hasFullWall ? 2 : 1;
      }
    }

    if (bestDist > 10) {
      wc.active = false;
      wc.peekDir = 0;
      wc.atLeftEdge = false;
      wc.atRightEdge = false;
      return wc;
    }

    wc.active = true;
    wc.nx = bestNx;
    wc.nz = bestNz;
    wc.wallBlockX = bestWallBx;
    wc.wallBlockZ = bestWallBz;
    wc.wallHeight = bestWallHeight;

    // Snap target just off the block face (radius 0.3 + tiny offset 0.04 = 0.34m from face)
    const faceX = bestNx > 0 ? bestWallBx + 1 : bestWallBx;
    const faceZ = bestNz > 0 ? bestWallBz + 1 : bestWallBz;
    wc.snapX = bestNx !== 0 ? faceX + bestNx * 0.34 : px;
    wc.snapZ = bestNz !== 0 ? faceZ + bestNz * 0.34 : pz;

    // Character faces outward normal (nx, nz), so character-left = (nz, -nx), character-right = (-nz, nx)
    const leftX = bestNz;
    const leftZ = -bestNx;
    const rightX = -bestNz;
    const rightZ = bestNx;

    // Check if adjacent wall block to character's left or right ends (corner!)
    const leftWallProbeX = Math.floor(px + leftX * 0.62 - bestNx * 0.56);
    const leftWallProbeZ = Math.floor(pz + leftZ * 0.62 - bestNz * 0.56);
    const leftClearProbeX = Math.floor(px + leftX * 0.62);
    const leftClearProbeZ = Math.floor(pz + leftZ * 0.62);
    wc.atLeftEdge =
      !isOpaqueSightBlock(getBlockFn(leftWallProbeX, baseBlockY, leftWallProbeZ)) &&
      !isOpaqueSightBlock(getBlockFn(leftClearProbeX, baseBlockY, leftClearProbeZ));

    const rightWallProbeX = Math.floor(px + rightX * 0.62 - bestNx * 0.56);
    const rightWallProbeZ = Math.floor(pz + rightZ * 0.62 - bestNz * 0.56);
    const rightClearProbeX = Math.floor(px + rightX * 0.62);
    const rightClearProbeZ = Math.floor(pz + rightZ * 0.62);
    wc.atRightEdge =
      !isOpaqueSightBlock(getBlockFn(rightWallProbeX, baseBlockY, rightWallProbeZ)) &&
      !isOpaqueSightBlock(getBlockFn(rightClearProbeX, baseBlockY, rightClearProbeZ));

    // Determine dynamic corner peek when near corner & looking/leaning toward the open edge
    let peek: -1 | 0 | 1 = 0;
    const lookFwdX = -Math.sin(camYaw);
    const lookFwdZ = -Math.cos(camYaw);
    const lookAlongLeft = lookFwdX * leftX + lookFwdZ * leftZ;
    const lookAlongRight = lookFwdX * rightX + lookFwdZ * rightZ;
    const moveAlongLeft = moveWorldX * leftX + moveWorldZ * leftZ;
    const moveAlongRight = moveWorldX * rightX + moveWorldZ * rightZ;

    if (wc.atLeftEdge && (lookAlongLeft > 0.28 || moveAlongLeft > 0.15)) {
      peek = -1;
    } else if (wc.atRightEdge && (lookAlongRight > 0.28 || moveAlongRight > 0.15)) {
      peek = 1;
    }
    wc.peekDir = peek;
    return wc;
  }

  /**
   * Computes player's real-time visibility/camouflage index & updates HUD state cleanly.
   */
  public updatePlayerStealthState(params: {
    px: number;
    py: number;
    pz: number;
    playerYaw: number;
    horizSpeed: number;
    isCrouching: boolean;
    isProne: boolean;
    isSprinting: boolean;
    isSprintFast: boolean;
    isDiveActive: boolean;
    selectedBlock: number;
    hasHeavyArmor: boolean;
    getBlockFn: (bx: number, by: number, bz: number) => number;
  }): void {
    const rt = this.runtime;
    rt.playerX = params.px;
    rt.playerY = params.py;
    rt.playerZ = params.pz;
    rt.playerYaw = params.playerYaw;
    rt.isCrouching = params.isCrouching;
    rt.isProne = params.isProne;

    const bx = Math.floor(params.px);
    const by = Math.floor(params.py);
    const bz = Math.floor(params.pz);

    // Check foliage concealment around feet/body
    let inFoliage = false;
    const checkOffsets = [
      [0, 0, 0],
      [0, 1, 0],
      [0.32, 0, 0],
      [-0.32, 0, 0],
      [0, 0, 0.32],
      [0, 0, -0.32],
    ];
    for (let i = 0; i < checkOffsets.length; i++) {
      const ox = Math.floor(params.px + checkOffsets[i][0]);
      const oy = by + checkOffsets[i][1];
      const oz = Math.floor(params.pz + checkOffsets[i][2]);
      if (isConcealingFoliageBlock(params.getBlockFn(ox, oy, oz))) {
        inFoliage = true;
        break;
      }
    }
    rt.inFoliage = inFoliage;

    // Shadow / Night check
    const tod = EngineRuntimeBridge.getTimeOfDay();
    const isNight = tod < 0.23 || tod > 0.79;
    const isDuskDawn = !isNight && (tod < 0.29 || tod > 0.72);
    let hasOverheadCover = false;
    for (let dy = 2; dy <= 7; dy++) {
      if (isOpaqueSightBlock(params.getBlockFn(bx, by + dy, bz))) {
        hasOverheadCover = true;
        break;
      }
    }
    const heldLight = params.selectedBlock > 0 && Boolean(getBlockLightEmission(params.selectedBlock));
    rt.inShadow = (isNight || hasOverheadCover) && !heldLight;

    // Stance label
    let stance: StealthStance = 'stand';
    if (params.isProne) stance = 'prone';
    else if (rt.wallCover.active) stance = 'cover';
    else if (params.isCrouching) stance = 'crouch';
    rt.stance = stance;

    // Visibility Index (0 = practically invisible, 100 = spotlighted sprinting)
    let vis = 68;
    if (stance === 'prone') vis = 18;
    else if (stance === 'cover') vis = params.isCrouching ? 16 : 26;
    else if (stance === 'crouch') vis = 38;

    // Motion penalty
    if (params.isDiveActive) vis += 28;
    else if (params.isSprintFast) vis += 30;
    else if (params.isSprinting) vis += 20;
    else if (params.horizSpeed > 0.25) vis += params.isProne ? 6 : params.isCrouching ? 8 : 14;
    else vis -= 4;

    // Foliage camo (strongest when crouched or prone!)
    if (inFoliage) {
      vis -= stance === 'prone' ? 14 : stance === 'crouch' || stance === 'cover' ? 18 : 6;
    }
    if (isNight && !heldLight) vis -= 16;
    else if (isDuskDawn && !heldLight) vis -= 7;
    if (hasOverheadCover && !heldLight) vis -= 9;
    if (heldLight) vis += 24;
    if (params.hasHeavyArmor) vis += 6;
    if (rt.wallCover.active && rt.wallCover.peekDir !== 0) vis += 8;

    rt.visibilityIndex = Math.max(4, Math.min(100, Math.round(vis)));
    rt.camouflageIndex = 100 - rt.visibilityIndex;

    // Target continuous movement noise
    if (params.horizSpeed > 0.2) {
      const armorNoiseBonus = params.hasHeavyArmor ? 8 : 0;
      const floorNoise =
        params.isSprintFast
          ? 84
          : params.isSprinting
          ? 62
          : params.isProne
          ? 12
          : params.isCrouching
          ? 17
          : 38;
      rt.noiseLevel = Math.max(rt.noiseLevel, Math.min(100, floorNoise + armorNoiseBonus));
    }
  }

  public pushHudTelemetry(
    suspicionArcs: SuspicionArcEntry[],
    markedIndicators: MarkedNpcIndicator[],
    cqcPrompt: CqcPromptInfo | null,
    alertPhase: StealthAlertPhase,
    isDiveActive: boolean
  ): void {
    const now = performance.now();
    const rt = this.runtime;
    const visQ = Math.round(rt.visibilityIndex);
    const noiseQ = Math.round(rt.noiseLevel);
    const reflexOn = rt.reflexTimeLeft > 0;
    const cqcKey = cqcPrompt ? `${cqcPrompt.npcId}:${cqcPrompt.action}` : '';

    const urgentChange =
      rt.stance !== this.lastStanceSent ||
      reflexOn !== this.lastReflexSent ||
      alertPhase !== this.lastAlertSent ||
      rt.wallCover.peekDir !== this.lastCoverPeekSent ||
      rt.wallCover.atLeftEdge !== this.lastEdgeLeftSent ||
      rt.wallCover.atRightEdge !== this.lastEdgeRightSent ||
      cqcKey !== this.lastCqcKey;

    if (!urgentChange && now - this.lastHudSyncMs < 75) {
      // Even at 13Hz, check if nothing meaningful changed when calm
      if (
        !reflexOn &&
        suspicionArcs.length === 0 &&
        markedIndicators.length === 0 &&
        Math.abs(visQ - this.lastVisibilitySent) < 3 &&
        Math.abs(noiseQ - this.lastNoiseSent) < 4
      ) {
        return;
      }
    }

    this.lastHudSyncMs = now;
    this.lastVisibilitySent = visQ;
    this.lastNoiseSent = noiseQ;
    this.lastStanceSent = rt.stance;
    this.lastReflexSent = reflexOn;
    this.lastAlertSent = alertPhase;
    this.lastCoverPeekSent = rt.wallCover.peekDir;
    this.lastEdgeLeftSent = rt.wallCover.atLeftEdge;
    this.lastEdgeRightSent = rt.wallCover.atRightEdge;
    this.lastCqcKey = cqcKey;

    useStealthStore.getState().setStealthSnapshot({
      stance: rt.stance,
      isProne: rt.isProne,
      isWallCover: rt.wallCover.active,
      wallPeekSide: rt.wallCover.peekDir,
      canCornerPeekLeft: rt.wallCover.atLeftEdge,
      canCornerPeekRight: rt.wallCover.atRightEdge,
      isDiveActive,
      inFoliage: rt.inFoliage,
      inShadow: rt.inShadow,
      visibilityIndex: visQ,
      camouflageIndex: rt.camouflageIndex,
      noiseLevel: noiseQ,
      reflexActive: reflexOn,
      reflexProgress: reflexOn ? Math.max(0, Math.min(1, rt.reflexTimeLeft / 2.1)) : 0,
      alertPhase,
      cqcPrompt,
      suspicionArcs,
      markedIndicators,
    });
  }
}
