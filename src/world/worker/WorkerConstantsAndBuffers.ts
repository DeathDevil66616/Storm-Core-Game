import { InfernoColumnSample } from '../inferno';
import { getGlobalGeography, ClimateState } from '../climate';
import { BiomeState } from '../biomes';
import { ColumnSubterraneanProfile } from '../caves';
import {
  BLOCK_DEFS,
  TILE,
  isFloraBlock,
  isWaterBlock,
  isLavaBlock,
  isCorpsePartBlock,
  getBlockId,
} from '../BlockRegistry';
import { ATLAS_TILES } from '../TextureAtlas';
import { VegetationRenderRegistry } from '../renderables/VegetationRenderRegistry';
import type { SerializableVegetationDefinition } from '../renderables/types';

// =========================================================================
// PRECOMPUTED FAST STATIC LOOKUP TABLES
// =========================================================================
export const ID_TORCH = getBlockId('sc:torch');
export const ID_WATER = getBlockId('sc:water');
export const ID_WATER_SOURCE = getBlockId('sc:water_source');
export const ID_STONE = getBlockId('sc:stone');
export const ID_BEDROCK = getBlockId('sc:bedrock');
export const ID_DIRT = getBlockId('sc:dirt');
export const ID_GRASS = getBlockId('sc:grass');
export const ID_SAND = getBlockId('sc:sand');
export const ID_SANDSTONE = getBlockId('sc:sandstone');
export const ID_GRAVEL = getBlockId('sc:gravel');
export const ID_SNOW_BLOCK = getBlockId('sc:snow_block');
export const ID_ICE = getBlockId('sc:ice');
export const ID_INFERNO_PORTAL = getBlockId('sc:inferno_portal');
export const ID_LAVA = getBlockId('sc:lava');
export const ID_ABYSSAL_CRYSTAL = getBlockId('sc:abyssal_crystal');
export const ID_CRYSTALLIZED_QUARTZ = getBlockId('sc:crystallized_quartz');
export const ID_SULFUR_LIQUID = getBlockId('sc:sulfur_liquid');
export const ID_HELLSTONE = getBlockId('sc:hellstone');
export const ID_EXPLOSIVE_HELLSTONE = getBlockId('sc:explosive_hellstone');
export const ID_MAGMA = getBlockId('sc:magma');
export const ID_FIRE = getBlockId('sc:fire');
export const ID_ABYSSAL_SHORT_GRASS = getBlockId('sc:abyssal_short_grass');
export const ID_ABYSSAL_MEDIUM_GRASS = getBlockId('sc:abyssal_medium_grass');
export const ID_ABYSSAL_TALL_GRASS = getBlockId('sc:abyssal_tall_grass');
export const ID_ABYSSAL_CANOPY = getBlockId('sc:abyssal_canopy');
export const ID_ABYSSAL_GRASS_BLOCK = getBlockId('sc:abyssal_grass_block');
export const ID_CRIMSON_CANOPY = getBlockId('sc:crimson_canopy');
export const ID_CRIMSON_GRASS_BLOCK = getBlockId('sc:crimson_grass_block');
export const ID_CRIMSON_SHORT_GRASS = getBlockId('sc:crimson_short_grass');
export const ID_CRIMSON_MEDIUM_GRASS = getBlockId('sc:crimson_medium_grass');
export const ID_CRIMSON_TALL_GRASS = getBlockId('sc:crimson_tall_grass');
export const ID_MINI_VOLCANO = getBlockId('sc:mini_volcano');
export const ID_VOLCANO_ERUPTING_LAVA = getBlockId('sc:volcano_erupting_lava');
export const ID_BLOOD = getBlockId('sc:blood');
export const ID_BAMBOO = getBlockId('sc:bamboo');
export const ID_CAMPFIRE = 531;
export const ID_CAMPING_TENT = 1754;

export const MAX_BLOCK_ID = 8192;
export const IS_CUBIC_EMPTY_OR_FLORA = new Uint8Array(MAX_BLOCK_ID);
export const IS_TRANSPARENT_TO_WATER = new Uint8Array(MAX_BLOCK_ID);
export const IS_WATER = new Uint8Array(MAX_BLOCK_ID);
export const IS_LAVA = new Uint8Array(MAX_BLOCK_ID);
export const IS_PORTAL_BLOCK = new Uint8Array(MAX_BLOCK_ID);
export const IS_LEAF_BLOCK = new Uint8Array(MAX_BLOCK_ID);
export const IS_OPAQUE_OCCLUDER = new Uint8Array(MAX_BLOCK_ID);
export const HAS_CUSTOM_MODEL = new Uint8Array(MAX_BLOCK_ID);
export const IS_SOLID_AO = new Uint8Array(MAX_BLOCK_ID);
export const IS_OPEN_OCC = new Uint8Array(MAX_BLOCK_ID);
export const IS_VOID_FACE = new Uint8Array(MAX_BLOCK_ID);
export const TILE_TOP = new Uint16Array(MAX_BLOCK_ID);
export const TILE_BOTTOM = new Uint16Array(MAX_BLOCK_ID);
export const TILE_SIDE = new Uint16Array(MAX_BLOCK_ID);

export interface CustomWorkerBox {
  rx0: number;
  rx1: number;
  ry0: number;
  ry1: number;
  rz0: number;
  rz1: number;
  tileId: number;
  rMult: number;
  gMult: number;
  bMult: number;
  omitBottom?: boolean;
}

export const customModelsMap: Record<number, CustomWorkerBox[]> = {};

export const vegetationRenderMap: Record<number, SerializableVegetationDefinition> =
  VegetationRenderRegistry.getWorkerSerializableDefinitions();

export type WorkerRenderType = 'VOXEL' | 'PROCEDURAL_FLORA' | 'CUSTOM_MODEL';

export interface WorkerRenderableResolution {
  type: WorkerRenderType;
  customBoxes?: CustomWorkerBox[];
  proceduralId?: number;
}

export const isProceduralBotanicalBlock = (block: number): boolean => {
  return (
    block === 41 ||
    block === 42 ||
    (block >= 169 && block <= 172) ||
    (block === 38 || block === 39 || block === 196 || block === 200 || block === 296) ||
    (block === 145 || block === 146 || block === 359) ||
    (block === 40 || (block >= 279 && block <= 281) || block === 362) ||
    (block === 354 || block === 355) ||
    ((block >= 203 && block <= 217) || block === 315) ||
    (block === 313 || block === 316 || block === 321 || block === 331) ||
    ((block >= 282 && block <= 288) || block === 364) ||
    ((block >= 184 && block <= 195) || (block >= 198 && block <= 202)) ||
    (block === 36 || block === 37 || (block >= 173 && block <= 183) ||
     block === 333 || block === 334 || block === 337 || block === 338 ||
     block === 350 || block === 351 || block === 356) ||
    ((block >= 102 && block <= 105) || block === 112) ||
    (block === 46 || (block >= 158 && block <= 160) || (block >= 163 && block <= 168))
  );
};

export const resolveWorkerRenderable = (blockId: number): WorkerRenderableResolution => {
  if (customModelsMap[blockId] && customModelsMap[blockId].length > 0) {
    return {
      type: 'CUSTOM_MODEL',
      customBoxes: customModelsMap[blockId],
    };
  }

  if (isProceduralBotanicalBlock(blockId) || isFloraBlock(blockId)) {
    return {
      type: 'PROCEDURAL_FLORA',
      proceduralId: blockId,
    };
  }

  return {
    type: 'VOXEL',
  };
};

export const isCustom3DModelBlock = (id: number): boolean => {
  return (
    id === ID_MINI_VOLCANO ||
    id === ID_VOLCANO_ERUPTING_LAVA ||
    id === ID_CAMPFIRE ||
    id === ID_CAMPING_TENT ||
    (id >= 2101 && id <= 2134) ||
    isCorpsePartBlock(id) ||
    !!customModelsMap[id] ||
    !!vegetationRenderMap[id] ||
    isProceduralBotanicalBlock(id) ||
    isFloraBlock(id)
  );
};

export function refreshDerivedMeshLuts(id: number): void {
  const isCustomOrEmpty = IS_CUBIC_EMPTY_OR_FLORA[id] !== 0;
  const hasModel = HAS_CUSTOM_MODEL[id] !== 0;
  IS_SOLID_AO[id] =
    id !== 0 &&
    id !== ID_WATER &&
    id !== ID_ABYSSAL_CRYSTAL &&
    !isCustomOrEmpty &&
    !hasModel &&
    IS_LAVA[id] === 0 &&
    IS_LEAF_BLOCK[id] === 0 &&
    id !== ID_SULFUR_LIQUID &&
    id !== ID_BLOOD
      ? 1
      : 0;
  IS_OPEN_OCC[id] =
    IS_OPAQUE_OCCLUDER[id] === 0 || hasModel || isCustomOrEmpty ? 1 : 0;
  IS_VOID_FACE[id] =
    id === 0 ||
    id === ID_WATER ||
    id === ID_ABYSSAL_CRYSTAL ||
    isCustomOrEmpty ||
    hasModel
      ? 1
      : 0;
}

for (let id = 0; id < MAX_BLOCK_ID; id++) {
  const def = BLOCK_DEFS[id];
  const isFlora = isFloraBlock(id);
  const isW = isWaterBlock(id);
  const isL = isLavaBlock(id);
  const isPortal = id === ID_INFERNO_PORTAL || id === 1230;
  const isLeaf = !!def && (!!def.isTransparentLeaves || def.identifier.includes('leaves'));
  const isTransparentDef = !!def && (!!def.transparent || !!def.isTransparentLeaves || !!def.isFlora);
  const isCustomOrEmpty =
    id === 0 || id === ID_TORCH || isW || isPortal || isFlora || isCustom3DModelBlock(id);

  IS_WATER[id] = isW ? 1 : 0;
  IS_LAVA[id] = isL ? 1 : 0;
  IS_PORTAL_BLOCK[id] = isPortal ? 1 : 0;
  IS_TRANSPARENT_TO_WATER[id] = id === 0 || isFlora || isPortal ? 1 : 0;
  IS_CUBIC_EMPTY_OR_FLORA[id] = isCustomOrEmpty ? 1 : 0;
  IS_LEAF_BLOCK[id] = isLeaf ? 1 : 0;
  IS_OPAQUE_OCCLUDER[id] =
    id !== 0 &&
    !isW &&
    !isL &&
    !isPortal &&
    !isFlora &&
    !isLeaf &&
    !isTransparentDef &&
    !isCustomOrEmpty &&
    id !== ID_ICE &&
    id !== ID_ABYSSAL_CRYSTAL &&
    id !== ID_SULFUR_LIQUID &&
    id !== ID_BLOOD
      ? 1
      : 0;
  refreshDerivedMeshLuts(id);

  if (isL) {
    TILE_TOP[id] = 501;
    TILE_BOTTOM[id] = 501;
    TILE_SIDE[id] = 501;
  } else if (def) {
    TILE_TOP[id] = def.tileTop;
    TILE_BOTTOM[id] = def.tileBottom;
    TILE_SIDE[id] = def.tileSide;
  } else {
    TILE_TOP[id] = TILE.STONE;
    TILE_BOTTOM[id] = TILE.STONE;
    TILE_SIDE[id] = TILE.STONE;
  }
}

export const U0_TABLE = new Float32Array(ATLAS_TILES);
export const U1_TABLE = new Float32Array(ATLAS_TILES);
for (let t = 0; t < ATLAS_TILES; t++) {
  U0_TABLE[t] = t / ATLAS_TILES;
  U1_TABLE[t] = (t + 1) / ATLAS_TILES;
}

// =========================================================================
// CRYSTAL PALETTE
// =========================================================================
const ABYSSAL_CRYSTAL_PALETTE: ReadonlyArray<readonly [number, number, number]> = [
  [0.44, 0.94, 1.00],
  [0.78, 0.56, 1.00],
  [1.00, 0.54, 0.82],
  [0.46, 1.00, 0.76],
  [0.52, 0.68, 1.00],
  [1.00, 0.68, 0.50],
  [0.78, 1.00, 0.52],
  [0.94, 0.52, 0.98],
  [0.36, 0.86, 0.98],
  [1.00, 0.88, 0.52],
  [0.64, 0.46, 1.00],
  [0.38, 0.98, 0.62],
  [1.00, 0.60, 0.66],
  [0.58, 0.82, 1.00],
  [0.88, 0.64, 1.00],
  [0.34, 0.96, 0.88],
  [1.00, 0.76, 0.46],
  [0.98, 0.46, 0.74],
  [0.54, 0.54, 1.00],
  [0.66, 1.00, 0.66],
  [1.00, 0.66, 0.90],
  [0.48, 0.92, 0.94],
  [0.86, 0.48, 0.96],
  [0.94, 0.96, 0.58],
];

export function getAbyssalCrystalColor(wx: number, wz: number): readonly [number, number, number] {
  const cellX = Math.floor(wx / 26);
  const cellZ = Math.floor(wz / 26);
  const h = Math.abs(Math.imul(cellX ^ 0x5bd1e995, 73856093) ^ Math.imul(cellZ ^ 0x1b873593, 83492791)) >>> 0;
  return ABYSSAL_CRYSTAL_PALETTE[h % ABYSSAL_CRYSTAL_PALETTE.length];
}

export function getAbyssalCrystalLightColor(wx: number, wz: number): [number, number, number] {
  const [cr, cg, cb] = getAbyssalCrystalColor(wx, wz);
  const minC = Math.min(cr, cg, cb);
  const maxC = Math.max(cr, cg, cb);
  const floorSub = minC * 0.72;
  const span = Math.max(0.05, maxC - floorSub);
  return [
    Math.max(0.08, Math.min(1.0, (cr - floorSub) / span)),
    Math.max(0.08, Math.min(1.0, (cg - floorSub) / span)),
    Math.max(0.08, Math.min(1.0, (cb - floorSub) / span)),
  ];
}

// =========================================================================
// REUSABLE TYPED BUFFERS & MUTABLE WORKER COUNTERS
// =========================================================================
let geomCapacity = 16384;
let waterGeomCapacity = 2048;
let portalGeomCapacity = 256;
let crystalGeomCapacity = 512;

export const MAX_SAMPLE_GRID = 66 * 66;

export const workerBufs = {
  posBuf: new Float32Array(geomCapacity * 12),
  normBuf: new Int8Array(geomCapacity * 12),
  uvBuf: new Float32Array(geomCapacity * 8),
  colBuf: new Float32Array(geomCapacity * 12),
  tileBuf: new Uint16Array(geomCapacity * 4),
  idxBuf: new Uint32Array(geomCapacity * 6),
  quadBucketBuf: new Uint8Array(geomCapacity),

  waterPosBuf: new Float32Array(waterGeomCapacity * 12),
  waterNormBuf: new Int8Array(waterGeomCapacity * 12),
  waterUvBuf: new Float32Array(waterGeomCapacity * 8),
  waterIdxBuf: new Uint32Array(waterGeomCapacity * 6),

  portalPosBuf: new Float32Array(portalGeomCapacity * 12),
  portalNormBuf: new Int8Array(portalGeomCapacity * 12),
  portalUvBuf: new Float32Array(portalGeomCapacity * 8),
  portalIdxBuf: new Uint32Array(portalGeomCapacity * 6),

  crystalPosBuf: new Float32Array(crystalGeomCapacity * 12),
  crystalNormBuf: new Int8Array(crystalGeomCapacity * 12),
  crystalColBuf: new Float32Array(crystalGeomCapacity * 12),
  crystalIdxBuf: new Uint32Array(crystalGeomCapacity * 6),

  torchBuf: new Float32Array(256 * 3),
  maskBuffer: new Int32Array(16384),
  aoMaskBuffer: new Uint8Array(16384),
  activeViList: new Int32Array(1024),
  leafVoxelBuf: new Int32Array(4096 * 3),
  leafVisitedStamp: new Int32Array(65536),
  currentLeafStampId: 1,

  reusableHeightGrid: new Float32Array(MAX_SAMPLE_GRID),
  reusableActiveSlice: new Uint16Array(64 * 64 * 64),
  reusableLayerHasVoid: new Uint8Array(1024),
  reusableLayerHasBlocks: new Uint8Array(1024),
  reusableLayerBlockDiff: new Int32Array(1024),
  reusableLayerVoidDiff: new Int32Array(1024),
  reusableBorderSlice: new Uint16Array(264 * 528),

  hasAnyCustomModel: false,
  hasCustomBlockTiles: false,
};

export const geomCounters = {
  pIdx: 0,
  nIdx: 0,
  uvIdx: 0,
  cIdx: 0,
  tIdx: 0,
  iIdx: 0,
  indexOffset: 0,
  quadCount: 0,
  hasVolcanoEruptionInChunk: false,
};

export const waterCounters = {
  wpIdx: 0,
  wnIdx: 0,
  wuvIdx: 0,
  wiIdx: 0,
  waterIndexOffset: 0,
  waterQuadCount: 0,
};

export const portalCounters = {
  ppIdx: 0,
  pnIdx: 0,
  puvIdx: 0,
  piIdx: 0,
  portalIndexOffset: 0,
  portalQuadCount: 0,
};

export const crystalCounters = {
  cpIdx: 0,
  cnIdx: 0,
  ccIdx: 0,
  ciIdx: 0,
  crystalIndexOffset: 0,
  crystalQuadCount: 0,
};

export function resetStep6GeometryCounters(): void {
  geomCounters.pIdx = 0;
  geomCounters.nIdx = 0;
  geomCounters.uvIdx = 0;
  geomCounters.cIdx = 0;
  geomCounters.tIdx = 0;
  geomCounters.iIdx = 0;
  geomCounters.indexOffset = 0;
  geomCounters.quadCount = 0;
  geomCounters.hasVolcanoEruptionInChunk = false;

  waterCounters.wpIdx = 0;
  waterCounters.wnIdx = 0;
  waterCounters.wuvIdx = 0;
  waterCounters.wiIdx = 0;
  waterCounters.waterIndexOffset = 0;
  waterCounters.waterQuadCount = 0;

  portalCounters.ppIdx = 0;
  portalCounters.pnIdx = 0;
  portalCounters.puvIdx = 0;
  portalCounters.piIdx = 0;
  portalCounters.portalIndexOffset = 0;
  portalCounters.portalQuadCount = 0;

  crystalCounters.cpIdx = 0;
  crystalCounters.cnIdx = 0;
  crystalCounters.ccIdx = 0;
  crystalCounters.ciIdx = 0;
  crystalCounters.crystalIndexOffset = 0;
  crystalCounters.crystalQuadCount = 0;
}

export function ensureFaceCapacity(quadsNeeded: number): void {
  if (quadsNeeded > geomCapacity) {
    geomCapacity = Math.max(geomCapacity * 2, quadsNeeded + 8192);
    const nextPos = new Float32Array(geomCapacity * 12);
    nextPos.set(workerBufs.posBuf);
    workerBufs.posBuf = nextPos;

    const nextNorm = new Int8Array(geomCapacity * 12);
    nextNorm.set(workerBufs.normBuf);
    workerBufs.normBuf = nextNorm;

    const nextUv = new Float32Array(geomCapacity * 8);
    nextUv.set(workerBufs.uvBuf);
    workerBufs.uvBuf = nextUv;

    const nextCol = new Float32Array(geomCapacity * 12);
    nextCol.set(workerBufs.colBuf);
    workerBufs.colBuf = nextCol;

    const nextTile = new Uint16Array(geomCapacity * 4);
    nextTile.set(workerBufs.tileBuf);
    workerBufs.tileBuf = nextTile;

    const nextIdx = new Uint32Array(geomCapacity * 6);
    nextIdx.set(workerBufs.idxBuf);
    workerBufs.idxBuf = nextIdx;

    const nextBucket = new Uint8Array(geomCapacity);
    nextBucket.set(workerBufs.quadBucketBuf);
    workerBufs.quadBucketBuf = nextBucket;
  }
}

export function ensureWaterCapacity(quadsNeeded: number): void {
  if (quadsNeeded > waterGeomCapacity) {
    waterGeomCapacity = Math.max(waterGeomCapacity * 2, quadsNeeded + 2048);
    const nextPos = new Float32Array(waterGeomCapacity * 12);
    nextPos.set(workerBufs.waterPosBuf);
    workerBufs.waterPosBuf = nextPos;

    const nextNorm = new Int8Array(waterGeomCapacity * 12);
    nextNorm.set(workerBufs.waterNormBuf);
    workerBufs.waterNormBuf = nextNorm;

    const nextUv = new Float32Array(waterGeomCapacity * 8);
    nextUv.set(workerBufs.waterUvBuf);
    workerBufs.waterUvBuf = nextUv;

    const nextIdx = new Uint32Array(waterGeomCapacity * 6);
    nextIdx.set(workerBufs.waterIdxBuf);
    workerBufs.waterIdxBuf = nextIdx;
  }
}

export function ensurePortalCapacity(quadsNeeded: number): void {
  if (quadsNeeded > portalGeomCapacity) {
    portalGeomCapacity = Math.max(portalGeomCapacity * 2, quadsNeeded + 256);
    const nextPos = new Float32Array(portalGeomCapacity * 12);
    nextPos.set(workerBufs.portalPosBuf);
    workerBufs.portalPosBuf = nextPos;

    const nextNorm = new Int8Array(portalGeomCapacity * 12);
    nextNorm.set(workerBufs.portalNormBuf);
    workerBufs.portalNormBuf = nextNorm;

    const nextUv = new Float32Array(portalGeomCapacity * 8);
    nextUv.set(workerBufs.portalUvBuf);
    workerBufs.portalUvBuf = nextUv;

    const nextIdx = new Uint32Array(portalGeomCapacity * 6);
    nextIdx.set(workerBufs.portalIdxBuf);
    workerBufs.portalIdxBuf = nextIdx;
  }
}

export function ensureCrystalCapacity(quadsNeeded: number): void {
  if (quadsNeeded > crystalGeomCapacity) {
    crystalGeomCapacity = Math.max(crystalGeomCapacity * 2, quadsNeeded + 512);
    const nextPos = new Float32Array(crystalGeomCapacity * 12);
    nextPos.set(workerBufs.crystalPosBuf);
    workerBufs.crystalPosBuf = nextPos;

    const nextNorm = new Int8Array(crystalGeomCapacity * 12);
    nextNorm.set(workerBufs.crystalNormBuf);
    workerBufs.crystalNormBuf = nextNorm;

    const nextCol = new Float32Array(crystalGeomCapacity * 12);
    nextCol.set(workerBufs.crystalColBuf);
    workerBufs.crystalColBuf = nextCol;

    const nextIdx = new Uint32Array(crystalGeomCapacity * 6);
    nextIdx.set(workerBufs.crystalIdxBuf);
    workerBufs.crystalIdxBuf = nextIdx;
  }
}

export function ensureSliceMaskCapacity(size: number): void {
  if (workerBufs.maskBuffer.length < size) {
    workerBufs.maskBuffer = new Int32Array(size);
    workerBufs.aoMaskBuffer = new Uint8Array(size);
  }
}

export function ensureActiveViCapacity(vSpan: number): void {
  if (workerBufs.activeViList.length < vSpan) {
    workerBufs.activeViList = new Int32Array(vSpan + 64);
  }
}

export function ensureLeafVoxelCapacity(neededVoxels: number): void {
  const neededInts = neededVoxels * 3;
  if (neededInts > workerBufs.leafVoxelBuf.length) {
    const next = new Int32Array(Math.max(workerBufs.leafVoxelBuf.length * 2, neededInts + 1024));
    next.set(workerBufs.leafVoxelBuf);
    workerBufs.leafVoxelBuf = next;
  }
}

export function ensureTorchCapacity(neededFloats: number): void {
  if (neededFloats > workerBufs.torchBuf.length) {
    const next = new Float32Array(Math.max(workerBufs.torchBuf.length * 2, neededFloats + 128));
    next.set(workerBufs.torchBuf);
    workerBufs.torchBuf = next;
  }
}

// =========================================================================
// COMPACT COLUMN DATA CACHE & SCRATCH STRUCTURES
// =========================================================================
export const MAX_COLUMNS = 4096; // 64 * 64
export const colSurfaceY = new Int16Array(MAX_COLUMNS);
export const colSurfaceBlock = new Uint16Array(MAX_COLUMNS);
export const colSubsurfaceBlock = new Uint16Array(MAX_COLUMNS);
export const colSubsoilBlock = new Uint16Array(MAX_COLUMNS);
export const colRockBlock = new Uint16Array(MAX_COLUMNS);
export const colFlora = new Uint16Array(MAX_COLUMNS);
export const colTemp = new Float32Array(MAX_COLUMNS);
export const colHumidity = new Float32Array(MAX_COLUMNS);
export const colPrecip = new Float32Array(MAX_COLUMNS);
export const colTreeDensity = new Float32Array(MAX_COLUMNS);
export const colCascadeWater = new Uint8Array(MAX_COLUMNS);
export const colBiomes: BiomeState[] = new Array(MAX_COLUMNS);

export const reusableGeoGrid: Array<ReturnType<typeof getGlobalGeography>> = new Array(MAX_SAMPLE_GRID);
for (let i = 0; i < MAX_SAMPLE_GRID; i++) {
  reusableGeoGrid[i] = {
    continentalMask: 0,
    inlandDistance: 0,
    oceanDistance: 0,
    isOcean: false,
    isBeach: false,
    isCoastalLand: false,
    mountainInfluence: 0,
    mountainCore: 0,
    plateauInfluence: 0,
    hillInfluence: 0,
    valleyInfluence: 0,
    riverInfluence: 0,
    canyonInfluence: 0,
    lakeInfluence: 0,
    ravineInfluence: 0,
    terrainPotential: 0,
  };
}
export const coarseGeoGrid: Array<ReturnType<typeof getGlobalGeography>> = new Array(20 * 20);
export const reusableCaveGrid: Array<ColumnSubterraneanProfile> = new Array(MAX_SAMPLE_GRID);
for (let i = 0; i < MAX_SAMPLE_GRID; i++) {
  reusableCaveGrid[i] = {
    hasCaves: false,
    minCaveY: Infinity,
    maxCaveY: -Infinity,
    province: 'SEDIMENTARY_STRATA',
    chambers: [],
    passages: [],
    fissures: [],
    entrances: [],
  };
}
export const reusableInfernoGrid: Array<InfernoColumnSample> = new Array(MAX_SAMPLE_GRID);
export const reusableWarpXGrid = new Float32Array(MAX_SAMPLE_GRID);
export const reusableWarpZGrid = new Float32Array(MAX_SAMPLE_GRID);
export const reusableRoughnessGrid = new Float32Array(MAX_SAMPLE_GRID);
export const reusableBorderIce = new Uint8Array(MAX_SAMPLE_GRID);

export const workerScratchClimate: ClimateState = {
  latitude: 0,
  baseTemperature: 0,
  geographicTemperature: 0,
  temperature: 0,
  temperatureZone: 'MILD',
  season: 'summer',
  humidity: 0,
  precipitation: 0,
  elevation: 0,
  oceanInfluence: 0,
  rainfallShadow: 0,
  slope: 0,
  seasonModifier: 0,
  waterAvailability: 0,
  aridity: 0,
  drainage: 0,
  coldStress: 0,
  windwardMoisture: 0,
  inlandDistance: 0,
  physicalHeight: 0,
  isWetlandPotential: false,
  baseTemperatureCelsius: 0,
  geographicTemperatureCelsius: 0,
  temperatureCelsius: 0,
  seasonalDeltaCelsius: 0,
  altitudeCoolingCelsius: 0,
  thermalBand: 'TEMPERATE',
  thermalBandLabelPt: '',
  cycleDay: 0,
  eligibleForSnow: false,
  eligibleForSurfaceIce: false,
};
export const workerScratchCaveNoise = { warpX: 0, warpZ: 0, roughness: 0 };
export const workerProceduralFireCoords: number[] = [];
export const workerProceduralCorpseCoords: number[] = [];
export const workerCrystalVoxelCoords: number[] = [];
export const workerPortalVoxelCoords: number[] = [];

export interface WorkerTorchLightSource {
  x: number;
  y: number;
  z: number;
  isFire: boolean;
  isCrystal?: boolean;
  r?: number;
  g?: number;
  b?: number;
}
const workerTorchLightPool: WorkerTorchLightSource[] = [];
export const workerTorchLightSources: WorkerTorchLightSource[] = [];
export function pushWorkerTorchLight(
  x: number,
  y: number,
  z: number,
  isFire: boolean,
  isCrystal: boolean,
  r: number,
  g: number,
  b: number
): void {
  const idx = workerTorchLightSources.length;
  let slot = workerTorchLightPool[idx];
  if (!slot) {
    slot = { x: 0, y: 0, z: 0, isFire: false };
    workerTorchLightPool[idx] = slot;
  }
  slot.x = x;
  slot.y = y;
  slot.z = z;
  slot.isFire = isFire;
  slot.isCrystal = isCrystal;
  slot.r = r;
  slot.g = g;
  slot.b = b;
  workerTorchLightSources.push(slot);
}

export const EMPTY_VEG_GEOM_CONFIG: Record<string, any> = {};
export const workerVegConfigSlotCache = new WeakMap<Record<string, any>, Record<string, any>[]>();
export const reusableBorderColReady = new Uint8Array(264);
export const colLavaTopWy = new Int16Array(68 * 68);
export const vtxLavaWy = new Int16Array(66 * 66);
export const vtxLavaHDist = new Float32Array(66 * 66);
export const vtxLavaSrcLx = new Int8Array(66 * 66);
export const vtxLavaSrcLz = new Int8Array(66 * 66);

export function slicePackedIndices(
  buf: Uint32Array,
  count: number,
  maxVertexOffset: number
): Uint16Array | Uint32Array {
  if (count === 0) return new Uint16Array(0);
  if (maxVertexOffset <= 65535) {
    const out = new Uint16Array(count);
    for (let i = 0; i < count; i++) out[i] = buf[i];
    return out;
  }
  return buf.slice(0, count);
}

export function applyBlockTileOverrides(tiles: Record<string, { tileTop?: number; tileBottom?: number; tileSide?: number }> | undefined): void {
  let hasTileEntries = false;
  if (tiles && typeof tiles === 'object') {
    for (const _k in tiles) {
      hasTileEntries = true;
      break;
    }
  }
  if (workerBufs.hasCustomBlockTiles) {
    for (let blkId = 0; blkId < MAX_BLOCK_ID; blkId++) {
      const def = BLOCK_DEFS[blkId];
      if (IS_LAVA[blkId] === 1) {
        TILE_TOP[blkId] = 501;
        TILE_BOTTOM[blkId] = 501;
        TILE_SIDE[blkId] = 501;
      } else if (def) {
        TILE_TOP[blkId] = def.tileTop;
        TILE_BOTTOM[blkId] = def.tileBottom;
        TILE_SIDE[blkId] = def.tileSide;
      }
    }
    workerBufs.hasCustomBlockTiles = false;
  }
  if (hasTileEntries && tiles) {
    for (const key of Object.keys(tiles)) {
      const blkId = Number(key);
      const entry = tiles[key];
      if (blkId > 0 && blkId < MAX_BLOCK_ID && entry) {
        if (typeof entry.tileTop === 'number') TILE_TOP[blkId] = entry.tileTop;
        if (typeof entry.tileBottom === 'number') TILE_BOTTOM[blkId] = entry.tileBottom;
        if (typeof entry.tileSide === 'number') TILE_SIDE[blkId] = entry.tileSide;
        workerBufs.hasCustomBlockTiles = true;
      }
    }
  }
}

export function applyCustomModelsUpdate(models: Record<number, CustomWorkerBox[]> | undefined): void {
  HAS_CUSTOM_MODEL.fill(0);
  workerBufs.hasAnyCustomModel = false;
  for (const prevKey of Object.keys(customModelsMap)) {
    const prevId = Number(prevKey);
    delete customModelsMap[prevId];
    if (prevId > 0 && prevId < MAX_BLOCK_ID) {
      const isFlora = isFloraBlock(prevId);
      const isW = IS_WATER[prevId] === 1;
      const isP = IS_PORTAL_BLOCK[prevId] === 1;
      IS_CUBIC_EMPTY_OR_FLORA[prevId] =
        prevId === ID_TORCH || isW || isP || isFlora || isCustom3DModelBlock(prevId) || !!vegetationRenderMap[prevId] ? 1 : 0;
      refreshDerivedMeshLuts(prevId);
    }
  }

  if (models) {
    for (const key of Object.keys(models)) {
      const blkId = Number(key);
      if (Array.isArray(models[blkId]) && models[blkId].length > 0) {
        customModelsMap[blkId] = models[blkId];
        if (blkId < MAX_BLOCK_ID) {
          IS_CUBIC_EMPTY_OR_FLORA[blkId] = 1;
          HAS_CUSTOM_MODEL[blkId] = 1;
          refreshDerivedMeshLuts(blkId);
          workerBufs.hasAnyCustomModel = true;
        }
      }
    }
  }
}

export function applyVegetationDefinitionsUpdate(defs: Record<number, SerializableVegetationDefinition> | undefined): void {
  if (!defs) return;
  for (const key of Object.keys(defs)) {
    const blkId = Number(key);
    vegetationRenderMap[blkId] = defs[blkId];
    if (blkId < MAX_BLOCK_ID) {
      IS_CUBIC_EMPTY_OR_FLORA[blkId] = 1;
      refreshDerivedMeshLuts(blkId);
    }
  }
}
