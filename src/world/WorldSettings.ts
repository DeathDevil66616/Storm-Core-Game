/**
 * STORM CORE ENGINE — WORLD SETTINGS & GLOBAL GEOGRAPHIC GENERATION ARCHITECTURE
 *
 * Estrutura de configurações independentes e persistentes por mundo:
 * - Presets Geográficos Globais (Pangeia, Continental, Arquipélago, Pequena Ilha, Superplano)
 * - Parâmetros Geográficos Abstratos (continuidade, fragmentação, eixos, relevo, hidrografia)
 * - Perfil Superplano Configurável (altura da superfície, materiais e espessura das camadas, elementos naturais)
 * - Texturas (pacote ativo, filtragem, mipmap, anti-bleeding)
 * - Shaders & Atmosfera Visual (render distance, névoa 3D, nuvens volumétricas, greedy meshing, LOD)
 * - Configurações Globais (horário do dia, velocidade do ciclo, modo de jogo, HUDs)
 */

export type WorldGenerationPresetId =
  | 'pangea'
  | 'continental'
  | 'archipelago'
  | 'small_island'
  | 'superflat';

/**
 * Parâmetros geográficos abstratos consumidos pelo gerador global.
 * Os presets são convertidos nestes parâmetros sem criar geradores separados.
 */
export interface AbstractGeographicParams {
  // 1. Massas Terrestres e Macroestrutura
  attractorCount: number;          // Quantidade de centros tectônicos / massas principais
  primaryRadiusX: number;          // Raio base Leste-Oeste das massas principais (em blocos)
  primaryRadiusZ: number;          // Raio base Norte-Sul das massas principais (em blocos)
  attractorSpreadRadius: number;   // Distância máxima de espalhamento dos centros tectônicos
  minAttractorSeparation: number;  // Separação oceânica mínima entre grandes massas
  preferentialAxisAngle: number;   // Ângulo do eixo preferencial em radianos (0 = Norte-Sul)
  axisAnisotropy: number;          // Alongamento ao longo do eixo preferencial
  widthVariationStrength: number;  // Variação de largura ao longo da massa (istmos, expansões laterais)

  // 2. Continuidade, Fragmentação e Costas
  internalContinuity: number;      // 0.0 a 1.0: continuidade do interior continental
  globalFragmentation: number;     // 0.0 a 1.0: fragmentação global em ilhas e estreitos
  continentalBaseBias: number;     // Viés global terra vs oceano
  coastalIrregularity: number;     // Irregularidade costeira (baías, reentrâncias, cabos)
  peninsulaIntensity: number;      // Intensidade de penínsulas e expansões costeiras
  secondaryIslandDensity: number;  // Presença de ilhas secundárias, ilhotas e cadeias insulares
  islandClusterGrouping: number;   // Agrupamento espacial de ilhas vs vazios oceânicos (0.0 a 1.0)
  domainWarpAmplitude: number;     // Amplitude de deformação orgânica macro (em blocos)
  domainWarpFrequency: number;     // Frequência da deformação orgânica macro
  perimeterOceanStart: number;     // Início da transição para oceano perimetral (em blocos)
  perimeterOceanFalloff: number;   // Largura da transição oceânica perimetral (em blocos)
  inlandDistanceScale: number;     // Escala de normalização da distância continental interna

  // 3. Relevo e Amplitude Topográfica
  reliefIntensity: number;         // Intensidade global do relevo (0.0 a 1.5)
  maxAltitudeScale: number;        // Escala de variação de altitude máxima (0.0 a 1.3)
  mountainBeltAffinity: number;    // Afinidade e continuidade de cordilheiras (0.0 a 1.3)
  plateauAffinity: number;         // Afinidade de planaltos e chapadas (0.0 a 1.3)
  hillAffinity: number;            // Afinidade de colinas suaves (0.0 a 1.3)
  plainExtentBias: number;         // Preferência por planícies e terras baixas (0.0 a 1.3)
  coastalSlopeScale: number;       // Escala de transição costeira (praias/falésias)
  oceanDepthScale: number;         // Escala de profundidade batimétrica oceânica

  // 4. Hidrografia e Escala Ambiental
  riverFrequencyScale: number;     // Presença e continuidade de bacias fluviais
  lakeFrequencyScale: number;      // Presença de bacias lacustres interiores
  canyonRavineScale: number;       // Intensidade de cânions e ravinas
  climateScaleFactor: number;      // Fator de escala climática latitudinal
}

/**
 * Configuração dedicada para o modo Superplano.
 */
export interface SuperflatConfig {
  surfaceY: number;                  // Altura-base exata da superfície (ex: 4)
  surfaceBlock: string;              // Material superficial (ex: 'sc:grass_block')
  surfaceThickness: number;          // Espessura da camada superficial (ex: 1)
  subsoilBlock: string;              // Material da camada intermediária/subsolo (ex: 'sc:dirt')
  subsoilThickness: number;          // Profundidade/espessura da camada intermediária (ex: 4)
  deepBlock: string;                 // Material da camada profunda (ex: 'sc:stone')
  deepThickness: number;             // Profundidade da camada rochosa profunda (ex: 60)
  hasBedrockFloor: boolean;          // Se possui camada rochosa intransponível inferior (bedrock)
  bedrockThickness: number;          // Espessura da camada de bedrock (ex: 1)
  allowTerrainVariation: boolean;    // Permitir variações suaves de terreno (desativado por padrão)
  terrainVariationAmplitude: number; // Amplitude máxima em blocos quando variações estão ativas
  generateTrees: boolean;            // Gerar árvores (desativado por padrão no Superplano)
  generateVegetation: boolean;       // Gerar vegetação rasteira/flora (desativado por padrão)
  generateCaves: boolean;            // Gerar cavernas subterrâneas (desativado por padrão)
  generateWater: boolean;            // Gerar corpos d'água (desativado por padrão)
}

/**
 * Configuração consolidada de geração do mundo consumida pelo pipeline global e workers.
 */
export interface WorldGenerationConfig {
  presetId: WorldGenerationPresetId;
  isFlatMode: boolean;
  geographicParams: AbstractGeographicParams;
  superflatConfig: SuperflatConfig;
}

export interface WorldPresetMetadata {
  id: WorldGenerationPresetId;
  name: string;
  subtitle: string;
  description: string;
  highlights: string[];
}

export const WORLD_GENERATION_PRESETS: Record<WorldGenerationPresetId, WorldPresetMetadata> = {
  pangea: {
    id: 'pangea',
    name: 'Continente (14 Reinos)',
    subtitle: 'Padrão continental único — variação por Seed',
    description:
      'Continente canônico único com os 14 reinos e planícies, cordilheiras, baías e rios imutáveis. Cada seed varia exclusivamente os micro-relevos internos, posições de detalhes e a maneira de geração da vegetação.',
    highlights: ['14 Reinos Canônicos', 'Planícies & Montanhas Imutáveis', 'Micro-Relevos & Vegetação por Seed'],
  },
  continental: {
    id: 'continental',
    name: 'Continental',
    subtitle: 'Vários grandes continentes',
    description:
      'Duas a três grandes massas continentais separadas por oceanos, estreitos e mares interiores, cada uma com sua própria geografia, bacias hidrográficas e climas.',
    highlights: ['2 a 3 Grandes Continentes', 'Oceanos & Estreitos', 'Cadeias Insulares Secundárias'],
  },
  archipelago: {
    id: 'archipelago',
    name: 'Arquipélago',
    subtitle: 'Muitas ilhas distribuídas pelos oceanos',
    description:
      'Mundo predominantemente oceânico com grupos de ilhas grandes, médias e pequenas organizadas em arcos e cadeias insulares separados por mares e vazios oceânicos.',
    highlights: ['Alta Fragmentação Insular', 'Ilhas Grandes, Médias e Pequenas', 'Agrupamentos & Vazios Oceânicos'],
  },
  small_island: {
    id: 'small_island',
    name: 'Pequena Ilha',
    subtitle: 'Uma ilha principal no oceano',
    description:
      'Mundo concentrado em torno de uma única ilha principal de escala reduzida cercada por vasto oceano, com costas irregulares, ilhotas e relevo interno coerente.',
    highlights: ['1 Ilha Principal Isolada', 'Oceano Predominante', 'Escala Costeira & Relevo Coerente'],
  },
  superflat: {
    id: 'superflat',
    name: 'Superplano',
    subtitle: 'Terreno plano controlado',
    description:
      'Superfície horizontal contínua com altura-base e camadas subterrâneas configuráveis. Ideal para construção livre, testes, arquitetura e experiências criativas.',
    highlights: ['Altura & Camadas Configuráveis', 'Sem Elevações Inesperadas', 'Controle Total de Elementos'],
  },
};

export function createDefaultSuperflatConfig(): SuperflatConfig {
  return {
    surfaceY: 4,
    surfaceBlock: 'sc:grass_block',
    surfaceThickness: 1,
    subsoilBlock: 'sc:dirt',
    subsoilThickness: 4,
    deepBlock: 'sc:stone',
    deepThickness: 60,
    hasBedrockFloor: true,
    bedrockThickness: 1,
    allowTerrainVariation: false,
    terrainVariationAmplitude: 4,
    generateTrees: false,
    generateVegetation: false,
    generateCaves: false,
    generateWater: false,
  };
}

export function getPresetGeographicParams(presetId: WorldGenerationPresetId): AbstractGeographicParams {
  switch (presetId) {
    case 'pangea':
      return {
        attractorCount: 1,
        primaryRadiusX: 2150,
        primaryRadiusZ: 3500,
        attractorSpreadRadius: 280,
        minAttractorSeparation: 0,
        preferentialAxisAngle: 0.0, // Eixo Norte–Sul
        axisAnisotropy: 1.60,
        widthVariationStrength: 0.44,
        internalContinuity: 0.90,
        globalFragmentation: 0.12,
        continentalBaseBias: 0.18,
        coastalIrregularity: 0.78,
        peninsulaIntensity: 0.84,
        secondaryIslandDensity: 0.25,
        islandClusterGrouping: 0.55,
        domainWarpAmplitude: 860,
        domainWarpFrequency: 0.00022,
        perimeterOceanStart: 3850,
        perimeterOceanFalloff: 950,
        inlandDistanceScale: 0.42,
        reliefIntensity: 1.0,
        maxAltitudeScale: 1.0,
        mountainBeltAffinity: 1.0,
        plateauAffinity: 1.0,
        hillAffinity: 1.0,
        plainExtentBias: 1.0,
        coastalSlopeScale: 1.0,
        oceanDepthScale: 1.0,
        riverFrequencyScale: 1.0,
        lakeFrequencyScale: 1.0,
        canyonRavineScale: 1.0,
        climateScaleFactor: 1.0,
      };

    case 'continental':
      return {
        attractorCount: 3,
        primaryRadiusX: 1680,
        primaryRadiusZ: 1880,
        attractorSpreadRadius: 2350,
        minAttractorSeparation: 2250,
        preferentialAxisAngle: 0.25,
        axisAnisotropy: 1.25,
        widthVariationStrength: 0.38,
        internalContinuity: 0.84,
        globalFragmentation: 0.26,
        continentalBaseBias: 0.08,
        coastalIrregularity: 0.76,
        peninsulaIntensity: 0.76,
        secondaryIslandDensity: 0.46,
        islandClusterGrouping: 0.65,
        domainWarpAmplitude: 760,
        domainWarpFrequency: 0.00024,
        perimeterOceanStart: 4100,
        perimeterOceanFalloff: 850,
        inlandDistanceScale: 0.35,
        reliefIntensity: 1.0,
        maxAltitudeScale: 1.0,
        mountainBeltAffinity: 1.0,
        plateauAffinity: 1.0,
        hillAffinity: 1.0,
        plainExtentBias: 1.0,
        coastalSlopeScale: 1.0,
        oceanDepthScale: 1.0,
        riverFrequencyScale: 1.0,
        lakeFrequencyScale: 1.0,
        canyonRavineScale: 1.0,
        climateScaleFactor: 1.0,
      };

    case 'archipelago':
      return {
        attractorCount: 7,
        primaryRadiusX: 1020,
        primaryRadiusZ: 1120,
        attractorSpreadRadius: 3250,
        minAttractorSeparation: 1320,
        preferentialAxisAngle: 0.4,
        axisAnisotropy: 1.35,
        widthVariationStrength: 0.48,
        internalContinuity: 0.32,
        globalFragmentation: 0.86,
        continentalBaseBias: -0.22,
        coastalIrregularity: 0.84,
        peninsulaIntensity: 0.72,
        secondaryIslandDensity: 0.92,
        islandClusterGrouping: 0.86,
        domainWarpAmplitude: 580,
        domainWarpFrequency: 0.00032,
        perimeterOceanStart: 4250,
        perimeterOceanFalloff: 750,
        inlandDistanceScale: 0.19,
        reliefIntensity: 0.92,
        maxAltitudeScale: 0.88,
        mountainBeltAffinity: 0.85,
        plateauAffinity: 0.70,
        hillAffinity: 1.10,
        plainExtentBias: 0.85,
        coastalSlopeScale: 1.15,
        oceanDepthScale: 1.05,
        riverFrequencyScale: 0.65,
        lakeFrequencyScale: 0.75,
        canyonRavineScale: 0.65,
        climateScaleFactor: 1.15,
      };

    case 'small_island':
      return {
        attractorCount: 1,
        primaryRadiusX: 640,
        primaryRadiusZ: 760,
        attractorSpreadRadius: 90,
        minAttractorSeparation: 0,
        preferentialAxisAngle: -0.2,
        axisAnisotropy: 1.28,
        widthVariationStrength: 0.46,
        internalContinuity: 0.86,
        globalFragmentation: 0.16,
        continentalBaseBias: -0.35,
        coastalIrregularity: 0.82,
        peninsulaIntensity: 0.80,
        secondaryIslandDensity: 0.34,
        islandClusterGrouping: 0.75,
        domainWarpAmplitude: 310,
        domainWarpFrequency: 0.00045,
        perimeterOceanStart: 1650,
        perimeterOceanFalloff: 900,
        inlandDistanceScale: 0.21,
        reliefIntensity: 0.85,
        maxAltitudeScale: 0.78,
        mountainBeltAffinity: 0.82,
        plateauAffinity: 0.65,
        hillAffinity: 1.10,
        plainExtentBias: 0.95,
        coastalSlopeScale: 1.10,
        oceanDepthScale: 1.05,
        riverFrequencyScale: 0.75,
        lakeFrequencyScale: 0.80,
        canyonRavineScale: 0.60,
        climateScaleFactor: 2.1,
      };

    case 'superflat':
      return {
        attractorCount: 1,
        primaryRadiusX: 5120,
        primaryRadiusZ: 5120,
        attractorSpreadRadius: 0,
        minAttractorSeparation: 0,
        preferentialAxisAngle: 0,
        axisAnisotropy: 1.0,
        widthVariationStrength: 0,
        internalContinuity: 1.0,
        globalFragmentation: 0.0,
        continentalBaseBias: 1.0,
        coastalIrregularity: 0.0,
        peninsulaIntensity: 0.0,
        secondaryIslandDensity: 0.0,
        islandClusterGrouping: 0.0,
        domainWarpAmplitude: 0,
        domainWarpFrequency: 0.0002,
        perimeterOceanStart: 99999,
        perimeterOceanFalloff: 1000,
        inlandDistanceScale: 0.40,
        reliefIntensity: 0.0,
        maxAltitudeScale: 0.0,
        mountainBeltAffinity: 0.0,
        plateauAffinity: 0.0,
        hillAffinity: 0.0,
        plainExtentBias: 1.0,
        coastalSlopeScale: 1.0,
        oceanDepthScale: 0.0,
        riverFrequencyScale: 0.0,
        lakeFrequencyScale: 0.0,
        canyonRavineScale: 0.0,
        climateScaleFactor: 1.0,
      };
  }
}

export function buildWorldGenerationConfig(
  presetId: WorldGenerationPresetId = 'pangea',
  customGeoParams?: Partial<AbstractGeographicParams>,
  customSuperflat?: Partial<SuperflatConfig>
): WorldGenerationConfig {
  const baseGeo = getPresetGeographicParams(presetId);
  const baseFlat = createDefaultSuperflatConfig();
  return {
    presetId,
    isFlatMode: presetId === 'superflat',
    geographicParams: customGeoParams ? { ...baseGeo, ...customGeoParams } : baseGeo,
    superflatConfig: customSuperflat ? { ...baseFlat, ...customSuperflat } : baseFlat,
  };
}

// ============================================================================
// ACTIVE RUNTIME WORLD GENERATION CONFIG (MAIN THREAD + WORKER SYNCHRONIZED)
// ============================================================================
var activeWorldGenConfig: WorldGenerationConfig | undefined = undefined;
var activeWorldGenSignature: string | undefined = undefined;
type WorldGenConfigListener = (config: WorldGenerationConfig) => void;
var worldGenListeners: WorldGenConfigListener[] | undefined = undefined;

export function getWorldGenerationConfig(): WorldGenerationConfig {
  if (!activeWorldGenConfig) {
    activeWorldGenConfig = buildWorldGenerationConfig('pangea');
    activeWorldGenSignature = JSON.stringify(activeWorldGenConfig);
  }
  return activeWorldGenConfig;
}

export function setWorldGenerationConfig(config: WorldGenerationConfig): boolean {
  if (!config || !config.presetId) return false;
  if (!activeWorldGenConfig) {
    activeWorldGenConfig = buildWorldGenerationConfig('pangea');
    activeWorldGenSignature = JSON.stringify(activeWorldGenConfig);
  }
  const normalized = buildWorldGenerationConfig(
    config.presetId,
    config.geographicParams,
    config.superflatConfig
  );
  const sig = JSON.stringify(normalized);
  if (sig === activeWorldGenSignature) {
    return false;
  }
  activeWorldGenConfig = normalized;
  activeWorldGenSignature = sig;
  if (worldGenListeners) {
    for (let i = 0; i < worldGenListeners.length; i++) {
      worldGenListeners[i](activeWorldGenConfig);
    }
  }
  return true;
}

export function registerWorldGenConfigListener(listener: WorldGenConfigListener): void {
  if (!worldGenListeners) {
    worldGenListeners = [];
  }
  worldGenListeners.push(listener);
}

import {
  ShaderPackId,
  ShaderPackSettings,
  ShadowQualityPresetId,
  isValidShadowQualityPreset,
} from './shaders/types';
import { DEFAULT_MAX_ENTITIES, sanitizeMaxEntities } from './EntityPopulationManager';

export interface WorldSettings {
  // Geração Geográfica Global do Mundo
  worldPreset: WorldGenerationPresetId;
  geographicParams: AbstractGeographicParams;
  superflatConfig: SuperflatConfig;

  // Texturas do Mundo
  texturePackId: string | null; // null = Padrão Storm Core
  textureResolution?: 16 | 32 | 64;
  textureFiltering: 'nearest' | 'linear';
  textureMipmap: boolean;
  textureAntiBleeding: boolean;

  // Shaders, Sombras & Atmosfera Visual
  shadowsEnabled: boolean;
  shadowQuality: ShadowQualityPresetId;
  shadowIntensity: number;
  shaderPackId?: ShaderPackId;
  shaderSettings?: Partial<ShaderPackSettings>;
  graphicsPreset?: 'low' | 'medium' | 'high' | 'ultra' | 'extreme';
  renderDistance: number;
  horizonDistance?: number;
  distantVegetationDensity?: number;
  greedyMeshingEnabled: boolean;
  lodDistanceFactor: number;
  foliageMovementEnabled: boolean;
  waterMovementEnabled: boolean;
  antiAliasingEnabled: boolean;
  antiAliasingLevel: number;
  vegetationEnabled: boolean;
  grassDensity: number;
  executionProfile: 'balanced' | 'diagnostic' | 'memory_saver' | 'high_load';
  adaptiveQualityEnabled: boolean;
  distanceFogEnabled: boolean;
  distanceFogIntensity: number;
  realisticFog3DEnabled: boolean;
  realisticFog3DDensity: number;
  realisticFog3DHeightBase: number;
  realisticFog3DFalloff: number;
  realisticFog3DSunScattering: boolean;
  realisticFog3DGroundMist: boolean;
  volumetricMistV2Migrated?: boolean;
  volumetricCloudsEnabled: boolean;
  volumetricCloudsQuality: 'fast' | 'realistic' | 'ultra';
  volumetricCloudsDensity: number;
  volumetricCloudsAltitude: number;
  volumetricCloudsThickness?: number;
  volumetricCloudsCoverage?: number;
  volumetricCloudsSpeed: number;
  volumetricCloudsPreset?: 'few_clouds' | 'many_clouds' | 'overcast_dry' | 'overcast_rainy';
  volumetricCloudsAutoTransition?: boolean;

  // Limite de Entidades & Ecossistema
  maxEntities: number;

  // Configurações Globais / Gameplay
  timeOfDay: number; // 0.0 a 1.0 (0.25 = 06:00 amanhecer, 0.5 = 12:00 meio dia, 0.75 = 18:00 entardecer, 0.0/1.0 = 00:00 meia noite)
  dayCycleSpeed: number; // 1.0 = normal (5 min), 0.0 = tempo congelado, 0.5 = lento, 2.0 = rápido
  gameMode: 'creative' | 'survival';
  difficulty: 'peaceful' | 'easy' | 'normal' | 'hard';
  blockDropsEnabled: boolean;
  showDebugOverlay: boolean;
  showCoordinatesHud: boolean;
  showCompassHud: boolean;
  showThermometerHud: boolean;
  showWailaHud: boolean;
  showCrosshair: boolean;
  showHotbar: boolean;
  showTouchControls: boolean;
  showTopControls: boolean;
}

export function createDefaultWorldSettings(
  presetId: WorldGenerationPresetId = 'pangea',
  customGeoParams?: Partial<AbstractGeographicParams>,
  customSuperflat?: Partial<SuperflatConfig>
): WorldSettings {
  const genConfig = buildWorldGenerationConfig(presetId, customGeoParams, customSuperflat);
  return {
    worldPreset: genConfig.presetId,
    geographicParams: genConfig.geographicParams,
    superflatConfig: genConfig.superflatConfig,

    texturePackId: null,
    textureResolution: 16,
    textureFiltering: 'nearest',
    textureMipmap: false,
    textureAntiBleeding: true,

    shadowsEnabled: false,
    shadowQuality: 'moderate',
    shadowIntensity: 1.0,
    shaderPackId: 'vanilla_plus',
    graphicsPreset: 'medium',

    renderDistance: 8,
    horizonDistance: 44,
    distantVegetationDensity: 1.0,
    greedyMeshingEnabled: true,
    lodDistanceFactor: 0.5,
    foliageMovementEnabled: false,
    waterMovementEnabled: true,
    antiAliasingEnabled: true,
    antiAliasingLevel: 2,
    vegetationEnabled: true,
    grassDensity: 1.0,
    executionProfile: 'balanced',
    adaptiveQualityEnabled: true,
    distanceFogEnabled: false,
    distanceFogIntensity: 0.0,
    realisticFog3DEnabled: true,
    realisticFog3DDensity: 1.0,
    realisticFog3DHeightBase: 64,
    realisticFog3DFalloff: 0.028,
    realisticFog3DSunScattering: true,
    realisticFog3DGroundMist: true,
    volumetricMistV2Migrated: true,
    volumetricCloudsEnabled: true,
    volumetricCloudsQuality: 'realistic',
    volumetricCloudsDensity: 0.85,
    volumetricCloudsAltitude: 175,
    volumetricCloudsThickness: 120,
    volumetricCloudsCoverage: 0.52,
    volumetricCloudsSpeed: 1.0,
    volumetricCloudsPreset: 'few_clouds',
    volumetricCloudsAutoTransition: true,

    maxEntities: DEFAULT_MAX_ENTITIES,

    timeOfDay: 0.35, // Meio da manhã (~08:30)
    dayCycleSpeed: 1.0,
    gameMode: 'survival',
    difficulty: 'normal',
    blockDropsEnabled: true,
    showDebugOverlay: true,
    showCoordinatesHud: true,
    showCompassHud: true,
    showThermometerHud: true,
    showWailaHud: true,
    showCrosshair: true,
    showHotbar: true,
    showTouchControls: true,
    showTopControls: true,
  };
}

export function ensureWorldSettings(existing?: Partial<WorldSettings>): WorldSettings {
  const presetId: WorldGenerationPresetId =
    existing?.worldPreset && WORLD_GENERATION_PRESETS[existing.worldPreset]
      ? existing.worldPreset
      : 'pangea';
  const defaults = createDefaultWorldSettings(
    presetId,
    existing?.geographicParams,
    existing?.superflatConfig
  );
  if (!existing) return defaults;

  return {
    ...defaults,
    ...existing,
    worldPreset: presetId,
    geographicParams: {
      ...getPresetGeographicParams(presetId),
      ...(existing.geographicParams || {}),
    },
    superflatConfig: {
      ...createDefaultSuperflatConfig(),
      ...(existing.superflatConfig || {}),
    },
    shadowsEnabled:
      typeof existing.shadowsEnabled === 'boolean'
        ? existing.shadowsEnabled
        : defaults.shadowsEnabled,
    shadowQuality: isValidShadowQualityPreset(existing.shadowQuality)
      ? existing.shadowQuality
      : defaults.shadowQuality,
    shadowIntensity:
      typeof existing.shadowIntensity === 'number' && !isNaN(existing.shadowIntensity)
        ? Math.max(0, Math.min(1.8, existing.shadowIntensity))
        : defaults.shadowIntensity,
    textureResolution:
      existing.textureResolution === 16 ||
      existing.textureResolution === 32 ||
      existing.textureResolution === 64
        ? existing.textureResolution
        : defaults.textureResolution,
    foliageMovementEnabled:
      typeof existing.foliageMovementEnabled === 'boolean'
        ? existing.foliageMovementEnabled
        : defaults.foliageMovementEnabled,
    waterMovementEnabled:
      typeof existing.waterMovementEnabled === 'boolean'
        ? existing.waterMovementEnabled
        : defaults.waterMovementEnabled,
    antiAliasingEnabled:
      typeof existing.antiAliasingEnabled === 'boolean'
        ? existing.antiAliasingEnabled
        : defaults.antiAliasingEnabled,
    antiAliasingLevel:
      typeof existing.antiAliasingLevel === 'number' && !isNaN(existing.antiAliasingLevel)
        ? Math.max(0, Math.min(8, Math.round(existing.antiAliasingLevel)))
        : defaults.antiAliasingLevel,
    vegetationEnabled:
      typeof existing.vegetationEnabled === 'boolean'
        ? existing.vegetationEnabled
        : defaults.vegetationEnabled,
    grassDensity:
      typeof existing.grassDensity === 'number' && !isNaN(existing.grassDensity)
        ? Math.max(0, Math.min(2.0, existing.grassDensity))
        : defaults.grassDensity,
    executionProfile:
      existing.executionProfile === 'balanced' ||
      existing.executionProfile === 'diagnostic' ||
      existing.executionProfile === 'memory_saver' ||
      existing.executionProfile === 'high_load'
        ? existing.executionProfile
        : defaults.executionProfile,
    adaptiveQualityEnabled:
      typeof existing.adaptiveQualityEnabled === 'boolean'
        ? existing.adaptiveQualityEnabled
        : defaults.adaptiveQualityEnabled,
    showDebugOverlay:
      typeof existing.showDebugOverlay === 'boolean'
        ? existing.showDebugOverlay
        : defaults.showDebugOverlay,
    showCoordinatesHud:
      typeof existing.showCoordinatesHud === 'boolean'
        ? existing.showCoordinatesHud
        : defaults.showCoordinatesHud,
    showCompassHud:
      typeof existing.showCompassHud === 'boolean'
        ? existing.showCompassHud
        : defaults.showCompassHud,
    showThermometerHud:
      typeof existing.showThermometerHud === 'boolean'
        ? existing.showThermometerHud
        : defaults.showThermometerHud,
    showWailaHud:
      typeof existing.showWailaHud === 'boolean'
        ? existing.showWailaHud
        : defaults.showWailaHud,
    showCrosshair:
      typeof existing.showCrosshair === 'boolean'
        ? existing.showCrosshair
        : defaults.showCrosshair,
    showHotbar:
      typeof existing.showHotbar === 'boolean'
        ? existing.showHotbar
        : defaults.showHotbar,
    showTouchControls:
      typeof existing.showTouchControls === 'boolean'
        ? existing.showTouchControls
        : defaults.showTouchControls,
    showTopControls:
      typeof existing.showTopControls === 'boolean'
        ? existing.showTopControls
        : defaults.showTopControls,
    maxEntities:
      typeof existing.maxEntities === 'number' && !isNaN(existing.maxEntities)
        ? sanitizeMaxEntities(existing.maxEntities)
        : defaults.maxEntities,
    // Garantir tipos válidos
    timeOfDay: typeof existing.timeOfDay === 'number' && !isNaN(existing.timeOfDay)
      ? Math.max(0, Math.min(1, existing.timeOfDay))
      : defaults.timeOfDay,
    dayCycleSpeed: typeof existing.dayCycleSpeed === 'number' && !isNaN(existing.dayCycleSpeed)
      ? Math.max(0, Math.min(5, existing.dayCycleSpeed))
      : defaults.dayCycleSpeed,
    renderDistance: typeof existing.renderDistance === 'number'
      ? Math.max(2, Math.min(32, existing.renderDistance))
      : defaults.renderDistance,
    horizonDistance: typeof existing.horizonDistance === 'number' && !isNaN(existing.horizonDistance)
      ? Math.max(8, Math.min(80, Math.round(existing.horizonDistance)))
      : defaults.horizonDistance,
    distantVegetationDensity:
      typeof existing.distantVegetationDensity === 'number' && !isNaN(existing.distantVegetationDensity)
        ? Math.max(0, Math.min(1.5, existing.distantVegetationDensity))
        : defaults.distantVegetationDensity,
    realisticFog3DEnabled:
      existing.volumetricMistV2Migrated === true && typeof existing.realisticFog3DEnabled === 'boolean'
        ? existing.realisticFog3DEnabled
        : defaults.realisticFog3DEnabled,
    volumetricMistV2Migrated: true,
    realisticFog3DDensity:
      typeof existing.realisticFog3DDensity === 'number' && !isNaN(existing.realisticFog3DDensity)
        ? Math.min(
            2.5,
            Math.max(
              0.2,
              existing.realisticFog3DDensity < 0.1
                ? existing.realisticFog3DDensity / 0.018
                : existing.realisticFog3DDensity
            )
          )
        : defaults.realisticFog3DDensity,
    realisticFog3DHeightBase:
      typeof existing.realisticFog3DHeightBase === 'number' && !isNaN(existing.realisticFog3DHeightBase)
        ? Math.min(140, Math.max(30, existing.realisticFog3DHeightBase))
        : defaults.realisticFog3DHeightBase,
    realisticFog3DFalloff:
      typeof existing.realisticFog3DFalloff === 'number' && !isNaN(existing.realisticFog3DFalloff)
        ? Math.min(0.08, Math.max(0.005, existing.realisticFog3DFalloff))
        : defaults.realisticFog3DFalloff,
  };
}

export function extractWorldGenerationConfig(settings?: Partial<WorldSettings>): WorldGenerationConfig {
  const ensured = ensureWorldSettings(settings);
  return buildWorldGenerationConfig(
    ensured.worldPreset,
    ensured.geographicParams,
    ensured.superflatConfig
  );
}

