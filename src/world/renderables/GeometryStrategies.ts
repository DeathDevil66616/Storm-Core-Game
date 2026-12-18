/**
 * STORM CORE ENGINE — DECOUPLED GEOMETRY STRATEGIES
 * 
 * Implementação pura das estratégias geométricas para vegetação e elementos botânicos.
 * Totalmente desacoplada do conceito de "bloco cúbico com 6 faces".
 * 
 * Suporta:
 * - CROSS_QUAD (X duplo plano 45°/135°)
 * - TRIPLE_CROSS (* triplo plano 0°/60°/120°)
 * - VOLUMETRIC_BOXES (caixas 3D compostas volumétricas)
 * - PROCEDURAL_BRANCHES (haste central com ramificações)
 * - SPRITE_BILLBOARD (placa vertical simples)
 * - VOXEL_FALLBACK (cubo padrão de fallback)
 */

export interface QuadVertexConsumer {
  addQuad(
    // 4 vértices do quad: p0, p1, p2, p3 em ordem horária/anti-horária
    p0x: number, p0y: number, p0z: number,
    p1x: number, p1y: number, p1z: number,
    p2x: number, p2y: number, p2z: number,
    p3x: number, p3y: number, p3z: number,
    // Normal do quad
    nx: number, ny: number, nz: number,
    // UVs normalizadas (0..1)
    u0: number, v0: number,
    u1: number, v1: number,
    u2: number, v2: number,
    u3: number, v3: number,
    // Multiplicador de cor RGB
    rMult: number, gMult: number, bMult: number,
    // ID do tile ou asset
    tileId: number
  ): void;
}

export interface GeometryEmissionContext {
  // Posição base mundial no espaço do chunk
  bx: number;
  by: number;
  bz: number;
  scale: number;
  tileId: number;
  rMult?: number;
  gMult?: number;
  bMult?: number;
}

// Precomputed 32-angle sin/cos lookup tables for zero-trig, zero-allocation flora meshing
const FLORA_ANGLE_STEPS = 32;
const CROSS_COS_TABLE = new Float32Array(FLORA_ANGLE_STEPS);
const CROSS_SIN_TABLE = new Float32Array(FLORA_ANGLE_STEPS);
const TRIPLE_COS_0 = new Float32Array(FLORA_ANGLE_STEPS);
const TRIPLE_SIN_0 = new Float32Array(FLORA_ANGLE_STEPS);
const TRIPLE_COS_1 = new Float32Array(FLORA_ANGLE_STEPS);
const TRIPLE_SIN_1 = new Float32Array(FLORA_ANGLE_STEPS);
const TRIPLE_COS_2 = new Float32Array(FLORA_ANGLE_STEPS);
const TRIPLE_SIN_2 = new Float32Array(FLORA_ANGLE_STEPS);

for (let i = 0; i < FLORA_ANGLE_STEPS; i++) {
  const t = i / FLORA_ANGLE_STEPS;
  const crossAng = Math.PI * 0.25 + (t - 0.5) * 0.48;
  CROSS_COS_TABLE[i] = Math.cos(crossAng);
  CROSS_SIN_TABLE[i] = Math.sin(crossAng);

  const tripleAng = t * Math.PI;
  TRIPLE_COS_0[i] = Math.cos(tripleAng);
  TRIPLE_SIN_0[i] = Math.sin(tripleAng);
  TRIPLE_COS_1[i] = Math.cos(tripleAng + Math.PI / 3);
  TRIPLE_SIN_1[i] = Math.sin(tripleAng + Math.PI / 3);
  TRIPLE_COS_2[i] = Math.cos(tripleAng + (2 * Math.PI) / 3);
  TRIPLE_SIN_2[i] = Math.sin(tripleAng + (2 * Math.PI) / 3);
}

/**
 * 1. CROSS_QUAD STRATEGY:
 * Duas faces diagonais que se cruzam no centro da célula em 45° e 135°.
 * Ambas as faces recebem geometria bidirecional (double-sided) para visibilidade em 360°.
 */
export function emitCrossQuadGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  width: number = 0.9,
  height: number = 0.9,
  doubleSided: boolean = true
): void {
  const { bx, by, bz, scale, tileId } = ctx;
  const rM = ctx.rMult ?? 1.0;
  const gM = ctx.gMult ?? 1.0;
  const bM = ctx.bMult ?? 1.0;

  // Fast deterministic integer hash (zero Math.sin / Math.cos calls, zero array allocations)
  let h = (Math.imul(bx | 0, 374761393) + Math.imul(by | 0, 668265263) + Math.imul(bz | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  const rand1 = ((h >>> 8) & 0xff) * 0.0039215686;
  const rand2 = ((h >>> 16) & 0xff) * 0.0039215686;
  const rotIdx = h & 31;

  const halfW = width * scale * 0.5 * (0.94 + rand1 * 0.14);
  const hY = height * scale * (0.93 + rand2 * 0.14);
  const cx = bx + scale * (0.5 + (rand1 - 0.5) * 0.14);
  const cz = bz + scale * (0.5 + (rand2 - 0.5) * 0.14);
  const y0 = by;
  const y1 = by + hY;

  const cos0 = CROSS_COS_TABLE[rotIdx] * halfW;
  const sin0 = CROSS_SIN_TABLE[rotIdx] * halfW;

  // Plane 0 (angle)
  const p0x0 = cx - cos0;
  const p0z0 = cz - sin0;
  const p0x1 = cx + cos0;
  const p0z1 = cz + sin0;

  consumer.addQuad(
    p0x0, y1, p0z0,
    p0x1, y1, p0z1,
    p0x1, y0, p0z1,
    p0x0, y0, p0z0,
    0, 1, 0,
    0, 1, 1, 1, 1, 0, 0, 0,
    rM, gM, bM,
    tileId
  );
  if (doubleSided) {
    consumer.addQuad(
      p0x1, y1, p0z1,
      p0x0, y1, p0z0,
      p0x0, y0, p0z0,
      p0x1, y0, p0z1,
      0, 1, 0,
      1, 1, 0, 1, 0, 0, 1, 0,
      rM, gM, bM,
      tileId
    );
  }

  // Plane 1 (angle + PI/2 -> cos = -sin0, sin = cos0)
  const p1x0 = cx + sin0;
  const p1z0 = cz - cos0;
  const p1x1 = cx - sin0;
  const p1z1 = cz + cos0;
  const rM2 = rM * 0.96;
  const gM2 = gM * 0.96;
  const bM2 = bM * 0.96;

  consumer.addQuad(
    p1x0, y1, p1z0,
    p1x1, y1, p1z1,
    p1x1, y0, p1z1,
    p1x0, y0, p1z0,
    0, 1, 0,
    0, 1, 1, 1, 1, 0, 0, 0,
    rM2, gM2, bM2,
    tileId
  );
  if (doubleSided) {
    consumer.addQuad(
      p1x1, y1, p1z1,
      p1x0, y1, p1z0,
      p1x0, y0, p1z0,
      p1x1, y0, p1z1,
      0, 1, 0,
      1, 1, 0, 1, 0, 0, 1, 0,
      rM2, gM2, bM2,
      tileId
    );
  }
}

/**
 * 2. TRIPLE_CROSS STRATEGY:
 * Três faces verticais cruzadas em 0°, 60° e 120° formando um asterisco (*).
 * Proporciona aspecto mais denso e esférico para arbustos, samambaias e flores compostas.
 */
export function emitTripleCrossGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  width: number = 0.9,
  height: number = 0.9,
  doubleSided: boolean = true
): void {
  const { bx, by, bz, scale, tileId } = ctx;
  const rM = ctx.rMult ?? 1.0;
  const gM = ctx.gMult ?? 1.0;
  const bM = ctx.bMult ?? 1.0;

  let h = (Math.imul(bx | 0, 374761393) + Math.imul(by | 0, 668265263) + Math.imul(bz | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  const rand1 = ((h >>> 8) & 0xff) * 0.0039215686;
  const rand2 = ((h >>> 16) & 0xff) * 0.0039215686;
  const rotIdx = h & 31;

  const halfW = width * scale * 0.5 * (0.94 + rand1 * 0.14);
  const hY = height * scale * (0.94 + rand2 * 0.12);
  const cx = bx + scale * (0.5 + (rand1 - 0.5) * 0.12);
  const cz = bz + scale * (0.5 + (rand2 - 0.5) * 0.12);
  const y0 = by;
  const y1 = by + hY;

  for (let i = 0; i < 3; i++) {
    const cosA = (i === 0 ? TRIPLE_COS_0[rotIdx] : i === 1 ? TRIPLE_COS_1[rotIdx] : TRIPLE_COS_2[rotIdx]) * halfW;
    const sinA = (i === 0 ? TRIPLE_SIN_0[rotIdx] : i === 1 ? TRIPLE_SIN_1[rotIdx] : TRIPLE_SIN_2[rotIdx]) * halfW;
    const shade = i === 0 ? 1.0 : i === 1 ? 0.96 : 0.93;

    const x0 = cx - cosA;
    const z0 = cz - sinA;
    const x1 = cx + cosA;
    const z1 = cz + sinA;

    // Face frontal
    consumer.addQuad(
      x0, y1, z0,
      x1, y1, z1,
      x1, y0, z1,
      x0, y0, z0,
      0, 1, 0,
      0, 1,
      1, 1,
      1, 0,
      0, 0,
      rM * shade, gM * shade, bM * shade,
      tileId
    );

    if (doubleSided) {
      // Face reversa (mesmo mapeamento UV espacial da face frontal)
      consumer.addQuad(
        x1, y1, z1,
        x0, y1, z0,
        x0, y0, z0,
        x1, y0, z1,
        0, 1, 0,
        1, 1,
        0, 1,
        0, 0,
        1, 0,
        rM * shade, gM * shade, bM * shade,
        tileId
      );
    }
  }
}

/**
 * 3. VOLUMETRIC_BOXES STRATEGY:
 * Geometria volumétrica composta por múltiplas caixas 3D com proporções livres.
 */
export function emitVolumetricBoxesGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  boxes: Array<{
    rx0: number; rx1: number;
    ry0: number; ry1: number;
    rz0: number; rz1: number;
    tileId?: number;
    rMult?: number; gMult?: number; bMult?: number;
    omitBottom?: boolean;
  }>
): void {
  const { bx, by, bz, scale, tileId } = ctx;
  const globalRM = ctx.rMult ?? 1.0;
  const globalGM = ctx.gMult ?? 1.0;
  const globalBM = ctx.bMult ?? 1.0;

  for (let b = 0; b < boxes.length; b++) {
    const box = boxes[b];
    const x0 = bx + box.rx0 * scale;
    const x1 = bx + box.rx1 * scale;
    const y0 = by + box.ry0 * scale;
    const y1 = by + box.ry1 * scale;
    const z0 = bz + box.rz0 * scale;
    const z1 = bz + box.rz1 * scale;

    const bTile = box.tileId !== undefined ? box.tileId : tileId;
    const rM = globalRM * (box.rMult ?? 1.0);
    const gM = globalGM * (box.gMult ?? 1.0);
    const bM = globalBM * (box.bMult ?? 1.0);

    // Face Superior (+Y)
    consumer.addQuad(
      x0, y1, z0,
      x0, y1, z1,
      x1, y1, z1,
      x1, y1, z0,
      0, 1, 0,
      0, 0,
      0, 1,
      1, 1,
      1, 0,
      rM, gM, bM,
      bTile
    );

    // Face Leste (+X)
    consumer.addQuad(
      x1, y0, z0,
      x1, y1, z0,
      x1, y1, z1,
      x1, y0, z1,
      1, 0, 0,
      0, 0,
      0, 1,
      1, 1,
      1, 0,
      rM * 0.85, gM * 0.85, bM * 0.85,
      bTile
    );

    // Face Oeste (-X)
    consumer.addQuad(
      x0, y0, z1,
      x0, y1, z1,
      x0, y1, z0,
      x0, y0, z0,
      -1, 0, 0,
      0, 0,
      0, 1,
      1, 1,
      1, 0,
      rM * 0.78, gM * 0.78, bM * 0.78,
      bTile
    );

    // Face Sul (+Z)
    consumer.addQuad(
      x0, y0, z1,
      x1, y0, z1,
      x1, y1, z1,
      x0, y1, z1,
      0, 0, 1,
      0, 0,
      1, 0,
      1, 1,
      0, 1,
      rM * 0.90, gM * 0.90, bM * 0.90,
      bTile
    );

    // Face Norte (-Z)
    consumer.addQuad(
      x1, y0, z0,
      x0, y0, z0,
      x0, y1, z0,
      x1, y1, z0,
      0, 0, -1,
      0, 0,
      1, 0,
      1, 1,
      0, 1,
      rM * 0.82, gM * 0.82, bM * 0.82,
      bTile
    );

    // Face Inferior (-Y)
    if (!box.omitBottom) {
      consumer.addQuad(
        x0, y0, z1,
        x0, y0, z0,
        x1, y0, z0,
        x1, y0, z1,
        0, -1, 0,
        0, 0,
        0, 1,
        1, 1,
        1, 0,
        rM * 0.60, gM * 0.60, bM * 0.60,
        bTile
      );
    }
  }
}

/**
 * 4. PROCEDURAL_BRANCHES STRATEGY:
 * Haste/caule central com ramificações laterais distribuídas em camadas.
 */
export function emitProceduralBranchesGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  height: number = 0.85,
  branchCount: number = 4
): void {
  const { bx, by, bz, scale, tileId } = ctx;
  const rM = ctx.rMult ?? 1.0;
  const gM = ctx.gMult ?? 1.0;
  const bM = ctx.bMult ?? 1.0;

  // Haste central (volumétrica fina)
  emitVolumetricBoxesGeometry(consumer, ctx, [
    {
      rx0: 0.45, rx1: 0.55,
      ry0: 0.0, ry1: height,
      rz0: 0.45, rz1: 0.55,
      tileId,
      rMult: 0.9, gMult: 0.95, bMult: 0.85,
      omitBottom: true,
    }
  ]);

  // Ramos e folhas laterais cruzadas em ângulos escalonados
  const stepY = (height * 0.7) / Math.max(1, branchCount);
  for (let b = 0; b < branchCount; b++) {
    const branchY = by + (0.2 + b * stepY) * scale;
    const angle = (b * Math.PI) / 2.5;
    const length = (0.25 + (b % 2) * 0.1) * scale;
    const cx = bx + scale * 0.5;
    const cz = bz + scale * 0.5;

    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const xEnd = cx + cosA * length;
    const zEnd = cz + sinA * length;

    // Folha plana no ramo (face frontal)
    consumer.addQuad(
      cx, branchY + 0.1 * scale, cz,
      xEnd, branchY + 0.15 * scale, zEnd,
      xEnd, branchY, zEnd,
      cx, branchY, cz,
      0, 1, 0,
      0, 1,
      1, 1,
      1, 0,
      0, 0,
      rM * 1.1, gM * 1.15, bM * 0.95,
      tileId
    );
    // Face reversa para visibilidade 360
    consumer.addQuad(
      cx, branchY, cz,
      xEnd, branchY, zEnd,
      xEnd, branchY + 0.15 * scale, zEnd,
      cx, branchY + 0.1 * scale, cz,
      0, 1, 0,
      0, 0,
      1, 0,
      1, 1,
      0, 1,
      rM * 1.1, gM * 1.15, bM * 0.95,
      tileId
    );
  }
}

/**
 * 5. SPRITE_BILLBOARD STRATEGY:
 * Quad vertical voltado para os eixos principais.
 */
export function emitSpriteBillboardGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  width: number = 0.85,
  height: number = 0.85,
  axis: 'X' | 'Z' = 'Z'
): void {
  const { bx, by, bz, scale, tileId } = ctx;
  const rM = ctx.rMult ?? 1.0;
  const gM = ctx.gMult ?? 1.0;
  const bM = ctx.bMult ?? 1.0;

  const halfW = (width * scale) * 0.5;
  const h = height * scale;
  const cx = bx + scale * 0.5;
  const cz = bz + scale * 0.5;
  const y0 = by;
  const y1 = by + h;

  if (axis === 'Z') {
    consumer.addQuad(
      cx - halfW, y1, cz,
      cx + halfW, y1, cz,
      cx + halfW, y0, cz,
      cx - halfW, y0, cz,
      0, 1, 0,
      0, 1,
      1, 1,
      1, 0,
      0, 0,
      rM, gM, bM,
      tileId
    );
    // Double-sided (mesmo mapeamento UV espacial da face frontal)
    consumer.addQuad(
      cx + halfW, y1, cz,
      cx - halfW, y1, cz,
      cx - halfW, y0, cz,
      cx + halfW, y0, cz,
      0, 1, 0,
      1, 1,
      0, 1,
      0, 0,
      1, 0,
      rM, gM, bM,
      tileId
    );
  } else {
    consumer.addQuad(
      cx, y1, cz - halfW,
      cx, y1, cz + halfW,
      cx, y0, cz + halfW,
      cx, y0, cz - halfW,
      0, 1, 0,
      0, 1,
      1, 1,
      1, 0,
      0, 0,
      rM, gM, bM,
      tileId
    );
    consumer.addQuad(
      cx, y1, cz + halfW,
      cx, y1, cz - halfW,
      cx, y0, cz - halfW,
      cx, y0, cz + halfW,
      0, 1, 0,
      1, 1,
      0, 1,
      0, 0,
      1, 0,
      rM, gM, bM,
      tileId
    );
  }
}

/**
 * 6. VOXEL_FALLBACK STRATEGY:
 * Cubo completo padrão 1x1x1.
 */
export function emitVoxelFallbackGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext
): void {
  emitVolumetricBoxesGeometry(consumer, ctx, [
    {
      rx0: 0.0, rx1: 1.0,
      ry0: 0.0, ry1: 1.0,
      rz0: 0.0, rz1: 1.0,
      tileId: ctx.tileId,
      omitBottom: false,
    }
  ]);
}

/**
 * 7. PROCEDURAL 3D FLORA & GROUND ORNAMENTS SUITE
 * Re-exported from Procedural3DFlora.ts
 */
export * from './Procedural3DFlora';

