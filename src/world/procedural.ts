import { BLOCK_DEFS, getBlock, getBlockId, BLOCKS } from './BlockRegistry';
import { getGlobalClimate, ClimateState, Season, SEA_LEVEL_NORMALIZED, TemperatureZoneName } from './climate';
import { getGlobalGeography, calculatePhysicalTerrainHeight, hasCascadeWaterfallAt, GlobalGeography } from './terrainGeography';
import { classifyBiome, resolveCoastalShoreSubstrate, BiomeState } from './biomes';
import { getGeologicalRock, resolveSubmergedStratigraphy } from './geology';
import { getTreeAt, getGroundFloraAt, getBambooStalkHeight, treeCellHash, TreeTemplate } from './vegetation';
import { registerSeedChangeListener } from './seed';
import { evaluateCaveAtPoint } from './caves';
import { getWorldGenerationConfig, registerWorldGenConfigListener } from './WorldSettings';
import { WorldPersistenceManager } from './WorldPersistenceManager';
import { evaluateInfernoVoxel, clearInfernoColumnCache } from './inferno';
import { getKingdomBlockAt, isInsideKingdomClearZone } from './OverworldKingdoms';
import { PerformanceProfiler } from '../utils/PerformanceProfiler';
import { EngineRuntimeBridge } from '../engine/EngineRuntimeBridge';

const IS_MAIN_THREAD = typeof (globalThis as any).WorkerGlobalScope === 'undefined';

// Fast localized cache for terrain & tree column queries (prevents redundant 35-octave evaluations during collision, raycasting & HUD queries)
interface CachedTerrainColumn {
  height: number;
  climate: ClimateState;
  biome: BiomeState;
  geo: GlobalGeography;
}
const SEASON_INDEX: Record<Season, number> = {
  summer: 0,
  autumn: 1,
  winter: 2,
  spring: 3,
};

const terrainColumnIntCaches: Array<Map<number, CachedTerrainColumn>> = [
  new Map(),
  new Map(),
  new Map(),
  new Map(),
];

interface CachedTreeColumn {
  height: number;
  biome: BiomeState;
  tree: TreeTemplate | null;
}
const treeColumnIntCaches: Array<Map<number, CachedTreeColumn>> = [
  new Map(),
  new Map(),
  new Map(),
  new Map(),
];

function clearAllProceduralCaches(): void {
  for (let i = 0; i < 4; i++) {
    terrainColumnIntCaches[i].clear();
    treeColumnIntCaches[i].clear();
  }
}

registerSeedChangeListener(() => {
  clearAllProceduralCaches();
  clearInfernoColumnCache();
});

registerWorldGenConfigListener(() => {
  clearAllProceduralCaches();
});

export function clearProceduralColumnCache(): void {
  for (let i = 0; i < 4; i++) {
    terrainColumnIntCaches[i].clear();
  }
}

WorldPersistenceManager.onHydrated(() => {
  clearAllProceduralCaches();
});

export function isSurfaceCarvedByCave(x: number, surfaceY: number, z: number, temp: number, humidity: number, geo: GlobalGeography): boolean {
  const c0 = evaluateCaveAtPoint(x, surfaceY, z, surfaceY, temp, humidity, geo);
  if (c0 === 0 || c0 === 6) return true;
  const c1 = evaluateCaveAtPoint(x, surfaceY - 1, z, surfaceY, temp, humidity, geo);
  return c1 === 0 || c1 === 6;
}

function getProceduralTreeVoxelAt(
  x: number,
  y: number,
  z: number,
  localHeight: number,
  localBiome: BiomeState,
  season: Season
): string | null {
  if (y <= localHeight - 6 || y > localHeight + 18) return null;
  if (isInsideKingdomClearZone(x, z)) return null;

  const minCellX = Math.floor((x - 4) / 5);
  const maxCellX = Math.floor((x + 4) / 5);
  const minCellZ = Math.floor((z - 4) / 5);
  const maxCellZ = Math.floor((z + 4) / 5);

  for (let czIdx = minCellZ; czIdx <= maxCellZ; czIdx++) {
    for (let cxIdx = minCellX; cxIdx <= maxCellX; cxIdx++) {
      const cellHash = treeCellHash(cxIdx, czIdx, 999);
      if (cellHash > 0.85) continue;

      const targetOffX = Math.floor(treeCellHash(cxIdx, czIdx, 11) * 5);
      const targetOffZ = Math.floor(treeCellHash(cxIdx, czIdx, 22) * 5);
      const treeX = cxIdx * 5 + targetOffX;
      const treeZ = czIdx * 5 + targetOffZ;

      if (Math.abs(x - treeX) > 4 || Math.abs(z - treeZ) > 4) continue;
      if (isInsideKingdomClearZone(treeX, treeZ)) continue;

      const intKey = ((treeX & 0xffff) << 16) | (treeZ & 0xffff);
      const treeCache = treeColumnIntCaches[SEASON_INDEX[season] ?? 0];
      let cached = treeCache.get(intKey);
      if (!cached) {
        if (treeCache.size > 16384) {
          const iter = treeCache.keys();
          for (let i = 0; i < 4096; i++) {
            const k = iter.next().value;
            if (k !== undefined) treeCache.delete(k);
            else break;
          }
        }
        const res = getTerrainHeight(treeX, treeZ, season);
        let t: TreeTemplate | null = null;
        if (res.height > 0 && cellHash <= res.biome.treeDensity) {
          const candidate = getTreeAt(treeX, res.height, treeZ, res.biome);
          if (
            candidate &&
            !isSurfaceCarvedByCave(
              treeX,
              res.height,
              treeZ,
              res.climate.temperature,
              res.climate.humidity,
              res.geo
            )
          ) {
            t = candidate;
          }
        }
        cached = { height: res.height, biome: res.biome, tree: t };
        treeCache.set(intKey, cached);
      }

      const baseH = cached.height;
      const baseBiome = cached.biome;
      const tree = cached.tree;

      if (!tree || baseH <= 0 || cellHash > baseBiome.treeDensity) continue;

      const relY = y - baseH;
      if (relY < 1 || relY > tree.height + 1) continue;

      const relX = x - treeX;
      const relZ = z - treeZ;

      for (let i = 0; i < tree.voxels.length; i++) {
        const v = tree.voxels[i];
        if (v.dx === relX && v.dy === relY && v.dz === relZ) {
          return v.block;
        }
      }
    }
  }

  return null;
}

/**
 * Single-pass evaluation of the highest procedural tree voxel Y at column (x, z).
 * Avoids 18x vertical loop re-evaluations when scanning roof/canopy height for precipitation.
 */
export function getHighestProceduralTreeY(
  x: number,
  z: number,
  localHeight: number,
  season: Season = 'summer'
): number {
  if (isInsideKingdomClearZone(x, z)) return -9999;

  const minCellX = Math.floor((x - 4) / 5);
  const maxCellX = Math.floor((x + 4) / 5);
  const minCellZ = Math.floor((z - 4) / 5);
  const maxCellZ = Math.floor((z + 4) / 5);

  let highestY = -9999;

  for (let czIdx = minCellZ; czIdx <= maxCellZ; czIdx++) {
    for (let cxIdx = minCellX; cxIdx <= maxCellX; cxIdx++) {
      const cellHash = treeCellHash(cxIdx, czIdx, 999);
      if (cellHash > 0.85) continue;

      const targetOffX = Math.floor(treeCellHash(cxIdx, czIdx, 11) * 5);
      const targetOffZ = Math.floor(treeCellHash(cxIdx, czIdx, 22) * 5);
      const treeX = cxIdx * 5 + targetOffX;
      const treeZ = czIdx * 5 + targetOffZ;

      if (Math.abs(x - treeX) > 4 || Math.abs(z - treeZ) > 4) continue;
      if (isInsideKingdomClearZone(treeX, treeZ)) continue;

      const intKey = ((treeX & 0xffff) << 16) | (treeZ & 0xffff);
      const treeCache = treeColumnIntCaches[SEASON_INDEX[season] ?? 0];
      let cached = treeCache.get(intKey);
      if (!cached) {
        if (treeCache.size > 16384) {
          const iter = treeCache.keys();
          for (let i = 0; i < 4096; i++) {
            const k = iter.next().value;
            if (k !== undefined) treeCache.delete(k);
            else break;
          }
        }
        const res = getTerrainHeight(treeX, treeZ, season);
        let t: TreeTemplate | null = null;
        if (res.height > 0 && cellHash <= res.biome.treeDensity) {
          const candidate = getTreeAt(treeX, res.height, treeZ, res.biome);
          if (
            candidate &&
            !isSurfaceCarvedByCave(
              treeX,
              res.height,
              treeZ,
              res.climate.temperature,
              res.climate.humidity,
              res.geo
            )
          ) {
            t = candidate;
          }
        }
        cached = { height: res.height, biome: res.biome, tree: t };
        treeCache.set(intKey, cached);
      }

      const baseH = cached.height;
      const baseBiome = cached.biome;
      const tree = cached.tree;

      if (!tree || baseH <= 0 || cellHash > baseBiome.treeDensity) continue;

      const relX = x - treeX;
      const relZ = z - treeZ;

      for (let i = 0; i < tree.voxels.length; i++) {
        const v = tree.voxels[i];
        if (v.dx === relX && v.dz === relZ) {
          const wy = baseH + v.dy;
          if (wy > localHeight - 6 && wy <= localHeight + 18 && wy > highestY) {
            highestY = wy;
          }
        }
      }
    }
  }

  return highestY;
}

export const CHUNK_SIZE = 64;
export const MIN_WORLD_Y = -878; // BEDROCK_LEVEL_Y (-358) - 520 (Inferno Y = -1 .. -520)
export const MAX_WORLD_Y = 364;
export const CHUNK_HEIGHT = 1243; // -878 to +364 inclusive (1243 blocks)
export const SEA_LEVEL_Y = 0;
export const MIN_NATURAL_Y = -310;
export const MAX_NATURAL_Y = 310;
export const BEDROCK_LEVEL_Y = -358;

/**
 * Retorna a coordenada Y interna correspondente à camada mais inferior do mundo
 * (bloco de pedra indestrutível / bedrock), que é lida como Y = 0.
 */
export function getBedrockZeroInternalY(): number {
  const genConfig = getWorldGenerationConfig();
  if (genConfig.isFlatMode && genConfig.superflatConfig.hasBedrockFloor) {
    const flat = genConfig.superflatConfig;
    const surfThick = Math.max(1, flat.surfaceThickness);
    const subThick = Math.max(0, flat.subsoilThickness);
    const deepThick = Math.max(1, flat.deepThickness);
    return flat.surfaceY - (surfThick + subThick + deepThick);
  }
  return BEDROCK_LEVEL_Y;
}

/**
 * Converte a coordenada Y interna do motor para a leitura positiva do eixo Y,
 * onde a última camada inferior do mundo (pedra indestrutível / bedrock) é Y = 0
 * e os blocos acima sobem crescentemente (Y = 1, 2, 3...).
 */
export function toDisplayY(internalY: number): number {
  return internalY - getBedrockZeroInternalY();
}

/**
 * Converte uma coordenada Y lida/informada pelo usuário (com Y = 0 na camada de bedrock)
 * de volta para a coordenada Y interna do motor.
 */
export function fromDisplayY(displayY: number): number {
  return displayY + getBedrockZeroInternalY();
}

export interface WorldEnvironmentQuery {
  latitude: number;
  baseTemperature: number;
  finalTemperature: number;
  temperatureZone: TemperatureZoneName;
  humidity: number;
  precipitation: number;
  oceanInfluence: number;
  rainfallShadow: number;
  elevation: number;
  terrainType: string;
  ecosystem: string;
  biome: string;
  biomeDisplayName?: string;
  surfaceBlock: string;
  subsurfaceBlock: string;
  deepTerrainBlock: string;
  vegetationDensity: number;
  treeDensity: number;
  snowProbability: number;
}

/**
 * Converts normalized elevation to authoritative world voxel height (-310 to +310).
 * Sea level is strictly at Y = 0.
 */
export function elevationToWorldY(elev: number): number {
  if (elev < SEA_LEVEL_NORMALIZED) {
    // Ocean floor: y from -1 to -310
    return Math.round(((elev - SEA_LEVEL_NORMALIZED) / 0.33) * 310);
  }
  // Land terrain: y from 0 to +310
  return Math.round(((elev - SEA_LEVEL_NORMALIZED) / 0.63) * 310);
}

export interface TerrainColumn {
  surfaceY: number;
  surfaceBlock: number;
  subsurfaceBlock: number;
  rockBlock: number;
  flora: number;
}

/**
 * Returns the exact terrain surface height at global coordinates (x, z).
 * Supports optional precomputed physical height and slope.
 */
function applySuperflatBiomeOverrides(biome: BiomeState): BiomeState {
  const genConfig = getWorldGenerationConfig();
  if (!genConfig.isFlatMode) return biome;
  const flat = genConfig.superflatConfig;
  return {
    ...biome,
    surfaceBlock: flat.surfaceBlock || 'sc:grass_block',
    subsurfaceBlock: flat.subsoilBlock || 'sc:dirt',
    deepBlock: flat.deepBlock || 'sc:stone',
    treeDensity: flat.generateTrees ? biome.treeDensity : 0,
    vegetationDensity: flat.generateVegetation ? biome.vegetationDensity : 0,
    snowProbability: 0,
  };
}

export function getTerrainHeight(
  x: number,
  z: number,
  season: Season = 'summer',
  precomputedHeight?: number,
  precomputedSlope?: number,
  precomputedGeo?: GlobalGeography
): { height: number; climate: ClimateState; biome: BiomeState; geo: GlobalGeography } {
  if (precomputedHeight === undefined && precomputedSlope === undefined && precomputedGeo === undefined) {
    const ix = Math.round(x);
    const iz = Math.round(z);
    const persistedCol = WorldPersistenceManager.getPersistedColumnAt(ix, iz);

    const intKey = ((ix & 0xffff) << 16) | (iz & 0xffff);
    const cache = terrainColumnIntCaches[SEASON_INDEX[season] ?? 0];
    const cached = cache.get(intKey);
    if (cached !== undefined && (!persistedCol || cached.height === persistedCol.surfaceY)) {
      return cached;
    }

    if (IS_MAIN_THREAD && season === 'summer') PerformanceProfiler.incProcHeightCalls();
    const geo = getGlobalGeography(ix, iz);
    const rawHeight = persistedCol ? persistedCol.surfaceY : calculatePhysicalTerrainHeight(ix, iz, geo);
    const height = Math.round(rawHeight);
    const climate = getGlobalClimate(ix, iz, season, height, undefined, geo);
    const biome = applySuperflatBiomeOverrides(classifyBiome(climate, height));
    const result = { height, climate, biome, geo };
    if (cache.size > 32768) {
      const iter = cache.keys();
      for (let i = 0; i < 8192; i++) {
        const k = iter.next().value;
        if (k !== undefined) cache.delete(k);
        else break;
      }
    }
    cache.set(intKey, result);
    return result;
  }

  const persistedCol = precomputedHeight === undefined ? WorldPersistenceManager.getPersistedColumnAt(x, z) : null;
  const geo = precomputedGeo ?? getGlobalGeography(x, z);
  const rawHeight =
    precomputedHeight !== undefined
      ? precomputedHeight
      : persistedCol
      ? persistedCol.surfaceY
      : calculatePhysicalTerrainHeight(x, z, geo);
  const height = Math.round(rawHeight);
  const climate = getGlobalClimate(x, z, season, height, precomputedSlope, geo);
  const biome = applySuperflatBiomeOverrides(classifyBiome(climate, height));
  return { height, climate, biome, geo };
}

/**
 * Main procedural block evaluation function returning stable block identifier for full 3D terrain.
 */
export function getProceduralBlock(x: number, y: number, z: number, season: Season = 'summer'): string {
  if (IS_MAIN_THREAD) PerformanceProfiler.incProcBlockCalls();
  if (Math.abs(x) > 5120 || Math.abs(z) > 5120 || y < MIN_WORLD_Y || y > MAX_WORLD_Y) {
    return 'sc:air'; // Void outside world boundaries
  }

  const bedrockY = getBedrockZeroInternalY();

  // 1. Camada divisória indestrutível (Display Y = 0), exclusiva do mundo superior
  if (y === bedrockY) {
    return 'sc:bedrock';
  }

  // 1.5. Região Subterrânea Colossal do Inferno (Display Y = -1 até Y = -520)
  if (y < bedrockY) {
    const displayY = y - bedrockY;
    const infBlockId = evaluateInfernoVoxel(Math.floor(x), displayY, Math.floor(z));
    if (infBlockId <= 0) return 'sc:air';
    return BLOCK_DEFS[infBlockId]?.identifier || 'sc:air';
  }

  const genConfig = getWorldGenerationConfig();

  // 1.8. Colossal Overworld Kingdoms (10 Biome Capitals + Regional Citadels)
  if (!genConfig.isFlatMode) {
    const kBlockId = getKingdomBlockAt(x, y, z);
    if (kBlockId >= 0) {
      if (kBlockId === 0) return 'sc:air';
      return BLOCK_DEFS[kBlockId]?.identifier || 'sc:air';
    }
  }

  const persistedCol = WorldPersistenceManager.getPersistedColumnAt(x, z);
  const { height, climate, biome, geo } = getTerrainHeight(x, z, season);

  if (genConfig.isFlatMode) {
    const flat = genConfig.superflatConfig;
    if (y > height) {
      if (flat.generateWater && y <= SEA_LEVEL_Y) {
        if (climate.temperature <= 0.26 && y === SEA_LEVEL_Y) {
          return 'sc:ice';
        }
        return 'sc:water';
      }
      if (flat.generateTrees && y <= height + 18) {
        const treeBlock = getProceduralTreeVoxelAt(x, y, z, height, biome, season);
        if (treeBlock) return treeBlock;
      }
      const rSettings = EngineRuntimeBridge.getRenderSettings();
      const allowGroundFlora = flat.generateVegetation && rSettings.vegetationEnabled && rSettings.grassDensity > 0;
      if (allowGroundFlora && y >= height + 1 && y <= height + 5) {
        if (persistedCol) {
          if (y === height + 1) {
            return persistedCol.floraBlock > 0
              ? BLOCK_DEFS[persistedCol.floraBlock]?.identifier || 'sc:air'
              : 'sc:air';
          }
          return 'sc:air';
        }
        const flora = getGroundFloraAt(x, height, z, biome.surfaceBlock, biome);
        if (flora) {
          if (y === height + 1) return flora;
          if (flora === 'sc:bamboo' && y <= height + getBambooStalkHeight(x, z)) return flora;
        }
      }
      return 'sc:air';
    }

    if (flat.generateCaves) {
      const caveBlockId = evaluateCaveAtPoint(x, y, z, height, climate.temperature, climate.humidity, geo);
      if (caveBlockId !== null) {
        if (caveBlockId === 0) return 'sc:air';
        const def = BLOCK_DEFS[caveBlockId];
        if (def) return def.identifier;
      }
    }

    const surfThick = Math.max(1, flat.surfaceThickness);
    const subThick = Math.max(0, flat.subsoilThickness);
    const deepThick = Math.max(1, flat.deepThickness);
    const depthFromSurface = height - y;

    if (depthFromSurface < surfThick) {
      if (persistedCol && persistedCol.surfaceBlock > 0) {
        return BLOCK_DEFS[persistedCol.surfaceBlock]?.identifier || flat.surfaceBlock || 'sc:grass_block';
      }
      return flat.surfaceBlock || 'sc:grass_block';
    }
    if (depthFromSurface < surfThick + subThick) {
      if (persistedCol && persistedCol.subsurfaceBlock > 0) {
        return BLOCK_DEFS[persistedCol.subsurfaceBlock]?.identifier || flat.subsoilBlock || 'sc:dirt';
      }
      return flat.subsoilBlock || 'sc:dirt';
    }
    if (flat.hasBedrockFloor && depthFromSurface >= surfThick + subThick + deepThick) {
      return 'sc:bedrock';
    }
    if (persistedCol && persistedCol.subsoilBlock > 0) {
      return BLOCK_DEFS[persistedCol.subsoilBlock]?.identifier || flat.deepBlock || 'sc:stone';
    }
    return flat.deepBlock || 'sc:stone';
  }

  // 2. Above terrain surface
  if (y > height) {
    if (y <= SEA_LEVEL_Y) {
      // Ocean / river / lake water: only the top surface layer (y === SEA_LEVEL_Y, 1 block thick) freezes into ice!
      if ((climate.eligibleForSurfaceIce || climate.temperature <= 0.26 || climate.temperatureCelsius <= -20) && y === SEA_LEVEL_Y) {
        return 'sc:ice';
      }
      return 'sc:water';
    }
    if (y <= height + 18) {
      if (IS_MAIN_THREAD) PerformanceProfiler.incProcTreeCalls();
      const treeBlock = getProceduralTreeVoxelAt(x, y, z, height, biome, season);
      if (treeBlock) return treeBlock;
    }
    if (y === height + 1 && hasCascadeWaterfallAt(x, z, height, climate.slope, geo, climate.humidity)) {
      const surfaceCarvedOpen = isSurfaceCarvedByCave(x, height, z, climate.temperature, climate.humidity, geo);
      if (!surfaceCarvedOpen) {
        return 'sc:water';
      }
    }
    if (y >= height + 1 && y <= height + 5) {
      const rSettings = EngineRuntimeBridge.getRenderSettings();
      if (rSettings.vegetationEnabled && rSettings.grassDensity > 0) {
        const effectiveSurfBlock =
          height === SEA_LEVEL_Y && (geo.isBeach || geo.isOcean)
            ? resolveCoastalShoreSubstrate(x, z, geo.riverInfluence).surfaceBlock
            : biome.surfaceBlock;
        const candidateFlora = persistedCol
          ? persistedCol.floraBlock > 0
            ? BLOCK_DEFS[persistedCol.floraBlock]?.identifier || null
            : null
          : getGroundFloraAt(x, height, z, effectiveSurfBlock, biome);
        if (candidateFlora && candidateFlora !== 'sc:air') {
          if (y === height + 1 || (candidateFlora === 'sc:bamboo' && y <= height + getBambooStalkHeight(x, z))) {
            if (IS_MAIN_THREAD) PerformanceProfiler.incProcCaveCalls();
            const surfaceCarvedOpen = isSurfaceCarvedByCave(x, height, z, climate.temperature, climate.humidity, geo);
            if (!surfaceCarvedOpen) {
              return candidateFlora;
            }
          }
        }
      }
    }
    return 'sc:air';
  }

  // 2.5 Subterranean Geological System (Chambers, Galleries, Shafts, Fissures, Aquifers & Linings)
  if (IS_MAIN_THREAD) PerformanceProfiler.incProcCaveCalls();
  const caveBlockId = evaluateCaveAtPoint(x, y, z, height, climate.temperature, climate.humidity, geo);
  if (caveBlockId !== null) {
    if (caveBlockId === 0) return 'sc:air';
    const def = BLOCK_DEFS[caveBlockId];
    if (def) return def.identifier;
  }

  // 3. Camada superficial (1 bloco na superfície: y === height)
  if (y === height) {
    if (persistedCol && persistedCol.surfaceBlock > 0) {
      return BLOCK_DEFS[persistedCol.surfaceBlock]?.identifier || biome.surfaceBlock;
    }
    if (height < SEA_LEVEL_Y) {
      return resolveSubmergedStratigraphy(
        x,
        z,
        height,
        climate.slope,
        geo.isOcean,
        geo.riverInfluence,
        geo.lakeInfluence
      ).surfaceBlock;
    }
    if (height === SEA_LEVEL_Y && (geo.isBeach || geo.isOcean)) {
      return resolveCoastalShoreSubstrate(x, z, geo.riverInfluence).surfaceBlock;
    }
    // Encostas muito íngremes expõem rocha
    if (climate.slope > 0.52) {
      return 'sc:stone';
    }
    // Neve em regiões extremamente frias, muito frias com umidade ou cumes alpinos
    if (climate.eligibleForSnow || (biome.snowProbability > 0.50 && climate.temperature <= 0.26)) {
      return 'sc:snow_block';
    }
    return biome.surfaceBlock;
  }

  // 4. Camada de Solo (exatamente 4 blocos de solo: y >= height - 4)
  if (y >= height - 4) {
    if (persistedCol && persistedCol.subsurfaceBlock > 0) {
      return BLOCK_DEFS[persistedCol.subsurfaceBlock]?.identifier || biome.subsurfaceBlock;
    }
    if (climate.slope > 0.52) {
      return 'sc:stone';
    }
    if (height < SEA_LEVEL_Y) {
      return resolveSubmergedStratigraphy(
        x,
        z,
        height,
        climate.slope,
        geo.isOcean,
        geo.riverInfluence,
        geo.lakeInfluence
      ).subsurfaceBlock;
    }
    if (height === SEA_LEVEL_Y && (geo.isBeach || geo.isOcean)) {
      return resolveCoastalShoreSubstrate(x, z, geo.riverInfluence).subsurfaceBlock;
    }
    return biome.subsurfaceBlock;
  }

  // 5. Camada de Subsolo (subsolo geológico característico do bioma: y >= height - 16)
  if (y >= height - 16) {
    if (persistedCol && persistedCol.subsoilBlock > 0) {
      return BLOCK_DEFS[persistedCol.subsoilBlock]?.identifier || biome.deepBlock;
    }
    if (height < SEA_LEVEL_Y) {
      return resolveSubmergedStratigraphy(
        x,
        z,
        height,
        climate.slope,
        geo.isOcean,
        geo.riverInfluence,
        geo.lakeInfluence
      ).subsoilBlock;
    }
    if (height === SEA_LEVEL_Y && (geo.isBeach || geo.isOcean)) {
      return resolveCoastalShoreSubstrate(x, z, geo.riverInfluence).subsoilBlock;
    }
    return biome.deepBlock;
  }

  // 6. Rocha da crosta profunda (abaixo do subsolo até a rocha-mãe / bedrock)
  if (persistedCol && persistedCol.rockBlock > 0) {
    return BLOCK_DEFS[persistedCol.rockBlock]?.identifier || 'sc:stone';
  }
  if (height < -20 && geo.isOcean) {
    return resolveSubmergedStratigraphy(
      x,
      z,
      height,
      climate.slope,
      geo.isOcean,
      geo.riverInfluence,
      geo.lakeInfluence
    ).rockBlock;
  }
  const isArid = biome.family === 'Hot Desert' || biome.family === 'Tropical Savanna / Cerrado';
  const isRedArid = biome.biome.includes('red');
  return getGeologicalRock(x, y, z, isArid, isRedArid);
}

/**
 * Fast-path check equivalent to `getProceduralBlock(x, height + 1, z, season) === 'sc:air'`,
 * reusing already-computed terrain column data to avoid duplicate height/cave evaluations.
 */
export function isProceduralAboveSurfaceAir(
  x: number,
  height: number,
  z: number,
  biome: BiomeState,
  climate: ClimateState,
  geo: GlobalGeography,
  season: Season = 'summer',
  skipSurfaceCaveCheck: boolean = false
): boolean {
  const y = height + 1;
  if (Math.abs(x) > 5120 || Math.abs(z) > 5120 || y < MIN_WORLD_Y || y > MAX_WORLD_Y) {
    return true;
  }

  const bedrockY = getBedrockZeroInternalY();
  if (y === bedrockY || y < bedrockY) {
    return false;
  }

  const genConfig = getWorldGenerationConfig();
  if (!genConfig.isFlatMode) {
    const kBlockId = getKingdomBlockAt(x, y, z);
    if (kBlockId >= 0) {
      return kBlockId === 0;
    }
  }

  const persistedCol = WorldPersistenceManager.getPersistedColumnAt(x, z);

  if (genConfig.isFlatMode) {
    const flat = genConfig.superflatConfig;
    const rSettings = EngineRuntimeBridge.getRenderSettings();
    const allowGroundFlora = flat.generateVegetation && rSettings.vegetationEnabled && rSettings.grassDensity > 0;
    if (flat.generateWater && y <= SEA_LEVEL_Y) return false;
    if (flat.generateTrees && y <= height + 18) {
      if (getProceduralTreeVoxelAt(x, y, z, height, biome, season)) return false;
    }
    if (allowGroundFlora) {
      if (persistedCol) {
        return persistedCol.floraBlock <= 0;
      }
      if (getGroundFloraAt(x, height, z, biome.surfaceBlock, biome)) return false;
    }
    return true;
  }

  if (y <= SEA_LEVEL_Y) {
    return false;
  }
  if (hasCascadeWaterfallAt(x, z, height, climate.slope, geo, climate.humidity)) {
    return false;
  }
  if (y <= height + 18) {
    if (getProceduralTreeVoxelAt(x, y, z, height, biome, season)) {
      return false;
    }
  }
  const rSettings = EngineRuntimeBridge.getRenderSettings();
  if (rSettings.vegetationEnabled && rSettings.grassDensity > 0) {
    const candidateFlora = persistedCol
      ? persistedCol.floraBlock > 0
        ? BLOCK_DEFS[persistedCol.floraBlock]?.identifier || null
        : null
      : getGroundFloraAt(x, height, z, biome.surfaceBlock, biome);
    if (candidateFlora && candidateFlora !== 'sc:air') {
      if (skipSurfaceCaveCheck) return false;
      if (!isSurfaceCarvedByCave(x, height, z, climate.temperature, climate.humidity, geo)) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Returns the numeric block type for internal voxel buffers.
 */
export function getProceduralBlockType(x: number, y: number, z: number, season: Season = 'summer'): number {
  const genConfig = getWorldGenerationConfig();
  if (!genConfig.isFlatMode && y > getBedrockZeroInternalY()) {
    const kBlockId = getKingdomBlockAt(x, y, z);
    if (kBlockId >= 0) {
      return kBlockId;
    }
  }
  return getBlockId(getProceduralBlock(x, y, z, season));
}

/**
 * Public comprehensive query function for any global coordinate.
 * Returns all 18+ environmental parameters specified in the requirements.
 */
export function queryWorldEnvironment(x: number, z: number, y?: number, season: Season = 'summer'): WorldEnvironmentQuery {
  const { height, climate, biome } = getTerrainHeight(x, z, season);
  const evalY = y !== undefined ? y : height;

  const isArid = biome.family === 'Hot Desert' || biome.family === 'Semi-Arid / Steppe';
  const isRedArid = biome.biome.includes('red');
  const deepBlock = getGeologicalRock(x, evalY - 5, z, isArid, isRedArid);

  return {
    latitude: Number(climate.latitude.toFixed(3)),
    baseTemperature: Number(climate.baseTemperature.toFixed(3)),
    finalTemperature: Number(climate.temperature.toFixed(3)),
    temperatureZone: climate.temperatureZone,
    humidity: Number(climate.humidity.toFixed(3)),
    precipitation: Number(climate.precipitation.toFixed(3)),
    oceanInfluence: Number(climate.oceanInfluence.toFixed(3)),
    rainfallShadow: Number(climate.rainfallShadow.toFixed(3)),
    elevation: Number(climate.elevation.toFixed(3)),
    terrainType: biome.terrainType,
    ecosystem: biome.family,
    biome: biome.biome,
    biomeDisplayName: biome.displayName ?? biome.biome,
    surfaceBlock: getBlock(biome.surfaceBlock)?.identifier || biome.surfaceBlock,
    subsurfaceBlock: getBlock(biome.subsurfaceBlock)?.identifier || biome.subsurfaceBlock,
    deepTerrainBlock: getBlock(deepBlock)?.identifier || deepBlock,
    vegetationDensity: Number(biome.vegetationDensity.toFixed(3)),
    treeDensity: Number(biome.treeDensity.toFixed(3)),
    snowProbability: Number(biome.snowProbability.toFixed(3)),
  };
}

export interface VerticalScaleDiagnostics {
  minTerrainHeight: number;
  maxTerrainHeight: number;
  averageHeight: number;
  minOceanDepth: number;
  maxMountainElevation: number;
  bands: Record<string, number>;
}

/**
 * Diagnostic method to validate the vertical scale across the world.
 * Reports min, max, average, ocean depth, mountain elevation and distribution.
 */
export function getVerticalScaleDiagnostics(samples: number = 2000): VerticalScaleDiagnostics {
  let minH = Infinity;
  let maxH = -Infinity;
  let sumH = 0;
  let minOcean = 0;
  let maxMountain = 0;

  const bands: Record<string, number> = {
    deepOcean: 0,
    shelfOcean: 0,
    shallowOcean: 0,
    lowlands: 0,
    plains: 0,
    hills: 0,
    highlands: 0,
    mountains: 0,
    highMountains: 0,
  };

  for (let i = 0; i < samples; i++) {
    const x = ((i * 1337) % 9600) - 4800;
    const z = (((i * 7919) + 500) % 9600) - 4800;
    const { height } = getTerrainHeight(x, z);

    if (height < minH) minH = height;
    if (height > maxH) maxH = height;
    sumH += height;

    if (height < 0) {
      if (height < minOcean) minOcean = height;
      if (height < -180) bands.deepOcean++;
      else if (height < -40) bands.shelfOcean++;
      else bands.shallowOcean++;
    } else {
      if (height > maxMountain) maxMountain = height;
      if (height < 30) bands.lowlands++;
      else if (height < 80) bands.plains++;
      else if (height < 140) bands.hills++;
      else if (height < 200) bands.highlands++;
      else if (height < 260) bands.mountains++;
      else bands.highMountains++;
    }
  }

  return {
    minTerrainHeight: minH,
    maxTerrainHeight: maxH,
    averageHeight: sumH / samples,
    minOceanDepth: minOcean,
    maxMountainElevation: maxMountain,
    bands,
  };
}
