/**
 * STORM CORE ENGINE — TEXTURE ASSET IMPORTER
 * 
 * Registra formalmente cada textura como um Asset de primeira classe no Storm Core,
 * preservando todas as propriedades de rastreabilidade, hash, dimensões, IDs e status.
 * TODAS as PNGs são registradas como Assets (RESOLVED ou UNRESOLVED), sem descarte.
 */

import type { 
  BlockTranslationResult, 
  TextureAssetRecord, 
  DetectedResource, 
  UnresolvedResource,
  UniversalTextureAsset
} from './types';
import { TexturePipeline } from '../BlockMaterialArchitecture';
import { UniversalRuntimeRegistry } from '../content/UniversalRuntimeRegistry';
import { TargetResolver } from '../content/TargetResolver';

export class TextureAssetImporter {
  /**
   * Converte traduções confirmadas e recursos detectados em registros completos de TextureAsset
   * e os registra no pipeline de materiais do Storm Core.
   */
  public static importAssets(
    translations: BlockTranslationResult[],
    packName: string,
    allDetectedResources?: DetectedResource[],
    unresolvedList?: UnresolvedResource[],
    universalTextureAssets?: UniversalTextureAsset[]
  ): TextureAssetRecord[] {
    const assets: TextureAssetRecord[] = [];
    const registeredUrls = new Set<string>();
    const timestamp = Date.now();

    // 1. Registrar Assets associados com resolução de faces completas
    for (const t of translations) {
      const faces: Array<{ 
        face: 'top' | 'bottom' | 'side' | 'north' | 'south' | 'east' | 'west' | 'all'; 
        url?: string 
      }> = [
        { face: 'top', url: t.textures.top },
        { face: 'bottom', url: t.textures.bottom },
        { face: 'side', url: t.textures.side },
        { face: 'north', url: t.textures.north },
        { face: 'south', url: t.textures.south },
        { face: 'east', url: t.textures.east },
        { face: 'west', url: t.textures.west },
        { face: 'all', url: t.textures.all },
      ];

      for (const { face, url } of faces) {
        if (!url) continue;

        const originalRef = t.bedrockTextureReferences?.[face] || `textures/blocks/${t.sourceId}_${face}.png`;
        const assetId = `asset_${packName.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${t.targetId}_${face}_${timestamp}`;
        const assetHash = this.generateHash(url);
        const resStr = `${t.resolution.width}x${t.resolution.height}`;

        const assetRecord: TextureAssetRecord = {
          id: assetId,
          name: `${t.targetId}_${face}`,
          source: 'Minecraft Resource Pack',
          sourcePack: packName,
          originalPath: originalRef,
          format: 'png',
          resolution: resStr,
          width: t.resolution.width,
          height: t.resolution.height,
          hash: assetHash,
          importedAt: timestamp,
          type: 'block_texture',
          sourceIdentifier: `${t.sourceIdentifier}:${face}`,
          targetIdentifier: `${t.targetIdentifier}:${face}`,
          face,
          dataUrl: url,
          status: 'RESOLVED',
          isAnimated: t.isAnimated,
          animationMeta: t.animationMeta ? {
            frameTime: t.animationMeta.frameTime,
            frames: t.animationMeta.frames,
            loop: t.animationMeta.loop,
            frameCount: t.animationMeta.frameCount || 1,
          } : undefined,
        };

        assets.push(assetRecord);
        registeredUrls.add(url);

        // Registrar no TexturePipeline oficial do Storm Core
        TexturePipeline.registerPackAsset(assetRecord.targetIdentifier, {
          key: assetRecord.targetIdentifier,
          dataUrl: url,
          resolution: t.resolution.width,
          sourceName: packName,
        });

        // Registrar no UniversalRuntimeRegistry
        UniversalRuntimeRegistry.getInstance().registerAsset({
          identity: {
            id: assetId,
            uuid: assetId,
            namespace: 'sc',
            type: 'TEXTURE',
            target: assetRecord.targetIdentifier,
            targetRef: TargetResolver.parseTargetString(assetRecord.targetIdentifier, 'TEXTURE') || undefined,
            source: {
              type: 'ResourcePack',
              id: packName.toLowerCase().replace(/[^a-z0-9]/g, '_'),
              name: packName,
            },
            version: '1.0.0',
            state: 'IMPORTED',
            metadata: {
              resolution: resStr,
              face,
              originalPath: originalRef,
            },
            createdAt: timestamp,
            updatedAt: timestamp,
          },
          data: url,
          mimeType: 'image/png',
          hash: assetHash,
        });

        // Registrar alias genérico se for face principal
        if (face === 'all' || face === 'side') {
          TexturePipeline.registerPackAsset(t.targetIdentifier, {
            key: t.targetIdentifier,
            dataUrl: url,
            resolution: t.resolution.width,
            sourceName: packName,
          });

          UniversalRuntimeRegistry.getInstance().registerAsset({
            identity: {
              id: `${assetId}_alias`,
              uuid: `${assetId}_alias`,
              namespace: 'sc',
              type: 'TEXTURE',
              target: t.targetIdentifier,
              targetRef: TargetResolver.parseTargetString(t.targetIdentifier, 'TEXTURE') || undefined,
              source: {
                type: 'ResourcePack',
                id: packName.toLowerCase().replace(/[^a-z0-9]/g, '_'),
                name: packName,
              },
              version: '1.0.0',
              state: 'IMPORTED',
              metadata: {
                resolution: resStr,
                face,
                isGenericAlias: true,
                variants: t.variants,
                sound: t.sound,
              },
              createdAt: timestamp,
              updatedAt: timestamp,
            },
            data: url,
            mimeType: 'image/png',
            hash: assetHash,
          });

          // Se for vegetação / flora, registrar também o alvo universal de vegetação
          if (t.isFlora || t.vegetationTarget) {
            const vegTarget = t.vegetationTarget || `vegetation:sc:${t.targetId}`;
            UniversalRuntimeRegistry.getInstance().registerAsset({
              identity: {
                id: `${assetId}_vegetation`,
                uuid: `${assetId}_vegetation`,
                namespace: 'sc',
                type: 'VEGETATION',
                target: vegTarget,
                targetRef: TargetResolver.parseTargetString(vegTarget, 'VEGETATION') || undefined,
                source: {
                  type: 'ResourcePack',
                  id: packName.toLowerCase().replace(/[^a-z0-9]/g, '_'),
                  name: packName,
                },
                version: '1.0.0',
                state: 'IMPORTED',
                metadata: {
                  resolution: resStr,
                  blockId: t.targetId,
                  originalPath: originalRef,
                  isFlora: true,
                },
                createdAt: timestamp,
                updatedAt: timestamp,
              },
              data: url,
              mimeType: 'image/png',
              hash: assetHash,
            });
          }
        }
      }
    }

    // 2. Registrar Recursos detectados como Assets no UniversalRuntimeRegistry
    // (Regra Fundamental: NENHUM arquivo é descartado. Preservar itens, entidades, sons, UI, modelos, não resolvidos!)
    if (allDetectedResources) {
      for (const res of allDetectedResources) {
        if (res.dataUrl && registeredUrls.has(res.dataUrl)) continue; // Já registrado

        const baseName = res.filename.replace(/\.[^.]+$/i, '');
        const assetId = `asset_${packName.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${baseName}_${timestamp}`;
        const assetHash = res.hash || this.generateHash(res.dataUrl || res.path);
        const width = res.resolution?.width || 64;
        const height = res.resolution?.height || 64;

        let contentType: any = 'TEXTURE';
        let targetIdentifier = `sc:${res.category}:${baseName}`;
        let state: any = 'DISCOVERED';

        switch (res.category) {
          case 'item':
            contentType = 'ITEM';
            targetIdentifier = `item:sc:${baseName}`;
            state = 'SUPPORTED';
            break;
          case 'entity':
            contentType = 'ENTITY';
            targetIdentifier = `entity:sc:${baseName}:skin`;
            state = 'UNSUPPORTED';
            break;
          case 'sound':
            contentType = 'SOUND';
            targetIdentifier = `sound:sc:${baseName}`;
            state = 'SUPPORTED';
            break;
          case 'ui':
            contentType = 'UI';
            targetIdentifier = `ui:sc:${baseName}`;
            state = 'SUPPORTED';
            break;
          case 'model':
            contentType = 'MODEL';
            targetIdentifier = `model:sc:${baseName}`;
            state = 'UNSUPPORTED';
            break;
          case 'animation':
            contentType = 'ANIMATION';
            targetIdentifier = `animation:sc:${baseName}`;
            state = 'UNSUPPORTED';
            break;
          case 'particle':
            contentType = 'PARTICLE';
            targetIdentifier = `particle:sc:${baseName}`;
            state = 'SUPPORTED';
            break;
          case 'meta':
            contentType = 'CONFIGURATION';
            targetIdentifier = `meta:sc:${baseName}`;
            state = 'SUPPORTED';
            break;
          default:
            contentType = 'TEXTURE';
            targetIdentifier = `unresolved:${packName}:${res.path}`;
            state = 'UNRESOLVED';
            break;
        }

        if (res.extension.toLowerCase() === 'png' && res.dataUrl) {
          const assetRecord: TextureAssetRecord = {
            id: assetId,
            name: baseName,
            source: 'Minecraft Resource Pack',
            sourcePack: packName,
            originalPath: res.path,
            format: 'png',
            resolution: `${width}x${height}`,
            width,
            height,
            hash: assetHash,
            importedAt: timestamp,
            type: res.category === 'block' ? 'unassociated_resource' : `${res.category}_texture`,
            sourceIdentifier: `minecraft:${baseName}`,
            targetIdentifier,
            face: 'unassigned',
            dataUrl: res.dataUrl,
            status: state === 'SUPPORTED' ? 'RESOLVED' : 'UNRESOLVED',
          };

          assets.push(assetRecord);
          registeredUrls.add(res.dataUrl);

          TexturePipeline.registerPackAsset(assetRecord.targetIdentifier, {
            key: assetRecord.targetIdentifier,
            dataUrl: res.dataUrl,
            resolution: width,
            sourceName: packName,
          });
        }

        // Registrar no UniversalRuntimeRegistry universal
        UniversalRuntimeRegistry.getInstance().registerAsset({
          identity: {
            id: assetId,
            uuid: `uuid_${assetHash}`,
            namespace: 'sc',
            type: contentType,
            target: targetIdentifier,
            targetRef: TargetResolver.parseTargetString(targetIdentifier, contentType) || undefined,
            source: {
              type: 'ResourcePack',
              id: packName.toLowerCase().replace(/[^a-z0-9]/g, '_'),
              name: packName,
            },
            version: '1.0.0',
            state: state === 'SUPPORTED' ? 'IMPORTED' : (state === 'UNSUPPORTED' ? 'UNSUPPORTED' : 'DISCOVERED'),
            metadata: {
              resolution: `${width}x${height}`,
              originalPath: res.path,
              category: res.category,
              extension: res.extension,
              sizeBytes: res.size,
            },
            createdAt: timestamp,
            updatedAt: timestamp,
          },
          data: res.dataUrl || res.textData || res.path,
          mimeType: res.extension === 'png' ? 'image/png' : (res.extension === 'json' ? 'application/json' : 'application/octet-stream'),
          hash: assetHash,
        });
      }
    }

    // 3. Registrar formalmente os UniversalTextureAssets no UniversalRuntimeRegistry
    if (universalTextureAssets && universalTextureAssets.length > 0) {
      for (const uta of universalTextureAssets) {
        UniversalRuntimeRegistry.getInstance().registerAsset({
          identity: {
            id: uta.id,
            uuid: uta.uuid,
            namespace: uta.namespace,
            type: 'TEXTURE',
            target: uta.target || uta.resourceLocation,
            targetRef: TargetResolver.parseTargetString(uta.target || uta.resourceLocation, 'TEXTURE') || undefined,
            source: {
              type: 'ResourcePack',
              id: packName.toLowerCase().replace(/[^a-z0-9]/g, '_'),
              name: packName,
            },
            version: '1.0.0',
            state: uta.status === 'RESOLVED' ? 'IMPORTED' : 'DISCOVERED',
            metadata: {
              edition: uta.edition,
              resolution: uta.resolution,
              originalResolutionWidth: uta.width,
              originalResolutionHeight: uta.height,
              channels: uta.channels,
              hasAlpha: uta.hasAlpha,
              alphaMode: uta.alphaMode,
              isAnimated: uta.isAnimated,
              animationMeta: uta.animationMeta,
              mcmeta: uta.mcmeta,
              category: uta.category,
              resourceLocation: uta.resourceLocation,
              originalPath: uta.originalPath,
              originalFilename: uta.originalFilename,
              face: uta.face,
            },
            createdAt: uta.importedAt,
            updatedAt: timestamp,
          },
          data: uta.dataUrl || uta.originalPath,
          mimeType: 'image/png',
          hash: uta.hash,
        });
      }
    }

    return assets;
  }

  /**
   * Gera um hash simples e determinístico para identificação e deduplicação de imagens.
   */
  private static generateHash(str: string): string {
    let hash = 0;
    const len = Math.min(str.length, 1024);
    for (let i = 0; i < len; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash |= 0;
    }
    return Math.abs(hash).toString(16).padStart(8, '0');
  }
}

