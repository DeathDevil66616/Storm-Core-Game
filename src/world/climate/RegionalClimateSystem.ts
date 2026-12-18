/**
 * SISTEMA CLIMÁTICO REGIONAL (SEÇÃO 3.2)
 *
 * Responsável pelas condições climáticas de cada célula regional (64x64 blocos),
 * com atualização distribuída em lotes (ring-priority ao redor do jogador) e
 * interpolação bilinear contínua para evitar fronteiras quadradas abruptas.
 */

import * as THREE from 'three';
import {
  ThermalBandId,
  classifyTemperatureCelsius,
  evaluateSeasonalTemperatureDeltaCelsius,
  getClimateConfig,
  normalizedTempToCelsius,
} from './ClimateConfig';
import {
  WORLD_HALF_SIZE,
  calculateLatitudinalBaseTemperature,
  calculatePhysicalTerrainHeight,
  getContinentalElevation,
  getGlobalGeography,
} from '../climate';
import { getWorldGenerationConfig } from '../WorldSettings';
import { sampleKingdomFieldAt } from '../OverworldKingdoms';

const _scratchFrustum = new THREE.Frustum();
const _scratchProjMatrix = new THREE.Matrix4();
const _scratchBox = new THREE.Box3();

export interface RegionalClimateCell {
  key: string;
  cx: number;
  cz: number;
  centerX: number;
  centerZ: number;
  latitudeNormalized: number;
  baseTemperatureCelsius: number;
  geographicTemperatureCelsius: number;
  currentTemperatureCelsius: number;
  altitudeDeltaCelsius: number;
  reliefAndOceanDeltaCelsius: number;
  seasonalDeltaCelsius: number;
  thermalBand: ThermalBandId;
  averageAltitude: number;
  reliefFactor: number;
  humidity: number;
  precipitationIntensity: number;
  cloudCoverage: number;
  cloudVolume: number;
  oceanInfluence: number;
  isOceanCell: boolean;
  snowAccumulationLevel: number; // 0.0 .. 1.0
  frozenWaterRatio: number;      // 0.0 .. 1.0 (progresso do congelamento superficial de inverno)
  lastSimulatedCycleDay: number;
  lastUpdatedTimestamp: number;
}

export interface SerializedRegionalCell {
  cx: number;
  cz: number;
  tBase: number;
  tGeo: number;
  tCur: number;
  alt: number;
  hum: number;
  precip: number;
  cloudCov: number;
  cloudVol: number;
  snowAcc: number;
  frozenRatio: number;
  lastDay: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class RegionalClimateSystem {
  private cells: Map<string, RegionalClimateCell> = new Map();
  private updateCursorIndex: number = 0;
  private priorityKeysBuffer: string[] = [];

  public getCellCount(): number {
    return this.cells.size;
  }

  public getAllCells(): IterableIterator<RegionalClimateCell> {
    return this.cells.values();
  }

  public clear(): void {
    this.cells.clear();
    this.updateCursorIndex = 0;
    this.priorityKeysBuffer = [];
  }

  public getCellKey(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  public getOrCreateCell(
    cx: number,
    cz: number,
    continuousCycleDay: number
  ): RegionalClimateCell {
    const key = `${cx},${cz}`;
    let cell = this.cells.get(key);
    if (cell) return cell;

    cell = this.initializeCell(cx, cz, continuousCycleDay);
    this.cells.set(key, cell);
    return cell;
  }

  public getCellIfPresent(cx: number, cz: number): RegionalClimateCell | undefined {
    return this.cells.get(`${cx},${cz}`);
  }

  /**
   * Inicializa uma célula climática regional amostrando 5 pontos estratégicos do chunk (centro + 4 quadrantes)
   * para obter altitude média, relevo, influência oceânica e temperatura regional representativa.
   */
  private initializeCell(
    cx: number,
    cz: number,
    continuousCycleDay: number
  ): RegionalClimateCell {
    const cfg = getClimateConfig();
    const cellSize = cfg.performance.cellSizeBlocks;
    const centerX = cx * cellSize + cellSize * 0.5;
    const centerZ = cz * cellSize + cellSize * 0.5;

    const genConfig = getWorldGenerationConfig();
    const climateScale = genConfig.geographicParams.climateScaleFactor || 1.0;
    const clampedZ = Math.max(-WORLD_HALF_SIZE, Math.min(WORLD_HALF_SIZE, centerZ * climateScale));
    const latitudeNormalized = clampedZ / WORLD_HALF_SIZE;

    // Amostragem de 5 pontos (centro + 4 sub-quadrantes) para média regional suave
    const offsets = [
      [0, 0],
      [-16, -16],
      [16, -16],
      [-16, 16],
      [16, 16],
    ];

    let sumHeight = 0;
    let sumSlope = 0;
    let sumOceanInf = 0;
    let oceanPoints = 0;

    for (let i = 0; i < offsets.length; i++) {
      const sx = centerX + offsets[i][0];
      const sz = centerZ + offsets[i][1];
      const geo = getGlobalGeography(sx, sz);
      const h = calculatePhysicalTerrainHeight(sx, sz, geo);
      const { slope } = getContinentalElevation(sx, sz, h, undefined, geo);
      const oceanInf = geo.isOcean ? 1.0 : Math.max(0, 1.0 - geo.inlandDistance / 0.25);

      sumHeight += h;
      sumSlope += slope;
      sumOceanInf += oceanInf;
      if (geo.isOcean || h < 0) oceanPoints++;
    }

    const averageAltitude = sumHeight / offsets.length;
    const reliefFactor = sumSlope / offsets.length;
    const oceanInfluence = sumOceanInf / offsets.length;
    const isOceanCell = oceanPoints >= 2;

    // Temperatura-base latitudinal e regional em °C
    const kingdomField = sampleKingdomFieldAt(centerX, centerZ);
    const baseNorm = calculateLatitudinalBaseTemperature(latitudeNormalized);
    const baseTemperatureCelsius = Math.max(
      -35.0,
      Math.min(44.0, normalizedTempToCelsius(baseNorm) + kingdomField.tempOffsetCelsius)
    );

    // Resfriamento por altitude (Seção 4.2)
    const positiveAlt = Math.max(0, averageAltitude);
    let altitudeDeltaCelsius = -(positiveAlt / 100.0) * cfg.temperature.lapseRateCelsiusPer100m;
    if (positiveAlt > cfg.temperature.alpineCoolingBoostAboveY) {
      const extraAlpine = positiveAlt - cfg.temperature.alpineCoolingBoostAboveY;
      altitudeDeltaCelsius -= (extraAlpine / 100.0) * (cfg.temperature.lapseRateCelsiusPer100m * 0.45);
    }
    altitudeDeltaCelsius = Math.max(-cfg.temperature.maxAltitudeCoolingCelsius, altitudeDeltaCelsius);

    // Moderação oceânica e resfriamento de encosta (Seção 4.3)
    const maritimeDelta =
      (cfg.temperature.oceanNeutralCelsius - baseTemperatureCelsius) *
      oceanInfluence *
      cfg.temperature.oceanModerationStrength;
    const slopeDelta = -reliefFactor * cfg.temperature.slopeCoolingMaxCelsius;
    const reliefAndOceanDeltaCelsius = maritimeDelta + slopeDelta;

    const geographicTemperatureCelsius = Math.max(
      -45.0,
      Math.min(48.0, baseTemperatureCelsius + altitudeDeltaCelsius + reliefAndOceanDeltaCelsius)
    );

    const seasonalDeltaCelsius = evaluateSeasonalTemperatureDeltaCelsius(
      continuousCycleDay,
      latitudeNormalized
    );
    const currentTemperatureCelsius = Math.max(
      -50.0,
      Math.min(50.0, geographicTemperatureCelsius + seasonalDeltaCelsius)
    );

    const thermalBand = classifyTemperatureCelsius(currentTemperatureCelsius).id;

    // Umidade e nebulosidade inicial coerentes com geografia, latitude e território continental
    const baseHumidity = Math.max(
      0.06,
      Math.min(
        0.96,
        0.42 + oceanInfluence * 0.34 + kingdomField.humidityBias - reliefFactor * 0.10
      )
    );

    const isExtremelyCold = currentTemperatureCelsius <= cfg.temperature.extremelyColdMaxCelsius;
    const initialCloudVolume = isExtremelyCold
      ? Math.max(0.56, baseHumidity * 0.85)
      : Math.max(0.15, Math.min(0.95, baseHumidity * 0.78));
    const initialCloudCoverage = Math.max(0.1, Math.min(0.95, initialCloudVolume * 0.92));

    const initialSnowAcc =
      currentTemperatureCelsius <= cfg.cryosphere.persistentPolarSnowCelsius
        ? 1.0
        : currentTemperatureCelsius <= cfg.cryosphere.initialSnowMaxCelsius && baseHumidity >= 0.25
        ? 0.65
        : 0.0;

    const initialFrozenRatio =
      currentTemperatureCelsius <= cfg.cryosphere.waterFreezeMaxCelsius ? 1.0 : 0.0;

    return {
      key: `${cx},${cz}`,
      cx,
      cz,
      centerX,
      centerZ,
      latitudeNormalized,
      baseTemperatureCelsius,
      geographicTemperatureCelsius,
      currentTemperatureCelsius,
      altitudeDeltaCelsius,
      reliefAndOceanDeltaCelsius,
      seasonalDeltaCelsius,
      thermalBand,
      averageAltitude,
      reliefFactor,
      humidity: baseHumidity,
      precipitationIntensity: isExtremelyCold ? 0.42 : 0.0,
      cloudCoverage: initialCloudCoverage,
      cloudVolume: initialCloudVolume,
      oceanInfluence,
      isOceanCell,
      snowAccumulationLevel: initialSnowAcc,
      frozenWaterRatio: initialFrozenRatio,
      lastSimulatedCycleDay: continuousCycleDay,
      lastUpdatedTimestamp: Date.now(),
    };
  }

  /**
   * Atualiza um lote limitado de células climáticas ao redor do jogador (Seção 3.2 & Seção 9).
   * Aplica culling por frustum da câmera para garantir que apenas células visíveis ou próximas processem dados.
   */
  public updateActiveCellsBatch(
    playerX: number,
    playerZ: number,
    continuousCycleDay: number,
    maxCellsThisCycle: number,
    camera?: THREE.Camera
  ): RegionalClimateCell[] {
    const cfg = getClimateConfig();
    const cellSize = cfg.performance.cellSizeBlocks;
    const radius = cfg.performance.activeRadiusCells;
    const centerCx = Math.floor(playerX / cellSize);
    const centerCz = Math.floor(playerZ / cellSize);

    let useFrustum = false;
    if (camera) {
      _scratchProjMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      _scratchFrustum.setFromProjectionMatrix(_scratchProjMatrix);
      useFrustum = true;
    }

    // Garante que as células no raio ativo existam na lista de atualização
    this.priorityKeysBuffer.length = 0;
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dz * dz > radius * radius + 2) continue;
        const cx = centerCx + dx;
        const cz = centerCz + dz;

        // Culling espacial por Frustum da Câmera (mantém sempre vivas células num raio imediato de 2 blocos ao redor do jogador)
        const isImmediateNear = Math.abs(dx) <= 2 && Math.abs(dz) <= 2;
        if (!isImmediateNear && useFrustum) {
          _scratchBox.min.set(cx * cellSize, -64, cz * cellSize);
          _scratchBox.max.set((cx + 1) * cellSize, 320, (cz + 1) * cellSize);
          if (!_scratchFrustum.intersectsBox(_scratchBox)) {
            continue; // Culled by camera frustum!
          }
        }

        const cell = this.getOrCreateCell(cx, cz, continuousCycleDay);
        this.priorityKeysBuffer.push(cell.key);
      }
    }

    const totalCandidates = this.priorityKeysBuffer.length;
    if (totalCandidates === 0) return [];

    const countToProcess = Math.min(maxCellsThisCycle, totalCandidates);
    const updatedCells: RegionalClimateCell[] = [];

    for (let i = 0; i < countToProcess; i++) {
      const idx = (this.updateCursorIndex + i) % totalCandidates;
      const key = this.priorityKeysBuffer[idx];
      const cell = this.cells.get(key);
      if (!cell) continue;

      this.recomputeCellThermalState(cell, continuousCycleDay);
      updatedCells.push(cell);
    }

    this.updateCursorIndex = (this.updateCursorIndex + countToProcess) % totalCandidates;
    return updatedCells;
  }

  public recomputeCellThermalState(
    cell: RegionalClimateCell,
    continuousCycleDay: number
  ): void {
    const cfg = getClimateConfig();
    const seasonalDelta = evaluateSeasonalTemperatureDeltaCelsius(
      continuousCycleDay,
      cell.latitudeNormalized
    );
    cell.seasonalDeltaCelsius = seasonalDelta;
    cell.currentTemperatureCelsius = Math.max(
      -50.0,
      Math.min(50.0, cell.geographicTemperatureCelsius + seasonalDelta)
    );
    cell.thermalBand = classifyTemperatureCelsius(cell.currentTemperatureCelsius).id;

    // Evolução contínua de congelamento/degelo na célula (para catch-up e diagnóstico)
    const elapsedDays = Math.max(0, continuousCycleDay - cell.lastSimulatedCycleDay);
    if (elapsedDays > 0) {
      const wrappedDay = ((((Math.floor(continuousCycleDay) - 1) % 40) + 40) % 40) + 1;
      const isWinter = wrappedDay >= 21 && wrappedDay <= 30;
      const isSpring = wrappedDay >= 31 && wrappedDay <= 40;

      if (cell.currentTemperatureCelsius <= cfg.cryosphere.waterFreezeMaxCelsius) {
        // No inverno em regiões <= -20 °C, atinge 100% em no máximo 5 dias (Dia 25)
        const freezeRatePerDay = 1.0 / Math.max(1, cfg.cryosphere.winterMaxFreezeDeadlineDays);
        cell.frozenWaterRatio = Math.min(1.0, cell.frozenWaterRatio + elapsedDays * freezeRatePerDay * 1.15);
      } else if (isWinter && cell.currentTemperatureCelsius <= cfg.cryosphere.coldWaterFreezeMaxCelsius) {
        cell.frozenWaterRatio = Math.min(0.85, cell.frozenWaterRatio + elapsedDays * 0.14);
      } else if (
        (isSpring || cell.currentTemperatureCelsius > cfg.cryosphere.springThawMinCelsius) &&
        cell.currentTemperatureCelsius > -2.5
      ) {
        const thawWarmthBoost = Math.max(0.2, (cell.currentTemperatureCelsius + 4.0) / 12.0);
        const thawDelta = elapsedDays * cfg.cryosphere.springThawBaseRatePerDay * thawWarmthBoost;
        cell.frozenWaterRatio = Math.max(0.0, cell.frozenWaterRatio - thawDelta);
        cell.snowAccumulationLevel = Math.max(0.0, cell.snowAccumulationLevel - thawDelta * 0.85);
      }

      cell.lastSimulatedCycleDay = continuousCycleDay;
    }

    cell.lastUpdatedTimestamp = Date.now();
  }

  /**
   * Interpolação bilinear contínua entre as 4 células climáticas vizinhas para qualquer coordenada (wx, wz).
   * Evita qualquer transição em blocos quadrados entre células de 64x64.
   */
  public sampleBilinearRegionalState(
    wx: number,
    wz: number,
    continuousCycleDay: number
  ): {
    cloudCoverage: number;
    cloudVolume: number;
    humidity: number;
    precipitationIntensity: number;
    snowAccumulationLevel: number;
    frozenWaterRatio: number;
    regionalTempCelsius: number;
  } {
    const cellSize = getClimateConfig().performance.cellSizeBlocks;
    // Coordenada contínua no espaço de centros de células (centro em cx + 0.5)
    const fx = wx / cellSize - 0.5;
    const fz = wz / cellSize - 0.5;

    const cx0 = Math.floor(fx);
    const cz0 = Math.floor(fz);
    const tx = fx - cx0;
    const tz = fz - cz0;

    const c00 = this.getOrCreateCell(cx0, cz0, continuousCycleDay);
    const c10 = this.getOrCreateCell(cx0 + 1, cz0, continuousCycleDay);
    const c01 = this.getOrCreateCell(cx0, cz0 + 1, continuousCycleDay);
    const c11 = this.getOrCreateCell(cx0 + 1, cz0 + 1, continuousCycleDay);

    const bilerp = (v00: number, v10: number, v01: number, v11: number) =>
      lerp(lerp(v00, v10, tx), lerp(v01, v11, tx), tz);

    return {
      cloudCoverage: bilerp(c00.cloudCoverage, c10.cloudCoverage, c01.cloudCoverage, c11.cloudCoverage),
      cloudVolume: bilerp(c00.cloudVolume, c10.cloudVolume, c01.cloudVolume, c11.cloudVolume),
      humidity: bilerp(c00.humidity, c10.humidity, c01.humidity, c11.humidity),
      precipitationIntensity: bilerp(
        c00.precipitationIntensity,
        c10.precipitationIntensity,
        c01.precipitationIntensity,
        c11.precipitationIntensity
      ),
      snowAccumulationLevel: bilerp(
        c00.snowAccumulationLevel,
        c10.snowAccumulationLevel,
        c01.snowAccumulationLevel,
        c11.snowAccumulationLevel
      ),
      frozenWaterRatio: bilerp(
        c00.frozenWaterRatio,
        c10.frozenWaterRatio,
        c01.frozenWaterRatio,
        c11.frozenWaterRatio
      ),
      regionalTempCelsius: bilerp(
        c00.currentTemperatureCelsius,
        c10.currentTemperatureCelsius,
        c01.currentTemperatureCelsius,
        c11.currentTemperatureCelsius
      ),
    };
  }

  public serializeCells(): SerializedRegionalCell[] {
    const out: SerializedRegionalCell[] = [];
    for (const c of this.cells.values()) {
      out.push({
        cx: c.cx,
        cz: c.cz,
        tBase: Math.round(c.baseTemperatureCelsius * 100) / 100,
        tGeo: Math.round(c.geographicTemperatureCelsius * 100) / 100,
        tCur: Math.round(c.currentTemperatureCelsius * 100) / 100,
        alt: Math.round(c.averageAltitude * 10) / 10,
        hum: Math.round(c.humidity * 1000) / 1000,
        precip: Math.round(c.precipitationIntensity * 1000) / 1000,
        cloudCov: Math.round(c.cloudCoverage * 1000) / 1000,
        cloudVol: Math.round(c.cloudVolume * 1000) / 1000,
        snowAcc: Math.round(c.snowAccumulationLevel * 1000) / 1000,
        frozenRatio: Math.round(c.frozenWaterRatio * 1000) / 1000,
        lastDay: Math.round(c.lastSimulatedCycleDay * 100) / 100,
      });
    }
    return out;
  }

  public deserializeCells(
    rows: SerializedRegionalCell[],
    currentContinuousCycleDay: number
  ): void {
    this.cells.clear();
    if (!Array.isArray(rows)) return;

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r || typeof r.cx !== 'number' || typeof r.cz !== 'number') continue;
      const cell = this.initializeCell(r.cx, r.cz, r.lastDay || currentContinuousCycleDay);
      if (typeof r.hum === 'number' && !isNaN(r.hum)) cell.humidity = Math.max(0, Math.min(1, r.hum));
      if (typeof r.precip === 'number' && !isNaN(r.precip)) cell.precipitationIntensity = Math.max(0, Math.min(1, r.precip));
      if (typeof r.cloudCov === 'number' && !isNaN(r.cloudCov)) cell.cloudCoverage = Math.max(0, Math.min(1, r.cloudCov));
      if (typeof r.cloudVol === 'number' && !isNaN(r.cloudVol)) cell.cloudVolume = Math.max(0, Math.min(1, r.cloudVol));
      if (typeof r.snowAcc === 'number' && !isNaN(r.snowAcc)) cell.snowAccumulationLevel = Math.max(0, Math.min(1, r.snowAcc));
      if (typeof r.frozenRatio === 'number' && !isNaN(r.frozenRatio)) cell.frozenWaterRatio = Math.max(0, Math.min(1, r.frozenRatio));
      cell.lastSimulatedCycleDay = typeof r.lastDay === 'number' ? r.lastDay : currentContinuousCycleDay;

      // Catch-up imediato se o dia avançou desde o salvamento
      this.recomputeCellThermalState(cell, currentContinuousCycleDay);
      this.cells.set(cell.key, cell);
    }
  }
}
