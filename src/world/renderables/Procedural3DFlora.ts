/**
 * STORM CORE ENGINE — HIGH-FIDELITY REAL-WORLD BOTANICAL 3D FLORA & GROUND COVERS
 *
 * Modular facade barrel re-exporting all botanical geometry emitters and primitives
 * from ./flora/* while preserving 100% of existing public APIs.
 */

import { QuadVertexConsumer, GeometryEmissionContext } from './GeometryStrategies';
import type { Procedural3DGeometryConfig } from './flora/FloraPrimitives';
import { emit3DFlowerGeometry } from './flora/FlowerGeometryEmitter';
import {
  emit3DGrassGeometry,
  emit3DFernGeometry,
  emit3DDeadBushGeometry,
  emit3DCactusGeometry,
  emit3DCaneAndBambooGeometry,
  emit3DMushroomGeometry,
  emit3DLilyPadGeometry,
  emit3DRockOrnamentGeometry,
  emit3DMossOrnamentGeometry,
  emit3DStumpOrnamentGeometry,
  emit3DSaplingGeometry,
  emit3DFloweringBushGeometry,
  emit3DDripleafGeometry,
  emit3DLeafLitterGeometry,
} from './flora/GroundFloraGeometryEmitter';

export {
  TILE_PROCEDURAL_3D_FLORA,
  UV_PETAL,
  UV_LEAF,
  UV_STEM,
  UV_CORE,
  FLORA_QUADRANT_OFFSETS,
  getFloraSubSlotLocalPosition,
  emitDoubleSidedQuad,
  emitSingleQuad,
  emitBox3D,
  emitPolygonalStalk3D,
  emitTiltedPolygonalStalk3D,
  emitSculptedLeaf3D,
  emitCalyxCup3D,
} from './flora/FloraPrimitives';
export type { UVBounds, Procedural3DKind, Procedural3DGeometryConfig } from './flora/FloraPrimitives';

export { emit3DFlowerGeometry } from './flora/FlowerGeometryEmitter';
export {
  emit3DGrassGeometry,
  emit3DFernGeometry,
  emit3DDeadBushGeometry,
  emit3DCactusGeometry,
  emit3DCaneAndBambooGeometry,
  emit3DMushroomGeometry,
  emit3DLilyPadGeometry,
  emit3DRockOrnamentGeometry,
  emit3DMossOrnamentGeometry,
  emit3DStumpOrnamentGeometry,
  emit3DSaplingGeometry,
  emit3DFloweringBushGeometry,
  emit3DDripleafGeometry,
  emit3DLeafLitterGeometry,
} from './flora/GroundFloraGeometryEmitter';

export function emitProcedural3DGeometry(
  consumer: QuadVertexConsumer,
  ctx: GeometryEmissionContext,
  config: Procedural3DGeometryConfig
): void {
  const pType = config.procedural3DType || config.type || 'flower';

  switch (pType) {
    case 'flower':
      emit3DFlowerGeometry(consumer, ctx, config);
      break;
    case 'grass':
      emit3DGrassGeometry(consumer, ctx, config);
      break;
    case 'fern':
      emit3DFernGeometry(consumer, ctx, config);
      break;
    case 'shrub':
      emit3DDeadBushGeometry(consumer, ctx, config);
      break;
    case 'bush':
      emit3DFloweringBushGeometry(consumer, ctx, config);
      break;
    case 'sapling':
      emit3DSaplingGeometry(consumer, ctx, config);
      break;
    case 'cactus':
      emit3DCactusGeometry(consumer, ctx, config);
      break;
    case 'cane':
      emit3DCaneAndBambooGeometry(consumer, ctx, config);
      break;
    case 'mushroom':
      emit3DMushroomGeometry(consumer, ctx, config);
      break;
    case 'lily_pad':
      emit3DLilyPadGeometry(consumer, ctx, config);
      break;
    case 'dripleaf':
      emit3DDripleafGeometry(consumer, ctx, config);
      break;
    case 'leaf_litter':
      emit3DLeafLitterGeometry(consumer, ctx, config);
      break;
    case 'rock':
      emit3DRockOrnamentGeometry(consumer, ctx, config);
      break;
    case 'moss':
      emit3DMossOrnamentGeometry(consumer, ctx, config);
      break;
    case 'stump':
      emit3DStumpOrnamentGeometry(consumer, ctx, config);
      break;
    default:
      emit3DFlowerGeometry(consumer, ctx, config);
      break;
  }
}
