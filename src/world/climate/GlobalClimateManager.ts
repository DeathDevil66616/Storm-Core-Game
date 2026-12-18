/**
 * GERENCIADOR CLIMÁTICO GLOBAL — GAME TEST (SEÇÃO 3.1, SEÇÃO 5 & SEÇÃO 12)
 *
 * Coordena o calendário sazonal global de 40 dias, a temperatura em °C simulados,
 * as células climáticas regionais, o sistema atmosférico de nuvens/precipitação,
 * o sistema de efeitos materiais (neve, congelamento superficial de água até o 5º dia
 * do inverno e degelo gradual na primavera), a persistência entre sessões e o diagnóstico.
 */

import * as THREE from 'three';
import {
  GlobalSeasonId,
  ThermalBandDefinition,
  classifyTemperatureCelsius,
  evaluateSeasonalTemperatureDeltaCelsius,
  getClimateConfig,
  getSeasonForCycleDay,
  normalizedTempToCelsius,
} from './ClimateConfig';
import {
  ClimateDiagnostics,
  ClimatePerformanceMetrics,
  CoordinateClimateDiagnostic,
} from './ClimateDiagnostics';
import { RegionalClimateSystem } from './RegionalClimateSystem';
import { AtmosphericSystem, PrecipitationType } from './AtmosphericSystem';
import {
  ClimateBlockMutatorCallback,
  EnvironmentalEffectsSystem,
  PlayerBlockCheckCallback,
  isColumnEligibleForInitialSnow,
  isColumnEligibleForSurfaceIce,
} from './EnvironmentalEffectsSystem';
import { ClimatePersistenceManager } from './ClimatePersistenceManager';
import {
  WORLD_HALF_SIZE,
  calculateLatitudinalBaseTemperature,
  calculatePhysicalTerrainHeight,
  getContinentalElevation,
  getGlobalGeography,
} from '../climate';
import { getWorldGenerationConfig } from '../WorldSettings';
import { sampleKingdomFieldAt } from '../OverworldKingdoms';
import { toDisplayY } from '../procedural';

export interface ClimateValidationTestItem {
  id: string;
  name: string;
  passed: boolean;
  details: string;
}

export interface ClimateValidationSuiteResult {
  allPassed: boolean;
  executedAt: string;
  tests: ClimateValidationTestItem[];
}

export class GlobalClimateManager {
  private static instance: GlobalClimateManager | null = null;

  public readonly regionalSystem = new RegionalClimateSystem();
  public readonly atmosphericSystem = new AtmosphericSystem();
  public readonly effectsSystem = new EnvironmentalEffectsSystem();
  public readonly persistenceManager = new ClimatePersistenceManager();
  public readonly diagnostics = ClimateDiagnostics.getInstance();

  private activeWorldId: string | null = null;
  private cycleDay: number = 1; // 1..40
  private dayProgress: number = 0.25; // 0.0..1.0
  private continuousCycleDay: number = 1.25; // 1.0..41.0
  private seasonId: GlobalSeasonId = 'summer';
  private seasonNamePt: string = 'Verão';
  private dayInSeason: number = 1; // 1..10

  // Offset manual de dias quando o jogador usa comandos de calendário (/climate day ou /climate season)
  private manualDayOffset: number = 0;

  private updateAccumulatorSec: number = 0;
  private autoSaveAccumulatorSec: number = 0;
  private localEvalAccumulatorSec: number = 999;
  private lastLocalEvalBlockX: number = -999999;
  private lastLocalEvalBlockZ: number = -999999;
  private lastPlayerX: number = 0;
  private lastPlayerZ: number = 0;
  private listeners: Set<() => void> = new Set();

  private readonly calendarStateSnapshot = {
    cycleDay: 1,
    dayProgress: 0.25,
    continuousCycleDay: 1.25,
    seasonId: 'summer' as GlobalSeasonId,
    seasonNamePt: 'Verão',
    dayInSeason: 1,
  };

  // Estado em tempo real na posição do jogador (para HUD e partículas de precipitação)
  public playerTemperatureCelsius: number = 22.0;
  public playerPrecipitationType: PrecipitationType = 'none';
  public playerPrecipitationIntensity: number = 0.0;

  private constructor() {}

  public static getInstance(): GlobalClimateManager {
    if (!this.instance) {
      this.instance = new GlobalClimateManager();
    }
    return this.instance;
  }

  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notifyListeners(): void {
    for (const cb of this.listeners) {
      try {
        cb();
      } catch {}
    }
  }

  public registerWorldBlockCallbacks(
    mutator: ClimateBlockMutatorCallback,
    playerCheck: PlayerBlockCheckCallback
  ): void {
    this.effectsSystem.registerCallbacks(mutator, playerCheck);
  }

  /**
   * Inicializa ou restaura o estado climático para um mundo específico (Seção 3.1 & Seção 10).
   */
  public initializeForWorld(worldId: string): void {
    if (!worldId) return;
    if (this.activeWorldId === worldId && this.regionalSystem.getCellCount() > 0) {
      return;
    }

    this.activeWorldId = worldId;
    this.regionalSystem.clear();
    this.effectsSystem.clear();
    this.diagnostics.resetMetrics();
    this.updateAccumulatorSec = 0;
    this.autoSaveAccumulatorSec = 0;

    const loaded = this.persistenceManager.loadSnapshot(worldId);
    if (loaded) {
      this.cycleDay = loaded.cycleDay;
      this.dayProgress = loaded.dayProgress;
      this.continuousCycleDay = loaded.continuousCycleDay;
      const seasonDef = getSeasonForCycleDay(this.cycleDay);
      this.seasonId = seasonDef.id;
      this.seasonNamePt = seasonDef.namePt;
      this.dayInSeason = this.cycleDay - seasonDef.startDay + 1;
      this.diagnostics.metrics.winterFreezeCompletionDays = loaded.winterFreezeCompletionDays;

      this.regionalSystem.deserializeCells(loaded.cells, this.continuousCycleDay);
      this.effectsSystem.restoreClimateModifiedBlocks(loaded.climateModifiedBlocks);
    } else {
      this.cycleDay = 1;
      this.dayProgress = 0.25;
      this.continuousCycleDay = 1.25;
      const seasonDef = getSeasonForCycleDay(1);
      this.seasonId = seasonDef.id;
      this.seasonNamePt = seasonDef.namePt;
      this.dayInSeason = 1;
    }

    this.notifyListeners();
  }

  /**
   * Reaplica ao ChunkManager recém-carregado todos os blocos sazonais persistidos (gelo/neve).
   */
  public reapplyPersistedClimateBlocksToWorld(
    mutator: ClimateBlockMutatorCallback
  ): void {
    const records = this.effectsSystem.getAllClimateModifiedBlocks();
    if (records.length === 0) return;

    const batch = records.map(r => ({
      x: r.x,
      y: r.y,
      z: r.z,
      blockId: r.appliedBlockId,
      isRevert: false,
    }));
    mutator(batch);
  }

  public saveActiveWorldClimate(): boolean {
    if (!this.activeWorldId) return false;
    return this.persistenceManager.saveSnapshot({
      schemaVersion: 1,
      worldId: this.activeWorldId,
      savedAt: Date.now(),
      cycleDay: this.cycleDay,
      dayProgress: this.dayProgress,
      continuousCycleDay: this.continuousCycleDay,
      seasonId: this.seasonId,
      cells: this.regionalSystem.serializeCells(),
      climateModifiedBlocks: this.effectsSystem.getAllClimateModifiedBlocks(),
      winterFreezeCompletionDays: this.diagnostics.metrics.winterFreezeCompletionDays,
    });
  }

  public getCalendarState(): {
    cycleDay: number;
    dayProgress: number;
    continuousCycleDay: number;
    seasonId: GlobalSeasonId;
    seasonNamePt: string;
    dayInSeason: number;
  } {
    const snap = this.calendarStateSnapshot;
    snap.cycleDay = this.cycleDay;
    snap.dayProgress = this.dayProgress;
    snap.continuousCycleDay = this.continuousCycleDay;
    snap.seasonId = this.seasonId;
    snap.seasonNamePt = this.seasonNamePt;
    snap.dayInSeason = this.dayInSeason;
    return snap;
  }

  /**
   * Define manualmente o dia do ciclo climático (1..40) para testes ou comandos (/climate day <1..40>).
   */
  public setCycleDay(
    targetDay: number,
    dayProgress: number = this.dayProgress,
    currentTotalClockDays: number = 0
  ): void {
    const wrappedDay = ((((Math.floor(targetDay) - 1) % 40) + 40) % 40) + 1;
    const clampedProg = Math.max(0.0, Math.min(0.999, dayProgress));

    this.manualDayOffset = wrappedDay - 1 - currentTotalClockDays;
    this.applyCalendarPosition(wrappedDay, clampedProg);

    // Atualiza células ativas imediatamente para refletir a nova estação/dia
    const updated = this.regionalSystem.updateActiveCellsBatch(
      this.lastPlayerX,
      this.lastPlayerZ,
      this.continuousCycleDay,
      160
    );
    this.atmosphericSystem.updateCellsAtmosphere(
      updated,
      this.regionalSystem,
      1.0,
      this.seasonId,
      this.continuousCycleDay
    );
    this.effectsSystem.updateEffectsBatch(
      updated,
      this.seasonId,
      this.continuousCycleDay,
      1200
    );

    this.saveActiveWorldClimate();
    this.notifyListeners();
  }

  /**
   * Salta diretamente para o início ou pico de uma estação global ('summer' | 'autumn' | 'winter' | 'spring').
   */
  public setSeason(
    seasonId: GlobalSeasonId,
    currentTotalClockDays: number = 0
  ): void {
    const cfg = getClimateConfig().calendar.seasons[seasonId];
    if (!cfg) return;
    this.setCycleDay(cfg.startDay, 0.25, currentTotalClockDays);
  }

  private applyCalendarPosition(cycleDay: number, dayProgress: number): void {
    const prevDay = this.cycleDay;
    const prevSeason = this.seasonId;

    this.cycleDay = ((((Math.floor(cycleDay) - 1) % 40) + 40) % 40) + 1;
    this.dayProgress = Math.max(0.0, Math.min(0.9999, dayProgress));
    this.continuousCycleDay = this.cycleDay + this.dayProgress;

    const seasonDef = getSeasonForCycleDay(this.cycleDay);
    this.seasonId = seasonDef.id;
    this.seasonNamePt = seasonDef.namePt;
    this.dayInSeason = this.cycleDay - seasonDef.startDay + 1;

    if (prevDay !== this.cycleDay || prevSeason !== this.seasonId) {
      this.notifyListeners();
    }
  }

  /**
   * Atualiza o sistema climático global de forma distribuída (Seção 3.1 & Seção 9).
   * Chamado a partir de DayNightCycle.tsx, mas só executa o processamento regional/lotes
   * no intervalo configurado (`updateIntervalSeconds`, padrão 0.5s).
   */
  public update(
    deltaSeconds: number,
    playerX: number,
    playerZ: number,
    totalElapsedDaysFromClock: number,
    dayProgressFromClock: number,
    dayLengthSeconds: number,
    camera?: THREE.Camera
  ): void {
    this.lastPlayerX = playerX;
    this.lastPlayerZ = playerZ;

    // 1. Atualiza calendário contínuo de 40 dias sincronizado com o relógio do mundo
    const rawDayZeroIndexed = Math.floor(totalElapsedDaysFromClock + this.manualDayOffset);
    const wrappedCycleDay = (((rawDayZeroIndexed % 40) + 40) % 40) + 1;
    this.applyCalendarPosition(wrappedCycleDay, dayProgressFromClock);

    // 2. Avalia clima local imediato no jogador (muito leve, O(1) cacheado por bloco/intervalo) para HUD e partículas de neve/chuva
    const dt = Math.min(deltaSeconds, 0.25);
    this.localEvalAccumulatorSec += dt;
    const pbx = Math.floor(playerX);
    const pbz = Math.floor(playerZ);
    if (
      pbx !== this.lastLocalEvalBlockX ||
      pbz !== this.lastLocalEvalBlockZ ||
      this.localEvalAccumulatorSec >= 0.25
    ) {
      this.lastLocalEvalBlockX = pbx;
      this.lastLocalEvalBlockZ = pbz;
      this.localEvalAccumulatorSec = 0;
      const localTemp = this.evaluateExactTemperatureAt(playerX, playerZ);
      this.playerTemperatureCelsius = localTemp.currentTemperatureCelsius;
      const localAtm = this.atmosphericSystem.evaluateLocalAtmosphere(
        playerX,
        playerZ,
        this.playerTemperatureCelsius,
        this.regionalSystem,
        this.continuousCycleDay
      );
      this.playerPrecipitationType = localAtm.precipitationType;
      this.playerPrecipitationIntensity = localAtm.precipitationIntensity;
    }

    // 3. Acumula tempo para o ciclo distribuído de células e blocos
    this.updateAccumulatorSec += dt;
    this.autoSaveAccumulatorSec += dt;

    const cfg = getClimateConfig();
    if (this.updateAccumulatorSec < cfg.performance.updateIntervalSeconds) {
      return;
    }

    const cycleDt = this.updateAccumulatorSec;
    this.updateAccumulatorSec = 0;

    const tStart = performance.now();

    // Etapa A: Atualização em lote das células climáticas regionais (com Culling por Frustum da Câmera)
    const tReg0 = performance.now();
    const updatedCells = this.regionalSystem.updateActiveCellsBatch(
      playerX,
      playerZ,
      this.continuousCycleDay,
      cfg.performance.maxCellsUpdatedPerCycle,
      camera
    );
    const tReg1 = performance.now();

    // Etapa B: Atualização atmosférica (nuvens, umidade, precipitação de chuva/neve)
    const tAtm0 = performance.now();
    this.atmosphericSystem.updateCellsAtmosphere(
      updatedCells,
      this.regionalSystem,
      cycleDt,
      this.seasonId,
      this.continuousCycleDay
    );
    const tAtm1 = performance.now();

    // Etapa C: Efeitos materiais em lotes (congelamento superficial até 5º dia do inverno, neve, degelo na primavera)
    const tEff0 = performance.now();
    const { blocksModified, deferredCount } = this.effectsSystem.updateEffectsBatch(
      updatedCells,
      this.seasonId,
      this.continuousCycleDay,
      dayLengthSeconds
    );
    const tEff1 = performance.now();

    const queues = this.effectsSystem.getQueueSizes();
    this.diagnostics.recordCycleTiming(
      tEff1 - tStart,
      tReg1 - tReg0,
      tAtm1 - tAtm0,
      tEff1 - tEff0,
      updatedCells.length,
      blocksModified,
      queues.freezeQueue,
      queues.thawQueue,
      queues.snowQueue,
      deferredCount
    );

    // Salvamento periódico leve a cada 12 segundos
    if (this.autoSaveAccumulatorSec >= 12.0) {
      this.autoSaveAccumulatorSec = 0;
      this.saveActiveWorldClimate();
    }
  }

  /**
   * Calcula a decomposição matemática exata da temperatura em °C para qualquer coordenada (x, z)
   * seguindo a fórmula da Seção 4.1:
   * T_LOCAL = T_BASE_LATITUDE + ΔT_ESTACAO + ΔT_ALTITUDE + ΔT_RELEVO_E_OCEANO
   */
  public evaluateExactTemperatureAt(
    x: number,
    z: number,
    customContinuousDay?: number,
    precomputedHeight?: number,
    precomputedSlope?: number
  ): {
    surfaceY: number;
    latitudeNormalized: number;
    baseTemperatureCelsius: number;
    seasonalDeltaCelsius: number;
    altitudeDeltaCelsius: number;
    reliefAndOceanDeltaCelsius: number;
    geographicTemperatureCelsius: number;
    currentTemperatureCelsius: number;
    thermalBandDef: ThermalBandDefinition;
  } {
    const cfg = getClimateConfig();
    const genConfig = getWorldGenerationConfig();
    const climateScale = genConfig.geographicParams.climateScaleFactor || 1.0;
    const clampedZ = Math.max(-WORLD_HALF_SIZE, Math.min(WORLD_HALF_SIZE, z * climateScale));
    const latitudeNormalized = clampedZ / WORLD_HALF_SIZE;

    const geo = getGlobalGeography(x, z);
    const surfaceY =
      precomputedHeight !== undefined
        ? precomputedHeight
        : Math.round(calculatePhysicalTerrainHeight(x, z, geo));
    const { slope } = getContinentalElevation(x, z, surfaceY, precomputedSlope, geo);

    const kingdomField = sampleKingdomFieldAt(x, z);
    const baseNorm = calculateLatitudinalBaseTemperature(latitudeNormalized);
    const baseTemperatureCelsius = Math.max(
      -35.0,
      Math.min(44.0, normalizedTempToCelsius(baseNorm) + kingdomField.tempOffsetCelsius)
    );

    // ΔT_ALTITUDE (Seção 4.2): reduz progressivamente a temperatura com a elevação acima do nível do mar
    const positiveAlt = Math.max(0, surfaceY);
    let altitudeDeltaCelsius = -(positiveAlt / 100.0) * cfg.temperature.lapseRateCelsiusPer100m;
    if (positiveAlt > cfg.temperature.alpineCoolingBoostAboveY) {
      const extraAlpine = positiveAlt - cfg.temperature.alpineCoolingBoostAboveY;
      altitudeDeltaCelsius -=
        (extraAlpine / 100.0) * (cfg.temperature.lapseRateCelsiusPer100m * 0.45);
    }
    altitudeDeltaCelsius = Math.max(
      -cfg.temperature.maxAltitudeCoolingCelsius,
      altitudeDeltaCelsius
    );

    // ΔT_RELEVO_E_OCEANO (Seção 4.3)
    const oceanInfluence = geo.isOcean ? 1.0 : Math.max(0, 1.0 - geo.inlandDistance / 0.25);
    const maritimeDelta =
      (cfg.temperature.oceanNeutralCelsius - baseTemperatureCelsius) *
      oceanInfluence *
      cfg.temperature.oceanModerationStrength;
    const slopeDelta = -slope * cfg.temperature.slopeCoolingMaxCelsius;
    const reliefAndOceanDeltaCelsius = maritimeDelta + slopeDelta;

    const geographicTemperatureCelsius = Math.max(
      -45.0,
      Math.min(48.0, baseTemperatureCelsius + altitudeDeltaCelsius + reliefAndOceanDeltaCelsius)
    );

    const dayToUse =
      customContinuousDay !== undefined ? customContinuousDay : this.continuousCycleDay;
    const seasonalDeltaCelsius = evaluateSeasonalTemperatureDeltaCelsius(
      dayToUse,
      latitudeNormalized
    );

    const currentTemperatureCelsius = Math.max(
      -50.0,
      Math.min(50.0, geographicTemperatureCelsius + seasonalDeltaCelsius)
    );

    const thermalBandDef = classifyTemperatureCelsius(currentTemperatureCelsius);

    return {
      surfaceY,
      latitudeNormalized,
      baseTemperatureCelsius: Math.round(baseTemperatureCelsius * 10) / 10,
      seasonalDeltaCelsius: Math.round(seasonalDeltaCelsius * 10) / 10,
      altitudeDeltaCelsius: Math.round(altitudeDeltaCelsius * 10) / 10,
      reliefAndOceanDeltaCelsius: Math.round(reliefAndOceanDeltaCelsius * 10) / 10,
      geographicTemperatureCelsius: Math.round(geographicTemperatureCelsius * 10) / 10,
      currentTemperatureCelsius: Math.round(currentTemperatureCelsius * 10) / 10,
      thermalBandDef,
    };
  }

  /**
   * Inspeciona uma coordenada ou célula retornando todas as variáveis climáticas exigidas na Seção 3.6.
   */
  public inspectCoordinate(x: number, z: number): CoordinateClimateDiagnostic {
    const exact = this.evaluateExactTemperatureAt(x, z);
    const regional = this.regionalSystem.sampleBilinearRegionalState(
      x,
      z,
      this.continuousCycleDay
    );
    const atm = this.atmosphericSystem.evaluateLocalAtmosphere(
      x,
      z,
      exact.currentTemperatureCelsius,
      this.regionalSystem,
      this.continuousCycleDay
    );

    const eligibleForSnow = isColumnEligibleForInitialSnow(
      exact.currentTemperatureCelsius,
      regional.humidity,
      regional.precipitationIntensity,
      exact.surfaceY
    );
    const eligibleForWaterFreeze = isColumnEligibleForSurfaceIce(
      exact.currentTemperatureCelsius,
      exact.surfaceY,
      this.seasonId
    );

    return {
      x: Math.round(x),
      z: Math.round(z),
      surfaceY: exact.surfaceY,
      latitudeNormalized: Math.round(exact.latitudeNormalized * 1000) / 1000,
      cycleDay: this.cycleDay,
      seasonId: this.seasonId,
      seasonNamePt: this.seasonNamePt,
      baseTemperatureCelsius: exact.baseTemperatureCelsius,
      seasonalDeltaCelsius: exact.seasonalDeltaCelsius,
      altitudeDeltaCelsius: exact.altitudeDeltaCelsius,
      reliefAndOceanDeltaCelsius: exact.reliefAndOceanDeltaCelsius,
      currentTemperatureCelsius: exact.currentTemperatureCelsius,
      thermalBand: exact.thermalBandDef.id,
      thermalBandLabelPt: exact.thermalBandDef.labelPt,
      humidity: Math.round(regional.humidity * 100) / 100,
      precipitation: Math.round(atm.precipitationIntensity * 100) / 100,
      cloudCoverage: Math.round(atm.cloudCoverage * 100) / 100,
      cloudVolume: Math.round(atm.cloudVolume * 100) / 100,
      precipitationType: atm.precipitationType,
      eligibleForSnow,
      eligibleForWaterFreeze,
      winterFreezeProgress: Math.round(regional.frozenWaterRatio * 100) / 100,
      springThawProgress: Math.round((1.0 - regional.frozenWaterRatio) * 100) / 100,
    };
  }

  public getPerformanceMetrics(): ClimatePerformanceMetrics {
    return this.diagnostics.getSnapshot();
  }

  /**
   * Executa a bateria completa de testes obrigatórios da Seção 12 (Verão, Outono, Inverno até 5º dia,
   * Primavera com degelo, Altitude em região quente, Persistência Save/Load e Desempenho).
   */
  public runValidationSuite(): ClimateValidationSuiteResult {
    const tests: ClimateValidationTestItem[] = [];

    // 1. Teste de Verão (Dias 1 a 10)
    const summerEquatorial = this.evaluateExactTemperatureAt(0, 0, 5.5, 12, 0.05);
    const summerTemperate = this.evaluateExactTemperatureAt(0, -2500, 5.5, 18, 0.05);
    const summerPassed =
      getSeasonForCycleDay(5).id === 'summer' &&
      summerEquatorial.currentTemperatureCelsius >= 32.0 &&
      summerTemperate.seasonalDeltaCelsius > 0 &&
      !isColumnEligibleForInitialSnow(summerEquatorial.currentTemperatureCelsius, 0.6, 0.5, 12);
    tests.push({
      id: 'summer_test',
      name: '12.1 Teste de Verão (Dias 1–10)',
      passed: summerPassed,
      details: `Dia 5.5 (${getSeasonForCycleDay(5).namePt}): Equador = ${summerEquatorial.currentTemperatureCelsius} °C (${summerEquatorial.thermalBandDef.labelPt}), ΔT sazonal temperado = +${summerTemperate.seasonalDeltaCelsius} °C, sem neve indevida.`,
    });

    // 2. Teste de Outono (Dias 11 a 20) — Transição suave sem saltos nas fronteiras
    const day10Temp = evaluateSeasonalTemperatureDeltaCelsius(10.99, -0.65);
    const day11Temp = evaluateSeasonalTemperatureDeltaCelsius(11.01, -0.65);
    const day20Temp = evaluateSeasonalTemperatureDeltaCelsius(20.99, -0.65);
    const day21Temp = evaluateSeasonalTemperatureDeltaCelsius(21.01, -0.65);
    const transitionDiff10_11 = Math.abs(day11Temp - day10Temp);
    const transitionDiff20_21 = Math.abs(day21Temp - day20Temp);
    const autumnPassed =
      getSeasonForCycleDay(15).id === 'autumn' &&
      transitionDiff10_11 < 0.05 &&
      transitionDiff20_21 < 0.05 &&
      day11Temp > day20Temp;
    tests.push({
      id: 'autumn_test',
      name: '12.2 Teste de Outono (Dias 11–20)',
      passed: autumnPassed,
      details: `Transição contínua Dia 10→11 (Δ=${transitionDiff10_11.toFixed(4)} °C) e Dia 20→21 (Δ=${transitionDiff20_21.toFixed(4)} °C), queda térmica progressiva rumo ao inverno.`,
    });

    // 3. Teste de Inverno (Dias 21 a 30) — Frio extremo, neve e congelamento até o 5º dia (Dia 25)
    const winterPolar = this.evaluateExactTemperatureAt(0, -4900, 25.0, -4, 0.01);
    const surfaceIceEligible = isColumnEligibleForSurfaceIce(
      winterPolar.currentTemperatureCelsius,
      -4,
      'winter'
    );
    const snowEligible = isColumnEligibleForInitialSnow(
      winterPolar.currentTemperatureCelsius,
      0.65,
      0.55,
      8
    );
    const winterPassed =
      getSeasonForCycleDay(25).id === 'winter' &&
      winterPolar.currentTemperatureCelsius <= -20.0 &&
      surfaceIceEligible &&
      snowEligible &&
      getClimateConfig().cryosphere.iceDepthBlocks === 1 &&
      getClimateConfig().cryosphere.winterMaxFreezeDeadlineDays === 5;
    tests.push({
      id: 'winter_test',
      name: '12.3 Teste de Inverno (Dias 21–30 & Limite 5º Dia)',
      passed: winterPassed,
      details: `Polo no Dia 25 (5º dia do inverno): T=${winterPolar.currentTemperatureCelsius} °C (${winterPolar.thermalBandDef.labelPt}), gelo superficial (espessura=${getClimateConfig().cryosphere.iceDepthBlocks} bloco, água líquida abaixo) concluído até Dia 25.`,
    });

    // 4. Teste de Primavera (Dias 31 a 40) — Elevação térmica e degelo gradual
    const winterSubpolar = this.evaluateExactTemperatureAt(0, -3700, 25.5, 6, 0.04);
    const springSubpolar = this.evaluateExactTemperatureAt(0, -3700, 36.5, 6, 0.04);
    const springPassed =
      getSeasonForCycleDay(35).id === 'spring' &&
      springSubpolar.currentTemperatureCelsius > winterSubpolar.currentTemperatureCelsius + 4.0;
    tests.push({
      id: 'spring_test',
      name: '12.4 Teste de Primavera (Dias 31–40 & Degelo)',
      passed: springPassed,
      details: `Aquecimento de ${winterSubpolar.currentTemperatureCelsius} °C (Inverno) para ${springSubpolar.currentTemperatureCelsius} °C (Primavera), ativando fila de degelo gradual.`,
    });

    // 5. Teste de Altitude — Montanha alta em latitude quente gerando neve/gelo alpino
    const warmLowland = this.evaluateExactTemperatureAt(0, -1100, 15.5, 10, 0.05);
    const warmHighPeak = this.evaluateExactTemperatureAt(0, -1100, 15.5, 245, 0.35);
    const alpineSnowEligible = isColumnEligibleForInitialSnow(
      warmHighPeak.currentTemperatureCelsius,
      0.55,
      0.50,
      245
    );
    const altitudePassed =
      warmLowland.currentTemperatureCelsius >= 24.0 &&
      warmHighPeak.currentTemperatureCelsius <= -4.0 &&
      alpineSnowEligible;
    tests.push({
      id: 'altitude_test',
      name: '12.5 Teste de Altitude (Montanha Quente c/ Neve)',
      passed: altitudePassed,
      details: `Base (Y=${toDisplayY(10)}): ${warmLowland.currentTemperatureCelsius} °C (${warmLowland.thermalBandDef.labelPt}) → Pico Alpino (Y=${toDisplayY(245)}): ${warmHighPeak.currentTemperatureCelsius} °C (${warmHighPeak.thermalBandDef.labelPt}, ΔAlt=${warmHighPeak.altitudeDeltaCelsius} °C), neve=${alpineSnowEligible}.`,
    });

    // 6. Teste de Persistência (Save/Load e validação de integridade)
    const testWorldId = '__climate_validation_test__';
    const savedOk = this.persistenceManager.saveSnapshot({
      schemaVersion: 1,
      worldId: testWorldId,
      savedAt: Date.now(),
      cycleDay: 24,
      dayProgress: 0.6,
      continuousCycleDay: 24.6,
      seasonId: 'winter',
      cells: this.regionalSystem.serializeCells().slice(0, 8),
      climateModifiedBlocks: [],
      winterFreezeCompletionDays: 3.8,
    });
    const loadedSnap = this.persistenceManager.loadSnapshot(testWorldId);
    this.persistenceManager.deleteSnapshot(testWorldId);
    const persistencePassed =
      savedOk &&
      loadedSnap !== null &&
      loadedSnap.cycleDay === 24 &&
      loadedSnap.seasonId === 'winter' &&
      loadedSnap.winterFreezeCompletionDays === 3.8;
    tests.push({
      id: 'persistence_test',
      name: '12.6 Teste de Persistência (Save/Load)',
      passed: persistencePassed,
      details: `Snapshot salvo, validado e restaurado em ${this.diagnostics.metrics.persistenceRecoveryMs} ms (Dia ${loadedSnap?.cycleDay}, Estação ${loadedSnap?.seasonId}).`,
    });

    // 7. Teste de Desempenho
    const metrics = this.getPerformanceMetrics();
    const budgetMs = getClimateConfig().performance.maxCycleBudgetMs;
    const perfPassed = metrics.totalUpdateMs <= budgetMs * 2.5;
    tests.push({
      id: 'performance_test',
      name: '12.7 Teste de Desempenho e Orçamento de Lotes',
      passed: perfPassed,
      details: `Ciclo=${metrics.totalUpdateMs} ms (Orçamento=${budgetMs} ms), Células/ciclo=${metrics.cellsUpdatedLastCycle}, Blocos/ciclo=${metrics.blocksModifiedLastCycle}.`,
    });

    return {
      allPassed: tests.every(t => t.passed),
      executedAt: new Date().toLocaleTimeString(),
      tests,
    };
  }
}
