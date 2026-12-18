import * as THREE from 'three';

/**
 * ProceduralHairSystem
 * Advanced procedural hair rendering engine for AAA stylized and realistic characters:
 * 1. Multi-Octave Tangent Normal Maps (Macro lock flow, Meso strand bundles, Micro cuticle striations).
 * 2. Anisotropic Specular Roughness Maps (Marschner-style dual sheen glint bands).
 * 3. Deep Crevice Ambient Occlusion Maps (Gutter shading between strand clumps).
 * 4. Micro-stippled Scalp Stubble Normal Maps (Tactile follicle relief for shaved fades).
 * 5. Cutout Alpha Maps with Alpha Testing (Jagged tips, clump negative space, scalloped plait borders).
 * 6. High-Definition Albedo Maps with Anisotropic Highlights & Woven Plait Depth.
 * 7. Curvature-accurate Organic Polygonal Geometries (Tapered S-curve ribbons, undulating 3D plaits).
 */

// Bounded LRU texture and geometry caches to avoid unbounded GPU allocations
const MAX_PROCEDURAL_HAIR_TEXTURES = 48;
const MAX_PROCEDURAL_HAIR_GEOMS = 96;

function getLruCached<T>(cache: Map<string, T>, key: string): T | undefined {
  const existing = cache.get(key);
  if (existing !== undefined) {
    cache.delete(key);
    cache.set(key, existing);
  }
  return existing;
}

function setLruCached<T extends { dispose: () => void }>(
  cache: Map<string, T>,
  key: string,
  value: T,
  maxSize: number
): T {
  if (cache.has(key)) {
    const prev = cache.get(key)!;
    if (prev !== value) prev.dispose();
    cache.delete(key);
  } else if (cache.size >= maxSize) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      const oldest = cache.get(oldestKey);
      cache.delete(oldestKey);
      oldest?.dispose();
    }
  }
  cache.set(key, value);
  return value;
}

const normalMapCache = new Map<string, THREE.CanvasTexture>();
const roughnessMapCache = new Map<string, THREE.CanvasTexture>();
const aoMapCache = new Map<string, THREE.CanvasTexture>();
const alphaMapCache = new Map<string, THREE.CanvasTexture>();
const albedoMapCache = new Map<string, THREE.CanvasTexture>();

/**
 * Generates a Multi-Octave Tangent-Space Normal Map for hair strands.
 * Features 3 octaves of tactile micro-detail:
 * - Octave 1 (Macro): Overall lock clump curvature and natural wave flow.
 * - Octave 2 (Meso): Individual cylindrical strand bundles with rounded convex relief.
 * - Octave 3 (Micro): 160+ micro-cuticle fiber striations that produce specular anisotropic sheen.
 */
export function getProceduralHairNormalMap(
  style: 'straight' | 'wavy' | 'curly' | 'dense' = 'straight',
  strength: number = 1.6
): THREE.CanvasTexture {
  const cacheKey = `normal_${style}_${strength.toFixed(2)}`;
  const cached = getLruCached(normalMapCache, cacheKey);
  if (cached) return cached;

  const width = 256;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const heightMap = new Float32Array(width * height);
    const strandFrequencies = style === 'dense' ? 44 : style === 'curly' ? 32 : 36;

    for (let y = 0; y < height; y++) {
      const v = y / height;

      // Octave 1: Macro wave flow
      const macroWave =
        style === 'wavy'
          ? Math.sin(v * Math.PI * 4) * 0.09 + Math.cos(v * Math.PI * 2) * 0.04
          : style === 'curly'
          ? Math.sin(v * Math.PI * 8) * 0.14 + Math.cos(v * Math.PI * 12) * 0.06
          : Math.sin(v * Math.PI * 2) * 0.015;

      for (let x = 0; x < width; x++) {
        const u = (x / width + macroWave + 2.0) % 1.0;

        // Octave 2: Meso strand bundle cylinders
        const strandPhase = (u * strandFrequencies) % 1.0;
        const distFromCenter = Math.abs(strandPhase - 0.5) * 2.0; // 0 at crest, 1 at gutter
        // Convex semi-circular cylinder cross-section
        const cylinderProfile = Math.sqrt(Math.max(0, 1.0 - distFromCenter * distFromCenter));

        // Octave 3: Micro-cuticle fiber striations (160+ micro-fibers)
        const microFiber = Math.sin(u * 320.0 + v * 35.0) * 0.09 + Math.cos(u * 540.0) * 0.05;

        // Clump separation gutter (sharpened seams between strand clusters)
        const gutterShadow = Math.pow(Math.sin(strandPhase * Math.PI), 0.7);

        heightMap[y * width + x] = (cylinderProfile * 0.82 + microFiber) * gutterShadow;
      }
    }

    // Convert heightmap to Tangent-Space Normal Map via Sobel filter
    const imgData = ctx.createImageData(width, height);
    const data = imgData.data;

    for (let y = 0; y < height; y++) {
      const yPrev = (y - 1 + height) % height;
      const yNext = (y + 1) % height;

      for (let x = 0; x < width; x++) {
        const xPrev = (x - 1 + width) % width;
        const xNext = (x + 1) % width;

        const dHdx =
          (heightMap[yPrev * width + xNext] +
            2 * heightMap[y * width + xNext] +
            heightMap[yNext * width + xNext] -
            (heightMap[yPrev * width + xPrev] +
              2 * heightMap[y * width + xPrev] +
              heightMap[yNext * width + xPrev])) *
          strength *
          0.25;

        const dHdy =
          (heightMap[yNext * width + xPrev] +
            2 * heightMap[yNext * width + x] +
            heightMap[yNext * width + xNext] -
            (heightMap[yPrev * width + xPrev] +
              2 * heightMap[yPrev * width + x] +
              heightMap[yPrev * width + xNext])) *
          strength *
          0.25;

        let nx = -dHdx;
        let ny = -dHdy;
        let nz = 1.0;
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
        nx /= len;
        ny /= len;
        nz /= len;

        const idx = (y * width + x) * 4;
        data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return setLruCached(normalMapCache, cacheKey, texture, MAX_PROCEDURAL_HAIR_TEXTURES);
}

/**
 * Generates an Anisotropic Specular Roughness Map for hair.
 * Models Marschner hair physics with dual anisotropic sheen rings:
 * - Primary sheen band (v ≈ 0.35): roughness drops to 0.22 (high specular glint).
 * - Secondary sheen band (v ≈ 0.68): roughness drops to 0.28 (warm reflection).
 * - Gutter crevices: roughness rises to 0.80 (deep diffuse shadow).
 */
export function getProceduralHairRoughnessMap(): THREE.CanvasTexture {
  const cacheKey = 'hair_roughness_anisotropic';
  const cached = getLruCached(roughnessMapCache, cacheKey);
  if (cached) return cached;

  const width = 128;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const imgData = ctx.createImageData(width, height);
    const data = imgData.data;

    for (let y = 0; y < height; y++) {
      const v = y / height;

      // Primary sheen ring peak at v = 0.35, Secondary peak at v = 0.68
      const distToPrimary = Math.abs(v - 0.35);
      const primaryGlint = Math.max(0, 1.0 - distToPrimary / 0.16);

      const distToSecondary = Math.abs(v - 0.68);
      const secondaryGlint = Math.max(0, 1.0 - distToSecondary / 0.18) * 0.75;

      const glintFactor = Math.max(primaryGlint, secondaryGlint);

      for (let x = 0; x < width; x++) {
        const u = x / width;
        // Strand gutter variation: troughs are rougher (less shiny)
        const strandVariation = Math.sin(u * 72.0) * 0.12;

        // Base roughness 0.55 -> drops to 0.22 in sheen ring, rises to 0.78 in gutters
        const rVal = Math.max(
          0.18,
          Math.min(0.85, 0.56 - glintFactor * 0.34 + strandVariation)
        );
        const byteVal = Math.round(rVal * 255);

        const idx = (y * width + x) * 4;
        data[idx] = byteVal;
        data[idx + 1] = byteVal;
        data[idx + 2] = byteVal;
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return setLruCached(roughnessMapCache, cacheKey, texture, MAX_PROCEDURAL_HAIR_TEXTURES);
}

/**
 * Generates an Ambient Occlusion (AO) Map for hair.
 * Adds dramatic contact self-shadowing in crevices, seams, and gutters between locks.
 */
export function getProceduralHairAOMap(): THREE.CanvasTexture {
  const cacheKey = 'hair_crevice_ao';
  const cached = getLruCached(aoMapCache, cacheKey);
  if (cached) return cached;

  const width = 128;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const imgData = ctx.createImageData(width, height);
    const data = imgData.data;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const u = x / width;
        // Gutters between 36 strand clusters
        const strandPhase = (u * 36) % 1.0;
        const distFromGutter = Math.abs(strandPhase - 0.5) * 2.0;

        // Crest = 1.0 (unoccluded), Gutter = 0.32 (deep ambient occlusion)
        const aoValue = 0.32 + 0.68 * Math.pow(distFromGutter, 0.6);
        const byteVal = Math.round(aoValue * 255);

        const idx = (y * width + x) * 4;
        data[idx] = byteVal;
        data[idx + 1] = byteVal;
        data[idx + 2] = byteVal;
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return setLruCached(aoMapCache, cacheKey, texture, MAX_PROCEDURAL_HAIR_TEXTURES);
}

/**
 * Generates a high-definition 256x256 Tangent-Space Normal Map for shaved / buzzed scalp regions.
 * Simulates dense directional short-cropped hair bristles and micro-follicle ridges
 * that catch directional light across the scalp.
 */
export function getProceduralScalpNormalMap(): THREE.CanvasTexture {
  const cacheKey = 'scalp_follicle_normal_hd_v2';
  const cached = getLruCached(normalMapCache, cacheKey);
  if (cached) return cached;

  const width = 256;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const heightMap = new Float32Array(width * height);

    // Subtle organic scalp grain
    for (let i = 0; i < heightMap.length; i++) {
      heightMap[i] = (Math.random() - 0.5) * 0.08;
    }

    // Dense directional short buzzed hair bristles (3-6px tapered micro-ridges)
    const bristleCount = 1800;
    for (let b = 0; b < bristleCount; b++) {
      const startX = Math.random() * width;
      const startY = Math.random() * height;
      const len = 3 + Math.floor(Math.random() * 4);
      const driftX = (Math.random() - 0.5) * 0.45;
      const peak = 0.65 + Math.random() * 0.35;

      for (let step = 0; step < len; step++) {
        const px = Math.floor(startX + driftX * step + width) % width;
        const py = Math.floor(startY + step) % height;
        const taper = 1.0 - step / (len + 0.5);
        const hVal = peak * taper;
        const idx = py * width + px;
        if (hVal > heightMap[idx]) {
          heightMap[idx] = hVal;
        }
        // Subtle 1px shoulder slope for smooth cylindrical bristle highlight
        const pxRight = (px + 1) % width;
        const shoulder = hVal * 0.45;
        if (shoulder > heightMap[py * width + pxRight]) {
          heightMap[py * width + pxRight] = shoulder;
        }
      }
    }

    // Sobel conversion
    const imgData = ctx.createImageData(width, height);
    const data = imgData.data;
    const strength = 1.85;

    for (let y = 0; y < height; y++) {
      const yPrev = (y - 1 + height) % height;
      const yNext = (y + 1) % height;

      for (let x = 0; x < width; x++) {
        const xPrev = (x - 1 + width) % width;
        const xNext = (x + 1) % width;

        const dHdx =
          (heightMap[yPrev * width + xNext] +
            2 * heightMap[y * width + xNext] +
            heightMap[yNext * width + xNext] -
            (heightMap[yPrev * width + xPrev] +
              2 * heightMap[y * width + xPrev] +
              heightMap[yNext * width + xPrev])) *
          strength *
          0.25;

        const dHdy =
          (heightMap[yNext * width + xPrev] +
            2 * heightMap[yNext * width + x] +
            heightMap[yNext * width + xNext] -
            (heightMap[yPrev * width + xPrev] +
              2 * heightMap[yPrev * width + x] +
              heightMap[yPrev * width + xNext])) *
          strength *
          0.25;

        let nx = -dHdx;
        let ny = -dHdy;
        let nz = 1.0;
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
        nx /= len;
        ny /= len;
        nz /= len;

        const idx = (y * width + x) * 4;
        data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.needsUpdate = true;
  return setLruCached(normalMapCache, cacheKey, texture, MAX_PROCEDURAL_HAIR_TEXTURES);
}

/**
 * Generates an Ultra-Detailed Tangent-Space Normal Map for 3-strand Nordic braids.
 * Models interlocking rounded plait chevrons, deep overlap seams, and parallel fiber flows.
 */
export function getProceduralBraidNormalMap(linksCount: number = 4): THREE.CanvasTexture {
  const cacheKey = `braid_normal_ultra_${linksCount}`;
  const cached = getLruCached(normalMapCache, cacheKey);
  if (cached) return cached;

  const width = 256;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const heightMap = new Float32Array(width * height);

    for (let y = 0; y < height; y++) {
      const v = (y / height) * linksCount;
      const phase = v % 1.0; // 0 to 1 inside each repeating cycle

      for (let x = 0; x < width; x++) {
        const u = x / width; // 0 to 1

        const uLeftToRight = 0.5 + 0.33 * Math.sin(phase * 2 * Math.PI);
        const uRightToLeft = 0.5 - 0.33 * Math.sin(phase * 2 * Math.PI);

        const distL = Math.abs(u - uLeftToRight) / 0.29;
        const distR = Math.abs(u - uRightToLeft) / 0.29;

        const heightL = distL < 1.0 ? Math.sqrt(1.0 - distL * distL) : 0;
        const heightR = distR < 1.0 ? Math.sqrt(1.0 - distR * distR) : 0;

        const frontBias = Math.cos(phase * 2 * Math.PI);
        let finalHeight = 0;

        if (frontBias > 0) {
          finalHeight = heightL > 0 ? heightL : heightR * 0.48;
        } else {
          finalHeight = heightR > 0 ? heightR : heightL * 0.48;
        }

        // Intricate micro-fiber striations running parallel to the plait weave
        const strandAngle = frontBias > 0 ? 0.62 : -0.62;
        const fiberCoord = (u + v * strandAngle) * 56.0;
        const fiberRipple = Math.sin(fiberCoord) * 0.09 + Math.cos(fiberCoord * 2.2) * 0.045;

        // Rounded plait silhouette contour
        const edgeDamping = Math.sin(u * Math.PI);
        heightMap[y * width + x] = (finalHeight * 0.92 + fiberRipple) * Math.max(0, edgeDamping);
      }
    }

    // Sobel normal map conversion
    const imgData = ctx.createImageData(width, height);
    const data = imgData.data;
    const strength = 2.75;

    for (let y = 0; y < height; y++) {
      const yPrev = (y - 1 + height) % height;
      const yNext = (y + 1) % height;

      for (let x = 0; x < width; x++) {
        const xPrev = (x - 1 + width) % width;
        const xNext = (x + 1) % width;

        const dHdx =
          (heightMap[yPrev * width + xNext] +
            2 * heightMap[y * width + xNext] +
            heightMap[yNext * width + xNext] -
            (heightMap[yPrev * width + xPrev] +
              2 * heightMap[y * width + xPrev] +
              heightMap[yNext * width + xPrev])) *
          strength *
          0.25;

        const dHdy =
          (heightMap[yNext * width + xPrev] +
            2 * heightMap[yNext * width + x] +
            heightMap[yNext * width + xNext] -
            (heightMap[yPrev * width + xPrev] +
              2 * heightMap[yPrev * width + x] +
              heightMap[yPrev * width + xNext])) *
          strength *
          0.25;

        let nx = -dHdx;
        let ny = -dHdy;
        let nz = 1.0;
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
        nx /= len;
        ny /= len;
        nz /= len;

        const idx = (y * width + x) * 4;
        data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return setLruCached(normalMapCache, cacheKey, texture, MAX_PROCEDURAL_HAIR_TEXTURES);
}

/**
 * Generates an Alpha Cutout Map for tapered hair locks and cards.
 * Designed for alpha testing (alphaTest: 0.38):
 * Solid body with separated strand tips, cutouts between locks, and jagged hemlines.
 */
export function getProceduralStrandAlphaCutoutTexture(
  type: 'tapered' | 'fringe' | 'feathered' | 'wisps' = 'tapered'
): THREE.CanvasTexture {
  const cacheKey = `alpha_strand_${type}`;
  const cached = getLruCached(alphaMapCache, cacheKey);
  if (cached) return cached;

  const width = 128;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, width, height);

    const bodyHeight = type === 'fringe' ? 0.55 : type === 'wisps' ? 0.30 : 0.60;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height * bodyHeight);

    const numTips = type === 'fringe' ? 7 : type === 'wisps' ? 3 : 5;
    const tipWidth = width / numTips;

    for (let i = 0; i < numTips; i++) {
      const tipCenterX = (i + 0.5) * tipWidth;
      const tipLength =
        type === 'fringe'
          ? height * (0.75 + ((i % 3) - 1) * 0.08)
          : type === 'wisps'
          ? height * (0.85 + Math.sin(i * 1.5) * 0.12)
          : height * (0.88 + (i % 2 === 0 ? 0.1 : -0.08));

      ctx.beginPath();
      ctx.moveTo(i * tipWidth + 1, height * bodyHeight);
      ctx.lineTo(tipCenterX + Math.sin(i * 3) * 3, tipLength);
      ctx.lineTo((i + 1) * tipWidth - 1, height * bodyHeight);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }

    // Cutout negative space slits between hair clumps
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;

    for (let s = 1; s < numTips; s++) {
      const slitX = s * tipWidth;
      ctx.beginPath();
      ctx.moveTo(slitX, height * (bodyHeight * 0.5));
      ctx.lineTo(slitX + Math.sin(s) * 2, height * 0.85);
      ctx.stroke();
    }

    ctx.globalCompositeOperation = 'source-over';
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return setLruCached(alphaMapCache, cacheKey, texture, MAX_PROCEDURAL_HAIR_TEXTURES);
}

/**
 * Generates an Alpha Cutout Map specifically for braids, creating scalloped, notched edges
 * matching the 3-strand weave contour instead of a plain rectangular box.
 */
export function getProceduralBraidAlphaCutoutTexture(linksCount: number = 4): THREE.CanvasTexture {
  const cacheKey = `alpha_braid_${linksCount}`;
  const cached = getLruCached(alphaMapCache, cacheKey);
  if (cached) return cached;

  const width = 128;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    const imgData = ctx.createImageData(width, height);
    const data = imgData.data;

    for (let y = 0; y < height; y++) {
      const v = (y / height) * linksCount;
      const halfWidth = 0.38 + 0.08 * Math.cos(v * Math.PI * 2);

      for (let x = 0; x < width; x++) {
        const u = x / width;
        const distFromCenter = Math.abs(u - 0.5);

        const idx = (y * width + x) * 4;
        if (distFromCenter <= halfWidth) {
          data[idx] = 255;
          data[idx + 1] = 255;
          data[idx + 2] = 255;
          data[idx + 3] = 255;
        } else {
          data[idx] = 0;
          data[idx + 1] = 0;
          data[idx + 2] = 0;
          data[idx + 3] = 0;
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return setLruCached(alphaMapCache, cacheKey, texture, MAX_PROCEDURAL_HAIR_TEXTURES);
}

/**
 * Generates a full Albedo + Cutout Texture for 3-strand Nordic braids.
 * Combines hair color, highlight gradient across crossover crests, crevice shadow AO,
 * and built-in alpha testing cutout silhouettes.
 */
export function getProceduralBraidAlbedoTexture(
  primaryHex: string,
  highlightHex: string,
  linksCount: number = 4
): THREE.CanvasTexture {
  const cacheKey = `albedo_braid_${primaryHex}_${highlightHex}_${linksCount}`;
  const cached = getLruCached(albedoMapCache, cacheKey);
  if (cached) return cached;

  const width = 128;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, width, height);

    const baseCol = new THREE.Color(primaryHex);
    const highCol = new THREE.Color(highlightHex).lerp(new THREE.Color('#ffffff'), 0.14);
    const shadowCol = new THREE.Color(primaryHex).multiplyScalar(0.46);

    const imgData = ctx.createImageData(width, height);
    const data = imgData.data;

    for (let y = 0; y < height; y++) {
      const v = (y / height) * linksCount;
      const phase = v % 1.0;
      const halfWidth = 0.39 + 0.09 * Math.cos(v * Math.PI * 2);

      const frontBias = Math.cos(phase * 2 * Math.PI);
      const uLeftToRight = 0.5 + 0.32 * Math.sin(phase * 2 * Math.PI);
      const uRightToLeft = 0.5 - 0.32 * Math.sin(phase * 2 * Math.PI);

      for (let x = 0; x < width; x++) {
        const u = x / width;
        const distFromCenter = Math.abs(u - 0.5);
        const idx = (y * width + x) * 4;

        if (distFromCenter > halfWidth) {
          data[idx] = 0;
          data[idx + 1] = 0;
          data[idx + 2] = 0;
          data[idx + 3] = 0;
          continue;
        }

        const distL = Math.abs(u - uLeftToRight) / 0.28;
        const distR = Math.abs(u - uRightToLeft) / 0.28;

        let crestFactor = 0;
        if (frontBias > 0) {
          crestFactor = distL < 1.0 ? Math.cos(distL * Math.PI * 0.5) : 0.14;
        } else {
          crestFactor = distR < 1.0 ? Math.cos(distR * Math.PI * 0.5) : 0.14;
        }

        const fiberRipple = Math.sin((u + v * (frontBias > 0 ? 0.6 : -0.6)) * 48.0) * 0.12;
        const totalBrightness = Math.max(0, Math.min(1, crestFactor + fiberRipple));

        const finalColor = new THREE.Color();
        if (totalBrightness > 0.5) {
          const t = (totalBrightness - 0.5) * 2.0;
          finalColor.copy(baseCol).lerp(highCol, t);
        } else {
          const t = totalBrightness * 2.0;
          finalColor.copy(shadowCol).lerp(baseCol, t);
        }

        data[idx] = Math.round(finalColor.r * 255);
        data[idx + 1] = Math.round(finalColor.g * 255);
        data[idx + 2] = Math.round(finalColor.b * 255);
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return setLruCached(albedoMapCache, cacheKey, texture, MAX_PROCEDURAL_HAIR_TEXTURES);
}

const boxGeometryCache = new Map<string, THREE.BoxGeometry>();
const planeGeometryCache = new Map<string, THREE.PlaneGeometry>();
const curvedRibbonCache = new Map<string, THREE.BufferGeometry>();
const polygonalBraidCache = new Map<string, THREE.BufferGeometry>();
const hairCardCluster10Cache = new Map<string, THREE.BufferGeometry>();

export function getCachedBoxGeometry(
  width: number,
  height: number,
  depth: number
): THREE.BoxGeometry {
  const qw = Math.max(0.004, Math.round(width * 500) / 500);
  const qh = Math.max(0.004, Math.round(height * 500) / 500);
  const qd = Math.max(0.004, Math.round(depth * 500) / 500);
  const key = `box_${qw.toFixed(3)}_${qh.toFixed(3)}_${qd.toFixed(3)}`;
  const cached = getLruCached(boxGeometryCache, key);
  if (cached) return cached;
  const geom = new THREE.BoxGeometry(qw, qh, qd);
  geom.setAttribute('uv2', geom.attributes.uv);
  return setLruCached(boxGeometryCache, key, geom, MAX_PROCEDURAL_HAIR_GEOMS);
}

export function getCachedPlaneGeometry(width: number, height: number): THREE.PlaneGeometry {
  const qw = Math.max(0.004, Math.round(width * 500) / 500);
  const qh = Math.max(0.004, Math.round(height * 500) / 500);
  const key = `plane_${qw.toFixed(3)}_${qh.toFixed(3)}`;
  const cached = getLruCached(planeGeometryCache, key);
  if (cached) return cached;
  const geom = new THREE.PlaneGeometry(qw, qh);
  geom.setAttribute('uv2', geom.attributes.uv);
  return setLruCached(planeGeometryCache, key, geom, MAX_PROCEDURAL_HAIR_GEOMS);
}

/**
 * Creates a curved, organically tapered polygonal hair ribbon geometry.
 * Curves transversely (convex cylindrical arc) and longitudinally (natural S-curve droop),
 * tapering from root to tip with smooth vertex normals and clean UVs.
 */
export function createCurvedHairRibbonGeometry(
  width: number,
  height: number,
  longitudinalCurve: number = 0.04,
  transverseArch: number = 0.02,
  segmentsX: number = 4,
  segmentsY: number = 10,
  taperFactor: number = 0.65
): THREE.BufferGeometry {
  const key = `ribbon_${width.toFixed(3)}_${height.toFixed(3)}_${longitudinalCurve.toFixed(3)}_${transverseArch.toFixed(3)}_${segmentsX}_${segmentsY}_${taperFactor.toFixed(2)}`;
  const cached = getLruCached(curvedRibbonCache, key);
  if (cached) return cached;

  const geom = new THREE.PlaneGeometry(width, height, segmentsX, segmentsY);
  const pos = geom.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const origX = pos.getX(i);
    const y = pos.getY(i);

    // Normalized Y coordinate: 0 at top (root) to 1 at bottom (tip)
    const tY = 0.5 - y / height;

    // Width taper: 1.0 at root, tapers down to taperFactor at tip
    const currentTaper = 1.0 - tY * (1.0 - taperFactor);
    const newX = origX * currentTaper;
    pos.setX(i, newX);

    // Longitudinal S-curve bend (gentle root rise + tip droop)
    const zLongitudinal = Math.sin(tY * Math.PI) * longitudinalCurve;

    // Transverse convex dome arch
    const tX = width > 0 ? (newX / (width * 0.5 * currentTaper)) : 0;
    const clampedTX = Math.max(-1, Math.min(1, tX));
    const zTransverse = (1.0 - clampedTX * clampedTX) * transverseArch;

    pos.setZ(i, zLongitudinal + zTransverse);
  }

  geom.setAttribute('uv2', geom.attributes.uv);
  geom.computeVertexNormals();
  return setLruCached(curvedRibbonCache, key, geom, MAX_PROCEDURAL_HAIR_GEOMS);
}

/**
 * Creates an undulating 3D polygonal braid column geometry.
 * The column radius undulates along its height in sync with the plait links,
 * producing genuine 3D polygonal weave volume.
 */
export function createPolygonalBraidGeometry(
  topRadius: number,
  bottomRadius: number,
  height: number,
  linksCount: number = 4,
  radialSegments: number = 12,
  heightSegments: number = 32
): THREE.BufferGeometry {
  const key = `braid_${topRadius.toFixed(3)}_${bottomRadius.toFixed(3)}_${height.toFixed(3)}_${linksCount}_${radialSegments}_${heightSegments}`;
  const cached = getLruCached(polygonalBraidCache, key);
  if (cached) return cached;

  const geom = new THREE.CylinderGeometry(
    topRadius,
    bottomRadius,
    height,
    radialSegments,
    heightSegments,
    false
  );
  const pos = geom.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const v = 0.5 - y / height;
    const undulation = 1.0 + 0.26 * Math.cos(v * linksCount * Math.PI * 2);

    pos.setX(i, pos.getX(i) * undulation);
    pos.setZ(i, pos.getZ(i) * undulation);
  }

  geom.setAttribute('uv2', geom.attributes.uv);
  geom.computeVertexNormals();
  return setLruCached(polygonalBraidCache, key, geom, MAX_PROCEDURAL_HAIR_GEOMS);
}

interface SubCardSpec {
  dx: number;
  dy: number;
  dz: number;
  sx: number;
  sy: number;
  rx: number;
  ry: number;
  rz: number;
  arch: number;
  shade: number;
  flipU: boolean;
}

const TEN_CARD_SPECS: SubCardSpec[] = [
  // 0: Core anchor card
  { dx: 0.0, dy: 0.0, dz: 0.0, sx: 1.0, sy: 1.0, rx: -0.03, ry: 0.0, rz: 0.0, arch: 0.012, shade: 0.98, flipU: false },
  // 1 & 2: Inner-left and inner-right fanned shingle cards (distinct Z depths to prevent coplanar fighting)
  { dx: -0.26, dy: 0.05, dz: 0.0035, sx: 0.74, sy: 0.93, rx: -0.06, ry: -0.20, rz: -0.10, arch: 0.010, shade: 0.92, flipU: true },
  { dx: 0.26, dy: 0.05, dz: 0.0068, sx: 0.74, sy: 0.93, rx: -0.06, ry: 0.20, rz: 0.10, arch: 0.010, shade: 0.92, flipU: false },
  // 3 & 4: Crossed Hytale X-plane depth cards (spread outward & depth-staggered so left/right planes never intersect)
  { dx: -0.17, dy: 0.02, dz: -0.0032, sx: 0.72, sy: 0.95, rx: -0.04, ry: -0.36, rz: -0.05, arch: 0.011, shade: 0.86, flipU: true },
  { dx: 0.17, dy: 0.02, dz: -0.0066, sx: 0.72, sy: 0.95, rx: -0.04, ry: 0.36, rz: 0.05, arch: 0.011, shade: 0.86, flipU: false },
  // 5 & 6: Outer-left and outer-right feathered wing cards
  { dx: -0.42, dy: 0.11, dz: -0.0098, sx: 0.64, sy: 0.84, rx: -0.07, ry: -0.34, rz: -0.18, arch: 0.009, shade: 0.88, flipU: false },
  { dx: 0.42, dy: 0.11, dz: -0.0130, sx: 0.64, sy: 0.84, rx: -0.07, ry: 0.34, rz: 0.18, arch: 0.009, shade: 0.88, flipU: true },
  // 7 & 8: Foreground sunlit highlight wisps (distinct foreground planes)
  { dx: -0.14, dy: 0.07, dz: 0.0102, sx: 0.54, sy: 0.88, rx: -0.10, ry: 0.16, rz: -0.07, arch: 0.013, shade: 1.08, flipU: true },
  { dx: 0.14, dy: 0.08, dz: 0.0142, sx: 0.50, sy: 0.86, rx: -0.12, ry: -0.16, rz: 0.07, arch: 0.013, shade: 1.10, flipU: false },
  // 9: Deep orthogonal volume rib card (separated behind inner planes)
  { dx: 0.0, dy: 0.03, dz: -0.0165, sx: 0.82, sy: 0.94, rx: -0.02, ry: 0.64, rz: 0.0, arch: 0.010, shade: 0.80, flipU: true },
];

/**
 * Builds a single merged BufferGeometry containing 10 staggered, curved, multi-angle
 * Hytale-style hair cards oriented along local -Y (Root -> Tip) and facing +Z (Outward).
 * Clamps all sub-card tips so none extend below -height * 0.5 (preserving eyebrow safety).
 */
export function createHairCardCluster10Geometry(
  width: number,
  height: number
): THREE.BufferGeometry {
  const qw = Math.max(0.01, Math.round(width * 500) / 500);
  const qh = Math.max(0.01, Math.round(height * 500) / 500);
  const cacheKey = `cluster10_${qw.toFixed(3)}_${qh.toFixed(3)}`;
  const cached = getLruCached(hairCardCluster10Cache, cacheKey);
  if (cached) return cached;

  const segX = 2;
  const segY = 3;
  const cols = segX + 1;
  const rows = segY + 1;
  const vertsPerCard = cols * rows;
  const trisPerCard = segX * segY * 2;
  const totalVerts = vertsPerCard * TEN_CARD_SPECS.length;
  const totalIndices = trisPerCard * 3 * TEN_CARD_SPECS.length;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 3);
  const indices = new Uint16Array(totalIndices);

  const minAllowedY = -height * 0.5;
  const tmpPos = new THREE.Vector3();
  const tmpRot = new THREE.Euler();
  const tmpQuat = new THREE.Quaternion();

  let vCursor = 0;
  let iCursor = 0;

  for (let c = 0; c < TEN_CARD_SPECS.length; c++) {
    const spec = TEN_CARD_SPECS[c];
    const cw = width * spec.sx;
    const ch = height * spec.sy;
    const offX = width * spec.dx;
    const offY = height * spec.dy;
    const offZ = spec.dz;

    tmpRot.set(spec.rx, spec.ry, spec.rz, 'XYZ');
    tmpQuat.setFromEuler(tmpRot);

    const baseVertex = vCursor;

    for (let iy = 0; iy < rows; iy++) {
      const tY = iy / segY; // 0 = top (root), 1 = bottom (tip)
      const localY = (0.5 - tY) * ch;
      const rootToTipShade =
        tY < 0.25
          ? 0.84 + (tY / 0.25) * 0.20
          : tY < 0.65
          ? 1.04 + Math.sin(((tY - 0.25) / 0.4) * Math.PI) * 0.06
          : 1.04 - ((tY - 0.65) / 0.35) * 0.10;
      const vShade = Math.min(1.18, spec.shade * rootToTipShade);
      const longArch = Math.sin(tY * Math.PI) * spec.arch;
      const widthTaper = 1.0 - tY * 0.16;

      for (let ix = 0; ix < cols; ix++) {
        const uRaw = ix / segX;
        const localX = (uRaw - 0.5) * cw * widthTaper;
        const normX = (uRaw - 0.5) * 2.0;
        const transArch = (1.0 - normX * normX) * spec.arch * 0.6;

        tmpPos.set(localX, localY, longArch + transArch);
        tmpPos.applyQuaternion(tmpQuat);
        tmpPos.x += offX;
        tmpPos.y += offY;
        tmpPos.z += offZ;

        // Strictly prevent any sub-card tip from hanging lower than the base card bottom
        if (tmpPos.y < minAllowedY) {
          tmpPos.y = minAllowedY;
        }

        const pIdx = vCursor * 3;
        positions[pIdx] = tmpPos.x;
        positions[pIdx + 1] = tmpPos.y;
        positions[pIdx + 2] = tmpPos.z;

        normals[pIdx] = 0;
        normals[pIdx + 1] = 0;
        normals[pIdx + 2] = 1;

        const uvIdx = vCursor * 2;
        uvs[uvIdx] = spec.flipU ? 1.0 - uRaw : uRaw;
        uvs[uvIdx + 1] = 1.0 - tY;

        colors[pIdx] = vShade;
        colors[pIdx + 1] = vShade;
        colors[pIdx + 2] = vShade;

        vCursor++;
      }
    }

    for (let iy = 0; iy < segY; iy++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = baseVertex + iy * cols + ix;
        const b = baseVertex + (iy + 1) * cols + ix;
        const cIdx = baseVertex + (iy + 1) * cols + (ix + 1);
        const d = baseVertex + iy * cols + (ix + 1);

        indices[iCursor++] = a;
        indices[iCursor++] = b;
        indices[iCursor++] = d;

        indices[iCursor++] = b;
        indices[iCursor++] = cIdx;
        indices[iCursor++] = d;
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setAttribute('uv2', new THREE.BufferAttribute(uvs.slice(), 2));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.setIndex(new THREE.BufferAttribute(indices, 1));
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return setLruCached(hairCardCluster10Cache, cacheKey, geom, MAX_PROCEDURAL_HAIR_GEOMS);
}

interface PlacedCardSpec {
  px: number;
  py: number;
  pz: number;
  w: number;
  h: number;
  dx: number;
  dy: number;
  dz: number;
  ox: number;
  oy: number;
  oz: number;
  roll: number;
  arch: number;
  longCurve: number;
  shade: number;
  flipU: boolean;
  pointUp: boolean;
  minY?: number;
  maxY?: number;
}

function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function buildMergedCardsGeometry(
  cards: PlacedCardSpec[],
  segX: number = 1,
  segY: number = 2
): THREE.BufferGeometry {
  const cols = segX + 1;
  const rows = segY + 1;
  const vertsPerCard = cols * rows;
  const trisPerCard = segX * segY * 2;
  const totalVerts = vertsPerCard * cards.length;
  const totalIndices = trisPerCard * 3 * cards.length;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 3);
  const indices =
    totalVerts > 65000 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);

  const dirVec = new THREE.Vector3();
  const outVec = new THREE.Vector3();
  const yAxis = new THREE.Vector3();
  const zAxis = new THREE.Vector3();
  const xAxis = new THREE.Vector3();
  const fallback = new THREE.Vector3();
  const basisMat = new THREE.Matrix4();
  const cardQuat = new THREE.Quaternion();
  const rollQuat = new THREE.Quaternion();
  const tmpPos = new THREE.Vector3();

  let vCursor = 0;
  let iCursor = 0;

  for (let c = 0; c < cards.length; c++) {
    const card = cards[c];
    dirVec.set(card.dx, card.dy, card.dz);
    if (dirVec.lengthSq() < 1e-6) {
      dirVec.set(0, -1, 0);
    } else {
      dirVec.normalize();
    }

    if (card.pointUp) {
      yAxis.copy(dirVec);
    } else {
      yAxis.copy(dirVec).negate();
    }

    outVec.set(card.ox, card.oy, card.oz);
    if (outVec.lengthSq() < 1e-6) {
      outVec.set(0, 0, 1);
    } else {
      outVec.normalize();
    }

    zAxis.copy(outVec).addScaledVector(yAxis, -outVec.dot(yAxis));
    if (zAxis.lengthSq() < 1e-5) {
      fallback.set(Math.abs(yAxis.z) < 0.85 ? 0 : 1, 0, Math.abs(yAxis.z) < 0.85 ? 1 : 0);
      zAxis.copy(fallback).addScaledVector(yAxis, -fallback.dot(yAxis));
    }
    zAxis.normalize();

    xAxis.crossVectors(yAxis, zAxis).normalize();

    if (Math.abs(card.roll) > 1e-4) {
      rollQuat.setFromAxisAngle(yAxis, card.roll);
      xAxis.applyQuaternion(rollQuat);
      zAxis.applyQuaternion(rollQuat);
    }

    basisMat.makeBasis(xAxis, yAxis, zAxis);
    cardQuat.setFromRotationMatrix(basisMat);

    const baseVertex = vCursor;

    for (let iy = 0; iy < rows; iy++) {
      const tY = iy / segY; // 0 at top (+Y), 1 at bottom (-Y)
      const rootToTipParam = card.pointUp ? 1.0 - tY : tY; // 0 at root, 1 at tip
      const localY = (0.5 - tY) * card.h;

      const rootToTipShade =
        rootToTipParam < 0.25
          ? 0.84 + (rootToTipParam / 0.25) * 0.20
          : rootToTipParam < 0.68
          ? 1.04 + Math.sin(((rootToTipParam - 0.25) / 0.43) * Math.PI) * 0.06
          : 1.04 - ((rootToTipParam - 0.68) / 0.32) * 0.09;
      const vShade = Math.min(1.18, card.shade * rootToTipShade);

      const longCurve = Math.sin(tY * Math.PI) * card.longCurve;
      const widthTaper = 1.0 - rootToTipParam * 0.14;

      for (let ix = 0; ix < cols; ix++) {
        const uRaw = ix / segX;
        const localX = (uRaw - 0.5) * card.w * widthTaper;
        const normX = (uRaw - 0.5) * 2.0;
        const transArch = (1.0 - normX * normX) * card.arch;

        tmpPos.set(localX, localY, longCurve + transArch);
        tmpPos.applyQuaternion(cardQuat);
        tmpPos.x += card.px;
        tmpPos.y += card.py;
        tmpPos.z += card.pz;

        if (card.minY !== undefined && tmpPos.y < card.minY) {
          tmpPos.y = card.minY;
        }
        if (card.maxY !== undefined && tmpPos.y > card.maxY) {
          tmpPos.y = card.maxY;
        }

        const pIdx = vCursor * 3;
        positions[pIdx] = tmpPos.x;
        positions[pIdx + 1] = tmpPos.y;
        positions[pIdx + 2] = tmpPos.z;

        normals[pIdx] = zAxis.x;
        normals[pIdx + 1] = zAxis.y;
        normals[pIdx + 2] = zAxis.z;

        const uvIdx = vCursor * 2;
        uvs[uvIdx] = card.flipU ? 1.0 - uRaw : uRaw;
        // Note: hair card alpha map fades toward v=0 (bottom) and is solid at v=1 (top/root).
        // When pointUp=true, root is at bottom (tY=1 -> v=1), tip at top (tY=0 -> v=0).
        uvs[uvIdx + 1] = card.pointUp ? tY : 1.0 - tY;

        colors[pIdx] = vShade;
        colors[pIdx + 1] = vShade;
        colors[pIdx + 2] = vShade;

        vCursor++;
      }
    }

    for (let iy = 0; iy < segY; iy++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = baseVertex + iy * cols + ix;
        const b = baseVertex + (iy + 1) * cols + ix;
        const cIdx = baseVertex + (iy + 1) * cols + (ix + 1);
        const d = baseVertex + iy * cols + (ix + 1);

        indices[iCursor++] = a;
        indices[iCursor++] = b;
        indices[iCursor++] = d;

        indices[iCursor++] = b;
        indices[iCursor++] = cIdx;
        indices[iCursor++] = d;
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setAttribute('uv2', new THREE.BufferAttribute(uvs.slice(), 2));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.setIndex(new THREE.BufferAttribute(indices, 1));
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

const blockHairCardWrapCache = new Map<string, THREE.BufferGeometry>();

export interface BlockHairCardWrapOptions {
  /** Proportional card sizing mode for micro-mustaches vs massive full beards */
  isBeard?: boolean;
  /** Minimum dimension clamp (defaults to 0.015 for hair, 0.008 for beards) */
  minDimClamp?: number;
}

/**
 * Generates and caches a single merged BufferGeometry of overlapping, feathered,
 * outward-flared directional hair cards wrapping all 5 visible faces (+Z, -Z, +X, -X, +Y)
 * plus 45-degree vertical corners of a VoxelBlock of dimensions [w, h, d].
 * Uses deterministic per-cell depth separation to eliminate z-fighting / flickering,
 * and supports proportional micro/macro scaling for small mustaches and full beards.
 */
export function createBlockHairCardWrapGeometry(
  width: number,
  height: number,
  depth: number,
  options?: BlockHairCardWrapOptions
): THREE.BufferGeometry {
  const isBeard = Boolean(options?.isBeard);
  const clampMin = options?.minDimClamp ?? (isBeard ? 0.008 : 0.015);
  const quantStep = isBeard ? 400 : 200;

  const qw = Math.max(clampMin, Math.round(width * quantStep) / quantStep);
  const qh = Math.max(clampMin, Math.round(height * quantStep) / quantStep);
  const qd = Math.max(clampMin, Math.round(depth * quantStep) / quantStep);
  const cacheKey = `wrap_${isBeard ? 'b2' : 'h'}_${qw.toFixed(4)}_${qh.toFixed(4)}_${qd.toFixed(4)}`;
  const cached = getLruCached(blockHairCardWrapCache, cacheKey);
  if (cached) return cached;

  const cards: PlacedCardSpec[] = [];
  const halfW = qw * 0.5;
  const halfH = qh * 0.5;
  const halfD = qd * 0.5;

  // Proportional feature scale so tiny mustaches (0.014) stay crisp while huge beards/hair get full lush layering
  const minFeature = Math.min(qw, qh, qd);
  const featureScale = isBeard
    ? Math.max(0.28, Math.min(1.0, minFeature / 0.062))
    : Math.max(0.55, Math.min(1.0, minFeature / 0.045));

  // Keep vertical bounds strict on thin mustaches/bangs so cards don't poke into eyes/mouth
  const minY = isBeard ? -halfH * 1.07 : -halfH;
  const maxY = isBeard ? halfH * 1.06 : halfH * 1.12;

  const rowUnit = isBeard ? Math.max(0.015, 0.042 * featureScale) : 0.08;
  const rows = Math.max(1, Math.min(isBeard ? 8 : 5, Math.round(qh / rowUnit)));

  const depthStep = 0.0032 * featureScale;
  const baseArch = 0.0095 * featureScale;
  const baseLongCurve = 0.0085 * featureScale;

  // Helper to populate a side face with dense, gap-free shingled hair cards
  const addSideFace = (
    faceSpan: number,
    faceOffset: number,
    nx: number,
    nz: number,
    tx: number,
    tz: number,
    faceId: number
  ) => {
    const colUnit = isBeard
      ? Math.max(0.014, Math.min(0.036, Math.max(faceSpan * 0.14, qh * 0.44)))
      : 0.062;
    const cols = Math.max(isBeard ? 3 : 2, Math.min(isBeard ? 15 : 7, Math.round(faceSpan / colUnit)));
    const colStep = faceSpan / cols;
    const rowStep = qh / rows;

    const minCardW = isBeard ? Math.max(0.012, colStep * 1.45) : 0.032;
    const minCardH = isBeard ? Math.max(0.011, Math.min(rowStep * 1.28, qh * 1.08)) : 0.036;
    const cardW = Math.max(minCardW, colStep * (isBeard ? 1.88 : 1.48));
    const cardH = isBeard
      ? Math.min(qh * 1.12, Math.max(minCardH, rowStep * 1.68))
      : Math.max(minCardH, rowStep * 1.34);

    for (let r = 0; r < rows; r++) {
      const yCenter = halfH - (r + 0.45) * rowStep;
      const tierPush = (0.0032 + (r / Math.max(1, rows)) * 0.0052) * featureScale;

      for (let c = 0; c < cols; c++) {
        const seed = faceId * 131 + r * 37 + c * 17;
        const h1 = hash01(seed) - 0.5;
        const h2 = hash01(seed + 5) - 0.5;
        const h3 = hash01(seed + 11);

        const stagger = (r % 2 === 1 ? 0.14 : -0.08) * colStep;
        const tOffset = -faceSpan * 0.5 + (c + 0.5) * colStep + stagger + h1 * colStep * 0.14;

        // Explicit per-cell depth layer separates horizontally/vertically overlapping cards cleanly (zero z-fighting)
        const cellLayer = ((c + r) % 2) * depthStep + (c % 3) * (depthStep * 0.42);
        const primaryOffset = faceOffset + tierPush + cellLayer;

        // Primary face-aligned feathered shingle
        cards.push({
          px: tx * tOffset + nx * primaryOffset,
          py: yCenter + h2 * 0.0035 * featureScale,
          pz: tz * tOffset + nz * primaryOffset,
          w: cardW,
          h: Math.min(cardH, yCenter - minY + 0.004 * featureScale),
          dx: h1 * 0.18 + nx * 0.12,
          dy: -0.96,
          dz: h1 * 0.18 + nz * 0.12,
          ox: nx + tx * (h2 * 0.20),
          oy: 0.14,
          oz: nz + tz * (h2 * 0.20),
          roll: h1 * 0.26,
          arch: baseArch,
          longCurve: baseLongCurve,
          shade: 0.90 + h3 * 0.20,
          flipU: (r + c) % 2 === 0,
          pointUp: false,
          minY,
          maxY,
        });

        // For beards: add an interleaved bridge-filler card between columns on a separate depth plane to seal all gaps
        if (isBeard && faceSpan >= 0.022) {
          const bridgeT = Math.max(-faceSpan * 0.48, Math.min(faceSpan * 0.48, tOffset + colStep * 0.5));
          const bridgeOffset = primaryOffset + (0.0046 + (c % 2) * 0.0014) * featureScale;
          cards.push({
            px: tx * bridgeT + nx * bridgeOffset,
            py: yCenter - rowStep * 0.12 + h1 * 0.0025 * featureScale,
            pz: tz * bridgeT + nz * bridgeOffset,
            w: cardW * 0.90,
            h: Math.min(cardH * 0.96, yCenter - minY + 0.0035 * featureScale),
            dx: -h2 * 0.14 + nx * 0.14,
            dy: -0.96,
            dz: -h2 * 0.14 + nz * 0.14,
            ox: nx * 0.92 + tx * (h1 * 0.28),
            oy: 0.15,
            oz: nz * 0.92 + tz * (h1 * 0.28),
            roll: -h1 * 0.22,
            arch: baseArch * 0.95,
            longCurve: baseLongCurve * 0.95,
            shade: 0.94 + h3 * 0.18,
            flipU: (r + c) % 2 === 1,
            pointUp: false,
            minY,
            maxY,
          });
        }

        // Crossed Hytale secondary wisp on alternating cells (non-coplanar outer plane)
        if (
          (isBeard || (r + c) % 2 === 0) &&
          (!isBeard || (r + c) % 2 === 0 || faceSpan >= 0.14) &&
          faceSpan >= (isBeard ? 0.028 : 0.05) &&
          qh >= (isBeard ? 0.020 : 0.015)
        ) {
          const secondaryOffset = primaryOffset + (0.0074 + (c % 2) * 0.0018) * featureScale;
          cards.push({
            px: tx * tOffset + nx * secondaryOffset,
            py: yCenter + 0.0022 * featureScale,
            pz: tz * tOffset + nz * secondaryOffset,
            w: cardW * (isBeard ? 0.80 : 0.72),
            h: Math.min(cardH * 0.92, yCenter - minY + 0.003 * featureScale),
            dx: -h1 * 0.16 + nx * 0.16,
            dy: -0.95,
            dz: -h1 * 0.16 + nz * 0.16,
            ox: nx * 0.86 + tx * (c % 2 === 0 ? 0.40 : -0.40),
            oy: 0.16,
            oz: nz * 0.86 + tz * (c % 2 === 0 ? 0.40 : -0.40),
            roll: (c % 2 === 0 ? 1 : -1) * 0.30,
            arch: baseArch * 1.08,
            longCurve: baseLongCurve * 1.10,
            shade: 0.96 + h3 * 0.18,
            flipU: (r + c) % 2 === 1,
            pointUp: false,
            minY,
            maxY,
          });
        }
      }
    }
  };

  // +Z (Front), -Z (Back), +X (Left), -X (Right)
  addSideFace(qw, halfD, 0, 1, 1, 0, 1);
  addSideFace(qw, halfD, 0, -1, -1, 0, 2);
  addSideFace(qd, halfW, 1, 0, 0, -1, 3);
  addSideFace(qd, halfW, -1, 0, 0, 1, 4);

  // 4 Vertical 45-degree corner bevel seams (eliminates boxy edges & side-corner gaps!)
  const cornerSigns: Array<[number, number]> = [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ];
  const cornerCardW = isBeard
    ? Math.max(0.014, Math.min(0.095, Math.min(qw, qd) * 0.56))
    : Math.max(0.034, Math.min(0.09, Math.min(qw, qd) * 0.45));
  const cornerRowStep = qh / rows;
  for (let k = 0; k < cornerSigns.length; k++) {
    const [sx, sz] = cornerSigns[k];
    const invSqrt2 = 0.7071;
    for (let r = 0; r < rows; r++) {
      const yCenter = halfH - (r + 0.45) * cornerRowStep;
      const seed = 500 + k * 41 + r * 13;
      const h3 = hash01(seed);
      const cornerOut = (0.0046 + (k % 2) * 0.0014 + (r % 2) * 0.0016) * featureScale;
      cards.push({
        px: sx * (halfW - 0.0015 * featureScale + cornerOut),
        py: yCenter,
        pz: sz * (halfD - 0.0015 * featureScale + cornerOut),
        w: cornerCardW,
        h: isBeard
          ? Math.min(qh * 1.10, Math.max(0.011, Math.min(cornerRowStep * 1.55, yCenter - minY + 0.003 * featureScale)))
          : Math.max(0.032, Math.min(cornerRowStep * 1.32, yCenter - minY + 0.004)),
        dx: sx * 0.12,
        dy: -0.96,
        dz: sz * 0.12,
        ox: sx * invSqrt2,
        oy: 0.14,
        oz: sz * invSqrt2,
        roll: sx * sz * 0.16,
        arch: baseArch,
        longCurve: baseLongCurve * 0.9,
        shade: 0.88 + h3 * 0.18,
        flipU: k % 2 === 0,
        pointUp: false,
        minY,
        maxY,
      });
    }
  }

  // Top Face (+Y): radial feathered canopy fanning outward from block center with unique checker heights
  const topSpanUnit = isBeard ? Math.max(0.020, 0.052 * featureScale) : 0.085;
  const colsX = Math.max(2, Math.min(isBeard ? 8 : 5, Math.round(qw / topSpanUnit)));
  const colsZ = Math.max(2, Math.min(isBeard ? 7 : 5, Math.round(qd / topSpanUnit)));
  const stepX = qw / colsX;
  const stepZ = qd / colsZ;
  const topCardW = isBeard
    ? Math.max(0.014, Math.min(stepX, stepZ) * 1.65)
    : Math.max(0.038, Math.min(stepX, stepZ) * 1.30);
  const topCardH = isBeard
    ? Math.max(0.014, Math.max(stepX, stepZ) * 1.68)
    : Math.max(0.042, Math.max(stepX, stepZ) * 1.34);

  for (let ix = 0; ix < colsX; ix++) {
    const cx = -halfW + (ix + 0.5) * stepX;
    for (let iz = 0; iz < colsZ; iz++) {
      const cz = -halfD + (iz + 0.5) * stepZ;
      const radialLen = Math.hypot(cx, cz);
      const rx = radialLen > 0.004 ? cx / radialLen : 0;
      const rz = radialLen > 0.004 ? cz / radialLen : 1;
      const seed = 900 + ix * 29 + iz * 19;
      const h1 = hash01(seed) - 0.5;
      const h3 = hash01(seed + 7);

      // Unique 4-tier modulo height prevents symmetric top cells from ever sharing the same Y plane
      const tileLayerY = ((ix * 2 + iz) % 4) * 0.0022 * featureScale;
      const crownDoming = (1.0 - Math.min(1, radialLen / Math.max(halfW, halfD, 0.04))) * 0.0036 * featureScale;

      cards.push({
        px: cx,
        py: halfH + 0.0030 * featureScale + tileLayerY + crownDoming,
        pz: cz,
        w: topCardW,
        h: topCardH,
        dx: rx * 0.94 + h1 * 0.16,
        dy: -0.22,
        dz: rz * 0.94 + h1 * 0.16,
        ox: rx * 0.24,
        oy: 0.97,
        oz: rz * 0.24,
        roll: h1 * 0.30,
        arch: baseArch * 0.9,
        longCurve: baseLongCurve * 0.8,
        shade: 0.96 + h3 * 0.20,
        flipU: (ix + iz) % 2 === 0,
        pointUp: false,
        minY: isBeard ? -halfH : minY,
        maxY,
      });
    }
  }

  // Bottom chin / under-jaw overlap for beards so looking slightly up shows full lush beard volume with zero gaps
  if (isBeard && qw >= 0.04 && qd >= 0.03) {
    const botColsX = Math.max(2, Math.min(6, colsX - 1));
    const botStepX = qw / botColsX;
    for (let ix = 0; ix < botColsX; ix++) {
      const cx = -halfW + (ix + 0.5) * botStepX;
      const seed = 1300 + ix * 31;
      const h1 = hash01(seed) - 0.5;
      const h3 = hash01(seed + 9);
      const botLayer = (ix % 3) * 0.0020 * featureScale;
      cards.push({
        px: cx,
        py: -halfH - 0.0018 * featureScale - botLayer,
        pz: halfD * 0.35,
        w: Math.max(0.018, botStepX * 1.65),
        h: Math.max(0.018, Math.min(qd * 1.15, qh * 0.65)),
        dx: h1 * 0.18,
        dy: -0.82,
        dz: 0.56,
        ox: h1 * 0.15,
        oy: -0.58,
        oz: 0.80,
        roll: h1 * 0.22,
        arch: baseArch * 0.8,
        longCurve: baseLongCurve * 0.8,
        shade: 0.84 + h3 * 0.16,
        flipU: ix % 2 === 0,
        pointUp: false,
        minY: -halfH - 0.025 * featureScale,
        maxY,
      });
    }
  }

  const geom = buildMergedCardsGeometry(cards, 1, 2);
  return setLruCached(blockHairCardWrapCache, cacheKey, geom, MAX_PROCEDURAL_HAIR_GEOMS);
}

export interface FullHeadMantleProfile {
  variant:
    | 'short'
    | 'medium'
    | 'bob'
    | 'wolf'
    | 'long'
    | 'very_long'
    | 'pompadour'
    | 'ponytail'
    | 'mohawk'
    | 'caesar'
    | 'flattop'
    | 'afro'
    | 'spiky'
    | 'updo';
  zone?: 'all' | 'cap' | 'back';
  shavedSides?: boolean;
  shavedNape?: boolean;
  shortNape?: boolean;
  isMohawk?: boolean;
  hasBangs?: boolean;
  bangsBottomY?: number;
  backLength?: 'none' | 'upper' | 'nape' | 'bob' | 'shoulder' | 'waist';
  crownHeight?: number;
  partStyle?: 'center' | 'side' | 'none' | 'swept_back';
  texture?: 'straight' | 'wavy' | 'curly';
}

const fullHeadMantleCache = new Map<string, THREE.BufferGeometry>();

/**
 * Generates and caches a single unified BufferGeometry of 160-240 directional
 * Hytale-inspired hair cards blanketing the entire head silhouette (crown dome,
 * forehead hairline, temples, sides, behind-ear wrap, 45-deg corners, and back cascade).
 * Strictly respects eyebrow clearance (y >= 0.118 on forehead) and shaved scalp fades.
 */
export function createFullHeadMantleGeometry(
  profile: FullHeadMantleProfile
): THREE.BufferGeometry {
  const zone = profile.zone ?? 'all';
  const shavedSides = Boolean(profile.shavedSides);
  const shavedNape = Boolean(profile.shavedNape);
  const shortNape = Boolean(profile.shortNape);
  const isMohawk = Boolean(profile.isMohawk || profile.variant === 'mohawk');
  const hasBangs = profile.hasBangs !== false;
  const bangsBottomY = Math.max(0.118, profile.bangsBottomY ?? 0.122);
  const crownHeight = profile.crownHeight ?? (profile.variant === 'pompadour' ? 0.40 : profile.variant === 'spiky' ? 0.38 : 0.325);
  const partStyle = profile.partStyle ?? 'none';
  const texStyle = profile.texture ?? 'straight';

  const backLength =
    profile.backLength ??
    (profile.variant === 'very_long'
      ? 'waist'
      : profile.variant === 'long'
      ? 'shoulder'
      : profile.variant === 'bob'
      ? 'bob'
      : profile.variant === 'caesar' || profile.variant === 'flattop'
      ? 'upper'
      : profile.variant === 'ponytail' || profile.variant === 'updo'
      ? 'none'
      : 'nape');

  const cacheKey = [
    profile.variant,
    zone,
    shavedSides ? 'ss1' : 'ss0',
    shavedNape ? 'sn1' : 'sn0',
    shortNape ? 'rn1' : 'rn0',
    isMohawk ? 'mh1' : 'mh0',
    hasBangs ? 'bg1' : 'bg0',
    bangsBottomY.toFixed(3),
    backLength,
    crownHeight.toFixed(3),
    partStyle,
    texStyle,
  ].join('|');

  const cached = getLruCached(fullHeadMantleCache, cacheKey);
  if (cached) return cached;

  const cards: PlacedCardSpec[] = [];
  const waveAmp = texStyle === 'curly' ? 0.34 : texStyle === 'wavy' ? 0.20 : 0.08;

  const includeCap = zone === 'all' || zone === 'cap';
  const includeBack = zone === 'all' || zone === 'back';

  if (includeCap) {
    if (isMohawk) {
      // Mohawk crest carpet: dense upward & radial fin cards along central X strip (x in [-0.07, +0.07])
      const crestZSteps = [-0.23, -0.17, -0.11, -0.05, 0.01, 0.07, 0.13, 0.19, 0.24];
      for (let i = 0; i < crestZSteps.length; i++) {
        const z = crestZSteps[i];
        const archLift = Math.cos((z / 0.26) * 1.1) * 0.075;
        const yBase = 0.345 + archLift;
        const leanZ = z * 1.5;

        // Left & right fin layers + center ridge
        for (const side of [-1, 0, 1]) {
          const seed = 1100 + i * 23 + (side + 1) * 7;
          const h3 = hash01(seed);
          cards.push({
            px: side * 0.038,
            py: yBase + (side === 0 ? 0.032 : 0.008),
            pz: z,
            w: side === 0 ? 0.135 : 0.110,
            h: side === 0 ? 0.140 : 0.118,
            dx: side * 0.24,
            dy: 0.94,
            dz: leanZ * 0.35,
            ox: side === 0 ? 1 : side * 0.94,
            oy: 0.18,
            oz: side === 0 ? 0.08 : z * 0.4,
            roll: side * 0.16 + (h3 - 0.5) * 0.25,
            arch: 0.014,
            longCurve: 0.012,
            shade: side === 0 ? 1.08 : 0.94 + h3 * 0.14,
            flipU: i % 2 === 0,
            pointUp: true,
            minY: 0.245,
          });
        }
      }
    } else {
      // 1. CROWN DOME CARPET (radial / parted / swept-back cards blanketing y = 0.29..crownHeight)
      const rings = [
        { r: 0.06, count: 6, y: crownHeight + 0.018, w: 0.125, h: 0.125 },
        { r: 0.145, count: 10, y: crownHeight - 0.005, w: 0.130, h: 0.135 },
        { r: 0.225, count: 14, y: crownHeight - 0.034, w: 0.125, h: 0.130 },
      ];

      for (let ri = 0; ri < rings.length; ri++) {
        const ring = rings[ri];
        for (let ai = 0; ai < ring.count; ai++) {
          const theta = (ai / ring.count) * Math.PI * 2 + ri * 0.28;
          const cosT = Math.cos(theta);
          const sinT = Math.sin(theta);
          const cx = cosT * ring.r;
          const cz = sinT * ring.r;

          // Respect shavedSides at the outer rim laterally
          if (shavedSides && Math.abs(cx) > 0.195) continue;

          const seed = 2000 + ri * 100 + ai * 13;
          const h1 = hash01(seed) - 0.5;
          const h3 = hash01(seed + 3);

          // Determine natural flow direction from crown
          let dx = cosT;
          let dy = -0.36;
          let dz = sinT;
          if (partStyle === 'swept_back' || profile.variant === 'pompadour') {
            dx = cosT * 0.35;
            dy = cz > 0.04 ? 0.35 : -0.32;
            dz = -0.92;
          } else if (partStyle === 'center') {
            dx = (cx >= 0 ? 1 : -1) * 0.85 + cosT * 0.25;
            dy = -0.32;
            dz = sinT * 0.65;
          } else if (profile.variant === 'spiky') {
            dx = cosT * 0.72;
            dy = 0.74;
            dz = sinT * 0.72;
          }

          const minCardY = cz > 0.12 ? bangsBottomY + 0.02 : undefined;
          cards.push({
            px: cx,
            py: ring.y + (cz > 0.08 && profile.variant === 'pompadour' ? 0.045 : 0),
            pz: cz,
            w: ring.w,
            h: ring.h,
            dx: dx + h1 * waveAmp,
            dy,
            dz: dz + h1 * waveAmp,
            ox: cosT * 0.38,
            oy: 0.90,
            oz: sinT * 0.38,
            roll: h1 * 0.36,
            arch: 0.013,
            longCurve: 0.014,
            shade: 0.94 + h3 * 0.20,
            flipU: ai % 2 === 0,
            pointUp: profile.variant === 'spiky' || (profile.variant === 'pompadour' && cz > 0.04),
            minY: minCardY,
          });
        }
      }

      // 2. FOREHEAD / HAIRLINE LOCKS (strictly bottom >= bangsBottomY >= 0.118!)
      if (hasBangs) {
        const bangCols = shavedSides ? [-0.14, -0.07, 0.0, 0.07, 0.14] : [-0.21, -0.14, -0.07, 0.0, 0.07, 0.14, 0.21];
        const isUpSweep = profile.variant === 'pompadour' || partStyle === 'swept_back';
        const isFlattop = profile.variant === 'flattop';

        for (let bi = 0; bi < bangCols.length; bi++) {
          const bx = bangCols[bi];
          const seed = 3100 + bi * 19;
          const h1 = hash01(seed) - 0.5;
          const h3 = hash01(seed + 9);
          const partPush = partStyle === 'center' ? (bx >= 0 ? 0.22 : -0.22) : partStyle === 'side' ? 0.24 : 0;

          // Upper hairline tier (connects crown into forehead seamlessly)
          cards.push({
            px: bx,
            py: isUpSweep ? 0.305 : 0.245,
            pz: 0.278 - Math.abs(bx) * 0.05,
            w: 0.095,
            h: isFlattop ? 0.080 : 0.112,
            dx: partPush + h1 * 0.18,
            dy: isUpSweep ? 0.88 : -0.94,
            dz: isUpSweep ? -0.45 : 0.30,
            ox: bx * 1.4,
            oy: 0.36,
            oz: 0.93,
            roll: h1 * 0.28,
            arch: 0.013,
            longCurve: 0.016,
            shade: 0.96 + h3 * 0.18,
            flipU: bi % 2 === 0,
            pointUp: isUpSweep,
            minY: bangsBottomY + 0.045,
          });

          // Lower fringe tips (strictly >= bangsBottomY so eyebrows stay 100% clear)
          if (!isUpSweep && !isFlattop) {
            const cardH = 0.088;
            const centerY = Math.max(bangsBottomY + cardH * 0.5, 0.168 + (Math.abs(bx) > 0.16 ? -0.008 : 0.0));
            cards.push({
              px: bx,
              py: centerY,
              pz: 0.292 - Math.abs(bx) * 0.07,
              w: 0.088,
              h: cardH,
              dx: partPush + h1 * 0.16,
              dy: -0.95,
              dz: 0.26,
              ox: bx * 1.6,
              oy: 0.22,
              oz: 0.96,
              roll: h1 * 0.25,
              arch: 0.012,
              longCurve: 0.014,
              shade: 1.0 + h3 * 0.16,
              flipU: bi % 2 === 1,
              pointUp: false,
              minY: bangsBottomY,
            });
          }
        }
      }

      // 3. SIDES, TEMPLES & BEHIND-EAR RETROAURICULAR SHINGLES (only when sides are not shaved!)
      if (!shavedSides) {
        const sideZCols = [0.20, 0.12, 0.02, -0.07, -0.15, -0.22];
        const sideTiers =
          backLength === 'waist'
            ? [0.16, 0.02, -0.12, -0.28, -0.46, -0.66]
            : backLength === 'shoulder'
            ? [0.16, 0.02, -0.12, -0.28, -0.44]
            : backLength === 'bob'
            ? [0.16, 0.02, -0.11, -0.21]
            : backLength === 'nape'
            ? [0.16, 0.02, -0.09]
            : [0.17, 0.05];

        for (const side of [-1, 1]) {
          for (let zi = 0; zi < sideZCols.length; zi++) {
            const z = sideZCols[zi];
            for (let ti = 0; ti < sideTiers.length; ti++) {
              // Keep front cheek area clear below temple on short/updo cuts
              if (z > 0.08 && ti >= 2 && (backLength === 'none' || backLength === 'upper' || profile.variant === 'short')) {
                continue;
              }
              const y = sideTiers[ti];
              const seed = 4000 + (side > 0 ? 500 : 0) + zi * 31 + ti * 13;
              const h1 = hash01(seed) - 0.5;
              const h3 = hash01(seed + 5);

              const radiusX = z < -0.18 ? 0.268 : z > 0.16 ? 0.265 : 0.292;
              const bobCurl = profile.variant === 'bob' && ti === sideTiers.length - 1 ? -0.35 : 0.10;

              cards.push({
                px: side * (radiusX + (ti % 2) * 0.004),
                py: y,
                pz: z,
                w: 0.115,
                h: 0.145,
                dx: side * (bobCurl + h1 * waveAmp),
                dy: -0.94,
                dz: (z < -0.1 ? -0.22 : 0.12) + h1 * 0.14,
                ox: side * (z < -0.16 ? 0.72 : 0.96),
                oy: 0.12,
                oz: z < -0.16 ? -0.68 : z * 0.35,
                roll: side * h1 * 0.32,
                arch: 0.013,
                longCurve: 0.015,
                shade: 0.90 + h3 * 0.20,
                flipU: (zi + ti) % 2 === 0,
                pointUp: false,
                minY: z > 0.16 ? bangsBottomY : undefined,
              });
            }
          }
        }
      }
    }
  }

  // 4. BACK OCCIPUT, 45° REAR CORNERS & CASCADING BACK MANE
  if (includeBack && !isMohawk) {
    const backCols = shavedSides ? [-0.14, -0.07, 0.0, 0.07, 0.14] : [-0.21, -0.13, -0.05, 0.05, 0.13, 0.21];
    const backRows =
      shavedNape || backLength === 'none'
        ? [0.22, 0.15]
        : shortNape || backLength === 'upper'
        ? [0.23, 0.14]
        : backLength === 'nape'
        ? [0.23, 0.11, -0.01, -0.10]
        : backLength === 'bob'
        ? [0.23, 0.10, -0.04, -0.18]
        : backLength === 'shoulder'
        ? [0.23, 0.10, -0.04, -0.18, -0.32, -0.46]
        : [0.23, 0.10, -0.04, -0.18, -0.32, -0.48, -0.64, -0.78];

    for (let bi = 0; bi < backCols.length; bi++) {
      const bx = backCols[bi];
      for (let ri = 0; ri < backRows.length; ri++) {
        const by = backRows[ri];
        const seed = 6000 + bi * 43 + ri * 17;
        const h1 = hash01(seed) - 0.5;
        const h3 = hash01(seed + 11);

        const cornerScale = Math.abs(bx) > 0.18 ? 0.92 : 1.0;
        const pz = -0.296 * cornerScale - (ri % 2) * 0.004;
        const bobInward = profile.variant === 'bob' && ri === backRows.length - 1 ? 0.24 : -0.28;

        cards.push({
          px: bx,
          py: by,
          pz,
          w: 0.118,
          h: 0.155,
          dx: bx * 0.45 + h1 * waveAmp,
          dy: -0.94,
          dz: bobInward,
          ox: bx * 1.4,
          oy: 0.15,
          oz: -0.96,
          roll: h1 * 0.34,
          arch: 0.013,
          longCurve: 0.016,
          shade: 0.88 + h3 * 0.22,
          flipU: (bi + ri) % 2 === 0,
          pointUp: false,
        });
      }
    }
  }

  const geom = buildMergedCardsGeometry(cards, 1, 2);
  return setLruCached(fullHeadMantleCache, cacheKey, geom, MAX_PROCEDURAL_HAIR_GEOMS);
}

export function getProceduralHairCacheStats(): {
  textures: number;
  geometries: number;
  maxTexturesPerMap: number;
  maxGeometriesPerMap: number;
} {
  return {
    textures:
      normalMapCache.size +
      roughnessMapCache.size +
      aoMapCache.size +
      alphaMapCache.size +
      albedoMapCache.size,
    geometries:
      boxGeometryCache.size +
      planeGeometryCache.size +
      curvedRibbonCache.size +
      polygonalBraidCache.size +
      hairCardCluster10Cache.size +
      blockHairCardWrapCache.size +
      fullHeadMantleCache.size,
    maxTexturesPerMap: MAX_PROCEDURAL_HAIR_TEXTURES,
    maxGeometriesPerMap: MAX_PROCEDURAL_HAIR_GEOMS,
  };
}

export function disposeProceduralHairCaches(): void {
  for (const map of [normalMapCache, roughnessMapCache, aoMapCache, alphaMapCache, albedoMapCache]) {
    for (const tex of map.values()) tex.dispose();
    map.clear();
  }
  for (const map of [
    boxGeometryCache,
    planeGeometryCache,
    curvedRibbonCache,
    polygonalBraidCache,
    hairCardCluster10Cache,
    blockHairCardWrapCache,
    fullHeadMantleCache,
  ]) {
    for (const geom of map.values()) geom.dispose();
    map.clear();
  }
}



