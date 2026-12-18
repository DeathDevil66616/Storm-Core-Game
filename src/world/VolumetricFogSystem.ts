import * as THREE from 'three';

/**
 * Authoritative 3D Volumetric Fog Uniforms, Adaptive Render-Distance Bounds,
 * & Shared GLSL Evaluators.
 * Synchronized once per frame by VolumetricFog.tsx from BiomeFogSystem,
 * WeatherSystem, Sun/Moon directions, Render Distance, and user Atmosphere Settings.
 * Shared by reference across Terrain Chunks, Water, Torches, Crystals,
 * Environment Instanced Foliage/Props, and ProceduralSkyDome so every
 * layer dissolves seamlessly into tangible 3D volumetric fog.
 */

export interface VolumetricFogUniforms {
  uFog3DEnabled: { value: number };
  uFog3DDensity: { value: number };
  uFog3DHeightBase: { value: number };
  uFog3DFalloff: { value: number };
  uFog3DSunScattering: { value: number };
  uFog3DGroundMist: { value: number };
  uFog3DTime: { value: number };
  uFog3DWindOffset: { value: THREE.Vector2 };
  uFog3DSunDir: { value: THREE.Vector3 };
  uFog3DSunColor: { value: THREE.Color };
  uFog3DBaseColor: { value: THREE.Color };
  uFog3DInScatterColor: { value: THREE.Color };
  /** x = volumetricExtinction, y = anisotropyG, z = valleyMistBoost, w = underwaterOrSubFactor */
  uFog3DParams: { value: THREE.Vector4 };
  /** x = horizonFogStartMeters, y = chunkLoadLimitMeters, z = silhouetteEndMeters (circularRenderRadius), w = isInferno */
  uFog3DHorizonBounds: { value: THREE.Vector4 };
  uFog3DCameraPos: { value: THREE.Vector3 };
  /** x = mistFloorY, y = mistCeilingY, z = mistAnchorY, w = mistThickness */
  uFog3DMistAnchor: { value: THREE.Vector4 };
}

export interface AdaptiveFogHorizonBounds {
  circularRenderRadius: number;
  horizonStartMeters: number;
  chunkLoadLimitMeters: number;
  silhouetteEndMeters: number;
  adaptiveExtinction: number;
}

export function normalizeFog3DDensity(rawDensity: number): number {
  if (!Number.isFinite(rawDensity) || rawDensity <= 0) return 1.0;
  // Migrate legacy 0.005..0.060 values (0.018 default) onto [0.2..2.5] scale
  const migrated = rawDensity < 0.1 ? rawDensity / 0.018 : rawDensity;
  return THREE.MathUtils.clamp(migrated, 0.2, 2.5);
}

export function computeAdaptiveFogHorizonBounds(params: {
  renderDistance: number;
  lodDistanceFactor: number;
  isInferno: boolean;
  chunkSize: number;
  fogDensity?: number;
  fogIntensity?: number;
  horizonDistance?: number;
}): AdaptiveFogHorizonBounds {
  const rd = Math.max(2, Math.min(32, params.renderDistance || 8));
  const farSilhouetteRings =
    params.isInferno || params.lodDistanceFactor <= 0 ? 0 : rd >= 5 ? 2 : 1;
  const requestedHorizon =
    !params.isInferno &&
    params.lodDistanceFactor > 0 &&
    typeof params.horizonDistance === 'number' &&
    Number.isFinite(params.horizonDistance)
      ? Math.max(rd + farSilhouetteRings, Math.min(80, params.horizonDistance))
      : rd + farSilhouetteRings;
  const totalHorizonDist = requestedHorizon;

  const inscribedChunks =
    totalHorizonDist <= 2
      ? Math.max(0.95, totalHorizonDist - 1.0)
      : totalHorizonDist < 5
      ? totalHorizonDist - 1.25
      : totalHorizonDist - 1.35;

  const circularRenderRadius = Math.max(
    params.chunkSize * 0.95,
    inscribedChunks * params.chunkSize
  );

  const normDensity = normalizeFog3DDensity(params.fogDensity ?? 1.0);
  const intensityScale = 0.72 + 0.28 * THREE.MathUtils.clamp(params.fogIntensity ?? 0.8, 0.0, 1.0);
  const densityPull = THREE.MathUtils.clamp(1.0 / (0.62 + 0.38 * normDensity * intensityScale), 0.58, 1.24);

  const horizonStartMeters = THREE.MathUtils.clamp(
    circularRenderRadius * 0.34 * densityPull,
    18.0,
    Math.max(24.0, circularRenderRadius - Math.min(84.0, circularRenderRadius * 0.38))
  );
  const chunkLoadLimitMeters = Math.max(
    horizonStartMeters + 16.0,
    circularRenderRadius - Math.max(16.0, circularRenderRadius * 0.065)
  );
  const silhouetteEndMeters = circularRenderRadius;

  // Optical extinction inversely proportional to render radius so fog adapts to any horizon distance
  const adaptiveExtinction = THREE.MathUtils.clamp(
    1.85 / Math.max(96.0, circularRenderRadius),
    0.00055,
    0.0135
  );

  return {
    circularRenderRadius,
    horizonStartMeters,
    chunkLoadLimitMeters,
    silhouetteEndMeters,
    adaptiveExtinction,
  };
}

export const VOLUMETRIC_FOG_3D_PARS_GLSL = /* glsl */ `
uniform float uFog3DEnabled;
uniform float uFog3DDensity;
uniform float uFog3DHeightBase;
uniform float uFog3DFalloff;
uniform float uFog3DSunScattering;
uniform float uFog3DGroundMist;
uniform float uFog3DTime;
uniform vec2 uFog3DWindOffset;
uniform vec3 uFog3DSunDir;
uniform vec3 uFog3DSunColor;
uniform vec3 uFog3DBaseColor;
uniform vec3 uFog3DInScatterColor;
uniform vec4 uFog3DParams;
uniform vec4 uFog3DHorizonBounds;
uniform vec3 uFog3DCameraPos;
uniform vec4 uFog3DMistAnchor;
`;

export const VOLUMETRIC_FOG_3D_FUNCTIONS_GLSL = /* glsl */ `
float vf3dHash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vf3dHash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float vf3dNoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);

  float n000 = vf3dHash31(i);
  float n100 = vf3dHash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = vf3dHash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = vf3dHash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = vf3dHash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = vf3dHash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = vf3dHash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = vf3dHash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);
  float nxy0 = mix(nx00, nx10, u.y);
  float nxy1 = mix(nx01, nx11, u.y);
  return mix(nxy0, nxy1, u.z);
}

float vf3dIGN(vec2 fragCoord) {
  return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
}

/**
 * Evaluates true 3D volumetric mist density at world coordinate p,
 * anchored around terrain elevation [uFog3DMistAnchor] and ramping smoothly
 * toward the circular chunk rendering edge.
 */
vec2 vf3dSampleVolumeDensity3D(vec3 p, float floorY, float ceilingY, float anchorY, float falloff, float groundMist, float valleyBoost) {
  if (p.y < floorY || p.y > ceilingY) {
    return vec2(0.0, 0.0);
  }
  float bottomFade = smoothstep(floorY, floorY + 7.0, p.y);
  float topFade = smoothstep(ceilingY, ceilingY - 12.0, p.y);
  float dh = max(0.0, p.y - anchorY);
  float altDensity = exp(-dh * falloff * 1.15);

  float valleyPool = 0.0;
  if (groundMist > 0.5) {
    float lowMask = smoothstep(anchorY + 11.0, anchorY - 9.0, p.y);
    valleyPool = lowMask * valleyBoost * 0.36;
  }

  vec3 flow1 = p * vec3(0.022, 0.050, 0.022) + vec3(uFog3DWindOffset.x * 1.4, uFog3DTime * 0.005, uFog3DWindOffset.y * 1.4);
  vec3 flow2 = p * vec3(0.052, 0.095, 0.052) - vec3(uFog3DWindOffset.y * 1.8, -uFog3DTime * 0.009, uFog3DWindOffset.x * 1.5);
  float nMacro = vf3dNoise3(flow1);
  float nDetail = vf3dNoise3(flow2);
  float billow = smoothstep(0.24, 0.84, nMacro * 0.65 + nDetail * 0.35);

  float mistMod = mix(0.22, 1.45, billow);
  float density = bottomFade * topFade * (altDensity * 0.78 + valleyPool) * mistMod;
  return vec2(density, billow);
}

float vf3dHenyeyGreenstein(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(0.08, 1.0 + g2 - 2.0 * g * cosTheta);
  return (1.0 - g2) / (4.0 * 3.14159265 * pow(denom, 1.5));
}

/**
 * Evaluates complementary terrain/water/foliage 3D Volumetric Fog along [cameraPos -> worldPos]
 * in Linear-HDR space before tonemapping:
 * - Light near-surface wisp continuity when terrain occludes outer mist shells
 * - Smooth progressive density boost near the circular chunk render perimeter (0.48*R -> 0.99*R)
 * - Strictly excludes sky dome / horizon wall staining
 */
vec4 evaluateStormVolumetricFog(
  vec3 worldPos,
  vec3 baseFogColor,
  float linearFogNear,
  float linearFogFar,
  float biomeHazeIntensity
) {
  float subFade = 1.0 - clamp(uFog3DParams.w, 0.0, 1.0);
  if (subFade <= 0.005) {
    return vec4(baseFogColor, 0.0);
  }

  vec3 toWorld = worldPos - uFog3DCameraPos;
  float segLen = length(toWorld);
  if (segLen < 1.2) {
    return vec4(baseFogColor, 0.0);
  }

  vec3 rayDir = toWorld / segLen;
  float R = max(32.0, uFog3DHorizonBounds.z);
  float horizDist = length(worldPos.xz - uFog3DCameraPos.xz);

  // Guaranteed aerial distance fog for ALL distant LODs (even when volumetric 3D fog toggle is off or flying high above mist ceiling)
  float fog3DOn = step(0.5, uFog3DEnabled);
  float effectiveDensity = mix(0.68, max(0.35, uFog3DDensity), fog3DOn);
  float biomePull = clamp(0.68 + 0.45 * biomeHazeIntensity, 0.65, 1.35);

  // Smooth progressive onset starting across mid-distance chunks (~0.20*R) and dissolving cleanly into the sky horizon
  float nearAeStart = min(max(22.0, linearFogNear * 0.80), R * 0.20);
  float farAeEnd = max(nearAeStart + 32.0, min(linearFogFar > 1.0 ? linearFogFar * 1.15 : R, R * 0.94));
  float aerialRamp = smoothstep(nearAeStart, farAeEnd, horizDist);
  float rimProgress = smoothstep(R * 0.40, R * 0.94, horizDist);
  float edgeRamp = smoothstep(R * 0.24, R * 0.90, horizDist);
  float edgeBoost = mix(0.20, 1.0, edgeRamp);
  float nearSurfaceWeight = smoothstep(1.4, 9.0, segLen);
  float rdScale = 115.0 / max(48.0, R);

  float floorY = uFog3DMistAnchor.x;
  float ceilingY = uFog3DMistAnchor.y;
  float anchorY = uFog3DMistAnchor.z;
  float maxEvalDist = min(segLen, R);

  // Continuous altitude-proof aerial perspective optical depth reaching near-opaque atmospheric blend before R * 0.94
  float aerialDepth = (pow(aerialRamp, 1.30) * 1.05 + rimProgress * rimProgress * 3.8) * effectiveDensity * biomePull;

  // Early vertical envelope reject for low-altitude 3D ground mist layer
  float yMin = min(uFog3DCameraPos.y, worldPos.y);
  float yMax = max(uFog3DCameraPos.y, worldPos.y);
  float opticalDepth = 0.0;
  float billow = 0.52;

  if (fog3DOn > 0.5 && uFog3DDensity > 0.001 && yMax >= floorY && yMin <= ceilingY) {
    // Lightweight 2-point analytical vertical density integration (zero 3D lattice hashes per pixel)
    vec3 pA = uFog3DCameraPos + rayDir * (0.36 * maxEvalDist);
    vec3 pB = uFog3DCameraPos + rayDir * (0.76 * maxEvalDist);

    float bFadeA = smoothstep(floorY, floorY + 7.0, pA.y);
    float tFadeA = smoothstep(ceilingY, ceilingY - 12.0, pA.y);
    float altA = exp(-max(0.0, pA.y - anchorY) * uFog3DFalloff * 1.15);
    float poolA = uFog3DGroundMist > 0.5 ? smoothstep(anchorY + 11.0, anchorY - 9.0, pA.y) * uFog3DParams.z * 0.36 : 0.0;
    float envA = step(floorY, pA.y) * step(pA.y, ceilingY) * bFadeA * tFadeA * (altA * 0.78 + poolA);

    float bFadeB = smoothstep(floorY, floorY + 7.0, pB.y);
    float tFadeB = smoothstep(ceilingY, ceilingY - 12.0, pB.y);
    float altB = exp(-max(0.0, pB.y - anchorY) * uFog3DFalloff * 1.15);
    float poolB = uFog3DGroundMist > 0.5 ? smoothstep(anchorY + 11.0, anchorY - 9.0, pB.y) * uFog3DParams.z * 0.36 : 0.0;
    float envB = step(floorY, pB.y) * step(pB.y, ceilingY) * bFadeB * tFadeB * (altB * 0.78 + poolB);

    vec2 drift = pB.xz * 0.024 + uFog3DWindOffset * 1.4;
    float w1 = sin(drift.x * 1.7 + cos(drift.y * 1.3 + uFog3DTime * 0.08));
    float w2 = cos(drift.y * 2.1 - sin(drift.x * 1.5 - uFog3DTime * 0.06));
    billow = clamp(0.50 + 0.28 * w1 + 0.22 * w2, 0.0, 1.0);
    float mistMod = mix(0.28, 1.38, billow);

    float sEdgeA = mix(0.18, 1.35, smoothstep(R * 0.32, R * 0.88, 0.36 * horizDist));
    float sEdgeB = mix(0.18, 1.35, smoothstep(R * 0.32, R * 0.88, 0.76 * horizDist));
    float avgSigma = (envA * sEdgeA * 0.45 + envB * sEdgeB * 0.55) * mistMod * uFog3DDensity * 0.0085 * rdScale;
    opticalDepth = avgSigma * maxEvalDist;
  }

  float valleyGroundWeight = uFog3DGroundMist > 0.5
    ? smoothstep(anchorY + 24.0, anchorY - 10.0, worldPos.y) * smoothstep(20.0, 110.0, horizDist)
    : 0.0;
  float totalDepth = opticalDepth * edgeBoost * nearSurfaceWeight
                   + aerialDepth * nearSurfaceWeight
                   + valleyGroundWeight * 0.30 * effectiveDensity;
  float maxAlpha = mix(0.92, 1.0, rimProgress);
  float fogAlpha = clamp((1.0 - exp(-totalDepth)) * subFade, 0.0, maxAlpha);
  if (fogAlpha <= 0.002) {
    return vec4(baseFogColor, 0.0);
  }

  vec3 rawMist = mix(uFog3DBaseColor, uFog3DInScatterColor, 0.20 + 0.30 * billow);
  float mistLuma = dot(rawMist, vec3(0.2126, 0.7152, 0.0722));
  // Cool azure atmospheric haze in mid-ground valleys, blending seamlessly into sky horizon color at far rim
  vec3 neutralGreyMist = vec3(mistLuma * 0.88, mistLuma * 0.96, mistLuma * 1.08);
  float greyMistBlend = clamp(0.24 + valleyGroundWeight * 0.32, 0.0, 0.62) * (1.0 - smoothstep(0.32, 0.88, rimProgress)) * (uFog3DGroundMist > 0.5 ? 1.0 : 0.55);
  vec3 mistColor = mix(rawMist, neutralGreyMist, greyMistBlend);

  if (uFog3DSunScattering > 0.5) {
    float cosTheta = dot(rayDir, uFog3DSunDir);
    float hg = vf3dHenyeyGreenstein(cosTheta, clamp(uFog3DParams.y, 0.25, 0.80));
    float scatterW = clamp(hg * 0.42, 0.0, 0.58);
    mistColor += uFog3DSunColor * scatterW * (0.24 + 0.36 * billow) * (1.0 - greyMistBlend * 0.35);
  }

  mistColor = mix(mistColor, uFog3DBaseColor, smoothstep(0.35, 0.92, rimProgress));

  return vec4(mistColor, fogAlpha);
}

vec4 evaluateSkyVolumetricFog(vec3 rayDir, vec3 baseFogColor) {
  return vec4(baseFogColor, 0.0);
}
`;

const _scratchSunDir = new THREE.Vector3();
const _scratchSunColor = new THREE.Color();
const _noonScatterTint = new THREE.Color('#fff4d6');
const _sunsetScatterTint = new THREE.Color('#ff9a4c');
const _nightScatterTint = new THREE.Color('#1d2c4d');

export class VolumetricFogSystem {
  private static instance: VolumetricFogSystem | null = null;

  private readonly uniforms: VolumetricFogUniforms = {
    uFog3DEnabled: { value: 0.0 },
    uFog3DDensity: { value: 1.0 },
    uFog3DHeightBase: { value: 64.0 },
    uFog3DFalloff: { value: 0.028 },
    uFog3DSunScattering: { value: 1.0 },
    uFog3DGroundMist: { value: 1.0 },
    uFog3DTime: { value: 0.0 },
    uFog3DWindOffset: { value: new THREE.Vector2(0, 0) },
    uFog3DSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.2) },
    uFog3DSunColor: { value: new THREE.Color('#fff4d8') },
    uFog3DBaseColor: { value: new THREE.Color('#8fcaff') },
    uFog3DInScatterColor: { value: new THREE.Color('#fff4d6') },
    uFog3DParams: { value: new THREE.Vector4(0.0036, 0.68, 1.25, 0.0) },
    uFog3DHorizonBounds: { value: new THREE.Vector4(58.0, 126.0, 138.0, 0.0) },
    uFog3DCameraPos: { value: new THREE.Vector3() },
    uFog3DMistAnchor: { value: new THREE.Vector4(-12.0, 38.0, 10.0, 28.0) },
  };

  public static getInstance(): VolumetricFogSystem {
    if (!this.instance) {
      this.instance = new VolumetricFogSystem();
    }
    return this.instance;
  }

  public getUniforms(): VolumetricFogUniforms {
    return this.uniforms;
  }

  public update(params: {
    enabled: boolean;
    density: number;
    heightBase: number;
    falloff: number;
    sunScattering: boolean;
    groundMist: boolean;
    elapsedTime: number;
    cameraPosition: THREE.Vector3;
    sunPosition: THREE.Vector3;
    baseFogColor: THREE.Color;
    inScatterColor: THREE.Color;
    volumetricExtinction: number;
    anisotropyG: number;
    valleyMistBoost: number;
    subOrUnderwaterFactor: number;
    horizonStartMeters: number;
    chunkLoadLimitMeters: number;
    silhouetteEndMeters: number;
    isInferno: boolean;
    fogIntensity: number;
    anchorWorldY?: number;
  }): void {
    const u = this.uniforms;
    u.uFog3DEnabled.value = params.enabled ? 1.0 : 0.0;
    u.uFog3DDensity.value = params.enabled ? normalizeFog3DDensity(params.density) : 0.0;
    u.uFog3DHeightBase.value = params.heightBase;
    u.uFog3DFalloff.value = params.falloff;
    u.uFog3DSunScattering.value = params.sunScattering ? 1.0 : 0.0;
    u.uFog3DGroundMist.value = params.groundMist ? 1.0 : 0.0;
    u.uFog3DTime.value = params.elapsedTime;
    u.uFog3DWindOffset.value.set(params.elapsedTime * 0.022, params.elapsedTime * 0.014);

    _scratchSunDir.copy(params.sunPosition);
    if (_scratchSunDir.lengthSq() > 0.0001) {
      _scratchSunDir.normalize();
    } else {
      _scratchSunDir.set(0.3, 0.85, 0.2).normalize();
    }
    u.uFog3DSunDir.value.copy(_scratchSunDir);

    const sunElev = _scratchSunDir.y;
    const dayWeight = THREE.MathUtils.clamp((sunElev + 0.14) / 0.45, 0, 1);
    const sunsetWeight = Math.pow(
      THREE.MathUtils.clamp((0.30 - Math.abs(sunElev)) / 0.30, 0, 1) *
        THREE.MathUtils.clamp((sunElev + 0.12) / 0.22, 0, 1),
      1.3
    );
    _scratchSunColor.copy(_noonScatterTint).lerp(_sunsetScatterTint, sunsetWeight);
    if (dayWeight < 0.2) {
      _scratchSunColor.lerp(_nightScatterTint, 1.0 - dayWeight / 0.2);
    }

    // Store Linear-HDR values directly to match Three.js fragment pipeline before tonemapping/colorspace conversion
    u.uFog3DSunColor.value.copy(_scratchSunColor);
    u.uFog3DBaseColor.value.copy(params.baseFogColor);
    u.uFog3DInScatterColor.value.copy(params.inScatterColor);

    u.uFog3DParams.value.set(
      params.volumetricExtinction,
      params.anisotropyG,
      params.valleyMistBoost,
      params.subOrUnderwaterFactor
    );
    u.uFog3DHorizonBounds.value.set(
      params.horizonStartMeters,
      params.chunkLoadLimitMeters,
      params.silhouetteEndMeters,
      params.isInferno ? 1.0 : 0.0
    );
    u.uFog3DCameraPos.value.copy(params.cameraPosition);

    const baseAnchor = params.anchorWorldY ?? (params.isInferno ? params.cameraPosition.y - 8.0 : 12.0);
    const uiLift = (params.heightBase - 64.0) * 0.55;
    const anchorY = baseAnchor + uiLift;
    const thickness = THREE.MathUtils.clamp(0.76 / Math.max(0.012, params.falloff), 16.0, 52.0);
    const floorY = anchorY - 22.0;
    const ceilingY = anchorY + thickness;
    u.uFog3DMistAnchor.value.set(floorY, ceilingY, anchorY, thickness);
  }
}
