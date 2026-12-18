import * as THREE from 'three';
import { VoxelShaderPipeline } from '../shaders/VoxelShaderPipeline';
import { BiomeFogSystem } from '../BiomeFogSystem';
import {
  VolumetricFogSystem,
  VOLUMETRIC_FOG_3D_PARS_GLSL,
  VOLUMETRIC_FOG_3D_FUNCTIONS_GLSL,
} from '../VolumetricFogSystem';
import {
  TerrainMaterialRenderer,
  TERRAIN_MATERIAL_GLSL_HELPERS,
  WaterRenderer,
  WATER_SHADER_GLSL_EVAL,
} from '../shaders/TerrainSurfaceShaders';

export const CHUNK_FADE_DURATION_MS = 520;
export const CHUNK_FADE_ALPHAS = [0.08, 0.16, 0.25, 0.34, 0.44, 0.54, 0.64, 0.73, 0.81, 0.88, 0.94, 0.98] as const;

export const SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS = {
  uCloudWindOffsetLow: { value: new THREE.Vector2() },
  uCloudWindOffsetDark: { value: new THREE.Vector2() },
  uCloudWindOffsetHigh: { value: new THREE.Vector2() },
  uCameraWorldPos: { value: new THREE.Vector3() },
  uVerticalFogStartMeters: { value: 192.0 },
  uChunkLoadLimitMeters: { value: 384.0 },
  uSilhouetteEndMeters: { value: 624.0 },
};

/**
 * Injects multi-stage atmospheric fog:
 * 1. Aerial distance haze (22%) establishing realistic landscape depth
 * 2. Low-altitude valley moisture mist for dramatic volumetric depth
 * 3. Intense exponential fog barrier beginning 2 chunks before the render limit (fogNear) reaching 100% at the limit (fogFar)
 * 4. Real 3D Atmospheric Cloud Volumetric Occlusion: Terrain points inside or behind cloud volumes are naturally occluded
 */
export function setupAtmosphericFog(
  mat: THREE.MeshLambertMaterial | THREE.MeshStandardMaterial,
  chunkFadeAlpha: number = 1.0,
  programCacheKey?: string
) {
  if (programCacheKey) {
    mat.customProgramCacheKey = () => programCacheKey;
  }
  mat.onBeforeCompile = (shader) => {
    mat.userData.shader = shader;
    const rtUniforms = VoxelShaderPipeline.getInstance().getUniforms();

    shader.uniforms.uChunkFadeAlpha = { value: chunkFadeAlpha };
    shader.uniforms.uCloudWindOffsetLow = SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uCloudWindOffsetLow;
    shader.uniforms.uCloudWindOffsetDark = SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uCloudWindOffsetDark;
    shader.uniforms.uCloudWindOffsetHigh = SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uCloudWindOffsetHigh;
    shader.uniforms.uCameraWorldPos = SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uCameraWorldPos;
    shader.uniforms.uVerticalFogStartMeters = SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uVerticalFogStartMeters;
    shader.uniforms.uChunkLoadLimitMeters = SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uChunkLoadLimitMeters;
    shader.uniforms.uSilhouetteEndMeters = SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uSilhouetteEndMeters;

    // Bind shared per-biome atmospheric fog uniforms & 3D volumetric fog uniforms
    const biomeFogUniforms = BiomeFogSystem.getInstance().getShaderUniforms();
    shader.uniforms.uBiomeFogColor = biomeFogUniforms.uBiomeFogColor;
    shader.uniforms.uBiomeHazeIntensity = biomeFogUniforms.uBiomeHazeIntensity;
    shader.uniforms.uBiomeValleyMistBoost = biomeFogUniforms.uBiomeValleyMistBoost;
    shader.uniforms.uBiomeFogNear = biomeFogUniforms.uBiomeFogNear;
    shader.uniforms.uBiomeFogFar = biomeFogUniforms.uBiomeFogFar;
    Object.assign(shader.uniforms, VolumetricFogSystem.getInstance().getUniforms());

    // Bind shared zero-overhead real-time shader uniforms
    shader.uniforms.uTime = rtUniforms.uTime;
    shader.uniforms.uCloudSunShadow = rtUniforms.uCloudSunShadow;
    shader.uniforms.uWavingEnabled = rtUniforms.uWavingEnabled;
    shader.uniforms.uWavingSpeed = rtUniforms.uWavingSpeed;
    shader.uniforms.uWavingAmp = rtUniforms.uWavingAmp;
    shader.uniforms.uCelShading = rtUniforms.uCelShading;
    shader.uniforms.uRetroDither = rtUniforms.uRetroDither;
    shader.uniforms.uSaturation = rtUniforms.uSaturation;
    shader.uniforms.uVibrance = rtUniforms.uVibrance;
    shader.uniforms.uLightingIntensity = rtUniforms.uLightingIntensity;
    shader.uniforms.uBrightness = rtUniforms.uBrightness;
    shader.uniforms.uContrast = rtUniforms.uContrast;
    shader.uniforms.uShadowIntensity = rtUniforms.uShadowIntensity;
    shader.uniforms.uColorWarmth = rtUniforms.uColorWarmth;
    shader.uniforms.uBloomIntensity = rtUniforms.uBloomIntensity;

    Object.assign(
      shader.uniforms,
      TerrainMaterialRenderer.getInstance().getUniforms(),
      WaterRenderer.getInstance().uniforms
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `
#include <common>
#ifdef USE_GREEDY_ATLAS
attribute float tileIndex;
varying vec2 vTiledUv;
varying float vTileIdx;
#endif
varying vec3 vAtmosphericWorldPos;
varying vec3 vWorldNormal;
varying float vHorizDist;
uniform vec3 uCameraWorldPos;
uniform float uTime;
uniform float uWavingEnabled;
uniform float uWavingSpeed;
uniform float uWavingAmp;
      `
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <beginnormal_vertex>',
      `
vec3 objectNormal = length( normal ) > 0.0001 ? vec3( normal ) : vec3( 0.0, 1.0, 0.0 );
#ifdef USE_TANGENT
  vec3 objectTangent = vec3( tangent.xyz );
#endif
      `
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <fog_vertex>',
      `
#include <fog_vertex>
vec4 instLocalPos = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  instLocalPos = instanceMatrix * instLocalPos;
#endif
vec3 worldPosTmp = (modelMatrix * instLocalPos).xyz;
vHorizDist = length(worldPosTmp.xz - uCameraWorldPos.xz);
#ifdef USE_GREEDY_ATLAS
vTiledUv = uv;
vTileIdx = tileIndex;
if (uWavingEnabled > 0.5 && vHorizDist < 64.0 && abs(tileIndex - 610.0) < 0.5) {
  // Bottom-anchored organic breeze sway for 3D ground vegetation only (tree leaf blocks stay static)
  float localH = fract(worldPosTmp.y + 0.001);
  if (localH > 0.045 && localH < 0.99) {
    float swayWeight = localH * localH * smoothstep(0.99, 0.93, localH);
    float gustPhase = uTime * uWavingSpeed * 2.35 + worldPosTmp.x * 0.82 + worldPosTmp.z * 0.74;
    float flutter = sin(gustPhase * 2.15 + worldPosTmp.y * 2.6) * 0.26;
    float swayAmp = uWavingAmp * 0.16 * swayWeight;
    transformed.x += (sin(gustPhase) + flutter) * swayAmp;
    transformed.z += (cos(gustPhase * 0.88 + 0.7) + flutter * 0.8) * swayAmp;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
    worldPosTmp = (modelMatrix * vec4(transformed, 1.0)).xyz;
  }
} else if (uWavingEnabled > 0.5 && ((tileIndex < -2.5 && tileIndex > -4.5) || (tileIndex < -5.5 && tileIndex > -6.5)) && vHorizDist < 260.0) {
  // Subtle root-anchored wind sway for Tier 2/3 distant vegetation cross-cards (-3 broadleaf, -4 conifer, -6 meadow grass)
  float vHeight = clamp(uv.y, 0.0, 1.0);
  if (vHeight > 0.05) {
    bool isGrassTuft = tileIndex < -5.5;
    float farFade = 1.0 - smoothstep(140.0, 260.0, vHorizDist);
    float farSwayAmp = uWavingAmp * (isGrassTuft ? 0.14 : 0.20) * vHeight * vHeight * farFade;
    float fPhase = uTime * uWavingSpeed * (isGrassTuft ? 1.85 : 1.45) + worldPosTmp.x * 0.22 + worldPosTmp.z * 0.19;
    transformed.x += sin(fPhase) * farSwayAmp;
    transformed.z += cos(fPhase * 0.82 + 0.9) * farSwayAmp;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
    worldPosTmp = (modelMatrix * vec4(transformed, 1.0)).xyz;
  }
} else if (abs(tileIndex - 515.0) < 0.5 && vHorizDist < 96.0) {
  float flameFactor = clamp(uv.y, 0.0, 1.0);
  float fPhase = uTime * 9.5 + worldPosTmp.x * 3.7 + worldPosTmp.z * 4.1 + worldPosTmp.y * 2.3;
  transformed.x += (sin(fPhase) * 0.052 + cos(fPhase * 1.7 + 1.1) * 0.026) * flameFactor;
  transformed.z += (cos(fPhase * 1.15 + 0.7) * 0.052 + sin(fPhase * 1.85 + 2.4) * 0.026) * flameFactor;
  transformed.y += (sin(uTime * 13.0 + worldPosTmp.x * 5.1 + worldPosTmp.z * 4.7) * 0.042 + 0.015) * flameFactor;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
  worldPosTmp = (modelMatrix * vec4(transformed, 1.0)).xyz;
} else if (abs(tileIndex - 542.0) < 0.5) {
  // Interval-based Diagonal Jet of Thick Lava Fragments (tile 542 -> Lava texture 501):
  // Once per interval (15.5s), an abundant column of 60 thick lava fragments shoots diagonally in a random outward direction,
  // lands across the volcano's obsidian border/rim, stays there hot, cools slowly to black, and disappears!
  float fragSeed = color.r;
  float s1 = color.g;
  float s2 = color.b;

  float eruptInterval = 15.5;
  float eruptIdx = floor(uTime / eruptInterval);
  float tCycle = uTime - eruptIdx * eruptInterval;

  // Random diagonal jet direction chosen once per eruption interval (shared by all fragments in the column!)
  float jetAzimuth = fract(sin(eruptIdx * 127.1 + 311.7) * 43758.5453) * 6.2831853;
  float jetPitchVar = fract(sin(eruptIdx * 269.5 + 183.3) * 43758.5453);

  // Per-fragment spread within the diagonal jet column
  float fRand1 = fract(sin(eruptIdx * 41.3 + fragSeed * 97.1 + s1 * 53.7) * 43758.5453);
  float fRand2 = fract(sin(eruptIdx * 73.9 + fragSeed * 131.3 + s2 * 79.1) * 43758.5453);

  float fragAng = jetAzimuth + (fRand1 - 0.5) * 0.62;
  vec2 dirXZ = vec2(cos(fragAng), sin(fragAng));

  float launchDelay = fragSeed * 1.35;
  float flightDur = 1.75 + fRand2 * 0.55;
  float restDur = 8.6 + s1 * 2.8;
  float tFrag = tCycle - launchDelay;

  if (tFrag <= 0.0 || tFrag >= flightDur + restDur) {
    gl_Position = vec4(2.0, 2.0, 2.0, 0.0);
    vTiledUv = vec2(uv.x, 1.0);
  } else {
    float rStart = 1.6 + (s1 - 0.5) * 2.6;
    float yStart = -1.4;

    // Landing coordinates on the Giant Volcano's obsidian rim crest & upper border (r = 11.8 .. 20.2)
    float landRadius = 11.8 + pow(fRand2, 0.85) * 8.4;
    float rimJag = sin(fragAng * 5.0 + 0.7) * 1.15 + cos(fragAng * 9.0 - 1.2) * 0.80;
    float slopeDrop = max(0.0, landRadius - 15.0) * 0.82;
    float landY = 4.35 + rimJag - slopeDrop;

    float curR = 0.0;
    float curY = yStart;
    float heatProgress = 0.0;

    if (tFrag <= flightDur) {
      // Phase 1: Ascending in a high diagonal jet column outward from the caldera and arcing down onto the volcano rim
      float uFlight = tFrag / flightDur;
      float peakY = 10.8 + jetPitchVar * 3.6 + fRand2 * 3.4;
      curR = mix(rStart, landRadius, pow(uFlight, 0.88));
      float archLift = (peakY - mix(yStart, landY, 0.5)) * 4.0 * uFlight * (1.0 - uFlight);
      curY = mix(yStart, landY, uFlight) + archLift;
      heatProgress = uFlight * 0.12;
    } else {
      // Phase 2: Resting on the volcano rim/border, staying hot, cooling slowly to black, and sinking/vanishing
      float restFrac = (tFrag - flightDur) / restDur;
      curR = landRadius;
      curY = landY - smoothstep(0.72, 1.0, restFrac) * 0.95;
      heatProgress = 0.12 + restFrac * 0.88;
    }

    vec2 perpXZ = vec2(-dirXZ.y, dirXZ.x);
    float latSpread = (fRand1 - 0.5) * 2.2 * clamp(curR / 12.0, 0.0, 1.0);

    transformed.x += dirXZ.x * curR + perpXZ.x * latSpread;
    transformed.y += curY;
    transformed.z += dirXZ.y * curR + perpXZ.y * latSpread;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
    worldPosTmp = (modelMatrix * vec4(transformed, 1.0)).xyz;
    vTiledUv = vec2(uv.x, heatProgress);
  }
} else if (abs(tileIndex - 543.0) < 0.5 && vHorizDist < 128.0) {
  // Subtle organic thermal drift for Mini Volcano smoke & procedural geyser
  float smokeH = clamp(uv.y, 0.0, 1.0);
  float sPhase = uTime * 1.45 + worldPosTmp.x * 0.95 + worldPosTmp.z * 1.15;
  transformed.x += sin(sPhase) * 0.075 * smokeH * smokeH;
  transformed.z += cos(sPhase * 0.85 + 0.6) * 0.075 * smokeH * smokeH;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
  worldPosTmp = (modelMatrix * vec4(transformed, 1.0)).xyz;
}
#elif defined(USE_WATER_SHADER)
// Water liquid animation is smoothly calculated in fragment shader for 100% gap-free, continuous surface flow
gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
worldPosTmp = (modelMatrix * vec4(transformed, 1.0)).xyz;
#elif defined(USE_MAP) && !defined(USE_CRYSTAL_SHADER)
{
  vec2 tCoord = floor(uv * 32.0);
  float tIdx = tCoord.y * 32.0 + tCoord.x;
  if (abs(tIdx - 515.0) < 0.5 && vHorizDist < 96.0) {
    float flameFactor = clamp((transformed.y - 0.05) / 0.67, 0.0, 1.0);
    float fPhase = uTime * 10.5 + worldPosTmp.x * 4.3 + worldPosTmp.z * 4.7;
    transformed.x += sin(fPhase) * 0.036 * flameFactor;
    transformed.z += cos(fPhase * 1.18 + 0.9) * 0.036 * flameFactor;
    transformed.y += sin(uTime * 14.0 + worldPosTmp.x * 5.3 + worldPosTmp.z * 3.9) * 0.028 * flameFactor;
    vec4 mvPosTorch = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      mvPosTorch = instanceMatrix * mvPosTorch;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * mvPosTorch;
    worldPosTmp = (modelMatrix * mvPosTorch).xyz;
  }
}
#endif
vAtmosphericWorldPos = worldPosTmp;
vWorldNormal = normalize(mat3(modelMatrix) * (length(normal) > 0.0001 ? normal : vec3(0.0, 1.0, 0.0)));
      `
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `
#include <common>
#ifdef USE_GREEDY_ATLAS
varying vec2 vTiledUv;
varying float vTileIdx;
#endif
vec4 customSampledDiffuseColor;
varying vec3 vAtmosphericWorldPos;
varying vec3 vWorldNormal;
varying float vHorizDist;

uniform vec2 uCloudWindOffsetLow;
uniform vec2 uCloudWindOffsetDark;
uniform vec2 uCloudWindOffsetHigh;
uniform vec3 uCameraWorldPos;
uniform float uVerticalFogStartMeters;
uniform float uChunkLoadLimitMeters;
uniform float uSilhouetteEndMeters;
uniform vec3 uBiomeFogColor;
uniform float uBiomeHazeIntensity;
uniform float uBiomeValleyMistBoost;
uniform float uBiomeFogNear;
uniform float uBiomeFogFar;

// Real-Time Shader Uniforms
uniform float uTime;
uniform float uCloudSunShadow;
uniform float uCelShading;
uniform float uRetroDither;
uniform float uSaturation;
uniform float uVibrance;
uniform float uLightingIntensity;
uniform float uBrightness;
uniform float uContrast;
uniform float uShadowIntensity;
uniform float uColorWarmth;
uniform float uBloomIntensity;
uniform float uChunkFadeAlpha;

${VOLUMETRIC_FOG_3D_PARS_GLSL}
${VOLUMETRIC_FOG_3D_FUNCTIONS_GLSL}
${TERRAIN_MATERIAL_GLSL_HELPERS}
${WATER_SHADER_GLSL_EVAL}

float hashFog21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y * 123.456);
}

float fogMcNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hashFog21(i);
  float b = hashFog21(i + vec2(1.0, 0.0));
  float c = hashFog21(i + vec2(0.0, 1.0));
  float d = hashFog21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float getTerrainCloudDensity(vec2 cellId, float seedOffset) {
  vec2 p = (cellId + vec2(seedOffset, seedOffset * 1.3)) * 0.044;
  return 0.62 * fogMcNoise(p) + 
         0.26 * fogMcNoise(p * 2.15 + vec2(15.7, 33.1)) + 
         0.12 * fogMcNoise(p * 4.3 + vec2(49.2, 71.8));
}

// Continuous non-pixelated fluid teardrop Blackbody Fire shader for TILE.FIRE (515)
vec4 evaluateProceduralFireTexel(vec2 localUv, vec3 worldPos, float time, vec3 planeMeta, vec3 camPos) {
  float fx = clamp(localUv.x, 0.0, 1.0);
  float h = 1.0 - clamp(localUv.y, 0.0, 1.0); // 0.0 at bottom base, 1.0 at top tip

  // View-angle attenuation: smoothly fades out planes viewed nearly edge-on so you never see flat crossed sheets!
  float viewWeight = 1.0;
  vec2 planeNormXZ = planeMeta.gb * 2.0 - 1.0;
  if (length(planeNormXZ - vec2(1.0, 1.0)) > 0.05 && length(planeNormXZ) > 0.2) {
    vec3 toCam = camPos - worldPos;
    float dist3D = length(toCam);
    float distXZ = length(toCam.xz);
    if (distXZ > 0.001 && dist3D > 0.001) {
      float ndotv = abs(dot(normalize(planeNormXZ), toCam.xz / distXZ));
      float lookVert = abs(toCam.y / dist3D);
      viewWeight = mix(smoothstep(0.28, 0.68, ndotv), 0.90, lookVert * lookVert);
    }
  }
  if (viewWeight < 0.05) {
    return vec4(0.0);
  }

  float spatialPhase = floor(worldPos.x * 2.0) * 1.37 + floor(worldPos.z * 2.0) * 2.19 + (1.0 - planeMeta.r) * 42.0;

  // Smooth upward convection sway
  float swayCurve = h * (0.35 + 0.65 * h);
  float sway = (sin(h * 4.2 - time * 6.8 + spatialPhase) * 0.068
              + cos(h * 7.4 - time * 10.6 - spatialPhase * 0.7) * 0.032) * swayCurve;
  float dx = (fx - 0.5 - sway) / mix(0.65, 1.0, viewWeight);
  float ax = abs(dx) * 2.0;

  // Rounded teardrop base + conical top taper (strictly inside quad bounds: zero square edge clipping!)
  float baseBowl = smoothstep(0.0, 0.11, h + 0.05 * (1.0 - ax * ax));
  float heightEnv = baseBowl * pow(clamp(1.0 - h * 1.04, 0.0, 1.0), 0.62);

  // Continuous 2-octave bilinear-Hermite upward fluid turbulence (zero square stair-stepping!)
  vec2 flow1 = vec2(fx * 3.8 + spatialPhase * 0.23, h * 4.4 - time * 3.9);
  vec2 flow2 = vec2(fx * 7.4 - spatialPhase * 0.41 + 5.2, h * 8.2 - time * 6.6);
  float fluidTurb = fogMcNoise(flow1) * 0.64 + fogMcNoise(flow2) * 0.36;

  // 3 organic licking flame tongues (fuller width & taller reach while preserving rounded contour)
  float leftWave  = 0.55 + 0.45 * sin(h * 5.6 - time * 7.4 + spatialPhase * 1.3);
  float rightWave = 0.55 + 0.45 * cos(h * 6.0 - time * 7.9 - spatialPhase * 1.7);
  float centerLobe = exp(-pow(dx * 2.75, 2.0));
  float leftLobe   = 0.66 * exp(-pow((dx + 0.185) * 4.3, 2.0)) * leftWave * (1.0 - h * 0.26);
  float rightLobe  = 0.66 * exp(-pow((dx - 0.185) * 4.3, 2.0)) * rightWave * (1.0 - h * 0.26);
  float shapeEnv   = clamp(centerLobe + leftLobe * 0.58 + rightLobe * 0.58, 0.0, 1.18);

  // Radial & tip safety mask guarantees flame never touches the rectangular borders of the quad
  float safeMask = smoothstep(0.88, 0.42, ax) * smoothstep(0.96, 0.76, h);
  float erosion  = (fluidTurb - 0.46) * (0.36 + 0.64 * h) * safeMask;
  float heat     = (shapeEnv * heightEnv + erosion * shapeEnv) * (0.85 + 0.15 * viewWeight);

  if (ax > 0.86 || h > 0.95 || heat < 0.25) {
    return vec4(0.0);
  }

  // Smooth continuous blackbody thermal ramp with soft dark-ember outer rim (no harsh sticker border)
  vec3 cOuterRim = vec3(0.32, 0.04, 0.01); // Soft dark-ember outer rim
  vec3 cCrimson  = vec3(0.88, 0.17, 0.02); // Deep scarlet-vermilion tongue
  vec3 cOrange   = vec3(1.00, 0.48, 0.05); // Blazing tangerine-orange mid flame
  vec3 cGold     = vec3(1.00, 0.85, 0.20); // Brilliant solar-gold inner flame
  vec3 cWhiteHot = vec3(1.00, 0.98, 0.86); // Incandescent white-gold heart

  float t1 = smoothstep(0.28, 0.39, heat);
  float t2 = smoothstep(0.39, 0.54, heat);
  float t3 = smoothstep(0.54, 0.74, heat);
  float t4 = smoothstep(0.74, 0.94, heat + (1.0 - smoothstep(0.0, 0.26, h)) * (1.0 - ax) * 0.22);

  vec3 fireCol = mix(cOuterRim, cCrimson, t1);
  fireCol = mix(fireCol, cOrange, t2);
  fireCol = mix(fireCol, cGold, t3);
  fireCol = mix(fireCol, cWhiteHot, t4);

  // Subtle ionized blue-white thermal plasma right at the base of the flame heart
  if (h < 0.09 && ax < 0.38) {
    float blueBase = (1.0 - h / 0.09) * (1.0 - ax / 0.38) * 0.38;
    fireCol = mix(fireCol, vec3(0.84, 0.94, 1.0), blueBase);
  }

  return vec4(fireCol, 1.0);
}

// Far-distance compact gray continuous smoke wisp for Mini Volcanoes (TILE 543, horizDist 40m..128m).
// Within 44m and for all Mini Volcano Geysers, the exact same volumetric smoke system used in the Lava Geysers (LavaVolcanicEffects.tsx / realSmokeShader.ts) is used!
vec4 evaluateProceduralVolcanoSmokeTexel(vec2 localUv, vec3 worldPos, float time, vec3 planeMeta, vec3 camPos, float horizDist) {
  if (horizDist < 40.0 || horizDist > 128.0) {
    return vec4(0.0);
  }
  float fx = clamp(localUv.x, 0.0, 1.0);
  float h = 1.0 - clamp(localUv.y, 0.0, 1.0); // 0.0 inside crater throat, 1.0 at top of compact wisp

  float vSeed = clamp(planeMeta.r, 0.01, 0.99);
  float volcId = hashFog21(floor(worldPos.xz * 0.5) + vec2(vSeed * 91.7, vSeed * 43.3));

  // View-angle attenuation so crossed planes never show flat edges
  float viewWeight = 1.0;
  vec2 planeNormXZ = planeMeta.gb * 2.0 - 1.0;
  if (length(planeNormXZ) > 0.2) {
    vec2 toCamXZ = camPos.xz - worldPos.xz;
    float distXZ = length(toCamXZ);
    if (distXZ > 0.001) {
      float ndotv = abs(dot(normalize(planeNormXZ), toCamXZ / distXZ));
      viewWeight = smoothstep(0.22, 0.64, ndotv);
    }
  }
  float distFadeIn = smoothstep(40.0, 48.0, horizDist);
  viewWeight *= distFadeIn;
  if (viewWeight < 0.08) {
    return vec4(0.0);
  }

  float curlSway = sin(h * 7.5 - time * 1.9 + volcId * 43.0) * 0.12 * smoothstep(0.05, 0.5, h);
  float dx = (fx - 0.5 - curlSway) * 2.0;
  float ax = abs(dx);
  float plumeWidth = 0.24 + 0.38 * smoothstep(0.05, 0.95, h);
  if (ax > plumeWidth) {
    return vec4(0.0);
  }

  float radNorm = ax / max(0.04, plumeWidth);
  float radialEnv = pow(max(0.0, 1.0 - radNorm * radNorm), 1.15);
  float vertEnv = smoothstep(0.0, 0.08, h) * pow(max(0.0, 1.0 - h), 0.75);

  vec2 uv1 = vec2(dx * 2.0 + volcId * 23.4, h * 3.8 - time * 0.78);
  float n1 = fogMcNoise(uv1);
  vec2 uv2 = vec2(dx * 3.8 - volcId * 13.7, h * 7.2 - time * 1.05) + (vec2(n1, 1.0 - n1) - 0.5) * 0.85;
  float n2 = fogMcNoise(uv2);
  float billow = n1 * 0.58 + n2 * 0.42;

  float erosion = mix(0.28, 0.54, h * 0.75 + radNorm * 0.25);
  float smokeDensity = smoothstep(erosion - 0.12, erosion + 0.26, billow) * radialEnv * vertEnv * viewWeight;

  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (smokeDensity < 0.14 + 0.52 * ign) {
    return vec4(0.0);
  }

  // Pure gray palette matching MINI_VOLC_SMOKE_DARK..LIGHT in LavaVolcanicEffects.tsx
  float puffLight = clamp((n2 - 0.35) * 1.35 + (1.0 - radNorm) * 0.25, 0.0, 1.0);
  vec3 smokeCol = mix(vec3(0.36, 0.38, 0.41), vec3(0.62, 0.64, 0.68), puffLight);
  return vec4(smokeCol, 1.0);
}

// Samples volumetric cloud transmittance between camera and world position
float evaluateCloudOcclusionAlongRay(vec3 startPos, vec3 endPos) {
  float yMin = 220.0;
  float yMax = 266.0;
  float rayMinY = min(startPos.y, endPos.y);
  float rayMaxY = max(startPos.y, endPos.y);
  if (rayMaxY < yMin || rayMinY > yMax) {
    return 0.0;
  }
  float midFrac = clamp((((yMin + yMax) * 0.5) - startPos.y) / (endPos.y - startPos.y + 0.0001), 0.0, 1.0);
  vec3 samplePt = mix(startPos, endPos, midFrac);
  if (samplePt.y >= yMin && samplePt.y <= yMax) {
    vec2 uv = (samplePt.xz + uCloudWindOffsetLow) / 64.0;
    vec2 cell = floor(uv);
    float d = getTerrainCloudDensity(cell, 173.0);
    if (d >= 0.42) {
      float edge = smoothstep(0.42, 0.55, d);
      float vEnvelope = sin(((samplePt.y - yMin) / 46.0) * 3.14159);
      return clamp(edge * vEnvelope * 0.85, 0.0, 0.85);
    }
  }
  return 0.0;
}
      `
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
if (vHorizDist > uSilhouetteEndMeters + 6.0) {
  discard;
}
if (uChunkFadeAlpha < 0.999) {
  float fadeIgn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (fadeIgn > uChunkFadeAlpha) discard;
}
#ifdef USE_MAP
  #ifdef USE_GREEDY_ATLAS
    customSampledDiffuseColor = vec4(1.0);
    if (vTileIdx < -5.5) {
      // Tier 2/3 Meadow Grass Tuft Blades (-6.0): wispy multi-blade leaning grass clump (zero dome/mushroom)
      float uGrass = clamp(vTiledUv.x, 0.0, 1.0);
      float vGrass = clamp(vTiledUv.y, 0.0, 1.0);

      vec3 toCamG = uCameraWorldPos - vAtmosphericWorldPos;
      float gDistXZ = length(toCamG.xz);
      float gEdgeFade = 1.0;
      if (gDistXZ > 0.01 && length(vWorldNormal.xz) > 0.05) {
        float ndvG = abs(dot(normalize(vWorldNormal.xz), toCamG.xz / gDistXZ));
        gEdgeFade = mix(smoothstep(0.08, 0.36, ndvG), 1.0, smoothstep(0.32, 0.82, abs(toCamG.y) / max(0.01, length(toCamG))));
      }

      float gSeed = fract(sin(dot(floor(vAtmosphericWorldPos.xz * 0.5), vec2(12.9898, 78.233))) * 43758.5453);
      float bladeCount = 5.5;
      float lane = uGrass * bladeCount + gSeed * 3.1;
      float laneId = floor(lane);
      float laneF = fract(lane) - 0.5;
      float bHash = fract(sin((laneId + gSeed * 19.7) * 91.7) * 43758.5453);
      float bladeLean = (bHash - 0.5) * 0.54 * vGrass * vGrass;
      float bladeHeight = 0.54 + 0.46 * fract(bHash * 7.3);
      float bladeW = mix(0.38, 0.09, clamp(vGrass / max(0.18, bladeHeight), 0.0, 1.0));
      float tipMask = step(vGrass, bladeHeight);
      float distFromBlade = abs(laneF - bladeLean);
      float farGrassFade = 1.0 - smoothstep(uSilhouetteEndMeters - 84.0, uSilhouetteEndMeters - 16.0, vHorizDist);
      float grassIgn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      if (distFromBlade > bladeW || tipMask < 0.5 || gEdgeFade * farGrassFade < grassIgn * 0.96) {
        discard;
      }

      float rootToTip = clamp(vGrass / max(0.18, bladeHeight), 0.0, 1.0);
      float gShade = mix(0.88, 1.06, rootToTip) * (0.94 + 0.12 * bHash);
      customSampledDiffuseColor = vec4(gShade * 0.98, gShade * 1.02, gShade * 0.94, 1.0);
    } else if (vTileIdx < -4.5) {
      // Tier 2/3 Distant Rock / Boulder / Outcrop Details (-5.0): static angular weathered boulder silhouette
      float uRock = clamp(vTiledUv.x, 0.0, 1.0);
      float vRock = clamp(vTiledUv.y, 0.0, 1.0);
      float rx = (uRock - 0.5) * 2.0;
      float ry = vRock;
      float rockSeed = fract(sin(dot(floor(vAtmosphericWorldPos.xz * 0.25), vec2(12.9898, 78.233))) * 43758.5453);
      float rockNoise = fogMcNoise(vec2(uRock * 4.6 + rockSeed * 5.1, vRock * 4.4 + rockSeed * 2.7));
      float dome = sqrt(max(0.0, 1.0 - rx * rx)) * (0.76 + 0.28 * rockNoise);
      if (ry > dome || (ry > 0.88 && abs(rx) > 0.42)) {
        discard;
      }
      float farRockFade = 1.0 - smoothstep(uSilhouetteEndMeters - 84.0, uSilhouetteEndMeters - 16.0, vHorizDist);
      float rockIgn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      if (farRockFade < rockIgn * 0.96) {
        discard;
      }
      float rockShade = clamp(mix(0.76, 1.08, ry) * (0.90 + 0.20 * rockNoise), 0.68, 1.16);
      customSampledDiffuseColor = vec4(rockShade, rockShade, rockShade, 1.0);
    } else if (vTileIdx < -2.5) {
      // Tier 2/3 Distant Tree & Shrub Crossed Cards (-3.0 lacy broadleaf/shrub, -4.0 tapered conifer/pine):
      // Broken multi-lobed leafy edge with internal canopy sky pinholes (zero smooth dome blobs!)
      float uCard = clamp(vTiledUv.x, 0.0, 1.0);
      float vCard = clamp(vTiledUv.y, 0.0, 1.0);
      bool isConiferCard = vTileIdx < -3.5;

      vec3 toCamVeg = uCameraWorldPos - vAtmosphericWorldPos;
      float vegDistXZ = length(toCamVeg.xz);
      float vegEdgeFade = 1.0;
      if (vegDistXZ > 0.01 && length(vWorldNormal.xz) > 0.05) {
        float ndvVeg = abs(dot(normalize(vWorldNormal.xz), toCamVeg.xz / vegDistXZ));
        vegEdgeFade = mix(smoothstep(0.10, 0.42, ndvVeg), 1.0, smoothstep(0.35, 0.85, abs(toCamVeg.y) / max(0.01, length(toCamVeg))));
      }

      float cardSeed = fract(sin(dot(floor(vAtmosphericWorldPos.xz * 0.25), vec2(12.9898, 78.233))) * 43758.5453);
      float nLo = fogMcNoise(vec2(uCard * 3.8 + cardSeed * 7.3, vCard * 3.6 + cardSeed * 3.1));
      float nMid = fogMcNoise(vec2(uCard * 8.6 - cardSeed * 5.7, vCard * 8.2 + cardSeed * 4.9));
      float nHi = fogMcNoise(vec2(uCard * 16.4 + cardSeed * 11.1, vCard * 15.2 - cardSeed * 6.3));
      float foliageNoise = nLo * 0.45 + nMid * 0.35 + nHi * 0.20;

      float dx = abs(uCard - 0.5) * 2.0; // 0 center .. 1 edge
      float shapeMask = 0.0;
      bool isTrunk = false;
      if (isConiferCard) {
        // Tapered irregular spruce/pine tiers with serrated boughs
        float tierWave = 0.72 + 0.28 * sin(vCard * 21.0 + nLo * 3.4);
        float maxHalfW = clamp((1.0 - pow(vCard, 0.90)) * 0.98 * tierWave, 0.02, 0.98);
        float trunkMask = (vCard < 0.22 && dx < 0.14) ? 1.0 : 0.0;
        isTrunk = trunkMask > 0.5 && vCard < 0.16;
        shapeMask = max(trunkMask * 0.55, (1.0 - dx / max(0.05, maxHalfW)));
      } else {
        // Multi-lobed lacy broadleaf crown with open stem base
        float lobeA = 1.0 - length(vec2((uCard - 0.50) * 2.1, (vCard - 0.62) * 2.2));
        float lobeB = 1.0 - length(vec2((uCard - 0.30) * 2.7, (vCard - 0.50) * 2.7));
        float lobeC = 1.0 - length(vec2((uCard - 0.70) * 2.6, (vCard - 0.52) * 2.8));
        float lobeD = 1.0 - length(vec2((uCard - 0.46) * 2.6, (vCard - 0.38) * 2.9));
        float trunkBase = (vCard < 0.30 && dx < 0.14 + (1.0 - vCard) * 0.05) ? 0.52 : -1.0;
        isTrunk = trunkBase > 0.0 && vCard < 0.24 && max(max(lobeA, lobeB), max(lobeC, lobeD)) < 0.06;
        shapeMask = max(trunkBase, max(max(lobeA, lobeB), max(lobeC, lobeD)));
      }

      // Break smooth perimeter and punch subtle interior sky pinholes so crowns read as leafy foliage
      float silhouetteVal = shapeMask + (foliageNoise - 0.48) * 0.72;
      float pinholeSkip = (!isTrunk && vCard > 0.26 && nHi < 0.24 && nMid < 0.46 && shapeMask < 0.55) ? 1.0 : 0.0;
      float farVegFade = 1.0 - smoothstep(uSilhouetteEndMeters - 84.0, uSilhouetteEndMeters - 16.0, vHorizDist);
      float vegIgn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      if (silhouetteVal < 0.08 || pinholeSkip > 0.5 || vegEdgeFade * farVegFade < vegIgn * 0.96) {
        discard;
      }

      if (isTrunk) {
        customSampledDiffuseColor = vec4(0.46, 0.36, 0.26, 1.0);
      } else {
        float baseAo = mix(0.78, 1.08, smoothstep(0.08, 0.90, vCard));
        float leafShade = 0.88 + 0.22 * foliageNoise;
        float centerDapple = 0.92 + 0.12 * (1.0 - dx);
        float shadeCard = clamp(baseAo * leafShade * centerDapple, 0.68, 1.16);
        customSampledDiffuseColor = vec4(shadeCard * 0.98, shadeCard * 1.02, shadeCard * 0.95, 1.0);
      }
    } else if (vTileIdx < -1.5) {
      // Far Horizon Silhouette / Macro-LOD Chunk (LOD 8 / 16 / 32 / 64):
      // Smooth painterly multi-octave fBm meadow grain matching GRASS_TOP feel without grid seams
      float nFine = fogMcNoise(vAtmosphericWorldPos.xz * 0.14);
      float nMid = fogMcNoise(vAtmosphericWorldPos.xz * 0.036 + vec2(31.4, 17.8));
      float nBroad = fogMcNoise(vAtmosphericWorldPos.xz * 0.0085 - vec2(12.3, 45.6));
      float smoothRelief = nFine * 0.30 + nMid * 0.40 + nBroad * 0.30;
      float distAtten = 1.0 - smoothstep(uChunkLoadLimitMeters, uSilhouetteEndMeters, vHorizDist) * 0.58;
      float reliefMod = 1.0 + (smoothRelief - 0.5) * 0.16 * distAtten;
      customSampledDiffuseColor = vec4(reliefMod, reliefMod, reliefMod, 1.0);
    } else {
      vec2 atlasUv = vMapUv;
      float frondTipBoost = 1.0;
      if (vTileIdx >= 0.0) {
        vec2 rawUv = vTiledUv;
        float fx = fract(rawUv.x);
        if (fx == 0.0 && rawUv.x > 0.0) fx = 1.0;
        float localX = clamp(fx, 0.0078125, 0.9921875);

        float fy = fract(rawUv.y);
        if (fy == 0.0 && rawUv.y > 0.0) fy = 1.0;
        float localY = clamp(1.0 - fy, 0.0078125, 0.9921875);

        float safeTileIdx = floor(vTileIdx + 0.1);
        float col = mod(safeTileIdx, 32.0);
        float row = floor(safeTileIdx / 32.0);
        if (safeTileIdx >= 600.0 && safeTileIdx <= 640.0) {
          // Dedicated 3D Procedural Flora & Botanical Ground Cover:
          // Sample the high-resolution 64x64 botanical texture atlas on Tile 610!
          atlasUv.x = (col + localX) / 32.0;
          atlasUv.y = (row + localY) / 32.0;
          vec4 floraTex = texture2D( map, atlasUv );
          if (floraTex.a < 0.35) {
            discard;
          }
          float microAo = 0.94 + 0.06 * smoothstep(0.0, 0.45, localY);
          float curveHighlight = 0.99 + 0.04 * sin(localX * 3.14159265);
          float botanicalGlow = 1.0 + smoothstep(0.20, 0.85, 1.0 - abs(vWorldNormal.y)) * 0.09;
          vec3 floraRgb = floraTex.rgb;
          float floraLuma = dot(floraRgb, vec3(0.299, 0.587, 0.114));
          floraRgb += (floraRgb * 0.35 + vec3(0.045, 0.055, 0.038)) * smoothstep(0.22, 0.02, floraLuma);
          customSampledDiffuseColor = vec4(floraRgb * microAo * curveHighlight * botanicalGlow, floraTex.a);
        } else if (safeTileIdx < 108.5 || (safeTileIdx > 109.5 && safeTileIdx < 500.5) || safeTileIdx > 544.5) {
          atlasUv.x = (col + localX) / 32.0;
          atlasUv.y = (row + localY) / 32.0;
          customSampledDiffuseColor = texture2D( map, atlasUv );
          if (abs(safeTileIdx - 42.0) < 0.5 || abs(safeTileIdx - 43.0) < 0.5) {
            float gLumaTex = dot(customSampledDiffuseColor.rgb, vec3(0.299, 0.587, 0.114));
            customSampledDiffuseColor.rgb += (customSampledDiffuseColor.rgb * 0.35 + vec3(0.040, 0.062, 0.030)) * smoothstep(0.22, 0.02, gLumaTex);
          }
        } else if (abs(safeTileIdx - 109.0) < 0.5) {
          // Obsidiana Infernal: intense dark midnight-blue (almost black) volcanic glass with a very weak, subtle violet reflection and glass-pane (vidraça) specular highlight
          atlasUv.x = (col + localX) / 32.0;
          atlasUv.y = (row + localY) / 32.0;
          customSampledDiffuseColor = texture2D( map, atlasUv );
          customSampledDiffuseColor.rgb *= 0.82;
          vec3 viewDirObs = normalize(uCameraWorldPos - vAtmosphericWorldPos + vec3(0.0, 0.001, 0.0));
          float violetMask = clamp((customSampledDiffuseColor.r - customSampledDiffuseColor.g * 0.65) * 9.0, 0.0, 1.0);
          vec3 microNormObs = vWorldNormal + vec3((customSampledDiffuseColor.r - 0.02) * 0.28, (customSampledDiffuseColor.b - 0.06) * 0.16, (customSampledDiffuseColor.b - 0.06) * 0.26);
          float ndotVObs = clamp(abs(dot(microNormObs, viewDirObs)), 0.0, 1.0);
          float oneMinusNdotVObs = 1.0 - ndotVObs;
          float fresnelObs = oneMinusNdotVObs * oneMinusNdotVObs * mix(0.85, 1.35, oneMinusNdotVObs);
          vec3 halfObs1 = normalize(vec3(0.36, 0.86, 0.36) + viewDirObs);
          float ndhO1 = clamp(dot(microNormObs, halfObs1), 0.0, 1.0);
          float ndhO1_4 = (ndhO1 * ndhO1) * (ndhO1 * ndhO1);
          float ndhO1_16 = ndhO1_4 * ndhO1_4;
          float specBroadObs = ndhO1_16 * ndhO1_4; // ^20
          float specGlassPaneObs = (ndhO1_16 * ndhO1_16) * (ndhO1_16 * ndhO1_16) * ndhO1_16; // ^80 sharp windowpane reflection
          float ndotV_4 = (ndotVObs * ndotVObs) * (ndotVObs * ndotVObs);
          float specCamSheen = (ndotV_4 * ndotV_4) * (ndotV_4 * ndotV_4); // ^16 dynamic camera-tracking glass reflection
          vec3 faintVioletGleam = vec3(0.13, 0.045, 0.24);
          customSampledDiffuseColor.rgb = mix(customSampledDiffuseColor.rgb, faintVioletGleam, clamp(fresnelObs * 0.11 + violetMask * 0.05, 0.0, 0.14));
          customSampledDiffuseColor.rgb += vec3(0.16, 0.06, 0.29) * (specBroadObs * 0.16 + specCamSheen * (0.05 + 0.07 * violetMask))
                                   + vec3(0.36, 0.42, 0.62) * (specGlassPaneObs * 0.48);
          customSampledDiffuseColor.a = 1.0;
        } else if (abs(safeTileIdx - 543.0) < 0.5) {
          vec3 smokeMeta = vec3(0.5);
          #ifdef USE_COLOR
            smokeMeta = vColor.rgb;
          #endif
          customSampledDiffuseColor = evaluateProceduralVolcanoSmokeTexel(vec2(localX, localY), vAtmosphericWorldPos, uTime, smokeMeta, uCameraWorldPos, vHorizDist);
        } else if (abs(safeTileIdx - 542.0) < 0.5) {
          // Thick Volcanic Lava Fragments: uses the exact same texture as the Lava block (tile 501),
          // shoots in a diagonal jet, lands on the volcano rim, stays hot, cools slowly to black, and vanishes!
          float fragU = clamp(localX, 0.0, 1.0);
          float heatProgress = clamp(rawUv.y, 0.0, 1.0);
          if (heatProgress >= 0.985) {
            discard;
          }
          float lavaCol = mod(501.0, 32.0);
          float lavaRow = floor(501.0 / 32.0);
          float eTime = uTime * 0.24;

          vec2 fragBaseUv = vec2(fragU, fract(vAtmosphericWorldPos.x * 0.37 + vAtmosphericWorldPos.z * 0.41 + vAtmosphericWorldPos.y * 0.29));
          vec2 eFlow1 = fragBaseUv + vec2(sin(fragBaseUv.y * 6.283 + eTime) * 0.05, cos(fragBaseUv.x * 6.283 - eTime) * 0.05);
          vec2 eFlow2 = fragBaseUv * 1.18 + vec2(0.37, 0.61) - vec2(eTime * 0.12, -eTime * 0.10);

          vec2 eUv1 = clamp(fract(eFlow1), 0.0078125, 0.9921875);
          vec2 eUv2 = clamp(fract(eFlow2), 0.0078125, 0.9921875);

          vec4 eSample1 = texture2D(map, vec2((lavaCol + eUv1.x) / 32.0, (lavaRow + eUv1.y) / 32.0));
          vec4 eSample2 = texture2D(map, vec2((lavaCol + eUv2.x) / 32.0, (lavaRow + eUv2.y) / 32.0));
          customSampledDiffuseColor = mix(eSample1, eSample2, 0.36);

          float crustNoise = fogMcNoise(vAtmosphericWorldPos.xz * 1.8 + vec2(vAtmosphericWorldPos.y * 1.3, 7.1));
          // Stays hot during flight (0..0.12) and for several seconds on the rim (0.12..0.46), then cools slowly (0.46..0.84)
          float coolProgress = clamp(heatProgress + (crustNoise - 0.5) * 0.14, 0.0, 1.0);

          // Vanish (sumindo) at the end of the slow cooling phase on the volcano border (heatProgress > 0.78)
          if (heatProgress > 0.76) {
            float vanishFrac = (heatProgress - 0.76) / 0.225;
            if (vanishFrac + (1.0 - crustNoise) * 0.42 > 0.95) {
              discard;
            }
          }

          // Slow cooling on the rim: hot Lava (501) -> glowing crimson ember -> dark cooled black volcanic slag
          float crimsonMask = smoothstep(0.38, 0.62, coolProgress);
          float blackCrustMask = smoothstep(0.58, 0.84, coolProgress);
          vec3 hotLavaRgb = customSampledDiffuseColor.rgb * 1.15;
          vec3 coolingRedRgb = mix(hotLavaRgb, vec3(0.32, 0.045, 0.01), crimsonMask);
          vec3 blackSlagRgb = vec3(0.018, 0.018, 0.022);
          customSampledDiffuseColor.rgb = mix(coolingRedRgb, blackSlagRgb, blackCrustMask);
        } else if (abs(safeTileIdx - 501.0) < 0.5) {
          // Realistic viscous molten lava animation (world-space continuous convection currents + thermal wave distortion)
          float lTime = uTime * 0.34;
          vec2 wLavaCoord = abs(vWorldNormal.y) > 0.5
            ? vAtmosphericWorldPos.xz
            : vec2(vAtmosphericWorldPos.x + vAtmosphericWorldPos.z, -vAtmosphericWorldPos.y + uTime * 0.42);
          vec2 flowUv1 = wLavaCoord + vec2(lTime * 0.16, lTime * 0.10);
          flowUv1.x += sin( wLavaCoord.y * 6.283185 + lTime * 1.45 ) * 0.065
                     + cos( wLavaCoord.x * 3.141593 - lTime * 1.05 ) * 0.042;
          flowUv1.y += cos( wLavaCoord.x * 6.283185 + lTime * 1.25 ) * 0.065
                     - sin( wLavaCoord.y * 3.141593 + lTime * 0.90 ) * 0.042;

          vec2 flowUv2 = wLavaCoord - vec2(lTime * 0.09, -lTime * 0.13) + vec2(0.41, 0.63);
          flowUv2.x += cos( wLavaCoord.y * 6.283185 - lTime * 1.15 ) * 0.052;
          flowUv2.y += sin( wLavaCoord.x * 6.283185 + lTime * 1.35 ) * 0.052;

          vec2 tileUv1 = clamp(fract(flowUv1), 0.0078125, 0.9921875);
          vec2 tileUv2 = clamp(fract(flowUv2), 0.0078125, 0.9921875);

          vec4 lavaSample1 = texture2D(map, vec2((col + tileUv1.x) / 32.0, (row + tileUv1.y) / 32.0));
          vec4 lavaSample2 = texture2D(map, vec2((col + tileUv2.x) / 32.0, (row + tileUv2.y) / 32.0));

          float convMix = 0.5 + 0.5 * sin((vAtmosphericWorldPos.x - vAtmosphericWorldPos.z) * 0.55 + lTime * 1.2);
          customSampledDiffuseColor = mix(lavaSample1, lavaSample2, 0.36 * convMix);

          // Subtle incandescent pulse on bright magma fissures and cooling darkening on crust islands
          float lavaLuma = dot(customSampledDiffuseColor.rgb, vec3(0.35, 0.55, 0.10));
          float pulseWave = 0.5 + 0.5 * sin(lTime * 2.6 + (vAtmosphericWorldPos.x + vAtmosphericWorldPos.z) * 0.45);
          float hotCoreMask = smoothstep(0.38, 0.76, lavaLuma);
          customSampledDiffuseColor.rgb *= mix(0.92, 1.06 + 0.16 * pulseWave, hotCoreMask);
        } else if (abs(safeTileIdx - 510.0) < 0.5) {
          // Unstable boiling Sulfur Liquid animation with churning currents & bursting bubbles (bolhas estourando)
          float sTime = uTime * 0.62;
          vec2 wSulfurCoord = abs(vWorldNormal.y) > 0.5
            ? vAtmosphericWorldPos.xz
            : vec2(vAtmosphericWorldPos.x + vAtmosphericWorldPos.z, -vAtmosphericWorldPos.y + uTime * 0.68);

          // Dual unstable counter-swirling viscous sulfur streams
          vec2 sFlow1 = wSulfurCoord + vec2(sTime * 0.22, -sTime * 0.17);
          sFlow1.x += sin(wSulfurCoord.y * 4.5 + sTime * 2.4) * 0.085
                    + cos(wSulfurCoord.x * 3.2 - sTime * 1.9) * 0.055;
          sFlow1.y += cos(wSulfurCoord.x * 4.5 + sTime * 2.1) * 0.085
                    - sin(wSulfurCoord.y * 3.2 + sTime * 1.7) * 0.055;

          vec2 sFlow2 = wSulfurCoord * 1.18 - vec2(sTime * 0.19, sTime * 0.24) + vec2(0.37, 0.71);
          sFlow2.x += cos(wSulfurCoord.y * 5.2 - sTime * 2.8) * 0.072;
          sFlow2.y += sin(wSulfurCoord.x * 5.2 + sTime * 2.5) * 0.072;

          // Dynamic multi-scale swelling & bursting bubbles on the liquid surface
          float bubbleDomeMask = 0.0;
          float bubbleBurstRing = 0.0;
          float bubbleHollowDark = 0.0;
          vec2 bubbleDisplace = vec2(0.0);

          if (abs(vWorldNormal.y) > 0.5 && vHorizDist < 88.0) {
            for (int bLayer = 0; bLayer < 2; bLayer++) {
              float gridScale = bLayer == 0 ? 1.55 : 2.45;
              vec2 bGridPos = wSulfurCoord * gridScale + float(bLayer) * vec2(13.7, 29.3);
              vec2 bCell = floor(bGridPos);
              vec2 bLocal = fract(bGridPos) - 0.5;

              float hSeed1 = hashFog21(bCell + float(bLayer) * 19.0);
              float hSeed2 = hashFog21(bCell + vec2(7.3, 11.9) + float(bLayer) * 31.0);
              vec2 bCenter = (vec2(hSeed1, hSeed2) - 0.5) * 0.36;
              vec2 dVec = bLocal - bCenter;
              float dist = length(dVec);

              float speed = 0.72 + hSeed1 * 0.65;
              float cycle = fract(uTime * speed + hSeed2 * 6.28318);
              float maxRad = 0.24 + 0.11 * hSeed2;

              if (cycle < 0.58) {
                // Stage 1: Bubble swelling & wobbling unstably before bursting
                float growT = cycle / 0.58;
                float curRad = maxRad * pow(growT, 0.65);
                if (dist < curRad && curRad > 0.01) {
                  float normD = dist / curRad;
                  float dome = sqrt(max(0.0, 1.0 - normD * normD));
                  bubbleDomeMask = max(bubbleDomeMask, dome * (0.55 + 0.45 * growT));
                  bubbleDisplace += (dVec / (curRad + 0.01)) * dome * 0.09;
                  if (normD > 0.76) {
                    bubbleHollowDark = max(bubbleHollowDark, (normD - 0.76) * 2.5);
                  }
                }
              } else if (cycle < 0.90) {
                // Stage 2: Bubble bursting (bolha estourando) -> expanding broken foam ring + dark cavity
                float popT = (cycle - 0.58) / 0.32;
                float burstRad = maxRad * (1.0 + popT * 0.75);
                float ringWidth = 0.048 * (1.0 - popT * 0.45);
                float ringDist = abs(dist - burstRad);
                if (ringDist < ringWidth) {
                  float ang = atan(dVec.y, dVec.x);
                  float dropletBreakup = 0.55 + 0.45 * sin(ang * 7.0 + hSeed1 * 18.0 + popT * 6.0);
                  float ringStrength = (1.0 - ringDist / ringWidth) * (1.0 - popT) * dropletBreakup;
                  bubbleBurstRing = max(bubbleBurstRing, ringStrength);
                }
                if (dist < burstRad * 0.75) {
                  bubbleHollowDark = max(bubbleHollowDark, (1.0 - dist / (burstRad * 0.75)) * (1.0 - popT) * 0.55);
                }
              }
            }
          }

          vec2 sUv1 = clamp(fract(sFlow1 + bubbleDisplace), 0.0078125, 0.9921875);
          vec2 sUv2 = clamp(fract(sFlow2 - bubbleDisplace * 0.7), 0.0078125, 0.9921875);

          vec4 sulfSample1 = texture2D(map, vec2((col + sUv1.x) / 32.0, (row + sUv1.y) / 32.0));
          vec4 sulfSample2 = texture2D(map, vec2((col + sUv2.x) / 32.0, (row + sUv2.y) / 32.0));

          float unstableMix = 0.5 + 0.5 * sin((wSulfurCoord.x - wSulfurCoord.y) * 1.4 + sTime * 2.2);
          customSampledDiffuseColor = mix(sulfSample1, sulfSample2, 0.44 * unstableMix);

          // Apply swelling bubble dome highlight, dark viscous meniscus, and bright bursting foam ring
          customSampledDiffuseColor.rgb *= (1.0 - bubbleHollowDark * 0.28);
          customSampledDiffuseColor.rgb = mix(customSampledDiffuseColor.rgb, vec3(0.92, 0.80, 0.28), bubbleDomeMask * 0.48);
          customSampledDiffuseColor.rgb = mix(customSampledDiffuseColor.rgb, vec3(0.98, 0.91, 0.48), clamp(bubbleBurstRing * 1.15, 0.0, 0.88));

          // Unstable chemical pulse
          float chemPulse = 0.5 + 0.5 * sin(uTime * 3.8 + wSulfurCoord.x * 1.9 + wSulfurCoord.y * 2.1);
          customSampledDiffuseColor.rgb *= 0.96 + 0.10 * chemPulse;
        } else if (abs(safeTileIdx - 544.0) < 0.5) {
          // Completely static, dense, opaque crimson Blood fluid that reflects light (fast single-pass polynomial Fresnel & dual-specular)
          atlasUv.x = (col + localX) / 32.0;
          atlasUv.y = (row + localY) / 32.0;
          customSampledDiffuseColor = texture2D( map, atlasUv );
          vec3 viewDirB = normalize(uCameraWorldPos - vAtmosphericWorldPos + vec3(0.0, 0.001, 0.0));
          float texLumaB = dot(customSampledDiffuseColor.rgb, vec3(0.55, 0.30, 0.15)) - 0.18;
          vec3 microNormB = normalize(vWorldNormal + vec3(texLumaB * 0.24, 0.0, texLumaB * 0.20));
          float oneMinusNdotV = 1.0 - clamp(abs(dot(microNormB, viewDirB)), 0.0, 1.0);
          float fresnelB = oneMinusNdotV * oneMinusNdotV * mix(1.0, oneMinusNdotV, 0.3);
          vec3 halfB1 = normalize(vec3(0.3806, 0.8614, 0.3305) + viewDirB);
          vec3 halfB2 = normalize(vec3(-0.4611, 0.7993, -0.4304) + viewDirB);
          float ndh1 = max(0.0, dot(microNormB, halfB1));
          float ndh1_2 = ndh1 * ndh1;
          float ndh1_4 = ndh1_2 * ndh1_2;
          float ndh1_8 = ndh1_4 * ndh1_4;
          float ndh1_16 = ndh1_8 * ndh1_8;
          float specBroadB = ndh1_16 * ndh1_4 * ndh1_2; // ^22
          float specSharpB = (ndh1_16 * ndh1_16) * (ndh1_16 * ndh1_16) * ndh1_16 * ndh1_4; // ^84
          float ndh2 = max(0.0, dot(microNormB, halfB2));
          float ndh2_2 = ndh2 * ndh2;
          float ndh2_4 = ndh2_2 * ndh2_2;
          float ndh2_8 = ndh2_4 * ndh2_4;
          float specRimB = ndh2_8 * ndh2_8 * ndh2_8 * ndh2_4; // ^28
          customSampledDiffuseColor.rgb = mix(customSampledDiffuseColor.rgb, vec3(0.78, 0.14, 0.16), fresnelB * 0.52);
          customSampledDiffuseColor.rgb += vec3(1.00, 0.50, 0.48) * (specBroadB * 0.46 + specRimB * 0.26)
                                   + vec3(1.00, 0.88, 0.86) * (specSharpB * 0.72);
          customSampledDiffuseColor.a = 1.0;
        } else if (abs(safeTileIdx - 515.0) < 0.5) {
          vec3 fireMeta = vec3(1.0);
          #ifdef USE_COLOR
            fireMeta = vColor.rgb;
          #endif
          customSampledDiffuseColor = evaluateProceduralFireTexel(vec2(localX, localY), vAtmosphericWorldPos, uTime, fireMeta, uCameraWorldPos);
        } else {
          atlasUv.x = (col + localX) / 32.0;
          atlasUv.y = (row + localY) / 32.0;
          customSampledDiffuseColor = texture2D( map, atlasUv );
        }
      } else {
        customSampledDiffuseColor = texture2D( map, atlasUv );
      }
      customSampledDiffuseColor.rgb *= frondTipBoost;
    }
  #elif defined(USE_WATER_SHADER)
    float wTime = uTime * 0.42;
    vec2 wCoord = abs(vWorldNormal.y) > 0.5
      ? vAtmosphericWorldPos.xz * 0.22
      : vec2((vAtmosphericWorldPos.x + vAtmosphericWorldPos.z) * 0.22, -vAtmosphericWorldPos.y * 0.46 + uTime * 0.85);
    vec2 wUv1 = fract(wCoord + vec2(wTime * 0.12, wTime * 0.08) + vec2(
      sin(wCoord.y * 6.283185 + wTime * 1.65) * 0.032,
      cos(wCoord.x * 6.283185 - wTime * 1.45) * 0.032
    ));
    vec2 wUv2 = fract(wCoord * 1.38 - vec2(wTime * 0.10, -wTime * 0.12) + vec2(0.37, 0.61) + vec2(
      cos(wCoord.x * 5.2 + wTime * 1.3) * 0.022,
      sin(wCoord.y * 5.2 - wTime * 1.5) * 0.022
    ));
    vec4 wSample1 = texture2D(map, wUv1);
    vec4 wSample2 = texture2D(map, wUv2);
    customSampledDiffuseColor = evaluateEnhancedWaterSurface(
      vAtmosphericWorldPos,
      vWorldNormal,
      uCameraWorldPos,
      wSample1,
      wSample2,
      uTime,
      vHorizDist
    );
  #else
    vec2 torchTileCoord = floor(vMapUv * 32.0);
    float torchTileIdx = torchTileCoord.y * 32.0 + torchTileCoord.x;
    vec2 torchLocalUv = fract(vMapUv * 32.0);

    if (abs(torchTileIdx - 515.0) < 0.5) {
      vec3 torchFireMeta = vec3(1.0);
      #ifdef USE_COLOR
        torchFireMeta = vColor.rgb;
      #endif
      customSampledDiffuseColor = evaluateProceduralFireTexel(torchLocalUv, vAtmosphericWorldPos, uTime, torchFireMeta, uCameraWorldPos);
    } else {
      customSampledDiffuseColor = texture2D( map, vMapUv );
      if (abs(torchTileIdx - 109.0) < 0.5) {
        customSampledDiffuseColor.rgb *= 0.82;
        vec3 viewDirObsH = normalize(uCameraWorldPos - vAtmosphericWorldPos + vec3(0.0, 0.001, 0.0));
        float violetMaskH = clamp((customSampledDiffuseColor.r - customSampledDiffuseColor.g * 0.65) * 9.0, 0.0, 1.0);
        float oneMinusNdotVH = 1.0 - clamp(abs(dot(normalize(vWorldNormal), viewDirObsH)), 0.0, 1.0);
        float fresnelObsH = oneMinusNdotVH * oneMinusNdotVH;
        customSampledDiffuseColor.rgb = mix(customSampledDiffuseColor.rgb, vec3(0.13, 0.045, 0.24), fresnelObsH * 0.11 + violetMaskH * 0.05);
        customSampledDiffuseColor.rgb += vec3(0.28, 0.32, 0.52) * (fresnelObsH * 0.14);
      }
    }
  #endif
  #ifdef DECODE_VIDEO_TEXTURE
    customSampledDiffuseColor = sRGBTransferEOTF( customSampledDiffuseColor );
  #endif

  #ifndef USE_WATER_SHADER
  if (customSampledDiffuseColor.a < 0.45) {
    discard;
  }
  #endif

  float luma = dot(customSampledDiffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  bool isInfernoMapFrag = vAtmosphericWorldPos.y < -357.5;
  float satBoost = isInfernoMapFrag ? 0.94 : 1.0;
  customSampledDiffuseColor.rgb = mix(vec3(luma), customSampledDiffuseColor.rgb, satBoost);
  #ifdef USE_GREEDY_ATLAS
  if (!isInfernoMapFrag && vTileIdx >= 0.0 && vTileIdx < 500.0) {
    // Gently soften high-frequency voxel contrast approaching the horizon boundary so LOD 4 -> LOD 8 transitions invisibly
    float lodSeamBlend = smoothstep(uChunkLoadLimitMeters * 0.42, uChunkLoadLimitMeters * 1.02, vHorizDist) * 0.38;
    if (lodSeamBlend > 0.005) {
      float macroSoft = 0.95 + 0.10 * fogMcNoise(vAtmosphericWorldPos.xz * 0.045);
      vec3 softTone = mix(vec3(luma), customSampledDiffuseColor.rgb, 0.84) * macroSoft;
      customSampledDiffuseColor.rgb = mix(customSampledDiffuseColor.rgb, softTone, lodSeamBlend);
    }
  }
  #endif
  if (isInfernoMapFrag) {
    // Slightly toned-down gamma lift so the Inferno has a moodier base and lava light emission stands out clearly
    customSampledDiffuseColor.rgb = pow(max(customSampledDiffuseColor.rgb, vec3(0.002)), vec3(0.89)) * 0.97 + vec3(0.009, 0.008, 0.008);
  }
  diffuseColor *= customSampledDiffuseColor;
#endif
      `
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
  bool skipVertexColorMeta = false;
  #ifdef USE_GREEDY_ATLAS
    float cfSafeTile = floor(vTileIdx + 0.1);
    if (abs(cfSafeTile - 515.0) < 0.5 || abs(cfSafeTile - 542.0) < 0.5 || abs(cfSafeTile - 543.0) < 0.5) {
      skipVertexColorMeta = true;
    }
  #elif defined(USE_MAP) && !defined(USE_WATER_SHADER) && !defined(USE_CRYSTAL_SHADER)
    vec2 cfTileCoord = floor(vMapUv * 32.0);
    float cfTileIdx = cfTileCoord.y * 32.0 + cfTileCoord.x;
    if (abs(cfTileIdx - 515.0) < 0.5) {
      skipVertexColorMeta = true;
    }
  #endif
  if (!skipVertexColorMeta) {
    diffuseColor *= vColor;
  }
#endif
      `
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
#include <opaque_fragment>
// ============================================================================
// REAL-TIME SHADER PIPELINE (Linear-HDR Pre-Tonemap Shading & Grading)
// ============================================================================
{
  bool isInfernoPost = vAtmosphericWorldPos.y < -357.5;
  bool isFireFragPost = false;
  bool isCoalFragPost = false;
  bool isQuartzFragPost = false;
  bool isSulfurFragPost = false;
  bool isVolcanicLiquidLavaPost = false;
  bool isVolcanoSmokePost = false;
  bool isBloodFragPost = false;
  bool isNaturalObsidianPost = false;
  bool isExplosiveHellstonePost = false;
  #ifdef USE_MAP
    #ifdef USE_GREEDY_ATLAS
      float postSafeTile = floor(vTileIdx + 0.1);
      if (postSafeTile >= 509.5 && postSafeTile <= 515.5) {
        isFireFragPost = abs(postSafeTile - 515.0) < 0.5;
        isQuartzFragPost = abs(postSafeTile - 514.0) < 0.5;
        isSulfurFragPost = abs(postSafeTile - 510.0) < 0.5;
      } else if (abs(postSafeTile - 109.0) < 0.5) {
        isNaturalObsidianPost = true;
      } else if (abs(postSafeTile - 522.0) < 0.5 || (postSafeTile >= 550.5 && postSafeTile <= 558.5)) {
        isExplosiveHellstonePost = true;
      } else if (abs(postSafeTile - 542.0) < 0.5) {
        isVolcanicLiquidLavaPost = true;
      } else if (abs(postSafeTile - 543.0) < 0.5) {
        isVolcanoSmokePost = true;
      } else if (abs(postSafeTile - 544.0) < 0.5) {
        isBloodFragPost = true;
      }
    #elif !defined(USE_WATER_SHADER) && !defined(USE_CRYSTAL_SHADER)
      vec2 postTileCoord = floor(vMapUv * 32.0);
      float postTileIdx = postTileCoord.y * 32.0 + postTileCoord.x;
      isFireFragPost = abs(postTileIdx - 515.0) < 0.5;
      isCoalFragPost = abs(postTileIdx - 7.0) < 0.5;
      isQuartzFragPost = abs(postTileIdx - 514.0) < 0.5;
      isSulfurFragPost = abs(postTileIdx - 510.0) < 0.5;
      isBloodFragPost = abs(postTileIdx - 544.0) < 0.5;
      isNaturalObsidianPost = abs(postTileIdx - 109.0) < 0.5;
      isExplosiveHellstonePost = abs(postTileIdx - 522.0) < 0.5 || (postTileIdx >= 550.5 && postTileIdx <= 558.5);
    #endif
  #endif
  // 1. Lighting Intensity, Shadow Depth Contrast & Cloud-in-front-of-Sun Terrain Shadow
  float fragLuma = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float shadowMod = 1.0;
  if (abs(uShadowIntensity - 1.0) > 0.005) {
    float shadowMask = clamp(fragLuma * 2.8, 0.0, 1.0);
    if (uShadowIntensity > 1.0) {
      float depth = clamp(uShadowIntensity - 1.0, 0.0, 1.0);
      shadowMod = mix(1.0, mix(0.85, 1.04, shadowMask), depth);
    } else {
      float lift = clamp(1.0 - uShadowIntensity, 0.0, 1.0);
      shadowMod = mix(1.0, mix(1.16, 1.0, shadowMask), lift);
    }
  }
  float cloudSunMod = isInfernoPost ? 0.94 : (1.0 - uCloudSunShadow * 0.14);
  gl_FragColor.rgb *= uLightingIntensity * shadowMod * cloudSunMod;
  #ifdef USE_MAP
  if (isFireFragPost) {
    // Self-luminous blazing fire (never darkened by shadows or night, with extra HDR core radiance)
    float fireCoreLuma = dot(customSampledDiffuseColor.rgb, vec3(0.30, 0.59, 0.11));
    float coreHdrBoost = 1.08 + 0.24 * smoothstep(0.58, 0.95, fireCoreLuma);
    gl_FragColor.rgb = customSampledDiffuseColor.rgb * coreHdrBoost;
  } else if (isCoalFragPost) {
    // Glowing hot charcoal ember head inside the torch flame
    float coalPulse = 0.85 + 0.15 * sin(uTime * 5.5 + vAtmosphericWorldPos.x * 2.1 + vAtmosphericWorldPos.z * 2.7);
    gl_FragColor.rgb = max(gl_FragColor.rgb, diffuseColor.rgb * coalPulse);
  } else if (isQuartzFragPost) {
    // Quartzo Cristalizado: completamente branco com um degradê 3D bem leve reluzindo os tons dos cristais, preservando também a luz colorida emitida pelos cristais próximos
    float qWave1 = 0.5 + 0.5 * sin(vAtmosphericWorldPos.x * 0.18 + vAtmosphericWorldPos.z * 0.14 + vAtmosphericWorldPos.y * 0.15);
    float qWave2 = 0.5 + 0.5 * cos(vAtmosphericWorldPos.x * 0.13 - vAtmosphericWorldPos.z * 0.19 + vAtmosphericWorldPos.y * 0.11);
    vec3 qCrystalA = mix(vec3(0.68, 0.95, 1.00), vec3(1.00, 0.74, 0.92), qWave1);
    vec3 qCrystalB = mix(vec3(0.84, 0.72, 1.00), vec3(0.72, 1.00, 0.88), qWave2);
    vec3 qCrystalHue = mix(qCrystalA, qCrystalB, 0.5);
    vec3 qPureWhite = mix(vec3(0.99, 0.995, 1.00), qCrystalHue, 0.11);
    float qDirFace = vWorldNormal.y > 0.5 ? 0.94 : (vWorldNormal.y < -0.5 ? 0.76 : 0.86);
    vec3 qLitWhite = qPureWhite * diffuseColor.rgb * qDirFace;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, qLitWhite, 0.78);
  } else if (isSulfurFragPost) {
    // Unstable Sulfur Liquid: warm chemical radiance in the Inferno so boiling lakes & bubbles stand out clearly
    gl_FragColor.rgb = max(gl_FragColor.rgb, customSampledDiffuseColor.rgb * 0.88);
  } else if (isBloodFragPost) {
    // Preserve glossy wet blood reflection and specular highlights computed in map_fragment without duplicate pow/normalize passes
    gl_FragColor.rgb = max(gl_FragColor.rgb, customSampledDiffuseColor.rgb * 0.95);
  } else if (isNaturalObsidianPost) {
    // Keep Obsidiana Infernal very dark (intense dark midnight-blue almost black) while preserving its subtle violet reflection and glass-pane highlight
    gl_FragColor.rgb = mix(gl_FragColor.rgb * 0.62, customSampledDiffuseColor.rgb, 0.58);
  } else if (isExplosiveHellstonePost) {
    // Keep exposed lava fissures incandescent while surrounding hellstone rock matches normal terrain shading
    if (customSampledDiffuseColor.r > customSampledDiffuseColor.b * 2.05 && customSampledDiffuseColor.r > 0.42) {
      float crackPulse = 0.92 + 0.14 * sin(uTime * 3.4 + vAtmosphericWorldPos.x * 1.7 + vAtmosphericWorldPos.z * 1.9);
      gl_FragColor.rgb = max(gl_FragColor.rgb, customSampledDiffuseColor.rgb * crackPulse);
    }
  } else if (isVolcanicLiquidLavaPost) {
    // Thick lava fragments stay hot on the volcano rim, then cool slowly to black before disappearing
    float postProgress = 0.0;
    #ifdef USE_GREEDY_ATLAS
      postProgress = clamp(vTiledUv.y, 0.0, 1.0);
    #endif
    float hotWeight = 1.0 - smoothstep(0.42, 0.80, postProgress);
    vec3 pitchBlack = vec3(0.018, 0.018, 0.022);
    gl_FragColor.rgb = mix(pitchBlack, max(gl_FragColor.rgb, customSampledDiffuseColor.rgb * 1.15), hotWeight);
  } else if (isVolcanoSmokePost) {
    // Preserve fumarole smoke & geyser steam radiance and warm crater under-lighting without directional shadow crushing
    gl_FragColor.rgb = customSampledDiffuseColor.rgb;
  }
  #if defined(USE_COLOR) && !defined(USE_INSTANCING)
  if (!isFireFragPost && !isVolcanicLiquidLavaPost && !isVolcanoSmokePost) {
    // Self-luminous warm radiance on terrain faces lit by nearby Fire or Torch blocks (where vertex color R exceeds B and > 1.0)
    float warmFireLightExcess = max(0.0, vColor.r - max(0.96, vColor.b * 1.10));
    if (warmFireLightExcess > 0.01) {
      float fireGlowStrength = clamp(warmFireLightExcess * 0.92, 0.0, 1.45);
      float fireFlicker = 0.92 + 0.08 * sin(uTime * 10.5 + vAtmosphericWorldPos.x * 1.3 + vAtmosphericWorldPos.z * 1.7);
      vec3 fireLitSurface = customSampledDiffuseColor.rgb * vec3(1.12, 0.72, 0.34) * (fireGlowStrength * fireFlicker);
      gl_FragColor.rgb = max(gl_FragColor.rgb, gl_FragColor.rgb * 0.55 + fireLitSurface * 0.88);
    }
  }
  #endif
  #if !defined(USE_WATER_SHADER)
  if (!isInfernoPost && !isFireFragPost && !isCoalFragPost && !isQuartzFragPost && !isSulfurFragPost && !isBloodFragPost && !isNaturalObsidianPost && !isExplosiveHellstonePost && !isVolcanicLiquidLavaPost && !isVolcanoSmokePost) {
    float pbrTileVal = -1.0;
    #ifdef USE_GREEDY_ATLAS
      pbrTileVal = floor(vTileIdx + 0.1);
    #endif
    gl_FragColor.rgb = applyTerrainSurfacePBRAndGI(
      gl_FragColor.rgb,
      customSampledDiffuseColor.rgb,
      vAtmosphericWorldPos,
      vWorldNormal,
      uCameraWorldPos,
      pbrTileVal,
      uCloudSunShadow
    );
    // Ambient sky-fill / backlit translucency lift so thin vertical flora stems & grass quads never crush to black away from sun
    if ((pbrTileVal >= 599.5 && pbrTileVal <= 640.5) || (pbrTileVal >= 41.5 && pbrTileVal <= 49.5)) {
      float dayFloraLift = smoothstep(-0.08, 0.28, uFog3DSunDir.y) * uLightingIntensity;
      vec3 sunlitFloraFloor = diffuseColor.rgb * (0.62 * dayFloraLift);
      gl_FragColor.rgb = max(gl_FragColor.rgb, sunlitFloraFloor);
    }
  }
  #endif
  #endif
  #ifdef USE_CRYSTAL_SHADER
  {
    // Self-luminous translucent Abyssal Crystal: single pastel/slightly-neon color with smooth 3D gradient
    vec3 viewDirC = normalize(uCameraWorldPos - vAtmosphericWorldPos + vec3(0.0, 0.001, 0.0));
    float fresnelC = pow(1.0 - clamp(abs(dot(normalize(vWorldNormal), viewDirC)), 0.0, 1.0), 2.1);
    float gradWave3D = 0.5 + 0.5 * sin(vAtmosphericWorldPos.y * 0.22 + (vAtmosphericWorldPos.x + vAtmosphericWorldPos.z) * 0.08);
    vec3 baseCrystalCol = diffuseColor.rgb;
    vec3 gradCrystalCol = mix(baseCrystalCol * 0.88, mix(baseCrystalCol * 1.12, vec3(1.0), 0.15), gradWave3D);
    gl_FragColor.rgb = mix(gradCrystalCol, mix(gradCrystalCol * 1.20, vec3(1.0), 0.22), fresnelC * 0.38);
    gl_FragColor.a = clamp(0.60 + fresnelC * 0.22, 0.54, 0.84);
  }
  #endif
  if (isInfernoPost) {
    // Subtle dark shadow floor so crevices are never pure black while keeping a moody contrast for lava glow
    gl_FragColor.rgb = max(gl_FragColor.rgb, vec3(0.030, 0.023, 0.025));

    // Ultra-lightweight per-pixel Lava Light Emission with 3D Block & Normal Occlusion (144-block reach)
    float infDisplayY = vAtmosphericWorldPos.y + 357.0;
    float skDx = vAtmosphericWorldPos.x;
    float skDz = vAtmosphericWorldPos.z + 42.0;
    float dyLake = infDisplayY - (-458.0);
    float dyOcean = infDisplayY - (-500.0);
    bool inLakeBox = abs(skDx) <= 280.0 && abs(skDz - 1.0) <= 216.0 && dyLake >= -4.0 && dyLake <= 144.0;
    bool inOceanRange = dyOcean >= -1.0 && dyOcean <= 144.0;

    if (inLakeBox || inOceanRange) {
      vec3 wNorm = normalize(vWorldNormal);
      float lakeRadiance = 0.0;
      if (inLakeBox) {
        vec2 lakeDelta = vec2(skDx, skDz - 1.0);
        float lakeEllip = length(lakeDelta / vec2(114.0, 88.0));
        if (lakeEllip <= 2.45) {
          float outRimDist = max(0.0, (lakeEllip - 0.98) * 100.0);
          float vDistLake = max(0.0, dyLake);
          float dist3DLake = sqrt(outRimDist * outRimDist + vDistLake * vDistLake);
          if (dist3DLake <= 144.0) {
            float nearLake = exp(-dist3DLake * 0.052) * 0.44;
            float midLake  = exp(-dist3DLake * 0.0135) * 0.64 * smoothstep(144.0, 48.0, dist3DLake);
            float farTail  = 0.26 * smoothstep(144.0, 0.0, dist3DLake);
            float rawLakeRad = clamp(nearLake + midLake + farTail, 0.0, 1.0) * smoothstep(144.0, 112.0, dist3DLake);

            // 1. Directional Normal Occlusion (prevents light from passing through the back/bottom of solid blocks)
            vec2 radialOut = length(lakeDelta) > 0.001 ? normalize(lakeDelta) : vec2(0.0, 1.0);
            vec2 horizToLava = lakeEllip <= 0.96 ? radialOut : -radialOut;
            float horizDot = dot(wNorm.xz, horizToLava);
            float sideFacing = lakeEllip <= 0.96
              ? smoothstep(-0.35, 0.45, horizDot)
              : smoothstep(-0.15, 0.55, horizDot);

            float normalOcclusion = 1.0;
            if (wNorm.y > 0.5) {
              normalOcclusion = smoothstep(3.2, 0.2, vDistLake);
            } else if (wNorm.y < -0.5) {
              normalOcclusion = 1.18;
            } else {
              normalOcclusion = sideFacing;
            }

            // 2. Solid Structure & Cavity Occlusion
            vec3 innerSkullNorm = vec3(skDx / 34.0, (dyLake - 42.0) / 35.0, (skDz + 8.0) / 35.0);
            float innerHallOccl = skDz <= 16.0 ? smoothstep(0.84, 1.04, length(innerSkullNorm)) : 1.0;

            float inMouthTunnel = (abs(skDx) <= 16.5 && dyLake >= 1.0 && dyLake <= 32.0 && skDz >= 2.0 && skDz <= 36.5)
              ? smoothstep(28.0, 36.5, skDz)
              : 1.0;

            float inDeepCavities = (abs(skDx) <= 34.0 && dyLake >= 33.0 && dyLake <= 71.0 && skDz >= 8.0 && skDz <= 32.0)
              ? smoothstep(21.0, 31.5, skDz)
              : 1.0;

            float onBridgeWalkway = (abs(skDx) <= 12.5 && skDz >= 35.0 && skDz <= 98.0 && dyLake >= 1.5 && dyLake <= 12.0 && wNorm.y > -0.1)
              ? 0.0
              : 1.0;

            lakeRadiance = rawLakeRad * normalOcclusion * innerHallOccl * inMouthTunnel * inDeepCavities * onBridgeWalkway;
          }
        }
      }

      float oceanRadiance = 0.0;
      if (inOceanRange) {
        float vDistOcean = max(0.0, dyOcean);
        float nearOcean = exp(-vDistOcean * 0.055) * 0.46;
        float farOcean  = exp(-vDistOcean * 0.014) * 0.62;
        float oceanNormalOccl = wNorm.y > 0.5
          ? smoothstep(2.5, 0.0, vDistOcean)
          : (wNorm.y < -0.5 ? 1.18 : 0.78);
        oceanRadiance = clamp(nearOcean + farOcean, 0.0, 1.0) * smoothstep(144.0, 0.0, vDistOcean) * oceanNormalOccl;
      }

      float baseLavaRad = max(lakeRadiance, oceanRadiance);
      if (baseLavaRad > 0.002 && fragLuma < 0.86) {
        float pulseWave =
          sin(vAtmosphericWorldPos.x * 0.22 + uTime * 2.15) *
          cos(vAtmosphericWorldPos.z * 0.22 - uTime * 1.75);
        float thermalFlicker = 0.90 + 0.10 * pulseWave;
        float attenSelf = clamp(1.0 - fragLuma * 0.92, 0.30, 1.0);
        vec3 lavaLightColor = mix(vec3(0.94, 0.35, 0.08), vec3(1.0, 0.56, 0.18), baseLavaRad);
        gl_FragColor.rgb += lavaLightColor * (baseLavaRad * 0.36 * thermalFlicker * attenSelf) * (0.52 + 0.68 * diffuseColor.rgb);
      }
    }
  }

  // 2-6. Direct forward grading & bloom in Linear-HDR space (both Overworld & Inferno)
  if (abs(uColorWarmth) > 0.005) {
    gl_FragColor.rgb *= vec3(1.0 + uColorWarmth * 0.07, 1.0 + uColorWarmth * 0.02, 1.0 - uColorWarmth * 0.08);
  }
  if (uBloomIntensity > 0.01) {
    float hi = max(0.0, fragLuma - 0.52);
    gl_FragColor.rgb += gl_FragColor.rgb * (hi * uBloomIntensity * 0.55);
  }

  // 4. Hue-Preserving Luminance Cel-Shading & Retro Quantization
  if (uCelShading > 0.5) {
    float cLuma = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    if (cLuma > 0.0005) {
      float pLuma = pow(cLuma, 0.4545);
      float qPLuma = floor(pLuma * 5.0 + 0.5) / 5.0;
      float qLuma = pow(max(qPLuma, 0.0), 2.2);
      float targetLuma = max(qLuma, cLuma * 0.55);
      gl_FragColor.rgb *= clamp(targetLuma / cLuma, 0.45, 1.8);
    }
  }
  if (uRetroDither > 0.5) {
    float rLuma = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    if (rLuma > 0.0005) {
      float pRLuma = pow(rLuma, 0.4545);
      float qPRLuma = floor(pRLuma * 12.0 + 0.5) / 12.0;
      float qRLuma = pow(max(qPRLuma, 0.0), 2.2);
      gl_FragColor.rgb *= clamp(qRLuma / rLuma, 0.6, 1.5);
    }
  }

  if (abs(uSaturation - 1.0) > 0.005 || abs(uVibrance - 1.0) > 0.005) {
    float lumaPost = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    float maxC = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));
    float minC = min(gl_FragColor.r, min(gl_FragColor.g, gl_FragColor.b));
    float curSat = maxC - minC;
    float vibFactor = 1.0 + (uVibrance - 1.0) * (1.0 - clamp(curSat * 1.5, 0.0, 1.0));
    gl_FragColor.rgb = mix(vec3(lumaPost), gl_FragColor.rgb, clamp(uSaturation * vibFactor, 0.75, 1.26));
  }

  if (abs(uContrast - 1.0) > 0.005 || abs(uBrightness) > 0.002) {
    // Hue-preserving luminance contrast curve (never subtracts low G/B channels to 0 in shadows)
    float gLuma = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    if (gLuma > 0.0005) {
      float contrastExp = clamp(uContrast, 0.85, 1.18);
      float targetGLuma = pow(gLuma, contrastExp);
      gl_FragColor.rgb *= clamp(targetGLuma / gLuma, 0.78, 1.30);
    }
    gl_FragColor.rgb *= max(0.35, 1.0 + clamp(uBrightness, -0.45, 0.55) * 1.05);
    gl_FragColor.rgb = max(vec3(0.0), gl_FragColor.rgb);
  }
}
      `
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <fog_fragment>',
      `
// Real 3D Volumetric Cloud Occlusion when camera or terrain is near/above cloud deck
if (max(uCameraWorldPos.y, vAtmosphericWorldPos.y) >= 220.0) {
  float cloudExtinction = evaluateCloudOcclusionAlongRay(uCameraWorldPos, vAtmosphericWorldPos);
  if (cloudExtinction > 0.0) {
    vec3 cloudTone = mix(vec3(0.95, 0.97, 1.0), uBiomeFogColor, 0.35);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, cloudTone, cloudExtinction);
  }
}
vec4 stormVolFog = evaluateStormVolumetricFog(
  vAtmosphericWorldPos,
  gl_FragColor.rgb,
  uBiomeFogNear,
  uBiomeFogFar,
  uBiomeHazeIntensity
);
gl_FragColor.rgb = mix(gl_FragColor.rgb, stormVolFog.rgb, stormVolFog.a);
      `
    );
  };
}
