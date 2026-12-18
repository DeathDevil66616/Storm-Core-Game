import { CHUNK_SIZE, MIN_WORLD_Y, SEA_LEVEL_Y } from '../procedural';
import { getBambooStalkHeight } from '../vegetation';
import { BLOCK_DEFS, isCorpsePartBlock } from '../BlockRegistry';
import {
  emitVolumetricBoxesGeometry,
  emitProceduralBranchesGeometry,
  emitProcedural3DGeometry,
  emit3DFlowerGeometry,
  emit3DGrassGeometry,
  emit3DFernGeometry,
  emit3DDeadBushGeometry,
  emit3DCactusGeometry,
  emit3DCaneAndBambooGeometry,
  emit3DMushroomGeometry,
  emit3DLilyPadGeometry,
  emit3DRockOrnamentGeometry,
  emit3DMossOrnamentGeometry,
  emit3DStumpOrnamentGeometry,
  emit3DSaplingGeometry,
  emit3DFloweringBushGeometry,
  emit3DDripleafGeometry,
  emit3DLeafLitterGeometry,
  emitVoxelFallbackGeometry,
  QuadVertexConsumer,
  GeometryEmissionContext,
} from '../renderables/GeometryStrategies';
import {
  EMPTY_VEG_GEOM_CONFIG,
  HAS_CUSTOM_MODEL,
  ID_ABYSSAL_MEDIUM_GRASS,
  ID_ABYSSAL_SHORT_GRASS,
  ID_ABYSSAL_TALL_GRASS,
  ID_BAMBOO,
  ID_CAMPFIRE,
  ID_CAMPING_TENT,
  ID_CRIMSON_MEDIUM_GRASS,
  ID_CRIMSON_SHORT_GRASS,
  ID_CRIMSON_TALL_GRASS,
  ID_FIRE,
  ID_MINI_VOLCANO,
  ID_VOLCANO_ERUPTING_LAVA,
  IS_CUBIC_EMPTY_OR_FLORA,
  TILE_SIDE,
  colFlora,
  colSurfaceBlock,
  colSurfaceY,
  customModelsMap,
  ensureFaceCapacity,
  geomCounters,
  isCustom3DModelBlock,
  reusableInfernoGrid,
  vegetationRenderMap,
  workerBufs,
  workerProceduralCorpseCoords,
  workerProceduralFireCoords,
  workerTorchLightSources,
  workerVegConfigSlotCache,
} from './WorkerConstantsAndBuffers';
import {
  emitCorpsePartGeometry,
  emitMiniVolcanoGeometry,
  emitVolcanoEruptingLavaStreams,
} from './CorpseAndVolcanoGeometry';

let curFlWx = 0;
let curFlWy = 0;
let curFlWz = 0;
let curFlS = 1;
let curFlR = 1.0;
let curFlG = 1.0;
let curFlB = 1.0;

function resetCurFlColor(): void {
  curFlR = 1.0;
  curFlG = 1.0;
  curFlB = 1.0;
}

function addFloraBox(
  rx0: number, rx1: number,
  ry0: number, ry1: number,
  rz0: number, rz1: number,
  tileId: number,
  rMult: number = 1.0, gMult: number = 1.0, bMult: number = 1.0,
  omitBottom: boolean = true
): void {
  ensureFaceCapacity(geomCounters.quadCount + 6);
  const { posBuf, normBuf, uvBuf, colBuf, tileBuf, idxBuf } = workerBufs;
  let { pIdx, nIdx, uvIdx, cIdx, tIdx, iIdx, indexOffset, quadCount } = geomCounters;

  const bx0 = curFlWx + rx0 * curFlS;
  const bx1 = curFlWx + rx1 * curFlS;
  const by0 = curFlWy + ry0 * curFlS;
  const by1 = curFlWy + ry1 * curFlS;
  const bz0 = curFlWz + rz0 * curFlS;
  const bz1 = curFlWz + rz1 * curFlS;

  // Top (+Y)
  posBuf[pIdx++] = bx0; posBuf[pIdx++] = by1; posBuf[pIdx++] = bz0;
  posBuf[pIdx++] = bx0; posBuf[pIdx++] = by1; posBuf[pIdx++] = bz1;
  posBuf[pIdx++] = bx1; posBuf[pIdx++] = by1; posBuf[pIdx++] = bz1;
  posBuf[pIdx++] = bx1; posBuf[pIdx++] = by1; posBuf[pIdx++] = bz0;
  normBuf[nIdx++] = 0; normBuf[nIdx++] = 127; normBuf[nIdx++] = 0;
  normBuf[nIdx++] = 0; normBuf[nIdx++] = 127; normBuf[nIdx++] = 0;
  normBuf[nIdx++] = 0; normBuf[nIdx++] = 127; normBuf[nIdx++] = 0;
  normBuf[nIdx++] = 0; normBuf[nIdx++] = 127; normBuf[nIdx++] = 0;
  uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = 0;
  uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = 1;
  uvBuf[uvIdx++] = 1; uvBuf[uvIdx++] = 1;
  uvBuf[uvIdx++] = 1; uvBuf[uvIdx++] = 0;
  colBuf[cIdx++] = curFlR * rMult; colBuf[cIdx++] = curFlG * gMult; colBuf[cIdx++] = curFlB * bMult;
  colBuf[cIdx++] = curFlR * rMult; colBuf[cIdx++] = curFlG * gMult; colBuf[cIdx++] = curFlB * bMult;
  colBuf[cIdx++] = curFlR * rMult; colBuf[cIdx++] = curFlG * gMult; colBuf[cIdx++] = curFlB * bMult;
  colBuf[cIdx++] = curFlR * rMult; colBuf[cIdx++] = curFlG * gMult; colBuf[cIdx++] = curFlB * bMult;
  tileBuf[tIdx++] = tileId; tileBuf[tIdx++] = tileId; tileBuf[tIdx++] = tileId; tileBuf[tIdx++] = tileId;
  idxBuf[iIdx++] = indexOffset; idxBuf[iIdx++] = indexOffset + 1; idxBuf[iIdx++] = indexOffset + 2;
  idxBuf[iIdx++] = indexOffset; idxBuf[iIdx++] = indexOffset + 2; idxBuf[iIdx++] = indexOffset + 3;
  indexOffset += 4; quadCount++;

  // East (+X)
  posBuf[pIdx++] = bx1; posBuf[pIdx++] = by0; posBuf[pIdx++] = bz0;
  posBuf[pIdx++] = bx1; posBuf[pIdx++] = by1; posBuf[pIdx++] = bz0;
  posBuf[pIdx++] = bx1; posBuf[pIdx++] = by1; posBuf[pIdx++] = bz1;
  posBuf[pIdx++] = bx1; posBuf[pIdx++] = by0; posBuf[pIdx++] = bz1;
  normBuf[nIdx++] = 127; normBuf[nIdx++] = 0; normBuf[nIdx++] = 0;
  normBuf[nIdx++] = 127; normBuf[nIdx++] = 0; normBuf[nIdx++] = 0;
  normBuf[nIdx++] = 127; normBuf[nIdx++] = 0; normBuf[nIdx++] = 0;
  normBuf[nIdx++] = 127; normBuf[nIdx++] = 0; normBuf[nIdx++] = 0;
  uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = 0;
  uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = 1;
  uvBuf[uvIdx++] = 1; uvBuf[uvIdx++] = 1;
  uvBuf[uvIdx++] = 1; uvBuf[uvIdx++] = 0;
  const eR = curFlR * rMult * 0.85, eG = curFlG * gMult * 0.85, eB = curFlB * bMult * 0.85;
  colBuf[cIdx++] = eR; colBuf[cIdx++] = eG; colBuf[cIdx++] = eB;
  colBuf[cIdx++] = eR; colBuf[cIdx++] = eG; colBuf[cIdx++] = eB;
  colBuf[cIdx++] = eR; colBuf[cIdx++] = eG; colBuf[cIdx++] = eB;
  colBuf[cIdx++] = eR; colBuf[cIdx++] = eG; colBuf[cIdx++] = eB;
  tileBuf[tIdx++] = tileId; tileBuf[tIdx++] = tileId; tileBuf[tIdx++] = tileId; tileBuf[tIdx++] = tileId;
  idxBuf[iIdx++] = indexOffset; idxBuf[iIdx++] = indexOffset + 1; idxBuf[iIdx++] = indexOffset + 2;
  idxBuf[iIdx++] = indexOffset; idxBuf[iIdx++] = indexOffset + 2; idxBuf[iIdx++] = indexOffset + 3;
  indexOffset += 4; quadCount++;

  // West (-X)
  posBuf[pIdx++] = bx0; posBuf[pIdx++] = by0; posBuf[pIdx++] = bz1;
  posBuf[pIdx++] = bx0; posBuf[pIdx++] = by1; posBuf[pIdx++] = bz1;
  posBuf[pIdx++] = bx0; posBuf[pIdx++] = by1; posBuf[pIdx++] = bz0;
  posBuf[pIdx++] = bx0; posBuf[pIdx++] = by0; posBuf[pIdx++] = bz0;
  normBuf[nIdx++] = -127; normBuf[nIdx++] = 0; normBuf[nIdx++] = 0;
  normBuf[nIdx++] = -127; normBuf[nIdx++] = 0; normBuf[nIdx++] = 0;
  normBuf[nIdx++] = -127; normBuf[nIdx++] = 0; normBuf[nIdx++] = 0;
  normBuf[nIdx++] = -127; normBuf[nIdx++] = 0; normBuf[nIdx++] = 0;
  uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = 0;
  uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = 1;
  uvBuf[uvIdx++] = 1; uvBuf[uvIdx++] = 1;
  uvBuf[uvIdx++] = 1; uvBuf[uvIdx++] = 0;
  const wR = curFlR * rMult * 0.78, wG = curFlG * gMult * 0.78, wB = curFlB * bMult * 0.78;
  colBuf[cIdx++] = wR; colBuf[cIdx++] = wG; colBuf[cIdx++] = wB;
  colBuf[cIdx++] = wR; colBuf[cIdx++] = wG; colBuf[cIdx++] = wB;
  colBuf[cIdx++] = wR; colBuf[cIdx++] = wG; colBuf[cIdx++] = wB;
  colBuf[cIdx++] = wR; colBuf[cIdx++] = wG; colBuf[cIdx++] = wB;
  tileBuf[tIdx++] = tileId; tileBuf[tIdx++] = tileId; tileBuf[tIdx++] = tileId; tileBuf[tIdx++] = tileId;
  idxBuf[iIdx++] = indexOffset; idxBuf[iIdx++] = indexOffset + 1; idxBuf[iIdx++] = indexOffset + 2;
  idxBuf[iIdx++] = indexOffset; idxBuf[iIdx++] = indexOffset + 2; idxBuf[iIdx++] = indexOffset + 3;
  indexOffset += 4; quadCount++;

  // South (+Z)
  posBuf[pIdx++] = bx0; posBuf[pIdx++] = by0; posBuf[pIdx++] = bz1;
  posBuf[pIdx++] = bx1; posBuf[pIdx++] = by0; posBuf[pIdx++] = bz1;
  posBuf[pIdx++] = bx1; posBuf[pIdx++] = by1; posBuf[pIdx++] = bz1;
  posBuf[pIdx++] = bx0; posBuf[pIdx++] = by1; posBuf[pIdx++] = bz1;
  normBuf[nIdx++] = 0; normBuf[nIdx++] = 0; normBuf[nIdx++] = 127;
  normBuf[nIdx++] = 0; normBuf[nIdx++] = 0; normBuf[nIdx++] = 127;
  normBuf[nIdx++] = 0; normBuf[nIdx++] = 0; normBuf[nIdx++] = 127;
  normBuf[nIdx++] = 0; normBuf[nIdx++] = 0; normBuf[nIdx++] = 127;
  uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = 0;
  uvBuf[uvIdx++] = 1; uvBuf[uvIdx++] = 0;
  uvBuf[uvIdx++] = 1; uvBuf[uvIdx++] = 1;
  uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = 1;
  const sR = curFlR * rMult * 0.90, sG = curFlG * gMult * 0.90, sB = curFlB * bMult * 0.90;
  colBuf[cIdx++] = sR; colBuf[cIdx++] = sG; colBuf[cIdx++] = sB;
  colBuf[cIdx++] = sR; colBuf[cIdx++] = sG; colBuf[cIdx++] = sB;
  colBuf[cIdx++] = sR; colBuf[cIdx++] = sG; colBuf[cIdx++] = sB;
  colBuf[cIdx++] = sR; colBuf[cIdx++] = sG; colBuf[cIdx++] = sB;
  tileBuf[tIdx++] = tileId; tileBuf[tIdx++] = tileId; tileBuf[tIdx++] = tileId; tileBuf[tIdx++] = tileId;
  idxBuf[iIdx++] = indexOffset; idxBuf[iIdx++] = indexOffset + 1; idxBuf[iIdx++] = indexOffset + 2;
  idxBuf[iIdx++] = indexOffset; idxBuf[iIdx++] = indexOffset + 2; idxBuf[iIdx++] = indexOffset + 3;
  indexOffset += 4; quadCount++;

  // North (-Z)
  posBuf[pIdx++] = bx1; posBuf[pIdx++] = by0; posBuf[pIdx++] = bz0;
  posBuf[pIdx++] = bx0; posBuf[pIdx++] = by0; posBuf[pIdx++] = bz0;
  posBuf[pIdx++] = bx0; posBuf[pIdx++] = by1; posBuf[pIdx++] = bz0;
  posBuf[pIdx++] = bx1; posBuf[pIdx++] = by1; posBuf[pIdx++] = bz0;
  normBuf[nIdx++] = 0; normBuf[nIdx++] = 0; normBuf[nIdx++] = -127;
  normBuf[nIdx++] = 0; normBuf[nIdx++] = 0; normBuf[nIdx++] = -127;
  normBuf[nIdx++] = 0; normBuf[nIdx++] = 0; normBuf[nIdx++] = -127;
  normBuf[nIdx++] = 0; normBuf[nIdx++] = 0; normBuf[nIdx++] = -127;
  uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = 0;
  uvBuf[uvIdx++] = 1; uvBuf[uvIdx++] = 0;
  uvBuf[uvIdx++] = 1; uvBuf[uvIdx++] = 1;
  uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = 1;
  const nR = curFlR * rMult * 0.82, nG = curFlG * gMult * 0.82, nB = curFlB * bMult * 0.82;
  colBuf[cIdx++] = nR; colBuf[cIdx++] = nG; colBuf[cIdx++] = nB;
  colBuf[cIdx++] = nR; colBuf[cIdx++] = nG; colBuf[cIdx++] = nB;
  colBuf[cIdx++] = nR; colBuf[cIdx++] = nG; colBuf[cIdx++] = nB;
  colBuf[cIdx++] = nR; colBuf[cIdx++] = nG; colBuf[cIdx++] = nB;
  tileBuf[tIdx++] = tileId; tileBuf[tIdx++] = tileId; tileBuf[tIdx++] = tileId; tileBuf[tIdx++] = tileId;
  idxBuf[iIdx++] = indexOffset; idxBuf[iIdx++] = indexOffset + 1; idxBuf[iIdx++] = indexOffset + 2;
  idxBuf[iIdx++] = indexOffset; idxBuf[iIdx++] = indexOffset + 2; idxBuf[iIdx++] = indexOffset + 3;
  indexOffset += 4; quadCount++;

  if (!omitBottom) {
    // Bottom (-Y)
    posBuf[pIdx++] = bx0; posBuf[pIdx++] = by0; posBuf[pIdx++] = bz1;
    posBuf[pIdx++] = bx0; posBuf[pIdx++] = by0; posBuf[pIdx++] = bz0;
    posBuf[pIdx++] = bx1; posBuf[pIdx++] = by0; posBuf[pIdx++] = bz0;
    posBuf[pIdx++] = bx1; posBuf[pIdx++] = by0; posBuf[pIdx++] = bz1;
    normBuf[nIdx++] = 0; normBuf[nIdx++] = -127; normBuf[nIdx++] = 0;
    normBuf[nIdx++] = 0; normBuf[nIdx++] = -127; normBuf[nIdx++] = 0;
    normBuf[nIdx++] = 0; normBuf[nIdx++] = -127; normBuf[nIdx++] = 0;
    normBuf[nIdx++] = 0; normBuf[nIdx++] = -127; normBuf[nIdx++] = 0;
    uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = 0;
    uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = 1;
    uvBuf[uvIdx++] = 1; uvBuf[uvIdx++] = 1;
    uvBuf[uvIdx++] = 1; uvBuf[uvIdx++] = 0;
    const bR = curFlR * rMult * 0.60, bG = curFlG * gMult * 0.60, bB = curFlB * bMult * 0.60;
    colBuf[cIdx++] = bR; colBuf[cIdx++] = bG; colBuf[cIdx++] = bB;
    colBuf[cIdx++] = bR; colBuf[cIdx++] = bG; colBuf[cIdx++] = bB;
    colBuf[cIdx++] = bR; colBuf[cIdx++] = bG; colBuf[cIdx++] = bB;
    colBuf[cIdx++] = bR; colBuf[cIdx++] = bG; colBuf[cIdx++] = bB;
    tileBuf[tIdx++] = tileId; tileBuf[tIdx++] = tileId; tileBuf[tIdx++] = tileId; tileBuf[tIdx++] = tileId;
    idxBuf[iIdx++] = indexOffset; idxBuf[iIdx++] = indexOffset + 1; idxBuf[iIdx++] = indexOffset + 2;
    idxBuf[iIdx++] = indexOffset; idxBuf[iIdx++] = indexOffset + 2; idxBuf[iIdx++] = indexOffset + 3;
    indexOffset += 4; quadCount++;
  }

  geomCounters.pIdx = pIdx;
  geomCounters.nIdx = nIdx;
  geomCounters.uvIdx = uvIdx;
  geomCounters.cIdx = cIdx;
  geomCounters.tIdx = tIdx;
  geomCounters.iIdx = iIdx;
  geomCounters.indexOffset = indexOffset;
  geomCounters.quadCount = quadCount;
}

const sharedFloraConsumer: QuadVertexConsumer = {
  addQuad: (
    p0x, p0y, p0z,
    p1x, p1y, p1z,
    p2x, p2y, p2z,
    p3x, p3y, p3z,
    nx, ny, nz,
    u0, v0,
    u1, v1,
    u2, v2,
    u3, v3,
    rMult, gMult, bMult,
    tId
  ) => {
    ensureFaceCapacity(geomCounters.quadCount + 1);
    const { posBuf, normBuf, uvBuf, colBuf, tileBuf, idxBuf } = workerBufs;
    let { pIdx, nIdx, uvIdx, cIdx, tIdx, iIdx, indexOffset, quadCount } = geomCounters;

    posBuf[pIdx++] = p0x; posBuf[pIdx++] = p0y; posBuf[pIdx++] = p0z;
    posBuf[pIdx++] = p1x; posBuf[pIdx++] = p1y; posBuf[pIdx++] = p1z;
    posBuf[pIdx++] = p2x; posBuf[pIdx++] = p2y; posBuf[pIdx++] = p2z;
    posBuf[pIdx++] = p3x; posBuf[pIdx++] = p3y; posBuf[pIdx++] = p3z;

    let fnx = nx, fny = ny, fnz = nz;
    let nLen = Math.hypot(fnx, fny, fnz);
    if (nLen < 1e-4) {
      const e1x = p1x - p0x, e1y = p1y - p0y, e1z = p1z - p0z;
      const e2x = p2x - p0x, e2y = p2y - p0y, e2z = p2z - p0z;
      fnx = e1y * e2z - e1z * e2y;
      fny = e1z * e2x - e1x * e2z;
      fnz = e1x * e2y - e1y * e2x;
      nLen = Math.hypot(fnx, fny, fnz);
    }
    if (nLen > 1e-5) {
      fnx /= nLen;
      fny /= nLen;
      fnz /= nLen;
    } else {
      fnx = 0;
      fny = 1;
      fnz = 0;
    }
    const qnx = Math.max(-127, Math.min(127, Math.round(fnx * 127)));
    const qny = Math.max(-127, Math.min(127, Math.round(fny * 127)));
    const qnz = Math.max(-127, Math.min(127, Math.round(fnz * 127)));
    normBuf[nIdx++] = qnx; normBuf[nIdx++] = qny; normBuf[nIdx++] = qnz;
    normBuf[nIdx++] = qnx; normBuf[nIdx++] = qny; normBuf[nIdx++] = qnz;
    normBuf[nIdx++] = qnx; normBuf[nIdx++] = qny; normBuf[nIdx++] = qnz;
    normBuf[nIdx++] = qnx; normBuf[nIdx++] = qny; normBuf[nIdx++] = qnz;

    uvBuf[uvIdx++] = u0; uvBuf[uvIdx++] = v0;
    uvBuf[uvIdx++] = u1; uvBuf[uvIdx++] = v1;
    uvBuf[uvIdx++] = u2; uvBuf[uvIdx++] = v2;
    uvBuf[uvIdx++] = u3; uvBuf[uvIdx++] = v3;

    const qR = curFlR * rMult;
    const qG = curFlG * gMult;
    const qB = curFlB * bMult;
    colBuf[cIdx++] = qR; colBuf[cIdx++] = qG; colBuf[cIdx++] = qB;
    colBuf[cIdx++] = qR; colBuf[cIdx++] = qG; colBuf[cIdx++] = qB;
    colBuf[cIdx++] = qR; colBuf[cIdx++] = qG; colBuf[cIdx++] = qB;
    colBuf[cIdx++] = qR; colBuf[cIdx++] = qG; colBuf[cIdx++] = qB;

    tileBuf[tIdx++] = tId; tileBuf[tIdx++] = tId; tileBuf[tIdx++] = tId; tileBuf[tIdx++] = tId;

    idxBuf[iIdx++] = indexOffset;
    idxBuf[iIdx++] = indexOffset + 1;
    idxBuf[iIdx++] = indexOffset + 2;
    idxBuf[iIdx++] = indexOffset;
    idxBuf[iIdx++] = indexOffset + 2;
    idxBuf[iIdx++] = indexOffset + 3;

    geomCounters.pIdx = pIdx;
    geomCounters.nIdx = nIdx;
    geomCounters.uvIdx = uvIdx;
    geomCounters.cIdx = cIdx;
    geomCounters.tIdx = tIdx;
    geomCounters.iIdx = iIdx;
    geomCounters.indexOffset = indexOffset + 4;
    geomCounters.quadCount = quadCount + 1;
  },
};

const sharedGeomCtx: GeometryEmissionContext = {
  bx: 0,
  by: 0,
  bz: 0,
  scale: 1,
  tileId: 0,
  rMult: 1.0,
  gMult: 1.0,
  bMult: 1.0,
};

export function extractFloraAndCustomModels(params: {
  activeSlice: Uint16Array;
  dimsX: number;
  dimsZ: number;
  minLy: number;
  maxLy: number;
  strideY: number;
  strideZ: number;
  gridStrideX: number;
  lod: number;
  startX: number;
  startZ: number;
  gridBaseWorldY: number;
  gridYOffset: number;
  bedrockY: number;
  isInferno: boolean;
  effectiveVegetationEnabled: boolean;
  modifiedBlocks?: Record<string, number | string>;
  localModBlocks: Array<{ wx: number; wy: number; wz: number; bType: number }>;
  localFloraClusters: Map<string, [number, number, number, number]> | null;
  getBlock: (lx: number, ly: number, lz: number) => number;
}): void {
  const {
    activeSlice,
    dimsX,
    dimsZ,
    minLy,
    maxLy,
    strideY,
    strideZ,
    gridStrideX,
    lod,
    startX,
    startZ,
    gridBaseWorldY,
    gridYOffset,
    bedrockY,
    isInferno,
    effectiveVegetationEnabled,
    modifiedBlocks,
    localModBlocks,
    localFloraClusters,
    getBlock,
  } = params;

  if (lod > 4) return;

  const torchLightSources = workerTorchLightSources;
  const proceduralCorpseCoords = workerProceduralCorpseCoords;
  const proceduralFireCoords = workerProceduralFireCoords;

  const renderFlora3DModel = (
    lx: number,
    ly: number,
    lz: number,
    block: number,
    subSlotIndex: number = -1
  ) => {
    const tile = TILE_SIDE[block];
    const wx = lx * lod;
    const wy = ly * lod + gridYOffset;
    const wz = lz * lod;
    const s = lod;

    let flR = 1.0;
    let flG = 1.0;
    let flB = 1.0;

    if (torchLightSources.length > 0) {
      const fcX = wx + s * 0.5;
      const fcY = wy + s * 0.5;
      const fcZ = wz + s * 0.5;

      for (let t = 0; t < torchLightSources.length; t++) {
        const src = torchLightSources[t];
        const rad = src.isFire ? 13.0 : src.isCrystal ? 7.0 : 8.0;
        const radSq = src.isFire ? 169.0 : src.isCrystal ? 49.0 : 64.0;
        const dx = fcX - src.x;
        if (dx > rad || dx < -rad) continue;
        const dy = fcY - src.y;
        if (dy > rad || dy < -rad) continue;
        const dz = fcZ - src.z;
        if (dz > rad || dz < -rad) continue;

        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < radSq) {
          const dist = Math.sqrt(distSq);
          const atten = Math.max(0, 1.0 - dist / rad);
          const atten2 = atten * atten;
          if (src.isFire) {
            flR += atten2 * 1.80;
            flG += atten2 * 1.12;
            flB += atten2 * 0.45;
          } else if (src.isCrystal) {
            flR += atten2 * (src.r ?? 0.6);
            flG += atten2 * (src.g ?? 0.6);
            flB += atten2 * (src.b ?? 0.7);
          } else {
            flR += atten2 * 1.45;
            flG += atten2 * 0.92;
            flB += atten2 * 0.38;
          }
        }
      }
      flR = Math.min(2.0, flR);
      flG = Math.min(2.0, flG);
      flB = Math.min(2.0, flB);
    }

    curFlWx = wx;
    curFlWy = wy;
    curFlWz = wz;
    curFlS = s;
    curFlR = flR;
    curFlG = flG;
    curFlB = flB;

    ensureFaceCapacity(geomCounters.quadCount + 24);

    // CAMINHO 1: CUSTOM 3D MODEL
    const cBoxes = customModelsMap[block];
    if (cBoxes && cBoxes.length > 0) {
      ensureFaceCapacity(geomCounters.quadCount + cBoxes.length * 6);
      for (let cb = 0; cb < cBoxes.length; cb++) {
        const bx = cBoxes[cb];
        addFloraBox(
          bx.rx0, bx.rx1,
          bx.ry0, bx.ry1,
          bx.rz0, bx.rz1,
          bx.tileId !== undefined ? bx.tileId : tile,
          bx.rMult ?? 1.0,
          bx.gMult ?? 1.0,
          bx.bMult ?? 1.0,
          bx.omitBottom ?? false
        );
      }
      return;
    }

    if (block === ID_CAMPFIRE || block === ID_CAMPING_TENT) {
      return;
    }

    // CAMINHO 2: DECOUPLED VEGETATION RENDER DEFINITION
    const vegDef = vegetationRenderMap[block];
    if (vegDef && vegDef.geometryStrategy) {
      const vTile = vegDef.tileId !== undefined ? vegDef.tileId : tile;
      const vTint = vegDef.tintMultiplier || [1.0, 1.0, 1.0];

      sharedGeomCtx.bx = wx;
      sharedGeomCtx.by = wy;
      sharedGeomCtx.bz = wz;
      sharedGeomCtx.scale = s;
      sharedGeomCtx.tileId = vTile;
      sharedGeomCtx.rMult = vTint[0];
      sharedGeomCtx.gMult = vTint[1];
      sharedGeomCtx.bMult = vTint[2];

      const baseCfg = vegDef.geometryConfig || EMPTY_VEG_GEOM_CONFIG;
      let cfgWithSlot = baseCfg;
      if (subSlotIndex >= 0) {
        let cachedSlots = workerVegConfigSlotCache.get(baseCfg);
        if (!cachedSlots) {
          cachedSlots = [];
          workerVegConfigSlotCache.set(baseCfg, cachedSlots);
        }
        cfgWithSlot = cachedSlots[subSlotIndex];
        if (!cfgWithSlot) {
          cfgWithSlot = { ...baseCfg, subSlotIndex };
          cachedSlots[subSlotIndex] = cfgWithSlot;
        }
      }

      let handled = false;
      switch (vegDef.geometryStrategy) {
        case 'PROCEDURAL_3D':
        case 'CROSS_QUAD':
        case 'TRIPLE_CROSS':
        case 'SPRITE_BILLBOARD':
          emitProcedural3DGeometry(sharedFloraConsumer, sharedGeomCtx, cfgWithSlot);
          handled = true;
          break;
        case 'VOLUMETRIC_BOXES':
          if (vegDef.geometryConfig?.boxes && vegDef.geometryConfig.boxes.length > 0) {
            emitVolumetricBoxesGeometry(sharedFloraConsumer, sharedGeomCtx, vegDef.geometryConfig.boxes);
            handled = true;
          }
          break;
        case 'PROCEDURAL_BRANCHES':
          emitProceduralBranchesGeometry(sharedFloraConsumer, sharedGeomCtx, vegDef.geometryConfig?.height ?? 0.56);
          handled = true;
          break;
        case 'VOXEL_FALLBACK':
          emitVoxelFallbackGeometry(sharedFloraConsumer, sharedGeomCtx);
          handled = true;
          break;
      }

      if (handled) return;
    }

    // CAMINHO 3: GEOMETRIA BOTÂNICA PROCEDURAL
    sharedGeomCtx.bx = wx;
    sharedGeomCtx.by = wy;
    sharedGeomCtx.bz = wz;
    sharedGeomCtx.scale = s;
    sharedGeomCtx.tileId = 610; // TILE_PROCEDURAL_3D_FLORA
    sharedGeomCtx.rMult = 1.0;
    sharedGeomCtx.gMult = 1.0;
    sharedGeomCtx.bMult = 1.0;

    const blkDefFallback = BLOCK_DEFS[block];
    const bName = blkDefFallback ? blkDefFallback.name.toLowerCase().replace(/\s+/g, '_') : '';

    if (block === 41 || bName === 'cactus') {
      emit3DCactusGeometry(sharedFloraConsumer, sharedGeomCtx, { height: 1.0 });
      return;
    }
    if (block === 353 || block === 354 || block === 355 || bName === 'waterlily' || bName === 'lily_pad') {
      emit3DLilyPadGeometry(sharedFloraConsumer, sharedGeomCtx);
      return;
    }
    if ((block >= 282 && block <= 288) || block === 363 || block === 364) {
      emit3DStumpOrnamentGeometry(sharedFloraConsumer, sharedGeomCtx);
      return;
    }
    if ((block >= 102 && block <= 105) || block === 112 || (block >= 1717 && block <= 1732) || bName.includes('pebble')) {
      emit3DRockOrnamentGeometry(sharedFloraConsumer, sharedGeomCtx);
      return;
    }
    if (bName === 'leaf_litter') {
      emit3DLeafLitterGeometry(sharedFloraConsumer, sharedGeomCtx);
      return;
    }
    if (block === 1581 || bName === 'planta_bioluminescente') {
      emit3DFlowerGeometry(sharedFloraConsumer, sharedGeomCtx, {
        flowerSpecies: 'torchflower',
        height: 0.42,
        isCrimson: true,
        subSlotIndex,
      });
      return;
    }
    if (bName.includes('dripleaf')) {
      emit3DDripleafGeometry(sharedFloraConsumer, sharedGeomCtx, { flowerSpecies: bName });
      return;
    }
    if (
      block === 46 ||
      (block >= 158 && block <= 160) ||
      (block >= 163 && block <= 168) ||
      (block >= 57 && block <= 65) ||
      bName === 'moss_carpet' ||
      bName === 'pale_moss_carpet' ||
      bName.includes('lichen')
    ) {
      emit3DMossOrnamentGeometry(sharedFloraConsumer, sharedGeomCtx);
      return;
    }

    const isAbyssalShortGrass = block === ID_ABYSSAL_SHORT_GRASS || block === ID_CRIMSON_SHORT_GRASS;
    const isAbyssalMediumGrass = block === ID_ABYSSAL_MEDIUM_GRASS || block === ID_CRIMSON_MEDIUM_GRASS;
    const isAbyssalTallGrass = block === ID_ABYSSAL_TALL_GRASS || block === ID_CRIMSON_TALL_GRASS;

    const isShortGrass = block === 36 || block === 182 || block === 183 || bName === 'short_grass' || bName === 'short_dry_grass';
    const isTallReedOrCane =
      block === 42 || block === 145 || block === 146 || block === 197 || block === 359 ||
      bName === 'sugar_cane' || bName === 'bamboo' || bName === 'bamboo_sapling' || bName.includes('cattail');
    const isSapling = block === 313 || block === 316 || block === 321 || block === 331 || bName.includes('sapling') || bName.includes('propagule');
    const isDryDeadShrub =
      block === 40 ||
      block === 205 ||
      block === 206 ||
      block === 207 ||
      block === 306 ||
      block === 308 ||
      bName === 'deadbush' ||
      bName === 'dead_bush' ||
      bName === 'dry_shrub' ||
      bName === 'desert_shrub' ||
      bName === 'thorn_shrub' ||
      bName === 'dry_scrub' ||
      bName === 'thorn_scrub';
    const isFloweringBush =
      bName === 'azalea' ||
      bName === 'flowering_azalea' ||
      bName === 'bush' ||
      bName === 'firefly_bush' ||
      bName === 'sweet_berry_bush' ||
      block === 211 ||
      block === 215 ||
      (!isDryDeadShrub &&
        ((block >= 203 && block <= 217 && block !== 216) ||
          block === 297 ||
          block === 305 ||
          block === 307 ||
          block === 311 ||
          block === 315 ||
          block === 322 ||
          block === 335 ||
          block === 336 ||
          bName.includes('shrub') ||
          bName.includes('scrub')));
    const isDenseShrubOrBush = isDryDeadShrub;

    const quadWidth = isAbyssalTallGrass
      ? 0.68
      : isAbyssalMediumGrass
        ? 0.56
        : isAbyssalShortGrass
          ? 0.44
          : isShortGrass
            ? 0.42
            : isDenseShrubOrBush
              ? 0.54
              : 0.24;
    const quadHeight = isAbyssalTallGrass
      ? 1.08
      : isAbyssalMediumGrass
        ? 0.72
        : isAbyssalShortGrass
          ? 0.44
          : isShortGrass
            ? 0.36
            : isTallReedOrCane
              ? 0.92
              : isSapling
                ? 0.62
                : isDenseShrubOrBush || isFloweringBush
                  ? 0.54
                  : 0.32;

    sharedGeomCtx.bx = wx;
    sharedGeomCtx.by = wy;
    sharedGeomCtx.bz = wz;
    sharedGeomCtx.scale = s;
    sharedGeomCtx.tileId = tile;
    sharedGeomCtx.rMult = 1.0;
    sharedGeomCtx.gMult = 1.0;
    sharedGeomCtx.bMult = 1.0;

    if (block === ID_MINI_VOLCANO) {
      emitMiniVolcanoGeometry({
        consumer: sharedFloraConsumer,
        block,
        startX,
        startZ,
        wx,
        wy,
        wz,
        s,
        resetColor: resetCurFlColor,
      });
      return;
    }

    if (isCorpsePartBlock(block)) {
      emitCorpsePartGeometry({
        consumer: sharedFloraConsumer,
        addBox: addFloraBox,
        block,
        lx,
        ly,
        lz,
        startX,
        startZ,
        wx,
        wy,
        wz,
        s,
        lod,
        getBlock,
      });
      return;
    }

    if (block === ID_FIRE) {
      resetCurFlColor();
      const cx = wx + 0.5 * s;
      const cz = wz + 0.5 * s;
      const y0 = wy;
      const y1 = wy + 3.36 * s;
      const halfW = 1.56 * s;

      const addRadialFireStarPlane = (angleRad: number, phaseR: number) => {
        const cosA = Math.cos(angleRad);
        const sinA = Math.sin(angleRad);
        const x0 = cx - cosA * halfW;
        const z0 = cz - sinA * halfW;
        const x1 = cx + cosA * halfW;
        const z1 = cz + sinA * halfW;
        const nG = -sinA * 0.5 + 0.5;
        const nB = cosA * 0.5 + 0.5;

        sharedFloraConsumer.addQuad(
          x0, y1, z0,
          x1, y1, z1,
          x1, y0, z1,
          x0, y0, z0,
          0, 1, 0,
          0, 1, 1, 1, 1, 0, 0, 0,
          phaseR, nG, nB,
          tile
        );
        sharedFloraConsumer.addQuad(
          x1, y1, z1,
          x0, y1, z0,
          x0, y0, z0,
          x1, y0, z1,
          0, 1, 0,
          1, 1, 0, 1, 0, 0, 1, 0,
          phaseR, nG, nB,
          tile
        );
      };

      addRadialFireStarPlane(0.0,            1.00);
      addRadialFireStarPlane(Math.PI * 0.25, 0.95);
      addRadialFireStarPlane(Math.PI * 0.50, 0.90);
      addRadialFireStarPlane(Math.PI * 0.75, 0.85);
      return;
    }

    if (block === ID_VOLCANO_ERUPTING_LAVA) {
      emitVolcanoEruptingLavaStreams(sharedFloraConsumer, wx + 0.5 * s, wy, wz + 0.5 * s, 0, 0, resetCurFlColor);
      return;
    }

    if (isSapling) {
      emit3DSaplingGeometry(sharedFloraConsumer, sharedGeomCtx, { height: quadHeight, flowerSpecies: bName });
      return;
    }

    if (isFloweringBush) {
      emit3DFloweringBushGeometry(sharedFloraConsumer, sharedGeomCtx, { height: quadHeight, flowerSpecies: bName });
      return;
    }

    if (isDenseShrubOrBush) {
      emit3DDeadBushGeometry(sharedFloraConsumer, sharedGeomCtx, { height: quadHeight, width: quadWidth });
      return;
    }

    if (block === 38 || block === 39 || block === 196 || block === 200 || block === 296 || bName.includes('fern')) {
      emit3DFernGeometry(sharedFloraConsumer, sharedGeomCtx, {
        height: bName.includes('large') || block === 39 ? 0.70 : quadHeight,
        width: quadWidth,
      });
      return;
    }

    if (
      isAbyssalShortGrass || isAbyssalMediumGrass || isAbyssalTallGrass || isShortGrass || block === 37 ||
      bName.includes('grass') || bName.includes('seagrass') || bName.includes('kelp') || bName.includes('vine')
    ) {
      emit3DGrassGeometry(sharedFloraConsumer, sharedGeomCtx, {
        height: bName.includes('tall') ? 0.66 : quadHeight,
        width: quadWidth,
        isAbyssal: isAbyssalShortGrass || isAbyssalMediumGrass || isAbyssalTallGrass,
        isCrimson: block === ID_CRIMSON_SHORT_GRASS || block === ID_CRIMSON_MEDIUM_GRASS || block === ID_CRIMSON_TALL_GRASS,
        isDry: bName.includes('dry') || bName.includes('savanna') || bName.includes('steppe') || bName.includes('yellow'),
      });
      return;
    }

    if (isTallReedOrCane) {
      emit3DCaneAndBambooGeometry(sharedFloraConsumer, sharedGeomCtx, {
        height: quadHeight,
        flowerSpecies: block === 146 || block === 359 ? 'cattails' : bName,
      });
      return;
    }

    if ((block >= 169 && block <= 172) || bName.includes('mushroom') || bName.includes('fungus')) {
      emit3DMushroomGeometry(sharedFloraConsumer, sharedGeomCtx, {
        height: quadHeight,
        species: block === 170 || bName.includes('red') || bName.includes('crimson') ? 'red' : 'brown',
      });
      return;
    }

    const flSpecies = bName || 'poppy';
    emit3DFlowerGeometry(sharedFloraConsumer, sharedGeomCtx, {
      height: quadHeight,
      width: quadWidth,
      flowerSpecies: flSpecies,
      subSlotIndex,
    });
  };

  const renderFloraCell = (lx: number, ly: number, lz: number, fallbackBlock: number) => {
    if (localFloraClusters) {
      const worldX = startX + lx * lod;
      const worldY = gridBaseWorldY + ly * lod;
      const worldZ = startZ + lz * lod;
      const cluster = localFloraClusters.get(`${worldX},${worldY},${worldZ}`);
      if (cluster) {
        for (let q = 0; q < 4; q++) {
          const slotBlock = cluster[q];
          if (slotBlock > 0 && isCustom3DModelBlock(slotBlock)) {
            renderFlora3DModel(lx, ly, lz, slotBlock, q);
          }
        }
        return;
      }
    }
    renderFlora3DModel(lx, ly, lz, fallbackBlock, -1);
  };

  // 0. Giant Volcano Eruption Fragments
  if (isInferno) {
    let foundGiantVolc = false;
    let gvCenterX = 0;
    let gvCenterZ = 0;
    let gvBaseDispY = -200;

    for (let lz = 0; lz < dimsZ && !foundGiantVolc; lz++) {
      const gridRow = (lz + 1) * gridStrideX;
      for (let lx = 0; lx < dimsX; lx++) {
        const infCol = reusableInfernoGrid[gridRow + (lx + 1)];
        if (!infCol) continue;
        if (infCol.featureType === 'giant_volcano') {
          foundGiantVolc = true;
          gvCenterX = infCol.featurePrimaryBlockId;
          gvCenterZ = infCol.featureSecondaryBlockId;
          gvBaseDispY = infCol.floorSurfaceDisplayY;
          break;
        }
        if (infCol.hasUpperIsland && infCol.upperFeatureType === 'giant_volcano') {
          foundGiantVolc = true;
          gvCenterX = infCol.upperFeaturePrimaryBlockId ?? 0;
          gvCenterZ = infCol.upperFeatureSecondaryBlockId ?? 0;
          gvBaseDispY = infCol.upperFloorSurfaceDisplayY ?? -200;
          break;
        }
      }
    }

    if (foundGiantVolc) {
      const eruptWy = bedrockY + gvBaseDispY + 33;
      const eruptLocalY = eruptWy - MIN_WORLD_Y;
      if (
        gvCenterX >= startX &&
        gvCenterX < startX + CHUNK_SIZE &&
        gvCenterZ >= startZ &&
        gvCenterZ < startZ + CHUNK_SIZE
      ) {
        emitVolcanoEruptingLavaStreams(
          sharedFloraConsumer,
          gvCenterX - startX + 0.5,
          eruptLocalY,
          gvCenterZ - startZ + 0.5,
          0,
          0,
          resetCurFlColor
        );
      }
    }
  }

  // 0B. Procedural stacked Corpse Body Part blocks
  if (proceduralCorpseCoords.length > 0) {
    for (let i = 0; i < proceduralCorpseCoords.length; i += 3) {
      const cx = proceduralCorpseCoords[i];
      const cy = proceduralCorpseCoords[i + 1];
      const cz = proceduralCorpseCoords[i + 2];
      const colIdx = cz * dimsX + cx;
      const surfaceLy = Math.floor((colSurfaceY[colIdx] - gridBaseWorldY) / lod);
      if (lod < 4 && (isInferno || effectiveVegetationEnabled) && colFlora[colIdx] !== 0 && cy === surfaceLy + 1) {
        continue;
      }
      const blk = getBlock(cx, cy, cz);
      if (!isCorpsePartBlock(blk)) continue;
      if (
        isCorpsePartBlock(getBlock(cx, cy + 1, cz)) &&
        isCorpsePartBlock(getBlock(cx + 1, cy, cz)) &&
        isCorpsePartBlock(getBlock(cx - 1, cy, cz)) &&
        isCorpsePartBlock(getBlock(cx, cy, cz + 1)) &&
        isCorpsePartBlock(getBlock(cx, cy, cz - 1))
      ) {
        continue;
      }
      renderFlora3DModel(cx, cy, cz, blk);
    }
  }

  const lodTopBias = lod > 1 && !isInferno ? (lod >> 1) - 1 : 0;
  const srgbToLinear = (v: number): number => {
    const c = Math.max(0, Math.min(1, v));
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const hashCard = (ax: number, az: number, salt: number): number => {
    const s = Math.sin(ax * 127.1 + az * 311.7 + salt * 74.7) * 43758.5453123;
    return s - Math.floor(s);
  };
  const emitBotanicalCrossCard = (
    cx: number,
    baseY: number,
    cz: number,
    halfW: number,
    height: number,
    angle: number,
    rLin: number,
    gLin: number,
    bLin: number,
    tileId: number
  ) => {
    resetCurFlColor();
    curFlR = rLin;
    curFlG = gLin;
    curFlB = bLin;
    const topY = baseY + height;
    for (let plane = 0; plane < 2; plane++) {
      const ang = angle + plane * (Math.PI * 0.5);
      const dx = Math.cos(ang) * halfW;
      const dz = Math.sin(ang) * halfW;
      const x0 = cx - dx;
      const z0 = cz - dz;
      const x1 = cx + dx;
      const z1 = cz + dz;
      const pnx = -Math.sin(ang);
      const pnz = Math.cos(ang);
      const pShade = plane === 0 ? 1.02 : 0.96;
      sharedFloraConsumer.addQuad(
        x0, baseY, z0,
        x1, baseY, z1,
        x1, topY, z1,
        x0, topY, z0,
        pnx, 0.55, pnz,
        0, 0, 1, 0, 1, 1, 0, 1,
        pShade, pShade, pShade,
        tileId
      );
      sharedFloraConsumer.addQuad(
        x1, baseY, z1,
        x0, baseY, z0,
        x0, topY, z0,
        x1, topY, z1,
        -pnx, 0.55, -pnz,
        0, 0, 1, 0, 1, 1, 0, 1,
        pShade * 0.97, pShade * 0.97, pShade * 0.97,
        tileId
      );
    }
  };
  const isGrassySurfaceBlock = (blkId: number): boolean => {
    if (blkId === 1) return true; // sc:grass
    const n = BLOCK_DEFS[blkId]?.name;
    if (!n) return false;
    return n.includes('grass') || n.includes('moss') || n.includes('meadow');
  };

  if (lod < 4) {
    // 1. Natural surface flora (+ seamless ground-hugging meadow turf cards on LOD 2 grassy columns)
    for (let lz = 0; lz < dimsZ; lz++) {
      const colRowOffset = lz * dimsX;
      const gridRow = (lz + 1) * gridStrideX;
      for (let lx = 0; lx < dimsX; lx++) {
        const colIdx = colRowOffset + lx;
        const flora = colFlora[colIdx];
        const rawSurfaceY = colSurfaceY[colIdx];
        const effSurfaceY =
          !isInferno && rawSurfaceY >= SEA_LEVEL_Y
            ? Math.max(SEA_LEVEL_Y, rawSurfaceY - lodTopBias)
            : rawSurfaceY;
        const surfaceLy = Math.floor((effSurfaceY - gridBaseWorldY) / lod);
        const floraLy = surfaceLy + 1;

        const isAbyssOrCrimsonGrass =
          flora === ID_ABYSSAL_SHORT_GRASS ||
          flora === ID_ABYSSAL_MEDIUM_GRASS ||
          flora === ID_ABYSSAL_TALL_GRASS ||
          flora === ID_CRIMSON_SHORT_GRASS ||
          flora === ID_CRIMSON_MEDIUM_GRASS ||
          flora === ID_CRIMSON_TALL_GRASS;
        if (
          (isInferno || effectiveVegetationEnabled) &&
          flora !== 0 &&
          !(lod > 1 && isAbyssOrCrimsonGrass && ((lx + lz) & 1) === 1)
        ) {
          if (floraLy >= minLy && floraLy <= maxLy) {
            const block = getBlock(lx, floraLy, lz);
            if (flora === ID_MINI_VOLCANO) {
              renderFlora3DModel(lx, floraLy, lz, ID_MINI_VOLCANO);
            } else if (IS_CUBIC_EMPTY_OR_FLORA[block] && isCustom3DModelBlock(block)) {
              renderFloraCell(lx, floraLy, lz, block);
            }
            if (lod === 1 && flora === ID_BAMBOO && block === ID_BAMBOO) {
              const bambooH = getBambooStalkHeight(startX + lx, startZ + lz);
              for (let byOff = 1; byOff < bambooH; byOff++) {
                const bLy = floraLy + byOff;
                if (bLy > maxLy) break;
                if (getBlock(lx, bLy, lz) === ID_BAMBOO) {
                  renderFloraCell(lx, bLy, lz, ID_BAMBOO);
                } else {
                  break;
                }
              }
            }
          }
        } else if (
          !isInferno &&
          effectiveVegetationEnabled &&
          lod === 2 &&
          flora === 0 &&
          rawSurfaceY >= SEA_LEVEL_Y &&
          floraLy >= minLy &&
          floraLy <= maxLy &&
          isGrassySurfaceBlock(colSurfaceBlock[colIdx])
        ) {
          // Seamless Tier 1 meadow turf bridging foreground instanced grass into LOD 4 / LOD 8
          const wx = startX + lx * lod;
          const wz = startZ + lz * lod;
          if (hashCard(wx, wz, 13) < 0.72) {
            const gVar = 0.90 + hashCard(wx, wz, 29) * 0.22;
            const grassH = 0.56 + hashCard(wx, wz, 37) * 0.42;
            const halfW = 0.88 + hashCard(wx, wz, 43) * 0.42;
            const ox = (0.16 + hashCard(wx, wz, 17) * 0.68) * lod;
            const oz = (0.16 + hashCard(wx, wz, 23) * 0.68) * lod;
            const ang = hashCard(wx, wz, 51) * Math.PI;
            emitBotanicalCrossCard(
              lx * lod + ox,
              floraLy * lod + gridYOffset - 0.08,
              lz * lod + oz,
              halfW,
              grassH,
              ang,
              srgbToLinear(0.396 * gVar),
              srgbToLinear(0.667 * gVar),
              srgbToLinear(0.243 * gVar),
              -6.0
            );
          }
        }

        if (isInferno) {
          const infCol = reusableInfernoGrid[gridRow + (lx + 1)];
          const upFlora = infCol?.upperFloraBlockId ?? 0;
          if (
            infCol &&
            infCol.hasUpperIsland &&
            upFlora > 0 &&
            (lod === 1 || upFlora === ID_MINI_VOLCANO || isCorpsePartBlock(upFlora))
          ) {
            const upSurfaceY = bedrockY + infCol.upperFloorSurfaceDisplayY!;
            const upFloraLy = Math.floor((upSurfaceY - gridBaseWorldY) / lod) + 1;
            if (upFloraLy >= minLy && upFloraLy <= maxLy) {
              if (upFlora === ID_MINI_VOLCANO) {
                renderFlora3DModel(lx, upFloraLy, lz, ID_MINI_VOLCANO);
              } else {
                const upBlock = getBlock(lx, upFloraLy, lz);
                if (IS_CUBIC_EMPTY_OR_FLORA[upBlock] && isCustom3DModelBlock(upBlock)) {
                  renderFloraCell(lx, upFloraLy, lz, upBlock);
                }
              }
            }
          }
        }
      }
    }

    // 2. User-placed or extra flora
    if (localModBlocks.length > 0) {
      for (let i = 0; i < localModBlocks.length; i++) {
        const m = localModBlocks[i];
        const b = m.bType;
        if (!isCustom3DModelBlock(b)) continue;
        const lx = Math.floor((m.wx - startX) / lod);
        const ly = Math.floor((m.wy - gridBaseWorldY) / lod);
        const lz = Math.floor((m.wz - startZ) / lod);
        if (lx >= 0 && lx < dimsX && lz >= 0 && lz < dimsZ && ly >= minLy && ly <= maxLy) {
          const colIdx = lz * dimsX + lx;
          const surfaceY = colSurfaceY[colIdx];
          const surfaceLy = Math.floor((surfaceY - gridBaseWorldY) / lod);
          if ((isInferno || effectiveVegetationEnabled) && colFlora[colIdx] !== 0 && ly === surfaceLy + 1) {
            continue;
          }
          renderFloraCell(lx, ly, lz, b);
        }
      }
    }

    // 2B. Procedural Fire blocks on Central Island structure braziers
    if (proceduralFireCoords.length > 0) {
      for (let i = 0; i < proceduralFireCoords.length; i += 3) {
        const fx = proceduralFireCoords[i];
        const fy = proceduralFireCoords[i + 1];
        const fz = proceduralFireCoords[i + 2];
        const colIdx = fz * dimsX + fx;
        const surfaceLy = Math.floor((colSurfaceY[colIdx] - gridBaseWorldY) / lod);
        if ((isInferno || effectiveVegetationEnabled) && colFlora[colIdx] !== 0 && fy === surfaceLy + 1) {
          continue;
        }
        if (getBlock(fx, fy, fz) === ID_FIRE) {
          renderFlora3DModel(fx, fy, fz, ID_FIRE);
        }
      }
    }

    // 3. Any procedural world/tree/terrain block that has an active 3D model from a Texture Pack
    if (workerBufs.hasAnyCustomModel) {
      for (let ly = minLy; ly <= maxLy; ly++) {
        const yOff = (ly - minLy) * strideY;
        for (let lz = 0; lz < dimsZ; lz++) {
          const zOff = yOff + lz * strideZ;
          const colRowOffset = lz * dimsX;
          for (let lx = 0; lx < dimsX; lx++) {
            const b = activeSlice[zOff + lx];
            if (b === 0 || HAS_CUSTOM_MODEL[b] === 0) continue;

            const colIdx = colRowOffset + lx;
            const surfaceLy = Math.floor((colSurfaceY[colIdx] - MIN_WORLD_Y) / lod);
            if ((isInferno || effectiveVegetationEnabled) && colFlora[colIdx] !== 0 && ly === surfaceLy + 1 && IS_CUBIC_EMPTY_OR_FLORA[b]) {
              continue;
            }
            if (modifiedBlocks) {
              const wx = startX + lx * lod;
              const wy = MIN_WORLD_Y + ly * lod;
              const wz = startZ + lz * lod;
              if (modifiedBlocks[`${wx},${wy},${wz}`] !== undefined) continue;
            }

            renderFlora3DModel(lx, ly, lz, b);
          }
        }
      }
    }
  } else if (isInferno || effectiveVegetationEnabled) {
    // Tier 2 Vegetation LOD (lod === 4): natural linear-colored crossed cards
    // (-6.0 wispy meadow grass blades, -3.0 broadleaf/shrub/flower, -4.0 conifer, -5.0 rock outcrop)
    for (let lz = 0; lz < dimsZ; lz++) {
      const colRowOffset = lz * dimsX;
      for (let lx = 0; lx < dimsX; lx++) {
        const colIdx = colRowOffset + lx;
        const rawSurfaceY = colSurfaceY[colIdx];
        const effSurfaceY =
          !isInferno && rawSurfaceY >= SEA_LEVEL_Y
            ? Math.max(SEA_LEVEL_Y, rawSurfaceY - lodTopBias)
            : rawSurfaceY;
        const surfaceLy = Math.floor((effSurfaceY - gridBaseWorldY) / lod);
        const floraLy = surfaceLy + 1;
        if (floraLy < minLy || floraLy > maxLy) continue;

        const flora = colFlora[colIdx];
        const wx = startX + lx * lod;
        const wz = startZ + lz * lod;
        const baseY = floraLy * lod + gridYOffset - 0.14;

        // Fill grassy LOD 4 terrain seamlessly with soft ground-hugging meadow grass blades
        if (flora === 0) {
          if (
            !isInferno &&
            rawSurfaceY >= SEA_LEVEL_Y &&
            isGrassySurfaceBlock(colSurfaceBlock[colIdx]) &&
            hashCard(wx, wz, 61) < 0.78
          ) {
            const gVar = 0.90 + hashCard(wx, wz, 67) * 0.22;
            const grassH = 0.68 + hashCard(wx, wz, 71) * 0.48;
            const halfW = 1.45 + hashCard(wx, wz, 73) * 0.65;
            const ox = (0.14 + hashCard(wx, wz, 79) * 0.72) * lod;
            const oz = (0.14 + hashCard(wx, wz, 83) * 0.72) * lod;
            const ang = hashCard(wx, wz, 89) * Math.PI;
            emitBotanicalCrossCard(
              lx * lod + ox,
              baseY,
              lz * lod + oz,
              halfW,
              grassH,
              ang,
              srgbToLinear(0.396 * gVar),
              srgbToLinear(0.667 * gVar),
              srgbToLinear(0.243 * gVar),
              -6.0
            );
          }
          continue;
        }

        if (isInferno && flora === ID_MINI_VOLCANO) {
          renderFlora3DModel(lx, floraLy, lz, ID_MINI_VOLCANO);
          continue;
        }

        const bName = BLOCK_DEFS[flora]?.name || '';
        const isTinyGrass =
          flora === ID_ABYSSAL_SHORT_GRASS ||
          flora === ID_CRIMSON_SHORT_GRASS ||
          bName === 'short_grass' ||
          bName === 'short_dry_grass';
        const isGroundCover =
          bName.includes('moss') || bName.includes('lily') || bName.includes('litter');

        // Natural sRGB hues harmonized closely with GRASS_TOP (#65aa3e)
        let r = 0.37;
        let g = 0.63;
        let b = 0.23;
        let tileId = -6.0;
        let hScale = 0.78;
        let wScale = 1.15;

        if (flora === ID_ABYSSAL_SHORT_GRASS || flora === ID_ABYSSAL_MEDIUM_GRASS || flora === ID_ABYSSAL_TALL_GRASS || bName.includes('abyssal')) {
          r = 0.26; g = 0.56; b = 0.54; hScale = isTinyGrass ? 0.62 : 0.88;
        } else if (flora === ID_CRIMSON_SHORT_GRASS || flora === ID_CRIMSON_MEDIUM_GRASS || flora === ID_CRIMSON_TALL_GRASS || bName.includes('crimson')) {
          r = 0.68; g = 0.22; b = 0.19; hScale = isTinyGrass ? 0.62 : 0.88;
        } else if (bName.includes('cherry') || bName.includes('pink') || bName.includes('sakura') || bName.includes('peony')) {
          r = 0.56; g = 0.58; b = 0.42; tileId = -3.0; hScale = 0.68; wScale = 0.92;
        } else if (bName.includes('lavender') || bName.includes('allium') || bName.includes('orchid') || bName.includes('lilac') || bName.includes('violet') || bName.includes('heather')) {
          r = 0.46; g = 0.56; b = 0.39; tileId = -3.0; hScale = 0.62; wScale = 0.88;
        } else if (bName.includes('poppy') || bName.includes('tulip') || bName.includes('rose') || bName.includes('red')) {
          r = 0.52; g = 0.54; b = 0.26; tileId = -6.0; hScale = 0.64; wScale = 0.92;
        } else if (bName.includes('dandelion') || bName.includes('sunflower') || bName.includes('gold') || bName.includes('yellow')) {
          r = 0.56; g = 0.65; b = 0.23; tileId = -6.0; hScale = 0.68; wScale = 0.95;
        } else if (bName.includes('dry') || bName.includes('dead') || bName.includes('savanna') || bName.includes('desert') || bName.includes('cactus')) {
          r = bName.includes('cactus') ? 0.32 : 0.56;
          g = bName.includes('cactus') ? 0.55 : 0.56;
          b = bName.includes('cactus') ? 0.24 : 0.28;
          tileId = bName.includes('cactus') ? -4.0 : -6.0;
          hScale = bName.includes('cactus') ? 1.15 : 0.64;
        } else if (bName.includes('spruce') || bName.includes('pine') || bName.includes('cypress') || bName.includes('taiga') || bName.includes('boreal')) {
          r = 0.24; g = 0.46; b = 0.22; tileId = -4.0; hScale = 1.45; wScale = 0.82;
        } else if (bName.includes('bamboo') || bName.includes('cane') || bName.includes('reed') || bName.includes('cattail')) {
          r = 0.38; g = 0.64; b = 0.24; tileId = -6.0; hScale = 1.32; wScale = 0.72;
        } else if (bName.includes('sapling') || bName.includes('bush') || bName.includes('azalea') || bName.includes('fern')) {
          r = 0.31; g = 0.56; b = 0.21; tileId = -3.0; hScale = 0.95; wScale = 0.96;
        } else if (bName.includes('pebble') || bName.includes('rock') || bName.includes('stone') || bName.includes('boulder')) {
          r = 0.52; g = 0.54; b = 0.56; tileId = -5.0; hScale = 0.48; wScale = 0.72;
        } else if (isGroundCover) {
          r = bName.includes('litter') ? 0.48 : 0.33;
          g = bName.includes('litter') ? 0.42 : 0.56;
          b = bName.includes('litter') ? 0.24 : 0.22;
          tileId = -6.0;
          hScale = 0.36;
          wScale = 1.18;
        } else if (isTinyGrass) {
          r = 0.396; g = 0.667; b = 0.243; tileId = -6.0; hScale = 0.62; wScale = 1.18;
        } else if (bName.includes('tall')) {
          r = 0.385; g = 0.655; b = 0.240; tileId = -6.0; hScale = 0.98; wScale = 1.12;
        }

        const sizeVar = 0.80 + hashCard(wx, wz, 37) * 0.40;
        const colorVar = 0.90 + hashCard(wx, wz, 53) * 0.20;
        const cardH = Math.min(3.4, (0.92 + 0.50 * sizeVar) * hScale);
        const halfW = Math.min(2.3, (1.10 + 0.52 * sizeVar) * wScale);
        const ox = (0.16 + hashCard(wx, wz, 11) * 0.68) * lod;
        const oz = (0.16 + hashCard(wx, wz, 23) * 0.68) * lod;
        const angle = hashCard(wx, wz, 41) * Math.PI;

        emitBotanicalCrossCard(
          lx * lod + ox,
          baseY,
          lz * lod + oz,
          halfW,
          cardH,
          angle,
          srgbToLinear(r * colorVar),
          srgbToLinear(g * colorVar),
          srgbToLinear(b * colorVar),
          tileId
        );
      }
    }

    // Keep Inferno procedural braziers visible at LOD 4
    if (isInferno && proceduralFireCoords.length > 0) {
      for (let i = 0; i < proceduralFireCoords.length; i += 3) {
        const fx = proceduralFireCoords[i];
        const fy = proceduralFireCoords[i + 1];
        const fz = proceduralFireCoords[i + 2];
        if (getBlock(fx, fy, fz) === ID_FIRE) {
          renderFlora3DModel(fx, fy, fz, ID_FIRE);
        }
      }
    }
  }
}
