import { vHash } from '../../core/VoxelBuilder';
import type { EnvironmentAssetBlueprint, VoxelBoxSpec } from '../../core/types';

function buildLeafMound(
  seed: number,
  colors: string[],
  moundCount: number,
  radius: number,
  height: number,
  withSoilBase: boolean = false,
  withPinecone: boolean = false
): VoxelBoxSpec[] {
  const b: VoxelBoxSpec[] = [];
  if (withSoilBase) {
    b.push({
      x0: -6.8,
      y0: 0,
      z0: -6.8,
      x1: 6.8,
      y1: 1.2,
      z1: 6.8,
      color: '#54361D',
      palette: ['#422914', '#54361D', '#664326'],
      subdivide: true,
      lod1: true,
    });
  }
  const baseY = withSoilBase ? 1.2 : 0;
  for (let i = 0; i < moundCount; i++) {
    const rNorm = vHash(seed, i, 1);
    const ang = vHash(seed, i, 2) * Math.PI * 2;
    const dist = Math.sqrt(rNorm) * radius;
    const cx = Math.cos(ang) * dist;
    const cz = Math.sin(ang) * dist;
    const w = 1.05 + vHash(seed, i, 3) * 1.15;
    const layer = (1 - rNorm) * height;
    const y0 = baseY + Math.max(0, Math.round(layer * 0.45) * 0.6);
    b.push({
      x0: cx - w,
      y0,
      z0: cz - w,
      x1: cx + w,
      y1: y0 + 0.85,
      z1: cz + w,
      color: colors[i % colors.length],
      sway: 0.06,
      lod1: i % 2 === 0,
    });
  }
  if (withPinecone) {
    // Small resting voxel pinecone & twig on autumn leaf litter tile (Image B Row 6 #2)
    b.push(
      { x0: -2.0, y0: baseY + 1.0, z0: -2.0, x1: 1.8, y1: baseY + 3.2, z1: 1.8, color: '#5E3417', lod1: true },
      { x0: -1.4, y0: baseY + 3.2, z0: -1.4, x1: 1.2, y1: baseY + 4.8, z1: 1.2, color: '#824C25', lod1: false },
      { x0: 2.2, y0: baseY + 0.8, z0: 1.2, x1: 5.5, y1: baseY + 1.6, z1: 2.2, color: '#754621', lod1: false }
    );
  }
  return b;
}

export const FALLEN_LEAF_ASSETS: EnvironmentAssetBlueprint[] = [
  {
    id: 'leaf_pile_green',
    name: 'Monte de Folhas Verdes Caídas',
    category: 'Forest',
    subcategory: 'FallenLeaves',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.48,
    biomes: ['temperate_forest', 'tropical_rainforest', 'swamp'],
    buildBoxes: () => buildLeafMound(801, ['#3E7E18', '#56A425', '#78CB38', '#90DF4D'], 22, 5.2, 3.2),
  },
  {
    id: 'leaf_pile_orange',
    name: 'Monte de Folhas de Outono Laranja',
    category: 'Forest',
    subcategory: 'FallenLeaves',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.5,
    biomes: ['temperate_forest', 'temperate_prairie', 'taiga'],
    buildBoxes: () => buildLeafMound(802, ['#B8420E', '#DF6416', '#F58C26', '#FAB83D'], 24, 5.6, 3.4),
  },
  {
    id: 'leaf_scatter_brown',
    name: 'Folhas Secas Marrons no Solo',
    category: 'Forest',
    subcategory: 'FallenLeaves',
    materialChannel: 'wood_stone',
    castShadow: false,
    flatFootprintRadius: 0.48,
    biomes: ['temperate_forest', 'taiga', 'swamp'],
    buildBoxes: () => buildLeafMound(803, ['#5E3418', '#7C4823', '#965B2D', '#B0703B'], 18, 5.4, 2.2, true, true),
  },
  {
    id: 'leaf_scatter_gold',
    name: 'Folhas Douradas Espalhadas',
    category: 'Forest',
    subcategory: 'FallenLeaves',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.48,
    biomes: ['temperate_forest', 'temperate_prairie'],
    buildBoxes: () => buildLeafMound(804, ['#C48612', '#E5AC22', '#F7C938', '#FFE159'], 20, 5.4, 2.4),
  },
  {
    id: 'leaf_pile_crimson',
    name: 'Folhas de Outono Carmesim',
    category: 'Forest',
    subcategory: 'FallenLeaves',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.5,
    biomes: ['temperate_forest', 'taiga'],
    buildBoxes: () => buildLeafMound(805, ['#82170D', '#B32415', '#D93B1F', '#F0632D'], 24, 5.6, 3.2),
  },
  {
    id: 'leaf_pile_yellow',
    name: 'Folhas Amarelas de Outono',
    category: 'Forest',
    subcategory: 'FallenLeaves',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.5,
    biomes: ['temperate_forest', 'temperate_prairie'],
    buildBoxes: () => buildLeafMound(806, ['#D99B16', '#F2BE29', '#FCE04B', '#E57A19'], 22, 5.5, 3.0),
  },
];
