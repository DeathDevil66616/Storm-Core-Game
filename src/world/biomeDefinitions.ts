import { BLOCKS } from './BlockRegistry';
import { ClimateState, SEA_LEVEL_NORMALIZED } from './climate';
import { CATALOG_BIOMES } from './biomeCatalog';
import type { TerrainProfile } from './terrainProfile';
import { DEFAULT_TERRAIN_PROFILE } from './terrainProfile';

export type { TerrainProfile };
export { DEFAULT_TERRAIN_PROFILE };

export type BiomeFamily =
  | 'Ocean and Coastal'
  | 'Tropical Rainforest'
  | 'Tropical Seasonal Forest'
  | 'Tropical Savanna / Cerrado'
  | 'Semi-Arid / Steppe'
  | 'Hot Desert'
  | 'Mediterranean Woodland / Scrub'
  | 'Temperate Deciduous Forest'
  | 'Temperate Mixed Forest'
  | 'Temperate Wet Forest'
  | 'Temperate Grassland'
  | 'Boreal Forest / Taiga'
  | 'Tundra'
  | 'Alpine / Montane'
  | 'Wetlands';

export interface EcologicalRange {
  min: number;
  max: number;
  optimal?: number;
  tolerance?: number; // Smooth drop-off width outside [min, max]
}

export interface SoilProfile {
  surfaceBlock: string;
  subsurfaceBlock: string;
  deepBlock: string;
  alternateSurfaceBlock?: string;
  alternateSubsurfaceBlock?: string;
}

export interface VegetationProfile {
  treeDensity: EcologicalRange;
  groundVegetationDensity: EcologicalRange;
  shrubDensity: EcologicalRange;
  grassDensity: EcologicalRange;
  canopyPotential: number; // [0, 1]
}

export interface BiomeDefinition {
  id: string;
  name: string;
  displayName?: string;
  family: BiomeFamily;
  terrainType: string;

  // Ecological Preferences & Tolerances
  // 1. Thermal
  temperature: EcologicalRange; // Current / seasonal temperature
  preferredTemperature?: number;
  temperatureTolerance?: number;
  geographicTemperature?: EcologicalRange; // Unseasoned geographic baseline

  // 2. Topography & Preferred Altitude
  altitude?: EcologicalRange;
  preferredAltitude?: number;
  altitudeTolerance?: number;
  slope?: EcologicalRange;
  latitudeTendency?: EcologicalRange;
  oceanInfluence?: EcologicalRange;

  // 3. Terrain Profile for Shared Terrain Generation
  terrainProfile: TerrainProfile;

  // 4. Moisture, Precipitation & Aridity Preferences
  moisturePreference?: number;
  precipitationPreference?: number;
  aridityPreference?: number;
  precipitation: EcologicalRange;
  humidity: EcologicalRange;
  aridity: EcologicalRange;
  waterAvailability: EcologicalRange;

  // 5. Ecosystem Category Flags
  isMarine?: boolean;
  isShoreline?: boolean;
  isWetland?: boolean;

  // 6. Ecological Behavior & Seasonality
  seasonalSensitivity: number;
  snowAffinity: number;

  // 7. Output Profiles (Soil, Stone, Vegetation)
  soil: SoilProfile;
  stonePreference?: number;
  vegetation: VegetationProfile;
  vegetationDensity?: number;
  flowerDensity?: number;

  // 8. Transition & Scoring metadata
  weight?: number;
  transitionAffinities?: string[];
  specialFeatures?: string[];

  // 9. Atmospheric Biome Fog Profile
  fogColor?: {
    day: string;
    sunset: string;
    night: string;
    densityMultiplier?: number;
  };
}

export interface TerrainContext {
  physicalHeight: number;
  slope: number;
  elevation: number;
  isWater: boolean;
  isShoreline: boolean;
  isWetlandPotential: boolean;
  mountainInfluence?: number;
  valleyInfluence?: number;
  patchSample: number;
  redDesertSample: number;
}

/**
 * Evaluates a single ecological variable against an EcologicalRange with smooth transitions.
 * Returns a score between 0.0 (completely incompatible) and 1.0 (optimal fit).
 */
export function scoreEcologicalRange(val: number, range?: EcologicalRange): number {
  if (!range) return 1.0;

  const min = range.min;
  const max = range.max;
  const optimal = range.optimal ?? (min + max) * 0.5;
  const tol = range.tolerance ?? 0.07;

  // Strictly outside tolerance band: 0 compatibility
  if (val < min - tol || val > max + tol) {
    return 0.0;
  }

  // Inside lower margin [min - tol, min]: smooth ramp from 0.0 to 0.5
  if (val < min) {
    const t = (val - (min - tol)) / tol;
    return 0.5 * Math.max(0.0, Math.min(1.0, t));
  }

  // Inside upper margin [max, max + tol]: smooth ramp from 0.5 down to 0.0
  if (val > max) {
    const t = ((max + tol) - val) / tol;
    return 0.5 * Math.max(0.0, Math.min(1.0, t));
  }

  // Inside primary range [min, max]: score between 0.5 and 1.0, peaking at optimal
  if (val < optimal) {
    const span = optimal - min;
    const t = span > 0.0001 ? (val - min) / span : 1.0;
    return 0.5 + 0.5 * Math.max(0.0, Math.min(1.0, t));
  } else {
    const span = max - optimal;
    const t = span > 0.0001 ? (max - val) / span : 1.0;
    return 0.5 + 0.5 * Math.max(0.0, Math.min(1.0, t));
  }
}

// =========================================================================
// AUTHORITATIVE BIOME DEFINITIONS REGISTRY
// =========================================================================

export const BIOME_DEFINITIONS: BiomeDefinition[] = CATALOG_BIOMES;
const BIOME_BY_ID = new Map<string, BiomeDefinition>(BIOME_DEFINITIONS.map((b) => [b.id, b]));

export function getBiomeById(id: string): BiomeDefinition | undefined {
  return BIOME_BY_ID.get(id);
}

/**
 * Continuous multi-criteria evaluation of a BiomeDefinition against the local ClimateState and TerrainContext.
 * Implements smooth ecological transitions across the 8 primary ecosystems based on
 * Temperature (with altitude cooling), Moisture, Precipitation, and Wetland potential.
 */
export function evaluateBiomeCompatibility(
  def: BiomeDefinition,
  climate: ClimateState,
  context: TerrainContext
): number {
  const currentTemp = climate.temperature;
  const baseTemp = climate.baseTemperature;

  // 1. Swamp specificity:
  // Requires permanently or frequently saturated soil (low elevation, gentle slope, high water availability)
  if (def.id === 'swamp') {
    if (!context.isWetlandPotential && climate.waterAvailability < 0.52) {
      return 0;
    }
    if (context.physicalHeight > 18 || (context.slope ?? 0) > 0.15) {
      return 0;
    }
  }

  // 2. Ecological Boundary Constraints
  // TUNDRA: EXTREMELY COLD / VERY COLD (or high mountain summits cooled by lapse rate)
  if (def.id === 'tundra') {
    if (currentTemp > 0.30) return 0;
  }

  // TAIGA: FRIO (with elevated moisture)
  if (def.id === 'taiga') {
    if (currentTemp > 0.44 || currentTemp < 0.18) return 0;
  }

  // DESERT: EXTREMAMENTE QUENTE (with low moisture / high aridity)
  if (def.id === 'desert') {
    if (currentTemp < 0.65 || climate.humidity > 0.36) return 0;
  }

  // TROPICAL RAINFOREST: QUENTE / MUITO QUENTE (with high moisture / humidity)
  if (def.id === 'tropical_rainforest') {
    if (currentTemp < 0.58 || climate.humidity < 0.48) return 0;
  }

  // 3. Continuous Ecological Scoring
  const scoreTemp = scoreEcologicalRange(currentTemp, def.temperature);
  const scoreBaseTemp = scoreEcologicalRange(baseTemp, def.geographicTemperature ?? def.temperature);
  if (scoreTemp <= 0 && scoreBaseTemp <= 0) return 0;

  const scorePrecip = Math.max(0.08, scoreEcologicalRange(climate.precipitation, def.precipitation));
  const scoreHumidity = Math.max(0.08, scoreEcologicalRange(climate.humidity, def.humidity));
  const scoreAridity = Math.max(0.08, scoreEcologicalRange(climate.aridity, def.aridity));
  const scoreWater = Math.max(0.08, scoreEcologicalRange(climate.waterAvailability, def.waterAvailability));

  let affinityMultiplier = 1.0;
  if (def.id === 'swamp' && context.isWetlandPotential) {
    affinityMultiplier = 4.0;
  }

  return (
    (scoreTemp * 1.5 + scoreBaseTemp * 0.8) *
    scorePrecip *
    scoreHumidity *
    scoreAridity *
    scoreWater *
    affinityMultiplier *
    (def.weight ?? 1.0)
  );
}

/**
 * Selects the optimal BiomeDefinition among the 8 primary ecosystems for the given climate and terrain context
 * using continuous multi-dimensional compatibility scoring.
 */
export function selectBestBiome(
  climate: ClimateState,
  context: TerrainContext
): { definition: BiomeDefinition; score: number } {
  let bestDef: BiomeDefinition = BIOME_DEFINITIONS[2]; // Default to Floresta Temperada
  let maxScore = -1;

  for (let i = 0; i < BIOME_DEFINITIONS.length; i++) {
    const def = BIOME_DEFINITIONS[i];
    const score = evaluateBiomeCompatibility(def, climate, context);
    if (score > maxScore) {
      maxScore = score;
      bestDef = def;
    }
  }

  // Fallback safety if boundary cutoffs produced no strictly positive score:
  // Select the closest ecosystem based on Euclidean distance in (temperature, moisture) space.
  if (maxScore <= 0) {
    let minDistance = Infinity;
    for (let i = 0; i < BIOME_DEFINITIONS.length; i++) {
      const def = BIOME_DEFINITIONS[i];
      if (def.id === 'swamp' && !context.isWetlandPotential) continue;

      const optTemp = def.preferredTemperature ?? 0.5;
      const optMoist = def.moisturePreference ?? 0.5;
      const dTemp = optTemp - climate.temperature;
      const dMoist = optMoist - climate.humidity;
      const dist = dTemp * dTemp * 2.0 + dMoist * dMoist;

      if (dist < minDistance) {
        minDistance = dist;
        bestDef = def;
      }
    }
  }

  return { definition: bestDef, score: Math.max(0.01, maxScore) };
}
