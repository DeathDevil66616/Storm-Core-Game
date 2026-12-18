/**
 * STORM CORE ENGINE — ARQUITETURA DE MATERIAIS & RESOLUÇÃO DE TEXTURAS
 * 
 * Separação conceitual estrita:
 * Block Identifier
 *   ↓
 * Block Definition
 *   ↓
 * Material / Texture Definition (Mapeamento de Faces)
 *   ↓
 * Active Texture Source (Base Texture -> Texture Pack -> User Override)
 *   ↓
 * Texture Asset (com resolução independente)
 *   ↓
 * Atlas Region (Slot dinâmico no Canvas/GPU)
 *   ↓
 * Renderer
 */

import { BlockFace, DEFAULT_TEXTURE_RESOLUTION, SupportedTextureResolution } from './BlockStandards';
import { resolveToStormCoreIdentifier } from './BlockIdentifierResolver';
import { getBlock } from './BlockRegistry';

// ============================================================================
// 1. DEFINIÇÃO DE TEXTURE ASSET
// ============================================================================

export type TextureSourceTier = 'base' | 'pack' | 'override';

export interface TextureAsset {
  /** Chave única do asset (ex: "sc:block/stone", "sc:block/grass_top") */
  key: string;
  /** Resolução do asset em pixels (ex: 64, ou 16, 32, 128) */
  resolution: number;
  /** Representação em Data URL ou URL remota */
  dataUrl?: string;
  /** Raw ImageData para manipulação e composição */
  imageData?: ImageData;
  /** Camada de procedência */
  sourceTier: TextureSourceTier;
  /** Nome legível do pacote ou fonte (ex: "Storm Core Base 64x", "Default Pack") */
  sourceName?: string;
  /** Timestamp de registro / atualização */
  updatedAt: number;
}

// ============================================================================
// 2. DEFINIÇÃO DE MAPEAMENTO DE TEXTURA POR FACE
// ============================================================================

export interface BlockTextureMapping {
  /** Chave do asset para a face superior (+Y) */
  top: string;
  /** Chave do asset para a face inferior (-Y) */
  bottom: string;
  /** Chave do asset para as faces laterais padrão (N, S, E, W) */
  side: string;
  /** Opcional: faces cardinais individuais se o bloco possuir lados orientados */
  north?: string;
  south?: string;
  east?: string;
  west?: string;
}

// ============================================================================
// 3. REGIÃO NO ATLAS DE TEXTURAS
// ============================================================================

export interface AtlasRegion {
  /** Índice do slot linear dentro do atlas (0..511) */
  slotIndex: number;
  col: number;
  row: number;
  /** Coordenadas UV normalizadas dentro da textura do atlas (0.0 .. 1.0) */
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
  /** Resolução do tile alocado */
  resolution: number;
}

// ============================================================================
// 4. MATERIAL DEFINITION (PROPRIEDADES FÍSICAS DE SUPERFÍCIE)
// ============================================================================

export interface BlockMaterialDefinition {
  blockIdentifier: string;
  textures: BlockTextureMapping;
  roughness: number;
  metalness: number;
  opacity: number;
  transparent: boolean;
  emissiveHex?: string;
  emissiveIntensity?: number;
}

// ============================================================================
// 5. REGISTRY DE FONTES DE TEXTURA COM PRIORIDADE HIERÁRQUICA
// ============================================================================

/**
 * Pipeline de Prioridade:
 * Nível 1: Base Texture (textura gerada procedural ou padrão do Storm Core)
 * Nível 2: Active Texture Pack (texturas injetadas por um pacote externo)
 * Nível 3: User Override (texturas pintadas/customizadas pelo usuário no Storm Core Creator)
 */
class TextureSourceRegistry {
  private baseTextures = new Map<string, TextureAsset>();
  private packTextures = new Map<string, TextureAsset>();
  private overrideTextures = new Map<string, TextureAsset>();

  // Mapeamento dinâmico de Asset Key -> Slot do Atlas
  private assetToAtlasSlot = new Map<string, number>();
  private atlasSlotToAsset = new Map<number, string>();
  private nextDynamicSlot = 380; // Inicia após blocos estáticos padrão

  // Mapeamento de Block Identifier -> Material Definition
  private blockMaterials = new Map<string, BlockMaterialDefinition>();

  public registerBaseAsset(key: string, asset: Partial<TextureAsset> & { resolution?: number }): TextureAsset {
    const fullAsset: TextureAsset = {
      key,
      resolution: asset.resolution || DEFAULT_TEXTURE_RESOLUTION,
      dataUrl: asset.dataUrl,
      imageData: asset.imageData,
      sourceTier: 'base',
      sourceName: asset.sourceName || 'Storm Core Base',
      updatedAt: Date.now(),
    };
    this.baseTextures.set(key, fullAsset);
    return fullAsset;
  }

  public registerPackAsset(key: string, asset: Partial<TextureAsset>): TextureAsset {
    const fullAsset: TextureAsset = {
      key,
      resolution: asset.resolution || DEFAULT_TEXTURE_RESOLUTION,
      dataUrl: asset.dataUrl,
      imageData: asset.imageData,
      sourceTier: 'pack',
      sourceName: asset.sourceName || 'Texture Pack',
      updatedAt: Date.now(),
    };
    this.packTextures.set(key, fullAsset);
    return fullAsset;
  }

  public registerOverrideAsset(key: string, asset: Partial<TextureAsset>): TextureAsset {
    const fullAsset: TextureAsset = {
      key,
      resolution: asset.resolution || DEFAULT_TEXTURE_RESOLUTION,
      dataUrl: asset.dataUrl,
      imageData: asset.imageData,
      sourceTier: 'override',
      sourceName: asset.sourceName || 'User Override',
      updatedAt: Date.now(),
    };
    this.overrideTextures.set(key, fullAsset);
    return fullAsset;
  }

  public removeOverrideAsset(key: string): void {
    this.overrideTextures.delete(key);
  }

  public clearPackAssets(): void {
    this.packTextures.clear();
  }

  /**
   * Resolve o TextureAsset final seguindo a hierarquia estrita de prioridade:
   * Override > Texture Pack > Base Texture
   */
  public resolveFinalAsset(assetKey: string): TextureAsset | null {
    if (this.overrideTextures.has(assetKey)) return this.overrideTextures.get(assetKey)!;
    if (this.packTextures.has(assetKey)) return this.packTextures.get(assetKey)!;
    if (this.baseTextures.has(assetKey)) return this.baseTextures.get(assetKey)!;

    // Check fallback normalized keys
    const cleanKey = assetKey
      .replace(/^sc:block\//, 'sc:')
      .replace(/_(top|bottom|side|north|south|east|west)$/, '');
    if (this.overrideTextures.has(cleanKey)) return this.overrideTextures.get(cleanKey)!;
    if (this.packTextures.has(cleanKey)) return this.packTextures.get(cleanKey)!;
    if (this.baseTextures.has(cleanKey)) return this.baseTextures.get(cleanKey)!;

    return null;
  }

  /**
   * Associa uma chave de textura a um slot do atlas (estático ou alocado dinamicamente).
   */
  public bindAssetToAtlasSlot(assetKey: string, slotIndex: number): void {
    this.assetToAtlasSlot.set(assetKey, slotIndex);
    this.atlasSlotToAsset.set(slotIndex, assetKey);
  }

  /**
   * Retorna o slot do atlas associado à chave de asset, alocando um se não existir.
   */
  public getOrCreateAtlasSlot(assetKey: string): number {
    if (this.assetToAtlasSlot.has(assetKey)) {
      return this.assetToAtlasSlot.get(assetKey)!;
    }

    const cleanKey = assetKey
      .replace(/^sc:block\//, 'sc:')
      .replace(/_(top|bottom|side|north|south|east|west)$/, '');
    const blk = getBlock(cleanKey) || getBlock(assetKey);
    if (blk) {
      let slot = blk.tileSide;
      if (assetKey.endsWith('_top')) slot = blk.tileTop;
      else if (assetKey.endsWith('_bottom')) slot = blk.tileBottom;
      this.bindAssetToAtlasSlot(assetKey, slot);
      return slot;
    }

    const allocated = this.nextDynamicSlot++;
    this.bindAssetToAtlasSlot(assetKey, allocated);
    return allocated;
  }

  public getAssetKeyFromSlot(slotIndex: number): string | undefined {
    return this.atlasSlotToAsset.get(slotIndex);
  }

  /**
   * Registra a definição de material de um bloco.
   */
  public registerBlockMaterial(mat: BlockMaterialDefinition): void {
    const scId = resolveToStormCoreIdentifier(mat.blockIdentifier);
    this.blockMaterials.set(scId, mat);
  }

  public getBlockMaterial(blockIdentifier: string): BlockMaterialDefinition | undefined {
    const scId = resolveToStormCoreIdentifier(blockIdentifier);
    return this.blockMaterials.get(scId);
  }

  /**
   * Resolve a chave de textura e o índice do atlas para uma face específica de um bloco.
   */
  public resolveBlockFaceTexture(
    blockIdentifier: string,
    face: BlockFace = 'side'
  ): { assetKey: string; atlasSlot: number; asset: TextureAsset | null } {
    const scId = resolveToStormCoreIdentifier(blockIdentifier);
    const mat = this.getBlockMaterial(scId);

    let assetKey: string;
    if (mat) {
      if (face === 'top') assetKey = mat.textures.top;
      else if (face === 'bottom') assetKey = mat.textures.bottom;
      else if (face === 'north' && mat.textures.north) assetKey = mat.textures.north;
      else if (face === 'south' && mat.textures.south) assetKey = mat.textures.south;
      else if (face === 'east' && mat.textures.east) assetKey = mat.textures.east;
      else if (face === 'west' && mat.textures.west) assetKey = mat.textures.west;
      else assetKey = mat.textures.side;
    } else {
      // Fallback determinístico baseado no nome do bloco
      const plain = scId.startsWith('sc:') ? scId.slice(3) : scId;
      assetKey = `sc:block/${plain}_${face}`;
    }

    const atlasSlot = this.getOrCreateAtlasSlot(assetKey);
    const asset = this.resolveFinalAsset(assetKey);

    return { assetKey, atlasSlot, asset };
  }
}

/** Instância singleton global do registro de materiais e texturas */
export const TexturePipeline = new TextureSourceRegistry();
