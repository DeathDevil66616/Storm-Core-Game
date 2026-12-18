import { vHash } from '../../core/VoxelBuilder';
import type { EnvironmentAssetBlueprint, VoxelBoxSpec } from '../../core/types';

export const VINE_AND_MOSS_ASSETS: EnvironmentAssetBlueprint[] = [
  {
    id: 'moss_tile_flat',
    name: 'Tapete de Musgo Verde',
    category: 'Vegetation',
    subcategory: 'Vines',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.55,
    biomes: ['temperate_forest', 'swamp', 'taiga', 'tropical_rainforest'],
    buildBoxes: () => [
      {
        x0: -7.5,
        y0: 0,
        z0: -7.5,
        x1: 7.5,
        y1: 1.2,
        z1: 7.5,
        color: '#5C3C20',
        palette: ['#4B3018', '#5C3C20', '#6B4725'],
        subdivide: true,
        lod1: true,
      },
      {
        x0: -7.5,
        y0: 1.2,
        z0: -7.5,
        x1: 7.5,
        y1: 2.3,
        z1: 7.5,
        color: '#529C24',
        palette: ['#3C7A18', '#529C24', '#72C236', '#8BDB48'],
        subdivide: true,
        lod1: true,
      },
      { x0: -4.2, y0: 2.3, z0: -3.2, x1: 1.5, y1: 3.1, z1: 2.4, color: '#78CA3B', sway: 0.1, lod1: false },
      { x0: 1.8, y0: 2.3, z0: -5.4, x1: 5.5, y1: 3.0, z1: -1.4, color: '#61B02C', sway: 0.1, lod1: false },
    ],
  },
  {
    id: 'moss_block_overgrown',
    name: 'Bloco Cubo Coberto de Musgo',
    category: 'Vegetation',
    subcategory: 'Vines',
    materialChannel: 'foliage_matte',
    castShadow: true,
    solidCollider: true,
    flatFootprintRadius: 0.5,
    biomes: ['temperate_forest', 'swamp', 'tropical_rainforest', 'taiga'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        {
          x0: -5.2,
          y0: 0,
          z0: -5.2,
          x1: 5.2,
          y1: 6.4,
          z1: 5.2,
          color: '#4F341D',
          palette: ['#3E2714', '#4F341D', '#624225'],
          subdivide: true,
          lod1: true,
        },
        {
          x0: -5.6,
          y0: 5.8,
          z0: -5.6,
          x1: 5.6,
          y1: 8.2,
          z1: 5.6,
          color: '#58A328',
          palette: ['#41821B', '#58A328', '#77C93B', '#8FE04B'],
          subdivide: true,
          lod1: true,
        },
      ];
      // Hanging moss curtain strips along all 4 sides
      const drops: Array<[number, number, number, number]> = [
        [-4.5, -2.5, 5.4, 3.0], [-1.0, 1.2, 5.4, 2.2], [2.4, 4.4, 5.4, 3.4],
        [-4.0, -2.0, -5.8, 3.2], [1.5, 3.8, -5.8, 2.5],
      ];
      for (const [x0, x1, z, topY] of drops) {
        b.push({
          x0,
          y0: topY,
          z0: z,
          x1,
          y1: 5.8,
          z1: z + 0.55,
          color: '#498F21',
          sway: 0.25,
          lod1: false,
        });
      }
      return b;
    },
  },
  {
    id: 'ivy_bush_tile',
    name: 'Moita Compacta de Hera',
    category: 'Vegetation',
    subcategory: 'Vines',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.42,
    biomes: ['temperate_forest', 'tropical_rainforest', 'swamp'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        { x0: -3.2, y0: 0, z0: -3.2, x1: 3.2, y1: 4.5, z1: 3.2, color: '#2F6B16', palette: ['#265911', '#3B7D1B'], subdivide: true, sway: 0.3, lod1: true },
      ];
      const pal = ['#3E851B', '#5BB229', '#7FD63E'];
      for (let i = 0; i < 18; i++) {
        const ang = vHash(i, 1, 31) * Math.PI * 2;
        const r = 2.0 + vHash(i, 2, 31) * 2.5;
        const y = 1.0 + vHash(i, 3, 31) * 5.2;
        const cx = Math.cos(ang) * r;
        const cz = Math.sin(ang) * r;
        b.push({
          x0: cx - 1.1,
          y0: y,
          z0: cz - 1.1,
          x1: cx + 1.1,
          y1: y + 1.6,
          z1: cz + 1.1,
          color: pal[i % pal.length],
          sway: 0.4 + (y / 7.0) * 0.4,
          lod1: i < 6,
        });
      }
      return b;
    },
  },
  {
    id: 'vine_hanging_short',
    name: 'Cortina de Lianas Média',
    category: 'Vegetation',
    subcategory: 'Vines',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.35,
    biomes: ['tropical_rainforest', 'swamp'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        { x0: -6.0, y0: 11.2, z0: -1.4, x1: 6.0, y1: 13.4, z1: 1.4, color: '#39781A', palette: ['#2E6414', '#4B9623', '#6CC234'], subdivide: true, sway: 0.35, lod1: true },
      ];
      const strands = [-4.6, -2.2, 0.2, 2.6, 4.8];
      for (let i = 0; i < strands.length; i++) {
        const sx = strands[i];
        const segs = 4 + (i % 3);
        for (let s = 0; s < segs; s++) {
          const sy = 10.6 - s * 1.9;
          const sz = ((s + i) % 2 === 0 ? 0.5 : -0.5);
          b.push({
            x0: sx - 0.75,
            y0: Math.max(0.5, sy - 1.4),
            z0: sz - 0.65,
            x1: sx + 0.75,
            y1: sy,
            z1: sz + 0.65,
            color: s % 2 === 0 ? '#57A527' : '#7BD23F',
            sway: 0.65 + s * 0.1,
            lod1: s % 2 === 0,
          });
        }
      }
      return b;
    },
  },
  {
    id: 'vine_hanging_tall',
    name: 'Cortina Densa de Lianas',
    category: 'Vegetation',
    subcategory: 'Vines',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.4,
    biomes: ['tropical_rainforest', 'swamp'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        { x0: -7.0, y0: 14.0, z0: -2.0, x1: 7.0, y1: 16.5, z1: 2.0, color: '#387A19', palette: ['#2D6514', '#4E9E24', '#72C938'], subdivide: true, sway: 0.35, lod1: true },
      ];
      const strands = [-5.6, -3.5, -1.6, 0.4, 2.5, 4.6, 6.0];
      for (let i = 0; i < strands.length; i++) {
        const sx = strands[i];
        const segs = 5 + (i % 3);
        for (let s = 0; s < segs; s++) {
          const sy = 13.4 - s * 2.0;
          const sz = ((s * 3 + i) % 3 - 1) * 0.75;
          b.push({
            x0: sx - 0.8,
            y0: Math.max(0.3, sy - 1.6),
            z0: sz - 0.7,
            x1: sx + 0.8,
            y1: sy,
            z1: sz + 0.7,
            color: s % 3 === 0 ? '#3E841D' : s % 3 === 1 ? '#5CAD2A' : '#80D842',
            sway: 0.7 + s * 0.08,
            lod1: s % 2 === 0,
          });
        }
      }
      return b;
    },
  },
];
