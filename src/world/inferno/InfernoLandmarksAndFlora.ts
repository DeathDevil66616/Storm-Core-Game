import { BlockType } from '../BlockRegistry';
import { getWorldSeed } from '../seed';
import {
  AbyssalTreeDescriptor,
  InfernoIslandDescriptor,
} from './InfernoConstantsAndBiomes';
import {
  abyssalTreeCellCache,
  ensureInfernoSeedCache,
  hash2D,
  valueNoise2D,
} from './InfernoNoiseAndIslands';

/**
 * Avalia o voxel 3D do Vulcão Gigante no bioma Campos Fumegantes:
 * - Base e meia-encosta esculpidas em Pedra Infernal (HELLSTONE) com contrafortes radiais.
 * - Topo e borda da caldeira esculpidos em Obsidiana (OBSIDIAN_NATURAL) com transição orgânica irregular.
 * - Caldeira interna profunda preenchida com Lava (LAVA).
 * - Na boca do vulcão (logo acima do lago interno de lava), emite pontos de erupção de Lava Líquida Vulcânica
 *   (VOLCANO_ERUPTING_LAVA) que jorram pela boca, caem pela encosta superior, resfriam até ficar pretas e somem.
 */
export function evaluateGiantVolcanoVoxel(
  ix: number,
  displayY: number,
  iz: number,
  baseSurfY: number,
  vCenterX: number,
  vCenterZ: number,
  seed: number
): number {
  const dy = displayY - baseSurfY;
  if (dy < 1 || dy > 42) return 0;

  const dx = ix - vCenterX;
  const dz = iz - vCenterZ;
  const distSq = dx * dx + dz * dz;
  if (distSq > 2070.25) return 0; // Raio máximo <= 45.5 blocos

  const dist = Math.sqrt(distSq);
  const angle = Math.atan2(dz, dx);

  // Altura normalizada do cone vulcânico (36 blocos de altura até a borda média da cratera)
  const t = Math.max(0.0, Math.min(1.0, (dy - 1) / 35.0));

  // Perfil estratovulcânico côncavo: base larga (~42.5 blocos de raio) afunilando até a boca (~15.2 blocos de raio)
  const baseProfile = 42.5 * Math.pow(1.0 - t, 0.78) + 15.2 * t;
  const ribWave =
    Math.sin(angle * 7.0 + t * 1.35) * (1.0 - t * 0.42) * 2.2 +
    Math.cos(angle * 13.0 - t * 2.05) * 1.05;
  const rockNoise = (valueNoise2D(ix * 0.11, iz * 0.11 + dy * 0.07, seed + 6211) - 0.5) * 1.9;
  const outerRadius = baseProfile + ribWave + rockNoise;

  // Cavidade interna / chaminé de magma (afunila de ~11.2 blocos na boca superior até ~6.4 blocos na base)
  const innerRadius =
    6.4 +
    4.8 * Math.pow(t, 0.74) +
    Math.sin(angle * 6.0 - t * 1.9) * 0.65 +
    (valueNoise2D(ix * 0.16, iz * 0.16 + dy * 0.12, seed + 6229) - 0.5) * 0.85;

  // Altura denteada da borda de obsidiana da cratera (varia entre dy = 34 e dy = 38)
  const rimJag =
    Math.sin(angle * 5.0 + 0.7) * 1.15 +
    Math.cos(angle * 9.0 - 1.2) * 0.80 +
    (valueNoise2D(ix * 0.18, iz * 0.18, seed + 6247) - 0.5) * 1.15;
  const maxRimDy = Math.round(36.0 + rimJag);

  // 1. Interior da cratera do Vulcão Gigante (Lago de Lava profundo + jatos de lava líquida na boca)
  if (dist < innerRadius) {
    // Lago de lava preenchendo o interior da cratera até dy = 32
    if (dy <= 32) {
      return BlockType.LAVA;
    }
    // Na boca do vulcão (dy === 33), posiciona o gêiser central e os 8 jatos radiais que cospem lava líquida pela borda
    if (dy === 33) {
      if (dx === 0 && dz === 0) {
        return BlockType.VOLCANO_ERUPTING_LAVA;
      }
      if (
        (Math.abs(dx) === 9 && dz === 0) ||
        (dx === 0 && Math.abs(dz) === 9) ||
        (Math.abs(dx) === 6 && Math.abs(dz) === 6)
      ) {
        return BlockType.VOLCANO_ERUPTING_LAVA;
      }
    }
    return 0;
  }

  // 2. Corpo rochoso sólido do Vulcão Gigante: Pedra Infernal na base e Obsidiana no topo
  if (dist <= outerRadius && dy <= maxRimDy) {
    const obsidianTransitionDy =
      21.0 +
      Math.sin(angle * 6.0 + 1.1) * 2.2 +
      Math.cos(angle * 11.0 - 0.6) * 1.2 +
      (valueNoise2D(ix * 0.14, iz * 0.14, seed + 6263) - 0.5) * 3.0;
    if (dy >= obsidianTransitionDy) {
      return BlockType.OBSIDIAN_NATURAL;
    }
    return BlockType.HELLSTONE;
  }

  return 0;
}

/**
 * Distância normalizada de prisma hexagonal rotacionado para lapidação cristalina 3D.
 */
function hexPrismDist(
  dx: number,
  dz: number,
  angleRad: number,
  scaleX: number = 1.0,
  scaleZ: number = 1.0
): number {
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const rx = Math.abs((dx * cosA - dz * sinA) / scaleX);
  const rz = Math.abs((dx * sinA + dz * cosA) / scaleZ);
  return Math.max(rx, rx * 0.5 + rz * 0.8660254);
}

/**
 * Distância 3D de um ponto (px, py, pz) a um segmento 3D (ax, ay, az) -> (bx, by, bz).
 */
function distToSegment3D(
  px: number, py: number, pz: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number
): { dist: number; t: number } {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 1e-6) {
    return { dist: Math.hypot(px - ax, py - ay, pz - az), t: 0 };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq));
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  return { dist: Math.hypot(px - cx, py - cy, pz - cz), t };
}

/**
 * Avalia o voxel 3D dos Cristais Gigantes e Variados nos Jardins de Cristal Abissal.
 * - Os cristais nascem dentro da ilha abaixo do chão (surfY - rootDepth), atravessam o chão (surfY)
 *   e sobem até o topo (surfY + heightAbove).
 * - NUNCA atravessam a parte inferior da ilha abissal (estritamente limitados a displayY >= botY + 5).
 * - 8 arquétipos tridimensionais variados de cristais gigantes lapidados.
 */
export function evaluateAbyssalGiantCrystalVoxel(
  ix: number,
  displayY: number,
  iz: number,
  surfY: number,
  botY: number,
  seed: number
): number {
  // Garantia absoluta de nunca atravessar nem tocar a face inferior (cone inferior) da ilha abissal
  const minAllowedY = botY + 5;
  if (surfY - botY < 12 || displayY < minAllowedY || displayY > surfY + 46) {
    return 0;
  }

  const cCellX = Math.floor(ix / 26);
  const cCellZ = Math.floor(iz / 26);
  const cSeed = hash2D(cCellX, cCellZ, seed + 1693);
  if (cSeed <= 0.10) {
    return 0;
  }

  const centerCx = cCellX * 26 + 13 + Math.round((hash2D(cCellX, cCellZ, seed + 1709) - 0.5) * 4.0);
  const centerCz = cCellZ * 26 + 13 + Math.round((hash2D(cCellX, cCellZ, seed + 1721) - 0.5) * 4.0);
  const dx = ix - centerCx;
  const dz = iz - centerCz;
  if (dx * dx + dz * dz > 110.25) {
    return 0; // Raio horizontal máximo <= 10.5 dentro da célula 26x26
  }

  const dy = displayY - surfY;
  const hAngle = hash2D(cCellX, cCellZ, seed + 1733) * Math.PI * 2.0;
  const hVar = hash2D(cCellX, cCellZ, seed + 1747);
  const archetype = Math.floor(hash2D(cCellX, cCellZ, seed + 1759) * 8) % 8;

  const evalCrystalShaft = (
    baseOffX: number,
    baseOffZ: number,
    rootDepth: number,
    heightAbove: number,
    tiltX: number,
    tiltZ: number,
    baseRadius: number,
    rotAngle: number,
    tipStartFrac: number = 0.70,
    aspectX: number = 1.0,
    aspectZ: number = 1.0,
    curveX: number = 0.0,
    curveZ: number = 0.0,
    twistRate: number = 0.0,
    isBipyramidalBelly: boolean = false
  ): boolean => {
    const effRoot = Math.min(rootDepth, surfY - minAllowedY);
    if (effRoot < 3 || dy < -effRoot || dy > heightAbove) return false;
    const totalLen = effRoot + heightAbove;
    const s = (dy + effRoot) / totalLen; // 0 na raiz subterrânea dentro da ilha, 1 no ápice superior
    const curveFactor = Math.sin(s * Math.PI * 0.84);
    const axisX = baseOffX + tiltX * s + curveX * curveFactor;
    const axisZ = baseOffZ + tiltZ * s + curveZ * curveFactor;

    let radScale: number;
    if (s < 0.14) {
      // Raiz subterrânea afunilada dentro da rocha da ilha (sem nunca vazar pelo fundo)
      radScale = 0.36 + 0.64 * (s / 0.14);
    } else if (isBipyramidalBelly) {
      if (s <= 0.46) {
        radScale = 0.82 + 0.34 * Math.sin(((s - 0.14) / 0.32) * Math.PI * 0.5);
      } else {
        radScale = 1.16 * Math.max(0.0, (1.0 - s) / 0.54);
      }
    } else if (s <= tipStartFrac) {
      radScale = 1.0 - ((s - 0.14) / Math.max(0.1, tipStartFrac - 0.14)) * 0.16;
    } else {
      radScale = 0.84 * Math.max(0.0, (1.0 - s) / Math.max(0.08, 1.0 - tipStartFrac));
    }

    const effRad = baseRadius * radScale;
    if (effRad <= 0.48) return false;

    const ldx = dx - axisX;
    const ldz = dz - axisZ;
    if (Math.abs(ldx) > effRad * 1.48 || Math.abs(ldz) > effRad * 1.48) return false;

    const dHex = hexPrismDist(ldx, ldz, rotAngle + twistRate * s, aspectX, aspectZ);
    if (isBipyramidalBelly) {
      const dHex2 = hexPrismDist(ldx, ldz, rotAngle + Math.PI * 0.25 + twistRate * s, aspectX, aspectZ);
      return Math.max(dHex, dHex2) <= effRad;
    }
    return dHex <= effRad;
  };

  const dirX = Math.cos(hAngle);
  const dirZ = Math.sin(hAngle);
  const perpX = -dirZ;
  const perpZ = dirX;

  if (archetype === 0) {
    // 0: Monólito Hexagonal Gigante Inclinado + 2 esporões cristalinos de base atravessando o solo
    const mainH = 29 + Math.floor(hVar * 14); // 29..42 blocos acima do chão
    const mainRad = 3.9 + hVar * 1.1;
    const tilt = 4.2 + hVar * 2.0;
    if (evalCrystalShaft(-dirX * 1.2, -dirZ * 1.2, 13, mainH, dirX * tilt, dirZ * tilt, mainRad, hAngle, 0.68)) {
      return BlockType.ABYSSAL_CRYSTAL;
    }
    if (evalCrystalShaft(perpX * 1.8, perpZ * 1.8, 8, 13 + Math.floor(hVar * 5), perpX * 3.8, perpZ * 3.8, 2.3, hAngle + 0.7, 0.64)) {
      return BlockType.ABYSSAL_CRYSTAL;
    }
    if (evalCrystalShaft(-dirX * 1.5 - perpX * 1.4, -dirZ * 1.5 - perpZ * 1.4, 7, 10 + Math.floor(hVar * 4), -dirX * 3.2, -dirZ * 3.2, 2.0, hAngle + 1.4, 0.62)) {
      return BlockType.ABYSSAL_CRYSTAL;
    }
  } else if (archetype === 1) {
    // 1: Cristais Gêmeos Bifurcados Gigantes emergindo da mesma raiz subterrânea
    const h1 = 27 + Math.floor(hVar * 13); // 27..39
    const h2 = 19 + Math.floor(hVar * 10); // 19..28
    if (evalCrystalShaft(-dirX * 0.8, -dirZ * 0.8, 13, h1, dirX * 5.2, dirZ * 5.2, 3.6 + hVar * 0.7, hAngle, 0.70)) {
      return BlockType.ABYSSAL_CRYSTAL;
    }
    const ang2 = hAngle + 2.35;
    const d2x = Math.cos(ang2);
    const d2z = Math.sin(ang2);
    if (evalCrystalShaft(0, 0, 11, h2, d2x * 4.8, d2z * 4.8, 3.0 + hVar * 0.5, ang2, 0.68)) {
      return BlockType.ABYSSAL_CRYSTAL;
    }
    if (evalCrystalShaft(perpX * 1.2, perpZ * 1.2, 8, 12, perpX * 3.5, perpZ * 3.5, 2.1, hAngle + 1.1, 0.65)) {
      return BlockType.ABYSSAL_CRYSTAL;
    }
  } else if (archetype === 2) {
    // 2: Drusa Estelar / Coroa Radiante (1 cristal rei central + 4 lanças satélites inclinadas)
    const kingH = 31 + Math.floor(hVar * 13); // 31..43
    if (evalCrystalShaft(0, 0, 14, kingH, dirX * 1.5, dirZ * 1.5, 3.7 + hVar * 0.7, hAngle, 0.72)) {
      return BlockType.ABYSSAL_CRYSTAL;
    }
    for (let k = 0; k < 4; k++) {
      const satAng = hAngle + k * (Math.PI * 0.5) + (k % 2 === 0 ? 0.28 : -0.22);
      const sx = Math.cos(satAng);
      const sz = Math.sin(satAng);
      const satH = 14 + ((k * 3 + Math.floor(hVar * 7)) % 9); // 14..22
      const satTilt = 5.0 + (k % 2) * 1.4;
      if (evalCrystalShaft(sx * 1.1, sz * 1.1, 9, satH, sx * satTilt, sz * satTilt, 2.35, satAng, 0.64)) {
        return BlockType.ABYSSAL_CRYSTAL;
      }
    }
  } else if (archetype === 3) {
    // 3: Megacristal Bipiramidal Octogonal Lapidado (diamante gigante cravado no chão)
    const gemH = 26 + Math.floor(hVar * 12); // 26..37
    const gemRad = 4.3 + hVar * 1.1;
    if (evalCrystalShaft(-dirX * 0.8, -dirZ * 0.8, 13, gemH, dirX * 2.8, dirZ * 2.8, gemRad, hAngle, 0.58, 1.0, 1.0, 0, 0, 0, true)) {
      return BlockType.ABYSSAL_CRYSTAL;
    }
  } else if (archetype === 4) {
    // 4: Lâmina / Chifre de Cristal Curvo Gigante atravessando o solo em arco
    const bladeH = 28 + Math.floor(hVar * 12); // 28..39
    if (
      evalCrystalShaft(
        -dirX * 2.0,
        -dirZ * 2.0,
        12,
        bladeH,
        dirX * 3.8,
        dirZ * 3.8,
        3.9 + hVar * 0.7,
        hAngle,
        0.66,
        1.32,
        0.76,
        perpX * 3.6,
        perpZ * 3.6
      )
    ) {
      return BlockType.ABYSSAL_CRYSTAL;
    }
    if (
      evalCrystalShaft(
        dirX * 1.2,
        dirZ * 1.2,
        9,
        16 + Math.floor(hVar * 6),
        -dirX * 3.4,
        -dirZ * 3.4,
        2.5,
        hAngle + 0.5,
        0.66,
        1.2,
        0.82,
        -perpX * 2.0,
        -perpZ * 2.0
      )
    ) {
      return BlockType.ABYSSAL_CRYSTAL;
    }
  } else if (archetype === 5) {
    // 5: Catedral de Colunas Cristalinas Fundidas (Órgão Abissal em 5 alturas escalonadas)
    const offsets: ReadonlyArray<readonly [number, number, number, number]> = [
      [0.0, 0.0, 1.00, 3.2],
      [2.8, 1.2, 0.78, 2.7],
      [-2.6, 1.5, 0.62, 2.6],
      [1.4, -2.7, 0.48, 2.4],
      [-1.8, -2.4, 0.36, 2.2],
    ];
    const maxOrganH = 32 + Math.floor(hVar * 12); // 32..43
    for (let i = 0; i < offsets.length; i++) {
      const [ox, oz, hFrac, rad] = offsets[i];
      const rx = ox * dirX - oz * dirZ;
      const rz = ox * dirZ + oz * dirX;
      const colH = Math.round(maxOrganH * hFrac);
      if (evalCrystalShaft(rx, rz, 12, colH, rx * 0.25, rz * 0.25, rad, hAngle + i * 0.35, 0.78)) {
        return BlockType.ABYSSAL_CRYSTAL;
      }
    }
  } else if (archetype === 6) {
    // 6: Obelisco Cristalino Espiralado Gigante (facetas hexagonais em torção helicoidal da raiz ao topo)
    const spireH = 32 + Math.floor(hVar * 13); // 32..44
    if (
      evalCrystalShaft(
        0,
        0,
        13,
        spireH,
        dirX * 2.4,
        dirZ * 2.4,
        4.1 + hVar * 0.8,
        hAngle,
        0.70,
        1.12,
        0.90,
        0,
        0,
        2.6
      )
    ) {
      return BlockType.ABYSSAL_CRYSTAL;
    }
  } else {
    // 7: Lança Diagonal Colossal Rompendo o Chão em "X" Assimétrico
    const lanceH = 24 + Math.floor(hVar * 11); // 24..34
    if (
      evalCrystalShaft(
        -dirX * 2.6,
        -dirZ * 2.6,
        12,
        lanceH,
        dirX * 7.2,
        dirZ * 7.2,
        3.7 + hVar * 0.7,
        hAngle,
        0.66
      )
    ) {
      return BlockType.ABYSSAL_CRYSTAL;
    }
    if (
      evalCrystalShaft(
        dirX * 2.0,
        dirZ * 2.0,
        10,
        15 + Math.floor(hVar * 7),
        -dirX * 5.2 + perpX * 2.0,
        -dirZ * 5.2 + perpZ * 2.0,
        2.7,
        hAngle + 1.2,
        0.65
      )
    ) {
      return BlockType.ABYSSAL_CRYSTAL;
    }
  }

  return 0;
}

/**
 * Avalia o voxel 3D dos Cristais Gigantes de Obsidiana Natural cravados na ilha no bioma Cordilheira de Obsidiana,
 * envoltos na base por um colar de Lava que chega até no máximo 2 blocos de distância do cristal.
 * - Os cristais de obsidiana natural são mais baixos (13..22 blocos acima do chão) que os cristais do bioma de cristal (24..44 blocos).
 * - Nascem dentro da ilha abaixo do solo (surfY - rootDepth) e nunca atravessam a face inferior da ilha (displayY >= botY + 5).
 */
export function evaluateObsidianGiantCrystalVoxel(
  ix: number,
  displayY: number,
  iz: number,
  surfY: number,
  botY: number,
  seed: number
): number {
  const minAllowedY = Math.max(botY + 5, surfY - 9);
  if (surfY - botY < 12 || displayY < minAllowedY || displayY > surfY + 22) {
    return 0;
  }

  const oCellX = Math.floor(ix / 26);
  const oCellZ = Math.floor(iz / 26);
  const oSeed = hash2D(oCellX, oCellZ, seed + 4211);
  if (oSeed <= 0.12) {
    return 0;
  }

  const centerOx = oCellX * 26 + 13 + Math.round((hash2D(oCellX, oCellZ, seed + 4229) - 0.5) * 4.0);
  const centerOz = oCellZ * 26 + 13 + Math.round((hash2D(oCellX, oCellZ, seed + 4241) - 0.5) * 4.0);
  const dx = ix - centerOx;
  const dz = iz - centerOz;
  const distSq = dx * dx + dz * dz;
  const dy = displayY - surfY;
  if (distSq > 68.0 || (dy < -2 && distSq > 26.0)) {
    return 0;
  }

  const archetype = Math.floor(hash2D(oCellX, oCellZ, seed + 4253) * 8.0) % 8;
  const hAngle = hash2D(oCellX, oCellZ, seed + 4261) * Math.PI * 2.0;
  const hVar = hash2D(oCellX, oCellZ, seed + 4273);
  const dirX = Math.cos(hAngle);
  const dirZ = Math.sin(hAngle);
  const perpX = -dirZ;
  const perpZ = dirX;
  const needMoatCheck = dy >= -2 && dy <= 0;

  let minGroundEdgeDist = 999.0;

  const evalObsidianShaft = (
    baseX: number,
    baseZ: number,
    rootDepth: number,
    heightAbove: number,
    tiltX: number,
    tiltZ: number,
    baseRadius: number,
    rotRad: number,
    taperStart: number = 0.66,
    scaleX: number = 1.0,
    scaleZ: number = 1.0,
    curveX: number = 0.0,
    curveZ: number = 0.0,
    twistRate: number = 0.0,
    bipyramid: boolean = false
  ): boolean => {
    const safeRoot = Math.max(4, Math.min(rootDepth, surfY - (botY + 5)));
    const invTotalLen = 1.0 / (safeRoot + heightAbove);

    if (needMoatCheck) {
      const s0 = safeRoot * invTotalLen;
      const bend0 = curveX !== 0.0 || curveZ !== 0.0 ? Math.sin(s0 * Math.PI) : 0.0;
      const cx0 = baseX + curveX * bend0;
      const cz0 = baseZ + curveZ * bend0;
      let rAtGround = baseRadius;
      if (bipyramid) {
        const midS = 0.45;
        rAtGround =
          s0 < midS
            ? baseRadius * (0.38 + 0.62 * (s0 / midS))
            : baseRadius * Math.max(0.06, 1.0 - (s0 - midS) / (1.0 - midS));
      } else if (s0 > taperStart) {
        const u = (s0 - taperStart) / (1.0 - taperStart);
        rAtGround = baseRadius * (1.0 - u * 0.90);
      }
      const hexDist0 = hexPrismDist(dx - cx0, dz - cz0, rotRad + s0 * twistRate, scaleX, scaleZ);
      const edgeDist0 = hexDist0 - rAtGround;
      if (edgeDist0 < minGroundEdgeDist) {
        minGroundEdgeDist = edgeDist0;
      }
    }

    if (dy < -safeRoot || dy > heightAbove) return false;
    const s = (dy + safeRoot) * invTotalLen;
    const bend = curveX !== 0.0 || curveZ !== 0.0 ? Math.sin(s * Math.PI) : 0.0;
    const invHeight = 1.0 / heightAbove;
    const cx = baseX + tiltX * (dy * invHeight) + curveX * bend;
    const cz = baseZ + tiltZ * (dy * invHeight) + curveZ * bend;

    let rAtY = baseRadius;
    if (bipyramid) {
      const midS = 0.45;
      const clampedS = s < 0 ? 0 : s > 1 ? 1 : s;
      rAtY =
        s < midS
          ? baseRadius * (0.38 + 0.62 * (clampedS / midS))
          : baseRadius * Math.max(0.06, 1.0 - (s - midS) / (1.0 - midS));
    } else if (s < 0.18) {
      rAtY = baseRadius * (0.45 + 0.55 * (s / 0.18));
    } else if (s > taperStart) {
      const u = (s - taperStart) / (1.0 - taperStart);
      rAtY = baseRadius * (1.0 - u * 0.90);
    }

    const hexDist = hexPrismDist(dx - cx, dz - cz, rotRad + s * twistRate, scaleX, scaleZ);
    return hexDist <= rAtY;
  };

  if (archetype === 0) {
    const mainH = 15 + Math.floor(hVar * 7);
    const mainRad = 3.2 + hVar * 0.6;
    if (evalObsidianShaft(0, 0, 9, mainH, dirX * 2.4, dirZ * 2.4, mainRad, hAngle, 0.66)) {
      return BlockType.OBSIDIAN_NATURAL;
    }
    if (evalObsidianShaft(-dirX * 1.4, -dirZ * 1.4, 6, 9 + Math.floor(hVar * 4), -dirX * 2.2, -dirZ * 2.2, 2.0, hAngle + 0.5, 0.62)) {
      return BlockType.OBSIDIAN_NATURAL;
    }
  } else if (archetype === 1) {
    const h1 = 14 + Math.floor(hVar * 7);
    const h2 = 11 + Math.floor(hVar * 5);
    if (evalObsidianShaft(-dirX * 0.6, -dirZ * 0.6, 9, h1, dirX * 3.0, dirZ * 3.0, 3.0 + hVar * 0.5, hAngle, 0.68)) {
      return BlockType.OBSIDIAN_NATURAL;
    }
    const ang2 = hAngle + 2.35;
    if (evalObsidianShaft(0, 0, 8, h2, Math.cos(ang2) * 2.8, Math.sin(ang2) * 2.8, 2.5 + hVar * 0.4, ang2, 0.66)) {
      return BlockType.OBSIDIAN_NATURAL;
    }
  } else if (archetype === 2) {
    const kingH = 16 + Math.floor(hVar * 7);
    if (evalObsidianShaft(0, 0, 9, kingH, dirX * 1.0, dirZ * 1.0, 3.2 + hVar * 0.5, hAngle, 0.70)) {
      return BlockType.OBSIDIAN_NATURAL;
    }
    for (let k = 0; k < 3; k++) {
      const satAng = hAngle + k * ((Math.PI * 2.0) / 3.0) + 0.25;
      const sx = Math.cos(satAng);
      const sz = Math.sin(satAng);
      const satH = 9 + ((k * 2 + Math.floor(hVar * 4)) % 5);
      if (evalObsidianShaft(sx * 0.9, sz * 0.9, 6, satH, sx * 2.6, sz * 2.6, 1.95, satAng, 0.64)) {
        return BlockType.OBSIDIAN_NATURAL;
      }
    }
  } else if (archetype === 3) {
    const gemH = 14 + Math.floor(hVar * 6);
    const gemRad = 3.6 + hVar * 0.8;
    if (evalObsidianShaft(-dirX * 0.5, -dirZ * 0.5, 9, gemH, dirX * 1.6, dirZ * 1.6, gemRad, hAngle, 0.58, 1.0, 1.0, 0, 0, 0, true)) {
      return BlockType.OBSIDIAN_NATURAL;
    }
  } else if (archetype === 4) {
    const bladeH = 15 + Math.floor(hVar * 6);
    if (
      evalObsidianShaft(
        -dirX * 1.2,
        -dirZ * 1.2,
        8,
        bladeH,
        dirX * 2.2,
        dirZ * 2.2,
        3.2 + hVar * 0.5,
        hAngle,
        0.65,
        1.25,
        0.78,
        perpX * 2.0,
        perpZ * 2.0
      )
    ) {
      return BlockType.OBSIDIAN_NATURAL;
    }
  } else if (archetype === 5) {
    const offsets: ReadonlyArray<readonly [number, number, number, number]> = [
      [0.0, 0.0, 1.00, 2.8],
      [2.1, 0.9, 0.76, 2.3],
      [-2.0, 1.1, 0.60, 2.1],
      [1.0, -2.0, 0.48, 1.9],
    ];
    const maxOrganH = 16 + Math.floor(hVar * 7);
    for (let i = 0; i < offsets.length; i++) {
      const [ox, oz, hFrac, rad] = offsets[i];
      const rx = ox * dirX - oz * dirZ;
      const rz = ox * dirZ + oz * dirX;
      const colH = Math.max(7, Math.round(maxOrganH * hFrac));
      if (evalObsidianShaft(rx, rz, 8, colH, rx * 0.18, rz * 0.18, rad, hAngle + i * 0.35, 0.75)) {
        return BlockType.OBSIDIAN_NATURAL;
      }
    }
  } else if (archetype === 6) {
    const spireH = 16 + Math.floor(hVar * 7);
    if (
      evalObsidianShaft(
        0,
        0,
        9,
        spireH,
        dirX * 1.5,
        dirZ * 1.5,
        3.4 + hVar * 0.6,
        hAngle,
        0.68,
        1.10,
        0.90,
        0,
        0,
        2.2
      )
    ) {
      return BlockType.OBSIDIAN_NATURAL;
    }
  } else {
    const lanceH = 13 + Math.floor(hVar * 7);
    if (
      evalObsidianShaft(
        -dirX * 1.6,
        -dirZ * 1.6,
        8,
        lanceH,
        dirX * 4.0,
        dirZ * 4.0,
        3.1 + hVar * 0.5,
        hAngle,
        0.66
      )
    ) {
      return BlockType.OBSIDIAN_NATURAL;
    }
    if (
      evalObsidianShaft(
        dirX * 1.2,
        dirZ * 1.2,
        7,
        10 + Math.floor(hVar * 4),
        -dirX * 3.0 + perpX * 1.2,
        -dirZ * 3.0 + perpZ * 1.2,
        2.2,
        hAngle + 1.2,
        0.64
      )
    ) {
      return BlockType.OBSIDIAN_NATURAL;
    }
  }

  // Anel / poça de Lava envolvendo o cristal cravado na ilha: chega até no máximo 2 blocos de distância do cristal (minGroundEdgeDist <= 2.0)
  if (dy <= 0 && dy >= -2 && minGroundEdgeDist > 0.0 && minGroundEdgeDist <= 2.0) {
    const ang = Math.atan2(dz, dx);
    const moatWidth = Math.min(
      2.0,
      1.35 + 0.62 * (0.5 + 0.5 * Math.sin(ang * 3.0 + hAngle))
    );
    if (minGroundEdgeDist <= moatWidth) {
      if (dy >= -1) {
        return BlockType.LAVA;
      }
      return BlockType.HELLSTONE;
    }
  }

  return 0;
}

/**
 * Avalia o voxel 3D das Caveiras, Esqueletos, Caixas Torácicas, Vértebras e Ossos Gigantes
 * no bioma Cemitério de Ossos (BlockType.PETRIFIED_BONE).
 * Possui 10 arquétipos anatômicos grandes em células 30x30 + fragmentos ósseos menores espalhados.
 */
export function evaluateBoneGraveyardVoxel(
  ix: number,
  displayY: number,
  iz: number,
  surfY: number,
  botY: number,
  seed: number
): number {
  if (surfY - botY < 8 || displayY < Math.max(botY + 4, surfY - 2) || displayY > surfY + 18) {
    return 0;
  }

  const dy = displayY - surfY; // -2..+18 (parcialmente cravado no chão para nunca flutuar)

  // 1. ESTRUTURAS ANATÔMICAS PRINCIPAIS EM CÉLULAS DE 30x30 BLOCOS (10 ARQUÉTIPOS VARIADOS)
  const bCellX = Math.floor(ix / 30);
  const bCellZ = Math.floor(iz / 30);
  const bSeed = hash2D(bCellX, bCellZ, seed + 2609);

  const centerBx = bCellX * 30 + 15 + Math.round((hash2D(bCellX, bCellZ, seed + 2621) - 0.5) * 4.0);
  const centerBz = bCellZ * 30 + 15 + Math.round((hash2D(bCellX, bCellZ, seed + 2633) - 0.5) * 4.0);
  const dx = ix - centerBx;
  const dz = iz - centerBz;
  const distSq = dx * dx + dz * dz;

  if (bSeed > 0.08 && distSq <= 156.25) {
    // Coordenadas locais rotacionadas (rx, dy, rz) para orientação 360° natural
    const rot = hash2D(bCellX, bCellZ, seed + 2647) * Math.PI * 2.0;
    const cosA = Math.cos(rot);
    const sinA = Math.sin(rot);
    const scale = 0.90 + hash2D(bCellX, bCellZ, seed + 2659) * 0.22;
    const rx = (dx * cosA - dz * sinA) / scale;
    const rz = (dx * sinA + dz * cosA) / scale;
    const sy = dy / scale;
    const absRx = Math.abs(rx);

    const archetype = Math.floor(hash2D(bCellX, bCellZ, seed + 2671) * 10) % 10;

    if (archetype === 0) {
      // 0: Caveira Gigante de Behemoth com Chifres Recurvados, Órbitas Oculares, Cavidade Nasal e Presas
      if (sy >= -2.0 && sy <= 13.0 && absRx <= 10.5 && Math.abs(rz) <= 10.5) {
        // Dois chifres ósseos recurvados saindo das têmporas
        if (sy >= 4.0 && absRx >= 3.2 && absRx <= 10.2 && rz >= -4.5 && rz <= 5.5) {
          const hs = Math.max(0.0, Math.min(1.0, (absRx - 3.6) / 6.0));
          const hornY = 5.2 + hs * hs * 5.8;
          const hornZ = -1.8 + Math.sin(hs * Math.PI * 0.85) * 4.2;
          const hornRad = 1.95 * (1.0 - hs * 0.58);
          if (Math.hypot(sy - hornY, rz - hornZ) <= hornRad) {
            return BlockType.PETRIFIED_BONE;
          }
        }
        // Cavidades vazias: órbitas oculares, abertura nasal e câmara craniana oca
        const inEyeSocket = Math.hypot(absRx - 3.3, sy - 4.8, rz - 2.6) <= 2.05;
        const inNasalHole = Math.hypot(absRx * 1.2, sy - 2.6, rz - 6.8) <= 1.75;
        const inBrainHollow = Math.hypot(rx / 3.8, (sy - 3.2) / 3.5, (rz + 1.4) / 4.2) < 1.0;
        if (!inEyeSocket && !inNasalHole && !inBrainHollow) {
          // Abóbada craniana + arcada zigomática + focinho superior
          const craniumNorm = Math.hypot(rx / 5.6, (sy - 3.6) / 5.2, (rz + 1.2) / 5.8);
          const snoutNorm =
            rz >= 0.0 && rz <= 7.8 && sy >= 0.2 && sy <= 5.2
              ? Math.hypot(rx / (4.4 - rz * 0.22), (sy - (2.6 - rz * 0.12)) / 2.6)
              : 99.0;
          if (craniumNorm <= 1.0 || snoutNorm <= 1.0) {
            return BlockType.PETRIFIED_BONE;
          }
          // Presas superiores cravadas no solo
          if (rz >= 2.5 && rz <= 7.5 && sy >= -1.8 && sy <= 1.2 && absRx >= 2.2 && absRx <= 3.9) {
            if (Math.abs(Math.sin(rz * 1.65)) > 0.45) {
              return BlockType.PETRIFIED_BONE;
            }
          }
        }
      }
    } else if (archetype === 1) {
      // 1: Caixa Torácica Colossal com Coluna Vertebral Arqueada, Espinhas Dorsais e 5 Pares de Costelas
      if (sy >= -2.0 && sy <= 13.5 && absRx <= 9.8 && Math.abs(rz) <= 10.8) {
        const spineY = 7.8 + Math.cos(rz * 0.16) * 2.0 - rz * 0.10;
        // Coluna vertebral central + processos espinhosos dorsais a cada 3 blocos
        if (Math.abs(rz) <= 9.8) {
          const dSpine = Math.hypot(rx, sy - spineY);
          if (dSpine <= 1.45) {
            return BlockType.PETRIFIED_BONE;
          }
          const isVertebraCrest = Math.abs(((rz + 12.0) % 3.0) - 1.5) <= 0.72;
          if (isVertebraCrest && absRx <= 0.85 && sy >= spineY && sy <= spineY + 2.8) {
            return BlockType.PETRIFIED_BONE;
          }
        }
        // 5 pares de costelas gigantes arqueando da coluna vertebral até o chão em ambos os lados
        for (let rIdx = -2; rIdx <= 2; rIdx++) {
          const ribZ = rIdx * 3.8;
          if (Math.abs(rz - ribZ) <= 1.12 && sy <= spineY + 0.5) {
            const u = Math.max(0.0, Math.min(1.0, (sy + 1.5) / Math.max(4.0, spineY + 1.5)));
            const ribWidth = (8.2 - Math.abs(rIdx) * 0.65) * Math.sin(u * Math.PI * 0.76 + 0.18);
            if (Math.abs(absRx - ribWidth) <= 1.25 && (u < 0.92 || absRx <= 3.5)) {
              return BlockType.PETRIFIED_BONE;
            }
          }
        }
      }
    } else if (archetype === 2) {
      // 2: Caveira Alongada de Dragão / Leviatã Réptil com Cristas Occipitais e Mandíbula Entreaberta
      if (sy >= -2.0 && sy <= 11.0 && absRx <= 8.5 && Math.abs(rz) <= 11.0) {
        // Cristas ósseas traseiras varridas para trás (rz = -10.5 .. -2.5)
        if (rz >= -10.5 && rz <= -2.0 && absRx >= 2.2 && absRx <= 6.8 && sy >= 3.0) {
          const cs = (-2.0 - rz) / 8.5;
          const crestX = 3.0 + cs * 2.8;
          const crestY = 4.8 + cs * 4.5;
          if (Math.hypot(absRx - crestX, sy - crestY) <= 1.45 * (1.0 - cs * 0.35)) {
            return BlockType.PETRIFIED_BONE;
          }
        }
        const inDragonEye = Math.hypot((absRx - 3.1) * 1.1, sy - 4.4, (rz + 0.4) * 0.85) <= 1.75;
        const inNostril = Math.hypot(absRx - 1.3, sy - 2.6, rz - 7.8) <= 1.15;
        const inSkullCavity = Math.hypot(rx / 3.4, (sy - 3.0) / 2.8, (rz - 1.0) / 5.8) < 1.0;
        if (!inDragonEye && !inNostril && !inSkullCavity) {
          if (rz >= -5.5 && rz <= 9.6 && sy >= 0.6 && sy <= 7.2) {
            const uZ = (rz + 5.5) / 15.1; // 0 na nuca, 1 na ponta do focinho
            const halfW = 4.8 * (1.0 - uZ * 0.52);
            const topH = 6.6 * (1.0 - uZ * 0.45);
            if (Math.hypot(rx / halfW, (sy - topH * 0.48) / (topH * 0.52)) <= 1.0) {
              return BlockType.PETRIFIED_BONE;
            }
          }
          // Fileira de presas serrilhadas e mandíbula inferior cravada na terra
          if (rz >= -2.0 && rz <= 9.0) {
            const jawW = 4.2 * (1.0 - ((rz + 2.0) / 12.0) * 0.52);
            if (Math.abs(absRx - jawW) <= 1.05) {
              if (sy >= -1.8 && sy <= 0.4) return BlockType.PETRIFIED_BONE;
              if (sy > 0.4 && sy <= 2.0 && Math.abs(Math.sin(rz * 2.1)) > 0.52) {
                return BlockType.PETRIFIED_BONE;
              }
            }
          }
        }
      }
    } else if (archetype === 3) {
      // 3: Esqueleto Articulado de Serpente/Leviatã Enrolado em "S" (Crânio + Vértebras + Costelas)
      if (sy >= -2.0 && sy <= 9.5 && absRx <= 10.5 && Math.abs(rz) <= 11.2) {
        const curveX = Math.sin(rz * 0.28) * 3.8;
        const curveY = 2.4 + Math.cos(rz * 0.24) * 1.5;
        const lx = rx - curveX;
        // Crânio da serpente na extremidade frontal (rz = 5.5 .. 10.5)
        if (rz >= 5.2 && rz <= 10.6) {
          const headEye = Math.hypot(Math.abs(lx) - 2.1, sy - (curveY + 2.2), rz - 7.4) <= 1.25;
          const headHollow = Math.hypot(lx / 2.2, (sy - (curveY + 1.4)) / 1.8, (rz - 7.6) / 2.0) < 1.0;
          if (!headEye && !headHollow) {
            if (Math.hypot(lx / 3.3, (sy - (curveY + 1.6)) / 2.8, (rz - 7.8) / 2.8) <= 1.0) {
              return BlockType.PETRIFIED_BONE;
            }
          }
        }
        // Coluna vertebral sinuosa e costelas laterais (rz = -10.5 .. 5.8)
        if (rz >= -10.5 && rz <= 5.8) {
          const taper = Math.max(0.35, (rz + 11.5) / 17.5);
          if (Math.hypot(lx, sy - curveY) <= 1.35 * taper) {
            return BlockType.PETRIFIED_BONE;
          }
          // Espinhas vertebrais e costelas a cada 2.8 blocos
          if (Math.abs(((rz + 14.0) % 2.8) - 1.4) <= 0.85) {
            if (Math.abs(lx) <= 0.7 && sy >= curveY && sy <= curveY + 2.4 * taper) {
              return BlockType.PETRIFIED_BONE;
            }
            const ribSpan = 4.6 * taper;
            if (sy <= curveY + 0.4 && Math.abs(Math.abs(lx) - ribSpan) <= 1.05) {
              return BlockType.PETRIFIED_BONE;
            }
          }
        }
      }
    } else if (archetype === 4) {
      // 4: Esqueleto de Titã Semi-Enterrado (Crânio Humanoide Gigante, Clavículas, Caixa Torácica e Úmero)
      if (sy >= -2.0 && sy <= 11.0 && absRx <= 10.5 && Math.abs(rz) <= 10.5) {
        // Crânio humanoide inclinado (rz = -9.5 .. -1.5)
        if (rz >= -9.5 && rz <= -1.2 && absRx <= 5.0 && sy <= 9.8) {
          const eyeHole = Math.hypot(absRx - 1.75, sy - 4.8, rz + 2.2) <= 1.35;
          const noseHole = Math.hypot(rx * 1.3, sy - 2.8, rz + 1.6) <= 1.15;
          const skullInside = Math.hypot(rx / 3.1, (sy - 4.6) / 3.2, (rz + 5.2) / 3.2) < 1.0;
          if (!eyeHole && !noseHole && !skullInside) {
            const dome = Math.hypot(rx / 4.3, (sy - 4.8) / 4.4, (rz + 5.2) / 4.3) <= 1.0;
            const jaw = absRx <= 2.9 && sy >= 0.0 && sy <= 3.6 && rz >= -3.8 && rz <= -1.4;
            if (dome || jaw) return BlockType.PETRIFIED_BONE;
          }
        }
        // Clavículas largas (rz = -0.5 .. 1.5)
        if (Math.abs(rz - 0.5) <= 1.1 && absRx <= 7.8 && Math.abs(sy - 2.4) <= 1.15) {
          return BlockType.PETRIFIED_BONE;
        }
        // Esterno e costelas semi-enterradas do Titã (rz = 1.5 .. 9.0)
        if (rz >= 1.2 && rz <= 9.0 && absRx <= 6.8 && sy <= 5.6) {
          if (absRx <= 1.2 && Math.abs(sy - 4.2) <= 1.05) {
            return BlockType.PETRIFIED_BONE; // Esterno central
          }
          if (Math.abs(((rz - 1.2) % 2.6) - 1.3) <= 0.85) {
            const u = Math.max(0.0, Math.min(1.0, (sy + 1.0) / 5.4));
            const rSpan = 5.8 * Math.sin(u * Math.PI * 0.72 + 0.25);
            if (Math.abs(absRx - rSpan) <= 1.15) return BlockType.PETRIFIED_BONE;
          }
        }
        // Osso do braço (úmero gigante) estendido ao lado
        const { dist: armDist } = distToSegment3D(absRx, sy, rz, 6.8, 2.0, 1.0, 9.2, 0.2, 8.5);
        if (armDist <= 1.35) return BlockType.PETRIFIED_BONE;
      }
    } else if (archetype === 5) {
      // 5: Pélvis / Osso Ilíaco Colossal com Forames Obturados e Dois Fêmures Gigantes Articulados
      if (sy >= -2.0 && sy <= 10.5 && absRx <= 10.2 && Math.abs(rz) <= 10.5) {
        // Asas ilíacas da pélvis e sacro central (rz = -5.5 .. 0.8)
        if (rz >= -5.5 && rz <= 0.8 && sy <= 9.2) {
          const obturatorHole = Math.hypot((absRx - 4.6) * 0.85, (sy - 3.6) * 0.9, rz + 2.2) <= 1.85;
          const pelvicCanal = Math.hypot(rx / 2.2, (sy - 3.2) / 2.4, (rz + 2.2) / 2.5) <= 1.0;
          if (!obturatorHole && !pelvicCanal) {
            const wing = Math.hypot((absRx - 4.2) / 4.2, (sy - 4.2) / 4.4, (rz + 2.2) / 2.4) <= 1.0;
            const sacrum = absRx <= 2.4 && Math.abs(sy - 4.5) <= 2.2 && Math.abs(rz + 2.4) <= 1.8;
            if (wing || sacrum) return BlockType.PETRIFIED_BONE;
          }
        }
        // Dois fêmures gigantes articulados projetando-se para a frente com côndilos nas pontas
        const { dist: femDist, t: femT } = distToSegment3D(absRx, sy, rz, 4.8, 2.2, 0.2, 7.2, 0.8, 9.2);
        const femRad = femT < 0.16 || femT > 0.84 ? 2.05 : 1.35;
        if (femDist <= femRad) return BlockType.PETRIFIED_BONE;
      }
    } else if (archetype === 6) {
      // 6: Mandíbula Inferior Monumental Cravada no Solo com Presas Caninas Gigantes
      if (sy >= -2.0 && sy <= 14.0 && absRx <= 9.8 && Math.abs(rz) <= 10.2) {
        // Dois ramos da mandíbula em "V" subindo do solo (rz = -8.5, sy = -0.5) até a sínfise do queixo (rz = 5.5, sy = 5.8)
        const { dist: jawDist, t: jawT } = distToSegment3D(absRx, sy, rz, 7.2, -0.5, -8.2, 0.8, 5.8, 5.5);
        if (jawDist <= 1.75) {
          return BlockType.PETRIFIED_BONE;
        }
        // Dentes molares ao longo dos ramos da mandíbula
        if (jawT > 0.15 && jawT < 0.82) {
          const toothX = 7.2 + (0.8 - 7.2) * jawT;
          const toothY = -0.5 + (5.8 - -0.5) * jawT + 2.2;
          const toothZ = -8.2 + (5.5 - -8.2) * jawT;
          if (Math.hypot(absRx - toothX, sy - toothY, rz - toothZ) <= 1.2 && Math.abs(Math.sin(jawT * 18.0)) > 0.45) {
            return BlockType.PETRIFIED_BONE;
          }
        }
        // Duas presas caninas colossais recurvadas na ponta da mandíbula (sy = 5.5 .. 13.2)
        if (sy >= 4.8 && rz >= 2.5 && rz <= 8.5 && absRx <= 4.8) {
          const ts = Math.max(0.0, Math.min(1.0, (sy - 5.2) / 7.8));
          const tuskX = 2.0 + ts * 1.4;
          const tuskZ = 5.5 + Math.sin(ts * Math.PI * 0.75) * 2.2 - ts * 1.2;
          const tuskRad = 1.65 * (1.0 - ts * 0.55);
          if (Math.hypot(absRx - tuskX, rz - tuskZ) <= tuskRad) {
            return BlockType.PETRIFIED_BONE;
          }
        }
      }
    } else if (archetype === 7) {
      // 7: Cadeia de Vértebras Gigantes Desarticuladas com Canal Neural Oco e Processos Espinhosos
      if (sy >= -2.0 && sy <= 11.5 && absRx <= 10.2 && Math.abs(rz) <= 10.2) {
        const verts: ReadonlyArray<readonly [number, number, number, number]> = [
          [-3.2, -4.0, 0.2, 1.05],
          [3.6, 1.2, -0.5, 0.95],
          [-2.0, 6.2, 0.8, 0.90],
        ];
        for (let i = 0; i < verts.length; i++) {
          const [vx, vz, vAng, vSc] = verts[i];
          const ldx = (rx - vx) / vSc;
          const ldz = (rz - vz) / vSc;
          const ldy = sy / vSc;
          const c = Math.cos(vAng);
          const s = Math.sin(vAng);
          const ux = ldx * c - ldz * s;
          const uz = ldx * s + ldz * c;
          if (Math.abs(uz) <= 1.8) {
            const rCentrum = Math.hypot(ux, ldy - 2.2);
            // Corpo vertebral com canal neural oco no centro
            if (rCentrum >= 1.25 && rCentrum <= 3.1) {
              return BlockType.PETRIFIED_BONE;
            }
            // Asas transversas laterais
            if (Math.abs(ux) >= 2.5 && Math.abs(ux) <= 5.8 && Math.abs(ldy - 2.6) <= 1.05) {
              return BlockType.PETRIFIED_BONE;
            }
            // Espinha neural dorsal alta
            if (Math.abs(ux) <= 0.95 && ldy >= 4.2 && ldy <= 10.2) {
              return BlockType.PETRIFIED_BONE;
            }
          }
        }
      }
    } else if (archetype === 8) {
      // 8: Fêmures Colossais Cruzados com Epífises Articulares e Escápula Gigante
      if (sy >= -2.0 && sy <= 8.5 && absRx <= 10.5 && Math.abs(rz) <= 10.5) {
        // Fêmur 1 (diagonal no chão com juntas duplas nas pontas)
        const { dist: b1Dist, t: b1T } = distToSegment3D(rx, sy, rz, -7.8, 0.8, -6.8, 7.8, 1.8, 6.8);
        const b1Rad = b1T < 0.14 || b1T > 0.86 ? 2.35 : 1.42;
        if (b1Dist <= b1Rad) return BlockType.PETRIFIED_BONE;

        // Fêmur/Úmero 2 cruzado por cima do Fêmur 1
        const { dist: b2Dist, t: b2T } = distToSegment3D(rx, sy, rz, -6.8, 4.2, 6.2, 6.8, -0.4, -6.2);
        const b2Rad = b2T < 0.15 || b2T > 0.85 ? 2.2 : 1.35;
        if (b2Dist <= b2Rad) return BlockType.PETRIFIED_BONE;

        // Escápula triangular (omoplata) semi-enterrada ao lado
        if (rx >= -9.2 && rx <= -2.5 && rz >= 1.5 && rz <= 8.5 && sy <= 5.2) {
          const planeDist = Math.abs(sy - (1.2 + (rx + 9.2) * 0.35 + (rz - 1.5) * 0.22));
          if (planeDist <= 0.95 && rx + rz <= 1.5) {
            return BlockType.PETRIFIED_BONE;
          }
        }
      }
    } else {
      // 9: Caveira de Fera Cíclope / Mamute Infernal com Duas Presas Colossais Recurvadas
      if (sy >= -2.0 && sy <= 13.5 && absRx <= 9.8 && Math.abs(rz) <= 10.8) {
        // Duas presas colossais recurvadas para a frente e para cima (rz = 1.0 .. 10.2)
        if (rz >= 0.8 && rz <= 10.4 && absRx >= 2.2 && absRx <= 7.8 && sy >= -0.5 && sy <= 12.5) {
          const ts = (rz - 1.0) / 9.0; // 0 na base do crânio -> 1 na ponta recurvada
          const tuskX = 3.6 + ts * 2.4;
          const tuskY = 2.2 - Math.sin(ts * Math.PI * 0.55) * 1.8 + ts * ts * 9.8;
          const tuskRad = 1.85 * (1.0 - ts * 0.52);
          if (Math.hypot(absRx - tuskX, sy - tuskY) <= tuskRad) {
            return BlockType.PETRIFIED_BONE;
          }
        }
        // Crânio abobadado alto com órbita central única de Cíclope
        const cyclopsEye = Math.hypot(rx, sy - 6.4, rz - 1.2) <= 2.45;
        const mawHollow = Math.hypot(rx / 2.8, (sy - 1.2) / 2.2, (rz - 1.5) / 2.6) <= 1.0;
        const innerSkull = Math.hypot(rx / 3.8, (sy - 4.8) / 4.2, (rz + 2.8) / 3.8) < 1.0;
        if (!cyclopsEye && !mawHollow && !innerSkull) {
          if (Math.hypot(rx / 5.4, (sy - 4.8) / 6.0, (rz + 2.4) / 5.2) <= 1.0) {
            return BlockType.PETRIFIED_BONE;
          }
        }
      }
    }
  }

  // 2. PEDAÇOS MENORES DE OSSOS ESPALHADOS PELO BIOMA (Costelas Avulsas, Juntas, Pequenos Crânios e Espinhos)
  if (distSq > 132.0 && dy <= 7) {
    const fCellX = Math.floor(ix / 10);
    const fCellZ = Math.floor(iz / 10);
    const fSeed = hash2D(fCellX, fCellZ, seed + 2713);
    if (fSeed > 0.68) {
      const fcx = fCellX * 10 + 5;
      const fcz = fCellZ * 10 + 5;
      const fdx = ix - fcx;
      const fdz = iz - fcz;
      if (fdx * fdx + fdz * fdz <= 14.5) {
        const fType = Math.floor(fSeed * 40) % 4;
        if (fType === 0) {
          // Costela quebrada avulsa arqueando para fora da terra
          const u = Math.max(0.0, Math.min(1.0, (dy + 1.0) / 6.5));
          const archX = Math.sin(u * Math.PI * 0.78) * 2.8 - 1.0;
          if (Math.abs(fdx - archX) <= 0.95 && Math.abs(fdz) <= 0.95 && dy <= 5) {
            return BlockType.PETRIFIED_BONE;
          }
        } else if (fType === 1) {
          // Epífise / junta óssea semi-enterrada
          if (
            dy <= 3 &&
            (Math.hypot(fdx - 0.9, dy - 1.0, fdz) <= 1.45 || Math.hypot(fdx + 0.9, dy - 0.8, fdz) <= 1.35)
          ) {
            return BlockType.PETRIFIED_BONE;
          }
        } else if (fType === 2) {
          // Pequena caveira de criatura semi-enterrada com órbitas vazias
          const smEye = Math.hypot(Math.abs(fdx) - 1.2, dy - 1.8, fdz - 1.4) <= 0.85;
          if (!smEye && Math.hypot(fdx / 2.4, (dy - 1.2) / 2.4, fdz / 2.6) <= 1.0) {
            return BlockType.PETRIFIED_BONE;
          }
        } else {
          // Espinho vertebral inclinado cravado no chão
          const { dist: spDist } = distToSegment3D(fdx, dy, fdz, -1.2, -1.0, -0.8, 1.5, 5.2, 1.0);
          if (spDist <= 1.05) {
            return BlockType.PETRIFIED_BONE;
          }
        }
      }
    }
  }

  return 0;
}

export function getAbyssalTreeForCell(
  cellX: number,
  cellZ: number,
  seed: number
): AbyssalTreeDescriptor | null {
  ensureInfernoSeedCache(seed);
  const key = ((cellX + 8192) << 14) | ((cellZ + 8192) & 0x3fff);
  const cached = abyssalTreeCellCache.get(key);
  if (cached !== undefined) return cached;
  if (abyssalTreeCellCache.size > 4096) {
    abyssalTreeCellCache.clear();
  }

  const cellSeed = hash2D(cellX, cellZ, seed + 1777);
  if (cellSeed <= 0.24) {
    abyssalTreeCellCache.set(key, null);
    return null;
  }

  // Centro (5..8) dentro da célula 14x14 garante que toda a copa (raio <= 4.15) fique 100% contida na célula
  const jx = Math.floor(hash2D(cellX, cellZ, seed + 1783) * 4); // 0..3
  const jz = Math.floor(hash2D(cellX, cellZ, seed + 1789) * 4); // 0..3
  const centerX = cellX * 14 + 5 + jx;
  const centerZ = cellZ * 14 + 5 + jz;
  const treeH = 10 + Math.floor(cellSeed * 6); // 10..15 blocos de altura
  const leanX = (hash2D(cellX, cellZ, seed + 1793) - 0.5) * 1.15;
  const leanZ = (hash2D(cellX, cellZ, seed + 1801) - 0.5) * 1.15;
  const topCx = centerX + leanX * 0.88;
  const topCz = centerZ + leanZ * 0.88;

  const baseAngle = cellSeed * Math.PI * 2.0;
  const a0 = baseAngle + 0.20;
  const a1 = baseAngle + Math.PI * 0.5 - 0.16;
  const a2 = baseAngle + Math.PI + 0.20;
  const a3 = baseAngle + Math.PI * 1.5 - 0.16;

  const bCos0 = Math.cos(a0), bSin0 = Math.sin(a0);
  const bCos1 = Math.cos(a1), bSin1 = Math.sin(a1);
  const bCos2 = Math.cos(a2), bSin2 = Math.sin(a2);
  const bCos3 = Math.cos(a3), bSin3 = Math.sin(a3);

  const desc: AbyssalTreeDescriptor = {
    centerX,
    centerZ,
    treeH,
    leanX,
    leanZ,
    topCx,
    topCz,
    bCos0,
    bSin0,
    bCos1,
    bSin1,
    bCos2,
    bSin2,
    bCos3,
    bSin3,
    lobeCx0: topCx + bCos0 * 2.15,
    lobeCz0: topCz + bSin0 * 2.15,
    lobeCx1: topCx + bCos1 * 2.15,
    lobeCz1: topCz + bSin1 * 2.15,
    lobeCx2: topCx + bCos2 * 2.15,
    lobeCz2: topCz + bSin2 * 2.15,
    lobeCx3: topCx + bCos3 * 2.15,
    lobeCz3: topCz + bSin3 * 2.15,
  };

  abyssalTreeCellCache.set(key, desc);
  return desc;
}

/**
 * Avalia em O(1) (1 única célula 14x14 cacheada, zero chamadas trigonométricas por voxel)
 * a geometria 3D natural das Árvores Abissais:
 * - Raízes orgânicas na base
 * - Tronco natural levemente sinuoso em Tronco Abissal (marrom-esverdeado com fissuras pequenas esmeralda)
 * - Galhos superiores sustentando a copa
 * - Copa exuberante multi-lobada com folhagens densas e pendentes em Copa Abissal
 */
export function evaluateAbyssalTreeVoxel(
  wx: number,
  displayY: number,
  wz: number,
  surfY: number,
  seed: number,
  precomputedTree?: AbyssalTreeDescriptor | null
): number {
  const dy = displayY - surfY;
  if (dy < 1 || dy > 17) return 0;

  const tree =
    precomputedTree !== undefined
      ? precomputedTree
      : getAbyssalTreeForCell(Math.floor(wx / 14), Math.floor(wz / 14), seed);
  if (!tree || dy > tree.treeH + 2) return 0;

  const dx0 = wx - tree.centerX;
  const dz0 = wz - tree.centerZ;
  const distSq0 = dx0 * dx0 + dz0 * dz0;
  if (distSq0 > 18.5) return 0;

  // Curva suave algébrica do tronco (sem Math.sin por voxel)
  const hNorm = dy / tree.treeH;
  const curveFactor = hNorm * (1.65 - 0.65 * hNorm);
  const trunkCx = tree.centerX + tree.leanX * curveFactor;
  const trunkCz = tree.centerZ + tree.leanZ * curveFactor;

  // 1. Tronco principal orgânico e raízes naturais na base
  if (dy <= tree.treeH - 2) {
    const dxT = wx - trunkCx;
    const dzT = wz - trunkCz;
    const distSqT = dxT * dxT + dzT * dzT;
    const maxTrunkRadSq = dy === 1 ? 0.85 : dy === 2 && tree.treeH >= 13 ? 0.62 : 0.42;
    if (distSqT <= maxTrunkRadSq) {
      return BlockType.ABYSSAL_TRUNK;
    }

    // Raízes orgânicas apoiadas no solo (dy = 1..2)
    if (dy <= 2 && distSq0 <= 2.35) {
      const absDx = Math.abs(dx0);
      const absDz = Math.abs(dz0);
      const maxReach = dy === 1 ? 1.48 : 1.08;
      if ((absDx <= 0.58 && absDz <= maxReach) || (absDz <= 0.58 && absDx <= maxReach)) {
        return BlockType.ABYSSAL_TRUNK;
      }
    }
  }

  // 2. Galhos superiores e Copa Abissal Exuberante
  const canopyMinY = tree.treeH - 5;
  if (dy < canopyMinY) return 0;

  const dxC = wx - tree.topCx;
  const dzC = wz - tree.topCz;
  const distSqC = dxC * dxC + dzC * dzC;

  // Galhos internos sustentando a copa (dy = treeH - 4 .. treeH - 2, zero chamadas Math.hypot)
  if (dy >= tree.treeH - 4 && dy <= tree.treeH - 2 && distSqC <= 6.25) {
    const reach = 0.65 + (dy - (tree.treeH - 4)) * 0.72;
    const bx0 = dxC - tree.bCos0 * reach, bz0 = dzC - tree.bSin0 * reach;
    if (bx0 * bx0 + bz0 * bz0 <= 0.4225) return BlockType.ABYSSAL_TRUNK;
    const bx1 = dxC - tree.bCos1 * reach, bz1 = dzC - tree.bSin1 * reach;
    if (bx1 * bx1 + bz1 * bz1 <= 0.4225) return BlockType.ABYSSAL_TRUNK;
    const bx2 = dxC - tree.bCos2 * reach, bz2 = dzC - tree.bSin2 * reach;
    if (bx2 * bx2 + bz2 * bz2 <= 0.4225) return BlockType.ABYSSAL_TRUNK;
    const bx3 = dxC - tree.bCos3 * reach, bz3 = dzC - tree.bSin3 * reach;
    if (bx3 * bx3 + bz3 * bz3 <= 0.4225) return BlockType.ABYSSAL_TRUNK;
  }

  // 3. Domo central volumoso + 4 lóbulos exuberantes pré-calculados
  const dyC = dy - (tree.treeH - 1.2);
  const nCrown = (((wx * 73856093) ^ (displayY * 19349663) ^ (wz * 83492791)) & 0xff) * 0.0009 - 0.115;

  if (distSqC * 0.068 + dyC * dyC * 0.125 + nCrown <= 1.0) {
    return BlockType.ABYSSAL_CANOPY;
  }

  const ldy0 = dy - (tree.treeH - 1.8);
  const ldy0Sq = ldy0 * ldy0 * 0.24;
  const ldx0 = wx - tree.lobeCx0, ldz0 = wz - tree.lobeCz0;
  if ((ldx0 * ldx0 + ldz0 * ldz0) * 0.16 + ldy0Sq + nCrown <= 1.0) return BlockType.ABYSSAL_CANOPY;

  const ldx2 = wx - tree.lobeCx2, ldz2 = wz - tree.lobeCz2;
  if ((ldx2 * ldx2 + ldz2 * ldz2) * 0.16 + ldy0Sq + nCrown <= 1.0) return BlockType.ABYSSAL_CANOPY;

  const ldy1 = dy - (tree.treeH - 1.35);
  const ldy1Sq = ldy1 * ldy1 * 0.24;
  const ldx1 = wx - tree.lobeCx1, ldz1 = wz - tree.lobeCz1;
  if ((ldx1 * ldx1 + ldz1 * ldz1) * 0.16 + ldy1Sq + nCrown <= 1.0) return BlockType.ABYSSAL_CANOPY;

  const ldx3 = wx - tree.lobeCx3, ldz3 = wz - tree.lobeCz3;
  if ((ldx3 * ldx3 + ldz3 * ldz3) * 0.16 + ldy1Sq + nCrown <= 1.0) return BlockType.ABYSSAL_CANOPY;

  // Folhagens pendentes na borda externa da copa
  if (dy >= tree.treeH - 5 && dy <= tree.treeH - 2 && distSqC >= 5.5 && distSqC <= 15.2) {
    const hangBits = ((wx * 19349663) ^ (wz * 83492791)) & 3;
    if (hangBits === 0 || (hangBits === 1 && dy >= tree.treeH - 4)) {
      return BlockType.ABYSSAL_CANOPY;
    }
  }

  return 0;
}
