/**
 * STORM CORE ENGINE — RENDERABLE & VEGETATION REGISTRY
 * 
 * Centraliza e gerencia a relação entre:
 * BlockRegistry <-> VegetationDefinition <-> CustomModel <-> RenderType
 * 
 * Regra de Fallback Obrigatória (Seção 8):
 * CUSTOM ASSET -> (se não existir) PROCEDURAL VEGETATION -> (se não existir) CURRENT RENDERING PATH (VOXEL)
 */

import { getBlock, BLOCK_DEFS, BlockDef } from '../BlockRegistry';
import type {
  RenderType,
  VegetationDefinition,
  CustomModelDefinition,
  CustomModelPart,
  RenderableResolutionResult,
  VegetationVariant,
  ProceduralFloraRenderable,
} from './types';

export class RenderableRegistry {
  private static vegetationDefsByIdentifier = new Map<string, VegetationDefinition>();
  private static vegetationDefsByBlockId = new Map<number, VegetationDefinition>();
  private static customModels = new Map<string, CustomModelDefinition>();
  private static initialized = false;

  /**
   * Inicializa as definições padrão de vegetação existentes do jogo.
   * Conecta cada bloco botânico existente a uma VegetationDefinition formal.
   */
  public static ensureInitialized(): void {
    if (this.initialized) return;
    this.initialized = true;

    // Registrar elementos botânicos existentes com seus caminhos procedurais
    this.registerStandardVegetation();
  }

  /**
   * Registra formalmente uma definição de vegetação.
   */
  public static registerVegetation(def: VegetationDefinition): void {
    this.vegetationDefsByIdentifier.set(def.id.toLowerCase(), def);
    if (def.blockId !== undefined) {
      this.vegetationDefsByBlockId.set(def.blockId, def);
    }
  }

  /**
   * Obtém uma definição de vegetação por ID numérico ou identificador string.
   */
  public static getVegetation(idOrIdentifier: number | string): VegetationDefinition | undefined {
    this.ensureInitialized();
    if (typeof idOrIdentifier === 'number') {
      return this.vegetationDefsByBlockId.get(idOrIdentifier);
    }
    const cleanId = idOrIdentifier.toLowerCase().trim();
    return this.vegetationDefsByIdentifier.get(cleanId) || 
      (cleanId.startsWith('sc:') ? undefined : this.vegetationDefsByIdentifier.get(`sc:${cleanId}`));
  }

  /**
   * Retorna todas as definições de vegetação registradas.
   */
  public static getAllVegetation(): VegetationDefinition[] {
    this.ensureInitialized();
    return Array.from(this.vegetationDefsByIdentifier.values());
  }

  /**
   * Registra um CustomModel no repositório de modelos da engine.
   */
  public static registerCustomModel(model: CustomModelDefinition): void {
    this.customModels.set(model.id, model);
  }

  /**
   * Obtém um CustomModel registrado pelo seu ID.
   */
  public static getCustomModel(id: string): CustomModelDefinition | undefined {
    return this.customModels.get(id);
  }

  /**
   * Remove um CustomModel registrado.
   */
  public static unregisterCustomModel(id: string): boolean {
    return this.customModels.delete(id);
  }

  /**
   * Resolve a renderização de qualquer bloco ou vegetação seguindo
   * rigorosamente a hierarquia de fallback (Seção 8):
   * 
   * 1. CUSTOM ASSET (se existir modelo customizado associado e válido)
   * 2. PROCEDURAL VEGETATION (se for elemento de flora/botânica)
   * 3. CURRENT RENDERING PATH (VOXEL com Greedy Meshing)
   */
  public static resolveRenderable(idOrIdentifier: number | string): RenderableResolutionResult {
    this.ensureInitialized();

    const vegDef = this.getVegetation(idOrIdentifier);

    // 1. Verificar se possui definição de vegetação configurada
    if (vegDef && vegDef.enabled) {
      // 1.1 Se solicitar CUSTOM_MODEL, tenta resolver o modelo
      if (vegDef.renderType === 'CUSTOM_MODEL') {
        const model = vegDef.customModel || (vegDef.modelId ? this.getCustomModel(vegDef.modelId) : undefined);
        if (model && model.parts && model.parts.length > 0) {
          return {
            renderType: 'CUSTOM_MODEL',
            vegetationDef: vegDef,
            customModel: model,
            material: vegDef.material,
            isFallback: false,
          };
        }

        // Se o custom model não foi encontrado, fallback obrigatório para PROCEDURAL_FLORA
        return {
          renderType: 'PROCEDURAL_FLORA',
          vegetationDef: vegDef,
          proceduralType: typeof vegDef.proceduralFallbackId === 'string' ? vegDef.proceduralFallbackId : 'grass',
          material: vegDef.material,
          isFallback: true,
        };
      }

      // 1.2 Se for PROCEDURAL_FLORA
      if (vegDef.renderType === 'PROCEDURAL_FLORA') {
        return {
          renderType: 'PROCEDURAL_FLORA',
          vegetationDef: vegDef,
          proceduralType: typeof vegDef.proceduralFallbackId === 'string' ? vegDef.proceduralFallbackId : 'grass',
          material: vegDef.material,
          isFallback: false,
        };
      }

      // 1.3 Se for VOXEL
      return {
        renderType: 'VOXEL',
        vegetationDef: vegDef,
        material: vegDef.material,
        isFallback: false,
      };
    }

    // 2. Se não estiver no registro de vegetação, verificar se é bloco procedural conhecido por ID
    const blockId = typeof idOrIdentifier === 'number' ? idOrIdentifier : undefined;
    if (blockId !== undefined) {
      const procType = this.detectProceduralTypeByBlockId(blockId);
      if (procType) {
        return {
          renderType: 'PROCEDURAL_FLORA',
          proceduralType: procType,
          isFallback: false,
        };
      }
    }

    // 3. Fallback final: Bloco Voxel padrão (Greedy Meshing)
    return {
      renderType: 'VOXEL',
      isFallback: false,
    };
  }

  /**
   * Seleciona deterministicamente uma variante visual baseada nas coordenadas e seed do mundo (Seção 10).
   * Sem aleatoriedade não-determinística.
   */
  public static selectDeterministicVariant(
    variants: VegetationVariant[] | undefined,
    x: number,
    y: number,
    z: number,
    seed: number = 0
  ): VegetationVariant | undefined {
    if (!variants || variants.length === 0) return undefined;
    if (variants.length === 1) return variants[0];

    // Hash inteiro determinístico
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 982451653) ^ Math.imul(z, 668265263) ^ Math.imul(seed, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const hashNorm = ((h ^ (h >>> 16)) >>> 0) / 4294967296;

    // Seleção ponderada por peso
    const totalWeight = variants.reduce((sum, v) => sum + (v.weight ?? 1.0), 0);
    let cumulative = 0;
    const target = hashNorm * totalWeight;

    for (const variant of variants) {
      cumulative += (variant.weight ?? 1.0);
      if (target <= cumulative) {
        return variant;
      }
    }

    return variants[0];
  }

  /**
   * Converte caixas do StormCoreCreator em um CustomModelDefinition estruturado.
   * Preserva total interoperabilidade com o customModelsMap existente.
   */
  public static convertBoxesToCustomModel(
    id: string,
    name: string,
    boxes: Array<{
      rx0: number;
      rx1: number;
      ry0: number;
      ry1: number;
      rz0: number;
      rz1: number;
      tileId?: number;
      rMult?: number;
      gMult?: number;
      bMult?: number;
      omitBottom?: boolean;
    }>
  ): CustomModelDefinition {
    const parts: CustomModelPart[] = boxes.map((box, index) => ({
      id: `${id}_part_${index}`,
      geometryType: 'box',
      boxBounds: [box.rx0, box.rx1, box.ry0, box.ry1, box.rz0, box.rz1],
      tileId: box.tileId,
      colorMult: [box.rMult ?? 1.0, box.gMult ?? 1.0, box.bMult ?? 1.0],
      omitBottom: box.omitBottom,
      visible: true,
      material: {
        tileId: box.tileId,
        tintMultiplier: [box.rMult ?? 1.0, box.gMult ?? 1.0, box.bMult ?? 1.0],
      },
    }));

    return {
      id,
      name,
      parts,
    };
  }

  /**
   * Identifica a categoria procedural existente baseada no ID do bloco.
   */
  private static detectProceduralTypeByBlockId(blockId: number): string | null {
    if (blockId === 41) return 'cactus';
    if (blockId === 42) return 'sugar_cane';
    if (blockId >= 169 && blockId <= 172) return 'mushroom';
    if (blockId === 38 || blockId === 39 || blockId === 196 || blockId === 200 || blockId === 296) return 'fern';
    if (blockId === 145 || blockId === 146 || blockId === 359) return 'reeds';
    if (blockId === 40 || (blockId >= 279 && blockId <= 281) || blockId === 362) return 'dead_bush';
    if (blockId === 354 || blockId === 355) return 'lily_pad';
    if ((blockId >= 203 && blockId <= 217) || blockId === 315) return 'shrub';
    if (blockId === 313 || blockId === 316 || blockId === 321 || blockId === 331) return 'sapling';
    if ((blockId >= 282 && blockId <= 288) || blockId === 364) return 'stump';
    if ((blockId >= 184 && blockId <= 195) || (blockId >= 198 && blockId <= 202)) return 'flower';
    if (blockId === 36 || blockId === 37 || (blockId >= 173 && blockId <= 183) || 
        blockId === 333 || blockId === 334 || blockId === 337 || blockId === 338 || 
        blockId === 350 || blockId === 351 || blockId === 356) return 'grass';
    if ((blockId >= 102 && blockId <= 105) || blockId === 112) return 'rock';
    if (blockId === 46 || (blockId >= 158 && blockId <= 160) || (blockId >= 163 && blockId <= 168)) return 'moss';
    return null;
  }

  /**
   * Popula as definições padrão de vegetação para os blocos da engine.
   */
  private static registerStandardVegetation(): void {
    const defs: VegetationDefinition[] = [
      {
        id: 'sc:cactus',
        blockId: 41,
        name: 'Cacto',
        renderType: 'PROCEDURAL_FLORA',
        proceduralFallbackId: 'cactus',
        collision: true,
        enabled: true,
        category: 'succulent',
      },
      {
        id: 'sc:sugar_cane',
        blockId: 42,
        name: 'Cana de Açúcar',
        renderType: 'PROCEDURAL_FLORA',
        proceduralFallbackId: 'sugar_cane',
        collision: false,
        enabled: true,
        category: 'crop',
      },
      {
        id: 'sc:red_mushroom',
        blockId: 171,
        name: 'Cogumelo Vermelho',
        renderType: 'PROCEDURAL_FLORA',
        proceduralFallbackId: 'mushroom',
        collision: false,
        enabled: true,
        category: 'mushroom',
      },
      {
        id: 'sc:brown_mushroom',
        blockId: 170,
        name: 'Cogumelo Marrom',
        renderType: 'PROCEDURAL_FLORA',
        proceduralFallbackId: 'mushroom',
        collision: false,
        enabled: true,
        category: 'mushroom',
      },
      {
        id: 'sc:fern',
        blockId: 38,
        name: 'Samambaia',
        renderType: 'PROCEDURAL_FLORA',
        proceduralFallbackId: 'fern',
        collision: false,
        enabled: true,
        category: 'grass',
      },
      {
        id: 'sc:poppy',
        blockId: 184,
        name: 'Papoula',
        renderType: 'PROCEDURAL_FLORA',
        proceduralFallbackId: 'flower',
        collision: false,
        enabled: true,
        category: 'flower',
      },
      {
        id: 'sc:dandelion',
        blockId: 185,
        name: 'Dente-de-Leão',
        renderType: 'PROCEDURAL_FLORA',
        proceduralFallbackId: 'flower',
        collision: false,
        enabled: true,
        category: 'flower',
      },
      {
        id: 'sc:tall_grass',
        blockId: 37,
        name: 'Grama Alta',
        renderType: 'PROCEDURAL_FLORA',
        proceduralFallbackId: 'grass',
        collision: false,
        enabled: true,
        category: 'grass',
      },
      {
        id: 'sc:short_grass',
        blockId: 36,
        name: 'Grama Curta',
        renderType: 'PROCEDURAL_FLORA',
        proceduralFallbackId: 'grass',
        collision: false,
        enabled: true,
        category: 'grass',
      },
      {
        id: 'sc:dead_bush',
        blockId: 40,
        name: 'Arbusto Seco',
        renderType: 'PROCEDURAL_FLORA',
        proceduralFallbackId: 'dead_bush',
        collision: false,
        enabled: true,
        category: 'shrub',
      },
      {
        id: 'sc:lily_pad',
        blockId: 354,
        name: 'Vitória-Régia',
        renderType: 'PROCEDURAL_FLORA',
        proceduralFallbackId: 'lily_pad',
        collision: false,
        enabled: true,
        category: 'aquatic',
      },
    ];

    for (const def of defs) {
      this.registerVegetation(def);
    }
  }
}
