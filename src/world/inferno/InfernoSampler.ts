import { BlockType, isExplosiveHellstoneBlock } from '../BlockRegistry';
import { getWorldSeed } from '../seed';
import {
  INFERNO_BIOMES,
  INFERNO_CONFIG,
  InfernoBiomeId,
  InfernoBiomeInfo,
  InfernoColumnSample,
  InfernoIslandDescriptor,
  InfernoIslandFogSample,
  pickExplosiveHellstoneVariant,
} from './InfernoConstantsAndBiomes';
import {
  columnCache,
  ensureInfernoSeedCache,
  fbm2D,
  getCentralIslandDescriptor,
  getIslandForCell,
  getMiniIslandForCell,
  hash2D,
  hash3D,
  smoothstep,
  valueNoise2D,
} from './InfernoNoiseAndIslands';
import { evaluateSkullFortressVoxel } from './SkullFortressBuilder';
import {
  evaluateCentralIslandStructureVoxel,
  evaluateCentralSharpSpikeColumn,
  evaluateCentralSmallLavaLakeMode,
  getCentralStructureForCell,
} from './CentralIslandStructures';
import {
  evaluateBloodSandLakeAt,
  evaluateIslandColumnEnvelope,
  evaluateSulfurSwampLakeAt,
  getGiantVolcanoCenterForIsland,
} from './InfernoLakesAndEnvelope';
import {
  evaluateAbyssalGiantCrystalVoxel,
  evaluateAbyssalTreeVoxel,
  evaluateBoneGraveyardVoxel,
  evaluateGiantVolcanoVoxel,
  evaluateObsidianGiantCrystalVoxel,
  getAbyssalTreeForCell,
} from './InfernoLandmarksAndFlora';

/**
 * Localiza a ilha (Central, grande ou mini-ilha) que governa a coordenada (x, z) e opcionalmente displayY,
 * retornando null se o ponto estiver fora do contorno real de qualquer ilha (no vazio / oceano de lava).
 */
export function getInfernoIslandAt(
  x: number,
  z: number,
  seed: number = getWorldSeed(),
  displayY?: number
): InfernoIslandDescriptor | null {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const CS = INFERNO_CONFIG.ISLAND_GRID_CELL_SIZE;
  const cellX = Math.floor(ix / CS);
  const cellZ = Math.floor(iz / CS);
  const largeIsl = getIslandForCell(cellX, cellZ, seed, false);

  const MCS = INFERNO_CONFIG.MINI_ISLAND_GRID_CELL_SIZE;
  const miniIsl = getMiniIslandForCell(Math.floor(ix / MCS), Math.floor(iz / MCS), seed);

  const distOrigin = Math.hypot(ix, iz);
  const inCentralHoriz = distOrigin <= INFERNO_CONFIG.CENTRAL_ISLAND.maxRadius + 24;

  // Verifica ilha flutuante grande na célula atual
  if (largeIsl) {
    const dLarge = Math.hypot(ix - largeIsl.centerX, iz - largeIsl.centerZ);
    const maxLargeR = Math.min(248, largeIsl.baseRadius * 1.15);
    if (dLarge <= maxLargeR) {
      if (
        displayY === undefined ||
        !inCentralHoriz ||
        (displayY >= largeIsl.bottomTipDisplayY - 24 && displayY <= largeIsl.baseTopDisplayY + 68)
      ) {
        const env = evaluateIslandColumnEnvelope(ix, iz, largeIsl, seed);
        if (env.insideIsland) {
          return largeIsl;
        }
      }
    }
  }

  // Verifica mini-ilha flutuante na subcélula atual
  if (miniIsl) {
    const dMini = Math.hypot(ix - miniIsl.centerX, iz - miniIsl.centerZ);
    const maxMiniR = Math.min(28, miniIsl.baseRadius * 1.15);
    if (dMini <= maxMiniR) {
      if (
        displayY === undefined ||
        !inCentralHoriz ||
        (displayY >= miniIsl.bottomTipDisplayY - 20 && displayY <= miniIsl.baseTopDisplayY + 56)
      ) {
        const env = evaluateIslandColumnEnvelope(ix, iz, miniIsl, seed);
        if (env.insideIsland) {
          return miniIsl;
        }
      }
    }
  }

  // Verifica a Ilha Central no fundo do Inferno
  if (inCentralHoriz) {
    const centralDesc = getCentralIslandDescriptor();
    const env = evaluateIslandColumnEnvelope(ix, iz, centralDesc, seed);
    if (env.insideIsland) {
      if (displayY === undefined || displayY <= env.topSurfaceY + 75 || (Math.abs(ix) <= 130 && Math.abs(iz + 42) <= 185 && displayY <= -285)) {
        return centralDesc;
      }
    }
  }

  return null;
}

/**
 * Determina o bioma do Inferno para uma coordenada (x, z) e opcionalmente displayY.
 * - Na Ilha Central: sempre Ermos de Basalto.
 * - Em cada ilha flutuante (grande ou mini): o bioma único atribuído àquela ilha.
 * - No espaço aberto fora das ilhas: retorna Ermos de Basalto como fallback neutro.
 */
export function getInfernoBiomeAt(
  x: number,
  z: number,
  seed: number = getWorldSeed(),
  displayY?: number
): InfernoBiomeInfo {
  const island = getInfernoIslandAt(x, z, seed, displayY);
  if (island) {
    return INFERNO_BIOMES[island.biomeId];
  }
  return INFERNO_BIOMES.ermos_de_basalto;
}

/**
 * Avalia em O(1) (usando o cache de colunas de sampleInfernoColumn) se uma coordenada 3D (x, displayY, z)
 * está dentro do envelope atmosférico de uma ilha do Inferno e retorna seu peso de contenção suave [0..1],
 * bioma exclusivo e limites geométricos para o shader.
 * Garante que o fog de cada bioma exista SOMENTE em sua respectiva ilha!
 */
export function sampleInfernoIslandFogAt(
  x: number,
  displayY: number,
  z: number,
  seed: number = getWorldSeed()
): InfernoIslandFogSample {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const col = sampleInfernoColumn(ix, iz, seed);

  // 1. Checa primeiro se há uma Ilha Flutuante Superior (ou principal) e se displayY está na faixa vertical dessa ilha
  if (col.isCentralIsland && col.hasUpperIsland) {
    const upSurfY = col.upperFloorSurfaceDisplayY!;
    const upBotY = col.upperIslandBottomDisplayY!;
    const minEnvY = upBotY - 14;
    const maxEnvY = upSurfY + 62;

    if (displayY >= minEnvY && displayY <= maxEnvY) {
      const CS = INFERNO_CONFIG.ISLAND_GRID_CELL_SIZE;
      const largeIsl = getIslandForCell(Math.floor(ix / CS), Math.floor(iz / CS), seed, false);
      const MCS = INFERNO_CONFIG.MINI_ISLAND_GRID_CELL_SIZE;
      const miniIsl = getMiniIslandForCell(Math.floor(ix / MCS), Math.floor(iz / MCS), seed);
      const activeIsl =
        largeIsl && Math.hypot(ix - largeIsl.centerX, iz - largeIsl.centerZ) <= Math.min(248, largeIsl.baseRadius * 1.16)
          ? largeIsl
          : miniIsl;

      const cx = activeIsl ? activeIsl.centerX : ix;
      const cz = activeIsl ? activeIsl.centerZ : iz;
      const rad = activeIsl ? Math.min(248, activeIsl.baseRadius * 1.08) : 28;
      const isMini = Boolean(activeIsl?.isMiniIsland);

      const distToCenter = Math.hypot(x - cx, z - cz);
      const horizWeight = 1.0 - smoothstep(Math.max(0, (distToCenter - rad * 0.80) / Math.max(6.0, rad * 0.24)));
      const vertBotWeight = smoothstep(Math.max(0, Math.min(1, (displayY - minEnvY) / 14.0)));
      const vertTopWeight = 1.0 - smoothstep(Math.max(0, Math.min(1, (displayY - (upSurfY + 34)) / 28.0)));
      const weight = Math.max(0.08, horizWeight * vertBotWeight * vertTopWeight);
      const bId = col.upperIslandBiomeId!;

      return {
        onIsland: true,
        islandFogWeight: weight,
        biomeId: bId,
        biomeDisplayName: INFERNO_BIOMES[bId].displayName,
        surfaceDisplayY: upSurfY,
        bottomDisplayY: upBotY,
        islandCenterX: cx,
        islandCenterZ: cz,
        islandRadius: rad,
        isCentralIsland: false,
        isMiniIsland: isMini,
      };
    }
  } else if (!col.isCentralIsland && col.hasIsland) {
    const surfY = col.floorSurfaceDisplayY;
    const botY = col.islandBottomDisplayY;
    const minEnvY = botY - 14;
    const maxEnvY = surfY + 62;

    if (displayY >= minEnvY && displayY <= maxEnvY) {
      const CS = INFERNO_CONFIG.ISLAND_GRID_CELL_SIZE;
      const largeIsl = getIslandForCell(Math.floor(ix / CS), Math.floor(iz / CS), seed, false);
      const MCS = INFERNO_CONFIG.MINI_ISLAND_GRID_CELL_SIZE;
      const miniIsl = getMiniIslandForCell(Math.floor(ix / MCS), Math.floor(iz / MCS), seed);
      const activeIsl =
        largeIsl && Math.hypot(ix - largeIsl.centerX, iz - largeIsl.centerZ) <= Math.min(248, largeIsl.baseRadius * 1.16)
          ? largeIsl
          : miniIsl;

      const cx = activeIsl ? activeIsl.centerX : ix;
      const cz = activeIsl ? activeIsl.centerZ : iz;
      const rad = activeIsl ? Math.min(248, activeIsl.baseRadius * 1.08) : 28;
      const isMini = Boolean(activeIsl?.isMiniIsland);

      const distToCenter = Math.hypot(x - cx, z - cz);
      const horizWeight = 1.0 - smoothstep(Math.max(0, (distToCenter - rad * 0.80) / Math.max(6.0, rad * 0.24)));
      const vertBotWeight = smoothstep(Math.max(0, Math.min(1, (displayY - minEnvY) / 14.0)));
      const vertTopWeight = 1.0 - smoothstep(Math.max(0, Math.min(1, (displayY - (surfY + 34)) / 28.0)));
      const weight = Math.max(0.08, horizWeight * vertBotWeight * vertTopWeight);
      const bId = col.biomeId;

      return {
        onIsland: true,
        islandFogWeight: weight,
        biomeId: bId,
        biomeDisplayName: INFERNO_BIOMES[bId].displayName,
        surfaceDisplayY: surfY,
        bottomDisplayY: botY,
        islandCenterX: cx,
        islandCenterZ: cz,
        islandRadius: rad,
        isCentralIsland: false,
        isMiniIsland: isMini,
      };
    }
  }

  // 2. Checa se está na Ilha Central no fundo do Inferno (Y entre -520 e a superfície/Fortaleza do Crânio)
  if (col.isCentralIsland) {
    const centralTopRef = col.inSkullFortressBounds
      ? Math.max(col.floorSurfaceDisplayY, -315)
      : col.floorSurfaceDisplayY;
    const maxCentralEnvY = centralTopRef + 72;

    if (displayY <= maxCentralEnvY) {
      const centralRad = INFERNO_CONFIG.CENTRAL_ISLAND.maxRadius;
      const horizWeight =
        1.0 - smoothstep(Math.max(0, (col.distFromOrigin - centralRad * 0.90) / (centralRad * 0.12)));
      const vertTopWeight =
        1.0 - smoothstep(Math.max(0, Math.min(1, (displayY - (centralTopRef + 38)) / 34.0)));
      const weight = Math.max(0.08, horizWeight * vertTopWeight);

      return {
        onIsland: true,
        islandFogWeight: weight,
        biomeId: 'ermos_de_basalto',
        biomeDisplayName:
          col.distFromOrigin <= 62
            ? 'Ermos de Basalto (Ilha Central — Fortaleza do Crânio)'
            : 'Ermos de Basalto (Ilha Central)',
        surfaceDisplayY: col.floorSurfaceDisplayY,
        bottomDisplayY: INFERNO_CONFIG.BOTTOM_DISPLAY_Y,
        islandCenterX: 0,
        islandCenterZ: 0,
        islandRadius: centralRad,
        isCentralIsland: true,
        isMiniIsland: false,
      };
    }
  }

  // 3. Fora de qualquer ilha (no vazio abissal entre ilhas ou sobre o Oceano de Lava): ZERO fog de bioma!
  return {
    onIsland: false,
    islandFogWeight: 0.0,
    biomeId: 'ermos_de_basalto',
    biomeDisplayName: 'Oceano de Lava / Vazio Abissal',
    surfaceDisplayY: INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y,
    bottomDisplayY: INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y,
    islandCenterX: 0,
    islandCenterZ: 0,
    islandRadius: 0,
    isCentralIsland: false,
    isMiniIsland: false,
  };
}

/**
 * Amostra e armazena em cache os dados da coluna do Inferno para (x, z).
 * Determinístico para a mesma seed e independente da ordem de carregamento dos chunks.
 */
export function sampleInfernoColumn(x: number, z: number, seed: number = getWorldSeed()): InfernoColumnSample {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  ensureInfernoSeedCache(seed);
  const key = ((ix + 16384) << 15) | ((iz + 16384) & 0x7fff);
  const cached = columnCache.get(key);
  if (cached !== undefined) return cached;
  if (columnCache.size > 16384) {
    columnCache.clear();
  }

  const distFromOrigin = Math.hypot(ix, iz);

  // 1. FRONTEIRAS E CONTENÇÃO EXTERNA (Seção 5: Espessura máxima estrita de 5 blocos!)
  // Teto superior: espessura entre 2 e 5 blocos (Y = -1 até ceilingBottomDisplayY em [-2..-5])
  const ceilingWave = fbm2D(ix, iz, 0.018, 2, seed + 113);
  const ceilingThickness = Math.max(
    INFERNO_CONFIG.CONTAINMENT_MIN_THICKNESS,
    Math.min(INFERNO_CONFIG.CONTAINMENT_MAX_THICKNESS, 2 + Math.floor(ceilingWave * 4))
  ); // 2, 3, 4 ou 5 blocos!
  const ceilingBottomDisplayY = -ceilingThickness; // [-2 .. -5]

  // Piso inferior de contenção: espessura entre 2 e 5 blocos (Y = -520 até bottomContainmentTopDisplayY em [-519..-516])
  const floorWave = fbm2D(ix, iz, 0.018, 2, seed + 229);
  const bottomContainmentThickness = Math.max(
    INFERNO_CONFIG.CONTAINMENT_MIN_THICKNESS,
    Math.min(INFERNO_CONFIG.CONTAINMENT_MAX_THICKNESS, 2 + Math.floor(floorWave * 4))
  ); // 2, 3, 4 ou 5 blocos!
  const bottomContainmentTopDisplayY =
    INFERNO_CONFIG.BOTTOM_DISPLAY_Y + bottomContainmentThickness - 1; // [-519 .. -516]

  // Paredes externas de contenção: fecham o perímetro do Inferno nos limites horizontais do mundo (±5000) com espessura de 2 a 5 blocos (máximo 5 blocos!)
  const maxAbsCoord = Math.max(Math.abs(ix), Math.abs(iz));
  const distToWorldBorder = 5000 - maxAbsCoord;
  const wallThickness = Math.max(
    INFERNO_CONFIG.CONTAINMENT_MIN_THICKNESS,
    Math.min(
      INFERNO_CONFIG.CONTAINMENT_MAX_THICKNESS,
      3 + Math.floor(valueNoise2D(ix * 0.025, iz * 0.025, seed + 359) * 3)
    )
  ); // 3, 4 ou 5 blocos (sempre <= 5!)

  const isOuterContainmentWall =
    distToWorldBorder >= 0 && distToWorldBorder < wallThickness;
  const isOutsideInfernoPerimeter = distToWorldBorder < 0;

  const CS = INFERNO_CONFIG.ISLAND_GRID_CELL_SIZE;
  const largeCellIsland =
    !isOuterContainmentWall && !isOutsideInfernoPerimeter
      ? getIslandForCell(Math.floor(ix / CS), Math.floor(iz / CS), seed)
      : null;

  const centralDesc =
    !isOuterContainmentWall &&
    !isOutsideInfernoPerimeter &&
    distFromOrigin <= INFERNO_CONFIG.CENTRAL_ISLAND.maxRadius + 24
      ? getCentralIslandDescriptor()
      : null;

  const centralEnv = centralDesc ? evaluateIslandColumnEnvelope(ix, iz, centralDesc, seed) : null;
  const largeCellEnv = largeCellIsland ? evaluateIslandColumnEnvelope(ix, iz, largeCellIsland, seed) : null;

  const MCS = INFERNO_CONFIG.MINI_ISLAND_GRID_CELL_SIZE;
  const miniCellIsland =
    !isOuterContainmentWall &&
    !isOutsideInfernoPerimeter &&
    (!largeCellEnv || !largeCellEnv.insideIsland)
      ? getMiniIslandForCell(Math.floor(ix / MCS), Math.floor(iz / MCS), seed)
      : null;
  const miniCellEnv = miniCellIsland ? evaluateIslandColumnEnvelope(ix, iz, miniCellIsland, seed) : null;

  const cellIsland = largeCellEnv && largeCellEnv.insideIsland ? largeCellIsland : miniCellIsland;
  const cellEnv = largeCellEnv && largeCellEnv.insideIsland ? largeCellEnv : miniCellEnv;

  // Helper para calcular superfície, subsuperfície e feições de qualquer bioma em uma coluna
  const evaluateBiomeColumnFeatures = (
    bId: InfernoBiomeId,
    surfY: number,
    botY: number,
    isCentral: boolean
  ) => {
    const bInfo = INFERNO_BIOMES[bId];
    const subRockY = Math.max(botY, surfY - 4);
    let surfBlk = bInfo.surfaceBlockId;
    let subBlk = bInfo.subsurfaceBlockId;
    const deepBlk = bInfo.deepBlockId;
    let floraBlk = 0;
    let fType: InfernoColumnSample['featureType'] = 'none';
    let fTopY = surfY;
    let fPriBlk = 0;
    let fSecBlk = 0;

    const hCell = hash2D(ix, iz, seed + 1201);
    if (bId === 'ermos_de_basalto') {
      if (hCell < 0.038) {
        surfBlk = pickExplosiveHellstoneVariant(ix, iz, seed);
      } else if (hCell > 0.965 && !isCentral) {
        fType = 'basalt_outcrop';
        fTopY = surfY + 2 + Math.floor(hCell * 3);
        fPriBlk = BlockType.DARK_BASALT;
      }
    } else if (bId === 'floresta_carmesim') {
      const cellX = Math.floor(ix / 9);
      const cellZ = Math.floor(iz / 9);
      const treeCenterX = cellX * 9 + 4;
      const treeCenterZ = cellZ * 9 + 4;
      const cellSeed = hash2D(cellX, cellZ, seed + 1451);
      const hasTree = cellSeed > 0.36;
      const dxT = hasTree ? ix - treeCenterX : 999.0;
      const dzT = hasTree ? iz - treeCenterZ : 999.0;
      const distSqT = dxT * dxT + dzT * dzT;

      if (hasTree) {
        const treeH = 9 + Math.floor(cellSeed * 7);
        if (dxT === 0 && dzT === 0) {
          fType = 'crimson_tree';
          fTopY = surfY + treeH;
          fPriBlk = BlockType.CRIMSON_TRUNK;
          fSecBlk = BlockType.CRIMSON_CANOPY;
        } else if (distSqT <= 10.24) {
          fType = 'crimson_tree';
          const isOuterRing = distSqT > 5.2;
          fTopY = surfY + treeH - (isOuterRing && hCell > 0.42 ? 1 : 0);
          fPriBlk = 0;
          fSecBlk = BlockType.CRIMSON_CANOPY;
        }
      }

      if (hasTree && dxT === 0 && dzT === 0) {
        // Sob o tronco da árvore carmesim fica Terra Carmesim
        surfBlk = BlockType.CRIMSON_DIRT;
        subBlk = BlockType.CRIMSON_DIRT;
        floraBlk = 0;
      } else {
        // O solo do bioma carmesim é coberto por Grama Carmesim (com pequenas manchas naturais de Terra Carmesim) sobre Terra Carmesim
        const isExposedDirtPatch = hCell > 0.92 && distSqT > 10.24;
        surfBlk = isExposedDirtPatch ? BlockType.CRIMSON_DIRT : BlockType.CRIMSON_GRASS_BLOCK;
        subBlk = BlockType.CRIMSON_DIRT;

        if (surfBlk === BlockType.CRIMSON_GRASS_BLOCK) {
          const gRand = hash2D(ix, iz, seed + 1483);
          const gTypeRand = hash2D(ix, iz, seed + 1499);

          if (distSqT <= 12.25) {
            // Em volta das árvores carmesins: predominância de Grama Carmesim Alta (~2 blocos) e Grama Média (1 bloco)
            if (gRand < 0.76) {
              floraBlk =
                gTypeRand < 0.70
                  ? BlockType.CRIMSON_TALL_GRASS
                  : BlockType.CRIMSON_MEDIUM_GRASS;
            }
          } else if (distSqT <= 25.0) {
            // Anel de transição ao redor das árvores: mistura natural de Grama Média, Alta e Baixa
            if (gRand < 0.62) {
              floraBlk =
                gTypeRand < 0.24
                  ? BlockType.CRIMSON_TALL_GRASS
                  : gTypeRand < 0.68
                    ? BlockType.CRIMSON_MEDIUM_GRASS
                    : BlockType.CRIMSON_SHORT_GRASS;
            }
          } else {
            // No restante do bloco de grama: a Grama Carmesim Baixa (meio bloco) se espalha naturalmente
            if (gRand < 0.54) {
              floraBlk =
                gTypeRand < 0.85
                  ? BlockType.CRIMSON_SHORT_GRASS
                  : gTypeRand < 0.97
                    ? BlockType.CRIMSON_MEDIUM_GRASS
                    : BlockType.CRIMSON_TALL_GRASS;
            }
          }
        }
      }
    } else if (bId === 'deserto_de_cinzas') {
      // Deserto de Cinzas limpo, sem estruturas ou pilares na superfície
    } else if (bId === 'cordilheira_de_obsidiana') {
      // Cordilheira de Obsidiana reformulada:
      // - Todas as antigas estruturas foram excluídas.
      // - Camada do chão composta por Pedra Infernal (1/3) e Pedra Infernal Explosiva (2/3 de todo o terreno),
      //   espalhando bem todas as 9 variantes de Pedra Infernal Explosiva.
      // - Estruturas/enfeites: Cristais de Obsidiana Natural gigantes cravados na ilha (mais baixos que os do bioma de cristal),
      //   envoltos por lava que chega até no máximo 2 blocos de distância do cristal.
      const patchX = ix >> 1;
      const patchZ = iz >> 1;
      const groundMix = hash2D(patchX, patchZ, seed + 4127);
      surfBlk =
        groundMix < 0.6667
          ? pickExplosiveHellstoneVariant(ix, iz, seed)
          : BlockType.HELLSTONE;
      subBlk = BlockType.HELLSTONE;
      fType = 'none';
      if (surfY - botY >= 12) {
        const oCellX = Math.floor(ix / 26);
        const oCellZ = Math.floor(iz / 26);
        const oSeed = hash2D(oCellX, oCellZ, seed + 4211);
        const centerOx = oCellX * 26 + 13 + Math.round((hash2D(oCellX, oCellZ, seed + 4229) - 0.5) * 4.0);
        const centerOz = oCellZ * 26 + 13 + Math.round((hash2D(oCellX, oCellZ, seed + 4241) - 0.5) * 4.0);
        const dxO = ix - centerOx;
        const dzO = iz - centerOz;
        if (oSeed > 0.12 && dxO * dxO + dzO * dzO <= 68.0) {
          fType = 'obsidian_spire';
          fTopY = surfY + 22;
          fPriBlk = BlockType.OBSIDIAN_NATURAL;
          fSecBlk = BlockType.LAVA;
        }
      }
    } else if (bId === 'pantano_de_enxofre') {
      const sLake = evaluateSulfurSwampLakeAt(ix, iz, seed);
      if (sLake.lakeDepth > 0 && surfY - botY >= 16) {
        const safeDepth = Math.min(sLake.lakeDepth, Math.max(1, surfY - botY - 8));
        surfBlk = BlockType.SULFUR_LIQUID;
        subBlk = BlockType.SULFUR_CRUST;
        fType = 'sulfur_pool_feature';
        fTopY = surfY;
        fPriBlk = BlockType.SULFUR_LIQUID;
        fSecBlk = safeDepth;
      } else {
        surfBlk = hCell > 0.80 && !sLake.nearShore ? BlockType.FUMAROLE_ROCK : BlockType.SULFUR_CRUST;
        subBlk = BlockType.SULFUR_CRUST;
        if (!sLake.nearShore && hCell > 0.955) {
          fType = 'fumarole_chimney';
          fTopY = surfY + 2 + Math.floor((hCell - 0.955) * 65);
          fPriBlk = BlockType.FUMAROLE_ROCK;
          fSecBlk = BlockType.SULFUR_CRUST;
        }
      }
    } else if (bId === 'cemiterio_de_ossos') {
      if (surfY - botY >= 8) {
        const bCellX = Math.floor(ix / 30);
        const bCellZ = Math.floor(iz / 30);
        const bSeed = hash2D(bCellX, bCellZ, seed + 2609);
        const centerBx = bCellX * 30 + 15 + Math.round((hash2D(bCellX, bCellZ, seed + 2621) - 0.5) * 4.0);
        const centerBz = bCellZ * 30 + 15 + Math.round((hash2D(bCellX, bCellZ, seed + 2633) - 0.5) * 4.0);
        const dxB = ix - centerBx;
        const dzB = iz - centerBz;
        const distSqB = dxB * dxB + dzB * dzB;
        if (bSeed > 0.08 && distSqB <= 156.25) {
          fType = 'bone_rib';
          fTopY = surfY + 18;
          fPriBlk = BlockType.PETRIFIED_BONE;
          fSecBlk = BlockType.PETRIFIED_BONE;
        } else if (distSqB > 132.0) {
          const fCellX = Math.floor(ix / 10);
          const fCellZ = Math.floor(iz / 10);
          const fSeed = hash2D(fCellX, fCellZ, seed + 2713);
          if (fSeed > 0.68) {
            const fdx = ix - (fCellX * 10 + 5);
            const fdz = iz - (fCellZ * 10 + 5);
            if (fdx * fdx + fdz * fdz <= 14.5) {
              fType = 'bone_rib';
              fTopY = surfY + 7;
              fPriBlk = BlockType.PETRIFIED_BONE;
              fSecBlk = BlockType.PETRIFIED_BONE;
            }
          }
        }
      }
    } else if (bId === 'jardins_de_cristal_abissal') {
      if (surfY - botY >= 12) {
        const cCellX = Math.floor(ix / 26);
        const cCellZ = Math.floor(iz / 26);
        const cSeed = hash2D(cCellX, cCellZ, seed + 1693);
        const centerCx = cCellX * 26 + 13 + Math.round((hash2D(cCellX, cCellZ, seed + 1709) - 0.5) * 4.0);
        const centerCz = cCellZ * 26 + 13 + Math.round((hash2D(cCellX, cCellZ, seed + 1721) - 0.5) * 4.0);
        const dxC = ix - centerCx;
        const dzC = iz - centerCz;
        if (cSeed > 0.10 && dxC * dxC + dzC * dzC <= 110.25) {
          fType = 'crystal_spire';
          fTopY = surfY + 46;
          fPriBlk = BlockType.ABYSSAL_CRYSTAL;
          fSecBlk = BlockType.ABYSSAL_CRYSTAL;
        } else if (hCell < 0.16) {
          floraBlk = BlockType.BIOLUMINESCENT_FLORA;
        }
      } else if (hCell < 0.14) {
        floraBlk = BlockType.BIOLUMINESCENT_FLORA;
      }
    } else if (bId === 'selva_abissal') {
      const tree = getAbyssalTreeForCell(Math.floor(ix / 14), Math.floor(iz / 14), seed);
      const tdx = tree ? ix - tree.centerX : 999.0;
      const tdz = tree ? iz - tree.centerZ : 999.0;
      const minTreeDistSq = tdx * tdx + tdz * tdz;

      if (tree && minTreeDistSq <= 18.49) {
        fType = 'abyssal_tree';
        fTopY = surfY + tree.treeH + 2;
        fPriBlk = BlockType.ABYSSAL_TRUNK;
        fSecBlk = BlockType.ABYSSAL_CANOPY;
      }

      // Verifica rapidamente se o tronco ou raiz da Árvore Abissal ocupa o bloco imediatamente acima do solo (surfY + 1)
      const isBaseTrunkOrRoot =
        tree !== null &&
        minTreeDistSq <= 2.4025 &&
        evaluateAbyssalTreeVoxel(ix, surfY + 1, iz, surfY, seed, tree) === BlockType.ABYSSAL_TRUNK;

      if (isBaseTrunkOrRoot) {
        // Sob o tronco/raiz da árvore abissal fica Terra Abissal
        surfBlk = BlockType.ABYSSAL_DIRT;
        subBlk = BlockType.ABYSSAL_DIRT;
        floraBlk = 0;
      } else {
        // O solo da Floresta Abissal é composto por Grama Abissal (com pequenas manchas naturais de Terra Abissal) sobre Terra Abissal
        const isExposedDirtPatch = hCell > 0.92 && minTreeDistSq > 10.24;
        surfBlk = isExposedDirtPatch ? BlockType.ABYSSAL_DIRT : BlockType.ABYSSAL_GRASS_BLOCK;
        subBlk = BlockType.ABYSSAL_DIRT;

        if (surfBlk === BlockType.ABYSSAL_GRASS_BLOCK) {
          const gRand = hash2D(ix, iz, seed + 1873);
          const gTypeRand = hash2D(ix, iz, seed + 1889);

          if (minTreeDistSq <= 12.25) {
            // Em volta das árvores abissais: predominância de Grama Abissal Alta (~2 blocos) e Grama Média (1 bloco)
            if (gRand < 0.76) {
              floraBlk =
                gTypeRand < 0.70
                  ? BlockType.ABYSSAL_TALL_GRASS
                  : BlockType.ABYSSAL_MEDIUM_GRASS;
            }
          } else if (minTreeDistSq <= 25.0) {
            // Anel de transição ao redor da copa das árvores: mistura natural de Grama Média, Alta e Baixa
            if (gRand < 0.62) {
              floraBlk =
                gTypeRand < 0.24
                  ? BlockType.ABYSSAL_TALL_GRASS
                  : gTypeRand < 0.68
                    ? BlockType.ABYSSAL_MEDIUM_GRASS
                    : BlockType.ABYSSAL_SHORT_GRASS;
            }
          } else {
            // No restante do bloco de grama: a Grama Abissal Baixa (meio bloco) se espalha naturalmente
            if (gRand < 0.54) {
              floraBlk =
                gTypeRand < 0.85
                  ? BlockType.ABYSSAL_SHORT_GRASS
                  : gTypeRand < 0.97
                    ? BlockType.ABYSSAL_MEDIUM_GRASS
                    : BlockType.ABYSSAL_TALL_GRASS;
            }
          }
        }
      }
    } else if (bId === 'campos_fumegantes') {
      // Campos Fumegantes reformulado: terreno 100% coberto por Pedra Infernal (HELLSTONE),
      // Vulcão Gigante central (base de Pedra Infernal, topo de Obsidiana, interior de Lava e jatos de Lava Líquida)
      // e Mini Vulcões 3D (MINI_VOLCANO) amplamente espalhados por todo o bioma ao redor!
      surfBlk = BlockType.HELLSTONE;
      subBlk = BlockType.HELLSTONE;
      fType = 'none';

      const gv =
        cellIsland && !cellIsland.isMiniIsland
          ? getGiantVolcanoCenterForIsland(cellIsland, seed)
          : { vx: 0, vz: 0, baseY: surfY };
      const distToGiantVolc =
        cellIsland && !cellIsland.isMiniIsland ? Math.hypot(ix - gv.vx, iz - gv.vz) : 999.0;

      if (distToGiantVolc <= 45.5) {
        fType = 'giant_volcano';
        fTopY = surfY + 43;
        fPriBlk = gv.vx;
        fSecBlk = gv.vz;
        floraBlk = 0;
      } else {
        // Grade orgânica jitterizada 3x3 de alta densidade para espalhar bastante os Mini Vulcões pelo bioma fumegante
        const vCellX = Math.floor(ix / 3);
        const vCellZ = Math.floor(iz / 3);
        const vSeed = hash2D(vCellX, vCellZ, seed + 3407);
        const fieldDensity = valueNoise2D(ix * 0.045, iz * 0.045, seed + 3413);
        if (vSeed < 0.58 + fieldDensity * 0.30) {
          const vx = vCellX * 3 + Math.floor(hash2D(vCellX, vCellZ, seed + 3433) * 2.99);
          const vz = vCellZ * 3 + Math.floor(hash2D(vCellX, vCellZ, seed + 3449) * 2.99);
          if (ix === vx && iz === vz) {
            floraBlk = BlockType.MINI_VOLCANO;
          }
        }
      }
    } else if (bId === 'ermos_de_areia_sangrenta') {
      // Bioma Ermos de Areia Sangrenta sem nenhuma estrutura rochosa ou pilar:
      // Possui Lagos de Sangue (BlockType.BLOOD) estritamente contidos longe das bordas do terreno
      // e mais de 100 variantes (108 variantes) de partes de corpos decompostos em 3D espalhadas pelo chão com poça de sangue embaixo.
      fType = 'none';
      const bLake = cellEnv?.bloodLake ?? evaluateBloodSandLakeAt(ix, iz, cellIsland, seed);
      if (bLake.lakeDepth > 0 && surfY - botY >= 16) {
        const safeDepth = Math.min(bLake.lakeDepth, Math.max(1, surfY - botY - 8));
        surfBlk = BlockType.BLOOD;
        subBlk = BlockType.BLOOD_SAND;
        fType = 'blood_pool_feature';
        fTopY = surfY + bLake.corpsePileHeight;
        fPriBlk = bLake.corpsePileHeight;
        fSecBlk = safeDepth;
        floraBlk = 0;
      } else {
        surfBlk = hCell > 0.86 && !bLake.nearShore ? BlockType.FERRUGINOUS_ROCK : BlockType.BLOOD_SAND;
        subBlk = BlockType.FERRUGINOUS_ROCK;

        // Espalha as 108 variantes de partes de corpos em decomposição pelo terreno seco (fora dos lagos e longe das bordas extremas)
        const distToIslCenter = cellIsland
          ? Math.hypot(ix - cellIsland.centerX, iz - cellIsland.centerZ)
          : 999.0;
        const maxSafeCorpseDist = cellIsland ? cellIsland.baseRadius * 0.74 : 0.0;
        if (!bLake.nearShore && distToIslCenter <= maxSafeCorpseDist && surfY - botY >= 6) {
          const cCellX = Math.floor(ix / 4);
          const cCellZ = Math.floor(iz / 4);
          const cSeed = hash2D(cCellX, cCellZ, seed + 4729);
          if (cSeed < 0.58) {
            const cx1 = cCellX * 4 + 1 + Math.floor(hash2D(cCellX, cCellZ, seed + 4751) * 2.99);
            const cz1 = cCellZ * 4 + 1 + Math.floor(hash2D(cCellX, cCellZ, seed + 4759) * 2.99);
            const isPrimarySpot = ix === cx1 && iz === cz1;
            const isSecondaryClusterSpot =
              cSeed < 0.16 && ix === cCellX * 4 && iz === cCellZ * 4;
            if (isPrimarySpot || isSecondaryClusterSpot) {
              const variantIdx = Math.floor(hash2D(ix, iz, seed + 4789) * 108) % 108;
              floraBlk = BlockType.CORPSE_PART_START + variantIdx;
            }
          }
        }
      }
    }

    // Fogo natural eterno que surge sobre a Pedra Infernal nas ilhas flutuantes de Ermos de Basalto
    if (
      bId !== 'campos_fumegantes' &&
      bId !== 'cordilheira_de_obsidiana' &&
      fType === 'none' &&
      floraBlk === 0 &&
      (surfBlk === BlockType.HELLSTONE || isExplosiveHellstoneBlock(surfBlk))
    ) {
      const firePatchNoise = valueNoise2D(ix * 0.085, iz * 0.085, seed + 5159);
      const fireCellHash = hash2D(ix, iz, seed + 5171);
      if ((firePatchNoise > 0.77 && fireCellHash < 0.24) || fireCellHash < 0.0055) {
        floraBlk = BlockType.FIRE;
      }
    }

    return {
      subRockY,
      surfBlk,
      subBlk,
      deepBlk,
      floraBlk,
      fType,
      fTopY,
      fPriBlk,
      fSecBlk,
    };
  };

  // 2. AVALIAÇÃO DA ILHA CENTRAL (NO FUNDO) E DE ILHAS FLUTUANTES (LIVRES NO CÉU ACIMA OU AO REDOR)
  let hasIsland = false;
  let isCentralIsland = false;
  let islandId: string | null = null;
  let biomeId: InfernoBiomeId = 'ermos_de_basalto';
  let floorSurfaceDisplayY: number = INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y;
  let islandBottomDisplayY: number = INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y;

  let hasUpperIsland = false;
  let upperIslandBiomeId: InfernoBiomeId = 'ermos_de_basalto';
  let upperFloorSurfaceDisplayY = -200;
  let upperIslandBottomDisplayY = -300;
  let upperSubFloorRockDisplayY = -204;
  let upperSurfaceBlockId = BlockType.HELLSTONE;
  let upperSubsurfaceBlockId = BlockType.HELLSTONE;
  let upperDeepBlockId = BlockType.HELLSTONE;
  let upperFloraBlockId = 0;
  let upperFeatureType: InfernoColumnSample['featureType'] = 'none';
  let upperFeatureTopDisplayY = -200;
  let upperFeaturePrimaryBlockId = 0;
  let upperFeatureSecondaryBlockId = 0;

  if (centralEnv && centralEnv.insideIsland && centralDesc) {
    hasIsland = true;
    isCentralIsland = true;
    islandId = centralDesc.id;
    biomeId = centralDesc.biomeId;
    floorSurfaceDisplayY = centralEnv.topSurfaceY;
    islandBottomDisplayY = centralEnv.bottomBodyY;

    // Se também houver uma ilha flutuante na célula acima desta coluna da Ilha Central:
    if (cellEnv && cellEnv.insideIsland && cellIsland) {
      hasUpperIsland = true;
      upperIslandBiomeId = cellIsland.biomeId;
      upperFloorSurfaceDisplayY = cellEnv.topSurfaceY;
      upperIslandBottomDisplayY = cellEnv.bottomBodyY;
      const upFeat = evaluateBiomeColumnFeatures(
        cellIsland.biomeId,
        cellEnv.topSurfaceY,
        cellEnv.bottomBodyY,
        false
      );
      upperSubFloorRockDisplayY = upFeat.subRockY;
      upperSurfaceBlockId = upFeat.surfBlk;
      upperSubsurfaceBlockId = upFeat.subBlk;
      upperDeepBlockId = upFeat.deepBlk;
      upperFloraBlockId = upFeat.floraBlk;
      upperFeatureType = upFeat.fType;
      upperFeatureTopDisplayY = upFeat.fTopY;
      upperFeaturePrimaryBlockId = upFeat.fPriBlk;
      upperFeatureSecondaryBlockId = upFeat.fSecBlk;
    }
  } else if (cellEnv && cellEnv.insideIsland && cellIsland) {
    hasIsland = true;
    isCentralIsland = false;
    islandId = cellIsland.id;
    biomeId = cellIsland.biomeId;
    floorSurfaceDisplayY = cellEnv.topSurfaceY;
    islandBottomDisplayY = cellEnv.bottomBodyY;
  }

  const biomeInfo = INFERNO_BIOMES[biomeId];
  const subFloorRockDisplayY = hasIsland
    ? Math.max(islandBottomDisplayY, floorSurfaceDisplayY - 4)
    : bottomContainmentTopDisplayY;

  // 3. DETALHES E ESTRUTURAS DE BIOMA NA SUPERFÍCIE DAS ILHAS
  let surfaceBlockId = biomeInfo.surfaceBlockId;
  let subsurfaceBlockId = biomeInfo.subsurfaceBlockId;
  const deepBlockId = biomeInfo.deepBlockId;
  let floraBlockId = 0;

  let featureType: InfernoColumnSample['featureType'] = 'none';
  let featureTopDisplayY = floorSurfaceDisplayY;
  let featurePrimaryBlockId = 0;
  let featureSecondaryBlockId = 0;

  const inSkullFortressBounds =
    isCentralIsland &&
    Math.abs(ix - INFERNO_CONFIG.SKULL_FORTRESS.centerX) <= INFERNO_CONFIG.SKULL_FORTRESS.radiusX &&
    iz - INFERNO_CONFIG.SKULL_FORTRESS.centerZ >= -106 &&
    iz - INFERNO_CONFIG.SKULL_FORTRESS.centerZ <= INFERNO_CONFIG.SKULL_FORTRESS.radiusZ;

  const isArrivalSafeZone =
    isCentralIsland &&
    Math.abs(ix - INFERNO_CONFIG.CENTRAL_ISLAND.arrivalPlazaX) <= 24 &&
    Math.abs(iz - INFERNO_CONFIG.CENTRAL_ISLAND.arrivalPlazaZ) <= 24;

  if (hasIsland && !inSkullFortressBounds && !isArrivalSafeZone) {
    if (isCentralIsland) {
      const hCell = hash2D(ix, iz, seed + 1201);
      if (hCell < 0.038) {
        surfaceBlockId = pickExplosiveHellstoneVariant(ix, iz, seed);
      }

      // A) Estruturas de Basalto Escuro e Magma + Montanhas Escavadas com Portais e Interior Detalhado
      const st = getCentralStructureForCell(Math.floor(ix / 110), Math.floor(iz / 110), seed);
      const distToSt = st ? Math.hypot(ix - st.centerX, iz - st.centerZ) : 999;

      if (
        st &&
        distToSt <= st.radius + 2 &&
        floorSurfaceDisplayY <= INFERNO_CONFIG.CENTRAL_ISLAND.baseSurfaceDisplayY + 25
      ) {
        featureType = 'central_structure';
        featureTopDisplayY = floorSurfaceDisplayY + st.maxHeight + 2;
      } else if (floorSurfaceDisplayY === INFERNO_CONFIG.CENTRAL_ISLAND.baseSurfaceDisplayY) {
        // B) Pequenos Lagos de Lava espalhados pela planície da Ilha Central
        const poolMode = evaluateCentralSmallLavaLakeMode(ix, iz, seed);
        if (poolMode === 2) {
          featureType = 'central_lava_pool';
          featureTopDisplayY = floorSurfaceDisplayY + 1;
          featurePrimaryBlockId = BlockType.LAVA;
        } else if (poolMode === 1) {
          surfaceBlockId = hCell < 0.36 ? BlockType.MAGMA_BLOCK : BlockType.DARK_BASALT;
          subsurfaceBlockId = BlockType.DARK_BASALT;
        }
      }

      // C) Picos Pontudos espalhados pela Ilha Central para ornamentar a paisagem
      if (featureType === 'none') {
        const spike = evaluateCentralSharpSpikeColumn(ix, iz, seed);
        if (spike.spikeHeight > 0) {
          featureType = 'central_spike';
          featureTopDisplayY = floorSurfaceDisplayY + spike.spikeHeight;
          featurePrimaryBlockId = spike.isTipOrVein
            ? BlockType.MAGMA_BLOCK
            : spike.isBasalt
            ? BlockType.DARK_BASALT
            : BlockType.HELLSTONE;
          featureSecondaryBlockId = BlockType.MAGMA_BLOCK;
        }
      }

      // D) Fogo natural eterno que surge sobre a Pedra Infernal na Ilha Central (só apaga se apagado manualmente)
      if (
        featureType === 'none' &&
        floraBlockId === 0 &&
        (surfaceBlockId === BlockType.HELLSTONE || isExplosiveHellstoneBlock(surfaceBlockId))
      ) {
        const firePatchNoise = valueNoise2D(ix * 0.085, iz * 0.085, seed + 5159);
        const fireCellHash = hash2D(ix, iz, seed + 5171);
        if ((firePatchNoise > 0.76 && fireCellHash < 0.26) || fireCellHash < 0.006) {
          floraBlockId = BlockType.FIRE;
        }
      }
    } else {
      const mainFeat = evaluateBiomeColumnFeatures(biomeId, floorSurfaceDisplayY, islandBottomDisplayY, false);
      surfaceBlockId = mainFeat.surfBlk;
      subsurfaceBlockId = mainFeat.subBlk;
      floraBlockId = mainFeat.floraBlk;
      featureType = mainFeat.fType;
      featureTopDisplayY = mainFeat.fTopY;
      featurePrimaryBlockId = mainFeat.fPriBlk;
      featureSecondaryBlockId = mainFeat.fSecBlk;
    }
  }

  const sample: InfernoColumnSample = {
    biomeId,
    biome: biomeId,
    distFromOrigin,
    floorY: floorSurfaceDisplayY,
    ceilingBottomDisplayY,
    ceilingThickness,
    bottomContainmentTopDisplayY,
    bottomContainmentThickness,
    isOuterContainmentWall,
    isOutsideInfernoPerimeter,
    hasIsland,
    isCentralIsland,
    islandId,
    floorSurfaceDisplayY,
    islandBottomDisplayY,
    subFloorRockDisplayY,
    surfaceBlockId,
    subsurfaceBlockId,
    deepBlockId,
    floraBlockId,
    hasColossalPillar: false,
    pillarBlockId: BlockType.HELLSTONE,
    hasNaturalArch: false,
    archBotDisplayY: -500,
    archTopDisplayY: -500,
    archBlockId: BlockType.HELLSTONE,
    featureType,
    featureTopDisplayY,
    featurePrimaryBlockId,
    featureSecondaryBlockId,
    inSkullFortressBounds,
    hasUpperIsland,
    upperIslandBiomeId,
    upperFloorSurfaceDisplayY,
    upperIslandBottomDisplayY,
    upperSubFloorRockDisplayY,
    upperSurfaceBlockId,
    upperSubsurfaceBlockId,
    upperDeepBlockId,
    upperFloraBlockId,
    upperFeatureType,
    upperFeatureTopDisplayY,
    upperFeaturePrimaryBlockId,
    upperFeatureSecondaryBlockId,
  };

  columnCache.set(key, sample);
  return sample;
}

/**
 * Seleciona entre Pedra Infernal e Lava para o interior das camadas de contenção (espessura <= 5 blocos),
 * garantindo que as faces interna e externa da camada sejam sempre seladas por Pedra Infernal para impedir
 * buracos ou vazamentos (Seção 5).
 */
function evaluateContainmentLayerBlock(
  x: number,
  displayY: number,
  z: number,
  isSealFace: boolean,
  seed: number
): number {
  if (isSealFace) {
    return BlockType.HELLSTONE;
  }
  const pocket = hash3D(x >> 1, displayY >> 1, z >> 1, seed + 7717);
  return pocket > 0.68 ? BlockType.LAVA : BlockType.HELLSTONE;
}

/**
 * Avalia o ID numérico do bloco do Inferno em (x, displayY, z),
 * onde displayY está estritamente entre -1 e -520 (Seção 4).
 */
export function evaluateInfernoVoxel(
  x: number,
  displayY: number,
  z: number,
  seed: number = getWorldSeed(),
  precomputedCol?: InfernoColumnSample
): number {
  // Fora dos limites verticais do Inferno (-1 a -520): nunca sobrepõe Y = 0 (divisor superior) nem abaixo de -520
  if (displayY >= INFERNO_CONFIG.UPPER_DIVIDER_DISPLAY_Y || displayY < INFERNO_CONFIG.BOTTOM_DISPLAY_Y) {
    return 0;
  }

  const col = precomputedCol ?? sampleInfernoColumn(x, z, seed);

  // Fora do perímetro externo fechado do Inferno
  if (col.isOutsideInfernoPerimeter) {
    return 0;
  }

  // 1. TETO SUPERIOR DE CONTENÇÃO (Y = -1 até ceilingBottomDisplayY, espessura de 2 a 5 blocos <= 5)
  if (displayY >= col.ceilingBottomDisplayY) {
    const isSeal = displayY === -1 || displayY === col.ceilingBottomDisplayY;
    return evaluateContainmentLayerBlock(x, displayY, z, isSeal, seed);
  }

  // 2. PISO INFERIOR DE CONTENÇÃO (Y = -520 até bottomContainmentTopDisplayY, espessura de 2 a 5 blocos <= 5)
  if (displayY <= col.bottomContainmentTopDisplayY) {
    const isSeal = displayY === INFERNO_CONFIG.BOTTOM_DISPLAY_Y || displayY === col.bottomContainmentTopDisplayY;
    return evaluateContainmentLayerBlock(x, displayY, z, isSeal, seed);
  }

  // 3. PAREDES EXTERNAS DE CONTENÇÃO (Espessura de 2 a 5 blocos <= 5, fechando todo o perímetro de Y=-1 a Y=-520)
  if (col.isOuterContainmentWall) {
    return BlockType.HELLSTONE;
  }

  // 3B. ILHAS FLUTUANTES NO CÉU ACIMA DA ILHA CENTRAL (Sempre com >100 blocos de distância livre)
  if (col.hasUpperIsland && displayY >= col.upperIslandBottomDisplayY!) {
    const upSurfY = col.upperFloorSurfaceDisplayY!;
    const upBotY = col.upperIslandBottomDisplayY!;
    const upFType = col.upperFeatureType ?? 'none';
    const upFTopY = col.upperFeatureTopDisplayY ?? upSurfY;

    // Cristais Gigantes atravessam desde o interior da ilha (acima de upBotY + 5) até o topo (upFTopY)
    if (upFType === 'crystal_spire' && displayY >= upBotY + 5 && displayY <= upFTopY) {
      const cBlk = evaluateAbyssalGiantCrystalVoxel(Math.floor(x), displayY, Math.floor(z), upSurfY, upBotY, seed);
      if (cBlk > 0) return cBlk;
    } else if (upFType === 'obsidian_spire' && displayY >= upBotY + 5 && displayY <= upFTopY) {
      const oBlk = evaluateObsidianGiantCrystalVoxel(Math.floor(x), displayY, Math.floor(z), upSurfY, upBotY, seed);
      if (oBlk > 0) return oBlk;
    } else if (upFType === 'bone_rib' && displayY >= Math.max(upBotY + 4, upSurfY - 2) && displayY <= upFTopY) {
      const bBlk = evaluateBoneGraveyardVoxel(Math.floor(x), displayY, Math.floor(z), upSurfY, upBotY, seed);
      if (bBlk > 0) return bBlk;
    }

    if (displayY <= upSurfY) {
      if (upFType === 'sulfur_pool_feature' && col.upperSurfaceBlockId === BlockType.SULFUR_LIQUID) {
        const sDepth = Math.max(1, Math.min(4, col.upperFeatureSecondaryBlockId || 2));
        if (displayY > upSurfY - sDepth) return BlockType.SULFUR_LIQUID;
        if (displayY >= upSurfY - sDepth - 2) return BlockType.SULFUR_CRUST;
        return col.upperDeepBlockId!;
      }
      if (upFType === 'blood_pool_feature' && col.upperSurfaceBlockId === BlockType.BLOOD) {
        const bDepth = Math.max(1, Math.min(4, col.upperFeatureSecondaryBlockId || 2));
        const pileH = col.upperFeaturePrimaryBlockId ?? 0;
        if (pileH >= 2 && (displayY === upSurfY || (pileH >= 3 && displayY === upSurfY - 1))) {
          const vIdx = Math.floor(hash3D(Math.floor(x), displayY, Math.floor(z), seed + 4889) * 108) % 108;
          return BlockType.CORPSE_PART_START + vIdx;
        }
        if (pileH >= 3 && displayY === upSurfY - 2) {
          return BlockType.BLOOD_SAND;
        }
        if (displayY > upSurfY - bDepth) return BlockType.BLOOD;
        if (displayY >= upSurfY - bDepth - 2) return BlockType.BLOOD_SAND;
        return col.upperDeepBlockId!;
      }
      if (displayY === upSurfY) return col.upperSurfaceBlockId!;
      if (displayY >= col.upperSubFloorRockDisplayY!) return col.upperSubsurfaceBlockId!;
      return col.upperDeepBlockId!;
    }
    if (upFType !== 'none' && upFType !== 'crystal_spire' && upFType !== 'obsidian_spire' && upFType !== 'bone_rib' && displayY > upSurfY && displayY <= upFTopY) {
      if (upFType === 'blood_pool_feature') {
        const vIdx = Math.floor(hash3D(Math.floor(x), displayY, Math.floor(z), seed + 4889) * 108) % 108;
        return BlockType.CORPSE_PART_START + vIdx;
      } else if (upFType === 'abyssal_tree') {
        const abBlk = evaluateAbyssalTreeVoxel(Math.floor(x), displayY, Math.floor(z), upSurfY, seed);
        if (abBlk > 0) return abBlk;
      } else if (upFType === 'crimson_tree') {
        const canopyStart = upFTopY - 3;
        if ((col.upperFeaturePrimaryBlockId ?? 0) > 0 && displayY < upFTopY) {
          return col.upperFeaturePrimaryBlockId!;
        }
        if (displayY >= canopyStart) {
          return col.upperFeatureSecondaryBlockId!;
        }
      } else if (
        upFType === 'ash_spire' ||
        upFType === 'ferruginous_pillar'
      ) {
        return displayY <= upSurfY + 2
          ? col.upperFeatureSecondaryBlockId!
          : col.upperFeaturePrimaryBlockId!;
      } else if (upFType === 'giant_volcano') {
        const gvBlk = evaluateGiantVolcanoVoxel(
          Math.floor(x),
          displayY,
          Math.floor(z),
          upSurfY,
          col.upperFeaturePrimaryBlockId ?? 0,
          col.upperFeatureSecondaryBlockId ?? 0,
          seed
        );
        if (gvBlk > 0) return gvBlk;
      } else if (upFType === 'fumarole_chimney' || upFType === 'basalt_outcrop') {
        return col.upperFeaturePrimaryBlockId!;
      }
    }
    if ((col.upperFloraBlockId ?? 0) > 0 && displayY === upSurfY + 1) {
      return col.upperFloraBlockId!;
    }
  }

  // 4. FORTALEZA DE CRÂNIO GIGANTE NA ILHA CENTRAL (Seção 10)
  if (col.inSkullFortressBounds) {
    const skullBlock = evaluateSkullFortressVoxel(x, displayY, z);
    if (skullBlock === -1) {
      return 0; // Abertura principal da boca / salão interno transitável / vão sobre a escadaria
    }
    if (skullBlock > 0) {
      return skullBlock;
    }
  }

  // 4B. ESTRUTURAS DE BASALTO E MAGMA, MONTANHAS COM PORTAIS E PEQUENOS LAGOS DE LAVA NA ILHA CENTRAL
  if (col.isCentralIsland) {
    if (
      col.featureType === 'central_structure' &&
      displayY >= col.floorSurfaceDisplayY - 3 &&
      displayY <= col.featureTopDisplayY
    ) {
      const ix = Math.floor(x);
      const iz = Math.floor(z);
      const st = getCentralStructureForCell(Math.floor(ix / 110), Math.floor(iz / 110), seed);
      if (st) {
        const stBlk = evaluateCentralIslandStructureVoxel(ix, displayY, iz, col.floorSurfaceDisplayY, st);
        if (stBlk === -1) return 0;
        if (stBlk > 0) return stBlk;
      }
    } else if (col.featureType === 'central_lava_pool') {
      if (displayY === col.floorSurfaceDisplayY) {
        return 0; // Bacia escavada 1 bloco abaixo da planície para conter a lava
      }
      if (displayY >= col.floorSurfaceDisplayY - 4 && displayY <= col.floorSurfaceDisplayY - 1) {
        return BlockType.LAVA;
      }
      if (displayY === col.floorSurfaceDisplayY - 5) {
        return BlockType.DARK_BASALT;
      }
    } else if (
      col.featureType === 'central_spike' &&
      displayY > col.floorSurfaceDisplayY &&
      displayY <= col.featureTopDisplayY
    ) {
      if (displayY >= col.featureTopDisplayY - 1) {
        return col.featureSecondaryBlockId; // Ponta incandescente em Bloco de Magma
      }
      return col.featurePrimaryBlockId;
    }
  }

  // 5A. CRISTAIS GIGANTES E ESQUELETOS/CAVEIRAS QUE ATRAVESSAM O CHÃO DAS ILHAS FLUTUANTES (Sem nunca atravessar o fundo!)
  if (col.hasIsland && !col.isCentralIsland) {
    if (
      col.featureType === 'crystal_spire' &&
      displayY >= col.islandBottomDisplayY + 5 &&
      displayY <= col.featureTopDisplayY
    ) {
      const cBlk = evaluateAbyssalGiantCrystalVoxel(
        Math.floor(x),
        displayY,
        Math.floor(z),
        col.floorSurfaceDisplayY,
        col.islandBottomDisplayY,
        seed
      );
      if (cBlk > 0) return cBlk;
    } else if (
      col.featureType === 'obsidian_spire' &&
      displayY >= col.islandBottomDisplayY + 5 &&
      displayY <= col.featureTopDisplayY
    ) {
      const oBlk = evaluateObsidianGiantCrystalVoxel(
        Math.floor(x),
        displayY,
        Math.floor(z),
        col.floorSurfaceDisplayY,
        col.islandBottomDisplayY,
        seed
      );
      if (oBlk > 0) return oBlk;
    } else if (
      col.featureType === 'bone_rib' &&
      displayY >= Math.max(col.islandBottomDisplayY + 4, col.floorSurfaceDisplayY - 2) &&
      displayY <= col.featureTopDisplayY
    ) {
      const bBlk = evaluateBoneGraveyardVoxel(
        Math.floor(x),
        displayY,
        Math.floor(z),
        col.floorSurfaceDisplayY,
        col.islandBottomDisplayY,
        seed
      );
      if (bBlk > 0) return bBlk;
    }
  }

  // 5. GEOMETRIA 3D DA ILHA (Topo com relevo próprio + corpo inferior afunilado em cone invertido assimétrico)
  if (col.hasIsland && displayY >= col.islandBottomDisplayY && displayY <= col.floorSurfaceDisplayY) {
    if (col.featureType === 'sulfur_pool_feature' && col.surfaceBlockId === BlockType.SULFUR_LIQUID) {
      const sDepth = Math.max(1, Math.min(4, col.featureSecondaryBlockId || 2));
      if (displayY > col.floorSurfaceDisplayY - sDepth) {
        return BlockType.SULFUR_LIQUID;
      }
      if (displayY >= col.floorSurfaceDisplayY - sDepth - 2) {
        return BlockType.SULFUR_CRUST;
      }
      return col.deepBlockId;
    }
    if (col.featureType === 'blood_pool_feature' && col.surfaceBlockId === BlockType.BLOOD) {
      const bDepth = Math.max(1, Math.min(4, col.featureSecondaryBlockId || 2));
      const pileH = col.featurePrimaryBlockId || 0;
      if (pileH >= 2 && (displayY === col.floorSurfaceDisplayY || (pileH >= 3 && displayY === col.floorSurfaceDisplayY - 1))) {
        const vIdx = Math.floor(hash3D(Math.floor(x), displayY, Math.floor(z), seed + 4889) * 108) % 108;
        return BlockType.CORPSE_PART_START + vIdx;
      }
      if (pileH >= 3 && displayY === col.floorSurfaceDisplayY - 2) {
        return BlockType.BLOOD_SAND;
      }
      if (displayY > col.floorSurfaceDisplayY - bDepth) {
        return BlockType.BLOOD;
      }
      if (displayY >= col.floorSurfaceDisplayY - bDepth - 2) {
        return BlockType.BLOOD_SAND;
      }
      return col.deepBlockId;
    }
    if (
      displayY === col.floorSurfaceDisplayY ||
      (displayY === col.floorSurfaceDisplayY - 1 &&
        col.surfaceBlockId !== BlockType.ABYSSAL_GRASS_BLOCK &&
        col.surfaceBlockId !== BlockType.CRIMSON_GRASS_BLOCK)
    ) {
      return col.surfaceBlockId;
    }
    if (displayY >= col.subFloorRockDisplayY) {
      return col.subsurfaceBlockId;
    }
    return col.deepBlockId;
  }

  // 6. ESTRUTURAS E FORMAÇÕES DO BIOMA DOMINANTE DA ILHA
  if (
    col.hasIsland &&
    col.featureType !== 'none' &&
    col.featureType !== 'crystal_spire' &&
    col.featureType !== 'obsidian_spire' &&
    col.featureType !== 'bone_rib' &&
    displayY > col.floorSurfaceDisplayY &&
    displayY <= col.featureTopDisplayY
  ) {
    if (col.featureType === 'blood_pool_feature') {
      const vIdx = Math.floor(hash3D(Math.floor(x), displayY, Math.floor(z), seed + 4889) * 108) % 108;
      return BlockType.CORPSE_PART_START + vIdx;
    } else if (col.featureType === 'abyssal_tree') {
      const abBlk = evaluateAbyssalTreeVoxel(Math.floor(x), displayY, Math.floor(z), col.floorSurfaceDisplayY, seed);
      if (abBlk > 0) return abBlk;
    } else if (col.featureType === 'crimson_tree') {
      const canopyStart = col.featureTopDisplayY - 3;
      if (col.featurePrimaryBlockId > 0 && displayY < col.featureTopDisplayY) {
        return col.featurePrimaryBlockId;
      }
      if (displayY >= canopyStart) {
        return col.featureSecondaryBlockId;
      }
    } else if (col.featureType === 'ash_spire' || col.featureType === 'ferruginous_pillar') {
      return displayY <= col.floorSurfaceDisplayY + 2
        ? col.featureSecondaryBlockId
        : col.featurePrimaryBlockId;
    } else if (col.featureType === 'giant_volcano') {
      const gvBlk = evaluateGiantVolcanoVoxel(
        Math.floor(x),
        displayY,
        Math.floor(z),
        col.floorSurfaceDisplayY,
        col.featurePrimaryBlockId,
        col.featureSecondaryBlockId,
        seed
      );
      if (gvBlk > 0) return gvBlk;
    } else if (col.featureType === 'fumarole_chimney' || col.featureType === 'basalt_outcrop') {
      return col.featurePrimaryBlockId;
    }
  }

  // 7. VEGETAÇÃO RASTEIRA / FLORA DO BIOMA NA SUPERFÍCIE DA ILHA
  if (col.hasIsland && col.floraBlockId > 0 && displayY === col.floorSurfaceDisplayY + 1) {
    return col.floraBlockId;
  }

  // 8. OCEANO INTERNO DE LAVA (Superfície até no máximo 20 blocos acima de Y = -520 -> displayY <= -500)
  if (displayY <= INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y) {
    return BlockType.LAVA;
  }

  return 0; // Ar cavernoso do Inferno preservado acima da lava e ao redor das ilhas
}

/**
 * Consulta O(1) rápida para localizar a cota displayY de qualquer fogo procedural existente no Inferno na coluna (x, z).
 * Usado pelo sistema de iluminação dinâmica e pelo mesher de chunks para garantir que todos os fogos do Inferno emitam luz.
 */
export function getProceduralInfernoFireDisplayY(
  x: number,
  z: number,
  seed: number = getWorldSeed(),
  nearDisplayY?: number
): number | null {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fireCellHash = hash2D(ix, iz, seed + 5171);
  let matchesSurfaceFireNoise = false;
  if (fireCellHash < 0.006) {
    matchesSurfaceFireNoise = true;
  } else if (fireCellHash < 0.26) {
    const firePatchNoise = valueNoise2D(ix * 0.085, iz * 0.085, seed + 5159);
    if (firePatchNoise > 0.76) {
      matchesSurfaceFireNoise = true;
    }
  }
  if (!matchesSurfaceFireNoise) {
    // Only check central structures if within the Central Island radius
    if (ix * ix + iz * iz > 2200 * 2200) {
      return null;
    }
    const st = getCentralStructureForCell(Math.floor(ix / 110), Math.floor(iz / 110), seed);
    if (!st || Math.hypot(ix - st.centerX, iz - st.centerZ) > st.radius + 2) {
      return null;
    }
  }
  const col = sampleInfernoColumn(ix, iz, seed);
  if (col.isOutsideInfernoPerimeter) return null;
  if (
    col.hasUpperIsland &&
    col.upperFloraBlockId === BlockType.FIRE &&
    (nearDisplayY === undefined || Math.abs(col.upperFloorSurfaceDisplayY! + 1 - nearDisplayY) <= 36)
  ) {
    return col.upperFloorSurfaceDisplayY! + 1;
  }
  if (col.hasIsland && col.floraBlockId === BlockType.FIRE) {
    return col.floorSurfaceDisplayY + 1;
  }
  if (col.isCentralIsland && col.featureType === 'central_structure') {
    const st = getCentralStructureForCell(Math.floor(ix / 110), Math.floor(iz / 110), seed);
    if (st) {
      for (let dy = 1; dy <= st.maxHeight + 1; dy++) {
        const dispY = col.floorSurfaceDisplayY + dy;
        if (evaluateCentralIslandStructureVoxel(ix, dispY, iz, col.floorSurfaceDisplayY, st) === BlockType.FIRE) {
          return dispY;
        }
      }
    }
  }
  return null;
}
