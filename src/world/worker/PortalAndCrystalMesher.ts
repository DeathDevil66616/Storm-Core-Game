import { MIN_WORLD_Y } from '../procedural';
import {
  ID_ABYSSAL_CRYSTAL,
  ID_EXPLOSIVE_HELLSTONE,
  ID_FIRE,
  ID_HELLSTONE,
  IS_PORTAL_BLOCK,
  IS_WATER,
  crystalCounters,
  ensureCrystalCapacity,
  ensurePortalCapacity,
  getAbyssalCrystalColor,
  portalCounters,
  workerBufs,
} from './WorkerConstantsAndBuffers';

export function extractPortalMesh(
  portalVoxelCoords: number[],
  lod: number,
  gridYOffset: number,
  getBlock: (lx: number, ly: number, lz: number) => number
): void {
  if (portalVoxelCoords.length === 0) return;

  let ppIdx = portalCounters.ppIdx;
  let pnIdx = portalCounters.pnIdx;
  let puvIdx = portalCounters.puvIdx;
  let piIdx = portalCounters.piIdx;
  let portalIndexOffset = portalCounters.portalIndexOffset;
  let portalQuadCount = portalCounters.portalQuadCount;

  const emitPortalQuad = (
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    nx: number, ny: number, nz: number,
    cardinalMask: number,
    cornerMask: number
  ) => {
    ensurePortalCapacity(portalQuadCount + 1);
    const { portalPosBuf, portalNormBuf, portalUvBuf, portalIdxBuf } = workerBufs;
    portalPosBuf[ppIdx++] = ax; portalPosBuf[ppIdx++] = ay; portalPosBuf[ppIdx++] = az;
    portalPosBuf[ppIdx++] = bx; portalPosBuf[ppIdx++] = by; portalPosBuf[ppIdx++] = bz;
    portalPosBuf[ppIdx++] = cx; portalPosBuf[ppIdx++] = cy; portalPosBuf[ppIdx++] = cz;
    portalPosBuf[ppIdx++] = dx; portalPosBuf[ppIdx++] = dy; portalPosBuf[ppIdx++] = dz;

    for (let k = 0; k < 4; k++) {
      portalNormBuf[pnIdx++] = nx;
      portalNormBuf[pnIdx++] = ny;
      portalNormBuf[pnIdx++] = nz;
      portalUvBuf[puvIdx++] = cardinalMask;
      portalUvBuf[puvIdx++] = cornerMask;
    }

    portalIdxBuf[piIdx++] = portalIndexOffset;
    portalIdxBuf[piIdx++] = portalIndexOffset + 1;
    portalIdxBuf[piIdx++] = portalIndexOffset + 2;
    portalIdxBuf[piIdx++] = portalIndexOffset;
    portalIdxBuf[piIdx++] = portalIndexOffset + 2;
    portalIdxBuf[piIdx++] = portalIndexOffset + 3;

    portalIndexOffset += 4;
    portalQuadCount++;
  };

  const isPortalFaceExposed = (nb: number) =>
    nb === 0 || nb === ID_FIRE || IS_WATER[nb] === 1;

  for (let i = 0; i < portalVoxelCoords.length; i += 3) {
    const lx = portalVoxelCoords[i];
    const ly = portalVoxelCoords[i + 1];
    const lz = portalVoxelCoords[i + 2];
    const selfId = getBlock(lx, ly, lz);
    if (!IS_PORTAL_BLOCK[selfId]) continue;

    const nbUp = getBlock(lx, ly + 1, lz);
    const nbDown = getBlock(lx, ly - 1, lz);
    const nbPosX = getBlock(lx + 1, ly, lz);
    const nbNegX = getBlock(lx - 1, ly, lz);
    const nbPosZ = getBlock(lx, ly, lz + 1);
    const nbNegZ = getBlock(lx, ly, lz - 1);

    const hasXFrameOrPortal =
      IS_PORTAL_BLOCK[nbPosX] === 1 ||
      IS_PORTAL_BLOCK[nbNegX] === 1 ||
      nbPosX === ID_HELLSTONE ||
      nbNegX === ID_HELLSTONE ||
      nbPosX === ID_EXPLOSIVE_HELLSTONE ||
      nbNegX === ID_EXPLOSIVE_HELLSTONE;
    const hasZFrameOrPortal =
      IS_PORTAL_BLOCK[nbPosZ] === 1 ||
      IS_PORTAL_BLOCK[nbNegZ] === 1 ||
      nbPosZ === ID_HELLSTONE ||
      nbNegZ === ID_HELLSTONE ||
      nbPosZ === ID_EXPLOSIVE_HELLSTONE ||
      nbNegZ === ID_EXPLOSIVE_HELLSTONE;

    const isVerticalXY =
      (hasXFrameOrPortal && !hasZFrameOrPortal) ||
      (isPortalFaceExposed(nbPosZ) &&
        isPortalFaceExposed(nbNegZ) &&
        (!isPortalFaceExposed(nbPosX) || !isPortalFaceExposed(nbNegX)));
    const isVerticalZY =
      !isVerticalXY &&
      ((hasZFrameOrPortal && !hasXFrameOrPortal) ||
        (isPortalFaceExposed(nbPosX) &&
          isPortalFaceExposed(nbNegX) &&
          (!isPortalFaceExposed(nbPosZ) || !isPortalFaceExposed(nbNegZ))));

    const x0 = lx * lod + (isVerticalZY ? 0.46 * lod : 0);
    const x1 = lx * lod + (isVerticalZY ? 0.54 * lod : lod);
    const y0 = ly * lod + gridYOffset;
    const y1 = y0 + lod;
    const z0 = lz * lod + (isVerticalXY ? 0.46 * lod : 0);
    const z1 = lz * lod + (isVerticalXY ? 0.54 * lod : lod);

    const xyNegU = IS_PORTAL_BLOCK[nbNegX] ? 0 : 1;
    const xyPosU = IS_PORTAL_BLOCK[nbPosX] ? 0 : 1;
    const vNegY = IS_PORTAL_BLOCK[nbDown] ? 0 : 1;
    const vPosY = IS_PORTAL_BLOCK[nbUp] ? 0 : 1;
    const xyCardinalMask = xyNegU | (xyPosU << 1) | (vNegY << 2) | (vPosY << 3);
    const xyC00 = !xyNegU && !vNegY && !IS_PORTAL_BLOCK[getBlock(lx - 1, ly - 1, lz)] ? 1 : 0;
    const xyC10 = !xyPosU && !vNegY && !IS_PORTAL_BLOCK[getBlock(lx + 1, ly - 1, lz)] ? 1 : 0;
    const xyC01 = !xyNegU && !vPosY && !IS_PORTAL_BLOCK[getBlock(lx - 1, ly + 1, lz)] ? 1 : 0;
    const xyC11 = !xyPosU && !vPosY && !IS_PORTAL_BLOCK[getBlock(lx + 1, ly + 1, lz)] ? 1 : 0;
    const xyCornerMask = xyC00 | (xyC10 << 1) | (xyC01 << 2) | (xyC11 << 3);

    const zyNegU = IS_PORTAL_BLOCK[nbNegZ] ? 0 : 1;
    const zyPosU = IS_PORTAL_BLOCK[nbPosZ] ? 0 : 1;
    const zyCardinalMask = zyNegU | (zyPosU << 1) | (vNegY << 2) | (vPosY << 3);
    const zyC00 = !zyNegU && !vNegY && !IS_PORTAL_BLOCK[getBlock(lx, ly - 1, lz - 1)] ? 1 : 0;
    const zyC10 = !zyPosU && !vNegY && !IS_PORTAL_BLOCK[getBlock(lx, ly - 1, lz + 1)] ? 1 : 0;
    const zyC01 = !zyNegU && !vPosY && !IS_PORTAL_BLOCK[getBlock(lx, ly + 1, lz - 1)] ? 1 : 0;
    const zyC11 = !zyPosU && !vPosY && !IS_PORTAL_BLOCK[getBlock(lx, ly + 1, lz + 1)] ? 1 : 0;
    const zyCornerMask = zyC00 | (zyC10 << 1) | (zyC01 << 2) | (zyC11 << 3);

    const xzCardinalMask = xyNegU | (xyPosU << 1) | (zyNegU << 2) | (zyPosU << 3);

    if (isPortalFaceExposed(nbUp) && !isVerticalXY && !isVerticalZY) {
      emitPortalQuad(x0, y1, z0, x0, y1, z1, x1, y1, z1, x1, y1, z0, 0, 1, 0, xzCardinalMask, 0);
    }
    if (isPortalFaceExposed(nbDown) && !isVerticalXY && !isVerticalZY) {
      emitPortalQuad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, 0, -1, 0, xzCardinalMask, 0);
    }
    if (isPortalFaceExposed(nbPosX) && !isVerticalXY) {
      emitPortalQuad(x1, y0, z0, x1, y1, z0, x1, y1, z1, x1, y0, z1, 1, 0, 0, zyCardinalMask, zyCornerMask);
    }
    if (isPortalFaceExposed(nbNegX) && !isVerticalXY) {
      emitPortalQuad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, -1, 0, 0, zyCardinalMask, zyCornerMask);
    }
    if (isPortalFaceExposed(nbPosZ) && !isVerticalZY) {
      emitPortalQuad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, 0, 0, 1, xyCardinalMask, xyCornerMask);
    }
    if (isPortalFaceExposed(nbNegZ) && !isVerticalZY) {
      emitPortalQuad(x0, y0, z0, x0, y1, z0, x1, y1, z0, x1, y0, z0, 0, 0, -1, xyCardinalMask, xyCornerMask);
    }
  }

  portalCounters.ppIdx = ppIdx;
  portalCounters.pnIdx = pnIdx;
  portalCounters.puvIdx = puvIdx;
  portalCounters.piIdx = piIdx;
  portalCounters.portalIndexOffset = portalIndexOffset;
  portalCounters.portalQuadCount = portalQuadCount;
}

export function extractCrystalMesh(
  crystalVoxelCoords: number[],
  lod: number,
  startX: number,
  startZ: number,
  gridYOffset: number,
  getBlock: (lx: number, ly: number, lz: number) => number
): void {
  if (crystalVoxelCoords.length === 0) return;

  let cpIdx = crystalCounters.cpIdx;
  let cnIdx = crystalCounters.cnIdx;
  let ccIdx = crystalCounters.ccIdx;
  let ciIdx = crystalCounters.ciIdx;
  let crystalIndexOffset = crystalCounters.crystalIndexOffset;
  let crystalQuadCount = crystalCounters.crystalQuadCount;

  const visitedCrystal = new Set<number>();

  const emitCrystalQuad = (
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    nx: number, ny: number, nz: number,
    baseR: number, baseG: number, baseB: number
  ) => {
    ensureCrystalCapacity(crystalQuadCount + 1);
    const { crystalPosBuf, crystalNormBuf, crystalColBuf, crystalIdxBuf } = workerBufs;
    crystalPosBuf[cpIdx++] = ax; crystalPosBuf[cpIdx++] = ay; crystalPosBuf[cpIdx++] = az;
    crystalPosBuf[cpIdx++] = bx; crystalPosBuf[cpIdx++] = by; crystalPosBuf[cpIdx++] = bz;
    crystalPosBuf[cpIdx++] = cx; crystalPosBuf[cpIdx++] = cy; crystalPosBuf[cpIdx++] = cz;
    crystalPosBuf[cpIdx++] = dx; crystalPosBuf[cpIdx++] = dy; crystalPosBuf[cpIdx++] = dz;

    const faceShade = ny > 0 ? 1.07 : ny < 0 ? 0.87 : nx !== 0 ? 0.95 : 1.00;
    const emitCrystalVert = (vx: number, vy: number, vz: number) => {
      crystalNormBuf[cnIdx++] = nx;
      crystalNormBuf[cnIdx++] = ny;
      crystalNormBuf[cnIdx++] = nz;
      const wxV = startX + vx;
      const wyV = MIN_WORLD_Y + vy;
      const wzV = startZ + vz;
      const grad3D = 0.5 + 0.5 * Math.sin(wyV * 0.16 + (wxV + wzV) * 0.07);
      const shadeMult = (0.86 + grad3D * 0.26) * faceShade;
      const pastelLift = grad3D * 0.12;
      crystalColBuf[ccIdx++] = Math.min(1.35, baseR * shadeMult + pastelLift);
      crystalColBuf[ccIdx++] = Math.min(1.35, baseG * shadeMult + pastelLift);
      crystalColBuf[ccIdx++] = Math.min(1.35, baseB * shadeMult + pastelLift);
    };
    emitCrystalVert(ax, ay, az);
    emitCrystalVert(bx, by, bz);
    emitCrystalVert(cx, cy, cz);
    emitCrystalVert(dx, dy, dz);

    crystalIdxBuf[ciIdx++] = crystalIndexOffset;
    crystalIdxBuf[ciIdx++] = crystalIndexOffset + 1;
    crystalIdxBuf[ciIdx++] = crystalIndexOffset + 2;
    crystalIdxBuf[ciIdx++] = crystalIndexOffset;
    crystalIdxBuf[ciIdx++] = crystalIndexOffset + 2;
    crystalIdxBuf[ciIdx++] = crystalIndexOffset + 3;

    crystalIndexOffset += 4;
    crystalQuadCount++;
  };

  for (let i = 0; i < crystalVoxelCoords.length; i += 3) {
    const lx = crystalVoxelCoords[i];
    const ly = crystalVoxelCoords[i + 1];
    const lz = crystalVoxelCoords[i + 2];
    const vKey = lx + (ly << 7) + (lz << 18);
    if (visitedCrystal.has(vKey)) continue;
    visitedCrystal.add(vKey);

    if (getBlock(lx, ly, lz) !== ID_ABYSSAL_CRYSTAL) continue;

    const [baseR, baseG, baseB] = getAbyssalCrystalColor(startX + lx * lod, startZ + lz * lod);
    const x0 = lx * lod;
    const x1 = x0 + lod;
    const y0 = ly * lod + gridYOffset;
    const y1 = y0 + lod;
    const z0 = lz * lod;
    const z1 = z0 + lod;

    if (getBlock(lx, ly + 1, lz) !== ID_ABYSSAL_CRYSTAL) {
      emitCrystalQuad(x0, y1, z0, x0, y1, z1, x1, y1, z1, x1, y1, z0, 0, 1, 0, baseR, baseG, baseB);
    }
    if (getBlock(lx, ly - 1, lz) !== ID_ABYSSAL_CRYSTAL) {
      emitCrystalQuad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, 0, -1, 0, baseR, baseG, baseB);
    }
    if (getBlock(lx + 1, ly, lz) !== ID_ABYSSAL_CRYSTAL) {
      emitCrystalQuad(x1, y0, z0, x1, y1, z0, x1, y1, z1, x1, y0, z1, 1, 0, 0, baseR, baseG, baseB);
    }
    if (getBlock(lx - 1, ly, lz) !== ID_ABYSSAL_CRYSTAL) {
      emitCrystalQuad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, -1, 0, 0, baseR, baseG, baseB);
    }
    if (getBlock(lx, ly, lz + 1) !== ID_ABYSSAL_CRYSTAL) {
      emitCrystalQuad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, 0, 0, 1, baseR, baseG, baseB);
    }
    if (getBlock(lx, ly, lz - 1) !== ID_ABYSSAL_CRYSTAL) {
      emitCrystalQuad(x0, y0, z0, x0, y1, z0, x1, y1, z0, x1, y0, z0, 0, 0, -1, baseR, baseG, baseB);
    }
  }

  crystalCounters.cpIdx = cpIdx;
  crystalCounters.cnIdx = cnIdx;
  crystalCounters.ccIdx = ccIdx;
  crystalCounters.ciIdx = ciIdx;
  crystalCounters.crystalIndexOffset = crystalIndexOffset;
  crystalCounters.crystalQuadCount = crystalQuadCount;
}
