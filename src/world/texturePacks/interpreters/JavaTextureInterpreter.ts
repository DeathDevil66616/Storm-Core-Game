/**
 * STORM CORE ENGINE — JAVA TEXTURE INTERPRETER
 * 
 * Interpretador dedicado para Minecraft Java Edition Resource Packs.
 * Trata nativamente:
 * - pack.mcmeta (metadados do pacote: pack_format, description)
 * - assets/<namespace>/textures/<category>/<path>.png
 * - namespaces múltiplos e customizados (não restrito a "minecraft")
 * - arquivos de animação e propriedades .png.mcmeta (animation, frametime, frames, interpolate)
 * - categorias Java (block, item, entity, particle, environment, gui, font, etc.)
 */

import type { DetectedResource } from '../types';

export interface JavaAnimationMeta {
  frameTime: number;
  frames?: Array<number | { index: number; time: number }>;
  interpolate?: boolean;
  width?: number;
  height?: number;
  frameCount: number;
  loop: boolean;
}

export interface JavaMcmetaData {
  animation?: {
    frametime?: number;
    frames?: Array<number | { index: number; time: number }>;
    interpolate?: boolean;
    width?: number;
    height?: number;
  };
  texture?: {
    blur?: boolean;
    clamp?: boolean;
  };
}

export interface JavaParsedTexture {
  resource: DetectedResource;
  namespace: string;
  category: string;
  resourceLocation: string; // e.g. "minecraft:block/stone"
  cleanStem: string; // e.g. "stone"
  mcmeta?: JavaMcmetaData;
  animationMeta?: JavaAnimationMeta;
  isAnimated: boolean;
}

export interface JavaPackMetadata {
  description: string;
  packFormat: number;
  supportedFormats?: [number, number] | number[];
}

export class JavaTextureInterpreter {
  /**
   * Interpreta o pack.mcmeta do Java Edition.
   */
  public static parsePackMcmeta(content: string): JavaPackMetadata {
    try {
      const parsed = JSON.parse(content);
      const pack = parsed.pack || {};
      return {
        description: typeof pack.description === 'string' 
          ? pack.description 
          : (pack.description?.text || 'Java Resource Pack'),
        packFormat: typeof pack.pack_format === 'number' ? pack.pack_format : 15,
        supportedFormats: pack.supported_formats,
      };
    } catch {
      return {
        description: 'Java Resource Pack',
        packFormat: 15,
      };
    }
  }

  /**
   * Analisa um caminho de arquivo dentro do Resource Pack Java e extrai namespace, categoria e resource location.
   * Padrão canônico: assets/<namespace>/textures/<category>/<path>.png
   */
  public static parseResourcePath(path: string): {
    isJavaAsset: boolean;
    namespace: string;
    category: string;
    subpath: string;
    resourceLocation: string;
    cleanStem: string;
  } {
    const norm = path.replace(/\\/g, '/').replace(/^\/+/, '');
    const parts = norm.split('/');

    // Deve começar com assets/
    if (parts.length >= 4 && parts[0].toLowerCase() === 'assets') {
      const namespace = parts[1].toLowerCase();
      // O terceiro segmento geralmente é "textures"
      if (parts[2].toLowerCase() === 'textures') {
        const category = parts[3].toLowerCase();
        const subpathWithExt = parts.slice(4).join('/');
        const subpath = subpathWithExt.replace(/\.png$/i, '');
        const filename = parts[parts.length - 1];
        const cleanStem = filename.replace(/\.png$/i, '').toLowerCase();
        const resourceLocation = `${namespace}:${category}/${subpath}`;

        return {
          isJavaAsset: true,
          namespace,
          category,
          subpath,
          resourceLocation,
          cleanStem,
        };
      }
    }

    // Heurística de fallback para pastas soltas sem prefixo assets/
    if (norm.startsWith('textures/')) {
      const cat = parts[1] ? parts[1].toLowerCase() : 'other';
      const sub = parts.slice(2).join('/').replace(/\.png$/i, '');
      const stem = (parts[parts.length - 1] || '').replace(/\.png$/i, '').toLowerCase();
      return {
        isJavaAsset: true,
        namespace: 'minecraft',
        category: cat,
        subpath: sub,
        resourceLocation: `minecraft:${cat}/${sub}`,
        cleanStem: stem,
      };
    }

    const filename = parts[parts.length - 1] || norm;
    const stem = filename.replace(/\.png$/i, '').toLowerCase();
    return {
      isJavaAsset: false,
      namespace: 'minecraft',
      category: 'other',
      subpath: stem,
      resourceLocation: `minecraft:other/${stem}`,
      cleanStem: stem,
    };
  }

  /**
   * Processa o arquivo .png.mcmeta associado a uma textura Java.
   */
  public static parseMcmeta(
    mcmetaText: string,
    width: number = 64,
    height: number = 64
  ): { mcmeta: JavaMcmetaData; animationMeta?: JavaAnimationMeta; isAnimated: boolean } {
    try {
      const parsed: JavaMcmetaData = JSON.parse(mcmetaText);
      if (parsed.animation) {
        const frameW = parsed.animation.width || width;
        const frameH = parsed.animation.height || (parsed.animation.width || width);
        const frameCount = Math.max(1, Math.floor(height / (frameH || 64)));

        const animMeta: JavaAnimationMeta = {
          frameTime: parsed.animation.frametime || 1,
          frames: parsed.animation.frames,
          interpolate: parsed.animation.interpolate || false,
          width: frameW,
          height: frameH,
          frameCount,
          loop: true,
        };

        return {
          mcmeta: parsed,
          animationMeta: animMeta,
          isAnimated: true,
        };
      }

      return { mcmeta: parsed, isAnimated: false };
    } catch {
      return { mcmeta: {}, isAnimated: false };
    }
  }

  /**
   * Interpreta todos os PNGs Java de um pacote de recursos e conecta seus .png.mcmeta.
   */
  public static interpretJavaPack(
    allPngs: DetectedResource[],
    rawJsonFiles: Map<string, string>
  ): JavaParsedTexture[] {
    const results: JavaParsedTexture[] = [];

    for (const res of allPngs) {
      const parsedPath = this.parseResourcePath(res.path);
      const mcmetaPath = res.path + '.mcmeta';
      const mcmetaText = rawJsonFiles.get(mcmetaPath) || rawJsonFiles.get(mcmetaPath.toLowerCase());

      let mcmetaData: JavaMcmetaData | undefined;
      let animMeta: JavaAnimationMeta | undefined;
      let isAnimated = false;

      if (mcmetaText) {
        const w = res.resolution?.width || 64;
        const h = res.resolution?.height || 64;
        const metaRes = this.parseMcmeta(mcmetaText, w, h);
        mcmetaData = metaRes.mcmeta;
        animMeta = metaRes.animationMeta;
        isAnimated = metaRes.isAnimated;
      } else if (res.resolution && res.resolution.height > res.resolution.width && res.resolution.height % res.resolution.width === 0) {
        // Detecção de tira vertical de animação sem .mcmeta
        const w = res.resolution.width;
        const h = res.resolution.height;
        const frameCount = Math.floor(h / w);
        if (frameCount > 1) {
          isAnimated = true;
          animMeta = {
            frameTime: 2,
            frameCount,
            loop: true,
            width: w,
            height: w,
          };
        }
      }

      results.push({
        resource: res,
        namespace: parsedPath.namespace,
        category: parsedPath.category,
        resourceLocation: parsedPath.resourceLocation,
        cleanStem: parsedPath.cleanStem,
        mcmeta: mcmetaData,
        animationMeta: animMeta,
        isAnimated,
      });
    }

    return results;
  }
}
