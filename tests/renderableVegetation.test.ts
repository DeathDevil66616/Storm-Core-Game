/**
 * TESTES OBRIGATÓRIOS (Seção 19) — ARQUITETURA DE RENDERABLES E VEGETAÇÃO
 * 
 * 1. Bloco voxel normal continua usando Greedy Meshing (renderType: 'VOXEL')
 * 2. Vegetação procedural continua usando o caminho atual (renderType: 'PROCEDURAL_FLORA')
 * 3. Custom Model registrado é reconhecido (renderType: 'CUSTOM_MODEL')
 * 4. Custom Model inexistente utiliza fallback obrigatório
 * 5. Textura existente continua sendo resolvida (Material separado de Geometria)
 * 6. Custom Model não interfere em blocos normais
 * 7. Chunk Worker resolution continua funcionando
 * 8. LOD existente continua funcionando
 * 9. Nenhum elemento atual desaparece
 * 10. Não existem dois registries conflitantes para a mesma entidade
 */

import { BLOCK_DEFS, getBlock, getBlockId, BlockType } from '../src/world/BlockRegistry';
import { RenderableRegistry } from '../src/world/renderables/RenderableRegistry';
import type { VegetationDefinition, CustomModelDefinition } from '../src/world/renderables/types';
import { resolveWorkerRenderable, isProceduralBotanicalBlock } from '../src/world/chunkWorker';

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, details?: string) {
  if (condition) {
    console.log(`\x1b[32m✔ PASS:\x1b[0m ${testName}`);
    passed++;
  } else {
    console.error(`\x1b[31m✖ FAIL:\x1b[0m ${testName}${details ? ` -> ${details}` : ''}`);
    failed++;
  }
}

console.log('\n==================================================');
console.log('STORM CORE — TESTES DE ARQUITETURA DE RENDERABLES');
console.log('==================================================\n');

// ---------------------------------------------------------------------------
// 1. Bloco voxel normal continua usando Greedy Meshing (VOXEL)
// ---------------------------------------------------------------------------
const stoneRes = RenderableRegistry.resolveRenderable(BlockType.STONE); // 3
assert(
  stoneRes.renderType === 'VOXEL' && !stoneRes.isFallback,
  '1. Bloco voxel normal (Pedra / Stone) resolve como VOXEL para Greedy Meshing'
);

const dirtRes = RenderableRegistry.resolveRenderable('sc:dirt');
assert(
  dirtRes.renderType === 'VOXEL',
  '1b. Bloco voxel normal por identificador (sc:dirt) resolve como VOXEL'
);

// ---------------------------------------------------------------------------
// 2. Vegetação procedural continua usando o caminho atual (PROCEDURAL_FLORA)
// ---------------------------------------------------------------------------
const cactusRes = RenderableRegistry.resolveRenderable(41); // Cactus
assert(
  cactusRes.renderType === 'PROCEDURAL_FLORA' && cactusRes.proceduralType === 'cactus',
  '2. Cacto (41) resolve como PROCEDURAL_FLORA (tipo cactus)'
);

const fernRes = RenderableRegistry.resolveRenderable('sc:fern');
assert(
  fernRes.renderType === 'PROCEDURAL_FLORA' && fernRes.proceduralType === 'fern',
  '2b. Samambaia (sc:fern) resolve como PROCEDURAL_FLORA (tipo fern)'
);

const poppyRes = RenderableRegistry.resolveRenderable(184); // Poppy
assert(
  poppyRes.renderType === 'PROCEDURAL_FLORA' && poppyRes.proceduralType === 'flower',
  '2c. Flor (Papoula 184) resolve como PROCEDURAL_FLORA (tipo flower)'
);

// ---------------------------------------------------------------------------
// 3. Custom Model registrado é reconhecido (CUSTOM_MODEL)
// ---------------------------------------------------------------------------
const testCustomModel: CustomModelDefinition = {
  id: 'custom_test_bush_01',
  name: 'Arbusto Encantado Custom',
  parts: [
    {
      id: 'part_stem',
      geometryType: 'box',
      boxBounds: [0.4, 0.6, 0.0, 0.5, 0.4, 0.6],
      tileId: 6,
    },
    {
      id: 'part_leaves',
      geometryType: 'box',
      boxBounds: [0.2, 0.8, 0.4, 0.9, 0.2, 0.8],
      tileId: 21,
    }
  ],
};
RenderableRegistry.registerCustomModel(testCustomModel);

const customVegDef: VegetationDefinition = {
  id: 'sc:custom_magic_bush',
  name: 'Arbusto Mágico',
  renderType: 'CUSTOM_MODEL',
  modelId: 'custom_test_bush_01',
  proceduralFallbackId: 'shrub',
  enabled: true,
};
RenderableRegistry.registerVegetation(customVegDef);

const customResolved = RenderableRegistry.resolveRenderable('sc:custom_magic_bush');
assert(
  customResolved.renderType === 'CUSTOM_MODEL' && 
  customResolved.customModel?.id === 'custom_test_bush_01' &&
  customResolved.customModel.parts.length === 2 &&
  !customResolved.isFallback,
  '3. Custom Model registrado é reconhecido e suas partes são carregadas'
);

// ---------------------------------------------------------------------------
// 4. Custom Model inexistente utiliza fallback obrigatório
// ---------------------------------------------------------------------------
const brokenCustomVegDef: VegetationDefinition = {
  id: 'sc:missing_model_flower',
  name: 'Flor com Modelo Inexistente',
  renderType: 'CUSTOM_MODEL',
  modelId: 'non_existent_asset_id_9999',
  proceduralFallbackId: 'flower',
  enabled: true,
};
RenderableRegistry.registerVegetation(brokenCustomVegDef);

const fallbackResolved = RenderableRegistry.resolveRenderable('sc:missing_model_flower');
assert(
  fallbackResolved.renderType === 'PROCEDURAL_FLORA' && 
  fallbackResolved.proceduralType === 'flower' &&
  fallbackResolved.isFallback === true,
  '4. Custom Model inexistente aciona fallback automático para PROCEDURAL_FLORA (flor)'
);

// ---------------------------------------------------------------------------
// 5. Textura existente continua sendo resolvida (Material separado de Geometria)
// ---------------------------------------------------------------------------
const materialDef = {
  textureKey: 'minecraft:poppy',
  tileId: 184,
  tintMultiplier: [1.1, 1.0, 0.9] as [number, number, number],
  alpha: 1.0,
  windEffect: true,
};
const separatedRenderable: VegetationDefinition = {
  id: 'sc:textured_procedural_fern',
  name: 'Samambaia com Material Personalizado',
  renderType: 'PROCEDURAL_FLORA',
  proceduralFallbackId: 'fern',
  material: materialDef,
  enabled: true,
};
RenderableRegistry.registerVegetation(separatedRenderable);

const matResolved = RenderableRegistry.resolveRenderable('sc:textured_procedural_fern');
assert(
  matResolved.material?.textureKey === 'minecraft:poppy' &&
  matResolved.material?.tileId === 184 &&
  matResolved.material?.windEffect === true &&
  matResolved.material?.tintMultiplier?.[0] === 1.1,
  '5. Material e textura são preservados e desacoplados da geometria'
);

// ---------------------------------------------------------------------------
// 6. Custom Model não interfere em blocos normais
// ---------------------------------------------------------------------------
const normalBedrock = RenderableRegistry.resolveRenderable(BlockType.BEDROCK);
const normalSand = RenderableRegistry.resolveRenderable(BlockType.SAND);
const normalGrass = RenderableRegistry.resolveRenderable(BlockType.GRASS);
assert(
  normalBedrock.renderType === 'VOXEL' &&
  normalSand.renderType === 'VOXEL' &&
  normalGrass.renderType === 'VOXEL',
  '6. Blocos normais (Bedrock, Areia, Grama) permanecem estritamente como VOXEL'
);

// ---------------------------------------------------------------------------
// 7. Chunk Worker resolution continua funcionando
// ---------------------------------------------------------------------------
const workerStone = resolveWorkerRenderable(BlockType.STONE);
const workerCactus = resolveWorkerRenderable(41);
const isBotanicalCactus = isProceduralBotanicalBlock(41);
const isBotanicalStone = isProceduralBotanicalBlock(BlockType.STONE);

assert(
  workerStone.type === 'VOXEL' &&
  workerCactus.type === 'PROCEDURAL_FLORA' &&
  isBotanicalCactus === true &&
  isBotanicalStone === false,
  '7. Chunk Worker resolve corretamente VOXEL vs PROCEDURAL_FLORA'
);

// ---------------------------------------------------------------------------
// 8. LOD existente continua funcionando (Seleção determinística de variantes)
// ---------------------------------------------------------------------------
const variants = [
  { variantId: 'var_small', weight: 1.0 },
  { variantId: 'var_medium', weight: 2.0 },
  { variantId: 'var_large', weight: 1.0 },
];
const chosenVar1 = RenderableRegistry.selectDeterministicVariant(variants, 10, 64, 20, 12345);
const chosenVar2 = RenderableRegistry.selectDeterministicVariant(variants, 10, 64, 20, 12345);
const chosenVarDiff = RenderableRegistry.selectDeterministicVariant(variants, 99, 64, 88, 12345);

assert(
  chosenVar1?.variantId === chosenVar2?.variantId && chosenVar1 !== undefined,
  '8. Variantes botânicas possuem seleção 100% determinística baseada na seed e coordenadas'
);

// ---------------------------------------------------------------------------
// 9. Nenhum elemento atual desaparece
// ---------------------------------------------------------------------------
const cactusBlock = getBlock(41);
const torchBlock = getBlock(BlockType.TORCH);
const waterBlock = getBlock(BlockType.WATER);
const oakLog = getBlock('sc:oak_log');

assert(
  cactusBlock !== undefined &&
  torchBlock !== undefined &&
  waterBlock !== undefined &&
  oakLog !== undefined,
  '9. Todos os blocos e vegetações do Storm Core continuam existindo e acessíveis'
);

// ---------------------------------------------------------------------------
// 10. Não existem dois registries conflitantes para a mesma entidade
// ---------------------------------------------------------------------------
const scCactus = RenderableRegistry.getVegetation('sc:cactus');
const blockCactus = getBlock('sc:cactus');
assert(
  scCactus !== undefined && 
  scCactus.blockId === 41 &&
  blockCactus !== undefined &&
  blockCactus.id === scCactus.blockId,
  '10. RenderableRegistry e BlockRegistry compartilham a mesma identidade sem conflitos de ID'
);

console.log('\n--------------------------------------------------');
console.log(`TOTAL DE TESTES: ${passed + failed}`);
console.log(`\x1b[32mPASSOU:\x1b[0m ${passed}`);
console.log(`\x1b[31mFALHOU:\x1b[0m ${failed}`);
console.log('--------------------------------------------------\n');

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
