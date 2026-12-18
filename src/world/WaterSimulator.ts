import { getProceduralBlockType, MIN_WORLD_Y, getBedrockZeroInternalY } from './procedural';
import { isFloraBlock, isWaterBlock, isLavaBlock, getBlockId } from './BlockRegistry';
import {
  packChunkKey,
  packVoxelKey,
  unpackVoxelX,
  unpackVoxelY,
  unpackVoxelZ,
  VOXEL_STEP_X,
  VOXEL_STEP_Y,
  VOXEL_STEP_Z,
} from './ModifiedBlocksIndex';

import { registerWorldGenConfigListener } from './WorldSettings';
import { registerSeedChangeListener } from './seed';

const ID_TORCH = getBlockId('sc:torch');
const ID_SPONGE = getBlockId('sc:sponge');

const MAX_FLUID_PROC_CACHE = 8192;
const fluidProcBlockCache = new Map<number, number>();

registerWorldGenConfigListener(() => {
  fluidProcBlockCache.clear();
});

registerSeedChangeListener(() => {
  fluidProcBlockCache.clear();
});

function getCachedFluidProceduralBlock(x: number, y: number, z: number, precomputedKey?: number): number {
  const key = precomputedKey !== undefined ? precomputedKey : packVoxelKey(x, y, z);
  let b = fluidProcBlockCache.get(key);
  if (b === undefined) {
    if (fluidProcBlockCache.size >= MAX_FLUID_PROC_CACHE) {
      const oldest = fluidProcBlockCache.keys().next().value;
      if (oldest !== undefined) fluidProcBlockCache.delete(oldest);
    }
    b = getProceduralBlockType(x, y, z);
    fluidProcBlockCache.set(key, b);
  }
  return b;
}

interface WaterOrigin {
  ox: number;
  oz: number;
  oy: number;
}

const EMPTY_FLUID_MAP: Map<number, number> = new Map();

export class WaterSimulator {
  // Map of packVoxelKey(x,y,z) to layer count (1 to 25)
  private waterLevels: Map<number, number> = new Map();
  // Spatial chunk buckets (packChunkKey(cx,cz) -> Map<packVoxelKey(x,y,z), layers>) for O(1) getWaterInChunk
  private chunkWaterBuckets: Map<number, Map<number, number>> = new Map();
  // Origin coordinates for each water voxel to enforce the 25-block expansion limit (1 central + 24 around)
  private origins: Map<number, WaterOrigin> = new Map();
  // Sponges (block 8) that dry a 30x30 area
  private sponges: Map<number, { sx: number; sy: number; sz: number }> = new Map();
  // Incremental active frontier: only non-settled water cells whose neighborhood changed are evaluated per tick
  private activeCells: Set<number> = new Set();
  private wokenThisTick: Set<number> = new Set();
  // Reusable scratch arrays for zero-allocation tick() and sponge removal
  private readonly sortedKeysScratch: number[] = [];
  private readonly deactivatedScratch: number[] = [];
  private readonly spongeDeleteScratch: number[] = [];
  private isSettled = true;
  private changedInCurrentTick = false;

  private getModifiedBlock: (x: number, y: number, z: number, voxelKey?: number) => number | string | undefined;
  private onWaterChanged: (
    x: number,
    y: number,
    z: number,
    layers: number,
    voxelKey: number,
    chunkKey: number
  ) => void;

  public static readonly CARDINAL_DIRS: [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];

  constructor(
    getModifiedBlock: (x: number, y: number, z: number, voxelKey?: number) => number | string | undefined,
    onWaterChanged: (
      x: number,
      y: number,
      z: number,
      layers: number,
      voxelKey?: number,
      chunkKey?: number
    ) => void
  ) {
    this.getModifiedBlock = getModifiedBlock;
    this.onWaterChanged = onWaterChanged;
  }

  private wakeWaterKey(key: number): void {
    if (this.waterLevels.has(key)) {
      this.activeCells.add(key);
      this.wokenThisTick.add(key);
      this.isSettled = false;
    }
  }

  private wakeWaterNeighborhood(key: number): void {
    this.wakeWaterKey(key);
    this.wakeWaterKey(key - VOXEL_STEP_Y);
    this.wakeWaterKey(key + VOXEL_STEP_Y);
    this.wakeWaterKey(key + VOXEL_STEP_Y * 2);
    this.wakeWaterKey(key + VOXEL_STEP_Y * 3);
    this.wakeWaterKey(key + VOXEL_STEP_Y * 4);
    this.wakeWaterKey(key + VOXEL_STEP_Y * 5);
    this.wakeWaterKey(key + VOXEL_STEP_X);
    this.wakeWaterKey(key - VOXEL_STEP_X);
    this.wakeWaterKey(key + VOXEL_STEP_Z);
    this.wakeWaterKey(key - VOXEL_STEP_Z);
    // Neighboring cells at y+1 check drop-offs onto (x, y, z)
    this.wakeWaterKey(key + VOXEL_STEP_Y + VOXEL_STEP_X);
    this.wakeWaterKey(key + VOXEL_STEP_Y - VOXEL_STEP_X);
    this.wakeWaterKey(key + VOXEL_STEP_Y + VOXEL_STEP_Z);
    this.wakeWaterKey(key + VOXEL_STEP_Y - VOXEL_STEP_Z);
  }

  public getActiveCellCount(): number {
    return this.activeCells.size;
  }

  public getTotalCellCount(): number {
    return this.waterLevels.size;
  }

  /**
   * Returns true if a block is inside the 30x30 absorption zone of any active sponge.
   */
  public isInSpongeZone(x: number, y: number, z: number): boolean {
    if (this.sponges.size === 0) return false;
    for (const { sx, sy, sz } of this.sponges.values()) {
      if (Math.abs(x - sx) <= 15 && Math.abs(z - sz) <= 15 && Math.abs(y - sy) <= 15) {
        return true;
      }
    }
    return false;
  }

  /**
   * Add a sponge block at (sx, sy, sz) and immediately absorb all water in 30x30 area.
   * Uses spatial chunkWaterBuckets instead of scanning global waterLevels.
   */
  public addSponge(sx: number, sy: number, sz: number) {
    this.isSettled = false;
    const sKey = packVoxelKey(sx, sy, sz);
    this.sponges.set(sKey, { sx, sy, sz });

    this.spongeDeleteScratch.length = 0;
    const minCx = (sx - 15) >> 6;
    const maxCx = (sx + 15) >> 6;
    const minCz = (sz - 15) >> 6;
    const maxCz = (sz + 15) >> 6;
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const bucket = this.chunkWaterBuckets.get(packChunkKey(cx, cz));
        if (!bucket) continue;
        for (const wKey of bucket.keys()) {
          const wx = unpackVoxelX(wKey);
          const wy = unpackVoxelY(wKey);
          const wz = unpackVoxelZ(wKey);
          if (Math.abs(wx - sx) <= 15 && Math.abs(wz - sz) <= 15 && Math.abs(wy - sy) <= 15) {
            this.spongeDeleteScratch.push(wKey);
          }
        }
      }
    }

    for (let i = 0; i < this.spongeDeleteScratch.length; i++) {
      const wKey = this.spongeDeleteScratch[i];
      this.origins.delete(wKey);
      this.setWater(unpackVoxelX(wKey), unpackVoxelY(wKey), unpackVoxelZ(wKey), 0, wKey);
    }
    this.spongeDeleteScratch.length = 0;
  }

  /**
   * Remove a sponge block, allowing surrounding water to flow back in.
   */
  public removeSponge(sx: number, sy: number, sz: number) {
    this.sponges.delete(packVoxelKey(sx, sy, sz));
    const minCx = (sx - 17) >> 6;
    const maxCx = (sx + 17) >> 6;
    const minCz = (sz - 17) >> 6;
    const maxCz = (sz + 17) >> 6;
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const bucket = this.chunkWaterBuckets.get(packChunkKey(cx, cz));
        if (!bucket) continue;
        for (const wKey of bucket.keys()) {
          const wx = unpackVoxelX(wKey);
          const wy = unpackVoxelY(wKey);
          const wz = unpackVoxelZ(wKey);
          if (Math.abs(wx - sx) <= 17 && Math.abs(wz - sz) <= 17 && Math.abs(wy - sy) <= 17) {
            this.wakeWaterKey(wKey);
          }
        }
      }
    }
    this.isSettled = this.activeCells.size === 0;
  }

  /**
   * Returns true if the block is a solid obstacle for water.
   */
  public isSolid(x: number, y: number, z: number, precomputedKey?: number): boolean {
    if (y < MIN_WORLD_Y || y === getBedrockZeroInternalY()) return true; // World bedrock floor

    const key = precomputedKey !== undefined ? precomputedKey : packVoxelKey(x, y, z);
    const mod = this.getModifiedBlock(x, y, z, key);
    const b = mod !== undefined ? mod : getCachedFluidProceduralBlock(x, y, z, key);
    const id = typeof b === 'number' ? b : getBlockId(b);
    // 0 = Air, Torch, Water, flora = passable
    return id !== 0 && id !== ID_TORCH && !isWaterBlock(id) && !isFloraBlock(id);
  }

  /**
   * Returns true if the voxel at (x, y, z) is an unmodified natural water block (ocean, river, lake, aquifer).
   */
  public isNaturalWater(x: number, y: number, z: number, precomputedKey?: number): boolean {
    if (y < MIN_WORLD_Y || this.isInSpongeZone(x, y, z)) return false;
    const key = precomputedKey !== undefined ? precomputedKey : packVoxelKey(x, y, z);
    if (this.waterLevels.has(key) || this.origins.has(key)) return false;
    const mod = this.getModifiedBlock(x, y, z, key);
    if (mod !== undefined) {
      const id = typeof mod === 'number' ? mod : getBlockId(mod);
      return isWaterBlock(id);
    }
    const b = getCachedFluidProceduralBlock(x, y, z, key);
    return isWaterBlock(b);
  }

  /**
   * Set water layer directly at (x, y, z) and trigger chunk mesh callback.
   */
  public setWater(x: number, y: number, z: number, layers: number, precomputedKey?: number) {
    const key = precomputedKey !== undefined ? precomputedKey : packVoxelKey(x, y, z);
    const cKey = packChunkKey(x >> 6, z >> 6);
    if (
      layers <= 0 ||
      this.isInSpongeZone(x, y, z) ||
      this.isSolid(x, y, z, key) ||
      (!this.origins.has(key) && this.isNaturalWater(x, y, z, key))
    ) {
      if (this.waterLevels.has(key)) {
        this.waterLevels.delete(key);
        this.origins.delete(key);
        this.activeCells.delete(key);
        const bucket = this.chunkWaterBuckets.get(cKey);
        if (bucket) {
          bucket.delete(key);
          if (bucket.size === 0) this.chunkWaterBuckets.delete(cKey);
        }
        this.changedInCurrentTick = true;
        this.wakeWaterNeighborhood(key);
        this.isSettled = false;
        this.onWaterChanged(x, y, z, 0, key, cKey);
      }
    } else {
      const clamped = Math.min(25, Math.max(1, Math.round(layers)));
      const old = this.waterLevels.get(key);
      if (old !== clamped) {
        this.waterLevels.set(key, clamped);
        let bucket = this.chunkWaterBuckets.get(cKey);
        if (!bucket) {
          bucket = new Map();
          this.chunkWaterBuckets.set(cKey, bucket);
        }
        bucket.set(key, clamped);
        this.changedInCurrentTick = true;
        this.wakeWaterNeighborhood(key);
        this.isSettled = false;
        this.onWaterChanged(x, y, z, clamped, key, cKey);
      }
    }
  }

  public getWater(x: number, y: number, z: number, precomputedKey?: number): number {
    return this.waterLevels.get(precomputedKey !== undefined ? precomputedKey : packVoxelKey(x, y, z)) || 0;
  }

  public getWaterByKey(voxelKey: number): number {
    return this.waterLevels.get(voxelKey) || 0;
  }

  public clearWater(x: number, y: number, z: number, precomputedKey?: number) {
    const key = precomputedKey !== undefined ? precomputedKey : packVoxelKey(x, y, z);
    this.origins.delete(key);
    this.setWater(x, y, z, 0, key);
  }

  /**
   * Place water at (x, y, z).
   * Initially forms a single solid cubic block in the center with 25 layers (height 1.0).
   * Over time, it unrolls and distributes itself as a fluid across at most 25 blocks (1 center + 24 surrounding)
   * until settling into a single layer of water across the 25 blocks.
   */
  public addWater(x: number, y: number, z: number, layers: number = 25) {
    const key = packVoxelKey(x, y, z);
    if (this.isInSpongeZone(x, y, z) || this.isSolid(x, y, z, key)) return;

    const current = this.waterLevels.get(key) || 0;
    // Prevent infinite superposition: max 25 layers per voxel
    if (current >= 25) return;

    const target = Math.min(25, current + layers);

    this.origins.set(key, { ox: x, oz: z, oy: y });
    this.setWater(x, y, z, target, key);
  }

  /**
   * Called when any block in the world is placed or broken.
   * If a block below water is broken, the water persists and immediately falls down.
   */
  public notifyBlockChanged(x: number, y: number, z: number, precomputedKey?: number) {
    const key = precomputedKey !== undefined ? precomputedKey : packVoxelKey(x, y, z);
    this.wakeWaterNeighborhood(key);
    const mod = this.getModifiedBlock(x, y, z, key);
    const bId = mod !== undefined ? (typeof mod === 'number' ? mod : getBlockId(mod)) : undefined;

    // If a block was broken next to or below natural water and turned into natural water (ID_WATER),
    // clear any overlapping dynamic layers at (x, y, z) and let it cascade into open air below if any.
    if (bId !== undefined && isWaterBlock(bId)) {
      if (this.waterLevels.has(key)) {
        this.clearWater(x, y, z, key);
      }
      const belowKey = key - VOXEL_STEP_Y;
      if (!this.isSolid(x, y - 1, z, belowKey) && !this.isNaturalWater(x, y - 1, z, belowKey) && !this.isInSpongeZone(x, y - 1, z)) {
        this.addWater(x, y - 1, z, 25);
      }
      return;
    }

    // If sponge was placed or removed
    if (bId === ID_SPONGE) {
      this.addSponge(x, y, z);
      return;
    } else if (this.sponges.has(key)) {
      this.removeSponge(x, y, z);
    }

    // If a solid block was placed: displace or clear existing water at (x, y, z)
    if (this.isSolid(x, y, z, key)) {
      const currentWater = this.waterLevels.get(key) || 0;
      if (currentWater > 0) {
        this.clearWater(x, y, z, key);
        // Attempt to displace layers to an adjacent non-solid space
        for (let d = 0; d < 4; d++) {
          const dx = WaterSimulator.CARDINAL_DIRS[d][0];
          const dz = WaterSimulator.CARDINAL_DIRS[d][1];
          const nx = x + dx;
          const nz = z + dz;
          const nKey = key + dx * VOXEL_STEP_X + dz * VOXEL_STEP_Z;
          if (!this.isSolid(nx, y, nz, nKey) && !this.isInSpongeZone(nx, y, nz)) {
            this.addWater(nx, y, nz, currentWater);
            break;
          }
        }
      }
    } else {
      // A block was broken (turned into air):
      // Check if there is dynamic water directly ABOVE (x, y + 1, z) or natural water above/adjacent.
      const aboveKey = key + VOXEL_STEP_Y;
      const waterAbove = this.waterLevels.get(aboveKey) || 0;
      if (waterAbove > 0) {
        // Transfer the water layers down into (x, y, z)
        this.clearWater(x, y + 1, z, aboveKey);
        this.origins.set(key, { ox: x, oz: z, oy: y });
        this.setWater(x, y, z, waterAbove, key);
      } else if (this.isNaturalWater(x, y + 1, z, aboveKey)) {
        this.addWater(x, y, z, 25);
      } else {
        for (let d = 0; d < 4; d++) {
          const dx = WaterSimulator.CARDINAL_DIRS[d][0];
          const dz = WaterSimulator.CARDINAL_DIRS[d][1];
          const adjKey = key + dx * VOXEL_STEP_X + dz * VOXEL_STEP_Z;
          const adjWater = this.waterLevels.get(adjKey) || 0;
          if (adjWater > 1) {
            const origin = this.origins.get(adjKey);
            const ox = origin ? origin.ox : x + dx;
            const oy = origin ? origin.oy : y;
            const oz = origin ? origin.oz : z + dz;
            if (Math.abs(x - ox) <= 2 && Math.abs(z - oz) <= 2) {
              const transfer = Math.max(1, Math.floor(adjWater / 2));
              this.setWater(x + dx, y, z + dz, adjWater - transfer, adjKey);
              this.origins.set(key, { ox, oy, oz });
              this.setWater(x, y, z, transfer, key);
              break;
            }
          }
        }
      }
    }
  }

  /**
   * Main simulation tick for fluid physics (incremental active-frontier evaluation).
   * 1. Gravity: Downward vertical fall takes absolute precedence.
   * 2. Horizontal fluid leveling & layer deconstruction:
   *    Water resting on a floor flows to adjacent lower blocks within the 25-block boundary
   *    (1 central block + 24 surrounding blocks), deconstructing layer by layer until
   *    reaching a tranquil single layer distributed across the 25 blocks.
   *    The total quantity of fluid is strictly conserved (finite 25 layers total).
   */
  public tick(playerX?: number, playerY?: number, playerZ?: number, maxDist: number = 42) {
    if (this.waterLevels.size === 0) {
      if (this.activeCells.size > 0) this.activeCells.clear();
      this.isSettled = true;
      return;
    }
    if (this.isSettled && this.activeCells.size === 0) return;
    if (this.activeCells.size === 0) {
      this.isSettled = true;
      return;
    }

    this.changedInCurrentTick = false;
    this.wokenThisTick.clear();
    this.deactivatedScratch.length = 0;
    const hasDistCutoff = playerX !== undefined && playerZ !== undefined;
    const maxDistSq = maxDist * maxDist;
    let hadDistDeferred = false;

    // Zero-allocation snapshot of active voxel keys sorted by Y ascending (lower 12 bits = y + VOXEL_Y_BIAS)
    const keys = this.sortedKeysScratch;
    keys.length = 0;
    for (const key of this.activeCells) {
      if (!this.waterLevels.has(key)) {
        this.activeCells.delete(key);
        continue;
      }
      if (hasDistCutoff) {
        const x = unpackVoxelX(key);
        const z = unpackVoxelZ(key);
        const dx = x - playerX;
        const dz = z - playerZ;
        if (dx * dx + dz * dz > maxDistSq) {
          hadDistDeferred = true;
          continue;
        }
      }
      keys.push(key);
    }
    if (keys.length > 1) {
      keys.sort((a, b) => ((a >>> 0) & 0xfff) - ((b >>> 0) & 0xfff));
    }

    // 2. Vertical Gravity Cascade:
    // Any active fluid that has open air beneath it falls downward immediately.
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      let currentLayers = this.waterLevels.get(key);
      if (!currentLayers || currentLayers <= 0) continue;

      const x = unpackVoxelX(key);
      const y = unpackVoxelY(key);
      const z = unpackVoxelZ(key);

      if (this.isInSpongeZone(x, y, z) || this.isSolid(x, y, z, key)) {
        this.clearWater(x, y, z, key);
        continue;
      }

      // Check if space directly below is open
      let belowStepKey = key - VOXEL_STEP_Y;
      if (!this.isSolid(x, y - 1, z, belowStepKey)) {
        if (this.isInSpongeZone(x, y - 1, z)) {
          this.clearWater(x, y, z, key);
          continue;
        }

        // If directly above a natural water body (ocean/river/lake), let dynamic water
        // smoothly drain into the natural water body instead of vanishing mid-air or floating forever
        if (this.isNaturalWater(x, y - 1, z, belowStepKey)) {
          const aboveKey = key + VOXEL_STEP_Y;
          const fedFromAbove =
            (this.waterLevels.get(aboveKey) || 0) > 0 || this.isNaturalWater(x, y + 1, z, aboveKey);
          if (!fedFromAbove) {
            const drained = currentLayers - Math.max(2, Math.ceil(currentLayers * 0.4));
            if (drained <= 0) {
              this.clearWater(x, y, z, key);
            } else {
              this.setWater(x, y, z, drained, key);
            }
          }
          continue;
        }

        // Find the landing voxel directly underneath (up to 4 blocks per tick for smooth cascade)
        const minStepY = Math.max(MIN_WORLD_Y + 1, y - 4);
        let targetY = y - 1;
        let belowKey = belowStepKey;
        while (
          targetY > minStepY &&
          !this.isSolid(x, targetY - 1, z, belowKey - VOXEL_STEP_Y) &&
          !this.isNaturalWater(x, targetY - 1, z, belowKey - VOXEL_STEP_Y) &&
          (this.waterLevels.get(belowKey) || 0) === 0
        ) {
          targetY--;
          belowKey -= VOXEL_STEP_Y;
        }

        const belowLayers = this.waterLevels.get(belowKey) || 0;
        const spaceBelow = 25 - belowLayers;

        if (spaceBelow > 0) {
          const dropAmount = Math.min(currentLayers, spaceBelow);
          currentLayers -= dropAmount;

          if (currentLayers <= 0) {
            this.clearWater(x, y, z, key);
          } else {
            this.setWater(x, y, z, currentLayers, key);
          }

          const newBelow = belowLayers + dropAmount;
          this.origins.set(belowKey, { ox: x, oz: z, oy: targetY });
          this.setWater(x, targetY, z, newBelow, belowKey);
        }
      }
    }
    keys.length = 0;

    // 3. Horizontal Fluid Spreading & Layer Deconstruction (over active frontier only):
    // Only applies to fluid resting on solid floor or supported by full water below.
    // Limits expansion strictly to 1 central block + 24 surrounding blocks (25 blocks total).
    for (const key of this.activeCells) {
      const curLayers = this.waterLevels.get(key);
      if (!curLayers || curLayers <= 0) {
        this.deactivatedScratch.push(key);
        continue;
      }

      const x = unpackVoxelX(key);
      const y = unpackVoxelY(key);
      const z = unpackVoxelZ(key);

      if (hasDistCutoff) {
        const dx = x - playerX;
        const dz = z - playerZ;
        if (dx * dx + dz * dz > maxDistSq) {
          hadDistDeferred = true;
          continue;
        }
      }

      const belowKey = key - VOXEL_STEP_Y;

      // Must be resting on floor or on full water
      const belowNatural = this.isNaturalWater(x, y - 1, z, belowKey);
      const isResting =
        this.isSolid(x, y - 1, z, belowKey) ||
        belowNatural ||
        (this.waterLevels.get(belowKey) || 0) >= 25;
      if (!isResting) {
        // If resting check fails, keep non-resting cell active unless drained on next step
        continue;
      }

      const origin = this.origins.get(key);
      const ox = origin ? origin.ox : x;
      const oz = origin ? origin.oz : z;
      const oy = origin ? origin.oy : y;
      const currDist = Math.abs(x - ox) + Math.abs(z - oz);

      let hasBestCand = false;
      let bestNx = 0;
      let bestNz = 0;
      let bestNKey = 0;
      let bestNLayers = 0;
      let bestIsDropOff = false;
      let bestNDist = 0;
      let minNLayers = curLayers;

      for (let d = 0; d < 4; d++) {
        const dx = WaterSimulator.CARDINAL_DIRS[d][0];
        const dz = WaterSimulator.CARDINAL_DIRS[d][1];
        const nx = x + dx;
        const nz = z + dz;
        // Enforce 5x5 (25-block) horizontal spread limit around origin
        if (Math.abs(nx - ox) > 2 || Math.abs(nz - oz) > 2) {
          continue;
        }
        const nKey = key + dx * VOXEL_STEP_X + dz * VOXEL_STEP_Z;

        // Cannot flow into solid walls, sponge zones, or natural water bodies
        if (this.isSolid(nx, y, nz, nKey) || this.isInSpongeZone(nx, y, nz) || this.isNaturalWater(nx, y, nz, nKey)) {
          continue;
        }

        const nBelowKey = nKey - VOXEL_STEP_Y;
        const isDropOff =
          !this.isSolid(nx, y - 1, nz, nBelowKey) && !this.isNaturalWater(nx, y - 1, nz, nBelowKey);
        const nLayers = this.waterLevels.get(nKey) || 0;
        const nDist = Math.abs(nx - ox) + Math.abs(nz - oz);

        if (isDropOff) {
          // Drop-off edge takes top priority (even 1 layer can slide over a ledge)
          hasBestCand = true;
          bestNx = nx;
          bestNz = nz;
          bestNKey = nKey;
          bestNLayers = nLayers;
          bestIsDropOff = true;
          bestNDist = nDist;
          break;
        } else if (curLayers > 1 && nLayers < curLayers) {
          const diff = curLayers - nLayers;
          // Allow diff === 1 outward from origin or into empty block so water levels out completely without oscillating
          const canLevel = diff >= 2 || nLayers === 0 || nDist > currDist;
          if (canLevel && (nLayers < minNLayers || (nLayers === minNLayers && hasBestCand && nDist > bestNDist))) {
            minNLayers = nLayers;
            hasBestCand = true;
            bestNx = nx;
            bestNz = nz;
            bestNKey = nKey;
            bestNLayers = nLayers;
            bestIsDropOff = false;
            bestNDist = nDist;
          }
        }
      }

      if (!hasBestCand) {
        if (!belowNatural && !this.wokenThisTick.has(key)) {
          this.deactivatedScratch.push(key);
        }
        continue;
      }

      const diff = curLayers - bestNLayers;
      if (diff < 1 && !bestIsDropOff) {
        if (!belowNatural && !this.wokenThisTick.has(key)) {
          this.deactivatedScratch.push(key);
        }
        continue;
      }

      // Realistic layer transfer: 1 to 2 layers per neighbor per tick
      const transferAmount = bestIsDropOff
        ? Math.min(2, curLayers)
        : Math.min(2, Math.max(1, Math.floor(diff / 2)));

      if (transferAmount <= 0) {
        if (!belowNatural && !this.wokenThisTick.has(key)) {
          this.deactivatedScratch.push(key);
        }
        continue;
      }

      const newCurLayers = curLayers - transferAmount;
      this.setWater(x, y, z, newCurLayers, key);

      // Neighbor inherits the origin for boundary tracking BEFORE setWater so isNaturalWater check knows it's dynamic
      if (!this.origins.has(bestNKey)) {
        this.origins.set(bestNKey, { ox, oz, oy });
      }
      const newNLayers = Math.min(25, bestNLayers + transferAmount);
      this.setWater(bestNx, y, bestNz, newNLayers, bestNKey);
    }

    for (let i = 0; i < this.deactivatedScratch.length; i++) {
      const dk = this.deactivatedScratch[i];
      if (!this.wokenThisTick.has(dk)) {
        this.activeCells.delete(dk);
      }
    }
    this.deactivatedScratch.length = 0;
    this.wokenThisTick.clear();

    if (!this.changedInCurrentTick && this.activeCells.size === 0 && !hadDistDeferred) {
      this.isSettled = true;
    }
  }

  /**
   * O(1) spatial chunk bucket lookup for ChunkManager.
   */
  public getWaterInChunk(cx: number, cz: number): Map<number, number> {
    if (this.waterLevels.size === 0) return EMPTY_FLUID_MAP;
    return this.chunkWaterBuckets.get(packChunkKey(cx, cz)) ?? EMPTY_FLUID_MAP;
  }

  public reset(): void {
    this.waterLevels.clear();
    this.chunkWaterBuckets.clear();
    this.origins.clear();
    this.sponges.clear();
    this.activeCells.clear();
    this.wokenThisTick.clear();
    this.sortedKeysScratch.length = 0;
    this.deactivatedScratch.length = 0;
    this.spongeDeleteScratch.length = 0;
    this.isSettled = true;
    this.changedInCurrentTick = false;
    fluidProcBlockCache.clear();
  }
}

/**
 * Simulador de Fluido para Lava (densa, pesada e viscosa):
 * - O bloco original de lava possui 15 camadas de 16 (altura 15/16 = 0.9375, exatamente 1 pixel a menos que os blocos cheios).
 * - Propaga-se muito mais devagar que a água e alcança uma distância horizontal menor (máximo de 3 blocos: 15 -> 11 -> 7 -> 3).
 * - Escorre verticalmente (14/16) quando o bloco abaixo está livre.
 */
export class LavaSimulator {
  public static readonly MAX_LAYERS = 15; // 15/16 = 0.9375 (1 pixel a menos que 16/16)
  public static readonly FALLING_LAYERS = 14;
  public static readonly HORIZ_STEP_DROP = 4; // 15 -> 11 -> 7 -> 3 (alcance máximo de 3 blocos laterais)

  private lavaLevels: Map<number, number> = new Map();
  private chunkLavaBuckets: Map<number, Map<number, number>> = new Map();
  private sources: Set<number> = new Set();
  private naturalSeededSources: Set<number> = new Set();
  private origins: Map<number, WaterOrigin> = new Map();
  private sponges: Map<number, { sx: number; sy: number; sz: number }> = new Map();
  // Incremental active frontier double-buffer (evaluates ONLY neighborhoods of changed lava/blocks)
  private activeCandidates: Set<number> = new Set();
  private nextActiveCandidates: Set<number> = new Set();
  private insideTick = false;
  // Reusable zero-allocation structures for tick() and sponge removal
  private readonly updKey: number[] = [];
  private readonly updLayers: number[] = [];
  private readonly spongeDeleteScratch: number[] = [];
  private isSettled = true;
  private changedInCurrentTick = false;

  private getModifiedBlock: (x: number, y: number, z: number, voxelKey?: number) => number | string | undefined;
  private onLavaChanged: (
    x: number,
    y: number,
    z: number,
    layers: number,
    voxelKey: number,
    chunkKey: number
  ) => void;

  constructor(
    getModifiedBlock: (x: number, y: number, z: number, voxelKey?: number) => number | string | undefined,
    onLavaChanged: (
      x: number,
      y: number,
      z: number,
      layers: number,
      voxelKey?: number,
      chunkKey?: number
    ) => void
  ) {
    this.getModifiedBlock = getModifiedBlock;
    this.onLavaChanged = onLavaChanged;
  }

  private wakeLavaDependents(key: number): void {
    const target = this.insideTick ? this.nextActiveCandidates : this.activeCandidates;
    target.add(key);
    target.add(key - VOXEL_STEP_Y);
    target.add(key + VOXEL_STEP_X);
    target.add(key - VOXEL_STEP_X);
    target.add(key + VOXEL_STEP_Z);
    target.add(key - VOXEL_STEP_Z);
    // Cardinal neighbors at y+1 read floor support at (x, y, z)
    target.add(key + VOXEL_STEP_Y + VOXEL_STEP_X);
    target.add(key + VOXEL_STEP_Y - VOXEL_STEP_X);
    target.add(key + VOXEL_STEP_Y + VOXEL_STEP_Z);
    target.add(key + VOXEL_STEP_Y - VOXEL_STEP_Z);
    this.isSettled = false;
  }

  public getActiveCandidateCount(): number {
    return this.activeCandidates.size;
  }

  public getTotalCellCount(): number {
    return this.lavaLevels.size;
  }

  public isInSpongeZone(x: number, y: number, z: number): boolean {
    if (this.sponges.size === 0) return false;
    for (const { sx, sy, sz } of this.sponges.values()) {
      if (Math.abs(x - sx) <= 15 && Math.abs(z - sz) <= 15 && Math.abs(y - sy) <= 15) {
        return true;
      }
    }
    return false;
  }

  public addSponge(sx: number, sy: number, sz: number) {
    this.isSettled = false;
    const sKey = packVoxelKey(sx, sy, sz);
    this.sponges.set(sKey, { sx, sy, sz });

    this.spongeDeleteScratch.length = 0;
    const minCx = (sx - 15) >> 6;
    const maxCx = (sx + 15) >> 6;
    const minCz = (sz - 15) >> 6;
    const maxCz = (sz + 15) >> 6;
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const bucket = this.chunkLavaBuckets.get(packChunkKey(cx, cz));
        if (!bucket) continue;
        for (const lKey of bucket.keys()) {
          const lx = unpackVoxelX(lKey);
          const ly = unpackVoxelY(lKey);
          const lz = unpackVoxelZ(lKey);
          if (Math.abs(lx - sx) <= 15 && Math.abs(lz - sz) <= 15 && Math.abs(ly - sy) <= 15) {
            this.spongeDeleteScratch.push(lKey);
          }
        }
      }
    }
    // Also check natural/dynamic sources in lavaLevels overlapping this sponge (since naturalSeededSources aren't in chunkLavaBuckets)
    for (const sKeyItem of this.sources) {
      const lx = unpackVoxelX(sKeyItem);
      const ly = unpackVoxelY(sKeyItem);
      const lz = unpackVoxelZ(sKeyItem);
      if (Math.abs(lx - sx) <= 15 && Math.abs(lz - sz) <= 15 && Math.abs(ly - sy) <= 15) {
        this.spongeDeleteScratch.push(sKeyItem);
      }
    }

    for (let i = 0; i < this.spongeDeleteScratch.length; i++) {
      const lKey = this.spongeDeleteScratch[i];
      this.sources.delete(lKey);
      this.naturalSeededSources.delete(lKey);
      this.origins.delete(lKey);
      this.setLava(unpackVoxelX(lKey), unpackVoxelY(lKey), unpackVoxelZ(lKey), 0, false, lKey);
    }
    this.spongeDeleteScratch.length = 0;
  }

  public removeSponge(sx: number, sy: number, sz: number) {
    this.sponges.delete(packVoxelKey(sx, sy, sz));
    const minCx = (sx - 17) >> 6;
    const maxCx = (sx + 17) >> 6;
    const minCz = (sz - 17) >> 6;
    const maxCz = (sz + 17) >> 6;
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const bucket = this.chunkLavaBuckets.get(packChunkKey(cx, cz));
        if (!bucket) continue;
        for (const lKey of bucket.keys()) {
          const lx = unpackVoxelX(lKey);
          const ly = unpackVoxelY(lKey);
          const lz = unpackVoxelZ(lKey);
          if (Math.abs(lx - sx) <= 17 && Math.abs(lz - sz) <= 17 && Math.abs(ly - sy) <= 17) {
            this.wakeLavaDependents(lKey);
          }
        }
      }
    }
    for (const sKeyItem of this.sources) {
      const lx = unpackVoxelX(sKeyItem);
      const ly = unpackVoxelY(sKeyItem);
      const lz = unpackVoxelZ(sKeyItem);
      if (Math.abs(lx - sx) <= 17 && Math.abs(lz - sz) <= 17 && Math.abs(ly - sy) <= 17) {
        this.wakeLavaDependents(sKeyItem);
      }
    }
  }

  public isSolid(x: number, y: number, z: number, precomputedKey?: number): boolean {
    if (y < MIN_WORLD_Y) return true;
    const key = precomputedKey !== undefined ? precomputedKey : packVoxelKey(x, y, z);
    const mod = this.getModifiedBlock(x, y, z, key);
    const b = mod !== undefined ? mod : getCachedFluidProceduralBlock(x, y, z, key);
    const id = typeof b === 'number' ? b : getBlockId(b);
    return id !== 0 && id !== ID_TORCH && !isWaterBlock(id) && !isLavaBlock(id) && !isFloraBlock(id);
  }

  public isNaturalOrModLavaBlock(x: number, y: number, z: number, precomputedKey?: number): boolean {
    if (y < MIN_WORLD_Y) return false;
    const key = precomputedKey !== undefined ? precomputedKey : packVoxelKey(x, y, z);
    const mod = this.getModifiedBlock(x, y, z, key);
    const b = mod !== undefined ? mod : getCachedFluidProceduralBlock(x, y, z, key);
    const id = typeof b === 'number' ? b : getBlockId(b);
    return isLavaBlock(id);
  }

  public getLavaInChunk(cx: number, cz: number): Map<number, number> {
    if (this.lavaLevels.size === 0) return EMPTY_FLUID_MAP;
    return this.chunkLavaBuckets.get(packChunkKey(cx, cz)) ?? EMPTY_FLUID_MAP;
  }

  public setLava(
    x: number,
    y: number,
    z: number,
    layers: number,
    isNaturalSeed: boolean = false,
    precomputedKey?: number
  ) {
    const key = precomputedKey !== undefined ? precomputedKey : packVoxelKey(x, y, z);
    const cKey = packChunkKey(x >> 6, z >> 6);
    if (layers <= 0 || this.isInSpongeZone(x, y, z) || this.isSolid(x, y, z, key)) {
      if (this.lavaLevels.has(key)) {
        this.lavaLevels.delete(key);
        this.sources.delete(key);
        this.naturalSeededSources.delete(key);
        this.origins.delete(key);
        const bucket = this.chunkLavaBuckets.get(cKey);
        if (bucket) {
          bucket.delete(key);
          if (bucket.size === 0) this.chunkLavaBuckets.delete(cKey);
        }
        this.changedInCurrentTick = true;
        this.wakeLavaDependents(key);
        this.isSettled = false;
        this.onLavaChanged(x, y, z, 0, key, cKey);
      }
    } else {
      const clamped = Math.min(LavaSimulator.MAX_LAYERS, Math.max(1, Math.round(layers)));
      const old = this.lavaLevels.get(key);
      if (old !== clamped) {
        this.lavaLevels.set(key, clamped);
        this.changedInCurrentTick = true;
        this.wakeLavaDependents(key);
        this.isSettled = false;
        // Só emite malha dinâmica para blocos que não são já renderizados como ID_LAVA estático no chunkWorker
        if (!isNaturalSeed && !this.naturalSeededSources.has(key)) {
          let bucket = this.chunkLavaBuckets.get(cKey);
          if (!bucket) {
            bucket = new Map();
            this.chunkLavaBuckets.set(cKey, bucket);
          }
          bucket.set(key, clamped);
          this.onLavaChanged(x, y, z, clamped, key, cKey);
        }
      }
    }
  }

  public getLava(x: number, y: number, z: number, precomputedKey?: number): number {
    return this.lavaLevels.get(precomputedKey !== undefined ? precomputedKey : packVoxelKey(x, y, z)) || 0;
  }

  public getLavaByKey(voxelKey: number): number {
    return this.lavaLevels.get(voxelKey) || 0;
  }

  public clearLava(x: number, y: number, z: number, precomputedKey?: number) {
    const key = precomputedKey !== undefined ? precomputedKey : packVoxelKey(x, y, z);
    this.sources.delete(key);
    this.naturalSeededSources.delete(key);
    this.origins.delete(key);
    this.setLava(x, y, z, 0, false, key);
  }

  /**
   * Adiciona um bloco original (fonte) de lava em (x, y, z) com 15/16 de altura (1 pixel a menos que todos os blocos).
   */
  public addLava(x: number, y: number, z: number, layers: number = LavaSimulator.MAX_LAYERS, isNaturalSeed: boolean = false) {
    const key = packVoxelKey(x, y, z);
    if (this.isInSpongeZone(x, y, z) || this.isSolid(x, y, z, key)) return;
    const target = Math.min(LavaSimulator.MAX_LAYERS, Math.max(1, layers));
    if (target >= LavaSimulator.MAX_LAYERS) {
      this.sources.add(key);
      if (isNaturalSeed) {
        this.naturalSeededSources.add(key);
      } else {
        this.naturalSeededSources.delete(key);
      }
    }
    this.origins.set(key, { ox: x, oz: z, oy: y });
    this.setLava(x, y, z, target, isNaturalSeed, key);
    this.wakeLavaDependents(key);
  }

  public notifyBlockChanged(x: number, y: number, z: number, precomputedKey?: number) {
    const key = precomputedKey !== undefined ? precomputedKey : packVoxelKey(x, y, z);
    this.wakeLavaDependents(key);
    const mod = this.getModifiedBlock(x, y, z, key);
    const bId = mod !== undefined ? (typeof mod === 'number' ? mod : getBlockId(mod)) : undefined;

    if (bId !== undefined && isLavaBlock(bId)) {
      this.addLava(x, y, z, LavaSimulator.MAX_LAYERS, true);
      return;
    }

    if (bId === ID_SPONGE) {
      this.addSponge(x, y, z);
      return;
    } else if (this.sponges.has(key)) {
      this.removeSponge(x, y, z);
    }

    if (this.isSolid(x, y, z, key)) {
      if ((this.lavaLevels.get(key) || 0) > 0) {
        this.clearLava(x, y, z, key);
      }
    } else {
      if (bId === 0 && (this.lavaLevels.get(key) || 0) > 0) {
        this.clearLava(x, y, z, key);
      }
      // Um bloco foi quebrado (virou ar): se houver lava natural adjacente ou acima, ativa a fonte para escorrer lentamente
      if (this.isNaturalOrModLavaBlock(x, y + 1, z, key + VOXEL_STEP_Y)) {
        this.addLava(x, y + 1, z, LavaSimulator.MAX_LAYERS, true);
      }
      for (let d = 0; d < 4; d++) {
        const dx = WaterSimulator.CARDINAL_DIRS[d][0];
        const dz = WaterSimulator.CARDINAL_DIRS[d][1];
        const adjKey = key + dx * VOXEL_STEP_X + dz * VOXEL_STEP_Z;
        if (this.isNaturalOrModLavaBlock(x + dx, y, z + dz, adjKey)) {
          this.addLava(x + dx, y, z + dz, LavaSimulator.MAX_LAYERS, true);
        }
      }
    }
  }

  /**
   * Tick lento de propagação da lava (incremental active-frontier, executado em intervalo muito maior que o da água).
   * Propaga 1 passo por vez com decaimento rápido (15 -> 11 -> 7 -> 3), mantendo o bloco original em 15/16.
   */
  public tick(playerX?: number, playerY?: number, playerZ?: number, maxDist: number = 42) {
    if (this.lavaLevels.size === 0) {
      if (this.activeCandidates.size > 0) {
        this.activeCandidates.clear();
        this.nextActiveCandidates.clear();
      }
      this.isSettled = true;
      return;
    }
    if (this.isSettled && this.activeCandidates.size === 0) return;
    if (this.activeCandidates.size === 0) {
      this.isSettled = true;
      return;
    }

    this.changedInCurrentTick = false;
    this.nextActiveCandidates.clear();
    this.insideTick = true;
    const hasDistCutoff = playerX !== undefined && playerZ !== undefined;
    const maxDistSq = maxDist * maxDist;
    let updCount = 0;

    for (const key of this.activeCandidates) {
      const x = unpackVoxelX(key);
      const y = unpackVoxelY(key);
      const z = unpackVoxelZ(key);

      if (hasDistCutoff) {
        const dx = x - playerX;
        const dz = z - playerZ;
        if (dx * dx + dz * dz > maxDistSq) {
          this.nextActiveCandidates.add(key);
          continue;
        }
      }

      if (y <= MIN_WORLD_Y || this.isSolid(x, y, z, key) || this.isInSpongeZone(x, y, z)) {
        if (this.lavaLevels.has(key)) {
          this.sources.delete(key);
          this.naturalSeededSources.delete(key);
          this.updKey[updCount] = key;
          this.updLayers[updCount] = 0;
          updCount++;
        }
        continue;
      }

      const curLayers = this.lavaLevels.get(key) || 0;

      // Bloco original (fonte) mantém sua altura de 15/16 (1 pixel a menos que todos os blocos)
      if (this.sources.has(key)) {
        continue;
      }

      let targetLayers = 0;

      // 1. Queda vertical de lava vinda de cima
      const aboveLayers = this.lavaLevels.get(key + VOXEL_STEP_Y) || 0;
      if (aboveLayers > 0) {
        targetLayers = LavaSimulator.FALLING_LAYERS;
      }

      // 2. Propagação horizontal pesada e curta (máximo 3 blocos: 15 -> 11 -> 7 -> 3)
      for (let d = 0; d < 4; d++) {
        const dx = WaterSimulator.CARDINAL_DIRS[d][0];
        const dz = WaterSimulator.CARDINAL_DIRS[d][1];
        const nx = x + dx;
        const nz = z + dz;
        const nKey = key + dx * VOXEL_STEP_X + dz * VOXEL_STEP_Z;
        const nLayers = this.lavaLevels.get(nKey) || 0;
        if (nLayers > LavaSimulator.HORIZ_STEP_DROP) {
          const nBelowKey = nKey - VOXEL_STEP_Y;
          // Só espalha horizontalmente se o vizinho estiver apoiado em piso sólido ou lava cheia abaixo
          const nSupported =
            this.sources.has(nKey) ||
            this.isSolid(nx, y - 1, nz, nBelowKey) ||
            this.isNaturalOrModLavaBlock(nx, y - 1, nz, nBelowKey) ||
            (this.lavaLevels.get(nBelowKey) || 0) >= LavaSimulator.FALLING_LAYERS;
          if (nSupported) {
            const stepCandidate = nLayers - LavaSimulator.HORIZ_STEP_DROP;
            if (stepCandidate > targetLayers) {
              targetLayers = stepCandidate;
            }
          }
        }
      }

      if (targetLayers !== curLayers) {
        // Avança ou recua gradualmente (1 degrau viscoso por tick lento)
        let nextL = targetLayers;
        if (targetLayers < curLayers) {
          nextL = Math.max(targetLayers, curLayers - LavaSimulator.HORIZ_STEP_DROP);
          if (nextL < 3 && targetLayers === 0) nextL = 0;
        }
        this.updKey[updCount] = key;
        this.updLayers[updCount] = nextL;
        updCount++;
      }
    }

    for (let i = 0; i < updCount; i++) {
      const uKey = this.updKey[i];
      this.setLava(unpackVoxelX(uKey), unpackVoxelY(uKey), unpackVoxelZ(uKey), this.updLayers[i], false, uKey);
    }

    this.insideTick = false;
    this.activeCandidates.clear();
    const swap = this.activeCandidates;
    this.activeCandidates = this.nextActiveCandidates;
    this.nextActiveCandidates = swap;

    if (!this.changedInCurrentTick && updCount === 0 && this.activeCandidates.size === 0) {
      this.isSettled = true;
    }
  }

  public reset(): void {
    this.lavaLevels.clear();
    this.chunkLavaBuckets.clear();
    this.sources.clear();
    this.naturalSeededSources.clear();
    this.origins.clear();
    this.sponges.clear();
    this.activeCandidates.clear();
    this.nextActiveCandidates.clear();
    this.insideTick = false;
    this.updKey.length = 0;
    this.updLayers.length = 0;
    this.spongeDeleteScratch.length = 0;
    this.isSettled = true;
    this.changedInCurrentTick = false;
  }
}



