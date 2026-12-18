import * as THREE from 'three';

export const CAMPFIRE_BLOCK_ID = 531;
export const CAMPFIRE_IDENTIFIER = 'sc:campfire';
export const CAMPFIRE_DISPLAY_NAME = 'fogueira';

export interface CampfireStoneSpec {
  angle: number;
  radius: number;
  width: number;
  height: number;
  depth: number;
  tiltX: number;
  tiltZ: number;
  shade: number;
}

export const CAMPFIRE_STONE_RING: readonly CampfireStoneSpec[] = [
  { angle: 0.05, radius: 0.44, width: 0.24, height: 0.16, depth: 0.20, tiltX: 0.04, tiltZ: -0.05, shade: 0.96 },
  { angle: 0.78, radius: 0.45, width: 0.22, height: 0.14, depth: 0.19, tiltX: -0.05, tiltZ: 0.04, shade: 0.88 },
  { angle: 1.50, radius: 0.43, width: 0.25, height: 0.17, depth: 0.21, tiltX: 0.03, tiltZ: 0.06, shade: 1.02 },
  { angle: 2.24, radius: 0.45, width: 0.21, height: 0.14, depth: 0.18, tiltX: -0.06, tiltZ: -0.03, shade: 0.84 },
  { angle: 2.98, radius: 0.44, width: 0.24, height: 0.16, depth: 0.20, tiltX: 0.05, tiltZ: 0.04, shade: 0.94 },
  { angle: 3.72, radius: 0.46, width: 0.22, height: 0.15, depth: 0.19, tiltX: -0.04, tiltZ: -0.05, shade: 0.90 },
  { angle: 4.46, radius: 0.43, width: 0.25, height: 0.17, depth: 0.21, tiltX: 0.04, tiltZ: 0.05, shade: 1.00 },
  { angle: 5.20, radius: 0.45, width: 0.22, height: 0.15, depth: 0.19, tiltX: -0.03, tiltZ: 0.04, shade: 0.86 },
  { angle: 5.82, radius: 0.44, width: 0.20, height: 0.14, depth: 0.18, tiltX: 0.06, tiltZ: -0.04, shade: 0.92 },
];

export interface CampfireLogSpec {
  pos: readonly [number, number, number];
  rot: readonly [number, number, number];
  size: readonly [number, number, number];
}

export const CAMPFIRE_LOGS: readonly CampfireLogSpec[] = [
  { pos: [-0.04, 0.11, 0.02], rot: [0.22, 0.42, 0.36], size: [0.58, 0.11, 0.11] },
  { pos: [0.05, 0.12, -0.03], rot: [-0.24, -0.58, -0.34], size: [0.56, 0.11, 0.11] },
  { pos: [0.02, 0.15, 0.06], rot: [0.32, 1.38, 0.26], size: [0.54, 0.10, 0.10] },
  { pos: [-0.03, 0.14, -0.05], rot: [-0.30, -1.72, -0.24], size: [0.52, 0.10, 0.10] },
];

let cachedStoneTex: THREE.CanvasTexture | null = null;
let cachedLogTex: THREE.CanvasTexture | null = null;
let cachedEmberTex: THREE.CanvasTexture | null = null;
let cachedFlameTex: THREE.CanvasTexture | null = null;

function createPixelNoise(seed: number, x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function getCampfireStoneTexture(): THREE.CanvasTexture {
  if (cachedStoneTex) return cachedStoneTex;
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const palette = ['#6a6661', '#7d7872', '#8f8982', '#57534e', '#9c968e', '#4b4844'];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = createPixelNoise(11, Math.floor(x / 2), Math.floor(y / 2));
      const fine = createPixelNoise(23, x, y);
      let col = palette[Math.floor((n * 0.72 + fine * 0.28) * palette.length) % palette.length];
      // Subtle soot darkening near bottom
      if (y > 23 && fine > 0.42) col = '#3d3935';
      // Crisp stone top edge highlight
      if (y < 4 && fine > 0.35) col = '#a8a299';
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  cachedStoneTex = tex;
  return tex;
}

export function getCampfireLogTexture(): THREE.CanvasTexture {
  if (cachedLogTex) return cachedLogTex;
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const grain = createPixelNoise(37, Math.floor(x / 3), y);
      const streak = createPixelNoise(53, x, Math.floor(y / 2));
      // Charred black & glowing ember center section
      const centerDist = Math.abs(x - 16) / 16;
      let col = grain > 0.65 ? '#5c361d' : grain > 0.32 ? '#472814' : '#331c0d';
      if (centerDist < 0.34) {
        if (streak > 0.84) col = '#ff7b1c';
        else if (streak > 0.72) col = '#c2410c';
        else col = '#1b1411';
      } else if (centerDist < 0.48 && streak > 0.5) {
        col = '#241712';
      }
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  cachedLogTex = tex;
  return tex;
}

export function getCampfireEmberTexture(): THREE.CanvasTexture {
  if (cachedEmberTex) return cachedEmberTex;
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - 15.5) / 15.5;
      const dy = (y - 15.5) / 15.5;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const n = createPixelNoise(71, x, y);
      const clump = createPixelNoise(89, Math.floor(x / 2), Math.floor(y / 2));
      const heat = (1.0 - dist * 0.72) * 0.65 + clump * 0.35;
      let col = '#1c1917';
      if (heat > 0.78 && n > 0.25) col = '#fde047';
      else if (heat > 0.65) col = '#fb923c';
      else if (heat > 0.52) col = '#ea580c';
      else if (heat > 0.40) col = '#991b1b';
      else if (n > 0.55) col = '#292524';
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  cachedEmberTex = tex;
  return tex;
}

export function getCampfireFlameTexture(): THREE.CanvasTexture {
  if (cachedFlameTex) return cachedFlameTex;
  const w = 16;
  const h = 24;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Voxel flame silhouette matching screenshot's stepped fiery pyramid
  for (let y = 0; y < h; y++) {
    const ny = 1.0 - y / (h - 1); // 0 bottom, 1 top
    for (let x = 0; x < w; x++) {
      const nx = Math.abs(x - (w - 1) * 0.5) / ((w - 1) * 0.5); // 0 center, 1 edge
      const noise = createPixelNoise(103, x, y);
      const flameWidth = Math.pow(Math.max(0, 1.0 - ny * 0.88), 0.72) + (noise - 0.5) * 0.34;
      if (nx > flameWidth) continue;

      const coreHeat = (1.0 - nx * 0.92) * (1.0 - ny * 0.68) + (noise - 0.5) * 0.14;
      let col = '#ea580c';
      if (coreHeat > 0.76) col = '#fef9c3';
      else if (coreHeat > 0.58) col = '#fde047';
      else if (coreHeat > 0.40) col = '#fb923c';
      else if (coreHeat > 0.22) col = '#f97316';
      else col = '#dc2626';

      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  cachedFlameTex = tex;
  return tex;
}
