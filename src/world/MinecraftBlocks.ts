import type { BlockDef } from './BlockRegistry';
import { MINECRAFT_FOLIAGE_BLOCKS } from './blocks/MinecraftFoliageBlocks';
import { MINECRAFT_NATURE_BLOCKS } from './blocks/MinecraftNatureBlocks';
import { MINECRAFT_STONE_BLOCKS } from './blocks/MinecraftStoneBlocks';
import { MINECRAFT_TERRAIN_BLOCKS } from './blocks/MinecraftTerrainBlocks';
import { MINECRAFT_UTILITY_BLOCKS } from './blocks/MinecraftUtilityBlocks';
import { MINECRAFT_WOOD_BLOCKS } from './blocks/MinecraftWoodBlocks';

/**
 * MINECRAFT EXPANSION BLOCKS
 * Catálogo consolidado preservando exatamente o namespace sc:, o padrão 1x1x1 e a ordenação por ID.
 */
export const MINECRAFT_ADDITIONAL_BLOCKS: BlockDef[] = [
  ...MINECRAFT_FOLIAGE_BLOCKS,
  ...MINECRAFT_NATURE_BLOCKS,
  ...MINECRAFT_STONE_BLOCKS,
  ...MINECRAFT_TERRAIN_BLOCKS,
  ...MINECRAFT_UTILITY_BLOCKS,
  ...MINECRAFT_WOOD_BLOCKS,
].sort((a, b) => a.id - b.id);
