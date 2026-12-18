import { BlockDef } from './BlockRegistry';

export interface ExtendedBlockItem {
  id: number;
  identifier?: string;
  enumKey: string;
  name: string;
  category: 'Terrain' | 'Stone' | 'Wood' | 'Foliage' | 'Nature' | 'Utility';
  tileTop: number;
  tileBottom: number;
  tileSide: number;
  isFlora?: boolean;
  isTransparentLeaves?: boolean;
  isSolidCollision?: boolean;
  transparent?: boolean;
  primaryColor: string;
  secondaryColor?: string;
  texturePattern: 'soil' | 'stone' | 'gravel' | 'sand' | 'log_bark' | 'log_top' | 'leaves' | 'flora' | 'moss' | 'wood' | 'magma';
}

// Starting index for extended tiles (base tiles 0..49)
export const EXTENDED_TILE_START = 50;

export const EXTENDED_BLOCK_DATA: ExtendedBlockItem[] = [
  // Soils & Ground Cover
  { id: 43, enumKey: 'LEAF_LITTER', name: 'leaf_litter', category: 'Terrain', tileTop: 50, tileBottom: 2, tileSide: 50, isSolidCollision: true, primaryColor: '#5c3a21', secondaryColor: '#8b5a2b', texturePattern: 'soil' },
  { id: 44, enumKey: 'FOREST_FLOOR', name: 'forest_floor', category: 'Terrain', tileTop: 51, tileBottom: 2, tileSide: 51, isSolidCollision: true, primaryColor: '#4a3319', secondaryColor: '#3d5c22', texturePattern: 'soil' },
  { id: 45, enumKey: 'MOSS_BLOCK', name: 'moss_block', category: 'Terrain', tileTop: 52, tileBottom: 52, tileSide: 52, isSolidCollision: true, primaryColor: '#476d24', secondaryColor: '#365319', texturePattern: 'moss' },
  { id: 46, enumKey: 'MOSS_CARPET', name: 'moss_carpet', category: 'Terrain', tileTop: 53, tileBottom: 2, tileSide: 53, isFlora: true, isSolidCollision: false, primaryColor: '#507828', secondaryColor: '#38581a', texturePattern: 'moss' },
  { id: 47, enumKey: 'MOSSY_SOIL', name: 'mossy_soil', category: 'Terrain', tileTop: 54, tileBottom: 2, tileSide: 54, isSolidCollision: true, primaryColor: '#483c26', secondaryColor: '#4f7226', texturePattern: 'soil' },
  { id: 48, enumKey: 'DRY_LEAF_LITTER', name: 'dry_leaf_litter', category: 'Terrain', tileTop: 55, tileBottom: 2, tileSide: 55, isSolidCollision: true, primaryColor: '#7a5229', secondaryColor: '#9c6b35', texturePattern: 'soil' },
  { id: 49, enumKey: 'WET_LEAF_LITTER', name: 'wet_leaf_litter', category: 'Terrain', tileTop: 56, tileBottom: 2, tileSide: 56, isSolidCollision: true, primaryColor: '#382214', secondaryColor: '#54341e', texturePattern: 'soil' },
  { id: 50, enumKey: 'PINE_NEEDLE_FLOOR', name: 'pine_needle_floor', category: 'Terrain', tileTop: 57, tileBottom: 2, tileSide: 57, isSolidCollision: true, primaryColor: '#593e22', secondaryColor: '#704f2c', texturePattern: 'soil' },
  { id: 51, enumKey: 'ORGANIC_SOIL', name: 'organic_soil', category: 'Terrain', tileTop: 58, tileBottom: 58, tileSide: 58, isSolidCollision: true, primaryColor: '#332014', secondaryColor: '#472d1c', texturePattern: 'soil' },
  { id: 52, enumKey: 'HUMUS_SOIL', name: 'humus_soil', category: 'Terrain', tileTop: 59, tileBottom: 59, tileSide: 59, isSolidCollision: true, primaryColor: '#2b1b11', secondaryColor: '#3d2617', texturePattern: 'soil' },
  { id: 53, enumKey: 'PEAT', name: 'peat', category: 'Terrain', tileTop: 60, tileBottom: 60, tileSide: 60, isSolidCollision: true, primaryColor: '#362419', secondaryColor: '#261911', texturePattern: 'soil' },
  { id: 54, enumKey: 'PEAT_SOIL', name: 'peat_soil', category: 'Terrain', tileTop: 61, tileBottom: 61, tileSide: 61, isSolidCollision: true, primaryColor: '#2e1f15', secondaryColor: '#3b281c', texturePattern: 'soil' },
  { id: 55, enumKey: 'ROOT_MAT', name: 'root_mat', category: 'Terrain', tileTop: 62, tileBottom: 2, tileSide: 62, isSolidCollision: true, primaryColor: '#5c4328', secondaryColor: '#7a5935', texturePattern: 'soil' },
  { id: 56, enumKey: 'EXPOSED_ROOTS', name: 'exposed_roots', category: 'Terrain', tileTop: 63, tileBottom: 63, tileSide: 63, isSolidCollision: true, primaryColor: '#63472b', secondaryColor: '#45311d', texturePattern: 'wood' },
  { id: 57, enumKey: 'GRASS_COVER', name: 'grass_cover', category: 'Terrain', tileTop: 64, tileBottom: 2, tileSide: 64, isSolidCollision: true, primaryColor: '#458528', secondaryColor: '#5c3d20', texturePattern: 'soil' },
  { id: 58, enumKey: 'DENSE_GRASS_COVER', name: 'dense_grass_cover', category: 'Terrain', tileTop: 65, tileBottom: 2, tileSide: 65, isSolidCollision: true, primaryColor: '#387320', secondaryColor: '#4f942f', texturePattern: 'soil' },
  { id: 59, enumKey: 'DRY_GRASS_COVER', name: 'dry_grass_cover', category: 'Terrain', tileTop: 66, tileBottom: 2, tileSide: 66, isSolidCollision: true, primaryColor: '#8a823c', secondaryColor: '#a19948', texturePattern: 'soil' },
  { id: 60, enumKey: 'SHORT_GRASS_COVER', name: 'short_grass_cover', category: 'Terrain', tileTop: 67, tileBottom: 2, tileSide: 67, isSolidCollision: true, primaryColor: '#51912a', secondaryColor: '#65ad36', texturePattern: 'soil' },
  { id: 61, enumKey: 'MEADOW_COVER', name: 'meadow_cover', category: 'Terrain', tileTop: 68, tileBottom: 2, tileSide: 68, isSolidCollision: true, primaryColor: '#489c28', secondaryColor: '#5cbd35', texturePattern: 'soil' },
  { id: 62, enumKey: 'PRAIRIE_GRASS_COVER', name: 'prairie_grass_cover', category: 'Terrain', tileTop: 69, tileBottom: 2, tileSide: 69, isSolidCollision: true, primaryColor: '#788c35', secondaryColor: '#91a842', texturePattern: 'soil' },
  { id: 63, enumKey: 'STEPPE_GRASS_COVER', name: 'steppe_grass_cover', category: 'Terrain', tileTop: 70, tileBottom: 2, tileSide: 70, isSolidCollision: true, primaryColor: '#8a8542', secondaryColor: '#736e34', texturePattern: 'soil' },
  { id: 64, enumKey: 'TUNDRA_GRASS_COVER', name: 'tundra_grass_cover', category: 'Terrain', tileTop: 71, tileBottom: 2, tileSide: 71, isSolidCollision: true, primaryColor: '#5c6943', secondaryColor: '#738254', texturePattern: 'soil' },
  { id: 65, enumKey: 'ALPINE_GRASS_COVER', name: 'alpine_grass_cover', category: 'Terrain', tileTop: 72, tileBottom: 2, tileSide: 72, isSolidCollision: true, primaryColor: '#4d693f', secondaryColor: '#638552', texturePattern: 'soil' },
  { id: 66, enumKey: 'DARK_SOIL', name: 'dark_soil', category: 'Terrain', tileTop: 73, tileBottom: 73, tileSide: 73, isSolidCollision: true, primaryColor: '#2b1d14', secondaryColor: '#3d2a1d', texturePattern: 'soil' },
  { id: 67, enumKey: 'RICH_SOIL', name: 'rich_soil', category: 'Terrain', tileTop: 74, tileBottom: 74, tileSide: 74, isSolidCollision: true, primaryColor: '#3d2516', secondaryColor: '#54331e', texturePattern: 'soil' },
  { id: 68, enumKey: 'FOREST_SOIL', name: 'forest_soil', category: 'Terrain', tileTop: 75, tileBottom: 75, tileSide: 75, isSolidCollision: true, primaryColor: '#452e1b', secondaryColor: '#593b23', texturePattern: 'soil' },
  { id: 69, enumKey: 'TROPICAL_SOIL', name: 'tropical_soil', category: 'Terrain', tileTop: 76, tileBottom: 76, tileSide: 76, isSolidCollision: true, primaryColor: '#823e21', secondaryColor: '#9e4e2b', texturePattern: 'soil' },
  { id: 70, enumKey: 'SAVANNA_SOIL', name: 'savanna_soil', category: 'Terrain', tileTop: 77, tileBottom: 77, tileSide: 77, isSolidCollision: true, primaryColor: '#8a5c31', secondaryColor: '#a6703d', texturePattern: 'soil' },
  { id: 71, enumKey: 'PRAIRIE_SOIL', name: 'prairie_soil', category: 'Terrain', tileTop: 78, tileBottom: 78, tileSide: 78, isSolidCollision: true, primaryColor: '#4f3c25', secondaryColor: '#664d30', texturePattern: 'soil' },
  { id: 72, enumKey: 'LOAM', name: 'loam', category: 'Terrain', tileTop: 79, tileBottom: 79, tileSide: 79, isSolidCollision: true, primaryColor: '#523a23', secondaryColor: '#694a2d', texturePattern: 'soil' },
  { id: 73, enumKey: 'SANDY_LOAM', name: 'sandy_loam', category: 'Terrain', tileTop: 80, tileBottom: 80, tileSide: 80, isSolidCollision: true, primaryColor: '#7a603a', secondaryColor: '#947548', texturePattern: 'soil' },
  { id: 74, enumKey: 'CLAY_LOAM', name: 'clay_loam', category: 'Terrain', tileTop: 81, tileBottom: 81, tileSide: 81, isSolidCollision: true, primaryColor: '#6e472a', secondaryColor: '#875835', texturePattern: 'soil' },
  { id: 75, enumKey: 'SILTY_SOIL', name: 'silty_soil', category: 'Terrain', tileTop: 82, tileBottom: 82, tileSide: 82, isSolidCollision: true, primaryColor: '#5e4836', secondaryColor: '#735843', texturePattern: 'soil' },
  { id: 76, enumKey: 'ROCKY_SOIL', name: 'rocky_soil', category: 'Terrain', tileTop: 83, tileBottom: 83, tileSide: 83, isSolidCollision: true, primaryColor: '#54473d', secondaryColor: '#75685d', texturePattern: 'stone' },
  { id: 77, enumKey: 'GRAVEL_SOIL', name: 'gravel_soil', category: 'Terrain', tileTop: 84, tileBottom: 84, tileSide: 84, isSolidCollision: true, primaryColor: '#61574d', secondaryColor: '#786d63', texturePattern: 'gravel' },
  { id: 78, enumKey: 'DRY_SOIL', name: 'dry_soil', category: 'Terrain', tileTop: 85, tileBottom: 85, tileSide: 85, isSolidCollision: true, primaryColor: '#80684d', secondaryColor: '#967b5c', texturePattern: 'soil' },
  { id: 79, enumKey: 'CRACKED_SOIL', name: 'cracked_soil', category: 'Terrain', tileTop: 86, tileBottom: 86, tileSide: 86, isSolidCollision: true, primaryColor: '#7d6144', secondaryColor: '#54402b', texturePattern: 'soil' },
  { id: 80, enumKey: 'SALINE_SOIL', name: 'saline_soil', category: 'Terrain', tileTop: 87, tileBottom: 87, tileSide: 87, isSolidCollision: true, primaryColor: '#9e9282', secondaryColor: '#d6cdbe', texturePattern: 'soil' },
  { id: 81, enumKey: 'VOLCANIC_SOIL', name: 'volcanic_soil', category: 'Terrain', tileTop: 88, tileBottom: 88, tileSide: 88, isSolidCollision: true, primaryColor: '#2b2623', secondaryColor: '#3d3733', texturePattern: 'soil' },
  { id: 82, enumKey: 'ASH_SOIL', name: 'ash_soil', category: 'Terrain', tileTop: 89, tileBottom: 89, tileSide: 89, isSolidCollision: true, primaryColor: '#4f4a47', secondaryColor: '#69635e', texturePattern: 'soil' },
  { id: 83, enumKey: 'PERMAFROST', name: 'permafrost', category: 'Terrain', tileTop: 90, tileBottom: 90, tileSide: 90, isSolidCollision: true, primaryColor: '#4f5559', secondaryColor: '#758087', texturePattern: 'stone' },
  { id: 84, enumKey: 'FROZEN_SOIL', name: 'frozen_soil', category: 'Terrain', tileTop: 91, tileBottom: 91, tileSide: 91, isSolidCollision: true, primaryColor: '#534e4f', secondaryColor: '#777b82', texturePattern: 'soil' },
  { id: 85, enumKey: 'TUNDRA_SOIL', name: 'tundra_soil', category: 'Terrain', tileTop: 92, tileBottom: 92, tileSide: 92, isSolidCollision: true, primaryColor: '#474338', secondaryColor: '#5e5a4d', texturePattern: 'soil' },
  { id: 86, enumKey: 'ALPINE_SOIL', name: 'alpine_soil', category: 'Terrain', tileTop: 93, tileBottom: 93, tileSide: 93, isSolidCollision: true, primaryColor: '#4d4b47', secondaryColor: '#63615b', texturePattern: 'soil' },

  // Rocks & Minerals
  { id: 87, enumKey: 'BASALT', name: 'basalt', category: 'Stone', tileTop: 94, tileBottom: 94, tileSide: 95, isSolidCollision: true, primaryColor: '#282b30', secondaryColor: '#3a3f47', texturePattern: 'stone' },
  { id: 88, enumKey: 'RHYOLITE', name: 'rhyolite', category: 'Stone', tileTop: 96, tileBottom: 96, tileSide: 96, isSolidCollision: true, primaryColor: '#8a7267', secondaryColor: '#a68c80', texturePattern: 'stone' },
  { id: 89, enumKey: 'LIMESTONE', name: 'limestone', category: 'Stone', tileTop: 97, tileBottom: 97, tileSide: 97, isSolidCollision: true, primaryColor: '#b8b39a', secondaryColor: '#d1cbb0', texturePattern: 'stone' },
  { id: 90, enumKey: 'CHALK', name: 'chalk', category: 'Stone', tileTop: 98, tileBottom: 98, tileSide: 98, isSolidCollision: true, primaryColor: '#e0ded7', secondaryColor: '#f2f0ea', texturePattern: 'stone' },
  { id: 91, enumKey: 'SHALE', name: 'shale', category: 'Stone', tileTop: 99, tileBottom: 99, tileSide: 99, isSolidCollision: true, primaryColor: '#45494d', secondaryColor: '#5c6166', texturePattern: 'stone' },
  { id: 92, enumKey: 'SLATE', name: 'slate', category: 'Stone', tileTop: 100, tileBottom: 100, tileSide: 100, isSolidCollision: true, primaryColor: '#363c42', secondaryColor: '#4a535c', texturePattern: 'stone' },
  { id: 93, enumKey: 'QUARTZITE', name: 'quartzite', category: 'Stone', tileTop: 101, tileBottom: 101, tileSide: 101, isSolidCollision: true, primaryColor: '#b3a8a4', secondaryColor: '#cfc4bf', texturePattern: 'stone' },
  { id: 94, enumKey: 'MARBLE', name: 'marble', category: 'Stone', tileTop: 102, tileBottom: 102, tileSide: 102, isSolidCollision: true, primaryColor: '#d6d5d2', secondaryColor: '#eae9e6', texturePattern: 'stone' },
  { id: 95, enumKey: 'SCHIST', name: 'schist', category: 'Stone', tileTop: 103, tileBottom: 103, tileSide: 103, isSolidCollision: true, primaryColor: '#525954', secondaryColor: '#6d756f', texturePattern: 'stone' },
  { id: 96, enumKey: 'GNEISS', name: 'gneiss', category: 'Stone', tileTop: 104, tileBottom: 104, tileSide: 104, isSolidCollision: true, primaryColor: '#66615b', secondaryColor: '#878179', texturePattern: 'stone' },
  { id: 97, enumKey: 'CONGLOMERATE', name: 'conglomerate', category: 'Stone', tileTop: 105, tileBottom: 105, tileSide: 105, isSolidCollision: true, primaryColor: '#6e5e4f', secondaryColor: '#8a7765', texturePattern: 'stone' },
  { id: 98, enumKey: 'BRECCIA', name: 'breccia', category: 'Stone', tileTop: 106, tileBottom: 106, tileSide: 106, isSolidCollision: true, primaryColor: '#5c4e47', secondaryColor: '#78685f', texturePattern: 'stone' },
  { id: 99, enumKey: 'VOLCANIC_ROCK', name: 'volcanic_rock', category: 'Stone', tileTop: 107, tileBottom: 107, tileSide: 107, isSolidCollision: true, primaryColor: '#2b2729', secondaryColor: '#423c3f', texturePattern: 'stone' },
  { id: 100, enumKey: 'PUMICE', name: 'pumice', category: 'Stone', tileTop: 108, tileBottom: 108, tileSide: 108, isSolidCollision: true, primaryColor: '#8c857b', secondaryColor: '#ada59a', texturePattern: 'stone' },
  { id: 101, enumKey: 'OBSIDIAN_NATURAL', name: 'obsidiana_infernal', category: 'Stone', tileTop: 109, tileBottom: 109, tileSide: 109, isSolidCollision: true, primaryColor: '#040814', secondaryColor: '#091229', texturePattern: 'stone' },
  { id: 102, enumKey: 'ROCK_DEBRIS', name: 'rock_debris', category: 'Stone', tileTop: 110, tileBottom: 110, tileSide: 110, isFlora: true, isSolidCollision: false, primaryColor: '#636361', secondaryColor: '#80807c', texturePattern: 'stone' },
  { id: 103, enumKey: 'SCREE', name: 'scree', category: 'Stone', tileTop: 111, tileBottom: 111, tileSide: 111, isFlora: true, isSolidCollision: false, primaryColor: '#5e5a54', secondaryColor: '#7a756e', texturePattern: 'gravel' },
  { id: 104, enumKey: 'TALUS', name: 'talus', category: 'Stone', tileTop: 112, tileBottom: 112, tileSide: 112, isFlora: true, isSolidCollision: false, primaryColor: '#54504a', secondaryColor: '#706b63', texturePattern: 'stone' },
  { id: 105, enumKey: 'LOOSE_ROCK', name: 'loose_rock', category: 'Stone', tileTop: 113, tileBottom: 113, tileSide: 113, isFlora: true, isSolidCollision: false, primaryColor: '#6b665f', secondaryColor: '#878178', texturePattern: 'stone' },
  { id: 106, enumKey: 'EXPOSED_BEDROCK', name: 'exposed_bedrock', category: 'Stone', tileTop: 114, tileBottom: 114, tileSide: 114, isSolidCollision: true, primaryColor: '#1a1b1f', secondaryColor: '#2e3036', texturePattern: 'stone' },
  { id: 107, enumKey: 'FINE_GRAVEL', name: 'fine_gravel', category: 'Terrain', tileTop: 115, tileBottom: 115, tileSide: 115, isSolidCollision: true, primaryColor: '#736d65', secondaryColor: '#8f877e', texturePattern: 'gravel' },
  { id: 108, enumKey: 'COARSE_GRAVEL', name: 'coarse_gravel', category: 'Terrain', tileTop: 116, tileBottom: 116, tileSide: 116, isSolidCollision: true, primaryColor: '#615b53', secondaryColor: '#7a7369', texturePattern: 'gravel' },
  { id: 109, enumKey: 'RIVER_GRAVEL', name: 'river_gravel', category: 'Terrain', tileTop: 117, tileBottom: 117, tileSide: 117, isSolidCollision: true, primaryColor: '#5c6366', secondaryColor: '#788287', texturePattern: 'gravel' },
  { id: 110, enumKey: 'RIVER_STONE', name: 'river_stone', category: 'Stone', tileTop: 118, tileBottom: 118, tileSide: 118, isSolidCollision: true, primaryColor: '#4f595c', secondaryColor: '#6a767a', texturePattern: 'stone' },
  { id: 111, enumKey: 'BEACH_GRAVEL', name: 'beach_gravel', category: 'Terrain', tileTop: 119, tileBottom: 119, tileSide: 119, isSolidCollision: true, primaryColor: '#8a8374', secondaryColor: '#a89f8d', texturePattern: 'gravel' },
  { id: 112, enumKey: 'PEBBLES', name: 'pebbles', category: 'Terrain', tileTop: 120, tileBottom: 120, tileSide: 120, isFlora: true, isSolidCollision: false, primaryColor: '#75726d', secondaryColor: '#94908a', texturePattern: 'gravel' },
  { id: 113, enumKey: 'SEDIMENT', name: 'sediment', category: 'Terrain', tileTop: 121, tileBottom: 121, tileSide: 121, isSolidCollision: true, primaryColor: '#6e5f4d', secondaryColor: '#8c7a64', texturePattern: 'soil' },
  { id: 114, enumKey: 'ALLUVIAL_SEDIMENT', name: 'alluvial_sediment', category: 'Terrain', tileTop: 122, tileBottom: 122, tileSide: 122, isSolidCollision: true, primaryColor: '#786852', secondaryColor: '#968369', texturePattern: 'soil' },
  { id: 115, enumKey: 'FINE_SAND', name: 'fine_sand', category: 'Terrain', tileTop: 123, tileBottom: 123, tileSide: 123, isSolidCollision: true, primaryColor: '#d6c496', secondaryColor: '#ebdcaf', texturePattern: 'sand' },
  { id: 116, enumKey: 'COARSE_SAND', name: 'coarse_sand', category: 'Terrain', tileTop: 124, tileBottom: 124, tileSide: 124, isSolidCollision: true, primaryColor: '#c7b07f', secondaryColor: '#dec795', texturePattern: 'sand' },
  { id: 117, enumKey: 'WHITE_SAND', name: 'white_sand', category: 'Terrain', tileTop: 125, tileBottom: 125, tileSide: 125, isSolidCollision: true, primaryColor: '#e8e6dc', secondaryColor: '#faf8f0', texturePattern: 'sand' },
  { id: 118, enumKey: 'PALE_SAND', name: 'pale_sand', category: 'Terrain', tileTop: 126, tileBottom: 126, tileSide: 126, isSolidCollision: true, primaryColor: '#d4cca9', secondaryColor: '#ebe3be', texturePattern: 'sand' },
  { id: 119, enumKey: 'GOLDEN_SAND', name: 'golden_sand', category: 'Terrain', tileTop: 127, tileBottom: 127, tileSide: 127, isSolidCollision: true, primaryColor: '#d9a84e', secondaryColor: '#f2c063', texturePattern: 'sand' },
  { id: 120, enumKey: 'ORANGE_SAND', name: 'orange_sand', category: 'Terrain', tileTop: 128, tileBottom: 128, tileSide: 128, isSolidCollision: true, primaryColor: '#c97736', secondaryColor: '#e08f4c', texturePattern: 'sand' },
  { id: 121, enumKey: 'RED_DUNE_SAND', name: 'red_dune_sand', category: 'Terrain', tileTop: 129, tileBottom: 129, tileSide: 129, isSolidCollision: true, primaryColor: '#b84e2a', secondaryColor: '#d16238', texturePattern: 'sand' },
  { id: 122, enumKey: 'DARK_SAND', name: 'dark_sand', category: 'Terrain', tileTop: 130, tileBottom: 130, tileSide: 130, isSolidCollision: true, primaryColor: '#383533', secondaryColor: '#4f4a47', texturePattern: 'sand' },
  { id: 123, enumKey: 'VOLCANIC_SAND', name: 'volcanic_sand', category: 'Terrain', tileTop: 131, tileBottom: 131, tileSide: 131, isSolidCollision: true, primaryColor: '#242121', secondaryColor: '#3b3636', texturePattern: 'sand' },
  { id: 124, enumKey: 'COASTAL_SAND', name: 'coastal_sand', category: 'Terrain', tileTop: 132, tileBottom: 132, tileSide: 132, isSolidCollision: true, primaryColor: '#cfbf93', secondaryColor: '#e3d4aa', texturePattern: 'sand' },
  { id: 125, enumKey: 'DUNE_SAND', name: 'dune_sand', category: 'Terrain', tileTop: 133, tileBottom: 133, tileSide: 133, isSolidCollision: true, primaryColor: '#d4b36e', secondaryColor: '#e8c984', texturePattern: 'sand' },
  { id: 126, enumKey: 'COMPACTED_DUNE_SAND', name: 'compacted_dune_sand', category: 'Terrain', tileTop: 134, tileBottom: 134, tileSide: 134, isSolidCollision: true, primaryColor: '#ba9a57', secondaryColor: '#d1ae69', texturePattern: 'sand' },
  { id: 127, enumKey: 'WINDBLOWN_SAND', name: 'windblown_sand', category: 'Terrain', tileTop: 135, tileBottom: 135, tileSide: 135, isSolidCollision: true, primaryColor: '#dbc488', secondaryColor: '#ebd79b', texturePattern: 'sand' },
  { id: 128, enumKey: 'DESERT_GRAVEL', name: 'desert_gravel', category: 'Terrain', tileTop: 136, tileBottom: 136, tileSide: 136, isSolidCollision: true, primaryColor: '#967d5b', secondaryColor: '#b0946d', texturePattern: 'gravel' },
  { id: 129, enumKey: 'DESERT_PAVEMENT', name: 'desert_pavement', category: 'Terrain', tileTop: 137, tileBottom: 137, tileSide: 137, isSolidCollision: true, primaryColor: '#785b42', secondaryColor: '#947253', texturePattern: 'stone' },
  { id: 130, enumKey: 'DRY_CRACKED_GROUND', name: 'dry_cracked_ground', category: 'Terrain', tileTop: 138, tileBottom: 138, tileSide: 138, isSolidCollision: true, primaryColor: '#a17f5a', secondaryColor: '#73573a', texturePattern: 'soil' },
  { id: 131, enumKey: 'SALT_CRUST', name: 'salt_crust', category: 'Terrain', tileTop: 139, tileBottom: 139, tileSide: 139, isSolidCollision: true, primaryColor: '#e0ded7', secondaryColor: '#faf9f5', texturePattern: 'stone' },
  { id: 132, enumKey: 'SALT_FLAT', name: 'salt_flat', category: 'Terrain', tileTop: 140, tileBottom: 140, tileSide: 140, isSolidCollision: true, primaryColor: '#c9c7be', secondaryColor: '#e8e6de', texturePattern: 'stone' },
  { id: 133, enumKey: 'DESERT_ROCK', name: 'desert_rock', category: 'Stone', tileTop: 141, tileBottom: 141, tileSide: 141, isSolidCollision: true, primaryColor: '#945c36', secondaryColor: '#b06f43', texturePattern: 'stone' },
  { id: 134, enumKey: 'DESERT_CLAY', name: 'desert_clay', category: 'Terrain', tileTop: 142, tileBottom: 142, tileSide: 142, isSolidCollision: true, primaryColor: '#a8603b', secondaryColor: '#bf7349', texturePattern: 'soil' },
  { id: 135, enumKey: 'SHALLOW_MUD', name: 'shallow_mud', category: 'Terrain', tileTop: 143, tileBottom: 143, tileSide: 143, isSolidCollision: true, primaryColor: '#453528', secondaryColor: '#5c4737', texturePattern: 'soil' },
  { id: 136, enumKey: 'DEEP_MUD', name: 'deep_mud', category: 'Terrain', tileTop: 144, tileBottom: 144, tileSide: 144, isSolidCollision: true, primaryColor: '#30241b', secondaryColor: '#423326', texturePattern: 'soil' },
  { id: 137, enumKey: 'WET_SOIL', name: 'wet_soil', category: 'Terrain', tileTop: 145, tileBottom: 145, tileSide: 145, isSolidCollision: true, primaryColor: '#382619', secondaryColor: '#4a3321', texturePattern: 'soil' },
  { id: 138, enumKey: 'MARSH_SOIL', name: 'marsh_soil', category: 'Terrain', tileTop: 146, tileBottom: 146, tileSide: 146, isSolidCollision: true, primaryColor: '#332b1f', secondaryColor: '#473d2c', texturePattern: 'soil' },
  { id: 139, enumKey: 'SWAMP_SOIL', name: 'swamp_soil', category: 'Terrain', tileTop: 147, tileBottom: 147, tileSide: 147, isSolidCollision: true, primaryColor: '#2b291d', secondaryColor: '#3b3829', texturePattern: 'soil' },
  { id: 140, enumKey: 'PEAT_MOSS', name: 'peat_moss', category: 'Terrain', tileTop: 148, tileBottom: 148, tileSide: 148, isSolidCollision: true, primaryColor: '#4d5727', secondaryColor: '#383e1c', texturePattern: 'moss' },
  { id: 141, enumKey: 'SATURATED_SOIL', name: 'saturated_soil', category: 'Terrain', tileTop: 149, tileBottom: 149, tileSide: 149, isSolidCollision: true, primaryColor: '#2b231c', secondaryColor: '#3b3127', texturePattern: 'soil' },
  { id: 142, enumKey: 'WET_GRASS', name: 'wet_grass', category: 'Foliage', tileTop: 150, tileBottom: 150, tileSide: 150, isFlora: true, isSolidCollision: false, primaryColor: '#35752b', secondaryColor: '#4a9c3d', texturePattern: 'flora' },
  { id: 143, enumKey: 'MARSH_GRASS', name: 'marsh_grass', category: 'Foliage', tileTop: 151, tileBottom: 151, tileSide: 151, isFlora: true, isSolidCollision: false, primaryColor: '#4f7332', secondaryColor: '#6d9c47', texturePattern: 'flora' },
  { id: 144, enumKey: 'SWAMP_GRASS', name: 'swamp_grass', category: 'Foliage', tileTop: 152, tileBottom: 152, tileSide: 152, isFlora: true, isSolidCollision: false, primaryColor: '#3d5c2c', secondaryColor: '#537d3c', texturePattern: 'flora' },
  { id: 145, enumKey: 'REEDS', name: 'reeds', category: 'Foliage', tileTop: 153, tileBottom: 153, tileSide: 153, isFlora: true, isSolidCollision: false, primaryColor: '#658a36', secondaryColor: '#87b54a', texturePattern: 'flora' },
  { id: 146, enumKey: 'CATTAILS', name: 'cattails', category: 'Foliage', tileTop: 154, tileBottom: 154, tileSide: 154, isFlora: true, isSolidCollision: false, primaryColor: '#4a331c', secondaryColor: '#54752c', texturePattern: 'flora' },
  { id: 147, enumKey: 'WATERLOGGED_ROOTS', name: 'waterlogged_roots', category: 'Terrain', tileTop: 155, tileBottom: 155, tileSide: 155, isSolidCollision: true, primaryColor: '#382a1d', secondaryColor: '#251b13', texturePattern: 'wood' },
  { id: 148, enumKey: 'WET_LEAVES', name: 'wet_leaves', category: 'Foliage', tileTop: 156, tileBottom: 156, tileSide: 156, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#224a1f', secondaryColor: '#32662e', texturePattern: 'leaves' },
  { id: 149, enumKey: 'MANGROVE_MUD', name: 'mangrove_mud', category: 'Terrain', tileTop: 157, tileBottom: 157, tileSide: 157, isSolidCollision: true, primaryColor: '#302620', secondaryColor: '#42352c', texturePattern: 'soil' },
  { id: 150, enumKey: 'RIVER_SILT', name: 'river_silt', category: 'Terrain', tileTop: 158, tileBottom: 158, tileSide: 158, isSolidCollision: true, primaryColor: '#57483b', secondaryColor: '#6e5c4c', texturePattern: 'soil' },
  { id: 151, enumKey: 'FLOODPLAIN_SILT', name: 'floodplain_silt', category: 'Terrain', tileTop: 159, tileBottom: 159, tileSide: 159, isSolidCollision: true, primaryColor: '#524335', secondaryColor: '#695745', texturePattern: 'soil' },
  { id: 152, enumKey: 'MUDDY_SHORE', name: 'muddy_shore', category: 'Terrain', tileTop: 160, tileBottom: 160, tileSide: 160, isSolidCollision: true, primaryColor: '#4a3b2f', secondaryColor: '#614d3d', texturePattern: 'soil' },
  { id: 153, enumKey: 'MUDDY_BANK', name: 'muddy_bank', category: 'Terrain', tileTop: 161, tileBottom: 161, tileSide: 161, isSolidCollision: true, primaryColor: '#403227', secondaryColor: '#544234', texturePattern: 'soil' },
  { id: 154, enumKey: 'WET_SAND', name: 'wet_sand', category: 'Terrain', tileTop: 162, tileBottom: 162, tileSide: 162, isSolidCollision: true, primaryColor: '#a69268', secondaryColor: '#bdab7f', texturePattern: 'sand' },
  { id: 155, enumKey: 'RIVER_BANK', name: 'river_bank', category: 'Terrain', tileTop: 163, tileBottom: 163, tileSide: 163, isSolidCollision: true, primaryColor: '#665744', secondaryColor: '#7d6c54', texturePattern: 'soil' },
  { id: 156, enumKey: 'LAKE_SHORE', name: 'lake_shore', category: 'Terrain', tileTop: 164, tileBottom: 164, tileSide: 164, isSolidCollision: true, primaryColor: '#8a7c64', secondaryColor: '#a3947b', texturePattern: 'soil' },
  { id: 157, enumKey: 'FLOODPLAIN_SOIL', name: 'floodplain_soil', category: 'Terrain', tileTop: 165, tileBottom: 165, tileSide: 165, isSolidCollision: true, primaryColor: '#423528', secondaryColor: '#574636', texturePattern: 'soil' },
  { id: 158, enumKey: 'MOSS', name: 'moss', category: 'Foliage', tileTop: 166, tileBottom: 166, tileSide: 166, isFlora: true, isSolidCollision: false, primaryColor: '#487022', secondaryColor: '#5f912e', texturePattern: 'moss' },
  { id: 159, enumKey: 'THICK_MOSS', name: 'thick_moss', category: 'Foliage', tileTop: 167, tileBottom: 167, tileSide: 167, isFlora: true, isSolidCollision: false, primaryColor: '#365917', secondaryColor: '#4b7a21', texturePattern: 'moss' },
  { id: 160, enumKey: 'HANGING_MOSS', name: 'hanging_moss', category: 'Foliage', tileTop: 168, tileBottom: 168, tileSide: 168, isFlora: true, isSolidCollision: false, primaryColor: '#4a6b29', secondaryColor: '#628a38', texturePattern: 'flora' },
  { id: 161, enumKey: 'MOSSY_STONE', name: 'mossy_stone', category: 'Stone', tileTop: 169, tileBottom: 169, tileSide: 169, isSolidCollision: true, primaryColor: '#525954', secondaryColor: '#43692b', texturePattern: 'stone' },
  { id: 162, enumKey: 'MOSSY_LOG', name: 'mossy_log', category: 'Wood', tileTop: 170, tileBottom: 170, tileSide: 171, isSolidCollision: true, primaryColor: '#524330', secondaryColor: '#446e28', texturePattern: 'log_bark' },
  { id: 163, enumKey: 'GREEN_LICHEN', name: 'green_lichen', category: 'Foliage', tileTop: 172, tileBottom: 172, tileSide: 172, isFlora: true, isSolidCollision: false, primaryColor: '#5e854d', secondaryColor: '#7aa867', texturePattern: 'flora' },
  { id: 164, enumKey: 'PALE_LICHEN', name: 'pale_lichen', category: 'Foliage', tileTop: 173, tileBottom: 173, tileSide: 173, isFlora: true, isSolidCollision: false, primaryColor: '#96a690', secondaryColor: '#bdc7b7', texturePattern: 'flora' },
  { id: 165, enumKey: 'ORANGE_LICHEN', name: 'orange_lichen', category: 'Foliage', tileTop: 174, tileBottom: 174, tileSide: 174, isFlora: true, isSolidCollision: false, primaryColor: '#b86323', secondaryColor: '#de7d33', texturePattern: 'flora' },
  { id: 166, enumKey: 'ROCK_LICHEN', name: 'rock_lichen', category: 'Foliage', tileTop: 175, tileBottom: 175, tileSide: 175, isFlora: true, isSolidCollision: false, primaryColor: '#6f8270', secondaryColor: '#8a9e8b', texturePattern: 'flora' },
  { id: 167, enumKey: 'TREE_LICHEN', name: 'tree_lichen', category: 'Foliage', tileTop: 176, tileBottom: 176, tileSide: 176, isFlora: true, isSolidCollision: false, primaryColor: '#78946e', secondaryColor: '#96b58c', texturePattern: 'flora' },
  { id: 168, enumKey: 'BARK_MOSS', name: 'bark_moss', category: 'Foliage', tileTop: 177, tileBottom: 177, tileSide: 177, isFlora: true, isSolidCollision: false, primaryColor: '#47692b', secondaryColor: '#5e873c', texturePattern: 'flora' },
  { id: 169, enumKey: 'FOREST_FUNGUS', name: 'forest_fungus', category: 'Foliage', tileTop: 178, tileBottom: 178, tileSide: 178, isFlora: true, isSolidCollision: false, primaryColor: '#943825', secondaryColor: '#d65136', texturePattern: 'flora' },
  { id: 170, enumKey: 'SMALL_FUNGUS', name: 'small_fungus', category: 'Foliage', tileTop: 179, tileBottom: 179, tileSide: 179, isFlora: true, isSolidCollision: false, primaryColor: '#8f4f2c', secondaryColor: '#b5683e', texturePattern: 'flora' },
  { id: 171, enumKey: 'LARGE_FUNGUS', name: 'large_fungus', category: 'Foliage', tileTop: 180, tileBottom: 180, tileSide: 180, isFlora: true, isSolidCollision: false, primaryColor: '#a13325', secondaryColor: '#cf4432', texturePattern: 'flora' },
  { id: 172, enumKey: 'MUSHROOM_CLUSTER', name: 'mushroom_cluster', category: 'Foliage', tileTop: 181, tileBottom: 181, tileSide: 181, isFlora: true, isSolidCollision: false, primaryColor: '#995633', secondaryColor: '#e0e0d5', texturePattern: 'flora' },
  { id: 173, enumKey: 'MEADOW_GRASS', name: 'meadow_grass', category: 'Foliage', tileTop: 182, tileBottom: 182, tileSide: 182, isFlora: true, isSolidCollision: false, primaryColor: '#4fa832', secondaryColor: '#6acc45', texturePattern: 'flora' },
  { id: 174, enumKey: 'PRAIRIE_GRASS', name: 'prairie_grass', category: 'Foliage', tileTop: 183, tileBottom: 183, tileSide: 183, isFlora: true, isSolidCollision: false, primaryColor: '#879e3c', secondaryColor: '#a9c44f', texturePattern: 'flora' },
  { id: 175, enumKey: 'SAVANNA_GRASS', name: 'savanna_grass', category: 'Foliage', tileTop: 184, tileBottom: 184, tileSide: 184, isFlora: true, isSolidCollision: false, primaryColor: '#9c9443', secondaryColor: '#bfb556', texturePattern: 'flora' },
  { id: 176, enumKey: 'DRY_GRASS', name: 'dry_grass', category: 'Foliage', tileTop: 185, tileBottom: 185, tileSide: 185, isFlora: true, isSolidCollision: false, primaryColor: '#9c8c48', secondaryColor: '#bdab5b', texturePattern: 'flora' },
  { id: 177, enumKey: 'YELLOW_GRASS', name: 'yellow_grass', category: 'Foliage', tileTop: 186, tileBottom: 186, tileSide: 186, isFlora: true, isSolidCollision: false, primaryColor: '#b8a639', secondaryColor: '#d6c249', texturePattern: 'flora' },
  { id: 178, enumKey: 'COARSE_GRASS', name: 'coarse_grass', category: 'Foliage', tileTop: 187, tileBottom: 187, tileSide: 187, isFlora: true, isSolidCollision: false, primaryColor: '#4f7535', secondaryColor: '#679647', texturePattern: 'flora' },
  { id: 179, enumKey: 'DENSE_GRASS', name: 'dense_grass', category: 'Foliage', tileTop: 188, tileBottom: 188, tileSide: 188, isFlora: true, isSolidCollision: false, primaryColor: '#368026', secondaryColor: '#48a834', texturePattern: 'flora' },
  { id: 180, enumKey: 'FINE_GRASS', name: 'fine_grass', category: 'Foliage', tileTop: 189, tileBottom: 189, tileSide: 189, isFlora: true, isSolidCollision: false, primaryColor: '#5cb83d', secondaryColor: '#77db53', texturePattern: 'flora' },
  { id: 181, enumKey: 'STEPPE_GRASS', name: 'steppe_grass', category: 'Foliage', tileTop: 190, tileBottom: 190, tileSide: 190, isFlora: true, isSolidCollision: false, primaryColor: '#7a7a3b', secondaryColor: '#99994c', texturePattern: 'flora' },
  { id: 182, enumKey: 'ALPINE_GRASS', name: 'alpine_grass', category: 'Foliage', tileTop: 191, tileBottom: 191, tileSide: 191, isFlora: true, isSolidCollision: false, primaryColor: '#4d693f', secondaryColor: '#638552', texturePattern: 'flora' },
  { id: 183, enumKey: 'TUNDRA_GRASS', name: 'tundra_grass', category: 'Foliage', tileTop: 192, tileBottom: 192, tileSide: 192, isFlora: true, isSolidCollision: false, primaryColor: '#5c6948', secondaryColor: '#788760', texturePattern: 'flora' },
  { id: 184, enumKey: 'WILDFLOWER', name: 'wildflower', category: 'Foliage', tileTop: 193, tileBottom: 193, tileSide: 193, isFlora: true, isSolidCollision: false, primaryColor: '#3b85ff', secondaryColor: '#ffea3b', texturePattern: 'flora' },
  { id: 185, enumKey: 'MEADOW_FLOWER', name: 'meadow_flower', category: 'Foliage', tileTop: 194, tileBottom: 194, tileSide: 194, isFlora: true, isSolidCollision: false, primaryColor: '#f0436d', secondaryColor: '#ffffff', texturePattern: 'flora' },
  { id: 186, enumKey: 'FOREST_FLOWER', name: 'forest_flower', category: 'Foliage', tileTop: 195, tileBottom: 195, tileSide: 195, isFlora: true, isSolidCollision: false, primaryColor: '#984ff0', secondaryColor: '#ffffff', texturePattern: 'flora' },
  { id: 187, enumKey: 'TROPICAL_FLOWER', name: 'tropical_flower', category: 'Foliage', tileTop: 196, tileBottom: 196, tileSide: 196, isFlora: true, isSolidCollision: false, primaryColor: '#ff2e58', secondaryColor: '#ff9436', texturePattern: 'flora' },
  { id: 188, enumKey: 'ALPINE_FLOWER', name: 'alpine_flower', category: 'Foliage', tileTop: 197, tileBottom: 197, tileSide: 197, isFlora: true, isSolidCollision: false, primaryColor: '#4f85ff', secondaryColor: '#ffffff', texturePattern: 'flora' },
  { id: 189, enumKey: 'TUNDRA_FLOWER', name: 'tundra_flower', category: 'Foliage', tileTop: 198, tileBottom: 198, tileSide: 198, isFlora: true, isSolidCollision: false, primaryColor: '#e8dc3a', secondaryColor: '#f7f4c3', texturePattern: 'flora' },
  { id: 190, enumKey: 'DESERT_FLOWER', name: 'desert_flower', category: 'Foliage', tileTop: 199, tileBottom: 199, tileSide: 199, isFlora: true, isSolidCollision: false, primaryColor: '#f28327', secondaryColor: '#ffd147', texturePattern: 'flora' },
  { id: 191, enumKey: 'PRAIRIE_FLOWER', name: 'prairie_flower', category: 'Foliage', tileTop: 200, tileBottom: 200, tileSide: 200, isFlora: true, isSolidCollision: false, primaryColor: '#bf34c4', secondaryColor: '#f2eb35', texturePattern: 'flora' },
  { id: 192, enumKey: 'SMALL_FLOWER', name: 'small_flower', category: 'Foliage', tileTop: 201, tileBottom: 201, tileSide: 201, isFlora: true, isSolidCollision: false, primaryColor: '#e04169', secondaryColor: '#3ba336', texturePattern: 'flora' },
  { id: 193, enumKey: 'FLOWER_PATCH', name: 'flower_patch', category: 'Foliage', tileTop: 202, tileBottom: 202, tileSide: 202, isFlora: true, isSolidCollision: false, primaryColor: '#ff4f81', secondaryColor: '#54bf37', texturePattern: 'flora' },
  { id: 194, enumKey: 'DENSE_FLOWER_PATCH', name: 'dense_flower_patch', category: 'Foliage', tileTop: 203, tileBottom: 203, tileSide: 203, isFlora: true, isSolidCollision: false, primaryColor: '#d633ff', secondaryColor: '#ffda33', texturePattern: 'flora' },
  { id: 195, enumKey: 'CLOVER', name: 'clover', category: 'Foliage', tileTop: 204, tileBottom: 204, tileSide: 204, isFlora: true, isSolidCollision: false, primaryColor: '#4bb837', secondaryColor: '#6cd658', texturePattern: 'flora' },
  { id: 196, enumKey: 'GROUND_FERN', name: 'ground_fern', category: 'Foliage', tileTop: 205, tileBottom: 205, tileSide: 205, isFlora: true, isSolidCollision: false, primaryColor: '#3a8726', secondaryColor: '#4ea834', texturePattern: 'flora' },
  { id: 197, enumKey: 'HORSETAIL', name: 'horsetail', category: 'Foliage', tileTop: 206, tileBottom: 206, tileSide: 206, isFlora: true, isSolidCollision: false, primaryColor: '#45732b', secondaryColor: '#5c963c', texturePattern: 'flora' },
  { id: 198, enumKey: 'WILD_HERB', name: 'wild_herb', category: 'Foliage', tileTop: 207, tileBottom: 207, tileSide: 207, isFlora: true, isSolidCollision: false, primaryColor: '#548737', secondaryColor: '#73b04e', texturePattern: 'flora' },
  { id: 199, enumKey: 'FLOWER_MEADOW', name: 'flower_meadow', category: 'Foliage', tileTop: 208, tileBottom: 208, tileSide: 208, isFlora: true, isSolidCollision: false, primaryColor: '#f74872', secondaryColor: '#ffd747', texturePattern: 'flora' },
  { id: 200, enumKey: 'FERN_PATCH', name: 'fern_patch', category: 'Foliage', tileTop: 209, tileBottom: 209, tileSide: 209, isFlora: true, isSolidCollision: false, primaryColor: '#367825', secondaryColor: '#4c9e36', texturePattern: 'flora' },
  { id: 201, enumKey: 'HERB_PATCH', name: 'herb_patch', category: 'Foliage', tileTop: 210, tileBottom: 210, tileSide: 210, isFlora: true, isSolidCollision: false, primaryColor: '#4b7d34', secondaryColor: '#6aa34c', texturePattern: 'flora' },
  { id: 202, enumKey: 'FOREST_UNDERSTORY', name: 'forest_understory', category: 'Foliage', tileTop: 211, tileBottom: 211, tileSide: 211, isFlora: true, isSolidCollision: false, primaryColor: '#3b6127', secondaryColor: '#4f7d38', texturePattern: 'flora' },
  { id: 203, enumKey: 'SHRUB', name: 'shrub', category: 'Foliage', tileTop: 212, tileBottom: 212, tileSide: 212, isFlora: true, isSolidCollision: false, primaryColor: '#4a7531', secondaryColor: '#639645', texturePattern: 'flora' },
  { id: 204, enumKey: 'DENSE_SHRUB', name: 'dense_shrub', category: 'Foliage', tileTop: 213, tileBottom: 213, tileSide: 213, isFlora: true, isSolidCollision: false, primaryColor: '#395c25', secondaryColor: '#4d7834', texturePattern: 'flora' },
  { id: 205, enumKey: 'DRY_SHRUB', name: 'dry_shrub', category: 'Foliage', tileTop: 214, tileBottom: 214, tileSide: 214, isFlora: true, isSolidCollision: false, primaryColor: '#7a6f44', secondaryColor: '#968958', texturePattern: 'flora' },
  { id: 206, enumKey: 'DESERT_SHRUB', name: 'desert_shrub', category: 'Foliage', tileTop: 215, tileBottom: 215, tileSide: 215, isFlora: true, isSolidCollision: false, primaryColor: '#8c7746', secondaryColor: '#a8915b', texturePattern: 'flora' },
  { id: 207, enumKey: 'THORN_SHRUB', name: 'thorn_shrub', category: 'Foliage', tileTop: 216, tileBottom: 216, tileSide: 216, isFlora: true, isSolidCollision: false, primaryColor: '#615438', secondaryColor: '#7d6d4c', texturePattern: 'flora' },
  { id: 208, enumKey: 'SAVANNA_SHRUB', name: 'savanna_shrub', category: 'Foliage', tileTop: 217, tileBottom: 217, tileSide: 217, isFlora: true, isSolidCollision: false, primaryColor: '#78733b', secondaryColor: '#99934f', texturePattern: 'flora' },
  { id: 209, enumKey: 'MEDITERRANEAN_SHRUB', name: 'mediterranean_shrub', category: 'Foliage', tileTop: 218, tileBottom: 218, tileSide: 218, isFlora: true, isSolidCollision: false, primaryColor: '#576e38', secondaryColor: '#728c4e', texturePattern: 'flora' },
  { id: 210, enumKey: 'TEMPERATE_SHRUB', name: 'temperate_shrub', category: 'Foliage', tileTop: 219, tileBottom: 219, tileSide: 219, isFlora: true, isSolidCollision: false, primaryColor: '#466e30', secondaryColor: '#5e8f43', texturePattern: 'flora' },
  { id: 211, enumKey: 'BERRY_SHRUB', name: 'berry_shrub', category: 'Foliage', tileTop: 220, tileBottom: 220, tileSide: 220, isFlora: true, isSolidCollision: false, primaryColor: '#43692d', secondaryColor: '#d62445', texturePattern: 'flora' },
  { id: 212, enumKey: 'ALPINE_SHRUB', name: 'alpine_shrub', category: 'Foliage', tileTop: 221, tileBottom: 221, tileSide: 221, isFlora: true, isSolidCollision: false, primaryColor: '#425736', secondaryColor: '#58734a', texturePattern: 'flora' },
  { id: 213, enumKey: 'TUNDRA_SHRUB', name: 'tundra_shrub', category: 'Foliage', tileTop: 222, tileBottom: 222, tileSide: 222, isFlora: true, isSolidCollision: false, primaryColor: '#475238', secondaryColor: '#5e6b4d', texturePattern: 'flora' },
  { id: 214, enumKey: 'WILLOW_SHRUB', name: 'willow_shrub', category: 'Foliage', tileTop: 223, tileBottom: 223, tileSide: 223, isFlora: true, isSolidCollision: false, primaryColor: '#5b783f', secondaryColor: '#769c54', texturePattern: 'flora' },
  { id: 215, enumKey: 'HEATH', name: 'heath', category: 'Foliage', tileTop: 224, tileBottom: 224, tileSide: 224, isFlora: true, isSolidCollision: false, primaryColor: '#634b5c', secondaryColor: '#8a6b82', texturePattern: 'flora' },
  { id: 216, enumKey: 'HEATH_FLOWER', name: 'heath_flower', category: 'Foliage', tileTop: 225, tileBottom: 225, tileSide: 225, isFlora: true, isSolidCollision: false, primaryColor: '#b8448f', secondaryColor: '#57783d', texturePattern: 'flora' },
  { id: 217, enumKey: 'DWARF_SHRUB', name: 'dwarf_shrub', category: 'Foliage', tileTop: 226, tileBottom: 226, tileSide: 226, isFlora: true, isSolidCollision: false, primaryColor: '#495738', secondaryColor: '#62734e', texturePattern: 'flora' },

  // Logs (Bark + Top Rings)
  { id: 218, enumKey: 'MAPLE_LOG', name: 'maple_log', category: 'Wood', tileTop: 227, tileBottom: 227, tileSide: 228, isSolidCollision: true, primaryColor: '#524338', secondaryColor: '#b5926b', texturePattern: 'log_bark' },
  { id: 219, enumKey: 'BEECH_LOG', name: 'beech_log', category: 'Wood', tileTop: 229, tileBottom: 229, tileSide: 230, isSolidCollision: true, primaryColor: '#6e6d67', secondaryColor: '#c7b395', texturePattern: 'log_bark' },
  { id: 220, enumKey: 'ASH_LOG', name: 'ash_log', category: 'Wood', tileTop: 231, tileBottom: 231, tileSide: 232, isSolidCollision: true, primaryColor: '#5e5a52', secondaryColor: '#b8ab98', texturePattern: 'log_bark' },
  { id: 221, enumKey: 'ELM_LOG', name: 'elm_log', category: 'Wood', tileTop: 233, tileBottom: 233, tileSide: 234, isSolidCollision: true, primaryColor: '#4d3f33', secondaryColor: '#a8896a', texturePattern: 'log_bark' },
  { id: 222, enumKey: 'WILLOW_LOG', name: 'willow_log', category: 'Wood', tileTop: 235, tileBottom: 235, tileSide: 236, isSolidCollision: true, primaryColor: '#4a473b', secondaryColor: '#ad9e7b', texturePattern: 'log_bark' },
  { id: 223, enumKey: 'POPLAR_LOG', name: 'poplar_log', category: 'Wood', tileTop: 237, tileBottom: 237, tileSide: 238, isSolidCollision: true, primaryColor: '#6b6659', secondaryColor: '#cfc4a9', texturePattern: 'log_bark' },
  { id: 224, enumKey: 'ALDER_LOG', name: 'alder_log', category: 'Wood', tileTop: 239, tileBottom: 239, tileSide: 240, isSolidCollision: true, primaryColor: '#4f3e35', secondaryColor: '#bd8f6d', texturePattern: 'log_bark' },
  { id: 225, enumKey: 'CHESTNUT_LOG', name: 'chestnut_log', category: 'Wood', tileTop: 241, tileBottom: 241, tileSide: 242, isSolidCollision: true, primaryColor: '#4a3324', secondaryColor: '#a67246', texturePattern: 'log_bark' },
  { id: 226, enumKey: 'MAHOGANY_LOG', name: 'mahogany_log', category: 'Wood', tileTop: 243, tileBottom: 243, tileSide: 244, isSolidCollision: true, primaryColor: '#472218', secondaryColor: '#964834', texturePattern: 'log_bark' },
  { id: 227, enumKey: 'TEAK_LOG', name: 'teak_log', category: 'Wood', tileTop: 245, tileBottom: 245, tileSide: 246, isSolidCollision: true, primaryColor: '#5c452e', secondaryColor: '#a88052', texturePattern: 'log_bark' },
  { id: 228, enumKey: 'KAPOK_LOG', name: 'kapok_log', category: 'Wood', tileTop: 247, tileBottom: 247, tileSide: 248, isSolidCollision: true, primaryColor: '#5e6154', secondaryColor: '#bdbaa4', texturePattern: 'log_bark' },
  { id: 229, enumKey: 'RUBBER_LOG', name: 'rubber_log', category: 'Wood', tileTop: 249, tileBottom: 249, tileSide: 250, isSolidCollision: true, primaryColor: '#4f4b43', secondaryColor: '#b5a98d', texturePattern: 'log_bark' },
  { id: 230, enumKey: 'PALM_LOG', name: 'palm_log', category: 'Wood', tileTop: 251, tileBottom: 251, tileSide: 252, isSolidCollision: true, primaryColor: '#634b33', secondaryColor: '#ba946c', texturePattern: 'log_bark' },
  { id: 231, enumKey: 'COCONUT_LOG', name: 'coconut_log', category: 'Wood', tileTop: 253, tileBottom: 253, tileSide: 254, isSolidCollision: true, primaryColor: '#5e432c', secondaryColor: '#b58759', texturePattern: 'log_bark' },
  { id: 232, enumKey: 'EBONY_LOG', name: 'ebony_log', category: 'Wood', tileTop: 255, tileBottom: 255, tileSide: 256, isSolidCollision: true, primaryColor: '#1c1817', secondaryColor: '#362b28', texturePattern: 'log_bark' },
  { id: 233, enumKey: 'PINE_LOG', name: 'pine_log', category: 'Wood', tileTop: 257, tileBottom: 257, tileSide: 258, isSolidCollision: true, primaryColor: '#4a382c', secondaryColor: '#ba8f68', texturePattern: 'log_bark' },
  { id: 234, enumKey: 'FIR_LOG', name: 'fir_log', category: 'Wood', tileTop: 259, tileBottom: 259, tileSide: 260, isSolidCollision: true, primaryColor: '#423d37', secondaryColor: '#a89882', texturePattern: 'log_bark' },
  { id: 235, enumKey: 'CEDAR_LOG', name: 'cedar_log', category: 'Wood', tileTop: 261, tileBottom: 261, tileSide: 262, isSolidCollision: true, primaryColor: '#5c3527', secondaryColor: '#b86d52', texturePattern: 'log_bark' },
  { id: 236, enumKey: 'LARCH_LOG', name: 'larch_log', category: 'Wood', tileTop: 263, tileBottom: 263, tileSide: 264, isSolidCollision: true, primaryColor: '#543b2f', secondaryColor: '#b87c5c', texturePattern: 'log_bark' },
  { id: 237, enumKey: 'HEMLOCK_LOG', name: 'hemlock_log', category: 'Wood', tileTop: 265, tileBottom: 265, tileSide: 266, isSolidCollision: true, primaryColor: '#453830', secondaryColor: '#9e816c', texturePattern: 'log_bark' },
  { id: 238, enumKey: 'OLIVE_LOG', name: 'olive_log', category: 'Wood', tileTop: 267, tileBottom: 267, tileSide: 268, isSolidCollision: true, primaryColor: '#4f4737', secondaryColor: '#bda677', texturePattern: 'log_bark' },
  { id: 239, enumKey: 'CORK_OAK_LOG', name: 'cork_oak_log', category: 'Wood', tileTop: 269, tileBottom: 269, tileSide: 270, isSolidCollision: true, primaryColor: '#70573e', secondaryColor: '#c79e6f', texturePattern: 'log_bark' },
  { id: 240, enumKey: 'CYPRESS_LOG', name: 'cypress_log', category: 'Wood', tileTop: 271, tileBottom: 271, tileSide: 272, isSolidCollision: true, primaryColor: '#473d32', secondaryColor: '#a68c6a', texturePattern: 'log_bark' },
  { id: 241, enumKey: 'MOUNTAIN_PINE_LOG', name: 'mountain_pine_log', category: 'Wood', tileTop: 273, tileBottom: 273, tileSide: 274, isSolidCollision: true, primaryColor: '#3d342c', secondaryColor: '#9c8167', texturePattern: 'log_bark' },
  { id: 242, enumKey: 'MOUNTAIN_FIR_LOG', name: 'mountain_fir_log', category: 'Wood', tileTop: 275, tileBottom: 275, tileSide: 276, isSolidCollision: true, primaryColor: '#3a3835', secondaryColor: '#948c81', texturePattern: 'log_bark' },
  { id: 243, enumKey: 'JUNIPER_LOG', name: 'juniper_log', category: 'Wood', tileTop: 277, tileBottom: 277, tileSide: 278, isSolidCollision: true, primaryColor: '#47352b', secondaryColor: '#ad745a', texturePattern: 'log_bark' },
  { id: 244, enumKey: 'MANGROVE_LOG', name: 'mangrove_log', category: 'Wood', tileTop: 279, tileBottom: 279, tileSide: 280, isSolidCollision: true, primaryColor: '#423329', secondaryColor: '#946c52', texturePattern: 'log_bark' },
  { id: 245, enumKey: 'SWAMP_WILLOW_LOG', name: 'swamp_willow_log', category: 'Wood', tileTop: 281, tileBottom: 281, tileSide: 282, isSolidCollision: true, primaryColor: '#383b32', secondaryColor: '#8a8e74', texturePattern: 'log_bark' },
  { id: 246, enumKey: 'BALD_CYPRESS_LOG', name: 'bald_cypress_log', category: 'Wood', tileTop: 283, tileBottom: 283, tileSide: 284, isSolidCollision: true, primaryColor: '#4a3d31', secondaryColor: '#a18362', texturePattern: 'log_bark' },

  // Leaves
  { id: 247, enumKey: 'MAPLE_LEAVES', name: 'maple_leaves', category: 'Foliage', tileTop: 285, tileBottom: 285, tileSide: 285, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#b83b1d', secondaryColor: '#e05928', texturePattern: 'leaves' },
  { id: 248, enumKey: 'BEECH_LEAVES', name: 'beech_leaves', category: 'Foliage', tileTop: 286, tileBottom: 286, tileSide: 286, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#4f852b', secondaryColor: '#6da63c', texturePattern: 'leaves' },
  { id: 249, enumKey: 'ASH_LEAVES', name: 'ash_leaves', category: 'Foliage', tileTop: 287, tileBottom: 287, tileSide: 287, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#467527', secondaryColor: '#609439', texturePattern: 'leaves' },
  { id: 250, enumKey: 'ELM_LEAVES', name: 'elm_leaves', category: 'Foliage', tileTop: 288, tileBottom: 288, tileSide: 288, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#3f7024', secondaryColor: '#588f34', texturePattern: 'leaves' },
  { id: 251, enumKey: 'WILLOW_LEAVES', name: 'willow_leaves', category: 'Foliage', tileTop: 289, tileBottom: 289, tileSide: 289, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#597d34', secondaryColor: '#759e47', texturePattern: 'leaves' },
  { id: 252, enumKey: 'POPLAR_LEAVES', name: 'poplar_leaves', category: 'Foliage', tileTop: 290, tileBottom: 290, tileSide: 290, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#52852e', secondaryColor: '#6fa641', texturePattern: 'leaves' },
  { id: 253, enumKey: 'ALDER_LEAVES', name: 'alder_leaves', category: 'Foliage', tileTop: 291, tileBottom: 291, tileSide: 291, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#366120', secondaryColor: '#4d8030', texturePattern: 'leaves' },
  { id: 254, enumKey: 'CHESTNUT_LEAVES', name: 'chestnut_leaves', category: 'Foliage', tileTop: 292, tileBottom: 292, tileSide: 292, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#447025', secondaryColor: '#5c9135', texturePattern: 'leaves' },
  { id: 255, enumKey: 'MAHOGANY_LEAVES', name: 'mahogany_leaves', category: 'Foliage', tileTop: 293, tileBottom: 293, tileSide: 293, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#28541a', secondaryColor: '#3a7327', texturePattern: 'leaves' },
  { id: 256, enumKey: 'TEAK_LEAVES', name: 'teak_leaves', category: 'Foliage', tileTop: 294, tileBottom: 294, tileSide: 294, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#3c6922', secondaryColor: '#528a31', texturePattern: 'leaves' },
  { id: 257, enumKey: 'KAPOK_LEAVES', name: 'kapok_leaves', category: 'Foliage', tileTop: 295, tileBottom: 295, tileSide: 295, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#2f661c', secondaryColor: '#43872a', texturePattern: 'leaves' },
  { id: 258, enumKey: 'RUBBER_LEAVES', name: 'rubber_leaves', category: 'Foliage', tileTop: 296, tileBottom: 296, tileSide: 296, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#265718', secondaryColor: '#387324', texturePattern: 'leaves' },
  { id: 259, enumKey: 'PALM_LEAVES', name: 'palm_leaves', category: 'Foliage', tileTop: 297, tileBottom: 297, tileSide: 297, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#4a8528', secondaryColor: '#63a637', texturePattern: 'leaves' },
  { id: 260, enumKey: 'COCONUT_LEAVES', name: 'coconut_leaves', category: 'Foliage', tileTop: 298, tileBottom: 298, tileSide: 298, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#4f8a2b', secondaryColor: '#6cac3c', texturePattern: 'leaves' },
  { id: 261, enumKey: 'EBONY_LEAVES', name: 'ebony_leaves', category: 'Foliage', tileTop: 299, tileBottom: 299, tileSide: 299, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#1e4014', secondaryColor: '#2d5720', texturePattern: 'leaves' },
  { id: 262, enumKey: 'PINE_LEAVES', name: 'pine_leaves', category: 'Foliage', tileTop: 300, tileBottom: 300, tileSide: 300, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#2e4f2b', secondaryColor: '#3f693b', texturePattern: 'leaves' },
  { id: 263, enumKey: 'FIR_LEAVES', name: 'fir_leaves', category: 'Foliage', tileTop: 301, tileBottom: 301, tileSide: 301, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#274726', secondaryColor: '#386136', texturePattern: 'leaves' },
  { id: 264, enumKey: 'CEDAR_LEAVES', name: 'cedar_leaves', category: 'Foliage', tileTop: 302, tileBottom: 302, tileSide: 302, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#365930', secondaryColor: '#4a7542', texturePattern: 'leaves' },
  { id: 265, enumKey: 'LARCH_LEAVES', name: 'larch_leaves', category: 'Foliage', tileTop: 303, tileBottom: 303, tileSide: 303, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#5c7a2b', secondaryColor: '#7a9e3d', texturePattern: 'leaves' },
  { id: 266, enumKey: 'HEMLOCK_LEAVES', name: 'hemlock_leaves', category: 'Foliage', tileTop: 304, tileBottom: 304, tileSide: 304, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#294a28', secondaryColor: '#3a6339', texturePattern: 'leaves' },
  { id: 267, enumKey: 'OLIVE_LEAVES', name: 'olive_leaves', category: 'Foliage', tileTop: 305, tileBottom: 305, tileSide: 305, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#63754e', secondaryColor: '#809467', texturePattern: 'leaves' },
  { id: 268, enumKey: 'CORK_OAK_LEAVES', name: 'cork_oak_leaves', category: 'Foliage', tileTop: 306, tileBottom: 306, tileSide: 306, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#4f6b31', secondaryColor: '#6b8c45', texturePattern: 'leaves' },
  { id: 269, enumKey: 'CYPRESS_LEAVES', name: 'cypress_leaves', category: 'Foliage', tileTop: 307, tileBottom: 307, tileSide: 307, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#2b4d2d', secondaryColor: '#3c693e', texturePattern: 'leaves' },
  { id: 270, enumKey: 'MOUNTAIN_PINE_LEAVES', name: 'mountain_pine_leaves', category: 'Foliage', tileTop: 308, tileBottom: 308, tileSide: 308, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#29472d', secondaryColor: '#3a613f', texturePattern: 'leaves' },
  { id: 271, enumKey: 'MOUNTAIN_FIR_LEAVES', name: 'mountain_fir_leaves', category: 'Foliage', tileTop: 309, tileBottom: 309, tileSide: 309, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#244027', secondaryColor: '#345738', texturePattern: 'leaves' },
  { id: 272, enumKey: 'JUNIPER_LEAVES', name: 'juniper_leaves', category: 'Foliage', tileTop: 310, tileBottom: 310, tileSide: 310, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#34523a', secondaryColor: '#476e4f', texturePattern: 'leaves' },
  { id: 273, enumKey: 'MANGROVE_LEAVES', name: 'mangrove_leaves', category: 'Foliage', tileTop: 311, tileBottom: 311, tileSide: 311, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#2a5c24', secondaryColor: '#3c7a35', texturePattern: 'leaves' },
  { id: 274, enumKey: 'BALD_CYPRESS_LEAVES', name: 'bald_cypress_leaves', category: 'Foliage', tileTop: 312, tileBottom: 312, tileSide: 312, isTransparentLeaves: true, isSolidCollision: true, primaryColor: '#4f7532', secondaryColor: '#6b9c47', texturePattern: 'leaves' },

  // Roots & Wood structures
  { id: 275, enumKey: 'TREE_ROOT', name: 'tree_root', category: 'Wood', tileTop: 313, tileBottom: 313, tileSide: 313, isSolidCollision: true, primaryColor: '#523824', secondaryColor: '#704f35', texturePattern: 'wood' },
  { id: 276, enumKey: 'EXPOSED_TREE_ROOT', name: 'exposed_tree_root', category: 'Wood', tileTop: 314, tileBottom: 314, tileSide: 314, isSolidCollision: true, primaryColor: '#593c26', secondaryColor: '#7a5438', texturePattern: 'wood' },
  { id: 277, enumKey: 'LARGE_TREE_ROOT', name: 'large_tree_root', category: 'Wood', tileTop: 315, tileBottom: 315, tileSide: 315, isSolidCollision: true, primaryColor: '#47301e', secondaryColor: '#63442c', texturePattern: 'wood' },
  { id: 278, enumKey: 'HANGING_ROOT', name: 'hanging_root', category: 'Foliage', tileTop: 316, tileBottom: 316, tileSide: 316, isFlora: true, isSolidCollision: false, primaryColor: '#573d27', secondaryColor: '#755438', texturePattern: 'flora' },
  { id: 279, enumKey: 'BRANCH', name: 'branch', category: 'Wood', tileTop: 28, tileBottom: 28, tileSide: 27, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#543e2b', secondaryColor: '#73573e', texturePattern: 'wood' },
  { id: 280, enumKey: 'THICK_BRANCH', name: 'thick_branch', category: 'Wood', tileTop: 28, tileBottom: 28, tileSide: 27, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#4a3523', secondaryColor: '#694c34', texturePattern: 'wood' },
  { id: 281, enumKey: 'DEAD_BRANCH', name: 'dead_branch', category: 'Foliage', tileTop: 37, tileBottom: 37, tileSide: 36, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#5e4e40', secondaryColor: '#786656', texturePattern: 'flora' },
  { id: 282, enumKey: 'FALLEN_LOG', name: 'fallen_log', category: 'Wood', tileTop: 320, tileBottom: 320, tileSide: 321, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#4a3828', secondaryColor: '#967454', texturePattern: 'log_bark' },
  { id: 283, enumKey: 'FALLEN_LOG_MOSSY', name: 'fallen_log_mossy', category: 'Wood', tileTop: 322, tileBottom: 322, tileSide: 323, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#3d472a', secondaryColor: '#8a6e4d', texturePattern: 'log_bark' },
  { id: 284, enumKey: 'DEAD_TREE_TRUNK', name: 'dead_tree_trunk', category: 'Wood', tileTop: 324, tileBottom: 324, tileSide: 325, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#4f473e', secondaryColor: '#8c8072', texturePattern: 'log_bark' },
  { id: 285, enumKey: 'HOLLOW_LOG', name: 'hollow_log', category: 'Wood', tileTop: 326, tileBottom: 326, tileSide: 327, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#362b22', secondaryColor: '#7a604b', texturePattern: 'log_bark' },
  { id: 286, enumKey: 'STUMP', name: 'stump', category: 'Wood', tileTop: 328, tileBottom: 328, tileSide: 329, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#544130', secondaryColor: '#ad8766', texturePattern: 'log_bark' },
  { id: 287, enumKey: 'MOSSY_STUMP', name: 'mossy_stump', category: 'Wood', tileTop: 330, tileBottom: 330, tileSide: 331, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#444d32', secondaryColor: '#9c815e', texturePattern: 'log_bark' },
  { id: 288, enumKey: 'BROKEN_TRUNK', name: 'broken_trunk', category: 'Wood', tileTop: 332, tileBottom: 332, tileSide: 333, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#4a3b2e', secondaryColor: '#8f7259', texturePattern: 'log_bark' },

  // Tropical Vegetation
  { id: 289, enumKey: 'BROADLEAF_VEGETATION', name: 'broadleaf_vegetation', category: 'Foliage', tileTop: 334, tileBottom: 334, tileSide: 334, isFlora: true, isSolidCollision: false, primaryColor: '#387820', secondaryColor: '#4fa130', texturePattern: 'flora' },
  { id: 290, enumKey: 'TROPICAL_GROUND_COVER', name: 'tropical_ground_cover', category: 'Terrain', tileTop: 335, tileBottom: 2, tileSide: 335, isSolidCollision: true, primaryColor: '#30691c', secondaryColor: '#47872c', texturePattern: 'soil' },
  { id: 291, enumKey: 'TROPICAL_VINES', name: 'tropical_vines', category: 'Foliage', tileTop: 336, tileBottom: 336, tileSide: 336, isFlora: true, isSolidCollision: false, primaryColor: '#2b661d', secondaryColor: '#418a30', texturePattern: 'flora' },
  { id: 292, enumKey: 'HANGING_VINES', name: 'hanging_vines', category: 'Foliage', tileTop: 337, tileBottom: 337, tileSide: 337, isFlora: true, isSolidCollision: false, primaryColor: '#337022', secondaryColor: '#4b9636', texturePattern: 'flora' },
  { id: 293, enumKey: 'JUNGLE_VINE', name: 'jungle_vine', category: 'Foliage', tileTop: 338, tileBottom: 338, tileSide: 338, isFlora: true, isSolidCollision: false, primaryColor: '#2e6b1e', secondaryColor: '#479431', texturePattern: 'flora' },
  { id: 294, enumKey: 'BANANA_LEAF', name: 'banana_leaf', category: 'Foliage', tileTop: 339, tileBottom: 339, tileSide: 339, isFlora: true, isSolidCollision: false, primaryColor: '#489625', secondaryColor: '#63bd38', texturePattern: 'flora' },
  { id: 295, enumKey: 'GIANT_LEAF', name: 'giant_leaf', category: 'Foliage', tileTop: 340, tileBottom: 340, tileSide: 340, isFlora: true, isSolidCollision: false, primaryColor: '#3b8521', secondaryColor: '#53ad32', texturePattern: 'flora' },
  { id: 296, enumKey: 'TROPICAL_FERN', name: 'tropical_fern', category: 'Foliage', tileTop: 341, tileBottom: 341, tileSide: 341, isFlora: true, isSolidCollision: false, primaryColor: '#368023', secondaryColor: '#4ea836', texturePattern: 'flora' },
  { id: 297, enumKey: 'TROPICAL_SHRUB', name: 'tropical_shrub', category: 'Foliage', tileTop: 342, tileBottom: 342, tileSide: 342, isFlora: true, isSolidCollision: false, primaryColor: '#2c691c', secondaryColor: '#458f31', texturePattern: 'flora' },
  { id: 298, enumKey: 'EPIPHYTE', name: 'epiphyte', category: 'Foliage', tileTop: 343, tileBottom: 343, tileSide: 343, isFlora: true, isSolidCollision: false, primaryColor: '#47872d', secondaryColor: '#ff4f84', texturePattern: 'flora' },
  { id: 299, enumKey: 'BROMELIAD', name: 'bromeliad', category: 'Foliage', tileTop: 344, tileBottom: 344, tileSide: 344, isFlora: true, isSolidCollision: false, primaryColor: '#e0364f', secondaryColor: '#3da834', texturePattern: 'flora' },
  { id: 300, enumKey: 'TROPICAL_MOSS', name: 'tropical_moss', category: 'Foliage', tileTop: 345, tileBottom: 345, tileSide: 345, isFlora: true, isSolidCollision: false, primaryColor: '#396b1b', secondaryColor: '#4e8c28', texturePattern: 'moss' },
  { id: 301, enumKey: 'DENSE_UNDERSTORY', name: 'dense_understory', category: 'Foliage', tileTop: 346, tileBottom: 346, tileSide: 346, isFlora: true, isSolidCollision: false, primaryColor: '#2b591b', secondaryColor: '#3f782c', texturePattern: 'flora' },

  // Savanna & Scrubland
  { id: 302, enumKey: 'TALL_SAVANNA_GRASS', name: 'tall_savanna_grass', category: 'Foliage', tileTop: 347, tileBottom: 347, tileSide: 347, isFlora: true, isSolidCollision: false, primaryColor: '#a69944', secondaryColor: '#cfbe59', texturePattern: 'flora' },
  { id: 303, enumKey: 'SPARSE_GRASS', name: 'sparse_grass', category: 'Foliage', tileTop: 348, tileBottom: 348, tileSide: 348, isFlora: true, isSolidCollision: false, primaryColor: '#8a823c', secondaryColor: '#aba14d', texturePattern: 'flora' },
  { id: 304, enumKey: 'TERMITE_MOUND_NATURAL', name: 'termite_mound_natural', category: 'Terrain', tileTop: 349, tileBottom: 349, tileSide: 349, isSolidCollision: true, primaryColor: '#9c5b2e', secondaryColor: '#b86f3b', texturePattern: 'soil' },
  { id: 305, enumKey: 'SCATTERED_SHRUB', name: 'scattered_shrub', category: 'Foliage', tileTop: 350, tileBottom: 350, tileSide: 350, isFlora: true, isSolidCollision: false, primaryColor: '#6d753b', secondaryColor: '#8a944e', texturePattern: 'flora' },
  { id: 306, enumKey: 'DRY_SCRUB', name: 'dry_scrub', category: 'Foliage', tileTop: 351, tileBottom: 351, tileSide: 351, isFlora: true, isSolidCollision: false, primaryColor: '#857849', secondaryColor: '#a3945d', texturePattern: 'flora' },
  { id: 307, enumKey: 'ROSEMARY_SHRUB', name: 'rosemary_shrub', category: 'Foliage', tileTop: 352, tileBottom: 352, tileSide: 352, isFlora: true, isSolidCollision: false, primaryColor: '#4d6952', secondaryColor: '#67876c', texturePattern: 'flora' },
  { id: 308, enumKey: 'THORN_SCRUB', name: 'thorn_scrub', category: 'Foliage', tileTop: 353, tileBottom: 353, tileSide: 353, isFlora: true, isSolidCollision: false, primaryColor: '#6e5f42', secondaryColor: '#8c7b5a', texturePattern: 'flora' },
  { id: 309, enumKey: 'DRY_WOODLAND_COVER', name: 'dry_woodland_cover', category: 'Terrain', tileTop: 354, tileBottom: 2, tileSide: 354, isSolidCollision: true, primaryColor: '#705436', secondaryColor: '#8c6b47', texturePattern: 'soil' },
  { id: 310, enumKey: 'SPARSE_WOODLAND_COVER', name: 'sparse_woodland_cover', category: 'Terrain', tileTop: 355, tileBottom: 2, tileSide: 355, isSolidCollision: true, primaryColor: '#635338', secondaryColor: '#7d6b4a', texturePattern: 'soil' },
  { id: 311, enumKey: 'AROMATIC_SHRUB', name: 'aromatic_shrub', category: 'Foliage', tileTop: 356, tileBottom: 356, tileSide: 356, isFlora: true, isSolidCollision: false, primaryColor: '#57754d', secondaryColor: '#729967', texturePattern: 'flora' },

  // Boreal & Coniferous
  { id: 312, enumKey: 'PINE_NEEDLES', name: 'pine_needles', category: 'Terrain', tileTop: 357, tileBottom: 2, tileSide: 357, isSolidCollision: true, primaryColor: '#5e4329', secondaryColor: '#7a5737', texturePattern: 'soil' },
  { id: 313, enumKey: 'PINE_SAPLING', name: 'pine_sapling', category: 'Foliage', tileTop: 358, tileBottom: 358, tileSide: 358, isFlora: true, isSolidCollision: false, primaryColor: '#2b572a', secondaryColor: '#3f783e', texturePattern: 'flora' },
  { id: 314, enumKey: 'SPRUCE_UNDERSTORY', name: 'spruce_understory', category: 'Foliage', tileTop: 359, tileBottom: 359, tileSide: 359, isFlora: true, isSolidCollision: false, primaryColor: '#304a32', secondaryColor: '#436646', texturePattern: 'flora' },
  { id: 315, enumKey: 'BOREAL_SHRUB', name: 'boreal_shrub', category: 'Foliage', tileTop: 360, tileBottom: 360, tileSide: 360, isFlora: true, isSolidCollision: false, primaryColor: '#3d593c', secondaryColor: '#527550', texturePattern: 'flora' },
  { id: 316, enumKey: 'DWARF_CONIFER', name: 'dwarf_conifer', category: 'Foliage', tileTop: 361, tileBottom: 361, tileSide: 361, isFlora: true, isSolidCollision: false, primaryColor: '#28472a', secondaryColor: '#39613c', texturePattern: 'flora' },
  { id: 317, enumKey: 'BOREAL_MOSS', name: 'boreal_moss', category: 'Foliage', tileTop: 362, tileBottom: 362, tileSide: 362, isFlora: true, isSolidCollision: false, primaryColor: '#3a542a', secondaryColor: '#4f703b', texturePattern: 'moss' },
  { id: 318, enumKey: 'BOREAL_LICHEN', name: 'boreal_lichen', category: 'Foliage', tileTop: 363, tileBottom: 363, tileSide: 363, isFlora: true, isSolidCollision: false, primaryColor: '#8a9985', secondaryColor: '#abb8a7', texturePattern: 'flora' },
  { id: 319, enumKey: 'FALLEN_NEEDLES', name: 'fallen_needles', category: 'Terrain', tileTop: 364, tileBottom: 2, tileSide: 364, isSolidCollision: true, primaryColor: '#523a22', secondaryColor: '#694c2e', texturePattern: 'soil' },
  { id: 320, enumKey: 'DEAD_BOREAL_GRASS', name: 'dead_boreal_grass', category: 'Foliage', tileTop: 365, tileBottom: 365, tileSide: 365, isFlora: true, isSolidCollision: false, primaryColor: '#6e6348', secondaryColor: '#8a7d5e', texturePattern: 'flora' },
  { id: 321, enumKey: 'YOUNG_CONIFER', name: 'young_conifer', category: 'Foliage', tileTop: 366, tileBottom: 366, tileSide: 366, isFlora: true, isSolidCollision: false, primaryColor: '#2a4d2c', secondaryColor: '#3d6b3f', texturePattern: 'flora' },
  { id: 322, enumKey: 'DWARF_WILLOW', name: 'dwarf_willow', category: 'Foliage', tileTop: 367, tileBottom: 367, tileSide: 367, isFlora: true, isSolidCollision: false, primaryColor: '#4d6138', secondaryColor: '#657d4c', texturePattern: 'flora' },

  // Arctic & Alpine
  { id: 323, enumKey: 'ARCTIC_MOSS', name: 'arctic_moss', category: 'Foliage', tileTop: 368, tileBottom: 368, tileSide: 368, isFlora: true, isSolidCollision: false, primaryColor: '#4d593d', secondaryColor: '#677554', texturePattern: 'moss' },
  { id: 324, enumKey: 'ARCTIC_LICHEN', name: 'arctic_lichen', category: 'Foliage', tileTop: 369, tileBottom: 369, tileSide: 369, isFlora: true, isSolidCollision: false, primaryColor: '#9ca394', secondaryColor: '#bcc2b6', texturePattern: 'flora' },
  { id: 325, enumKey: 'LICHEN_PATCH', name: 'lichen_patch', category: 'Terrain', tileTop: 370, tileBottom: 3, tileSide: 370, isSolidCollision: true, primaryColor: '#80877a', secondaryColor: '#a1ab9b', texturePattern: 'moss' },
  { id: 326, enumKey: 'EXPOSED_TUNDRA_SOIL', name: 'exposed_tundra_soil', category: 'Terrain', tileTop: 371, tileBottom: 371, tileSide: 371, isSolidCollision: true, primaryColor: '#473d31', secondaryColor: '#5c5042', texturePattern: 'soil' },
  { id: 327, enumKey: 'LOW_HERB', name: 'low_herb', category: 'Foliage', tileTop: 372, tileBottom: 372, tileSide: 372, isFlora: true, isSolidCollision: false, primaryColor: '#455938', secondaryColor: '#5c754d', texturePattern: 'flora' },
  { id: 328, enumKey: 'ALPINE_HERB', name: 'alpine_herb', category: 'Foliage', tileTop: 373, tileBottom: 373, tileSide: 373, isFlora: true, isSolidCollision: false, primaryColor: '#40573c', secondaryColor: '#567352', texturePattern: 'flora' },
  { id: 329, enumKey: 'ALPINE_MOSS', name: 'alpine_moss', category: 'Foliage', tileTop: 374, tileBottom: 374, tileSide: 374, isFlora: true, isSolidCollision: false, primaryColor: '#3c4d36', secondaryColor: '#51664b', texturePattern: 'moss' },
  { id: 330, enumKey: 'ALPINE_LICHEN', name: 'alpine_lichen', category: 'Foliage', tileTop: 375, tileBottom: 375, tileSide: 375, isFlora: true, isSolidCollision: false, primaryColor: '#8c9485', secondaryColor: '#abb3a3', texturePattern: 'flora' },
  { id: 331, enumKey: 'DWARF_PINE', name: 'dwarf_pine', category: 'Foliage', tileTop: 376, tileBottom: 376, tileSide: 376, isFlora: true, isSolidCollision: false, primaryColor: '#2b422e', secondaryColor: '#3c593f', texturePattern: 'flora' },
  { id: 332, enumKey: 'SCREE_VEGETATION', name: 'scree_vegetation', category: 'Foliage', tileTop: 377, tileBottom: 377, tileSide: 377, isFlora: true, isSolidCollision: false, primaryColor: '#545e48', secondaryColor: '#707d62', texturePattern: 'flora' },

  // Coastal & Shore
  { id: 333, enumKey: 'BEACH_GRASS', name: 'beach_grass', category: 'Foliage', tileTop: 378, tileBottom: 378, tileSide: 378, isFlora: true, isSolidCollision: false, primaryColor: '#8f9456', secondaryColor: '#b0b56e', texturePattern: 'flora' },
  { id: 334, enumKey: 'DUNE_GRASS', name: 'dune_grass', category: 'Foliage', tileTop: 379, tileBottom: 379, tileSide: 379, isFlora: true, isSolidCollision: false, primaryColor: '#969654', secondaryColor: '#b8b86e', texturePattern: 'flora' },
  { id: 335, enumKey: 'DUNE_SHRUB', name: 'dune_shrub', category: 'Foliage', tileTop: 380, tileBottom: 380, tileSide: 380, isFlora: true, isSolidCollision: false, primaryColor: '#707548', secondaryColor: '#8d945f', texturePattern: 'flora' },
  { id: 336, enumKey: 'COASTAL_SHRUB', name: 'coastal_shrub', category: 'Foliage', tileTop: 381, tileBottom: 381, tileSide: 381, isFlora: true, isSolidCollision: false, primaryColor: '#5b7049', secondaryColor: '#768f62', texturePattern: 'flora' },
  { id: 337, enumKey: 'COASTAL_GRASS', name: 'coastal_grass', category: 'Foliage', tileTop: 382, tileBottom: 382, tileSide: 382, isFlora: true, isSolidCollision: false, primaryColor: '#788c52', secondaryColor: '#98b06d', texturePattern: 'flora' },
  { id: 338, enumKey: 'SALT_TOLERANT_GRASS', name: 'salt_tolerant_grass', category: 'Foliage', tileTop: 383, tileBottom: 383, tileSide: 383, isFlora: true, isSolidCollision: false, primaryColor: '#6f8257', secondaryColor: '#8ea372', texturePattern: 'flora' },
  { id: 339, enumKey: 'SALT_MARSH_GRASS', name: 'salt_marsh_grass', category: 'Foliage', tileTop: 384, tileBottom: 384, tileSide: 384, isFlora: true, isSolidCollision: false, primaryColor: '#5b7348', secondaryColor: '#769460', texturePattern: 'flora' },
  { id: 340, enumKey: 'COASTAL_MUD', name: 'coastal_mud', category: 'Terrain', tileTop: 385, tileBottom: 385, tileSide: 385, isSolidCollision: true, primaryColor: '#453d36', secondaryColor: '#5c5249', texturePattern: 'soil' },
  { id: 341, enumKey: 'COASTAL_SILT', name: 'coastal_silt', category: 'Terrain', tileTop: 386, tileBottom: 386, tileSide: 386, isSolidCollision: true, primaryColor: '#544c42', secondaryColor: '#6e6357', texturePattern: 'soil' },
  { id: 342, enumKey: 'SHELL_DEPOSIT', name: 'shell_deposit', category: 'Terrain', tileTop: 387, tileBottom: 387, tileSide: 387, isSolidCollision: true, primaryColor: '#d6cbba', secondaryColor: '#f2e8d8', texturePattern: 'sand' },
  { id: 343, enumKey: 'SHELL_SAND', name: 'shell_sand', category: 'Terrain', tileTop: 388, tileBottom: 388, tileSide: 388, isSolidCollision: true, primaryColor: '#ded3be', secondaryColor: '#f7edda', texturePattern: 'sand' },
  { id: 344, enumKey: 'DRIFTWOOD', name: 'driftwood', category: 'Wood', tileTop: 389, tileBottom: 389, tileSide: 390, isSolidCollision: true, primaryColor: '#7d7465', secondaryColor: '#a89e8f', texturePattern: 'wood' },
  { id: 345, enumKey: 'WET_DRIFTWOOD', name: 'wet_driftwood', category: 'Wood', tileTop: 391, tileBottom: 391, tileSide: 392, isSolidCollision: true, primaryColor: '#574e43', secondaryColor: '#7a6f62', texturePattern: 'wood' },
  { id: 346, enumKey: 'COASTAL_ROCK', name: 'coastal_rock', category: 'Stone', tileTop: 393, tileBottom: 393, tileSide: 393, isSolidCollision: true, primaryColor: '#4d5257', secondaryColor: '#656b70', texturePattern: 'stone' },
  { id: 347, enumKey: 'TIDE_POOL', name: 'tide_pool', category: 'Stone', tileTop: 394, tileBottom: 394, tileSide: 394, isSolidCollision: true, primaryColor: '#3b5c66', secondaryColor: '#4a7582', texturePattern: 'stone' },

  // Aquatic & Water Plants
  { id: 348, enumKey: 'SEAWEED', name: 'seaweed', category: 'Nature', tileTop: 395, tileBottom: 395, tileSide: 395, isFlora: true, isSolidCollision: false, primaryColor: '#2b5736', secondaryColor: '#3c754b', texturePattern: 'flora' },
  { id: 349, enumKey: 'KELP', name: 'kelp', category: 'Nature', tileTop: 396, tileBottom: 396, tileSide: 396, isFlora: true, isSolidCollision: false, primaryColor: '#36612d', secondaryColor: '#4c8241', texturePattern: 'flora' },
  { id: 350, enumKey: 'SEAGRASS', name: 'seagrass', category: 'Nature', tileTop: 397, tileBottom: 397, tileSide: 397, isFlora: true, isSolidCollision: false, primaryColor: '#387340', secondaryColor: '#4fa35b', texturePattern: 'flora' },
  { id: 351, enumKey: 'TALL_SEAGRASS', name: 'tall_seagrass', category: 'Nature', tileTop: 398, tileBottom: 398, tileSide: 398, isFlora: true, isSolidCollision: false, primaryColor: '#326939', secondaryColor: '#459451', texturePattern: 'flora' },
  { id: 352, enumKey: 'KELP_STEM', name: 'kelp_stem', category: 'Nature', tileTop: 399, tileBottom: 399, tileSide: 399, isFlora: true, isSolidCollision: false, primaryColor: '#425e26', secondaryColor: '#5c8038', texturePattern: 'flora' },
  { id: 353, enumKey: 'AQUATIC_PLANT', name: 'aquatic_plant', category: 'Nature', tileTop: 400, tileBottom: 400, tileSide: 400, isFlora: true, isSolidCollision: false, primaryColor: '#2e7548', secondaryColor: '#44a166', texturePattern: 'flora' },
  { id: 354, enumKey: 'FLOATING_PLANT', name: 'floating_plant', category: 'Nature', tileTop: 401, tileBottom: 401, tileSide: 401, isFlora: true, isSolidCollision: false, primaryColor: '#3c8c48', secondaryColor: '#57bf66', texturePattern: 'flora' },
  { id: 355, enumKey: 'LILY_PAD', name: 'lily_pad', category: 'Nature', tileTop: 402, tileBottom: 402, tileSide: 402, isFlora: true, isSolidCollision: false, primaryColor: '#2b7835', secondaryColor: '#3fa64d', texturePattern: 'flora' },
  { id: 356, enumKey: 'WATER_GRASS', name: 'water_grass', category: 'Nature', tileTop: 403, tileBottom: 403, tileSide: 403, isFlora: true, isSolidCollision: false, primaryColor: '#3d8745', secondaryColor: '#57b562', texturePattern: 'flora' },
  { id: 357, enumKey: 'RIVER_WEED', name: 'river_weed', category: 'Nature', tileTop: 404, tileBottom: 404, tileSide: 404, isFlora: true, isSolidCollision: false, primaryColor: '#366938', secondaryColor: '#4a8c4d', texturePattern: 'flora' },
  { id: 358, enumKey: 'FRESHWATER_PLANT', name: 'freshwater_plant', category: 'Nature', tileTop: 405, tileBottom: 405, tileSide: 405, isFlora: true, isSolidCollision: false, primaryColor: '#3b7849', secondaryColor: '#51a164', texturePattern: 'flora' },
  { id: 359, enumKey: 'MARSH_PLANT', name: 'marsh_plant', category: 'Nature', tileTop: 406, tileBottom: 406, tileSide: 406, isFlora: true, isSolidCollision: false, primaryColor: '#476e33', secondaryColor: '#629648', texturePattern: 'flora' },

  // Decay & Detritus
  { id: 360, enumKey: 'DEAD_LEAVES', name: 'dead_leaves', category: 'Terrain', tileTop: 407, tileBottom: 2, tileSide: 407, isSolidCollision: true, primaryColor: '#69482b', secondaryColor: '#8a603a', texturePattern: 'soil' },
  { id: 361, enumKey: 'FALLEN_LEAVES', name: 'fallen_leaves', category: 'Terrain', tileTop: 408, tileBottom: 2, tileSide: 408, isSolidCollision: true, primaryColor: '#7d522e', secondaryColor: '#9e6b3f', texturePattern: 'soil' },
  { id: 362, enumKey: 'FALLEN_BRANCH', name: 'fallen_branch', category: 'Wood', tileTop: 28, tileBottom: 28, tileSide: 27, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#57412e', secondaryColor: '#75583f', texturePattern: 'wood' },
  { id: 363, enumKey: 'ROTTEN_LOG', name: 'rotten_log', category: 'Wood', tileTop: 410, tileBottom: 410, tileSide: 411, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#3d2d1f', secondaryColor: '#59412d', texturePattern: 'log_bark' },
  { id: 364, enumKey: 'TREE_STUMP', name: 'tree_stump', category: 'Wood', tileTop: 412, tileBottom: 412, tileSide: 413, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#4f3e2e', secondaryColor: '#8f7259', texturePattern: 'log_bark' },
  { id: 365, enumKey: 'DEAD_TREE', name: 'dead_tree', category: 'Wood', tileTop: 414, tileBottom: 414, tileSide: 415, isSolidCollision: true, primaryColor: '#423d38', secondaryColor: '#6e655d', texturePattern: 'log_bark' },
  { id: 366, enumKey: 'DECAYING_WOOD', name: 'decaying_wood', category: 'Wood', tileTop: 416, tileBottom: 416, tileSide: 416, isSolidCollision: true, primaryColor: '#3b2f24', secondaryColor: '#524132', texturePattern: 'wood' },
  { id: 367, enumKey: 'DECAYING_LEAVES', name: 'decaying_leaves', category: 'Terrain', tileTop: 417, tileBottom: 2, tileSide: 417, isSolidCollision: true, primaryColor: '#473322', secondaryColor: '#5e442f', texturePattern: 'soil' },

  // Inferno & Provisional Portal Blocks (IDs 1568..1585, Tiles 500..522)
  { id: 1568, identifier: 'sc:inferno_portal', enumKey: 'INFERNO_PORTAL', name: 'portal_do_inferno', category: 'Utility', tileTop: 500, tileBottom: 500, tileSide: 500, isSolidCollision: true, transparent: true, primaryColor: '#59091c', secondaryColor: '#e63946', texturePattern: 'stone' },
  { id: 1569, identifier: 'sc:lava', enumKey: 'LAVA', name: 'lava', category: 'Nature', tileTop: 501, tileBottom: 501, tileSide: 501, isSolidCollision: false, primaryColor: '#de4d14', secondaryColor: '#fbbd23', texturePattern: 'stone' },
  { id: 1570, identifier: 'sc:hellstone', enumKey: 'HELLSTONE', name: 'pedra_infernal', category: 'Stone', tileTop: 502, tileBottom: 502, tileSide: 502, isSolidCollision: true, primaryColor: '#3b3f48', secondaryColor: '#535966', texturePattern: 'stone' },
  { id: 1585, identifier: 'sc:explosive_hellstone', enumKey: 'EXPLOSIVE_HELLSTONE', name: 'pedra_infernal_explosiva', category: 'Stone', tileTop: 522, tileBottom: 522, tileSide: 522, isSolidCollision: true, primaryColor: '#3b3f48', secondaryColor: '#ff851f', texturePattern: 'stone' },
  { id: 1571, identifier: 'sc:dark_basalt', enumKey: 'DARK_BASALT', name: 'basalto_escuro', category: 'Stone', tileTop: 503, tileBottom: 503, tileSide: 504, isSolidCollision: true, primaryColor: '#383b40', secondaryColor: '#4f5358', texturePattern: 'stone' },
  { id: 1572, identifier: 'sc:crimson_trunk', enumKey: 'CRIMSON_TRUNK', name: 'tronco_carmesim', category: 'Wood', tileTop: 505, tileBottom: 505, tileSide: 506, isSolidCollision: true, primaryColor: '#4a2e1b', secondaryColor: '#c92026', texturePattern: 'log_bark' },
  { id: 1573, identifier: 'sc:crimson_canopy', enumKey: 'CRIMSON_CANOPY', name: 'copa_carmesim', category: 'Foliage', tileTop: 507, tileBottom: 507, tileSide: 507, isFlora: false, isTransparentLeaves: true, transparent: true, isSolidCollision: true, primaryColor: '#a61919', secondaryColor: '#f56516', texturePattern: 'leaves' },
  { id: 1574, identifier: 'sc:volcanic_ash', enumKey: 'VOLCANIC_ASH', name: 'cinza_vulcanica', category: 'Terrain', tileTop: 508, tileBottom: 508, tileSide: 508, isSolidCollision: true, primaryColor: '#5c5956', secondaryColor: '#75716d', texturePattern: 'sand' },
  { id: 1575, identifier: 'sc:sulfur_crust', enumKey: 'SULFUR_CRUST', name: 'crosta_sulfurosa', category: 'Terrain', tileTop: 509, tileBottom: 509, tileSide: 509, isSolidCollision: true, primaryColor: '#4a3f35', secondaryColor: '#b3862c', texturePattern: 'stone' },
  { id: 1576, identifier: 'sc:sulfur_liquid', enumKey: 'SULFUR_LIQUID', name: 'liquido_de_enxofre', category: 'Nature', tileTop: 510, tileBottom: 510, tileSide: 510, isSolidCollision: false, primaryColor: '#b58d26', secondaryColor: '#e0bc3e', texturePattern: 'stone' },
  { id: 1577, identifier: 'sc:petrified_bone', enumKey: 'PETRIFIED_BONE', name: 'osso_petrificado', category: 'Stone', tileTop: 511, tileBottom: 511, tileSide: 512, isSolidCollision: true, primaryColor: '#d4d7dc', secondaryColor: '#484b52', texturePattern: 'stone' },
  { id: 1578, identifier: 'sc:abyssal_crystal', enumKey: 'ABYSSAL_CRYSTAL', name: 'cristal_abissal', category: 'Stone', tileTop: 513, tileBottom: 513, tileSide: 513, isSolidCollision: true, transparent: true, primaryColor: '#7ed4ff', secondaryColor: '#c48eff', texturePattern: 'stone' },
  { id: 1579, identifier: 'sc:crystallized_quartz', enumKey: 'CRYSTALLIZED_QUARTZ', name: 'quartzo_cristalizado', category: 'Stone', tileTop: 514, tileBottom: 514, tileSide: 514, isSolidCollision: true, primaryColor: '#f7f9ff', secondaryColor: '#e8f0ff', texturePattern: 'stone' },
  { id: 1580, identifier: 'sc:abyssal_grass_block', enumKey: 'ABYSSAL_GRASS_BLOCK', name: 'grama_abissal', category: 'Terrain', tileTop: 523, tileBottom: 524, tileSide: 525, isSolidCollision: true, primaryColor: '#266e46', secondaryColor: '#33302d', texturePattern: 'soil' },
  { id: 1587, identifier: 'sc:abyssal_dirt', enumKey: 'ABYSSAL_DIRT', name: 'terra_abissal', category: 'Terrain', tileTop: 524, tileBottom: 524, tileSide: 524, isSolidCollision: true, primaryColor: '#33302d', secondaryColor: '#3f3a37', texturePattern: 'soil' },
  { id: 1588, identifier: 'sc:abyssal_short_grass', enumKey: 'ABYSSAL_SHORT_GRASS', name: 'grama_abissal_baixa', category: 'Foliage', tileTop: 526, tileBottom: 526, tileSide: 526, isFlora: true, isSolidCollision: false, primaryColor: '#266e46', secondaryColor: '#399662', texturePattern: 'flora' },
  { id: 1589, identifier: 'sc:abyssal_medium_grass', enumKey: 'ABYSSAL_MEDIUM_GRASS', name: 'grama_abissal_media', category: 'Foliage', tileTop: 527, tileBottom: 527, tileSide: 527, isFlora: true, isSolidCollision: false, primaryColor: '#246942', secondaryColor: '#358f5b', texturePattern: 'flora' },
  { id: 1590, identifier: 'sc:abyssal_tall_grass', enumKey: 'ABYSSAL_TALL_GRASS', name: 'grama_abissal_alta', category: 'Foliage', tileTop: 528, tileBottom: 528, tileSide: 528, isFlora: true, isSolidCollision: false, primaryColor: '#1f5e3b', secondaryColor: '#3ca167', texturePattern: 'flora' },
  { id: 1591, identifier: 'sc:abyssal_trunk', enumKey: 'ABYSSAL_TRUNK', name: 'tronco_abissal', category: 'Wood', tileTop: 529, tileBottom: 529, tileSide: 530, isSolidCollision: true, primaryColor: '#3d3a28', secondaryColor: '#1aa36b', texturePattern: 'log_bark' },
  { id: 1592, identifier: 'sc:abyssal_canopy', enumKey: 'ABYSSAL_CANOPY', name: 'copa_abissal', category: 'Foliage', tileTop: 531, tileBottom: 531, tileSide: 531, isFlora: false, isTransparentLeaves: true, transparent: true, isSolidCollision: true, primaryColor: '#266e46', secondaryColor: '#8ee046', texturePattern: 'leaves' },
  { id: 1593, identifier: 'sc:crimson_grass_block', enumKey: 'CRIMSON_GRASS_BLOCK', name: 'grama_carmesim', category: 'Terrain', tileTop: 534, tileBottom: 535, tileSide: 536, isSolidCollision: true, primaryColor: '#991e17', secondaryColor: '#4f1814', texturePattern: 'soil' },
  { id: 1594, identifier: 'sc:crimson_dirt', enumKey: 'CRIMSON_DIRT', name: 'terra_carmesim', category: 'Terrain', tileTop: 535, tileBottom: 535, tileSide: 535, isSolidCollision: true, primaryColor: '#4f1814', secondaryColor: '#8f2e18', texturePattern: 'soil' },
  { id: 1595, identifier: 'sc:crimson_short_grass', enumKey: 'CRIMSON_SHORT_GRASS', name: 'grama_carmesim_baixa', category: 'Foliage', tileTop: 537, tileBottom: 537, tileSide: 537, isFlora: true, isSolidCollision: false, primaryColor: '#9e1c18', secondaryColor: '#f26a1b', texturePattern: 'flora' },
  { id: 1596, identifier: 'sc:crimson_medium_grass', enumKey: 'CRIMSON_MEDIUM_GRASS', name: 'grama_carmesim_media', category: 'Foliage', tileTop: 538, tileBottom: 538, tileSide: 538, isFlora: true, isSolidCollision: false, primaryColor: '#941916', secondaryColor: '#f26a1b', texturePattern: 'flora' },
  { id: 1597, identifier: 'sc:crimson_tall_grass', enumKey: 'CRIMSON_TALL_GRASS', name: 'grama_carmesim_alta', category: 'Foliage', tileTop: 539, tileBottom: 539, tileSide: 539, isFlora: true, isSolidCollision: false, primaryColor: '#871514', secondaryColor: '#f26a1b', texturePattern: 'flora' },
  { id: 1598, identifier: 'sc:mini_volcano', enumKey: 'MINI_VOLCANO', name: 'mini_vulcao', category: 'Stone', tileTop: 541, tileBottom: 502, tileSide: 540, isFlora: false, isSolidCollision: true, primaryColor: '#3b3f48', secondaryColor: '#ff5514', texturePattern: 'stone' },
  { id: 1599, identifier: 'sc:volcano_erupting_lava', enumKey: 'VOLCANO_ERUPTING_LAVA', name: 'lava_liquida_vulcanica', category: 'Nature', tileTop: 501, tileBottom: 501, tileSide: 542, isFlora: true, isSolidCollision: false, primaryColor: '#ff6a00', secondaryColor: '#1a1a1f', texturePattern: 'magma' },
  { id: 1581, identifier: 'sc:bioluminescent_flora', enumKey: 'BIOLUMINESCENT_FLORA', name: 'planta_bioluminescente', category: 'Foliage', tileTop: 516, tileBottom: 516, tileSide: 516, isFlora: true, isSolidCollision: false, primaryColor: '#781f21', secondaryColor: '#c45b35', texturePattern: 'flora' },
  { id: 1582, identifier: 'sc:fumarole_rock', enumKey: 'FUMAROLE_ROCK', name: 'rocha_fumegante', category: 'Stone', tileTop: 517, tileBottom: 517, tileSide: 517, isSolidCollision: true, primaryColor: '#3d3734', secondaryColor: '#8c6b32', texturePattern: 'stone' },
  { id: 1583, identifier: 'sc:blood_sand', enumKey: 'BLOOD_SAND', name: 'areia_sangrenta', category: 'Terrain', tileTop: 518, tileBottom: 518, tileSide: 518, isSolidCollision: true, primaryColor: '#836556', secondaryColor: '#967767', texturePattern: 'sand' },
  { id: 1584, identifier: 'sc:ferruginous_rock', enumKey: 'FERRUGINOUS_ROCK', name: 'rocha_ferruginosa', category: 'Stone', tileTop: 519, tileBottom: 519, tileSide: 519, isSolidCollision: true, primaryColor: '#593b30', secondaryColor: '#875b4d', texturePattern: 'stone' },
  { id: 1600, identifier: 'sc:blood', enumKey: 'BLOOD', name: 'sangue', category: 'Nature', tileTop: 544, tileBottom: 544, tileSide: 544, isSolidCollision: false, primaryColor: '#6e070b', secondaryColor: '#a30b12', texturePattern: 'stone' },
];

// Generate 108 3D Decomposing Corpse Body Part block variants (IDs 1601..1708):
// 9 anatomical parts (measured from the default Character.tsx model) x 4 cadaveric decomposition stages x 3 poses = 108 variants
const CORPSE_ANATOMY_TYPES = [
  'cabeca_cadaver',
  'cabeca_cranio_exposto',
  'tronco_cadaver',
  'tronco_costelas_abertas',
  'braco_direito_cadaver',
  'braco_esquerdo_cadaver',
  'perna_direita_cadaver',
  'perna_esquerda_cadaver',
  'busto_membro_cadaver',
] as const;

const CORPSE_DECAY_STAGES = [
  { suffix: 'livido', tileFlesh: 545, primaryColor: '#6e6368', secondaryColor: '#541217' },
  { suffix: 'putrefato', tileFlesh: 546, primaryColor: '#556352', secondaryColor: '#3b4738' },
  { suffix: 'mumificado', tileFlesh: 547, primaryColor: '#4f3a2d', secondaryColor: '#2e1f17' },
  { suffix: 'descarnado', tileFlesh: 548, primaryColor: '#8c2424', secondaryColor: '#c9beab' },
] as const;

const CORPSE_POSE_SUFFIXES = ['pose_a', 'pose_b', 'pose_c'] as const;

let corpseBlockNextId = 1601;
for (let aIdx = 0; aIdx < CORPSE_ANATOMY_TYPES.length; aIdx++) {
  const anatomy = CORPSE_ANATOMY_TYPES[aIdx];
  for (let dIdx = 0; dIdx < CORPSE_DECAY_STAGES.length; dIdx++) {
    const decay = CORPSE_DECAY_STAGES[dIdx];
    for (let pIdx = 0; pIdx < CORPSE_POSE_SUFFIXES.length; pIdx++) {
      const pose = CORPSE_POSE_SUFFIXES[pIdx];
      const id = corpseBlockNextId++;
      const variantNum = id - 1600;
      const name = `${anatomy}_${decay.suffix}_${pose}`;
      EXTENDED_BLOCK_DATA.push({
        id,
        identifier: `sc:${name}`,
        enumKey: `CORPSE_PART_${String(variantNum).padStart(3, '0')}`,
        name,
        category: 'Nature',
        tileTop: 548, // Blood-stained bone / cross-section
        tileBottom: 544, // Blood puddle base
        tileSide: decay.tileFlesh, // Decomposing corpse flesh texture
        isFlora: false,
        isSolidCollision: true,
        primaryColor: decay.primaryColor,
        secondaryColor: decay.secondaryColor,
        texturePattern: 'stone',
      });
    }
  }
}

for (const eb of EXTENDED_BLOCK_DATA) {
  if (!eb.identifier) {
    eb.identifier = `sc:${eb.name}`;
  }
}

for (let vIdx = 2; vIdx <= 9; vIdx++) {
  const id = 1707 + vIdx; // 1709..1716
  const tile = 549 + vIdx; // 551..558
  EXTENDED_BLOCK_DATA.push({
    id,
    identifier: `sc:explosive_hellstone_${vIdx}`,
    enumKey: `EXPLOSIVE_HELLSTONE_${vIdx}`,
    name: `pedra_infernal_explosiva_${vIdx}`,
    category: 'Stone',
    tileTop: tile,
    tileBottom: tile,
    tileSide: tile,
    isFlora: false,
    isSolidCollision: true,
    primaryColor: '#3b3f48',
    secondaryColor: '#535966',
    texturePattern: 'stone',
  });
}

// 16 Additional 3D Surface Pebble & Stone Cluster Variants (IDs 1717..1732)
const PEBBLE_3D_VARIANTS: ExtendedBlockItem[] = [
  { id: 1717, identifier: 'sc:granite_pebbles', enumKey: 'GRANITE_PEBBLES', name: 'pedrinhas_de_granito', category: 'Stone', tileTop: 10, tileBottom: 10, tileSide: 10, isFlora: true, isSolidCollision: false, primaryColor: '#966656', secondaryColor: '#b37d6b', texturePattern: 'stone' },
  { id: 1718, identifier: 'sc:diorite_pebbles', enumKey: 'DIORITE_PEBBLES', name: 'pedrinhas_de_diorito', category: 'Stone', tileTop: 11, tileBottom: 11, tileSide: 11, isFlora: true, isSolidCollision: false, primaryColor: '#bdbdbd', secondaryColor: '#e0e0e0', texturePattern: 'stone' },
  { id: 1719, identifier: 'sc:andesite_pebbles', enumKey: 'ANDESITE_PEBBLES', name: 'pedrinhas_de_andesito', category: 'Stone', tileTop: 12, tileBottom: 12, tileSide: 12, isFlora: true, isSolidCollision: false, primaryColor: '#787c7e', secondaryColor: '#94989c', texturePattern: 'stone' },
  { id: 1720, identifier: 'sc:slate_pebbles', enumKey: 'SLATE_PEBBLES', name: 'pedrinhas_de_ardosia', category: 'Stone', tileTop: 110, tileBottom: 110, tileSide: 110, isFlora: true, isSolidCollision: false, primaryColor: '#454a54', secondaryColor: '#5c6370', texturePattern: 'stone' },
  { id: 1721, identifier: 'sc:limestone_pebbles', enumKey: 'LIMESTONE_PEBBLES', name: 'pedrinhas_de_calcario', category: 'Stone', tileTop: 109, tileBottom: 109, tileSide: 109, isFlora: true, isSolidCollision: false, primaryColor: '#c7bfa8', secondaryColor: '#dfd8c4', texturePattern: 'stone' },
  { id: 1722, identifier: 'sc:basalt_pebbles', enumKey: 'BASALT_PEBBLES', name: 'pedrinhas_de_basalto', category: 'Stone', tileTop: 111, tileBottom: 111, tileSide: 111, isFlora: true, isSolidCollision: false, primaryColor: '#36393f', secondaryColor: '#4d5159', texturePattern: 'stone' },
  { id: 1723, identifier: 'sc:quartz_pebbles', enumKey: 'QUARTZ_PEBBLES', name: 'pedrinhas_de_quartzo', category: 'Stone', tileTop: 514, tileBottom: 112, tileSide: 514, isFlora: true, isSolidCollision: false, primaryColor: '#e8eef7', secondaryColor: '#ffffff', texturePattern: 'stone' },
  { id: 1724, identifier: 'sc:red_sandstone_pebbles', enumKey: 'RED_SANDSTONE_PEBBLES', name: 'pedrinhas_vermelhas', category: 'Stone', tileTop: 17, tileBottom: 17, tileSide: 18, isFlora: true, isSolidCollision: false, primaryColor: '#b55628', secondaryColor: '#cf6b38', texturePattern: 'stone' },
  { id: 1725, identifier: 'sc:river_pebbles', enumKey: 'RIVER_PEBBLES', name: 'seixos_de_rio', category: 'Stone', tileTop: 123, tileBottom: 123, tileSide: 123, isFlora: true, isSolidCollision: false, primaryColor: '#5c6b73', secondaryColor: '#7b8c96', texturePattern: 'stone' },
  { id: 1726, identifier: 'sc:volcanic_pebbles', enumKey: 'VOLCANIC_PEBBLES', name: 'pedrinhas_vulcanicas', category: 'Stone', tileTop: 502, tileBottom: 502, tileSide: 502, isFlora: true, isSolidCollision: false, primaryColor: '#3b3f48', secondaryColor: '#ff6a18', texturePattern: 'stone' },
  { id: 1727, identifier: 'sc:amber_pebbles', enumKey: 'AMBER_PEBBLES', name: 'pedrinhas_ocre', category: 'Stone', tileTop: 519, tileBottom: 519, tileSide: 519, isFlora: true, isSolidCollision: false, primaryColor: '#8c6239', secondaryColor: '#b8864d', texturePattern: 'stone' },
  { id: 1728, identifier: 'sc:glacial_pebbles', enumKey: 'GLACIAL_PEBBLES', name: 'pedrinhas_glaciais', category: 'Stone', tileTop: 7, tileBottom: 114, tileSide: 127, isFlora: true, isSolidCollision: false, primaryColor: '#8ab8e6', secondaryColor: '#d9ecff', texturePattern: 'stone' },
  { id: 1729, identifier: 'sc:shale_pebbles', enumKey: 'SHALE_PEBBLES', name: 'pedrinhas_de_xisto', category: 'Stone', tileTop: 120, tileBottom: 120, tileSide: 120, isFlora: true, isSolidCollision: false, primaryColor: '#4f5459', secondaryColor: '#697078', texturePattern: 'stone' },
  { id: 1730, identifier: 'sc:coral_pebbles', enumKey: 'CORAL_PEBBLES', name: 'seixos_costeiros', category: 'Stone', tileTop: 387, tileBottom: 393, tileSide: 387, isFlora: true, isSolidCollision: false, primaryColor: '#d6cbba', secondaryColor: '#f2e8d8', texturePattern: 'stone' },
  { id: 1731, identifier: 'sc:jungle_pebbles', enumKey: 'JUNGLE_PEBBLES', name: 'pedrinhas_tropicais', category: 'Stone', tileTop: 130, tileBottom: 125, tileSide: 130, isFlora: true, isSolidCollision: false, primaryColor: '#3d6e2e', secondaryColor: '#687565', texturePattern: 'stone' },
  { id: 1732, identifier: 'sc:meteorite_pebbles', enumKey: 'METEORITE_PEBBLES', name: 'fragmentos_de_meteorito', category: 'Stone', tileTop: 14, tileBottom: 14, tileSide: 14, isFlora: true, isSolidCollision: false, primaryColor: '#2d2f36', secondaryColor: '#5c4a3e', texturePattern: 'stone' },
];

for (const pv of PEBBLE_3D_VARIANTS) {
  EXTENDED_BLOCK_DATA.push(pv);
}

// 12 Additional 3D Stick & Branch Variants (IDs 1733..1744)
const STICK_BRANCH_3D_VARIANTS: ExtendedBlockItem[] = [
  { id: 1733, identifier: 'sc:oak_stick', enumKey: 'OAK_STICK', name: 'graveto_de_carvalho', category: 'Wood', tileTop: 28, tileBottom: 28, tileSide: 27, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#66492d', secondaryColor: '#8a6541', texturePattern: 'wood' },
  { id: 1734, identifier: 'sc:birch_stick', enumKey: 'BIRCH_STICK', name: 'graveto_de_betula', category: 'Wood', tileTop: 31, tileBottom: 31, tileSide: 30, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#dcd9d0', secondaryColor: '#a89f91', texturePattern: 'wood' },
  { id: 1735, identifier: 'sc:spruce_stick', enumKey: 'SPRUCE_STICK', name: 'graveto_de_pinheiro', category: 'Wood', tileTop: 34, tileBottom: 34, tileSide: 33, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#47301d', secondaryColor: '#63452b', texturePattern: 'wood' },
  { id: 1736, identifier: 'sc:jungle_stick', enumKey: 'JUNGLE_STICK', name: 'graveto_da_selva', category: 'Wood', tileTop: 40, tileBottom: 40, tileSide: 39, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#5c4628', secondaryColor: '#7a5f38', texturePattern: 'wood' },
  { id: 1737, identifier: 'sc:acacia_stick', enumKey: 'ACACIA_STICK', name: 'graveto_de_acacia', category: 'Wood', tileTop: 37, tileBottom: 37, tileSide: 36, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#696259', secondaryColor: '#ba6838', texturePattern: 'wood' },
  { id: 1738, identifier: 'sc:mossy_stick', enumKey: 'MOSSY_STICK', name: 'graveto_musgoso', category: 'Wood', tileTop: 52, tileBottom: 28, tileSide: 27, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#4c6b28', secondaryColor: '#59412a', texturePattern: 'wood' },
  { id: 1739, identifier: 'sc:snowy_branch', enumKey: 'SNOWY_BRANCH', name: 'galho_nevado', category: 'Wood', tileTop: 16, tileBottom: 34, tileSide: 33, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#d8e6f2', secondaryColor: '#4a3320', texturePattern: 'wood' },
  { id: 1740, identifier: 'sc:charred_branch', enumKey: 'CHARRED_BRANCH', name: 'galho_carbonizado', category: 'Wood', tileTop: 21, tileBottom: 21, tileSide: 21, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#2e2b29', secondaryColor: '#4a433e', texturePattern: 'wood' },
  { id: 1741, identifier: 'sc:forked_branch', enumKey: 'FORKED_BRANCH', name: 'galho_bifurcado', category: 'Wood', tileTop: 28, tileBottom: 28, tileSide: 27, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#5e4329', secondaryColor: '#7d5b3b', texturePattern: 'wood' },
  { id: 1742, identifier: 'sc:leafy_branch', enumKey: 'LEAFY_BRANCH', name: 'galho_com_folhas', category: 'Wood', tileTop: 52, tileBottom: 28, tileSide: 27, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#468229', secondaryColor: '#61452b', texturePattern: 'wood' },
  { id: 1743, identifier: 'sc:twig_cluster', enumKey: 'TWIG_CLUSTER', name: 'feixe_de_gravetos', category: 'Wood', tileTop: 28, tileBottom: 28, tileSide: 27, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#6e5034', secondaryColor: '#8c6947', texturePattern: 'wood' },
  { id: 1744, identifier: 'sc:driftwood_branch', enumKey: 'DRIFTWOOD_BRANCH', name: 'galho_flutuante', category: 'Wood', tileTop: 389, tileBottom: 389, tileSide: 390, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#8a8070', secondaryColor: '#aba08e', texturePattern: 'wood' },
];

for (const sb of STICK_BRANCH_3D_VARIANTS) {
  EXTENDED_BLOCK_DATA.push(sb);
}

// 8 Animal & Herd/Flock/Couple Spawn Items (IDs 1745..1752)
const ANIMAL_SPAWN_ITEMS: ExtendedBlockItem[] = [
  { id: 1745, identifier: 'sc:spawn_bull', enumKey: 'SPAWN_BULL', name: 'invocar_boi', category: 'Utility', tileTop: 28, tileBottom: 28, tileSide: 27, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#4a2314', secondaryColor: '#e7dec8', texturePattern: 'soil' },
  { id: 1746, identifier: 'sc:spawn_cow', enumKey: 'SPAWN_COW', name: 'invocar_vaca', category: 'Utility', tileTop: 16, tileBottom: 16, tileSide: 16, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#f8fafc', secondaryColor: '#f48fb1', texturePattern: 'soil' },
  { id: 1747, identifier: 'sc:spawn_cattle_herd', enumKey: 'SPAWN_CATTLE_HERD', name: 'invocar_bando_de_bois_e_vacas', category: 'Utility', tileTop: 28, tileBottom: 28, tileSide: 27, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#d97706', secondaryColor: '#3d1e12', texturePattern: 'soil' },
  { id: 1748, identifier: 'sc:spawn_rooster', enumKey: 'SPAWN_ROOSTER', name: 'invocar_galo', category: 'Utility', tileTop: 40, tileBottom: 40, tileSide: 39, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#ea580c', secondaryColor: '#dc2626', texturePattern: 'soil' },
  { id: 1749, identifier: 'sc:spawn_hen', enumKey: 'SPAWN_HEN', name: 'invocar_galinha', category: 'Utility', tileTop: 37, tileBottom: 37, tileSide: 36, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#9a3412', secondaryColor: '#ef4444', texturePattern: 'soil' },
  { id: 1750, identifier: 'sc:spawn_poultry_flock', enumKey: 'SPAWN_POULTRY_FLOCK', name: 'invocar_bando_de_galos_e_galinhas', category: 'Utility', tileTop: 40, tileBottom: 40, tileSide: 39, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#facc15', secondaryColor: '#dc2626', texturePattern: 'soil' },
  { id: 1751, identifier: 'sc:spawn_horse', enumKey: 'SPAWN_HORSE', name: 'invocar_cavalo', category: 'Utility', tileTop: 28, tileBottom: 28, tileSide: 27, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#6b2d14', secondaryColor: '#f8fafc', texturePattern: 'soil' },
  { id: 1752, identifier: 'sc:spawn_horse_couple', enumKey: 'SPAWN_HORSE_COUPLE', name: 'invocar_casal_de_cavalos', category: 'Utility', tileTop: 28, tileBottom: 28, tileSide: 27, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#d99b38', secondaryColor: '#f43f5e', texturePattern: 'soil' },
  { id: 1755, identifier: 'sc:spawn_npc', enumKey: 'SPAWN_NPC', name: 'invocar_npc', category: 'Utility', tileTop: 28, tileBottom: 28, tileSide: 27, isFlora: true, isSolidCollision: false, transparent: true, primaryColor: '#f59e0b', secondaryColor: '#1e3a8a', texturePattern: 'soil' },
];

for (const sp of ANIMAL_SPAWN_ITEMS) {
  EXTENDED_BLOCK_DATA.push(sp);
}

// Precious Subterranean Silver Ore (ID 1753, Tile 559)
EXTENDED_BLOCK_DATA.push({
  id: 1753,
  identifier: 'sc:silver_ore',
  enumKey: 'SILVER_ORE',
  name: 'minerio_de_prata',
  category: 'Stone',
  tileTop: 559,
  tileBottom: 559,
  tileSide: 559,
  isSolidCollision: true,
  primaryColor: '#cbd5e1',
  secondaryColor: '#f8fafc',
  texturePattern: 'stone',
});
