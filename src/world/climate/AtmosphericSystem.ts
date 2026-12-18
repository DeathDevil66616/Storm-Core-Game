/**
 * SISTEMA ATMOSFÉRICO GLOBAL E REGIONAL (SEÇÃO 3.3 & SEÇÃO 8)
 *
 * Responsável por:
 * - Formação e manutenção de nuvens.
 * - Distribuição e transporte simplificado de umidade.
 * - Consumo e reposição de nuvens durante precipitação.
 * - Decisão entre chuva, neve (T <= 0 °C) ou ausência de precipitação.
 * - Persistência de nebulosidade e queda de neve em regiões extremamente frias (<= -20 °C).
 */

import { getClimateConfig, GlobalSeasonId } from './ClimateConfig';
import { RegionalClimateCell, RegionalClimateSystem } from './RegionalClimateSystem';
import { WeatherSystem, WEATHER_WIND_DIR_X, WEATHER_WIND_DIR_Z } from '../WeatherSystem';

export type PrecipitationType = 'none' | 'rain' | 'snow';

export interface LocalAtmosphericEvaluation {
  cloudCoverage: number;
  cloudVolume: number;
  humidity: number;
  precipitationIntensity: number;
  precipitationType: PrecipitationType;
  isSnowing: boolean;
  isRaining: boolean;
}

export class AtmosphericSystem {
  /**
   * Atualiza a atmosfera (umidade, formação/consumo de nuvens e precipitação) para o lote
   * de células climáticas processado no ciclo atual.
   */
  public updateCellsAtmosphere(
    cells: RegionalClimateCell[],
    regionalSystem: RegionalClimateSystem,
    dtSeconds: number,
    seasonId: GlobalSeasonId,
    continuousCycleDay: number
  ): void {
    const cfg = getClimateConfig();
    const atmCfg = cfg.atmosphere;
    const tempCfg = cfg.temperature;

    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];

      // 1. Transporte simplificado de umidade da célula barlavento (upwind)
      const upwindCx = cell.cx - Math.round(WEATHER_WIND_DIR_X);
      const upwindCz = cell.cz - Math.round(WEATHER_WIND_DIR_Z);
      const upwindCell = regionalSystem.getCellIfPresent(upwindCx, upwindCz);

      if (upwindCell) {
        const advectedMoisture = (upwindCell.humidity - cell.humidity) * 0.08 * dtSeconds;
        // Sombra de chuva orográfica se a célula atual ou barlavento tiver forte relevo
        const rainShadowPenalty =
          upwindCell.averageAltitude > 85 ? atmCfg.mountainRainShadowStrength * 0.015 * dtSeconds : 0;
        cell.humidity = Math.max(0.05, Math.min(0.98, cell.humidity + advectedMoisture - rainShadowPenalty));
      }

      // 2. Reposição natural de umidade (oceânica, terrestre ou polar)
      const isExtremelyCold = cell.currentTemperatureCelsius <= tempCfg.extremelyColdMaxCelsius;
      const isVeryCold = cell.currentTemperatureCelsius <= tempCfg.veryColdMaxCelsius;

      let replenishRate = cell.isOceanCell
        ? atmCfg.oceanMoistureReplenishRate
        : atmCfg.landMoistureReplenishRate + cell.oceanInfluence * 0.018;

      if (isExtremelyCold) {
        replenishRate = Math.max(replenishRate, atmCfg.polarPersistentSnowReplenishRate);
      }

      // Sazonalidade na umidade (Inverno e Primavera têm leve reforço de nebulosidade fria/úmida)
      const seasonMoistureBias =
        seasonId === 'winter' ? 1.15 : seasonId === 'spring' ? 1.08 : seasonId === 'summer' ? 0.95 : 1.0;

      // 3. Consumo versus reposição de volume de nuvens (Seção 8.1)
      const isPrecipitating = cell.cloudVolume >= atmCfg.precipitationCloudVolumeThreshold;

      if (isPrecipitating) {
        // Durante precipitação, as nuvens consomem parte do seu volume, mas recebem reposição
        // Em regiões extremamente frias (<= -20 °C), a reposição equilibra o consumo para manter nevascas frequentes
        const netConsumption = isExtremelyCold
          ? Math.max(0.0, (atmCfg.cloudConsumptionPerRainSecond * 0.45 - replenishRate * 0.65) * dtSeconds)
          : (atmCfg.cloudConsumptionPerRainSecond - replenishRate * 0.45) * dtSeconds;

        cell.cloudVolume = Math.max(0.12, cell.cloudVolume - netConsumption);
      } else {
        // Sem precipitação ativa, a evaporação e o transporte formam novas nuvens gradualmente
        const formation =
          replenishRate *
          seasonMoistureBias *
          (0.5 + cell.humidity * 0.8) *
          dtSeconds;
        cell.cloudVolume = Math.min(0.96, cell.cloudVolume + formation);
      }

      // 4. Regra de Persistência Polar (Seção 6 & Seção 8.2):
      // Regiões extremamente frias (<= -20 °C) mantêm cobertura de nuvens e queda de neve persistente
      if (isExtremelyCold) {
        const minPolarCloud =
          seasonId === 'winter'
            ? atmCfg.polarMinimumCloudVolumeInWinter
            : atmCfg.polarMinimumCloudVolumeInWinter * 0.9;
        if (cell.cloudVolume < minPolarCloud) {
          cell.cloudVolume = minPolarCloud;
        }
      } else if (isVeryCold && seasonId === 'winter') {
        const minWinterColdCloud = atmCfg.precipitationCloudVolumeThreshold + 0.04;
        if (cell.cloudVolume < minWinterColdCloud && cell.humidity >= 0.25) {
          cell.cloudVolume = minWinterColdCloud;
        }
      }

      // 5. Atualiza cobertura visual de nuvens e intensidade de precipitação da célula
      cell.cloudCoverage = Math.max(
        0.08,
        Math.min(0.96, cell.cloudVolume * 0.88 + cell.humidity * 0.12)
      );

      if (cell.cloudVolume >= atmCfg.precipitationCloudVolumeThreshold) {
        const excess =
          (cell.cloudVolume - atmCfg.precipitationCloudVolumeThreshold) /
          Math.max(0.05, 1.0 - atmCfg.precipitationCloudVolumeThreshold);
        cell.precipitationIntensity = Math.max(
          isExtremelyCold ? 0.45 : 0.2,
          Math.min(1.0, excess * 1.35)
        );

        // Se a temperatura local for <= 0 °C, acumula neve gradualmente na célula
        if (cell.currentTemperatureCelsius <= atmCfg.snowPrecipitationMaxCelsius) {
          cell.snowAccumulationLevel = Math.min(
            1.0,
            cell.snowAccumulationLevel + cell.precipitationIntensity * 0.025 * dtSeconds
          );
        }
      } else {
        cell.precipitationIntensity = Math.max(0.0, cell.precipitationIntensity - dtSeconds * 0.08);
      }
    }
  }

  /**
   * Avalia a decisão entre chuva, neve ou ausência de precipitação para uma coordenada (wx, wz)
   * e temperatura local em °C, combinando o estado regional interpolado e o WeatherSystem visual.
   */
  public evaluateLocalAtmosphere(
    wx: number,
    wz: number,
    localTemperatureCelsius: number,
    regionalSystem: RegionalClimateSystem,
    continuousCycleDay: number
  ): LocalAtmosphericEvaluation {
    const cfg = getClimateConfig();
    const regional = regionalSystem.sampleBilinearRegionalState(wx, wz, continuousCycleDay);
    const weather = WeatherSystem.getInstance();

    // Combina precipitação do WeatherSystem e precipitação regional persistente (ex: polos <= -20 °C)
    const isPolarSnowZone = localTemperatureCelsius <= cfg.temperature.extremelyColdMaxCelsius;
    const effectivePrecipIntensity = Math.max(
      weather.rainIntensity,
      isPolarSnowZone ? Math.max(0.55, regional.precipitationIntensity) : regional.precipitationIntensity * 0.75
    );

    const hasPrecipitation =
      weather.isRaining ||
      weather.rainIntensity > 0.05 ||
      effectivePrecipIntensity >= 0.25;

    let precipitationType: PrecipitationType = 'none';
    if (hasPrecipitation) {
      precipitationType =
        localTemperatureCelsius <= cfg.atmosphere.snowPrecipitationMaxCelsius
          ? 'snow'
          : 'rain';
    }

    return {
      cloudCoverage: Math.max(regional.cloudCoverage, 1.0 - weather.overheadCoverage),
      cloudVolume: regional.cloudVolume,
      humidity: regional.humidity,
      precipitationIntensity: hasPrecipitation ? Math.max(0.25, effectivePrecipIntensity) : 0.0,
      precipitationType,
      isSnowing: precipitationType === 'snow',
      isRaining: precipitationType === 'rain',
    };
  }
}
