import React, { useEffect, useState } from 'react';
import { useSettingsStore } from '../store/settingsStore';
import { useNavigationStore } from '../store/navigationStore';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Cpu,
  HardDrive,
  Layers,
  ShieldAlert,
  RefreshCw,
} from 'lucide-react';
import {
  PerformanceProfiler,
  PerformanceSnapshot,
  PHASE4_METRIC_DESCRIPTORS,
  GPU_TIMING_UNAVAILABLE,
  type ReliabilityTag,
} from '../utils/PerformanceProfiler';
import {
  AdaptivePerformanceManager,
  AdaptivePerformanceSnapshot,
} from '../utils/AdaptivePerformanceManager';
import { useViewportHudMode } from './game/useViewportHudMode';

function formatBytesMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(2);
}

function formatBytesCompact(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function ReliabilityBadge({ tag, labelOverride }: { tag: ReliabilityTag; labelOverride?: string }) {
  const styles =
    tag === 'MEASURED'
      ? 'bg-emerald-950/90 text-emerald-300 border-emerald-500/40'
      : tag === 'ESTIMATED'
      ? 'bg-amber-950/90 text-amber-300 border-amber-500/40'
      : 'bg-rose-950/90 text-rose-300 border-rose-500/40';
  const text =
    labelOverride ?? (tag === 'MEASURED' ? 'MEDIDO' : tag === 'ESTIMATED' ? 'ESTIMADO' : 'INDISPONÍVEL');
  return (
    <span className={`px-1 py-0.2 rounded text-[8px] font-bold border uppercase tracking-tight ${styles}`}>
      {text}
    </span>
  );
}

const CPU_STAGE_ROWS: Array<{ key: keyof PerformanceSnapshot['stages']; label: string }> = [
  { key: 'frameTime', label: 'CPU Frame Total' },
  { key: 'renderSubmissionMs', label: 'Render Submission' },
  { key: 'chunkTickMs', label: 'ChunkManager Tick' },
  { key: 'chunkCullingMs', label: 'Chunk Culling' },
  { key: 'chunkFinalizationMs', label: 'Chunk Finalization' },
  { key: 'gpuBufferUploadMs', label: 'GPU Buffer Upload' },
  { key: 'waterSimulationMs', label: 'Water Simulation' },
  { key: 'lavaSimulationMs', label: 'Lava Simulation' },
  { key: 'playerPhysicsMs', label: 'Player Physics' },
  { key: 'collisionMs', label: 'Collision Checks' },
  { key: 'environmentSamplingMs', label: 'Environment Sampling' },
  { key: 'environmentBatchRebuildMs', label: 'Env Batch Rebuild' },
  { key: 'entityLogicMs', label: 'Entity Logic' },
  { key: 'entityVisualMs', label: 'Entity Visual Updates' },
  { key: 'lightingMs', label: 'Lighting & Sky/Shaders' },
  { key: 'weatherMs', label: 'Weather' },
  { key: 'particleUpdatesMs', label: 'Particle Updates' },
  { key: 'portalPreparationMs', label: 'Portal Preparation' },
  { key: 'workerExecutionMs', label: 'Worker Execution (Total)' },
  { key: 'workerQueueMs', label: 'Worker Queue Wait' },
  { key: 'chunkGenerationMs', label: 'Chunk Generation (Worker)' },
  { key: 'terrainSamplingMs', label: 'Terrain Sampling (Worker)' },
  { key: 'greedyMeshingMs', label: 'Greedy Meshing (Worker)' },
  { key: 'floraGeometryMs', label: 'Flora Geometry (Worker)' },
];

export interface DebugMetricsProps {
  embedded?: boolean;
}

export function DebugMetrics({ embedded = false }: DebugMetricsProps) {
  const showDebug = useSettingsStore((s) => s.showDebugOverlay);
  const toggleDebug = useSettingsStore((s) => s.toggleDebugOverlay);
  const showTopControls = useSettingsStore((s) => s.showTopControls);
  const { isCompactHud } = useViewportHudMode();

  const [expanded, setExpanded] = useState(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 768 && window.innerHeight >= 540
  );
  const prevCompactRef = React.useRef(isCompactHud);
  useEffect(() => {
    if (isCompactHud && !prevCompactRef.current) {
      setExpanded(false);
    }
    prevCompactRef.current = isCompactHud;
  }, [isCompactHud]);

  const [activeTab, setActiveTab] = useState<'overview' | 'stages' | 'passes' | 'memory'>('overview');
  const [profSnap, setProfSnap] = useState<PerformanceSnapshot | null>(null);
  const [adaptSnap, setAdaptSnap] = useState<AdaptivePerformanceSnapshot | null>(null);

  const [chunkMeta, setChunkMeta] = useState({
    playerCx: 0,
    playerCz: 0,
    lod1Chunks: 0,
    lod2Chunks: 0,
    lod4Chunks: 0,
    lod8Chunks: 0,
    lod16Chunks: 0,
    lod32Chunks: 0,
    lod64Chunks: 0,
    horizonChunks: 0,
    horizonDistance: 44,
    geometryRebuildsPerSec: 0,
    activeWaterChunks: 0,
    memoryBreakdownBytes: {
      lod1: 0,
      lod2: 0,
      lod4: 0,
      horizon: 0,
    },
  });

  useEffect(() => {
    PerformanceProfiler.setOverlayOpen(showDebug);
    PerformanceProfiler.setRuntimeDiagnosticsActive(showDebug);
    if (!showDebug) {
      return;
    }

    const syncOnce = () => {
      const nav = useNavigationStore.getState();
      if (nav.isInventoryOpen || nav.isCharacterStatusOpen || nav.isSettingsOpen) return;

      const latestProf = PerformanceProfiler.getSnapshot();
      setProfSnap(latestProf);
      setAdaptSnap(AdaptivePerformanceManager.getSnapshot());

      const manager = (window as any).chunkManager;
      if (manager && manager.metrics) {
        const m = manager.metrics;
        setChunkMeta({
          playerCx: m.playerCx ?? 0,
          playerCz: m.playerCz ?? 0,
          lod1Chunks: m.lod1Chunks ?? 0,
          lod2Chunks: m.lod2Chunks ?? 0,
          lod4Chunks: m.lod4Chunks ?? 0,
          lod8Chunks: m.lod8Chunks ?? 0,
          lod16Chunks: m.lod16Chunks ?? 0,
          lod32Chunks: m.lod32Chunks ?? 0,
          lod64Chunks: m.lod64Chunks ?? 0,
          horizonChunks: m.horizonChunks ?? 0,
          horizonDistance: m.horizonDistance ?? 44,
          geometryRebuildsPerSec: m.geometryRebuildsPerSec ?? 0,
          activeWaterChunks: m.activeWaterChunks ?? 0,
          memoryBreakdownBytes: {
            lod1: m.memoryBreakdownBytes?.lod1 ?? 0,
            lod2: m.memoryBreakdownBytes?.lod2 ?? 0,
            lod4: m.memoryBreakdownBytes?.lod4 ?? 0,
            horizon: m.memoryBreakdownBytes?.horizon ?? 0,
          },
        });
      }
    };

    syncOnce();
    const interval = setInterval(syncOnce, 300);
    return () => {
      clearInterval(interval);
    };
  }, [showDebug]);

  useEffect(() => {
    return () => {
      PerformanceProfiler.setOverlayOpen(false);
      PerformanceProfiler.setRuntimeDiagnosticsActive(false);
    };
  }, []);

  const posClass = showTopControls ? 'top-16 right-3' : 'top-3 right-3';
  const realFps =
    showDebug && profSnap?.hasMeasuredFrames && profSnap.fps !== null ? profSnap.fps : null;
  const fpsDisplay = realFps !== null ? `${realFps.toFixed(0)} FPS` : '-- FPS';

  if (!showDebug) {
    return null;
  }

  const fpsColor =
    realFps === null
      ? 'text-neutral-400'
      : realFps >= 55
      ? 'text-emerald-400'
      : realFps >= 30
      ? 'text-amber-400'
      : 'text-rose-400';

  const gpuAvailable = Boolean(profSnap?.gpuTimerAvailable);
  const gpuMeasured = Boolean(profSnap && profSnap.gpuStatus === 'MEASURED');

  const wrapperClass = embedded
    ? 'pointer-events-auto font-mono text-xs select-none max-w-full'
    : `absolute ${posClass} z-30 pointer-events-auto font-mono text-xs select-none max-w-[calc(100vw-16px)]`;

  return (
    <div className={wrapperClass}>
      <div
        className={`bg-neutral-950/95 text-neutral-200 border border-neutral-800 rounded-xl shadow-2xl overflow-x-hidden ${
          expanded
            ? `p-2.5 sm:p-3 w-[min(375px,calc(100vw-16px))] ${
                isCompactHud ? 'max-h-[40dvh] overflow-y-auto' : 'max-h-[calc(100dvh-330px)] overflow-y-auto'
              }`
            : 'px-2.5 py-1.5 w-auto max-w-full'
        }`}
      >
        {/* Header bar */}
        <div className={`flex items-center justify-between gap-2 ${expanded ? 'border-b border-neutral-800 pb-2 mb-2' : ''}`}>
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span className={`font-black tabular-nums whitespace-nowrap ${expanded ? 'text-base' : 'text-xs sm:text-sm'} ${fpsColor}`}>
              {fpsDisplay}
            </span>
            <span className="text-neutral-400 text-[10px] truncate hidden sm:inline">
              {profSnap?.hasMeasuredFrames
                ? `${profSnap.avgFrameMs.toFixed(1)}ms (P95 ${profSnap.p95FrameMs.toFixed(1)})`
                : 'Aguardando...'}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              id="btn-debug-minimize"
              onClick={() => setExpanded(!expanded)}
              className="text-neutral-400 hover:text-neutral-100 p-0.5 sm:p-1 rounded hover:bg-neutral-800 transition-colors cursor-pointer"
              title={expanded ? 'Minimizar' : 'Expandir'}
            >
              {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            <button
              id="btn-debug-close"
              onClick={toggleDebug}
              className="text-neutral-500 hover:text-neutral-300 text-[10px] px-1.5 py-0.5 rounded border border-neutral-700 hover:bg-neutral-800 transition-colors cursor-pointer"
              title="Fechar (F3)"
            >
              F3
            </button>
          </div>
        </div>

        {/* Adaptive Engine 2.0 Live Banner (with honest reliability tags) */}
        {expanded && (
          <div className="mb-2 px-2 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 space-y-1 text-[9px] text-neutral-300">
            <div className="flex items-center justify-between gap-1">
              <span className="flex items-center gap-1 font-semibold truncate">
                <ShieldAlert
                  size={11}
                  className={`shrink-0 ${
                    adaptSnap?.adaptationActive
                      ? adaptSnap.visualQuality.tier > 0
                        ? 'text-amber-300'
                        : 'text-emerald-300'
                      : 'text-cyan-300'
                  }`}
                />
                {adaptSnap?.adaptationActive
                  ? `Adaptativo: ATIVO (CPU T${adaptSnap.visualQuality.cpuTier} GPU T${adaptSnap.visualQuality.gpuTier} MEM T${adaptSnap.visualQuality.memoryTier})`
                  : adaptSnap?.auditStatus === 'DIAGNOSTIC_LOCKED'
                  ? 'Adaptativo: DIAGNÓSTICO'
                  : 'Adaptativo: DESATIVADO'}
              </span>
              <span className="flex items-center gap-1 shrink-0">
                <ReliabilityBadge
                  tag={
                    adaptSnap?.bottleneck.evidenceType === 'measured'
                      ? 'MEASURED'
                      : adaptSnap?.bottleneck.evidenceType === 'estimated'
                      ? 'ESTIMATED'
                      : 'UNAVAILABLE'
                  }
                />
                <span className="text-neutral-500">
                  OH: {profSnap ? profSnap.profilerOverheadMs.avg.toFixed(2) : '0.00'}ms
                </span>
              </span>
            </div>
            {adaptSnap && (
              <div className="flex items-center justify-between gap-1 text-[8px] text-neutral-400">
                <span className="truncate" title={adaptSnap.bottleneck.summaryPt}>
                  {adaptSnap.bottleneck.labelPt}
                  {adaptSnap.visualQuality.activeAdjustmentsPt.length > 0
                    ? ` — ${adaptSnap.visualQuality.activeAdjustmentsPt.slice(0, 2).join(', ')}`
                    : ''}
                </span>
                {adaptSnap.gpuTimingStatus === GPU_TIMING_UNAVAILABLE && (
                  <span className="text-rose-300/90 shrink-0 font-semibold">
                    {GPU_TIMING_UNAVAILABLE}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {expanded && profSnap && (
          <div className="space-y-2 text-[10px]">
            {/* Sub-tab navigation */}
            <div className="grid grid-cols-4 gap-1 bg-neutral-900 p-1 rounded-lg border border-neutral-800 text-[10px]">
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className={`py-1 rounded font-semibold ${
                  activeTab === 'overview'
                    ? 'bg-neutral-800 text-emerald-300'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                F3 Core
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('stages')}
                className={`py-1 rounded font-semibold ${
                  activeTab === 'stages'
                    ? 'bg-neutral-800 text-amber-300'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                CPU/Work
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('passes')}
                className={`py-1 rounded font-semibold ${
                  activeTab === 'passes'
                    ? 'bg-neutral-800 text-cyan-300'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                GPU/Passes
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('memory')}
                className={`py-1 rounded font-semibold ${
                  activeTab === 'memory'
                    ? 'bg-neutral-800 text-purple-300'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Mem/Cat
              </button>
            </div>

            {/* TAB 1: ALL 12 MANDATORY F3 TELEMETRY METRICS */}
            {activeTab === 'overview' && (
              <div className="bg-neutral-900/90 rounded-lg p-2 border border-neutral-800 space-y-1.5">
                {/* 1. CPU FRAME TIME */}
                <div className="border-b border-neutral-800/70 pb-1">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-neutral-200">CPU FRAME TIME</span>
                    <ReliabilityBadge tag="MEASURED" />
                  </div>
                  <div className="flex justify-between text-neutral-400 mt-0.5">
                    <span>Avg / P50 / P95 / P99 / Max:</span>
                    <span className="text-emerald-300 font-semibold">
                      {profSnap.avgFrameMs.toFixed(2)} / {profSnap.p50FrameMs.toFixed(2)} /{' '}
                      {profSnap.p95FrameMs.toFixed(2)} / {profSnap.p99FrameMs.toFixed(2)} /{' '}
                      {profSnap.maxFrameMs.toFixed(2)} ms
                    </span>
                  </div>
                </div>

                {/* 2. GPU FRAME TIME */}
                <div className="border-b border-neutral-800/70 pb-1">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-neutral-200">GPU FRAME TIME</span>
                    <ReliabilityBadge
                      tag={gpuMeasured ? 'MEASURED' : 'UNAVAILABLE'}
                      labelOverride={gpuMeasured ? 'EXT_TIMER' : GPU_TIMING_UNAVAILABLE}
                    />
                  </div>
                  <div className="flex justify-between text-neutral-400 mt-0.5">
                    <span>EXT_disjoint_timer_query_webgl2:</span>
                    {gpuMeasured ? (
                      <span className="text-cyan-300 font-semibold">
                        P50 {profSnap.gpuFrameMs.p50.toFixed(2)} / P95 {profSnap.gpuFrameMs.p95.toFixed(2)} / Max {profSnap.gpuFrameMs.max.toFixed(2)} ms
                      </span>
                    ) : (
                      <span className="text-rose-300 font-semibold">
                        {gpuAvailable ? 'AGUARDANDO QUERIES' : GPU_TIMING_UNAVAILABLE}
                      </span>
                    )}
                  </div>
                </div>

                {/* 3. DRAW CALLS & 4. TRIANGLES */}
                <div className="border-b border-neutral-800/70 pb-1 space-y-0.5">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-neutral-200">DRAW CALLS</span>
                    <span className="text-cyan-300 font-semibold flex items-center gap-1.5">
                      {profSnap.render.drawCalls} calls
                      <ReliabilityBadge tag="MEASURED" />
                    </span>
                  </div>
                  <div className="flex justify-between text-[9px] text-neutral-400">
                    <span>Passes (Main/Shd/Prt/Vol):</span>
                    <span>
                      {profSnap.render.passes.main.calls} / {profSnap.render.passes.shadow.calls} /{' '}
                      {profSnap.render.passes.portal.calls} / {profSnap.render.passes.volumetric.calls}
                    </span>
                  </div>

                  <div className="flex justify-between items-center pt-0.5">
                    <span className="font-bold text-neutral-200">TRIANGLES</span>
                    <span className="text-cyan-300 font-semibold flex items-center gap-1.5">
                      {(profSnap.render.triangles / 1000).toFixed(1)}k tris
                      <ReliabilityBadge tag="MEASURED" />
                    </span>
                  </div>
                  <div className="flex justify-between text-[9px] text-neutral-400">
                    <span>Geo/Tex/Prog/Inst/Obj:</span>
                    <span>
                      {profSnap.render.activeGeometries}/{profSnap.render.activeTextures}/
                      {profSnap.render.programs}/{profSnap.render.instancedMeshes}/
                      {profSnap.render.renderedObjects}
                    </span>
                  </div>
                </div>

                {/* 5. MEMORY */}
                <div className="border-b border-neutral-800/70 pb-1 space-y-0.5">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-neutral-200">MEMORY</span>
                    <span className="text-neutral-300">
                      Buf: <strong className="text-emerald-300">{profSnap.memory.measuredEngineBuffersMb} MB</strong>{' '}
                      <ReliabilityBadge tag="MEASURED" />
                    </span>
                  </div>
                  <div className="flex justify-between text-[9px] text-neutral-400">
                    <span>
                      JS Heap ({profSnap.memory.jsHeapAvailable ? 'MEDIDO' : 'INDISPONÍVEL'}):
                    </span>
                    <span className={profSnap.memory.jsHeapAvailable ? 'text-neutral-200' : 'text-rose-300'}>
                      {profSnap.memory.jsHeapAvailable
                        ? `${profSnap.memory.jsHeapUsedMb}/${profSnap.memory.jsHeapLimitMb} MB`
                        : 'UNAVAILABLE'}
                    </span>
                  </div>
                  <div className="flex justify-between text-[9px] text-neutral-400">
                    <span>VRAM (ESTIMATED):</span>
                    <span className="text-amber-300">
                      ~{profSnap.memory.estimatedGpuMemoryMb} MB ({profSnap.memory.estimatedGpuReliability})
                    </span>
                  </div>
                </div>

                {/* 6. ACTIVE CHUNKS & 7. VISIBLE CHUNKS */}
                <div className="border-b border-neutral-800/70 pb-1 space-y-0.5">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-neutral-200">ACTIVE CHUNKS</span>
                    <span className="text-emerald-300 font-semibold flex items-center gap-1.5">
                      {profSnap.render.activeChunks} act / {profSnap.render.loadedChunks} ld /{' '}
                      {profSnap.render.cachedChunks} cch
                      <ReliabilityBadge tag="MEASURED" />
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-neutral-200">VISIBLE CHUNKS</span>
                    <span className="text-emerald-300 font-semibold flex items-center gap-1.5">
                      {profSnap.render.visibleChunks} chk / {profSnap.render.visibleSections} sec /{' '}
                      {profSnap.render.visibleEnvironmentInstances} env
                      <ReliabilityBadge tag="MEASURED" />
                    </span>
                  </div>
                </div>

                {/* 8. WORKER QUEUE */}
                <div className="border-b border-neutral-800/70 pb-1">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-neutral-200">WORKER QUEUE</span>
                    <span className="text-amber-300 font-semibold flex items-center gap-1.5">
                      {profSnap.workers.busyWorkers}/{profSnap.workers.workerCount} busy •{' '}
                      {profSnap.workers.pendingTasks} pend
                      <ReliabilityBadge tag="MEASURED" />
                    </span>
                  </div>
                  <div className="flex justify-between text-[9px] text-neutral-400">
                    <span>OK/Canc/Stale | Age(max):</span>
                    <span>
                      {profSnap.workers.completedTasks}/{profSnap.workers.cancelledTasks}/
                      {profSnap.workers.staleTasks} | {profSnap.workers.maxQueueAgeMs}ms
                    </span>
                  </div>
                </div>

                {/* 9. SHADOW COST & 10. PORTAL COST */}
                <div className="border-b border-neutral-800/70 pb-1 space-y-0.5">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-neutral-200">SHADOW COST</span>
                    <span className="text-neutral-200 flex items-center gap-1.5">
                      {profSnap.shadow.resolutionLabel} • {profSnap.shadow.shadowDrawCalls}c •{' '}
                      {profSnap.shadow.updateMs.avg.toFixed(2)}ms
                      <ReliabilityBadge tag="MEASURED" />
                    </span>
                  </div>
                  <div className="flex justify-between text-[9px] text-neutral-400">
                    <span>Casters (Terr/Env/Ent) | Hz | GPU:</span>
                    <span>
                      {profSnap.shadow.terrainCasters}/{profSnap.shadow.environmentCasters}/
                      {profSnap.shadow.entityCasters} | {profSnap.shadow.updateFrequencyHz}Hz |{' '}
                      {profSnap.shadow.gpuStatus === 'MEASURED'
                        ? `${profSnap.shadow.gpuUpdateMs.avg.toFixed(2)}ms`
                        : 'UNAVAIL'}
                    </span>
                  </div>

                  <div className="flex justify-between items-center pt-0.5">
                    <span className="font-bold text-neutral-200">PORTAL COST</span>
                    <span className="text-neutral-200 flex items-center gap-1.5">
                      {profSnap.portal.resolutionLabel} • {profSnap.portal.additionalDrawCalls}c •{' '}
                      {profSnap.portal.renderFrequencyHz}Hz
                      <ReliabilityBadge tag="MEASURED" />
                    </span>
                  </div>
                  <div className="flex justify-between text-[9px] text-neutral-400">
                    <span>Prep/Render CPU | Opp Chunks | GPU:</span>
                    <span>
                      {profSnap.portal.cpuPreparationMs.avg.toFixed(2)}/
                      {profSnap.portal.cpuRenderMs.avg.toFixed(2)}ms |{' '}
                      {profSnap.portal.visibleOppositeChunks}c |{' '}
                      {profSnap.portal.gpuStatus === 'MEASURED'
                        ? `${profSnap.portal.gpuRenderMs.avg.toFixed(2)}ms`
                        : 'UNAVAIL'}
                    </span>
                  </div>
                </div>

                {/* 11. ENVIRONMENT COST & 12. PARTICLE COST */}
                <div className="space-y-0.5">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-neutral-200">ENVIRONMENT COST</span>
                    <span className="text-emerald-300 flex items-center gap-1.5">
                      {profSnap.stages.environmentSamplingMs.avg.toFixed(2)}s /{' '}
                      {profSnap.stages.environmentBatchRebuildMs.avg.toFixed(2)}r ms
                      <ReliabilityBadge tag="MEASURED" />
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-neutral-200">PARTICLE COST</span>
                    <span className="text-amber-300 flex items-center gap-1.5">
                      {profSnap.stages.particleUpdatesMs.avg.toFixed(2)}p /{' '}
                      {profSnap.stages.weatherMs.avg.toFixed(2)}w ms
                      <ReliabilityBadge tag="MEASURED" />
                    </span>
                  </div>
                  <div className="flex justify-between text-[9px] text-neutral-400">
                    <span>Counts (Brk/Smk/Volc/Precip):</span>
                    <span>
                      {profSnap.activeBreakFragments}/{profSnap.activeSmokeParticles}/
                      {profSnap.activeVolcanicParticles}/{profSnap.activePrecipitationVertices}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: ALL 22+ CPU STAGES (P50 / P95 / P99 / MAX / AVG) + WORKERS */}
            {activeTab === 'stages' && (
              <div className="space-y-2">
                <div className="bg-neutral-900/90 rounded-lg p-2 border border-neutral-800 max-h-[245px] overflow-y-auto space-y-1 text-[9px]">
                  <div className="flex justify-between font-bold text-amber-300 border-b border-neutral-800 pb-1 sticky top-0 bg-neutral-900">
                    <span className="flex items-center gap-1">
                      <Cpu size={11} />
                      Etapas CPU (ms)
                    </span>
                    <span>Avg | P50 / P95 / P99 / Max</span>
                  </div>
                  {CPU_STAGE_ROWS.map((row) => {
                    const st = profSnap.stages[row.key];
                    return (
                      <div
                        key={row.key}
                        className="flex justify-between items-center border-b border-neutral-800/40 py-0.5"
                      >
                        <span className="text-neutral-300 truncate max-w-[145px]" title={row.label}>
                          {row.label}
                        </span>
                        <span
                          className={
                            st.samples === 0
                              ? 'text-neutral-500'
                              : st.p95 >= 4
                              ? 'text-rose-300 font-semibold'
                              : st.p95 >= 1.5
                              ? 'text-amber-300'
                              : 'text-emerald-300'
                          }
                        >
                          {st.samples === 0
                            ? '0 samples'
                            : `${st.avg.toFixed(2)} | ${st.p50.toFixed(2)}/${st.p95.toFixed(
                                2
                              )}/${st.p99.toFixed(2)}/${st.max.toFixed(2)}`}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Worker Pool Details */}
                <div className="bg-neutral-900/90 rounded-lg p-2 border border-neutral-800 space-y-1 text-[9px]">
                  <div className="flex justify-between font-semibold text-neutral-300 border-b border-neutral-800 pb-1">
                    <span>Pool de Workers ({profSnap.workers.workerCount} threads)</span>
                    <span className="text-cyan-300">
                      Busy: {profSnap.workers.busyWorkers} • Idle: {profSnap.workers.idleWorkers}
                    </span>
                  </div>
                  <div className="flex justify-between text-neutral-400">
                    <span>Fila / Resolving / Concl / Canc / Stale:</span>
                    <span className="text-neutral-200">
                      {profSnap.workers.queuedTasks}/{profSnap.workers.resolvingTasks}/
                      {profSnap.workers.completedTasks}/{profSnap.workers.cancelledTasks}/
                      {profSnap.workers.staleTasks}
                    </span>
                  </div>
                  <div className="flex justify-between text-neutral-400">
                    <span>Bytes Transferidos (Total / Taxa):</span>
                    <span className="text-emerald-300">
                      {formatBytesCompact(profSnap.workers.bytesTransferredTotal)} (
                      {formatBytesCompact(profSnap.workers.bytesTransferredRecentPerSec)}/s)
                    </span>
                  </div>
                  <div className="flex justify-between text-neutral-400">
                    <span>Profiler Overhead (Avg / P95 / Max):</span>
                    <span className="text-neutral-200">
                      {profSnap.profilerOverheadMs.avg.toFixed(3)} /{' '}
                      {profSnap.profilerOverheadMs.p95.toFixed(3)} /{' '}
                      {profSnap.profilerOverheadMs.max.toFixed(3)} ms
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: GPU TIMERS, RENDER PASSES, SHADOW & PORTAL DETAILS */}
            {activeTab === 'passes' && (
              <div className="space-y-2 text-[9px]">
                {/* GPU Timings */}
                <div className="bg-neutral-900/90 rounded-lg p-2 border border-neutral-800 space-y-1">
                  <div className="flex justify-between items-center border-b border-neutral-800 pb-1">
                    <span className="font-bold text-cyan-300 flex items-center gap-1">
                      <Layers size={11} />
                      GPU EXT_disjoint_timer_query_webgl2
                    </span>
                    <ReliabilityBadge
                      tag={gpuMeasured ? 'MEASURED' : 'UNAVAILABLE'}
                      labelOverride={profSnap.gpuStatus}
                    />
                  </div>
                  <div className="flex justify-between text-neutral-400">
                    <span>Queries (Pend / Done / DisjointDrops):</span>
                    <span className="text-neutral-200">
                      {profSnap.gpuTiming.pendingQueries} / {profSnap.gpuTiming.completedQueries} /{' '}
                      {profSnap.gpuTiming.cancelledOrDisjointQueries}
                    </span>
                  </div>
                  {(['main', 'shadow', 'portal', 'volumetric', 'otherRT'] as const).map((pid) => {
                    const p = profSnap.gpuTiming.passes[pid];
                    return (
                      <div key={pid} className="flex justify-between text-neutral-400">
                        <span className="uppercase">{pid}:</span>
                        <span className={p.status === 'MEASURED' ? 'text-emerald-300' : 'text-rose-300'}>
                          {p.status === 'MEASURED'
                            ? `P50 ${p.stats.p50.toFixed(2)} / P95 ${p.stats.p95.toFixed(2)} / Max ${p.stats.max.toFixed(2)} ms (${p.sampleCount})`
                            : GPU_TIMING_UNAVAILABLE}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Shadow & Portal & Volumetric */}
                <div className="bg-neutral-900/90 rounded-lg p-2 border border-neutral-800 space-y-1">
                  <div className="font-bold text-neutral-300 border-b border-neutral-800 pb-1">
                    Shadow Pass & Offscreen Render Targets
                  </div>
                  <div className="flex justify-between text-neutral-400">
                    <span>Shadow ({profSnap.shadow.resolutionLabel}, {profSnap.shadow.updateFrequencyHz}Hz):</span>
                    <span className="text-neutral-200">
                      {profSnap.shadow.shadowDrawCalls} calls / {(profSnap.shadow.shadowTriangles / 1000).toFixed(1)}k tris
                    </span>
                  </div>
                  <div className="flex justify-between text-neutral-400">
                    <span>Shadow Casters (Terr/Env/Ent):</span>
                    <span className="text-amber-300">
                      {profSnap.shadow.terrainCasters} ({profSnap.shadow.estimatedTerrainCasterSharePct}%) /{' '}
                      {profSnap.shadow.environmentCasters} / {profSnap.shadow.entityCasters} (
                      {profSnap.shadow.estimatedEntityCasterSharePct}%)
                    </span>
                  </div>
                  <div className="flex justify-between text-neutral-400">
                    <span>Portal ({profSnap.portal.resolutionLabel}, {profSnap.portal.renderFrequencyHz}Hz):</span>
                    <span className="text-neutral-200">
                      {profSnap.portal.additionalDrawCalls} calls / {profSnap.portal.visibleOppositeChunks} opp chunks ({profSnap.portal.visibleOppositeSections} sec)
                    </span>
                  </div>
                  <div className="flex justify-between text-neutral-400">
                    <span>Volumetric Clouds ({profSnap.volumetric.resolutionLabel}):</span>
                    <span className="text-neutral-200">
                      {profSnap.volumetric.drawCalls} calls / CPU {profSnap.volumetric.cpuMs.avg.toFixed(2)}ms
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: MEMORY ACCOUNTING & RELIABILITY CATALOG */}
            {activeTab === 'memory' && (
              <div className="space-y-2 text-[9px]">
                <div className="bg-neutral-900/90 rounded-lg p-2 border border-neutral-800 space-y-1">
                  <div className="flex justify-between items-center border-b border-neutral-800 pb-1">
                    <span className="font-bold text-purple-300 flex items-center gap-1">
                      <HardDrive size={11} />
                      Contabilidade de Memória (Diferenciada)
                    </span>
                    <button
                      type="button"
                      onClick={() => AdaptivePerformanceManager.captureBaseline()}
                      className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-cyan-300 text-[8px]"
                      title="Capturar baseline P95 atual"
                    >
                      <RefreshCw size={9} />
                      Baseline
                    </button>
                  </div>

                  <div className="flex justify-between text-neutral-400">
                    <span>JS Heap (performance.memory):</span>
                    <span className="flex items-center gap-1">
                      {profSnap.memory.jsHeapAvailable
                        ? `${profSnap.memory.jsHeapUsedMb} / ${profSnap.memory.jsHeapLimitMb} MB`
                        : 'N/D'}
                      <ReliabilityBadge tag={profSnap.memory.jsHeapReliability} />
                    </span>
                  </div>

                  <div className="flex justify-between text-neutral-400">
                    <span>Total Buffers Engine:</span>
                    <span className="flex items-center gap-1 text-emerald-300 font-semibold">
                      {profSnap.memory.measuredEngineBuffersMb} MB
                      <ReliabilityBadge tag="MEASURED" />
                    </span>
                  </div>

                  <div className="flex justify-between text-neutral-400">
                    <span>Chunks / Fluidos / Env / Part:</span>
                    <span className="text-neutral-200">
                      {formatBytesMb(profSnap.memory.measuredCategoryBytes.chunkGeometry)} /{' '}
                      {formatBytesMb(profSnap.memory.measuredCategoryBytes.fluidPools)} /{' '}
                      {formatBytesMb(profSnap.memory.measuredCategoryBytes.environmentBuffers)} /{' '}
                      {formatBytesMb(profSnap.memory.measuredCategoryBytes.particleBuffers)} MB
                    </span>
                  </div>

                  <div className="flex justify-between text-neutral-400">
                    <span>Chunks LOD (1 / 2 / 4 / Horiz):</span>
                    <span className="text-cyan-300">
                      {formatBytesMb(chunkMeta.memoryBreakdownBytes.lod1)} /{' '}
                      {formatBytesMb(chunkMeta.memoryBreakdownBytes.lod2)} /{' '}
                      {formatBytesMb(chunkMeta.memoryBreakdownBytes.lod4)} /{' '}
                      {formatBytesMb(chunkMeta.memoryBreakdownBytes.horizon)} MB
                    </span>
                  </div>

                  <div className="flex justify-between text-neutral-400">
                    <span>RTs (Portal/Vol/Shadow):</span>
                    <span className="text-amber-300">
                      {formatBytesCompact(profSnap.memory.measuredCategoryBytes.portalRenderTarget)} /{' '}
                      {formatBytesCompact(profSnap.memory.measuredCategoryBytes.volumetricRenderTarget)} /{' '}
                      {formatBytesCompact(profSnap.memory.measuredCategoryBytes.shadowRenderTarget)}
                    </span>
                  </div>

                  <div className="flex justify-between text-neutral-400">
                    <span>VRAM Total Aproximada:</span>
                    <span className="flex items-center gap-1 text-amber-300">
                      ~{profSnap.memory.estimatedGpuMemoryMb} MB
                      <ReliabilityBadge tag={profSnap.memory.estimatedGpuReliability} />
                    </span>
                  </div>

                  <div className="flex justify-between text-neutral-400">
                    <span>Recursos (Ativos / Descartados):</span>
                    <span className="text-cyan-300">
                      {profSnap.memory.activeGraphicsResources} / {profSnap.memory.disposedGraphicsResources} (Geo{' '}
                      {profSnap.memory.resourcesByType.geometries.active}, RT{' '}
                      {profSnap.memory.resourcesByType.renderTargets.active}, Tex{' '}
                      {profSnap.memory.resourcesByType.textures.active})
                    </span>
                  </div>
                </div>

                {/* Compact Metric Descriptor Catalog */}
                <div className="bg-neutral-900/90 rounded-lg p-2 border border-neutral-800 max-h-[115px] overflow-y-auto space-y-1">
                  <div className="font-semibold text-neutral-300 border-b border-neutral-800 pb-0.5">
                    Catálogo de Confiabilidade das Fontes
                  </div>
                  {Object.values(PHASE4_METRIC_DESCRIPTORS).map((desc) => (
                    <div key={desc.id} className="border-b border-neutral-800/50 pb-0.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-neutral-200">{desc.label}</span>
                        <ReliabilityBadge tag={desc.reliability} />
                      </div>
                      <div className="text-neutral-500">{desc.source}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Footer summary */}
            <div className="text-[9px] text-neutral-400 pt-1 space-y-0.5 border-t border-neutral-800/80">
              <div className="flex justify-between">
                <span>
                  LOD 1:<strong className="text-white">{chunkMeta.lod1Chunks}</strong>{' '}
                  2:<strong className="text-amber-400">{chunkMeta.lod2Chunks}</strong>{' '}
                  4:<strong className="text-orange-400">{chunkMeta.lod4Chunks}</strong>{' '}
                  8:<strong className="text-sky-300">{chunkMeta.lod8Chunks}</strong>{' '}
                  16:<strong className="text-cyan-300">{chunkMeta.lod16Chunks}</strong>{' '}
                  32:<strong className="text-indigo-300">{chunkMeta.lod32Chunks}</strong>{' '}
                  64:<strong className="text-purple-300">{chunkMeta.lod64Chunks}</strong>
                </span>
                <span className="text-neutral-500 font-mono">
                  [{chunkMeta.playerCx}, {chunkMeta.playerCz}]
                </span>
              </div>
              <div className="flex justify-between text-[8px] text-neutral-500">
                <span>
                  Horizonte {chunkMeta.horizonDistance}c ({chunkMeta.horizonChunks} silhuetas)
                </span>
                <span>
                  Reb: {chunkMeta.geometryRebuildsPerSec}/s • Água: {chunkMeta.activeWaterChunks}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
