import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useSettingsStore } from '../store/settingsStore';
import { WeatherSystem } from '../world/WeatherSystem';
import { BiomeFogSystem } from '../world/BiomeFogSystem';
import { getBedrockZeroInternalY } from '../world/procedural';
import { PerformanceProfiler } from '../utils/PerformanceProfiler';

interface ProceduralSkyDomeProps {
  sunPosition: THREE.Vector3;
  moonPosition: THREE.Vector3;
  theta: number;
  moonIllumination?: number;
  moonIlluminationRef?: React.MutableRefObject<number>;
  starRotationRef?: React.MutableRefObject<number>;
  radius?: number;
}

const vertexShader = /* glsl */ `
precision highp float;

varying vec3 vWorldPosition;
varying vec3 vLocalPosition;

void main() {
  vLocalPosition = position;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const fragmentShader = /* glsl */ `
precision highp float;

uniform vec3 uSunPosition;
uniform vec3 uMoonPosition;
uniform float uDayFactor;
uniform float uSunsetFactor;
uniform float uMorningFactor;
uniform float uMoonIllumination;
uniform float uStarRotation;
uniform float uVolumetricCloudsActive;
uniform float uSkyDarkness;
uniform float uLightningFlash;
uniform float uTime;
uniform float uIsInferno;
uniform vec3 uBiomeDayHorizon;
uniform vec3 uBiomeSunsetHorizon;
uniform vec3 uBiomeNightHorizon;
uniform vec3 uBiomeInScatter;
uniform float uBiomeHorizonBlend;

varying vec3 vWorldPosition;
varying vec3 vLocalPosition;

// Fast trigonometric-free 2D hash (peak performance on mobile GPUs)
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float skySmoothNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

// Rotates a unit direction around a normalized celestial axis via Rodrigues' formula
vec3 rotateAroundAxis(vec3 v, vec3 axis, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
}

// Evaluates the 4-tier star & constellation layers for a given conformal stereographic coordinate
vec3 evalStarLayers(vec2 rotCoord, float time, float scintField) {
  vec3 starColorAccum = vec3(0.0);

  // --- LAYER 0: Rich Ultra-Deep Pinpoint Starfield (increased celestial density) ---
  vec2 p0 = (rotCoord + vec2(89.1, 11.4)) * 460.0;
  vec2 i0 = floor(p0);
  vec2 f0 = fract(p0) - 0.5;
  vec2 h0 = hash22(i0);

  if (h0.x > 0.22) {
    vec2 starOffset = (h0 - 0.5) * 0.72;
    float d0 = length(f0 - starOffset);
    if (d0 < 0.10) {
      float starCore = smoothstep(0.058, 0.003, d0);
      float hy2 = h0.y * h0.y;
      float baseBright = (hy2 * hy2) * 0.42 + 0.11;
      float twinkle = 0.80 + 0.20 * sin(time * (1.3 + h0.x * 2.9) + h0.y * 6.2831 + scintField * 2.4);
      starColorAccum += starCore * baseBright * twinkle * vec3(0.88, 0.93, 1.0);
    }
  }

  // --- LAYER 1: Deep Background Field of Thousands of Discreet Pinpoint Stars ---
  // Preserves exact original seed/positions, expanded visible star population
  vec2 p1 = rotCoord * 290.0;
  vec2 i1 = floor(p1);
  vec2 f1 = fract(p1) - 0.5;
  vec2 h1 = hash22(i1);

  if (h1.x > 0.16) {
    vec2 starOffset = (h1 - 0.5) * 0.74;
    float d1 = length(f1 - starOffset);
    if (d1 < 0.11) {
      float starCore = smoothstep(0.062, 0.004, d1);
      float hy2 = h1.y * h1.y;
      float baseBright = (hy2 * hy2) * 0.68 + 0.18;

      // Unique individual twinkle per star + atmospheric ripple wave
      float twFreq = 1.1 + h1.x * 2.8;
      float twPhase = h1.y * 6.2831;
      float twinkle = 0.82 + 0.18 * sin(time * twFreq + twPhase + scintField * 1.8);

      starColorAccum += starCore * baseBright * twinkle * vec3(0.92, 0.95, 1.0);
    }
  }

  // --- LAYER 2: Medium Stars with Stellar Temperature Variation (Spectral Hues) ---
  // Exact original grid preserved with increased visible stars
  vec2 p2 = (rotCoord + vec2(17.3, 43.7)) * 105.0;
  vec2 i2 = floor(p2);
  vec2 f2 = fract(p2) - 0.5;
  vec2 h2 = hash22(i2);

  if (h2.x > 0.42) {
    vec2 starOffset = (h2 - 0.5) * 0.76;
    float d2 = length(f2 - starOffset);
    if (d2 < 0.20) {
      float core = smoothstep(0.075, 0.005, d2);
      float glow = smoothstep(0.20, 0.01, d2) * 0.22;
      float baseBright = (h2.y * h2.y) * 0.88 + 0.34;

      // Independent atmospheric scintillation
      float twFreq = 1.2 + h2.x * 3.4;
      float twPhase = h2.y * 31.415;
      float twDepth = 0.14 + 0.18 * fract(h2.x * 21.7);
      float twinkle = (1.0 - twDepth) + twDepth * sin(time * twFreq + twPhase + scintField * 1.5);

      // Natural stellar spectral variation
      vec3 stellarColor;
      if (h2.y > 0.82) {
        stellarColor = vec3(0.82, 0.90, 1.0); // O/B blue-white
      } else if (h2.y > 0.44) {
        stellarColor = vec3(0.96, 0.97, 1.0); // A/F crisp pure white
      } else if (h2.y > 0.16) {
        stellarColor = vec3(1.0, 0.95, 0.84); // G warm yellow-white
      } else {
        stellarColor = vec3(1.0, 0.82, 0.66); // K/M orange-red giant
      }

      starColorAccum += (core + glow) * baseBright * twinkle * stellarColor;
    }
  }

  // --- LAYER 3: Prominent Major Constellation Stars ---
  // Exact original constellation coordinates preserved, enriched major star visibility
  vec2 p3 = (rotCoord + vec2(61.8, 29.4)) * 34.0;
  vec2 i3 = floor(p3);
  vec2 f3 = fract(p3) - 0.5;
  vec2 h3 = hash22(i3);

  if (h3.x > 0.74) {
    vec2 starOffset = (h3 - 0.5) * 0.78;
    float d3 = length(f3 - starOffset);
    if (d3 < 0.32) {
      float core = smoothstep(0.068, 0.003, d3) * 1.48;
      float halo = smoothstep(0.32, 0.01, d3) * 0.32;
      float baseBright = 1.18 + 0.88 * h3.y;

      // Independent scintillation
      float twFreq = 1.4 + h3.x * 2.3;
      float twPhase = h3.y * 19.3;
      float twinkle = 0.84 + 0.16 * sin(time * twFreq + twPhase + scintField * 1.2);

      vec3 stellarColor = mix(vec3(0.88, 0.94, 1.0), vec3(1.0, 0.96, 0.86), h3.y);
      starColorAccum += (core + halo) * baseBright * twinkle * stellarColor;
    }
  }

  return starColorAccum;
}

// Procedural multi-tier starfield rotating smoothly across the celestial sphere slower than the Moon.
// Uses dual-hemisphere stereographic blending across the celestial equator so 360-degree rotation
// has zero pole pinching or seams while preserving original constellation coordinates.
vec3 computeAtmosphericStars(vec3 starDir, vec3 viewDir, float nightWeight, float time, float moonAtten) {
  if (nightWeight <= 0.005 || viewDir.y < 0.012) return vec3(0.0);

  // Subtle celestial axial tilt (23.5 degrees)
  mat2 celestialRot = mat2(0.917, -0.398, 0.398, 0.917);

  // Atmospheric extinction near the player's physical horizon
  float horizonAtmosphereFade = smoothstep(0.012, 0.18, viewDir.y);

  // Travelling high-altitude atmospheric scintillation ripple fixed to Earth's sky dome
  vec2 viewProj = viewDir.xz / max(0.001, 1.0 + viewDir.y);
  float scintField = skySmoothNoise((celestialRot * viewProj) * 5.2 + vec2(time * 0.22, time * 0.13));

  float northW = smoothstep(-0.22, 0.22, starDir.y);
  float southW = 1.0 - northW;

  vec3 starColorAccum = vec3(0.0);
  if (northW > 0.002) {
    vec2 skyCoordN = starDir.xz / (1.0 + max(-0.22, starDir.y));
    starColorAccum += evalStarLayers(celestialRot * skyCoordN, time, scintField) * northW;
  }
  if (southW > 0.002) {
    vec2 skyCoordS = starDir.xz / (1.0 + max(-0.22, -starDir.y)) + vec2(37.1, 19.7);
    starColorAccum += evalStarLayers(celestialRot * skyCoordS, time, scintField) * southW;
  }

  return starColorAccum * (nightWeight * horizonAtmosphereFade * moonAtten);
}

// Milky Way galactic structure (rotates with starDir) + drifting cosmic dust wisps & atmospheric airglow
vec3 computeMilkyWay(vec3 starDir, vec3 viewDir, float nightWeight, float time) {
  if (nightWeight <= 0.02 || viewDir.y < 0.01) return vec3(0.0);

  float horizonFade = smoothstep(0.02, 0.22, viewDir.y);
  vec3 nightAccum = vec3(0.0);

  // Tilted galactic plane rotating seamlessly in 3D celestial space
  vec3 mwNormal = normalize(vec3(0.52, 0.78, 0.34));
  float distToGalacticPlane = abs(dot(starDir, mwNormal));
  float bandWidth = 0.27;
  float bandShape = smoothstep(bandWidth, 0.0, distToGalacticPlane);

  vec3 mwTangent = normalize(cross(mwNormal, vec3(0.0, 1.0, 0.0)));
  float coordAlongBand = dot(starDir, mwTangent);

  if (bandShape > 0.01) {
    float dustModulation = 0.72 + 0.28 * sin(coordAlongBand * 6.5 + sin(distToGalacticPlane * 14.0));

    // Gently drifting interstellar nebula shimmer flowing along the Milky Way
    vec2 driftUv1 = vec2(coordAlongBand * 4.2 - time * 0.022, distToGalacticPlane * 9.0 + time * 0.010);
    vec2 driftUv2 = vec2(coordAlongBand * 8.4 + time * 0.015, distToGalacticPlane * 16.0 - time * 0.014);
    float cosmicWisp = skySmoothNoise(driftUv1) * 0.65 + skySmoothNoise(driftUv2) * 0.35;
    float nebulaPulse = 0.80 + 0.42 * cosmicWisp;

    float milkyWayAlpha = (bandShape * bandShape) * dustModulation * nebulaPulse * 0.115 * horizonFade * nightWeight;
    vec3 milkyWayColor = mix(vec3(0.10, 0.15, 0.29), vec3(0.20, 0.18, 0.34), 0.5 + 0.5 * coordAlongBand);
    nightAccum += milkyWayColor * milkyWayAlpha;
  }

  // Smooth drifting high-altitude night sky airglow / subtle aurora currents in Earth's upper atmosphere
  vec2 skyProj = viewDir.xz / max(0.18, 0.55 + viewDir.y);
  float waveA = skySmoothNoise(skyProj * 2.2 + vec2(time * 0.032, -time * 0.018));
  float waveB = skySmoothNoise(skyProj * 4.5 + vec2(-time * 0.024, time * 0.028) + waveA * 0.65);
  float ribbon = smoothstep(0.46, 0.82, waveA * 0.55 + waveB * 0.45);
  float altitudeMask = smoothstep(0.06, 0.36, viewDir.y) * (1.0 - smoothstep(0.65, 0.98, viewDir.y));
  vec3 airglowTint = mix(vec3(0.04, 0.14, 0.22), vec3(0.08, 0.17, 0.26), waveB);
  nightAccum += airglowTint * ribbon * altitudeMask * 0.095 * nightWeight * horizonFade;

  return nightAccum;
}

// Procedural lightweight voxel clouds (fallback when 3D volumetric clouds are disabled)
float proceduralClouds(vec3 dir, float dayWeight) {
  if (dir.y <= 0.06) return 0.0;

  float planeDist = 1.0 / max(0.06, dir.y);
  vec2 cloudCoord = (dir.xz * planeDist) * 0.12 + vec2(uTime * 0.0035, uTime * 0.0018);

  vec2 stepped = floor(cloudCoord * 32.0) / 32.0;
  float n1 = hash21(stepped);
  float n2 = hash21(stepped + vec2(17.3, 31.7));
  float cloudShape = (n1 * 0.7 + n2 * 0.3);

  float density = smoothstep(0.56, 0.72, cloudShape);
  return density * smoothstep(0.06, 0.25, dir.y);
}

void main() {
  vec3 dir = normalize(vLocalPosition);
  float height = clamp(dir.y, 0.0, 1.0);

  if (uIsInferno > 0.5) {
    // Neutral abyssal cavern backdrop when outside islands, blending smoothly into the island's biome palette when on an island
    float islBlend = clamp(uBiomeHorizonBlend, 0.0, 1.0);
    vec3 voidNadir   = vec3(0.36, 0.15, 0.085);   // Warm magma glow in the depths below
    vec3 voidHorizon = vec3(0.22, 0.09, 0.055);   // Neutral dark-ember abyssal horizon
    vec3 voidMidDark = vec3(0.08, 0.03, 0.02);    // Deep smoldering umber transition
    vec3 voidZenith  = vec3(0.008, 0.004, 0.004); // Abyssal darkness at ceiling above

    vec3 infernoNadir   = mix(voidNadir, mix(uBiomeDayHorizon, uBiomeInScatter, 0.26), islBlend * 0.65);
    vec3 infernoHorizon = mix(voidHorizon, mix(uBiomeDayHorizon, uBiomeSunsetHorizon, 0.36), islBlend);
    vec3 infernoMidDark = mix(voidMidDark, uBiomeNightHorizon, islBlend * 0.90);
    vec3 infernoZenith  = voidZenith;

    vec3 infernoSky;
    if (dir.y >= -0.05) {
      float t1 = smoothstep(-0.05, 0.15, dir.y);
      float t2 = smoothstep(0.10, 0.34, dir.y);
      infernoSky = mix(infernoHorizon, infernoMidDark, t1);
      infernoSky = mix(infernoSky, infernoZenith, t2);
    } else {
      float down = clamp((-dir.y - 0.05) * 2.6, 0.0, 1.0);
      infernoSky = mix(infernoHorizon, infernoNadir, pow(down, 0.75));
    }

    // Subtle slow-drifting atmospheric band near the lower horizon tinted by the island's in-scatter color
    float wave = sin(dir.x * 5.0 + uTime * 0.18) * cos(dir.z * 5.0 - uTime * 0.14);
    float horizonBand = exp(-abs(dir.y + 0.06) * 7.5) * smoothstep(0.18, -0.04, dir.y);
    vec3 bandTint = mix(vec3(0.024, 0.011, 0.006), uBiomeInScatter * 0.035, islBlend);
    infernoSky += bandTint * (0.5 + 0.5 * wave) * horizonBand;

    gl_FragColor = vec4(infernoSky, 1.0);
    return;
  }

  // Rich 3-stop Atmospheric Sky Palettes (Zenith -> Mid-Sky -> Horizon)
  // Day Palette - Vivid cobalt-azure zenith, clear cerulean mid-sky, crisp luminous sky-blue horizon
  vec3 dayZenith = vec3(0.055, 0.38, 0.96);
  vec3 dayMidSky = vec3(0.18, 0.60, 1.00);
  vec3 dayHorizon = mix(vec3(0.46, 0.78, 1.00), uBiomeDayHorizon, uBiomeHorizonBlend * 0.28);

  // Dawn (Sunrise) vs Dusk (Sunset) 3-stop Palettes matching MainMenu atmosphere
  vec3 sunriseZenith = vec3(0.12, 0.19, 0.60);
  vec3 sunriseMidSky = vec3(0.70, 0.36, 0.58);
  vec3 sunriseHorizon = mix(vec3(1.00, 0.58, 0.28), uBiomeSunsetHorizon, uBiomeHorizonBlend * 0.42);

  vec3 sunsetZenith = vec3(0.10, 0.11, 0.46);
  vec3 sunsetMidSky = vec3(0.76, 0.27, 0.42);
  vec3 sunsetHorizon = mix(vec3(1.00, 0.44, 0.15), uBiomeSunsetHorizon, uBiomeHorizonBlend * 0.52);

  vec3 twilightZenith = mix(sunsetZenith, sunriseZenith, uMorningFactor);
  vec3 twilightMidSky = mix(sunsetMidSky, sunriseMidSky, uMorningFactor);
  vec3 twilightHorizon = mix(sunsetHorizon, sunriseHorizon, uMorningFactor);

  // Night Palette: rich deep cosmic sapphire at zenith fading to dark twilight indigo at horizon
  vec3 nightZenith = vec3(0.008, 0.015, 0.052);
  vec3 nightMidSky = vec3(0.016, 0.032, 0.088);
  vec3 nightHorizon = mix(vec3(0.032, 0.058, 0.138), uBiomeNightHorizon, uBiomeHorizonBlend * 0.65);

  // Interpolate Day vs Twilight across all 3 stops
  vec3 currentDayZenith = mix(dayZenith, twilightZenith, uSunsetFactor);
  vec3 currentDayMidSky = mix(dayMidSky, twilightMidSky, uSunsetFactor);
  vec3 currentDayHorizon = mix(dayHorizon, twilightHorizon, uSunsetFactor);

  // Smooth 3-stop atmospheric curves
  vec3 daySky = mix(currentDayHorizon, currentDayMidSky, smoothstep(0.0, 0.28, height));
  daySky = mix(daySky, currentDayZenith, smoothstep(0.20, 0.84, height));

  vec3 nightSky = mix(nightHorizon, nightMidSky, smoothstep(0.0, 0.28, height));
  nightSky = mix(nightSky, nightZenith, smoothstep(0.22, 0.85, height));

  // Blend Day and Night smoothly
  vec3 skyColor = mix(nightSky, daySky, uDayFactor);

  // Overcast storm sky darkening & desaturation
  if (uSkyDarkness > 0.01) {
    vec3 overcastDaySky = mix(vec3(0.42, 0.49, 0.58), vec3(0.24, 0.29, 0.37), pow(height, 0.55));
    skyColor = mix(skyColor, mix(nightSky * 0.6, overcastDaySky, uDayFactor), uSkyDarkness * 0.72);
  }
  if (uLightningFlash > 0.01) {
    skyColor += vec3(0.45, 0.58, 0.78) * uLightningFlash * (1.0 - height * 0.4);
  }

  // Natural Rayleigh/Mie Solar Glow & Horizon Scatter + Anti-Solar Twilight Belt
  vec3 sunDir = normalize(uSunPosition);
  float sunDot = max(0.0, dot(dir, sunDir));
  float antiSunDot = max(0.0, -dot(dir, sunDir));
  float sunInnerAureole = pow(sunDot, 48.0) * 0.88 * uDayFactor;
  float sunWideHalo = pow(sunDot, 7.0) * 0.32 * uDayFactor;
  float horizonGlow = pow(1.0 - height, 2.4) * pow(sunDot, 2.0) * uSunsetFactor * 0.52;
  float beltOfVenus = pow(1.0 - height, 3.2) * pow(antiSunDot, 1.8) * uSunsetFactor * 0.16;

  vec3 daytimeAureole = vec3(1.0, 0.97, 0.88);
  vec3 twilightAureole = vec3(1.0, 0.68, 0.30);
  vec3 haloColor = mix(daytimeAureole, twilightAureole, uSunsetFactor);
  skyColor += haloColor * (sunInnerAureole + sunWideHalo)
            + vec3(1.0, 0.52, 0.20) * horizonGlow
            + vec3(0.84, 0.44, 0.68) * beltOfVenus;

  // Moon atmospheric aura modulated by active Lunar Phase illumination
  vec3 moonDir = normalize(uMoonPosition);
  float moonDot = max(0.0, dot(dir, moonDir));
  float moonHaloStrength = mix(0.018, 0.11, clamp(uMoonIllumination, 0.0, 1.0));
  float moonHalo = (pow(moonDot, 42.0) * 0.7 + pow(moonDot, 10.0) * 0.3) * moonHaloStrength * (1.0 - uDayFactor);
  skyColor += vec3(0.62, 0.78, 1.00) * moonHalo;

  // Moon glare attenuation: stars near the illuminated moon softly dim
  float moonProximity = smoothstep(0.86, 0.995, moonDot);
  float moonAtten = 1.0 - moonProximity * mix(0.25, 0.78, clamp(uMoonIllumination, 0.0, 1.0));

  // Smooth progressive night transition
  float nightWeight = clamp(1.0 - uDayFactor * 1.32, 0.0, 1.0);

  // Rotate the starry celestial sphere around the lunar orbital plane normal (slower than the Moon)
  vec3 celestialAxis = normalize(vec3(0.0, -0.4, 1.0));
  vec3 starDir = rotateAroundAxis(dir, celestialAxis, -uStarRotation);

  // 1. Celestial Milky Way galactic band & flowing night-sky airglow motion
  vec3 milkyWay = computeMilkyWay(starDir, dir, nightWeight, uTime) * (1.28 * (1.0 - uSkyDarkness * 0.65));
  skyColor += milkyWay;

  // 2. Crisp multi-tier stars with natural scintillation (dark clouds occlude stars smoothly)
  vec3 stars = computeAtmosphericStars(starDir, dir, nightWeight, uTime, moonAtten) * (1.18 * (1.0 - uSkyDarkness * 0.72));
  skyColor += stars;

  // Smooth horizon transition eliminating hard seams or abrupt cutoffs below dir.y = 0
  float horizonSoftBand = smoothstep(0.085, -0.065, dir.y);
  if (horizonSoftBand > 0.001) {
    vec3 dayMistHorizon = mix(currentDayHorizon, vec3(0.50, 0.79, 1.00), 0.36 * (1.0 - uSunsetFactor * 0.65));
    vec3 targetHorizonMist = mix(nightHorizon, dayMistHorizon, uDayFactor);
    if (uSkyDarkness > 0.01) {
      targetHorizonMist = mix(targetHorizonMist, mix(nightHorizon * 0.6, vec3(0.42, 0.49, 0.58), uDayFactor), uSkyDarkness * 0.72);
    }
    skyColor = mix(skyColor, targetHorizonMist, horizonSoftBand);
  }

  // Sub-LSB triangular dithering eliminates 8-bit sky gradient banding across wide vistas
  float dither = (hash21(gl_FragCoord.xy) - 0.5) / 255.0;
  skyColor = max(vec3(0.0), skyColor + dither);

  gl_FragColor = vec4(skyColor, 1.0);
}
`;

export function ProceduralSkyDome({
  sunPosition,
  moonPosition,
  theta: _theta,
  moonIllumination = 0.85,
  moonIlluminationRef,
  starRotationRef,
  radius = 1800,
}: ProceduralSkyDomeProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const { camera } = useThree();
  const volumetricCloudsEnabled = useSettingsStore(s => s.volumetricCloudsEnabled);

  const uniforms = useMemo(
    () => {
      const biomeUniforms = BiomeFogSystem.getInstance().getShaderUniforms();
      return {
        uSunPosition: { value: new THREE.Vector3() },
        uMoonPosition: { value: new THREE.Vector3() },
        uDayFactor: { value: 1.0 },
        uSunsetFactor: { value: 0.0 },
        uMorningFactor: { value: 1.0 },
        uMoonIllumination: { value: 0.85 },
        uStarRotation: { value: 0.0 },
        uVolumetricCloudsActive: { value: volumetricCloudsEnabled ? 1.0 : 0.0 },
        uSkyDarkness: { value: 0.0 },
        uLightningFlash: { value: 0.0 },
        uTime: { value: 0.0 },
        uIsInferno: { value: 0.0 },
        uBiomeDayHorizon: { value: biomeUniforms.uBiomeDayHorizon.value.clone() },
        uBiomeSunsetHorizon: { value: biomeUniforms.uBiomeSunsetHorizon.value.clone() },
        uBiomeNightHorizon: { value: biomeUniforms.uBiomeNightHorizon.value.clone() },
        uBiomeInScatter: { value: biomeUniforms.uBiomeInScatter.value.clone() },
        uBiomeHorizonBlend: { value: biomeUniforms.uBiomeHorizonBlend.value },
      };
    },
    []
  );

  useFrame(({ clock }) => {
    const t0 = performance.now();
    try {
      if (meshRef.current) {
        // Center sky dome on player's camera to eliminate parallax and seams
        meshRef.current.position.copy(camera.position);
      }

      if (materialRef.current) {
        const u = materialRef.current.uniforms;
        const bedrockZeroY = getBedrockZeroInternalY();
        const inInferno = camera.position.y < bedrockZeroY + 0.5;
        u.uIsInferno.value = inInferno ? 1.0 : 0.0;
        u.uSunPosition.value.copy(sunPosition);
        u.uMoonPosition.value.copy(moonPosition);
        u.uTime.value = clock.getElapsedTime();
        u.uVolumetricCloudsActive.value = volumetricCloudsEnabled ? 1.0 : 0.0;
        u.uMoonIllumination.value = moonIlluminationRef ? moonIlluminationRef.current : moonIllumination;
        u.uStarRotation.value = starRotationRef ? starRotationRef.current : 0.0;
        const weather = WeatherSystem.getInstance();
        u.uSkyDarkness.value = weather.overheadDarkness;
        u.uLightningFlash.value = weather.lightningFlash;

        const sunLen = sunPosition.length() || 1;
        const sunNormY = sunPosition.y / sunLen;
        const sunNormX = sunPosition.x / sunLen;

        // Day factor: 1.0 = mid-day, 0.0 = deep night
        const dayFactor = THREE.MathUtils.clamp((sunNormY + 0.14) / 0.48, 0, 1);
        u.uDayFactor.value = dayFactor;

        // Morning vs evening distinction (sun rises at +X, sets at -X)
        u.uMorningFactor.value = THREE.MathUtils.smoothstep(sunNormX, -0.35, 0.35);

        // Sunset / Sunrise factor: strongest when sun sits near the horizon
        const sunsetRange = THREE.MathUtils.clamp((0.28 - Math.abs(sunNormY)) / 0.28, 0, 1);
        const sunsetElev = THREE.MathUtils.clamp((sunNormY + 0.12) / 0.20, 0, 1);
        const sunsetFactor = Math.pow(sunsetRange * sunsetElev, 1.35);
        u.uSunsetFactor.value = sunsetFactor;

        // Sync live BiomeFogSystem horizon palette (ShaderMaterial clones initial uniforms!)
        const biomeUniforms = BiomeFogSystem.getInstance().getShaderUniforms();
        biomeUniforms.uBiomeDayHorizon.value.getRGB(u.uBiomeDayHorizon.value, THREE.SRGBColorSpace);
        biomeUniforms.uBiomeSunsetHorizon.value.getRGB(u.uBiomeSunsetHorizon.value, THREE.SRGBColorSpace);
        biomeUniforms.uBiomeNightHorizon.value.getRGB(u.uBiomeNightHorizon.value, THREE.SRGBColorSpace);
        biomeUniforms.uBiomeInScatter.value.getRGB(u.uBiomeInScatter.value, THREE.SRGBColorSpace);
        u.uBiomeHorizonBlend.value = biomeUniforms.uBiomeHorizonBlend.value;
      }
    } finally {
      PerformanceProfiler.accumulateStage('lightingMs', performance.now() - t0);
    }
  });

  return (
    <mesh ref={meshRef} renderOrder={-1000}>
      {/* High-subdivision inverted sphere dome for smooth seam-free horizon */}
      <sphereGeometry args={[radius, 64, 32]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        side={THREE.BackSide}
        depthWrite={false}
        depthTest={true}
        fog={false}
      />
    </mesh>
  );
}
