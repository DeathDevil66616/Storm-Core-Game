/**
 * STORM CORE ENGINE — UNIVERSAL RUNTIME ASSET REGISTRY
 * 
 * Camada central de execução responsável por registrar, indexar e resolver
 * todos os recursos normalizados consumidos pelo runtime do jogo.
 * 
 * Responsabilidades:
 * - registerAsset(asset)
 * - resolveAsset(target)
 * - resolveTexture(target)
 * - resolveModel(target)
 * - resolveAnimation(target)
 * - resolveBehavior(target)
 * - Rastreamento estrito de Source e Prioridade
 * - Integração transparente com TexturePipeline e RenderableRegistry existentes
 */

import {
  UniversalAsset,
  ContentType,
  ContentSourceType,
  TargetRef,
} from './types';
import { TargetResolver } from './TargetResolver';
import { TexturePipeline } from '../BlockMaterialArchitecture';
import { VegetationRenderRegistry } from '../renderables/VegetationRenderRegistry';
import type { VegetationRenderDefinition } from '../renderables/types';

export type AssetChangeSubscriber = (assets: UniversalAsset[]) => void;

export class UniversalRuntimeRegistry {
  private static instance: UniversalRuntimeRegistry | null = null;

  // Mapa principal por Asset ID único
  private assetsById = new Map<string, UniversalAsset>();

  // Índice por Canonical Target -> Lista ordenada por prioridade
  private assetsByTarget = new Map<string, UniversalAsset[]>();

  // Índice por ContentType -> Set de Asset IDs
  private assetsByType = new Map<ContentType, Set<string>>();

  // Índice por Source ID
  private assetsBySourceId = new Map<string, Set<string>>();

  // Subscritores para reatividade
  private subscribers = new Set<AssetChangeSubscriber>();

  private constructor() {}

  public static getInstance(): UniversalRuntimeRegistry {
    if (!this.instance) {
      this.instance = new UniversalRuntimeRegistry();
    }
    return this.instance;
  }

  /**
   * Registra formalmente um Asset Universal no registry de execução.
   * Mantém ordenação de prioridade para resolução de substituições (overrides).
   */
  public registerAsset<TData = unknown>(asset: UniversalAsset<TData>): void {
    const id = asset.identity.id;
    this.assetsById.set(id, asset as UniversalAsset);

    // Indexar por Tipo
    const type = asset.identity.type;
    if (!this.assetsByType.has(type)) {
      this.assetsByType.set(type, new Set());
    }
    this.assetsByType.get(type)!.add(id);

    // Indexar por Origem (Source)
    const sourceId = asset.identity.source.id;
    if (!this.assetsBySourceId.has(sourceId)) {
      this.assetsBySourceId.set(sourceId, new Set());
    }
    this.assetsBySourceId.get(sourceId)!.add(id);

    // Resolver Target Canônico para indexação de consulta
    const resolution = TargetResolver.resolveTarget(asset.identity.target, type);
    const targetKey = resolution.canonicalTarget || asset.identity.target.toLowerCase();

    if (!this.assetsByTarget.has(targetKey)) {
      this.assetsByTarget.set(targetKey, []);
    }

    const targetList = this.assetsByTarget.get(targetKey)!;
    // Remover versão anterior do mesmo asset se existir
    const existingIndex = targetList.findIndex(a => a.identity.id === id);
    if (existingIndex !== -1) {
      targetList.splice(existingIndex, 1);
    }

    // Inserir ordenado por prioridade decrescente
    const priority = this.calculateAssetPriority(asset);
    let insertIndex = targetList.findIndex(a => this.calculateAssetPriority(a) < priority);
    if (insertIndex === -1) {
      targetList.push(asset as UniversalAsset);
    } else {
      targetList.splice(insertIndex, 0, asset as UniversalAsset);
    }

    // Se o asset for de Textura, integrar retrocompativelmente com TexturePipeline
    if (type === 'TEXTURE' && typeof asset.data === 'string') {
      const isOverride = asset.identity.source.type === 'UserOverride';
      if (isOverride) {
        TexturePipeline.registerOverrideAsset(asset.identity.target, {
          key: asset.identity.target,
          dataUrl: asset.data,
          sourceName: asset.identity.source.name,
        });
      } else {
        TexturePipeline.registerPackAsset(asset.identity.target, {
          key: asset.identity.target,
          dataUrl: asset.data,
          sourceName: asset.identity.source.name,
        });
      }
    }

    this.notifySubscribers();
  }

  /**
   * Resolve o asset de maior prioridade para um determinado alvo lógico.
   */
  public resolveAsset<TData = unknown>(target: string | TargetRef): UniversalAsset<TData> | null {
    const rawTarget = typeof target === 'string' ? target : target.canonical;
    const resolution = TargetResolver.resolveTarget(rawTarget);
    const targetKey = resolution.canonicalTarget || rawTarget.toLowerCase();

    const candidates = this.assetsByTarget.get(targetKey);
    if (candidates && candidates.length > 0) {
      return candidates[0] as UniversalAsset<TData>;
    }

    // Fallback: verificar pelo raw original
    const fallbackCandidates = this.assetsByTarget.get(rawTarget.toLowerCase());
    if (fallbackCandidates && fallbackCandidates.length > 0) {
      return fallbackCandidates[0] as UniversalAsset<TData>;
    }

    return null;
  }

  /**
   * Resolve a URL de textura final para um alvo (ex: "block:stone:top", "pig:skin").
   */
  public resolveTexture(target: string, fallbackUrl?: string): string | null {
    const asset = this.resolveAsset<string>(target);
    if (asset && typeof asset.data === 'string') {
      return asset.data;
    }
    return fallbackUrl || null;
  }

  /**
   * Resolve um modelo geométrico associado a um alvo.
   */
  public resolveModel<TModel = unknown>(target: string): TModel | null {
    const asset = this.resolveAsset<TModel>(target);
    if (asset && (asset.identity.type === 'MODEL' || asset.identity.type === 'BLOCK')) {
      return asset.data as TModel;
    }
    return null;
  }

  /**
   * Resolve dados de animação para um alvo (ex: "animation:sc:pig.walk").
   */
  public resolveAnimation<TAnim = unknown>(target: string): TAnim | null {
    const asset = this.resolveAsset<TAnim>(target);
    if (asset && asset.identity.type === 'ANIMATION') {
      return asset.data as TAnim;
    }
    return null;
  }

  /**
   * Resolve comportamento ou script para um alvo (ex: "behavior:sc:pig").
   */
  public resolveBehavior<TBehavior = unknown>(target: string): TBehavior | null {
    const asset = this.resolveAsset<TBehavior>(target);
    if (asset && (asset.identity.type === 'BEHAVIOR' || asset.identity.type === 'SCRIPT')) {
      return asset.data as TBehavior;
    }
    return null;
  }

  /**
   * Resolve a definição de renderização desacoplada de vegetação para um alvo
   * (ex: "vegetation:sc:fern", "sc:poppy").
   * Conecta a camada Universal com VegetationRenderRegistry (PROMPT 3).
   */
  public resolveVegetationRender(target: string): VegetationRenderDefinition | null {
    const asset = this.resolveAsset<VegetationRenderDefinition>(target);
    if (asset && asset.identity.type === 'VEGETATION' && asset.data) {
      return asset.data;
    }
    return VegetationRenderRegistry.resolveVegetationRender(target);
  }

  /**
   * Resolve um Asset de UI / HUD (ex: "ui:sc:hotbar", "hud:sc:crosshair", "ui:sc:main_menu").
   */
  public resolveUiAsset<TUi = unknown>(target: string): TUi | null {
    const normalized = target.startsWith('ui:') || target.startsWith('hud:') ? target : `ui:sc:${target}`;
    const asset = this.resolveAsset<TUi>(normalized);
    if (asset && (asset.identity.type === 'UI' || asset.identity.type === 'HUD') && asset.data) {
      return asset.data;
    }
    return null;
  }

  /**
   * Resolve um Asset de Som (ex: "sound:sc:step_grass", "sound:sc:break_stone").
   */
  public resolveSound<TSound = unknown>(target: string): TSound | null {
    const normalized = target.startsWith('sound:') ? target : `sound:sc:${target}`;
    const asset = this.resolveAsset<TSound>(normalized);
    if (asset && asset.identity.type === 'SOUND' && asset.data) {
      return asset.data;
    }
    return null;
  }

  /**
   * Resolve um Asset de Shader (ex: "shader:sc:vibrant_realism").
   */
  public resolveShader<TShader = unknown>(target: string): TShader | null {
    const normalized = target.startsWith('shader:') ? target : `shader:sc:${target}`;
    const asset = this.resolveAsset<TShader>(normalized);
    if (asset && (asset.identity.type === 'SHADER' || asset.identity.type === 'MATERIAL') && asset.data) {
      return asset.data;
    }
    return null;
  }

  /**
   * Retorna todos os assets registrados no runtime.
   */
  public getAllAssets(): UniversalAsset[] {
    return Array.from(this.assetsById.values());
  }

  /**
   * Obtém todos os assets registrados de uma categoria de conteúdo específica.
   */
  public getAssetsByType(type: ContentType): UniversalAsset[] {
    const ids = this.assetsByType.get(type);
    if (!ids) return [];
    return Array.from(ids)
      .map(id => this.assetsById.get(id))
      .filter((a): a is UniversalAsset => a !== undefined);
  }

  /**
   * Obtém todos os assets originados por um tipo de fonte específica.
   */
  public getAssetsBySourceType(sourceType: ContentSourceType): UniversalAsset[] {
    return Array.from(this.assetsById.values()).filter(
      a => a.identity.source.type === sourceType
    );
  }

  /**
   * Remove todos os assets de uma fonte/pacote (ex: desinstalação de pacote).
   */
  public unregisterBySourceId(sourceId: string): number {
    const ids = this.assetsBySourceId.get(sourceId);
    if (!ids || ids.size === 0) return 0;

    let removed = 0;
    for (const id of Array.from(ids)) {
      const asset = this.assetsById.get(id);
      if (asset) {
        this.assetsById.delete(id);

        // Remover do índice por tipo
        this.assetsByType.get(asset.identity.type)?.delete(id);

        // Remover do índice por alvo
        const res = TargetResolver.resolveTarget(asset.identity.target, asset.identity.type);
        const targetKey = res.canonicalTarget || asset.identity.target.toLowerCase();
        const list = this.assetsByTarget.get(targetKey);
        if (list) {
          const idx = list.findIndex(a => a.identity.id === id);
          if (idx !== -1) list.splice(idx, 1);
        }

        removed++;
      }
    }

    this.assetsBySourceId.delete(sourceId);
    this.notifySubscribers();
    return removed;
  }

  /**
   * Limpa integralmente todos os registros de assets em runtime.
   */
  public clearAll(): void {
    this.assetsById.clear();
    this.assetsByTarget.clear();
    this.assetsByType.clear();
    this.assetsBySourceId.clear();
    this.notifySubscribers();
  }

  /**
   * Retorna estatísticas de contagem de assets registrados.
   */
  public getStats(): { total: number; byType: Record<string, number> } {
    const byType: Record<string, number> = {};
    for (const [type, set] of this.assetsByType.entries()) {
      byType[type] = set.size;
    }
    return {
      total: this.assetsById.size,
      byType,
    };
  }

  /**
   * Assina notificações de mudança no registro de runtime.
   */
  public subscribe(callback: AssetChangeSubscriber): () => void {
    this.subscribers.add(callback);
    return () => {
      this.subscribers.delete(callback);
    };
  }

  private notifySubscribers(): void {
    if (this.subscribers.size === 0) return;
    const all = Array.from(this.assetsById.values());
    for (const sub of this.subscribers) {
      try {
        sub(all);
      } catch (err) {
        console.error('[UniversalRuntimeRegistry] Erro ao notificar assinante:', err);
      }
    }
  }

  /**
   * Calcula a prioridade numérica baseada no tipo de origem e na prioridade declarada.
   * UserOverride (3000) > Plugin/StormPackage (2000) > AddOn/ResourcePack (1000) > BaseGame (0)
   */
  private calculateAssetPriority(asset: UniversalAsset): number {
    const baseSourcePriority: Record<ContentSourceType, number> = {
      UserOverride: 3000,
      Plugin: 2200,
      ExternalTool: 2100,
      StormPackage: 2000,
      Project: 1500,
      BehaviorPack: 1200,
      AddOn: 1100,
      ResourcePack: 1000,
      BaseGame: 0,
    };

    const sourceTier = baseSourcePriority[asset.identity.source.type] ?? 500;
    const explicitPriority = asset.identity.priority ?? asset.identity.source.priority ?? 0;
    return sourceTier + explicitPriority;
  }
}
