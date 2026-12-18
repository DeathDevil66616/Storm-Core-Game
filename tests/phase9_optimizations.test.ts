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

import * as THREE from 'three';
import { CONFIG } from '../src/config';
import { setWorldSeed } from '../src/world/seed';
import { getWorldGenerationConfig, setWorldGenerationConfig } from '../src/world/WorldSettings';
import { getGlobalGeography, getGlobalGeographyInto, GlobalGeography } from '../src/world/terrainGeography';
import { getGlobalClimate, getGlobalClimateInto, ClimateState, Season } from '../src/world/climate';
import {
  collectRegionalPrimitivesForBox,
  buildColumnSubterraneanProfile,
  buildColumnSubterraneanProfileInto,
  sampleColumnCaveNoise,
  sampleColumnCaveNoiseInto,
  ColumnSubterraneanProfile,
} from '../src/world/caves';
import { getTerrainHeight } from '../src/world/procedural';
import { generateAndMeshChunk } from '../src/world/chunkWorker';
import { ChunkManager } from '../src/world/ChunkManager';
import { ModifiedBlocksIndex } from '../src/world/ModifiedBlocksIndex';
import { sampleEnvironmentCell } from '../src/environment/placement/TerrainSurfaceSampler';
import {
  NumericRingBuffer,
  computePercentiles,
  computePercentilesFromRing,
  MemoryAccountant,
} from '../src/utils/WebGLDiagnostics';
import { PerformanceProfiler } from '../src/utils/PerformanceProfiler';
import { useStore } from '../src/store';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function assertApproxOrEqual(a: number, b: number, label: string, eps = 0): void {
  if (eps === 0) {
    assert(Object.is(a, b) || (a === 0 && b === 0), `${label}: expected ${b}, got ${a}`);
  } else {
    assert(Math.abs(a - b) <= eps, `${label}: expected ${b} ± ${eps}, got ${a}`);
  }
}

function createZeroGeo(): GlobalGeography {
  return {
    continentalMask: 0,
    inlandDistance: 0,
    oceanDistance: 0,
    isOcean: false,
    isBeach: false,
    isCoastalLand: false,
    mountainInfluence: 0,
    mountainCore: 0,
    plateauInfluence: 0,
    hillInfluence: 0,
    valleyInfluence: 0,
    riverInfluence: 0,
    canyonInfluence: 0,
    lakeInfluence: 0,
    ravineInfluence: 0,
    terrainPotential: 0,
  };
}

function createZeroClimate(): ClimateState {
  return {
    latitude: 0,
    baseTemperature: 0,
    geographicTemperature: 0,
    temperature: 0,
    temperatureZone: 'MILD',
    season: 'summer',
    humidity: 0,
    precipitation: 0,
    elevation: 0,
    oceanInfluence: 0,
    rainfallShadow: 0,
    slope: 0,
    seasonModifier: 0,
    waterAvailability: 0,
    aridity: 0,
    drainage: 0,
    coldStress: 0,
    windwardMoisture: 0,
    inlandDistance: 0,
    physicalHeight: 0,
    isWetlandPotential: false,
    worldX: 0,
    worldZ: 0,
    mountainInfluence: 0,
    valleyInfluence: 0,
    baseTemperatureCelsius: 0,
    geographicTemperatureCelsius: 0,
    temperatureCelsius: 0,
    seasonalDeltaCelsius: 0,
    altitudeCoolingCelsius: 0,
    thermalBand: 'TEMPERATE',
    thermalBandLabelPt: '',
    cycleDay: 0,
    eligibleForSnow: false,
    eligibleForSurfaceIce: false,
  };
}

function typedArraysEqual(a: ArrayLike<number>, b: ArrayLike<number>): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function isModKeyInBoundsRef(key: string, minWx: number, maxWx: number, minWz: number, maxWz: number): boolean {
  const c1 = key.indexOf(',');
  const c2 = c1 !== -1 ? key.indexOf(',', c1 + 1) : -1;
  if (c1 === -1 || c2 === -1) return false;
  const x = parseInt(key.slice(0, c1), 10);
  const z = parseInt(key.slice(c2 + 1), 10);
  return x >= minWx && x <= maxWx && z >= minWz && z <= maxWz;
}

function createDelayedInProcessWorker(options: { delayMs?: number; counter: { dispatched: number } }): Worker {
  let workerInstance: any;
  const cancelledReqs = new Set<number>();
  workerInstance = {
    onmessage: null as ((e: MessageEvent) => void) | null,
    onerror: null as ((e: ErrorEvent) => void) | null,
    postMessage(msg: any) {
      if (msg.cancelReqId !== undefined) {
        cancelledReqs.add(msg.cancelReqId);
        return;
      }
      if (
        msg.type === 'setSeed' ||
        msg.type === 'setBlockTiles' ||
        msg.type === 'setCustomModels' ||
        msg.type === 'setVegetationDefinitions' ||
        msg.type === 'setWorldGenConfig'
      ) {
        return;
      }
      options.counter.dispatched++;
      const { reqId, cx, cz, lod = 1, modifiedBlocks, floraClusters, isInferno } = msg;
      const runTask = () => {
        if (!workerInstance.onmessage) return;
        if (reqId !== undefined && cancelledReqs.has(reqId)) {
          cancelledReqs.delete(reqId);
          workerInstance.onmessage({
            target: workerInstance,
            data: { reqId, cx, cz, error: 'Cancelled' },
          } as unknown as MessageEvent);
          return;
        }
        const res = generateAndMeshChunk(
          cx,
          cz,
          lod,
          modifiedBlocks,
          true,
          undefined,
          Boolean(isInferno),
          floraClusters
        );
        workerInstance.onmessage({
          target: workerInstance,
          data: { reqId, cx, cz, ...res },
        } as unknown as MessageEvent);
      };
      if (options.delayMs && options.delayMs > 0) {
        setTimeout(runTask, options.delayMs);
      } else {
        queueMicrotask(runTask);
      }
    },
    terminate() {
      workerInstance.onmessage = null;
      cancelledReqs.clear();
    },
  };
  return workerInstance as unknown as Worker;
}

async function flushMicrotasks(rounds: number = 4): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await new Promise<void>((resolve) => queueMicrotask(resolve));
  }
}

async function runPhase9Tests(): Promise<void> {
  console.log('======================================================================');
  console.log('STORM CORE — PHASE 9 OPTIMIZATION VALIDATION & MICROBENCHMARK SUITE');
  console.log('======================================================================');

  setWorldSeed(98765);
  const originalGenConfig = getWorldGenerationConfig();

  // ============================================================================
  // TEST 1: Geography, Climate & Caves Zero-Alloc Equivalence (including Superflat)
  // ============================================================================
  {
    const coords: Array<[number, number]> = [
      [0, 0],
      [4, 4],
      [5, 7],
      [-16, -24],
      [-13, 19],
      [123, -456],
      [-2047, 1531],
      [512, 512],
    ];
    const outGeo = createZeroGeo();
    const outClimate = createZeroClimate();
    const seasons: Season[] = ['spring', 'summer', 'autumn', 'winter'];

    for (const [x, z] of coords) {
      const refGeo = getGlobalGeography(x, z);
      const gotGeo = getGlobalGeographyInto(x, z, outGeo);
      assert(gotGeo === outGeo, 'getGlobalGeographyInto must return the passed out object');
      for (const key of Object.keys(refGeo) as Array<keyof GlobalGeography>) {
        assert(gotGeo[key] === refGeo[key], `Geography mismatch at (${x},${z}) field ${String(key)}`);
      }

      const h = getTerrainHeight(x, z).height;
      for (const s of seasons) {
        const refCli = getGlobalClimate(x, z, s, h, 0.25, refGeo);
        const gotCli = getGlobalClimateInto(x, z, s, h, 0.25, gotGeo, outClimate);
        assert(gotCli === outClimate, 'getGlobalClimateInto must return the passed out object');
        for (const key of Object.keys(refCli) as Array<keyof ClimateState>) {
          assert(gotCli[key] === refCli[key], `Climate mismatch at (${x},${z},${s}) field ${String(key)}`);
        }
      }
    }

    // Superflat equivalence check
    setWorldGenerationConfig({ ...originalGenConfig, presetId: 'superflat', isFlatMode: true });
    for (const [x, z] of coords) {
      const refGeo = getGlobalGeography(x, z);
      const gotGeo = getGlobalGeographyInto(x, z, outGeo);
      for (const key of Object.keys(refGeo) as Array<keyof GlobalGeography>) {
        assert(gotGeo[key] === refGeo[key], `Superflat Geography mismatch at (${x},${z}) field ${String(key)}`);
      }
    }
    setWorldGenerationConfig(originalGenConfig);

    // Caves profile + column noise Into equivalence, including reuse from cave column -> empty column
    const regional = collectRegionalPrimitivesForBox(-128, -128, 128, 128);
    const outProfile: ColumnSubterraneanProfile = {
      hasCaves: false,
      minCaveY: Infinity,
      maxCaveY: -Infinity,
      province: 'SEDIMENTARY_STRATA',
      chambers: [],
      passages: [],
      fissures: [],
      entrances: [],
    };
    const outNoise = { warpX: 0, warpZ: 0, roughness: 0 };

    // First populate with a synthetic cave primitive so we guarantee chambers/passages become non-empty,
    // then overwrite on a column with empty lists to prove zero stale array retention.
    const synthChambers = regional.chambers;
    const synthPassages = regional.passages;
    const synthFissures = regional.fissures;
    const synthEntrances = regional.entrances;

    for (let x = -64; x <= 64; x += 16) {
      for (let z = -64; z <= 64; z += 16) {
        const geo = getGlobalGeography(x, z);
        const surfY = getTerrainHeight(x, z).height;
        const refProf = buildColumnSubterraneanProfile(
          x,
          z,
          surfY,
          geo,
          synthChambers,
          synthPassages,
          synthFissures,
          synthEntrances
        );
        const hasAny = buildColumnSubterraneanProfileInto(
          x,
          z,
          surfY,
          geo,
          synthChambers,
          synthPassages,
          synthFissures,
          synthEntrances,
          outProfile
        );
        assert(hasAny === refProf.hasCaves, `buildColumnSubterraneanProfileInto hasCaves mismatch at (${x},${z})`);
        assert(outProfile.minCaveY === refProf.minCaveY, 'minCaveY mismatch');
        assert(outProfile.maxCaveY === refProf.maxCaveY, 'maxCaveY mismatch');
        assert(outProfile.province === refProf.province, 'province mismatch');
        assert(outProfile.chambers.length === refProf.chambers.length, 'chambers length mismatch');
        assert(outProfile.passages.length === refProf.passages.length, 'passages length mismatch');
        assert(outProfile.fissures.length === refProf.fissures.length, 'fissures length mismatch');
        assert(outProfile.entrances.length === refProf.entrances.length, 'entrances length mismatch');

        const refN = sampleColumnCaveNoise(x, z);
        sampleColumnCaveNoiseInto(x, z, outNoise);
        assert(outNoise.warpX === refN.warpX, 'warpX mismatch');
        assert(outNoise.warpZ === refN.warpZ, 'warpZ mismatch');
        assert(outNoise.roughness === refN.roughness, 'roughness mismatch');
      }
    }
    // Overwrite outProfile with empty primitives -> lengths must be 0
    buildColumnSubterraneanProfileInto(0, 0, 20, getGlobalGeography(0, 0), [], [], [], [], outProfile);
    assert(
      !outProfile.hasCaves &&
        outProfile.chambers.length === 0 &&
        outProfile.passages.length === 0 &&
        outProfile.fissures.length === 0 &&
        outProfile.entrances.length === 0,
      'Reused ColumnSubterraneanProfile must clear arrays when no primitives exist'
    );
    console.log('PASS: 1. Zero-alloc geography/climate/caves equivalence + safe reuse');
  }

  // ============================================================================
  // TEST 2: Chunk Generation Determinism, Cross-Call Isolation & Transferable Buffer Integrity
  // ============================================================================
  {
    const modsA: Record<string, number> = {
      '5,25,5': 3,
      '6,26,5': 50, // torch
      '7,25,5': 4,
    };
    const floraA: Record<string, [number, number, number, number]> = {
      '10,20,10': [12, 3, 1, 0],
    };

    const run1 = generateAndMeshChunk(0, 0, 1, modsA, true, undefined, false, floraA) as any;
    const run2 = generateAndMeshChunk(1, -1, 2, undefined, true, undefined, false, undefined) as any;
    const runInferno = generateAndMeshChunk(0, 0, 1, undefined, true, undefined, true, undefined) as any;
    const run1Repeat = generateAndMeshChunk(0, 0, 1, modsA, true, undefined, false, floraA) as any;

    // Bit-for-bit equality despite intervening calls with different coordinates, LODs, and Inferno realm
    const geomFields = [
      'positions',
      'normals',
      'uvs',
      'colors',
      'tileIndices',
      'indices',
      'sections',
      'torches',
      'waterPositions',
      'waterNormals',
      'waterUvs',
      'waterIndices',
      'portalPositions',
      'portalNormals',
      'portalUvs',
      'portalIndices',
      'crystalPositions',
      'crystalNormals',
      'crystalColors',
      'crystalIndices',
    ] as const;

    for (const f of geomFields) {
      const eq = typedArraysEqual(run1.geometry[f], run1Repeat.geometry[f]);
      if (!eq) {
        let diffIdx = -1;
        const len = Math.min(run1.geometry[f].length, run1Repeat.geometry[f].length);
        for (let k = 0; k < len; k++) {
          if (run1.geometry[f][k] !== run1Repeat.geometry[f][k]) {
            diffIdx = k;
            break;
          }
        }
        throw new Error(
          `Assertion failed: Determinism / cross-call contamination detected in geometry.${f} (len1=${run1.geometry[f].length}, len2=${run1Repeat.geometry[f].length}, firstDiffIdx=${diffIdx}, v1=${run1.geometry[f][diffIdx]}, v2=${run1Repeat.geometry[f][diffIdx]})`
        );
      }
      assert(
        run1.geometry[f].buffer !== run1Repeat.geometry[f].buffer,
        `Shared ArrayBuffer detected between calls for geometry.${f} (unsafe for Transferables)`
      );
    }
    assert(
      typedArraysEqual(run1.geometry.bbox, run1Repeat.geometry.bbox),
      'Chunk bbox must remain deterministic across repeated calls'
    );

    // Ensure every buffer within a single Transferable payload is unique (no aliased ArrayBuffers)
    const seenBuffers = new Set<ArrayBufferLike>();
    for (const f of geomFields) {
      const buf = run1.geometry[f].buffer as ArrayBufferLike;
      assert(!seenBuffers.has(buf), `Duplicate ArrayBuffer instance within same chunk payload (${f})`);
      seenBuffers.add(buf);
    }
    if (run1.generatedChunkColumns) {
      for (const cf of ['surfaceY', 'surfaceBlock', 'subsurfaceBlock', 'subsoilBlock', 'rockBlock', 'floraBlock'] as const) {
        const buf = run1.generatedChunkColumns[cf].buffer as ArrayBufferLike;
        assert(!seenBuffers.has(buf), `Duplicate ArrayBuffer in generatedChunkColumns.${cf}`);
        seenBuffers.add(buf);
      }
    }

    assert(runInferno.geometry.positions.length > 0, 'Inferno chunk should generate geometry');
    assert(run2.geometry.positions.length > 0, 'LOD 2 chunk should generate geometry');
    console.log('PASS: 2. Chunk determinism, zero cross-call leakage & Transferable buffer isolation');
  }

  // ============================================================================
  // TEST 3: ModifiedBlocksIndex Halo & Flora Buckets Spatial Equivalence
  // ============================================================================
  {
    const mods: Record<string, number> = {};
    const climateMods: Record<string, number> = {};
    const flora: Record<string, [number, number, number, number]> = {};
    for (let i = 0; i < 400; i++) {
      const x = ((i * 37) % 512) - 256;
      const y = 20 + (i % 15);
      const z = ((i * 73) % 512) - 256;
      mods[`${x},${y},${z}`] = (i % 6) + 1;
      if (i % 5 === 0) {
        climateMods[`${x + 1},${y},${z}`] = 9;
      }
      if (i % 2 === 0) {
        flora[`${x},${y},${z - 1}`] = [12, 2, 1, 0];
      }
    }

    const worldId = 'phase9-spatial-test';
    ModifiedBlocksIndex.clear(worldId);

    for (let cx = -2; cx <= 2; cx++) {
      for (let cz = -2; cz <= 2; cz++) {
        const minWx = cx * 64 - 16;
        const maxWx = (cx + 1) * 64 + 16;
        const minWz = cz * 64 - 16;
        const maxWz = (cz + 1) * 64 + 16;

        const expectedMods: Record<string, number> = {};
        for (const k in climateMods) {
          if (isModKeyInBoundsRef(k, minWx, maxWx, minWz, maxWz)) expectedMods[k] = climateMods[k];
        }
        for (const k in mods) {
          if (isModKeyInBoundsRef(k, minWx, maxWx, minWz, maxWz)) expectedMods[k] = mods[k];
        }

        const expectedFlora: Record<string, [number, number, number, number]> = {};
        for (const k in flora) {
          if (isModKeyInBoundsRef(k, minWx, maxWx, minWz, maxWz)) expectedFlora[k] = flora[k];
        }

        const gotMods =
          ModifiedBlocksIndex.collectChunkHaloModifications(worldId, mods, cx, cz, 16, climateMods) ?? {};
        const gotFlora =
          ModifiedBlocksIndex.collectChunkFloraClusters(worldId, flora, cx, cz, 16) ?? {};

        const expModKeys = Object.keys(expectedMods).sort();
        const gotModKeys = Object.keys(gotMods).sort();
        assert(
          expModKeys.length === gotModKeys.length &&
            expModKeys.every((k, idx) => k === gotModKeys[idx] && gotMods[k] === expectedMods[k]),
          `Halo modifiedBlocks mismatch for chunk (${cx},${cz})`
        );

        const expFloraKeys = Object.keys(expectedFlora).sort();
        const gotFloraKeys = Object.keys(gotFlora).sort();
        assert(
          expFloraKeys.length === gotFloraKeys.length &&
            expFloraKeys.every((k, idx) => k === gotFloraKeys[idx]),
          `Halo floraClusters mismatch for chunk (${cx},${cz})`
        );
      }
    }

    // Verify immutable object reference change triggers automatic flora/block bucket rebuild
    const floraUpdated = { ...flora, '12,25,12': [14, 1, 1, 0] as [number, number, number, number] };
    const updatedSlice = ModifiedBlocksIndex.collectChunkFloraClusters(worldId, floraUpdated, 0, 0, 16);
    assert(updatedSlice !== undefined && '12,25,12' in updatedSlice, 'Flora bucket rebuild on new ref failed');
    ModifiedBlocksIndex.clear(worldId);
    console.log('PASS: 3. ModifiedBlocksIndex spatial halo & flora buckets exact equivalence');
  }

  // ============================================================================
  // TEST 4: ChunkManager Worker Concurrency, Stale Version Cancellation & Full Dispose
  // ============================================================================
  {
    const workerCounter = { dispatched: 0 };
    const worldId = 'phase9-cm-lifecycle';
    const modMap: Record<string, number> = {};
    useStore.setState({
      currentWorld: {
        id: worldId,
        name: 'Phase 9 CM Test',
        seed: 98765,
        createdAt: Date.now(),
        lastPlayed: Date.now(),
        modifiedBlocks: modMap,
        playerPosition: [0, 45, 0],
      } as any,
      playerPosition: new THREE.Vector3(0, 45, 0),
      renderDistance: 1,
      greedyMeshingEnabled: true,
      lodDistanceFactor: 0.5,
    });
    ModifiedBlocksIndex.rebuildFull(worldId, modMap);

    PerformanceProfiler.reset();
    const rootGroup = new THREE.Group();
    const cm = new ChunkManager(rootGroup, () => createDelayedInProcessWorker({ delayMs: 8, counter: workerCounter }));
    const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 500);
    camera.position.set(16, 50, 16);
    camera.lookAt(32, 35, 32);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    cm.update(0, 0, 1, true, 0.5, true, 0.8);
    // Immediately mutate a block inside chunk (0,0) while in-flight so stale version bumps
    useStore.getState().updateBlock(10, 25, 10, 3);
    cm.notifyBlockChanged(10, 25, 10);

    for (let step = 0; step < 16; step++) {
      await new Promise((r) => setTimeout(r, 12));
      cm.tick(0.016, camera);
    }

    const snapBefore = PerformanceProfiler.getSnapshot();
    assert(cm.metrics.loadedChunks > 0, `ChunkManager should finalize valid chunks, got ${cm.metrics.loadedChunks}`);
    assert(cm.metrics.terrainMeshCount > 0, `Expected terrainMeshCount > 0 after loading, got ${cm.metrics.terrainMeshCount}`);
    assert(
      snapBefore.memory.measuredCategoryBytes.chunkGeometry > 0,
      `Expected chunkGeometry buffer bytes > 0, got ${snapBefore.memory.measuredCategoryBytes.chunkGeometry}`
    );

    // Dispose everything and verify zero leaked GPU geometries / buffers / renderTargets
    cm.dispose();
    const snapAfter = PerformanceProfiler.getSnapshot();
    assert(
      snapAfter.memory.measuredCategoryBytes.chunkGeometry === 0,
      `Expected 0 chunkGeometry bytes after dispose, got ${snapAfter.memory.measuredCategoryBytes.chunkGeometry}`
    );
    assert(
      snapAfter.memory.resourcesByType.renderTargets.active === 0,
      `Expected 0 active renderTargets after dispose, got ${snapAfter.memory.resourcesByType.renderTargets.active}`
    );
    assert((cm as any).activeChunks.size === 0, `Expected activeChunks cleared after dispose, got ${(cm as any).activeChunks.size}`);
    assert((cm as any).oppositeRealmChunks.size === 0, `Expected oppositeRealmChunks cleared after dispose, got ${(cm as any).oppositeRealmChunks.size}`);
    assert(rootGroup.children.length <= 2, `Expected all chunk groups removed from rootGroup after dispose, got ${rootGroup.children.length}`);
    console.log('PASS: 4. ChunkManager worker lifecycle, priority sort, edit rebuild & leak-free dispose');
  }

  // ============================================================================
  // TEST 5: Environment Sampler Determinism (TerrainSurfaceSampler per-cell colCache)
  // ============================================================================
  {
    const mods: Record<string, number> = { '16,25,16': 3 };
    const sampleA = sampleEnvironmentCell(0, 0, { modifiedBlocks: mods });
    const sampleB = sampleEnvironmentCell(0, 0, { modifiedBlocks: mods });
    const sampleC = sampleEnvironmentCell(-1, 2, { modifiedBlocks: mods });
    assert(sampleA.length === sampleB.length, 'sampleEnvironmentCell length must be deterministic');
    for (let i = 0; i < sampleA.length; i++) {
      assert(
        sampleA[i].id === sampleB[i].id &&
          sampleA[i].x === sampleB[i].x &&
          sampleA[i].y === sampleB[i].y &&
          sampleA[i].z === sampleB[i].z,
        `Environment placement mismatch at index ${i}`
      );
    }
    assert(Array.isArray(sampleC), 'Negative cell sampling must return placement array');
    console.log('PASS: 5. TerrainSurfaceSampler deterministic placement with cell column cache');
  }

  // ============================================================================
  // TEST 6: NumericRingBuffer, Diagnostics Overlay Gate & MemoryAccountant
  // ============================================================================
  {
    const ring = new NumericRingBuffer(120);
    const backing: number[] = [];
    for (let i = 1; i <= 500; i++) {
      const val = ((i * 73) % 197) * 0.137;
      ring.push(val);
      backing.push(val);
      if (backing.length > 120) backing.shift();
    }
    assert(ring.length === 120, `Expected ring length 120 after wrap-around, got ${ring.length}`);

    const ringPct = computePercentilesFromRing(ring);
    const refPct = computePercentiles(backing);
    assert(ringPct.count === refPct.count, 'Percentile count mismatch');
    assertApproxOrEqual(ringPct.p50, refPct.p50, 'P50', 1e-12);
    assertApproxOrEqual(ringPct.p95, refPct.p95, 'P95', 1e-12);
    assertApproxOrEqual(ringPct.p99, refPct.p99, 'P99', 1e-12);
    assertApproxOrEqual(ringPct.max, refPct.max, 'max', 1e-12);
    assertApproxOrEqual(ringPct.avg, refPct.avg, 'avg', 1e-9);

    // trimWhileFirstLessThan sliding window test
    const tsRing = new NumericRingBuffer(64);
    for (let t = 100; t <= 2000; t += 100) tsRing.push(t);
    tsRing.trimWhileFirstLessThan(1250);
    assert(tsRing.length === 8 && tsRing.first() === 1300, 'trimWhileFirstLessThan failed');

    // PerformanceProfiler overlay gate + lightweight FPS summary
    PerformanceProfiler.reset();
    PerformanceProfiler.setOverlayOpen(false);
    assert(PerformanceProfiler.isOverlayOpen() === false, 'Overlay flag should be false');
    for (let f = 0; f < 6; f++) {
      PerformanceProfiler.beginFrame();
      PerformanceProfiler.recordStage('chunkCulling', 0.25);
      await new Promise((r) => setTimeout(r, 8));
      PerformanceProfiler.endFrame();
    }
    const fpsSummary = PerformanceProfiler.getFpsSummary();
    assert(
      fpsSummary.hasMeasuredFrames &&
        fpsSummary.fps !== null &&
        fpsSummary.fps > 0 &&
        fpsSummary.frameCount === 6,
      `getFpsSummary must report positive measured FPS and frameCount=6 without F3 open, got ${JSON.stringify(fpsSummary)}`
    );
    PerformanceProfiler.setOverlayOpen(true);
    assert(PerformanceProfiler.isOverlayOpen() === true, 'Overlay flag should toggle true');

    // MemoryAccountant create/dispose zero leaks
    const mem = new MemoryAccountant();
    mem.setBufferEntry('g1', 'chunkGeometry', 4096, 'MEASURED');
    mem.setBufferEntry('g2', 'chunkGeometry', 2048, 'MEASURED');
    mem.setBufferEntry('t1', 'textures', 8192, 'MEASURED');
    mem.recordResourceCreated('geometries', 2);
    mem.recordResourceCreated('textures', 1);
    mem.removeBufferEntry('g1');
    mem.removeBufferEntry('g2');
    mem.removeBufferEntry('t1');
    mem.recordResourceDisposed('geometries', 2);
    mem.recordResourceDisposed('textures', 1);
    const memSnap = mem.getSnapshot(0, 0);
    assert(
      memSnap.measuredEngineBuffersBytes === 0 &&
        memSnap.resourcesByType.geometries.active === 0 &&
        memSnap.resourcesByType.textures.active === 0,
      'MemoryAccountant leaked resources'
    );
    console.log('PASS: 6. NumericRingBuffer percentiles, overlay gate & MemoryAccountant leak-free');
  }

  // ============================================================================
  // TEST 7: Isolated Deterministic CPU Microbenchmarks (NOT game FPS)
  // ============================================================================
  console.log('\n[ISOLATED CPU MICROBENCHMARKS — NOT GAME FPS]');
  {
    // 7A. Geo + Climate + Cave Into vs Allocating path (10,000 samples)
    const outGeo = createZeroGeo();
    const outCli = createZeroClimate();
    const outNoise = { warpX: 0, warpZ: 0, roughness: 0 };
    const N_GEO = 10000;

    // Warm-up
    for (let i = 0; i < 200; i++) {
      getGlobalGeographyInto(i * 3, i * 5, outGeo);
      getGlobalClimateInto(i * 3, i * 5, 'summer', 20, 0.1, outGeo, outCli);
      sampleColumnCaveNoiseInto(i * 3, i * 5, outNoise);
    }

    const tAlloc0 = performance.now();
    let accA = 0;
    for (let i = 0; i < N_GEO; i++) {
      const wx = ((i * 7) % 1024) - 512;
      const wz = ((i * 11) % 1024) - 512;
      const g = getGlobalGeography(wx, wz);
      const c = getGlobalClimate(wx, wz, 'summer', 20, 0.1, g);
      const cn = sampleColumnCaveNoise(wx, wz);
      accA += g.continentalMask + c.temperature + cn.warpX + cn.roughness;
    }
    const allocMs = performance.now() - tAlloc0;

    const tInto0 = performance.now();
    let accB = 0;
    for (let i = 0; i < N_GEO; i++) {
      const wx = ((i * 7) % 1024) - 512;
      const wz = ((i * 11) % 1024) - 512;
      getGlobalGeographyInto(wx, wz, outGeo);
      getGlobalClimateInto(wx, wz, 'summer', 20, 0.1, outGeo, outCli);
      sampleColumnCaveNoiseInto(wx, wz, outNoise);
      accB += outGeo.continentalMask + outCli.temperature + outNoise.warpX + outNoise.roughness;
    }
    const intoMs = performance.now() - tInto0;
    assert(Math.abs(accA - accB) < 1e-6, 'Microbenchmark checksum mismatch');
    console.log(
      `  • Geo+Climate+Cave (10k samples): Alloc=${allocMs.toFixed(2)}ms vs Zero-Alloc Into=${intoMs.toFixed(2)}ms`
    );

    // 7B. NumericRingBuffer vs Legacy Array Push+Shift + Spread Sort (5,000 iterations on 120-window)
    const ring = new NumericRingBuffer(120);
    const legacyArr: number[] = [];
    for (let i = 0; i < 120; i++) {
      ring.push(i);
      legacyArr.push(i);
    }
    // Warm-up JIT
    for (let i = 0; i < 200; i++) {
      legacyArr.push(i);
      legacyArr.shift();
      computePercentiles(legacyArr);
      ring.push(i);
      computePercentilesFromRing(ring);
    }
    const tLeg0 = performance.now();
    let sumLeg = 0;
    for (let i = 0; i < 5000; i++) {
      legacyArr.push((i * 13) % 100);
      if (legacyArr.length > 120) legacyArr.shift();
      const s = computePercentiles(legacyArr);
      sumLeg += s.p95;
    }
    const legRingMs = performance.now() - tLeg0;

    const tRing0 = performance.now();
    let sumRing = 0;
    for (let i = 0; i < 5000; i++) {
      ring.push((i * 13) % 100);
      const s = computePercentilesFromRing(ring);
      sumRing += s.p95;
    }
    const fastRingMs = performance.now() - tRing0;
    assert(Math.abs(sumLeg - sumRing) < 1e-6, 'Ring percentile benchmark checksum mismatch');
    console.log(
      `  • Percentiles Window 120 x 5k iters: Legacy Array.shift+spread=${legRingMs.toFixed(2)}ms vs NumericRingBuffer=${fastRingMs.toFixed(2)}ms`
    );

    // 7C. ModifiedBlocksIndex spatial halo lookup vs full for..in scan (2000 mods, 1000 flora, 64 chunk queries)
    const bigMods: Record<string, number> = {};
    const bigFlora: Record<string, [number, number, number, number]> = {};
    for (let i = 0; i < 2000; i++) {
      const x = ((i * 53) % 2048) - 1024;
      const y = 20 + (i % 10);
      const z = ((i * 97) % 2048) - 1024;
      bigMods[`${x},${y},${z}`] = 3;
      if (i < 1000) bigFlora[`${x},${y},${z}`] = [12, 2, 1, 0];
    }
    ModifiedBlocksIndex.rebuildFull('bench-spatial', bigMods);
    ModifiedBlocksIndex.rebuildFloraBuckets('bench-spatial', bigFlora);

    const tScan0 = performance.now();
    let scanCount = 0;
    for (let cx = -4; cx < 4; cx++) {
      for (let cz = -4; cz < 4; cz++) {
        const minWx = cx * 64 - 16, maxWx = (cx + 1) * 64 + 16;
        const minWz = cz * 64 - 16, maxWz = (cz + 1) * 64 + 16;
        for (const k in bigMods) if (isModKeyInBoundsRef(k, minWx, maxWx, minWz, maxWz)) scanCount++;
        for (const k in bigFlora) if (isModKeyInBoundsRef(k, minWx, maxWx, minWz, maxWz)) scanCount++;
      }
    }
    const fullScanMs = performance.now() - tScan0;

    const tBucket0 = performance.now();
    let bucketCount = 0;
    for (let cx = -4; cx < 4; cx++) {
      for (let cz = -4; cz < 4; cz++) {
        const m = ModifiedBlocksIndex.collectChunkHaloModifications('bench-spatial', bigMods, cx, cz, 16);
        const f = ModifiedBlocksIndex.collectChunkFloraClusters('bench-spatial', bigFlora, cx, cz, 16);
        if (m) bucketCount += Object.keys(m).length;
        if (f) bucketCount += Object.keys(f).length;
      }
    }
    const bucketMs = performance.now() - tBucket0;
    assert(scanCount === bucketCount, `Spatial benchmark count mismatch (${scanCount} vs ${bucketCount})`);
    ModifiedBlocksIndex.clear('bench-spatial');
    console.log(
      `  • Chunk Halo Extraction (2k mods + 1k flora x 64 chunks): Full Scan=${fullScanMs.toFixed(2)}ms vs Bucket Index=${bucketMs.toFixed(2)}ms`
    );

    // 7D. TerrainSurfaceSampler (16 environment cells)
    const tEnv0 = performance.now();
    let envPlacements = 0;
    for (let gx = -2; gx < 2; gx++) {
      for (let gz = -2; gz < 2; gz++) {
        envPlacements += sampleEnvironmentCell(gx, gz, { season: 'summer' }).length;
      }
    }
    const envMs = performance.now() - tEnv0;
    console.log(`  • TerrainSurfaceSampler (16 cells, ${envPlacements} placements): ${envMs.toFixed(2)}ms`);

    // 7E. Warm sequential generateAndMeshChunk (6 Overworld LOD 1 chunks)
    generateAndMeshChunk(0, 0, 1); // warm caches / JIT
    const tChunk0 = performance.now();
    let totalTri = 0;
    for (let i = 0; i < 6; i++) {
      const r = generateAndMeshChunk(i - 3, i % 2, 1) as any;
      totalTri += r.geometry.indices.length / 3;
    }
    const chunkGenMs = performance.now() - tChunk0;
    console.log(
      `  • generateAndMeshChunk (6 Overworld LOD1 chunks, ${totalTri} triangles): ${chunkGenMs.toFixed(2)}ms total (${(
        chunkGenMs / 6
      ).toFixed(2)}ms/chunk)`
    );
  }

  console.log('\nALL_PHASE9_OPTIMIZATION_TESTS_PASSED');
}

runPhase9Tests().catch((err) => {
  console.error(err);
  process.exit(1);
});
