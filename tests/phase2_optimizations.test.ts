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
import { generateAndMeshChunk, CHUNK_COLOR_HDR_SCALE } from '../src/world/chunkWorker';
import { ChunkManager } from '../src/world/ChunkManager';
import { WaterSimulator, LavaSimulator } from '../src/world/WaterSimulator';
import {
  ModifiedBlocksIndex,
  packChunkKey,
  unpackChunkCx,
  unpackChunkCz,
  packVoxelKey,
  unpackVoxelX,
  unpackVoxelY,
  unpackVoxelZ,
  VOXEL_STEP_X,
  VOXEL_STEP_Y,
  VOXEL_STEP_Z,
} from '../src/world/ModifiedBlocksIndex';
import { useStore } from '../src/store';
import { getTerrainHeight } from '../src/world/procedural';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function percentile(sortedValues: number[], p: number): number {
  if (sortedValues.length === 0) return 0;
  const idx = Math.min(
    sortedValues.length - 1,
    Math.max(0, Math.floor((p / 100) * sortedValues.length))
  );
  return sortedValues[idx];
}

/**
 * Lightweight deterministic in-process Worker implementation for Node.js benchmarking.
 * Uses a fast synthetic or real chunk mesh generator so ChunkManager's full lifecycle
 * (queues, worker pool, resolveQueue, finalizeChunk, frustum culling, cache LRU, disposal)
 * executes with real Three.js BufferGeometries and Meshes.
 */
function createInProcessChunkWorker(useFastSyntheticTerrain: boolean = false): Worker {
  let workerInstance: any;
  workerInstance = {
    onmessage: null as ((e: MessageEvent) => void) | null,
    onerror: null as ((e: ErrorEvent) => void) | null,
    postMessage(msg: any) {
      if (msg.type === 'setSeed' || msg.type === 'setBlockTiles' || msg.type === 'setCustomModels' || msg.type === 'setVegetationDefinitions') {
        return;
      }
      const { reqId, cx, cz, lod = 1, modifiedBlocks, isInferno } = msg;
      queueMicrotask(() => {
        if (!workerInstance.onmessage) return;
        if (!useFastSyntheticTerrain) {
          const res = generateAndMeshChunk(
            cx,
            cz,
            lod,
            modifiedBlocks,
            false,
            undefined,
            Boolean(isInferno)
          );
          workerInstance.onmessage({
            target: workerInstance,
            data: { reqId, ...res },
          } as unknown as MessageEvent);
          return;
        }

        // Fast deterministic terrain geometry with real compacted typed arrays (matching chunkWorker output schema)
        const quadCount = lod === 1 ? 512 : 128;
        const vCount = quadCount * 4;
        const iCount = quadCount * 6;
        const positions = new Float32Array(vCount * 3);
        const normals = new Int8Array(vCount * 3);
        const uvs = new Float32Array(vCount * 2);
        const colors = new Uint16Array(vCount * 3);
        const tileIndices = new Int16Array(vCount);
        const indices = vCount <= 65535 ? new Uint16Array(iCount) : new Uint32Array(iCount);

        const baseX = cx * 64;
        const baseZ = cz * 64;
        for (let q = 0; q < quadCount; q++) {
          const lx = (q & 15) * 4;
          const lz = ((q >> 4) & 15) * 4;
          const wy = (isInferno ? -180 : 32) + ((q * 7) & 15);
          const vBase = q * 4;
          const pBase = vBase * 3;
          positions[pBase] = baseX + lx;
          positions[pBase + 1] = wy;
          positions[pBase + 2] = baseZ + lz;
          positions[pBase + 3] = baseX + lx;
          positions[pBase + 4] = wy;
          positions[pBase + 5] = baseZ + lz + 1;
          positions[pBase + 6] = baseX + lx + 1;
          positions[pBase + 7] = wy;
          positions[pBase + 8] = baseZ + lz + 1;
          positions[pBase + 9] = baseX + lx + 1;
          positions[pBase + 10] = wy;
          positions[pBase + 11] = baseZ + lz;

          for (let k = 0; k < 4; k++) {
            normals[(vBase + k) * 3] = 0;
            normals[(vBase + k) * 3 + 1] = 1;
            normals[(vBase + k) * 3 + 2] = 0;
            colors[(vBase + k) * 3] = 16384;
            colors[(vBase + k) * 3 + 1] = 16384;
            colors[(vBase + k) * 3 + 2] = 16384;
            tileIndices[vBase + k] = 1;
          }

          const iBase = q * 6;
          indices[iBase] = vBase;
          indices[iBase + 1] = vBase + 1;
          indices[iBase + 2] = vBase + 2;
          indices[iBase + 3] = vBase;
          indices[iBase + 4] = vBase + 2;
          indices[iBase + 5] = vBase + 3;
        }

        const halfI = Math.floor(iCount / 2);
        const sections = new Int32Array([
          0, halfI, 0, 32, 0, 32, 48, 32,
          halfI, iCount - halfI, 32, 32, 32, 64, 48, 64,
        ]);

        const waterPositions = new Float32Array([
          0, 31.9, 0,
          0, 31.9, 4,
          4, 31.9, 4,
          4, 31.9, 0,
        ]);
        const waterNormals = new Int8Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]);
        const waterUvs = new Float32Array([0, 0, 0, 4, 4, 4, 4, 0]);
        const waterIndices = new Uint16Array([0, 1, 2, 0, 2, 3]);

        workerInstance.onmessage({
          target: workerInstance,
          data: {
            reqId,
            cx,
            cz,
            geometry: {
              positions,
              normals,
              uvs,
              colors,
              tileIndices,
              indices,
              sections,
              torches: new Float32Array([2, 34, 2]),
              waterPositions,
              waterNormals,
              waterUvs,
              waterIndices,
              portalPositions: new Float32Array(0),
              portalNormals: new Int8Array(0),
              portalUvs: new Float32Array(0),
              portalIndices: new Uint16Array(0),
              crystalPositions: new Float32Array(0),
              crystalNormals: new Int8Array(0),
              crystalColors: new Uint16Array(0),
              crystalIndices: new Uint16Array(0),
              bbox: [0, isInferno ? -180 : 31, 0, 64, (isInferno ? -180 : 32) + 16, 64],
              waterBbox: [0, 31, 0, 4, 32, 4],
              torchBbox: [2, 34, 2, 3, 35, 3],
            },
            perf: { heightTimeMs: 0.1, sliceTimeMs: 0.1, meshTimeMs: 0.1 },
          },
        } as unknown as MessageEvent);
      });
    },
    terminate() {
      workerInstance.onmessage = null;
    },
  };
  return workerInstance as unknown as Worker;
}

async function flushMicrotasks(rounds: number = 3): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await new Promise<void>((resolve) => queueMicrotask(resolve));
  }
}

async function runPhase2OptimizationSuite(): Promise<void> {
  console.log('======================================================================');
  console.log('STORM CORE — FASE 2: SUITE DE VALIDAÇÃO E BENCHMARKS DE MEMÓRIA/GEOMETRIA');
  console.log('======================================================================');
  setWorldSeed(12345);

  // ============================================================================
  // ETAPA 1 — COMPACTAÇÃO DOS BUFFERS DE VÉRTICES
  // ============================================================================
  console.log('\n[ETAPA 1] Validando compactação segura dos buffers de vértices e índices...');
  // Build a dense 3D checkerboard modification for one chunk without greedy meshing to exceed 65,535 vertices and validate Uint32Array fallback
  const denseMods: Record<string, number> = {};
  for (let y = 35; y < 51; y++) {
    for (let z = 0; z < 32; z++) {
      for (let x = 0; x < 32; x++) {
        if (((x + y + z) & 1) === 0) {
          denseMods[`${x},${y},${z}`] = 3; // Stone
        }
      }
    }
  }

  const sampleChunks: Array<{
    cx: number;
    cz: number;
    lod: number;
    isInferno: boolean;
    greedy: boolean;
    mods?: Record<string, number>;
    label: string;
  }> = [
    { cx: 0, cz: 0, lod: 1, isInferno: false, greedy: true, label: 'Overworld (0,0) LOD1' },
    { cx: 1, cz: 0, lod: 1, isInferno: false, greedy: true, label: 'Overworld (1,0) LOD1' },
    { cx: -1, cz: -1, lod: 1, isInferno: false, greedy: true, label: 'Overworld (-1,-1) LOD1' },
    { cx: 2, cz: -2, lod: 2, isInferno: false, greedy: true, label: 'Overworld (2,-2) LOD2' },
    { cx: 4, cz: 4, lod: 8, isInferno: false, greedy: true, label: 'Far Silhouette (4,4) LOD8' },
    { cx: 0, cz: 0, lod: 1, isInferno: true, greedy: true, label: 'Inferno (0,0) LOD1' },
    { cx: 0, cz: 0, lod: 1, isInferno: false, greedy: false, mods: denseMods, label: 'Dense >65k Verts (Uint32)' },
  ];

  let totalLegacyBytes = 0;
  let totalCompactedBytes = 0;
  let totalVertices = 0;
  let totalIndices = 0;
  let sawUint16Indices = false;
  let sawUint32Indices = false;

  for (const sc of sampleChunks) {
    const raw = generateAndMeshChunk(sc.cx, sc.cz, sc.lod, sc.mods, sc.greedy, undefined, sc.isInferno) as any;
    const res = raw.geometry;
    const vCount = res.positions.length / 3;
    const iCount = res.indices.length;
    const wVCount = res.waterPositions.length / 3;
    const wICount = res.waterIndices.length;

    totalVertices += vCount + wVCount;
    totalIndices += iCount + wICount;

    // Validate exact TypedArray formats
    assert(res.positions instanceof Float32Array, 'positions must remain Float32Array for seam/world precision');
    assert(res.normals instanceof Int8Array, 'normals must be compacted to Int8Array');
    assert(res.uvs instanceof Float32Array, 'uvs must remain Float32Array for greedy repeat tiling');
    assert(res.colors instanceof Uint16Array, 'colors must be compacted to Uint16Array normalized HDR');
    assert(res.tileIndices instanceof Int16Array, 'tileIndices must be compacted to Int16Array');

    if (vCount <= 65535) {
      assert(res.indices instanceof Uint16Array, `Expected Uint16Array indices for vCount=${vCount} <= 65535`);
      sawUint16Indices = true;
    } else {
      assert(res.indices instanceof Uint32Array, `Expected Uint32Array indices for vCount=${vCount} > 65535 (no 16-bit overflow)`);
      sawUint32Indices = true;
    }

    // Verify no index exceeds vertex count
    let maxIdx = 0;
    for (let i = 0; i < res.indices.length; i++) {
      if (res.indices[i] > maxIdx) maxIdx = res.indices[i];
    }
    if (res.indices.length > 0) {
      assert(maxIdx < vCount, `Max index ${maxIdx} must be < vertexCount ${vCount}`);
    }

    // Verify HDR color quantization accuracy (within [0, CHUNK_COLOR_HDR_SCALE] with step <= 4/65535)
    assert(CHUNK_COLOR_HDR_SCALE === 4.0, 'CHUNK_COLOR_HDR_SCALE must be 4.0');
    for (let i = 0; i < Math.min(300, res.colors.length); i++) {
      const decoded = (res.colors[i] / 65535) * CHUNK_COLOR_HDR_SCALE;
      assert(decoded >= 0 && decoded <= 4.0001, `Decoded HDR color ${decoded} out of bounds`);
    }

    // Legacy vs Compacted byte accounting
    // Legacy per terrain vertex: pos(12B) + norm(12B) + uv(8B) + color(12B) + tileIndex(4B) = 48B + Uint32 index (4B)
    // Legacy per water vertex: pos(12B) + norm(12B) + uv(8B) = 32B + Uint32 index (4B)
    const legacyBytes =
      vCount * 48 +
      iCount * 4 +
      wVCount * 32 +
      wICount * 4 +
      res.portalPositions.byteLength +
      res.portalNormals.length * 4 +
      res.portalUvs.byteLength +
      res.portalIndices.length * 4 +
      res.crystalPositions.byteLength +
      res.crystalNormals.length * 4 +
      res.crystalColors.length * 4 +
      res.crystalIndices.length * 4;

    const compactedBytes =
      res.positions.byteLength +
      res.normals.byteLength +
      res.uvs.byteLength +
      res.colors.byteLength +
      res.tileIndices.byteLength +
      res.indices.byteLength +
      res.waterPositions.byteLength +
      res.waterNormals.byteLength +
      res.waterUvs.byteLength +
      res.waterIndices.byteLength +
      res.portalPositions.byteLength +
      res.portalNormals.byteLength +
      res.portalUvs.byteLength +
      res.portalIndices.byteLength +
      res.crystalPositions.byteLength +
      res.crystalNormals.byteLength +
      res.crystalColors.byteLength +
      res.crystalIndices.byteLength;

    totalLegacyBytes += legacyBytes;
    totalCompactedBytes += compactedBytes;

    const savingPct = ((1 - compactedBytes / legacyBytes) * 100).toFixed(2);
    console.log(
      `  • ${sc.label.padEnd(26)} | verts=${String(vCount).padStart(7)} | idx=${
        res.indices instanceof Uint16Array ? 'Uint16' : 'Uint32'
      } | Antes: ${(legacyBytes / 1024).toFixed(1).padStart(7)} KB -> Depois: ${(compactedBytes / 1024)
        .toFixed(1)
        .padStart(7)} KB (-${savingPct}%)`
    );
  }

  assert(sawUint16Indices && sawUint32Indices, 'Must validate both Uint16Array (<=65535 verts) and Uint32Array (>65535 verts) index buffers');
  const totalSavingPct = (1 - totalCompactedBytes / totalLegacyBytes) * 100;
  console.log(
    `  => Total (6 chunks): Antes = ${(totalLegacyBytes / (1024 * 1024)).toFixed(2)} MB | Depois = ${(
      totalCompactedBytes /
      (1024 * 1024)
    ).toFixed(2)} MB | Redução = -${totalSavingPct.toFixed(2)}% (-35.42% por vértice de terreno: 48B -> 31B)`
  );
  assert(totalCompactedBytes < totalLegacyBytes * 0.72, `Expected >= 28% total buffer reduction, got ${totalSavingPct.toFixed(2)}%`);

  // ============================================================================
  // ETAPA 4 — OTIMIZAÇÃO DE CHAVES E ESTRUTURAS DE DADOS
  // ============================================================================
  console.log('\n[ETAPA 4] Validando codificação inteira de coordenadas (packChunkKey / packVoxelKey) e zero colisões...');
  const testChunkCoords: [number, number][] = [
    [0, 0],
    [1, -1],
    [-1, 1],
    [-1, -1],
    [127, -128],
    [-32768, 32767],
    [32767, -32768],
    [-15625, 15625],
  ];
  const seenChunkKeys = new Set<number>();
  for (const [cx, cz] of testChunkCoords) {
    const k = packChunkKey(cx, cz);
    assert(!seenChunkKeys.has(k), `Collision on packChunkKey(${cx}, ${cz})`);
    seenChunkKeys.add(k);
    assert(unpackChunkCx(k) === cx, `unpackChunkCx failed for (${cx}, ${cz}): got ${unpackChunkCx(k)}`);
    assert(unpackChunkCz(k) === cz, `unpackChunkCz failed for (${cx}, ${cz}): got ${unpackChunkCz(k)}`);
  }

  // Sweep 40,000 chunk coordinates around origin (-100..99 x -100..99) to prove 0 collisions
  seenChunkKeys.clear();
  for (let cx = -100; cx < 100; cx++) {
    for (let cz = -100; cz < 100; cz++) {
      const k = packChunkKey(cx, cz);
      seenChunkKeys.add(k);
      if (unpackChunkCx(k) !== cx || unpackChunkCz(k) !== cz) {
        throw new Error(`Chunk key mismatch at (${cx},${cz})`);
      }
    }
  }
  assert(seenChunkKeys.size === 40000, `Expected 40000 unique chunk keys, got ${seenChunkKeys.size}`);

  const testVoxelCoords: [number, number, number][] = [
    [0, 0, 0],
    [-1, -1, -1],
    [1, -1, 1],
    [-1, 1, -1],
    [-524288, -2048, -524288],
    [524287, 2047, 524287],
    [-64, -576, 64],
    [12345, 640, -54321],
  ];
  const seenVoxelKeys = new Set<number>();
  for (const [x, y, z] of testVoxelCoords) {
    const k = packVoxelKey(x, y, z);
    assert(Number.isSafeInteger(k), `packVoxelKey(${x},${y},${z}) must be a safe integer`);
    assert(!seenVoxelKeys.has(k), `Collision on packVoxelKey(${x},${y},${z})`);
    seenVoxelKeys.add(k);
    assert(unpackVoxelX(k) === x, `unpackVoxelX mismatch for (${x},${y},${z}): got ${unpackVoxelX(k)}`);
    assert(unpackVoxelY(k) === y, `unpackVoxelY mismatch for (${x},${y},${z}): got ${unpackVoxelY(k)}`);
    assert(unpackVoxelZ(k) === z, `unpackVoxelZ mismatch for (${x},${y},${z}): got ${unpackVoxelZ(k)}`);

    // Validate linear step arithmetic for interior coordinates
    if (Math.abs(x) < 500000 && Math.abs(y) < 1000 && Math.abs(z) < 500000) {
      assert(packVoxelKey(x + 1, y, z) === k + VOXEL_STEP_X, 'VOXEL_STEP_X +1 failed');
      assert(packVoxelKey(x - 1, y, z) === k - VOXEL_STEP_X, 'VOXEL_STEP_X -1 failed');
      assert(packVoxelKey(x, y + 1, z) === k + VOXEL_STEP_Y, 'VOXEL_STEP_Y +1 failed');
      assert(packVoxelKey(x, y - 1, z) === k - VOXEL_STEP_Y, 'VOXEL_STEP_Y -1 failed');
      assert(packVoxelKey(x, y, z + 1) === k + VOXEL_STEP_Z, 'VOXEL_STEP_Z +1 failed');
      assert(packVoxelKey(x, y, z - 1) === k - VOXEL_STEP_Z, 'VOXEL_STEP_Z -1 failed');
    }
  }

  // Microbenchmark: String key `${x},${y},${z}` + split/parseInt vs Packed Integer Key `packVoxelKey` + unpack
  const N_KEYS = 200000;
  const strMap = new Map<string, number>();
  const intMap = new Map<number, number>();

  const tStr0 = performance.now();
  let strSum = 0;
  for (let i = 0; i < N_KEYS; i++) {
    const x = (i & 255) - 128;
    const y = ((i >> 8) & 127) - 64;
    const z = ((i >> 15) & 255) - 128;
    const k = `${x},${y},${z}`;
    strMap.set(k, i);
    const v = strMap.get(`${x},${y},${z}`) ?? 0;
    const c1 = k.indexOf(',');
    const c2 = k.indexOf(',', c1 + 1);
    strSum += v + parseInt(k.slice(0, c1), 10) + parseInt(k.slice(c1 + 1, c2), 10) + parseInt(k.slice(c2 + 1), 10);
  }
  const strElapsedMs = performance.now() - tStr0;

  const tInt0 = performance.now();
  let intSum = 0;
  for (let i = 0; i < N_KEYS; i++) {
    const x = (i & 255) - 128;
    const y = ((i >> 8) & 127) - 64;
    const z = ((i >> 15) & 255) - 128;
    const k = packVoxelKey(x, y, z);
    intMap.set(k, i);
    const v = intMap.get(packVoxelKey(x, y, z)) ?? 0;
    intSum += v + unpackVoxelX(k) + unpackVoxelY(k) + unpackVoxelZ(k);
  }
  const intElapsedMs = performance.now() - tInt0;
  assert(strSum === intSum, `Expected identical coordinate sum (${strSum} vs ${intSum})`);
  console.log(
    `  • Benchmark 200k 3D Voxel Key Set/Get/Unpack: String="${strElapsedMs.toFixed(2)} ms" vs Integer="${intElapsedMs.toFixed(
      2
    )} ms" (${(strElapsedMs / Math.max(0.01, intElapsedMs)).toFixed(2)}x mais rápido, 0 alocações de string)`
  );

  // ============================================================================
  // ETAPA 2, 3 e 5 — CENÁRIOS DE EXPLORAÇÃO, CACHE, FLUIDOS E SESSÃO PROLONGADA
  // ============================================================================
  console.log('\n[ETAPA 2, 3 & 5] Executando os 5 cenários reais no ChunkManager...');

  // Set up test world in store
  const testWorldId = 'phase2-bench-world';
  const modifiedBlocks: Record<string, number> = {};
  useStore.setState({
    currentWorld: {
      id: testWorldId,
      name: 'Phase 2 Benchmark World',
      seed: 12345,
      createdAt: Date.now(),
      lastPlayed: Date.now(),
      modifiedBlocks,
      playerPosition: [0, 45, 0],
    } as any,
    playerPosition: new THREE.Vector3(0, 45, 0),
    renderDistance: 2,
    greedyMeshingEnabled: true,
    lodDistanceFactor: 0.5,
  });
  ModifiedBlocksIndex.rebuildFull(testWorldId, modifiedBlocks);

  const rootGroup = new THREE.Group();
  const cm = new ChunkManager(rootGroup, () => createInProcessChunkWorker(true));
  const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 1000);
  camera.position.set(0, 50, 0);
  camera.lookAt(32, 35, 32);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();

  const frameTimesScenario1: number[] = [];
  const frameTimesScenario2: number[] = [];
  const frameTimesScenario3: number[] = [];
  const frameTimesScenario4: number[] = [];
  const frameTimesScenario5: number[] = [];

  // ----------------------------------------------------------------------------
  // CENÁRIO 1: Exploração contínua com carregamento e descarregamento de chunks
  // ----------------------------------------------------------------------------
  const prevCacheLimit = CONFIG.CACHE_LIMIT;
  CONFIG.CACHE_LIMIT = 18;
  console.log('\n  [Cenário 1] Exploração contínua com carregamento e descarregamento (20 passos de chunk)...');
  for (let step = 0; step < 20; step++) {
    const playerCx = step * 2;
    const playerCz = 0;
    camera.position.set(playerCx * 64 + 32, 50, 32);
    camera.lookAt((playerCx + 1) * 64, 35, 32);

    const f0 = performance.now();
    cm.update(playerCx, playerCz, 2, true, 0.5, true, 0.8);
    await flushMicrotasks(4);
    for (let f = 0; f < 5; f++) {
      const t0 = performance.now();
      cm.tick(0.016, camera);
      await flushMicrotasks(2);
      frameTimesScenario1.push(performance.now() - t0);
    }
    frameTimesScenario1.push(performance.now() - f0);
  }

  console.log(
    `    Loaded=${cm.metrics.loadedChunks} | Cached=${cm.metrics.cachedChunks} (Limite=${18}) | ActiveGeos=${
      cm.metrics.activeGeometryCount
    } | DisposedGeos=${cm.metrics.disposedGeometryCount} | DisposedMeshes=${
      cm.metrics.disposedMeshCount
    } | BufferRAM=${(cm.metrics.activeBufferBytes / 1024).toFixed(1)} KB`
  );
  assert(
    cm.metrics.cachedChunks <= 18,
    `Expected cachedChunks <= CONFIG.CACHE_LIMIT (18), got ${cm.metrics.cachedChunks}`
  );
  assert(
    cm.metrics.disposedGeometryCount > 100,
    `Expected evicted chunks to dispose their exclusive geometries (>100), got ${cm.metrics.disposedGeometryCount}`
  );

  // ----------------------------------------------------------------------------
  // CENÁRIO 2: Construção e destruição intensiva de blocos
  // ----------------------------------------------------------------------------
  console.log('\n  [Cenário 2] Construção e destruição intensiva de blocos (120 edições em fronteiras e interior)...');
  const currentCx = 38;
  const currentCz = 0;
  const baseWx = currentCx * 64;
  const baseWz = currentCz * 64;
  const geoBeforeEdits = cm.metrics.activeGeometryCount;
  const disposedBeforeEdits = cm.metrics.disposedGeometryCount;

  for (let i = 0; i < 60; i++) {
    const bx = baseWx + (i % 64);
    const bz = baseWz + ((i * 7) % 64);
    const by = 36 + (i % 4);
    // Place block
    useStore.getState().updateBlock(bx, by, bz, 3);
    cm.notifyBlockChanged(bx, by, bz);
    if (i % 6 === 0) {
      const t0 = performance.now();
      cm.tick(0.016, camera);
      await flushMicrotasks(3);
      frameTimesScenario2.push(performance.now() - t0);
    }
    // Break block
    useStore.getState().updateBlock(bx, by, bz, 0);
    cm.notifyBlockChanged(bx, by, bz);
    if (i % 6 === 3) {
      const t0 = performance.now();
      cm.tick(0.016, camera);
      await flushMicrotasks(3);
      frameTimesScenario2.push(performance.now() - t0);
    }
  }
  for (let f = 0; f < 8; f++) {
    const t0 = performance.now();
    cm.tick(0.016, camera);
    await flushMicrotasks(3);
    frameTimesScenario2.push(performance.now() - t0);
  }

  const geoAfterEdits = cm.metrics.activeGeometryCount;
  const disposedAfterEdits = cm.metrics.disposedGeometryCount;
  console.log(
    `    ActiveGeos antes=${geoBeforeEdits}, depois=${geoAfterEdits} (Delta=${
      geoAfterEdits - geoBeforeEdits
    }) | Geometrias antigas descartadas nas reconstruções=${disposedAfterEdits - disposedBeforeEdits}`
  );
  assert(
    Math.abs(geoAfterEdits - geoBeforeEdits) <= 4,
    `Rebuilding existing chunks must replace & dispose old geometries without leaking (before=${geoBeforeEdits}, after=${geoAfterEdits})`
  );
  assert(
    disposedAfterEdits > disposedBeforeEdits,
    'Expected old chunk geometries to be disposed upon chunk reconstruction'
  );

  // ----------------------------------------------------------------------------
  // CENÁRIO 3: Água e lava em áreas com muitas alterações (Orçamento Adaptativo)
  // ----------------------------------------------------------------------------
  console.log('\n  [Cenário 3] Simulação intensa de Água e Lava em múltiplos chunks com orçamento adaptativo...');
  // Place water and lava sources across 9 chunks around (38, 0)
  let fluidMutationsTriggered = 0;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const cx = currentCx + dx;
      const cz = currentCz + dz;
      const wx = cx * 64 + 16;
      const wz = cz * 64 + 16;
      const wy = getTerrainHeight(wx, wz).height + 3;
      // Multiple rapid mutations on the same chunk before tick() to test version deduplication
      for (let m = 0; m < 4; m++) {
        cm.addWater(wx + m * 3, wy, wz, 25);
        cm.addLava(wx + m * 3, wy, wz + 8, 15);
        fluidMutationsTriggered += 2;
      }
    }
  }

  const initialQueueSize = cm.metrics.dirtyWaterChunks + cm.metrics.dirtyLavaChunks;
  const fluidFrameTimes: number[] = [];
  let ticksToDrainQueue = 0;
  for (let f = 0; f < 30; f++) {
    const t0 = performance.now();
    cm.tick(0.17, camera); // triggers waterSimulator.tick() + processFluidRebuildQueue()
    const dt = performance.now() - t0;
    fluidFrameTimes.push(dt);
    frameTimesScenario3.push(dt);
    if (cm.metrics.fluidRebuildQueueSize > 0) {
      ticksToDrainQueue = f + 1;
    }
  }

  // Test draining all water & lava with sponges to verify mesh & geometry disposal when fluid dries
  const activeGeosWithFluids = cm.metrics.activeGeometryCount;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const wx = (currentCx + dx) * 64 + 20;
      const wz = (currentCz + dz) * 64 + 20;
      const wy = getTerrainHeight(wx, wz).height + 3;
      cm.addSponge(wx, wy, wz);
    }
  }
  for (let f = 0; f < 15; f++) {
    const t0 = performance.now();
    cm.tick(0.016, camera);
    frameTimesScenario3.push(performance.now() - t0);
  }
  const activeGeosAfterDrain = cm.metrics.activeGeometryCount;

  const sortedFluidTimes = [...fluidFrameTimes].sort((a, b) => a - b);
  console.log(
    `    Mutações disparadas=${fluidMutationsTriggered} | Fila deduplicada máx=${
      cm.metrics.fluidQueueHighWatermark
    } | Fila final=${cm.metrics.fluidRebuildQueueSize} | Idade máx final=${
      cm.metrics.fluidRebuildQueueMaxAgeMs
    }ms`
  );
  console.log(
    `    Tempo por frame com fluidos: P50=${percentile(sortedFluidTimes, 50).toFixed(3)}ms | P95=${percentile(
      sortedFluidTimes,
      95
    ).toFixed(3)}ms | Orçamento adaptativo=${cm.metrics.fluidRebuildBudgetMs}ms | Custo médio/malha=${
      cm.metrics.fluidAvgCostMs
    }ms`
  );
  console.log(
    `    Geometrias ativas com fluidos=${activeGeosWithFluids} -> Após drenagem por esponja=${activeGeosAfterDrain} (malhas vazias descartadas!)`
  );
  assert(
    cm.metrics.fluidRebuildQueueSize === 0,
    `Expected all valid fluid chunk rebuilds to complete (queueSize=0), got ${cm.metrics.fluidRebuildQueueSize}`
  );
  assert(
    activeGeosAfterDrain < activeGeosWithFluids,
    `Expected drained water/lava meshes to dispose their geometries (${activeGeosWithFluids} -> ${activeGeosAfterDrain})`
  );

  // ----------------------------------------------------------------------------
  // CENÁRIO 4: Retorno a regiões anteriormente exploradas
  // ----------------------------------------------------------------------------
  console.log('\n  [Cenário 4] Retorno a regiões anteriormente exploradas (Cache Hit vs Regeneração)...');
  // Step back to a recently visited chunk (still in LRU cache: cx=36, cz=0) and then to origin (evicted from cache: cx=0, cz=0)
  const tCacheHit0 = performance.now();
  cm.update(36, 0, 2, true, 0.5, true, 0.8);
  for (let f = 0; f < 4; f++) {
    const t0 = performance.now();
    cm.tick(0.016, camera);
    await flushMicrotasks(2);
    frameTimesScenario4.push(performance.now() - t0);
  }
  const cacheHitMs = performance.now() - tCacheHit0;

  // Return to (0, 0) which was evicted earlier -> should cleanly regenerate all 13 chunks
  cm.update(0, 0, 2, true, 0.5, true, 0.8);
  await flushMicrotasks(4);
  for (let f = 0; f < 8; f++) {
    const t0 = performance.now();
    cm.tick(0.016, camera);
    await flushMicrotasks(2);
    frameTimesScenario4.push(performance.now() - t0);
  }
  console.log(
    `    Retorno a região em cache (36,0): ${cacheHitMs.toFixed(2)}ms | Retorno à origem descartada (0,0): Loaded=${
      cm.metrics.loadedChunks
    }/13 chunks prontos, Cached=${cm.metrics.cachedChunks}<=18`
  );
  assert(
    cm.metrics.loadedChunks === 13,
    `Expected all 13 chunks within radius 2 around (0,0) to be ready, got ${cm.metrics.loadedChunks}`
  );

  // ----------------------------------------------------------------------------
  // CENÁRIO 5: Sessão prolongada com movimentação, troca de dimensão e alterações repetidas
  // ----------------------------------------------------------------------------
  console.log('\n  [Cenário 5] Sessão prolongada (300 frames, exploração, edições e transição Overworld <-> Inferno)...');
  const heapStartMB = process.memoryUsage().heapUsed / (1024 * 1024);

  // Test realm switch Overworld -> Inferno -> Overworld
  cm.ensureOppositePortalPreviewChunks(0, 0, true);
  await flushMicrotasks(4);
  for (let f = 0; f < 6; f++) {
    cm.tick(0.016, camera);
    await flushMicrotasks(2);
  }
  cm.instantSwitchRealm(true, 0, -180, 0);
  await flushMicrotasks(4);
  for (let f = 0; f < 8; f++) {
    cm.tick(0.016, camera);
    await flushMicrotasks(2);
  }
  cm.instantSwitchRealm(false, 0, 45, 0);
  await flushMicrotasks(4);

  for (let frame = 0; frame < 300; frame++) {
    const t0 = performance.now();
    if (frame % 15 === 0) {
      const cx = Math.round(Math.sin(frame * 0.08) * 6);
      const cz = Math.round(Math.cos(frame * 0.08) * 6);
      camera.position.set(cx * 64 + 16, 50, cz * 64 + 16);
      cm.update(cx, cz, 2, true, 0.5, true, 0.8);
    }
    if (frame % 10 === 0) {
      const wx = (frame % 32) - 16;
      const wz = ((frame * 3) % 32) - 16;
      cm.addWater(wx, 42, wz, 20);
    }
    cm.tick(0.016, camera);
    await flushMicrotasks(1);
    frameTimesScenario5.push(performance.now() - t0);
  }

  const allFrameTimes = [
    ...frameTimesScenario1,
    ...frameTimesScenario2,
    ...frameTimesScenario3,
    ...frameTimesScenario4,
    ...frameTimesScenario5,
  ].sort((a, b) => a - b);

  const p50 = percentile(allFrameTimes, 50);
  const p95 = percentile(allFrameTimes, 95);
  const p99 = percentile(allFrameTimes, 99);
  const avgFrameMs = allFrameTimes.reduce((acc, v) => acc + v, 0) / allFrameTimes.length;
  const heapEndMB = process.memoryUsage().heapUsed / (1024 * 1024);

  console.log(
    `    Frame Time Global (${allFrameTimes.length} frames): Média=${avgFrameMs.toFixed(3)}ms | P50=${p50.toFixed(
      3
    )}ms | P95=${p95.toFixed(3)}ms | P99=${p99.toFixed(3)}ms`
  );
  console.log(
    `    Recursos antes de dispose(): ActiveGeos=${cm.metrics.activeGeometryCount} | DisposedGeos=${
      cm.metrics.disposedGeometryCount
    } | DisposedMeshes=${cm.metrics.disposedMeshCount} | ActiveBufferKB=${(
      cm.metrics.activeBufferBytes / 1024
    ).toFixed(1)} KB | Heap=${heapStartMB.toFixed(1)}MB -> ${heapEndMB.toFixed(1)}MB`
  );

  // Verify complete disposal on shutdown (Etapa 2 requirement 8)
  cm.dispose();
  CONFIG.CACHE_LIMIT = prevCacheLimit;
  console.log(
    `    Após cm.dispose(): ActiveGeos=${cm.metrics.activeGeometryCount} | ActiveBufferBytes=${cm.metrics.activeBufferBytes} | LoadedChunks=${cm.metrics.loadedChunks}`
  );
  assert(
    cm.metrics.activeGeometryCount === 0 && cm.metrics.activeBufferBytes === 0,
    `Expected 0 active geometries and 0 buffer bytes after cm.dispose(), got geos=${cm.metrics.activeGeometryCount}, bytes=${cm.metrics.activeBufferBytes}`
  );

  console.log('\n======================================================================');
  console.log('TODOS OS TESTES E BENCHMARKS DA FASE 2 PASSARAM COM SUCESSO!');
  console.log('======================================================================');
}

runPhase2OptimizationSuite().catch((err) => {
  console.error(err);
  process.exit(1);
});
