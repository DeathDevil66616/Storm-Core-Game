import { SEA_LEVEL_Y } from '../procedural';
import {
  HAS_CUSTOM_MODEL,
  ID_ICE,
  IS_CUBIC_EMPTY_OR_FLORA,
  IS_TRANSPARENT_TO_WATER,
  IS_WATER,
  ensureWaterCapacity,
  waterCounters,
  workerBufs,
} from './WorkerConstantsAndBuffers';

export function extractWaterMesh(params: {
  activeSlice: Uint16Array;
  layerHasVoid: Uint8Array;
  minLy: number;
  maxLy: number;
  minWaterLyInChunk: number;
  maxWaterLyInChunk: number;
  hasModifiedWater: boolean;
  dimsX: number;
  dimsZ: number;
  strideY: number;
  strideZ: number;
  lod: number;
  gridBaseWorldY: number;
  gridYOffset: number;
  greedyMeshing: boolean;
  getBlock: (lx: number, ly: number, lz: number) => number;
}): void {
  const {
    activeSlice,
    layerHasVoid,
    minLy,
    maxLy,
    minWaterLyInChunk,
    maxWaterLyInChunk,
    hasModifiedWater,
    dimsX,
    dimsZ,
    strideY,
    strideZ,
    lod,
    gridBaseWorldY,
    gridYOffset,
    greedyMeshing,
    getBlock,
  } = params;

  const maskBuffer = workerBufs.maskBuffer;
  let { wpIdx, wnIdx, wuvIdx, wiIdx, waterIndexOffset, waterQuadCount } = waterCounters;

  const startWaterLy = Math.max(minLy, minWaterLyInChunk);
  const endWaterLy = Math.min(maxLy, maxWaterLyInChunk + (hasModifiedWater ? 10 : 0));

  for (let ly = startWaterLy; ly <= endWaterLy; ly++) {
    if (layerHasVoid[ly - minLy] === 0) continue;
    const wy = gridBaseWorldY + ly * lod;
    const wy0 = ly * lod + gridYOffset;
    const isSeaLevelSlice = wy === SEA_LEVEL_Y;
    const wy1 = isSeaLevelSlice ? wy0 + 0.92 : wy0 + lod;

    maskBuffer.fill(0, 0, dimsX * dimsZ);
    let hasTopWater = false;

    const lyOffset = (ly - minLy) * strideY;
    for (let lz = 0; lz < dimsZ; lz++) {
      const rowOff = lz * dimsX;
      const zSliceOff = lyOffset + lz * strideZ;
      const z0 = lz * lod;
      const z1 = z0 + lod;
      for (let lx = 0; lx < dimsX; lx++) {
        const b = activeSlice[zSliceOff + lx];
        if (!IS_WATER[b]) continue;

        const x0 = lx * lod;
        const x1 = x0 + lod;

        const up = ly + 1 <= maxLy ? activeSlice[zSliceOff + strideY + lx] : 0;
        const isTopSurface = !IS_WATER[up] && up !== ID_ICE;
        if (isTopSurface) {
          maskBuffer[rowOff + lx] = 1;
          hasTopWater = true;
        }
        const sideTopWy = isSeaLevelSlice ? wy1 : isTopSurface ? wy1 - 0.08 : wy1;

        const down = getBlock(lx, ly - 1, lz);
        if (!IS_WATER[down] && (IS_TRANSPARENT_TO_WATER[down] || IS_CUBIC_EMPTY_OR_FLORA[down] || HAS_CUSTOM_MODEL[down])) {
          ensureWaterCapacity(waterQuadCount + 1);
          const { waterPosBuf, waterNormBuf, waterUvBuf, waterIdxBuf } = workerBufs;
          waterPosBuf[wpIdx++] = x0; waterPosBuf[wpIdx++] = wy0; waterPosBuf[wpIdx++] = z1;
          waterPosBuf[wpIdx++] = x0; waterPosBuf[wpIdx++] = wy0; waterPosBuf[wpIdx++] = z0;
          waterPosBuf[wpIdx++] = x1; waterPosBuf[wpIdx++] = wy0; waterPosBuf[wpIdx++] = z0;
          waterPosBuf[wpIdx++] = x1; waterPosBuf[wpIdx++] = wy0; waterPosBuf[wpIdx++] = z1;

          waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = -1; waterNormBuf[wnIdx++] = 0;
          waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = -1; waterNormBuf[wnIdx++] = 0;
          waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = -1; waterNormBuf[wnIdx++] = 0;
          waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = -1; waterNormBuf[wnIdx++] = 0;

          waterUvBuf[wuvIdx++] = 0; waterUvBuf[wuvIdx++] = 0;
          waterUvBuf[wuvIdx++] = 0; waterUvBuf[wuvIdx++] = 1;
          waterUvBuf[wuvIdx++] = 1; waterUvBuf[wuvIdx++] = 1;
          waterUvBuf[wuvIdx++] = 1; waterUvBuf[wuvIdx++] = 0;

          waterIdxBuf[wiIdx++] = waterIndexOffset;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 1;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 2;
          waterIdxBuf[wiIdx++] = waterIndexOffset;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 2;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 3;

          waterIndexOffset += 4;
          waterQuadCount++;
        }

        const east = getBlock(lx + 1, ly, lz);
        if (!IS_WATER[east] && (IS_TRANSPARENT_TO_WATER[east] || IS_CUBIC_EMPTY_OR_FLORA[east] || HAS_CUSTOM_MODEL[east])) {
          ensureWaterCapacity(waterQuadCount + 1);
          const { waterPosBuf, waterNormBuf, waterUvBuf, waterIdxBuf } = workerBufs;
          waterPosBuf[wpIdx++] = x1; waterPosBuf[wpIdx++] = sideTopWy; waterPosBuf[wpIdx++] = z0;
          waterPosBuf[wpIdx++] = x1; waterPosBuf[wpIdx++] = sideTopWy; waterPosBuf[wpIdx++] = z1;
          waterPosBuf[wpIdx++] = x1; waterPosBuf[wpIdx++] = wy0; waterPosBuf[wpIdx++] = z1;
          waterPosBuf[wpIdx++] = x1; waterPosBuf[wpIdx++] = wy0; waterPosBuf[wpIdx++] = z0;

          waterNormBuf[wnIdx++] = 1; waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 0;
          waterNormBuf[wnIdx++] = 1; waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 0;
          waterNormBuf[wnIdx++] = 1; waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 0;
          waterNormBuf[wnIdx++] = 1; waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 0;

          waterUvBuf[wuvIdx++] = 0; waterUvBuf[wuvIdx++] = 1;
          waterUvBuf[wuvIdx++] = 1; waterUvBuf[wuvIdx++] = 1;
          waterUvBuf[wuvIdx++] = 1; waterUvBuf[wuvIdx++] = 0;
          waterUvBuf[wuvIdx++] = 0; waterUvBuf[wuvIdx++] = 0;

          waterIdxBuf[wiIdx++] = waterIndexOffset;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 1;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 2;
          waterIdxBuf[wiIdx++] = waterIndexOffset;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 2;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 3;

          waterIndexOffset += 4;
          waterQuadCount++;
        }

        const west = getBlock(lx - 1, ly, lz);
        if (!IS_WATER[west] && (IS_TRANSPARENT_TO_WATER[west] || IS_CUBIC_EMPTY_OR_FLORA[west] || HAS_CUSTOM_MODEL[west])) {
          ensureWaterCapacity(waterQuadCount + 1);
          const { waterPosBuf, waterNormBuf, waterUvBuf, waterIdxBuf } = workerBufs;
          waterPosBuf[wpIdx++] = x0; waterPosBuf[wpIdx++] = sideTopWy; waterPosBuf[wpIdx++] = z1;
          waterPosBuf[wpIdx++] = x0; waterPosBuf[wpIdx++] = sideTopWy; waterPosBuf[wpIdx++] = z0;
          waterPosBuf[wpIdx++] = x0; waterPosBuf[wpIdx++] = wy0; waterPosBuf[wpIdx++] = z0;
          waterPosBuf[wpIdx++] = x0; waterPosBuf[wpIdx++] = wy0; waterPosBuf[wpIdx++] = z1;

          waterNormBuf[wnIdx++] = -1; waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 0;
          waterNormBuf[wnIdx++] = -1; waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 0;
          waterNormBuf[wnIdx++] = -1; waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 0;
          waterNormBuf[wnIdx++] = -1; waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 0;

          waterUvBuf[wuvIdx++] = 0; waterUvBuf[wuvIdx++] = 1;
          waterUvBuf[wuvIdx++] = 1; waterUvBuf[wuvIdx++] = 1;
          waterUvBuf[wuvIdx++] = 1; waterUvBuf[wuvIdx++] = 0;
          waterUvBuf[wuvIdx++] = 0; waterUvBuf[wuvIdx++] = 0;

          waterIdxBuf[wiIdx++] = waterIndexOffset;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 1;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 2;
          waterIdxBuf[wiIdx++] = waterIndexOffset;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 2;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 3;

          waterIndexOffset += 4;
          waterQuadCount++;
        }

        const south = getBlock(lx, ly, lz + 1);
        if (!IS_WATER[south] && (IS_TRANSPARENT_TO_WATER[south] || IS_CUBIC_EMPTY_OR_FLORA[south] || HAS_CUSTOM_MODEL[south])) {
          ensureWaterCapacity(waterQuadCount + 1);
          const { waterPosBuf, waterNormBuf, waterUvBuf, waterIdxBuf } = workerBufs;
          waterPosBuf[wpIdx++] = x1; waterPosBuf[wpIdx++] = sideTopWy; waterPosBuf[wpIdx++] = z1;
          waterPosBuf[wpIdx++] = x0; waterPosBuf[wpIdx++] = sideTopWy; waterPosBuf[wpIdx++] = z1;
          waterPosBuf[wpIdx++] = x0; waterPosBuf[wpIdx++] = wy0; waterPosBuf[wpIdx++] = z1;
          waterPosBuf[wpIdx++] = x1; waterPosBuf[wpIdx++] = wy0; waterPosBuf[wpIdx++] = z1;

          waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 1;
          waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 1;
          waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 1;
          waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 1;

          waterUvBuf[wuvIdx++] = 0; waterUvBuf[wuvIdx++] = 1;
          waterUvBuf[wuvIdx++] = 1; waterUvBuf[wuvIdx++] = 1;
          waterUvBuf[wuvIdx++] = 1; waterUvBuf[wuvIdx++] = 0;
          waterUvBuf[wuvIdx++] = 0; waterUvBuf[wuvIdx++] = 0;

          waterIdxBuf[wiIdx++] = waterIndexOffset;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 1;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 2;
          waterIdxBuf[wiIdx++] = waterIndexOffset;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 2;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 3;

          waterIndexOffset += 4;
          waterQuadCount++;
        }

        const north = getBlock(lx, ly, lz - 1);
        if (!IS_WATER[north] && (IS_TRANSPARENT_TO_WATER[north] || IS_CUBIC_EMPTY_OR_FLORA[north] || HAS_CUSTOM_MODEL[north])) {
          ensureWaterCapacity(waterQuadCount + 1);
          const { waterPosBuf, waterNormBuf, waterUvBuf, waterIdxBuf } = workerBufs;
          waterPosBuf[wpIdx++] = x0; waterPosBuf[wpIdx++] = sideTopWy; waterPosBuf[wpIdx++] = z0;
          waterPosBuf[wpIdx++] = x1; waterPosBuf[wpIdx++] = sideTopWy; waterPosBuf[wpIdx++] = z0;
          waterPosBuf[wpIdx++] = x1; waterPosBuf[wpIdx++] = wy0; waterPosBuf[wpIdx++] = z0;
          waterPosBuf[wpIdx++] = x0; waterPosBuf[wpIdx++] = wy0; waterPosBuf[wpIdx++] = z0;

          waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = -1;
          waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = -1;
          waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = -1;
          waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = -1;

          waterUvBuf[wuvIdx++] = 0; waterUvBuf[wuvIdx++] = 1;
          waterUvBuf[wuvIdx++] = 1; waterUvBuf[wuvIdx++] = 1;
          waterUvBuf[wuvIdx++] = 1; waterUvBuf[wuvIdx++] = 0;
          waterUvBuf[wuvIdx++] = 0; waterUvBuf[wuvIdx++] = 0;

          waterIdxBuf[wiIdx++] = waterIndexOffset;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 1;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 2;
          waterIdxBuf[wiIdx++] = waterIndexOffset;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 2;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 3;

          waterIndexOffset += 4;
          waterQuadCount++;
        }
      }
    }

    if (hasTopWater) {
      const topSurfaceWy = isSeaLevelSlice ? wy1 : wy1 - 0.08;
      for (let lz = 0; lz < dimsZ; lz++) {
        const rowOff = lz * dimsX;
        for (let lx = 0; lx < dimsX; lx++) {
          if (maskBuffer[rowOff + lx] === 0) continue;

          let w = 1;
          let h = 1;
          if (greedyMeshing) {
            while (lx + w < dimsX && maskBuffer[rowOff + lx + w] === 1) {
              w++;
            }
            let canExpand = true;
            while (lz + h < dimsZ) {
              const nextRow = (lz + h) * dimsX;
              for (let k = 0; k < w; k++) {
                if (maskBuffer[nextRow + lx + k] !== 1) {
                  canExpand = false;
                  break;
                }
              }
              if (!canExpand) break;
              h++;
            }
          }

          for (let dz = 0; dz < h; dz++) {
            const clearRow = (lz + dz) * dimsX;
            for (let dx = 0; dx < w; dx++) {
              maskBuffer[clearRow + lx + dx] = 0;
            }
          }

          const x0 = lx * lod;
          const x1 = (lx + w) * lod;
          const z0 = lz * lod;
          const z1 = (lz + h) * lod;

          ensureWaterCapacity(waterQuadCount + 1);
          const { waterPosBuf, waterNormBuf, waterUvBuf, waterIdxBuf } = workerBufs;
          waterPosBuf[wpIdx++] = x0; waterPosBuf[wpIdx++] = topSurfaceWy; waterPosBuf[wpIdx++] = z0;
          waterPosBuf[wpIdx++] = x0; waterPosBuf[wpIdx++] = topSurfaceWy; waterPosBuf[wpIdx++] = z1;
          waterPosBuf[wpIdx++] = x1; waterPosBuf[wpIdx++] = topSurfaceWy; waterPosBuf[wpIdx++] = z1;
          waterPosBuf[wpIdx++] = x1; waterPosBuf[wpIdx++] = topSurfaceWy; waterPosBuf[wpIdx++] = z0;

          waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 1; waterNormBuf[wnIdx++] = 0;
          waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 1; waterNormBuf[wnIdx++] = 0;
          waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 1; waterNormBuf[wnIdx++] = 0;
          waterNormBuf[wnIdx++] = 0; waterNormBuf[wnIdx++] = 1; waterNormBuf[wnIdx++] = 0;

          waterUvBuf[wuvIdx++] = 0; waterUvBuf[wuvIdx++] = 0;
          waterUvBuf[wuvIdx++] = 0; waterUvBuf[wuvIdx++] = h * lod;
          waterUvBuf[wuvIdx++] = w * lod; waterUvBuf[wuvIdx++] = h * lod;
          waterUvBuf[wuvIdx++] = w * lod; waterUvBuf[wuvIdx++] = 0;

          waterIdxBuf[wiIdx++] = waterIndexOffset;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 1;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 2;
          waterIdxBuf[wiIdx++] = waterIndexOffset;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 2;
          waterIdxBuf[wiIdx++] = waterIndexOffset + 3;

          waterIndexOffset += 4;
          waterQuadCount++;
        }
      }
    }
  }

  waterCounters.wpIdx = wpIdx;
  waterCounters.wnIdx = wnIdx;
  waterCounters.wuvIdx = wuvIdx;
  waterCounters.wiIdx = wiIdx;
  waterCounters.waterIndexOffset = waterIndexOffset;
  waterCounters.waterQuadCount = waterQuadCount;
}
