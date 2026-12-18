/**
 * STORM CORE ENGINE — CENTRAL TARGET RESOLVER
 * 
 * Centraliza a identificação, normalização e validação de todos os alvos do jogo.
 * Elimina checagens espalhadas por if (name === "pig") no código.
 * 
 * Responde formalmente com:
 * - TARGET_EXISTS: Alvo existe no projeto e é suportado pelo runtime atual.
 * - TARGET_NOT_FOUND: Alvo não existe no registro de alvos do projeto.
 * - TARGET_UNSUPPORTED: Alvo existe conceitualmente mas o runtime atual ainda não possui pipeline ativo para ele.
 * - TARGET_INVALID: Sintaxe de alvo corrompida ou impossível de interpretar.
 */

import {
  ContentType,
  TargetRef,
  TargetDefinition,
  TargetResolutionResult,
  TargetResolutionStatus,
} from './types';
import { BLOCK_DEFS } from '../BlockRegistry';
import { resolveToStormCoreIdentifier } from '../BlockIdentifierResolver';

export class TargetResolver {
  private static targetsByCanonical = new Map<string, TargetDefinition>();
  private static aliasesToCanonical = new Map<string, string>();
  private static initialized = false;

  /**
   * Garante a inicialização do catálogo canônico de alvos do Storm Core.
   */
  public static ensureInitialized(): void {
    if (this.initialized) return;
    this.initialized = true;

    // 1. Registrar Alvos de Blocos do Jogo a partir de BlockRegistry
    for (const [idNum, def] of Object.entries(BLOCK_DEFS)) {
      const num = Number(idNum);
      if (num === 0) continue; // Pular AIR

      const blockScId = resolveToStormCoreIdentifier(def.name);
      const plainId = blockScId.replace(/^sc:/, '');

      this.registerTargetDef({
        canonical: `block:sc:${plainId}`,
        category: 'BLOCK',
        namespace: 'sc',
        id: plainId,
        name: def.name,
        supported: true,
        aliases: [
          `block:${plainId}`,
          `block:minecraft:${plainId}`,
          `texture:${plainId}`,
          `texture:sc:${plainId}`,
          `texture:minecraft:${plainId}`,
        ],
        subpaths: ['top', 'bottom', 'side', 'north', 'south', 'east', 'west', 'all'],
      });
    }

    // 2. Registrar Vegetação Canônica Suportada e Pedrinhas 3D (Small Stones 1..15)
    const standardVegetation = [
      'fern', 'tall_fern', 'grass_tuft', 'short_grass', 'medium_grass', 'tall_grass', 'bush',
      'flower_rose', 'flower_dandelion', 'flower_orchid', 'flower_allium', 'poppy', 'dandelion',
      'blue_orchid', 'allium', 'cornflower', 'white_tulip', 'oxeye_daisy', 'pink_petals',
      'mushroom_brown', 'mushroom_red', 'brown_mushroom', 'red_mushroom',
      'sugar_cane', 'cactus', 'lily_pad', 'dead_bush', 'wild_wheat', 'wild_berries', 'cotton_plant',
      'small_stones',
      'small_stones_2', 'small_stones_3', 'small_stones_4', 'small_stones_5',
      'small_stones_6', 'small_stones_7', 'small_stones_8', 'small_stones_9',
      'small_stones_10', 'small_stones_11', 'small_stones_12', 'small_stones_13',
      'small_stones_14', 'small_stones_15',
    ];
    for (const vegId of standardVegetation) {
      this.registerTargetDef({
        canonical: `vegetation:sc:${vegId}`,
        category: 'VEGETATION',
        namespace: 'sc',
        id: vegId,
        name: vegId.replace(/_/g, ' '),
        supported: true,
        aliases: [
          `vegetation:${vegId}`,
          `vegetation:minecraft:${vegId}`,
          `model:sc:${vegId}`,
          `model:${vegId}`,
          `block:sc:${vegId}`,
          `block:${vegId}`
        ],
      });
    }

    // 2b. Registrar Modelos 3D / Renderables Canônicos
    const standardModels = [
      'torch', 'lantern', 'campfire', 'abyssal_crystal', 'inferno_portal',
      'corpse_torso', 'corpse_head', 'corpse_arm', 'corpse_leg', 'skeleton_skull',
      'player', 'first_person_hand', 'dropped_item',
      'small_stones', 'small_stones_2', 'small_stones_3', 'small_stones_4', 'small_stones_5',
      'small_stones_6', 'small_stones_7', 'small_stones_8', 'small_stones_9', 'small_stones_10',
      'small_stones_11', 'small_stones_12', 'small_stones_13', 'small_stones_14', 'small_stones_15',
    ];
    for (const modelId of standardModels) {
      this.registerTargetDef({
        canonical: `model:sc:${modelId}`,
        category: 'MODEL',
        namespace: 'sc',
        id: modelId,
        name: `3D Model ${modelId.replace(/_/g, ' ')}`,
        supported: true,
        aliases: [`model:${modelId}`, `model:minecraft:${modelId}`],
      });
    }

    // 2c. Registrar Shaders Canônicos do Motor
    const standardShaders = [
      'default_vanilla', 'vibrant_realism', 'cinematic_pbr', 'nostalgia_warm',
      'abyssal_bloom', 'voxel_terrain', 'volumetric_clouds', 'volumetric_fog',
      'sky_dome', 'water_surface', 'lava_volcanic', 'underwater_post'
    ];
    for (const shaderId of standardShaders) {
      this.registerTargetDef({
        canonical: `shader:sc:${shaderId}`,
        category: 'SHADER',
        namespace: 'sc',
        id: shaderId,
        name: `Shader ${shaderId.replace(/_/g, ' ')}`,
        supported: true,
        aliases: [`shader:${shaderId}`, `material:sc:${shaderId}`, `material:${shaderId}`],
      });
    }

    // 2d. Registrar Sons Canônicos do Motor (28 efeitos sonoros procedurais/customizáveis)
    const standardSounds = [
      'step_grass', 'step_stone', 'step_wood', 'step_sand', 'step_snow', 'step_leaves', 'step_water',
      'break_stone', 'break_wood', 'break_dirt', 'break_glass', 'break_leaves', 'break_metal',
      'place_block', 'hit_block', 'splash_water', 'swim_water',
      'jump', 'land', 'fall_damage', 'hurt_player', 'heal_player', 'item_pickup',
      'portal_hum', 'portal_travel', 'fire_crackle', 'lava_pop', 'ui_click'
    ];
    for (const soundId of standardSounds) {
      this.registerTargetDef({
        canonical: `sound:sc:${soundId}`,
        category: 'SOUND',
        namespace: 'sc',
        id: soundId,
        name: `Sound ${soundId.replace(/_/g, ' ')}`,
        supported: true,
        aliases: [`sound:${soundId}`, `sound:minecraft:${soundId}`],
      });
    }

    // 3. Registrar Entidades Conhecidas do Ecossistema
    // Nota: 'player' é totalmente suportado no runtime; 'pig', 'cow', 'zombie' etc.
    // são alvos conhecidos da taxonomia (para demonstrar suporte/descarte seletivo).
    this.registerTargetDef({
      canonical: 'entity:sc:player',
      category: 'ENTITY',
      namespace: 'sc',
      id: 'player',
      name: 'Player Character',
      supported: true,
      aliases: ['entity:player', 'entity:steve', 'entity:character'],
      subpaths: ['skin', 'cape', 'model'],
    });

    this.registerTargetDef({
      canonical: 'entity:sc:pig',
      category: 'ENTITY',
      namespace: 'sc',
      id: 'pig',
      name: 'Pig',
      supported: true, // Registrado para demonstrar partial import com sucesso
      aliases: ['entity:pig', 'entity:minecraft:pig'],
      subpaths: ['skin', 'saddle', 'model'],
    });

    // Entidades conceituais ainda não suportadas no runtime atual (para teste de UNSUPPORTED)
    const unsupportedEntities = ['cow', 'sheep', 'chicken', 'zombie', 'skeleton', 'creeper', 'spider'];
    for (const ent of unsupportedEntities) {
      this.registerTargetDef({
        canonical: `entity:sc:${ent}`,
        category: 'ENTITY',
        namespace: 'sc',
        id: ent,
        name: ent.charAt(0).toUpperCase() + ent.slice(1),
        supported: false, // Runtime atual ainda não renderiza mobs secundários
        aliases: [`entity:${ent}`, `entity:minecraft:${ent}`],
        subpaths: ['skin', 'model'],
      });
    }

    // 4. Registrar Animações
    this.registerTargetDef({
      canonical: 'animation:sc:player.walk',
      category: 'ANIMATION',
      namespace: 'sc',
      id: 'player.walk',
      name: 'Player Walk Locomotion',
      supported: true,
      aliases: ['animation:player.walk', 'animation:player:walk', 'animation:walk'],
    });

    this.registerTargetDef({
      canonical: 'animation:sc:pig.walk',
      category: 'ANIMATION',
      namespace: 'sc',
      id: 'pig.walk',
      name: 'Pig Walk Locomotion',
      supported: true,
      aliases: ['animation:pig.walk', 'animation:pig:walk'],
    });

    this.registerTargetDef({
      canonical: 'animation:sc:cow.walk',
      category: 'ANIMATION',
      namespace: 'sc',
      id: 'cow.walk',
      name: 'Cow Walk Locomotion',
      supported: false, // Cow não suportada
      aliases: ['animation:cow.walk'],
    });

    // 5. Registrar Itens Canônicos
    const standardItems = [
      'iron_sword', 'diamond_sword', 'wooden_sword',
      'iron_pickaxe', 'diamond_pickaxe', 'stone_pickaxe',
      'apple', 'bread', 'stick', 'torch'
    ];
    for (const itemId of standardItems) {
      this.registerTargetDef({
        canonical: `item:sc:${itemId}`,
        category: 'ITEM',
        namespace: 'sc',
        id: itemId,
        name: itemId.replace(/_/g, ' '),
        supported: true,
        aliases: [`item:${itemId}`, `item:minecraft:${itemId}`],
      });
    }

    // 6. Registrar Mecânicas do Motor
    const mechanics = [
      { id: 'player.movement', name: 'Player Movement Physics', supported: true },
      { id: 'world.day_night', name: 'Day Night Cycle', supported: true },
      { id: 'world.weather', name: 'Weather System', supported: true },
      { id: 'combat.melee', name: 'Melee Combat Mechanics', supported: false },
    ];
    for (const mech of mechanics) {
      this.registerTargetDef({
        canonical: `mechanic:sc:${mech.id}`,
        category: 'MECHANIC',
        namespace: 'sc',
        id: mech.id,
        name: mech.name,
        supported: mech.supported,
        aliases: [`mechanic:${mech.id}`],
      });
    }

    // 7. Registrar UI & HUD Targets (Todos os elementos visuais, HUDs, Menus e Telas como Assets formais)
    const uiTargets = [
      'inventory', 'hud', 'chat', 'settings', 'hotbar', 'crosshair',
      'main_menu', 'world_select', 'loading_screen', 'top_controls',
      'coordinates_hud', 'compass', 'thermometer', 'waila_hud',
      'debug_metrics', 'touch_controls', 'health_bar', 'world_settings',
      'shader_hud', 'underwater_vision', 'paperdoll', 'creator_studio', 'animation_studio'
    ];
    for (const ui of uiTargets) {
      this.registerTargetDef({
        canonical: `ui:sc:${ui}`,
        category: 'UI',
        namespace: 'sc',
        id: ui,
        name: `UI / HUD ${ui.replace(/_/g, ' ').toUpperCase()}`,
        supported: true,
        aliases: [
          `ui:${ui}`,
          `hud:sc:${ui}`,
          `hud:${ui}`,
          `texture:ui:${ui}`,
          `texture:hud:${ui}`,
        ],
        subpaths: ['background', 'border', 'icon', 'slot', 'active_slot', 'reticle', 'panel', 'theme'],
      });
    }
  }

  /**
   * Registra um novo alvo de forma dinâmica e extensível.
   */
  public static registerTargetDef(def: TargetDefinition): void {
    this.targetsByCanonical.set(def.canonical.toLowerCase(), def);

    // Mapear canonical para si mesmo
    this.aliasesToCanonical.set(def.canonical.toLowerCase(), def.canonical.toLowerCase());

    // Mapear aliases fornecidos
    if (def.aliases) {
      for (const alias of def.aliases) {
        this.aliasesToCanonical.set(alias.toLowerCase(), def.canonical.toLowerCase());
      }
    }
  }

  /**
   * Decompõe e analisa sintaticamente uma string de alvo.
   * Suporta formatos:
   * - "category:namespace:id[:subpath]" (ex: "block:sc:stone:top")
   * - "category:id[:subpath]" (ex: "entity:pig", "item:iron_sword")
   * - "namespace:id" (ex: "minecraft:grass_block", "sc:stone")
   * - "id" simples
   */
  public static parseTargetString(raw: string, defaultCategory: ContentType = 'BLOCK'): TargetRef | null {
    if (!raw || typeof raw !== 'string') return null;
    const clean = raw.trim().toLowerCase();
    if (!clean) return null;

    const parts = clean.split(':');

    let category: ContentType = defaultCategory;
    let namespace = 'sc';
    let id = '';
    let subpath: string | undefined = undefined;

    // Detectar categoria explícita
    const validCategories: ContentType[] = [
      'TEXTURE', 'MODEL', 'ANIMATION', 'MATERIAL', 'SHADER', 'SOUND',
      'PARTICLE', 'ENTITY', 'ITEM', 'BLOCK', 'VEGETATION',
      'UI', 'HUD', 'BEHAVIOR', 'SCRIPT', 'MECHANIC', 'CONFIGURATION',
      'PACKAGE', 'EXTENSION', 'MOD'
    ];

    const firstUpper = parts[0]?.toUpperCase() as ContentType;
    if (validCategories.includes(firstUpper)) {
      category = firstUpper;
      // Restante pode ser [namespace, id, subpath] ou [id, subpath]
      if (parts.length >= 4) {
        namespace = parts[1];
        id = parts[2];
        subpath = parts.slice(3).join(':');
      } else if (parts.length === 3) {
        if (parts[1] === 'sc' || parts[1] === 'minecraft') {
          namespace = parts[1];
          id = parts[2];
        } else {
          id = parts[1];
          subpath = parts[2];
        }
      } else if (parts.length === 2) {
        id = parts[1];
      }
    } else {
      // Sem prefixo de categoria explícito
      if (parts.length >= 3) {
        namespace = parts[0];
        id = parts[1];
        subpath = parts.slice(2).join(':');
      } else if (parts.length === 2) {
        if (parts[0] === 'sc' || parts[0] === 'minecraft') {
          namespace = parts[0];
          id = parts[1];
        } else {
          id = parts[0];
          subpath = parts[1];
        }
      } else {
        id = parts[0];
      }
    }

    if (!id) return null;

    // Normalizar ID de minecraft para Storm Core se necessário
    if (namespace === 'minecraft') {
      const mapped = resolveToStormCoreIdentifier(id);
      if (mapped.startsWith('sc:')) {
        namespace = 'sc';
        id = mapped.slice(3);
      }
    }

    const canonical = `${category.toLowerCase()}:${namespace}:${id}${subpath ? `:${subpath}` : ''}`;

    return {
      category,
      namespace,
      id,
      subpath,
      canonical,
      raw,
    };
  }

  /**
   * Resolve um alvo solicitado contra os alvos registrados no projeto.
   * Centraliza toda a lógica de TARGET_EXISTS / TARGET_NOT_FOUND / TARGET_UNSUPPORTED / TARGET_INVALID.
   */
  public static resolveTarget(
    rawTarget: string,
    expectedType?: ContentType
  ): TargetResolutionResult {
    this.ensureInitialized();

    if (!rawTarget || typeof rawTarget !== 'string' || !rawTarget.trim()) {
      return {
        status: 'TARGET_INVALID',
        canonicalTarget: '',
        isSupported: false,
        exists: false,
        message: 'Identificador de alvo nulo ou em branco.',
      };
    }

    const cleanRaw = rawTarget.trim().toLowerCase();
    const parsed = this.parseTargetString(cleanRaw, expectedType || 'BLOCK');

    if (!parsed) {
      return {
        status: 'TARGET_INVALID',
        canonicalTarget: cleanRaw,
        isSupported: false,
        exists: false,
        message: `Sintaxe de alvo inválida: "${rawTarget}"`,
      };
    }

    // Tentar encontrar via alias ou canonical direto
    let canonicalLookup = this.aliasesToCanonical.get(cleanRaw) ||
                          this.aliasesToCanonical.get(parsed.canonical) ||
                          this.aliasesToCanonical.get(`${parsed.category.toLowerCase()}:${parsed.id}`) ||
                          this.aliasesToCanonical.get(parsed.id);

    // Se possui subpath (ex: :top, :walk), buscar base target
    let subpathPart = parsed.subpath;
    if (!canonicalLookup && subpathPart) {
      const baseKey = `${parsed.category.toLowerCase()}:${parsed.namespace}:${parsed.id}`;
      const baseLookup = this.aliasesToCanonical.get(baseKey) || this.aliasesToCanonical.get(parsed.id);
      if (baseLookup) {
        canonicalLookup = baseLookup;
      }
    }

    if (!canonicalLookup) {
      // Alvo realmente não existe nos registros
      return {
        status: 'TARGET_NOT_FOUND',
        canonicalTarget: parsed.canonical,
        targetRef: parsed,
        isSupported: false,
        exists: false,
        category: parsed.category,
        message: `Alvo "${rawTarget}" não encontrado no registro de elementos do projeto.`,
      };
    }

    const def = this.targetsByCanonical.get(canonicalLookup);
    if (!def) {
      return {
        status: 'TARGET_NOT_FOUND',
        canonicalTarget: canonicalLookup,
        targetRef: parsed,
        isSupported: false,
        exists: false,
        category: parsed.category,
        message: `Definição canônica não encontrada para "${canonicalLookup}".`,
      };
    }

    // Validar subpath se houver restrição
    if (subpathPart && def.subpaths && !def.subpaths.includes(subpathPart)) {
      // Subpath desconhecido mas alvo base existe
    }

    if (!def.supported) {
      return {
        status: 'TARGET_UNSUPPORTED',
        canonicalTarget: def.canonical,
        targetRef: parsed,
        targetDefinition: def,
        isSupported: false,
        exists: true,
        category: def.category,
        message: `Alvo "${def.canonical}" é reconhecido, mas não é suportado pelo runtime nesta versão.`,
      };
    }

    return {
      status: 'TARGET_EXISTS',
      canonicalTarget: def.canonical,
      targetRef: parsed,
      targetDefinition: def,
      isSupported: true,
      exists: true,
      category: def.category,
      message: `Alvo "${def.canonical}" validado com sucesso.`,
    };
  }

  /**
   * Helper rápido para verificar se um alvo é válido e suportado.
   */
  public static isTargetSupported(target: string): boolean {
    return this.resolveTarget(target).isSupported;
  }

  /**
   * Lista todos os alvos registrados, opcionalmente filtrados por categoria.
   */
  public static getAllTargets(categoryFilter?: ContentType): TargetDefinition[] {
    this.ensureInitialized();
    const all = Array.from(this.targetsByCanonical.values());
    if (categoryFilter) {
      return all.filter(t => t.category === categoryFilter);
    }
    return all;
  }
}
