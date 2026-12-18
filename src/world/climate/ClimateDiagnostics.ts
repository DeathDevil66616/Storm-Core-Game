/**
 * SISTEMA DE DIAGNÓSTICO E MÉTRICAS CLIMÁTICAS (SEÇÃO 3.6 & SEÇÃO 9)
 *
 * Permite inspecionar temperatura-base e atual em °C, estação global, umidade,
 * precipitação, elegibilidade para neve e congelamento, tamanho de filas e
 * métricas reais de desempenho por módulo.
 */

import { GlobalSeasonId, ThermalBandId } from './ClimateConfig';

export interface ClimatePerformanceMetrics {
  totalUpdateMs: number;
  regionalUpdateMs: number;
  atmosphericUpdateMs: number;
  effectsUpdateMs: number;
  cellsUpdatedLastCycle: number;
  cellsUpdatedTotal: number;
  blocksModifiedLastCycle: number;
  blocksModifiedTotal: number;
  freezeQueueSize: number;
  thawQueueSize: number;
  snowQueueSize: number;
  deferredOperationsCount: number;
  winterFreezeCompletionDays: number | null;
  persistenceRecoveryMs: number;
}

export interface CoordinateClimateDiagnostic {
  x: number;
  z: number;
  surfaceY: number;
  latitudeNormalized: number;
  cycleDay: number;
  seasonId: GlobalSeasonId;
  seasonNamePt: string;
  baseTemperatureCelsius: number;
  seasonalDeltaCelsius: number;
  altitudeDeltaCelsius: number;
  reliefAndOceanDeltaCelsius: number;
  currentTemperatureCelsius: number;
  thermalBand: ThermalBandId;
  thermalBandLabelPt: string;
  humidity: number;
  precipitation: number;
  cloudCoverage: number;
  cloudVolume: number;
  precipitationType: 'none' | 'rain' | 'snow';
  eligibleForSnow: boolean;
  eligibleForWaterFreeze: boolean;
  winterFreezeProgress: number;
  springThawProgress: number;
}

export class ClimateDiagnostics {
  private static instance: ClimateDiagnostics | null = null;

  public readonly metrics: ClimatePerformanceMetrics = {
    totalUpdateMs: 0,
    regionalUpdateMs: 0,
    atmosphericUpdateMs: 0,
    effectsUpdateMs: 0,
    cellsUpdatedLastCycle: 0,
    cellsUpdatedTotal: 0,
    blocksModifiedLastCycle: 0,
    blocksModifiedTotal: 0,
    freezeQueueSize: 0,
    thawQueueSize: 0,
    snowQueueSize: 0,
    deferredOperationsCount: 0,
    winterFreezeCompletionDays: null,
    persistenceRecoveryMs: 0,
  };

  public static getInstance(): ClimateDiagnostics {
    if (!this.instance) {
      this.instance = new ClimateDiagnostics();
    }
    return this.instance;
  }

  public resetMetrics(): void {
    this.metrics.totalUpdateMs = 0;
    this.metrics.regionalUpdateMs = 0;
    this.metrics.atmosphericUpdateMs = 0;
    this.metrics.effectsUpdateMs = 0;
    this.metrics.cellsUpdatedLastCycle = 0;
    this.metrics.cellsUpdatedTotal = 0;
    this.metrics.blocksModifiedLastCycle = 0;
    this.metrics.blocksModifiedTotal = 0;
    this.metrics.freezeQueueSize = 0;
    this.metrics.thawQueueSize = 0;
    this.metrics.snowQueueSize = 0;
    this.metrics.deferredOperationsCount = 0;
    this.metrics.winterFreezeCompletionDays = null;
    this.metrics.persistenceRecoveryMs = 0;
  }

  public recordCycleTiming(
    totalMs: number,
    regionalMs: number,
    atmosphericMs: number,
    effectsMs: number,
    cellsUpdated: number,
    blocksModified: number,
    freezeQueue: number,
    thawQueue: number,
    snowQueue: number,
    deferredOps: number
  ): void {
    this.metrics.totalUpdateMs = Math.round(totalMs * 1000) / 1000;
    this.metrics.regionalUpdateMs = Math.round(regionalMs * 1000) / 1000;
    this.metrics.atmosphericUpdateMs = Math.round(atmosphericMs * 1000) / 1000;
    this.metrics.effectsUpdateMs = Math.round(effectsMs * 1000) / 1000;
    this.metrics.cellsUpdatedLastCycle = cellsUpdated;
    this.metrics.cellsUpdatedTotal += cellsUpdated;
    this.metrics.blocksModifiedLastCycle = blocksModified;
    this.metrics.blocksModifiedTotal += blocksModified;
    this.metrics.freezeQueueSize = freezeQueue;
    this.metrics.thawQueueSize = thawQueue;
    this.metrics.snowQueueSize = snowQueue;
    this.metrics.deferredOperationsCount += deferredOps;
  }

  public getSnapshot(): ClimatePerformanceMetrics {
    return { ...this.metrics };
  }
}
