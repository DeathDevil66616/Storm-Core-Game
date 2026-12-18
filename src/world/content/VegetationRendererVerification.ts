/**
 * STORM CORE ENGINE — VEGETATION RENDER DECOUPLING VERIFICATION SUITE
 * 
 * Validação rigorosa dos requisitos do PROMPT 3:
 * 1. Separação: Vegetação, Geometria, Textura, UV, Material, Transform
 * 2. Estratégias Geométricas: CROSS_QUAD, TRIPLE_CROSS, VOLUMETRIC_BOXES, PROCEDURAL_BRANCHES, SPRITE_BILLBOARD, VOXEL_FALLBACK
 * 3. Estratégias de UV: ATLAS_TILE_UV, INDEPENDENT_TEXTURE_UV, NORMALIZED_QUAD_UV, REPEAT_UV, CLAMP_UV, PROCEDURAL_UV_MAPPER
 * 4. Desacoplamento de Textura & Material (alphaMode, doubleSided, windSway, tintMultiplier)
 * 5. Integração com a Fundação Universal (UniversalRuntimeRegistry, TargetResolver, AssetIdentity)
 * 6. Serialização e execução para o Chunk Worker
 */

import {
  VegetationRenderDefinition,
  VegetationRenderRegistry,
  UVStrategyResolver,
  emitCrossQuadGeometry,
  emitTripleCrossGeometry,
  emitVolumetricBoxesGeometry,
  emitProceduralBranchesGeometry,
  emitSpriteBillboardGeometry,
  emitVoxelFallbackGeometry,
  QuadVertexConsumer,
} from '../renderables';
import { TargetResolver } from './TargetResolver';
import { UniversalRuntimeRegistry } from './UniversalRuntimeRegistry';

export function runVegetationRendererDecouplingVerification(): {
  success: boolean;
  results: Record<string, boolean>;
  details: string[];
} {
  const results: Record<string, boolean> = {};
  const details: string[] = [];

  // ==========================================================================
  // TESTE 1: REGISTRO E RESOLUÇÃO DESACOPLADA DE VEGETAÇÃO
  // ==========================================================================
  VegetationRenderRegistry.ensureInitialized();

  // Teste 1.1: Samambaia (sc:fern)
  const fernDef = VegetationRenderRegistry.resolveVegetationRender('vegetation:sc:fern');
  const fernOk = !!fernDef &&
    fernDef.geometryStrategy === 'CROSS_QUAD' &&
    fernDef.alphaMode === 'CUTOUT' &&
    fernDef.materialReference.doubleSided === true;
  results['Vegetation:fern_definition'] = fernOk;
  details.push(`Fern: strategy=${fernDef?.geometryStrategy}, alpha=${fernDef?.alphaMode}, doubleSided=${fernDef?.materialReference.doubleSided}`);

  // Teste 1.2: Cacto (sc:cactus)
  const cactusDef = VegetationRenderRegistry.resolveVegetationRender('vegetation:sc:cactus');
  const cactusOk = !!cactusDef &&
    cactusDef.geometryStrategy === 'VOLUMETRIC_BOXES' &&
    cactusDef.alphaMode === 'OPAQUE';
  results['Vegetation:cactus_volumetric'] = cactusOk;
  details.push(`Cactus: strategy=${cactusDef?.geometryStrategy}, alpha=${cactusDef?.alphaMode}`);

  // Teste 1.3: Arbusto Seco (sc:dead_bush)
  const bushDef = VegetationRenderRegistry.resolveVegetationRender('vegetation:sc:dead_bush');
  const bushOk = !!bushDef && bushDef.geometryStrategy === 'TRIPLE_CROSS';
  results['Vegetation:dead_bush_triple_cross'] = bushOk;
  details.push(`Dead Bush: strategy=${bushDef?.geometryStrategy}`);

  // Teste 1.4: Resolução por Block ID numérico
  const fernByNum = VegetationRenderRegistry.resolveVegetationRender(38);
  const fernByNumOk = !!fernByNum && fernByNum.id === 'veg_render_fern';
  results['Vegetation:resolve_by_block_id'] = fernByNumOk;
  details.push(`Resolve block 38 -> ${fernByNum?.id}`);

  // ==========================================================================
  // TESTE 2: ESTRATÉGIAS GEOMÉTRICAS PURAS (DESACOPLAMENTO DE ADD_BOX)
  // ==========================================================================
  let emittedQuads = 0;
  let lastNormals: number[][] = [];
  const testConsumer: QuadVertexConsumer = {
    addQuad: (p0x, p0y, p0z, p1x, p1y, p1z, p2x, p2y, p2z, p3x, p3y, p3z, nx, ny, nz) => {
      emittedQuads++;
      lastNormals.push([nx, ny, nz]);
    },
  };

  const dummyCtx = {
    bx: 0, by: 0, bz: 0,
    scale: 1,
    tileId: 10,
    rMult: 1, gMult: 1, bMult: 1,
  };

  // 2.1 CROSS_QUAD (deve emitir 4 quads: 2 diagonais frontais + 2 reversas double-sided)
  emittedQuads = 0;
  emitCrossQuadGeometry(testConsumer, dummyCtx, 0.9, 0.9, true);
  const crossQuadOk = emittedQuads === 4;
  results['GeometryStrategy:CROSS_QUAD'] = crossQuadOk;
  details.push(`CROSS_QUAD: emitted ${emittedQuads} quads (expected 4)`);

  // 2.2 TRIPLE_CROSS (deve emitir 6 quads: 3 planos em 60° x 2 double-sided)
  emittedQuads = 0;
  emitTripleCrossGeometry(testConsumer, dummyCtx, 0.9, 0.9, true);
  const tripleCrossOk = emittedQuads === 6;
  results['GeometryStrategy:TRIPLE_CROSS'] = tripleCrossOk;
  details.push(`TRIPLE_CROSS: emitted ${emittedQuads} quads (expected 6)`);

  // 2.3 VOLUMETRIC_BOXES (caixa com omitBottom=true deve emitir 5 faces)
  emittedQuads = 0;
  emitVolumetricBoxesGeometry(testConsumer, dummyCtx, [
    { rx0: 0.2, rx1: 0.8, ry0: 0.0, ry1: 1.0, rz0: 0.2, rz1: 0.8, omitBottom: true },
  ]);
  const volBoxesOk = emittedQuads === 5;
  results['GeometryStrategy:VOLUMETRIC_BOXES'] = volBoxesOk;
  details.push(`VOLUMETRIC_BOXES: emitted ${emittedQuads} quads (expected 5 with omitBottom)`);

  // 2.4 PROCEDURAL_BRANCHES
  emittedQuads = 0;
  emitProceduralBranchesGeometry(testConsumer, dummyCtx, 0.85, 4);
  const branchesOk = emittedQuads === 9 || emittedQuads === 13; // 5 faces do tronco central + 4 folhas (double-sided)
  results['GeometryStrategy:PROCEDURAL_BRANCHES'] = branchesOk;
  details.push(`PROCEDURAL_BRANCHES: emitted ${emittedQuads} quads (expected 9)`);

  // 2.5 SPRITE_BILLBOARD
  emittedQuads = 0;
  emitSpriteBillboardGeometry(testConsumer, dummyCtx, 0.85, 0.85, 'Z');
  const billboardOk = emittedQuads === 2; // frente e verso
  results['GeometryStrategy:SPRITE_BILLBOARD'] = billboardOk;
  details.push(`SPRITE_BILLBOARD: emitted ${emittedQuads} quads (expected 2)`);

  // 2.6 VOXEL_FALLBACK
  emittedQuads = 0;
  emitVoxelFallbackGeometry(testConsumer, dummyCtx);
  const voxelOk = emittedQuads === 6; // 6 faces do cubo
  results['GeometryStrategy:VOXEL_FALLBACK'] = voxelOk;
  details.push(`VOXEL_FALLBACK: emitted ${emittedQuads} quads (expected 6)`);

  // ==========================================================================
  // TESTE 3: ESTRATÉGIAS DE UV PURAS (DESACOPLAMENTO DE UV DE BLOCO)
  // ==========================================================================

  // 3.1 ATLAS_TILE_UV
  const atlasUv = UVStrategyResolver.resolveQuadUV({ strategy: 'ATLAS_TILE_UV', atlasTileId: 28 });
  const atlasUvOk = atlasUv.u0 === 0.0 && atlasUv.u1 === 1.0 && atlasUv.v2 === 1.0;
  results['UVStrategy:ATLAS_TILE_UV'] = atlasUvOk;
  details.push(`ATLAS_TILE_UV: u0=${atlasUv.u0}, u1=${atlasUv.u1}, v2=${atlasUv.v2}`);

  // 3.2 INDEPENDENT_TEXTURE_UV
  const indepUv = UVStrategyResolver.resolveQuadUV({
    strategy: 'INDEPENDENT_TEXTURE_UV',
    uvOffset: [0.25, 0.25],
    uvScale: [0.5, 0.5],
  });
  const indepUvOk = indepUv.u0 === 0.25 && indepUv.u1 === 0.75 && indepUv.v2 === 0.75;
  results['UVStrategy:INDEPENDENT_TEXTURE_UV'] = indepUvOk;
  details.push(`INDEPENDENT_TEXTURE_UV: u0=${indepUv.u0}, u1=${indepUv.u1}`);

  // 3.3 NORMALIZED_QUAD_UV
  const normUv = UVStrategyResolver.resolveQuadUV({ strategy: 'NORMALIZED_QUAD_UV' });
  const normUvOk = normUv.u0 === 0 && normUv.u1 === 1 && normUv.v2 === 1;
  results['UVStrategy:NORMALIZED_QUAD_UV'] = normUvOk;
  details.push(`NORMALIZED_QUAD_UV: canonical 0..1 range confirmed`);

  // 3.4 REPEAT_UV
  const repUv = UVStrategyResolver.resolveQuadUV({
    strategy: 'REPEAT_UV',
    uvScale: [1.0, 3.0],
  });
  const repUvOk = repUv.u1 === 1.0 && repUv.v2 === 3.0;
  results['UVStrategy:REPEAT_UV'] = repUvOk;
  details.push(`REPEAT_UV: repeatV=${repUv.v2} (expected 3.0)`);

  // 3.5 CLAMP_UV
  const clampUv = UVStrategyResolver.resolveQuadUV({ strategy: 'CLAMP_UV' });
  const clampUvOk = clampUv.u0 > 0 && clampUv.u1 < 1.0;
  results['UVStrategy:CLAMP_UV'] = clampUvOk;
  details.push(`CLAMP_UV: margin inset confirmed (${clampUv.u0} - ${clampUv.u1})`);

  // ==========================================================================
  // TESTE 4: INTEGRAÇÃO COM UNIVERSAL RUNTIME REGISTRY & TARGET RESOLVER
  // ==========================================================================
  const universalReg = UniversalRuntimeRegistry.getInstance();
  const resolvedFernViaUniversal = universalReg.resolveVegetationRender('vegetation:sc:fern');
  const universalOk = !!resolvedFernViaUniversal && resolvedFernViaUniversal.id === 'veg_render_fern';
  results['UniversalIntegration:resolveVegetationRender'] = universalOk;
  details.push(`UniversalRuntimeRegistry.resolveVegetationRender: ${resolvedFernViaUniversal?.id}`);

  // TargetResolver confirma existência de targets de vegetação
  const fernTarget = TargetResolver.resolveTarget('vegetation:sc:fern', 'VEGETATION');
  const targetOk = fernTarget.status === 'TARGET_EXISTS' && fernTarget.isSupported;
  results['TargetResolver:vegetation_targets'] = targetOk;
  details.push(`TargetResolver('vegetation:sc:fern'): status=${fernTarget.status}`);

  // ==========================================================================
  // TESTE 5: SERIALIZAÇÃO E FORMATO DO WEB WORKER
  // ==========================================================================
  const workerDefs = VegetationRenderRegistry.getWorkerSerializableDefinitions();
  const workerKeys = Object.keys(workerDefs);
  const workerOk = workerKeys.length >= 8 &&
    workerDefs[38]?.geometryStrategy === 'CROSS_QUAD' &&
    workerDefs[41]?.geometryStrategy === 'VOLUMETRIC_BOXES' &&
    workerDefs[40]?.geometryStrategy === 'TRIPLE_CROSS';
  results['WorkerSerialization:validity'] = workerOk;
  details.push(`WorkerSerializableDefinitions: ${workerKeys.length} definitions ready for chunk workers`);

  const allPassed = Object.values(results).every(v => v === true);

  return {
    success: allPassed,
    results,
    details,
  };
}
