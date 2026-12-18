import { MIN_WORLD_Y, SEA_LEVEL_Y } from '../procedural';
import { isExplosiveHellstoneBlock } from '../BlockRegistry';
import {
  HAS_CUSTOM_MODEL,
  ID_ABYSSAL_CRYSTAL,
  ID_BLOOD,
  ID_CRYSTALLIZED_QUARTZ,
  ID_ICE,
  ID_MAGMA,
  ID_SULFUR_LIQUID,
  ID_WATER,
  IS_CUBIC_EMPTY_OR_FLORA,
  IS_LAVA,
  IS_LEAF_BLOCK,
  IS_SOLID_AO,
  IS_VOID_FACE,
  TILE_BOTTOM,
  TILE_SIDE,
  TILE_TOP,
  colSurfaceY,
  ensureFaceCapacity,
  geomCounters,
  getAbyssalCrystalColor,
  vtxLavaHDist,
  vtxLavaSrcLx,
  vtxLavaSrcLz,
  vtxLavaWy,
  workerBufs,
  workerTorchLightSources,
} from './WorkerConstantsAndBuffers';

export const step6Bounds = new Int32Array(4); // [minFaceVi, maxFaceVi, minFaceUi, maxFaceUi]

export function isVoxelNearTorchFast(lx: number, ly: number, lz: number, lod: number): boolean {
  const len = workerTorchLightSources.length;
  if (len === 0) return false;
  const wx = lx * lod;
  const wy = ly * lod;
  const wz = lz * lod;
  for (let t = 0; t < len; t++) {
    const src = workerTorchLightSources[t];
    const rad = src.isFire ? 13 : src.isCrystal ? 12 : 8;
    if (Math.abs(wx - src.x) <= rad && Math.abs(wy - src.y) <= rad && Math.abs(wz - src.z) <= rad) {
      return true;
    }
  }
  return false;
}

export function buildStep6MaskAxis0(
  activeSlice: Uint16Array,
  activeViCount: number,
  xd: number,
  dir: number,
  dimsX: number,
  dimsZ: number,
  minLy: number,
  maxLy: number,
  vSpan: number,
  strideY: number,
  strideZ: number,
  lod: number,
  canComputeAO: boolean,
  hasTorches: boolean,
  getBorderBlockSlow: (lx: number, ly: number, lz: number) => number,
  isSolidAO: (bx: number, by: number, bz: number) => number
): void {
  const { activeViList, aoMaskBuffer, maskBuffer } = workerBufs;
  const uLen = dimsZ;
  let minFaceVi = vSpan;
  let maxFaceVi = -1;
  let minFaceUi = uLen;
  let maxFaceUi = -1;

  const lx = xd;
  const nlx = lx + dir;
  const nInX = dir === 1 ? lx < dimsX - 1 : lx > 0;

  for (let ui = 0; ui < uLen; ui++) {
    const zBase = ui * strideZ;
    const colBase = lx + zBase;
    const nColBase = nlx + zBase;
    const uiInterior = ui > 0 && ui < dimsZ - 1;

    for (let aIdx = 0; aIdx < activeViCount; aIdx++) {
      const vi = activeViList[aIdx];
      const yOff = vi * strideY;
      const bc = activeSlice[colBase + yOff];
      if (bc === 0 || bc === ID_WATER || bc === ID_ABYSSAL_CRYSTAL || IS_CUBIC_EMPTY_OR_FLORA[bc] || HAS_CUSTOM_MODEL[bc]) continue;

      const ly = minLy + vi;
      const bn = nInX ? activeSlice[nColBase + yOff] : getBorderBlockSlow(nlx, ly, ui);
      if (
        IS_VOID_FACE[bn] !== 0 ||
        (IS_LAVA[bn] === 1 && IS_LAVA[bc] === 0) ||
        (bn === ID_SULFUR_LIQUID && bc !== ID_SULFUR_LIQUID) ||
        (bn === ID_BLOOD &&
          bc !== ID_BLOOD &&
          (ly >= maxLy ||
            (nInX ? activeSlice[nColBase + yOff + strideY] : getBorderBlockSlow(nlx, ly + 1, ui)) !== ID_BLOOD)) ||
        (IS_LEAF_BLOCK[bn] === 1 && IS_LEAF_BLOCK[bc] === 0)
      ) {
        const tile = TILE_SIDE[bc];
        let aoByte = 255;
        if (
          canComputeAO &&
          IS_LAVA[bc] === 0 &&
          bc !== ID_MAGMA &&
          bc !== ID_SULFUR_LIQUID &&
          bc !== ID_BLOOD
        ) {
          let sU0 = 0, sU1 = 0, sV0 = 0, sV1 = 0;
          let c00 = 0, c10 = 0, c01 = 0, c11 = 0;
          if (nInX && uiInterior && vi > 0 && vi < vSpan - 1) {
            const nBase = nColBase + yOff;
            sU0 = IS_SOLID_AO[activeSlice[nBase - strideZ]];
            sU1 = IS_SOLID_AO[activeSlice[nBase + strideZ]];
            sV0 = IS_SOLID_AO[activeSlice[nBase - strideY]];
            sV1 = IS_SOLID_AO[activeSlice[nBase + strideY]];
            c00 = IS_SOLID_AO[activeSlice[nBase - strideZ - strideY]];
            c10 = IS_SOLID_AO[activeSlice[nBase + strideZ - strideY]];
            c01 = IS_SOLID_AO[activeSlice[nBase - strideZ + strideY]];
            c11 = IS_SOLID_AO[activeSlice[nBase + strideZ + strideY]];
          } else {
            sU0 = isSolidAO(nlx, ly, ui - 1);
            sU1 = isSolidAO(nlx, ly, ui + 1);
            sV0 = isSolidAO(nlx, ly - 1, ui);
            sV1 = isSolidAO(nlx, ly + 1, ui);
            c00 = isSolidAO(nlx, ly - 1, ui - 1);
            c10 = isSolidAO(nlx, ly - 1, ui + 1);
            c01 = isSolidAO(nlx, ly + 1, ui - 1);
            c11 = isSolidAO(nlx, ly + 1, ui + 1);
          }
          const ao00 = (sU0 & sV0) ? 0 : 3 - (sU0 + sV0 + c00);
          const ao10 = (sU1 & sV0) ? 0 : 3 - (sU1 + sV0 + c10);
          const ao01 = (sU0 & sV1) ? 0 : 3 - (sU0 + sV1 + c01);
          const ao11 = (sU1 & sV1) ? 0 : 3 - (sU1 + sV1 + c11);
          aoByte = ao00 | (ao10 << 2) | (ao01 << 4) | (ao11 << 6);
        }
        const mIdx = vi * uLen + ui;
        aoMaskBuffer[mIdx] = aoByte;
        maskBuffer[mIdx] =
          hasTorches && isVoxelNearTorchFast(lx, ly, ui, lod)
            ? -(mIdx + 1)
            : (bc << 12) | (tile + 1);

        if (vi < minFaceVi) minFaceVi = vi;
        if (vi > maxFaceVi) maxFaceVi = vi;
        if (ui < minFaceUi) minFaceUi = ui;
        if (ui > maxFaceUi) maxFaceUi = ui;
      }
    }
  }

  step6Bounds[0] = minFaceVi;
  step6Bounds[1] = maxFaceVi;
  step6Bounds[2] = minFaceUi;
  step6Bounds[3] = maxFaceUi;
}

export function buildStep6MaskAxis1(
  activeSlice: Uint16Array,
  xd: number,
  dir: number,
  dimsX: number,
  dimsZ: number,
  minLy: number,
  maxLy: number,
  strideY: number,
  strideZ: number,
  lod: number,
  canComputeAO: boolean,
  hasTorches: boolean,
  getBlock: (lx: number, ly: number, lz: number) => number,
  isSolidAO: (bx: number, by: number, bz: number) => number
): void {
  const { aoMaskBuffer, maskBuffer } = workerBufs;
  const uLen = dimsX;
  const vLen = dimsZ;
  let minFaceVi = vLen;
  let maxFaceVi = -1;
  let minFaceUi = uLen;
  let maxFaceUi = -1;

  const ly = xd;
  const nly = ly + dir;
  const yOff = (ly - minLy) * strideY;
  const nInY = dir === 1 ? ly < maxLy : ly > minLy;
  const nYOff = (nly - minLy) * strideY;
  const isTopDir = dir === 1;

  for (let vi = 0; vi < vLen; vi++) {
    const rowOffset = vi * uLen;
    const zSliceOff = vi * strideZ;
    const srcRow = yOff + zSliceOff;
    const nRow = nYOff + zSliceOff;
    const viInterior = vi > 0 && vi < dimsZ - 1;

    for (let ui = 0; ui < uLen; ui++) {
      const bc = activeSlice[srcRow + ui];
      if (bc === 0 || bc === ID_WATER || bc === ID_ABYSSAL_CRYSTAL || IS_CUBIC_EMPTY_OR_FLORA[bc] || HAS_CUSTOM_MODEL[bc]) continue;

      const bn = nInY ? activeSlice[nRow + ui] : getBlock(ui, nly, vi);
      if (
        IS_VOID_FACE[bn] !== 0 ||
        (!isTopDir &&
          ((IS_LAVA[bn] === 1 && IS_LAVA[bc] === 0) ||
            (bn === ID_SULFUR_LIQUID && bc !== ID_SULFUR_LIQUID))) ||
        (IS_LEAF_BLOCK[bn] === 1 && IS_LEAF_BLOCK[bc] === 0)
      ) {
        const tile = isTopDir ? TILE_TOP[bc] : TILE_BOTTOM[bc];
        let aoByte = 255;
        if (
          canComputeAO &&
          IS_LAVA[bc] === 0 &&
          bc !== ID_MAGMA &&
          bc !== ID_SULFUR_LIQUID &&
          bc !== ID_BLOOD
        ) {
          let sU0 = 0, sU1 = 0, sV0 = 0, sV1 = 0;
          let c00 = 0, c10 = 0, c01 = 0, c11 = 0;
          if (nInY && viInterior && ui > 0 && ui < dimsX - 1) {
            const nBase = nRow + ui;
            sU0 = IS_SOLID_AO[activeSlice[nBase - 1]];
            sU1 = IS_SOLID_AO[activeSlice[nBase + 1]];
            sV0 = IS_SOLID_AO[activeSlice[nBase - strideZ]];
            sV1 = IS_SOLID_AO[activeSlice[nBase + strideZ]];
            c00 = IS_SOLID_AO[activeSlice[nBase - 1 - strideZ]];
            c10 = IS_SOLID_AO[activeSlice[nBase + 1 - strideZ]];
            c01 = IS_SOLID_AO[activeSlice[nBase - 1 + strideZ]];
            c11 = IS_SOLID_AO[activeSlice[nBase + 1 + strideZ]];
          } else {
            sU0 = isSolidAO(ui - 1, nly, vi);
            sU1 = isSolidAO(ui + 1, nly, vi);
            sV0 = isSolidAO(ui, nly, vi - 1);
            sV1 = isSolidAO(ui, nly, vi + 1);
            c00 = isSolidAO(ui - 1, nly, vi - 1);
            c10 = isSolidAO(ui + 1, nly, vi - 1);
            c01 = isSolidAO(ui - 1, nly, vi + 1);
            c11 = isSolidAO(ui + 1, nly, vi + 1);
          }
          const ao00 = (sU0 & sV0) ? 0 : 3 - (sU0 + sV0 + c00);
          const ao10 = (sU1 & sV0) ? 0 : 3 - (sU1 + sV0 + c10);
          const ao01 = (sU0 & sV1) ? 0 : 3 - (sU0 + sV1 + c01);
          const ao11 = (sU1 & sV1) ? 0 : 3 - (sU1 + sV1 + c11);
          aoByte = ao00 | (ao10 << 2) | (ao01 << 4) | (ao11 << 6);
        }
        const mIdx = rowOffset + ui;
        aoMaskBuffer[mIdx] = aoByte;
        maskBuffer[mIdx] =
          hasTorches && isVoxelNearTorchFast(ui, ly, vi, lod)
            ? -(mIdx + 1)
            : (bc << 12) | (tile + 1);

        if (vi < minFaceVi) minFaceVi = vi;
        if (vi > maxFaceVi) maxFaceVi = vi;
        if (ui < minFaceUi) minFaceUi = ui;
        if (ui > maxFaceUi) maxFaceUi = ui;
      }
    }
  }

  step6Bounds[0] = minFaceVi;
  step6Bounds[1] = maxFaceVi;
  step6Bounds[2] = minFaceUi;
  step6Bounds[3] = maxFaceUi;
}

export function buildStep6MaskAxis2(
  activeSlice: Uint16Array,
  activeViCount: number,
  xd: number,
  dir: number,
  dimsX: number,
  dimsZ: number,
  minLy: number,
  maxLy: number,
  vSpan: number,
  strideY: number,
  strideZ: number,
  lod: number,
  canComputeAO: boolean,
  hasTorches: boolean,
  getBorderBlockSlow: (lx: number, ly: number, lz: number) => number,
  isSolidAO: (bx: number, by: number, bz: number) => number
): void {
  const { activeViList, aoMaskBuffer, maskBuffer } = workerBufs;
  const uLen = dimsX;
  let minFaceVi = vSpan;
  let maxFaceVi = -1;
  let minFaceUi = uLen;
  let maxFaceUi = -1;

  const lz = xd;
  const nlz = lz + dir;
  const zBase = lz * strideZ;
  const nInZ = dir === 1 ? lz < dimsZ - 1 : lz > 0;
  const nZBase = nlz * strideZ;

  for (let aIdx = 0; aIdx < activeViCount; aIdx++) {
    const vi = activeViList[aIdx];
    const ly = minLy + vi;
    const yOff = vi * strideY;
    const srcRow = zBase + yOff;
    const nRow = nZBase + yOff;
    const rowOffset = vi * uLen;
    const viInterior = vi > 0 && vi < vSpan - 1;

    for (let ui = 0; ui < uLen; ui++) {
      const bc = activeSlice[srcRow + ui];
      if (bc === 0 || bc === ID_WATER || bc === ID_ABYSSAL_CRYSTAL || IS_CUBIC_EMPTY_OR_FLORA[bc] || HAS_CUSTOM_MODEL[bc]) continue;

      const bn = nInZ ? activeSlice[nRow + ui] : getBorderBlockSlow(ui, ly, nlz);
      if (
        IS_VOID_FACE[bn] !== 0 ||
        (IS_LAVA[bn] === 1 && IS_LAVA[bc] === 0) ||
        (bn === ID_SULFUR_LIQUID && bc !== ID_SULFUR_LIQUID) ||
        (bn === ID_BLOOD &&
          bc !== ID_BLOOD &&
          (ly >= maxLy ||
            (nInZ ? activeSlice[nRow + strideY + ui] : getBorderBlockSlow(ui, ly + 1, nlz)) !== ID_BLOOD)) ||
        (IS_LEAF_BLOCK[bn] === 1 && IS_LEAF_BLOCK[bc] === 0)
      ) {
        const tile = TILE_SIDE[bc];
        let aoByte = 255;
        if (
          canComputeAO &&
          IS_LAVA[bc] === 0 &&
          bc !== ID_MAGMA &&
          bc !== ID_SULFUR_LIQUID &&
          bc !== ID_BLOOD
        ) {
          let sU0 = 0, sU1 = 0, sV0 = 0, sV1 = 0;
          let c00 = 0, c10 = 0, c01 = 0, c11 = 0;
          if (nInZ && viInterior && ui > 0 && ui < dimsX - 1) {
            const nBase = nRow + ui;
            sU0 = IS_SOLID_AO[activeSlice[nBase - 1]];
            sU1 = IS_SOLID_AO[activeSlice[nBase + 1]];
            sV0 = IS_SOLID_AO[activeSlice[nBase - strideY]];
            sV1 = IS_SOLID_AO[activeSlice[nBase + strideY]];
            c00 = IS_SOLID_AO[activeSlice[nBase - 1 - strideY]];
            c10 = IS_SOLID_AO[activeSlice[nBase + 1 - strideY]];
            c01 = IS_SOLID_AO[activeSlice[nBase - 1 + strideY]];
            c11 = IS_SOLID_AO[activeSlice[nBase + 1 + strideY]];
          } else {
            sU0 = isSolidAO(ui - 1, ly, nlz);
            sU1 = isSolidAO(ui + 1, ly, nlz);
            sV0 = isSolidAO(ui, ly - 1, nlz);
            sV1 = isSolidAO(ui, ly + 1, nlz);
            c00 = isSolidAO(ui - 1, ly - 1, nlz);
            c10 = isSolidAO(ui + 1, ly - 1, nlz);
            c01 = isSolidAO(ui - 1, ly + 1, nlz);
            c11 = isSolidAO(ui + 1, ly + 1, nlz);
          }
          const ao00 = (sU0 & sV0) ? 0 : 3 - (sU0 + sV0 + c00);
          const ao10 = (sU1 & sV0) ? 0 : 3 - (sU1 + sV0 + c10);
          const ao01 = (sU0 & sV1) ? 0 : 3 - (sU0 + sV1 + c01);
          const ao11 = (sU1 & sV1) ? 0 : 3 - (sU1 + sV1 + c11);
          aoByte = ao00 | (ao10 << 2) | (ao01 << 4) | (ao11 << 6);
        }
        const mIdx = rowOffset + ui;
        aoMaskBuffer[mIdx] = aoByte;
        maskBuffer[mIdx] =
          hasTorches && isVoxelNearTorchFast(ui, ly, lz, lod)
            ? -(mIdx + 1)
            : (bc << 12) | (tile + 1);

        if (vi < minFaceVi) minFaceVi = vi;
        if (vi > maxFaceVi) maxFaceVi = vi;
        if (ui < minFaceUi) minFaceUi = ui;
        if (ui > maxFaceUi) maxFaceUi = ui;
      }
    }
  }

  step6Bounds[0] = minFaceVi;
  step6Bounds[1] = maxFaceVi;
  step6Bounds[2] = minFaceUi;
  step6Bounds[3] = maxFaceUi;
}

export function emitStep6GreedyQuads(
  activeSlice: Uint16Array,
  layerHasBlocks: Uint8Array,
  d: number,
  dir: number,
  xd: number,
  uLen: number,
  dimsX: number,
  dimsZ: number,
  minLy: number,
  maxLy: number,
  strideY: number,
  strideZ: number,
  lod: number,
  startX: number,
  startZ: number,
  gridBaseWorldY: number,
  gridYOffset: number,
  isInferno: boolean,
  greedyMeshing: boolean,
  hasIslandOrModLava: boolean,
  maxChunkLavaWy: number,
  vtxStrideX: number,
  getBlock: (lx: number, ly: number, lz: number) => number
): void {
  const { aoMaskBuffer, maskBuffer } = workerBufs;
  const minFaceVi = step6Bounds[0];
  const maxFaceVi = step6Bounds[1];
  const minFaceUi = step6Bounds[2];
  const maxFaceUi = step6Bounds[3];
  const mergeMaxU = maxFaceUi + 1;
  const mergeMaxV = maxFaceVi + 1;

  let pIdx = geomCounters.pIdx;
  let nIdx = geomCounters.nIdx;
  let uvIdx = geomCounters.uvIdx;
  let cIdx = geomCounters.cIdx;
  let tIdx = geomCounters.tIdx;
  let iIdx = geomCounters.iIdx;
  let indexOffset = geomCounters.indexOffset;
  let quadCount = geomCounters.quadCount;
  const torchSources = workerTorchLightSources;
  const numTorches = torchSources.length;

  for (let vi = minFaceVi; vi <= maxFaceVi; vi++) {
    if (d !== 1 && layerHasBlocks[vi] === 0) continue;
    const rowOffset = vi * uLen;
    for (let ui = minFaceUi; ui <= maxFaceUi; ui++) {
      const val = maskBuffer[rowOffset + ui];
      if (val === 0) continue;
      const aoByte = aoMaskBuffer[rowOffset + ui];

      let w = 1;
      let h = 1;

      if (greedyMeshing && val > 0) {
        while (
          ui + w < mergeMaxU &&
          maskBuffer[rowOffset + ui + w] === val &&
          aoMaskBuffer[rowOffset + ui + w] === aoByte
        ) {
          w++;
        }

        let canExpand = true;
        while (vi + h < mergeMaxV) {
          const nextRow = (vi + h) * uLen;
          for (let k = 0; k < w; k++) {
            if (maskBuffer[nextRow + ui + k] !== val || aoMaskBuffer[nextRow + ui + k] !== aoByte) {
              canExpand = false;
              break;
            }
          }
          if (!canExpand) break;
          h++;
        }
      }

      for (let dy = 0; dy < h; dy++) {
        const clearRow = (vi + dy) * uLen + ui;
        for (let dx = 0; dx < w; dx++) {
          maskBuffer[clearRow + dx] = 0;
        }
      }

      let lx = 0, ly = 0, lz = 0;
      if (d === 0) { lx = xd; ly = minLy + vi; lz = ui; }
      else if (d === 1) { lx = ui; ly = xd; lz = vi; }
      else { lx = ui; ly = minLy + vi; lz = xd; }

      let tile = 0;
      let bcId = 0;
      if (val > 0) {
        tile = (val & 0xFFF) - 1;
        bcId = val >>> 12;
      } else {
        bcId = activeSlice[lx + (ly - minLy) * strideY + lz * strideZ];
        tile = d === 1 ? (dir === 1 ? TILE_TOP[bcId] : TILE_BOTTOM[bcId]) : TILE_SIDE[bcId];
      }

      ensureFaceCapacity(quadCount + 1);
      const { posBuf, normBuf, uvBuf, colBuf, tileBuf, idxBuf } = workerBufs;

      let shadeR = 0.94;
      let shadeG = 0.94;
      let shadeB = 0.94;
      if (isInferno) {
        if (d === 1) shadeR = dir === 1 ? 0.95 : 0.69;
        else if (d === 0) shadeR = dir === 1 ? 0.80 : 0.74;
        else shadeR = dir === 1 ? 0.87 : 0.81;
        shadeG = shadeR;
        shadeB = shadeR;
      } else {
        if (d === 1) {
          if (dir === 1) { shadeR = 1.00; shadeG = 1.00; shadeB = 0.98; }
          else { shadeR = 0.84; shadeG = 0.85; shadeB = 0.88; }
        } else if (d === 0) {
          if (dir === 1) { shadeR = 0.94; shadeG = 0.94; shadeB = 0.93; }
          else { shadeR = 0.90; shadeG = 0.91; shadeB = 0.93; }
        } else {
          if (dir === 1) { shadeR = 0.96; shadeG = 0.96; shadeB = 0.95; }
          else { shadeR = 0.92; shadeG = 0.93; shadeB = 0.95; }
        }
      }

      const surfYAtQuad = colSurfaceY[lz * dimsX + lx];
      const wyAtQuad = gridBaseWorldY + ly * lod;
      if (!isInferno && wyAtQuad < surfYAtQuad - 2) {
        const relSubDepth = surfYAtQuad - 2 - wyAtQuad;
        const subShade = Math.max(0.64, 1.0 - relSubDepth * 0.018);
        shadeR *= subShade;
        shadeG *= subShade;
        shadeB *= subShade;
      }

      if (IS_LAVA[bcId] === 1) {
        shadeR = 1.85;
        shadeG = 1.45;
        shadeB = 0.95;
      } else if (isExplosiveHellstoneBlock(bcId)) {
        shadeR *= 1.16;
        shadeG *= 1.08;
        shadeB *= 1.04;
      } else if (bcId === ID_MAGMA) {
        shadeR = Math.max(shadeR, 0.98) * 1.42;
        shadeG = Math.max(shadeG, 0.94) * 1.24;
        shadeB = Math.max(shadeB, 0.88) * 1.06;
      } else if (bcId === ID_ABYSSAL_CRYSTAL) {
        shadeR = 1.38;
        shadeG = 1.48;
        shadeB = 1.82;
      } else if (bcId === ID_CRYSTALLIZED_QUARTZ) {
        const qBase = d === 1 ? (dir === 1 ? 1.14 : 0.90) : d === 0 ? (dir === 1 ? 1.02 : 0.96) : (dir === 1 ? 1.08 : 1.00);
        const wxQ = startX + (lx + w * 0.5) * lod;
        const wzQ = startZ + (lz + h * 0.5) * lod;
        const [crQ, cgQ, cbQ] = getAbyssalCrystalColor(wxQ, wzQ);
        const qWave = 0.5 + 0.5 * Math.sin(wyAtQuad * 0.16 + (wxQ + wzQ) * 0.08);
        const qTint = 0.05 + 0.07 * qWave;
        shadeR = qBase * (1.0 - qTint + qTint * (0.72 + 0.42 * crQ));
        shadeG = qBase * (1.0 - qTint + qTint * (0.72 + 0.42 * cgQ));
        shadeB = qBase * (1.0 - qTint + qTint * (0.72 + 0.42 * cbQ));
      } else if (bcId === ID_SULFUR_LIQUID) {
        shadeR = 1.38;
        shadeG = 1.34;
        shadeB = 0.88;
      } else if (bcId === ID_BLOOD) {
        shadeR = d === 1 ? (dir === 1 ? 1.16 : 0.82) : 0.96;
        shadeG = d === 1 ? (dir === 1 ? 1.06 : 0.76) : 0.90;
        shadeB = d === 1 ? (dir === 1 ? 1.06 : 0.76) : 0.90;
      }

      let torchR = 0, torchG = 0, torchB = 0;
      let cWeightSum = 0, cColorR = 0, cColorG = 0, cColorB = 0, cPeak = 0;
      if (val < 0 && numTorches > 0) {
        const qcX = (lx + 0.5) * lod;
        const qcY = (ly + 0.5) * lod;
        const qcZ = (lz + 0.5) * lod;

        for (let t = 0; t < numTorches; t++) {
          const src = torchSources[t];
          const rad = src.isFire ? 13.0 : src.isCrystal ? 12.0 : 8.0;
          const radSq = src.isFire ? 169.0 : src.isCrystal ? 144.0 : 64.0;
          const dx = qcX - src.x;
          if (dx > rad || dx < -rad) continue;
          const dy = qcY - src.y;
          if (dy > rad || dy < -rad) continue;
          const dz = qcZ - src.z;
          if (dz > rad || dz < -rad) continue;
          const distSq = dx * dx + dy * dy + dz * dz;
          if (distSq < radSq) {
            const dist = Math.sqrt(distSq);
            const atten = Math.max(0, 1.0 - dist / rad);
            const atten2 = atten * atten;
            if (src.isFire) {
              torchR += atten2 * 2.18;
              torchG += atten2 * 1.36;
              torchB += atten2 * 0.56;
            } else if (src.isCrystal) {
              cWeightSum += atten2;
              cColorR += atten2 * (src.r ?? 0.5);
              cColorG += atten2 * (src.g ?? 0.8);
              cColorB += atten2 * (src.b ?? 1.0);
              if (atten2 > cPeak) cPeak = atten2;
            } else {
              torchR += atten2 * 1.48;
              torchG += atten2 * 0.94;
              torchB += atten2 * 0.38;
            }
          }
        }
      }

      if (cWeightSum > 0.0001) {
        const avgCR = cColorR / cWeightSum;
        const avgCG = cColorG / cWeightSum;
        const avgCB = cColorB / cWeightSum;
        const cStrength = Math.min(0.84, cPeak * 0.68 + Math.min(0.32, cWeightSum * 0.055));
        const litBase = Math.max(shadeR, shadeG, shadeB, 0.94);
        const targetCR = litBase * (0.18 + 1.16 * avgCR);
        const targetCG = litBase * (0.18 + 1.16 * avgCG);
        const targetCB = litBase * (0.18 + 1.16 * avgCB);
        shadeR = shadeR * (1.0 - cStrength) + targetCR * cStrength;
        shadeG = shadeG * (1.0 - cStrength) + targetCG * cStrength;
        shadeB = shadeB * (1.0 - cStrength) + targetCB * cStrength;
      }

      const vR = Math.min(2.0, shadeR + torchR);
      const vG = Math.min(2.0, shadeG + torchG);
      const vB = Math.min(2.0, shadeB + torchB);

      const topVoxelWy = gridBaseWorldY + (minLy + (d === 1 ? xd - minLy : vi + h - 1)) * lod;
      const isInsetFluid = IS_LAVA[bcId] === 1 || bcId === ID_SULFUR_LIQUID || bcId === ID_BLOOD;
      let lavaTopInset = 0.0;
      if (isInsetFluid) {
        const aboveFluidBlk = d === 1 ? 0 : getBlock(lx, minLy + vi + h, lz);
        const hasSameFluidAbove =
          IS_LAVA[bcId] === 1
            ? IS_LAVA[aboveFluidBlk] === 1
            : bcId === ID_SULFUR_LIQUID
              ? aboveFluidBlk === ID_SULFUR_LIQUID
              : bcId === ID_BLOOD && aboveFluidBlk === ID_BLOOD;
        if (d === 1 ? dir === 1 : !hasSameFluidAbove) {
          lavaTopInset = 0.0625 * lod;
        }
      } else if (bcId === ID_ICE && lod > 1 && topVoxelWy === SEA_LEVEL_Y) {
        lavaTopInset = lod - 1.0;
      }

      if (d === 0) {
        const x = (dir === 1 ? xd + 1 : xd) * lod;
        const z0 = ui * lod, z1 = (ui + w) * lod;
        const y0 = (minLy + vi) * lod + gridYOffset, y1 = (minLy + vi + h) * lod + gridYOffset - lavaTopInset;

        if (dir === 1) {
          posBuf[pIdx++] = x; posBuf[pIdx++] = y0; posBuf[pIdx++] = z0;
          posBuf[pIdx++] = x; posBuf[pIdx++] = y1; posBuf[pIdx++] = z0;
          posBuf[pIdx++] = x; posBuf[pIdx++] = y1; posBuf[pIdx++] = z1;
          posBuf[pIdx++] = x; posBuf[pIdx++] = y0; posBuf[pIdx++] = z1;

          normBuf[nIdx++] = 127; normBuf[nIdx++] = 0; normBuf[nIdx++] = 0;
          normBuf[nIdx++] = 127; normBuf[nIdx++] = 0; normBuf[nIdx++] = 0;
          normBuf[nIdx++] = 127; normBuf[nIdx++] = 0; normBuf[nIdx++] = 0;
          normBuf[nIdx++] = 127; normBuf[nIdx++] = 0; normBuf[nIdx++] = 0;

          uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = 0;
          uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = h;
          uvBuf[uvIdx++] = w; uvBuf[uvIdx++] = h;
          uvBuf[uvIdx++] = w; uvBuf[uvIdx++] = 0;
        } else {
          posBuf[pIdx++] = x; posBuf[pIdx++] = y0; posBuf[pIdx++] = z0;
          posBuf[pIdx++] = x; posBuf[pIdx++] = y0; posBuf[pIdx++] = z1;
          posBuf[pIdx++] = x; posBuf[pIdx++] = y1; posBuf[pIdx++] = z1;
          posBuf[pIdx++] = x; posBuf[pIdx++] = y1; posBuf[pIdx++] = z0;

          normBuf[nIdx++] = -127; normBuf[nIdx++] = 0; normBuf[nIdx++] = 0;
          normBuf[nIdx++] = -127; normBuf[nIdx++] = 0; normBuf[nIdx++] = 0;
          normBuf[nIdx++] = -127; normBuf[nIdx++] = 0; normBuf[nIdx++] = 0;
          normBuf[nIdx++] = -127; normBuf[nIdx++] = 0; normBuf[nIdx++] = 0;

          uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = 0;
          uvBuf[uvIdx++] = w; uvBuf[uvIdx++] = 0;
          uvBuf[uvIdx++] = w; uvBuf[uvIdx++] = h;
          uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = h;
        }
      } else if (d === 1) {
        const y = (dir === 1 ? xd + 1 : xd) * lod + gridYOffset - lavaTopInset;
        const x0 = ui * lod, x1 = (ui + w) * lod;
        const z0 = vi * lod, z1 = (vi + h) * lod;

        if (dir === 1) {
          posBuf[pIdx++] = x0; posBuf[pIdx++] = y; posBuf[pIdx++] = z0;
          posBuf[pIdx++] = x0; posBuf[pIdx++] = y; posBuf[pIdx++] = z1;
          posBuf[pIdx++] = x1; posBuf[pIdx++] = y; posBuf[pIdx++] = z1;
          posBuf[pIdx++] = x1; posBuf[pIdx++] = y; posBuf[pIdx++] = z0;

          normBuf[nIdx++] = 0; normBuf[nIdx++] = 127; normBuf[nIdx++] = 0;
          normBuf[nIdx++] = 0; normBuf[nIdx++] = 127; normBuf[nIdx++] = 0;
          normBuf[nIdx++] = 0; normBuf[nIdx++] = 127; normBuf[nIdx++] = 0;
          normBuf[nIdx++] = 0; normBuf[nIdx++] = 127; normBuf[nIdx++] = 0;

          uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = 0;
          uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = h;
          uvBuf[uvIdx++] = w; uvBuf[uvIdx++] = h;
          uvBuf[uvIdx++] = w; uvBuf[uvIdx++] = 0;
        } else {
          posBuf[pIdx++] = x0; posBuf[pIdx++] = y; posBuf[pIdx++] = z0;
          posBuf[pIdx++] = x1; posBuf[pIdx++] = y; posBuf[pIdx++] = z0;
          posBuf[pIdx++] = x1; posBuf[pIdx++] = y; posBuf[pIdx++] = z1;
          posBuf[pIdx++] = x0; posBuf[pIdx++] = y; posBuf[pIdx++] = z1;

          normBuf[nIdx++] = 0; normBuf[nIdx++] = -127; normBuf[nIdx++] = 0;
          normBuf[nIdx++] = 0; normBuf[nIdx++] = -127; normBuf[nIdx++] = 0;
          normBuf[nIdx++] = 0; normBuf[nIdx++] = -127; normBuf[nIdx++] = 0;
          normBuf[nIdx++] = 0; normBuf[nIdx++] = -127; normBuf[nIdx++] = 0;

          uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = 0;
          uvBuf[uvIdx++] = w; uvBuf[uvIdx++] = 0;
          uvBuf[uvIdx++] = w; uvBuf[uvIdx++] = h;
          uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = h;
        }
      } else {
        const z = (dir === 1 ? xd + 1 : xd) * lod;
        const x0 = ui * lod, x1 = (ui + w) * lod;
        const y0 = (minLy + vi) * lod + gridYOffset, y1 = (minLy + vi + h) * lod + gridYOffset - lavaTopInset;

        if (dir === 1) {
          posBuf[pIdx++] = x0; posBuf[pIdx++] = y0; posBuf[pIdx++] = z;
          posBuf[pIdx++] = x1; posBuf[pIdx++] = y0; posBuf[pIdx++] = z;
          posBuf[pIdx++] = x1; posBuf[pIdx++] = y1; posBuf[pIdx++] = z;
          posBuf[pIdx++] = x0; posBuf[pIdx++] = y1; posBuf[pIdx++] = z;

          normBuf[nIdx++] = 0; normBuf[nIdx++] = 0; normBuf[nIdx++] = 127;
          normBuf[nIdx++] = 0; normBuf[nIdx++] = 0; normBuf[nIdx++] = 127;
          normBuf[nIdx++] = 0; normBuf[nIdx++] = 0; normBuf[nIdx++] = 127;
          normBuf[nIdx++] = 0; normBuf[nIdx++] = 0; normBuf[nIdx++] = 127;

          uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = 0;
          uvBuf[uvIdx++] = w; uvBuf[uvIdx++] = 0;
          uvBuf[uvIdx++] = w; uvBuf[uvIdx++] = h;
          uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = h;
        } else {
          posBuf[pIdx++] = x0; posBuf[pIdx++] = y0; posBuf[pIdx++] = z;
          posBuf[pIdx++] = x0; posBuf[pIdx++] = y1; posBuf[pIdx++] = z;
          posBuf[pIdx++] = x1; posBuf[pIdx++] = y1; posBuf[pIdx++] = z;
          posBuf[pIdx++] = x1; posBuf[pIdx++] = y0; posBuf[pIdx++] = z;

          normBuf[nIdx++] = 0; normBuf[nIdx++] = 0; normBuf[nIdx++] = -127;
          normBuf[nIdx++] = 0; normBuf[nIdx++] = 0; normBuf[nIdx++] = -127;
          normBuf[nIdx++] = 0; normBuf[nIdx++] = 0; normBuf[nIdx++] = -127;
          normBuf[nIdx++] = 0; normBuf[nIdx++] = 0; normBuf[nIdx++] = -127;

          uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = 0;
          uvBuf[uvIdx++] = 0; uvBuf[uvIdx++] = h;
          uvBuf[uvIdx++] = w; uvBuf[uvIdx++] = h;
          uvBuf[uvIdx++] = w; uvBuf[uvIdx++] = 0;
        }
      }

      const ao00 = aoByte & 3;
      const ao10 = (aoByte >> 2) & 3;
      const ao01 = (aoByte >> 4) & 3;
      const ao11 = (aoByte >> 6) & 3;
      const flipAltOrder =
        (d === 0 && dir === 1) || (d === 1 && dir === 1) || (d === 2 && dir === -1);
      const vAo0 = ao00;
      const vAo1 = flipAltOrder ? ao01 : ao10;
      const vAo2 = ao11;
      const vAo3 = flipAltOrder ? ao10 : ao01;

      if (
        hasIslandOrModLava &&
        IS_LAVA[bcId] === 0 &&
        wyAtQuad <= maxChunkLavaWy + 145 &&
        !(d === 1 && dir === 1 && wyAtQuad > maxChunkLavaWy + lod)
      ) {
        const pBase = pIdx - 12;
        const normBoost = d === 1 && dir === -1 ? 1.32 : d !== 1 ? 1.08 : 0.0;
        const invLod = 1.0 / lod;
        const nOffX = d === 0 ? (dir === 1 ? 0 : -1) : 0;
        const nOffY = d === 1 ? (dir === 1 ? 0 : -1) : 0;
        const nOffZ = d === 2 ? (dir === 1 ? 0 : -1) : 0;
        for (let k = 0; k < 4; k++) {
          const vx = Math.min(dimsX, Math.max(0, Math.round(posBuf[pBase + k * 3] * invLod)));
          const vyLocal = Math.round(posBuf[pBase + k * 3 + 1] * invLod);
          const vyWorld = MIN_WORLD_Y + posBuf[pBase + k * 3 + 1];
          const vz = Math.min(dimsZ, Math.max(0, Math.round(posBuf[pBase + k * 3 + 2] * invLod)));
          const vGridIdx = vz * vtxStrideX + vx;
          const nearLavaWy = vtxLavaWy[vGridIdx];
          let lR = 0, lG = 0, lB = 0;
          if (nearLavaWy > -30000) {
            const dyL = vyWorld - nearLavaWy;
            const effNormBoost = d === 1 && dir === 1 ? (dyL <= lod ? 0.75 : 0.0) : normBoost;
            if (effNormBoost > 0.0 && dyL >= -4.0 && dyL <= 144.0) {
              const srcLx = vtxLavaSrcLx[vGridIdx];
              const srcLz = vtxLavaSrcLz[vGridIdx];
              const srcLy = Math.floor((nearLavaWy - MIN_WORLD_Y) * invLod) + 1;
              const dirOk =
                d === 1 ||
                (d === 0 ? (srcLx - vx) * dir >= -1 : (srcLz - vz) * dir >= -1);
              if (dirOk) {
                const airLx = Math.min(dimsX - 1, Math.max(0, vx + nOffX));
                const airLy = vyLocal + nOffY;
                const airLz = Math.min(dimsZ - 1, Math.max(0, vz + nOffZ));
                let occluded = false;
                for (let s = 1; s <= 3; s++) {
                  const t = s * 0.25;
                  const rx = Math.round(airLx + (srcLx - airLx) * t);
                  const ry = Math.round(airLy + (srcLy - airLy) * t);
                  const rz = Math.round(airLz + (srcLz - airLz) * t);
                  if (rx >= 0 && rx < dimsX && rz >= 0 && rz < dimsZ && ry >= minLy && ry <= maxLy) {
                    const rBlk = activeSlice[rx + (ry - minLy) * strideY + rz * strideZ];
                    if (rBlk !== 0 && IS_LAVA[rBlk] === 0 && !IS_CUBIC_EMPTY_OR_FLORA[rBlk]) {
                      occluded = true;
                      break;
                    }
                  }
                }
                if (!occluded) {
                  const hDist = vtxLavaHDist[vGridIdx];
                  const vDist = Math.max(0, dyL);
                  const dist3D = Math.sqrt(hDist * hDist + vDist * vDist * 0.65);
                  if (dist3D < 144.0) {
                    const attenNear = Math.max(0, 1.0 - dist3D / 36.0);
                    const attenFar = Math.max(0, 1.0 - dist3D / 144.0);
                    const glow = (attenNear * attenNear * 0.52 + attenFar * attenFar * 0.48) * effNormBoost;
                    lR = glow * 0.36;
                    lG = glow * 0.165;
                    lB = glow * 0.046;
                  }
                }
              }
            }
          }
          const kAo = k === 0 ? vAo0 : k === 1 ? vAo1 : k === 2 ? vAo2 : vAo3;
          const isLeafMat = IS_LEAF_BLOCK[bcId] === 1;
          const aoM = isLeafMat
            ? (kAo === 3 ? 1.0 : kAo === 2 ? 0.96 : kAo === 1 ? 0.92 : 0.88)
            : (kAo === 3 ? 1.0 : kAo === 2 ? 0.94 : kAo === 1 ? 0.88 : 0.81);
          colBuf[cIdx++] = Math.min(2.0, vR * aoM + lR);
          colBuf[cIdx++] = Math.min(2.0, vG * aoM + lG);
          colBuf[cIdx++] = Math.min(2.0, vB * aoM + lB);
        }
      } else if (aoByte === 255) {
        colBuf[cIdx++] = vR; colBuf[cIdx++] = vG; colBuf[cIdx++] = vB;
        colBuf[cIdx++] = vR; colBuf[cIdx++] = vG; colBuf[cIdx++] = vB;
        colBuf[cIdx++] = vR; colBuf[cIdx++] = vG; colBuf[cIdx++] = vB;
        colBuf[cIdx++] = vR; colBuf[cIdx++] = vG; colBuf[cIdx++] = vB;
      } else {
        const isLeafMat = IS_LEAF_BLOCK[bcId] === 1;
        const aoM0 = isLeafMat
          ? (vAo0 === 3 ? 1.0 : vAo0 === 2 ? 0.96 : vAo0 === 1 ? 0.92 : 0.88)
          : (vAo0 === 3 ? 1.0 : vAo0 === 2 ? 0.94 : vAo0 === 1 ? 0.88 : 0.81);
        const aoM1 = isLeafMat
          ? (vAo1 === 3 ? 1.0 : vAo1 === 2 ? 0.96 : vAo1 === 1 ? 0.92 : 0.88)
          : (vAo1 === 3 ? 1.0 : vAo1 === 2 ? 0.94 : vAo1 === 1 ? 0.88 : 0.81);
        const aoM2 = isLeafMat
          ? (vAo2 === 3 ? 1.0 : vAo2 === 2 ? 0.96 : vAo2 === 1 ? 0.92 : 0.88)
          : (vAo2 === 3 ? 1.0 : vAo2 === 2 ? 0.94 : vAo2 === 1 ? 0.88 : 0.81);
        const aoM3 = isLeafMat
          ? (vAo3 === 3 ? 1.0 : vAo3 === 2 ? 0.96 : vAo3 === 1 ? 0.92 : 0.88)
          : (vAo3 === 3 ? 1.0 : vAo3 === 2 ? 0.94 : vAo3 === 1 ? 0.88 : 0.81);
        colBuf[cIdx++] = vR * aoM0 * (vAo0 < 3 ? 0.985 : 1.0);
        colBuf[cIdx++] = vG * aoM0 * (vAo0 < 3 ? 0.992 : 1.0);
        colBuf[cIdx++] = vB * aoM0 * (vAo0 < 3 ? 1.005 : 1.0);

        colBuf[cIdx++] = vR * aoM1 * (vAo1 < 3 ? 0.985 : 1.0);
        colBuf[cIdx++] = vG * aoM1 * (vAo1 < 3 ? 0.992 : 1.0);
        colBuf[cIdx++] = vB * aoM1 * (vAo1 < 3 ? 1.005 : 1.0);

        colBuf[cIdx++] = vR * aoM2 * (vAo2 < 3 ? 0.985 : 1.0);
        colBuf[cIdx++] = vG * aoM2 * (vAo2 < 3 ? 0.992 : 1.0);
        colBuf[cIdx++] = vB * aoM2 * (vAo2 < 3 ? 1.005 : 1.0);

        colBuf[cIdx++] = vR * aoM3 * (vAo3 < 3 ? 0.985 : 1.0);
        colBuf[cIdx++] = vG * aoM3 * (vAo3 < 3 ? 0.992 : 1.0);
        colBuf[cIdx++] = vB * aoM3 * (vAo3 < 3 ? 1.005 : 1.0);
      }

      tileBuf[tIdx++] = tile;
      tileBuf[tIdx++] = tile;
      tileBuf[tIdx++] = tile;
      tileBuf[tIdx++] = tile;

      if (vAo0 + vAo2 < vAo1 + vAo3) {
        idxBuf[iIdx++] = indexOffset + 1;
        idxBuf[iIdx++] = indexOffset + 2;
        idxBuf[iIdx++] = indexOffset + 3;
        idxBuf[iIdx++] = indexOffset + 1;
        idxBuf[iIdx++] = indexOffset + 3;
        idxBuf[iIdx++] = indexOffset;
      } else {
        idxBuf[iIdx++] = indexOffset;
        idxBuf[iIdx++] = indexOffset + 1;
        idxBuf[iIdx++] = indexOffset + 2;
        idxBuf[iIdx++] = indexOffset;
        idxBuf[iIdx++] = indexOffset + 2;
        idxBuf[iIdx++] = indexOffset + 3;
      }

      indexOffset += 4;
      quadCount++;
    }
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
