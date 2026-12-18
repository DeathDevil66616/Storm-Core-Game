/**
 * STORM CORE ENGINE — UNIVERSAL MINECRAFT TEXTURE RESOLVER
 * (JAVA EDITION + BEDROCK EDITION COEXISTENCE ENGINE)
 * 
 * Arquitetura Universal de Resolução:
 * - Interpretação Bedrock nativa via BedrockTextureInterpreter (manifest.json, terrain_texture.json, blocks.json, flipbook_textures.json)
 * - Interpretação Java nativa via JavaTextureInterpreter (pack.mcmeta, assets/<namespace>/textures/<category>/..., .png.mcmeta)
 * - Coexistência real: Java e Bedrock coexistem no mesmo projeto sem conversão forçada
 * - Multi-resolução: preserva 16x16, 32x32, 64x64, 128x128, 256x256, 512x512 ou qualquer resolução válida
 * - Preservação estrita de faces cardinais: up, down, north, south, east, west, side, all
 * - Preservação de 100% dos recursos não associados como Assets UNRESOLVED (nenhum arquivo é descartado)
 */

import { MinecraftIdentifierTranslator } from './MinecraftIdentifierTranslator';
import { BedrockTextureInterpreter } from './interpreters/BedrockTextureInterpreter';
import { JavaTextureInterpreter, JavaParsedTexture } from './interpreters/JavaTextureInterpreter';
import type { 
  RawTexturePackAnalysis,
  DetectedResource, 
  BlockTranslationResult, 
  BlockFaceMapping, 
  UnresolvedResource,
  BedrockTerrainTextureVariant,
  BedrockUniversalAssetRecord,
  UniversalTextureAsset,
  SourceEdition,
  ResolutionSource,
  ResourceCategory,
  TextureAssetStatus
} from './types';
import { getBlock } from '../BlockRegistry';

export interface ResolutionOutput {
  translations: BlockTranslationResult[];
  unresolvedList: UnresolvedResource[];
  allDetectedPngs: DetectedResource[];
  associatedPngPaths: Set<string>;
  universalAssets: BedrockUniversalAssetRecord[];
  universalTextureAssets: UniversalTextureAsset[];
}

export class MinecraftTextureResolver {
  /**
   * Executa a resolução universal das texturas de Resource Packs Minecraft (Bedrock e/ou Java).
   */
  public static resolve(
    analysis: RawTexturePackAnalysis,
    sourcePackName: string
  ): ResolutionOutput {
    const { detectedResources, terrainTextureDef, blocksDef, flipbookDefs, rawJsonFiles } = analysis;
    const allPngs = detectedResources.filter(r => r.extension.toLowerCase() === 'png' && r.dataUrl);

    // 1. Indexação abrangente de PNGs para busca rápida e unívoca
    const pngByExactPath = new Map<string, DetectedResource>();
    const pngByNormPath = new Map<string, DetectedResource>();
    const pngByStem = new Map<string, DetectedResource[]>();

    for (const res of allPngs) {
      const cleanPath = res.path.replace(/\\/g, '/');
      pngByExactPath.set(cleanPath, res);

      const norm = cleanPath.toLowerCase();
      pngByNormPath.set(norm, res);

      // Normalizado sem extensão .png
      if (norm.endsWith('.png')) {
        pngByNormPath.set(norm.slice(0, -4), res);
      }

      // Normalizado sem prefixo textures/
      const withoutTextures = norm.replace(/^textures\//, '');
      pngByNormPath.set(withoutTextures, res);
      if (withoutTextures.endsWith('.png')) {
        pngByNormPath.set(withoutTextures.slice(0, -4), res);
      }

      // Normalizado sem prefixo assets/<namespace>/textures/
      const javaMatch = norm.match(/^assets\/[^/]+\/textures\/(.+)$/);
      if (javaMatch) {
        const sub = javaMatch[1];
        pngByNormPath.set(sub, res);
        if (sub.endsWith('.png')) {
          pngByNormPath.set(sub.slice(0, -4), res);
        }
      }

      // Indexação por stem (nome do arquivo sem extensão)
      const stem = (res.filename.endsWith('.png') ? res.filename.slice(0, -4) : res.filename).toLowerCase();
      if (!pngByStem.has(stem)) {
        pngByStem.set(stem, []);
      }
      pngByStem.get(stem)!.push(res);
    }

    // Função de resolução de arquivo PNG a partir de caminhos ou identificadores
    const findPngResource = (targetPath: string): DetectedResource | undefined => {
      const norm = targetPath.replace(/\\/g, '/').toLowerCase().trim();
      if (pngByNormPath.has(norm)) return pngByNormPath.get(norm);
      if (pngByNormPath.has(norm + '.png')) return pngByNormPath.get(norm + '.png');
      if (pngByNormPath.has('textures/' + norm)) return pngByNormPath.get('textures/' + norm);
      if (pngByNormPath.has('textures/' + norm + '.png')) return pngByNormPath.get('textures/' + norm + '.png');

      // Tenta por stem
      const lastSlash = norm.lastIndexOf('/');
      const stem = (lastSlash >= 0 ? norm.slice(lastSlash + 1) : norm).replace(/\.png$/, '');
      if (pngByStem.has(stem)) {
        const candidates = pngByStem.get(stem)!;
        // Prioriza candidates dentro de /blocks/ ou /block/
        const blockCandidate = candidates.find(c => 
          c.path.toLowerCase().includes('/blocks/') || 
          c.path.toLowerCase().includes('/block/')
        );
        return blockCandidate || candidates[0];
      }

      return undefined;
    };

    // 2. Interpretador Bedrock dedicado
    const { keyToPaths: bedrockTerrainMap, keyToVariants: bedrockVariantsMap } = 
      BedrockTextureInterpreter.parseTerrainTexture(terrainTextureDef);
    const bedrockBlocksMap = BedrockTextureInterpreter.parseBlocksJson(blocksDef);
    const bedrockFlipbooksMap = BedrockTextureInterpreter.parseFlipbooks(flipbookDefs);

    // Resolução recursiva de chave Bedrock para PNG
    const resolveBedrockKeyToPng = (
      rawKey: string,
      visited = new Set<string>()
    ): DetectedResource | undefined => {
      const lower = rawKey.toLowerCase().trim();
      if (visited.has(lower)) return undefined; // Proteção contra ciclos
      visited.add(lower);

      const direct = findPngResource(lower);
      if (direct) return direct;

      if (bedrockTerrainMap.has(lower)) {
        const paths = bedrockTerrainMap.get(lower)!;
        for (const p of paths) {
          const res = findPngResource(p);
          if (res) return res;
          const sub = resolveBedrockKeyToPng(p, visited);
          if (sub) return sub;
        }
      }

      return undefined;
    };

    // 3. Interpretador Java dedicado
    const javaParsedList = JavaTextureInterpreter.interpretJavaPack(allPngs, rawJsonFiles);
    const javaByNormPath = new Map<string, JavaParsedTexture>();
    for (const jp of javaParsedList) {
      javaByNormPath.set(jp.resource.path.toLowerCase().replace(/\\/g, '/'), jp);
    }

    // Helper de animação para qualquer recurso (Bedrock Flipbook ou Java .mcmeta)
    const checkResourceAnimation = (
      res: DetectedResource,
      bedrockKey?: string
    ): { 
      isAnimated: boolean; 
      meta?: { 
        frameTime: number; 
        frames?: number[]; 
        loop: boolean; 
        frameCount: number; 
        interpolate?: boolean;
        width?: number;
        height?: number;
      } 
    } => {
      const normPath = res.path.toLowerCase().replace(/\\/g, '/');
      const stem = res.filename.replace(/\.png$/i, '').toLowerCase();

      // Verificar Bedrock Flipbook
      let fb = bedrockFlipbooksMap.get(normPath) || 
               bedrockFlipbooksMap.get(normPath.replace(/\.png$/, '')) || 
               bedrockFlipbooksMap.get(stem);
      if (!fb && bedrockKey) {
        fb = bedrockFlipbooksMap.get(bedrockKey.toLowerCase());
      }

      if (fb) {
        const w = res.resolution?.width || 64;
        const h = res.resolution?.height || 64;
        const frameCount = fb.frameCount || Math.max(1, Math.round(h / w));
        return {
          isAnimated: true,
          meta: {
            frameTime: fb.ticksPerFrame || 2,
            frames: fb.frames,
            loop: true,
            frameCount,
            interpolate: fb.blendFrames,
            width: w,
            height: w,
          },
        };
      }

      // Verificar Java .mcmeta
      const jp = javaByNormPath.get(normPath);
      if (jp && jp.isAnimated && jp.animationMeta) {
        return {
          isAnimated: true,
          meta: {
            frameTime: jp.animationMeta.frameTime || 2,
            frames: Array.isArray(jp.animationMeta.frames) 
              ? jp.animationMeta.frames.map(f => typeof f === 'number' ? f : f.index) 
              : undefined,
            loop: jp.animationMeta.loop ?? true,
            frameCount: jp.animationMeta.frameCount || 1,
            interpolate: jp.animationMeta.interpolate,
            width: jp.animationMeta.width,
            height: jp.animationMeta.height,
          },
        };
      }

      // Fallback para arquivo .png.mcmeta bruto
      const mcmetaContent = rawJsonFiles.get(res.path + '.mcmeta') || rawJsonFiles.get((res.path + '.mcmeta').toLowerCase());
      if (mcmetaContent) {
        const metaRes = JavaTextureInterpreter.parseMcmeta(mcmetaContent, res.resolution?.width, res.resolution?.height);
        if (metaRes.isAnimated && metaRes.animationMeta) {
          return {
            isAnimated: true,
            meta: {
              frameTime: metaRes.animationMeta.frameTime,
              frames: Array.isArray(metaRes.animationMeta.frames)
                ? metaRes.animationMeta.frames.map(f => typeof f === 'number' ? f : f.index)
                : undefined,
              loop: metaRes.animationMeta.loop,
              frameCount: metaRes.animationMeta.frameCount,
              interpolate: metaRes.animationMeta.interpolate,
              width: metaRes.animationMeta.width,
              height: metaRes.animationMeta.height,
            },
          };
        }
      }

      return { isAnimated: false };
    };

    // Mapa unificado de blocos em resolução
    const blockMap = new Map<string, {
      sourceNamespace: string;
      sourceId: string;
      targetId: string;
      targetIdentifier: string;
      textures: BlockFaceMapping;
      resolution: { width: number; height: number };
      isAnimated: boolean;
      animationMeta?: { frameTime: number; frames?: number[]; loop: boolean; frameCount?: number; interpolate?: boolean };
      bedrockReferences: Record<string, string>;
      variants: BedrockTerrainTextureVariant[];
      sound?: string;
      isFlora?: boolean;
      sourceEdition: SourceEdition;
      resolutionSource: ResolutionSource;
      resourceLocation?: string;
    }>();

    const associatedPngPaths = new Set<string>();

    const isFloraName = (name: string): boolean => {
      const n = name.toLowerCase();
      return n.includes('fern') || n.includes('flower') || n.includes('grass') ||
             n.includes('tulip') || n.includes('orchid') || n.includes('dandelion') ||
             n.includes('poppy') || n.includes('mushroom') || n.includes('sapling') ||
             n.includes('bush') || n.includes('reeds') || n.includes('cactus') ||
             n.includes('leaves') || n.includes('vine') || n.includes('lily');
    };

    // =========================================================================
    // FASE A: INTERPRETAÇÃO BEDROCK BLOCKS.JSON & TERRAIN_TEXTURE.JSON
    // =========================================================================
    if (bedrockBlocksMap.size > 0) {
      for (const [rawBlockId, blockEntry] of bedrockBlocksMap.entries()) {
        const translation = MinecraftIdentifierTranslator.translate(rawBlockId);
        const targetBlock = translation.canonicalBlock || getBlock(translation.targetIdentifier) || getBlock(translation.targetId);
        if (!targetBlock) continue;

        const key = targetBlock.identifier;
        if (!blockMap.has(key)) {
          blockMap.set(key, {
            sourceNamespace: 'minecraft',
            sourceId: translation.sourceId,
            targetId: targetBlock.name,
            targetIdentifier: targetBlock.identifier,
            textures: {},
            resolution: { width: 64, height: 64 },
            isAnimated: false,
            bedrockReferences: {},
            variants: [],
            sound: blockEntry.sound,
            isFlora: isFloraName(translation.sourceId) || isFloraName(targetBlock.name),
            sourceEdition: 'bedrock',
            resolutionSource: 'EXPLICIT_REFERENCE',
          });
        }

        const entry = blockMap.get(key)!;
        const faces = blockEntry.faces;

        // Se face "all" estiver definida
        if (faces.all) {
          const res = resolveBedrockKeyToPng(faces.all);
          if (res && res.dataUrl) {
            entry.textures.all = res.dataUrl;
            entry.textures.top = res.dataUrl;
            entry.textures.bottom = res.dataUrl;
            entry.textures.side = res.dataUrl;
            entry.textures.north = res.dataUrl;
            entry.textures.south = res.dataUrl;
            entry.textures.east = res.dataUrl;
            entry.textures.west = res.dataUrl;
            entry.resolution = res.resolution || entry.resolution;
            entry.bedrockReferences.all = faces.all;

            const vars = bedrockVariantsMap.get(faces.all.toLowerCase()) || [];
            if (vars.length > 0) entry.variants = vars;

            associatedPngPaths.add(res.path);
            const anim = checkResourceAnimation(res, faces.all);
            if (anim.isAnimated) {
              entry.isAnimated = true;
              entry.animationMeta = anim.meta;
            }
          }
        }

        // Mapeamento individual de faces cardinais (up, down, side, north, south, east, west)
        const faceKeys: Array<{ face: keyof BlockFaceMapping; ref?: string }> = [
          { face: 'top', ref: faces.up },
          { face: 'bottom', ref: faces.down },
          { face: 'side', ref: faces.side },
          { face: 'north', ref: faces.north },
          { face: 'south', ref: faces.south },
          { face: 'east', ref: faces.east },
          { face: 'west', ref: faces.west },
        ];

        for (const fk of faceKeys) {
          if (!fk.ref) continue;
          const res = resolveBedrockKeyToPng(fk.ref);
          if (res && res.dataUrl) {
            entry.textures[fk.face] = res.dataUrl;
            entry.resolution = res.resolution || entry.resolution;
            entry.bedrockReferences[fk.face] = fk.ref;
            associatedPngPaths.add(res.path);

            const vars = bedrockVariantsMap.get(fk.ref.toLowerCase()) || [];
            if (vars.length > 0 && entry.variants.length === 0) {
              entry.variants = vars;
            }

            const anim = checkResourceAnimation(res, fk.ref);
            if (anim.isAnimated) {
              entry.isAnimated = true;
              entry.animationMeta = anim.meta;
            }
          }
        }
      }
    }

    // Bedrock: terrain_texture.json para blocos adicionais não mapeados em blocks.json
    if (bedrockTerrainMap.size > 0) {
      for (const [textureKey] of bedrockTerrainMap.entries()) {
        const translation = MinecraftIdentifierTranslator.translate(textureKey);
        const targetBlock = translation.canonicalBlock || getBlock(translation.targetIdentifier) || getBlock(translation.targetId);
        if (!targetBlock) continue;

        const key = targetBlock.identifier;
        if (!blockMap.has(key)) {
          blockMap.set(key, {
            sourceNamespace: 'minecraft',
            sourceId: translation.sourceId,
            targetId: targetBlock.name,
            targetIdentifier: targetBlock.identifier,
            textures: {},
            resolution: { width: 64, height: 64 },
            isAnimated: false,
            bedrockReferences: {},
            variants: bedrockVariantsMap.get(textureKey) || [],
            isFlora: isFloraName(translation.sourceId) || isFloraName(targetBlock.name),
            sourceEdition: 'bedrock',
            resolutionSource: 'EXPLICIT_REFERENCE',
          });
        }

        const entry = blockMap.get(key)!;
        const res = resolveBedrockKeyToPng(textureKey);
        if (res && res.dataUrl) {
          const parsed = MinecraftIdentifierTranslator.parseTextureFilename(textureKey);
          const face = parsed.face;

          if (face === 'all') {
            if (!entry.textures.all) entry.textures.all = res.dataUrl;
            if (!entry.textures.side) entry.textures.side = res.dataUrl;
            if (!entry.textures.top) entry.textures.top = res.dataUrl;
            if (!entry.textures.bottom) entry.textures.bottom = res.dataUrl;
          } else {
            if (!entry.textures[face]) entry.textures[face] = res.dataUrl;
          }

          entry.resolution = res.resolution || entry.resolution;
          entry.bedrockReferences[face] = textureKey;
          associatedPngPaths.add(res.path);

          const anim = checkResourceAnimation(res, textureKey);
          if (anim.isAnimated) {
            entry.isAnimated = true;
            entry.animationMeta = anim.meta;
          }
        }
      }
    }

    // =========================================================================
    // FASE B.0: INTERPRETAÇÃO DE MODELOS E BLOCKSTATES JAVA (models/block/*.json)
    // =========================================================================
    const javaModelJsonMap = new Map<string, any>();
    const javaBlockstateToModel = new Map<string, string>();

    for (const [rawPath, content] of rawJsonFiles.entries()) {
      const lower = rawPath.toLowerCase().replace(/\\/g, '/');
      if (!lower.endsWith('.json')) continue;
      if (lower.includes('/models/block/') || lower.startsWith('models/block/')) {
        const stem = lower.split('/').pop()!.replace(/\.json$/, '');
        try {
          javaModelJsonMap.set(stem, JSON.parse(content.replace(/\/\/.*$/gm, '')));
        } catch {}
      } else if (lower.includes('/blockstates/') || lower.startsWith('blockstates/')) {
        const stem = lower.split('/').pop()!.replace(/\.json$/, '');
        try {
          const m = content.match(/"model"\s*:\s*"([^"]+)"/);
          if (m && m[1]) {
            const modelStem = m[1].split('/').pop()!.replace(/\.json$/i, '').toLowerCase();
            javaBlockstateToModel.set(stem, modelStem);
          }
        } catch {}
      }
    }

    const getMergedJavaModelTextures = (modelStem: string, depth = 0): Record<string, string> => {
      if (depth > 6) return {};
      const modelObj = javaModelJsonMap.get(modelStem);
      if (!modelObj || typeof modelObj !== 'object') return {};
      let parentTextures: Record<string, string> = {};
      if (typeof modelObj.parent === 'string') {
        const parentStem = modelObj.parent.split('/').pop()!.replace(/\.json$/i, '').toLowerCase();
        if (parentStem && parentStem !== modelStem) {
          parentTextures = getMergedJavaModelTextures(parentStem, depth + 1);
        }
      }
      const ownTextures: Record<string, string> = {};
      if (modelObj.textures && typeof modelObj.textures === 'object') {
        for (const [k, v] of Object.entries(modelObj.textures)) {
          if (typeof v === 'string') ownTextures[k.toLowerCase()] = v;
        }
      }
      const merged = { ...parentTextures, ...ownTextures };
      // Resolver referências internas "#chave"
      for (let pass = 0; pass < 3; pass++) {
        for (const [k, v] of Object.entries(merged)) {
          if (v.startsWith('#')) {
            const refKey = v.slice(1).toLowerCase();
            if (merged[refKey] && !merged[refKey].startsWith('#')) {
              merged[k] = merged[refKey];
            }
          }
        }
      }
      return merged;
    };

    const allJavaModelTargets = new Set<string>([
      ...javaModelJsonMap.keys(),
      ...javaBlockstateToModel.keys(),
    ]);

    for (const rawName of allJavaModelTargets) {
      const modelStem = javaBlockstateToModel.get(rawName) || rawName;
      const mergedTextures = getMergedJavaModelTextures(modelStem);
      if (Object.keys(mergedTextures).length === 0) continue;

      const translation = MinecraftIdentifierTranslator.translate(rawName);
      const targetBlock = translation.canonicalBlock || getBlock(translation.targetIdentifier) || getBlock(translation.targetId);
      if (!targetBlock) continue;

      const key = targetBlock.identifier;
      if (!blockMap.has(key)) {
        blockMap.set(key, {
          sourceNamespace: 'minecraft',
          sourceId: translation.sourceId,
          targetId: targetBlock.name,
          targetIdentifier: targetBlock.identifier,
          textures: {},
          resolution: { width: 64, height: 64 },
          isAnimated: false,
          bedrockReferences: {},
          variants: [],
          isFlora: isFloraName(translation.sourceId) || isFloraName(targetBlock.name),
          sourceEdition: 'java',
          resolutionSource: 'EXPLICIT_REFERENCE',
        });
      }

      const entry = blockMap.get(key)!;
      const cleanRef = (val?: string) =>
        val && !val.startsWith('#') ? val.replace(/^[a-z0-9_.-]+:/i, '').replace(/^textures\//i, '') : undefined;

      const allRef = cleanRef(
        mergedTextures.all ||
        mergedTextures.cross ||
        mergedTextures.plant ||
        mergedTextures.crop ||
        mergedTextures.flower ||
        mergedTextures.leaves ||
        mergedTextures.wool ||
        mergedTextures.pattern ||
        mergedTextures.pane ||
        mergedTextures.rail ||
        mergedTextures.torch ||
        mergedTextures.lantern ||
        mergedTextures.layer0 ||
        mergedTextures['0'] ||
        mergedTextures.texture
      );
      const topRef = cleanRef(mergedTextures.top || mergedTextures.up || mergedTextures.end || mergedTextures.cap);
      const bottomRef = cleanRef(mergedTextures.bottom || mergedTextures.down || mergedTextures.end);
      const sideRef = cleanRef(
        mergedTextures.side ||
        mergedTextures.wall ||
        mergedTextures.bark ||
        mergedTextures.log ||
        mergedTextures.stem ||
        mergedTextures.stalk
      );
      const northRef = cleanRef(mergedTextures.north || mergedTextures.front);
      const southRef = cleanRef(mergedTextures.south || mergedTextures.back);
      const eastRef = cleanRef(mergedTextures.east);
      const westRef = cleanRef(mergedTextures.west);

      const bindJavaModelRef = (face: keyof BlockFaceMapping, ref?: string) => {
        if (!ref) return;
        const res = findPngResource(ref);
        if (!res || !res.dataUrl) return;
        if (face === 'all') {
          entry.textures.all = res.dataUrl;
          if (!entry.textures.side) entry.textures.side = res.dataUrl;
          if (!entry.textures.top) entry.textures.top = res.dataUrl;
          if (!entry.textures.bottom) entry.textures.bottom = res.dataUrl;
        } else {
          entry.textures[face] = res.dataUrl;
        }
        entry.resolution = res.resolution || entry.resolution;
        associatedPngPaths.add(res.path);
        const anim = checkResourceAnimation(res);
        if (anim.isAnimated) {
          entry.isAnimated = true;
          entry.animationMeta = anim.meta;
        }
      };

      bindJavaModelRef('all', allRef);
      bindJavaModelRef('top', topRef);
      bindJavaModelRef('bottom', bottomRef);
      bindJavaModelRef('side', sideRef);
      bindJavaModelRef('north', northRef);
      bindJavaModelRef('south', southRef);
      bindJavaModelRef('east', eastRef);
      bindJavaModelRef('west', westRef);
    }

    // =========================================================================
    // FASE B: INTERPRETAÇÃO JAVA NATIVA (assets/<namespace>/textures/block/...)
    // =========================================================================
    for (const javaTex of javaParsedList) {
      if (javaTex.category === 'block') {
        const parsed = MinecraftIdentifierTranslator.parseTextureFilename(javaTex.cleanStem);
        const translation = MinecraftIdentifierTranslator.translate(parsed.blockName);
        const targetBlock = translation.canonicalBlock || getBlock(translation.targetIdentifier) || getBlock(translation.targetId);

        if (targetBlock) {
          const key = targetBlock.identifier;
          if (!blockMap.has(key)) {
            blockMap.set(key, {
              sourceNamespace: javaTex.namespace,
              sourceId: translation.sourceId,
              targetId: targetBlock.name,
              targetIdentifier: targetBlock.identifier,
              textures: {},
              resolution: javaTex.resource.resolution || { width: 64, height: 64 },
              isAnimated: javaTex.isAnimated,
              animationMeta: javaTex.animationMeta ? {
                frameTime: javaTex.animationMeta.frameTime,
                frames: Array.isArray(javaTex.animationMeta.frames)
                  ? javaTex.animationMeta.frames.map(f => typeof f === 'number' ? f : f.index)
                  : undefined,
                loop: javaTex.animationMeta.loop,
                frameCount: javaTex.animationMeta.frameCount,
                interpolate: javaTex.animationMeta.interpolate,
              } : undefined,
              bedrockReferences: {},
              variants: [],
              isFlora: isFloraName(translation.sourceId) || isFloraName(targetBlock.name),
              sourceEdition: 'java',
              resolutionSource: 'RESOURCE_LOCATION',
              resourceLocation: javaTex.resourceLocation,
            });
          }

          const entry = blockMap.get(key)!;
          if (entry.sourceEdition === 'bedrock') {
            entry.sourceEdition = 'mixed';
          }

          const face = parsed.face;
          const url = javaTex.resource.dataUrl!;

          if (face === 'all') {
            if (!entry.textures.all) entry.textures.all = url;
            if (!entry.textures.side) entry.textures.side = url;
            if (!entry.textures.top) entry.textures.top = url;
            if (!entry.textures.bottom) entry.textures.bottom = url;
          } else {
            if (!entry.textures[face]) entry.textures[face] = url;
          }

          entry.resolution = javaTex.resource.resolution || entry.resolution;
          entry.resourceLocation = javaTex.resourceLocation;
          associatedPngPaths.add(javaTex.resource.path);

          if (javaTex.isAnimated && javaTex.animationMeta) {
            entry.isAnimated = true;
            entry.animationMeta = {
              frameTime: javaTex.animationMeta.frameTime,
              frames: Array.isArray(javaTex.animationMeta.frames)
                ? javaTex.animationMeta.frames.map(f => typeof f === 'number' ? f : f.index)
                : undefined,
              loop: javaTex.animationMeta.loop,
              frameCount: javaTex.animationMeta.frameCount,
              interpolate: javaTex.animationMeta.interpolate,
            };
          }
        }
      }
    }

    // =========================================================================
    // FASE C: CONVENÇÕES DE PASTAS & FALLBACK DETERMINÍSTICO PARA BLOCOS
    // =========================================================================
    for (const res of allPngs) {
      if (associatedPngPaths.has(res.path)) continue;

      const norm = res.path.toLowerCase().replace(/\\/g, '/');
      const isBlockPath = norm.includes('/blocks/') || norm.includes('/block/') || norm.startsWith('textures/blocks/');

      if (isBlockPath) {
        const parsed = MinecraftIdentifierTranslator.parseTextureFilename(res.filename);
        const translation = MinecraftIdentifierTranslator.translate(parsed.blockName);
        const targetBlock = translation.canonicalBlock || getBlock(translation.targetIdentifier) || getBlock(translation.targetId);

        if (targetBlock) {
          const key = targetBlock.identifier;
          if (!blockMap.has(key)) {
            blockMap.set(key, {
              sourceNamespace: 'minecraft',
              sourceId: translation.sourceId,
              targetId: targetBlock.name,
              targetIdentifier: targetBlock.identifier,
              textures: {},
              resolution: res.resolution || { width: 64, height: 64 },
              isAnimated: false,
              bedrockReferences: {},
              variants: [],
              isFlora: isFloraName(translation.sourceId) || isFloraName(targetBlock.name),
              sourceEdition: norm.startsWith('assets/') ? 'java' : 'bedrock',
              resolutionSource: 'KNOWN_CONVENTION',
            });
          }

          const entry = blockMap.get(key)!;
          const face = parsed.face;

          if (face === 'all') {
            if (!entry.textures.all) entry.textures.all = res.dataUrl;
            if (!entry.textures.side) entry.textures.side = res.dataUrl;
            if (!entry.textures.top) entry.textures.top = res.dataUrl;
            if (!entry.textures.bottom) entry.textures.bottom = res.dataUrl;
          } else {
            if (!entry.textures[face]) entry.textures[face] = res.dataUrl;
          }

          entry.resolution = res.resolution || entry.resolution;
          entry.bedrockReferences[face] = res.path;
          associatedPngPaths.add(res.path);

          const anim = checkResourceAnimation(res);
          if (anim.isAnimated) {
            entry.isAnimated = true;
            entry.animationMeta = anim.meta;
          }
        }
      }
    }

    // =========================================================================
    // FASE D: COMPOSIÇÃO DAS TRADUÇÕES DE BLOCOS
    // =========================================================================
    // Propagação inteligente entre blocos Minecraft interdependentes (ex: grass_block bottom = dirt, snow = snow_block)
    const dirtEntry = blockMap.get('sc:dirt');
    const grassEntry = blockMap.get('sc:grass');
    if (grassEntry && dirtEntry) {
      const dirtTex = dirtEntry.textures.all || dirtEntry.textures.side || dirtEntry.textures.top;
      if (dirtTex && !grassEntry.textures.bottom) {
        grassEntry.textures.bottom = dirtTex;
      }
    }
    const snowBlockEntry = blockMap.get('sc:snow_block');
    if (snowBlockEntry && !blockMap.has('sc:snow')) {
      const snowLayerBlock = getBlock('sc:snow');
      if (snowLayerBlock) {
        blockMap.set('sc:snow', {
          ...snowBlockEntry,
          sourceId: 'snow_layer',
          targetId: snowLayerBlock.name,
          targetIdentifier: snowLayerBlock.identifier,
          textures: { ...snowBlockEntry.textures },
        });
      }
    }
    const shortGrassEntry = blockMap.get('sc:short_grass');
    const tallGrassEntry = blockMap.get('sc:tall_grass');
    if (shortGrassEntry && !tallGrassEntry) {
      const tallBlock = getBlock('sc:tall_grass');
      if (tallBlock) {
        blockMap.set('sc:tall_grass', {
          ...shortGrassEntry,
          sourceId: 'tall_grass',
          targetId: tallBlock.name,
          targetIdentifier: tallBlock.identifier,
          textures: { ...shortGrassEntry.textures },
        });
      }
    } else if (tallGrassEntry && !shortGrassEntry) {
      const shortBlock = getBlock('sc:short_grass');
      if (shortBlock) {
        blockMap.set('sc:short_grass', {
          ...tallGrassEntry,
          sourceId: 'short_grass',
          targetId: shortBlock.name,
          targetIdentifier: shortBlock.identifier,
          textures: { ...tallGrassEntry.textures },
        });
      }
    }

    const translations: BlockTranslationResult[] = [];

    for (const [canonicalId, item] of blockMap.entries()) {
      const blockDef = getBlock(canonicalId);
      const textures = { ...item.textures };

      // Preservação de fallbacks com hierarquia estrita: não sobrescrever se já existir
      const fallback = textures.all || textures.side || textures.north || textures.top || textures.bottom;
      if (!textures.top && fallback) textures.top = fallback;
      if (!textures.bottom && fallback) textures.bottom = fallback;
      if (!textures.side && fallback) textures.side = fallback;
      if (!textures.north && textures.side) textures.north = textures.side;
      if (!textures.south && textures.side) textures.south = textures.side;
      if (!textures.east && textures.side) textures.east = textures.side;
      if (!textures.west && textures.side) textures.west = textures.side;

      const isFlora = item.isFlora || (blockDef && (blockDef.isFlora || blockDef.renderType === 'PROCEDURAL_FLORA' || blockDef.category === 'Foliage'));
      const vegetationTarget = isFlora ? `vegetation:sc:${item.targetId}` : undefined;

      translations.push({
        sourceNamespace: item.sourceNamespace as any,
        sourceId: item.sourceId,
        sourceIdentifier: `${item.sourceNamespace}:${item.sourceId}`,
        targetNamespace: 'sc',
        targetId: item.targetId,
        targetIdentifier: item.targetIdentifier,
        blockDef,
        textures,
        resolved: !!(textures.side || textures.top || textures.all || textures.north),
        sourcePack: sourcePackName,
        sourceEdition: item.sourceEdition,
        resolutionSource: item.resolutionSource,
        resourceLocation: item.resourceLocation,
        resolution: item.resolution,
        isAnimated: item.isAnimated,
        animationMeta: item.animationMeta,
        bedrockTextureReferences: item.bedrockReferences,
        variants: item.variants.length > 0 ? item.variants : undefined,
        sound: item.sound,
        isFlora,
        vegetationTarget,
      });
    }

    // =========================================================================
    // FASE E: CONSTRUÇÃO DOS UNIVERSAL TEXTURE ASSETS (100% PRESERVADOS)
    // =========================================================================
    const universalTextureAssets: UniversalTextureAsset[] = [];
    const timestamp = Date.now();

    for (const res of allPngs) {
      const normPath = res.path.toLowerCase().replace(/\\/g, '/');
      const isJavaPath = normPath.startsWith('assets/');
      const javaInfo = javaByNormPath.get(normPath);

      const edition: SourceEdition = isJavaPath ? 'java' : (analysis.format === 'java_zip' ? 'java' : 'bedrock');
      const namespace = javaInfo?.namespace || 'minecraft';
      const category: ResourceCategory = res.category || (javaInfo?.category as ResourceCategory) || 'other';

      const w = res.resolution?.width || 64;
      const h = res.resolution?.height || 64;
      const anim = checkResourceAnimation(res);

      const isAssociated = associatedPngPaths.has(res.path);
      const status: TextureAssetStatus = isAssociated ? 'RESOLVED' : 'UNRESOLVED';
      const resSource: ResolutionSource = isAssociated 
        ? (isJavaPath ? 'RESOURCE_LOCATION' : 'EXPLICIT_REFERENCE') 
        : 'UNRESOLVED';

      const stem = res.filename.replace(/\.png$/i, '');
      const resourceLocation = javaInfo?.resourceLocation || `${namespace}:${category}/${stem}`;
      const target = isAssociated ? `block:sc:${stem}` : `unresolved:${sourcePackName}:${res.path}`;

      const assetHash = res.hash || Math.abs(res.path.split('').reduce((a, b) => ((a << 5) - a) + b.charCodeAt(0), 0)).toString(16);

      const universalAsset: UniversalTextureAsset = {
        id: `uta_${sourcePackName.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${stem}_${timestamp}`,
        uuid: `uuid_${assetHash}`,
        name: stem,
        edition,
        namespace,
        category,
        resourceLocation,
        originalPath: res.path,
        originalFilename: res.filename,
        format: 'png',
        width: w,
        height: h,
        resolution: `${w}x${h}`,
        channels: 4,
        hasAlpha: true,
        alphaMode: category === 'block' ? 'MASK' : 'BLEND',
        isAnimated: anim.isAnimated,
        animationMeta: anim.meta ? {
          frameTime: anim.meta.frameTime,
          frames: anim.meta.frames,
          loop: anim.meta.loop,
          frameCount: anim.meta.frameCount,
          interpolate: anim.meta.interpolate,
          width: anim.meta.width,
          height: anim.meta.height,
        } : undefined,
        mcmeta: javaInfo?.mcmeta as any,
        sourcePack: sourcePackName,
        priority: 1,
        hash: assetHash,
        dataUrl: res.dataUrl,
        status,
        resolutionSource: resSource,
        target,
        face: MinecraftIdentifierTranslator.parseTextureFilename(res.filename).face,
        importedAt: timestamp,
      };

      universalTextureAssets.push(universalAsset);
    }

    // =========================================================================
    // FASE F: PRESERVAÇÃO DE 100% DOS RECURSOS NÃO ASSOCIADOS
    // (Nenhum arquivo é descartado silenciosamente)
    // =========================================================================
    const unresolvedList: UnresolvedResource[] = [];
    const universalAssets: BedrockUniversalAssetRecord[] = [];

    for (const res of allPngs) {
      if (!associatedPngPaths.has(res.path)) {
        const baseName = res.filename.replace(/\.png$/i, '');
        const hash = res.hash || Math.abs(res.path.split('').reduce((a, b) => ((a << 5) - a) + b.charCodeAt(0), 0)).toString(16);
        
        let reason = 'Asset importado, associação a bloco ainda não resolvida';
        if (res.category === 'item') {
          reason = 'Textura de Item importada (Java/Bedrock item taxonomy)';
        } else if (res.category === 'entity') {
          reason = 'Textura de Entidade importada (Skin / Mob taxonomy)';
        } else if (res.category === 'particle') {
          reason = 'Textura de Partícula importada';
        } else if (res.category === 'ui') {
          reason = 'Asset de Interface importado';
        } else if (res.category === 'environment') {
          reason = 'Textura de Ambiente / Céu / Colormap importada';
        } else if (res.category === 'font') {
          reason = 'Asset de Fonte / Glifos importado';
        }

        unresolvedList.push({
          path: res.path,
          filename: res.filename,
          hash,
          format: 'png',
          origin: sourcePackName,
          possibleReferences: [baseName, `minecraft:${baseName}`],
          reason,
          relatedIdentifier: `minecraft:${baseName}`,
          resolution: res.resolution ? `${res.resolution.width}x${res.resolution.height}` : undefined,
          dataUrl: res.dataUrl,
          category: res.category,
        });

        universalAssets.push({
          id: `asset_unresolved_${sourcePackName.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${baseName}_${timestamp}`,
          uuid: `uuid_${hash}`,
          sourceNamespace: 'minecraft',
          targetNamespace: 'sc',
          sourceIdentifier: `minecraft:${baseName}`,
          canonicalTarget: `unresolved:${sourcePackName}:${res.path}`,
          category: res.category,
          supportLevel: 'UNRESOLVED',
          format: 'png',
          originalPath: res.path,
          hash,
          size: res.size,
          resolution: res.resolution,
          metadata: {
            reason,
            unresolved: true,
            sourcePack: sourcePackName,
          },
          dataUrl: res.dataUrl,
        });
      }
    }

    return {
      translations,
      unresolvedList,
      allDetectedPngs: allPngs,
      associatedPngPaths,
      universalAssets,
      universalTextureAssets,
    };
  }
}
