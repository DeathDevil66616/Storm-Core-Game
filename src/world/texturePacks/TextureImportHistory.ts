/**
 * STORM CORE ENGINE — TEXTURE IMPORT HISTORY
 * 
 * Histórico de rastreabilidade de importações de pacotes de textura.
 */

import type { ImportHistoryEntry, ImportSummaryReport } from './types';

const STORAGE_KEY = 'storm_core_texture_import_history_v1';

export class TextureImportHistory {
  private static history: ImportHistoryEntry[] = [];
  private static isInitialized = false;

  private static init(): void {
    if (this.isInitialized) return;
    this.isInitialized = true;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            this.history = parsed;
          }
        }
      }
    } catch (e) {
      console.warn('[TextureImportHistory] Erro ao carregar histórico:', e);
    }
  }

  public static addEntry(
    packName: string,
    version: string,
    origin: string,
    summary: ImportSummaryReport,
    status: 'success' | 'partial' | 'failed'
  ): ImportHistoryEntry {
    this.init();

    const entry: ImportHistoryEntry = {
      id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      packName,
      version,
      origin,
      importedAt: Date.now(),
      assetsCount: summary.importedCount,
      conflictsResolved: summary.conflictCount,
      summary,
      status,
    };

    this.history.unshift(entry);
    // Limitar a 50 registros mais recentes
    if (this.history.length > 50) {
      this.history = this.history.slice(0, 50);
    }

    this.save();
    return entry;
  }

  public static getEntries(): ImportHistoryEntry[] {
    this.init();
    return [...this.history];
  }

  public static clear(): void {
    this.history = [];
    this.save();
  }

  private static save(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.history));
      }
    } catch (e) {
      console.warn('[TextureImportHistory] Falha ao persistir histórico:', e);
    }
  }
}
