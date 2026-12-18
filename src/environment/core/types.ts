import * as THREE from 'three';

export type EnvironmentAssetCategory =
  | 'Vegetation'
  | 'Forest'
  | 'GroundCover'
  | 'Decorations'
  | 'Special';

export type EnvironmentAssetSubcategory =
  | 'Grass'
  | 'Shrubs'
  | 'Flowers'
  | 'Mushrooms'
  | 'Ferns'
  | 'Clover'
  | 'Vines'
  | 'HollowLogs'
  | 'FallenTrunks'
  | 'Stumps'
  | 'Branches'
  | 'FallenLeaves'
  | 'ForestPlains'
  | 'Autumn'
  | 'Jungle'
  | 'Snow'
  | 'Swamp'
  | 'Desert'
  | 'Mountain'
  | 'Coastal'
  | 'Rocks'
  | 'Pebbles'
  | 'Acorns'
  | 'Pinecones'
  | 'Bones'
  | 'Debris'
  | 'Bioluminescent'
  | 'Creeping'
  | 'FantasyPlants'
  | 'RareFlowers';

export type MaterialChannel = 'foliage_matte' | 'wood_stone' | 'emissive' | 'grass_png';

export interface EnvironmentColliderSpec {
  solid: boolean;
  width: number;
  height: number;
  depth: number;
}

export interface VoxelBoxSpec {
  /** Texel coordinates in 1/16 block units, horizontally centered around 0 */
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  /** Hex sRGB color (e.g. '#628D38') */
  color: string;
  /** Optional alternate shade palette when subdividing large prisms into fine voxel bricks */
  palette?: string[];
  /** Sway multiplier [0..1] for wind animation (0 for solid wood/stone) */
  sway?: number;
  /** Emissive intensity multiplier [0..1.5] for bioluminescent / magma parts */
  emissive?: number;
  /** Whether to retain this box in simplified LOD1 geometry */
  lod1?: boolean;
  /** Omit bottom quad when flush with y0 === 0 */
  omitBottom?: boolean;
  /** Enable automatic 1x1 / 2x2 micro-voxel brick subdivision in LOD0 for surface grain & AO */
  subdivide?: boolean;
  /** Micro-voxel tonal jitter [0..0.15] (default 0.055 when subdivided) */
  grain?: number;
  /** Prefer grain streaking along an axis ('x' | 'y' | 'z') e.g. wood bark/planks */
  grainAxis?: 'x' | 'y' | 'z';
  /** Optional local Euler rotation in radians (used for thin angled petals & leaves) */
  rot?: [number, number, number];
  /** Optional Euler rotation order (default 'YZX') */
  rotOrder?: THREE.EulerOrder;
  /** Optional pivot point in texel coordinates around which `rot` is applied */
  pivot?: [number, number, number];
}

export interface EnvironmentAssetBlueprint {
  id: string;
  name: string;
  category: EnvironmentAssetCategory;
  subcategory: EnvironmentAssetSubcategory;
  materialChannel: MaterialChannel;
  castShadow: boolean;
  solidCollider?: boolean;
  flatFootprintRadius?: number;
  minScale?: number;
  maxScale?: number;
  biomes: string[];
  buildBoxes: () => VoxelBoxSpec[];
  buildCustomGeometry?: (options: { isLod1: boolean }) => {
    geometry: THREE.BufferGeometry;
    boundingBox: THREE.Box3;
  };
}

export interface EnvironmentAssetMetadata {
  id: string;
  name: string;
  category: EnvironmentAssetCategory;
  subcategory: EnvironmentAssetSubcategory;
  dimensions: [number, number, number];
  collider: EnvironmentColliderSpec;
  materialChannel: MaterialChannel;
  castShadow: boolean;
  flatFootprintRadius: number;
  minScale: number;
  maxScale: number;
  biomes: string[];
}

export interface CompiledEnvironmentAsset {
  meta: EnvironmentAssetMetadata;
  lod0: THREE.BufferGeometry;
  lod1: THREE.BufferGeometry;
  boundingBox: THREE.Box3;
}
