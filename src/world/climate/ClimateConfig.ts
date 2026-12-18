/**
 * CONFIGURAÇÃO CENTRALIZADA DO SISTEMA CLIMÁTICO GLOBAL (SEÇÃO 11 & SEÇÃO 4.4 & SEÇÃO 5)
 *
 * Centraliza todos os parâmetros ajustáveis do calendário sazonal global de 40 dias,
 * faixas térmicas em graus Celsius simulados, resfriamento por altitude, umidade,
 * formação de nuvens, precipitação, neve inicial, congelamento superficial da água,
 * degelo gradual e limites de processamento em lotes.
 */

export type GlobalSeasonId = 'summer' | 'autumn' | 'winter' | 'spring';

export type ThermalBandId =
  | 'EXTREMELY_COLD'
  | 'VERY_COLD'
  | 'COLD'
  | 'COOL'
  | 'TEMPERATE'
  | 'HOT'
  | 'VERY_HOT'
  | 'EXTREMELY_HOT';

export interface ThermalBandDefinition {
  id: ThermalBandId;
  legacyZoneName:
    | 'EXTREMELY COLD'
    | 'VERY COLD'
    | 'COLD'
    | 'MILD'
    | 'WARM'
    | 'HOT'
    | 'VERY HOT'
    | 'EXTREMELY HOT';
  labelPt: string;
  minCelsius: number;
  maxCelsius: number;
}

export interface SeasonCalendarDefinition {
  id: GlobalSeasonId;
  namePt: string;
  startDay: number; // 1-indexed inclusive
  endDay: number;   // 1-indexed inclusive
  peakDay: number;  // Day of peak thermal influence
  thermalOffsetCelsius: number; // Base seasonal delta in °C
}

export interface ClimateSystemConfiguration {
  version: number;

  // 1. Calendário Sazonal Global (Seção 5)
  calendar: {
    cycleLengthDays: number;
    seasons: Record<GlobalSeasonId, SeasonCalendarDefinition>;
    maxSeasonalDeltaCelsius: number;
    polarSeasonalAmplification: number;
    equatorialSeasonalDamping: number;
  };

  // 2. Temperatura Global e Local em °C Simulados (Seção 4)
  temperature: {
    minWorldCelsius: number;       // Extremidades polares (-32 °C base)
    maxWorldCelsius: number;       // Equador central (+42 °C base)
    freezingPointCelsius: number;  // 0 °C (limiar de neve/gelo)
    extremelyColdMaxCelsius: number; // <= -20 °C
    veryColdMaxCelsius: number;      // <= -5 °C
    coldMaxCelsius: number;          // <= 5 °C
    coolMaxCelsius: number;          // <= 15 °C
    temperateMaxCelsius: number;     // <= 24 °C
    hotMaxCelsius: number;           // <= 30 °C
    veryHotMaxCelsius: number;       // <= 38 °C
    // Resfriamento por altitude (Seção 4.2)
    lapseRateCelsiusPer100m: number; // Ex: -13.5 °C por 100 blocos de elevação
    alpineCoolingBoostAboveY: number; // Y a partir do qual o resfriamento alpino se intensifica
    maxAltitudeCoolingCelsius: number; // Limite seguro de resfriamento por altitude (-55 °C)
    // Moderação marítima e relevo (Seção 4.3)
    oceanNeutralCelsius: number;     // Temperatura neutra oceânica (~14 °C)
    oceanModerationStrength: number; // 0.22
    slopeCoolingMaxCelsius: number;  // -4.5 °C em encostas íngremes expostas
  };

  // 3. Atmosfera, Nuvens e Precipitação (Seção 3.3 & Seção 8)
  atmosphere: {
    baseCloudFormationThreshold: number;
    precipitationCloudVolumeThreshold: number;
    cloudConsumptionPerRainSecond: number;
    oceanMoistureReplenishRate: number;
    landMoistureReplenishRate: number;
    polarPersistentSnowReplenishRate: number;
    polarMinimumCloudVolumeInWinter: number;
    mountainRainShadowStrength: number;
    snowPrecipitationMaxCelsius: number; // Precipitação vira neve quando T_LOCAL <= 0 °C
  };

  // 4. Geração de Neve e Congelamento/Degelo da Água (Seções 6 & 7)
  cryosphere: {
    initialSnowMaxCelsius: number;       // <= -5 °C (com umidade) ou <= -20 °C contínuo
    persistentPolarSnowCelsius: number;  // <= -20 °C (Regiões extremamente frias)
    waterFreezeMaxCelsius: number;       // <= -20 °C para congelamento obrigatório de inverno
    coldWaterFreezeMaxCelsius: number;   // <= -8 °C para congelamento parcial em regiões muito frias
    winterMaxFreezeDeadlineDays: number; // Até o 5º dia do inverno (Dia 25 do ciclo)
    springThawMinCelsius: number;        // > -4 °C inicia degelo gradual na primavera
    springThawBaseRatePerDay: number;    // Fração base descongelada por dia de primavera
    iceDepthBlocks: number;              // 1 bloco (somente camada superficial)
  };

  // 5. Otimização, Células Climáticas e Limites de Filas (Seção 9)
  performance: {
    cellSizeBlocks: number;              // 64x64 blocos (alinhado com CHUNK_SIZE)
    updateIntervalSeconds: number;       // Intervalo entre ciclos climáticos (não roda a cada frame)
    maxCellsUpdatedPerCycle: number;     // Máximo de células regionais processadas por ciclo
    maxBlockOpsPerCycle: number;         // Máximo de alterações de blocos (neve/gelo/degelo) por ciclo
    maxQueueCapacity: number;            // Limite máximo de tarefas pendentes em fila
    maxCycleBudgetMs: number;            // Orçamento máximo de tempo de CPU por ciclo (ms)
    activeRadiusCells: number;           // Raio prioritário ao redor do jogador (em células)
    enableDiagnostics: boolean;
  };
}

export const THERMAL_BANDS: ReadonlyArray<ThermalBandDefinition> = [
  {
    id: 'EXTREMELY_COLD',
    legacyZoneName: 'EXTREMELY COLD',
    labelPt: 'Extremamente frio',
    minCelsius: -100,
    maxCelsius: -20,
  },
  {
    id: 'VERY_COLD',
    legacyZoneName: 'VERY COLD',
    labelPt: 'Muito frio',
    minCelsius: -20,
    maxCelsius: -5,
  },
  {
    id: 'COLD',
    legacyZoneName: 'COLD',
    labelPt: 'Frio',
    minCelsius: -5,
    maxCelsius: 5,
  },
  {
    id: 'COOL',
    legacyZoneName: 'MILD',
    labelPt: 'Fresco',
    minCelsius: 5,
    maxCelsius: 15,
  },
  {
    id: 'TEMPERATE',
    legacyZoneName: 'WARM',
    labelPt: 'Temperado',
    minCelsius: 15,
    maxCelsius: 24,
  },
  {
    id: 'HOT',
    legacyZoneName: 'HOT',
    labelPt: 'Quente',
    minCelsius: 24,
    maxCelsius: 30,
  },
  {
    id: 'VERY_HOT',
    legacyZoneName: 'VERY HOT',
    labelPt: 'Muito quente',
    minCelsius: 30,
    maxCelsius: 38,
  },
  {
    id: 'EXTREMELY_HOT',
    legacyZoneName: 'EXTREMELY HOT',
    labelPt: 'Extremamente quente',
    minCelsius: 38,
    maxCelsius: 100,
  },
];

export const DEFAULT_CLIMATE_CONFIG: ClimateSystemConfiguration = {
  version: 1,

  calendar: {
    cycleLengthDays: 40,
    seasons: {
      summer: {
        id: 'summer',
        namePt: 'Verão',
        startDay: 1,
        endDay: 10,
        peakDay: 5.5,
        thermalOffsetCelsius: 6.5,
      },
      autumn: {
        id: 'autumn',
        namePt: 'Outono',
        startDay: 11,
        endDay: 20,
        peakDay: 15.5,
        thermalOffsetCelsius: 0.0,
      },
      winter: {
        id: 'winter',
        namePt: 'Inverno',
        startDay: 21,
        endDay: 30,
        peakDay: 25.5,
        thermalOffsetCelsius: -8.5,
      },
      spring: {
        id: 'spring',
        namePt: 'Primavera',
        startDay: 31,
        endDay: 40,
        peakDay: 35.5,
        thermalOffsetCelsius: 0.0,
      },
    },
    maxSeasonalDeltaCelsius: 8.5,
    polarSeasonalAmplification: 1.15,
    equatorialSeasonalDamping: 0.35,
  },

  temperature: {
    minWorldCelsius: -32.0,
    maxWorldCelsius: 42.0,
    freezingPointCelsius: 0.0,
    extremelyColdMaxCelsius: -20.0,
    veryColdMaxCelsius: -5.0,
    coldMaxCelsius: 5.0,
    coolMaxCelsius: 15.0,
    temperateMaxCelsius: 24.0,
    hotMaxCelsius: 30.0,
    veryHotMaxCelsius: 38.0,
    lapseRateCelsiusPer100m: 14.5,
    alpineCoolingBoostAboveY: 85,
    maxAltitudeCoolingCelsius: 54.0,
    oceanNeutralCelsius: 14.0,
    oceanModerationStrength: 0.18,
    slopeCoolingMaxCelsius: 4.5,
  },

  atmosphere: {
    baseCloudFormationThreshold: 0.32,
    precipitationCloudVolumeThreshold: 0.48,
    cloudConsumptionPerRainSecond: 0.018,
    oceanMoistureReplenishRate: 0.035,
    landMoistureReplenishRate: 0.014,
    polarPersistentSnowReplenishRate: 0.042,
    polarMinimumCloudVolumeInWinter: 0.54,
    mountainRainShadowStrength: 0.68,
    snowPrecipitationMaxCelsius: 0.0,
  },

  cryosphere: {
    initialSnowMaxCelsius: -4.0,
    persistentPolarSnowCelsius: -20.0,
    waterFreezeMaxCelsius: -20.0,
    coldWaterFreezeMaxCelsius: -8.0,
    winterMaxFreezeDeadlineDays: 5,
    springThawMinCelsius: -18.0,
    springThawBaseRatePerDay: 0.25,
    iceDepthBlocks: 1,
  },

  performance: {
    cellSizeBlocks: 64,
    updateIntervalSeconds: 0.5,
    maxCellsUpdatedPerCycle: 32,
    maxBlockOpsPerCycle: 64,
    maxQueueCapacity: 8192,
    maxCycleBudgetMs: 4.0,
    activeRadiusCells: 6,
    enableDiagnostics: true,
  },
};

let activeClimateConfig: ClimateSystemConfiguration = structuredClone(DEFAULT_CLIMATE_CONFIG);

export function getClimateConfig(): ClimateSystemConfiguration {
  return activeClimateConfig;
}

export function updateClimateConfig(
  overrides: Partial<ClimateSystemConfiguration>
): ClimateSystemConfiguration {
  activeClimateConfig = {
    ...activeClimateConfig,
    ...overrides,
    calendar: { ...activeClimateConfig.calendar, ...(overrides.calendar || {}) },
    temperature: { ...activeClimateConfig.temperature, ...(overrides.temperature || {}) },
    atmosphere: { ...activeClimateConfig.atmosphere, ...(overrides.atmosphere || {}) },
    cryosphere: { ...activeClimateConfig.cryosphere, ...(overrides.cryosphere || {}) },
    performance: { ...activeClimateConfig.performance, ...(overrides.performance || {}) },
  };
  return activeClimateConfig;
}

export function resetClimateConfig(): ClimateSystemConfiguration {
  activeClimateConfig = structuredClone(DEFAULT_CLIMATE_CONFIG);
  return activeClimateConfig;
}

/**
 * Classifies a temperature in simulated degrees Celsius into the 8 authoritative thermal bands (Seção 4.4).
 */
export function classifyTemperatureCelsius(celsius: number): ThermalBandDefinition {
  const t = activeClimateConfig.temperature;
  if (celsius <= t.extremelyColdMaxCelsius) return THERMAL_BANDS[0]; // <= -20 °C
  if (celsius <= t.veryColdMaxCelsius) return THERMAL_BANDS[1];      // > -20 °C a -5 °C
  if (celsius <= t.coldMaxCelsius) return THERMAL_BANDS[2];          // > -5 °C a 5 °C
  if (celsius <= t.coolMaxCelsius) return THERMAL_BANDS[3];          // > 5 °C a 15 °C
  if (celsius <= t.temperateMaxCelsius) return THERMAL_BANDS[4];     // > 15 °C a 24 °C
  if (celsius <= t.hotMaxCelsius) return THERMAL_BANDS[5];           // > 24 °C a 30 °C
  if (celsius <= t.veryHotMaxCelsius) return THERMAL_BANDS[6];       // > 30 °C a 38 °C
  return THERMAL_BANDS[7];                                           // > 38 °C
}

/**
 * Piecewise linear mapping between simulated Celsius [-32 °C .. +44 °C] and engine normalized [0.0 .. 1.0]
 * so that the 8 Celsius thresholds (-20, -5, 5, 15, 24, 30, 38) align with the 8 normalized zone boundaries
 * (0.125, 0.25, 0.38, 0.50, 0.63, 0.75, 0.88).
 */
const CELSIUS_KNOTS = [-32, -20, -5, 5, 15, 24, 30, 38, 44];
const NORM_KNOTS = [0.02, 0.125, 0.25, 0.38, 0.50, 0.63, 0.75, 0.88, 0.98];

export function celsiusToNormalizedTemp(celsius: number): number {
  if (celsius <= CELSIUS_KNOTS[0]) return NORM_KNOTS[0];
  const last = CELSIUS_KNOTS.length - 1;
  if (celsius >= CELSIUS_KNOTS[last]) return NORM_KNOTS[last];

  for (let i = 0; i < last; i++) {
    const c0 = CELSIUS_KNOTS[i];
    const c1 = CELSIUS_KNOTS[i + 1];
    if (celsius >= c0 && celsius <= c1) {
      const frac = (celsius - c0) / (c1 - c0);
      return NORM_KNOTS[i] + frac * (NORM_KNOTS[i + 1] - NORM_KNOTS[i]);
    }
  }
  return 0.5;
}

export function normalizedTempToCelsius(norm: number): number {
  if (norm <= NORM_KNOTS[0]) return CELSIUS_KNOTS[0];
  const last = NORM_KNOTS.length - 1;
  if (norm >= NORM_KNOTS[last]) return CELSIUS_KNOTS[last];

  for (let i = 0; i < last; i++) {
    const n0 = NORM_KNOTS[i];
    const n1 = NORM_KNOTS[i + 1];
    if (norm >= n0 && norm <= n1) {
      const frac = (norm - n0) / (n1 - n0);
      return CELSIUS_KNOTS[i] + frac * (CELSIUS_KNOTS[i + 1] - CELSIUS_KNOTS[i]);
    }
  }
  return 15.0;
}

/**
 * Resolves the active GlobalSeasonId for a given 1-indexed cycle day (1..40).
 * Days 1-10: Verão (summer)
 * Days 11-20: Outono (autumn)
 * Days 21-30: Inverno (winter)
 * Days 31-40: Primavera (spring)
 */
export function getSeasonForCycleDay(cycleDay: number): SeasonCalendarDefinition {
  const cfg = activeClimateConfig.calendar;
  const wrappedDay = ((((Math.floor(cycleDay) - 1) % cfg.cycleLengthDays) + cfg.cycleLengthDays) % cfg.cycleLengthDays) + 1;

  if (wrappedDay >= 1 && wrappedDay <= 10) return cfg.seasons.summer;
  if (wrappedDay >= 11 && wrappedDay <= 20) return cfg.seasons.autumn;
  if (wrappedDay >= 21 && wrappedDay <= 30) return cfg.seasons.winter;
  return cfg.seasons.spring;
}

/**
 * Computes a smooth, continuous seasonal temperature delta (in °C) for any continuous cycle position
 * (where continuousDay is in [1.0 .. 41.0), i.e., cycleDay + dayProgress).
 *
 * Guarantees:
 * - Zero abrupt jumps at season boundaries (days 10->11, 20->21, 30->31, 40->1).
 * - Peaks smoothly in mid-Summer (+ΔT around Day 5.5) and mid-Winter (-ΔT around Day 25.5),
 *   passing smoothly through 0 °C in mid-Autumn (Day 15.5) and mid-Spring (Day 35.5).
 * - Modulated by latitude so polar/temperate regions experience fuller seasonal swings while
 *   equatorial regions remain thermally stable without losing their geographic identity.
 */
export function evaluateSeasonalTemperatureDeltaCelsius(
  continuousCycleDay: number,
  latitudeNormalized: number
): number {
  const cfg = activeClimateConfig.calendar;
  const cycleLen = cfg.cycleLengthDays; // 40
  // Phase 0 at Day 5.5 (mid-Summer peak = cos(0) = +1.0)
  // Phase PI/2 at Day 15.5 (mid-Autumn = cos(PI/2) = 0.0)
  // Phase PI at Day 25.5 (mid-Winter trough = cos(PI) = -1.0)
  // Phase 3PI/2 at Day 35.5 (mid-Spring = cos(3PI/2) = 0.0)
  const phase = ((continuousCycleDay - 5.5) / cycleLen) * Math.PI * 2.0;
  const wave = Math.cos(phase);

  // North (-1.0) and Center-North experience full 4-season contrast; South (+1.0) is damped
  const seasonalFactor = Math.max(0.0, Math.min(1.0, (0.65 - latitudeNormalized) / 1.45));
  const latMod =
    cfg.equatorialSeasonalDamping +
    (cfg.polarSeasonalAmplification - cfg.equatorialSeasonalDamping) *
      Math.sin(seasonalFactor * Math.PI * 0.5);

  // Asymmetric summer/winter amplitude (e.g. +6.5 °C in summer, -8.5 °C in winter)
  const baseAmp =
    wave >= 0
      ? cfg.seasons.summer.thermalOffsetCelsius
      : Math.abs(cfg.seasons.winter.thermalOffsetCelsius);

  return wave * baseAmp * latMod;
}
