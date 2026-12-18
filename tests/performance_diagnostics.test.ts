import assert from 'node:assert/strict';
import {
  computePercentiles,
  GPU_TIMING_UNAVAILABLE,
  MemoryAccountant,
  ShadowPassObserver,
  WebGLGpuTimerManager,
  type WebGL2QueryContextLike,
} from '../src/utils/WebGLDiagnostics';
import { PerformanceProfiler } from '../src/utils/PerformanceProfiler';
import { AdaptivePerformanceManager } from '../src/utils/AdaptivePerformanceManager';

class MockWebGL2TimerContext implements WebGL2QueryContextLike {
  public readonly QUERY_RESULT_AVAILABLE = 0x8867;
  public readonly QUERY_RESULT = 0x8866;
  public readonly TIME_ELAPSED_EXT = 0x88bf;
  public readonly GPU_DISJOINT_EXT = 0x8fbb;

  public extSupported: boolean;
  public disjointNext: boolean = false;
  public activeQuery: { id: number; ready: boolean; resultNs: number; deleted: boolean } | null = null;
  public nextQueryId = 1;
  public createdQueries = new Map<number, { id: number; ready: boolean; resultNs: number; deleted: boolean }>();
  public deletedQueryIds: number[] = [];
  public defaultResultNs = 2_500_000; // 2.5 ms

  constructor(extSupported: boolean = true) {
    this.extSupported = extSupported;
  }

  public getExtension(name: string) {
    if (!this.extSupported || name !== 'EXT_disjoint_timer_query_webgl2') return null;
    return {
      TIME_ELAPSED_EXT: this.TIME_ELAPSED_EXT,
      GPU_DISJOINT_EXT: this.GPU_DISJOINT_EXT,
    };
  }

  public getParameter(pname: number) {
    if (pname === this.GPU_DISJOINT_EXT) {
      const val = this.disjointNext;
      this.disjointNext = false;
      return val;
    }
    return 0;
  }

  public createQuery() {
    const q = {
      id: this.nextQueryId++,
      ready: false,
      resultNs: this.defaultResultNs,
      deleted: false,
    };
    this.createdQueries.set(q.id, q);
    return q;
  }

  public deleteQuery(query: any) {
    if (query && typeof query.id === 'number' && !query.deleted) {
      query.deleted = true;
      this.deletedQueryIds.push(query.id);
    }
  }

  public beginQuery(_target: number, query: any) {
    if (this.activeQuery !== null) {
      throw new Error('Cannot nest active WebGL2 TIME_ELAPSED_EXT query without ending previous');
    }
    this.activeQuery = query;
  }

  public endQuery(_target: number) {
    if (!this.activeQuery) {
      throw new Error('endQuery called with no active query');
    }
    this.activeQuery = null;
  }

  public getQueryParameter(query: any, pname: number) {
    if (pname === this.QUERY_RESULT_AVAILABLE) return Boolean(query.ready);
    if (pname === this.QUERY_RESULT) return query.resultNs;
    return 0;
  }

  public markAllReady(nsOverride?: number) {
    for (const q of this.createdQueries.values()) {
      if (!q.deleted) {
        if (nsOverride !== undefined) q.resultNs = nsOverride;
        q.ready = true;
      }
    }
  }
}

function runTest(name: string, fn: () => void) {
  fn();
  console.log(`PASS: ${name}`);
}

// 1. Percentile calculation determinism
runTest('1. Deterministic percentile computation (P50, P95, P99, max, avg)', () => {
  const empty = computePercentiles([]);
  assert.equal(empty.samples, 0);
  assert.equal(empty.p50, 0);
  assert.equal(empty.p95, 0);
  assert.equal(empty.p99, 0);
  assert.equal(empty.max, 0);
  assert.equal(empty.avg, 0);

  // 1..100 deterministic set
  const seq = Array.from({ length: 100 }, (_, i) => i + 1);
  const stats = computePercentiles(seq);
  assert.equal(stats.samples, 100);
  assert.equal(stats.min, 1);
  assert.equal(stats.p50, 50);
  assert.equal(stats.p95, 95);
  assert.equal(stats.p99, 99);
  assert.equal(stats.max, 100);
  assert.equal(stats.avg, 50.5);
  assert.equal(stats.last, 100);
});

// 2. CPU stage collection, per-frame accumulation & multi-pass draw/triangle aggregation
runTest('2. CPU metrics collection and multi-pass render aggregation', () => {
  PerformanceProfiler.reset();
  PerformanceProfiler.setEnabled(true);

  const mockRenderer = {
    info: {
      memory: { geometries: 42, textures: 9, programs: 6 },
      render: { calls: 110, triangles: 45000, points: 10, lines: 4 },
      programs: [1, 2, 3, 4, 5, 6],
    },
    shadowMap: {
      enabled: true,
      render: (_lights: any[], _scene: any, _camera: any) => {},
    },
  };

  for (let f = 0; f < 5; f++) {
    PerformanceProfiler.beginFrame(mockRenderer);
    PerformanceProfiler.accumulateStage('playerPhysicsMs', 0.4 + f * 0.1);
    PerformanceProfiler.accumulateStage('collisionMs', 0.25);
    PerformanceProfiler.accumulateStage('collisionMs', 0.15); // same-frame accumulate => 0.40
    PerformanceProfiler.accumulateStage('environmentSamplingMs', 0.5);
    PerformanceProfiler.accumulateStage('environmentBatchRebuildMs', 1.2);
    PerformanceProfiler.accumulateStage('entityLogicMs', 0.3);
    PerformanceProfiler.accumulateStage('entityVisualMs', 0.6);
    PerformanceProfiler.accumulateStage('lightingMs', 0.2);
    PerformanceProfiler.accumulateStage('weatherMs', 0.1);
    PerformanceProfiler.accumulateStage('waterSimulationMs', 0.8);
    PerformanceProfiler.accumulateStage('lavaSimulationMs', 0.3);
    PerformanceProfiler.accumulateStage('particleUpdatesMs', 0.2);
    PerformanceProfiler.accumulateStage('chunkCullingMs', 0.35);
    PerformanceProfiler.accumulateStage('chunkFinalizationMs', 1.1);
    PerformanceProfiler.accumulateStage('gpuBufferUploadMs', 0.6);
    PerformanceProfiler.accumulateStage('renderSubmissionMs', 2.4);
    PerformanceProfiler.recordPortalRender({
      resolutionWidth: 512,
      resolutionHeight: 512,
      drawCalls: 18,
      triangles: 4200,
      points: 0,
      lines: 0,
      prepCpuMs: 0.45,
      renderCpuMs: 1.15,
      visibleOppositeChunks: 12,
      visibleOppositeSections: 19,
      rtBytes: 512 * 512 * 4,
    });
    PerformanceProfiler.recordVolumetricRender({
      enabled: true,
      resolutionWidth: 640,
      resolutionHeight: 360,
      drawCalls: 2,
      triangles: 4,
      cpuMs: 0.35,
      rtBytes: 640 * 360 * 4 * 2,
    });
    PerformanceProfiler.recordMainRenderAfterPass(mockRenderer);
    PerformanceProfiler.endFrame(mockRenderer);
  }

  const snap = PerformanceProfiler.getSnapshot();
  assert.equal(snap.hasMeasuredFrames, true);
  assert.equal(snap.frameCount, 5);
  assert.equal(snap.stages.collisionMs.samples, 5);
  assert.equal(snap.stages.collisionMs.avg, 0.4);
  assert.equal(snap.stages.portalPreparationMs.avg, 0.45);
  assert.equal(snap.stages.waterSimulationMs.avg, 0.8);
  assert.equal(snap.stages.lavaSimulationMs.avg, 0.3);
  assert.equal(snap.render.passes.main.calls, 110);
  assert.equal(snap.render.passes.portal.calls, 18);
  assert.equal(snap.render.passes.volumetric.calls, 2);
  assert.equal(snap.render.drawCalls, 130); // real sum across passes, zero multipliers
  assert.equal(snap.render.triangles, 49204);
  assert.equal(snap.render.activeGeometries, 42);
  assert.equal(snap.render.activeTextures, 9);
  assert.equal(snap.render.programs, 6);
  assert.equal(snap.portal.visibleOppositeChunks, 12);
  assert.equal(snap.portal.visibleOppositeSections, 19);
});

// 3. Memory accounting: buffers, geometries, textures, RTs & zero leaks on disposal
runTest('3. Memory accounting & leak-free disposal across buffer/geometry/texture/RT cycles', () => {
  const mem = new MemoryAccountant();

  for (let i = 0; i < 50; i++) {
    mem.setBufferEntry(`chunk:${i}`, 'chunkGeometry', 102400, 'MEASURED');
    mem.setBufferEntry(`env:${i}`, 'environmentBuffers', 2048, 'MEASURED');
    mem.setBufferEntry(`tex:${i}`, 'textures', 4096 * 4, 'ESTIMATED');
    mem.recordResourceCreated('geometries', 1);
    mem.recordResourceCreated('textures', 1);
    mem.recordResourceCreated('renderTargets', 1);
  }

  let snap = mem.getSnapshot(50, 0);
  assert.equal(snap.measuredEngineBuffersBytes, 50 * (102400 + 2048));
  assert.equal(snap.resourcesByType.geometries.active, 50);
  assert.equal(snap.resourcesByType.textures.active, 50);
  assert.equal(snap.resourcesByType.renderTargets.active, 50);
  assert.equal(snap.estimatedGpuReliability, 'ESTIMATED');

  for (let i = 0; i < 50; i++) {
    mem.removeBufferEntry(`chunk:${i}`);
    mem.removeBufferEntry(`env:${i}`);
    mem.removeBufferEntry(`tex:${i}`);
    mem.recordResourceDisposed('geometries', 1);
    mem.recordResourceDisposed('textures', 1);
    mem.recordResourceDisposed('renderTargets', 1);
  }

  snap = mem.getSnapshot(0, 0);
  assert.equal(snap.measuredEngineBuffersBytes, 0);
  assert.equal(snap.estimatedGpuMemoryBytes, 0);
  assert.equal(snap.estimatedGpuReliability, 'UNAVAILABLE');
  assert.equal(snap.resourcesByType.geometries.active, 0);
  assert.equal(snap.resourcesByType.geometries.disposed, 50);
  assert.equal(snap.resourcesByType.textures.active, 0);
  assert.equal(snap.resourcesByType.renderTargets.active, 0);
});

// 4. GPU profiling with EXT_disjoint_timer_query_webgl2 (non-blocking + nested shadow pass)
runTest('4. WebGL2 timer query happy path (non-blocking poll + nested shadow pass)', () => {
  const gl = new MockWebGL2TimerContext(true);
  const timer = new WebGLGpuTimerManager();

  assert.equal(timer.attachContext(gl), true);
  assert.equal(timer.isAvailable(), true);

  // Frame 1: main wraps nested shadow pass; also volumetric and portal passes
  timer.setFrameSeq(1);
  assert.equal(timer.beginPass('main'), true);
  assert.equal(timer.beginPass('shadow'), true);
  timer.endPass('shadow'); // resumes main cleanly without nesting WebGL queries!
  timer.endPass('main');
  assert.equal(timer.beginPass('portal'), true);
  timer.endPass('portal');

  // Non-blocking poll BEFORE GPU completes queries must not block or record premature values
  timer.poll();
  let snap = timer.getSnapshot();
  assert.equal(snap.status, GPU_TIMING_UNAVAILABLE); // no completed queries yet
  assert.equal(snap.pendingQueries, 4); // main segment 1, shadow, main segment 2, portal

  // Mark GPU queries ready with 2.5ms each: main = 5.0ms, shadow = 2.5ms, portal = 2.5ms, total = 10.0ms
  gl.markAllReady(2_500_000);
  timer.poll();

  snap = timer.getSnapshot();
  assert.equal(snap.status, 'MEASURED');
  assert.equal(snap.pendingQueries, 0);
  assert.equal(snap.completedQueries, 4);
  assert.equal(snap.frameGpuStats.last, 10);
  assert.equal(snap.passes.main.status, 'MEASURED');
  assert.equal(snap.passes.main.stats.last, 5);
  assert.equal(snap.passes.shadow.stats.last, 2.5);
  assert.equal(snap.passes.portal.stats.last, 2.5);
  assert.equal(gl.deletedQueryIds.length, 4);
});

// 5. GPU_DISJOINT_EXT invalidation drops pending queries safely
runTest('5. GPU_DISJOINT_EXT invalidation drops tainted queries without corrupting samples', () => {
  const gl = new MockWebGL2TimerContext(true);
  const timer = new WebGLGpuTimerManager();
  timer.attachContext(gl);

  timer.setFrameSeq(1);
  timer.beginPass('main');
  timer.endPass('main');
  assert.equal(timer.getSnapshot().pendingQueries, 1);

  // Trigger hardware disjoint event before poll
  gl.markAllReady(999_000_000);
  gl.disjointNext = true;
  timer.poll();

  const snap = timer.getSnapshot();
  assert.equal(snap.pendingQueries, 0);
  assert.equal(snap.completedQueries, 0);
  assert.equal(snap.cancelledOrDisjointQueries, 1);
  assert.equal(snap.passes.main.disjointDrops, 1);
  assert.equal(snap.passes.main.sampleCount, 0);
  assert.equal(snap.status, GPU_TIMING_UNAVAILABLE);
  assert.equal(gl.deletedQueryIds.length, 1);
});

// 6. Extension unavailability strictly reports GPU_TIMING_UNAVAILABLE (no fake estimates)
runTest('6. Missing EXT_disjoint_timer_query_webgl2 reports GPU_TIMING_UNAVAILABLE with zero fallbacks', () => {
  const glNoExt = new MockWebGL2TimerContext(false);
  const timer = new WebGLGpuTimerManager();

  assert.equal(timer.attachContext(glNoExt), false);
  assert.equal(timer.isAvailable(), false);
  assert.equal(timer.beginPass('main'), false);
  timer.endPass('main');
  timer.poll();

  const snap = timer.getSnapshot();
  assert.equal(snap.available, false);
  assert.equal(snap.status, GPU_TIMING_UNAVAILABLE);
  assert.equal(snap.frameGpuStats.samples, 0);
  assert.equal(snap.passes.main.status, GPU_TIMING_UNAVAILABLE);
  assert.equal(snap.passes.shadow.status, GPU_TIMING_UNAVAILABLE);
  assert.equal(snap.passes.portal.status, GPU_TIMING_UNAVAILABLE);
  assert.equal(snap.passes.volumetric.status, GPU_TIMING_UNAVAILABLE);
  assert.equal(glNoExt.createdQueries.size, 0);
});

// 7. GPU query cancellation and disposal clean up 100% of allocated queries
runTest('7. Cancellation and dispose delete every pending GPU query without leaks', () => {
  const gl = new MockWebGL2TimerContext(true);
  const timer = new WebGLGpuTimerManager();
  timer.attachContext(gl);

  timer.setFrameSeq(1);
  timer.beginPass('main');
  timer.beginPass('shadow');
  const cancelled = timer.cancelAllPending();
  assert.equal(cancelled, 2);
  assert.equal(gl.activeQuery, null); // active segment closed properly before deletion
  assert.equal(gl.deletedQueryIds.length, 2);
  assert.equal(timer.getSnapshot().pendingQueries, 0);

  timer.setFrameSeq(2);
  timer.beginPass('portal');
  timer.endPass('portal');
  timer.dispose();
  assert.equal(gl.deletedQueryIds.length, 3);
  assert.equal(timer.isAvailable(), false);
});

// 8. ShadowPassObserver real draw-call and caster observation
runTest('8. ShadowPassObserver records real shadow draw calls, triangles & updates', () => {
  const observer = new ShadowPassObserver();
  const mockRenderer: any = {
    info: { render: { calls: 0, triangles: 0 } },
    shadowMap: {
      enabled: true,
      autoUpdate: true,
      needsUpdate: true,
      render(lights: any[], _scene: any, _camera: any) {
        if (lights.length > 0) {
          mockRenderer.info.render.calls += 24;
          mockRenderer.info.render.triangles += 18400;
        }
      },
    },
  };

  observer.attachRenderer(mockRenderer);
  observer.setConfiguredState(true, 1536, 1536, 2);
  observer.updateCasterBreakdown(14, 2, 1);

  observer.setFrameSeq(1);
  mockRenderer.shadowMap.render(
    [{ castShadow: true, shadow: { autoUpdate: true, mapSize: { width: 1536, height: 1536 } } }],
    {},
    {}
  );

  const gpuUnavailable = new WebGLGpuTimerManager().getSnapshot();
  const shadowSnap = observer.getSnapshot(gpuUnavailable);
  assert.equal(shadowSnap.enabled, true);
  assert.equal(shadowSnap.resolutionLabel, '1536x1536');
  assert.equal(shadowSnap.shadowDrawCalls, 24);
  assert.equal(shadowSnap.shadowTriangles, 18400);
  assert.equal(shadowSnap.updatesCount, 1);
  assert.equal(shadowSnap.terrainCasters, 14);
  assert.equal(shadowSnap.environmentCasters, 2);
  assert.equal(shadowSnap.entityCasters, 1);
  assert.equal(shadowSnap.gpuStatus, GPU_TIMING_UNAVAILABLE);
});

// 9. AdaptivePerformanceManager diagnostic mode strictly locks quality (zero mutations)
runTest('9. AdaptivePerformanceManager in diagnostic mode does not mutate quality', () => {
  AdaptivePerformanceManager.reset();
  AdaptivePerformanceManager.setExecutionProfile('diagnostic');
  const beforeVisual = { ...AdaptivePerformanceManager.visualState };
  const beforeBudgets = { ...AdaptivePerformanceManager.budgets };

  AdaptivePerformanceManager.evaluateBottlenecksAndAdapt(1000, 16.6);
  AdaptivePerformanceManager.tick(1016);
  const snap = AdaptivePerformanceManager.getSnapshot();

  assert.equal(snap.adaptationActive, false);
  assert.equal(snap.auditStatus, 'DIAGNOSTIC_LOCKED');
  assert.equal(snap.loadPressure, null);
  assert.equal(snap.bottleneck.evidenceType, 'unavailable');
  assert.deepEqual(AdaptivePerformanceManager.visualState, beforeVisual);
  assert.deepEqual(AdaptivePerformanceManager.budgets, beforeBudgets);
  AdaptivePerformanceManager.setExecutionProfile('balanced');
});

// 10. Worker queue telemetry + Profiler overhead benchmark (measurement only, not approval)
runTest('10. Worker pool telemetry & profiler self-overhead measurement', () => {
  PerformanceProfiler.reset();
  PerformanceProfiler.setEnabled(true);

  PerformanceProfiler.updateWorkerPoolState({
    workerCount: 4,
    busyWorkers: 2,
    idleWorkers: 2,
    queuedTasks: 5,
    resolvingTasks: 1,
    avgQueueAgeMs: 12.5,
    maxQueueAgeMs: 41.2,
  });
  PerformanceProfiler.recordWorkerTaskDispatched(15.0);
  PerformanceProfiler.recordWorkerTaskCompleted({
    terrainSamplingMs: 4.2,
    chunkGenerationMs: 6.5,
    greedyMeshingMs: 3.1,
    floraGeometryMs: 0.9,
    workerExecutionMs: 10.5,
    bytesTransferred: 131072,
  });

  const iterations = 1500;
  const benchT0 = performance.now();
  for (let i = 0; i < iterations; i++) {
    PerformanceProfiler.beginFrame();
    PerformanceProfiler.accumulateStage('playerPhysicsMs', 0.5);
    PerformanceProfiler.accumulateStage('collisionMs', 0.2);
    PerformanceProfiler.accumulateStage('lightingMs', 0.1);
    PerformanceProfiler.accumulateStage('weatherMs', 0.1);
    PerformanceProfiler.accumulateStage('particleUpdatesMs', 0.2);
    PerformanceProfiler.endFrame();
  }
  const benchTotalMs = performance.now() - benchT0;
  const perFrameOverheadMs = benchTotalMs / iterations;

  const snap = PerformanceProfiler.getSnapshot();
  assert.equal(snap.workers.workerCount, 4);
  assert.equal(snap.workers.busyWorkers, 2);
  assert.equal(snap.workers.idleWorkers, 2);
  assert.equal(snap.workers.pendingTasks, 6);
  assert.equal(snap.workers.completedTasks, 1);
  assert.equal(snap.workers.bytesTransferredTotal, 131072);
  assert.equal(snap.workers.generationMs.last, 6.5);
  assert.equal(snap.workers.greedyMeshingMs.last, 3.1);

  console.log(
    `INFO: Profiler microbenchmark (${iterations} frames): total=${benchTotalMs.toFixed(
      2
    )}ms, mean=${perFrameOverheadMs.toFixed(4)}ms/frame, selfOverheadAvg=${snap.profilerOverheadMs.avg.toFixed(
      4
    )}ms`
  );
  assert.ok(perFrameOverheadMs < 1.0, `Unexpected excessive profiler overhead: ${perFrameOverheadMs}ms`);
});

console.log('ALL_PERFORMANCE_DIAGNOSTICS_UNIT_TESTS_COMPLETED');
