import type { EnvironmentAssetBlueprint, VoxelBoxSpec } from '../../core/types';

const BARK_PALETTE = ['#3F2310', '#563117', '#6E4221', '#85532C', '#966137'];
const BARK_DARK = '#422512';
const INTERIOR_DARK = '#160B05';
const INTERIOR_SHADOW = '#26140A';
const MOSS_PALETTE = ['#3A7716', '#54A024', '#72C236', '#8BE048'];
const MOSS_DARK = '#3A7716';
const MOSS_MID = '#54A024';
const MOSS_BRIGHT = '#7BD13D';

/**
 * High-detail rectangular hollow log built from subdivided wood-plank bricks along the X axis,
 * thick notched front/back square frames, deep dark recessed angular interior walls, and bark ridges.
 */
function buildDetailedHollowLogBase(
  halfLen: number,
  halfW: number,
  height: number,
  wallThick: number
): VoxelBoxSpec[] {
  return [
    // Bottom slab
    {
      x0: -halfLen,
      y0: 0,
      z0: -halfW,
      x1: halfLen,
      y1: wallThick,
      z1: halfW,
      color: '#4F2D15',
      palette: BARK_PALETTE,
      subdivide: true,
      grainAxis: 'x',
      lod1: true,
    },
    // Dark recessed interior floor
    {
      x0: -halfLen + 0.6,
      y0: wallThick,
      z0: -halfW + wallThick,
      x1: halfLen - 0.6,
      y1: wallThick + 0.4,
      z1: halfW - wallThick,
      color: INTERIOR_DARK,
      lod1: false,
    },
    // Front wall (-Z)
    {
      x0: -halfLen,
      y0: wallThick,
      z0: -halfW,
      x1: halfLen,
      y1: height - wallThick,
      z1: -halfW + wallThick,
      color: '#6E4221',
      palette: BARK_PALETTE,
      subdivide: true,
      grainAxis: 'x',
      lod1: true,
    },
    // Back wall (+Z)
    {
      x0: -halfLen,
      y0: wallThick,
      z0: halfW - wallThick,
      x1: halfLen,
      y1: height - wallThick,
      z1: halfW,
      color: '#6E4221',
      palette: BARK_PALETTE,
      subdivide: true,
      grainAxis: 'x',
      lod1: true,
    },
    // Dark recessed inner wall & ceiling shadow tunnel linings
    {
      x0: -halfLen + 0.6,
      y0: wallThick,
      z0: -halfW + wallThick,
      x1: halfLen - 0.6,
      y1: height - wallThick,
      z1: -halfW + wallThick + 0.4,
      color: INTERIOR_SHADOW,
      lod1: false,
    },
    {
      x0: -halfLen + 0.6,
      y0: wallThick,
      z0: halfW - wallThick - 0.4,
      x1: halfLen - 0.6,
      y1: height - wallThick,
      z1: halfW - wallThick,
      color: INTERIOR_SHADOW,
      lod1: false,
    },
    {
      x0: -halfLen + 0.6,
      y0: height - wallThick - 0.4,
      z0: -halfW + wallThick,
      x1: halfLen - 0.6,
      y1: height - wallThick,
      z1: halfW - wallThick,
      color: INTERIOR_DARK,
      lod1: false,
    },
    // Flat rectangular timber roof slab
    {
      x0: -halfLen,
      y0: height - wallThick,
      z0: -halfW,
      x1: halfLen,
      y1: height,
      z1: halfW,
      color: '#7A4C28',
      palette: BARK_PALETTE,
      subdivide: true,
      grainAxis: 'x',
      lod1: true,
    },
    // Outer protruding rectangular bark grain ribs & notched timber ends
    { x0: -halfLen + 1.5, y0: 2.8, z0: halfW, x1: halfLen - 4.0, y1: 5.2, z1: halfW + 0.75, color: BARK_DARK, lod1: false },
    { x0: -halfLen + 4.0, y0: 4.5, z0: -halfW - 0.75, x1: halfLen - 1.5, y1: 6.8, z1: -halfW, color: BARK_DARK, lod1: false },
    { x0: -halfLen - 0.6, y0: wallThick, z0: halfW - wallThick, x1: -halfLen, y1: height - wallThick * 0.5, z1: halfW, color: '#8C5931', lod1: false },
    { x0: halfLen, y0: wallThick * 0.6, z0: -halfW, x1: halfLen + 0.6, y1: height - wallThick, z1: -halfW + wallThick, color: '#8C5931', lod1: false },
  ];
}

function addAmanitaOnSide(
  boxes: VoxelBoxSpec[],
  x: number,
  y: number,
  z: number,
  stemH: number,
  capR: number
): void {
  boxes.push(
    { x0: x - 0.8, y0: y, z0: z - 0.8, x1: x + 0.8, y1: y + stemH, z1: z + 0.8, color: '#EDE1CA', lod1: true },
    { x0: x - capR, y0: y + stemH, z0: z - capR, x1: x + capR, y1: y + stemH + 1.6, z1: z + capR, color: '#C61F1F', lod1: true },
    { x0: x - capR * 0.7, y0: y + stemH + 1.6, z0: z - capR * 0.7, x1: x + capR * 0.7, y1: y + stemH + 2.5, z1: z + capR * 0.7, color: '#E83636', lod1: true },
    { x0: x - 0.6, y0: y + stemH + 2.4, z0: z - 0.6, x1: x + 0.6, y1: y + stemH + 2.8, z1: z + 0.6, color: '#FAF8F2', lod1: false },
    { x0: x + capR - 0.4, y0: y + stemH + 0.4, z0: z - 0.5, x1: x + capR + 0.3, y1: y + stemH + 1.3, z1: z + 0.5, color: '#FAF8F2', lod1: false },
    { x0: x - 0.5, y0: y + stemH + 0.4, z0: z + capR - 0.4, x1: x + 0.5, y1: y + stemH + 1.3, z1: z + capR + 0.3, color: '#FAF8F2', lod1: false }
  );
}

export const HOLLOW_LOG_ASSETS: EnvironmentAssetBlueprint[] = [
  {
    id: 'hollow_log_large_mushroom',
    name: 'Tronco Oco Grande com Musgo e Cogumelos',
    category: 'Forest',
    subcategory: 'HollowLogs',
    materialChannel: 'wood_stone',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 1.05,
    minScale: 0.94,
    maxScale: 1.12,
    biomes: ['temperate_forest', 'taiga', 'swamp'],
    buildBoxes: () => {
      const b = buildDetailedHollowLogBase(14.5, 7.6, 13.2, 2.2);
      // Thick multi-tone mossy roof blanket & cascading vine tendrils
      b.push(
        {
          x0: -12.0,
          y0: 13.2,
          z0: -6.8,
          x1: 10.5,
          y1: 14.5,
          z1: 6.8,
          color: MOSS_MID,
          palette: MOSS_PALETTE,
          subdivide: true,
          lod1: true,
        },
        {
          x0: -9.0,
          y0: 14.5,
          z0: -4.8,
          x1: 5.5,
          y1: 15.5,
          z1: 4.2,
          color: MOSS_BRIGHT,
          palette: [MOSS_MID, MOSS_BRIGHT],
          subdivide: true,
          lod1: false,
        },
        // Draped side vine strips down both walls
        { x0: -10.0, y0: 5.2, z0: 7.5, x1: -7.6, y1: 13.4, z1: 8.5, color: MOSS_DARK, lod1: true },
        { x0: -5.2, y0: 7.5, z0: 7.5, x1: -2.4, y1: 13.4, z1: 8.6, color: MOSS_MID, lod1: true },
        { x0: 1.6, y0: 6.4, z0: 7.5, x1: 4.4, y1: 13.4, z1: 8.5, color: MOSS_BRIGHT, lod1: false },
        { x0: 6.4, y0: 8.4, z0: 7.5, x1: 8.8, y1: 13.4, z1: 8.4, color: MOSS_DARK, lod1: false },
        { x0: -7.0, y0: 6.0, z0: -8.4, x1: -3.5, y1: 13.4, z1: -7.5, color: MOSS_MID, lod1: false },
        { x0: 2.0, y0: 4.5, z0: -8.4, x1: 5.5, y1: 13.4, z1: -7.5, color: MOSS_DARK, lod1: false }
      );
      // Red spotted amanita cluster on front-left & beside log (matching Reference A Log 1!)
      addAmanitaOnSide(b, -12.8, 0, 9.4, 3.4, 2.7);
      addAmanitaOnSide(b, -8.2, 0, 9.8, 2.1, 1.9);
      addAmanitaOnSide(b, -13.6, 0, 5.2, 2.4, 2.0);
      addAmanitaOnSide(b, -1.5, 14.5, 1.0, 1.8, 1.7);
      return b;
    },
  },
  {
    id: 'hollow_log_shelf_fungi',
    name: 'Tronco Oco com Fungos Laranjas',
    category: 'Forest',
    subcategory: 'HollowLogs',
    materialChannel: 'wood_stone',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 0.98,
    biomes: ['temperate_forest', 'tropical_rainforest', 'swamp', 'taiga'],
    buildBoxes: () => {
      const b = buildDetailedHollowLogBase(13.8, 6.4, 11.4, 1.9);
      b.push(
        {
          x0: -11.5,
          y0: 11.4,
          z0: -5.6,
          x1: 11.0,
          y1: 12.6,
          z1: 5.6,
          color: MOSS_MID,
          palette: MOSS_PALETTE,
          subdivide: true,
          lod1: true,
        },
        { x0: -6.2, y0: 2.2, z0: 6.3, x1: -3.6, y1: 11.6, z1: 7.3, color: MOSS_DARK, lod1: true },
        { x0: 4.4, y0: 3.0, z0: 6.3, x1: 6.8, y1: 11.6, z1: 7.3, color: MOSS_MID, lod1: true },
        { x0: -2.0, y0: 4.5, z0: -7.2, x1: 1.5, y1: 11.6, z1: -6.3, color: MOSS_BRIGHT, lod1: false },
        // Layered orange/golden shelf polypores & ground ochre mushrooms (matching Reference A Log 2!)
        { x0: -2.4, y0: 6.6, z0: 6.0, x1: 2.4, y1: 7.8, z1: 9.6, color: '#DE7214', lod1: true },
        { x0: -1.8, y0: 7.2, z0: 7.2, x1: 1.8, y1: 8.1, z1: 10.1, color: '#FAC361', lod1: false },
        { x0: -1.6, y0: 4.0, z0: 6.0, x1: 3.0, y1: 5.2, z1: 9.8, color: '#EF8D24', lod1: true },
        { x0: 7.2, y0: 0, z0: 7.8, x1: 8.5, y1: 2.9, z1: 9.1, color: '#EBDAC0', lod1: false },
        { x0: 5.8, y0: 2.7, z0: 6.4, x1: 9.9, y1: 4.4, z1: 10.5, color: '#E8821C', lod1: false },
        { x0: -7.5, y0: 12.6, z0: -2.0, x1: -4.2, y1: 13.9, z1: 1.5, color: '#F5A638', lod1: false }
      );
      return b;
    },
  },
  {
    id: 'hollow_log_vine_strapped',
    name: 'Tronco Oco Envolto em Lianas',
    category: 'Forest',
    subcategory: 'HollowLogs',
    materialChannel: 'wood_stone',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 0.92,
    biomes: ['temperate_forest', 'tropical_rainforest', 'taiga'],
    buildBoxes: () => {
      const b = buildDetailedHollowLogBase(13.0, 5.6, 10.2, 1.7);
      b.push(
        // Twin wrapped voxel vine bands with trailing ground tips (Logs 3 & 4 in Image A)
        { x0: -4.8, y0: 0, z0: -6.4, x1: -2.0, y1: 11.0, z1: 6.4, color: MOSS_DARK, palette: MOSS_PALETTE, subdivide: true, lod1: true },
        { x0: 2.8, y0: 0, z0: -6.4, x1: 5.4, y1: 11.0, z1: 6.4, color: MOSS_MID, palette: MOSS_PALETTE, subdivide: true, lod1: true },
        { x0: -8.5, y0: 10.2, z0: -3.8, x1: 8.0, y1: 11.2, z1: 3.2, color: MOSS_BRIGHT, palette: MOSS_PALETTE, subdivide: true, lod1: false },
        { x0: -6.2, y0: 0, z0: 6.2, x1: -1.5, y1: 1.4, z1: 8.2, color: MOSS_MID, lod1: false },
        { x0: 1.8, y0: 0, z0: -8.0, x1: 6.0, y1: 1.4, z1: -6.2, color: MOSS_BRIGHT, lod1: false }
      );
      return b;
    },
  },
  {
    id: 'hollow_log_split_mossy',
    name: 'Tronco Oco Fendido com Musgo',
    category: 'Forest',
    subcategory: 'HollowLogs',
    materialChannel: 'wood_stone',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 0.88,
    biomes: ['temperate_forest', 'taiga', 'swamp'],
    buildBoxes: () => {
      const b = buildDetailedHollowLogBase(12.6, 5.2, 9.6, 1.6);
      b.push(
        { x0: -10.2, y0: 9.6, z0: -4.8, x1: -1.2, y1: 10.7, z1: 4.8, color: '#85532C', palette: BARK_PALETTE, subdivide: true, grainAxis: 'x', lod1: false },
        { x0: -3.8, y0: 0, z0: 5.1, x1: 4.6, y1: 3.0, z1: 6.5, color: MOSS_MID, palette: MOSS_PALETTE, subdivide: true, lod1: true },
        { x0: 1.2, y0: 9.6, z0: -4.6, x1: 9.0, y1: 10.8, z1: 4.4, color: MOSS_DARK, palette: MOSS_PALETTE, subdivide: true, lod1: true }
      );
      return b;
    },
  },
];
