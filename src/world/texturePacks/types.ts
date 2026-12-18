import type { BlockDef } from '../BlockRegistry';

export type SourceEdition = 'java' | 'bedrock' | 'storm_core' | 'mixed';

export type FaceRole = 'top' | 'bottom' | 'side' | 'north' | 'south' | 'east' | 'west' | 'all' | 'unassigned';

export type ResolutionSource = 
  | 'EXPLICIT_REFERENCE' 
  | 'RESOURCE_LOCATION' 
  | 'DIRECT_PATH' 
  | 'KNOWN_CONVENTION' 
  | 'HEURISTIC' 
  | 'UNRESOLVED';

export type ResourcePackFormat = 
  | 'bedrock_mcpack' 
  | 'bedrock_zip' 
  | 'java_zip' 
  | 'unpacked_folder' 
  | 'mixed'
  | 'unknown';

export interface BedrockManifestHeader {
  name: string;
  description?: string;
  uuid: string;
  version: [number, number, number] | string;
  min_engine_version?: [number, number, number] | string;
}

export interface BedrockManifestModule {
  type: string; // 'resources' | 'data' | 'client_data' | 'world_template' | string
  uuid: string;
  version: [number, number, number] | string;
  description?: string;
}

export interface BedrockManifestDependency {
  uuid?: string;
  version?: [number, number, number] | string;
  module_name?: string;
}

export interface BedrockSubpack {
  folder_name: string;
  name: string;
  memory_tier?: number;
}

export interface TexturePackManifest {
  name: string;
  description: string;
  uuid?: string;
  version: string;
  author?: string;
  minEngineVersion?: string;
  iconDataUrl?: string;
  format: ResourcePackFormat;
  modules?: BedrockManifestModule[];
  dependencies?: BedrockManifestDependency[];
  capabilities?: string[];
  subpacks?: BedrockSubpack[];
  metadata?: Record<string, unknown>;
}

export type ResourceCategory = 
  | 'block' 
  | 'item' 
  | 'entity' 
  | 'particle'
  | 'attachable'
  | 'model'
  | 'animation'
  | 'sound'
  | 'font'
  | 'ui' 
  | 'environment' 
  | 'meta' 
  | 'unrecognized'
  | 'unsupported'
  | 'other';

export type ResourceSupportLevel =
  | 'SUPPORTED'
  | 'PARTIALLY_SUPPORTED'
  | 'UNSUPPORTED'
  | 'UNRESOLVED'
  | 'UNRECOGNIZED';

export interface DetectedResource {
  path: string;
  filename: string;
  extension: string;
  category: ResourceCategory;
  size: number;
  hash?: string;
  dataUrl?: string;
  textData?: string;
  binaryData?: Uint8Array;
  resolution?: { width: number; height: number };
}

// ============================================================================
// BEDROCK RESOURCE PACK JSON DEFINITIONS
// ============================================================================

export interface BedrockTerrainTextureVariant {
  path: string;
  weight?: number;
  overlay_color?: string;
}

export interface BedrockTerrainTextureDefinition {
  textures: string | string[] | BedrockTerrainTextureVariant | BedrockTerrainTextureVariant[];
}

export interface BedrockTerrainTextureFile {
  resource_pack_name?: string;
  texture_name?: string;
  padding?: number;
  num_mip_levels?: number;
  texture_data: Record<string, BedrockTerrainTextureDefinition>;
}

export interface BedrockBlockFaceTextures {
  all?: string;
  up?: string;
  down?: string;
  side?: string;
  north?: string;
  south?: string;
  east?: string;
  west?: string;
  [key: string]: string | undefined;
}

export interface BedrockBlockEntry {
  textures?: string | BedrockBlockFaceTextures;
  sound?: string;
  carried_textures?: string | BedrockBlockFaceTextures;
  brightness_gamma?: number;
  isotropic?: boolean | Record<string, boolean>;
}

export type BedrockBlocksFile = Record<string, BedrockBlockEntry>;

export interface BedrockFlipbookEntry {
  flipbook_texture: string;
  atlas_tile?: string;
  ticks_per_frame?: number;
  frames?: number[];
  blend_frames?: boolean;
  replicate?: number;
}

export interface BedrockSoundDefinitionEntry {
  category?: string;
  sounds?: Array<string | { name: string; volume?: number; pitch?: number; weight?: number }>;
  subtitle?: string;
}

export interface BedrockSoundDefinitionsFile {
  format_version?: string;
  sound_definitions?: Record<string, BedrockSoundDefinitionEntry>;
}

export interface BedrockUniversalAssetRecord {
  id: string;
  uuid: string;
  sourceNamespace: string;
  targetNamespace: string;
  sourceIdentifier: string;
  canonicalTarget: string;
  category: ResourceCategory;
  supportLevel: ResourceSupportLevel;
  format: string;
  originalPath: string;
  hash: string;
  size: number;
  resolution?: { width: number; height: number };
  metadata: Record<string, unknown>;
  dataUrl?: string;
  textData?: string;
}

export interface RawTexturePackAnalysis {
  manifest: TexturePackManifest;
  format: ResourcePackFormat;
  totalFiles: number;
  pngFiles: number;
  jsonFiles: number;
  detectedResources: DetectedResource[];
  terrainTextureDef?: BedrockTerrainTextureFile;
  blocksDef?: BedrockBlocksFile;
  flipbookDefs?: BedrockFlipbookEntry[];
  soundDefs?: BedrockSoundDefinitionsFile;
  rawJsonFiles: Map<string, string>;
  categoriesCount: Record<ResourceCategory, number>;
  supportSummary: Record<ResourceSupportLevel, number>;
  unresolvedAssets: BedrockUniversalAssetRecord[];
  universalAssets: BedrockUniversalAssetRecord[];
  warnings: string[];
  errors: string[];
}

export interface BlockFaceMapping {
  all?: string;
  top?: string;
  bottom?: string;
  side?: string;
  north?: string;
  south?: string;
  east?: string;
  west?: string;
}

export interface UniversalTextureAsset {
  id: string;
  uuid: string;
  name: string;
  edition: SourceEdition;
  namespace: string;
  category: ResourceCategory;
  resourceLocation: string; // e.g. "minecraft:block/stone"
  originalPath: string;
  originalFilename: string;
  format: string; // "png"
  width: number;
  height: number;
  resolution: string; // e.g. "128x128"
  channels: number; // 3 (RGB) or 4 (RGBA)
  hasAlpha: boolean;
  alphaMode: 'OPAQUE' | 'MASK' | 'BLEND';
  isAnimated: boolean;
  animationMeta?: {
    frameTime: number;
    frames?: Array<number | { index: number; time: number }>;
    loop: boolean;
    frameCount: number;
    interpolate?: boolean;
    width?: number;
    height?: number;
  };
  mcmeta?: Record<string, unknown>;
  sourcePack: string;
  priority: number;
  hash: string;
  dataUrl?: string;
  status: TextureAssetStatus;
  resolutionSource: ResolutionSource;
  target?: string;
  face?: 'top' | 'bottom' | 'side' | 'north' | 'south' | 'east' | 'west' | 'all' | 'unassigned';
  importedAt: number;
}

export interface BlockTranslationResult {
  sourceNamespace?: 'minecraft' | string;
  sourceId?: string;
  sourceIdentifier?: string; // e.g. "minecraft:grass_block"
  sourcePath?: string;
  sourceKey?: string;
  cleanedKey?: string;
  targetNamespace?: 'sc';
  targetId?: string;
  targetIdentifier: string; // e.g. "sc:grass_block" or "sc:grass"
  targetNumericId?: number;
  targetName?: string;
  faceRole?: FaceRole;
  tileIndex?: number;
  dataUrl?: string;
  confidence?: string;
  blockDef?: BlockDef;
  textures?: BlockFaceMapping;
  resolved: boolean;
  sourcePack?: string;
  sourceEdition?: SourceEdition;
  resolutionSource?: ResolutionSource;
  resourceLocation?: string;
  resolution: { width: number; height: number };
  isAnimated?: boolean;
  animationMeta?: {
    frameTime: number;
    frames?: any[];
    loop: boolean;
    frameCount?: number;
    interpolate?: boolean;
  };
  bedrockTextureReferences?: Record<string, string>;
  variants?: BedrockTerrainTextureVariant[];
  sound?: string;
  carriedTextures?: string | BlockFaceMapping;
  isFlora?: boolean;
  vegetationTarget?: string;
}

export interface ConflictDetection {
  blockIdentifier: string;
  blockName: string;
  currentSource: string;
  newSource: string;
  currentPreviewUrl?: string;
  newPreviewUrl?: string;
  resolutionChoice: 'use_new' | 'keep_current';
}

export interface UnresolvedResource {
  path: string;
  filename?: string;
  hash?: string;
  format?: string;
  origin?: string;
  possibleReferences?: string[];
  reason: string;
  relatedIdentifier?: string;
  resolution?: string;
  dataUrl?: string;
  category?: ResourceCategory;
}

export interface ImportSummaryReport {
  packName: string;
  packVersion: string;
  totalFiles: number;
  importedCount: number;
  translatedCount: number;
  appliedCount: number;
  unresolvedCount: number;
  conflictCount: number;
  errorCount: number;
  pngFound: number;
  pngImported: number;
  pngAssociated: number;
  pngUnassociated: number;
  pngInvalid: number;
  unresolvedList: UnresolvedResource[];
  warnings: string[];
  errors: string[];
}

export type TextureAssetStatus = 
  | 'IMPORTED' 
  | 'RESOLVED' 
  | 'UNRESOLVED' 
  | 'AMBIGUOUS' 
  | 'INVALID';

export interface TextureAssetRecord {
  id: string;
  name: string;
  source: string; // e.g. "Minecraft Resource Pack"
  sourcePack: string;
  originalPath: string;
  format: string; // "png"
  resolution: string; // e.g. "64x64", "16x16"
  width: number;
  height: number;
  hash: string;
  importedAt: number;
  type: string; // "block_texture"
  sourceIdentifier: string; // "minecraft:grass_block"
  targetIdentifier: string; // "sc:grass_block"
  face?: 'top' | 'bottom' | 'side' | 'north' | 'south' | 'east' | 'west' | 'all' | 'unassigned';
  dataUrl: string;
  status: TextureAssetStatus;
  isAnimated?: boolean;
  animationMeta?: {
    frameTime: number;
    frames?: number[];
    loop: boolean;
    frameCount: number;
  };
}

export interface InstalledTexturePack {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  iconUrl?: string;
  active: boolean;
  priority: number; // Higher number = higher priority
  importedAt: number;
  totalTextures: number;
  appliedTextures: number;
  conflictsCount: number;
  translations: BlockTranslationResult[];
  assets: TextureAssetRecord[];
  universalTextureAssets?: UniversalTextureAsset[];
  edition?: SourceEdition;
  customModels?: Array<{
    blockIdentifier: string;
    blockId: number;
    modelName: string;
    boxes: any[];
  }>;
}

export interface TextureGraphicSettings {
  filtering: 'nearest' | 'linear';
  mipmap: boolean;
  antiBleeding: boolean;
  preferredResolution: 0 | 16 | 32 | 64 | 128 | 256; // 0 = automatic
}

export interface ImportHistoryEntry {
  id: string;
  packName: string;
  version: string;
  origin: string;
  importedAt: number;
  assetsCount: number;
  conflictsResolved: number;
  summary: ImportSummaryReport;
  status: 'success' | 'partial' | 'failed';
}
