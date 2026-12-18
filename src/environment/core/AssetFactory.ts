import * as THREE from 'three';
import { compileVoxelBoxes } from './VoxelBuilder';
import { getEnvironmentMaterial } from './Materials';
import type {
  CompiledEnvironmentAsset,
  EnvironmentAssetBlueprint,
  EnvironmentAssetMetadata,
} from './types';

const compiledCache = new Map<string, CompiledEnvironmentAsset>();
const blueprintMap = new Map<string, EnvironmentAssetBlueprint>();
let compiledAssetsRefCount = 0;

export function registerEnvironmentBlueprints(blueprints: EnvironmentAssetBlueprint[]): void {
  for (let i = 0; i < blueprints.length; i++) {
    const bp = blueprints[i];
    blueprintMap.set(bp.id, bp);
  }
}

export function getRegisteredBlueprint(id: string): EnvironmentAssetBlueprint | undefined {
  return blueprintMap.get(id);
}

export function getAllRegisteredBlueprints(): EnvironmentAssetBlueprint[] {
  return Array.from(blueprintMap.values());
}

export function compileEnvironmentAsset(bp: EnvironmentAssetBlueprint): CompiledEnvironmentAsset {
  const existing = compiledCache.get(bp.id);
  if (existing) return existing;

  let lod0: THREE.BufferGeometry;
  let lod1: THREE.BufferGeometry;
  let boundingBox: THREE.Box3;

  if (bp.buildCustomGeometry) {
    const res0 = bp.buildCustomGeometry({ isLod1: false });
    const res1 = bp.buildCustomGeometry({ isLod1: true });
    lod0 = res0.geometry;
    lod1 = res1.geometry;
    boundingBox = res0.boundingBox;
  } else {
    const boxes = bp.buildBoxes();
    const res0 = compileVoxelBoxes(boxes, { isLod1: false });
    const res1 = compileVoxelBoxes(boxes, { isLod1: true });
    lod0 = res0.geometry;
    lod1 = res1.geometry;
    boundingBox = res0.boundingBox;
  }

  const size = new THREE.Vector3();
  boundingBox.getSize(size);

  const meta: EnvironmentAssetMetadata = {
    id: bp.id,
    name: bp.name,
    category: bp.category,
    subcategory: bp.subcategory,
    dimensions: [
      Number(size.x.toFixed(3)),
      Number(size.y.toFixed(3)),
      Number(size.z.toFixed(3)),
    ],
    collider: {
      solid: Boolean(bp.solidCollider),
      width: Number(size.x.toFixed(3)),
      height: Number(size.y.toFixed(3)),
      depth: Number(size.z.toFixed(3)),
    },
    materialChannel: bp.materialChannel,
    castShadow: bp.castShadow,
    flatFootprintRadius: bp.flatFootprintRadius ?? Math.max(size.x, size.z) * 0.45,
    minScale: bp.minScale ?? 0.88,
    maxScale: bp.maxScale ?? 1.15,
    biomes: bp.biomes,
  };

  const compiled: CompiledEnvironmentAsset = {
    meta,
    lod0,
    lod1,
    boundingBox,
  };
  compiledCache.set(bp.id, compiled);
  return compiled;
}

export function getCompiledEnvironmentAsset(id: string): CompiledEnvironmentAsset | undefined {
  const cached = compiledCache.get(id);
  if (cached) return cached;
  const bp = blueprintMap.get(id);
  if (!bp) return undefined;
  return compileEnvironmentAsset(bp);
}

export function prewarmAllEnvironmentAssets(): CompiledEnvironmentAsset[] {
  const result: CompiledEnvironmentAsset[] = [];
  for (const bp of blueprintMap.values()) {
    result.push(compileEnvironmentAsset(bp));
  }
  return result;
}

/**
 * Spawns an independent, reusable 3D Mesh instance for any registered voxel environment asset.
 * Pivot is strictly at bottom-center (0, 0, 0).
 */
export function createEnvironmentAssetMesh(
  assetId: string,
  options: {
    position?: [number, number, number];
    rotationY?: number;
    scale?: number;
    useLod1?: boolean;
    receiveShadow?: boolean;
  } = {}
): THREE.Mesh | null {
  const compiled = getCompiledEnvironmentAsset(assetId);
  if (!compiled) return null;

  const mat = getEnvironmentMaterial(compiled.meta.materialChannel);
  const geo = options.useLod1 ? compiled.lod1 : compiled.lod0;
  const mesh = new THREE.Mesh(geo, mat);

  mesh.name = `env-asset:${assetId}`;
  mesh.userData.environmentAsset = compiled.meta;
  mesh.castShadow = compiled.meta.castShadow && !options.useLod1;
  mesh.receiveShadow = options.receiveShadow ?? true;

  if (options.position) {
    mesh.position.set(options.position[0], options.position[1], options.position[2]);
  }
  if (options.rotationY !== undefined) {
    mesh.rotation.y = options.rotationY;
  }
  if (options.scale !== undefined) {
    mesh.scale.setScalar(options.scale);
  }
  return mesh;
}

export function acquireCompiledEnvironmentAssets(): void {
  compiledAssetsRefCount++;
}

export function releaseCompiledEnvironmentAssets(): void {
  if (compiledAssetsRefCount > 0) {
    compiledAssetsRefCount--;
  }
  if (compiledAssetsRefCount === 0) {
    disposeAllCompiledAssets();
  }
}

export function getCompiledEnvironmentAssetsRefCount(): number {
  return compiledAssetsRefCount;
}

export function disposeAllCompiledAssets(): void {
  for (const compiled of compiledCache.values()) {
    compiled.lod0.dispose();
    compiled.lod1.dispose();
  }
  compiledCache.clear();
  compiledAssetsRefCount = 0;
}
