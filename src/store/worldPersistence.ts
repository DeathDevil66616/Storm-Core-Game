import { parseSeed } from '../world/seed';
import { ensureWorldSettings } from '../world/WorldSettings';
import {
  ImmutableWorldBlueprint,
  WorldPersistenceManager,
  createImmutableWorldBlueprint,
  lockWorldGenerationSettings,
} from '../world/WorldPersistenceManager';
import type { World } from './types';

export function normalizeWorldRecord(w: any): World {
  const seed = typeof w.seed === 'number' ? w.seed : parseSeed(w.name || w.id || '1337');
  const rawSettings = ensureWorldSettings(w.settings);
  const blueprint: ImmutableWorldBlueprint =
    w.immutableBlueprint && typeof w.immutableBlueprint === 'object'
      ? w.immutableBlueprint
      : createImmutableWorldBlueprint(seed, rawSettings, w.playerPos);
  const lockedSettings = lockWorldGenerationSettings(rawSettings, blueprint);

  return {
    ...w,
    seed: blueprint.seed,
    modifiedBlocks: w.modifiedBlocks || {},
    floraClusters: w.floraClusters || {},
    settings: lockedSettings,
    immutableBlueprint: blueprint,
  };
}

export function safeLoadWorlds(): World[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem('voxel_worlds');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((w): w is Record<string, any> => Boolean(w && typeof w === 'object'))
      .map(normalizeWorldRecord);
  } catch (e) {
    console.warn('Failed to parse voxel_worlds from localStorage', e);
    return [];
  }
}

export function safeSaveWorlds(worlds: World[]): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem('voxel_worlds', JSON.stringify(worlds));
    }
  } catch (e) {
    console.warn('Failed to save voxel_worlds to localStorage (backing up to IndexedDB)', e);
  }
  WorldPersistenceManager.saveWorldsToIndexedDB(worlds).catch(() => {});
}
