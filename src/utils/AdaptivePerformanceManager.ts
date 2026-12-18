/**
 * STORM CORE — ADAPTIVE WORLD RENDERING & PERFORMANCE ENGINE 2.0
 *
 * Classifies hardware bottlenecks independently across CPU, GPU, and Memory axes,
 * applying hysteresis-guarded adaptation to distant rendering first while preserving
 * near detail (LOD 1 / LOD 2), physics, simulation, and gameplay integrity.
 *
 * Metric honesty:
 * - Differentiates MEASURED hardware/profiler metrics vs ESTIMATED GPU heuristics vs UNAVAILABLE.
 * - Honors user toggle (`adaptiveQualityEnabled`) and `diagnostic` profile lock.
 */

import {
  PerformanceProfiler,
  GPU_TIMING_UNAVAILABLE,
  type PerformanceSnapshot,
} from './PerformanceProfiler';
import { DEVICE_PERF_PROFILE } from './deviceProfile';
import { NumericRingBuffer, computePercentilesFromRing, roundMetric } from './WebGLDiagnostics';

export type ExecutionProfileId = 'balanced' | 'diagnostic' | 'memory_saver' | 'high_load';

export interface ExecutionProfileDef {
  id: ExecutionProfileId;
  labelPt: string;
  descriptionPt: string;
  chunksPerFrameBudget: number;
  maxConcurrentTasks: number;
  baseMaxCachedChunks: number;
  baseMaxCachedBufferMb: number;
  baseEnvCacheLimit: number;
}

export const EXECUTION_PROFILES: Record<ExecutionProfileId, ExecutionProfileDef> = {
  balanced: {
    id: 'balanced',
    labelPt: 'Equilibrado',
    descriptionPt: 'Adaptação inteligente por CPU, GPU e memória preservando a qualidade próxima.',
    chunksPerFrameBudget: DEVICE_PERF_PROFILE.isMobile ? 3 : 4,
    maxConcurrentTasks: DEVICE_PERF_PROFILE.isMobile ? 3 : 4,
    baseMaxCachedChunks: DEVICE_PERF_PROFILE.isMobile ? 280 : 420,
    baseMaxCachedBufferMb: DEVICE_PERF_PROFILE.isMobile ? 192 : 288,
    baseEnvCacheLimit: DEVICE_PERF_PROFILE.isMobile ? 96 : 180,
  },
  diagnostic: {
    id: 'diagnostic',
    labelPt: 'Diagnóstico',
    descriptionPt: 'Instrumentação completa sem adaptação dinâmica (qualidade bloqueada).',
    chunksPerFrameBudget: 2,
    maxConcurrentTasks: 2,
    baseMaxCachedChunks: DEVICE_PERF_PROFILE.isMobile ? 280 : 400,
    baseMaxCachedBufferMb: DEVICE_PERF_PROFILE.isMobile ? 192 : 256,
    baseEnvCacheLimit: DEVICE_PERF_PROFILE.isMobile ? 96 : 180,
  },
  memory_saver: {
    id: 'memory_saver',
    labelPt: 'Economia',
    descriptionPt: 'Limites de cache reduzidos e corte proativo de memória distante.',
    chunksPerFrameBudget: 2,
    maxConcurrentTasks: 2,
    baseMaxCachedChunks: DEVICE_PERF_PROFILE.isMobile ? 180 : 240,
    baseMaxCachedBufferMb: DEVICE_PERF_PROFILE.isMobile ? 128 : 160,
    baseEnvCacheLimit: DEVICE_PERF_PROFILE.isMobile ? 64 : 108,
  },
  high_load: {
    id: 'high_load',
    labelPt: 'Carga Alta',
    descriptionPt: 'Maior vazão de streaming e geração paralela com proteção contra picos.',
    chunksPerFrameBudget: DEVICE_PERF_PROFILE.isMobile ? 5 : 8,
    maxConcurrentTasks: DEVICE_PERF_PROFILE.isMobile ? 5 : 8,
    baseMaxCachedChunks: DEVICE_PERF_PROFILE.isMobile ? 320 : 520,
    baseMaxCachedBufferMb: DEVICE_PERF_PROFILE.isMobile ? 224 : 384,
    baseEnvCacheLimit: DEVICE_PERF_PROFILE.isMobile ? 112 : 220,
  },
};

export interface AdaptiveVisualState {
  volcanicSecondaryDistanceMeters: number;
  weatherDensityMultiplier: number;
  pointLightMaxCount: number;
  chunkShadowDistanceMeters: number;
  torchSmokeMaxDistMeters: number;
  secondaryEnvEffectStride: number;
  distantParticleStride: number;
  distantLodScale: number;
  distantVegetationDensityScale: number;
  nearVegetationDensityScale: number;
  envDrawDistanceScale: number;
  cloudResolutionScale: number;
  cloudStepsScale: number;
  godRaysEnabled: boolean;
  godRaysQuality: 'off' | 'low' | 'high';
  waterWaveDetail: number;
  entityUpdateStrideScale: number;
  maxSecondaryEntitiesScale: number;
}

export interface AdaptiveVisualQuality extends AdaptiveVisualState {
  tier: number;
  cpuTier: number;
  gpuTier: number;
  memoryTier: number;
  labelPt: string;
  activeAdjustmentsPt: string[];
}

export interface AdaptiveBottleneck {
  primary: 'none' | 'cpu' | 'gpu' | 'memory' | 'worker' | 'unimplemented';
  labelPt: string;
  severity: 'low' | 'medium' | 'high';
  recommendationPt: string;
  confidence: number | null;
  persistence:
    | 'disabled'
    | 'diagnostic_locked'
    | 'stable'
    | 'isolated_spike'
    | 'persistent_degradation'
    | 'abnormal_queue_growth';
  evidenceType: 'measured' | 'estimated' | 'unavailable';
  summaryPt: string;
  regressionDetected: boolean;
  regressionDeltaPct: number;
}

export interface AdaptiveBudgets {
  chunkFinalizeBudgetMs: number;
  maxChunksFinalizedPerFrame: number;
  dirtyRemeshBudgetPerFrame: number;
  waterUpdateBudgetMs: number;
  maxCachedBufferMb: number;
  maxCachedChunks: number;
  envCacheLimit: number;
  loadLevel: number;
}

export interface AdaptivePerformanceSnapshot {
  adaptationActive: boolean;
  auditStatus: 'ACTIVE' | 'DISABLED_BY_USER' | 'DIAGNOSTIC_LOCKED';
  loadPressure: number | null;
  cpuPressure: number | null;
  gpuPressure: number | null;
  memoryPressure: number | null;
  workerPressure: number | null;
  chunkGenPressure: number | null;
  gpuTimingStatus: 'MEASURED' | 'ESTIMATED' | typeof GPU_TIMING_UNAVAILABLE;
  telemetrySource: 'MEASURED_PROFILER' | 'MEASURED_FRAME_LOOP' | 'UNAVAILABLE';
  cancelledTasksPercent: number;
  staleTasksDropped: number;
  chunksPerFrameBudget: number;
  maxConcurrentTasks: number;
  visualQuality: AdaptiveVisualQuality;
  bottleneck: AdaptiveBottleneck;
  budgets: AdaptiveBudgets;
}

export interface AdaptiveDiagnosisState {
  primaryBottleneck: 'none' | 'cpu' | 'gpu' | 'memory' | 'worker' | 'disabled' | 'diagnostic_locked';
  primaryCategory: 'NOMINAL' | 'CPU_BOUND' | 'GPU_BOUND' | 'MEMORY_PRESSURE' | 'WORKER_BACKLOG' | 'DISABLED';
  isIsolatedSpike: boolean;
  isPersistentDegradation: boolean;
  pressure: number | null;
  implementationStatus: 'ENGINE_2_ACTIVE' | 'DISABLED_BY_USER' | 'DIAGNOSTIC_LOCKED';
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function createNominalVisualState(): AdaptiveVisualState {
  return {
    volcanicSecondaryDistanceMeters: 64,
    weatherDensityMultiplier: 1.0,
    pointLightMaxCount: 16,
    chunkShadowDistanceMeters: 48,
    torchSmokeMaxDistMeters: 36,
    secondaryEnvEffectStride: 2,
    distantParticleStride: 1,
    distantLodScale: 1.0,
    distantVegetationDensityScale: 1.0,
    nearVegetationDensityScale: 1.0,
    envDrawDistanceScale: 1.0,
    cloudResolutionScale: 1.0,
    cloudStepsScale: 1.0,
    godRaysEnabled: true,
    godRaysQuality: 'high',
    waterWaveDetail: 1.0,
    entityUpdateStrideScale: 1.0,
    maxSecondaryEntitiesScale: 1.0,
  };
}

function createProfileBaseBudgets(profileId: ExecutionProfileId): AdaptiveBudgets {
  const prof = EXECUTION_PROFILES[profileId] || EXECUTION_PROFILES.balanced;
  return {
    chunkFinalizeBudgetMs: profileId === 'high_load' ? 6.0 : profileId === 'memory_saver' ? 3.5 : 4.5,
    maxChunksFinalizedPerFrame: prof.chunksPerFrameBudget,
    dirtyRemeshBudgetPerFrame: profileId === 'high_load' ? 8 : profileId === 'memory_saver' ? 4 : 6,
    waterUpdateBudgetMs: profileId === 'memory_saver' ? 2.2 : 3.0,
    maxCachedBufferMb: prof.baseMaxCachedBufferMb,
    maxCachedChunks: prof.baseMaxCachedChunks,
    envCacheLimit: prof.baseEnvCacheLimit,
    loadLevel: 0,
  };
}

const SUSTAINED_PRESSURE_WINDOW_MS = 1800;
const ESCALATION_COOLDOWN_MS = 1500;
const SUSTAINED_CALM_WINDOW_MS = 5000;
const RECOVERY_COOLDOWN_MS = 2500;
const MIN_TICK_EVAL_INTERVAL_MS = 400;

export class AdaptivePerformanceManager {
  private static profile: ExecutionProfileId = 'balanced';
  private static adaptiveQualityEnabled: boolean = true;
  private static baselineP95FrameMs: number | null = null;

  // Independent axis tiers
  private static cpuTier: number = 0;
  private static gpuTier: number = 0;
  private static memoryTier: number = 0;

  // Hysteresis / stability state
  private static cpuPressureSinceMs: number | null = null;
  private static gpuPressureSinceMs: number | null = null;
  private static memPressureSinceMs: number | null = null;
  private static calmSinceMs: number | null = null;
  private static lastEscalationMs: number = 0;
  private static lastRecoveryMs: number = 0;
  private static lastTickEvalMs: number = 0;
  private static lastTickTimestampMs: number = 0;

  // Lightweight fallback frame timing ring when F3 full profiler is closed
  private static fallbackFrameRing = new NumericRingBuffer(90);

  // Latest computed telemetry
  private static lastCpuPressure: number | null = null;
  private static lastGpuPressure: number | null = null;
  private static lastMemoryPressure: number | null = null;
  private static lastWorkerPressure: number | null = null;
  private static lastChunkGenPressure: number | null = null;
  private static lastEvidenceType: 'measured' | 'estimated' | 'unavailable' = 'unavailable';
  private static lastGpuTimingStatus: 'MEASURED' | 'ESTIMATED' | typeof GPU_TIMING_UNAVAILABLE =
    GPU_TIMING_UNAVAILABLE;
  private static lastTelemetrySource: 'MEASURED_PROFILER' | 'MEASURED_FRAME_LOOP' | 'UNAVAILABLE' =
    'UNAVAILABLE';
  private static lastConfidence: number | null = null;
  private static lastPersistence: AdaptiveBottleneck['persistence'] = 'stable';

  public static visualState: AdaptiveVisualState = createNominalVisualState();
  public static budgets: AdaptiveBudgets = createProfileBaseBudgets('balanced');

  public static diagnosis: AdaptiveDiagnosisState = {
    primaryBottleneck: 'none',
    primaryCategory: 'NOMINAL',
    isIsolatedSpike: false,
    isPersistentDegradation: false,
    pressure: null,
    implementationStatus: 'ENGINE_2_ACTIVE',
  };

  public static get adaptationActive(): boolean {
    return AdaptivePerformanceManager.isAdaptationActive();
  }

  public static isAdaptationActive(): boolean {
    return (
      AdaptivePerformanceManager.adaptiveQualityEnabled &&
      AdaptivePerformanceManager.profile !== 'diagnostic'
    );
  }

  public static setAdaptiveQualityEnabled(enabled: boolean): void {
    AdaptivePerformanceManager.adaptiveQualityEnabled = Boolean(enabled);
    if (!AdaptivePerformanceManager.isAdaptationActive()) {
      AdaptivePerformanceManager.clearActiveTiers();
    } else {
      AdaptivePerformanceManager.diagnosis.implementationStatus = 'ENGINE_2_ACTIVE';
    }
  }

  public static isAdaptiveQualityEnabled(): boolean {
    return AdaptivePerformanceManager.adaptiveQualityEnabled;
  }

  public static setExecutionProfile(profileId: ExecutionProfileId): void {
    AdaptivePerformanceManager.profile = EXECUTION_PROFILES[profileId] ? profileId : 'balanced';
    if (!AdaptivePerformanceManager.isAdaptationActive()) {
      AdaptivePerformanceManager.clearActiveTiers();
    } else {
      AdaptivePerformanceManager.diagnosis.implementationStatus = 'ENGINE_2_ACTIVE';
      AdaptivePerformanceManager.applyCombinedTiers();
    }
  }

  public static reset(): void {
    AdaptivePerformanceManager.baselineP95FrameMs = null;
    AdaptivePerformanceManager.cpuTier = 0;
    AdaptivePerformanceManager.gpuTier = 0;
    AdaptivePerformanceManager.memoryTier = 0;
    AdaptivePerformanceManager.cpuPressureSinceMs = null;
    AdaptivePerformanceManager.gpuPressureSinceMs = null;
    AdaptivePerformanceManager.memPressureSinceMs = null;
    AdaptivePerformanceManager.calmSinceMs = null;
    AdaptivePerformanceManager.lastEscalationMs = 0;
    AdaptivePerformanceManager.lastRecoveryMs = 0;
    AdaptivePerformanceManager.lastTickEvalMs = 0;
    AdaptivePerformanceManager.lastTickTimestampMs = 0;
    AdaptivePerformanceManager.fallbackFrameRing.clear();

    AdaptivePerformanceManager.lastCpuPressure = null;
    AdaptivePerformanceManager.lastGpuPressure = null;
    AdaptivePerformanceManager.lastMemoryPressure = null;
    AdaptivePerformanceManager.lastWorkerPressure = null;
    AdaptivePerformanceManager.lastChunkGenPressure = null;
    AdaptivePerformanceManager.lastEvidenceType = 'unavailable';
    AdaptivePerformanceManager.lastGpuTimingStatus = GPU_TIMING_UNAVAILABLE;
    AdaptivePerformanceManager.lastTelemetrySource = 'UNAVAILABLE';
    AdaptivePerformanceManager.lastConfidence = null;
    AdaptivePerformanceManager.lastPersistence = AdaptivePerformanceManager.isAdaptationActive()
      ? 'stable'
      : AdaptivePerformanceManager.profile === 'diagnostic'
      ? 'diagnostic_locked'
      : 'disabled';

    AdaptivePerformanceManager.visualState = createNominalVisualState();
    AdaptivePerformanceManager.budgets = createProfileBaseBudgets(AdaptivePerformanceManager.profile);
    AdaptivePerformanceManager.diagnosis = {
      primaryBottleneck: AdaptivePerformanceManager.isAdaptationActive()
        ? 'none'
        : AdaptivePerformanceManager.profile === 'diagnostic'
        ? 'diagnostic_locked'
        : 'disabled',
      primaryCategory: AdaptivePerformanceManager.isAdaptationActive() ? 'NOMINAL' : 'DISABLED',
      isIsolatedSpike: false,
      isPersistentDegradation: false,
      pressure: null,
      implementationStatus: AdaptivePerformanceManager.isAdaptationActive()
        ? 'ENGINE_2_ACTIVE'
        : AdaptivePerformanceManager.profile === 'diagnostic'
        ? 'DIAGNOSTIC_LOCKED'
        : 'DISABLED_BY_USER',
    };
  }

  private static clearActiveTiers(): void {
    AdaptivePerformanceManager.cpuTier = 0;
    AdaptivePerformanceManager.gpuTier = 0;
    AdaptivePerformanceManager.memoryTier = 0;
    AdaptivePerformanceManager.cpuPressureSinceMs = null;
    AdaptivePerformanceManager.gpuPressureSinceMs = null;
    AdaptivePerformanceManager.memPressureSinceMs = null;
    AdaptivePerformanceManager.calmSinceMs = null;
    AdaptivePerformanceManager.visualState = createNominalVisualState();
    AdaptivePerformanceManager.budgets = createProfileBaseBudgets(AdaptivePerformanceManager.profile);
    AdaptivePerformanceManager.diagnosis.isIsolatedSpike = false;
    AdaptivePerformanceManager.diagnosis.isPersistentDegradation = false;
    AdaptivePerformanceManager.diagnosis.primaryCategory = 'DISABLED';
    AdaptivePerformanceManager.diagnosis.primaryBottleneck =
      AdaptivePerformanceManager.profile === 'diagnostic' ? 'diagnostic_locked' : 'disabled';
    AdaptivePerformanceManager.diagnosis.implementationStatus =
      AdaptivePerformanceManager.profile === 'diagnostic' ? 'DIAGNOSTIC_LOCKED' : 'DISABLED_BY_USER';
    AdaptivePerformanceManager.lastPersistence =
      AdaptivePerformanceManager.profile === 'diagnostic' ? 'diagnostic_locked' : 'disabled';
  }

  /**
   * Maps independent CPU, GPU, and Memory tiers onto visualState and budgets.
   * Near detail (LOD 1 / LOD 2) and gameplay/physics are never degraded.
   */
  private static applyCombinedTiers(): void {
    const cpu = clamp(AdaptivePerformanceManager.cpuTier, 0, 3);
    const gpu = clamp(AdaptivePerformanceManager.gpuTier, 0, 3);
    const mem = clamp(AdaptivePerformanceManager.memoryTier, 0, 2);

    const nominal = createNominalVisualState();
    const baseBudgets = createProfileBaseBudgets(AdaptivePerformanceManager.profile);

    // CPU axis: distant LOD 8..64, distant vegetation, distant entity cadence, meshing budgets
    const cpuDistantLodScale = cpu === 0 ? 1.0 : cpu === 1 ? 0.85 : cpu === 2 ? 0.68 : 0.50;
    const cpuDistantVegScale = cpu === 0 ? 1.0 : cpu === 1 ? 0.90 : cpu === 2 ? 0.80 : 0.70;
    const cpuNearVegScale = 1.0;
    const cpuEntityStrideScale = cpu === 0 ? 1.0 : cpu === 1 ? 1.25 : cpu === 2 ? 1.65 : 2.0;
    const cpuSecondaryEntityScale = cpu === 0 ? 1.0 : cpu === 1 ? 0.85 : cpu === 2 ? 0.65 : 0.45;
    const cpuEnvStride = cpu === 0 ? 2 : cpu === 1 ? 3 : cpu === 2 ? 4 : 5;
    const cpuParticleStride = cpu >= 3 ? 3 : cpu === 2 ? 2 : 1;

    // GPU axis: clouds resolution/steps, god-rays, shadow range, env draw distance, water ripples
    const gpuCloudResScale = gpu === 0 ? 1.0 : gpu === 1 ? 0.88 : gpu === 2 ? 0.76 : 0.65;
    const gpuCloudStepsScale = gpu === 0 ? 1.0 : gpu === 1 ? 0.85 : gpu === 2 ? 0.70 : 0.55;
    const gpuGodRaysEnabled = gpu < 2;
    const gpuGodRaysQuality: 'off' | 'low' | 'high' = gpu === 0 ? 'high' : gpu === 1 ? 'low' : 'off';
    const gpuWaterWaveDetail = gpu === 0 ? 1.0 : gpu === 1 ? 0.80 : gpu === 2 ? 0.60 : 0.40;
    const gpuShadowDist = gpu === 0 ? 48 : gpu === 1 ? 40 : gpu === 2 ? 32 : 24;
    const gpuEnvDistScale = gpu === 0 ? 1.0 : gpu === 1 ? 0.92 : gpu === 2 ? 0.85 : 0.78;
    const gpuWeatherScale = gpu === 0 ? 1.0 : gpu === 1 ? 0.85 : gpu === 2 ? 0.70 : 0.55;
    const gpuPointLights = gpu === 0 ? 16 : gpu === 1 ? 14 : gpu === 2 ? 12 : 8;
    const gpuVolcanicDist = gpu === 0 ? 64 : gpu === 1 ? 52 : gpu === 2 ? 42 : 32;
    const gpuTorchSmokeDist = gpu === 0 ? 36 : gpu === 1 ? 32 : gpu === 2 ? 26 : 18;

    // Memory axis: LRU buffer & chunk caps + gentle outer LOD trim
    const memScale = mem === 0 ? 1.0 : mem === 1 ? 0.72 : 0.50;
    const memLodScale = mem === 0 ? 1.0 : mem === 1 ? 0.82 : 0.68;

    AdaptivePerformanceManager.visualState = {
      ...nominal,
      volcanicSecondaryDistanceMeters: gpuVolcanicDist,
      weatherDensityMultiplier: gpuWeatherScale,
      pointLightMaxCount: gpuPointLights,
      chunkShadowDistanceMeters: gpuShadowDist,
      torchSmokeMaxDistMeters: gpuTorchSmokeDist,
      secondaryEnvEffectStride: cpuEnvStride,
      distantParticleStride: cpuParticleStride,
      distantLodScale: Math.min(cpuDistantLodScale, memLodScale),
      distantVegetationDensityScale: cpuDistantVegScale,
      nearVegetationDensityScale: cpuNearVegScale,
      envDrawDistanceScale: gpuEnvDistScale,
      cloudResolutionScale: gpuCloudResScale,
      cloudStepsScale: gpuCloudStepsScale,
      godRaysEnabled: gpuGodRaysEnabled,
      godRaysQuality: gpuGodRaysQuality,
      waterWaveDetail: gpuWaterWaveDetail,
      entityUpdateStrideScale: cpuEntityStrideScale,
      maxSecondaryEntitiesScale: cpuSecondaryEntityScale,
    };

    const finalizeScale = cpu === 0 ? 1.0 : cpu === 1 ? 0.84 : cpu === 2 ? 0.68 : 0.52;
    AdaptivePerformanceManager.budgets = {
      chunkFinalizeBudgetMs: roundMetric(Math.max(2.0, baseBudgets.chunkFinalizeBudgetMs * finalizeScale), 2),
      maxChunksFinalizedPerFrame:
        cpu === 0
          ? baseBudgets.maxChunksFinalizedPerFrame
          : Math.max(2, Math.round(baseBudgets.maxChunksFinalizedPerFrame * finalizeScale)),
      dirtyRemeshBudgetPerFrame:
        cpu === 0
          ? baseBudgets.dirtyRemeshBudgetPerFrame
          : Math.max(2, Math.round(baseBudgets.dirtyRemeshBudgetPerFrame * finalizeScale)),
      waterUpdateBudgetMs:
        cpu >= 2
          ? roundMetric(Math.max(1.5, baseBudgets.waterUpdateBudgetMs * (cpu === 2 ? 0.75 : 0.6)), 2)
          : baseBudgets.waterUpdateBudgetMs,
      maxCachedBufferMb: Math.max(64, Math.round(baseBudgets.maxCachedBufferMb * memScale)),
      maxCachedChunks: Math.max(96, Math.round(baseBudgets.maxCachedChunks * memScale)),
      envCacheLimit: Math.max(48, Math.round(baseBudgets.envCacheLimit * memScale)),
      loadLevel: Math.max(cpu, gpu, mem),
    };
  }

  public static evaluateBottlenecksAndAdapt(
    now: number = performance.now(),
    budgetTargetMs: number = DEVICE_PERF_PROFILE.isMobile ? 22.0 : 16.67,
    snapshotOverride?: PerformanceSnapshot
  ): void {
    if (!AdaptivePerformanceManager.isAdaptationActive()) {
      AdaptivePerformanceManager.clearActiveTiers();
      return;
    }

    const perfSnap = snapshotOverride ?? PerformanceProfiler.getSnapshot();
    const baseBudgets = createProfileBaseBudgets(AdaptivePerformanceManager.profile);
    const isMobile = DEVICE_PERF_PROFILE.isMobile;

    // 1. Frame timing extraction (full profiler OR lightweight frame-loop ring)
    let hasFrames = perfSnap.hasMeasuredFrames;
    let avgFrameMs = perfSnap.avgFrameMs;
    let p95FrameMs = perfSnap.p95FrameMs;
    let p99FrameMs = perfSnap.p99FrameMs;

    if (hasFrames) {
      AdaptivePerformanceManager.lastTelemetrySource = 'MEASURED_PROFILER';
    } else if (AdaptivePerformanceManager.fallbackFrameRing.length >= 12) {
      const fb = computePercentilesFromRing(AdaptivePerformanceManager.fallbackFrameRing);
      hasFrames = true;
      avgFrameMs = fb.avg;
      p95FrameMs = fb.p95;
      p99FrameMs = fb.p99;
      AdaptivePerformanceManager.lastTelemetrySource = 'MEASURED_FRAME_LOOP';
    } else {
      AdaptivePerformanceManager.lastTelemetrySource = 'UNAVAILABLE';
    }

    // 2. Memory evaluation (MEASURED buffer bytes + optional JS heap)
    const measuredBufferBytes = perfSnap.memory.measuredEngineBuffersBytes;
    const baseBufferBytes = Math.max(1, baseBudgets.maxCachedBufferMb * 1024 * 1024);
    const bufferRatio = measuredBufferBytes / baseBufferBytes;
    const heapRatio =
      perfSnap.memory.jsHeapAvailable && perfSnap.memory.jsHeapLimitMb > 0
        ? perfSnap.memory.jsHeapUsedMb / perfSnap.memory.jsHeapLimitMb
        : 0;
    const memoryRatio = Math.max(bufferRatio, heapRatio);
    AdaptivePerformanceManager.lastMemoryPressure = clamp(roundMetric(memoryRatio, 2), 0, 2.0);

    // 3. Worker pressure
    const queued = perfSnap.workers.queuedTasks;
    const maxQueueAgeMs = perfSnap.workers.maxQueueAgeMs;
    const workerPressure = clamp(
      roundMetric(Math.max(queued / 36, maxQueueAgeMs / 1500), 2),
      0,
      2.0
    );
    AdaptivePerformanceManager.lastWorkerPressure = workerPressure;

    // 4. Memory tier response (immediate upward safety step under severe pressure, gradual recovery)
    const highMemPressure = memoryRatio >= 0.85;
    const severeMemPressure = memoryRatio >= 1.15 || heapRatio >= 0.90;
    if (severeMemPressure) {
      AdaptivePerformanceManager.memoryTier = 2;
      AdaptivePerformanceManager.memPressureSinceMs =
        AdaptivePerformanceManager.memPressureSinceMs ?? now;
      AdaptivePerformanceManager.calmSinceMs = null;
    } else if (highMemPressure) {
      AdaptivePerformanceManager.memoryTier = Math.max(AdaptivePerformanceManager.memoryTier, 1);
      AdaptivePerformanceManager.memPressureSinceMs =
        AdaptivePerformanceManager.memPressureSinceMs ?? now;
      AdaptivePerformanceManager.calmSinceMs = null;
    } else {
      AdaptivePerformanceManager.memPressureSinceMs = null;
    }

    // 5. CPU & GPU frame bottleneck classification (never FPS-only)
    let cpuOverloaded = false;
    let gpuOverloaded = false;
    let isIsolatedSpike = false;
    let gpuEvidence: 'measured' | 'estimated' | 'unavailable' = 'unavailable';

    if (hasFrames) {
      const target = Math.max(8, budgetTargetMs);
      const overAvg = avgFrameMs > target * 1.10;
      const overP95 = p95FrameMs > target * 1.22;
      const spikeHigh = p99FrameMs > target * 1.45;
      isIsolatedSpike = !overAvg && !overP95 && spikeHigh;

      const stageLegacyEntityUpdate = PerformanceProfiler.getStagePercentiles('entityUpdateMs').avg;
      const stages = perfSnap.stages;
      const cpuSimTotalMs =
        stages.chunkFinalizationMs.avg +
        stages.chunkCullingMs.avg +
        stages.environmentSamplingMs.avg +
        stages.environmentBatchRebuildMs.avg +
        stages.entityLogicMs.avg +
        stages.entityVisualMs.avg +
        stages.waterSimulationMs.avg +
        stages.lavaSimulationMs.avg +
        stages.particleUpdatesMs.avg +
        stageLegacyEntityUpdate;

      const gpuMeasured = perfSnap.gpuStatus === 'MEASURED';
      if (gpuMeasured) {
        const gpuMs = Math.max(perfSnap.gpuFrameMs.p95, perfSnap.gpuFrameMs.avg * 1.1);
        AdaptivePerformanceManager.lastGpuPressure = clamp(roundMetric(gpuMs / target, 2), 0, 2.5);
        AdaptivePerformanceManager.lastGpuTimingStatus = 'MEASURED';
        gpuEvidence = 'measured';
        gpuOverloaded =
          perfSnap.gpuFrameMs.p95 > target * 1.05 || perfSnap.gpuFrameMs.avg > target * 0.94;
      } else {
        const cmMetrics =
          typeof window !== 'undefined' ? (window as any).chunkManager?.metrics : undefined;
        const drawCalls = perfSnap.drawCalls || cmMetrics?.drawCalls || 0;
        const triangles = perfSnap.renderedTriangles || 0;
        const drawCallThreshold = isMobile ? 160 : 320;
        const triThreshold = isMobile ? 220_000 : 520_000;
        const volumetricCpu = perfSnap.volumetric.cpuMs.avg;
        const renderSubmit = stages.renderSubmissionMs.avg;

        const estGpuScore = Math.max(
          drawCalls / drawCallThreshold,
          triangles / triThreshold,
          volumetricCpu / 2.8,
          renderSubmit > Math.max(4.0, cpuSimTotalMs * 1.35) ? renderSubmit / target : 0
        );
        AdaptivePerformanceManager.lastGpuPressure = clamp(roundMetric(estGpuScore, 2), 0, 2.5);
        AdaptivePerformanceManager.lastGpuTimingStatus = GPU_TIMING_UNAVAILABLE;

        if ((overAvg || overP95) && estGpuScore >= 1.0) {
          gpuOverloaded = true;
          gpuEvidence = 'estimated';
        }
      }

      const cpuRatioFromStages =
        cpuSimTotalMs > 0 ? cpuSimTotalMs / Math.max(4.0, target * 0.55) : 0;
      const rawCpuRatio = Math.max(avgFrameMs / target, p95FrameMs / (target * 1.18), cpuRatioFromStages);
      AdaptivePerformanceManager.lastCpuPressure = clamp(roundMetric(rawCpuRatio, 2), 0, 2.5);
      AdaptivePerformanceManager.lastChunkGenPressure = clamp(
        roundMetric(
          Math.max(
            stages.chunkFinalizationMs.avg / 4.5,
            perfSnap.workers.executionMs.avg / 24,
            queued / 28
          ),
          2
        ),
        0,
        2.0
      );

      if (overAvg || overP95) {
        const cpuDominates = cpuSimTotalMs >= target * 0.30 || stageLegacyEntityUpdate >= 2.5;
        const workerBacklog = queued > 24 && maxQueueAgeMs > 800;
        cpuOverloaded = cpuDominates || workerBacklog || !gpuOverloaded;
      } else if (queued > 32 && maxQueueAgeMs > 1200) {
        cpuOverloaded = true;
      }
    } else {
      AdaptivePerformanceManager.lastCpuPressure = null;
      AdaptivePerformanceManager.lastGpuPressure = null;
      AdaptivePerformanceManager.lastChunkGenPressure = null;
    }

    // 6. Hysteresis & stability windows (no oscillation, spike immunity, gradual recovery)
    if (cpuOverloaded) {
      if (AdaptivePerformanceManager.cpuPressureSinceMs === null) {
        AdaptivePerformanceManager.cpuPressureSinceMs = now;
      }
      AdaptivePerformanceManager.calmSinceMs = null;
      if (
        now - AdaptivePerformanceManager.cpuPressureSinceMs >= SUSTAINED_PRESSURE_WINDOW_MS &&
        now - AdaptivePerformanceManager.lastEscalationMs >= ESCALATION_COOLDOWN_MS
      ) {
        if (AdaptivePerformanceManager.cpuTier < 3) {
          AdaptivePerformanceManager.cpuTier++;
          AdaptivePerformanceManager.lastEscalationMs = now;
        }
      }
    } else {
      AdaptivePerformanceManager.cpuPressureSinceMs = null;
    }

    if (gpuOverloaded) {
      if (AdaptivePerformanceManager.gpuPressureSinceMs === null) {
        AdaptivePerformanceManager.gpuPressureSinceMs = now;
      }
      AdaptivePerformanceManager.calmSinceMs = null;
      if (
        now - AdaptivePerformanceManager.gpuPressureSinceMs >= SUSTAINED_PRESSURE_WINDOW_MS &&
        now - AdaptivePerformanceManager.lastEscalationMs >= ESCALATION_COOLDOWN_MS
      ) {
        if (AdaptivePerformanceManager.gpuTier < 3) {
          AdaptivePerformanceManager.gpuTier++;
          AdaptivePerformanceManager.lastEscalationMs = now;
        }
      }
    } else {
      AdaptivePerformanceManager.gpuPressureSinceMs = null;
    }

    const hasAnyActiveTier =
      AdaptivePerformanceManager.cpuTier > 0 ||
      AdaptivePerformanceManager.gpuTier > 0 ||
      AdaptivePerformanceManager.memoryTier > 0;
    const hasHeadroom =
      !cpuOverloaded &&
      !gpuOverloaded &&
      !highMemPressure &&
      !severeMemPressure &&
      memoryRatio < 0.72 &&
      (!hasFrames || (avgFrameMs < budgetTargetMs * 0.90 && p95FrameMs < budgetTargetMs * 0.95));

    if (hasAnyActiveTier && hasHeadroom) {
      if (AdaptivePerformanceManager.calmSinceMs === null) {
        AdaptivePerformanceManager.calmSinceMs = now;
      }
      if (
        now - AdaptivePerformanceManager.calmSinceMs >= SUSTAINED_CALM_WINDOW_MS &&
        now - AdaptivePerformanceManager.lastRecoveryMs >= RECOVERY_COOLDOWN_MS
      ) {
        if (AdaptivePerformanceManager.memoryTier > 0 && memoryRatio < 0.68) {
          AdaptivePerformanceManager.memoryTier--;
        } else if (AdaptivePerformanceManager.gpuTier > 0) {
          AdaptivePerformanceManager.gpuTier--;
        } else if (AdaptivePerformanceManager.cpuTier > 0) {
          AdaptivePerformanceManager.cpuTier--;
        }
        AdaptivePerformanceManager.lastRecoveryMs = now;
      }
    } else if (!hasHeadroom) {
      AdaptivePerformanceManager.calmSinceMs = null;
    }

    // 7. Apply combined tiers onto visualState & budgets
    AdaptivePerformanceManager.applyCombinedTiers();

    // 8. Update diagnosis & confidence metadata
    const activeTier = AdaptivePerformanceManager.budgets.loadLevel;
    const isPersistent =
      activeTier > 0 ||
      (AdaptivePerformanceManager.cpuPressureSinceMs !== null &&
        now - AdaptivePerformanceManager.cpuPressureSinceMs >= SUSTAINED_PRESSURE_WINDOW_MS) ||
      (AdaptivePerformanceManager.gpuPressureSinceMs !== null &&
        now - AdaptivePerformanceManager.gpuPressureSinceMs >= SUSTAINED_PRESSURE_WINDOW_MS);

    let primaryBottleneck: AdaptiveDiagnosisState['primaryBottleneck'] = 'none';
    let primaryCategory: AdaptiveDiagnosisState['primaryCategory'] = 'NOMINAL';
    let evidenceType: 'measured' | 'estimated' | 'unavailable' = hasFrames ? 'measured' : 'unavailable';
    let confidence: number | null = hasFrames ? 0.9 : null;

    if (severeMemPressure || (highMemPressure && AdaptivePerformanceManager.memoryTier >= activeTier)) {
      primaryBottleneck = 'memory';
      primaryCategory = 'MEMORY_PRESSURE';
      evidenceType = 'measured';
      confidence = 0.95;
    } else if (gpuOverloaded && (!cpuOverloaded || AdaptivePerformanceManager.gpuTier >= AdaptivePerformanceManager.cpuTier)) {
      primaryBottleneck = 'gpu';
      primaryCategory = 'GPU_BOUND';
      evidenceType = gpuEvidence === 'measured' ? 'measured' : 'estimated';
      confidence = gpuEvidence === 'measured' ? 0.92 : 0.72;
    } else if (cpuOverloaded) {
      primaryBottleneck = queued > 28 && maxQueueAgeMs > 1000 ? 'worker' : 'cpu';
      primaryCategory = primaryBottleneck === 'worker' ? 'WORKER_BACKLOG' : 'CPU_BOUND';
      evidenceType = 'measured';
      confidence = 0.88;
    } else if (AdaptivePerformanceManager.memoryTier > 0) {
      primaryBottleneck = 'memory';
      primaryCategory = 'MEMORY_PRESSURE';
      evidenceType = 'measured';
      confidence = 0.9;
    } else if (AdaptivePerformanceManager.gpuTier > 0) {
      primaryBottleneck = 'gpu';
      primaryCategory = 'GPU_BOUND';
      evidenceType = perfSnap.gpuStatus === 'MEASURED' ? 'measured' : 'estimated';
      confidence = perfSnap.gpuStatus === 'MEASURED' ? 0.9 : 0.72;
    } else if (AdaptivePerformanceManager.cpuTier > 0) {
      primaryBottleneck = 'cpu';
      primaryCategory = 'CPU_BOUND';
      evidenceType = 'measured';
      confidence = 0.85;
    }

    AdaptivePerformanceManager.lastEvidenceType = evidenceType;
    AdaptivePerformanceManager.lastConfidence = confidence;
    AdaptivePerformanceManager.lastPersistence = isIsolatedSpike
      ? 'isolated_spike'
      : isPersistent
      ? 'persistent_degradation'
      : workerPressure > 1.0
      ? 'abnormal_queue_growth'
      : 'stable';

    const maxPressure = Math.max(
      AdaptivePerformanceManager.lastCpuPressure ?? 0,
      AdaptivePerformanceManager.lastGpuPressure ?? 0,
      AdaptivePerformanceManager.lastMemoryPressure ?? 0
    );

    AdaptivePerformanceManager.diagnosis = {
      primaryBottleneck,
      primaryCategory,
      isIsolatedSpike,
      isPersistentDegradation: isPersistent,
      pressure: hasFrames || measuredBufferBytes > 0 ? roundMetric(maxPressure, 2) : null,
      implementationStatus: 'ENGINE_2_ACTIVE',
    };
  }

  public static resolveEntityUpdateStride(
    entitySlot: number,
    distSq: number,
    isNear: boolean,
    isCritical: boolean
  ): number {
    if (isCritical || isNear || distSq < 64 * 64) {
      return 1;
    }
    const baseStride = distSq > 110 * 110 ? 4 : 2;
    const stride = Math.max(
      1,
      Math.round(baseStride * AdaptivePerformanceManager.visualState.entityUpdateStrideScale)
    );
    const framePhase = PerformanceProfiler.getFpsSummary().frameCount;
    return ((entitySlot + framePhase) % stride) === 0 ? stride : 0;
  }

  public static getVisualState(): AdaptiveVisualState {
    return AdaptivePerformanceManager.visualState;
  }

  public static captureBaseline(): void {
    const snap = PerformanceProfiler.getSnapshot();
    AdaptivePerformanceManager.baselineP95FrameMs =
      snap.hasMeasuredFrames && snap.p95FrameMs > 0 ? snap.p95FrameMs : null;
  }

  public static tick(now: number = performance.now()): void {
    if (AdaptivePerformanceManager.lastTickTimestampMs > 0) {
      const dt = now - AdaptivePerformanceManager.lastTickTimestampMs;
      if (dt > 1 && dt < 250) {
        AdaptivePerformanceManager.fallbackFrameRing.push(dt);
      }
    }
    AdaptivePerformanceManager.lastTickTimestampMs = now;

    if (!AdaptivePerformanceManager.isAdaptationActive()) {
      return;
    }

    if (now - AdaptivePerformanceManager.lastTickEvalMs >= MIN_TICK_EVAL_INTERVAL_MS) {
      AdaptivePerformanceManager.lastTickEvalMs = now;
      const targetBudgetMs = DEVICE_PERF_PROFILE.isMobile ? 22.0 : 16.67;
      AdaptivePerformanceManager.evaluateBottlenecksAndAdapt(now, targetBudgetMs);
    }
  }

  public static getSnapshot(): AdaptivePerformanceSnapshot {
    const prof = EXECUTION_PROFILES[AdaptivePerformanceManager.profile] || EXECUTION_PROFILES.balanced;
    const perfSnap = PerformanceProfiler.getSnapshot();
    const totalTasks =
      perfSnap.completedChunkTasks + perfSnap.cancelledChunkTasks + perfSnap.staleAbortedChunkTasks;
    const cancelledPct =
      totalTasks > 0 ? Math.round((perfSnap.cancelledChunkTasks / totalTasks) * 1000) / 10 : 0;

    let regressionDeltaPct = 0;
    let regressionDetected = false;
    if (
      AdaptivePerformanceManager.baselineP95FrameMs !== null &&
      AdaptivePerformanceManager.baselineP95FrameMs > 0 &&
      perfSnap.p95FrameMs > 0
    ) {
      regressionDeltaPct =
        Math.round(
          ((perfSnap.p95FrameMs - AdaptivePerformanceManager.baselineP95FrameMs) /
            AdaptivePerformanceManager.baselineP95FrameMs) *
            1000
        ) / 10;
      regressionDetected = regressionDeltaPct > 20;
    }

    const active = AdaptivePerformanceManager.isAdaptationActive();
    const auditStatus: AdaptivePerformanceSnapshot['auditStatus'] = active
      ? 'ACTIVE'
      : AdaptivePerformanceManager.profile === 'diagnostic'
      ? 'DIAGNOSTIC_LOCKED'
      : 'DISABLED_BY_USER';

    const vs = AdaptivePerformanceManager.visualState;
    const activeAdjustmentsPt: string[] = [];
    if (vs.distantLodScale < 0.99) {
      activeAdjustmentsPt.push(`Horizonte LOD ${Math.round(vs.distantLodScale * 100)}%`);
    }
    if (vs.distantVegetationDensityScale < 0.99) {
      activeAdjustmentsPt.push(`Flora distante ${Math.round(vs.distantVegetationDensityScale * 100)}%`);
    }
    if (vs.nearVegetationDensityScale < 0.99) {
      activeAdjustmentsPt.push(`Vegetação próxima ${Math.round(vs.nearVegetationDensityScale * 100)}%`);
    }
    if (vs.cloudResolutionScale < 0.99) {
      activeAdjustmentsPt.push(`Nuvens ${Math.round(vs.cloudResolutionScale * 100)}%`);
    }
    if (!vs.godRaysEnabled) {
      activeAdjustmentsPt.push('God-Rays off');
    } else if (vs.godRaysQuality === 'low') {
      activeAdjustmentsPt.push('God-Rays baixo');
    }
    if (vs.chunkShadowDistanceMeters < 48) {
      activeAdjustmentsPt.push(`Sombras ${vs.chunkShadowDistanceMeters}m`);
    }
    if (vs.entityUpdateStrideScale > 1.01) {
      activeAdjustmentsPt.push(`Cadência entidades ${vs.entityUpdateStrideScale.toFixed(1)}x`);
    }
    if (AdaptivePerformanceManager.memoryTier > 0) {
      activeAdjustmentsPt.push(
        `Cache ${AdaptivePerformanceManager.budgets.maxCachedChunks} chk / ${AdaptivePerformanceManager.budgets.maxCachedBufferMb} MB`
      );
    }

    const combinedTier = Math.max(
      AdaptivePerformanceManager.cpuTier,
      AdaptivePerformanceManager.gpuTier,
      AdaptivePerformanceManager.memoryTier
    );

    const pb = AdaptivePerformanceManager.diagnosis.primaryBottleneck;
    const primary: AdaptiveBottleneck['primary'] =
      pb === 'disabled' || pb === 'diagnostic_locked' ? 'none' : pb;

    const labelPt = !active
      ? auditStatus === 'DIAGNOSTIC_LOCKED'
        ? 'Modo Diagnóstico (Adaptação Bloqueada)'
        : 'Qualidade Adaptativa Desativada'
      : primary === 'cpu'
      ? 'Gargalo de CPU (Malhas/Simulação)'
      : primary === 'gpu'
      ? 'Gargalo de GPU (Shaders/Fillrate)'
      : primary === 'memory'
      ? 'Pressão de Memória (Buffers/Heap)'
      : primary === 'worker'
      ? 'Fila de Workers Congestionada'
      : 'Desempenho Nominal Equilibrado';

    const severity: AdaptiveBottleneck['severity'] =
      combinedTier >= 2 ? 'high' : combinedTier === 1 ? 'medium' : 'low';

    const recommendationPt = !active
      ? 'Ative a Qualidade Adaptativa ou saia do perfil Diagnóstico para ajuste automático.'
      : primary === 'cpu'
      ? 'Reduzindo alcance de LOD distante e cadência de entidades distantes preservando o entorno.'
      : primary === 'gpu'
      ? 'Escalonando resolução de nuvens, god-rays e distância de sombras em segundo plano.'
      : primary === 'memory'
      ? 'Compactando cache LRU de chunks distantes e lotes ambientais.'
      : primary === 'worker'
      ? 'Limitando finalizações por quadro para drenar fila de workers sem travamentos.'
      : 'Folga térmica e de quadro suficiente para qualidade total.';

    const summaryPt = !active
      ? 'Adaptação dinâmica desativada pelo perfil ou usuário.'
      : activeAdjustmentsPt.length > 0
      ? activeAdjustmentsPt.join(' • ')
      : 'Qualidade total ativa sem cortes adaptativos.';

    return {
      adaptationActive: active,
      auditStatus,
      loadPressure: AdaptivePerformanceManager.diagnosis.pressure,
      cpuPressure: AdaptivePerformanceManager.lastCpuPressure,
      gpuPressure: AdaptivePerformanceManager.lastGpuPressure,
      memoryPressure: AdaptivePerformanceManager.lastMemoryPressure,
      workerPressure: AdaptivePerformanceManager.lastWorkerPressure,
      chunkGenPressure: AdaptivePerformanceManager.lastChunkGenPressure,
      gpuTimingStatus: AdaptivePerformanceManager.lastGpuTimingStatus,
      telemetrySource: AdaptivePerformanceManager.lastTelemetrySource,
      cancelledTasksPercent: cancelledPct,
      staleTasksDropped: perfSnap.staleAbortedChunkTasks,
      chunksPerFrameBudget: AdaptivePerformanceManager.budgets.maxChunksFinalizedPerFrame || prof.chunksPerFrameBudget,
      maxConcurrentTasks: prof.maxConcurrentTasks,
      visualQuality: {
        tier: combinedTier,
        cpuTier: AdaptivePerformanceManager.cpuTier,
        gpuTier: AdaptivePerformanceManager.gpuTier,
        memoryTier: AdaptivePerformanceManager.memoryTier,
        labelPt: !active
          ? 'Qualidade Fixa (Sem Adaptação)'
          : combinedTier === 0
          ? 'Qualidade Máxima Nominal'
          : `Adaptação Ativa (Nível ${combinedTier})`,
        activeAdjustmentsPt,
        ...vs,
      },
      bottleneck: {
        primary,
        labelPt,
        severity,
        recommendationPt,
        confidence: AdaptivePerformanceManager.lastConfidence,
        persistence: AdaptivePerformanceManager.lastPersistence,
        evidenceType: AdaptivePerformanceManager.lastEvidenceType,
        summaryPt,
        regressionDetected,
        regressionDeltaPct,
      },
      budgets: { ...AdaptivePerformanceManager.budgets },
    };
  }
}
