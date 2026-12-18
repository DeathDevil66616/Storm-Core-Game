import assert from 'assert';
import { getBlockId, getBlock } from '../src/world/BlockRegistry';
import {
  OVERWORLD_KINGDOMS,
  KINGDOM_RESOURCE_AUDIT,
  sampleKingdomFieldAt,
  getDominantKingdomAt,
  sampleDesertOasisInfluence,
  sampleValdemoraCenoteInfluence,
  isInsideKingdomClearZone,
  getKingdomBlockAt,
  type KingdomId,
} from '../src/world/OverworldKingdoms';
import { getGlobalClimate } from '../src/world/climate';
import { getGlobalGeography, calculatePhysicalTerrainHeight, hasCascadeWaterfallAt } from '../src/world/terrainGeography';
import { classifyBiome, resolveCoastalShoreSubstrate } from '../src/world/biomes';
import { getGeologicalRock, resolveSubmergedStratigraphy } from '../src/world/geology';
import { getTreeAt, getGroundFloraAt, getBambooStalkHeight } from '../src/world/vegetation';
import { getProceduralBlock } from '../src/world/procedural';
import { setWorldSeed } from '../src/world/seed';

setWorldSeed(1337);

console.log('==================================================================');
console.log('STORM CORE — TESTES GEOGRÁFICOS E AMBIENTAIS DOS 14 REINOS');
console.log('==================================================================');

// 1. Todos os 14 reinos existem e são alcançáveis em seu território âncora
assert.strictEqual(OVERWORLD_KINGDOMS.length, 14, 'Devem existir exatamente 14 reinos configurados');
const seenIds = new Set<KingdomId>();
for (const k of OVERWORLD_KINGDOMS) {
  assert(!seenIds.has(k.id), `ID duplicado encontrado: ${k.id}`);
  seenIds.add(k.id);

  // Procurar nas vizinhanças da âncora (compensando domain warping de ~320 blocos)
  let foundDominant = false;
  for (let dx = -360; dx <= 360 && !foundDominant; dx += 120) {
    for (let dz = -360; dz <= 360 && !foundDominant; dz += 120) {
      if (getDominantKingdomAt(k.anchorX + dx, k.anchorZ + dz).id === k.id) {
        foundDominant = true;
      }
    }
  }
  assert(foundDominant, `Reino ${k.name} (${k.id}) deve dominar sua região âncora`);
}
console.log('✔ PASS: 1. Todos os 14 reinos estão registrados, únicos e alcançáveis');

// 2. Tendência térmica contínua Norte -> Sul + resfriamento alpino por altitude
const fjell = OVERWORLD_KINGDOMS.find(k => k.id === 'fjellheim')!;
const zlat = OVERWORLD_KINGDOMS.find(k => k.id === 'zlatogor')!;
const eisen = OVERWORLD_KINGDOMS.find(k => k.id === 'eisenwald')!;
const auri = OVERWORLD_KINGDOMS.find(k => k.id === 'auriverde')!;
const dar = OVERWORLD_KINGDOMS.find(k => k.id === 'dar_al_nur')!;

const cFjell = getGlobalClimate(fjell.anchorX, fjell.anchorZ, 'summer', 12, 0.05);
const cZlat = getGlobalClimate(zlat.anchorX, zlat.anchorZ, 'summer', 12, 0.05);
const cEisen = getGlobalClimate(eisen.anchorX, eisen.anchorZ, 'summer', 12, 0.05);
const cAuri = getGlobalClimate(auri.anchorX, auri.anchorZ, 'summer', 12, 0.05);
const cDar = getGlobalClimate(dar.anchorX, dar.anchorZ, 'summer', 12, 0.05);

assert(
  cZlat.baseTemperatureCelsius < cEisen.baseTemperatureCelsius &&
  cFjell.baseTemperatureCelsius < cEisen.baseTemperatureCelsius,
  'Reinos do Norte (Zlatogor/Fjellheim) devem ser mais frios que o Centro-Norte (Eisenwald)'
);
assert(
  cEisen.baseTemperatureCelsius < cAuri.baseTemperatureCelsius &&
  cAuri.baseTemperatureCelsius < cDar.baseTemperatureCelsius,
  'Gradiente térmico deve aquecer continuamente do Centro-Norte para o Centro-Sul e Extremo Sul'
);

// Resfriamento alpino na mesma coordenada (terras altas vs terras baixas)
const lowMountain = getGlobalClimate(fjell.anchorX, fjell.anchorZ, 'summer', 8, 0.05);
const highPeak = getGlobalClimate(fjell.anchorX, fjell.anchorZ, 'summer', 140, 0.25);
assert(
  highPeak.temperatureCelsius < lowMountain.temperatureCelsius - 12,
  'Picos montanhosos elevados devem ser significativamente mais frios que terras baixas ao redor'
);
console.log('✔ PASS: 2. Gradiente Norte-Sul contínuo e resfriamento por altitude validados');

// 3. Continuidade territorial sem fronteiras artificiais ou saltos bruscos
const midX = Math.round((fjell.anchorX + eisen.anchorX) * 0.5);
const midZ = Math.round((fjell.anchorZ + eisen.anchorZ) * 0.5);
const kfA = sampleKingdomFieldAt(midX, midZ);
const kfB = sampleKingdomFieldAt(midX + 16, midZ + 16);
assert(Math.abs(kfA.tempOffsetCelsius - kfB.tempOffsetCelsius) < 0.25, 'Transição térmica regional deve ser suave');
assert(Math.abs(kfA.mountainMult - kfB.mountainMult) < 0.08, 'Transição de relevo regional deve ser suave');
assert(Math.abs(kfA.humidityBias - kfB.humidityBias) < 0.05, 'Transição de umidade regional deve ser suave');
assert.strictEqual(isInsideKingdomClearZone(eisen.anchorX, eisen.anchorZ), false, 'Sem zonas artificiais planas/limpas');
assert.strictEqual(getKingdomBlockAt(eisen.anchorX, 20, eisen.anchorZ), -1, 'Sem estruturas/muralhas artificiais de reino');
console.log('✔ PASS: 3. Transições territoriais suaves e zero fronteiras/construções artificiais');

// 4. Especializações geográficas, geológicas e minerais
const valdeoro = OVERWORLD_KINGDOMS.find(k => k.id === 'valdeoro')!;
const surya = OVERWORLD_KINGDOMS.find(k => k.id === 'suryagarh')!;
const kfEisen = sampleKingdomFieldAt(eisen.anchorX, eisen.anchorZ);
const kfValdeoro = sampleKingdomFieldAt(valdeoro.anchorX, valdeoro.anchorZ);
const kfZlat = sampleKingdomFieldAt(zlat.anchorX, zlat.anchorZ);
const kfSurya = sampleKingdomFieldAt(surya.anchorX, surya.anchorZ);

assert(kfEisen.goldMult > 1.5, 'Eisenwald deve possuir forte vocação de depósitos de ouro');
assert(kfValdeoro.goldMult > 1.35, 'Valdeoro deve possuir forte vocação aurífera');
assert(kfZlat.ironSilverMult > 1.35, 'Zlatogor deve possuir elevada presença de minerais metálicos');
assert(kfSurya.gemstoneMult > 1.75, 'Suryagarh deve possuir forte riqueza em pedras preciosas');

// Estratigrafia aluvial rica em argila/sedimento em rios de Suryagarh vs cascalho em Fjellheim
const suryaRiver = resolveSubmergedStratigraphy(surya.anchorX, surya.anchorZ, -3, 0.04, false, 0.65, 0.0);
assert(
  suryaRiver.surfaceBlock === 'sc:clay' || suryaRiver.surfaceBlock === 'sc:river_silt',
  'Rios de Suryagarh devem depositar argila e silte aluvial'
);
const fjellRiver = resolveSubmergedStratigraphy(fjell.anchorX, fjell.anchorZ, -2, 0.16, false, 0.65, 0.0);
assert(
  fjellRiver.surfaceBlock === 'sc:river_gravel' || fjellRiver.surfaceBlock === 'sc:river_stone',
  'Rios de degelo/montanha em Fjellheim devem possuir cascalho/pedra fluvial'
);
console.log('✔ PASS: 4. Perfis minerais, geológicos e hidrográficos diferenciados por região');

// 5. Oásis naturais em Dar al-Nur e distribuição de flora/árvores já existentes
let foundOasisCenter: { x: number; z: number; inf: number } | null = null;
for (let x = dar.anchorX - 450; x <= dar.anchorX + 450 && !foundOasisCenter; x += 12) {
  for (let z = dar.anchorZ - 450; z <= dar.anchorZ + 450 && !foundOasisCenter; z += 12) {
    const inf = sampleDesertOasisInfluence(x, z);
    if (inf > 0.55) {
      foundOasisCenter = { x, z, inf };
    }
  }
}
assert(foundOasisCenter !== null, 'Dar al-Nur deve gerar oásis naturais distribuídos pelo deserto');

// Verifica bacia de água e borda fértil com palmeira no oásis encontrado
const geoOasisCenter = getGlobalGeography(foundOasisCenter!.x, foundOasisCenter!.z);
const hOasisCenter = calculatePhysicalTerrainHeight(foundOasisCenter!.x, foundOasisCenter!.z, geoOasisCenter);
assert(hOasisCenter < 0.0, 'Centro do oásis em Dar al-Nur deve aflorar o lençol freático abaixo do nível do mar');

let foundOasisPalm = false;
for (let dx = -30; dx <= 30 && !foundOasisPalm; dx++) {
  for (let dz = -30; dz <= 30 && !foundOasisPalm; dz++) {
    const px = foundOasisCenter!.x + dx;
    const pz = foundOasisCenter!.z + dz;
    const inf = sampleDesertOasisInfluence(px, pz);
    if (inf <= 0.12 || inf > 0.46) continue;
    const g = getGlobalGeography(px, pz);
    const clim = getGlobalClimate(px, pz, 'summer', 3, 0.05, g);
    const b = classifyBiome(clim, 3);
    const tree = getTreeAt(px, 3, pz, b);
    if (tree && tree.voxels.some(v => v.block === 'sc:palm_log' || v.block === 'sc:jungle_log')) {
      foundOasisPalm = true;
    }
  }
}
assert(foundOasisPalm, 'Margens férteis dos oásis de Dar al-Nur devem gerar palmeiras existentes');

// Verifica presença de bambuzais existentes em Yunling/Tsukishiro e colmo multi-bloco (3..5)
let foundBamboo = false;
for (let x = 1000; x <= 1850 && !foundBamboo; x += 3) {
  for (let z = -520; z <= -80 && !foundBamboo; z += 3) {
    const clim = getGlobalClimate(x, z, 'summer', 16, 0.08);
    clim.humidity = Math.max(clim.humidity, 0.62);
    const b = classifyBiome(clim, 16);
    const flora = getGroundFloraAt(x, 16, z, 'sc:grass_block', b);
    if (flora === 'sc:bamboo') {
      const stalkH = getBambooStalkHeight(x, z);
      assert(stalkH >= 3 && stalkH <= 5, `Bambu deve crescer entre 3 e 5 blocos (obtido ${stalkH})`);
      foundBamboo = true;
    }
  }
}
assert(foundBamboo, 'Yunling e Tsukishiro devem distribuir o bloco sc:bamboo existente nos vales úmidos');
console.log('✔ PASS: 5. Oásis em Dar al-Nur e flora existente (bambu multi-bloco/palmeira) validados');

// 6. Auditoria estrita: ZERO novos blocos criados e ausência de itens registrada
const allUsedBlocks = [
  ...KINGDOM_RESOURCE_AUDIT.existingBlocksUsed.soilsAndSands,
  ...KINGDOM_RESOURCE_AUDIT.existingBlocksUsed.rocksAndOres,
];
for (const blockIdStr of allUsedBlocks) {
  const numId = getBlockId(blockIdStr);
  const def = getBlock(blockIdStr);
  assert(numId > 0 && def !== undefined, `Bloco auditado deve pré-existir no catálogo: ${blockIdStr}`);
}
for (const floraIdStr of ['sc:bamboo', 'sc:cactus', 'sc:sugar_cane', 'sc:dead_bush', 'sc:fern', 'sc:poppy', 'sc:dandelion', 'sc:sunflower', 'sc:cornflower', 'sc:allium']) {
  const numId = getBlockId(floraIdStr);
  assert(numId > 0, `Flora auditada deve pré-existir no BlockRegistry: ${floraIdStr}`);
}

// Verifica amostras de rocha em todos os reinos
for (const k of OVERWORLD_KINGDOMS) {
  const rock = getGeologicalRock(k.anchorX, 15, k.anchorZ, k.id === 'dar_al_nur', k.id === 'valdemora');
  assert(getBlockId(rock) > 0, `Rocha retornada para ${k.name} (${rock}) deve existir no BlockRegistry`);
}

assert(
  KINGDOM_RESOURCE_AUDIT.absentCatalogElements.length >= 4,
  'Auditoria deve registrar explicitamente elementos ausentes sem criar substitutos artificiais'
);
console.log('✔ PASS: 6. Zero novos blocos criados; todos os identificadores pré-existem no catálogo');

// 7. Ambientação dos 14 reinos: madeiras nativas distintas, cenotes de Valdemora, cascatas e litorais regionais
function sampleLogsInRegion(cx: number, cz: number, radius: number): Set<string> {
  const logs = new Set<string>();
  for (let dx = -radius; dx <= radius; dx += 5) {
    for (let dz = -radius; dz <= radius; dz += 5) {
      for (let ox = 0; ox < 5; ox++) {
        for (let oz = 0; oz < 5; oz++) {
          const wx = cx + dx + ox;
          const wz = cz + dz + oz;
          const g = getGlobalGeography(wx, wz);
          const h = Math.round(calculatePhysicalTerrainHeight(wx, wz, g));
          if (h < 1) continue;
          const clim = getGlobalClimate(wx, wz, 'summer', h, g.terrainPotential, g);
          const b = classifyBiome(clim, h);
          const tree = getTreeAt(wx, h, wz, b);
          if (tree) {
            for (const v of tree.voxels) {
              if (v.block.endsWith('_log')) logs.add(v.block);
            }
          }
        }
      }
    }
  }
  return logs;
}

const tsukishiroLogs = sampleLogsInRegion(2180, -320, 45);
assert(
  tsukishiroLogs.has('sc:maple_log') || tsukishiroLogs.has('sc:cherry_log') || tsukishiroLogs.has('sc:cedar_log'),
  `Tsukishiro deve gerar espécies japonesas nativas (encontrado: ${Array.from(tsukishiroLogs).join(',')})`
);

const bellacorteLogs = sampleLogsInRegion(-820, 1280, 45);
assert(
  bellacorteLogs.has('sc:olive_log') || bellacorteLogs.has('sc:cypress_log') || bellacorteLogs.has('sc:cork_oak_log'),
  `Bellacorte deve gerar espécies mediterrâneas nativas (encontrado: ${Array.from(bellacorteLogs).join(',')})`
);

const auriLogs = sampleLogsInRegion(640, 820, 45);
assert(
  auriLogs.has('sc:kapok_log') || auriLogs.has('sc:mahogany_log') || auriLogs.has('sc:palm_log') || auriLogs.has('sc:jungle_log'),
  `Auriverde deve gerar gigantes e madeiras tropicais nativas (encontrado: ${Array.from(auriLogs).join(',')})`
);

// Valdemora karst cenotes
const valdemora = OVERWORLD_KINGDOMS.find(k => k.id === 'valdemora')!;
let foundCenote = false;
for (let x = valdemora.anchorX - 500; x <= valdemora.anchorX + 500 && !foundCenote; x += 12) {
  for (let z = valdemora.anchorZ - 500; z <= valdemora.anchorZ + 500 && !foundCenote; z += 12) {
    if (sampleValdemoraCenoteInfluence(x, z) > 0.55) {
      const geoC = getGlobalGeography(x, z);
      const hC = calculatePhysicalTerrainHeight(x, z, geoC);
      if (hC < 0) foundCenote = true;
    }
  }
}
assert(foundCenote, 'Valdemora deve gerar cenotes cársticos naturais com água subterrânea aflorada');

// Litorais regionais diferenciados
const fjellShore = resolveCoastalShoreSubstrate(-260, -3250, 0.0);
assert.strictEqual(fjellShore.surfaceBlock, 'sc:beach_gravel', 'Costa norte de Fjellheim deve usar cascalho/seixo costeiro');
const bellaShore = resolveCoastalShoreSubstrate(-780, 1750, 0.0);
assert(
  bellaShore.surfaceBlock === 'sc:white_sand' || bellaShore.surfaceBlock === 'sc:sand',
  `Costa ensolarada de Bellacorte deve usar areia clara (obtido: ${bellaShore.surfaceBlock})`
);

// Cascata em escarpa úmida + verificação procedural de consistência
const yunlingGeo = getGlobalGeography(920, -340);
assert.strictEqual(
  hasCascadeWaterfallAt(920, -340, 32, 0.44, { ...yunlingGeo, isOcean: false, valleyInfluence: 0.62, riverInfluence: 0.42 }, 0.72),
  true,
  'Escarpas de drenagem úmidas devem gerar cascatas d\'água'
);

// Westhaven gradiente ciliar (planície aberta vs mata ribeirinha)
const westRiverClim = getGlobalClimate(-1580, -480, 'summer', 6, 0.04, { ...getGlobalGeography(-1580, -480), riverInfluence: 0.65 });
const westPlainClim = getGlobalClimate(-1580, -480, 'summer', 6, 0.04, { ...getGlobalGeography(-1580, -480), riverInfluence: 0.02 });
const bRiver = classifyBiome(westRiverClim, 6);
const bPlain = classifyBiome(westPlainClim, 6);
assert(
  bRiver.treeDensity > bPlain.treeDensity,
  `Westhaven deve concentrar árvores nos rios (${bRiver.treeDensity.toFixed(3)}) mais do que nas planícies abertas (${bPlain.treeDensity.toFixed(3)})`
);

// Checa consistência de geração procedural sem erros em uma amostra de solo e flora
const sampleProcBlk = getProceduralBlock(920, 12, -340, 'summer');
assert(typeof sampleProcBlk === 'string' && sampleProcBlk.startsWith('sc:'));

console.log('✔ PASS: 7. Ambientação dos 14 reinos (madeiras nativas, cenotes, cascatas, costas e rios) validada');
console.log('------------------------------------------------------------------');
console.log('TODOS OS TESTES GEOGRÁFICOS DOS 14 REINOS PASSARAM COM SUCESSO!');
