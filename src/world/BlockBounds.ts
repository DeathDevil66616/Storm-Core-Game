import {
  BLOCK_DEFS,
  BlockType,
  isLavaBlock,
  isSulfurLiquidBlock,
  isBloodBlock,
  isCorpsePartBlock,
  isFireBlock,
  isSmallCooccupiableFloraBlock,
  isPebbleBlock,
  isStickOrBranchBlock,
  isMossOrLichenGroundBlock,
  decodeMedievalVariantBlock,
  getLegacyArchitecturalShapeByName,
  isMedievalArchVariantBlock,
  decodeMedievalFurnitureBlock,
  isMedievalFurnitureBlock,
} from './BlockRegistry';
import { FLORA_QUADRANT_OFFSETS } from './renderables/Procedural3DFlora';
import { getCustomBlockModel } from './StormCoreCreatorManager';

export interface LocalBlockBounds {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export const FULL_BLOCK_BOUNDS: LocalBlockBounds = {
  minX: 0,
  minY: 0,
  minZ: 0,
  maxX: 1,
  maxY: 1,
  maxZ: 1,
};

const STATIC_BLOCK_BOUNDS: Array<LocalBlockBounds | undefined> = new Array(8192);

export function computeStaticBlockBounds(blockId: number): LocalBlockBounds {
  const def = BLOCK_DEFS[blockId];
  if (!def) return FULL_BLOCK_BOUNDS;

  if (isMedievalArchVariantBlock(blockId)) {
    const decoded = decodeMedievalVariantBlock(blockId);
    if (decoded) {
      return decoded.shape.bounds;
    }
  }

  if (isMedievalFurnitureBlock(blockId)) {
    const decFurn = decodeMedievalFurnitureBlock(blockId);
    if (decFurn) {
      return decFurn.archetype.bounds;
    }
  }

  const legShape = getLegacyArchitecturalShapeByName(def.identifier);
  if (legShape) {
    return legShape.bounds;
  }

  const n = def.name.toLowerCase().replace(/\s+/g, '_');

  if (isLavaBlock(blockId) || isSulfurLiquidBlock(blockId) || isBloodBlock(blockId)) {
    return { minX: 0.0, maxX: 1.0, minY: 0.0, maxY: 0.9375, minZ: 0.0, maxZ: 1.0 };
  }

  if (isCorpsePartBlock(blockId)) {
    if (blockId >= 1601 && blockId <= 1612) {
      return { minX: 0.18, maxX: 0.82, minY: 0.0, maxY: 0.55, minZ: 0.18, maxZ: 0.82 };
    }
    if ((blockId >= 1649 && blockId <= 1660) || (blockId >= 1697 && blockId <= 1708)) {
      return { minX: 0.12, maxX: 0.88, minY: 0.0, maxY: 0.46, minZ: 0.08, maxZ: 0.92 };
    }
    return { minX: 0.14, maxX: 0.86, minY: 0.0, maxY: 0.32, minZ: 0.10, maxZ: 0.90 };
  }

  if (isPebbleBlock(blockId)) {
    return { minX: 0.12, maxX: 0.88, minY: 0.0, maxY: 0.22, minZ: 0.12, maxZ: 0.88 };
  }
  if (isStickOrBranchBlock(blockId)) {
    if ((blockId >= 282 && blockId <= 288) || blockId === 362 || blockId === 363 || blockId === 364) {
      return { minX: 0.12, maxX: 0.88, minY: 0.0, maxY: 0.46, minZ: 0.12, maxZ: 0.88 };
    }
    return { minX: 0.10, maxX: 0.90, minY: 0.0, maxY: 0.20, minZ: 0.10, maxZ: 0.90 };
  }
  if (isMossOrLichenGroundBlock(blockId)) {
    return { minX: 0.06, maxX: 0.94, minY: 0.0, maxY: 0.14, minZ: 0.06, maxZ: 0.94 };
  }

  if (blockId === 5 || (n.includes('torch') && !n.includes('torchflower'))) {
    return { minX: 0.375, maxX: 0.625, minY: 0.0, maxY: 0.625, minZ: 0.375, maxZ: 0.625 };
  }

  if (blockId === BlockType.FIRE || isFireBlock(blockId)) {
    return { minX: 0.125, maxX: 0.875, minY: 0.0, maxY: 0.85, minZ: 0.125, maxZ: 0.875 };
  }

  if (blockId === BlockType.CAMPFIRE || n === 'campfire' || n === 'fogueira') {
    return { minX: 0.06, maxX: 0.94, minY: 0.0, maxY: 0.48, minZ: 0.06, maxZ: 0.94 };
  }

  if (blockId === BlockType.CAMPING_TENT || n === 'camping_tent' || n === 'barraca') {
    return FULL_BLOCK_BOUNDS;
  }

  if (n.includes('lantern') && n !== 'sea_lantern' && n !== 'jack_o_lantern') {
    return { minX: 0.3125, maxX: 0.6875, minY: 0.0, maxY: 0.5625, minZ: 0.3125, maxZ: 0.6875 };
  }

  if (
    blockId === 17 ||
    n.includes('carpet') ||
    n === 'lily_pad' ||
    n === 'waterlily' ||
    n === 'pink_petals' ||
    n === 'leaf_litter' ||
    n === 'wildflowers' ||
    n.includes('pressure_plate') ||
    n.includes('rail')
  ) {
    return { minX: 0.0, maxX: 1.0, minY: 0.0, maxY: 0.125, minZ: 0.0, maxZ: 1.0 };
  }

  if (n.includes('trapdoor')) {
    return { minX: 0.0, maxX: 1.0, minY: 0.0, maxY: 0.1875, minZ: 0.0, maxZ: 1.0 };
  }

  if (
    (n.includes('slab') && !n.includes('double')) ||
    (n.includes('bed') && n !== 'bedrock') ||
    n.includes('campfire') ||
    n.includes('daylight_detector') ||
    n.includes('cake')
  ) {
    return { minX: 0.0, maxX: 1.0, minY: 0.0, maxY: 0.5, minZ: 0.0, maxZ: 1.0 };
  }

  if (n === 'enchanting_table' || n === 'end_portal_frame' || n === 'stonecutter') {
    return { minX: 0.0, maxX: 1.0, minY: 0.0, maxY: 0.75, minZ: 0.0, maxZ: 1.0 };
  }

  if (n.includes('chest')) {
    return { minX: 0.0625, maxX: 0.9375, minY: 0.0, maxY: 0.875, minZ: 0.0625, maxZ: 0.9375 };
  }

  if (blockId === 41 || n === 'cactus') {
    return { minX: 0.0625, maxX: 0.9375, minY: 0.0, maxY: 1.0, minZ: 0.0625, maxZ: 0.9375 };
  }

  if (n === 'chain' || n === 'end_rod' || n === 'lightning_rod' || n === 'bamboo') {
    return { minX: 0.34375, maxX: 0.65625, minY: 0.0, maxY: 1.0, minZ: 0.34375, maxZ: 0.65625 };
  }

  if (
    n.includes('fence') ||
    (n.includes('wall') &&
      !n.includes('sign') &&
      !n.includes('torch') &&
      !n.includes('fan') &&
      !n.includes('banner') &&
      !n.includes('head') &&
      !n.includes('skull')) ||
    n === 'iron_bars' ||
    n.includes('glass_pane')
  ) {
    return { minX: 0.25, maxX: 0.75, minY: 0.0, maxY: 1.0, minZ: 0.25, maxZ: 0.75 };
  }

  if (
    n.includes('flower_pot') ||
    n.includes('potted_') ||
    n.includes('candle') ||
    n.includes('skull') ||
    n.includes('head') ||
    n === 'brewing_stand' ||
    n.includes('anvil') ||
    n === 'bell' ||
    n === 'sea_pickle'
  ) {
    return { minX: 0.25, maxX: 0.75, minY: 0.0, maxY: 0.6875, minZ: 0.25, maxZ: 0.75 };
  }

  if (def.isFlora) {
    if (isSmallCooccupiableFloraBlock(blockId)) {
      return { minX: 0.24, maxX: 0.76, minY: 0.0, maxY: 0.46, minZ: 0.24, maxZ: 0.76 };
    }
    if (
      n.includes('tall') ||
      n.includes('large') ||
      n.includes('sunflower') ||
      n.includes('lilac') ||
      n.includes('rose_bush') ||
      n.includes('peony') ||
      n.includes('sugar_cane') ||
      n.includes('reeds') ||
      n.includes('bamboo') ||
      n.includes('cattails') ||
      n.includes('kelp') ||
      n.includes('vine')
    ) {
      return { minX: 0.16, maxX: 0.84, minY: 0.0, maxY: 0.92, minZ: 0.16, maxZ: 0.84 };
    }
    if (n.includes('mushroom') || n.includes('fungus')) {
      return { minX: 0.28, maxX: 0.72, minY: 0.0, maxY: 0.42, minZ: 0.28, maxZ: 0.72 };
    }
    return { minX: 0.18, maxX: 0.82, minY: 0.0, maxY: 0.62, minZ: 0.18, maxZ: 0.82 };
  }

  return FULL_BLOCK_BOUNDS;
}

export function getFloraSubSlotBounds(subSlot: number): LocalBlockBounds {
  const q = FLORA_QUADRANT_OFFSETS[subSlot & 3];
  const cx = 0.5 + q.dx;
  const cz = 0.5 + q.dz;
  return {
    minX: Math.max(0.02, cx - 0.19),
    maxX: Math.min(0.98, cx + 0.19),
    minY: 0.0,
    maxY: 0.44,
    minZ: Math.max(0.02, cz - 0.19),
    maxZ: Math.min(0.98, cz + 0.19),
  };
}

export function getBlockLocalBounds(blockId: number): LocalBlockBounds {
  if (!blockId || blockId <= 0) return FULL_BLOCK_BOUNDS;

  const customBoxes = getCustomBlockModel(blockId);
  if (customBoxes && customBoxes.length > 0) {
    let minX = 1;
    let minY = 1;
    let minZ = 1;
    let maxX = 0;
    let maxY = 0;
    let maxZ = 0;
    for (let i = 0; i < customBoxes.length; i++) {
      const b = customBoxes[i];
      if (b.rx0 < minX) minX = b.rx0;
      if (b.rx1 > maxX) maxX = b.rx1;
      if (b.ry0 < minY) minY = b.ry0;
      if (b.ry1 > maxY) maxY = b.ry1;
      if (b.rz0 < minZ) minZ = b.rz0;
      if (b.rz1 > maxZ) maxZ = b.rz1;
    }
    return {
      minX: Math.max(0, Math.min(0.95, minX)),
      minY: Math.max(0, Math.min(0.95, minY)),
      minZ: Math.max(0, Math.min(0.95, minZ)),
      maxX: Math.max(0.05, Math.min(1, maxX)),
      maxY: Math.max(0.05, Math.min(1, maxY)),
      maxZ: Math.max(0.05, Math.min(1, maxZ)),
    };
  }

  let cached = STATIC_BLOCK_BOUNDS[blockId];
  if (!cached) {
    cached = computeStaticBlockBounds(blockId);
    STATIC_BLOCK_BOUNDS[blockId] = cached;
  }
  return cached;
}
