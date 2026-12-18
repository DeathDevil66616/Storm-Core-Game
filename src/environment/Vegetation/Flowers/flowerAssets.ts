import {
  pushBotanicalPetal,
  pushVerticalRadialPetal,
  pushVoxelCrossBlossom,
  vHash,
  type PetalContourStyle,
} from '../../core/VoxelBuilder';
import type { EnvironmentAssetBlueprint, VoxelBoxSpec } from '../../core/types';

const STEM_DARK = '#2B6215';
const STEM_MID = '#4A9623';
const LEAF_LIGHT = '#6EC233';

/**
 * Connected basal leaf tuft: every thin leaf arches directly out of the central root crown (0, 0, 0).
 */
function addBasalLeafTuft(boxes: VoxelBoxSpec[], spread: number = 3.2): void {
  const leafCount = 6;
  for (let i = 0; i < leafCount; i++) {
    const ang = (i / leafCount) * Math.PI * 2 + 0.25;
    pushBotanicalPetal(
      boxes,
      0,
      0.35 + (i % 2) * 0.25,
      0,
      0.15,
      spread * (0.78 + (i % 2) * 0.2),
      1.15,
      ang,
      0.24 + (i % 2) * 0.14,
      i % 2 === 0 ? STEM_DARK : STEM_MID,
      LEAF_LIGHT,
      'pointed',
      0.35,
      i < 4
    );
  }
}

/**
 * Stemmed multi-flower plant: every stem grows from base (y=0) right into the green calyx & miolo,
 * and every petal radiates from inside the miolo with paper-thin contoured edges.
 */
function buildMultiCrossFlower(
  seed: number,
  petalColor: string,
  petalHighlight: string,
  centerColor: string,
  stems: number,
  minH: number,
  maxH: number,
  spread: number,
  style: PetalContourStyle = 'notched',
  petalCount: number = 8
): VoxelBoxSpec[] {
  const b: VoxelBoxSpec[] = [];
  addBasalLeafTuft(b, spread * 0.85);

  for (let i = 0; i < stems; i++) {
    const ang = (i / stems) * Math.PI * 2 + vHash(seed, i, 1) * 0.55;
    const rad = i === 0 ? 0.15 : spread * (0.38 + vHash(seed, i, 2) * 0.45);
    const sx = Math.cos(ang) * rad;
    const sz = Math.sin(ang) * rad;
    const h = minH + vHash(seed, i, 3) * (maxH - minH);

    // Stem connects continuously from ground/crown (y=0) right up into the calyx at y=h
    b.push(
      { x0: sx - 0.34, y0: 0, z0: sz - 0.34, x1: sx + 0.34, y1: h * 0.55, z1: sz + 0.34, color: STEM_DARK, sway: 0.65, lod1: true },
      { x0: sx - 0.28, y0: h * 0.55, z0: sz - 0.28, x1: sx + 0.28, y1: h + 0.1, z1: sz + 0.28, color: STEM_MID, sway: 0.9, lod1: true }
    );
    // Small stem leaf midway up the tall stalk, directly attached to the stem
    if (h >= 6.5) {
      pushBotanicalPetal(
        b,
        sx,
        h * 0.48,
        sz,
        0.1,
        1.55,
        0.78,
        ang + 0.9,
        0.35,
        STEM_MID,
        LEAF_LIGHT,
        'pointed',
        0.55,
        false
      );
    }
    pushVoxelCrossBlossom(b, sx, h, sz, 1.55, petalColor, petalHighlight, centerColor, 0.95, style, petalCount);
  }
  return b;
}

/**
 * Connected flowering spires (Lavender / Pink & Violet Spires):
 * Full continuous central stem all the way to the crown tip, with short pedicels & thin floret blossoms
 * attached directly along each stem node.
 */
function buildMultiSpireFlower(
  seed: number,
  spikeColors: [string, string, string],
  stems: number,
  minH: number,
  maxH: number,
  spread: number
): VoxelBoxSpec[] {
  const b: VoxelBoxSpec[] = [];
  addBasalLeafTuft(b, spread * 0.9);
  for (let i = 0; i < stems; i++) {
    const ang = (i / stems) * Math.PI * 2 + vHash(seed, i, 1) * 0.5;
    const rad = i === 0 ? 0.2 : spread * (0.35 + vHash(seed, i, 2) * 0.45);
    const sx = Math.cos(ang) * rad;
    const sz = Math.sin(ang) * rad;
    const h = minH + vHash(seed, i, 3) * (maxH - minH);
    const flowerStart = h * 0.42;

    // Continuous stem all the way up through every blossom tier to the top terminal bud
    b.push(
      { x0: sx - 0.34, y0: 0, z0: sz - 0.34, x1: sx + 0.34, y1: flowerStart, z1: sz + 0.34, color: STEM_DARK, sway: 0.65, lod1: true },
      { x0: sx - 0.28, y0: flowerStart, z0: sz - 0.28, x1: sx + 0.28, y1: h - 0.3, z1: sz + 0.28, color: STEM_MID, sway: 0.9, lod1: true }
    );

    const tiers = 5;
    for (let t = 0; t < tiers; t++) {
      const ty = flowerStart + t * ((h - 0.9 - flowerStart) / Math.max(1, tiers - 1));
      const scale = 1.0 - t * 0.11;
      const col = spikeColors[t % spikeColors.length];
      const hi = spikeColors[Math.min(2, (t % spikeColors.length) + 1)];

      // Tiny green calyx node directly on stem
      b.push({
        x0: sx - 0.42 * scale,
        y0: ty - 0.22,
        z0: sz - 0.42 * scale,
        x1: sx + 0.42 * scale,
        y1: ty + 0.25,
        z1: sz + 0.42 * scale,
        color: STEM_DARK,
        sway: 0.9,
        omitBottom: false,
        lod1: t % 2 === 0,
      });

      // 4 thin cupped floret petals anchored straight into the stem node
      for (let p = 0; p < 4; p++) {
        const pAng = (p / 4) * Math.PI * 2 + t * 0.78;
        pushBotanicalPetal(
          b,
          sx,
          ty + 0.08,
          sz,
          0.18 * scale,
          1.05 * scale,
          0.72 * scale,
          pAng,
          0.32,
          col,
          hi,
          'notched',
          0.95,
          t % 2 === 0 && p < 2
        );
      }
    }

    // Connected crown floret atop the stem tip
    pushVoxelCrossBlossom(b, sx, h - 0.2, sz, 0.85, spikeColors[1], spikeColors[2], '#F7DE6A', 0.98, 'pointed', 6);
  }
  return b;
}

export const FLOWER_ASSETS: EnvironmentAssetBlueprint[] = [
  // Row 2 Collection A
  {
    id: 'flower_daisy_white',
    name: 'Margaridas Brancas',
    category: 'Vegetation',
    subcategory: 'Flowers',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.38,
    biomes: ['temperate_prairie', 'temperate_forest'],
    buildBoxes: () => buildMultiCrossFlower(11, '#FFFFFF', '#E6EEF5', '#F7C91E', 6, 4.8, 8.2, 3.3, 'notched', 8),
  },
  {
    id: 'flower_yellow_cluster',
    name: 'Flores Amarelas de Campo',
    category: 'Vegetation',
    subcategory: 'Flowers',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.38,
    biomes: ['temperate_prairie', 'temperate_forest', 'savanna'],
    buildBoxes: () => buildMultiCrossFlower(12, '#F7CE1E', '#FFE659', '#D67B0C', 6, 4.5, 7.8, 3.2, 'notched', 8),
  },
  {
    id: 'flower_red_poppy',
    name: 'Papoulas Vermelhas',
    category: 'Vegetation',
    subcategory: 'Flowers',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.38,
    biomes: ['temperate_prairie', 'temperate_forest'],
    buildBoxes: () => buildMultiCrossFlower(13, '#DC2222', '#F54747', '#2B1310', 5, 5.2, 8.8, 3.0, 'notched', 6),
  },
  {
    id: 'flower_lavender_tall',
    name: 'Lavanda Roxa Alta',
    category: 'Vegetation',
    subcategory: 'Flowers',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.42,
    biomes: ['temperate_prairie', 'temperate_forest'],
    buildBoxes: () => buildMultiSpireFlower(14, ['#7939D6', '#9B56EE', '#BC80FF'], 6, 9.5, 15.2, 3.4),
  },
  {
    id: 'flower_pink_spire',
    name: 'Espiga Floral Rosa',
    category: 'Vegetation',
    subcategory: 'Flowers',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.4,
    biomes: ['temperate_prairie', 'temperate_forest'],
    buildBoxes: () => buildMultiSpireFlower(15, ['#DF5B93', '#F47FB1', '#FFB0D2'], 6, 7.8, 12.6, 3.2),
  },
  {
    id: 'flower_blue_cluster',
    name: 'Flores Azuis Campestres',
    category: 'Vegetation',
    subcategory: 'Flowers',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.38,
    biomes: ['temperate_prairie', 'temperate_forest', 'swamp'],
    buildBoxes: () => buildMultiCrossFlower(16, '#2F79ED', '#5CA5FF', '#F8DF52', 6, 4.6, 7.6, 3.2, 'notched', 8),
  },
  {
    id: 'flower_tall_white',
    name: 'Margaridas Altas de Pradaria',
    category: 'Vegetation',
    subcategory: 'Flowers',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.4,
    biomes: ['temperate_prairie', 'temperate_forest'],
    buildBoxes: () => buildMultiCrossFlower(17, '#FFFFFF', '#EDF2F7', '#F2C11A', 7, 7.2, 12.2, 3.5, 'notched', 8),
  },
  {
    id: 'flower_orange_cluster',
    name: 'Flores Laranjas Silvestres',
    category: 'Vegetation',
    subcategory: 'Flowers',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.38,
    biomes: ['temperate_prairie', 'savanna', 'tropical_rainforest'],
    buildBoxes: () => buildMultiCrossFlower(18, '#F26B18', '#FF9829', '#732908', 6, 5.2, 8.6, 3.2, 'pointed', 8),
  },
  {
    id: 'flower_purple_dense',
    name: 'Lavanda Violeta Densa',
    category: 'Vegetation',
    subcategory: 'Flowers',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.44,
    biomes: ['temperate_prairie', 'temperate_forest'],
    buildBoxes: () => buildMultiSpireFlower(19, ['#7033CC', '#9452EB', '#B87DFF'], 7, 9.0, 15.0, 3.6),
  },
  {
    id: 'flower_purple_wild',
    name: 'Espigas Violetas Silvestres',
    category: 'Vegetation',
    subcategory: 'Flowers',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.44,
    biomes: ['temperate_prairie', 'temperate_forest'],
    buildBoxes: () => buildMultiSpireFlower(20, ['#823EE0', '#A464F2', '#CA98FF'], 8, 8.5, 14.6, 3.8),
  },

  // B10: Special & Wild Flowers from Image B
  {
    id: 'flower_sunflower',
    name: 'Girassol Voxel',
    category: 'Special',
    subcategory: 'RareFlowers',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.42,
    biomes: ['temperate_prairie', 'savanna'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [
        // Sturdy stem reaching cleanly into calyx behind sunflower seed head
        { x0: -0.65, y0: 0, z0: -0.65, x1: 0.65, y1: 13.6, z1: 0.65, color: STEM_MID, sway: 0.55, lod1: true },
        // Green calyx disk backing the miolo
        { x0: -2.2, y0: 11.4, z0: -1.1, x1: 2.2, y1: 15.8, z1: -0.35, color: STEM_DARK, sway: 0.88, omitBottom: false, lod1: true },
        // Layered dark-brown seed disk (miolo) sitting inside calyx
        { x0: -2.0, y0: 11.6, z0: -0.35, x1: 2.0, y1: 15.6, z1: 0.55, color: '#543014', sway: 0.9, omitBottom: false, lod1: true },
        { x0: -1.35, y0: 12.25, z0: 0.55, x1: 1.35, y1: 14.95, z1: 0.92, color: '#75461F', sway: 0.9, omitBottom: false, lod1: false },
      ];
      // Two thin contoured leaves connected directly into the stalk
      pushBotanicalPetal(b, 0, 4.8, 0, 0.3, 3.2, 1.85, Math.PI, 0.25, STEM_MID, LEAF_LIGHT, 'pointed', 0.55, true);
      pushBotanicalPetal(b, 0, 7.2, 0, 0.3, 3.2, 1.85, 0, 0.28, STEM_MID, LEAF_LIGHT, 'pointed', 0.65, true);

      // 16 thin contoured golden petals radiating cleanly from INSIDE the seed disk rim
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const isAlt = i % 2 === 1;
        pushVerticalRadialPetal(
          b,
          0,
          13.6,
          isAlt ? 0.12 : 0.25,
          1.55,
          isAlt ? 2.2 : 2.5,
          0.95,
          ang,
          isAlt ? 0.16 : 0.08,
          isAlt ? '#FFC410' : '#FFD624',
          '#FFEB5C',
          0.95,
          i % 2 === 0
        );
      }
      return b;
    },
  },
  {
    id: 'flower_yellow_bell',
    name: 'Campânula Amarela Pendente',
    category: 'Special',
    subcategory: 'RareFlowers',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.38,
    biomes: ['temperate_forest', 'temperate_prairie'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [];
      addBasalLeafTuft(b, 2.8);
      // Arching stepped green stem
      b.push(
        { x0: -1.1, y0: 0, z0: -0.35, x1: -0.4, y1: 9.2, z1: 0.35, color: STEM_DARK, sway: 0.7, lod1: true },
        { x0: -1.1, y0: 9.0, z0: -0.32, x1: 1.5, y1: 11.4, z1: 0.32, color: STEM_MID, sway: 0.85, lod1: true },
        { x0: 1.2, y0: 10.6, z0: -0.30, x1: 3.7, y1: 11.3, z1: 0.30, color: LEAF_LIGHT, sway: 0.95, lod1: true }
      );
      // 3 hanging bell blossoms connected cleanly via green pedicels to the arch
      const bells: Array<[number, number, number, number]> = [
        [0.3, 8.6, 0, 10.8],
        [2.0, 9.0, 0, 11.0],
        [3.4, 8.4, 0, 10.9],
      ];
      for (const [bx, by, bz, stemAttachY] of bells) {
        // Pedicel connecting main arch directly into bell calyx
        b.push(
          { x0: bx - 0.22, y0: by + 1.4, z0: bz - 0.22, x1: bx + 0.22, y1: stemAttachY, z1: bz + 0.22, color: STEM_MID, sway: 0.95, omitBottom: false, lod1: true },
          // Green bell calyx cap
          { x0: bx - 0.55, y0: by + 1.1, z0: bz - 0.55, x1: bx + 0.55, y1: by + 1.55, z1: bz + 0.55, color: STEM_DARK, sway: 0.98, omitBottom: false, lod1: true },
          // Hanging golden miolo/stamen inside bell
          { x0: bx - 0.28, y0: by - 0.1, z0: bz - 0.28, x1: bx + 0.28, y1: by + 1.15, z1: bz + 0.28, color: '#E8A814', sway: 1.0, omitBottom: false, lod1: false }
        );
        // 4 thin downward-cupped pointed bell petals connected straight to the calyx
        for (let p = 0; p < 4; p++) {
          pushBotanicalPetal(
            b,
            bx,
            by + 1.2,
            bz,
            0.25,
            1.75,
            1.15,
            (p / 4) * Math.PI * 2 + 0.4,
            -0.95,
            '#F5DF62',
            '#FFF5A8',
            'pointed',
            1.02,
            p < 2
          );
        }
      }
      return b;
    },
  },
  {
    id: 'flower_cobalt_wild',
    name: 'Flor Cobalto Silvestre',
    category: 'Special',
    subcategory: 'RareFlowers',
    materialChannel: 'foliage_matte',
    castShadow: false,
    flatFootprintRadius: 0.38,
    biomes: ['temperate_prairie', 'temperate_forest', 'taiga'],
    buildBoxes: () => buildMultiCrossFlower(21, '#2B6CEB', '#5496FF', '#F2D43B', 6, 5.5, 9.2, 3.2, 'notched', 8),
  },
  {
    id: 'flower_exotic_dark_purple',
    name: 'Orquídea Exótica Roxo-Escura',
    category: 'Special',
    subcategory: 'RareFlowers',
    materialChannel: 'foliage_matte',
    castShadow: true,
    flatFootprintRadius: 0.4,
    biomes: ['tropical_rainforest', 'swamp'],
    buildBoxes: () => {
      const b: VoxelBoxSpec[] = [];
      addBasalLeafTuft(b, 3.0);
      // Stem connected cleanly into orchid ovary/calyx & golden central column (miolo)
      b.push(
        { x0: -0.45, y0: 0, z0: -0.45, x1: 0.45, y1: 11.4, z1: 0.45, color: STEM_DARK, sway: 0.65, lod1: true },
        { x0: -0.75, y0: 10.6, z0: -0.8, x1: 0.75, y1: 12.0, z1: 0.1, color: STEM_MID, sway: 0.9, omitBottom: false, lod1: true },
        // Central orchid column (miolo)
        { x0: -0.65, y0: 10.7, z0: 0.05, x1: 0.65, y1: 11.9, z1: 1.05, color: '#FFE066', sway: 0.95, omitBottom: false, lod1: true }
      );
      // 5 thin vertical contoured orchid petals connected directly to the miolo
      const orchidAngs: Array<[number, string, string, number, number]> = [
        [Math.PI * 0.5, '#7E28B5', '#A74AE3', 2.8, 1.5],     // Dorsal tall sepal
        [Math.PI * 0.15, '#5A1B82', '#8A33C4', 2.9, 1.85],   // Right broad wing
        [Math.PI * 0.85, '#5A1B82', '#8A33C4', 2.9, 1.85],   // Left broad wing
        [-Math.PI * 0.28, '#6D229E', '#9C42D4', 2.4, 1.45],  // Lower right petal
        [-Math.PI * 0.72, '#6D229E', '#9C42D4', 2.4, 1.45],  // Lower left petal
      ];
      for (let i = 0; i < orchidAngs.length; i++) {
        const [ang, col, hi, len, wid] = orchidAngs[i];
        pushVerticalRadialPetal(b, 0, 11.3, 0.35, 0.35, len, wid, ang, 0.22, col, hi, 0.96, i < 3);
      }
      // Lip labellum flaring gently forward from miolo base
      pushBotanicalPetal(b, 0, 10.75, 0.45, 0.25, 1.85, 1.5, -Math.PI * 0.5, -0.38, '#9A38D9', '#CC73FF', 'notched', 0.96, true);
      return b;
    },
  },
];
