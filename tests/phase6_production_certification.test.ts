// Headless DOM / Canvas shim for Node.js test execution before importing Three.js / TextureAtlas
if (typeof globalThis.document === 'undefined') {
  const noopCtx = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === 'createImageData') {
          return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
        }
        if (prop === 'getImageData') {
          return (_x: number, _y: number, w: number, h: number) => ({
            data: new Uint8ClampedArray(w * h * 4),
            width: w,
            height: h,
          });
        }
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
          return () => ({ addColorStop: () => {} });
        }
        return () => {};
      },
      set() {
        return true;
      },
    }
  );
  (globalThis as any).document = {
    createElement: (tag: string) => {
      if (tag === 'canvas') {
        return {
          width: 64,
          height: 64,
          getContext: () => noopCtx,
          toDataURL: () => 'data:image/png;base64,',
        };
      }
      return {};
    },
  };
}
if (typeof globalThis.window === 'undefined') {
  (globalThis as any).window = globalThis;
}

import * as fs from 'fs';
import * as path from 'path';
import * as THREE from 'three';
import { CONFIG } from '../src/config';
import { setWorldSeed } from '../src/world/seed';
import {
  getTerrainHeight,
  getProceduralBlockType,
  clearProceduralColumnCache,
  CHUNK_SIZE,
} from '../src/world/procedural';
import { findSafeWorldSpawnPoint } from '../src/world/terrainGeography';
import { generateAndMeshChunk, CHUNK_COLOR_HDR_SCALE } from '../src/world/chunkWorker';
import { ChunkManager } from '../src/world/ChunkManager';
import {
  ModifiedBlocksIndex,
  packChunkKey,
  packVoxelKey,
  resolveBlockChangeBorderMargin,
  markDirtySubChunksForBlockChange,
  countInvalidatedChunksForBlockEdit,
} from '../src/world/ModifiedBlocksIndex';
import { useStore } from '../src/store';
import { PerformanceProfiler } from '../src/utils/PerformanceProfiler';
import { AdaptivePerformanceManager } from '../src/utils/AdaptivePerformanceManager';
import { WeatherSystem } from '../src/world/WeatherSystem';
import { GlobalClimateManager } from '../src/world/climate/GlobalClimateManager';
import { BiomeFogSystem } from '../src/world/BiomeFogSystem';
import { CattleHerdManager } from '../src/world/CattleHerdManager';
import { PoultryFlockManager } from '../src/world/PoultryFlockManager';
import { HorseManager } from '../src/world/HorseManager';
import { BirdFlockManager } from '../src/world/BirdFlockManager';
import { NPCManager } from '../src/world/NPCManager';
import { AnimalTerrainCache } from '../src/world/AnimalTerrainCache';
import {
  PlayerEnvironmentScanner,
  refreshFrameMods,
  getCachedPlayerBlock,
  getCachedSurfaceHeight,
} from '../src/components/PlayerController';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

interface DistributionStats {
  samples: number;
  avg: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
}

function calcStats(values: number[]): DistributionStats {
  if (values.length === 0) {
    return { samples: 0, avg: 0, p50: 0, p95: 0, p99: 0, max: 0 };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += sorted[i];
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return {
    samples: n,
    avg: r(sum / n),
    p50: r(sorted[Math.min(n - 1, Math.floor(n * 0.50))]),
    p95: r(sorted[Math.min(n - 1, Math.floor(n * 0.95))]),
    p99: r(sorted[Math.min(n - 1, Math.floor(n * 0.99))]),
    max: r(sorted[n - 1]),
  };
}

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

function createSyntheticGeometryPayload(cx: number, cz: number, lod: number, version: number = 1) {
  const quadCount = 24;
  const vCount = quadCount * 4;
  const iCount = quadCount * 6;
  const positions = new Float32Array(vCount * 3);
  const normals = new Int8Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const colors = new Uint16Array(vCount * 3);
  const tileIndices = new Float32Array(vCount);
  const indices = new Uint16Array(iCount);

  const wx0 = cx * CONFIG.CHUNK_SIZE;
  const wz0 = cz * CONFIG.CHUNK_SIZE;
  const unitU16 = Math.round((1.0 / CHUNK_COLOR_HDR_SCALE) * 65535);

  for (let q = 0; q < quadCount; q++) {
    const vBase = q * 4;
    const iBase = q * 6;
    const x = wx0 + (q % 6) * 4;
    const y = 16 + Math.floor(q / 6) * 4 + (version % 3);
    const z = wz0 + (q % 4) * 4;

    positions.set([x, y, z, x + 1, y, z, x + 1, y + 1, z, x, y + 1, z], vBase * 3);
    normals.set([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], vBase * 3);
    uvs.set([0, 0, 1, 0, 1, 1, 0, 1], vBase * 2);
    colors.set(
      [
        unitU16, unitU16, unitU16,
        unitU16, unitU16, unitU16,
        unitU16, unitU16, unitU16,
        unitU16, unitU16, unitU16,
      ],
      vBase * 3
    );
    tileIndices.fill(1, vBase, vBase + 4);
    indices.set([vBase, vBase + 1, vBase + 2, vBase, vBase + 2, vBase + 3], iBase);
  }

  const sections = new Float32Array([
    0,
    iCount,
    wx0,
    0,
    wz0,
    wx0 + CONFIG.CHUNK_SIZE,
    32,
    wz0 + CONFIG.CHUNK_SIZE,
  ]);

  return {
    geometry: {
      positions,
      normals,
      uvs,
      colors,
      tileIndices,
      indices,
      sections,
      torches: new Float32Array(0),
      waterPositions: new Float32Array(0),
      waterNormals: new Int8Array(0),
      waterUvs: new Float32Array(0),
      waterIndices: new Uint16Array(0),
      portalPositions: new Float32Array(0),
      portalNormals: new Int8Array(0),
      portalUvs: new Float32Array(0),
      portalIndices: new Uint16Array(0),
      crystalPositions: new Float32Array(0),
      crystalNormals: new Int8Array(0),
      crystalColors: new Uint8Array(0),
      crystalIndices: new Uint16Array(0),
      bbox: [wx0, 0, wz0, wx0 + CONFIG.CHUNK_SIZE, 32, wz0 + CONFIG.CHUNK_SIZE],
    },
    perf: {
      heightTimeMs: 0.4,
      sliceTimeMs: 0.5,
      meshTimeMs: 0.6,
      totalTimeMs: 1.5,
      activeLayers: 16,
      numFaces: quadCount,
      incrementalSubChunkRemesh: false,
      remeshedSubChunks: 0,
    },
  };
}

function createConfigurableWorker(options?: {
  useRealWorkerTerrain?: boolean;
  onTask?: (msg: any, workerInstance: any) => boolean;
}): Worker {
  let workerInstance: any;
  workerInstance = {
    onmessage: null as ((e: MessageEvent) => void) | null,
    onerror: null as ((e: ErrorEvent) => void) | null,
    postMessage(msg: any) {
      if (
        msg.type === 'setSeed' ||
        msg.type === 'setBlockTiles' ||
        msg.type === 'setCustomModels' ||
        msg.type === 'setVegetationDefinitions' ||
        msg.type === 'setWorldGenConfig' ||
        msg.cancelReqId !== undefined
      ) {
        return;
      }
      if (options?.onTask && options.onTask(msg, workerInstance)) {
        return;
      }
      const { reqId, cx, cz, lod = 1, version = 1, modifiedBlocks, isInferno, dirtySubKeys } = msg;
      queueMicrotask(() => {
        if (!workerInstance.onmessage) return;
        if (options?.useRealWorkerTerrain) {
          const res = generateAndMeshChunk(
            cx,
            cz,
            lod,
            modifiedBlocks,
            true,
            undefined,
            Boolean(isInferno),
            dirtySubKeys
          ) as any;
          workerInstance.onmessage({
            target: workerInstance,
            data: { reqId, cx, cz, ...res },
          } as unknown as MessageEvent);
        } else {
          const payload = createSyntheticGeometryPayload(cx, cz, lod, version);
          if (dirtySubKeys && dirtySubKeys.length > 0) {
            payload.perf.incrementalSubChunkRemesh = true;
            payload.perf.remeshedSubChunks = dirtySubKeys.length;
          }
          workerInstance.onmessage({
            target: workerInstance,
            data: { reqId, cx, cz, ...payload },
          } as unknown as MessageEvent);
        }
      });
    },
    terminate() {
      workerInstance.onmessage = null;
      workerInstance.onerror = null;
    },
  };
  return workerInstance as unknown as Worker;
}

const SEED = 12345;

async function runPhase6CertificationSuite() {
  console.log('================================================================================');
  console.log('STORM CORE — PHASE 6: PRODUCTION HARDENING, SCALABILITY & CERTIFICATION SUITE');
  console.log(`Seed: ${SEED} | Target Reference Frame Budget: 16.67 ms (60 FPS)`);
  console.log('================================================================================\n');

  setWorldSeed(SEED);
  clearProceduralColumnCache();
  PerformanceProfiler.setEnabled(true);
  PerformanceProfiler.reset();
  AdaptivePerformanceManager.reset();

  const report: Record<string, any> = {
    suiteVersion: 'phase6-production-certification-1.0',
    seed: SEED,
    referenceFrameBudgetMs: 16.67,
    scenarios: {},
  };

  // ============================================================================
  // SCENARIO 1: IDLE WORLD AND STABLE CAMERA
  // ============================================================================
  console.log('[Scenario 1/13] Idle World and Stable Camera...');
  {
    PerformanceProfiler.reset();
    AdaptivePerformanceManager.reset();
    const spawn = findSafeWorldSpawnPoint();
    const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 6000);
    camera.position.set(spawn.x, spawn.y + 1.62, spawn.z);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();

    const group = new THREE.Group();
    const cm = new ChunkManager(group, () => createConfigurableWorker());
    const spawnCx = Math.floor(spawn.x / CHUNK_SIZE);
    const spawnCz = Math.floor(spawn.z / CHUNK_SIZE);

    cm.update(spawnCx, spawnCz, 4, true, 0.5, true, 0.5);
    for (let i = 0; i < 40; i++) {
      await flushMicrotasks();
      cm.tick(0.016, camera);
    }

    const modifiedBlocks: Record<string, number> = {
      [`${Math.floor(spawn.x + 2)},${Math.floor(spawn.y)},${Math.floor(spawn.z + 2)}`]: 5,
    };
    ModifiedBlocksIndex.rebuildFull('s1-idle-world', modifiedBlocks);
    refreshFrameMods('s1-idle-world', modifiedBlocks);
    PlayerEnvironmentScanner.reset();

    // Warm-up: 60 frames to populate local player block cache
    for (let w = 0; w < 60; w++) {
      const bx = Math.floor(spawn.x);
      const by = Math.floor(spawn.y);
      const bz = Math.floor(spawn.z);
      for (let x = bx - 1; x <= bx + 1; x++) {
        for (let y = by - 2; y <= by + 2; y++) {
          for (let z = bz - 1; z <= bz + 1; z++) {
            getCachedPlayerBlock(x, y, z);
          }
        }
      }
      PlayerEnvironmentScanner.stepFrame(bx, by, bz, 0);
      cm.tick(0.016, camera);
    }

    PerformanceProfiler.reset();
    const frameCpuTimes: number[] = [];
    for (let f = 0; f < 300; f++) {
      PerformanceProfiler.beginFrame();
      const t0 = performance.now();
      const bx = Math.floor(spawn.x);
      const by = Math.floor(spawn.y);
      const bz = Math.floor(spawn.z);
      for (let x = bx - 1; x <= bx + 1; x++) {
        for (let y = by - 2; y <= by + 2; y++) {
          for (let z = bz - 1; z <= bz + 1; z++) {
            getCachedPlayerBlock(x, y, z);
          }
        }
      }
      ModifiedBlocksIndex.getEmitters('s1-idle-world', modifiedBlocks);
      PlayerEnvironmentScanner.stepFrame(bx, by, bz, 0);
      cm.tick(0.016, camera);
      const elapsed = performance.now() - t0;
      frameCpuTimes.push(elapsed);
      PerformanceProfiler.endFrame();
    }

    const stats = calcStats(frameCpuTimes);
    const snap = PerformanceProfiler.getSnapshot();
    cm.dispose();

    assert(stats.p95 < 2.0, `Idle CPU frame P95 (${stats.p95}ms) must be < 2.0ms`);
    assert(
      snap.proceduralCounters.maxBlockTypeCallsPerFrame === 0,
      `Idle camera must make 0 uncached getProceduralBlockType calls (got ${snap.proceduralCounters.maxBlockTypeCallsPerFrame})`
    );
    report.scenarios.scenario1_idleWorld = {
      frameCpuMs: stats,
      maxProceduralBlockCallsPerFrame: snap.proceduralCounters.maxBlockTypeCallsPerFrame,
      status: 'PASS',
    };
    console.log(`  ✓ PASS | Idle CPU P50=${stats.p50}ms, P95=${stats.p95}ms, P99=${stats.p99}ms | Uncached proc calls=0`);
  }

  // ============================================================================
  // SCENARIO 2: CONTINUOUS EXPLORATION AND CHUNK STREAMING
  // ============================================================================
  console.log('[Scenario 2/13] Continuous Exploration and Chunk Streaming...');
  {
    PerformanceProfiler.reset();
    AdaptivePerformanceManager.reset();
    const prevCacheLimit = CONFIG.CACHE_LIMIT;
    (CONFIG as any).CACHE_LIMIT = 16;
    AdaptivePerformanceManager.reset();

    const group = new THREE.Group();
    const cm = new ChunkManager(group, () => createConfigurableWorker());
    const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 6000);

    const tickTimes: number[] = [];
    let maxObservedCached = 0;

    for (let step = 0; step <= 12; step++) {
      camera.position.set(step * CHUNK_SIZE, 30, 0);
      camera.updateMatrixWorld(true);
      const t0 = performance.now();
      cm.update(step, 0, 3, true, 0.5, true, 0.5);
      for (let f = 0; f < 18; f++) {
        await flushMicrotasks();
        const ft0 = performance.now();
        cm.tick(0.016, camera);
        tickTimes.push(performance.now() - ft0);
      }
      tickTimes.push(performance.now() - t0);
      if (cm.metrics.cachedChunks > maxObservedCached) {
        maxObservedCached = cm.metrics.cachedChunks;
      }
    }

    const activeGeosDuring = cm.metrics.activeGeometryCount;
    const disposedGeosDuring = cm.metrics.disposedGeometryCount;
    cm.dispose();
    const activeGeosAfterDispose = cm.metrics.activeGeometryCount;
    const activeBytesAfterDispose = cm.metrics.activeBufferBytes;
    (CONFIG as any).CACHE_LIMIT = prevCacheLimit;
    AdaptivePerformanceManager.reset();

    const stats = calcStats(tickTimes);
    assert(maxObservedCached <= 16, `Cached chunks (${maxObservedCached}) exceeded CACHE_LIMIT (16)`);
    assert(disposedGeosDuring > 0, `Evicted chunks must dispose geometries during streaming`);
    assert(activeGeosAfterDispose === 0 && activeBytesAfterDispose === 0, `All geometries/buffers must be 0 after dispose()`);

    report.scenarios.scenario2_continuousStreaming = {
      stepTickMs: stats,
      maxObservedCachedChunks: maxObservedCached,
      configuredCacheLimit: 16,
      activeGeometriesBeforeDispose: activeGeosDuring,
      disposedGeometriesDuringStream: disposedGeosDuring,
      activeGeometriesAfterDispose: activeGeosAfterDispose,
      status: 'PASS',
    };
    console.log(`  ✓ PASS | Streaming P50=${stats.p50}ms, P95=${stats.p95}ms | MaxCached=${maxObservedCached}/16 | Post-dispose geos=0`);
  }

  // ============================================================================
  // SCENARIO 3: HIGH-DENSITY TERRAIN GENERATION
  // ============================================================================
  console.log('[Scenario 3/13] High-Density Terrain Generation & Determinism...');
  {
    setWorldSeed(SEED);
    clearProceduralColumnCache();
    // Warm-up
    generateAndMeshChunk(0, 0, 1, undefined, true, undefined, false);

    const coords = [
      { cx: -30, cz: -24, isInferno: false, label: 'dense_forest' },
      { cx: 0, cz: 0, isInferno: false, label: 'spawn_valley' },
      { cx: 0, cz: 0, isInferno: true, label: 'inferno_central' },
    ];
    const genTimes: number[] = [];
    const meshTimes: number[] = [];
    const totalTimes: number[] = [];

    for (const c of coords) {
      const resA = generateAndMeshChunk(c.cx, c.cz, 1, undefined, true, undefined, c.isInferno) as any;
      const resB = generateAndMeshChunk(c.cx, c.cz, 1, undefined, true, undefined, c.isInferno) as any;
      assert(
        resA.geometry.positions.length === resB.geometry.positions.length &&
          resA.geometry.indices.length === resB.geometry.indices.length,
        `Deterministic generation failed for ${c.label}`
      );
      for (let i = 0; i < Math.min(300, resA.geometry.positions.length); i++) {
        assert(
          Number.isFinite(resA.geometry.positions[i]) &&
            resA.geometry.positions[i] === resB.geometry.positions[i],
          `Non-deterministic or non-finite vertex at index ${i} in ${c.label}`
        );
      }
      genTimes.push(resA.perf.heightTimeMs + resA.perf.sliceTimeMs);
      meshTimes.push(resA.perf.meshTimeMs);
      totalTimes.push(resA.perf.totalTimeMs);
    }

    const greedyOn = generateAndMeshChunk(0, 0, 1, undefined, true, undefined, false) as any;
    const greedyOff = generateAndMeshChunk(0, 0, 1, undefined, false, undefined, false) as any;
    const faceReductionPct =
      Math.round((1 - greedyOn.perf.numFaces / Math.max(1, greedyOff.perf.numFaces)) * 1000) / 10;

    assert(faceReductionPct > 20, `Greedy meshing must reduce faces by >20% on complex terrain/kingdoms (got ${faceReductionPct}%)`);

    report.scenarios.scenario3_highDensityGeneration = {
      workerGenMs: calcStats(genTimes),
      workerMeshMs: calcStats(meshTimes),
      workerTotalMs: calcStats(totalTimes),
      greedyFaceReductionPct: faceReductionPct,
      deterministicVerified: true,
      status: 'PASS',
    };
    console.log(`  ✓ PASS | Worker Total Avg=${calcStats(totalTimes).avg}ms | Greedy reduction=${faceReductionPct}% | Deterministic=true`);
  }

  // ============================================================================
  // SCENARIO 4: REPEATED TERRAIN EDITING & SUBCHUNK INVALIDATION
  // ============================================================================
  console.log('[Scenario 4/13] Repeated Terrain Editing & Incremental Subchunks...');
  {
    setWorldSeed(SEED);
    const modBlocks: Record<string, number> = {};
    ModifiedBlocksIndex.rebuildFull('s4-edit-world', modBlocks);
    useStore.setState({
      currentWorld: {
        id: 's4-edit-world',
        name: 'S4 Edit World',
        seed: SEED,
        createdAt: Date.now(),
        lastPlayed: Date.now(),
        modifiedBlocks: modBlocks,
      } as any,
    });

    const baseRes = generateAndMeshChunk(0, 0, 1, undefined, true, undefined, false) as any;
    const remeshTimes: number[] = [];
    const invalidatedCounts: number[] = [];
    const subChunkCounts: number[] = [];

    for (let i = 0; i < 20; i++) {
      const wx = 16 + (i % 32);
      const wy = 20 + (i % 8);
      const wz = 16 + Math.floor(i / 4) * 4;
      const bId = (i % 2 === 0) ? 3 : 0; // Stone placement / removal
      modBlocks[`${wx},${wy},${wz}`] = bId;
      ModifiedBlocksIndex.recordBlockUpdate('s4-edit-world', modBlocks, wx, wy, wz, bId);

      const invCount = countInvalidatedChunksForBlockEdit(wx, wy, wz, bId);
      invalidatedCounts.push(invCount);

      const affectedSubs = markDirtySubChunksForBlockChange(wx, wy, wz, bId);
      const dirtySubKeys = affectedSubs.filter((s) => s.cx === 0 && s.cz === 0).map((s) => s.subKey);
      subChunkCounts.push(dirtySubKeys.length);

      const r = generateAndMeshChunk(0, 0, 1, modBlocks, true, undefined, false, dirtySubKeys) as any;
      remeshTimes.push(r.perf.meshTimeMs);
      assert(r.perf.incrementalSubChunkRemesh === true, `Edit ${i} must use incrementalSubChunkRemesh`);
    }

    // Verify light emitter border margin vs opaque block border margin
    const torchMargin = resolveBlockChangeBorderMargin(1, 20, 32, 5); // Torch = 7
    const fireMargin = resolveBlockChangeBorderMargin(1, 20, 32, 'sc:fire'); // Fire = 13
    const stoneInteriorInv = countInvalidatedChunksForBlockEdit(32, 20, 32, 3);

    const remeshStats = calcStats(remeshTimes);
    const speedupRatio = Math.round((baseRes.perf.meshTimeMs / Math.max(0.1, remeshStats.avg)) * 100) / 100;

    assert(stoneInteriorInv === 1, `Interior opaque edit must invalidate exactly 1 chunk (got ${stoneInteriorInv})`);
    assert(torchMargin === 7 && fireMargin === 13, `Light margins must be 7 (torch) and 13 (fire) (got ${torchMargin}, ${fireMargin})`);
    assert(remeshStats.avg < baseRes.perf.meshTimeMs, `Incremental subchunk remesh must be faster than full mesh`);

    report.scenarios.scenario4_repeatedTerrainEditing = {
      fullMeshBaselineMs: baseRes.perf.meshTimeMs,
      incrementalRemeshMs: remeshStats,
      incrementalSpeedupFactor: speedupRatio,
      invalidatedChunksStats: calcStats(invalidatedCounts),
      dirtySubChunksPerEditStats: calcStats(subChunkCounts),
      status: 'PASS',
    };
    console.log(`  ✓ PASS | FullMesh=${baseRes.perf.meshTimeMs}ms vs Incremental Avg=${remeshStats.avg}ms (${speedupRatio}x faster) | InteriorInvalidated=1`);
  }

  // ============================================================================
  // SCENARIO 5: WATER AND LAVA SIMULATION
  // ============================================================================
  console.log('[Scenario 5/13] Water and Lava Simulation & Cross-Border Rebuilds...');
  {
    const shelfY =
      Math.max(
        getTerrainHeight(639, 32).height,
        getTerrainHeight(640, 32).height,
        getTerrainHeight(639, 40).height,
        getTerrainHeight(640, 40).height
      ) + 16;
    const fluidY = shelfY + 1;
    const s5Mods: Record<string, number> = {};
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        s5Mods[`${639 + dx},${shelfY},${32 + dz}`] = 3;
        s5Mods[`${639 + dx},${fluidY},${32 + dz}`] = 0;
        s5Mods[`${639 + dx},${shelfY},${40 + dz}`] = 3;
        s5Mods[`${639 + dx},${fluidY},${40 + dz}`] = 0;
      }
    }
    useStore.setState({
      currentWorld: {
        id: 's5-fluid-world',
        name: 'S5 Fluid World',
        seed: SEED,
        createdAt: Date.now(),
        lastPlayed: Date.now(),
        modifiedBlocks: s5Mods,
      } as any,
    });
    ModifiedBlocksIndex.rebuildFull('s5-fluid-world', s5Mods);

    const group = new THREE.Group();
    const cm = new ChunkManager(group, () => createConfigurableWorker());
    const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 6000);
    camera.position.set(640, fluidY + 14, 32);
    camera.updateMatrixWorld(true);

    cm.update(10, 0, 2, true, 0.5, true, 0.5);
    for (let i = 0; i < 20; i++) {
      await flushMicrotasks();
      cm.tick(0.016, camera);
    }

    // Add water and lava right at chunk border x=639 (cx=9) -> x=640 (cx=10) on top of the stone tray
    cm.addWater(639, fluidY, 32, 25);
    cm.addLava(639, fluidY, 40, 15);

    const simStepTimes: number[] = [];
    for (let step = 0; step < 60; step++) {
      const t0 = performance.now();
      cm.tick(0.2, camera);
      simStepTimes.push(performance.now() - t0);
    }

    const c9 = (cm as any).activeChunks.get(packChunkKey(9, 0));
    const c10 = (cm as any).activeChunks.get(packChunkKey(10, 0));
    assert(Boolean(c9?.waterMesh && c10?.waterMesh), `Water must propagate and build meshes across chunk boundary x=639->640`);
    assert(c9.builtWaterVersion === c9.waterVersion, `Water mesh version must match latest waterVersion`);

    // Sponge absorption cleanup
    cm.addSponge(639, fluidY, 32);
    cm.addSponge(639, fluidY, 40);
    for (let s = 0; s < 10; s++) {
      cm.tick(0.2, camera);
    }
    assert((cm as any).activeWaterChunks.size === 0, `Sponge must absorb water and clear activeWaterChunks`);

    cm.dispose();

    const stats = calcStats(simStepTimes);
    report.scenarios.scenario5_waterAndLavaSim = {
      fluidTickAndRebuildMs: stats,
      crossBorderPropagationVerified: true,
      spongeCleanupVerified: true,
      status: 'PASS',
    };
    console.log(`  ✓ PASS | Fluid Sim+Rebuild P50=${stats.p50}ms, P95=${stats.p95}ms | Cross-border & sponge cleanup verified`);
  }

  // ============================================================================
  // SCENARIO 6: DENSE ENTITY RENDERING AND LOAD CONTROL
  // ============================================================================
  console.log('[Scenario 6/13] Dense Entity Population & Stride Load Control...');
  {
    PerformanceProfiler.reset();
    AdaptivePerformanceManager.reset();
    AnimalTerrainCache.getInstance().clear();
    const spawn = findSafeWorldSpawnPoint();

    NPCManager.getInstance().reset();
    NPCManager.getInstance().ensureInitialPopulation(spawn.x, spawn.z);
    CattleHerdManager.getInstance().resetForWorld('s6-entity-world');
    CattleHerdManager.getInstance().spawnHerdAt(spawn.x + 12, spawn.y, spawn.z + 12);
    PoultryFlockManager.getInstance().resetForWorld('s6-entity-world');
    PoultryFlockManager.getInstance().spawnFlockAt(spawn.x - 10, spawn.y, spawn.z + 8);
    HorseManager.getInstance().resetForWorld('s6-entity-world');
    HorseManager.getInstance().update(0.016, spawn.x, spawn.y, spawn.z);
    BirdFlockManager.getInstance().resetForWorld('s6-entity-world');
    BirdFlockManager.getInstance().update(0.016, spawn.x, spawn.y, spawn.z);

    // Warm-up 20 frames
    for (let w = 0; w < 20; w++) {
      NPCManager.getInstance().update(0.016, spawn.x, spawn.y, spawn.z);
      CattleHerdManager.getInstance().update(0.016, spawn.x, spawn.y, spawn.z);
      PoultryFlockManager.getInstance().update(0.016, spawn.x, spawn.y, spawn.z);
      HorseManager.getInstance().update(0.016, spawn.x, spawn.y, spawn.z);
      BirdFlockManager.getInstance().update(0.016, spawn.x, spawn.y, spawn.z);
    }

    const entityFrameTimes: number[] = [];
    for (let f = 0; f < 180; f++) {
      const t0 = performance.now();
      NPCManager.getInstance().update(0.016, spawn.x, spawn.y, spawn.z);
      CattleHerdManager.getInstance().update(0.016, spawn.x, spawn.y, spawn.z);
      PoultryFlockManager.getInstance().update(0.016, spawn.x, spawn.y, spawn.z);
      HorseManager.getInstance().update(0.016, spawn.x, spawn.y, spawn.z);
      BirdFlockManager.getInstance().update(0.016, spawn.x, spawn.y, spawn.z);
      entityFrameTimes.push(performance.now() - t0);
    }

    const totalEntities =
      NPCManager.getInstance().getAllNPCs().length +
      CattleHerdManager.getInstance().entities.size +
      PoultryFlockManager.getInstance().entities.size +
      HorseManager.getInstance().entities.size +
      BirdFlockManager.getInstance().entities.size;

    // Verify stride policy: critical/near <= 20m is ALWAYS stride 1
    const criticalStride = AdaptivePerformanceManager.resolveEntityUpdateStride(0, 10 * 10, true, true);
    const farOffscreenCount = [0, 1, 2, 3].filter(
      (slot) => AdaptivePerformanceManager.resolveEntityUpdateStride(slot, 90 * 90, false, false) > 0
    ).length;

    const stats = calcStats(entityFrameTimes);
    assert(totalEntities >= 50, `Expected dense entity population >= 50 (got ${totalEntities})`);
    assert(criticalStride === 1, `Critical/near entities must always have stride 1`);
    assert(farOffscreenCount < 4, `Far off-screen entities must be staggered across frames`);
    assert(stats.p95 < 5.0, `Dense entity logical update P95 (${stats.p95}ms) must be < 5.0ms`);

    report.scenarios.scenario6_denseEntities = {
      totalEntities,
      entityLogicalUpdateMs: stats,
      criticalEntityStride: criticalStride,
      status: 'PASS',
    };
    console.log(`  ✓ PASS | Entities=${totalEntities} | AI+Physics P50=${stats.p50}ms, P95=${stats.p95}ms`);
  }

  // ============================================================================
  // SCENARIO 7: TRANSPARENCY, WEATHER & SHADOW-HEAVY SCENES
  // ============================================================================
  console.log('[Scenario 7/13] Weather Roof Cache, Fog & Shadow Distance Culling...');
  {
    const spawn = findSafeWorldSpawnPoint();
    const weather = WeatherSystem.getInstance();
    const climate = GlobalClimateManager.getInstance();
    climate.initializeForWorld('s7-weather-world');
    const fog = BiomeFogSystem.getInstance();

    const group = new THREE.Group();
    const cm = new ChunkManager(group, () => createConfigurableWorker());
    const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 6000);
    camera.position.set(spawn.x, spawn.y + 10, spawn.z);
    camera.updateMatrixWorld(true);
    const sunPos = new THREE.Vector3(100, 400, 100);

    cm.update(0, 0, 5, true, 0.5, true, 0.5);
    for (let i = 0; i < 45; i++) {
      await flushMicrotasks();
      cm.tick(0.016, camera);
    }

    const weatherTimes: number[] = [];
    for (let f = 0; f < 240; f++) {
      const t0 = performance.now();
      weather.update(0.016, f * 0.016, camera.position, sunPos, 165, 115, 1.0, 1.0, true);
      weather.updateRoofCacheIncremental(camera.position.x, camera.position.y, camera.position.z, 0.35, 16);
      weather.syncRoofHeightTexture(camera.position.x, camera.position.y, camera.position.z);
      climate.update(0.016, camera.position.x, camera.position.z, Math.floor(f / 60), (f % 60) / 60, 300);
      fog.update(camera.position.x, camera.position.z, 0.016, camera.position.y);
      weatherTimes.push(performance.now() - t0);
    }

    // Verify shadow caster distance bound on loaded chunks
    let shadowCasters = 0;
    const maxShadowDist = AdaptivePerformanceManager.visualState.chunkShadowDistanceMeters;
    for (const chunk of (cm as any).activeChunks.values()) {
      if (chunk.fullMesh?.castShadow) {
        shadowCasters++;
        const dist = chunk.boundingBox.distanceToPoint(camera.position);
        assert(dist <= maxShadowDist + 1.0, `Chunk at dist ${dist}m should not cast shadows beyond ${maxShadowDist}m`);
      }
    }

    cm.dispose();

    const stats = calcStats(weatherTimes);
    assert(stats.p95 < 1.5, `Weather/Fog/RoofCache P95 (${stats.p95}ms) must be < 1.5ms`);
    report.scenarios.scenario7_weatherAndShadows = {
      weatherFogRoofUpdateMs: stats,
      activeShadowCastersWithinRadius: shadowCasters,
      shadowRadiusMeters: maxShadowDist,
      status: 'PASS',
    };
    console.log(`  ✓ PASS | Weather+Roof+Fog P50=${stats.p50}ms, P95=${stats.p95}ms | ShadowCasters=${shadowCasters} (<= ${maxShadowDist}m)`);
  }

  // ============================================================================
  // SCENARIO 8: RAPID REGION TRANSITIONS & DIMENSION SWITCHING
  // ============================================================================
  console.log('[Scenario 8/13] Rapid Region Transitions & Instant Realm Switching...');
  {
    const group = new THREE.Group();
    const cm = new ChunkManager(group, () => createConfigurableWorker());
    const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 6000);
    camera.position.set(0, 30, 0);
    camera.updateMatrixWorld(true);

    // 1. Load Overworld 3x3 around (0,0) and preload opposite Inferno 3x3 preview
    cm.update(0, 0, 2, true, 0.5, true, 0.5);
    cm.ensureOppositePortalPreviewChunks(0, 0, true);
    for (let i = 0; i < 30; i++) {
      await flushMicrotasks();
      cm.tick(0.016, camera);
    }

    // 2. Instant switch to Inferno realm
    const switchT0 = performance.now();
    cm.instantSwitchRealm(true, 0, -450, 0);
    const switchLatencyMs = Math.round((performance.now() - switchT0) * 1000) / 1000;

    const centerInfernoChunk = (cm as any).activeChunks.get(packChunkKey(0, 0));
    assert(
      centerInfernoChunk && centerInfernoChunk.state === 'ready' && centerInfernoChunk.isInferno === true,
      `instantSwitchRealm must immediately swap preloaded Inferno chunk (0,0) to ready`
    );

    // 3. Rapid teleport back to Overworld and verify zero cross-realm contamination
    for (let i = 0; i < 20; i++) {
      await flushMicrotasks();
      cm.tick(0.016, camera);
    }
    cm.instantSwitchRealm(false, 0, 30, 0);
    for (let i = 0; i < 20; i++) {
      await flushMicrotasks();
      cm.tick(0.016, camera);
    }

    for (const chunk of (cm as any).activeChunks.values()) {
      assert(Boolean(chunk.isInferno) === false, `No Inferno chunk may remain in Overworld activeChunks after switch`);
    }

    cm.dispose();

    report.scenarios.scenario8_rapidRegionTransitions = {
      instantSwitchRealmMs: switchLatencyMs,
      zeroCrossRealmContamination: true,
      status: 'PASS',
    };
    console.log(`  ✓ PASS | instantSwitchRealm=${switchLatencyMs}ms | Zero cross-realm contamination verified`);
  }

  // ============================================================================
  // SCENARIO 9: EXTENDED-SESSION MEMORY STABILITY
  // ============================================================================
  console.log('[Scenario 9/13] Extended-Session Memory & Lifecycle Stability...');
  {
    const prevCacheLimit = CONFIG.CACHE_LIMIT;
    (CONFIG as any).CACHE_LIMIT = 20;
    AdaptivePerformanceManager.reset();
    PerformanceProfiler.reset();

    const group = new THREE.Group();
    const cm = new ChunkManager(group, () => createConfigurableWorker());
    const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 6000);

    const bufferMbSamples: number[] = [];
    for (let step = 0; step < 30; step++) {
      const cx = step;
      const cz = Math.floor(Math.sin(step * 0.4) * 3);
      camera.position.set(cx * CHUNK_SIZE, 30, cz * CHUNK_SIZE);
      camera.updateMatrixWorld(true);
      cm.update(cx, cz, 2, true, 0.5, true, 0.5);

      for (let f = 0; f < 14; f++) {
        await flushMicrotasks();
        cm.tick(0.016, camera);
      }
      bufferMbSamples.push(Math.round((cm.metrics.activeBufferBytes / (1024 * 1024)) * 1000) / 1000);
    }

    const peakBufferMb = Math.max(...bufferMbSamples);
    const finalBufferMbBeforeDispose = bufferMbSamples[bufferMbSamples.length - 1];

    cm.dispose();
    const postDisposeGeos = cm.metrics.activeGeometryCount;
    const postDisposeBytes = cm.metrics.activeBufferBytes;

    (CONFIG as any).CACHE_LIMIT = prevCacheLimit;
    AdaptivePerformanceManager.reset();

    assert(postDisposeGeos === 0 && postDisposeBytes === 0, `Extended session must leave 0 geometries/bytes after dispose()`);

    report.scenarios.scenario9_extendedSessionMemory = {
      stepsSimulated: 30,
      framesSimulated: 420,
      peakBufferMb,
      finalBufferMbBeforeDispose,
      postDisposeActiveGeometries: postDisposeGeos,
      postDisposeActiveBufferBytes: postDisposeBytes,
      status: 'PASS',
    };
    console.log(`  ✓ PASS | 420 frames / 30 chunk steps | PeakBuffer=${peakBufferMb}MB | Post-dispose Geos=0, Bytes=0`);
  }

  // ============================================================================
  // SCENARIO 10: COMBINED PEAK-LOAD STRESS & RECOVERY
  // ============================================================================
  console.log('[Scenario 10/13] Combined Peak-Load Stress & Post-Peak Recovery...');
  {
    PerformanceProfiler.reset();
    AdaptivePerformanceManager.reset();
    const group = new THREE.Group();
    const cm = new ChunkManager(group, () => createConfigurableWorker());
    const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 6000);
    const spawn = findSafeWorldSpawnPoint();
    const weather = WeatherSystem.getInstance();

    const stressFrameTimes: number[] = [];
    for (let f = 0; f < 120; f++) {
      const cx = Math.floor(f / 12);
      camera.position.set(spawn.x + cx * CHUNK_SIZE, spawn.y + 10, spawn.z);
      camera.updateMatrixWorld(true);
      const t0 = performance.now();
      if (f % 12 === 0) {
        cm.update(cx, 0, 3, true, 0.5, true, 0.5);
      }
      if (f % 15 === 0) {
        cm.notifyBlockChanged(cx * CHUNK_SIZE + 8, 20, 8);
      }
      await flushMicrotasks();
      cm.tick(0.016, camera);
      weather.updateRoofCacheIncremental(camera.position.x, camera.position.y, camera.position.z, 0.25, 16);
      NPCManager.getInstance().update(0.016, camera.position.x, camera.position.y, camera.position.z);
      CattleHerdManager.getInstance().update(0.016, camera.position.x, camera.position.y, camera.position.z);
      stressFrameTimes.push(performance.now() - t0);
    }

    // Recovery phase: stationary camera for 60 frames
    const recoveryFrameTimes: number[] = [];
    for (let f = 0; f < 60; f++) {
      await flushMicrotasks();
      const t0 = performance.now();
      cm.tick(0.016, camera);
      recoveryFrameTimes.push(performance.now() - t0);
    }

    const stressStats = calcStats(stressFrameTimes);
    const recoveryStats = calcStats(recoveryFrameTimes);
    assert(cm.metrics.queued === 0, `Queue must drain to 0 during recovery (got ${cm.metrics.queued})`);
    assert(recoveryStats.p95 < 1.5, `Recovery P95 (${recoveryStats.p95}ms) must return to < 1.5ms`);

    cm.dispose();

    report.scenarios.scenario10_combinedPeakStress = {
      stressCpuMs: stressStats,
      recoveryCpuMs: recoveryStats,
      queueDrainedToZero: true,
      status: 'PASS',
    };
    console.log(`  ✓ PASS | Stress P95=${stressStats.p95}ms -> Recovery P50=${recoveryStats.p50}ms, P95=${recoveryStats.p95}ms | Queue=0`);
  }

  // ============================================================================
  // SCENARIO 11: WORKER FAILURE AND RECOVERY
  // ============================================================================
  console.log('[Scenario 11/13] Worker Failure & Bounded Retry Recovery...');
  {
    const attemptCounts = new Map<string, number>();

    const workerFactory = () =>
      createConfigurableWorker({
        onTask(msg, workerInstance) {
          const key = `${msg.cx},${msg.cz}`;
          const attempt = (attemptCounts.get(key) ?? 0) + 1;
          attemptCounts.set(key, attempt);

          // Case 11A: Chunk (0,0) fails on attempt 1 with data.error, succeeds on retry (attempt 2)
          if (msg.cx === 0 && msg.cz === 0 && attempt === 1) {
            queueMicrotask(() => {
              workerInstance.onmessage?.({
                target: workerInstance,
                data: { reqId: msg.reqId, error: 'Simulated transient worker task failure' },
              } as unknown as MessageEvent);
            });
            return true;
          }

          // Case 11B: Chunk (1,0) crashes via worker.onerror on attempt 1, succeeds on retry (attempt 2)
          if (msg.cx === 1 && msg.cz === 0 && attempt === 1) {
            queueMicrotask(() => {
              workerInstance.onerror?.({
                message: 'Simulated uncaught worker.onerror runtime exception',
              } as unknown as ErrorEvent);
            });
            return true;
          }

          // Case 11C: Chunk (-1,0) fails permanently on all attempts (tests retry bound <= 2 -> max 3 attempts)
          if (msg.cx === -1 && msg.cz === 0) {
            queueMicrotask(() => {
              workerInstance.onmessage?.({
                target: workerInstance,
                data: { reqId: msg.reqId, error: 'Simulated persistent unrecoverable chunk failure' },
              } as unknown as MessageEvent);
            });
            return true;
          }

          return false;
        },
      });

    const group = new THREE.Group();
    const cm = new ChunkManager(group, workerFactory);
    const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 6000);

    cm.update(0, 0, 1, true, 0.5, true, 0.5);
    for (let i = 0; i < 30; i++) {
      await flushMicrotasks();
      cm.tick(0.016, camera);
    }

    const chunk00 = (cm as any).activeChunks.get(packChunkKey(0, 0));
    const chunk10 = (cm as any).activeChunks.get(packChunkKey(1, 0));
    const chunkNeg10 = (cm as any).activeChunks.get(packChunkKey(-1, 0));

    assert(chunk00 && chunk00.state === 'ready' && chunk00.mesh, `Chunk (0,0) must recover after transient data.error`);
    assert(attemptCounts.get('0,0') === 2, `Chunk (0,0) must have taken 2 attempts (got ${attemptCounts.get('0,0')})`);

    assert(chunk10 && chunk10.state === 'ready' && chunk10.mesh, `Chunk (1,0) must recover after worker.onerror crash`);
    assert(attemptCounts.get('1,0') === 2, `Chunk (1,0) must have taken 2 attempts (got ${attemptCounts.get('1,0')})`);

    assert(
      attemptCounts.get('-1,0') === 3,
      `Permanently failing chunk (-1,0) must stop after 1 initial + 2 retries = 3 attempts (got ${attemptCounts.get('-1,0')})`
    );
    assert(
      !chunkNeg10 || chunkNeg10.state !== 'generating',
      `Permanently failed chunk (-1,0) must not remain stuck in 'generating' state`
    );
    assert(
      (cm as any).idleWorkers.length === (cm as any).workers.length,
      `All workers must return to idleWorkers pool after error recovery`
    );

    cm.dispose();

    report.scenarios.scenario11_workerFailureRecovery = {
      transientTaskErrorRecovered: true,
      workerOnErrorCrashRecovered: true,
      permanentFailureBoundedAtAttempts: attemptCounts.get('-1,0'),
      allWorkersIdleAfterRecovery: true,
      status: 'PASS',
    };
    console.log(`  ✓ PASS | data.error recovered (2 attempts) | worker.onerror recovered (2 attempts) | Permanent failure bounded at 3 attempts`);
  }

  // ============================================================================
  // SCENARIO 12: RAPID EDITS DURING PENDING GENERATION AND MESHING
  // ============================================================================
  console.log('[Scenario 12/13] Rapid Edits During Pending Generation & Meshing...');
  {
    const deferredResponses: Array<() => void> = [];
    const workerFactory = () =>
      createConfigurableWorker({
        onTask(msg, workerInstance) {
          if (msg.cx === 0 && msg.cz === 0) {
            const payload = createSyntheticGeometryPayload(msg.cx, msg.cz, msg.lod ?? 1, msg.version ?? 1);
            deferredResponses.push(() => {
              workerInstance.onmessage?.({
                target: workerInstance,
                data: { reqId: msg.reqId, cx: msg.cx, cz: msg.cz, ...payload },
              } as unknown as MessageEvent);
            });
            return true;
          }
          return false;
        },
      });

    const group = new THREE.Group();
    const cm = new ChunkManager(group, workerFactory);
    const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 6000);
    PerformanceProfiler.reset();

    // 12A: Start initial generation of (0,0) (version 1) and let non-deferred neighbor chunks finish
    cm.update(0, 0, 1, true, 0.5, true, 0.5);
    await flushMicrotasks();
    await flushMicrotasks();
    assert(deferredResponses.length === 1, `Chunk (0,0) v1 should be in-flight on worker`);

    // Perform a block edit on (0,0) WHILE initial generation (!chunk.mesh) is still pending
    cm.notifyBlockChanged(8, 20, 8);
    cm.tick(0.016, camera);

    // Complete initial v1 worker task -> finalizeChunk must apply v1 mesh AND immediately queue v2 follow-up edit!
    deferredResponses.shift()!();
    cm.tick(0.016, camera);

    const chunk00 = (cm as any).activeChunks.get(packChunkKey(0, 0));
    assert(Boolean(chunk00.mesh), `Initial v1 mesh must be visible immediately after v1 completes`);
    assert(
      chunk00.state === 'generating' && chunk00.version === 2 && deferredResponses.length === 1,
      `Follow-up edit task v2 must be automatically queued & started (got state=${chunk00.state}, v=${chunk00.version})`
    );

    // 12B: While v2 is generating on an already-visible chunk (chunk00.mesh exists), perform 3 rapid edits!
    // Even if v2 finishes into resolveQueue before tick(), the new edits must cancel/supersede v2 so v2 is NEVER applied!
    deferredResponses.shift()!(); // v2 lands in resolveQueue
    cm.notifyBlockChanged(9, 20, 8);
    cm.notifyBlockChanged(10, 20, 8);
    cm.notifyBlockChanged(11, 20, 8);

    // tick() processes dirtyTerrainChunks BEFORE resolveQueue, cancelling v2 (splicing it from resolveQueue) and starting v4!
    cm.tick(0.016, camera);
    assert(
      PerformanceProfiler.cancelledChunkTasks > 0 || PerformanceProfiler.staleChunkTasks > 0,
      `Obsolete intermediate edit v2 must be cancelled/marked stale`
    );
    assert(deferredResponses.length === 1, `Coalesced latest edit task must be dispatched to worker`);

    // Complete final coalesced task
    deferredResponses.shift()!();
    cm.tick(0.016, camera);
    assert(chunk00.state === 'ready' && chunk00.version >= 3, `Chunk (0,0) must reach 'ready' at latest version (${chunk00.version})`);

    cm.dispose();

    report.scenarios.scenario12_rapidEditsDuringPendingGen = {
      initialGenEditFollowUpVerified: true,
      rapidEditsCoalescedWithoutStaleUpload: true,
      finalChunkVersion: chunk00.version,
      cancelledTasks: PerformanceProfiler.cancelledChunkTasks,
      staleTasks: PerformanceProfiler.staleChunkTasks,
      status: 'PASS',
    };
    console.log(`  ✓ PASS | Pending initial-gen follow-up & rapid-edit coalescing verified (final v=${chunk00.version})`);
  }

  // ============================================================================
  // SCENARIO 13: ADAPTIVE PERFORMANCE HYSTERESIS, MEMORY PRESSURE & OBSERVABILITY
  // ============================================================================
  console.log('[Scenario 13/13] Adaptive Performance Hysteresis, Memory Pressure & Observability...');
  {
    PerformanceProfiler.setEnabled(true);
    PerformanceProfiler.reset();
    AdaptivePerformanceManager.reset();
    AdaptivePerformanceManager.setExecutionProfile('balanced');

    // 1. Single isolated frame spike must NOT downgrade loadLevel (Hysteresis test)
    for (let i = 0; i < 59; i++) {
      PerformanceProfiler.pushStageSample('frameTimeMs', 12.0);
    }
    PerformanceProfiler.pushStageSample('frameTimeMs', 42.0); // 1 isolated spike
    AdaptivePerformanceManager.evaluateBottlenecksAndAdapt(2000, 16);

    assert(
      AdaptivePerformanceManager.diagnosis.isIsolatedSpike === true &&
        AdaptivePerformanceManager.budgets.loadLevel === 0,
      `Single isolated spike must not trigger loadLevel downgrade (loadLevel=${AdaptivePerformanceManager.budgets.loadLevel})`
    );

    // 2. Sustained degradation across >= 2 evaluation windows must step down budgets & visual quality tier
    for (let i = 0; i < 60; i++) {
      PerformanceProfiler.pushStageSample('entityUpdateMs', 6.5);
      PerformanceProfiler.pushStageSample('frameTimeMs', 26.0);
    }
    AdaptivePerformanceManager.evaluateBottlenecksAndAdapt(4000, 16);
    AdaptivePerformanceManager.evaluateBottlenecksAndAdapt(6000, 16);

    assert(
      AdaptivePerformanceManager.diagnosis.isPersistentDegradation === true &&
        AdaptivePerformanceManager.budgets.loadLevel >= 1,
      `Sustained degradation must step down budgets (loadLevel=${AdaptivePerformanceManager.budgets.loadLevel})`
    );

    // 3. Sustained healthy frames across >= 3 windows must recover loadLevel back to 0
    for (let i = 0; i < 60; i++) {
      PerformanceProfiler.pushStageSample('entityUpdateMs', 0.4);
      PerformanceProfiler.pushStageSample('frameTimeMs', 11.0);
    }
    AdaptivePerformanceManager.evaluateBottlenecksAndAdapt(9000, 16);
    AdaptivePerformanceManager.evaluateBottlenecksAndAdapt(12000, 16);
    AdaptivePerformanceManager.evaluateBottlenecksAndAdapt(15000, 16);

    assert(
      AdaptivePerformanceManager.budgets.loadLevel === 0,
      `Sustained healthy windows must restore loadLevel to 0 (got ${AdaptivePerformanceManager.budgets.loadLevel})`
    );

    // 4. Memory pressure triggers bounded cache reduction immediately
    const nominalMaxCached = AdaptivePerformanceManager.budgets.maxCachedChunks;
    PerformanceProfiler.activeBufferBytes = 250 * 1024 * 1024; // 250 MB (> 1.25x budget)
    AdaptivePerformanceManager.evaluateBottlenecksAndAdapt(18000, 16);
    const pressuredMaxCached = AdaptivePerformanceManager.budgets.maxCachedChunks;
    assert(
      AdaptivePerformanceManager.diagnosis.primaryCategory === 'MEMORY_PRESSURE' &&
        pressuredMaxCached < nominalMaxCached,
      `Memory pressure must reduce maxCachedChunks (${pressuredMaxCached} < ${nominalMaxCached})`
    );
    PerformanceProfiler.activeBufferBytes = 0;
    AdaptivePerformanceManager.reset();

    // 5. Production Observability: clean enable/disable & getDiagnosticReport()
    const diagReport = PerformanceProfiler.getDiagnosticReport('phase6_certification');
    assert(
      Boolean(diagReport.buildMode && diagReport.environment && Array.isArray(diagReport.measurementLimitations)),
      `Diagnostic report must include buildMode, environment, and measurementLimitations`
    );

    PerformanceProfiler.setEnabled(false);
    PerformanceProfiler.reset();
    PerformanceProfiler.beginFrame();
    PerformanceProfiler.recordStage('playerControllerMs', 5.0);
    PerformanceProfiler.endFrame();
    assert(
      PerformanceProfiler.getStagePercentiles('frameTimeMs').samples === 0,
      `Disabled profiler must collect 0 samples with zero overhead`
    );
    PerformanceProfiler.setEnabled(true);

    report.scenarios.scenario13_adaptiveAndObservability = {
      isolatedSpikeIgnored: true,
      persistentDegradationAdapted: true,
      healthyRecoveryVerified: true,
      memoryPressureCacheReduction: `${nominalMaxCached} -> ${pressuredMaxCached}`,
      diagnosticReportMetadataVerified: true,
      cleanDisableVerified: true,
      status: 'PASS',
    };
    console.log(`  ✓ PASS | Hysteresis, memory-pressure cache reduction (${nominalMaxCached}->${pressuredMaxCached}), recovery & observability verified`);
  }

  const outPath = path.resolve(process.cwd(), 'PERFORMANCE_PHASE6_CERTIFICATION.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf-8');
  console.log('\n================================================================================');
  console.log('ALL 13 PHASE 6 PRODUCTION CERTIFICATION SCENARIOS PASSED!');
  console.log(`Saved reproducible certification artifact to: ${outPath}`);
  console.log('================================================================================');
}

runPhase6CertificationSuite().catch((err) => {
  console.error('Phase 6 Certification Suite failed:', err);
  process.exit(1);
});
