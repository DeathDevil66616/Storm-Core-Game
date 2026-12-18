/**
 * STORM CORE MODDING & ADD-ON ENGINE — MOD MANAGER
 * 
 * Orquestrador central de mods, behavior packs e scripts.
 * Gerencia ciclo de vida, persistência, prioridade de execução
 * e composição de modificadores de física e mecânicas do mundo.
 */

import { StormMod, PlayerPhysicsModifiers, BlockBreakContext, BlockPlaceContext, BlockInteractContext, BlockStepContext, ModTickContext } from './types';
import { DEFAULT_MODS } from './DefaultMods';

const STORAGE_MODS_KEY = 'storm_core_mods_v1';

export class ModManager {
  private static instance: ModManager | null = null;
  private mods: Map<string, StormMod> = new Map();
  private listeners: Set<() => void> = new Set();

  private constructor() {
    this.loadMods();
  }

  public static getInstance(): ModManager {
    if (!this.instance) {
      this.instance = new ModManager();
    }
    return this.instance;
  }

  private loadMods(): void {
    // 1. Carregar mods padrão
    for (const mod of DEFAULT_MODS) {
      this.mods.set(mod.id, { ...mod });
    }

    // 2. Mesclar configurações salvas no localStorage
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        const saved = localStorage.getItem(STORAGE_MODS_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Record<string, Partial<StormMod>>;
          for (const [id, patch] of Object.entries(parsed)) {
            const existing = this.mods.get(id);
            if (existing) {
              Object.assign(existing, patch);
            } else if (patch.id && patch.name) {
              this.mods.set(id, patch as StormMod);
            }
          }
        }
      }
    } catch (e) {
      console.warn('[ModManager] Falha ao carregar mods salvos:', e);
    }
  }

  public saveMods(): void {
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        const serialized: Record<string, Partial<StormMod>> = {};
        for (const [id, mod] of this.mods.entries()) {
          serialized[id] = {
            id: mod.id,
            name: mod.name,
            version: mod.version,
            author: mod.author,
            description: mod.description,
            format: mod.format,
            enabled: mod.enabled,
            priority: mod.priority,
            icon: mod.icon,
            physicsModifiers: mod.physicsModifiers,
            rawScript: mod.rawScript
          };
        }
        localStorage.setItem(STORAGE_MODS_KEY, JSON.stringify(serialized));
      }
      this.notifyListeners();
    } catch (e) {
      console.error('[ModManager] Erro ao salvar mods:', e);
    }
  }

  public getAllMods(): StormMod[] {
    return Array.from(this.mods.values()).sort((a, b) => b.priority - a.priority);
  }

  public getMod(id: string): StormMod | undefined {
    return this.mods.get(id);
  }

  public toggleMod(id: string, enabled?: boolean): void {
    const mod = this.mods.get(id);
    if (mod) {
      mod.enabled = enabled !== undefined ? enabled : !mod.enabled;
      this.saveMods();
    }
  }

  public setModPriority(id: string, priority: number): void {
    const mod = this.mods.get(id);
    if (mod) {
      mod.priority = priority;
      this.saveMods();
    }
  }

  public registerMod(mod: StormMod): void {
    this.mods.set(mod.id, mod);
    this.saveMods();
  }

  public removeMod(id: string): void {
    this.mods.delete(id);
    this.saveMods();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  // ==========================================================================
  // COMPOSIÇÃO DE MODIFICADORES DE FÍSICA E MECÂNICAS
  // ==========================================================================

  /**
   * Calcula o conjunto composto de modificadores de física agregando todos os mods ativos.
   */
  public getCombinedPhysicsModifiers(): PlayerPhysicsModifiers {
    const combined: PlayerPhysicsModifiers = {
      walkSpeedMultiplier: 1.0,
      sprintSpeedMultiplier: 1.0,
      jumpForceMultiplier: 1.0,
      gravityMultiplier: 1.0,
      reachDistance: 4.5,
      canDoubleJump: false,
      canFlyInSurvival: false,
      fallDamageReduction: 0.0,
      swimSpeedMultiplier: 1.0
    };

    const activeMods = this.getAllMods().filter(m => m.enabled && m.physicsModifiers);

    for (const mod of activeMods) {
      const p = mod.physicsModifiers!;
      if (p.walkSpeedMultiplier) combined.walkSpeedMultiplier! *= p.walkSpeedMultiplier;
      if (p.sprintSpeedMultiplier) combined.sprintSpeedMultiplier! *= p.sprintSpeedMultiplier;
      if (p.jumpForceMultiplier) combined.jumpForceMultiplier! *= p.jumpForceMultiplier;
      if (p.gravityMultiplier) combined.gravityMultiplier! *= p.gravityMultiplier;
      if (p.reachDistance) combined.reachDistance = Math.max(combined.reachDistance!, p.reachDistance);
      if (p.canDoubleJump) combined.canDoubleJump = true;
      if (p.canFlyInSurvival) combined.canFlyInSurvival = true;
      if (p.fallDamageReduction) combined.fallDamageReduction = Math.max(combined.fallDamageReduction!, p.fallDamageReduction);
      if (p.swimSpeedMultiplier) combined.swimSpeedMultiplier! *= p.swimSpeedMultiplier;
    }

    return combined;
  }

  // ==========================================================================
  // DISPATCHERS DE HOOKS DE MECÂNICAS
  // ==========================================================================

  public dispatchBlockBreak(context: BlockBreakContext): void {
    const activeMods = this.getAllMods().filter(m => m.enabled && m.onBlockBreak);
    for (const mod of activeMods) {
      try {
        mod.onBlockBreak!(context);
      } catch (err) {
        console.error(`[ModManager] Erro no hook onBlockBreak do mod '${mod.name}':`, err);
      }
    }
  }

  public dispatchBlockPlace(context: BlockPlaceContext): void {
    const activeMods = this.getAllMods().filter(m => m.enabled && m.onBlockPlace);
    for (const mod of activeMods) {
      try {
        mod.onBlockPlace!(context);
      } catch (err) {
        console.error(`[ModManager] Erro no hook onBlockPlace do mod '${mod.name}':`, err);
      }
    }
  }

  public dispatchBlockInteract(context: BlockInteractContext): void {
    const activeMods = this.getAllMods().filter(m => m.enabled && m.onBlockInteract);
    for (const mod of activeMods) {
      try {
        mod.onBlockInteract!(context);
      } catch (err) {
        console.error(`[ModManager] Erro no hook onBlockInteract do mod '${mod.name}':`, err);
      }
    }
  }

  public dispatchStepOn(context: BlockStepContext): void {
    const activeMods = this.getAllMods().filter(m => m.enabled && m.onStepOn);
    for (const mod of activeMods) {
      try {
        mod.onStepOn!(context);
      } catch (err) {
        console.error(`[ModManager] Erro no hook onStepOn do mod '${mod.name}':`, err);
      }
    }
  }

  public dispatchTick(context: ModTickContext): void {
    const activeMods = this.getAllMods().filter(m => m.enabled && m.onTick);
    for (const mod of activeMods) {
      try {
        mod.onTick!(context);
      } catch (err) {
        console.error(`[ModManager] Erro no hook onTick do mod '${mod.name}':`, err);
      }
    }
  }

  /**
   * Importa e interpreta um Behavior Pack do Minecraft Bedrock ou script da comunidade.
   */
  public importFromPayload(raw: unknown, filenameHint?: string): StormMod {
    let modObj: Partial<StormMod> = {};

    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        return this.importFromPayload(parsed, filenameHint);
      } catch {
        // Raw JavaScript script
        const id = `script_mod_${Date.now()}`;
        const newMod: StormMod = {
          id,
          name: filenameHint ? filenameHint.replace(/\.[^/.]+$/, '') : 'Custom Community Script',
          version: '1.0.0',
          author: 'Community Developer',
          description: 'Script executável de código aberto integrado via Storm Modding Engine.',
          format: 'storm_script',
          enabled: true,
          priority: 5,
          icon: '📜',
          rawScript: raw
        };
        this.registerMod(newMod);
        return newMod;
      }
    }

    if (typeof raw === 'object' && raw !== null) {
      const obj = raw as Record<string, unknown>;

      // Caso 1: Minecraft Bedrock manifest.json de Behavior Pack
      if ('format_version' in obj && 'header' in obj) {
        const header = obj.header as Record<string, unknown>;
        const id = (header.uuid as string) || `bedrock_bp_${Date.now()}`;
        const newMod: StormMod = {
          id,
          name: (header.name as string) || filenameHint || 'Bedrock Behavior Pack',
          version: Array.isArray(header.version) ? header.version.join('.') : '1.0.0',
          author: 'Bedrock Creator',
          description: (header.description as string) || 'Pacote de comportamentos e entidades do Minecraft Bedrock.',
          format: 'bedrock_behavior',
          enabled: true,
          priority: 8,
          icon: '📦',
          manifest: obj
        };
        this.registerMod(newMod);
        return newMod;
      }

      // Caso 2: Objeto mod Storm Core
      const id = (obj.id as string) || `mod_${Date.now()}`;
      const newMod: StormMod = {
        id,
        name: (obj.name as string) || 'Novo Mod',
        version: (obj.version as string) || '1.0.0',
        author: (obj.author as string) || 'Comunidade',
        description: (obj.description as string) || 'Mod de mecânicas personalizadas.',
        format: (obj.format as any) || 'community_mod',
        enabled: true,
        priority: typeof obj.priority === 'number' ? obj.priority : 5,
        icon: (obj.icon as string) || '🧩',
        physicsModifiers: obj.physicsModifiers as PlayerPhysicsModifiers,
        rawScript: obj.rawScript as string
      };
      this.registerMod(newMod);
      return newMod;
    }

    throw new Error('Payload do mod não pôde ser interpretado.');
  }
}
