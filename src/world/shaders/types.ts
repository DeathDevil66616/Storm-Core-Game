/**
 * STORM CORE SHADER PIPELINE — TYPES & PRESETS
 * 
 * Suporte completo a shaders de estilo Minecraft (BSL, Complementary, Sildur's, Cel-Shading)
 * executando de maneira coerente e com alta performance no Three.js / WebGL.
 */

export type ShaderPackId = 
  | 'vanilla_plus'
  | 'bsl_vibrant'
  | 'complementary_reimagined'
  | 'sildurs_vibrant'
  | 'anime_cel_shading'
  | 'retro_nostalgia_16bit'
  | 'custom';

export type ShadowQualityPresetId =
  | 'ultra_light'
  | 'light'
  | 'moderate'
  | 'detailed'
  | 'ultra';

export interface ShadowQualityPresetConfig {
  id: ShadowQualityPresetId;
  label: string;
  shortLabel: string;
  description: string;
  costLabel: string;
  mapSize: number;
  filterType: 'basic' | 'pcf' | 'pcf_soft';
  frustumHalfSize: number;
  cameraFar: number;
  chunkShadowMaxDist: number;
  updateIntervalFrames: number;
  snapGridBlocks: number;
  bias: number;
  normalBias: number;
  castEntities: boolean;
}

export const SHADOW_QUALITY_ORDER: ShadowQualityPresetId[] = [
  'ultra_light',
  'light',
  'moderate',
  'detailed',
  'ultra',
];

export const SHADOW_QUALITY_PRESETS: Record<ShadowQualityPresetId, ShadowQualityPresetConfig> = {
  ultra_light: {
    id: 'ultra_light',
    label: 'Ultra leve',
    shortLabel: 'Ultra leve',
    description: 'Sombras minimamente detalhadas e com quase 0 custo para o desempenho.',
    costLabel: 'Quase 0 Custo',
    mapSize: 256,
    filterType: 'basic',
    frustumHalfSize: 18,
    cameraFar: 65,
    chunkShadowMaxDist: 0.85,
    updateIntervalFrames: 30,
    snapGridBlocks: 4.0,
    bias: -0.0012,
    normalBias: 0.05,
    castEntities: false,
  },
  light: {
    id: 'light',
    label: 'Leve',
    shortLabel: 'Leve',
    description: 'Sombras suaves e otimizadas com custo muito baixo para o desempenho.',
    costLabel: 'Custo Muito Baixo',
    mapSize: 768,
    filterType: 'pcf_soft',
    frustumHalfSize: 30,
    cameraFar: 95,
    chunkShadowMaxDist: 1.25,
    updateIntervalFrames: 8,
    snapGridBlocks: 2.0,
    bias: -0.00055,
    normalBias: 0.024,
    castEntities: true,
  },
  moderate: {
    id: 'moderate',
    label: 'Moderado',
    shortLabel: 'Moderado',
    description: 'Sombras suaves e naturais com boa cobertura e custo equilibrado.',
    costLabel: 'Custo Moderado',
    mapSize: 1024,
    filterType: 'pcf_soft',
    frustumHalfSize: 38,
    cameraFar: 120,
    chunkShadowMaxDist: 1.65,
    updateIntervalFrames: 6,
    snapGridBlocks: 1.5,
    bias: -0.00048,
    normalBias: 0.022,
    castEntities: true,
  },
  detailed: {
    id: 'detailed',
    label: 'Detalhado',
    shortLabel: 'Detalhado',
    description: 'Sombras detalhadas com definição suave, nitidez equilibrada e alcance ampliado.',
    costLabel: 'Custo Alto',
    mapSize: 1536,
    filterType: 'pcf_soft',
    frustumHalfSize: 50,
    cameraFar: 155,
    chunkShadowMaxDist: 2.2,
    updateIntervalFrames: 4,
    snapGridBlocks: 1.0,
    bias: -0.00042,
    normalBias: 0.02,
    castEntities: true,
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    shortLabel: 'Ultra',
    description: 'Sombras com qualidades máximas, alta resolução (2048px) e filtragem suave PCFSoft.',
    costLabel: 'Qualidade Máxima',
    mapSize: 2048,
    filterType: 'pcf_soft',
    frustumHalfSize: 64,
    cameraFar: 185,
    chunkShadowMaxDist: 3.0,
    updateIntervalFrames: 2,
    snapGridBlocks: 0.5,
    bias: -0.00035,
    normalBias: 0.016,
    castEntities: true,
  },
};

export function isValidShadowQualityPreset(val: unknown): val is ShadowQualityPresetId {
  return (
    val === 'ultra_light' ||
    val === 'light' ||
    val === 'moderate' ||
    val === 'detailed' ||
    val === 'ultra'
  );
}

export interface ShaderPackSettings {
  id: ShaderPackId;
  name: string;
  author: string;
  description: string;
  enabled: boolean;

  // Dynamic Shadows Configuration (Off by default)
  shadowsEnabled: boolean;
  shadowQuality: ShadowQualityPresetId;
  
  // Waving Foliage (Vento dinâmico nas folhas e grama)
  wavingFoliage: boolean;
  wavingSpeed: number; // 0.5 to 3.0
  wavingAmplitude: number; // 0.05 to 0.4

  // Water Simulation
  waterShaders: boolean;
  waterWaves: boolean;
  waterTransparency: number; // 0.2 to 0.95
  waterCaustics: boolean;
  waterDepthAbsorption: boolean;

  // Atmospheric & Lighting (Real-Time Shader Controls)
  lightingIntensity: number; // 0.3 to 2.0 (Direct & scene illumination multiplier)
  brightness: number; // -0.35 to 0.35 (Real-time exposure / brightness offset)
  contrast: number; // 0.5 to 1.8 (Real-time tonal contrast)
  shadowIntensity: number; // 0.0 to 1.8 (Shadow depth & AO intensity)
  colorWarmth: number; // -1.0 (Cool Blue) to +1.0 (Warm Golden)
  bloomIntensity: number; // 0.0 to 1.5 (Highlight glow intensity)
  godRaysEnabled: boolean;
  godRaysIntensity: number; // 0.1 to 1.5
  bloomEffect: boolean;
  tonemapping: 'ACES' | 'Reinhard' | 'Cineon' | 'Linear';
  colorSaturation: number; // 0.0 to 2.0
  vibrance: number; // 0.5 to 1.8
  sunColorTint: string; // Hex color for direct sunlight
  shadowColorTint: string; // Hex color for ambient shadows

  // Post-Processing / Stylized
  celShading: boolean;
  outlineEffect: boolean;
  retroDithering: boolean;
}

