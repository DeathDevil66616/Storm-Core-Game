import { pushSteppedFrond } from '../../core/VoxelBuilder';
import type { EnvironmentAssetBlueprint, VoxelBoxSpec } from '../../core/types';

function buildMultiLayerFern(
  frondCount: number,
  steps: number,
  stepLen: number,
  palette: [string, string, string]
): VoxelBoxSpec[] {
  const b: VoxelBoxSpec[] = [
    { x0: -1.2, y0: 0, z0: -1.2, x1: 1.2, y1: 2.4, z1: 1.2, color: palette[0], sway: 0.15, lod1: true },
  ];
  for (let i = 0; i < frondCount; i++) {
    const ang = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.14;
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    const layerY = 1.0 + (i % 2) * 1.1;
    pushSteppedFrond(b, dx, dz, steps, layerY, stepLen, palette);
  }
  return b;
}

export const FERN_ASSETS: EnvironmentAssetBlueprint[] = [
  {
    id: 'fern_small',
    name: 'Samambaia Jovem Verde',
    category: 'Vegetation',
    subcategory: 'Ferns',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.45,
    biomes: ['temperate_forest', 'taiga', 'swamp'],
    buildBoxes: () => buildMultiLayerFern(6, 4, 1.35, ['#316D15', '#54A625', '#82D63F']),
  },
  {
    id: 'fern_medium',
    name: 'Samambaia Esmeralda',
    category: 'Vegetation',
    subcategory: 'Ferns',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.5,
    biomes: ['temperate_forest', 'taiga', 'swamp', 'tropical_rainforest'],
    buildBoxes: () => buildMultiLayerFern(8, 5, 1.35, ['#255E12', '#42941D', '#6AC231']),
  },
  {
    id: 'fern_dense',
    name: 'Samambaia Densa Luminosa',
    category: 'Vegetation',
    subcategory: 'Ferns',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.52,
    biomes: ['temperate_forest', 'tropical_rainforest', 'swamp'],
    buildBoxes: () => buildMultiLayerFern(9, 5, 1.45, ['#397B18', '#60B328', '#8FE048']),
  },
  {
    id: 'fern_autumn_red',
    name: 'Samambaia de Outono Vermelha',
    category: 'Vegetation',
    subcategory: 'Ferns',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.5,
    biomes: ['temperate_forest', 'taiga'],
    buildBoxes: () => buildMultiLayerFern(8, 5, 1.35, ['#701C0C', '#B83617', '#E85A26']),
  },
];
