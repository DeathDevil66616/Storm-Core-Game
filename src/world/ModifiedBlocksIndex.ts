import { BlockType, getBlockId, isLavaBlock } from './BlockRegistry';

type ColumnModifiedListener = (colKey: number | null) => void;

export interface VolcanicLists {
  modMiniVolcanoes: Array<{ x: number; y: number; z: number }>;
  modFluidBlocks: Array<{ x: number; y: number; z: number }>;
}

export interface EmitterBlockInfo {
  x: number;
  y: number;
  z: number;
  blockId: number;
  key: string;
  isFire: boolean;
}

export interface CampStructureInfo {
  x: number;
  y: number;
  z: number;
  blockId: number;
  key: string;
}

export interface DirtySubChunkRef {
  cx: number;
  cz: number;
  subKey: string;
}

// 52-bit IEEE-754 safe integer voxel packing:
// Y: 12 bits [-2048 .. 2047] (4096 values)
// Z: 20 bits [-524288 .. 524287] (1,048,576 values)
// X: 20 bits [-524288 .. 524287] (1,048,576 values)
const VOXEL_Y_BIAS = 2048;
const VOXEL_Z_BIAS = 524288;
const VOXEL_X_BIAS = 524288;

export const VOXEL_STEP_Y = 1;
export const VOXEL_STEP_Z = 4096; // 2^12
export const VOXEL_STEP_X = 4294967296; // 2^32

export const packChunkKey = (cx: number, cz: number): number => {
  return ((cx & 0xffff) << 16) | (cz & 0xffff);
};

export const unpackChunkCx = (key: number): number => {
  return key >> 16;
};

export const unpackChunkCz = (key: number): number => {
  return (key << 16) >> 16;
};

export const packColumnKey = (bx: number, bz: number): number => {
  return ((bx & 0xffff) << 16) | (bz & 0xffff);
};

export const packSubChunkKey = (sx: number, sy: number, sz: number): number => {
  return ((sx & 0x3) << 20) | ((sz & 0x3) << 18) | ((sy + 512) & 0x3ffff);
};

export const packVoxelKey = (x: number, y: number, z: number): number => {
  const ux = x + VOXEL_X_BIAS;
  const uz = z + VOXEL_Z_BIAS;
  const uy = y + VOXEL_Y_BIAS;
  return ux * VOXEL_STEP_X + uz * VOXEL_STEP_Z + uy;
};

export const unpackVoxelX = (key: number | string): number => {
  if (typeof key === 'string') return parseInt(key.split(',')[0], 10);
  return Math.floor(key / VOXEL_STEP_X) - VOXEL_X_BIAS;
};

export const unpackVoxelZ = (key: number | string): number => {
  if (typeof key === 'string') return parseInt(key.split(',')[2], 10);
  return Math.floor((key - Math.floor(key / VOXEL_STEP_X) * VOXEL_STEP_X) / VOXEL_STEP_Z) - VOXEL_Z_BIAS;
};

export const unpackVoxelY = (key: number | string): number => {
  if (typeof key === 'string') return parseInt(key.split(',')[1], 10);
  const ux = Math.floor(key / VOXEL_STEP_X);
  const remX = key - ux * VOXEL_STEP_X;
  const uz = Math.floor(remX / VOXEL_STEP_Z);
  return remX - uz * VOXEL_STEP_Z - VOXEL_Y_BIAS;
};

function isPortalId(blockId: number): boolean {
  return blockId === 1568 || blockId === 1230 || blockId === 415 || blockId === BlockType.INFERNO_PORTAL;
}

function isEmitterId(blockId: number): boolean {
  return (
    blockId === 5 ||
    blockId === 791 ||
    blockId === 1586 ||
    blockId === 1569 ||
    blockId === 1038 ||
    blockId === 531 ||
    blockId === BlockType.FIRE
  );
}

function isStructureId(blockId: number): boolean {
  return blockId === 531 || blockId === 1754;
}

function isVolcanoId(blockId: number): boolean {
  return blockId === 1598 || blockId === 540 || blockId === 541;
}

function isVolcanicFluidId(blockId: number): boolean {
  return blockId === 1569 || blockId === 1576 || blockId === 1600 || blockId === 542 || isLavaBlock(blockId);
}

function isWaterModId(blockId: number): boolean {
  return blockId === 6 || blockId === 7 || blockId === BlockType.WATER || blockId === BlockType.WATER_SOURCE;
}

function isModKeyInBounds(k: string, minWx: number, maxWx: number, minWz: number, maxWz: number): boolean {
  const c1 = k.indexOf(',');
  if (c1 === -1) return false;
  const c2 = k.indexOf(',', c1 + 1);
  if (c2 === -1) return false;
  const bx = Number(k.slice(0, c1));
  if (bx < minWx || bx > maxWx) return false;
  const bz = Number(k.slice(c2 + 1));
  return bz >= minWz && bz <= maxWz;
}

export class ModifiedBlocksIndex {
  private static listeners: Set<ColumnModifiedListener> = new Set();
  private static worldColIndex: Map<string, Set<number>> = new Map();
  private static worldColCounts: Map<string, Map<number, number>> = new Map();
  private static portalCache: Map<string, Array<{ x: number; y: number; z: number; blockId: number }>> = new Map();
  private static emittersCache: Map<string, Array<EmitterBlockInfo>> = new Map();
  private static structuresCache: Map<string, Array<CampStructureInfo>> = new Map();
  private static volcanicCache: Map<string, VolcanicLists> = new Map();
  private static watersCache: Map<string, Array<{ x: number; y: number; z: number; blockId: number }>> = new Map();
  private static lastModsRef: Map<string, Record<string, number>> = new Map();
  private static blockValueMaps: Map<string, Map<number, number>> = new Map();
  private static chunkBuckets: Map<string, Map<number, Record<string, number>>> = new Map();
  private static floraChunkBuckets: Map<string, Map<number, Record<string, [number, number, number, number]>>> = new Map();
  private static lastFloraRef: Map<string, Record<string, [number, number, number, number]>> = new Map();
  private static readonly MAX_CACHED_WORLDS = 2;
  private static readonly MAX_PREV_BLOCK_HISTORY = 2048;
  private static worldAccessOrder: string[] = [];
  public static lastChangePrevBlock: Map<number, number> = new Map();

  private static deleteWorldCachesInternal(worldId: string): void {
    this.worldColIndex.delete(worldId);
    this.worldColCounts.delete(worldId);
    this.portalCache.delete(worldId);
    this.emittersCache.delete(worldId);
    this.structuresCache.delete(worldId);
    this.volcanicCache.delete(worldId);
    this.watersCache.delete(worldId);
    this.lastModsRef.delete(worldId);
    this.blockValueMaps.delete(worldId);
    this.chunkBuckets.delete(worldId);
    this.floraChunkBuckets.delete(worldId);
    this.lastFloraRef.delete(worldId);
    const idx = this.worldAccessOrder.indexOf(worldId);
    if (idx !== -1) {
      this.worldAccessOrder.splice(idx, 1);
    }
  }

  private static touchWorldCache(worldId: string): void {
    const idx = this.worldAccessOrder.indexOf(worldId);
    if (idx !== -1) {
      this.worldAccessOrder.splice(idx, 1);
    }
    this.worldAccessOrder.push(worldId);
    while (this.worldAccessOrder.length > this.MAX_CACHED_WORLDS) {
      const oldestWorld = this.worldAccessOrder.shift();
      if (oldestWorld && oldestWorld !== worldId) {
        this.deleteWorldCachesInternal(oldestWorld);
      }
    }
  }

  private static recordPrevBlockBounded(vKey: number, prevBlock: number): void {
    if (this.lastChangePrevBlock.has(vKey)) {
      this.lastChangePrevBlock.delete(vKey);
    } else if (this.lastChangePrevBlock.size >= this.MAX_PREV_BLOCK_HISTORY) {
      const oldestKey = this.lastChangePrevBlock.keys().next().value;
      if (oldestKey !== undefined) {
        this.lastChangePrevBlock.delete(oldestKey);
      }
    }
    this.lastChangePrevBlock.set(vKey, prevBlock);
  }

  public static getCacheStats(): {
    cachedWorlds: number;
    maxCachedWorlds: number;
    prevBlockHistorySize: number;
    maxPrevBlockHistory: number;
  } {
    return {
      cachedWorlds: this.worldAccessOrder.length,
      maxCachedWorlds: this.MAX_CACHED_WORLDS,
      prevBlockHistorySize: this.lastChangePrevBlock.size,
      maxPrevBlockHistory: this.MAX_PREV_BLOCK_HISTORY,
    };
  }

  public static onColumnModified(callback: ColumnModifiedListener): () => void {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  public static notifyColumnModified(colKey: number | null): void {
    for (const listener of this.listeners) {
      try {
        listener(colKey);
      } catch (err) {
        console.error('[ModifiedBlocksIndex] listener error:', err);
      }
    }
  }

  public static clear(worldId?: string): void {
    if (worldId) {
      this.deleteWorldCachesInternal(worldId);
      this.notifyColumnModified(null);
      return;
    }
    this.worldColIndex.clear();
    this.worldColCounts.clear();
    this.portalCache.clear();
    this.emittersCache.clear();
    this.structuresCache.clear();
    this.volcanicCache.clear();
    this.watersCache.clear();
    this.lastModsRef.clear();
    this.blockValueMaps.clear();
    this.chunkBuckets.clear();
    this.floraChunkBuckets.clear();
    this.lastFloraRef.clear();
    this.worldAccessOrder.length = 0;
    this.lastChangePrevBlock.clear();
    this.notifyColumnModified(null);
  }

  public static rebuildFull(worldId: string, mods?: Record<string, number>): void {
    if (!worldId) return;
    const colSet = new Set<number>();
    const colCounts = new Map<number, number>();
    const portals: Array<{ x: number; y: number; z: number; blockId: number }> = [];
    const emitters: Array<EmitterBlockInfo> = [];
    const structures: Array<CampStructureInfo> = [];
    const volcanoes: Array<{ x: number; y: number; z: number }> = [];
    const fluids: Array<{ x: number; y: number; z: number }> = [];
    const waters: Array<{ x: number; y: number; z: number; blockId: number }> = [];
    const valueMap = new Map<number, number>();
    const buckets = new Map<number, Record<string, number>>();

    if (mods) {
      for (const [key, blockId] of Object.entries(mods)) {
        const c1 = key.indexOf(',');
        const c2 = c1 !== -1 ? key.indexOf(',', c1 + 1) : -1;
        if (c1 !== -1 && c2 !== -1) {
          const x = parseInt(key.slice(0, c1), 10);
          const y = parseInt(key.slice(c1 + 1, c2), 10);
          const z = parseInt(key.slice(c2 + 1), 10);
          if (!isNaN(x) && !isNaN(y) && !isNaN(z)) {
            valueMap.set(packVoxelKey(x, y, z), blockId);

            const cx = Math.floor(x / 64);
            const cz = Math.floor(z / 64);
            const ck = packChunkKey(cx, cz);
            let bucket = buckets.get(ck);
            if (!bucket) {
              bucket = {};
              buckets.set(ck, bucket);
            }
            bucket[key] = blockId;

            const colKey = ((x & 0xffff) << 16) | (z & 0xffff);
            colSet.add(colKey);
            colCounts.set(colKey, (colCounts.get(colKey) ?? 0) + 1);

            if (isPortalId(blockId)) {
              portals.push({ x, y, z, blockId });
            }
            if (isEmitterId(blockId)) {
              emitters.push({ x, y, z, blockId, key, isFire: blockId === 791 || blockId === 1586 || blockId === 531 || blockId === BlockType.FIRE });
            }
            if (isStructureId(blockId)) {
              structures.push({ x, y, z, blockId, key });
            }
            if (isVolcanoId(blockId)) {
              volcanoes.push({ x, y, z });
            }
            if (isVolcanicFluidId(blockId)) {
              fluids.push({ x, y, z });
            }
            if (isWaterModId(blockId)) {
              waters.push({ x, y, z, blockId });
            }
          }
        }
      }
    }

    this.worldColIndex.set(worldId, colSet);
    this.worldColCounts.set(worldId, colCounts);
    this.portalCache.set(worldId, portals);
    this.emittersCache.set(worldId, emitters);
    this.structuresCache.set(worldId, structures);
    this.volcanicCache.set(worldId, { modMiniVolcanoes: volcanoes, modFluidBlocks: fluids });
    this.watersCache.set(worldId, waters);
    this.blockValueMaps.set(worldId, valueMap);
    this.chunkBuckets.set(worldId, buckets);
    if (mods) {
      this.lastModsRef.set(worldId, mods);
    }
    this.touchWorldCache(worldId);
    this.notifyColumnModified(null);
  }

  public static recordBlockUpdate(
    worldId: string | null | undefined,
    mods: Record<string, number> | undefined,
    x: number,
    y: number,
    z: number,
    newBlockId: number
  ): void {
    const activeId = worldId || '__default__';
    let colSet = this.worldColIndex.get(activeId);
    let colCounts = this.worldColCounts.get(activeId);
    let valueMap = this.blockValueMaps.get(activeId);
    let buckets = this.chunkBuckets.get(activeId);

    if (!colSet || !colCounts || !valueMap || !buckets) {
      this.rebuildFull(activeId, undefined);
      colSet = this.worldColIndex.get(activeId)!;
      colCounts = this.worldColCounts.get(activeId)!;
      valueMap = this.blockValueMaps.get(activeId)!;
      buckets = this.chunkBuckets.get(activeId)!;
      if (mods) {
        const key = `${x},${y},${z}`;
        for (const [mk, mv] of Object.entries(mods)) {
          if (mk === key) continue;
          const parts = mk.split(',');
          if (parts.length === 3) {
            const mx = parseInt(parts[0], 10);
            const my = parseInt(parts[1], 10);
            const mz = parseInt(parts[2], 10);
            if (!isNaN(mx) && !isNaN(my) && !isNaN(mz)) {
              this.applySingleIncrementalEntry(activeId, mx, my, mz, mk, mv, false);
            }
          }
        }
      }
    }

    const vKey = packVoxelKey(x, y, z);
    const prevBlock = valueMap.get(vKey) ?? 0;
    this.recordPrevBlockBounded(vKey, prevBlock);

    const key = `${x},${y},${z}`;
    this.applySingleIncrementalEntry(activeId, x, y, z, key, newBlockId, true, prevBlock);

    if (mods) {
      this.lastModsRef.set(activeId, mods);
    }
  }

  private static applySingleIncrementalEntry(
    activeId: string,
    x: number,
    y: number,
    z: number,
    key: string,
    newBlockId: number,
    notify: boolean,
    explicitPrev?: number
  ): void {
    const colSet = this.worldColIndex.get(activeId)!;
    const colCounts = this.worldColCounts.get(activeId)!;
    const valueMap = this.blockValueMaps.get(activeId)!;
    const buckets = this.chunkBuckets.get(activeId)!;

    const vKey = packVoxelKey(x, y, z);
    const hadEntry = valueMap.has(vKey);
    const prevBlock = explicitPrev !== undefined ? explicitPrev : (valueMap.get(vKey) ?? 0);
    valueMap.set(vKey, newBlockId);

    const cx = Math.floor(x / 64);
    const cz = Math.floor(z / 64);
    const ck = packChunkKey(cx, cz);
    let bucket = buckets.get(ck);
    if (!bucket) {
      bucket = {};
      buckets.set(ck, bucket);
    }
    bucket[key] = newBlockId;

    const colKey = ((x & 0xffff) << 16) | (z & 0xffff);
    if (!hadEntry) {
      colSet.add(colKey);
      colCounts.set(colKey, (colCounts.get(colKey) ?? 0) + 1);
    } else {
      colSet.add(colKey);
    }

    // Update specialized caches only if prev or new touches those categories
    if (isPortalId(prevBlock) || isPortalId(newBlockId)) {
      const portals = this.portalCache.get(activeId) || [];
      const filtered = isPortalId(prevBlock) ? portals.filter((p) => p.x !== x || p.y !== y || p.z !== z) : portals;
      if (isPortalId(newBlockId)) filtered.push({ x, y, z, blockId: newBlockId });
      this.portalCache.set(activeId, filtered);
    }

    if (isEmitterId(prevBlock) || isEmitterId(newBlockId)) {
      const emitters = this.emittersCache.get(activeId) || [];
      const filtered = isEmitterId(prevBlock) ? emitters.filter((e) => e.x !== x || e.y !== y || e.z !== z) : emitters;
      if (isEmitterId(newBlockId)) {
        filtered.push({
          x,
          y,
          z,
          blockId: newBlockId,
          key,
          isFire: newBlockId === 791 || newBlockId === 1586 || newBlockId === 531 || newBlockId === BlockType.FIRE,
        });
      }
      this.emittersCache.set(activeId, filtered);
    }

    if (isStructureId(prevBlock) || isStructureId(newBlockId)) {
      const structs = this.structuresCache.get(activeId) || [];
      const filtered = isStructureId(prevBlock) ? structs.filter((s) => s.x !== x || s.y !== y || s.z !== z) : structs;
      if (isStructureId(newBlockId)) filtered.push({ x, y, z, blockId: newBlockId, key });
      this.structuresCache.set(activeId, filtered);
    }

    if (isVolcanoId(prevBlock) || isVolcanoId(newBlockId) || isVolcanicFluidId(prevBlock) || isVolcanicFluidId(newBlockId)) {
      const volc = this.volcanicCache.get(activeId) || { modMiniVolcanoes: [], modFluidBlocks: [] };
      if (isVolcanoId(prevBlock)) {
        volc.modMiniVolcanoes = volc.modMiniVolcanoes.filter((v) => v.x !== x || v.y !== y || v.z !== z);
      }
      if (isVolcanoId(newBlockId)) {
        volc.modMiniVolcanoes.push({ x, y, z });
      }
      if (isVolcanicFluidId(prevBlock)) {
        volc.modFluidBlocks = volc.modFluidBlocks.filter((f) => f.x !== x || f.y !== y || f.z !== z);
      }
      if (isVolcanicFluidId(newBlockId)) {
        volc.modFluidBlocks.push({ x, y, z });
      }
      this.volcanicCache.set(activeId, volc);
    }

    if (isWaterModId(prevBlock) || isWaterModId(newBlockId)) {
      const waters = this.watersCache.get(activeId) || [];
      const filtered = isWaterModId(prevBlock) ? waters.filter((w) => w.x !== x || w.y !== y || w.z !== z) : waters;
      if (isWaterModId(newBlockId)) filtered.push({ x, y, z, blockId: newBlockId });
      this.watersCache.set(activeId, filtered);
    }

    if (notify) {
      this.notifyColumnModified(colKey);
    }
  }

  public static collectChunkHaloModifications(
    worldId: string | null | undefined,
    mods: Record<string, number> | undefined,
    cx: number,
    cz: number,
    halo: number = 16,
    climateModifiedBlocks?: Record<string, number>
  ): Record<string, number> | undefined {
    const minWx = cx * 64 - halo;
    const maxWx = (cx + 1) * 64 + halo;
    const minWz = cz * 64 - halo;
    const maxWz = (cz + 1) * 64 + halo;

    let chunkMods: Record<string, number> | undefined = undefined;

    if (climateModifiedBlocks) {
      for (const k in climateModifiedBlocks) {
        if (isModKeyInBounds(k, minWx, maxWx, minWz, maxWz)) {
          if (!chunkMods) chunkMods = {};
          chunkMods[k] = climateModifiedBlocks[k];
        }
      }
    }

    if (!mods) return chunkMods;

    const activeId = worldId || '__default__';
    let buckets = this.chunkBuckets.get(activeId);
    if (!buckets || this.lastModsRef.get(activeId) !== mods) {
      this.rebuildFull(activeId, mods);
      buckets = this.chunkBuckets.get(activeId);
    }
    if (!buckets || buckets.size === 0) return chunkMods;

    const minBucketCx = Math.floor(minWx / 64);
    const maxBucketCx = Math.floor(maxWx / 64);
    const minBucketCz = Math.floor(minWz / 64);
    const maxBucketCz = Math.floor(maxWz / 64);

    for (let bcx = minBucketCx; bcx <= maxBucketCx; bcx++) {
      for (let bcz = minBucketCz; bcz <= maxBucketCz; bcz++) {
        const bucket = buckets.get(packChunkKey(bcx, bcz));
        if (!bucket) continue;
        const fullInterior = bcx * 64 >= minWx && bcx * 64 + 63 <= maxWx && bcz * 64 >= minWz && bcz * 64 + 63 <= maxWz;
        if (fullInterior) {
          if (!chunkMods) chunkMods = {};
          for (const k in bucket) {
            chunkMods[k] = bucket[k];
          }
        } else {
          for (const k in bucket) {
            if (isModKeyInBounds(k, minWx, maxWx, minWz, maxWz)) {
              if (!chunkMods) chunkMods = {};
              chunkMods[k] = bucket[k];
            }
          }
        }
      }
    }

    return chunkMods;
  }

  public static rebuildFloraBuckets(
    worldId: string,
    floraClusters?: Record<string, [number, number, number, number]>
  ): void {
    if (!worldId) return;
    const buckets = new Map<number, Record<string, [number, number, number, number]>>();
    if (floraClusters) {
      for (const key in floraClusters) {
        const c1 = key.indexOf(',');
        const c2 = c1 !== -1 ? key.indexOf(',', c1 + 1) : -1;
        if (c1 === -1 || c2 === -1) continue;
        const x = parseInt(key.slice(0, c1), 10);
        const z = parseInt(key.slice(c2 + 1), 10);
        if (isNaN(x) || isNaN(z)) continue;
        const cx = Math.floor(x / 64);
        const cz = Math.floor(z / 64);
        const ck = packChunkKey(cx, cz);
        let bucket = buckets.get(ck);
        if (!bucket) {
          bucket = {};
          buckets.set(ck, bucket);
        }
        bucket[key] = floraClusters[key];
      }
    }
    this.floraChunkBuckets.set(worldId, buckets);
    if (floraClusters) {
      this.lastFloraRef.set(worldId, floraClusters);
    } else {
      this.lastFloraRef.delete(worldId);
    }
    this.touchWorldCache(worldId);
  }

  public static collectChunkFloraClusters(
    worldId: string | null | undefined,
    floraClusters: Record<string, [number, number, number, number]> | undefined,
    cx: number,
    cz: number,
    halo: number = 16
  ): Record<string, [number, number, number, number]> | undefined {
    if (!floraClusters) return undefined;

    const activeId = worldId || '__default__';
    let buckets = this.floraChunkBuckets.get(activeId);
    if (!buckets || this.lastFloraRef.get(activeId) !== floraClusters) {
      this.rebuildFloraBuckets(activeId, floraClusters);
      buckets = this.floraChunkBuckets.get(activeId);
    }
    if (!buckets || buckets.size === 0) return undefined;

    const minWx = cx * 64 - halo;
    const maxWx = (cx + 1) * 64 + halo;
    const minWz = cz * 64 - halo;
    const maxWz = (cz + 1) * 64 + halo;
    const minBucketCx = Math.floor(minWx / 64);
    const maxBucketCx = Math.floor(maxWx / 64);
    const minBucketCz = Math.floor(minWz / 64);
    const maxBucketCz = Math.floor(maxWz / 64);

    let chunkFlora: Record<string, [number, number, number, number]> | undefined = undefined;
    for (let bcx = minBucketCx; bcx <= maxBucketCx; bcx++) {
      for (let bcz = minBucketCz; bcz <= maxBucketCz; bcz++) {
        const bucket = buckets.get(packChunkKey(bcx, bcz));
        if (!bucket) continue;
        const fullInterior = bcx * 64 >= minWx && bcx * 64 + 63 <= maxWx && bcz * 64 >= minWz && bcz * 64 + 63 <= maxWz;
        if (fullInterior) {
          if (!chunkFlora) chunkFlora = {};
          for (const k in bucket) {
            chunkFlora[k] = bucket[k];
          }
        } else {
          for (const k in bucket) {
            if (isModKeyInBounds(k, minWx, maxWx, minWz, maxWz)) {
              if (!chunkFlora) chunkFlora = {};
              chunkFlora[k] = bucket[k];
            }
          }
        }
      }
    }

    return chunkFlora;
  }

  public static isColumnModified(
    worldId: string | null | undefined,
    mods: Record<string, number> | undefined,
    colKey: number
  ): boolean {
    if (!mods) return false;
    const activeId = worldId || '__default__';
    let colSet = this.worldColIndex.get(activeId);
    if (!colSet || this.lastModsRef.get(activeId) !== mods) {
      this.rebuildFull(activeId, mods);
      colSet = this.worldColIndex.get(activeId);
    }
    return colSet ? colSet.has(colKey) : false;
  }

  public static getModifiedColumnSet(
    worldId: string | null | undefined,
    mods: Record<string, number> | undefined
  ): Set<number> | null {
    if (!mods) return null;
    const activeId = worldId || '__default__';
    let colSet = this.worldColIndex.get(activeId);
    if (!colSet || this.lastModsRef.get(activeId) !== mods) {
      this.rebuildFull(activeId, mods);
      colSet = this.worldColIndex.get(activeId);
    }
    return colSet ?? null;
  }

  public static getPortalBlocks(
    worldId: string | null | undefined,
    mods: Record<string, number> | undefined
  ): Array<{ x: number; y: number; z: number; blockId: number }> {
    if (!mods) return [];
    const activeId = worldId || '__default__';
    let portals = this.portalCache.get(activeId);
    if (!portals || this.lastModsRef.get(activeId) !== mods) {
      this.rebuildFull(activeId, mods);
      portals = this.portalCache.get(activeId);
    }
    return portals || [];
  }

  public static getEmitters(
    worldId: string | null | undefined,
    mods: Record<string, number> | undefined
  ): Array<EmitterBlockInfo> {
    if (!mods) return [];
    const activeId = worldId || '__default__';
    let emitters = this.emittersCache.get(activeId);
    if (!emitters || this.lastModsRef.get(activeId) !== mods) {
      this.rebuildFull(activeId, mods);
      emitters = this.emittersCache.get(activeId);
    }
    return emitters || [];
  }

  public static getStructures(
    worldId: string | null | undefined,
    mods: Record<string, number> | undefined
  ): Array<CampStructureInfo> {
    if (!mods) return [];
    const activeId = worldId || '__default__';
    let structures = this.structuresCache.get(activeId);
    if (!structures || this.lastModsRef.get(activeId) !== mods) {
      this.rebuildFull(activeId, mods);
      structures = this.structuresCache.get(activeId);
    }
    return structures || [];
  }

  public static getVolcanicLists(
    worldId: string | null | undefined,
    mods: Record<string, number> | undefined
  ): VolcanicLists {
    if (!mods) return { modMiniVolcanoes: [], modFluidBlocks: [] };
    const activeId = worldId || '__default__';
    let volc = this.volcanicCache.get(activeId);
    if (!volc || this.lastModsRef.get(activeId) !== mods) {
      this.rebuildFull(activeId, mods);
      volc = this.volcanicCache.get(activeId);
    }
    return volc || { modMiniVolcanoes: [], modFluidBlocks: [] };
  }

  public static getWaterBlocks(
    worldId: string | null | undefined,
    mods: Record<string, number> | undefined
  ): Array<{ x: number; y: number; z: number; blockId: number }> {
    if (!mods) return [];
    const activeId = worldId || '__default__';
    let waters = this.watersCache.get(activeId);
    if (!waters || this.lastModsRef.get(activeId) !== mods) {
      this.rebuildFull(activeId, mods);
      waters = this.watersCache.get(activeId);
    }
    return waters || [];
  }

  public static getBlockValueFast(
    worldId: string | null | undefined,
    mods: Record<string, number> | undefined,
    x: number,
    y: number,
    z: number,
    precomputedVoxelKey?: number
  ): number | undefined {
    if (!mods) return undefined;
    const activeId = worldId || '__default__';
    let valueMap = this.blockValueMaps.get(activeId);
    if (!valueMap || this.lastModsRef.get(activeId) !== mods) {
      this.rebuildFull(activeId, mods);
      valueMap = this.blockValueMaps.get(activeId);
    }
    if (!valueMap || valueMap.size === 0) return undefined;
    const vKey = precomputedVoxelKey !== undefined ? precomputedVoxelKey : packVoxelKey(x, y, z);
    return valueMap.get(vKey);
  }

  public static hasAnyModifications(worldId?: string | null, mods?: Record<string, number>): boolean {
    if (!mods) return false;
    const activeId = worldId || '__default__';
    const valueMap = this.blockValueMaps.get(activeId);
    if (valueMap && this.lastModsRef.get(activeId) === mods) {
      return valueMap.size > 0;
    }
    for (const _k in mods) return true;
    return false;
  }

  public static getVersions(worldId?: string | null, mods?: Record<string, number>): { modifiedBlocksVersion: number; modifiedEmittersVersion: number; allVersion: number } {
    let count = 0;
    if (mods) {
      const activeId = worldId || '__default__';
      const valueMap = this.blockValueMaps.get(activeId);
      if (valueMap && this.lastModsRef.get(activeId) === mods) {
        count = valueMap.size;
      } else {
        this.rebuildFull(activeId, mods);
        count = this.blockValueMaps.get(activeId)?.size ?? 0;
      }
    }
    return {
      modifiedBlocksVersion: count,
      modifiedEmittersVersion: count,
      allVersion: count,
    };
  }
}

export function getBlockLightBorderMargin(blockIdOrStr: number | string | undefined): number {
  if (blockIdOrStr === undefined || blockIdOrStr === null) return 1;
  const id = typeof blockIdOrStr === 'number' ? blockIdOrStr : getBlockId(blockIdOrStr);
  if (id <= 0) return 1;

  // High-radius emitters (Fire, Lava, Portal, Hellstone/Campfire/Crystal): 13 blocks
  if (
    id === BlockType.FIRE ||
    id === 791 ||
    id === 1586 ||
    id === 531 ||
    id === 1568 ||
    id === 1230 ||
    id === 415 ||
    id === BlockType.INFERNO_PORTAL ||
    id === 1038 ||
    id === 1569 ||
    id === 1576 ||
    id === 1600 ||
    id === 542 ||
    isLavaBlock(id)
  ) {
    return 13;
  }

  // Medium-radius emitters (Torch, Crystal quartz glow): 7 blocks
  if (id === 5 || id === BlockType.TORCH || id === BlockType.ABYSSAL_CRYSTAL) {
    return 7;
  }

  return 1;
}

export function resolveBlockChangeBorderMargin(
  wx: number,
  wy: number,
  wz: number,
  blockIdOrStr: number | string | undefined
): number {
  const newMargin = getBlockLightBorderMargin(blockIdOrStr);
  const prevId = ModifiedBlocksIndex.lastChangePrevBlock.get(packVoxelKey(wx, wy, wz)) ?? 0;
  const prevMargin = getBlockLightBorderMargin(prevId);
  return Math.max(newMargin, prevMargin);
}

export function countInvalidatedChunksForBlockEdit(
  wx: number,
  wy: number,
  wz: number,
  blockIdOrStr: number | string | undefined
): number {
  const margin = resolveBlockChangeBorderMargin(wx, wy, wz, blockIdOrStr);
  const cx = Math.floor(wx / 64);
  const cz = Math.floor(wz / 64);
  const lx = wx - cx * 64;
  const lz = wz - cz * 64;

  const touchNegX = lx <= margin;
  const touchPosX = lx >= 63 - margin;
  const touchNegZ = lz <= margin;
  const touchPosZ = lz >= 63 - margin;

  const chunksX = 1 + (touchNegX ? 1 : 0) + (touchPosX ? 1 : 0);
  const chunksZ = 1 + (touchNegZ ? 1 : 0) + (touchPosZ ? 1 : 0);
  return chunksX * chunksZ;
}

export function markDirtySubChunksForBlockChangeInto(
  wx: number,
  wy: number,
  wz: number,
  blockIdOrStr: number | string | undefined,
  onDirtySubChunk: (cx: number, cz: number, subKeyPacked: number, minWy: number, maxWy: number) => void,
  explicitMargin?: number
): void {
  const margin =
    explicitMargin !== undefined
      ? explicitMargin
      : resolveBlockChangeBorderMargin(wx, wy, wz, blockIdOrStr);
  const minWx = wx - margin;
  const maxWx = wx + margin;
  const minWy = wy - margin;
  const maxWy = wy + margin;
  const minWz = wz - margin;
  const maxWz = wz + margin;

  const minCx = Math.floor(minWx / 64);
  const maxCx = Math.floor(maxWx / 64);
  const minCz = Math.floor(minWz / 64);
  const maxCz = Math.floor(maxWz / 64);

  const minSy = Math.floor(minWy / 16);
  const maxSy = Math.floor(maxWy / 16);

  for (let cx = minCx; cx <= maxCx; cx++) {
    const chunkStartX = cx * 64;
    const minLx = Math.max(0, minWx - chunkStartX);
    const maxLx = Math.min(63, maxWx - chunkStartX);
    const minSx = Math.floor(minLx / 16);
    const maxSx = Math.floor(maxLx / 16);

    for (let cz = minCz; cz <= maxCz; cz++) {
      const chunkStartZ = cz * 64;
      const minLz = Math.max(0, minWz - chunkStartZ);
      const maxLz = Math.min(63, maxWz - chunkStartZ);
      const minSz = Math.floor(minLz / 16);
      const maxSz = Math.floor(maxLz / 16);

      for (let sx = minSx; sx <= maxSx; sx++) {
        for (let sy = minSy; sy <= maxSy; sy++) {
          for (let sz = minSz; sz <= maxSz; sz++) {
            onDirtySubChunk(cx, cz, packSubChunkKey(sx, sy, sz), minWy, maxWy);
          }
        }
      }
    }
  }
}

export function markDirtySubChunksForBlockChange(
  wx: number,
  wy: number,
  wz: number,
  blockIdOrStr: number | string | undefined
): DirtySubChunkRef[] {
  const margin = resolveBlockChangeBorderMargin(wx, wy, wz, blockIdOrStr);
  const minWx = wx - margin;
  const maxWx = wx + margin;
  const minWy = wy - margin;
  const maxWy = wy + margin;
  const minWz = wz - margin;
  const maxWz = wz + margin;

  const minCx = Math.floor(minWx / 64);
  const maxCx = Math.floor(maxWx / 64);
  const minCz = Math.floor(minWz / 64);
  const maxCz = Math.floor(maxWz / 64);

  const minSy = Math.floor(minWy / 16);
  const maxSy = Math.floor(maxWy / 16);

  const results: DirtySubChunkRef[] = [];

  for (let cx = minCx; cx <= maxCx; cx++) {
    const chunkStartX = cx * 64;
    const minLx = Math.max(0, minWx - chunkStartX);
    const maxLx = Math.min(63, maxWx - chunkStartX);
    const minSx = Math.floor(minLx / 16);
    const maxSx = Math.floor(maxLx / 16);

    for (let cz = minCz; cz <= maxCz; cz++) {
      const chunkStartZ = cz * 64;
      const minLz = Math.max(0, minWz - chunkStartZ);
      const maxLz = Math.min(63, maxWz - chunkStartZ);
      const minSz = Math.floor(minLz / 16);
      const maxSz = Math.floor(maxLz / 16);

      for (let sx = minSx; sx <= maxSx; sx++) {
        for (let sy = minSy; sy <= maxSy; sy++) {
          for (let sz = minSz; sz <= maxSz; sz++) {
            results.push({
              cx,
              cz,
              subKey: `${sx},${sy},${sz}`,
            });
          }
        }
      }
    }
  }

  return results;
}
