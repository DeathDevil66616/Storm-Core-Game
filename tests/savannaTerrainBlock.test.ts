import assert from 'assert';
import { getBlockId, getBlock, BlockType, isFloraBlock } from '../src/world/BlockRegistry';
import { CATALOG_BIOMES } from '../src/world/biomeCatalog';
import { classifyBiome } from '../src/world/biomes';
import type { ClimateState } from '../src/world/climate';
import { isCustom3DModelBlock, isProceduralBotanicalBlock } from '../src/world/chunkWorker';

console.log('============================================================');
console.log('STORM CORE — TESTES DO BLOCO DE TERRENO DA SAVANA & ACACIA');
console.log('============================================================');

// 1. Verificação de Identificadores Canônicos
const grassId = getBlockId('sc:grass');
const grassBlockId = getBlockId('sc:grass_block');
const plainGrassId = getBlockId('grass');
const plainGrassBlockId = getBlockId('grass_block');

assert.strictEqual(grassId, BlockType.GRASS, 'sc:grass deve mapear estritamente para BlockType.GRASS (1)');
assert.strictEqual(grassBlockId, BlockType.GRASS, 'sc:grass_block deve mapear para BlockType.GRASS (1)');
assert.strictEqual(plainGrassId, BlockType.GRASS, 'grass deve mapear para BlockType.GRASS (1)');
assert.strictEqual(plainGrassBlockId, BlockType.GRASS, 'grass_block deve mapear para BlockType.GRASS (1)');
console.log('✔ PASS: 1. sc:grass, sc:grass_block, grass e grass_block mapeiam para BlockType.GRASS (ID 1)');

// 2. Verificação de Vegetação (Short Grass)
const shortGrassId = getBlockId('sc:short_grass');
const plainShortGrassId = getBlockId('short_grass');
assert.strictEqual(shortGrassId, BlockType.SHORT_GRASS, 'sc:short_grass deve mapear para BlockType.SHORT_GRASS (36)');
assert.strictEqual(plainShortGrassId, BlockType.SHORT_GRASS, 'short_grass deve mapear para BlockType.SHORT_GRASS (36)');
console.log('✔ PASS: 2. sc:short_grass e short_grass mapeiam para BlockType.SHORT_GRASS (ID 36)');

// 3. Verificação do Bloco de Cobertura de Grama Seca (Dry Grass Cover)
const dryCoverId = getBlockId('sc:dry_grass_cover');
assert.strictEqual(dryCoverId, 59, 'sc:dry_grass_cover deve resolver para ID 59');
console.log('✔ PASS: 3. sc:dry_grass_cover resolve para ID 59');

// 4. Verificação de que o bloco de cobertura do terreno NÃO é tratado como flora
assert.strictEqual(isFloraBlock(grassId), false, 'Grama básica não deve ser considerada flora');
assert.strictEqual(isCustom3DModelBlock(grassId), false, 'Grama básica não deve ser custom 3d model');
assert.strictEqual(isProceduralBotanicalBlock(grassId), false, 'Grama básica não deve ser procedural botanical');
console.log('✔ PASS: 4. Bloco de superfície de grama é um cubo sólido voxel (não flora / não invisível)');

// 5. Verificação da Classificação do Bioma Savana
const savannaBiomeDef = CATALOG_BIOMES.find(b => b.id === 'savanna');
assert(savannaBiomeDef, 'Bioma Savana deve existir no CATALOG_BIOMES');

const climateMock = {
  temperature: 0.76,
  humidity: 0.35,
  precipitation: 0.35,
  aridity: 0.5,
  waterAvailability: 0.35,
  elevation: 0.25,
  inlandDistance: 0.5,
  continentalness: 0.5,
  erosion: 0.3,
  weirdness: 0.1,
  slope: 0.05,
  isWetlandPotential: false,
  latitude: 0.2,
  baseTemperature: 0.76,
  coldStress: 0,
  mountainInfluence: 0,
  valleyInfluence: 0,
  worldX: 100,
  worldZ: 100,
};

const state = classifyBiome(climateMock as unknown as ClimateState, 20);
assert.strictEqual(state.biome, 'savanna', 'Clima quente/seco deve classificar como bioma savana');

const savannaSurfId = getBlockId(state.surfaceBlock);
assert.strictEqual(savannaSurfId, BlockType.GRASS, 'Bloco de superfície da savana deve ser um bloco de terreno sólido (ID 1)');
assert.strictEqual(isFloraBlock(savannaSurfId), false, 'Bloco de cobertura do terreno da savana não pode ser flora/invisível');
console.log('✔ PASS: 5. Terreno no bioma onde há árvores de acacia (savana) possui cobertura sólida e visível');

console.log('------------------------------------------------------------');
console.log('TODOS OS TESTES DE TERRENO DA SAVANA PASSARAM COM SUCESSO!');
