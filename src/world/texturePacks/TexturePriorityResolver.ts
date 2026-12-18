/**
 * STORM CORE ENGINE — TEXTURE PRIORITY RESOLVER
 * 
 * Calcula a resolução final de cada textura considerando a cadeia de prioridade:
 * Base Storm Core < Pacote 1 (menor prioridade) < Pacote 2 (maior prioridade)
 * Pacotes inativos são ignorados sem destruir seus Assets.
 */

import type { InstalledTexturePack, BlockFaceMapping } from './types';
import { getBlock } from '../BlockRegistry';

export interface ResolvedBlockTextureState {
  blockIdentifier: string;
  blockId: number;
  tileTop: number;
  tileBottom: number;
  tileSide: number;
  textures: BlockFaceMapping;
  sourcePackName: string;
}

export class TexturePriorityResolver {
  /**
   * Avalia todos os pacotes instalados e ativos, ordenados por prioridade (ascendente),
   * e produz o estado consolidado de textura para cada bloco.
   */
  public static resolveActiveTextures(installedPacks: InstalledTexturePack[]): Map<string, ResolvedBlockTextureState> {
    // Ordenar pacotes ativos por prioridade (menor para maior; o de maior prioridade sobrescreve)
    const activeSortedPacks = installedPacks
      .filter(p => p.active)
      .sort((a, b) => a.priority - b.priority);

    const resultMap = new Map<string, ResolvedBlockTextureState>();

    for (const pack of activeSortedPacks) {
      for (const trans of pack.translations) {
        if (!trans.resolved) continue;

        const blockDef = trans.blockDef || getBlock(trans.targetIdentifier) || getBlock(trans.targetId);
        if (!blockDef) continue;

        const existing = resultMap.get(blockDef.identifier);

        const mergedTextures: BlockFaceMapping = existing 
          ? { ...existing.textures, ...trans.textures }
          : { ...trans.textures };

        resultMap.set(blockDef.identifier, {
          blockIdentifier: blockDef.identifier,
          blockId: blockDef.id,
          tileTop: blockDef.tileTop,
          tileBottom: blockDef.tileBottom,
          tileSide: blockDef.tileSide,
          textures: mergedTextures,
          sourcePackName: pack.name,
        });
      }
    }

    return resultMap;
  }
}
