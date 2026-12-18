import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { BLOCK_DEFS, isFloraBlock } from '../world/BlockRegistry';
import {
  ATLAS_COLS,
  ATLAS_ROWS,
  TILE_SIZE,
  acquireTerrainAtlasTexture,
  getActiveAtlasTexture,
  getDynamicBlockTilesMap,
  releaseTerrainAtlasTexture,
} from '../world/TextureAtlas';
import { AdaptivePerformanceManager } from '../utils/AdaptivePerformanceManager';
import { PerformanceProfiler } from '../utils/PerformanceProfiler';

const MAX_FRAGMENTS = 384;

export interface BlockBreakBounds {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

type SolidBlockChecker = (x: number, y: number, z: number) => boolean;

interface FragmentSpawnQueueItem {
  bx: number;
  by: number;
  bz: number;
  blockId: number;
  bounds?: BlockBreakBounds;
  isBlood?: boolean;
  dirX?: number;
  dirY?: number;
  dirZ?: number;
  count?: number;
}

const pendingSpawns: FragmentSpawnQueueItem[] = [];
let globalSolidChecker: SolidBlockChecker | null = null;

/**
 * Registra a função O(1) de verificação de colisão de bloco sólido do PlayerController
 * para que os fragmentos detectem o chão instantaneamente sem custo extra.
 */
export function registerFragmentSolidChecker(checker: SolidBlockChecker) {
  globalSolidChecker = checker;
}

/**
 * Dispara fragmentos 3D irregulares com a textura exata do bloco quebrado.
 */
export function emitBlockBreakFragments(
  bx: number,
  by: number,
  bz: number,
  blockId: number,
  bounds?: BlockBreakBounds
) {
  if (blockId <= 0) return;
  pendingSpawns.push({ bx, by, bz, blockId, bounds });
}

/**
 * Emits 3D crimson blood droplets from sword wounds and finisher impales using the existing shard pool.
 */
export function emitBloodDroplets(
  x: number,
  y: number,
  z: number,
  dirX: number,
  dirY: number,
  dirZ: number,
  count: number = 12
) {
  pendingSpawns.push({
    bx: x,
    by: y,
    bz: z,
    blockId: 0,
    isBlood: true,
    dirX,
    dirY,
    dirZ,
    count,
  });
}

/**
 * Constrói uma geometria 3D poliédrica irregular e multifacetada (não um cubo/quadrado simples).
 * Possui vértices chanfrados assimétricos que, combinados com escalas 3D não-uniformes por instância,
 * geram lascas compridas, placas achatadas, cunhas rochosas e pedregulhos variados.
 */
function createFracturedShardGeometry(): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();

  // 8 vértices assimétricos de um fragmento chanfrado irregular
  const v: [number, number, number][] = [
    [-0.46, -0.42,  0.38], // 0: bottom-front-left
    [ 0.48, -0.36,  0.32], // 1: bottom-front-right
    [ 0.36,  0.46,  0.26], // 2: top-front-right
    [-0.34,  0.38,  0.42], // 3: top-front-left
    [-0.38, -0.48, -0.44], // 4: bottom-back-left
    [ 0.42, -0.32, -0.38], // 5: bottom-back-right
    [ 0.28,  0.48, -0.30], // 6: top-back-right
    [-0.44,  0.32, -0.28], // 7: top-back-left
  ];

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];

  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const pC = new THREE.Vector3();
  const cb = new THREE.Vector3();
  const ab = new THREE.Vector3();

  const addQuadFace = (
    i0: number,
    i1: number,
    i2: number,
    i3: number,
    shade: number
  ) => {
    const v0 = v[i0];
    const v1 = v[i1];
    const v2 = v[i2];
    const v3 = v[i3];

    pA.set(v0[0], v0[1], v0[2]);
    pB.set(v1[0], v1[1], v1[2]);
    pC.set(v2[0], v2[1], v2[2]);
    cb.subVectors(pC, pB);
    ab.subVectors(pA, pB);
    cb.cross(ab).normalize();
    const nx = cb.x;
    const ny = cb.y;
    const nz = cb.z;

    // Triângulo 1 (v0, v1, v2)
    positions.push(v0[0], v0[1], v0[2], v1[0], v1[1], v1[2], v2[0], v2[1], v2[2]);
    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    uvs.push(0.0, 1.0, 1.0, 1.0, 1.0, 0.0);
    colors.push(shade, shade, shade, shade, shade, shade, shade, shade, shade);

    // Triângulo 2 (v0, v2, v3)
    positions.push(v0[0], v0[1], v0[2], v2[0], v2[1], v2[2], v3[0], v3[1], v3[2]);
    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    uvs.push(0.0, 1.0, 1.0, 0.0, 0.0, 0.0);
    colors.push(shade, shade, shade, shade, shade, shade, shade, shade, shade);
  };

  // 6 faces chanfradas com sombreamento direcional embutido nos vértices para alto contraste 3D
  addQuadFace(3, 2, 6, 7, 1.00); // Topo (+Y)
  addQuadFace(4, 5, 1, 0, 0.56); // Base (-Y)
  addQuadFace(0, 1, 2, 3, 0.88); // Frente (+Z)
  addQuadFace(5, 4, 7, 6, 0.76); // Trás (-Z)
  addQuadFace(1, 5, 6, 2, 0.82); // Direita (+X)
  addQuadFace(4, 0, 3, 7, 0.70); // Esquerda (-X)

  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  return geom;
}

// ============================================================================
// PRE-ALLOCATED SOA (STRUCTURE OF ARRAYS) POOL — ZERO GC / HEAP ALLOCATIONS
// ============================================================================
const activeFlags = new Uint8Array(MAX_FRAGMENTS);
const hasHitGround = new Uint8Array(MAX_FRAGMENTS);

const posX = new Float32Array(MAX_FRAGMENTS);
const posY = new Float32Array(MAX_FRAGMENTS);
const posZ = new Float32Array(MAX_FRAGMENTS);

const velX = new Float32Array(MAX_FRAGMENTS);
const velY = new Float32Array(MAX_FRAGMENTS);
const velZ = new Float32Array(MAX_FRAGMENTS);

const rotX = new Float32Array(MAX_FRAGMENTS);
const rotY = new Float32Array(MAX_FRAGMENTS);
const rotZ = new Float32Array(MAX_FRAGMENTS);

const angVelX = new Float32Array(MAX_FRAGMENTS);
const angVelY = new Float32Array(MAX_FRAGMENTS);
const angVelZ = new Float32Array(MAX_FRAGMENTS);

const scaleX = new Float32Array(MAX_FRAGMENTS);
const scaleY = new Float32Array(MAX_FRAGMENTS);
const scaleZ = new Float32Array(MAX_FRAGMENTS);
const minRadius = new Float32Array(MAX_FRAGMENTS);

const age = new Float32Array(MAX_FRAGMENTS);
const maxAirAge = new Float32Array(MAX_FRAGMENTS);
const groundAge = new Float32Array(MAX_FRAGMENTS);
const maxGroundAge = new Float32Array(MAX_FRAGMENTS);

// UV rect por partícula no pool: [uOffset, vOffset, uScale, vScale]
const poolUvRect = new Float32Array(MAX_FRAGMENTS * 4);

// Buffers contíguos enviados para a GPU apenas para as instâncias ativas (0..activeCount-1)
const gpuUvBuffer = new Float32Array(MAX_FRAGMENTS * 4);

let ringCursor = 0;
let activeCount = 0;

export function getActiveBlockBreakParticleCount(): number {
  return activeCount;
}

const _dummyObj = new THREE.Object3D();

function allocateSlot(): number {
  for (let i = 0; i < MAX_FRAGMENTS; i++) {
    const idx = (ringCursor + i) % MAX_FRAGMENTS;
    if (activeFlags[idx] === 0) {
      ringCursor = (idx + 1) % MAX_FRAGMENTS;
      activeFlags[idx] = 1;
      activeCount++;
      return idx;
    }
  }
  // Pool cheio: recicla o slot mais antigo no cursor circular
  const idx = ringCursor;
  ringCursor = (ringCursor + 1) % MAX_FRAGMENTS;
  activeFlags[idx] = 1;
  return idx;
}

function computeTileSubUv(tileIdx: number, outIdx: number) {
  const col = tileIdx % ATLAS_COLS;
  const row = Math.floor(tileIdx / ATLAS_COLS);
  const halfPxU = 0.5 / (ATLAS_COLS * TILE_SIZE);
  const halfPxV = 0.5 / (ATLAS_ROWS * TILE_SIZE);

  const tileU0 = col / ATLAS_COLS + halfPxU;
  const tileU1 = (col + 1) / ATLAS_COLS - halfPxU;
  const tileV0 = row / ATLAS_ROWS + halfPxV;
  const tileV1 = (row + 1) / ATLAS_ROWS - halfPxV;

  const tileW = tileU1 - tileU0;
  const tileH = tileV1 - tileV0;

  // Recorta uma região de 35% a 65% da textura do bloco para que cada lasca carregue
  // os pixels autênticos da textura daquele bloco sem esticar ou borrar
  const subFracU = 0.35 + Math.random() * 0.30;
  const subFracV = 0.35 + Math.random() * 0.30;
  const startFracU = Math.random() * (1.0 - subFracU);
  const startFracV = Math.random() * (1.0 - subFracV);

  const base4 = outIdx * 4;
  poolUvRect[base4 + 0] = tileU0 + startFracU * tileW;
  poolUvRect[base4 + 1] = tileV0 + startFracV * tileH;
  poolUvRect[base4 + 2] = subFracU * tileW;
  poolUvRect[base4 + 3] = subFracV * tileH;
}

function spawnBloodDropletsNow(item: FragmentSpawnQueueItem) {
  const { bx, by, bz } = item;
  const dxIn = item.dirX ?? 0;
  const dyIn = item.dirY ?? 0.35;
  const dzIn = item.dirZ ?? 0;
  const len = Math.hypot(dxIn, dyIn, dzIn) || 1;
  const nx = dxIn / len;
  const ny = dyIn / len;
  const nz = dzIn / len;
  const count = Math.max(4, Math.min(28, item.count ?? 12));

  for (let i = 0; i < count; i++) {
    const slot = allocateSlot();
    posX[slot] = bx + (Math.random() - 0.5) * 0.14;
    posY[slot] = by + (Math.random() - 0.5) * 0.14;
    posZ[slot] = bz + (Math.random() - 0.5) * 0.14;

    const speed = 1.6 + Math.random() * 2.8;
    velX[slot] = nx * speed + (Math.random() - 0.5) * 1.4;
    velY[slot] = ny * speed + 1.0 + Math.random() * 1.7;
    velZ[slot] = nz * speed + (Math.random() - 0.5) * 1.4;

    rotX[slot] = Math.random() * Math.PI * 2;
    rotY[slot] = Math.random() * Math.PI * 2;
    rotZ[slot] = Math.random() * Math.PI * 2;

    angVelX[slot] = (Math.random() - 0.5) * 12.0;
    angVelY[slot] = (Math.random() - 0.5) * 12.0;
    angVelZ[slot] = (Math.random() - 0.5) * 12.0;

    const r = 0.036 + Math.random() * 0.042;
    scaleX[slot] = r;
    scaleY[slot] = r * (0.9 + Math.random() * 0.8);
    scaleZ[slot] = r;
    minRadius[slot] = r * 0.45;

    age[slot] = 0;
    maxAirAge[slot] = 1.4 + Math.random() * 0.45;
    hasHitGround[slot] = 0;
    groundAge[slot] = 0;
    maxGroundAge[slot] = 0.85 + Math.random() * 0.45;

    const base4 = slot * 4;
    poolUvRect[base4 + 0] = 0;
    poolUvRect[base4 + 1] = 0;
    poolUvRect[base4 + 2] = -1.0; // Sentinel flag for crimson blood shader
    poolUvRect[base4 + 3] = 0.5 + Math.random() * 0.5;
  }
}

function spawnBlockFragmentsNow(item: FragmentSpawnQueueItem) {
  if (item.isBlood) {
    spawnBloodDropletsNow(item);
    return;
  }
  const { bx, by, bz, blockId, bounds } = item;
  const def = BLOCK_DEFS[blockId];
  if (!def) return;

  const dynTiles = getDynamicBlockTilesMap()[blockId];
  const tileTop = dynTiles?.tileTop ?? def.tileTop;
  const tileSide = dynTiles?.tileSide ?? def.tileSide;
  const tileBottom = dynTiles?.tileBottom ?? def.tileBottom;

  const isFlora = isFloraBlock(blockId);
  const minX = bounds ? bounds.minX : isFlora ? 0.2 : 0.08;
  const maxX = bounds ? bounds.maxX : isFlora ? 0.8 : 0.92;
  const minY = bounds ? bounds.minY : isFlora ? 0.05 : 0.08;
  const maxY = bounds ? bounds.maxY : isFlora ? 0.75 : 0.92;
  const minZ = bounds ? bounds.minZ : isFlora ? 0.2 : 0.08;
  const maxZ = bounds ? bounds.maxZ : isFlora ? 0.8 : 0.92;

  const spanX = Math.max(0.15, maxX - minX);
  const spanY = Math.max(0.15, maxY - minY);
  const spanZ = Math.max(0.15, maxZ - minZ);

  const centerX = bx + minX + spanX * 0.5;
  const centerY = by + minY + spanY * 0.5;
  const centerZ = bz + minZ + spanZ * 0.5;

  // Quantidade equilibrada: visualmente rica (18 a 24 lascas por bloco) e ultra leve
  const count = isFlora ? 12 : 22;

  for (let i = 0; i < count; i++) {
    const slot = allocateSlot();

    // Posição inicial distribuída dentro do volume do bloco quebrado
    const px = bx + minX + Math.random() * spanX;
    const py = by + minY + Math.random() * spanY;
    const pz = bz + minZ + Math.random() * spanZ;

    posX[slot] = px;
    posY[slot] = py;
    posZ[slot] = pz;

    // Direção radial a partir do centro do bloco + impulso para cima
    const dx = px - centerX + (Math.random() - 0.5) * 0.25;
    const dy = py - centerY + 0.15;
    const dz = pz - centerZ + (Math.random() - 0.5) * 0.25;
    const horizLen = Math.hypot(dx, dz) || 1;

    const outSpeed = 1.4 + Math.random() * 2.8;
    velX[slot] = (dx / horizLen) * outSpeed + (Math.random() - 0.5) * 0.9;
    velY[slot] = 1.6 + Math.random() * 2.9 + dy * 1.2;
    velZ[slot] = (dz / horizLen) * outSpeed + (Math.random() - 0.5) * 0.9;

    // Orientação inicial 3D variada
    rotX[slot] = Math.random() * Math.PI * 2;
    rotY[slot] = Math.random() * Math.PI * 2;
    rotZ[slot] = Math.random() * Math.PI * 2;

    // Rotação angular em todos os 3 eixos durante a queda
    angVelX[slot] = (Math.random() - 0.5) * 14.0;
    angVelY[slot] = (Math.random() - 0.5) * 14.0;
    angVelZ[slot] = (Math.random() - 0.5) * 14.0;

    // Formatos e tamanhos 3D diversos (nunca apenas quadrados iguais!):
    // 0: Lasca comprida / farpa (elongated splinter)
    // 1: Placa / lasca achatada (flat irregular flake/chip)
    // 2: Cunha / bloco rochoso irregular médio-grande (chunky wedge)
    // 3: Fragmento pequeno / pedrisco (small irregular crumb)
    const shapeType = i % 4;
    let sx: number;
    let sy: number;
    let sz: number;

    if (shapeType === 0) {
      // Farpa / lasca alongada
      sx = 0.055 + Math.random() * 0.045;
      sy = 0.18 + Math.random() * 0.14;
      sz = 0.05 + Math.random() * 0.045;
    } else if (shapeType === 1) {
      // Lasca achatada / placa irregular
      sx = 0.15 + Math.random() * 0.12;
      sy = 0.04 + Math.random() * 0.035;
      sz = 0.12 + Math.random() * 0.11;
    } else if (shapeType === 2) {
      // Cunha robusta / pedaço maior
      sx = 0.14 + Math.random() * 0.11;
      sy = 0.11 + Math.random() * 0.09;
      sz = 0.10 + Math.random() * 0.09;
    } else {
      // Pedrisco / fragmento menor
      sx = 0.05 + Math.random() * 0.045;
      sy = 0.045 + Math.random() * 0.04;
      sz = 0.055 + Math.random() * 0.045;
    }

    if (isFlora) {
      sx *= 0.8;
      sy *= 0.8;
      sz *= 0.8;
    }

    scaleX[slot] = sx;
    scaleY[slot] = sy;
    scaleZ[slot] = sz;
    minRadius[slot] = Math.min(sx, sy, sz) * 0.45;

    age[slot] = 0;
    // Tempo máximo no ar suficiente para cair até o chão de árvores ou penhascos
    maxAirAge[slot] = 2.4 + Math.random() * 0.6;
    hasHitGround[slot] = 0;
    groundAge[slot] = 0;
    // Repousa brevemente no chão após quicar antes de desaparecer
    maxGroundAge[slot] = 0.42 + Math.random() * 0.26;

    // Seleciona a face da textura do bloco (topo, lateral ou base) de acordo com a posição vertical
    const relY = (py - (by + minY)) / spanY;
    const chosenTile =
      relY > 0.72 ? tileTop : relY < 0.22 ? tileBottom : tileSide;
    computeTileSubUv(chosenTile, slot);
  }
}

export function BlockBreakParticles() {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const { geometry, material, uvAttr } = useMemo(() => {
    const geom = createFracturedShardGeometry();
    const instUvAttr = new THREE.InstancedBufferAttribute(gpuUvBuffer, 4);
    instUvAttr.setUsage(THREE.DynamicDrawUsage);
    geom.setAttribute('instanceUvRect', instUvAttr);

    const atlasTex = getActiveAtlasTexture();
    const mat = new THREE.MeshLambertMaterial({
      map: atlasTex,
      vertexColors: true,
      alphaTest: 0.45,
      side: THREE.FrontSide,
    });

    mat.customProgramCacheKey = () => 'sc-shards-blood-v1';
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `
#include <common>
attribute vec4 instanceUvRect;
varying vec2 vShardAtlasUv;
varying float vIsBlood;
varying float vBloodTone;
        `
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
#include <uv_vertex>
vIsBlood = step(instanceUvRect.z, -0.5);
vBloodTone = instanceUvRect.w;
vShardAtlasUv = instanceUvRect.xy + uv * max(instanceUvRect.zw, vec2(0.0));
        `
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `
#include <common>
varying vec2 vShardAtlasUv;
varying float vIsBlood;
varying float vBloodTone;
        `
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
if (vIsBlood > 0.5) {
  vec3 freshBlood = vec3(0.46, 0.015, 0.015);
  vec3 darkBlood = vec3(0.16, 0.005, 0.007);
  diffuseColor.rgb *= mix(darkBlood, freshBlood, clamp(vBloodTone, 0.0, 1.0));
  diffuseColor.a = 1.0;
} else {
#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vShardAtlasUv );
  if (sampledDiffuseColor.a < 0.45) discard;
  diffuseColor *= sampledDiffuseColor;
#endif
}
        `
      );
    };

    return { geometry: geom, material: mat, uvAttr: instUvAttr };
  }, []);

  useEffect(() => {
    acquireTerrainAtlasTexture();
    const uvBytes = gpuUvBuffer.byteLength;
    const matBytes = meshRef.current?.instanceMatrix?.array?.byteLength ?? MAX_FRAGMENTS * 64;
    const geoPosBytes = geometry.getAttribute('position')?.array?.byteLength ?? 0;
    PerformanceProfiler.setMemoryBufferBytes('block_break_particles', 'particleBuffers', uvBytes + matBytes + geoPosBytes);
    PerformanceProfiler.recordResourceCreated('geometries', 1);
    return () => {
      PerformanceProfiler.removeMemoryBufferEntry('block_break_particles');
      PerformanceProfiler.recordResourceDisposed('geometries', 1);
      PerformanceProfiler.setParticleCounts({ breakFragments: 0 });
      geometry.dispose();
      material.dispose();
      releaseTerrainAtlasTexture();
    };
  }, [geometry, material]);

  const frameTickRef = useRef(0);

  useFrame((state, rawDelta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const t0 = performance.now();
    try {
      frameTickRef.current = (frameTickRef.current + 1) | 0;

      // 1. Drena fila de novos blocos quebrados neste frame
      if (pendingSpawns.length > 0) {
        const latestTex = getActiveAtlasTexture();
        if (material.map !== latestTex) {
          material.map = latestTex;
          material.needsUpdate = true;
        }
        while (pendingSpawns.length > 0) {
          const item = pendingSpawns.pop()!;
          spawnBlockFragmentsNow(item);
        }
      }

      // Fast-path: 0.00ms de CPU e 0 draw calls quando não há fragmentos ativos
      if (activeCount <= 0) {
        if (mesh.visible) {
          mesh.count = 0;
          mesh.visible = false;
        }
        PerformanceProfiler.setParticleCounts({ breakFragments: 0 });
        return;
      }

      const dt = Math.min(rawDelta, 0.05);
      const camPos = state.camera.position;
      const visState = AdaptivePerformanceManager.getVisualState();
      const distantStride = visState.distantParticleStride;
      const gravity = 24.0;
      const airDrag = Math.max(0.0, 1.0 - 1.8 * dt);

      let liveRenderIdx = 0;

      for (let i = 0; i < MAX_FRAGMENTS; i++) {
        if (activeFlags[i] === 0) continue;

        const dxCam = posX[i] - camPos.x;
        const dzCam = posZ[i] - camPos.z;
        const distSqCam = dxCam * dxCam + dzCam * dzCam;
        const isDistantThrottled =
          distantStride > 1 &&
          distSqCam > 16 * 16 &&
          (i + frameTickRef.current) % distantStride !== 0;

        age[i] += dt;

        if (hasHitGround[i] === 1) {
          groundAge[i] += dt;
          if (groundAge[i] >= maxGroundAge[i]) {
            activeFlags[i] = 0;
            activeCount--;
            continue;
          }
          // Rápido atrito no solo enquanto encolhe e desaparece
          posX[i] += velX[i] * dt;
          posZ[i] += velZ[i] * dt;
          velX[i] *= 0.72;
          velZ[i] *= 0.72;
        } else {
          if (age[i] >= maxAirAge[i]) {
            activeFlags[i] = 0;
            activeCount--;
            continue;
          }

          // Integração balística 3D
          velY[i] -= gravity * dt;
          velX[i] *= airDrag;
          velZ[i] *= airDrag;

          const nextX = posX[i] + velX[i] * dt;
          const nextY = posY[i] + velY[i] * dt;
          const nextZ = posZ[i] + velZ[i] * dt;

          // Rotação 3D no ar
          rotX[i] += angVelX[i] * dt;
          rotY[i] += angVelY[i] * dt;
          rotZ[i] += angVelZ[i] * dt;

          const rad = minRadius[i];
          const probeY = Math.floor(nextY - rad);
          const probeX = Math.floor(nextX);
          const probeZ = Math.floor(nextZ);

          // Colisão rápida O(1) com o solo abaixo do fragmento + quique realista (pula checagem redundante em fragmentos distantes no stride)
          if (
            !isDistantThrottled &&
            velY[i] < 0 &&
            globalSolidChecker &&
            globalSolidChecker(probeX, probeY, probeZ)
          ) {
            const groundTopY = probeY + 1 + rad;
            posX[i] = nextX;
            posY[i] = groundTopY;
            posZ[i] = nextZ;
            const impact = Math.abs(velY[i]);
            if (impact > 2.4) {
              velY[i] = impact * 0.24;
              velX[i] *= 0.55;
              velZ[i] *= 0.55;
              angVelX[i] *= 0.5;
              angVelZ[i] *= 0.5;
            } else {
              velX[i] *= 0.25;
              velY[i] = 0;
              velZ[i] *= 0.25;
              rotX[i] = 0;
              rotZ[i] = 0;
              hasHitGround[i] = 1;
              groundAge[i] = 0;
            }
          } else {
            posX[i] = nextX;
            posY[i] = nextY;
            posZ[i] = nextZ;
          }
        }

        // Escala com encolhimento suave assim que cai no chão (ou nos instantes finais no ar)
        let fadeFactor = 1.0;
        if (hasHitGround[i] === 1) {
          const t = groundAge[i] / maxGroundAge[i];
          fadeFactor = Math.max(0.0, 1.0 - t * t);
        } else {
          const airRemain = maxAirAge[i] - age[i];
          if (airRemain < 0.18) {
            fadeFactor = Math.max(0.0, airRemain / 0.18);
          }
        }

        if (fadeFactor <= 0.01) {
          activeFlags[i] = 0;
          activeCount--;
          continue;
        }

        _dummyObj.position.set(posX[i], posY[i], posZ[i]);
        _dummyObj.rotation.set(rotX[i], rotY[i], rotZ[i]);
        _dummyObj.scale.set(
          scaleX[i] * fadeFactor,
          scaleY[i] * fadeFactor,
          scaleZ[i] * fadeFactor
        );
        _dummyObj.updateMatrix();
        mesh.setMatrixAt(liveRenderIdx, _dummyObj.matrix);

        const srcUv = i * 4;
        const dstUv = liveRenderIdx * 4;
        gpuUvBuffer[dstUv + 0] = poolUvRect[srcUv + 0];
        gpuUvBuffer[dstUv + 1] = poolUvRect[srcUv + 1];
        gpuUvBuffer[dstUv + 2] = poolUvRect[srcUv + 2];
        gpuUvBuffer[dstUv + 3] = poolUvRect[srcUv + 3];

        liveRenderIdx++;
      }

      activeCount = liveRenderIdx;
      mesh.count = liveRenderIdx;
      mesh.visible = liveRenderIdx > 0;
      PerformanceProfiler.setParticleCounts({ breakFragments: liveRenderIdx });

      if (liveRenderIdx > 0) {
        mesh.instanceMatrix.needsUpdate = true;
        uvAttr.needsUpdate = true;
      }
    } finally {
      PerformanceProfiler.accumulateStage('particleUpdatesMs', performance.now() - t0);
    }
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, MAX_FRAGMENTS]}
      frustumCulled={false}
      castShadow={false}
      receiveShadow={false}
      visible={false}
    />
  );
}
