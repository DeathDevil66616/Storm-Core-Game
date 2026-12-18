import { BlockType } from '../BlockRegistry';

export const EXPLOSIVE_HELLSTONE_ALL_IDS: readonly number[] = [
  BlockType.EXPLOSIVE_HELLSTONE,
  BlockType.EXPLOSIVE_HELLSTONE_2,
  BlockType.EXPLOSIVE_HELLSTONE_3,
  BlockType.EXPLOSIVE_HELLSTONE_4,
  BlockType.EXPLOSIVE_HELLSTONE_5,
  BlockType.EXPLOSIVE_HELLSTONE_6,
  BlockType.EXPLOSIVE_HELLSTONE_7,
  BlockType.EXPLOSIVE_HELLSTONE_8,
  BlockType.EXPLOSIVE_HELLSTONE_9,
];

export function pickExplosiveHellstoneVariant(x: number, z: number, seed: number): number {
  // Use 2x2 micro-clusters with deterministic jitter so Greedy Meshing merges adjacent faces while keeping all 9 variants well-spread
  const jx = (x + ((z * 1664525 + seed) & 1)) >> 1;
  const jz = (z + ((x * 22695477 + seed) & 1)) >> 1;
  const h =
    Math.abs(
      Math.imul(jx ^ 0x5bd1e995, 73856093) ^
        Math.imul(jz ^ 0x1b873593, 83492791) ^
        Math.imul(seed, 19349663)
    ) >>> 0;
  return EXPLOSIVE_HELLSTONE_ALL_IDS[h % 9];
}

/**
 * ARQUITETURA DO INFERNO — CONFIGURAÇÃO CENTRAL AUDITADA
 *
 * Sistema de coordenadas (Display Y, onde Y = 0 é a camada divisória indestrutível do mundo superior):
 * - Y = 0: Bloco divisório indestrutível (sc:bedrock), pertencente exclusivamente ao mundo superior.
 * - Y = -1: Primeiro nível pertencente ao Inferno.
 * - Y = -520: Limite inferior do Inferno.
 * - Contenção externa (teto, piso e paredes laterais): espessura de 2 a 5 blocos (máximo estrito de 5 blocos),
 *   composta por Pedra Infernal (BlockType.HELLSTONE) e Lava (BlockType.LAVA), contínua entre chunks e sem vazamentos.
 * - Oceano de Lava interno: superfície em Y = -500 (20 blocos acima do limite inferior Y = -520, respeitando <= 20).
 */
export const INFERNO_CONFIG = {
  UPPER_DIVIDER_DISPLAY_Y: 0,
  TOP_DISPLAY_Y: -1,
  BOTTOM_DISPLAY_Y: -520,
  MIN_Y: -520,
  MAX_Y: -1,
  LAVA_OCEAN_DISPLAY_Y: -500,
  LAVA_OCEAN_Y: -500,
  LAVA_MAX_HEIGHT_ABOVE_BOTTOM: 20, // -520 + 20 = -500
  CONTAINMENT_MIN_THICKNESS: 2,
  CONTAINMENT_MAX_THICKNESS: 5,
  OUTER_RADIUS_BASE: 4995,
  OUTER_RADIUS_VARIATION: 5,
  HALF_EXTENT_XZ: 5000,
  ISLAND_GRID_CELL_SIZE: 576,
  MINI_ISLAND_GRID_CELL_SIZE: 96,
  CENTRAL_ISLAND: {
    centerX: 0,
    centerZ: 0,
    baseRadius: 2120, // >205x maior em área superficial que o raio anterior (148)
    maxRadius: 2340,
    baseSurfaceDisplayY: -498, // Camada de planagem exatamente 2 blocos acima da lava (-500 + 2 = -498)
    bottomTipDisplayY: -520,   // Não é ilha flutuante: enraizada até o fundo do terreno
    arrivalPlazaX: 0,
    arrivalPlazaZ: 144,        // Na planície ao pé da escadaria sul que sobe até a boca da caveira
    arrivalPlazaDisplayY: -498,
  },
  SKULL_FORTRESS: {
    centerX: 0,
    centerZ: -42,
    mountainHeight: 40, // Montanha soberana de 40 blocos (>= 35 blocos e 15 blocos mais alta que as mesas de 25 blocos)
    baseDisplayY: -458, // Topo da montanha de 40 blocos acima da planície (-498 + 40 = -458)
    topDisplayY: -300,  // 158 blocos de altura acima da base do crânio (-458 a -300)
    radiusX: 124,       // Abrange chifres, crânio e o lago de lava ao redor da caveira
    radiusZ: 182,       // Abrange o crânio, lago de lava, ponte e a escadaria até a planície (dz <= 182, z <= 140)
  },
} as const;

/**
 * OS DEZ BIOMAS OFICIAIS DO INFERNO (Seção 8)
 * 1. Ermos de Basalto
 * 2. Floresta Carmesim
 * 3. Deserto de Cinzas
 * 4. Cordilheira de Obsidiana
 * 5. Pântano de Enxofre
 * 6. Cemitério de Ossos
 * 7. Jardins de Cristal Abissal
 * 8. Selva Abissal
 * 9. Campos Fumegantes
 * 10. Ermos de Areia Sangrenta
 */
export type InfernoBiomeId =
  | 'ermos_de_basalto'
  | 'floresta_carmesim'
  | 'deserto_de_cinzas'
  | 'cordilheira_de_obsidiana'
  | 'pantano_de_enxofre'
  | 'cemiterio_de_ossos'
  | 'jardins_de_cristal_abissal'
  | 'selva_abissal'
  | 'campos_fumegantes'
  | 'ermos_de_areia_sangrenta';

export const INFERNO_BIOME_IDS: readonly InfernoBiomeId[] = [
  'ermos_de_basalto',
  'floresta_carmesim',
  'deserto_de_cinzas',
  'cordilheira_de_obsidiana',
  'pantano_de_enxofre',
  'cemiterio_de_ossos',
  'jardins_de_cristal_abissal',
  'selva_abissal',
  'campos_fumegantes',
  'ermos_de_areia_sangrenta',
] as const;

export interface InfernoBiomeInfo {
  id: InfernoBiomeId;
  displayName: string;
  family: string;
  fogColorHex: string;
  ambientColorHex: string;
  temperatureCelsius: number;
  surfaceBlockId: number;
  subsurfaceBlockId: number;
  deepBlockId: number;
  floraBlockId: number;
  featureType:
    | 'basalt_outcrop'
    | 'crimson_tree'
    | 'ash_spire'
    | 'obsidian_spire'
    | 'sulfur_pool_feature'
    | 'blood_pool_feature'
    | 'bone_rib'
    | 'crystal_spire'
    | 'abyssal_tree'
    | 'fumarole_chimney'
    | 'ferruginous_pillar';
}

export const INFERNO_BIOMES: Record<InfernoBiomeId, InfernoBiomeInfo> = {
  ermos_de_basalto: {
    id: 'ermos_de_basalto',
    displayName: 'Ermos de Basalto',
    family: 'Inferno Basáltico',
    fogColorHex: '#3b2c28',
    ambientColorHex: '#8a6d63',
    temperatureCelsius: 74.0,
    // Seção 9: "O bioma deverá utilizar predominantemente Pedra Infernal em seu terreno natural."
    surfaceBlockId: BlockType.HELLSTONE,
    subsurfaceBlockId: BlockType.HELLSTONE,
    deepBlockId: BlockType.HELLSTONE,
    floraBlockId: 0,
    featureType: 'basalt_outcrop',
  },
  floresta_carmesim: {
    id: 'floresta_carmesim',
    displayName: 'Floresta Carmesim',
    family: 'Inferno Biológico',
    fogColorHex: '#3d2a29',
    ambientColorHex: '#8c6562',
    temperatureCelsius: 62.0,
    surfaceBlockId: BlockType.CRIMSON_GRASS_BLOCK,
    subsurfaceBlockId: BlockType.CRIMSON_DIRT,
    deepBlockId: BlockType.HELLSTONE,
    floraBlockId: BlockType.CRIMSON_SHORT_GRASS,
    featureType: 'crimson_tree',
  },
  deserto_de_cinzas: {
    id: 'deserto_de_cinzas',
    displayName: 'Deserto de Cinzas',
    family: 'Inferno Cinzento',
    fogColorHex: '#383330',
    ambientColorHex: '#857d78',
    temperatureCelsius: 79.0,
    surfaceBlockId: BlockType.VOLCANIC_ASH,
    subsurfaceBlockId: BlockType.VOLCANIC_ASH,
    deepBlockId: BlockType.HELLSTONE,
    floraBlockId: 0,
    featureType: 'ash_spire',
  },
  cordilheira_de_obsidiana: {
    id: 'cordilheira_de_obsidiana',
    displayName: 'Cordilheira de Obsidiana',
    family: 'Inferno Tectônico',
    fogColorHex: '#2e2933',
    ambientColorHex: '#6b6075',
    temperatureCelsius: 70.0,
    surfaceBlockId: BlockType.EXPLOSIVE_HELLSTONE,
    subsurfaceBlockId: BlockType.HELLSTONE,
    deepBlockId: BlockType.HELLSTONE,
    floraBlockId: 0,
    featureType: 'obsidian_spire',
  },
  pantano_de_enxofre: {
    id: 'pantano_de_enxofre',
    displayName: 'Pântano de Enxofre',
    family: 'Inferno Sulfuroso',
    fogColorHex: '#3b3326',
    ambientColorHex: '#8f7d5e',
    temperatureCelsius: 76.0,
    surfaceBlockId: BlockType.SULFUR_CRUST,
    subsurfaceBlockId: BlockType.SULFUR_CRUST,
    deepBlockId: BlockType.FUMAROLE_ROCK,
    floraBlockId: 0,
    featureType: 'sulfur_pool_feature',
  },
  cemiterio_de_ossos: {
    id: 'cemiterio_de_ossos',
    displayName: 'Cemitério de Ossos',
    family: 'Inferno Ossificado',
    fogColorHex: '#3a2d29',
    ambientColorHex: '#877067',
    temperatureCelsius: 68.0,
    surfaceBlockId: BlockType.FERRUGINOUS_ROCK,
    subsurfaceBlockId: BlockType.HELLSTONE,
    deepBlockId: BlockType.HELLSTONE,
    floraBlockId: 0,
    featureType: 'bone_rib',
  },
  jardins_de_cristal_abissal: {
    id: 'jardins_de_cristal_abissal',
    displayName: 'Jardins de Cristal Abissal',
    family: 'Inferno Cristalino',
    fogColorHex: '#322b38',
    ambientColorHex: '#8d8499',
    temperatureCelsius: 54.0,
    surfaceBlockId: BlockType.CRYSTALLIZED_QUARTZ,
    subsurfaceBlockId: BlockType.CRYSTALLIZED_QUARTZ,
    deepBlockId: BlockType.DARK_BASALT,
    floraBlockId: BlockType.BIOLUMINESCENT_FLORA,
    featureType: 'crystal_spire',
  },
  selva_abissal: {
    id: 'selva_abissal',
    displayName: 'Selva Abissal',
    family: 'Inferno Abissal',
    fogColorHex: '#25332c',
    ambientColorHex: '#5e7d6c',
    temperatureCelsius: 58.0,
    surfaceBlockId: BlockType.ABYSSAL_GRASS_BLOCK,
    subsurfaceBlockId: BlockType.ABYSSAL_DIRT,
    deepBlockId: BlockType.DARK_BASALT,
    floraBlockId: BlockType.ABYSSAL_SHORT_GRASS,
    featureType: 'abyssal_tree',
  },
  campos_fumegantes: {
    id: 'campos_fumegantes',
    displayName: 'Campos Fumegantes',
    family: 'Inferno Geotérmico',
    fogColorHex: '#3b2e28',
    ambientColorHex: '#8c6f60',
    temperatureCelsius: 86.0,
    surfaceBlockId: BlockType.HELLSTONE,
    subsurfaceBlockId: BlockType.HELLSTONE,
    deepBlockId: BlockType.HELLSTONE,
    floraBlockId: BlockType.MINI_VOLCANO,
    featureType: 'fumarole_chimney',
  },
  ermos_de_areia_sangrenta: {
    id: 'ermos_de_areia_sangrenta',
    displayName: 'Ermos de Areia Sangrenta',
    family: 'Inferno Sanguíneo',
    fogColorHex: '#3d2b28',
    ambientColorHex: '#8a645d',
    temperatureCelsius: 72.0,
    surfaceBlockId: BlockType.BLOOD_SAND,
    subsurfaceBlockId: BlockType.FERRUGINOUS_ROCK,
    deepBlockId: BlockType.HELLSTONE,
    floraBlockId: 0,
    featureType: 'blood_pool_feature',
  },
};

export interface InfernoIslandDescriptor {
  id: string;
  isCentralIsland: boolean;
  isMiniIsland?: boolean;
  cellX: number;
  cellZ: number;
  centerX: number;
  centerZ: number;
  baseRadius: number;
  baseTopDisplayY: number;
  bottomTipDisplayY: number;
  tipOffsetX: number;
  tipOffsetZ: number;
  phase1: number;
  phase2: number;
  ledgePhase: number;
  biomeId: InfernoBiomeId;
}

export interface InfernoColumnSample {
  biomeId: InfernoBiomeId;
  biome: InfernoBiomeId;
  distFromOrigin: number;
  floorY: number;
  ceilingBottomDisplayY: number;
  ceilingThickness: number;
  bottomContainmentTopDisplayY: number;
  bottomContainmentThickness: number;
  isOuterContainmentWall: boolean;
  isOutsideInfernoPerimeter: boolean;
  hasIsland: boolean;
  isCentralIsland: boolean;
  islandId: string | null;
  floorSurfaceDisplayY: number;
  islandBottomDisplayY: number;
  subFloorRockDisplayY: number;
  surfaceBlockId: number;
  subsurfaceBlockId: number;
  deepBlockId: number;
  floraBlockId: number;
  hasColossalPillar: boolean;
  pillarBlockId: number;
  hasNaturalArch: boolean;
  archBotDisplayY: number;
  archTopDisplayY: number;
  archBlockId: number;
  featureType:
    | 'none'
    | 'basalt_outcrop'
    | 'crimson_tree'
    | 'ash_spire'
    | 'obsidian_spire'
    | 'sulfur_pool_feature'
    | 'blood_pool_feature'
    | 'bone_rib'
    | 'crystal_spire'
    | 'abyssal_tree'
    | 'fumarole_chimney'
    | 'ferruginous_pillar'
    | 'central_structure'
    | 'central_spike'
    | 'central_lava_pool'
    | 'giant_volcano';
  featureTopDisplayY: number;
  featurePrimaryBlockId: number;
  featureSecondaryBlockId: number;
  inSkullFortressBounds: boolean;
  hasUpperIsland?: boolean;
  upperIslandBiomeId?: InfernoBiomeId;
  upperFloorSurfaceDisplayY?: number;
  upperIslandBottomDisplayY?: number;
  upperSubFloorRockDisplayY?: number;
  upperSurfaceBlockId?: number;
  upperSubsurfaceBlockId?: number;
  upperDeepBlockId?: number;
  upperFloraBlockId?: number;
  upperFeatureType?: InfernoColumnSample['featureType'];
  upperFeatureTopDisplayY?: number;
  upperFeaturePrimaryBlockId?: number;
  upperFeatureSecondaryBlockId?: number;
}

export interface InfernoIslandFogSample {
  /** Whether the 3D position is inside or within the atmospheric envelope of an island */
  onIsland: boolean;
  /** Smooth 3D containment weight [0..1] (1.0 on the island surface, fading to 0.0 outside its horizontal/vertical boundaries) */
  islandFogWeight: number;
  /** The island's biome ID (if onIsland is true), or 'ermos_de_basalto' as neutral fallback */
  biomeId: InfernoBiomeId;
  /** The island's display name or 'Oceano de Lava / Vazio Abissal' when outside islands */
  biomeDisplayName: string;
  /** Surface displayY of the active island (or -500 over open lava) */
  surfaceDisplayY: number;
  /** Bottom displayY of the active island (or -500 over open lava) */
  bottomDisplayY: number;
  /** Center and radius of the active island for GPU shader bounds */
  islandCenterX: number;
  islandCenterZ: number;
  islandRadius: number;
  isCentralIsland: boolean;
  isMiniIsland: boolean;
}

export type CentralIslandStructureArchetype =
  | 'hollow_portal_mountain'
  | 'watchtower'
  | 'lava_temple'
  | 'ritual_altar'
  | 'ancient_ruins'
  | 'ceremonial_arch'
  | 'lava_well';

export interface CentralStructureDescriptor {
  archetype: CentralIslandStructureArchetype;
  centerX: number;
  centerZ: number;
  radius: number;
  maxHeight: number;
  variant: number;
}

export interface AbyssalTreeDescriptor {
  centerX: number;
  centerZ: number;
  treeH: number;
  leanX: number;
  leanZ: number;
  topCx: number;
  topCz: number;
  bCos0: number;
  bSin0: number;
  bCos1: number;
  bSin1: number;
  bCos2: number;
  bSin2: number;
  bCos3: number;
  bSin3: number;
  lobeCx0: number;
  lobeCz0: number;
  lobeCx1: number;
  lobeCz1: number;
  lobeCx2: number;
  lobeCz2: number;
  lobeCx3: number;
  lobeCz3: number;
}

export interface SafeInfernoDestination {
  x: number;
  y: number; // Coordenada Y interna real do motor (getBedrockZeroInternalY() + displayY)
  displayY: number; // Coordenada Y no referencial onde Y = 0 é o divisor (-1 a -520)
  z: number;
  yaw: number;
  pitch: number;
  verifiedSafe: boolean;
}

export interface InfernoValidationTestResult {
  id: string;
  name: string;
  passed: boolean;
  details: string;
}

export interface InfernoValidationSuiteReport {
  allPassed: boolean;
  tests: InfernoValidationTestResult[];
}
