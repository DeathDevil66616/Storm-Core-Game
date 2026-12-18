import React, { useContext, useMemo } from 'react';
import * as THREE from 'three';
import {
  getHairPhysicsDepthMaterial,
  HAIR_PHYSICS_UNIFORMS,
  HairPhysicsUniforms,
  injectHairPhysicsShader,
} from './HairPhysicsSystem';

export interface HairPhysicsContextValue {
  uniforms: HairPhysicsUniforms;
  depthMaterial: THREE.MeshDepthMaterial;
}

export const HairPhysicsUniformsContext = React.createContext<HairPhysicsContextValue | null>(null);

export interface BaseVoxelHairProps {
  hairColorHex?: string;
  hairHighlightHex?: string;
  hairCardLengthScale?: number;
  hairCardWidthScale?: number;
  hairTexture?: THREE.Texture | null;
  hairBackFlowRef?: React.RefObject<THREE.Group | null>;
}

// Bounded LRU global caches for procedural textures and materials
const MAX_HAIR_CARD_TEX_CACHE = 48;
const MAX_VOXEL_FIBER_TEX_CACHE = 48;
const MAX_NORMAL_SCALE_CACHE = 32;
const MAX_HAIR_LAMBERT_MAT_CACHE = 384;
const MAX_SHAVED_SCALP_TEX_CACHE = 48;

const hairCardTextureCache = new Map<string, THREE.CanvasTexture>();
const voxelFiberTextureCache = new Map<string, THREE.CanvasTexture>();

function getLruItem<T>(cache: Map<string, T>, key: string): T | undefined {
  const item = cache.get(key);
  if (item !== undefined) {
    cache.delete(key);
    cache.set(key, item);
  }
  return item;
}

function setLruDisposable<T extends { dispose: () => void }>(
  cache: Map<string, T>,
  key: string,
  value: T,
  maxSize: number
): T {
  if (cache.has(key)) {
    const prev = cache.get(key)!;
    if (prev !== value) prev.dispose();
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

export function parseHex(hex: string): { r: number; g: number; b: number } {
  const clean = hex ? hex.replace('#', '') : '5c3822';
  const num = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function adjustColorBrightness(hex: string, percent: number): string {
  const { r, g, b } = parseHex(hex);
  const factor = 1 + percent / 100;
  const nr = Math.min(255, Math.max(0, Math.round(r * factor)));
  const ng = Math.min(255, Math.max(0, Math.round(g * factor)));
  const nb = Math.min(255, Math.max(0, Math.round(b * factor)));
  return `#${((1 << 24) + (nr << 16) + (ng << 8) + nb).toString(16).slice(1)}`;
}

/**
 * Computes Euler rotation [rx, ry, rz] (XYZ order) that aligns a hair card/ribbon's
 * root-to-tip axis (-Y local, or +Y if pointUp=true) along `direction`,
 * while facing its front normal (+Z local) toward `outward`, with optional twist `roll`.
 */
export function computeDirectionalHairEuler(
  direction: [number, number, number],
  outward: [number, number, number] = [0, 0, 1],
  roll: number = 0,
  pointUp: boolean = false
): [number, number, number] {
  const dirVec = new THREE.Vector3(direction[0], direction[1], direction[2]);
  if (dirVec.lengthSq() < 1e-6) {
    dirVec.set(0, -1, 0);
  } else {
    dirVec.normalize();
  }

  // Local -Y goes Root -> Tip when pointUp=false (+Y goes Root -> Tip when pointUp=true)
  const yAxis = pointUp ? dirVec.clone() : dirVec.clone().negate();

  // Project outward onto plane perpendicular to yAxis to form +Z face normal
  const outVec = new THREE.Vector3(outward[0], outward[1], outward[2]);
  if (outVec.lengthSq() < 1e-6) {
    outVec.set(0, 0, 1);
  } else {
    outVec.normalize();
  }

  const zAxis = outVec.clone().addScaledVector(yAxis, -outVec.dot(yAxis));
  if (zAxis.lengthSq() < 1e-5) {
    // Fallback perpendicular axis if outward is parallel to yAxis
    const fallback = Math.abs(yAxis.z) < 0.85 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    zAxis.copy(fallback).addScaledVector(yAxis, -fallback.dot(yAxis));
  }
  zAxis.normalize();

  // Right-handed basis: X = Y x Z
  const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();

  if (Math.abs(roll) > 1e-4) {
    const qRoll = new THREE.Quaternion().setFromAxisAngle(yAxis, roll);
    xAxis.applyQuaternion(qRoll);
    zAxis.applyQuaternion(qRoll);
  }

  const mat = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  const euler = new THREE.Euler().setFromRotationMatrix(mat, 'XYZ');
  return [euler.x, euler.y, euler.z];
}

/**
 * Creates or retrieves a procedural anisotropic hair card texture with Hytale-inspired
 * grouped directional locks, root-to-tip sheen band, and tapered alpha strands.
 */
export function getHairCardStrandTexture(primaryHex: string, highlightHex: string): THREE.CanvasTexture {
  const key = `${primaryHex}_${highlightHex}_hytale_v2`;
  const existing = getLruItem(hairCardTextureCache, key);
  if (existing) return existing;

  const width = 256;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, width, height);

    const rootShadowHex = adjustColorBrightness(primaryHex, -34);
    const midShadowHex = adjustColorBrightness(primaryHex, -16);
    const brightTipHex = adjustColorBrightness(highlightHex, 16);

    // 1. Directional Hytale lock gradient: deeper root -> luminous mid sheen -> crisp tip
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0.0, rootShadowHex);
    grad.addColorStop(0.18, primaryHex);
    grad.addColorStop(0.42, highlightHex);
    grad.addColorStop(0.68, brightTipHex);
    grad.addColorStop(1.0, primaryHex);

    // 2. Painterly grouped lock ribbons (clearly expresses root-to-tip flow)
    const lockCount = 7;
    const lockWidth = width / lockCount;
    for (let l = 0; l < lockCount; l++) {
      const centerX = (l + 0.5) * lockWidth;
      const tipX = centerX + Math.sin(l * 2.1) * (lockWidth * 0.18);
      const lockHeight = height * (0.78 + ((l * 37) % 10) * 0.02);

      // Lock body taper
      ctx.beginPath();
      ctx.moveTo(l * lockWidth + 2, 0);
      ctx.lineTo((l + 1) * lockWidth - 2, 0);
      ctx.quadraticCurveTo((l + 0.85) * lockWidth, lockHeight * 0.58, tipX, lockHeight);
      ctx.quadraticCurveTo((l + 0.15) * lockWidth, lockHeight * 0.58, l * lockWidth + 2, 0);
      ctx.closePath();
      ctx.fillStyle = l % 2 === 0 ? grad : highlightHex;
      ctx.globalAlpha = 0.82;
      ctx.fill();

      // Dark separation groove along lock edge
      ctx.beginPath();
      ctx.moveTo((l + 1) * lockWidth, 0);
      ctx.quadraticCurveTo((l + 0.92) * lockWidth, lockHeight * 0.52, tipX + lockWidth * 0.25, lockHeight * 0.82);
      ctx.strokeStyle = rootShadowHex;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // 3. Multi-layered fine anisotropic fiber strands aligned along the lock direction
    const numStrands = 96;
    for (let i = 0; i < numStrands; i++) {
      const x = (i / numStrands) * width + (Math.random() * 5 - 2.5);
      const strandWidth = 1.0 + Math.random() * 2.2;
      const lengthRatio = 0.68 + Math.random() * 0.32;
      const strandHeight = height * lengthRatio;

      ctx.beginPath();
      ctx.moveTo(x, 0);
      const cpX = x + (Math.random() * 8 - 4);
      const cpY = strandHeight * 0.55;
      const endX = x + (Math.random() * 10 - 5);
      ctx.quadraticCurveTo(cpX, cpY, endX, strandHeight);

      ctx.strokeStyle = i % 3 === 0 ? brightTipHex : i % 2 === 0 ? highlightHex : midShadowHex;
      ctx.globalAlpha = 0.45 + Math.random() * 0.50;
      ctx.lineWidth = strandWidth;
      ctx.stroke();
    }

    // 4. Secondary crisp sheen & flyaway wisps
    for (let j = 0; j < 28; j++) {
      const x = Math.random() * width;
      ctx.beginPath();
      ctx.moveTo(x, height * 0.15);
      ctx.lineTo(x + (Math.random() * 12 - 6), height * (0.55 + Math.random() * 0.40));
      ctx.strokeStyle = brightTipHex;
      ctx.globalAlpha = 0.30 + Math.random() * 0.35;
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // 5. Soft tip alpha feathering
    ctx.globalCompositeOperation = 'destination-out';
    const tipFade = ctx.createLinearGradient(0, height * 0.65, 0, height);
    tipFade.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
    tipFade.addColorStop(0.55, 'rgba(0, 0, 0, 0.42)');
    tipFade.addColorStop(1.0, 'rgba(0, 0, 0, 1.0)');
    ctx.fillStyle = tipFade;
    ctx.fillRect(0, height * 0.65, width, height * 0.35);
    ctx.globalCompositeOperation = 'source-over';
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return setLruDisposable(hairCardTextureCache, key, texture, MAX_HAIR_CARD_TEX_CACHE);
}

/**
 * Creates a procedural vertical hair fiber texture for voxel blocks,
 * giving every cubic block realistic combed strand striations and anisotropic sheen.
 */
export function getVoxelHairFiberTexture(primaryHex: string, highlightHex: string): THREE.CanvasTexture {
  const key = `${primaryHex}_${highlightHex}`;
  const existing = getLruItem(voxelFiberTextureCache, key);
  if (existing) return existing;

  const width = 128;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Fill base
    ctx.fillStyle = primaryHex;
    ctx.fillRect(0, 0, width, height);

    // Vertical combed micro-strands
    for (let x = 0; x < width; x += 2) {
      const brightnessShift = (Math.random() - 0.5) * 24;
      ctx.strokeStyle = adjustColorBrightness(primaryHex, brightnessShift);
      ctx.globalAlpha = 0.5 + Math.random() * 0.4;
      ctx.lineWidth = 1 + (Math.random() > 0.7 ? 1 : 0);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (Math.random() * 2 - 1), height);
      ctx.stroke();
    }

    // Matte organic strand contrast (no white specular glare)
    ctx.globalAlpha = 1.0;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return setLruDisposable(voxelFiberTextureCache, key, texture, MAX_VOXEL_FIBER_TEX_CACHE);
}

// Re-export procedural hair system utilities
export {
  getProceduralHairNormalMap,
  getProceduralHairRoughnessMap,
  getProceduralHairAOMap,
  getProceduralScalpNormalMap,
  getProceduralBraidNormalMap,
  getProceduralStrandAlphaCutoutTexture,
  getProceduralBraidAlphaCutoutTexture,
  getProceduralBraidAlbedoTexture,
  getCachedBoxGeometry,
  getCachedPlaneGeometry,
  createCurvedHairRibbonGeometry,
  createHairCardCluster10Geometry,
  createBlockHairCardWrapGeometry,
  createPolygonalBraidGeometry,
} from './ProceduralHairSystem';

import {
  getProceduralHairNormalMap,
  getProceduralHairAOMap,
  getProceduralScalpNormalMap,
  getProceduralBraidNormalMap,
  getProceduralStrandAlphaCutoutTexture,
  getProceduralBraidAlphaCutoutTexture,
  getProceduralBraidAlbedoTexture,
  getCachedBoxGeometry,
  getCachedPlaneGeometry,
  createCurvedHairRibbonGeometry,
  createHairCardCluster10Geometry,
  createBlockHairCardWrapGeometry,
  createPolygonalBraidGeometry,
} from './ProceduralHairSystem';

const normalScaleCache = new Map<string, THREE.Vector2>();
function getCachedNormalScale(strength: number): THREE.Vector2 {
  const key = strength.toFixed(2);
  let vec = getLruItem(normalScaleCache, key);
  if (!vec) {
    if (normalScaleCache.size >= MAX_NORMAL_SCALE_CACHE) {
      const oldest = normalScaleCache.keys().next().value;
      if (oldest !== undefined) normalScaleCache.delete(oldest);
    }
    vec = new THREE.Vector2(strength, strength);
    normalScaleCache.set(key, vec);
  }
  return vec;
}

const hairLambertMaterialCache = new Map<string, THREE.MeshLambertMaterial>();

interface HairLambertMaterialOptions {
  color?: string;
  vertexColors?: boolean;
  map?: THREE.Texture | null;
  alphaMap?: THREE.Texture | null;
  normalMap?: THREE.Texture | null;
  normalScaleStrength?: number;
  aoMap?: THREE.Texture | null;
  aoMapIntensity?: number;
  alphaTest?: number;
  transparent?: boolean;
  opacity?: number;
  depthWrite?: boolean;
  side?: THREE.Side;
  flatShading?: boolean;
  polygonOffset?: boolean;
  polygonOffsetFactor?: number;
  polygonOffsetUnits?: number;
  enableHairPhysics?: boolean;
  hairUniforms?: HairPhysicsUniforms;
}

/**
 * Pooled matte MeshLambertMaterial cache for all hair blocks, hair cards, strands, braids, and stubble.
 * Zero specular highlights, zero environment reflections (envMapIntensity: 0, reflectivity: 0),
 * scoped per-character uniforms when hair physics is active so multiple characters never collide.
 */
function getCachedHairLambertMaterial(opts: HairLambertMaterialOptions): THREE.MeshLambertMaterial {
  const {
    color = '#ffffff',
    vertexColors = false,
    map = null,
    alphaMap = null,
    normalMap = null,
    normalScaleStrength = 1.4,
    aoMap = null,
    aoMapIntensity = 0.7,
    alphaTest = 0,
    transparent = false,
    opacity = 1.0,
    depthWrite = true,
    side = THREE.FrontSide,
    flatShading = false,
    polygonOffset = false,
    polygonOffsetFactor = 0,
    polygonOffsetUnits = 0,
    enableHairPhysics = false,
    hairUniforms = HAIR_PHYSICS_UNIFORMS,
  } = opts;

  const key = [
    color,
    vertexColors ? '1' : '0',
    map?.uuid ?? 'none',
    alphaMap?.uuid ?? 'none',
    normalMap?.uuid ?? 'none',
    normalMap ? normalScaleStrength.toFixed(2) : '0',
    aoMap?.uuid ?? 'none',
    aoMap ? aoMapIntensity.toFixed(2) : '0',
    alphaTest.toFixed(2),
    transparent ? '1' : '0',
    opacity.toFixed(2),
    depthWrite ? '1' : '0',
    side,
    flatShading ? '1' : '0',
    polygonOffset ? `po_${polygonOffsetFactor}_${polygonOffsetUnits}` : 'no_po',
    enableHairPhysics ? `phys_${hairUniforms.id}` : 'phys0',
  ].join('|');

  const existing = getLruItem(hairLambertMaterialCache, key);
  if (existing) return existing;

  const mat = new THREE.MeshLambertMaterial({
    color,
    vertexColors,
    map,
    alphaMap,
    normalMap,
    normalScale: normalMap ? getCachedNormalScale(normalScaleStrength) : undefined,
    aoMap,
    aoMapIntensity,
    alphaTest,
    transparent,
    opacity,
    depthWrite,
    side,
    flatShading,
    polygonOffset,
    polygonOffsetFactor,
    polygonOffsetUnits,
    envMapIntensity: 0,
    reflectivity: 0,
  });

  if (enableHairPhysics) {
    injectHairPhysicsShader(mat, hairUniforms);
  }

  return setLruDisposable(hairLambertMaterialCache, key, mat, MAX_HAIR_LAMBERT_MAT_CACHE);
}

export interface VoxelBlockProps {
  position: [number, number, number];
  size: [number, number, number];
  rotation?: [number, number, number];
  color: string;
  highlightColor?: string;
  texture?: THREE.Texture | null;
  normalMap?: THREE.Texture | null;
  roughnessMap?: THREE.Texture | null;
  aoMap?: THREE.Texture | null;
  roughness?: number;
  metalness?: number;
  useNormalMap?: boolean;
  /** When true (default for textured hair blocks >= 0.015), wraps the block almost entirely in directional hair cards over a darker shrunk root core. */
  cardWrap?: boolean;
  /** Proportional card-wrapping mode for small mustaches and large beards. */
  isBeard?: boolean;
}

export const VoxelBlock: React.FC<VoxelBlockProps> = ({
  position,
  size,
  rotation = [0, 0, 0],
  color,
  highlightColor,
  texture = null,
  normalMap = null,
  aoMap = null,
  roughness = 0.52,
  metalness = 0.05,
  useNormalMap = true,
  cardWrap,
  isBeard = false,
}) => {
  const hairScope = useContext(HairPhysicsUniformsContext);
  const hairUniforms = hairScope?.uniforms ?? HAIR_PHYSICS_UNIFORMS;
  const minDim = Math.min(size[0], size[1], size[2]);
  const minWrapThreshold = isBeard ? 0.008 : 0.015;
  const shouldCardWrap =
    cardWrap !== undefined
      ? cardWrap && metalness <= 0.25
      : (isBeard || Boolean(texture)) && minDim >= minWrapThreshold && metalness <= 0.25;

  const activeTexture = useMemo(() => {
    if (texture) return texture;
    return getVoxelHairFiberTexture(color, adjustColorBrightness(color, 22));
  }, [texture, color]);

  const activeNormal = useMemo(() => {
    if (!useNormalMap) return null;
    if (normalMap) return normalMap;
    return getProceduralHairNormalMap('straight', 1.6);
  }, [useNormalMap, normalMap]);

  const activeAO = useMemo(() => {
    if (aoMap !== null) return aoMap;
    return getProceduralHairAOMap();
  }, [aoMap]);

  const wrapGeometry = useMemo(() => {
    if (!shouldCardWrap) return null;
    return createBlockHairCardWrapGeometry(size[0], size[1], size[2], {
      isBeard,
      minDimClamp: minWrapThreshold,
    });
  }, [shouldCardWrap, size[0], size[1], size[2], isBeard, minWrapThreshold]);

  const wrapCardTexture = useMemo(() => {
    if (!shouldCardWrap) return null;
    return getHairCardStrandTexture(color, highlightColor || adjustColorBrightness(color, 20));
  }, [shouldCardWrap, color, highlightColor]);

  const wrapAlphaTexture = useMemo(() => {
    if (!shouldCardWrap) return null;
    return getProceduralStrandAlphaCutoutTexture('feathered');
  }, [shouldCardWrap]);

  const coreSize = useMemo<[number, number, number]>(() => {
    if (!shouldCardWrap) return size;
    if (isBeard) {
      return [
        Math.max(0.006, size[0] * 0.91),
        Math.max(0.006, size[1] * 0.92),
        Math.max(0.006, size[2] * 0.91),
      ];
    }
    return [
      Math.max(0.006, size[0] * (size[0] < 0.032 ? 0.88 : 0.78)),
      Math.max(0.006, size[1] * (size[1] < 0.032 ? 0.90 : 0.84)),
      Math.max(0.006, size[2] * (size[2] < 0.032 ? 0.88 : 0.78)),
    ];
  }, [shouldCardWrap, isBeard, size]);

  const rootCoreColor = useMemo(
    () => (shouldCardWrap ? adjustColorBrightness(color, -26) : color),
    [shouldCardWrap, color]
  );

  const plainBoxGeometry = useMemo(
    () => getCachedBoxGeometry(size[0], size[1], size[2]),
    [size[0], size[1], size[2]]
  );

  const coreBoxGeometry = useMemo(
    () => getCachedBoxGeometry(coreSize[0], coreSize[1], coreSize[2]),
    [coreSize[0], coreSize[1], coreSize[2]]
  );

  const plainLambertMaterial = useMemo(
    () =>
      getCachedHairLambertMaterial({
        color: texture ? '#ffffff' : color,
        map: activeTexture,
        normalMap: activeNormal,
        normalScaleStrength: 1.3,
        aoMap: activeAO,
        aoMapIntensity: 0.65,
        flatShading: false,
        enableHairPhysics: !isBeard,
        hairUniforms,
      }),
    [texture, color, activeTexture, activeNormal, activeAO, isBeard, hairUniforms]
  );

  const coreLambertMaterial = useMemo(
    () =>
      getCachedHairLambertMaterial({
        color: rootCoreColor,
        map: activeTexture,
        normalMap: activeNormal,
        normalScaleStrength: 1.2,
        aoMap: activeAO,
        aoMapIntensity: 0.75,
        enableHairPhysics: !isBeard,
        hairUniforms,
      }),
    [rootCoreColor, activeTexture, activeNormal, activeAO, isBeard, hairUniforms]
  );

  const wrapLambertMaterial = useMemo(() => {
    if (!wrapCardTexture) return null;
    return getCachedHairLambertMaterial({
      color: '#ffffff',
      vertexColors: true,
      map: wrapCardTexture,
      alphaMap: wrapAlphaTexture,
      normalMap: activeNormal,
      normalScaleStrength: 1.5,
      aoMap: activeAO,
      aoMapIntensity: 0.68,
      transparent: false,
      alphaTest: 0.36,
      depthWrite: true,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      enableHairPhysics: !isBeard,
      hairUniforms,
    });
  }, [wrapCardTexture, wrapAlphaTexture, activeNormal, activeAO, isBeard, hairUniforms]);

  const hairDepthMat = useMemo(
    () => (!isBeard ? (hairScope?.depthMaterial ?? getHairPhysicsDepthMaterial()) : undefined),
    [isBeard, hairScope]
  );

  const isMetallicOrnament = !shouldCardWrap && metalness > 0.25;

  if (!shouldCardWrap || !wrapGeometry || !wrapLambertMaterial) {
    if (isMetallicOrnament) {
      return (
        <mesh position={position} rotation={rotation} geometry={plainBoxGeometry} castShadow receiveShadow>
          <meshStandardMaterial
            color={texture ? '#ffffff' : color}
            map={activeTexture}
            normalMap={activeNormal}
            normalScale={activeNormal ? getCachedNormalScale(1.3) : undefined}
            aoMap={activeAO}
            aoMapIntensity={0.65}
            roughness={roughness}
            metalness={metalness}
            flatShading={false}
          />
        </mesh>
      );
    }

    return (
      <mesh
        position={position}
        rotation={rotation}
        geometry={plainBoxGeometry}
        material={plainLambertMaterial}
        customDepthMaterial={hairDepthMat}
        castShadow
        receiveShadow
      />
    );
  }

  return (
    <group position={position} rotation={rotation}>
      {/* Compact dark root under-shell preventing any bald scalp gaps between cards & casting fast opaque shadows */}
      <mesh
        geometry={coreBoxGeometry}
        material={coreLambertMaterial}
        customDepthMaterial={hairDepthMat}
        castShadow
        receiveShadow
      />
      {/* Dense overlapping directional hair cards wrapping all faces & 45-degree corners */}
      <mesh geometry={wrapGeometry} material={wrapLambertMaterial} receiveShadow />
    </group>
  );
};

/**
 * Dedicated proportional card-wrapped voxel block for all 56 beard & mustache styles.
 * Scales card density, width, height, and protrusion smoothly from ultra-thin mustaches
 * up to massive Viking/Wizard beards with strictly matte MeshLambertMaterial.
 */
export const BeardVoxelBlock: React.FC<VoxelBlockProps> = (props) => (
  <VoxelBlock {...props} isBeard={true} cardWrap={props.cardWrap ?? true} />
);

export interface HairCardProps {
  position: [number, number, number];
  size: [number, number];
  rotation?: [number, number, number];
  /** Root-to-tip 3D hair orientation vector (overrides manual rotation when provided). */
  direction?: [number, number, number];
  /** Outward surface normal for the front face of the card (used with direction). */
  outward?: [number, number, number];
  /** Twist roll in radians around the hair flow axis (great for crossed Hytale X-cards). */
  roll?: number;
  color: string;
  texture: THREE.CanvasTexture;
  normalMap?: THREE.CanvasTexture | null;
  alphaMap?: THREE.CanvasTexture | null;
  alphaType?: 'tapered' | 'fringe' | 'feathered' | 'wisps';
  roughnessMap?: THREE.CanvasTexture | null;
  aoMap?: THREE.CanvasTexture | null;
  opacity?: number;
  alphaTest?: number;
  useNormalMap?: boolean;
  pointUp?: boolean;
}

export const HairCard: React.FC<HairCardProps> = ({
  position,
  size,
  rotation = [0, 0, 0],
  direction,
  outward = [0, 0, 1],
  roll = 0,
  color,
  texture,
  normalMap = null,
  alphaMap = null,
  alphaType,
  aoMap = null,
  opacity = 1.0,
  alphaTest = 0.35,
  useNormalMap = true,
  pointUp = false,
}) => {
  const hairScope = useContext(HairPhysicsUniformsContext);
  const hairUniforms = hairScope?.uniforms ?? HAIR_PHYSICS_UNIFORMS;

  const activeNormal = useMemo(() => {
    if (!useNormalMap) return null;
    if (normalMap) return normalMap;
    return getProceduralHairNormalMap('straight', 1.7);
  }, [useNormalMap, normalMap]);

  const activeAlpha = useMemo(() => {
    if (alphaMap) return alphaMap;
    if (alphaType) return getProceduralStrandAlphaCutoutTexture(alphaType);
    return null;
  }, [alphaMap, alphaType]);

  const activeAO = useMemo(() => {
    if (aoMap !== null) return aoMap;
    return getProceduralHairAOMap();
  }, [aoMap]);

  const clusterGeometry = useMemo(
    () => createHairCardCluster10Geometry(size[0], size[1]),
    [size[0], size[1]]
  );

  const computedRotation = useMemo<[number, number, number]>(() => {
    if (direction) {
      return computeDirectionalHairEuler(direction, outward, roll, pointUp);
    }
    return rotation;
  }, [direction, outward, roll, pointUp, rotation]);

  const cardMaterial = useMemo(
    () =>
      getCachedHairLambertMaterial({
        color,
        vertexColors: true,
        map: texture,
        alphaMap: activeAlpha,
        normalMap: activeNormal,
        normalScaleStrength: 1.5,
        aoMap: activeAO,
        aoMapIntensity: 0.70,
        transparent: opacity < 0.99,
        opacity,
        alphaTest: alphaType ? Math.max(alphaTest, 0.38) : alphaTest,
        depthWrite: true,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        enableHairPhysics: true,
        hairUniforms,
      }),
    [color, texture, activeAlpha, activeNormal, activeAO, opacity, alphaType, alphaTest, hairUniforms]
  );

  return (
    <group position={position} rotation={computedRotation}>
      <mesh
        rotation={pointUp ? [0, 0, Math.PI] : [0, 0, 0]}
        geometry={clusterGeometry}
        material={cardMaterial}
        receiveShadow
      />
    </group>
  );
};

export interface SculptedHairStrandProps {
  position: [number, number, number];
  size: [number, number]; // width, height
  rotation?: [number, number, number];
  direction?: [number, number, number];
  outward?: [number, number, number];
  roll?: number;
  color: string;
  highlightColor?: string;
  longitudinalCurve?: number;
  transverseArch?: number;
  normalMapType?: 'straight' | 'wavy' | 'curly' | 'dense';
  alphaType?: 'tapered' | 'fringe' | 'feathered' | 'wisps';
  alphaTest?: number;
  taperFactor?: number;
  normalStrength?: number;
  pointUp?: boolean;
}

/**
 * SculptedHairStrand
 * A curved, organically tapered polygonal hair ribbon (with longitudinal sweep and transverse arch)
 * featuring multi-octave normal mapping for cylindrical fiber volume, anisotropic sheen roughness mapping,
 * crevice ambient occlusion, and alpha testing cutouts for realistic tapered strand tips.
 */
export const SculptedHairStrand: React.FC<SculptedHairStrandProps> = ({
  position,
  size,
  rotation = [0, 0, 0],
  direction,
  outward = [0, 0, 1],
  roll = 0,
  color,
  highlightColor,
  longitudinalCurve = 0.035,
  transverseArch = 0.018,
  normalMapType = 'straight',
  alphaType = 'tapered',
  alphaTest = 0.38,
  taperFactor = 0.65,
  normalStrength = 1.8,
  pointUp = false,
}) => {
  const hairScope = useContext(HairPhysicsUniformsContext);
  const hairUniforms = hairScope?.uniforms ?? HAIR_PHYSICS_UNIFORMS;
  const highCol = highlightColor || adjustColorBrightness(color, 22);

  const geometry = useMemo(() => {
    return createCurvedHairRibbonGeometry(
      size[0],
      size[1],
      longitudinalCurve,
      transverseArch,
      4,
      10,
      taperFactor
    );
  }, [size[0], size[1], longitudinalCurve, transverseArch, taperFactor]);

  const albedoTexture = useMemo(
    () => getHairCardStrandTexture(color, highCol),
    [color, highCol]
  );
  const normalTexture = useMemo(
    () => getProceduralHairNormalMap(normalMapType, normalStrength),
    [normalMapType, normalStrength]
  );
  const alphaTexture = useMemo(
    () => getProceduralStrandAlphaCutoutTexture(alphaType),
    [alphaType]
  );
  const aoMap = useMemo(() => getProceduralHairAOMap(), []);

  const computedRotation = useMemo<[number, number, number]>(() => {
    if (direction) {
      return computeDirectionalHairEuler(direction, outward, roll, pointUp);
    }
    return rotation;
  }, [direction, outward, roll, pointUp, rotation]);

  const strandMaterial = useMemo(
    () =>
      getCachedHairLambertMaterial({
        color,
        map: albedoTexture,
        alphaMap: alphaTexture,
        normalMap: normalTexture,
        normalScaleStrength: normalStrength,
        aoMap,
        aoMapIntensity: 0.72,
        transparent: false,
        alphaTest,
        depthWrite: true,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        enableHairPhysics: true,
        hairUniforms,
      }),
    [color, albedoTexture, alphaTexture, normalTexture, normalStrength, aoMap, alphaTest, hairUniforms]
  );

  return (
    <group position={position} rotation={computedRotation}>
      <mesh
        rotation={pointUp ? [0, 0, Math.PI] : [0, 0, 0]}
        geometry={geometry}
        material={strandMaterial}
        receiveShadow
      />
    </group>
  );
};

export interface PolygonalBraid3DProps {
  position: [number, number, number];
  radius: number;
  height: number;
  rotation?: [number, number, number];
  color: string;
  highlightColor?: string;
  linksCount?: number;
  taper?: number;
  showBead?: boolean;
  beadColor?: string;
  beadPosition?: number;
  normalStrength?: number;
}

/**
 * PolygonalBraid3D
 * A 3D polygonal undulating braid column with procedural tangent-space normal mapping
 * for plait weave curvature, anisotropic roughness, crevice ambient occlusion,
 * and scalloped alpha-cutout contouring for notched silhouette edges.
 */
export const PolygonalBraid3D: React.FC<PolygonalBraid3DProps> = ({
  position,
  radius,
  height,
  rotation = [0, 0, 0],
  color,
  highlightColor,
  linksCount = 4,
  taper = 0.85,
  showBead = false,
  beadColor = '#cbd5e1',
  beadPosition = 0.5,
  normalStrength = 2.65,
}) => {
  const hairScope = useContext(HairPhysicsUniformsContext);
  const hairUniforms = hairScope?.uniforms ?? HAIR_PHYSICS_UNIFORMS;
  const highCol = highlightColor || adjustColorBrightness(color, 22);

  const columnGeometry = useMemo(() => {
    return createPolygonalBraidGeometry(
      radius,
      radius * taper,
      height,
      linksCount,
      12,
      32
    );
  }, [radius, height, linksCount, taper]);

  const braidAlbedo = useMemo(
    () => getProceduralBraidAlbedoTexture(color, highCol, linksCount),
    [color, highCol, linksCount]
  );
  const braidNormal = useMemo(
    () => getProceduralBraidNormalMap(linksCount),
    [linksCount]
  );
  const braidAlpha = useMemo(
    () => getProceduralBraidAlphaCutoutTexture(linksCount),
    [linksCount]
  );
  const aoMap = useMemo(() => getProceduralHairAOMap(), []);

  const sidePlaneGeometry = useMemo(
    () => getCachedPlaneGeometry(radius * 2.4, height),
    [radius, height]
  );

  const columnMaterial = useMemo(
    () =>
      getCachedHairLambertMaterial({
        color: '#ffffff',
        map: braidAlbedo,
        normalMap: braidNormal,
        normalScaleStrength: normalStrength,
        aoMap,
        aoMapIntensity: 0.85,
        enableHairPhysics: true,
        hairUniforms,
      }),
    [braidAlbedo, braidNormal, normalStrength, aoMap, hairUniforms]
  );

  const sidePlaneMaterial = useMemo(
    () =>
      getCachedHairLambertMaterial({
        color: '#ffffff',
        map: braidAlbedo,
        alphaMap: braidAlpha,
        normalMap: braidNormal,
        normalScaleStrength: normalStrength * 0.92,
        aoMap,
        aoMapIntensity: 0.78,
        transparent: false,
        alphaTest: 0.40,
        depthWrite: true,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        enableHairPhysics: true,
        hairUniforms,
      }),
    [braidAlbedo, braidAlpha, braidNormal, normalStrength, aoMap, hairUniforms]
  );

  const beadMaterial = useMemo(() => {
    if (!showBead) return null;
    const mat = new THREE.MeshStandardMaterial({
      color: beadColor,
      metalness: 0.75,
      roughness: 0.28,
    });
    injectHairPhysicsShader(mat, hairUniforms);
    return mat;
  }, [showBead, beadColor, hairUniforms]);

  const hairDepthMat = useMemo(
    () => hairScope?.depthMaterial ?? getHairPhysicsDepthMaterial(),
    [hairScope]
  );

  const beadY = (0.5 - beadPosition) * height;

  return (
    <group position={position} rotation={rotation}>
      {/* 1. Volumetric Undulating Polygonal Braid Column with Tangent Normal Mapping */}
      <mesh
        geometry={columnGeometry}
        material={columnMaterial}
        customDepthMaterial={hairDepthMat}
        castShadow
        receiveShadow
      />

      {/* 2. Front & Back Scalloped Cutout Plait Cards for Notched Silhouette Edges */}
      <mesh
        position={[0, 0, radius * 0.96]}
        geometry={sidePlaneGeometry}
        material={sidePlaneMaterial}
        receiveShadow
      />

      <mesh
        position={[0, 0, -radius * 0.96]}
        rotation={[0, Math.PI, 0]}
        geometry={sidePlaneGeometry}
        material={sidePlaneMaterial}
        receiveShadow
      />

      {/* Optional Norse Bead Ornament (moves in sync with braid physics) */}
      {showBead && beadMaterial && (
        <mesh
          position={[0, beadY, 0]}
          material={beadMaterial}
          customDepthMaterial={hairDepthMat}
          castShadow
        >
          <cylinderGeometry args={[radius * 1.30, radius * 1.30, Math.max(0.02, height * 0.08), 12]} />
        </mesh>
      )}
    </group>
  );
};

const shavedScalpTextureCache = new Map<string, THREE.CanvasTexture>();

/**
 * Calculates a lighter shade of the EXACT SAME hair color (preserving hue and chroma,
 * without graying or washing out into beige), so shaved/buzzed regions clearly read
 * as the same hair color, just lighter.
 */
export function getWhitenedShavedScalpColor(hairHex: string, intensity: 'shaved' | 'trimmed' = 'shaved'): string {
  try {
    const c = new THREE.Color(hairHex);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);

    // Keep exact hue and ~94-97% of saturation so the color stays true to the hair,
    // slightly toned down so shaved areas look natural yet distinctly lighter than 3D hair
    const boost = intensity === 'shaved' ? 0.17 : 0.11;
    const factor = intensity === 'shaved' ? 0.26 : 0.17;
    const targetL = Math.min(0.84, Math.max(hsl.l + boost, hsl.l + (1.0 - hsl.l) * factor));
    const targetS = Math.min(1.0, hsl.s * (intensity === 'shaved' ? 0.94 : 0.97));

    const lighter = new THREE.Color().setHSL(hsl.h, targetS, targetL);
    return '#' + lighter.getHexString();
  } catch {
    return '#a8a29e';
  }
}

/**
 * Creates a high-definition 256x256 procedural buzzed/shaved hair texture.
 * Renders directional short-cropped micro-bristles, subtle root depth, and specular
 * micro-strands using the exact same color as the hair, just a lighter shade.
 */
export function getShavedScalpTexture(
  hairHex: string,
  intensity: 'shaved' | 'trimmed' = 'shaved'
): THREE.CanvasTexture {
  const cacheKey = `${hairHex}_${intensity}_hd_v3`;
  const existing = getLruItem(shavedScalpTextureCache, cacheKey);
  if (existing) return existing;

  const width = 256;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const lighterBaseHex = getWhitenedShavedScalpColor(hairHex, intensity);
    const baseTone = new THREE.Color(lighterBaseHex);
    const darkerStrand = new THREE.Color(hairHex).lerp(baseTone, intensity === 'shaved' ? 0.32 : 0.20);
    const midStrand = new THREE.Color(hairHex).lerp(baseTone, intensity === 'shaved' ? 0.54 : 0.40);
    const highlightStrand = baseTone.clone().lerp(new THREE.Color('#ffffff'), 0.18);

    // Base fill in the lighter shade of the hair color
    ctx.fillStyle = '#' + baseTone.getHexString();
    ctx.fillRect(0, 0, width, height);

    // Subtle organic density gradient (slightly richer toward upper edge under 3D hair)
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0.0, 'rgba(0, 0, 0, 0.12)');
    grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.01)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.07)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Fine directional clipper-cut micro-bristles (1,800+ tiny tapered hair strokes)
    const bristleCount = intensity === 'shaved' ? 1850 : 2400;
    const darkerHex = '#' + darkerStrand.getHexString();
    const midHex = '#' + midStrand.getHexString();
    const highHex = '#' + highlightStrand.getHexString();

    for (let i = 0; i < bristleCount; i++) {
      const x = Math.random() * width;
      const y = Math.random() * height;
      const len = intensity === 'shaved' ? 3 + Math.random() * 3.5 : 4 + Math.random() * 4.5;
      const tilt = (Math.random() - 0.5) * 1.4;
      const roll = Math.random();

      ctx.strokeStyle = roll < 0.48 ? darkerHex : roll < 0.82 ? midHex : highHex;
      ctx.globalAlpha = intensity === 'shaved' ? 0.30 + Math.random() * 0.26 : 0.38 + Math.random() * 0.30;
      ctx.lineWidth = 0.85 + Math.random() * 0.7;

      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + tilt, y + len);
      ctx.stroke();
    }

    // Subtle micro-follicle root points at bristle bases
    ctx.fillStyle = darkerHex;
    for (let y = 0; y < height; y += 5) {
      for (let x = 0; x < width; x += 5) {
        if (Math.random() > 0.35) {
          ctx.globalAlpha = intensity === 'shaved' ? 0.22 + Math.random() * 0.18 : 0.28 + Math.random() * 0.20;
          ctx.fillRect(x + (Math.random() * 2 - 1), y + (Math.random() * 2 - 1), 1.15, 1.15);
        }
      }
    }
    ctx.globalAlpha = 1.0;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(2, 1);
  texture.needsUpdate = true;
  return setLruDisposable(shavedScalpTextureCache, cacheKey, texture, MAX_SHAVED_SCALP_TEX_CACHE);
}

export interface ScalpFlushColorationProps {
  baseCol: string;
  shadowCol?: string;
  deepShadowCol?: string;
  hairTexture?: THREE.Texture | null;
  shavedSides?: boolean;
  shavedNape?: boolean;
  shortSides?: boolean;
  shortNape?: boolean;
  isMohawk?: boolean;
  highNape?: boolean;
}

/**
 * ScalpFlushColoration
 * Renders an expanded, high-definition buzzed/shaved coloration layer sitting flush at ±0.2512
 * directly on the skull surface and strictly UNDERNEATH all 3D hair blocks.
 * Preserves the exact hair color hue & saturation in a lighter shade with directional bristle relief.
 */
export const ScalpFlushColoration: React.FC<ScalpFlushColorationProps> = ({
  baseCol,
  shavedSides = false,
  shavedNape = false,
  shortSides = false,
  shortNape = false,
  isMohawk = false,
}) => {
  const isActuallyShaved = shavedSides || shavedNape || isMohawk;
  const sideMode: 'shaved' | 'trimmed' = shavedSides || isMohawk ? 'shaved' : 'trimmed';
  const napeMode: 'shaved' | 'trimmed' = shavedNape || isMohawk ? 'shaved' : 'trimmed';

  const sideStubbleTex = useMemo(() => getShavedScalpTexture(baseCol, sideMode), [baseCol, sideMode]);
  const napeStubbleTex = useMemo(() => getShavedScalpTexture(baseCol, napeMode), [baseCol, napeMode]);
  const stubbleNormal = useMemo(() => getProceduralScalpNormalMap(), []);

  const sideMat = useMemo(
    () =>
      getCachedHairLambertMaterial({
        color: '#ffffff',
        map: sideStubbleTex,
        normalMap: stubbleNormal,
        normalScaleStrength: 1.45,
      }),
    [sideStubbleTex, stubbleNormal]
  );

  const napeMat = useMemo(
    () =>
      getCachedHairLambertMaterial({
        color: '#ffffff',
        map: napeStubbleTex,
        normalMap: stubbleNormal,
        normalScaleStrength: 1.45,
      }),
    [napeStubbleTex, stubbleNormal]
  );

  const geoUpperSide = useMemo(() => getCachedPlaneGeometry(0.4732, 0.3312), []);
  const geoSideburn = useMemo(() => getCachedPlaneGeometry(0.145, 0.097), []);
  const geoMastoid = useMemo(() => getCachedPlaneGeometry(0.2462, 0.117), []);
  const geoTop = useMemo(() => getCachedPlaneGeometry(0.5024, 0.4732), []);
  const geoNape = useMemo(() => getCachedPlaneGeometry(0.5024, 0.4662), []);

  const showSides = shavedSides || shortSides || isMohawk;
  const showNape = shavedNape || shortNape || isMohawk;

  if (!showSides && !showNape && !isActuallyShaved) return null;

  return (
    <group name="scalp-flush-coloration-root">
      {/* LEFT SIDE FLUSH COLORATION (x = +0.2512, larger area extending cleanly underneath 3D hair) */}
      {showSides && (
        <group name="scalp-flush-left-side">
          <mesh position={[0.2512, 0.0856, -0.0146]} rotation={[0, Math.PI / 2, 0]} geometry={geoUpperSide} material={sideMat} receiveShadow />
          <mesh position={[0.2512, -0.1265, 0.1125]} rotation={[0, Math.PI / 2, 0]} geometry={geoSideburn} material={sideMat} receiveShadow />
          <mesh position={[0.2512, -0.1365, -0.1281]} rotation={[0, Math.PI / 2, 0]} geometry={geoMastoid} material={sideMat} receiveShadow />
        </group>
      )}

      {/* RIGHT SIDE FLUSH COLORATION (x = -0.2512, larger area extending cleanly underneath 3D hair) */}
      {showSides && (
        <group name="scalp-flush-right-side">
          <mesh position={[-0.2512, 0.0856, -0.0146]} rotation={[0, -Math.PI / 2, 0]} geometry={geoUpperSide} material={sideMat} receiveShadow />
          <mesh position={[-0.2512, -0.1265, 0.1125]} rotation={[0, -Math.PI / 2, 0]} geometry={geoSideburn} material={sideMat} receiveShadow />
          <mesh position={[-0.2512, -0.1365, -0.1281]} rotation={[0, -Math.PI / 2, 0]} geometry={geoMastoid} material={sideMat} receiveShadow />
        </group>
      )}

      {/* FULL TOP UNDERLAYER (y = +0.2512, sits cleanly underneath 3D crown/mohawk crest for zero gaps) */}
      {(isMohawk || showSides) && (
        <mesh position={[0, 0.2512, -0.0146]} rotation={[-Math.PI / 2, 0, 0]} geometry={geoTop} material={sideMat} receiveShadow />
      )}

      {/* FULL BACK & NAPE UNDERLAYER (z = -0.2512, larger height extending cleanly underneath 3D back hair) */}
      {(showNape || isMohawk) && (
        <mesh position={[0, 0.0181, -0.2512]} rotation={[0, Math.PI, 0]} geometry={geoNape} material={napeMat} receiveShadow />
      )}
    </group>
  );
};

export interface BehindEarWrapLocksProps {
  baseCol: string;
  shadowCol: string;
  deepShadowCol: string;
  highlightCol?: string;
  hairTexture?: THREE.Texture | null;
  cardTexture?: THREE.CanvasTexture;
  length?: 'short' | 'medium' | 'long' | 'very_long';
  shavedSides?: boolean;
}

/**
 * BehindEarWrapLocks
 * Guarantees 100% full coverage of the rear-sides of the head directly behind the ears.
 * When shavedSides is true, ScalpFlushColoration already provides the skin-flush lighter shaved layer
 * behind the ears, so no duplicate overlapping geometry is emitted (preventing z-fighting).
 */
export const BehindEarWrapLocks: React.FC<BehindEarWrapLocksProps> = ({
  baseCol,
  shadowCol,
  deepShadowCol,
  highlightCol,
  hairTexture = null,
  cardTexture,
  length = 'short',
  shavedSides = false,
}) => {
  const high = highlightCol || baseCol;

  if (shavedSides) {
    return null;
  }

  return (
    <group name="behind-ear-retroauricular-wrap">
      {/* =================================================================== */}
      {/* LEFT SIDE BEHIND EAR (x > 0)                                       */}
      {/* =================================================================== */}
      {/* Upper retroauricular hug (directly behind top of ear at z = -0.05) */}
      <VoxelBlock
        position={[0.268, 0.055, -0.06]}
        size={[0.042, 0.155, 0.100]}
        color={baseCol}
        texture={hairTexture}
      />
      <VoxelBlock
        position={[0.292, 0.035, -0.06]}
        size={[0.030, 0.115, 0.080]}
        color={high}
        texture={hairTexture}
      />

      {/* Mid retroauricular wrap (directly behind ear lobe at z = -0.08) */}
      <VoxelBlock
        position={[0.270, -0.02, -0.095]}
        size={[0.040, 0.175, 0.110]}
        color={shadowCol}
        texture={hairTexture}
      />
      <VoxelBlock
        position={[0.294, -0.04, -0.098]}
        size={[0.028, 0.125, 0.085]}
        color={baseCol}
        texture={hairTexture}
      />

      {/* Deep retroauricular corner (connects ear back to rear skull shell) */}
      <VoxelBlock
        position={[0.266, 0.01, -0.165]}
        size={[0.044, 0.195, 0.110]}
        color={deepShadowCol}
        texture={hairTexture}
      />
      <VoxelBlock
        position={[0.288, -0.06, -0.155]}
        size={[0.034, 0.135, 0.095]}
        color={shadowCol}
        texture={hairTexture}
      />

      {/* Lower mastoid transition down towards neck collar */}
      <VoxelBlock
        position={[0.268, -0.080, -0.085]}
        size={[0.038, 0.115, 0.085]}
        color={deepShadowCol}
        texture={hairTexture}
      />
      {cardTexture && (
        <>
          <HairCard
            position={[0.292, -0.090, -0.088]}
            size={[0.062, 0.094]}
            direction={[0.22, -0.88, -0.42]}
            outward={[0.88, 0.06, -0.46]}
            color={baseCol}
            texture={cardTexture}
            alphaType="feathered"
          />
          <HairCard
            position={[0.302, -0.075, -0.108]}
            size={[0.082, 0.098]}
            direction={[0.26, -0.86, -0.44]}
            outward={[0.86, 0.08, -0.50]}
            roll={0.55}
            color={high}
            texture={cardTexture}
            alphaType="wisps"
          />
        </>
      )}

      {/* Extended length locks if medium, long or very_long */}
      {(length === 'medium' || length === 'long' || length === 'very_long') && (
        <>
          <VoxelBlock
            position={[0.266, -0.165, -0.085]}
            size={[0.040, 0.155, 0.092]}
            color={shadowCol}
            texture={hairTexture}
          />
          <VoxelBlock
            position={[0.278, -0.25, -0.095]}
            size={[0.036, 0.135, 0.082]}
            color={baseCol}
            texture={hairTexture}
          />
          {cardTexture && (
            <>
              <HairCard
                position={[0.288, -0.295, -0.100]}
                size={[0.056, 0.105]}
                direction={[0.22, -0.92, -0.32]}
                outward={[0.92, 0.06, -0.38]}
                color={high}
                texture={cardTexture}
                alphaType="tapered"
              />
              <HairCard
                position={[0.296, -0.285, -0.115]}
                size={[0.064, 0.105]}
                direction={[0.22, -0.90, -0.36]}
                outward={[0.78, 0.08, -0.62]}
                roll={-0.50}
                color={baseCol}
                texture={cardTexture}
                alphaType="wisps"
              />
            </>
          )}
        </>
      )}

      {/* =================================================================== */}
      {/* RIGHT SIDE BEHIND EAR (x < 0)                                      */}
      {/* =================================================================== */}
      {/* Upper retroauricular hug */}
      <VoxelBlock
        position={[-0.268, 0.055, -0.06]}
        size={[0.042, 0.155, 0.100]}
        color={baseCol}
        texture={hairTexture}
      />
      <VoxelBlock
        position={[-0.292, 0.035, -0.06]}
        size={[0.030, 0.115, 0.080]}
        color={high}
        texture={hairTexture}
      />

      {/* Mid retroauricular wrap */}
      <VoxelBlock
        position={[-0.270, -0.02, -0.095]}
        size={[0.040, 0.175, 0.110]}
        color={shadowCol}
        texture={hairTexture}
      />
      <VoxelBlock
        position={[-0.294, -0.04, -0.098]}
        size={[0.028, 0.125, 0.085]}
        color={baseCol}
        texture={hairTexture}
      />

      {/* Deep retroauricular corner */}
      <VoxelBlock
        position={[-0.266, 0.01, -0.165]}
        size={[0.044, 0.195, 0.110]}
        color={deepShadowCol}
        texture={hairTexture}
      />
      <VoxelBlock
        position={[-0.288, -0.06, -0.155]}
        size={[0.034, 0.135, 0.095]}
        color={shadowCol}
        texture={hairTexture}
      />

      {/* Lower mastoid transition down towards neck collar */}
      <VoxelBlock
        position={[-0.268, -0.080, -0.085]}
        size={[0.038, 0.115, 0.085]}
        color={deepShadowCol}
        texture={hairTexture}
      />
      {cardTexture && (
        <>
          <HairCard
            position={[-0.292, -0.090, -0.088]}
            size={[0.062, 0.094]}
            direction={[-0.22, -0.88, -0.42]}
            outward={[-0.88, 0.06, -0.46]}
            color={baseCol}
            texture={cardTexture}
            alphaType="feathered"
          />
          <HairCard
            position={[-0.302, -0.075, -0.108]}
            size={[0.082, 0.098]}
            direction={[-0.26, -0.86, -0.44]}
            outward={[-0.86, 0.08, -0.50]}
            roll={-0.55}
            color={high}
            texture={cardTexture}
            alphaType="wisps"
          />
        </>
      )}

      {/* Extended length locks if medium, long or very_long */}
      {(length === 'medium' || length === 'long' || length === 'very_long') && (
        <>
          <VoxelBlock
            position={[-0.266, -0.165, -0.085]}
            size={[0.040, 0.155, 0.092]}
            color={shadowCol}
            texture={hairTexture}
          />
          <VoxelBlock
            position={[-0.278, -0.25, -0.095]}
            size={[0.036, 0.135, 0.082]}
            color={baseCol}
            texture={hairTexture}
          />
          {cardTexture && (
            <>
              <HairCard
                position={[-0.288, -0.295, -0.100]}
                size={[0.056, 0.105]}
                direction={[-0.22, -0.92, -0.32]}
                outward={[-0.92, 0.06, -0.38]}
                color={high}
                texture={cardTexture}
                alphaType="tapered"
              />
              <HairCard
                position={[-0.296, -0.285, -0.115]}
                size={[0.064, 0.105]}
                direction={[-0.22, -0.90, -0.36]}
                outward={[-0.78, 0.08, -0.62]}
                roll={0.50}
                color={baseCol}
                texture={cardTexture}
                alphaType="wisps"
              />
            </>
          )}
        </>
      )}
    </group>
  );
};

export function getVoxelHairCacheStats(): {
  hairCardTextures: number;
  voxelFiberTextures: number;
  hairLambertMaterials: number;
  shavedScalpTextures: number;
  normalScales: number;
} {
  return {
    hairCardTextures: hairCardTextureCache.size,
    voxelFiberTextures: voxelFiberTextureCache.size,
    hairLambertMaterials: hairLambertMaterialCache.size,
    shavedScalpTextures: shavedScalpTextureCache.size,
    normalScales: normalScaleCache.size,
  };
}

export function disposeVoxelHairCaches(): void {
  for (const tex of hairCardTextureCache.values()) tex.dispose();
  hairCardTextureCache.clear();
  for (const tex of voxelFiberTextureCache.values()) tex.dispose();
  voxelFiberTextureCache.clear();
  for (const mat of hairLambertMaterialCache.values()) mat.dispose();
  hairLambertMaterialCache.clear();
  for (const tex of shavedScalpTextureCache.values()) tex.dispose();
  shavedScalpTextureCache.clear();
  normalScaleCache.clear();
}

