import React, { useRef, useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useSettingsStore } from '../store/settingsStore';
import { DEVICE_PERF_PROFILE } from '../utils/deviceProfile';
import { WeatherSystem, WEATHER_WIND_DIR_X, WEATHER_WIND_DIR_Z } from '../world/WeatherSystem';
import { GlobalClimateManager } from '../world/climate/GlobalClimateManager';
import { BiomeFogSystem } from '../world/BiomeFogSystem';
import { acquireCloudNoise3D, getOrCreateCloudNoise3D, releaseCloudNoise3D } from '../utils/cloudNoise';
import { PerformanceProfiler } from '../utils/PerformanceProfiler';
import { AdaptivePerformanceManager } from '../utils/AdaptivePerformanceManager';

interface VolumetricCloudsProps {
  sunPosition: THREE.Vector3;
  moonPosition: THREE.Vector3;
  moonIlluminationRef?: React.MutableRefObject<number>;
  radius?: number;
}

// Scratch objects for zero heap allocations in useFrame
const _sunDir = new THREE.Vector3();
const _moonDir = new THREE.Vector3();
const _sunColor = new THREE.Color();
const _skyColor = new THREE.Color();
const _groundColor = new THREE.Color();
const _horizonSkyScratch = new THREE.Color();
const _twilightHorizonScratch = new THREE.Color();
const _nightHorizonScratch = new THREE.Color();
const _biomeDayScratch = new THREE.Color();
const _biomeSunsetScratch = new THREE.Color();
const _biomeNightScratch = new THREE.Color();
const _overcastHorizonScratch = new THREE.Color().setRGB(0.42, 0.49, 0.58, THREE.NoColorSpace);

const SUN_NOON_COLOR = new THREE.Color().setRGB(1.0, 0.99, 0.96, THREE.NoColorSpace);
const SUN_SUNSET_COLOR = new THREE.Color().setRGB(1.0, 0.65, 0.30, THREE.NoColorSpace);
const MOON_NIGHT_COLOR = new THREE.Color().setRGB(0.54, 0.72, 0.96, THREE.NoColorSpace);

const SKY_NOON_COLOR = new THREE.Color().setRGB(0.29, 0.58, 0.97, THREE.NoColorSpace);
const SKY_SUNSET_COLOR = new THREE.Color().setRGB(1.0, 0.53, 0.38, THREE.NoColorSpace);
const SKY_NIGHT_COLOR = new THREE.Color().setRGB(0.06, 0.11, 0.24, THREE.NoColorSpace);

const GROUND_NOON_COLOR = new THREE.Color().setRGB(0.43, 0.41, 0.35, THREE.NoColorSpace);
const GROUND_SUNSET_COLOR = new THREE.Color().setRGB(0.40, 0.26, 0.20, THREE.NoColorSpace);
const GROUND_NIGHT_COLOR = new THREE.Color().setRGB(0.035, 0.055, 0.11, THREE.NoColorSpace);

const SKY_DAY_HORIZON = new THREE.Color().setRGB(0.46, 0.78, 1.0, THREE.NoColorSpace);
const SKY_DAY_MIST_HORIZON = new THREE.Color().setRGB(0.50, 0.79, 1.0, THREE.NoColorSpace);
const SKY_SUNRISE_HORIZON = new THREE.Color().setRGB(1.0, 0.58, 0.28, THREE.NoColorSpace);
const SKY_SUNSET_HORIZON = new THREE.Color().setRGB(1.0, 0.44, 0.15, THREE.NoColorSpace);
const SKY_NIGHT_HORIZON = new THREE.Color().setRGB(0.032, 0.058, 0.138, THREE.NoColorSpace);

const skyboxCloudVertexShader = /* glsl */ `
precision highp float;

out vec3 vWorldPosition;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const skyboxCloudFragmentShader = /* glsl */ `
precision highp float;
precision highp sampler3D;

in vec3 vWorldPosition;
out vec4 fragColor;

uniform sampler3D uNoiseTexture3D;
uniform vec3 uCameraPosition;
uniform vec3 uSunDirection;
uniform vec3 uMoonDirection;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uHorizonColor;

uniform float uCloudBase;
uniform float uCloudThickness;
uniform float uCloudDensity;
uniform float uCoverageScale;
uniform float uTime;
uniform vec2 uWindOffset;
uniform vec2 uWindDir;

// Weather front uniforms (horizon-to-horizon storm emergence & transition)
uniform float uPrevCoverage;
uniform float uNextCoverage;
uniform float uPrevDarkness;
uniform float uNextDarkness;
uniform float uPrevDensity;
uniform float uNextDensity;
uniform float uPrevStorm;
uniform float uNextStorm;
uniform float uFrontOffset;
uniform float uIsTransitioning;

uniform float uLightningFlash;
uniform float uDayFactor;
uniform float uSunsetFactor;
uniform float uMoonIllumination;
uniform float uOrographicLift;
uniform float uHumidity;
uniform int uMaxRaySteps;

const float R_EARTH = 14000.0;
const float SEA_REF_Y = 64.0;
const float MAX_CLOUD_DIST = 4600.0;

// Numerically exact ray-sphere intersection (avoids catastrophic cancellation for large R_EARTH)
bool intersectSphere(vec3 roRel, vec3 rd, float R, out float tNear, out float tFar) {
  float b = dot(roRel, rd);
  float h = length(cross(roRel, rd));
  if (h >= R) {
    tNear = 0.0;
    tFar = -1.0;
    return false;
  }
  float halfChord = sqrt(max(0.0, (R - h) * (R + h)));
  tNear = -b - halfChord;
  tFar = -b + halfChord;
  return tFar > 0.0;
}

// Henyey-Greenstein anisotropic phase function
float henyeyGreenstein(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(0.01, 1.0 + g2 - 2.0 * g * cosTheta);
  return (1.0 - g2) / (4.0 * 3.14159265 * denom * sqrt(denom));
}

float dualLobePhase(float cosTheta) {
  float forward = henyeyGreenstein(cosTheta, 0.80);
  float backward = henyeyGreenstein(cosTheta, -0.22);
  return mix(backward, forward, 0.74);
}

// Evaluates local weather front interpolation at a skybox XZ coordinate
float evalLocalFrontBlend(vec2 worldXZ) {
  if (uIsTransitioning < 0.5) return 1.0;
  float proj = dot(worldXZ - uCameraPosition.xz, uWindDir);
  return 1.0 - smoothstep(uFrontOffset - 420.0, uFrontOffset + 420.0, proj);
}

// Physical vertical height profile (crisp condensation base + billowing cumulus towers)
float cloudHeightProfile(float h, float stormWeight) {
  float baseFade = smoothstep(0.0, mix(0.11, 0.05, stormWeight), h);
  float topThreshold = mix(0.60, 0.78, stormWeight);
  float topFade = 1.0 - smoothstep(topThreshold, 1.0, h);
  return baseFade * topFade;
}

// Samples pre-baked 3D seamless Worley-Perlin atlas with pre-defined symmetric skybox sectors
// (Zero expensive per-step procedural FBM/domain warping in fragment shader)
float sampleSphericalCloud(
  vec3 p,
  vec3 sphereCenter,
  float rBaseInner,
  float rBaseOuter,
  float lodLevel,
  out float outHNorm,
  out float outDarkness,
  out float outStorm
) {
  float frontBlend = evalLocalFrontBlend(p.xz);
  float localCov = mix(uPrevCoverage, uNextCoverage, frontBlend);
  float localDark = mix(uPrevDarkness, uNextDarkness, frontBlend);
  float localDens = mix(uPrevDensity, uNextDensity, frontBlend);
  float localStorm = mix(uPrevStorm, uNextStorm, frontBlend);

  outDarkness = localDark;
  outStorm = localStorm;

  float horizDist = length(p.xz - uCameraPosition.xz);
  // Rain-laden storm fronts emerge below terrain along the horizon and climb overhead
  float stormHorizonDip = localStorm * smoothstep(550.0, 2100.0, horizDist) * 120.0;
  float stormOverheadDrop = localStorm * 30.0;
  float rInner = rBaseInner - stormOverheadDrop - stormHorizonDip - uOrographicLift * 14.0;
  float rOuter = rBaseOuter + localStorm * 55.0 + uOrographicLift * 24.0;

  float rSample = length(p - sphereCenter);
  float h = (rSample - rInner) / max(1.0, rOuter - rInner);
  outHNorm = h;
  if (h <= 0.0 || h >= 1.0) return 0.0;

  float heightGrad = cloudHeightProfile(h, localStorm);
  if (heightGrad <= 0.002) return 0.0;

  // Pre-defined symmetric sector coordinate fold + rotated second lookup in pre-generated 3D atlas
  vec3 adv = p + vec3(uWindOffset.x, 0.0, uWindOffset.y);
  vec2 macroFold = abs(fract(adv.xz * 0.00018) - 0.5) * 2.0;
  vec2 smoothSym = macroFold * macroFold * (3.0 - 2.0 * macroFold);

  vec3 primaryUVW = vec3(
    adv.x * 0.00028 + smoothSym.x * 0.14,
    h * 0.35 + 0.15,
    adv.z * 0.00028 + smoothSym.y * 0.14
  );
  vec4 n1 = texture(uNoiseTexture3D, primaryUVW);
  float rawMacro = n1.r * 0.72 + n1.g * 0.28;

  // Secondary rotated atlas tap breaks any repetitive pattern while staying 100% precomputed
  vec2 rotXZ = vec2(
    adv.x * 0.80 - adv.z * 0.60,
    adv.x * 0.60 + adv.z * 0.80
  );
  vec3 secUVW = vec3(rotXZ.x * 0.00062, h * 0.52 + uTime * 0.0014, rotXZ.y * 0.00062);
  vec4 n2 = texture(uNoiseTexture3D, secUVW);
  float rawBillow = n2.r * 0.55 + n2.g * 0.45;

  // Expand the tight Worley bell curve [0.28..0.72] across [0..1] so distinct clouds
  // leave wide, clean open blue sky lanes between them all the way to the horizon
  float normMacro = smoothstep(0.32, 0.72, rawMacro);
  float normBillow = smoothstep(0.28, 0.72, rawBillow);
  float field = normMacro * 0.78 + normBillow * 0.22;

  float envBoost = uOrographicLift * 0.035 + (uHumidity - 0.5) * 0.03;
  float effCoverage = clamp(localCov * uCoverageScale + envBoost, 0.04, 0.98);
  float threshold = clamp(0.90 - pow(effCoverage, 1.75) * 0.85, 0.04, 0.94);

  float baseCloud = smoothstep(threshold, threshold + 0.18, field) * heightGrad;

  // Ultra-delicate sunlit cirrus streaks only high up on fair skies
  if (baseCloud <= 0.004) {
    if (h > 0.78 && effCoverage < 0.56) {
      float windProj = dot(adv.xz, uWindDir);
      float crossProj = dot(adv.xz, vec2(-uWindDir.y, uWindDir.x));
      vec3 cirrusUVW = vec3(windProj * 0.00022, h * 0.35, crossProj * 0.00068);
      vec4 cTex = texture(uNoiseTexture3D, cirrusUVW);
      float wisp = smoothstep(0.68, 0.94, cTex.b * 0.56 + cTex.a * 0.44);
      float cirrusMask = smoothstep(0.78, 0.90, h) * (1.0 - smoothstep(0.93, 1.0, h));
      return wisp * cirrusMask * 0.09 * uCloudDensity;
    }
    return 0.0;
  }

  float density = baseCloud;
  if (lodLevel < 1.25) {
    float worleyDetail = n2.b * 0.62 + n2.a * 0.38;
    float edgeMask = 1.0 - clamp(baseCloud * 1.12, 0.0, 0.82);
    float altErosion = mix(0.55, 1.05, smoothstep(0.15, 0.88, h));
    float erosion = (1.0 - worleyDetail) * edgeMask * altErosion * 0.46;
    density = clamp((density - erosion) / max(0.28, 1.0 - erosion * 0.60), 0.0, 1.0);
  }

  return density * localDens * uCloudDensity;
}

void main() {
  vec3 rayDir = normalize(vWorldPosition - uCameraPosition);
  // Early-out for downward terrain rays below any possible skybox horizon cloud curve
  if (rayDir.y < -0.24) {
    discard;
  }

  vec3 sphereCenter = vec3(uCameraPosition.x, SEA_REF_Y - R_EARTH, uCameraPosition.z);
  vec3 roRel = uCameraPosition - sphereCenter;

  float rBaseInner = R_EARTH + (uCloudBase - SEA_REF_Y);
  float rBaseOuter = rBaseInner + uCloudThickness;

  // Bounding shell expands downward when rain-laden storm fronts are active/approaching
  // so clouds visibly emerge from below terrain along the horizon
  float maxPossibleStorm = max(uPrevStorm, uNextStorm);
  float rBoundInner = rBaseInner - maxPossibleStorm * 155.0 - uOrographicLift * 14.0;
  float rBoundOuter = rBaseOuter + maxPossibleStorm * 55.0 + uOrographicLift * 24.0;

  float tOutNear, tOutFar;
  if (!intersectSphere(roRel, rayDir, rBoundOuter, tOutNear, tOutFar)) {
    discard;
  }

  float tInNear, tInFar;
  bool hitInner = intersectSphere(roRel, rayDir, rBoundInner, tInNear, tInFar);
  float rCam = length(roRel);

  float tEnter = 0.0;
  float tExit = 0.0;

  if (rCam < rBoundInner) {
    tEnter = max(0.0, tInFar);
    tExit = tOutFar;
  } else if (rCam <= rBoundOuter) {
    tEnter = 0.0;
    tExit = (hitInner && tInNear > 0.0) ? min(tOutFar, tInNear) : tOutFar;
  } else {
    tEnter = max(0.0, tOutNear);
    tExit = (hitInner && tInNear > 0.0) ? tInNear : tOutFar;
  }

  if (tEnter >= MAX_CLOUD_DIST || tExit <= tEnter) {
    discard;
  }
  tExit = min(tExit, MAX_CLOUD_DIST);

  // Smooth horizon attenuation so clouds remain crisp down to the mountain horizon and melt softly at extreme distance
  float horizonDistanceFade = 1.0 - smoothstep(2850.0, MAX_CLOUD_DIST, tEnter);
  if (horizonDistanceFade <= 0.002) {
    discard;
  }

  vec3 sunDir = normalize(uSunDirection);
  vec3 moonDir = normalize(uMoonDirection);

  float cosTheta = dot(rayDir, sunDir);
  float sunPhase = dualLobePhase(cosTheta);
  float cosThetaMoon = dot(rayDir, moonDir);
  float moonPhase = dualLobePhase(cosThetaMoon);

  int maxSteps = clamp(uMaxRaySteps, 10, 32);
  float marchLen = min(1350.0, tExit - tEnter);
  float baseStep = max(14.0, marchLen / float(maxSteps));

  vec3 accumColor = vec3(0.0);
  float transmittance = 1.0;
  float weightedDist = 0.0;
  float weightSum = 0.0;

  // Deterministic center-of-step start eliminates per-pixel stochastic speckle/grain
  float t = tEnter + baseStep * 0.5;
  int emptySteps = 0;

  for (int i = 0; i < 32; i++) {
    if (i >= maxSteps || t >= tExit || transmittance < 0.015) {
      break;
    }

    vec3 samplePos = uCameraPosition + rayDir * t;
    float distNorm = clamp(t / 2800.0, 0.0, 1.5);
    float hNorm, localDark, localStorm;
    float density = sampleSphericalCloud(
      samplePos,
      sphereCenter,
      rBaseInner,
      rBaseOuter,
      distNorm,
      hNorm,
      localDark,
      localStorm
    );

    if (density > 0.002) {
      emptySteps = 0;
      float stepLen = baseStep * (1.0 + distNorm * 0.35);

      // Fast 2-tap directional sun occlusion inside the cloud volume
      float lightDens = 0.0;
      float lh1, ld1, ls1, lh2, ld2, ls2;
      lightDens += sampleSphericalCloud(samplePos + sunDir * 24.0, sphereCenter, rBaseInner, rBaseOuter, 1.3, lh1, ld1, ls1);
      lightDens += sampleSphericalCloud(samplePos + sunDir * 58.0, sphereCenter, rBaseInner, rBaseOuter, 1.3, lh2, ld2, ls2);

      float sunTau = lightDens * 28.0 * 0.082;
      float powder = 1.0 - exp(-sunTau * 2.1);
      float beer = exp(-sunTau);
      float multiScatter = exp(-sunTau * 0.28) * 0.45;
      float sunShadowTrans = max(0.08, mix(2.0 * beer * powder, multiScatter, 0.35));

      // Crisp luminous daytime cumulus palette -> overcast grey -> deep rain-storm slate
      vec3 fairSunlit = vec3(1.00, 0.995, 0.985);
      vec3 fairMid = vec3(0.92, 0.955, 1.00);
      vec3 fairBase = vec3(0.70, 0.79, 0.92);

      vec3 overcastSunlit = vec3(0.84, 0.87, 0.91);
      vec3 overcastMid = vec3(0.64, 0.69, 0.77);
      vec3 overcastBase = vec3(0.42, 0.48, 0.56);

      vec3 stormSunlit = vec3(0.48, 0.52, 0.59);
      vec3 stormMid = vec3(0.28, 0.32, 0.39);
      vec3 stormBase = vec3(0.13, 0.16, 0.22);

      float dryOvercast = clamp(localDark * 1.55, 0.0, 1.0);
      vec3 dryLit = mix(fairSunlit, overcastSunlit, dryOvercast);
      vec3 dryMid = mix(fairMid, overcastMid, dryOvercast);
      vec3 dryBase = mix(fairBase, overcastBase, dryOvercast);

      vec3 curLit = mix(dryLit, stormSunlit, localStorm);
      vec3 curMid = mix(dryMid, stormMid, localStorm);
      vec3 curBase = mix(dryBase, stormBase, localStorm);

      float heightLit = smoothstep(0.06, 0.86, hNorm);
      float litCurve = clamp(sunShadowTrans * 0.78 + heightLit * 0.26, 0.0, 1.0);
      vec3 bodyColor = mix(curBase, curMid, smoothstep(0.05, 0.44, litCurve));
      bodyColor = mix(bodyColor, curLit, smoothstep(0.44, 0.86, litCurve));

      float diffuseFloor = mix(0.56, 0.14, localStorm);
      vec3 directLight = uSunColor * (sunShadowTrans * sunPhase * 2.15 + diffuseFloor);

      // Moonlit clouds stay clearly visible and atmospheric at night
      float moonPower = mix(0.42, 1.0, clamp(uMoonIllumination, 0.0, 1.0));
      vec3 moonLight = vec3(0.62, 0.74, 0.98) * (moonPhase * 0.62 + 0.22) * moonPower * (1.0 - uDayFactor);

      float sunsetEdge = pow(max(0.0, cosTheta), 3.0) * uSunsetFactor * (1.0 - localStorm) * 0.52;
      vec3 sunsetRim = vec3(1.0, 0.56, 0.26) * sunsetEdge;

      vec3 skyFill = uSkyColor * mix(0.36, 0.95, hNorm) * (0.56 - localStorm * 0.32);
      vec3 groundFill = uGroundColor * mix(0.42, 0.10, hNorm) * (0.36 - localStorm * 0.20);

      vec3 stepLight = bodyColor * (directLight * uDayFactor + moonLight) + skyFill + groundFill + sunsetRim;

      if (localStorm > 0.01) {
        vec3 stormTint = vec3(0.28, 0.33, 0.42);
        stepLight = mix(stepLight, stepLight * stormTint * 1.45, localStorm * 0.58);
        stepLight += vec3(0.90, 0.95, 1.0) * uLightningFlash * localStorm * 3.6;
      }

      float stepExt = density * stepLen * 0.072;
      float stepTrans = exp(-stepExt);
      float stepAlpha = 1.0 - stepTrans;

      accumColor += stepLight * stepAlpha * transmittance;
      weightedDist += t * stepAlpha * transmittance;
      weightSum += stepAlpha * transmittance;
      transmittance *= stepTrans;

      t += stepLen;
    } else {
      emptySteps++;
      float stepMult = emptySteps > 2 ? 2.1 : 1.35;
      t += baseStep * stepMult;
    }
  }

  float rawAlpha = clamp(1.0 - transmittance, 0.0, 1.0);
  float finalAlpha = rawAlpha * horizonDistanceFade;
  if (finalAlpha <= 0.003) {
    discard;
  }

  vec3 intrinsicColor = accumColor / max(0.001, rawAlpha);
  float avgDist = weightSum > 0.001 ? (weightedDist / weightSum) : tEnter;
  float aerialHaze = (1.0 - exp(-max(0.0, avgDist - 350.0) * 0.00034)) * 0.64;
  vec3 finalColor = mix(intrinsicColor, uHorizonColor, clamp(aerialHaze, 0.0, 0.82));

  // Output premultiplied RGBA cleanly onto the spherical skybox
  fragColor = vec4(finalColor * finalAlpha, finalAlpha);
}
`;

export function VolumetricClouds({
  sunPosition,
  moonPosition,
  moonIlluminationRef,
  radius = 2350,
}: VolumetricCloudsProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const windOffsetRef = useRef<THREE.Vector2>(new THREE.Vector2(0, 0));

  const { camera, clock, size } = useThree();

  const volumetricCloudsEnabled = useSettingsStore(s => s.volumetricCloudsEnabled);
  const volumetricCloudsQuality = useSettingsStore(s => s.volumetricCloudsQuality);
  const volumetricCloudsAltitude = useSettingsStore(s => s.volumetricCloudsAltitude);
  const volumetricCloudsThickness = useSettingsStore(s => s.volumetricCloudsThickness);
  const volumetricCloudsDensity = useSettingsStore(s => s.volumetricCloudsDensity);
  const volumetricCloudsCoverage = useSettingsStore(s => s.volumetricCloudsCoverage);
  const volumetricCloudsSpeed = useSettingsStore(s => s.volumetricCloudsSpeed);

  const noiseTexture = useMemo(() => getOrCreateCloudNoise3D(48), []);

  const uniforms = useMemo(
    () => ({
      uNoiseTexture3D: { value: noiseTexture },
      uCameraPosition: { value: new THREE.Vector3() },
      uSunDirection: { value: new THREE.Vector3(0, 1, 0) },
      uMoonDirection: { value: new THREE.Vector3(0, -1, 0) },
      uSunColor: { value: new THREE.Color('#fffdf8') },
      uSkyColor: { value: new THREE.Color('#4a95f7') },
      uGroundColor: { value: new THREE.Color('#6e6858') },
      uHorizonColor: { value: new THREE.Color('#7bc7ff') },
      uCloudBase: { value: 175.0 },
      uCloudThickness: { value: 120.0 },
      uCloudDensity: { value: 0.85 },
      uCoverageScale: { value: 1.0 },
      uTime: { value: 0.0 },
      uWindOffset: { value: new THREE.Vector2() },
      uWindDir: { value: new THREE.Vector2(WEATHER_WIND_DIR_X, WEATHER_WIND_DIR_Z) },
      uPrevCoverage: { value: 0.26 },
      uNextCoverage: { value: 0.26 },
      uPrevDarkness: { value: 0.0 },
      uNextDarkness: { value: 0.0 },
      uPrevDensity: { value: 1.0 },
      uNextDensity: { value: 1.0 },
      uPrevStorm: { value: 0.0 },
      uNextStorm: { value: 0.0 },
      uFrontOffset: { value: 4600.0 },
      uIsTransitioning: { value: 0.0 },
      uLightningFlash: { value: 0.0 },
      uDayFactor: { value: 1.0 },
      uSunsetFactor: { value: 0.0 },
      uMoonIllumination: { value: 0.85 },
      uOrographicLift: { value: 0.0 },
      uHumidity: { value: 0.5 },
      uMaxRaySteps: { value: 22 },
    }),
    [noiseTexture]
  );

  useEffect(() => {
    const tex = acquireCloudNoise3D(48);
    uniforms.uNoiseTexture3D.value = tex;
    if (materialRef.current) {
      materialRef.current.uniforms.uNoiseTexture3D.value = tex;
    }
    PerformanceProfiler.removeMemoryBufferEntry('volumetric_clouds_rt');
    return () => {
      releaseCloudNoise3D();
      PerformanceProfiler.removeMemoryBufferEntry('volumetric_clouds_rt');
    };
  }, [uniforms]);

  useFrame((_state, delta) => {
    if (!volumetricCloudsEnabled || !meshRef.current || !materialRef.current) {
      return;
    }

    const volT0 = performance.now();
    meshRef.current.position.copy(camera.position);

    const speed = volumetricCloudsSpeed || 1.0;
    windOffsetRef.current.x += WEATHER_WIND_DIR_X * speed * 9.5 * delta;
    windOffsetRef.current.y += WEATHER_WIND_DIR_Z * speed * 9.5 * delta;

    const u = materialRef.current.uniforms;
    u.uCameraPosition.value.copy(camera.position);

    _sunDir.copy(sunPosition).normalize();
    _moonDir.copy(moonPosition).normalize();
    u.uSunDirection.value.copy(_sunDir);
    u.uMoonDirection.value.copy(_moonDir);

    const sunNormY = _sunDir.y;
    const sunNormX = _sunDir.x;
    const dayFactor = THREE.MathUtils.clamp((sunNormY + 0.14) / 0.48, 0, 1);
    const morningFactor = THREE.MathUtils.smoothstep(sunNormX, -0.35, 0.35);
    const sunsetRange = THREE.MathUtils.clamp((0.28 - Math.abs(sunNormY)) / 0.28, 0, 1);
    const sunsetElev = THREE.MathUtils.clamp((sunNormY + 0.12) / 0.20, 0, 1);
    const sunsetFactor = Math.pow(sunsetRange * sunsetElev, 1.35);

    u.uDayFactor.value = dayFactor;
    u.uSunsetFactor.value = sunsetFactor;
    u.uMoonIllumination.value = moonIlluminationRef ? moonIlluminationRef.current : 0.85;

    _sunColor.copy(SUN_NOON_COLOR).lerp(SUN_SUNSET_COLOR, sunsetFactor);
    if (dayFactor < 0.15) {
      _sunColor.lerp(MOON_NIGHT_COLOR, 1.0 - dayFactor / 0.15);
    }
    u.uSunColor.value.copy(_sunColor);

    _skyColor.copy(SKY_NOON_COLOR).lerp(SKY_SUNSET_COLOR, sunsetFactor);
    if (dayFactor < 0.15) {
      _skyColor.lerp(SKY_NIGHT_COLOR, 1.0 - dayFactor / 0.15);
    }
    u.uSkyColor.value.copy(_skyColor);

    _groundColor.copy(GROUND_NOON_COLOR).lerp(GROUND_SUNSET_COLOR, sunsetFactor);
    if (dayFactor < 0.15) {
      _groundColor.lerp(GROUND_NIGHT_COLOR, 1.0 - dayFactor / 0.15);
    }
    u.uGroundColor.value.copy(_groundColor);

    const weather = WeatherSystem.getInstance();
    const biomeUniforms = BiomeFogSystem.getInstance().getShaderUniforms();
    const bBlend = biomeUniforms.uBiomeHorizonBlend.value;

    biomeUniforms.uBiomeDayHorizon.value.getRGB(_biomeDayScratch, THREE.SRGBColorSpace);
    biomeUniforms.uBiomeSunsetHorizon.value.getRGB(_biomeSunsetScratch, THREE.SRGBColorSpace);
    biomeUniforms.uBiomeNightHorizon.value.getRGB(_biomeNightScratch, THREE.SRGBColorSpace);

    // Match ProceduralSkyDome's exact sRGB horizon palette so horizon clouds blend seamlessly
    _horizonSkyScratch
      .copy(SKY_DAY_HORIZON)
      .lerp(_biomeDayScratch, bBlend * 0.28);
    _twilightHorizonScratch
      .copy(SKY_SUNSET_HORIZON)
      .lerp(SKY_SUNRISE_HORIZON, morningFactor)
      .lerp(_biomeSunsetScratch, bBlend * 0.45);
    _horizonSkyScratch.lerp(_twilightHorizonScratch, sunsetFactor);
    _nightHorizonScratch
      .copy(SKY_NIGHT_HORIZON)
      .lerp(_biomeNightScratch, bBlend * 0.65);
    _horizonSkyScratch.lerp(SKY_DAY_MIST_HORIZON, 0.36 * (1.0 - sunsetFactor * 0.65));
    _horizonSkyScratch.lerp(_nightHorizonScratch, 1.0 - dayFactor);
    if (weather.overheadDarkness > 0.01) {
      _horizonSkyScratch.lerp(_overcastHorizonScratch, weather.overheadDarkness * 0.72 * dayFactor);
    }
    u.uHorizonColor.value.copy(_horizonSkyScratch);

    u.uCloudBase.value = volumetricCloudsAltitude;
    u.uCloudThickness.value = volumetricCloudsThickness;
    u.uCloudDensity.value = volumetricCloudsDensity;
    u.uCoverageScale.value = (volumetricCloudsCoverage ?? 0.52) / 0.52;
    u.uTime.value = clock.getElapsedTime();
    u.uWindOffset.value.copy(windOffsetRef.current);

    u.uPrevCoverage.value = weather.prevSnapshot.coverage;
    u.uNextCoverage.value = weather.nextSnapshot.coverage;
    u.uPrevDarkness.value = weather.prevSnapshot.darkness;
    u.uNextDarkness.value = weather.nextSnapshot.darkness;
    u.uPrevDensity.value = weather.prevSnapshot.densityFactor;
    u.uNextDensity.value = weather.nextSnapshot.densityFactor;
    u.uPrevStorm.value = weather.prevSnapshot.willRain ? 1.0 : 0.0;
    u.uNextStorm.value = weather.nextSnapshot.willRain ? 1.0 : 0.0;
    u.uFrontOffset.value = weather.frontOffset;
    u.uIsTransitioning.value = weather.isTransitioning ? 1.0 : 0.0;
    u.uLightningFlash.value = weather.lightningFlash;

    const climateMgr = GlobalClimateManager.getInstance();
    const cellCx = Math.floor(camera.position.x / 64);
    const cellCz = Math.floor(camera.position.z / 64);
    const cell = climateMgr.regionalSystem.getCellIfPresent(cellCx, cellCz);

    if (cell) {
      u.uHumidity.value = cell.humidity;
      const mountainLift = Math.max(0, (cell.averageAltitude - 72) / 58) * cell.reliefFactor;
      u.uOrographicLift.value = THREE.MathUtils.clamp(mountainLift, 0, 1);
    } else {
      u.uHumidity.value = 0.5;
      u.uOrographicLift.value = 0.0;
    }

    const isMobile = DEVICE_PERF_PROFILE.isMobile;
    const adaptiveStepsScale = AdaptivePerformanceManager.visualState.cloudStepsScale;
    let maxSteps = isMobile ? 16 : 22;
    if (volumetricCloudsQuality === 'fast') {
      maxSteps = isMobile ? 12 : 16;
    } else if (volumetricCloudsQuality === 'ultra') {
      maxSteps = isMobile ? 22 : 28;
    }
    u.uMaxRaySteps.value = Math.max(10, Math.round(maxSteps * adaptiveStepsScale));

    PerformanceProfiler.recordVolumetricRender({
      enabled: true,
      resolutionWidth: size.width,
      resolutionHeight: size.height,
      drawCalls: 1,
      triangles: 4096,
      cpuMs: performance.now() - volT0,
      rtBytes: 0,
    });
  });

  if (!volumetricCloudsEnabled) {
    return null;
  }

  return (
    <mesh ref={meshRef} renderOrder={-900} frustumCulled={false}>
      <sphereGeometry args={[radius, 64, 32]} />
      <shaderMaterial
        ref={materialRef}
        glslVersion={THREE.GLSL3}
        vertexShader={skyboxCloudVertexShader}
        fragmentShader={skyboxCloudFragmentShader}
        uniforms={uniforms}
        side={THREE.BackSide}
        depthWrite={false}
        depthTest={true}
        transparent={true}
        premultipliedAlpha={true}
        fog={false}
      />
    </mesh>
  );
}
