import type { EnvironmentAssetBlueprint, VoxelBoxSpec } from '../core/types';
import { pushBotanicalPetal, pushVoxelCrossBlossom } from '../core/VoxelBuilder';

function buildCreepingVineMat(seed: number, flowerKind: 'yellow' | 'white' | 'blue' | 'berries'): VoxelBoxSpec[] {
  const b: VoxelBoxSpec[] = [];
  const leafPal = ['#35741A', '#479124', '#5CA830', '#73C23D'];

  // Connected creeping green vine runners radiating from center crown (y ~ 0.4)
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + seed * 0.2;
    const len = 4.6 + (i % 2) * 1.4;
    b.push({
      x0: 0,
      y0: 0.1,
      z0: -0.35,
      x1: len,
      y1: 0.55,
      z1: 0.35,
      color: leafPal[0],
      sway: 0.1,
      rot: [0, ang, 0],
      pivot: [0, 0.3, 0],
      omitBottom: false,
      lod1: i % 2 === 0,
    });
    // Thin pointed creeping leaves sprouting along each vine runner
    for (let j = 0; j < 2; j++) {
      const dist = 1.6 + j * 2.1;
      const lx = Math.cos(ang) * dist;
      const lz = -Math.sin(ang) * dist;
      const leafAng = ang + (j % 2 === 0 ? 0.85 : -0.85);
      pushBotanicalPetal(
        b,
        lx,
        0.48 + j * 0.1,
        lz,
        0.1,
        1.75,
        1.05,
        leafAng,
        0.08,
        leafPal[(i + j) % 3],
        leafPal[3],
        'pointed',
        0.16,
        j === 0 && i < 4
      );
    }
  }

  // Central mossy runner cushion tying all branches together
  b.push({
    x0: -2.2,
    y0: 0,
    z0: -2.2,
    x1: 2.2,
    y1: 0.85,
    z1: 2.2,
    color: '#438922',
    palette: leafPal,
    subdivide: true,
    sway: 0.1,
    lod1: true,
  });

  if (flowerKind === 'berries') {
    const berrySpots: Array<[number, number, number]> = [
      [-2.8, 0.95, -1.6], [2.4, 0.95, 1.8], [-0.4, 1.05, -3.4], [0.8, 1.05, 0.2],
      [-3.6, 0.75, 2.2], [3.5, 0.75, -2.0], [-1.4, 0.95, 3.2], [2.6, 0.75, -3.6],
      [-4.4, 0.65, -0.4],
    ];
    for (let i = 0; i < berrySpots.length; i++) {
      const [bx, by, bz] = berrySpots[i];
      b.push(
        { x0: bx - 0.18, y0: 0.3, z0: bz - 0.18, x1: bx + 0.18, y1: by + 0.2, z1: bz + 0.18, color: '#2F6816', sway: 0.15, lod1: false },
        { x0: bx - 0.55, y0: by, z0: bz - 0.55, x1: bx + 0.55, y1: by + 0.95, z1: bz + 0.55, color: '#CF1B1B', sway: 0.22, omitBottom: false, lod1: i < 4 },
        { x0: bx - 0.28, y0: by + 0.95, z0: bz - 0.28, x1: bx + 0.28, y1: by + 1.25, z1: bz + 0.28, color: '#FF5B4D', sway: 0.22, omitBottom: false, lod1: false }
      );
    }
    return b;
  }

  const blossoms: Array<[number, number, number, number]> = [
    [-2.5, 1.35, -1.2, 1.35],
    [2.1, 1.35, 1.6, 1.4],
    [-0.3, 1.35, -3.3, 1.2],
    [1.4, 1.25, -2.1, 1.15],
    [-2.1, 1.25, 2.6, 1.25],
  ];
  for (let i = 0; i < blossoms.length; i++) {
    const [fx, fy, fz, rad] = blossoms[i];
    // Green stem connecting runner cleanly up to flower calyx
    b.push({ x0: fx - 0.22, y0: 0.35, z0: fz - 0.22, x1: fx + 0.22, y1: fy + 0.08, z1: fz + 0.22, color: '#2F6816', sway: 0.2, lod1: false });
    if (flowerKind === 'yellow') {
      pushVoxelCrossBlossom(b, fx, fy, fz, rad, '#F5D22E', '#FFF078', '#B86612', 0.25, 'notched', 8);
    } else if (flowerKind === 'white') {
      pushVoxelCrossBlossom(b, fx, fy, fz, rad, '#FFFFFF', '#EDF2E6', '#F2C938', 0.25, 'notched', 8);
    } else {
      pushVoxelCrossBlossom(b, fx, fy, fz, rad, '#3B82F6', '#7CC2FF', '#FFE678', 0.25, 'notched', 8);
    }
  }
  return b;
}

export const SPECIAL_ASSETS: EnvironmentAssetBlueprint[] = [
  // ============================================================
  // B9: BIOLUMINESCENT & FANTASY FLORA
  // ============================================================
  {
    id: 'biolum_moss_cube',
    name: 'Bloco de Musgo Luminescente',
    category: 'Special',
    subcategory: 'Bioluminescent',
    materialChannel: 'emissive',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 0.48,
    biomes: ['swamp', 'tropical_rainforest'],
    buildBoxes: () => [
      // Dark ocean-teal mossy core block with subdivided texel bricks
      { x0: -5.2, y0: 0, z0: -5.2, x1: 5.2, y1: 6.0, z1: 5.2, color: '#174B4A', palette: ['#123D3D', '#174B4A', '#1F635F'], subdivide: true, emissive: 0.18, lod1: true },
      // Glowing cyan-turquoise cap blanket overhanging all edges
      { x0: -5.6, y0: 5.5, z0: -5.6, x1: 5.6, y1: 7.5, z1: 5.6, color: '#28C9BA', palette: ['#1FB0A4', '#28C9BA', '#54F2E3'], subdivide: true, emissive: 0.72, lod1: true },
      { x0: -3.6, y0: 7.5, z0: -3.6, x1: 3.6, y1: 8.3, z1: 3.6, color: '#6BFBF0', emissive: 1.05, lod1: false },
      // Stepped bioluminescent hanging moss tabs on all 4 vertical walls
      { x0: -4.4, y0: 2.2, z0: 5.0, x1: -2.0, y1: 5.5, z1: 5.7, color: '#3CE8D9', emissive: 1.15, lod1: false },
      { x0: 1.2, y0: 3.1, z0: 5.0, x1: 3.8, y1: 5.5, z1: 5.7, color: '#5AF7E9', emissive: 1.25, lod1: false },
      { x0: -3.8, y0: 2.8, z0: -5.7, x1: -1.2, y1: 5.5, z1: -5.0, color: '#3CE8D9', emissive: 1.15, lod1: false },
      { x0: 1.6, y0: 1.9, z0: -5.7, x1: 4.1, y1: 5.5, z1: -5.0, color: '#28C9BA', emissive: 0.95, lod1: false },
      { x0: 5.0, y0: 2.5, z0: -3.4, x1: 5.7, y1: 5.5, z1: -0.8, color: '#4FF2E3', emissive: 1.2, lod1: false },
      { x0: -5.7, y0: 2.9, z0: 0.6, x1: -5.0, y1: 5.5, z1: 3.4, color: '#4FF2E3', emissive: 1.2, lod1: false },
    ],
  },
  {
    id: 'biolum_cyan_crystal_block',
    name: 'Bloco de Cristais Ciano Bioluminescentes',
    category: 'Special',
    subcategory: 'Bioluminescent',
    materialChannel: 'emissive',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 0.48,
    biomes: ['swamp', 'tropical_rainforest', 'tundra'],
    buildBoxes: () => [
      // Dark mineral slate rock pedestal with cyan moss pockets
      { x0: -5.6, y0: 0, z0: -5.6, x1: 5.6, y1: 3.0, z1: 5.6, color: '#243542', palette: ['#1D2B36', '#243542', '#314959'], subdivide: true, emissive: 0, lod1: true },
      { x0: -4.4, y0: 3.0, z0: -4.4, x1: 4.4, y1: 4.2, z1: 4.4, color: '#2B4A59', palette: ['#26404D', '#325E6E'], subdivide: true, emissive: 0.12, lod1: true },
      // Central tall faceted glowing cyan crystal prism + stepped tip
      { x0: -1.8, y0: 4.0, z0: -1.8, x1: 1.6, y1: 11.4, z1: 1.6, color: '#27D7F5', palette: ['#1BBDE0', '#27D7F5', '#58ECFF'], subdivide: true, grainAxis: 'y', emissive: 1.25, lod1: true },
      { x0: -1.1, y0: 11.4, z0: -1.1, x1: 0.9, y1: 14.0, z1: 0.9, color: '#9CF8FF', emissive: 1.5, lod1: true },
      // Flanking secondary & tertiary glowing spires
      { x0: -4.4, y0: 3.8, z0: 0.2, x1: -2.0, y1: 9.2, z1: 2.6, color: '#4BE8FF', emissive: 1.3, lod1: true },
      { x0: -3.8, y0: 9.2, z0: 0.8, x1: -2.6, y1: 10.8, z1: 2.0, color: '#B5FAFF', emissive: 1.5, lod1: false },
      { x0: 1.9, y0: 3.8, z0: -3.6, x1: 4.3, y1: 9.6, z1: -1.2, color: '#1FC4EB', emissive: 1.28, lod1: true },
      { x0: 2.5, y0: 9.6, z0: -3.0, x1: 3.7, y1: 11.2, z1: -1.8, color: '#8CF4FF', emissive: 1.48, lod1: false },
      { x0: 1.4, y0: 3.8, z0: 1.6, x1: 3.5, y1: 7.4, z1: 3.7, color: '#61EEFF', emissive: 1.32, lod1: false },
      { x0: -3.2, y0: 3.6, z0: -4.2, x1: -1.4, y1: 7.0, z1: -2.4, color: '#37DCF5', emissive: 1.22, lod1: false },
    ],
  },
  {
    id: 'biolum_mushroom_blue',
    name: 'Cogumelos Azuis Bioluminescentes',
    category: 'Special',
    subcategory: 'Bioluminescent',
    materialChannel: 'emissive',
    castShadow: true,
    flatFootprintRadius: 0.42,
    biomes: ['swamp', 'tropical_rainforest', 'temperate_forest'],
    buildBoxes: () => [
      // Dark turf base + 3 glowing blue mushrooms (tall central + 2 side caps)
      { x0: -4.2, y0: 0, z0: -3.8, x1: 4.4, y1: 0.8, z1: 4.0, color: '#1E463F', palette: ['#173631', '#1E463F', '#295E55'], subdivide: true, emissive: 0.1, lod1: false },
      // Central tall mushroom stem & stepped skirt
      { x0: -1.0, y0: 0.8, z0: -1.0, x1: 1.0, y1: 6.2, z1: 1.0, color: '#586284', palette: ['#4A5373', '#586284', '#727CA3'], subdivide: true, grainAxis: 'y', emissive: 0.08, lod1: true },
      // Bright glowing gill ring under cap
      { x0: -3.3, y0: 5.8, z0: -3.3, x1: 3.3, y1: 6.6, z1: 3.3, color: '#78E2FF', emissive: 1.2, lod1: false },
      // 3-tier rounded cobalt-electric cap
      { x0: -4.3, y0: 6.4, z0: -4.3, x1: 4.3, y1: 8.6, z1: 4.3, color: '#1C84FF', palette: ['#166EE0', '#1C84FF', '#35A3FF'], subdivide: true, emissive: 1.25, lod1: true },
      { x0: -3.2, y0: 8.6, z0: -3.2, x1: 3.2, y1: 10.1, z1: 3.2, color: '#40B5FF', emissive: 1.38, lod1: true },
      { x0: -1.9, y0: 10.1, z0: -1.9, x1: 1.9, y1: 11.0, z1: 1.9, color: '#8BE4FF', emissive: 1.5, lod1: false },
      // Bright cyan bioluminescent spots
      { x0: -3.8, y0: 8.4, z0: 1.4, x1: -2.4, y1: 9.2, z1: 2.8, color: '#C2F7FF', emissive: 1.55, lod1: false },
      { x0: 1.8, y0: 8.5, z0: -2.4, x1: 3.2, y1: 9.3, z1: -1.0, color: '#C2F7FF', emissive: 1.55, lod1: false },
      // Companion right mushroom
      { x0: 2.2, y0: 0.8, z0: 1.2, x1: 3.5, y1: 4.0, z1: 2.5, color: '#586284', emissive: 0.08, lod1: false },
      { x0: 1.0, y0: 3.8, z0: 0.0, x1: 4.7, y1: 5.5, z1: 3.7, color: '#299AFF', emissive: 1.28, lod1: false },
      { x0: 1.8, y0: 5.5, z0: 0.8, x1: 3.9, y1: 6.4, z1: 2.9, color: '#6CD4FF', emissive: 1.42, lod1: false },
      // Companion left mini mushroom
      { x0: -3.4, y0: 0.8, z0: -2.5, x1: -2.4, y1: 3.0, z1: -1.5, color: '#586284', emissive: 0.08, lod1: false },
      { x0: -4.4, y0: 2.9, z0: -3.5, x1: -1.4, y1: 4.3, z1: -0.5, color: '#2E9FFF', emissive: 1.3, lod1: false },
    ],
  },
  {
    id: 'biolum_mushroom_purple',
    name: 'Cogumelos Roxos Bioluminescentes',
    category: 'Special',
    subcategory: 'Bioluminescent',
    materialChannel: 'emissive',
    castShadow: true,
    flatFootprintRadius: 0.42,
    biomes: ['swamp', 'tropical_rainforest'],
    buildBoxes: () => [
      { x0: -4.2, y0: 0, z0: -3.8, x1: 4.4, y1: 0.8, z1: 4.0, color: '#2D203B', palette: ['#23182E', '#2D203B', '#3E2B52'], subdivide: true, emissive: 0.08, lod1: false },
      { x0: -1.0, y0: 0.8, z0: -1.0, x1: 1.0, y1: 6.2, z1: 1.0, color: '#6A5B7E', palette: ['#5A4D6D', '#6A5B7E', '#85749E'], subdivide: true, grainAxis: 'y', emissive: 0.06, lod1: true },
      { x0: -3.3, y0: 5.8, z0: -3.3, x1: 3.3, y1: 6.6, z1: 3.3, color: '#E29BFF', emissive: 1.18, lod1: false },
      { x0: -4.3, y0: 6.4, z0: -4.3, x1: 4.3, y1: 8.6, z1: 4.3, color: '#8D2EF2', palette: ['#7B22D9', '#8D2EF2', '#AD4EFF'], subdivide: true, emissive: 1.25, lod1: true },
      { x0: -3.2, y0: 8.6, z0: -3.2, x1: 3.2, y1: 10.1, z1: 3.2, color: '#B761FF', emissive: 1.38, lod1: true },
      { x0: -1.9, y0: 10.1, z0: -1.9, x1: 1.9, y1: 11.0, z1: 1.9, color: '#E3AEFF', emissive: 1.48, lod1: false },
      { x0: -3.6, y0: 8.4, z0: -2.4, x1: -2.2, y1: 9.2, z1: -1.0, color: '#F7D4FF', emissive: 1.55, lod1: false },
      { x0: 1.6, y0: 8.5, z0: 1.2, x1: 3.0, y1: 9.3, z1: 2.6, color: '#F7D4FF', emissive: 1.55, lod1: false },
      // Companion left mushroom
      { x0: -4.2, y0: 0.8, z0: 1.3, x1: -2.9, y1: 3.8, z1: 2.6, color: '#6A5B7E', emissive: 0.06, lod1: false },
      { x0: -5.4, y0: 3.6, z0: 0.1, x1: -1.7, y1: 5.3, z1: 3.8, color: '#A542FF', emissive: 1.28, lod1: false },
      { x0: -4.5, y0: 5.3, z0: 1.0, x1: -2.6, y1: 6.1, z1: 2.9, color: '#D88CFF', emissive: 1.42, lod1: false },
      // Companion right mini mushroom
      { x0: 2.2, y0: 0.8, z0: -2.3, x1: 3.2, y1: 2.9, z1: -1.3, color: '#6A5B7E', emissive: 0.06, lod1: false },
      { x0: 1.2, y0: 2.8, z0: -3.3, x1: 4.2, y1: 4.1, z1: -0.3, color: '#B44DFF', emissive: 1.3, lod1: false },
    ],
  },
  {
    id: 'biolum_spore_stalks_cyan',
    name: 'Hastes de Esporos Ciano Luminosos',
    category: 'Special',
    subcategory: 'Bioluminescent',
    materialChannel: 'emissive',
    castShadow: false,
    flatFootprintRadius: 0.38,
    biomes: ['swamp', 'tropical_rainforest'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        // Dark teal moss tuft bed
        { x0: -4.5, y0: 0, z0: -4.2, x1: 4.5, y1: 0.9, z1: 4.2, color: '#174E52', palette: ['#123D40', '#174E52', '#226C70'], subdivide: true, emissive: 0.12, lod1: false },
      ];
      const stalks: Array<[number, number, number, number]> = [
        [-2.8, -2.0, 8.2, 0.8],
        [1.8, -0.8, 12.0, 1.0],
        [-0.4, 2.2, 6.8, 0.75],
        [-1.0, -0.4, 10.2, 0.9],
        [2.8, 2.0, 7.6, 0.8],
        [0.4, -3.0, 9.0, 0.85],
        [-3.2, 1.8, 5.8, 0.7],
      ];
      for (let i = 0; i < stalks.length; i++) {
        const [sx, sz, h, capR] = stalks[i];
        const w = 0.44;
        b.push(
          { x0: sx - w, y0: 0.8, z0: sz - w, x1: sx + w, y1: h, z1: sz + w, color: '#1D747A', emissive: 0.25, sway: 0.75, lod1: i < 3 },
          // Glowing faceted cyan lantern bud + bright core tip
          { x0: sx - capR, y0: h, z0: sz - capR, x1: sx + capR, y1: h + 1.8, z1: sz + capR, color: '#3BEBFF', emissive: 1.42, sway: 0.9, lod1: i < 3 },
          { x0: sx - capR * 0.6, y0: h + 1.8, z0: sz - capR * 0.6, x1: sx + capR * 0.6, y1: h + 2.5, z1: sz + capR * 0.6, color: '#C2FCFF', emissive: 1.6, sway: 0.95, lod1: false }
        );
      }
      return b;
    },
  },

  // ============================================================
  // B12: CREEPING GROUND VINES
  // ============================================================
  {
    id: 'creeper_yellow_vine',
    name: 'Rasteira com Flores Amarelas',
    category: 'Special',
    subcategory: 'Creeping',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.48,
    biomes: ['temperate_forest', 'temperate_prairie', 'tropical_rainforest'],
    buildBoxes: () => buildCreepingVineMat(1, 'yellow'),
  },
  {
    id: 'creeper_white_vine',
    name: 'Rasteira com Flores Brancas',
    category: 'Special',
    subcategory: 'Creeping',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.48,
    biomes: ['temperate_forest', 'temperate_prairie', 'taiga'],
    buildBoxes: () => buildCreepingVineMat(2, 'white'),
  },
  {
    id: 'creeper_blue_vine',
    name: 'Rasteira com Flores Azuis',
    category: 'Special',
    subcategory: 'Creeping',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.48,
    biomes: ['temperate_forest', 'temperate_prairie', 'swamp'],
    buildBoxes: () => buildCreepingVineMat(3, 'blue'),
  },
  {
    id: 'creeper_red_berry_mat',
    name: 'Rasteira de Bagas Vermelhas',
    category: 'Special',
    subcategory: 'Creeping',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.48,
    biomes: ['temperate_forest', 'taiga'],
    buildBoxes: () => buildCreepingVineMat(4, 'berries'),
  },
];
