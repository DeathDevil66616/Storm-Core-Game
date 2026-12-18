import { BLOCKS } from './BlockRegistry';
import { BiomeDefinition, BiomeFamily, TerrainProfile } from './biomeDefinitions';

/**
 * Helper to construct a fully populated data-driven BiomeDefinition.
 */
function createBiome(config: {
  id: string;
  displayName: string;
  name?: string;
  family: BiomeFamily;
  terrainType: string;
  thermal: { min: number; max: number; optimal?: number; tolerance?: number };
  moisture: {
    precipMin: number;
    precipMax: number;
    precipOpt?: number;
    humidityMin: number;
    humidityMax: number;
    aridityMin: number;
    aridityMax: number;
    waterMin: number;
    waterMax: number;
  };
  terrain: Partial<TerrainProfile>;
  soil: {
    surface: string;
    subsurface: string;
    deep: string;
  };
  vegetation: {
    treeMin: number;
    treeMax: number;
    treeOpt?: number;
    groundMin: number;
    groundMax: number;
    shrubMin: number;
    shrubMax: number;
    grassMin: number;
    grassMax: number;
    flowerDensity?: number;
    canopyPotential?: number;
  };
  isWetland?: boolean;
  snowAffinity?: number;
  weight?: number;
  specialFeatures?: string[];
  fogColor?: {
    day: string;
    sunset: string;
    night: string;
    densityMultiplier?: number;
  };
}): BiomeDefinition {
  const defaultTerrain: TerrainProfile = {
    terrainAmplitude: 0.35,
    terrainRoughness: 0.40,
    terrainFrequency: 1.0,
    macroNoiseInfluence: 0.35,
    mediumNoiseInfluence: 0.35,
    detailNoiseInfluence: 0.25,
    mountainAffinity: 0.20,
    hillAffinity: 0.30,
    plateauAffinity: 0.20,
    valleyAffinity: 0.30,
    flatnessPreference: 0.60,
  };

  return {
    id: config.id,
    name: config.name ?? config.displayName,
    displayName: config.displayName,
    family: config.family,
    terrainType: config.terrainType,

    temperature: {
      min: config.thermal.min,
      max: config.thermal.max,
      optimal: config.thermal.optimal ?? (config.thermal.min + config.thermal.max) * 0.5,
      tolerance: config.thermal.tolerance ?? 0.06,
    },
    preferredTemperature: config.thermal.optimal ?? (config.thermal.min + config.thermal.max) * 0.5,
    geographicTemperature: {
      min: config.thermal.min - 0.05,
      max: config.thermal.max + 0.05,
      optimal: config.thermal.optimal,
      tolerance: (config.thermal.tolerance ?? 0.06) + 0.02,
    },

    terrainProfile: {
      ...defaultTerrain,
      ...config.terrain,
    },

    precipitation: {
      min: config.moisture.precipMin,
      max: config.moisture.precipMax,
      optimal: config.moisture.precipOpt ?? (config.moisture.precipMin + config.moisture.precipMax) * 0.5,
      tolerance: 0.08,
    },
    humidity: {
      min: config.moisture.humidityMin,
      max: config.moisture.humidityMax,
      optimal: (config.moisture.humidityMin + config.moisture.humidityMax) * 0.5,
      tolerance: 0.08,
    },
    aridity: {
      min: config.moisture.aridityMin,
      max: config.moisture.aridityMax,
      optimal: (config.moisture.aridityMin + config.moisture.aridityMax) * 0.5,
      tolerance: 0.08,
    },
    waterAvailability: {
      min: config.moisture.waterMin,
      max: config.moisture.waterMax,
      optimal: (config.moisture.waterMin + config.moisture.waterMax) * 0.5,
      tolerance: 0.08,
    },
    moisturePreference: config.moisture.precipOpt ?? (config.moisture.precipMin + config.moisture.precipMax) * 0.5,

    isMarine: false,
    isShoreline: false,
    isWetland: config.isWetland ?? false,

    seasonalSensitivity: 0.5,
    snowAffinity: config.snowAffinity ?? 0.0,

    soil: {
      surfaceBlock: config.soil.surface,
      subsurfaceBlock: config.soil.subsurface,
      deepBlock: config.soil.deep,
    },

    vegetation: {
      treeDensity: {
        min: config.vegetation.treeMin,
        max: config.vegetation.treeMax,
        optimal: config.vegetation.treeOpt ?? (config.vegetation.treeMin + config.vegetation.treeMax) * 0.5,
      },
      groundVegetationDensity: {
        min: config.vegetation.groundMin,
        max: config.vegetation.groundMax,
      },
      shrubDensity: {
        min: config.vegetation.shrubMin,
        max: config.vegetation.shrubMax,
      },
      grassDensity: {
        min: config.vegetation.grassMin,
        max: config.vegetation.grassMax,
      },
      canopyPotential: config.vegetation.canopyPotential ?? 0.5,
    },
    vegetationDensity: (config.vegetation.groundMin + config.vegetation.groundMax) * 0.5,
    flowerDensity: config.vegetation.flowerDensity ?? 0.2,

    weight: config.weight ?? 1.0,
    specialFeatures: config.specialFeatures,
    fogColor: config.fogColor,
  };
}

// =========================================================================
// OS 8 ECOSSISTEMAS PRINCIPAIS AUTORITATIVOS
// =========================================================================

export const CATALOG_BIOMES: BiomeDefinition[] = [
  // 1. TUNDRA
  // Temperatura: EXTREMAMENTE FRIO / MUITO FRIO
  createBiome({
    id: 'tundra',
    displayName: 'Tundra',
    name: 'Tundra',
    family: 'Tundra',
    terrainType: 'tundra',
    thermal: { min: 0.00, max: 0.25, optimal: 0.12, tolerance: 0.06 },
    moisture: {
      precipMin: 0.05,
      precipMax: 0.52,
      humidityMin: 0.10,
      humidityMax: 0.55,
      aridityMin: 0.15,
      aridityMax: 0.65,
      waterMin: 0.10,
      waterMax: 0.55,
    },
    terrain: {
      terrainAmplitude: 0.20,
      terrainRoughness: 0.30,
      flatnessPreference: 0.80,
      mountainAffinity: 0.25,
      hillAffinity: 0.25,
    },
    soil: {
      surface: 'sc:grass',
      subsurface: 'sc:coarse_dirt',
      deep: 'sc:stone',
    },
    vegetation: {
      treeMin: 0,
      treeMax: 0.01,
      groundMin: 0.03,
      groundMax: 0.10,
      shrubMin: 0.02,
      shrubMax: 0.08,
      grassMin: 0.04,
      grassMax: 0.12,
      flowerDensity: 0.02,
      canopyPotential: 0.05,
    },
    snowAffinity: 0.70,
    specialFeatures: ['permafrost', 'low_shrub', 'tundra_grass'],
    fogColor: { day: '#c2e5fc', sunset: '#d88eb6', night: '#0d182c', densityMultiplier: 1.38 },
  }),

  // 2. TAIGA
  // Temperatura: FRIO
  createBiome({
    id: 'taiga',
    displayName: 'Taiga',
    name: 'Taiga',
    family: 'Boreal Forest / Taiga',
    terrainType: 'taiga',
    thermal: { min: 0.22, max: 0.40, optimal: 0.31, tolerance: 0.06 },
    moisture: {
      precipMin: 0.42,
      precipMax: 0.92,
      humidityMin: 0.45,
      humidityMax: 0.95,
      aridityMin: 0.05,
      aridityMax: 0.40,
      waterMin: 0.42,
      waterMax: 0.90,
    },
    terrain: {
      terrainAmplitude: 0.32,
      terrainRoughness: 0.45,
      flatnessPreference: 0.60,
      mountainAffinity: 0.40,
      hillAffinity: 0.40,
    },
    soil: {
      surface: 'sc:grass',
      subsurface: 'sc:coarse_dirt',
      deep: 'sc:stone',
    },
    vegetation: {
      treeMin: 0.35,
      treeMax: 0.75,
      groundMin: 0.08,
      groundMax: 0.22,
      shrubMin: 0.05,
      shrubMax: 0.15,
      grassMin: 0.08,
      grassMax: 0.20,
      flowerDensity: 0.03,
      canopyPotential: 0.75,
    },
    snowAffinity: 0.45,
    specialFeatures: ['spruce_pine_trees', 'moss_cover', 'podzol_humus'],
    fogColor: { day: '#7aa6b8', sunset: '#d47b54', night: '#08141e', densityMultiplier: 1.58 },
  }),

  // 3. FLORESTA TEMPERADA
  // Temperatura: AMENO
  createBiome({
    id: 'temperate_forest',
    displayName: 'Floresta Temperada',
    name: 'Floresta Temperada',
    family: 'Temperate Deciduous Forest',
    terrainType: 'temperate_forest',
    thermal: { min: 0.38, max: 0.58, optimal: 0.48, tolerance: 0.06 },
    moisture: {
      precipMin: 0.44,
      precipMax: 0.96,
      humidityMin: 0.44,
      humidityMax: 0.96,
      aridityMin: 0.04,
      aridityMax: 0.38,
      waterMin: 0.44,
      waterMax: 0.94,
    },
    terrain: {
      terrainAmplitude: 0.30,
      terrainRoughness: 0.38,
      flatnessPreference: 0.65,
      mountainAffinity: 0.30,
      hillAffinity: 0.35,
    },
    soil: {
      surface: 'sc:grass',
      subsurface: 'sc:dirt',
      deep: 'sc:stone',
    },
    vegetation: {
      treeMin: 0.40,
      treeMax: 0.80,
      groundMin: 0.10,
      groundMax: 0.26,
      shrubMin: 0.06,
      shrubMax: 0.18,
      grassMin: 0.10,
      grassMax: 0.25,
      flowerDensity: 0.05,
      canopyPotential: 0.80,
    },
    snowAffinity: 0.10,
    specialFeatures: ['deciduous_trees', 'leaf_litter', 'forest_wildflowers'],
    fogColor: { day: '#84c2e8', sunset: '#f2803c', night: '#09101f', densityMultiplier: 1.18 },
  }),

  // 4. PRADARIA TEMPERADA
  // Temperatura: AMENO / MORNO
  createBiome({
    id: 'temperate_prairie',
    displayName: 'Pradaria Temperada',
    name: 'Pradaria Temperada',
    family: 'Temperate Grassland',
    terrainType: 'temperate_prairie',
    thermal: { min: 0.42, max: 0.70, optimal: 0.56, tolerance: 0.07 },
    moisture: {
      precipMin: 0.12,
      precipMax: 0.50,
      humidityMin: 0.16,
      humidityMax: 0.52,
      aridityMin: 0.25,
      aridityMax: 0.72,
      waterMin: 0.16,
      waterMax: 0.52,
    },
    terrain: {
      terrainAmplitude: 0.16,
      terrainRoughness: 0.22,
      flatnessPreference: 0.90,
      mountainAffinity: 0.15,
      hillAffinity: 0.25,
    },
    soil: {
      surface: 'sc:grass',
      subsurface: 'sc:dirt',
      deep: 'sc:stone',
    },
    vegetation: {
      treeMin: 0.01,
      treeMax: 0.08,
      groundMin: 0.12,
      groundMax: 0.28,
      shrubMin: 0.03,
      shrubMax: 0.10,
      grassMin: 0.15,
      grassMax: 0.30,
      flowerDensity: 0.06,
      canopyPotential: 0.15,
    },
    snowAffinity: 0.05,
    specialFeatures: ['rolling_grasslands', 'prairie_soil', 'wildflowers'],
    fogColor: { day: '#92cbfa', sunset: '#fa7e2e', night: '#090c18', densityMultiplier: 0.92 },
  }),

  // 5. FLORESTA TROPICAL
  // Temperatura: QUENTE / MUITO QUENTE
  createBiome({
    id: 'tropical_rainforest',
    displayName: 'Floresta Tropical',
    name: 'Floresta Tropical',
    family: 'Tropical Rainforest',
    terrainType: 'tropical_rainforest',
    thermal: { min: 0.65, max: 0.92, optimal: 0.78, tolerance: 0.06 },
    moisture: {
      precipMin: 0.58,
      precipMax: 1.00,
      humidityMin: 0.62,
      humidityMax: 1.00,
      aridityMin: 0.00,
      aridityMax: 0.25,
      waterMin: 0.58,
      waterMax: 1.00,
    },
    terrain: {
      terrainAmplitude: 0.35,
      terrainRoughness: 0.45,
      flatnessPreference: 0.55,
      mountainAffinity: 0.35,
      hillAffinity: 0.40,
    },
    soil: {
      surface: 'sc:grass',
      subsurface: 'sc:dirt',
      deep: 'sc:stone',
    },
    vegetation: {
      treeMin: 0.55,
      treeMax: 0.92,
      groundMin: 0.14,
      groundMax: 0.32,
      shrubMin: 0.10,
      shrubMax: 0.25,
      grassMin: 0.12,
      grassMax: 0.28,
      flowerDensity: 0.05,
      canopyPotential: 0.92,
    },
    snowAffinity: 0.0,
    specialFeatures: ['dense_jungle_canopy', 'tropical_soil', 'exotic_ferns'],
    fogColor: { day: '#5ec2b2', sunset: '#ee6b48', night: '#061816', densityMultiplier: 1.80 },
  }),

  // 6. SAVANA
  // Temperatura: QUENTE / MUITO QUENTE
  createBiome({
    id: 'savanna',
    displayName: 'Savana',
    name: 'Savana',
    family: 'Tropical Savanna / Cerrado',
    terrainType: 'savanna',
    thermal: { min: 0.62, max: 0.90, optimal: 0.76, tolerance: 0.07 },
    moisture: {
      precipMin: 0.15,
      precipMax: 0.55,
      humidityMin: 0.18,
      humidityMax: 0.58,
      aridityMin: 0.32,
      aridityMax: 0.80,
      waterMin: 0.18,
      waterMax: 0.58,
    },
    terrain: {
      terrainAmplitude: 0.18,
      terrainRoughness: 0.25,
      flatnessPreference: 0.85,
      mountainAffinity: 0.20,
      hillAffinity: 0.30,
    },
    soil: {
      surface: 'sc:grass',
      subsurface: 'sc:coarse_dirt',
      deep: 'sc:sandstone',
    },
    vegetation: {
      treeMin: 0.04,
      treeMax: 0.18,
      groundMin: 0.08,
      groundMax: 0.22,
      shrubMin: 0.05,
      shrubMax: 0.15,
      grassMin: 0.10,
      grassMax: 0.24,
      flowerDensity: 0.02,
      canopyPotential: 0.30,
    },
    snowAffinity: 0.0,
    specialFeatures: ['acacia_trees', 'dry_grass', 'savanna_soil'],
    fogColor: { day: '#e2bd82', sunset: '#ff5e1a', night: '#15101c', densityMultiplier: 1.08 },
  }),

  // 7. DESERTO
  // Temperatura: EXTREMAMENTE QUENTE
  createBiome({
    id: 'desert',
    displayName: 'Deserto',
    name: 'Deserto',
    family: 'Hot Desert',
    terrainType: 'desert',
    thermal: { min: 0.75, max: 1.00, optimal: 0.92, tolerance: 0.08 },
    moisture: {
      precipMin: 0.00,
      precipMax: 0.22,
      humidityMin: 0.02,
      humidityMax: 0.28,
      aridityMin: 0.65,
      aridityMax: 1.00,
      waterMin: 0.02,
      waterMax: 0.24,
    },
    terrain: {
      terrainAmplitude: 0.24,
      terrainRoughness: 0.30,
      flatnessPreference: 0.70,
      mountainAffinity: 0.20,
      hillAffinity: 0.25,
    },
    soil: {
      surface: 'sc:sand',
      subsurface: 'sc:sand',
      deep: 'sc:sandstone',
    },
    vegetation: {
      treeMin: 0,
      treeMax: 0.01,
      groundMin: 0.01,
      groundMax: 0.04,
      shrubMin: 0.01,
      shrubMax: 0.04,
      grassMin: 0.0,
      grassMax: 0.02,
      flowerDensity: 0.0,
      canopyPotential: 0.01,
    },
    snowAffinity: 0.0,
    specialFeatures: ['sand_dunes', 'cacti', 'dry_shrubs'],
    fogColor: { day: '#edd096', sunset: '#fc6820', night: '#130e1c', densityMultiplier: 1.48 },
  }),

  // 8. PÂNTANO
  // Temperatura: VARIÁVEL
  createBiome({
    id: 'swamp',
    displayName: 'Pântano',
    name: 'Pântano',
    family: 'Wetlands',
    terrainType: 'swamp',
    thermal: { min: 0.28, max: 0.86, optimal: 0.55, tolerance: 0.22 },
    moisture: {
      precipMin: 0.35,
      precipMax: 1.00,
      humidityMin: 0.50,
      humidityMax: 1.00,
      aridityMin: 0.00,
      aridityMax: 0.32,
      waterMin: 0.52,
      waterMax: 1.00,
    },
    isWetland: true,
    terrain: {
      terrainAmplitude: 0.08,
      terrainRoughness: 0.15,
      flatnessPreference: 0.95,
      mountainAffinity: 0.05,
      hillAffinity: 0.10,
      valleyAffinity: 0.80,
    },
    soil: {
      surface: 'sc:grass',
      subsurface: 'sc:mud',
      deep: 'sc:clay',
    },
    vegetation: {
      treeMin: 0.15,
      treeMax: 0.45,
      groundMin: 0.10,
      groundMax: 0.25,
      shrubMin: 0.08,
      shrubMax: 0.20,
      grassMin: 0.10,
      grassMax: 0.25,
      flowerDensity: 0.04,
      canopyPotential: 0.50,
    },
    snowAffinity: 0.05,
    specialFeatures: ['saturated_soil', 'willow_trees', 'reeds_and_mud'],
    fogColor: { day: '#749e6b', sunset: '#b87a42', night: '#07140b', densityMultiplier: 2.15 },
  }),
];

/**
 * Returns the data-driven TerrainProfile corresponding to regional thermal & moisture conditions.
 * Used by the shared physical terrain height calculator to shape terrain according to the biome.
 */
export function getRegionalTerrainProfile(
  baseTemp: number,
  moisture: number,
  mountainSignal: number
): TerrainProfile {
  let bestBiome: BiomeDefinition = CATALOG_BIOMES[2]; // Floresta Temperada default
  let bestScore = -1;

  for (let i = 0; i < CATALOG_BIOMES.length; i++) {
    const b = CATALOG_BIOMES[i];
    if (b.isWetland) continue;

    const tempOpt = b.preferredTemperature ?? 0.5;
    const tempDist = Math.abs(tempOpt - baseTemp);
    if (tempDist > 0.28) continue;

    const moistOpt = b.moisturePreference ?? 0.5;
    const moistDist = Math.abs(moistOpt - moisture);

    const score = 1.0 - (tempDist * 2.0 + moistDist);
    if (score > bestScore) {
      bestScore = score;
      bestBiome = b;
    }
  }

  return bestBiome.terrainProfile;
}
