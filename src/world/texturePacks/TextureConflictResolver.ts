/**
 * STORM CORE ENGINE — TEXTURE CONFLICT RESOLVER
 * 
 * Detecta e gerencia conflitos quando um novo pacote fornece texturas
 * para blocos que já possuem texturas customizadas ativas no jogo.
 */

import type { BlockTranslationResult, ConflictDetection, InstalledTexturePack } from './types';
import { getBlock } from '../BlockRegistry';
import { getBlockIconUrl } from '../TextureAtlas';

export class TextureConflictResolver {
  /**
   * Identifica quais traduções do novo pacote entram em conflito com a configuração atual.
   * Se já existirem pacotes instalados ativos ou modificações, detecta o conflito.
   */
  public static detectConflicts(
    incomingTranslations: BlockTranslationResult[],
    activePacks: InstalledTexturePack[],
    newPackName: string
  ): ConflictDetection[] {
    const conflicts: ConflictDetection[] = [];

    // Mapear blocos atualmente sobrescritos por pacotes ativos
    const currentActiveSources = new Map<string, { packName: string; previewUrl?: string }>();
    for (const pack of activePacks) {
      if (!pack.active) continue;
      for (const t of pack.translations) {
        currentActiveSources.set(t.targetIdentifier, {
          packName: pack.name,
          previewUrl: t.textures.side || t.textures.all || t.textures.top,
        });
      }
    }

    for (const item of incomingTranslations) {
      const blockId = item.targetIdentifier;
      const blockDef = item.blockDef || getBlock(blockId);
      const blockName = blockDef ? blockDef.name : item.targetId;

      const newPreviewUrl = item.textures.side || item.textures.all || item.textures.top;

      if (currentActiveSources.has(blockId)) {
        const current = currentActiveSources.get(blockId)!;
        conflicts.push({
          blockIdentifier: blockId,
          blockName,
          currentSource: current.packName,
          newSource: newPackName,
          currentPreviewUrl: current.previewUrl,
          newPreviewUrl,
          resolutionChoice: 'use_new', // Default sugestivo
        });
      } else {
        // Conflito conceitual com a textura padrão do Storm Core
        // (registrado para clareza e transparência conforme requisito 10)
        const defaultIcon = blockDef ? getBlockIconUrl(blockDef.id) : undefined;
        conflicts.push({
          blockIdentifier: blockId,
          blockName,
          currentSource: 'Storm Core Default',
          newSource: newPackName,
          currentPreviewUrl: defaultIcon,
          newPreviewUrl,
          resolutionChoice: 'use_new',
        });
      }
    }

    return conflicts;
  }

  /**
   * Aplica a resolução em lote para todos os conflitos.
   */
  public static applyChoiceToAll(
    conflicts: ConflictDetection[],
    choice: 'use_new' | 'keep_current'
  ): ConflictDetection[] {
    return conflicts.map(c => ({
      ...c,
      resolutionChoice: choice,
    }));
  }
}
