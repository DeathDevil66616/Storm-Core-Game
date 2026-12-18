import * as THREE from 'three';

export interface ChunkTask {
  key?: string;
  cx: number;
  cz: number;
  lod: number;
  spanChunks?: number;
  distantVegetationDensity?: number;
  dist: number;
  priority: number;
  sortPriority?: number;
  version: number;
  isInferno?: boolean;
  isOppositePreview?: boolean;
  retryCount?: number;
  enqueuedAt?: number;
}

export function compareChunkTaskSortPriority(a: ChunkTask, b: ChunkTask): number {
  return (a.sortPriority ?? a.priority) - (b.sortPriority ?? b.priority);
}

export interface ChunkSectionMesh {
  mesh: THREE.Mesh;
  worldBox: THREE.Box3;
  worldSphere: THREE.Sphere;
  minQx: number;
  maxQx: number;
  minQy: number;
  maxQy: number;
  minQz: number;
  maxQz: number;
}

export interface ChunkState {
  key?: string;
  cx: number;
  cz: number;
  lod: number;
  spanChunks?: number;
  desiredLod?: number;
  desiredDist?: number;
  mesh?: THREE.Mesh;
  fullMesh?: THREE.Mesh;
  sectionMeshes?: ChunkSectionMesh[];
  torchMesh?: THREE.InstancedMesh;
  naturalWaterMesh?: THREE.Mesh;
  portalMesh?: THREE.Mesh;
  crystalMesh?: THREE.Mesh;
  waterMesh?: THREE.Mesh;
  waterData?: Map<string | number, number>;
  waterDirty?: boolean;
  lavaMesh?: THREE.Mesh;
  lavaData?: Map<string | number, number>;
  lavaDirty?: boolean;
  terrainDirty?: boolean;
  dirtySubChunks?: Set<number>;
  dirtyMinY?: number;
  dirtyMaxY?: number;
  isInferno?: boolean;
  generatingIsInferno?: boolean;
  state: 'queued' | 'generating' | 'ready' | 'cached';
  version: number;
  lastUsed: number;
  activeReqId?: number;
  activeTask?: ChunkTask;
  queuedTask?: ChunkTask;
  boundingBox?: THREE.Box3;
  boundingSphere?: THREE.Sphere;
  torchWorldBox?: THREE.Box3;
  torchWorldSphere?: THREE.Sphere;
  naturalWaterWorldBox?: THREE.Box3;
  naturalWaterWorldSphere?: THREE.Sphere;
  portalWorldBox?: THREE.Box3;
  portalWorldSphere?: THREE.Sphere;
  portalCounterpartDeltaY?: number;
  crystalWorldBox?: THREE.Box3;
  crystalWorldSphere?: THREE.Sphere;
  wasInFrustum?: boolean;
  occVisBits?: Uint32Array;
  occColumns?: Int16Array;
  occStamp?: Uint32Array;
  occEntryFaces?: Uint8Array;
  distSqCam?: number;
  terrainBufferBytes?: number;
  terrainBufferLod?: number;
  waterBufferBytes?: number;
  lavaBufferBytes?: number;
  fadeStartMs?: number;
}

export interface ResolvedChunk {
  key: string;
  task: ChunkTask;
  data: any;
}
