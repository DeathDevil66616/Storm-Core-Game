/**
 * STORM CORE ENGINE — MINECRAFT PACK IMPORTER (MASTER SERVICE)
 * 
 * Orquestrador do fluxo oficial de importação:
 * Selecionar -> Analisar -> Validar -> Resolver Conflitos -> Resumo -> Confirmar -> Importar -> Atualizar Dependências.
 */

import { TexturePackAnalyzer } from './TexturePackAnalyzer';
import { MinecraftTextureResolver } from './MinecraftTextureResolver';
import { TextureConflictResolver } from './TextureConflictResolver';
import { TextureAssetImporter } from './TextureAssetImporter';
import { TexturePackManager } from './TexturePackManager';
import { TextureImportHistory } from './TextureImportHistory';
import { TextureImportNotificationService } from './TextureImportNotificationService';
import { TexturePackCustomModelRegistry } from './TexturePackCustomModelRegistry';
import type { 
  RawTexturePackAnalysis, 
  BlockTranslationResult, 
  ConflictDetection, 
  ImportSummaryReport, 
  InstalledTexturePack,
  UniversalTextureAsset
} from './types';

export interface PreparedImportSession {
  analysis: RawTexturePackAnalysis;
  translations: BlockTranslationResult[];
  conflicts: ConflictDetection[];
  summary: ImportSummaryReport;
  universalTextureAssets?: UniversalTextureAsset[];
}

export class MinecraftPackImporter {
  /**
   * Passo 1 e 2: Analisa o arquivo ou pasta e gera uma sessão preparada
   * com relatório detalhado de traduções, conflitos e não resolvidos.
   * Nenhuma alteração permanente é feita neste estágio!
   */
  public static async prepareImport(input: File | File[] | FileList): Promise<PreparedImportSession> {
    // 1. Análise estrutural do pacote
    const analysis = await TexturePackAnalyzer.analyze(input);

    // 2. Resolução de texturas e identificadores Minecraft -> Storm Core (Java + Bedrock)
    const { translations, unresolvedList, allDetectedPngs, associatedPngPaths, universalTextureAssets } = MinecraftTextureResolver.resolve(
      analysis,
      analysis.manifest.name
    );

    // 3. Detecção de conflitos com texturas atuais
    const activePacks = TexturePackManager.getInstalledPacks();
    const conflicts = TextureConflictResolver.detectConflicts(
      translations,
      activePacks,
      analysis.manifest.name
    );

    const resolvedCount = translations.filter(t => t.resolved).length;
    const pngFound = analysis.pngFiles;
    const pngImported = allDetectedPngs.length;
    const pngAssociated = associatedPngPaths.size;
    const pngUnassociated = unresolvedList.length;
    const pngInvalid = analysis.detectedResources.filter(r => r.extension.toLowerCase() === 'png' && !r.dataUrl).length;

    // 4. Construção do Resumo Consolidado com todas as métricas exigidas
    const summary: ImportSummaryReport = {
      packName: analysis.manifest.name,
      packVersion: analysis.manifest.version,
      totalFiles: analysis.totalFiles,
      importedCount: pngImported,
      translatedCount: translations.length,
      appliedCount: resolvedCount,
      unresolvedCount: pngUnassociated,
      conflictCount: conflicts.length,
      errorCount: analysis.errors.length,
      pngFound,
      pngImported,
      pngAssociated,
      pngUnassociated,
      pngInvalid,
      unresolvedList,
      warnings: analysis.warnings,
      errors: analysis.errors,
    };

    return {
      analysis,
      translations,
      conflicts,
      summary,
      universalTextureAssets,
    };
  }

  /**
   * Passo final: Executado somente após a confirmação do usuário.
   * Aplica a resolução de conflitos, registra os Assets oficiais, instala o pacote,
   * dispara a sequência de notificações pop-up e aplica as texturas em runtime!
   */
  public static async confirmImport(
    session: PreparedImportSession,
    resolvedConflicts: ConflictDetection[]
  ): Promise<InstalledTexturePack> {
    const { analysis, translations, summary, universalTextureAssets } = session;
    const packName = analysis.manifest.name;

    // 1. Filtrar traduções baseando-se na resolução de conflitos do usuário
    const conflictMap = new Map<string, ConflictDetection>();
    for (const c of resolvedConflicts) {
      conflictMap.set(c.blockIdentifier, c);
    }

    const finalTranslations = translations.filter(t => {
      const conflict = conflictMap.get(t.targetIdentifier);
      if (conflict && conflict.resolutionChoice === 'keep_current') {
        return false;
      }
      return true;
    });

    // 2. Disparar a sequência de notificações visuais pop-up conforme Requisito 18
    // (Inicia assincronamente sem travar a interface)
    TextureImportNotificationService.triggerImportSequence(packName);

    // 3. Registrar Assets formais de textura no Storm Core (TODAS as PNGs importadas, associadas e não-associadas!)
    const assets = TextureAssetImporter.importAssets(
      finalTranslations,
      packName,
      analysis.detectedResources,
      summary.unresolvedList,
      universalTextureAssets
    );

    // 4. Extrair modelos 3D customizados contidos no pacote
    const customModels = analysis.rawJsonFiles 
      ? TexturePackCustomModelRegistry.registerModelsFromPack(analysis.rawJsonFiles, packName)
      : [];

    const edition = analysis.format === 'java_zip' 
      ? 'java' 
      : (analysis.format === 'bedrock_mcpack' ? 'bedrock' : 'mixed');

    // 5. Montar registro do pacote instalado
    const installedPack: InstalledTexturePack = {
      id: analysis.manifest.uuid || `pack_${Date.now()}_${packName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
      name: packName,
      version: analysis.manifest.version,
      author: analysis.manifest.author || 'Desconhecido',
      description: analysis.manifest.description,
      iconUrl: analysis.manifest.iconDataUrl,
      active: true,
      priority: 1, // Será recalculada pelo Manager
      importedAt: Date.now(),
      totalTextures: analysis.pngFiles,
      appliedTextures: finalTranslations.length,
      conflictsCount: resolvedConflicts.length,
      translations: finalTranslations,
      assets,
      universalTextureAssets,
      edition,
      customModels,
    };

    // 6. Instalar no Manager e aplicar ao Atlas/Renderer
    await TexturePackManager.installPack(installedPack);

    // 6. Registrar histórico de auditoria
    TextureImportHistory.addEntry(
      packName,
      analysis.manifest.version,
      analysis.format,
      {
        ...summary,
        appliedCount: finalTranslations.length,
      },
      analysis.errors.length > 0 ? 'partial' : 'success'
    );

    return installedPack;
  }
}
