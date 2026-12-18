import type { BiomeState } from '../../world/biomes';
import type { ClimateState, Season } from '../../world/climate';
import type { GlobalGeography } from '../../world/terrainGeography';

export type EnvironmentZoneKey =
  | 'temperate_forest'
  | 'temperate_prairie'
  | 'taiga'
  | 'tundra'
  | 'tropical_rainforest'
  | 'swamp'
  | 'savanna'
  | 'desert'
  | 'beach'
  | 'mountain'
  | 'autumn';

export interface WeightedAssetEntry {
  id: string;
  weight: number;
  companions?: Array<{ id: string; chance: number; minR: number; maxR: number }>;
}

export interface BiomeEnvironmentProfile {
  zone: EnvironmentZoneKey;
  /** Target candidate slots per 32x32 cell at 1.0x grassDensity */
  baseSlotsPerCell: number;
  /** Fraction of cell allowed as open grassy clearing vs clustered pocket [0..1] */
  clearingThreshold: number;
  /** Maximum terrain slope allowed for normal flora */
  maxSlope: number;
  /** Hero focal assets (logs, stumps, big boulders, saguaros, ice spires) */
  heroAssets: WeightedAssetEntry[];
  /** Medium shrubs, flowers, ferns, mushrooms, tiles */
  midAssets: WeightedAssetEntry[];
  /** Dense ground cover: grass tufts, clovers, pebbles, twigs, leaves */
  groundAssets: WeightedAssetEntry[];
}

const PROFILES: Record<EnvironmentZoneKey, BiomeEnvironmentProfile> = {
  temperate_forest: {
    zone: 'temperate_forest',
    baseSlotsPerCell: 22,
    clearingThreshold: 0.24,
    maxSlope: 0.36,
    heroAssets: [
      {
        id: 'hollow_log_large_mushroom',
        weight: 16,
        companions: [
          { id: 'mushroom_red_cluster', chance: 0.75, minR: 1.0, maxR: 1.9 },
          { id: 'fern_medium', chance: 0.7, minR: 1.1, maxR: 2.2 },
          { id: 'tile_pebble_dirt', chance: 0.5, minR: 0.8, maxR: 1.7 },
        ],
      },
      {
        id: 'hollow_log_shelf_fungi',
        weight: 14,
        companions: [
          { id: 'mushroom_ochre_cluster', chance: 0.75, minR: 0.9, maxR: 1.8 },
          { id: 'moss_tile_flat', chance: 0.6, minR: 0.8, maxR: 1.8 },
        ],
      },
      {
        id: 'hollow_log_vine_strapped',
        weight: 10,
        companions: [
          { id: 'clover_medium', chance: 0.7, minR: 0.9, maxR: 1.8 },
          { id: 'twig_small_y', chance: 0.5, minR: 0.9, maxR: 1.9 },
        ],
      },
      {
        id: 'hollow_log_split_mossy',
        weight: 10,
        companions: [{ id: 'mushroom_brown_cluster', chance: 0.65, minR: 0.9, maxR: 1.8 }],
      },
      {
        id: 'fallen_trunk_mossy_slender',
        weight: 10,
        companions: [{ id: 'fern_small', chance: 0.6, minR: 0.8, maxR: 1.6 }],
      },
      {
        id: 'fallen_trunk_twined_vines',
        weight: 8,
        companions: [{ id: 'clover_white_bloom', chance: 0.6, minR: 0.8, maxR: 1.6 }],
      },
      {
        id: 'stump_fresh_cut',
        weight: 14,
        companions: [
          { id: 'clover_small', chance: 0.7, minR: 0.7, maxR: 1.5 },
          { id: 'grass_medium', chance: 0.8, minR: 0.8, maxR: 1.6 },
        ],
      },
      {
        id: 'stump_shelf_mushroom',
        weight: 14,
        companions: [
          { id: 'mushroom_ochre_cluster', chance: 0.65, minR: 0.8, maxR: 1.6 },
          { id: 'fern_small', chance: 0.6, minR: 0.8, maxR: 1.6 },
        ],
      },
      {
        id: 'stump_moss_top',
        weight: 12,
        companions: [{ id: 'clover_dense_carpet', chance: 0.65, minR: 0.8, maxR: 1.6 }],
      },
      {
        id: 'stump_root_ancient',
        weight: 10,
        companions: [{ id: 'fern_dense', chance: 0.65, minR: 0.9, maxR: 1.8 }],
      },
      {
        id: 'stump_decayed_mossy',
        weight: 10,
        companions: [{ id: 'mushroom_tall_brown_cluster', chance: 0.6, minR: 0.8, maxR: 1.6 }],
      },
      {
        id: 'rock_mossy_large',
        weight: 12,
        companions: [
          { id: 'pebble_cluster_angular', chance: 0.75, minR: 0.9, maxR: 1.8 },
          { id: 'grass_tall', chance: 0.65, minR: 1.0, maxR: 2.0 },
        ],
      },
      { id: 'rock_mossy_medium', weight: 14 },
      { id: 'tile_stone_puddle', weight: 6 },
      { id: 'moss_block_overgrown', weight: 8 },
    ],
    midAssets: [
      { id: 'shrub_rosette_small', weight: 14 },
      { id: 'shrub_low_layered', weight: 12 },
      { id: 'shrub_compact_broad', weight: 10 },
      { id: 'shrub_fan_frond', weight: 10 },
      { id: 'shrub_dense_cube', weight: 6 },
      { id: 'shrub_berry_bush', weight: 8 },
      { id: 'fern_small', weight: 16 },
      { id: 'fern_medium', weight: 14 },
      { id: 'fern_dense', weight: 10 },
      { id: 'flower_daisy_white', weight: 14 },
      { id: 'flower_yellow_cluster', weight: 12 },
      { id: 'flower_red_poppy', weight: 8 },
      { id: 'flower_lavender_tall', weight: 12 },
      { id: 'flower_pink_spire', weight: 8 },
      { id: 'flower_blue_cluster', weight: 9 },
      { id: 'flower_tall_white', weight: 8 },
      { id: 'flower_purple_dense', weight: 9 },
      { id: 'flower_yellow_bell', weight: 6 },
      { id: 'mushroom_red_small', weight: 7 },
      { id: 'mushroom_red_cluster', weight: 6 },
      { id: 'mushroom_brown_cluster', weight: 8 },
      { id: 'mushroom_ochre_cluster', weight: 7 },
      { id: 'mushroom_shelf_polypore_block', weight: 4 },
      { id: 'branch_forked_large', weight: 9 },
      { id: 'branch_forked_medium', weight: 9 },
      { id: 'tile_pebble_dirt', weight: 8 },
      { id: 'tile_moss_dirt', weight: 9 },
      { id: 'tile_moss_stone_patch', weight: 8 },
      { id: 'ivy_bush_tile', weight: 7 },
      { id: 'creeper_white_vine', weight: 6 },
      { id: 'creeper_red_berry_mat', weight: 5 },
      { id: 'leaf_scatter_brown', weight: 6 },
      { id: 'bird_nest_eggs', weight: 2 },
    ],
    groundAssets: [
      { id: 'grass_short', weight: 24 },
      { id: 'grass_medium', weight: 24 },
      { id: 'grass_tall', weight: 16 },
      { id: 'grass_mixed_irregular', weight: 14 },
      { id: 'clover_small', weight: 16 },
      { id: 'clover_medium', weight: 14 },
      { id: 'clover_dense_carpet', weight: 10 },
      { id: 'clover_white_bloom', weight: 10 },
      { id: 'moss_tile_flat', weight: 10 },
      { id: 'twig_small_y', weight: 9 },
      { id: 'twig_forked_pair', weight: 8 },
      { id: 'twig_crossed_cluster', weight: 8 },
      { id: 'leaf_pile_green', weight: 9 },
      { id: 'leaf_scatter_brown', weight: 10 },
      { id: 'rock_pebble_trio', weight: 8 },
      { id: 'pebble_cluster_angular', weight: 8 },
      { id: 'acorn_pair', weight: 4 },
      { id: 'soil_seed_clumps', weight: 5 },
      { id: 'feather_voxel', weight: 2 },
    ],
  },

  temperate_prairie: {
    zone: 'temperate_prairie',
    baseSlotsPerCell: 22,
    clearingThreshold: 0.28,
    maxSlope: 0.34,
    heroAssets: [
      {
        id: 'rock_mossy_medium',
        weight: 14,
        companions: [
          { id: 'flower_daisy_white', chance: 0.7, minR: 0.8, maxR: 1.6 },
          { id: 'pebble_cluster_angular', chance: 0.6, minR: 0.8, maxR: 1.6 },
        ],
      },
      { id: 'rock_weathered_cluster', weight: 12 },
      { id: 'stump_fresh_cut', weight: 8 },
      { id: 'tile_stone_puddle', weight: 8 },
      { id: 'tile_pink_flower_meadow', weight: 16 },
      { id: 'tile_mixed_flower_meadow', weight: 18 },
    ],
    midAssets: [
      { id: 'flower_daisy_white', weight: 18 },
      { id: 'flower_yellow_cluster', weight: 16 },
      { id: 'flower_red_poppy', weight: 12 },
      { id: 'flower_lavender_tall', weight: 16 },
      { id: 'flower_pink_spire', weight: 12 },
      { id: 'flower_blue_cluster', weight: 14 },
      { id: 'flower_tall_white', weight: 12 },
      { id: 'flower_orange_cluster', weight: 10 },
      { id: 'flower_purple_dense', weight: 10 },
      { id: 'flower_purple_wild', weight: 10 },
      { id: 'flower_sunflower', weight: 9 },
      { id: 'flower_cobalt_wild', weight: 8 },
      { id: 'shrub_rosette_small', weight: 10 },
      { id: 'shrub_low_layered', weight: 8 },
      { id: 'shrub_berry_bush', weight: 5 },
      { id: 'creeper_yellow_vine', weight: 9 },
      { id: 'creeper_white_vine', weight: 9 },
      { id: 'creeper_blue_vine', weight: 8 },
      { id: 'tile_pebble_dirt', weight: 7 },
      { id: 'tile_gravel_patch', weight: 6 },
      { id: 'bird_nest_eggs', weight: 2 },
    ],
    groundAssets: [
      { id: 'grass_short', weight: 24 },
      { id: 'grass_medium', weight: 26 },
      { id: 'grass_tall', weight: 22 },
      { id: 'grass_dense_tall', weight: 14 },
      { id: 'grass_yellow_tipped', weight: 14 },
      { id: 'grass_mixed_irregular', weight: 16 },
      { id: 'clover_small', weight: 14 },
      { id: 'clover_medium', weight: 14 },
      { id: 'clover_white_bloom', weight: 14 },
      { id: 'rock_pebble_trio', weight: 7 },
      { id: 'soil_seed_clumps', weight: 6 },
      { id: 'feather_voxel', weight: 3 },
    ],
  },

  autumn: {
    zone: 'autumn',
    baseSlotsPerCell: 24,
    clearingThreshold: 0.24,
    maxSlope: 0.36,
    heroAssets: [
      {
        id: 'hollow_log_shelf_fungi',
        weight: 16,
        companions: [
          { id: 'leaf_pile_orange', chance: 0.85, minR: 0.9, maxR: 1.9 },
          { id: 'mushroom_ochre_cluster', chance: 0.7, minR: 0.8, maxR: 1.7 },
        ],
      },
      {
        id: 'stump_shelf_mushroom',
        weight: 15,
        companions: [
          { id: 'fern_autumn_red', chance: 0.75, minR: 0.7, maxR: 1.6 },
          { id: 'leaf_pile_crimson', chance: 0.7, minR: 0.8, maxR: 1.6 },
        ],
      },
      { id: 'stump_decayed_mossy', weight: 12 },
      { id: 'rock_mossy_large', weight: 10 },
    ],
    midAssets: [
      { id: 'fern_autumn_red', weight: 22 },
      { id: 'leaf_pile_orange', weight: 24 },
      { id: 'leaf_pile_crimson', weight: 20 },
      { id: 'leaf_pile_yellow', weight: 20 },
      { id: 'leaf_scatter_brown', weight: 18 },
      { id: 'leaf_scatter_gold', weight: 16 },
      { id: 'mushroom_ochre_cluster', weight: 12 },
      { id: 'mushroom_brown_cluster', weight: 12 },
      { id: 'mushroom_tall_brown_cluster', weight: 10 },
      { id: 'mushroom_coral_orange', weight: 8 },
      { id: 'branch_forked_large', weight: 12 },
      { id: 'branch_forked_medium', weight: 10 },
      { id: 'creeper_red_berry_mat', weight: 8 },
    ],
    groundAssets: [
      { id: 'leaf_pile_orange', weight: 20 },
      { id: 'leaf_scatter_brown', weight: 22 },
      { id: 'leaf_scatter_gold', weight: 18 },
      { id: 'leaf_pile_yellow', weight: 16 },
      { id: 'grass_yellow_tipped', weight: 14 },
      { id: 'grass_short', weight: 12 },
      { id: 'twig_small_y', weight: 10 },
      { id: 'twig_forked_pair', weight: 10 },
      { id: 'acorn_pair', weight: 8 },
      { id: 'pinecone_voxel', weight: 6 },
      { id: 'rock_pebble_trio', weight: 6 },
    ],
  },

  taiga: {
    zone: 'taiga',
    baseSlotsPerCell: 20,
    clearingThreshold: 0.26,
    maxSlope: 0.4,
    heroAssets: [
      {
        id: 'stump_shelf_mushroom',
        weight: 16,
        companions: [
          { id: 'pinecone_voxel', chance: 0.75, minR: 0.7, maxR: 1.5 },
          { id: 'fern_small', chance: 0.7, minR: 0.8, maxR: 1.6 },
        ],
      },
      { id: 'stump_moss_top', weight: 14 },
      {
        id: 'hollow_log_split_mossy',
        weight: 12,
        companions: [{ id: 'mushroom_brown_cluster', chance: 0.7, minR: 0.9, maxR: 1.8 }],
      },
      { id: 'rock_mossy_large', weight: 14 },
      { id: 'rock_mossy_medium', weight: 14 },
    ],
    midAssets: [
      { id: 'fern_small', weight: 20 },
      { id: 'fern_medium', weight: 16 },
      { id: 'shrub_berry_bush', weight: 12 },
      { id: 'shrub_rosette_small', weight: 10 },
      { id: 'mushroom_red_small', weight: 10 },
      { id: 'mushroom_brown_cluster', weight: 12 },
      { id: 'mushroom_shelf_polypore_block', weight: 6 },
      { id: 'branch_forked_medium', weight: 12 },
      { id: 'tile_moss_stone_patch', weight: 10 },
      { id: 'creeper_red_berry_mat', weight: 10 },
      { id: 'bird_nest_eggs', weight: 3 },
    ],
    groundAssets: [
      { id: 'grass_short', weight: 18 },
      { id: 'grass_medium', weight: 16 },
      { id: 'pinecone_voxel', weight: 16 },
      { id: 'moss_tile_flat', weight: 14 },
      { id: 'clover_small', weight: 10 },
      { id: 'twig_small_y', weight: 10 },
      { id: 'twig_crossed_cluster', weight: 10 },
      { id: 'pebble_cluster_angular', weight: 12 },
      { id: 'rock_pebble_trio', weight: 10 },
    ],
  },

  tundra: {
    zone: 'tundra',
    baseSlotsPerCell: 16,
    clearingThreshold: 0.34,
    maxSlope: 0.38,
    heroAssets: [
      {
        id: 'snow_ice_crystals_tall',
        weight: 22,
        companions: [{ id: 'snow_ice_crystals_cluster', chance: 0.75, minR: 0.9, maxR: 1.9 }],
      },
      { id: 'snow_ice_crystals_cluster', weight: 18 },
      { id: 'snow_berry_bush', weight: 14 },
      { id: 'rock_weathered_cluster', weight: 10 },
    ],
    midAssets: [
      { id: 'snow_berry_bush', weight: 22 },
      { id: 'snow_soil_tile', weight: 20 },
      { id: 'snow_ice_crystals_cluster', weight: 14 },
      { id: 'mountain_purple_flower_rock', weight: 8 },
      { id: 'bone_voxel', weight: 5 },
    ],
    groundAssets: [
      { id: 'snow_soil_tile', weight: 26 },
      { id: 'pebble_cluster_angular', weight: 16 },
      { id: 'rock_pebble_trio', weight: 14 },
      { id: 'twig_small_y', weight: 8 },
      { id: 'bone_voxel', weight: 6 },
    ],
  },

  tropical_rainforest: {
    zone: 'tropical_rainforest',
    baseSlotsPerCell: 28,
    clearingThreshold: 0.16,
    maxSlope: 0.38,
    heroAssets: [
      {
        id: 'hollow_log_vine_strapped',
        weight: 16,
        companions: [
          { id: 'jungle_broadleaf_rosette', chance: 0.8, minR: 1.0, maxR: 2.0 },
          { id: 'mushroom_coral_orange', chance: 0.6, minR: 0.9, maxR: 1.7 },
        ],
      },
      { id: 'hollow_log_shelf_fungi', weight: 14 },
      { id: 'jungle_flowering_shrub_orange', weight: 16 },
      { id: 'jungle_giant_fern', weight: 16 },
      { id: 'moss_block_overgrown', weight: 12 },
      { id: 'biolum_cyan_crystal_block', weight: 4 },
    ],
    midAssets: [
      { id: 'jungle_broadleaf_rosette', weight: 22 },
      { id: 'jungle_flowering_shrub_orange', weight: 18 },
      { id: 'jungle_giant_fern', weight: 20 },
      { id: 'shrub_fan_frond', weight: 16 },
      { id: 'fern_dense', weight: 16 },
      { id: 'ivy_bush_tile', weight: 12 },
      { id: 'mushroom_coral_orange', weight: 10 },
      { id: 'biolum_moss_cube', weight: 5 },
      { id: 'biolum_mushroom_blue', weight: 5 },
      { id: 'biolum_spore_stalks_cyan', weight: 5 },
      { id: 'flower_exotic_dark_purple', weight: 6 },
    ],
    groundAssets: [
      { id: 'grass_dense_tall', weight: 20 },
      { id: 'grass_tall', weight: 18 },
      { id: 'fern_medium', weight: 16 },
      { id: 'clover_dense_carpet', weight: 14 },
      { id: 'moss_tile_flat', weight: 16 },
      { id: 'creeper_yellow_vine', weight: 10 },
      { id: 'leaf_pile_green', weight: 12 },
    ],
  },

  swamp: {
    zone: 'swamp',
    baseSlotsPerCell: 24,
    clearingThreshold: 0.22,
    maxSlope: 0.3,
    heroAssets: [
      {
        id: 'swamp_lilypad_water_tile',
        weight: 18,
        companions: [{ id: 'swamp_cattails', chance: 0.85, minR: 0.8, maxR: 1.6 }],
      },
      { id: 'swamp_drooping_bush', weight: 16 },
      {
        id: 'hollow_log_large_mushroom',
        weight: 14,
        companions: [
          { id: 'biolum_mushroom_purple', chance: 0.65, minR: 0.9, maxR: 1.8 },
          { id: 'moss_tile_flat', chance: 0.7, minR: 0.8, maxR: 1.6 },
        ],
      },
      { id: 'stump_decayed_mossy', weight: 14 },
      { id: 'biolum_moss_cube', weight: 8 },
      { id: 'mycelium_purple_tile', weight: 10 },
    ],
    midAssets: [
      { id: 'swamp_cattails', weight: 24 },
      { id: 'swamp_mud_moss_tile', weight: 18 },
      { id: 'fern_medium', weight: 12 },
      { id: 'mushroom_shelf_polypore_block', weight: 10 },
      { id: 'biolum_mushroom_blue', weight: 12 },
      { id: 'biolum_mushroom_purple', weight: 12 },
      { id: 'biolum_spore_stalks_cyan', weight: 10 },
      { id: 'flower_exotic_dark_purple', weight: 8 },
      { id: 'tile_stone_puddle', weight: 10 },
    ],
    groundAssets: [
      { id: 'moss_tile_flat', weight: 20 },
      { id: 'swamp_mud_moss_tile', weight: 18 },
      { id: 'grass_tall', weight: 16 },
      { id: 'grass_mixed_irregular', weight: 14 },
      { id: 'creeper_blue_vine', weight: 10 },
      { id: 'bone_voxel', weight: 4 },
      { id: 'skull_voxel', weight: 2 },
    ],
  },

  savanna: {
    zone: 'savanna',
    baseSlotsPerCell: 18,
    clearingThreshold: 0.3,
    maxSlope: 0.35,
    heroAssets: [
      { id: 'rock_weathered_cluster', weight: 16 },
      { id: 'desert_dead_bush_large', weight: 14 },
      { id: 'desert_sandstone_rubble', weight: 14 },
      { id: 'stump_decayed_mossy', weight: 8 },
    ],
    midAssets: [
      { id: 'desert_dry_shrub_small', weight: 18 },
      { id: 'desert_agave_succulent', weight: 14 },
      { id: 'flower_sunflower', weight: 12 },
      { id: 'flower_orange_cluster', weight: 10 },
      { id: 'tile_pebble_dirt', weight: 12 },
      { id: 'branch_forked_medium', weight: 10 },
    ],
    groundAssets: [
      { id: 'grass_yellow_tipped', weight: 28 },
      { id: 'grass_tall', weight: 18 },
      { id: 'grass_short', weight: 14 },
      { id: 'pebble_cluster_angular', weight: 10 },
      { id: 'soil_seed_clumps', weight: 10 },
      { id: 'bone_voxel', weight: 5 },
    ],
  },

  desert: {
    zone: 'desert',
    baseSlotsPerCell: 16,
    clearingThreshold: 0.38,
    maxSlope: 0.36,
    heroAssets: [
      {
        id: 'desert_saguaro_bloom_tall',
        weight: 20,
        companions: [
          { id: 'desert_sandstone_rubble', chance: 0.65, minR: 0.9, maxR: 1.9 },
          { id: 'desert_dry_shrub_small', chance: 0.55, minR: 1.0, maxR: 2.2 },
        ],
      },
      { id: 'desert_cactus_bloom_short', weight: 18 },
      { id: 'desert_dead_bush_large', weight: 16 },
      { id: 'desert_sandstone_rubble', weight: 16 },
    ],
    midAssets: [
      { id: 'desert_dry_shrub_small', weight: 22 },
      { id: 'desert_agave_succulent', weight: 20 },
      { id: 'desert_sandstone_rubble', weight: 16 },
      { id: 'desert_cactus_bloom_short', weight: 10 },
      { id: 'bone_voxel', weight: 8 },
      { id: 'skull_voxel', weight: 6 },
    ],
    groundAssets: [
      { id: 'desert_sand_ripple_tile', weight: 32 },
      { id: 'desert_dry_shrub_small', weight: 18 },
      { id: 'bone_voxel', weight: 10 },
      { id: 'skull_voxel', weight: 6 },
      { id: 'rock_pebble_trio', weight: 10 },
    ],
  },

  beach: {
    zone: 'beach',
    baseSlotsPerCell: 16,
    clearingThreshold: 0.32,
    maxSlope: 0.32,
    heroAssets: [
      {
        id: 'coastal_driftwood_beams',
        weight: 22,
        companions: [
          { id: 'coastal_seashells', chance: 0.75, minR: 0.8, maxR: 1.8 },
          { id: 'coastal_dune_grass', chance: 0.7, minR: 0.9, maxR: 1.9 },
        ],
      },
      { id: 'rock_weathered_cluster', weight: 12 },
    ],
    midAssets: [
      { id: 'coastal_dune_grass', weight: 28 },
      { id: 'coastal_starfish_orange', weight: 16 },
      { id: 'coastal_seashells', weight: 20 },
      { id: 'coastal_seaweed_mat', weight: 18 },
      { id: 'coastal_driftwood_beams', weight: 10 },
    ],
    groundAssets: [
      { id: 'coastal_sand_tile', weight: 24 },
      { id: 'coastal_seashells', weight: 24 },
      { id: 'coastal_seaweed_mat', weight: 18 },
      { id: 'coastal_starfish_orange', weight: 14 },
      { id: 'rock_pebble_trio', weight: 14 },
      { id: 'feather_voxel', weight: 8 },
    ],
  },

  mountain: {
    zone: 'mountain',
    baseSlotsPerCell: 18,
    clearingThreshold: 0.3,
    maxSlope: 0.48,
    heroAssets: [
      { id: 'rock_weathered_cluster', weight: 22 },
      { id: 'rock_mossy_large', weight: 14 },
      { id: 'mountain_volcanic_lava_rock', weight: 8 },
    ],
    midAssets: [
      { id: 'mountain_purple_flower_rock', weight: 22 },
      { id: 'mountain_gravel_scree_tile', weight: 24 },
      { id: 'rock_mossy_medium', weight: 14 },
      { id: 'pinecone_voxel', weight: 8 },
    ],
    groundAssets: [
      { id: 'mountain_gravel_scree_tile', weight: 28 },
      { id: 'pebble_cluster_angular', weight: 24 },
      { id: 'rock_pebble_trio', weight: 20 },
      { id: 'grass_short', weight: 12 },
    ],
  },
};

export function resolveEnvironmentZone(
  biome: BiomeState,
  climate: ClimateState,
  geo: GlobalGeography,
  height: number,
  season: Season
): EnvironmentZoneKey {
  if (height <= 3 && (geo.isBeach || (geo.isOcean && height >= 0))) {
    return 'beach';
  }
  if (
    climate.eligibleForSnow ||
    (biome.snowProbability > 0.5 && climate.temperature <= 0.26) ||
    biome.biome === 'tundra' ||
    biome.biome === 'polar_tundra' ||
    biome.biome === 'arctic_tundra' ||
    biome.biome === 'shrub_tundra' ||
    biome.biome === 'polar_plain' ||
    biome.biome === 'polar_rocky_terrain' ||
    biome.biome === 'glacial_lowland' ||
    biome.biome === 'rocky_tundra'
  ) {
    return 'tundra';
  }
  if (climate.slope > 0.44 || height >= 78 || biome.biome === 'alpine') {
    return 'mountain';
  }
  // Natural desert oases or karst cenote rims with lush grass/moss sustain rainforest-style ground flora
  if ((biome.biome === 'desert' || biome.biome === 'hot_desert') && biome.surfaceBlock.includes('grass')) {
    return 'tropical_rainforest';
  }
  if (
    season === 'autumn' &&
    (biome.biome === 'temperate_forest' ||
      biome.biome === 'temperate_prairie' ||
      biome.biome === 'temperate_grassland')
  ) {
    return 'autumn';
  }
  const id = biome.biome;
  if (id in PROFILES) return id as EnvironmentZoneKey;
  if (id === 'boreal_forest' || id === 'boreal_open_forest' || id === 'subalpine_forest') return 'taiga';
  if (id === 'hot_desert' || id === 'sand_desert' || id === 'rocky_desert' || id === 'extreme_desert') return 'desert';
  if (id === 'dry_savanna' || id === 'tropical_savanna' || id === 'semi_arid_grassland' || id === 'mediterranean_woodland') {
    return 'savanna';
  }
  if (id === 'dense_tropical_forest') return 'tropical_rainforest';
  if (id === 'temperate_wetland' || id === 'warm_wetland' || id === 'tropical_wetland') return 'swamp';
  if (id === 'temperate_grassland') return 'temperate_prairie';

  switch (biome.family) {
    case 'Tundra':
      return 'tundra';
    case 'Alpine / Montane':
      return 'mountain';
    case 'Boreal Forest / Taiga':
      return 'taiga';
    case 'Hot Desert':
      return 'desert';
    case 'Tropical Savanna / Cerrado':
    case 'Semi-Arid / Steppe':
    case 'Mediterranean Woodland / Scrub':
      return 'savanna';
    case 'Tropical Rainforest':
    case 'Tropical Seasonal Forest':
      return 'tropical_rainforest';
    case 'Wetlands':
      return 'swamp';
    case 'Temperate Grassland':
      return 'temperate_prairie';
    default:
      return 'temperate_forest';
  }
}

export interface GrassCarpetConfig {
  /** Fraction [0..1] of valid grassy blocks covered with full-block grass at 1.0x density */
  coverage: number;
  /** Weight bias toward tall grass [0..1] (0 = mostly short/medium, 1 = mostly medium/tall) */
  tallBias: number;
  /** Allow golden-plume tall grass variants (prairie, savanna, autumn, swamp) */
  allowYellowTips: boolean;
  /** Allow lush jungle dense tall grass */
  allowDenseTall: boolean;
}

const GRASS_CARPET_CONFIGS: Record<EnvironmentZoneKey, GrassCarpetConfig> = {
  temperate_prairie: { coverage: 0.74, tallBias: 0.58, allowYellowTips: true, allowDenseTall: true },
  temperate_forest: { coverage: 0.68, tallBias: 0.44, allowYellowTips: true, allowDenseTall: false },
  tropical_rainforest: { coverage: 0.76, tallBias: 0.64, allowYellowTips: false, allowDenseTall: true },
  swamp: { coverage: 0.68, tallBias: 0.56, allowYellowTips: true, allowDenseTall: true },
  savanna: { coverage: 0.66, tallBias: 0.50, allowYellowTips: true, allowDenseTall: false },
  autumn: { coverage: 0.66, tallBias: 0.34, allowYellowTips: true, allowDenseTall: false },
  taiga: { coverage: 0.62, tallBias: 0.26, allowYellowTips: false, allowDenseTall: false },
  mountain: { coverage: 0.52, tallBias: 0.18, allowYellowTips: false, allowDenseTall: false },
  tundra: { coverage: 0.0, tallBias: 0.0, allowYellowTips: false, allowDenseTall: false },
  desert: { coverage: 0.0, tallBias: 0.0, allowYellowTips: false, allowDenseTall: false },
  beach: { coverage: 0.0, tallBias: 0.0, allowYellowTips: false, allowDenseTall: false },
};

export function getGrassCarpetConfig(zone: EnvironmentZoneKey): GrassCarpetConfig {
  return GRASS_CARPET_CONFIGS[zone] ?? GRASS_CARPET_CONFIGS.temperate_forest;
}

export function getBiomeEnvironmentProfile(zone: EnvironmentZoneKey): BiomeEnvironmentProfile {
  return PROFILES[zone] ?? PROFILES.temperate_forest;
}

export function pickWeightedEntry(entries: WeightedAssetEntry[], roll01: number): WeightedAssetEntry {
  let total = 0;
  for (let i = 0; i < entries.length; i++) total += entries[i].weight;
  if (total <= 0) return entries[0];
  let target = roll01 * total;
  for (let i = 0; i < entries.length; i++) {
    target -= entries[i].weight;
    if (target <= 0) return entries[i];
  }
  return entries[entries.length - 1];
}
