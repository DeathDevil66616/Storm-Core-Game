import type { EnvironmentAssetBlueprint, VoxelBoxSpec } from '../../core/types';

const BARK_PALETTE = ['#3D2310', '#543218', '#6B4222', '#7E502B'];
const BARK_DARK = '#422612';
const WOOD_OUTER = '#9E6E36';
const WOOD_MID = '#C99B5A';
const WOOD_PALE = '#EBD095';
const WOOD_HEART = '#7E5123';
const MOSS_PALETTE = ['#3A7716', '#54A024', '#75C939', '#8DE04A'];
const MOSS_DARK = '#3A7716';
const MOSS_MID = '#54A024';
const MOSS_BRIGHT = '#7BD13D';

/**
 * Detailed rectangular-prism tree stump with:
 * - Subdivided vertical-grained bark body + notched bark rim
 * - Concentric stepped square heartwood & sapwood growth rings on flat horizontal top
 * - 8 multi-tier protruding cubic roots stepping cleanly outward
 */
function buildDetailedCubicStump(
  halfW: number,
  height: number,
  rootReach: number
): VoxelBoxSpec[] {
  const boxes: VoxelBoxSpec[] = [
    // Main subdivided rectangular trunk body
    {
      x0: -halfW,
      y0: 0,
      z0: -halfW,
      x1: halfW,
      y1: height,
      z1: halfW,
      color: '#5C381B',
      palette: BARK_PALETTE,
      subdivide: true,
      grainAxis: 'y',
      lod1: true,
    },
    // Fluted vertical bark ribs along sides
    { x0: -halfW + 1.0, y0: 2.0, z0: halfW, x1: -halfW + 3.0, y1: height - 0.8, z1: halfW + 0.7, color: BARK_DARK, lod1: false },
    { x0: halfW - 3.0, y0: 1.5, z0: halfW, x1: halfW - 1.0, y1: height - 1.0, z1: halfW + 0.7, color: '#6E4423', lod1: false },
    { x0: halfW - 3.0, y0: 2.0, z0: -halfW - 0.7, x1: halfW - 1.0, y1: height - 1.0, z1: -halfW, color: BARK_DARK, lod1: false },
    { x0: -halfW - 0.7, y0: 2.2, z0: -halfW + 1.4, x1: -halfW, y1: height - 1.2, z1: -halfW + 3.4, color: BARK_DARK, lod1: false },
    // Concentric square wood rings on flat cut top!
    { x0: -halfW + 0.75, y0: height, z0: -halfW + 0.75, x1: halfW - 0.75, y1: height + 0.25, z1: halfW - 0.75, color: WOOD_OUTER, lod1: true },
    { x0: -halfW + 1.55, y0: height + 0.25, z0: -halfW + 1.55, x1: halfW - 1.55, y1: height + 0.42, z1: halfW - 1.55, color: WOOD_PALE, lod1: false },
    { x0: -halfW + 2.45, y0: height + 0.42, z0: -halfW + 2.45, x1: halfW - 2.45, y1: height + 0.56, z1: halfW - 2.45, color: WOOD_MID, lod1: false },
    { x0: -halfW + 3.35, y0: height + 0.56, z0: -halfW + 3.35, x1: halfW - 3.35, y1: height + 0.68, z1: halfW - 3.35, color: WOOD_PALE, lod1: false },
    { x0: -1.1, y0: height + 0.68, z0: -1.1, x1: 1.1, y1: height + 0.78, z1: 1.1, color: WOOD_HEART, lod1: false },
  ];

  // 8 multi-step arched cubic roots protruding cleanly from base
  const rootAngles: [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [0.85, 0.85],
    [-0.85, 0.85],
    [0.85, -0.85],
    [-0.85, -0.85],
  ];

  for (let i = 0; i < rootAngles.length; i++) {
    const [dx, dz] = rootAngles[i];
    const r1 = halfW + 0.8;
    const r2 = halfW + rootReach * 0.62;
    const r3 = halfW + rootReach;
    boxes.push(
      {
        x0: dx * r1 - 1.6,
        y0: 0,
        z0: dz * r1 - 1.6,
        x1: dx * r1 + 1.6,
        y1: 4.2,
        z1: dz * r1 + 1.6,
        color: BARK_DARK,
        lod1: true,
      },
      {
        x0: dx * r2 - 1.4,
        y0: 0,
        z0: dz * r2 - 1.4,
        x1: dx * r2 + 1.4,
        y1: 2.6,
        z1: dz * r2 + 1.4,
        color: '#5C381B',
        lod1: i < 4,
      },
      {
        x0: dx * r3 - 1.1,
        y0: 0,
        z0: dz * r3 - 1.1,
        x1: dx * r3 + 1.1,
        y1: 1.35,
        z1: dz * r3 + 1.1,
        color: '#6B4222',
        lod1: false,
      }
    );
  }

  return boxes;
}

export const STUMP_ASSETS: EnvironmentAssetBlueprint[] = [
  {
    id: 'stump_fresh_cut',
    name: 'Toco Recém-Cortado com Anéis',
    category: 'Forest',
    subcategory: 'Stumps',
    materialChannel: 'wood_stone',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 0.68,
    biomes: ['temperate_forest', 'taiga', 'temperate_prairie'],
    buildBoxes: () => {
      const b = buildDetailedCubicStump(5.4, 8.4, 3.2);
      b.push(
        { x0: -7.2, y0: 0, z0: 3.4, x1: -2.0, y1: 2.0, z1: 7.4, color: MOSS_MID, palette: MOSS_PALETTE, subdivide: true, lod1: true },
        { x0: 2.5, y0: 0, z0: -7.0, x1: 6.8, y1: 1.9, z1: -2.2, color: MOSS_DARK, palette: MOSS_PALETTE, subdivide: true, lod1: false },
        { x0: -5.6, y0: 6.2, z0: 4.5, x1: -3.2, y1: 8.6, z1: 5.8, color: MOSS_BRIGHT, lod1: false }
      );
      return b;
    },
  },
  {
    id: 'stump_shelf_mushroom',
    name: 'Toco com Fungos Laterais',
    category: 'Forest',
    subcategory: 'Stumps',
    materialChannel: 'wood_stone',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 0.72,
    biomes: ['temperate_forest', 'taiga', 'swamp'],
    buildBoxes: () => {
      const b = buildDetailedCubicStump(5.8, 9.8, 3.6);
      b.push(
        // Twin golden-orange bracket fungi shelves (matching Reference A Stump 2)
        { x0: -6.2, y0: 4.0, z0: 4.6, x1: -2.0, y1: 5.2, z1: 7.8, color: '#DE7716', lod1: true },
        { x0: -5.5, y0: 4.6, z0: 5.6, x1: -2.6, y1: 5.4, z1: 8.2, color: '#FAD078', lod1: false },
        { x0: 2.2, y0: 5.4, z0: 4.8, x1: 6.2, y1: 6.6, z1: 8.0, color: '#ED9226', lod1: true },
        { x0: -5.2, y0: 6.4, z0: -6.2, x1: 2.2, y1: 10.0, z1: -5.2, color: MOSS_MID, palette: MOSS_PALETTE, subdivide: true, lod1: true },
        { x0: -6.8, y0: 0, z0: -6.8, x1: 6.8, y1: 1.6, z1: 6.8, color: MOSS_DARK, palette: MOSS_PALETTE, subdivide: true, lod1: false }
      );
      return b;
    },
  },
  {
    id: 'stump_moss_top',
    name: 'Toco Antigo com Topo Musgoso',
    category: 'Forest',
    subcategory: 'Stumps',
    materialChannel: 'wood_stone',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 0.68,
    biomes: ['temperate_forest', 'taiga', 'swamp', 'tropical_rainforest'],
    buildBoxes: () => {
      const b = buildDetailedCubicStump(5.2, 9.2, 3.2);
      b.push(
        { x0: -5.5, y0: 9.2, z0: -5.5, x1: 1.8, y1: 10.4, z1: 3.8, color: MOSS_MID, palette: MOSS_PALETTE, subdivide: true, lod1: true },
        { x0: -4.4, y0: 10.4, z0: -3.6, x1: 0.6, y1: 11.2, z1: 1.8, color: MOSS_BRIGHT, lod1: false },
        { x0: -5.6, y0: 3.4, z0: -4.2, x1: -4.8, y1: 9.4, z1: 3.2, color: MOSS_DARK, lod1: true },
        { x0: 2.0, y0: 0, z0: 4.5, x1: 6.4, y1: 2.0, z1: 7.4, color: MOSS_MID, lod1: false }
      );
      return b;
    },
  },
  {
    id: 'stump_root_ancient',
    name: 'Toco de Raízes Expostas',
    category: 'Forest',
    subcategory: 'Stumps',
    materialChannel: 'wood_stone',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 0.74,
    biomes: ['temperate_forest', 'tropical_rainforest', 'swamp'],
    buildBoxes: () => {
      const b = buildDetailedCubicStump(5.6, 9.6, 4.0);
      b.push(
        { x0: -5.8, y0: 9.2, z0: -5.8, x1: 5.8, y1: 10.6, z1: 5.8, color: MOSS_DARK, palette: MOSS_PALETTE, subdivide: true, lod1: true },
        { x0: 5.0, y0: 2.0, z0: -3.2, x1: 6.4, y1: 9.4, z1: 2.6, color: MOSS_MID, lod1: false },
        { x0: -3.2, y0: 0, z0: 6.4, x1: 1.8, y1: 2.6, z1: 8.8, color: MOSS_BRIGHT, lod1: false }
      );
      return b;
    },
  },
  {
    id: 'stump_decayed_mossy',
    name: 'Toco Decomposto com Musgo Denso',
    category: 'Forest',
    subcategory: 'Stumps',
    materialChannel: 'wood_stone',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 0.68,
    biomes: ['swamp', 'taiga', 'temperate_forest'],
    buildBoxes: () => {
      const b = buildDetailedCubicStump(5.0, 8.0, 3.4);
      b.push(
        { x0: -5.2, y0: 8.0, z0: -5.2, x1: 5.2, y1: 9.5, z1: 5.2, color: MOSS_MID, palette: MOSS_PALETTE, subdivide: true, lod1: true },
        { x0: -3.6, y0: 9.5, z0: -3.6, x1: 3.6, y1: 10.6, z1: 3.6, color: MOSS_BRIGHT, palette: MOSS_PALETTE, subdivide: true, lod1: false },
        { x0: -5.6, y0: 2.6, z0: -2.2, x1: -4.5, y1: 8.2, z1: 4.8, color: MOSS_DARK, lod1: true }
      );
      return b;
    },
  },
];
