import * as THREE from 'three';

let sharedSmokeNoiseTex: THREE.DataTexture | null = null;
let sharedSmokeNoiseRefCount = 0;
let sharedSmokePlaneGeo: THREE.PlaneGeometry | null = null;
let sharedSmokePlaneRefCount = 0;

/**
 * Deterministic fast integer hash for seamless periodic noise generation.
 */
function hash2D(ix: number, iy: number, seed: number): number {
  const x = ix & 255;
  const y = iy & 255;
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/**
 * Tileable periodic 2D Value Noise with quintic C2 smoothing.
 */
function periodicValueNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;

  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);

  const x0 = ((ix % period) + period) % period;
  const y0 = ((iy % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;

  const a = hash2D(x0, y0, seed);
  const b = hash2D(x1, y0, seed);
  const c = hash2D(x0, y1, seed);
  const d = hash2D(x1, y1, seed);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/**
 * Tileable periodic 2D inverted Worley (cellular) noise for fluffy billowing smoke lobes.
 */
function periodicWorleyBillow(u: number, v: number, cells: number, seed: number): number {
  const x = u * cells;
  const y = v * cells;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;

  let minDistSq = 8.0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = (((ix + dx) % cells) + cells) % cells;
      const cy = (((iy + dy) % cells) + cells) % cells;
      const px = dx + hash2D(cx, cy, seed) - fx;
      const py = dy + hash2D(cx, cy, seed + 7919) - fy;
      const d2 = px * px + py * py;
      if (d2 < minDistSq) {
        minDistSq = d2;
      }
    }
  }
  const dist = Math.sqrt(minDistSq);
  return Math.max(0.0, Math.min(1.0, 1.0 - dist * 0.92));
}

/**
 * Returns a cached 128x128 seamless RGBA DataTexture encoding:
 * - R: 4-octave periodic FBM (macro smoke cloud density)
 * - G: 3-octave periodic Worley billow (cauliflower/cumulus smoke lobes)
 * - B: 4-octave high-frequency turbulent wisp detail
 * - A: Phase-shifted periodic FBM for domain warping
 *
 * Generated once on startup (< 2ms), occupies only 64 KB in GPU L1 cache.
 */
export function getSharedSmokeNoiseTexture(): THREE.DataTexture {
  if (sharedSmokeNoiseTex) return sharedSmokeNoiseTex;

  const size = 128;
  const data = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;

      // Channel R: 4-octave smooth FBM
      const fbmR =
        periodicValueNoise(u, v, 4, 101) * 0.50 +
        periodicValueNoise(u, v, 8, 202) * 0.25 +
        periodicValueNoise(u, v, 16, 303) * 0.15 +
        periodicValueNoise(u, v, 32, 404) * 0.10;

      // Channel G: 3-octave fluffy Worley billow lobes
      const worleyG =
        periodicWorleyBillow(u, v, 4, 505) * 0.55 +
        periodicWorleyBillow(u, v, 8, 606) * 0.30 +
        periodicWorleyBillow(u, v, 16, 707) * 0.15;

      // Channel B: High-frequency turbulent curl wisps
      const turbB =
        periodicValueNoise(u, v, 8, 808) * 0.45 +
        periodicValueNoise(u, v, 16, 909) * 0.35 +
        periodicValueNoise(u, v, 32, 1010) * 0.20;

      // Channel A: Orthogonal FBM for UV domain warping
      const warpA =
        periodicValueNoise(u + 0.37, v + 0.61, 4, 1111) * 0.55 +
        periodicValueNoise(u + 0.19, v + 0.83, 8, 1212) * 0.30 +
        periodicValueNoise(u + 0.71, v + 0.29, 16, 1313) * 0.15;

      const idx = (y * size + x) * 4;
      data[idx + 0] = Math.max(0, Math.min(255, Math.round(fbmR * 255)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(worleyG * 255)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(turbB * 255)));
      data[idx + 3] = Math.max(0, Math.min(255, Math.round(warpA * 255)));
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  tex.addEventListener('dispose', () => {
    if (sharedSmokeNoiseTex === tex) {
      sharedSmokeNoiseTex = null;
      sharedSmokeNoiseRefCount = 0;
    }
  });

  sharedSmokeNoiseTex = tex;
  return tex;
}

export function acquireSharedSmokeNoiseTexture(): THREE.DataTexture {
  const tex = getSharedSmokeNoiseTexture();
  sharedSmokeNoiseRefCount++;
  return tex;
}

export function releaseSharedSmokeNoiseTexture(): void {
  if (sharedSmokeNoiseRefCount > 0) {
    sharedSmokeNoiseRefCount--;
  }
  if (sharedSmokeNoiseRefCount === 0 && sharedSmokeNoiseTex) {
    const tex = sharedSmokeNoiseTex;
    sharedSmokeNoiseTex = null;
    tex.dispose();
  }
}

/**
 * Shared 4-vertex unit quad geometry (2 triangles per particle instead of 12 for a BoxGeometry).
 */
export function getSharedSmokePlaneGeometry(): THREE.PlaneGeometry {
  if (!sharedSmokePlaneGeo) {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.addEventListener('dispose', () => {
      if (sharedSmokePlaneGeo === geo) {
        sharedSmokePlaneGeo = null;
        sharedSmokePlaneRefCount = 0;
      }
    });
    sharedSmokePlaneGeo = geo;
  }
  return sharedSmokePlaneGeo;
}

export function acquireSharedSmokePlaneGeometry(): THREE.PlaneGeometry {
  const geo = getSharedSmokePlaneGeometry();
  sharedSmokePlaneRefCount++;
  return geo;
}

export function releaseSharedSmokePlaneGeometry(): void {
  if (sharedSmokePlaneRefCount > 0) {
    sharedSmokePlaneRefCount--;
  }
  if (sharedSmokePlaneRefCount === 0 && sharedSmokePlaneGeo) {
    const geo = sharedSmokePlaneGeo;
    sharedSmokePlaneGeo = null;
    geo.dispose();
  }
}

export function getSharedSmokeAssetStats(): {
  noiseTextureActive: boolean;
  noiseTextureRefCount: number;
  planeGeometryActive: boolean;
  planeGeometryRefCount: number;
} {
  return {
    noiseTextureActive: sharedSmokeNoiseTex !== null,
    noiseTextureRefCount: sharedSmokeNoiseRefCount,
    planeGeometryActive: sharedSmokePlaneGeo !== null,
    planeGeometryRefCount: sharedSmokePlaneRefCount,
  };
}

/**
 * Writes a single smoke particle's state directly into an InstancedMesh's Float32Array matrix buffer.
 * Zero Object3D/Quaternion/Matrix4 CPU overhead — the GPU Vertex Shader performs camera billboarding.
 *
 * Packed layout in instanceMatrix (16 floats):
 * - col0 (0..3):  worldX, worldY, worldZ, scale (scale <= 0 hides particle in vertex shader)
 * - col1 (4..7):  colorR, colorG, colorB, opacity
 * - col2 (8..11): rotationRad, lifeProgress (0..1), seed, underGlowStrength (0..1)
 * - col3 (12..15): glowR, glowG, glowB, stretchY
 */
export function writeSmokeParticleInstance(
  matArray: Float32Array,
  index: number,
  worldX: number,
  worldY: number,
  worldZ: number,
  scale: number,
  colorR: number,
  colorG: number,
  colorB: number,
  opacity: number,
  rotationRad: number,
  lifeProgress: number,
  seed: number,
  underGlowStrength: number,
  glowR: number,
  glowG: number,
  glowB: number,
  stretchY: number = 1.0
): void {
  const b = index * 16;
  matArray[b + 0] = worldX;
  matArray[b + 1] = worldY;
  matArray[b + 2] = worldZ;
  matArray[b + 3] = scale;

  matArray[b + 4] = colorR;
  matArray[b + 5] = colorG;
  matArray[b + 6] = colorB;
  matArray[b + 7] = opacity;

  matArray[b + 8] = rotationRad;
  matArray[b + 9] = lifeProgress;
  matArray[b + 10] = seed;
  matArray[b + 11] = underGlowStrength;

  matArray[b + 12] = glowR;
  matArray[b + 13] = glowG;
  matArray[b + 14] = glowB;
  matArray[b + 15] = stretchY;
}

/**
 * Marks a smoke particle instance slot as inactive (zero vertex/fragment cost).
 */
export function hideSmokeParticleInstance(matArray: Float32Array, index: number): void {
  const b = index * 16;
  matArray[b + 3] = 0.0;
  matArray[b + 7] = 0.0;
}

const realSmokeVertexShader = /* glsl */ `
precision highp float;
uniform float uTime;

out vec2 vLocalUv;
out vec2 vRotatedUv;
out vec3 vBaseColor;
out vec3 vGlowColor;
out float vOpacity;
out float vLife;
out float vSeed;
out float vGlowStrength;

void main() {
  vec4 col0 = instanceMatrix[0]; // (worldX, worldY, worldZ, scale)
  vec4 col1 = instanceMatrix[1]; // (colorR, colorG, colorB, opacity)
  vec4 col2 = instanceMatrix[2]; // (rotRad, lifeProgress, seed, glowStrength)
  vec4 col3 = instanceMatrix[3]; // (glowR, glowG, glowB, stretchY)

  float scale = col0.w;
  float opacity = col1.w;

  // Immediately clip inactive particles so GPU executes 0 fragment shader invocations
  if (scale <= 0.001 || opacity <= 0.001) {
    vLocalUv = vec2(0.0);
    vRotatedUv = vec2(0.0);
    vBaseColor = vec3(0.0);
    vGlowColor = vec3(0.0);
    vOpacity = 0.0;
    vLife = 1.0;
    vSeed = 0.0;
    vGlowStrength = 0.0;
    gl_Position = vec4(2.0, 2.0, 2.0, 0.0);
    return;
  }

  vec3 centerWorld = col0.xyz;
  float life = clamp(col2.y, 0.0, 1.0);
  float seed = col2.z;

  // GPU laminar buoyant thermal curl: zero CPU Math.sin/Math.cos overhead!
  float curlPhase = uTime * 2.1 + seed;
  vec3 curlOffset = vec3(
    sin(curlPhase) * (0.08 + life * 0.14),
    0.0,
    cos(curlPhase * 0.87) * (0.08 + life * 0.14)
  ) * life * 1.5;
  centerWorld += curlOffset;

  float rot = col2.x;
  float stretchY = max(0.5, col3.w);

  // Local coordinates in [-1, 1]
  vec2 quadPos = position.xy * 2.0;
  vLocalUv = quadPos;

  float s = sin(rot);
  float c = cos(rot);
  vec2 rotPos = vec2(
    quadPos.x * c - quadPos.y * s,
    quadPos.x * s + quadPos.y * c
  );
  vRotatedUv = rotPos * 0.5 + 0.5;

  // Camera-facing spherical billboard basis vectors extracted directly from viewMatrix
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);

  vec3 worldPos = centerWorld
    + camRight * (quadPos.x * scale * 0.5)
    + camUp    * (quadPos.y * scale * 0.5 * stretchY);

  vBaseColor = col1.rgb;
  vOpacity = opacity;
  vLife = clamp(col2.y, 0.0, 1.0);
  vSeed = col2.z;
  vGlowStrength = clamp(col2.w, 0.0, 1.5);
  vGlowColor = col3.rgb;

  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const realSmokeFragmentShader = /* glsl */ `
precision highp float;

uniform sampler2D uSmokeTex;
uniform float uTime;

in vec2 vLocalUv;
in vec2 vRotatedUv;
in vec3 vBaseColor;
in vec3 vGlowColor;
in float vOpacity;
in float vLife;
in float vSeed;
in float vGlowStrength;

out vec4 fragColor;

void main() {
  // 1. Fast circular bounds discard
  float r2 = dot(vLocalUv, vLocalUv);
  if (r2 > 1.0 || vOpacity <= 0.002) {
    discard;
  }

  float r = sqrt(r2);

  // 2. Per-puff unique spatial phase so no two puffs ever look identical
  vec2 seedOffset = vec2(fract(vSeed * 0.1731), fract(vSeed * 0.3183));

  // Primary lookup: macro FBM (R), Worley billow lobes (G), and domain warp (A)
  vec2 uv1 = vRotatedUv * 0.52 + seedOffset + vec2(0.0, -uTime * 0.038 - vLife * 0.16);
  vec4 t1 = texture(uSmokeTex, uv1);

  // Domain-warped secondary lookup: fine curling wisps & rolling internal turbulence
  vec2 warp = (vec2(t1.a, t1.r) - 0.5) * (0.24 + 0.18 * vLife);
  vec2 uv2 = vRotatedUv * 0.96 - seedOffset * 1.37 + warp + vec2(uTime * 0.028, -uTime * 0.062 - vLife * 0.22);
  vec4 t2 = texture(uSmokeTex, uv2);

  // Combine macro FBM, fluffy Worley cauliflower lobes, and fine turbulent curl
  float macroBillow = t1.r * 0.44 + t1.g * 0.36 + t2.g * 0.20;
  float fineWisp = t2.b * 0.65 + t2.r * 0.35;

  // 3. Organic, ragged smoke silhouette distortion (never circular or blocky)
  float edgePerturb = (macroBillow - 0.48) * (0.44 + 0.22 * vLife) + (fineWisp - 0.5) * 0.18;
  float distortedR = r - edgePerturb;
  float radialEnvelope = 1.0 - smoothstep(0.14, 0.94, distortedR);
  if (radialEnvelope <= 0.004) {
    discard;
  }

  // 4. Natural volumetric erosion as the smoke ages & dissipates into thin wisps
  float erosionThreshold = vLife * vLife * 0.44;
  float cloudShape = macroBillow * 0.72 + fineWisp * 0.28;
  float erodedDensity = smoothstep(erosionThreshold, erosionThreshold + 0.52, cloudShape * (0.65 + 0.55 * radialEnvelope));

  float finalAlpha = erodedDensity * radialEnvelope * vOpacity;
  if (finalAlpha < 0.006) {
    discard;
  }

  // 5. 3D Volumetric Self-Shadowing & Billow Normal Relief
  // Top & outer billowing folds catch ambient light; inner folds & underside have realistic depth
  float lobeRelief = (t1.g - t2.r) * 0.55 + (macroBillow - 0.45) * 0.50;
  float topLight = clamp(vLocalUv.y * 0.42 + 0.54 + lobeRelief * 0.48, 0.0, 1.0);
  float rimScatter = smoothstep(0.35, 0.92, r) * (1.0 - erodedDensity * 0.45) * 0.24;

  // Ambient occlusion inside deep smoke folds
  float foldShade = mix(0.64, 1.22, topLight) + rimScatter;
  vec3 smokeCol = vBaseColor * foldShade;

  // 6. Subsurface Fire / Magma / Sulfur Thermal Under-Glow
  if (vGlowStrength > 0.005) {
    // Illuminates the lower underside and thinner inner fissures of the smoke plume
    float bottomMask = smoothstep(0.55, -0.75, vLocalUv.y);
    float innerFissure = clamp(1.0 - erodedDensity * 0.65 + (t2.r - 0.45) * 0.5, 0.2, 1.0);
    float glowFactor = vGlowStrength * (bottomMask * 0.75 + 0.25) * innerFissure;
    smokeCol = mix(smokeCol, vGlowColor, clamp(glowFactor * 0.68, 0.0, 0.85));
    smokeCol += vGlowColor * (glowFactor * 0.32);
  }

  fragColor = vec4(smokeCol, clamp(finalAlpha, 0.0, 0.92));
}
`;

/**
 * Creates a GPU-accelerated volumetric smoke ShaderMaterial for use with InstancedMesh.
 */
export function createRealSmokeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: realSmokeVertexShader,
    fragmentShader: realSmokeFragmentShader,
    defines: {
      USE_INSTANCING: '',
    },
    uniforms: {
      uSmokeTex: { value: getSharedSmokeNoiseTexture() },
      uTime: { value: 0.0 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });
}
