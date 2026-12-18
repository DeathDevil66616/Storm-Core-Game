import { getBlock, getBlockId } from './BlockRegistry';
import type { BiomeState } from './biomes';
import { FastNoise2D } from './noise';
import {
  deriveCoordOffset,
  deriveSeed,
  deriveUnitFloat,
  getActiveDetailSeed,
  getActiveVegetationSeed,
  registerSeedChangeListener,
  seedMix01,
} from './seed';
import {
  getKingdomSpec,
  sampleDesertOasisInfluence,
  sampleValdemoraCenoteInfluence,
  sampleKingdomFieldAt,
  type KingdomFieldSample,
  type TreeSpeciesKey,
} from './OverworldKingdoms';

// Deterministic hash for surface/ground detail positions, driven by active detailSeed channel
export function coordHash(x: number, z: number, salt: number = 0): number {
  return seedMix01(x, z, salt, getActiveDetailSeed());
}

// Deterministic hash for tree cell occupancy, jittered tree offsets, and flora clustering, driven by active vegetationSeed channel
export function treeCellHash(x: number, z: number, salt: number = 0): number {
  return seedMix01(x, z, salt, getActiveVegetationSeed());
}

// Seeded 2D grove/clearing noise modulating HOW vegetation clusters spatially without changing species
const groveClusterNoise = new FastNoise2D(4401);
let groveOffset = { x: 0, z: 0 };
let seedCanopyStyleBias = 0.0; // [-1 .. +1] global tendency for taller/broader vs compact groves per seed
let seedHeightBias = 0; // -1 | 0 | +1

export interface TreeTemplate {
  voxels: TreeVoxel[];
  height: number;
}

export interface TreeVoxel {
  dx: number;
  dy: number;
  dz: number;
  block: string;
  blockId?: number;
}

interface TreeMorphologyStyle {
  seed: number;
  heightDelta: number; // -1, 0, or +1
  canopySpreadDelta: number; // 0 or 1
  crownBiasX: number; // -1, 0, or 1
  crownBiasZ: number; // -1, 0, or 1
  leafKeepBoost: number; // -0.14 .. +0.14
  droopExtra: number; // 0 or 1
}

const TREE_TEMPLATE_CACHE = new Map<string, TreeTemplate | null>();

function applyVegetationSeed(vegSeed: number): void {
  groveClusterNoise.reseed(deriveSeed(vegSeed, 33));
  groveOffset = deriveCoordOffset(vegSeed, 34, 40000);
  seedCanopyStyleBias = deriveUnitFloat(vegSeed, 35) * 2.0 - 1.0;
  const hRoll = deriveUnitFloat(vegSeed, 36);
  seedHeightBias = hRoll > 0.68 ? 1 : hRoll < 0.32 ? -1 : 0;
  TREE_TEMPLATE_CACHE.clear();
}

registerSeedChangeListener(() => {
  applyVegetationSeed(getActiveVegetationSeed());
});

applyVegetationSeed(getActiveVegetationSeed());

/**
 * Returns a smooth spatial clustering multiplier in [0.68 .. 1.32] driven by active vegetationSeed,
 * shifting where groves and open clearings form across seeds without altering regional tree species.
 */
export function sampleGroveDensityFactor(x: number, z: number): number {
  const n = groveClusterNoise.fbm(
    (x + groveOffset.x) * 0.011,
    (z + groveOffset.z) * 0.011,
    2,
    2.0,
    0.5
  );
  return Math.max(0.68, Math.min(1.32, 1.0 + n * 0.32));
}

function resolveTreeMorphologyStyle(
  worldX: number,
  worldZ: number,
  treeVariant: number
): { style: TreeMorphologyStyle; styleKey: number } {
  const vegSeed = getActiveVegetationSeed();
  const rH = seedMix01(worldX, worldZ, 811, vegSeed);
  const rSpread = seedMix01(worldX, worldZ, 822, vegSeed);
  const rTiltX = seedMix01(worldX, worldZ, 833, vegSeed);
  const rTiltZ = seedMix01(worldX, worldZ, 844, vegSeed);
  const rLeaf = seedMix01(worldX, worldZ, 855, vegSeed);

  let heightDelta = rH > 0.70 ? 1 : rH < 0.28 ? -1 : 0;
  if (heightDelta === 0 && seedHeightBias !== 0 && rH > 0.45) {
    heightDelta = seedHeightBias;
  }

  const canopySpreadDelta = rSpread + seedCanopyStyleBias * 0.22 > 0.68 ? 1 : 0;
  const crownBiasX = rTiltX > 0.78 ? 1 : rTiltX < 0.22 ? -1 : 0;
  const crownBiasZ = rTiltZ > 0.78 ? 1 : rTiltZ < 0.22 ? -1 : 0;
  const leafKeepBoost = (rLeaf - 0.5) * 0.26 + seedCanopyStyleBias * 0.05;
  const droopExtra = rSpread > 0.58 ? 1 : 0;

  const styleKey =
    ((heightDelta + 1) & 3) |
    ((canopySpreadDelta & 1) << 2) |
    (((crownBiasX + 1) & 3) << 3) |
    (((crownBiasZ + 1) & 3) << 5) |
    ((droopExtra & 1) << 7) |
    ((rLeaf > 0.5 ? 1 : 0) << 8);

  return {
    styleKey,
    style: {
      seed: ((vegSeed ^ (treeVariant * 131)) & 0x7fff) + 1,
      heightDelta,
      canopySpreadDelta,
      crownBiasX,
      crownBiasZ,
      leafKeepBoost,
      droopExtra,
    },
  };
}

function finalizeTreeTemplate(tpl: TreeTemplate | null): TreeTemplate | null {
  if (!tpl) return null;
  const voxels = tpl.voxels;
  for (let i = 0; i < voxels.length; i++) {
    const v = voxels[i];
    if (v.blockId === undefined) {
      v.blockId = getBlockId(v.block);
    }
  }
  return tpl;
}

// Clamp generated tree height strictly <= 16 so vy <= targetSurfY + 18 holds everywhere
function clampTreeHeight(h: number, minH: number = 3, maxH: number = 15): number {
  return Math.max(minH, Math.min(maxH, h));
}

// Generates an oak tree template (round leafy canopy)
function createOakTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(4 + Math.floor(treeCellHash(seed, 1) * 3) + style.heightDelta, 4, 7);

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:oak_log' });
  }

  for (let dy = height - 2; dy <= height + 1; dy++) {
    const isTop = dy >= height;
    const r = isTop ? 1 + (style.canopySpreadDelta > 0 && dy === height ? 1 : 0) : 2;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        const px = dx + (isTop ? style.crownBiasX : 0);
        const pz = dz + (isTop ? style.crownBiasZ : 0);
        if (px === 0 && pz === 0 && dy <= height) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r && treeCellHash(seed + dx, dy + dz) > 0.62 + style.leafKeepBoost) continue;
        voxels.push({ dx: px, dy, dz: pz, block: 'sc:oak_leaves' });
      }
    }
  }

  return { voxels, height };
}

// Generates a birch tree template (slender white trunk)
function createBirchTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(5 + Math.floor(treeCellHash(seed, 2) * 3) + style.heightDelta, 4, 8);

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:birch_log' });
  }

  for (let dy = height - 2; dy <= height + 1; dy++) {
    const r = dy === height + 1 ? 1 : 2;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0 && dy <= height) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r && (dx !== 0 || dz !== 0)) continue;
        voxels.push({ dx, dy, dz, block: 'sc:birch_leaves' });
      }
    }
  }

  return { voxels, height };
}

// Generates a spruce/taiga tree template (conical pine shape)
function createSpruceTree(style: TreeMorphologyStyle, isStunted: boolean = false): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const baseH = isStunted ? 3 + Math.floor(treeCellHash(seed, 3) * 2) : 6 + Math.floor(treeCellHash(seed, 3) * 4);
  const height = clampTreeHeight(baseH + style.heightDelta, 3, isStunted ? 5 : 11);

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:spruce_log' });
  }

  voxels.push({ dx: 0, dy: height + 1, dz: 0, block: 'sc:spruce_leaves' });

  for (let dy = 2; dy <= height; dy++) {
    const distFromTop = height - dy;
    let r = 1;
    if (distFromTop % 2 === 1 && !isStunted) r = 2 + (distFromTop >= 4 ? style.canopySpreadDelta : 0);
    if (distFromTop === 0) r = 1;

    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0 && dy <= height) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r && r > 1) continue;
        voxels.push({ dx, dy, dz, block: 'sc:spruce_leaves' });
      }
    }
  }

  return { voxels, height };
}

// Generates an acacia tree template (umbrella savanna canopy)
function createAcaciaTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(5 + Math.floor(treeCellHash(seed, 4) * 2) + style.heightDelta, 4, 7);

  const leanX = style.crownBiasX !== 0 ? style.crownBiasX : 1;
  const leanZ = style.crownBiasZ;
  for (let y = 1; y <= height; y++) {
    const ox = y > 2 ? leanX : 0;
    const oz = y > 3 ? leanZ : 0;
    voxels.push({ dx: ox, dy: y, dz: oz, block: 'sc:acacia_log' });
  }

  const topX = leanX;
  const topZ = height > 3 ? leanZ : 0;
  const topY = height;
  for (let dy = topY; dy <= topY + 1; dy++) {
    const r = dy === topY + 1 ? 2 : 3;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.abs(dx) === r && Math.abs(dz) === r) continue;
        voxels.push({ dx: topX + dx, dy, dz: topZ + dz, block: 'sc:acacia_leaves' });
      }
    }
  }

  return { voxels, height };
}

// Generates a jungle tree template (tall trunk, broad tropical crown)
function createJungleTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(7 + Math.floor(treeCellHash(seed, 5) * 5) + style.heightDelta, 6, 13);

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:jungle_log' });
  }

  for (let dy = height - 1; dy <= height + 1; dy++) {
    const r = dy === height + 1 ? 2 : 3;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0 && dy <= height) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r && treeCellHash(seed + dx, dy) > 0.5 + style.leafKeepBoost) continue;
        voxels.push({ dx, dy, dz, block: 'sc:jungle_leaves' });
      }
    }
  }

  return { voxels, height };
}

// Generates a pine tree template (tall straight trunk with high compact crown)
function createPineTree(style: TreeMorphologyStyle, isAlpine: boolean = false): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(7 + Math.floor(treeCellHash(seed, 6) * 4) + style.heightDelta, 6, 12);
  const logBlk = isAlpine ? 'sc:mountain_pine_log' : 'sc:pine_log';
  const leafBlk = isAlpine ? 'sc:mountain_pine_leaves' : 'sc:pine_leaves';

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: logBlk });
  }

  const topY = height;
  voxels.push({ dx: 0, dy: topY + 1, dz: 0, block: leafBlk });

  for (let dy = topY - 2 - style.droopExtra; dy <= topY; dy++) {
    const r = dy === topY ? 1 : 2;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0 && dy <= height) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r && treeCellHash(seed + dx, dy) > 0.4 + style.leafKeepBoost) continue;
        voxels.push({ dx, dy, dz, block: leafBlk });
      }
    }
  }

  return { voxels, height };
}

// Generates a fir tree template (steep pyramidal spire evergreen)
function createFirTree(style: TreeMorphologyStyle, isStunted: boolean = false, isAlpine: boolean = false): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const baseH = isStunted ? 4 + Math.floor(treeCellHash(seed, 7) * 2) : 7 + Math.floor(treeCellHash(seed, 7) * 4);
  const height = clampTreeHeight(baseH + style.heightDelta, 4, isStunted ? 6 : 12);
  const logBlk = isAlpine ? 'sc:mountain_fir_log' : 'sc:fir_log';
  const leafBlk = isAlpine ? 'sc:mountain_fir_leaves' : 'sc:fir_leaves';

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: logBlk });
  }

  voxels.push({ dx: 0, dy: height + 1, dz: 0, block: leafBlk });

  for (let dy = 2; dy <= height; dy++) {
    const distFromTop = height - dy;
    let r = 1;
    if (distFromTop >= 3 && distFromTop % 2 === 1 && !isStunted) r = 2;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0 && dy <= height) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r && r > 1) continue;
        voxels.push({ dx, dy, dz, block: leafBlk });
      }
    }
  }

  return { voxels, height };
}

// Generates a larch tree template (slender golden-olive deciduous conifer)
function createLarchTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(6 + Math.floor(treeCellHash(seed, 8) * 3) + style.heightDelta, 5, 10);

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:larch_log' });
  }

  voxels.push({ dx: 0, dy: height + 1, dz: 0, block: 'sc:larch_leaves' });

  for (let dy = 3; dy <= height; dy++) {
    const r = (height - dy) % 2 === 1 ? 2 : 1;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0 && dy <= height) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r) continue;
        voxels.push({ dx, dy, dz, block: 'sc:larch_leaves' });
      }
    }
  }

  return { voxels, height };
}

// Generates a cedar tree template (wide spreading horizontal branches)
function createCedarTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(6 + Math.floor(treeCellHash(seed, 9) * 4) + style.heightDelta, 5, 11);

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:cedar_log' });
  }

  for (let dy = 3; dy <= height + 1; dy++) {
    const isTop = dy >= height;
    const r = isTop ? 2 : 3;
    if ((height - dy) % 2 === 0 || isTop) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (dx === 0 && dz === 0 && dy <= height) continue;
          if (Math.abs(dx) === r && Math.abs(dz) === r && treeCellHash(seed + dx, dz) > 0.5 + style.leafKeepBoost) continue;
          voxels.push({ dx, dy, dz, block: 'sc:cedar_leaves' });
        }
      }
    }
  }

  return { voxels, height };
}

// Generates a cherry blossom tree template (pink flowering crown)
function createCherryTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(5 + Math.floor(treeCellHash(seed, 10) * 3) + style.heightDelta, 4, 8);

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:cherry_log' });
  }

  for (let dy = height - 2; dy <= height + 1; dy++) {
    const r = dy === height + 1 ? 1 : 2 + (dy === height - 1 ? style.canopySpreadDelta : 0);
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        const px = dx + (dy >= height ? style.crownBiasX : 0);
        const pz = dz + (dy >= height ? style.crownBiasZ : 0);
        if (px === 0 && pz === 0 && dy <= height) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r && treeCellHash(seed + dx, dy) > 0.6 + style.leafKeepBoost) continue;
        voxels.push({ dx: px, dy, dz: pz, block: 'sc:cherry_leaves' });
      }
    }
  }

  return { voxels, height };
}

// Generates a crimson-orange autumn maple tree template
function createMapleTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(5 + Math.floor(treeCellHash(seed, 21) * 3) + style.heightDelta, 4, 9);

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:maple_log' });
  }

  for (let dy = height - 2; dy <= height + 1; dy++) {
    const r = dy === height + 1 ? 1 : 2 + (dy <= height ? style.canopySpreadDelta : 0);
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        const px = dx + (dy >= height ? style.crownBiasX : 0);
        const pz = dz + (dy >= height ? style.crownBiasZ : 0);
        if (px === 0 && pz === 0 && dy <= height) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r && treeCellHash(seed + dx, dy + 3) > 0.56 + style.leafKeepBoost) continue;
        voxels.push({ dx: px, dy, dz: pz, block: 'sc:maple_leaves' });
      }
    }
  }

  return { voxels, height };
}

// Generates a beech tree template (smooth pale grey bark, full rounded crown)
function createBeechTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(6 + Math.floor(treeCellHash(seed, 11) * 3) + style.heightDelta, 5, 9);

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:beech_log' });
  }

  for (let dy = height - 2 - style.droopExtra; dy <= height + 1; dy++) {
    const r = dy >= height ? 1 : 2;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0 && dy <= height) continue;
        voxels.push({ dx, dy, dz, block: 'sc:beech_leaves' });
      }
    }
  }

  return { voxels, height };
}

// Generates an ash tree template (airy upright broadleaf crown)
function createAshTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(6 + Math.floor(treeCellHash(seed, 22) * 3) + style.heightDelta, 5, 9);

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:ash_log' });
  }

  for (let dy = height - 2; dy <= height + 1; dy++) {
    const r = dy === height + 1 ? 1 : 2;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0 && dy <= height) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r && treeCellHash(seed + dx, dy) > 0.48) continue;
        voxels.push({ dx, dy, dz, block: 'sc:ash_leaves' });
      }
    }
  }

  return { voxels, height };
}

// Generates an elm tree template (vase-shaped tall shade canopy)
function createElmTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(6 + Math.floor(treeCellHash(seed, 23) * 3) + style.heightDelta, 5, 10);

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:elm_log' });
  }

  for (let dy = height - 2; dy <= height + 1; dy++) {
    const r = dy === height + 1 ? 2 : dy === height ? 3 : 2;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0 && dy <= height) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r && treeCellHash(seed + dx, dy + 7) > 0.45) continue;
        voxels.push({ dx, dy, dz, block: 'sc:elm_leaves' });
      }
    }
  }

  return { voxels, height };
}

// Generates a chestnut tree template (wide spreading round shade crown)
function createChestnutTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(5 + Math.floor(treeCellHash(seed, 24) * 3) + style.heightDelta, 5, 8);

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:chestnut_log' });
  }

  for (let dy = height - 2; dy <= height + 1; dy++) {
    const r = dy >= height ? 2 : 3;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0 && dy <= height) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r) continue;
        voxels.push({ dx, dy, dz, block: 'sc:chestnut_leaves' });
      }
    }
  }

  return { voxels, height };
}

// Generates a tall slender columnar poplar tree template (Westhaven riverbanks)
function createPoplarTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(7 + Math.floor(treeCellHash(seed, 25) * 4) + style.heightDelta, 6, 12);

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:poplar_log' });
  }
  voxels.push({ dx: 0, dy: height + 1, dz: 0, block: 'sc:poplar_leaves' });

  for (let dy = 3; dy <= height; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (dx === 0 && dz === 0) continue;
        if (Math.abs(dx) === 1 && Math.abs(dz) === 1 && (dy === 3 || dy >= height - 1)) continue;
        voxels.push({ dx, dy, dz, block: 'sc:poplar_leaves' });
      }
    }
  }

  return { voxels, height };
}

// Generates a weeping willow tree template (drooping foliage curtains)
function createWillowTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(5 + Math.floor(treeCellHash(seed, 12) * 2) + style.heightDelta, 5, 8);

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:willow_log' });
  }

  for (let dy = height - 1; dy <= height + 1; dy++) {
    const r = dy === height + 1 ? 2 : 3;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0 && dy <= height) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r) continue;
        voxels.push({ dx, dy, dz, block: 'sc:willow_leaves' });
      }
    }
  }

  const rDrop = 2;
  for (let dy = height - 2; dy >= height - 3 - style.droopExtra; dy--) {
    for (let dx = -rDrop; dx <= rDrop; dx++) {
      for (let dz = -rDrop; dz <= rDrop; dz++) {
        if (Math.abs(dx) === rDrop || Math.abs(dz) === rDrop) {
          if (treeCellHash(seed + dx * 7, dy + dz) > 0.35 - style.leafKeepBoost * 0.5) {
            voxels.push({ dx, dy, dz, block: 'sc:willow_leaves' });
          }
        }
      }
    }
  }

  return { voxels, height };
}

// Generates a Mediterranean cypress tree template (slender columnar spire)
function createCypressTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(7 + Math.floor(treeCellHash(seed, 13) * 3) + style.heightDelta, 6, 11);

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:cypress_log' });
  }

  voxels.push({ dx: 0, dy: height + 1, dz: 0, block: 'sc:cypress_leaves' });

  for (let dy = 2; dy <= height; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (dx === 0 && dz === 0 && dy <= height) continue;
        if (Math.abs(dx) === 1 && Math.abs(dz) === 1 && (dy <= 3 || dy >= height - 1)) continue;
        voxels.push({ dx, dy, dz, block: 'sc:cypress_leaves' });
      }
    }
  }

  return { voxels, height };
}

// Generates a Mediterranean olive tree template (gnarled, low spreading silvery crown)
function createOliveTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(4 + Math.floor(treeCellHash(seed, 14) * 2) + (style.heightDelta > 0 ? 1 : 0), 4, 6);

  const cx = style.crownBiasX !== 0 ? style.crownBiasX : 1;
  const cz = style.crownBiasZ;
  for (let y = 1; y <= height; y++) {
    const ox = y > 2 ? cx : 0;
    const oz = y > 3 ? cz : 0;
    voxels.push({ dx: ox, dy: y, dz: oz, block: 'sc:olive_log' });
  }

  for (let dy = height - 1; dy <= height + 1; dy++) {
    const r = dy === height + 1 ? 1 : 2 + style.canopySpreadDelta;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0 && dy <= height) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r && treeCellHash(seed + dx, dz) > 0.4 + style.leafKeepBoost) continue;
        voxels.push({ dx: cx + dx, dy, dz: cz + dz, block: 'sc:olive_leaves' });
      }
    }
  }

  return { voxels, height };
}

// Generates a Mediterranean cork oak template (stout, low-branching crown)
function createCorkOakTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(4 + Math.floor(treeCellHash(seed, 15) * 2) + (style.heightDelta > 0 ? 1 : 0), 4, 6);

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:cork_oak_log' });
  }

  for (let dy = height - 1; dy <= height + 1; dy++) {
    const r = dy === height + 1 ? 1 : 2 + style.canopySpreadDelta;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0 && dy <= height) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r && r > 2 && treeCellHash(seed + dx, dz) > 0.4) continue;
        voxels.push({ dx, dy, dz, block: 'sc:cork_oak_leaves' });
      }
    }
  }

  return { voxels, height };
}

// Generates a tropical palm tree template (curved trunk with radiating fronds)
function createPalmTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(6 + Math.floor(treeCellHash(seed, 16) * 3) + style.heightDelta, 5, 10);

  const leanX = style.crownBiasX !== 0 ? style.crownBiasX : 1;
  const leanZ = style.crownBiasZ !== 0 ? style.crownBiasZ : 1;

  for (let y = 1; y <= height; y++) {
    const ox = y > 3 ? leanX : 0;
    const oz = y > 5 ? leanZ : 0;
    voxels.push({ dx: ox, dy: y, dz: oz, block: 'sc:palm_log' });
  }

  const topX = leanX;
  const topZ = height > 5 ? leanZ : 0;
  const topY = height;

  voxels.push({ dx: topX, dy: topY + 1, dz: topZ, block: 'sc:palm_leaves' });

  const dirs = [
    { dx: 1, dz: 0 }, { dx: -1, dz: 0 }, { dx: 0, dz: 1 }, { dx: 0, dz: -1 },
    { dx: 1, dz: 1 }, { dx: -1, dz: 1 }, { dx: 1, dz: -1 }, { dx: -1, dz: -1 },
  ];

  for (const d of dirs) {
    voxels.push({ dx: topX + d.dx, dy: topY, dz: topZ + d.dz, block: 'sc:palm_leaves' });
    voxels.push({ dx: topX + d.dx * 2, dy: topY - 1, dz: topZ + d.dz * 2, block: 'sc:palm_leaves' });
  }

  return { voxels, height };
}

// Generates a colossal Kapok emergent tropical tree template
function createKapokTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(11 + Math.floor(treeCellHash(seed, 17) * 4) + style.heightDelta, 10, 15);

  voxels.push({ dx: 1, dy: 1, dz: 0, block: 'sc:kapok_log' });
  voxels.push({ dx: -1, dy: 1, dz: 0, block: 'sc:kapok_log' });
  voxels.push({ dx: 0, dy: 1, dz: 1, block: 'sc:kapok_log' });
  voxels.push({ dx: 0, dy: 1, dz: -1, block: 'sc:kapok_log' });

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:kapok_log' });
  }

  for (let dy = height - 1; dy <= height + 1; dy++) {
    const r = dy === height + 1 ? 2 : 3;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0 && dy <= height) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r && treeCellHash(seed + dx, dy + dz) > 0.4 + style.leafKeepBoost) continue;
        voxels.push({ dx, dy, dz, block: 'sc:kapok_leaves' });
      }
    }
  }

  return { voxels, height };
}

// Generates a tropical Mahogany tree template
function createMahoganyTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(8 + Math.floor(treeCellHash(seed, 18) * 4) + style.heightDelta, 7, 13);

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:mahogany_log' });
  }

  for (let dy = height - 2; dy <= height + 1; dy++) {
    const r = dy === height + 1 ? 2 : 3;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0 && dy <= height) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r) continue;
        voxels.push({ dx, dy, dz, block: 'sc:mahogany_leaves' });
      }
    }
  }

  return { voxels, height };
}

// Generates a tropical Teak tree template
function createTeakTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(6 + Math.floor(treeCellHash(seed, 19) * 3) + style.heightDelta, 5, 10);

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:teak_log' });
  }

  for (let dy = height - 2; dy <= height + 1; dy++) {
    const r = dy >= height ? 2 : 3;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0 && dy <= height) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r && treeCellHash(seed + dx, dy) > 0.5 + style.leafKeepBoost) continue;
        voxels.push({ dx, dy, dz, block: 'sc:teak_leaves' });
      }
    }
  }

  return { voxels, height };
}

// Generates a Bald Cypress tree template (swamp/floodplain tree with buttressed base)
function createBaldCypressTree(style: TreeMorphologyStyle): TreeTemplate {
  const seed = style.seed;
  const voxels: TreeVoxel[] = [];
  const height = clampTreeHeight(6 + Math.floor(treeCellHash(seed, 20) * 3) + style.heightDelta, 5, 10);

  voxels.push({ dx: 1, dy: 1, dz: 0, block: 'sc:bald_cypress_log' });
  voxels.push({ dx: 0, dy: 1, dz: 1, block: 'sc:bald_cypress_log' });

  for (let y = 1; y <= height; y++) {
    voxels.push({ dx: 0, dy: y, dz: 0, block: 'sc:bald_cypress_log' });
  }

  for (let dy = height - 2 - style.droopExtra; dy <= height + 1; dy++) {
    const r = dy === height + 1 ? 1 : 2;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0 && dy <= height) continue;
        voxels.push({ dx, dy, dz, block: 'sc:bald_cypress_leaves' });
      }
    }
  }

  return { voxels, height };
}

function createTreeBySpeciesKey(
  species: TreeSpeciesKey,
  style: TreeMorphologyStyle,
  surfaceY: number
): TreeTemplate {
  const isAlpine = surfaceY >= 78;
  switch (species) {
    case 'oak':
      return createOakTree(style);
    case 'birch':
      return createBirchTree(style);
    case 'spruce':
      return createSpruceTree(style, surfaceY >= 135);
    case 'stunted_spruce':
      return createSpruceTree(style, true);
    case 'acacia':
      return createAcaciaTree(style);
    case 'jungle':
      return createJungleTree(style);
    case 'pine':
      return createPineTree(style, isAlpine);
    case 'fir':
      return createFirTree(style, surfaceY >= 135, isAlpine);
    case 'larch':
      return createLarchTree(style);
    case 'cedar':
      return createCedarTree(style);
    case 'cherry':
      return createCherryTree(style);
    case 'maple':
      return createMapleTree(style);
    case 'beech':
      return createBeechTree(style);
    case 'ash':
      return createAshTree(style);
    case 'elm':
      return createElmTree(style);
    case 'willow':
      return createWillowTree(style);
    case 'poplar':
      return createPoplarTree(style);
    case 'chestnut':
      return createChestnutTree(style);
    case 'cypress':
      return createCypressTree(style);
    case 'olive':
      return createOliveTree(style);
    case 'cork_oak':
      return createCorkOakTree(style);
    case 'palm':
      return createPalmTree(style);
    case 'kapok':
      return createKapokTree(style);
    case 'mahogany':
      return createMahoganyTree(style);
    case 'teak':
      return createTeakTree(style);
    case 'bald_cypress':
      return createBaldCypressTree(style);
  }
}

const COLD_CONIFER_SPECIES: ReadonlySet<TreeSpeciesKey> = new Set([
  'pine',
  'spruce',
  'fir',
  'larch',
  'stunted_spruce',
  'birch',
]);

const TROPICAL_SPECIES: ReadonlySet<TreeSpeciesKey> = new Set([
  'kapok',
  'mahogany',
  'jungle',
  'palm',
  'teak',
  'acacia',
  'bald_cypress',
  'willow',
]);

function pickFromSpeciesList(
  list: readonly TreeSpeciesKey[],
  h: number,
  allowedFilter?: ReadonlySet<TreeSpeciesKey>
): TreeSpeciesKey | null {
  if (!list || list.length === 0) return null;
  if (!allowedFilter) {
    const idx = Math.min(list.length - 1, Math.floor(h * list.length));
    return list[idx];
  }
  const filtered: TreeSpeciesKey[] = [];
  for (let i = 0; i < list.length; i++) {
    if (allowedFilter.has(list[i])) filtered.push(list[i]);
  }
  if (filtered.length === 0) return null;
  const idx = Math.min(filtered.length - 1, Math.floor(h * filtered.length));
  return filtered[idx];
}

function resolveTreeSpeciesKey(
  worldX: number,
  surfaceY: number,
  worldZ: number,
  h: number,
  biome: BiomeState,
  kf: KingdomFieldSample,
  oasisInf: number
): TreeSpeciesKey | null {
  const biomeId = biome.biome;
  const temp = biome.climate?.temperature ?? 0.5;
  const slope = biome.climate?.slope ?? 0;
  const waterAvail = biome.climate?.waterAvailability ?? 0.4;

  if (surfaceY <= 0 || slope > 0.36) return null;

  if (biomeId === 'desert') {
    return oasisInf > 0.12 ? 'palm' : null;
  }

  // Valdemora karst cenote rims sustain palms and humid jungle trees even inside drier surroundings
  const valdemoraW = kf.weights.valdemora || 0;
  if (valdemoraW > 0.25 && surfaceY >= 1 && surfaceY <= 18) {
    const cenoteInf = sampleValdemoraCenoteInfluence(worldX, worldZ);
    if (cenoteInf > 0.16 && h > 0.35) {
      return h > 0.72 ? 'palm' : h > 0.50 ? 'jungle' : 'kapok';
    }
  }

  if (
    biomeId === 'polar_plain' ||
    biomeId === 'polar_rocky_terrain' ||
    biomeId === 'glacial_lowland' ||
    biomeId === 'rocky_tundra' ||
    biomeId === 'semi_arid_grassland' ||
    biomeId === 'hot_desert' ||
    biomeId === 'rocky_desert' ||
    biomeId === 'sand_desert' ||
    biomeId === 'extreme_desert'
  ) {
    return null;
  }

  if (
    biomeId === 'tundra' ||
    biomeId === 'polar_tundra' ||
    biomeId === 'arctic_tundra' ||
    biomeId === 'shrub_tundra'
  ) {
    return h > 0.88 ? 'stunted_spruce' : null;
  }

  if (surfaceY >= 95 || temp <= 0.26) {
    if (surfaceY >= 135) return 'stunted_spruce';
    if (h > 0.65) return 'spruce';
    if (h > 0.35) return 'fir';
    if (h > 0.15) return 'pine';
    return 'larch';
  }

  const regionRoll = treeCellHash(worldX, worldZ, 193);
  const useDominant = regionRoll <= kf.dominantWeight / Math.max(0.01, kf.dominantWeight + kf.secondaryWeight);
  const activeSpec = useDominant ? kf.dominantSpec : getKingdomSpec(kf.secondaryId);
  const speciesRoll = treeCellHash(worldX, worldZ, 271);

  // Westhaven riparian forests concentrate poplars, willows, maples, and oaks along waterways
  if (kf.dominantId === 'westhaven') {
    if (waterAvail > 0.56 || surfaceY <= 5) {
      if (speciesRoll > 0.66) return 'poplar';
      if (speciesRoll > 0.40) return 'willow';
      if (speciesRoll > 0.20) return 'maple';
      return 'oak';
    }
    if (surfaceY >= 34) {
      return speciesRoll > 0.45 ? 'pine' : 'oak';
    }
  }

  if (biomeId === 'taiga' || biomeId === 'boreal_forest' || biomeId === 'boreal_open_forest') {
    const picked = pickFromSpeciesList(activeSpec.preferredTreeSpecies, speciesRoll, COLD_CONIFER_SPECIES);
    if (picked) return picked;
    return h > 0.6 ? 'spruce' : h > 0.3 ? 'fir' : 'pine';
  }

  if (biomeId === 'swamp' || biomeId === 'temperate_wetland' || biomeId === 'warm_wetland' || biomeId === 'tropical_wetland') {
    if (temp >= 0.60 && (kf.dominantId === 'auriverde' || kf.dominantId === 'suryagarh') && h > 0.65) {
      return 'palm';
    }
    return h > 0.50 ? 'willow' : 'bald_cypress';
  }

  if (biomeId === 'savanna' || biomeId === 'tropical_savanna' || biomeId === 'dry_savanna') {
    if (kf.dominantId === 'auriverde') {
      if (speciesRoll > 0.72) return 'kapok';
      if (speciesRoll > 0.48) return 'mahogany';
      if (speciesRoll > 0.25) return 'teak';
      return 'palm';
    }
    if (kf.dominantId === 'suryagarh') {
      if (speciesRoll > 0.65) return 'teak';
      if (speciesRoll > 0.35) return 'mahogany';
      if (speciesRoll > 0.16) return 'palm';
      return 'acacia';
    }
    if ((kf.dominantId === 'valdeoro' || kf.dominantId === 'bellacorte') && h > 0.60) {
      return h > 0.82 ? 'olive' : 'cork_oak';
    }
    if (kf.dominantId === 'valdemora' && h > 0.70) {
      return h > 0.86 ? 'teak' : 'palm';
    }
    return 'acacia';
  }

  if (biomeId === 'temperate_prairie' || biomeId === 'temperate_grassland') {
    if (h <= 0.80) return null;
    const picked = pickFromSpeciesList(activeSpec.preferredTreeSpecies, speciesRoll);
    return picked ?? 'oak';
  }

  if (biomeId === 'tropical_rainforest' || biomeId === 'dense_tropical_forest') {
    const picked = pickFromSpeciesList(activeSpec.preferredTreeSpecies, speciesRoll, TROPICAL_SPECIES);
    if (picked) return picked;
    if (h > 0.70) return 'kapok';
    if (h > 0.45) return 'palm';
    if (h > 0.20) return 'mahogany';
    return 'jungle';
  }

  const regionalPick = pickFromSpeciesList(activeSpec.preferredTreeSpecies, speciesRoll);
  if (regionalPick) {
    if (temp < 0.46 && TROPICAL_SPECIES.has(regionalPick) && regionalPick !== 'willow') {
      return h > 0.5 ? 'oak' : 'birch';
    }
    return regionalPick;
  }

  if (biome.family === 'Mediterranean Woodland / Scrub') {
    return h > 0.55 ? 'olive' : h > 0.25 ? 'cypress' : 'cork_oak';
  }
  if (biome.family === 'Tropical Seasonal Forest') {
    return h > 0.5 ? 'teak' : 'mahogany';
  }
  return h > 0.55 ? 'oak' : h > 0.25 ? 'cherry' : 'birch';
}

/**
 * Returns tree voxels if a tree exists at position (worldX, surfaceY, worldZ).
 * Placement, grove clustering, and growth morphology respond to vegetationSeed while preserving regional species.
 */
export function getTreeAt(worldX: number, surfaceY: number, worldZ: number, biome: BiomeState): TreeTemplate | null {
  if (biome.treeDensity <= 0.01) return null;

  const CELL_SIZE = 5;
  const cellX = Math.floor(worldX / CELL_SIZE);
  const cellZ = Math.floor(worldZ / CELL_SIZE);

  const localSeed = treeCellHash(cellX, cellZ, 999);
  if (localSeed > biome.treeDensity) return null;

  const targetOffsetX = Math.floor(treeCellHash(cellX, cellZ, 11) * CELL_SIZE);
  const targetOffsetZ = Math.floor(treeCellHash(cellX, cellZ, 22) * CELL_SIZE);

  const treeX = cellX * CELL_SIZE + targetOffsetX;
  const treeZ = cellZ * CELL_SIZE + targetOffsetZ;

  if (worldX !== treeX || worldZ !== treeZ) return null;

  const hRoll = treeCellHash(worldX, worldZ, 77);
  const kf = sampleKingdomFieldAt(worldX, worldZ);
  const oasisInf = kf.oasisAffinity > 0.25 ? sampleDesertOasisInfluence(worldX, worldZ, kf.oasisAffinity) : 0;

  const speciesKey = resolveTreeSpeciesKey(worldX, surfaceY, worldZ, hRoll, biome, kf, oasisInf);
  if (!speciesKey) return null;

  const treeVariant = (worldX * 31 + worldZ) & 15;
  const { style, styleKey } = resolveTreeMorphologyStyle(worldX, worldZ, treeVariant);
  const altBand = surfaceY >= 135 ? 2 : surfaceY >= 78 ? 1 : 0;
  const cacheKey = `${speciesKey}:${styleKey}:${altBand}:${treeVariant}`;
  const cached = TREE_TEMPLATE_CACHE.get(cacheKey);
  if (cached !== undefined) return cached;

  const tpl = finalizeTreeTemplate(createTreeBySpeciesKey(speciesKey, style, surfaceY));
  if (TREE_TEMPLATE_CACHE.size > 1024) {
    const oldestKey = TREE_TEMPLATE_CACHE.keys().next().value;
    if (oldestKey !== undefined) TREE_TEMPLATE_CACHE.delete(oldestKey);
  }
  TREE_TEMPLATE_CACHE.set(cacheKey, tpl);
  return tpl;
}

/**
 * Deterministic bamboo stalk height (3..5 blocks) for multi-block bamboo groves.
 */
export function getBambooStalkHeight(x: number, z: number): number {
  return 3 + Math.floor(treeCellHash(x, z, 719) * 3);
}

/**
 * Evaluates surface ground vegetation using strictly pre-existing flora blocks
 * according to regional geographic conditions; clustering pattern & exact placement follow vegetationSeed & detailSeed.
 */
export function getGroundFloraAt(
  worldX: number,
  surfaceY: number,
  worldZ: number,
  surfaceBlock: string | number,
  biome: BiomeState
): string | null {
  if (!biome || !biome.climate) return null;
  if (surfaceY <= 0 || biome.climate.slope > 0.30) return null;

  const surfName =
    typeof surfaceBlock === 'string'
      ? surfaceBlock.toLowerCase()
      : (getBlock(surfaceBlock)?.identifier || '').toLowerCase();

  if (!surfName || surfName.includes('snow') || surfName.includes('ice') || surfName.includes('salt') || surfName.includes('bedrock')) {
    return null;
  }

  const kf = sampleKingdomFieldAt(worldX, worldZ);
  const oasisInf = kf.oasisAffinity > 0.25 ? sampleDesertOasisInfluence(worldX, worldZ, kf.oasisAffinity) : 0;
  const valdemoraW = kf.weights.valdemora || 0;
  const cenoteInf = valdemoraW > 0.25 && surfaceY <= 18 ? sampleValdemoraCenoteInfluence(worldX, worldZ) : 0;

  const clusterRoll = treeCellHash(Math.floor(worldX / 4), Math.floor(worldZ / 4), 443);
  const floraRoll = coordHash(worldX, worldZ, 331);
  const speciesRoll = treeCellHash(worldX, worldZ, 619);

  // 0. Alpine / Arctic stones, permafrost & tundra surfaces (Fjellheim, Zlatogor peaks)
  if (
    surfName.includes('stone') ||
    surfName.includes('granite') ||
    surfName.includes('gneiss') ||
    surfName.includes('slate') ||
    surfName.includes('permafrost') ||
    surfName.includes('tundra_soil') ||
    surfName.includes('alpine_soil')
  ) {
    if (biome.climate.slope > 0.26) return null;
    if (surfName.includes('permafrost') || surfName.includes('tundra_soil')) {
      if (clusterRoll > 0.45 && floraRoll < 0.042) {
        if (speciesRoll > 0.72) return 'sc:arctic_moss';
        if (speciesRoll > 0.45) return 'sc:arctic_lichen';
        if (speciesRoll > 0.22) return 'sc:tundra_shrub';
        return speciesRoll > 0.10 ? 'sc:dwarf_willow' : 'sc:tundra_flower';
      }
      return null;
    }
    if (surfName.includes('alpine_soil') || surfaceY >= 55) {
      if (clusterRoll > 0.44 && floraRoll < 0.036) {
        if (speciesRoll > 0.70) return 'sc:alpine_moss';
        if (speciesRoll > 0.44) return 'sc:alpine_lichen';
        if (speciesRoll > 0.20) return 'sc:alpine_shrub';
        return 'sc:alpine_flower';
      }
    }
    return null;
  }

  // 1. Sugar cane along desert oasis banks, cenote rims & lush tropical/subtropical riverbanks
  const isSugarCaneBank =
    surfaceY >= 1 &&
    surfaceY <= 5 &&
    (oasisInf > 0.14 ||
      cenoteInf > 0.15 ||
      (biome.climate.waterAvailability > 0.66 &&
        ((kf.weights.auriverde || 0) + (kf.weights.suryagarh || 0) + (kf.weights.yunling || 0) + valdemoraW > 0.32)));
  if (isSugarCaneBank && (surfName.includes('grass') || surfName.includes('moss') || surfName.includes('soil')) && clusterRoll > 0.44 && floraRoll < 0.095) {
    return 'sc:sugar_cane';
  }

  // 2. Coastal beaches/dunes vs Hot Desert cacti & arid scrub
  if (surfName.includes('sand') || surfName.includes('gravel')) {
    if (oasisInf < 0.08 && cenoteInf < 0.08 && (biome.biome === 'desert' || biome.climate.aridity > 0.62)) {
      if ((worldX & 1) === 0 && (worldZ & 1) === 0 && biome.climate.slope < 0.18 && floraRoll < 0.022) {
        return 'sc:cactus';
      }
      if (floraRoll > 0.968) {
        return 'sc:dead_bush';
      }
      return null;
    }
    if (surfaceY >= 1 && surfaceY <= 4 && biome.climate.temperature > 0.28 && clusterRoll > 0.48 && floraRoll < 0.048) {
      if (speciesRoll > 0.62) return 'sc:dune_grass';
      if (speciesRoll > 0.30) return 'sc:beach_grass';
      if (speciesRoll > 0.12) return 'sc:salt_tolerant_grass';
      return 'sc:coastal_shrub';
    }
    return null;
  }

  // Arid savanna/dry soils (Valdeoro / Valdemora)
  if (surfName.includes('dry_soil') || surfName.includes('cracked_soil')) {
    if (cenoteInf > 0.14 && clusterRoll > 0.36 && floraRoll < 0.075) {
      return speciesRoll > 0.5 ? 'sc:bromeliad' : 'sc:tropical_fern';
    }
    if (valdemoraW > 0.25 && (worldX & 1) === 0 && (worldZ & 1) === 0 && biome.climate.slope < 0.18 && floraRoll < 0.016) {
      return 'sc:cactus';
    }
    if (clusterRoll > 0.46 && floraRoll < 0.032) {
      if (speciesRoll > 0.62) return 'sc:rosemary_shrub';
      if (speciesRoll > 0.30) return 'sc:dry_scrub';
      return 'sc:thorn_scrub';
    }
    if (floraRoll > 0.976) return 'sc:dead_bush';
    return null;
  }

  if (!surfName.includes('grass') && !surfName.includes('moss') && !surfName.includes('soil')) {
    return null;
  }

  // 3. Bamboo groves in Yunling & Tsukishiro (and warm humid Suryagarh valleys)
  const bambooWeight =
    (kf.weights.yunling || 0) + (kf.weights.tsukishiro || 0) + (kf.weights.suryagarh || 0) * 0.55;
  if (
    bambooWeight > 0.36 &&
    biome.biome !== 'desert' &&
    biome.climate.humidity >= 0.46 &&
    surfaceY <= 72 &&
    clusterRoll > 0.64 &&
    floraRoll < Math.min(0.26, 0.12 * bambooWeight + 0.08)
  ) {
    return 'sc:bamboo';
  }

  // 3B. Valdemora lush cenote rim bromeliads & tropical ferns
  if (cenoteInf > 0.15 && floraRoll < 0.10) {
    return speciesRoll > 0.55 ? 'sc:bromeliad' : speciesRoll > 0.20 ? 'sc:tropical_fern' : 'sc:banana_leaf';
  }

  // 4. Regional wildflowers, shrubs & ferns (using pre-existing flora blocks)
  if (biome.vegetationDensity <= 0.15) return null;

  const flowerChance = 0.034 * Math.min(1.65, Math.max(0.28, kf.flowerRichness));
  if (clusterRoll > 0.40 && floraRoll < flowerChance) {
    const regionRoll = treeCellHash(worldX, worldZ, 509);
    const useDom = regionRoll <= kf.dominantWeight / Math.max(0.01, kf.dominantWeight + kf.secondaryWeight);
    const regionalFlora = (useDom ? kf.dominantSpec : getKingdomSpec(kf.secondaryId)).preferredGroundFlora;
    if (regionalFlora.length > 0) {
      const candidate = regionalFlora[Math.min(regionalFlora.length - 1, Math.floor(speciesRoll * regionalFlora.length))];
      if (candidate !== 'sc:cactus' && candidate !== 'sc:dead_bush' && candidate !== 'sc:sugar_cane' && candidate !== 'sc:bamboo') {
        return candidate;
      }
    }
    return speciesRoll > 0.65 ? 'sc:poppy' : speciesRoll > 0.32 ? 'sc:dandelion' : 'sc:cornflower';
  }

  if (
    (biome.biome.includes('forest') || biome.biome === 'taiga' || biome.biome === 'tropical_rainforest') &&
    clusterRoll > 0.52 &&
    floraRoll > 0.940
  ) {
    if ((kf.weights.auriverde || 0) + (kf.weights.suryagarh || 0) > 0.40) {
      return speciesRoll > 0.5 ? 'sc:tropical_fern' : 'sc:bromeliad';
    }
    return 'sc:fern';
  }

  return null;
}
