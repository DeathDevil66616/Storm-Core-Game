import * as THREE from 'three';
import { TILE } from '../TileConstants';
import { ATLAS_COLS, ATLAS_ROWS, TILE_SIZE } from '../AtlasConstants';

/**
 * Creates the real 3D Torch Geometry with clean 32x32 UV sub-region mapping:
 * - Carved wooden shaft + wrought-iron sconce collar mapped to TILE.WOOD_STICK
 * - Cracked charcoal & glowing ember head mapped to lower half of TILE.COAL_EMBER
 * - Multi-layered 3D radiant flame core & crown mapped to upper half of TILE.COAL_EMBER
 */
export function createTorchGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  let vertOffset = 0;

  const addBox = (
    minX: number, maxX: number,
    minY: number, maxY: number,
    minZ: number, maxZ: number,
    tileIdx: number,
    r: number, g: number, b: number,
    vSubMin: number = 0.0,
    vSubMax: number = 1.0
  ) => {
    const col = tileIdx % ATLAS_COLS;
    const row = Math.floor(tileIdx / ATLAS_COLS);
    const halfPxU = 0.5 / (ATLAS_COLS * TILE_SIZE);
    const halfPxV = 0.5 / (ATLAS_ROWS * TILE_SIZE);
    const tileU0 = (col / ATLAS_COLS) + halfPxU;
    const tileU1 = ((col + 1) / ATLAS_COLS) - halfPxU;
    const tileV0 = (row / ATLAS_ROWS) + halfPxV;
    const tileV1 = ((row + 1) / ATLAS_ROWS) - halfPxV;

    const uMin = tileU0;
    const uMax = tileU1;
    const vMin = tileV0 + (tileV1 - tileV0) * vSubMin;
    const vMax = tileV0 + (tileV1 - tileV0) * vSubMax;

    const addFace = (
      p0: [number, number, number],
      p1: [number, number, number],
      p2: [number, number, number],
      p3: [number, number, number],
      norm: [number, number, number],
      faceR: number, faceG: number, faceB: number,
      isVertical: boolean = false
    ) => {
      positions.push(...p0, ...p1, ...p2, ...p3);
      normals.push(...norm, ...norm, ...norm, ...norm);
      if (isVertical) {
        uvs.push(uMin, vMax, uMax, vMax, uMax, vMin, uMin, vMin);
      } else {
        uvs.push(uMin, vMin, uMax, vMin, uMax, vMax, uMin, vMax);
      }
      colors.push(
        faceR, faceG, faceB,
        faceR, faceG, faceB,
        faceR, faceG, faceB,
        faceR, faceG, faceB
      );
      indices.push(
        vertOffset, vertOffset + 1, vertOffset + 2,
        vertOffset, vertOffset + 2, vertOffset + 3
      );
      vertOffset += 4;
    };

    addFace([minX, maxY, minZ], [maxX, maxY, minZ], [maxX, maxY, maxZ], [minX, maxY, maxZ], [0, 1, 0], r * 1.0, g * 1.0, b * 1.0, false);
    addFace([minX, minY, maxZ], [maxX, minY, maxZ], [maxX, minY, minZ], [minX, minY, minZ], [0, -1, 0], r * 0.65, g * 0.65, b * 0.65, false);
    addFace([maxX, minY, minZ], [maxX, minY, maxZ], [maxX, maxY, maxZ], [maxX, maxY, minZ], [1, 0, 0], r * 0.88, g * 0.88, b * 0.88, true);
    addFace([minX, minY, maxZ], [minX, minY, minZ], [minX, maxY, minZ], [minX, maxY, maxZ], [-1, 0, 0], r * 0.82, g * 0.82, b * 0.82, true);
    addFace([minX, minY, maxZ], [maxX, minY, maxZ], [maxX, maxY, maxZ], [minX, maxY, maxZ], [0, 0, 1], r * 0.94, g * 0.94, b * 0.94, true);
    addFace([maxX, minY, minZ], [minX, minY, minZ], [minX, maxY, minZ], [maxX, maxY, minZ], [0, 0, -1], r * 0.86, g * 0.86, b * 0.86, true);
  };

  addBox(-0.058, 0.058, -0.50, 0.05, -0.058, 0.058, TILE.WOOD_STICK, 1.0, 0.96, 0.90, 0.18, 0.98);
  addBox(-0.070, 0.070, 0.01, 0.075, -0.070, 0.070, TILE.WOOD_STICK, 0.95, 0.95, 1.0, 0.02, 0.24);
  addBox(-0.074, 0.074, 0.075, 0.21, -0.074, 0.074, TILE.COAL_EMBER, 1.25, 1.15, 1.05, 0.52, 0.98);

  const fCol = TILE.FIRE % ATLAS_COLS;
  const fRow = Math.floor(TILE.FIRE / ATLAS_COLS);
  const fHalfPxU = 0.5 / (ATLAS_COLS * TILE_SIZE);
  const fHalfPxV = 0.5 / (ATLAS_ROWS * TILE_SIZE);
  const fU0 = (fCol / ATLAS_COLS) + fHalfPxU;
  const fU1 = ((fCol + 1) / ATLAS_COLS) - fHalfPxU;
  const fV0 = (fRow / ATLAS_ROWS) + fHalfPxV;
  const fV1 = ((fRow + 1) / ATLAS_ROWS) - fHalfPxV;

  const addRadialFlamePlane = (
    angleRad: number,
    halfWidth: number,
    y0: number,
    y1: number,
    phaseTag: number
  ) => {
    const cosA = Math.cos(angleRad);
    const sinA = Math.sin(angleRad);
    const x0 = -cosA * halfWidth;
    const z0 = -sinA * halfWidth;
    const x1 = cosA * halfWidth;
    const z1 = sinA * halfWidth;
    const nG = -sinA * 0.5 + 0.5;
    const nB = cosA * 0.5 + 0.5;

    positions.push(x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y1, z0);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    uvs.push(fU0, fV1, fU1, fV1, fU1, fV0, fU0, fV0);
    colors.push(phaseTag, nG, nB, phaseTag, nG, nB, phaseTag, nG, nB, phaseTag, nG, nB);
    indices.push(vertOffset, vertOffset + 1, vertOffset + 2, vertOffset, vertOffset + 2, vertOffset + 3);
    vertOffset += 4;

    positions.push(x1, y0, z1, x0, y0, z0, x0, y1, z0, x1, y1, z1);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    uvs.push(fU1, fV1, fU0, fV1, fU0, fV0, fU1, fV0);
    colors.push(phaseTag, nG, nB, phaseTag, nG, nB, phaseTag, nG, nB, phaseTag, nG, nB);
    indices.push(vertOffset, vertOffset + 1, vertOffset + 2, vertOffset, vertOffset + 2, vertOffset + 3);
    vertOffset += 4;
  };

  addRadialFlamePlane(0.0, 0.38, 0.01, 1.16, 1.00);
  addRadialFlamePlane(Math.PI * 0.25, 0.38, 0.01, 1.16, 0.95);
  addRadialFlamePlane(Math.PI * 0.50, 0.38, 0.01, 1.16, 0.90);
  addRadialFlamePlane(Math.PI * 0.75, 0.38, 0.01, 1.16, 0.85);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);

  return geom;
}

/**
 * Creates a 3D multi-layered sculpted Fire geometry for held fire in first-person view.
 */
export function createFireGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  const fCol = TILE.FIRE % ATLAS_COLS;
  const fRow = Math.floor(TILE.FIRE / ATLAS_COLS);
  const fHalfPxU = 0.5 / (ATLAS_COLS * TILE_SIZE);
  const fHalfPxV = 0.5 / (ATLAS_ROWS * TILE_SIZE);
  const fU0 = (fCol / ATLAS_COLS) + fHalfPxU;
  const fU1 = ((fCol + 1) / ATLAS_COLS) - fHalfPxU;
  const fV0 = (fRow / ATLAS_ROWS) + fHalfPxV;
  const fV1 = ((fRow + 1) / ATLAS_ROWS) - fHalfPxV;

  const addRadialPlane = (
    angleRad: number,
    halfWidth: number,
    y0: number,
    y1: number,
    phaseTag: number
  ) => {
    const cosA = Math.cos(angleRad);
    const sinA = Math.sin(angleRad);
    const x0 = -cosA * halfWidth;
    const z0 = -sinA * halfWidth;
    const x1 = cosA * halfWidth;
    const z1 = sinA * halfWidth;
    const nG = -sinA * 0.5 + 0.5;
    const nB = cosA * 0.5 + 0.5;

    positions.push(x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y1, z0);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    uvs.push(fU0, fV1, fU1, fV1, fU1, fV0, fU0, fV0);
    colors.push(phaseTag, nG, nB, phaseTag, nG, nB, phaseTag, nG, nB, phaseTag, nG, nB);
    indices.push(vertOffset, vertOffset + 1, vertOffset + 2, vertOffset, vertOffset + 2, vertOffset + 3);
    vertOffset += 4;

    positions.push(x1, y0, z1, x0, y0, z0, x0, y1, z0, x1, y1, z1);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    uvs.push(fU1, fV1, fU0, fV1, fU0, fV0, fU1, fV0);
    colors.push(phaseTag, nG, nB, phaseTag, nG, nB, phaseTag, nG, nB, phaseTag, nG, nB);
    indices.push(vertOffset, vertOffset + 1, vertOffset + 2, vertOffset, vertOffset + 2, vertOffset + 3);
    vertOffset += 4;
  };

  addRadialPlane(Math.PI * 0.18, 0.70, -0.36, 1.24, 1.00);
  addRadialPlane(Math.PI * 0.42, 0.64, -0.36, 1.16, 0.94);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  return geom;
}

/**
 * Creates a sculpted, organically deformed 3D Mini Vulcão geometry for first-person hand rendering.
 */
export function createMiniVolcanoGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  const addTileQuad = (
    x0: number, y0: number, z0: number,
    x1: number, y1: number, z1: number,
    x2: number, y2: number, z2: number,
    x3: number, y3: number, z3: number,
    nx: number, ny: number, nz: number,
    u0: number, v0: number,
    u1: number, v1: number,
    u2: number, v2: number,
    u3: number, v3: number,
    r: number, g: number, b: number,
    tileId: number
  ) => {
    const col = tileId % ATLAS_COLS;
    const row = Math.floor(tileId / ATLAS_COLS);
    const padU = 0.5 / (ATLAS_COLS * TILE_SIZE);
    const padV = 0.5 / (ATLAS_ROWS * TILE_SIZE);
    const baseU = col / ATLAS_COLS + padU;
    const spanU = 1 / ATLAS_COLS - padU * 2;
    const baseV = row / ATLAS_ROWS + padV;
    const spanV = 1 / ATLAS_ROWS - padV * 2;

    positions.push(x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3);
    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
    uvs.push(
      baseU + u0 * spanU, baseV + v0 * spanV,
      baseU + u1 * spanU, baseV + v1 * spanV,
      baseU + u2 * spanU, baseV + v2 * spanV,
      baseU + u3 * spanU, baseV + v3 * spanV
    );
    colors.push(r, g, b, r, g, b, r, g, b, r, g, b);
    indices.push(vertOffset, vertOffset + 1, vertOffset + 2, vertOffset, vertOffset + 2, vertOffset + 3);
    vertOffset += 4;
  };

  const N = 12;
  const vx = new Float32Array(10 * N);
  const vy = new Float32Array(10 * N);
  const vz = new Float32Array(10 * N);
  const cosArr = new Float32Array(N);
  const sinArr = new Float32Array(N);

  const tiltX = 0.06;
  const tiltZ = -0.05;
  const volcHeight = 0.92;
  const baseY = -0.42;
  const spur1Idx = 6;
  const spur2Idx = 10;
  const highPeakIdx = 8;
  const lavaDepthFrac = 0.34;

  for (let i = 0; i < N; i++) {
    const baseAng = (i / N) * Math.PI * 2.0;
    const ang = baseAng + Math.sin(i * 2.3 + 1.2) * 0.10;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    cosArr[i] = cosA;
    sinArr[i] = sinA;

    const lobe2 = Math.cos(ang * 2.0 + 0.7);
    const lobe3 = Math.sin(ang * 3.0 + 1.9);
    const lobe5 = Math.cos(ang * 5.0 - 1.1);
    const isSpur1 = i === spur1Idx;
    const isSpur2 = i === spur2Idx;
    const isHighPeak = i === highPeakIdx;

    const radDeform0 = 1.0 + 0.15 * lobe2 + 0.12 * lobe3 + 0.08 * lobe5 + (isSpur1 ? 0.22 : isSpur2 ? 0.18 : 0.0);
    const radDeform1 = 1.0 + 0.16 * lobe2 + 0.13 * lobe3 + (isSpur1 ? 0.24 : isSpur2 ? 0.20 : 0.0);
    const radDeform2 = 1.0 + 0.14 * lobe2 - 0.11 * lobe3 + (isSpur1 ? 0.18 : isSpur2 ? 0.15 : 0.0);
    const radDeform3 = 1.0 + 0.11 * lobe3 + 0.09 * lobe5;

    const rimElev = isHighPeak
      ? 1.08
      : isSpur1 || isSpur2
        ? 1.01
        : 0.90 + 0.07 * lobe3 + ((i & 1) === 0 ? 0.04 : -0.04);

    const r0 = 0.48 * radDeform0;
    vx[0 * N + i] = cosA * r0;
    vy[0 * N + i] = baseY;
    vz[0 * N + i] = sinA * r0;

    const r1 = 0.40 * radDeform1;
    vx[1 * N + i] = 0.20 * tiltX + cosA * r1;
    vy[1 * N + i] = baseY + (0.22 + 0.05 * lobe5) * volcHeight;
    vz[1 * N + i] = 0.20 * tiltZ + sinA * r1;

    const r2 = 0.31 * radDeform2;
    vx[2 * N + i] = 0.50 * tiltX + cosA * r2;
    vy[2 * N + i] = baseY + (0.48 + 0.05 * lobe2) * volcHeight;
    vz[2 * N + i] = 0.50 * tiltZ + sinA * r2;

    const r3 = 0.24 * radDeform3;
    vx[3 * N + i] = 0.82 * tiltX + cosA * r3;
    vy[3 * N + i] = baseY + (0.74 + 0.04 * lobe3) * volcHeight;
    vz[3 * N + i] = 0.82 * tiltZ + sinA * r3;

    const r4 = 0.195 * (1.0 + 0.08 * lobe2 + 0.06 * lobe5);
    vx[4 * N + i] = tiltX + cosA * r4;
    vy[4 * N + i] = baseY + rimElev * volcHeight;
    vz[4 * N + i] = tiltZ + sinA * r4;

    const r5 = 0.152 * (1.0 + 0.07 * lobe2);
    vx[5 * N + i] = tiltX + cosA * r5;
    vy[5 * N + i] = baseY + (rimElev - 0.025) * volcHeight;
    vz[5 * N + i] = tiltZ + sinA * r5;

    const r6 = 0.124 * (1.0 + 0.06 * lobe3);
    vx[6 * N + i] = 0.94 * tiltX + cosA * r6;
    vy[6 * N + i] = baseY + (rimElev * 0.68 + 0.03 * lobe2) * volcHeight;
    vz[6 * N + i] = 0.94 * tiltZ + sinA * r6;

    const r7 = 0.098 * (1.0 + 0.05 * lobe2);
    vx[7 * N + i] = 0.88 * tiltX + cosA * r7;
    vy[7 * N + i] = baseY + (lavaDepthFrac + 0.15) * volcHeight;
    vz[7 * N + i] = 0.88 * tiltZ + sinA * r7;

    const r8 = 0.074 * (1.0 + 0.04 * lobe3);
    vx[8 * N + i] = 0.82 * tiltX + cosA * r8;
    vy[8 * N + i] = baseY + lavaDepthFrac * volcHeight;
    vz[8 * N + i] = 0.82 * tiltZ + sinA * r8;

    const r9 = 0.030;
    vx[9 * N + i] = 0.80 * tiltX + cosA * r9;
    vy[9 * N + i] = baseY + (lavaDepthFrac + 0.022) * volcHeight;
    vz[9 * N + i] = 0.80 * tiltZ + sinA * r9;
  }

  for (let r = 0; r < 4; r++) {
    const v0Uv = 1.0 - r * 0.25;
    const v1Uv = 1.0 - (r + 1) * 0.25;
    const tierBoost = r === 0 ? 0.82 : r === 1 ? 0.90 : r === 2 ? 0.98 : 1.04;

    for (let i = 0; i < N; i++) {
      const next = (i + 1) % N;
      const i0 = r * N + i;
      const i1 = r * N + next;
      const t0 = (r + 1) * N + i;
      const t1 = (r + 1) * N + next;
      const midCos = (cosArr[i] + cosArr[next]) * 0.5;
      const midSin = (sinArr[i] + sinArr[next]) * 0.5;
      const u0Uv = (i % 4) * 0.25;
      const u1Uv = u0Uv + 0.25;
      const shade = tierBoost * ((i & 1) === 0 ? 1.04 : 0.94);

      addTileQuad(
        vx[i0], vy[i0], vz[i0],
        vx[t0], vy[t0], vz[t0],
        vx[t1], vy[t1], vz[t1],
        vx[i1], vy[i1], vz[i1],
        midCos, 0.45, midSin,
        u0Uv, v0Uv,
        u0Uv, v1Uv,
        u1Uv, v1Uv,
        u1Uv, v0Uv,
        shade, shade, shade,
        TILE.MINI_VOLCANO_SIDE
      );
    }
  }

  for (let i = 0; i < N; i++) {
    const next = (i + 1) % N;
    const o0 = 4 * N + i;
    const o1 = 4 * N + next;
    const in0 = 5 * N + i;
    const in1 = 5 * N + next;
    const rimShade = (i & 1) === 0 ? 1.06 : 0.96;

    addTileQuad(
      vx[in0], vy[in0], vz[in0],
      vx[in1], vy[in1], vz[in1],
      vx[o1], vy[o1], vz[o1],
      vx[o0], vy[o0], vz[o0],
      0, 1, 0,
      0, 0.25, 0.5, 0.25, 0.5, 0, 0, 0,
      rimShade, rimShade, rimShade,
      TILE.MINI_VOLCANO_SIDE
    );
  }

  for (let r = 5; r <= 7; r++) {
    const isUpperCliff = r === 5;
    const isMidGorge = r === 6;
    const throatTile = isUpperCliff || isMidGorge ? TILE.MINI_VOLCANO_SIDE : TILE.MINI_VOLCANO;
    const tR = isUpperCliff ? 0.78 : isMidGorge ? 1.06 : 1.48;
    const tG = isUpperCliff ? 0.76 : isMidGorge ? 0.82 : 1.12;
    const tB = isUpperCliff ? 0.75 : isMidGorge ? 0.72 : 0.82;

    for (let i = 0; i < N; i++) {
      const next = (i + 1) % N;
      const up0 = r * N + i;
      const up1 = r * N + next;
      const dn0 = (r + 1) * N + i;
      const dn1 = (r + 1) * N + next;
      const midCos = (cosArr[i] + cosArr[next]) * 0.5;
      const midSin = (sinArr[i] + sinArr[next]) * 0.5;

      addTileQuad(
        vx[dn0], vy[dn0], vz[dn0],
        vx[dn1], vy[dn1], vz[dn1],
        vx[up1], vy[up1], vz[up1],
        vx[up0], vy[up0], vz[up0],
        -midCos, 0.5, -midSin,
        0.2, 0.25, 0.8, 0.25, 0.8, 0, 0.2, 0,
        tR, tG, tB,
        throatTile
      );
    }
  }

  for (let i = 0; i < N; i++) {
    const next = (i + 1) % N;
    const o0 = 8 * N + i;
    const o1 = 8 * N + next;
    const in0 = 9 * N + i;
    const in1 = 9 * N + next;
    addTileQuad(
      vx[in0], vy[in0], vz[in0],
      vx[in1], vy[in1], vz[in1],
      vx[o1], vy[o1], vz[o1],
      vx[o0], vy[o0], vz[o0],
      0, 1, 0,
      0.35, 0.35, 0.65, 0.35, 0.85, 0.85, 0.15, 0.85,
      1.6, 1.3, 0.95,
      TILE.LAVA
    );
  }

  for (let k = 0; k < 5; k++) {
    const c0 = 9 * N + 0;
    const c1 = 9 * N + (11 - 2 * k);
    const c2 = 9 * N + (10 - 2 * k);
    const c3 = 9 * N + (9 - 2 * k);
    addTileQuad(
      vx[c0], vy[c0], vz[c0],
      vx[c1], vy[c1], vz[c1],
      vx[c2], vy[c2], vz[c2],
      vx[c3], vy[c3], vz[c3],
      0, 1, 0,
      0.5, 0.5, 0.75, 0.5, 0.75, 0.75, 0.5, 0.75,
      1.7, 1.4, 0.98,
      TILE.LAVA
    );
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  return geom;
}

export function getOrCreateMultiBoxBlockGeometry(_boxesOrBlockId?: any): any {
  return new THREE.BoxGeometry(1, 1, 1);
}

export function createSmallStonesGeometry(variant: number = 1): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  const addBox = (
    minX: number, maxX: number,
    minY: number, maxY: number,
    minZ: number, maxZ: number,
    tileIdx: number,
    r: number, g: number, b: number
  ) => {
    const col = tileIdx % ATLAS_COLS;
    const row = Math.floor(tileIdx / ATLAS_COLS);
    const halfPxU = 0.5 / (ATLAS_COLS * TILE_SIZE);
    const halfPxV = 0.5 / (ATLAS_ROWS * TILE_SIZE);
    const uMin = (col / ATLAS_COLS) + halfPxU;
    const uMax = ((col + 1) / ATLAS_COLS) - halfPxU;
    const vMin = (row / ATLAS_ROWS) + halfPxV;
    const vMax = ((row + 1) / ATLAS_ROWS) - halfPxV;

    const addFace = (
      p0: [number, number, number],
      p1: [number, number, number],
      p2: [number, number, number],
      p3: [number, number, number],
      norm: [number, number, number],
      faceR: number, faceG: number, faceB: number
    ) => {
      positions.push(...p0, ...p1, ...p2, ...p3);
      normals.push(...norm, ...norm, ...norm, ...norm);
      uvs.push(uMin, vMin, uMax, vMin, uMax, vMax, uMin, vMax);
      colors.push(faceR, faceG, faceB, faceR, faceG, faceB, faceR, faceG, faceB, faceR, faceG, faceB);
      indices.push(vertOffset, vertOffset + 1, vertOffset + 2, vertOffset, vertOffset + 2, vertOffset + 3);
      vertOffset += 4;
    };

    addFace([minX, maxY, minZ], [maxX, maxY, minZ], [maxX, maxY, maxZ], [minX, maxY, maxZ], [0, 1, 0], r, g, b);
    addFace([minX, minY, maxZ], [maxX, minY, maxZ], [maxX, minY, minZ], [minX, minY, minZ], [0, -1, 0], r * 0.6, g * 0.6, b * 0.6);
    addFace([maxX, minY, minZ], [maxX, maxY, minZ], [maxX, maxY, maxZ], [maxX, minY, maxZ], [1, 0, 0], r * 0.85, g * 0.85, b * 0.85);
    addFace([minX, minY, maxZ], [minX, maxY, maxZ], [minX, maxY, minZ], [minX, minY, minZ], [-1, 0, 0], r * 0.85, g * 0.85, b * 0.85);
    addFace([minX, minY, minZ], [maxX, minY, minZ], [maxX, maxY, minZ], [minX, maxY, minZ], [0, 0, 1], r * 0.9, g * 0.9, b * 0.9);
    addFace([maxX, minY, maxZ], [minX, minY, maxZ], [minX, maxY, maxZ], [maxX, maxY, maxZ], [0, 0, -1], r * 0.9, g * 0.9, b * 0.9);
  };

  const seed = (variant * 31) % 100;
  const numPebbles = 2 + (variant % 3);
  const tile = TILE.STONE;

  for (let i = 0; i < numPebbles; i++) {
    const ox = ((i === 0 ? 0 : (i === 1 ? 0.15 : -0.15)) + Math.sin(seed + i) * 0.05);
    const oz = ((i === 0 ? 0 : (i === 1 ? -0.12 : 0.14)) + Math.cos(seed + i) * 0.05);
    const sx = 0.08 + ((variant + i) % 4) * 0.02;
    const sy = 0.05 + ((variant * 2 + i) % 3) * 0.02;
    const sz = 0.08 + ((variant + i * 2) % 4) * 0.02;
    const shade = 0.85 + (i * 0.07);
    addBox(ox - sx, ox + sx, -0.2, -0.2 + sy * 2, oz - sz, oz + sz, tile, shade, shade, shade);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  return geom;
}

export function createAnimalSpawnItemGeometry(blockId: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  const addBox = (
    minX: number, maxX: number,
    minY: number, maxY: number,
    minZ: number, maxZ: number,
    tileIdx: number,
    r: number, g: number, b: number
  ) => {
    const col = tileIdx % ATLAS_COLS;
    const row = Math.floor(tileIdx / ATLAS_COLS);
    const halfPxU = 0.5 / (ATLAS_COLS * TILE_SIZE);
    const halfPxV = 0.5 / (ATLAS_ROWS * TILE_SIZE);
    const uMin = (col / ATLAS_COLS) + halfPxU;
    const uMax = ((col + 1) / ATLAS_COLS) - halfPxU;
    const vMin = (row / ATLAS_ROWS) + halfPxV;
    const vMax = ((row + 1) / ATLAS_ROWS) - halfPxV;

    const addFace = (
      p0: [number, number, number],
      p1: [number, number, number],
      p2: [number, number, number],
      p3: [number, number, number],
      norm: [number, number, number],
      faceR: number, faceG: number, faceB: number
    ) => {
      positions.push(...p0, ...p1, ...p2, ...p3);
      normals.push(...norm, ...norm, ...norm, ...norm);
      uvs.push(uMin, vMin, uMax, vMin, uMax, vMax, uMin, vMax);
      colors.push(faceR, faceG, faceB, faceR, faceG, faceB, faceR, faceG, faceB, faceR, faceG, faceB);
      indices.push(vertOffset, vertOffset + 1, vertOffset + 2, vertOffset, vertOffset + 2, vertOffset + 3);
      vertOffset += 4;
    };

    addFace([minX, maxY, minZ], [maxX, maxY, minZ], [maxX, maxY, maxZ], [minX, maxY, maxZ], [0, 1, 0], r, g, b);
    addFace([minX, minY, maxZ], [maxX, minY, maxZ], [maxX, minY, minZ], [minX, minY, minZ], [0, -1, 0], r * 0.6, g * 0.6, b * 0.6);
    addFace([maxX, minY, minZ], [maxX, maxY, minZ], [maxX, maxY, maxZ], [maxX, minY, maxZ], [1, 0, 0], r * 0.85, g * 0.85, b * 0.85);
    addFace([minX, minY, maxZ], [minX, maxY, maxZ], [minX, maxY, minZ], [minX, minY, minZ], [-1, 0, 0], r * 0.85, g * 0.85, b * 0.85);
    addFace([minX, minY, minZ], [maxX, minY, minZ], [maxX, maxY, minZ], [minX, maxY, minZ], [0, 0, 1], r * 0.9, g * 0.9, b * 0.9);
    addFace([maxX, minY, maxZ], [minX, minY, maxZ], [minX, maxY, maxZ], [maxX, maxY, maxZ], [0, 0, -1], r * 0.9, g * 0.9, b * 0.9);
  };

  const tile = TILE.STONE;
  const cr = ((blockId * 67) % 255) / 255 * 0.6 + 0.4;
  const cg = ((blockId * 131) % 255) / 255 * 0.6 + 0.4;
  const cb = ((blockId * 197) % 255) / 255 * 0.6 + 0.4;

  addBox(-0.16, 0.16, -0.16, 0.16, -0.16, 0.16, tile, cr, cg, cb);
  addBox(-0.11, 0.11, 0.16, 0.26, -0.11, 0.11, tile, cr * 1.1, cg * 1.1, cb * 1.1);
  addBox(-0.11, 0.11, -0.24, -0.16, -0.11, 0.11, tile, cr * 0.8, cg * 0.8, cb * 0.8);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  return geom;
}
