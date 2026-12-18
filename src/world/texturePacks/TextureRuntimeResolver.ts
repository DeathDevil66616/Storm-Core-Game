/**
 * STORM CORE ENGINE — TEXTURE RUNTIME RESOLVER
 * 
 * Conecta a resolução de prioridades de pacotes de textura ao Texture Atlas e ao Renderer.
 * Aplica texturas sem modificar o tamanho físico do bloco no mundo (1x1x1) ou suas UVs (0-1).
 */

import { 
  setAtlasTileCustomTexture, 
  clearAllCustomAtlasTiles, 
  reloadTerrainAtlasWithSettings,
  allocateDedicatedBlockTile,
  TILE_SIZE 
} from '../TextureAtlas';
import { BLOCK_DEFS } from '../BlockRegistry';
import { TexturePriorityResolver } from './TexturePriorityResolver';
import { TexturePackCustomModelRegistry } from './TexturePackCustomModelRegistry';
import { RenderableRegistry } from '../renderables/RenderableRegistry';
import { VegetationRenderRegistry } from '../renderables/VegetationRenderRegistry';
import { tintFoliageDataUrlIfNeeded } from './FoliageColorizer';
import { rebuildEnvironmentGrassTexture } from '../../environment/core/Materials';
import type { InstalledTexturePack, TextureGraphicSettings } from './types';

export class TextureRuntimeResolver {
  /**
   * Aplica em lote todas as texturas dos pacotes instalados e ativos ao Atlas de Texturas do jogo
   * e registra modelos 3D customizados contidos nos pacotes.
   */
  public static async applyToRuntime(
    installedPacks: InstalledTexturePack[],
    settings?: TextureGraphicSettings
  ): Promise<{ appliedTiles: number; modifiedBlocks: number; customModelsCount: number }> {
    if (typeof document === 'undefined') {
      return { appliedTiles: 0, modifiedBlocks: 0, customModelsCount: 0 };
    }

    // 1. Limpar overrides anteriores e recomeçar do estado base
    clearAllCustomAtlasTiles();
    TexturePackCustomModelRegistry.clear();

    // 2. Resolver mapa consolidado de texturas pela prioridade dos pacotes ANTES dos modelos 3D
    // para que os slots dedicados de tile já estejam alocados para cada bloco
    const resolvedBlocks = TexturePriorityResolver.resolveActiveTextures(installedPacks);

    let appliedTiles = 0;
    let modifiedBlocks = 0;
    const tileLoadPromises: Promise<void>[] = [];

    for (const [, state] of resolvedBlocks.entries()) {
      let blockModified = false;
      const updatedTiles = new Set<number>();

      const allUrl = state.textures.all;
      const topUrlRaw = state.textures.top || allUrl;
      const bottomUrlRaw = state.textures.bottom || allUrl;
      const sideUrlRaw = state.textures.side || allUrl || state.textures.north || state.textures.south || state.textures.east || state.textures.west;

      const isUniformOverride =
        !!allUrl && !state.textures.top && !state.textures.bottom && !state.textures.side;

      if (isUniformOverride && sideUrlRaw) {
        const dedicatedTile = allocateDedicatedBlockTile(state.blockId, 'all');
        state.tileSide = dedicatedTile;
        state.tileTop = dedicatedTile;
        state.tileBottom = dedicatedTile;
        const tintedUrl = await tintFoliageDataUrlIfNeeded(sideUrlRaw, state.blockIdentifier);
        tileLoadPromises.push(setAtlasTileCustomTexture(dedicatedTile, tintedUrl));
        updatedTiles.add(dedicatedTile);
        appliedTiles++;
        blockModified = true;
      } else {
        // Face Lateral Padrão (N, S, E, W)
        if (sideUrlRaw) {
          const sideTile = allocateDedicatedBlockTile(state.blockId, 'side');
          state.tileSide = sideTile;
          const sideUrl = await tintFoliageDataUrlIfNeeded(sideUrlRaw, state.blockIdentifier);
          tileLoadPromises.push(setAtlasTileCustomTexture(sideTile, sideUrl));
          updatedTiles.add(sideTile);
          appliedTiles++;
          blockModified = true;
        }

        // Face Superior (+Y)
        if (topUrlRaw && topUrlRaw !== sideUrlRaw) {
          const topTile = allocateDedicatedBlockTile(state.blockId, 'top');
          state.tileTop = topTile;
          if (!updatedTiles.has(topTile)) {
            const topUrl = await tintFoliageDataUrlIfNeeded(topUrlRaw, state.blockIdentifier);
            tileLoadPromises.push(setAtlasTileCustomTexture(topTile, topUrl));
            updatedTiles.add(topTile);
            appliedTiles++;
            blockModified = true;
          }
        } else if (topUrlRaw && !sideUrlRaw) {
          const topTile = allocateDedicatedBlockTile(state.blockId, 'top');
          state.tileTop = topTile;
          const topUrl = await tintFoliageDataUrlIfNeeded(topUrlRaw, state.blockIdentifier);
          tileLoadPromises.push(setAtlasTileCustomTexture(topTile, topUrl));
          updatedTiles.add(topTile);
          appliedTiles++;
          blockModified = true;
        }

        // Face Inferior (-Y)
        if (bottomUrlRaw && bottomUrlRaw !== sideUrlRaw && bottomUrlRaw !== topUrlRaw) {
          const bottomTile = allocateDedicatedBlockTile(state.blockId, 'bottom');
          state.tileBottom = bottomTile;
          if (!updatedTiles.has(bottomTile)) {
            const bottomUrl = await tintFoliageDataUrlIfNeeded(bottomUrlRaw, state.blockIdentifier);
            tileLoadPromises.push(setAtlasTileCustomTexture(bottomTile, bottomUrl));
            updatedTiles.add(bottomTile);
            appliedTiles++;
            blockModified = true;
          }
        }
      }

      // Atualizar VegetationRenderRegistry se for bloco de vegetação
      const vegDef = VegetationRenderRegistry.getDefinitionByBlockId(state.blockId);
      if (vegDef) {
        const currentDef = BLOCK_DEFS[state.blockId];
        const activeSideTile = currentDef ? currentDef.tileSide : state.tileSide;
        vegDef.textureReference.atlasTile = activeSideTile;
        if (vegDef.uvStrategy) {
          vegDef.uvStrategy.atlasTileId = activeSideTile;
        }
      }

      if (blockModified) {
        modifiedBlocks++;
      }
    }

    // 3. Re-registrar modelos 3D customizados dos pacotes ativos (ordenados por prioridade)
    const activePacks = [...installedPacks]
      .filter(p => p.active)
      .sort((a, b) => a.priority - b.priority);

    let customModelsCount = 0;
    for (const pack of activePacks) {
      if (pack.customModels && pack.customModels.length > 0) {
        for (const model of pack.customModels) {
          const currentDef = BLOCK_DEFS[model.blockId];
          const activeTile = currentDef ? currentDef.tileSide : 3;
          const updatedBoxes = model.boxes.map(b => ({
            ...b,
            tileId: activeTile,
          }));

          const modelId = `pack_${pack.name}_${model.blockId}`;
          TexturePackCustomModelRegistry.setActiveModel(model.blockId, updatedBoxes, modelId);

          const customDef = RenderableRegistry.convertBoxesToCustomModel(
            modelId,
            model.modelName,
            updatedBoxes
          );
          RenderableRegistry.registerCustomModel(customDef);
          RenderableRegistry.registerVegetation({
            id: model.blockIdentifier,
            blockId: model.blockId,
            name: model.modelName,
            renderType: 'CUSTOM_MODEL',
            modelId: customDef.id,
            customModel: customDef,
            enabled: true,
            collision: currentDef?.isSolidCollision ?? true,
            proceduralFallbackId: 'flower',
          });
          customModelsCount++;
        }
      }
    }

    // Aguardar o carregamento de todas as imagens no canvas do Atlas
    await Promise.all(tileLoadPromises);

    // 4. Aplicar configurações gráficas (Pixel-art filtering, Mipmaps, Resolução 16x16/32x32/64x64)
    const activeRes =
      settings?.preferredResolution === 16 || settings?.preferredResolution === 32 || settings?.preferredResolution === 64
        ? settings.preferredResolution
        : 16;
    reloadTerrainAtlasWithSettings({
      filtering: settings?.filtering || 'nearest',
      mipmap: settings?.mipmap ?? false,
      resolution: activeRes,
    });
    rebuildEnvironmentGrassTexture(activeRes);

    // 5. Sincronizar ChunkManager imediatamente para re-meshar os blocos, modelos 3D e vegetações
    if (typeof window !== 'undefined' && (window as any).chunkManager?.syncCustomModels) {
      (window as any).chunkManager.syncCustomModels();
    }

    return { appliedTiles, modifiedBlocks, customModelsCount };
  }

  /**
   * Restaura integralmente as texturas e modelos padrão do Storm Core.
   */
  public static restoreDefaultTextures(settings?: TextureGraphicSettings): void {
    if (typeof document === 'undefined') return;
    const activeRes =
      settings?.preferredResolution === 16 || settings?.preferredResolution === 32 || settings?.preferredResolution === 64
        ? settings.preferredResolution
        : 16;
    reloadTerrainAtlasWithSettings({
      filtering: settings?.filtering || 'nearest',
      mipmap: settings?.mipmap ?? false,
      resolution: activeRes,
    });
    clearAllCustomAtlasTiles();
    TexturePackCustomModelRegistry.clear();

    if (typeof window !== 'undefined' && (window as any).chunkManager?.syncCustomModels) {
      (window as any).chunkManager.syncCustomModels();
    }

    reloadTerrainAtlasWithSettings({
      filtering: settings?.filtering || 'nearest',
      mipmap: settings?.mipmap ?? false,
      resolution: activeRes,
    });
    rebuildEnvironmentGrassTexture(activeRes);
  }
}
