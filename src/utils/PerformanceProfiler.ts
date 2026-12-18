/**
 * STORM CORE — REAL HARDWARE & ENGINE PERFORMANCE PROFILER
 *
 * Strictly measurement-only instrumentation infrastructure:
 * - Zero fake baselines, zero hardcoded 16.6ms / 64MB fallbacks, zero multipliers.
 * - Differentiates MEASURED, ESTIMATED, UNAVAILABLE, and GPU_TIMING_UNAVAILABLE.
 * - Measures per-stage CPU timings (P50, P95, P99, max, avg) with per-frame accumulation.
 * - Integrates EXT_disjoint_timer_query_webgl2 non-blocking multi-pass GPU timing.
 * - Aggregates multi-pass renderer.info draw calls, triangles, points, lines, geometries, textures, programs.
 * - Accounts real engine buffer bytes, geometries, textures, render targets, and worker transfers.
 */

import {
  WebGLGpuTimerManager,
  ShadowPassObserver,
  MemoryAccountant,
  NumericRingBuffer,
  GPU_TIMING_UNAVAILABLE,
  computePercentiles,
  computePercentilesFromRing,
  roundMetric,
  type ReliabilityTag,
  type GpuPassId,
  type GpuTimingSnapshot,
  type ShadowProfileSnapshot,
  type MemorySnapshot,
  type BufferCategory,
  type TrackedResourceType,
  type PercentileStats,
  type MemoryLeakDiagnostics,
} from './WebGLDiagnostics';

export {
  GPU_TIMING_UNAVAILABLE,
  type ReliabilityTag,
  type GpuPassId,
  type GpuTimingSnapshot,
  type ShadowProfileSnapshot,
  type MemorySnapshot,
  type MemoryLeakDiagnostics,
  type BufferCategory,
  type TrackedResourceType,
};

export interface StagePercentiles extends PercentileStats {}

export interface MetricDescriptor {
  id: string;
  label: string;
  unit: string;
  reliability: ReliabilityTag;
  source: string;
  origin: string;
  frequency: string;
  notesPt: string;
}

export const PHASE4_METRIC_DESCRIPTORS: Record<string, MetricDescriptor> = {
  frameTime: {
    id: 'frameTime',
    label: 'CPU Frame Time (Submission + Sim)',
    unit: 'ms',
    reliability: 'MEASURED',
    source: 'performance.now() em beginFrame..endFrame',
    origin: 'Main Thread R3F Loop',
    frequency: 'Por quadro',
    notesPt: 'Tempo real de CPU gasto por quadro (não representa execução GPU)',
  },
  gpuRenderMs: {
    id: 'gpuRenderMs',
    label: 'GPU Frame Time [EXT_disjoint_timer_query_webgl2]',
    unit: 'ms',
    reliability: 'MEASURED',
    source: 'WebGL2 TIME_ELAPSED_EXT query ring buffer',
    origin: 'WebGL2 Hardware Timer Query',
    frequency: 'Assíncrono (non-blocking)',
    notesPt: 'Tempo real nos shaders/rasterização; exibe GPU_TIMING_UNAVAILABLE quando sem suporte',
  },
  drawCalls: {
    id: 'drawCalls',
    label: 'Draw Calls Totais (Passes do Quadro)',
    unit: 'calls',
    reliability: 'MEASURED',
    source: 'THREE.WebGLRenderer.info.render.calls por passe',
    origin: 'Three.js WebGLRenderer',
    frequency: 'Por quadro',
    notesPt: 'Soma real dos passes main, shadow, portal e volumetric sem multiplicadores',
  },
  triangles: {
    id: 'triangles',
    label: 'Triângulos Submetidos',
    unit: 'tris',
    reliability: 'MEASURED',
    source: 'THREE.WebGLRenderer.info.render.triangles',
    origin: 'Three.js WebGLRenderer',
    frequency: 'Por quadro',
    notesPt: 'Triângulos enviados ao pipeline WebGL em todos os passes do quadro',
  },
  memoryBuffers: {
    id: 'memoryBuffers',
    label: 'Buffers Contabilizados da Engine',
    unit: 'bytes',
    reliability: 'MEASURED',
    source: 'Registro explícito de TypedArrays / Geometrias / RenderTargets',
    origin: 'Engine MemoryAccountant',
    frequency: 'Sob alocação/descarte',
    notesPt: 'Soma exata de bytes alocados pelo engine (chunks, fluidos, ambiente, partículas, RTs)',
  },
  jsHeap: {
    id: 'jsHeap',
    label: 'JS Heap do Navegador',
    unit: 'MB',
    reliability: 'MEASURED',
    source: 'performance.memory (Chrome/Chromium)',
    origin: 'V8 Runtime API',
    frequency: 'Por snapshot F3',
    notesPt: 'Marcado como UNAVAILABLE em navegadores que não expõem performance.memory',
  },
  gpuMemoryEstimate: {
    id: 'gpuMemoryEstimate',
    label: 'Estimativa de Memória VRAM',
    unit: 'MB',
    reliability: 'ESTIMATED',
    source: 'Soma de VBOs medidos + dimensões declaradas de texturas/RTs RGBA',
    origin: 'MemoryAccountant (Estimativa)',
    frequency: 'Por snapshot',
    notesPt: 'WebGL não expõe VRAM física real; valor claramente separado como ESTIMATED',
  },
  workerQueue: {
    id: 'workerQueue',
    label: 'Fila e Pool de Web Workers',
    unit: 'tasks',
    reliability: 'MEASURED',
    source: 'ChunkManager requestQueue / resolveQueue / idleWorkers',
    origin: 'Worker Pool',
    frequency: 'Por despacho/retorno',
    notesPt: 'Contagem real de workers ocupados/ociosos, tarefas concluídas, canceladas e obsoletas',
  },
  shadowPass: {
    id: 'shadowPass',
    label: 'Shadow Pass (CPU / GPU / Casters)',
    unit: 'ms / calls',
    reliability: 'MEASURED',
    source: 'ShadowPassObserver em gl.shadowMap.render',
    origin: 'Three.js WebGLShadowMap',
    frequency: 'Por atualização de sombra',
    notesPt: 'Custo real de renderização do shadow map e casters com castShadow=true visíveis',
  },
  portalPass: {
    id: 'portalPass',
    label: 'Portal Offscreen Render Pass',
    unit: 'ms / calls',
    reliability: 'MEASURED',
    source: 'ChunkManager.renderPortalView',
    origin: 'Offscreen Portal RenderTarget',
    frequency: 'Por renderização do portal',
    notesPt: 'Frequência real (Hz), resolução do RT, draw calls e chunks opostos visíveis',
  },
  environmentCost: {
    id: 'environmentCost',
    label: 'Ambiente (Sampling + Instanced Batches)',
    unit: 'ms / inst',
    reliability: 'MEASURED',
    source: 'EnvironmentInstancedRenderer',
    origin: 'InstancedMesh Streaming',
    frequency: 'Por quadro / célula',
    notesPt: 'Tempo real de sampling/rebuild e instâncias visíveis reais (sem multiplicadores)',
  },
  particleCost: {
    id: 'particleCost',
    label: 'Partículas & Clima',
    unit: 'ms',
    reliability: 'MEASURED',
    source: 'LavaVolcanicEffects + BlockBreakParticles + PlacedTorchLights + WeatherPrecipitation',
    origin: 'Simuladores de Partículas',
    frequency: 'Por quadro',
    notesPt: 'Tempo real de simulação CPU e atualização de instance buffers de partículas',
  },
};

export interface RenderPassStats {
  calls: number;
  triangles: number;
  points: number;
  lines: number;
}

export interface RenderMetricsSnapshot {
  drawCalls: number;
  triangles: number;
  points: number;
  lines: number;
  activeGeometries: number;
  activeTextures: number;
  programs: number;
  instancedMeshes: number;
  renderedObjects: number;
  shadowCasters: number;
  visibleChunks: number;
  visibleSections: number;
  activeChunks: number;
  loadedChunks: number;
  cachedChunks: number;
  visibleEnvironmentInstances: number;
  visibleEnvironmentBatches: number;
  passes: {
    main: RenderPassStats;
    shadow: RenderPassStats;
    portal: RenderPassStats;
    volumetric: RenderPassStats;
  };
}

export interface WorkerMetricsSnapshot {
  workerCount: number;
  busyWorkers: number;
  idleWorkers: number;
  pendingTasks: number;
  queuedTasks: number;
  resolvingTasks: number;
  completedTasks: number;
  cancelledTasks: number;
  staleTasks: number;
  avgQueueAgeMs: number;
  maxQueueAgeMs: number;
  bytesTransferredTotal: number;
  bytesTransferredRecentPerSec: number;
  executionMs: StagePercentiles;
  queueWaitMs: StagePercentiles;
  generationMs: StagePercentiles;
  terrainSamplingMs: StagePercentiles;
  greedyMeshingMs: StagePercentiles;
  floraGeometryMs: StagePercentiles;
}

export interface PortalProfileSnapshot {
  activeInFrame: boolean;
  rendersTotal: number;
  renderFrequencyHz: number;
  resolutionWidth: number;
  resolutionHeight: number;
  resolutionLabel: string;
  additionalDrawCalls: number;
  additionalTriangles: number;
  cpuPreparationMs: StagePercentiles;
  cpuRenderMs: StagePercentiles;
  gpuRenderMs: StagePercentiles;
  gpuStatus: 'MEASURED' | typeof GPU_TIMING_UNAVAILABLE;
  visibleOppositeChunks: number;
  visibleOppositeSections: number;
  rtBytes: number;
}

export interface VolumetricProfileSnapshot {
  enabled: boolean;
  resolutionWidth: number;
  resolutionHeight: number;
  resolutionLabel: string;
  drawCalls: number;
  triangles: number;
  cpuMs: StagePercentiles;
  gpuMs: StagePercentiles;
  gpuStatus: 'MEASURED' | typeof GPU_TIMING_UNAVAILABLE;
  rtBytes: number;
}

export interface AllCpuStagesSnapshot {
  // Core granular stages requested in spec section 2
  frameTime: StagePercentiles;
  chunkGenerationMs: StagePercentiles;
  terrainSamplingMs: StagePercentiles;
  greedyMeshingMs: StagePercentiles;
  floraGeometryMs: StagePercentiles;
  workerExecutionMs: StagePercentiles;
  workerQueueMs: StagePercentiles;
  chunkFinalizationMs: StagePercentiles;
  gpuBufferUploadMs: StagePercentiles;
  chunkCullingMs: StagePercentiles;
  playerPhysicsMs: StagePercentiles;
  collisionMs: StagePercentiles;
  environmentSamplingMs: StagePercentiles;
  environmentBatchRebuildMs: StagePercentiles;
  entityLogicMs: StagePercentiles;
  entityVisualMs: StagePercentiles;
  lightingMs: StagePercentiles;
  weatherMs: StagePercentiles;
  waterSimulationMs: StagePercentiles;
  lavaSimulationMs: StagePercentiles;
  particleUpdatesMs: StagePercentiles;
  portalPreparationMs: StagePercentiles;
  renderSubmissionMs: StagePercentiles;

  // Legacy compatibility keys mapped cleanly from real measurements
  chunkTickMs: StagePercentiles;
  meshFinalizeMs: StagePercentiles;
  entityLogicalMs: StagePercentiles;
  renderPassCpuMs: StagePercentiles;
  renderPrepMs: StagePercentiles;
  gpuRenderMs: StagePercentiles;
  lightingUpdateMs: StagePercentiles;
  particlesEffectsMs: StagePercentiles;
  particlesWeatherMs: StagePercentiles;
  playerControllerMs: StagePercentiles;
}

export interface PerformanceSnapshot {
  hasMeasuredFrames: boolean;
  frameCount: number;
  fps: number | null;
  frameTime: number;
  p50FrameMs: number;
  p95FrameMs: number;
  p99FrameMs: number;
  maxFrameMs: number;
  avgFrameMs: number;

  gpuFrameMs: StagePercentiles;
  gpuTimerAvailable: boolean;
  gpuStatus: 'MEASURED' | typeof GPU_TIMING_UNAVAILABLE;
  gpuTiming: GpuTimingSnapshot;

  drawCalls: number;
  renderedTriangles: number;
  loadedSubchunks: number;
  activeLogicEntities: number;
  throttledSecondaryEntities: number;
  staticSkippedEntities: number;

  preservedCriticalTasksCount: number;
  queuedChunkTasks: number;
  generatingChunks: number;
  avgQueueAgeMs: number;
  oldestQueueAgeMs: number;
  completedChunkTasks: number;
  cancelledChunkTasks: number;
  staleAbortedChunkTasks: number;

  render: RenderMetricsSnapshot;
  workers: WorkerMetricsSnapshot;
  shadow: ShadowProfileSnapshot;
  portal: PortalProfileSnapshot;
  volumetric: VolumetricProfileSnapshot;
  memory: MemorySnapshot;
  stages: AllCpuStagesSnapshot;

  environmentTotalMs: number;
  particleTotalMs: number;
  activeSmokeParticles: number;
  activeVolcanicParticles: number;
  activeBreakFragments: number;
  activePrecipitationVertices: number;

  profilerOverheadMs: StagePercentiles;
}

const FRAME_ACCUMULATED_STAGES = [
  'chunkTickMs',
  'chunkFinalizationMs',
  'meshFinalizeMs',
  'gpuBufferUploadMs',
  'chunkCullingMs',
  'playerPhysicsMs',
  'collisionMs',
  'playerControllerMs',
  'environmentSamplingMs',
  'environmentBatchRebuildMs',
  'entityLogicMs',
  'entityLogicalMs',
  'entityVisualMs',
  'lightingMs',
  'lightingUpdateMs',
  'weatherMs',
  'waterSimulationMs',
  'lavaSimulationMs',
  'particleUpdatesMs',
  'particlesEffectsMs',
  'particlesWeatherMs',
  'portalPreparationMs',
  'portalRenderCpuMs',
  'volumetricCpuMs',
  'renderSubmissionMs',
  'renderPassCpuMs',
  'renderPrepMs',
] as const;

const FRAME_ACCUMULATED_STAGE_SET: ReadonlySet<string> = new Set(FRAME_ACCUMULATED_STAGES);

export class PerformanceProfiler {
  public static enabled: boolean = true;
  private static runtimeDiagnosticsActive: boolean = true;
  private static overlayOpen: boolean = false;
  public static activeLogicEntities: number = 0;
  public static throttledSecondaryEntities: number = 0;
  public static staticSkippedEntities: number = 0;
  public static cancelledChunkTasks: number = 0;
  public static staleChunkTasks: number = 0;

  // Procedure call counters (main-thread calls; worker procedural runs inside workers)
  public static procHeightCalls: number = 0;
  public static procBlockCalls: number = 0;
  public static procTreeCalls: number = 0;
  public static procCaveCalls: number = 0;

  private static readonly MAX_SAMPLES = 120;
  private static stageSamples: Map<string, NumericRingBuffer> = new Map();
  private static frameStageAccum: Map<string, number> = new Map();
  private static frameStartTime: number = 0;
  private static inFrame: boolean = false;
  private static frameSeq: number = 0;
  private static frameIntervalTimestamps = new NumericRingBuffer(90);
  private static overheadSamples = new NumericRingBuffer(120);
  private static currentFrameOverheadMs: number = 0;

  private static gpuTimer = new WebGLGpuTimerManager();
  private static shadowObserver = new ShadowPassObserver();
  private static memoryAccountant = new MemoryAccountant();

  // Render pass accumulators for the current frame
  private static framePassStats: Record<'main' | 'shadow' | 'portal' | 'volumetric', RenderPassStats> = {
    main: { calls: 0, triangles: 0, points: 0, lines: 0 },
    shadow: { calls: 0, triangles: 0, points: 0, lines: 0 },
    portal: { calls: 0, triangles: 0, points: 0, lines: 0 },
    volumetric: { calls: 0, triangles: 0, points: 0, lines: 0 },
  };
  private static lastCommittedRender: RenderMetricsSnapshot = {
    drawCalls: 0,
    triangles: 0,
    points: 0,
    lines: 0,
    activeGeometries: 0,
    activeTextures: 0,
    programs: 0,
    instancedMeshes: 0,
    renderedObjects: 0,
    shadowCasters: 0,
    visibleChunks: 0,
    visibleSections: 0,
    activeChunks: 0,
    loadedChunks: 0,
    cachedChunks: 0,
    visibleEnvironmentInstances: 0,
    visibleEnvironmentBatches: 0,
    passes: {
      main: { calls: 0, triangles: 0, points: 0, lines: 0 },
      shadow: { calls: 0, triangles: 0, points: 0, lines: 0 },
      portal: { calls: 0, triangles: 0, points: 0, lines: 0 },
      volumetric: { calls: 0, triangles: 0, points: 0, lines: 0 },
    },
  };

  // Worker telemetry state
  private static workerState = {
    workerCount: 0,
    busyWorkers: 0,
    idleWorkers: 0,
    queuedTasks: 0,
    resolvingTasks: 0,
    completedTasks: 0,
    avgQueueAgeMs: 0,
    maxQueueAgeMs: 0,
    bytesTransferredTotal: 0,
    recentTransfers: [] as Array<{ timeMs: number; bytes: number }>,
    recentTransfersHead: 0,
  };

  // Portal telemetry state
  private static portalState = {
    activeInFrame: false,
    rendersTotal: 0,
    renderTimestamps: new NumericRingBuffer(60),
    resolutionWidth: 0,
    resolutionHeight: 0,
    lastDrawCalls: 0,
    lastTriangles: 0,
    visibleOppositeChunks: 0,
    visibleOppositeSections: 0,
    rtBytes: 0,
  };

  // Volumetric telemetry state
  private static volumetricState = {
    enabled: false,
    resolutionWidth: 0,
    resolutionHeight: 0,
    lastDrawCalls: 0,
    lastTriangles: 0,
    rtBytes: 0,
  };

  // Live particle & entity counts
  private static particleCounts = {
    torchSmoke: 0,
    volcanicParticles: 0,
    breakFragments: 0,
    precipitationVertices: 0,
  };

  static {
    PerformanceProfiler.shadowObserver.bindGpuTimer(PerformanceProfiler.gpuTimer);
  }

  public static get activeBufferBytes(): number {
    return PerformanceProfiler.memoryAccountant.getMeasuredBytes();
  }

  public static set activeBufferBytes(bytes: number) {
    if (!Number.isFinite(bytes) || bytes <= 0) {
      PerformanceProfiler.memoryAccountant.removeBufferEntry('__manual_active_buffer_override');
    } else {
      PerformanceProfiler.memoryAccountant.setBufferEntry(
        '__manual_active_buffer_override',
        'chunkGeometry',
        bytes,
        'MEASURED'
      );
    }
  }

  public static setEnabled(enabled: boolean): void {
    PerformanceProfiler.enabled = enabled;
  }

  public static setRuntimeDiagnosticsActive(active: boolean): void {
    PerformanceProfiler.runtimeDiagnosticsActive = Boolean(active);
  }

  public static isRuntimeDiagnosticsActive(): boolean {
    return PerformanceProfiler.runtimeDiagnosticsActive;
  }

  public static setOverlayOpen(open: boolean): void {
    PerformanceProfiler.overlayOpen = Boolean(open);
  }

  public static isOverlayOpen(): boolean {
    return PerformanceProfiler.overlayOpen;
  }

  public static getFpsSummary(): { fps: number | null; hasMeasuredFrames: boolean; frameCount: number } {
    const ts = PerformanceProfiler.frameIntervalTimestamps;
    const frameRing = PerformanceProfiler.stageSamples.get('frameTime');
    const hasMeasuredFrames = Boolean(frameRing && frameRing.length > 0);
    let fps: number | null = null;
    if (ts.length >= 2) {
      const spanMs = ts.last() - ts.first();
      if (spanMs > 0) {
        fps = roundMetric(((ts.length - 1) * 1000) / spanMs, 1);
      }
    } else if (hasMeasuredFrames && frameRing) {
      const p = computePercentilesFromRing(frameRing);
      if (p.avg > 0) fps = roundMetric(1000 / p.avg, 1);
    }
    return {
      fps,
      hasMeasuredFrames,
      frameCount: PerformanceProfiler.frameSeq,
    };
  }

  public static reset(): void {
    PerformanceProfiler.stageSamples.clear();
    PerformanceProfiler.frameStageAccum.clear();
    PerformanceProfiler.frameStartTime = 0;
    PerformanceProfiler.inFrame = false;
    PerformanceProfiler.frameSeq = 0;
    PerformanceProfiler.frameIntervalTimestamps.clear();
    PerformanceProfiler.overheadSamples.clear();
    PerformanceProfiler.currentFrameOverheadMs = 0;

    PerformanceProfiler.activeLogicEntities = 0;
    PerformanceProfiler.throttledSecondaryEntities = 0;
    PerformanceProfiler.staticSkippedEntities = 0;
    PerformanceProfiler.cancelledChunkTasks = 0;
    PerformanceProfiler.staleChunkTasks = 0;
    PerformanceProfiler.procHeightCalls = 0;
    PerformanceProfiler.procBlockCalls = 0;
    PerformanceProfiler.procTreeCalls = 0;
    PerformanceProfiler.procCaveCalls = 0;

    PerformanceProfiler.gpuTimer.reset();
    PerformanceProfiler.shadowObserver.reset();
    PerformanceProfiler.memoryAccountant.reset();

    PerformanceProfiler.framePassStats = {
      main: { calls: 0, triangles: 0, points: 0, lines: 0 },
      shadow: { calls: 0, triangles: 0, points: 0, lines: 0 },
      portal: { calls: 0, triangles: 0, points: 0, lines: 0 },
      volumetric: { calls: 0, triangles: 0, points: 0, lines: 0 },
    };
    PerformanceProfiler.lastCommittedRender = {
      drawCalls: 0,
      triangles: 0,
      points: 0,
      lines: 0,
      activeGeometries: 0,
      activeTextures: 0,
      programs: 0,
      instancedMeshes: 0,
      renderedObjects: 0,
      shadowCasters: 0,
      visibleChunks: 0,
      visibleSections: 0,
      activeChunks: 0,
      loadedChunks: 0,
      cachedChunks: 0,
      visibleEnvironmentInstances: 0,
      visibleEnvironmentBatches: 0,
      passes: {
        main: { calls: 0, triangles: 0, points: 0, lines: 0 },
        shadow: { calls: 0, triangles: 0, points: 0, lines: 0 },
        portal: { calls: 0, triangles: 0, points: 0, lines: 0 },
        volumetric: { calls: 0, triangles: 0, points: 0, lines: 0 },
      },
    };
    PerformanceProfiler.workerState = {
      workerCount: 0,
      busyWorkers: 0,
      idleWorkers: 0,
      queuedTasks: 0,
      resolvingTasks: 0,
      completedTasks: 0,
      avgQueueAgeMs: 0,
      maxQueueAgeMs: 0,
      bytesTransferredTotal: 0,
      recentTransfers: [],
      recentTransfersHead: 0,
    };
    PerformanceProfiler.portalState.activeInFrame = false;
    PerformanceProfiler.portalState.rendersTotal = 0;
    PerformanceProfiler.portalState.renderTimestamps.clear();
    PerformanceProfiler.portalState.resolutionWidth = 0;
    PerformanceProfiler.portalState.resolutionHeight = 0;
    PerformanceProfiler.portalState.lastDrawCalls = 0;
    PerformanceProfiler.portalState.lastTriangles = 0;
    PerformanceProfiler.portalState.visibleOppositeChunks = 0;
    PerformanceProfiler.portalState.visibleOppositeSections = 0;
    PerformanceProfiler.portalState.rtBytes = 0;
    PerformanceProfiler.volumetricState = {
      enabled: false,
      resolutionWidth: 0,
      resolutionHeight: 0,
      lastDrawCalls: 0,
      lastTriangles: 0,
      rtBytes: 0,
    };
    PerformanceProfiler.particleCounts = {
      torchSmoke: 0,
      volcanicParticles: 0,
      breakFragments: 0,
      precipitationVertices: 0,
    };
  }

  public static attachRenderer(gl: any): void {
    if (!PerformanceProfiler.enabled || !gl) return;
    PerformanceProfiler.gpuTimer.attachContext(gl);
    PerformanceProfiler.shadowObserver.attachRenderer(gl);
  }

  public static beginFrame(gl?: any): void {
    if (!PerformanceProfiler.enabled || !PerformanceProfiler.runtimeDiagnosticsActive) return;
    const oh0 = performance.now();
    PerformanceProfiler.frameSeq++;
    PerformanceProfiler.frameStartTime = oh0;
    PerformanceProfiler.inFrame = true;
    PerformanceProfiler.currentFrameOverheadMs = 0;
    PerformanceProfiler.frameStageAccum.clear();

    const fp = PerformanceProfiler.framePassStats;
    fp.main.calls = 0; fp.main.triangles = 0; fp.main.points = 0; fp.main.lines = 0;
    fp.shadow.calls = 0; fp.shadow.triangles = 0; fp.shadow.points = 0; fp.shadow.lines = 0;
    fp.portal.calls = 0; fp.portal.triangles = 0; fp.portal.points = 0; fp.portal.lines = 0;
    fp.volumetric.calls = 0; fp.volumetric.triangles = 0; fp.volumetric.points = 0; fp.volumetric.lines = 0;
    PerformanceProfiler.portalState.activeInFrame = false;

    PerformanceProfiler.gpuTimer.setFrameSeq(PerformanceProfiler.frameSeq);
    PerformanceProfiler.shadowObserver.setFrameSeq(PerformanceProfiler.frameSeq);

    if (gl) {
      PerformanceProfiler.attachRenderer(gl);
      PerformanceProfiler.gpuTimer.poll();
    }

    const fit = PerformanceProfiler.frameIntervalTimestamps;
    fit.push(oh0);
    fit.trimWhileFirstLessThan(oh0 - 2000, 1);

    PerformanceProfiler.currentFrameOverheadMs += performance.now() - oh0;
  }

  public static endFrame(gl?: any): void {
    if (!PerformanceProfiler.enabled || !PerformanceProfiler.runtimeDiagnosticsActive) return;
    const oh0 = performance.now();
    const frameElapsed = oh0 - PerformanceProfiler.frameStartTime;
    PerformanceProfiler.inFrame = false;

    PerformanceProfiler.pushStageSample('frameTime', frameElapsed);

    // Flush per-frame accumulated stages once per frame
    if (PerformanceProfiler.frameStageAccum.size > 0) {
      for (let i = 0; i < FRAME_ACCUMULATED_STAGES.length; i++) {
        const key = FRAME_ACCUMULATED_STAGES[i];
        const val = PerformanceProfiler.frameStageAccum.get(key);
        if (val !== undefined) {
          PerformanceProfiler.pushStageSample(key, val);
        }
      }
      // Also flush any custom frame-accumulated keys
      for (const [k, v] of PerformanceProfiler.frameStageAccum.entries()) {
        if (!FRAME_ACCUMULATED_STAGE_SET.has(k)) {
          PerformanceProfiler.pushStageSample(k, v);
        }
      }
      PerformanceProfiler.frameStageAccum.clear();
    }

    if (gl) {
      PerformanceProfiler.gpuTimer.attachContext(gl);
      PerformanceProfiler.gpuTimer.poll();
      PerformanceProfiler.updateRenderInfo(gl);
    }

    // Commit multi-pass draw stats in-place (zero object allocation per frame)
    const p = PerformanceProfiler.framePassStats;
    const totalCalls = p.main.calls + p.shadow.calls + p.portal.calls + p.volumetric.calls;
    const totalTris =
      p.main.triangles + p.shadow.triangles + p.portal.triangles + p.volumetric.triangles;
    const totalPts = p.main.points + p.shadow.points + p.portal.points + p.volumetric.points;
    const totalLines = p.main.lines + p.shadow.lines + p.portal.lines + p.volumetric.lines;

    const committed = PerformanceProfiler.lastCommittedRender;
    if (totalCalls) committed.drawCalls = totalCalls;
    if (totalTris) committed.triangles = totalTris;
    committed.points = totalPts;
    committed.lines = totalLines;
    committed.passes.main.calls = p.main.calls;
    committed.passes.main.triangles = p.main.triangles;
    committed.passes.main.points = p.main.points;
    committed.passes.main.lines = p.main.lines;
    committed.passes.shadow.calls = p.shadow.calls;
    committed.passes.shadow.triangles = p.shadow.triangles;
    committed.passes.shadow.points = p.shadow.points;
    committed.passes.shadow.lines = p.shadow.lines;
    committed.passes.portal.calls = p.portal.calls;
    committed.passes.portal.triangles = p.portal.triangles;
    committed.passes.portal.points = p.portal.points;
    committed.passes.portal.lines = p.portal.lines;
    committed.passes.volumetric.calls = p.volumetric.calls;
    committed.passes.volumetric.triangles = p.volumetric.triangles;
    committed.passes.volumetric.points = p.volumetric.points;
    committed.passes.volumetric.lines = p.volumetric.lines;

    PerformanceProfiler.currentFrameOverheadMs += performance.now() - oh0;
    PerformanceProfiler.overheadSamples.push(PerformanceProfiler.currentFrameOverheadMs);
  }

  public static recordStage(stage: string, ms: number): void {
    if (!PerformanceProfiler.enabled || !PerformanceProfiler.runtimeDiagnosticsActive) return;
    if (PerformanceProfiler.inFrame) {
      PerformanceProfiler.accumulateStage(stage, ms);
    } else {
      PerformanceProfiler.pushStageSample(stage, ms);
    }
  }

  public static accumulateStage(stage: string, ms: number): void {
    if (!PerformanceProfiler.enabled || !PerformanceProfiler.runtimeDiagnosticsActive) return;
    if (!PerformanceProfiler.inFrame) {
      PerformanceProfiler.pushStageSample(stage, ms);
      return;
    }
    const prev = PerformanceProfiler.frameStageAccum.get(stage) ?? 0;
    PerformanceProfiler.frameStageAccum.set(stage, prev + (ms > 0 ? ms : 0));
  }

  public static pushStageSample(stage: string, ms: number): void {
    if (!PerformanceProfiler.enabled || !PerformanceProfiler.runtimeDiagnosticsActive) return;
    const normalized = stage === 'frameTimeMs' ? 'frameTime' : stage;
    let ring = PerformanceProfiler.stageSamples.get(normalized);
    if (!ring) {
      ring = new NumericRingBuffer(PerformanceProfiler.MAX_SAMPLES);
      PerformanceProfiler.stageSamples.set(normalized, ring);
    }
    ring.push(ms > 0 ? ms : 0);
  }

  // GPU Pass Timers
  public static beginGpuPass(gl: any, passId: GpuPassId): boolean {
    if (!PerformanceProfiler.enabled || !PerformanceProfiler.runtimeDiagnosticsActive) return false;
    PerformanceProfiler.gpuTimer.attachContext(gl);
    return PerformanceProfiler.gpuTimer.beginPass(passId);
  }

  public static endGpuPass(_gl: any, passId: GpuPassId): void {
    if (!PerformanceProfiler.enabled || !PerformanceProfiler.runtimeDiagnosticsActive) return;
    PerformanceProfiler.gpuTimer.endPass(passId);
  }

  public static beginGpuTimer(gl: any): void {
    PerformanceProfiler.beginGpuPass(gl, 'main');
  }

  public static endGpuTimer(gl: any): void {
    PerformanceProfiler.endGpuPass(gl, 'main');
  }

  public static cancelPendingGpuQueries(): number {
    return PerformanceProfiler.gpuTimer.cancelAllPending();
  }

  public static getGpuTimerManager(): WebGLGpuTimerManager {
    return PerformanceProfiler.gpuTimer;
  }

  // Render pass metric capture
  public static recordPassRenderStats(
    passId: 'main' | 'shadow' | 'portal' | 'volumetric',
    stats: RenderPassStats
  ): void {
    if (!PerformanceProfiler.enabled || !PerformanceProfiler.runtimeDiagnosticsActive) return;
    const slot = PerformanceProfiler.framePassStats[passId];
    slot.calls += Math.max(0, stats.calls);
    slot.triangles += Math.max(0, stats.triangles);
    slot.points += Math.max(0, stats.points);
    slot.lines += Math.max(0, stats.lines);
  }

  public static recordMainRenderAfterPass(gl: any): void {
    if (!PerformanceProfiler.enabled || !PerformanceProfiler.runtimeDiagnosticsActive || !gl?.info?.render) return;
    const shadowInFrame = PerformanceProfiler.shadowObserver.getShadowCallsInCurrentFrame();
    const totalCallsAfterMain = gl.info.render.calls ?? 0;
    const totalTrisAfterMain = gl.info.render.triangles ?? 0;
    const mainCalls = Math.max(0, totalCallsAfterMain - shadowInFrame.calls);
    const mainTris = Math.max(0, totalTrisAfterMain - shadowInFrame.triangles);

    PerformanceProfiler.framePassStats.shadow = {
      calls: shadowInFrame.calls,
      triangles: shadowInFrame.triangles,
      points: 0,
      lines: 0,
    };
    PerformanceProfiler.framePassStats.main = {
      calls: mainCalls,
      triangles: mainTris,
      points: gl.info.render.points ?? 0,
      lines: gl.info.render.lines ?? 0,
    };
    PerformanceProfiler.updateRenderInfo(gl);
  }

  public static updateRenderInfo(gl: any): void {
    if (!gl || !gl.info) return;
    const mem = gl.info.memory;
    const geometries = mem?.geometries ?? 0;
    const textures = mem?.textures ?? 0;
    const programs = Array.isArray(gl.info.programs) ? gl.info.programs.length : 0;

    PerformanceProfiler.lastCommittedRender.activeGeometries = geometries;
    PerformanceProfiler.lastCommittedRender.activeTextures = textures;
    PerformanceProfiler.lastCommittedRender.programs = programs;
    PerformanceProfiler.memoryAccountant.updateRendererMemoryInfo(geometries, textures, programs);

    const p = PerformanceProfiler.framePassStats;
    const summedCalls = p.main.calls + p.shadow.calls + p.portal.calls + p.volumetric.calls;
    if (summedCalls === 0 && gl.info.render) {
      PerformanceProfiler.lastCommittedRender.drawCalls = gl.info.render.calls ?? 0;
      PerformanceProfiler.lastCommittedRender.triangles = gl.info.render.triangles ?? 0;
      PerformanceProfiler.lastCommittedRender.points = gl.info.render.points ?? 0;
      PerformanceProfiler.lastCommittedRender.lines = gl.info.render.lines ?? 0;
    }
  }

  public static inspectSceneCounts(scene: any): void {
    if (!PerformanceProfiler.enabled || !PerformanceProfiler.runtimeDiagnosticsActive || !scene || typeof scene.traverse !== 'function') return;
    const t0 = performance.now();
    let instancedMeshes = 0;
    let renderedObjects = 0;
    let shadowCasters = 0;
    let terrainCasters = 0;
    let envCasters = 0;
    let entityCasters = 0;

    const visit = (obj: any, parentVisible: boolean) => {
      if (!obj) return;
      const isVisible = parentVisible && obj.visible !== false;
      if (!isVisible) return;

      if (obj.isMesh || obj.isLine || obj.isLineSegments || obj.isPoints) {
        if (obj.isInstancedMesh) {
          if ((obj.count ?? 0) > 0) {
            instancedMeshes++;
            renderedObjects++;
            if (obj.castShadow) {
              shadowCasters++;
              if (typeof obj.name === 'string' && obj.name.startsWith('env-batch:')) {
                envCasters++;
              } else {
                terrainCasters++;
              }
            }
          }
        } else {
          renderedObjects++;
          if (obj.castShadow) {
            shadowCasters++;
            if (obj.userData?.isTerrainChunk || (typeof obj.name === 'string' && obj.name.startsWith('chunk-'))) {
              terrainCasters++;
            } else {
              entityCasters++;
            }
          }
        }
      }

      const children = obj.children;
      if (children && children.length > 0) {
        for (let i = 0; i < children.length; i++) {
          visit(children[i], true);
        }
      }
    };

    visit(scene, true);
    PerformanceProfiler.lastCommittedRender.instancedMeshes = instancedMeshes;
    PerformanceProfiler.lastCommittedRender.renderedObjects = renderedObjects;
    PerformanceProfiler.lastCommittedRender.shadowCasters = shadowCasters;
    PerformanceProfiler.shadowObserver.updateCasterBreakdown(terrainCasters, envCasters, entityCasters);
    PerformanceProfiler.currentFrameOverheadMs += performance.now() - t0;
  }

  public static updateChunkVisibilityMetrics(stats: Partial<{
    activeChunks: number;
    loadedChunks: number;
    cachedChunks: number;
    visibleChunks: number;
    visibleSections: number;
  }>): void {
    if (stats.activeChunks !== undefined) {
      PerformanceProfiler.lastCommittedRender.activeChunks = stats.activeChunks;
    }
    if (stats.loadedChunks !== undefined) {
      PerformanceProfiler.lastCommittedRender.loadedChunks = stats.loadedChunks;
    }
    if (stats.cachedChunks !== undefined) {
      PerformanceProfiler.lastCommittedRender.cachedChunks = stats.cachedChunks;
    }
    if (stats.visibleChunks !== undefined) {
      PerformanceProfiler.lastCommittedRender.visibleChunks = stats.visibleChunks;
    }
    if (stats.visibleSections !== undefined) {
      PerformanceProfiler.lastCommittedRender.visibleSections = stats.visibleSections;
    }
  }

  public static updateEnvironmentVisibilityMetrics(
    visibleBatches: number,
    visibleInstances: number
  ): void {
    PerformanceProfiler.lastCommittedRender.visibleEnvironmentBatches = visibleBatches;
    PerformanceProfiler.lastCommittedRender.visibleEnvironmentInstances = visibleInstances;
  }

  public static updateEntityMetrics(active: number, throttled: number = 0, skipped: number = 0): void {
    PerformanceProfiler.activeLogicEntities = active;
    PerformanceProfiler.throttledSecondaryEntities = throttled;
    PerformanceProfiler.staticSkippedEntities = skipped;
  }

  public static updateShadowConfig(
    enabled: boolean,
    mapWidth: number,
    mapHeight: number,
    intervalFrames: number
  ): void {
    PerformanceProfiler.shadowObserver.setConfiguredState(enabled, mapWidth, mapHeight, intervalFrames);
    const rtBytes = enabled && mapWidth > 0 ? mapWidth * mapHeight * 4 : 0;
    PerformanceProfiler.memoryAccountant.setBufferEntry(
      'shadow_map_rt',
      'shadowRenderTarget',
      rtBytes,
      rtBytes > 0 ? 'ESTIMATED' : 'MEASURED'
    );
  }

  // Worker telemetry updates
  public static updateWorkerPoolState(stats: {
    workerCount: number;
    busyWorkers: number;
    idleWorkers: number;
    queuedTasks: number;
    resolvingTasks: number;
    avgQueueAgeMs: number;
    maxQueueAgeMs: number;
  }): void {
    PerformanceProfiler.workerState.workerCount = stats.workerCount;
    PerformanceProfiler.workerState.busyWorkers = stats.busyWorkers;
    PerformanceProfiler.workerState.idleWorkers = stats.idleWorkers;
    PerformanceProfiler.workerState.queuedTasks = stats.queuedTasks;
    PerformanceProfiler.workerState.resolvingTasks = stats.resolvingTasks;
    PerformanceProfiler.workerState.avgQueueAgeMs = roundMetric(stats.avgQueueAgeMs, 2);
    PerformanceProfiler.workerState.maxQueueAgeMs = roundMetric(stats.maxQueueAgeMs, 2);
  }

  public static recordWorkerTaskDispatched(queueWaitMs: number): void {
    if (!PerformanceProfiler.enabled) return;
    PerformanceProfiler.pushStageSample('workerQueueMs', queueWaitMs);
  }

  public static recordWorkerTaskCompleted(perf: {
    terrainSamplingMs?: number;
    chunkGenerationMs?: number;
    greedyMeshingMs?: number;
    floraGeometryMs?: number;
    workerExecutionMs?: number;
    bytesTransferred?: number;
  }): void {
    if (!PerformanceProfiler.enabled) return;
    PerformanceProfiler.workerState.completedTasks++;
    if (perf.terrainSamplingMs !== undefined) {
      PerformanceProfiler.pushStageSample('terrainSamplingMs', perf.terrainSamplingMs);
    }
    if (perf.chunkGenerationMs !== undefined) {
      PerformanceProfiler.pushStageSample('chunkGenerationMs', perf.chunkGenerationMs);
    }
    if (perf.greedyMeshingMs !== undefined) {
      PerformanceProfiler.pushStageSample('greedyMeshingMs', perf.greedyMeshingMs);
    }
    if (perf.floraGeometryMs !== undefined) {
      PerformanceProfiler.pushStageSample('floraGeometryMs', perf.floraGeometryMs);
    }
    if (perf.workerExecutionMs !== undefined) {
      PerformanceProfiler.pushStageSample('workerExecutionMs', perf.workerExecutionMs);
    }
    if (perf.bytesTransferred !== undefined && perf.bytesTransferred > 0) {
      const now = performance.now();
      const ws = PerformanceProfiler.workerState;
      ws.bytesTransferredTotal += perf.bytesTransferred;
      ws.recentTransfers.push({
        timeMs: now,
        bytes: perf.bytesTransferred,
      });
      while (
        ws.recentTransfersHead < ws.recentTransfers.length &&
        now - ws.recentTransfers[ws.recentTransfersHead].timeMs > 1000
      ) {
        ws.recentTransfersHead++;
      }
      if (ws.recentTransfersHead >= ws.recentTransfers.length) {
        ws.recentTransfers.length = 0;
        ws.recentTransfersHead = 0;
      } else if (ws.recentTransfersHead > 64 && ws.recentTransfersHead * 2 >= ws.recentTransfers.length) {
        ws.recentTransfers.splice(0, ws.recentTransfersHead);
        ws.recentTransfersHead = 0;
      }
    }
  }

  // Portal telemetry updates
  public static recordPortalRender(stats: {
    resolutionWidth: number;
    resolutionHeight: number;
    drawCalls: number;
    triangles: number;
    points: number;
    lines: number;
    prepCpuMs: number;
    renderCpuMs: number;
    visibleOppositeChunks: number;
    visibleOppositeSections: number;
    rtBytes: number;
  }): void {
    if (!PerformanceProfiler.enabled || !PerformanceProfiler.runtimeDiagnosticsActive) return;
    const now = performance.now();
    const ps = PerformanceProfiler.portalState;
    ps.activeInFrame = true;
    ps.rendersTotal++;
    ps.resolutionWidth = stats.resolutionWidth;
    ps.resolutionHeight = stats.resolutionHeight;
    ps.lastDrawCalls = stats.drawCalls;
    ps.lastTriangles = stats.triangles;
    ps.visibleOppositeChunks = stats.visibleOppositeChunks;
    ps.visibleOppositeSections = stats.visibleOppositeSections;
    ps.rtBytes = stats.rtBytes;
    ps.renderTimestamps.push(now);
    ps.renderTimestamps.trimWhileFirstLessThan(now - 3000, 1);

    PerformanceProfiler.recordPassRenderStats('portal', {
      calls: stats.drawCalls,
      triangles: stats.triangles,
      points: stats.points,
      lines: stats.lines,
    });
    PerformanceProfiler.accumulateStage('portalPreparationMs', stats.prepCpuMs);
    PerformanceProfiler.accumulateStage('portalRenderCpuMs', stats.renderCpuMs);
    PerformanceProfiler.memoryAccountant.setBufferEntry(
      'portal_render_target',
      'portalRenderTarget',
      stats.rtBytes,
      'ESTIMATED'
    );
  }

  // Volumetric clouds telemetry updates
  public static recordVolumetricRender(stats: {
    enabled: boolean;
    resolutionWidth: number;
    resolutionHeight: number;
    drawCalls: number;
    triangles: number;
    cpuMs: number;
    rtBytes: number;
  }): void {
    if (!PerformanceProfiler.enabled || !PerformanceProfiler.runtimeDiagnosticsActive) return;
    const vs = PerformanceProfiler.volumetricState;
    vs.enabled = stats.enabled;
    vs.resolutionWidth = stats.resolutionWidth;
    vs.resolutionHeight = stats.resolutionHeight;
    vs.lastDrawCalls = stats.drawCalls;
    vs.lastTriangles = stats.triangles;
    vs.rtBytes = stats.rtBytes;

    if (stats.drawCalls > 0) {
      PerformanceProfiler.recordPassRenderStats('volumetric', {
        calls: stats.drawCalls,
        triangles: stats.triangles,
        points: 0,
        lines: 0,
      });
    }
    PerformanceProfiler.accumulateStage('volumetricCpuMs', stats.cpuMs);
    PerformanceProfiler.memoryAccountant.setBufferEntry(
      'volumetric_clouds_rt',
      'volumetricRenderTarget',
      stats.rtBytes,
      'ESTIMATED'
    );
  }

  // Memory & Resource lifecycle API
  public static setMemoryBufferBytes(
    key: string,
    category: BufferCategory,
    bytes: number,
    reliability: ReliabilityTag = 'MEASURED'
  ): void {
    PerformanceProfiler.memoryAccountant.setBufferEntry(key, category, bytes, reliability);
  }

  public static removeMemoryBufferEntry(key: string): void {
    PerformanceProfiler.memoryAccountant.removeBufferEntry(key);
  }

  public static recordResourceCreated(type: TrackedResourceType, count: number = 1): void {
    PerformanceProfiler.memoryAccountant.recordResourceCreated(type, count);
  }

  public static recordResourceDisposed(type: TrackedResourceType, count: number = 1): void {
    PerformanceProfiler.memoryAccountant.recordResourceDisposed(type, count);
  }

  public static recordMemoryTrendSample(): number {
    return PerformanceProfiler.memoryAccountant.recordTrendSample();
  }

  public static getMemoryLeakDiagnostics(): MemoryLeakDiagnostics {
    const ws = PerformanceProfiler.workerState;
    return PerformanceProfiler.memoryAccountant.getLeakDiagnostics({
      workerCount: ws.workerCount,
      busyWorkers: ws.busyWorkers,
      queuedTasks: ws.queuedTasks,
      resolvingTasks: ws.resolvingTasks,
    });
  }

  public static setParticleCounts(partial: Partial<typeof PerformanceProfiler.particleCounts>): void {
    Object.assign(PerformanceProfiler.particleCounts, partial);
  }

  public static incProcHeightCalls(): void {
    PerformanceProfiler.procHeightCalls++;
  }
  public static incProcBlockCalls(): void {
    PerformanceProfiler.procBlockCalls++;
  }
  public static incProcTreeCalls(): void {
    PerformanceProfiler.procTreeCalls++;
  }
  public static incProcCaveCalls(): void {
    PerformanceProfiler.procCaveCalls++;
  }

  public static getStagePercentiles(stage: string): StagePercentiles {
    const normalized = stage === 'frameTimeMs' ? 'frameTime' : stage;
    const ring = PerformanceProfiler.stageSamples.get(normalized);
    if (!ring || ring.length === 0) {
      return { p50: 0, p95: 0, p99: 0, max: 0, avg: 0, min: 0, samples: 0, last: 0 };
    }
    return computePercentilesFromRing(ring);
  }

  public static getDiagnosticReport(tag?: string): any {
    const snap = PerformanceProfiler.getSnapshot();
    return {
      tag: tag ?? 'runtime',
      buildMode:
        typeof import.meta !== 'undefined' && (import.meta as any).env?.MODE
          ? (import.meta as any).env.MODE
          : 'node',
      environment: typeof window !== 'undefined' ? 'browser' : 'headless',
      measurementLimitations: {
        gpuTiming: snap.gpuStatus,
        jsHeap: snap.memory.jsHeapReliability,
        vramEstimate: snap.memory.estimatedGpuReliability,
      },
      activeBufferBytes: snap.memory.measuredEngineBuffersBytes,
      cancelledTasks: PerformanceProfiler.cancelledChunkTasks,
      staleTasks: PerformanceProfiler.staleChunkTasks,
      stages: Object.fromEntries(
        Array.from(PerformanceProfiler.stageSamples.keys()).map((k) => [
          k,
          PerformanceProfiler.getStagePercentiles(k),
        ])
      ),
      snapshot: snap,
    };
  }

  public static getSnapshot(): PerformanceSnapshot {
    const frameP = PerformanceProfiler.getStagePercentiles('frameTime');
    const hasMeasuredFrames = frameP.samples > 0;

    // Real FPS derived strictly from RAF frame timestamps when >= 2 frames recorded; never clamped/faked
    let realFps: number | null = null;
    const ts = PerformanceProfiler.frameIntervalTimestamps;
    if (ts.length >= 2) {
      const spanMs = ts.last() - ts.first();
      if (spanMs > 0) {
        realFps = roundMetric(((ts.length - 1) * 1000) / spanMs, 1);
      }
    } else if (hasMeasuredFrames && frameP.avg > 0) {
      realFps = roundMetric(1000 / frameP.avg, 1);
    }

    const gpuSnap = PerformanceProfiler.gpuTimer.getSnapshot();
    const shadowSnap = PerformanceProfiler.shadowObserver.getSnapshot(gpuSnap);
    const memSnap = PerformanceProfiler.memoryAccountant.getSnapshot(
      PerformanceProfiler.lastCommittedRender.loadedChunks,
      PerformanceProfiler.activeLogicEntities
    );

    const now = performance.now();
    let recentBytes = 0;
    const ws = PerformanceProfiler.workerState;
    for (let i = ws.recentTransfersHead; i < ws.recentTransfers.length; i++) {
      if (now - ws.recentTransfers[i].timeMs <= 1000) {
        recentBytes += ws.recentTransfers[i].bytes;
      }
    }

    let portalFreqHz = 0;
    const pTs = PerformanceProfiler.portalState.renderTimestamps;
    if (pTs.length >= 2) {
      const spanSec = (pTs.last() - pTs.first()) / 1000;
      if (spanSec > 0.05) {
        portalFreqHz = roundMetric((pTs.length - 1) / spanSec, 2);
      }
    }

    const chunkGenerationMs = PerformanceProfiler.getStagePercentiles('chunkGenerationMs');
    const terrainSamplingMs = PerformanceProfiler.getStagePercentiles('terrainSamplingMs');
    const greedyMeshingMs = PerformanceProfiler.getStagePercentiles('greedyMeshingMs');
    const floraGeometryMs = PerformanceProfiler.getStagePercentiles('floraGeometryMs');
    const workerExecutionMs = PerformanceProfiler.getStagePercentiles('workerExecutionMs');
    const workerQueueMs = PerformanceProfiler.getStagePercentiles('workerQueueMs');
    const chunkFinalizationMs = PerformanceProfiler.getStagePercentiles('chunkFinalizationMs');
    const gpuBufferUploadMs = PerformanceProfiler.getStagePercentiles('gpuBufferUploadMs');
    const chunkCullingMs = PerformanceProfiler.getStagePercentiles('chunkCullingMs');
    const playerPhysicsMs = PerformanceProfiler.getStagePercentiles('playerPhysicsMs');
    const collisionMs = PerformanceProfiler.getStagePercentiles('collisionMs');
    const environmentSamplingMs = PerformanceProfiler.getStagePercentiles('environmentSamplingMs');
    const environmentBatchRebuildMs = PerformanceProfiler.getStagePercentiles('environmentBatchRebuildMs');
    const entityLogicMs = PerformanceProfiler.getStagePercentiles('entityLogicMs');
    const entityVisualMs = PerformanceProfiler.getStagePercentiles('entityVisualMs');
    const lightingMs = PerformanceProfiler.getStagePercentiles('lightingMs');
    const weatherMs = PerformanceProfiler.getStagePercentiles('weatherMs');
    const waterSimulationMs = PerformanceProfiler.getStagePercentiles('waterSimulationMs');
    const lavaSimulationMs = PerformanceProfiler.getStagePercentiles('lavaSimulationMs');
    const particleUpdatesMs = PerformanceProfiler.getStagePercentiles('particleUpdatesMs');
    const portalPreparationMs = PerformanceProfiler.getStagePercentiles('portalPreparationMs');
    const renderSubmissionMs = PerformanceProfiler.getStagePercentiles('renderSubmissionMs');
    const chunkTickMs = PerformanceProfiler.getStagePercentiles('chunkTickMs');
    const renderPrepMs = PerformanceProfiler.getStagePercentiles('renderPrepMs');
    const playerControllerMs = PerformanceProfiler.getStagePercentiles('playerControllerMs');

    const ps = PerformanceProfiler.portalState;
    const vs = PerformanceProfiler.volumetricState;
    const pc = PerformanceProfiler.particleCounts;

    return {
      hasMeasuredFrames,
      frameCount: PerformanceProfiler.frameSeq,
      fps: realFps,
      frameTime: frameP.avg,
      p50FrameMs: frameP.p50,
      p95FrameMs: frameP.p95,
      p99FrameMs: frameP.p99,
      maxFrameMs: frameP.max,
      avgFrameMs: frameP.avg,

      gpuFrameMs: gpuSnap.frameGpuStats,
      gpuTimerAvailable: gpuSnap.available,
      gpuStatus: gpuSnap.status,
      gpuTiming: gpuSnap,

      drawCalls: PerformanceProfiler.lastCommittedRender.drawCalls,
      renderedTriangles: PerformanceProfiler.lastCommittedRender.triangles,
      loadedSubchunks: PerformanceProfiler.lastCommittedRender.visibleSections,
      activeLogicEntities: PerformanceProfiler.activeLogicEntities,
      throttledSecondaryEntities: PerformanceProfiler.throttledSecondaryEntities,
      staticSkippedEntities: PerformanceProfiler.staticSkippedEntities,

      preservedCriticalTasksCount: 0,
      queuedChunkTasks: ws.queuedTasks,
      generatingChunks: ws.busyWorkers,
      avgQueueAgeMs: ws.avgQueueAgeMs,
      oldestQueueAgeMs: ws.maxQueueAgeMs,
      completedChunkTasks: ws.completedTasks,
      cancelledChunkTasks: PerformanceProfiler.cancelledChunkTasks,
      staleAbortedChunkTasks: PerformanceProfiler.staleChunkTasks,

      render: {
        ...PerformanceProfiler.lastCommittedRender,
        passes: {
          main: { ...PerformanceProfiler.lastCommittedRender.passes.main },
          shadow: { ...PerformanceProfiler.lastCommittedRender.passes.shadow },
          portal: { ...PerformanceProfiler.lastCommittedRender.passes.portal },
          volumetric: { ...PerformanceProfiler.lastCommittedRender.passes.volumetric },
        },
      },

      workers: {
        workerCount: ws.workerCount,
        busyWorkers: ws.busyWorkers,
        idleWorkers: ws.idleWorkers,
        pendingTasks: ws.queuedTasks + ws.resolvingTasks,
        queuedTasks: ws.queuedTasks,
        resolvingTasks: ws.resolvingTasks,
        completedTasks: ws.completedTasks,
        cancelledTasks: PerformanceProfiler.cancelledChunkTasks,
        staleTasks: PerformanceProfiler.staleChunkTasks,
        avgQueueAgeMs: ws.avgQueueAgeMs,
        maxQueueAgeMs: ws.maxQueueAgeMs,
        bytesTransferredTotal: ws.bytesTransferredTotal,
        bytesTransferredRecentPerSec: recentBytes,
        executionMs: workerExecutionMs,
        queueWaitMs: workerQueueMs,
        generationMs: chunkGenerationMs,
        terrainSamplingMs,
        greedyMeshingMs,
        floraGeometryMs,
      },

      shadow: shadowSnap,

      portal: {
        activeInFrame: ps.activeInFrame,
        rendersTotal: ps.rendersTotal,
        renderFrequencyHz: portalFreqHz,
        resolutionWidth: ps.resolutionWidth,
        resolutionHeight: ps.resolutionHeight,
        resolutionLabel:
          ps.resolutionWidth > 0 ? `${ps.resolutionWidth}x${ps.resolutionHeight}` : 'INACTIVE',
        additionalDrawCalls: ps.lastDrawCalls,
        additionalTriangles: ps.lastTriangles,
        cpuPreparationMs: portalPreparationMs,
        cpuRenderMs: PerformanceProfiler.getStagePercentiles('portalRenderCpuMs'),
        gpuRenderMs: gpuSnap.passes.portal.stats,
        gpuStatus: gpuSnap.passes.portal.status,
        visibleOppositeChunks: ps.visibleOppositeChunks,
        visibleOppositeSections: ps.visibleOppositeSections,
        rtBytes: ps.rtBytes,
      },

      volumetric: {
        enabled: vs.enabled,
        resolutionWidth: vs.resolutionWidth,
        resolutionHeight: vs.resolutionHeight,
        resolutionLabel:
          vs.enabled && vs.resolutionWidth > 0
            ? `${vs.resolutionWidth}x${vs.resolutionHeight}`
            : 'INACTIVE',
        drawCalls: vs.lastDrawCalls,
        triangles: vs.lastTriangles,
        cpuMs: PerformanceProfiler.getStagePercentiles('volumetricCpuMs'),
        gpuMs: gpuSnap.passes.volumetric.stats,
        gpuStatus: gpuSnap.passes.volumetric.status,
        rtBytes: vs.rtBytes,
      },

      memory: memSnap,

      stages: {
        frameTime: frameP,
        chunkGenerationMs,
        terrainSamplingMs,
        greedyMeshingMs,
        floraGeometryMs,
        workerExecutionMs,
        workerQueueMs,
        chunkFinalizationMs,
        gpuBufferUploadMs,
        chunkCullingMs,
        playerPhysicsMs,
        collisionMs,
        environmentSamplingMs,
        environmentBatchRebuildMs,
        entityLogicMs,
        entityVisualMs,
        lightingMs,
        weatherMs,
        waterSimulationMs,
        lavaSimulationMs,
        particleUpdatesMs,
        portalPreparationMs,
        renderSubmissionMs,

        // Legacy mappings
        chunkTickMs,
        meshFinalizeMs: chunkFinalizationMs,
        entityLogicalMs: entityLogicMs,
        renderPassCpuMs: renderSubmissionMs,
        renderPrepMs,
        gpuRenderMs: gpuSnap.frameGpuStats,
        lightingUpdateMs: lightingMs,
        particlesEffectsMs: particleUpdatesMs,
        particlesWeatherMs: weatherMs,
        playerControllerMs,
      },

      environmentTotalMs: roundMetric(
        environmentSamplingMs.avg + environmentBatchRebuildMs.avg
      ),
      particleTotalMs: particleUpdatesMs.avg,
      activeSmokeParticles: pc.torchSmoke,
      activeVolcanicParticles: pc.volcanicParticles,
      activeBreakFragments: pc.breakFragments,
      activePrecipitationVertices: pc.precipitationVertices,

      profilerOverheadMs: computePercentilesFromRing(PerformanceProfiler.overheadSamples),
    };
  }
}
