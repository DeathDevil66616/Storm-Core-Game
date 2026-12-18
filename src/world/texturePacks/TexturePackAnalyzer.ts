/**
 * STORM CORE ENGINE — TEXTURE PACK ANALYZER
 * 
 * Analisa arquivos .mcpack, .zip e pastas de Resource Packs do Minecraft Bedrock e Java.
 * Extrai manifestos com fidelidade Bedrock (header, modules, dependencies, capabilities, subpacks),
 * definições JSON (terrain_texture, blocks, flipbooks, sound_definitions), texturas PNG, metadados,
 * categorização universal e inventário completo de recursos sem perdas.
 */

import JSZip from 'jszip';
import type { 
  DetectedResource, 
  RawTexturePackAnalysis, 
  ResourcePackFormat, 
  TexturePackManifest,
  ResourceCategory,
  ResourceSupportLevel,
  BedrockTerrainTextureFile,
  BedrockBlocksFile,
  BedrockFlipbookEntry,
  BedrockSoundDefinitionsFile,
  BedrockUniversalAssetRecord,
  BedrockManifestModule,
  BedrockManifestDependency,
  BedrockSubpack
} from './types';

export class TexturePackAnalyzer {
  /**
   * Analisa um arquivo único (.mcpack ou .zip) ou múltiplos arquivos (pasta descompactada).
   */
  public static async analyze(input: File | File[] | FileList): Promise<RawTexturePackAnalysis> {
    const warnings: string[] = [];
    const errors: string[] = [];

    if (input instanceof File) {
      const lowerName = input.name.toLowerCase();
      if (lowerName.endsWith('.mcpack') || lowerName.endsWith('.zip')) {
        return this.analyzeZipArchive(input, lowerName.endsWith('.mcpack') ? 'bedrock_mcpack' : 'bedrock_zip');
      } else if (lowerName.endsWith('.png') || lowerName.endsWith('.json')) {
        return this.analyzeFolderFiles([input]);
      } else {
        errors.push(`Formato de arquivo não suportado: ${input.name}. Utilize arquivos .mcpack, .zip, .png ou .json.`);
        return this.createEmptyAnalysis('unknown', warnings, errors);
      }
    }

    // Pasta descompactada (array de Files com webkitRelativePath)
    const fileList = Array.from(input);
    return this.analyzeFolderFiles(fileList);
  }

  /**
   * Analisa um pacote em formato ZIP / .mcpack.
   */
  private static async analyzeZipArchive(file: File, fallbackFormat: ResourcePackFormat): Promise<RawTexturePackAnalysis> {
    const warnings: string[] = [];
    const errors: string[] = [];
    const zip = new JSZip();

    let loadedZip: JSZip;
    try {
      loadedZip = await zip.loadAsync(file);
    } catch (err: any) {
      errors.push(`Falha fatal ao descompactar pacote: ${err?.message || 'Arquivo corrompido'}`);
      return this.createEmptyAnalysis(fallbackFormat, warnings, errors);
    }

    const detectedResources: DetectedResource[] = [];
    const rawJsonFiles = new Map<string, string>();
    let manifestData: TexturePackManifest | null = null;
    let format: ResourcePackFormat = fallbackFormat;
    let jsonFiles = 0;
    let pngFiles = 0;

    let terrainTextureDef: BedrockTerrainTextureFile | undefined;
    let blocksDef: BedrockBlocksFile | undefined;
    let flipbookDefs: BedrockFlipbookEntry[] | undefined;
    let soundDefs: BedrockSoundDefinitionsFile | undefined;

    // 1. Procurar manifest.json (Bedrock) ou pack.mcmeta (Java)
    const manifestFile = loadedZip.file(/(^|\/)manifest\.json$/i)[0];
    const packMcmetaFile = loadedZip.file(/(^|\/)pack\.mcmeta$/i)[0];

    if (manifestFile) {
      format = 'bedrock_mcpack';
      try {
        const text = await manifestFile.async('text');
        rawJsonFiles.set(manifestFile.name, text);
        manifestData = this.parseBedrockManifest(text, file.name);
      } catch (e: any) {
        warnings.push(`Erro ao ler manifest.json: ${e?.message}`);
      }
    } else if (packMcmetaFile) {
      format = 'java_zip';
      try {
        const text = await packMcmetaFile.async('text');
        rawJsonFiles.set(packMcmetaFile.name, text);
        manifestData = this.parseJavaMcmeta(text, file.name);
      } catch (e: any) {
        warnings.push(`Erro ao ler pack.mcmeta: ${e?.message}`);
      }
    }

    if (!manifestData) {
      manifestData = {
        name: file.name.replace(/\.(mcpack|zip)$/i, ''),
        description: 'Pacote de recursos Minecraft Bedrock importado',
        version: '1.0.0',
        author: 'Desconhecido',
        format,
        modules: [],
        dependencies: [],
      };
      warnings.push('Nenhum manifest.json ou pack.mcmeta localizado. Metadados básicos gerados a partir do nome.');
    }

    // 2. Procurar ícone do pacote
    const iconFile = loadedZip.file(/(^|\/)pack_icon\.png$/i)[0] || loadedZip.file(/(^|\/)pack\.png$/i)[0];
    if (iconFile) {
      try {
        const base64 = await iconFile.async('base64');
        manifestData.iconDataUrl = `data:image/png;base64,${base64}`;
      } catch {}
    }

    // 3. Carregar e interpretar arquivos JSON essenciais do Bedrock
    const terrainTextureFiles = loadedZip.file(/(^|\/)textures[/\\]terrain_texture\.json$/i) ||
                                loadedZip.file(/(^|\/)terrain_texture\.json$/i);
    if (terrainTextureFiles.length > 0) {
      try {
        const ttText = await terrainTextureFiles[0].async('text');
        rawJsonFiles.set(terrainTextureFiles[0].name, ttText);
        terrainTextureDef = this.safeParseJson<BedrockTerrainTextureFile>(ttText);
      } catch (e: any) {
        warnings.push(`Aviso ao interpretar terrain_texture.json: ${e?.message}`);
      }
    }

    const blocksJsonFiles = loadedZip.file(/(^|\/)blocks\.json$/i);
    if (blocksJsonFiles.length > 0) {
      try {
        const bText = await blocksJsonFiles[0].async('text');
        rawJsonFiles.set(blocksJsonFiles[0].name, bText);
        blocksDef = this.safeParseJson<BedrockBlocksFile>(bText);
      } catch (e: any) {
        warnings.push(`Aviso ao interpretar blocks.json: ${e?.message}`);
      }
    }

    const flipbookFiles = loadedZip.file(/(^|\/)textures[/\\]flipbook_textures\.json$/i) ||
                          loadedZip.file(/(^|\/)flipbook_textures\.json$/i);
    if (flipbookFiles.length > 0) {
      try {
        const fbText = await flipbookFiles[0].async('text');
        rawJsonFiles.set(flipbookFiles[0].name, fbText);
        flipbookDefs = this.safeParseJson<BedrockFlipbookEntry[]>(fbText);
      } catch (e: any) {
        warnings.push(`Aviso ao interpretar flipbook_textures.json: ${e?.message}`);
      }
    }

    const soundDefFiles = loadedZip.file(/(^|\/)sounds[/\\]sound_definitions\.json$/i) ||
                          loadedZip.file(/(^|\/)sound_definitions\.json$/i);
    if (soundDefFiles.length > 0) {
      try {
        const sndText = await soundDefFiles[0].async('text');
        rawJsonFiles.set(soundDefFiles[0].name, sndText);
        soundDefs = this.safeParseJson<BedrockSoundDefinitionsFile>(sndText);
      } catch (e: any) {
        warnings.push(`Aviso ao interpretar sound_definitions.json: ${e?.message}`);
      }
    }

    // 4. Iterar sobre todos os arquivos e catalogar 100% dos recursos sem perdas
    const entries = Object.keys(loadedZip.files);
    for (const path of entries) {
      const zipEntry = loadedZip.files[path];
      if (zipEntry.dir) continue;

      const lower = path.toLowerCase();
      const ext = path.includes('.') ? path.split('.').pop()!.toLowerCase() : '';
      const filename = path.split('/').pop() || path;
      const category = this.categorizePath(path, ext);
      const uncompressedSize = (zipEntry as any)._data ? (zipEntry as any)._data.uncompressedSize || 0 : 0;

      if (lower.endsWith('.json') || lower.endsWith('.mcmeta')) {
        jsonFiles++;
        try {
          const txt = await zipEntry.async('text');
          rawJsonFiles.set(path, txt);
          const hash = this.computeStringHash(txt);

          detectedResources.push({
            path,
            filename,
            extension: ext,
            category,
            size: uncompressedSize || txt.length,
            hash,
            textData: txt,
          });
        } catch {}
        continue;
      }

      if (lower.endsWith('.png')) {
        pngFiles++;
        try {
          const base64 = await zipEntry.async('base64');
          const dataUrl = `data:image/png;base64,${base64}`;
          const res = await this.readImageResolution(dataUrl);
          const hash = this.computeStringHash(dataUrl);

          detectedResources.push({
            path,
            filename,
            extension: 'png',
            category,
            size: uncompressedSize,
            hash,
            dataUrl,
            resolution: res,
          });
        } catch (e: any) {
          warnings.push(`Falha ao decodificar imagem ${path}: ${e?.message}`);
        }
        continue;
      }

      // Recursos de áudio, fontes, modelos binários ou outros
      const hash = this.computeStringHash(`${path}_${uncompressedSize}`);
      detectedResources.push({
        path,
        filename,
        extension: ext,
        category,
        size: uncompressedSize,
        hash,
      });
    }

    // 5. Calcular estatísticas e construir registros universais iniciais
    const { categoriesCount, supportSummary, universalAssets, unresolvedAssets } = this.buildResourceSummary(
      detectedResources,
      manifestData.name
    );

    return {
      manifest: manifestData,
      format,
      totalFiles: entries.length,
      pngFiles,
      jsonFiles,
      detectedResources,
      terrainTextureDef,
      blocksDef,
      flipbookDefs,
      soundDefs,
      rawJsonFiles,
      categoriesCount,
      supportSummary,
      unresolvedAssets,
      universalAssets,
      warnings,
      errors,
    };
  }

  /**
   * Analisa arquivos de uma pasta descompactada.
   */
  private static async analyzeFolderFiles(files: File[]): Promise<RawTexturePackAnalysis> {
    const warnings: string[] = [];
    const errors: string[] = [];
    const detectedResources: DetectedResource[] = [];
    const rawJsonFiles = new Map<string, string>();

    let manifestData: TexturePackManifest | null = null;
    let format: ResourcePackFormat = 'unpacked_folder';
    let jsonFiles = 0;
    let pngFiles = 0;

    let terrainTextureDef: BedrockTerrainTextureFile | undefined;
    let blocksDef: BedrockBlocksFile | undefined;
    let flipbookDefs: BedrockFlipbookEntry[] | undefined;
    let soundDefs: BedrockSoundDefinitionsFile | undefined;

    // Encontrar manifest
    const manifestFile = files.find(f => f.name.toLowerCase() === 'manifest.json');
    const packMcmeta = files.find(f => f.name.toLowerCase() === 'pack.mcmeta');

    if (manifestFile) {
      try {
        const text = await manifestFile.text();
        rawJsonFiles.set(manifestFile.webkitRelativePath || manifestFile.name, text);
        manifestData = this.parseBedrockManifest(text, 'Pasta Bedrock');
      } catch (e: any) {
        warnings.push(`Erro ao ler manifest.json: ${e?.message}`);
      }
    } else if (packMcmeta) {
      try {
        const text = await packMcmeta.text();
        rawJsonFiles.set(packMcmeta.webkitRelativePath || packMcmeta.name, text);
        manifestData = this.parseJavaMcmeta(text, 'Pasta Java');
      } catch (e: any) {
        warnings.push(`Erro ao ler pack.mcmeta: ${e?.message}`);
      }
    }

    if (!manifestData) {
      manifestData = {
        name: 'Resource Pack (Pasta)',
        description: 'Pacote de recursos carregado a partir de pasta local',
        version: '1.0.0',
        author: 'Local',
        format,
        modules: [],
        dependencies: [],
      };
    }

    // Carregar JSONs e PNGs
    for (const f of files) {
      const path = (f.webkitRelativePath || f.name).replace(/\\/g, '/');
      const lower = path.toLowerCase();
      const ext = path.includes('.') ? path.split('.').pop()!.toLowerCase() : '';
      const category = this.categorizePath(path, ext);

      if (lower.endsWith('.json') || lower.endsWith('.mcmeta')) {
        jsonFiles++;
        try {
          const txt = await f.text();
          rawJsonFiles.set(path, txt);
          const hash = this.computeStringHash(txt);

          if (lower.endsWith('terrain_texture.json')) {
            terrainTextureDef = this.safeParseJson<BedrockTerrainTextureFile>(txt);
          } else if (lower.endsWith('blocks.json')) {
            blocksDef = this.safeParseJson<BedrockBlocksFile>(txt);
          } else if (lower.endsWith('flipbook_textures.json')) {
            flipbookDefs = this.safeParseJson<BedrockFlipbookEntry[]>(txt);
          } else if (lower.endsWith('sound_definitions.json')) {
            soundDefs = this.safeParseJson<BedrockSoundDefinitionsFile>(txt);
          }

          detectedResources.push({
            path,
            filename: f.name,
            extension: ext,
            category,
            size: f.size,
            hash,
            textData: txt,
          });
        } catch {}
        continue;
      }

      if (lower.endsWith('.png')) {
        pngFiles++;
        try {
          const dataUrl = await this.fileToDataUrl(f);
          const res = await this.readImageResolution(dataUrl);
          const hash = this.computeStringHash(dataUrl);

          detectedResources.push({
            path,
            filename: f.name,
            extension: 'png',
            category,
            size: f.size,
            hash,
            dataUrl,
            resolution: res,
          });
        } catch (e: any) {
          warnings.push(`Erro ao ler imagem ${path}: ${e?.message}`);
        }
        continue;
      }

      const hash = this.computeStringHash(`${path}_${f.size}`);
      detectedResources.push({
        path,
        filename: f.name,
        extension: ext,
        category,
        size: f.size,
        hash,
      });
    }

    const { categoriesCount, supportSummary, universalAssets, unresolvedAssets } = this.buildResourceSummary(
      detectedResources,
      manifestData.name
    );

    return {
      manifest: manifestData,
      format,
      totalFiles: files.length,
      pngFiles,
      jsonFiles,
      detectedResources,
      terrainTextureDef,
      blocksDef,
      flipbookDefs,
      soundDefs,
      rawJsonFiles,
      categoriesCount,
      supportSummary,
      unresolvedAssets,
      universalAssets,
      warnings,
      errors,
    };
  }

  private static safeParseJson<T>(jsonStr: string): T | undefined {
    try {
      // Remove possíveis comentários em estilo JSONC
      const clean = jsonStr.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
      return JSON.parse(clean);
    } catch {
      return undefined;
    }
  }

  public static parseBedrockManifest(jsonStr: string, fallbackName: string): TexturePackManifest {
    try {
      const clean = jsonStr.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
      const parsed = JSON.parse(clean);
      const header = parsed.header || {};
      const rawModules = Array.isArray(parsed.modules) ? parsed.modules : [];
      const rawDeps = Array.isArray(parsed.dependencies) ? parsed.dependencies : [];
      const rawSubpacks = Array.isArray(parsed.subpacks) ? parsed.subpacks : [];
      const rawCapabilities = Array.isArray(parsed.capabilities) ? parsed.capabilities : [];

      const modules: BedrockManifestModule[] = rawModules.map((m: any) => ({
        type: String(m.type || 'resources'),
        uuid: String(m.uuid || ''),
        version: m.version || '1.0.0',
        description: m.description,
      }));

      const dependencies: BedrockManifestDependency[] = rawDeps.map((d: any) => ({
        uuid: d.uuid ? String(d.uuid) : undefined,
        version: d.version,
        module_name: d.module_name,
      }));

      const subpacks: BedrockSubpack[] = rawSubpacks.map((s: any) => ({
        folder_name: String(s.folder_name || ''),
        name: String(s.name || ''),
        memory_tier: typeof s.memory_tier === 'number' ? s.memory_tier : undefined,
      }));

      const resourceModule = modules.find(m => m.type === 'resources') || modules[0];
      const name = header.name || resourceModule?.description || fallbackName;
      const description = header.description || '';
      const uuid = header.uuid || resourceModule?.uuid || '';
      const versionArr = Array.isArray(header.version) ? header.version.join('.') : header.version || '1.0.0';
      const minEngine = Array.isArray(header.min_engine_version) ? header.min_engine_version.join('.') : (header.min_engine_version || '');

      return {
        name,
        description,
        uuid,
        version: String(versionArr),
        author: parsed.metadata?.authors 
          ? (Array.isArray(parsed.metadata.authors) ? parsed.metadata.authors.join(', ') : String(parsed.metadata.authors))
          : undefined,
        minEngineVersion: minEngine ? String(minEngine) : undefined,
        format: 'bedrock_mcpack',
        modules,
        dependencies,
        capabilities: rawCapabilities.map(String),
        subpacks,
        metadata: parsed.metadata || {},
      };
    } catch {
      return {
        name: fallbackName,
        description: 'Pacote Minecraft Bedrock',
        version: '1.0.0',
        format: 'bedrock_mcpack',
        modules: [],
        dependencies: [],
      };
    }
  }

  private static parseJavaMcmeta(jsonStr: string, fallbackName: string): TexturePackManifest {
    try {
      const parsed = JSON.parse(jsonStr);
      const pack = parsed.pack || {};
      const description = typeof pack.description === 'string' ? pack.description : (pack.description?.text || 'Pacote Java Edition');
      const formatNum = pack.pack_format ? `Format ${pack.pack_format}` : '1.0.0';

      return {
        name: fallbackName,
        description,
        version: formatNum,
        format: 'java_zip',
        modules: [],
        dependencies: [],
      };
    } catch {
      return {
        name: fallbackName,
        description: 'Pacote Minecraft Java',
        version: '1.0.0',
        format: 'java_zip',
        modules: [],
        dependencies: [],
      };
    }
  }

  public static categorizePath(path: string, extension: string): ResourceCategory {
    const p = path.toLowerCase().replace(/\\/g, '/');
    const ext = extension.toLowerCase();

    // Metadados do pacote
    if (p.endsWith('manifest.json') || p.endsWith('pack.mcmeta') || p.includes('pack_icon') || p.includes('pack.png')) {
      return 'meta';
    }

    // Sons e áudio
    if (ext === 'ogg' || ext === 'wav' || ext === 'mp3' || p.includes('/sounds/') || p.includes('sound_definitions')) {
      return 'sound';
    }

    // Fontes
    if (p.includes('/font/') || p.includes('/fonts/') || ext === 'ttf' || ext === 'otf') {
      return 'font';
    }

    // Modelos geométricos
    if (p.includes('/models/') || p.includes('/geometry/') || (ext === 'json' && p.includes('/entity/') && !p.includes('/textures/'))) {
      return 'model';
    }

    // Animações
    if (p.includes('/animations/') || p.includes('/animation_controllers/')) {
      return 'animation';
    }

    // Attachables Bedrock
    if (p.includes('/attachables/')) {
      return 'attachable';
    }

    // Partículas
    if (p.includes('/particles/') || p.includes('/particle/')) {
      return 'particle';
    }

    // Interface de Usuário
    if (p.includes('/gui/') || p.includes('/ui/')) {
      return 'ui';
    }

    // Ambiente / Colormaps
    if (p.includes('/environment/') || p.includes('/colormap/')) {
      return 'environment';
    }

    // Texturas de Blocos
    if (p.includes('/blocks/') || p.includes('/block/') || p.endsWith('terrain_texture.json') || p.endsWith('blocks.json')) {
      return 'block';
    }

    // Texturas de Itens
    if (p.includes('/items/') || p.includes('/item/')) {
      return 'item';
    }

    // Entidades
    if (p.includes('/entity/') || p.includes('/entities/') || p.includes('/mob/')) {
      return 'entity';
    }

    // Arquivos com extensões não suportadas ou binárias desconhecidas
    if (['exe', 'dll', 'bat', 'sh', 'bin'].includes(ext)) {
      return 'unsupported';
    }

    if (!['png', 'json', 'ogg', 'wav', 'tga', 'fsb'].includes(ext)) {
      return 'unrecognized';
    }

    return 'other';
  }

  private static buildResourceSummary(
    detected: DetectedResource[],
    packName: string
  ): {
    categoriesCount: Record<ResourceCategory, number>;
    supportSummary: Record<ResourceSupportLevel, number>;
    universalAssets: BedrockUniversalAssetRecord[];
    unresolvedAssets: BedrockUniversalAssetRecord[];
  } {
    const categoriesCount: Record<ResourceCategory, number> = {
      block: 0,
      item: 0,
      entity: 0,
      particle: 0,
      attachable: 0,
      model: 0,
      animation: 0,
      sound: 0,
      font: 0,
      ui: 0,
      environment: 0,
      meta: 0,
      unrecognized: 0,
      unsupported: 0,
      other: 0,
    };

    const supportSummary: Record<ResourceSupportLevel, number> = {
      SUPPORTED: 0,
      PARTIALLY_SUPPORTED: 0,
      UNSUPPORTED: 0,
      UNRESOLVED: 0,
      UNRECOGNIZED: 0,
    };

    const universalAssets: BedrockUniversalAssetRecord[] = [];
    const unresolvedAssets: BedrockUniversalAssetRecord[] = [];
    const timestamp = Date.now();

    for (const res of detected) {
      categoriesCount[res.category] = (categoriesCount[res.category] || 0) + 1;

      let supportLevel: ResourceSupportLevel = 'UNRESOLVED';
      let canonicalTarget = `unresolved:pack:${res.filename}`;

      switch (res.category) {
        case 'block':
          supportLevel = 'SUPPORTED';
          canonicalTarget = `block:sc:${res.filename.replace(/\.png$/i, '')}`;
          break;
        case 'ui':
        case 'environment':
        case 'font':
          supportLevel = 'PARTIALLY_SUPPORTED';
          canonicalTarget = `ui:sc:${res.filename.replace(/\.[^.]+$/i, '')}`;
          break;
        case 'item':
          supportLevel = 'PARTIALLY_SUPPORTED';
          canonicalTarget = `item:sc:${res.filename.replace(/\.png$/i, '')}`;
          break;
        case 'entity':
        case 'model':
        case 'animation':
        case 'attachable':
          supportLevel = 'UNSUPPORTED';
          canonicalTarget = `entity:sc:${res.filename.replace(/\.[^.]+$/i, '')}`;
          break;
        case 'sound':
          supportLevel = 'PARTIALLY_SUPPORTED';
          canonicalTarget = `sound:sc:${res.filename.replace(/\.[^.]+$/i, '')}`;
          break;
        case 'unrecognized':
          supportLevel = 'UNRECOGNIZED';
          canonicalTarget = `unrecognized:${res.path}`;
          break;
        case 'unsupported':
          supportLevel = 'UNSUPPORTED';
          canonicalTarget = `unsupported:${res.path}`;
          break;
        default:
          supportLevel = 'UNRESOLVED';
          canonicalTarget = `unresolved:${res.path}`;
      }

      supportSummary[supportLevel] = (supportSummary[supportLevel] || 0) + 1;

      const record: BedrockUniversalAssetRecord = {
        id: `asset_${packName.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${res.filename.replace(/[^a-z0-9]/gi, '_')}_${timestamp}`,
        uuid: `uuid_${res.hash || Math.random().toString(36).substring(2)}`,
        sourceNamespace: 'minecraft',
        targetNamespace: 'sc',
        sourceIdentifier: `minecraft:${res.filename.replace(/\.[^.]+$/i, '')}`,
        canonicalTarget,
        category: res.category,
        supportLevel,
        format: res.extension,
        originalPath: res.path,
        hash: res.hash || this.computeStringHash(res.path),
        size: res.size,
        resolution: res.resolution,
        metadata: {
          originalCategory: res.category,
          detectedPath: res.path,
        },
        dataUrl: res.dataUrl,
        textData: res.textData,
      };

      universalAssets.push(record);
      if (supportLevel === 'UNRESOLVED') {
        unresolvedAssets.push(record);
      }
    }

    return {
      categoriesCount,
      supportSummary,
      universalAssets,
      unresolvedAssets,
    };
  }

  public static computeStringHash(str: string): string {
    let hash = 0;
    const len = Math.min(str.length, 2048);
    for (let i = 0; i < len; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash |= 0;
    }
    return Math.abs(hash).toString(16).padStart(8, '0');
  }

  private static readImageResolution(dataUrl: string): Promise<{ width: number; height: number }> {
    return new Promise((resolve) => {
      if (typeof Image === 'undefined') {
        resolve({ width: 64, height: 64 });
        return;
      }
      const img = new Image();
      img.onload = () => {
        resolve({ width: img.naturalWidth || 64, height: img.naturalHeight || 64 });
      };
      img.onerror = () => {
        resolve({ width: 64, height: 64 });
      };
      img.src = dataUrl;
    });
  }

  private static fileToDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  private static createEmptyAnalysis(format: ResourcePackFormat, warnings: string[], errors: string[]): RawTexturePackAnalysis {
    return {
      manifest: {
        name: 'Pacote Inválido',
        description: '',
        version: '0.0.0',
        format,
        modules: [],
        dependencies: [],
      },
      format,
      totalFiles: 0,
      pngFiles: 0,
      jsonFiles: 0,
      detectedResources: [],
      rawJsonFiles: new Map(),
      categoriesCount: {
        block: 0,
        item: 0,
        entity: 0,
        particle: 0,
        attachable: 0,
        model: 0,
        animation: 0,
        sound: 0,
        font: 0,
        ui: 0,
        environment: 0,
        meta: 0,
        unrecognized: 0,
        unsupported: 0,
        other: 0,
      },
      supportSummary: {
        SUPPORTED: 0,
        PARTIALLY_SUPPORTED: 0,
        UNSUPPORTED: 0,
        UNRESOLVED: 0,
        UNRECOGNIZED: 0,
      },
      unresolvedAssets: [],
      universalAssets: [],
      warnings,
      errors,
    };
  }
}

