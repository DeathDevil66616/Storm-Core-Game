import type { EnvironmentAssetBlueprint } from '../../core/types';

const BARK_PALETTE = ['#462813', '#5E381B', '#764825', '#8C582F'];
const MOSS_PALETTE = ['#3D7A17', '#58A426', '#79CE3A'];

export const FALLEN_TRUNK_ASSETS: EnvironmentAssetBlueprint[] = [
  {
    id: 'fallen_trunk_mossy_slender',
    name: 'Tronco Caído Estreito com Musgo',
    category: 'Forest',
    subcategory: 'FallenTrunks',
    materialChannel: 'wood_stone',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 0.72,
    biomes: ['temperate_forest', 'taiga', 'swamp'],
    buildBoxes: () => [
      // Slender hollowed-end rectangular timber trunk (Image A Row 4 #5)
      { x0: -13.0, y0: 0, z0: -3.8, x1: 13.0, y1: 1.8, z1: 3.8, color: '#4B2B14', palette: BARK_PALETTE, subdivide: true, grainAxis: 'x', lod1: true },
      { x0: -13.0, y0: 1.8, z0: -3.8, x1: 13.0, y1: 5.4, z1: -2.2, color: '#643C1D', palette: BARK_PALETTE, subdivide: true, grainAxis: 'x', lod1: true },
      { x0: -13.0, y0: 1.8, z0: 2.2, x1: 13.0, y1: 5.4, z1: 3.8, color: '#643C1D', palette: BARK_PALETTE, subdivide: true, grainAxis: 'x', lod1: true },
      { x0: -12.4, y0: 1.8, z0: -2.2, x1: 12.4, y1: 5.4, z1: 2.2, color: '#1B0E06', lod1: false },
      { x0: -13.0, y0: 5.4, z0: -3.8, x1: 13.0, y1: 7.0, z1: 3.8, color: '#784A26', palette: BARK_PALETTE, subdivide: true, grainAxis: 'x', lod1: true },
      // Moss patches
      { x0: -7.5, y0: 7.0, z0: -3.4, x1: 3.0, y1: 8.0, z1: 3.2, color: '#58A426', palette: MOSS_PALETTE, subdivide: true, lod1: true },
      { x0: -2.0, y0: 3.0, z0: 3.6, x1: 2.4, y1: 7.2, z1: 4.5, color: '#478E1F', lod1: false },
    ],
  },
  {
    id: 'fallen_trunk_twined_vines',
    name: 'Tronco Caído Entrelaçado em Cipós',
    category: 'Forest',
    subcategory: 'FallenTrunks',
    materialChannel: 'wood_stone',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 0.72,
    biomes: ['temperate_forest', 'tropical_rainforest', 'swamp'],
    buildBoxes: () => [
      // Slender timber trunk with diagonal-stepped vine belt & leafy shoots (Image A Row 4 #6)
      { x0: -12.5, y0: 0, z0: -3.4, x1: 12.5, y1: 1.6, z1: 3.4, color: '#462813', palette: BARK_PALETTE, subdivide: true, grainAxis: 'x', lod1: true },
      { x0: -12.5, y0: 1.6, z0: -3.4, x1: 12.5, y1: 4.8, z1: -2.0, color: '#5E381B', palette: BARK_PALETTE, subdivide: true, grainAxis: 'x', lod1: true },
      { x0: -12.5, y0: 1.6, z0: 2.0, x1: 12.5, y1: 4.8, z1: 3.4, color: '#5E381B', palette: BARK_PALETTE, subdivide: true, grainAxis: 'x', lod1: true },
      { x0: -12.0, y0: 1.6, z0: -2.0, x1: 12.0, y1: 4.8, z1: 2.0, color: '#1A0D06', lod1: false },
      { x0: -12.5, y0: 4.8, z0: -3.4, x1: 12.5, y1: 6.4, z1: 3.4, color: '#764825', palette: BARK_PALETTE, subdivide: true, grainAxis: 'x', lod1: true },
      { x0: -3.6, y0: 0, z0: -4.2, x1: 3.2, y1: 7.4, z1: 4.2, color: '#4D9521', palette: MOSS_PALETTE, subdivide: true, lod1: true },
      { x0: -1.8, y0: 7.4, z0: -1.8, x1: 1.6, y1: 9.0, z1: 1.8, color: '#7AD03D', lod1: false },
    ],
  },
];
