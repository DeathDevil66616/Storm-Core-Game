import * as THREE from 'three';

/**
 * Procedural 3D Seamless Perlin-Worley Noise Texture Generator for Volumetric Clouds.
 * 
 * Generates an RGBA 3D texture with periodic tiling:
 * - Channel R: Low-frequency Perlin-Worley base shape (large cumulus masses)
 * - Channel G: Medium-frequency Worley billows (cauliflower turbulence)
 * - Channel B: High-frequency Worley noise (surface fluff)
 * - Channel A: Micro-scale turbulence (wispy cloud erosion)
 */

let cachedNoiseTexture: THREE.Data3DTexture | null = null;
let cachedNoiseData: Uint8Array | null = null;
let cachedNoiseSize: number = 48;
let cloudNoiseRefCount = 0;

// Incremental builder state for zero-hitch initialization
let incrementalGrid4: Float32Array | null = null;
let incrementalGrid8: Float32Array | null = null;
let incrementalBaseData: Uint8Array | null = null; // 2 bytes per texel (R, G) for CPU sampler
let incrementalBaseVisited: Uint8Array | null = null;
let incrementalBaseCursor: number = 0;
let lastIncrementalStepTime: number = -1;
const CPU_NOISE_SIZE = 48;
const CPU_NOISE_TOTAL = CPU_NOISE_SIZE * CPU_NOISE_SIZE * CPU_NOISE_SIZE;

function ensureIncrementalCpuGrids(): void {
  if (!incrementalGrid4) {
    incrementalGrid4 = createWorleyGridFlat(4, 101);
  }
  if (!incrementalGrid8) {
    incrementalGrid8 = createWorleyGridFlat(8, 202);
  }
  if (!incrementalBaseData) {
    incrementalBaseData = new Uint8Array(CPU_NOISE_TOTAL * 2);
    incrementalBaseVisited = new Uint8Array(CPU_NOISE_TOTAL);
    incrementalBaseCursor = 0;
  }
}

function computeAndStoreCpuBaseTexel(ix: number, iy: number, iz: number): number {
  ensureIncrementalCpuGrids();
  const size = CPU_NOISE_SIZE;
  const voxelIdx = iz * size * size + iy * size + ix;
  const visited = incrementalBaseVisited!;
  const baseData = incrementalBaseData!;

  if (visited[voxelIdx] === 0) {
    const u = ix / size;
    const v = iy / size;
    const w = iz / size;
    const w1 = samplePeriodicWorleyFlat(u, v, w, 4, incrementalGrid4!);
    const w2 = samplePeriodicWorleyFlat(u, v, w, 8, incrementalGrid8!);
    const baseShape = w1 * 0.7 + w2 * 0.3;
    const ptr = voxelIdx * 2;
    baseData[ptr] = Math.floor(baseShape * 255);
    baseData[ptr + 1] = Math.floor(w2 * 255);
    visited[voxelIdx] = 1;
  }

  const ptr = voxelIdx * 2;
  return (baseData[ptr] * 0.72 + baseData[ptr + 1] * 0.28) / 255.0;
}

/**
 * Advances incremental background precomputation of the CPU cloud noise table
 * within a strict per-frame millisecond budget (checked every 32 texels).
 */
export function stepCloudNoiseIncremental(budgetMs: number = 0.12): void {
  if (cachedNoiseData) return;
  ensureIncrementalCpuGrids();
  if (incrementalBaseCursor >= CPU_NOISE_TOTAL) return;

  const t0 = performance.now();
  if (t0 - lastIncrementalStepTime < 0.5) return;
  lastIncrementalStepTime = t0;

  const size = CPU_NOISE_SIZE;
  const sliceStride = size * size;
  const visited = incrementalBaseVisited!;
  const baseData = incrementalBaseData!;
  const g4 = incrementalGrid4!;
  const g8 = incrementalGrid8!;

  while (incrementalBaseCursor < CPU_NOISE_TOTAL) {
    const batchEnd = Math.min(CPU_NOISE_TOTAL, incrementalBaseCursor + 32);
    while (incrementalBaseCursor < batchEnd) {
      const voxelIdx = incrementalBaseCursor++;
      if (visited[voxelIdx] === 0) {
        const z = Math.floor(voxelIdx / sliceStride);
        const rem = voxelIdx - z * sliceStride;
        const y = Math.floor(rem / size);
        const x = rem - y * size;
        const u = x / size;
        const v = y / size;
        const w = z / size;
        const w1 = samplePeriodicWorleyFlat(u, v, w, 4, g4);
        const w2 = samplePeriodicWorleyFlat(u, v, w, 8, g8);
        const baseShape = w1 * 0.7 + w2 * 0.3;
        const ptr = voxelIdx * 2;
        baseData[ptr] = Math.floor(baseShape * 255);
        baseData[ptr + 1] = Math.floor(w2 * 255);
        visited[voxelIdx] = 1;
      }
    }
    if (performance.now() - t0 >= budgetMs) {
      break;
    }
  }
}

const cpuDensityCache = new Map<string, number>();

export function clearCpuDensityCache(): void {
  cpuDensityCache.clear();
}

/**
 * Fast O(1) zero-allocation CPU trilinear sampler for the 3D cloud base shape (R*0.72 + G*0.28).
 * Matches the GPU sampler3D in VolumetricClouds.tsx so we can accurately detect when a cloud
 * passes in front of the Sun relative to the player with zero GPU readback cost and zero first-frame spike.
 */
export function sampleCloudBaseNoiseCPU(
  wx: number,
  wy: number,
  wz: number,
  time: number,
  speed: number,
  scale: number
): number {
  const qx = Math.round(wx * 2.0);
  const qy = Math.round(wy * 2.0);
  const qz = Math.round(wz * 2.0);
  const qt = Math.round(time * 10.0);
  const cacheKey = `${qx},${qy},${qz},${qt},${Math.round(speed * 10)}`;

  const cachedVal = cpuDensityCache.get(cacheKey);
  if (cachedVal !== undefined) {
    return cachedVal;
  }

  const data = cachedNoiseData;
  const size = data ? cachedNoiseSize : CPU_NOISE_SIZE;

  const u = ((wx + time * 12.0 * speed) * scale) % 1.0;
  const v = (wy * scale) % 1.0;
  const w = ((wz + time * 4.5 * speed) * scale) % 1.0;

  const uu = (u < 0 ? u + 1.0 : u) * size;
  const vv = (v < 0 ? v + 1.0 : v) * size;
  const ww = (w < 0 ? w + 1.0 : w) * size;

  const x0 = Math.floor(uu) % size;
  const y0 = Math.floor(vv) % size;
  const z0 = Math.floor(ww) % size;
  const x1 = (x0 + 1) % size;
  const y1 = (y0 + 1) % size;
  const z1 = (z0 + 1) % size;

  const fx = uu - Math.floor(uu);
  const fy = vv - Math.floor(vv);
  const fz = ww - Math.floor(ww);

  if (data) {
    const strideY = size * 4;
    const strideZ = size * size * 4;
    const readBase = (ix: number, iy: number, iz: number): number => {
      const idx = iz * strideZ + iy * strideY + ix * 4;
      return (data[idx] * 0.72 + data[idx + 1] * 0.28) / 255.0;
    };

    const c000 = readBase(x0, y0, z0);
    const c100 = readBase(x1, y0, z0);
    const c010 = readBase(x0, y1, z0);
    const c110 = readBase(x1, y1, z0);
    const c001 = readBase(x0, y0, z1);
    const c101 = readBase(x1, y0, z1);
    const c011 = readBase(x0, y1, z1);
    const c111 = readBase(x1, y1, z1);

    const c00 = c000 + (c100 - c000) * fx;
    const c10 = c010 + (c110 - c010) * fx;
    const c01 = c001 + (c101 - c001) * fx;
    const c11 = c011 + (c111 - c011) * fx;

    const c0 = c00 + (c10 - c00) * fy;
    const c1 = c01 + (c11 - c01) * fy;

    const res = c0 + (c1 - c0) * fz;
    if (cpuDensityCache.size > 2048) {
      const iter = cpuDensityCache.keys();
      for (let i = 0; i < 512; i++) {
        const k = iter.next().value;
        if (k !== undefined) cpuDensityCache.delete(k);
        else break;
      }
    }
    cpuDensityCache.set(cacheKey, res);
    return res;
  }

  // On-demand cached texel evaluation + bounded incremental slice build (eliminates 304ms first-frame spike)
  stepCloudNoiseIncremental(0.18);

  const c000 = computeAndStoreCpuBaseTexel(x0, y0, z0);
  const c100 = computeAndStoreCpuBaseTexel(x1, y0, z0);
  const c010 = computeAndStoreCpuBaseTexel(x0, y1, z0);
  const c110 = computeAndStoreCpuBaseTexel(x1, y1, z0);
  const c001 = computeAndStoreCpuBaseTexel(x0, y0, z1);
  const c101 = computeAndStoreCpuBaseTexel(x1, y0, z1);
  const c011 = computeAndStoreCpuBaseTexel(x0, y1, z1);
  const c111 = computeAndStoreCpuBaseTexel(x1, y1, z1);

  const c00 = c000 + (c100 - c000) * fx;
  const c10 = c010 + (c110 - c010) * fx;
  const c01 = c001 + (c101 - c001) * fx;
  const c11 = c011 + (c111 - c011) * fx;

  const c0 = c00 + (c10 - c00) * fy;
  const c1 = c01 + (c11 - c01) * fy;

  const res = c0 + (c1 - c0) * fz;
  if (cpuDensityCache.size > 2048) {
    const iter = cpuDensityCache.keys();
    for (let i = 0; i < 512; i++) {
      const k = iter.next().value;
      if (k !== undefined) cpuDensityCache.delete(k);
      else break;
    }
  }
  cpuDensityCache.set(cacheKey, res);
  return res;
}

// Deterministic fast PRNG
function pseudoRandom(x: number, y: number, z: number, seed: number = 1337): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed * 101.1) * 43758.5453;
  return n - Math.floor(n);
}

// Generate periodic Worley cellular noise in a flat Float32Array (zero object allocations)
function createWorleyGridFlat(cells: number, seed: number): Float32Array {
  const out = new Float32Array(cells * cells * cells * 3);
  let ptr = 0;
  for (let x = 0; x < cells; x++) {
    for (let y = 0; y < cells; y++) {
      for (let z = 0; z < cells; z++) {
        const rx = pseudoRandom(x, y, z, seed + 1);
        const ry = pseudoRandom(x, y, z, seed + 2);
        const rz = pseudoRandom(x, y, z, seed + 3);
        out[ptr++] = (x + rx) / cells;
        out[ptr++] = (y + ry) / cells;
        out[ptr++] = (z + rz) / cells;
      }
    }
  }
  return out;
}

function samplePeriodicWorleyFlat(
  u: number,
  v: number,
  w: number,
  cells: number,
  grid: Float32Array
): number {
  const cellX = Math.floor(u * cells);
  const cellY = Math.floor(v * cells);
  const cellZ = Math.floor(w * cells);
  const strideX = cells * cells * 3;
  const strideY = cells * 3;

  let minDistSq = 1000.0;

  for (let dx = -1; dx <= 1; dx++) {
    const rawX = cellX + dx;
    const cx = (rawX + cells) % cells;
    const offsetX = rawX < 0 ? -1 : rawX >= cells ? 1 : 0;
    const baseX = cx * strideX;

    for (let dy = -1; dy <= 1; dy++) {
      const rawY = cellY + dy;
      const cy = (rawY + cells) % cells;
      const offsetY = rawY < 0 ? -1 : rawY >= cells ? 1 : 0;
      const baseXY = baseX + cy * strideY;

      for (let dz = -1; dz <= 1; dz++) {
        const rawZ = cellZ + dz;
        const cz = (rawZ + cells) % cells;
        const offsetZ = rawZ < 0 ? -1 : rawZ >= cells ? 1 : 0;

        const idx = baseXY + cz * 3;
        const px = grid[idx] + offsetX;
        const py = grid[idx + 1] + offsetY;
        const pz = grid[idx + 2] + offsetZ;

        const diffX = u - px;
        const diffY = v - py;
        const diffZ = w - pz;
        const dSq = diffX * diffX + diffY * diffY + diffZ * diffZ;
        if (dSq < minDistSq) {
          minDistSq = dSq;
        }
      }
    }
  }

  const d = Math.sqrt(minDistSq) * cells;
  return Math.max(0, Math.min(1, 1.0 - d));
}

export function getOrCreateCloudNoise3D(size: number = 64): THREE.Data3DTexture {
  if (cachedNoiseTexture) {
    return cachedNoiseTexture;
  }

  const data = new Uint8Array(size * size * size * 4);

  // Worley feature grids at different octave scales
  const grid4 = incrementalGrid4 ?? createWorleyGridFlat(4, 101);
  const grid8 = incrementalGrid8 ?? createWorleyGridFlat(8, 202);
  const grid16 = createWorleyGridFlat(16, 303);
  const grid24 = createWorleyGridFlat(24, 404);

  const canReuseBase = size === CPU_NOISE_SIZE && incrementalBaseData && incrementalBaseVisited;

  let ptr = 0;
  let voxelIdx = 0;
  for (let z = 0; z < size; z++) {
    const w = z / size;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;

        let rByte: number;
        let gByte: number;
        if (canReuseBase && incrementalBaseVisited![voxelIdx] === 1) {
          const bPtr = voxelIdx * 2;
          rByte = incrementalBaseData![bPtr];
          gByte = incrementalBaseData![bPtr + 1];
        } else {
          const w1 = samplePeriodicWorleyFlat(u, v, w, 4, grid4);
          const w2 = samplePeriodicWorleyFlat(u, v, w, 8, grid8);
          const baseShape = w1 * 0.7 + w2 * 0.3;
          rByte = Math.floor(baseShape * 255);
          gByte = Math.floor(w2 * 255);
        }

        // Channel B: High-frequency billows
        const wHigh = samplePeriodicWorleyFlat(u, v, w, 16, grid16);

        // Channel A: Fine wispy turbulence
        const wDetail = samplePeriodicWorleyFlat(u, v, w, 24, grid24);

        data[ptr++] = rByte;
        data[ptr++] = gByte;
        data[ptr++] = Math.floor(wHigh * 255);
        data[ptr++] = Math.floor(wDetail * 255);
        voxelIdx++;
      }
    }
  }

  const texture = new THREE.Data3DTexture(data, size, size, size);
  texture.format = THREE.RGBAFormat;
  texture.type = THREE.UnsignedByteType;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.wrapR = THREE.RepeatWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  texture.addEventListener('dispose', () => {
    if (cachedNoiseTexture === texture) {
      cachedNoiseTexture = null;
      cachedNoiseData = null;
      cloudNoiseRefCount = 0;
    }
  });

  cachedNoiseData = data;
  cachedNoiseSize = size;
  cachedNoiseTexture = texture;
  return texture;
}

export function acquireCloudNoise3D(size: number = 64): THREE.Data3DTexture {
  const tex = getOrCreateCloudNoise3D(size);
  cloudNoiseRefCount++;
  return tex;
}

export function releaseCloudNoise3D(): void {
  if (cloudNoiseRefCount > 0) {
    cloudNoiseRefCount--;
  }
  if (cloudNoiseRefCount === 0) {
    disposeCloudNoise3D();
  }
}

export function getCloudNoiseCacheStats(): {
  textureActive: boolean;
  refCount: number;
  cpuDensityCacheSize: number;
  hasIncrementalGrids: boolean;
} {
  return {
    textureActive: cachedNoiseTexture !== null,
    refCount: cloudNoiseRefCount,
    cpuDensityCacheSize: cpuDensityCache.size,
    hasIncrementalGrids: incrementalGrid4 !== null || incrementalGrid8 !== null || incrementalBaseData !== null,
  };
}

export function disposeCloudNoise3D() {
  if (cachedNoiseTexture) {
    const tex = cachedNoiseTexture;
    cachedNoiseTexture = null;
    cachedNoiseData = null;
    tex.dispose();
  }
  cloudNoiseRefCount = 0;
  incrementalGrid4 = null;
  incrementalGrid8 = null;
  incrementalBaseData = null;
  incrementalBaseVisited = null;
  incrementalBaseCursor = 0;
  lastIncrementalStepTime = -1;
  clearCpuDensityCache();
}

