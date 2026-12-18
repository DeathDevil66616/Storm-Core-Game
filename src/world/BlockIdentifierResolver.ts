/**
 * STORM CORE ENGINE — IDENTIFIER RESOLVER & ALIAS MAPPING
 * 
 * Camada de resolução de identificadores que normaliza solicitações,
 * preserva o namespace oficial "sc:" e provê interoperabilidade com a
 * estrutura e nomes de blocos do Minecraft (ex: minecraft:grass_block -> sc:grass).
 */

import { OFFICIAL_NAMESPACE, MINECRAFT_NAMESPACE } from './BlockStandards';

/**
 * Tabela de mapeamentos estáticos entre nomes do Minecraft e os identificadores canônicos do Storm Core.
 */
const MINECRAFT_TO_STORM_CORE_ALIASES: Record<string, string> = {
  // Terreno Básico
  'grass_block': 'sc:grass',
  'dirt': 'sc:dirt',
  'coarse_dirt': 'sc:coarse_dirt',
  'podzol': 'sc:podzol',
  'mycelium': 'sc:mycelium',
  'dirt_path': 'sc:dirt_path',
  'grass_path': 'sc:dirt_path',
  'farmland': 'sc:farmland',
  'rooted_dirt': 'sc:rooted_dirt',
  'stone': 'sc:stone',
  'cobblestone': 'sc:cobblestone',
  'mossy_cobblestone': 'sc:mossy_cobblestone',
  'bedrock': 'sc:bedrock',
  'sand': 'sc:sand',
  'red_sand': 'sc:red_sand',
  'gravel': 'sc:gravel',
  'clay': 'sc:clay',
  'mud': 'sc:mud',
  'packed_mud': 'sc:packed_mud',
  'mud_bricks': 'sc:mud_bricks',
  'ice': 'sc:ice',
  'packed_ice': 'sc:packed_ice',
  'blue_ice': 'sc:blue_ice',
  'snow': 'sc:snow',
  'snow_layer': 'sc:snow',
  'snow_block': 'sc:snow_block',

  // Rochas e Pedras
  'granite': 'sc:granite',
  'polished_granite': 'sc:polished_granite',
  'diorite': 'sc:diorite',
  'polished_diorite': 'sc:polished_diorite',
  'andesite': 'sc:andesite',
  'polished_andesite': 'sc:polished_andesite',
  'tuff': 'sc:tuff',
  'calcite': 'sc:calcite',
  'deepslate': 'sc:deepslate',
  'cobbled_deepslate': 'sc:cobbled_deepslate',
  'sandstone': 'sc:sandstone',
  'red_sandstone': 'sc:red_sandstone',
  'terracotta': 'sc:terracotta',
  'hardened_clay': 'sc:terracotta',
  'basalt': 'sc:basalt',
  'smooth_basalt': 'sc:smooth_basalt',
  'blackstone': 'sc:blackstone',
  'obsidian': 'sc:obsidian',
  'obsidian_natural': 'sc:obsidiana_infernal',
  'obsidiana_natural': 'sc:obsidiana_infernal',
  'obsidiana_infernal': 'sc:obsidiana_infernal',
  'infernal_obsidian': 'sc:obsidiana_infernal',
  'crying_obsidian': 'sc:crying_obsidian',
  'portal': 'sc:inferno_portal',
  'inferno_portal': 'sc:inferno_portal',
  'portal_do_inferno': 'sc:inferno_portal',
  'portal_inferno': 'sc:inferno_portal',
  'nether_portal': 'sc:inferno_portal',
  'brick_block': 'sc:bricks',
  'bricks': 'sc:bricks',
  'stonebrick': 'sc:stone_bricks',
  'stone_bricks': 'sc:stone_bricks',
  'nether_brick': 'sc:nether_bricks',
  'nether_bricks': 'sc:nether_bricks',
  'red_nether_brick': 'sc:red_nether_bricks',
  'end_bricks': 'sc:end_stone_bricks',
  'end_stone': 'sc:end_stone',
  'quartz_block': 'sc:quartz_block',
  'crystallized_quartz': 'sc:crystallized_quartz',
  'quartzo_cristalizado': 'sc:crystallized_quartz',
  'quarto_cristalizado': 'sc:crystallized_quartz',
  'sulfur_liquid': 'sc:sulfur_liquid',
  'sulfur_fluid': 'sc:sulfur_liquid',
  'liquido_de_enxofre': 'sc:sulfur_liquid',
  'fluido_de_enxofre': 'sc:sulfur_liquid',
  'liquido_sulfuroso': 'sc:sulfur_liquid',
  'abyssal_grass_block': 'sc:abyssal_grass_block',
  'grama_abissal': 'sc:abyssal_grass_block',
  'abyssal_moss': 'sc:abyssal_grass_block',
  'musgo_abissal': 'sc:abyssal_grass_block',
  'abyssal_dirt': 'sc:abyssal_dirt',
  'terra_abissal': 'sc:abyssal_dirt',
  'abyssal_short_grass': 'sc:abyssal_short_grass',
  'grama_abissal_baixa': 'sc:abyssal_short_grass',
  'abyssal_medium_grass': 'sc:abyssal_medium_grass',
  'grama_abissal_media': 'sc:abyssal_medium_grass',
  'abyssal_tall_grass': 'sc:abyssal_tall_grass',
  'grama_abissal_alta': 'sc:abyssal_tall_grass',
  'abyssal_trunk': 'sc:abyssal_trunk',
  'tronco_abissal': 'sc:abyssal_trunk',
  'abyssal_canopy': 'sc:abyssal_canopy',
  'copa_abissal': 'sc:abyssal_canopy',
  'crimson_grass_block': 'sc:crimson_grass_block',
  'grama_carmesim': 'sc:crimson_grass_block',
  'crimson_dirt': 'sc:crimson_dirt',
  'terra_carmesim': 'sc:crimson_dirt',
  'crimson_short_grass': 'sc:crimson_short_grass',
  'grama_carmesim_baixa': 'sc:crimson_short_grass',
  'crimson_medium_grass': 'sc:crimson_medium_grass',
  'grama_carmesim_media': 'sc:crimson_medium_grass',
  'crimson_tall_grass': 'sc:crimson_tall_grass',
  'grama_carmesim_alta': 'sc:crimson_tall_grass',
  'mini_volcano': 'sc:mini_volcano',
  'mini_vulcao': 'sc:mini_volcano',
  'volcano_erupting_lava': 'sc:volcano_erupting_lava',
  'lava_liquida_vulcanica': 'sc:volcano_erupting_lava',

  // Madeiras & Folhagens
  'oak_log': 'sc:oak_log',
  'oak_leaves': 'sc:oak_leaves',
  'oak_planks': 'sc:oak_planks',
  'birch_log': 'sc:birch_log',
  'birch_leaves': 'sc:birch_leaves',
  'birch_planks': 'sc:birch_planks',
  'spruce_log': 'sc:spruce_log',
  'spruce_leaves': 'sc:spruce_leaves',
  'spruce_planks': 'sc:spruce_planks',
  'acacia_log': 'sc:acacia_log',
  'acacia_leaves': 'sc:acacia_leaves',
  'acacia_planks': 'sc:acacia_planks',
  'jungle_log': 'sc:jungle_log',
  'jungle_leaves': 'sc:jungle_leaves',
  'jungle_planks': 'sc:jungle_planks',
  'dark_oak_log': 'sc:dark_oak_log',
  'dark_oak_leaves': 'sc:dark_oak_leaves',
  'dark_oak_planks': 'sc:dark_oak_planks',
  'mangrove_log': 'sc:mangrove_log',
  'mangrove_leaves': 'sc:mangrove_leaves',
  'mangrove_planks': 'sc:mangrove_planks',
  'cherry_log': 'sc:cherry_log',
  'cherry_leaves': 'sc:cherry_leaves',
  'cherry_planks': 'sc:cherry_planks',
  'azalea_leaves': 'sc:azalea_leaves',
  'flowering_azalea_leaves': 'sc:flowering_azalea_leaves',
  'crimson_stem': 'sc:crimson_stem',
  'crimson_planks': 'sc:crimson_planks',
  'warped_stem': 'sc:warped_stem',
  'warped_planks': 'sc:warped_planks',
  'bamboo_planks': 'sc:bamboo_planks',
  'bamboo_block': 'sc:bamboo_block',
  'glass': 'sc:glass',

  // Folhagens & Flora
  'short_grass': 'sc:short_grass',
  'tall_grass': 'sc:tall_grass',
  'tallgrass': 'sc:tall_grass',
  'fern': 'sc:fern',
  'large_fern': 'sc:large_fern',
  'dead_bush': 'sc:dead_bush',
  'deadbush': 'sc:dead_bush',
  'cactus': 'sc:cactus',
  'sugar_cane': 'sc:sugar_cane',
  'reeds': 'sc:sugar_cane',
  'lily_pad': 'sc:lily_pad',
  'waterlily': 'sc:lily_pad',
  'dandelion': 'sc:dandelion',
  'yellow_flower': 'sc:dandelion',
  'poppy': 'sc:poppy',
  'red_flower': 'sc:poppy',
  'blue_orchid': 'sc:blue_orchid',
  'allium': 'sc:allium',
  'azure_bluet': 'sc:azure_bluet',
  'red_tulip': 'sc:red_tulip',
  'tulip_red': 'sc:red_tulip',
  'orange_tulip': 'sc:orange_tulip',
  'tulip_orange': 'sc:orange_tulip',
  'white_tulip': 'sc:white_tulip',
  'tulip_white': 'sc:white_tulip',
  'pink_tulip': 'sc:pink_tulip',
  'tulip_pink': 'sc:pink_tulip',
  'oxeye_daisy': 'sc:oxeye_daisy',
  'cornflower': 'sc:cornflower',
  'lily_of_the_valley': 'sc:lily_of_the_valley',
  'wither_rose': 'sc:wither_rose',
  'sunflower': 'sc:sunflower',
  'lilac': 'sc:lilac',
  'rose_bush': 'sc:rose_bush',
  'peony': 'sc:peony',
  'red_mushroom': 'sc:red_mushroom',
  'brown_mushroom': 'sc:brown_mushroom',
  'moss_block': 'sc:moss_block',
  'moss_carpet': 'sc:moss_carpet',
  'vine': 'sc:vine',
  'cobweb': 'sc:cobweb',
  'web': 'sc:cobweb',

  // Fluidos & Especiais
  'water': 'sc:water',
  'flowing_water': 'sc:water',
  'liquido_de_sulfur': 'sc:sulfur_liquid',
  'fluido_de_sulfur': 'sc:sulfur_liquid',
  'sponge': 'sc:sponge',
  'torch': 'sc:torch',
  'campfire': 'sc:campfire',
  'fogueira': 'sc:campfire',
  'camping_tent': 'sc:camping_tent',
  'tent': 'sc:camping_tent',
  'barraca': 'sc:camping_tent',
  'air': 'sc:air',
};

/**
 * Tabela de mapeamento inverso para quando um asset do Minecraft for inspecionado.
 */
const STORM_CORE_TO_MINECRAFT_EQUIVALENTS: Record<string, string> = {
  'sc:grass': 'minecraft:grass_block',
  'sc:short_grass': 'minecraft:short_grass',
  'sc:tall_grass': 'minecraft:tall_grass',
  'sc:fern': 'minecraft:fern',
  'sc:large_fern': 'minecraft:large_fern',
  'sc:dead_bush': 'minecraft:dead_bush',
  'sc:cactus': 'minecraft:cactus',
  'sc:sugar_cane': 'minecraft:sugar_cane',
  'sc:dirt': 'minecraft:dirt',
  'sc:coarse_dirt': 'minecraft:coarse_dirt',
  'sc:stone': 'minecraft:stone',
  'sc:bedrock': 'minecraft:bedrock',
  'sc:sand': 'minecraft:sand',
  'sc:red_sand': 'minecraft:red_sand',
  'sc:gravel': 'minecraft:gravel',
  'sc:clay': 'minecraft:clay',
  'sc:mud': 'minecraft:mud',
  'sc:ice': 'minecraft:ice',
  'sc:snow': 'minecraft:snow',
  'sc:snow_block': 'minecraft:snow_block',
  'sc:granite': 'minecraft:granite',
  'sc:diorite': 'minecraft:diorite',
  'sc:andesite': 'minecraft:andesite',
  'sc:tuff': 'minecraft:tuff',
  'sc:deepslate': 'minecraft:deepslate',
  'sc:sandstone': 'minecraft:sandstone',
  'sc:red_sandstone': 'minecraft:red_sandstone',
  'sc:terracotta': 'minecraft:terracotta',
  'sc:basalt': 'minecraft:basalt',
  'sc:oak_log': 'minecraft:oak_log',
  'sc:oak_leaves': 'minecraft:oak_leaves',
  'sc:oak_planks': 'minecraft:oak_planks',
  'sc:birch_log': 'minecraft:birch_log',
  'sc:birch_leaves': 'minecraft:birch_leaves',
  'sc:spruce_log': 'minecraft:spruce_log',
  'sc:spruce_leaves': 'minecraft:spruce_leaves',
  'sc:acacia_log': 'minecraft:acacia_log',
  'sc:acacia_leaves': 'minecraft:acacia_leaves',
  'sc:jungle_log': 'minecraft:jungle_log',
  'sc:jungle_leaves': 'minecraft:jungle_leaves',
  'sc:glass': 'minecraft:glass',
  'sc:water': 'minecraft:water',
  'sc:sponge': 'minecraft:sponge',
  'sc:torch': 'minecraft:torch',
  'sc:air': 'minecraft:air',
};

// Aliases dinâmicos registrados em tempo de execução (ex: por mods ou texture packs)
const dynamicAliasMap = new Map<string, string>();

/**
 * Registra um alias dinâmico apontando para um identificador oficial do Storm Core.
 * Exemplo: registerIdentifierAlias('minecraft:my_block', 'sc:stone');
 */
export function registerIdentifierAlias(alias: string, canonicalScIdentifier: string): void {
  const normAlias = alias.toLowerCase().trim();
  const normTarget = canonicalScIdentifier.toLowerCase().trim();
  dynamicAliasMap.set(normAlias, normTarget);
}

/**
 * Remove a extensão .png e caminhos de textura comuns de pacotes (ex: "assets/minecraft/textures/block/stone.png" -> "stone")
 */
export function stripTextureFilename(filenameOrPath: string): string {
  let clean = filenameOrPath.toLowerCase().trim();
  clean = clean.replace(/\\/g, '/');
  // Se for caminho completo de texture pack: assets/minecraft/textures/block/xxx.png
  const lastSlash = clean.lastIndexOf('/');
  if (lastSlash >= 0) {
    clean = clean.slice(lastSlash + 1);
  }
  if (clean.endsWith('.png')) {
    clean = clean.slice(0, -4);
  }
  return clean;
}

/**
 * Resolve qualquer identificador bruto (ex: "minecraft:grass_block", "grass_block", "sc:stone", "stone")
 * para o identificador oficial do Storm Core ("sc:...").
 */
export function resolveToStormCoreIdentifier(rawIdentifier: string): string {
  if (!rawIdentifier) return `${OFFICIAL_NAMESPACE}:air`;

  const input = rawIdentifier.toLowerCase().trim();

  // 1. Alias dinâmico explícito
  if (dynamicAliasMap.has(input)) {
    return dynamicAliasMap.get(input)!;
  }

  // 2. Se já possuir o namespace oficial "sc:"
  if (input.startsWith(`${OFFICIAL_NAMESPACE}:`)) {
    // Normalizações de variantes de nomes comuns
    const plain = input.slice(OFFICIAL_NAMESPACE.length + 1);
    if (plain === 'grass_block') return 'sc:grass';
    return input;
  }

  // 3. Se possuir o namespace "minecraft:"
  if (input.startsWith(`${MINECRAFT_NAMESPACE}:`)) {
    const plain = input.slice(MINECRAFT_NAMESPACE.length + 1);
    if (MINECRAFT_TO_STORM_CORE_ALIASES[plain]) {
      return MINECRAFT_TO_STORM_CORE_ALIASES[plain];
    }
    // Mapeamento padrão: minecraft:xxx -> sc:xxx
    return `${OFFICIAL_NAMESPACE}:${plain}`;
  }

  // 4. Se for nome sem namespace (ex: "grass_block", "stone")
  if (MINECRAFT_TO_STORM_CORE_ALIASES[input]) {
    return MINECRAFT_TO_STORM_CORE_ALIASES[input];
  }

  // Default: prefixar com namespace oficial
  return `${OFFICIAL_NAMESPACE}:${input}`;
}

/**
 * Retorna o equivalente conceitual no namespace "minecraft:" para referência ou exportação.
 */
export function toMinecraftEquivalent(scIdentifier: string): string {
  const norm = scIdentifier.toLowerCase().trim();
  if (STORM_CORE_TO_MINECRAFT_EQUIVALENTS[norm]) {
    return STORM_CORE_TO_MINECRAFT_EQUIVALENTS[norm];
  }
  const plain = norm.startsWith('sc:') ? norm.slice(3) : norm;
  return `minecraft:${plain}`;
}
