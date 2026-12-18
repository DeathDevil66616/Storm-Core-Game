import * as THREE from 'three';
import type { WaterSimulator, LavaSimulator } from '../WaterSimulator';
import {
  packVoxelKey,
  unpackVoxelX,
  unpackVoxelY,
  unpackVoxelZ,
  VOXEL_STEP_X,
  VOXEL_STEP_Y,
  VOXEL_STEP_Z,
} from '../ModifiedBlocksIndex';
import { PerformanceProfiler } from '../../utils/PerformanceProfiler';
import type { ChunkState } from './ChunkTypes';

export function createWaterTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const cells = 5;
    const jitterX = new Float32Array(cells * cells);
    const jitterY = new Float32Array(cells * cells);
    for (let cy = 0; cy < cells; cy++) {
      for (let cx = 0; cx < cells; cx++) {
        const idx = cy * cells + cx;
        const h1 = Math.sin(cx * 127.1 + cy * 311.7) * 43758.5453;
        const h2 = Math.sin(cx * 269.5 + cy * 183.3) * 43758.5453;
        jitterX[idx] = 0.2 + 0.6 * (h1 - Math.floor(h1));
        jitterY[idx] = 0.2 + 0.6 * (h2 - Math.floor(h2));
      }
    }

    for (let py = 0; py < size; py++) {
      const ny = (py / size) * cells;
      const iy = Math.floor(ny);
      for (let px = 0; px < size; px++) {
        const nx = (px / size) * cells;
        const ix = Math.floor(nx);
        let d1 = 99.0;
        let d2 = 99.0;
        for (let oy = -1; oy <= 1; oy++) {
          const gy = ((iy + oy) % cells + cells) % cells;
          for (let ox = -1; ox <= 1; ox++) {
            const gx = ((ix + ox) % cells + cells) % cells;
            const cIdx = gy * cells + gx;
            const fx = ix + ox + jitterX[cIdx];
            const fy = iy + oy + jitterY[cIdx];
            const dx = nx - fx;
            const dy = ny - fy;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < d1) {
              d2 = d1;
              d1 = dist;
            } else if (dist < d2) {
              d2 = dist;
            }
          }
        }
        // Cellular caustic ridge (where d2 - d1 approaches 0) + subtle wave harmonic
        const edge = Math.max(0, 1.0 - Math.min(1.0, (d2 - d1) * 2.4));
        const caustic = Math.pow(edge, 2.2);
        const ripple =
          0.5 +
          0.5 *
            Math.sin((px / size) * Math.PI * 4.0 + Math.cos((py / size) * Math.PI * 4.0) * 1.4);
        const crest = Math.min(1.0, caustic * 0.78 + ripple * 0.16);
        const off = (py * size + px) * 4;
        data[off] = Math.round(168 + crest * 87);
        data[off + 1] = Math.round(218 + crest * 37);
        data[off + 2] = Math.round(242 + crest * 13);
        data[off + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.repeat.set(1, 1);
  return texture;
}

// Reusable pre-allocated memory buffers for water & lava geometry generation to eliminate garbage collection spikes
let waterPosBuf = new Float32Array(4096);
let waterNormBuf = new Float32Array(4096);
let waterUvBuf = new Float32Array(2732);

let lavaPosBuf = new Float32Array(4096);
let lavaNormBuf = new Float32Array(4096);
let lavaUvBuf = new Float32Array(2732);
let lavaColBuf = new Float32Array(4096);
let lavaTileBuf = new Float32Array(1366);

function ensureWaterBufferCapacity(posNeeded: number, uvNeeded: number) {
  if (posNeeded > waterPosBuf.length) {
    const newCap = Math.max(waterPosBuf.length * 2, posNeeded + 4096);
    const nextPos = new Float32Array(newCap);
    nextPos.set(waterPosBuf);
    waterPosBuf = nextPos;

    const nextNorm = new Float32Array(newCap);
    nextNorm.set(waterNormBuf);
    waterNormBuf = nextNorm;
  }
  if (uvNeeded > waterUvBuf.length) {
    const newCap = Math.max(waterUvBuf.length * 2, uvNeeded + 2732);
    const nextUv = new Float32Array(newCap);
    nextUv.set(waterUvBuf);
    waterUvBuf = nextUv;
  }
}

function ensureLavaBufferCapacity(posNeeded: number, uvNeeded: number, tileNeeded: number) {
  if (posNeeded > lavaPosBuf.length) {
    const newCap = Math.max(lavaPosBuf.length * 2, posNeeded + 4096);
    const nextPos = new Float32Array(newCap);
    nextPos.set(lavaPosBuf);
    lavaPosBuf = nextPos;

    const nextNorm = new Float32Array(newCap);
    nextNorm.set(lavaNormBuf);
    lavaNormBuf = nextNorm;

    const nextCol = new Float32Array(newCap);
    nextCol.set(lavaColBuf);
    lavaColBuf = nextCol;
  }
  if (uvNeeded > lavaUvBuf.length) {
    const newCap = Math.max(lavaUvBuf.length * 2, uvNeeded + 2732);
    const nextUv = new Float32Array(newCap);
    nextUv.set(lavaUvBuf);
    lavaUvBuf = nextUv;
  }
  if (tileNeeded > lavaTileBuf.length) {
    const newCap = Math.max(lavaTileBuf.length * 2, tileNeeded + 1366);
    const nextTile = new Float32Array(newCap);
    nextTile.set(lavaTileBuf);
    lavaTileBuf = nextTile;
  }
}

export function getFluidPoolBytes(): number {
  return (
    waterPosBuf.byteLength +
    waterNormBuf.byteLength +
    waterUvBuf.byteLength +
    lavaPosBuf.byteLength +
    lavaNormBuf.byteLength +
    lavaUvBuf.byteLength +
    lavaColBuf.byteLength +
    lavaTileBuf.byteLength
  );
}

export function shrinkFluidScratchBuffers(): void {
  if (waterPosBuf.length > 4096) waterPosBuf = new Float32Array(4096);
  if (waterNormBuf.length > 4096) waterNormBuf = new Float32Array(4096);
  if (waterUvBuf.length > 2732) waterUvBuf = new Float32Array(2732);
  if (lavaPosBuf.length > 4096) lavaPosBuf = new Float32Array(4096);
  if (lavaNormBuf.length > 4096) lavaNormBuf = new Float32Array(4096);
  if (lavaUvBuf.length > 2732) lavaUvBuf = new Float32Array(2732);
  if (lavaColBuf.length > 4096) lavaColBuf = new Float32Array(4096);
  if (lavaTileBuf.length > 1366) lavaTileBuf = new Float32Array(1366);
}

export interface FluidMeshBuildInfo {
  vertexCount: number;
  pIdx: number;
  nIdx: number;
  uvIdx: number;
  cIdx: number;
  tIdx: number;
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

const fluidBuildScratch: FluidMeshBuildInfo = {
  vertexCount: 0,
  pIdx: 0,
  nIdx: 0,
  uvIdx: 0,
  cIdx: 0,
  tIdx: 0,
  minX: Infinity,
  minY: Infinity,
  minZ: Infinity,
  maxX: -Infinity,
  maxY: -Infinity,
  maxZ: -Infinity,
};

export function fillWaterGeometryBuffers(
  chunk: ChunkState,
  waterSimulator: WaterSimulator
): FluidMeshBuildInfo {
  fluidBuildScratch.vertexCount = 0;
  fluidBuildScratch.pIdx = 0;
  fluidBuildScratch.nIdx = 0;
  fluidBuildScratch.uvIdx = 0;
  fluidBuildScratch.cIdx = 0;
  fluidBuildScratch.tIdx = 0;
  fluidBuildScratch.minX = Infinity;
  fluidBuildScratch.minY = Infinity;
  fluidBuildScratch.minZ = Infinity;
  fluidBuildScratch.maxX = -Infinity;
  fluidBuildScratch.maxY = -Infinity;
  fluidBuildScratch.maxZ = -Infinity;

  if (!chunk.waterData || chunk.waterData.size === 0) {
    return fluidBuildScratch;
  }

  let pIdx = 0;
  let nIdx = 0;
  let uvIdx = 0;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  const waterData = chunk.waterData;

  const hasWaterAt = (wx: number, wy: number, wz: number, vKey: number): boolean => {
    if (waterSimulator.isNaturalWater(wx, wy, wz, vKey)) return true;
    if ((waterData.get(vKey) ?? 0) > 0) return true;
    return waterSimulator.getWater(wx, wy, wz, vKey) > 0;
  };

  const getWaterHeight = (wx: number, wy: number, wz: number, vKey: number): number => {
    if (waterSimulator.isSolid(wx, wy, wz, vKey)) {
      return -1;
    }
    const keyAbove = vKey + VOXEL_STEP_Y;
    if (waterSimulator.isNaturalWater(wx, wy, wz, vKey)) {
      return hasWaterAt(wx, wy + 1, wz, keyAbove) ? 1.0 : 0.92;
    }
    const dat = waterData.get(vKey);
    if (dat !== undefined && dat > 0) {
      return hasWaterAt(wx, wy + 1, wz, keyAbove)
        ? 1.0
        : Math.max(0.04, Math.min(0.92, (dat / 25) * 0.92));
    }
    const sim = waterSimulator.getWater(wx, wy, wz, vKey);
    if (sim > 0) {
      return hasWaterAt(wx, wy + 1, wz, keyAbove)
        ? 1.0
        : Math.max(0.04, Math.min(0.92, (sim / 25) * 0.92));
    }
    return 0;
  };

  const addQuad = (
    p0x: number, p0y: number, p0z: number,
    p1x: number, p1y: number, p1z: number,
    p2x: number, p2y: number, p2z: number,
    p3x: number, p3y: number, p3z: number,
    nx: number, ny: number, nz: number,
    u0: number, v0: number,
    u1: number, v1: number,
    u2: number, v2: number,
    u3: number, v3: number
  ) => {
    ensureWaterBufferCapacity(pIdx + 18, uvIdx + 12);

    if (p0x < minX) minX = p0x;
    if (p1x < minX) minX = p1x;
    if (p2x < minX) minX = p2x;
    if (p3x < minX) minX = p3x;
    if (p0x > maxX) maxX = p0x;
    if (p1x > maxX) maxX = p1x;
    if (p2x > maxX) maxX = p2x;
    if (p3x > maxX) maxX = p3x;

    if (p0y < minY) minY = p0y;
    if (p1y < minY) minY = p1y;
    if (p2y < minY) minY = p2y;
    if (p3y < minY) minY = p3y;
    if (p0y > maxY) maxY = p0y;
    if (p1y > maxY) maxY = p1y;
    if (p2y > maxY) maxY = p2y;
    if (p3y > maxY) maxY = p3y;

    if (p0z < minZ) minZ = p0z;
    if (p1z < minZ) minZ = p1z;
    if (p2z < minZ) minZ = p2z;
    if (p3z < minZ) minZ = p3z;
    if (p0z > maxZ) maxZ = p0z;
    if (p1z > maxZ) maxZ = p1z;
    if (p2z > maxZ) maxZ = p2z;
    if (p3z > maxZ) maxZ = p3z;

    waterPosBuf[pIdx++] = p0x; waterPosBuf[pIdx++] = p0y; waterPosBuf[pIdx++] = p0z;
    waterPosBuf[pIdx++] = p1x; waterPosBuf[pIdx++] = p1y; waterPosBuf[pIdx++] = p1z;
    waterPosBuf[pIdx++] = p2x; waterPosBuf[pIdx++] = p2y; waterPosBuf[pIdx++] = p2z;

    waterNormBuf[nIdx++] = nx; waterNormBuf[nIdx++] = ny; waterNormBuf[nIdx++] = nz;
    waterNormBuf[nIdx++] = nx; waterNormBuf[nIdx++] = ny; waterNormBuf[nIdx++] = nz;
    waterNormBuf[nIdx++] = nx; waterNormBuf[nIdx++] = ny; waterNormBuf[nIdx++] = nz;

    waterUvBuf[uvIdx++] = u0; waterUvBuf[uvIdx++] = v0;
    waterUvBuf[uvIdx++] = u1; waterUvBuf[uvIdx++] = v1;
    waterUvBuf[uvIdx++] = u2; waterUvBuf[uvIdx++] = v2;

    waterPosBuf[pIdx++] = p0x; waterPosBuf[pIdx++] = p0y; waterPosBuf[pIdx++] = p0z;
    waterPosBuf[pIdx++] = p2x; waterPosBuf[pIdx++] = p2y; waterPosBuf[pIdx++] = p2z;
    waterPosBuf[pIdx++] = p3x; waterPosBuf[pIdx++] = p3y; waterPosBuf[pIdx++] = p3z;

    waterNormBuf[nIdx++] = nx; waterNormBuf[nIdx++] = ny; waterNormBuf[nIdx++] = nz;
    waterNormBuf[nIdx++] = nx; waterNormBuf[nIdx++] = ny; waterNormBuf[nIdx++] = nz;
    waterNormBuf[nIdx++] = nx; waterNormBuf[nIdx++] = ny; waterNormBuf[nIdx++] = nz;

    waterUvBuf[uvIdx++] = u0; waterUvBuf[uvIdx++] = v0;
    waterUvBuf[uvIdx++] = u2; waterUvBuf[uvIdx++] = v2;
    waterUvBuf[uvIdx++] = u3; waterUvBuf[uvIdx++] = v3;
  };

  for (const [key, layers] of waterData.entries()) {
    let x: number, y: number, z: number, vKey: number;
    if (typeof key === 'number') {
      vKey = key;
      x = unpackVoxelX(key);
      y = unpackVoxelY(key);
      z = unpackVoxelZ(key);
    } else {
      const c1 = key.indexOf(',');
      const c2 = key.indexOf(',', c1 + 1);
      x = parseInt(key.slice(0, c1), 10);
      y = parseInt(key.slice(c1 + 1, c2), 10);
      z = parseInt(key.slice(c2 + 1), 10);
      vKey = packVoxelKey(x, y, z);
    }

    const hAbove = getWaterHeight(x, y + 1, z, vKey + VOXEL_STEP_Y);
    const h = hAbove > 0 ? 1.0 : Math.max(0.04, Math.min(0.92, (layers / 25) * 0.92));
    const topY = y + h;
    const botY = y;

    if (hAbove < 0.01 && (hAbove !== -1 || h < 0.999)) {
      addQuad(
        x, topY, z,
        x, topY, z + 1,
        x + 1, topY, z + 1,
        x + 1, topY, z,
        0, 1, 0,
        x, z,
        x, z + 1,
        x + 1, z + 1,
        x + 1, z
      );
    }

    const hBelow = getWaterHeight(x, y - 1, z, vKey - VOXEL_STEP_Y);
    if (hBelow !== -1 && hBelow < 0.99) {
      addQuad(
        x, botY, z,
        x + 1, botY, z,
        x + 1, botY, z + 1,
        x, botY, z + 1,
        0, -1, 0,
        x, z,
        x + 1, z,
        x + 1, z + 1,
        x, z + 1
      );
    }

    const hEast = getWaterHeight(x + 1, y, z, vKey + VOXEL_STEP_X);
    if (hEast !== -1 && h > hEast) {
      const stepY = y + Math.max(0, hEast);
      addQuad(
        x + 1, stepY, z,
        x + 1, topY, z,
        x + 1, topY, z + 1,
        x + 1, stepY, z + 1,
        1, 0, 0,
        z, stepY,
        z, topY,
        z + 1, topY,
        z + 1, stepY
      );
    }

    const hWest = getWaterHeight(x - 1, y, z, vKey - VOXEL_STEP_X);
    if (hWest !== -1 && h > hWest) {
      const stepY = y + Math.max(0, hWest);
      addQuad(
        x, stepY, z + 1,
        x, topY, z + 1,
        x, topY, z,
        x, stepY, z,
        -1, 0, 0,
        z + 1, stepY,
        z + 1, topY,
        z, topY,
        z, stepY
      );
    }

    const hSouth = getWaterHeight(x, y, z + 1, vKey + VOXEL_STEP_Z);
    if (hSouth !== -1 && h > hSouth) {
      const stepY = y + Math.max(0, hSouth);
      addQuad(
        x + 1, stepY, z + 1,
        x + 1, topY, z + 1,
        x, topY, z + 1,
        x, stepY, z + 1,
        0, 0, 1,
        x + 1, stepY,
        x + 1, topY,
        x, topY,
        x, stepY
      );
    }

    const hNorth = getWaterHeight(x, y, z - 1, vKey - VOXEL_STEP_Z);
    if (hNorth !== -1 && h > hNorth) {
      const stepY = y + Math.max(0, hNorth);
      addQuad(
        x, stepY, z,
        x, topY, z,
        x + 1, topY, z,
        x + 1, stepY, z,
        0, 0, -1,
        x, stepY,
        x, topY,
        x + 1, topY,
        x + 1, stepY
      );
    }
  }

  fluidBuildScratch.vertexCount = (pIdx / 3) | 0;
  fluidBuildScratch.pIdx = pIdx;
  fluidBuildScratch.nIdx = nIdx;
  fluidBuildScratch.uvIdx = uvIdx;
  fluidBuildScratch.minX = minX;
  fluidBuildScratch.minY = minY;
  fluidBuildScratch.minZ = minZ;
  fluidBuildScratch.maxX = maxX;
  fluidBuildScratch.maxY = maxY;
  fluidBuildScratch.maxZ = maxZ;
  return fluidBuildScratch;
}

export function fillLavaGeometryBuffers(
  chunk: ChunkState,
  lavaSimulator: LavaSimulator
): FluidMeshBuildInfo {
  fluidBuildScratch.vertexCount = 0;
  fluidBuildScratch.pIdx = 0;
  fluidBuildScratch.nIdx = 0;
  fluidBuildScratch.uvIdx = 0;
  fluidBuildScratch.cIdx = 0;
  fluidBuildScratch.tIdx = 0;
  fluidBuildScratch.minX = Infinity;
  fluidBuildScratch.minY = Infinity;
  fluidBuildScratch.minZ = Infinity;
  fluidBuildScratch.maxX = -Infinity;
  fluidBuildScratch.maxY = -Infinity;
  fluidBuildScratch.maxZ = -Infinity;

  if (!chunk.lavaData || chunk.lavaData.size === 0) {
    return fluidBuildScratch;
  }

  let pIdx = 0;
  let nIdx = 0;
  let uvIdx = 0;
  let cIdx = 0;
  let tIdx = 0;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  const lavaData = chunk.lavaData;

  const getLavaHeight = (wx: number, wy: number, wz: number, vKey: number): number => {
    if (lavaSimulator.isSolid(wx, wy, wz, vKey)) {
      return -1;
    }
    if (lavaSimulator.isNaturalOrModLavaBlock(wx, wy, wz, vKey)) {
      return 0.9375;
    }
    const dat = lavaData.get(vKey);
    if (dat !== undefined) {
      return Math.max(0.125, Math.min(0.9375, dat / 16));
    }
    const sim = lavaSimulator.getLava(wx, wy, wz, vKey);
    if (sim > 0) {
      return Math.max(0.125, Math.min(0.9375, sim / 16));
    }
    return 0;
  };

  const addQuad = (
    p0x: number, p0y: number, p0z: number,
    p1x: number, p1y: number, p1z: number,
    p2x: number, p2y: number, p2z: number,
    p3x: number, p3y: number, p3z: number,
    nx: number, ny: number, nz: number
  ) => {
    ensureLavaBufferCapacity(pIdx + 18, uvIdx + 12, tIdx + 6);

    if (p0x < minX) minX = p0x;
    if (p1x < minX) minX = p1x;
    if (p2x < minX) minX = p2x;
    if (p3x < minX) minX = p3x;
    if (p0x > maxX) maxX = p0x;
    if (p1x > maxX) maxX = p1x;
    if (p2x > maxX) maxX = p2x;
    if (p3x > maxX) maxX = p3x;

    if (p0y < minY) minY = p0y;
    if (p1y < minY) minY = p1y;
    if (p2y < minY) minY = p2y;
    if (p3y < minY) minY = p3y;
    if (p0y > maxY) maxY = p0y;
    if (p1y > maxY) maxY = p1y;
    if (p2y > maxY) maxY = p2y;
    if (p3y > maxY) maxY = p3y;

    if (p0z < minZ) minZ = p0z;
    if (p1z < minZ) minZ = p1z;
    if (p2z < minZ) minZ = p2z;
    if (p3z < minZ) minZ = p3z;
    if (p0z > maxZ) maxZ = p0z;
    if (p1z > maxZ) maxZ = p1z;
    if (p2z > maxZ) maxZ = p2z;
    if (p3z > maxZ) maxZ = p3z;

    lavaPosBuf[pIdx++] = p0x; lavaPosBuf[pIdx++] = p0y; lavaPosBuf[pIdx++] = p0z;
    lavaPosBuf[pIdx++] = p1x; lavaPosBuf[pIdx++] = p1y; lavaPosBuf[pIdx++] = p1z;
    lavaPosBuf[pIdx++] = p2x; lavaPosBuf[pIdx++] = p2y; lavaPosBuf[pIdx++] = p2z;
    lavaPosBuf[pIdx++] = p0x; lavaPosBuf[pIdx++] = p0y; lavaPosBuf[pIdx++] = p0z;
    lavaPosBuf[pIdx++] = p2x; lavaPosBuf[pIdx++] = p2y; lavaPosBuf[pIdx++] = p2z;
    lavaPosBuf[pIdx++] = p3x; lavaPosBuf[pIdx++] = p3y; lavaPosBuf[pIdx++] = p3z;

    for (let i = 0; i < 6; i++) {
      lavaNormBuf[nIdx++] = nx; lavaNormBuf[nIdx++] = ny; lavaNormBuf[nIdx++] = nz;
      lavaColBuf[cIdx++] = 1.85; lavaColBuf[cIdx++] = 1.45; lavaColBuf[cIdx++] = 0.95;
      lavaTileBuf[tIdx++] = 501;
    }

    lavaUvBuf[uvIdx++] = 0; lavaUvBuf[uvIdx++] = 0;
    lavaUvBuf[uvIdx++] = 0; lavaUvBuf[uvIdx++] = 1;
    lavaUvBuf[uvIdx++] = 1; lavaUvBuf[uvIdx++] = 1;
    lavaUvBuf[uvIdx++] = 0; lavaUvBuf[uvIdx++] = 0;
    lavaUvBuf[uvIdx++] = 1; lavaUvBuf[uvIdx++] = 1;
    lavaUvBuf[uvIdx++] = 1; lavaUvBuf[uvIdx++] = 0;
  };

  for (const [key, layers] of lavaData.entries()) {
    let x: number, y: number, z: number, vKey: number;
    if (typeof key === 'number') {
      vKey = key;
      x = unpackVoxelX(key);
      y = unpackVoxelY(key);
      z = unpackVoxelZ(key);
    } else {
      const c1 = key.indexOf(',');
      const c2 = key.indexOf(',', c1 + 1);
      x = parseInt(key.slice(0, c1), 10);
      y = parseInt(key.slice(c1 + 1, c2), 10);
      z = parseInt(key.slice(c2 + 1), 10);
      vKey = packVoxelKey(x, y, z);
    }

    const h = Math.max(0.125, Math.min(0.9375, layers / 16));
    const topY = y + h;
    const botY = y;

    const hAbove = getLavaHeight(x, y + 1, z, vKey + VOXEL_STEP_Y);
    if (hAbove !== -1 && hAbove < 0.90) {
      addQuad(
        x, topY, z,
        x, topY, z + 1,
        x + 1, topY, z + 1,
        x + 1, topY, z,
        0, 1, 0
      );
    }

    const hBelow = getLavaHeight(x, y - 1, z, vKey - VOXEL_STEP_Y);
    if (hBelow !== -1 && hBelow < 0.90) {
      addQuad(
        x, botY, z,
        x + 1, botY, z,
        x + 1, botY, z + 1,
        x, botY, z + 1,
        0, -1, 0
      );
    }

    const hEast = getLavaHeight(x + 1, y, z, vKey + VOXEL_STEP_X);
    if (hEast !== -1 && h > hEast) {
      const stepY = y + Math.max(0, hEast);
      addQuad(
        x + 1, stepY, z,
        x + 1, topY, z,
        x + 1, topY, z + 1,
        x + 1, stepY, z + 1,
        1, 0, 0
      );
    }

    const hWest = getLavaHeight(x - 1, y, z, vKey - VOXEL_STEP_X);
    if (hWest !== -1 && h > hWest) {
      const stepY = y + Math.max(0, hWest);
      addQuad(
        x, stepY, z + 1,
        x, topY, z + 1,
        x, topY, z,
        x, stepY, z,
        -1, 0, 0
      );
    }

    const hSouth = getLavaHeight(x, y, z + 1, vKey + VOXEL_STEP_Z);
    if (hSouth !== -1 && h > hSouth) {
      const stepY = y + Math.max(0, hSouth);
      addQuad(
        x + 1, stepY, z + 1,
        x + 1, topY, z + 1,
        x, topY, z + 1,
        x, stepY, z + 1,
        0, 0, 1
      );
    }

    const hNorth = getLavaHeight(x, y, z - 1, vKey - VOXEL_STEP_Z);
    if (hNorth !== -1 && h > hNorth) {
      const stepY = y + Math.max(0, hNorth);
      addQuad(
        x, stepY, z,
        x, topY, z,
        x + 1, topY, z,
        x + 1, stepY, z,
        0, 0, -1
      );
    }
  }

  fluidBuildScratch.vertexCount = (pIdx / 3) | 0;
  fluidBuildScratch.pIdx = pIdx;
  fluidBuildScratch.nIdx = nIdx;
  fluidBuildScratch.uvIdx = uvIdx;
  fluidBuildScratch.cIdx = cIdx;
  fluidBuildScratch.tIdx = tIdx;
  fluidBuildScratch.minX = minX;
  fluidBuildScratch.minY = minY;
  fluidBuildScratch.minZ = minZ;
  fluidBuildScratch.maxX = maxX;
  fluidBuildScratch.maxY = maxY;
  fluidBuildScratch.maxZ = maxZ;
  return fluidBuildScratch;
}

export function applyWaterGeometryUpdate(
  chunk: ChunkState,
  info: FluidMeshBuildInfo,
  waterMaterial: THREE.MeshLambertMaterial,
  group: THREE.Group,
  adjustChunkTierBytes: (lod: number, delta: number) => void
): THREE.BufferGeometry {
  const existingGeom = chunk.waterMesh?.geometry;
  const existingPos = existingGeom?.getAttribute('position') as THREE.BufferAttribute | undefined;
  const existingCapVerts = existingPos ? existingPos.count : 0;

  if (chunk.waterMesh && existingGeom && existingPos && existingCapVerts >= info.vertexCount) {
    (existingPos.array as Float32Array).set(waterPosBuf.subarray(0, info.pIdx));
    existingPos.needsUpdate = true;
    const existingNorm = existingGeom.getAttribute('normal') as THREE.BufferAttribute;
    (existingNorm.array as Float32Array).set(waterNormBuf.subarray(0, info.nIdx));
    existingNorm.needsUpdate = true;
    const existingUv = existingGeom.getAttribute('uv') as THREE.BufferAttribute;
    (existingUv.array as Float32Array).set(waterUvBuf.subarray(0, info.uvIdx));
    existingUv.needsUpdate = true;

    existingGeom.setDrawRange(0, info.vertexCount);
    if (!existingGeom.boundingBox) existingGeom.boundingBox = new THREE.Box3();
    existingGeom.boundingBox.min.set(info.minX, info.minY, info.minZ);
    existingGeom.boundingBox.max.set(info.maxX, info.maxY, info.maxZ);
    if (!existingGeom.boundingSphere) existingGeom.boundingSphere = new THREE.Sphere();
    existingGeom.boundingBox.getBoundingSphere(existingGeom.boundingSphere);
    return existingGeom;
  }

  const capVerts = Math.max(info.vertexCount, existingCapVerts > 0 ? existingCapVerts * 2 : 0, 128);
  const posArr = new Float32Array(capVerts * 3);
  posArr.set(waterPosBuf.subarray(0, info.pIdx));
  const normArr = new Float32Array(capVerts * 3);
  normArr.set(waterNormBuf.subarray(0, info.nIdx));
  const uvArr = new Float32Array(capVerts * 2);
  uvArr.set(waterUvBuf.subarray(0, info.uvIdx));

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  geom.setDrawRange(0, info.vertexCount);
  geom.boundingBox = new THREE.Box3(
    new THREE.Vector3(info.minX, info.minY, info.minZ),
    new THREE.Vector3(info.maxX, info.maxY, info.maxZ)
  );
  geom.boundingSphere = new THREE.Sphere();
  geom.boundingBox.getBoundingSphere(geom.boundingSphere);

  const prevBytes = chunk.waterBufferBytes ?? 0;
  const nextBytes = posArr.byteLength + normArr.byteLength + uvArr.byteLength;
  if (prevBytes > 0) {
    PerformanceProfiler.recordResourceDisposed('geometries', 1);
  }
  PerformanceProfiler.recordResourceCreated('geometries', 1);
  chunk.waterBufferBytes = nextBytes;
  adjustChunkTierBytes(chunk.terrainBufferLod ?? chunk.lod, nextBytes - prevBytes);

  if (chunk.waterMesh) {
    chunk.waterMesh.geometry.dispose();
    chunk.waterMesh.geometry = geom;
  } else {
    chunk.waterMesh = new THREE.Mesh(geom, waterMaterial);
    chunk.waterMesh.renderOrder = 10;
    chunk.waterMesh.frustumCulled = true;
    chunk.waterMesh.matrixAutoUpdate = false;
    chunk.waterMesh.updateMatrix();
    group.add(chunk.waterMesh);
  }
  return geom;
}

export function applyLavaGeometryUpdate(
  chunk: ChunkState,
  info: FluidMeshBuildInfo,
  material: THREE.MeshLambertMaterial,
  group: THREE.Group,
  adjustChunkTierBytes: (lod: number, delta: number) => void
): THREE.BufferGeometry {
  const existingGeom = chunk.lavaMesh?.geometry;
  const existingPos = existingGeom?.getAttribute('position') as THREE.BufferAttribute | undefined;
  const existingCapVerts = existingPos ? existingPos.count : 0;

  if (chunk.lavaMesh && existingGeom && existingPos && existingCapVerts >= info.vertexCount) {
    (existingPos.array as Float32Array).set(lavaPosBuf.subarray(0, info.pIdx));
    existingPos.needsUpdate = true;
    const existingNorm = existingGeom.getAttribute('normal') as THREE.BufferAttribute;
    (existingNorm.array as Float32Array).set(lavaNormBuf.subarray(0, info.nIdx));
    existingNorm.needsUpdate = true;
    const existingUv = existingGeom.getAttribute('uv') as THREE.BufferAttribute;
    (existingUv.array as Float32Array).set(lavaUvBuf.subarray(0, info.uvIdx));
    existingUv.needsUpdate = true;
    const existingCol = existingGeom.getAttribute('color') as THREE.BufferAttribute;
    (existingCol.array as Float32Array).set(lavaColBuf.subarray(0, info.cIdx));
    existingCol.needsUpdate = true;
    const existingTile = existingGeom.getAttribute('tileIndex') as THREE.BufferAttribute;
    (existingTile.array as Float32Array).set(lavaTileBuf.subarray(0, info.tIdx));
    existingTile.needsUpdate = true;

    existingGeom.setDrawRange(0, info.vertexCount);
    if (!existingGeom.boundingBox) existingGeom.boundingBox = new THREE.Box3();
    existingGeom.boundingBox.min.set(info.minX, info.minY, info.minZ);
    existingGeom.boundingBox.max.set(info.maxX, info.maxY, info.maxZ);
    if (!existingGeom.boundingSphere) existingGeom.boundingSphere = new THREE.Sphere();
    existingGeom.boundingBox.getBoundingSphere(existingGeom.boundingSphere);
    return existingGeom;
  }

  const capVerts = Math.max(info.vertexCount, existingCapVerts > 0 ? existingCapVerts * 2 : 0, 128);
  const posArr = new Float32Array(capVerts * 3);
  posArr.set(lavaPosBuf.subarray(0, info.pIdx));
  const normArr = new Float32Array(capVerts * 3);
  normArr.set(lavaNormBuf.subarray(0, info.nIdx));
  const uvArr = new Float32Array(capVerts * 2);
  uvArr.set(lavaUvBuf.subarray(0, info.uvIdx));
  const colArr = new Float32Array(capVerts * 3);
  colArr.set(lavaColBuf.subarray(0, info.cIdx));
  const tileArr = new Float32Array(capVerts);
  tileArr.set(lavaTileBuf.subarray(0, info.tIdx));

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  geom.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  geom.setAttribute('tileIndex', new THREE.BufferAttribute(tileArr, 1));
  geom.setDrawRange(0, info.vertexCount);
  geom.boundingBox = new THREE.Box3(
    new THREE.Vector3(info.minX, info.minY, info.minZ),
    new THREE.Vector3(info.maxX, info.maxY, info.maxZ)
  );
  geom.boundingSphere = new THREE.Sphere();
  geom.boundingBox.getBoundingSphere(geom.boundingSphere);

  const prevBytes = chunk.lavaBufferBytes ?? 0;
  const nextBytes =
    posArr.byteLength +
    normArr.byteLength +
    uvArr.byteLength +
    colArr.byteLength +
    tileArr.byteLength;
  if (prevBytes > 0) {
    PerformanceProfiler.recordResourceDisposed('geometries', 1);
  }
  PerformanceProfiler.recordResourceCreated('geometries', 1);
  chunk.lavaBufferBytes = nextBytes;
  adjustChunkTierBytes(chunk.terrainBufferLod ?? chunk.lod, nextBytes - prevBytes);

  if (chunk.lavaMesh) {
    chunk.lavaMesh.geometry.dispose();
    chunk.lavaMesh.geometry = geom;
  } else {
    chunk.lavaMesh = new THREE.Mesh(geom, material);
    chunk.lavaMesh.frustumCulled = true;
    chunk.lavaMesh.matrixAutoUpdate = false;
    chunk.lavaMesh.updateMatrix();
    group.add(chunk.lavaMesh);
  }
  return geom;
}
