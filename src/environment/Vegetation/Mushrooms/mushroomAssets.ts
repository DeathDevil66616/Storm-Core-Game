import type { EnvironmentAssetBlueprint, VoxelBoxSpec } from '../../core/types';

function addDetailedVoxelMushroom(
  boxes: VoxelBoxSpec[],
  cx: number,
  cz: number,
  stemW: number,
  stemH: number,
  capR: number,
  capH: number,
  stemCol: string,
  gillCol: string,
  capMain: string,
  capTop: string,
  spotCol?: string
): void {
  const sw = stemW * 0.5;
  // Slightly flared stepped stem base + curved upper shaft
  boxes.push(
    { x0: cx - sw * 1.25, y0: 0, z0: cz - sw * 1.25, x1: cx + sw * 1.25, y1: Math.max(0.8, stemH * 0.3), z1: cz + sw * 1.25, color: gillCol, lod1: false },
    { x0: cx - sw, y0: Math.max(0.8, stemH * 0.3), z0: cz - sw, x1: cx + sw, y1: stemH, z1: cz + sw, color: stemCol, lod1: true }
  );

  // Visible pale gill underside ring
  boxes.push({
    x0: cx - capR * 0.78,
    y0: stemH - 0.65,
    z0: cz - capR * 0.78,
    x1: cx + capR * 0.78,
    y1: stemH + 0.1,
    z1: cz + capR * 0.78,
    color: gillCol,
    lod1: false,
  });

  // Main stepped rectangular cap skirt
  const skirtH = capH * 0.48;
  boxes.push({
    x0: cx - capR,
    y0: stemH,
    z0: cz - capR,
    x1: cx + capR,
    y1: stemH + skirtH,
    z1: cz + capR,
    color: capMain,
    lod1: true,
  });

  // Mid dome step
  const midR = Math.max(1.2, capR * 0.78);
  const midTop = stemH + capH * 0.82;
  boxes.push({
    x0: cx - midR,
    y0: stemH + skirtH,
    z0: cz - midR,
    x1: cx + midR,
    y1: midTop,
    z1: cz + midR,
    color: capMain,
    lod1: true,
  });

  // Crown step
  const topR = Math.max(0.8, capR * 0.48);
  boxes.push({
    x0: cx - topR,
    y0: midTop,
    z0: cz - topR,
    x1: cx + topR,
    y1: stemH + capH,
    z1: cz + topR,
    color: capTop,
    lod1: true,
  });

  if (spotCol) {
    // Rich asymmetric 3D voxel amanita spots on top and side bevels
    const s = Math.max(0.55, capR * 0.2);
    const crownY = stemH + capH;
    boxes.push(
      { x0: cx - s * 1.1, y0: crownY - 0.15, z0: cz - s * 1.1, x1: cx + s * 0.6, y1: crownY + 0.35, z1: cz + s * 0.6, color: spotCol, lod1: false },
      { x0: cx + capR * 0.45, y0: midTop - 0.25, z0: cz - s, x1: cx + capR * 0.85, y1: midTop + 0.35, z1: cz + s * 0.4, color: spotCol, lod1: false },
      { x0: cx + capR - 0.45, y0: stemH + 0.45, z0: cz - s, x1: cx + capR + 0.35, y1: stemH + 1.45, z1: cz + s, color: spotCol, lod1: false },
      { x0: cx - capR - 0.35, y0: stemH + 0.35, z0: cz + 0.2, x1: cx - capR + 0.45, y1: stemH + 1.35, z1: cz + 0.2 + s * 1.8, color: spotCol, lod1: false },
      { x0: cx - 0.4, y0: stemH + 0.4, z0: cz + capR - 0.45, x1: cx - 0.4 + s * 1.8, y1: stemH + 1.4, z1: cz + capR + 0.35, color: spotCol, lod1: false },
      { x0: cx - capR * 0.65, y0: midTop - 0.2, z0: cz - capR * 0.65, x1: cx - capR * 0.25, y1: midTop + 0.32, z1: cz - capR * 0.25, color: spotCol, lod1: false }
    );
  }
}

export const MUSHROOM_ASSETS: EnvironmentAssetBlueprint[] = [
  // Collection A (Row 3 Left)
  {
    id: 'mushroom_red_small',
    name: 'Cogumelo Vermelho Pequeno',
    category: 'Vegetation',
    subcategory: 'Mushrooms',
    materialChannel: 'wood_stone',
    castShadow: false,
    flatFootprintRadius: 0.35,
    biomes: ['temperate_forest', 'taiga', 'swamp'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [];
      addDetailedVoxelMushroom(b, -1.2, 0, 1.7, 3.8, 3.3, 3.0, '#EBE0CA', '#D3BFA0', '#C92020', '#E83838', '#FAF8F2');
      addDetailedVoxelMushroom(b, 2.7, 1.4, 1.15, 2.2, 2.1, 2.0, '#E6D6BC', '#CBB594', '#C92020', '#E83838', '#FAF8F2');
      return b;
    },
  },
  {
    id: 'mushroom_red_cluster',
    name: 'Grupo de Cogumelos Vermelhos',
    category: 'Vegetation',
    subcategory: 'Mushrooms',
    materialChannel: 'wood_stone',
    castShadow: true,
    flatFootprintRadius: 0.46,
    biomes: ['temperate_forest', 'taiga', 'swamp'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [];
      addDetailedVoxelMushroom(b, 0, -0.6, 2.1, 5.2, 4.1, 3.6, '#EDE2CE', '#D2BDA0', '#BF1D1D', '#E63535', '#FAF8F2');
      addDetailedVoxelMushroom(b, -3.6, 2.0, 1.4, 2.8, 2.5, 2.2, '#DFCBB0', '#C4AF92', '#C92020', '#E83838', '#FAF8F2');
      addDetailedVoxelMushroom(b, 3.4, 1.7, 1.4, 3.2, 2.6, 2.4, '#EDE2CE', '#D2BDA0', '#BF1D1D', '#E63535', '#FAF8F2');
      addDetailedVoxelMushroom(b, 1.4, -3.5, 1.0, 2.1, 1.8, 1.7, '#DFCBB0', '#C4AF92', '#C92020', '#E83838', '#FAF8F2');
      return b;
    },
  },
  {
    id: 'mushroom_brown_cluster',
    name: 'Cogumelos Marrons de Floresta',
    category: 'Vegetation',
    subcategory: 'Mushrooms',
    materialChannel: 'wood_stone',
    castShadow: false,
    flatFootprintRadius: 0.42,
    biomes: ['temperate_forest', 'taiga', 'swamp', 'tropical_rainforest'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [];
      addDetailedVoxelMushroom(b, 0.3, 0, 1.9, 4.8, 3.8, 3.0, '#DFC8A6', '#BFA37E', '#6B3E1C', '#945B2E');
      addDetailedVoxelMushroom(b, -3.2, 1.4, 1.3, 2.7, 2.4, 2.0, '#D1B893', '#B0926C', '#784721', '#9E6434');
      addDetailedVoxelMushroom(b, 3.5, -1.6, 1.1, 2.3, 2.0, 1.8, '#DFC8A6', '#BFA37E', '#6B3E1C', '#945B2E');
      return b;
    },
  },
  {
    id: 'mushroom_ochre_cluster',
    name: 'Cogumelos Dourados Ocre',
    category: 'Vegetation',
    subcategory: 'Mushrooms',
    materialChannel: 'wood_stone',
    castShadow: false,
    flatFootprintRadius: 0.42,
    biomes: ['temperate_forest', 'taiga', 'temperate_prairie'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [];
      addDetailedVoxelMushroom(b, 0, 0, 1.8, 5.0, 3.7, 2.9, '#EFE0C4', '#CFB996', '#C27A18', '#EAA635', '#FAE08B');
      addDetailedVoxelMushroom(b, -3.4, 1.5, 1.25, 2.6, 2.3, 1.9, '#E2CEAD', '#C2AB86', '#C27A18', '#EAA635');
      addDetailedVoxelMushroom(b, 3.3, 1.2, 1.2, 2.9, 2.2, 1.8, '#EFE0C4', '#CFB996', '#B57014', '#DF9B2C');
      return b;
    },
  },
  {
    id: 'mushroom_tall_brown_cluster',
    name: 'Cogumelo Alto Marrom em Grupo',
    category: 'Vegetation',
    subcategory: 'Mushrooms',
    materialChannel: 'wood_stone',
    castShadow: true,
    flatFootprintRadius: 0.44,
    biomes: ['temperate_forest', 'taiga', 'swamp'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [];
      addDetailedVoxelMushroom(b, 0, 0, 2.1, 7.2, 4.3, 3.6, '#E2CFB2', '#BFA684', '#5A3114', '#854E26', '#F2E7D5');
      addDetailedVoxelMushroom(b, -3.6, 1.6, 1.35, 3.4, 2.5, 2.2, '#CEB797', '#AE9472', '#6C3D1B', '#92582D');
      addDetailedVoxelMushroom(b, 3.5, 1.4, 1.2, 2.8, 2.1, 1.9, '#E2CFB2', '#BFA684', '#6C3D1B', '#92582D');
      return b;
    },
  },

  // Collection B (B11 Fungos, Cogumelos e Micélio)
  {
    id: 'mushroom_shelf_polypore_block',
    name: 'Tronco com Fungo Orelha-de-Pau',
    category: 'Vegetation',
    subcategory: 'Mushrooms',
    materialChannel: 'wood_stone',
    castShadow: true,
    flatFootprintRadius: 0.52,
    biomes: ['temperate_forest', 'tropical_rainforest', 'swamp', 'taiga'],
    buildBoxes: () => [
      {
        x0: -4.6,
        y0: 0,
        z0: -4.6,
        x1: 4.6,
        y1: 8.4,
        z1: 4.6,
        color: '#54341B',
        palette: ['#422712', '#54341B', '#6B4424'],
        subdivide: true,
        grainAxis: 'y',
        lod1: true,
      },
      {
        x0: -5.0,
        y0: 7.8,
        z0: -5.0,
        x1: 5.0,
        y1: 9.4,
        z1: 5.0,
        color: '#4B8E22',
        palette: ['#397317', '#4B8E22', '#6CB834'],
        subdivide: true,
        lod1: true,
      },
      // Layered stepped bracket polypores with bright rims
      { x0: 2.8, y0: 5.4, z0: -3.4, x1: 6.9, y1: 6.7, z1: 1.6, color: '#D67414', lod1: true },
      { x0: 4.2, y0: 6.0, z0: -2.6, x1: 7.4, y1: 6.9, z1: 0.8, color: '#F7AF40', lod1: false },
      { x0: 2.2, y0: 3.3, z0: -1.4, x1: 6.5, y1: 4.6, z1: 3.6, color: '#EA8D20', lod1: true },
      { x0: 3.8, y0: 3.9, z0: -0.6, x1: 7.1, y1: 4.8, z1: 2.8, color: '#FBD27A', lod1: false },
      { x0: -1.6, y0: 4.6, z0: 3.2, x1: 3.4, y1: 5.8, z1: 6.8, color: '#C86412', lod1: false },
    ],
  },
  {
    id: 'mushroom_coral_orange',
    name: 'Fungo Coral Laranja',
    category: 'Vegetation',
    subcategory: 'Mushrooms',
    materialChannel: 'wood_stone',
    castShadow: true,
    flatFootprintRadius: 0.42,
    biomes: ['temperate_forest', 'tropical_rainforest', 'swamp'],
    buildBoxes: () => [
      {
        x0: -4.2,
        y0: 0,
        z0: -4.2,
        x1: 4.2,
        y1: 2.0,
        z1: 4.2,
        color: '#5A3A1E',
        palette: ['#4A2E16', '#5A3A1E', '#6D4726'],
        subdivide: true,
        lod1: true,
      },
      {
        x0: -4.4,
        y0: 1.8,
        z0: -4.4,
        x1: 4.4,
        y1: 2.8,
        z1: 4.4,
        color: '#4E8F23',
        palette: ['#3B7518', '#4E8F23', '#6CB834'],
        subdivide: true,
        lod1: true,
      },
      // Multi-pronged branching bright orange coral tines
      { x0: -2.8, y0: 2.6, z0: -1.2, x1: -1.4, y1: 8.6, z1: 0.2, color: '#E85A10', lod1: true },
      { x0: -3.2, y0: 6.4, z0: -0.8, x1: -2.0, y1: 9.8, z1: 0.4, color: '#FF8E29', lod1: false },
      { x0: -0.6, y0: 2.6, z0: -2.5, x1: 0.8, y1: 10.6, z1: -1.1, color: '#F97F1C', lod1: true },
      { x0: 1.2, y0: 2.6, z0: -0.3, x1: 2.6, y1: 9.4, z1: 1.1, color: '#FFA42E', lod1: true },
      { x0: 2.0, y0: 6.0, z0: 0.4, x1: 3.3, y1: 10.4, z1: 1.7, color: '#FFC04D', lod1: false },
      { x0: -1.2, y0: 2.6, z0: 1.2, x1: 0.2, y1: 8.0, z1: 2.6, color: '#E85A10', lod1: false },
    ],
  },
  {
    id: 'mycelium_purple_tile',
    name: 'Tile de Micélio Roxo',
    category: 'GroundCover',
    subcategory: 'ForestPlains',
    materialChannel: 'wood_stone',
    castShadow: false,
    flatFootprintRadius: 0.55,
    biomes: ['swamp', 'temperate_forest', 'tropical_rainforest'],
    buildBoxes: () => [
      {
        x0: -7.5,
        y0: 0,
        z0: -7.5,
        x1: 7.5,
        y1: 1.6,
        z1: 7.5,
        color: '#523C59',
        palette: ['#43304A', '#523C59', '#614869'],
        subdivide: true,
        lod1: true,
      },
      {
        x0: -7.2,
        y0: 1.6,
        z0: -7.2,
        x1: 7.2,
        y1: 2.5,
        z1: 7.2,
        color: '#735880',
        palette: ['#634970', '#735880', '#876996'],
        subdivide: true,
        lod1: true,
      },
      // Raised pale lavender-white fungal spots
      { x0: -4.8, y0: 2.5, z0: -4.8, x1: -2.4, y1: 3.2, z1: -2.4, color: '#BC8EE0', lod1: false },
      { x0: 1.8, y0: 2.5, z0: -3.6, x1: 4.2, y1: 3.3, z1: -1.2, color: '#D3AEF2', lod1: false },
      { x0: -1.4, y0: 2.5, z0: 1.8, x1: 1.4, y1: 3.2, z1: 4.6, color: '#A572C9', lod1: false },
      { x0: -5.2, y0: 2.5, z0: 2.2, x1: -3.2, y1: 3.1, z1: 4.2, color: '#D3AEF2', lod1: false },
    ],
  },
];
