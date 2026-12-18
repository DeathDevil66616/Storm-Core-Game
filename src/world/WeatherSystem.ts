import * as THREE from 'three';
import { sampleCloudBaseNoiseCPU } from '../utils/cloudNoise';
import {
  getTerrainHeight,
  getProceduralBlockType,
  getHighestProceduralTreeY,
  SEA_LEVEL_Y,
} from './procedural';
import { getKingdomBlockAt, getHighestKingdomBlockY } from './OverworldKingdoms';
import { ModifiedBlocksIndex } from './ModifiedBlocksIndex';
import { EngineRuntimeBridge } from '../engine/EngineRuntimeBridge';

export type CloudPresetId = 'few_clouds' | 'many_clouds' | 'overcast_dry' | 'overcast_rainy';
export type CloudStateType = 'clear' | 'few_clouds' | 'overcast';
export type OvercastVariant = 'dry' | 'rainy' | 'light' | 'dark';

export interface CloudStatePreset {
  id: CloudPresetId;
  coverage: number;       // Direct threshold in VolumetricClouds shader (higher = more clouds, lower = fewer clouds)
  densityFactor: number;  // Multiplier on cloud optical density
  darkness: number;       // 0.0 = bright white cumulus, 0.48 = gray overcast, 0.85 = storm clouds
  willRain: boolean;      // Triggers physical 3D precipitation particles
  label: string;
  description: string;
}

export const CLOUD_STATE_PRESETS: Record<string, CloudStatePreset> = {
  few_clouds: {
    id: 'few_clouds',
    coverage: 0.26,
    densityFactor: 0.88,
    darkness: 0.0,
    willRain: false,
    label: 'Poucas Nuvens',
    description: 'Nuvens de tamanhos variados espaçadas pelo céu azul amplo.',
  },
  many_clouds: {
    id: 'many_clouds',
    coverage: 0.48,
    densityFactor: 1.02,
    darkness: 0.0,
    willRain: false,
    label: 'Muitas Nuvens',
    description: 'Céu aberto com nuvens cúmulos abundantes e nítidas espalhadas até o horizonte.',
  },
  overcast_dry: {
    id: 'overcast_dry',
    coverage: 0.75,
    densityFactor: 1.35,
    darkness: 0.45,
    willRain: false,
    label: 'Céu Nublado (Seco)',
    description: 'Céu predominantemente encoberto por nuvens cinzentas, sem chuva.',
  },
  overcast_rainy: {
    id: 'overcast_rainy',
    coverage: 0.88,
    densityFactor: 1.60,
    darkness: 0.85,
    willRain: true,
    label: 'Céu Nublado (Chuva)',
    description: 'Nuvens escuras de tempestade predominantes com chuva 3D real no cenário.',
  },
  // Backward compatibility aliases
  clear: {
    id: 'few_clouds',
    coverage: 0.12,
    densityFactor: 0.45,
    darkness: 0.0,
    willRain: false,
    label: 'Céu Limpo',
    description: 'Pouquíssimas nuvens esparsas.',
  },
  overcast: {
    id: 'overcast_dry',
    coverage: 0.82,
    densityFactor: 1.40,
    darkness: 0.48,
    willRain: false,
    label: 'Céu Nublado (Seco)',
    description: 'Céu encoberto por nuvens cinza.',
  },
  overcast_light: {
    id: 'overcast_dry',
    coverage: 0.82,
    densityFactor: 1.40,
    darkness: 0.48,
    willRain: false,
    label: 'Céu Nublado (Seco)',
    description: 'Céu encoberto por nuvens cinza.',
  },
  overcast_dark: {
    id: 'overcast_rainy',
    coverage: 0.92,
    densityFactor: 1.65,
    darkness: 0.85,
    willRain: true,
    label: 'Céu Nublado (Chuva)',
    description: 'Nuvens escuras com precipitação.',
  },
};

export interface WeatherStateSnapshot {
  presetId: CloudPresetId;
  state: CloudStateType;
  overcastVariant: OvercastVariant;
  coverage: number;
  densityFactor: number;
  darkness: number;
  willRain: boolean;
  willThunder: boolean;
  label: string;
}

export interface RoofCacheEntry {
  bx: number;
  bz: number;
  roofY: number;        // Exact top Y of highest roof, structure, canopy, or terrain in column
  scannedTopY: number;  // Highest Y coordinate verified during the vertical scan
}

// Normalized wind direction matching VolumetricClouds advection: vec2(12.0, 4.5)
const WIND_LEN = Math.hypot(12.0, 4.5);
export const WEATHER_WIND_DIR_X = 12.0 / WIND_LEN;
export const WEATHER_WIND_DIR_Z = 4.5 / WIND_LEN;

// Distance from player to horizon where weather fronts enter (-HORIZON_SPAN) and exit (+HORIZON_SPAN)
export const WEATHER_HORIZON_SPAN = 2300.0;
export const WEATHER_FRONT_SOFTNESS = 420.0;

// Precipitation roof collision grid parameters
export const ROOF_GRID_SIZE = 64; // Covers [-32..+31] around camera (exceeds BOX_XZ = 46m)
export const ROOF_SCAN_RADIUS = 24;
export const UNSCANNED_ROOF_SENTINEL = 3580.0; // Conservative ceiling for unscanned columns so particles never penetrate structures
const MAX_ROOF_CACHE_ENTRIES = 4096;
const MAX_ROOF_COLUMNS_PER_FRAME = 18;
const MAX_ROOF_SCAN_BUDGET_MS = 0.25;

interface SpiralOffset {
  dx: number;
  dz: number;
}

const SPIRAL_OFFSETS: SpiralOffset[] = (() => {
  const list: Array<{ dx: number; dz: number; distSq: number }> = [];
  for (let dz = -ROOF_SCAN_RADIUS; dz <= ROOF_SCAN_RADIUS; dz++) {
    for (let dx = -ROOF_SCAN_RADIUS; dx <= ROOF_SCAN_RADIUS; dx++) {
      const distSq = dx * dx + dz * dz;
      if (distSq <= (ROOF_SCAN_RADIUS + 1) * (ROOF_SCAN_RADIUS + 1)) {
        list.push({ dx, dz, distSq });
      }
    }
  }
  list.sort((a, b) => a.distSq - b.distSq);
  return list.map(({ dx, dz }) => ({ dx, dz }));
})();

function packColumnKey(bx: number, bz: number): number {
  return ((bx & 0xffff) << 16) | (bz & 0xffff);
}

function encodeRoofHeight16(roofY: number): number {
  return Math.max(0, Math.min(65535, Math.round((roofY + 512.0) * 16.0)));
}

function createWeatherSnapshot(
  target: CloudPresetId | CloudStateType,
  overcastVariant?: OvercastVariant
): WeatherStateSnapshot {
  let presetKey: string = target;
  if (target === 'overcast') {
    presetKey =
      overcastVariant === 'rainy' || overcastVariant === 'dark'
        ? 'overcast_rainy'
        : 'overcast_dry';
  } else if (target === 'clear') {
    presetKey = 'few_clouds';
  }

  const preset = CLOUD_STATE_PRESETS[presetKey] || CLOUD_STATE_PRESETS.many_clouds;
  const isRain = preset.willRain;
  const canonicalPresetId: CloudPresetId =
    preset.id ||
    (isRain
      ? 'overcast_rainy'
      : presetKey === 'overcast_dry'
      ? 'overcast_dry'
      : presetKey === 'few_clouds'
      ? 'few_clouds'
      : 'many_clouds');

  return {
    presetId: canonicalPresetId,
    state:
      canonicalPresetId === 'overcast_dry' || canonicalPresetId === 'overcast_rainy'
        ? 'overcast'
        : 'few_clouds',
    overcastVariant: isRain ? 'rainy' : 'dry',
    coverage: preset.coverage,
    densityFactor: preset.densityFactor,
    darkness: preset.darkness,
    willRain: isRain,
    willThunder: isRain && Math.random() < 0.35,
    label: preset.label,
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export class WeatherSystem {
  private static instance: WeatherSystem | null = null;

  public activePresetId: CloudPresetId = 'few_clouds';
  public prevSnapshot: WeatherStateSnapshot;
  public nextSnapshot: WeatherStateSnapshot;

  public isTransitioning: boolean = false;
  public transitionProgress: number = 1.0; // 0.0 = upwind horizon, 0.5 = center of sky, 1.0 = downwind horizon
  public transitionDuration: number = 38.0; // Seconds for front to sweep horizon-to-horizon
  public autoCycleEnabled: boolean = true;

  private stateHoldTimer: number = 0;
  private nextStateHoldDuration: number = 170.0; // Seconds between automatic weather changes

  // Real-time evaluated outputs (zero allocation in useFrame)
  public frontOffset: number = WEATHER_HORIZON_SPAN * 2.0; // Meters along windDir from camera
  public overheadCoverage: number = 0.26;
  public overheadDarkness: number = 0.0;
  public sunCloudShadow: number = 0.0;      // 0.0 = clear sun, 1.0 = cloud directly in front of sun relative to player
  public isRaining: boolean = false;
  public isThundering: boolean = false;
  public rainIntensity: number = 0.0;       // Smooth 0.0 .. 1.0
  public lightningFlash: number = 0.0;      // 0.0 .. 1.0 momentary thunder flash intensity

  private nextLightningTimer: number = 9.0;
  private sunShadowSampleTimer: number = 0.08;
  private cachedTargetSunShadow: number = 0.0;
  private listeners: Set<() => void> = new Set();

  // Incremental Roof & Structure Height Cache (Phase A optimization)
  private roofCache: Map<number, RoofCacheEntry> = new Map();
  private priorityColumnsQueue: Array<{ bx: number; bz: number }> = [];
  private priorityColumnsSet: Set<number> = new Set();
  private spiralCursor: number = 0;
  private spiralSweptWithoutMisses: number = 0;
  private lastSpiralAnchorBx: number = -999999;
  private lastSpiralAnchorBz: number = -999999;
  private wasPrecipitating: boolean = false;
  private frameBudgetUsedMs: number = 0;

  // Toroidal 64x64 GPU DataTexture storing roof heights around the camera
  private roofTexData: Uint8Array = new Uint8Array(ROOF_GRID_SIZE * ROOF_GRID_SIZE * 4);
  private roofTexCellTags: Int32Array = new Int32Array(ROOF_GRID_SIZE * ROOF_GRID_SIZE).fill(-1);
  private roofTexture: THREE.DataTexture | null = null;
  private roofTextureDirty: boolean = true;
  private roofTextureRefCount: number = 0;

  private constructor() {
    const initial = createWeatherSnapshot('few_clouds', 'dry');
    this.activePresetId = 'few_clouds';
    this.prevSnapshot = initial;
    this.nextSnapshot = initial;
    this.overheadCoverage = initial.coverage;
    this.overheadDarkness = initial.darkness;

    // Initialize toroidal roof texture with conservative unscanned sentinel so particles never penetrate roofs before scan
    const sentinelEncoded = encodeRoofHeight16(UNSCANNED_ROOF_SENTINEL);
    const sLow = sentinelEncoded & 0xff;
    const sHigh = (sentinelEncoded >> 8) & 0xff;
    for (let i = 0; i < ROOF_GRID_SIZE * ROOF_GRID_SIZE; i++) {
      const ptr = i * 4;
      this.roofTexData[ptr] = sLow;
      this.roofTexData[ptr + 1] = sHigh;
      this.roofTexData[ptr + 2] = 0;
      this.roofTexData[ptr + 3] = 255;
    }

    // Automatically invalidate roof cache columns when blocks are placed or broken
    ModifiedBlocksIndex.onColumnModified((colKey: number | null) => {
      if (colKey === null) {
        this.clearRoofCache();
      } else {
        this.roofCache.delete(colKey);
        this.invalidateToroidalCellByColKey(colKey);
        this.frameBudgetUsedMs = 0;
      }
    });
  }

  public static getInstance(): WeatherSystem {
    if (!this.instance) {
      this.instance = new WeatherSystem();
      (globalThis as any).__weatherSystemInstance = this.instance;
    }
    return this.instance;
  }

  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notifyListeners(): void {
    this.listeners.forEach(cb => cb());
  }

  public setAutoCycleEnabled(enabled: boolean): void {
    this.autoCycleEnabled = enabled;
    this.notifyListeners();
  }

  public clearRoofCache(): void {
    this.roofCache.clear();
    this.priorityColumnsQueue.length = 0;
    this.priorityColumnsSet.clear();
    this.roofTexCellTags.fill(-1);
    this.spiralCursor = 0;
    this.spiralSweptWithoutMisses = 0;
    this.frameBudgetUsedMs = 0;
    const sentinelEncoded = encodeRoofHeight16(UNSCANNED_ROOF_SENTINEL);
    const sLow = sentinelEncoded & 0xff;
    const sHigh = (sentinelEncoded >> 8) & 0xff;
    for (let i = 0; i < ROOF_GRID_SIZE * ROOF_GRID_SIZE; i++) {
      const ptr = i * 4;
      this.roofTexData[ptr] = sLow;
      this.roofTexData[ptr + 1] = sHigh;
    }
    this.roofTextureDirty = true;
  }

  public invalidateRoofColumn(bx: number, bz: number): void {
    const key = packColumnKey(bx, bz);
    this.roofCache.delete(key);
    this.invalidateToroidalCellByColKey(key);
    this.enqueuePriorityColumn(bx, bz);
    this.spiralSweptWithoutMisses = 0;
    this.frameBudgetUsedMs = 0;
  }

  private invalidateToroidalCellByColKey(colKey: number): void {
    for (let i = 0; i < this.roofTexCellTags.length; i++) {
      if (this.roofTexCellTags[i] === colKey) {
        this.roofTexCellTags[i] = -1;
        this.roofTextureDirty = true;
      }
    }
  }

  private enqueuePriorityColumn(bx: number, bz: number): void {
    const key = packColumnKey(bx, bz);
    if (!this.priorityColumnsSet.has(key)) {
      this.priorityColumnsSet.add(key);
      this.priorityColumnsQueue.push({ bx, bz });
    }
  }

  /**
   * Scans a single world column (bx, bz) vertically to determine the true top Y
   * of roofs, player structures, medieval buildings, tree canopies, and terrain.
   * Never substitutes terrain height when a structure or roof exists above it.
   */
  private scanColumnRoofEntry(
    bx: number,
    bz: number,
    refCamY: number,
    modifiedBlocks: Record<string, number> | undefined,
    existingEntry?: RoofCacheEntry
  ): RoofCacheEntry {
    const { height: surfY, biome } = getTerrainHeight(bx, bz);
    const desiredTopY = Math.max(surfY + 18, Math.floor(refCamY) + 25);
    const key = packColumnKey(bx, bz);

    let worldId: string | null = null;
    try {
      worldId = EngineRuntimeBridge.getCurrentWorld()?.id ?? null;
    } catch {
      worldId = null;
    }
    const hasModInCol =
      !!modifiedBlocks && ModifiedBlocksIndex.isColumnModified(worldId, modifiedBlocks, key);

    // Safe incremental upward extension if column was already scanned at a lower camera Y
    if (
      existingEntry &&
      existingEntry.bx === bx &&
      existingEntry.bz === bz &&
      desiredTopY > existingEntry.scannedTopY
    ) {
      let newRoofY = existingEntry.roofY;
      if (hasModInCol && modifiedBlocks) {
        for (let y = desiredTopY; y > existingEntry.scannedTopY; y--) {
          const modId = modifiedBlocks[`${bx},${y},${bz}`];
          if (modId !== undefined && modId > 0) {
            newRoofY = Math.max(newRoofY, y + 1.0);
            break;
          }
        }
      }
      existingEntry.roofY = newRoofY;
      existingEntry.scannedTopY = desiredTopY;
      this.writeToroidalCell(bx, bz, newRoofY);
      return existingEntry;
    }

    const scanBottomY = Math.min(surfY, Math.floor(refCamY) - 2);
    let roofY = Math.max(surfY, SEA_LEVEL_Y) + 1.0;

    // 1. Check player-modified blocks in this column from desiredTopY down to scanBottomY
    let foundModRoof = false;
    if (hasModInCol && modifiedBlocks) {
      for (let y = desiredTopY; y >= scanBottomY; y--) {
        const modId = modifiedBlocks[`${bx},${y},${bz}`];
        if (modId !== undefined && modId > 0) {
          roofY = y + 1.0;
          foundModRoof = true;
          break;
        }
      }
    }

    // 2. Check Kingdom structures & procedural tree canopies above terrain
    if (!hasModInCol) {
      const kTopY = getHighestKingdomBlockY(bx, bz, Math.floor(roofY));
      if (kTopY >= -9000) {
        if (kTopY >= Math.floor(roofY)) {
          roofY = Math.max(roofY, kTopY + 1.0);
        }
      } else {
        const treeTopY = getHighestProceduralTreeY(bx, bz, surfY);
        if (treeTopY >= Math.floor(roofY)) {
          roofY = Math.max(roofY, treeTopY + 1.0);
        }
      }
    } else if (!foundModRoof || roofY < desiredTopY) {
      const kProbe = getKingdomBlockAt(bx, surfY + 1, bz);
      if (kProbe >= 0) {
        const topK = Math.max(surfY + 47, desiredTopY);
        const minK = Math.max(scanBottomY, Math.floor(roofY));
        for (let y = topK; y >= minK; y--) {
          if (modifiedBlocks && modifiedBlocks[`${bx},${y},${bz}`] === 0) {
            continue;
          }
          const kb = getKingdomBlockAt(bx, y, bz);
          if (kb > 0) {
            roofY = Math.max(roofY, y + 1.0);
            break;
          }
        }
      } else if (biome.treeDensity > 0) {
        const topTreeY = surfY + 18;
        const minTreeY = Math.max(surfY + 1, Math.floor(roofY));
        for (let y = topTreeY; y >= minTreeY; y--) {
          if (modifiedBlocks && modifiedBlocks[`${bx},${y},${bz}`] === 0) {
            continue;
          }
          const pb = getProceduralBlockType(bx, y, bz);
          if (pb > 0) {
            roofY = Math.max(roofY, y + 1.0);
            break;
          }
        }
      }
    }

    // 3. Handle case where surface block itself was broken by player
    if (
      hasModInCol &&
      modifiedBlocks &&
      roofY === surfY + 1.0 &&
      modifiedBlocks[`${bx},${surfY},${bz}`] === 0
    ) {
      for (let y = surfY - 1; y >= scanBottomY; y--) {
        const modId = modifiedBlocks[`${bx},${y},${bz}`];
        const bId = modId !== undefined ? modId : getProceduralBlockType(bx, y, bz);
        if (bId > 0) {
          roofY = y + 1.0;
          break;
        }
      }
    }

    const entry: RoofCacheEntry = {
      bx,
      bz,
      roofY,
      scannedTopY: desiredTopY,
    };

    if (this.roofCache.size >= MAX_ROOF_CACHE_ENTRIES && !this.roofCache.has(key)) {
      const oldestKey = this.roofCache.keys().next().value;
      if (oldestKey !== undefined) {
        this.roofCache.delete(oldestKey);
      }
    }
    this.roofCache.set(key, entry);
    this.writeToroidalCell(bx, bz, roofY);
    return entry;
  }

  private writeToroidalCell(bx: number, bz: number, roofY: number): void {
    const gx = ((bx % ROOF_GRID_SIZE) + ROOF_GRID_SIZE) % ROOF_GRID_SIZE;
    const gz = ((bz % ROOF_GRID_SIZE) + ROOF_GRID_SIZE) % ROOF_GRID_SIZE;
    const cellIdx = gz * ROOF_GRID_SIZE + gx;
    const encoded = encodeRoofHeight16(roofY);
    const ptr = cellIdx * 4;
    this.roofTexData[ptr] = encoded & 0xff;
    this.roofTexData[ptr + 1] = (encoded >> 8) & 0xff;
    this.roofTexCellTags[cellIdx] = packColumnKey(bx, bz);
    this.roofTextureDirty = true;
  }

  /**
   * Returns the true roof/structure occlusion height at (wx, wz).
   * Uses safe cache reuse and bounded per-frame budget. If a column has not yet been
   * scanned and the per-frame budget is exhausted, returns UNSCANNED_ROOF_SENTINEL
   * (never raw terrain height) so particles never pass through or get stuck inside structures.
   */
  public getRoofY(wx: number, wz: number, camY: number): number {
    const bx = Math.floor(wx);
    const bz = Math.floor(wz);
    const key = packColumnKey(bx, bz);
    const existing = this.roofCache.get(key);
    const minRequiredTopY = Math.floor(camY) + 16;

    if (existing && existing.bx === bx && existing.bz === bz && existing.scannedTopY >= minRequiredTopY) {
      return existing.roofY;
    }

    if (this.frameBudgetUsedMs < MAX_ROOF_SCAN_BUDGET_MS) {
      const t0 = performance.now();
      let modifiedBlocks: Record<string, number> | undefined;
      try {
        modifiedBlocks = EngineRuntimeBridge.getCurrentWorld()?.modifiedBlocks;
      } catch {
        modifiedBlocks = undefined;
      }
      const entry = this.scanColumnRoofEntry(bx, bz, camY, modifiedBlocks, existing);
      this.frameBudgetUsedMs += performance.now() - t0;
      return entry.roofY;
    }

    this.enqueuePriorityColumn(bx, bz);
    return existing && existing.bx === bx && existing.bz === bz
      ? existing.roofY
      : UNSCANNED_ROOF_SENTINEL;
  }

  /**
   * Incrementally populates and refreshes the roof height cache around the camera
   * with a strict per-frame time and column budget, preventing any single-frame spike.
   */
  public updateRoofCacheIncremental(
    camX: number,
    camY: number,
    camZ: number,
    budgetMs: number = MAX_ROOF_SCAN_BUDGET_MS,
    maxColumns: number = MAX_ROOF_COLUMNS_PER_FRAME
  ): void {
    const centerBx = Math.floor(camX);
    const centerBz = Math.floor(camZ);
    const totalSpiral = SPIRAL_OFFSETS.length;

    if (centerBx !== this.lastSpiralAnchorBx || centerBz !== this.lastSpiralAnchorBz) {
      const stepDist =
        Math.abs(centerBx - this.lastSpiralAnchorBx) + Math.abs(centerBz - this.lastSpiralAnchorBz);
      if (this.lastSpiralAnchorBx === -999999 || stepDist > 8) {
        this.spiralCursor = 0;
      }
      this.lastSpiralAnchorBx = centerBx;
      this.lastSpiralAnchorBz = centerBz;
      this.spiralSweptWithoutMisses = 0;
    }

    if (this.priorityColumnsQueue.length === 0 && this.spiralSweptWithoutMisses >= totalSpiral) {
      return;
    }

    let modifiedBlocks: Record<string, number> | undefined;
    try {
      modifiedBlocks = EngineRuntimeBridge.getCurrentWorld()?.modifiedBlocks;
    } catch {
      modifiedBlocks = undefined;
    }

    const tStart = performance.now();
    let scannedCount = 0;
    const minRequiredTopY = Math.floor(camY) + 16;

    // 1. Process priority queue (invalidated or directly requested columns) first
    while (
      this.priorityColumnsQueue.length > 0 &&
      scannedCount < maxColumns &&
      performance.now() - tStart < budgetMs
    ) {
      const col = this.priorityColumnsQueue.shift()!;
      const key = packColumnKey(col.bx, col.bz);
      this.priorityColumnsSet.delete(key);
      if (
        Math.abs(col.bx - centerBx) > ROOF_GRID_SIZE ||
        Math.abs(col.bz - centerBz) > ROOF_GRID_SIZE
      ) {
        continue;
      }
      const existing = this.roofCache.get(key);
      if (existing && existing.bx === col.bx && existing.bz === col.bz && existing.scannedTopY >= minRequiredTopY) {
        this.writeToroidalCell(col.bx, col.bz, existing.roofY);
        continue;
      }
      this.scanColumnRoofEntry(col.bx, col.bz, camY, modifiedBlocks, existing);
      scannedCount++;
    }

    // 2. Advance spiral scan outward from camera with bounded per-frame inspection
    const maxInspected = Math.min(totalSpiral, maxColumns * 6);
    let inspected = 0;
    while (
      inspected < maxInspected &&
      this.spiralSweptWithoutMisses < totalSpiral &&
      scannedCount < maxColumns &&
      performance.now() - tStart < budgetMs
    ) {
      const offset = SPIRAL_OFFSETS[this.spiralCursor];
      this.spiralCursor = (this.spiralCursor + 1) % totalSpiral;
      inspected++;

      const bx = centerBx + offset.dx;
      const bz = centerBz + offset.dz;
      const key = packColumnKey(bx, bz);
      const existing = this.roofCache.get(key);

      if (existing && existing.bx === bx && existing.bz === bz && existing.scannedTopY >= minRequiredTopY) {
        const gx = ((bx % ROOF_GRID_SIZE) + ROOF_GRID_SIZE) % ROOF_GRID_SIZE;
        const gz = ((bz % ROOF_GRID_SIZE) + ROOF_GRID_SIZE) % ROOF_GRID_SIZE;
        const cellIdx = gz * ROOF_GRID_SIZE + gx;
        if (this.roofTexCellTags[cellIdx] !== key) {
          this.writeToroidalCell(bx, bz, existing.roofY);
        }
        this.spiralSweptWithoutMisses++;
        continue;
      }

      this.spiralSweptWithoutMisses = 0;
      this.scanColumnRoofEntry(bx, bz, camY, modifiedBlocks, existing);
      scannedCount++;
    }

    this.frameBudgetUsedMs += performance.now() - tStart;
  }

  /**
   * Synchronizes and returns the 64x64 toroidal GPU roof height texture for WeatherPrecipitation.tsx.
   * Any cell whose world coordinate tag does not match the current window is marked as
   * UNSCANNED_ROOF_SENTINEL until scanned, guaranteeing particles never leak through roofs.
   */
  public syncRoofHeightTexture(camX: number, camY: number, camZ: number): THREE.DataTexture {
    if (!this.roofTexture) {
      const tex = new THREE.DataTexture(
        this.roofTexData,
        ROOF_GRID_SIZE,
        ROOF_GRID_SIZE,
        THREE.RGBAFormat,
        THREE.UnsignedByteType
      );
      tex.minFilter = THREE.NearestFilter;
      tex.magFilter = THREE.NearestFilter;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      this.roofTexture = tex;
    }

    const centerBx = Math.floor(camX);
    const centerBz = Math.floor(camZ);
    const sentinelEncoded = encodeRoofHeight16(UNSCANNED_ROOF_SENTINEL);
    const sLow = sentinelEncoded & 0xff;
    const sHigh = (sentinelEncoded >> 8) & 0xff;

    for (let dz = -ROOF_SCAN_RADIUS; dz <= ROOF_SCAN_RADIUS; dz++) {
      const bz = centerBz + dz;
      const gz = ((bz % ROOF_GRID_SIZE) + ROOF_GRID_SIZE) % ROOF_GRID_SIZE;
      const rowOffset = gz * ROOF_GRID_SIZE;

      for (let dx = -ROOF_SCAN_RADIUS; dx <= ROOF_SCAN_RADIUS; dx++) {
        const bx = centerBx + dx;
        const gx = ((bx % ROOF_GRID_SIZE) + ROOF_GRID_SIZE) % ROOF_GRID_SIZE;
        const cellIdx = rowOffset + gx;
        const expectedKey = packColumnKey(bx, bz);

        if (this.roofTexCellTags[cellIdx] !== expectedKey) {
          const cached = this.roofCache.get(expectedKey);
          const ptr = cellIdx * 4;
          if (cached && cached.bx === bx && cached.bz === bz) {
            const enc = encodeRoofHeight16(cached.roofY);
            this.roofTexData[ptr] = enc & 0xff;
            this.roofTexData[ptr + 1] = (enc >> 8) & 0xff;
            this.roofTexCellTags[cellIdx] = expectedKey;
          } else {
            this.roofTexData[ptr] = sLow;
            this.roofTexData[ptr + 1] = sHigh;
            this.roofTexCellTags[cellIdx] = -1;
          }
          this.roofTextureDirty = true;
        }
      }
    }

    if (this.roofTextureDirty) {
      this.roofTexture.needsUpdate = true;
      this.roofTextureDirty = false;
    }

    return this.roofTexture;
  }

  public acquireRoofHeightTexture(camX: number = 0, camY: number = 16, camZ: number = 0): THREE.DataTexture {
    const tex = this.syncRoofHeightTexture(camX, camY, camZ);
    this.roofTextureRefCount++;
    return tex;
  }

  public releaseRoofHeightTexture(): void {
    if (this.roofTextureRefCount > 0) {
      this.roofTextureRefCount--;
    }
    if (this.roofTextureRefCount === 0) {
      this.disposeRoofTexture();
      this.clearRoofCache();
    }
  }

  public disposeRoofTexture(): void {
    if (this.roofTexture) {
      const tex = this.roofTexture;
      this.roofTexture = null;
      tex.dispose();
      this.roofTextureDirty = true;
    }
  }

  public getRoofCacheStats(): { cachedColumns: number; spiralCursor: number; roofTextureActive: boolean; roofTextureRefCount: number } {
    return {
      cachedColumns: this.roofCache.size,
      spiralCursor: this.spiralCursor,
      roofTextureActive: this.roofTexture !== null,
      roofTextureRefCount: this.roofTextureRefCount,
    };
  }

  /**
   * Starts a realistic horizon-to-horizon transition to any target cloud state.
   * Does not require sequential ordering.
   */
  /**
   * Starts a realistic horizon-to-horizon transition to any of the 4 fixed cloud presets.
   * If naturalTransition is false, applies instantly.
   */
  public transitionToPreset(
    targetPreset: CloudPresetId,
    naturalTransition: boolean = true
  ): void {
    this.activePresetId = targetPreset;
    const isRain = targetPreset === 'overcast_rainy';
    const variant: OvercastVariant = isRain ? 'rainy' : 'dry';
    const state: CloudStateType =
      targetPreset === 'few_clouds' || targetPreset === 'many_clouds' ? 'few_clouds' : 'overcast';

    this.transitionToState(targetPreset as any, variant, !naturalTransition);
  }

  /**
   * Starts a realistic horizon-to-horizon transition to any target cloud state.
   * Does not require sequential ordering.
   */
  public transitionToState(
    targetState: CloudStateType | CloudPresetId,
    overcastVariant?: OvercastVariant,
    instant: boolean = false
  ): void {
    // Capture whichever state currently dominates the sky as the starting point
    const currentDominant =
      this.isTransitioning && this.transitionProgress < 0.5
        ? this.prevSnapshot
        : this.nextSnapshot;

    const nextSnap = createWeatherSnapshot(targetState, overcastVariant);
    this.activePresetId = nextSnap.presetId;

    if (instant) {
      this.prevSnapshot = nextSnap;
      this.nextSnapshot = nextSnap;
      this.isTransitioning = false;
      this.transitionProgress = 1.0;
      this.frontOffset = WEATHER_HORIZON_SPAN * 2.0;
      this.overheadCoverage = nextSnap.coverage;
      this.overheadDarkness = nextSnap.darkness;
      this.isRaining = nextSnap.willRain;
      this.rainIntensity = nextSnap.willRain ? 1.0 : 0.0;
      this.stateHoldTimer = 0;
      this.notifyListeners();
      return;
    }

    this.prevSnapshot = currentDominant;
    this.nextSnapshot = nextSnap;
    this.isTransitioning = true;
    this.transitionProgress = 0.0;
    this.frontOffset = -WEATHER_HORIZON_SPAN;
    this.stateHoldTimer = 0;
    // Climas limpos/parcialmente nublados duram mais (160s-280s) e nublado/chuva ocorrem com moderação (65s-110s).
    this.nextStateHoldDuration =
      nextSnap.state === 'overcast'
        ? 65.0 + Math.random() * 45.0
        : 160.0 + Math.random() * 120.0;
    this.notifyListeners();
  }

  /**
   * Ciclo natural e fisicamente plausível entre os 4 estados de nuvens:
   * Poucas Nuvens <-> Muitas Nuvens <-> Céu Nublado (Seco) <-> Céu Nublado (Chuva)
   * Mantém céu aberto predominantemente na maior parte do tempo, com nuvens densas e chuva eventuais.
   */
  private pickRandomNextState(): void {
    const current = this.activePresetId;
    let nextPreset: CloudPresetId;

    if (current === 'few_clouds') {
      nextPreset = 'many_clouds';
    } else if (current === 'many_clouds') {
      nextPreset = Math.random() < 0.75 ? 'few_clouds' : 'overcast_dry';
    } else if (current === 'overcast_dry') {
      nextPreset = Math.random() < 0.32 ? 'overcast_rainy' : 'many_clouds';
    } else {
      // overcast_rainy
      nextPreset = Math.random() < 0.60 ? 'many_clouds' : 'overcast_dry';
    }

    this.transitionToPreset(nextPreset, true);
  }

  /**
   * Returns the active state snapshot that currently occupies > 50% of the sky.
   */
  public getDominantSkySnapshot(): WeatherStateSnapshot {
    if (this.isTransitioning && this.transitionProgress < 0.5) {
      return this.prevSnapshot;
    }
    return this.nextSnapshot;
  }

  public getState(): {
    rainIntensity: number;
    isRaining: boolean;
    isThundering: boolean;
    overheadCoverage: number;
    overheadDarkness: number;
    snapshot: WeatherStateSnapshot;
  } {
    return {
      rainIntensity: this.rainIntensity,
      isRaining: this.isRaining,
      isThundering: this.isThundering,
      overheadCoverage: this.overheadCoverage,
      overheadDarkness: this.overheadDarkness,
      snapshot: this.getDominantSkySnapshot(),
    };
  }

  /**
   * Evaluates local coverage, densityFactor, and darkness at a world XZ coordinate
   * accounting for the moving horizon-to-horizon weather front.
   */
  public evaluateFrontBlendAtWorldXZ(
    wx: number,
    wz: number,
    camX: number,
    camZ: number
  ): number {
    if (!this.isTransitioning) return 1.0;
    const dx = wx - camX;
    const dz = wz - camZ;
    const proj = dx * WEATHER_WIND_DIR_X + dz * WEATHER_WIND_DIR_Z;
    return (
      1.0 -
      smoothstep(
        this.frontOffset - WEATHER_FRONT_SOFTNESS,
        this.frontOffset + WEATHER_FRONT_SOFTNESS,
        proj
      )
    );
  }

  /**
   * Lightweight per-frame update called from DayNightCycle.tsx.
   */
  public update(
    delta: number,
    elapsedTime: number,
    cameraPos: THREE.Vector3,
    sunPos: THREE.Vector3,
    cloudAltitude: number,
    cloudThickness: number,
    cloudSpeed: number,
    userDensityMult: number,
    cloudsEnabled: boolean
  ): void {
    const dt = Math.min(delta, 0.1);
    this.frameBudgetUsedMs = 0;

    if (!cloudsEnabled) {
      this.sunCloudShadow = THREE.MathUtils.lerp(this.sunCloudShadow, 0.0, dt * 4.0);
      this.rainIntensity = THREE.MathUtils.lerp(this.rainIntensity, 0.0, dt * 3.0);
      this.isRaining = false;
      this.isThundering = false;
      this.lightningFlash = 0.0;
      this.wasPrecipitating = false;
      return;
    }

    // 1. Advance Horizon-to-Horizon Transition or Auto-Cycle Timer
    if (this.isTransitioning) {
      const prevHalf = this.transitionProgress >= 0.5;
      // Modulate transition speed slightly by cloud wind speed
      const speedFactor = Math.max(0.5, Math.min(2.0, cloudSpeed));
      this.transitionProgress += (dt / this.transitionDuration) * speedFactor;

      if (this.transitionProgress >= 1.0) {
        this.transitionProgress = 1.0;
        this.isTransitioning = false;
        this.prevSnapshot = this.nextSnapshot;
        this.frontOffset = WEATHER_HORIZON_SPAN * 2.0;
        this.notifyListeners();
      } else {
        // Map progress [0..1] to frontOffset [-WEATHER_HORIZON_SPAN .. +WEATHER_HORIZON_SPAN]
        // At progress = 0.50, frontOffset = 0.0 (exact center / halfway across the sky!)
        this.frontOffset =
          -WEATHER_HORIZON_SPAN + this.transitionProgress * (WEATHER_HORIZON_SPAN * 2.0);
        const nowHalf = this.transitionProgress >= 0.5;
        if (prevHalf !== nowHalf) {
          this.notifyListeners();
        }
      }
    } else if (this.autoCycleEnabled) {
      this.stateHoldTimer += dt;
      if (this.stateHoldTimer >= this.nextStateHoldDuration) {
        this.stateHoldTimer = 0;
        this.pickRandomNextState();
      }
    }

    // 2. Evaluate Overhead Sky Front Blend, Coverage & Darkness (at camera XZ, proj = 0)
    const zenithBlend = this.evaluateFrontBlendAtWorldXZ(
      cameraPos.x,
      cameraPos.z,
      cameraPos.x,
      cameraPos.z
    );
    this.overheadCoverage = THREE.MathUtils.lerp(
      this.prevSnapshot.coverage,
      this.nextSnapshot.coverage,
      zenithBlend
    );
    this.overheadDarkness = THREE.MathUtils.lerp(
      this.prevSnapshot.darkness,
      this.nextSnapshot.darkness,
      zenithBlend
    );

    // 3. Evaluate Overhead-Only Rule for Rain & Thunderstorms:
    // Storm clouds emerge below the horizon and roll inward; rain ONLY falls once the storm deck is directly overhead.
    const dominant = this.getDominantSkySnapshot();
    const overheadStormWeight = this.isTransitioning
      ? (this.prevSnapshot.willRain ? 1.0 - zenithBlend : 0.0) +
        (this.nextSnapshot.willRain ? zenithBlend : 0.0)
      : dominant.willRain
      ? 1.0
      : 0.0;
    const isOverheadStorm = dominant.state === 'overcast' && dominant.willRain && overheadStormWeight >= 0.5;
    const shouldRainNow = isOverheadStorm;
    const shouldThunderNow = isOverheadStorm && dominant.willThunder;

    this.isRaining = shouldRainNow;
    this.isThundering = shouldThunderNow;

    const targetRain = shouldRainNow
      ? Math.min(
          1.0,
          smoothstep(0.48, 0.72, overheadStormWeight) *
            (dominant.overcastVariant === 'rainy' || dominant.overcastVariant === 'dark' ? 1.0 : 0.65)
        )
      : 0.0;
    this.rainIntensity = THREE.MathUtils.lerp(this.rainIntensity, targetRain, dt * 1.8);
    if (this.rainIntensity < 0.002) this.rainIntensity = 0.0;

    // 3b. Incremental Roof & Structure Height Cache Update (bounded per-frame budget)
    const isActivelyPrecipitating =
      this.isRaining || this.rainIntensity > 0.001 || this.nextSnapshot.willRain;
    const needsBackgroundWarmup = this.roofCache.size < 81;

    if (isActivelyPrecipitating || needsBackgroundWarmup) {
      if (!this.wasPrecipitating && (this.isRaining || this.rainIntensity > 0.001)) {
        this.wasPrecipitating = true;
        this.spiralCursor = 0;
      }
      this.updateRoofCacheIncremental(
        cameraPos.x,
        cameraPos.y,
        cameraPos.z,
        isActivelyPrecipitating ? MAX_ROOF_SCAN_BUDGET_MS : 0.05,
        isActivelyPrecipitating ? MAX_ROOF_COLUMNS_PER_FRAME : 2
      );
    } else {
      this.wasPrecipitating = false;
    }

    // 4. Evaluate Cloud-In-Front-Of-Sun Shadow (Player -> Sun ray through cloud slab)
    this.sunShadowSampleTimer += dt;
    if (this.sunShadowSampleTimer >= 0.08) {
      this.sunShadowSampleTimer = 0.0;
      const sunLen = sunPos.length();
      const sunDirY = sunLen > 1e-4 ? sunPos.y / sunLen : -1;

      let targetSunShadow = 0.0;
      if (sunDirY > 0.035 && cameraPos.y < cloudAltitude + cloudThickness) {
        const sunDirX = sunPos.x / sunLen;
        const sunDirZ = sunPos.z / sunLen;

        const sampleHeights = [
          cloudAltitude + cloudThickness * 0.35,
          cloudAltitude + cloudThickness * 0.58,
        ];

        let maxDensityAlongSunRay = 0.0;
        let sunPointDarkness = 0.0;

        for (let i = 0; i < sampleHeights.length; i++) {
          const sy = sampleHeights[i];
          if (sy <= cameraPos.y) continue;
          const t = (sy - cameraPos.y) / sunDirY;
          if (t <= 0 || t > 4500) continue;

          const wx = cameraPos.x + sunDirX * t;
          const wz = cameraPos.z + sunDirZ * t;

          const blend = this.evaluateFrontBlendAtWorldXZ(wx, wz, cameraPos.x, cameraPos.z);
          const locCoverage =
            this.prevSnapshot.coverage +
            (this.nextSnapshot.coverage - this.prevSnapshot.coverage) * blend;
          const locDensityFactor =
            this.prevSnapshot.densityFactor +
            (this.nextSnapshot.densityFactor - this.prevSnapshot.densityFactor) * blend;
          const locDarkness =
            this.prevSnapshot.darkness +
            (this.nextSnapshot.darkness - this.prevSnapshot.darkness) * blend;

          const rawBase = sampleCloudBaseNoiseCPU(
            wx,
            sy,
            wz,
            elapsedTime,
            cloudSpeed,
            0.00028
          );
          const remappedField = smoothstep(0.32, 0.72, rawBase);
          const cloudThreshold = Math.max(
            0.04,
            Math.min(0.94, 0.90 - Math.pow(locCoverage, 1.75) * 0.85)
          );
          if (remappedField > cloudThreshold) {
            const d =
              smoothstep(cloudThreshold, cloudThreshold + 0.18, remappedField) *
              locDensityFactor *
              userDensityMult;
            if (d > maxDensityAlongSunRay) {
              maxDensityAlongSunRay = d;
              sunPointDarkness = locDarkness;
            }
          }
        }

        const rawOcclusion = Math.min(1.0, maxDensityAlongSunRay * 1.15);
        targetSunShadow = Math.min(1.0, rawOcclusion * (0.75 + sunPointDarkness * 0.35));
      }
      this.cachedTargetSunShadow = targetSunShadow;
    }

    // Smooth temporal interpolation so shadows glide organically over the terrain as clouds pass the sun
    this.sunCloudShadow = THREE.MathUtils.lerp(
      this.sunCloudShadow,
      this.cachedTargetSunShadow,
      Math.min(1.0, dt * 3.2)
    );

    // 5. Evaluate Thunderstorm Lightning Flashes (only when dark overcast is >50% across sky and willThunder is true)
    if (this.isThundering && this.rainIntensity > 0.35) {
      this.nextLightningTimer -= dt;
      if (this.nextLightningTimer <= 0) {
        // Trigger a realistic double-pulse lightning flash
        this.lightningFlash = 0.85 + Math.random() * 0.15;
        this.nextLightningTimer = 7.0 + Math.random() * 14.0;
      }
    }

    if (this.lightningFlash > 0.001) {
      this.lightningFlash = Math.max(0.0, this.lightningFlash - dt * 4.5);
    } else {
      this.lightningFlash = 0.0;
    }
  }
}

