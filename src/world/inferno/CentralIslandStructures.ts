import { BlockType } from '../BlockRegistry';
import {
  CentralStructureDescriptor,
  INFERNO_CONFIG,
} from './InfernoConstantsAndBiomes';
import {
  fbm2D,
  hash2D,
  smoothstep,
  valueNoise2D,
} from './InfernoNoiseAndIslands';

/**
 * Determina se a célula (scx, scz) da grade de 110x110 blocos da Ilha Central possui uma estrutura
 * de Basalto Escuro e Bloco de Magma ou uma Montanha Escavada com Portais e Interior Detalhado.
 */
export function getCentralStructureForCell(
  scx: number,
  scz: number,
  seed: number
): CentralStructureDescriptor | null {
  const cellMinX = scx * 110;
  const cellMinZ = scz * 110;

  // Marcos arquitetônicos garantidos ao redor da Esplanada Sul e da Montanha do Crânio para rica visibilidade imediata
  if (scx === -2 && scz === 1) {
    return { archetype: 'hollow_portal_mountain', centerX: -165, centerZ: 165, radius: 36, maxHeight: 26, variant: 0 };
  }
  if (scx === 1 && scz === 1) {
    return { archetype: 'lava_temple', centerX: 162, centerZ: 162, radius: 14, maxHeight: 18, variant: 1 };
  }
  if (scx === -1 && scz === 2) {
    return { archetype: 'watchtower', centerX: -62, centerZ: 268, radius: 11, maxHeight: 24, variant: 0 };
  }
  if (scx === 1 && scz === 2) {
    return { archetype: 'ancient_ruins', centerX: 158, centerZ: 272, radius: 13, maxHeight: 16, variant: 2 };
  }
  if (scx === 0 && scz === 2) {
    return { archetype: 'ritual_altar', centerX: 52, centerZ: 268, radius: 12, maxHeight: 20, variant: 0 };
  }
  if (scx === -2 && scz === 2) {
    return { archetype: 'ceremonial_arch', centerX: -162, centerZ: 274, radius: 13, maxHeight: 18, variant: 1 };
  }
  if (scx === 2 && scz === 1) {
    return { archetype: 'hollow_portal_mountain', centerX: 275, centerZ: 165, radius: 36, maxHeight: 26, variant: 1 };
  }
  if (scx === -2 && scz === -1) {
    return { archetype: 'hollow_portal_mountain', centerX: -165, centerZ: -55, radius: 36, maxHeight: 26, variant: 2 };
  }
  if (scx === 2 && scz === -1) {
    return { archetype: 'lava_well', centerX: 268, centerZ: -52, radius: 12, maxHeight: 12, variant: 0 };
  }

  const approxX = cellMinX + 55;
  const approxZ = cellMinZ + 55;
  const distOrigin = Math.hypot(approxX, approxZ);
  if (distOrigin > INFERNO_CONFIG.CENTRAL_ISLAND.baseRadius - 150) {
    return null;
  }

  // Protege a Montanha Soberana do Crânio, a Escadaria Monumental e a Praça de Chegada (0, 144)
  const skullClear = Math.hypot(approxX / 198.0, (approxZ + 38.0) / 168.0);
  const plazaClear = Math.hypot(approxX / 76.0, (approxZ - 124.0) / 78.0);
  if (skullClear <= 1.05 || plazaClear <= 1.05) {
    return null;
  }

  const hSpawn = hash2D(scx, scz, seed + 8101);
  if (hSpawn < 0.24) {
    return null; // ~76% das células da Ilha Central recebem estruturas ou montanhas com portais
  }

  const hType = hash2D(scx, scz, seed + 8209);
  const variant = Math.floor(hash2D(scx, scz, seed + 8317) * 3);

  if (hType < 0.20) {
    // Montanha Escavada com Portais e Interior Detalhado (centrada na célula 110x110 para caber com margem ampla)
    return {
      archetype: 'hollow_portal_mountain',
      centerX: cellMinX + 55,
      centerZ: cellMinZ + 55,
      radius: 36,
      maxHeight: 26,
      variant,
    };
  }

  const jx = Math.round((hash2D(scx, scz, seed + 8423) - 0.5) * 28);
  const jz = Math.round((hash2D(scx, scz, seed + 8537) - 0.5) * 28);
  const centerX = cellMinX + 55 + jx;
  const centerZ = cellMinZ + 55 + jz;

  if (hType < 0.35) {
    return { archetype: 'watchtower', centerX, centerZ, radius: 11, maxHeight: 24, variant };
  }
  if (hType < 0.50) {
    return { archetype: 'lava_temple', centerX, centerZ, radius: 14, maxHeight: 18, variant };
  }
  if (hType < 0.64) {
    return { archetype: 'ritual_altar', centerX, centerZ, radius: 12, maxHeight: 20, variant };
  }
  if (hType < 0.78) {
    return { archetype: 'ancient_ruins', centerX, centerZ, radius: 13, maxHeight: 16, variant };
  }
  if (hType < 0.90) {
    return { archetype: 'ceremonial_arch', centerX, centerZ, radius: 13, maxHeight: 18, variant };
  }
  return { archetype: 'lava_well', centerX, centerZ, radius: 12, maxHeight: 12, variant };
}

/**
 * Avalia se (ix, iz) está dentro de um Pequeno Lago de Lava na planície da Ilha Central.
 * Retorna:
 * - 0 se fora,
 * - 1 se na margem vulcânica de Basalto Escuro / Bloco de Magma,
 * - 2 se dentro da bacia de lava (lava em displayY = -502..-499, ar em -498, fundo selado em -503).
 */
export function evaluateCentralSmallLavaLakeMode(ix: number, iz: number, seed: number): number {
  // 4 pequenos lagos de lava cenográficos próximos à esplanada inicial (mas fora da rota da escadaria)
  const fixedPools: ReadonlyArray<readonly [number, number, number]> = [
    [56, 146, 8.0],
    [-58, 142, 8.5],
    [62, 198, 9.5],
    [-64, 194, 9.0],
  ];
  const nWarp = (valueNoise2D(ix * 0.14, iz * 0.14, seed + 8629) - 0.5) * 1.8;

  for (let i = 0; i < fixedPools.length; i++) {
    const [px, pz, prad] = fixedPools[i];
    const d = Math.hypot(ix - px, iz - pz) + nWarp;
    if (d <= prad) return 2;
    if (d <= prad + 1.8) return 1;
  }

  // Grade geral de 68x68 blocos para pequenos lagos de lava espalhados pela Ilha Central
  const pcx = Math.floor(ix / 68);
  const pcz = Math.floor(iz / 68);
  const hPool = hash2D(pcx, pcz, seed + 8647);
  if (hPool > 0.38) return 0;

  const px = pcx * 68 + 20 + Math.round(hash2D(pcx, pcz, seed + 8663) * 28);
  const pz = pcz * 68 + 20 + Math.round(hash2D(pcx, pcz, seed + 8677) * 28);

  if (Math.hypot(px, pz) > INFERNO_CONFIG.CENTRAL_ISLAND.baseRadius - 120) return 0;
  if (Math.hypot(px / 192.0, (pz + 38.0) / 162.0) <= 1.05) return 0;
  if (Math.hypot(px / 68.0, (pz - 124.0) / 72.0) <= 1.05) return 0;

  // Não sobrepõe estruturas da grade 110x110
  const st = getCentralStructureForCell(Math.floor(px / 110), Math.floor(pz / 110), seed);
  if (st && Math.hypot(px - st.centerX, pz - st.centerZ) <= st.radius + 14) return 0;

  const prad = 6.0 + hash2D(pcx, pcz, seed + 8689) * 4.2;
  const d = Math.hypot(ix - px, iz - pz) + nWarp;
  if (d <= prad) return 2;
  if (d <= prad + 1.8) return 1;
  return 0;
}

/**
 * Avalia os Picos Pontudos (agulhas vulcânicas íngremes de Pedra Infernal, Basalto Escuro e Magma)
 * espalhados pela Ilha Central para ornamentar a paisagem.
 * Retorna a altura do pico na coluna (ix, iz) acima do solo local, ou 0 se não houver pico.
 */
export function evaluateCentralSharpSpikeColumn(
  ix: number,
  iz: number,
  seed: number
): { spikeHeight: number; isTipOrVein: boolean; isBasalt: boolean } {
  // Picos pontudos cenográficos nos arredores da esplanada e da montanha do crânio
  const fixedSpikes: ReadonlyArray<readonly [number, number, number, number]> = [
    [40, 122, 3.4, 16],
    [-42, 120, 3.5, 17],
    [78, 114, 3.8, 20],
    [-80, 116, 3.8, 19],
    [44, 182, 3.2, 14],
    [-46, 180, 3.3, 15],
  ];
  for (let i = 0; i < fixedSpikes.length; i++) {
    const [sx, sz, sRad, sMaxH] = fixedSpikes[i];
    const dist = Math.hypot(ix - sx, iz - sz);
    if (dist <= sRad) {
      const norm = dist / sRad;
      const h = Math.max(1, Math.round(sMaxH * Math.pow(1.0 - norm, 1.42)));
      return {
        spikeHeight: h,
        isTipOrVein: norm <= 0.28 || Math.abs(ix - sx) === 0,
        isBasalt: norm <= 0.68,
      };
    }
  }

  const gcx = Math.floor(ix / 34);
  const gcz = Math.floor(iz / 34);
  const hSpike = hash2D(gcx, gcz, seed + 8707);
  if (hSpike > 0.30) {
    return { spikeHeight: 0, isTipOrVein: false, isBasalt: false };
  }

  const sx = gcx * 34 + 9 + Math.round(hash2D(gcx, gcz, seed + 8719) * 16);
  const sz = gcz * 34 + 9 + Math.round(hash2D(gcx, gcz, seed + 8731) * 16);

  if (Math.hypot(sx, sz) > INFERNO_CONFIG.CENTRAL_ISLAND.baseRadius - 90) {
    return { spikeHeight: 0, isTipOrVein: false, isBasalt: false };
  }
  if (Math.hypot(sx / 188.0, (sz + 38.0) / 158.0) <= 1.04) {
    return { spikeHeight: 0, isTipOrVein: false, isBasalt: false };
  }
  if (Math.hypot(sx / 64.0, (sz - 124.0) / 68.0) <= 1.04) {
    return { spikeHeight: 0, isTipOrVein: false, isBasalt: false };
  }

  const st = getCentralStructureForCell(Math.floor(sx / 110), Math.floor(sz / 110), seed);
  if (st && Math.hypot(sx - st.centerX, sz - st.centerZ) <= st.radius + 8) {
    return { spikeHeight: 0, isTipOrVein: false, isBasalt: false };
  }

  const sRad = 2.5 + hash2D(gcx, gcz, seed + 8747) * 1.9; // [2.5 .. 4.4]
  const sMaxH = 10 + Math.floor(hash2D(gcx, gcz, seed + 8761) * 13); // [10 .. 22]
  const dist = Math.hypot(ix - sx, iz - sz);
  if (dist > sRad) {
    return { spikeHeight: 0, isTipOrVein: false, isBasalt: false };
  }

  const norm = dist / sRad;
  const h = Math.max(1, Math.round(sMaxH * Math.pow(1.0 - norm, 1.42)));
  return {
    spikeHeight: h,
    isTipOrVein: norm <= 0.26 || (Math.abs(ix - sx) === 0 && norm <= 0.65),
    isBasalt: norm <= 0.72,
  };
}

/**
 * Avalia o voxel 3D das Estruturas de Basalto Escuro e Bloco de Magma e das Montanhas Escavadas com Portais
 * e Interior Detalhado na Ilha Central.
 * Retorna:
 * - 0 se fora da estrutura,
 * - -1 se for espaço interno escavado (portais, salões internos, arcos e câmaras),
 * - ou o ID do bloco sólido/fluido (DARK_BASALT, MAGMA_BLOCK, HELLSTONE, LAVA).
 */
export function evaluateCentralIslandStructureVoxel(
  ix: number,
  displayY: number,
  iz: number,
  baseGroundY: number,
  st: CentralStructureDescriptor
): number {
  const dx = ix - st.centerX;
  const dz = iz - st.centerZ;
  const absDx = Math.abs(dx);
  const absDz = Math.abs(dz);
  const dy = displayY - baseGroundY; // 0 no nível da fundação da estrutura
  const dist = Math.hypot(dx, dz);

  if (dist > st.radius + 2 || dy < -4 || dy > st.maxHeight + 2) {
    return 0;
  }

  // =========================================================================
  // A) MONTANHA ESCAVADA COM PORTAIS DE ENTRADA E INTERIOR DETALHADO (dy = 0 .. 25)
  // =========================================================================
  if (st.archetype === 'hollow_portal_mountain') {
    const angle = Math.atan2(dz, dx);
    const cliffWarp = 0.04 * Math.sin(angle * 5.0 + st.variant) + 0.03 * Math.cos(angle * 7.0);
    const effRad = 34.0 * (1.0 + cliffWarp);
    const normMtn = dist / effRad;

    const minAxis = Math.min(absDx, absDz);
    const maxAxis = Math.max(absDx, absDz);

    // 1. Quatro Portais Monumentais de Acesso nas faces Norte, Sul, Leste e Oeste (minAxis <= 6, maxAxis = 20..36)
    if (minAxis <= 6 && maxAxis >= 19 && maxAxis <= 36 && dy >= 0 && dy <= 16) {
      // Piso de entrada e degraus externos pavimentados em Basalto Escuro com passadeira central de Magma
      if (dy === 0 || (dy === 1 && maxAxis <= 34)) {
        if (minAxis <= 1) return BlockType.MAGMA_BLOCK;
        return BlockType.DARK_BASALT;
      }
      const archTopY = Math.round(12.0 - (minAxis / 4.0) * (minAxis / 4.0) * 3.0);
      // Corredor do portal 100% aberto dando acesso direto ao interior da montanha
      if (minAxis <= 3 && dy >= 2 && dy <= archTopY - 1) {
        return -1;
      }
      // Moldura incandescente do Portal em Bloco de Magma (pilares internos minAxis === 4 e arco superior)
      if (
        maxAxis >= 24 &&
        maxAxis <= 32 &&
        ((minAxis === 4 && dy >= 2 && dy <= archTopY) ||
          (minAxis <= 4 && dy >= archTopY && dy <= archTopY + 1))
      ) {
        return BlockType.MAGMA_BLOCK;
      }
      // Colunas externas e frontão escalonado do Portal em Basalto Escuro com brasões de Magma
      if (maxAxis >= 24 && maxAxis <= 33 && minAxis <= 6 && dy <= 15 - (minAxis > 4 ? minAxis - 4 : 0)) {
        if (dy === 14 && minAxis <= 2) return BlockType.MAGMA_BLOCK;
        return BlockType.DARK_BASALT;
      }
      // Limpa espaço acima da rampa externa fora da parede (maxAxis > 32)
      if (maxAxis > 32 && dy >= 2) {
        return -1;
      }
    }

    // 2. Interior Detalhado da Montanha (dist <= 22, dy = 1 .. 19)
    if (dist <= 22.0 && dy >= 0 && dy <= 25) {
      // Piso do grande salão interno em Basalto Escuro com octagrama e trilhas de Bloco de Magma
      if (dy === 0 || dy === 1) {
        if (minAxis <= 1 || Math.abs(dist - 13.5) <= 0.8 || Math.abs(dist - 6.8) <= 0.7) {
          return BlockType.MAGMA_BLOCK;
        }
        return BlockType.DARK_BASALT;
      }

      // Óculo central no teto da montanha com anel de Magma (dist <= 4.5, dy >= 18)
      if (dy >= 18 && dist <= 4.5) {
        if (dist <= 3.0) return -1;
        return BlockType.MAGMA_BLOCK;
      }

      const vaultTopY = Math.round(19.0 - (dist / 22.0) * (dist / 22.0) * 6.0);
      if (dy <= vaultTopY) {
        // A) Estrutura Central Interna (Santuário / Forja de Lava / Pavilhão Interno em dist <= 6.2)
        if (dist <= 6.2 && dy <= 15) {
          // Plataforma escalonada de Basalto Escuro (dy = 2..3)
          if (dy === 2 || (dy === 3 && dist <= 4.8)) {
            if (minAxis <= 1) return BlockType.MAGMA_BLOCK;
            return BlockType.DARK_BASALT;
          }
          // Bacia central de Lava incandescente e fonte vertical (dist <= 2.4)
          if (dist <= 2.4 && dy >= 3 && dy <= 5) {
            if (dist <= 1.3 && dy === 4) return BlockType.LAVA;
            if (dy === 5 && dist > 1.3) return BlockType.MAGMA_BLOCK;
            return dy <= 4 ? BlockType.DARK_BASALT : -1;
          }
          if (st.variant === 1 && dist <= 1.1 && dy >= 5 && dy <= vaultTopY) {
            return BlockType.LAVA; // Cascata central de lava descendo do óculo até a forja interna
          }
          // 4 Pilares do pavilhão central (|dx| = 3..4, |dz| = 3..4, dy = 4..10) + Cúpula interna (dy = 11..14)
          if (absDx >= 3 && absDx <= 4 && absDz >= 3 && absDz <= 4 && dy >= 4 && dy <= 10) {
            return dy === 7 || dy === 10 ? BlockType.MAGMA_BLOCK : BlockType.DARK_BASALT;
          }
          if (dy >= 11 && dy <= 14 && dist <= 5.2 - (dy - 11) * 1.1) {
            return dy === 14 ? BlockType.MAGMA_BLOCK : BlockType.DARK_BASALT;
          }
          return -1;
        }

        // B) 8 Colunas Monumentais do Salão Interno (|dx| = 9..11, |dz| = 9..11)
        if (absDx >= 9 && absDx <= 11 && absDz >= 9 && absDz <= 11) {
          if (dy === 2 || dy === 8 || dy === 13) return BlockType.MAGMA_BLOCK;
          return BlockType.DARK_BASALT;
        }

        // C) 4 Câmaras/Alcovas Laterais com Estruturas Básicas (altares laterais, totens de magma e bancadas)
        if (dist >= 15.5 && absDx >= 6 && absDz >= 6) {
          // Bancada/altar lateral em Basalto Escuro (dy = 2..3) e Totem de Magma nos cantos (dy = 2..6)
          if (dist >= 18.5 && dy <= 3) {
            return dy === 3 && (absDx + absDz) % 2 === 0 ? BlockType.MAGMA_BLOCK : BlockType.DARK_BASALT;
          }
          if (absDx >= 12 && absDx <= 13 && absDz >= 12 && absDz <= 13 && dy <= 6) {
            return dy >= 5 ? BlockType.MAGMA_BLOCK : BlockType.DARK_BASALT;
          }
        }

        // D) Frisos de Magma nas paredes circulares internas do salão (dist >= 20.8)
        if (dist >= 20.8) {
          if (dy === 5 || dy === 11) return BlockType.MAGMA_BLOCK;
          return BlockType.DARK_BASALT;
        }

        return -1; // Salão interno amplo e transitável!
      }
    }

    // 3. Corpo Externo da Montanha estilo Mesa (até 25 blocos de altura)
    if (normMtn <= 1.0 && dy >= 0 && dy <= 25) {
      const mtnMaxY =
        normMtn <= 0.78
          ? 25
          : Math.round(25.0 * smoothstep(Math.max(0.0, 1.0 - (normMtn - 0.78) / 0.22)));
      if (dy <= mtnMaxY) {
        // Nervuras externas de Basalto Escuro e Bloco de Magma ao redor da coroa da montanha
        if (normMtn >= 0.76 && (dy === 16 || dy === 22) && minAxis <= 8) {
          return BlockType.MAGMA_BLOCK;
        }
        if (normMtn >= 0.78 && minAxis >= 5 && minAxis <= 7 && dy <= 18) {
          return BlockType.DARK_BASALT;
        }
        return BlockType.HELLSTONE;
      }
    }
    return 0;
  }

  // =========================================================================
  // B) TORRE DE OBSERVAÇÃO / FAROL RITUAL (watchtower, dy = 0 .. 23)
  // =========================================================================
  if (st.archetype === 'watchtower') {
    if (absDx > 9 || absDz > 9 || dy > 23) return 0;

    // Base escalonada (dy = 0..3) com escadas nos 4 lados
    if (dy <= 3) {
      const maxBase = 9 - Math.max(0, dy - 1);
      const inStair = Math.min(absDx, absDz) <= 2 && Math.max(absDx, absDz) <= 9 - dy + 1;
      if ((absDx <= maxBase && absDz <= maxBase) || inStair) {
        if (dy === 3 && Math.max(absDx, absDz) === maxBase) return BlockType.MAGMA_BLOCK;
        return BlockType.DARK_BASALT;
      }
      return 0;
    }

    // Câmara interna no térreo da torre (|dx| <= 3, |dz| <= 3, dy = 4..9) e entradas em arco (min <= 1, dy = 4..7)
    if (dy >= 4 && dy <= 9) {
      if (Math.min(absDx, absDz) <= 1 && Math.max(absDx, absDz) <= 6 && dy <= 7) {
        return -1; // Portas de entrada nos 4 lados
      }
      if (absDx <= 3 && absDz <= 3) {
        // Brasão/totem central de Magma no centro da torre
        if (absDx <= 1 && absDz <= 1 && dy <= 6) {
          return dy === 6 ? BlockType.MAGMA_BLOCK : BlockType.DARK_BASALT;
        }
        return -1;
      }
    }

    // Fuste principal da torre com contrafortes de canto e fendas verticais de Bloco de Magma (dy = 4..17)
    if (dy >= 4 && dy <= 17) {
      const inShaft = absDx <= 5 && absDz <= 5;
      const inButtress = absDx <= 6 && absDz <= 6 && (absDx >= 4 && absDz >= 4);
      if (inShaft || inButtress) {
        if (dy >= 7 && dy <= 15 && Math.min(absDx, absDz) <= 1 && Math.max(absDx, absDz) === 5) {
          return BlockType.MAGMA_BLOCK;
        }
        return BlockType.DARK_BASALT;
      }
      return 0;
    }

    // Plataforma de observação em balanço, ameias e pira/farol de Magma e Fogo no topo (dy = 18..23)
    if (dy >= 18 && dy <= 23) {
      const crownSpan = dy === 18 ? 6 : 7;
      if (absDx <= crownSpan && absDz <= crownSpan) {
        if (dy <= 19) {
          if (Math.max(absDx, absDz) === crownSpan && dy === 19) return BlockType.MAGMA_BLOCK;
          return BlockType.DARK_BASALT;
        }
        // Pira central incandescente no topo da torre (|dx| <= 2, |dz| <= 2)
        if (absDx <= 2 && absDz <= 2 && dy <= 22) {
          if (absDx <= 1 && absDz <= 1 && dy >= 21) return BlockType.MAGMA_BLOCK;
          return BlockType.DARK_BASALT;
        }
        if (absDx <= 1 && absDz <= 1 && dy === 23) {
          return BlockType.FIRE;
        }
        // Ameias e pináculos de canto no parapeito superior
        if (Math.max(absDx, absDz) === 7) {
          const isCorner = absDx >= 6 && absDz >= 6;
          const isMerlon = (absDx + absDz) % 2 === 0;
          if (isCorner && dy <= 23) return dy === 23 ? BlockType.MAGMA_BLOCK : BlockType.DARK_BASALT;
          if (isMerlon && dy <= 21) return BlockType.DARK_BASALT;
        }
      }
    }
    return 0;
  }

  // =========================================================================
  // C) TEMPLO DE LAVA E FONTE CERIMONIAL (lava_temple, dy = 0 .. 17)
  // =========================================================================
  if (st.archetype === 'lava_temple') {
    if (dist > 13.5 || dy > 17) return 0;
    const minAxis = Math.min(absDx, absDz);

    // Base escalonada circular com fosso anelar de Lava (dy = 0..3)
    if (dy <= 3) {
      if (dist <= 13.0 - dy * 0.6) {
        // Fosso anelar de Lava em dy = 2..3 (dist entre 7.2 e 9.6, exceto nas 4 pontes cardeais minAxis <= 2)
        if (dy >= 2 && dist >= 7.2 && dist <= 9.6 && minAxis > 2) {
          return dy === 2 ? BlockType.LAVA : -1;
        }
        if (dy === 3 && Math.abs(dist - 10.2) <= 0.7) return BlockType.MAGMA_BLOCK;
        return BlockType.DARK_BASALT;
      }
      return 0;
    }

    // 8 Colunas do templo (dist ~ 10.2, dy = 4..12)
    if (dy >= 4 && dy <= 12 && dist >= 9.2 && dist <= 11.2) {
      const octAngle = Math.abs(Math.sin(Math.atan2(dz, dx) * 4.0));
      if (octAngle >= 0.86) {
        return dy === 4 || dy === 8 || dy === 12 ? BlockType.MAGMA_BLOCK : BlockType.DARK_BASALT;
      }
    }

    // Anel superior de coroamento do templo (dy = 13..15, dist = 8.5..11.2)
    if (dy >= 13 && dy <= 15 && dist >= 8.5 && dist <= 11.2) {
      return dy === 14 ? BlockType.MAGMA_BLOCK : BlockType.DARK_BASALT;
    }

    // Fonte central de Lava com cascatas incandescentes (dist <= 4.5, dy = 4..16)
    if (dist <= 4.5 && dy >= 4 && dy <= 16) {
      if (dist <= 1.6 && dy <= 15) {
        return BlockType.LAVA;
      }
      if (dist <= 3.6 && (dy <= 5 || (dy >= 12 && dy <= 14))) {
        return dy === 14 ? BlockType.MAGMA_BLOCK : BlockType.DARK_BASALT;
      }
    }
    return 0;
  }

  // =========================================================================
  // D) ALTAR RITUAL, OBELISCO E PEDRAS RÚNICAS (ritual_altar, dy = 0 .. 19)
  // =========================================================================
  if (st.archetype === 'ritual_altar') {
    if (dist > 11.5 || dy > 19) return 0;

    // Plataforma octogonal em 4 degraus com frisos de Bloco de Magma (dy = 0..4)
    if (dy <= 4) {
      if (dist <= 11.2 - dy * 1.1) {
        if (dy >= 2 && Math.abs(dist - (11.2 - dy * 1.1)) <= 0.75) {
          return BlockType.MAGMA_BLOCK;
        }
        return BlockType.DARK_BASALT;
      }
      return 0;
    }

    // 4 Pedras Rúnicas (Monólitos de Basalto com núcleo de Magma) nos cantos diagonais (|dx| = 5..7, |dz| = 5..7, dy = 3..11)
    if (absDx >= 5 && absDx <= 7 && absDz >= 5 && absDz <= 7 && dy >= 3 && dy <= 11) {
      if (absDx === 6 && absDz === 6) {
        return dy >= 5 && dy <= 9 ? BlockType.MAGMA_BLOCK : BlockType.DARK_BASALT;
      }
      if ((absDx === 6 || absDz === 6) && dy <= 10) {
        return BlockType.DARK_BASALT;
      }
    }

    // Obelisco Central com veios verticais e cristal ritual de Bloco de Magma no ápice (|dx| <= 2, |dz| <= 2, dy = 5..19)
    if (absDx <= 2 && absDz <= 2 && dy >= 5 && dy <= 19) {
      const obeliskSpan = dy <= 13 ? 2 : 1;
      if (absDx <= obeliskSpan && absDz <= obeliskSpan) {
        if (dy >= 15 || (Math.min(absDx, absDz) === 0 && dy >= 7 && dy <= 13)) {
          return BlockType.MAGMA_BLOCK;
        }
        return BlockType.DARK_BASALT;
      }
    }
    return 0;
  }

  // =========================================================================
  // E) RUÍNAS ANTIGAS / VILA ABANDONADA (ancient_ruins, dy = 0 .. 15)
  // =========================================================================
  if (st.archetype === 'ancient_ruins') {
    if (absDx > 11 || absDz > 11 || dy > 15) return 0;

    // Piso do complexo em Basalto Escuro com veios de Magma (dy = 0..1)
    if (dy <= 1) {
      if (dy === 1 && (absDx + absDz) % 7 === 0) return BlockType.MAGMA_BLOCK;
      return BlockType.DARK_BASALT;
    }

    // Fogueira/braseiro central no pátio das ruínas (|dx| <= 1, |dz| <= 1, dy = 2..4)
    if (absDx <= 1 && absDz <= 1 && dy <= 4) {
      if (dy === 4) return absDx === 0 && absDz === 0 ? BlockType.FIRE : 0;
      return dy === 3 && absDx === 0 && absDz === 0 ? BlockType.MAGMA_BLOCK : BlockType.DARK_BASALT;
    }

    // Muralhas externas e divisórias internas parcialmente destruídas (altura variável determinística)
    const onOuterWall = absDx === 10 || absDz === 10;
    const onInnerKeep = (absDx === 5 && absDz >= 4) || (absDz === 5 && absDx >= 4);
    const isCornerTower = absDx >= 8 && absDx <= 11 && absDz >= 8 && absDz <= 11;

    if (isCornerTower) {
      const towerMaxY = dx > 0 && dz > 0 ? 15 : 12;
      if (dy <= towerMaxY) {
        if (absDx === 9 && absDz === 9 && dy < towerMaxY) return -1;
        if (dy === towerMaxY && (absDx === 9 || absDz === 9)) return BlockType.MAGMA_BLOCK;
        return BlockType.DARK_BASALT;
      }
      return 0;
    }

    if (onOuterWall || onInnerKeep) {
      // Portões em arco nas faces cardeais
      if (Math.min(absDx, absDz) <= 2 && dy <= 6) {
        return dy === 6 ? BlockType.MAGMA_BLOCK : -1;
      }
      const ruinWave = hash2D(ix, iz, 8819);
      const wallMaxY = Math.round(5 + ruinWave * 7);
      if (dy <= wallMaxY) {
        return dy === wallMaxY && ruinWave > 0.72 ? BlockType.MAGMA_BLOCK : BlockType.DARK_BASALT;
      }
    }
    return 0;
  }

  // =========================================================================
  // F) ARCO MONUMENTAL / VIADUTO CERIMONIAL (ceremonial_arch, dy = 0 .. 17)
  // =========================================================================
  if (st.archetype === 'ceremonial_arch') {
    if (absDx > 12 || absDz > 5 || dy > 17) return 0;

    // Duas torres-pilar laterais (|dx| = 6..12, |dz| <= 4, dy = 0..16)
    if (absDx >= 6 && absDx <= 12 && absDz <= 4 && dy <= 16) {
      if (absDx >= 8 && absDx <= 10 && absDz <= 2 && dy >= 2 && dy <= 11) {
        return -1; // Câmara oca nos pilares
      }
      if ((dy === 16 || dy === 8) && (absDx === 12 || absDz === 4)) {
        return BlockType.MAGMA_BLOCK;
      }
      return BlockType.DARK_BASALT;
    }

    // Grande vão em arco central (|dx| < 6, |dz| <= 3) e tabuleiro superior do viaduto (dy = 11..15)
    if (absDx < 6 && absDz <= 3) {
      const archVaultY = Math.round(10.0 - (absDx / 6.0) * (absDx / 6.0) * 5.0);
      if (dy >= archVaultY && dy <= 13) {
        if (absDz === 3 && dy === archVaultY) return BlockType.MAGMA_BLOCK;
        return BlockType.DARK_BASALT;
      }
      if (dy === 14 && absDz === 3) {
        return absDx % 2 === 0 ? BlockType.MAGMA_BLOCK : BlockType.DARK_BASALT;
      }
    }
    return 0;
  }

  // =========================================================================
  // G) POÇO DE LAVA FORTIFICADO (lava_well, dy = -3 .. 10)
  // =========================================================================
  if (st.archetype === 'lava_well') {
    if (dist > 11.0 || dy > 10) return 0;

    // Caldeira interna de Lava (dist <= 5.5, dy = -3..2)
    if (dist <= 5.5) {
      if (dy === -3) return BlockType.DARK_BASALT;
      if (dy >= -2 && dy <= 1) return BlockType.LAVA;
      return -1;
    }

    // Muralha chanfrada do poço em Basalto Escuro e Magma (dist = 5.5..10.5, dy = -3..9)
    const wallTopY = dist <= 8.0 ? 7 : 4;
    if (dy <= wallTopY) {
      if (dy === wallTopY || (dist <= 6.6 && (dy === 2 || dy === 5))) {
        return BlockType.MAGMA_BLOCK;
      }
      return BlockType.DARK_BASALT;
    }
    // 4 Pilares de canto sobre a muralha do poço (dy = 8..10)
    if (absDx >= 5 && absDx <= 6 && absDz >= 5 && absDz <= 6 && dy <= 10) {
      return dy === 10 ? BlockType.MAGMA_BLOCK : BlockType.DARK_BASALT;
    }
    return 0;
  }

  return 0;
}

/**
 * Calcula a elevação da Grande Montanha Soberana (40 blocos de altura >= 35 blocos) na Ilha Central,
 * sobre a qual repousa intacta toda a Fortaleza do Crânio Gigante e seu lago de lava em volta.
 */
export function evaluateSkullSovereignMountainHeight(ix: number, iz: number, seed: number): number {
  const mountainHeight = INFERNO_CONFIG.SKULL_FORTRESS.mountainHeight; // 40 blocos (>= 35 blocos)
  const dx = ix - INFERNO_CONFIG.SKULL_FORTRESS.centerX;
  const dzLake = iz - (INFERNO_CONFIG.SKULL_FORTRESS.centerZ + 4.0); // Centrado em (0, -38) para envolver todo o lago de lava e a cabeceira da ponte

  const angle = Math.atan2(dzLake, dx);
  const rimWarp =
    0.035 * Math.sin(angle * 5.0 + 0.4) +
    0.025 * Math.cos(angle * 8.0 - 0.9) +
    (valueNoise2D(ix * 0.02, iz * 0.02, seed + 6907) - 0.5) * 0.05;

  // Platô superior amplo (rx ~ 136, rz ~ 106) que sustenta 100% do crânio e seu lago de lava com margem rochosa firme
  const plateauRx = 136.0 * (1.0 + rimWarp);
  const plateauRz = 106.0 * (1.0 + rimWarp * 0.8);
  const normDist = Math.hypot(dx / plateauRx, dzLake / plateauRz);

  let mainMtnH = 0;
  if (normDist <= 1.0) {
    mainMtnH = mountainHeight;
  } else if (normDist < 1.28) {
    // Encosta íngreme estilo Mesa com dois patamares rochosos intermediários descendo 40 blocos até a planície
    const u = 1.0 - (normDist - 1.0) / 0.28; // 1.0 no topo -> 0.0 na base
    let profile: number;
    if (u < 0.36) {
      profile = smoothstep(u / 0.36) * 0.38;
    } else if (u < 0.46) {
      profile = 0.38 + ((u - 0.36) / 0.10) * 0.03;
    } else if (u < 0.72) {
      profile = 0.41 + smoothstep((u - 0.46) / 0.26) * 0.34;
    } else if (u < 0.80) {
      profile = 0.75 + ((u - 0.72) / 0.08) * 0.03;
    } else {
      profile = 0.78 + smoothstep((u - 0.80) / 0.20) * 0.22;
    }
    mainMtnH = Math.round(profile * mountainHeight);
  }

  // Contraforte sul que sustenta a escadaria monumental desde o topo da montanha (z = 56) até a planície (z = 136)
  let stairButtressH = 0;
  const dzFort = iz - INFERNO_CONFIG.SKULL_FORTRESS.centerZ;
  if (dzFort >= 92 && dzFort <= 182 && Math.abs(dx) <= 22) {
    const stairTargetH = Math.max(0, mountainHeight - Math.max(0, Math.floor((dzFort - 97) / 2)));
    const sideFade = Math.abs(dx) <= 15 ? 1.0 : 1.0 - smoothstep((Math.abs(dx) - 15.0) / 7.0);
    stairButtressH = Math.round(stairTargetH * sideFade);
  }

  return Math.max(mainMtnH, stairButtressH);
}

/**
 * Calcula a elevação das formações montanhosas estilo Mesa (chapadas de topo plano e encostas íngremes)
 * exclusivas da Ilha Central.
 * - Levemente espaçadas entre si (separadas por planícies/corredores do solo base da ilha central).
 * - Baixa iteração de ruído (apenas 2 oitavas suaves + 1 oitava de modulação de platô) para evitar excesso de iteração entre elas.
 * - Altura máxima estrita de 25 blocos acima do solo base da Ilha Central.
 */
export function evaluateCentralIslandMesaHeight(
  ix: number,
  iz: number,
  normDistTop: number,
  seed: number
): number {
  // 1. Zona de exclusão suave ao redor da Montanha de 40 blocos da Caveira, sua Escadaria Sul e Esplanada de Chegada (X=0, Z=144)
  const skullMtnClearance = Math.hypot(ix / 184.0, (iz + 38.0) / 154.0);
  const stairAndPlazaClearance = Math.hypot(ix / 62.0, (iz - 122.0) / 68.0);
  const minCoreClearance = Math.min(skullMtnClearance, stairAndPlazaClearance);
  if (minCoreClearance <= 1.0) {
    return 0;
  }
  const coreMask = minCoreClearance >= 1.16 ? 1.0 : smoothstep((minCoreClearance - 1.0) / 0.16);

  // 2. Transição suave antes da borda externa da Ilha Central
  if (normDistTop >= 0.94) {
    return 0;
  }
  const rimMask = normDistTop <= 0.85 ? 1.0 : 1.0 - smoothstep((normDistTop - 0.85) / 0.09);

  // 3. Distorção de domínio leve (1 única oitava suave) para formato natural de chapada sem exagerar na iteração
  const warpX = (valueNoise2D(ix * 0.0042, iz * 0.0042, seed + 7013) - 0.5) * 24.0;
  const warpZ = (valueNoise2D(ix * 0.0042, iz * 0.0042, seed + 7027) - 0.5) * 24.0;
  const wx = ix + warpX;
  const wz = iz + warpZ;

  // 4. Ruído principal das Mesas com apenas 2 oitavas (baixa iteração) e escala espaçada
  // mantendo as formações montanhosas levemente espaçadas entre si por corredores planos
  const nMesa = fbm2D(wx, wz, 0.0064, 2, seed + 7109);

  // Limiar de espaçamento: valores <= 0.518 permanecem no solo base da ilha central
  const baseThreshold = 0.518;
  if (nMesa <= baseThreshold) {
    return 0;
  }

  // Transição íngreme da base (0.518) até o platô superior plano da mesa (0.604)
  const cliffSpan = 0.086;
  const u = Math.min(1.0, (nMesa - baseThreshold) / cliffSpan);

  // Perfil geométrico estilo Mesa: paredões íngremes com um degrau/patamar intermediário e topo plano (u === 1.0)
  let mesaProfile: number;
  if (u >= 1.0) {
    mesaProfile = 1.0;
  } else if (u < 0.46) {
    // Escarpa inferior íngreme
    mesaProfile = smoothstep(u / 0.46) * 0.54;
  } else if (u < 0.58) {
    // Patamar/degrau rochoso intermediário característico de mesa
    mesaProfile = 0.54 + ((u - 0.46) / 0.12) * 0.04;
  } else {
    // Escarpa superior íngreme até o topo plano da mesa
    mesaProfile = 0.58 + smoothstep((u - 0.58) / 0.42) * 0.42;
  }

  // 5. Altura do platô de cada formação mesa (1 oitava suave em larga escala), limitada estritamente a 25 blocos
  const nPlateau = valueNoise2D(wx * 0.0026, wz * 0.0026, seed + 7237);
  const maxMesaHeight = 25;
  // Patamares discretos de topo plano entre 16 e 25 blocos (as maiores atingem exatamente 25 blocos de altura)
  const plateauCap = Math.min(maxMesaHeight, 16 + Math.floor(nPlateau * 12.0));
  const effectiveCap = Math.min(maxMesaHeight, Math.round(plateauCap * coreMask * rimMask));

  return Math.min(maxMesaHeight, Math.round(mesaProfile * effectiveCap));
}
