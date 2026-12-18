/**
 * STORM CORE ENGINE — UNIVERSAL CONTENT FOUNDATION TEST & VERIFICATION
 * 
 * Verifica os requisitos do PROMPT 2:
 * 1. Universal Asset Identity
 * 2. Content Types taxonomy
 * 3. Target Resolver (TARGET_EXISTS, TARGET_NOT_FOUND, TARGET_UNSUPPORTED, TARGET_INVALID)
 * 4. Universal Runtime Registry (registerAsset, resolveAsset, resolveTexture, resolveAnimation, etc.)
 * 5. Source tracking & Priority overrides
 * 6. Partial Import Engine (Aproveita suportados, descarta/ignora sem alvo sem abortar pacote)
 * 7. Normalized States
 */

import {
  ContentType,
  ContentSource,
  RawContentItem,
  TargetResolver,
  UniversalRuntimeRegistry,
  ContentInterpreter,
} from './index';

export function runUniversalContentFoundationVerification(): {
  success: boolean;
  results: Record<string, boolean>;
  details: string[];
} {
  const details: string[] = [];
  const results: Record<string, boolean> = {};

  // --------------------------------------------------------------------------
  // TEST 1: TARGET RESOLVER
  // --------------------------------------------------------------------------
  TargetResolver.ensureInitialized();

  // Test pig -> EXISTS
  const pigRes = TargetResolver.resolveTarget('entity:sc:pig', 'ENTITY');
  const pigOk = pigRes.status === 'TARGET_EXISTS' && pigRes.isSupported;
  results['TargetResolver:entity:pig'] = pigOk;
  details.push(`entity:sc:pig -> ${pigRes.status} (supported: ${pigRes.isSupported})`);

  // Test cow -> UNSUPPORTED (known concept, but unsupported in current runtime)
  const cowRes = TargetResolver.resolveTarget('entity:sc:cow', 'ENTITY');
  const cowOk = cowRes.status === 'TARGET_UNSUPPORTED' && !cowRes.isSupported && cowRes.exists;
  results['TargetResolver:entity:cow'] = cowOk;
  details.push(`entity:sc:cow -> ${cowRes.status} (exists: ${cowRes.exists}, supported: ${cowRes.isSupported})`);

  // Test block:stone -> EXISTS
  const stoneRes = TargetResolver.resolveTarget('block:stone', 'BLOCK');
  const stoneOk = stoneRes.status === 'TARGET_EXISTS' && stoneRes.isSupported;
  results['TargetResolver:block:stone'] = stoneOk;
  details.push(`block:stone -> ${stoneRes.status} (canonical: ${stoneRes.canonicalTarget})`);

  // Test item:iron_sword -> EXISTS
  const swordRes = TargetResolver.resolveTarget('item:iron_sword', 'ITEM');
  const swordOk = swordRes.status === 'TARGET_EXISTS' && swordRes.isSupported;
  results['TargetResolver:item:iron_sword'] = swordOk;
  details.push(`item:iron_sword -> ${swordRes.status}`);

  // Test vegetation:fern -> EXISTS
  const fernRes = TargetResolver.resolveTarget('vegetation:fern', 'VEGETATION');
  const fernOk = fernRes.status === 'TARGET_EXISTS' && fernRes.isSupported;
  results['TargetResolver:vegetation:fern'] = fernOk;
  details.push(`vegetation:fern -> ${fernRes.status}`);

  // Test animation:pig.walk -> EXISTS
  const animRes = TargetResolver.resolveTarget('animation:pig.walk', 'ANIMATION');
  const animOk = animRes.status === 'TARGET_EXISTS' && animRes.isSupported;
  results['TargetResolver:animation:pig.walk'] = animOk;
  details.push(`animation:pig.walk -> ${animRes.status}`);

  // Test unknown non-existent target -> TARGET_NOT_FOUND
  const unknownRes = TargetResolver.resolveTarget('entity:alien_spaceship', 'ENTITY');
  const unknownOk = unknownRes.status === 'TARGET_NOT_FOUND';
  results['TargetResolver:non_existent'] = unknownOk;
  details.push(`entity:alien_spaceship -> ${unknownRes.status}`);

  // Test invalid target -> TARGET_INVALID
  const invalidRes = TargetResolver.resolveTarget('', 'BLOCK');
  const invalidOk = invalidRes.status === 'TARGET_INVALID';
  results['TargetResolver:invalid'] = invalidOk;
  details.push(`empty string -> ${invalidRes.status}`);

  // --------------------------------------------------------------------------
  // TEST 2: RUNTIME ASSET REGISTRY
  // --------------------------------------------------------------------------
  const registry = UniversalRuntimeRegistry.getInstance();
  const testSource: ContentSource = {
    type: 'ResourcePack',
    id: 'test_pack_alpha',
    name: 'Alpha Pack',
    version: '1.0.0',
  };

  registry.registerAsset({
    identity: {
      id: 'test_pig_skin_1',
      uuid: 'uuid-test-pig-1',
      namespace: 'sc',
      type: 'TEXTURE',
      target: 'entity:sc:pig:skin',
      source: testSource,
      version: '1.0.0',
      state: 'IMPORTED',
      metadata: {},
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
    data: 'data:image/png;base64,mockPigSkinData',
    mimeType: 'image/png',
  });

  const resolvedPig = registry.resolveTexture('entity:sc:pig:skin');
  const regOk = resolvedPig === 'data:image/png;base64,mockPigSkinData';
  results['RuntimeRegistry:resolveTexture'] = regOk;
  details.push(`RuntimeRegistry resolved texture: ${resolvedPig}`);

  // --------------------------------------------------------------------------
  // TEST 3: PARTIAL IMPORT PIPELINE (PROMPT 2 SPECIFICATION)
  // Package contains:
  // - pig.png (Supported -> IMPORTED)
  // - pig.animation.json (Supported -> IMPORTED)
  // - cow.png (Unsupported -> UNSUPPORTED/DISCARDED)
  // - cow.animation.json (Unsupported -> UNSUPPORTED/DISCARDED)
  // - stone.png (Supported -> IMPORTED or OVERRIDDEN)
  // Expected overall status: 'PARTIAL' (not failed!)
  // --------------------------------------------------------------------------
  const mockItems: RawContentItem[] = [
    {
      path: 'textures/entity/pig.png',
      filename: 'pig.png',
      extension: 'png',
      size: 1024,
      dataUrl: 'data:image/png;base64,pigPng',
      declaredTarget: 'entity:sc:pig',
      inferredType: 'TEXTURE',
    },
    {
      path: 'animations/pig.animation.json',
      filename: 'pig.animation.json',
      extension: 'json',
      size: 512,
      textData: '{"format_version": "1.8.0"}',
      declaredTarget: 'animation:sc:pig.walk',
      inferredType: 'ANIMATION',
    },
    {
      path: 'textures/entity/cow.png',
      filename: 'cow.png',
      extension: 'png',
      size: 1024,
      dataUrl: 'data:image/png;base64,cowPng',
      declaredTarget: 'entity:sc:cow',
      inferredType: 'TEXTURE',
    },
    {
      path: 'animations/cow.animation.json',
      filename: 'cow.animation.json',
      extension: 'json',
      size: 512,
      textData: '{"format_version": "1.8.0"}',
      declaredTarget: 'animation:sc:cow.walk',
      inferredType: 'ANIMATION',
    },
    {
      path: 'textures/blocks/stone.png',
      filename: 'stone.png',
      extension: 'png',
      size: 2048,
      dataUrl: 'data:image/png;base64,stonePng',
      declaredTarget: 'block:sc:stone',
      inferredType: 'TEXTURE',
    },
  ];

  const importResult = ContentInterpreter.processPackage(
    {
      type: 'ResourcePack',
      id: 'mock_farm_pack',
      name: 'Farm Partial Pack',
      version: '1.0.0',
    },
    mockItems
  );

  const partialImportOk =
    importResult.status === 'PARTIAL' &&
    importResult.imported >= 2 &&
    importResult.discarded >= 2 &&
    importResult.resourceResults.length === 5;

  results['PartialImport:statusIsPartial'] = partialImportOk;
  details.push(
    `Partial Import Status: ${importResult.status} | Imported: ${importResult.imported}, Discarded: ${importResult.discarded}`
  );

  for (const r of importResult.resourceResults) {
    details.push(`  ${r.filename} -> ${r.status} (${r.reason})`);
  }

  const allPassed = Object.values(results).every(Boolean);

  return {
    success: allPassed,
    results,
    details,
  };
}
