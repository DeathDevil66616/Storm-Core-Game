import * as THREE from 'three';
import { getTerrainHeight, getBedrockZeroInternalY, toDisplayY } from './procedural';
import { BiomeFamily } from './biomeDefinitions';
import { sampleInfernoIslandFogAt } from './inferno';
import { sampleKingdomFieldAt } from './OverworldKingdoms';

export interface BiomeFogProfile {
  biomeId: string;
  label: string;
  /** Daytime atmospheric fog color (hex) */
  dayColorHex: string;
  /** Sunrise / Sunset atmospheric fog color (hex) */
  sunsetColorHex: string;
  /** Nighttime atmospheric fog color (hex) */
  nightColorHex: string;
  /** Volumetric light in-scattering tint (hex) */
  inScatterTintHex: string;
  /** How strongly the sky horizon adopts this biome's fog color [0..1] */
  skyHorizonBlend: number;
  /** Multiplier applied to fogNear (lower = fog starts closer to player) */
  nearMultiplier: number;
  /** Multiplier applied to fogFar (lower = thicker distance fog) */
  farMultiplier: number;
  /** Mid-distance atmospheric biome haze intensity on terrain chunks [0..1] */
  biomeHazeIntensity: number;
  /** Multiplier for 3D volumetric ground mist density */
  mistDensityMultiplier: number;
  /** Multiplier for low-altitude valley mist accumulation */
  valleyMistBoost: number;
  /** Depth-buffer Beer-Lambert volumetric extinction coefficient */
  volumetricExtinction: number;
  /** Henyey-Greenstein Mie forward-scattering eccentricity g in [0.45..0.82] */
  anisotropyG: number;
  /** Vertical buoyancy / drift velocity for 3D volumetric mist */
  verticalDriftSpeed: number;
}

interface ParsedBiomeFogProfile extends BiomeFogProfile {
  dayColor: THREE.Color;
  sunsetColor: THREE.Color;
  nightColor: THREE.Color;
  inScatterColor: THREE.Color;
}

export const BIOME_FOG_PROFILES: Record<string, BiomeFogProfile> = {
  tundra: {
    biomeId: 'tundra',
    label: 'Névoa Glacial Ártica',
    dayColorHex: '#e2f4ff',
    sunsetColorHex: '#d88eb6',
    nightColorHex: '#0d182c',
    inScatterTintHex: '#e0f4ff',
    skyHorizonBlend: 0.80,
    nearMultiplier: 0.70,
    farMultiplier: 0.82,
    biomeHazeIntensity: 0.64,
    mistDensityMultiplier: 1.38,
    valleyMistBoost: 1.45,
    volumetricExtinction: 0.0044,
    anisotropyG: 0.72,
    verticalDriftSpeed: 0.04,
  },
  taiga: {
    biomeId: 'taiga',
    label: 'Bruma Boreal de Pinheiros',
    dayColorHex: '#cce6f4',
    sunsetColorHex: '#d47b54',
    nightColorHex: '#08141e',
    inScatterTintHex: '#b4dce8',
    skyHorizonBlend: 0.84,
    nearMultiplier: 0.62,
    farMultiplier: 0.76,
    biomeHazeIntensity: 0.70,
    mistDensityMultiplier: 1.58,
    valleyMistBoost: 1.70,
    volumetricExtinction: 0.0052,
    anisotropyG: 0.68,
    verticalDriftSpeed: 0.05,
  },
  temperate_forest: {
    biomeId: 'temperate_forest',
    label: 'Bruma Silvestre Temperada',
    dayColorHex: '#93cef9',
    sunsetColorHex: '#f57e3b',
    nightColorHex: '#0a1428',
    inScatterTintHex: '#fff0c8',
    skyHorizonBlend: 0.52,
    nearMultiplier: 0.86,
    farMultiplier: 0.92,
    biomeHazeIntensity: 0.44,
    mistDensityMultiplier: 1.15,
    valleyMistBoost: 1.28,
    volumetricExtinction: 0.0034,
    anisotropyG: 0.68,
    verticalDriftSpeed: 0.06,
  },
  temperate_prairie: {
    biomeId: 'temperate_prairie',
    label: 'Brisa Celeste dos Campos',
    dayColorHex: '#8bc8ff',
    sunsetColorHex: '#fa7c2e',
    nightColorHex: '#091124',
    inScatterTintHex: '#fff3d4',
    skyHorizonBlend: 0.44,
    nearMultiplier: 1.05,
    farMultiplier: 1.04,
    biomeHazeIntensity: 0.34,
    mistDensityMultiplier: 0.90,
    valleyMistBoost: 1.00,
    volumetricExtinction: 0.0026,
    anisotropyG: 0.66,
    verticalDriftSpeed: 0.04,
  },
  tropical_rainforest: {
    biomeId: 'tropical_rainforest',
    label: 'Vapor Turquesa da Selva',
    dayColorHex: '#b4e8e0',
    sunsetColorHex: '#ee6b48',
    nightColorHex: '#061816',
    inScatterTintHex: '#9cf5df',
    skyHorizonBlend: 0.86,
    nearMultiplier: 0.54,
    farMultiplier: 0.70,
    biomeHazeIntensity: 0.76,
    mistDensityMultiplier: 1.80,
    valleyMistBoost: 1.90,
    volumetricExtinction: 0.0062,
    anisotropyG: 0.74,
    verticalDriftSpeed: 0.14,
  },
  savanna: {
    biomeId: 'savanna',
    label: 'Brisa Dourada da Savana',
    dayColorHex: '#8bc8ff',
    sunsetColorHex: '#ff6c24',
    nightColorHex: '#0c1324',
    inScatterTintHex: '#ffe8b8',
    skyHorizonBlend: 0.44,
    nearMultiplier: 0.96,
    farMultiplier: 1.00,
    biomeHazeIntensity: 0.36,
    mistDensityMultiplier: 0.92,
    valleyMistBoost: 1.02,
    volumetricExtinction: 0.0028,
    anisotropyG: 0.72,
    verticalDriftSpeed: 0.06,
  },
  desert: {
    biomeId: 'desert',
    label: 'Poeira Dourada do Deserto',
    dayColorHex: '#ece2d2',
    sunsetColorHex: '#fc6820',
    nightColorHex: '#130e1c',
    inScatterTintHex: '#ffe4ad',
    skyHorizonBlend: 0.90,
    nearMultiplier: 0.58,
    farMultiplier: 0.74,
    biomeHazeIntensity: 0.75,
    mistDensityMultiplier: 1.48,
    valleyMistBoost: 1.40,
    volumetricExtinction: 0.0054,
    anisotropyG: 0.78,
    verticalDriftSpeed: 0.03,
  },
  swamp: {
    biomeId: 'swamp',
    label: 'Miasma Musgo do Pântano',
    dayColorHex: '#bcd4b8',
    sunsetColorHex: '#b87a42',
    nightColorHex: '#07140b',
    inScatterTintHex: '#b8e09e',
    skyHorizonBlend: 0.92,
    nearMultiplier: 0.40,
    farMultiplier: 0.56,
    biomeHazeIntensity: 0.86,
    mistDensityMultiplier: 2.15,
    valleyMistBoost: 2.25,
    volumetricExtinction: 0.0076,
    anisotropyG: 0.62,
    verticalDriftSpeed: 0.05,
  },
  ocean: {
    biomeId: 'ocean',
    label: 'Bruma Marítima Costeira',
    dayColorHex: '#84c5fc',
    sunsetColorHex: '#f77636',
    nightColorHex: '#071126',
    inScatterTintHex: '#c8ecff',
    skyHorizonBlend: 0.56,
    nearMultiplier: 0.86,
    farMultiplier: 0.94,
    biomeHazeIntensity: 0.48,
    mistDensityMultiplier: 1.18,
    valleyMistBoost: 1.28,
    volumetricExtinction: 0.0035,
    anisotropyG: 0.70,
    verticalDriftSpeed: 0.05,
  },
  alpine_snow: {
    biomeId: 'alpine_snow',
    label: 'Névoa Alpina Cristalina',
    dayColorHex: '#eaf6ff',
    sunsetColorHex: '#e596be',
    nightColorHex: '#0e192d',
    inScatterTintHex: '#edf8ff',
    skyHorizonBlend: 0.82,
    nearMultiplier: 0.74,
    farMultiplier: 0.86,
    biomeHazeIntensity: 0.62,
    mistDensityMultiplier: 1.32,
    valleyMistBoost: 1.48,
    volumetricExtinction: 0.0041,
    anisotropyG: 0.75,
    verticalDriftSpeed: 0.06,
  },
  // ============================================================================
  // INFERNO BIOME FOG PROFILES (10 SUBTERRANEAN BIOMES — STRICTLY PER-ISLAND)
  // ============================================================================
  ermos_de_basalto: {
    biomeId: 'ermos_de_basalto',
    label: 'Bruma Ígnea de Pedra Infernal',
    dayColorHex: '#682818',
    sunsetColorHex: '#8c381e',
    nightColorHex: '#240b06',
    inScatterTintHex: '#ff7830',
    skyHorizonBlend: 0.92,
    nearMultiplier: 0.68,
    farMultiplier: 0.80,
    biomeHazeIntensity: 0.78,
    mistDensityMultiplier: 1.45,
    valleyMistBoost: 1.65,
    volumetricExtinction: 0.0056,
    anisotropyG: 0.68,
    verticalDriftSpeed: 0.16,
  },
  floresta_carmesim: {
    biomeId: 'floresta_carmesim',
    label: 'Esporos da Floresta Carmesim',
    dayColorHex: '#7a1628',
    sunsetColorHex: '#a61e38',
    nightColorHex: '#2b060e',
    inScatterTintHex: '#ff4268',
    skyHorizonBlend: 0.94,
    nearMultiplier: 0.58,
    farMultiplier: 0.72,
    biomeHazeIntensity: 0.84,
    mistDensityMultiplier: 1.68,
    valleyMistBoost: 1.80,
    volumetricExtinction: 0.0062,
    anisotropyG: 0.66,
    verticalDriftSpeed: 0.12,
  },
  deserto_de_cinzas: {
    biomeId: 'deserto_de_cinzas',
    label: 'Tempestade de Cinzas Vulcânicas',
    dayColorHex: '#5c524c',
    sunsetColorHex: '#786b63',
    nightColorHex: '#24201e',
    inScatterTintHex: '#d8c8be',
    skyHorizonBlend: 0.94,
    nearMultiplier: 0.52,
    farMultiplier: 0.66,
    biomeHazeIntensity: 0.86,
    mistDensityMultiplier: 1.78,
    valleyMistBoost: 1.70,
    volumetricExtinction: 0.0066,
    anisotropyG: 0.72,
    verticalDriftSpeed: 0.09,
  },
  cordilheira_de_obsidiana: {
    biomeId: 'cordilheira_de_obsidiana',
    label: 'Bruma Abissal de Obsidiana Infernal',
    dayColorHex: '#141836',
    sunsetColorHex: '#281c4d',
    nightColorHex: '#070917',
    inScatterTintHex: '#6e4aff',
    skyHorizonBlend: 0.95,
    nearMultiplier: 0.60,
    farMultiplier: 0.74,
    biomeHazeIntensity: 0.84,
    mistDensityMultiplier: 1.62,
    valleyMistBoost: 1.85,
    volumetricExtinction: 0.0060,
    anisotropyG: 0.70,
    verticalDriftSpeed: 0.14,
  },
  pantano_de_enxofre: {
    biomeId: 'pantano_de_enxofre',
    label: 'Vapor Sulfúrico Fervente',
    dayColorHex: '#786814',
    sunsetColorHex: '#9e8b1b',
    nightColorHex: '#2b2505',
    inScatterTintHex: '#ffe838',
    skyHorizonBlend: 0.95,
    nearMultiplier: 0.46,
    farMultiplier: 0.60,
    biomeHazeIntensity: 0.90,
    mistDensityMultiplier: 2.10,
    valleyMistBoost: 2.25,
    volumetricExtinction: 0.0074,
    anisotropyG: 0.65,
    verticalDriftSpeed: 0.22,
  },
  cemiterio_de_ossos: {
    biomeId: 'cemiterio_de_ossos',
    label: 'Miasma Cinzento Ossificado',
    dayColorHex: '#6b5d52',
    sunsetColorHex: '#8a796b',
    nightColorHex: '#26201c',
    inScatterTintHex: '#ede0d4',
    skyHorizonBlend: 0.92,
    nearMultiplier: 0.58,
    farMultiplier: 0.72,
    biomeHazeIntensity: 0.82,
    mistDensityMultiplier: 1.56,
    valleyMistBoost: 1.85,
    volumetricExtinction: 0.0058,
    anisotropyG: 0.64,
    verticalDriftSpeed: 0.07,
  },
  jardins_de_cristal_abissal: {
    biomeId: 'jardins_de_cristal_abissal',
    label: 'Névoa Luminescente de Cristal',
    dayColorHex: '#46226b',
    sunsetColorHex: '#68329e',
    nightColorHex: '#190a29',
    inScatterTintHex: '#d48aff',
    skyHorizonBlend: 0.94,
    nearMultiplier: 0.64,
    farMultiplier: 0.78,
    biomeHazeIntensity: 0.80,
    mistDensityMultiplier: 1.52,
    valleyMistBoost: 1.75,
    volumetricExtinction: 0.0055,
    anisotropyG: 0.76,
    verticalDriftSpeed: 0.11,
  },
  selva_abissal: {
    biomeId: 'selva_abissal',
    label: 'Vapor Bioluminescente Abissal',
    dayColorHex: '#125442',
    sunsetColorHex: '#1a785e',
    nightColorHex: '#062119',
    inScatterTintHex: '#38ffbe',
    skyHorizonBlend: 0.95,
    nearMultiplier: 0.50,
    farMultiplier: 0.66,
    biomeHazeIntensity: 0.88,
    mistDensityMultiplier: 1.88,
    valleyMistBoost: 2.00,
    volumetricExtinction: 0.0066,
    anisotropyG: 0.72,
    verticalDriftSpeed: 0.15,
  },
  campos_fumegantes: {
    biomeId: 'campos_fumegantes',
    label: 'Fumaça Geotérmica Vulcânica',
    dayColorHex: '#4a332b',
    sunsetColorHex: '#733b22',
    nightColorHex: '#1f1411',
    inScatterTintHex: '#ff7b3a',
    skyHorizonBlend: 0.95,
    nearMultiplier: 0.48,
    farMultiplier: 0.64,
    biomeHazeIntensity: 0.90,
    mistDensityMultiplier: 2.05,
    valleyMistBoost: 2.15,
    volumetricExtinction: 0.0072,
    anisotropyG: 0.70,
    verticalDriftSpeed: 0.26,
  },
  ermos_de_areia_sangrenta: {
    biomeId: 'ermos_de_areia_sangrenta',
    label: 'Névoa Sanguínea Escarlate',
    dayColorHex: '#660e14',
    sunsetColorHex: '#8f141c',
    nightColorHex: '#260406',
    inScatterTintHex: '#ff2e38',
    skyHorizonBlend: 0.94,
    nearMultiplier: 0.56,
    farMultiplier: 0.70,
    biomeHazeIntensity: 0.85,
    mistDensityMultiplier: 1.65,
    valleyMistBoost: 1.85,
    volumetricExtinction: 0.0061,
    anisotropyG: 0.67,
    verticalDriftSpeed: 0.10,
  },
};

const PARSED_PROFILES: Record<string, ParsedBiomeFogProfile> = {};
for (const key of Object.keys(BIOME_FOG_PROFILES)) {
  const p = BIOME_FOG_PROFILES[key];
  PARSED_PROFILES[key] = {
    ...p,
    dayColor: new THREE.Color(p.dayColorHex),
    sunsetColor: new THREE.Color(p.sunsetColorHex),
    nightColor: new THREE.Color(p.nightColorHex),
    inScatterColor: new THREE.Color(p.inScatterTintHex),
  };
}

// Neutral abyssal atmosphere when in the open void / Lava Ocean outside any Inferno island
const INFERNO_VOID_PROFILE: ParsedBiomeFogProfile = {
  biomeId: 'inferno_void',
  label: 'Vazio Abissal (Fora de Ilha)',
  dayColorHex: '#38170e',
  sunsetColorHex: '#4d2013',
  nightColorHex: '#120604',
  inScatterTintHex: '#a84420',
  skyHorizonBlend: 0.0,
  nearMultiplier: 1.45,
  farMultiplier: 1.28,
  biomeHazeIntensity: 0.18,
  mistDensityMultiplier: 0.42,
  valleyMistBoost: 0.45,
  volumetricExtinction: 0.0022,
  anisotropyG: 0.64,
  verticalDriftSpeed: 0.08,
  dayColor: new THREE.Color('#38170e'),
  sunsetColor: new THREE.Color('#4d2013'),
  nightColor: new THREE.Color('#120604'),
  inScatterColor: new THREE.Color('#a84420'),
};

/**
 * Resolves the authoritative fog profile for a given biome ID, family, surface height, and snow probability.
 */
export function resolveBiomeFogProfile(
  biomeId: string,
  family?: BiomeFamily | string,
  surfaceY?: number,
  snowProbability?: number
): ParsedBiomeFogProfile {
  // Deep ocean / coastal water column detection
  if (surfaceY !== undefined && surfaceY <= -2) {
    return PARSED_PROFILES.ocean;
  }

  // High-altitude snow-capped alpine peaks
  if (
    snowProbability !== undefined &&
    snowProbability > 0.55 &&
    surfaceY !== undefined &&
    surfaceY > 38 &&
    biomeId !== 'tundra'
  ) {
    return PARSED_PROFILES.alpine_snow;
  }

  if (PARSED_PROFILES[biomeId]) {
    return PARSED_PROFILES[biomeId];
  }
  if (biomeId === 'boreal_forest' || biomeId === 'boreal_open_forest' || biomeId === 'subalpine_forest') {
    return PARSED_PROFILES.taiga;
  }
  if (
    biomeId === 'polar_tundra' ||
    biomeId === 'arctic_tundra' ||
    biomeId === 'shrub_tundra' ||
    biomeId === 'polar_plain' ||
    biomeId === 'polar_rocky_terrain' ||
    biomeId === 'glacial_lowland' ||
    biomeId === 'rocky_tundra'
  ) {
    return PARSED_PROFILES.tundra;
  }
  if (biomeId === 'alpine') return PARSED_PROFILES.alpine_snow;
  if (biomeId === 'hot_desert' || biomeId === 'sand_desert' || biomeId === 'rocky_desert' || biomeId === 'extreme_desert') {
    return PARSED_PROFILES.desert;
  }
  if (biomeId === 'dry_savanna' || biomeId === 'tropical_savanna' || biomeId === 'semi_arid_grassland' || biomeId === 'mediterranean_woodland') {
    return PARSED_PROFILES.savanna;
  }
  if (biomeId === 'dense_tropical_forest') return PARSED_PROFILES.tropical_rainforest;
  if (biomeId === 'temperate_wetland' || biomeId === 'warm_wetland' || biomeId === 'tropical_wetland') {
    return PARSED_PROFILES.swamp;
  }
  if (biomeId === 'temperate_grassland') return PARSED_PROFILES.temperate_prairie;

  // Fallback by BiomeFamily if a custom or sub-biome ID is used
  switch (family) {
    case 'Tundra':
      return PARSED_PROFILES.tundra;
    case 'Alpine / Montane':
      return PARSED_PROFILES.alpine_snow;
    case 'Boreal Forest / Taiga':
      return PARSED_PROFILES.taiga;
    case 'Tropical Rainforest':
    case 'Tropical Seasonal Forest':
    case 'Temperate Wet Forest':
      return PARSED_PROFILES.tropical_rainforest;
    case 'Tropical Savanna / Cerrado':
    case 'Semi-Arid / Steppe':
    case 'Mediterranean Woodland / Scrub':
      return PARSED_PROFILES.savanna;
    case 'Hot Desert':
      return PARSED_PROFILES.desert;
    case 'Wetlands':
      return PARSED_PROFILES.swamp;
    case 'Ocean and Coastal':
      return PARSED_PROFILES.ocean;
    case 'Temperate Grassland':
      return PARSED_PROFILES.temperate_prairie;
    case 'Temperate Deciduous Forest':
    case 'Temperate Mixed Forest':
    default:
      return PARSED_PROFILES.temperate_forest;
  }
}

// 5-point spatial sampling kernel around the player for seamless biome border transitions
const SAMPLE_OFFSETS: ReadonlyArray<{ dx: number; dz: number; weight: number }> = [
  { dx: 0, dz: 0, weight: 0.44 },
  { dx: 14, dz: 0, weight: 0.14 },
  { dx: -14, dz: 0, weight: 0.14 },
  { dx: 0, dz: 14, weight: 0.14 },
  { dx: 0, dz: -14, weight: 0.14 },
];

export interface BiomeFogHUDInfo {
  biomeId: string;
  biomeName: string;
  fogLabel: string;
  dayColorHex: string;
  activeColorHex: string;
  hazePercentage: number;
}

/**
 * Authoritative Per-Biome Fog Manager.
 * Detects the player's current biome (and surrounding border biomes), smoothly blends
 * biome-specific fog colors (day, sunset, night) and optical densities, and exposes
 * zero-allocation Three.js uniforms for Terrain Chunks, SkyDome, and 3D Volumetric Fog.
 */
export class BiomeFogSystem {
  private static instance: BiomeFogSystem | null = null;

  // Current interpolated state (updated every frame in O(1) with zero heap allocations)
  public readonly currentDayColor = new THREE.Color('#dcf0ff');
  public readonly currentSunsetColor = new THREE.Color('#f2803c');
  public readonly currentNightColor = new THREE.Color('#09101f');
  public readonly currentInScatterColor = new THREE.Color('#fff4d6');
  public readonly currentActiveFogColor = new THREE.Color('#dcf0ff');

  public currentSkyHorizonBlend = 0.68;
  public currentNearMultiplier = 0.86;
  public currentFarMultiplier = 0.92;
  public currentBiomeHazeIntensity = 0.48;
  public currentMistDensityMultiplier = 1.18;
  public currentValleyMistBoost = 1.30;
  public currentVolumetricExtinction = 0.0036;
  public currentAnisotropyG = 0.66;
  public currentVerticalDriftSpeed = 0.06;
  public currentIslandFogWeight = 0.0;
  public isInfernoActive = false;

  // Target state computed from 5-point spatial biome sampling
  private readonly targetDayColor = new THREE.Color('#dcf0ff');
  private readonly targetSunsetColor = new THREE.Color('#f2803c');
  private readonly targetNightColor = new THREE.Color('#09101f');
  private readonly targetInScatterColor = new THREE.Color('#fff4d6');
  private targetSkyHorizonBlend = 0.68;
  private targetNearMultiplier = 0.86;
  private targetFarMultiplier = 0.92;
  private targetBiomeHazeIntensity = 0.48;
  private targetMistDensityMultiplier = 1.18;
  private targetValleyMistBoost = 1.30;
  private targetVolumetricExtinction = 0.0036;
  private targetAnisotropyG = 0.66;
  private targetVerticalDriftSpeed = 0.06;
  private targetIslandFogWeight = 0.0;

  // Active Inferno island geometry bounds (used by shader to confine fog strictly to the island)
  private targetIslandCenterX = 0;
  private targetIslandCenterZ = 0;
  private targetIslandRadius = 0;
  private targetIslandBottomY = -500;
  private targetIslandSurfaceY = -500;
  private targetIsCentralIsland = 0;
  private targetIsMiniIsland = 0;

  // Detected center biome metadata
  private detectedBiomeId = 'temperate_forest';
  private detectedBiomeName = 'Floresta Temperada';
  private detectedFogLabel = 'Bruma Silvestre Temperada';
  private detectedDayHex = '#84c2e8';

  private lastSampleGridX = -999999;
  private lastSampleGridY = -999999;
  private lastSampleGridZ = -999999;
  private lastSampleIsInferno = false;
  private isInitialized = false;

  // Shared GPU shader uniforms bound directly to ChunkManager, ProceduralSkyDome, etc.
  private readonly shaderUniforms = {
    uBiomeFogColor: { value: new THREE.Color('#84c2e8') },
    uBiomeDayHorizon: { value: new THREE.Color('#84c2e8') },
    uBiomeSunsetHorizon: { value: new THREE.Color('#f2803c') },
    uBiomeNightHorizon: { value: new THREE.Color('#09101f') },
    uBiomeInScatter: { value: new THREE.Color('#fff4d6') },
    uBiomeHorizonBlend: { value: 0.68 },
    uBiomeHazeIntensity: { value: 0.48 },
    uBiomeValleyMistBoost: { value: 1.30 },
    uBiomeFogNear: { value: 18.0 },
    uBiomeFogFar: { value: 180.0 },
    // x = centerX, y = centerZ, z = islandRadius, w = currentIslandFogWeight [0..1]
    uInfernoIslandBounds: { value: new THREE.Vector4(0, 0, 0, 0) },
    // x = bottomDisplayY, y = surfaceDisplayY, z = isCentralIsland (0/1), w = isMiniIsland (0/1)
    uInfernoIslandYBounds: { value: new THREE.Vector4(-500, -500, 0, 0) },
  };

  public static getInstance(): BiomeFogSystem {
    if (!this.instance) {
      this.instance = new BiomeFogSystem();
    }
    return this.instance;
  }

  public getShaderUniforms() {
    return this.shaderUniforms;
  }

  public getHUDInfo(): BiomeFogHUDInfo {
    return {
      biomeId: this.detectedBiomeId,
      biomeName: this.detectedBiomeName,
      fogLabel: this.detectedFogLabel,
      dayColorHex: this.detectedDayHex,
      activeColorHex: '#' + this.currentActiveFogColor.getHexString(),
      hazePercentage: Math.round(this.currentBiomeHazeIntensity * 100),
    };
  }

  /**
   * Resets spatial cache when switching worlds or seeds so the first frame snaps immediately to the new biome.
   */
  public resetCache(): void {
    this.lastSampleGridX = -999999;
    this.lastSampleGridY = -999999;
    this.lastSampleGridZ = -999999;
    this.isInitialized = false;
  }

  /**
   * Samples the biome at (worldX, worldZ, worldY) and its 4 cardinal neighbors to compute
   * spatially blended fog targets, then smoothly interpolates per frame.
   */
  public update(worldX: number, worldZ: number, delta: number, worldY?: number): void {
    const gridX = Math.floor(worldX) >> 1;
    const gridZ = Math.floor(worldZ) >> 1;
    const bedrockZeroY = getBedrockZeroInternalY();
    const inInferno = worldY !== undefined && worldY < bedrockZeroY + 0.5;
    this.isInfernoActive = inInferno;

    const displayY = inInferno && worldY !== undefined ? toDisplayY(worldY) : 0;
    const gridY = inInferno ? Math.floor(displayY) >> 2 : 0;

    const realmChanged = inInferno !== this.lastSampleIsInferno;
    const isLargeJump =
      !this.isInitialized ||
      realmChanged ||
      Math.abs(gridX - this.lastSampleGridX) > 32 ||
      Math.abs(gridZ - this.lastSampleGridZ) > 32 ||
      (inInferno && Math.abs(gridY - this.lastSampleGridY) > 16);

    if (
      gridX !== this.lastSampleGridX ||
      gridZ !== this.lastSampleGridZ ||
      (inInferno && gridY !== this.lastSampleGridY) ||
      realmChanged ||
      !this.isInitialized
    ) {
      this.lastSampleGridX = gridX;
      this.lastSampleGridY = gridY;
      this.lastSampleGridZ = gridZ;
      this.lastSampleIsInferno = inInferno;

      const bx = Math.floor(worldX);
      const bz = Math.floor(worldZ);

      let dayR = 0, dayG = 0, dayB = 0;
      let sunR = 0, sunG = 0, sunB = 0;
      let nigR = 0, nigG = 0, nigB = 0;
      let scatR = 0, scatG = 0, scatB = 0;
      let horizonBlend = 0;
      let nearMult = 0;
      let farMult = 0;
      let hazeInt = 0;
      let mistMult = 0;
      let valleyBoost = 0;
      let volExt = 0;
      let anisoG = 0;
      let vDrift = 0;
      let islWeightAccum = 0;
      let totalWeight = 0;

      for (let i = 0; i < SAMPLE_OFFSETS.length; i++) {
        const sample = SAMPLE_OFFSETS[i];
        try {
          const w = sample.weight;
          if (inInferno) {
            const islSample = sampleInfernoIslandFogAt(bx + sample.dx, displayY, bz + sample.dz);
            const islProfile = PARSED_PROFILES[islSample.biomeId] ?? PARSED_PROFILES.ermos_de_basalto;
            const voidP = INFERNO_VOID_PROFILE;
            const iw = islSample.onIsland ? islSample.islandFogWeight : 0.0;
            const vw = 1.0 - iw;

            if (i === 0) {
              if (islSample.onIsland && iw > 0.05) {
                this.detectedBiomeId = islProfile.biomeId;
                this.detectedBiomeName = islSample.biomeDisplayName;
                this.detectedFogLabel = islProfile.label;
                this.detectedDayHex = islProfile.dayColorHex;
                this.targetIslandCenterX = islSample.islandCenterX;
                this.targetIslandCenterZ = islSample.islandCenterZ;
                this.targetIslandRadius = islSample.islandRadius;
                this.targetIslandBottomY = islSample.bottomDisplayY;
                this.targetIslandSurfaceY = islSample.surfaceDisplayY;
                this.targetIsCentralIsland = islSample.isCentralIsland ? 1.0 : 0.0;
                this.targetIsMiniIsland = islSample.isMiniIsland ? 1.0 : 0.0;
              } else {
                this.detectedBiomeId = voidP.biomeId;
                this.detectedBiomeName = islSample.biomeDisplayName;
                this.detectedFogLabel = voidP.label;
                this.detectedDayHex = voidP.dayColorHex;
                this.targetIslandRadius = 0;
                this.targetIsCentralIsland = 0.0;
                this.targetIsMiniIsland = 0.0;
              }
            }

            dayR += (voidP.dayColor.r * vw + islProfile.dayColor.r * iw) * w;
            dayG += (voidP.dayColor.g * vw + islProfile.dayColor.g * iw) * w;
            dayB += (voidP.dayColor.b * vw + islProfile.dayColor.b * iw) * w;

            sunR += (voidP.sunsetColor.r * vw + islProfile.sunsetColor.r * iw) * w;
            sunG += (voidP.sunsetColor.g * vw + islProfile.sunsetColor.g * iw) * w;
            sunB += (voidP.sunsetColor.b * vw + islProfile.sunsetColor.b * iw) * w;

            nigR += (voidP.nightColor.r * vw + islProfile.nightColor.r * iw) * w;
            nigG += (voidP.nightColor.g * vw + islProfile.nightColor.g * iw) * w;
            nigB += (voidP.nightColor.b * vw + islProfile.nightColor.b * iw) * w;

            scatR += (voidP.inScatterColor.r * vw + islProfile.inScatterColor.r * iw) * w;
            scatG += (voidP.inScatterColor.g * vw + islProfile.inScatterColor.g * iw) * w;
            scatB += (voidP.inScatterColor.b * vw + islProfile.inScatterColor.b * iw) * w;

            horizonBlend += (voidP.skyHorizonBlend * vw + islProfile.skyHorizonBlend * iw) * w;
            nearMult += (voidP.nearMultiplier * vw + islProfile.nearMultiplier * iw) * w;
            farMult += (voidP.farMultiplier * vw + islProfile.farMultiplier * iw) * w;
            hazeInt += (voidP.biomeHazeIntensity * vw + islProfile.biomeHazeIntensity * iw) * w;
            mistMult += (voidP.mistDensityMultiplier * vw + islProfile.mistDensityMultiplier * iw) * w;
            valleyBoost += (voidP.valleyMistBoost * vw + islProfile.valleyMistBoost * iw) * w;
            volExt += (voidP.volumetricExtinction * vw + islProfile.volumetricExtinction * iw) * w;
            anisoG += (voidP.anisotropyG * vw + islProfile.anisotropyG * iw) * w;
            vDrift += (voidP.verticalDriftSpeed * vw + islProfile.verticalDriftSpeed * iw) * w;
            islWeightAccum += iw * w;
            totalWeight += w;
          } else {
            const sx = bx + sample.dx;
            const sz = bz + sample.dz;
            const col = getTerrainHeight(sx, sz);
            const profile = resolveBiomeFogProfile(
              col.biome.biome,
              col.biome.family,
              col.height,
              col.biome.snowProbability
            );
            const kfFog = sampleKingdomFieldAt(sx, sz);
            const kid = kfFog.dominantId;

            if (i === 0) {
              this.detectedBiomeId = profile.biomeId;
              this.detectedBiomeName =
                profile.biomeId === 'ocean'
                  ? 'Oceano / Costa'
                  : profile.biomeId === 'alpine_snow'
                  ? `${col.biome.displayName ?? col.biome.biome} (Alpino)`
                  : col.biome.displayName ?? col.biome.biome;
              this.detectedFogLabel = profile.label;
              this.detectedDayHex = profile.dayColorHex;
            }

            let nearMul = profile.nearMultiplier;
            let farMul = profile.farMultiplier;
            let hazeMul = profile.biomeHazeIntensity;
            let mistMul = profile.mistDensityMultiplier;
            let valleyMul = profile.valleyMistBoost;

            if (kid === 'yunling' || kid === 'tsukishiro') {
              mistMul *= 1.18;
              valleyMul *= 1.24;
              hazeMul = Math.min(0.92, hazeMul + 0.06);
            } else if (kid === 'ravenshire') {
              mistMul *= 1.15;
              hazeMul = Math.min(0.90, hazeMul + 0.06);
            } else if (kid === 'auriverde' || kid === 'suryagarh') {
              mistMul *= 1.14;
              valleyMul *= 1.14;
            } else if (kid === 'bellacorte' || kid === 'valdeoro') {
              nearMul *= 1.06;
              farMul *= 1.06;
              mistMul *= 0.85;
            } else if (kid === 'dar_al_nur') {
              hazeMul = Math.min(0.92, hazeMul + 0.06);
            }

            dayR += profile.dayColor.r * w;
            dayG += profile.dayColor.g * w;
            dayB += profile.dayColor.b * w;

            sunR += profile.sunsetColor.r * w;
            sunG += profile.sunsetColor.g * w;
            sunB += profile.sunsetColor.b * w;

            nigR += profile.nightColor.r * w;
            nigG += profile.nightColor.g * w;
            nigB += profile.nightColor.b * w;

            scatR += profile.inScatterColor.r * w;
            scatG += profile.inScatterColor.g * w;
            scatB += profile.inScatterColor.b * w;

            horizonBlend += profile.skyHorizonBlend * w;
            nearMult += nearMul * w;
            farMult += farMul * w;
            hazeInt += hazeMul * w;
            mistMult += mistMul * w;
            valleyBoost += valleyMul * w;
            volExt += profile.volumetricExtinction * w;
            anisoG += profile.anisotropyG * w;
            vDrift += profile.verticalDriftSpeed * w;
            totalWeight += w;
          }
        } catch {
          // Ignore transient uninitialized noise state
        }
      }

      if (totalWeight > 0) {
        const invW = 1.0 / totalWeight;
        this.targetDayColor.setRGB(dayR * invW, dayG * invW, dayB * invW);
        this.targetSunsetColor.setRGB(sunR * invW, sunG * invW, sunB * invW);
        this.targetNightColor.setRGB(nigR * invW, nigG * invW, nigB * invW);
        this.targetInScatterColor.setRGB(scatR * invW, scatG * invW, scatB * invW);
        this.targetSkyHorizonBlend = horizonBlend * invW;
        this.targetNearMultiplier = nearMult * invW;
        this.targetFarMultiplier = farMult * invW;
        this.targetBiomeHazeIntensity = hazeInt * invW;
        this.targetMistDensityMultiplier = mistMult * invW;
        this.targetValleyMistBoost = valleyBoost * invW;
        this.targetVolumetricExtinction = volExt * invW;
        this.targetAnisotropyG = anisoG * invW;
        this.targetVerticalDriftSpeed = vDrift * invW;
        this.targetIslandFogWeight = inInferno ? islWeightAccum * invW : 0.0;

        if (!this.isInitialized || isLargeJump) {
          this.isInitialized = true;
          this.currentDayColor.copy(this.targetDayColor);
          this.currentSunsetColor.copy(this.targetSunsetColor);
          this.currentNightColor.copy(this.targetNightColor);
          this.currentInScatterColor.copy(this.targetInScatterColor);
          this.currentSkyHorizonBlend = this.targetSkyHorizonBlend;
          this.currentNearMultiplier = this.targetNearMultiplier;
          this.currentFarMultiplier = this.targetFarMultiplier;
          this.currentBiomeHazeIntensity = this.targetBiomeHazeIntensity;
          this.currentMistDensityMultiplier = this.targetMistDensityMultiplier;
          this.currentValleyMistBoost = this.targetValleyMistBoost;
          this.currentVolumetricExtinction = this.targetVolumetricExtinction;
          this.currentAnisotropyG = this.targetAnisotropyG;
          this.currentVerticalDriftSpeed = this.targetVerticalDriftSpeed;
          this.currentIslandFogWeight = this.targetIslandFogWeight;
        }
      }
    }

    // Smooth temporal interpolation across frames when moving between biomes or islands
    const lerpFactor = Math.min(1.0, Math.max(0.01, delta * 3.2));
    this.currentDayColor.lerp(this.targetDayColor, lerpFactor);
    this.currentSunsetColor.lerp(this.targetSunsetColor, lerpFactor);
    this.currentNightColor.lerp(this.targetNightColor, lerpFactor);
    this.currentInScatterColor.lerp(this.targetInScatterColor, lerpFactor);

    this.currentSkyHorizonBlend = THREE.MathUtils.lerp(
      this.currentSkyHorizonBlend,
      this.targetSkyHorizonBlend,
      lerpFactor
    );
    this.currentNearMultiplier = THREE.MathUtils.lerp(
      this.currentNearMultiplier,
      this.targetNearMultiplier,
      lerpFactor
    );
    this.currentFarMultiplier = THREE.MathUtils.lerp(
      this.currentFarMultiplier,
      this.targetFarMultiplier,
      lerpFactor
    );
    this.currentBiomeHazeIntensity = THREE.MathUtils.lerp(
      this.currentBiomeHazeIntensity,
      this.targetBiomeHazeIntensity,
      lerpFactor
    );
    this.currentMistDensityMultiplier = THREE.MathUtils.lerp(
      this.currentMistDensityMultiplier,
      this.targetMistDensityMultiplier,
      lerpFactor
    );
    this.currentValleyMistBoost = THREE.MathUtils.lerp(
      this.currentValleyMistBoost,
      this.targetValleyMistBoost,
      lerpFactor
    );
    this.currentVolumetricExtinction = THREE.MathUtils.lerp(
      this.currentVolumetricExtinction,
      this.targetVolumetricExtinction,
      lerpFactor
    );
    this.currentAnisotropyG = THREE.MathUtils.lerp(
      this.currentAnisotropyG,
      this.targetAnisotropyG,
      lerpFactor
    );
    this.currentVerticalDriftSpeed = THREE.MathUtils.lerp(
      this.currentVerticalDriftSpeed,
      this.targetVerticalDriftSpeed,
      lerpFactor
    );
    this.currentIslandFogWeight = THREE.MathUtils.lerp(
      this.currentIslandFogWeight,
      this.targetIslandFogWeight,
      lerpFactor
    );

    // Sync shared GPU uniforms
    this.shaderUniforms.uBiomeDayHorizon.value.copy(this.currentDayColor);
    this.shaderUniforms.uBiomeSunsetHorizon.value.copy(this.currentSunsetColor);
    this.shaderUniforms.uBiomeNightHorizon.value.copy(this.currentNightColor);
    this.shaderUniforms.uBiomeInScatter.value.copy(this.currentInScatterColor);
    this.shaderUniforms.uBiomeHorizonBlend.value = this.currentSkyHorizonBlend;
    this.shaderUniforms.uBiomeHazeIntensity.value = this.currentBiomeHazeIntensity;
    this.shaderUniforms.uBiomeValleyMistBoost.value = this.currentValleyMistBoost;
    this.shaderUniforms.uInfernoIslandBounds.value.set(
      this.targetIslandCenterX,
      this.targetIslandCenterZ,
      this.targetIslandRadius,
      this.currentIslandFogWeight
    );
    this.shaderUniforms.uInfernoIslandYBounds.value.set(
      this.targetIslandBottomY,
      this.targetIslandSurfaceY,
      this.targetIsCentralIsland,
      this.targetIsMiniIsland
    );
  }

  /**
   * Synchronizes the final computed scene fog color and near/far distances into shared shader uniforms.
   */
  public syncSceneFog(activeColor: THREE.Color, near: number, far: number, hazeEnabled: boolean): void {
    this.currentActiveFogColor.copy(activeColor);
    this.shaderUniforms.uBiomeFogColor.value.copy(activeColor);
    this.shaderUniforms.uBiomeFogNear.value = near;
    this.shaderUniforms.uBiomeFogFar.value = far;
    if (!hazeEnabled) {
      this.shaderUniforms.uBiomeHazeIntensity.value = 0.0;
    }
  }
}
