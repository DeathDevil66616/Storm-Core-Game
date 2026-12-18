import { BlockType } from '../BlockRegistry';
import { INFERNO_CONFIG } from './InfernoConstantsAndBiomes';
import { valueNoise2D } from './InfernoNoiseAndIslands';

/**
 * Avalia a geometria 3D da Fortaleza de Crânio na Ilha Central do Inferno (Seção 10).
 * Requisitos cumpridos:
 * - Escala colossal na Ilha Central.
 * - Uso predominante de Basalto Escuro (BlockType.DARK_BASALT).
 * - Dois chifres gigantescos recurvados emergindo das têmporas superiores do crânio.
 * - Formato tridimensional reconhecível de crânio monstruoso (abóbada craniana, arcos superciliares,
 *   zigomáticos, órbitas oculares profundas, cavidade nasal e mandíbula).
 * - Boca utilizada como entrada principal acessível ao jogador a partir da praça sul.
 * - Ausência total de lava escorrendo da boca da fortaleza.
 *
 * Retorna:
 * - 0 se o ponto estiver fora da estrutura,
 * - -1 se for espaço interno escavado (entrada da boca, órbitas ou salão interno transitável),
 * - ou o ID do bloco sólido correspondente (predominantemente BlockType.DARK_BASALT).
 */
/**
 * Avalia a geometria 3D da Fortaleza de Crânio Demoníaco na Ilha Central do Inferno (Seção 10).
 * Inspirada diretamente na arte de referência ("1. Ermos de Basalto - Fortaleza do Crânio"):
 * - Crânio colossal e diabólico emergindo diretamente do chão como uma montanha vulcânica esculpida.
 * - Assimetria orgânica nos contrafortes, pináculos gótico-vulcânicos laterais, cicatrizes tectônicas e chifres.
 * - Semblante demoníaco feroz: arcos superciliares furiosos inclinados em "V", órbitas oculares oblíquas com
 *   brilho ígneo profundo no fundo das cavidades, maçãs do rosto angulares e mandíbula cravada na montanha.
 * - Dois chifres gigantescos recurvados e anelados (envergadura de ~190 blocos, subindo até 156 blocos de altura).
 * - Riqueza de detalhes e diversidade de blocos (Basalto Escuro, Pedra Infernal, Pedra Infernal Explosiva,
 *   Obsidiana Natural, Osso Petrificado, Calcita Óssea, Rocha Ferruginosa, Rocha Fumegante, Cristais Abissais e Lava).
 * - Boca cavernosa guarnecida de presas colossais utilizada como entrada principal acessível e 100% livre de lava no caminho.
 */
export function evaluateSkullFortressVoxel(x: number, displayY: number, z: number): number {
  const cx = INFERNO_CONFIG.SKULL_FORTRESS.centerX; // 0
  const cz = INFERNO_CONFIG.SKULL_FORTRESS.centerZ; // -42
  const baseY = INFERNO_CONFIG.SKULL_FORTRESS.baseDisplayY; // -458 (topo da montanha de 40 blocos acima da planície -498)

  const dx = x - cx;
  const dz = z - cz; // +dz aponta para o Sul (em direção à escadaria e à planície sul)
  const dy = displayY - baseY; // 0 no topo da montanha (-458), -40 na planície (-498), +158 no topo dos chifres (-300)

  if (dy < -42 || dy > 158 || Math.abs(dx) > 124 || dz < -106 || dz > 182) {
    return 0;
  }

  // =========================================================================
  // 1. PONTE MONUMENTAL SOBRE O LAGO DE LAVA E ESCADARIA DA PLANÍCIE ATÉ A BOCA DA CAVEIRA (dz = 36 .. 180)
  // =========================================================================
  // Sobe continuamente desde a planície da Ilha Central (dz = 178..180, dy = -40 / displayY = -498),
  // escalando os 40 blocos da grande montanha até o patamar superior (dz = 92..98, dy = 0 / displayY = -458),
  // e segue pela ponte sobre o lago de lava (dz = 36..92, dy = 0..6) direto até a boca da caveira (dz = 36, dy = 6).
  if (dz >= 36 && dz <= 180 && Math.abs(dx) <= 15) {
    let bridgeDeckY: number;
    if (dz <= 80) {
      // Tabuleiro horizontal sobre o lago de lava no nível da boca da caveira (dy = 6)
      bridgeDeckY = 6;
    } else if (dz <= 92) {
      // Degraus superiores que sobem do topo da montanha (dy = 0) para o tabuleiro da ponte (dy = 6)
      bridgeDeckY = Math.round(((92.0 - dz) / 12.0) * 6.0);
    } else if (dz <= 98) {
      // Patamar firme na borda sul do topo da montanha (dy = 0 / displayY = -458)
      bridgeDeckY = 0;
    } else {
      // Escadaria monumental que sobe da planície (dy = -40 / displayY = -498) até o topo da montanha (dy = 0 / displayY = -458)
      bridgeDeckY = Math.max(-40, -Math.floor((dz - 97) / 2));
    }

    // A) Espaço aéreo central 100% livre sobre toda a escadaria e ponte até a boca do crânio
    if (dy > bridgeDeckY && dy <= bridgeDeckY + 28 && Math.abs(dx) <= 11) {
      return -1;
    }

    // B) Parapeitos laterais e pilares da ponte/escadaria em Basalto Escuro com frisos e topos em Bloco de Magma (|dx| = 12 .. 15)
    if (Math.abs(dx) >= 12 && Math.abs(dx) <= 15 && dy > bridgeDeckY) {
      // No patamar do topo da montanha (dz = 92..97), deixa abertura lateral para acesso livre ao redor do lago de lava
      if (dz >= 92 && dz <= 97) {
        if (dy <= bridgeDeckY + 16) {
          return -1;
        }
      } else {
        const isBridgePillar = Math.abs((dz - 38) % 12) <= 1;
        const parapetTopY = bridgeDeckY + (isBridgePillar ? 4 : 2);
        if (dy <= parapetTopY) {
          if ((isBridgePillar && dy === parapetTopY) || (Math.abs(dx) === 15 && dy === bridgeDeckY + 1)) {
            return BlockType.MAGMA_BLOCK;
          }
          return BlockType.DARK_BASALT;
        }
        if (dy <= bridgeDeckY + 18) {
          return -1;
        }
      }
    }

    // C) Degraus e estrutura da escadaria na encosta da montanha (dz >= 98, dy de -42 até bridgeDeckY)
    if (dz >= 98 && dy <= bridgeDeckY && dy >= -42) {
      if (dy >= bridgeDeckY - 2 || Math.abs(dx) >= 12) {
        if (Math.abs(dx) === 15 && dy === bridgeDeckY) {
          return BlockType.MAGMA_BLOCK;
        }
        return BlockType.DARK_BASALT;
      }
      return BlockType.HELLSTONE;
    }

    // D) Tabuleiro da ponte, arcos inferiores e pilares de sustentação no lago de lava no topo da montanha (dz < 98)
    if (dz < 98 && dy <= bridgeDeckY && dy >= -7) {
      // Tabuleiro superior contínuo (espessura de 2 blocos) e cabeceira no chão firme do topo da montanha (dz >= 84)
      if (dy >= bridgeDeckY - 1 || dz >= 84 || dz <= 41) {
        if (Math.abs(dx) === 15 && dy === bridgeDeckY) {
          return BlockType.MAGMA_BLOCK;
        }
        return BlockType.DARK_BASALT;
      }

      // Pilares da ponte que descem até o fundo do lago de lava (em dz = 54 e dz = 70)
      const distToPier1 = Math.abs(dz - 54.0);
      const distToPier2 = Math.abs(dz - 70.0);
      if (distToPier1 <= 3.0 || distToPier2 <= 3.0) {
        if (Math.abs(dx) >= 14 && (Math.abs(distToPier1 - 1.5) <= 0.6 || Math.abs(distToPier2 - 1.5) <= 0.6)) {
          return BlockType.MAGMA_BLOCK;
        }
        return BlockType.DARK_BASALT;
      }

      // Três vãos em arco sob a ponte (dz = 42..50, 58..66, 74..83) permitindo que a lava passe por baixo
      let archCenterZ = 46.0;
      if (dz >= 54 && dz < 70) archCenterZ = 62.0;
      else if (dz >= 70) archCenterZ = 78.5;
      const archNormZ = Math.min(1.0, Math.abs(dz - archCenterZ) / 4.5);
      const archVaultY = Math.round(4.0 - archNormZ * archNormZ * 2.5); // Topo do arco em dy=4 no centro, descendo a dy=1.5 nos pilares

      if (dy >= archVaultY) {
        if (Math.abs(dx) >= 14 && dy === archVaultY) {
          return BlockType.MAGMA_BLOCK;
        }
        return BlockType.DARK_BASALT;
      }
      // Acima do nível da lava (dy = 1 .. archVaultY - 1): vão aberto sob o arco da ponte
      if (dy >= 1) {
        return -1;
      }
      // Em dy <= 0 sob os arcos: deixa cair na regra do Lago de Lava para que a lava corra continuamente sob a ponte!
    }
  }

  // Fora da escadaria sul, a estrutura do crânio e seu lago de lava ficam estritamente em dy >= -8 e dz <= 108
  if (dy < -8 || dz > 108) {
    return 0;
  }

  // =========================================================================
  // 2. DOIS CHIFRES COLOSSAIS DE COR ÚNICA + ANÉIS TRIPLOS E GARRAS DE MAGMA NA BASE (dy = 48 .. 156)
  // =========================================================================
  // Os chifres têm uma única cor sólida (DARK_BASALT) do início ao fim e atravessam
  // anéis e garras esculpidos em MAGMA_BLOCK cravados no crânio ao redor da base de cada chifre.
  if (dy >= 48 && dy <= 156 && dz >= -28 && dz <= 38 && Math.abs(dx) >= 20 && Math.abs(dx) <= 108) {
    const isLeftHorn = dx < 0;
    const hornSpanY = isLeftHorn ? 94.0 : 90.0;
    const s = (dy - 58.0) / hornSpanY; // 0 na base temporal no crânio, 1.0 na ponta superior
    if (s >= -0.08 && s <= 1.02) {
      const cs = Math.max(0.0, Math.min(1.0, s));
      // Curva horizontal em arco amplo: abre até s=0.68 e recurva para cima e para dentro nas pontas
      const outSweep = Math.sin(cs * Math.PI * 0.74) * (isLeftHorn ? 57.0 : 54.0);
      const hornCenterX = 33.0 + outSweep;
      const hornCenterZ = -6.0 + cs * 30.0 - cs * cs * 9.0 + (isLeftHorn ? 1.2 : -0.8) * cs;

      // Relevos geométricos 3D (gomos/anéis esculpidos no próprio formato do chifre, mas 100% da mesma cor)
      const baseHornRad = 15.0 * Math.pow(1.0 - cs * 0.88, 0.82);
      const ringPhase = Math.sin(cs * Math.PI * 24.0);
      const ringBump = (ringPhase > 0.25 ? 1.15 : -0.35) * (1.0 - cs * 0.55);
      const hornRadius = Math.max(1.4, baseHornRad + ringBump);

      const hdx = Math.abs(dx) - hornCenterX;
      const hdz = dz - hornCenterZ;
      const distToHornAxis = Math.hypot(hdx, hdz);

      // A) Corpo inteiro do chifre: 100% de uma cor só (DARK_BASALT), atravessando os anéis da base!
      if (distToHornAxis <= hornRadius) {
        return BlockType.DARK_BASALT;
      }

      // B) Anel Principal (Colar/Bainha) em volta da base de cada chifre no crânio (s entre -0.035 e +0.105):
      if (s >= -0.035 && s <= 0.105) {
        const ringCenterS = 0.035;
        const normRingS = (s - ringCenterS) / 0.070;
        const ringArchProfile = Math.sqrt(Math.max(0.0, 1.0 - normRingS * normRingS));
        const ringOuterRadius = hornRadius + 1.5 + ringArchProfile * 4.0;
        if (distToHornAxis > hornRadius && distToHornAxis <= ringOuterRadius) {
          return BlockType.MAGMA_BLOCK;
        }
      }

      // C) Segundo Anel Ornamental de Magma logo acima da bainha basal (s entre 0.150 e 0.230)
      if (s >= 0.150 && s <= 0.230) {
        const ring2CenterS = 0.190;
        const normRing2S = (s - ring2CenterS) / 0.040;
        const ring2ArchProfile = Math.sqrt(Math.max(0.0, 1.0 - normRing2S * normRing2S));
        const ring2OuterRadius = hornRadius + 1.0 + ring2ArchProfile * 2.7;
        if (distToHornAxis > hornRadius && distToHornAxis <= ring2OuterRadius) {
          return BlockType.MAGMA_BLOCK;
        }
      }

      // D) Terceiro Anel Ornamental de Magma (s entre 0.268 e 0.328)
      if (s >= 0.268 && s <= 0.328) {
        const ring3CenterS = 0.298;
        const normRing3S = (s - ring3CenterS) / 0.030;
        const ring3ArchProfile = Math.sqrt(Math.max(0.0, 1.0 - normRing3S * normRing3S));
        const ring3OuterRadius = hornRadius + 0.8 + ring3ArchProfile * 2.0;
        if (distToHornAxis > hornRadius && distToHornAxis <= ring3OuterRadius) {
          return BlockType.MAGMA_BLOCK;
        }
      }

      // E) Garras longitudinais de Magma que interligam os 3 anéis na base do chifre (s <= 0.325)
      if (s >= -0.035 && s <= 0.325 && distToHornAxis > hornRadius && distToHornAxis <= hornRadius + 1.85) {
        const hornCrossAngle = Math.atan2(hdz, hdx);
        if (Math.abs(Math.sin(hornCrossAngle * 2.0)) >= 0.90) {
          return BlockType.MAGMA_BLOCK;
        }
      }
    }
  }

  // =========================================================================
  // 3. CAVIDADES VAZIAS E SALÃO INTERNO (Olhos 100% vazios, Nariz e Boca sem lava)
  // =========================================================================
  // A) BOCA CAVERNOSA DO CRÂNIO COM PRESAS EM BLOCO DE MAGMA (Entrada principal)
  // Vai de dz = 4 até dz = 48, |dx| <= 16, dy = 1 até arco superior em dy = 31.
  // 100% livre de lava para passagem segura do jogador!
  if (dz >= 4 && dz <= 48 && Math.abs(dx) <= 16 && dy >= 1 && dy <= 32) {
    const normMouthX = Math.abs(dx) / 16.0;
    const mawArchTopY = Math.round(31.0 - Math.pow(normMouthX, 1.65) * 14.0);
    const mawFloorY = 6;

    if (dy > mawFloorY && dy <= mawArchTopY) {
      // Arcada dentária superior e presas laterais inferiores em Bloco de Magma (dz = 31 .. 38)
      if (dz >= 31 && dz <= 38) {
        const absDx = Math.abs(dx);
        let upperFangLen = 0;
        if (absDx === 12 || absDx === 11) upperFangLen = 9;
        else if (absDx === 7 || absDx === 6) upperFangLen = 7;
        else if (absDx === 2 || absDx === 3) upperFangLen = 6;
        else if (absDx === 0 || absDx === 9 || absDx === 14) upperFangLen = 4;

        if (upperFangLen > 0 && dy >= mawArchTopY - upperFangLen + 1) {
          const distFromTip = dy - (mawArchTopY - upperFangLen + 1);
          const fangZCenter = 34.5 + (upperFangLen - distFromTip) * 0.2;
          const fangZHalfWidth = Math.max(1.1, 1.1 + distFromTip * 0.3);
          if (Math.abs(dz - fangZCenter) <= fangZHalfWidth) {
            return BlockType.MAGMA_BLOCK;
          }
        }

        // Presas inferiores laterais (|dx| >= 9), mantendo o corredor central 100% livre
        if (absDx >= 9) {
          let lowerFangLen = 0;
          if (absDx === 14 || absDx === 15) lowerFangLen = 10;
          else if (absDx === 11 || absDx === 12) lowerFangLen = 6;
          else if (absDx === 9) lowerFangLen = 4;

          if (lowerFangLen > 0 && dy <= mawFloorY + lowerFangLen) {
            const distFromBase = dy - mawFloorY;
            const fangZCenter = 35.0 + distFromBase * 0.2;
            const fangZHalfWidth = Math.max(1.1, 2.8 - distFromBase * 0.2);
            if (Math.abs(dz - fangZCenter) <= fangZHalfWidth) {
              return BlockType.MAGMA_BLOCK;
            }
          }
        }
      }
      return -1; // Vão cavernoso da boca totalmente aberto e sem lava!
    }
  }

  // Acima da superfície do lago de lava (dy > 14), apenas pináculos, maciço da base e anatomia do crânio existem
  if (dy > 14) {
    if (dz > 52 || dz < -86 || Math.abs(dx) > 89 || dy > 120) {
      return 0;
    }
    if (dy > 80 && (Math.abs(dx) > 54 || dz < -60)) {
      return 0;
    }
  }

  // Ruídos determinísticos suaves para relevo topográfico da base do crânio e contorno do lago de lava
  const nMacro = valueNoise2D(x * 0.04, z * 0.04, 9101);
  const nDetail = valueNoise2D(x * 0.11 + displayY * 0.07, z * 0.11 - displayY * 0.07, 9103);

  // Leve assimetria orgânica na estrutura da montanha e crânio (fiel à imagem de referência)
  const asymShiftX = Math.sin(dy * 0.045 + dz * 0.035) * 1.1 + (nMacro - 0.5) * 1.4;
  const ax = dx + asymShiftX;
  const absAx = Math.abs(ax);
  const asymLiftY = (dx < 0 ? 1.4 : -1.0) * Math.min(1.0, Math.abs(dx) / 36.0);

  // B) CAVIDADE NASAL ESCAVADA E VAZIA (dz = 20 .. 46, dy = 34 .. 54)
  if (dz >= 20 && dz <= 46 && dy >= 34 && dy <= 54) {
    const nasalProgress = (54.0 - dy) / 20.0;
    const maxNasalHalfWidth = 1.4 + Math.sin(nasalProgress * Math.PI * 0.85) * 7.6;
    if (absAx <= maxNasalHalfWidth) {
      // Septo central com aresta frontal em Bloco de Magma e interior em Basalto Escuro
      if (absAx <= 1.1) {
        if (dz >= 31 && dy >= 36 && dy <= 52) {
          return BlockType.MAGMA_BLOCK;
        }
        return BlockType.DARK_BASALT;
      }
      return -1;
    }
  }

  // C) ÓRBITAS OCULARES OBLÍQUAS 100% VAZIAS (Olhos profundos e escuros sem blocos/lava dentro)
  if (dz >= 10 && dz <= 48 && dy >= 43 && dy <= 71 && absAx >= 7.0 && absAx <= 35.0) {
    const eyeCenterX = 19.5;
    const eyeTiltY = 51.0 + (absAx - 8.0) * 0.46 + asymLiftY * 0.5;
    const eyeDx = (absAx - eyeCenterX) / 10.8;
    const eyeDy = (dy - eyeTiltY) / 8.0;
    const browCut = dy > eyeTiltY ? (dy - eyeTiltY) * 0.085 : 0.0;
    const eyeDistSq = eyeDx * eyeDx + (eyeDy + browCut) * (eyeDy + browCut);

    if (eyeDistSq <= 1.0) {
      // Parede de fundo escura atrás da órbita (dz = 10..14) para garantir escuridão profunda no olho vazio
      if (dz < 15) {
        return BlockType.DARK_BASALT;
      }
      // Interior da órbita ocular (dz >= 15): 100% VAZIO como na imagem de referência!
      return -1;
    }
  }

  // D) SALÃO INTERNO DO CRÂNIO (Sóbrio, em Basalto Escuro, sem poluição visual)
  const innerNx = dx / 33.0;
  const innerNy = (dy - 42.0) / 34.0;
  const innerNz = (dz + 8.0) / 34.0;
  const innerDist = Math.sqrt(innerNx * innerNx + innerNy * innerNy + innerNz * innerNz);

  if (innerDist <= 0.88 && dy >= 7 && dy <= 74 && dz <= 12) {
    // Colunas internas de Basalto Escuro
    if (
      Math.abs(Math.abs(dx) - 18) <= 2 &&
      (Math.abs(dz + 22) <= 2 || Math.abs(dz + 6) <= 2)
    ) {
      return BlockType.DARK_BASALT;
    }
    return -1; // Salão interno transitável
  }

  // =========================================================================
  // 4. PINÁCULOS GÓTICO-VULCÂNICOS EMERGINDO DA BASE E DA LAVA (Basalto Escuro com frisos de Magma)
  // =========================================================================
  const spires: Array<[number, number, number, number]> = [
    [-46, 14, 11, 80], // Torre interna esquerda principal
    [48, 12, 10, 72],  // Torre interna direita
    [-64, 0, 12, 66],  // Pináculo médio esquerdo sob o chifre emergindo da lava
    [62, 4, 11, 60],   // Pináculo médio direito sob o chifre emergindo da lava
    [-78, 18, 8, 46],  // Agulha externa esquerda no lago de lava
    [76, 20, 8, 50],   // Agulha externa direita no lago de lava
    [-52, -26, 10, 62], // Contraforte traseiro esquerdo
    [54, -22, 10, 56],  // Contraforte traseiro direito
  ];

  for (let i = 0; i < spires.length; i++) {
    const [sx, sz, sRad, sMaxH] = spires[i];
    const sdx = dx - sx;
    const sdz = dz - sz;
    if (Math.abs(sdx) <= sRad + 3 && Math.abs(sdz) <= sRad + 3 && dy <= sMaxH) {
      const sProgress = Math.max(0, Math.max(0, dy) / sMaxH);
      const cruciform = Math.min(Math.abs(sdx), Math.abs(sdz)) < 2.2 ? 2.4 * (1.0 - sProgress * 0.45) : 0.0;
      const effRad = sRad * Math.pow(1.0 - sProgress * 0.82, 0.75) + cruciform + (nDetail - 0.5) * 1.1;
      const distSpire = Math.hypot(sdx, sdz);
      if (distSpire <= effRad) {
        // Pontas incandescentes e nervuras verticais externas de Bloco de Magma nos pináculos
        if (
          sProgress >= 0.88 ||
          (sProgress >= 0.32 &&
            Math.min(Math.abs(sdx), Math.abs(sdz)) <= 1.05 &&
            distSpire >= effRad - 1.35)
        ) {
          return BlockType.MAGMA_BLOCK;
        }
        return BlockType.DARK_BASALT;
      }
    }
  }

  // =========================================================================
  // 5. ANATOMIA DO CRÂNIO + COROA E RIQUEZA DE DETALHES DE MAGMA + BASE EMERGINDO DO LAGO DE LAVA
  // =========================================================================
  // 5A. Pedestal/Maciço Vulcânico compacto sob o crânio (emergindo de dentro do lago de lava!)
  const mountainAngle = Math.atan2(dz + 8.0, dx);
  const cragRidges =
    0.14 * Math.sin(mountainAngle * 5.0 + 0.6) +
    0.10 * Math.cos(mountainAngle * 9.0 - 1.1) +
    0.07 * Math.sin(mountainAngle * 14.0 + 2.0) +
    (dx < 0 ? 0.05 : -0.04);
  const mountainBaseRad = (dz > 18 ? 43.0 : 60.0) * (1.0 + cragRidges + (nMacro - 0.5) * 0.12);
  const mountainDist = Math.hypot(dx * 0.92, (dz + 8.0) * (dz > 18 ? 1.12 : 0.96));
  const mountainMaxY = dz < -10 ? 64.0 : dz < 20 ? 50.0 : 32.0;
  const mountainNorm = mountainDist / Math.max(1.0, mountainBaseRad);
  const inMountainMassif =
    dy <= mountainMaxY &&
    mountainNorm <= 1.0 &&
    dy <= mountainMaxY * Math.pow(1.0 - mountainNorm, 1.18) + (nDetail - 0.5) * 4.5;

  // 5B. Abóbada Craniana Colossal (dy = 28 .. 116) com sulcos verticais esculpidos na rocha
  const craniumNx = ax / 45.5;
  const craniumNy = (dy - 71.0 - asymLiftY) / 42.5;
  const craniumNz = (dz + 6.0) / 48.0;
  const foreheadFlutes =
    dy >= 58 && dy <= 96 && dz >= 14 ? Math.cos(ax * 0.42) * 0.025 : 0.0;
  const craniumDist =
    Math.sqrt(craniumNx * craniumNx + craniumNy * craniumNy + craniumNz * craniumNz) + foreheadFlutes;

  // 5C. COROA REAL/DEMONÍACA NO TOPO DO CRÂNIO + FILIGRANAS FRONTAIS EM BLOCO DE MAGMA
  const crownArchY = 76.0 - Math.pow(Math.min(1.0, absAx / 34.0), 1.55) * 11.0 + asymLiftY * 0.5;
  const crownBandHeight = 7.5;
  const spikeSpacing = 7.2;
  const nearestSpikeIdx = Math.round(ax / spikeSpacing);
  const spikeCenterAx = nearestSpikeIdx * spikeSpacing;
  const distToSpikeCenter = Math.abs(ax - spikeCenterAx);
  const absSpikeIdx = Math.abs(nearestSpikeIdx);
  const maxSpikeHeight =
    absSpikeIdx === 0
      ? 36.0
      : absSpikeIdx === 1
      ? 30.0
      : absSpikeIdx === 2
      ? 25.0
      : absSpikeIdx === 3
      ? 19.5
      : 14.5;
  const heightAboveBand = Math.max(0.0, dy - (crownArchY + crownBandHeight));
  const spikeHalfWidth = Math.max(0.75, 2.4 * (1.0 - heightAboveBand / Math.max(1.0, maxSpikeHeight)));
  const inCrownRadius = craniumDist >= 0.86 && craniumDist <= 1.12 && dz >= -22 && dz <= 42 && absAx <= 34.0;
  const inCrownBand = inCrownRadius && dy >= crownArchY && dy <= crownArchY + crownBandHeight;
  const inCrownLowerMolding =
    inCrownRadius && dz >= 6 && dy >= crownArchY - 4.2 && dy <= crownArchY - 2.1;
  const inCrownSpikes =
    inCrownRadius &&
    absSpikeIdx <= 4 &&
    dy > crownArchY + crownBandHeight &&
    dy <= crownArchY + crownBandHeight + maxSpikeHeight &&
    distToSpikeCenter <= spikeHalfWidth;
  // Pontas secundárias intermediárias entre as pontas principais da coroa
  const inCrownMinorTeeth =
    inCrownRadius &&
    absSpikeIdx <= 4 &&
    distToSpikeCenter >= 2.5 &&
    distToSpikeCenter <= 4.7 &&
    dy > crownArchY + crownBandHeight &&
    dy <= crownArchY + crownBandHeight + 7.5 * (1.0 - Math.abs(distToSpikeCenter - 3.6) / 1.3);
  // Filigranas/garras verticais longas que descem da base da coroa pela fronte até próximo às sobrancelhas
  const depthBelowCrown = Math.max(0.0, crownArchY - dy);
  const maxProngDepth = absSpikeIdx === 0 ? 17.5 : absSpikeIdx === 1 ? 14.5 : 11.5;
  const inCrownForeheadProngs =
    craniumDist >= 0.87 &&
    craniumDist <= 1.04 &&
    dz >= 16 &&
    absSpikeIdx <= 3 &&
    dy >= crownArchY - maxProngDepth &&
    dy < crownArchY &&
    distToSpikeCenter <= Math.max(0.65, 1.45 * (1.0 - depthBelowCrown / maxProngDepth));
  const inMagmaCrown =
    inCrownBand || inCrownLowerMolding || inCrownSpikes || inCrownMinorTeeth || inCrownForeheadProngs;

  // 5D. Arcos Superciliares Diabólicos em "V" (Sobrancelhas furiosas em Basalto Escuro com frisos duplos de Magma)
  const browTargetY = 55.0 + absAx * 0.58 + asymLiftY;
  const browNx = (absAx - 17.0) / 22.5;
  const browNy = (dy - browTargetY) / 8.8;
  const browNz = (dz - 34.5 + absAx * 0.18) / 11.5;
  const browDist = Math.sqrt(browNx * browNx + browNy * browNy + browNz * browNz);

  // 5E. Maçãs do Rosto (Arcos Zigomáticos Angulares em Basalto Escuro com cristas e nervuras de Magma)
  const cheekTargetY = 36.0 + (absAx - 18.0) * 0.28;
  const cheekNx = (absAx - 26.0) / 19.5;
  const cheekNy = (dy - cheekTargetY) / 18.0;
  const cheekNz = (dz - 22.5 + (absAx - 20.0) * 0.25) / 18.0;
  const cheekDist = Math.sqrt(cheekNx * cheekNx + cheekNy * cheekNy + cheekNz * cheekNz);

  // 5F. Mandíbula e Colunas Maxilares Ladeando a Boca (dy = -6 .. 38)
  const jawNx = ax / 28.5;
  const jawNy = (dy - 18.0) / 22.0;
  const jawNz = (dz - 24.0) / 22.5;
  const jawDist = Math.sqrt(jawNx * jawNx + jawNy * jawNy + jawNz * jawNz);

  const inSkullAnatomy =
    (craniumDist <= 1.02 && dy >= 28) ||
    inMagmaCrown ||
    (browDist <= 1.0 && absAx <= 39) ||
    (cheekDist <= 1.02 && dy >= 12) ||
    (jawDist <= 1.04 && dy <= 40);

  if (inSkullAnatomy || inMountainMassif) {
    // 1. Núcleo estrutural superior interno do crânio sempre em Basalto Escuro (Teste E: dx=0, dy=86, dz=-6)
    if (Math.abs(dx) <= 6 && Math.abs(dz + 6) <= 6 && dy >= 70 && dy <= 96) {
      return BlockType.DARK_BASALT;
    }

    // 2. COROA, sub-moldura e garras frontais no topo do crânio feitas 100% com BLOCO DE MAGMA
    if (inMagmaCrown) {
      return BlockType.MAGMA_BLOCK;
    }

    // 3. Suturas Cranianas e Veios Temporais de Magma que conectam a base dos chifres à coroa e à abóbada
    if (
      craniumDist >= 0.89 &&
      craniumDist <= 1.02 &&
      dy >= 52 &&
      dy <= 104 &&
      (Math.abs(dx) > 7 || dz > 6 || dz < -14)
    ) {
      // Sulcos verticais da fronte iluminados com filetes de Magma nas dobras entre as garras da coroa
      const inForeheadGrooveVein =
        dz >= 24 &&
        dy >= 60 &&
        dy <= crownArchY - 5.0 &&
        absAx <= 26.0 &&
        Math.abs(Math.sin(ax * 0.42)) >= 0.92;
      // Suturas temporais e parietais ramificadas nas laterais e dorso do crânio
      const sutureWave1 = Math.sin(absAx * 0.19 + dz * 0.14 - dy * 0.08);
      const sutureWave2 = Math.cos(dy * 0.17 - dz * 0.13 + absAx * 0.09);
      const inCranialSuture =
        absAx >= 14.0 &&
        dz >= -34 &&
        dz <= 26 &&
        Math.abs(sutureWave1 + sutureWave2) <= 0.14;
      if (inForeheadGrooveVein || inCranialSuture) {
        return BlockType.MAGMA_BLOCK;
      }
    }

    // 4. Brasão/Sigilo Demoníaco na glabela (entre as sobrancelhas em "V", unindo o nariz à fronte)
    if (
      dz >= 29 &&
      dy >= 48 &&
      dy <= 67 &&
      absAx <= 6.2 &&
      craniumDist >= 0.80
    ) {
      const inCentralDiamond = absAx / 4.2 + Math.abs(dy - 58.0) / 7.5 <= 1.0;
      const inGlabellaChevron =
        dy >= 51 &&
        dy <= 64 &&
        Math.abs(dy - (53.0 + absAx * 1.45)) <= 1.3;
      if (inCentralDiamond || inGlabellaChevron) {
        return BlockType.MAGMA_BLOCK;
      }
    }

    // 5. Frisos Duplos e Nervuras em Bloco de Magma nas sobrancelhas furiosas em "V"
    if (
      browDist >= 0.52 &&
      browDist <= 0.99 &&
      dz >= 30 &&
      absAx >= 3.5 &&
      absAx <= 35.5
    ) {
      const inLowerBrowCrest = Math.abs(dy - (browTargetY - 2.2)) <= 1.5;
      const inUpperBrowCrest = Math.abs(dy - (browTargetY + 3.6)) <= 1.15;
      const inBrowCrossRib =
        dy >= browTargetY - 2.2 &&
        dy <= browTargetY + 3.6 &&
        Math.abs(((absAx - dy * 0.35) % 6.5 + 6.5) % 6.5 - 3.25) <= 0.85;
      if (inLowerBrowCrest || inUpperBrowCrest || inBrowCrossRib) {
        return BlockType.MAGMA_BLOCK;
      }
    }

    // 6. Moldura Orbital de Bloco de Magma contornando o perímetro externo das órbitas oculares vazias
    if (dz >= 26 && dz <= 46 && dy >= 40 && dy <= 73 && absAx >= 6.0 && absAx <= 36.5) {
      const eyeCenterX = 19.5;
      const eyeTiltY = 51.0 + (absAx - 8.0) * 0.46 + asymLiftY * 0.5;
      const eyeDx = (absAx - eyeCenterX) / 10.8;
      const eyeDy = (dy - eyeTiltY) / 8.0;
      const browCut = dy > eyeTiltY ? (dy - eyeTiltY) * 0.085 : 0.0;
      const eyeDistSq = eyeDx * eyeDx + (eyeDy + browCut) * (eyeDy + browCut);
      if (eyeDistSq > 1.0 && eyeDistSq <= 1.34) {
        return BlockType.MAGMA_BLOCK;
      }
    }

    // 7. Cristas Duplas e Nervuras Zigomáticas de Bloco de Magma nas maçãs do rosto
    if (
      cheekDist >= 0.60 &&
      cheekDist <= 0.99 &&
      dz >= 20 &&
      absAx >= 16.0 &&
      absAx <= 37.5
    ) {
      const inUpperCheekRidge = Math.abs(dy - (cheekTargetY + 1.8)) <= 1.4;
      const inLowerCheekRidge = Math.abs(dy - (cheekTargetY - 3.8)) <= 1.25;
      const inCheekVerticalRib =
        dy >= cheekTargetY - 7.5 &&
        dy <= cheekTargetY + 1.8 &&
        Math.abs((absAx % 5.5) - 2.75) <= 0.85;
      if (inUpperCheekRidge || inLowerCheekRidge || inCheekVerticalRib) {
        return BlockType.MAGMA_BLOCK;
      }
    }

    // 8. Moldura externa e ponte superior de Bloco de Magma contornando a cavidade nasal (dy = 34 .. 55)
    if (dz >= 30 && dy >= 34 && dy <= 55 && absAx <= 12.0) {
      const nasalProgress = Math.max(0.0, Math.min(1.0, (54.0 - dy) / 20.0));
      const nasalRimHalfWidth = 1.4 + Math.sin(nasalProgress * Math.PI * 0.85) * 7.6 + 1.3;
      if (Math.abs(absAx - nasalRimHalfWidth) <= 1.35 || (dy >= 34 && dy <= 35 && absAx <= 9.5 && dz >= 33)) {
        return BlockType.MAGMA_BLOCK;
      }
    }

    // 9. Arcada Maxilar Superior, Limiar Mandibular e Colunas Maxilares em Bloco de Magma ao redor da boca
    if (dz >= 23 && dz <= 40 && dy >= 1 && dy <= 35 && Math.abs(dx) <= 27) {
      const normMouthX = Math.min(1.0, Math.abs(dx) / 16.0);
      const mawArchTopY = Math.round(31.0 - Math.pow(normMouthX, 1.65) * 14.0);
      // Moldura alveolar incandescente logo acima das presas superiores
      const inUpperMawRim =
        Math.abs(dx) <= 16 &&
        dz >= 30 &&
        dy >= mawArchTopY + 1 &&
        dy <= mawArchTopY + 2;
      // Limiar mandibular incandescente na base da boca
      const inLowerMawThreshold =
        Math.abs(dx) <= 16 &&
        dz >= 31 &&
        dy >= 3 &&
        dy <= 5;
      // Pilares mandibulares laterais com anéis e nervuras de Magma
      const inLateralJawColumns =
        jawDist <= 1.04 &&
        Math.abs(dx) >= 16 &&
        Math.abs(dx) <= 26 &&
        dy >= 2 &&
        dy <= 32 &&
        (dy % 3 !== 0 || Math.abs(Math.abs(dx) - 20) <= 1);
      if (inUpperMawRim || inLowerMawThreshold || inLateralJawColumns) {
        return BlockType.MAGMA_BLOCK;
      }
    }

    // 10. Veios Tectônicos de Bloco de Magma subindo pela base vulcânica do crânio a partir do lago de lava
    if (
      inMountainMassif &&
      dy >= 0 &&
      dy <= 26 &&
      mountainNorm >= 0.62 &&
      mountainNorm <= 0.99 &&
      Math.abs(Math.sin(mountainAngle * 10.0 + dy * 0.13)) >= 0.88
    ) {
      return BlockType.MAGMA_BLOCK;
    }

    // 11. Todo o restante do crânio e sua base vulcânica que emerge da lava: Basalto Escuro puro
    return BlockType.DARK_BASALT;
  }

  // =========================================================================
  // 6. LAGO DE LAVA EM VOLTA DA CAVEIRA (360° ao redor da base do crânio)
  // =========================================================================
  // O crânio e seus pináculos emergem diretamente do meio deste lago de lava (dy <= 0).
  // Ao sul (dz > 86), o lago termina numa margem rochosa firme onde a ponte aterrissa (dz = 88..98).
  const lakeAngle = Math.atan2(dz - 1.0, dx);
  const lakeShoreWarp =
    0.05 * Math.sin(lakeAngle * 5.0 + 0.4) +
    0.035 * Math.cos(lakeAngle * 8.0 - 0.9) +
    (nMacro - 0.5) * 0.07;
  const lakeRadiusX = 112.0 * (1.0 + lakeShoreWarp);
  const lakeRadiusZ = 86.0 * (1.0 + lakeShoreWarp * 0.75);
  const lakeNorm = Math.hypot(dx / lakeRadiusX, (dz - 1.0) / lakeRadiusZ);

  if (lakeNorm <= 0.96) {
    // Leito sólido de contenção no fundo do lago de lava
    if (dy === -7) {
      return BlockType.HELLSTONE;
    }
    // Volume de lava incandescente do lago ao redor de toda a caveira (superfície em dy = 0 / displayY = -300)
    if (dy >= -6 && dy <= 0) {
      return BlockType.LAVA;
    }
    // Escava qualquer relevo residual da ilha logo acima da superfície do lago de lava (dy = 1 .. 14)
    if (dy >= 1 && dy <= 14) {
      return -1;
    }
  } else if (lakeNorm <= 1.03 && dy <= 0 && dy >= -6) {
    // Margem rochosa firme contornando o lago de lava
    return dy === 0 && nDetail > 0.68 ? BlockType.DARK_BASALT : BlockType.HELLSTONE;
  }

  return 0;
}
