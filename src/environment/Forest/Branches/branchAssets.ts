import type { EnvironmentAssetBlueprint } from '../../core/types';

const WOOD_PALETTE = ['#4A2A14', '#633B1D', '#7E4D27', '#925D32'];
const CUT_END = '#D5A76A';

export const BRANCH_ASSETS: EnvironmentAssetBlueprint[] = [
  {
    id: 'branch_forked_large',
    name: 'Galho Caído Bifurcado Grande',
    category: 'Forest',
    subcategory: 'Branches',
    materialChannel: 'wood_stone',
    castShadow: true,
    flatFootprintRadius: 0.72,
    biomes: ['temperate_forest', 'taiga', 'swamp', 'savanna'],
    buildBoxes: () => [
      // Main stepped timber branch + lighter cut ends (Image A Row 6 #1)
      { x0: -11.5, y0: 0, z0: -1.8, x1: 9.5, y1: 2.4, z1: 1.8, color: '#6E4220', palette: WOOD_PALETTE, subdivide: true, grainAxis: 'x', lod1: true },
      { x0: -12.0, y0: 0.2, z0: -1.4, x1: -11.4, y1: 2.1, z1: 1.4, color: CUT_END, lod1: false },
      // Stepped forked offshoots
      { x0: -2.5, y0: 0.4, z0: 1.8, x1: 3.5, y1: 2.2, z1: 4.0, color: '#583318', lod1: true },
      { x0: 2.5, y0: 0.6, z0: 3.6, x1: 8.5, y1: 2.2, z1: 5.8, color: '#7D4E28', lod1: true },
      { x0: 1.5, y0: 1.8, z0: -4.2, x1: 7.2, y1: 3.6, z1: -1.8, color: '#583318', lod1: true },
      { x0: 6.2, y0: 2.4, z0: -6.4, x1: 10.8, y1: 4.0, z1: -3.8, color: '#87552C', lod1: false },
    ],
  },
  {
    id: 'branch_forked_medium',
    name: 'Galho Bifurcado Médio',
    category: 'Forest',
    subcategory: 'Branches',
    materialChannel: 'wood_stone',
    castShadow: true,
    flatFootprintRadius: 0.58,
    biomes: ['temperate_forest', 'taiga', 'temperate_prairie', 'savanna'],
    buildBoxes: () => [
      { x0: -8.8, y0: 0, z0: -1.4, x1: 7.2, y1: 2.0, z1: 1.4, color: '#6E4220', palette: WOOD_PALETTE, subdivide: true, grainAxis: 'x', lod1: true },
      { x0: -9.2, y0: 0.2, z0: -1.1, x1: -8.7, y1: 1.8, z1: 1.1, color: CUT_END, lod1: false },
      { x0: 1.2, y0: 0.4, z0: 1.4, x1: 7.4, y1: 2.0, z1: 4.8, color: '#5E371A', lod1: true },
      { x0: 0.5, y0: 1.8, z0: -4.0, x1: 5.5, y1: 3.5, z1: -1.2, color: '#7F5029', lod1: false },
    ],
  },
  {
    id: 'twig_small_y',
    name: 'Graveto em Forquilha',
    category: 'Forest',
    subcategory: 'Branches',
    materialChannel: 'wood_stone',
    castShadow: false,
    flatFootprintRadius: 0.4,
    biomes: ['temperate_forest', 'taiga', 'temperate_prairie'],
    buildBoxes: () => [
      { x0: -6.2, y0: 0, z0: -0.9, x1: 3.2, y1: 1.35, z1: 0.9, color: '#6A3F1F', palette: WOOD_PALETTE, subdivide: true, grainAxis: 'x', lod1: true },
      { x0: 2.0, y0: 0, z0: -0.6, x1: 6.4, y1: 1.25, z1: 3.6, color: '#7D4E28', lod1: true },
      { x0: 1.8, y0: 0, z0: -3.6, x1: 5.8, y1: 1.25, z1: -0.4, color: '#573217', lod1: true },
    ],
  },
  {
    id: 'twig_forked_pair',
    name: 'Graveto Ramificado',
    category: 'Forest',
    subcategory: 'Branches',
    materialChannel: 'wood_stone',
    castShadow: false,
    flatFootprintRadius: 0.45,
    biomes: ['temperate_forest', 'taiga', 'temperate_prairie'],
    buildBoxes: () => [
      { x0: -6.8, y0: 0, z0: -0.8, x1: 6.8, y1: 1.25, z1: 0.8, color: '#633B1D', palette: WOOD_PALETTE, subdivide: true, grainAxis: 'x', lod1: true },
      { x0: -3.0, y0: 0, z0: 0.8, x1: 0.8, y1: 1.15, z1: 4.0, color: '#7E4D27', lod1: true },
      { x0: 0.5, y0: 0, z0: -3.8, x1: 4.5, y1: 1.15, z1: -0.8, color: '#543016', lod1: true },
      { x0: 3.2, y0: 0, z0: 0.8, x1: 6.2, y1: 1.05, z1: 3.2, color: '#8A562D', lod1: false },
    ],
  },
  {
    id: 'twig_crossed_cluster',
    name: 'Conjunto de Gravetos Cruzados',
    category: 'Forest',
    subcategory: 'Branches',
    materialChannel: 'wood_stone',
    castShadow: false,
    flatFootprintRadius: 0.45,
    biomes: ['temperate_forest', 'taiga', 'temperate_prairie', 'savanna'],
    buildBoxes: () => [
      { x0: -6.4, y0: 0, z0: -0.85, x1: 6.4, y1: 1.2, z1: 0.85, color: '#6B4020', palette: WOOD_PALETTE, subdivide: true, grainAxis: 'x', lod1: true },
      { x0: -0.85, y0: 0.8, z0: -6.0, x1: 0.85, y1: 2.0, z1: 6.0, color: '#7F502A', palette: WOOD_PALETTE, subdivide: true, grainAxis: 'z', lod1: true },
      { x0: 1.4, y0: 0, z0: 1.4, x1: 5.2, y1: 1.0, z1: 3.8, color: '#543016', lod1: false },
      { x0: -5.0, y0: 0, z0: -3.8, x1: -1.4, y1: 1.0, z1: -1.4, color: '#8C582F', lod1: false },
    ],
  },
];
