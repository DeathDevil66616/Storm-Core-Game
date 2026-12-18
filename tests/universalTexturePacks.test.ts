/**
 * STORM CORE ENGINE — UNIVERSAL TEXTURE SYSTEM TESTS
 * MINECRAFT JAVA EDITION + MINECRAFT BEDROCK EDITION COEXISTENCE SUITE
 */

import { BedrockTextureInterpreter } from '../src/world/texturePacks/interpreters/BedrockTextureInterpreter';
import { JavaTextureInterpreter } from '../src/world/texturePacks/interpreters/JavaTextureInterpreter';
import { MinecraftTextureResolver } from '../src/world/texturePacks/MinecraftTextureResolver';
import { MinecraftIdentifierTranslator } from '../src/world/texturePacks/MinecraftIdentifierTranslator';
import { TextureAssetImporter } from '../src/world/texturePacks/TextureAssetImporter';
import { UniversalRuntimeRegistry } from '../src/world/content/UniversalRuntimeRegistry';
import type { 
  RawTexturePackAnalysis, 
  DetectedResource, 
  BedrockTerrainTextureFile, 
  BedrockBlocksFile, 
  BedrockFlipbookEntry 
} from '../src/world/texturePacks/types';

console.log('================================================================');
console.log('STORM CORE — TESTES DO SISTEMA UNIVERSAL DE TEXTURAS (JAVA + BEDROCK)');
console.log('================================================================');

let passedTests = 0;
let totalTests = 0;

function assert(condition: boolean, desc: string): void {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`\x1b[32m✔ PASS:\x1b[0m ${desc}`);
  } else {
    console.error(`\x1b[31m✖ FAIL:\x1b[0m ${desc}`);
  }
}

// ============================================================================
// 1. BEDROCK TEXTURE INTERPRETER
// ============================================================================
console.log('\n--- 1. TESTES BEDROCK TEXTURE INTERPRETER ---');

const mockBedrockTerrain: BedrockTerrainTextureFile = {
  resource_pack_name: 'test_bedrock_pack',
  texture_name: 'atlas.terrain',
  padding: 8,
  num_mip_levels: 4,
  texture_data: {
    stone: {
      textures: 'textures/blocks/stone'
    },
    dirt: {
      textures: [
        { path: 'textures/blocks/dirt', weight: 10 },
        { path: 'textures/blocks/dirt_coarse', weight: 2 }
      ]
    },
    water_flow: {
      textures: 'textures/blocks/water_flow'
    }
  }
};

const terrainParsed = BedrockTextureInterpreter.parseTerrainTexture(mockBedrockTerrain);
assert(terrainParsed.keyToPaths.has('stone'), '1.1 Bedrock interpreta texture_data de string simples (stone)');
assert(terrainParsed.keyToPaths.get('dirt')?.length === 2, '1.2 Bedrock interpreta variantes ponderadas de textura (dirt)');
assert(terrainParsed.keyToVariants.get('dirt')?.[0].weight === 10, '1.3 Bedrock preserva pesos originais de variantes');

const mockBedrockBlocks: BedrockBlocksFile = {
  stone: {
    textures: 'stone',
    sound: 'stone'
  },
  grass: {
    textures: {
      up: 'grass_top',
      down: 'dirt',
      side: 'grass_side',
      north: 'grass_side',
      south: 'grass_side',
      east: 'grass_side',
      west: 'grass_side'
    },
    sound: 'grass'
  },
  custom_furnace: {
    textures: {
      up: 'furnace_top',
      down: 'stone',
      north: 'furnace_front_on',
      south: 'furnace_side',
      east: 'furnace_side',
      west: 'furnace_side'
    }
  }
};

const blocksParsed = BedrockTextureInterpreter.parseBlocksJson(mockBedrockBlocks);
assert(blocksParsed.has('grass'), '1.4 Bedrock interpreta blocks.json multi-faces');
assert(blocksParsed.get('grass')?.faces.up === 'grass_top', '1.5 Bedrock preserva face up');
assert(blocksParsed.get('grass')?.faces.down === 'dirt', '1.6 Bedrock preserva face down');
assert(blocksParsed.get('custom_furnace')?.faces.north === 'furnace_front_on', '1.7 Bedrock preserva face cardinal north sem reduzir forçadamente para side');

const mockBedrockFlipbooks: BedrockFlipbookEntry[] = [
  {
    flipbook_texture: 'textures/blocks/water_flow',
    atlas_tile: 'water_flow',
    ticks_per_frame: 3,
    frames: [0, 1, 2, 3, 4],
    blend_frames: true
  }
];

const flipbooksParsed = BedrockTextureInterpreter.parseFlipbooks(mockBedrockFlipbooks);
assert(flipbooksParsed.has('textures/blocks/water_flow'), '1.8 Bedrock flipbook registrado por caminho');
assert(flipbooksParsed.get('textures/blocks/water_flow')?.ticksPerFrame === 3, '1.9 Bedrock flipbook preserva ticks_per_frame');
assert(flipbooksParsed.get('textures/blocks/water_flow')?.blendFrames === true, '1.10 Bedrock flipbook preserva blend_frames');

// ============================================================================
// 2. JAVA TEXTURE INTERPRETER
// ============================================================================
console.log('\n--- 2. TESTES JAVA TEXTURE INTERPRETER ---');

const mockPackMcmeta = JSON.stringify({
  pack: {
    pack_format: 15,
    description: 'Faithful Java 128x HD Pack',
    supported_formats: [15, 20]
  }
});

const packMeta = JavaTextureInterpreter.parsePackMcmeta(mockPackMcmeta);
assert(packMeta.packFormat === 15, '2.1 Java interpreta pack_format do pack.mcmeta');
assert(packMeta.description === 'Faithful Java 128x HD Pack', '2.2 Java interpreta description do pack.mcmeta');

const javaStonePath = 'assets/minecraft/textures/block/stone.png';
const parsedStonePath = JavaTextureInterpreter.parseResourcePath(javaStonePath);
assert(parsedStonePath.isJavaAsset === true, '2.3 Java reconhece caminho canônico assets/...');
assert(parsedStonePath.namespace === 'minecraft', '2.4 Java extrai namespace correto');
assert(parsedStonePath.category === 'block', '2.5 Java extrai categoria block');
assert(parsedStonePath.resourceLocation === 'minecraft:block/stone', '2.6 Java constrói Resource Location padrão');

// Teste de namespace customizado Java
const javaCustomModPath = 'assets/mysticmods/textures/item/ruby_wand.png';
const parsedCustomMod = JavaTextureInterpreter.parseResourcePath(javaCustomModPath);
assert(parsedCustomMod.namespace === 'mysticmods', '2.7 Java suporta namespaces customizados (mysticmods)');
assert(parsedCustomMod.category === 'item', '2.8 Java reconhece categoria item');
assert(parsedCustomMod.resourceLocation === 'mysticmods:item/ruby_wand', '2.9 Java preserva Resource Location de mods externos');

// Teste de categorias completas do Java
const categoriesToCheck = [
  { path: 'assets/minecraft/textures/entity/zombie/zombie.png', cat: 'entity' },
  { path: 'assets/minecraft/textures/particle/flame.png', cat: 'particle' },
  { path: 'assets/minecraft/textures/environment/sun.png', cat: 'environment' },
  { path: 'assets/minecraft/textures/gui/widgets.png', cat: 'gui' },
  { path: 'assets/minecraft/textures/font/ascii.png', cat: 'font' },
  { path: 'assets/minecraft/textures/painting/paintings_kristoffer_zetterstrand.png', cat: 'painting' },
];

for (const check of categoriesToCheck) {
  const res = JavaTextureInterpreter.parseResourcePath(check.path);
  assert(res.category === check.cat, `2.10 Java reconhece categoria ${check.cat}`);
}

// Teste de .png.mcmeta de animação
const mockJavaMcmeta = JSON.stringify({
  animation: {
    frametime: 2,
    interpolate: true,
    frames: [0, 1, 2, 3]
  }
});

const parsedAnimMcmeta = JavaTextureInterpreter.parseMcmeta(mockJavaMcmeta, 128, 512);
assert(parsedAnimMcmeta.isAnimated === true, '2.11 Java detecta textura animada via .png.mcmeta');
assert(parsedAnimMcmeta.animationMeta?.frameTime === 2, '2.12 Java extrai frametime da animação');
assert(parsedAnimMcmeta.animationMeta?.interpolate === true, '2.13 Java extrai interpolação da animação');
assert(parsedAnimMcmeta.animationMeta?.frameCount === 4, '2.14 Java calcula frameCount correto baseado em altura/largura');

// ============================================================================
// 3. COEXISTÊNCIA E RESOLUÇÃO UNIVERSAL (JAVA + BEDROCK JUNTOS)
// ============================================================================
console.log('\n--- 3. TESTES DE COEXISTÊNCIA & RESOLUÇÃO UNIVERSAL ---');

// Pacote misto simulado com recursos Bedrock e Java
const mockDetectedResources: DetectedResource[] = [
  // Recurso Bedrock: pedra 128x128
  {
    path: 'textures/blocks/stone.png',
    filename: 'stone.png',
    extension: 'png',
    category: 'block',
    size: 2048,
    dataUrl: 'data:image/png;base64,mockStoneBedrockData',
    resolution: { width: 128, height: 128 }
  },
  // Recurso Bedrock: grama topo
  {
    path: 'textures/blocks/grass_top.png',
    filename: 'grass_top.png',
    extension: 'png',
    category: 'block',
    size: 2048,
    dataUrl: 'data:image/png;base64,mockGrassTopBedrock',
    resolution: { width: 128, height: 128 }
  },
  // Recurso Bedrock: terra
  {
    path: 'textures/blocks/dirt.png',
    filename: 'dirt.png',
    extension: 'png',
    category: 'block',
    size: 2048,
    dataUrl: 'data:image/png;base64,mockDirtBedrock',
    resolution: { width: 128, height: 128 }
  },
  // Recurso Bedrock: grama lateral
  {
    path: 'textures/blocks/grass_side.png',
    filename: 'grass_side.png',
    extension: 'png',
    category: 'block',
    size: 2048,
    dataUrl: 'data:image/png;base64,mockGrassSideBedrock',
    resolution: { width: 128, height: 128 }
  },
  // Recurso Java: carvalho animado 256x256
  {
    path: 'assets/minecraft/textures/block/oak_log.png',
    filename: 'oak_log.png',
    extension: 'png',
    category: 'block',
    size: 4096,
    dataUrl: 'data:image/png;base64,mockOakLogJavaData',
    resolution: { width: 256, height: 256 }
  },
  {
    path: 'assets/minecraft/textures/block/oak_log_top.png',
    filename: 'oak_log_top.png',
    extension: 'png',
    category: 'block',
    size: 4096,
    dataUrl: 'data:image/png;base64,mockOakLogTopJavaData',
    resolution: { width: 256, height: 256 }
  },
  // Recurso Java: espada de diamante (item)
  {
    path: 'assets/minecraft/textures/item/diamond_sword.png',
    filename: 'diamond_sword.png',
    extension: 'png',
    category: 'item',
    size: 1024,
    dataUrl: 'data:image/png;base64,mockDiamondSwordJavaData',
    resolution: { width: 32, height: 32 }
  },
  // Recurso não associado (custom mob)
  {
    path: 'textures/entity/dragon.png',
    filename: 'dragon.png',
    extension: 'png',
    category: 'entity',
    size: 8192,
    dataUrl: 'data:image/png;base64,mockDragonData',
    resolution: { width: 512, height: 512 }
  }
];

const mockRawJson = new Map<string, string>();
mockRawJson.set('pack.mcmeta', mockPackMcmeta);
mockRawJson.set('assets/minecraft/textures/block/oak_log.png.mcmeta', mockJavaMcmeta);

const mockAnalysis: RawTexturePackAnalysis = {
  manifest: {
    name: 'Universal Coexistence Pack',
    description: 'Pacote que une Java e Bedrock',
    version: '1.0.0',
    format: 'mixed',
  },
  format: 'mixed',
  totalFiles: mockDetectedResources.length,
  pngFiles: mockDetectedResources.length,
  jsonFiles: 1,
  detectedResources: mockDetectedResources,
  terrainTextureDef: mockBedrockTerrain,
  blocksDef: mockBedrockBlocks,
  flipbookDefs: mockBedrockFlipbooks,
  rawJsonFiles: mockRawJson,
  categoriesCount: {
    block: 6,
    item: 1,
    entity: 1,
    particle: 0,
    attachable: 0,
    model: 0,
    animation: 0,
    sound: 0,
    font: 0,
    ui: 0,
    environment: 0,
    meta: 0,
    unrecognized: 0,
    unsupported: 0,
    other: 0,
  },
  supportSummary: {
    SUPPORTED: 6,
    PARTIALLY_SUPPORTED: 1,
    UNSUPPORTED: 1,
    UNRESOLVED: 0,
    UNRECOGNIZED: 0,
  },
  unresolvedAssets: [],
  universalAssets: [],
  warnings: [],
  errors: [],
};

const resolutionOutput = MinecraftTextureResolver.resolve(mockAnalysis, 'Universal Coexistence Pack');

assert(resolutionOutput.translations.length > 0, '3.1 Resolução gerou traduções de blocos com sucesso');

// Verificar resolução de bloco Bedrock
const stoneTranslation = resolutionOutput.translations.find(t => t.targetId === 'stone');
assert(stoneTranslation !== undefined, '3.2 Bloco Bedrock (Stone) foi traduzido e resolvido');
assert(stoneTranslation?.resolution.width === 128, '3.3 Resolução HD 128x128 preservada no Asset Bedrock');

// Verificar resolução de bloco Java
const oakLogTranslation = resolutionOutput.translations.find(t => t.targetId === 'oak_log' || t.targetId === 'wood');
assert(oakLogTranslation !== undefined, '3.4 Bloco Java (Oak Log) foi traduzido e resolvido');
assert(oakLogTranslation?.resolution.width === 256, '3.5 Resolução HD 256x256 preservada no Asset Java sem downsampling forçado');
assert(oakLogTranslation?.isAnimated === true, '3.6 Metadados de animação do .png.mcmeta preservados no bloco Java');

// Verificar coexistência de UniversalTextureAssets
assert(resolutionOutput.universalTextureAssets.length === mockDetectedResources.length, '3.7 100% dos PNGs foram mapeados como UniversalTextureAsset');

const javaAssets = resolutionOutput.universalTextureAssets.filter(a => a.edition === 'java');
const bedrockAssets = resolutionOutput.universalTextureAssets.filter(a => a.edition === 'bedrock');
assert(javaAssets.length > 0, '3.8 Assets da edição Java coexistem identificados como edition=java');
assert(bedrockAssets.length > 0, '3.9 Assets da edição Bedrock coexistem identificados como edition=bedrock');

// Verificar preservação de recursos não associados (Regra: NENHUM arquivo descartado)
const unresolvedDragon = resolutionOutput.unresolvedList.find(u => u.filename === 'dragon.png');
assert(unresolvedDragon !== undefined, '3.10 PNG de entidade não associada (dragon.png) foi 100% preservada como UNRESOLVED');
assert(unresolvedDragon?.resolution === '512x512', '3.11 Resolução 512x512 preservada para Asset não associado');

// ============================================================================
// 4. INTEGRAÇÃO COM UNIVERSAL RUNTIME REGISTRY
// ============================================================================
console.log('\n--- 4. TESTES UNIVERSAL ASSET REGISTRATION & RESOLUTION ---');

const importedAssets = TextureAssetImporter.importAssets(
  resolutionOutput.translations,
  'Universal Coexistence Pack',
  mockDetectedResources,
  resolutionOutput.unresolvedList,
  resolutionOutput.universalTextureAssets
);

assert(importedAssets.length > 0, '4.1 Assets oficiais de textura gerados');

const registry = UniversalRuntimeRegistry.getInstance();
const resolvedStone = registry.resolveAsset('sc:stone');
assert(resolvedStone !== null, '4.2 UniversalRuntimeRegistry resolve sc:stone');

const resolvedLog = registry.resolveAsset('sc:wood') || registry.resolveAsset('sc:oak_log');
assert(resolvedLog !== null, '4.3 UniversalRuntimeRegistry resolve sc:oak_log / sc:wood');

// Verificar que o Asset no Registry retém a resolução original sem corte
const stoneMetadata = resolvedStone?.identity.metadata;
assert(stoneMetadata?.resolution === '128x128', '4.4 UniversalRuntimeRegistry armazena resolução 128x128 intacta');

console.log('\n================================================================');
console.log(`TOTAL DE TESTES: ${totalTests}`);
console.log(`PASSOU: ${passedTests}`);
console.log(`FALHOU: ${totalTests - passedTests}`);
console.log('================================================================');

if (passedTests === totalTests) {
  console.log('\x1b[32m✔ TODOS OS TESTES DO SISTEMA UNIVERSAL PASSARAM COM SUCESSO!\x1b[0m\n');
  process.exit(0);
} else {
  console.error('\x1b[31m✖ ALGUNS TESTES FALHARAM!\x1b[0m\n');
  process.exit(1);
}
