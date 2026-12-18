import { FastNoise2D } from './noise';
import { registerSeedChangeListener, deriveSeed } from './seed';
import { getWorldGenerationConfig, registerWorldGenConfigListener } from './WorldSettings';

/**
 * CONFIGURAÇÃO GEOGRÁFICA E AMBIENTAL DOS 14 REINOS DE STORM CORE
 *
 * Sistema continental único e contínuo:
 * - Os 14 territórios formam uma mesma massa continental coerente, sem fronteiras
 *   quadradas, muros climáticos ou cortes artificiais.
 * - Todas as diferenças regionais (clima, relevo, hidrografia, litoral, solos,
 *   geologia, minérios e distribuição da vegetação já existente) são avaliadas
 *   por campos gaussianos suavizados com distorção orgânica (domain warping).
 * - ZERO novos blocos, texturas, árvores ou plantas foram adicionados.
 */

export type KingdomId =
  | 'fjellheim'
  | 'zlatogor'
  | 'ravenshire'
  | 'eisenwald'
  | 'westhaven'
  | 'montclair'
  | 'yunling'
  | 'tsukishiro'
  | 'auriverde'
  | 'bellacorte'
  | 'valdeoro'
  | 'valdemora'
  | 'suryagarh'
  | 'dar_al_nur';

export interface KingdomGeographicSpec {
  id: KingdomId;
  name: string;
  macroRegionLabel: string;
  /** Coordenada âncora em escala continental padrão (X: Oeste-, Leste+; Z: Norte-, Sul+) */
  anchorX: number;
  anchorZ: number;
  /** Raio de influência gaussiana suave (em blocos) */
  radius: number;

  // 1. Clima & Atmosfera
  /** Ajuste térmico regional contínuo em °C em relação à linha latitudinal */
  tempOffsetCelsius: number;
  /** Modulação contínua da umidade atmosférica [-0.30 .. +0.30] */
  humidityBias: number;
  /** Modulação contínua da precipitação [-0.30 .. +0.30] */
  precipitationBias: number;
  /** Afinidade com neve em terras altas/invernos [0..1] */
  snowAffinity: number;

  // 2. Relevo & Litoral
  mountainMult: number;
  plateauMult: number;
  hillMult: number;
  plainMult: number;
  coastalIrregularityMult: number;
  coastalCliffBias: number;
  islandArcBias: number;
  fjordBias: number;
  duneBias: number;

  // 3. Hidrografia
  riverMult: number;
  lakeMult: number;
  waterfallAffinity: number;
  wetlandBias: number;
  oasisAffinity: number;

  // 4. Geologia, Minérios & Solos
  goldMult: number;
  ironSilverMult: number;
  gemstoneMult: number;
  clayRichness: number;
  preferredRocks: readonly string[];
  preferredSubsurfaceSoils: readonly string[];
  alternateSurfaceSoils: readonly string[];

  // 5. Vegetação & Ecossistemas (somente recursos existentes)
  preferredTreeSpecies: readonly TreeSpeciesKey[];
  preferredGroundFlora: readonly string[];
  forestDensityMult: number;
  flowerRichness: number;
}

export type TreeSpeciesKey =
  | 'oak'
  | 'birch'
  | 'spruce'
  | 'stunted_spruce'
  | 'acacia'
  | 'jungle'
  | 'pine'
  | 'fir'
  | 'larch'
  | 'cedar'
  | 'cherry'
  | 'maple'
  | 'beech'
  | 'ash'
  | 'elm'
  | 'willow'
  | 'poplar'
  | 'chestnut'
  | 'cypress'
  | 'olive'
  | 'cork_oak'
  | 'palm'
  | 'kapok'
  | 'mahogany'
  | 'teak'
  | 'bald_cypress';

export interface KingdomWeightEntry {
  id: KingdomId;
  weight: number;
}

export interface KingdomFieldSample {
  dominantId: KingdomId;
  dominantSpec: KingdomGeographicSpec;
  dominantWeight: number;
  secondaryId: KingdomId;
  secondaryWeight: number;
  weights: Record<KingdomId, number>;

  // Parâmetros ambientais contínuos interpolados
  tempOffsetCelsius: number;
  humidityBias: number;
  precipitationBias: number;
  snowAffinity: number;

  mountainMult: number;
  plateauMult: number;
  hillMult: number;
  plainMult: number;
  coastalIrregularityMult: number;
  coastalCliffBias: number;
  islandArcBias: number;
  fjordBias: number;
  duneBias: number;

  riverMult: number;
  lakeMult: number;
  waterfallAffinity: number;
  wetlandBias: number;
  oasisAffinity: number;

  goldMult: number;
  ironSilverMult: number;
  gemstoneMult: number;
  clayRichness: number;
  forestDensityMult: number;
  flowerRichness: number;
}

/**
 * Auditoria transparente dos recursos já existentes utilizados vs. elementos
 * mencionados no planejamento que não existem no catálogo atual do jogo
 * (sem criação de substitutos artificiais ou novos blocos/plantas).
 */
export const KINGDOM_RESOURCE_AUDIT = {
  existingBlocksUsed: {
    soilsAndSands: [
      'sc:grass_block',
      'sc:dirt',
      'sc:coarse_dirt',
      'sc:clay',
      'sc:silty_soil',
      'sc:river_silt',
      'sc:floodplain_silt',
      'sc:sand',
      'sc:red_sand',
      'sc:gravel',
      'sc:permafrost',
      'sc:tundra_soil',
      'sc:alpine_soil',
      'sc:loam',
      'sc:rich_soil',
      'sc:forest_soil',
      'sc:tropical_soil',
      'sc:savanna_soil',
      'sc:prairie_soil',
      'sc:floodplain_soil',
      'sc:alluvial_sediment',
      'sc:peat',
      'sc:dry_soil',
      'sc:cracked_soil',
      'sc:dune_sand',
      'sc:red_dune_sand',
      'sc:golden_sand',
      'sc:white_sand',
      'sc:coastal_sand',
      'sc:salt_crust',
      'sc:salt_flat',
      'sc:moss_block',
      'sc:mossy_soil',
    ],
    rocksAndOres: [
      'sc:stone',
      'sc:granite',
      'sc:diorite',
      'sc:andesite',
      'sc:deepslate',
      'sc:tuff',
      'sc:limestone',
      'sc:chalk',
      'sc:basalt',
      'sc:quartzite',
      'sc:marble',
      'sc:schist',
      'sc:gneiss',
      'sc:shale',
      'sc:slate',
      'sc:rhyolite',
      'sc:conglomerate',
      'sc:breccia',
      'sc:volcanic_rock',
      'sc:sandstone',
      'sc:red_sandstone',
      'sc:terracotta',
      'sc:iron_ore',
      'sc:silver_ore',
      'sc:gold_ore',
      'sc:diamond_ore',
      'sc:emerald_ore',
      'sc:lapis_ore',
      'sc:amethyst_block',
    ],
    existingFloraAndTrees: [
      'vegetation.ts: createOakTree, createBirchTree, createSpruceTree, createAcaciaTree, createJungleTree, createPineTree (sc:pine_*), createFirTree (sc:fir_*), createLarchTree (sc:larch_*), createCedarTree (sc:cedar_*), createCherryTree (sc:cherry_*), createMapleTree (sc:maple_*), createBeechTree (sc:beech_*), createAshTree (sc:ash_*), createElmTree (sc:elm_*), createWillowTree (sc:willow_*), createPoplarTree (sc:poplar_*), createChestnutTree (sc:chestnut_*), createCypressTree (sc:cypress_*), createOliveTree (sc:olive_*), createCorkOakTree (sc:cork_oak_*), createPalmTree (sc:palm_*), createKapokTree (sc:kapok_*), createMahoganyTree (sc:mahogany_*), createTeakTree (sc:teak_*), createBaldCypressTree (sc:bald_cypress_*)',
      'Flora blocks: sc:bamboo, sc:cactus, sc:sugar_cane, sc:dead_bush, sc:fern, sc:ground_fern, sc:tropical_fern, sc:bromeliad, sc:heath, sc:heath_flower, sc:rosemary_shrub, sc:aromatic_shrub, sc:mediterranean_shrub, sc:boreal_shrub, sc:alpine_shrub, sc:tundra_shrub, sc:dwarf_willow, sc:dry_scrub, sc:thorn_scrub, sc:berry_shrub, sc:poppy, sc:dandelion, sc:sunflower, sc:cornflower, sc:allium, sc:lilac, sc:rose_bush, sc:peony, sc:blue_orchid, sc:pink_petals, sc:torchflower, sc:wildflower, sc:prairie_flower, sc:alpine_flower, sc:tundra_flower, sc:tropical_flower, sc:desert_flower, sc:cactus_flower, sc:clover, sc:wild_herb, sc:arctic_moss, sc:arctic_lichen, sc:alpine_moss, sc:alpine_lichen, sc:dune_grass, sc:salt_tolerant_grass',
      '3D GroundCover (Environment): grass_*, flower_*, shrub_*, desert_saguaro_bloom_tall, desert_agave_succulent, desert_cactus_bloom_short, swamp_cattails, swamp_lilypad_water_tile, snow_ice_crystals_*, coastal_dune_grass, coastal_driftwood_beams',
    ],
  },
  absentCatalogElements: [
    {
      element: 'Vegetação específica de restinga (Auriverde)',
      status: 'AUSENTE no catálogo de blocos/plantas',
      handling: 'Utilizado apenas terreno costeiro existente (sc:coastal_sand, sc:white_sand e sc:grass_block) com sc:coastal_grass e coastal_dune_grass.',
    },
    {
      element: 'Terraços agrícolas / campos de arroz irrigados (Yunling e Suryagarh)',
      status: 'AUSENTE como vegetação cultivada regional nativa no catálogo',
      handling: 'Representado naturalmente por patamares geológicos em encostas úmidas e gramíneas/cana/bambu em vales.',
    },
    {
      element: 'Geleiras e icebergs marinhos flutuantes de fiorde (Fjellheim e Zlatogor)',
      status: 'AUSENTE no catálogo estrutural (existe apenas sc:ice superficial e neve em cumes)',
      handling: 'Utilizada a criosfera existente (sc:ice costeiro em águas congelantes e sc:snow_block em altitude).',
    },
    {
      element: 'Espécies ornamentais exóticas ausentes (ginkgo, baobá, figueira-estranguladora, mangue-vermelho distinto, jacarandá)',
      status: 'AUSENTE no BlockRegistry como madeiras/folhas próprias',
      handling: 'Registrada a ausência sem criação de substitutos artificiais; utilizadas apenas madeiras e copas tropicais/asiáticas já existentes.',
    },
  ],
} as const;

export const OVERWORLD_KINGDOMS: ReadonlyArray<KingdomGeographicSpec> = [
  // 1. FJELLHEIM — NORTE (cabo nevado ao norte, fiordes e montanhas alpinas)
  {
    id: 'fjellheim',
    name: 'Fjellheim',
    macroRegionLabel: 'Norte',
    anchorX: -280,
    anchorZ: -2920,
    radius: 960,
    tempOffsetCelsius: -2.2,
    humidityBias: 0.06,
    precipitationBias: 0.08,
    snowAffinity: 0.88,
    mountainMult: 1.38,
    plateauMult: 1.25,
    hillMult: 1.05,
    plainMult: 0.90,
    coastalIrregularityMult: 1.42,
    coastalCliffBias: 0.65,
    islandArcBias: 0.52,
    fjordBias: 0.92,
    duneBias: 0.0,
    riverMult: 1.24,
    lakeMult: 1.35,
    waterfallAffinity: 0.86,
    wetlandBias: 0.12,
    oasisAffinity: 0.0,
    goldMult: 0.85,
    ironSilverMult: 1.35,
    gemstoneMult: 0.75,
    clayRichness: 0.25,
    preferredRocks: ['sc:granite', 'sc:gneiss', 'sc:slate', 'sc:schist'],
    preferredSubsurfaceSoils: ['sc:alpine_soil', 'sc:loam', 'sc:rocky_soil'],
    alternateSurfaceSoils: ['sc:alpine_soil', 'sc:tundra_soil'],
    preferredTreeSpecies: ['pine', 'spruce', 'fir', 'larch', 'birch', 'stunted_spruce'],
    preferredGroundFlora: ['sc:boreal_shrub', 'sc:berry_shrub', 'sc:heath', 'sc:fern', 'sc:alpine_flower', 'sc:pine_sapling'],
    forestDensityMult: 1.08,
    flowerRichness: 0.42,
  },
  // 2. ZLATOGOR — NORTE / NORDESTE (grande cordilheira nevada + taiga/tundra congelada)
  {
    id: 'zlatogor',
    name: 'Zlatogor',
    macroRegionLabel: 'Norte / Nordeste',
    anchorX: 1100,
    anchorZ: -2420,
    radius: 980,
    tempOffsetCelsius: -4.2,
    humidityBias: -0.02,
    precipitationBias: 0.04,
    snowAffinity: 0.95,
    mountainMult: 1.55,
    plateauMult: 1.38,
    hillMult: 0.92,
    plainMult: 0.72,
    coastalIrregularityMult: 1.15,
    coastalCliffBias: 0.58,
    islandArcBias: 0.22,
    fjordBias: 0.45,
    duneBias: 0.0,
    riverMult: 1.28,
    lakeMult: 1.30,
    waterfallAffinity: 0.65,
    wetlandBias: 0.18,
    oasisAffinity: 0.0,
    goldMult: 1.22,
    ironSilverMult: 1.65,
    gemstoneMult: 1.05,
    clayRichness: 0.18,
    preferredRocks: ['sc:deepslate', 'sc:schist', 'sc:granite', 'sc:quartzite', 'sc:basalt'],
    preferredSubsurfaceSoils: ['sc:permafrost', 'sc:tundra_soil', 'sc:rocky_soil'],
    alternateSurfaceSoils: ['sc:tundra_soil', 'sc:permafrost'],
    preferredTreeSpecies: ['larch', 'pine', 'spruce', 'fir', 'birch', 'stunted_spruce'],
    preferredGroundFlora: ['sc:tundra_shrub', 'sc:dwarf_willow', 'sc:dwarf_conifer', 'sc:tundra_flower', 'sc:fern'],
    forestDensityMult: 0.92,
    flowerRichness: 0.25,
  },
  // 3. RAVENSHIRE — NOROESTE (colinas verdes com urze, falésias calcárias e bosques úmidos)
  {
    id: 'ravenshire',
    name: 'Ravenshire',
    macroRegionLabel: 'Noroeste',
    anchorX: -1560,
    anchorZ: -1940,
    radius: 860,
    tempOffsetCelsius: 1.8,
    humidityBias: 0.18,
    precipitationBias: 0.20,
    snowAffinity: 0.20,
    mountainMult: 0.92,
    plateauMult: 0.80,
    hillMult: 1.28,
    plainMult: 1.20,
    coastalIrregularityMult: 1.55,
    coastalCliffBias: 0.78,
    islandArcBias: 0.88,
    fjordBias: 0.18,
    duneBias: 0.0,
    riverMult: 1.32,
    lakeMult: 1.20,
    waterfallAffinity: 0.42,
    wetlandBias: 0.32,
    oasisAffinity: 0.0,
    goldMult: 0.80,
    ironSilverMult: 1.05,
    gemstoneMult: 0.65,
    clayRichness: 0.72,
    preferredRocks: ['sc:chalk', 'sc:limestone', 'sc:shale', 'sc:slate'],
    preferredSubsurfaceSoils: ['sc:loam', 'sc:clay', 'sc:forest_soil'],
    alternateSurfaceSoils: ['sc:mossy_soil', 'sc:loam'],
    preferredTreeSpecies: ['oak', 'beech', 'ash', 'elm', 'willow', 'birch'],
    preferredGroundFlora: ['sc:heath_flower', 'sc:heath', 'sc:ground_fern', 'sc:clover', 'sc:berry_shrub', 'sc:cornflower', 'sc:wildflower'],
    forestDensityMult: 1.06,
    flowerRichness: 0.95,
  },
  // 4. EISENWALD — CENTRO-NORTE (grandes bosques caducifólios alternados com planícies abertas)
  {
    id: 'eisenwald',
    name: 'Eisenwald',
    macroRegionLabel: 'Centro-Norte',
    anchorX: -340,
    anchorZ: -1350,
    radius: 920,
    tempOffsetCelsius: 0.2,
    humidityBias: 0.06,
    precipitationBias: 0.06,
    snowAffinity: 0.25,
    mountainMult: 0.82,
    plateauMult: 0.85,
    hillMult: 1.10,
    plainMult: 1.32,
    coastalIrregularityMult: 0.95,
    coastalCliffBias: 0.20,
    islandArcBias: 0.10,
    fjordBias: 0.0,
    duneBias: 0.0,
    riverMult: 1.38,
    lakeMult: 1.18,
    waterfallAffinity: 0.35,
    wetlandBias: 0.20,
    oasisAffinity: 0.0,
    goldMult: 2.15,
    ironSilverMult: 1.45,
    gemstoneMult: 0.85,
    clayRichness: 0.48,
    preferredRocks: ['sc:granite', 'sc:andesite', 'sc:diorite', 'sc:quartzite'],
    preferredSubsurfaceSoils: ['sc:rich_soil', 'sc:forest_soil', 'sc:loam'],
    alternateSurfaceSoils: ['sc:forest_soil', 'sc:prairie_soil'],
    preferredTreeSpecies: ['oak', 'beech', 'chestnut', 'maple', 'ash', 'elm', 'birch', 'pine'],
    preferredGroundFlora: ['sc:fern', 'sc:ground_fern', 'sc:temperate_shrub', 'sc:forest_flower', 'sc:poppy', 'sc:dandelion', 'sc:wild_herb'],
    forestDensityMult: 1.24,
    flowerRichness: 0.72,
  },
  // 5. WESTHAVEN — CENTRO-OESTE (pradarias abertas extensas e matas ciliares nos rios)
  {
    id: 'westhaven',
    name: 'Westhaven',
    macroRegionLabel: 'Centro-Oeste',
    anchorX: -1640,
    anchorZ: -500,
    radius: 880,
    tempOffsetCelsius: 1.2,
    humidityBias: 0.0,
    precipitationBias: 0.02,
    snowAffinity: 0.08,
    mountainMult: 0.45,
    plateauMult: 0.72,
    hillMult: 0.95,
    plainMult: 1.48,
    coastalIrregularityMult: 1.18,
    coastalCliffBias: 0.22,
    islandArcBias: 0.24,
    fjordBias: 0.0,
    duneBias: 0.04,
    riverMult: 1.42,
    lakeMult: 1.26,
    waterfallAffinity: 0.30,
    wetlandBias: 0.22,
    oasisAffinity: 0.0,
    goldMult: 1.0,
    ironSilverMult: 1.05,
    gemstoneMult: 0.75,
    clayRichness: 0.55,
    preferredRocks: ['sc:limestone', 'sc:sandstone', 'sc:granite', 'sc:conglomerate'],
    preferredSubsurfaceSoils: ['sc:prairie_soil', 'sc:loam', 'sc:dry_soil'],
    alternateSurfaceSoils: ['sc:prairie_soil', 'sc:savanna_soil'],
    preferredTreeSpecies: ['poplar', 'oak', 'maple', 'willow', 'pine', 'birch'],
    preferredGroundFlora: ['sc:prairie_flower', 'sc:dandelion', 'sc:sunflower', 'sc:cornflower', 'sc:wildflower', 'sc:temperate_shrub'],
    forestDensityMult: 0.62,
    flowerRichness: 0.92,
  },
  // 6. MONTCLAIR — CENTRO-OESTE / SUDOESTE (colinas floridas, lavandas e vegetação aromática)
  {
    id: 'montclair',
    name: 'Montclair',
    macroRegionLabel: 'Centro-Oeste / Sudoeste',
    anchorX: -620,
    anchorZ: -60,
    radius: 840,
    tempOffsetCelsius: -0.6,
    humidityBias: 0.08,
    precipitationBias: 0.06,
    snowAffinity: 0.04,
    mountainMult: 0.95,
    plateauMult: 0.88,
    hillMult: 1.28,
    plainMult: 1.22,
    coastalIrregularityMult: 1.15,
    coastalCliffBias: 0.48,
    islandArcBias: 0.20,
    fjordBias: 0.0,
    duneBias: 0.0,
    riverMult: 1.24,
    lakeMult: 1.18,
    waterfallAffinity: 0.45,
    wetlandBias: 0.16,
    oasisAffinity: 0.0,
    goldMult: 0.90,
    ironSilverMult: 0.95,
    gemstoneMult: 0.85,
    clayRichness: 0.52,
    preferredRocks: ['sc:limestone', 'sc:marble', 'sc:chalk', 'sc:sandstone'],
    preferredSubsurfaceSoils: ['sc:rich_soil', 'sc:loam', 'sc:prairie_soil'],
    alternateSurfaceSoils: ['sc:loam', 'sc:prairie_soil'],
    preferredTreeSpecies: ['chestnut', 'oak', 'beech', 'maple', 'cherry', 'cypress'],
    preferredGroundFlora: ['sc:allium', 'sc:aromatic_shrub', 'sc:rosemary_shrub', 'sc:lilac', 'sc:rose_bush', 'sc:poppy', 'sc:cornflower', 'sc:meadow_flower', 'sc:wild_herb'],
    forestDensityMult: 0.96,
    flowerRichness: 1.62,
  },
  // 7. YUNLING — CENTRO-LESTE (montanhas cársticas, cachoeiras, cerejeiras e vales de bambu)
  {
    id: 'yunling',
    name: 'Yunling',
    macroRegionLabel: 'Centro-Leste',
    anchorX: 820,
    anchorZ: -320,
    radius: 900,
    tempOffsetCelsius: 1.4,
    humidityBias: 0.15,
    precipitationBias: 0.16,
    snowAffinity: 0.06,
    mountainMult: 1.32,
    plateauMult: 1.24,
    hillMult: 1.10,
    plainMult: 1.14,
    coastalIrregularityMult: 1.18,
    coastalCliffBias: 0.38,
    islandArcBias: 0.30,
    fjordBias: 0.0,
    duneBias: 0.0,
    riverMult: 1.42,
    lakeMult: 1.28,
    waterfallAffinity: 0.88,
    wetlandBias: 0.26,
    oasisAffinity: 0.0,
    goldMult: 1.10,
    ironSilverMult: 1.15,
    gemstoneMult: 1.25,
    clayRichness: 0.58,
    preferredRocks: ['sc:limestone', 'sc:granite', 'sc:shale', 'sc:quartzite'],
    preferredSubsurfaceSoils: ['sc:rich_soil', 'sc:loam', 'sc:floodplain_soil'],
    alternateSurfaceSoils: ['sc:loam', 'sc:mossy_soil'],
    preferredTreeSpecies: ['fir', 'cypress', 'cedar', 'cherry', 'maple', 'willow', 'oak'],
    preferredGroundFlora: ['sc:bamboo', 'sc:tropical_fern', 'sc:fern', 'sc:sugar_cane', 'sc:blue_orchid', 'sc:peony'],
    forestDensityMult: 1.18,
    flowerRichness: 0.92,
  },
  // 8. TSUKISHIRO — LESTE (península florida com cerejeiras, bordos, cedros e bambuzais)
  {
    id: 'tsukishiro',
    name: 'Tsukishiro',
    macroRegionLabel: 'Leste',
    anchorX: 1840,
    anchorZ: -680,
    radius: 860,
    tempOffsetCelsius: 0.8,
    humidityBias: 0.16,
    precipitationBias: 0.14,
    snowAffinity: 0.14,
    mountainMult: 1.24,
    plateauMult: 0.88,
    hillMult: 1.28,
    plainMult: 0.90,
    coastalIrregularityMult: 1.62,
    coastalCliffBias: 0.54,
    islandArcBias: 0.92,
    fjordBias: 0.08,
    duneBias: 0.0,
    riverMult: 1.05,
    lakeMult: 1.12,
    waterfallAffinity: 0.78,
    wetlandBias: 0.18,
    oasisAffinity: 0.0,
    goldMult: 0.95,
    ironSilverMult: 1.05,
    gemstoneMult: 1.10,
    clayRichness: 0.45,
    preferredRocks: ['sc:andesite', 'sc:volcanic_rock', 'sc:basalt', 'sc:granite'],
    preferredSubsurfaceSoils: ['sc:forest_soil', 'sc:loam', 'sc:rocky_soil'],
    alternateSurfaceSoils: ['sc:mossy_soil', 'sc:forest_soil'],
    preferredTreeSpecies: ['cedar', 'cypress', 'cherry', 'maple', 'pine', 'birch'],
    preferredGroundFlora: ['sc:bamboo', 'sc:ground_fern', 'sc:fern', 'sc:pink_petals', 'sc:allium', 'sc:poppy', 'sc:red_mushroom'],
    forestDensityMult: 1.24,
    flowerRichness: 1.42,
  },
  // 9. AURIVERDE — CENTRO-SUL (grande bacia tropical úmida de planícies e selva)
  {
    id: 'auriverde',
    name: 'Auriverde',
    macroRegionLabel: 'Centro-Sul',
    anchorX: 480,
    anchorZ: 740,
    radius: 980,
    tempOffsetCelsius: 1.8,
    humidityBias: 0.24,
    precipitationBias: 0.25,
    snowAffinity: 0.0,
    mountainMult: 0.72,
    plateauMult: 0.88,
    hillMult: 0.98,
    plainMult: 1.44,
    coastalIrregularityMult: 1.24,
    coastalCliffBias: 0.42,
    islandArcBias: 0.24,
    fjordBias: 0.0,
    duneBias: 0.04,
    riverMult: 1.52,
    lakeMult: 1.34,
    waterfallAffinity: 0.85,
    wetlandBias: 0.68,
    oasisAffinity: 0.0,
    goldMult: 1.20,
    ironSilverMult: 1.05,
    gemstoneMult: 1.35,
    clayRichness: 0.68,
    preferredRocks: ['sc:granite', 'sc:quartzite', 'sc:gneiss', 'sc:sandstone'],
    preferredSubsurfaceSoils: ['sc:tropical_soil', 'sc:rich_soil', 'sc:floodplain_soil'],
    alternateSurfaceSoils: ['sc:tropical_soil', 'sc:mossy_soil'],
    preferredTreeSpecies: ['kapok', 'mahogany', 'jungle', 'palm', 'teak', 'bald_cypress', 'willow'],
    preferredGroundFlora: ['sc:bromeliad', 'sc:tropical_fern', 'sc:banana_leaf', 'sc:giant_leaf', 'sc:tropical_flower', 'sc:sugar_cane', 'sc:fern'],
    forestDensityMult: 1.36,
    flowerRichness: 1.14,
  },
  // 10. BELLACORTE — CENTRO-SUL / SUDOESTE (costa mediterrânea azul, falésias claras, ciprestes e oliveiras)
  {
    id: 'bellacorte',
    name: 'Bellacorte',
    macroRegionLabel: 'Centro-Sul / Sudoeste',
    anchorX: -700,
    anchorZ: 1360,
    radius: 800,
    tempOffsetCelsius: -2.2,
    humidityBias: -0.02,
    precipitationBias: -0.04,
    snowAffinity: 0.0,
    mountainMult: 1.05,
    plateauMult: 0.92,
    hillMult: 1.28,
    plainMult: 1.06,
    coastalIrregularityMult: 1.38,
    coastalCliffBias: 0.72,
    islandArcBias: 0.45,
    fjordBias: 0.0,
    duneBias: 0.04,
    riverMult: 1.05,
    lakeMult: 1.08,
    waterfallAffinity: 0.30,
    wetlandBias: 0.12,
    oasisAffinity: 0.0,
    goldMult: 0.85,
    ironSilverMult: 0.90,
    gemstoneMult: 0.95,
    clayRichness: 0.50,
    preferredRocks: ['sc:marble', 'sc:limestone', 'sc:chalk', 'sc:sandstone'],
    preferredSubsurfaceSoils: ['sc:loam', 'sc:dry_soil', 'sc:rich_soil'],
    alternateSurfaceSoils: ['sc:loam', 'sc:dry_soil'],
    preferredTreeSpecies: ['olive', 'cypress', 'cork_oak', 'pine', 'oak'],
    preferredGroundFlora: ['sc:rosemary_shrub', 'sc:aromatic_shrub', 'sc:mediterranean_shrub', 'sc:allium', 'sc:poppy', 'sc:sunflower', 'sc:wild_herb'],
    forestDensityMult: 0.88,
    flowerRichness: 1.30,
  },
  // 11. VALDEORO — OESTE / SUDOESTE (falésias ocres, colinas secas, sobreiros, oliveiras e matagal seco)
  {
    id: 'valdeoro',
    name: 'Valdeoro',
    macroRegionLabel: 'Sudoeste',
    anchorX: -1640,
    anchorZ: 760,
    radius: 800,
    tempOffsetCelsius: -1.6,
    humidityBias: -0.22,
    precipitationBias: -0.24,
    snowAffinity: 0.0,
    mountainMult: 0.96,
    plateauMult: 1.32,
    hillMult: 1.18,
    plainMult: 1.08,
    coastalIrregularityMult: 1.14,
    coastalCliffBias: 0.68,
    islandArcBias: 0.16,
    fjordBias: 0.0,
    duneBias: 0.24,
    riverMult: 0.72,
    lakeMult: 0.75,
    waterfallAffinity: 0.18,
    wetlandBias: 0.05,
    oasisAffinity: 0.08,
    goldMult: 1.72,
    ironSilverMult: 1.20,
    gemstoneMult: 0.90,
    clayRichness: 0.35,
    preferredRocks: ['sc:sandstone', 'sc:red_sandstone', 'sc:terracotta', 'sc:limestone'],
    preferredSubsurfaceSoils: ['sc:dry_soil', 'sc:cracked_soil', 'sc:savanna_soil'],
    alternateSurfaceSoils: ['sc:dry_soil', 'sc:cracked_soil'],
    preferredTreeSpecies: ['cork_oak', 'olive', 'cypress', 'acacia', 'pine'],
    preferredGroundFlora: ['sc:rosemary_shrub', 'sc:dry_scrub', 'sc:thorn_scrub', 'sc:dead_bush', 'sc:sunflower'],
    forestDensityMult: 0.58,
    flowerRichness: 0.50,
  },
  // 12. VALDEMORA — SUL / SUDOESTE (chapadas, planícies semiáridas, agave, cactos e cenotes cársticos)
  {
    id: 'valdemora',
    name: 'Valdemora',
    macroRegionLabel: 'Sul / Sudoeste',
    anchorX: -1240,
    anchorZ: 2560,
    radius: 860,
    tempOffsetCelsius: 0.6,
    humidityBias: -0.04,
    precipitationBias: -0.05,
    snowAffinity: 0.0,
    mountainMult: 1.12,
    plateauMult: 1.18,
    hillMult: 1.08,
    plainMult: 1.24,
    coastalIrregularityMult: 1.15,
    coastalCliffBias: 0.52,
    islandArcBias: 0.30,
    fjordBias: 0.0,
    duneBias: 0.36,
    riverMult: 0.96,
    lakeMult: 0.92,
    waterfallAffinity: 0.42,
    wetlandBias: 0.16,
    oasisAffinity: 0.18,
    goldMult: 1.18,
    ironSilverMult: 1.25,
    gemstoneMult: 1.15,
    clayRichness: 0.45,
    preferredRocks: ['sc:limestone', 'sc:rhyolite', 'sc:volcanic_rock', 'sc:red_sandstone'],
    preferredSubsurfaceSoils: ['sc:savanna_soil', 'sc:tropical_soil', 'sc:dry_soil'],
    alternateSurfaceSoils: ['sc:savanna_soil', 'sc:dry_soil'],
    preferredTreeSpecies: ['palm', 'acacia', 'jungle', 'teak', 'kapok', 'cork_oak'],
    preferredGroundFlora: ['sc:cactus', 'sc:cactus_flower', 'sc:thorn_scrub', 'sc:dry_scrub', 'sc:tropical_fern', 'sc:bromeliad', 'sc:sugar_cane'],
    forestDensityMult: 0.86,
    flowerRichness: 0.72,
  },
  // 13. SURYAGARH — SUDESTE (escarpas de monção, cachoeiras, deltas férteis e bambuzais tropicais)
  {
    id: 'suryagarh',
    name: 'Suryagarh',
    macroRegionLabel: 'Sudeste',
    anchorX: 1420,
    anchorZ: 1640,
    radius: 920,
    tempOffsetCelsius: 1.5,
    humidityBias: 0.22,
    precipitationBias: 0.24,
    snowAffinity: 0.0,
    mountainMult: 1.08,
    plateauMult: 1.30,
    hillMult: 1.06,
    plainMult: 1.24,
    coastalIrregularityMult: 1.28,
    coastalCliffBias: 0.38,
    islandArcBias: 0.26,
    fjordBias: 0.0,
    duneBias: 0.10,
    riverMult: 1.50,
    lakeMult: 1.26,
    waterfallAffinity: 0.78,
    wetlandBias: 0.70,
    oasisAffinity: 0.0,
    goldMult: 1.28,
    ironSilverMult: 1.05,
    gemstoneMult: 2.35,
    clayRichness: 0.66,
    preferredRocks: ['sc:quartzite', 'sc:basalt', 'sc:marble', 'sc:sandstone'],
    preferredSubsurfaceSoils: ['sc:floodplain_soil', 'sc:tropical_soil', 'sc:alluvial_sediment'],
    alternateSurfaceSoils: ['sc:tropical_soil', 'sc:floodplain_soil'],
    preferredTreeSpecies: ['teak', 'mahogany', 'palm', 'jungle', 'acacia', 'bald_cypress'],
    preferredGroundFlora: ['sc:sugar_cane', 'sc:bamboo', 'sc:tropical_fern', 'sc:tropical_flower', 'sc:torchflower', 'sc:fern'],
    forestDensityMult: 1.22,
    flowerRichness: 0.96,
  },
  // 14. DAR AL-NUR — EXTREMO SUL (grande deserto sul com dunas, salinas e oásis)
  {
    id: 'dar_al_nur',
    name: 'Dar al-Nur',
    macroRegionLabel: 'Extremo Sul',
    anchorX: 280,
    anchorZ: 3020,
    radius: 1060,
    tempOffsetCelsius: 3.4,
    humidityBias: -0.34,
    precipitationBias: -0.34,
    snowAffinity: 0.0,
    mountainMult: 0.96,
    plateauMult: 1.24,
    hillMult: 0.80,
    plainMult: 1.18,
    coastalIrregularityMult: 1.22,
    coastalCliffBias: 0.62,
    islandArcBias: 0.24,
    fjordBias: 0.0,
    duneBias: 0.94,
    riverMult: 0.36,
    lakeMult: 0.42,
    waterfallAffinity: 0.05,
    wetlandBias: 0.0,
    oasisAffinity: 0.96,
    goldMult: 1.15,
    ironSilverMult: 0.85,
    gemstoneMult: 1.20,
    clayRichness: 0.14,
    preferredRocks: ['sc:sandstone', 'sc:red_sandstone', 'sc:terracotta', 'sc:limestone'],
    preferredSubsurfaceSoils: ['sc:dune_sand', 'sc:red_dune_sand', 'sc:sandstone'],
    alternateSurfaceSoils: ['sc:dune_sand', 'sc:red_dune_sand', 'sc:golden_sand', 'sc:salt_crust'],
    preferredTreeSpecies: ['palm', 'acacia'],
    preferredGroundFlora: ['sc:cactus', 'sc:dead_bush', 'sc:desert_shrub', 'sc:desert_flower', 'sc:sugar_cane'],
    forestDensityMult: 0.14,
    flowerRichness: 0.14,
  },
];

const KINGDOM_BY_ID: Record<KingdomId, KingdomGeographicSpec> = OVERWORLD_KINGDOMS.reduce(
  (acc, k) => {
    acc[k.id] = k;
    return acc;
  },
  {} as Record<KingdomId, KingdomGeographicSpec>
);

// Ruído canônico travado para fronteiras territoriais invariáveis entre seeds
const kingdomWarpNoiseX = new FastNoise2D(9101);
const kingdomWarpNoiseZ = new FastNoise2D(9102);

let oasisDetailSeed = 1337;
let cenoteDetailSeed = 2029;

const kingdomFieldCache = new Map<number, KingdomFieldSample>();

function clearKingdomCaches(): void {
  kingdomFieldCache.clear();
}

registerSeedChangeListener((masterSeed) => {
  // Fronteiras dos 14 reinos permanecem invariáveis no mapa canônico;
  // apenas a posição exata dos detalhes internos (oásis em Dar al-Nur, cenotes em Valdemora) varia com a seed.
  oasisDetailSeed = deriveSeed(masterSeed, 2092);
  cenoteDetailSeed = deriveSeed(masterSeed, 2095);
  clearKingdomCaches();
});

registerWorldGenConfigListener(() => {
  clearKingdomCaches();
});

export function getKingdomSpec(id: KingdomId): KingdomGeographicSpec {
  return KINGDOM_BY_ID[id];
}

/**
 * Avalia o campo contínuo dos 14 reinos no ponto bruto (gx, gz), utilizando warping orgânico
 * e funções gaussianas normalizadas — garantindo transições imperceptíveis e sem bordas retas.
 */
function computeKingdomFieldExact(rawX: number, rawZ: number): KingdomFieldSample {
  const genConfig = getWorldGenerationConfig();
  const climateScale = genConfig.geographicParams.climateScaleFactor || 1.0;

  // Escala espacial coerente com o preset (Pangeia = 1.0; Ilha Pequena = 2.1, mantendo os 14 reinos distribuídos)
  const sx = rawX * climateScale;
  const sz = rawZ * climateScale;

  // Distorção orgânica multi-escala fixa nas fronteiras naturais entre territórios (invariável por seed)
  const warpX =
    kingdomWarpNoiseX.fbm(sx * 0.00055, sz * 0.00055, 2, 2.0, 0.5) * 290;
  const warpZ =
    kingdomWarpNoiseZ.fbm(sx * 0.00055 + 4.1, sz * 0.00055 - 3.3, 2, 2.0, 0.5) * 290;

  const wx = sx + warpX;
  const wz = sz + warpZ;

  const weights = {} as Record<KingdomId, number>;
  let totalW = 0;

  let domId: KingdomId = 'eisenwald';
  let domRaw = -1;
  let secId: KingdomId = 'westhaven';
  let secRaw = -1;

  for (let i = 0; i < OVERWORLD_KINGDOMS.length; i++) {
    const k = OVERWORLD_KINGDOMS[i];
    const dx = wx - k.anchorX;
    const dz = wz - k.anchorZ;
    const distSq = dx * dx + dz * dz;
    const invTwoSigmaSq = 1.0 / (1.12 * k.radius * k.radius);
    const w = Math.exp(-distSq * invTwoSigmaSq) + 1e-6;
    weights[k.id] = w;
    totalW += w;

    if (w > domRaw) {
      secRaw = domRaw;
      secId = domId;
      domRaw = w;
      domId = k.id;
    } else if (w > secRaw) {
      secRaw = w;
      secId = k.id;
    }
  }

  let tempOffsetCelsius = 0;
  let humidityBias = 0;
  let precipitationBias = 0;
  let snowAffinity = 0;
  let mountainMult = 0;
  let plateauMult = 0;
  let hillMult = 0;
  let plainMult = 0;
  let coastalIrregularityMult = 0;
  let coastalCliffBias = 0;
  let islandArcBias = 0;
  let fjordBias = 0;
  let duneBias = 0;
  let riverMult = 0;
  let lakeMult = 0;
  let waterfallAffinity = 0;
  let wetlandBias = 0;
  let oasisAffinity = 0;
  let goldMult = 0;
  let ironSilverMult = 0;
  let gemstoneMult = 0;
  let clayRichness = 0;
  let forestDensityMult = 0;
  let flowerRichness = 0;

  const invTotal = 1.0 / Math.max(1e-9, totalW);
  for (let i = 0; i < OVERWORLD_KINGDOMS.length; i++) {
    const k = OVERWORLD_KINGDOMS[i];
    const nw = weights[k.id] * invTotal;
    weights[k.id] = nw;

    tempOffsetCelsius += k.tempOffsetCelsius * nw;
    humidityBias += k.humidityBias * nw;
    precipitationBias += k.precipitationBias * nw;
    snowAffinity += k.snowAffinity * nw;

    mountainMult += k.mountainMult * nw;
    plateauMult += k.plateauMult * nw;
    hillMult += k.hillMult * nw;
    plainMult += k.plainMult * nw;
    coastalIrregularityMult += k.coastalIrregularityMult * nw;
    coastalCliffBias += k.coastalCliffBias * nw;
    islandArcBias += k.islandArcBias * nw;
    fjordBias += k.fjordBias * nw;
    duneBias += k.duneBias * nw;

    riverMult += k.riverMult * nw;
    lakeMult += k.lakeMult * nw;
    waterfallAffinity += k.waterfallAffinity * nw;
    wetlandBias += k.wetlandBias * nw;
    oasisAffinity += k.oasisAffinity * nw;

    goldMult += k.goldMult * nw;
    ironSilverMult += k.ironSilverMult * nw;
    gemstoneMult += k.gemstoneMult * nw;
    clayRichness += k.clayRichness * nw;
    forestDensityMult += k.forestDensityMult * nw;
    flowerRichness += k.flowerRichness * nw;
  }

  return {
    dominantId: domId,
    dominantSpec: KINGDOM_BY_ID[domId],
    dominantWeight: weights[domId],
    secondaryId: secId,
    secondaryWeight: weights[secId],
    weights,
    tempOffsetCelsius,
    humidityBias,
    precipitationBias,
    snowAffinity,
    mountainMult,
    plateauMult,
    hillMult,
    plainMult,
    coastalIrregularityMult,
    coastalCliffBias,
    islandArcBias,
    fjordBias,
    duneBias,
    riverMult,
    lakeMult,
    waterfallAffinity,
    wetlandBias,
    oasisAffinity,
    goldMult,
    ironSilverMult,
    gemstoneMult,
    clayRichness,
    forestDensityMult,
    flowerRichness,
  };
}

/**
 * Amostra rápida em grade de 8x8 blocos com cache determinístico, mantendo custo
 * desprezível no Worker e consistência absoluta em toda a superfície e subsolo.
 */
export function sampleKingdomFieldAt(x: number, z: number): KingdomFieldSample {
  const gx = Math.round(x) & ~7;
  const gz = Math.round(z) & ~7;
  const key = ((gx & 0xffff) << 16) | (gz & 0xffff);
  let cached = kingdomFieldCache.get(key);
  if (cached !== undefined) return cached;
  if (kingdomFieldCache.size > 4096) {
    kingdomFieldCache.clear();
  }
  cached = computeKingdomFieldExact(gx, gz);
  kingdomFieldCache.set(key, cached);
  return cached;
}

export function getDominantKingdomAt(x: number, z: number): KingdomGeographicSpec {
  return sampleKingdomFieldAt(x, z).dominantSpec;
}

function cellMix01(cx: number, cz: number, salt: number): number {
  let h = (Math.imul(cx | 0, 374761393) ^ Math.imul(cz | 0, 668265263) ^ Math.imul(salt | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Calcula a intensidade contínua de oásis natural [0..1] em regiões áridas (oeste de Dar al-Nur),
 * criando bacias com lençol freático aflorante, vegetação de palmeiras e cana-de-açúcar.
 * A região de oásis permanece fixa na metade oeste do deserto; apenas as posições e raios exatos variam com a seed.
 */
export function sampleDesertOasisInfluence(x: number, z: number, oasisAffinity?: number): number {
  const aff = oasisAffinity ?? sampleKingdomFieldAt(x, z).oasisAffinity;
  if (aff < 0.25) return 0;

  // Bacia ocidental de oásis em Dar al-Nur (alinhada com o mapa de referência, entre -320..+360 e Z +2450..+3450)
  const dxWest = x - (-40);
  const dzWest = z - 2940;
  const westDistNorm = Math.hypot(dxWest / 540, dzWest / 620);
  const regionGate = Math.max(0.0, Math.min(1.0, 1.35 - westDistNorm));
  if (regionGate <= 0.05) return 0;

  // Células espaçadas de ~230 blocos na região de oásis
  const CELL = 230;
  const cx = Math.floor(x / CELL);
  const cz = Math.floor(z / CELL);
  const seedSalt = oasisDetailSeed | 0;

  let bestInf = 0;
  for (let oz = -1; oz <= 1; oz++) {
    for (let ox = -1; ox <= 1; ox++) {
      const ncx = cx + ox;
      const ncz = cz + oz;
      const roll = cellMix01(ncx, ncz, seedSalt ^ 101);
      // Maior densidade dentro do núcleo ocidental para manter múltiplos oásis visíveis como no mapa
      const threshold = regionGate > 0.62 ? 0.54 : 0.72;
      if (roll < threshold) continue;

      const jx = (0.20 + cellMix01(ncx, ncz, seedSalt ^ 202) * 0.60) * CELL;
      const jz = (0.20 + cellMix01(ncx, ncz, seedSalt ^ 303) * 0.60) * CELL;
      const centerX = ncx * CELL + jx;
      const centerZ = ncz * CELL + jz;

      const dist = Math.hypot(x - centerX, z - centerZ);
      const radius = 26 + roll * 15;
      if (dist < radius) {
        const t = 1.0 - dist / radius;
        const smooth = t * t * (3 - 2 * t) * Math.min(1.0, (aff - 0.25) / 0.45) * Math.min(1.0, regionGate * 1.4);
        if (smooth > bestInf) bestInf = smooth;
      }
    }
  }
  return bestInf;
}

/**
 * Calcula a influência de cenotes cársticos naturais [0..1] nas planícies e platôs de Valdemora.
 * Valores > 0.45 formam o poço submerso de água turquesa; 0.05..0.45 formam a borda calcária úmida e vegetada.
 */
export function sampleValdemoraCenoteInfluence(x: number, z: number, valdemoraWeight?: number): number {
  const vw = valdemoraWeight ?? (sampleKingdomFieldAt(x, z).weights.valdemora || 0);
  if (vw < 0.24) return 0;

  const CELL = 260;
  const cx = Math.floor(x / CELL);
  const cz = Math.floor(z / CELL);
  const seedSalt = cenoteDetailSeed | 0;

  let bestInf = 0;
  for (let oz = -1; oz <= 1; oz++) {
    for (let ox = -1; ox <= 1; ox++) {
      const ncx = cx + ox;
      const ncz = cz + oz;
      const roll = cellMix01(ncx, ncz, seedSalt ^ 401);
      if (roll < 0.68) continue;

      const jx = (0.24 + cellMix01(ncx, ncz, seedSalt ^ 502) * 0.52) * CELL;
      const jz = (0.24 + cellMix01(ncx, ncz, seedSalt ^ 603) * 0.52) * CELL;
      const centerX = ncx * CELL + jx;
      const centerZ = ncz * CELL + jz;

      const dist = Math.hypot(x - centerX, z - centerZ);
      const radius = 19 + roll * 11;
      if (dist < radius) {
        const t = 1.0 - dist / radius;
        const smooth = t * t * (3 - 2 * t) * Math.min(1.0, (vw - 0.24) / 0.40);
        if (smooth > bestInf) bestInf = smooth;
      }
    }
  }
  return bestInf;
}

// =========================================================================
// COMPATIBILIDADE LEGADA (NÃO QUEBRA IMPORTS EXISTENTES / SEM ESTRUTURAS ARTIFICIAIS)
// =========================================================================

export function applyKingdomTerrainHeightOverride(_x: number, _z: number, height: number): number {
  return height;
}

export const OverworldKingdoms = OVERWORLD_KINGDOMS;
export const getKingdomBiomeOverride = (_x: number, _z: number): string | null => null;
export const isInsideKingdomClearZone = (_x: number, _z: number): boolean => false;
export const getKingdomBlockAt = (_x: number, _y: number, _z: number): number => -1;
export const getHighestKingdomBlockY = (_x: number, _z: number, _startY?: number): number => -9999;
export const getNearestKingdomSpec = (_x: number, _z: number): { chebDist: number; spec: { baseY: number } } | null => null;
