/**
 * STORM CORE ENGINE — UNIVERSAL CONTENT LAYER
 * FOUNDATION TYPES & SPECIFICATIONS
 * 
 * Filosofia: "Content -> Resource -> Asset -> Target -> Reference -> Runtime"
 * Um pacote parcialmente incompatível não deve falhar. O jogo deve aproveitar
 * tudo o que compreende e descartar/ignorar apenas o que não possui suporte ou alvo.
 */

// ============================================================================
// 1. CONTENT TYPES (EXTENSIBLE TAXONOMY)
// ============================================================================

export type ContentType =
  | 'TEXTURE'
  | 'MODEL'
  | 'ANIMATION'
  | 'MATERIAL'
  | 'SHADER'
  | 'SOUND'
  | 'PARTICLE'
  | 'ENTITY'
  | 'ITEM'
  | 'BLOCK'
  | 'VEGETATION'
  | 'UI'
  | 'HUD'
  | 'BEHAVIOR'
  | 'SCRIPT'
  | 'MECHANIC'
  | 'CONFIGURATION'
  | 'PACKAGE'
  | 'EXTENSION'
  | 'MOD';

// ============================================================================
// 2. NORMALIZED ASSET STATES
// ============================================================================

export type AssetState =
  | 'DISCOVERED'
  | 'ANALYZED'
  | 'VALID'
  | 'INVALID'
  | 'SUPPORTED'
  | 'UNSUPPORTED'
  | 'IMPORTED'
  | 'SKIPPED'
  | 'DISCARDED'
  | 'CONFLICT'
  | 'OVERRIDDEN'
  | 'MISSING_TARGET'
  | 'MISSING_DEPENDENCY'
  | 'FAILED';

// ============================================================================
// 3. TARGET RESOLUTION STATUSES
// ============================================================================

export type TargetResolutionStatus =
  | 'TARGET_EXISTS'
  | 'TARGET_NOT_FOUND'
  | 'TARGET_UNSUPPORTED'
  | 'TARGET_INVALID';

// ============================================================================
// 4. SOURCE TAXONOMY
// ============================================================================

export type ContentSourceType =
  | 'BaseGame'
  | 'ResourcePack'
  | 'BehaviorPack'
  | 'AddOn'
  | 'StormPackage'
  | 'Plugin'
  | 'ExternalTool'
  | 'Project'
  | 'UserOverride';

export interface ContentSource {
  type: ContentSourceType;
  id: string;
  name: string;
  version?: string;
  author?: string;
  uri?: string;
  priority?: number;
}

// ============================================================================
// 5. TARGET REFERENCE & DEFINITIONS
// ============================================================================

export interface TargetRef {
  /** Categoria do elemento (ex: ENTITY, BLOCK, ITEM, TEXTURE, ANIMATION) */
  category: ContentType;
  /** Namespace (ex: "sc", "minecraft") */
  namespace: string;
  /** Identificador do alvo (ex: "pig", "stone", "iron_sword") */
  id: string;
  /** Sub-alvo opcional (ex: face da textura "top", ação da animação "walk", parte "head") */
  subpath?: string;
  /** Representação canônica normalizada (ex: "entity:sc:pig", "block:sc:stone", "texture:sc:stone:top") */
  canonical: string;
  /** String original de entrada */
  raw: string;
}

export interface TargetDefinition {
  canonical: string;
  category: ContentType;
  namespace: string;
  id: string;
  name: string;
  supported: boolean;
  aliases?: string[];
  subpaths?: string[];
  metadata?: Record<string, unknown>;
}

export interface TargetResolutionResult {
  status: TargetResolutionStatus;
  canonicalTarget: string;
  targetRef?: TargetRef;
  isSupported: boolean;
  exists: boolean;
  category?: ContentType;
  targetDefinition?: TargetDefinition;
  message?: string;
}

// ============================================================================
// 6. UNIVERSAL ASSET IDENTITY & ASSET
// ============================================================================

export interface UniversalAssetIdentity {
  /** ID estável único do asset (ex: "asset_pack123_pig_texture_walk") */
  id: string;
  /** UUID universal para desambiguação */
  uuid: string;
  /** Namespace oficial do asset (ex: "sc", "custom", "minecraft") */
  namespace: string;
  /** Categoria lógica de conteúdo */
  type: ContentType;
  /** Alvo ao qual este asset se destina */
  target: string;
  /** Referência decomposta ao alvo */
  targetRef?: TargetRef;
  /** Procedência/origem do recurso */
  source: ContentSource;
  /** Versão do asset ou do pacote originário */
  version: string;
  /** Estado de ciclo de vida normalizado */
  state: AssetState;
  /** Metadados extensíveis */
  metadata: Record<string, unknown>;
  /** Dependências opcionais deste asset (outros IDs de assets) */
  dependencies?: string[];
  /** Referências lógicas associadas */
  references?: string[];
  /** Nível de compatibilidade com o motor */
  compatibility?: {
    minEngineVersion?: string;
    supported: boolean;
    reason?: string;
  };
  /** Prioridade de sobreposição (números maiores têm precedência) */
  priority?: number;
  createdAt: number;
  updatedAt: number;
}

export interface UniversalAsset<TData = unknown> {
  identity: UniversalAssetIdentity;
  /** Payload de dados (ex: DataURL, JSON parsed, binary Uint8Array, geometry, etc.) */
  data?: TData;
  /** Tipo MIME ou formato bruto (ex: "image/png", "application/json") */
  mimeType?: string;
  /** Hash determinístico do conteúdo */
  hash?: string;
  /** Tamanho em bytes */
  size?: number;
}

// ============================================================================
// 7. IMPORT RESULT & AUDIT TRACKING
// ============================================================================

export interface ResourceImportStatus {
  resourcePath: string;
  filename: string;
  assetId?: string;
  target: string;
  type: ContentType;
  status: AssetState;
  reason?: string;
  sourceType: ContentSourceType;
  details?: Record<string, unknown>;
}

export interface UniversalImportResult {
  packageId: string;
  packageName: string;
  format?: string;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED' | 'SKIPPED';
  totalDetected: number;
  imported: number;
  skipped: number;
  discarded: number;
  conflicts: number;
  overridden: number;
  warnings: string[];
  errors: string[];
  resourceResults: ResourceImportStatus[];
  durationMs: number;
  timestamp: number;
}

// ============================================================================
// 8. RAW INCOMING CONTENT ITEM (FOR ANALYZER / INTERPRETER)
// ============================================================================

export interface RawContentItem {
  path: string;
  filename: string;
  extension: string;
  size: number;
  binaryData?: Uint8Array;
  textData?: string;
  dataUrl?: string;
  inferredType?: ContentType;
  declaredTarget?: string;
  metadata?: Record<string, unknown>;
}
