import { MIN_WORLD_Y } from '../procedural';
import { BlockType, TILE, isCorpsePartBlock } from '../BlockRegistry';
import type { QuadVertexConsumer } from '../renderables/GeometryStrategies';
import {
  ID_BLOOD,
  TILE_SIDE,
  TILE_TOP,
  ensureFaceCapacity,
  geomCounters,
} from './WorkerConstantsAndBuffers';

// Pre-allocated scratch buffers for zero-allocation 3D sculpted Mini Volcano geometry (10 rings x 12 sectors)
const MV_RINGS = 10;
const MV_SECTORS = 12;
const mvVx = new Float32Array(MV_RINGS * MV_SECTORS);
const mvVy = new Float32Array(MV_RINGS * MV_SECTORS);
const mvVz = new Float32Array(MV_RINGS * MV_SECTORS);
const mvCos = new Float32Array(MV_SECTORS);
const mvSin = new Float32Array(MV_SECTORS);

export type AddFloraBoxFn = (
  rx0: number,
  rx1: number,
  ry0: number,
  ry1: number,
  rz0: number,
  rz1: number,
  tileId: number,
  rMult?: number,
  gMult?: number,
  bMult?: number,
  omitBottom?: boolean
) => void;

export function emitMiniVolcanoGeometry(params: {
  consumer: QuadVertexConsumer;
  block: number;
  startX: number;
  startZ: number;
  wx: number;
  wy: number;
  wz: number;
  s: number;
  resetColor: () => void;
}): void {
  const { consumer, block, startX, startZ, wx, wy, wz, s, resetColor } = params;
  const N = MV_SECTORS; // 12 angular sectors around 360°
  const sideTile = TILE_SIDE[block] || 540;
  const craterTile = TILE_TOP[block] || 541;
  const lavaTile = 501;

  ensureFaceCapacity(geomCounters.quadCount + 140);

  let h =
    (Math.imul((startX + wx) | 0, 374761393) +
      Math.imul(wy | 0, 668265263) +
      Math.imul((startZ + wz) | 0, 2147483647)) |
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  const rand0 = ((h >>> 0) & 0xff) * 0.0039215686;
  const rand1 = ((h >>> 8) & 0xff) * 0.0039215686;
  const rand2 = ((h >>> 16) & 0xff) * 0.0039215686;
  const rand3 = ((h >>> 24) & 0xff) * 0.0039215686;

  // 6 distinct morphological varieties
  const variant = ((h >>> 3) & 0x7fffffff) % 6;

  const baseCx = wx + (0.50 + (rand0 - 0.5) * 0.08) * s;
  const baseCz = wz + (0.50 + (rand1 - 0.5) * 0.08) * s;
  const leanAng = rand2 * Math.PI * 2.0;

  let volcHeight = (0.94 + rand1 * 0.18) * s;
  let baseScale = 1.00;
  let bellyScale = 1.00;
  let craterScale = 1.00;
  let leanMag = (0.065 + rand3 * 0.045) * s;
  let twistStep = 0.0;
  let lavaDepthFrac = 0.34;

  if (variant === 1) {
    volcHeight = (0.68 + rand1 * 0.14) * s;
    baseScale = 1.12;
    bellyScale = 1.16;
    craterScale = 1.36;
    leanMag = (0.04 + rand3 * 0.03) * s;
    lavaDepthFrac = 0.30;
  } else if (variant === 2) {
    volcHeight = (1.18 + rand1 * 0.22) * s;
    baseScale = 0.88;
    bellyScale = 0.84;
    craterScale = 0.78;
    leanMag = (0.105 + rand3 * 0.055) * s;
    lavaDepthFrac = 0.38;
  } else if (variant === 3) {
    volcHeight = (0.96 + rand1 * 0.16) * s;
    baseScale = 1.04;
    bellyScale = 0.98;
    craterScale = 1.08;
    lavaDepthFrac = 0.33;
  } else if (variant === 4) {
    volcHeight = (0.88 + rand1 * 0.18) * s;
    baseScale = 1.08;
    bellyScale = 1.20;
    craterScale = 0.94;
    twistStep = (rand0 > 0.5 ? 1.0 : -1.0) * 0.14;
    lavaDepthFrac = 0.35;
  } else if (variant === 5) {
    volcHeight = (0.92 + rand1 * 0.20) * s;
    baseScale = 1.06;
    bellyScale = 1.05;
    craterScale = 1.18;
    leanMag = (0.08 + rand3 * 0.04) * s;
    lavaDepthFrac = 0.31;
  }

  const tiltX = Math.cos(leanAng) * leanMag;
  const tiltZ = Math.sin(leanAng) * leanMag;

  const rotOffset = rand0 * Math.PI * 2.0;
  const featureIdx = ((h >>> 5) & 0x7fffffff) % N;
  const spur1Idx = (featureIdx + 3) % N;
  const spur2Idx = (featureIdx + 8) % N;
  const highPeakIdx = (featureIdx + 6) % N;
  const horn2Idx = (highPeakIdx + 6) % N;

  for (let i = 0; i < N; i++) {
    const baseAng = (i / N) * Math.PI * 2.0 + rotOffset;
    const angWarp =
      Math.sin(i * 2.3 + rand1 * 6.28) * 0.10 +
      Math.cos(i * 3.7 + rand2 * 6.28) * 0.05;
    const ang = baseAng + angWarp;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    mvCos[i] = cosA;
    mvSin[i] = sinA;

    const lobe2 = Math.cos(ang * 2.0 + rand0 * 6.28);
    const lobe3 = Math.sin(ang * 3.0 + rand2 * 6.28);
    const lobe4 = Math.cos(ang * 4.0 + rand1 * 6.28);
    const lobe5 = Math.cos(ang * 5.0 - rand3 * 6.28);

    const isSpur1 = i === spur1Idx;
    const isSpur2 = i === spur2Idx;
    const isHighPeak = i === highPeakIdx;

    const spurBoost0 = isSpur1 ? 0.22 : isSpur2 ? 0.18 : 0.0;
    const spurBoost1 = isSpur1 ? 0.24 : isSpur2 ? 0.20 : 0.0;
    const spurBoost2 = isSpur1 ? 0.16 : isSpur2 ? 0.14 : 0.0;

    const radDeform0 =
      baseScale * (1.0 + 0.15 * lobe2 + 0.12 * lobe3 + 0.08 * lobe5 + spurBoost0);
    const radDeform1 =
      baseScale * (1.0 + 0.15 * lobe2 + 0.12 * lobe3 + 0.06 * lobe4 + spurBoost1);
    const radDeform2 =
      bellyScale * (1.0 + 0.14 * lobe2 - 0.10 * lobe3 + 0.07 * lobe4 + spurBoost2);
    const radDeform3 =
      craterScale * (1.0 + 0.11 * lobe3 + 0.08 * lobe5);

    let rimElev: number;
    if (variant === 1) {
      rimElev = 0.88 + 0.08 * lobe3 + 0.06 * lobe4 + ((i & 1) === 0 ? 0.04 : -0.03);
    } else if (variant === 2) {
      rimElev = 0.94 + 0.09 * lobe2 + (isHighPeak ? 0.14 : 0.0) + ((i & 1) === 0 ? 0.05 : -0.04);
    } else if (variant === 3) {
      const hornWave = Math.cos((i - highPeakIdx) * (Math.PI * 2.0 / N) * 2.0);
      rimElev = 0.92 + 0.18 * hornWave + (isHighPeak || i === horn2Idx ? 0.07 : 0.0) + 0.04 * lobe5;
    } else if (variant === 4) {
      rimElev = 0.91 + 0.10 * lobe3 + 0.07 * lobe2 + ((i & 1) === 0 ? 0.04 : -0.04);
    } else if (variant === 5) {
      const obliqueWave = Math.cos((i - highPeakIdx) * (Math.PI * 2.0 / N));
      rimElev = 0.90 + 0.21 * obliqueWave + 0.05 * lobe3 + ((i & 1) === 0 ? 0.03 : -0.03);
    } else {
      rimElev =
        isHighPeak
          ? 1.10
          : isSpur1 || isSpur2
            ? 1.01
            : 0.89 + 0.08 * lobe3 + 0.05 * lobe2 + ((i & 1) === 0 ? 0.05 : -0.04);
    }

    const cosA1 = twistStep !== 0.0 ? Math.cos(ang + twistStep * 1.0) : cosA;
    const sinA1 = twistStep !== 0.0 ? Math.sin(ang + twistStep * 1.0) : sinA;
    const cosA2 = twistStep !== 0.0 ? Math.cos(ang + twistStep * 2.0) : cosA;
    const sinA2 = twistStep !== 0.0 ? Math.sin(ang + twistStep * 2.0) : sinA;
    const cosA3 = twistStep !== 0.0 ? Math.cos(ang + twistStep * 3.0) : cosA;
    const sinA3 = twistStep !== 0.0 ? Math.sin(ang + twistStep * 3.0) : sinA;
    const cosA4 = twistStep !== 0.0 ? Math.cos(ang + twistStep * 3.6) : cosA;
    const sinA4 = twistStep !== 0.0 ? Math.sin(ang + twistStep * 3.6) : sinA;

    const r0 = 0.50 * radDeform0 * s;
    mvVx[0 * N + i] = baseCx + cosA * r0;
    mvVy[0 * N + i] = wy - 0.05 * s;
    mvVz[0 * N + i] = baseCz + sinA * r0;

    const r1 = 0.42 * radDeform1 * s;
    mvVx[1 * N + i] = baseCx + 0.20 * tiltX + cosA1 * r1;
    mvVy[1 * N + i] = wy + (0.22 + 0.05 * lobe5 + (isSpur1 || isSpur2 ? 0.05 : 0.0)) * volcHeight;
    mvVz[1 * N + i] = baseCz + 0.20 * tiltZ + sinA1 * r1;

    const r2 = 0.33 * radDeform2 * s;
    mvVx[2 * N + i] = baseCx + 0.50 * tiltX + cosA2 * r2;
    mvVy[2 * N + i] = wy + (0.48 + 0.05 * lobe2) * volcHeight;
    mvVz[2 * N + i] = baseCz + 0.50 * tiltZ + sinA2 * r2;

    const r3 = 0.255 * radDeform3 * s;
    mvVx[3 * N + i] = baseCx + 0.82 * tiltX + cosA3 * r3;
    mvVy[3 * N + i] = wy + (0.74 + 0.04 * lobe3) * volcHeight;
    mvVz[3 * N + i] = baseCz + 0.82 * tiltZ + sinA3 * r3;

    const r4 = 0.21 * craterScale * (1.0 + 0.09 * lobe2 + 0.06 * lobe5) * s;
    mvVx[4 * N + i] = baseCx + 1.00 * tiltX + cosA4 * r4;
    mvVy[4 * N + i] = wy + rimElev * volcHeight;
    mvVz[4 * N + i] = baseCz + 1.00 * tiltZ + sinA4 * r4;

    const r5 = 0.162 * craterScale * (1.0 + 0.08 * lobe2 - 0.05 * lobe3) * s;
    mvVx[5 * N + i] = baseCx + 1.00 * tiltX + cosA4 * r5;
    mvVy[5 * N + i] = wy + (rimElev - 0.025) * volcHeight;
    mvVz[5 * N + i] = baseCz + 1.00 * tiltZ + sinA4 * r5;

    const r6 = 0.132 * craterScale * (1.0 + 0.07 * lobe3) * s;
    mvVx[6 * N + i] = baseCx + 0.94 * tiltX + cosA3 * r6;
    mvVy[6 * N + i] = wy + (rimElev * 0.68 + 0.03 * lobe2) * volcHeight;
    mvVz[6 * N + i] = baseCz + 0.94 * tiltZ + sinA3 * r6;

    const r7 = 0.104 * craterScale * (1.0 + 0.06 * lobe2) * s;
    mvVx[7 * N + i] = baseCx + 0.88 * tiltX + cosA2 * r7;
    mvVy[7 * N + i] = wy + (lavaDepthFrac + 0.15 + 0.02 * lobe3) * volcHeight;
    mvVz[7 * N + i] = baseCz + 0.88 * tiltZ + sinA2 * r7;

    const r8 = 0.078 * craterScale * (1.0 + 0.05 * lobe3) * s;
    mvVx[8 * N + i] = baseCx + 0.82 * tiltX + cosA1 * r8;
    mvVy[8 * N + i] = wy + lavaDepthFrac * volcHeight;
    mvVz[8 * N + i] = baseCz + 0.82 * tiltZ + sinA1 * r8;

    const r9 = 0.032 * craterScale * s;
    mvVx[9 * N + i] = baseCx + 0.80 * tiltX + cosA * r9;
    mvVy[9 * N + i] = wy + (lavaDepthFrac + 0.022) * volcHeight;
    mvVz[9 * N + i] = baseCz + 0.80 * tiltZ + sinA * r9;
  }

  for (let r = 0; r < 4; r++) {
    const v0Uv = 1.0 - r * 0.25;
    const v1Uv = 1.0 - (r + 1) * 0.25;
    const tierBoost = r === 0 ? 0.78 : r === 1 ? 0.88 : r === 2 ? 0.96 : 1.04;

    for (let i = 0; i < N; i++) {
      const next = (i + 1) % N;
      const i0 = r * N + i;
      const i1 = r * N + next;
      const t0 = (r + 1) * N + i;
      const t1 = (r + 1) * N + next;

      const midCos = (mvCos[i] + mvCos[next]) * 0.5;
      const midSin = (mvSin[i] + mvSin[next]) * 0.5;
      const nxInt = Math.round(midCos) | 0;
      const nzInt = Math.round(midSin) | 0;

      const u0Uv = (i % 4) * 0.25;
      const u1Uv = u0Uv + 0.25;

      const dirShade = (0.84 + 0.16 * (midCos * 0.6 + midSin * 0.8)) * tierBoost;
      const cragContrast = (i & 1) === 0 ? 1.04 : 0.94;
      const qShade = dirShade * cragContrast;

      consumer.addQuad(
        mvVx[i0], mvVy[i0], mvVz[i0],
        mvVx[t0], mvVy[t0], mvVz[t0],
        mvVx[t1], mvVy[t1], mvVz[t1],
        mvVx[i1], mvVy[i1], mvVz[i1],
        nxInt, 1, nzInt,
        u0Uv, v0Uv,
        u0Uv, v1Uv,
        u1Uv, v1Uv,
        u1Uv, v0Uv,
        qShade, qShade, qShade,
        sideTile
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

    consumer.addQuad(
      mvVx[in0], mvVy[in0], mvVz[in0],
      mvVx[in1], mvVy[in1], mvVz[in1],
      mvVx[o1], mvVy[o1], mvVz[o1],
      mvVx[o0], mvVy[o0], mvVz[o0],
      0, 1, 0,
      0.0, 0.25,
      0.5, 0.25,
      0.5, 0.0,
      0.0, 0.0,
      rimShade, rimShade, rimShade,
      sideTile
    );
  }

  for (let r = 5; r <= 7; r++) {
    const isUpperCliff = r === 5;
    const isMidGorge = r === 6;
    const throatTile = isUpperCliff || isMidGorge ? sideTile : craterTile;

    const baseTR = isUpperCliff ? 0.78 : isMidGorge ? 1.06 : 1.58;
    const baseTG = isUpperCliff ? 0.76 : isMidGorge ? 0.82 : 1.14;
    const baseTB = isUpperCliff ? 0.75 : isMidGorge ? 0.72 : 0.80;

    const vTopUv = (r - 5) * 0.30;
    const vBotUv = vTopUv + 0.30;

    for (let i = 0; i < N; i++) {
      const next = (i + 1) % N;
      const up0 = r * N + i;
      const up1 = r * N + next;
      const dn0 = (r + 1) * N + i;
      const dn1 = (r + 1) * N + next;

      const midCos = (mvCos[i] + mvCos[next]) * 0.5;
      const midSin = (mvSin[i] + mvSin[next]) * 0.5;
      const inNx = (-Math.round(midCos)) | 0;
      const inNz = (-Math.round(midSin)) | 0;

      const innerShade = 0.90 + 0.10 * (-midCos * 0.6 - midSin * 0.8);
      const u0Uv = (i % 4) * 0.25;
      const u1Uv = u0Uv + 0.25;

      consumer.addQuad(
        mvVx[dn0], mvVy[dn0], mvVz[dn0],
        mvVx[dn1], mvVy[dn1], mvVz[dn1],
        mvVx[up1], mvVy[up1], mvVz[up1],
        mvVx[up0], mvVy[up0], mvVz[up0],
        inNx, 1, inNz,
        u0Uv, vBotUv,
        u1Uv, vBotUv,
        u1Uv, vTopUv,
        u0Uv, vTopUv,
        baseTR * innerShade,
        baseTG * innerShade,
        baseTB * innerShade,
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

    consumer.addQuad(
      mvVx[in0], mvVy[in0], mvVz[in0],
      mvVx[in1], mvVy[in1], mvVz[in1],
      mvVx[o1], mvVy[o1], mvVz[o1],
      mvVx[o0], mvVy[o0], mvVz[o0],
      0, 1, 0,
      0.35, 0.35,
      0.65, 0.35,
      0.85, 0.85,
      0.15, 0.85,
      1.92, 1.48, 0.94,
      lavaTile
    );
  }

  for (let k = 0; k < 5; k++) {
    const c0 = 9 * N + 0;
    const c1 = 9 * N + (11 - 2 * k);
    const c2 = 9 * N + (10 - 2 * k);
    const c3 = 9 * N + (9 - 2 * k);

    consumer.addQuad(
      mvVx[c0], mvVy[c0], mvVz[c0],
      mvVx[c1], mvVy[c1], mvVz[c1],
      mvVx[c2], mvVy[c2], mvVz[c2],
      mvVx[c3], mvVy[c3], mvVz[c3],
      0, 1, 0,
      0.50, 0.50,
      0.75, 0.50,
      0.75, 0.75,
      0.50, 0.75,
      2.04, 1.60, 0.98,
      lavaTile
    );
  }

  for (let k = 0; k < 5; k++) {
    const b0 = 0 * N + 0;
    const b1 = 0 * N + (2 * k + 1);
    const b2 = 0 * N + (2 * k + 2);
    const b3 = 0 * N + (2 * k + 3);

    consumer.addQuad(
      mvVx[b0], mvVy[b0], mvVz[b0],
      mvVx[b1], mvVy[b1], mvVz[b1],
      mvVx[b2], mvVy[b2], mvVz[b2],
      mvVx[b3], mvVy[b3], mvVz[b3],
      0, -1, 0,
      0.0, 0.0,
      1.0, 0.0,
      1.0, 1.0,
      0.0, 1.0,
      0.55, 0.55, 0.55,
      sideTile
    );
  }

  resetColor();
  const smokeCx = baseCx + 0.94 * tiltX;
  const smokeCz = baseCz + 0.94 * tiltZ;
  const smokeY0 = wy + (lavaDepthFrac + 0.14) * volcHeight;
  const smokeY1 = wy + volcHeight + 0.45 * s;
  const smokeHalfW = 0.22 * craterScale * s;
  const volcSmokeSeed = Math.max(
    0.02,
    Math.min(0.98, (rand0 * 0.61 + rand2 * 0.39 + rand3 * 0.37) % 1.0)
  );

  const addVolcSmokePlane = (angleRad: number) => {
    const cosP = Math.cos(angleRad);
    const sinP = Math.sin(angleRad);
    const sx0 = smokeCx - cosP * smokeHalfW;
    const sz0 = smokeCz - sinP * smokeHalfW;
    const sx1 = smokeCx + cosP * smokeHalfW;
    const sz1 = smokeCz + sinP * smokeHalfW;
    const nG = -sinP * 0.5 + 0.5;
    const nB = cosP * 0.5 + 0.5;

    consumer.addQuad(
      sx0, smokeY1, sz0,
      sx1, smokeY1, sz1,
      sx1, smokeY0, sz1,
      sx0, smokeY0, sz0,
      0, 1, 0,
      0, 1, 1, 1, 1, 0, 0, 0,
      volcSmokeSeed, nG, nB,
      543
    );
    consumer.addQuad(
      sx1, smokeY1, sz1,
      sx0, smokeY1, sz0,
      sx0, smokeY0, sz0,
      sx1, smokeY0, sz1,
      0, 1, 0,
      1, 1, 0, 1, 0, 0, 1, 0,
      volcSmokeSeed, nG, nB,
      543
    );
  };

  addVolcSmokePlane(rotOffset);
  addVolcSmokePlane(rotOffset + Math.PI / 3.0);
  addVolcSmokePlane(rotOffset + (Math.PI * 2.0) / 3.0);
}

export function emitCorpsePartGeometry(params: {
  consumer: QuadVertexConsumer;
  addBox: AddFloraBoxFn;
  block: number;
  lx: number;
  ly: number;
  lz: number;
  startX: number;
  startZ: number;
  wx: number;
  wy: number;
  wz: number;
  s: number;
  lod: number;
  getBlock: (lx: number, ly: number, lz: number) => number;
}): void {
  const { consumer, addBox, block, lx, ly, lz, startX, startZ, wx, wy, wz, s, lod, getBlock } = params;

  const belowBlock = getBlock(lx, ly - 1, lz);
  const aboveBlock = getBlock(lx, ly + 1, lz);
  const hasCorpseBelow = isCorpsePartBlock(belowBlock);
  const hasCorpseAbove = isCorpsePartBlock(aboveBlock);
  const hasBloodBelow = belowBlock === ID_BLOOD;
  const isStacked = hasCorpseBelow || hasCorpseAbove;

  if (
    hasCorpseAbove &&
    isCorpsePartBlock(getBlock(lx + 1, ly, lz)) &&
    isCorpsePartBlock(getBlock(lx - 1, ly, lz)) &&
    isCorpsePartBlock(getBlock(lx, ly, lz + 1)) &&
    isCorpsePartBlock(getBlock(lx, ly, lz - 1))
  ) {
    return;
  }

  const variantIdx = Math.max(0, Math.min(107, block - BlockType.CORPSE_PART_START));
  const partIdx = Math.floor(variantIdx / 12);
  const stateIdx = variantIdx % 12;

  const hSeed =
    ((startX + wx) * 73856093) ^
    ((MIN_WORLD_Y + wy) * 19349663) ^
    ((startZ + wz) * 83492791) ^
    (variantIdx * 374761393);
  const rand0 = ((hSeed >>> 0) & 0xff) / 255.0;
  const rand1 = ((hSeed >>> 8) & 0xff) / 255.0;
  const rand2 = ((hSeed >>> 16) & 0xff) / 255.0;

  const rotMode = (stateIdx + (hSeed & 3)) & 3;
  const cx = 0.50 + (rand0 - 0.5) * 0.06;
  const cz = 0.50 + (rand1 - 0.5) * 0.06;

  const addRotBox = (
    dx0: number,
    dx1: number,
    ry0: number,
    ry1: number,
    dz0: number,
    dz1: number,
    tId: number,
    rM: number = 1.0,
    gM: number = 1.0,
    bM: number = 1.0,
    omitBot: boolean = true
  ) => {
    let rx0: number, rx1: number, rz0: number, rz1: number;
    if (rotMode === 0) {
      rx0 = cx + dx0;
      rx1 = cx + dx1;
      rz0 = cz + dz0;
      rz1 = cz + dz1;
    } else if (rotMode === 1) {
      rx0 = cx + dz0;
      rx1 = cx + dz1;
      rz0 = cz - dx1;
      rz1 = cz - dx0;
    } else if (rotMode === 2) {
      rx0 = cx - dx1;
      rx1 = cx - dx0;
      rz0 = cz - dz1;
      rz1 = cz - dz0;
    } else {
      rx0 = cx - dz1;
      rx1 = cx - dz0;
      rz0 = cz + dx0;
      rz1 = cz + dx1;
    }
    addBox(rx0, rx1, ry0, ry1, rz0, rz1, tId, rM, gM, bM, omitBot);
  };

  const addRotTopQuad = (
    dx0: number,
    dx1: number,
    ry: number,
    dz0: number,
    dz1: number,
    tId: number,
    rM: number,
    gM: number,
    bM: number
  ) => {
    let rx0: number, rx1: number, rz0: number, rz1: number;
    if (rotMode === 0) {
      rx0 = cx + dx0; rx1 = cx + dx1; rz0 = cz + dz0; rz1 = cz + dz1;
    } else if (rotMode === 1) {
      rx0 = cx + dz0; rx1 = cx + dz1; rz0 = cz - dx1; rz1 = cz - dx0;
    } else if (rotMode === 2) {
      rx0 = cx - dx1; rx1 = cx - dx0; rz0 = cz - dz1; rz1 = cz - dz0;
    } else {
      rx0 = cx - dz1; rx1 = cx - dz0; rz0 = cz + dx0; rz1 = cz + dx1;
    }
    const x0 = wx + rx0 * s;
    const x1 = wx + rx1 * s;
    const yTop = wy + ry * s;
    const z0 = wz + rz0 * s;
    const z1 = wz + rz1 * s;
    consumer.addQuad(
      x0, yTop, z1,
      x1, yTop, z1,
      x1, yTop, z0,
      x0, yTop, z0,
      0, 1, 0,
      0, 0, 1, 0, 1, 1, 0, 1,
      rM, gM, bM,
      tId
    );
  };

  ensureFaceCapacity(geomCounters.quadCount + (isStacked || hasBloodBelow ? 130 : 64));

  const bloodTile = TILE.BLOOD;
  const woundTile = TILE.CORPSE_FLESH_MUMMIFIED;
  const boneTile = TILE.CORPSE_BONE;

  if (!hasCorpseBelow && !hasBloodBelow && !hasCorpseAbove) {
    const isLargeCorpse = partIdx >= 4 || isStacked;
    const pSpanX = (isLargeCorpse ? 0.45 : 0.36) + rand0 * 0.04;
    const pSpanZ = (isLargeCorpse ? 0.46 : 0.38) + rand1 * 0.04;
    addRotTopQuad(-pSpanX, pSpanX, 0.018, -pSpanZ * 0.72, pSpanZ * 0.72, bloodTile, 1.12, 1.04, 1.04);
    addRotTopQuad(-pSpanX * 0.72, pSpanX * 0.72, 0.020, -pSpanZ, pSpanZ, bloodTile, 1.14, 1.05, 1.05);
    if (lod === 1) {
      addRotTopQuad(-pSpanX * 0.52, pSpanX * 0.52, 0.026, -pSpanZ * 0.54, pSpanZ * 0.54, bloodTile, 1.02, 0.96, 0.96);
      const spOff = 0.04 * (rand2 - 0.5);
      addRotTopQuad(pSpanX * 0.65, pSpanX + 0.06, 0.015, pSpanZ * 0.45 + spOff, pSpanZ * 0.85 + spOff, bloodTile, 1.10, 1.02, 1.02);
      addRotTopQuad(-pSpanX - 0.05, -pSpanX * 0.62, 0.015, -pSpanZ * 0.82, -pSpanZ * 0.42, bloodTile, 1.08, 1.00, 1.00);
    }
  }

  const emitCorpseAnatomyLayer = (
    pIdx: number,
    sIdx: number,
    rm: number,
    xOff: number,
    baseY: number,
    zOff: number
  ) => {
    const fleshStage = sIdx % 4;
    const fleshTile =
      fleshStage === 0
        ? TILE.CORPSE_FLESH_LIVID
        : fleshStage === 1
          ? TILE.CORPSE_FLESH_PUTRID
          : fleshStage === 2
            ? TILE.CORPSE_FLESH_MUMMIFIED
            : sIdx >= 8
              ? TILE.CORPSE_FLESH_MUMMIFIED
              : TILE.CORPSE_FLESH_PUTRID;
    const garmentTile =
      (sIdx & 1) === 0 ? TILE.CORPSE_GARMENT_DARK : TILE.CORPSE_GARMENT_ASH;

    const fR =
      sIdx < 4 ? 0.96 : sIdx < 8 ? 0.88 + (sIdx & 1) * 0.08 : 0.82 + (sIdx & 1) * 0.10;
    const fG =
      sIdx < 4 ? 0.94 : sIdx < 8 ? 0.92 - (sIdx & 1) * 0.06 : 0.78 + (sIdx & 1) * 0.06;
    const fB =
      sIdx < 4 ? 0.96 : sIdx < 8 ? 0.84 : 0.76;

    const lcx = cx + xOff;
    const lcz = cz + zOff;

    const addLayerRotBox = (
      dx0: number,
      dx1: number,
      ry0: number,
      ry1: number,
      dz0: number,
      dz1: number,
      tId: number,
      rM: number = 1.0,
      gM: number = 1.0,
      bM: number = 1.0,
      _omitBot: boolean = true
    ) => {
      let rx0: number, rx1: number, rz0: number, rz1: number;
      if (rm === 0) {
        rx0 = lcx + dx0;
        rx1 = lcx + dx1;
        rz0 = lcz + dz0;
        rz1 = lcz + dz1;
      } else if (rm === 1) {
        rx0 = lcx + dz0;
        rx1 = lcx + dz1;
        rz0 = lcz - dx1;
        rz1 = lcz - dx0;
      } else if (rm === 2) {
        rx0 = lcx - dx1;
        rx1 = lcx - dx0;
        rz0 = lcz - dz1;
        rz1 = lcz - dz0;
      } else {
        rx0 = lcx - dz1;
        rx1 = lcx - dz0;
        rz0 = lcz + dx0;
        rz1 = lcz + dx1;
      }
      addBox(rx0, rx1, ry0, ry1, rz0, rz1, tId, rM, gM, bM, true);
    };

    if (pIdx === 0) {
      const pose = sIdx % 3;
      const isSkullExposed = sIdx >= 6;
      if (pose === 0) {
        addLayerRotBox(-0.11, 0.11, baseY, baseY + 0.06, -0.11, 0.11, woundTile, 0.92, 0.85, 0.85, true);
        addLayerRotBox(-0.05, 0.05, baseY, baseY + 0.08, -0.05, 0.05, boneTile, 1.0, 0.96, 0.92, true);
        addLayerRotBox(-0.25, 0.25, baseY + 0.04, baseY + 0.20, -0.25, 0.25, isSkullExposed ? boneTile : fleshTile, fR, fG, fB, false);
        addLayerRotBox(-0.25, 0.25, baseY + 0.20, baseY + 0.36, -0.25, 0.19, fleshTile, fR, fG, fB, true);
        addLayerRotBox(-0.25, -0.15, baseY + 0.20, baseY + 0.36, 0.19, 0.25, fleshTile, fR, fG, fB, true);
        addLayerRotBox(-0.05, 0.05, baseY + 0.20, baseY + 0.36, 0.19, 0.25, isSkullExposed ? boneTile : fleshTile, fR, fG, fB, true);
        addLayerRotBox(0.15, 0.25, baseY + 0.20, baseY + 0.36, 0.19, 0.25, fleshTile, fR, fG, fB, true);
        addLayerRotBox(-0.16, 0.16, baseY + 0.21, baseY + 0.35, 0.17, 0.21, woundTile, 0.45, 0.35, 0.35, true);
        addLayerRotBox(-0.25, 0.25, baseY + 0.36, baseY + 0.54, -0.25, 0.25, fleshTile, fR, fG, fB, true);
        if (isSkullExposed) {
          addLayerRotBox(-0.22, 0.12, baseY + 0.38, baseY + 0.55, -0.22, 0.14, boneTile, 0.98, 0.94, 0.90, true);
        }
      } else if (pose === 1) {
        addLayerRotBox(-0.25, 0.25, baseY, baseY + 0.50, -0.22, 0.28, fleshTile, fR, fG, fB, true);
        addLayerRotBox(-0.16, 0.18, baseY + 0.32, baseY + 0.51, -0.14, 0.20, isSkullExposed ? boneTile : woundTile, 0.94, 0.88, 0.86, true);
        addLayerRotBox(-0.12, 0.12, baseY + 0.10, baseY + 0.34, -0.32, -0.22, woundTile, 0.90, 0.80, 0.80, false);
        addLayerRotBox(-0.06, 0.06, baseY + 0.16, baseY + 0.28, -0.39, -0.30, boneTile, 1.0, 0.95, 0.90, false);
      } else {
        addLayerRotBox(-0.25, 0.25, baseY, baseY + 0.44, -0.25, 0.25, fleshTile, fR, fG, fB, true);
        addLayerRotBox(-0.25, 0.25, baseY + 0.44, baseY + 0.50, 0.08, 0.25, isSkullExposed ? boneTile : fleshTile, fR, fG, fB, true);
        addLayerRotBox(-0.25, 0.25, baseY + 0.44, baseY + 0.50, -0.25, -0.06, fleshTile, fR, fG, fB, true);
        addLayerRotBox(-0.05, 0.05, baseY + 0.44, baseY + 0.50, -0.06, 0.08, boneTile, 0.96, 0.92, 0.88, true);
        addLayerRotBox(-0.12, 0.12, baseY + 0.06, baseY + 0.30, -0.35, -0.25, woundTile, 0.88, 0.78, 0.78, false);
        addLayerRotBox(-0.05, 0.05, baseY + 0.12, baseY + 0.24, -0.41, -0.34, boneTile, 1.0, 0.96, 0.90, false);
      }
    } else if (pIdx === 1) {
      const hasGarment = (sIdx & 1) === 0;
      const isCavityOpen = sIdx >= 3;
      addLayerRotBox(-0.25, 0.25, baseY, baseY + 0.16, -0.375, 0.375, hasGarment ? garmentTile : fleshTile, fR, fG, fB, true);
      addLayerRotBox(-0.25, 0.25, baseY + 0.16, baseY + 0.25, -0.375, -0.04, hasGarment ? garmentTile : fleshTile, fR, fG, fB, true);
      addLayerRotBox(-0.25, 0.25, baseY + 0.16, baseY + 0.24, 0.24, 0.375, fleshTile, fR, fG, fB, true);

      if (isCavityOpen) {
        addLayerRotBox(-0.19, 0.19, baseY + 0.15, baseY + 0.21, -0.05, 0.25, woundTile, 0.86, 0.72, 0.72, true);
        for (let r = 0; r < 3; r++) {
          const rz0 = -0.02 + r * 0.09;
          addLayerRotBox(-0.23, -0.04, baseY + 0.20, baseY + 0.27, rz0, rz0 + 0.045, boneTile, 0.98, 0.94, 0.88, false);
          addLayerRotBox(0.04, 0.23, baseY + 0.20, baseY + 0.27, rz0, rz0 + 0.045, boneTile, 0.98, 0.94, 0.88, false);
        }
      } else {
        addLayerRotBox(-0.24, 0.24, baseY + 0.16, baseY + 0.26, -0.04, 0.24, fleshTile, fR, fG, fB, true);
        addLayerRotBox(-0.14, 0.16, baseY + 0.25, baseY + 0.28, -0.18, 0.12, woundTile, 0.90, 0.80, 0.80, true);
      }

      addLayerRotBox(-0.10, 0.10, baseY + 0.04, baseY + 0.20, -0.44, -0.375, woundTile, 0.88, 0.76, 0.76, false);
      addLayerRotBox(-0.05, 0.05, baseY + 0.08, baseY + 0.17, -0.50, -0.43, boneTile, 1.0, 0.96, 0.90, false);
      addLayerRotBox(-0.30, -0.25, baseY + 0.06, baseY + 0.20, -0.34, -0.16, woundTile, 0.88, 0.76, 0.76, false);
      addLayerRotBox(0.25, 0.30, baseY + 0.06, baseY + 0.20, -0.34, -0.16, woundTile, 0.88, 0.76, 0.76, false);
    } else if (pIdx === 2) {
      const armPose = sIdx % 3;
      const hasSleeve = (sIdx & 1) === 0;
      if (armPose === 0) {
        addLayerRotBox(-0.125, 0.125, baseY, baseY + 0.25, -0.375, 0.0, hasSleeve ? garmentTile : fleshTile, fR, fG, fB, true);
        addLayerRotBox(-0.12, 0.12, baseY, baseY + 0.24, 0.0, 0.375, fleshTile, fR, fG, fB, true);
        if (sIdx >= 4) {
          addLayerRotBox(-0.05, 0.06, baseY + 0.18, baseY + 0.25, 0.06, 0.26, boneTile, 0.98, 0.94, 0.88, true);
        }
        addLayerRotBox(-0.10, 0.10, baseY + 0.03, baseY + 0.22, -0.43, -0.375, woundTile, 0.90, 0.76, 0.76, false);
        addLayerRotBox(-0.05, 0.05, baseY + 0.07, baseY + 0.18, -0.50, -0.42, boneTile, 1.0, 0.96, 0.90, false);
        addLayerRotBox(-0.11, -0.05, baseY, baseY + 0.09, 0.375, 0.44, boneTile, 0.94, 0.90, 0.84, true);
        addLayerRotBox(-0.02, 0.04, baseY, baseY + 0.10, 0.375, 0.45, boneTile, 0.94, 0.90, 0.84, true);
        addLayerRotBox(0.06, 0.11, baseY, baseY + 0.08, 0.375, 0.43, boneTile, 0.94, 0.90, 0.84, true);
      } else if (armPose === 1) {
        addLayerRotBox(-0.16, 0.09, baseY, baseY + 0.25, -0.36, 0.04, hasSleeve ? garmentTile : fleshTile, fR, fG, fB, true);
        addLayerRotBox(-0.10, 0.30, baseY, baseY + 0.23, -0.06, 0.19, fleshTile, fR, fG, fB, true);
        addLayerRotBox(-0.14, -0.02, baseY + 0.06, baseY + 0.22, -0.04, 0.12, boneTile, 0.98, 0.94, 0.88, false);
        addLayerRotBox(-0.12, 0.05, baseY + 0.04, baseY + 0.21, -0.42, -0.36, woundTile, 0.90, 0.76, 0.76, false);
        addLayerRotBox(-0.08, 0.01, baseY + 0.08, baseY + 0.17, -0.49, -0.41, boneTile, 1.0, 0.96, 0.90, false);
      } else {
        addLayerRotBox(-0.125, 0.125, baseY, baseY + 0.25, -0.38, 0.04, fleshTile, fR, fG, fB, true);
        addLayerRotBox(-0.10, 0.10, baseY + 0.02, baseY + 0.21, -0.02, 0.10, woundTile, 0.88, 0.74, 0.74, false);
        addLayerRotBox(-0.08, -0.02, baseY + 0.04, baseY + 0.15, 0.08, 0.36, boneTile, 0.98, 0.94, 0.88, false);
        addLayerRotBox(0.02, 0.08, baseY + 0.04, baseY + 0.15, 0.08, 0.36, boneTile, 0.98, 0.94, 0.88, false);
        addLayerRotBox(-0.11, 0.11, baseY, baseY + 0.14, 0.34, 0.44, fleshTile, fR, fG, fB, true);
      }
    } else if (pIdx === 3) {
      const legPose = sIdx % 3;
      const hasTrouser = (sIdx & 1) === 1;
      if (legPose === 0) {
        addLayerRotBox(-0.125, 0.125, baseY, baseY + 0.25, -0.375, 0.02, hasTrouser ? garmentTile : fleshTile, fR, fG, fB, true);
        addLayerRotBox(-0.12, 0.12, baseY, baseY + 0.24, 0.02, 0.375, fleshTile, fR, fG, fB, true);
        addLayerRotBox(-0.12, 0.12, baseY, baseY + 0.32, 0.29, 0.42, fleshTile, fR * 0.94, fG * 0.94, fB * 0.94, true);
        addLayerRotBox(-0.11, 0.11, baseY + 0.03, baseY + 0.23, -0.44, -0.375, woundTile, 0.90, 0.76, 0.76, false);
        addLayerRotBox(-0.06, 0.06, baseY + 0.07, baseY + 0.19, -0.51, -0.43, boneTile, 1.0, 0.96, 0.90, false);
        if (sIdx >= 5) {
          addLayerRotBox(-0.05, 0.05, baseY + 0.19, baseY + 0.26, 0.06, 0.28, boneTile, 0.98, 0.94, 0.88, true);
        }
      } else if (legPose === 1) {
        addLayerRotBox(-0.15, 0.10, baseY, baseY + 0.25, -0.37, 0.03, hasTrouser ? garmentTile : fleshTile, fR, fG, fB, true);
        addLayerRotBox(-0.08, 0.30, baseY, baseY + 0.24, -0.05, 0.20, fleshTile, fR, fG, fB, true);
        addLayerRotBox(-0.14, -0.02, baseY + 0.08, baseY + 0.24, -0.02, 0.14, boneTile, 0.98, 0.94, 0.88, false);
        addLayerRotBox(-0.12, 0.07, baseY + 0.03, baseY + 0.22, -0.43, -0.37, woundTile, 0.90, 0.76, 0.76, false);
        addLayerRotBox(-0.08, 0.03, baseY + 0.07, baseY + 0.18, -0.50, -0.42, boneTile, 1.0, 0.96, 0.90, false);
      } else {
        addLayerRotBox(-0.125, 0.125, baseY, baseY + 0.25, -0.38, 0.04, woundTile, 0.92, 0.80, 0.80, true);
        addLayerRotBox(-0.10, 0.10, baseY + 0.18, baseY + 0.26, -0.32, -0.04, fleshTile, fR, fG, fB, true);
        addLayerRotBox(-0.08, -0.01, baseY + 0.04, baseY + 0.17, 0.04, 0.35, boneTile, 0.98, 0.94, 0.88, false);
        addLayerRotBox(0.02, 0.08, baseY + 0.04, baseY + 0.15, 0.04, 0.35, boneTile, 0.96, 0.92, 0.86, false);
        addLayerRotBox(-0.11, 0.11, baseY, baseY + 0.28, 0.32, 0.44, fleshTile, fR, fG, fB, true);
      }
    } else if (pIdx === 4) {
      const headTilt = (sIdx % 3) - 1;
      addLayerRotBox(-0.25, 0.25, baseY, baseY + 0.25, -0.10, 0.44, garmentTile, fR, fG, fB, true);
      addLayerRotBox(-0.20, 0.20, baseY + 0.04, baseY + 0.21, 0.42, 0.50, woundTile, 0.90, 0.76, 0.76, false);
      addLayerRotBox(-0.06, 0.06, baseY + 0.07, baseY + 0.18, 0.48, 0.55, boneTile, 1.0, 0.96, 0.90, false);
      addLayerRotBox(-0.22, -0.03, baseY + 0.22, baseY + 0.27, 0.06, 0.12, boneTile, 0.98, 0.94, 0.88, true);
      addLayerRotBox(0.03, 0.22, baseY + 0.22, baseY + 0.27, 0.06, 0.12, boneTile, 0.98, 0.94, 0.88, true);
      addLayerRotBox(-0.22, -0.03, baseY + 0.22, baseY + 0.27, 0.18, 0.24, boneTile, 0.98, 0.94, 0.88, true);
      addLayerRotBox(0.03, 0.22, baseY + 0.22, baseY + 0.27, 0.18, 0.24, boneTile, 0.98, 0.94, 0.88, true);
      const hxOff = headTilt * 0.06;
      addLayerRotBox(-0.23 + hxOff, 0.23 + hxOff, baseY, baseY + 0.44, -0.52, -0.08, fleshTile, fR, fG, fB, true);
      addLayerRotBox(-0.16 + hxOff, 0.16 + hxOff, baseY + 0.40, baseY + 0.46, -0.46, -0.22, boneTile, 0.98, 0.94, 0.88, true);
    } else if (pIdx === 5) {
      const armSide = (sIdx & 1) === 0 ? -1 : 1;
      const tx = -armSide * 0.08;
      addLayerRotBox(tx - 0.24, tx + 0.24, baseY, baseY + 0.25, -0.36, 0.36, fleshTile, fR, fG, fB, true);
      addLayerRotBox(tx - 0.22, tx + 0.22, baseY + 0.18, baseY + 0.26, -0.32, 0.06, garmentTile, fR, fG, fB, true);
      addLayerRotBox(tx - 0.16, tx + 0.16, baseY + 0.18, baseY + 0.25, 0.06, 0.30, woundTile, 0.88, 0.74, 0.74, true);
      addLayerRotBox(tx - 0.20, tx + 0.20, baseY + 0.22, baseY + 0.27, 0.10, 0.15, boneTile, 0.98, 0.94, 0.88, true);
      addLayerRotBox(tx - 0.20, tx + 0.20, baseY + 0.22, baseY + 0.27, 0.21, 0.26, boneTile, 0.98, 0.94, 0.88, true);
      addLayerRotBox(tx - 0.06, tx + 0.06, baseY + 0.06, baseY + 0.18, -0.44, -0.36, boneTile, 1.0, 0.96, 0.90, false);
      const ax0 = armSide < 0 ? tx - 0.46 : tx + 0.24;
      const ax1 = armSide < 0 ? tx - 0.22 : tx + 0.46;
      addLayerRotBox(ax0, ax1, baseY, baseY + 0.22, -0.34, 0.34, fleshTile, fR, fG, fB, true);
      if (sIdx >= 6) {
        addLayerRotBox(ax0 + 0.05, ax1 - 0.05, baseY + 0.16, baseY + 0.24, -0.10, 0.22, boneTile, 0.98, 0.94, 0.88, true);
      }
    } else if (pIdx === 6) {
      addLayerRotBox(-0.25, 0.25, baseY, baseY + 0.25, -0.40, -0.14, garmentTile, fR, fG, fB, true);
      addLayerRotBox(-0.18, 0.18, baseY + 0.03, baseY + 0.22, -0.45, -0.39, woundTile, 0.90, 0.76, 0.76, false);
      addLayerRotBox(-0.06, 0.06, baseY + 0.07, baseY + 0.19, -0.52, -0.44, boneTile, 1.0, 0.96, 0.90, false);
      addLayerRotBox(-0.25, -0.02, baseY, baseY + 0.24, -0.14, 0.44, fleshTile, fR, fG, fB, true);
      addLayerRotBox(-0.25, -0.02, baseY + 0.16, baseY + 0.25, -0.14, 0.14, garmentTile, fR, fG, fB, true);
      const rightLen = (sIdx & 1) === 0 ? 0.40 : 0.20;
      addLayerRotBox(0.02, 0.25, baseY, baseY + 0.24, -0.14, rightLen, fleshTile, fR, fG, fB, true);
      addLayerRotBox(0.08, 0.19, baseY + 0.06, baseY + 0.18, rightLen, rightLen + 0.14, boneTile, 1.0, 0.96, 0.90, false);
    } else if (pIdx === 7) {
      addLayerRotBox(-0.23, 0.23, baseY, baseY + 0.11, -0.36, 0.36, woundTile, 0.88, 0.74, 0.74, true);
      addLayerRotBox(-0.06, 0.06, baseY + 0.06, baseY + 0.20, -0.46, 0.46, boneTile, 0.98, 0.94, 0.88, false);
      addLayerRotBox(-0.25, 0.25, baseY + 0.10, baseY + 0.24, -0.36, -0.28, boneTile, 0.98, 0.94, 0.88, false);
      addLayerRotBox(-0.24, 0.24, baseY + 0.08, baseY + 0.22, 0.28, 0.38, boneTile, 0.96, 0.92, 0.86, false);
      for (let r = 0; r < 4; r++) {
        const rz0 = -0.22 + r * 0.12;
        const ribTop = baseY + 0.26 - (r === 3 ? 0.03 : 0.0);
        addLayerRotBox(-0.25, -0.18, baseY + 0.10, ribTop, rz0, rz0 + 0.055, boneTile, 0.96, 0.92, 0.86, false);
        addLayerRotBox(-0.24, -0.04, ribTop - 0.05, ribTop, rz0, rz0 + 0.055, boneTile, 1.0, 0.96, 0.90, false);
        addLayerRotBox(0.18, 0.25, baseY + 0.10, ribTop, rz0, rz0 + 0.055, boneTile, 0.96, 0.92, 0.86, false);
        addLayerRotBox(0.04, 0.24, ribTop - 0.05, ribTop, rz0, rz0 + 0.055, boneTile, 1.0, 0.96, 0.90, false);
      }
    } else {
      addLayerRotBox(-0.22, 0.24, baseY, baseY + 0.24, -0.18, 0.44, garmentTile, fR, fG, fB, true);
      addLayerRotBox(-0.16, 0.18, baseY + 0.18, baseY + 0.26, -0.04, 0.32, woundTile, 0.88, 0.74, 0.74, true);
      addLayerRotBox(-0.20, 0.20, baseY + 0.22, baseY + 0.28, 0.02, 0.08, boneTile, 0.98, 0.94, 0.88, true);
      addLayerRotBox(-0.20, 0.20, baseY + 0.22, baseY + 0.28, 0.16, 0.22, boneTile, 0.98, 0.94, 0.88, true);
      addLayerRotBox(-0.34, 0.08, baseY, baseY + 0.40, -0.52, -0.12, fleshTile, fR, fG, fB, true);
      addLayerRotBox(-0.26, 0.00, baseY + 0.34, baseY + 0.42, -0.44, -0.20, boneTile, 0.98, 0.94, 0.88, true);
      addLayerRotBox(0.24, 0.46, baseY, baseY + 0.21, -0.26, 0.32, fleshTile, fR, fG, fB, true);
      addLayerRotBox(0.29, 0.41, baseY + 0.15, baseY + 0.23, -0.08, 0.20, boneTile, 0.98, 0.94, 0.88, true);
    }
  };

  if (!isStacked && !hasBloodBelow) {
    emitCorpseAnatomyLayer(partIdx, stateIdx, rotMode, 0.0, 0.026, 0.0);
  } else {
    const baseSinkY = hasCorpseBelow ? -0.04 : hasBloodBelow ? -0.07 : 0.026;

    if (hasCorpseAbove) {
      addRotBox(-0.38, 0.38, baseSinkY, 0.98, -0.38, 0.38, woundTile, 0.85, 0.71, 0.71, true);
      emitCorpseAnatomyLayer(partIdx, stateIdx, rotMode, 0.0, 0.24, 0.0);
      if (lod === 1 && !hasCorpseBelow) {
        const secPartIdx = (partIdx + 4 + (variantIdx % 5)) % 9;
        const secStateIdx = (stateIdx + 5) % 12;
        const secRotMode = (rotMode + 1 + (variantIdx & 1)) & 3;
        emitCorpseAnatomyLayer(secPartIdx, secStateIdx, secRotMode, 0.0, 0.62, 0.0);
      }
    } else {
      addRotBox(-0.35, 0.35, baseSinkY, baseSinkY + 0.28, -0.35, 0.35, woundTile, 0.86, 0.72, 0.72, true);
      emitCorpseAnatomyLayer(partIdx, stateIdx, rotMode, 0.0, baseSinkY, 0.0);

      if (lod === 1) {
        const secPartIdx = (partIdx + 4 + (variantIdx % 5)) % 9;
        const secStateIdx = (stateIdx + 5) % 12;
        const secRotMode = (rotMode + 1 + (variantIdx & 1)) & 3;
        const offX1 = ((variantIdx % 3) - 1) * 0.05;
        const offZ1 = (((variantIdx >> 2) % 3) - 1) * 0.05;
        emitCorpseAnatomyLayer(secPartIdx, secStateIdx, secRotMode, offX1, 0.25, offZ1);
      }
    }
  }
}

export function emitVolcanoEruptingLavaStreams(
  consumer: QuadVertexConsumer,
  sx0: number,
  sy0: number,
  sz0: number,
  _dxVolc: number,
  _dzVolc: number,
  resetColor: () => void
): void {
  const eruptTile = 542;
  const FRAGMENT_COUNT = 60;
  for (let f = 0; f < FRAGMENT_COUNT; f++) {
    let h = Math.imul(f + 1, 374761393) ^ Math.imul(f * 17 + 31, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const s1 = ((h >>> 0) & 0xff) / 255.0;
    const s2 = ((h >>> 8) & 0xff) / 255.0;
    const s3 = ((h >>> 16) & 0xff) / 255.0;
    const fragSeed = (f + 0.5) / FRAGMENT_COUNT;

    const rx = 0.44 + s1 * 0.28;
    const ry = 0.38 + s2 * 0.26;
    const rz = 0.44 + s3 * 0.28;

    ensureFaceCapacity(geomCounters.quadCount + 6);
    resetColor();

    const cR = Math.max(0.01, Math.min(0.99, fragSeed));
    const cG = Math.max(0.01, Math.min(0.99, s1));
    const cB = Math.max(0.01, Math.min(0.99, s2));

    const topScale = 0.78 + (s1 - 0.5) * 0.18;
    const botScale = 0.84 + (s2 - 0.5) * 0.18;
    const skewX = (s1 - 0.5) * rx * 0.28;
    const skewZ = (s2 - 0.5) * rz * 0.28;

    const tx0 = sx0 - rx * topScale + skewX;
    const tx1 = sx0 + rx * topScale + skewX;
    const tz0 = sz0 - rz * topScale + skewZ;
    const tz1 = sz0 + rz * topScale + skewZ;
    const ty = sy0 + ry;

    const bx0 = sx0 - rx * botScale - skewX;
    const bx1 = sx0 + rx * botScale - skewX;
    const bz0 = sz0 - rz * botScale - skewZ;
    const bz1 = sz0 + rz * botScale - skewZ;
    const by = sy0 - ry;

    consumer.addQuad(
      tx0, ty, tz0,
      tx0, ty, tz1,
      tx1, ty, tz1,
      tx1, ty, tz0,
      0, 1, 0,
      0.10, 0.10, 0.10, 0.90, 0.90, 0.90, 0.90, 0.10,
      cR, cG, cB,
      eruptTile
    );
    consumer.addQuad(
      bx0, by, bz1,
      bx0, by, bz0,
      bx1, by, bz0,
      bx1, by, bz1,
      0, -1, 0,
      0.10, 0.10, 0.10, 0.90, 0.90, 0.90, 0.90, 0.10,
      cR, cG, cB,
      eruptTile
    );
    consumer.addQuad(
      bx1, by, bz1,
      bx1, by, bz0,
      tx1, ty, tz0,
      tx1, ty, tz1,
      1, 0, 0,
      0.08, 0.10, 0.92, 0.10, 0.92, 0.90, 0.08, 0.90,
      cR, cG, cB,
      eruptTile
    );
    consumer.addQuad(
      bx0, by, bz0,
      bx0, by, bz1,
      tx0, ty, tz1,
      tx0, ty, tz0,
      -1, 0, 0,
      0.08, 0.10, 0.92, 0.10, 0.92, 0.90, 0.08, 0.90,
      cR, cG, cB,
      eruptTile
    );
    consumer.addQuad(
      bx0, by, bz1,
      bx1, by, bz1,
      tx1, ty, tz1,
      tx0, ty, tz1,
      0, 0, 1,
      0.08, 0.10, 0.92, 0.10, 0.92, 0.90, 0.08, 0.90,
      cR, cG, cB,
      eruptTile
    );
    consumer.addQuad(
      bx1, by, bz0,
      bx0, by, bz0,
      tx0, ty, tz0,
      tx1, ty, tz0,
      0, 0, -1,
      0.08, 0.10, 0.92, 0.10, 0.92, 0.90, 0.08, 0.90,
      cR, cG, cB,
      eruptTile
    );
  }
}
