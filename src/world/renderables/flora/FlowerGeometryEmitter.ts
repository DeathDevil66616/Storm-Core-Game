/**
 * Modular 3D botanical flower emitter (clover, sunflower, rose bush, peony, lilac,
 * wildflowers, lavender, bluets, lily of the valley, poppy, dandelion, tulips, orchid,
 * allium, daisy, cornflower, prairie flower, eyeblossom, pitcher plant, bromeliad, etc.).
 */
import { QuadVertexConsumer, GeometryEmissionContext } from '../GeometryStrategies';
import {
  TILE_PROCEDURAL_3D_FLORA,
  UV_PETAL,
  UV_LEAF,
  UV_CORE,
  Procedural3DGeometryConfig,
  getFloraSubSlotLocalPosition,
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
  emitBellCup3D,
  emitCalyxCup3D,
  emitRealFlowerStemAndLeaves,
} from './FloraPrimitives';

export function emit3DFlowerGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  config: Procedural3DGeometryConfig = {}
): void {
  const { wx, wy, wz, s } = extractCoords(ctx);
  const tileId = TILE_PROCEDURAL_3D_FLORA;
  const species = (config.flowerSpecies || config.species || 'poppy').toLowerCase();
  const subSlot = config.subSlotIndex !== undefined ? config.subSlotIndex : -1;
  const salt = subSlot >= 0 ? subSlot * 31 : 0;

  const hRot = spatialHash(wx, wz, 11 + salt) * Math.PI * 2;
  const hVar = spatialHash(wx, wz, 23 + salt);
  const leanAngle = spatialHash(wx, wz, 37 + salt) * Math.PI * 2;

  const { ox, oz } = getFloraSubSlotLocalPosition(wx, wz, subSlot, s);
  const rootX = wx + ox;
  const rootZ = wz + oz;
  const baseY = wy;

  const slotScale = subSlot >= 0 ? 0.82 : 1.0;
  const heightVar = 0.90 + hVar * 0.20;
  const cfgHeight = config.height && config.height < 0.60 ? config.height : 0.34;
  const stemHeight = cfgHeight * s * heightVar * slotScale;

  const rBot = 0.0125 * s * slotScale;
  const rTop = 0.0082 * s * slotScale;

  const stemR = 0.20;
  const stemG = 0.56;
  const stemB = 0.15;

  // --- A. CLOVER ---
  if (species.includes('clover')) {
    const leafCount = 4;
    for (let i = 0; i < leafCount; i++) {
      const a = hRot + (i * Math.PI * 2) / leafCount + (i % 2) * 0.25;
      const petH = (0.065 + (i % 2) * 0.030) * s * slotScale;
      const petX = rootX + Math.cos(a) * 0.055 * s * slotScale;
      const petZ = rootZ + Math.sin(a) * 0.055 * s * slotScale;
      const petY = baseY + petH;
      emitTiltedPolygonalStalk3D(
        consumer, rootX, baseY, rootZ, petX, petY, petZ,
        0.006 * s, 0.0045 * s, 4, 0.22, 0.58, 0.16, tileId
      );
      const leaflets = i === 1 && hVar > 0.72 ? 4 : 3;
      const lStep = (Math.PI * 2) / leaflets;
      for (let l = 0; l < leaflets; l++) {
        const la = a + l * lStep;
        emitCurvedPetal3D(
          consumer, petX, petY, petZ,
          Math.cos(la), Math.sin(la),
          0.056 * s * slotScale, 0.044 * s * slotScale,
          0.008 * s, 0.003 * s,
          0.26, 0.72, 0.22, tileId, UV_LEAF
        );
      }
    }
    const bX = rootX + Math.cos(hRot + 0.9) * 0.045 * s * slotScale;
    const bZ = rootZ + Math.sin(hRot + 0.9) * 0.045 * s * slotScale;
    const bY = baseY + 0.14 * s * slotScale;
    emitTiltedPolygonalStalk3D(
      consumer, rootX, baseY, rootZ, bX, bY, bZ,
      0.0065 * s, 0.005 * s, 4, stemR, stemG, stemB, tileId
    );
    emitSculptedDome3D(
      consumer, bX, bY - 0.004 * s, bZ,
      0.026 * s * slotScale, 0.028 * s * slotScale, 0.026 * s * slotScale,
      6, 0.98, 0.97, 0.92, tileId, UV_CORE
    );
    return;
  }

  // --- B. SUNFLOWER ---
  if (species.includes('sunflower')) {
    const sunH = (config.height && config.height > 0.65 ? config.height : 0.94) * s * heightVar;
    const { headX, headY, headZ } = emitRealFlowerStemAndLeaves(
      consumer, rootX, baseY, rootZ,
      sunH, leanAngle, 0.045 * s,
      0.020 * s, 0.014 * s,
      3, 0.24 * s, 0.105 * s,
      hRot, 0.22, 0.52, 0.15, s, tileId, false
    );
    const faceA = hRot;
    const fCos = Math.cos(faceA);
    const fSin = Math.sin(faceA);
    const tiltFwdX = fCos * 0.80;
    const tiltFwdY = 0.60;
    const tiltFwdZ = fSin * 0.80;
    const rightX = -fSin;
    const rightZ = fCos;
    const upX = -fCos * 0.60;
    const upY = 0.80;
    const upZ = -fSin * 0.60;

    const neckX = headX + tiltFwdX * 0.022 * s;
    const neckY = headY + tiltFwdY * 0.022 * s;
    const neckZ = headZ + tiltFwdZ * 0.022 * s;
    emitTiltedPolygonalStalk3D(
      consumer, headX, headY - 0.008 * s, headZ, neckX, neckY, neckZ,
      0.015 * s, 0.018 * s, 6, 0.22, 0.50, 0.14, tileId
    );

    const discR = 0.125 * s;
    const rayL = 0.145 * s;
    const [cu0, cv0, cu1, cv1] = UV_CORE;
    const uCen = (cu0 + cu1) * 0.5;
    const vCen = (cv0 + cv1) * 0.5;
    const uRad = (cu1 - cu0) * 0.44;
    const vRad = (cv0 - cv1) * 0.44;

    const dSides = 10;
    const dStep = (Math.PI * 2) / dSides;
    const backX = neckX - tiltFwdX * 0.026 * s;
    const backY = neckY - tiltFwdY * 0.026 * s;
    const backZ = neckZ - tiltFwdZ * 0.026 * s;
    const faceX = neckX + tiltFwdX * 0.018 * s;
    const faceY = neckY + tiltFwdY * 0.018 * s;
    const faceZ = neckZ + tiltFwdZ * 0.018 * s;

    for (let i = 0; i < dSides; i++) {
      const a0 = i * dStep;
      const a1 = (i + 1) * dStep;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);

      const rx0 = neckX + (rightX * c0 + upX * s0) * discR;
      const ry0 = neckY + upY * s0 * discR;
      const rz0 = neckZ + (rightZ * c0 + upZ * s0) * discR;

      const rx1 = neckX + (rightX * c1 + upX * s1) * discR;
      const ry1 = neckY + upY * s1 * discR;
      const rz1 = neckZ + (rightZ * c1 + upZ * s1) * discR;

      consumer.addQuad(
        backX, backY, backZ,
        rx1, ry1, rz1,
        rx0, ry0, rz0,
        backX, backY, backZ,
        -tiltFwdX, -tiltFwdY, -tiltFwdZ,
        uCen, vCen, uCen + c1 * uRad, vCen + s1 * vRad, uCen + c0 * uRad, vCen + s0 * vRad, uCen, vCen,
        0.21, 0.48, 0.14, tileId
      );

      consumer.addQuad(
        faceX, faceY, faceZ,
        rx0, ry0, rz0,
        rx1, ry1, rz1,
        faceX, faceY, faceZ,
        tiltFwdX, tiltFwdY, tiltFwdZ,
        uCen, vCen, uCen + c0 * uRad, vCen + s0 * vRad, uCen + c1 * uRad, vCen + s1 * vRad, uCen, vCen,
        0.26, 0.15, 0.05, tileId
      );
    }

    const rays = 16;
    for (let i = 0; i < rays; i++) {
      const a = (i * Math.PI * 2) / rays;
      const cA = Math.cos(a);
      const sA = Math.sin(a);
      const radX = rightX * cA + upX * sA;
      const radY = upY * sA;
      const radZ = rightZ * cA + upZ * sA;
      const tanX = rightX * (-sA) + upX * cA;
      const tanY = upY * cA;
      const tanZ = rightZ * (-sA) + upZ * cA;

      const isInner = i % 2 === 1;
      const curL = rayL * (isInner ? 0.90 : 1.0);
      const wBase = 0.022 * s;
      const wTip = 0.010 * s;
      const fwdPush = isInner ? 0.026 * s : 0.004 * s;
      const ix = neckX + radX * (discR * 0.84) + tiltFwdX * (isInner ? 0.008 * s : 0.0);
      const iy = neckY + radY * (discR * 0.84) + tiltFwdY * (isInner ? 0.008 * s : 0.0);
      const iz = neckZ + radZ * (discR * 0.84) + tiltFwdZ * (isInner ? 0.008 * s : 0.0);
      const ox2 = neckX + radX * (discR * 0.88 + curL) + tiltFwdX * fwdPush;
      const oy2 = neckY + radY * (discR * 0.88 + curL) + tiltFwdY * fwdPush;
      const oz2 = neckZ + radZ * (discR * 0.88 + curL) + tiltFwdZ * fwdPush;
      emitDoubleSidedQuad(
        consumer,
        ix - tanX * wBase, iy - tanY * wBase, iz - tanZ * wBase,
        ox2 - tanX * wTip, oy2 - tanY * wTip, oz2 - tanZ * wTip,
        ox2 + tanX * wTip, oy2 + tanY * wTip, oz2 + tanZ * wTip,
        ix + tanX * wBase, iy + tanY * wBase, iz + tanZ * wBase,
        tiltFwdX, tiltFwdY, tiltFwdZ,
        isInner ? 1.0 : 0.96, isInner ? 0.84 : 0.76, 0.07, tileId, UV_PETAL
      );
    }
    return;
  }

  // --- C1. ROSE BUSH & PEONY ---
  if (species.includes('rose_bush') || species.includes('peony')) {
    const isPeony = species.includes('peony');
    const bushH = (isPeony ? 0.56 : 0.64) * s * heightVar;
    const stems = 3;
    for (let i = 0; i < stems; i++) {
      const a = hRot + (i * Math.PI * 2) / stems + 0.25;
      const spread = (0.14 + (i % 2) * 0.05) * s;
      const sx = rootX + Math.cos(a) * spread;
      const sz = rootZ + Math.sin(a) * spread;
      const sy = baseY + bushH * (0.78 + ((i * 29) % 10) * 0.025);
      const mx = rootX + Math.cos(a) * spread * 0.42;
      const my = baseY + (sy - baseY) * 0.50;
      const mz = rootZ + Math.sin(a) * spread * 0.42;

      emitTiltedPolygonalStalk3D(consumer, rootX, baseY, rootZ, mx, my, mz, 0.011 * s, 0.008 * s, 4, 0.20, 0.46, 0.14, tileId);
      emitTiltedPolygonalStalk3D(consumer, mx, my, mz, sx, sy, sz, 0.008 * s, 0.006 * s, 4, 0.22, 0.52, 0.15, tileId);

      const lp = sampleTwoSegStem(rootX, baseY, rootZ, mx, my, mz, sx, sy, sz, 0.45);
      emitSlenderArchedLeaf3D(consumer, lp.x, lp.y, lp.z, a + 0.85, 0.13 * s, 0.046 * s, 0.03 * s, 0.02 * s, 0.20, 0.56, 0.15, tileId);
      emitSlenderArchedLeaf3D(consumer, lp.x, lp.y, lp.z, a - 0.85, 0.12 * s, 0.044 * s, 0.03 * s, 0.02 * s, 0.18, 0.50, 0.14, tileId);

      emitCalyxCup3D(consumer, sx, sy - 0.006 * s, sz, 0.038 * s, 0.024 * s, 0.18, 0.48, 0.14, tileId);

      const pR = isPeony ? 0.98 : 0.90;
      const pG = isPeony ? 0.54 : 0.10;
      const pB = isPeony ? 0.74 : 0.18;

      for (let p = 0; p < 5; p++) {
        const pa = a + (p * Math.PI * 2) / 5;
        emitCurvedPetal3D(
          consumer, sx, sy, sz, Math.cos(pa), Math.sin(pa),
          0.088 * s, 0.066 * s, 0.036 * s, 0.048 * s,
          pR, pG, pB, tileId
        );
      }
      for (let p = 0; p < 4; p++) {
        const pa = a + (p * Math.PI) / 2 + 0.35;
        emitCurvedPetal3D(
          consumer, sx, sy + 0.010 * s, sz, Math.cos(pa), Math.sin(pa),
          0.056 * s, 0.048 * s, 0.036 * s, 0.058 * s,
          Math.min(1, pR * 1.06), Math.min(1, pG * 1.15), Math.min(1, pB * 1.10), tileId
        );
      }
      emitSculptedDome3D(
        consumer, sx, sy + 0.016 * s, sz,
        0.020 * s, 0.024 * s, 0.020 * s, 5,
        isPeony ? 0.99 : 0.76, isPeony ? 0.80 : 0.08, isPeony ? 0.24 : 0.16, tileId, UV_CORE
      );
    }
    return;
  }

  // --- C2. LILAC ---
  if (species.includes('lilac')) {
    const lilacH = 0.70 * s * heightVar;
    for (let i = 0; i < 3; i++) {
      const a = hRot + (i * Math.PI * 2) / 3;
      const sx = rootX + Math.cos(a) * 0.11 * s;
      const sz = rootZ + Math.sin(a) * 0.11 * s;
      const sy = baseY + lilacH * (0.76 + (i % 2) * 0.16);
      const mx = rootX + Math.cos(a) * 0.05 * s;
      const my = baseY + (sy - baseY) * 0.45;
      const mz = rootZ + Math.sin(a) * 0.05 * s;

      emitTiltedPolygonalStalk3D(consumer, rootX, baseY, rootZ, mx, my, mz, 0.011 * s, 0.008 * s, 4, 0.28, 0.42, 0.18, tileId);
      emitTiltedPolygonalStalk3D(consumer, mx, my, mz, sx, sy, sz, 0.008 * s, 0.005 * s, 4, 0.24, 0.48, 0.16, tileId);

      const lp = sampleTwoSegStem(rootX, baseY, rootZ, mx, my, mz, sx, sy, sz, 0.42);
      emitSlenderArchedLeaf3D(consumer, lp.x, lp.y, lp.z, a + 1.1, 0.14 * s, 0.058 * s, 0.03 * s, 0.025 * s, 0.20, 0.54, 0.16, tileId);
      emitSlenderArchedLeaf3D(consumer, lp.x, lp.y, lp.z, a - 1.1, 0.14 * s, 0.058 * s, 0.03 * s, 0.025 * s, 0.20, 0.54, 0.16, tileId);

      for (let t = 0; t < 6; t++) {
        const tf = 0.58 + (t / 5) * 0.40;
        const pPos = sampleTwoSegStem(rootX, baseY, rootZ, mx, my, mz, sx, sy, sz, tf);
        const coneR = (1.0 - (t / 5) * 0.65) * 0.048 * s;
        const fAng = a + t * 2.39996;
        const fx = pPos.x + Math.cos(fAng) * coneR;
        const fz = pPos.z + Math.sin(fAng) * coneR;
        emitSculptedDome3D(
          consumer, fx, pPos.y, fz,
          0.025 * s * (1.0 - t * 0.08), 0.024 * s, 0.025 * s * (1.0 - t * 0.08),
          4, 0.74 + t * 0.03, 0.44 + t * 0.03, 0.92, tileId, UV_CORE, 0.0, false
        );
      }
    }
    return;
  }

  // --- C3. PINK PETALS, WILDFLOWERS & MEADOW CLUSTERS ---
  if (
    species.includes('flower_patch') ||
    species.includes('flower_meadow') ||
    species.includes('pink_petals') ||
    species.includes('wildflowers')
  ) {
    const isPinkCarpet = species.includes('pink_petals');
    const isWildflowers = species.includes('wildflowers');
    const isDense = species.includes('dense');
    const stemCount = isPinkCarpet || isWildflowers ? 4 : 3;
    const baseH = (isPinkCarpet || isWildflowers ? 0.13 : 0.27) * s * slotScale;
    const spreadR = 0.16 * s * slotScale;

    for (let i = 0; i < stemCount; i++) {
      const a = hRot + (i * Math.PI * 2) / stemCount + (i % 2) * 0.35;
      const dist = spreadR * (0.52 + (i % 2) * 0.32);
      const sx = rootX + Math.cos(a) * dist;
      const sz = rootZ + Math.sin(a) * dist;
      const curH = baseH * (0.80 + ((i * 37) % 10) * 0.035);

      emitTiltedPolygonalStalk3D(
        consumer,
        rootX + Math.cos(a) * 0.015 * s, baseY, rootZ + Math.sin(a) * 0.015 * s,
        sx, baseY + curH, sz,
        0.0075 * s, 0.005 * s, 4,
        stemR, stemG, stemB, tileId
      );
      emitSlenderArchedLeaf3D(
        consumer,
        rootX + Math.cos(a) * (dist * 0.42), baseY + curH * 0.34, rootZ + Math.sin(a) * (dist * 0.42),
        a + 0.55, 0.085 * s * slotScale, 0.030 * s * slotScale,
        0.018 * s, 0.015 * s, 0.22, 0.60, 0.16, tileId
      );

      let pR = 0.98, pG = 0.54, pB = 0.76;
      if (isWildflowers) {
        pR = i % 2 === 0 ? 0.99 : 0.98;
        pG = i % 2 === 0 ? 0.84 : 0.96;
        pB = i % 2 === 0 ? 0.18 : 0.86;
      } else if (isDense) {
        pR = i % 2 === 0 ? 0.78 : 0.99;
        pG = i % 2 === 0 ? 0.26 : 0.76;
        pB = i % 2 === 0 ? 0.96 : 0.22;
      } else if (species.includes('flower_meadow')) {
        pR = i === 0 ? 0.98 : i === 1 ? 0.99 : 0.96;
        pG = i === 0 ? 0.35 : i === 1 ? 0.85 : 0.97;
        pB = i === 0 ? 0.52 : i === 1 ? 0.18 : 0.94;
      }

      const headY = baseY + curH;
      const pLen = 0.068 * s * slotScale;
      const pW = 0.044 * s * slotScale;
      for (let p = 0; p < 5; p++) {
        const pa = a + (p * Math.PI * 2) / 5;
        emitCurvedPetal3D(
          consumer, sx, headY, sz,
          Math.cos(pa), Math.sin(pa),
          pLen, pW, 0.018 * s, 0.026 * s,
          pR, pG, pB, tileId
        );
      }
      emitSculptedDome3D(
        consumer, sx, headY + 0.004 * s, sz,
        0.016 * s, 0.016 * s, 0.016 * s, 5,
        0.99, 0.84, 0.12, tileId, UV_CORE
      );
    }
    return;
  }

  // --- D. TALL SPIKE RACEMES ---
  if (
    species.includes('forest_flower') ||
    species.includes('heath') ||
    species.includes('lavender')
  ) {
    const spikeH = 0.42 * s * heightVar * slotScale;
    const isPinkHeath = species.includes('heath');
    const leanMag = (0.018 + hVar * 0.024) * s;
    const { midX, midY, midZ, headX, headY, headZ } = emitRealFlowerStemAndLeaves(
      consumer, rootX, baseY, rootZ,
      spikeH, leanAngle, leanMag,
      rBot * 0.95, rTop * 0.72,
      3, 0.13 * s * slotScale, 0.028 * s * slotScale,
      hRot, stemR, stemG, stemB, s, tileId, false
    );
    const pR = isPinkHeath ? 0.88 : 0.56;
    const pG = isPinkHeath ? 0.22 : 0.28;
    const pB = isPinkHeath ? 0.64 : 0.96;

    const tiers = 7;
    for (let t = 0; t < tiers; t++) {
      const frac = 0.48 + (t / (tiers - 1)) * 0.48;
      const pt = sampleTwoSegStem(rootX, baseY, rootZ, midX, midY, midZ, headX, headY, headZ, frac);
      const a = hRot + t * 2.39996;
      const floretScale = 1.0 - (t / tiers) * 0.32;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const fx = pt.x + cosA * 0.024 * s * floretScale * slotScale;
      const fz = pt.z + sinA * 0.024 * s * floretScale * slotScale;
      emitTiltedPolygonalStalk3D(
        consumer, pt.x, pt.y, pt.z, fx, pt.y + 0.008 * s, fz,
        0.0038 * s, 0.003 * s, 4, stemR, stemG, stemB, tileId
      );
      emitBellCup3D(
        consumer,
        fx, pt.y + 0.008 * s, fz,
        0.024 * s * floretScale * slotScale,
        0.034 * s * floretScale * slotScale,
        pR * (0.90 + (t / tiers) * 0.12),
        pG * (0.90 + (t / tiers) * 0.12),
        Math.min(1, pB * (0.92 + (t / tiers) * 0.10)),
        tileId
      );
    }
    emitSculptedDome3D(
      consumer, headX, headY, headZ,
      0.013 * s * slotScale, 0.026 * s * slotScale, 0.013 * s * slotScale,
      5, Math.min(1, pR * 1.15), Math.min(1, pG * 1.15), Math.min(1, pB * 1.05), tileId, UV_PETAL
    );
    return;
  }

  // --- E. FORKED ALPINE BLOSSOMS / AZURE BLUETS ---
  if (species.includes('bluet') || species.includes('azure') || species.includes('alpine_flower')) {
    const isAlpine = species.includes('alpine_flower');
    const tinyH = 0.22 * s * heightVar * slotScale;
    const pR = isAlpine ? 0.24 : 0.74;
    const pG = isAlpine ? 0.56 : 0.89;
    const pB = 1.0;

    for (let l = 0; l < 3; l++) {
      emitSlenderArchedLeaf3D(
        consumer, rootX, baseY + 0.01 * s, rootZ,
        hRot + l * 2.09, 0.075 * s * slotScale, 0.024 * s * slotScale,
        0.020 * s, 0.014 * s, stemR, stemG * 1.05, stemB, tileId
      );
    }

    const branches = [
      { ang: 0.0, dist: 0.052, hMul: 1.0 },
      { ang: 2.1, dist: 0.064, hMul: 0.84 },
      { ang: 4.3, dist: 0.056, hMul: 0.90 },
    ];
    for (const br of branches) {
      const a = hRot + br.ang;
      const tipX = rootX + Math.cos(a) * br.dist * s * slotScale;
      const tipY = baseY + tinyH * br.hMul;
      const tipZ = rootZ + Math.sin(a) * br.dist * s * slotScale;
      emitTiltedPolygonalStalk3D(
        consumer, rootX, baseY, rootZ, tipX, tipY, tipZ,
        0.0065 * s, 0.0045 * s, 4, stemR, stemG, stemB, tileId
      );
      for (let p = 0; p < 4; p++) {
        const pa = a + (p * Math.PI) / 2 + 0.35;
        emitCurvedPetal3D(
          consumer, tipX, tipY, tipZ,
          Math.cos(pa), Math.sin(pa),
          0.050 * s * slotScale, 0.032 * s * slotScale,
          0.012 * s, 0.010 * s,
          pR, pG, pB, tileId
        );
      }
      emitSculptedDome3D(
        consumer, tipX, tipY + 0.003 * s, tipZ,
        0.013 * s * slotScale, 0.014 * s * slotScale, 0.013 * s * slotScale,
        5, 1.0, 0.88, 0.14, tileId, UV_CORE
      );
    }
    return;
  }

  // --- F. LILY OF THE VALLEY ---
  if (species.includes('lily_of_the_valley') || species.includes('valley')) {
    const lilyH = 0.29 * s * heightVar * slotScale;
    const cosR = Math.cos(hRot);
    const sinR = Math.sin(hRot);

    emitSlenderArchedLeaf3D(
      consumer, rootX, baseY + 0.015 * s, rootZ,
      hRot + 2.35, 0.22 * s * slotScale, 0.072 * s * slotScale,
      0.11 * s * slotScale, 0.055 * s, 0.18, 0.56, 0.14, tileId
    );
    emitSlenderArchedLeaf3D(
      consumer, rootX, baseY + 0.015 * s, rootZ,
      hRot - 2.25, 0.19 * s * slotScale, 0.062 * s * slotScale,
      0.095 * s * slotScale, 0.048 * s, 0.16, 0.50, 0.13, tileId
    );

    const midX = rootX + cosR * 0.045 * s * slotScale;
    const midY = baseY + lilyH * 0.64;
    const midZ = rootZ + sinR * 0.045 * s * slotScale;
    const tipX = rootX + cosR * 0.145 * s * slotScale;
    const tipY = baseY + lilyH * 0.92;
    const tipZ = rootZ + sinR * 0.145 * s * slotScale;

    emitTiltedPolygonalStalk3D(
      consumer, rootX, baseY, rootZ, midX, midY, midZ,
      0.0085 * s, 0.0062 * s, 5, stemR, stemG, stemB, tileId
    );
    emitTiltedPolygonalStalk3D(
      consumer, midX, midY, midZ, tipX, tipY, tipZ,
      0.0062 * s, 0.0042 * s, 4, stemR, stemG, stemB, tileId
    );

    const bellFracs = [0.56, 0.70, 0.84, 0.98];
    const sideCos = -sinR;
    const sideSin = cosR;
    for (let i = 0; i < bellFracs.length; i++) {
      const pt = sampleTwoSegStem(rootX, baseY, rootZ, midX, midY, midZ, tipX, tipY, tipZ, bellFracs[i]);
      const sideSign = i % 2 === 0 ? 1 : 0.45;
      const pedX = pt.x + (cosR * 0.014 + sideCos * 0.022 * sideSign) * s * slotScale;
      const pedY = pt.y - 0.008 * s * slotScale;
      const pedZ = pt.z + (sinR * 0.014 + sideSin * 0.022 * sideSign) * s * slotScale;
      emitTiltedPolygonalStalk3D(
        consumer, pt.x, pt.y, pt.z, pedX, pedY, pedZ,
        0.0032 * s, 0.0028 * s, 4, stemR, stemG, stemB, tileId
      );
      emitBellCup3D(consumer, pedX, pedY, pedZ, 0.026 * s * slotScale, 0.034 * s * slotScale, 0.99, 0.99, 0.97, tileId);
    }
    return;
  }

  const targetHeight =
    species.includes('allium') ? 0.46 * s * heightVar * slotScale :
    species.includes('tulip') || species.includes('small_flower') || species.includes('desert_flower') || species.includes('tundra_flower') ? 0.34 * s * heightVar * slotScale :
    species.includes('dandelion') ? 0.25 * s * heightVar * slotScale :
    species.includes('orchid') ? 0.38 * s * heightVar * slotScale :
    species.includes('pitcher') ? 0.46 * s * heightVar * slotScale :
    species.includes('cactus_flower') ? 0.14 * s * heightVar * slotScale :
    species.includes('spore_blossom') ? 0.22 * s * heightVar * slotScale :
    species.includes('prairie_flower') || species.includes('cornflower') || species.includes('wildflower') || species.includes('tropical') || species.includes('torchflower') ? 0.36 * s * heightVar * slotScale :
    stemHeight;

  const isBasalRosette =
    species.includes('dandelion') ||
    species.includes('tulip') ||
    species.includes('allium') ||
    species.includes('orchid') ||
    species.includes('small_flower') ||
    species.includes('desert_flower') ||
    species.includes('tundra_flower');

  const isDarkStem = species.includes('wither') || species.includes('eyeblossom');
  const effectiveStemR = isDarkStem ? 0.16 : stemR;
  const effectiveStemG = isDarkStem ? (species.includes('wither') ? 0.14 : 0.28) : stemG;
  const effectiveStemB = isDarkStem ? 0.15 : stemB;

  const leanMag = (0.018 + hVar * 0.024) * s * slotScale;
  const { headX: cx, headY, headZ: cz } = emitRealFlowerStemAndLeaves(
    consumer,
    rootX, baseY, rootZ,
    targetHeight,
    leanAngle, leanMag,
    rBot, rTop,
    species.includes('dandelion') ? 5 : species.includes('cactus_flower') ? 0 : 2,
    species.includes('tulip') ? 0.20 * s * slotScale : species.includes('dandelion') ? 0.11 * s * slotScale : 0.14 * s * slotScale,
    species.includes('tulip') ? 0.052 * s * slotScale : 0.036 * s * slotScale,
    hRot, effectiveStemR, effectiveStemG, effectiveStemB, s, tileId,
    isBasalRosette
  );

  if (!species.includes('allium') && !species.includes('cactus_flower')) {
    const calyxH = species.includes('cornflower') ? 0.040 * s * slotScale : 0.028 * s * slotScale;
    emitCalyxCup3D(
      consumer, cx, headY - 0.008 * s, cz,
      0.044 * s * slotScale, calyxH,
      effectiveStemR * 0.88, effectiveStemG * 0.88, effectiveStemB * 0.88, tileId
    );
  }

  // --- G. POPPY ---
  if (species.includes('poppy')) {
    const pR = 0.94, pG = 0.10, pB = 0.14;
    const petalLen = 0.125 * s * slotScale;
    const petalW = 0.102 * s * slotScale;

    for (let i = 0; i < 4; i++) {
      const a = hRot + (i * Math.PI) / 2;
      const isInner = i % 2 === 1;
      emitCurvedPetal3D(
        consumer, cx, headY + (isInner ? 0.010 : 0.003) * s, cz,
        Math.cos(a), Math.sin(a),
        petalLen * (isInner ? 0.88 : 1.0),
        petalW * (isInner ? 0.88 : 1.0),
        (isInner ? 0.052 : 0.040) * s * slotScale,
        (isInner ? 0.082 : 0.058) * s * slotScale,
        pR, pG, pB, tileId
      );
    }
    emitSculptedDome3D(
      consumer, cx, headY + 0.008 * s, cz,
      0.030 * s * slotScale, 0.016 * s * slotScale, 0.030 * s * slotScale,
      6, 0.15, 0.08, 0.10, tileId, UV_CORE
    );
    emitSculptedDome3D(
      consumer, cx, headY + 0.022 * s, cz,
      0.016 * s * slotScale, 0.022 * s * slotScale, 0.016 * s * slotScale,
      5, 0.98, 0.84, 0.14, tileId, UV_CORE
    );
    return;
  }

  // --- H. DANDELION ---
  if (species.includes('dandelion')) {
    const isGolden = species.includes('golden');
    const pR = 1.0, pG = isGolden ? 0.78 : 0.86, pB = isGolden ? 0.05 : 0.10;
    const radOuter = 0.105 * s * slotScale;
    const radInner = 0.068 * s * slotScale;

    for (let i = 0; i < 14; i++) {
      const a = hRot + (i * Math.PI * 2) / 14;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      emitThinRayPetal3D(
        consumer,
        cx, headY + 0.005 * s, cz,
        cx + cosA * radOuter, headY + 0.026 * s, cz + sinA * radOuter,
        cosA, sinA,
        0.014 * s * slotScale, 0.022 * s * slotScale,
        pR, pG, pB, tileId
      );
    }
    for (let i = 0; i < 10; i++) {
      const a = hRot + (i * Math.PI * 2) / 10 + 0.22;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      emitThinRayPetal3D(
        consumer,
        cx, headY + 0.014 * s, cz,
        cx + cosA * radInner, headY + 0.048 * s, cz + sinA * radInner,
        cosA, sinA,
        0.012 * s * slotScale, 0.018 * s * slotScale,
        pR, pG * 0.94, pB * 0.85, tileId
      );
    }
    emitSculptedDome3D(
      consumer, cx, headY + 0.014 * s, cz,
      0.024 * s * slotScale, 0.026 * s * slotScale, 0.024 * s * slotScale,
      6, 0.95, 0.72, 0.08, tileId, UV_CORE
    );
    return;
  }

  // --- I. TULIPS ---
  if (
    species.includes('tulip') ||
    species.includes('small_flower') ||
    species.includes('desert_flower') ||
    species.includes('tundra_flower')
  ) {
    let tR = 0.94, tG = 0.14, tB = 0.22;
    if (species.includes('orange') || species.includes('desert_flower')) {
      tR = 0.99; tG = 0.50; tB = 0.08;
    } else if (species.includes('tundra_flower')) {
      tR = 0.96; tG = 0.82; tB = 0.12;
    } else if (species.includes('white')) {
      tR = 0.97; tG = 0.98; tB = 0.95;
    } else if (species.includes('pink')) {
      tR = 0.98; tG = 0.44; tB = 0.68;
    } else if (species.includes('small_flower')) {
      tR = 0.92; tG = 0.14; tB = 0.32;
    }

    const cupH = 0.128 * s * slotScale;
    const cupR = 0.060 * s * slotScale;
    const [u0, vTop, u1, vBot] = UV_PETAL;
    const vMid = (vTop + vBot) * 0.5;

    for (let layer = 0; layer < 2; layer++) {
      const lScale = layer === 0 ? 1.0 : 0.93;
      const shade = layer === 0 ? 1.0 : 0.94;
      for (let i = 0; i < 3; i++) {
        const a = hRot + (i * Math.PI * 2) / 3 + (layer === 1 ? Math.PI / 3 : 0);
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const perpX = -sinA * (cupR * 0.78 * lScale);
        const perpZ = cosA * (cupR * 0.78 * lScale);
        const yBase = headY + layer * 0.004 * s;
        const mR = cupR * 1.04 * lScale;
        const mY = yBase + cupH * 0.52;
        const tY = yBase + cupH * lScale;
        const topR = cupR * 0.72 * lScale;

        emitDoubleSidedQuad(
          consumer,
          cx + cosA * (cupR * 0.20) - perpX * 0.34, yBase, cz + sinA * (cupR * 0.20) - perpZ * 0.34,
          cx + cosA * mR - perpX, mY, cz + sinA * mR - perpZ,
          cx + cosA * mR + perpX, mY, cz + sinA * mR + perpZ,
          cx + cosA * (cupR * 0.20) + perpX * 0.34, yBase, cz + sinA * (cupR * 0.20) + perpZ * 0.34,
          cosA, 0.35, sinA,
          tR * shade * 0.92, tG * shade * 0.92, tB * shade * 0.92,
          tileId, [u0, vMid, u1, vBot]
        );
        emitDoubleSidedQuad(
          consumer,
          cx + cosA * mR - perpX, mY, cz + sinA * mR - perpZ,
          cx + cosA * topR - perpX * 0.72, tY, cz + sinA * topR - perpZ * 0.72,
          cx + cosA * topR + perpX * 0.72, tY, cz + sinA * topR + perpZ * 0.72,
          cx + cosA * mR + perpX, mY, cz + sinA * mR + perpZ,
          cosA, 0.60, sinA,
          tR * shade, tG * shade, tB * shade,
          tileId, [u0, vTop, u1, vMid]
        );
      }
    }
    emitSculptedDome3D(
      consumer, cx, headY + 0.02 * s, cz,
      0.015 * s * slotScale, 0.045 * s * slotScale, 0.015 * s * slotScale,
      5, 0.96, 0.85, 0.16, tileId, UV_CORE
    );
    return;
  }

  // --- J. BLUE ORCHID ---
  if (species.includes('orchid')) {
    const rad = 0.105 * s * slotScale;
    const cR = 0.16, cG = 0.64, cB = 0.99;

    const dCos = Math.cos(hRot - Math.PI * 0.5);
    const dSin = Math.sin(hRot - Math.PI * 0.5);
    emitThinRayPetal3D(
      consumer,
      cx, headY + 0.022 * s, cz,
      cx + dCos * 0.028 * s, headY + 0.132 * s * slotScale, cz + dSin * 0.028 * s,
      dCos, dSin,
      0.036 * s * slotScale, 0.048 * s * slotScale,
      cR * 0.92, cG * 0.92, cB, tileId
    );
    emitCurvedPetal3D(
      consumer, cx, headY + 0.018 * s, cz,
      Math.cos(hRot + Math.PI * 0.94), Math.sin(hRot + Math.PI * 0.94),
      rad, rad * 0.58, 0.045 * s, 0.062 * s,
      cR, cG, cB, tileId
    );
    emitCurvedPetal3D(
      consumer, cx, headY + 0.018 * s, cz,
      Math.cos(hRot + 0.06), Math.sin(hRot + 0.06),
      rad, rad * 0.58, 0.045 * s, 0.062 * s,
      cR, cG, cB, tileId
    );
    emitCurvedPetal3D(
      consumer, cx, headY + 0.012 * s, cz,
      Math.cos(hRot + 0.65), Math.sin(hRot + 0.65),
      rad * 0.82, rad * 0.44, 0.015 * s, -0.012 * s,
      cR * 0.88, cG * 0.88, cB * 0.96, tileId
    );
    emitCurvedPetal3D(
      consumer, cx, headY + 0.012 * s, cz,
      Math.cos(hRot + Math.PI - 0.65), Math.sin(hRot + Math.PI - 0.65),
      rad * 0.82, rad * 0.44, 0.015 * s, -0.012 * s,
      cR * 0.88, cG * 0.88, cB * 0.96, tileId
    );
    const fCos = -dCos;
    const fSin = -dSin;
    emitCurvedPetal3D(
      consumer, cx, headY + 0.024 * s, cz,
      fCos, fSin,
      rad * 0.68, rad * 0.50, 0.012 * s, -0.028 * s,
      0.98, 0.98, 0.99, tileId
    );
    emitSculptedDome3D(
      consumer, cx, headY + 0.025 * s, cz,
      0.014 * s * slotScale, 0.016 * s * slotScale, 0.014 * s * slotScale,
      5, 0.99, 0.86, 0.16, tileId, UV_CORE
    );
    return;
  }

  // --- K. ALLIUM ---
  if (species.includes('allium')) {
    const umbelR = 0.088 * s * slotScale;
    const vR = 0.76, vG = 0.34, vB = 0.96;
    const centerY = headY + umbelR * 0.78;

    emitSculptedDome3D(
      consumer, cx, headY + 0.004 * s, cz,
      umbelR * 0.68, umbelR * 1.48, umbelR * 0.68,
      7, vR * 0.76, vG * 0.76, vB * 0.76, tileId, UV_CORE, 0.0, true,
      vR * 0.62, vG * 0.62, vB * 0.62
    );
    const florets = 14;
    for (let i = 0; i < florets; i++) {
      const yNorm = 1.0 - (i / (florets - 1)) * 1.75;
      const rSlice = Math.sqrt(Math.max(0.05, 1.0 - yNorm * yNorm));
      const theta = hRot + i * 2.39996;
      const fx = cx + Math.cos(theta) * rSlice * umbelR * 0.88;
      const fy = centerY + yNorm * umbelR * 0.82;
      const fz = cz + Math.sin(theta) * rSlice * umbelR * 0.88;

      emitSculptedDome3D(
        consumer, fx, fy - 0.012 * s * slotScale, fz,
        0.025 * s * slotScale, 0.025 * s * slotScale, 0.025 * s * slotScale,
        4,
        Math.min(1, vR * (0.94 + (i % 3) * 0.06)),
        Math.min(1, vG * (0.94 + (i % 3) * 0.06)),
        Math.min(1, vB * 1.04),
        tileId, UV_CORE, 0.0, false
      );
    }
    return;
  }

  // --- L. OXEYE DAISY ---
  if (species.includes('daisy') || species.includes('oxeye')) {
    const discR = 0.036 * s * slotScale;
    const rayL = 0.088 * s * slotScale;

    emitSculptedDome3D(
      consumer, cx, headY + 0.006 * s, cz,
      discR, 0.020 * s * slotScale, discR,
      7, 1.0, 0.80, 0.08, tileId, UV_CORE
    );
    const petals = 16;
    for (let i = 0; i < petals; i++) {
      const a = hRot + (i * Math.PI * 2) / petals;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const lift = (i % 2 === 0 ? 0.008 : -0.003) * s;
      emitThinRayPetal3D(
        consumer,
        cx + cosA * (discR * 0.78), headY + 0.014 * s, cz + sinA * (discR * 0.78),
        cx + cosA * (discR + rayL), headY + 0.014 * s + lift, cz + sinA * (discR + rayL),
        cosA, sinA,
        0.015 * s * slotScale, 0.023 * s * slotScale,
        0.99, 0.99, 0.97, tileId, UV_PETAL
      );
    }
    return;
  }

  // --- M. CORNFLOWER & WILDFLOWER ---
  if (species.includes('cornflower') || species.includes('wildflower')) {
    const cR = 0.20, cG = 0.46, cB = 0.99;
    const rad = 0.11 * s * slotScale;
    const rays = 10;
    for (let i = 0; i < rays; i++) {
      const a = hRot + (i * Math.PI * 2) / rays;
      emitCurvedPetal3D(
        consumer, cx, headY + 0.014 * s, cz,
        Math.cos(a), Math.sin(a),
        rad, 0.044 * s * slotScale,
        0.034 * s * slotScale, 0.052 * s * slotScale,
        cR, cG, cB, tileId
      );
    }
    emitSculptedDome3D(
      consumer, cx, headY + 0.014 * s, cz,
      0.022 * s * slotScale, 0.026 * s * slotScale, 0.022 * s * slotScale,
      6, species.includes('wildflower') ? 0.99 : 0.34, species.includes('wildflower') ? 0.86 : 0.18, species.includes('wildflower') ? 0.14 : 0.62,
      tileId, UV_CORE
    );
    return;
  }

  // --- N. PRAIRIE FLOWER ---
  if (species.includes('prairie_flower')) {
    const pR = 0.80, pG = 0.22, pB = 0.86;
    const discR = 0.032 * s * slotScale;
    const rayL = 0.095 * s * slotScale;

    emitSculptedDome3D(
      consumer, cx, headY + 0.008 * s, cz,
      discR, 0.034 * s * slotScale, discR,
      6, 0.94, 0.74, 0.14, tileId, UV_CORE
    );
    const rays = 10;
    for (let i = 0; i < rays; i++) {
      const a = hRot + (i * Math.PI * 2) / rays;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      emitCurvedPetal3D(
        consumer,
        cx + cosA * (discR * 0.7), headY + 0.016 * s, cz + sinA * (discR * 0.7),
        cosA, sinA,
        rayL, 0.042 * s * slotScale,
        0.016 * s * slotScale, -0.014 * s * slotScale,
        pR, pG, pB, tileId
      );
    }
    return;
  }

  // --- O1. EYEBLOSSOM ---
  if (species.includes('eyeblossom')) {
    const isClosed = species.includes('closed');
    const petLen = (isClosed ? 0.070 : 0.098) * s * slotScale;
    const petW = 0.048 * s * slotScale;
    for (let i = 0; i < 6; i++) {
      const a = hRot + (i * Math.PI * 2) / 6;
      emitCurvedPetal3D(
        consumer, cx, headY + 0.008 * s, cz,
        Math.cos(a), Math.sin(a),
        isClosed ? petLen * 0.52 : petLen, petW,
        isClosed ? 0.045 * s : 0.028 * s,
        isClosed ? 0.088 * s : 0.040 * s,
        0.24, 0.24, 0.30, tileId
      );
    }
    emitSculptedDome3D(
      consumer, cx, headY + 0.012 * s, cz,
      0.024 * s * slotScale, 0.028 * s * slotScale, 0.024 * s * slotScale,
      6,
      isClosed ? 0.20 : 1.0,
      isClosed ? 0.20 : 0.56,
      isClosed ? 0.24 : 0.08,
      tileId, UV_CORE
    );
    return;
  }

  // --- O2. PITCHER PLANT ---
  if (species.includes('pitcher')) {
    emitSculptedDome3D(
      consumer, cx, headY - 0.02 * s, cz,
      0.056 * s * slotScale, 0.14 * s * slotScale, 0.056 * s * slotScale,
      7, 0.24, 0.62, 0.68, tileId, UV_CORE
    );
    emitCurvedPetal3D(
      consumer, cx, headY + 0.10 * s * slotScale, cz,
      Math.cos(hRot), Math.sin(hRot),
      0.075 * s * slotScale, 0.064 * s * slotScale,
      0.036 * s * slotScale, 0.014 * s * slotScale,
      0.92, 0.44, 0.30, tileId
    );
    return;
  }

  // --- O2B. BROMELIAD ---
  if (species.includes('bromeliad')) {
    const rCount = 7;
    for (let i = 0; i < rCount; i++) {
      const a = hRot + (i * Math.PI * 2) / rCount;
      emitSlenderArchedLeaf3D(
        consumer,
        rootX, baseY + 0.015 * s, rootZ,
        a,
        0.22 * s * slotScale, 0.068 * s * slotScale,
        0.095 * s * slotScale, 0.055 * s,
        0.18, 0.56, 0.16, tileId
      );
    }
    const bractH = 0.26 * s * heightVar * slotScale;
    emitPolygonalStalk3D(
      consumer, rootX, baseY, rootZ, baseY + bractH * 0.72,
      0.016 * s * slotScale, 0.012 * s * slotScale, 5,
      0.28, 0.56, 0.18, tileId
    );
    for (let p = 0; p < 5; p++) {
      const pa = hRot + (p * Math.PI * 2) / 5 + 0.3;
      emitCurvedPetal3D(
        consumer, rootX, baseY + bractH * 0.68, rootZ,
        Math.cos(pa), Math.sin(pa),
        0.092 * s * slotScale, 0.050 * s * slotScale,
        0.045 * s * slotScale, 0.088 * s * slotScale,
        0.92, 0.16, 0.24, tileId
      );
    }
    emitSculptedDome3D(
      consumer, rootX, baseY + bractH * 0.84, rootZ,
      0.022 * s * slotScale, 0.044 * s * slotScale, 0.022 * s * slotScale, 5,
      0.98, 0.52, 0.12, tileId, UV_CORE
    );
    return;
  }

  // --- O3. GENERAL FLOWERS ---
  let pR = 0.96, pG = 0.30, pB = 0.46;
  let coreR = 0.99, coreG = 0.84, coreB = 0.12;
  let numPetals = 5;
  let bellyL = 0.032;
  let tipL = 0.044;

  if (species.includes('tropical') || species.includes('torchflower')) {
    pR = 0.99; pG = 0.36; pB = 0.12;
    coreR = 1.0; coreG = 0.82; coreB = 0.12;
    numPetals = 5;
    bellyL = 0.044;
    tipL = 0.074;
  } else if (species.includes('cactus_flower') || species.includes('spore_blossom')) {
    pR = 0.96; pG = 0.24; pB = 0.64;
    coreR = 0.98; coreG = 0.86; coreB = 0.18;
    numPetals = 6;
    bellyL = 0.026;
    tipL = 0.048;
  } else if (species.includes('wither')) {
    pR = 0.18; pG = 0.15; pB = 0.18;
    coreR = 0.44; coreG = 0.40; coreB = 0.38;
    numPetals = 6;
    bellyL = 0.012;
    tipL = -0.022;
  } else if (species.includes('rose')) {
    pR = 0.92; pG = 0.12; pB = 0.22;
    coreR = 0.85; coreG = 0.10; coreB = 0.20;
    numPetals = 6;
  } else if (species.includes('meadow_flower')) {
    pR = 0.95; pG = 0.28; pB = 0.48;
    coreR = 1.0; coreG = 0.88; coreB = 0.24;
    numPetals = 5;
  }

  const petRad = 0.105 * s * slotScale;
  for (let i = 0; i < numPetals; i++) {
    const a = hRot + (i * Math.PI * 2) / numPetals;
    emitCurvedPetal3D(
      consumer, cx, headY + 0.008 * s, cz,
      Math.cos(a), Math.sin(a),
      petRad, 0.058 * s * slotScale,
      bellyL * s * slotScale, tipL * s * slotScale,
      pR, pG, pB, tileId
    );
  }
  emitSculptedDome3D(
    consumer, cx, headY + 0.012 * s, cz,
    0.022 * s * slotScale, 0.026 * s * slotScale, 0.022 * s * slotScale,
    6, coreR, coreG, coreB, tileId, UV_CORE
  );
}
