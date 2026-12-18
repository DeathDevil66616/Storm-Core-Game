import * as THREE from 'three';

export const CELESTIAL_QUAD_VERTEX_SHADER = /* glsl */ `
varying vec2 vCenteredUv;

void main() {
  vCenteredUv = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const REALISTIC_SUN_FRAGMENT_SHADER = /* glsl */ `
uniform float uSunElevation;
uniform float uSunsetFactor;
uniform float uOpacity;
uniform float uTime;

varying vec2 vCenteredUv;

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm2D(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise2D(p);
    p = p * 2.03 + vec2(13.7, 7.3);
    a *= 0.5;
  }
  return v;
}

void main() {
  float dist = length(vCenteredUv);
  if (dist > 0.99 || uOpacity <= 0.002) discard;

  float discRadius = 0.24;
  float discMask = 1.0 - smoothstep(discRadius - 0.014, discRadius + 0.008, dist);

  float rNorm = clamp(dist / discRadius, 0.0, 1.0);
  float mu = sqrt(max(0.0, 1.0 - rNorm * rNorm));
  float limb = mix(0.64, 1.0, pow(mu, 0.42));

  vec2 granUv = (vCenteredUv / discRadius) * 6.5 + vec2(uTime * 0.025, -uTime * 0.018);
  float gran = fbm2D(granUv);

  float horizonWarmth = clamp(uSunsetFactor * 1.15 + smoothstep(0.24, -0.02, uSunElevation) * 0.48, 0.0, 1.0);
  vec3 centerColor = mix(vec3(1.0, 0.99, 0.95), vec3(1.0, 0.89, 0.60), horizonWarmth);
  vec3 limbColor   = mix(vec3(1.0, 0.92, 0.72), vec3(1.0, 0.52, 0.18), horizonWarmth);
  vec3 photosphere = mix(limbColor, centerColor, pow(mu, 0.65));

  vec3 discContrib = photosphere * (limb * (0.95 + 0.05 * gran)) * discMask * 1.18;

  float outerDist = max(0.0, dist - discRadius * 0.90);
  float innerCorona = exp(-outerDist * 11.5) * 0.62;
  float midAureole  = exp(-outerDist * 4.8) * 0.25;
  float wideHaze    = exp(-outerDist * 2.1) * 0.09;
  float edgeFade    = smoothstep(0.99, 0.62, dist);

  vec3 coronaInnerCol = mix(vec3(1.0, 0.96, 0.84), vec3(1.0, 0.72, 0.34), horizonWarmth);
  vec3 coronaOuterCol = mix(vec3(1.0, 0.90, 0.68), vec3(1.0, 0.48, 0.16), horizonWarmth);
  vec3 coronaColor = mix(coronaInnerCol, coronaOuterCol, smoothstep(0.0, 0.38, outerDist));
  vec3 coronaContrib = coronaColor * (innerCorona + midAureole + wideHaze) * edgeFade;

  vec3 finalColor = (discContrib + coronaContrib) * uOpacity;
  float alpha = clamp((discMask + (innerCorona + midAureole + wideHaze) * edgeFade) * uOpacity, 0.0, 1.0);
  gl_FragColor = vec4(finalColor, alpha);
}
`;

let cachedMoonAtlasTex: THREE.DataTexture | null = null;

function fract01(x: number): number {
  return x - Math.floor(x);
}

function moonHash31(px: number, py: number, pz: number): number {
  let x = fract01(px * 0.1031);
  let y = fract01(py * 0.1031);
  let z = fract01(pz * 0.1031);
  const d = x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33);
  x += d;
  y += d;
  z += d;
  return fract01((x + y) * z);
}

function moonHash33(px: number, py: number, pz: number): [number, number, number] {
  const a = px * 127.1 + py * 311.7 + pz * 74.7;
  const b = px * 269.5 + py * 183.3 + pz * 246.1;
  const c = px * 113.5 + py * 271.9 + pz * 124.6;
  return [
    fract01(Math.sin(a) * 43758.5453123),
    fract01(Math.sin(b) * 43758.5453123),
    fract01(Math.sin(c) * 43758.5453123),
  ];
}

function moonNoise3D(px: number, py: number, pz: number): number {
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const iz = Math.floor(pz);
  const fx = px - ix;
  const fy = py - iy;
  const fz = pz - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = moonHash31(ix, iy, iz);
  const n100 = moonHash31(ix + 1, iy, iz);
  const n010 = moonHash31(ix, iy + 1, iz);
  const n110 = moonHash31(ix + 1, iy + 1, iz);
  const n001 = moonHash31(ix, iy, iz + 1);
  const n101 = moonHash31(ix + 1, iy, iz + 1);
  const n011 = moonHash31(ix, iy + 1, iz + 1);
  const n111 = moonHash31(ix + 1, iy + 1, iz + 1);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;
  const nxy0 = nx00 + (nx10 - nx00) * uy;
  const nxy1 = nx01 + (nx11 - nx01) * uy;
  return nxy0 + (nxy1 - nxy0) * uz;
}

function moonFbm3D(px: number, py: number, pz: number): number {
  let v = 0;
  let a = 0.5;
  let x = px;
  let y = py;
  let z = pz;
  for (let i = 0; i < 4; i++) {
    v += a * moonNoise3D(x, y, z);
    x = x * 2.07 + 7.1;
    y = y * 2.07 + 13.3;
    z = z * 2.07 + 5.9;
    a *= 0.5;
  }
  return v;
}

function evalMoonCraterCPU(
  px: number,
  py: number,
  pz: number,
  scale: number,
  hasCentralPeak: boolean
): { heightDelta: number; rim: number; ejecta: number } {
  const spx = px * scale;
  const spy = py * scale;
  const spz = pz * scale;
  const ipx = Math.floor(spx);
  const ipy = Math.floor(spy);
  const ipz = Math.floor(spz);
  const fpx = spx - ipx;
  const fpy = spy - ipy;
  const fpz = spz - ipz;

  let minD = 8.0;
  let minDx = 0;
  let minDy = 0;
  let minDz = 0;
  let seedVal = 0;
  let seedAux = 0;

  for (let dz = -1; dz <= 1; dz++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const rnd = moonHash33(ipx + dx, ipy + dy, ipz + dz);
        const diffX = dx + (0.18 + 0.64 * rnd[0]) - fpx;
        const diffY = dy + (0.18 + 0.64 * rnd[1]) - fpy;
        const diffZ = dz + (0.18 + 0.64 * rnd[2]) - fpz;
        const d = Math.hypot(diffX, diffY, diffZ);
        if (d < minD) {
          minD = d;
          minDx = diffX;
          minDy = diffY;
          minDz = diffZ;
          seedVal = rnd[0];
          seedAux = rnd[1];
        }
      }
    }
  }

  const presence = THREE.MathUtils.smoothstep(seedVal, 0.22, 0.42);
  const radius = 0.24 + 0.16 * fract01(seedVal * 17.3 + seedAux * 7.1);
  const normD = minD / Math.max(0.04, radius);

  const bowl = (1.0 - THREE.MathUtils.smoothstep(normD, 0.28, 0.90)) * presence;
  const rim = Math.exp(-Math.pow((normD - 0.96) * 5.4, 2)) * presence;
  const centralPeak =
    hasCentralPeak && seedAux > 0.45
      ? Math.exp(-Math.pow(normD * 5.2, 2)) * 0.42 * presence
      : 0.0;

  let ejecta = 0.0;
  if (hasCentralPeak && seedVal > 0.66 && normD > 0.85 && normD < 2.8) {
    const az = Math.atan2(minDy + minDz * 0.7, minDx - minDz * 0.5);
    const rayNoise = Math.sin(az * 7.0 + seedAux * 18.0) * Math.cos(az * 13.0 - seedVal * 11.0);
    const radialFade = 1.0 - THREE.MathUtils.smoothstep(normD, 0.95, 2.75);
    ejecta = Math.max(0, rayNoise * 0.5 + 0.5) * radialFade * presence;
  }

  const heightDelta = -bowl * 0.72 + rim * 0.54 + centralPeak;
  return { heightDelta, rim, ejecta };
}

export function getOrCreateMoonAtlasTexture(): THREE.DataTexture {
  if (cachedMoonAtlasTex) return cachedMoonAtlasTex;
  const SIZE = 256;
  const data = new Uint8Array(SIZE * SIZE * 4);
  const tilt = 0.22;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);

  for (let py = 0; py < SIZE; py++) {
    const rawNy = ((py + 0.5) / SIZE) * 2 - 1;
    for (let px = 0; px < SIZE; px++) {
      const rawNx = ((px + 0.5) / SIZE) * 2 - 1;
      const r2 = rawNx * rawNx + rawNy * rawNy;
      const idx = (py * SIZE + px) * 4;

      const invScale = r2 >= 1.0 ? 0.998 / Math.sqrt(r2) : 1.0;
      const nx = rawNx * invScale;
      const ny = rawNy * invScale;
      const nz = Math.sqrt(Math.max(0, 1.0 - nx * nx - ny * ny));

      const sx = nx * ct - ny * st;
      const sy = nx * st + ny * ct;
      const sz = nz;

      const warpX = moonFbm3D(sx * 1.4 + 3.1, sy * 1.4 - 1.2, sz * 1.4 + 0.7) - 0.5;
      const warpY = moonFbm3D(sx * 1.4 - 1.9, sy * 1.4 + 2.6, sz * 1.4 - 0.5) - 0.5;
      const mariaRaw = moonFbm3D(
        sx * 2.05 + 1.35 + warpX * 0.55,
        sy * 2.05 - 0.65 + warpY * 0.55,
        sz * 2.05 + 2.15
      );
      const mariaMask = THREE.MathUtils.smoothstep(mariaRaw, 0.47, 0.62);
      const ridgeTerrain = moonFbm3D(sx * 5.8 + 0.9, sy * 5.8 - 1.4, sz * 5.8 + 2.7);
      const fineRegolith = moonFbm3D(sx * 14.5 + 3.1, sy * 14.5 + 1.7, sz * 14.5 - 2.4);

      const c1 = evalMoonCraterCPU(sx + 0.8, sy + 0.3, sz + 1.1, 3.2, true);
      const c2 = evalMoonCraterCPU(sx + 2.4, sy - 1.2, sz + 0.5, 6.9, false);
      const c3 = evalMoonCraterCPU(sx - 1.3, sy + 2.1, sz - 0.8, 13.2, false);

      const baseElev = (1.0 - mariaMask * 0.55) * (0.45 + 0.35 * ridgeTerrain) + 0.14 * fineRegolith;
      const height = THREE.MathUtils.clamp(
        0.5 +
          (baseElev - 0.45) * 0.38 +
          c1.heightDelta * 0.28 +
          c2.heightDelta * 0.18 +
          c3.heightDelta * 0.10,
        0.02,
        0.99
      );

      const ejectaMask = THREE.MathUtils.clamp(c1.ejecta * 0.85 + c1.rim * 0.65 + c2.rim * 0.42, 0, 1);

      const highlandLum = 0.86 + 0.18 * fineRegolith + 0.08 * ridgeTerrain;
      const mariaLum = 0.40 * (0.80 + 0.28 * fineRegolith);
      let albedo =
        highlandLum +
        (mariaLum - highlandLum) * (mariaMask * 0.92) +
        0.16 * ejectaMask +
        0.09 * c3.rim -
        Math.max(0, -c1.heightDelta) * 0.08;
      albedo = THREE.MathUtils.clamp(albedo, 0.08, 1.0);

      data[idx] = Math.round(height * 255);
      data[idx + 1] = Math.round(THREE.MathUtils.clamp(mariaMask, 0, 1) * 255);
      data[idx + 2] = Math.round(ejectaMask * 255);
      data[idx + 3] = Math.round(albedo * 255);
    }
  }

  const tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedMoonAtlasTex = tex;
  return tex;
}

export const REALISTIC_MOON_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uMoonAtlasTex;
uniform float uMoonPhaseAngle;
uniform float uMoonIllumination;
uniform float uMoonElevation;
uniform float uDayFactor;
uniform float uOpacity;

varying vec2 vCenteredUv;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i);
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);
  return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
}

float microRegolithHeight(vec3 p) {
  float f1 = noise3D(p * 24.0);
  float f2 = noise3D(p * 52.0 + 7.3);
  return f1 * 0.62 + f2 * 0.38;
}

void main() {
  float dist = length(vCenteredUv);
  if (dist > 0.99 || uOpacity <= 0.002) discard;

  float moonRadius = 0.56;
  float rNorm = dist / moonRadius;

  float horizonWarmth = smoothstep(0.24, -0.02, uMoonElevation);
  vec3 moonTint = mix(vec3(0.98, 0.99, 1.0), vec3(1.0, 0.80, 0.56), horizonWarmth * 0.68);

  float outerDist = max(0.0, dist - moonRadius * 0.97);
  float haloStrength = mix(0.10, 1.0, clamp(uMoonIllumination, 0.0, 1.0)) * (1.0 - uDayFactor * 0.86);
  float halo = (exp(-outerDist * 10.5) * 0.24 + exp(-outerDist * 4.2) * 0.075)
             * smoothstep(0.99, 0.62, dist) * haloStrength;
  vec3 haloColor = mix(vec3(0.74, 0.85, 1.0), vec3(1.0, 0.78, 0.52), horizonWarmth * 0.55) * halo;

  if (rNorm >= 1.0) {
    float alphaOut = clamp(halo * uOpacity, 0.0, 1.0);
    if (alphaOut <= 0.002) discard;
    gl_FragColor = vec4(haloColor * uOpacity, alphaOut);
    return;
  }

  vec2 xy = vCenteredUv / moonRadius;
  float z = sqrt(max(0.0, 1.0 - dot(xy, xy)));
  vec3 N = normalize(vec3(xy, z));

  vec2 uvAtlas = xy * 0.5 + 0.5;
  vec4 atlas = texture2D(uMoonAtlasTex, uvAtlas);

  float texel = 1.0 / 256.0;
  float hL = texture2D(uMoonAtlasTex, uvAtlas - vec2(texel, 0.0)).r;
  float hR = texture2D(uMoonAtlasTex, uvAtlas + vec2(texel, 0.0)).r;
  float hD = texture2D(uMoonAtlasTex, uvAtlas - vec2(0.0, texel)).r;
  float hU = texture2D(uMoonAtlasTex, uvAtlas + vec2(0.0, texel)).r;

  float microC = microRegolithHeight(N);
  float microX = microRegolithHeight(normalize(N + vec3(0.018, 0.0, 0.0)));
  float microY = microRegolithHeight(normalize(N + vec3(0.0, 0.018, 0.0)));

  vec2 gradAtlas = vec2(hR - hL, hU - hD) * 4.8;
  vec2 gradMicro = vec2(microX - microC, microY - microC) * 1.4;
  vec2 totalGrad = gradAtlas + gradMicro;

  vec3 rawT = vec3(N.z, 0.0, -N.x);
  vec3 T = dot(rawT, rawT) > 1e-5 ? normalize(rawT) : vec3(1.0, 0.0, 0.0);
  vec3 B = cross(N, T);
  vec3 perturbedN = normalize(N - T * totalGrad.x - B * totalGrad.y);

  float maria = atlas.g;
  float ejecta = atlas.b;
  vec3 highlandColor = vec3(0.92, 0.94, 0.99);
  vec3 mariaColor = vec3(0.55, 0.60, 0.72);
  vec3 baseHue = mix(highlandColor, mariaColor, maria * 0.85);
  baseHue = mix(baseHue, vec3(0.99, 0.995, 1.0), ejecta * 0.42);
  vec3 albedo = baseHue * (atlas.a * (0.90 + 0.20 * microC));

  vec3 phaseSun = normalize(vec3(sin(uMoonPhaseAngle), 0.14 * sin(uMoonPhaseAngle), cos(uMoonPhaseAngle)));
  float ndl = max(0.0, dot(perturbedN, phaseSun));
  float macroNdl = dot(N, phaseSun);
  float terminatorMask = smoothstep(-0.045, 0.085, macroNdl);

  float ndv = max(0.09, N.z);
  float lommel = ndl / (ndl + ndv * 0.56 + 0.065);
  float oppositionBoost = 0.84 + 0.24 * pow(max(0.0, macroNdl), 0.45);
  float shading = lommel * 1.62 * oppositionBoost * terminatorMask;

  vec3 litMoon = albedo * moonTint * shading;

  float nightEarthshineFade = 1.0 - smoothstep(0.08, 0.46, uDayFactor);
  vec3 earthshine = albedo * vec3(0.065, 0.095, 0.175) * nightEarthshineFade;

  float discEdge = 1.0 - smoothstep(0.986, 1.0, rNorm);
  float litOpacity = clamp(terminatorMask * 1.25, 0.0, 1.0);
  float discAlpha = mix(nightEarthshineFade * 0.94, 1.0, litOpacity) * discEdge;

  vec3 discColor = (litMoon + earthshine) * discEdge;
  vec3 finalColor = mix(haloColor, discColor + haloColor * 0.24, discAlpha);
  float finalAlpha = clamp(max(discAlpha, halo) * uOpacity, 0.0, 1.0);

  gl_FragColor = vec4(finalColor, finalAlpha);
}
`;
