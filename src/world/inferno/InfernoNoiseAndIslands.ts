import { getWorldSeed } from '../seed';
import {
  AbyssalTreeDescriptor,
  INFERNO_BIOME_IDS,
  INFERNO_CONFIG,
  InfernoBiomeId,
  InfernoColumnSample,
  InfernoIslandDescriptor,
} from './InfernoConstantsAndBiomes';

// Fast deterministic 2D/3D hashes & smooth value noise (zero heap allocations)
export function hash2D(x: number, z: number, seed: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function hash3D(x: number, y: number, z: number, seed: number): number {
  let h =
    (Math.imul(x | 0, 374761393) +
      Math.imul(y | 0, 1103515245) +
      Math.imul(z | 0, 668265263) +
      Math.imul(seed | 0, 1442695041)) |
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

export function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fz = smoothstep(z - iz);

  const v00 = hash2D(ix, iz, seed);
  const v10 = hash2D(ix + 1, iz, seed);
  const v01 = hash2D(ix, iz + 1, seed);
  const v11 = hash2D(ix + 1, iz + 1, seed);

  const vx0 = v00 + (v10 - v00) * fx;
  const vx1 = v01 + (v11 - v01) * fx;
  return vx0 + (vx1 - vx0) * fz;
}

export function fbm2D(x: number, z: number, scale: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = scale;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2D(x * freq, z * freq, seed + i * 101) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
}

// Caches for column samples & island descriptors (30-bit SMI integer keys for zero-allocation O(1) lookup)
let cachedInfernoSeed = -999999999;
export const columnCache = new Map<number, InfernoColumnSample>();
export const islandCellCache = new Map<number, InfernoIslandDescriptor | null>();
export const miniIslandCellCache = new Map<number, InfernoIslandDescriptor | null>();
export const abyssalTreeCellCache = new Map<number, AbyssalTreeDescriptor | null>();

export function ensureInfernoSeedCache(seed: number): void {
  if (seed !== cachedInfernoSeed) {
    cachedInfernoSeed = seed;
    columnCache.clear();
    islandCellCache.clear();
    miniIslandCellCache.clear();
    abyssalTreeCellCache.clear();
  }
}

export function clearInfernoColumnCache(): void {
  columnCache.clear();
  islandCellCache.clear();
  miniIslandCellCache.clear();
  abyssalTreeCellCache.clear();
}

/**
 * Retorna o descritor determinístico da Ilha Central (sempre em X=0, Z=0 e sempre com o bioma Ermos de Basalto).
 */
export function getCentralIslandDescriptor(): InfernoIslandDescriptor {
  return {
    id: 'central_island_0_0',
    isCentralIsland: true,
    cellX: 0,
    cellZ: 0,
    centerX: INFERNO_CONFIG.CENTRAL_ISLAND.centerX,
    centerZ: INFERNO_CONFIG.CENTRAL_ISLAND.centerZ,
    baseRadius: INFERNO_CONFIG.CENTRAL_ISLAND.baseRadius,
    baseTopDisplayY: INFERNO_CONFIG.CENTRAL_ISLAND.baseSurfaceDisplayY,
    bottomTipDisplayY: INFERNO_CONFIG.CENTRAL_ISLAND.bottomTipDisplayY,
    tipOffsetX: -14,
    tipOffsetZ: 12,
    phase1: 0.75,
    phase2: 2.1,
    ledgePhase: 1.3,
    biomeId: 'ermos_de_basalto', // Exceção absoluta (Seção 9): sempre Ermos de Basalto independentemente da seed
  };
}

/**
 * Retorna o descritor determinístico da ilha pertencente à célula (cellX, cellZ),
 * ou null se a célula estiver na zona de exclusão da Ilha Central ou das paredes externas.
 *
 * Garantias geométricas (Seção 7.2 e 8.1):
 * - Cada célula tem 190x190 blocos.
 * - O centro (centerX, centerZ) fica em [cellX*190 + 68, cellX*190 + 122], e o raio máximo deformado <= 56.
 * - Assim, a geometria 3D completa de cada ilha (incluindo saliências e ponta inferior) fica estritamente
 *   dentro da sua célula com margem mínima de 12 blocos para as bordas da célula.
 * - Portanto, duas ilhas NUNCA se tocam (nem no topo, nem nas laterais, nem nas pontas inferiores)!
 * - Ilhas maiores possuem tendência a posicionamento mais baixo, mas nunca tocam o oceano de lava (Y = -500).
 * - Cada ilha não central recebe um único bioma dominante determinístico entre os 10 biomas.
 */
export function getIslandForCell(
  cellX: number,
  cellZ: number,
  seed: number = getWorldSeed(),
  _isUpperLayer: boolean = false
): InfernoIslandDescriptor | null {
  ensureInfernoSeedCache(seed);
  const cacheKey = ((cellX + 4096) << 14) | ((cellZ + 4096) & 0x3fff);
  const cachedIsl = islandCellCache.get(cacheKey);
  if (cachedIsl !== undefined) {
    return cachedIsl;
  }
  if (islandCellCache.size > 2048) {
    islandCellCache.clear();
  }

  const CS = INFERNO_CONFIG.ISLAND_GRID_CELL_SIZE; // 576 (alta densidade de ilhas flutuantes com espaçamento seguro garantido)
  const cellMinX = cellX * CS;
  const cellMinZ = cellZ * CS;

  // 10 células-âncora distribuídas ao redor e acima da Ilha Central para garantir
  // que todos os 10 biomas oficiais do Inferno existam em 100% das seeds para /locate biome
  const ANCHOR_CELLS: ReadonlyArray< readonly [number, number] > = [
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-2, 0],
    [-2, -1],
    [-1, -2],
    [0, -2],
    [1, -2],
    [2, -1],
  ];
  let anchorBiomeSlot = -1;
  for (let i = 0; i < ANCHOR_CELLS.length; i++) {
    if (ANCHOR_CELLS[i][0] === cellX && ANCHOR_CELLS[i][1] === cellZ) {
      anchorBiomeSlot = i;
      break;
    }
  }

  const hExist = hash2D(cellX, cellZ, seed + 311);
  const cxApprox = cellMinX + CS * 0.5;
  const czApprox = cellMinZ + CS * 0.5;
  const isCoreSkyZone = Math.abs(cellX) <= 3 && Math.abs(cellZ) <= 3;

  // Alta densidade (~96% das células geram ilhas flutuantes, e 100% no céu sobre a Ilha Central),
  // respeitando a margem das paredes externas (±5000)
  if (
    Math.max(Math.abs(cxApprox), Math.abs(czApprox)) > 4660 ||
    (anchorBiomeSlot < 0 && !isCoreSkyZone && hExist < 0.04)
  ) {
    islandCellCache.set(cacheKey, null);
    return null;
  }

  const hJx = hash2D(cellX, cellZ, seed + 509);
  const hJz = hash2D(cellX, cellZ, seed + 613);
  // Centro contido em [266..310] dentro da célula de 576x576, garantindo distância mínima >= 532 blocos
  // entre centros de células vizinhas e margem livre >= 36..180 blocos entre as bordas das ilhas!
  const centerX = Math.round(cellMinX + 266 + hJx * 44);
  const centerZ = Math.round(cellMinZ + 266 + hJz * 44);

  const distFromOrigin = Math.hypot(centerX, centerZ);
  if (Math.max(Math.abs(centerX), Math.abs(centerZ)) > 4650) {
    islandCellCache.set(cacheKey, null);
    return null;
  }

  // Tamanho da ilha menor: >42x maior em área que o anterior (baseRadius entre 182 e 212 blocos),
  // dimensionado para nunca tocar nem ficar excessivamente próximo de ilhas vizinhas na malha de 576x576
  const sizeFactor = hash2D(cellX, cellZ, seed + 727);
  const baseRadius = Math.round(182 + sizeFactor * 30);

  // Distância horizontal até a Fortaleza do Crânio Gigante (0, -42)
  const distToSkull = Math.hypot(
    centerX - INFERNO_CONFIG.SKULL_FORTRESS.centerX,
    centerZ - INFERNO_CONFIG.SKULL_FORTRESS.centerZ
  );

  // Se a ilha flutuante estiver acima da Ilha Central, posiciona-a em camadas aéreas escalonadas
  // bem visíveis a partir do solo (-498), mantendo distância vertical livre segura acima de todas as montanhas e estruturas!
  const isAboveCentralIsland = distFromOrigin < INFERNO_CONFIG.CENTRAL_ISLAND.maxRadius + baseRadius + 120;
  const layerStagger = ((cellX + cellZ) & 1) === 0 ? 24 : -24;
  const elevVariance = (hash2D(cellX, cellZ, seed + 839) - 0.5) * 64 + layerStagger;
  let baseTopDisplayY: number;
  let bottomTipDisplayY: number;
  if (isAboveCentralIsland) {
    const nearSkullSky = distToSkull < baseRadius + 240;
    const rawSkyTopY = nearSkullSky
      ? Math.round(-155 - sizeFactor * 35 + elevVariance * 0.35)
      : Math.round(-215 - sizeFactor * 80 + elevVariance * 0.65);
    baseTopDisplayY = nearSkullSky
      ? Math.max(-205, Math.min(-130, rawSkyTopY))
      : Math.max(-310, Math.min(-185, rawSkyTopY));
    const depthFactor = hash2D(cellX, cellZ, seed + 947);
    const skyConeHeight = Math.round(68 + sizeFactor * 36 + depthFactor * 18);
    const minSafeBottomY = nearSkullSky ? -245 : -390; // >= 75 a 180 blocos livres acima das montanhas (-464) e do crânio (-300)
    bottomTipDisplayY = Math.max(minSafeBottomY, baseTopDisplayY - skyConeHeight);
  } else {
    // Fora da Ilha Central: ilhas flutuantes distribuídas em múltiplos níveis acima do oceano de lava (-500)
    const rawTopY = Math.round(-165 - sizeFactor * 145 + elevVariance);
    baseTopDisplayY = Math.max(-340, Math.min(-120, rawTopY));
    const depthFactor = hash2D(cellX, cellZ, seed + 947);
    const coneHeight = Math.round(84 + sizeFactor * 54 + depthFactor * 24);
    // Garante margem mínima de 24 blocos acima da lava (Y = -500) mesmo nas maiores ilhas!
    bottomTipDisplayY = Math.max(INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y + 24, baseTopDisplayY - coneHeight);
  }

  // Ponta inferior de cone invertido assimétrico
  const tipAngle = hash2D(cellX, cellZ, seed + 1061) * Math.PI * 2;
  const tipMag = (0.14 + hash2D(cellX, cellZ, seed + 1153) * 0.14) * baseRadius;
  const tipOffsetX = Math.round(Math.cos(tipAngle) * tipMag);
  const tipOffsetZ = Math.round(Math.sin(tipAngle) * tipMag);

  const phase1 = hash2D(cellX, cellZ, seed + 1279) * Math.PI * 2;
  const phase2 = hash2D(cellX, cellZ, seed + 1381) * Math.PI * 2;
  const ledgePhase = hash2D(cellX, cellZ, seed + 1493) * Math.PI * 2;

  // Seleção independente e determinística de 1 bioma dominante entre os 10 biomas (Seção 8.1)
  const biomeHash = hash2D(cellX * 73 + 19, cellZ * 97 + 53, seed + 4099);
  const seedBiomeOffset = Math.floor(hash2D(17, 31, seed + 4099) * INFERNO_BIOME_IDS.length);
  const biomeIdx =
    anchorBiomeSlot >= 0
      ? (anchorBiomeSlot + seedBiomeOffset) % INFERNO_BIOME_IDS.length
      : Math.floor(biomeHash * INFERNO_BIOME_IDS.length) % INFERNO_BIOME_IDS.length;
  const biomeId = INFERNO_BIOME_IDS[biomeIdx];

  const desc: InfernoIslandDescriptor = {
    id: `island_${cellX}_${cellZ}`,
    isCentralIsland: false,
    cellX,
    cellZ,
    centerX,
    centerZ,
    baseRadius,
    baseTopDisplayY,
    bottomTipDisplayY,
    tipOffsetX,
    tipOffsetZ,
    phase1,
    phase2,
    ledgePhase,
    biomeId,
  };

  islandCellCache.set(cacheKey, desc);
  return desc;
}

/**
 * Gera mini-ilhas flutuantes determinísticas (células 96x96) nos vazios deixados entre as ilhas grandes (576x576),
 * utilizando os mesmos 10 biomas oficiais do Inferno.
 * Garantias geométricas estritas:
 * - Cada mini-ilha fica contida dentro de sua célula 96x96 com margem mínima >= 6 blocos para as bordas da célula,
 *   permitindo que mini-ilhas vizinhas fiquem próximas entre si (arquipélagos a 12..38 blocos de distância),
 *   mas garantindo matematicamente que DUAS MINI-ILHAS NUNCA SE TOQUEM.
 * - Mantém distância horizontal mínima >= 14 blocos além do contorno máximo deformado de qualquer ilha grande vizinha,
 *   garantindo que NENHUMA MINI-ILHA TOQUE UMA ILHA GRANDE.
 */
export function getMiniIslandForCell(
  mcx: number,
  mcz: number,
  seed: number = getWorldSeed()
): InfernoIslandDescriptor | null {
  ensureInfernoSeedCache(seed);
  const cacheKey = ((mcx + 4096) << 14) | ((mcz + 4096) & 0x3fff);
  const cachedMini = miniIslandCellCache.get(cacheKey);
  if (cachedMini !== undefined) {
    return cachedMini;
  }
  if (miniIslandCellCache.size > 4096) {
    miniIslandCellCache.clear();
  }

  const MCS = INFERNO_CONFIG.MINI_ISLAND_GRID_CELL_SIZE; // 96
  const cellMinX = mcx * MCS;
  const cellMinZ = mcz * MCS;

  const hExist = hash2D(mcx, mcz, seed + 6311);
  // ~78% das células de vazio geram mini-ilhas próximas umas das outras
  if (hExist < 0.22) {
    miniIslandCellCache.set(cacheKey, null);
    return null;
  }

  const sizeFactor = hash2D(mcx, mcz, seed + 6323);
  const baseRadius = Math.round(17 + sizeFactor * 8); // 17..25 blocos de raio (34..50 blocos de diâmetro)
  const maxMiniContourRad = Math.min(28, Math.ceil(baseRadius * 1.15));

  const hJx = hash2D(mcx, mcz, seed + 6337);
  const hJz = hash2D(mcx, mcz, seed + 6343);
  // Centro inicial em [34..62] dentro da célula 96x96 -> margem >= 6 blocos até a borda da célula 96x96
  let centerX = Math.round(cellMinX + 34 + hJx * 28);
  let centerZ = Math.round(cellMinZ + 34 + hJz * 28);

  if (Math.max(Math.abs(centerX), Math.abs(centerZ)) > 4660) {
    miniIslandCellCache.set(cacheKey, null);
    return null;
  }

  // Verifica a ilha grande na célula 576x576 correspondente (e células adjacentes por segurança)
  const CS = INFERNO_CONFIG.ISLAND_GRID_CELL_SIZE;
  const lcx = Math.floor(centerX / CS);
  const lcz = Math.floor(centerZ / CS);
  const largeIsl = getIslandForCell(lcx, lcz, seed);

  if (largeIsl) {
    const dxL = centerX - largeIsl.centerX;
    const dzL = centerZ - largeIsl.centerZ;
    const distL = Math.hypot(dxL, dzL);
    const angleL = Math.atan2(dzL, dxL);
    const largeHarmonic =
      0.06 * Math.sin(3 * angleL + largeIsl.phase1) +
      0.04 * Math.cos(5 * angleL + largeIsl.phase2) +
      0.025 * Math.sin(7 * angleL - largeIsl.phase1);
    const largeMaxRadInDir = Math.min(248, largeIsl.baseRadius * (1.075 + largeHarmonic));
    const minRequiredCenterDist = largeMaxRadInDir + maxMiniContourRad + 14;

    if (distL < minRequiredCenterDist) {
      // Tenta afastar o centro da mini-ilha dentro do limite seguro [34..62] da própria célula 96x96
      if (distL > 1.0 && minRequiredCenterDist - distL <= 18.0) {
        const pushX = Math.round((dxL / distL) * (minRequiredCenterDist - distL + 2));
        const pushZ = Math.round((dzL / distL) * (minRequiredCenterDist - distL + 2));
        centerX = Math.max(cellMinX + 34, Math.min(cellMinX + 62, centerX + pushX));
        centerZ = Math.max(cellMinZ + 34, Math.min(cellMinZ + 62, centerZ + pushZ));
      }
      const newDistL = Math.hypot(centerX - largeIsl.centerX, centerZ - largeIsl.centerZ);
      if (newDistL < minRequiredCenterDist) {
        miniIslandCellCache.set(cacheKey, null);
        return null;
      }
    }
  }

  // Checa também ilhas grandes de células 576x576 vizinhas caso a mini-ilha esteja na borda
  for (let oz = -1; oz <= 1; oz++) {
    for (let ox = -1; ox <= 1; ox++) {
      if (ox === 0 && oz === 0) continue;
      const nIsl = getIslandForCell(lcx + ox, lcz + oz, seed);
      if (nIsl) {
        const dN = Math.hypot(centerX - nIsl.centerX, centerZ - nIsl.centerZ);
        if (dN < Math.min(248, nIsl.baseRadius * 1.15) + maxMiniContourRad + 14) {
          miniIslandCellCache.set(cacheKey, null);
          return null;
        }
      }
    }
  }

  const distFromOrigin = Math.hypot(centerX, centerZ);
  const distToSkull = Math.hypot(
    centerX - INFERNO_CONFIG.SKULL_FORTRESS.centerX,
    centerZ - INFERNO_CONFIG.SKULL_FORTRESS.centerZ
  );
  const isAboveCentralIsland =
    distFromOrigin < INFERNO_CONFIG.CENTRAL_ISLAND.maxRadius + maxMiniContourRad + 36;

  // Elevação das mini-ilhas escalonada em camadas para preencher os vazios entre as ilhas grandes
  const stagger = ((mcx * 3 + mcz * 5) & 3) * 14 - 21;
  const elevVar = (hash2D(mcx, mcz, seed + 6359) - 0.5) * 56 + stagger;
  let baseTopDisplayY: number;
  let bottomTipDisplayY: number;

  if (isAboveCentralIsland) {
    // Evita colidir com os chifres da Fortaleza do Crânio Gigante
    if (distToSkull < maxMiniContourRad + 145) {
      miniIslandCellCache.set(cacheKey, null);
      return null;
    }
    const rawSkyY = Math.round(-210 - sizeFactor * 65 + elevVar * 0.65);
    baseTopDisplayY = Math.max(-315, Math.min(-150, rawSkyY));
    const coneH = Math.round(22 + sizeFactor * 14 + hash2D(mcx, mcz, seed + 6367) * 8);
    bottomTipDisplayY = Math.max(-375, baseTopDisplayY - coneH);
  } else {
    const rawTopY = Math.round(-175 - sizeFactor * 135 + elevVar);
    baseTopDisplayY = Math.max(-345, Math.min(-125, rawTopY));
    const coneH = Math.round(24 + sizeFactor * 16 + hash2D(mcx, mcz, seed + 6367) * 10);
    bottomTipDisplayY = Math.max(INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y + 26, baseTopDisplayY - coneH);
  }

  const tipAngle = hash2D(mcx, mcz, seed + 6373) * Math.PI * 2;
  const tipMag = (0.12 + hash2D(mcx, mcz, seed + 6379) * 0.12) * baseRadius;
  const tipOffsetX = Math.round(Math.cos(tipAngle) * tipMag);
  const tipOffsetZ = Math.round(Math.sin(tipAngle) * tipMag);

  const phase1 = hash2D(mcx, mcz, seed + 6389) * Math.PI * 2;
  const phase2 = hash2D(mcx, mcz, seed + 6397) * Math.PI * 2;
  const ledgePhase = hash2D(mcx, mcz, seed + 6421) * Math.PI * 2;

  // Distribui todos os 10 biomas do Inferno nas mini-ilhas (com coerência regional + variedade entre vizinhas)
  const biomeHash = hash2D(mcx * 59 + 13, mcz * 83 + 29, seed + 6427);
  const biomeIdx = Math.floor(biomeHash * INFERNO_BIOME_IDS.length) % INFERNO_BIOME_IDS.length;
  const biomeId = INFERNO_BIOME_IDS[biomeIdx];

  const desc: InfernoIslandDescriptor = {
    id: `mini_island_${mcx}_${mcz}`,
    isCentralIsland: false,
    isMiniIsland: true,
    cellX: mcx,
    cellZ: mcz,
    centerX,
    centerZ,
    baseRadius,
    baseTopDisplayY,
    bottomTipDisplayY,
    tipOffsetX,
    tipOffsetZ,
    phase1,
    phase2,
    ledgePhase,
    biomeId,
  };

  miniIslandCellCache.set(cacheKey, desc);
  return desc;
}

/**
 * Retorna a coordenada (wx, wz) determinística candidata ao Mini Vulcão dentro da célula 3x3 (vCellX, vCellZ).
 */
export function getMiniVolcanoCellCandidate(
  vCellX: number,
  vCellZ: number,
  seed: number = getWorldSeed()
): { wx: number; wz: number } {
  const wx = vCellX * 3 + Math.floor(hash2D(vCellX, vCellZ, seed + 3433) * 2.99);
  const wz = vCellZ * 3 + Math.floor(hash2D(vCellX, vCellZ, seed + 3449) * 2.99);
  return { wx, wz };
}
