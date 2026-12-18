import * as THREE from 'three';
import { AgeGroupId, getAgeGroupProfile } from './CharacterCustomizationTypes';

const MAX_GEOMETRY_CACHE = 96;
const MAX_TEXTURE_CACHE = 96;
const geometryCache = new Map<string, THREE.BufferGeometry>();
const textureCache = new Map<string, THREE.Texture>();

function getLruEntry<T>(cache: Map<string, T>, key: string): T | undefined {
  const existing = cache.get(key);
  if (existing !== undefined) {
    cache.delete(key);
    cache.set(key, existing);
  }
  return existing;
}

function setLruDisposable<T extends { dispose: () => void }>(
  cache: Map<string, T>,
  key: string,
  value: T,
  maxSize: number
): T {
  if (cache.has(key)) {
    const prev = cache.get(key)!;
    if (prev !== value) {
      prev.dispose();
    }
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

/**
 * Creates a dedicated (uncached) BoxGeometry instance owned and disposed by the caller.
 */
export function createOwnedCulledBoxShellGeometry(
  width: number,
  height: number,
  depth: number,
  _cullOptions?: {
    front?: boolean;
    back?: boolean;
    left?: boolean;
    right?: boolean;
    top?: boolean;
    bottom?: boolean;
  }
): THREE.BufferGeometry {
  return new THREE.BoxGeometry(width, height, depth);
}

/**
 * Creates or retrieves a cached BoxGeometry representing a culled or complete box shell.
 */
export function getCulledBoxShellGeometry(
  width: number,
  height: number,
  depth: number,
  _cullOptions?: {
    front?: boolean;
    back?: boolean;
    left?: boolean;
    right?: boolean;
    top?: boolean;
    bottom?: boolean;
  }
): THREE.BufferGeometry {
  const key = `${width.toFixed(3)}_${height.toFixed(3)}_${depth.toFixed(3)}`;
  let geom = getLruEntry(geometryCache, key);
  if (!geom) {
    geom = new THREE.BoxGeometry(width, height, depth);
    setLruDisposable(geometryCache, key, geom, MAX_GEOMETRY_CACHE);
  }
  return geom;
}

/**
 * Creates or retrieves a cached BoxGeometry representing a head shell with the +Z front face omitted
 * so the high-resolution CharacterFaceRenderer plane sits flush at z = +depth/2 with zero z-fighting.
 */
export function getHeadShellBoxGeometry(
  width = 0.5,
  height = 0.5,
  depth = 0.5
): THREE.BufferGeometry {
  const key = `head_shell_${width.toFixed(3)}_${height.toFixed(3)}_${depth.toFixed(3)}`;
  let geom = getLruEntry(geometryCache, key);
  if (!geom) {
    geom = new THREE.BoxGeometry(width, height, depth);
    const indexAttr = geom.getIndex();
    const normAttr = geom.getAttribute('normal');
    if (indexAttr && normAttr) {
      const srcIdx = indexAttr.array;
      const kept: number[] = [];
      const newGroups: Array<{ start: number; count: number; materialIndex?: number }> = [];
      for (const grp of geom.groups) {
        const firstVert = srcIdx[grp.start];
        if (firstVert !== undefined && normAttr.getZ(firstVert) > 0.9) {
          continue;
        }
        newGroups.push({
          start: kept.length,
          count: grp.count,
          materialIndex: grp.materialIndex,
        });
        for (let i = grp.start; i < grp.start + grp.count; i++) {
          kept.push(srcIdx[i]);
        }
      }
      geom.setIndex(kept);
      geom.clearGroups();
      for (const grp of newGroups) {
        geom.addGroup(grp.start, grp.count, grp.materialIndex);
      }
    }
    setLruDisposable(geometryCache, key, geom, MAX_GEOMETRY_CACHE);
  }
  return geom;
}

/**
 * Procedurally generates a lightweight 16x16 canvas texture with subtle pixel noise.
 */
function createNoiseTexture(
  cacheKey: string,
  baseHex: string,
  accentHex: string,
  pattern: 'plain' | 'weave' | 'denim' | 'strands' = 'plain',
  noiseAlpha = 0.18
): THREE.Texture {
  const cachedTex = getLruEntry(textureCache, cacheKey);
  if (cachedTex) {
    return cachedTex;
  }

  if (typeof document === 'undefined') {
    const fallback = new THREE.Texture();
    return fallback;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    const fallback = new THREE.Texture();
    return fallback;
  }

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 16, 16);

  ctx.fillStyle = accentHex;
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      let drawPixel = false;
      if (pattern === 'weave') {
        drawPixel = (x + y) % 2 === 0 && Math.sin(x * 7 + y * 13) > 0.3;
      } else if (pattern === 'denim') {
        drawPixel = (x * 2 + y) % 3 === 0;
      } else if (pattern === 'strands') {
        drawPixel = (x % 2 === 0) && (Math.sin(x + y * 3) > 0.1);
      } else {
        drawPixel = Math.sin(x * 12.9898 + y * 78.233) > 0.45;
      }

      if (drawPixel) {
        ctx.globalAlpha = noiseAlpha;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;

  return setLruDisposable(textureCache, cacheKey, texture, MAX_TEXTURE_CACHE);
}

export function getCharacterSkinTextures(
  skinToneHex = '#e0ac69',
  skinUndertoneHex = '#c68642',
  _skinDetails?: any[],
  _vitiligoContrast = 0,
  _skinDetailIntensity = 0.5,
  ageGroup?: AgeGroupId
) {
  const ageProf = getAgeGroupProfile(ageGroup);
  const ageBand = ageProf.id;
  const key = `skin_${skinToneHex}_${skinUndertoneHex}_${ageBand}`;

  if (ageProf.wrinkleLevel >= 0.40 && typeof document !== 'undefined' && !textureCache.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = skinToneHex;
      ctx.fillRect(0, 0, 16, 16);

      // Textura base sutil + linhas finas e manchas senis progressivas na pele do corpo/mãos
      const w = ageProf.wrinkleLevel;
      ctx.fillStyle = skinUndertoneHex;
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const n = Math.sin(x * 12.9898 + y * 78.233);
          if (n > 0.45) {
            ctx.globalAlpha = 0.08 + w * 0.12;
            ctx.fillRect(x, y, 1, 1);
          } else if (w >= 0.65 && y % 4 === 1 && (x + y) % 3 !== 0) {
            ctx.globalAlpha = 0.06 + (w - 0.65) * 0.18;
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
      if (w >= 0.85) {
        ctx.fillStyle = skinUndertoneHex;
        ctx.globalAlpha = w >= 0.98 ? 0.24 : 0.16;
        ctx.fillRect(3, 5, 2, 1);
        ctx.fillRect(11, 11, 2, 2);
        ctx.fillRect(6, 13, 1, 1);
      }

      const agedTex = new THREE.CanvasTexture(canvas);
      agedTex.colorSpace = THREE.SRGBColorSpace;
      agedTex.magFilter = THREE.NearestFilter;
      agedTex.minFilter = THREE.LinearMipmapLinearFilter;
      agedTex.generateMipmaps = true;
      agedTex.anisotropy = 4;
      agedTex.needsUpdate = true;
      setLruDisposable(textureCache, key, agedTex, MAX_TEXTURE_CACHE);
    }
  }

  const skinTex = getLruEntry(textureCache, key) || createNoiseTexture(key, skinToneHex, skinUndertoneHex, 'plain', 0.06);
  return {
    limbTexture: skinTex,
    headTexture: skinTex,
    torsoTexture: skinTex,
    faceTexture: skinTex,
  };
}

/**
 * Procedurally generates an authentic Hytale-style 32x32 hand-painted pixel art hair texture
 * with vertical fiber grain, ambient occlusion gradients, and luminous highlight bands.
 */
function createHytaleHairTexture(
  cacheKey: string,
  primaryHex: string,
  secondaryHex: string,
  isCurly = false
): THREE.Texture {
  const cachedHairTex = getLruEntry(textureCache, cacheKey);
  if (cachedHairTex) {
    return cachedHairTex;
  }

  if (typeof document === 'undefined') {
    return new THREE.Texture();
  }

  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.Texture();

  // Fill base primary color
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 32, 32);

  // Vertical strand fibers with alternating lightness
  ctx.fillStyle = secondaryHex;
  for (let x = 0; x < 32; x++) {
    // Alternating strand grain
    const isMajorStrand = x % 3 === 0;
    const isMinorStrand = x % 2 === 0;
    ctx.globalAlpha = isMajorStrand ? 0.35 : isMinorStrand ? 0.2 : 0.08;

    for (let y = 0; y < 32; y++) {
      let draw = false;
      if (isCurly) {
        // Subtle wavy zigzag grain
        const wave = Math.sin((y / 4) + x * 0.5) > 0;
        draw = wave;
      } else {
        // Vertical hair fiber grain
        draw = (y + (x % 4)) % 2 === 0;
      }
      if (draw) {
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // Subtle mid-strand depth modulation without white specular glare (y: 10 to 18)
  ctx.fillStyle = secondaryHex;
  for (let y = 10; y < 18; y++) {
    const bandIntensity = (1 - Math.abs(y - 14) / 4) * 0.06;
    ctx.globalAlpha = bandIntensity;
    ctx.fillRect(0, y, 32, 1);
  }

  // Ambient occlusion root shadow (y: 0 to 4)
  ctx.fillStyle = '#000000';
  for (let y = 0; y < 5; y++) {
    ctx.globalAlpha = (1 - y / 5) * 0.22;
    ctx.fillRect(0, y, 32, 1);
  }

  // Bottom edge shadow (y: 28 to 31)
  for (let y = 28; y < 32; y++) {
    ctx.globalAlpha = ((y - 28) / 4) * 0.18;
    ctx.fillRect(0, y, 32, 1);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;

  return setLruDisposable(textureCache, cacheKey, texture, MAX_TEXTURE_CACHE);
}

export function getCharacterHairTexture(
  primaryColor = '#2b2d42',
  secondaryColor = '#3d405b',
  isCurlyOrBraided = false
): THREE.Texture {
  const pattern = isCurlyOrBraided ? 'curly' : 'straight';
  const key = `hytale_hair_${primaryColor}_${secondaryColor}_${pattern}`;
  return createHytaleHairTexture(key, primaryColor, secondaryColor, isCurlyOrBraided);
}

export function getCharacterFabricTexture(
  pattern = 'cotton',
  primaryColor = '#2563eb',
  secondaryColor = '#1d4ed8'
): THREE.Texture {
  const mode = pattern === 'denim' ? 'denim' : pattern === 'wool' ? 'weave' : 'plain';
  const key = `fabric_${pattern}_${primaryColor}_${secondaryColor}`;
  return createNoiseTexture(key, primaryColor, secondaryColor, mode);
}

export function getCharacterProceduralCacheStats(): {
  geometries: number;
  textures: number;
  maxGeometries: number;
  maxTextures: number;
} {
  return {
    geometries: geometryCache.size,
    textures: textureCache.size,
    maxGeometries: MAX_GEOMETRY_CACHE,
    maxTextures: MAX_TEXTURE_CACHE,
  };
}

export function disposeCharacterProceduralResourceCaches(): void {
  for (const geom of geometryCache.values()) {
    geom.dispose();
  }
  geometryCache.clear();
  for (const tex of textureCache.values()) {
    tex.dispose();
  }
  textureCache.clear();
}

export const CharacterProceduralTextures = {
  createOwnedCulledBoxShellGeometry,
  getCulledBoxShellGeometry,
  getHeadShellBoxGeometry,
  getCharacterSkinTextures,
  getCharacterHairTexture,
  getCharacterFabricTexture,
  getCharacterProceduralCacheStats,
  disposeCharacterProceduralResourceCaches,
};
