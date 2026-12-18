import {
  BLOCK_PHYSICAL_SIZE,
  VOXEL_REFERENCE_UNITS,
  VOXEL_UNIT_TO_WORLD,
  WORLD_TO_VOXEL_UNIT,
  DEFAULT_TEXTURE_RESOLUTION,
  OFFICIAL_NAMESPACE,
  MINECRAFT_NAMESPACE,
} from './BlockStandards';
import { resolveToStormCoreIdentifier } from './BlockIdentifierResolver';
import { MINECRAFT_ADDITIONAL_BLOCKS } from './MinecraftBlocks';
import { isLightEmittingFurnitureBlock, MEDIEVAL_FURNITURE_BLOCKS } from './MedievalFurniture';
import {
  TOOLS_BY_ID,
  HOLSTERS_BY_ID,
} from './ToolRegistry';
import {
  ARMORS_BY_ID,
  WATER_FLASK_ID,
  WATER_FLASK_BLOCK_DEF,
  SHIELD_ITEM_ID,
  ROUND_SHIELD_BLOCK_DEF,
} from './ArmorRegistry';
import {
  BOW_ITEM_ID,
  ARROW_ITEM_ID,
  QUIVER_ITEM_ID,
  BOW_BLOCK_DEF,
  ARROW_BLOCK_DEF,
  QUIVER_BLOCK_DEF,
  isBowItem,
  isArrowItem,
  isQuiverItem,
  isArcheryItem,
} from './ArcheryRegistry';
import { TILE } from './TileConstants';

export {
  BLOCK_PHYSICAL_SIZE,
  VOXEL_REFERENCE_UNITS,
  VOXEL_UNIT_TO_WORLD,
  WORLD_TO_VOXEL_UNIT,
  DEFAULT_TEXTURE_RESOLUTION,
  OFFICIAL_NAMESPACE,
  MINECRAFT_NAMESPACE,
  TILE,
  BOW_ITEM_ID,
  ARROW_ITEM_ID,
  QUIVER_ITEM_ID,
  isBowItem,
  isArrowItem,
  isQuiverItem,
  isArcheryItem,
};

export enum BlockType {
  AIR = 0,
  GRASS = 1,
  DIRT = 2,
  STONE = 3,
  BEDROCK = 4,
  TORCH = 5,
  WATER = 6,
  WATER_SOURCE = 7,
  SPONGE = 8,

  COARSE_DIRT = 9,
  GRAVEL = 10,
  SAND = 11,
  RED_SAND = 12,
  CLAY = 13,
  MUD = 14,

  ICE = 15,
  SNOW = 16,
  SNOW_BLOCK = 17,

  GRANITE = 18,
  DIORITE = 19,
  ANDESITE = 20,
  TUFF = 21,
  DEEPSLATE = 22,

  SANDSTONE = 23,
  RED_SANDSTONE = 24,
  TERRACOTTA = 25,

  OAK_LOG = 26,
  OAK_LEAVES = 27,
  BIRCH_LOG = 28,
  BIRCH_LEAVES = 29,
  SPRUCE_LOG = 30,
  SPRUCE_LEAVES = 31,
  ACACIA_LOG = 32,
  ACACIA_LEAVES = 33,
  JUNGLE_LOG = 34,
  JUNGLE_LEAVES = 35,

  SHORT_GRASS = 36,
  TALL_GRASS = 37,
  FERN = 38,
  LARGE_FERN = 39,
  DEAD_BUSH = 40,
  CACTUS = 41,
  SUGAR_CANE = 42,

  // Soils & Ground Cover
  LEAF_LITTER = 43,
  FOREST_FLOOR = 44,
  MOSS_BLOCK = 45,
  MOSS_CARPET = 46,
  MOSSY_SOIL = 47,
  DRY_LEAF_LITTER = 48,
  WET_LEAF_LITTER = 49,
  PINE_NEEDLE_FLOOR = 50,
  ORGANIC_SOIL = 51,
  HUMUS_SOIL = 52,
  PEAT = 53,
  PEAT_SOIL = 54,
  ROOT_MAT = 55,
  EXPOSED_ROOTS = 56,
  GRASS_COVER = 57,
  DENSE_GRASS_COVER = 58,
  DRY_GRASS_COVER = 59,
  SHORT_GRASS_COVER = 60,
  MEADOW_COVER = 61,
  PRAIRIE_GRASS_COVER = 62,
  STEPPE_GRASS_COVER = 63,
  TUNDRA_GRASS_COVER = 64,
  ALPINE_GRASS_COVER = 65,
  DARK_SOIL = 66,
  RICH_SOIL = 67,
  FOREST_SOIL = 68,
  TROPICAL_SOIL = 69,
  SAVANNA_SOIL = 70,
  PRAIRIE_SOIL = 71,
  LOAM = 72,
  SANDY_LOAM = 73,
  CLAY_LOAM = 74,
  SILTY_SOIL = 75,
  ROCKY_SOIL = 76,
  GRAVEL_SOIL = 77,
  DRY_SOIL = 78,
  CRACKED_SOIL = 79,
  SALINE_SOIL = 80,
  VOLCANIC_SOIL = 81,
  ASH_SOIL = 82,
  PERMAFROST = 83,
  FROZEN_SOIL = 84,
  TUNDRA_SOIL = 85,
  ALPINE_SOIL = 86,

  // Rocks & Minerals
  BASALT = 87,
  RHYOLITE = 88,
  LIMESTONE = 89,
  CHALK = 90,
  SHALE = 91,
  SLATE = 92,
  QUARTZITE = 93,
  MARBLE = 94,
  SCHIST = 95,
  GNEISS = 96,
  CONGLOMERATE = 97,
  BRECCIA = 98,
  VOLCANIC_ROCK = 99,
  PUMICE = 100,
  OBSIDIAN_NATURAL = 101,
  ROCK_DEBRIS = 102,
  MOSSY_PEBBLES = 102,
  SCREE = 103,
  SNOW_PEBBLES = 103,
  TALUS = 104,
  DESERT_STONES = 104,
  LOOSE_ROCK = 105,
  EXPOSED_BEDROCK = 106,
  FINE_GRAVEL = 107,
  COARSE_GRAVEL = 108,
  RIVER_GRAVEL = 109,
  RIVER_STONE = 110,
  BEACH_GRAVEL = 111,
  PEBBLES = 112,
  STALAGMITE = 112,
  SEDIMENT = 113,
  ALLUVIAL_SEDIMENT = 114,
  FINE_SAND = 115,
  COARSE_SAND = 116,
  WHITE_SAND = 117,
  PALE_SAND = 118,
  GOLDEN_SAND = 119,
  ORANGE_SAND = 120,
  RED_DUNE_SAND = 121,
  DARK_SAND = 122,
  VOLCANIC_SAND = 123,
  COASTAL_SAND = 124,
  DUNE_SAND = 125,
  COMPACTED_DUNE = 126,
  COMPACTED_DUNE_SAND = 126,
  WINDBLOWN_SAND = 127,
  DESERT_GRAVEL = 128,
  DESERT_PAVEMENT = 129,
  DRY_CRACKED_GROUND = 130,
  SALT_CRUST = 131,
  SALT_FLAT = 132,
  DESERT_ROCK = 133,
  DESERT_CLAY = 134,
  SHALLOW_MUD = 135,
  DEEP_MUD = 136,
  WET_SOIL = 137,
  MARSH_SOIL = 138,
  SWAMP_SOIL = 139,
  PEAT_MOSS = 140,
  SATURATED_SOIL = 141,
  WET_GRASS = 142,
  MARSH_GRASS = 143,
  SWAMP_GRASS = 144,
  REEDS = 145,
  CATTAILS = 146,
  WATERLOGGED_ROOTS = 147,
  WET_LEAVES = 148,
  MANGROVE_MUD = 149,
  RIVER_SILT = 150,
  FLOODPLAIN_SILT = 151,
  MUDDY_SHORE = 152,
  MUDDY_BANK = 153,
  WET_SAND = 154,
  RIVER_BANK = 155,
  LAKE_SHORE = 156,
  FLOODPLAIN_SOIL = 157,
  MOSS = 158,
  THICK_MOSS = 159,
  HANGING_MOSS = 160,
  MOSSY_STONE = 161,
  MOSSY_LOG = 162,
  GREEN_LICHEN = 163,
  PALE_LICHEN = 164,
  ORANGE_LICHEN = 165,
  ROCK_LICHEN = 166,
  TREE_LICHEN = 167,
  BARK_MOSS = 168,
  FOREST_FUNGUS = 169,
  FOREST_MUSHROOM = 169,
  SMALL_FUNGUS = 170,
  SMALL_MUSHROOM = 170,
  LARGE_FUNGUS = 171,
  LARGE_MUSHROOM = 171,
  MUSHROOM_CLUSTER = 172,
  MEADOW_GRASS = 173,
  PRAIRIE_GRASS = 174,
  SAVANNA_GRASS = 175,
  DRY_GRASS = 176,
  YELLOW_GRASS = 177,
  COARSE_GRASS = 178,
  DENSE_GRASS = 179,
  FINE_GRASS = 180,
  STEPPE_GRASS = 181,
  ALPINE_GRASS = 182,
  TUNDRA_GRASS = 183,
  WILDFLOWER = 184,
  MEADOW_FLOWER = 185,
  FOREST_FLOWER = 186,
  TROPICAL_FLOWER = 187,
  ALPINE_FLOWER = 188,
  TUNDRA_FLOWER = 189,
  DESERT_FLOWER = 190,
  PRAIRIE_FLOWER = 191,
  SMALL_FLOWER = 192,
  FLOWER_PATCH = 193,
  DENSE_FLOWER_PATCH = 194,
  CLOVER = 195,
  GROUND_FERN = 196,
  HORSETAIL = 197,
  WILD_HERB = 198,
  FLOWER_MEADOW = 199,
  FERN_PATCH = 200,
  HERB_PATCH = 201,
  FOREST_UNDERSTORY = 202,
  SHRUB = 203,
  DENSE_SHRUB = 204,
  DRY_SHRUB = 205,
  DESERT_SHRUB = 206,
  THORN_SHRUB = 207,
  SAVANNA_SHRUB = 208,
  MEDITERRANEAN_SHRUB = 209,
  TEMPERATE_SHRUB = 210,
  BERRY_SHRUB = 211,
  ALPINE_SHRUB = 212,
  TUNDRA_SHRUB = 213,
  WILLOW_SHRUB = 214,
  HEATH = 215,
  HEATH_FLOWER = 216,
  DWARF_SHRUB = 217,
  MAPLE_LOG = 218,
  BEECH_LOG = 219,
  ASH_LOG = 220,
  ELM_LOG = 221,
  WILLOW_LOG = 222,
  POPLAR_LOG = 223,
  ALDER_LOG = 224,
  CHESTNUT_LOG = 225,
  MAHOGANY_LOG = 226,
  TEAK_LOG = 227,
  KAPOK_LOG = 228,
  RUBBER_LOG = 229,
  PALM_LOG = 230,
  COCONUT_LOG = 231,
  EBONY_LOG = 232,
  PINE_LOG = 233,
  FIR_LOG = 234,
  CEDAR_LOG = 235,
  LARCH_LOG = 236,
  HEMLOCK_LOG = 237,
  OLIVE_LOG = 238,
  CORK_OAK_LOG = 239,
  CYPRESS_LOG = 240,
  MOUNTAIN_PINE_LOG = 241,
  MOUNTAIN_FIR_LOG = 242,
  JUNIPER_LOG = 243,
  MANGROVE_LOG = 244,
  SWAMP_WILLOW_LOG = 245,
  BALD_CYPRESS_LOG = 246,
  MAPLE_LEAVES = 247,
  BEECH_LEAVES = 248,
  ASH_LEAVES = 249,
  ELM_LEAVES = 250,
  WILLOW_LEAVES = 251,
  POPLAR_LEAVES = 252,
  ALDER_LEAVES = 253,
  CHESTNUT_LEAVES = 254,
  MAHOGANY_LEAVES = 255,
  TEAK_LEAVES = 256,
  KAPOK_LEAVES = 257,
  RUBBER_LEAVES = 258,
  PALM_LEAVES = 259,
  COCONUT_LEAVES = 260,
  EBONY_LEAVES = 261,
  PINE_LEAVES = 262,
  FIR_LEAVES = 263,
  CEDAR_LEAVES = 264,
  LARCH_LEAVES = 265,
  HEMLOCK_LEAVES = 266,
  OLIVE_LEAVES = 267,
  CORK_OAK_LEAVES = 268,
  CYPRESS_LEAVES = 269,
  MOUNTAIN_PINE_LEAVES = 270,
  MOUNTAIN_FIR_LEAVES = 271,
  JUNIPER_LEAVES = 272,
  MANGROVE_LEAVES = 273,
  BALD_CYPRESS_LEAVES = 274,
  TREE_ROOT = 275,
  EXPOSED_TREE_ROOT = 276,
  LARGE_TREE_ROOT = 277,
  HANGING_ROOT = 278,
  BRANCH = 279,
  THICK_BRANCH = 280,
  DEAD_BRANCH = 281,
  FALLEN_LOG = 282,
  FALLEN_LOG_MOSSY = 283,
  DEAD_TREE_TRUNK = 284,
  HOLLOW_LOG = 285,
  STUMP = 286,
  MOSSY_STUMP = 287,
  BROKEN_TRUNK = 288,
  BROADLEAF_VEGETATION = 289,
  TROPICAL_GROUND_COVER = 290,
  TROPICAL_VINES = 291,
  HANGING_VINES = 292,
  JUNGLE_VINE = 293,
  BANANA_LEAF = 294,
  GIANT_LEAF = 295,
  TROPICAL_FERN = 296,
  TROPICAL_SHRUB = 297,
  EPIPHYTE = 298,
  BROMELIAD = 299,
  TROPICAL_MOSS = 300,
  DENSE_UNDERSTORY = 301,
  TALL_SAVANNA_GRASS = 302,
  SPARSE_GRASS = 303,
  TERMITE_MOUND_NATURAL = 304,
  SCATTERED_SHRUB = 305,
  DRY_SCRUB = 306,
  ROSEMARY_SHRUB = 307,
  THORN_SCRUB = 308,
  DRY_WOODLAND_COVER = 309,
  SPARSE_WOODLAND_COVER = 310,
  AROMATIC_SHRUB = 311,
  PINE_NEEDLES = 312,
  PINE_SAPLING = 313,
  SPRUCE_UNDERSTORY = 314,
  BOREAL_SHRUB = 315,
  DWARF_CONIFER = 316,
  BOREAL_MOSS = 317,
  BOREAL_LICHEN = 318,
  FALLEN_NEEDLES = 319,
  DEAD_BOREAL_GRASS = 320,
  YOUNG_CONIFER = 321,
  DWARF_WILLOW = 322,
  ARCTIC_MOSS = 323,
  ARCTIC_LICHEN = 324,
  LICHEN_PATCH = 325,
  EXPOSED_TUNDRA_SOIL = 326,
  LOW_HERB = 327,
  ALPINE_HERB = 328,
  ALPINE_MOSS = 329,
  ALPINE_LICHEN = 330,
  DWARF_PINE = 331,
  SCREE_VEGETATION = 332,
  BEACH_GRASS = 333,
  DUNE_GRASS = 334,
  DUNE_SHRUB = 335,
  COASTAL_SHRUB = 336,
  COASTAL_GRASS = 337,
  SALT_TOLERANT_GRASS = 338,
  SALT_MARSH_GRASS = 339,
  COASTAL_MUD = 340,
  COASTAL_SILT = 341,
  SHELL_DEPOSIT = 342,
  SHELL_SAND = 343,
  DRIFTWOOD = 344,
  WET_DRIFTWOOD = 345,
  COASTAL_ROCK = 346,
  TIDE_POOL = 347,
  SEAWEED = 348,
  KELP = 349,
  SEAGRASS = 350,
  TALL_SEAGRASS = 351,
  KELP_STEM = 352,
  AQUATIC_PLANT = 353,
  FLOATING_PLANT = 354,
  LILY_PAD = 355,
  WATER_GRASS = 356,
  RIVER_WEED = 357,
  FRESHWATER_PLANT = 358,
  MARSH_PLANT = 359,
  DEAD_LEAVES = 360,
  FALLEN_LEAVES = 361,
  FALLEN_BRANCH = 362,
  ROTTEN_LOG = 363,
  TREE_STUMP = 364,
  DEAD_TREE = 365,
  DECAYING_WOOD = 366,
  DECAYING_LEAVES = 367,

  // Inferno & Provisional Portal
  MAGMA = 1038,
  MAGMA_BLOCK = 1038,
  INFERNO_PORTAL = 1568,
  LAVA = 1569,
  HELLSTONE = 1570,
  DARK_BASALT = 1571,
  CRIMSON_TRUNK = 1572,
  CRIMSON_CANOPY = 1573,
  VOLCANIC_ASH = 1574,
  SULFUR_CRUST = 1575,
  SULFUR_LIQUID = 1576,
  PETRIFIED_BONE = 1577,
  ABYSSAL_CRYSTAL = 1578,
  CRYSTALLIZED_QUARTZ = 1579,
  ABYSSAL_GRASS_BLOCK = 1580,
  ABYSSAL_MOSS = 1580,
  BIOLUMINESCENT_FLORA = 1581,
  FUMAROLE_ROCK = 1582,
  BLOOD_SAND = 1583,
  FERRUGINOUS_ROCK = 1584,
  EXPLOSIVE_HELLSTONE = 1585,
  FIRE = 1586,
  ABYSSAL_DIRT = 1587,
  ABYSSAL_SHORT_GRASS = 1588,
  ABYSSAL_MEDIUM_GRASS = 1589,
  ABYSSAL_TALL_GRASS = 1590,
  ABYSSAL_TRUNK = 1591,
  ABYSSAL_CANOPY = 1592,
  CRIMSON_GRASS_BLOCK = 1593,
  CRIMSON_DIRT = 1594,
  CRIMSON_SHORT_GRASS = 1595,
  CRIMSON_MEDIUM_GRASS = 1596,
  CRIMSON_TALL_GRASS = 1597,
  MINI_VOLCANO = 1598,
  VOLCANO_ERUPTING_LAVA = 1599,
  BLOOD = 1600,
  CORPSE_PART_START = 1601,
  CORPSE_PART_END = 1708,
  EXPLOSIVE_HELLSTONE_2 = 1709,
  EXPLOSIVE_HELLSTONE_3 = 1710,
  EXPLOSIVE_HELLSTONE_4 = 1711,
  EXPLOSIVE_HELLSTONE_5 = 1712,
  EXPLOSIVE_HELLSTONE_6 = 1713,
  EXPLOSIVE_HELLSTONE_7 = 1714,
  EXPLOSIVE_HELLSTONE_8 = 1715,
  EXPLOSIVE_HELLSTONE_9 = 1716,
  GRANITE_PEBBLES = 1717,
  DIORITE_PEBBLES = 1718,
  ANDESITE_PEBBLES = 1719,
  SLATE_PEBBLES = 1720,
  LIMESTONE_PEBBLES = 1721,
  BASALT_PEBBLES = 1722,
  QUARTZ_PEBBLES = 1723,
  RED_SANDSTONE_PEBBLES = 1724,
  RIVER_PEBBLES = 1725,
  VOLCANIC_PEBBLES = 1726,
  AMBER_PEBBLES = 1727,
  GLACIAL_PEBBLES = 1728,
  SHALE_PEBBLES = 1729,
  CORAL_PEBBLES = 1730,
  JUNGLE_PEBBLES = 1731,
  METEORITE_PEBBLES = 1732,
  IRON_ORE = 440,
  SILVER_ORE = 441,
  GOLD_ORE = 442,
  DIAMOND_ORE = 443,
  CAMPFIRE = 531,
  CAMPING_TENT = 1754,
  SPAWN_NPC = 1755,
}

export interface BlockDef {
  id: number;
  identifier: string;
  name: string;
  category: 'Terrain' | 'Stone' | 'Wood' | 'Foliage' | 'Nature' | 'Utility' | 'Custom';
  tileTop: number;
  tileBottom: number;
  tileSide: number;
  isFlora?: boolean;
  isTransparentLeaves?: boolean;
  isSolidCollision?: boolean;
  transparent?: boolean;
  renderType?: 'VOXEL' | 'PROCEDURAL_FLORA' | 'CUSTOM_MODEL';
  modelId?: string;
}

// Tile indices in the Storm Core 512-tile Texture Atlas are imported from TileConstants.ts

const RAW_BASE_BLOCK_DEFS: Record<number, Omit<BlockDef, 'identifier'>> = {
  [BlockType.GRASS]: {
    id: BlockType.GRASS,
    name: 'grass_block',
    category: 'Terrain',
    tileTop: TILE.GRASS_TOP,
    tileBottom: TILE.DIRT,
    tileSide: TILE.GRASS_SIDE,
    isSolidCollision: true,
  },
  [BlockType.DIRT]: {
    id: BlockType.DIRT,
    name: 'dirt',
    category: 'Terrain',
    tileTop: TILE.DIRT,
    tileBottom: TILE.DIRT,
    tileSide: TILE.DIRT,
    isSolidCollision: true,
  },
  [BlockType.STONE]: {
    id: BlockType.STONE,
    name: 'stone',
    category: 'Stone',
    tileTop: TILE.STONE,
    tileBottom: TILE.STONE,
    tileSide: TILE.STONE,
    isSolidCollision: true,
  },
  [BlockType.BEDROCK]: {
    id: BlockType.BEDROCK,
    name: 'bedrock',
    category: 'Stone',
    tileTop: TILE.BEDROCK,
    tileBottom: TILE.BEDROCK,
    tileSide: TILE.BEDROCK,
    isSolidCollision: true,
  },
  [BlockType.TORCH]: {
    id: BlockType.TORCH,
    name: 'torch',
    category: 'Utility',
    tileTop: TILE.COAL_EMBER,
    tileBottom: TILE.WOOD_STICK,
    tileSide: TILE.WOOD_STICK,
    isSolidCollision: false,
  },
  [BlockType.WATER]: {
    id: BlockType.WATER,
    name: 'water',
    category: 'Nature',
    tileTop: 0,
    tileBottom: 0,
    tileSide: 0,
    isSolidCollision: false,
  },
  [BlockType.WATER_SOURCE]: {
    id: BlockType.WATER_SOURCE,
    name: 'water_source',
    category: 'Nature',
    tileTop: 0,
    tileBottom: 0,
    tileSide: 0,
    isSolidCollision: false,
  },
  [BlockType.SPONGE]: {
    id: BlockType.SPONGE,
    name: 'sponge',
    category: 'Utility',
    tileTop: TILE.SPONGE,
    tileBottom: TILE.SPONGE,
    tileSide: TILE.SPONGE,
    isSolidCollision: true,
  },

  // 1. coarse_dirt
  [BlockType.COARSE_DIRT]: {
    id: BlockType.COARSE_DIRT,
    name: 'coarse_dirt',
    category: 'Terrain',
    tileTop: TILE.COARSE_DIRT,
    tileBottom: TILE.COARSE_DIRT,
    tileSide: TILE.COARSE_DIRT,
    isSolidCollision: true,
  },
  // 2. gravel
  [BlockType.GRAVEL]: {
    id: BlockType.GRAVEL,
    name: 'gravel',
    category: 'Terrain',
    tileTop: TILE.GRAVEL,
    tileBottom: TILE.GRAVEL,
    tileSide: TILE.GRAVEL,
    isSolidCollision: true,
  },
  // 3. sand
  [BlockType.SAND]: {
    id: BlockType.SAND,
    name: 'sand',
    category: 'Terrain',
    tileTop: TILE.SAND,
    tileBottom: TILE.SAND,
    tileSide: TILE.SAND,
    isSolidCollision: true,
  },
  // 4. red_sand
  [BlockType.RED_SAND]: {
    id: BlockType.RED_SAND,
    name: 'red_sand',
    category: 'Terrain',
    tileTop: TILE.RED_SAND,
    tileBottom: TILE.RED_SAND,
    tileSide: TILE.RED_SAND,
    isSolidCollision: true,
  },
  // 5. clay
  [BlockType.CLAY]: {
    id: BlockType.CLAY,
    name: 'clay',
    category: 'Terrain',
    tileTop: TILE.CLAY,
    tileBottom: TILE.CLAY,
    tileSide: TILE.CLAY,
    isSolidCollision: true,
  },
  // 6. mud
  [BlockType.MUD]: {
    id: BlockType.MUD,
    name: 'mud',
    category: 'Terrain',
    tileTop: TILE.MUD,
    tileBottom: TILE.MUD,
    tileSide: TILE.MUD,
    isSolidCollision: true,
  },

  // 7. ice
  [BlockType.ICE]: {
    id: BlockType.ICE,
    name: 'ice',
    category: 'Nature',
    tileTop: TILE.ICE,
    tileBottom: TILE.ICE,
    tileSide: TILE.ICE,
    isSolidCollision: true,
  },
  // 8. snow
  [BlockType.SNOW]: {
    id: BlockType.SNOW,
    name: 'snow',
    category: 'Nature',
    tileTop: TILE.SNOW_BLOCK,
    tileBottom: TILE.DIRT,
    tileSide: TILE.SNOW_SIDE,
    isSolidCollision: true,
  },
  // 9. snow_block
  [BlockType.SNOW_BLOCK]: {
    id: BlockType.SNOW_BLOCK,
    name: 'snow_block',
    category: 'Nature',
    tileTop: TILE.SNOW_BLOCK,
    tileBottom: TILE.SNOW_BLOCK,
    tileSide: TILE.SNOW_BLOCK,
    isSolidCollision: true,
  },

  // 10. granite
  [BlockType.GRANITE]: {
    id: BlockType.GRANITE,
    name: 'granite',
    category: 'Stone',
    tileTop: TILE.GRANITE,
    tileBottom: TILE.GRANITE,
    tileSide: TILE.GRANITE,
    isSolidCollision: true,
  },
  // 11. diorite
  [BlockType.DIORITE]: {
    id: BlockType.DIORITE,
    name: 'diorite',
    category: 'Stone',
    tileTop: TILE.DIORITE,
    tileBottom: TILE.DIORITE,
    tileSide: TILE.DIORITE,
    isSolidCollision: true,
  },
  // 12. andesite
  [BlockType.ANDESITE]: {
    id: BlockType.ANDESITE,
    name: 'andesite',
    category: 'Stone',
    tileTop: TILE.ANDESITE,
    tileBottom: TILE.ANDESITE,
    tileSide: TILE.ANDESITE,
    isSolidCollision: true,
  },
  // 13. tuff
  [BlockType.TUFF]: {
    id: BlockType.TUFF,
    name: 'tuff',
    category: 'Stone',
    tileTop: TILE.TUFF,
    tileBottom: TILE.TUFF,
    tileSide: TILE.TUFF,
    isSolidCollision: true,
  },
  // 14. deepslate
  [BlockType.DEEPSLATE]: {
    id: BlockType.DEEPSLATE,
    name: 'deepslate',
    category: 'Stone',
    tileTop: TILE.DEEPSLATE,
    tileBottom: TILE.DEEPSLATE,
    tileSide: TILE.DEEPSLATE,
    isSolidCollision: true,
  },

  // 15. sandstone
  [BlockType.SANDSTONE]: {
    id: BlockType.SANDSTONE,
    name: 'sandstone',
    category: 'Terrain',
    tileTop: TILE.SANDSTONE_TOP,
    tileBottom: TILE.SANDSTONE_TOP,
    tileSide: TILE.SANDSTONE_SIDE,
    isSolidCollision: true,
  },
  // 16. red_sandstone
  [BlockType.RED_SANDSTONE]: {
    id: BlockType.RED_SANDSTONE,
    name: 'red_sandstone',
    category: 'Terrain',
    tileTop: TILE.RED_SANDSTONE_TOP,
    tileBottom: TILE.RED_SANDSTONE_TOP,
    tileSide: TILE.RED_SANDSTONE_SIDE,
    isSolidCollision: true,
  },
  // 17. terracotta
  [BlockType.TERRACOTTA]: {
    id: BlockType.TERRACOTTA,
    name: 'terracotta',
    category: 'Terrain',
    tileTop: TILE.TERRACOTTA,
    tileBottom: TILE.TERRACOTTA,
    tileSide: TILE.TERRACOTTA,
    isSolidCollision: true,
  },

  // 18. oak_log
  [BlockType.OAK_LOG]: {
    id: BlockType.OAK_LOG,
    name: 'oak_log',
    category: 'Wood',
    tileTop: TILE.OAK_LOG_TOP,
    tileBottom: TILE.OAK_LOG_TOP,
    tileSide: TILE.OAK_LOG_SIDE,
    isSolidCollision: true,
  },
  // 19. oak_leaves
  [BlockType.OAK_LEAVES]: {
    id: BlockType.OAK_LEAVES,
    name: 'oak_leaves',
    category: 'Wood',
    tileTop: TILE.OAK_LEAVES,
    tileBottom: TILE.OAK_LEAVES,
    tileSide: TILE.OAK_LEAVES,
    isTransparentLeaves: true,
    isSolidCollision: true,
  },
  // 20. birch_log
  [BlockType.BIRCH_LOG]: {
    id: BlockType.BIRCH_LOG,
    name: 'birch_log',
    category: 'Wood',
    tileTop: TILE.BIRCH_LOG_TOP,
    tileBottom: TILE.BIRCH_LOG_TOP,
    tileSide: TILE.BIRCH_LOG_SIDE,
    isSolidCollision: true,
  },
  // 21. birch_leaves
  [BlockType.BIRCH_LEAVES]: {
    id: BlockType.BIRCH_LEAVES,
    name: 'birch_leaves',
    category: 'Wood',
    tileTop: TILE.BIRCH_LEAVES,
    tileBottom: TILE.BIRCH_LEAVES,
    tileSide: TILE.BIRCH_LEAVES,
    isTransparentLeaves: true,
    isSolidCollision: true,
  },
  // 22. spruce_log
  [BlockType.SPRUCE_LOG]: {
    id: BlockType.SPRUCE_LOG,
    name: 'spruce_log',
    category: 'Wood',
    tileTop: TILE.SPRUCE_LOG_TOP,
    tileBottom: TILE.SPRUCE_LOG_TOP,
    tileSide: TILE.SPRUCE_LOG_SIDE,
    isSolidCollision: true,
  },
  // 23. spruce_leaves
  [BlockType.SPRUCE_LEAVES]: {
    id: BlockType.SPRUCE_LEAVES,
    name: 'spruce_leaves',
    category: 'Wood',
    tileTop: TILE.SPRUCE_LEAVES,
    tileBottom: TILE.SPRUCE_LEAVES,
    tileSide: TILE.SPRUCE_LEAVES,
    isTransparentLeaves: true,
    isSolidCollision: true,
  },
  // 24. acacia_log
  [BlockType.ACACIA_LOG]: {
    id: BlockType.ACACIA_LOG,
    name: 'acacia_log',
    category: 'Wood',
    tileTop: TILE.ACACIA_LOG_TOP,
    tileBottom: TILE.ACACIA_LOG_TOP,
    tileSide: TILE.ACACIA_LOG_SIDE,
    isSolidCollision: true,
  },
  // 25. acacia_leaves
  [BlockType.ACACIA_LEAVES]: {
    id: BlockType.ACACIA_LEAVES,
    name: 'acacia_leaves',
    category: 'Wood',
    tileTop: TILE.ACACIA_LEAVES,
    tileBottom: TILE.ACACIA_LEAVES,
    tileSide: TILE.ACACIA_LEAVES,
    isTransparentLeaves: true,
    isSolidCollision: true,
  },
  // 26. jungle_log
  [BlockType.JUNGLE_LOG]: {
    id: BlockType.JUNGLE_LOG,
    name: 'jungle_log',
    category: 'Wood',
    tileTop: TILE.JUNGLE_LOG_TOP,
    tileBottom: TILE.JUNGLE_LOG_TOP,
    tileSide: TILE.JUNGLE_LOG_SIDE,
    isSolidCollision: true,
  },
  // 27. jungle_leaves
  [BlockType.JUNGLE_LEAVES]: {
    id: BlockType.JUNGLE_LEAVES,
    name: 'jungle_leaves',
    category: 'Wood',
    tileTop: TILE.JUNGLE_LEAVES,
    tileBottom: TILE.JUNGLE_LEAVES,
    tileSide: TILE.JUNGLE_LEAVES,
    isTransparentLeaves: true,
    isSolidCollision: true,
  },

  // 28. short_grass
  [BlockType.SHORT_GRASS]: {
    id: BlockType.SHORT_GRASS,
    name: 'short_grass',
    category: 'Foliage',
    tileTop: TILE.SHORT_GRASS,
    tileBottom: TILE.SHORT_GRASS,
    tileSide: TILE.SHORT_GRASS,
    isFlora: true,
    isSolidCollision: false,
  },
  // 29. tall_grass
  [BlockType.TALL_GRASS]: {
    id: BlockType.TALL_GRASS,
    name: 'tall_grass',
    category: 'Foliage',
    tileTop: TILE.TALL_GRASS,
    tileBottom: TILE.TALL_GRASS,
    tileSide: TILE.TALL_GRASS,
    isFlora: true,
    isSolidCollision: false,
  },
  // 30. fern
  [BlockType.FERN]: {
    id: BlockType.FERN,
    name: 'fern',
    category: 'Foliage',
    tileTop: TILE.FERN,
    tileBottom: TILE.FERN,
    tileSide: TILE.FERN,
    isFlora: true,
    isSolidCollision: false,
  },
  // 31. large_fern
  [BlockType.LARGE_FERN]: {
    id: BlockType.LARGE_FERN,
    name: 'large_fern',
    category: 'Foliage',
    tileTop: TILE.LARGE_FERN,
    tileBottom: TILE.LARGE_FERN,
    tileSide: TILE.LARGE_FERN,
    isFlora: true,
    isSolidCollision: false,
  },
  // 32. dead_bush
  [BlockType.DEAD_BUSH]: {
    id: BlockType.DEAD_BUSH,
    name: 'dead_bush',
    category: 'Foliage',
    tileTop: TILE.DEAD_BUSH,
    tileBottom: TILE.DEAD_BUSH,
    tileSide: TILE.DEAD_BUSH,
    isFlora: true,
    isSolidCollision: false,
  },
  // 33. cactus
  [BlockType.CACTUS]: {
    id: BlockType.CACTUS,
    name: 'cactus',
    category: 'Foliage',
    tileTop: TILE.CACTUS_TOP,
    tileBottom: TILE.CACTUS_TOP,
    tileSide: TILE.CACTUS_SIDE,
    isSolidCollision: true,
  },
  // 34. sugar_cane
  [BlockType.SUGAR_CANE]: {
    id: BlockType.SUGAR_CANE,
    name: 'sugar_cane',
    category: 'Foliage',
    tileTop: TILE.SUGAR_CANE,
    tileBottom: TILE.SUGAR_CANE,
    tileSide: TILE.SUGAR_CANE,
    isFlora: true,
    isSolidCollision: false,
  },
};

const BASE_BLOCK_IDENTIFIERS: Record<number, string> = {
  [BlockType.AIR]: 'sc:air',
  [BlockType.GRASS]: 'sc:grass',
  [BlockType.DIRT]: 'sc:dirt',
  [BlockType.STONE]: 'sc:stone',
  [BlockType.BEDROCK]: 'sc:bedrock',
  [BlockType.TORCH]: 'sc:torch',
  [BlockType.WATER]: 'sc:water',
  [BlockType.WATER_SOURCE]: 'sc:water_source',
  [BlockType.SPONGE]: 'sc:sponge',
  [BlockType.COARSE_DIRT]: 'sc:coarse_dirt',
  [BlockType.GRAVEL]: 'sc:gravel',
  [BlockType.SAND]: 'sc:sand',
  [BlockType.RED_SAND]: 'sc:red_sand',
  [BlockType.CLAY]: 'sc:clay',
  [BlockType.MUD]: 'sc:mud',
  [BlockType.ICE]: 'sc:ice',
  [BlockType.SNOW]: 'sc:snow',
  [BlockType.SNOW_BLOCK]: 'sc:snow_block',
  [BlockType.GRANITE]: 'sc:granite',
  [BlockType.DIORITE]: 'sc:diorite',
  [BlockType.ANDESITE]: 'sc:andesite',
  [BlockType.TUFF]: 'sc:tuff',
  [BlockType.DEEPSLATE]: 'sc:deepslate',
  [BlockType.SANDSTONE]: 'sc:sandstone',
  [BlockType.RED_SANDSTONE]: 'sc:red_sandstone',
  [BlockType.TERRACOTTA]: 'sc:terracotta',
  [BlockType.OAK_LOG]: 'sc:oak_log',
  [BlockType.OAK_LEAVES]: 'sc:oak_leaves',
  [BlockType.BIRCH_LOG]: 'sc:birch_log',
  [BlockType.BIRCH_LEAVES]: 'sc:birch_leaves',
  [BlockType.SPRUCE_LOG]: 'sc:spruce_log',
  [BlockType.SPRUCE_LEAVES]: 'sc:spruce_leaves',
  [BlockType.ACACIA_LOG]: 'sc:acacia_log',
  [BlockType.ACACIA_LEAVES]: 'sc:acacia_leaves',
  [BlockType.JUNGLE_LOG]: 'sc:jungle_log',
  [BlockType.JUNGLE_LEAVES]: 'sc:jungle_leaves',
  [BlockType.SHORT_GRASS]: 'sc:short_grass',
  [BlockType.TALL_GRASS]: 'sc:tall_grass',
  [BlockType.FERN]: 'sc:fern',
  [BlockType.LARGE_FERN]: 'sc:large_fern',
  [BlockType.DEAD_BUSH]: 'sc:dead_bush',
  [BlockType.CACTUS]: 'sc:cactus',
  [BlockType.SUGAR_CANE]: 'sc:sugar_cane',
};

// Populate base block definitions with stable identifiers
export const BLOCK_DEFS: Record<number, BlockDef> = {};
for (const [idStr, def] of Object.entries(RAW_BASE_BLOCK_DEFS)) {
  const id = Number(idStr);
  const identifier = BASE_BLOCK_IDENTIFIERS[id] || `sc:${def.name}`;
  BLOCK_DEFS[id] = {
    ...def,
    identifier,
  };
}

// Merge extended block definitions
import { EXTENDED_BLOCK_DATA } from './ExtendedBlocks';
import { MC_FAMILY_TILES } from './ExtendedPainters';
for (const eb of EXTENDED_BLOCK_DATA) {
  const identifier = eb.identifier || `sc:${eb.name}`;
  BLOCK_DEFS[eb.id] = {
    id: eb.id,
    identifier,
    name: eb.name,
    category: eb.category,
    tileTop: eb.tileTop,
    tileBottom: eb.tileBottom,
    tileSide: eb.tileSide,
    isFlora: eb.isFlora,
    isTransparentLeaves: eb.isTransparentLeaves,
    isSolidCollision: eb.isSolidCollision,
    transparent: eb.transparent,
  };
}

const MINECRAFT_BOTANICAL_TILE_OVERRIDES: Record<string, number> = {
  'sc:poppy': 193,
  'sc:wildflowers': 193,
  'sc:dandelion': 194,
  'sc:golden_dandelion': 198,
  'sc:orange_tulip': 199,
  'sc:torchflower': 199,
  'sc:open_eyeblossom': 199,
  'sc:closed_eyeblossom': 197,
  'sc:sunflower': 196,
  'sc:oxeye_daisy': 197,
  'sc:azure_bluet': 197,
  'sc:lily_of_the_valley': 197,
  'sc:white_tulip': 197,
  'sc:blue_orchid': 203,
  'sc:cornflower': 203,
  'sc:allium': 195,
  'sc:lilac': 195,
  'sc:peony': 200,
  'sc:pink_petals': 202,
  'sc:pink_tulip': 202,
  'sc:red_tulip': 201,
  'sc:rose_bush': 201,
  'sc:wither_rose': 195,
  'sc:pitcher_plant': 203,
  'sc:pitcher_crop': 203,
  'sc:torchflower_crop': 199,
  'sc:cactus_flower': 202,
  'sc:spore_blossom': 202,
};

// Map canonical identifiers (base + extended) so duplicate IDs in MINECRAFT_ADDITIONAL_BLOCKS inherit exact canonical data
const CANONICAL_BY_IDENT = new Map<string, BlockDef>();
for (const b of Object.values(BLOCK_DEFS)) {
  CANONICAL_BY_IDENT.set(b.identifier.toLowerCase().trim(), b);
}

function classifyAndAssignMinecraftBlock(mb: BlockDef): BlockDef {
  const idKey = mb.identifier.toLowerCase().trim();
  // Keep Minecraft flat autumn leaf_litter (#939) distinct from ExtendedBlocks solid leaf_litter soil (#43)
  const canonical = mb.id === 939 ? undefined : CANONICAL_BY_IDENT.get(idKey);
  if (canonical) {
    return {
      ...mb,
      category: canonical.category,
      tileTop: canonical.tileTop,
      tileBottom: canonical.tileBottom,
      tileSide: canonical.tileSide,
      isFlora: canonical.isFlora,
      isTransparentLeaves: canonical.isTransparentLeaves,
      isSolidCollision: canonical.isSolidCollision,
    };
  }

  const flowerTile = MINECRAFT_BOTANICAL_TILE_OVERRIDES[idKey] ?? MINECRAFT_BOTANICAL_TILE_OVERRIDES[mb.identifier];
  if (flowerTile !== undefined) {
    return {
      ...mb,
      category: 'Foliage',
      tileTop: flowerTile,
      tileBottom: flowerTile,
      tileSide: flowerTile,
      isFlora: true,
      isSolidCollision: false,
      transparent: true,
      renderType: 'PROCEDURAL_FLORA',
    };
  }

  const n = mb.name.toLowerCase().replace(/\s+/g, '_');
  const T = MC_FAMILY_TILES;

  // 1. Determine true cross/cutout flora & non-solid plants vs solid blocks
  const isCoralBlock = n.endsWith('_coral_block');
  const isCoralPlantOrFan = !isCoralBlock && n.includes('coral');
  const isSapling = n.includes('sapling') || n.includes('propagule');
  const isMushroomPlant =
    (n === 'red_mushroom' || n === 'brown_mushroom' || n.endsWith('_fungus') ||
     n === 'crimson_roots' || n === 'warped_roots' || n.includes('nether_sprouts')) &&
    !n.includes('block') && !n.includes('stem');
  const isVineOrLichen =
    n.includes('vine') || n.includes('glow_lichen') || n === 'hanging_roots' || n === 'Pale Hanging Moss' || n.includes('hanging_moss');
  const isCropOrBush =
    n === 'wheat' || n === 'carrots' || n === 'potatoes' || n === 'beetroots' || n === 'beetroot' || n === 'nether_wart' ||
    n === 'melon_stem' || n === 'pumpkin_stem' || n === 'deadbush' || n === 'dead_bush' ||
    n === 'sweet_berry_bush' || n === 'bush' || n === 'firefly_bush' || n === 'azalea' || n === 'flowering_azalea' ||
    n === 'cactus_flower' || n === 'chorus_flower' || n === 'wildflowers' || n === 'peony' ||
    n === 'pitcher_plant' || n === 'pitcher_crop' || n === 'torchflower_crop' ||
    n === 'leaf_litter' || n === 'short_dry_grass' || n === 'tall_dry_grass' || n === 'sea_pickle' ||
    n === 'kelp' || n === 'seagrass' || n === 'tall_seagrass' || n === 'small_dripleaf' || n === 'small_dripleaf_block' ||
    n === 'big_dripleaf' || n === 'big_dripleaf_stem' || n === 'spore_blossom' || n === 'moss_carpet' || n === 'pale_moss_carpet';
  const isLilyPad = n === 'lily_pad' || n === 'waterlily';
  const isBambooStalk = n === 'bamboo' || n === 'bamboo_sapling';
  const isCobweb = n === 'cobweb' || n === 'web';

  const isTrueFlora =
    isCoralPlantOrFan || isSapling || isMushroomPlant || isVineOrLichen || isCropOrBush || isLilyPad || isBambooStalk || isCobweb;

  // Non-solid utility/structural blocks (pass-through collision)
  const isPassThrough =
    isTrueFlora ||
    n.includes('torch') ||
    n.includes('rail') ||
    n.includes('sign') ||
    n.includes('banner') ||
    n.includes('button') ||
    n === 'lever' ||
    n.includes('pressure_plate') ||
    n.includes('tripwire') ||
    n.includes('fire') ||
    n.includes('portal') ||
    n.includes('gateway') ||
    n === 'ladder' ||
    n === 'scaffolding' ||
    n === 'structure_void' ||
    n === 'light';

  const isLeaves = n.includes('leaves') && !n.includes('litter');

  // Default tile assignment from mb
  let tileTop = mb.tileTop;
  let tileBottom = mb.tileBottom;
  let tileSide = mb.tileSide;

  // 2. Assign high-detail procedural tiles by block family
  if (isSapling) {
    tileTop = tileBottom = tileSide = T.SAPLING;
  } else if (isCoralPlantOrFan || isCoralBlock) {
    const cTile = n.includes('dead')
      ? T.DEAD_CORAL
      : n.includes('brain')
        ? T.BRAIN_CORAL
        : n.includes('bubble')
          ? T.BUBBLE_CORAL
          : n.includes('fire')
            ? T.FIRE_CORAL
            : n.includes('horn')
              ? T.HORN_CORAL
              : T.TUBE_CORAL;
    tileTop = tileBottom = tileSide = cTile;
  } else if (isBambooStalk) {
    tileTop = tileBottom = tileSide = T.BAMBOO_STALK;
  } else if (n.includes('berry_bush') || n === 'bush' || n === 'firefly_bush') {
    tileTop = tileBottom = tileSide = T.BERRY_BUSH;
  } else if (n === 'wheat' || n === 'carrots' || n === 'potatoes' || n === 'beetroots' || n.includes('dry_grass')) {
    tileTop = tileBottom = tileSide = T.CROPS_WHEAT;
  } else if (isMushroomPlant || n === 'nether_wart') {
    tileTop = tileBottom = tileSide = n.includes('brown') ? 191 : n.includes('red') ? 190 : T.NETHER_FUNGUS;
  } else if (n === 'red_mushroom_block') {
    tileTop = tileBottom = tileSide = T.RED_MUSHROOM_CAP;
  } else if (n === 'brown_mushroom_block' || n === 'mushroom_stem') {
    tileTop = tileBottom = tileSide = T.BROWN_MUSHROOM_CAP;
  } else if (isLilyPad) {
    tileTop = tileBottom = tileSide = 211; // LILY_PAD tile
  } else if (isVineOrLichen || n === 'kelp' || n.includes('seagrass') || n.includes('dripleaf') || n === 'spore_blossom') {
    tileTop = tileBottom = tileSide = 186; // Detailed botanical vine/fern flora tile
  } else if (isCobweb) {
    tileTop = tileBottom = tileSide = T.COBWEB;
  } else if (n === 'dried_kelp_block') {
    tileTop = tileBottom = tileSide = T.DRIED_KELP_BLOCK;
  } else if (n.includes('sculk')) {
    tileTop = tileBottom = tileSide = T.SCULK;
  } else if (n.includes('portal') || n.includes('gateway')) {
    tileTop = tileBottom = tileSide = T.PORTAL;
  } else if (n.includes('rail')) {
    tileTop = tileBottom = tileSide = T.RAIL;
  } else if (n === 'ladder' || n === 'scaffolding') {
    tileTop = tileBottom = tileSide = T.LADDER;
  } else if (n === 'iron_bars' || n === 'chain') {
    tileTop = tileBottom = tileSide = T.IRON_BARS;
  } else if (n.includes('lantern') && n !== 'sea_lantern' && n !== 'jack_o_lantern') {
    tileTop = tileBottom = tileSide = T.LANTERN;
  } else if (n === 'sea_lantern') {
    tileTop = tileBottom = tileSide = T.SEA_LANTERN;
  } else if (n === 'glowstone' || n === 'shroomlight') {
    tileTop = tileBottom = tileSide = T.GLOWSTONE;
  } else if (n === 'magma_block' || n === 'magma') {
    tileTop = tileBottom = tileSide = T.MAGMA_BLOCK;
  } else if (n === 'netherrack' || n.includes('nylium')) {
    tileTop = tileBottom = tileSide = T.NETHERRACK;
  } else if (n.includes('soul_sand') || n.includes('soul_soil')) {
    tileTop = tileBottom = tileSide = T.SOUL_SAND;
  } else if (n.includes('glass')) {
    tileTop = tileBottom = tileSide = T.GLASS;
  } else if (n === 'crafting_table' || n === 'cartography_table' || n === 'fletching_table') {
    tileTop = T.CRAFTING_TOP;
    tileSide = T.CRAFTING_SIDE;
    tileBottom = T.OAK_PLANKS;
  } else if (n.includes('furnace') || n === 'smoker' || n === 'dispenser' || n === 'dropper' || n === 'observer' || n === 'piston' || n === 'sticky_piston' || n === 'lodestone') {
    tileTop = T.COBBLESTONE;
    tileBottom = T.COBBLESTONE;
    tileSide = T.FURNACE_SIDE;
  } else if (n.includes('bookshelf') || n === 'lectern') {
    tileTop = T.OAK_PLANKS;
    tileBottom = T.OAK_PLANKS;
    tileSide = T.BOOKSHELF;
  } else if (n.includes('chest') || n === 'barrel' || n.includes('shulker_box')) {
    tileTop = T.OAK_PLANKS;
    tileBottom = T.OAK_PLANKS;
    tileSide = T.CHEST_SIDE;
  } else if (n === 'tnt') {
    tileTop = T.TNT_TOP;
    tileBottom = T.TNT_TOP;
    tileSide = T.TNT_SIDE;
  } else if (n === 'hay_block') {
    tileTop = T.HAY_SIDE;
    tileBottom = T.HAY_SIDE;
    tileSide = T.HAY_SIDE;
  } else if (n.includes('pumpkin') || n === 'jack_o_lantern' || n === 'melon') {
    tileTop = T.PUMPKIN_SIDE;
    tileBottom = T.PUMPKIN_SIDE;
    tileSide = T.PUMPKIN_SIDE;
  } else if (n.includes('honey')) {
    tileTop = tileBottom = tileSide = T.HONEYCOMB;
  } else if (n === 'slime_block') {
    tileTop = tileBottom = tileSide = T.SLIME_BLOCK;
  } else if (n.includes('amethyst')) {
    tileTop = tileBottom = tileSide = T.AMETHYST_BLOCK;
  } else if (n.includes('ore') || n === 'ancient_debris' || n.includes('raw_')) {
    if (n.includes('coal')) tileTop = tileBottom = tileSide = T.COAL_ORE;
    else if (n.includes('iron')) tileTop = tileBottom = tileSide = T.IRON_ORE;
    else if (n.includes('gold') || n === 'gilded_blackstone') tileTop = tileBottom = tileSide = T.GOLD_ORE;
    else if (n.includes('diamond')) tileTop = tileBottom = tileSide = T.DIAMOND_ORE;
    else if (n.includes('emerald')) tileTop = tileBottom = tileSide = T.EMERALD_ORE;
    else if (n.includes('lapis')) tileTop = tileBottom = tileSide = T.LAPIS_ORE;
    else if (n.includes('redstone')) tileTop = tileBottom = tileSide = T.REDSTONE_ORE;
    else if (n.includes('copper')) tileTop = tileBottom = tileSide = T.COPPER_ORE;
    else tileTop = tileBottom = tileSide = T.NETHER_QUARTZ_ORE;
  } else if (n === 'iron_block' || n === 'anvil' || n.includes('anvil') || n === 'cauldron' || n === 'Hopper' || n === 'hopper' || n === 'heavy_core') {
    tileTop = tileBottom = tileSide = T.IRON_BLOCK;
  } else if (n === 'gold_block' || n === 'bell') {
    tileTop = tileBottom = tileSide = T.GOLD_BLOCK;
  } else if (n === 'diamond_block' || n === 'beacon') {
    tileTop = tileBottom = tileSide = T.DIAMOND_BLOCK;
  } else if (n === 'emerald_block') {
    tileTop = tileBottom = tileSide = T.EMERALD_BLOCK;
  } else if (n === 'lapis_block') {
    tileTop = tileBottom = tileSide = T.LAPIS_BLOCK;
  } else if (n === 'redstone_block' || n === 'target') {
    tileTop = tileBottom = tileSide = T.REDSTONE_BLOCK;
  } else if (n === 'coal_block' || n === 'netherite_block') {
    tileTop = tileBottom = tileSide = T.COAL_BLOCK;
  } else if (n.includes('copper')) {
    tileTop = tileBottom = tileSide = n.includes('oxidized') || n.includes('weathered') ? T.OXIDIZED_COPPER : T.COPPER_BLOCK;
  } else if (n.includes('wool') || n.includes('carpet') && !n.includes('moss') || n.includes('bed') || n.includes('banner')) {
    tileTop = tileBottom = tileSide = T.WOOL;
  } else if (n.includes('concrete') || n.includes('terracotta')) {
    tileTop = tileBottom = tileSide = T.CONCRETE;
  } else if (n.includes('quartz')) {
    tileTop = tileBottom = tileSide = T.QUARTZ_BLOCK;
  } else if (n.includes('prismarine')) {
    tileTop = tileBottom = tileSide = T.PRISMARINE;
  } else if (n.includes('end_stone') || n.includes('purpur')) {
    tileTop = tileBottom = tileSide = T.END_STONE;
  } else if (n.includes('blackstone') || n.includes('basalt')) {
    tileTop = tileBottom = tileSide = T.BLACKSTONE;
  } else if (n.includes('nether_brick')) {
    tileTop = tileBottom = tileSide = T.NETHER_BRICKS;
  } else if (n.includes('mud_brick') || n === 'packed_mud') {
    tileTop = tileBottom = tileSide = T.MUD_BRICKS;
  } else if (n.includes('deepslate')) {
    tileTop = tileBottom = tileSide = T.DEEPSLATE_BRICKS;
  } else if (n.includes('mossy_cobblestone')) {
    tileTop = tileBottom = tileSide = T.MOSSY_COBBLESTONE;
  } else if (n.includes('cobblestone')) {
    tileTop = tileBottom = tileSide = T.COBBLESTONE;
  } else if (n.includes('mossy_stone_brick')) {
    tileTop = tileBottom = tileSide = T.MOSSY_STONE_BRICKS;
  } else if (n.includes('chiseled_stone_brick')) {
    tileTop = tileBottom = tileSide = T.CHISELED_STONE_BRICKS;
  } else if (n.includes('stone_brick') || n.includes('smooth_stone') || n.includes('tuff_brick')) {
    tileTop = tileBottom = tileSide = T.STONE_BRICKS;
  } else if (n.includes('brick')) {
    tileTop = tileBottom = tileSide = T.BRICKS;
  } else if (isLeaves) {
    if (n.includes('cherry')) tileTop = tileBottom = tileSide = 285;
    else if (n.includes('dark_oak')) tileTop = tileBottom = tileSide = 293;
    else if (n.includes('mangrove')) tileTop = tileBottom = tileSide = 311;
    else if (n.includes('azalea')) tileTop = tileBottom = tileSide = 286;
    else if (n.includes('pale_oak')) tileTop = tileBottom = tileSide = 305;
    else tileTop = tileBottom = tileSide = TILE.OAK_LEAVES;
  } else if (
    (n.includes('log') || n.includes('wood') || n.includes('stem') || n.includes('hyphae')) &&
    !n.includes('stripped') &&
    !n.includes('waterlogged') &&
    !n.includes('campfire')
  ) {
    const isAllBark = n.endsWith('_wood') || n.endsWith('_hyphae');
    if (n.includes('dark_oak')) {
      tileSide = 244;
      tileTop = tileBottom = isAllBark ? 244 : 243;
    } else if (n.includes('cherry')) {
      tileSide = 242;
      tileTop = tileBottom = isAllBark ? 242 : 241;
    } else if (n.includes('mangrove')) {
      tileSide = 280;
      tileTop = tileBottom = isAllBark ? 280 : 279;
    } else if (n.includes('pale_oak')) {
      tileSide = 238;
      tileTop = tileBottom = isAllBark ? 238 : 237;
    } else if (n.includes('crimson')) {
      tileSide = 506;
      tileTop = tileBottom = isAllBark ? 506 : 505;
    } else if (n.includes('warped')) {
      tileSide = 282;
      tileTop = tileBottom = isAllBark ? 282 : 281;
    } else if (n.includes('birch')) {
      tileSide = TILE.BIRCH_LOG_SIDE;
      tileTop = tileBottom = isAllBark ? TILE.BIRCH_LOG_SIDE : TILE.BIRCH_LOG_TOP;
    } else if (n.includes('spruce')) {
      tileSide = TILE.SPRUCE_LOG_SIDE;
      tileTop = tileBottom = isAllBark ? TILE.SPRUCE_LOG_SIDE : TILE.SPRUCE_LOG_TOP;
    } else if (n.includes('jungle')) {
      tileSide = TILE.JUNGLE_LOG_SIDE;
      tileTop = tileBottom = isAllBark ? TILE.JUNGLE_LOG_SIDE : TILE.JUNGLE_LOG_TOP;
    } else if (n.includes('acacia')) {
      tileSide = TILE.ACACIA_LOG_SIDE;
      tileTop = tileBottom = isAllBark ? TILE.ACACIA_LOG_SIDE : TILE.ACACIA_LOG_TOP;
    } else {
      tileSide = TILE.OAK_LOG_SIDE;
      tileTop = tileBottom = isAllBark ? TILE.OAK_LOG_SIDE : TILE.OAK_LOG_TOP;
    }
  } else if (
    n.includes('planks') || n.includes('stripped') || n.includes('wood') || n.includes('log') || n.includes('stem') || n.includes('hyphae') ||
    n.includes('slab') || n.includes('stairs') || n.includes('fence') || n.includes('door') || n.includes('trapdoor') ||
    n.includes('sign') || n.includes('button') || n.includes('pressure_plate') || n.includes('bamboo_block') || n.includes('bamboo_mosaic')
  ) {
    if (n.includes('birch') || n.includes('pale_oak')) tileTop = tileBottom = tileSide = T.BIRCH_PLANKS;
    else if (n.includes('spruce')) tileTop = tileBottom = tileSide = T.SPRUCE_PLANKS;
    else if (n.includes('jungle')) tileTop = tileBottom = tileSide = T.JUNGLE_PLANKS;
    else if (n.includes('acacia')) tileTop = tileBottom = tileSide = T.ACACIA_PLANKS;
    else if (n.includes('dark_oak')) tileTop = tileBottom = tileSide = T.DARK_OAK_PLANKS;
    else if (n.includes('cherry')) tileTop = tileBottom = tileSide = T.CHERRY_PLANKS;
    else if (n.includes('crimson') || n.includes('mangrove')) tileTop = tileBottom = tileSide = T.CRIMSON_PLANKS;
    else if (n.includes('warped')) tileTop = tileBottom = tileSide = T.WARPED_PLANKS;
    else if (n.includes('bamboo')) tileTop = tileBottom = tileSide = T.BAMBOO_PLANKS;
    else if (n.includes('oak')) tileTop = tileBottom = tileSide = T.OAK_PLANKS;
  }

  return {
    ...mb,
    tileTop,
    tileBottom,
    tileSide,
    isFlora: isTrueFlora,
    isTransparentLeaves: isLeaves || mb.isTransparentLeaves,
    isSolidCollision: !isPassThrough,
    transparent: isTrueFlora || isLeaves || n.includes('glass') || mb.transparent,
  };
}

for (const mb of MINECRAFT_ADDITIONAL_BLOCKS) {
  BLOCK_DEFS[mb.id] = classifyAndAssignMinecraftBlock(mb);
}

// Re-apply canonical extended blocks so IDs 281..388 and 1568..1575 are never overwritten
for (const eb of EXTENDED_BLOCK_DATA) {
  const identifier = eb.identifier || `sc:${eb.name}`;
  BLOCK_DEFS[eb.id] = {
    id: eb.id,
    identifier,
    name: eb.name,
    category: eb.category,
    tileTop: eb.tileTop,
    tileBottom: eb.tileBottom,
    tileSide: eb.tileSide,
    isFlora: eb.isFlora,
    isTransparentLeaves: eb.isTransparentLeaves,
    isSolidCollision: eb.isSolidCollision,
    transparent: eb.transparent,
  };
}

BLOCK_DEFS[BlockType.FIRE] = {
  id: BlockType.FIRE,
  identifier: 'sc:fire',
  name: 'fogo',
  category: 'Utility',
  tileTop: TILE.FIRE,
  tileBottom: TILE.FIRE,
  tileSide: TILE.FIRE,
  isFlora: true,
  isSolidCollision: false,
  transparent: true,
  renderType: 'CUSTOM_MODEL',
};

BLOCK_DEFS[BlockType.VOLCANO_ERUPTING_LAVA] = {
  id: BlockType.VOLCANO_ERUPTING_LAVA,
  identifier: 'sc:volcano_erupting_lava',
  name: 'lava_liquida_vulcanica',
  category: 'Nature',
  tileTop: 501,
  tileBottom: 501,
  tileSide: TILE.VOLCANIC_LIQUID_LAVA,
  isFlora: true,
  isSolidCollision: false,
  transparent: true,
  renderType: 'CUSTOM_MODEL',
};

BLOCK_DEFS[BlockType.CAMPFIRE] = {
  id: BlockType.CAMPFIRE,
  identifier: 'sc:campfire',
  name: 'fogueira',
  category: 'Utility',
  tileTop: TILE.COAL_EMBER,
  tileBottom: TILE.OAK_LOG_SIDE,
  tileSide: TILE.OAK_LOG_SIDE,
  isFlora: false,
  isSolidCollision: true,
  transparent: true,
  renderType: 'CUSTOM_MODEL',
};

BLOCK_DEFS[BlockType.CAMPING_TENT] = {
  id: BlockType.CAMPING_TENT,
  identifier: 'sc:camping_tent',
  name: 'barraca',
  category: 'Utility',
  tileTop: TILE.SNOW_BLOCK,
  tileBottom: TILE.OAK_PLANKS,
  tileSide: TILE.OAK_PLANKS,
  isFlora: false,
  isSolidCollision: true,
  transparent: true,
  renderType: 'CUSTOM_MODEL',
};

// Register Medieval 3D Sculpted Furniture Blocks
for (const [idStr, furn] of Object.entries(MEDIEVAL_FURNITURE_BLOCKS)) {
  const id = Number(idStr);
  BLOCK_DEFS[id] = furn.blockDef;
}

// Register Dedicated Medieval Tools (3001..3024)
for (const [idStr, tool] of Object.entries(TOOLS_BY_ID)) {
  const id = Number(idStr);
  BLOCK_DEFS[id] = tool.blockDef;
}

// Register Dedicated Tool Holsters & Supports (3025..3028)
for (const [idStr, holster] of Object.entries(HOLSTERS_BY_ID)) {
  const id = Number(idStr);
  BLOCK_DEFS[id] = holster.blockDef;
}

// Register Dedicated Armor Pieces (3029..3052) & Water Flask (3053)
for (const [idStr, armor] of Object.entries(ARMORS_BY_ID)) {
  const id = Number(idStr);
  BLOCK_DEFS[id] = armor.blockDef;
}
BLOCK_DEFS[WATER_FLASK_ID] = WATER_FLASK_BLOCK_DEF;
BLOCK_DEFS[SHIELD_ITEM_ID] = ROUND_SHIELD_BLOCK_DEF;
BLOCK_DEFS[BOW_ITEM_ID] = BOW_BLOCK_DEF;
BLOCK_DEFS[ARROW_ITEM_ID] = ARROW_BLOCK_DEF;
BLOCK_DEFS[QUIVER_ITEM_ID] = QUIVER_BLOCK_DEF;

export const ALL_BLOCK_IDS = Object.keys(BLOCK_DEFS).map(Number).filter(id => id !== 0);
export const BLOCK_LIST: BlockDef[] = Object.values(BLOCK_DEFS).filter(b => b.id !== 0);

export type BlockIdentifier = string;

export const BLOCKS = {
  AIR: 'sc:air',
  GRASS: 'sc:grass',
  DIRT: 'sc:dirt',
  STONE: 'sc:stone',
  BEDROCK: 'sc:bedrock',
  TORCH: 'sc:torch',
  WATER: 'sc:water',
  WATER_SOURCE: 'sc:water_source',
  SPONGE: 'sc:sponge',
  COARSE_DIRT: 'sc:coarse_dirt',
  GRAVEL: 'sc:gravel',
  SAND: 'sc:sand',
  RED_SAND: 'sc:red_sand',
  CLAY: 'sc:clay',
  MUD: 'sc:mud',
  ICE: 'sc:ice',
  SNOW: 'sc:snow',
  SNOW_BLOCK: 'sc:snow_block',
  GRANITE: 'sc:granite',
  DIORITE: 'sc:diorite',
  ANDESITE: 'sc:andesite',
  TUFF: 'sc:tuff',
  DEEPSLATE: 'sc:deepslate',
  SANDSTONE: 'sc:sandstone',
  RED_SANDSTONE: 'sc:red_sandstone',
  TERRACOTTA: 'sc:terracotta',
  OAK_LOG: 'sc:oak_log',
  OAK_LEAVES: 'sc:oak_leaves',
  BIRCH_LOG: 'sc:birch_log',
  BIRCH_LEAVES: 'sc:birch_leaves',
  SPRUCE_LOG: 'sc:spruce_log',
  SPRUCE_LEAVES: 'sc:spruce_leaves',
  ACACIA_LOG: 'sc:acacia_log',
  ACACIA_LEAVES: 'sc:acacia_leaves',
  JUNGLE_LOG: 'sc:jungle_log',
  JUNGLE_LEAVES: 'sc:jungle_leaves',
  SHORT_GRASS: 'sc:short_grass',
  TALL_GRASS: 'sc:tall_grass',
  FERN: 'sc:fern',
  LARGE_FERN: 'sc:large_fern',
  DEAD_BUSH: 'sc:dead_bush',
  CACTUS: 'sc:cactus',
  SUGAR_CANE: 'sc:sugar_cane',
  INFERNO_PORTAL: 'sc:inferno_portal',
  LAVA: 'sc:lava',
  HELLSTONE: 'sc:hellstone',
  EXPLOSIVE_HELLSTONE: 'sc:explosive_hellstone',
  DARK_BASALT: 'sc:dark_basalt',
  FIRE: 'sc:fire',
  MINI_VOLCANO: 'sc:mini_volcano',
  VOLCANO_ERUPTING_LAVA: 'sc:volcano_erupting_lava',
  CAMPFIRE: 'sc:campfire',
  CAMPING_TENT: 'sc:camping_tent',
} as const;

export const AIR_BLOCK_DEF: BlockDef = {
  id: 0,
  identifier: 'sc:air',
  name: 'air',
  category: 'Utility',
  tileTop: 0,
  tileBottom: 0,
  tileSide: 0,
  isSolidCollision: false,
};

const IDENTIFIER_TO_BLOCK = new Map<string, BlockDef>();
const ID_TO_BLOCK = new Map<number, BlockDef>();

// Index all blocks for fast O(1) resolution (preserve canonical lower IDs first)
IDENTIFIER_TO_BLOCK.set('sc:air', AIR_BLOCK_DEF);
IDENTIFIER_TO_BLOCK.set('air', AIR_BLOCK_DEF);
ID_TO_BLOCK.set(0, AIR_BLOCK_DEF);

for (const block of Object.values(BLOCK_DEFS)) {
  ID_TO_BLOCK.set(block.id, block);
  const idKey = block.identifier.toLowerCase().trim();
  if (!IDENTIFIER_TO_BLOCK.has(idKey)) {
    IDENTIFIER_TO_BLOCK.set(idKey, block);
  }
  const plainName = idKey.startsWith('sc:') ? idKey.slice(3) : idKey;
  if (!IDENTIFIER_TO_BLOCK.has(plainName)) {
    IDENTIFIER_TO_BLOCK.set(plainName, block);
  }
}

// Common aliases for ease of use and backward tolerance
const grassBlock = BLOCK_DEFS[BlockType.GRASS];
if (grassBlock) {
  IDENTIFIER_TO_BLOCK.set('sc:grass', grassBlock);
  IDENTIFIER_TO_BLOCK.set('sc:grass_block', grassBlock);
  IDENTIFIER_TO_BLOCK.set('grass_block', grassBlock);
  IDENTIFIER_TO_BLOCK.set('grass', grassBlock);
}
const compactedDune = BLOCK_DEFS[BlockType.COMPACTED_DUNE];
if (compactedDune) {
  IDENTIFIER_TO_BLOCK.set('sc:compacted_dune', compactedDune);
  IDENTIFIER_TO_BLOCK.set('compacted_dune', compactedDune);
}
const canonicalLava = BLOCK_DEFS[BlockType.LAVA];
if (canonicalLava) {
  IDENTIFIER_TO_BLOCK.set('sc:lava', canonicalLava);
  IDENTIFIER_TO_BLOCK.set('lava', canonicalLava);
  IDENTIFIER_TO_BLOCK.set('sc:flowing_lava', canonicalLava);
  IDENTIFIER_TO_BLOCK.set('flowing_lava', canonicalLava);
}

// Foliage and botanical aliases (only bind aliases that do not overwrite distinct canonical Minecraft blocks)
const bindFoliageAlias = (id: number, ...names: string[]) => {
  const b = BLOCK_DEFS[id];
  if (!b) return;
  for (const name of names) {
    const clean = name.toLowerCase().trim();
    if (!IDENTIFIER_TO_BLOCK.has(clean)) {
      IDENTIFIER_TO_BLOCK.set(clean, b);
    }
    if (!clean.startsWith('sc:') && !IDENTIFIER_TO_BLOCK.has(`sc:${clean}`)) {
      IDENTIFIER_TO_BLOCK.set(`sc:${clean}`, b);
    }
  }
};

bindFoliageAlias(BlockType.FERN, 'fern');
bindFoliageAlias(BlockType.LARGE_FERN, 'large_fern');
bindFoliageAlias(BlockType.SHORT_GRASS, 'short_grass');
bindFoliageAlias(BlockType.TALL_GRASS, 'tall_grass', 'tallgrass');
bindFoliageAlias(BlockType.DEAD_BUSH, 'dead_bush', 'deadbush');
bindFoliageAlias(BlockType.CACTUS, 'cactus');
bindFoliageAlias(BlockType.SUGAR_CANE, 'sugar_cane', 'reeds');
bindFoliageAlias(getBlockId('sc:poppy') || 184, 'poppy', 'red_flower');
bindFoliageAlias(getBlockId('sc:dandelion') || 185, 'dandelion', 'yellow_flower');
bindFoliageAlias(getBlockId('sc:allium') || 186, 'allium', 'flower_allium');
bindFoliageAlias(getBlockId('sc:sunflower') || 187, 'sunflower');
bindFoliageAlias(getBlockId('sc:oxeye_daisy') || 188, 'oxeye_daisy', 'daisy', 'flower_oxeye_daisy');
bindFoliageAlias(getBlockId('sc:azure_bluet') || 188, 'azure_bluet', 'flower_houstonia');
bindFoliageAlias(getBlockId('sc:lily_of_the_valley') || 188, 'lily_of_the_valley', 'flower_lily_of_the_valley');
bindFoliageAlias(getBlockId('sc:white_tulip') || 188, 'white_tulip', 'tulip_white', 'flower_tulip_white');
bindFoliageAlias(getBlockId('sc:orange_tulip') || 190, 'orange_tulip', 'tulip_orange', 'flower_tulip_orange');
bindFoliageAlias(getBlockId('sc:red_tulip') || 192, 'red_tulip', 'tulip_red', 'flower_tulip_red');
bindFoliageAlias(getBlockId('sc:pink_tulip') || 193, 'pink_tulip', 'tulip_pink', 'flower_tulip_pink');
bindFoliageAlias(getBlockId('sc:blue_orchid') || 194, 'blue_orchid', 'orchid', 'flower_blue_orchid');
bindFoliageAlias(getBlockId('sc:cornflower') || 194, 'cornflower', 'bluebell', 'flower_cornflower');
bindFoliageAlias(getBlockId('sc:brown_mushroom') || 170, 'brown_mushroom', 'mushroom_brown');
bindFoliageAlias(getBlockId('sc:red_mushroom') || 171, 'red_mushroom', 'mushroom_red');
bindFoliageAlias(355, 'lily_pad', 'waterlily');
bindFoliageAlias(BlockType.INFERNO_PORTAL, 'inferno_portal', 'portal_do_inferno', 'portal_inferno', 'hell_portal');
bindFoliageAlias(BlockType.LAVA, 'lava', 'flowing_lava');
bindFoliageAlias(BlockType.HELLSTONE, 'hellstone', 'pedra_infernal');
bindFoliageAlias(BlockType.EXPLOSIVE_HELLSTONE, 'explosive_hellstone', 'pedra_infernal_explosiva', 'pedra infernal explosiva');
bindFoliageAlias(BlockType.OBSIDIAN_NATURAL, 'obsidiana_infernal', 'obsidiana infernal', 'obsidian_natural', 'obsidiana_natural', 'infernal_obsidian');
bindFoliageAlias(BlockType.DARK_BASALT, 'dark_basalt', 'basalto_escuro');
bindFoliageAlias(BlockType.CRIMSON_TRUNK, 'crimson_trunk', 'tronco_carmesim', 'tronco carmesim', 'crimson_log');
bindFoliageAlias(BlockType.CRIMSON_CANOPY, 'crimson_canopy', 'copa_carmesim', 'folhas_carmesim', 'folhas carmesim', 'crimson_leaves');
bindFoliageAlias(BlockType.ABYSSAL_GRASS_BLOCK, 'abyssal_grass_block', 'grama_abissal', 'grama abissal', 'abyssal_moss', 'musgo_abissal');
bindFoliageAlias(BlockType.ABYSSAL_DIRT, 'abyssal_dirt', 'terra_abissal', 'terra abissal');
bindFoliageAlias(BlockType.ABYSSAL_SHORT_GRASS, 'abyssal_short_grass', 'grama_abissal_baixa', 'grama abissal baixa');
bindFoliageAlias(BlockType.ABYSSAL_MEDIUM_GRASS, 'abyssal_medium_grass', 'grama_abissal_media', 'grama abissal media');
bindFoliageAlias(BlockType.ABYSSAL_TALL_GRASS, 'abyssal_tall_grass', 'grama_abissal_alta', 'grama abissal alta');
bindFoliageAlias(BlockType.ABYSSAL_TRUNK, 'abyssal_trunk', 'tronco_abissal', 'tronco abissal', 'abyssal_log');
bindFoliageAlias(BlockType.ABYSSAL_CANOPY, 'abyssal_canopy', 'copa_abissal', 'copa abissal', 'folhas_abissais', 'abyssal_leaves');
bindFoliageAlias(BlockType.CRIMSON_GRASS_BLOCK, 'crimson_grass_block', 'grama_carmesim', 'grama carmesim');
bindFoliageAlias(BlockType.CRIMSON_DIRT, 'crimson_dirt', 'terra_carmesim', 'terra carmesim');
bindFoliageAlias(BlockType.CRIMSON_SHORT_GRASS, 'crimson_short_grass', 'grama_carmesim_baixa', 'grama carmesim baixa');
bindFoliageAlias(BlockType.CRIMSON_MEDIUM_GRASS, 'crimson_medium_grass', 'grama_carmesim_media', 'grama carmesim media');
bindFoliageAlias(BlockType.CRIMSON_TALL_GRASS, 'crimson_tall_grass', 'grama_carmesim_alta', 'grama carmesim alta');
bindFoliageAlias(BlockType.MINI_VOLCANO, 'mini_volcano', 'mini_vulcao', 'mini vulcao', 'mini vulcão', 'vulcao', 'vulcão');
bindFoliageAlias(BlockType.VOLCANO_ERUPTING_LAVA, 'volcano_erupting_lava', 'lava_liquida_vulcanica', 'lava liquida vulcanica', 'lava_vulcanica');
bindFoliageAlias(BlockType.BLOOD, 'blood', 'sangue', 'lago_de_sangue', 'poca_de_sangue', 'fluido_de_sangue');
bindFoliageAlias(BlockType.PETRIFIED_BONE, 'petrified_bone', 'osso_petrificado', 'osso petrificado');
bindFoliageAlias(BlockType.MAGMA_BLOCK, 'magma', 'magma_block', 'bloco_de_magma', 'bloco de magma');
bindFoliageAlias(BlockType.FIRE, 'fire', 'fogo', 'chama', 'flames');
bindFoliageAlias(BlockType.CAMPFIRE, 'campfire', 'fogueira');
bindFoliageAlias(BlockType.CAMPING_TENT, 'camping_tent', 'tent', 'barraca');
bindFoliageAlias(102, 'pebbles', 'pedrinhas');
bindFoliageAlias(103, 'mossy_pebbles', 'pedrinhas_musgosas');
bindFoliageAlias(104, 'snow_pebbles', 'pedrinhas_nevadas');
bindFoliageAlias(105, 'desert_stones', 'pedrinhas_do_deserto');

/**
 * Resolves a block definition by its stable identifier (e.g. 'sc:grass')
 * or internal numeric ID. Returns undefined if not found.
 */
export function getBlock(identifierOrId: string | number): BlockDef | undefined {
  if (typeof identifierOrId === 'number') {
    return BLOCK_DEFS[identifierOrId] || ID_TO_BLOCK.get(identifierOrId);
  }
  if (!identifierOrId) return undefined;

  // Fast path: direct O(1) Map lookup without string allocations or regexes
  const directHit = IDENTIFIER_TO_BLOCK.get(identifierOrId);
  if (directHit) return directHit;

  // Resolve through Storm Core Identifier Resolver (handles minecraft: aliases, bare names, and sc: prefix)
  const canonicalScKey = resolveToStormCoreIdentifier(identifierOrId);
  const foundCanonical = IDENTIFIER_TO_BLOCK.get(canonicalScKey);
  if (foundCanonical) return foundCanonical;

  const key = identifierOrId.trim().toLowerCase();
  const found = IDENTIFIER_TO_BLOCK.get(key);
  if (found) return found;

  if (!key.startsWith('sc:')) {
    const prefixed = IDENTIFIER_TO_BLOCK.get(`sc:${key}`);
    if (prefixed) return prefixed;
  }
  return undefined;
}

/**
 * Resolves the stable string identifier (e.g. 'sc:grass') for an internal numeric ID.
 */
export function getBlockIdentifier(id: number): string {
  if (id === 0) return 'sc:air';
  const block = BLOCK_DEFS[id] || ID_TO_BLOCK.get(id);
  return block ? block.identifier : 'sc:air';
}

/**
 * Resolves an internal numeric ID from a stable string identifier.
 * Returns 0 (sc:air) if not found.
 */
export function getBlockId(identifier: string | number): number {
  if (typeof identifier === 'number') {
    return identifier;
  }
  if (!identifier || identifier === 'sc:air' || identifier === 'air') return 0;
  const directHit = IDENTIFIER_TO_BLOCK.get(identifier);
  if (directHit) return directHit.id;
  const block = getBlock(identifier);
  return block ? block.id : 0;
}

/**
 * Check if block identifier exists in the registry.
 */
export function isValidBlockIdentifier(identifier: string): boolean {
  return !!getBlock(identifier);
}

/**
 * Returns all registered block identifiers.
 */
export function getAllBlockIdentifiers(): string[] {
  return Object.values(BLOCK_DEFS).map(b => b.identifier);
}

export function isWaterBlock(idOrIdentifier: number | string): boolean {
  if (typeof idOrIdentifier === 'string') {
    const block = getBlock(idOrIdentifier);
    return block ? (block.id === BlockType.WATER || block.id === BlockType.WATER_SOURCE) : false;
  }
  return idOrIdentifier === BlockType.WATER || idOrIdentifier === BlockType.WATER_SOURCE;
}

export function isLavaBlock(idOrIdentifier: number | string): boolean {
  if (typeof idOrIdentifier === 'string') {
    const block = getBlock(idOrIdentifier);
    return block ? block.id === BlockType.LAVA : false;
  }
  return idOrIdentifier === BlockType.LAVA;
}

export function isSulfurLiquidBlock(idOrIdentifier: number | string): boolean {
  if (typeof idOrIdentifier === 'string') {
    const block = getBlock(idOrIdentifier);
    return block ? block.id === BlockType.SULFUR_LIQUID : false;
  }
  return idOrIdentifier === BlockType.SULFUR_LIQUID;
}

export function isBloodBlock(idOrIdentifier: number | string): boolean {
  if (typeof idOrIdentifier === 'string') {
    const block = getBlock(idOrIdentifier);
    return block ? block.id === BlockType.BLOOD : false;
  }
  return idOrIdentifier === BlockType.BLOOD;
}

export const EXPLOSIVE_HELLSTONE_VARIANTS: readonly number[] = [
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

export function isExplosiveHellstoneBlock(idOrIdentifier: number | string | BlockDef | undefined | null): boolean {
  if (!idOrIdentifier) return false;
  const id =
    typeof idOrIdentifier === 'number'
      ? idOrIdentifier
      : typeof idOrIdentifier === 'string'
        ? getBlockId(idOrIdentifier)
        : idOrIdentifier.id;
  return (
    id === BlockType.EXPLOSIVE_HELLSTONE ||
    (id >= BlockType.EXPLOSIVE_HELLSTONE_2 && id <= BlockType.EXPLOSIVE_HELLSTONE_9)
  );
}

export function isCorpsePartBlock(idOrIdentifier: number | string): boolean {
  if (typeof idOrIdentifier === 'string') {
    const block = getBlock(idOrIdentifier);
    return block
      ? block.id >= BlockType.CORPSE_PART_START && block.id <= BlockType.CORPSE_PART_END
      : false;
  }
  return idOrIdentifier >= BlockType.CORPSE_PART_START && idOrIdentifier <= BlockType.CORPSE_PART_END;
}

export function isFireBlock(idOrIdentifier: number | string): boolean {
  if (typeof idOrIdentifier === 'string') {
    const block = getBlock(idOrIdentifier);
    return block ? block.id === BlockType.FIRE : false;
  }
  return idOrIdentifier === BlockType.FIRE;
}

export function isEternalFireBaseBlock(idOrIdentifier: number | string): boolean {
  const id = typeof idOrIdentifier === 'number' ? idOrIdentifier : getBlockId(idOrIdentifier);
  if (id <= 0) return false;
  return (
    id === BlockType.HELLSTONE ||
    isExplosiveHellstoneBlock(id) ||
    id === BlockType.MAGMA_BLOCK ||
    id === BlockType.DARK_BASALT ||
    id === BlockType.OBSIDIAN_NATURAL ||
    id === BlockType.FUMAROLE_ROCK ||
    id === BlockType.MINI_VOLCANO ||
    id === BlockType.SULFUR_CRUST ||
    id === 101 // Obsidian
  );
}

export function isFlammableBlock(idOrIdentifier: number | string): boolean {
  const id = typeof idOrIdentifier === 'number' ? idOrIdentifier : getBlockId(idOrIdentifier);
  if (
    id <= 0 ||
    id === BlockType.FIRE ||
    id === BlockType.TORCH ||
    isWaterBlock(id) ||
    isLavaBlock(id) ||
    isSulfurLiquidBlock(id) ||
    isBloodBlock(id)
  ) {
    return false;
  }
  if (isEternalFireBaseBlock(id)) return false;
  // Inferno blocks are volcanic/abyssal and do not burn away
  if (id >= 1568 && id <= 1720) return false;

  const def = BLOCK_DEFS[id];
  if (!def) return false;
  if (def.category === 'Wood' || def.category === 'Foliage' || def.isTransparentLeaves) {
    return true;
  }
  const ident = def.identifier.toLowerCase();
  const nm = def.name.toLowerCase();
  return (
    ident.includes('wood') ||
    ident.includes('log') ||
    ident.includes('plank') ||
    ident.includes('leaves') ||
    ident.includes('leaf') ||
    ident.includes('wool') ||
    ident.includes('carpet') ||
    ident.includes('bookshelf') ||
    ident.includes('grass') ||
    ident.includes('fern') ||
    ident.includes('vine') ||
    ident.includes('moss') ||
    ident.includes('peat') ||
    ident.includes('flower') ||
    ident.includes('tulip') ||
    ident.includes('bush') ||
    nm.includes('madeira') ||
    nm.includes('tábua') ||
    nm.includes('folha')
  );
}

export function isInfernoPortalBlock(idOrIdentifier: number | string): boolean {
  if (typeof idOrIdentifier === 'string') {
    const lower = idOrIdentifier.toLowerCase().trim();
    if (
      lower === 'sc:inferno_portal' ||
      lower === 'inferno_portal' ||
      lower === 'portal_do_inferno' ||
      lower === 'portal do inferno' ||
      lower === 'sc:portal' ||
      lower === 'portal'
    ) {
      return true;
    }
    const block = getBlock(idOrIdentifier);
    if (!block) return false;
    return isInfernoPortalBlock(block.id);
  }
  if (idOrIdentifier === BlockType.INFERNO_PORTAL || idOrIdentifier === 1230) {
    return true;
  }
  const def = BLOCK_DEFS[idOrIdentifier];
  if (!def) return false;
  const ident = def.identifier.toLowerCase();
  const nm = def.name.toLowerCase();
  return (
    ident === 'sc:inferno_portal' ||
    ident === 'sc:portal' ||
    ident.includes('inferno_portal') ||
    ident.includes('portal_do_inferno') ||
    nm === 'portal_do_inferno' ||
    nm === 'portal do inferno' ||
    nm === 'inferno_portal' ||
    nm === 'portal'
  );
}

const FLORA_CACHE = new Int8Array(4096).fill(-1);
const SOLID_COLLIDABLE_CACHE = new Int8Array(4096).fill(-1);

export function isFloraBlock(idOrIdentifier: number | string): boolean {
  if (typeof idOrIdentifier === 'number' && idOrIdentifier >= 0 && idOrIdentifier < 4096) {
    const cached = FLORA_CACHE[idOrIdentifier];
    if (cached !== -1) return cached === 1;
    const def = BLOCK_DEFS[idOrIdentifier];
    if (!def) {
      FLORA_CACHE[idOrIdentifier] = 0;
      return false;
    }
    const res =
      !(def.isTransparentLeaves || def.name.endsWith('leaves') || def.name.includes('_leaves')) &&
      !(def.id >= 1745 && def.id <= 1752) &&
      def.id !== 1755 &&
      !MEDIEVAL_FURNITURE_BLOCKS[def.id] &&
      !!(def.isFlora || def.renderType === 'PROCEDURAL_FLORA');
    FLORA_CACHE[idOrIdentifier] = res ? 1 : 0;
    return res;
  }
  const def = typeof idOrIdentifier === 'string' ? getBlock(idOrIdentifier) : BLOCK_DEFS[idOrIdentifier];
  if (!def) return false;
  // Leaves are cubic canopy voxel blocks, not botanical flora models
  if (def.isTransparentLeaves || def.name.endsWith('leaves') || def.name.includes('_leaves')) {
    return false;
  }
  if ((def.id >= 1745 && def.id <= 1752) || def.id === 1755 || MEDIEVAL_FURNITURE_BLOCKS[def.id]) {
    return false;
  }
  return !!(
    def.isFlora ||
    def.renderType === 'PROCEDURAL_FLORA'
  );
}

const SMALL_COOCCUPIABLE_FLORA_IDS = new Set<number>([
  184, // WILDFLOWER
  185, // MEADOW_FLOWER
  186, // FOREST_FLOWER
  187, // TROPICAL_FLOWER
  188, // ALPINE_FLOWER
  189, // TUNDRA_FLOWER
  190, // DESERT_FLOWER
  191, // PRAIRIE_FLOWER
  192, // SMALL_FLOWER
  195, // CLOVER
  198, // WILD_HERB
  216, // HEATH_FLOWER
]);

const SMALL_COOCCUPIABLE_FLORA_NAMES = new Set<string>([
  'poppy',
  'dandelion',
  'golden_dandelion',
  'blue_orchid',
  'allium',
  'azure_bluet',
  'red_tulip',
  'orange_tulip',
  'white_tulip',
  'pink_tulip',
  'oxeye_daisy',
  'cornflower',
  'lily_of_the_valley',
  'torchflower',
  'wither_rose',
  'open_eyeblossom',
  'closed_eyeblossom',
  'cactus_flower',
  'pink_petals',
  'wildflowers',
  'wildflower',
  'meadow_flower',
  'forest_flower',
  'tropical_flower',
  'alpine_flower',
  'tundra_flower',
  'desert_flower',
  'prairie_flower',
  'small_flower',
  'clover',
  'wild_herb',
  'heath_flower',
]);

/**
 * Small single-stem flowers and clovers that can share the same block coordinate
 * in distinct non-overlapping sub-block quadrants (up to 4 per block).
 */
export function isSmallCooccupiableFloraBlock(blockId: number): boolean {
  if (!blockId || blockId <= 0) return false;
  if (SMALL_COOCCUPIABLE_FLORA_IDS.has(blockId)) return true;
  const def = BLOCK_DEFS[blockId];
  if (!def || !isFloraBlock(blockId)) return false;
  const cleanName = def.name.toLowerCase().trim().replace(/\s+/g, '_');
  return SMALL_COOCCUPIABLE_FLORA_NAMES.has(cleanName);
}

/**
 * Bulky or carpet-filling plants (tall/short grass, ferns, shrubs, flower patches,
 * sunflowers, rose bushes, reeds, bamboo, cacti, stumps, rocks, mushrooms) that
 * occupy the whole block footprint and cannot be mixed with other plants.
 */
export function isFullBlockFloraBlock(blockId: number): boolean {
  if (!blockId || blockId <= 0) return false;
  if (!isFloraBlock(blockId)) return false;
  return !isSmallCooccupiableFloraBlock(blockId);
}

/**
 * Deterministic sub-block quadrant index (0..3) used when promoting a single
 * procedural natural flower into a multi-flower cluster.
 */
export function getNaturalFloraSlotIndex(x: number, z: number): number {
  const h = (Math.imul(x | 0, 73856093) ^ Math.imul(z | 0, 19349663)) >>> 0;
  return h & 3;
}

export function isSolidCollidableBlock(idOrIdentifier: number | string): boolean {
  if (typeof idOrIdentifier === 'number') {
    if (
      idOrIdentifier <= 0 ||
      idOrIdentifier === BlockType.WATER ||
      idOrIdentifier === BlockType.WATER_SOURCE ||
      idOrIdentifier === BlockType.SULFUR_LIQUID ||
      idOrIdentifier === BlockType.BLOOD ||
      (idOrIdentifier >= BlockType.CORPSE_PART_START && idOrIdentifier <= BlockType.CORPSE_PART_END) ||
      idOrIdentifier === BlockType.INFERNO_PORTAL ||
      idOrIdentifier === 1230 ||
      isPebbleBlock(idOrIdentifier) ||
      isMossOrLichenGroundBlock(idOrIdentifier)
    ) {
      return false;
    }
    if (idOrIdentifier < 4096) {
      const cached = SOLID_COLLIDABLE_CACHE[idOrIdentifier];
      if (cached !== -1) return cached === 1;
      if (isInfernoPortalBlock(idOrIdentifier)) {
        SOLID_COLLIDABLE_CACHE[idOrIdentifier] = 0;
        return false;
      }
      const def = BLOCK_DEFS[idOrIdentifier];
      const res = def ? (def.isSolidCollision ?? true) : false;
      SOLID_COLLIDABLE_CACHE[idOrIdentifier] = res ? 1 : 0;
      return res;
    }
    if (isInfernoPortalBlock(idOrIdentifier)) return false;
    const def = BLOCK_DEFS[idOrIdentifier];
    return def ? (def.isSolidCollision ?? true) : false;
  }
  if (isInfernoPortalBlock(idOrIdentifier)) return false;
  const block = getBlock(idOrIdentifier);
  if (
    !block ||
    block.id === 0 ||
    block.id === BlockType.WATER ||
    block.id === BlockType.WATER_SOURCE ||
    block.id === BlockType.SULFUR_LIQUID ||
    block.id === BlockType.BLOOD ||
    (block.id >= BlockType.CORPSE_PART_START && block.id <= BlockType.CORPSE_PART_END) ||
    block.id === BlockType.INFERNO_PORTAL ||
    block.id === 1230
  ) {
    return false;
  }
  return block.isSolidCollision ?? true;
}

export function getBlockDef(id: number): BlockDef | undefined {
  return BLOCK_DEFS[id];
}

const BASE_BLOCK_COLORS: Record<number, string> = {
  1: '#4ba827', 2: '#6f4230', 3: '#687488', 4: '#2e3646', 5: '#ea580c',
  6: '#38bdf8', 7: '#0284c7', 8: '#eab308', 9: '#7e4327', 10: '#7e8b9b',
  11: '#d7b56f', 12: '#dc6e2f', 13: '#919cb0', 14: '#553c31', 15: '#7ddcf1',
  16: '#e6f0fa', 17: '#f1f6fb', 18: '#bb7d6d', 19: '#ededef', 20: '#93979f',
  21: '#61675c', 22: '#393b43', 23: '#d2c293', 24: '#d4652b', 25: '#b7634a',
  26: '#624227', 27: '#4eae24', 28: '#f4f4f4', 29: '#84cf28', 30: '#462e1c',
  31: '#275731', 32: '#6b6b6b', 33: '#7da32e', 34: '#634d2a', 35: '#4aa22e',
  36: '#4ba827', 37: '#4ba827', 38: '#3ea528', 39: '#3ea528', 40: '#7c5732',
  41: '#50832a', 42: '#81c43f',
};

const extColorMap = new Map<number, string>();
for (const eb of EXTENDED_BLOCK_DATA) {
  extColorMap.set(eb.id, eb.primaryColor);
}
extColorMap.set(BlockType.MAGMA_BLOCK, '#d94e14');
extColorMap.set(BlockType.FIRE, '#f97316');
extColorMap.set(BlockType.CAMPFIRE, '#f97316');
extColorMap.set(BlockType.CAMPING_TENT, '#d6c3a3');

export function getBlockPrimaryColor(id: number): string {
  if (BASE_BLOCK_COLORS[id]) return BASE_BLOCK_COLORS[id];
  if (extColorMap.has(id)) return extColorMap.get(id)!;
  return '#84cc16';
}

import type { CustomBlockRecord } from './StormCoreCreatorManager';

export function registerCustomBlocks(blocks: CustomBlockRecord[]): void {
  FLORA_CACHE.fill(-1);
  SOLID_COLLIDABLE_CACHE.fill(-1);
  for (const b of blocks) {
    const isPortal =
      b.id === BlockType.INFERNO_PORTAL ||
      b.id === 1230 ||
      b.identifier.toLowerCase().includes('inferno_portal') ||
      b.name.toLowerCase() === 'portal_do_inferno';
    const def: BlockDef = {
      id: b.id,
      identifier: b.identifier,
      name: b.name,
      category: b.category,
      tileTop: b.tileTop,
      tileBottom: b.tileBottom,
      tileSide: b.tileSide,
      isFlora: b.isFlora,
      isSolidCollision: isPortal ? false : b.isSolidCollision,
    };
    BLOCK_DEFS[b.id] = def;
    ID_TO_BLOCK.set(b.id, def);
    IDENTIFIER_TO_BLOCK.set(b.identifier.toLowerCase().trim(), def);
    const plainName = b.identifier.startsWith('sc:') ? b.identifier.slice(3) : b.identifier;
    IDENTIFIER_TO_BLOCK.set(plainName.toLowerCase().trim(), def);

    const existingIndex = BLOCK_LIST.findIndex(item => item.id === b.id);
    if (existingIndex >= 0) {
      BLOCK_LIST[existingIndex] = def;
    } else {
      BLOCK_LIST.push(def);
    }

    if (b.primaryColor) {
      extColorMap.set(b.id, b.primaryColor);
    }
  }
}

// Auto-register any previously saved custom blocks from Storm Core Creator
try {
  if (typeof window !== 'undefined' && window.localStorage) {
    for (const key of ['storm_core_custom_blocks_v1', 'storm_core_creator_blocks_v1']) {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          registerCustomBlocks(parsed);
        }
      }
    }
  }
} catch {
  // Ignore in non-browser or early environments
}

export function isPebbleBlock(blockId: number): boolean {
  return (
    (blockId >= 102 && blockId <= 105) ||
    blockId === 112 ||
    (blockId >= 1717 && blockId <= 1732)
  );
}

export function isMossOrLichenGroundBlock(blockId: number): boolean {
  return (
    blockId === 46 ||
    blockId === 158 ||
    blockId === 159 ||
    blockId === 160 ||
    blockId === 163 ||
    blockId === 164 ||
    blockId === 166 ||
    blockId === 167 ||
    blockId === 168 ||
    blockId === 300 ||
    blockId === 317 ||
    blockId === 318 ||
    blockId === 323 ||
    blockId === 324 ||
    blockId === 329 ||
    blockId === 330
  );
}

export function isStickOrBranchBlock(blockId: number): boolean {
  return (
    (blockId >= 279 && blockId <= 288) ||
    (blockId >= 319 && blockId <= 321) ||
    (blockId >= 344 && blockId <= 345) ||
    (blockId >= 362 && blockId <= 366) ||
    blockId === 404
  );
}

/**
 * Returns the mining time in seconds required to break a block in Survival mode.
 */
export function getBlockHardness(blockId: number): number {
  if (blockId <= 0) return 0.1;
  if (blockId === BlockType.BEDROCK) return Infinity;
  if (isPebbleBlock(blockId)) return 0.22;
  if (isMossOrLichenGroundBlock(blockId) || isFloraBlock(blockId) || blockId === BlockType.TORCH || blockId === BlockType.FIRE) {
    return 0.16;
  }
  const def = BLOCK_DEFS[blockId];
  if (!def) return 0.6;
  if (def.isTransparentLeaves) return 0.25;
  switch (def.category) {
    case 'Foliage':
      return 0.20;
    case 'Terrain':
      return 0.50;
    case 'Nature':
      return 0.45;
    case 'Wood':
      return 0.85;
    case 'Stone':
      return 1.25;
    case 'Utility':
      return 0.75;
    default:
      return 0.65;
  }
}

export function isSmallStonesBlock(blockId: number): boolean {
  return blockId >= BlockType.GRANITE_PEBBLES && blockId <= BlockType.METEORITE_PEBBLES;
}

export function getSmallStonesVariantIndex(blockId: number): number {
  return blockId - BlockType.GRANITE_PEBBLES;
}

export function isAnimalSpawnItemBlock(idOrIdentifier: number | string): boolean {
  const id = typeof idOrIdentifier === 'number' ? idOrIdentifier : getBlockId(idOrIdentifier);
  return id >= 1745 && id <= 1752;
}

export function isNpcSpawnItemBlock(idOrIdentifier: number | string): boolean {
  const id = typeof idOrIdentifier === 'number' ? idOrIdentifier : getBlockId(idOrIdentifier);
  return id === 1755;
}

export function getBlockDropInfo(blockId: number): { dropBlockId: number; count: number } {
  if (blockId <= 0 || blockId === BlockType.BEDROCK || isWaterBlock(blockId) || isLavaBlock(blockId) || isSulfurLiquidBlock(blockId) || isBloodBlock(blockId) || blockId === BlockType.FIRE || isInfernoPortalBlock(blockId)) {
    return { dropBlockId: 0, count: 0 };
  }
  // Breaking tall/short grass has a chance to drop nothing or itself; pebbles drop 1 pebble cluster
  return { dropBlockId: blockId, count: 1 };
}

export function isEdibleSurvivalItem(blockId: number): {
  edible: boolean;
  hungerRestore: number;
  healthRestore: number;
  thirstRestore: number;
} {
  if (blockId === WATER_FLASK_ID) {
    return {
      edible: true,
      hungerRestore: 0,
      healthRestore: 1,
      thirstRestore: 14,
    };
  }
  if (
    blockId === BlockType.BERRY_SHRUB ||
    blockId === BlockType.SMALL_MUSHROOM ||
    blockId === BlockType.FOREST_MUSHROOM ||
    blockId === BlockType.LARGE_MUSHROOM ||
    blockId === BlockType.MUSHROOM_CLUSTER ||
    blockId === BlockType.SUGAR_CANE ||
    blockId === BlockType.KELP ||
    blockId === BlockType.SEAWEED ||
    blockId === BlockType.WILD_HERB ||
    blockId === BlockType.HERB_PATCH ||
    blockId === BlockType.AROMATIC_SHRUB
  ) {
    const isBerryOrMushroom =
      blockId === BlockType.BERRY_SHRUB ||
      blockId === BlockType.FOREST_MUSHROOM ||
      blockId === BlockType.LARGE_MUSHROOM ||
      blockId === BlockType.MUSHROOM_CLUSTER;
    const thirstRestore =
      blockId === BlockType.BERRY_SHRUB
        ? 4
        : blockId === BlockType.SUGAR_CANE || blockId === BlockType.KELP || blockId === BlockType.SEAWEED
        ? 3
        : 1;
    return {
      edible: true,
      hungerRestore: isBerryOrMushroom ? 5 : 3,
      healthRestore: isBerryOrMushroom ? 3 : 2,
      thirstRestore,
    };
  }
  return { edible: false, hungerRestore: 0, healthRestore: 0, thirstRestore: 0 };
}

export interface BlockLightEmissionInfo {
  lightLevel: number;
  colorHex: number;
  intensity: number;
  distance: number;
  decay: number;
  flicker: boolean;
  isFire?: boolean;
}

export function getBlockLightEmission(blockId: number): BlockLightEmissionInfo | null {
  if (blockId <= 0) return null;
  if (blockId === BlockType.TORCH) {
    return {
      lightLevel: 14,
      colorHex: 0xffa834,
      intensity: 12,
      distance: 45,
      decay: 1.25,
      flicker: true,
      isFire: false,
    };
  }
  if (blockId === BlockType.FIRE || blockId === BlockType.CAMPFIRE) {
    return {
      lightLevel: 15,
      colorHex: blockId === BlockType.CAMPFIRE ? 0xff7b22 : 0xff6622,
      intensity: blockId === BlockType.CAMPFIRE ? 15 : 14,
      distance: 48,
      decay: 1.2,
      flicker: true,
      isFire: true,
    };
  }
  if (blockId === BlockType.LAVA) {
    return {
      lightLevel: 15,
      colorHex: 0xff4411,
      intensity: 15,
      distance: 50,
      decay: 1.2,
      flicker: true,
      isFire: true,
    };
  }
  if (blockId === BlockType.MAGMA || blockId === BlockType.MAGMA_BLOCK) {
    return {
      lightLevel: 3,
      colorHex: 0xff3300,
      intensity: 4,
      distance: 18,
      decay: 1.5,
      flicker: false,
      isFire: false,
    };
  }
  const def = BLOCK_DEFS[blockId];
  if (def) {
    const ident = def.identifier.toLowerCase();
    if (ident.includes('torch') || ident.includes('lantern') || ident.includes('glowstone') || ident.includes('shroomlight') || ident.includes('sea_lantern') || ident.includes('abyssal_crystal') || ident.includes('bioluminescent')) {
      const isTorch = ident.includes('torch');
      return {
        lightLevel: 14,
        colorHex: ident.includes('soul') || ident.includes('abyssal') ? 0x44ddff : 0xffaa44,
        intensity: 11,
        distance: 42,
        decay: 1.3,
        flicker: isTorch,
        isFire: false,
      };
    }
  }
  return null;
}

export function isLightEmittingBlock(blockId: number): boolean {
  if (blockId <= 0) return false;
  if (isLightEmittingFurnitureBlock(blockId)) return true;
  return getBlockLightEmission(blockId) !== null;
}

export function isPreciousOreBlock(blockId: number): boolean {
  if (blockId <= 0) return false;
  const def = BLOCK_DEFS[blockId];
  if (!def) return false;
  const idStr = def.identifier.toLowerCase();
  return (
    idStr.includes('diamond') ||
    idStr.includes('emerald') ||
    idStr.includes('ancient_debris') ||
    idStr.includes('netherite') ||
    idStr.includes('gold') ||
    idStr.includes('lapis') ||
    idStr.includes('ruby') ||
    idStr.includes('sapphire') ||
    idStr.includes('amethyst')
  );
}

export {
  MEDIEVAL_STONE_WOOD_VARIANTS,
  decodeMedievalVariantBlock,
  getLegacyArchitecturalShapeByName,
  isMedievalArchVariantBlock,
} from './MedievalBlockVariants';

export {
  MEDIEVAL_FURNITURE_BLOCKS,
  decodeMedievalFurnitureBlock,
  getMedievalFurnitureBlockId,
  isLightEmittingFurnitureBlock,
  isMedievalFurnitureBlock,
  isSeatableFurnitureBlock,
  isSittableFurnitureBlock,
  isWardrobeFurnitureBlock,
  getAllFurnitureCategories,
  getFurnitureBlocksByCategory,
} from './MedievalFurniture';

export {
  isToolItem,
  getToolDef,
  getToolDefByIdentifier,
  isToolAppropriateForBlock,
  getEffectiveMiningSpeed,
  getEffectiveAttackDamage,
  TOOLS_LIST,
  TOOLS_BY_ID,
  TOOLS_BY_IDENTIFIER,
  isHolsterItem,
  getHolsterDef,
  getHolsterDefByIdentifier,
  HOLSTERS_LIST,
  HOLSTERS_BY_ID,
  HOLSTERS_BY_IDENTIFIER,
} from './ToolRegistry';
export type { ToolDef, ToolType, ToolTier, EquippedToolsState, HolsterDef, EquippedHolstersState } from './ToolRegistry';

export {
  isArmorItem,
  getArmorDef,
  getArmorDefenseStats,
  getArmorTierRank,
  ARMORS_LIST,
  ARMORS_BY_ID,
  ARMORS_BY_IDENTIFIER,
  ARMOR_SLOTS,
  ARMOR_TIERS,
  WATER_FLASK_ID,
} from './ArmorRegistry';
export type { ArmorDef, ArmorSlot, ArmorTier, EquippedArmorState } from './ArmorRegistry';


