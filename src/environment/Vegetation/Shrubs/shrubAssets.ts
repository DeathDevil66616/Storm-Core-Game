import { pushBotanicalPetal, pushSteppedFrond, vHash } from '../../core/VoxelBuilder';
import type { EnvironmentAssetBlueprint, VoxelBoxSpec } from '../../core/types';

const LEAF_DARK = '#255B11';
const LEAF_MID = '#428F1D';
const LEAF_BRIGHT = '#64B82E';
const LEAF_HIGHLIGHT = '#8CE04B';
const WOOD_STEM = '#5A361A';

function addPaddleLeaf(
  boxes: VoxelBoxSpec[],
  dirX: number,
  dirZ: number,
  lenSteps: number,
  baseY: number,
  risePerStep: number,
  width: number
): void {
  const angleY = Math.atan2(-dirZ, dirX);
  const totalLen = Math.max(2.4, lenSteps * 1.35);
  const tilt = Math.atan2(risePerStep * lenSteps * 0.55, totalLen);

  // Short petiole stem connecting leaf cleanly to central plant crown (0, baseY, 0)
  boxes.push({
    x0: 0,
    y0: baseY - 0.14,
    z0: -0.24,
    x1: 0.9,
    y1: baseY + 0.14,
    z1: 0.24,
    color: LEAF_DARK,
    sway: 0.32,
    rot: [0, angleY, tilt * 0.5],
    pivot: [0, baseY, 0],
    omitBottom: false,
    lod1: false,
  });

  // Thin contoured pointed botanical leaf blade
  pushBotanicalPetal(
    boxes,
    0,
    baseY,
    0,
    0.55,
    totalLen,
    width * 1.45,
    angleY,
    tilt,
    LEAF_MID,
    LEAF_BRIGHT,
    'pointed',
    0.58,
    true
  );
}

function buildClusteredLeafBush(seed: number, withBerries: boolean): VoxelBoxSpec[] {
  const boxes: VoxelBoxSpec[] = [
    // Deep woody core + shadowed interior leaves
    { x0: -1.6, y0: 0, z0: -1.6, x1: 1.6, y1: 4.5, z1: 1.6, color: WOOD_STEM, sway: 0.08, lod1: true },
    {
      x0: -4.2,
      y0: 1.6,
      z0: -4.2,
      x1: 4.2,
      y1: 9.8,
      z1: 4.2,
      color: LEAF_DARK,
      palette: [LEAF_DARK, LEAF_MID],
      subdivide: true,
      sway: 0.28,
      lod1: true,
    },
  ];

  // 28 protruding individual 2x2x2 voxel foliage clusters around all 4 faces + top crown
  const leafPalette = [LEAF_DARK, LEAF_MID, LEAF_BRIGHT, LEAF_HIGHLIGHT];
  for (let i = 0; i < 32; i++) {
    const ang = vHash(seed, i, 1) * Math.PI * 2;
    const rad = 2.4 + vHash(seed, i, 2) * 3.1;
    const py = 1.6 + vHash(seed, i, 3) * 8.4;
    const cx = Math.cos(ang) * rad;
    const cz = Math.sin(ang) * rad;
    const sz = 1.15 + vHash(seed, i, 4) * 0.65;
    const colIdx = py > 7.2 ? 3 : py > 4.6 ? 2 : i % 2 === 0 ? 1 : 0;

    boxes.push({
      x0: cx - sz,
      y0: py,
      z0: cz - sz,
      x1: cx + sz,
      y1: py + sz * 1.45,
      z1: cz + sz,
      color: leafPalette[colIdx],
      sway: 0.35 + (py / 11.0) * 0.45,
      lod1: i < 10,
    });
  }

  // Crown foliage cap
  boxes.push({
    x0: -3.4,
    y0: 9.6,
    z0: -3.4,
    x1: 3.4,
    y1: 11.6,
    z1: 3.4,
    color: LEAF_BRIGHT,
    palette: [LEAF_MID, LEAF_BRIGHT, LEAF_HIGHLIGHT],
    subdivide: true,
    sway: 0.68,
    lod1: true,
  });

  if (withBerries) {
    const berries: Array<[number, number, number]> = [
      [-5.2, 5.2, 2.2], [-4.4, 7.6, -2.8], [-2.2, 8.8, 4.8], [2.4, 6.2, 5.2],
      [5.1, 4.4, -1.6], [4.6, 8.2, 2.4], [0.4, 10.6, 3.8], [-1.8, 3.6, -5.1],
      [2.6, 4.8, -5.0], [-5.0, 3.2, -0.4], [0.8, 11.2, -2.4], [3.8, 9.6, -3.2],
    ];
    for (let i = 0; i < berries.length; i++) {
      const [bx, by, bz] = berries[i];
      boxes.push({
        x0: bx - 0.65,
        y0: by,
        z0: bz - 0.65,
        x1: bx + 0.65,
        y1: by + 1.3,
        z1: bz + 0.65,
        color: i % 3 === 0 ? '#FF463A' : '#D61E1E',
        sway: 0.35 + (by / 11.5) * 0.45,
        lod1: i < 6,
      });
    }
  }
  return boxes;
}

export const SHRUB_ASSETS: EnvironmentAssetBlueprint[] = [
  {
    id: 'shrub_rosette_small',
    name: 'Planta Baixa em Roseta',
    category: 'Vegetation',
    subcategory: 'Shrubs',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.45,
    biomes: ['temperate_forest', 'temperate_prairie', 'tropical_rainforest'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        { x0: -1.4, y0: 0, z0: -1.4, x1: 1.4, y1: 2.8, z1: 1.4, color: LEAF_DARK, sway: 0.15, lod1: true },
      ];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        addPaddleLeaf(b, dx, dz, 3, 1.5, 0.85, 1.45);
      }
      for (const [dx, dz] of [[0.7, 0.7], [-0.7, -0.7]]) {
        addPaddleLeaf(b, dx, dz, 2, 2.5, 0.9, 1.0);
      }
      return b;
    },
  },
  {
    id: 'shrub_low_layered',
    name: 'Arbusto Rasteiro em Camadas',
    category: 'Vegetation',
    subcategory: 'Shrubs',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.5,
    biomes: ['temperate_forest', 'temperate_prairie', 'swamp', 'tropical_rainforest'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        { x0: -1.6, y0: 0, z0: -1.6, x1: 1.6, y1: 3.4, z1: 1.6, color: LEAF_DARK, sway: 0.18, lod1: true },
      ];
      const dirs: Array<[number, number]> = [
        [1, 0], [-1, 0], [0, 1], [0, -1],
        [0.72, 0.72], [-0.72, 0.72], [0.72, -0.72], [-0.72, -0.72],
      ];
      for (let i = 0; i < dirs.length; i++) {
        addPaddleLeaf(b, dirs[i][0], dirs[i][1], 4, 1.6 + (i % 2) * 1.1, 0.75, 1.25);
      }
      return b;
    },
  },
  {
    id: 'shrub_compact_broad',
    name: 'Arbusto Compacto de Folhas Largas',
    category: 'Vegetation',
    subcategory: 'Shrubs',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.5,
    biomes: ['temperate_forest', 'tropical_rainforest', 'swamp'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        { x0: -1.8, y0: 0, z0: -1.8, x1: 1.8, y1: 4.0, z1: 1.8, color: LEAF_DARK, sway: 0.2, lod1: true },
        { x0: -3.2, y0: 2.2, z0: -3.2, x1: 3.2, y1: 4.8, z1: 3.2, color: LEAF_MID, palette: [LEAF_DARK, LEAF_MID], subdivide: true, sway: 0.35, lod1: true },
      ];
      const dirs: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, -0.7]];
      for (const [dx, dz] of dirs) {
        addPaddleLeaf(b, dx, dz, 3, 2.2, 0.85, 1.55);
      }
      return b;
    },
  },
  {
    id: 'shrub_fan_frond',
    name: 'Arbusto de Ramos Abertos',
    category: 'Vegetation',
    subcategory: 'Shrubs',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.55,
    biomes: ['temperate_forest', 'tropical_rainforest', 'swamp'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        { x0: -1.1, y0: 0, z0: -1.1, x1: 1.1, y1: 7.8, z1: 1.1, color: WOOD_STEM, sway: 0.15, lod1: true },
        { x0: -0.9, y0: 4.5, z0: -0.9, x1: 2.8, y1: 6.2, z1: 0.9, color: WOOD_STEM, sway: 0.25, lod1: false },
        { x0: -2.8, y0: 5.0, z0: -0.9, x1: 0.9, y1: 6.7, z1: 0.9, color: WOOD_STEM, sway: 0.25, lod1: false },
      ];
      const pal: [string, string, string] = [LEAF_DARK, LEAF_MID, LEAF_HIGHLIGHT];
      pushSteppedFrond(b, 1, 0, 5, 4.5, 1.45, pal);
      pushSteppedFrond(b, -1, 0, 5, 5.2, 1.45, pal);
      pushSteppedFrond(b, 0, 1, 5, 5.8, 1.35, pal);
      pushSteppedFrond(b, 0, -1, 5, 5.4, 1.35, pal);
      pushSteppedFrond(b, 0.65, 0.65, 4, 7.6, 1.25, pal);
      pushSteppedFrond(b, -0.65, -0.65, 4, 8.0, 1.25, pal);
      return b;
    },
  },
  {
    id: 'shrub_dense_cube',
    name: 'Arbusto Denso Foliado',
    category: 'Vegetation',
    subcategory: 'Shrubs',
    materialChannel: 'foliage_matte',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 0.52,
    biomes: ['temperate_forest', 'temperate_prairie', 'tropical_rainforest'],
    buildBoxes: () => buildClusteredLeafBush(701, false),
  },
  {
    id: 'shrub_berry_bush',
    name: 'Arbusto com Frutinhas Vermelhas',
    category: 'Vegetation',
    subcategory: 'Shrubs',
    materialChannel: 'foliage_matte',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 0.54,
    biomes: ['temperate_forest', 'taiga', 'temperate_prairie'],
    buildBoxes: () => buildClusteredLeafBush(702, true),
  },
];
