/**
 * STORM CORE ENGINE — RENDERABLE ASSETS & VEGETATION ARCHITECTURE
 * 
 * Camada de abstração arquitetural para elementos renderizáveis no Storm Core:
 * Separação entre IDENTIDADE DO ELEMENTO, GEOMETRIA, MATERIAL, TEXTURA e RENDER TYPE.
 * 
 * Hierarquia conceitual:
 * BLOCK / VEGETATION ID
 *         ↓
 * RENDERABLE DEFINITION
 *         ↓
 * RENDER TYPE (VOXEL | PROCEDURAL_FLORA | CUSTOM_MODEL)
 *         ↓
 * RENDERER (Greedy Meshing / Procedural Builder / Custom Geometry Builder)
 */

export type RenderType = 'VOXEL' | 'PROCEDURAL_FLORA' | 'CUSTOM_MODEL';

// ============================================================================
// 0. DECOUPLED VEGETATION RENDER ARCHITECTURE (PROMPT 3)
// ============================================================================

export type GeometryStrategyType =
  | 'CROSS_QUAD'                 // Duas faces diagonais cruzadas (X) em 45 e 135 graus
  | 'TRIPLE_CROSS'               // Três faces cruzadas (*) em 0, 60 e 120 graus para folhagens densas
  | 'VOLUMETRIC_BOXES'           // Conjunto de caixas 3D compostas (estilo caule, estames, espinhos)
  | 'PROCEDURAL_BRANCHES'        // Hastes e galhos procedurais ramificados
  | 'PROCEDURAL_3D'              // Procedural 3D vegetation models
  | 'SPRITE_BILLBOARD'           // Quads alinhados a eixos ou orientados (placas verticais)
  | 'CUSTOM_COMPILED_GEOMETRY'   // Malha customizada já compilada
  | 'VOXEL_FALLBACK';            // Fallback de bloco sólido cúbico padrão

export type UVStrategyType =
  | 'ATLAS_TILE_UV'              // UV indexado via slot linear no TextureAtlas
  | 'INDEPENDENT_TEXTURE_UV'     // UV completo (0.0..1.0) para texturas desacopladas do atlas de blocos
  | 'NORMALIZED_QUAD_UV'         // UV normalizado relativo por face/quad
  | 'REPEAT_UV'                  // UV com repetição/tiling configurável
  | 'CLAMP_UV'                   // UV restrito com clamp de bordas
  | 'PROCEDURAL_UV_MAPPER';      // Função procedural de mapeamento calculada por face

export type VegetationAlphaMode = 'OPAQUE' | 'CUTOUT' | 'BLEND';

export type VegetationRenderPipelineHint = 
  | 'TERRAIN_BATCH'              // Integrado ao buffer do chunk (alto desempenho)
  | 'VEGETATION_ALPHA_BATCH'     // Buffer dedicado com alpha cutout/blending
  | 'CUSTOM_MESH';               // Mesh Three.js independente

export interface TextureReference {
  /** Modo de referência da textura */
  type: 'target' | 'assetId' | 'atlasTile' | 'direct';
  /** Target universal (ex: 'vegetation:sc:fern', 'texture:sc:poppy') */
  target?: string;
  /** Identificador de TextureAsset no sistema */
  assetId?: string;
  /** Índice de fallback no TextureAtlas de blocos */
  atlasTile?: number;
  /** URL direta ou data URI (se aplicável) */
  url?: string;
  /** Fallback encadeado caso a textura principal não esteja carregada */
  fallback?: TextureReference;
}

export interface UVStrategyConfig {
  strategy: UVStrategyType;
  /** Índice do tile de atlas (se ATLAS_TILE_UV) */
  atlasTileId?: number;
  /** Deslocamento UV [uOffset, vOffset] */
  uvOffset?: [number, number];
  /** Escala UV [uScale, vScale] */
  uvScale?: [number, number];
  /** Inverter coordenadas V */
  flipV?: boolean;
}

export interface MaterialReference {
  id: string;
  alphaMode: VegetationAlphaMode;
  alphaCutoff?: number;
  doubleSided?: boolean;
  roughness?: number;
  metalness?: number;
  emissiveHex?: string;
  emissiveIntensity?: number;
  tintMultiplier?: [number, number, number];
  windSway?: {
    enabled: boolean;
    intensity?: number;
    frequency?: number;
  };
}

export interface VegetationTransform {
  offset?: [number, number, number];
  scale?: [number, number, number] | number;
  rotationY?: number;
  randomJitter?: boolean;
  randomScaleRange?: [number, number];
}

export interface VegetationRenderDefinition {
  /** Identificador único da definição de renderização (ex: 'veg_render_fern') */
  id: string;
  /** Target canônico associado (ex: 'vegetation:sc:fern') */
  target: string;
  /** ID numérico associado ao BlockRegistry (se mapeado para um bloco da geração do mundo) */
  blockId?: number;
  /** Estratégia geométrica de renderização */
  geometryStrategy: GeometryStrategyType;
  /** Parâmetros específicos da geometria */
  geometryConfig?: {
    width?: number;
    height?: number;
    crossAngle?: number;
    doubleSided?: boolean;
    boxes?: Array<{
      rx0: number; rx1: number;
      ry0: number; ry1: number;
      rz0: number; rz1: number;
      tileId?: number;
      rMult?: number; gMult?: number; bMult?: number;
      omitBottom?: boolean;
    }>;
    branchCount?: number;
    stemRadius?: number;
    procedural3DType?: 'flower' | 'grass' | 'fern' | 'shrub' | 'bush' | 'sapling' | 'cactus' | 'cane' | 'mushroom' | 'rock' | 'moss' | 'lily_pad' | 'dripleaf' | 'leaf_litter' | 'stump';
    flowerSpecies?: string;
    variantSeed?: number;
    detailLevel?: number;
    isDry?: boolean;
  };
  /** Referência desacoplada da textura */
  textureReference: TextureReference;
  /** Estratégia desacoplada de cálculo de UV */
  uvStrategy: UVStrategyConfig;
  /** Referência desacoplada de propriedades de material */
  materialReference: MaterialReference;
  /** Transformação geométrica (escala, rotação, jitter) */
  transform?: VegetationTransform;
  /** Modo de transparência/alpha */
  alphaMode: VegetationAlphaMode;
  /** Dica de pipeline de renderização */
  renderPipelineHint: VegetationRenderPipelineHint;
  /** Hierarquia explícita de fallback */
  fallbackHierarchy?: {
    preferred: GeometryStrategyType;
    secondary?: GeometryStrategyType;
    ultimate: 'VOXEL_FALLBACK';
  };
  /** Se a definição está ativa para renderização */
  enabled: boolean;
}

/** Representação serializável para envio ao Web Worker */
export interface SerializableVegetationDefinition {
  id: string;
  target: string;
  blockId?: number;
  geometryStrategy: GeometryStrategyType;
  geometryConfig?: {
    width?: number;
    height?: number;
    crossAngle?: number;
    doubleSided?: boolean;
    boxes?: Array<{
      rx0: number; rx1: number;
      ry0: number; ry1: number;
      rz0: number; rz1: number;
      tileId?: number;
      rMult?: number; gMult?: number; bMult?: number;
      omitBottom?: boolean;
    }>;
    branchCount?: number;
    stemRadius?: number;
    procedural3DType?: 'flower' | 'grass' | 'fern' | 'shrub' | 'bush' | 'sapling' | 'cactus' | 'cane' | 'mushroom' | 'rock' | 'moss' | 'lily_pad' | 'dripleaf' | 'leaf_litter' | 'stump';
    flowerSpecies?: string;
    variantSeed?: number;
    detailLevel?: number;
    isDry?: boolean;
  };
  tileId: number;
  uvStrategy: UVStrategyType;
  alphaMode: VegetationAlphaMode;
  tintMultiplier?: [number, number, number];
  transform?: {
    offset?: [number, number, number];
    scale?: [number, number, number] | number;
    rotationY?: number;
  };
}

// ============================================================================
// 1. MATERIAL ABSTRACTION (Separated from Geometry)
// ============================================================================

export interface RenderableMaterialDefinition {
  /** Chave lógica da textura (ex: 'minecraft:poppy', 'sc:cactus_side', 'sc:fern') */
  textureKey?: string;
  /** Índice do tile no TextureAtlas (0-511) */
  tileId?: number;
  /** Cor base em formato Hex (ex: '#4ba827') */
  colorHex?: string;
  /** Nível de opacidade alpha (0.0 - 1.0) */
  alpha?: number;
  /** Define se o material requer canal alpha / transparência */
  transparent?: boolean;
  /** Define se o material emite luz própria */
  emissive?: boolean;
  /** Multiplicador de cor RGB [r, g, b] para tingimento estético ou sazonal */
  tintMultiplier?: [number, number, number];
  /** Habilita efeito de ondulação/vento para vegetação */
  windEffect?: boolean;
  /** Propriedades adicionais expansíveis */
  customShaderProps?: Record<string, unknown>;
}

// ============================================================================
// 2. TRANSFORM ABSTRACTION
// ============================================================================

export interface RenderableTransform {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  pivot?: [number, number, number];
}

// ============================================================================
// 3. CUSTOM MODEL PART & DEFINITION
// ============================================================================

export interface CustomModelPart {
  id: string;
  name?: string;
  /** Tipo geométrico da parte (atualmente 'box', expansível para 'mesh' no futuro) */
  geometryType: 'box' | 'quad' | 'mesh';
  /** Limites relativos do cubo no espaço de bloco 0.0..1.0 [rx0, rx1, ry0, ry1, rz0, rz1] */
  boxBounds?: [number, number, number, number, number, number];
  /** Transformação local da parte */
  transform?: RenderableTransform;
  /** Material associado a esta parte */
  material?: RenderableMaterialDefinition;
  /** Índice do tile do atlas ou referência a asset de textura */
  tileId?: number;
  /** Multiplicadores de cor RGB */
  colorMult?: [number, number, number];
  /** Omitir face inferior para otimização de contato com o solo */
  omitBottom?: boolean;
  /** Visibilidade da parte */
  visible?: boolean;
}

export interface CustomModelDefinition {
  id: string;
  name: string;
  author?: string;
  version?: string;
  parts: CustomModelPart[];
  transform?: RenderableTransform;
  boundingBox?: {
    min: [number, number, number];
    max: [number, number, number];
  };
  metadata?: Record<string, unknown>;
}

// ============================================================================
// 4. VEGETATION VARIANTS (Deterministic Seed Selection)
// ============================================================================

export interface VegetationVariant {
  variantId: string;
  name?: string;
  weight?: number; // Peso relativo para seleção probabilística determinística
  modelId?: string;
  customModel?: CustomModelDefinition;
  material?: RenderableMaterialDefinition;
  transform?: RenderableTransform;
}

// ============================================================================
// 5. VEGETATION DEFINITION
// ============================================================================

export interface VegetationDefinition {
  /** Identificador canônico do elemento (ex: 'sc:cactus', 'sc:fern', 'sc:poppy') */
  id: string;
  /** ID numérico associado ao BlockRegistry (se existir) */
  blockId?: number;
  /** Nome legível */
  name: string;
  /** Tipo de renderização: VOXEL, PROCEDURAL_FLORA ou CUSTOM_MODEL */
  renderType: RenderType;
  /** Referência ao asset de textura principal */
  texture?: string;
  /** ID de referência ao CustomModel registrado (se renderType === 'CUSTOM_MODEL') */
  modelId?: string;
  /** Custom model embutido diretamente */
  customModel?: CustomModelDefinition;
  /** Coleção de variantes visuais com seleção determinística */
  variants?: VegetationVariant[];
  /** Transformações globais do elemento */
  transform?: RenderableTransform;
  /** Definição de material */
  material?: RenderableMaterialDefinition;
  /** Define se o elemento possui colisão física sólida com o jogador */
  collision?: boolean;
  /** Estado de ativação da definição */
  enabled: boolean;
  /** Categoria da vegetação */
  category?: 'flower' | 'grass' | 'shrub' | 'crop' | 'mushroom' | 'succulent' | 'aquatic' | 'decor' | 'custom';
  /** ID do gerador procedural de fallback (se o custom model não estiver disponível) */
  proceduralFallbackId?: string | number;
}

// ============================================================================
// 6. SPECIALIZED RENDERABLE ASSET INTERFACES
// ============================================================================

export interface BaseRenderableAsset {
  id: string;
  renderType: RenderType;
  material?: RenderableMaterialDefinition;
  enabled: boolean;
}

export interface VoxelRenderable extends BaseRenderableAsset {
  renderType: 'VOXEL';
  tileTop: number;
  tileBottom: number;
  tileSide: number;
  isTransparent?: boolean;
}

export interface ProceduralFloraRenderable extends BaseRenderableAsset {
  renderType: 'PROCEDURAL_FLORA';
  proceduralType: 
    | 'cactus' 
    | 'sugar_cane' 
    | 'mushroom' 
    | 'fern' 
    | 'reeds' 
    | 'dead_bush' 
    | 'lily_pad' 
    | 'shrub' 
    | 'sapling' 
    | 'stump' 
    | 'flower' 
    | 'grass' 
    | 'rock' 
    | 'moss';
  heightScale?: number;
  tileSide: number;
  tileTop?: number;
}

export interface CustomModelRenderable extends BaseRenderableAsset {
  renderType: 'CUSTOM_MODEL';
  model: CustomModelDefinition;
}

export type RenderableAsset = VoxelRenderable | ProceduralFloraRenderable | CustomModelRenderable;

// ============================================================================
// 7. RESOLUTION RESULT
// ============================================================================

export interface RenderableResolutionResult {
  renderType: RenderType;
  vegetationDef?: VegetationDefinition;
  customModel?: CustomModelDefinition;
  proceduralType?: string;
  material?: RenderableMaterialDefinition;
  isFallback: boolean;
}
