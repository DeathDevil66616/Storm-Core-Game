/**
 * STORM CORE ENGINE — TEXTURE PACK CUSTOM MODEL REGISTRY
 * 
 * Permite que pacotes de textura alterem não apenas os aspectos visuais e texturas,
 * mas também o modelo 3D de qualquer bloco (folhas, plantas, flores, coberturas de solo, blocos sólidos).
 * 
 * Suporta:
 * 1. Modelos JSON Java de bloco (assets/minecraft/models/block/*.json com "elements": [{from, to, faces}])
 * 2. Geometrias Bedrock (models/blocks/*.geo.json, "minecraft:geometry" com bones e cubes)
 * 3. Modelos Blockbench / Storm Core (definições estruturadas de caixas 3D)
 */

import { BLOCK_DEFS, getBlockId, getBlock } from '../BlockRegistry';
import { RenderableRegistry } from '../renderables/RenderableRegistry';
import { MinecraftIdentifierTranslator } from './MinecraftIdentifierTranslator';

export interface CustomWorkerBox {
  rx0: number;
  rx1: number;
  ry0: number;
  ry1: number;
  rz0: number;
  rz1: number;
  tileId: number;
  rMult: number;
  gMult: number;
  bMult: number;
  omitBottom?: boolean;
}

export interface ParsedBlockModel {
  blockIdentifier: string;
  blockId: number;
  modelName: string;
  boxes: CustomWorkerBox[];
}

export interface Pack3DModelPreset {
  id: string;
  name: string;
  description: string;
  createBoxes: (blockId: number) => CustomWorkerBox[];
}

export const PACK_3D_MODEL_PRESETS: Pack3DModelPreset[] = [
  {
    id: 'flower_3d',
    name: 'Flor 3D com Caule e Pétalas',
    description: 'Caule verde subindo da base com folhas laterais, pétalas 3D e miolo elevado.',
    createBoxes: (blockId: number) => {
      const def = BLOCK_DEFS[blockId];
      const tile = def ? def.tileSide : 193;
      return [
        // Caule principal (de baixo y=0 até y=0.72)
        { rx0: 0.45, rx1: 0.55, ry0: 0.0, ry1: 0.72, rz0: 0.45, rz1: 0.55, tileId: tile, rMult: 0.35, gMult: 0.78, bMult: 0.28, omitBottom: true },
        // Folhas laterais no caule
        { rx0: 0.28, rx1: 0.45, ry0: 0.25, ry1: 0.35, rz0: 0.44, rz1: 0.56, tileId: tile, rMult: 0.42, gMult: 0.85, bMult: 0.32 },
        { rx0: 0.55, rx1: 0.72, ry0: 0.38, ry1: 0.48, rz0: 0.44, rz1: 0.56, tileId: tile, rMult: 0.42, gMult: 0.85, bMult: 0.32 },
        // Coroa de pétalas (acima do caule)
        { rx0: 0.28, rx1: 0.72, ry0: 0.68, ry1: 0.82, rz0: 0.28, rz1: 0.72, tileId: tile, rMult: 1.0, gMult: 1.0, bMult: 1.0 },
        // Miolo superior
        { rx0: 0.38, rx1: 0.62, ry0: 0.78, ry1: 0.90, rz0: 0.38, rz1: 0.62, tileId: tile, rMult: 1.15, gMult: 1.05, bMult: 0.85 },
      ];
    },
  },
  {
    id: 'bushy_leaves_3d',
    name: 'Folhagem Volumétrica 3D (Bushy)',
    description: 'Núcleo denso com tufos 3D saltados nas faces para árvores e arbustos exuberantes.',
    createBoxes: (blockId: number) => {
      const def = BLOCK_DEFS[blockId];
      const tile = def ? def.tileSide : 27;
      return [
        { rx0: 0.0, rx1: 1.0, ry0: 0.0, ry1: 1.0, rz0: 0.0, rz1: 1.0, tileId: tile, rMult: 1.0, gMult: 1.0, bMult: 1.0 },
        { rx0: 0.12, rx1: 0.88, ry0: 0.18, ry1: 0.88, rz0: -0.06, rz1: 1.06, tileId: tile, rMult: 1.06, gMult: 1.08, bMult: 1.02 },
        { rx0: -0.06, rx1: 1.06, ry0: 0.18, ry1: 0.88, rz0: 0.12, rz1: 0.88, tileId: tile, rMult: 0.94, gMult: 0.98, bMult: 0.94 },
      ];
    },
  },
  {
    id: 'slab_bottom_3d',
    name: 'Laje / Meio-Bloco 3D (Slab)',
    description: 'Meio-bloco inferior de 8 pixels de altura com colisão e hitbox exatas.',
    createBoxes: (blockId: number) => {
      const def = BLOCK_DEFS[blockId];
      const tile = def ? def.tileSide : 3;
      return [
        { rx0: 0.0, rx1: 1.0, ry0: 0.0, ry1: 0.5, rz0: 0.0, rz1: 1.0, tileId: tile, rMult: 1.0, gMult: 1.0, bMult: 1.0 },
      ];
    },
  },
  {
    id: 'stairs_3d',
    name: 'Escada 3D com Degraus',
    description: 'Bloco de escada 3D com base inferior e degrau superior.',
    createBoxes: (blockId: number) => {
      const def = BLOCK_DEFS[blockId];
      const tile = def ? def.tileSide : 3;
      return [
        { rx0: 0.0, rx1: 1.0, ry0: 0.0, ry1: 0.5, rz0: 0.0, rz1: 1.0, tileId: tile, rMult: 1.0, gMult: 1.0, bMult: 1.0 },
        { rx0: 0.0, rx1: 1.0, ry0: 0.5, ry1: 1.0, rz0: 0.5, rz1: 1.0, tileId: tile, rMult: 1.0, gMult: 1.0, bMult: 1.0 },
      ];
    },
  },
  {
    id: 'table_3d',
    name: 'Mesa / Bancada 3D com 4 Pernas',
    description: 'Tampo superior detalhado sustentado por 4 pernas 3D nos cantos.',
    createBoxes: (blockId: number) => {
      const def = BLOCK_DEFS[blockId];
      const topTile = def ? def.tileTop : 3;
      const sideTile = def ? def.tileSide : 3;
      return [
        // Tampo
        { rx0: 0.0, rx1: 1.0, ry0: 0.75, ry1: 1.0, rz0: 0.0, rz1: 1.0, tileId: topTile, rMult: 1.0, gMult: 1.0, bMult: 1.0 },
        // 4 Pernas
        { rx0: 0.0625, rx1: 0.25, ry0: 0.0, ry1: 0.75, rz0: 0.0625, rz1: 0.25, tileId: sideTile, rMult: 0.88, gMult: 0.88, bMult: 0.88, omitBottom: true },
        { rx0: 0.75, rx1: 0.9375, ry0: 0.0, ry1: 0.75, rz0: 0.0625, rz1: 0.25, tileId: sideTile, rMult: 0.88, gMult: 0.88, bMult: 0.88, omitBottom: true },
        { rx0: 0.0625, rx1: 0.25, ry0: 0.0, ry1: 0.75, rz0: 0.75, rz1: 0.9375, tileId: sideTile, rMult: 0.88, gMult: 0.88, bMult: 0.88, omitBottom: true },
        { rx0: 0.75, rx1: 0.9375, ry0: 0.0, ry1: 0.75, rz0: 0.75, rz1: 0.9375, tileId: sideTile, rMult: 0.88, gMult: 0.88, bMult: 0.88, omitBottom: true },
      ];
    },
  },
  {
    id: 'fence_post_3d',
    name: 'Cerca / Pilar 3D com Travessas',
    description: 'Poste central 3D com travessas horizontais estilo Minecraft.',
    createBoxes: (blockId: number) => {
      const def = BLOCK_DEFS[blockId];
      const tile = def ? def.tileSide : 3;
      return [
        { rx0: 0.375, rx1: 0.625, ry0: 0.0, ry1: 1.0, rz0: 0.375, rz1: 0.625, tileId: tile, rMult: 1.0, gMult: 1.0, bMult: 1.0 },
        { rx0: 0.0, rx1: 1.0, ry0: 0.75, ry1: 0.90, rz0: 0.4375, rz1: 0.5625, tileId: tile, rMult: 0.92, gMult: 0.92, bMult: 0.92 },
        { rx0: 0.0, rx1: 1.0, ry0: 0.375, ry1: 0.525, rz0: 0.4375, rz1: 0.5625, tileId: tile, rMult: 0.92, gMult: 0.92, bMult: 0.92 },
      ];
    },
  },
  {
    id: 'lantern_3d',
    name: 'Lanterna / Luminária 3D',
    description: 'Corpo de lanterna 3D com base metálica, núcleo iluminado e alça superior.',
    createBoxes: (blockId: number) => {
      const def = BLOCK_DEFS[blockId];
      const tile = def ? def.tileSide : 3;
      return [
        { rx0: 0.3125, rx1: 0.6875, ry0: 0.0, ry1: 0.4375, rz0: 0.3125, rz1: 0.6875, tileId: tile, rMult: 1.15, gMult: 1.1, bMult: 0.95 },
        { rx0: 0.375, rx1: 0.625, ry0: 0.4375, ry1: 0.5625, rz0: 0.375, rz1: 0.625, tileId: tile, rMult: 0.7, gMult: 0.7, bMult: 0.75 },
        { rx0: 0.4375, rx1: 0.5625, ry0: 0.5625, ry1: 0.6875, rz0: 0.4375, rz1: 0.5625, tileId: tile, rMult: 0.6, gMult: 0.6, bMult: 0.65 },
      ];
    },
  },
  {
    id: 'mushroom_3d',
    name: 'Cogumelo 3D Detalhado',
    description: 'Estipe central claro com chapéu abaulado 3D em duas camadas.',
    createBoxes: (blockId: number) => {
      const def = BLOCK_DEFS[blockId];
      const tile = def ? def.tileSide : 190;
      return [
        { rx0: 0.375, rx1: 0.625, ry0: 0.0, ry1: 0.45, rz0: 0.375, rz1: 0.625, tileId: tile, rMult: 0.95, gMult: 0.92, bMult: 0.85, omitBottom: true },
        { rx0: 0.1875, rx1: 0.8125, ry0: 0.45, ry1: 0.68, rz0: 0.1875, rz1: 0.8125, tileId: tile, rMult: 1.0, gMult: 1.0, bMult: 1.0 },
        { rx0: 0.28, rx1: 0.72, ry0: 0.68, ry1: 0.80, rz0: 0.28, rz1: 0.72, tileId: tile, rMult: 1.08, gMult: 1.05, bMult: 1.05 },
      ];
    },
  },
  {
    id: 'chest_3d',
    name: 'Baú / Cofre 3D com Fecho',
    description: 'Modelo 3D de baú 14×14×14 com tampa chanfrada e trinco frontal.',
    createBoxes: (blockId: number) => {
      const def = BLOCK_DEFS[blockId];
      const tile = def ? def.tileSide : 3;
      return [
        { rx0: 0.0625, rx1: 0.9375, ry0: 0.0, ry1: 0.625, rz0: 0.0625, rz1: 0.9375, tileId: tile, rMult: 0.92, gMult: 0.92, bMult: 0.92 },
        { rx0: 0.0625, rx1: 0.9375, ry0: 0.625, ry1: 0.875, rz0: 0.0625, rz1: 0.9375, tileId: tile, rMult: 1.04, gMult: 1.04, bMult: 1.04 },
        { rx0: 0.4375, rx1: 0.5625, ry0: 0.4375, ry1: 0.6875, rz0: 0.0, rz1: 0.0625, tileId: tile, rMult: 1.25, gMult: 1.15, bMult: 0.6 },
      ];
    },
  },
  {
    id: 'cube_full',
    name: 'Cubo Completo 16×16×16 (Padrão)',
    description: 'Cubo completo 1x1x1 ocupando todo o bloco.',
    createBoxes: (blockId: number) => {
      const def = BLOCK_DEFS[blockId];
      const tile = def ? def.tileSide : 3;
      return [
        { rx0: 0.0, rx1: 1.0, ry0: 0.0, ry1: 1.0, rz0: 0.0, rz1: 1.0, tileId: tile, rMult: 1.0, gMult: 1.0, bMult: 1.0 },
      ];
    },
  },
];

export class TexturePackCustomModelRegistry {
  private static activeCustomModels = new Map<number, CustomWorkerBox[]>();
  private static registeredModelIds = new Set<string>();

  /**
   * Limpa todos os modelos 3D customizados provenientes de pacotes de textura.
   */
  public static clear(): void {
    for (const modelId of this.registeredModelIds) {
      RenderableRegistry.unregisterCustomModel(modelId);
    }
    this.registeredModelIds.clear();
    this.activeCustomModels.clear();
  }

  /**
   * Registra ou atualiza diretamente um modelo 3D ativo para um bloco específico.
   */
  public static setActiveModel(blockId: number, boxes: CustomWorkerBox[], modelId?: string): void {
    this.activeCustomModels.set(blockId, boxes);
    const block = BLOCK_DEFS[blockId];
    const effectiveModelId = modelId || `custom_pack_model_${blockId}`;
    this.registeredModelIds.add(effectiveModelId);

    if (block && boxes.length > 0) {
      const customModel = RenderableRegistry.convertBoxesToCustomModel(
        effectiveModelId,
        `${block.name} (3D Pack Model)`,
        boxes
      );
      RenderableRegistry.registerCustomModel(customModel);
      RenderableRegistry.registerVegetation({
        id: block.identifier,
        blockId: block.id,
        name: block.name,
        renderType: 'CUSTOM_MODEL',
        modelId: customModel.id,
        customModel,
        enabled: true,
        collision: block.isSolidCollision ?? true,
        proceduralFallbackId: 'flower',
      });
    }
  }

  /**
   * Remove o modelo 3D ativo de um bloco específico.
   */
  public static removeActiveModel(blockId: number): void {
    this.activeCustomModels.delete(blockId);
  }

  private static defaultBotanicalModelsLoaded = false;

  /**
   * Mantido apenas para compatibilidade de inicialização; flores e plantas padrão
   * utilizam o pipeline botânico 3D de alta fidelidade (Procedural3DFlora),
   * reservando customModelsMap para modelos explícitos de packs externos ou editor 3D.
   */
  public static ensureDefaultBotanical3DModels(): void {
    this.defaultBotanicalModelsLoaded = true;
  }

  /**
   * Retorna os modelos 3D ativos indexados por ID numérico do bloco para os chunk workers.
   */
  public static getActiveWorkerModels(): Record<number, CustomWorkerBox[]> {
    this.ensureDefaultBotanical3DModels();
    const result: Record<number, CustomWorkerBox[]> = {};
    for (const [id, boxes] of this.activeCustomModels.entries()) {
      result[id] = boxes;
    }
    return result;
  }

  /**
   * Analisa um JSON de modelo 3D (Java/Blockbench elements, Bedrock geometry, ou Storm Core boxes)
   * e retorna as caixas 3D normalizadas para um bloco específico.
   */
  public static parseModelJsonForBlock(jsonContent: string, blockId: number): CustomWorkerBox[] {
    const def = BLOCK_DEFS[blockId];
    const fallbackTile = def ? def.tileSide : 3;
    const topTile = def ? def.tileTop : fallbackTile;
    const bottomTile = def ? def.tileBottom : fallbackTile;

    try {
      const parsed = JSON.parse(jsonContent.replace(/\/\/.*$/gm, ''));
      if (Array.isArray(parsed.elements)) {
        return this.parseJavaElements(parsed.elements, fallbackTile, topTile, bottomTile, parsed.textures);
      }
      if (parsed['minecraft:geometry'] || parsed.bones) {
        return this.parseBedrockGeometry(parsed, fallbackTile);
      }
      if (Array.isArray(parsed.boxes)) {
        return this.parseStormCoreBoxes(parsed.boxes, fallbackTile);
      }
    } catch {
      // Invalid JSON
    }
    return [];
  }

  /**
   * Extrai e registra todos os modelos 3D contidos nos arquivos JSON de um texture pack.
   */
  public static registerModelsFromPack(
    rawJsonFiles: Map<string, string>,
    packName: string
  ): ParsedBlockModel[] {
    const parsedModels: ParsedBlockModel[] = [];
    const seenBlocks = new Set<number>();

    // 1. Mapear blockstates/*.json (Java) e blocks.json (Bedrock) -> nomes de modelos referenciados
    const modelNameToBlockIds = new Map<string, number[]>();
    const parsedJsonCache = new Map<string, any>();
    const javaModelByStem = new Map<string, any>();

    for (const [path, content] of rawJsonFiles.entries()) {
      const lower = path.toLowerCase().replace(/\\/g, '/');
      if (!lower.endsWith('.json')) continue;

      try {
        const parsed = JSON.parse(content.replace(/\/\/.*$/gm, ''));
        parsedJsonCache.set(path, parsed);

        if (lower.includes('/models/block/') || lower.startsWith('models/block/')) {
          const stem = lower.split('/').pop()?.replace(/\.json$/i, '') || '';
          if (stem) javaModelByStem.set(stem, parsed);
        }

        // Java blockstates/*.json
        if (lower.includes('/blockstates/') || lower.startsWith('blockstates/')) {
          const stateFileName = path.split('/').pop()?.replace(/\.json$/i, '') || '';
          const translation = MinecraftIdentifierTranslator.translate(stateFileName);
          const block = translation.canonicalBlock || getBlock(translation.targetIdentifier) || getBlock(translation.targetId);
          if (block) {
            const matches = content.matchAll(/"model"\s*:\s*"([^"]+)"/g);
            for (const m of matches) {
              const modelRef = m[1].split('/').pop()?.replace(/\.json$/i, '').toLowerCase() || '';
              if (modelRef) {
                const list = modelNameToBlockIds.get(modelRef) || [];
                if (!list.includes(block.id)) list.push(block.id);
                modelNameToBlockIds.set(modelRef, list);
              }
            }
          }
        }

        // Bedrock blocks.json ("geometry": "geometry.xyz")
        if (lower.endsWith('blocks.json')) {
          for (const [blockKey, blockVal] of Object.entries(parsed)) {
            if (blockKey === 'format_version' || !blockVal || typeof blockVal !== 'object') continue;
            const geoRef = (blockVal as any).geometry;
            if (typeof geoRef === 'string') {
              const cleanGeo = geoRef.replace(/^geometry\./i, '').toLowerCase().trim();
              const translation = MinecraftIdentifierTranslator.translate(blockKey);
              const block = translation.canonicalBlock || getBlock(translation.targetIdentifier) || getBlock(translation.targetId);
              if (block && cleanGeo) {
                const list = modelNameToBlockIds.get(cleanGeo) || [];
                if (!list.includes(block.id)) list.push(block.id);
                modelNameToBlockIds.set(cleanGeo, list);
              }
            }
          }
        }
      } catch {}
    }

    // Helper para resolver "elements" e "textures" herdados de "parent" em modelos Java
    const resolveJavaModelWithParents = (modelObj: any, depth = 0): { elements?: any[]; textures?: Record<string, string> } => {
      if (!modelObj || typeof modelObj !== 'object' || depth > 6) return {};
      let parentData: { elements?: any[]; textures?: Record<string, string> } = {};
      if (typeof modelObj.parent === 'string') {
        const parentStem = modelObj.parent.split('/').pop()?.replace(/\.json$/i, '').toLowerCase() || '';
        const parentObj = javaModelByStem.get(parentStem);
        if (parentObj && parentObj !== modelObj) {
          parentData = resolveJavaModelWithParents(parentObj, depth + 1);
        }
      }
      return {
        elements: Array.isArray(modelObj.elements) ? modelObj.elements : parentData.elements,
        textures: { ...(parentData.textures || {}), ...(modelObj.textures || {}) },
      };
    };

    // 2. Processar todos os arquivos JSON que contenham geometria 3D (Java, Bedrock, Blockbench, Storm Core)
    for (const [path, parsed] of parsedJsonCache.entries()) {
      const lower = path.toLowerCase().replace(/\\/g, '/');
      if (
        lower.endsWith('manifest.json') ||
        lower.endsWith('pack.mcmeta') ||
        lower.endsWith('terrain_texture.json') ||
        lower.endsWith('blocks.json') ||
        lower.endsWith('flipbook_textures.json') ||
        lower.endsWith('sound_definitions.json') ||
        lower.endsWith('biomes_client.json') ||
        lower.includes('/blockstates/') ||
        lower.includes('/models/item/')
      ) {
        continue;
      }

      try {
        const resolvedJava = resolveJavaModelWithParents(parsed);
        const hasJavaElements = Array.isArray(resolvedJava.elements) && resolvedJava.elements.length > 0;
        const hasBedrockGeo = !!(parsed['minecraft:geometry'] || parsed.bones);
        const hasStormBoxes = Array.isArray(parsed.boxes) && parsed.boxes.length > 0;

        if (!hasJavaElements && !hasBedrockGeo && !hasStormBoxes) continue;

        const fileName = path.split('/').pop()?.replace(/\.(geo\.json|json)$/i, '') || '';
        const cleanFileName = fileName.replace(/^geometry\./i, '').toLowerCase();

        // Coletar candidatos de nomes de geometria (incluindo description.identifier do Bedrock 1.12+)
        const candidateNames = new Set<string>([cleanFileName]);
        if (Array.isArray(parsed['minecraft:geometry'])) {
          for (const geoItem of parsed['minecraft:geometry']) {
            const descId = geoItem?.description?.identifier;
            if (typeof descId === 'string') {
              candidateNames.add(descId.replace(/^geometry\./i, '').toLowerCase().trim());
            }
          }
        }

        // Resolver para quais blocos este modelo se aplica
        const targetBlockIds: number[] = [];
        for (const cand of candidateNames) {
          const mappedIds = modelNameToBlockIds.get(cand);
          if (mappedIds && mappedIds.length > 0) {
            for (const id of mappedIds) {
              if (!targetBlockIds.includes(id)) targetBlockIds.push(id);
            }
          } else {
            const translation = MinecraftIdentifierTranslator.translate(cand);
            const block =
              translation.canonicalBlock ||
              getBlock(translation.targetIdentifier) ||
              getBlock(translation.targetId) ||
              (parsed.blockId ? BLOCK_DEFS[Number(parsed.blockId)] : undefined) ||
              (parsed.identifier ? getBlock(String(parsed.identifier)) : undefined);
            if (block && !targetBlockIds.includes(block.id)) {
              targetBlockIds.push(block.id);
            }
          }
        }

        for (const targetBlockId of targetBlockIds) {
          if (seenBlocks.has(targetBlockId)) continue;
          const block = BLOCK_DEFS[targetBlockId];
          if (!block) continue;

          let boxes: CustomWorkerBox[] = [];
          if (hasJavaElements && resolvedJava.elements) {
            boxes = this.parseJavaElements(
              resolvedJava.elements,
              block.tileSide,
              block.tileTop,
              block.tileBottom,
              resolvedJava.textures
            );
          } else if (hasBedrockGeo) {
            boxes = this.parseBedrockGeometry(parsed, block.tileSide);
          } else if (hasStormBoxes) {
            boxes = this.parseStormCoreBoxes(parsed.boxes, block.tileSide);
          }

          // Evitar substituir blocos cúbicos normais por um único cubo padrão 0..16 sem diferença geométrica
          const isSingleFullCube =
            boxes.length === 1 &&
            Math.abs(boxes[0].rx0 - 0) < 0.001 &&
            Math.abs(boxes[0].ry0 - 0) < 0.001 &&
            Math.abs(boxes[0].rz0 - 0) < 0.001 &&
            Math.abs(boxes[0].rx1 - 1) < 0.001 &&
            Math.abs(boxes[0].ry1 - 1) < 0.001 &&
            Math.abs(boxes[0].rz1 - 1) < 0.001 &&
            !block.isFlora;

          if (boxes.length > 0 && !isSingleFullCube) {
            seenBlocks.add(block.id);
            const modelId = `pack_${packName}_${block.id}`;
            this.setActiveModel(block.id, boxes, modelId);

            parsedModels.push({
              blockIdentifier: block.identifier,
              blockId: block.id,
              modelName: fileName,
              boxes,
            });
          }
        }
      } catch {
        // Ignorar arquivos JSON que não sejam modelos válidos
      }
    }

    return parsedModels;
  }

  /**
   * Converte elementos de modelos Java / Blockbench (coordenadas [0..16]) para caixas normalizadas.
   */
  private static parseJavaElements(
    elements: any[],
    fallbackTileId: number,
    topTileId: number = fallbackTileId,
    bottomTileId: number = fallbackTileId,
    texturesMap?: Record<string, string>
  ): CustomWorkerBox[] {
    const boxes: CustomWorkerBox[] = [];
    for (const el of elements) {
      if (!Array.isArray(el.from) || !Array.isArray(el.to)) continue;
      const rx0 = Math.max(-0.5, Math.min(1.5, el.from[0] / 16));
      const ry0 = Math.max(-0.5, Math.min(1.5, el.from[1] / 16));
      const rz0 = Math.max(-0.5, Math.min(1.5, el.from[2] / 16));
      const rx1 = Math.max(-0.5, Math.min(1.5, el.to[0] / 16));
      const ry1 = Math.max(-0.5, Math.min(1.5, el.to[1] / 16));
      const rz1 = Math.max(-0.5, Math.min(1.5, el.to[2] / 16));

      let tileId = typeof el.tileId === 'number' ? el.tileId : fallbackTileId;
      if (el.tileId === undefined && el.faces && typeof el.faces === 'object') {
        const resolveTexRef = (raw?: string): string => {
          if (!raw) return '';
          let cur = String(raw).trim();
          if (cur.startsWith('#') && texturesMap) {
            const key = cur.slice(1);
            if (texturesMap[key]) cur = String(texturesMap[key]);
          }
          return cur.toLowerCase();
        };
        const upTex = resolveTexRef(el.faces.up?.texture);
        const sideTex = resolveTexRef(
          el.faces.north?.texture || el.faces.south?.texture || el.faces.east?.texture || el.faces.west?.texture
        );
        const anyTex = sideTex || upTex || resolveTexRef(el.faces.down?.texture);

        if (anyTex) {
          const parsedTex = MinecraftIdentifierTranslator.parseTextureFilename(anyTex);
          const trans = MinecraftIdentifierTranslator.translate(parsedTex.blockName);
          const refBlock = trans.canonicalBlock || getBlock(trans.targetIdentifier) || getBlock(trans.targetId);
          if (refBlock) {
            if (parsedTex.face === 'top') tileId = refBlock.tileTop;
            else if (parsedTex.face === 'bottom') tileId = refBlock.tileBottom;
            else tileId = refBlock.tileSide;
          } else if (!sideTex && upTex.includes('top')) {
            tileId = topTileId;
          } else if (anyTex.includes('bottom') || anyTex.includes('down')) {
            tileId = bottomTileId;
          }
        }
      }

      boxes.push({
        rx0: Math.min(rx0, rx1),
        rx1: Math.max(rx0, rx1),
        ry0: Math.min(ry0, ry1),
        ry1: Math.max(ry0, ry1),
        rz0: Math.min(rz0, rz1),
        rz1: Math.max(rz0, rz1),
        tileId,
        rMult: typeof el.rMult === 'number' ? el.rMult : 1.0,
        gMult: typeof el.gMult === 'number' ? el.gMult : 1.0,
        bMult: typeof el.bMult === 'number' ? el.bMult : 1.0,
        omitBottom: el.faces && !el.faces.down,
      });
    }
    return boxes;
  }

  /**
   * Converte geometria Bedrock (cubes com origin e size) para caixas normalizadas.
   */
  private static parseBedrockGeometry(geoJson: any, fallbackTileId: number): CustomWorkerBox[] {
    const boxes: CustomWorkerBox[] = [];
    const geometries = geoJson['minecraft:geometry'] || (Array.isArray(geoJson.bones) ? [geoJson] : []);
    if (!Array.isArray(geometries)) return boxes;

    for (const geo of geometries) {
      const bones = geo.bones;
      if (!Array.isArray(bones)) continue;
      for (const bone of bones) {
        if (!Array.isArray(bone.cubes)) continue;
        for (const cube of bone.cubes) {
          if (!Array.isArray(cube.origin) || !Array.isArray(cube.size)) continue;
          const ox = cube.origin[0];
          const oy = cube.origin[1];
          const oz = cube.origin[2];
          const sx = cube.size[0];
          const sy = cube.size[1];
          const sz = cube.size[2];

          const rx0 = Math.max(-0.25, Math.min(1.25, (ox + 8) / 16));
          const ry0 = Math.max(-0.25, Math.min(1.25, oy / 16));
          const rz0 = Math.max(-0.25, Math.min(1.25, (oz + 8) / 16));
          const rx1 = Math.max(-0.25, Math.min(1.25, (ox + 8 + sx) / 16));
          const ry1 = Math.max(-0.25, Math.min(1.25, (oy + sy) / 16));
          const rz1 = Math.max(-0.25, Math.min(1.25, (oz + 8 + sz) / 16));

          boxes.push({
            rx0: Math.min(rx0, rx1),
            rx1: Math.max(rx0, rx1),
            ry0: Math.min(ry0, ry1),
            ry1: Math.max(ry0, ry1),
            rz0: Math.min(rz0, rz1),
            rz1: Math.max(rz0, rz1),
            tileId: fallbackTileId,
            rMult: 1.0,
            gMult: 1.0,
            bMult: 1.0,
          });
        }
      }
    }
    return boxes;
  }

  /**
   * Converte caixas no formato Storm Core Creator (from/to [0..16] ou rx0..rz1 [0..1]).
   */
  private static parseStormCoreBoxes(rawBoxes: any[], fallbackTileId: number): CustomWorkerBox[] {
    const boxes: CustomWorkerBox[] = [];
    for (const b of rawBoxes) {
      if (typeof b.rx0 === 'number' && typeof b.rx1 === 'number') {
        boxes.push({
          rx0: b.rx0,
          rx1: b.rx1,
          ry0: b.ry0,
          ry1: b.ry1,
          rz0: b.rz0,
          rz1: b.rz1,
          tileId: typeof b.tileId === 'number' ? b.tileId : fallbackTileId,
          rMult: b.rMult ?? 1.0,
          gMult: b.gMult ?? 1.0,
          bMult: b.bMult ?? 1.0,
          omitBottom: !!b.omitBottom,
        });
      } else if (Array.isArray(b.from) && Array.isArray(b.to)) {
        boxes.push({
          rx0: Math.min(b.from[0], b.to[0]) / 16,
          rx1: Math.max(b.from[0], b.to[0]) / 16,
          ry0: Math.min(b.from[1], b.to[1]) / 16,
          ry1: Math.max(b.from[1], b.to[1]) / 16,
          rz0: Math.min(b.from[2], b.to[2]) / 16,
          rz1: Math.max(b.from[2], b.to[2]) / 16,
          tileId: typeof b.tileId === 'number' ? b.tileId : fallbackTileId,
          rMult: b.rMult ?? 1.0,
          gMult: b.gMult ?? 1.0,
          bMult: b.bMult ?? 1.0,
          omitBottom: !!b.omitBottom,
        });
      }
    }
    return boxes;
  }
}
