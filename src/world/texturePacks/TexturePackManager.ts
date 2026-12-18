/**
 * STORM CORE ENGINE — TEXTURE PACK MANAGER
 * 
 * Gerencia a lista de pacotes de textura instalados, ativação/desativação,
 * prioridades, configurações gráficas de filtragem/mipmaps e persistência.
 */

import type { InstalledTexturePack, TextureGraphicSettings, FaceRole } from './types';
import type { CustomWorkerBox } from './TexturePackCustomModelRegistry';
import { BLOCK_DEFS } from '../BlockRegistry';
import { TextureRuntimeResolver } from './TextureRuntimeResolver';
import { UniversalRuntimeRegistry } from '../content/UniversalRuntimeRegistry';

const STORAGE_KEY_PACKS = 'storm_core_installed_texture_packs_v1';
const STORAGE_KEY_SETTINGS = 'storm_core_texture_graphic_settings_v2';

type ManagerListener = (packs: InstalledTexturePack[], settings: TextureGraphicSettings) => void;

export class TexturePackManager {
  private static installedPacks: InstalledTexturePack[] = [];
  private static settings: TextureGraphicSettings = {
    filtering: 'nearest',
    mipmap: false,
    antiBleeding: true,
    preferredResolution: 16,
  };
  private static listeners = new Set<ManagerListener>();
  private static isInitialized = false;

  private static normalizeRes(res?: number): 16 | 32 | 64 {
    if (res === 16 || res === 32 || res === 64) return res;
    return 16;
  }

  public static init(): void {
    if (this.isInitialized) return;
    this.isInitialized = true;

    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        // Carregar configurações gráficas
        const rawSettings = localStorage.getItem(STORAGE_KEY_SETTINGS);
        if (rawSettings) {
          const parsedSettings = JSON.parse(rawSettings);
          this.settings = {
            ...this.settings,
            ...parsedSettings,
            preferredResolution: this.normalizeRes(parsedSettings?.preferredResolution),
          };
        }

        // Carregar pacotes instalados
        const rawPacks = localStorage.getItem(STORAGE_KEY_PACKS);
        if (rawPacks) {
          const parsed = JSON.parse(rawPacks);
          if (Array.isArray(parsed)) {
            this.installedPacks = parsed;
            // Se houver pacotes ativos previamente salvos, aplicar ao runtime
            const hasActive = this.installedPacks.some(p => p.active);
            if (hasActive) {
              TextureRuntimeResolver.applyToRuntime(this.installedPacks, this.settings);
            } else if (this.settings.preferredResolution !== 16 || this.settings.filtering !== 'nearest' || this.settings.mipmap) {
              TextureRuntimeResolver.restoreDefaultTextures(this.settings);
            }
          }
        } else if (this.settings.preferredResolution !== 16 || this.settings.filtering !== 'nearest' || this.settings.mipmap) {
          TextureRuntimeResolver.restoreDefaultTextures(this.settings);
        }
      }
    } catch (e) {
      console.warn('[TexturePackManager] Erro ao carregar dados:', e);
    }
  }

  public static subscribe(listener: ManagerListener): () => void {
    this.init();
    this.listeners.add(listener);
    listener([...this.installedPacks], { ...this.settings });
    return () => {
      this.listeners.delete(listener);
    };
  }

  private static notify(): void {
    for (const listener of this.listeners) {
      listener([...this.installedPacks], { ...this.settings });
    }
    this.save();
  }

  public static getInstalledPacks(): InstalledTexturePack[] {
    this.init();
    return [...this.installedPacks];
  }

  public static getActivePack(): InstalledTexturePack | undefined {
    this.init();
    return [...this.installedPacks]
      .filter(p => p.active)
      .sort((a, b) => b.priority - a.priority)[0];
  }

  public static getGraphicSettings(): TextureGraphicSettings {
    this.init();
    return { ...this.settings };
  }

  public static getSettings(): TextureGraphicSettings {
    return this.getGraphicSettings();
  }

  public static updateGraphicSettings(newSettings: Partial<TextureGraphicSettings>): void {
    this.init();
    const merged = { ...this.settings, ...newSettings };
    if (newSettings.preferredResolution !== undefined) {
      merged.preferredResolution = this.normalizeRes(newSettings.preferredResolution);
    }
    this.settings = merged;
    this.notify();
    this.applyCurrentState();
  }

  /**
   * Adiciona ou atualiza um pacote instalado.
   */
  public static async installPack(pack: InstalledTexturePack): Promise<void> {
    this.init();

    // Atribuir prioridade mais alta para o novo pacote importado
    const highestPriority = this.installedPacks.reduce((max, p) => Math.max(max, p.priority), 0);
    pack.priority = highestPriority + 1;
    pack.active = true;

    // Remover versão anterior se mesmo ID
    const idx = this.installedPacks.findIndex(p => p.id === pack.id || p.name === pack.name);
    if (idx >= 0) {
      this.installedPacks[idx] = pack;
    } else {
      this.installedPacks.push(pack);
    }

    this.notify();
    await this.applyCurrentState();
  }

  /**
   * Alterna estado ativo/inativo de um pacote.
   */
  public static async togglePackActive(packId: string): Promise<void> {
    this.init();
    const pack = this.installedPacks.find(p => p.id === packId);
    if (!pack) return;

    pack.active = !pack.active;
    this.notify();
    await this.applyCurrentState();
  }

  /**
   * Reordena a prioridade de um pacote (sobe ou desce na pilha).
   */
  public static async movePriority(packId: string, direction: 'up' | 'down'): Promise<void> {
    this.init();
    const sorted = [...this.installedPacks].sort((a, b) => a.priority - b.priority);
    const index = sorted.findIndex(p => p.id === packId);
    if (index === -1) return;

    if (direction === 'up' && index < sorted.length - 1) {
      const next = sorted[index + 1];
      const temp = sorted[index].priority;
      sorted[index].priority = next.priority;
      next.priority = temp;
    } else if (direction === 'down' && index > 0) {
      const prev = sorted[index - 1];
      const temp = sorted[index].priority;
      sorted[index].priority = prev.priority;
      prev.priority = temp;
    }

    this.installedPacks = sorted;
    this.notify();
    await this.applyCurrentState();
  }

  /**
   * Remove permanentemente um pacote instalado da lista.
   */
  public static async removePack(packId: string): Promise<void> {
    this.init();
    this.installedPacks = this.installedPacks.filter(p => p.id !== packId);
    UniversalRuntimeRegistry.getInstance().unregisterBySourceId(packId);
    this.notify();
    await this.applyCurrentState();
  }

  /**
   * Cria um novo pacote de texturas & modelos 3D customizado pronto para edição livre.
   */
  public static async createCustomPack(name: string, description?: string): Promise<InstalledTexturePack> {
    this.init();
    const maxPriority = this.installedPacks.reduce((max, p) => Math.max(max, p.priority), 0);
    const newPack: InstalledTexturePack = {
      id: `pack_custom_${Date.now()}`,
      name: name.trim() || 'Pacote Customizado 3D',
      version: '1.0.0',
      author: 'Criador Local',
      description: description?.trim() || 'Pacote de texturas e modelos 3D customizáveis em tempo real.',
      active: true,
      priority: maxPriority + 1,
      importedAt: Date.now(),
      totalTextures: 0,
      appliedTextures: 0,
      conflictsCount: 0,
      translations: [],
      assets: [],
      edition: 'mixed',
      customModels: [],
    };
    this.installedPacks.push(newPack);
    this.notify();
    await this.applyCurrentState();
    return newPack;
  }

  /**
   * Altera ou adiciona livremente uma textura customizada para qualquer bloco em qualquer pacote de textura.
   */
  public static async setPackBlockTexture(
    packId: string,
    blockId: number,
    faceRole: FaceRole,
    dataUrl: string
  ): Promise<void> {
    this.init();
    const pack = this.installedPacks.find(p => p.id === packId);
    const def = BLOCK_DEFS[blockId];
    if (!pack || !def) return;

    const existingIdx = pack.translations.findIndex(
      t => t.targetNumericId === blockId && t.faceRole === faceRole
    );

    const translationEntry = {
      sourcePath: `custom/${def.name}_${faceRole}.png`,
      sourceKey: `${def.name}_${faceRole}`,
      cleanedKey: def.name,
      targetIdentifier: def.identifier,
      targetNumericId: def.id,
      targetName: def.name,
      faceRole,
      tileIndex: faceRole === 'top' ? def.tileTop : faceRole === 'bottom' ? def.tileBottom : def.tileSide,
      dataUrl,
      resolution: { width: 64, height: 64 },
      confidence: 'exact' as const,
      resolved: true,
    };

    if (existingIdx >= 0) {
      pack.translations[existingIdx] = translationEntry;
    } else {
      pack.translations.push(translationEntry);
    }

    pack.appliedTextures = pack.translations.filter(t => t.resolved).length;
    pack.totalTextures = Math.max(pack.totalTextures, pack.appliedTextures);

    this.notify();
    await this.applyCurrentState();
  }

  /**
   * Remove overrides de textura de um bloco específico dentro de um pacote de textura.
   */
  public static async removePackBlockTexture(packId: string, blockId: number, faceRole?: FaceRole): Promise<void> {
    this.init();
    const pack = this.installedPacks.find(p => p.id === packId);
    if (!pack) return;

    pack.translations = pack.translations.filter(
      t => !(t.targetNumericId === blockId && (!faceRole || t.faceRole === faceRole))
    );
    pack.appliedTextures = pack.translations.filter(t => t.resolved).length;

    this.notify();
    await this.applyCurrentState();
  }

  /**
   * Define ou altera livremente o modelo 3D de qualquer bloco dentro de qualquer pacote de textura.
   */
  public static async setPackBlock3DModel(
    packId: string,
    blockId: number,
    boxes: CustomWorkerBox[],
    modelName?: string
  ): Promise<void> {
    this.init();
    const pack = this.installedPacks.find(p => p.id === packId);
    const def = BLOCK_DEFS[blockId];
    if (!pack || !def) return;

    if (!pack.customModels) {
      pack.customModels = [];
    }

    const existingIdx = pack.customModels.findIndex(m => m.blockId === blockId);
    const entry = {
      blockIdentifier: def.identifier,
      blockId: def.id,
      modelName: modelName || `${def.name}_3d`,
      boxes,
    };

    if (existingIdx >= 0) {
      pack.customModels[existingIdx] = entry;
    } else {
      pack.customModels.push(entry);
    }

    this.notify();
    await this.applyCurrentState();
  }

  /**
   * Remove o modelo 3D customizado de um bloco em um pacote de textura (restaurando a geometria padrão).
   */
  public static async removePackBlock3DModel(packId: string, blockId: number): Promise<void> {
    this.init();
    const pack = this.installedPacks.find(p => p.id === packId);
    if (!pack || !pack.customModels) return;

    pack.customModels = pack.customModels.filter(m => m.blockId !== blockId);
    this.notify();
    await this.applyCurrentState();
  }

  /**
   * Força o recarregamento imediato das texturas em runtime.
   */
  public static async reloadTextures(): Promise<void> {
    await this.applyCurrentState();
  }

  /**
   * Aplica a configuração de texturas e o pacote específico configurado para um determinado mundo.
   */
  public static async applyWorldTextureConfig(
    activePackId?: string | null,
    graphicSettings?: Partial<TextureGraphicSettings>
  ): Promise<void> {
    this.init();
    if (graphicSettings) {
      const nextRes =
        graphicSettings.preferredResolution === 16 ||
        graphicSettings.preferredResolution === 32 ||
        graphicSettings.preferredResolution === 64
          ? graphicSettings.preferredResolution
          : this.settings.preferredResolution;
      this.settings = {
        ...this.settings,
        ...graphicSettings,
        preferredResolution: this.normalizeRes(nextRes),
      };
    }
    for (const pack of this.installedPacks) {
      pack.active = !!activePackId && (pack.id === activePackId || pack.name === activePackId);
    }
    this.notify();
    await this.applyCurrentState();
  }

  /**
   * Restaura integralmente as texturas padrão do Storm Core desativando temporariamente pacotes.
   */
  public static async restoreDefaultTextures(): Promise<void> {
    this.init();
    for (const p of this.installedPacks) {
      p.active = false;
    }
    this.notify();
    TextureRuntimeResolver.restoreDefaultTextures(this.settings);
  }

  private static async applyCurrentState(): Promise<void> {
    const activePacks = this.installedPacks.filter(p => p.active);
    if (activePacks.length === 0) {
      TextureRuntimeResolver.restoreDefaultTextures(this.settings);
    } else {
      await TextureRuntimeResolver.applyToRuntime(this.installedPacks, this.settings);
    }
  }

  private static save(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(STORAGE_KEY_PACKS, JSON.stringify(this.installedPacks));
        localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(this.settings));
      }
    } catch (e) {
      console.warn('[TexturePackManager] Falha ao persistir:', e);
    }
  }
}
