import { CattleHerdManager } from './CattleHerdManager';
import { PoultryFlockManager } from './PoultryFlockManager';
import { HorseManager } from './HorseManager';
import { BirdFlockManager } from './BirdFlockManager';
import { NPCManager } from './NPCManager';

export interface EntityPopulationBreakdown {
  total: number;
  npc: number;
  horse: number;
  cattle: number;
  poultry: number;
  bird: number;
}

export const DEFAULT_MAX_ENTITIES = 80;
export const MAX_ENTITIES_HARD_CEILING = 2000;

export function sanitizeMaxEntities(n: number): number {
  if (typeof n !== 'number' || Number.isNaN(n) || !Number.isFinite(n)) {
    return DEFAULT_MAX_ENTITIES;
  }
  return Math.max(0, Math.min(MAX_ENTITIES_HARD_CEILING, Math.floor(n)));
}

export class EntityPopulationManager {
  private static instance: EntityPopulationManager;
  private listeners: Set<() => void> = new Set();
  private maxEntities: number = DEFAULT_MAX_ENTITIES;

  public static getInstance(): EntityPopulationManager {
    if (!EntityPopulationManager.instance) {
      EntityPopulationManager.instance = new EntityPopulationManager();
    }
    return EntityPopulationManager.instance;
  }

  public setMaxEntities(n: number): void {
    this.maxEntities = sanitizeMaxEntities(n);
    if (this.maxEntities <= 0) {
      this.clearAllEntities();
    } else {
      this.trimExcessEntities(this.maxEntities);
    }
    this.notify();
  }

  public clearAllEntities(): void {
    try {
      HorseManager.getInstance().dismountCurrentHorse();
      HorseManager.getInstance().entities.clear();
    } catch {}
    try {
      CattleHerdManager.getInstance().entities.clear();
    } catch {}
    try {
      PoultryFlockManager.getInstance().entities.clear();
    } catch {}
    try {
      BirdFlockManager.getInstance().entities.clear();
    } catch {}
    try {
      NPCManager.getInstance().reset();
    } catch {}
  }

  private trimExcessEntities(limit: number): void {
    const deleteTail = <T,>(map: Map<string, T>, toRemove: number): number => {
      if (toRemove <= 0 || map.size === 0) return 0;
      const keys = Array.from(map.keys());
      let removed = 0;
      for (let i = keys.length - 1; i >= 0 && removed < toRemove; i--) {
        map.delete(keys[i]);
        removed++;
      }
      return removed;
    };

    const breakdown = this.getPopulationBreakdown();
    let excess = breakdown.total - limit;
    if (excess <= 0) return;

    excess -= deleteTail(BirdFlockManager.getInstance().entities, excess);
    excess -= deleteTail(PoultryFlockManager.getInstance().entities, excess);
    excess -= deleteTail(CattleHerdManager.getInstance().entities, excess);
    excess -= deleteTail(HorseManager.getInstance().entities, excess);
    if (excess > 0) {
      const npcMgr = NPCManager.getInstance();
      const allNpcs = npcMgr.getAllNPCs();
      for (let i = allNpcs.length - 1; i >= 0 && excess > 0; i--) {
        npcMgr.despawnNPC(allNpcs[i].id);
        excess--;
      }
    }
  }

  public getMaxEntities(): number {
    return this.maxEntities;
  }

  public canSpawn(count: number = 1): boolean {
    if (this.maxEntities <= 0) return false;
    return this.getPopulationBreakdown().total + count <= this.maxEntities;
  }

  public subscribe(callback: () => void): () => void {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (e) {
        console.error(e);
      }
    }
  }

  public getPopulationBreakdown(): EntityPopulationBreakdown {
    const cattle = CattleHerdManager.getInstance().entities.size;
    const poultry = PoultryFlockManager.getInstance().entities.size;
    const horse = HorseManager.getInstance().entities.size;
    const bird = BirdFlockManager.getInstance().entities.size;
    const npc = NPCManager.getInstance().getNPCCount();
    const total = cattle + poultry + horse + bird + npc;
    return {
      total,
      npc,
      horse,
      cattle,
      poultry,
      bird,
    };
  }
}
