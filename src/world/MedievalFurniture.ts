import type { BlockDef } from './BlockRegistry';
import { TILE } from './TileConstants';

export interface SerializedBox {
  rx0: number;
  rx1: number;
  ry0: number;
  ry1: number;
  rz0: number;
  rz1: number;
  tileId: number;
  rMult: number;
  gMult: number;
  bMult: number;
  omitBottom?: boolean;
}

export type FurnitureCategoryKey =
  | 'chairs_thrones'
  | 'tables_desks'
  | 'benches_stools'
  | 'beds_bedrooms'
  | 'cabinets_shelves'
  | 'chests_safes'
  | 'kitchen_pantry'
  | 'tavern_inn'
  | 'workshop_forge'
  | 'library_study'
  | 'religious_temple'
  | 'castle_palace'
  | 'commercial_market'
  | 'garden_outdoor'
  | 'dungeon_prison'
  | 'arcane_fantasy';

export interface FurnitureCategoryInfo {
  key: FurnitureCategoryKey;
  label: string;
  catalogRange: string;
  icon: string;
  description: string;
}

export const FURNITURE_CATEGORIES: FurnitureCategoryInfo[] = [
  {
    key: 'chairs_thrones',
    label: 'Cadeiras & Tronos',
    catalogRange: '0001 - 0180',
    icon: '👑',
    description: 'Tronos reais entalhados, cadeiras góticas de carvalho e poltronas acolchoadas em veludo.',
  },
  {
    key: 'tables_desks',
    label: 'Mesas & Escrivaninhas',
    catalogRange: '0181 - 0360',
    icon: '📜',
    description: 'Mesas de banquete de cavalete, escrivaninhas de escriba com gaveteiros e mesas redondas.',
  },
  {
    key: 'benches_stools',
    label: 'Bancos & Banquetas',
    catalogRange: '0361 - 0460',
    icon: '🪑',
    description: 'Bancos compridos de taverna, tamboretes chanfrados e assentos rústicos em madeira maciça.',
  },
  {
    key: 'beds_bedrooms',
    label: 'Camas & Dormitórios',
    catalogRange: '0461 - 0620',
    icon: '🛏️',
    description: 'Camas monumentais com dossel de veludo, leitos rústicos de palha e criados-mudos de apoio.',
  },
  {
    key: 'cabinets_shelves',
    label: 'Armários & Estantes',
    catalogRange: '0621 - 0780',
    icon: '🚪',
    description: 'Roupeiros altos com dobradiças de ferro, estantes cheias de tomos e louceiros medievais.',
  },
  {
    key: 'chests_safes',
    label: 'Baús, Arcas & Cofres',
    catalogRange: '0781 - 0900',
    icon: '📦',
    description: 'Arcas reforçadas de viagem, cofres de guilda com trancas de ferro e escaninhos de tesouro.',
  },
  {
    key: 'kitchen_pantry',
    label: 'Cozinha & Despensa',
    catalogRange: '0901 - 1040',
    icon: '🍲',
    description: 'Balcões com pia de pedra, caldeirões sobre trempe de fogo e suportes suspensos de ervas secas.',
  },
  {
    key: 'tavern_inn',
    label: 'Taverna & Hospedaria',
    catalogRange: '1041 - 1160',
    icon: '🍺',
    description: 'Balcões de servir com barril e torneira de latão, suportes de tonéis e bancos aconchego de lareira.',
  },
  {
    key: 'workshop_forge',
    label: 'Bancada & Oficina',
    catalogRange: '1161 - 1340',
    icon: '⚒️',
    description: 'Bigornas de aço sobre cepos de madeira, bancadas de carpinteiro com morsa e rebolos de amolar.',
  },
  {
    key: 'library_study',
    label: 'Biblioteca & Estudo',
    catalogRange: '1341 - 1440',
    icon: '📖',
    description: 'Atris com manuscritos iluminados, mesas de astrônomo com astrolábio e gaveteiros de pergaminhos.',
  },
  {
    key: 'religious_temple',
    label: 'Móveis Religiosos',
    catalogRange: '1441 - 1520',
    icon: '⛪',
    description: 'Altares sagrados de pedra com cálices, reclinatórios de prece e bancos de catedral em ogiva.',
  },
  {
    key: 'castle_palace',
    label: 'Castelo & Palácio',
    catalogRange: '1521 - 1640',
    icon: '🏰',
    description: 'Candelabros monumentais de salão nobre, mesas do conselho real e dosséis imperiais de parede.',
  },
  {
    key: 'commercial_market',
    label: 'Móveis Comerciais',
    catalogRange: '1641 - 1740',
    icon: '⚖️',
    description: 'Barracas de mercado com toldo listrado, mostruários de caixotes e balcões com balança de latão.',
  },
  {
    key: 'garden_outdoor',
    label: 'Jardim & Externo',
    catalogRange: '1741 - 1840',
    icon: '⛲',
    description: 'Bancos de praça em cantaria de pedra, brocais de poço com roldana e balde, e floreiras rústicas.',
  },
  {
    key: 'dungeon_prison',
    label: 'Masmorra & Prisão',
    catalogRange: '1841 - 1900',
    icon: '⛓️',
    description: 'Pelourinhos de tortura com algemas de ferro, gaiolas suspensas de prisioneiro e cepos de castigo.',
  },
  {
    key: 'arcane_fantasy',
    label: 'Fantásticos & Arcanos',
    catalogRange: '1901 - 2020',
    icon: '🔮',
    description: 'Bancadas de alquimia com alambiques, pedestais com cristais de mana flutuantes e bacias de adivinhação.',
  },
];

export interface FurnitureArchetype {
  key: string;
  name: string;
  catalogId: string;
  category: FurnitureCategoryKey;
  categoryLabel: string;
  description: string;
  bounds: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
  };
  seatHeight?: number;
  isSeatable?: boolean;
  isWardrobe?: boolean;
  isBed?: boolean;
  emitsLight?: boolean;
  lightLevel?: number;
  multiBlock?: {
    width: number;
    height: number;
    depth: number;
  };
  boxes: SerializedBox[];
}

export interface MedievalFurnitureBlockDef {
  id: number;
  identifier: string;
  name: string;
  blockDef: BlockDef;
  archetype: FurnitureArchetype;
}

// Helper to construct a box with grid scale (0 to 16 = 1 unit)
function b(
  x0: number, x1: number,
  y0: number, y1: number,
  z0: number, z1: number,
  tileId: number,
  r = 1.0, g = 1.0, b = 1.0,
  omitBottom = false
): SerializedBox {
  return {
    rx0: Math.min(x0, x1) / 16,
    rx1: Math.max(x0, x1) / 16,
    ry0: Math.min(y0, y1) / 16,
    ry1: Math.max(y0, y1) / 16,
    rz0: Math.min(z0, z1) / 16,
    rz1: Math.max(z0, z1) / 16,
    tileId,
    rMult: r,
    gMult: g,
    bMult: b,
    omitBottom: omitBottom || y0 === 0,
  };
}

// Standard material palette multipliers
const WOOD_OAK = { tile: TILE.OAK_LOG_SIDE, r: 0.85, g: 0.65, b: 0.45 };
const WOOD_DARK = { tile: TILE.SPRUCE_LOG_SIDE, r: 0.45, g: 0.32, b: 0.22 };
const WOOD_WALNUT = { tile: TILE.SPRUCE_LOG_SIDE, r: 0.55, g: 0.38, b: 0.26 };
const WOOD_ASH = { tile: TILE.OAK_LOG_SIDE, r: 0.95, g: 0.82, b: 0.65 };
const WOOD_NEAR_BLACK = { tile: TILE.SPRUCE_LOG_SIDE, r: 0.25, g: 0.22, b: 0.20 };
const IRON = { tile: TILE.BEDROCK, r: 0.42, g: 0.44, b: 0.46 };
const BRASS = { tile: TILE.SANDSTONE_TOP, r: 0.95, g: 0.78, b: 0.30 };
const GOLD = { tile: TILE.SANDSTONE_TOP, r: 1.10, g: 0.90, b: 0.35 };
const VELVET_RED = { tile: TILE.RED_SANDSTONE_SIDE, r: 0.90, g: 0.15, b: 0.18 };
const VELVET_BLUE = { tile: TILE.BEDROCK, r: 0.18, g: 0.35, b: 0.75 };
const LINEN_WHITE = { tile: TILE.SNOW_SIDE, r: 0.95, g: 0.92, b: 0.85 };
const STONE_GRANITE = { tile: TILE.GRANITE, r: 0.80, g: 0.80, b: 0.80 };
const STONE_DARK = { tile: TILE.DEEPSLATE, r: 0.45, g: 0.45, b: 0.48 };
const FLAME = { tile: TILE.SAND, r: 1.5, g: 1.0, b: 0.2 };
const MANA_CYAN = { tile: TILE.ICE, r: 0.2, g: 1.2, b: 1.4 };
const POTION_AMBER = { tile: TILE.SANDSTONE_SIDE, r: 1.3, g: 0.7, b: 0.1 };

// Define archetypes for each of the 16 categories
const RAW_ARCHETYPES: FurnitureArchetype[] = [
  // --------------------------------------------------------------------------
  // CATEGORIA 1: CADEIRAS, TRONOS E POLTRONAS (0001 - 0180)
  // --------------------------------------------------------------------------
  {
    key: 'gothic_oak_chair',
    name: 'Cadeira de Carvalho Gótica',
    catalogId: '0001',
    category: 'chairs_thrones',
    categoryLabel: 'Cadeiras & Tronos',
    description: 'Quatro pernas torneadas unidas por travessas baixas; espaldar em arco ogival vazado e assento com almofada de linho.',
    bounds: { minX: 0.1, maxX: 0.9, minY: 0.0, maxY: 1.25, minZ: 0.1, maxZ: 0.9 },
    seatHeight: 0.5,
    isSeatable: true,
    boxes: [
      // 4 pernas torneadas
      b(2, 4, 0, 8, 2, 4, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(12, 14, 0, 8, 2, 4, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(2, 4, 0, 20, 12, 14, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b), // sobe até o encosto
      b(12, 14, 0, 20, 12, 14, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      // Travessas baixas de reforço
      b(3, 13, 2, 3.5, 2.5, 3.5, WOOD_OAK.tile, WOOD_OAK.r * 0.9, WOOD_OAK.g * 0.9, WOOD_OAK.b * 0.9),
      b(3, 13, 2, 3.5, 12.5, 13.5, WOOD_OAK.tile, WOOD_OAK.r * 0.9, WOOD_OAK.g * 0.9, WOOD_OAK.b * 0.9),
      b(2.5, 3.5, 2, 3.5, 4, 12, WOOD_OAK.tile, WOOD_OAK.r * 0.9, WOOD_OAK.g * 0.9, WOOD_OAK.b * 0.9),
      b(12.5, 13.5, 2, 3.5, 4, 12, WOOD_OAK.tile, WOOD_OAK.r * 0.9, WOOD_OAK.g * 0.9, WOOD_OAK.b * 0.9),
      // Assento maciço chanfrado
      b(1.5, 14.5, 7.5, 9, 1.5, 14.5, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      // Almofada de linho
      b(2.5, 13.5, 9, 10, 2.5, 13.5, LINEN_WHITE.tile, LINEN_WHITE.r, LINEN_WHITE.g, LINEN_WHITE.b),
      // Espaldar ogival gótico
      b(4, 12, 12, 19, 12.5, 13.5, WOOD_OAK.tile, WOOD_OAK.r * 0.95, WOOD_OAK.g * 0.95, WOOD_OAK.b * 0.95),
      b(5, 11, 19, 21, 12.5, 13.5, WOOD_OAK.tile, WOOD_OAK.r * 0.95, WOOD_OAK.g * 0.95, WOOD_OAK.b * 0.95),
      // Brasão heráldico em ferro forjado
      b(7, 9, 14, 17, 12.2, 12.6, IRON.tile, IRON.r, IRON.g, IRON.b),
    ],
  },
  {
    key: 'royal_carved_throne',
    name: 'Trono Real Entalhado',
    catalogId: '0008',
    category: 'chairs_thrones',
    categoryLabel: 'Cadeiras & Tronos',
    description: 'Base elevada sobre pés em bloco com garras de leão; espaldar monumental entalhado com brasão dourado e estofamento rubro.',
    bounds: { minX: 0.05, maxX: 0.95, minY: 0.0, maxY: 1.5, minZ: 0.05, maxZ: 0.95 },
    seatHeight: 0.55,
    isSeatable: true,
    boxes: [
      // Base elevada maciça com rodapé entalhado
      b(1, 15, 0, 3, 1, 15, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      // Pernas robustas em bloco com guarnições de bronze
      b(1, 4, 3, 8.5, 1, 4, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      b(12, 15, 3, 8.5, 1, 4, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      b(1, 4, 3, 24, 12, 15, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b), // colunas mestras
      b(12, 15, 3, 24, 12, 15, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      // Assento real com almofadão de veludo carmesim
      b(1.5, 14.5, 8, 9.5, 1.5, 14.5, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      b(2.5, 13.5, 9.5, 11, 2.5, 13.5, VELVET_RED.tile, VELVET_RED.r, VELVET_RED.g, VELVET_RED.b),
      // Braços esculpidos com volutas frontais
      b(1, 3.5, 11, 14.5, 1.5, 13.5, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      b(12.5, 15, 11, 14.5, 1.5, 13.5, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      b(1, 4, 13.5, 15, 1, 4, GOLD.tile, GOLD.r, GOLD.g, GOLD.b), // ponteiras em ouro
      b(12, 15, 13.5, 15, 1, 4, GOLD.tile, GOLD.r, GOLD.g, GOLD.b),
      // Espaldar monumental alto com painel inteiriço
      b(2, 14, 11, 22, 12.5, 14.5, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      b(3.5, 12.5, 12, 20, 12.2, 13, VELVET_RED.tile, VELVET_RED.r, VELVET_RED.g, VELVET_RED.b),
      // Coroa / Brasão dourado no ápice
      b(5, 11, 22, 25, 12.5, 14.5, GOLD.tile, GOLD.r, GOLD.g, GOLD.b),
    ],
  },
  {
    key: 'padded_armchair',
    name: 'Poltrona Acolchoada de Nogueira',
    catalogId: '0011',
    category: 'chairs_thrones',
    categoryLabel: 'Cadeiras & Tronos',
    description: 'Poltrona nobre em nogueira avermelhada com estofamento em couro e rebites de cobre martelado.',
    bounds: { minX: 0.1, maxX: 0.9, minY: 0.0, maxY: 1.1, minZ: 0.1, maxZ: 0.9 },
    seatHeight: 0.45,
    isSeatable: true,
    boxes: [
      // 4 pés curvos com sapatas de bronze
      b(2, 4.5, 0, 7, 2, 4.5, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(11.5, 14, 0, 7, 2, 4.5, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(2, 4.5, 0, 18, 11.5, 14, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(11.5, 14, 0, 18, 11.5, 14, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      // Estrutura do assento e almofada em couro escuro
      b(1.5, 14.5, 6.5, 8, 1.5, 14.5, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(2, 14, 8, 10.5, 2, 14, VELVET_BLUE.tile, VELVET_BLUE.r, VELVET_BLUE.g, VELVET_BLUE.b),
      // Braços acolchoados
      b(1, 3.5, 10, 13, 1.5, 13, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(12.5, 15, 10, 13, 1.5, 13, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      // Encosto acolchoado
      b(3, 13, 10, 17, 12, 13.5, VELVET_BLUE.tile, VELVET_BLUE.r, VELVET_BLUE.g, VELVET_BLUE.b),
      b(2.5, 13.5, 17, 18.5, 11.5, 14, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
    ],
  },

  // --------------------------------------------------------------------------
  // CATEGORIA 2: MESAS E ESCRIVANINHAS (0181 - 0360)
  // --------------------------------------------------------------------------
  {
    key: 'trestle_banquet_table',
    name: 'Mesa de Banquete de Cavaletes',
    catalogId: '0181',
    category: 'tables_desks',
    categoryLabel: 'Mesas & Escrivaninhas',
    description: 'Tampo amplo e espesso com tábuas sulcadas sobre dois robustos cavaletes chanfrados com travessa cravada.',
    bounds: { minX: 0.0, maxX: 1.0, minY: 0.0, maxY: 0.95, minZ: 0.0, maxZ: 1.0 },
    multiBlock: { width: 2, height: 1, depth: 1 },
    boxes: [
      // Tampo com tábuas sulcadas
      b(0, 16, 13, 15, 0, 16, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(1, 15, 11.5, 13, 1, 15, WOOD_OAK.tile, WOOD_OAK.r * 0.9, WOOD_OAK.g * 0.9, WOOD_OAK.b * 0.9),
      // Cavalete Esquerdo
      b(3, 5, 0, 12, 2, 14, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(2, 6, 0, 2, 1, 15, WOOD_OAK.tile, WOOD_OAK.r * 0.85, WOOD_OAK.g * 0.85, WOOD_OAK.b * 0.85),
      // Cavalete Direito
      b(11, 13, 0, 12, 2, 14, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(10, 14, 0, 2, 1, 15, WOOD_OAK.tile, WOOD_OAK.r * 0.85, WOOD_OAK.g * 0.85, WOOD_OAK.b * 0.85),
      // Travessa central reforçada com cavilhas salientes
      b(1, 15, 4, 6, 7, 9, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      // Grampos de ferro forjado
      b(2.8, 5.2, 5.5, 6.5, 6.8, 9.2, IRON.tile, IRON.r, IRON.g, IRON.b),
      b(10.8, 13.2, 5.5, 6.5, 6.8, 9.2, IRON.tile, IRON.r, IRON.g, IRON.b),
    ],
  },
  {
    key: 'scribe_desk',
    name: 'Escrivaninha de Escriba com Gaveteiros',
    catalogId: '0195',
    category: 'tables_desks',
    categoryLabel: 'Mesas & Escrivaninhas',
    description: 'Tampo inclinado ergonômico para escrita com friso de retenção, gavetas com puxadores em anel de ferro e tinteiro.',
    bounds: { minX: 0.05, maxX: 0.95, minY: 0.0, maxY: 1.1, minZ: 0.05, maxZ: 0.95 },
    boxes: [
      // 4 pernas quadradas
      b(1, 3.5, 0, 12, 1, 3.5, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(12.5, 15, 0, 12, 1, 3.5, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(1, 3.5, 0, 14, 12.5, 15, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(12.5, 15, 0, 14, 12.5, 15, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      // Gaveteiro sob a bancada
      b(1, 15, 8, 12, 2, 14, WOOD_WALNUT.tile, WOOD_WALNUT.r * 0.9, WOOD_WALNUT.g * 0.9, WOOD_WALNUT.b * 0.9),
      // Puxadores de ferro
      b(4, 6, 9.5, 10.5, 1.6, 2.2, IRON.tile, IRON.r, IRON.g, IRON.b),
      b(10, 12, 9.5, 10.5, 1.6, 2.2, IRON.tile, IRON.r, IRON.g, IRON.b),
      // Tampo inclinado de leitura
      b(0.5, 15.5, 12, 14, 1, 15, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(0.5, 15.5, 14, 15.5, 7, 15.5, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      // Pergaminho aberto e tinteiro de cerâmica
      b(4, 12, 14.2, 14.6, 3, 11, LINEN_WHITE.tile, LINEN_WHITE.r, LINEN_WHITE.g, LINEN_WHITE.b),
      b(13, 14.5, 14.2, 16.5, 12, 13.5, IRON.tile, IRON.r * 0.7, IRON.g * 0.7, IRON.b * 0.7),
    ],
  },
  {
    key: 'round_tavern_table',
    name: 'Mesa Redonda de Carvalho',
    catalogId: '0210',
    category: 'tables_desks',
    categoryLabel: 'Mesas & Escrivaninhas',
    description: 'Pilar central octogonal sobre base em cruz, com tampo circular espesso em carvalho encerado.',
    bounds: { minX: 0.05, maxX: 0.95, minY: 0.0, maxY: 0.9, minZ: 0.05, maxZ: 0.95 },
    boxes: [
      // Base em cruz no piso
      b(1, 15, 0, 2, 6.5, 9.5, WOOD_OAK.tile, WOOD_OAK.r * 0.9, WOOD_OAK.g * 0.9, WOOD_OAK.b * 0.9),
      b(6.5, 9.5, 0, 2, 1, 15, WOOD_OAK.tile, WOOD_OAK.r * 0.9, WOOD_OAK.g * 0.9, WOOD_OAK.b * 0.9),
      // Pilar central
      b(6, 10, 2, 12, 6, 10, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      // Suportes angulados sob o tampo
      b(4, 12, 11, 13, 7, 9, WOOD_OAK.tile, WOOD_OAK.r * 0.85, WOOD_OAK.g * 0.85, WOOD_OAK.b * 0.85),
      b(7, 9, 11, 13, 4, 12, WOOD_OAK.tile, WOOD_OAK.r * 0.85, WOOD_OAK.g * 0.85, WOOD_OAK.b * 0.85),
      // Tampo circular octogonal facetado
      b(2, 14, 13, 14.5, 2, 14, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(1, 15, 13, 14.5, 3.5, 12.5, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(3.5, 12.5, 13, 14.5, 1, 15, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      // Garrafa e copo sobre a mesa
      b(7.5, 8.5, 14.5, 17.5, 7.5, 8.5, POTION_AMBER.tile, POTION_AMBER.r, POTION_AMBER.g, POTION_AMBER.b),
    ],
  },

  // --------------------------------------------------------------------------
  // CATEGORIA 3: BANCOS E BANQUETAS (0361 - 0460)
  // --------------------------------------------------------------------------
  {
    key: 'long_tavern_bench',
    name: 'Banco Comprido de Taverna',
    catalogId: '0361',
    category: 'benches_stools',
    categoryLabel: 'Bancos & Banquetas',
    description: 'Banco robusto para tavernas com pés em cavalete duplo e travessa de suporte com cunhas.',
    bounds: { minX: 0.05, maxX: 0.95, minY: 0.0, maxY: 0.55, minZ: 0.15, maxZ: 0.85 },
    seatHeight: 0.45,
    isSeatable: true,
    multiBlock: { width: 2, height: 1, depth: 1 },
    boxes: [
      // 2 pés em cavaletechanfrado
      b(2, 4.5, 0, 7, 3, 13, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(11.5, 14, 0, 7, 3, 13, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      // Travessa central com cunha passante
      b(1, 15, 2, 4, 7, 9, WOOD_OAK.tile, WOOD_OAK.r * 0.9, WOOD_OAK.g * 0.9, WOOD_OAK.b * 0.9),
      b(0.5, 1.5, 1.5, 4.5, 7.5, 8.5, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      b(14.5, 15.5, 1.5, 4.5, 7.5, 8.5, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      // Assento comprido e espesso
      b(0, 16, 7, 8.5, 2.5, 13.5, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
    ],
  },
  {
    key: 'three_legged_stool',
    name: 'Tamborete de Três Pernas Chanfradas',
    catalogId: '0375',
    category: 'benches_stools',
    categoryLabel: 'Bancos & Banquetas',
    description: 'Assento côncavo circular rústico apoiado em três pernas divergentes cravadas.',
    bounds: { minX: 0.2, maxX: 0.8, minY: 0.0, maxY: 0.5, minZ: 0.2, maxZ: 0.8 },
    seatHeight: 0.42,
    isSeatable: true,
    boxes: [
      // 3 pernas divergentes
      b(4, 6, 0, 7, 3, 5, WOOD_ASH.tile, WOOD_ASH.r, WOOD_ASH.g, WOOD_ASH.b),
      b(10, 12, 0, 7, 3, 5, WOOD_ASH.tile, WOOD_ASH.r, WOOD_ASH.g, WOOD_ASH.b),
      b(7, 9, 0, 7, 11, 13, WOOD_ASH.tile, WOOD_ASH.r, WOOD_ASH.g, WOOD_ASH.b),
      // Assento circular facetado
      b(3.5, 12.5, 7, 8.5, 3.5, 12.5, WOOD_ASH.tile, WOOD_ASH.r, WOOD_ASH.g, WOOD_ASH.b),
      b(4.5, 11.5, 7, 8.5, 2.5, 13.5, WOOD_ASH.tile, WOOD_ASH.r, WOOD_ASH.g, WOOD_ASH.b),
    ],
  },

  // --------------------------------------------------------------------------
  // CATEGORIA 4: CAMAS E DORMITÓRIOS (0461 - 0620)
  // --------------------------------------------------------------------------
  {
    key: 'grand_canopy_bed',
    name: 'Cama Monumental com Dossel de Veludo',
    catalogId: '0461',
    category: 'beds_bedrooms',
    categoryLabel: 'Camas & Dormitórios',
    description: 'Estrutura 2x2 com quatro colunas torneadas, teto em armação com cortinas de veludo carmesim e travesseiros macios.',
    bounds: { minX: 0.0, maxX: 1.0, minY: 0.0, maxY: 1.8, minZ: 0.0, maxZ: 1.0 },
    isBed: true,
    multiBlock: { width: 2, height: 2, depth: 2 },
    boxes: [
      // 4 colunas torneadas dos cantos subindo até o dossel (y=28)
      b(0.5, 2.5, 0, 28, 0.5, 2.5, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      b(13.5, 15.5, 0, 28, 0.5, 2.5, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      b(0.5, 2.5, 0, 28, 13.5, 15.5, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      b(13.5, 15.5, 0, 28, 13.5, 15.5, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      // Estrutura do leito / estrado de carvalho
      b(1, 15, 3, 6, 1, 15, WOOD_DARK.tile, WOOD_DARK.r * 0.9, WOOD_DARK.g * 0.9, WOOD_DARK.b * 0.9),
      // Colchão fofo com colcha de veludo escarlate
      b(1.5, 14.5, 6, 9.5, 1.5, 14.5, VELVET_RED.tile, VELVET_RED.r, VELVET_RED.g, VELVET_RED.b),
      // Travesseiros duplos de linho com dobras
      b(2.5, 7.5, 9.5, 11.5, 11, 14, LINEN_WHITE.tile, LINEN_WHITE.r, LINEN_WHITE.g, LINEN_WHITE.b),
      b(8.5, 13.5, 9.5, 11.5, 11, 14, LINEN_WHITE.tile, LINEN_WHITE.r, LINEN_WHITE.g, LINEN_WHITE.b),
      // Cabeceira entalhada em arco ogival
      b(2, 14, 6, 16, 13.8, 15, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      // Estrutura superior do dossel
      b(0, 16, 26, 28, 0, 16, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      // Toldo de tecido no teto e abas pendentes
      b(1, 15, 27.5, 28.2, 1, 15, VELVET_RED.tile, VELVET_RED.r, VELVET_RED.g, VELVET_RED.b),
      b(0.8, 15.2, 23, 26, 0.8, 2, VELVET_RED.tile, VELVET_RED.r, VELVET_RED.g, VELVET_RED.b),
      b(0.8, 15.2, 23, 26, 14, 15.2, VELVET_RED.tile, VELVET_RED.r, VELVET_RED.g, VELVET_RED.b),
    ],
  },
  {
    key: 'rustic_straw_bed',
    name: 'Cama Rústica de Carvalho e Lã',
    catalogId: '0480',
    category: 'beds_bedrooms',
    categoryLabel: 'Camas & Dormitórios',
    description: 'Leito rústico de cabeceira em tábuas de carvalho rústico com estrado, colchão de palha e colcha de lã tecida.',
    bounds: { minX: 0.05, maxX: 0.95, minY: 0.0, maxY: 0.85, minZ: 0.05, maxZ: 0.95 },
    isBed: true,
    multiBlock: { width: 2, height: 1, depth: 1 },
    boxes: [
      // Pés e cabeceira de pranchas
      b(1, 3.5, 0, 13, 1, 3.5, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(12.5, 15, 0, 13, 1, 3.5, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(1, 3.5, 0, 7, 12.5, 15, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(12.5, 15, 0, 7, 12.5, 15, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      // Pranchão da cabeceira
      b(2, 14, 6, 13, 1.5, 3, WOOD_OAK.tile, WOOD_OAK.r * 0.9, WOOD_OAK.g * 0.9, WOOD_OAK.b * 0.9),
      // Estrado e colchão
      b(1.5, 14.5, 3, 5, 2, 14, WOOD_OAK.tile, WOOD_OAK.r * 0.85, WOOD_OAK.g * 0.85, WOOD_OAK.b * 0.85),
      b(2, 14, 5, 8, 2.5, 13.5, LINEN_WHITE.tile, LINEN_WHITE.r * 0.9, LINEN_WHITE.g * 0.8, LINEN_WHITE.b * 0.6),
      // Travesseiro de lã
      b(3, 13, 8, 10, 3, 6, LINEN_WHITE.tile, LINEN_WHITE.r, LINEN_WHITE.g, LINEN_WHITE.b),
    ],
  },

  // --------------------------------------------------------------------------
  // CATEGORIA 5: ARMÁRIOS E ESTANTES (0621 - 0780)
  // --------------------------------------------------------------------------
  {
    key: 'iron_hinged_wardrobe',
    name: 'Armário Roupeiro com Dobradiças de Ferro',
    catalogId: '0621',
    category: 'cabinets_shelves',
    categoryLabel: 'Armários & Estantes',
    description: 'Armário imponente com portas duplas, ferragens em ferro forjado escurecido e amplo compartimento de armazenamento.',
    bounds: { minX: 0.05, maxX: 0.95, minY: 0.0, maxY: 1.8, minZ: 0.05, maxZ: 0.95 },
    isWardrobe: true,
    multiBlock: { width: 1, height: 2, depth: 1 },
    boxes: [
      // Base e rodapé chanfrado
      b(0.5, 15.5, 0, 3, 1, 15, WOOD_DARK.tile, WOOD_DARK.r * 0.9, WOOD_DARK.g * 0.9, WOOD_DARK.b * 0.9),
      // Corpo principal do armário (sobe até y=28)
      b(1, 15, 3, 27, 1.5, 14.5, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      // Cornija superior decorativa
      b(0.5, 15.5, 27, 29, 0.5, 15.5, WOOD_DARK.tile, WOOD_DARK.r * 1.05, WOOD_DARK.g * 1.05, WOOD_DARK.b * 1.05),
      // Painel divisório das portas frontais
      b(7.6, 8.4, 4, 26, 1.2, 1.8, WOOD_NEAR_BLACK.tile, WOOD_NEAR_BLACK.r, WOOD_NEAR_BLACK.g, WOOD_NEAR_BLACK.b),
      // Dobradiças ornamentais em ferro forjado (4 dobradiças)
      b(1.5, 5, 8, 9.5, 1.2, 1.6, IRON.tile, IRON.r, IRON.g, IRON.b),
      b(1.5, 5, 20, 21.5, 1.2, 1.6, IRON.tile, IRON.r, IRON.g, IRON.b),
      b(11, 14.5, 8, 9.5, 1.2, 1.6, IRON.tile, IRON.r, IRON.g, IRON.b),
      b(11, 14.5, 20, 21.5, 1.2, 1.6, IRON.tile, IRON.r, IRON.g, IRON.b),
      // Fechadura central e puxadores em argola
      b(7, 9, 13.5, 16.5, 1.1, 1.6, IRON.tile, IRON.r, IRON.g, IRON.b),
    ],
  },
  {
    key: 'tall_bookcase',
    name: 'Estante Alta de Biblioteca com Tomos',
    catalogId: '0650',
    category: 'cabinets_shelves',
    categoryLabel: 'Armários & Estantes',
    description: 'Estante de nogueira com 4 prateleiras repletas de tomos encadernados em couro, pergaminhos e frascos de tinta.',
    bounds: { minX: 0.05, maxX: 0.95, minY: 0.0, maxY: 1.8, minZ: 0.1, maxZ: 0.9 },
    multiBlock: { width: 1, height: 2, depth: 1 },
    boxes: [
      // Laterais e fundo da estante
      b(0.5, 2.5, 0, 28, 2, 14, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(13.5, 15.5, 0, 28, 2, 14, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(2, 14, 0, 28, 12.5, 14, WOOD_WALNUT.tile, WOOD_WALNUT.r * 0.8, WOOD_WALNUT.g * 0.8, WOOD_WALNUT.b * 0.8),
      // Prateleiras horizontais (4 níveis)
      b(2, 14, 1, 2.5, 2, 13, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(2, 14, 8, 9.5, 2, 13, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(2, 14, 15, 16.5, 2, 13, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(2, 14, 22, 23.5, 2, 13, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(0.5, 15.5, 27.5, 29, 1.5, 14.5, WOOD_WALNUT.tile, WOOD_WALNUT.r * 1.1, WOOD_WALNUT.g * 1.1, WOOD_WALNUT.b * 1.1),
      // Livros coloridos alinhados nas prateleiras
      b(2.5, 6.5, 2.5, 7.5, 4, 12, VELVET_RED.tile, VELVET_RED.r, VELVET_RED.g, VELVET_RED.b),
      b(7, 13.5, 2.5, 7.5, 4, 12, VELVET_BLUE.tile, VELVET_BLUE.r, VELVET_BLUE.g, VELVET_BLUE.b),
      b(2.5, 8.5, 9.5, 14.5, 4, 12, GOLD.tile, GOLD.r * 0.9, GOLD.g * 0.9, GOLD.b * 0.7),
      b(9, 13.5, 9.5, 14.5, 4, 12, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      b(3, 11, 16.5, 21.5, 4, 12, LINEN_WHITE.tile, LINEN_WHITE.r, LINEN_WHITE.g, LINEN_WHITE.b),
    ],
  },

  // --------------------------------------------------------------------------
  // CATEGORIA 6: BAÚS, ARCAS E COFRES (0781 - 0900)
  // --------------------------------------------------------------------------
  {
    key: 'reinforced_travel_chest',
    name: 'Arca Reforçada de Viagem',
    catalogId: '0781',
    category: 'chests_safes',
    categoryLabel: 'Baús, Arcas & Cofres',
    description: 'Tampa abobadada com tiras de ferro rebitadas, fechadura frontal em bronze e alças laterais funcionais para armazenar itens.',
    bounds: { minX: 0.1, maxX: 0.9, minY: 0.0, maxY: 0.8, minZ: 0.1, maxZ: 0.9 },
    isWardrobe: true, // Aciona a modal de armazenamento do baú
    boxes: [
      // Corpo do baú em carvalho escuro
      b(2, 14, 0, 9, 2, 14, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      // Tampa arqueada abaulada
      b(1.5, 14.5, 9, 11.5, 1.5, 14.5, WOOD_DARK.tile, WOOD_DARK.r * 1.05, WOOD_DARK.g * 1.05, WOOD_DARK.b * 1.05),
      b(3, 13, 11.5, 13, 3, 13, WOOD_DARK.tile, WOOD_DARK.r * 1.05, WOOD_DARK.g * 1.05, WOOD_DARK.b * 1.05),
      // Cintas de ferro forjado reforçando a estrutura
      b(1.8, 4.2, 0, 12, 1.8, 14.2, IRON.tile, IRON.r, IRON.g, IRON.b),
      b(11.8, 14.2, 0, 12, 1.8, 14.2, IRON.tile, IRON.r, IRON.g, IRON.b),
      // Fechadura em bronze fundido com buraco de fechadura
      b(7, 9, 7.5, 10.5, 1.6, 2.2, BRASS.tile, BRASS.r, BRASS.g, BRASS.b),
      // Alças de transporte laterais
      b(1.2, 2, 5, 7, 6.5, 9.5, IRON.tile, IRON.r, IRON.g, IRON.b),
      b(14, 14.8, 5, 7, 6.5, 9.5, IRON.tile, IRON.r, IRON.g, IRON.b),
    ],
  },
  {
    key: 'carved_guild_strongbox',
    name: 'Cofre de Ferro da Guilda dos Mercadores',
    catalogId: '0810',
    category: 'chests_safes',
    categoryLabel: 'Baús, Arcas & Cofres',
    description: 'Cofre pesado em ferro escurecido com cantoneiras blindadas e mecanismo de tranca mestre para tesouros preciosos.',
    bounds: { minX: 0.15, maxX: 0.85, minY: 0.0, maxY: 0.75, minZ: 0.15, maxZ: 0.85 },
    isWardrobe: true,
    boxes: [
      // Base e corpo blindado
      b(2.5, 13.5, 0, 10, 2.5, 13.5, IRON.tile, IRON.r * 0.85, IRON.g * 0.85, IRON.b * 0.85),
      // Cantoneiras em aço reforçado
      b(2, 4.5, 0, 11.5, 2, 4.5, IRON.tile, IRON.r * 1.2, IRON.g * 1.2, IRON.b * 1.2),
      b(11.5, 14, 0, 11.5, 2, 4.5, IRON.tile, IRON.r * 1.2, IRON.g * 1.2, IRON.b * 1.2),
      b(2, 4.5, 0, 11.5, 11.5, 14, IRON.tile, IRON.r * 1.2, IRON.g * 1.2, IRON.b * 1.2),
      b(11.5, 14, 0, 11.5, 11.5, 14, IRON.tile, IRON.r * 1.2, IRON.g * 1.2, IRON.b * 1.2),
      // Tampa espessa com rebites
      b(2.2, 13.8, 10, 12, 2.2, 13.8, IRON.tile, IRON.r, IRON.g, IRON.b),
      // Fechadura em latão com aro dourado
      b(6.5, 9.5, 6, 9.5, 2, 2.8, BRASS.tile, BRASS.r, BRASS.g, BRASS.b),
    ],
  },

  // --------------------------------------------------------------------------
  // CATEGORIA 7: COZINHA E DESPENSA (0901 - 1040)
  // --------------------------------------------------------------------------
  {
    key: 'kitchen_prep_counter',
    name: 'Balcão de Cozinha com Pia de Pedra',
    catalogId: '0901',
    category: 'kitchen_pantry',
    categoryLabel: 'Cozinha & Despensa',
    description: 'Bancada de preparo com tampo em granito lavado, cuba esculpida e prateleira inferior com panelas de ferro.',
    bounds: { minX: 0.0, maxX: 1.0, minY: 0.0, maxY: 0.95, minZ: 0.0, maxZ: 1.0 },
    boxes: [
      // 4 pernas de carvalho maciço
      b(1, 3.5, 0, 13, 1, 3.5, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(12.5, 15, 0, 13, 1, 3.5, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(1, 3.5, 0, 13, 12.5, 15, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(12.5, 15, 0, 13, 12.5, 15, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      // Prateleira inferior
      b(1.5, 14.5, 2, 3.5, 1.5, 14.5, WOOD_OAK.tile, WOOD_OAK.r * 0.9, WOOD_OAK.g * 0.9, WOOD_OAK.b * 0.9),
      // Tampo em granito esculpido com cuba
      b(0.5, 15.5, 13, 15, 0.5, 15.5, STONE_GRANITE.tile, STONE_GRANITE.r, STONE_GRANITE.g, STONE_GRANITE.b),
      b(3, 9, 11, 13, 3, 9, STONE_DARK.tile, STONE_DARK.r, STONE_DARK.g, STONE_DARK.b), // cuba funda
      // Panela de ferro fundido na prateleira
      b(10, 13.5, 3.5, 6.5, 10, 13.5, IRON.tile, IRON.r * 0.7, IRON.g * 0.7, IRON.b * 0.7),
    ],
  },
  {
    key: 'hearth_iron_cauldron',
    name: 'Caldeirão Medieval sobre Trempe de Ferro',
    catalogId: '0930',
    category: 'kitchen_pantry',
    categoryLabel: 'Cozinha & Despensa',
    description: 'Trempe de ferro forjado sustentando caldeirão abaulado fumegante com concha de madeira pendurada.',
    bounds: { minX: 0.15, maxX: 0.85, minY: 0.0, maxY: 0.9, minZ: 0.15, maxZ: 0.85 },
    emitsLight: true,
    lightLevel: 10,
    boxes: [
      // Braseiro no piso (cinzas e brasas quentes)
      b(3, 13, 0, 1.5, 3, 13, TILE.COAL_EMBER, 1.3, 0.8, 0.3),
      // 3 pernas da trempe de ferro forjado
      b(2, 3.5, 0, 9, 2, 3.5, IRON.tile, IRON.r, IRON.g, IRON.b),
      b(12.5, 14, 0, 9, 2, 3.5, IRON.tile, IRON.r, IRON.g, IRON.b),
      b(7.2, 8.8, 0, 9, 12.5, 14, IRON.tile, IRON.r, IRON.g, IRON.b),
      // Aro de suporte
      b(3, 13, 8.5, 10, 3, 13, IRON.tile, IRON.r * 1.1, IRON.g * 1.1, IRON.b * 1.1),
      // Bojo abaulado do caldeirão
      b(4, 12, 3, 10, 4, 12, IRON.tile, IRON.r * 0.8, IRON.g * 0.8, IRON.b * 0.8),
      b(3, 13, 6, 9.5, 3, 13, IRON.tile, IRON.r * 0.8, IRON.g * 0.8, IRON.b * 0.8),
      // Borda espessa e caldo fervente
      b(3.5, 12.5, 9.5, 11, 3.5, 12.5, IRON.tile, IRON.r, IRON.g, IRON.b),
      b(4.5, 11.5, 9, 10, 4.5, 11.5, POTION_AMBER.tile, POTION_AMBER.r, POTION_AMBER.g, POTION_AMBER.b),
    ],
  },

  // --------------------------------------------------------------------------
  // CATEGORIA 8: TAVERNA E HOSPEDARIA (1041 - 1160)
  // --------------------------------------------------------------------------
  {
    key: 'tavern_bar_counter',
    name: 'Balcão de Taverna com Barril de Chopp',
    catalogId: '1041',
    category: 'tavern_inn',
    categoryLabel: 'Taverna & Hospedaria',
    description: 'Balcão maciço em carvalho com torneira de latão polido, barril de chopp e canecos de estanho prontos para servir.',
    bounds: { minX: 0.0, maxX: 1.0, minY: 0.0, maxY: 1.15, minZ: 0.0, maxZ: 1.0 },
    multiBlock: { width: 2, height: 1, depth: 1 },
    boxes: [
      // Base fechada em tábuas de carvalho
      b(0.5, 15.5, 0, 13, 1.5, 14.5, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      // Tampo lustrado espesso com borda de proteção
      b(0, 16, 13, 15, 0, 16, WOOD_OAK.tile, WOOD_OAK.r * 1.1, WOOD_OAK.g * 1.1, WOOD_OAK.b * 1.1),
      // Barril de chopp de carvalho sobre calço
      b(2, 8, 15, 21, 5, 11, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(1.5, 8.5, 16, 20, 4.5, 11.5, WOOD_WALNUT.tile, WOOD_WALNUT.r * 0.95, WOOD_WALNUT.g * 0.95, WOOD_WALNUT.b * 0.95),
      // Cintas de ferro do barril
      b(1.8, 8.2, 16.5, 17.5, 4.8, 11.2, IRON.tile, IRON.r, IRON.g, IRON.b),
      b(1.8, 8.2, 18.5, 19.5, 4.8, 11.2, IRON.tile, IRON.r, IRON.g, IRON.b),
      // Torneira de latão e pingo dourado
      b(4.5, 5.5, 17, 18, 3, 5, BRASS.tile, BRASS.r, BRASS.g, BRASS.b),
      // 2 canecos de estanho sobre o balcão
      b(11, 13, 15, 18, 5, 7, IRON.tile, IRON.r * 1.4, IRON.g * 1.4, IRON.b * 1.4),
      b(11, 13, 15, 18, 9, 11, IRON.tile, IRON.r * 1.4, IRON.g * 1.4, IRON.b * 1.4),
    ],
  },
  {
    key: 'keg_storage_rack',
    name: 'Suporte de Barris de Vinho e Hidromel',
    catalogId: '1070',
    category: 'tavern_inn',
    categoryLabel: 'Taverna & Hospedaria',
    description: 'Armação de vigas cruzadas sustentando dois tonéis de carvalho com torneiras e bacias aparadoras.',
    bounds: { minX: 0.1, maxX: 0.9, minY: 0.0, maxY: 1.3, minZ: 0.1, maxZ: 0.9 },
    boxes: [
      // Cavalete em A de vigas de madeira
      b(1, 3.5, 0, 18, 2, 4.5, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      b(12.5, 15, 0, 18, 2, 4.5, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      b(1, 3.5, 0, 18, 11.5, 14, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      b(12.5, 15, 0, 18, 11.5, 14, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      // Travessas de apoio dos barris
      b(2, 14, 4, 6, 3, 13, WOOD_DARK.tile, WOOD_DARK.r * 0.9, WOOD_DARK.g * 0.9, WOOD_DARK.b * 0.9),
      b(2, 14, 12, 14, 3, 13, WOOD_DARK.tile, WOOD_DARK.r * 0.9, WOOD_DARK.g * 0.9, WOOD_DARK.b * 0.9),
      // Barril Inferior
      b(3.5, 12.5, 6, 12, 4, 12, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      // Barril Superior
      b(4, 12, 14, 19.5, 4.5, 11.5, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
    ],
  },

  // --------------------------------------------------------------------------
  // CATEGORIA 9: BANCADA E OFICINA PROFISSIONAL (1161 - 1340)
  // --------------------------------------------------------------------------
  {
    key: 'steel_anvil_log',
    name: 'Bigorna de Aço sobre Cepo de Madeira',
    catalogId: '1161',
    category: 'workshop_forge',
    categoryLabel: 'Bancada & Oficina',
    description: 'Cepo de carvalho maciço reforçado com cintas de ferro, sustentando bigorna de aço forjado com bico cônico e mesa plana.',
    bounds: { minX: 0.15, maxX: 0.85, minY: 0.0, maxY: 0.95, minZ: 0.1, maxZ: 0.9 },
    boxes: [
      // Cepo de madeira rústica com casca
      b(3, 13, 0, 7, 3, 13, WOOD_DARK.tile, WOOD_DARK.r * 0.8, WOOD_DARK.g * 0.8, WOOD_DARK.b * 0.8),
      // Cinta de ferro forjado ao redor do cepo
      b(2.8, 13.2, 4, 5.5, 2.8, 13.2, IRON.tile, IRON.r, IRON.g, IRON.b),
      // Base alargada da bigorna
      b(4, 12, 7, 9, 4.5, 11.5, IRON.tile, IRON.r * 0.9, IRON.g * 0.9, IRON.b * 0.9),
      // Cintura central da bigorna
      b(5.5, 10.5, 9, 11.5, 5.5, 10.5, IRON.tile, IRON.r * 0.9, IRON.g * 0.9, IRON.b * 0.9),
      // Mesa plana de forjamento
      b(3, 12, 11.5, 14.5, 5, 11, IRON.tile, IRON.r * 1.2, IRON.g * 1.2, IRON.b * 1.2),
      // Bico cônico pontiagudo frontal
      b(0.5, 3, 12, 14, 6.5, 9.5, IRON.tile, IRON.r * 1.15, IRON.g * 1.15, IRON.b * 1.15),
      // Talão e furo hardy posterior
      b(12, 15, 12, 14, 6.5, 9.5, IRON.tile, IRON.r * 1.15, IRON.g * 1.15, IRON.b * 1.15),
      // Martelo de ferreiro repousado sobre a bigorna
      b(6, 10, 14.5, 15.5, 4, 6, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(8.5, 10.5, 14.5, 16.5, 3.5, 6.5, IRON.tile, IRON.r * 0.7, IRON.g * 0.7, IRON.b * 0.7),
    ],
  },
  {
    key: 'carpenter_workbench',
    name: 'Bancada de Marceneiro com Morsa',
    catalogId: '1180',
    category: 'workshop_forge',
    categoryLabel: 'Bancada & Oficina',
    description: 'Bancada de faia pesada com fuso de morsa em madeira, poço de ferramentas e gaveta para plainas e formões.',
    bounds: { minX: 0.0, maxX: 1.0, minY: 0.0, maxY: 0.95, minZ: 0.0, maxZ: 1.0 },
    boxes: [
      // 4 pernas quadradas espessas com travessas
      b(1, 3.5, 0, 13, 1, 3.5, WOOD_ASH.tile, WOOD_ASH.r, WOOD_ASH.g, WOOD_ASH.b),
      b(12.5, 15, 0, 13, 1, 3.5, WOOD_ASH.tile, WOOD_ASH.r, WOOD_ASH.g, WOOD_ASH.b),
      b(1, 3.5, 0, 13, 12.5, 15, WOOD_ASH.tile, WOOD_ASH.r, WOOD_ASH.g, WOOD_ASH.b),
      b(12.5, 15, 0, 13, 12.5, 15, WOOD_ASH.tile, WOOD_ASH.r, WOOD_ASH.g, WOOD_ASH.b),
      b(1.5, 14.5, 2, 4, 1.5, 14.5, WOOD_ASH.tile, WOOD_ASH.r * 0.9, WOOD_ASH.g * 0.9, WOOD_ASH.b * 0.9),
      // Tampo espesso com poço rebaixado
      b(0.5, 15.5, 12, 14.5, 0.5, 15.5, WOOD_ASH.tile, WOOD_ASH.r, WOOD_ASH.g, WOOD_ASH.b),
      // Morsa frontal com manípulo
      b(0, 1, 10, 14, 2, 7, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      b(-1, 0, 11.5, 12.5, 4, 5, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      // Plaina de carpinteiro sobre a mesa
      b(9, 13, 14.5, 16.5, 8, 10.5, WOOD_DARK.tile, WOOD_DARK.r * 0.8, WOOD_DARK.g * 0.8, WOOD_DARK.b * 0.8),
    ],
  },

  // --------------------------------------------------------------------------
  // CATEGORIA 10: BIBLIOTECA E ESTUDO (1341 - 1440)
  // --------------------------------------------------------------------------
  {
    key: 'illuminated_lectern',
    name: 'Atril com Manuscrito Iluminado Aberto',
    catalogId: '1341',
    category: 'library_study',
    categoryLabel: 'Biblioteca & Estudo',
    description: 'Pedestal torneado com base em trevo gótico sustentando púlpito inclinado com grande tomo iluminado aberto.',
    bounds: { minX: 0.15, maxX: 0.85, minY: 0.0, maxY: 1.25, minZ: 0.15, maxZ: 0.85 },
    boxes: [
      // Base em trevo gótico facetada
      b(3, 13, 0, 2, 3, 13, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      // Haste / pilar torneado
      b(6.5, 9.5, 2, 13, 6.5, 9.5, WOOD_DARK.tile, WOOD_DARK.r * 1.05, WOOD_DARK.g * 1.05, WOOD_DARK.b * 1.05),
      // Capitel de transição
      b(5, 11, 12, 13.5, 5, 11, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      // Prancha inclinada de leitura
      b(2, 14, 13.5, 15, 3, 13, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      b(2, 14, 15, 17.5, 7, 14, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      // Friso de retenção inferior
      b(2, 14, 13.2, 14.5, 2.5, 3.5, BRASS.tile, BRASS.r, BRASS.g, BRASS.b),
      // Manuscrito aberto com páginas de pergaminho
      b(3, 13, 14.5, 16.5, 4, 12, LINEN_WHITE.tile, LINEN_WHITE.r, LINEN_WHITE.g, LINEN_WHITE.b),
      // Fita marcadora vermelha pendente
      b(7.6, 8.4, 12.5, 16.5, 3.5, 4.2, VELVET_RED.tile, VELVET_RED.r, VELVET_RED.g, VELVET_RED.b),
    ],
  },
  {
    key: 'astrolabe_study_table',
    name: 'Mesa de Astrônomo com Astrolábio',
    catalogId: '1370',
    category: 'library_study',
    categoryLabel: 'Biblioteca & Estudo',
    description: 'Mesa redonda de nogueira com mapa estelar desdobrado, astrolábio esférico em latão e lupa de cristal.',
    bounds: { minX: 0.1, maxX: 0.9, minY: 0.0, maxY: 1.15, minZ: 0.1, maxZ: 0.9 },
    boxes: [
      // 3 pernas curvas com sapatas de bronze
      b(3, 5, 0, 11, 3, 5, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(11, 13, 0, 11, 3, 5, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(7, 9, 0, 11, 11, 13, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      // Tampo circular
      b(2, 14, 11, 12.5, 2, 14, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      // Mapa estelar aberto
      b(4, 11, 12.6, 12.9, 4, 11, LINEN_WHITE.tile, LINEN_WHITE.r * 0.9, LINEN_WHITE.g * 0.85, LINEN_WHITE.b * 0.7),
      // Astrolábio de latão com anéis armilares
      b(9.5, 13.5, 12.8, 17, 8.5, 12.5, BRASS.tile, BRASS.r, BRASS.g, BRASS.b),
    ],
  },

  // --------------------------------------------------------------------------
  // CATEGORIA 11: MÓVEIS RELIGIOSOS (1441 - 1520)
  // --------------------------------------------------------------------------
  {
    key: 'sacred_stone_altar',
    name: 'Altar Sagrado de Pedra com Cálice Dourado',
    catalogId: '1441',
    category: 'religious_temple',
    categoryLabel: 'Móveis Religiosos',
    description: 'Monólito esculpido em calcário com relevo de cruz, cálice dourado e velas votivas acesas que emitem luz cálida.',
    bounds: { minX: 0.05, maxX: 0.95, minY: 0.0, maxY: 1.1, minZ: 0.1, maxZ: 0.9 },
    emitsLight: true,
    lightLevel: 14,
    boxes: [
      // Degrau inferior da base
      b(0.5, 15.5, 0, 2.5, 1, 15, STONE_DARK.tile, STONE_DARK.r, STONE_DARK.g, STONE_DARK.b),
      // Bloco do altar com baixo-relevo
      b(1.5, 14.5, 2.5, 12.5, 2, 14, STONE_GRANITE.tile, STONE_GRANITE.r, STONE_GRANITE.g, STONE_GRANITE.b),
      // Toalha litúrgica de linho branca sobreposta
      b(2.5, 13.5, 12.5, 13, 2, 14, LINEN_WHITE.tile, LINEN_WHITE.r, LINEN_WHITE.g, LINEN_WHITE.b),
      b(2.5, 13.5, 7, 12.5, 1.8, 2.2, LINEN_WHITE.tile, LINEN_WHITE.r, LINEN_WHITE.g, LINEN_WHITE.b),
      // Cálice dourado sagrado
      b(7, 9, 13, 16.5, 7, 9, GOLD.tile, GOLD.r, GOLD.g, GOLD.b),
      // Par de velas acesas com chamas cintilantes
      b(3, 4.5, 13, 16, 4, 5.5, LINEN_WHITE.tile, LINEN_WHITE.r, LINEN_WHITE.g, LINEN_WHITE.b),
      b(3.3, 4.2, 16, 17.5, 4.3, 5.2, FLAME.tile, FLAME.r, FLAME.g, FLAME.b),
      b(11.5, 13, 13, 16, 4, 5.5, LINEN_WHITE.tile, LINEN_WHITE.r, LINEN_WHITE.g, LINEN_WHITE.b),
      b(11.8, 12.7, 16, 17.5, 4.3, 5.2, FLAME.tile, FLAME.r, FLAME.g, FLAME.b),
    ],
  },
  {
    key: 'prayer_kneeler',
    name: 'Reclinatório de Preces em Mogno',
    catalogId: '1470',
    category: 'religious_temple',
    categoryLabel: 'Móveis Religiosos',
    description: 'Apoio almofadado para joelhos com parapeito alto para missal e entalhe frontal em arco gótico.',
    bounds: { minX: 0.15, maxX: 0.85, minY: 0.0, maxY: 1.05, minZ: 0.15, maxZ: 0.85 },
    seatHeight: 0.25,
    isSeatable: true,
    boxes: [
      // Base e almofada baixa para os joelhos
      b(2, 14, 0, 2, 8, 14, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      b(3, 13, 2, 4, 8.5, 13.5, VELVET_RED.tile, VELVET_RED.r, VELVET_RED.g, VELVET_RED.b),
      // Colunas laterais que sobem até o apoio de mãos
      b(2, 4, 2, 15, 2, 4, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      b(12, 14, 2, 15, 2, 4, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      // Painel frontal entalhado
      b(3.5, 12.5, 3, 14, 2.5, 3.5, WOOD_DARK.tile, WOOD_DARK.r * 0.9, WOOD_DARK.g * 0.9, WOOD_DARK.b * 0.9),
      // Parapeito superior inclinado para apoio de braços e livros
      b(1.5, 14.5, 14.5, 16.5, 1.5, 6, WOOD_DARK.tile, WOOD_DARK.r * 1.05, WOOD_DARK.g * 1.05, WOOD_DARK.b * 1.05),
    ],
  },

  // --------------------------------------------------------------------------
  // CATEGORIA 12: CASTELO E PALÁCIO (1521 - 1640)
  // --------------------------------------------------------------------------
  {
    key: 'grand_palace_chandelier',
    name: 'Candelabro Alto de Salão Nobre',
    catalogId: '1521',
    category: 'castle_palace',
    categoryLabel: 'Castelo & Palácio',
    description: 'Pedestal monumental dourado com 6 braços curvados sustentando velas que emitem iluminação cálida por todo o salão.',
    bounds: { minX: 0.15, maxX: 0.85, minY: 0.0, maxY: 1.7, minZ: 0.15, maxZ: 0.85 },
    emitsLight: true,
    lightLevel: 14,
    multiBlock: { width: 1, height: 2, depth: 1 },
    boxes: [
      // Base em tripé com garras ornamentadas
      b(2, 14, 0, 2.5, 2, 14, GOLD.tile, GOLD.r * 0.9, GOLD.g * 0.9, GOLD.b * 0.9),
      // Coluna central que sobe até y=20
      b(6.5, 9.5, 2.5, 20, 6.5, 9.5, GOLD.tile, GOLD.r, GOLD.g, GOLD.b),
      // Coroa com anel de braços
      b(3, 13, 19, 21, 3, 13, GOLD.tile, GOLD.r, GOLD.g, GOLD.b),
      // 4 pratos e velas nos pontos cardeais
      b(1, 3, 20.5, 21.5, 6.5, 9.5, GOLD.tile, GOLD.r, GOLD.g, GOLD.b),
      b(1.5, 2.5, 21.5, 24, 7, 9, LINEN_WHITE.tile, LINEN_WHITE.r, LINEN_WHITE.g, LINEN_WHITE.b),
      b(1.7, 2.3, 24, 25.5, 7.3, 8.7, FLAME.tile, FLAME.r, FLAME.g, FLAME.b),

      b(13, 15, 20.5, 21.5, 6.5, 9.5, GOLD.tile, GOLD.r, GOLD.g, GOLD.b),
      b(13.5, 14.5, 21.5, 24, 7, 9, LINEN_WHITE.tile, LINEN_WHITE.r, LINEN_WHITE.g, LINEN_WHITE.b),
      b(13.7, 14.3, 24, 25.5, 7.3, 8.7, FLAME.tile, FLAME.r, FLAME.g, FLAME.b),

      b(6.5, 9.5, 20.5, 21.5, 1, 3, GOLD.tile, GOLD.r, GOLD.g, GOLD.b),
      b(7, 9, 21.5, 24, 1.5, 2.5, LINEN_WHITE.tile, LINEN_WHITE.r, LINEN_WHITE.g, LINEN_WHITE.b),
      b(7.3, 8.7, 24, 25.5, 1.7, 2.3, FLAME.tile, FLAME.r, FLAME.g, FLAME.b),

      b(6.5, 9.5, 20.5, 21.5, 13, 15, GOLD.tile, GOLD.r, GOLD.g, GOLD.b),
      b(7, 9, 21.5, 24, 13.5, 14.5, LINEN_WHITE.tile, LINEN_WHITE.r, LINEN_WHITE.g, LINEN_WHITE.b),
      b(7.3, 8.7, 24, 25.5, 13.7, 14.3, FLAME.tile, FLAME.r, FLAME.g, FLAME.b),
    ],
  },
  {
    key: 'royal_council_table',
    name: 'Mesa Redonda do Conselho Real com Brasão',
    catalogId: '1550',
    category: 'castle_palace',
    categoryLabel: 'Castelo & Palácio',
    description: 'Mesa monumental de carvalho negro com incrustações de ouro e nogueira, usada pelos generais e nobres do rei.',
    bounds: { minX: 0.0, maxX: 1.0, minY: 0.0, maxY: 0.95, minZ: 0.0, maxZ: 1.0 },
    multiBlock: { width: 2, height: 1, depth: 2 },
    boxes: [
      // Base monumental em pedestal central quádruplo
      b(4, 12, 0, 3, 4, 12, WOOD_NEAR_BLACK.tile, WOOD_NEAR_BLACK.r, WOOD_NEAR_BLACK.g, WOOD_NEAR_BLACK.b),
      b(5, 11, 3, 12, 5, 11, WOOD_NEAR_BLACK.tile, WOOD_NEAR_BLACK.r * 1.1, WOOD_NEAR_BLACK.g * 1.1, WOOD_NEAR_BLACK.b * 1.1),
      // Tampo monumental com borda em ouro
      b(0.5, 15.5, 12, 14.5, 0.5, 15.5, WOOD_NEAR_BLACK.tile, WOOD_NEAR_BLACK.r, WOOD_NEAR_BLACK.g, WOOD_NEAR_BLACK.b),
      b(0, 16, 13.5, 14.5, 0, 16, GOLD.tile, GOLD.r, GOLD.g, GOLD.b),
      // Medalhão central incrustado com brasão
      b(5, 11, 14.6, 14.8, 5, 11, GOLD.tile, GOLD.r * 1.2, GOLD.g * 1.2, GOLD.b * 1.2),
    ],
  },

  // --------------------------------------------------------------------------
  // CATEGORIA 13: MÓVEIS COMERCIAIS (1641 - 1740)
  // --------------------------------------------------------------------------
  {
    key: 'market_stall_canopy',
    name: 'Barraca de Feira Medieval com Toldo Listrado',
    catalogId: '1641',
    category: 'commercial_market',
    categoryLabel: 'Móveis Comerciais',
    description: 'Balcão de madeira rústica com postes elevados e toldo listrado em vermelho e branco para exposição de mercadorias.',
    bounds: { minX: 0.0, maxX: 1.0, minY: 0.0, maxY: 1.8, minZ: 0.0, maxZ: 1.0 },
    multiBlock: { width: 1, height: 2, depth: 1 },
    boxes: [
      // Balcão de exposição
      b(1, 15, 0, 10, 2, 14, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(0.5, 15.5, 10, 11.5, 1.5, 14.5, WOOD_OAK.tile, WOOD_OAK.r * 1.1, WOOD_OAK.g * 1.1, WOOD_OAK.b * 1.1),
      // 4 postes do toldo subindo até y=27
      b(0.5, 2, 11.5, 27, 1.5, 3, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(14, 15.5, 11.5, 27, 1.5, 3, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(0.5, 2, 11.5, 27, 13, 14.5, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(14, 15.5, 11.5, 27, 13, 14.5, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      // Toldo listrado inclinado
      b(0, 16, 26, 28, 0, 16, VELVET_RED.tile, VELVET_RED.r, VELVET_RED.g, VELVET_RED.b),
      b(4, 8, 25.8, 28.2, 0, 16, LINEN_WHITE.tile, LINEN_WHITE.r, LINEN_WHITE.g, LINEN_WHITE.b),
      b(12, 16, 25.8, 28.2, 0, 16, LINEN_WHITE.tile, LINEN_WHITE.r, LINEN_WHITE.g, LINEN_WHITE.b),
    ],
  },
  {
    key: 'merchant_balance_scale',
    name: 'Balcão com Balança de Latão e Pesos',
    catalogId: '1700',
    category: 'commercial_market',
    categoryLabel: 'Móveis Comerciais',
    description: 'Bancada comercial de atendimento com balança de precisão em latão de dois pratos e gaveta de moedas.',
    bounds: { minX: 0.1, maxX: 0.9, minY: 0.0, maxY: 1.2, minZ: 0.1, maxZ: 0.9 },
    boxes: [
      // Balcão de atendimento
      b(1, 15, 0, 11, 2, 14, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(0.5, 15.5, 11, 12.5, 1.5, 14.5, WOOD_WALNUT.tile, WOOD_WALNUT.r * 1.1, WOOD_WALNUT.g * 1.1, WOOD_WALNUT.b * 1.1),
      // Pedestal da balança
      b(6.5, 9.5, 12.5, 14, 6.5, 9.5, BRASS.tile, BRASS.r, BRASS.g, BRASS.b),
      // Haste transversal com cordões
      b(3, 13, 17, 18, 7.5, 8.5, BRASS.tile, BRASS.r, BRASS.g, BRASS.b),
      // Prato Esquerdo
      b(2, 6, 14.5, 15.2, 6, 10, BRASS.tile, BRASS.r * 1.05, BRASS.g * 1.05, BRASS.b * 1.05),
      // Prato Direito com pesos
      b(10, 14, 15, 15.7, 6, 10, BRASS.tile, BRASS.r * 1.05, BRASS.g * 1.05, BRASS.b * 1.05),
    ],
  },

  // --------------------------------------------------------------------------
  // CATEGORIA 14: JARDIM E ÁREA EXTERNA (1741 - 1840)
  // --------------------------------------------------------------------------
  {
    key: 'chiseled_stone_bench',
    name: 'Banco de Praça em Cantaria de Pedra',
    catalogId: '1741',
    category: 'garden_outdoor',
    categoryLabel: 'Jardim & Externo',
    description: 'Assento maciço polido em pedra de cantaria com suportes laterais entalhados em volutas clássicas.',
    bounds: { minX: 0.05, maxX: 0.95, minY: 0.0, maxY: 0.6, minZ: 0.15, maxZ: 0.85 },
    seatHeight: 0.45,
    isSeatable: true,
    boxes: [
      // 2 pés em volutas de pedra
      b(1.5, 4.5, 0, 7, 2.5, 13.5, STONE_GRANITE.tile, STONE_GRANITE.r * 0.9, STONE_GRANITE.g * 0.9, STONE_GRANITE.b * 0.9),
      b(11.5, 14.5, 0, 7, 2.5, 13.5, STONE_GRANITE.tile, STONE_GRANITE.r * 0.9, STONE_GRANITE.g * 0.9, STONE_GRANITE.b * 0.9),
      // Assento monolítico espesso de pedra polida
      b(0.5, 15.5, 7, 9.5, 2, 14, STONE_GRANITE.tile, STONE_GRANITE.r, STONE_GRANITE.g, STONE_GRANITE.b),
    ],
  },
  {
    key: 'rustic_water_well',
    name: 'Brocal de Poço com Roldana e Balde',
    catalogId: '1770',
    category: 'garden_outdoor',
    categoryLabel: 'Jardim & Externo',
    description: 'Parapeito circular em pedras assentadas com vigas de carvalho em arco, roldana e balde suspenso.',
    bounds: { minX: 0.0, maxX: 1.0, minY: 0.0, maxY: 1.8, minZ: 0.0, maxZ: 1.0 },
    multiBlock: { width: 1, height: 2, depth: 1 },
    boxes: [
      // Parede de pedras do brocal (com cavidade no centro)
      b(1, 15, 0, 9, 1, 3.5, STONE_DARK.tile, STONE_DARK.r, STONE_DARK.g, STONE_DARK.b),
      b(1, 15, 0, 9, 12.5, 15, STONE_DARK.tile, STONE_DARK.r, STONE_DARK.g, STONE_DARK.b),
      b(1, 3.5, 0, 9, 3.5, 12.5, STONE_DARK.tile, STONE_DARK.r, STONE_DARK.g, STONE_DARK.b),
      b(12.5, 15, 0, 9, 3.5, 12.5, STONE_DARK.tile, STONE_DARK.r, STONE_DARK.g, STONE_DARK.b),
      // Vigas laterais de madeira (sobe até y=27)
      b(1.5, 3.5, 9, 27, 7, 9, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      b(12.5, 14.5, 9, 27, 7, 9, WOOD_OAK.tile, WOOD_OAK.r, WOOD_OAK.g, WOOD_OAK.b),
      // Trave superior com telhadinho de telhas
      b(0, 16, 26, 28, 5, 11, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      // Balde de madeira com alça pendente
      b(6, 10, 9, 14, 6, 10, WOOD_OAK.tile, WOOD_OAK.r * 0.9, WOOD_OAK.g * 0.9, WOOD_OAK.b * 0.9),
      b(5.8, 10.2, 14, 15.5, 7.5, 8.5, IRON.tile, IRON.r, IRON.g, IRON.b),
    ],
  },

  // --------------------------------------------------------------------------
  // CATEGORIA 15: MASMORRA E PRISÃO (1841 - 1900)
  // --------------------------------------------------------------------------
  {
    key: 'wooden_pillory_stocks',
    name: 'Pelourinho de Madeira com Algemas de Ferro',
    catalogId: '1841',
    category: 'dungeon_prison',
    categoryLabel: 'Masmorra & Prisão',
    description: 'Poste duplo articulado com aberturas entalhadas para cabeça e punhos de prisioneiros, cintado em ferro oxidado.',
    bounds: { minX: 0.1, maxX: 0.9, minY: 0.0, maxY: 1.5, minZ: 0.15, maxZ: 0.85 },
    seatHeight: 0.45,
    isSeatable: true,
    boxes: [
      // Postes laterais fincados no piso
      b(2, 4.5, 0, 23, 6.5, 9.5, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      b(11.5, 14, 0, 23, 6.5, 9.5, WOOD_DARK.tile, WOOD_DARK.r, WOOD_DARK.g, WOOD_DARK.b),
      // Prancha inferior e prancha superior com orifícios
      b(1, 15, 11, 15, 7, 9, WOOD_DARK.tile, WOOD_DARK.r * 0.9, WOOD_DARK.g * 0.9, WOOD_DARK.b * 0.9),
      b(1, 15, 16, 20, 7, 9, WOOD_DARK.tile, WOOD_DARK.r * 0.9, WOOD_DARK.g * 0.9, WOOD_DARK.b * 0.9),
      // Dobradiças e trancas de ferro martelado
      b(1.5, 4.5, 15.2, 16.8, 6.6, 9.4, IRON.tile, IRON.r * 0.8, IRON.g * 0.8, IRON.b * 0.8),
      b(11.5, 14.5, 15.2, 16.8, 6.6, 9.4, IRON.tile, IRON.r * 0.8, IRON.g * 0.8, IRON.b * 0.8),
    ],
  },
  {
    key: 'hanging_iron_cage',
    name: 'Gaiola de Ferro Forjado Suspensa',
    catalogId: '1870',
    category: 'dungeon_prison',
    categoryLabel: 'Masmorra & Prisão',
    description: 'Jaula cilíndrica de barras de ferro forjado unidas por anéis rebitados e corrente superior de sustentação.',
    bounds: { minX: 0.1, maxX: 0.9, minY: 0.0, maxY: 1.5, minZ: 0.1, maxZ: 0.9 },
    boxes: [
      // Piso em grelha de ferro
      b(2, 14, 1, 2.5, 2, 14, IRON.tile, IRON.r, IRON.g, IRON.b),
      // 4 barras verticais principais
      b(2, 3.5, 2.5, 21, 2, 3.5, IRON.tile, IRON.r, IRON.g, IRON.b),
      b(12.5, 14, 2.5, 21, 2, 3.5, IRON.tile, IRON.r, IRON.g, IRON.b),
      b(2, 3.5, 2.5, 21, 12.5, 14, IRON.tile, IRON.r, IRON.g, IRON.b),
      b(12.5, 14, 2.5, 21, 12.5, 14, IRON.tile, IRON.r, IRON.g, IRON.b),
      // Cintas horizontais e teto cônico
      b(2, 14, 11, 12, 2, 14, IRON.tile, IRON.r * 1.1, IRON.g * 1.1, IRON.b * 1.1),
      b(2, 14, 20.5, 22, 2, 14, IRON.tile, IRON.r * 1.1, IRON.g * 1.1, IRON.b * 1.1),
      // Argola de suspensão no topo
      b(7, 9, 22, 25, 7, 9, IRON.tile, IRON.r * 1.2, IRON.g * 1.2, IRON.b * 1.2),
    ],
  },

  // --------------------------------------------------------------------------
  // CATEGORIA 16: MÓVEIS FANTÁSTICOS E ARCANOS (1901 - 2020)
  // --------------------------------------------------------------------------
  {
    key: 'alchemical_brewing_stand',
    name: 'Bancada de Alquimia com Alambiques',
    catalogId: '1901',
    category: 'arcane_fantasy',
    categoryLabel: 'Fantásticos & Arcanos',
    description: 'Mesa de madeira nobre escura com retortas de vidro, condensador serpentino de cobre e poções borbulhantes.',
    bounds: { minX: 0.05, maxX: 0.95, minY: 0.0, maxY: 1.25, minZ: 0.05, maxZ: 0.95 },
    emitsLight: true,
    lightLevel: 12,
    boxes: [
      // 4 pernas e tampo de madeira escura
      b(1, 3.5, 0, 11, 1, 3.5, WOOD_NEAR_BLACK.tile, WOOD_NEAR_BLACK.r, WOOD_NEAR_BLACK.g, WOOD_NEAR_BLACK.b),
      b(12.5, 15, 0, 11, 1, 3.5, WOOD_NEAR_BLACK.tile, WOOD_NEAR_BLACK.r, WOOD_NEAR_BLACK.g, WOOD_NEAR_BLACK.b),
      b(1, 3.5, 0, 11, 12.5, 15, WOOD_NEAR_BLACK.tile, WOOD_NEAR_BLACK.r, WOOD_NEAR_BLACK.g, WOOD_NEAR_BLACK.b),
      b(12.5, 15, 0, 11, 12.5, 15, WOOD_NEAR_BLACK.tile, WOOD_NEAR_BLACK.r, WOOD_NEAR_BLACK.g, WOOD_NEAR_BLACK.b),
      b(0.5, 15.5, 11, 12.5, 0.5, 15.5, WOOD_NEAR_BLACK.tile, WOOD_NEAR_BLACK.r, WOOD_NEAR_BLACK.g, WOOD_NEAR_BLACK.b),
      // Fornilho / queimador em latão
      b(2.5, 6.5, 12.5, 14, 4, 8, BRASS.tile, BRASS.r, BRASS.g, BRASS.b),
      // Balão de fundo redondo com poção âmbar fervente
      b(3, 6, 14, 18, 4.5, 7.5, POTION_AMBER.tile, POTION_AMBER.r, POTION_AMBER.g, POTION_AMBER.b),
      // Tubo serpentino de cobre
      b(6, 10, 16.5, 17.5, 5.5, 6.5, BRASS.tile, BRASS.r * 1.2, BRASS.g * 0.8, BRASS.b * 0.4),
      // Frasco coletor com mana ciano brilhante
      b(9.5, 13.5, 12.5, 16.5, 4.5, 8.5, MANA_CYAN.tile, MANA_CYAN.r, MANA_CYAN.g, MANA_CYAN.b),
      // Estantezinha com 3 tubos de ensaio coloridos
      b(2, 6, 12.5, 15, 11, 14, WOOD_WALNUT.tile, WOOD_WALNUT.r, WOOD_WALNUT.g, WOOD_WALNUT.b),
      b(2.5, 3.5, 14, 17, 12, 13, VELVET_RED.tile, VELVET_RED.r, VELVET_RED.g, VELVET_RED.b),
      b(4.5, 5.5, 14, 17, 12, 13, MANA_CYAN.tile, MANA_CYAN.r, MANA_CYAN.g, MANA_CYAN.b),
    ],
  },
  {
    key: 'enchanted_rune_pedestal',
    name: 'Pedestal com Cristal de Mana Flutuante',
    catalogId: '1940',
    category: 'arcane_fantasy',
    categoryLabel: 'Fantásticos & Arcanos',
    description: 'Pilar de pedra escura gravado com glifos arcanos cintilantes sustentando um cristal de mana puro flutuante.',
    bounds: { minX: 0.15, maxX: 0.85, minY: 0.0, maxY: 1.35, minZ: 0.15, maxZ: 0.85 },
    emitsLight: true,
    lightLevel: 14,
    boxes: [
      // Base escalonada de pedra
      b(2, 14, 0, 3, 2, 14, STONE_DARK.tile, STONE_DARK.r, STONE_DARK.g, STONE_DARK.b),
      // Coluna octogonal
      b(4.5, 11.5, 3, 14, 4.5, 11.5, STONE_DARK.tile, STONE_DARK.r * 1.1, STONE_DARK.g * 1.1, STONE_DARK.b * 1.1),
      // Capitel chanfrado
      b(3, 13, 14, 16, 3, 13, STONE_DARK.tile, STONE_DARK.r, STONE_DARK.g, STONE_DARK.b),
      // Garras de ouro que abraçam o ar
      b(2.5, 4, 16, 19, 7.5, 8.5, GOLD.tile, GOLD.r, GOLD.g, GOLD.b),
      b(12, 13.5, 16, 19, 7.5, 8.5, GOLD.tile, GOLD.r, GOLD.g, GOLD.b),
      b(7.5, 8.5, 16, 19, 2.5, 4, GOLD.tile, GOLD.r, GOLD.g, GOLD.b),
      b(7.5, 8.5, 16, 19, 12, 13.5, GOLD.tile, GOLD.r, GOLD.g, GOLD.b),
      // Cristal de mana cintilante flutuando no meio das garras
      b(6, 10, 17, 21.5, 6, 10, MANA_CYAN.tile, MANA_CYAN.r, MANA_CYAN.g, MANA_CYAN.b),
      b(5, 11, 18.5, 20, 5, 11, MANA_CYAN.tile, MANA_CYAN.r * 1.2, MANA_CYAN.g * 1.2, MANA_CYAN.b * 1.2),
    ],
  },
];

// Start block IDs at 2101
export const MEDIEVAL_FURNITURE_BLOCKS: Record<number, MedievalFurnitureBlockDef> = {};
export const ARCHETYPE_TO_BLOCK_ID: Record<string, number> = {};

let currentId = 2101;
for (const arch of RAW_ARCHETYPES) {
  const blockId = currentId++;
  const identifier = `sc:furniture_${arch.key}`;

  const def: BlockDef = {
    id: blockId,
    name: arch.name,
    identifier,
    tileTop: arch.boxes[0]?.tileId ?? TILE.OAK_LOG_SIDE,
    tileBottom: arch.boxes[0]?.tileId ?? TILE.OAK_LOG_SIDE,
    tileSide: arch.boxes[0]?.tileId ?? TILE.OAK_LOG_SIDE,
    category: 'Custom',
    isSolidCollision: true,
    isFlora: true, // Non-cubic custom model
    renderType: 'CUSTOM_MODEL',
    isTransparentLeaves: false,
  };

  const furnDef: MedievalFurnitureBlockDef = {
    id: blockId,
    identifier,
    name: arch.name,
    blockDef: def,
    archetype: arch,
  };

  MEDIEVAL_FURNITURE_BLOCKS[blockId] = furnDef;
  ARCHETYPE_TO_BLOCK_ID[arch.key] = blockId;
}

export function decodeMedievalFurnitureBlock(blockId: number): MedievalFurnitureBlockDef | null {
  return MEDIEVAL_FURNITURE_BLOCKS[blockId] || null;
}

export function getMedievalFurnitureBlockId(key: string): number {
  if (ARCHETYPE_TO_BLOCK_ID[key]) return ARCHETYPE_TO_BLOCK_ID[key];
  const cleaned = key.toLowerCase().replace(/^sc:furniture_/, '').replace(/^sc:/, '');
  return ARCHETYPE_TO_BLOCK_ID[cleaned] || 0;
}

export function isMedievalFurnitureBlock(blockId: number): boolean {
  return !!MEDIEVAL_FURNITURE_BLOCKS[blockId];
}

export function isSeatableFurnitureBlock(blockId: number): boolean {
  const dec = MEDIEVAL_FURNITURE_BLOCKS[blockId];
  return !!dec && (!!dec.archetype.isSeatable || !!dec.archetype.seatHeight || !!dec.archetype.isBed);
}

export function isSittableFurnitureBlock(blockId: number): boolean {
  return isSeatableFurnitureBlock(blockId);
}

export function isWardrobeFurnitureBlock(blockId: number): boolean {
  const dec = MEDIEVAL_FURNITURE_BLOCKS[blockId];
  return !!dec && !!dec.archetype.isWardrobe;
}

export function isLightEmittingFurnitureBlock(blockId: number): boolean {
  const dec = MEDIEVAL_FURNITURE_BLOCKS[blockId];
  return !!dec && !!dec.archetype.emitsLight;
}

export function getAllFurnitureCategories(): FurnitureCategoryInfo[] {
  return FURNITURE_CATEGORIES;
}

export function getFurnitureBlocksByCategory(categoryKey: FurnitureCategoryKey | 'all'): MedievalFurnitureBlockDef[] {
  const all = Object.values(MEDIEVAL_FURNITURE_BLOCKS);
  if (categoryKey === 'all') return all;
  return all.filter(f => f.archetype.category === categoryKey);
}
