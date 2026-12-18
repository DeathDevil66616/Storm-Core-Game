import { pushBotanicalPetal, pushVoxelCrossBlossom, vHash } from '../../core/VoxelBuilder';
import type { EnvironmentAssetBlueprint, VoxelBoxSpec } from '../../core/types';

function addCloverPlant(
  boxes: VoxelBoxSpec[],
  cx: number,
  cz: number,
  yTop: number,
  spread: number,
  cols: [string, string, string]
): void {
  // Slender petiole stem connecting ground cleanly into the clover leaf cluster
  boxes.push({
    x0: cx - 0.24,
    y0: 0,
    z0: cz - 0.24,
    x1: cx + 0.24,
    y1: yTop + 0.1,
    z1: cz + 0.24,
    color: cols[0],
    sway: 0.25,
    lod1: false,
  });
  // Small central leaf junction node
  boxes.push({
    x0: cx - 0.26,
    y0: yTop - 0.12,
    z0: cz - 0.26,
    x1: cx + 0.26,
    y1: yTop + 0.12,
    z1: cz + 0.26,
    color: cols[0],
    sway: 0.3,
    omitBottom: false,
    lod1: false,
  });

  // 4 thin heart-notched clover leaflets attached directly into the petiole junction
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + 0.35;
    pushBotanicalPetal(
      boxes,
      cx,
      yTop,
      cz,
      0.08,
      spread * 1.15,
      spread * 0.95,
      ang,
      0.08 + (i % 2) * 0.08,
      i % 2 === 0 ? cols[1] : cols[2],
      cols[2],
      'notched',
      0.35,
      i < 2
    );
  }
}

export const CLOVER_ASSETS: EnvironmentAssetBlueprint[] = [
  {
    id: 'clover_small',
    name: 'Trevo Pequeno',
    category: 'Vegetation',
    subcategory: 'Clover',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.35,
    biomes: ['temperate_forest', 'temperate_prairie', 'taiga'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [];
      const cols: [string, string, string] = ['#336F17', '#53A626', '#79CE3A'];
      addCloverPlant(b, -1.6, -1.0, 1.3, 0.9, cols);
      addCloverPlant(b, 1.5, 0.8, 1.6, 0.95, cols);
      addCloverPlant(b, -0.2, 2.0, 1.1, 0.85, cols);
      return b;
    },
  },
  {
    id: 'clover_medium',
    name: 'Trevo de Pradaria',
    category: 'Vegetation',
    subcategory: 'Clover',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.42,
    biomes: ['temperate_forest', 'temperate_prairie', 'taiga'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [];
      const cols: [string, string, string] = ['#2C6513', '#4B9B21', '#70C435'];
      for (let i = 0; i < 7; i++) {
        const px = -3.4 + vHash(i, 1, 77) * 6.8;
        const pz = -3.4 + vHash(i, 2, 77) * 6.8;
        addCloverPlant(b, px, pz, 1.2 + (i % 3) * 0.7, 1.0, cols);
      }
      return b;
    },
  },
  {
    id: 'clover_dense_carpet',
    name: 'Tapete Denso de Trevos',
    category: 'Vegetation',
    subcategory: 'Clover',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.48,
    biomes: ['temperate_forest', 'temperate_prairie', 'tropical_rainforest'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [];
      const cols: [string, string, string] = ['#2F6B15', '#52A525', '#7CD33D'];
      for (let i = 0; i < 10; i++) {
        const px = -4.2 + vHash(i, 1, 88) * 8.4;
        const pz = -4.2 + vHash(i, 2, 88) * 8.4;
        addCloverPlant(b, px, pz, 1.1 + (i % 3) * 0.8, 1.05, cols);
      }
      return b;
    },
  },
  {
    id: 'clover_white_bloom',
    name: 'Trevos com Flores Brancas',
    category: 'Vegetation',
    subcategory: 'Clover',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.45,
    biomes: ['temperate_prairie', 'temperate_forest'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [];
      const cols: [string, string, string] = ['#336F17', '#53A626', '#79CE3A'];
      for (let i = 0; i < 9; i++) {
        const px = -4.0 + vHash(i, 1, 99) * 8.0;
        const pz = -4.0 + vHash(i, 2, 99) * 8.0;
        const yTop = 1.2 + (i % 3) * 0.7;
        addCloverPlant(b, px, pz, yTop, 1.0, cols);
        if (i < 4) {
          const bloomY = yTop + 1.25;
          b.push({
            x0: px - 0.2,
            y0: yTop,
            z0: pz - 0.2,
            x1: px + 0.2,
            y1: bloomY + 0.08,
            z1: pz + 0.2,
            color: cols[0],
            sway: 0.4,
            lod1: false,
          });
          pushVoxelCrossBlossom(b, px, bloomY, pz, 0.88, '#FFFFFF', '#EDF2F7', '#F5DA4B', 0.45, 'notched', 6);
        }
      }
      return b;
    },
  },
];
