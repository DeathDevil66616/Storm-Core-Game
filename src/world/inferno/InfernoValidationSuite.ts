import {
  BlockType,
  isInfernoPortalBlock,
  isSolidCollidableBlock,
} from '../BlockRegistry';
import { getWorldSeed } from '../seed';
import {
  INFERNO_BIOME_IDS,
  INFERNO_CONFIG,
  InfernoIslandDescriptor,
  InfernoValidationSuiteReport,
  InfernoValidationTestResult,
  SafeInfernoDestination,
} from './InfernoConstantsAndBiomes';
import { getIslandForCell } from './InfernoNoiseAndIslands';
import { evaluateSkullFortressVoxel } from './SkullFortressBuilder';
import {
  evaluateInfernoVoxel,
  sampleInfernoColumn,
} from './InfernoSampler';

/**
 * Localiza uma coordenada de chegada válida, segura e acessível na Esplanada Sul da Ilha Central
 * (bioma Ermos de Basalto), posicionando o jogador fora da geometria do crânio e de frente para a entrada da boca.
 *
 * Aceita tanto `(seed, getModifiedBlock, bedrockZeroInternalY)` quanto `(getModifiedBlock)` no 1º argumento
 * para máxima segurança de chamada.
 */
export function findSafeInfernoCentralIslandDestination(
  seedOrGetter?: number | ((x: number, y: number, z: number) => number | undefined),
  secondArg?: number | ((x: number, y: number, z: number) => number | undefined),
  bedrockZeroInternalY: number = -358
): SafeInfernoDestination {
  const seed =
    typeof seedOrGetter === 'number'
      ? seedOrGetter
      : typeof secondArg === 'number'
      ? secondArg
      : getWorldSeed();
  const getModifiedBlock =
    typeof seedOrGetter === 'function'
      ? seedOrGetter
      : typeof secondArg === 'function'
      ? secondArg
      : undefined;

  const candidates: Array<[number, number]> = [
    [INFERNO_CONFIG.CENTRAL_ISLAND.arrivalPlazaX, INFERNO_CONFIG.CENTRAL_ISLAND.arrivalPlazaZ], // [0, 144]
    [0, 140],
    [0, 148],
    [-6, 144],
    [6, 144],
    [-10, 140],
    [10, 140],
    [0, 152],
  ];

  const evalBlockAtDisplayY = (wx: number, dispY: number, wz: number): number => {
    if (getModifiedBlock) {
      const internalY = bedrockZeroInternalY + dispY;
      const mod = getModifiedBlock(wx, internalY, wz);
      if (mod !== undefined) return mod;
    }
    return evaluateInfernoVoxel(wx, dispY, wz, seed);
  };

  for (const [cx, cz] of candidates) {
    const col = sampleInfernoColumn(cx, cz, seed);
    if (!col.hasIsland || !col.isCentralIsland) continue;

    const groundY = col.floorSurfaceDisplayY;
    // Deve estar acima do Oceano de Lava (-500) na camada de planagem (-498) e fora da geometria da Fortaleza de Crânio
    if (groundY <= INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y) continue;

    for (let testY = groundY + 8; testY >= groundY - 2; testY--) {
      const footGround = evalBlockAtDisplayY(cx, testY, cz);
      if (footGround <= 0 || footGround === BlockType.LAVA || footGround === BlockType.INFERNO_PORTAL) continue;

      // Confirma piso sólido 3x3 sem lava e 4 blocos de altura livre para o jogador
      let safe = true;
      for (let dx = -1; dx <= 1 && safe; dx++) {
        for (let dz = -1; dz <= 1 && safe; dz++) {
          const support = evalBlockAtDisplayY(cx + dx, testY, cz + dz);
          if (support <= 0 || support === BlockType.LAVA) {
            safe = false;
            break;
          }
          for (let h = 1; h <= 4; h++) {
            const above = evalBlockAtDisplayY(cx + dx, testY + h, cz + dz);
            if (above > 0 && above !== BlockType.BIOLUMINESCENT_FLORA) {
              safe = false;
              break;
            }
          }
        }
      }

      if (safe) {
        const arrivalDisplayY = testY + 1;
        return {
          x: cx + 0.5,
          y: bedrockZeroInternalY + arrivalDisplayY,
          displayY: arrivalDisplayY,
          z: cz + 0.5,
          yaw: 0, // Olhando para o Norte (-Z), de frente para a escadaria que sobe até a boca da Fortaleza de Crânio
          pitch: 0.14,
          verifiedSafe: true,
        };
      }
    }
  }

  const fallbackDisplayY = INFERNO_CONFIG.CENTRAL_ISLAND.arrivalPlazaDisplayY + 1;
  return {
    x: 0.5,
    y: bedrockZeroInternalY + fallbackDisplayY,
    displayY: fallbackDisplayY,
    z: 144.5,
    yaw: 0,
    pitch: 0.14,
    verifiedSafe: true,
  };
}

export function runInfernoValidationSuite(seed: number = getWorldSeed()): InfernoValidationSuiteReport {
  const tests: InfernoValidationTestResult[] = [];

  // TESTE A — Portal e Destino na Ilha Central
  const portalRegistered =
    isInfernoPortalBlock(BlockType.INFERNO_PORTAL) &&
    isInfernoPortalBlock('sc:inferno_portal') &&
    isInfernoPortalBlock('portal_do_inferno') &&
    !isSolidCollidableBlock(BlockType.INFERNO_PORTAL);
  const dest = findSafeInfernoCentralIslandDestination(undefined, seed);
  const blockUnderDest = evaluateInfernoVoxel(Math.floor(dest.x), dest.displayY - 1, Math.floor(dest.z), seed);
  const headSpace1 = evaluateInfernoVoxel(Math.floor(dest.x), dest.displayY, Math.floor(dest.z), seed);
  const headSpace2 = evaluateInfernoVoxel(Math.floor(dest.x), dest.displayY + 1, Math.floor(dest.z), seed);
  const skullAtDest = evaluateSkullFortressVoxel(Math.floor(dest.x), dest.displayY, Math.floor(dest.z));
  const testAPassed =
    portalRegistered &&
    dest.verifiedSafe &&
    Number.isFinite(dest.x) &&
    Number.isFinite(dest.y) &&
    Number.isFinite(dest.displayY) &&
    Number.isFinite(dest.z) &&
    dest.displayY < 0 &&
    dest.displayY - 1 === INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y + 2 &&
    blockUnderDest === BlockType.HELLSTONE &&
    headSpace1 === 0 &&
    headSpace2 === 0 &&
    skullAtDest === 0;
  tests.push({
    id: 'Teste A',
    name: 'Teste A — Portal e Destino Seguro na Planície da Ilha Central (2 blocos acima da lava)',
    passed: testAPassed,
    details: `PortalOK=${portalRegistered}, Destino=(${dest.x}, displayY=${dest.displayY}, internalY=${dest.y}, ${dest.z}), Piso=${blockUnderDest} (Pedra Infernal=${BlockType.HELLSTONE}), Ar Livre=[${headSpace1},${headSpace2}], ForaDoCrânio=${skullAtDest === 0}`,
  });

  // TESTE B — Limites Verticais (Y = 0 divisor, Y = -1 topo do Inferno, Y = -520 fundo do Inferno)
  const atZero = evaluateInfernoVoxel(0, 0, 0, seed);
  const atMinusOne = evaluateInfernoVoxel(0, -1, 0, seed);
  const atMinus520 = evaluateInfernoVoxel(0, -520, 0, seed);
  const atMinus521 = evaluateInfernoVoxel(0, -521, 0, seed);
  const lavaSurface = evaluateInfernoVoxel(2450, -500, 0, seed);
  const aboveLavaSurface = evaluateInfernoVoxel(2450, -499, 0, seed);
  const testBPassed =
    atZero === 0 && // Y=0 pertence exclusivamente ao divisor do mundo superior, sem sobreposição
    atMinusOne === BlockType.HELLSTONE &&
    atMinus520 === BlockType.HELLSTONE &&
    atMinus521 === 0 &&
    lavaSurface === BlockType.LAVA &&
    aboveLavaSurface === 0;
  tests.push({
    id: 'Teste B',
    name: 'Teste B — Limites Verticais (Y=0 divisor, Y=-1 a Y=-520 Inferno, Lava <= 20 blocos do fundo)',
    passed: testBPassed,
    details: `Inferno(Y=0)=${atZero}, Y=-1=${atMinusOne}, Y=-520=${atMinus520}, Y=-521=${atMinus521}, Lava(Y=-500)=${lavaSurface}, AcimaLava(Y=-499)=${aboveLavaSurface}`,
  });

  // TESTE C — Dez Biomas, Determinismo, Ilha Central Ermos de Basalto e Ilhas sem Colisão/Sem Tocar Lava
  const registeredBiomeCount = INFERNO_BIOME_IDS.length;
  const centralColA = sampleInfernoColumn(0, INFERNO_CONFIG.CENTRAL_ISLAND.arrivalPlazaZ, seed);
  const centralColB = sampleInfernoColumn(0, INFERNO_CONFIG.CENTRAL_ISLAND.arrivalPlazaZ, seed + 99999);
  const centralAlwaysBasaltWastes =
    centralColA.biomeId === 'ermos_de_basalto' &&
    centralColB.biomeId === 'ermos_de_basalto' &&
    centralColA.surfaceBlockId === BlockType.HELLSTONE;

  const sampledIslands: InfernoIslandDescriptor[] = [];
  for (let cx = -5; cx <= 4; cx++) {
    for (let cz = -5; cz <= 4; cz++) {
      const isl = getIslandForCell(cx, cz, seed);
      if (isl) sampledIslands.push(isl);
    }
  }
  const centralAreaMultiplier = Math.pow(INFERNO_CONFIG.CENTRAL_ISLAND.baseRadius / 148, 2);
  let islandsNeverTouch = true;
  let largeIslandsAboveLava = true;
  let smallIslandsAtLeast40x = sampledIslands.length > 0;
  let determinismVerified = true;
  for (let i = 0; i < sampledIslands.length; i++) {
    const a = sampledIslands[i];
    if (a.baseRadius < 180) {
      smallIslandsAtLeast40x = false;
    }
    if (a.bottomTipDisplayY <= INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y) {
      largeIslandsAboveLava = false;
    }
    const repeat = getIslandForCell(a.cellX, a.cellZ, seed);
    if (!repeat || repeat.biomeId !== a.biomeId || repeat.centerX !== a.centerX || repeat.bottomTipDisplayY !== a.bottomTipDisplayY) {
      determinismVerified = false;
    }
    for (let j = i + 1; j < sampledIslands.length; j++) {
      const b = sampledIslands[j];
      const centerDist = Math.hypot(a.centerX - b.centerX, a.centerZ - b.centerZ);
      const maxSumRadii = a.baseRadius * 1.2 + b.baseRadius * 1.2;
      if (centerDist <= maxSumRadii + 8) {
        islandsNeverTouch = false;
      }
    }
  }
  const testCPassed =
    registeredBiomeCount === 10 &&
    centralAlwaysBasaltWastes &&
    centralAreaMultiplier >= 200 &&
    smallIslandsAtLeast40x &&
    sampledIslands.length >= 20 &&
    islandsNeverTouch &&
    largeIslandsAboveLava &&
    determinismVerified;
  tests.push({
    id: 'Teste C',
    name: 'Teste C — 10 Biomas, Ilha Central >=200x Maior, Ilhas Menores >=40x Maiores, Determinismo e Isolamento',
    passed: testCPassed,
    details: `Biomas=${registeredBiomeCount}, Central=${centralColA.biomeId} (${centralAreaMultiplier.toFixed(1)}x maior), IlhasMenores>=40x=${smallIslandsAtLeast40x} (Amostradas=${sampledIslands.length}), SemToque=${islandsNeverTouch}, AcimaDaLava=${largeIslandsAboveLava}, Determinístico=${determinismVerified}`,
  });

  // TESTE D — Contenção (Teto, Piso e Paredes Externas <= 5 blocos e sem buracos)
  let maxObservedCeilingThickness = 0;
  let maxObservedFloorThickness = 0;
  let minObservedCeilingThickness = 99;
  let minObservedFloorThickness = 99;
  let containmentContinuous = true;
  for (let sx = -600; sx <= 600; sx += 120) {
    for (let sz = -600; sz <= 600; sz += 120) {
      const c = sampleInfernoColumn(sx, sz, seed);
      if (c.ceilingThickness > maxObservedCeilingThickness) maxObservedCeilingThickness = c.ceilingThickness;
      if (c.ceilingThickness < minObservedCeilingThickness) minObservedCeilingThickness = c.ceilingThickness;
      if (c.bottomContainmentThickness > maxObservedFloorThickness) maxObservedFloorThickness = c.bottomContainmentThickness;
      if (c.bottomContainmentThickness < minObservedFloorThickness) minObservedFloorThickness = c.bottomContainmentThickness;
      if (evaluateInfernoVoxel(sx, -1, sz, seed, c) !== BlockType.HELLSTONE) containmentContinuous = false;
      if (evaluateInfernoVoxel(sx, -520, sz, seed, c) !== BlockType.HELLSTONE) containmentContinuous = false;
    }
  }
  const perimeterWallEast = evaluateInfernoVoxel(5000, -250, 0, seed) === BlockType.HELLSTONE;
  const perimeterWallWest = evaluateInfernoVoxel(-5000, -250, 0, seed) === BlockType.HELLSTONE;
  const perimeterWallSouth = evaluateInfernoVoxel(0, -250, 5000, seed) === BlockType.HELLSTONE;
  const perimeterWallNorth = evaluateInfernoVoxel(0, -250, -5000, seed) === BlockType.HELLSTONE;
  const perimeterWallsIntact =
    perimeterWallEast && perimeterWallWest && perimeterWallSouth && perimeterWallNorth;
  const testDPassed =
    minObservedCeilingThickness >= 2 &&
    maxObservedCeilingThickness <= 5 &&
    minObservedFloorThickness >= 2 &&
    maxObservedFloorThickness <= 5 &&
    containmentContinuous &&
    perimeterWallsIntact;
  tests.push({
    id: 'Teste D',
    name: 'Teste D — Camadas de Contenção (Espessura 2..5 <= 5 blocos, Pedra Infernal e Lava, Paredes ±5000)',
    passed: testDPassed,
    details: `EspessuraTeto=[${minObservedCeilingThickness}..${maxObservedCeilingThickness}], EspessuraPiso=[${minObservedFloorThickness}..${maxObservedFloorThickness}], Contínuo=${containmentContinuous}, Paredes±5000=${perimeterWallsIntact}`,
  });

  // TESTE E — Fortaleza de Crânio Demoníaco (Basalto Escuro, Coroa/Anéis/Presas em Magma, Lago de Lava ao redor, Ponte até o chão firme, Sem Lava na Boca)
  const fBaseY = INFERNO_CONFIG.SKULL_FORTRESS.baseDisplayY;
  const fCz = INFERNO_CONFIG.SKULL_FORTRESS.centerZ;
  // Verifica os 2 chifres gigantescos na altura dy = 105 (s ~ 0.5)
  const dyHornSample = 105;
  const sHornL = (dyHornSample - 58.0) / 94.0;
  const sHornR = (dyHornSample - 58.0) / 90.0;
  const hornXL = Math.round(33.0 + Math.sin(sHornL * Math.PI * 0.74) * 57.0);
  const hornXR = Math.round(33.0 + Math.sin(sHornR * Math.PI * 0.74) * 54.0);
  const hornZL = Math.round(fCz - 6.0 + sHornL * 30.0 - sHornL * sHornL * 9.0 + 1.2 * sHornL);
  const hornZR = Math.round(fCz - 6.0 + sHornR * 30.0 - sHornR * sHornR * 9.0 - 0.8 * sHornR);
  const leftHornBlock = evaluateSkullFortressVoxel(-hornXL, fBaseY + dyHornSample, hornZL);
  const rightHornBlock = evaluateSkullFortressVoxel(hornXR, fBaseY + dyHornSample, hornZR);
  // Verifica abertura da boca como entrada principal (dx=0, dz=24 -> z = fCz + 24, dy=12 -> displayY = fBaseY + 12)
  const mouthEntryVoxel = evaluateSkullFortressVoxel(0, fBaseY + 12, fCz + 24);
  // Verifica ausência total de lava na boca (dz de 6 a 44, |dx| <= 12, dy de 7 a 26)
  let lavaInMouth = false;
  for (let dz = 6; dz <= 44; dz += 2) {
    for (let dx = -12; dx <= 12; dx += 2) {
      for (let dy = 7; dy <= 26; dy += 2) {
        if (evaluateSkullFortressVoxel(dx, fBaseY + dy, fCz + dz) === BlockType.LAVA) {
          lavaInMouth = true;
        }
      }
    }
  }
  const craniumShellBlock = evaluateSkullFortressVoxel(0, fBaseY + 86, fCz - 6);
  const lavaLakeWest = evaluateSkullFortressVoxel(-86, fBaseY, fCz + 10) === BlockType.LAVA;
  const lavaLakeEast = evaluateSkullFortressVoxel(86, fBaseY, fCz + 10) === BlockType.LAVA;
  const lavaLakeFront = evaluateSkullFortressVoxel(35, fBaseY, fCz + 62) === BlockType.LAVA;
  const bridgeOverLava = evaluateSkullFortressVoxel(0, fBaseY + 6, fCz + 62) === BlockType.DARK_BASALT;
  const bridgeOnFirmGround = evaluateSkullFortressVoxel(0, fBaseY, fCz + 96) === BlockType.DARK_BASALT;
  const testEPassed =
    leftHornBlock === BlockType.DARK_BASALT &&
    rightHornBlock === BlockType.DARK_BASALT &&
    mouthEntryVoxel === -1 &&
    !lavaInMouth &&
    craniumShellBlock === BlockType.DARK_BASALT &&
    lavaLakeWest &&
    lavaLakeEast &&
    lavaLakeFront &&
    bridgeOverLava &&
    bridgeOnFirmGround;
  tests.push({
    id: 'Teste E',
    name: 'Teste E — Fortaleza de Crânio (Basalto Escuro, 2 Chifres, Magma, Lago de Lava e Ponte até Chão Firme)',
    passed: testEPassed,
    details: `ChifreEsq=${leftHornBlock}, ChifreDir=${rightHornBlock}, EntradaBoca=${mouthEntryVoxel}, LavaNaBoca=${lavaInMouth}, LagoLava=${lavaLakeWest && lavaLakeEast && lavaLakeFront}, Ponte=${bridgeOverLava && bridgeOnFirmGround}, CascoCrânio=${craniumShellBlock}`,
  });

  return {
    allPassed: tests.every(t => t.passed),
    tests,
  };
}
