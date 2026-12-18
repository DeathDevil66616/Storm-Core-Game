/**
 * Shared 3D botanical geometry primitives, constants, UV bounds, and spline/hash helpers
 * used across all modular procedural flora emitters.
 */
import { QuadVertexConsumer, GeometryEmissionContext } from '../GeometryStrategies';

export const TILE_PROCEDURAL_3D_FLORA = 610;

// WebGL Atlas UV Quadrant Constants for Tile 610
export const UV_PETAL = [0.03, 0.97, 0.47, 0.53] as const;
export const UV_LEAF = [0.53, 0.97, 0.97, 0.53] as const;
export const UV_STEM = [0.03, 0.47, 0.47, 0.03] as const;
export const UV_CORE = [0.53, 0.47, 0.97, 0.03] as const;

export type UVBounds = readonly [number, number, number, number];

export type Procedural3DKind =
  | 'flower'
  | 'grass'
  | 'fern'
  | 'shrub'
  | 'bush'
  | 'sapling'
  | 'cactus'
  | 'cane'
  | 'mushroom'
  | 'rock'
  | 'moss'
  | 'lily_pad'
  | 'dripleaf'
  | 'leaf_litter'
  | 'stump';

export interface Procedural3DGeometryConfig {
  type?: Procedural3DKind;
  procedural3DType?: Procedural3DKind;
  species?: string;
  flowerSpecies?: string;
  height?: number;
  width?: number;
  detailLevel?: number;
  isAbyssal?: boolean;
  isCrimson?: boolean;
  isDry?: boolean;
  /** Optional sub-block quadrant slot (0=NW, 1=NE, 2=SW, 3=SE, -1=centered natural) */
  subSlotIndex?: number;
}

// Sub-block botanical quadrant centers inside [0..1] x [0..1]
// Adjacent separation ~0.44m keeps 4 small flowers cleanly separated without overlapping stems or crowns
export const FLORA_QUADRANT_OFFSETS: ReadonlyArray<{ dx: number; dz: number }> = [
  { dx: -0.22, dz: -0.22 }, // 0: NW
  { dx: 0.22, dz: -0.22 },  // 1: NE
  { dx: -0.22, dz: 0.22 },  // 2: SW
  { dx: 0.22, dz: 0.22 },   // 3: SE
];

// Fast deterministic [0, 1) hash from world block coordinates (zero Math.random / zero allocations)
export function spatialHash(x: number, z: number, salt: number = 0): number {
  const h = Math.sin(x * 12.9898 + z * 78.233 + salt * 37.719) * 43758.5453;
  return h - Math.floor(h);
}

export function getFloraSubSlotLocalPosition(
  wx: number,
  wz: number,
  subSlotIndex: number = -1,
  s: number = 1.0
): { ox: number; oz: number } {
  if (subSlotIndex >= 0 && subSlotIndex < 4) {
    const q = FLORA_QUADRANT_OFFSETS[subSlotIndex];
    const jx = (spatialHash(wx, wz, 131 + subSlotIndex * 17) - 0.5) * 0.055 * s;
    const jz = (spatialHash(wx, wz, 197 + subSlotIndex * 23) - 0.5) * 0.055 * s;
    return {
      ox: (0.5 + q.dx) * s + jx,
      oz: (0.5 + q.dz) * s + jz,
    };
  }
  const jx = (spatialHash(wx, wz, 51) - 0.5) * 0.16 * s;
  const jz = (spatialHash(wx, wz, 67) - 0.5) * 0.16 * s;
  return { ox: 0.5 * s + jx, oz: 0.5 * s + jz };
}

export function extractCoords(ctx: GeometryEmissionContext): {
  wx: number;
  wy: number;
  wz: number;
  s: number;
} {
  const c = ctx as unknown as Record<string, number | undefined>;
  return {
    wx: c.wx ?? ctx.bx ?? 0,
    wy: c.wy ?? ctx.by ?? 0,
    wz: c.wz ?? ctx.bz ?? 0,
    s: c.s ?? ctx.scale ?? 1.0,
  };
}

export function normalizeVec3(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z);
  if (len < 1e-5) return [0, 1, 0];
  return [x / len, y / len, z / len];
}

// Double-sided quad with precise botanical UV orientation & guaranteed unit normal
export function emitDoubleSidedQuad(
  consumer: QuadVertexConsumer,
  p0x: number, p0y: number, p0z: number,
  p1x: number, p1y: number, p1z: number,
  p2x: number, p2y: number, p2z: number,
  p3x: number, p3y: number, p3z: number,
  nx: number, ny: number, nz: number,
  r: number, g: number, b: number,
  tileId: number = TILE_PROCEDURAL_3D_FLORA,
  uv: UVBounds = UV_PETAL
): void {
  const [u0, v0, u1, v1] = uv;
  const [unx, uny, unz] = normalizeVec3(nx, ny, nz);
  consumer.addQuad(
    p0x, p0y, p0z,
    p1x, p1y, p1z,
    p2x, p2y, p2z,
    p3x, p3y, p3z,
    unx, uny, unz,
    u0, v1,
    u0, v0,
    u1, v0,
    u1, v1,
    r, g, b,
    tileId
  );
  consumer.addQuad(
    p3x, p3y, p3z,
    p2x, p2y, p2z,
    p1x, p1y, p1z,
    p0x, p0y, p0z,
    -unx, -uny, -unz,
    u1, v1,
    u1, v0,
    u0, v0,
    u0, v1,
    r * 0.90, g * 0.90, b * 0.90,
    tileId
  );
}

// Single-sided quad with precise botanical UV orientation & guaranteed unit normal
export function emitSingleQuad(
  consumer: QuadVertexConsumer,
  p0x: number, p0y: number, p0z: number,
  p1x: number, p1y: number, p1z: number,
  p2x: number, p2y: number, p2z: number,
  p3x: number, p3y: number, p3z: number,
  nx: number, ny: number, nz: number,
  r: number, g: number, b: number,
  tileId: number = TILE_PROCEDURAL_3D_FLORA,
  uv: UVBounds = UV_PETAL
): void {
  const [u0, v0, u1, v1] = uv;
  const [unx, uny, unz] = normalizeVec3(nx, ny, nz);
  consumer.addQuad(
    p0x, p0y, p0z,
    p1x, p1y, p1z,
    p2x, p2y, p2z,
    p3x, p3y, p3z,
    unx, uny, unz,
    u0, v1,
    u0, v0,
    u1, v0,
    u1, v1,
    r, g, b,
    tileId
  );
}

// Slender two-segment cupped & softly recurved 3D thin petal (no blocky edges)
export function emitCurvedPetal3D(
  consumer: QuadVertexConsumer,
  bx: number, by: number, bz: number,
  cosA: number, sinA: number,
  length: number, width: number,
  bellyLift: number, tipLift: number,
  r: number, g: number, b: number,
  tileId: number,
  uv: UVBounds = UV_PETAL
): void {
  const [u0, vTop, u1, vBot] = uv;
  const vMid = (vTop + vBot) * 0.5;
  const px = -sinA * (width * 0.5);
  const pz = cosA * (width * 0.5);

  const midDist = length * 0.52;
  const midX = bx + cosA * midDist;
  const midY = by + bellyLift;
  const midZ = bz + sinA * midDist;

  const tipX = bx + cosA * length;
  const tipY = by + tipLift;
  const tipZ = bz + sinA * length;

  const bHalf = 0.22;
  const mHalf = 1.0;
  const tHalf = 0.72;

  emitDoubleSidedQuad(
    consumer,
    bx - px * bHalf, by, bz - pz * bHalf,
    midX - px * mHalf, midY, midZ - pz * mHalf,
    midX + px * mHalf, midY, midZ + pz * mHalf,
    bx + px * bHalf, by, bz + pz * bHalf,
    cosA * 0.35, 0.90, sinA * 0.35,
    r * 0.90, g * 0.90, b * 0.90,
    tileId,
    [u0, vMid, u1, vBot]
  );

  emitDoubleSidedQuad(
    consumer,
    midX - px * mHalf, midY, midZ - pz * mHalf,
    tipX - px * tHalf, tipY, tipZ - pz * tHalf,
    tipX + px * tHalf, tipY, tipZ + pz * tHalf,
    midX + px * mHalf, midY, midZ + pz * mHalf,
    cosA * 0.22, 0.95, sinA * 0.22,
    Math.min(1.0, r * 1.05), Math.min(1.0, g * 1.05), Math.min(1.0, b * 1.05),
    tileId,
    [u0, vTop, u1, vMid]
  );
}

// Single lightweight thin petal / ray floret quad (for daisies, dandelions, sunflowers, umbels)
export function emitThinRayPetal3D(
  consumer: QuadVertexConsumer,
  x0: number, y0: number, z0: number,
  x1: number, y1: number, z1: number,
  cosA: number, sinA: number,
  baseWidth: number, tipWidth: number,
  r: number, g: number, b: number,
  tileId: number,
  uv: UVBounds = UV_PETAL
): void {
  const bpx = -sinA * (baseWidth * 0.5);
  const bpz = cosA * (baseWidth * 0.5);
  const tpx = -sinA * (tipWidth * 0.5);
  const tpz = cosA * (tipWidth * 0.5);

  emitDoubleSidedQuad(
    consumer,
    x0 - bpx, y0, z0 - bpz,
    x1 - tpx, y1, z1 - tpz,
    x1 + tpx, y1, z1 + tpz,
    x0 + bpx, y0, z0 + bpz,
    cosA * 0.35, 0.92, sinA * 0.35,
    r, g, b,
    tileId,
    uv
  );
}

// Thin 2-segment arched lanceolate leaf with crisp V-fold midrib and tapered point
export function emitSlenderArchedLeaf3D(
  consumer: QuadVertexConsumer,
  stemX: number, stemY: number, stemZ: number,
  angleRad: number,
  length: number, width: number,
  midLift: number, tipDroop: number,
  r: number, g: number, b: number,
  tileId: number = TILE_PROCEDURAL_3D_FLORA
): void {
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const px = -sinA * (width * 0.5);
  const pz = cosA * (width * 0.5);

  const midX = stemX + cosA * (length * 0.48);
  const midY = stemY + midLift;
  const midZ = stemZ + sinA * (length * 0.48);

  const tipX = stemX + cosA * length;
  const tipY = stemY + midLift - tipDroop;
  const tipZ = stemZ + sinA * length;

  const [u0, vTop, u1, vBot] = UV_LEAF;
  const vMid = (vTop + vBot) * 0.5;
  const foldLift = width * 0.16;

  emitDoubleSidedQuad(
    consumer,
    stemX - px * 0.25, stemY, stemZ - pz * 0.25,
    midX - px, midY + foldLift, midZ - pz,
    midX + px, midY + foldLift, midZ + pz,
    stemX + px * 0.25, stemY, stemZ + pz * 0.25,
    cosA * 0.35, 0.90, sinA * 0.35,
    r * 0.92, g * 0.92, b * 0.92,
    tileId,
    [u0, vMid, u1, vBot]
  );

  emitDoubleSidedQuad(
    consumer,
    midX - px, midY + foldLift, midZ - pz,
    tipX - px * 0.16, tipY, tipZ - pz * 0.16,
    tipX + px * 0.16, tipY, tipZ + pz * 0.16,
    midX + px, midY + foldLift, midZ + pz,
    cosA * 0.25, 0.94, sinA * 0.25,
    Math.min(1, r * 1.06), Math.min(1, g * 1.06), Math.min(1, b * 1.06),
    tileId,
    [u0, vTop, u1, vMid]
  );
}

// Solid 3D box (kept exported for compatibility; minimal usage on sculpted parts)
export function emitBox3D(
  consumer: QuadVertexConsumer,
  x0: number, x1: number,
  y0: number, y1: number,
  z0: number, z1: number,
  r: number, g: number, b: number,
  tileId: number = TILE_PROCEDURAL_3D_FLORA,
  omitBottom: boolean = false,
  uv: UVBounds = UV_STEM
): void {
  const [u0, v0, u1, v1] = uv;

  consumer.addQuad(
    x0, y1, z0, x0, y1, z1, x1, y1, z1, x1, y1, z0,
    0, 1, 0,
    u0, v0, u0, v1, u1, v1, u1, v0,
    Math.min(1, r * 1.08), Math.min(1, g * 1.08), Math.min(1, b * 1.08),
    tileId
  );

  if (!omitBottom) {
    consumer.addQuad(
      x0, y0, z1, x0, y0, z0, x1, y0, z0, x1, y0, z1,
      0, -1, 0,
      u0, v1, u0, v0, u1, v0, u1, v1,
      r * 0.65, g * 0.65, b * 0.65,
      tileId
    );
  }

  consumer.addQuad(
    x1, y0, z0, x1, y1, z0, x1, y1, z1, x1, y0, z1,
    1, 0, 0,
    u0, v1, u0, v0, u1, v0, u1, v1,
    r * 0.95, g * 0.95, b * 0.95,
    tileId
  );

  consumer.addQuad(
    x0, y0, z1, x0, y1, z1, x0, y1, z0, x0, y0, z0,
    -1, 0, 0,
    u0, v1, u0, v0, u1, v0, u1, v1,
    r * 0.85, g * 0.85, b * 0.85,
    tileId
  );

  consumer.addQuad(
    x1, y0, z1, x1, y1, z1, x0, y1, z1, x0, y0, z1,
    0, 0, 1,
    u0, v1, u0, v0, u1, v0, u1, v1,
    r, g, b,
    tileId
  );

  consumer.addQuad(
    x0, y0, z0, x0, y1, z0, x1, y1, z0, x1, y0, z0,
    0, 0, -1,
    u0, v1, u0, v0, u1, v0, u1, v1,
    r * 0.80, g * 0.80, b * 0.80,
    tileId
  );
}

// Vertical solid polygonal stalk
export function emitPolygonalStalk3D(
  consumer: QuadVertexConsumer,
  cx: number, cy0: number, cz: number,
  cy1: number, r0: number, r1: number,
  sides: number,
  r: number, g: number, b: number,
  tileId: number = TILE_PROCEDURAL_3D_FLORA
): void {
  emitTiltedPolygonalStalk3D(
    consumer, cx, cy0, cz, cx, cy1, cz, r0, r1, sides, r, g, b, tileId, UV_STEM
  );
}

// Oriented 3D tapered polygonal branch / curved stem segment from p0 to p1
export function emitTiltedPolygonalStalk3D(
  consumer: QuadVertexConsumer,
  x0: number, y0: number, z0: number,
  x1: number, y1: number, z1: number,
  r0: number, r1: number,
  sides: number,
  r: number, g: number, b: number,
  tileId: number = TILE_PROCEDURAL_3D_FLORA,
  uv: UVBounds = UV_STEM
): void {
  let dx = x1 - x0;
  let dy = y1 - y0;
  let dz = z1 - z0;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-5) return;
  dx /= len;
  dy /= len;
  dz /= len;

  let ux = 1, uy = 0, uz = 0;
  if (Math.abs(dx) > 0.85) {
    ux = 0; uy = 0; uz = 1;
  }
  let t1x = uy * dz - uz * dy;
  let t1y = uz * dx - ux * dz;
  let t1z = ux * dy - uy * dx;
  const t1Len = Math.hypot(t1x, t1y, t1z) || 1;
  t1x /= t1Len;
  t1y /= t1Len;
  t1z /= t1Len;

  const t2x = dy * t1z - dz * t1y;
  const t2y = dz * t1x - dx * t1z;
  const t2z = dx * t1y - dy * t1x;

  const step = (Math.PI * 2) / sides;
  for (let i = 0; i < sides; i++) {
    const a0 = i * step;
    const a1 = (i + 1) * step;
    const ca0 = Math.cos(a0);
    const sa0 = Math.sin(a0);
    const ca1 = Math.cos(a1);
    const sa1 = Math.sin(a1);

    const n0x = t1x * ca0 + t2x * sa0;
    const n0y = t1y * ca0 + t2y * sa0;
    const n0z = t1z * ca0 + t2z * sa0;

    const n1x = t1x * ca1 + t2x * sa1;
    const n1y = t1y * ca1 + t2y * sa1;
    const n1z = t1z * ca1 + t2z * sa1;

    const midA = (a0 + a1) * 0.5;
    const cm = Math.cos(midA);
    const sm = Math.sin(midA);
    const nx = t1x * cm + t2x * sm;
    const ny = t1y * cm + t2y * sm;
    const nz = t1z * cm + t2z * sm;

    const shade = 0.78 + 0.22 * Math.max(0, nx * 0.4 + ny * 0.5 + 0.5) + (nz > 0 ? 0.06 : -0.05);

    emitSingleQuad(
      consumer,
      x0 + n0x * r0, y0 + n0y * r0, z0 + n0z * r0,
      x1 + n0x * r1, y1 + n0y * r1, z1 + n0z * r1,
      x1 + n1x * r1, y1 + n1y * r1, z1 + n1z * r1,
      x0 + n1x * r0, y0 + n1y * r0, z0 + n1z * r0,
      nx, ny, nz,
      r * shade, g * shade, b * shade,
      tileId,
      uv
    );
  }
}

// Exact 2-segment stem polyline sampler so leaves, pedicels & florets never float off curved stems
export function sampleTwoSegStem(
  x0: number, y0: number, z0: number,
  xm: number, ym: number, zm: number,
  x1: number, y1: number, z1: number,
  t: number
): { x: number; y: number; z: number } {
  const ct = Math.max(0.0, Math.min(1.0, t));
  if (ct <= 0.5) {
    const k = ct * 2.0;
    return {
      x: x0 + (xm - x0) * k,
      y: y0 + (ym - y0) * k,
      z: z0 + (zm - z0) * k,
    };
  }
  const k = (ct - 0.5) * 2.0;
  return {
    x: xm + (x1 - xm) * k,
    y: ym + (y1 - ym) * k,
    z: zm + (z1 - zm) * k,
  };
}

// Sculpted low-poly hexagonal/octagonal dome (flower discs, mushroom caps, rocks, moss)
export function emitSculptedDome3D(
  consumer: QuadVertexConsumer,
  cx: number, baseY: number, cz: number,
  rx: number, ry: number, rz: number,
  sides: number,
  r: number, g: number, b: number,
  tileId: number,
  uv: UVBounds = UV_CORE,
  rimDrop: number = 0.0,
  includeUnderside: boolean = false,
  underR: number = r * 0.72,
  underG: number = g * 0.72,
  underB: number = b * 0.72
): void {
  const [u0, v0, u1, v1] = uv;
  const uCen = (u0 + u1) * 0.5;
  const vCen = (v0 + v1) * 0.5;
  const uRad = (u1 - u0) * 0.42;
  const vRad = (v0 - v1) * 0.42;

  const step = (Math.PI * 2) / sides;
  const topY = baseY + ry;
  const rimY = baseY + ry * 0.35;
  const baseRingScale = 0.86;
  const crownRx = rx * 0.42;
  const crownRz = rz * 0.42;

  for (let i = 0; i < sides; i++) {
    const a0 = i * step;
    const a1 = (i + 1) * step;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);
    const midA = (a0 + a1) * 0.5;
    const cm = Math.cos(midA);
    const sm = Math.sin(midA);
    const sideShade = 0.84 + 0.16 * (cm * 0.45 + 0.55) + (sm > 0 ? 0.05 : -0.05);

    emitSingleQuad(
      consumer,
      cx + c0 * rx, rimY - rimDrop, cz + s0 * rz,
      cx + c0 * crownRx, topY, cz + s0 * crownRz,
      cx + c1 * crownRx, topY, cz + s1 * crownRz,
      cx + c1 * rx, rimY - rimDrop, cz + s1 * rz,
      cm * 0.65, 0.75, sm * 0.65,
      r * sideShade, g * sideShade, b * sideShade,
      tileId,
      uv
    );

    emitSingleQuad(
      consumer,
      cx + c0 * rx * baseRingScale, baseY, cz + s0 * rz * baseRingScale,
      cx + c0 * rx, rimY - rimDrop, cz + s0 * rz,
      cx + c1 * rx, rimY - rimDrop, cz + s1 * rz,
      cx + c1 * rx * baseRingScale, baseY, cz + s1 * rz * baseRingScale,
      cm * 0.9, 0.2, sm * 0.9,
      r * sideShade * 0.82, g * sideShade * 0.82, b * sideShade * 0.82,
      tileId,
      uv
    );

    consumer.addQuad(
      cx, topY, cz,
      cx + c1 * crownRx, topY, cz + s1 * crownRz,
      cx + c0 * crownRx, topY, cz + s0 * crownRz,
      cx, topY, cz,
      0, 1, 0,
      uCen, vCen,
      uCen + c1 * uRad * 0.5, vCen + s1 * vRad * 0.5,
      uCen + c0 * uRad * 0.5, vCen + s0 * vRad * 0.5,
      uCen, vCen,
      Math.min(1, r * 1.08), Math.min(1, g * 1.08), Math.min(1, b * 1.08),
      tileId
    );

    if (includeUnderside) {
      consumer.addQuad(
        cx, baseY + 0.004, cz,
        cx + c0 * rx * baseRingScale, baseY, cz + s0 * rz * baseRingScale,
        cx + c1 * rx * baseRingScale, baseY, cz + s1 * rz * baseRingScale,
        cx, baseY + 0.004, cz,
        0, -1, 0,
        uCen, vCen,
        uCen + c0 * uRad, vCen + s0 * vRad,
        uCen + c1 * uRad, vCen + s1 * vRad,
        uCen, vCen,
        underR, underG, underB,
        tileId
      );
    }
  }
}

// Five-faceted drooping bell cup for Lily of the Valley & Racemes
export function emitBellCup3D(
  consumer: QuadVertexConsumer,
  cx: number, topY: number, cz: number,
  radius: number, height: number,
  r: number, g: number, b: number,
  tileId: number
): void {
  const sides = 5;
  const step = (Math.PI * 2) / sides;
  const topR = radius * 0.30;
  const botY = topY - height;
  for (let i = 0; i < sides; i++) {
    const a0 = i * step;
    const a1 = (i + 1) * step;
    const midA = (a0 + a1) * 0.5;
    const shade = 0.88 + 0.12 * Math.cos(midA);
    emitDoubleSidedQuad(
      consumer,
      cx + Math.cos(a0) * radius, botY, cz + Math.sin(a0) * radius,
      cx + Math.cos(a0) * topR, topY, cz + Math.sin(a0) * topR,
      cx + Math.cos(a1) * topR, topY, cz + Math.sin(a1) * topR,
      cx + Math.cos(a1) * radius, botY, cz + Math.sin(a1) * radius,
      Math.cos(midA), 0.35, Math.sin(midA),
      r * shade, g * shade, b * shade,
      tileId,
      UV_PETAL
    );
  }
}

// Exported legacy-compatible leaf helper using thin contoured silhouette
export function emitSculptedLeaf3D(
  consumer: QuadVertexConsumer,
  stemX: number, stemY: number, stemZ: number,
  angleRad: number,
  length: number, width: number, droopY: number,
  r: number, g: number, b: number,
  tileId: number = TILE_PROCEDURAL_3D_FLORA
): void {
  emitSlenderArchedLeaf3D(
    consumer,
    stemX, stemY, stemZ,
    angleRad,
    length, width,
    length * 0.18, droopY,
    r, g, b,
    tileId
  );
}

// Solid green botanical calyx cup / receptacle under flower head
export function emitCalyxCup3D(
  consumer: QuadVertexConsumer,
  cx: number, cy: number, cz: number,
  radius: number, height: number,
  r: number = 0.20, g: number = 0.50, b: number = 0.14,
  tileId: number = TILE_PROCEDURAL_3D_FLORA
): void {
  const petals = 5;
  const step = (Math.PI * 2) / petals;
  const [u0, v0, u1, v1] = UV_STEM;
  const uMid = (u0 + u1) * 0.5;
  for (let i = 0; i < petals; i++) {
    const a0 = i * step;
    const a1 = (i + 1) * step;
    const midA = (a0 + a1) * 0.5;

    const x0 = cx + Math.cos(a0) * (radius * 0.36);
    const z0 = cz + Math.sin(a0) * (radius * 0.36);
    const x1 = cx + Math.cos(a1) * (radius * 0.36);
    const z1 = cz + Math.sin(a1) * (radius * 0.36);

    const tipX = cx + Math.cos(midA) * radius;
    const tipY = cy + height;
    const tipZ = cz + Math.sin(midA) * radius;

    const [unx, uny, unz] = normalizeVec3(Math.cos(midA), 0.45, Math.sin(midA));
    consumer.addQuad(
      x0, cy, z0,
      tipX, tipY, tipZ,
      tipX, tipY, tipZ,
      x1, cy, z1,
      unx, uny, unz,
      u0, v1, uMid, v0, uMid, v0, u1, v1,
      r * 0.94, g * 0.94, b * 0.94,
      tileId
    );
    consumer.addQuad(
      x1, cy, z1,
      tipX, tipY, tipZ,
      tipX, tipY, tipZ,
      x0, cy, z0,
      -unx, -uny, -unz,
      u1, v1, uMid, v0, uMid, v0, u0, v1,
      r * 0.84, g * 0.84, b * 0.84,
      tileId
    );
  }
}

export function emitRealFlowerStemAndLeaves(
  consumer: QuadVertexConsumer,
  rootX: number, baseY: number, rootZ: number,
  stemHeight: number, leanAngle: number, leanMag: number,
  rBot: number, rTop: number,
  leafCount: number, leafLen: number, leafW: number,
  hRot: number,
  stemR: number, stemG: number, stemB: number,
  s: number, tileId: number,
  basalLeaves: boolean = false
): {
  midX: number; midY: number; midZ: number;
  headX: number; headY: number; headZ: number;
} {
  const midX = rootX + Math.cos(leanAngle) * leanMag * 0.48;
  const midY = baseY + stemHeight * 0.50;
  const midZ = rootZ + Math.sin(leanAngle) * leanMag * 0.48;

  const headX = rootX + Math.cos(leanAngle) * leanMag;
  const headY = baseY + stemHeight * 0.94;
  const headZ = rootZ + Math.sin(leanAngle) * leanMag;

  const rMid = (rBot + rTop) * 0.52;

  emitTiltedPolygonalStalk3D(
    consumer, rootX, baseY, rootZ, midX, midY, midZ,
    rBot, rMid, 5, stemR * 0.88, stemG * 0.88, stemB * 0.88, tileId
  );
  emitTiltedPolygonalStalk3D(
    consumer, midX, midY, midZ, headX, headY, headZ,
    rMid, rTop, 5, stemR, stemG, stemB, tileId
  );

  for (let i = 0; i < leafCount; i++) {
    const frac = basalLeaves ? 0.03 + i * 0.015 : (i === 0 ? 0.16 : 0.30 + i * 0.13);
    const pt = sampleTwoSegStem(rootX, baseY, rootZ, midX, midY, midZ, headX, headY, headZ, frac);
    const ang = basalLeaves
      ? hRot + (i * Math.PI * 2) / Math.max(1, leafCount) + 0.2
      : hRot + i * 2.35 + 0.4;
    const curLen = leafLen * (basalLeaves ? (0.90 + (i % 2) * 0.16) : (1.0 - i * 0.12));
    const lift = basalLeaves ? curLen * 0.16 : curLen * 0.28;
    const droop = basalLeaves ? curLen * 0.15 : curLen * 0.22 + 0.012 * s;
    emitSlenderArchedLeaf3D(
      consumer,
      pt.x, pt.y, pt.z,
      ang, curLen, leafW, lift, droop,
      stemR * 0.96, Math.min(1, stemG * 1.08), stemB * 0.92,
      tileId
    );
  }

  return { midX, midY, midZ, headX, headY, headZ };
}
