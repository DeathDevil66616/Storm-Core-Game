import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  CAMPFIRE_LOGS,
  CAMPFIRE_STONE_RING,
  getCampfireEmberTexture,
  getCampfireLogTexture,
  getCampfireStoneTexture,
} from '../../world/structures/CampfireStructure';
import { composePartMatrix, mergeTransformedGeometries } from '../../world/structures/StructureBatchUtils';
import { PerformanceProfiler } from '../../utils/PerformanceProfiler';

export interface CampfireMesh3DProps {
  position?: [number, number, number];
  rotationY?: number;
  scale?: number;
  withLight?: boolean;
  withSmoke?: boolean;
  lightIntensity?: number;
  lightDistance?: number;
}

export interface SparkParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  spiralSpeed: number;
  spiralRadius: number;
  phase: number;
}

export interface SmokeVoxel {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  baseSize: number;
  phase: number;
}

const FLAME_VERTEX_SHADER = /* glsl */ `
attribute float aSeed;
attribute float aIntensity;
attribute vec2 aPixelGrid;

varying vec2 vUv;
varying float vSeed;
varying float vIntensity;
varying vec2 vPixelGrid;

void main() {
  vUv = uv;
  vSeed = aSeed;
  vIntensity = aIntensity;
  vPixelGrid = aPixelGrid;
  vec4 localPos = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    localPos = instanceMatrix * localPos;
  #endif
  gl_Position = projectionMatrix * modelViewMatrix * localPos;
}
`;

const FLAME_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform float uCoreMode; // 0.0 = opaque pixelated flame body, 1.0 = incandescent inner pixel core

varying vec2 vUv;
varying float vSeed;
varying float vIntensity;
varying vec2 vPixelGrid;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float cellFbm(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  for (int i = 0; i < 3; i++) {
    v += a * valueNoise(p);
    p = p * 2.03 + vec2(9.2, 5.7);
    a *= 0.5;
  }
  return v;
}

void main() {
  // Snap strictly onto discrete pixel-art grid cells (never smooth bilinear blur)
  vec2 cell = floor(vUv * vPixelGrid);
  vec2 pUv = (cell + 0.5) / vPixelGrid;

  float x = pUv.x;
  float y = clamp(pUv.y, 0.0, 1.0);
  float xSigned = (x - 0.5) * 2.0;

  // Keep discrete margins inside quad bounds so pixel silhouette never clips against rectangle edges
  if (abs(xSigned) > 0.90 || y > 0.96) discard;

  // Quantized discrete simulation ticks (~15 fps cellular morphing) so pixel silhouette cleanly steps & reshapes
  float tick = floor(uTime * 15.0 + vSeed * 3.7);
  float qt = tick / 15.0;

  // Dynamic morphology: 3 independent licking tongues whose centers, widths, and reach evolve independently
  float nCenter = valueNoise(vec2(qt * 2.1 + vSeed * 1.3, 1.7));
  float nLeft   = valueNoise(vec2(qt * 2.6 + vSeed * 3.1, 4.9));
  float nRight  = valueNoise(vec2(qt * 2.4 + vSeed * 5.2, 8.3));
  float nMorph  = valueNoise(vec2(qt * 1.4 + vSeed * 7.7, 12.1));

  // Tongue positions shift organically so flame can split into twin peaks, lean left/right, or surge centrally
  float mainX  = (nCenter - 0.5) * 0.24;
  float leftX  = -0.34 - (nLeft - 0.5) * 0.22;
  float rightX =  0.34 + (nRight - 0.5) * 0.22;

  float mainReach  = 0.72 + nCenter * 0.24;
  float leftReach  = 0.36 + nLeft * 0.44;
  float rightReach = 0.36 + nRight * 0.44;

  // Taper and breathe dynamically per tongue
  float mainDist  = abs(xSigned - mainX) / mix(0.68, 0.16, clamp(y / mainReach, 0.0, 1.0));
  float leftDist  = abs(xSigned - leftX) / mix(0.46, 0.11, clamp(y / leftReach, 0.0, 1.0));
  float rightDist = abs(xSigned - rightX) / mix(0.46, 0.11, clamp(y / rightReach, 0.0, 1.0));

  float tongueMain  = max(0.0, 1.0 - mainDist) * smoothstep(mainReach + 0.05, mainReach * 0.30, y);
  float tongueLeft  = max(0.0, 1.0 - leftDist) * smoothstep(leftReach + 0.04, leftReach * 0.25, y);
  float tongueRight = max(0.0, 1.0 - rightDist) * smoothstep(rightReach + 0.04, rightReach * 0.25, y);

  // Combine wide hearth base with morphing upper tongues
  float baseBowl = smoothstep(0.0, 0.12, y + (1.0 - abs(xSigned)) * 0.08) * (1.0 - smoothstep(0.32, 0.62, y)) * max(0.0, 1.0 - abs(xSigned) * 1.06);
  float bodyEnvelope = max(baseBowl, max(tongueMain, max(tongueLeft, tongueRight)));

  // Discrete upward-advecting pixel turbulence so individual pixels ignite, split, and carve voids
  float riseSteps = floor(uTime * 19.0 + vSeed * 4.0);
  vec2 turbCoord = vec2(cell.x * 0.31 + vSeed * 4.7, (cell.y - riseSteps * 0.72) * 0.27);
  float turb = cellFbm(turbCoord);
  float sparkle = hash21(vec2(cell.x + floor(riseSteps * 0.5), cell.y - riseSteps));

  // Carve & reshape silhouette per pixel
  float carveStrength = mix(0.20, 0.56, pow(y, 0.85)) * (0.82 + nMorph * 0.38);
  float pixelEnergy = bodyEnvelope + (turb - 0.44) * carveStrength;

  // Detached rising pixel embers/flamelets popping off the crown
  float detachZone = smoothstep(0.44, 0.72, y) * (1.0 - smoothstep(0.84, 0.96, y));
  float detachedPixel = step(0.865, sparkle) * step(abs(xSigned), 0.58) * detachZone * 0.62;

  float heat = max(pixelEnergy, detachedPixel);
  float threshold = mix(0.42, 0.48, uCoreMode);
  if (heat < threshold) discard;

  // Compute crisp stepped thermal bands for authentic pixel-art fire look
  float centerHeat = max(0.0, 1.0 - abs(xSigned - mainX * 0.5) * 1.45) * (1.0 - smoothstep(0.08, 0.66, y));
  float temp = clamp((heat - threshold) * 1.55 + centerHeat * 0.62 + (turb - 0.5) * 0.18, 0.0, 1.0);

  vec3 colCrimson = vec3(0.66, 0.07, 0.01);
  vec3 colOrange  = vec3(0.98, 0.33, 0.02);
  vec3 colGold    = vec3(1.00, 0.72, 0.09);
  vec3 colYellow  = vec3(1.00, 0.92, 0.34);
  vec3 colWhite   = vec3(1.00, 0.99, 0.84);

  // Quantized color palette stepping per pixel cell
  vec3 col = colCrimson;
  if (temp > 0.20) col = colOrange;
  if (temp > 0.45) col = colGold;
  if (temp > 0.70) col = colYellow;
  if (temp > 0.88) col = colWhite;

  float alpha = uCoreMode > 0.5 ? 0.82 : 0.98;
  gl_FragColor = vec4(col * vIntensity, alpha);
}
`;

const HALO_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 localPos = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    localPos = instanceMatrix * localPos;
  #endif
  gl_Position = projectionMatrix * modelViewMatrix * localPos;
}
`;

const HALO_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
varying vec2 vUv;

void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  float pulse = 0.90 + sin(uTime * 8.4) * 0.06 + cos(uTime * 13.7) * 0.04;
  float glow = exp(-r * r * 3.8) * 0.38 * pulse;
  vec3 col = mix(vec3(1.0, 0.36, 0.05), vec3(1.0, 0.78, 0.25), exp(-r * r * 6.5));
  gl_FragColor = vec4(col * glow, glow);
}
`;

interface FlameSheetConfig {
  pos: [number, number, number];
  rotY: number;
  scaleX: number;
  scaleY: number;
  seed: number;
  coreMode: number;
  intensity: number;
  grid: [number, number];
}

const FLAME_SHEETS: readonly FlameSheetConfig[] = [
  // Rich opaque pixelated fire body sheets (crisp morphing voxel-style silhouette from every angle)
  { pos: [0, 0.49, 0], rotY: 0.0, scaleX: 0.72, scaleY: 0.94, seed: 1.1, coreMode: 0, intensity: 1.08, grid: [20, 28] },
  { pos: [0, 0.49, 0], rotY: Math.PI * 0.5, scaleX: 0.70, scaleY: 0.90, seed: 2.7, coreMode: 0, intensity: 1.06, grid: [20, 28] },
  { pos: [0.02, 0.45, -0.02], rotY: Math.PI * 0.25, scaleX: 0.62, scaleY: 0.82, seed: 4.3, coreMode: 0, intensity: 1.05, grid: [18, 24] },
  // Incandescent inner pixel core tongues
  { pos: [0, 0.44, 0.01], rotY: Math.PI * 0.12, scaleX: 0.56, scaleY: 0.82, seed: 5.9, coreMode: 1, intensity: 1.24, grid: [18, 24] },
  { pos: [-0.02, 0.43, 0], rotY: -Math.PI * 0.36, scaleX: 0.54, scaleY: 0.80, seed: 7.4, coreMode: 1, intensity: 1.20, grid: [18, 24] },
  { pos: [0.02, 0.38, 0.02], rotY: Math.PI * 0.68, scaleX: 0.46, scaleY: 0.68, seed: 9.2, coreMode: 1, intensity: 1.26, grid: [16, 22] },
];

const EMBER_COALS: readonly {
  pos: [number, number, number];
  rot: [number, number, number];
  size: [number, number, number];
  phase: number;
}[] = [
  { pos: [-0.09, 0.09, 0.07], rot: [0.22, 0.5, 0.12], size: [0.11, 0.06, 0.09], phase: 0.0 },
  { pos: [0.10, 0.09, -0.05], rot: [-0.14, 0.9, 0.22], size: [0.10, 0.06, 0.11], phase: 1.8 },
  { pos: [0.01, 0.10, 0.10], rot: [0.18, -0.4, 0.28], size: [0.09, 0.055, 0.09], phase: 3.1 },
  { pos: [-0.05, 0.095, -0.09], rot: [-0.25, 0.3, -0.18], size: [0.10, 0.055, 0.085], phase: 4.7 },
];

export const CAMPFIRE_SMOKE_COUNT = 18;
export const CAMPFIRE_SPARK_COUNT = 18;

export const SPARK_PALETTE_COLORS: readonly [THREE.Color, THREE.Color, THREE.Color] = [
  new THREE.Color('#fef08a'),
  new THREE.Color('#fb923c'),
  new THREE.Color('#f97316'),
];

export interface SharedCampfireAssets {
  stonesGeo: THREE.BufferGeometry;
  stonesMat: THREE.MeshStandardMaterial;
  emberGeo: THREE.BufferGeometry;
  emberMat: THREE.MeshStandardMaterial;
  coalsGeo: THREE.BufferGeometry;
  coalsMat: THREE.MeshStandardMaterial;
  logsGeo: THREE.BufferGeometry;
  logsMat: THREE.MeshStandardMaterial;
  halosGeo: THREE.BufferGeometry;
  haloMat: THREE.ShaderMaterial;
  flameBodyGeo: THREE.BufferGeometry;
  flameBodyMat: THREE.ShaderMaterial;
  flameCoreGeo: THREE.BufferGeometry;
  flameCoreMat: THREE.ShaderMaterial;
  sparkGeo: THREE.BufferGeometry;
  sparkMat: THREE.MeshBasicMaterial;
  smokeGeo: THREE.BufferGeometry;
  smokeBaseMat: THREE.MeshLambertMaterial;
  sharedTimeUniform: { value: number };
  lastUpdatedTime: number;
  updateTime: (t: number) => void;
}

let _sharedCampfireAssets: SharedCampfireAssets | null = null;
let _sharedCampfireRefCount = 0;

export function getSharedCampfireAssets(): SharedCampfireAssets {
  if (_sharedCampfireAssets) return _sharedCampfireAssets;

  const stoneTex = getCampfireStoneTexture();
  const logTex = getCampfireLogTexture();
  const emberTex = getCampfireEmberTexture();
  const sharedTimeUniform = { value: 0 };

  // 1. Merged stone ring (9 stones -> 1 BufferGeometry + baked linear vertex colors)
  const stoneParts = CAMPFIRE_STONE_RING.map((st) => {
    const cr = Math.round(st.shade * 255);
    const cg = Math.round(st.shade * 0.98 * 255);
    const cb = Math.round(st.shade * 0.96 * 255);
    return {
      geometry: new THREE.BoxGeometry(st.width, st.height, st.depth),
      matrix: composePartMatrix(
        [Math.cos(st.angle) * st.radius, st.height * 0.46, Math.sin(st.angle) * st.radius],
        [st.tiltX, -st.angle + 0.2, st.tiltZ]
      ),
      color: new THREE.Color(`rgb(${cr}, ${cg}, ${cb})`),
    };
  });
  const stonesGeo = mergeTransformedGeometries(stoneParts, { includeColors: true });
  for (let i = 0; i < stoneParts.length; i++) stoneParts[i].geometry.dispose();
  const stonesMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.04,
  });

  // 2. Inner ash & live glowing ember mound
  const emberGeo = new THREE.CylinderGeometry(0.35, 0.39, 0.09, 10);
  emberGeo.translate(0, 0.045, 0);
  emberGeo.computeBoundingBox();
  emberGeo.computeBoundingSphere();
  const emberMat = new THREE.MeshStandardMaterial({
    map: emberTex,
    emissive: '#ff4e00',
    emissiveMap: emberTex,
    emissiveIntensity: 1.75,
    roughness: 0.88,
  });

  // 3. Merged pulsing charcoal embers (4 boxes -> 1 BufferGeometry with per-coal phase & emissive color)
  const coalParts = EMBER_COALS.map((coal, idx) => {
    const eCol = new THREE.Color(idx % 2 === 0 ? '#ff5e00' : '#ff8811');
    return {
      geometry: new THREE.BoxGeometry(coal.size[0], coal.size[1], coal.size[2]),
      matrix: composePartMatrix(coal.pos, coal.rot),
      scalarAttributes: { aCoalPhase: coal.phase },
      vec3Attributes: { aCoalEmissive: [eCol.r, eCol.g, eCol.b] as [number, number, number] },
    };
  });
  const coalsGeo = mergeTransformedGeometries(coalParts, {
    scalarAttrNames: ['aCoalPhase'],
    vec3AttrNames: ['aCoalEmissive'],
  });
  for (let i = 0; i < coalParts.length; i++) coalParts[i].geometry.dispose();
  const coalsMat = new THREE.MeshStandardMaterial({
    color: '#3b1608',
    emissive: '#ffffff',
    emissiveIntensity: 1.0,
    roughness: 0.74,
  });
  coalsMat.customProgramCacheKey = () => 'campfire-coals-batched-v1';
  coalsMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedTimeUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aCoalPhase;
attribute vec3 aCoalEmissive;
varying float vCoalPhase;
varying vec3 vCoalEmissive;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vCoalPhase = aCoalPhase;
vCoalEmissive = aCoalEmissive;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
varying float vCoalPhase;
varying vec3 vCoalEmissive;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
float coalPulse = 2.05 + sin(uTime * 4.6 + vCoalPhase) * 0.55 + cos(uTime * 8.3 + vCoalPhase) * 0.25;
totalEmissiveRadiance = vCoalEmissive * coalPulse;`
      );
  };

  // 4. Merged crossed oak firewood logs (4 logs -> 1 BufferGeometry)
  const logParts = CAMPFIRE_LOGS.map((lg) => ({
    geometry: new THREE.BoxGeometry(lg.size[0], lg.size[1], lg.size[2]),
    matrix: composePartMatrix(lg.pos, lg.rot),
  }));
  const logsGeo = mergeTransformedGeometries(logParts);
  for (let i = 0; i < logParts.length; i++) logParts[i].geometry.dispose();
  const logsMat = new THREE.MeshStandardMaterial({
    map: logTex,
    emissive: '#ff3d00',
    emissiveIntensity: 0.28,
    roughness: 0.9,
  });

  // 5. Merged warm radial heat glow halos (2 crossed planes -> 1 BufferGeometry)
  const baseHaloPlane = new THREE.PlaneGeometry(1.55, 1.55);
  const halosGeo = mergeTransformedGeometries([
    { geometry: baseHaloPlane, matrix: composePartMatrix([0, 0.44, 0], [0, 0, 0]) },
    { geometry: baseHaloPlane, matrix: composePartMatrix([0, 0.44, 0], [0, Math.PI * 0.5, 0]) },
  ]);
  baseHaloPlane.dispose();
  const haloMat = new THREE.ShaderMaterial({
    uniforms: { uTime: sharedTimeUniform },
    vertexShader: HALO_VERTEX_SHADER,
    fragmentShader: HALO_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });

  // 6. Merged procedural shader flames split strictly by blending mode (NormalBlending vs AdditiveBlending)
  const baseFlamePlane = new THREE.PlaneGeometry(1, 1);
  const bodyParts = FLAME_SHEETS.filter((s) => s.coreMode < 0.5).map((fl) => ({
    geometry: baseFlamePlane,
    matrix: composePartMatrix(fl.pos, [0, fl.rotY, 0], [fl.scaleX, fl.scaleY, 1]),
    scalarAttributes: { aSeed: fl.seed, aIntensity: fl.intensity },
    vec2Attributes: { aPixelGrid: fl.grid },
  }));
  const coreParts = FLAME_SHEETS.filter((s) => s.coreMode > 0.5).map((fl) => ({
    geometry: baseFlamePlane,
    matrix: composePartMatrix(fl.pos, [0, fl.rotY, 0], [fl.scaleX, fl.scaleY, 1]),
    scalarAttributes: { aSeed: fl.seed, aIntensity: fl.intensity },
    vec2Attributes: { aPixelGrid: fl.grid },
  }));
  const flameBodyGeo = mergeTransformedGeometries(bodyParts, {
    scalarAttrNames: ['aSeed', 'aIntensity'],
    vec2AttrNames: ['aPixelGrid'],
  });
  const flameCoreGeo = mergeTransformedGeometries(coreParts, {
    scalarAttrNames: ['aSeed', 'aIntensity'],
    vec2AttrNames: ['aPixelGrid'],
  });
  baseFlamePlane.dispose();

  const flameBodyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedTimeUniform,
      uCoreMode: { value: 0.0 },
    },
    vertexShader: FLAME_VERTEX_SHADER,
    fragmentShader: FLAME_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    toneMapped: false,
  });

  const flameCoreMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedTimeUniform,
      uCoreMode: { value: 1.0 },
    },
    vertexShader: FLAME_VERTEX_SHADER,
    fragmentShader: FLAME_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });

  // 7. Shared unit cube for instanced ember sparks
  const sparkGeo = new THREE.BoxGeometry(1, 1, 1);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
  });

  // 8. Shared unit cube + custom-opacity instanced material for smoke voxels
  const smokeGeo = new THREE.BoxGeometry(1, 1, 1);
  const smokeBaseMat = new THREE.MeshLambertMaterial({
    color: '#cfc8c2',
    transparent: true,
    opacity: 1.0,
    depthWrite: false,
  });
  smokeBaseMat.customProgramCacheKey = () => 'campfire-smoke-instanced-v1';
  smokeBaseMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aInstanceOpacity;
varying float vInstanceOpacity;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vInstanceOpacity = aInstanceOpacity;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vInstanceOpacity;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
diffuseColor.a *= vInstanceOpacity;`
      );
  };

  const assets: SharedCampfireAssets = {
    stonesGeo,
    stonesMat,
    emberGeo,
    emberMat,
    coalsGeo,
    coalsMat,
    logsGeo,
    logsMat,
    halosGeo,
    haloMat,
    flameBodyGeo,
    flameBodyMat,
    flameCoreGeo,
    flameCoreMat,
    sparkGeo,
    sparkMat,
    smokeGeo,
    smokeBaseMat,
    sharedTimeUniform,
    lastUpdatedTime: -1,
    updateTime(t: number) {
      if (this.lastUpdatedTime === t) return;
      this.lastUpdatedTime = t;
      this.sharedTimeUniform.value = t;
      this.emberMat.emissiveIntensity =
        1.75 + Math.sin(t * 5.2) * 0.38 + Math.cos(t * 9.1) * 0.2;
    },
  };

  _sharedCampfireAssets = assets;
  return assets;
}

export function acquireSharedCampfireAssets(): SharedCampfireAssets {
  const assets = getSharedCampfireAssets();
  _sharedCampfireRefCount++;
  return assets;
}

export function releaseSharedCampfireAssets(): void {
  if (_sharedCampfireRefCount > 0) {
    _sharedCampfireRefCount--;
  }
  if (_sharedCampfireRefCount === 0) {
    disposeSharedCampfireAssets();
  }
}

export function getSharedCampfireAssetRefCount(): number {
  return _sharedCampfireRefCount;
}

export function disposeSharedCampfireAssets(): void {
  if (!_sharedCampfireAssets) return;
  const a = _sharedCampfireAssets;
  a.stonesGeo.dispose();
  a.stonesMat.dispose();
  a.emberGeo.dispose();
  a.emberMat.dispose();
  a.coalsGeo.dispose();
  a.coalsMat.dispose();
  a.logsGeo.dispose();
  a.logsMat.dispose();
  a.halosGeo.dispose();
  a.haloMat.dispose();
  a.flameBodyGeo.dispose();
  a.flameBodyMat.dispose();
  a.flameCoreGeo.dispose();
  a.flameCoreMat.dispose();
  a.sparkGeo.dispose();
  a.sparkMat.dispose();
  a.smokeGeo.dispose();
  a.smokeBaseMat.dispose();
  _sharedCampfireAssets = null;
  _sharedCampfireRefCount = 0;
}

export function createInitialSparks(): SparkParticle[] {
  return Array.from({ length: CAMPFIRE_SPARK_COUNT }, (_, i) => ({
    x: ((i % 4) - 1.5) * 0.1,
    y: 0.2 + (i / CAMPFIRE_SPARK_COUNT) * 0.95,
    z: (((i + 2) % 4) - 1.5) * 0.1,
    vx: Math.sin(i * 2.1) * 0.1,
    vy: 0.56 + (i % 5) * 0.12,
    vz: Math.cos(i * 1.7) * 0.1,
    age: (i / CAMPFIRE_SPARK_COUNT) * 1.25,
    maxAge: 1.05 + (i % 4) * 0.25,
    spiralSpeed: 3.4 + (i % 3) * 1.4,
    spiralRadius: 0.06 + (i % 4) * 0.03,
    phase: i * 1.15,
  }));
}

export function stepCampfireSparkAndWriteMatrix(
  sp: SparkParticle,
  idxInCampfire: number,
  t: number,
  dt: number,
  outArr: Float32Array,
  matOffset: number,
  offsetX = 0,
  offsetY = 0,
  offsetZ = 0,
  scaleMult = 1
): void {
  sp.age += dt;
  if (sp.age >= sp.maxAge) {
    sp.age = 0;
    sp.x = Math.sin(t * 4.7 + idxInCampfire * 2.9) * 0.14;
    sp.y = 0.24;
    sp.z = Math.cos(t * 5.3 + idxInCampfire * 3.1) * 0.14;
    sp.vx = Math.sin(t * 2.1 + idxInCampfire * 1.7) * 0.09;
    sp.vy = 0.60 + ((idxInCampfire * 37) % 10) * 0.035;
    sp.vz = Math.cos(t * 2.4 + idxInCampfire * 2.3) * 0.09;
  } else {
    const swirlX = Math.cos(t * sp.spiralSpeed + sp.phase) * sp.spiralRadius;
    const swirlZ = Math.sin(t * sp.spiralSpeed + sp.phase) * sp.spiralRadius;
    sp.x += (sp.vx + swirlX) * dt * 2.2;
    sp.y += sp.vy * dt;
    sp.z += (sp.vz + swirlZ) * dt * 2.2;
  }
  const life = sp.age / sp.maxAge;
  const fadeOut = life > 0.65 ? 1.0 - (life - 0.65) / 0.35 : 1.0;
  const sc = Math.max(0.001, fadeOut * 0.028) * scaleMult;
  const sy = sc * 1.35;

  outArr[matOffset] = sc;
  outArr[matOffset + 1] = 0;
  outArr[matOffset + 2] = 0;
  outArr[matOffset + 3] = 0;
  outArr[matOffset + 4] = 0;
  outArr[matOffset + 5] = sy;
  outArr[matOffset + 6] = 0;
  outArr[matOffset + 7] = 0;
  outArr[matOffset + 8] = 0;
  outArr[matOffset + 9] = 0;
  outArr[matOffset + 10] = sc;
  outArr[matOffset + 11] = 0;
  outArr[matOffset + 12] = offsetX + sp.x * scaleMult;
  outArr[matOffset + 13] = offsetY + sp.y * scaleMult;
  outArr[matOffset + 14] = offsetZ + sp.z * scaleMult;
  outArr[matOffset + 15] = 1;
}

export function CampfireMesh3D({
  position = [0, 0, 0],
  rotationY = 0,
  scale = 1,
  withLight = true,
  withSmoke = true,
  lightIntensity = 12.5,
  lightDistance = 16,
}: CampfireMesh3DProps) {
  const [assets, setAssets] = useState<SharedCampfireAssets | null>(null);
  const [smokeInstanceGeo, setSmokeInstanceGeo] = useState<THREE.BufferGeometry | null>(null);

  const lightRef = useRef<THREE.PointLight>(null);
  const sparkInstancedRef = useRef<THREE.InstancedMesh>(null);
  const smokeInstancedRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const acquired = acquireSharedCampfireAssets();
    setAssets(acquired);
    return () => {
      setAssets(null);
      releaseSharedCampfireAssets();
    };
  }, []);

  // Per-instance geometry wrapper for smoke so aInstanceOpacity attribute stays isolated to this instance mesh
  useEffect(() => {
    if (!assets || !withSmoke) {
      setSmokeInstanceGeo(null);
      return;
    }
    const g = assets.smokeGeo.clone();
    const opacities = new Float32Array(CAMPFIRE_SMOKE_COUNT).fill(0.34);
    const attr = new THREE.InstancedBufferAttribute(opacities, 1);
    attr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aInstanceOpacity', attr);
    setSmokeInstanceGeo(g);
    return () => {
      setSmokeInstanceGeo(null);
      g.dispose();
    };
  }, [assets, withSmoke]);

  useEffect(() => {
    if (!assets) return;
    const spMesh = sparkInstancedRef.current;
    if (spMesh) {
      for (let i = 0; i < CAMPFIRE_SPARK_COUNT; i++) {
        spMesh.setColorAt(i, SPARK_PALETTE_COLORS[i % 3]);
      }
      if (spMesh.instanceColor) spMesh.instanceColor.needsUpdate = true;
      spMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    if (smokeInstancedRef.current) {
      smokeInstancedRef.current.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
  }, [assets, smokeInstanceGeo]);

  const particlesRef = useRef<{ sparks: SparkParticle[]; smoke: SmokeVoxel[] }>({
    sparks: createInitialSparks(),
    smoke: Array.from({ length: CAMPFIRE_SMOKE_COUNT }, (_, i) => ({
      x: Math.sin(i * 1.9) * 0.09,
      y: 0.8 + (i / CAMPFIRE_SMOKE_COUNT) * 1.7,
      z: Math.cos(i * 2.3) * 0.09,
      vx: 0.045 + Math.sin(i * 1.3) * 0.045,
      vy: 0.44 + (i % 4) * 0.065,
      vz: -0.025 + Math.cos(i * 1.5) * 0.04,
      age: (i / CAMPFIRE_SMOKE_COUNT) * 3.0,
      maxAge: 2.7 + (i % 5) * 0.24,
      baseSize: 0.13 + (i % 3) * 0.045,
      phase: i * 0.85,
    })),
  });

  useFrame(({ clock }, rawDelta) => {
    if (!assets) return;
    const campVisualT0 = performance.now();
    const dt = Math.min(rawDelta, 0.05);
    const t = clock.getElapsedTime();

    assets.updateTime(t);
    PerformanceProfiler.accumulateStage('entityVisualMs', performance.now() - campVisualT0);

    // Flicker fire point light naturally
    if (withLight && lightRef.current) {
      const campLgtT0 = performance.now();
      const flicker =
        Math.sin(t * 10.8) * 1.25 +
        Math.cos(t * 17.3) * 0.72 +
        Math.sin(t * 27.1) * 0.34;
      lightRef.current.intensity = Math.max(lightIntensity * 0.58, lightIntensity + flicker);
      lightRef.current.position.x = Math.sin(t * 6.3) * 0.035;
      lightRef.current.position.z = Math.cos(t * 7.1) * 0.035;
      PerformanceProfiler.accumulateStage('lightingMs', performance.now() - campLgtT0);
    }

    // Update rising buoyant ember sparks (1 single InstancedMesh draw call)
    const campPartT0 = performance.now();
    const spMesh = sparkInstancedRef.current;
    if (spMesh) {
      const spArr = spMesh.instanceMatrix.array as Float32Array;
      const sparks = particlesRef.current.sparks;
      for (let i = 0; i < sparks.length; i++) {
        stepCampfireSparkAndWriteMatrix(sparks[i], i, t, dt, spArr, i << 4);
      }
      spMesh.instanceMatrix.needsUpdate = true;
    }

    // Update voxel smoke column (1 single InstancedMesh draw call)
    if (withSmoke && smokeInstancedRef.current && smokeInstanceGeo) {
      const smMesh = smokeInstancedRef.current;
      const smArr = smMesh.instanceMatrix.array as Float32Array;
      const opAttr = smokeInstanceGeo.getAttribute('aInstanceOpacity') as THREE.InstancedBufferAttribute;
      const opArr = opAttr.array as Float32Array;
      const smoke = particlesRef.current.smoke;

      for (let i = 0; i < smoke.length; i++) {
        const sm = smoke[i];
        sm.age += dt;
        if (sm.age >= sm.maxAge) {
          sm.age = 0;
          sm.x = Math.sin(t * 3.1 + i * 1.7) * 0.08;
          sm.y = 0.78;
          sm.z = Math.cos(t * 2.7 + i * 2.3) * 0.08;
        } else {
          sm.x += (sm.vx + Math.sin(t * 1.9 + sm.phase) * 0.065) * dt;
          sm.y += sm.vy * dt;
          sm.z += (sm.vz + Math.cos(t * 1.6 + sm.phase) * 0.05) * dt;
        }
        const life = sm.age / sm.maxAge;
        const fadeIn = life < 0.16 ? life / 0.16 : 1.0;
        const fadeOut = life > 0.36 ? Math.max(0.0, 1.0 - (life - 0.36) / 0.64) : 1.0;
        const sc = Math.max(0.001, sm.baseSize * (0.75 + life * 1.35) * fadeIn * (0.35 + fadeOut * 0.65));
        const rotY = t * 0.35 + sm.phase;
        const c = Math.cos(rotY) * sc;
        const s = Math.sin(rotY) * sc;
        const base = i << 4;

        smArr[base] = c;
        smArr[base + 1] = 0;
        smArr[base + 2] = -s;
        smArr[base + 3] = 0;
        smArr[base + 4] = 0;
        smArr[base + 5] = sc;
        smArr[base + 6] = 0;
        smArr[base + 7] = 0;
        smArr[base + 8] = s;
        smArr[base + 9] = 0;
        smArr[base + 10] = c;
        smArr[base + 11] = 0;
        smArr[base + 12] = sm.x;
        smArr[base + 13] = sm.y;
        smArr[base + 14] = sm.z;
        smArr[base + 15] = 1;

        opArr[i] = 0.34 * fadeIn * fadeOut;
      }
      smMesh.instanceMatrix.needsUpdate = true;
      opAttr.needsUpdate = true;
    }
    PerformanceProfiler.accumulateStage('particleUpdatesMs', performance.now() - campPartT0);
  });

  if (!assets) return null;

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={[scale, scale, scale]}>
      {/* Warm flickering campfire point light */}
      {withLight && (
        <pointLight
          ref={lightRef}
          position={[0, 0.78, 0]}
          color="#ff7a22"
          intensity={lightIntensity}
          distance={lightDistance}
          decay={1.45}
          castShadow={false}
        />
      )}

      {/* 1. Ring of weathered field stones (9 stones batched into 1 mesh) */}
      <mesh geometry={assets.stonesGeo} material={assets.stonesMat} castShadow receiveShadow />

      {/* 2. Inner ash & live glowing ember mound ('brasa viva') */}
      <mesh geometry={assets.emberGeo} material={assets.emberMat} receiveShadow />

      {/* 3. Bright pulsing charcoal embers tucked between logs (4 coals batched into 1 mesh) */}
      <mesh geometry={assets.coalsGeo} material={assets.coalsMat} />

      {/* 4. Crossed oak firewood logs (4 logs batched into 1 mesh) */}
      <mesh geometry={assets.logsGeo} material={assets.logsMat} castShadow receiveShadow />

      {/* 5. Soft warm radial heat glow around core (2 halos batched into 1 mesh) */}
      <mesh geometry={assets.halosGeo} material={assets.haloMat} renderOrder={1} />

      {/* 6-7. Multi-layered Procedural Shader Flames (body NormalBlending + core AdditiveBlending) */}
      <mesh geometry={assets.flameBodyGeo} material={assets.flameBodyMat} renderOrder={2} />
      <mesh geometry={assets.flameCoreGeo} material={assets.flameCoreMat} renderOrder={3} />

      {/* 8. Glowing rising ember sparks (18 sparks batched into 1 InstancedMesh) */}
      <instancedMesh
        ref={sparkInstancedRef}
        args={[assets.sparkGeo, assets.sparkMat, CAMPFIRE_SPARK_COUNT]}
        frustumCulled={false}
      />

      {/* 9. Voxel rising smoke column (18 puffs batched into 1 InstancedMesh when enabled) */}
      {withSmoke && smokeInstanceGeo && (
        <instancedMesh
          ref={smokeInstancedRef}
          args={[smokeInstanceGeo, assets.smokeBaseMat, CAMPFIRE_SMOKE_COUNT]}
          frustumCulled={false}
        />
      )}
    </group>
  );
}
