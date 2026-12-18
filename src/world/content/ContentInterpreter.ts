/**
 * STORM CORE ENGINE — CONTENT INTERPRETER & PARTIAL IMPORT ENGINE
 * 
 * Implementa a camada universal de interpretação de conteúdo externo.
 * 
 * Pipeline:
 * External Content
 *       ↓
 * Content Analyzer
 *       ↓
 * Content Interpreter
 *       ↓
 * Target & Compatibility Resolver
 *       ↓
 * Dependency & Conflict Resolver
 *       ↓
 * Runtime Asset Registration
 * 
 * Regra de Ouro (Partial Import):
 * "Um pacote parcialmente incompatível não deve necessariamente falhar.
 * O jogo deve aproveitar tudo aquilo que consegue compreender e descartar
 * apenas aquilo que não possui suporte ou alvo."
 */

import {
  UniversalAsset,
  UniversalAssetIdentity,
  ContentType,
  ContentSource,
  AssetState,
  RawContentItem,
  UniversalImportResult,
  ResourceImportStatus,
} from './types';
import { TargetResolver } from './TargetResolver';
import { UniversalRuntimeRegistry } from './UniversalRuntimeRegistry';

export class ContentInterpreter {
  /**
   * Processa uma lista de itens brutos (arquivos, buffers, dataUrls) vindos de
   * qualquer fonte (ZIP, MCPACK, pasta, JSON, etc.) e executa importação parcial.
   */
  public static processPackage(
    source: ContentSource,
    items: RawContentItem[],
    options: {
      autoRegisterInRuntime?: boolean;
      conflictStrategy?: 'override' | 'keep_existing' | 'duplicate';
    } = {}
  ): UniversalImportResult {
    const startTime = performance.now();
    const autoRegister = options.autoRegisterInRuntime ?? true;
    const conflictStrategy = options.conflictStrategy ?? 'override';

    const registry = UniversalRuntimeRegistry.getInstance();
    const resourceResults: ResourceImportStatus[] = [];
    const createdAssets: UniversalAsset[] = [];
    const warnings: string[] = [];
    const errors: string[] = [];

    let importedCount = 0;
    let skippedCount = 0;
    let discardedCount = 0;
    let conflictCount = 0;
    let overriddenCount = 0;

    for (const item of items) {
      // 1. ANÁLISE DE CONTEÚDO E INFERÊNCIA DE TIPO
      const analysis = this.analyzeItem(item);
      const contentType = analysis.type;
      const targetStr = analysis.target;

      // 2. RESOLUÇÃO DE ALVO VIA TARGET RESOLVER CENTRALIZADO
      const targetRes = TargetResolver.resolveTarget(targetStr, contentType);

      let itemStatus: AssetState = 'ANALYZED';
      let reason = '';

      switch (targetRes.status) {
        case 'TARGET_INVALID':
          itemStatus = 'INVALID';
          reason = targetRes.message || 'Sintaxe de alvo inválida.';
          discardedCount++;
          break;

        case 'TARGET_NOT_FOUND':
          itemStatus = 'DISCARDED';
          reason = `Alvo "${targetStr}" não existe no projeto.`;
          discardedCount++;
          break;

        case 'TARGET_UNSUPPORTED':
          itemStatus = 'UNSUPPORTED';
          reason = `Alvo "${targetRes.canonicalTarget}" é conhecido, mas ainda não é suportado pelo runtime nesta versão.`;
          discardedCount++;
          break;

        case 'TARGET_EXISTS': {
          // O alvo existe e é suportado!
          // Verificar conflito com asset já registrado
          const existing = registry.resolveAsset(targetRes.canonicalTarget);
          if (existing) {
            conflictCount++;
            if (conflictStrategy === 'override') {
              itemStatus = 'OVERRIDDEN';
              reason = `Substituindo recurso existente (${existing.identity.source.name}).`;
              overriddenCount++;
              importedCount++;
            } else if (conflictStrategy === 'keep_existing') {
              itemStatus = 'SKIPPED';
              reason = `Mantido recurso já existente (${existing.identity.source.name}).`;
              skippedCount++;
              break;
            } else {
              itemStatus = 'IMPORTED';
              reason = 'Importado com estratégia de coexistência.';
              importedCount++;
            }
          } else {
            itemStatus = 'IMPORTED';
            reason = 'Alvo correspondente validado com sucesso.';
            importedCount++;
          }

          // Criar identidade Universal do Asset
          const timestamp = Date.now();
          const uniqueId = `asset_${source.id}_${targetRes.canonicalTarget.replace(/[^a-zA-Z0-9_]/g, '_')}_${timestamp}`;
          const uuid = this.generateUuid();

          const identity: UniversalAssetIdentity = {
            id: uniqueId,
            uuid,
            namespace: targetRes.targetRef?.namespace || 'sc',
            type: contentType,
            target: targetRes.canonicalTarget,
            targetRef: targetRes.targetRef,
            source,
            version: source.version || '1.0.0',
            state: itemStatus,
            metadata: {
              originalPath: item.path,
              filename: item.filename,
              extension: item.extension,
              sizeBytes: item.size,
              ...item.metadata,
            },
            compatibility: {
              supported: true,
              minEngineVersion: '1.0.0',
            },
            createdAt: timestamp,
            updatedAt: timestamp,
          };

          const universalAsset: UniversalAsset = {
            identity,
            data: item.dataUrl || item.textData || item.binaryData,
            mimeType: this.guessMimeType(item.extension),
            size: item.size,
            hash: this.generateContentHash(item),
          };

          createdAssets.push(universalAsset);

          if (autoRegister) {
            registry.registerAsset(universalAsset);
          }
          break;
        }
      }

      resourceResults.push({
        resourcePath: item.path,
        filename: item.filename,
        assetId: itemStatus === 'IMPORTED' || itemStatus === 'OVERRIDDEN' ? createdAssets[createdAssets.length - 1]?.identity.id : undefined,
        target: targetRes.canonicalTarget || targetStr,
        type: contentType,
        status: itemStatus,
        reason,
        sourceType: source.type,
        details: {
          fileSize: item.size,
          extension: item.extension,
        },
      });
    }

    // 3. DETERMINAR STATUS GLOBAL DO PACOTE
    // Filosofia: Partial Import com sucesso caso pelo menos 1 recurso seja aproveitado!
    let overallStatus: 'SUCCESS' | 'PARTIAL' | 'FAILED' | 'SKIPPED' = 'SUCCESS';

    if (items.length === 0) {
      overallStatus = 'SKIPPED';
      warnings.push('Nenhum item detectado no pacote.');
    } else if (importedCount === 0) {
      overallStatus = 'FAILED';
      errors.push('Nenhum dos recursos do pacote pôde ser aproveitado ou correspondido a alvos suportados.');
    } else if (discardedCount > 0 || skippedCount > 0) {
      overallStatus = 'PARTIAL';
      warnings.push(`Importação parcial: ${importedCount} recursos aproveitados, ${discardedCount} descartados, ${skippedCount} ignorados.`);
    }

    const durationMs = Math.round(performance.now() - startTime);

    return {
      packageId: source.id,
      packageName: source.name,
      status: overallStatus,
      totalDetected: items.length,
      imported: importedCount,
      skipped: skippedCount,
      discarded: discardedCount,
      conflicts: conflictCount,
      overridden: overriddenCount,
      warnings,
      errors,
      resourceResults,
      durationMs,
      timestamp: Date.now(),
    };
  }

  /**
   * Analisa um item de conteúdo e infere sua categoria e alvo.
   */
  public static analyzeItem(item: RawContentItem): { type: ContentType; target: string } {
    if (item.inferredType && item.declaredTarget) {
      return { type: item.inferredType, target: item.declaredTarget };
    }

    const lowerPath = item.path.toLowerCase().replace(/\\/g, '/');
    const ext = item.extension.toLowerCase();
    const baseName = item.filename.replace(/\.[^.]+$/, '').toLowerCase();

    // 1. Animações
    if (ext === 'json' && (lowerPath.includes('animation') || baseName.includes('animation') || baseName.includes('walk'))) {
      const entityMatch = lowerPath.match(/(?:animations?|entities)\/([a-z0-9_]+)/i) || [null, baseName.split('.')[0]];
      const entName = entityMatch[1] || 'generic';
      return {
        type: 'ANIMATION',
        target: `animation:sc:${entName}.walk`,
      };
    }

    // 2. Modelos
    if (ext === 'json' && (lowerPath.includes('models') || lowerPath.includes('geometry'))) {
      return {
        type: 'MODEL',
        target: `model:sc:${baseName}`,
      };
    }

    // 3. Behaviors / Comportamentos
    if (ext === 'json' && lowerPath.includes('behavior')) {
      return {
        type: 'BEHAVIOR',
        target: `behavior:sc:${baseName}`,
      };
    }

    // 4. Sons
    if (ext === 'ogg' || ext === 'wav' || ext === 'mp3') {
      return {
        type: 'SOUND',
        target: `sound:sc:${baseName}`,
      };
    }

    // 5. Texturas (PNG, JPG, WEBP)
    if (ext === 'png' || ext === 'jpg' || ext === 'jpeg' || ext === 'webp') {
      if (lowerPath.includes('entity') || lowerPath.includes('entities') || lowerPath.includes('mob')) {
        return {
          type: 'TEXTURE',
          target: `entity:sc:${baseName}:skin`,
        };
      }

      if (lowerPath.includes('item') || lowerPath.includes('items')) {
        return {
          type: 'TEXTURE',
          target: `item:sc:${baseName}`,
        };
      }

      if (lowerPath.includes('vegetation') || lowerPath.includes('flora')) {
        return {
          type: 'VEGETATION',
          target: `vegetation:sc:${baseName}`,
        };
      }

      if (lowerPath.includes('gui') || lowerPath.includes('ui')) {
        return {
          type: 'UI',
          target: `ui:sc:${baseName}`,
        };
      }

      // Padrão: Bloco
      return {
        type: 'TEXTURE',
        target: `block:sc:${baseName}`,
      };
    }

    // Fallback geral
    return {
      type: item.inferredType || 'CONFIGURATION',
      target: item.declaredTarget || baseName,
    };
  }

  private static guessMimeType(extension: string): string {
    const ext = extension.toLowerCase().replace(/^\./, '');
    switch (ext) {
      case 'png': return 'image/png';
      case 'jpg':
      case 'jpeg': return 'image/jpeg';
      case 'webp': return 'image/webp';
      case 'json': return 'application/json';
      case 'ogg': return 'audio/ogg';
      case 'wav': return 'audio/wav';
      case 'mp3': return 'audio/mpeg';
      default: return 'application/octet-stream';
    }
  }

  private static generateUuid(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  private static generateContentHash(item: RawContentItem): string {
    const seed = item.dataUrl || item.textData || `${item.path}_${item.size}`;
    let hash = 0;
    const len = Math.min(seed.length, 512);
    for (let i = 0; i < len; i++) {
      const code = seed.charCodeAt(i);
      hash = ((hash << 5) - hash) + code;
      hash |= 0;
    }
    return Math.abs(hash).toString(16).padStart(8, '0');
  }
}
