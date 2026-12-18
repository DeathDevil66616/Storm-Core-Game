import {
  crystalCounters,
  geomCounters,
  portalCounters,
  waterCounters,
  workerBufs,
} from './WorkerConstantsAndBuffers';
import {
  OCC_BAND_SIZE,
  OCC_NUM_Y,
  OCC_OVERWORLD_BASE_LOCAL_Y,
} from './ChunkOcclusionBuilder';

const MAX_SUBCHUNK_BUCKETS = 96; // 24 vertical bands * 2 Z quadrants * 2 X quadrants
const bucketCounts = new Int32Array(MAX_SUBCHUNK_BUCKETS);
const bucketRemap = new Int32Array(MAX_SUBCHUNK_BUCKETS);
const bucketToSection = new Int32Array(MAX_SUBCHUNK_BUCKETS);
const sectionWriteOffsets = new Int32Array(MAX_SUBCHUNK_BUCKETS);
const secMinX = new Float32Array(MAX_SUBCHUNK_BUCKETS);
const secMinY = new Float32Array(MAX_SUBCHUNK_BUCKETS);
const secMinZ = new Float32Array(MAX_SUBCHUNK_BUCKETS);
const secMaxX = new Float32Array(MAX_SUBCHUNK_BUCKETS);
const secMaxY = new Float32Array(MAX_SUBCHUNK_BUCKETS);
const secMaxZ = new Float32Array(MAX_SUBCHUNK_BUCKETS);

export function buildSubChunkSectionsAndBboxes(params: {
  lod: number;
  isInferno: boolean;
  occVisBits: Uint32Array;
  torchCount: number;
  minLy: number;
  maxLy: number;
  chunkSize: number;
}): {
  sectionsBuf: Float32Array;
  exactWaterBbox: number[] | undefined;
  exactPortalBbox: number[] | undefined;
  exactCrystalBbox: number[] | undefined;
  exactTorchBbox: number[] | undefined;
  chunkMinX: number;
  chunkMinY: number;
  chunkMinZ: number;
  chunkMaxX: number;
  chunkMaxY: number;
  chunkMaxZ: number;
} {
  const { lod, isInferno, occVisBits, torchCount, minLy, maxLy, chunkSize } = params;
  const {
    posBuf,
    tileBuf,
    idxBuf,
    quadBucketBuf,
    waterPosBuf,
    portalPosBuf,
    crystalPosBuf,
    torchBuf,
  } = workerBufs;
  const { quadCount } = geomCounters;
  const { wpIdx } = waterCounters;
  const { ppIdx } = portalCounters;
  const { cpIdx } = crystalCounters;

  let sectionsBuf: Float32Array;
  let chunkMinX = Infinity;
  let chunkMinY = Infinity;
  let chunkMinZ = Infinity;
  let chunkMaxX = -Infinity;
  let chunkMaxY = -Infinity;
  let chunkMaxZ = -Infinity;

  if (quadCount > 0) {
    bucketCounts.fill(0);
    const useHorizQuadrants = lod <= 2 && quadCount > 96;

    // Pass 1: Classify each quad into its 3D sub-chunk bucket (qy, qz, qx)
    for (let q = 0; q < quadCount; q++) {
      const vBase = q * 12;
      const midX = (posBuf[vBase] + posBuf[vBase + 6]) * 0.5;
      const midY = (posBuf[vBase + 1] + posBuf[vBase + 7]) * 0.5;
      const midZ = (posBuf[vBase + 2] + posBuf[vBase + 8]) * 0.5;

      const qx = useHorizQuadrants && midX >= 32 ? 1 : 0;
      const qz = useHorizQuadrants && midZ >= 32 ? 1 : 0;
      let qy = 0;
      if (isInferno) {
        qy = midY < 160 ? 0 : midY < 276 ? 1 : midY < 324 ? 2 : midY < 384 ? 3 : midY < 480 ? 4 : 5;
      } else {
        qy = Math.floor((midY - OCC_OVERWORLD_BASE_LOCAL_Y) / OCC_BAND_SIZE);
        if (qy < 0) qy = 0;
        else if (qy >= OCC_NUM_Y) qy = OCC_NUM_Y - 1;
      }

      const bId = (qy << 2) | (qz << 1) | qx;
      quadBucketBuf[q] = bId;
      bucketCounts[bId]++;
    }

    for (let b = 0; b < MAX_SUBCHUNK_BUCKETS; b++) {
      bucketRemap[b] = b;
    }
    const maxQyLoop = isInferno ? 6 : OCC_NUM_Y;
    for (let qxz = 0; qxz < 4; qxz++) {
      // Pass A: Downward merge into lower adjacent bucket
      for (let qy = 1; qy < maxQyLoop; qy++) {
        const b = (qy << 2) | qxz;
        const cnt = bucketCounts[b];
        if (cnt > 0 && cnt < 24) {
          const canMergeInferno = !(isInferno && (qy === 1 || qy === 5));
          const canMergeOcc =
            isInferno ||
            occVisBits.length === 0 ||
            ((occVisBits[b] & (1 << (15 + 2))) !== 0 &&
              (occVisBits[((qy - 1) << 2) | qxz] & (1 << (15 + 3))) !== 0);
          if (canMergeInferno && canMergeOcc) {
            let bDown = bucketRemap[((qy - 1) << 2) | qxz];
            while (bucketRemap[bDown] !== bDown) {
              bDown = bucketRemap[bDown];
            }
            if (bDown !== b && bucketCounts[bDown] > 0) {
              bucketRemap[b] = bDown;
              bucketCounts[bDown] += cnt;
              bucketCounts[b] = 0;
            }
          }
        }
      }
      // Pass B: Upward merge for any remaining micro-buckets into upper adjacent bucket
      for (let qy = 0; qy < maxQyLoop - 1; qy++) {
        const b = (qy << 2) | qxz;
        const cnt = bucketCounts[b];
        if (cnt > 0 && cnt < 24) {
          const canMergeInferno = !(isInferno && (qy === 0 || qy === 4));
          const canMergeOcc =
            isInferno ||
            occVisBits.length === 0 ||
            ((occVisBits[b] & (1 << (15 + 3))) !== 0 &&
              (occVisBits[((qy + 1) << 2) | qxz] & (1 << (15 + 2))) !== 0);
          if (canMergeInferno && canMergeOcc) {
            let bUp = bucketRemap[((qy + 1) << 2) | qxz];
            while (bucketRemap[bUp] !== bUp) {
              bUp = bucketRemap[bUp];
            }
            if (bUp !== b && bucketCounts[bUp] > 0) {
              bucketRemap[b] = bUp;
              bucketCounts[bUp] += cnt;
              bucketCounts[b] = 0;
            }
          }
        }
      }
    }

    for (let b = 0; b < MAX_SUBCHUNK_BUCKETS; b++) {
      let target = bucketRemap[b];
      while (bucketRemap[target] !== target) {
        target = bucketRemap[target];
      }
      bucketRemap[b] = target;
    }

    let numSections = 0;
    let runningIdxOffset = 0;
    for (let b = 0; b < MAX_SUBCHUNK_BUCKETS; b++) {
      if (bucketCounts[b] > 0) {
        const s = numSections++;
        bucketToSection[b] = s;
        sectionWriteOffsets[s] = runningIdxOffset;
        runningIdxOffset += bucketCounts[b] * 6;
        secMinX[s] = Infinity;
        secMinY[s] = Infinity;
        secMinZ[s] = Infinity;
        secMaxX[s] = -Infinity;
        secMaxY[s] = -Infinity;
        secMaxZ[s] = -Infinity;
      }
    }

    // Pass 2: Reorder index buffer in-place by section and compute exact vertex AABB per section
    for (let q = 0; q < quadCount; q++) {
      const s = bucketToSection[bucketRemap[quadBucketBuf[q]]];
      let wOff = sectionWriteOffsets[s];
      const vOff = q * 4;
      idxBuf[wOff++] = vOff;
      idxBuf[wOff++] = vOff + 1;
      idxBuf[wOff++] = vOff + 2;
      idxBuf[wOff++] = vOff;
      idxBuf[wOff++] = vOff + 2;
      idxBuf[wOff++] = vOff + 3;
      sectionWriteOffsets[s] = wOff;

      const vBase = q * 12;
      let qMinX = posBuf[vBase];
      let qMaxX = qMinX;
      let qMinY = posBuf[vBase + 1];
      let qMaxY = qMinY;
      let qMinZ = posBuf[vBase + 2];
      let qMaxZ = qMinZ;

      for (let v = 3; v < 12; v += 3) {
        const vx = posBuf[vBase + v];
        const vy = posBuf[vBase + v + 1];
        const vz = posBuf[vBase + v + 2];
        if (vx < qMinX) qMinX = vx;
        if (vx > qMaxX) qMaxX = vx;
        if (vy < qMinY) qMinY = vy;
        if (vy > qMaxY) qMaxY = vy;
        if (vz < qMinZ) qMinZ = vz;
        if (vz > qMaxZ) qMaxZ = vz;
      }

      const tile = tileBuf[vOff];
      if (tile === 542) {
        qMinX -= 21.0;
        qMaxX += 21.0;
        qMinY -= 2.0;
        qMaxY += 18.0;
        qMinZ -= 21.0;
        qMaxZ += 21.0;
      }

      if (qMinX < secMinX[s]) secMinX[s] = qMinX;
      if (qMaxX > secMaxX[s]) secMaxX[s] = qMaxX;
      if (qMinY < secMinY[s]) secMinY[s] = qMinY;
      if (qMaxY > secMaxY[s]) secMaxY[s] = qMaxY;
      if (qMinZ < secMinZ[s]) secMinZ[s] = qMinZ;
      if (qMaxZ > secMaxZ[s]) secMaxZ[s] = qMaxZ;
    }

    sectionsBuf = new Float32Array(numSections * 8);
    let secStartIdx = 0;
    for (let s = 0; s < numSections; s++) {
      const secEndIdx = sectionWriteOffsets[s];
      const secIdxCount = secEndIdx - secStartIdx;
      const sMinX = secMinX[s] - 0.6;
      const sMinY = secMinY[s] - 0.6;
      const sMinZ = secMinZ[s] - 0.6;
      const sMaxX = secMaxX[s] + 0.6;
      const sMaxY = secMaxY[s] + 0.6;
      const sMaxZ = secMaxZ[s] + 0.6;

      const base = s * 8;
      sectionsBuf[base] = secStartIdx;
      sectionsBuf[base + 1] = secIdxCount;
      sectionsBuf[base + 2] = sMinX;
      sectionsBuf[base + 3] = sMinY;
      sectionsBuf[base + 4] = sMinZ;
      sectionsBuf[base + 5] = sMaxX;
      sectionsBuf[base + 6] = sMaxY;
      sectionsBuf[base + 7] = sMaxZ;

      if (sMinX < chunkMinX) chunkMinX = sMinX;
      if (sMinY < chunkMinY) chunkMinY = sMinY;
      if (sMinZ < chunkMinZ) chunkMinZ = sMinZ;
      if (sMaxX > chunkMaxX) chunkMaxX = sMaxX;
      if (sMaxY > chunkMaxY) chunkMaxY = sMaxY;
      if (sMaxZ > chunkMaxZ) chunkMaxZ = sMaxZ;

      secStartIdx = secEndIdx;
    }
  } else {
    sectionsBuf = new Float32Array(0);
  }

  let exactWaterBbox: number[] | undefined = undefined;
  if (wpIdx > 0) {
    let wMinX = Infinity, wMinY = Infinity, wMinZ = Infinity;
    let wMaxX = -Infinity, wMaxY = -Infinity, wMaxZ = -Infinity;
    for (let i = 0; i < wpIdx; i += 3) {
      const x = waterPosBuf[i], y = waterPosBuf[i + 1], z = waterPosBuf[i + 2];
      if (x < wMinX) wMinX = x;
      if (x > wMaxX) wMaxX = x;
      if (y < wMinY) wMinY = y;
      if (y > wMaxY) wMaxY = y;
      if (z < wMinZ) wMinZ = z;
      if (z > wMaxZ) wMaxZ = z;
    }
    exactWaterBbox = [wMinX - 0.5, wMinY - 0.5, wMinZ - 0.5, wMaxX + 0.5, wMaxY + 0.5, wMaxZ + 0.5];
    if (exactWaterBbox[0] < chunkMinX) chunkMinX = exactWaterBbox[0];
    if (exactWaterBbox[1] < chunkMinY) chunkMinY = exactWaterBbox[1];
    if (exactWaterBbox[2] < chunkMinZ) chunkMinZ = exactWaterBbox[2];
    if (exactWaterBbox[3] > chunkMaxX) chunkMaxX = exactWaterBbox[3];
    if (exactWaterBbox[4] > chunkMaxY) chunkMaxY = exactWaterBbox[4];
    if (exactWaterBbox[5] > chunkMaxZ) chunkMaxZ = exactWaterBbox[5];
  }

  let exactPortalBbox: number[] | undefined = undefined;
  if (ppIdx > 0) {
    let pMinX = Infinity, pMinY = Infinity, pMinZ = Infinity;
    let pMaxX = -Infinity, pMaxY = -Infinity, pMaxZ = -Infinity;
    for (let i = 0; i < ppIdx; i += 3) {
      const x = portalPosBuf[i], y = portalPosBuf[i + 1], z = portalPosBuf[i + 2];
      if (x < pMinX) pMinX = x;
      if (x > pMaxX) pMaxX = x;
      if (y < pMinY) pMinY = y;
      if (y > pMaxY) pMaxY = y;
      if (z < pMinZ) pMinZ = z;
      if (z > pMaxZ) pMaxZ = z;
    }
    exactPortalBbox = [pMinX - 0.5, pMinY - 0.5, pMinZ - 0.5, pMaxX + 0.5, pMaxY + 0.5, pMaxZ + 0.5];
    if (exactPortalBbox[0] < chunkMinX) chunkMinX = exactPortalBbox[0];
    if (exactPortalBbox[1] < chunkMinY) chunkMinY = exactPortalBbox[1];
    if (exactPortalBbox[2] < chunkMinZ) chunkMinZ = exactPortalBbox[2];
    if (exactPortalBbox[3] > chunkMaxX) chunkMaxX = exactPortalBbox[3];
    if (exactPortalBbox[4] > chunkMaxY) chunkMaxY = exactPortalBbox[4];
    if (exactPortalBbox[5] > chunkMaxZ) chunkMaxZ = exactPortalBbox[5];
  }

  let exactCrystalBbox: number[] | undefined = undefined;
  if (cpIdx > 0) {
    let cMinX = Infinity, cMinY = Infinity, cMinZ = Infinity;
    let cMaxX = -Infinity, cMaxY = -Infinity, cMaxZ = -Infinity;
    for (let i = 0; i < cpIdx; i += 3) {
      const x = crystalPosBuf[i], y = crystalPosBuf[i + 1], z = crystalPosBuf[i + 2];
      if (x < cMinX) cMinX = x;
      if (x > cMaxX) cMaxX = x;
      if (y < cMinY) cMinY = y;
      if (y > cMaxY) cMaxY = y;
      if (z < cMinZ) cMinZ = z;
      if (z > cMaxZ) cMaxZ = z;
    }
    exactCrystalBbox = [cMinX - 0.5, cMinY - 0.5, cMinZ - 0.5, cMaxX + 0.5, cMaxY + 0.5, cMaxZ + 0.5];
    if (exactCrystalBbox[0] < chunkMinX) chunkMinX = exactCrystalBbox[0];
    if (exactCrystalBbox[1] < chunkMinY) chunkMinY = exactCrystalBbox[1];
    if (exactCrystalBbox[2] < chunkMinZ) chunkMinZ = exactCrystalBbox[2];
    if (exactCrystalBbox[3] > chunkMaxX) chunkMaxX = exactCrystalBbox[3];
    if (exactCrystalBbox[4] > chunkMaxY) chunkMaxY = exactCrystalBbox[4];
    if (exactCrystalBbox[5] > chunkMaxZ) chunkMaxZ = exactCrystalBbox[5];
  }

  let exactTorchBbox: number[] | undefined = undefined;
  if (torchCount > 0) {
    let tMinX = Infinity, tMinY = Infinity, tMinZ = Infinity;
    let tMaxX = -Infinity, tMaxY = -Infinity, tMaxZ = -Infinity;
    const tLen = torchCount * 3;
    for (let i = 0; i < tLen; i += 3) {
      const x = torchBuf[i], y = torchBuf[i + 1], z = torchBuf[i + 2];
      if (x < tMinX) tMinX = x;
      if (x > tMaxX) tMaxX = x;
      if (y < tMinY) tMinY = y;
      if (y > tMaxY) tMaxY = y;
      if (z < tMinZ) tMinZ = z;
      if (z > tMaxZ) tMaxZ = z;
    }
    exactTorchBbox = [tMinX - 0.8, tMinY - 0.4, tMinZ - 0.8, tMaxX + 0.8, tMaxY + 1.4, tMaxZ + 0.8];
    if (exactTorchBbox[0] < chunkMinX) chunkMinX = exactTorchBbox[0];
    if (exactTorchBbox[1] < chunkMinY) chunkMinY = exactTorchBbox[1];
    if (exactTorchBbox[2] < chunkMinZ) chunkMinZ = exactTorchBbox[2];
    if (exactTorchBbox[3] > chunkMaxX) chunkMaxX = exactTorchBbox[3];
    if (exactTorchBbox[4] > chunkMaxY) chunkMaxY = exactTorchBbox[4];
    if (exactTorchBbox[5] > chunkMaxZ) chunkMaxZ = exactTorchBbox[5];
  }

  if (!isFinite(chunkMinX)) {
    chunkMinX = 0;
    chunkMinY = minLy * lod;
    chunkMinZ = 0;
    chunkMaxX = chunkSize;
    chunkMaxY = (maxLy + 1) * lod;
    chunkMaxZ = chunkSize;
  }

  return {
    sectionsBuf,
    exactWaterBbox,
    exactPortalBbox,
    exactCrystalBbox,
    exactTorchBbox,
    chunkMinX,
    chunkMinY,
    chunkMinZ,
    chunkMaxX,
    chunkMaxY,
    chunkMaxZ,
  };
}
