import * as THREE from 'three';
import { VoxelShaderPipeline } from '../../world/shaders/VoxelShaderPipeline';
import { BiomeFogSystem } from '../../world/BiomeFogSystem';
import {
  VolumetricFogSystem,
  VOLUMETRIC_FOG_3D_PARS_GLSL,
  VOLUMETRIC_FOG_3D_FUNCTIONS_GLSL,
} from '../../world/VolumetricFogSystem';
import type { MaterialChannel } from './types';
import { DEVICE_PERF_PROFILE } from '../../utils/deviceProfile';

export interface EnvironmentMaterialSet {
  foliage_matte: THREE.MeshLambertMaterial;
  wood_stone: THREE.MeshLambertMaterial;
  emissive: THREE.MeshLambertMaterial;
  grass_png: THREE.MeshLambertMaterial;
}

let cachedMaterials: EnvironmentMaterialSet | null = null;
let cachedGrassAtlasTex: THREE.DataTexture | null = null;
let materialsRefCount = 0;

function texHash(a: number, b: number, c: number): number {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function hexToRgbBytes(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function normalizeGrassRes(res?: number): 16 | 32 | 64 {
  if (res === 32 || res === 64 || res === 16) return res;
  return 16;
}

function getPipelineResolution(): 16 | 32 | 64 {
  try {
    const val = Math.round(VoxelShaderPipeline.getInstance().getUniforms().uTextureResolution.value);
    if (val === 16 || val === 32 || val === 64) return val;
  } catch {}
  return 16;
}

/**
 * Populates a 256x64 grass sheet buffer (4 x 64x64 slots) quantized natively to `res` (16, 32, or 64).
 * Smooth, clean plasticized Hytale x Bare Bones aesthetic without muddy noise or dark outlines.
 */
function fillGrassPngAtlasBuffer(data: Uint8Array, res: 16 | 32 | 64): void {
  const TILE = 64;
  const W = TILE * 4;
  const scale = TILE / res; // 4 for 16x16, 2 for 32x32, 1 for 64x64

  const slots: Array<{
    bladeCount: number;
    minHFrac: number;
    maxHFrac: number;
    baseTurfFrac: number;
    spreadFrac: number;
    baseWFrac: number;
    goldenSeeds: boolean;
    seed: number;
  }> = [
    { bladeCount: Math.round(res * 0.56), minHFrac: 0.30, maxHFrac: 0.60, baseTurfFrac: 0.16, spreadFrac: 0.08, baseWFrac: 0.065, goldenSeeds: false, seed: 101 },
    { bladeCount: Math.round(res * 0.62), minHFrac: 0.48, maxHFrac: 0.80, baseTurfFrac: 0.19, spreadFrac: 0.10, baseWFrac: 0.068, goldenSeeds: false, seed: 202 },
    { bladeCount: Math.round(res * 0.68), minHFrac: 0.64, maxHFrac: 0.94, baseTurfFrac: 0.21, spreadFrac: 0.12, baseWFrac: 0.070, goldenSeeds: false, seed: 303 },
    { bladeCount: Math.round(res * 0.66), minHFrac: 0.60, maxHFrac: 0.92, baseTurfFrac: 0.21, spreadFrac: 0.11, baseWFrac: 0.068, goldenSeeds: true, seed: 404 },
  ];

  // Smooth plasticized Hytale x Bare Bones grass ramp (clean natural greens harmonized with GRASS_TOP)
  const colRoot = hexToRgbBytes('#3e7724');
  const colMidDark = hexToRgbBytes('#4a8a2b');
  const colMid = hexToRgbBytes('#569a34');
  const colLight = hexToRgbBytes('#67ad3e');
  const colTip = hexToRgbBytes('#79be49');
  const colTipSun = hexToRgbBytes('#8bcd58');

  // Clean golden seed plumes
  const colSeedStem = hexToRgbBytes('#b08d2d');
  const colSeedDark = hexToRgbBytes('#c99224');
  const colSeedMid = hexToRgbBytes('#e6b63c');
  const colSeedHi = hexToRgbBytes('#f7d65e');
  const colSeedSpark = hexToRgbBytes('#fff39e');

  const gridRgb = new Uint8Array(res * res * 3);
  const gridAlpha = new Uint8Array(res * res);

  const putPx = (gx: number, gy: number, rgb: [number, number, number]) => {
    if (gx < 0 || gx >= res || gy < 0 || gy >= res) return;
    const idx = gy * res + gx;
    gridAlpha[idx] = 255;
    gridRgb[idx * 3] = rgb[0];
    gridRgb[idx * 3 + 1] = rgb[1];
    gridRgb[idx * 3 + 2] = rgb[2];
  };

  for (let sIdx = 0; sIdx < slots.length; sIdx++) {
    const slot = slots[sIdx];
    const xOff = sIdx * TILE;
    gridAlpha.fill(0);
    gridRgb.fill(0);

    // 1. Clean plasticized basal turf band
    for (let gx = 0; gx < res; gx++) {
      const wave =
        slot.baseTurfFrac * res +
        Math.sin((gx / res) * Math.PI * 4 + sIdx * 1.4) * (res * 0.04) +
        Math.cos((gx / res) * Math.PI * 8 + sIdx) * (res * 0.025);
      const turfTop = Math.max(1, Math.round(wave));
      for (let gy = 0; gy <= turfTop && gy < res; gy++) {
        const ht = gy / Math.max(1, turfTop);
        const col = ht < 0.35 ? colRoot : ht < 0.72 ? colMidDark : colMid;
        putPx(gx, gy, col);
      }
    }

    // 2. Smooth tapering blades sorted back-to-front
    const order: number[] = [];
    for (let b = 0; b < slot.bladeCount; b++) order.push(b);
    order.sort((a, b) => texHash(a, 17, slot.seed) - texHash(b, 17, slot.seed));

    for (let oi = 0; oi < order.length; oi++) {
      const b = order[oi];
      const depthNorm = oi / Math.max(1, order.length - 1);
      const h1 = texHash(b, 1, slot.seed);
      const h2 = texHash(b, 2, slot.seed);
      const h3 = texHash(b, 3, slot.seed);

      const rootX = (b / Math.max(1, slot.bladeCount - 1)) * (res - 1.5) + 0.75 + (h1 - 0.5) * (res * 0.05);
      const topPy = Math.min(res - 1, Math.max(2, Math.round((slot.minHFrac + h2 * (slot.maxHFrac - slot.minHFrac)) * res)));
      const archDir = (b % 2 === 0 ? 1 : -1) * (0.4 + h3 * 0.8);
      const tipSpread = slot.spreadFrac * res * archDir;
      const baseHalfW = Math.max(0.55, slot.baseWFrac * res);
      const hasGoldPlume = slot.goldenSeeds && b % 3 === 1 && topPy >= Math.round(res * 0.68);

      for (let gy = 0; gy <= topPy; gy++) {
        const t = gy / Math.max(1, topPy);
        const curveX = rootX + tipSpread * Math.pow(t, 1.45);
        const halfW = Math.max(0.42, baseHalfW * (1.0 - Math.pow(t, 1.25) * 0.82));
        const sunSideSign = archDir >= 0 ? -1 : 1;

        const minGx = Math.max(0, Math.floor(curveX - halfW));
        const maxGx = Math.min(res - 1, Math.ceil(curveX + halfW));
        for (let gx = minGx; gx <= maxGx; gx++) {
          const offset = gx - curveX;
          if (Math.abs(offset) > halfW) continue;

          const isLitSide = offset * sunSideSign > -0.1;
          const tone = t * 0.70 + depthNorm * 0.20 + (isLitSide ? 0.10 : -0.05);

          let rgb: [number, number, number];
          if (hasGoldPlume && t >= 0.74) {
            rgb = t >= 0.82 ? colSeedDark : colSeedStem;
          } else if (tone < 0.24) {
            rgb = colRoot;
          } else if (tone < 0.42) {
            rgb = colMidDark;
          } else if (tone < 0.62) {
            rgb = colMid;
          } else if (tone < 0.80) {
            rgb = colLight;
          } else if (tone < 0.94) {
            rgb = colTip;
          } else {
            rgb = colTipSun;
          }
          putPx(gx, gy, rgb);
        }
      }

      if (hasGoldPlume) {
        const tipX = Math.max(1, Math.min(res - 2, Math.round(rootX + tipSpread)));
        const tipY = Math.min(res - 1, topPy);
        const plumeH = Math.max(2, Math.round(res * 0.14));
        const wSpan = res <= 16 ? 0 : 1;
        for (let dy = 0; dy < plumeH; dy++) {
          const gy = tipY - dy;
          if (gy < 2) continue;
          const pt = dy / Math.max(1, plumeH - 1);
          const swayX = Math.round(tipX - archDir * dy * 0.16);
          for (let dx = -wSpan; dx <= wSpan; dx++) {
            const col =
              dy === 0
                ? colSeedSpark
                : dx <= 0 && pt < 0.65
                ? colSeedHi
                : dx > 0 || pt > 0.78
                ? colSeedDark
                : colSeedMid;
            putPx(swayX + dx, gy, col);
          }
        }
      }
    }

    // 3. Dilate RGB into transparent neighbors on res x res to eliminate dark alpha-cutout fringes
    const dilRgb = new Uint8Array(gridRgb);
    for (let gy = 0; gy < res; gy++) {
      for (let gx = 0; gx < res; gx++) {
        const idx = gy * res + gx;
        if (gridAlpha[idx] === 0) {
          const nbs = [
            gx > 0 ? idx - 1 : -1,
            gx < res - 1 ? idx + 1 : -1,
            gy > 0 ? idx - res : -1,
            gy < res - 1 ? idx + res : -1,
          ];
          for (const n of nbs) {
            if (n >= 0 && gridAlpha[n] > 0) {
              dilRgb[idx * 3] = gridRgb[n * 3];
              dilRgb[idx * 3 + 1] = gridRgb[n * 3 + 1];
              dilRgb[idx * 3 + 2] = gridRgb[n * 3 + 2];
              break;
            }
          }
        }
      }
    }

    // 4. Nearest-neighbor upscale from res x res into 64x64 atlas slot
    for (let gy = 0; gy < res; gy++) {
      for (let gx = 0; gx < res; gx++) {
        const srcIdx = gy * res + gx;
        const r = dilRgb[srcIdx * 3];
        const g = dilRgb[srcIdx * 3 + 1];
        const b = dilRgb[srcIdx * 3 + 2];
        const a = gridAlpha[srcIdx];
        const basePy = gy * scale;
        const basePx = xOff + gx * scale;
        for (let dy = 0; dy < scale; dy++) {
          const rowStart = (basePy + dy) * W;
          for (let dx = 0; dx < scale; dx++) {
            const dstIdx = (rowStart + basePx + dx) * 4;
            data[dstIdx] = r;
            data[dstIdx + 1] = g;
            data[dstIdx + 2] = b;
            data[dstIdx + 3] = a;
          }
        }
      }
    }
  }
}

function createGrassPngAtlasTexture(res: 16 | 32 | 64 = 16): THREE.DataTexture {
  const TILE = 64;
  const W = TILE * 4;
  const H = TILE;
  const data = new Uint8Array(W * H * 4);
  fillGrassPngAtlasBuffer(data, res);

  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function rebuildEnvironmentGrassTexture(res?: number): void {
  if (!cachedGrassAtlasTex) return;
  const targetRes = normalizeGrassRes(res ?? getPipelineResolution());
  const data = cachedGrassAtlasTex.image.data as Uint8Array;
  fillGrassPngAtlasBuffer(data, targetRes);
  cachedGrassAtlasTex.needsUpdate = true;
}

export const ENVIRONMENT_DISTANCE_UNIFORMS: {
  uMaxGrassDistance: { value: number };
  uMaxEnvDistance: { value: number };
} = {
  uMaxGrassDistance: { value: DEVICE_PERF_PROFILE.maxGrassDistance },
  uMaxEnvDistance: { value: DEVICE_PERF_PROFILE.maxEnvRadius },
};

function patchEnvironmentMaterial(
  mat: THREE.MeshLambertMaterial,
  options: { withSway: boolean; withEmissive: boolean; foliageWrap: boolean; grassEdgeFade?: boolean }
) {
  mat.onBeforeCompile = (shader) => {
    const rtUniforms = VoxelShaderPipeline.getInstance().getUniforms();
    const biomeFogUniforms = BiomeFogSystem.getInstance().getShaderUniforms();
    const volFogUniforms = VolumetricFogSystem.getInstance().getUniforms();

    shader.uniforms.uTime = rtUniforms.uTime;
    shader.uniforms.uWavingEnabled = rtUniforms.uWavingEnabled;
    shader.uniforms.uWavingSpeed = rtUniforms.uWavingSpeed;
    shader.uniforms.uWavingAmp = rtUniforms.uWavingAmp;
    shader.uniforms.uSaturation = rtUniforms.uSaturation;
    shader.uniforms.uVibrance = rtUniforms.uVibrance;
    shader.uniforms.uContrast = rtUniforms.uContrast;
    shader.uniforms.uBiomeHazeIntensity = biomeFogUniforms.uBiomeHazeIntensity;
    shader.uniforms.uBiomeFogNear = biomeFogUniforms.uBiomeFogNear;
    shader.uniforms.uBiomeFogFar = biomeFogUniforms.uBiomeFogFar;
    shader.uniforms.uMaxGrassDistance = ENVIRONMENT_DISTANCE_UNIFORMS.uMaxGrassDistance;
    shader.uniforms.uMaxEnvDistance = ENVIRONMENT_DISTANCE_UNIFORMS.uMaxEnvDistance;
    Object.assign(shader.uniforms, volFogUniforms);

    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `
#include <common>
attribute float aSway;
attribute float aEmissive;
varying float vEnvEmissive;
varying vec3 vEnvWorldPos;
uniform float uTime;
uniform float uWavingEnabled;
uniform float uWavingSpeed;
uniform float uWavingAmp;
      `
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
#include <begin_vertex>
vEnvEmissive = aEmissive;
vec4 envInstOrigin = vec4(0.0, 0.0, 0.0, 1.0);
#ifdef USE_INSTANCING
  envInstOrigin = instanceMatrix * envInstOrigin;
#endif
vec3 envWorldAnchor = (modelMatrix * envInstOrigin).xyz;
${
  options.withSway
    ? `
if (uWavingEnabled > 0.5 && aSway > 0.001) {
  float phase = uTime * uWavingSpeed * 2.3 + envWorldAnchor.x * 0.72 + envWorldAnchor.z * 0.68 + transformed.y * 1.15;
  float amp = uWavingAmp * 0.24 * aSway;
  transformed.x += sin(phase) * amp;
  transformed.z += cos(phase * 0.87 + 0.65) * amp;
}
`
    : ''
}
vec4 envInstPos = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  envInstPos = instanceMatrix * envInstPos;
#endif
vEnvWorldPos = (modelMatrix * envInstPos).xyz;
      `
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `
#include <common>
varying float vEnvEmissive;
varying vec3 vEnvWorldPos;
uniform float uTime;
uniform float uSaturation;
uniform float uVibrance;
uniform float uContrast;
uniform float uBiomeHazeIntensity;
uniform float uBiomeFogNear;
uniform float uBiomeFogFar;
uniform float uMaxGrassDistance;
uniform float uMaxEnvDistance;
${VOLUMETRIC_FOG_3D_PARS_GLSL}
${VOLUMETRIC_FOG_3D_FUNCTIONS_GLSL}
      `
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
#include <map_fragment>
float envHorizDist = length(vEnvWorldPos.xz - uFog3DCameraPos.xz);
if (envHorizDist > uFog3DHorizonBounds.z + 4.0) {
  discard;
}
${
  options.grassEdgeFade
    ? `
float gFadeEnd = max(16.0, uMaxGrassDistance);
float gFadeStart = max(8.0, gFadeEnd - 14.0);
if (envHorizDist > gFadeStart) {
  float grassEdgeAlpha = 1.0 - smoothstep(gFadeStart, gFadeEnd, envHorizDist);
  if (vf3dIGN(gl_FragCoord.xy) > grassEdgeAlpha) {
    discard;
  }
}
`
    : `
float eFadeEnd = max(20.0, uMaxEnvDistance);
float eFadeStart = max(10.0, eFadeEnd - 12.0);
if (envHorizDist > eFadeStart) {
  float envEdgeAlpha = 1.0 - smoothstep(eFadeStart, eFadeEnd, envHorizDist);
  if (vf3dIGN(gl_FragCoord.xy) > envEdgeAlpha) {
    discard;
  }
}
`
}
      `
    );

    if (options.withEmissive) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
#include <emissivemap_fragment>
float envPulse = 0.90 + 0.14 * sin(uTime * 2.4 + vEnvWorldPos.x * 0.6);
totalEmissiveRadiance *= vColor.rgb * vEnvEmissive * envPulse;
        `
      );
    }

    // Unified Linear-HDR vibrancy & hue-preserving luminance contrast matching terrain shaders
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
#include <opaque_fragment>
float envLuma = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
gl_FragColor.rgb = mix(vec3(envLuma), gl_FragColor.rgb, clamp(uSaturation * uVibrance, 0.80, 1.22));
if (abs(uContrast - 1.0) > 0.005 && envLuma > 0.0005) {
  float envTargetLuma = pow(envLuma, clamp(uContrast, 0.88, 1.15));
  gl_FragColor.rgb *= clamp(envTargetLuma / envLuma, 0.82, 1.25);
}
gl_FragColor.rgb = max(gl_FragColor.rgb, vec3(0.0));
      `
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <fog_fragment>',
      `
vec4 envVolFog = evaluateStormVolumetricFog(
  vEnvWorldPos,
  gl_FragColor.rgb,
  uBiomeFogNear,
  uBiomeFogFar,
  uBiomeHazeIntensity
);
gl_FragColor.rgb = mix(gl_FragColor.rgb, envVolFog.rgb, envVolFog.a);
      `
    );
  };
}

export function getEnvironmentMaterials(): EnvironmentMaterialSet {
  if (cachedMaterials) return cachedMaterials;

  const foliageMatte = new THREE.MeshLambertMaterial({
    vertexColors: true,
    fog: false,
  });
  foliageMatte.customProgramCacheKey = () => 'env-foliage-matte-lambert-v7';
  patchEnvironmentMaterial(foliageMatte, { withSway: true, withEmissive: false, foliageWrap: true });

  const woodStone = new THREE.MeshLambertMaterial({
    vertexColors: true,
    fog: false,
  });
  woodStone.customProgramCacheKey = () => 'env-wood-stone-lambert-v7';
  patchEnvironmentMaterial(woodStone, { withSway: false, withEmissive: false, foliageWrap: false });

  const emissive = new THREE.MeshLambertMaterial({
    vertexColors: true,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 1.35,
    fog: false,
  });
  emissive.customProgramCacheKey = () => 'env-emissive-lambert-v7';
  patchEnvironmentMaterial(emissive, { withSway: true, withEmissive: true, foliageWrap: false });

  cachedGrassAtlasTex = createGrassPngAtlasTexture(getPipelineResolution());
  const grassPng = new THREE.MeshLambertMaterial({
    map: cachedGrassAtlasTex,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    vertexColors: true,
    fog: false,
  });
  grassPng.customProgramCacheKey = () => 'env-grass-png-lambert-v8';
  patchEnvironmentMaterial(grassPng, {
    withSway: true,
    withEmissive: false,
    foliageWrap: true,
    grassEdgeFade: true,
  });

  cachedMaterials = {
    foliage_matte: foliageMatte,
    wood_stone: woodStone,
    emissive,
    grass_png: grassPng,
  };
  return cachedMaterials;
}

export function getEnvironmentMaterial(channel: MaterialChannel): THREE.MeshLambertMaterial {
  return getEnvironmentMaterials()[channel];
}

export function acquireEnvironmentMaterials(): EnvironmentMaterialSet {
  const mats = getEnvironmentMaterials();
  materialsRefCount++;
  return mats;
}

export function releaseEnvironmentMaterials(): void {
  if (materialsRefCount > 0) {
    materialsRefCount--;
  }
  if (materialsRefCount === 0) {
    disposeEnvironmentMaterials();
  }
}

export function getEnvironmentMaterialsRefCount(): number {
  return materialsRefCount;
}

export function disposeEnvironmentMaterials(): void {
  if (!cachedMaterials) return;
  cachedMaterials.foliage_matte.dispose();
  cachedMaterials.wood_stone.dispose();
  cachedMaterials.emissive.dispose();
  cachedMaterials.grass_png.dispose();
  if (cachedGrassAtlasTex) {
    cachedGrassAtlasTex.dispose();
    cachedGrassAtlasTex = null;
  }
  cachedMaterials = null;
  materialsRefCount = 0;
}
