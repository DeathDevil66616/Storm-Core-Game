import { ClimateState, SEA_LEVEL_NORMALIZED } from './climate';
import { BLOCKS } from './BlockRegistry';
import { FastNoise2D } from './noise';
import { registerSeedChangeListener, deriveSeed, getActiveDetailSeed } from './seed';
import { sampleGroveDensityFactor } from './vegetation';
import {
  BiomeDefinition,
  BiomeFamily,
  selectBestBiome,
  TerrainContext,
  BIOME_DEFINITIONS,
  getBiomeById,
  EcologicalRange,
  SoilProfile,
  VegetationProfile,
  evaluateBiomeCompatibility,
} from './biomeDefinitions';
import {
  getKingdomBiomeOverride,
  isInsideKingdomClearZone,
  sampleKingdomFieldAt,
  sampleDesertOasisInfluence,
  sampleValdemoraCenoteInfluence,
} from './OverworldKingdoms';

export type {
  BiomeDefinition,
  BiomeFamily,
  TerrainContext,
  EcologicalRange,
  SoilProfile,
  VegetationProfile,
};
export { BIOME_DEFINITIONS, evaluateBiomeCompatibility, selectBestBiome };

const redDesertNoise = new FastNoise2D(3001);
const soilPatchNoise = new FastNoise2D(3002);

registerSeedChangeListener(() => {
  const detailSeed = getActiveDetailSeed();
  redDesertNoise.reseed(deriveSeed(detailSeed, 30));
  soilPatchNoise.reseed(deriveSeed(detailSeed, 31));
});

export interface EcologicalVariables {
  treeDensity: number;
  groundVegetationDensity: number;
  shrubDensity: number;
  grassDensity: number;
  wetness: number;
  canopyPotential: number;
  coldStress: number;
  aridity: number;
}

export interface BiomeState {
  family: BiomeFamily;
  biome: string;
  displayName?: string;
  climate: ClimateState;
  surfaceBlock: string;
  subsurfaceBlock: string;
  deepBlock: string;
  vegetationDensity: number; // alias for groundVegetationDensity
  treeDensity: number;
  snowProbability: number;
  terrainType: string;
  ecovars: EcologicalVariables;
  definition?: BiomeDefinition;
  compatibilityScore?: number;
}

/**
 * Calculates continuous snow probability based on:
 * - Current seasonal/altitude temperature (must be at or below freezing threshold <= 0.26)
 * - Atmospheric moisture and precipitation
 * - Northern cooling gradient + high-altitude alpine peaks + regional snowAffinity
 *
 * Warm and tropical lowlands never accumulate snow.
 */
export function calculateSnowProbability(
  temperature: number,
  precipitation: number,
  elevation: number,
  latitude: number,
  baseTemperature?: number,
  snowAffinity: number = 0
): number {
  const FREEZING_TEMP = 0.26;
  if (temperature > FREEZING_TEMP) {
    return 0.0;
  }

  // Warm/hot lowlands never accumulate snow; high alpine summits can cool below freezing
  if (baseTemperature !== undefined && baseTemperature >= 0.42 && elevation < 0.45) {
    return 0.0;
  }
  if (baseTemperature !== undefined && baseTemperature >= 0.65) {
    return 0.0;
  }
  if (latitude > 0.35 && elevation < 0.55) {
    return 0.0;
  }

  const freezeIntensity = (FREEZING_TEMP - temperature) / FREEZING_TEMP;
  const moistureFactor = Math.min(1.0, Math.max(0.18, precipitation / 0.30));

  // North hemisphere (-1.0..-0.15) & high-altitude alpine ranges naturally retain snow
  const northBonus = latitude < -0.15 ? Math.min(0.40, (-latitude - 0.15) * 0.55) : 0.0;
  const alpineBonus = elevation > 0.42 ? Math.min(0.38, (elevation - 0.42) * 0.85) : 0.0;
  const affinityBonus = Math.max(0, Math.min(0.22, snowAffinity * 0.22));

  const rawSnowProb = freezeIntensity * (0.56 * moistureFactor + northBonus + alpineBonus + affinityBonus);
  return Math.max(0.0, Math.min(1.0, rawSnowProb));
}

/**
 * Interpolates a continuous variable within an ecological range based on an environmental driver.
 */
function interpolateEcoVar(range: EcologicalRange, driver: number): number {
  const t = Math.max(0.0, Math.min(1.0, driver));
  return range.min + (range.max - range.min) * t;
}

const reusableTerrainContext: TerrainContext = {
  physicalHeight: 0,
  slope: 0,
  elevation: 0,
  isWater: false,
  isShoreline: false,
  isWetlandPotential: false,
  mountainInfluence: 0,
  valleyInfluence: 0,
  patchSample: 0,
  redDesertSample: 0,
};

/**
 * Authoritative Ecological and Biome Classification System.
 *
 * Implements the continuous ecological sequence:
 * CONTINENT -> TERRAIN -> CLIMATE -> HYDROLOGY -> ECOLOGICAL COMPATIBILITY -> BIOME MATCH -> SOIL & VEGETATION
 */
export function classifyBiome(climate: ClimateState, worldY: number): BiomeState {
  const isWater = worldY <= 0 && climate.elevation <= SEA_LEVEL_NORMALIZED + 0.02;
  const isShoreline = !isWater && Math.abs(worldY) <= 3 && climate.inlandDistance < 0.045;

  reusableTerrainContext.physicalHeight = worldY;
  reusableTerrainContext.slope = climate.slope;
  reusableTerrainContext.elevation = climate.elevation;
  reusableTerrainContext.isWater = isWater;
  reusableTerrainContext.isShoreline = isShoreline;
  reusableTerrainContext.isWetlandPotential = climate.isWetlandPotential;
  reusableTerrainContext.mountainInfluence = climate.mountainInfluence;
  reusableTerrainContext.valleyInfluence = climate.valleyInfluence;

  let { definition, score } = selectBestBiome(climate, reusableTerrainContext);

  const kx = climate.worldX;
  const kz = climate.worldZ;
  if (kx !== undefined && kz !== undefined) {
    const kingdomBiomeId = getKingdomBiomeOverride(kx, kz);
    if (kingdomBiomeId) {
      const overrideDef = getBiomeById(kingdomBiomeId);
      if (overrideDef) {
        definition = overrideDef;
        score = 1.0;
      }
    }
  }

  const kf = kx !== undefined && kz !== undefined ? sampleKingdomFieldAt(kx, kz) : null;
  const oasisInf =
    kx !== undefined && kz !== undefined && kf && kf.oasisAffinity > 0.25
      ? sampleDesertOasisInfluence(kx, kz, kf.oasisAffinity)
      : 0;
  const cenoteInf =
    kx !== undefined && kz !== undefined && kf && (kf.weights.valdemora || 0) > 0.24
      ? sampleValdemoraCenoteInfluence(kx, kz, kf.weights.valdemora)
      : 0;

  // Calculate snow probability with regional snowAffinity and alpine altitude support
  const isColdKingdom =
    definition.id === 'taiga' || definition.id === 'tundra' || definition.id === 'alpine';
  const baseSnowProb = calculateSnowProbability(
    climate.temperature,
    climate.precipitation,
    climate.elevation,
    climate.latitude,
    climate.baseTemperature,
    kf?.snowAffinity ?? 0
  );
  let snowProbability =
    isColdKingdom && climate.temperature <= 0.28
      ? Math.max(0.58, baseSnowProb)
      : baseSnowProb;

  const inClearZone =
    kx !== undefined && kz !== undefined && isInsideKingdomClearZone(kx, kz);

  let forestMult = kf ? kf.forestDensityMult : 1.0;
  if (kf) {
    const westW = kf.weights.westhaven || 0;
    if (westW > 0.25) {
      // Westhaven: open sunlit prairies inland, lush riparian tree belts hugging rivers & streams
      const rInf = climate.riverInfluence ?? 0;
      const riparianBoost =
        rInf > 0.18
          ? 1.0 + Math.min(1.65, (rInf - 0.18) * 3.1)
          : 0.42;
      forestMult *= 1.0 - westW + westW * riparianBoost;
    }
    const zlatW = kf.weights.zlatogor || 0;
    if (zlatW > 0.25) {
      // Zlatogor: dense taiga inside sheltered valleys & lowlands, sparse trees on exposed freezing ridges
      const vInf = climate.valleyInfluence ?? 0;
      const shelterMult =
        vInf > 0.20 || worldY < 28
          ? 1.24
          : climate.slope > 0.22
          ? 0.45
          : 0.85;
      forestMult *= 1.0 - zlatW + zlatW * shelterMult;
    }
  }

  const rawTreeDensity = interpolateEcoVar(definition.vegetation.treeDensity, climate.waterAvailability);
  const groveClusterMult = kx !== undefined && kz !== undefined ? sampleGroveDensityFactor(kx, kz) : 1.0;

  // Continuous ecological variables derived from environmental drivers + regional kingdom density + seeded grove clustering
  const ecovars: EcologicalVariables = {
    treeDensity: inClearZone ? 0 : Math.max(0, Math.min(0.95, rawTreeDensity * forestMult * groveClusterMult)),
    groundVegetationDensity: inClearZone ? 0 : interpolateEcoVar(definition.vegetation.groundVegetationDensity, climate.humidity),
    shrubDensity: inClearZone ? 0 : interpolateEcoVar(definition.vegetation.shrubDensity, 1.0 - climate.waterAvailability * 0.5),
    grassDensity: inClearZone ? 0 : interpolateEcoVar(definition.vegetation.grassDensity, climate.precipitation),
    wetness: climate.waterAvailability,
    canopyPotential: inClearZone ? 0 : (definition.vegetation.canopyPotential ?? 0.5),
    coldStress: climate.coldStress,
    aridity: climate.aridity,
  };

  let surfaceBlock = definition.soil.surfaceBlock;
  let subsurfaceBlock = definition.soil.subsurfaceBlock;
  let deepBlock = definition.soil.deepBlock ?? BLOCKS.STONE;

  // Valdemora karst cenote rim & fertile limestone fringe
  if (cenoteInf > 0.08 && worldY >= 0 && !isWater) {
    surfaceBlock = cenoteInf > 0.34 ? 'sc:limestone' : 'sc:mossy_soil';
    subsurfaceBlock = 'sc:limestone';
    deepBlock = 'sc:limestone';
    snowProbability = 0;
    ecovars.treeDensity = Math.max(ecovars.treeDensity, 0.34 * Math.min(1.0, cenoteInf * 1.6));
    ecovars.groundVegetationDensity = Math.max(ecovars.groundVegetationDensity, 0.65 * cenoteInf);
    ecovars.wetness = Math.max(ecovars.wetness, 0.82 * cenoteInf);
  } else if (definition.id === 'desert' && oasisInf > 0.10 && worldY >= 0 && !isWater) {
    // Natural desert oasis fertile ring (Dar al-Nur & Valdemora oases)
    surfaceBlock = BLOCKS.GRASS;
    subsurfaceBlock = 'sc:loam';
    snowProbability = 0;
    ecovars.treeDensity = Math.max(ecovars.treeDensity, 0.36 * Math.min(1.0, oasisInf * 1.45));
    ecovars.groundVegetationDensity = Math.max(ecovars.groundVegetationDensity, 0.58 * oasisInf);
    ecovars.wetness = Math.max(ecovars.wetness, 0.85 * oasisInf);
  } else if (kf && !inClearZone) {
    const dom = kf.dominantId;
    const isGrassSurfaceBiome = definition.id !== 'desert' && definition.id !== 'tundra';

    // Regional soil & subsoil specialization (using strictly existing blocks)
    if (dom === 'fjellheim' || dom === 'zlatogor') {
      if (climate.temperature <= 0.28 || worldY >= 48) {
        subsurfaceBlock = dom === 'zlatogor' ? 'sc:permafrost' : 'sc:tundra_soil';
        deepBlock = 'sc:alpine_soil';
        if (isGrassSurfaceBiome && worldY >= 36 && climate.slope > 0.22) {
          surfaceBlock = 'sc:alpine_soil';
        }
      } else {
        subsurfaceBlock = 'sc:loam';
      }
    } else if (dom === 'ravenshire' || dom === 'montclair' || dom === 'bellacorte') {
      if (climate.valleyInfluence > 0.32 && (dom === 'ravenshire' || dom === 'montclair')) {
        subsurfaceBlock = 'sc:rich_soil';
      } else if (dom === 'bellacorte' && climate.humidity < 0.45) {
        subsurfaceBlock = 'sc:dry_soil';
      } else {
        subsurfaceBlock = 'sc:loam';
      }
      if (dom === 'ravenshire' || dom === 'bellacorte') {
        deepBlock = 'sc:limestone';
      }
    } else if (dom === 'eisenwald') {
      subsurfaceBlock = definition.id.includes('forest') ? 'sc:forest_soil' : 'sc:rich_soil';
    } else if (dom === 'westhaven') {
      subsurfaceBlock = climate.humidity < 0.38 ? 'sc:dry_soil' : 'sc:prairie_soil';
    } else if (dom === 'yunling' || dom === 'tsukishiro') {
      subsurfaceBlock = dom === 'tsukishiro' ? 'sc:forest_soil' : 'sc:rich_soil';
    } else if (dom === 'auriverde' || dom === 'suryagarh') {
      if (climate.isWetlandPotential || climate.waterAvailability > 0.62) {
        subsurfaceBlock = dom === 'suryagarh' ? 'sc:floodplain_soil' : 'sc:tropical_soil';
        deepBlock = 'sc:alluvial_sediment';
      } else {
        subsurfaceBlock = 'sc:tropical_soil';
      }
    } else if (dom === 'valdeoro' || dom === 'valdemora') {
      if (definition.id === 'desert' || climate.aridity > 0.68) {
        surfaceBlock = dom === 'valdemora' ? 'sc:red_sand' : 'sc:dune_sand';
        subsurfaceBlock = 'sc:red_sand';
        deepBlock = 'sc:red_sandstone';
      } else {
        subsurfaceBlock = dom === 'valdeoro' ? 'sc:dry_soil' : 'sc:savanna_soil';
      }
    } else if (dom === 'dar_al_nur' && definition.id === 'desert' && kx !== undefined && kz !== undefined) {
      const duneVar = redDesertNoise.noise2D(kx * 0.012, kz * 0.012);
      const saltVar = soilPatchNoise.noise2D(kx * 0.025, kz * 0.025);
      if (worldY <= 3 && saltVar > 0.62 && oasisInf <= 0.02) {
        surfaceBlock = 'sc:salt_crust';
        subsurfaceBlock = 'sc:sandstone';
      } else if (duneVar > 0.35) {
        surfaceBlock = 'sc:red_dune_sand';
        subsurfaceBlock = 'sc:red_sandstone';
      } else if (duneVar < -0.20) {
        surfaceBlock = 'sc:golden_sand';
        subsurfaceBlock = 'sc:sandstone';
      } else {
        surfaceBlock = 'sc:dune_sand';
        subsurfaceBlock = 'sc:sandstone';
      }
      deepBlock = 'sc:sandstone';
    }

    // Subtle mossy soil patches in humid forests (compatible with TerrainSurfaceSampler meadow check)
    if (
      isGrassSurfaceBiome &&
      definition.id !== 'savanna' &&
      kx !== undefined &&
      kz !== undefined &&
      climate.humidity > 0.66 &&
      (dom === 'auriverde' || dom === 'ravenshire' || dom === 'tsukishiro' || dom === 'yunling')
    ) {
      const mPatch = soilPatchNoise.noise2D(kx * 0.04, kz * 0.04);
      if (mPatch > 0.56) {
        surfaceBlock = 'sc:mossy_soil';
      }
    }
  }

  // Snow surface in high-altitude or northern freezing conditions
  if (snowProbability > 0.55 && worldY > 0 && !isWater) {
    surfaceBlock = BLOCKS.SNOW_BLOCK;
  }

  // Micro soil variance (patchy gravel/coarse dirt/alternate soils) - evaluated lazily only when needed
  if (
    definition.soil.alternateSurfaceBlock &&
    definition.id !== 'savanna' &&
    !(definition.id === 'desert' && oasisInf > 0.10) &&
    climate.worldX !== undefined &&
    climate.worldZ !== undefined
  ) {
    const patch = soilPatchNoise.noise2D(climate.worldX * 0.04, climate.worldZ * 0.04);
    if (patch > 0.45) {
      surfaceBlock = definition.soil.alternateSurfaceBlock;
      if (definition.soil.alternateSubsurfaceBlock) {
        subsurfaceBlock = definition.soil.alternateSubsurfaceBlock;
      }
    }
  }

  return {
    family: definition.family,
    biome: definition.id,
    displayName: definition.displayName ?? definition.name,
    climate,
    surfaceBlock,
    subsurfaceBlock,
    deepBlock,
    vegetationDensity: ecovars.groundVegetationDensity,
    treeDensity: ecovars.treeDensity,
    snowProbability,
    terrainType: definition.terrainType,
    ecovars,
    definition,
    compatibilityScore: score,
  };
}

/**
 * Resolves shoreline (height === SEA_LEVEL_Y) beach/estuary substrate using existing regional blocks,
 * reflecting volcanic coves in Tsukishiro, rocky gravel fjords in Fjellheim/Zlatogor, white sands in
 * Bellacorte/Auriverde/Valdemora, river silt in deltas, and golden desert sands in Dar al-Nur/Valdeoro.
 */
export function resolveCoastalShoreSubstrate(
  x: number,
  z: number,
  riverInfluence: number = 0
): { surfaceBlock: string; subsurfaceBlock: string; subsoilBlock: string } {
  const kf = sampleKingdomFieldAt(x, z);
  const patch = soilPatchNoise.noise2D(x * 0.035, z * 0.035);
  const dom = kf.dominantId;

  // Tropical & subtropical river estuaries carry rich alluvial silt & mud
  if (
    riverInfluence > 0.22 &&
    (dom === 'auriverde' || dom === 'suryagarh' || dom === 'ravenshire')
  ) {
    return {
      surfaceBlock: patch > 0.15 ? 'sc:river_silt' : 'sc:coastal_sand',
      subsurfaceBlock: 'sc:river_silt',
      subsoilBlock: 'sc:alluvial_sediment',
    };
  }

  if (dom === 'tsukishiro') {
    return {
      surfaceBlock: patch > 0.12 ? 'sc:volcanic_sand' : patch < -0.35 ? 'sc:beach_gravel' : 'sc:dark_sand',
      subsurfaceBlock: 'sc:dark_sand',
      subsoilBlock: 'sc:basalt',
    };
  }

  if (dom === 'fjellheim' || dom === 'zlatogor') {
    return {
      surfaceBlock: patch > -0.25 ? 'sc:beach_gravel' : 'sc:sand',
      subsurfaceBlock: 'sc:gravel',
      subsoilBlock: 'sc:granite',
    };
  }

  if (dom === 'bellacorte' || dom === 'auriverde' || dom === 'valdemora') {
    return {
      surfaceBlock: patch > 0.10 ? 'sc:white_sand' : 'sc:coastal_sand',
      subsurfaceBlock: 'sc:coastal_sand',
      subsoilBlock: dom === 'bellacorte' ? 'sc:limestone' : 'sc:sandstone',
    };
  }

  if (dom === 'dar_al_nur' || dom === 'valdeoro') {
    return {
      surfaceBlock: patch > 0.0 ? 'sc:golden_sand' : 'sc:coastal_sand',
      subsurfaceBlock: 'sc:sand',
      subsoilBlock: 'sc:sandstone',
    };
  }

  return {
    surfaceBlock: patch > 0.55 ? 'sc:beach_gravel' : 'sc:coastal_sand',
    subsurfaceBlock: 'sc:sand',
    subsoilBlock: 'sc:sandstone',
  };
}

