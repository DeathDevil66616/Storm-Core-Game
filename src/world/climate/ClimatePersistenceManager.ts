/**
 * GERENCIADOR DE PERSISTÊNCIA E RECUPERAÇÃO CLIMÁTICA (SEÇÃO 3.5 & SEÇÃO 10)
 *
 * Responsável por salvar, carregar, validar e reconstruir o estado climático entre sessões:
 * - Calendário sazonal global (dia do ciclo 1..40, progresso diário, estação atual).
 * - Estado das células climáticas regionais (temperatura, umidade, volume de nuvens, neve e gelo).
 * - Blocos sazonais modificados pelo clima (gelo superficial e neve acumulada) para retomada
 *   coerente de congelamento no inverno ou degelo na primavera após fechar e reabrir o jogo.
 */

import { GlobalSeasonId, getSeasonForCycleDay } from './ClimateConfig';
import { SerializedRegionalCell } from './RegionalClimateSystem';
import { ClimateBlockRecord } from './EnvironmentalEffectsSystem';
import { ClimateDiagnostics } from './ClimateDiagnostics';

const CLIMATE_STORAGE_PREFIX = 'storm_core_climate_state_v1_';

export interface PersistedClimateSnapshot {
  schemaVersion: number;
  worldId: string;
  savedAt: number;
  cycleDay: number;
  dayProgress: number;
  continuousCycleDay: number;
  seasonId: GlobalSeasonId;
  cells: SerializedRegionalCell[];
  climateModifiedBlocks: ClimateBlockRecord[];
  winterFreezeCompletionDays: number | null;
}

export class ClimatePersistenceManager {
  public saveSnapshot(snapshot: PersistedClimateSnapshot): boolean {
    if (!snapshot || !snapshot.worldId) return false;
    const storageKey = `${CLIMATE_STORAGE_PREFIX}${snapshot.worldId}`;
    if (typeof window === 'undefined' || !window.localStorage) return false;

    const boundedSnapshot: PersistedClimateSnapshot = {
      ...snapshot,
      cells: Array.isArray(snapshot.cells) ? snapshot.cells.slice(-256) : [],
      climateModifiedBlocks: Array.isArray(snapshot.climateModifiedBlocks)
        ? snapshot.climateModifiedBlocks.slice(-1024)
        : [],
    };

    try {
      window.localStorage.setItem(storageKey, JSON.stringify(boundedSnapshot));
      return true;
    } catch {
      try {
        const minimalSnapshot: PersistedClimateSnapshot = {
          ...snapshot,
          cells: Array.isArray(snapshot.cells) ? snapshot.cells.slice(-64) : [],
          climateModifiedBlocks: [],
        };
        window.localStorage.setItem(storageKey, JSON.stringify(minimalSnapshot));
        return true;
      } catch {
        return false;
      }
    }
  }

  public loadSnapshot(worldId: string): PersistedClimateSnapshot | null {
    if (!worldId) return null;
    const t0 = performance.now();
    try {
      const storageKey = `${CLIMATE_STORAGE_PREFIX}${worldId}`;
      const raw =
        typeof window !== 'undefined' && window.localStorage
          ? window.localStorage.getItem(storageKey)
          : null;
      if (!raw) return null;

      const parsed = JSON.parse(raw);
      const validated = this.validateAndSanitizeSnapshot(parsed, worldId);
      const t1 = performance.now();
      ClimateDiagnostics.getInstance().metrics.persistenceRecoveryMs =
        Math.round((t1 - t0) * 1000) / 1000;
      return validated;
    } catch (e) {
      console.warn('[ClimatePersistenceManager] Estado climático corrompido ou inválido, reconstruindo:', e);
      return null;
    }
  }

  public deleteSnapshot(worldId: string): void {
    if (!worldId) return;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(`${CLIMATE_STORAGE_PREFIX}${worldId}`);
      }
    } catch {}
  }

  private validateAndSanitizeSnapshot(
    raw: any,
    expectedWorldId: string
  ): PersistedClimateSnapshot | null {
    if (!raw || typeof raw !== 'object') return null;

    const rawCycleDay = typeof raw.cycleDay === 'number' && !isNaN(raw.cycleDay) ? raw.cycleDay : 1;
    const cycleDay = ((((Math.floor(rawCycleDay) - 1) % 40) + 40) % 40) + 1;
    const dayProgress =
      typeof raw.dayProgress === 'number' && !isNaN(raw.dayProgress)
        ? Math.max(0.0, Math.min(0.9999, raw.dayProgress))
        : 0.25;
    const continuousCycleDay = cycleDay + dayProgress;
    const seasonDef = getSeasonForCycleDay(cycleDay);

    const cells: SerializedRegionalCell[] = Array.isArray(raw.cells)
      ? raw.cells.slice(0, 2048)
      : [];

    const climateModifiedBlocks: ClimateBlockRecord[] = Array.isArray(raw.climateModifiedBlocks)
      ? raw.climateModifiedBlocks.slice(0, 16384)
      : [];

    return {
      schemaVersion: 1,
      worldId: expectedWorldId,
      savedAt: typeof raw.savedAt === 'number' ? raw.savedAt : Date.now(),
      cycleDay,
      dayProgress,
      continuousCycleDay,
      seasonId: seasonDef.id,
      cells,
      climateModifiedBlocks,
      winterFreezeCompletionDays:
        typeof raw.winterFreezeCompletionDays === 'number'
          ? raw.winterFreezeCompletionDays
          : null,
    };
  }
}
