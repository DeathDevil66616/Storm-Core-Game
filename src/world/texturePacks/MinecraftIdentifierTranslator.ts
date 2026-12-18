/**
 * STORM CORE ENGINE — MINECRAFT IDENTIFIER TRANSLATOR
 * 
 * Camada de compatibilidade e tradução estrita de identificadores:
 * minecraft:<id> <-> sc:<id>
 * Preserva sourceNamespace, sourceId, targetNamespace, targetId.
 */

import { getBlock, BlockDef } from '../BlockRegistry';
import { OFFICIAL_NAMESPACE, MINECRAFT_NAMESPACE } from '../BlockStandards';

export interface IdentifierTranslation {
  sourceNamespace: 'minecraft';
  sourceId: string;
  sourceIdentifier: string; // "minecraft:grass_block"
  targetNamespace: 'sc';
  targetId: string;
  targetIdentifier: string; // "sc:grass_block"
  canonicalBlock?: BlockDef;
}

/**
 * Tabela de normalização para casos onde o nome canônico interno difere ligeiramente do Bedrock/Java.
 */
const MINECRAFT_TO_SC_CUSTOM_MAP: Record<string, string> = {
  'grass_block': 'grass',
  'grass': 'short_grass',
  'short_grass': 'short_grass',
  'tall_grass': 'tall_grass',
  'tallgrass': 'short_grass',
  'snow': 'snow_block',
  'snow_block': 'snow_block',
  'snow_layer': 'snow',
  'top_snow': 'snow',
  'grass_path': 'dirt_path',
  'dirt_path': 'dirt_path',
  'obsidian': 'obsidian',
  'sugar_cane': 'sugar_cane',
  'reeds': 'sugar_cane',
  'dead_bush': 'dead_bush',
  'deadbush': 'dead_bush',
  'dandelion': 'dandelion',
  'yellow_flower': 'dandelion',
  'poppy': 'poppy',
  'red_flower': 'poppy',
  'blue_orchid': 'blue_orchid',
  'allium': 'allium',
  'azure_bluet': 'azure_bluet',
  'red_tulip': 'red_tulip',
  'orange_tulip': 'orange_tulip',
  'white_tulip': 'white_tulip',
  'pink_tulip': 'pink_tulip',
  'tulip_red': 'red_tulip',
  'tulip_orange': 'orange_tulip',
  'tulip_white': 'white_tulip',
  'tulip_pink': 'pink_tulip',
  'oxeye_daisy': 'oxeye_daisy',
  'cornflower': 'cornflower',
  'lily_of_the_valley': 'lily_of_the_valley',
  'wither_rose': 'wither_rose',
  'sunflower': 'sunflower',
  'lilac': 'lilac',
  'rose_bush': 'rose_bush',
  'peony': 'peony',
  'red_mushroom': 'red_mushroom',
  'brown_mushroom': 'brown_mushroom',
  'fern': 'fern',
  'large_fern': 'large_fern',
  'cactus': 'cactus',
  'lily_pad': 'lily_pad',
  'waterlily': 'lily_pad',
  'moss_block': 'moss_block',
  'moss_carpet': 'moss_carpet',
  'oak_leaves': 'oak_leaves',
  'birch_leaves': 'birch_leaves',
  'spruce_leaves': 'spruce_leaves',
  'jungle_leaves': 'jungle_leaves',
  'acacia_leaves': 'acacia_leaves',
  'dark_oak_leaves': 'dark_oak_leaves',
  'mangrove_leaves': 'mangrove_leaves',
  'cherry_leaves': 'cherry_leaves',
  'azalea_leaves': 'azalea_leaves',
  'flowering_azalea_leaves': 'flowering_azalea_leaves',
  'pale_oak_leaves': 'pale_oak_leaves',
  'oak_log': 'oak_log',
  'birch_log': 'birch_log',
  'spruce_log': 'spruce_log',
  'jungle_log': 'jungle_log',
  'acacia_log': 'acacia_log',
  'dark_oak_log': 'dark_oak_log',
  'mangrove_log': 'mangrove_log',
  'cherry_log': 'cherry_log',
  'pale_oak_log': 'pale_oak_log',
  'crimson_stem': 'crimson_stem',
  'warped_stem': 'warped_stem',
  'brick_block': 'bricks',
  'stonebrick': 'stone_bricks',
  'nether_brick': 'nether_bricks',
  'red_nether_brick': 'red_nether_bricks',
  'end_bricks': 'end_stone_bricks',
  'quartz_block': 'quartz_block',
  'hardened_clay': 'terracotta',
  'stained_hardened_clay': 'terracotta',
  'slime': 'slime_block',
  'web': 'cobweb',
  'ice_packed': 'packed_ice',
  'magma': 'magma_block',
};

/**
 * Dicionário de variações de nomes de arquivos PNG em texture packs Bedrock e Java
 * para os IDs oficiais de blocos correspondentes.
 */
const TEXTURE_FILE_ALIASES: Record<string, string> = {
  // Grama e Terra
  'grass_top': 'grass_block',
  'grass_side': 'grass_block',
  'grass_carried': 'grass_block',
  'grass_side_carried': 'grass_block',
  'grass_side_overlay': 'grass_block',
  'grass_block_top': 'grass_block',
  'grass_block_side': 'grass_block',
  'grass_block_side_overlay': 'grass_block',
  'grass_block_snow': 'snowy_grass',
  'grass_side_snowed': 'snowy_grass',
  'dirt_path_top': 'dirt_path',
  'dirt_path_side': 'dirt_path',
  'grass_path_top': 'dirt_path',
  'grass_path_side': 'dirt_path',
  'farmland_wet': 'farmland',
  'farmland_dry': 'farmland',
  'farmland_moist': 'farmland',
  'podzol_top': 'podzol',
  'podzol_side': 'podzol',
  'dirt_podzol_top': 'podzol',
  'dirt_podzol_side': 'podzol',
  'mycelium_top': 'mycelium',
  'mycelium_side': 'mycelium',

  // Folhas de Árvores (Leaves)
  'leaves_oak': 'oak_leaves',
  'leaves_oak_opaque': 'oak_leaves',
  'leaves_oak_carried': 'oak_leaves',
  'leaves_birch': 'birch_leaves',
  'leaves_birch_opaque': 'birch_leaves',
  'leaves_birch_carried': 'birch_leaves',
  'leaves_spruce': 'spruce_leaves',
  'leaves_spruce_opaque': 'spruce_leaves',
  'leaves_spruce_carried': 'spruce_leaves',
  'leaves_jungle': 'jungle_leaves',
  'leaves_jungle_opaque': 'jungle_leaves',
  'leaves_jungle_carried': 'jungle_leaves',
  'leaves_acacia': 'acacia_leaves',
  'leaves_acacia_opaque': 'acacia_leaves',
  'leaves_acacia_carried': 'acacia_leaves',
  'leaves_big_oak': 'dark_oak_leaves',
  'leaves_big_oak_opaque': 'dark_oak_leaves',
  'leaves_big_oak_carried': 'dark_oak_leaves',
  'leaves_mangrove': 'mangrove_leaves',
  'leaves_cherry': 'cherry_leaves',
  'leaves_azalea': 'azalea_leaves',
  'leaves_flowering_azalea': 'flowering_azalea_leaves',

  // Plantas, Flores e Vegetação (Flora)
  'tallgrass': 'short_grass',
  'grass': 'short_grass',
  'short_grass': 'short_grass',
  'fern': 'fern',
  'double_plant_fern_bottom': 'large_fern',
  'double_plant_fern_top': 'large_fern',
  'double_plant_grass_bottom': 'tall_grass',
  'double_plant_grass_top': 'tall_grass',
  'tall_grass_bottom': 'tall_grass',
  'tall_grass_top': 'tall_grass',
  'large_fern_bottom': 'large_fern',
  'large_fern_top': 'large_fern',
  'flower_dandelion': 'dandelion',
  'flower_rose': 'poppy',
  'flower_blue_orchid': 'blue_orchid',
  'flower_allium': 'allium',
  'flower_houstonia': 'azure_bluet',
  'flower_tulip_red': 'red_tulip',
  'flower_tulip_orange': 'orange_tulip',
  'flower_tulip_white': 'white_tulip',
  'flower_tulip_pink': 'pink_tulip',
  'flower_oxeye_daisy': 'oxeye_daisy',
  'flower_cornflower': 'cornflower',
  'flower_lily_of_the_valley': 'lily_of_the_valley',
  'flower_wither_rose': 'wither_rose',
  'double_plant_sunflower_front': 'sunflower',
  'double_plant_sunflower_back': 'sunflower',
  'double_plant_sunflower_bottom': 'sunflower',
  'double_plant_sunflower_top': 'sunflower',
  'sunflower_front': 'sunflower',
  'sunflower_back': 'sunflower',
  'sunflower_bottom': 'sunflower',
  'sunflower_top': 'sunflower',
  'double_plant_syringa_bottom': 'lilac',
  'double_plant_syringa_top': 'lilac',
  'lilac_bottom': 'lilac',
  'lilac_top': 'lilac',
  'double_plant_rose_bottom': 'rose_bush',
  'double_plant_rose_top': 'rose_bush',
  'rose_bush_bottom': 'rose_bush',
  'rose_bush_top': 'rose_bush',
  'double_plant_paeonia_bottom': 'peony',
  'double_plant_paeonia_top': 'peony',
  'peony_bottom': 'peony',
  'peony_top': 'peony',
  'mushroom_red': 'red_mushroom',
  'mushroom_brown': 'brown_mushroom',
  'cactus_top': 'cactus',
  'cactus_side': 'cactus',
  'cactus_bottom': 'cactus',
  'reeds': 'sugar_cane',
  'sugar_cane': 'sugar_cane',
  'deadbush': 'dead_bush',
  'waterlily': 'lily_pad',
  'lily_pad': 'lily_pad',
  'vine': 'vine',
  ' bamboo_stalk': 'bamboo',
  'bamboo_stalk': 'bamboo',

  // Coberturas de solo e Neve
  'moss_block': 'moss_block',
  'moss_carpet': 'moss_carpet',
  'leaf_litter': 'leaf_litter',
  'snow': 'snow_block',
  'snow_block': 'snow_block',
  'ice_packed': 'packed_ice',

  // Pedras, Arenitos e Minérios
  'stone_granite': 'granite',
  'stone_granite_smooth': 'polished_granite',
  'stone_diorite': 'diorite',
  'stone_diorite_smooth': 'polished_diorite',
  'stone_andesite': 'andesite',
  'stone_andesite_smooth': 'polished_andesite',
  'cobblestone_mossy': 'mossy_cobblestone',
  'stonebrick': 'stone_bricks',
  'stonebrick_mossy': 'mossy_stone_bricks',
  'stonebrick_cracked': 'cracked_stone_bricks',
  'stonebrick_carved': 'chiseled_stone_bricks',
  'sandstone_normal': 'sandstone',
  'sandstone_top': 'sandstone',
  'sandstone_bottom': 'sandstone',
  'sandstone_carved': 'chiseled_sandstone',
  'sandstone_smooth': 'cut_sandstone',
  'red_sandstone_normal': 'red_sandstone',
  'red_sandstone_top': 'red_sandstone',
  'red_sandstone_bottom': 'red_sandstone',
  'red_sandstone_carved': 'chiseled_red_sandstone',
  'red_sandstone_smooth': 'cut_red_sandstone',
  'brick': 'bricks',
  'nether_brick': 'nether_bricks',
  'red_nether_brick': 'red_nether_bricks',
  'end_bricks': 'end_stone_bricks',
  'quartz_block_side': 'quartz_block',
  'quartz_block_top': 'quartz_block',
  'quartz_block_bottom': 'quartz_block',
  'quartz_block_chiseled': 'chiseled_quartz_block',
  'quartz_block_chiseled_top': 'chiseled_quartz_block',
  'quartz_block_lines': 'quartz_pillar',
  'quartz_block_lines_top': 'quartz_pillar',
  'prismarine_rough': 'prismarine',
  'prismarine_dark': 'dark_prismarine',
  'hardened_clay': 'terracotta',

  // Madeiras (Troncos e Tábuas)
  'log_oak': 'oak_log',
  'log_oak_top': 'oak_log',
  'log_spruce': 'spruce_log',
  'log_spruce_top': 'spruce_log',
  'log_birch': 'birch_log',
  'log_birch_top': 'birch_log',
  'log_jungle': 'jungle_log',
  'log_jungle_top': 'jungle_log',
  'log_acacia': 'acacia_log',
  'log_acacia_top': 'acacia_log',
  'log_big_oak': 'dark_oak_log',
  'log_big_oak_top': 'dark_oak_log',
  'planks_oak': 'oak_planks',
  'planks_spruce': 'spruce_planks',
  'planks_birch': 'birch_planks',
  'planks_jungle': 'jungle_planks',
  'planks_acacia': 'acacia_planks',
  'planks_big_oak': 'dark_oak_planks',
  'stripped_oak_log': 'stripped_oak_log',
  'stripped_oak_log_top': 'stripped_oak_log',
  'stripped_spruce_log': 'stripped_spruce_log',
  'stripped_spruce_log_top': 'stripped_spruce_log',
  'stripped_birch_log': 'stripped_birch_log',
  'stripped_birch_log_top': 'stripped_birch_log',
  'stripped_jungle_log': 'stripped_jungle_log',
  'stripped_jungle_log_top': 'stripped_jungle_log',
  'stripped_acacia_log': 'stripped_acacia_log',
  'stripped_acacia_log_top': 'stripped_acacia_log',
  'stripped_dark_oak_log': 'stripped_dark_oak_log',
  'stripped_dark_oak_log_top': 'stripped_dark_oak_log',
  'stripped_mangrove_log': 'stripped_mangrove_log',
  'stripped_mangrove_log_top': 'stripped_mangrove_log',
  'stripped_cherry_log': 'stripped_cherry_log',
  'stripped_cherry_log_top': 'stripped_cherry_log',
  'crimson_stem': 'crimson_stem',
  'crimson_stem_top': 'crimson_stem',
  'warped_stem': 'warped_stem',
  'warped_stem_top': 'warped_stem',

  // Líquidos
  'water_still': 'water',
  'water_flow': 'water',
  'water_overlay': 'water',
  'lava_still': 'lava',
  'lava_flow': 'lava',

  // Vidros
  'glass_pane_top': 'glass',

  // TNT e Utilitários
  'tnt_top': 'tnt',
  'tnt_bottom': 'tnt',
  'tnt_side': 'tnt',
  'bookshelf': 'bookshelf',
  'crafting_table_top': 'crafting_table',
  'crafting_table_front': 'crafting_table',
  'crafting_table_side': 'crafting_table',
  'furnace_front': 'furnace',
  'furnace_front_off': 'furnace',
  'furnace_front_on': 'lit_furnace',
  'furnace_side': 'furnace',
  'furnace_top': 'furnace',
  'melon_side': 'melon',
  'melon_top': 'melon',
  'pumpkin_side': 'pumpkin',
  'pumpkin_top': 'pumpkin',
  'pumpkin_face_off': 'carved_pumpkin',
  'pumpkin_face_on': 'jack_o_lantern',
  'hay_block_side': 'hay_block',
  'hay_block_top': 'hay_block',
  'bone_block_side': 'bone_block',
  'bone_block_top': 'bone_block',
  'basalt_side': 'basalt',
  'basalt_top': 'basalt',
  'polished_basalt_side': 'polished_basalt',
  'polished_basalt_top': 'polished_basalt',
};

export class MinecraftIdentifierTranslator {
  /**
   * Traduz um identificador do Minecraft ("minecraft:grass_block" ou "grass_block")
   * para uma estrutura canônica do Storm Core.
   */
  public static translate(rawMinecraftId: string): IdentifierTranslation {
    let clean = rawMinecraftId.toLowerCase().trim();
    if (clean.startsWith(`${MINECRAFT_NAMESPACE}:`)) {
      clean = clean.slice(MINECRAFT_NAMESPACE.length + 1);
    }
    if (clean.startsWith(`${OFFICIAL_NAMESPACE}:`)) {
      clean = clean.slice(OFFICIAL_NAMESPACE.length + 1);
    }

    const sourceId = clean;
    const sourceIdentifier = `${MINECRAFT_NAMESPACE}:${sourceId}`;

    // Determina o targetId no Storm Core
    let targetId = sourceId;
    if (MINECRAFT_TO_SC_CUSTOM_MAP[sourceId]) {
      targetId = MINECRAFT_TO_SC_CUSTOM_MAP[sourceId];
    }

    const targetIdentifier = `${OFFICIAL_NAMESPACE}:${targetId}`;
    
    // Tenta resolver para um bloco real do jogo
    let canonicalBlock = getBlock(targetIdentifier);
    if (!canonicalBlock) {
      canonicalBlock = getBlock(sourceId);
    }
    if (!canonicalBlock && MINECRAFT_TO_SC_CUSTOM_MAP[sourceId]) {
      canonicalBlock = getBlock(`${OFFICIAL_NAMESPACE}:${MINECRAFT_TO_SC_CUSTOM_MAP[sourceId]}`);
    }

    return {
      sourceNamespace: 'minecraft',
      sourceId,
      sourceIdentifier,
      targetNamespace: 'sc',
      targetId,
      targetIdentifier,
      canonicalBlock,
    };
  }

  /**
   * Extrai o nome base do bloco e a face a partir do nome de um arquivo de textura.
   * Exemplo:
   * "grass_block_top.png" -> { blockName: "grass_block", face: "top" }
   * "stone.png" -> { blockName: "stone", face: "all" }
   * "furnace_front.png" -> { blockName: "furnace", face: "north" }
   */
  public static parseTextureFilename(filenameOrPath: string): {
    blockName: string;
    face: 'top' | 'bottom' | 'side' | 'north' | 'south' | 'east' | 'west' | 'all';
    rawStem: string;
  } {
    let clean = filenameOrPath.toLowerCase().trim().replace(/\\/g, '/');
    const lastSlash = clean.lastIndexOf('/');
    if (lastSlash >= 0) {
      clean = clean.slice(lastSlash + 1);
    }
    if (clean.endsWith('.png')) {
      clean = clean.slice(0, -4);
    }

    const rawStem = clean;

    // Checar aliases diretos de textura
    if (TEXTURE_FILE_ALIASES[rawStem]) {
      const mapped = TEXTURE_FILE_ALIASES[rawStem];
      const face = this.extractFaceSuffix(rawStem);
      return { blockName: mapped, face, rawStem };
    }

    // Padrões invertidos clássicos do Bedrock / Java legado (wool_colored_*, concrete_*, hardened_clay_stained_*, glass_*)
    const normalizeBedrockColor = (c: string) => (c === 'silver' ? 'light_gray' : c);
    if (rawStem.startsWith('wool_colored_')) {
      const color = normalizeBedrockColor(rawStem.slice('wool_colored_'.length));
      return { blockName: `${color}_wool`, face: 'all', rawStem };
    }
    if (rawStem.startsWith('hardened_clay_stained_')) {
      const color = normalizeBedrockColor(rawStem.slice('hardened_clay_stained_'.length));
      return { blockName: `${color}_terracotta`, face: 'all', rawStem };
    }
    if (rawStem.startsWith('concrete_powder_')) {
      const color = normalizeBedrockColor(rawStem.slice('concrete_powder_'.length));
      return { blockName: `${color}_concrete_powder`, face: 'all', rawStem };
    }
    if (rawStem.startsWith('concrete_')) {
      const color = normalizeBedrockColor(rawStem.slice('concrete_'.length));
      return { blockName: `${color}_concrete`, face: 'all', rawStem };
    }
    if (rawStem.startsWith('glazed_terracotta_')) {
      const color = normalizeBedrockColor(rawStem.slice('glazed_terracotta_'.length));
      return { blockName: `${color}_glazed_terracotta`, face: 'all', rawStem };
    }
    if (rawStem.startsWith('glass_pane_top_')) {
      const color = normalizeBedrockColor(rawStem.slice('glass_pane_top_'.length));
      return { blockName: `${color}_stained_glass_pane`, face: 'top', rawStem };
    }
    if (rawStem.startsWith('glass_') && rawStem !== 'glass_pane_top') {
      const color = normalizeBedrockColor(rawStem.slice('glass_'.length));
      const validColors = ['white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'gray', 'light_gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'];
      if (validColors.includes(color)) {
        return { blockName: `${color}_stained_glass`, face: 'all', rawStem };
      }
    }

    // Identificar sufixos comuns de face
    const face = this.extractFaceSuffix(rawStem);
    let blockName = rawStem;

    if (face === 'top') {
      blockName = rawStem.replace(/(_top|_up|_end)$/, '');
    } else if (face === 'bottom') {
      blockName = rawStem.replace(/(_bottom|_down)$/, '');
    } else if (face === 'side') {
      blockName = rawStem.replace(/(_side|_side_carried|_side_overlay|_side_snowed|_normal)$/, '');
    } else if (face === 'north') {
      blockName = rawStem.replace(/(_front|_front_off|_front_on|_north)$/, '');
    } else if (face === 'south') {
      blockName = rawStem.replace(/(_back|_south)$/, '');
    } else if (face === 'east') {
      blockName = rawStem.replace(/(_east)$/, '');
    } else if (face === 'west') {
      blockName = rawStem.replace(/(_west)$/, '');
    }

    if (TEXTURE_FILE_ALIASES[blockName]) {
      blockName = TEXTURE_FILE_ALIASES[blockName];
    }

    return { blockName, face, rawStem };
  }

  private static extractFaceSuffix(stem: string): 'top' | 'bottom' | 'side' | 'north' | 'south' | 'east' | 'west' | 'all' {
    if (stem === 'grass_carried' || stem.endsWith('_top') || stem.endsWith('_up') || stem.endsWith('_end')) return 'top';
    if (stem.endsWith('_bottom') || stem.endsWith('_down')) return 'bottom';
    if (
      stem.endsWith('_side') ||
      stem.endsWith('_side_carried') ||
      stem.endsWith('_side_overlay') ||
      stem.endsWith('_side_snowed') ||
      stem === 'grass_block_snow' ||
      stem === 'sandstone_normal' ||
      stem === 'red_sandstone_normal'
    ) {
      return 'side';
    }
    if (stem.endsWith('_front') || stem.endsWith('_front_off') || stem.endsWith('_front_on') || stem.endsWith('_north')) return 'north';
    if (stem.endsWith('_back') || stem.endsWith('_south')) return 'south';
    if (stem.endsWith('_east')) return 'east';
    if (stem.endsWith('_west')) return 'west';
    return 'all';
  }
}
