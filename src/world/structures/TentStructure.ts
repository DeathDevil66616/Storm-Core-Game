import * as THREE from 'three';

export const CAMPING_TENT_BLOCK_ID = 1754;
export const CAMPING_TENT_IDENTIFIER = 'sc:camping_tent';
export const CAMPING_TENT_DISPLAY_NAME = 'barraca';

let cachedCanvasTex: THREE.CanvasTexture | null = null;
let cachedPatchCanvasTex: THREE.CanvasTexture | null = null;
let cachedWoodTex: THREE.CanvasTexture | null = null;
let cachedRopeTex: THREE.CanvasTexture | null = null;
let cachedBedrollTex: THREE.CanvasTexture | null = null;

function hash2d(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 53.3) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Weathered stitched medieval explorer linen canvas texture with darker cloth patches
 * matching the aesthetic in the reference scene.
 */
export function getTentCanvasTexture(): THREE.CanvasTexture {
  if (cachedCanvasTex) return cachedCanvasTex;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const weave = ((x + y) % 2 === 0 ? 0.03 : -0.02);
      const blotch = hash2d(Math.floor(x / 4), Math.floor(y / 4), 19) * 0.10;
      const fine = hash2d(x, y, 31) * 0.06;
      // Dirt/mud weathering near bottom hem of tent
      const mudFactor = y > 54 ? ((y - 54) / 10) * (0.45 + hash2d(x, y, 47) * 0.45) : 0;

      let r = 216 + Math.round((weave + blotch + fine - 0.08) * 90);
      let g = 197 + Math.round((weave + blotch + fine - 0.08) * 84);
      let b = 166 + Math.round((weave + blotch + fine - 0.08) * 76);

      if (mudFactor > 0.25) {
        r = Math.round(r * (1 - mudFactor * 0.42) + 86 * mudFactor * 0.42);
        g = Math.round(g * (1 - mudFactor * 0.44) + 64 * mudFactor * 0.44);
        b = Math.round(b * (1 - mudFactor * 0.48) + 46 * mudFactor * 0.48);
      }

      ctx.fillStyle = `rgb(${Math.max(40, Math.min(242, r))}, ${Math.max(35, Math.min(230, g))}, ${Math.max(28, Math.min(205, b))})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  // Draw two iconic stitched dark-brown repair patches like the medieval explorer tent
  const drawPatch = (px: number, py: number, pw: number, ph: number) => {
    for (let y = py; y < py + ph; y++) {
      for (let x = px; x < px + pw; x++) {
        // Slightly ragged/stepped pixel corners
        if ((x === px || x === px + pw - 1) && (y === py || y === py + ph - 1)) continue;
        const n = hash2d(x, y, 73);
        const shade = 0.85 + n * 0.26;
        const isEdge = x === px || x === px + pw - 1 || y === py || y === py + ph - 1;
        ctx.fillStyle = isEdge
          ? '#694a33'
          : `rgb(${Math.round(138 * shade)}, ${Math.round(98 * shade)}, ${Math.round(69 * shade)})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    // Stitch dashes around border
    ctx.fillStyle = '#4a3221';
    for (let x = px + 1; x < px + pw - 1; x += 2) {
      ctx.fillRect(x, py, 1, 1);
      ctx.fillRect(x, py + ph - 1, 1, 1);
    }
    for (let y = py + 1; y < py + ph - 1; y += 2) {
      ctx.fillRect(px, y, 1, 1);
      ctx.fillRect(px + pw - 1, y, 1, 1);
    }
  };

  drawPatch(16, 22, 11, 11);
  drawPatch(38, 38, 12, 10);
  drawPatch(8, 45, 8, 8);

  // Subtle vertical seam stitches along tent ridge & panels
  ctx.fillStyle = 'rgba(78, 56, 38, 0.35)';
  for (let y = 2; y < 62; y += 3) {
    ctx.fillRect(31, y, 1, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  cachedCanvasTex = tex;
  return tex;
}

export function getTentInnerCanvasTexture(): THREE.CanvasTexture {
  if (cachedPatchCanvasTex) return cachedPatchCanvasTex;
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = hash2d(x, y, 117);
      const base = 112 + Math.round(n * 22);
      ctx.fillStyle = `rgb(${base}, ${Math.round(base * 0.87)}, ${Math.round(base * 0.71)})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  cachedPatchCanvasTex = tex;
  return tex;
}

export function getTentWoodPoleTexture(): THREE.CanvasTexture {
  if (cachedWoodTex) return cachedWoodTex;
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const grain = hash2d(Math.floor(x / 2), y, 61);
      const col = grain > 0.65 ? '#7c4c26' : grain > 0.30 ? '#643a1a' : '#4a2910';
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  cachedWoodTex = tex;
  return tex;
}

export function getTentRopeTexture(): THREE.CanvasTexture {
  if (cachedRopeTex) return cachedRopeTex;
  const size = 16;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const braid = (x + y) % 3 === 0;
      ctx.fillStyle = braid ? '#a8895c' : '#c7a979';
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  cachedRopeTex = tex;
  return tex;
}

export function getTentBedrollTexture(): THREE.CanvasTexture {
  if (cachedBedrollTex) return cachedBedrollTex;
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = hash2d(x, y, 151);
      const isBlanket = y > 9;
      if (isBlanket) {
        const stripe = y % 7 === 0 ? -16 : 0;
        ctx.fillStyle = `rgb(${Math.round(126 + n * 24 + stripe)}, ${Math.round(52 + n * 16)}, ${Math.round(44 + n * 12)})`;
      } else {
        // Rolled canvas pillow top
        ctx.fillStyle = `rgb(${Math.round(192 + n * 20)}, ${Math.round(176 + n * 18)}, ${Math.round(148 + n * 16)})`;
      }
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  cachedBedrollTex = tex;
  return tex;
}
