import { BlockType } from '../BlockRegistry';
import { getWorldSeed } from '../seed';
import {
  INFERNO_CONFIG,
  InfernoIslandDescriptor,
} from './InfernoConstantsAndBiomes';
import {
  fbm2D,
  hash2D,
  smoothstep,
  valueNoise2D,
} from './InfernoNoiseAndIslands';
import {
  evaluateCentralIslandMesaHeight,
  evaluateSkullSovereignMountainHeight,
  getCentralStructureForCell,
} from './CentralIslandStructures';

/**
 * Avalia as bacias dos Lagos de Líquido de Enxofre (SULFUR_LIQUID) no bioma Pântano de Enxofre (pantano_de_enxofre).
 * Retorna:
 * - lakeDepth: 0 se em terra firme (Crosta Sulfurosa / Rocha Fumegante), ou 1..4 blocos de profundidade de líquido
 * - nearShore: true se na margem plana imediata ao redor do lago (para garantir nível horizontal perfeito do lago)
 * - dryRiseFactor: fator [0..1] para elevação suave da terra firme entre os lagos
 */
export function evaluateSulfurSwampLakeAt(
  ix: number,
  iz: number,
  seed: number
): { lakeDepth: number; nearShore: boolean; dryRiseFactor: number } {
  const warpX = (fbm2D(ix, iz, 0.026, 2, seed + 1601) - 0.5) * 14.0;
  const warpZ = (fbm2D(ix, iz, 0.026, 2, seed + 1607) - 0.5) * 14.0;
  const wx = ix + warpX;
  const wz = iz + warpZ;

  // 1. Bacias orgânicas de lagos sulfurosos interconectados (lagoas sinuosas e caldeiras)
  const nMacro = fbm2D(wx, wz, 0.017, 2, seed + 1613);
  const nMid = valueNoise2D(wx * 0.036, wz * 0.036, seed + 1621);
  let maxLakeStrength = Math.max(0.0, (nMacro * 0.68 + nMid * 0.32 - 0.50) / 0.36);

  // 2. Lagos de Enxofre dedicados em grade de 38x38 blocos (Lagos grandes, médios e lagoas gêmeas)
  const lCellX = Math.floor(ix / 38);
  const lCellZ = Math.floor(iz / 38);
  let inCellRim = false;
  for (let oz = -1; oz <= 1; oz++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = lCellX + ox;
      const cz = lCellZ + oz;
      const lSeed = hash2D(cx, cz, seed + 1627);
      if (lSeed > 0.16) {
        const centerLx = cx * 38 + 19 + (hash2D(cx, cz, seed + 1637) - 0.5) * 10.0;
        const centerLz = cz * 38 + 19 + (hash2D(cx, cz, seed + 1649) - 0.5) * 10.0;
        const ang = hash2D(cx, cz, seed + 1657) * Math.PI * 2.0;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const dx = wx - centerLx;
        const dz = wz - centerLz;
        const rx = dx * cosA - dz * sinA;
        const rz = dx * sinA + dz * cosA;
        const radX = 9.5 + hash2D(cx, cz, seed + 1663) * 7.5; // 9.5 .. 17.0 blocos de raio
        const radZ = 7.5 + hash2D(cx, cz, seed + 1669) * 6.5; // 7.5 .. 14.0 blocos de raio
        const ellipDist = Math.hypot(rx / radX, rz / radZ);
        if (ellipDist < 1.0) {
          const cellStrength = 1.0 - ellipDist;
          if (cellStrength > maxLakeStrength) {
            maxLakeStrength = cellStrength;
          }
        } else if (ellipDist <= 1.24) {
          inCellRim = true;
        }
      }
    }
  }

  if (maxLakeStrength > 0.02) {
    const depth = Math.min(4, Math.max(1, Math.ceil(maxLakeStrength * 4.2)));
    return { lakeDepth: depth, nearShore: true, dryRiseFactor: 0.0 };
  }

  const rawSwamp = nMacro * 0.68 + nMid * 0.32;
  const nearShore = inCellRim || rawSwamp >= 0.42;
  const dryRiseFactor = nearShore ? 0.0 : Math.min(1.0, (0.42 - rawSwamp) / 0.26);
  return { lakeDepth: 0, nearShore, dryRiseFactor };
}

/**
 * Calcula a posição determinística do Grande Lago de Sangue central e da Montanha de Corpos
 * em cada ilha do bioma Ermos de Areia Sangrenta.
 */
export function getGreatBloodLakeCenterForIsland(
  island: InfernoIslandDescriptor,
  seed: number = getWorldSeed()
): { lx: number; lz: number } {
  const ox = Math.round((hash2D(island.cellX, island.cellZ, seed + 4801) - 0.5) * 10.0);
  const oz = Math.round((hash2D(island.cellX, island.cellZ, seed + 4813) - 0.5) * 10.0);
  return {
    lx: Math.round(island.centerX) + ox,
    lz: Math.round(island.centerZ) + oz,
  };
}

/**
 * Avalia em O(1) as bacias dos Lagos de Sangue (BlockType.BLOOD) e a Pilha Gigante / Montanha Colossal de Corpos
 * (aumentada em 10x: ~50 blocos de diâmetro, até 28 blocos de altura e >7.000 blocos de partes de corpos empilhados)
 * no meio do Grande Lago de Sangue nos Ermos de Areia Sangrenta.
 * Garante contenção estrita longe das extremidades da ilha/bioma (dist <= 0.56 * baseRadius),
 * com margem sólida nivelada ao redor de cada lago para que nenhum bloco de sangue fique sem contenção.
 */
export function evaluateBloodSandLakeAt(
  ix: number,
  iz: number,
  island: InfernoIslandDescriptor | null,
  seed: number
): { lakeDepth: number; nearShore: boolean; dryRiseFactor: number; corpsePileHeight: number } {
  if (!island) {
    return { lakeDepth: 0, nearShore: false, dryRiseFactor: 1.0, corpsePileHeight: 0 };
  }

  const dxIsl = ix - island.centerX;
  const dzIsl = iz - island.centerZ;
  const distFromCenter = Math.hypot(dxIsl, dzIsl);
  const safeMaxLakeDist = island.baseRadius * 0.56;

  if (distFromCenter > safeMaxLakeDist + 8.0) {
    return { lakeDepth: 0, nearShore: false, dryRiseFactor: 1.0, corpsePileHeight: 0 };
  }

  // Atenuação suave de contenção nas bordas da zona segura para nunca tocar extremidades do terreno
  const fadeMargin = island.isMiniIsland ? 4.0 : 14.0;
  const innerSafeDist = Math.max(2.0, safeMaxLakeDist - fadeMargin);
  const edgeAtten =
    distFromCenter <= innerSafeDist
      ? 1.0
      : distFromCenter >= safeMaxLakeDist
        ? 0.0
        : 1.0 - smoothstep((distFromCenter - innerSafeDist) / fadeMargin);

  if (island.isMiniIsland) {
    const miniLakeRad = Math.max(5.0, island.baseRadius * 0.42);
    if (distFromCenter < miniLakeRad) {
      const strength = Math.min(1.0, (1.0 - distFromCenter / miniLakeRad) * 1.4) * edgeAtten;
      const depth = Math.min(3, Math.max(1, Math.ceil(strength * 3.0)));
      const pileH = distFromCenter <= 3.2 ? Math.max(1, Math.round((1.0 - distFromCenter / 3.2) * 4.0)) : 0;
      return { lakeDepth: depth, nearShore: true, dryRiseFactor: 0.0, corpsePileHeight: pileH };
    }
    const nearMiniShore = distFromCenter <= miniLakeRad + 2.5;
    return {
      lakeDepth: 0,
      nearShore: nearMiniShore,
      dryRiseFactor: nearMiniShore ? 0.0 : 0.45,
      corpsePileHeight: 0,
    };
  }

  // 1. Grande Lago de Sangue central + Montanha Colossal de Corpos (10x maior: ~50 blocos de diâmetro, até 28 blocos de altura!)
  const gLake = getGreatBloodLakeCenterForIsland(island, seed);
  const dxG = ix - gLake.lx;
  const dzG = iz - gLake.lz;
  const distGSq = dxG * dxG + dzG * dzG;

  let maxLakeStrength = 0.0;
  let inCellRim = false;
  let corpsePileHeight = 0;

  // greatLakeRad + 6.0 <= 67.5 (67.5^2 = 4556.25): evita atan2/sin/cos/noise fora do alcance do Grande Lago
  if (distGSq <= 4556.25) {
    const distG = Math.sqrt(distGSq);
    const angG = Math.atan2(dzG, dxG);
    const greatLakeRad =
      52.0 +
      4.2 * Math.sin(angG * 3.0 + island.phase1) +
      3.0 * Math.cos(angG * 5.0 - island.phase2) +
      (valueNoise2D(ix * 0.05, iz * 0.05, seed + 4823) - 0.5) * 4.5;

    if (distG < greatLakeRad) {
      maxLakeStrength = Math.min(1.0, (1.0 - distG / greatLakeRad) * 1.55) * edgeAtten;
      // No meio do Grande Lago de Sangue ergue-se a Montanha Colossal de Corpos (raio ~21..29 blocos, altura até 28 blocos, >7.000 blocos de corpos empilhados)
      if (distG <= 33.5) {
        const pileRad =
          24.5 +
          3.2 * Math.sin(angG * 3.0 - island.phase1) +
          2.4 * Math.cos(angG * 5.0 + island.phase2) +
          1.6 * Math.sin(angG * 7.0 + island.ledgePhase) +
          (fbm2D(ix, iz, 0.08, 2, seed + 4831) - 0.5) * 3.2;
        if (distG <= pileRad) {
          const normP = distG / pileRad;
          // Perfil de montanha colossal de corpos com encostas largas, cristas radiais e montes caóticos
          const mainMountain = Math.pow(Math.max(0.0, 1.0 - normP * normP), 0.88) * 24.5;
          const ridgeWave =
            Math.max(
              0.0,
              Math.sin(angG * 4.0 + island.phase1 * 0.7) * 0.6 +
                Math.cos(angG * 7.0 - island.phase2) * 0.4
            ) *
            (1.0 - normP) *
            4.5;
          const heapMacro =
            (fbm2D(ix, iz, 0.09, 2, seed + 4847) - 0.38) * 4.2 * (1.0 - normP * 0.45);
          const cragNoise = (valueNoise2D(ix * 0.28, iz * 0.28, seed + 4861) - 0.30) * 2.1;
          corpsePileHeight = Math.max(
            1,
            Math.min(28, Math.round(mainMountain + ridgeWave + heapMacro + cragNoise))
          );
        }
      }
      // Fast-path: no interior profundo do Grande Lago de Sangue a profundidade já é máxima (4 blocos)
      if (maxLakeStrength >= 0.76) {
        return { lakeDepth: 4, nearShore: true, dryRiseFactor: 0.0, corpsePileHeight };
      }
    } else if (distG <= greatLakeRad + 6.0) {
      inCellRim = true;
    }
  }

  const warpX = (fbm2D(ix, iz, 0.025, 2, seed + 4603) - 0.5) * 12.0;
  const warpZ = (fbm2D(ix, iz, 0.025, 2, seed + 4619) - 0.5) * 12.0;
  const wx = ix + warpX;
  const wz = iz + warpZ;

  // 2. Bacias orgânicas de lagos de sangue secundários
  const nMacro = fbm2D(wx, wz, 0.018, 2, seed + 4637);
  const nMid = valueNoise2D(wx * 0.038, wz * 0.038, seed + 4643);
  const macroLakeStrength = Math.max(0.0, (nMacro * 0.68 + nMid * 0.32 - 0.52) / 0.34) * edgeAtten;
  if (macroLakeStrength > maxLakeStrength) {
    maxLakeStrength = macroLakeStrength;
  }

  // 3. Lagos de Sangue dedicados em grade de 36x36 blocos (com descarte rápido por AABB antes de trigonometria)
  const lCellX = Math.floor(ix / 36);
  const lCellZ = Math.floor(iz / 36);
  const maxSafeCellDistSq = (safeMaxLakeDist - 14.0) * (safeMaxLakeDist - 14.0);
  for (let oz = -1; oz <= 1; oz++) {
    const cz = lCellZ + oz;
    const cellMidZ = cz * 36 + 18;
    if (Math.abs(wz - cellMidZ) > 24.5) continue;
    for (let ox = -1; ox <= 1; ox++) {
      const cx = lCellX + ox;
      const cellMidX = cx * 36 + 18;
      if (Math.abs(wx - cellMidX) > 24.5) continue;

      const lSeed = hash2D(cx, cz, seed + 4649);
      if (lSeed > 0.18) {
        const centerLx = cellMidX + (hash2D(cx, cz, seed + 4657) - 0.5) * 9.0;
        const centerLz = cellMidZ + (hash2D(cx, cz, seed + 4663) - 0.5) * 9.0;
        const dx = wx - centerLx;
        const dz = wz - centerLz;
        if (dx * dx + dz * dz > 368.64) continue; // > (15.0 * 1.28)^2

        const dIslX = centerLx - island.centerX;
        const dIslZ = centerLz - island.centerZ;
        if (dIslX * dIslX + dIslZ * dIslZ > maxSafeCellDistSq) continue;

        const ang = hash2D(cx, cz, seed + 4673) * Math.PI * 2.0;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const rx = dx * cosA - dz * sinA;
        const rz = dx * sinA + dz * cosA;
        const radX = 8.5 + hash2D(cx, cz, seed + 4679) * 6.5; // 8.5 .. 15.0 blocos de raio
        const radZ = 7.0 + hash2D(cx, cz, seed + 4691) * 5.5; // 7.0 .. 12.5 blocos de raio
        const ellipDist = Math.hypot(rx / radX, rz / radZ);
        if (ellipDist < 1.0) {
          const cellStrength = (1.0 - ellipDist) * edgeAtten;
          if (cellStrength > maxLakeStrength) {
            maxLakeStrength = cellStrength;
          }
        } else if (ellipDist <= 1.28) {
          inCellRim = true;
        }
      }
    }
  }

  if (maxLakeStrength > 0.03) {
    const depth = Math.min(4, Math.max(1, Math.ceil(maxLakeStrength * 4.0)));
    return { lakeDepth: depth, nearShore: true, dryRiseFactor: 0.0, corpsePileHeight };
  }

  const rawBasin = (nMacro * 0.68 + nMid * 0.32) * edgeAtten;
  const nearShore = (inCellRim || rawBasin >= 0.42) && distFromCenter <= safeMaxLakeDist + 5.0;
  const dryRiseFactor = nearShore ? 0.0 : Math.min(1.0, Math.max(0.0, (0.42 - rawBasin) / 0.26));
  return { lakeDepth: 0, nearShore, dryRiseFactor, corpsePileHeight: 0 };
}

/**
 * Avalia o envelope tridimensional de uma ilha (Central ou comum) na coluna (ix, iz).
 * Retorna se a coluna intercepta a ilha, a altura da superfície superior (floorSurfaceDisplayY)
 * e a altura do limite inferior (islandBottomDisplayY).
 */
export function evaluateIslandColumnEnvelope(
  ix: number,
  iz: number,
  island: InfernoIslandDescriptor,
  seed: number
): {
  insideIsland: boolean;
  topSurfaceY: number;
  bottomBodyY: number;
  bloodLake?: { lakeDepth: number; nearShore: boolean; dryRiseFactor: number; corpsePileHeight: number };
} {
  const dxTop = ix - island.centerX;
  const dzTop = iz - island.centerZ;
  const distTopSq = dxTop * dxTop + dzTop * dzTop;
  const maxAllowedRadius = island.isCentralIsland
    ? INFERNO_CONFIG.CENTRAL_ISLAND.maxRadius
    : island.isMiniIsland
      ? 28
      : 248;
  if (distTopSq > maxAllowedRadius * maxAllowedRadius) {
    return { insideIsland: false, topSurfaceY: -500, bottomBodyY: -500 };
  }
  const distTop = Math.sqrt(distTopSq);
  const angleTop = Math.atan2(dzTop, dxTop);

  // Contorno horizontal arredondado porém irregular com saliências e ramificações de rocha (Seção 7.1)
  const harmonicWarp =
    0.06 * Math.sin(3 * angleTop + island.phase1) +
    0.04 * Math.cos(5 * angleTop + island.phase2) +
    0.025 * Math.sin(7 * angleTop - island.phase1);
  const noiseWarp = (fbm2D(ix, iz, island.isMiniIsland ? 0.025 : 0.008, 2, seed + 41) - 0.5) * (island.isMiniIsland ? 0.11 : 0.14);
  const minAllowedRadius = island.isMiniIsland ? 12 : 120;
  const contourRadius = Math.min(
    maxAllowedRadius,
    Math.max(minAllowedRadius, island.baseRadius * (1.0 + harmonicWarp + noiseWarp))
  );

  if (distTop > contourRadius) {
    return { insideIsland: false, topSurfaceY: -500, bottomBodyY: -500 };
  }

  const normDistTop = distTop / contourRadius; // [0..1]

  if (island.isCentralIsland) {
    // A Ilha Central NÃO é flutuante: sua base repousa no fundo do terreno (-520) e sua camada de planagem
    // (sem contar as montanhas) fica exatamente 2 blocos acima do oceano de lava (displayY = -498).
    const basePlainY = INFERNO_CONFIG.CENTRAL_ISLAND.baseSurfaceDisplayY; // -498 (2 blocos acima da lava em -500)
    const skullMountainH = evaluateSkullSovereignMountainHeight(ix, iz, seed); // 40 blocos (>= 35) sob o crânio

    // Verifica se há estrutura ou Montanha Escavada com Portais na célula de 110x110 blocos
    const st =
      skullMountainH === 0
        ? getCentralStructureForCell(Math.floor(ix / 110), Math.floor(iz / 110), seed)
        : null;
    const distToSt = st ? Math.hypot(ix - st.centerX, iz - st.centerZ) : 999;

    let mesaH = 0;
    if (skullMountainH === 0) {
      const rawMesaH = evaluateCentralIslandMesaHeight(ix, iz, normDistTop, seed);
      if (st) {
        const flatRad = st.archetype === 'hollow_portal_mountain' ? st.radius + 4 : st.radius + 2;
        const blendRad = flatRad + 12;
        const targetH =
          st.archetype === 'hollow_portal_mountain'
            ? 0
            : evaluateCentralIslandMesaHeight(
                st.centerX,
                st.centerZ,
                Math.hypot(st.centerX, st.centerZ) / contourRadius,
                seed
              );
        if (distToSt <= flatRad) {
          mesaH = targetH;
        } else if (distToSt < blendRad) {
          const tBlend = (distToSt - flatRad) / (blendRad - flatRad);
          const smoothBlend = tBlend * tBlend * (3.0 - 2.0 * tBlend);
          mesaH = Math.round(targetH * (1.0 - smoothBlend) + rawMesaH * smoothBlend);
        } else {
          mesaH = rawMesaH;
        }
      } else {
        mesaH = rawMesaH;
      }
    }

    const topSurfaceY = basePlainY + Math.max(skullMountainH, mesaH);

    return {
      insideIsland: true,
      topSurfaceY,
      bottomBodyY: INFERNO_CONFIG.BOTTOM_DISPLAY_Y, // Enraizada até o fundo do terreno (-520)
    };
  }

  // Superfície superior das demais ilhas (flutuantes grandes e mini-ilhas)
  const reliefScale = island.isMiniIsland ? 0.38 : 1.0;
  const macroRelief = (fbm2D(ix, iz, 0.0045, 3, seed + 487) - 0.5) * 14.0 * reliefScale;
  const detailRelief = (fbm2D(ix, iz, 0.022, 3, seed + 503) - 0.5) * 8.0 * reliefScale;
  const stepTerrace = Math.round((1.0 - normDistTop * normDistTop) * (island.isMiniIsland ? 2.0 : 5.0)) * (island.isMiniIsland ? 1.0 : 1.5);
  const rimBevel = normDistTop > 0.82 ? Math.pow((normDistTop - 0.82) / 0.18, 1.4) * (island.isMiniIsland ? 4.5 : 14.0) : 0;
  let rawTopY = island.baseTopDisplayY + macroRelief + detailRelief + stepTerrace - rimBevel;
  let cachedBloodLake:
    | { lakeDepth: number; nearShore: boolean; dryRiseFactor: number; corpsePileHeight: number }
    | undefined;

  // Nivelamento suave sob cada formação gigante de cristal ou fóssil/esqueleto para evitar cisalhamento 3D
  if (normDistTop <= 0.82) {
    if (island.biomeId === 'jardins_de_cristal_abissal') {
      const cCellX = Math.floor(ix / 26);
      const cCellZ = Math.floor(iz / 26);
      const cSeed = hash2D(cCellX, cCellZ, seed + 1693);
      if (cSeed > 0.10) {
        const centerCx = cCellX * 26 + 13 + Math.round((hash2D(cCellX, cCellZ, seed + 1709) - 0.5) * 4.0);
        const centerCz = cCellZ * 26 + 13 + Math.round((hash2D(cCellX, cCellZ, seed + 1721) - 0.5) * 4.0);
        const dCrystal = Math.hypot(ix - centerCx, iz - centerCz);
        if (dCrystal < 12.5) {
          const cNormDist = Math.min(1.0, Math.hypot(centerCx - island.centerX, centerCz - island.centerZ) / contourRadius);
          const cMacro = (fbm2D(centerCx, centerCz, 0.0045, 3, seed + 487) - 0.5) * 14.0;
          const cTerrace = Math.round((1.0 - cNormDist * cNormDist) * 5.0) * 1.5;
          const targetY = Math.round(island.baseTopDisplayY + cMacro + cTerrace);
          if (dCrystal <= 9.5) {
            rawTopY = targetY;
          } else {
            const tBlend = smoothstep((dCrystal - 9.5) / 3.0);
            rawTopY = targetY * (1.0 - tBlend) + rawTopY * tBlend;
          }
        }
      }
    } else if (island.biomeId === 'cordilheira_de_obsidiana') {
      const oCellX = Math.floor(ix / 26);
      const oCellZ = Math.floor(iz / 26);
      const oSeed = hash2D(oCellX, oCellZ, seed + 4211);
      if (oSeed > 0.12) {
        const centerOx = oCellX * 26 + 13 + Math.round((hash2D(oCellX, oCellZ, seed + 4229) - 0.5) * 4.0);
        const centerOz = oCellZ * 26 + 13 + Math.round((hash2D(oCellX, oCellZ, seed + 4241) - 0.5) * 4.0);
        const dxO = ix - centerOx;
        const dzO = iz - centerOz;
        const distSqO = dxO * dxO + dzO * dzO;
        if (distSqO < 156.25) {
          const oNormDist = Math.min(1.0, Math.hypot(centerOx - island.centerX, centerOz - island.centerZ) / contourRadius);
          const oMacro = (fbm2D(centerOx, centerOz, 0.0045, 3, seed + 487) - 0.5) * 14.0;
          const oTerrace = Math.round((1.0 - oNormDist * oNormDist) * 5.0) * 1.5;
          const targetY = Math.round(island.baseTopDisplayY + oMacro + oTerrace);
          if (distSqO <= 90.25) {
            rawTopY = targetY;
          } else {
            const dObsCrystal = Math.sqrt(distSqO);
            const tBlend = smoothstep((dObsCrystal - 9.5) / 3.0);
            rawTopY = targetY * (1.0 - tBlend) + rawTopY * tBlend;
          }
        }
      }
    } else if (island.biomeId === 'cemiterio_de_ossos') {
      const bCellX = Math.floor(ix / 30);
      const bCellZ = Math.floor(iz / 30);
      const bSeed = hash2D(bCellX, bCellZ, seed + 2609);
      if (bSeed > 0.08) {
        const centerBx = bCellX * 30 + 15 + Math.round((hash2D(bCellX, bCellZ, seed + 2621) - 0.5) * 4.0);
        const centerBz = bCellZ * 30 + 15 + Math.round((hash2D(bCellX, bCellZ, seed + 2633) - 0.5) * 4.0);
        const dBone = Math.hypot(ix - centerBx, iz - centerBz);
        if (dBone < 14.5) {
          const bNormDist = Math.min(1.0, Math.hypot(centerBx - island.centerX, centerBz - island.centerZ) / contourRadius);
          const bMacro = (fbm2D(centerBx, centerBz, 0.0045, 3, seed + 487) - 0.5) * 14.0;
          const bTerrace = Math.round((1.0 - bNormDist * bNormDist) * 5.0) * 1.5;
          const targetY = Math.round(island.baseTopDisplayY + bMacro + bTerrace);
          if (dBone <= 11.5) {
            rawTopY = targetY;
          } else {
            const tBlend = smoothstep((dBone - 11.5) / 3.0);
            rawTopY = targetY * (1.0 - tBlend) + rawTopY * tBlend;
          }
        }
      }
    } else if (island.biomeId === 'pantano_de_enxofre') {
      // Nivelamento horizontal da lâmina líquida dos Lagos de Enxofre e de suas margens minerais
      const waterTableY = island.baseTopDisplayY + 2;
      const sLake = evaluateSulfurSwampLakeAt(ix, iz, seed);
      if (normDistTop <= 0.72 && (sLake.lakeDepth > 0 || sLake.nearShore)) {
        rawTopY = waterTableY;
      } else {
        const dryRise = Math.round(
          sLake.dryRiseFactor * (1.5 + fbm2D(ix, iz, 0.02, 2, seed + 1697) * 4.5)
        );
        const targetDryY = waterTableY + Math.max(0, dryRise);
        if (normDistTop <= 0.74) {
          rawTopY = targetDryY;
        } else {
          const tRim = smoothstep((normDistTop - 0.74) / 0.08);
          rawTopY = targetDryY * (1.0 - tRim) + Math.max(waterTableY, rawTopY) * tRim;
        }
      }
    } else if (island.biomeId === 'campos_fumegantes' && !island.isMiniIsland) {
      // Nivelamento sob o Vulcão Gigante dos Campos Fumegantes para base 100% coesa e lago interno de lava nivelado
      const gv = getGiantVolcanoCenterForIsland(island, seed);
      const dVolc = Math.hypot(ix - gv.vx, iz - gv.vz);
      if (dVolc < 54.0) {
        if (dVolc <= 46.0) {
          rawTopY = gv.baseY;
        } else {
          const tBlend = smoothstep((dVolc - 46.0) / 8.0);
          rawTopY = gv.baseY * (1.0 - tBlend) + rawTopY * tBlend;
        }
      }
    } else if (island.biomeId === 'ermos_de_areia_sangrenta') {
      // Nivelamento horizontal da lâmina líquida dos Lagos de Sangue e de suas margens de contenção em Areia Sangrenta
      const bloodTableY = island.baseTopDisplayY + 2;
      const bLake = evaluateBloodSandLakeAt(ix, iz, island, seed);
      cachedBloodLake = bLake;
      if (normDistTop <= 0.72 && (bLake.lakeDepth > 0 || bLake.nearShore)) {
        rawTopY = bloodTableY;
      } else {
        const dryRise = Math.round(
          bLake.dryRiseFactor * (1.2 + fbm2D(ix, iz, 0.018, 2, seed + 4703) * 4.2)
        );
        const targetDryY = bloodTableY + Math.max(0, dryRise);
        if (normDistTop <= 0.74) {
          rawTopY = targetDryY;
        } else {
          const tRim = smoothstep((normDistTop - 0.74) / 0.08);
          rawTopY = targetDryY * (1.0 - tRim) + Math.max(bloodTableY, rawTopY) * tRim;
        }
      }
    }
  }

  const baseGroundY = Math.round(rawTopY);
  const topSurfaceY = baseGroundY;

  // Parte inferior progressivamente afunilada em cone invertido assimétrico com degraus e saliências (Seção 7.1)
  // Deslocamento do eixo em direção à ponta inferior assimétrica (tipOffsetX, tipOffsetZ)
  const dxTip = ix - (island.centerX + island.tipOffsetX * (1.0 - normDistTop * 0.5));
  const dzTip = iz - (island.centerZ + island.tipOffsetZ * (1.0 - normDistTop * 0.5));
  const distToAsymAxis = Math.hypot(dxTip, dzTip);
  const asymRatio = Math.min(1.0, distToAsymAxis / contourRadius);

  // Curva de cone invertido assimétrico + degraus rochosos concêntricos e ramificações inferiores
  const coneTaper = Math.pow(asymRatio, 1.35);
  const rockSteps = Math.floor(asymRatio * 6.0) / 6.0;
  const branchSaliency =
    (0.5 + 0.5 * Math.sin(4 * angleTop + island.ledgePhase)) *
    valueNoise2D(ix * 0.05, iz * 0.05, seed + 619) *
    0.14;
  const effectiveVerticalFraction = Math.max(
    0.04,
    Math.min(1.0, 1.0 - (coneTaper * 0.74 + rockSteps * 0.26 - branchSaliency))
  );

  const totalConeDepth = Math.max(island.isMiniIsland ? 14 : 24, baseGroundY - island.bottomTipDisplayY);
  const columnDepth = Math.round(totalConeDepth * effectiveVerticalFraction);
  const minSafeBottom = INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y + 22;

  const bottomBodyY = Math.max(minSafeBottom, Math.min(baseGroundY - 3, baseGroundY - columnDepth));

  return {
    insideIsland: true,
    topSurfaceY,
    bottomBodyY,
    bloodLake: cachedBloodLake,
  };
}

/**
 * Calcula a posição determinística e cota de base nivelada do Vulcão Gigante em uma ilha de Campos Fumegantes.
 */
export function getGiantVolcanoCenterForIsland(
  island: InfernoIslandDescriptor,
  seed: number = getWorldSeed()
): { vx: number; vz: number; baseY: number } {
  const ox = Math.round((hash2D(island.cellX, island.cellZ, seed + 6101) - 0.5) * 18.0);
  const oz = Math.round((hash2D(island.cellX, island.cellZ, seed + 6113) - 0.5) * 18.0);
  const vx = Math.round(island.centerX) + ox;
  const vz = Math.round(island.centerZ) + oz;
  const baseY = Math.round(island.baseTopDisplayY + 5.0);
  return { vx, vz, baseY };
}
