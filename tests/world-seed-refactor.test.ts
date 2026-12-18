import assert from 'assert';
import {
  setWorldSeed,
  deriveWorldSeedChannels,
  getWorldSeedChannels,
  getActiveMicroReliefSeed,
  getActiveDetailSeed,
  getActiveVegetationSeed,
} from '../src/world/seed';
import {
  OVERWORLD_KINGDOMS,
  getDominantKingdomAt,
  sampleKingdomFieldAt,
} from '../src/world/OverworldKingdoms';
import {
  getGlobalGeography,
  calculatePhysicalTerrainHeight,
} from '../src/world/terrainGeography';
import { getGlobalClimate } from '../src/world/climate';
import { classifyBiome } from '../src/world/biomes';
import { getGeologicalRock } from '../src/world/geology';
import { evaluateCaveAtPoint } from '../src/world/caves';
import {
  getTreeAt,
  getGroundFloraAt,
  sampleGroveDensityFactor,
} from '../src/world/vegetation';
import { getBlockId } from '../src/world/BlockRegistry';
import { setWorldGenerationConfig, buildWorldGenerationConfig } from '../src/world/WorldSettings';

setWorldGenerationConfig(buildWorldGenerationConfig('pangea'));

console.log('==================================================================');
console.log('STORM CORE — TESTE DO PADRÃO CONTINENTAL ÚNICO & SISTEMA DE SEEDS');
console.log('==================================================================');

const TEST_SEEDS = [1337, 424242, 987654321];

// ------------------------------------------------------------------
// 1. Canais independentes de Seed
// ------------------------------------------------------------------
const chA = deriveWorldSeedChannels(TEST_SEEDS[0]);
const chB = deriveWorldSeedChannels(TEST_SEEDS[1]);
const chC = deriveWorldSeedChannels(TEST_SEEDS[2]);

assert.notStrictEqual(chA.microReliefSeed, chB.microReliefSeed);
assert.notStrictEqual(chA.detailSeed, chB.detailSeed);
assert.notStrictEqual(chA.vegetationSeed, chB.vegetationSeed);
assert.notStrictEqual(chA.microReliefSeed, chA.detailSeed);
assert.notStrictEqual(chA.detailSeed, chA.vegetationSeed);
assert.notStrictEqual(chB.microReliefSeed, chC.microReliefSeed);

setWorldSeed(TEST_SEEDS[0]);
assert.strictEqual(getWorldSeedChannels().masterSeed, TEST_SEEDS[0]);
assert.strictEqual(getActiveMicroReliefSeed(), chA.microReliefSeed);
assert.strictEqual(getActiveDetailSeed(), chA.detailSeed);
assert.strictEqual(getActiveVegetationSeed(), chA.vegetationSeed);
console.log('✔ PASS: 1. Canais independentes de Seed (microRelief, detail, vegetation) verificados');

// ------------------------------------------------------------------
// 2. Macrogeografia Continental & Os 14 Reinos são IMUTÁVEIS entre seeds
// ------------------------------------------------------------------
const landmarkChecks: Array<{ label: string; x: number; z: number; expectOcean: boolean }> = [
  { label: 'Centro Spawn (0,0)', x: 0, z: 0, expectOcean: false },
  { label: 'Baía Crescente de Bellacorte (mar)', x: -620, z: 1950, expectOcean: true },
  { label: 'Ilha da Baía Crescente', x: -560, z: 1930, expectOcean: false },
  { label: 'Arquipélago NW Ravenshire (ilha)', x: -2140, z: -2180, expectOcean: false },
  { label: 'Oceano Profundo Oeste', x: -3400, z: 0, expectOcean: true },
  { label: 'Oceano Profundo Leste', x: 3400, z: 0, expectOcean: true },
  ...OVERWORLD_KINGDOMS.map(k => ({
    label: `Âncora Reino ${k.name}`,
    x: k.anchorX,
    z: k.anchorZ,
    expectOcean: false,
  })),
];

const baselineCoast: Array<{ mask: number; isOcean: boolean; kingdomId: string }> = [];
setWorldSeed(TEST_SEEDS[0]);
for (const pt of landmarkChecks) {
  const geo = getGlobalGeography(pt.x, pt.z);
  const mask = geo.continentalMask;
  assert.strictEqual(
    geo.isOcean,
    pt.expectOcean,
    `${pt.label} (${pt.x}, ${pt.z}) deveria ter isOcean=${pt.expectOcean} (mask=${mask.toFixed(3)})`
  );
  baselineCoast.push({
    mask,
    isOcean: geo.isOcean,
    kingdomId: getDominantKingdomAt(pt.x, pt.z).id,
  });
}

for (let sIdx = 1; sIdx < TEST_SEEDS.length; sIdx++) {
  setWorldSeed(TEST_SEEDS[sIdx]);
  landmarkChecks.forEach((pt, idx) => {
    const geo = getGlobalGeography(pt.x, pt.z);
    const mask = geo.continentalMask;
    const kId = getDominantKingdomAt(pt.x, pt.z).id;
    assert(
      Math.abs(mask - baselineCoast[idx].mask) < 1e-6,
      `Silhueta continental em ${pt.label} deve ser idêntica entre seeds`
    );
    assert.strictEqual(geo.isOcean, baselineCoast[idx].isOcean);
    assert.strictEqual(kId, baselineCoast[idx].kingdomId, `Território dominante em ${pt.label} mudou de seed!`);
  });
}
console.log('✔ PASS: 2. Silhueta continental, baías, ilhas e 14 territórios são 100% imutáveis entre seeds');

// ------------------------------------------------------------------
// 3. Regra Imutável: Planícies = Planícies & Montanhas = Montanhas; só micro-relevo varia
// ------------------------------------------------------------------
const plainPoints = [
  { name: 'Westhaven Planície Oeste', x: -1580, z: -480 },
  { name: 'Eisenwald Planície Central', x: -360, z: -1320 },
  { name: 'Auriverde Bacia Plana', x: 640, z: 820 },
  { name: 'Valdemora Planície Sul', x: -1240, z: 2540 },
  { name: 'Área Inicial Central', x: 0, z: 0 },
];

const mountainPoints = [
  { name: 'Cordilheira Fjellheim', x: -260, z: -2930 },
  { name: 'Cordilheira Zlatogor', x: 1030, z: -2420 },
  { name: 'Picos Cársticos de Yunling', x: 820, z: -350 },
];

const plainHeightsBySeed: number[][] = plainPoints.map(() => []);
const mountainHeightsBySeed: number[][] = mountainPoints.map(() => []);

for (const seed of TEST_SEEDS) {
  setWorldSeed(seed);
  plainPoints.forEach((pt, i) => {
    const geo = getGlobalGeography(pt.x, pt.z);
    const h = calculatePhysicalTerrainHeight(pt.x, pt.z, geo);
    assert.strictEqual(geo.mountainInfluence, 0, `${pt.name} jamais pode ter montanha na seed ${seed}`);
    assert.strictEqual(geo.plateauInfluence, 0, `${pt.name} jamais pode ter planalto na seed ${seed}`);
    assert(h > 1.0 && h < 18.0, `${pt.name} deve permanecer estritamente uma planície (h=${h.toFixed(2)}, seed=${seed})`);
    plainHeightsBySeed[i].push(h);
  });

  mountainPoints.forEach((pt, i) => {
    const geo = getGlobalGeography(pt.x, pt.z);
    const h = calculatePhysicalTerrainHeight(pt.x, pt.z, geo);
    assert(
      geo.mountainInfluence > 0.35,
      `${pt.name} deve permanecer cordilheira montanhosa na seed ${seed} (mountainInf=${geo.mountainInfluence.toFixed(2)})`
    );
    assert(h >= 42.0, `${pt.name} deve manter altitude montanhosa (h=${h.toFixed(2)}, seed=${seed})`);
    mountainHeightsBySeed[i].push(h);
  });
}

// Confirm that micro-relief heights actually vary across seeds inside plains & mountains
let plainVaried = false;
for (let x = -1640; x <= -1500 && !plainVaried; x += 12) {
  setWorldSeed(TEST_SEEDS[0]);
  const h0 = calculatePhysicalTerrainHeight(x, -480);
  setWorldSeed(TEST_SEEDS[1]);
  const h1 = calculatePhysicalTerrainHeight(x, -480);
  if (Math.abs(h0 - h1) > 0.05) plainVaried = true;
}
assert(plainVaried, 'Micro-relevos dentro das planícies devem variar entre seeds');

let mountainVaried = false;
for (let x = -300; x <= -200 && !mountainVaried; x += 12) {
  setWorldSeed(TEST_SEEDS[0]);
  const h0 = calculatePhysicalTerrainHeight(x, -2930);
  setWorldSeed(TEST_SEEDS[1]);
  const h1 = calculatePhysicalTerrainHeight(x, -2930);
  if (Math.abs(h0 - h1) > 0.15) mountainVaried = true;
}
assert(mountainVaried, 'Micro-relevos nas cristas das montanhas devem variar entre seeds');
console.log('✔ PASS: 3. Planícies estritamente planícies e montanhas estritamente montanhas com variação exclusiva de micro-relevo');

// ------------------------------------------------------------------
// 4. Vegetação: mesma composição regional (espécie/bioma), mas posição, densidade de bosque e forma variam por seed
// ------------------------------------------------------------------
function collectTreeSignature(seed: number, baseX: number, baseZ: number, expectedSpeciesWood: string[]) {
  setWorldSeed(seed);
  const placedPositions: string[] = [];
  const woodBlocksFound = new Set<string>();
  const groveSamples: number[] = [];

  for (let gx = baseX; gx <= baseX + 70; gx++) {
    for (let gz = baseZ; gz <= baseZ + 70; gz++) {
      if ((gx & 3) === 0 && (gz & 3) === 0) {
        groveSamples.push(sampleGroveDensityFactor(gx, gz));
      }
      const geo = getGlobalGeography(gx, gz);
      const h = Math.round(calculatePhysicalTerrainHeight(gx, gz, geo));
      if (h < 2) continue;
      const clim = getGlobalClimate(gx, gz, 'summer', h, geo.terrainPotential, geo);
      const biome = classifyBiome(clim, h);
      const tree = getTreeAt(gx, h, gz, biome);
      if (tree) {
        const trunkBlocks = tree.voxels.filter(v => v.block.endsWith('_log'));
        const leafCount = tree.voxels.filter(v => v.block.endsWith('_leaves')).length;
        for (const v of trunkBlocks) {
          woodBlocksFound.add(v.block);
        }
        placedPositions.push(`${gx},${gz}:${tree.voxels.length}:${leafCount}`);
      }
    }
  }

  for (const w of woodBlocksFound) {
    assert(getBlockId(w) > 0, `Madeira gerada (${w}) deve existir no BlockRegistry`);
  }
  const hasAuthenticSpecies = expectedSpeciesWood.some(w => woodBlocksFound.has(w));
  assert(
    hasAuthenticSpecies,
    `Seed ${seed} em (${baseX},${baseZ}) deve manter tipos de árvores regionais (${expectedSpeciesWood.join('/')}), encontrado: [${Array.from(woodBlocksFound).join(',')}]`
  );

  return { placedPositions, groveSamples, woodBlocksFound };
}

const eisenSeedA = collectTreeSignature(TEST_SEEDS[0], -520, -1360, ['sc:oak_log', 'sc:birch_log', 'sc:pine_log', 'sc:spruce_log', 'sc:cherry_log']);
const eisenSeedB = collectTreeSignature(TEST_SEEDS[1], -520, -1360, ['sc:oak_log', 'sc:birch_log', 'sc:pine_log', 'sc:spruce_log', 'sc:cherry_log']);
assert.notStrictEqual(
  eisenSeedA.placedPositions.join('|'),
  eisenSeedB.placedPositions.join('|'),
  'Posição e forma de geração das árvores em Eisenwald devem variar entre seeds'
);

const tropicSeedA = collectTreeSignature(TEST_SEEDS[0], 1480, 1130, ['sc:jungle_log', 'sc:mangrove_log', 'sc:oak_log', 'sc:acacia_log']);
const tropicSeedB = collectTreeSignature(TEST_SEEDS[1], 1480, 1130, ['sc:jungle_log', 'sc:mangrove_log', 'sc:oak_log', 'sc:acacia_log']);
assert.notStrictEqual(
  tropicSeedA.placedPositions.join('|'),
  tropicSeedB.placedPositions.join('|'),
  'Posição e forma de geração das árvores tropicais devem variar entre seeds'
);

const groveDiff = eisenSeedA.groveSamples.some((v, idx) => Math.abs(v - eisenSeedB.groveSamples[idx]) > 0.02);
assert(groveDiff, 'Fator de agrupamento dos bosques (sampleGroveDensityFactor) deve variar entre seeds');

// Verify ground flora scattering also varies by seed while using only pre-existing blocks
const floraA: string[] = [];
const floraB: string[] = [];
setWorldSeed(TEST_SEEDS[0]);
for (let x = -420; x <= -340; x += 2) {
  const clim = getGlobalClimate(x, -1300, 'summer', 8, 0.02);
  const f = getGroundFloraAt(x, 8, -1300, 'sc:grass_block', classifyBiome(clim, 8));
  if (f) {
    assert(getBlockId(f) > 0);
    floraA.push(`${x}:${f}`);
  }
}
setWorldSeed(TEST_SEEDS[1]);
for (let x = -420; x <= -340; x += 2) {
  const clim = getGlobalClimate(x, -1300, 'summer', 8, 0.02);
  const f = getGroundFloraAt(x, 8, -1300, 'sc:grass_block', classifyBiome(clim, 8));
  if (f) {
    assert(getBlockId(f) > 0);
    floraB.push(`${x}:${f}`);
  }
}
assert.notStrictEqual(floraA.join('|'), floraB.join('|'), 'Distribuição espacial da flora rasteira deve variar entre seeds');
console.log('✔ PASS: 4. Vegetação mantém tipos nativos e varia posição, agrupamento e forma entre seeds');

// ------------------------------------------------------------------
// 5. Detalhes geológicos e cavernas variam de posição por detailSeed
// ------------------------------------------------------------------
const rocksA: string[] = [];
const rocksB: string[] = [];
const cavesA: number[] = [];
const cavesB: number[] = [];

setWorldSeed(TEST_SEEDS[0]);
for (let x = -600; x <= 600; x += 24) {
  const geo = getGlobalGeography(x, -1300);
  const surfY = Math.max(12, Math.round(calculatePhysicalTerrainHeight(x, -1300, geo)));
  rocksA.push(getGeologicalRock(x, 12, -1300, false, false));
  for (let wy = -38; wy <= -12; wy += 6) {
    cavesA.push(evaluateCaveAtPoint(x, wy, -1300, surfY, 0.5, 0.5, geo) !== null ? 1 : 0);
  }
}
setWorldSeed(TEST_SEEDS[1]);
for (let x = -600; x <= 600; x += 24) {
  const geo = getGlobalGeography(x, -1300);
  const surfY = Math.max(12, Math.round(calculatePhysicalTerrainHeight(x, -1300, geo)));
  rocksB.push(getGeologicalRock(x, 12, -1300, false, false));
  for (let wy = -38; wy <= -12; wy += 6) {
    cavesB.push(evaluateCaveAtPoint(x, wy, -1300, surfY, 0.5, 0.5, geo) !== null ? 1 : 0);
  }
}
assert.notStrictEqual(rocksA.join(','), rocksB.join(','), 'Afloramentos/estratos rochosos devem variar de posição entre seeds');
assert.notStrictEqual(cavesA.join(','), cavesB.join(','), 'Posição das cavernas deve variar entre seeds');

// Sanity check on kingdom field invariants
const kfCheckA = sampleKingdomFieldAt(-1580, -480);
setWorldSeed(TEST_SEEDS[0]);
const kfCheckB = sampleKingdomFieldAt(-1580, -480);
assert.strictEqual(kfCheckA.humidityBias, kfCheckB.humidityBias);

console.log('✔ PASS: 5. Detalhes geológicos e câmaras subterrâneas variam entre seeds sem criar blocos');
console.log('------------------------------------------------------------------');
console.log('TODOS OS TESTES DO SISTEMA DE SEEDS E CONTINENTE CANÔNICO PASSARAM!');
