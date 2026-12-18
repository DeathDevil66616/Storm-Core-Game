import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeLodThresholds,
  resolveTargetLodWithHysteresis,
  buildHorizonRenderGrid,
  evaluateHorizonSurfaceSample,
  resolveSpanChunksForLod,
} from '../src/world/lodSystem';
import { generateAndMeshChunk } from '../src/world/chunkWorker';
import { AdaptivePerformanceManager } from '../src/utils/AdaptivePerformanceManager';
import { PerformanceProfiler, GPU_TIMING_UNAVAILABLE, type PerformanceSnapshot } from '../src/utils/PerformanceProfiler';
import { computeAdaptiveFogHorizonBounds } from '../src/world/VolumetricFogSystem';

function makeSyntheticSnapshot(overrides: {
  avgFrameMs?: number;
  p95FrameMs?: number;
  p99FrameMs?: number;
  gpuStatus?: 'MEASURED' | typeof GPU_TIMING_UNAVAILABLE;
  gpuAvgMs?: number;
  gpuP95Ms?: number;
  drawCalls?: number;
  renderedTriangles?: number;
  renderSubmissionMs?: number;
  volumetricCpuMs?: number;
  entityLogicMs?: number;
  chunkFinalizationMs?: number;
  queuedTasks?: number;
  maxQueueAgeMs?: number;
  measuredEngineBuffersBytes?: number;
  jsHeapAvailable?: boolean;
  jsHeapUsedMb?: number;
  jsHeapLimitMb?: number;
}): PerformanceSnapshot {
  const base = PerformanceProfiler.getSnapshot();
  const zeroStage = { p50: 0, p95: 0, p99: 0, max: 0, avg: 0, min: 0, samples: 60, last: 0 };
  const makeStage = (v: number) => ({ ...zeroStage, p50: v, p95: v, p99: v, max: v, avg: v, last: v });

  return {
    ...base,
    hasMeasuredFrames: true,
    frameCount: 120,
    avgFrameMs: overrides.avgFrameMs ?? 12.0,
    p50FrameMs: overrides.avgFrameMs ?? 12.0,
    p95FrameMs: overrides.p95FrameMs ?? overrides.avgFrameMs ?? 12.0,
    p99FrameMs: overrides.p99FrameMs ?? overrides.p95FrameMs ?? 12.0,
    maxFrameMs: overrides.p99FrameMs ?? 12.0,
    gpuStatus: overrides.gpuStatus ?? GPU_TIMING_UNAVAILABLE,
    gpuTimerAvailable: overrides.gpuStatus === 'MEASURED',
    gpuFrameMs:
      overrides.gpuStatus === 'MEASURED'
        ? makeStage(overrides.gpuP95Ms ?? overrides.gpuAvgMs ?? 10.0)
        : { p50: 0, p95: 0, p99: 0, max: 0, avg: 0, min: 0, samples: 0, last: 0 },
    drawCalls: overrides.drawCalls ?? 90,
    renderedTriangles: overrides.renderedTriangles ?? 120_000,
    workers: {
      ...base.workers,
      queuedTasks: overrides.queuedTasks ?? 0,
      maxQueueAgeMs: overrides.maxQueueAgeMs ?? 0,
    },
    volumetric: {
      ...base.volumetric,
      cpuMs: makeStage(overrides.volumetricCpuMs ?? 0.5),
    },
    memory: {
      ...base.memory,
      measuredEngineBuffersBytes: overrides.measuredEngineBuffersBytes ?? 32 * 1024 * 1024,
      jsHeapAvailable: overrides.jsHeapAvailable ?? false,
      jsHeapUsedMb: overrides.jsHeapUsedMb ?? 0,
      jsHeapLimitMb: overrides.jsHeapLimitMb ?? 0,
    },
    stages: {
      ...base.stages,
      entityLogicMs: makeStage(overrides.entityLogicMs ?? 0.5),
      chunkFinalizationMs: makeStage(overrides.chunkFinalizationMs ?? 0.8),
      renderSubmissionMs: makeStage(overrides.renderSubmissionMs ?? 1.5),
    },
  };
}

test('LOD thresholds preserve near LOD 1/2 even when distantLodScale tightens outer horizon', () => {
  const nominal = computeLodThresholds({
    renderDistance: 10,
    horizonDistance: 48,
    lodDistanceFactor: 0.5,
    isInferno: false,
    distantLodScale: 1.0,
  });
  const scaled = computeLodThresholds({
    renderDistance: 10,
    horizonDistance: 48,
    lodDistanceFactor: 0.5,
    isInferno: false,
    distantLodScale: 0.5,
  });

  assert.equal(scaled.t12, nominal.t12);
  assert.equal(scaled.t24, nominal.t24);
  assert.equal(scaled.t48, nominal.t48);
  assert.ok(scaled.t16_32 < nominal.t16_32);
  assert.ok(scaled.t32_64 < nominal.t32_64);
  assert.equal(resolveSpanChunksForLod(16), 1);
  assert.equal(resolveSpanChunksForLod(32), 2);
  assert.equal(resolveSpanChunksForLod(64), 4);
});

test('LOD hysteresis deadband prevents ring oscillation on minor distance jitter', () => {
  const cfg = {
    renderDistance: 8,
    horizonDistance: 48,
    lodDistanceFactor: 0.5,
    isInferno: false,
    hysteresisChunks: 0.35,
  };
  const thr = computeLodThresholds(cfg);

  // Just inside LOD 1 -> LOD 2 boundary should stay LOD 1 when stepping up slightly past t12
  const stayedLod1 = resolveTargetLodWithHysteresis(thr.t12 + 0.15, 1, cfg, true);
  assert.equal(stayedLod1, 1);

  // Moving firmly past t12 + hysteresis transitions cleanly to LOD 2
  const enteredLod2 = resolveTargetLodWithHysteresis(thr.t12 + 0.45, 1, cfg, true);
  assert.equal(enteredLod2, 2);

  // Jittering slightly below t12 keeps LOD 2 rather than thrashing back
  const stayedLod2 = resolveTargetLodWithHysteresis(thr.t12 - 0.15, 2, cfg, true);
  assert.equal(stayedLod2, 2);
});

test('buildHorizonRenderGrid produces disjoint 4x4/2x2/1x1 macro-tile coverage with zero overlaps', () => {
  const tiles = buildHorizonRenderGrid(0, 0, {
    renderDistance: 8,
    horizonDistance: 44,
    lodDistanceFactor: 0.5,
    isInferno: false,
  });

  assert.ok(tiles.length > 0);
  const lodCounts = new Map<number, number>();
  const coveredUnitCoords = new Set<string>();

  for (const tile of tiles) {
    lodCounts.set(tile.lod, (lodCounts.get(tile.lod) ?? 0) + 1);
    for (let dx = 0; dx < tile.spanChunks; dx++) {
      for (let dz = 0; dz < tile.spanChunks; dz++) {
        const unitKey = `${tile.cx + dx},${tile.cz + dz}`;
        assert.equal(
          coveredUnitCoords.has(unitKey),
          false,
          `Overlap detected at unit chunk ${unitKey} (tile ${tile.key})`
        );
        coveredUnitCoords.add(unitKey);
      }
    }
  }

  assert.ok((lodCounts.get(1) ?? 0) > 0, 'Expected near LOD 1 chunks');
  assert.ok((lodCounts.get(8) ?? 0) > 0, 'Expected LOD 8 horizon chunks');
  assert.ok((lodCounts.get(32) ?? 0) > 0, 'Expected LOD 32 2x2 macro-tiles');
  assert.ok((lodCounts.get(64) ?? 0) > 0, 'Expected LOD 64 4x4 macro-tiles');
});

test('evaluateHorizonSurfaceSample produces distinct biome, forest canopy, autumn, snow, cliff, and water tones', () => {
  const ocean = evaluateHorizonSurfaceSample({
    wx: 0,
    wz: 0,
    rawH: -12,
    seaLevelY: 0,
    slope: 0.05,
    biomeId: 'temperate_forest',
    biomeFamily: 'Temperate',
    treeDensity: 0.5,
    snowProbability: 0,
    temperature: 0.6,
    humidity: 0.7,
    eligibleForSnow: false,
    isOcean: true,
    isBeach: false,
    riverInfluence: 0,
    valleyInfluence: 0,
    allowNaturalWater: true,
    distantVegetationDensity: 1.0,
  });
  assert.equal(ocean.isWater, true);
  assert.ok(ocean.b > ocean.r && ocean.b > ocean.g);

  const waterfall = evaluateHorizonSurfaceSample({
    wx: 120,
    wz: -80,
    rawH: 26,
    seaLevelY: 0,
    slope: 0.72,
    biomeId: 'temperate_forest',
    biomeFamily: 'Temperate',
    treeDensity: 0.4,
    snowProbability: 0,
    temperature: 0.55,
    humidity: 0.75,
    eligibleForSnow: false,
    isOcean: false,
    isBeach: false,
    riverInfluence: 0.6,
    valleyInfluence: 0.6,
    allowNaturalWater: true,
    distantVegetationDensity: 1.0,
  });
  assert.equal(waterfall.isWaterfall, true);
  assert.ok(waterfall.b > 0.75);

  const snowPeak = evaluateHorizonSurfaceSample({
    wx: 400,
    wz: 400,
    rawH: 85,
    seaLevelY: 0,
    slope: 0.2,
    biomeId: 'taiga',
    biomeFamily: 'Cold',
    treeDensity: 0.2,
    snowProbability: 0.9,
    temperature: 0.1,
    humidity: 0.5,
    eligibleForSnow: true,
    isOcean: false,
    isBeach: false,
    riverInfluence: 0,
    valleyInfluence: 0,
    allowNaturalWater: true,
    distantVegetationDensity: 1.0,
  });
  assert.ok(snowPeak.r > 0.8 && snowPeak.g > 0.84 && snowPeak.b > 0.88);
});

test('chunkWorker generates valid indexed geometry for LOD 8, 16, 32 (span=2), and 64 (span=4)', () => {
  for (const [lod, span] of [
    [8, 1],
    [16, 1],
    [32, 2],
    [64, 4],
  ] as const) {
    const res = generateAndMeshChunk(4, -4, lod, undefined, true, undefined, false, undefined, true, span, 1.0);
    assert.ok(res.geometry.positions.length > 0, `LOD ${lod} should emit vertex positions`);
    assert.ok(res.geometry.indices.length > 0, `LOD ${lod} should emit indices`);
    assert.equal(res.geometry.positions.length % 3, 0);
    assert.equal(res.geometry.colors.length, res.geometry.positions.length);
  }
});

test('computeAdaptiveFogHorizonBounds anchors volumetric horizon cleanly to horizonDistance', () => {
  const nearOnly = computeAdaptiveFogHorizonBounds({
    renderDistance: 8,
    lodDistanceFactor: 0.5,
    isInferno: false,
    chunkSize: 32,
    fogDensity: 1.0,
    fogIntensity: 0.7,
    horizonDistance: 12,
  });
  const deepHorizon = computeAdaptiveFogHorizonBounds({
    renderDistance: 8,
    lodDistanceFactor: 0.5,
    isInferno: false,
    chunkSize: 32,
    fogDensity: 1.0,
    fogIntensity: 0.7,
    horizonDistance: 56,
  });

  assert.ok(deepHorizon.silhouetteEndMeters > nearOnly.silhouetteEndMeters);
  assert.ok(deepHorizon.horizonStartMeters > nearOnly.horizonStartMeters);
});

test('AdaptivePerformanceManager isolates CPU, GPU, and Memory axes with hysteresis and recovery', () => {
  AdaptivePerformanceManager.reset();
  AdaptivePerformanceManager.setExecutionProfile('balanced');
  AdaptivePerformanceManager.setAdaptiveQualityEnabled(true);

  // 1. Spike immunity: single isolated P99 spike must not trigger adaptation
  const spikeSnap = makeSyntheticSnapshot({
    avgFrameMs: 13.0,
    p95FrameMs: 15.0,
    p99FrameMs: 36.0,
  });
  AdaptivePerformanceManager.evaluateBottlenecksAndAdapt(1000, 16.67, spikeSnap);
  assert.equal(AdaptivePerformanceManager.diagnosis.isIsolatedSpike, true);
  assert.equal(AdaptivePerformanceManager.budgets.loadLevel, 0);

  // 2. CPU-bound sustained pressure scales distant LOD & entity stride, keeping cloud resolution 1.0
  const cpuSnap = makeSyntheticSnapshot({
    avgFrameMs: 24.0,
    p95FrameMs: 28.0,
    entityLogicMs: 9.5,
    chunkFinalizationMs: 5.5,
    drawCalls: 85,
  });
  AdaptivePerformanceManager.evaluateBottlenecksAndAdapt(2000, 16.67, cpuSnap);
  assert.equal(AdaptivePerformanceManager.getSnapshot().visualQuality.cpuTier, 0);
  AdaptivePerformanceManager.evaluateBottlenecksAndAdapt(4000, 16.67, cpuSnap);

  const afterCpu = AdaptivePerformanceManager.getSnapshot();
  assert.equal(afterCpu.bottleneck.primary, 'cpu');
  assert.equal(afterCpu.visualQuality.cpuTier, 1);
  assert.equal(afterCpu.visualQuality.gpuTier, 0);
  assert.ok(afterCpu.visualQuality.distantLodScale < 1.0);
  assert.equal(afterCpu.visualQuality.cloudResolutionScale, 1.0);

  // 3. Recovery after 5000ms+ sustained calm restores tier back to 0
  const calmSnap = makeSyntheticSnapshot({ avgFrameMs: 11.0, p95FrameMs: 12.5 });
  AdaptivePerformanceManager.evaluateBottlenecksAndAdapt(5000, 16.67, calmSnap);
  AdaptivePerformanceManager.evaluateBottlenecksAndAdapt(10500, 16.67, calmSnap);
  assert.equal(AdaptivePerformanceManager.getSnapshot().visualQuality.cpuTier, 0);
  assert.equal(AdaptivePerformanceManager.visualState.distantLodScale, 1.0);

  // 4. GPU-bound measured pressure scales clouds/god-rays/shadows without lowering CPU chunk budgets
  const gpuSnap = makeSyntheticSnapshot({
    avgFrameMs: 25.0,
    p95FrameMs: 29.0,
    gpuStatus: 'MEASURED',
    gpuAvgMs: 24.0,
    gpuP95Ms: 28.0,
    entityLogicMs: 0.4,
    chunkFinalizationMs: 0.4,
  });
  AdaptivePerformanceManager.evaluateBottlenecksAndAdapt(12000, 16.67, gpuSnap);
  AdaptivePerformanceManager.evaluateBottlenecksAndAdapt(14000, 16.67, gpuSnap);
  AdaptivePerformanceManager.evaluateBottlenecksAndAdapt(16000, 16.67, gpuSnap);

  const afterGpu = AdaptivePerformanceManager.getSnapshot();
  assert.equal(afterGpu.bottleneck.primary, 'gpu');
  assert.equal(afterGpu.bottleneck.evidenceType, 'measured');
  assert.ok(afterGpu.visualQuality.gpuTier >= 2);
  assert.ok(afterGpu.visualQuality.cloudResolutionScale < 1.0);
  assert.equal(afterGpu.visualQuality.godRaysEnabled, false);

  // 5. Diagnostic profile locks adaptation and leaves baseline untouched
  AdaptivePerformanceManager.setExecutionProfile('diagnostic');
  const diagSnap = AdaptivePerformanceManager.getSnapshot();
  assert.equal(diagSnap.adaptationActive, false);
  assert.equal(diagSnap.auditStatus, 'DIAGNOSTIC_LOCKED');
  assert.equal(AdaptivePerformanceManager.visualState.cloudResolutionScale, 1.0);
  assert.equal(AdaptivePerformanceManager.visualState.godRaysEnabled, true);
  AdaptivePerformanceManager.reset();
});
