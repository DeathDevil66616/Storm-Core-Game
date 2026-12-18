import {
  getProceduralBlockType,
  getTerrainHeight,
  SEA_LEVEL_Y,
} from './procedural';
import { isSolidCollidableBlock, isWaterBlock, isLavaBlock } from './BlockRegistry';
import { EngineRuntimeBridge } from '../engine/EngineRuntimeBridge';
import { ModifiedBlocksIndex } from './ModifiedBlocksIndex';
import { registerSeedChangeListener } from './seed';
import { registerWorldGenConfigListener } from './WorldSettings';

/**
 * Frame-rate independent exponential smoothing factor: 1 - exp(-rate * dt)
 */
export function dampFactor(rate: number, dt: number): number {
  if (dt <= 0) return 0;
  return 1.0 - Math.exp(-rate * dt);
}

export function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngle(a: number, b: number, t: number): number {
  return wrapAngle(a + wrapAngle(b - a) * Math.max(0, Math.min(1, t)));
}

export interface GroundStepResult {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  blocked: boolean;
  steppedUp: boolean;
}

/**
 * Unified, zero-allocation O(1) terrain & canopy height cache shared by all animal managers
 * (CattleHerdManager, PoultryFlockManager, HorseManager, BirdFlockManager).
 */
export class AnimalTerrainCache {
  private static instance: AnimalTerrainCache | null = null;

  // Maps packed (bx, bz) -> safe ground Y (or -9999 if water/lava/invalid)
  private groundYCache: Map<number, number> = new Map();
  // Maps packed (bx, bz) -> tree canopy perch Y
  private canopyYCache: Map<number, number> = new Map();
  private activeWorldId: string | null = null;

  private constructor() {
    ModifiedBlocksIndex.onColumnModified((colKey) => {
      if (colKey === null) {
        this.clear();
      } else {
        this.groundYCache.delete(colKey);
        this.canopyYCache.delete(colKey);
      }
    });
    registerSeedChangeListener(() => this.clear());
    registerWorldGenConfigListener(() => this.clear());
  }

  public static getInstance(): AnimalTerrainCache {
    if (!this.instance) {
      this.instance = new AnimalTerrainCache();
    }
    return this.instance;
  }

  public clear(): void {
    this.groundYCache.clear();
    this.canopyYCache.clear();
  }

  public syncWorldAndMods(): void {
    const worldId = EngineRuntimeBridge.getCurrentWorld()?.id ?? null;
    if (worldId !== this.activeWorldId) {
      this.activeWorldId = worldId;
      this.clear();
    }
  }

  /**
   * Resolves safe dry ground surface Y at (wx, wz).
   * Returns null if column is underwater or hazardous.
   */
  public resolveSafeGroundY(wx: number, wz: number, hintY?: number): number | null {
    this.syncWorldAndMods();

    const bx = Math.floor(wx);
    const bz = Math.floor(wz);
    const colKey = ((bx & 0xffff) << 16) | (bz & 0xffff);

    const cached = this.groundYCache.get(colKey);
    if (cached !== undefined) {
      return cached <= -9000 ? null : cached;
    }

    if (this.groundYCache.size > 16384) {
      this.groundYCache.clear();
    }

    const terrainCol = getTerrainHeight(bx, bz);
    const baseTerrainY = Math.floor(terrainCol.height);
    const mods = EngineRuntimeBridge.getCurrentWorld()?.modifiedBlocks;

    // Fast path when no player block modifications exist in this (bx, bz) column
    if (!mods || !ModifiedBlocksIndex.isColumnModified(this.activeWorldId, mods, colKey)) {
      if (baseTerrainY >= SEA_LEVEL_Y) {
        const safeY = baseTerrainY + 1;
        this.groundYCache.set(colKey, safeY);
        return safeY;
      } else {
        this.groundYCache.set(colKey, -9999);
        return null;
      }
    }

    const getBlockAt = (x: number, y: number, z: number): number => {
      const m = mods[`${x},${y},${z}`];
      if (m !== undefined) return m;
      return getProceduralBlockType(x, y, z);
    };

    const searchCenterY = hintY !== undefined ? Math.floor(hintY) : baseTerrainY;
    const minY = Math.max(SEA_LEVEL_Y - 1, searchCenterY - 4);
    const maxY = searchCenterY + 5;

    for (let y = maxY; y >= minY; y--) {
      const groundBlk = getBlockAt(bx, y, bz);
      if (isWaterBlock(groundBlk) || isLavaBlock(groundBlk)) {
        this.groundYCache.set(colKey, -9999);
        return null;
      }
      if (isSolidCollidableBlock(groundBlk)) {
        const above1 = getBlockAt(bx, y + 1, bz);
        const above2 = getBlockAt(bx, y + 2, bz);
        if (
          !isSolidCollidableBlock(above1) &&
          !isSolidCollidableBlock(above2) &&
          !isWaterBlock(above1) &&
          !isLavaBlock(above1)
        ) {
          const safeY = y + 1;
          this.groundYCache.set(colKey, safeY);
          return safeY;
        }
      }
    }

    this.groundYCache.set(colKey, -9999);
    return null;
  }

  /**
   * Fast O(1) lookup for Bird groundY and optional tree canopy perchY.
   * Only samples procedural tree blocks when `needCanopy` is true AND the column isn't cached yet.
   */
  public getFastGroundAndCanopyY(
    wx: number,
    wz: number,
    needCanopy: boolean = false
  ): { groundY: number; perchY: number } {
    this.syncWorldAndMods();

    const bx = Math.floor(wx);
    const bz = Math.floor(wz);
    const colKey = ((bx & 0xffff) << 16) | (bz & 0xffff);

    let cachedGround = this.groundYCache.get(colKey);
    if (cachedGround === undefined) {
      if (this.groundYCache.size > 16384) {
        this.groundYCache.clear();
      }
      const col = getTerrainHeight(bx, bz);
      const baseTerrainY = Math.floor(col.height);
      cachedGround = baseTerrainY >= SEA_LEVEL_Y ? baseTerrainY + 1 : -9999;
      this.groundYCache.set(colKey, cachedGround);
    }

    const groundY = cachedGround <= -9000 ? SEA_LEVEL_Y + 1 : cachedGround;

    if (!needCanopy) {
      const existingCanopy = this.canopyYCache.get(colKey);
      return { groundY, perchY: existingCanopy !== undefined ? existingCanopy : groundY };
    }

    let perchY = this.canopyYCache.get(colKey);
    if (perchY === undefined) {
      if (this.canopyYCache.size > 8192) {
        this.canopyYCache.clear();
      }
      perchY = groundY;
      // Lightweight 4-point vertical canopy probe (avoids 11-step loop)
      const probeOffsets = [10, 8, 6, 4];
      for (let i = 0; i < probeOffsets.length; i++) {
        const py = groundY + probeOffsets[i];
        const blk = getProceduralBlockType(bx, py, bz);
        if (isSolidCollidableBlock(blk) && !isWaterBlock(blk) && !isLavaBlock(blk)) {
          perchY = py + 1;
          break;
        }
      }
      this.canopyYCache.set(colKey, perchY);
    }

    return { groundY, perchY };
  }

  /**
   * Advances a ground animal's position with smooth axis-separated obstacle sliding
   * and frame-rate independent vertical terrain following (eliminates wall-jitter & vertical snapping).
   */
  public stepGroundEntity(
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    dt: number,
    maxStepHeight: number = 2.05,
    verticalSmoothRate: number = 11.0
  ): GroundStepResult {
    const nextX = x + vx * dt;
    const nextZ = z + vz * dt;

    // 1. Try full diagonal step (nextX, nextZ)
    const fullGroundY = this.resolveSafeGroundY(nextX, nextZ, y);
    if (fullGroundY !== null && Math.abs(fullGroundY - y) <= maxStepHeight) {
      const steppedUp = fullGroundY > y + 0.35;
      const newY = y + (fullGroundY - y) * dampFactor(verticalSmoothRate, dt);
      return {
        x: nextX,
        y: newY,
        z: nextZ,
        vx,
        vz,
        blocked: false,
        steppedUp,
      };
    }

    // 2. Try X-axis slide (nextX, z) so animal glides smoothly along ledges/shores instead of dead-stopping
    if (Math.abs(vx) > 0.01) {
      const xGroundY = this.resolveSafeGroundY(nextX, z, y);
      if (xGroundY !== null && Math.abs(xGroundY - y) <= maxStepHeight) {
        const steppedUp = xGroundY > y + 0.35;
        const newY = y + (xGroundY - y) * dampFactor(verticalSmoothRate, dt);
        return {
          x: nextX,
          y: newY,
          z,
          vx,
          vz: vz * 0.25,
          blocked: false,
          steppedUp,
        };
      }
    }

    // 3. Try Z-axis slide (x, nextZ)
    if (Math.abs(vz) > 0.01) {
      const zGroundY = this.resolveSafeGroundY(x, nextZ, y);
      if (zGroundY !== null && Math.abs(zGroundY - y) <= maxStepHeight) {
        const steppedUp = zGroundY > y + 0.35;
        const newY = y + (zGroundY - y) * dampFactor(verticalSmoothRate, dt);
        return {
          x,
          y: newY,
          z: nextZ,
          vx: vx * 0.25,
          vz,
          blocked: false,
          steppedUp,
        };
      }
    }

    // 4. Both axes blocked by water or cliff
    const curGroundY = this.resolveSafeGroundY(x, z, y) ?? y;
    const settledY = y + (curGroundY - y) * dampFactor(verticalSmoothRate, dt);
    return {
      x,
      y: settledY,
      z,
      vx: 0,
      vz: 0,
      blocked: true,
      steppedUp: false,
    };
  }
}
