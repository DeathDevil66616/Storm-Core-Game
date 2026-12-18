import {
  VOLUMETRIC_FOG_3D_PARS_GLSL,
  VOLUMETRIC_FOG_3D_FUNCTIONS_GLSL,
} from '../../world/VolumetricFogSystem';

export const MIST_SHELL_VERTEX_SHADER = /* glsl */ `
precision highp float;

uniform vec3 uFog3DCameraPos;
uniform float uShellOuterRadius;

out vec3 vRayDir;

void main() {
  vec3 worldPos = uFog3DCameraPos + position * uShellOuterRadius;
  vRayDir = worldPos - uFog3DCameraPos;
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

export const MIST_SHELL_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
precision highp sampler3D;

layout(location = 0) out highp vec4 pc_fragColor;
#define gl_FragColor pc_fragColor

in vec3 vRayDir;

uniform sampler3D uNoiseTexture3D;
uniform vec4 uShellSlab;

${VOLUMETRIC_FOG_3D_PARS_GLSL}
${VOLUMETRIC_FOG_3D_FUNCTIONS_GLSL}

void main() {
  float subFade = 1.0 - clamp(uFog3DParams.w, 0.0, 1.0);
  if (uFog3DEnabled < 0.5 || uFog3DDensity <= 0.001 || subFade <= 0.005) {
    discard;
  }

  float rayLen = length(vRayDir);
  if (rayLen <= 0.0001) {
    discard;
  }
  vec3 rayDir = vRayDir / rayLen;

  float ign = fract(vf3dIGN(gl_FragCoord.xy) + uShellSlab.w * 0.381966);
  float sampleDist = mix(uShellSlab.x, uShellSlab.y, ign);
  vec3 samplePos = uFog3DCameraPos + rayDir * sampleDist;

  float floorY = uFog3DMistAnchor.x;
  float ceilingY = uFog3DMistAnchor.y;
  float anchorY = uFog3DMistAnchor.z;
  if (samplePos.y < floorY || samplePos.y > ceilingY) {
    discard;
  }

  float bottomFade = smoothstep(floorY, floorY + 7.5, samplePos.y);
  float topFade = smoothstep(ceilingY, ceilingY - 13.0, samplePos.y);
  float dh = max(0.0, samplePos.y - anchorY);
  float altDensity = exp(-dh * uFog3DFalloff * 1.15);

  float groundPool = 0.0;
  if (uFog3DGroundMist > 0.5) {
    float lowMask = smoothstep(anchorY + 12.0, anchorY - 9.0, samplePos.y);
    groundPool = lowMask * uFog3DParams.z * 0.38;
  }

  float vertEnv = bottomFade * topFade * clamp(altDensity * 0.80 + groundPool, 0.0, 1.35);
  if (vertEnv <= 0.008) {
    discard;
  }

  float R = max(32.0, uFog3DHorizonBounds.z);
  float horizDist = length(samplePos.xz - uFog3DCameraPos.xz);
  float outerFeather = smoothstep(R * 0.995, R * 0.89, horizDist);
  if (outerFeather <= 0.005) {
    discard;
  }

  float nearLensFade = smoothstep(1.15, 2.75, sampleDist);
  float edgeAmplify = smoothstep(R * 0.32, R * 0.86, horizDist);
  float radialDensity = mix(0.28, 1.72, edgeAmplify) * outerFeather * nearLensFade;

  vec3 uvw1 = samplePos * vec3(0.016, 0.034, 0.016) + vec3(uFog3DWindOffset.x * 0.48, uFog3DTime * 0.004, uFog3DWindOffset.y * 0.48);
  vec4 n1 = texture(uNoiseTexture3D, uvw1);
  float rawShape = n1.r * 0.62 + n1.g * 0.38;

  float minThresh = mix(0.42, 0.22, edgeAmplify);
  float maxThresh = mix(0.84, 0.72, edgeAmplify);
  float mistPocket = smoothstep(minThresh, maxThresh, rawShape);
  if (mistPocket <= 0.01) {
    discard;
  }

  float rdScale = 115.0 / max(48.0, R);
  float slabLen = max(1.0, uShellSlab.z);
  float sigma = vertEnv * radialDensity * mistPocket * uFog3DDensity * 0.0145 * rdScale;
  float alpha = clamp((1.0 - exp(-sigma * slabLen)) * subFade, 0.0, 0.72);
  if (alpha <= 0.004) {
    discard;
  }

  vec3 rawMist = mix(uFog3DBaseColor, uFog3DInScatterColor, 0.26 + 0.38 * n1.g);
  float mistLuma = dot(rawMist, vec3(0.2126, 0.7152, 0.0722));
  vec3 neutralGreyMist = vec3(mistLuma * 0.88, mistLuma * 0.96, mistLuma * 1.08);
  float greyMix = clamp(0.35 + groundPool * 0.45 + edgeAmplify * 0.18, 0.0, 0.74);
  vec3 mistCol = mix(rawMist, neutralGreyMist, greyMix);

  if (uFog3DSunScattering > 0.5) {
    float cosTheta = dot(rayDir, uFog3DSunDir);
    float hg = vf3dHenyeyGreenstein(cosTheta, clamp(uFog3DParams.y, 0.25, 0.80));
    float scatterW = clamp(hg * 0.42, 0.0, 0.60);
    mistCol += uFog3DSunColor * scatterW * (0.25 + 0.42 * (1.0 - n1.b));
  }

  gl_FragColor = vec4(mistCol, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const GOD_RAYS_VERTEX_SHADER = /* glsl */ `
precision highp float;
uniform float uClipDepth;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, uClipDepth, 1.0);
}
`;

export const GOD_RAYS_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
layout(location = 0) out highp vec4 pc_fragColor;
#define gl_FragColor pc_fragColor

in vec2 vUv;

uniform vec2 uSunScreenUv;
uniform vec3 uSunBeamColor;
uniform float uAspect;
uniform float uStrength;
uniform float uTime;

float rayHash(float n) {
  return fract(sin(n) * 43758.5453123);
}

float rayNoise(float x) {
  float i = floor(x);
  float f = fract(x);
  float u = f * f * (3.0 - 2.0 * f);
  return mix(rayHash(i), rayHash(i + 1.0), u);
}

void main() {
  if (uStrength <= 0.002) {
    discard;
  }
  vec2 delta = (vUv - uSunScreenUv);
  delta.x *= uAspect;
  float dist = length(delta);
  if (dist > 1.45) {
    discard;
  }

  float angle = atan(delta.y, delta.x);
  float shaft1 = rayNoise(angle * 7.5 + uTime * 0.06);
  float shaft2 = rayNoise(angle * 17.0 - uTime * 0.09 + 11.3);
  float shaft3 = rayNoise(angle * 31.0 + uTime * 0.04 + 27.1);
  float shaftPattern = smoothstep(0.32, 0.92, shaft1 * 0.52 + shaft2 * 0.32 + shaft3 * 0.16);

  float radialCore = exp(-dist * 3.1);
  float radialShaft = exp(-dist * 1.65) * (0.28 + 0.72 * shaftPattern);
  float edgeFade = smoothstep(1.42, 0.45, dist);

  float beam = (radialCore * 0.34 + radialShaft * 0.85) * edgeFade * uStrength;
  if (beam <= 0.002) {
    discard;
  }

  gl_FragColor = vec4(uSunBeamColor * beam, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
