import { FastNoise2D } from './noise';
import { calculatePhysicalTerrainHeight, getGlobalGeography, getGlobalGeographyInto, getUpwindMountainInfluence, GlobalGeography } from './terrainGeography';
import { registerSeedChangeListener } from './seed';
import { getWorldGenerationConfig, registerWorldGenConfigListener } from './WorldSettings';
import { sampleKingdomFieldAt, sampleDesertOasisInfluence } from './OverworldKingdoms';
import {
  ThermalBandId,
  classifyTemperatureCelsius,
  celsiusToNormalizedTemp,
  normalizedTempToCelsius,
  evaluateSeasonalTemperatureDeltaCelsius,
  getClimateConfig,
} from './climate/ClimateConfig';

export { calculatePhysicalTerrainHeight, getGlobalGeography, getGlobalGeographyInto };
export type { GlobalGeography, ThermalBandId };

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

let activeGlobalSeason: Season = 'summer';
let activeGlobalCycleDay: number = 1.25;

export function setActiveGlobalClimateCalendar(season: Season, continuousCycleDay: number): void {
  activeGlobalSeason = season;
  activeGlobalCycleDay = continuousCycleDay;
}

export function getActiveGlobalClimateCalendar(): { season: Season; continuousCycleDay: number } {
  return { season: activeGlobalSeason, continuousCycleDay: activeGlobalCycleDay };
}

export type TemperatureZoneName =
  | 'EXTREMELY COLD'
  | 'VERY COLD'
  | 'COLD'
  | 'MILD'
  | 'WARM'
  | 'HOT'
  | 'VERY HOT'
  | 'EXTREMELY HOT';

export interface ClimateState {
  latitude: number;
  baseTemperature: number;
  geographicTemperature: number; // Unseasoned geographic thermal baseline (with lapse rate & maritime moderation)
  temperature: number; // Current seasonal temperature
  temperatureZone: TemperatureZoneName;
  season: Season;
  humidity: number;
  precipitation: number;
  elevation: number;
  oceanInfluence: number;
  rainfallShadow: number;
  slope: number;
  seasonModifier: number;
  // Enhanced continuous hydrological and ecological dimensions
  waterAvailability: number;
  aridity: number;
  drainage: number;
  coldStress: number;
  windwardMoisture: number;
  inlandDistance: number;
  physicalHeight: number;
  isWetlandPotential: boolean;
  worldX?: number;
  worldZ?: number;
  mountainInfluence?: number;
  valleyInfluence?: number;
  riverInfluence?: number;
  // Simulated Celsius & Global Climate System fields (Prompt Mestre Game Test)
  baseTemperatureCelsius: number;
  geographicTemperatureCelsius: number;
  temperatureCelsius: number;
  seasonalDeltaCelsius: number;
  altitudeCoolingCelsius: number;
  thermalBand: ThermalBandId;
  thermalBandLabelPt: string;
  cycleDay: number;
  eligibleForSnow: boolean;
  eligibleForSurfaceIce: boolean;
}

// Global world dimensions: 10,240 x 10,240 blocks
export const WORLD_HALF_SIZE = 5120;
export const SEA_LEVEL_NORMALIZED = 0.35; // Normalized height at sea level

// Canonical deterministic climate noise generators (macro climate & biome zones stay invariant across seeds)
const moistureNoise = new FastNoise2D(1005);
const isothermWarpNoise = new FastNoise2D(1006);

interface CachedMacroClimate {
  isothermWarp: number;
  rawMoisture: number;
  upwindMountainInfluence: number;
}
const macroClimateCache = new Map<number, CachedMacroClimate>();

registerSeedChangeListener(() => {
  macroClimateCache.clear();
});

registerWorldGenConfigListener(() => {
  macroClimateCache.clear();
});

function getMacroClimateFields(x: number, z: number): CachedMacroClimate {
  const gx = Math.round(x) & ~3;
  const gz = Math.round(z) & ~3;
  const key = ((gx & 0xffff) << 16) | (gz & 0xffff);
  let cached = macroClimateCache.get(key);
  if (cached !== undefined) return cached;
  if (macroClimateCache.size > 4096) {
    macroClimateCache.clear();
  }
  const isothermWarp = isothermWarpNoise.fbm(gx * 0.00018 + 2.5, gz * 0.00018 - 1.2, 3, 2.0, 0.5) * 0.12;
  const rawMoisture = (moistureNoise.fbm(gx * 0.00045, gz * 0.00045, 3, 2.0, 0.5) + 1.0) * 0.5;
  const upwindMountainInfluence = getUpwindMountainInfluence(gx - 380, gz);
  cached = { isothermWarp, rawMoisture, upwindMountainInfluence };
  macroClimateCache.set(key, cached);
  return cached;
}

/**
 * Classifies a numerical temperature value [0.0 - 1.0] into the authoritative 8 thermal categories:
 * EXTREMELY COLD | VERY COLD | COLD | MILD | WARM | HOT | VERY HOT | EXTREMELY HOT
 */
export function getTemperatureZoneName(temp: number): TemperatureZoneName {
  if (temp < 0.125) return 'EXTREMELY COLD';
  if (temp < 0.25) return 'VERY COLD';
  if (temp < 0.38) return 'COLD';
  if (temp < 0.50) return 'MILD';
  if (temp < 0.63) return 'WARM';
  if (temp < 0.75) return 'HOT';
  if (temp < 0.88) return 'VERY HOT';
  return 'EXTREMELY HOT';
}

/**
 * Calculates the continuous North-to-South continental base temperature.
 * - Extreme North (lat = -1.0): very cold (~ -30 °C)
 * - North (lat = -0.6): cold / subarctic
 * - Center-North (lat = -0.3): cool temperate
 * - Center (lat = 0.0): temperate, warming southward
 * - Center-South (lat = +0.25): warm / subtropical
 * - South (lat = +0.55): hot / tropical
 * - Extreme South (lat = +1.0): predominantly hot / arid (~ +42 °C)
 */
export function calculateLatitudinalBaseTemperature(latitude: number): number {
  const clampedLat = Math.max(-1.0, Math.min(1.0, latitude));
  const u = (clampedLat + 1.0) * 0.5;
  const baseTemp = 0.05 + 0.90 * (0.72 * u + 0.28 * Math.sin(u * Math.PI * 0.5));
  return Math.max(0.04, Math.min(0.96, baseTemp));
}

/**
 * Calculates the macro continental elevation field at (x, z).
 * Supports optional precomputed height and slope to eliminate redundant noise evaluations.
 */
const _scratchElevSlope = { elevation: SEA_LEVEL_NORMALIZED, slope: 0 };

function computeContinentalElevationAndSlope(
  x: number,
  z: number,
  height: number,
  precomputedSlope: number | undefined,
  geo: GlobalGeography
): void {
  // Convert physical height (-310 to +310) to normalized climate elevation (0.02 to 0.98)
  let elevation = SEA_LEVEL_NORMALIZED;
  if (height >= 0) {
    elevation = SEA_LEVEL_NORMALIZED + (height / 310) * 0.63;
  } else {
    elevation = SEA_LEVEL_NORMALIZED + (height / 310) * 0.33;
  }
  _scratchElevSlope.elevation = Math.max(0.02, Math.min(0.98, elevation));

  if (precomputedSlope !== undefined) {
    _scratchElevSlope.slope = precomputedSlope;
  } else {
    const hE = calculatePhysicalTerrainHeight(x + 1, z);
    const hS = calculatePhysicalTerrainHeight(x, z + 1);
    const dx = hE - height;
    const dz = hS - height;
    _scratchElevSlope.slope = Math.min(1.0, Math.hypot(dx, dz) * 0.5);
  }
}

export function getContinentalElevation(
  x: number,
  z: number,
  precomputedHeight?: number,
  precomputedSlope?: number,
  precomputedGeo?: GlobalGeography
): { elevation: number; slope: number; oceanDistNorm: number } {
  const geo = precomputedGeo !== undefined ? precomputedGeo : getGlobalGeography(x, z);
  const height = precomputedHeight !== undefined ? precomputedHeight : calculatePhysicalTerrainHeight(x, z, geo);
  computeContinentalElevationAndSlope(x, z, height, precomputedSlope, geo);
  return {
    elevation: _scratchElevSlope.elevation,
    slope: _scratchElevSlope.slope,
    oceanDistNorm: geo.inlandDistance,
  };
}

// Fast macro mountain elevation for upwind rain shadow calculations
function sampleMacroMountainElevation(x: number, z: number): number {
  const geo = getGlobalGeography(x, z);
  if (geo.isOcean) return 0.15; // Ocean
  if (geo.mountainInfluence <= 0.2) return 0.38; // Lowlands / plains / low hills

  const mountainElev = 40 + geo.mountainInfluence * 160 + geo.mountainCore * 60;
  return SEA_LEVEL_NORMALIZED + (mountainElev / 310) * 0.63;
}

function calculateSeasonModifier(season: Season, latitude: number, continuousCycleDay?: number): number {
  // Global seasons: all regions follow the same seasonal calendar simultaneously
  // (Summer = Days 1-10 warms globally; Winter = Days 21-30 cools globally; Autumn/Spring = smooth transition)
  if (continuousCycleDay !== undefined) {
    const deltaC = evaluateSeasonalTemperatureDeltaCelsius(continuousCycleDay, latitude);
    return deltaC / 74.0;
  }
  if (season === 'spring' || season === 'autumn') return 0;
  const seasonalFactor = Math.max(0.0, Math.min(1.0, (0.65 - latitude) / 1.45));
  const latFactor = 0.35 + 0.80 * Math.sin(seasonalFactor * Math.PI * 0.5);
  const sign = season === 'summer' ? 1 : -1;
  return sign * latFactor * 0.085;
}

/**
 * Calculates the complete continuous environmental and climate state for any global coordinate (x, z).
 * Supports precomputed height, slope, and geography for zero-redundancy chunk evaluations.
 *
 * Implements:
 * 1. Latitude: continuous North-South axis (-1.0 to +1.0)
 * 2. Base temperature: continuous 15-step thermal sequence
 * 3. Altitude lapse rate: progressive cooling as elevation ascends above sea level
 * 4. Relief cooling: slope and exposure factors
 * 5. Maritime moderation: buffering of thermal extremes near ocean coastlines
 * 6. Continuous hydrology: precipitation, humidity, aridity, drainage, water availability
 */
export function getGlobalClimateInto(
  x: number,
  z: number,
  season: Season = activeGlobalSeason,
  precomputedHeight?: number,
  precomputedSlope?: number,
  precomputedGeo?: GlobalGeography,
  out?: ClimateState
): ClimateState {
  const genConfig = getWorldGenerationConfig();
  const climateScale = genConfig.geographicParams.climateScaleFactor || 1.0;
  const clampedZ = Math.max(-WORLD_HALF_SIZE, Math.min(WORLD_HALF_SIZE, z * climateScale));
  const latitude = clampedZ / WORLD_HALF_SIZE;

  // 1. Latitudinal Base Temperature with natural macro planetary isotherm undulation
  // Zones do NOT form artificial straight horizontal lines across the continent
  const macro = getMacroClimateFields(x, z);
  const rawMoisture = macro.rawMoisture;
  const kingdomField = sampleKingdomFieldAt(x, z);
  const oasisInf = sampleDesertOasisInfluence(x, z, kingdomField.oasisAffinity);

  const undulatedLatitude = Math.max(-1.0, Math.min(1.0, latitude + macro.isothermWarp));
  const rawBaseTemperature = calculateLatitudinalBaseTemperature(undulatedLatitude);
  const rawBaseCelsius = normalizedTempToCelsius(rawBaseTemperature);
  const baseTemperatureCelsius = Math.max(
    -35.0,
    Math.min(44.0, rawBaseCelsius + kingdomField.tempOffsetCelsius - oasisInf * 2.5)
  );
  const baseTemperature = celsiusToNormalizedTemp(baseTemperatureCelsius);

  // 2. Geography and Physical Height
  const geo = precomputedGeo ?? getGlobalGeography(x, z);
  const physicalHeight = precomputedHeight ?? calculatePhysicalTerrainHeight(x, z, geo);
  computeContinentalElevationAndSlope(x, z, physicalHeight, precomputedSlope, geo);
  const elevation = _scratchElevSlope.elevation;
  const slope = _scratchElevSlope.slope;

  // 3. Environmental Temperature Factors in Simulated Celsius & Normalized [0..1]
  // Altitude Lapse Rate, Relief & Maritime Moderation
  const cfg = getClimateConfig();
  const positiveAlt = Math.max(0, physicalHeight);
  let altitudeCoolingCelsius = -(positiveAlt / 100.0) * cfg.temperature.lapseRateCelsiusPer100m;
  if (positiveAlt > cfg.temperature.alpineCoolingBoostAboveY) {
    const extraAlpine = positiveAlt - cfg.temperature.alpineCoolingBoostAboveY;
    altitudeCoolingCelsius -=
      (extraAlpine / 100.0) * (cfg.temperature.lapseRateCelsiusPer100m * 0.45);
  }
  altitudeCoolingCelsius = Math.max(
    -cfg.temperature.maxAltitudeCoolingCelsius,
    altitudeCoolingCelsius
  );

  // Near ocean coastlines, ocean moderates thermal extremes
  const oceanInfluence = geo.isOcean ? 1.0 : Math.max(0, 1.0 - geo.inlandDistance / 0.25);
  const maritimeDeltaCelsius =
    (cfg.temperature.oceanNeutralCelsius - baseTemperatureCelsius) *
    oceanInfluence *
    cfg.temperature.oceanModerationStrength;

  // Relief cold stress on steep exposed slopes
  const slopeDeltaCelsius = -slope * cfg.temperature.slopeCoolingMaxCelsius;

  // Geographic unseasoned thermal baseline in Celsius and normalized [0..1]
  const geographicTemperatureCelsius = Math.max(
    -45.0,
    Math.min(
      48.0,
      baseTemperatureCelsius + altitudeCoolingCelsius + maritimeDeltaCelsius + slopeDeltaCelsius
    )
  );
  const geographicTemperature = celsiusToNormalizedTemp(geographicTemperatureCelsius);

  // Global Seasonal Modifier (continuous across the 40-day cycle)
  const useActiveDay = season === activeGlobalSeason ? activeGlobalCycleDay : undefined;
  const seasonalLatFactor = Math.max(0.0, Math.min(1.0, (0.65 - latitude) / 1.45));
  const seasonalDeltaCelsius =
    useActiveDay !== undefined
      ? evaluateSeasonalTemperatureDeltaCelsius(useActiveDay, latitude)
      : season === 'summer'
      ? 6.5 * (0.35 + 0.8 * Math.sin(seasonalLatFactor * Math.PI * 0.5))
      : season === 'winter'
      ? -8.5 * (0.35 + 0.8 * Math.sin(seasonalLatFactor * Math.PI * 0.5))
      : 0.0;

  const temperatureCelsius = Math.max(
    -50.0,
    Math.min(50.0, geographicTemperatureCelsius + seasonalDeltaCelsius)
  );
  const temperature = celsiusToNormalizedTemp(temperatureCelsius);
  const seasonModifier = temperature - geographicTemperature;
  const temperatureZone = getTemperatureZoneName(temperature);
  const thermalBandDef = classifyTemperatureCelsius(temperatureCelsius);

  // 4. Hydrology, Precipitation, Humidity & Aridity Fields (Mountain rain shadows, ocean moisture, & continental regions)
  // Mountain rain shadow: Sampling upwind topography to evaluate windward mountain barrier
  const upwindMountainBarrier = Math.max(0, macro.upwindMountainInfluence - geo.mountainInfluence * 0.5);
  const rainfallShadow = Math.max(0.0, Math.min(0.65, upwindMountainBarrier * 0.70));

  const precipitation = Math.max(
    0.03,
    Math.min(
      0.96,
      rawMoisture * 0.70 +
        oceanInfluence * 0.22 +
        geo.mountainInfluence * 0.10 +
        kingdomField.precipitationBias -
        rainfallShadow * 0.38 -
        (geo.inlandDistance > 0.4 ? 0.07 : 0)
    )
  );
  const humidity = Math.max(
    0.03,
    Math.min(
      0.96,
      rawMoisture * 0.62 +
        oceanInfluence * 0.28 +
        kingdomField.humidityBias +
        oasisInf * 0.46 -
        rainfallShadow * 0.32
    )
  );
  const aridity = Math.max(
    0.0,
    Math.min(1.0, temperature * 1.18 - precipitation * 0.58 - humidity * 0.44 + 0.10 - oasisInf * 0.55)
  );
  const waterAvailability = Math.max(
    0.03,
    Math.min(
      0.98,
      precipitation * 0.56 +
        (1.0 - aridity) * 0.30 +
        geo.riverInfluence * 0.20 +
        geo.lakeInfluence * 0.25 +
        oasisInf * 0.52
    )
  );
  const drainage = Math.max(0.05, Math.min(0.95, slope * 1.4 + (physicalHeight > 0 ? (physicalHeight / 310) * 0.4 : 0)));
  const coldStress = Math.max(0.0, Math.min(1.0, (0.35 - temperature) / 0.35));

  const isWetlandPotential =
    !geo.isOcean &&
    physicalHeight <= 8 + kingdomField.wetlandBias * 4 &&
    slope < 0.08 &&
    (waterAvailability > 0.55 - kingdomField.wetlandBias * 0.12 ||
      geo.riverInfluence > 0.35 ||
      geo.lakeInfluence > 0.30);

  const eligibleForSnow =
    physicalHeight >= 0 &&
    (temperatureCelsius <= cfg.cryosphere.persistentPolarSnowCelsius ||
      (temperatureCelsius <= cfg.cryosphere.initialSnowMaxCelsius &&
        (humidity >= 0.22 || precipitation >= 0.20 || physicalHeight >= 80 || kingdomField.snowAffinity > 0.65)));

  const eligibleForSurfaceIce =
    physicalHeight < 0 &&
    (temperatureCelsius <= cfg.cryosphere.waterFreezeMaxCelsius ||
      (season === 'winter' && temperatureCelsius <= cfg.cryosphere.coldWaterFreezeMaxCelsius));

  const target = out ?? ({} as ClimateState);
  target.latitude = latitude;
  target.baseTemperature = baseTemperature;
  target.geographicTemperature = geographicTemperature;
  target.temperature = temperature;
  target.temperatureZone = temperatureZone;
  target.season = season;
  target.humidity = humidity;
  target.precipitation = precipitation;
  target.elevation = elevation;
  target.oceanInfluence = oceanInfluence;
  target.rainfallShadow = rainfallShadow;
  target.slope = slope;
  target.seasonModifier = seasonModifier;
  target.waterAvailability = waterAvailability;
  target.aridity = aridity;
  target.drainage = drainage;
  target.coldStress = coldStress;
  target.windwardMoisture = rawMoisture;
  target.inlandDistance = geo.inlandDistance;
  target.physicalHeight = physicalHeight;
  target.isWetlandPotential = isWetlandPotential;
  target.worldX = x;
  target.worldZ = z;
  target.mountainInfluence = geo.mountainInfluence;
  target.valleyInfluence = geo.valleyInfluence;
  target.riverInfluence = geo.riverInfluence;
  target.baseTemperatureCelsius = Math.round(baseTemperatureCelsius * 10) / 10;
  target.geographicTemperatureCelsius = Math.round(geographicTemperatureCelsius * 10) / 10;
  target.temperatureCelsius = Math.round(temperatureCelsius * 10) / 10;
  target.seasonalDeltaCelsius = Math.round(seasonalDeltaCelsius * 10) / 10;
  target.altitudeCoolingCelsius = Math.round(altitudeCoolingCelsius * 10) / 10;
  target.thermalBand = thermalBandDef.id;
  target.thermalBandLabelPt = thermalBandDef.labelPt;
  target.cycleDay = Math.floor(activeGlobalCycleDay);
  target.eligibleForSnow = eligibleForSnow;
  target.eligibleForSurfaceIce = eligibleForSurfaceIce;
  return target;
}

export function getGlobalClimate(
  x: number,
  z: number,
  season: Season = activeGlobalSeason,
  precomputedHeight?: number,
  precomputedSlope?: number,
  precomputedGeo?: GlobalGeography
): ClimateState {
  return getGlobalClimateInto(
    x,
    z,
    season,
    precomputedHeight,
    precomputedSlope,
    precomputedGeo
  );
}
