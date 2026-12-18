/**
 * Modular 3D procedural ground flora & ornament emitters (grass, ferns, dead bushes,
 * cacti, reeds/bamboo, mushrooms, lily pads, rocks, moss, stumps, saplings, flowering bushes,
 * dripleaf, leaf litter).
 */
import { QuadVertexConsumer, GeometryEmissionContext } from '../GeometryStrategies';
import {
  TILE_PROCEDURAL_3D_FLORA,
  UV_LEAF,
  UV_STEM,
  UV_CORE,
  UVBounds,
  Procedural3DGeometryConfig,
  extractCoords,
  spatialHash,
  emitDoubleSidedQuad,
  emitCurvedPetal3D,
  emitThinRayPetal3D,
  emitSlenderArchedLeaf3D,
  emitPolygonalStalk3D,
  emitTiltedPolygonalStalk3D,
  sampleTwoSegStem,
  emitSculptedDome3D,
} from './FloraPrimitives';

export function emit3DGrassGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  config: Procedural3DGeometryConfig = {}
): void {
  const { wx, wy, wz, s } = extractCoords(ctx);
  const isAbyssal = !!config.isAbyssal;
  const isCrimson = !!config.isCrimson;
  const species = (config.flowerSpecies || config.species || '').toLowerCase();
  const isDry = !!config.isDry || species.includes('dry');

  const hScale = 0.92 + spatialHash(wx, wz, 19) * 0.16;
  const baseY = wy;
  const rawH = config.height || 0.42;
  const clampedH = isAbyssal || isCrimson ? rawH : Math.min(1.02, rawH);
  const baseHeight = clampedH * s * hScale;
  const isTall = baseHeight > 0.62 * s;

  const tileId =
    ctx.tileId && ctx.tileId !== TILE_PROCEDURAL_3D_FLORA ? ctx.tileId : isTall ? 43 : 42;

  let tintR = ctx.rMult ?? 1.0;
  let tintG = ctx.gMult ?? 1.0;
  let tintB = ctx.bMult ?? 1.0;
  if (isDry) {
    tintR *= 1.18;
    tintG *= 0.96;
    tintB *= 0.62;
  }

  const uvFull: UVBounds = [0.01, 0.99, 0.99, 0.01];
  const uvFlip: UVBounds = [0.99, 0.99, 0.01, 0.01];

  const minX = wx + 0.01 * s;
  const maxX = wx + 0.99 * s;
  const minZ = wz + 0.01 * s;
  const maxZ = wz + 0.99 * s;

  const offsets = [0.16, 0.50, 0.84];
  for (let i = 0; i < offsets.length; i++) {
    const off = offsets[i];
    const dir = i % 2 === 0 ? 1 : -1;
    const tilt = Math.min(0.10 * s, baseHeight * 0.14) * dir;
    const h = baseHeight * (0.93 + ((i * 29) % 10) * 0.014);

    const zLine = wz + off * s;
    emitDoubleSidedQuad(
      consumer,
      minX, baseY, zLine,
      minX, baseY + h, zLine + tilt,
      maxX, baseY + h, zLine + tilt,
      maxX, baseY, zLine,
      0, 0.94, 0.34 * dir,
      tintR, tintG, tintB,
      tileId,
      i % 2 === 1 ? uvFlip : uvFull
    );

    const xLine = wx + off * s;
    emitDoubleSidedQuad(
      consumer,
      xLine, baseY, minZ,
      xLine - tilt, baseY + h * 0.96, minZ,
      xLine - tilt, baseY + h * 0.96, maxZ,
      xLine, baseY, maxZ,
      -0.34 * dir, 0.94, 0,
      tintR, tintG, tintB,
      tileId,
      i % 2 === 0 ? uvFlip : uvFull
    );
  }
}

export function emit3DFernGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  config: Procedural3DGeometryConfig = {}
): void {
  const { wx, wy, wz, s } = extractCoords(ctx);
  const tileId = TILE_PROCEDURAL_3D_FLORA;
  const hRot = spatialHash(wx, wz, 41) * Math.PI * 2;

  const cx = wx + 0.5 * s;
  const cz = wz + 0.5 * s;
  const baseY = wy;

  const fernHeight = Math.min(0.76, config.height || 0.48) * s;
  const frondLen = Math.min(0.42 * s, fernHeight * 0.62);

  emitSculptedDome3D(
    consumer, cx, baseY, cz,
    0.040 * s, 0.070 * s, 0.040 * s, 5,
    0.18, 0.42, 0.12, tileId, UV_STEM
  );

  const numFronds = 7;
  for (let i = 0; i < numFronds; i++) {
    const a = hRot + (i * Math.PI * 2) / numFronds;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    const rachisR = 0.009 * s;

    const r0x = cx, r0y = baseY + 0.025 * s, r0z = cz;
    const midX = cx + cosA * (frondLen * 0.44);
    const midY = baseY + fernHeight * 0.82;
    const midZ = cz + sinA * (frondLen * 0.44);
    const tipX = cx + cosA * frondLen;
    const tipY = baseY + fernHeight * 0.52;
    const tipZ = cz + sinA * frondLen;

    emitTiltedPolygonalStalk3D(
      consumer, r0x, r0y, r0z, midX, midY, midZ,
      rachisR, rachisR * 0.65, 4, 0.18, 0.44, 0.12, tileId
    );
    emitTiltedPolygonalStalk3D(
      consumer, midX, midY, midZ, tipX, tipY, tipZ,
      rachisR * 0.65, rachisR * 0.28, 4, 0.22, 0.50, 0.14, tileId
    );

    const pinnaeTiers = 5;
    for (let t = 1; t <= pinnaeTiers; t++) {
      const frac = 0.16 + (t / (pinnaeTiers + 0.5)) * 0.78;
      const pt = sampleTwoSegStem(r0x, r0y, r0z, midX, midY, midZ, tipX, tipY, tipZ, frac);

      const pLen = (1.0 - frac * 0.65) * (0.14 * s);
      const basePinnaW = 0.030 * s * (1.0 - frac * 0.28);
      const perpX = -sinA;
      const perpZ = cosA;

      emitThinRayPetal3D(
        consumer,
        pt.x, pt.y, pt.z,
        pt.x + perpX * pLen + cosA * 0.022 * s, pt.y + 0.012 * s, pt.z + perpZ * pLen + sinA * 0.022 * s,
        perpX, perpZ,
        basePinnaW, basePinnaW * 0.24,
        0.22, 0.56, 0.15, tileId, UV_LEAF
      );
      emitThinRayPetal3D(
        consumer,
        pt.x, pt.y, pt.z,
        pt.x - perpX * pLen + cosA * 0.022 * s, pt.y + 0.012 * s, pt.z - perpZ * pLen + sinA * 0.022 * s,
        -perpX, -perpZ,
        basePinnaW, basePinnaW * 0.24,
        0.19, 0.49, 0.13, tileId, UV_LEAF
      );
    }
  }
}

export function emit3DDeadBushGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  config: Procedural3DGeometryConfig = {}
): void {
  const { wx, wy, wz, s } = extractCoords(ctx);
  const tileId = TILE_PROCEDURAL_3D_FLORA;
  const hRot = spatialHash(wx, wz, 59) * Math.PI * 2;

  const cx = wx + 0.5 * s;
  const cz = wz + 0.5 * s;
  const baseY = wy;

  const bushHeight = Math.min(0.72, config.height || 0.58) * s;

  emitTiltedPolygonalStalk3D(
    consumer, cx, baseY, cz, cx, baseY + bushHeight * 0.24, cz,
    0.030 * s, 0.022 * s, 5, 0.40, 0.30, 0.18, tileId
  );

  const branches = [
    { a: 0.4, len: 0.74, spread: 0.56 },
    { a: 1.65, len: 0.84, spread: 0.48 },
    { a: 2.85, len: 0.68, spread: 0.62 },
    { a: 4.1, len: 0.88, spread: 0.52 },
    { a: 5.25, len: 0.76, spread: 0.58 },
  ];

  for (const b of branches) {
    const a = hRot + b.a;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    const len = bushHeight * b.len;
    const rThick = 0.017 * s;

    const jointX = cx + cosA * (len * b.spread * 0.55);
    const jointY = baseY + bushHeight * 0.20 + len * 0.42;
    const jointZ = cz + sinA * (len * b.spread * 0.55);

    const tipX = cx + cosA * (len * b.spread);
    const tipY = baseY + len;
    const tipZ = cz + sinA * (len * b.spread);

    emitTiltedPolygonalStalk3D(
      consumer, cx, baseY + bushHeight * 0.16, cz, jointX, jointY, jointZ,
      rThick, rThick * 0.65, 4, 0.46, 0.35, 0.21, tileId
    );
    emitTiltedPolygonalStalk3D(
      consumer, jointX, jointY, jointZ, tipX, tipY, tipZ,
      rThick * 0.65, rThick * 0.28, 4, 0.52, 0.40, 0.24, tileId
    );

    const forkAngle = a + 0.65;
    const forkX = jointX + Math.cos(forkAngle) * (0.13 * s);
    const forkY = jointY + 0.13 * s;
    const forkZ = jointZ + Math.sin(forkAngle) * (0.13 * s);
    emitTiltedPolygonalStalk3D(
      consumer, jointX, jointY, jointZ, forkX, forkY, forkZ,
      rThick * 0.46, rThick * 0.20, 4, 0.48, 0.37, 0.22, tileId
    );
  }
}

export function emit3DCactusGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  config: Procedural3DGeometryConfig = {}
): void {
  const { wx, wy, wz, s } = extractCoords(ctx);
  const tileId = TILE_PROCEDURAL_3D_FLORA;

  const cx = wx + 0.5 * s;
  const cz = wz + 0.5 * s;
  const baseY = wy;

  const cactusH = (config.height || 0.95) * s;
  const trunkR = 0.165 * s;

  emitPolygonalStalk3D(
    consumer, cx, baseY, cz, baseY + cactusH * 0.94,
    trunkR, trunkR * 0.94, 8, 0.26, 0.58, 0.19, tileId
  );

  emitSculptedDome3D(
    consumer, cx, baseY + cactusH * 0.92, cz,
    trunkR * 0.94, 0.08 * s, trunkR * 0.94, 8,
    0.30, 0.64, 0.22, tileId, UV_STEM
  );

  const armBaseY = baseY + cactusH * 0.42;
  const armElbowX = cx + trunkR * 0.8 + 0.20 * s;
  const armR = 0.078 * s;

  emitTiltedPolygonalStalk3D(
    consumer, cx + trunkR * 0.72, armBaseY, cz, armElbowX, armBaseY + 0.04 * s, cz,
    armR, armR * 0.95, 6, 0.25, 0.54, 0.18, tileId
  );
  emitTiltedPolygonalStalk3D(
    consumer, armElbowX, armBaseY + 0.01 * s, cz, armElbowX, armBaseY + cactusH * 0.36, cz,
    armR * 0.95, armR * 0.86, 6, 0.29, 0.60, 0.21, tileId
  );
  emitSculptedDome3D(
    consumer, armElbowX, armBaseY + cactusH * 0.35, cz,
    armR * 0.86, 0.045 * s, armR * 0.86, 6,
    0.31, 0.64, 0.22, tileId, UV_STEM
  );

  const bloomY = baseY + cactusH + 0.01 * s;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    emitCurvedPetal3D(
      consumer, cx, bloomY, cz, Math.cos(a), Math.sin(a),
      0.095 * s, 0.046 * s, 0.04 * s, 0.06 * s,
      0.95, 0.16, 0.48, tileId
    );
  }
  emitSculptedDome3D(
    consumer, cx, bloomY + 0.008 * s, cz,
    0.025 * s, 0.030 * s, 0.025 * s, 6,
    0.98, 0.85, 0.12, tileId, UV_CORE
  );
}

export function emit3DCaneAndBambooGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  config: Procedural3DGeometryConfig = {}
): void {
  const { wx, wy, wz, s } = extractCoords(ctx);
  const tileId = TILE_PROCEDURAL_3D_FLORA;
  const hRot = spatialHash(wx, wz, 73) * Math.PI * 2;
  const species = (config.flowerSpecies || config.species || '').toLowerCase();
  const isBamboo = species.includes('bamboo');
  const isCattail = species.includes('cattail') || species.includes('reed');

  const cx = wx + 0.5 * s;
  const cz = wz + 0.5 * s;
  const baseY = wy;

  const height = (config.height || (isBamboo ? 0.96 : 0.88)) * s;

  if (isBamboo) {
    const culmRadius = 0.048 * s;
    const nodes = 4;
    const segHeight = height / nodes;
    for (let i = 0; i < nodes; i++) {
      const y0 = baseY + i * segHeight;
      const y1 = y0 + segHeight * 0.90;
      emitPolygonalStalk3D(consumer, cx, y0, cz, y1, culmRadius, culmRadius * 0.96, 6, 0.30, 0.62, 0.19, tileId);
      emitTiltedPolygonalStalk3D(consumer, cx, y1, cz, cx, y0 + segHeight, cz, culmRadius * 1.14, culmRadius * 1.08, 6, 0.58, 0.72, 0.28, tileId, UV_CORE);
      if (i >= 1) {
        const leafAngle = hRot + i * 2.15;
        emitSlenderArchedLeaf3D(consumer, cx, y1, cz, leafAngle, 0.24 * s, 0.046 * s, 0.04 * s, 0.05 * s, 0.24, 0.60, 0.16, tileId);
        emitSlenderArchedLeaf3D(consumer, cx, y1, cz, leafAngle + 2.75, 0.20 * s, 0.040 * s, 0.035 * s, 0.045 * s, 0.22, 0.54, 0.15, tileId);
      }
    }
    return;
  }

  const offsets = [
    { dx: -0.14, dz: -0.10, hMul: 0.94 },
    { dx: 0.15, dz: -0.06, hMul: 1.0 },
    { dx: -0.02, dz: 0.16, hMul: 0.84 },
  ];
  for (let c = 0; c < offsets.length; c++) {
    const o = offsets[c];
    const rx = cx + o.dx * s;
    const rz = cz + o.dz * s;
    const curH = height * o.hMul;
    const r = 0.022 * s;
    emitPolygonalStalk3D(consumer, rx, baseY, rz, baseY + curH, r, r * 0.78, 5, 0.26, 0.56, 0.16, tileId);

    for (let l = 0; l < 2; l++) {
      const ly = baseY + curH * (0.34 + l * 0.28);
      const la = hRot + c * 2.1 + l * 2.4;
      emitSlenderArchedLeaf3D(consumer, rx, ly, rz, la, 0.22 * s, 0.034 * s, 0.05 * s, 0.06 * s, 0.25, 0.58, 0.16, tileId);
    }
    if (isCattail && c < 2) {
      const catBot = baseY + curH * 0.68;
      const catTop = baseY + curH * 0.90;
      emitPolygonalStalk3D(consumer, rx, catBot, rz, catTop, 0.030 * s, 0.028 * s, 6, 0.36, 0.20, 0.10, tileId);
    }
  }
}

export function emit3DMushroomGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  config: Procedural3DGeometryConfig = {}
): void {
  const { wx, wy, wz, s } = extractCoords(ctx);
  const tileId = TILE_PROCEDURAL_3D_FLORA;
  const hRot = spatialHash(wx, wz, 89) * Math.PI * 2;

  const cx = wx + 0.5 * s;
  const cz = wz + 0.5 * s;
  const baseY = wy;

  const species = (config.species || 'red').toLowerCase();
  const isAmanita = species.includes('red');
  const isCrimson = species.includes('crimson');

  const mHeight = Math.min(0.40, config.height || 0.34) * s;
  const stipeR = 0.034 * s;
  const leanX = Math.cos(hRot) * 0.020 * s;
  const leanZ = Math.sin(hRot) * 0.020 * s;

  emitTiltedPolygonalStalk3D(
    consumer, cx, baseY, cz, cx + leanX * 0.5, baseY + mHeight * 0.42, cz + leanZ * 0.5,
    stipeR * 1.18, stipeR * 0.92, 6, 0.92, 0.88, 0.82, tileId
  );
  emitTiltedPolygonalStalk3D(
    consumer, cx + leanX * 0.5, baseY + mHeight * 0.42, cz + leanZ * 0.5,
    cx + leanX, baseY + mHeight * 0.72, cz + leanZ,
    stipeR * 0.92, stipeR * 0.84, 6, 0.94, 0.91, 0.85, tileId
  );

  if (isAmanita) {
    emitTiltedPolygonalStalk3D(
      consumer,
      cx + leanX * 0.5, baseY + mHeight * 0.44, cz + leanZ * 0.5,
      cx + leanX * 0.55, baseY + mHeight * 0.50, cz + leanZ * 0.55,
      stipeR * 1.38, stipeR * 1.00, 6, 0.95, 0.94, 0.90, tileId, UV_CORE
    );
  }

  const capX = cx + leanX;
  const capY = baseY + mHeight * 0.64;
  const capZ = cz + leanZ;
  const capR = 0.155 * s;
  const capH = 0.11 * s;

  const capR_val = isAmanita ? 0.90 : isCrimson ? 0.78 : 0.52;
  const capG_val = isAmanita ? 0.13 : isCrimson ? 0.14 : 0.32;
  const capB_val = isAmanita ? 0.15 : isCrimson ? 0.24 : 0.16;

  emitSculptedDome3D(
    consumer, capX, capY, capZ, capR, capH, capR, 8,
    capR_val, capG_val, capB_val, tileId, UV_CORE,
    0.006 * s, true, 0.86, 0.82, 0.72
  );

  if (isAmanita) {
    const wartCoords = [
      { dx: 0, dz: 0, y: capY + capH - 0.003 * s },
      { dx: 0.070 * s, dz: 0.048 * s, y: capY + capH * 0.62 },
      { dx: -0.062 * s, dz: 0.056 * s, y: capY + capH * 0.62 },
      { dx: -0.066 * s, dz: -0.052 * s, y: capY + capH * 0.62 },
      { dx: 0.056 * s, dz: -0.060 * s, y: capY + capH * 0.62 },
    ];
    for (const w of wartCoords) {
      emitSculptedDome3D(
        consumer, capX + w.dx, w.y, capZ + w.dz,
        0.017 * s, 0.011 * s, 0.017 * s, 5,
        0.98, 0.97, 0.95, tileId, UV_CORE
      );
    }
  }

  const babyX = cx - Math.sin(hRot) * 0.14 * s;
  const babyZ = cz + Math.cos(hRot) * 0.14 * s;
  const babyH = mHeight * 0.48;
  emitTiltedPolygonalStalk3D(
    consumer, babyX, baseY, babyZ, babyX, baseY + babyH * 0.7, babyZ,
    stipeR * 0.60, stipeR * 0.46, 5, 0.90, 0.86, 0.80, tileId
  );
  emitSculptedDome3D(
    consumer, babyX, baseY + babyH * 0.65, babyZ,
    0.072 * s, 0.055 * s, 0.072 * s, 6,
    capR_val, capG_val, capB_val, tileId, UV_CORE, 0, true, 0.85, 0.80, 0.70
  );
}

export function emit3DLilyPadGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  _config: Procedural3DGeometryConfig = {}
): void {
  const { wx, wy, wz, s } = extractCoords(ctx);
  const tileId = TILE_PROCEDURAL_3D_FLORA;
  const hRot = spatialHash(wx, wz, 97) * Math.PI * 2;

  const cx = wx + 0.5 * s;
  const cz = wz + 0.5 * s;
  const surfaceY = wy + 0.018 * s;
  const padR = 0.42 * s;

  const [cu0, cv0, cu1, cv1] = UV_CORE;
  const uCen = (cu0 + cu1) * 0.5;
  const vCen = (cv0 + cv1) * 0.5;
  const uRad = (cu1 - cu0) * 0.42;
  const vRad = (cv0 - cv1) * 0.42;

  const segments = 10;
  const step = (Math.PI * 2) / segments;
  for (let i = 0; i < segments - 1; i++) {
    const a0 = hRot + i * step;
    const a1 = hRot + (i + 1) * step;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);

    const x0 = cx + c0 * padR;
    const z0 = cz + s0 * padR;
    const x1 = cx + c1 * padR;
    const z1 = cz + s1 * padR;

    consumer.addQuad(
      cx, surfaceY, cz,
      x0, surfaceY + 0.008 * s, z0,
      x1, surfaceY + 0.008 * s, z1,
      cx, surfaceY, cz,
      0, 1, 0,
      uCen, vCen, uCen + c0 * uRad, vCen + s0 * vRad, uCen + c1 * uRad, vCen + s1 * vRad, uCen, vCen,
      0.20, 0.54, 0.16, tileId
    );
    consumer.addQuad(
      cx, surfaceY, cz,
      x1, surfaceY + 0.008 * s, z1,
      x0, surfaceY + 0.008 * s, z0,
      cx, surfaceY, cz,
      0, -1, 0,
      uCen, vCen, uCen + c1 * uRad, vCen + s1 * vRad, uCen + c0 * uRad, vCen + s0 * vRad, uCen, vCen,
      0.16, 0.42, 0.14, tileId
    );
  }

  const flowerX = cx - Math.cos(hRot) * 0.08 * s;
  const flowerZ = cz - Math.sin(hRot) * 0.08 * s;
  const flowerY = surfaceY + 0.010 * s;
  const flR = 0.105 * s;

  for (let i = 0; i < 8; i++) {
    const a = hRot + (i * Math.PI * 2) / 8;
    const isInner = i % 2 === 1;
    emitCurvedPetal3D(
      consumer, flowerX, flowerY + (isInner ? 0.006 * s : 0), flowerZ,
      Math.cos(a), Math.sin(a),
      flR * (isInner ? 0.78 : 1.0), 0.042 * s,
      isInner ? 0.036 * s : 0.026 * s,
      isInner ? 0.056 * s : 0.042 * s,
      0.98, 0.88, 0.94, tileId
    );
  }

  emitSculptedDome3D(
    consumer, flowerX, flowerY + 0.008 * s, flowerZ,
    0.022 * s, 0.026 * s, 0.022 * s, 6,
    0.99, 0.84, 0.10, tileId, UV_CORE
  );
}

export function emit3DRockOrnamentGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  _config: Procedural3DGeometryConfig = {}
): void {
  const { wx, wy, wz, s } = extractCoords(ctx);
  const tileId = TILE_PROCEDURAL_3D_FLORA;

  const cx = wx + 0.5 * s;
  const cz = wz + 0.5 * s;
  const baseY = wy;

  emitSculptedDome3D(
    consumer, cx - 0.03 * s, baseY, cz - 0.02 * s,
    0.22 * s, 0.18 * s, 0.17 * s, 6,
    0.52, 0.53, 0.56, tileId, UV_CORE
  );

  emitSculptedDome3D(
    consumer, cx + 0.17 * s, baseY, cz + 0.13 * s,
    0.10 * s, 0.09 * s, 0.085 * s, 5,
    0.46, 0.47, 0.50, tileId, UV_CORE
  );
}

export function emit3DMossOrnamentGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  config: Procedural3DGeometryConfig = {}
): void {
  const { wx, wy, wz, s } = extractCoords(ctx);
  const tileId = TILE_PROCEDURAL_3D_FLORA;
  const isPale = (config.flowerSpecies || config.species || '').toLowerCase().includes('pale');

  const cx = wx + 0.5 * s;
  const cz = wz + 0.5 * s;
  const baseY = wy;

  emitSculptedDome3D(
    consumer, cx, baseY, cz,
    0.34 * s, 0.075 * s, 0.31 * s, 7,
    isPale ? 0.48 : 0.28, isPale ? 0.54 : 0.56, isPale ? 0.44 : 0.18, tileId, UV_CORE
  );
  emitSculptedDome3D(
    consumer, cx + 0.12 * s, baseY, cz - 0.10 * s,
    0.18 * s, 0.09 * s, 0.16 * s, 6,
    isPale ? 0.54 : 0.34, isPale ? 0.60 : 0.62, isPale ? 0.48 : 0.21, tileId, UV_CORE
  );
}

export function emit3DStumpOrnamentGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  _config: Procedural3DGeometryConfig = {}
): void {
  const { wx, wy, wz, s } = extractCoords(ctx);
  const tileId = TILE_PROCEDURAL_3D_FLORA;

  const cx = wx + 0.5 * s;
  const cz = wz + 0.5 * s;
  const baseY = wy;

  const stumpR = 0.26 * s;
  const stumpH = 0.36 * s;

  emitPolygonalStalk3D(
    consumer, cx, baseY, cz, baseY + stumpH * 0.35,
    stumpR * 1.24, stumpR * 1.04, 7, 0.42, 0.30, 0.19, tileId
  );
  emitPolygonalStalk3D(
    consumer, cx, baseY + stumpH * 0.35, cz, baseY + stumpH,
    stumpR * 1.04, stumpR, 7, 0.46, 0.34, 0.21, tileId
  );

  emitSculptedDome3D(
    consumer, cx, baseY + stumpH - 0.01 * s, cz,
    stumpR * 0.96, 0.022 * s, stumpR * 0.96, 7,
    0.72, 0.60, 0.40, tileId, UV_CORE
  );

  emitSculptedDome3D(
    consumer, cx + stumpR * 0.94, baseY + stumpH * 0.50, cz,
    0.055 * s, 0.022 * s, 0.068 * s, 6,
    0.82, 0.50, 0.22, tileId, UV_CORE, 0.0, true, 0.92, 0.86, 0.72
  );
}

export function emit3DSaplingGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  config: Procedural3DGeometryConfig = {}
): void {
  const { wx, wy, wz, s } = extractCoords(ctx);
  const tileId = TILE_PROCEDURAL_3D_FLORA;
  const hRot = spatialHash(wx, wz, 113) * Math.PI * 2;
  const species = (config.flowerSpecies || config.species || 'oak').toLowerCase();

  const cx = wx + 0.5 * s;
  const cz = wz + 0.5 * s;
  const baseY = wy;
  const treeH = (config.height || 0.64) * s;

  let barkR = 0.38, barkG = 0.26, barkB = 0.16;
  let leafR = 0.22, leafG = 0.56, leafB = 0.17;
  if (species.includes('birch')) {
    barkR = 0.86; barkG = 0.84; barkB = 0.80;
    leafR = 0.30; leafG = 0.62; leafB = 0.22;
  } else if (species.includes('cherry')) {
    barkR = 0.32; barkG = 0.18; barkB = 0.20;
    leafR = 0.98; leafG = 0.58; leafB = 0.78;
  } else if (species.includes('spruce') || species.includes('pine')) {
    barkR = 0.30; barkG = 0.20; barkB = 0.12;
    leafR = 0.14; leafG = 0.42; leafB = 0.18;
  } else if (species.includes('dark_oak')) {
    barkR = 0.26; barkG = 0.18; barkB = 0.11;
    leafR = 0.18; leafG = 0.48; leafB = 0.14;
  } else if (species.includes('pale_oak')) {
    barkR = 0.58; barkG = 0.56; barkB = 0.54;
    leafR = 0.48; leafG = 0.54; leafB = 0.46;
  } else if (species.includes('acacia')) {
    barkR = 0.44; barkG = 0.40; barkB = 0.36;
    leafR = 0.36; leafG = 0.56; leafB = 0.18;
  }

  const midY = baseY + treeH * 0.48;
  const topY = baseY + treeH * 0.88;
  emitPolygonalStalk3D(consumer, cx, baseY, cz, midY, 0.026 * s, 0.018 * s, 5, barkR, barkG, barkB, tileId);
  emitPolygonalStalk3D(consumer, cx, midY, cz, topY, 0.018 * s, 0.010 * s, 5, barkR, barkG, barkB, tileId);

  for (let b = 0; b < 2; b++) {
    const ba = hRot + b * 2.7;
    const by0 = baseY + treeH * (0.42 + b * 0.16);
    const bx1 = cx + Math.cos(ba) * 0.12 * s;
    const bz1 = cz + Math.sin(ba) * 0.12 * s;
    const by1 = by0 + 0.11 * s;
    emitTiltedPolygonalStalk3D(consumer, cx, by0, cz, bx1, by1, bz1, 0.012 * s, 0.007 * s, 4, barkR, barkG, barkB, tileId);
    for (let l = 0; l < 3; l++) {
      emitSlenderArchedLeaf3D(consumer, bx1, by1, bz1, ba + l * 2.09, 0.14 * s, 0.056 * s, 0.03 * s, 0.025 * s, leafR, leafG, leafB, tileId);
    }
  }
  for (let l = 0; l < 4; l++) {
    emitSlenderArchedLeaf3D(consumer, cx, topY, cz, hRot + l * 1.57, 0.15 * s, 0.062 * s, 0.04 * s, 0.025 * s, leafR * 1.06, Math.min(1, leafG * 1.06), leafB * 1.04, tileId);
  }
}

export function emit3DFloweringBushGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  config: Procedural3DGeometryConfig = {}
): void {
  const { wx, wy, wz, s } = extractCoords(ctx);
  const tileId = TILE_PROCEDURAL_3D_FLORA;
  const hRot = spatialHash(wx, wz, 127) * Math.PI * 2;
  const species = (config.flowerSpecies || config.species || 'bush').toLowerCase();
  const isAzaleaFlowering = species.includes('flowering');
  const isBerry = species.includes('berry');
  const isFirefly = species.includes('firefly');
  const isHeath = species.includes('heath');
  const isRosemary = species.includes('rosemary');
  const isAromatic = species.includes('aromatic');
  const isMediterranean = species.includes('mediterranean') || species.includes('coastal') || species.includes('dune');
  const isBorealOrAlpine =
    species.includes('boreal') ||
    species.includes('alpine') ||
    species.includes('tundra') ||
    species.includes('dwarf_willow') ||
    species.includes('dwarf_shrub');
  const isSavanna = species.includes('savanna');
  const isTropical = species.includes('tropical') || species.includes('epiphyte');

  let leafR = 0.20, leafG = 0.54, leafB = 0.16;
  let leafW = 0.066;
  let leafLen = 0.16;
  if (isRosemary) {
    leafR = 0.28; leafG = 0.45; leafB = 0.34;
    leafW = 0.038; leafLen = 0.15;
  } else if (isAromatic) {
    leafR = 0.32; leafG = 0.49; leafB = 0.33;
    leafW = 0.048; leafLen = 0.15;
  } else if (isMediterranean) {
    leafR = 0.34; leafG = 0.47; leafB = 0.27;
  } else if (isHeath) {
    leafR = 0.28; leafG = 0.42; leafB = 0.24;
    leafW = 0.044; leafLen = 0.14;
  } else if (isBorealOrAlpine) {
    leafR = 0.22; leafG = 0.38; leafB = 0.25;
    leafW = 0.048; leafLen = 0.13;
  } else if (isSavanna) {
    leafR = 0.48; leafG = 0.51; leafB = 0.22;
  } else if (isTropical) {
    leafR = 0.18; leafG = 0.58; leafB = 0.18;
    leafW = 0.076; leafLen = 0.19;
  }

  const hasAccent =
    isAzaleaFlowering || isBerry || isFirefly || isHeath || isRosemary || isAromatic || isTropical;

  const cx = wx + 0.5 * s;
  const cz = wz + 0.5 * s;
  const baseY = wy;
  const bushH = (config.height || 0.54) * s;

  for (let i = 0; i < 4; i++) {
    const a = hRot + (i * Math.PI) / 2;
    const sx = cx + Math.cos(a) * 0.18 * s;
    const sz = cz + Math.sin(a) * 0.18 * s;
    const sy = baseY + bushH * (0.68 + (i % 2) * 0.18);
    emitTiltedPolygonalStalk3D(consumer, cx, baseY, cz, sx, sy, sz, 0.015 * s, 0.008 * s, 4, 0.34, 0.24, 0.14, tileId);
    for (let l = 0; l < 3; l++) {
      emitSlenderArchedLeaf3D(
        consumer, sx, sy, sz, a + l * 2.09 - 1.0,
        leafLen * s, leafW * s, 0.04 * s, 0.03 * s,
        leafR, leafG, leafB, tileId
      );
    }
    if (hasAccent) {
      let accR = 0.88, accG = 0.12, accB = 0.16;
      if (isAzaleaFlowering) {
        accR = 0.94; accG = 0.38; accB = 0.72;
      } else if (isFirefly) {
        accR = 0.98; accG = 0.92; accB = 0.28;
      } else if (isHeath) {
        accR = 0.78; accG = 0.26; accB = 0.68;
      } else if (isRosemary) {
        accR = 0.58; accG = 0.64; accB = 0.94;
      } else if (isAromatic) {
        accR = 0.74; accG = 0.44; accB = 0.92;
      } else if (isTropical) {
        accR = 0.98; accG = 0.42; accB = 0.18;
      }
      emitSculptedDome3D(
        consumer, sx, sy + 0.01 * s, sz,
        0.026 * s, 0.026 * s, 0.026 * s, 5,
        accR, accG, accB, tileId, UV_CORE
      );
    }
  }
}

export function emit3DDripleafGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  config: Procedural3DGeometryConfig = {}
): void {
  const { wx, wy, wz, s } = extractCoords(ctx);
  const tileId = TILE_PROCEDURAL_3D_FLORA;
  const hRot = spatialHash(wx, wz, 149) * Math.PI * 2;
  const isSmall = (config.flowerSpecies || config.species || '').toLowerCase().includes('small');

  const cx = wx + 0.5 * s;
  const cz = wz + 0.5 * s;
  const baseY = wy;
  const h = (isSmall ? 0.44 : 0.78) * s;

  const mx = cx + Math.cos(hRot) * 0.04 * s;
  const mz = cz + Math.sin(hRot) * 0.04 * s;
  emitTiltedPolygonalStalk3D(consumer, cx, baseY, cz, mx, baseY + h, mz, 0.016 * s, 0.012 * s, 5, 0.20, 0.52, 0.18, tileId);

  const padR = (isSmall ? 0.16 : 0.28) * s;
  emitSculptedDome3D(
    consumer, mx, baseY + h - 0.01 * s, mz,
    padR, 0.032 * s, padR, 7,
    0.26, 0.62, 0.20, tileId, UV_CORE, 0.0, true, 0.18, 0.44, 0.14
  );
}

export function emit3DLeafLitterGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  _config: Procedural3DGeometryConfig = {}
): void {
  const { wx, wy, wz, s } = extractCoords(ctx);
  const tileId = TILE_PROCEDURAL_3D_FLORA;
  const hRot = spatialHash(wx, wz, 163) * Math.PI * 2;
  const cx = wx + 0.5 * s;
  const cz = wz + 0.5 * s;
  const baseY = wy + 0.010 * s;

  const leaves = [
    { dx: -0.18, dz: -0.14, r: 0.74, g: 0.42, b: 0.16 },
    { dx: 0.16, dz: -0.12, r: 0.64, g: 0.34, b: 0.14 },
    { dx: -0.10, dz: 0.18, r: 0.78, g: 0.52, b: 0.18 },
    { dx: 0.18, dz: 0.15, r: 0.58, g: 0.30, b: 0.12 },
  ];
  for (let i = 0; i < leaves.length; i++) {
    const lf = leaves[i];
    emitSlenderArchedLeaf3D(
      consumer,
      cx + lf.dx * s, baseY + i * 0.002 * s, cz + lf.dz * s,
      hRot + i * 1.45,
      0.16 * s, 0.072 * s, 0.008 * s, 0.006 * s,
      lf.r, lf.g, lf.b, tileId
    );
  }
}
