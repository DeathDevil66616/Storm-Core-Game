import { pushGrassBlade, pushSteppedFrond, pushVoxelCrossBlossom, vHash } from '../core/VoxelBuilder';
import type { EnvironmentAssetBlueprint, VoxelBoxSpec } from '../core/types';

// Exact mandatory desert/arid reference palette
const D_SAND_MID = '#E8CD91';
const D_SAND_LIGHT = '#F1DCA9';
const D_SAND_SHADE = '#D8B477';
const D_WOOD_LIGHT = '#C79A5B';
const D_WOOD_DARK = '#A47B3C';
const D_BARK_DEEP = '#75512E';
const D_CACTUS_GREEN = '#628D38';
const D_CACTUS_DARK = '#4C712A';
const D_CACTUS_FLOWER = '#D94C91';
const D_CACTUS_FLOWER_CORE = '#F58CC0';

const DIRT_PAL = ['#4A2E17', '#5E3C20', '#724B29'];
const MOSS_PAL = ['#3A7716', '#54A024', '#74C438'];
const STONE_PAL = ['#686F74', '#868D92', '#A6ADB2'];

function buildSubdividedTerrainTile(
  dirtCols: string[],
  topCols: string[],
  half: number = 7.5
): VoxelBoxSpec[] {
  return [
    {
      x0: -half,
      y0: 0,
      z0: -half,
      x1: half,
      y1: 1.1,
      z1: half,
      color: dirtCols[1],
      palette: dirtCols,
      subdivide: true,
      lod1: true,
    },
    {
      x0: -half,
      y0: 1.1,
      z0: -half,
      x1: half,
      y1: 1.8,
      z1: half,
      color: topCols[1],
      palette: topCols,
      subdivide: true,
      lod1: true,
    },
  ];
}

export const BIOME_GROUND_COVER_ASSETS: EnvironmentAssetBlueprint[] = [
  // ============================================================
  // COLLECTION A BOTTOM ROW: Detailed Terrain Tiles
  // ============================================================
  {
    id: 'tile_pebble_dirt',
    name: 'Tile de Terra com Pedregulhos',
    category: 'GroundCover',
    subcategory: 'ForestPlains',
    materialChannel: 'wood_stone',
    castShadow: false,
    flatFootprintRadius: 0.55,
    biomes: ['temperate_forest', 'temperate_prairie', 'savanna'],
    buildBoxes: () => {
      const b = buildSubdividedTerrainTile(DIRT_PAL, ['#5A391E', '#704A2B', '#4B8222'], 7.4);
      const stoneCols = ['#9BA2A6', '#787F84', '#B8BEC2', '#CFC0A3'];
      for (let i = 0; i < 16; i++) {
        const px = -5.8 + vHash(i, 1, 10) * 11.6;
        const pz = -5.8 + vHash(i, 2, 10) * 11.6;
        const sz = 0.65 + vHash(i, 3, 10) * 1.0;
        b.push({
          x0: px - sz,
          y0: 1.8,
          z0: pz - sz,
          x1: px + sz,
          y1: 2.5 + vHash(i, 4, 10) * 0.8,
          z1: pz + sz,
          color: stoneCols[i % stoneCols.length],
          lod1: i < 5,
        });
      }
      return b;
    },
  },
  {
    id: 'tile_moss_dirt',
    name: 'Tile de Terra com Musgo',
    category: 'GroundCover',
    subcategory: 'ForestPlains',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.55,
    biomes: ['temperate_forest', 'taiga', 'swamp'],
    buildBoxes: () => {
      const b = buildSubdividedTerrainTile(DIRT_PAL, MOSS_PAL, 7.4);
      for (let i = 0; i < 14; i++) {
        const px = -5.6 + vHash(i, 1, 20) * 11.2;
        const pz = -5.6 + vHash(i, 2, 20) * 11.2;
        const w = 1.1 + vHash(i, 3, 20) * 1.4;
        b.push({
          x0: px - w,
          y0: 1.8,
          z0: pz - w,
          x1: px + w,
          y1: 2.4 + (i % 2) * 0.45,
          z1: pz + w,
          color: i % 3 === 0 ? '#74C738' : '#56A227',
          lod1: i < 4,
        });
      }
      return b;
    },
  },
  {
    id: 'tile_gravel_patch',
    name: 'Tile de Cascalho Claro',
    category: 'GroundCover',
    subcategory: 'ForestPlains',
    materialChannel: 'wood_stone',
    castShadow: false,
    flatFootprintRadius: 0.55,
    biomes: ['temperate_forest', 'temperate_prairie', 'taiga'],
    buildBoxes: () => {
      const b = buildSubdividedTerrainTile(DIRT_PAL, ['#7D7970', '#969288', '#5E4226'], 7.4);
      const cols = ['#CFCAC0', '#ADA99F', '#E6E1D6', '#8E8A80'];
      for (let i = 0; i < 20; i++) {
        const px = -5.8 + vHash(i, 1, 30) * 11.6;
        const pz = -5.8 + vHash(i, 2, 30) * 11.6;
        const sz = 0.6 + vHash(i, 3, 30) * 0.85;
        b.push({
          x0: px - sz,
          y0: 1.8,
          z0: pz - sz,
          x1: px + sz,
          y1: 2.55,
          z1: pz + sz,
          color: cols[i % cols.length],
          lod1: i < 6,
        });
      }
      return b;
    },
  },
  {
    id: 'tile_moss_stone_patch',
    name: 'Tile de Pedra e Musgo',
    category: 'GroundCover',
    subcategory: 'ForestPlains',
    materialChannel: 'wood_stone',
    castShadow: false,
    flatFootprintRadius: 0.55,
    biomes: ['temperate_forest', 'taiga', 'swamp'],
    buildBoxes: () => {
      const b = buildSubdividedTerrainTile(DIRT_PAL, MOSS_PAL, 7.4);
      for (let i = 0; i < 9; i++) {
        const px = -5.2 + vHash(i, 1, 40) * 10.4;
        const pz = -5.2 + vHash(i, 2, 40) * 10.4;
        const w = 1.15 + vHash(i, 3, 40) * 1.3;
        b.push(
          { x0: px - w, y0: 1.8, z0: pz - w, x1: px + w, y1: 3.2, z1: pz + w, color: STONE_PAL[i % STONE_PAL.length], lod1: true },
          { x0: px - w * 0.68, y0: 3.2, z0: pz - w * 0.68, x1: px + w * 0.68, y1: 3.8, z1: pz + w * 0.68, color: '#65AD32', lod1: false }
        );
      }
      return b;
    },
  },
  {
    id: 'tile_pink_flower_meadow',
    name: 'Tile de Pradaria com Flores Rosas',
    category: 'GroundCover',
    subcategory: 'ForestPlains',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.55,
    biomes: ['temperate_prairie', 'temperate_forest'],
    buildBoxes: () => {
      const b = buildSubdividedTerrainTile(DIRT_PAL, MOSS_PAL, 7.4);
      const blossoms = ['#F27CA8', '#FFFFFF', '#F7A8C8'];
      for (let i = 0; i < 11; i++) {
        const px = -5.4 + vHash(i, 1, 50) * 10.8;
        const pz = -5.4 + vHash(i, 2, 50) * 10.8;
        const h = 2.6 + (i % 3) * 0.45;
        b.push({ x0: px - 0.18, y0: 1.75, z0: pz - 0.18, x1: px + 0.18, y1: h + 0.08, z1: pz + 0.18, color: '#397A1E', sway: 0.25, lod1: false });
        pushVoxelCrossBlossom(b, px, h, pz, 0.85, blossoms[i % blossoms.length], '#FFD9E8', '#F5CE36', 0.35, 'notched', 6);
      }
      return b;
    },
  },
  {
    id: 'tile_mixed_flower_meadow',
    name: 'Tile de Pradaria Multiflores',
    category: 'GroundCover',
    subcategory: 'ForestPlains',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.55,
    biomes: ['temperate_prairie', 'temperate_forest'],
    buildBoxes: () => {
      const b = buildSubdividedTerrainTile(DIRT_PAL, MOSS_PAL, 7.4);
      const blossoms = ['#F5D638', '#F27CA8', '#FFFFFF', '#4D8FF0'];
      const highlights = ['#FFF08A', '#FFB5D2', '#EEF3F7', '#8CC0FF'];
      for (let i = 0; i < 11; i++) {
        const px = -5.4 + vHash(i, 1, 60) * 10.8;
        const pz = -5.4 + vHash(i, 2, 60) * 10.8;
        const h = 2.6 + (i % 3) * 0.45;
        b.push({ x0: px - 0.18, y0: 1.75, z0: pz - 0.18, x1: px + 0.18, y1: h + 0.08, z1: pz + 0.18, color: '#397A1E', sway: 0.25, lod1: false });
        pushVoxelCrossBlossom(b, px, h, pz, 0.85, blossoms[i % blossoms.length], highlights[i % highlights.length], '#E89B14', 0.35, 'notched', 6);
      }
      return b;
    },
  },
  {
    id: 'tile_stone_puddle',
    name: 'Poça Natural com Borda de Pedras',
    category: 'GroundCover',
    subcategory: 'ForestPlains',
    materialChannel: 'wood_stone',
    castShadow: false,
    flatFootprintRadius: 0.65,
    biomes: ['temperate_forest', 'temperate_prairie', 'swamp'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        {
          x0: -6.2,
          y0: 0,
          z0: -6.2,
          x1: 6.2,
          y1: 1.25,
          z1: 6.2,
          color: '#529EE0',
          palette: ['#4088CC', '#529EE0', '#7AC3F5', '#A3DBFF'],
          subdivide: true,
          lod1: true,
        },
      ];
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2;
        const cx = Math.round(Math.cos(ang) * 6.4);
        const cz = Math.round(Math.sin(ang) * 6.4);
        const w = 1.5 + (i % 2) * 0.6;
        b.push({
          x0: cx - w,
          y0: 0,
          z0: cz - w,
          x1: cx + w,
          y1: 2.2 + (i % 3) * 0.45,
          z1: cz + w,
          color: STONE_PAL[i % STONE_PAL.length],
          lod1: true,
        });
        if (i % 4 === 0) {
          b.push({
            x0: cx - w * 0.7,
            y0: 2.2 + (i % 3) * 0.45,
            z0: cz - w * 0.7,
            x1: cx + w * 0.7,
            y1: 2.9 + (i % 3) * 0.45,
            z1: cz + w * 0.7,
            color: '#64B232',
            lod1: false,
          });
        }
      }
      return b;
    },
  },

  // ============================================================
  // B3: JUNGLE / HUMID BIOME VEGETATION
  // ============================================================
  {
    id: 'jungle_broadleaf_rosette',
    name: 'Roseta Tropical de Folhas Largas',
    category: 'GroundCover',
    subcategory: 'Jungle',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.56,
    biomes: ['tropical_rainforest', 'swamp'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        { x0: -1.6, y0: 0, z0: -1.6, x1: 1.6, y1: 3.4, z1: 1.6, color: '#2E6914', sway: 0.2, lod1: true },
      ];
      const dirs: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.75, 0.75], [-0.75, 0.75], [0.75, -0.75], [-0.75, -0.75]];
      for (let i = 0; i < dirs.length; i++) {
        pushSteppedFrond(b, dirs[i][0], dirs[i][1], 5, 1.8 + (i % 2) * 1.1, 1.5, ['#2E6914', '#4B9C21', '#78D13B']);
      }
      return b;
    },
  },
  {
    id: 'jungle_flowering_shrub_orange',
    name: 'Arbusto Tropical com Flores Laranja-Vermelhas',
    category: 'GroundCover',
    subcategory: 'Jungle',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.56,
    biomes: ['tropical_rainforest'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        { x0: -2.0, y0: 0, z0: -2.0, x1: 2.0, y1: 5.0, z1: 2.0, color: '#2F6A16', sway: 0.2, lod1: true },
        { x0: -5.8, y0: 2.0, z0: -5.8, x1: 5.8, y1: 7.8, z1: 5.8, color: '#479423', palette: ['#2F6A16', '#479423', '#64B82E'], subdivide: true, sway: 0.45, lod1: true },
        { x0: -4.4, y0: 7.8, z0: -4.4, x1: 4.4, y1: 10.8, z1: 4.4, color: '#64B82E', palette: ['#479423', '#64B82E', '#84D945'], subdivide: true, sway: 0.6, lod1: true },
      ];
      const flowerCoords: Array<[number, number, number]> = [
        [0, 11.4, 0], [-3.4, 10.6, 2.4], [3.2, 10.4, -2.2], [-4.5, 8.2, -1.6], [4.4, 8.2, 2.8], [0, 9.6, 4.2],
      ];
      for (const [fx, fy, fz] of flowerCoords) {
        b.push({ x0: fx - 0.25, y0: fy - 1.2, z0: fz - 0.25, x1: fx + 0.25, y1: fy + 0.08, z1: fz + 0.25, color: '#2F6A16', sway: 0.65, lod1: false });
        pushVoxelCrossBlossom(b, fx, fy, fz, 1.35, '#EA4814', '#FF7624', '#FFB42E', 0.78, 'pointed', 6);
      }
      return b;
    },
  },
  {
    id: 'jungle_giant_fern',
    name: 'Samambaia Gigante da Selva',
    category: 'GroundCover',
    subcategory: 'Jungle',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.56,
    biomes: ['tropical_rainforest'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        { x0: -1.6, y0: 0, z0: -1.6, x1: 1.6, y1: 3.6, z1: 1.6, color: '#2F6518', sway: 0.2, lod1: true },
      ];
      const dirs: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.75, 0.75], [-0.75, -0.75], [-0.75, 0.75], [0.75, -0.75]];
      for (let i = 0; i < dirs.length; i++) {
        pushSteppedFrond(b, dirs[i][0], dirs[i][1], 5, 2.2 + (i % 2), 1.55, ['#327219', '#52A827', '#7ED63F']);
      }
      return b;
    },
  },

  // ============================================================
  // B4: SNOW / COLD BIOME ASSETS
  // ============================================================
  {
    id: 'snow_soil_tile',
    name: 'Tile de Solo Nevado',
    category: 'GroundCover',
    subcategory: 'Snow',
    materialChannel: 'wood_stone',
    castShadow: false,
    flatFootprintRadius: 0.55,
    biomes: ['tundra', 'taiga'],
    buildBoxes: () => [
      { x0: -7.5, y0: 0, z0: -7.5, x1: 7.5, y1: 1.3, z1: 7.5, color: '#6E5239', palette: ['#59402B', '#6E5239', '#826348'], subdivide: true, lod1: true },
      { x0: -7.5, y0: 1.3, z0: -7.5, x1: 7.5, y1: 2.5, z1: 7.5, color: '#ECF5FD', palette: ['#D4E8F8', '#ECF5FD', '#FFFFFF'], subdivide: true, lod1: true },
      { x0: -5.2, y0: 2.5, z0: -4.2, x1: 3.5, y1: 3.3, z1: 5.0, color: '#FFFFFF', lod1: false },
    ],
  },
  {
    id: 'snow_berry_bush',
    name: 'Arbusto Nevado com Bagas Vermelhas',
    category: 'GroundCover',
    subcategory: 'Snow',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.52,
    biomes: ['tundra', 'taiga'],
    buildBoxes: () => [
      { x0: -5.2, y0: 0, z0: -5.2, x1: 5.2, y1: 6.4, z1: 5.2, color: '#2B5B27', palette: ['#1F461B', '#2B5B27', '#3D7837'], subdivide: true, sway: 0.25, lod1: true },
      { x0: -5.0, y0: 6.4, z0: -5.0, x1: 5.0, y1: 8.6, z1: 5.0, color: '#ECF5FD', palette: ['#D4E8F8', '#ECF5FD', '#FFFFFF'], subdivide: true, sway: 0.35, lod1: true },
      { x0: -3.0, y0: 8.6, z0: -3.0, x1: 3.0, y1: 9.8, z1: 3.0, color: '#FFFFFF', sway: 0.4, lod1: false },
      { x0: -5.5, y0: 3.2, z0: 2.0, x1: -4.2, y1: 4.5, z1: 3.3, color: '#DE2424', sway: 0.25, lod1: false },
      { x0: 4.2, y0: 2.8, z0: -2.5, x1: 5.5, y1: 4.1, z1: -1.2, color: '#DE2424', sway: 0.25, lod1: false },
      { x0: 1.5, y0: 4.6, z0: 4.4, x1: 2.8, y1: 5.9, z1: 5.7, color: '#FF453A', sway: 0.25, lod1: false },
      { x0: -2.0, y0: 2.4, z0: -5.5, x1: -0.7, y1: 3.7, z1: -4.2, color: '#DE2424', sway: 0.25, lod1: false },
    ],
  },
  {
    id: 'snow_ice_crystals_tall',
    name: 'Cristais de Gelo Voxel Altos',
    category: 'GroundCover',
    subcategory: 'Snow',
    materialChannel: 'wood_stone',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 0.52,
    biomes: ['tundra'],
    buildBoxes: () => [
      { x0: -5.8, y0: 0, z0: -5.8, x1: 5.8, y1: 2.0, z1: 5.8, color: '#DCEBF7', palette: ['#C2DCEF', '#DCEBF7', '#FFFFFF'], subdivide: true, lod1: true },
      // Faceted cyan/ice crystal prism spires
      { x0: -2.0, y0: 2.0, z0: -2.0, x1: 2.0, y1: 13.5, z1: 2.0, color: '#6FBDF2', palette: ['#4C9FE0', '#6FBDF2', '#9ED7FC'], subdivide: true, grainAxis: 'y', lod1: true },
      { x0: -1.2, y0: 13.5, z0: -1.2, x1: 1.2, y1: 17.0, z1: 1.2, color: '#CCF0FF', lod1: true },
      { x0: -5.0, y0: 2.0, z0: -1.6, x1: -1.9, y1: 10.2, z1: 1.8, color: '#56A6E0', palette: ['#428FCC', '#56A6E0', '#87CCF7'], subdivide: true, grainAxis: 'y', lod1: true },
      { x0: 1.9, y0: 2.0, z0: 0.5, x1: 4.9, y1: 11.2, z1: 3.6, color: '#8FD4FA', palette: ['#67B5EB', '#8FD4FA', '#C7EBFF'], subdivide: true, grainAxis: 'y', lod1: true },
      { x0: -0.9, y0: 2.0, z0: -5.0, x1: 2.2, y1: 8.8, z1: -1.9, color: '#A5DFFB', lod1: false },
    ],
  },
  {
    id: 'snow_ice_crystals_cluster',
    name: 'Aglomerado de Cristais Congelados',
    category: 'GroundCover',
    subcategory: 'Snow',
    materialChannel: 'wood_stone',
    castShadow: true,
    flatFootprintRadius: 0.5,
    biomes: ['tundra', 'taiga'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        { x0: -6.0, y0: 0, z0: -6.0, x1: 6.0, y1: 1.6, z1: 6.0, color: '#E3F1FC', palette: ['#C8E0F4', '#E3F1FC', '#FFFFFF'], subdivide: true, lod1: true },
      ];
      const cols = ['#4EA2E0', '#79C4F7', '#BCE7FF', '#3F8ECD'];
      for (let i = 0; i < 10; i++) {
        const px = -4.2 + vHash(i, 1, 70) * 8.4;
        const pz = -4.2 + vHash(i, 2, 70) * 8.4;
        const h = 4.8 + vHash(i, 3, 70) * 7.2;
        b.push(
          { x0: px - 1.15, y0: 1.6, z0: pz - 1.15, x1: px + 1.15, y1: h - 1.5, z1: pz + 1.15, color: cols[i % cols.length], lod1: i < 5 },
          { x0: px - 0.75, y0: h - 1.5, z0: pz - 0.75, x1: px + 0.75, y1: h, z1: pz + 0.75, color: '#E0F4FF', lod1: false }
        );
      }
      return b;
    },
  },

  // ============================================================
  // B5: SWAMP BIOME ASSETS
  // ============================================================
  {
    id: 'swamp_mud_moss_tile',
    name: 'Tile de Lama e Musgo do Pântano',
    category: 'GroundCover',
    subcategory: 'Swamp',
    materialChannel: 'wood_stone',
    castShadow: false,
    flatFootprintRadius: 0.55,
    biomes: ['swamp'],
    buildBoxes: () => buildSubdividedTerrainTile(['#3B291A', '#4A3422'], ['#3E6B20', '#548A2B', '#4A3422'], 7.4),
  },
  {
    id: 'swamp_cattails',
    name: 'Taboas do Pântano',
    category: 'GroundCover',
    subcategory: 'Swamp',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.42,
    biomes: ['swamp'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [];
      const stalks = [[-2.1, -1.6, 13.5], [1.9, 1.6, 15.2], [-0.4, 2.4, 12.0]];
      for (const [sx, sz, h] of stalks) {
        b.push(
          { x0: sx - 0.5, y0: 0, z0: sz - 0.5, x1: sx + 0.5, y1: h, z1: sz + 0.5, color: '#4E8F29', sway: 0.85, lod1: true },
          { x0: sx - 0.95, y0: h - 4.2, z0: sz - 0.95, x1: sx + 0.95, y1: h - 0.6, z1: sz + 0.95, color: '#5A341C', sway: 0.95, lod1: true },
          { x0: sx - 0.75, y0: h - 0.6, z0: sz - 0.75, x1: sx + 0.75, y1: h, z1: sz + 0.75, color: '#784A2A', sway: 1.0, lod1: false }
        );
      }
      pushGrassBlade(b, -3.6, 1.2, 1.0, 8.2, ['#356A1B', '#4E8D2A', '#6BB038']);
      pushGrassBlade(b, 3.4, -1.8, 1.0, 8.8, ['#356A1B', '#4E8D2A', '#6BB038']);
      pushGrassBlade(b, 0.2, -3.4, 1.0, 7.2, ['#356A1B', '#4E8D2A', '#6BB038']);
      return b;
    },
  },
  {
    id: 'swamp_lilypad_water_tile',
    name: 'Tile Aquático com Vitória-Régia do Pântano',
    category: 'GroundCover',
    subcategory: 'Swamp',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.55,
    biomes: ['swamp'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        { x0: -7.5, y0: 0, z0: -7.5, x1: 7.5, y1: 1.0, z1: 7.5, color: '#215861', lod1: true },
        { x0: -7.0, y0: 1.0, z0: -7.0, x1: 7.0, y1: 1.5, z1: 7.0, color: '#337D82', palette: ['#25666D', '#337D82', '#42979C'], subdivide: true, lod1: true },
        { x0: -5.0, y0: 1.5, z0: -4.6, x1: 0.2, y1: 2.0, z1: 0.6, color: '#4B962A', palette: ['#3C8020', '#58AC32'], subdivide: true, lod1: true },
        { x0: 1.5, y0: 1.5, z0: 0.8, x1: 5.6, y1: 2.0, z1: 4.9, color: '#61B236', lod1: true },
        { x0: -2.45, y0: 1.9, z0: -2.15, x1: -2.05, y1: 2.4, z1: -1.75, color: '#36751C', sway: 0.15, lod1: false },
      ];
      pushVoxelCrossBlossom(b, -2.25, 2.35, -1.95, 1.35, '#EB679B', '#FFB3D1', '#F7D238', 0.22, 'pointed', 8);
      return b;
    },
  },
  {
    id: 'swamp_drooping_bush',
    name: 'Arbusto Caído com Musgo do Pântano',
    category: 'GroundCover',
    subcategory: 'Swamp',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.52,
    biomes: ['swamp'],
    buildBoxes: () => [
      { x0: -2.0, y0: 0, z0: -2.0, x1: 2.0, y1: 6.2, z1: 2.0, color: '#4A341F', palette: ['#3B2816', '#594028'], subdivide: true, sway: 0.1, lod1: true },
      { x0: -5.8, y0: 5.5, z0: -5.8, x1: 5.8, y1: 10.0, z1: 5.8, color: '#3F7A21', palette: ['#326619', '#4E9429', '#6CB838'], subdivide: true, sway: 0.35, lod1: true },
      { x0: -5.8, y0: 1.5, z0: 4.6, x1: -4.0, y1: 5.8, z1: 5.8, color: '#589C2B', sway: 0.65, lod1: true },
      { x0: 3.6, y0: 2.0, z0: 4.6, x1: 5.4, y1: 5.8, z1: 5.8, color: '#69B136', sway: 0.65, lod1: false },
      { x0: -5.8, y0: 2.2, z0: -5.8, x1: -4.0, y1: 5.8, z1: -4.6, color: '#4A8824', sway: 0.65, lod1: false },
    ],
  },

  // ============================================================
  // B6: DESERT / ARID BIOME ASSETS (EXACT HEX PALETTE!)
  // ============================================================
  {
    id: 'desert_sand_ripple_tile',
    name: 'Tile de Areia Ondulada do Deserto',
    category: 'GroundCover',
    subcategory: 'Desert',
    materialChannel: 'wood_stone',
    castShadow: false,
    flatFootprintRadius: 0.55,
    biomes: ['desert', 'savanna'],
    buildBoxes: () => [
      { x0: -7.5, y0: 0, z0: -7.5, x1: 7.5, y1: 1.1, z1: 7.5, color: D_SAND_SHADE, palette: [D_SAND_SHADE, D_SAND_MID, D_SAND_LIGHT], subdivide: true, grainAxis: 'x', lod1: true },
      { x0: -7.5, y0: 1.1, z0: -6.5, x1: 7.5, y1: 1.7, z1: -2.2, color: D_SAND_MID, palette: [D_SAND_MID, D_SAND_LIGHT], subdivide: true, lod1: true },
      { x0: -7.5, y0: 1.1, z0: 0.6, x1: 7.5, y1: 1.9, z1: 5.6, color: D_SAND_LIGHT, lod1: true },
    ],
  },
  {
    id: 'desert_sandstone_rubble',
    name: 'Rochas e Escombros de Arenito',
    category: 'GroundCover',
    subcategory: 'Desert',
    materialChannel: 'wood_stone',
    castShadow: true,
    flatFootprintRadius: 0.52,
    biomes: ['desert', 'savanna'],
    buildBoxes: () => [
      { x0: -5.2, y0: 0, z0: -4.6, x1: 2.2, y1: 3.6, z1: 3.2, color: D_SAND_SHADE, palette: [D_SAND_SHADE, D_SAND_MID, D_WOOD_LIGHT], subdivide: true, lod1: true },
      { x0: -3.6, y0: 3.6, z0: -3.0, x1: 1.0, y1: 5.8, z1: 1.6, color: D_SAND_MID, palette: [D_SAND_MID, D_SAND_LIGHT], subdivide: true, lod1: true },
      { x0: 2.2, y0: 0, z0: -2.0, x1: 5.6, y1: 2.5, z1: 2.6, color: D_SAND_LIGHT, lod1: true },
      { x0: -5.8, y0: 0, z0: 3.2, x1: -2.8, y1: 1.9, z1: 5.8, color: D_WOOD_LIGHT, lod1: false },
    ],
  },
  {
    id: 'desert_dry_shrub_small',
    name: 'Arbusto Seco Pequeno do Deserto',
    category: 'GroundCover',
    subcategory: 'Desert',
    materialChannel: 'wood_stone',
    castShadow: true,
    flatFootprintRadius: 0.42,
    biomes: ['desert', 'savanna'],
    buildBoxes: () => [
      { x0: -3.6, y0: 0, z0: -3.6, x1: 3.6, y1: 0.7, z1: 3.6, color: D_SAND_MID, palette: [D_SAND_SHADE, D_SAND_MID, D_SAND_LIGHT], subdivide: true, lod1: false },
      { x0: -0.95, y0: 0.7, z0: -0.95, x1: 0.95, y1: 3.4, z1: 0.95, color: D_BARK_DEEP, lod1: true },
      { x0: -4.2, y0: 3.0, z0: -0.65, x1: -0.6, y1: 6.4, z1: 0.65, color: D_WOOD_DARK, lod1: true },
      { x0: 0.6, y0: 3.0, z0: -0.65, x1: 4.0, y1: 6.0, z1: 0.65, color: D_WOOD_LIGHT, lod1: true },
      { x0: -0.65, y0: 3.0, z0: 0.6, x1: 0.65, y1: 5.8, z1: 4.0, color: D_WOOD_DARK, lod1: false },
    ],
  },
  {
    id: 'desert_dead_bush_large',
    name: 'Arbusto Morto Ramificado Árido',
    category: 'GroundCover',
    subcategory: 'Desert',
    materialChannel: 'wood_stone',
    castShadow: true,
    flatFootprintRadius: 0.48,
    biomes: ['desert', 'savanna'],
    buildBoxes: () => [
      { x0: -4.4, y0: 0, z0: -4.4, x1: 4.4, y1: 0.7, z1: 4.4, color: D_SAND_SHADE, palette: [D_SAND_SHADE, D_SAND_MID], subdivide: true, lod1: false },
      { x0: -1.15, y0: 0.7, z0: -1.15, x1: 1.15, y1: 4.8, z1: 1.15, color: D_BARK_DEEP, lod1: true },
      { x0: -4.8, y0: 4.2, z0: -0.7, x1: -0.8, y1: 5.4, z1: 0.7, color: D_WOOD_DARK, lod1: true },
      { x0: -4.8, y0: 5.4, z0: -0.7, x1: -3.5, y1: 9.4, z1: 0.7, color: D_WOOD_LIGHT, lod1: true },
      { x0: 0.8, y0: 4.2, z0: -0.7, x1: 4.8, y1: 5.4, z1: 0.7, color: D_WOOD_DARK, lod1: true },
      { x0: 3.5, y0: 5.4, z0: -0.7, x1: 4.8, y1: 9.0, z1: 0.7, color: D_WOOD_LIGHT, lod1: true },
      { x0: -0.7, y0: 4.6, z0: -4.0, x1: 0.7, y1: 8.6, z1: -0.8, color: D_WOOD_DARK, lod1: false },
      { x0: -0.7, y0: 4.6, z0: 0.8, x1: 0.7, y1: 8.0, z1: 4.0, color: D_WOOD_LIGHT, lod1: false },
    ],
  },
  {
    id: 'desert_agave_succulent',
    name: 'Suculenta Agave do Deserto',
    category: 'GroundCover',
    subcategory: 'Desert',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.46,
    biomes: ['desert', 'savanna'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        { x0: -1.8, y0: 0, z0: -1.8, x1: 1.8, y1: 3.2, z1: 1.8, color: D_CACTUS_DARK, sway: 0.15, lod1: true },
      ];
      const dirs: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, -0.7], [-0.7, 0.7], [0.7, -0.7]];
      for (const [dx, dz] of dirs) {
        pushSteppedFrond(b, dx, dz, 4, 1.4, 1.4, [D_CACTUS_DARK, D_CACTUS_GREEN, '#7FB24C']);
      }
      return b;
    },
  },
  {
    id: 'desert_cactus_bloom_short',
    name: 'Cacto Voxel Florido Baixo',
    category: 'GroundCover',
    subcategory: 'Desert',
    materialChannel: 'wood_stone',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 0.42,
    biomes: ['desert'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        { x0: -2.8, y0: 0, z0: -2.8, x1: 2.8, y1: 10.6, z1: 2.8, color: D_CACTUS_GREEN, palette: [D_CACTUS_DARK, D_CACTUS_GREEN, '#75A344'], subdivide: true, grainAxis: 'y', lod1: true },
        { x0: -2.2, y0: 1.4, z0: -3.2, x1: 2.2, y1: 10.0, z1: 3.2, color: D_CACTUS_DARK, lod1: false },
        { x0: -0.4, y0: 10.4, z0: -0.4, x1: 0.4, y1: 11.2, z1: 0.4, color: D_CACTUS_DARK, lod1: false },
      ];
      pushVoxelCrossBlossom(b, 0, 11.15, 0, 1.85, D_CACTUS_FLOWER, D_CACTUS_FLOWER_CORE, '#FFD942', 0.1, 'pointed', 8);
      return b;
    },
  },
  {
    id: 'desert_saguaro_bloom_tall',
    name: 'Cacto Saguaro Voxel com Flores Rosas',
    category: 'GroundCover',
    subcategory: 'Desert',
    materialChannel: 'wood_stone',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 0.52,
    biomes: ['desert'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        { x0: -2.6, y0: 0, z0: -2.6, x1: 2.6, y1: 16.2, z1: 2.6, color: D_CACTUS_GREEN, palette: [D_CACTUS_DARK, D_CACTUS_GREEN, '#75A344'], subdivide: true, grainAxis: 'y', lod1: true },
        { x0: -6.6, y0: 6.5, z0: -1.8, x1: -2.6, y1: 9.6, z1: 1.8, color: D_CACTUS_DARK, lod1: true },
        { x0: -6.6, y0: 9.6, z0: -1.8, x1: -3.4, y1: 14.6, z1: 1.8, color: D_CACTUS_GREEN, palette: [D_CACTUS_DARK, D_CACTUS_GREEN], subdivide: true, grainAxis: 'y', lod1: true },
        { x0: 2.6, y0: 8.0, z0: -1.8, x1: 6.6, y1: 11.1, z1: 1.8, color: D_CACTUS_DARK, lod1: true },
        { x0: 3.4, y0: 11.1, z0: -1.8, x1: 6.6, y1: 15.4, z1: 1.8, color: D_CACTUS_GREEN, palette: [D_CACTUS_DARK, D_CACTUS_GREEN], subdivide: true, grainAxis: 'y', lod1: true },
      ];
      pushVoxelCrossBlossom(b, 0, 16.5, 0, 1.7, D_CACTUS_FLOWER, D_CACTUS_FLOWER_CORE, '#FFD942', 0.06, 'pointed', 8);
      pushVoxelCrossBlossom(b, -5.0, 14.9, 0, 1.25, D_CACTUS_FLOWER, D_CACTUS_FLOWER_CORE, '#FFD942', 0.06, 'pointed', 6);
      pushVoxelCrossBlossom(b, 5.0, 15.7, 0, 1.25, D_CACTUS_FLOWER, D_CACTUS_FLOWER_CORE, '#FFD942', 0.06, 'pointed', 6);
      return b;
    },
  },

  // ============================================================
  // B7: MOUNTAIN / ROCKY BIOME ASSETS
  // ============================================================
  {
    id: 'mountain_gravel_scree_tile',
    name: 'Tile de Cascalho Alpino',
    category: 'GroundCover',
    subcategory: 'Mountain',
    materialChannel: 'wood_stone',
    castShadow: false,
    flatFootprintRadius: 0.55,
    biomes: ['taiga', 'tundra', 'temperate_forest'],
    buildBoxes: () => {
      const b = buildSubdividedTerrainTile(['#52565A', '#6B7075'], ['#72777C', '#8C9298'], 7.4);
      for (let i = 0; i < 16; i++) {
        const px = -5.6 + vHash(i, 1, 80) * 11.2;
        const pz = -5.6 + vHash(i, 2, 80) * 11.2;
        const sz = 0.7 + vHash(i, 3, 80) * 1.1;
        b.push({
          x0: px - sz,
          y0: 1.8,
          z0: pz - sz,
          x1: px + sz,
          y1: 2.8 + (i % 3) * 0.5,
          z1: pz + sz,
          color: STONE_PAL[i % STONE_PAL.length],
          lod1: i < 5,
        });
      }
      return b;
    },
  },
  {
    id: 'mountain_purple_flower_rock',
    name: 'Flor Roxa Alpina entre Rochas',
    category: 'GroundCover',
    subcategory: 'Mountain',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.48,
    biomes: ['taiga', 'tundra'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        { x0: -4.4, y0: 0, z0: -4.0, x1: 2.0, y1: 3.4, z1: 3.0, color: '#7D8489', palette: STONE_PAL, subdivide: true, lod1: true },
        { x0: 0.5, y0: 0, z0: -2.6, x1: 4.8, y1: 2.5, z1: 3.4, color: '#9BA2A7', lod1: true },
        { x0: -0.45, y0: 2.4, z0: -0.45, x1: 0.45, y1: 10.6, z1: 0.45, color: '#4B8E27', sway: 0.7, lod1: true },
      ];
      pushVoxelCrossBlossom(b, 0, 10.55, 0, 2.2, '#8F48E8', '#C590FF', '#F8DF52', 0.92, 'notched', 8);
      return b;
    },
  },
  {
    id: 'mountain_volcanic_lava_rock',
    name: 'Rocha Vulcânica com Fissuras de Magma',
    category: 'GroundCover',
    subcategory: 'Mountain',
    materialChannel: 'emissive',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 0.62,
    biomes: ['desert', 'mountain', 'savanna'],
    buildBoxes: () => [
      { x0: -6.6, y0: 0, z0: -6.6, x1: 6.6, y1: 3.4, z1: 6.6, color: '#3B3B40', palette: ['#2E2E33', '#3B3B40', '#4D4D54'], subdivide: true, emissive: 0, lod1: true },
      { x0: -4.6, y0: 3.4, z0: -4.6, x1: 4.6, y1: 5.8, z1: 4.6, color: '#4C4C52', palette: ['#3E3E44', '#55555C'], subdivide: true, emissive: 0, lod1: true },
      { x0: -1.0, y0: 3.2, z0: -6.7, x1: 1.2, y1: 6.0, z1: 6.7, color: '#FF5E14', emissive: 1.35, lod1: true },
      { x0: -6.7, y0: 2.0, z0: -1.0, x1: 6.7, y1: 3.5, z1: 1.0, color: '#FF9E24', emissive: 1.25, lod1: false },
    ],
  },

  // ============================================================
  // B8: COASTAL / BEACH BIOME ASSETS
  // ============================================================
  {
    id: 'coastal_sand_tile',
    name: 'Tile de Areia Costeira',
    category: 'GroundCover',
    subcategory: 'Coastal',
    materialChannel: 'wood_stone',
    castShadow: false,
    flatFootprintRadius: 0.55,
    biomes: ['beach'],
    buildBoxes: () => [
      { x0: -7.5, y0: 0, z0: -7.5, x1: 7.5, y1: 1.2, z1: 7.5, color: D_SAND_MID, palette: [D_SAND_SHADE, D_SAND_MID, D_SAND_LIGHT], subdivide: true, lod1: true },
      { x0: -6.5, y0: 1.2, z0: -5.5, x1: 6.5, y1: 1.8, z1: 3.5, color: D_SAND_LIGHT, lod1: true },
    ],
  },
  {
    id: 'coastal_seashells',
    name: 'Conchas Marinhas na Areia',
    category: 'GroundCover',
    subcategory: 'Coastal',
    materialChannel: 'wood_stone',
    castShadow: false,
    flatFootprintRadius: 0.42,
    biomes: ['beach'],
    buildBoxes: () => [
      // Spiral & ribbed fan voxel shells (cream, ivory, coral-peach)
      { x0: -4.6, y0: 0, z0: -2.4, x1: -1.0, y1: 1.6, z1: 1.2, color: '#F7EFE2', palette: ['#E8DCC8', '#F7EFE2', '#FFF9F0'], subdivide: true, lod1: true },
      { x0: -3.9, y0: 1.6, z0: -1.7, x1: -1.7, y1: 2.5, z1: 0.5, color: '#DECBB0', lod1: false },
      { x0: -3.2, y0: 2.5, z0: -1.0, x1: -2.3, y1: 3.1, z1: -0.1, color: '#BFA789', lod1: false },
      { x0: 1.2, y0: 0, z0: -1.8, x1: 5.0, y1: 1.8, z1: 2.0, color: '#F2A37E', palette: ['#E38A64', '#F2A37E', '#FCC3A6'], subdivide: true, lod1: true },
      { x0: 2.0, y0: 1.8, z0: -1.0, x1: 4.2, y1: 2.7, z1: 1.2, color: '#FAD5C0', lod1: false },
      { x0: -1.3, y0: 0, z0: 2.2, x1: 1.5, y1: 1.3, z1: 4.6, color: '#FAF5EC', lod1: false },
    ],
  },
  {
    id: 'coastal_starfish_orange',
    name: 'Estrela-do-Mar Laranja Voxel',
    category: 'GroundCover',
    subcategory: 'Coastal',
    materialChannel: 'wood_stone',
    castShadow: false,
    flatFootprintRadius: 0.46,
    biomes: ['beach'],
    buildBoxes: () => [
      // Central coral-orange disc + cream dorsal dots
      { x0: -1.9, y0: 0, z0: -1.9, x1: 1.9, y1: 1.6, z1: 1.9, color: '#EA5B1C', lod1: true },
      { x0: -0.9, y0: 1.6, z0: -0.9, x1: 0.9, y1: 2.3, z1: 0.9, color: '#FFB87A', lod1: false },
      // Tapered 5 stepped voxel arms with lighter dorsal ridges
      { x0: -1.0, y0: 0, z0: -4.4, x1: 1.0, y1: 1.3, z1: -1.9, color: '#E65315', lod1: true },
      { x0: -0.6, y0: 0, z0: -6.3, x1: 0.6, y1: 0.9, z1: -4.4, color: '#F26B28', lod1: true },
      { x0: -0.35, y0: 1.3, z0: -3.6, x1: 0.35, y1: 1.65, z1: -2.4, color: '#FFC38C', lod1: false },
      { x0: 1.9, y0: 0, z0: -1.8, x1: 4.4, y1: 1.3, z1: 0.1, color: '#EA5B1C', lod1: true },
      { x0: 4.4, y0: 0, z0: -1.4, x1: 6.2, y1: 0.9, z1: -0.2, color: '#F26B28', lod1: true },
      { x0: -4.4, y0: 0, z0: -1.8, x1: -1.9, y1: 1.3, z1: 0.1, color: '#EA5B1C', lod1: true },
      { x0: -6.2, y0: 0, z0: -1.4, x1: -4.4, y1: 0.9, z1: -0.2, color: '#F26B28', lod1: true },
      { x0: 1.2, y0: 0, z0: 1.7, x1: 3.6, y1: 1.3, z1: 4.1, color: '#E04D12', lod1: true },
      { x0: 3.2, y0: 0, z0: 3.7, x1: 5.0, y1: 0.9, z1: 5.4, color: '#F26B28', lod1: false },
      { x0: -3.6, y0: 0, z0: 1.7, x1: -1.2, y1: 1.3, z1: 4.1, color: '#E04D12', lod1: true },
      { x0: -5.0, y0: 0, z0: 3.7, x1: -3.2, y1: 0.9, z1: 5.4, color: '#F26B28', lod1: false },
    ],
  },
  {
    id: 'coastal_seaweed_mat',
    name: 'Tapete de Algas Costeiras na Areia',
    category: 'GroundCover',
    subcategory: 'Coastal',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.48,
    biomes: ['beach'],
    buildBoxes: () => [
      { x0: -5.8, y0: 0, z0: -3.2, x1: 5.8, y1: 0.9, z1: 2.2, color: '#537D22', palette: ['#3C5C16', '#537D22', '#6C9B2E'], subdivide: true, sway: 0.08, lod1: true },
      { x0: -3.4, y0: 0, z0: -5.6, x1: 3.4, y1: 0.9, z1: 5.4, color: '#618F29', palette: ['#45691A', '#618F29', '#7EAD37'], subdivide: true, sway: 0.08, lod1: true },
      { x0: -4.2, y0: 0.9, z0: -2.0, x1: 2.8, y1: 1.6, z1: 2.4, color: '#79A834', palette: ['#618F29', '#79A834', '#92C242'], subdivide: true, sway: 0.12, lod1: false },
      { x0: 2.6, y0: 0, z0: 2.6, x1: 5.6, y1: 0.8, z1: 4.8, color: '#45691A', lod1: false },
      { x0: -5.8, y0: 0, z0: 2.8, x1: -3.2, y1: 0.8, z1: 5.2, color: '#6E9C30', lod1: false },
    ],
  },
  {
    id: 'coastal_driftwood_beams',
    name: 'Madeira à Deriva na Praia',
    category: 'GroundCover',
    subcategory: 'Coastal',
    materialChannel: 'wood_stone',
    castShadow: true,
    flatFootprintRadius: 0.56,
    biomes: ['beach'],
    buildBoxes: () => [
      { x0: -6.8, y0: 0, z0: -3.2, x1: 6.8, y1: 2.3, z1: -0.8, color: '#B58D60', palette: ['#9B7448', '#B58D60', '#C9A479'], subdivide: true, grainAxis: 'x', lod1: true },
      { x0: -2.6, y0: 1.4, z0: -5.8, x1: -0.2, y1: 3.5, z1: 5.8, color: '#9C7549', palette: ['#856138', '#9C7549', '#B58D60'], subdivide: true, grainAxis: 'z', lod1: true },
      { x0: -5.6, y0: 0, z0: 2.0, x1: 4.8, y1: 1.9, z1: 4.0, color: '#C7A276', lod1: false },
    ],
  },
  {
    id: 'coastal_dune_grass',
    name: 'Capim Dourado de Dunas Costeiras',
    category: 'GroundCover',
    subcategory: 'Coastal',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.42,
    biomes: ['beach'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [];
      const pal: [string, string, string] = ['#7B8C30', '#9EAE3D', '#C9D258'];
      for (let i = 0; i < 12; i++) {
        const cx = -3.8 + vHash(i, 1, 90) * 7.6;
        const cz = -3.8 + vHash(i, 2, 90) * 7.6;
        const h = 6 + Math.floor(vHash(i, 3, 90) * 8);
        pushGrassBlade(b, cx, cz, 0.95, h, pal);
      }
      return b;
    },
  },
];
