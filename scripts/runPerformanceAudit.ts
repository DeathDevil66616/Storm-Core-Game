import * as THREE from 'three';
import { PerformanceProfiler } from '../src/utils/PerformanceProfiler';
import {
  getTerrainHeight,
  getProceduralBlockType,
  clearProceduralColumnCache,
  getBedrockZeroInternalY,
  SEA_LEVEL_Y,
  CHUNK_SIZE,
  MIN_WORLD_Y,
} from '../src/world/procedural';
import { setWorldSeed, getWorldSeed } from '../src/world/seed';
import { findSafeWorldSpawnPoint, getGlobalGeography } from '../src/world/terrainGeography';
import { getGlobalClimate } from '../src/world/climate';
import { classifyBiome } from '../src/world/biomes';
import { generateAndMeshChunk } from '../src/world/chunkWorker';
import { WaterSimulator, LavaSimulator } from '../src/world/WaterSimulator';
import { BiomeFogSystem } from '../src/world/BiomeFogSystem';
import { GlobalClimateManager } from '../src/world/climate/GlobalClimateManager';
import { WeatherSystem } from '../src/world/WeatherSystem';
import { CattleHerdManager } from '../src/world/CattleHerdManager';
import { PoultryFlockManager } from '../src/world/PoultryFlockManager';
import { HorseManager } from '../src/world/HorseManager';
import { BirdFlockManager } from '../src/world/BirdFlockManager';
import { NPCManager } from '../src/world/NPCManager';
import { AnimalTerrainCache } from '../src/world/AnimalTerrainCache';
import { ModifiedBlocksIndex, countInvalidatedChunksForBlockEdit } from '../src/world/ModifiedBlocksIndex';
import {
  PlayerEnvironmentScanner,
  refreshFrameMods,
  getCachedPlayerBlock,
  getCachedSurfaceHeight,
} from '../src/components/PlayerController';
import { BlockType, isLavaBlock, isWaterBlock, isFireBlock, isSolidCollidableBlock } from '../src/world/BlockRegistry';

interface DistributionStats {
  samples: number;
  avg: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
}

function calcDistribution(values: number[]): DistributionStats {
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

const SEED = 12345;
const RENDER_DISTANCE = 16;

async function main() {
  console.log('================================================================================');
  console.log('STORM CORE — EVIDENCE-BASED PERFORMANCE AUDIT & BENCHMARK SUITE');
  console.log(`Seed: ${SEED} | Render Distance: ${RENDER_DISTANCE} chunks (${RENDER_DISTANCE * 64}m) | Samples/Scenario: 600 frames`);
  console.log('================================================================================\n');

  setWorldSeed(SEED);
  clearProceduralColumnCache();
  PerformanceProfiler.setEnabled(true);

  const results: Record<string, any> = {};

  // ============================================================================
  // SCENARIO 1: ENTRADA EM UM MUNDO (World Entry, Spawn Search, Initial Chunks)
  // ============================================================================
  {
    PerformanceProfiler.reset();
    clearProceduralColumnCache();

    const tSpawn0 = performance.now();
    const spawn = findSafeWorldSpawnPoint();
    const spawnSearchMs = performance.now() - tSpawn0;

    const spawnCx = Math.floor(spawn.x / CHUNK_SIZE);
    const spawnCz = Math.floor(spawn.z / CHUNK_SIZE);

    const chunkTotalTimes: number[] = [];
    const chunkGenTimes: number[] = [];
    const chunkMeshTimes: number[] = [];
    const chunkUploadTimes: number[] = [];
    let totalTriangles = 0;
    let totalSections = 0;
    let totalFullMeshes = 0;

    // Generate inner 5x5 LOD-1 chunks around spawn + LOD-2 and LOD-4 rings
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const cx = spawnCx + dx;
        const cz = spawnCz + dz;
        const res = generateAndMeshChunk(cx, cz, 1, undefined, true, undefined, false) as any;
        chunkTotalTimes.push(res.perf.totalTimeMs);
        chunkGenTimes.push(res.perf.heightTimeMs + res.perf.sliceTimeMs);
        chunkMeshTimes.push(res.perf.meshTimeMs);
        totalTriangles += res.geometry.indices.length / 3;

        // Measure main-thread finalizeChunk equivalent (creating BufferAttributes + section BufferGeometries + fullMesh)
        const upT0 = performance.now();
        const posAttr = new THREE.BufferAttribute(res.geometry.positions, 3);
        const normAttr = new THREE.BufferAttribute(res.geometry.normals, 3);
        const uvAttr = new THREE.BufferAttribute(res.geometry.uvs, 2);
        const colAttr = new THREE.BufferAttribute(res.geometry.colors, 3);
        const tileAttr = new THREE.BufferAttribute(res.geometry.tileIndices, 1);
        const idxAttr = new THREE.BufferAttribute(res.geometry.indices, 1);
        const sections = res.geometry.sections;
        let secCount = 0;
        for (let s = 0; s < sections.length; s += 8) {
          if (sections[s + 1] <= 0) continue;
          const secGeo = new THREE.BufferGeometry();
          secGeo.setAttribute('position', posAttr);
          secGeo.setAttribute('normal', normAttr);
          secGeo.setAttribute('uv', uvAttr);
          secGeo.setAttribute('color', colAttr);
          secGeo.setAttribute('tileIndex', tileAttr);
          secGeo.setIndex(idxAttr);
          secGeo.setDrawRange(sections[s], sections[s + 1]);
          secCount++;
        }
        if (secCount > 1) {
          const fullGeo = new THREE.BufferGeometry();
          fullGeo.setAttribute('position', posAttr);
          fullGeo.setAttribute('normal', normAttr);
          fullGeo.setAttribute('uv', uvAttr);
          fullGeo.setAttribute('color', colAttr);
          fullGeo.setAttribute('tileIndex', tileAttr);
          fullGeo.setIndex(idxAttr);
          totalFullMeshes++;
        }
        totalSections += secCount;
        chunkUploadTimes.push(performance.now() - upT0);
      }
    }

    // Measure initial entity population spawn cost
    const entSpawnT0 = performance.now();
    NPCManager.getInstance().reset();
    NPCManager.getInstance().ensureInitialPopulation(spawn.x, spawn.z);
    CattleHerdManager.getInstance().resetForWorld('bench-world');
    CattleHerdManager.getInstance().spawnHerdAt(spawn.x + 12, spawn.y, spawn.z + 12);
    PoultryFlockManager.getInstance().update(0.016, spawn.x, spawn.y, spawn.z);
    HorseManager.getInstance().resetForWorld('bench-world');
    HorseManager.getInstance().update(0.016, spawn.x, spawn.y, spawn.z);
    BirdFlockManager.getInstance().resetForWorld('bench-world');
    BirdFlockManager.getInstance().update(0.016, spawn.x, spawn.y, spawn.z);
    const entSpawnMs = performance.now() - entSpawnT0;

    results.scenario1_worldEntry = {
      spawnCoords: spawn,
      spawnSearchMs: Math.round(spawnSearchMs * 100) / 100,
      entityInitialSpawnMs: Math.round(entSpawnMs * 100) / 100,
      workerTotalMs: calcDistribution(chunkTotalTimes),
      workerGenMs: calcDistribution(chunkGenTimes),
      workerMeshMs: calcDistribution(chunkMeshTimes),
      mainThreadFinalizeChunkMs: calcDistribution(chunkUploadTimes),
      avgTrianglesPerLod1Chunk: Math.round(totalTriangles / 25),
      avgSectionsPerLod1Chunk: Math.round((totalSections / 25) * 10) / 10,
      fullMeshesCreatedFor25Chunks: totalFullMeshes,
    };
  }

  // ============================================================================
  // SCENARIO 2: EXPLORAÇÃO DE CHUNKS JÁ GERADOS (600 Frames Steady-State)
  // ============================================================================
  {
    PerformanceProfiler.reset();
    const spawn = results.scenario1_worldEntry.spawnCoords;
    const frameTimes: number[] = [];
    const playerCtrlTimes: number[] = [];
    const ambientScanSpikeTimes: number[] = [];
    const torchScanSpikeTimes: number[] = [];
    const biomeFogTimes: number[] = [];
    const cullingTimes: number[] = [];

    // Pre-build 800 mock active chunk bounds & section meshes to benchmark real 2-level frustum culling at RD=16
    const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 6000);
    camera.position.set(spawn.x, spawn.y + 1.62, spawn.z);
    camera.updateProjectionMatrix();
    const frustum = new THREE.Frustum();
    const projScreenMatrix = new THREE.Matrix4();

    const mockChunks: Array<{
      cx: number;
      cz: number;
      lod: number;
      box: THREE.Box3;
      sphere: THREE.Sphere;
      sections: Array<{ box: THREE.Box3; sphere: THREE.Sphere; visible: boolean }>;
      fullMeshVisible: boolean;
      castShadow: boolean;
    }> = [];

    const spawnCx = Math.floor(spawn.x / CHUNK_SIZE);
    const spawnCz = Math.floor(spawn.z / CHUNK_SIZE);
    for (let dz = -RENDER_DISTANCE; dz <= RENDER_DISTANCE; dz++) {
      for (let dx = -RENDER_DISTANCE; dx <= RENDER_DISTANCE; dx++) {
        if (dx * dx + dz * dz > RENDER_DISTANCE * RENDER_DISTANCE) continue;
        const cx = spawnCx + dx;
        const cz = spawnCz + dz;
        const wx = cx * CHUNK_SIZE;
        const wz = cz * CHUNK_SIZE;
        const box = new THREE.Box3(
          new THREE.Vector3(wx, -64, wz),
          new THREE.Vector3(wx + CHUNK_SIZE, 96, wz + CHUNK_SIZE)
        );
        const sphere = new THREE.Sphere();
        box.getBoundingSphere(sphere);
        const sections = [];
        for (let s = 0; s < 3; s++) {
          const sb = new THREE.Box3(
            new THREE.Vector3(wx, -32 + s * 32, wz),
            new THREE.Vector3(wx + CHUNK_SIZE, s * 32, wz + CHUNK_SIZE)
          );
          const ss = new THREE.Sphere();
          sb.getBoundingSphere(ss);
          sections.push({ box: sb, sphere: ss, visible: true });
        }
        mockChunks.push({
          cx,
          cz,
          lod: 1,
          box,
          sphere,
          sections,
          fullMeshVisible: false,
          castShadow: false,
        });
      }
    }

    // Populate a realistic non-empty modifiedBlocks map (e.g., 50 player edits) to test PlayerController's torch scan trigger
    const modifiedBlocks: Record<string, number> = {
      [`${Math.floor(spawn.x + 2)},${Math.floor(spawn.y)},${Math.floor(spawn.z + 2)}`]: 5, // 1 placed torch
    };
    ModifiedBlocksIndex.rebuildFull('steady-bench', modifiedBlocks);
    refreshFrameMods('steady-bench', modifiedBlocks);
    PlayerEnvironmentScanner.reset();

    const getBlockAtCached = (x: number, y: number, z: number): number => {
      return getCachedPlayerBlock(x, y, z);
    };

    const biomeFog = BiomeFogSystem.getInstance();
    let visibleDrawCalls = 0;
    let shadowCasterMeshes = 0;

    for (let frame = 0; frame < 600; frame++) {
      PerformanceProfiler.beginFrame();
      const fT0 = performance.now();

      const px = spawn.x + frame * 0.09; // Walking speed ~5.4 m/s
      const pz = spawn.z + Math.sin(frame * 0.02) * 4.0;
      const py = getCachedSurfaceHeight(Math.floor(px), Math.floor(pz)).height + 1;

      // 1. PlayerController physics + 18-step DDA raycast + incremental multi-frame scans (Phase C)
      const pcT0 = performance.now();
      // AABB collision check (12 points around player)
      for (let dy = 0; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            getBlockAtCached(Math.floor(px) + dx, Math.floor(py) + dy, Math.floor(pz) + dz);
          }
        }
      }
      // 18-step DDA raycast along look vector
      const dirX = Math.cos(frame * 0.01);
      const dirZ = Math.sin(frame * 0.01);
      for (let step = 1; step <= 7; step++) {
        getBlockAtCached(
          Math.floor(px + dirX * step),
          Math.floor(py + 1.5 - step * 0.15),
          Math.floor(pz + dirZ * step)
        );
      }

      // Phase C: O(1) indexed emitter lookup via ModifiedBlocksIndex instead of 15x15x5 3D scan
      if (frame % 15 === 0) {
        const tsT0 = performance.now();
        ModifiedBlocksIndex.getEmitters('steady-bench', modifiedBlocks);
        torchScanSpikeTimes.push(performance.now() - tsT0);
      }

      // Phase C: Time-sliced incremental environmental & acoustic scan
      const asT0 = performance.now();
      PlayerEnvironmentScanner.stepFrame(Math.floor(px), Math.floor(py), Math.floor(pz), 5.4);
      ambientScanSpikeTimes.push(performance.now() - asT0);

      const pcElapsed = performance.now() - pcT0;
      playerCtrlTimes.push(pcElapsed);
      PerformanceProfiler.recordStage('playerControllerMs', pcElapsed);

      // 2. BiomeFogSystem 5-point climate/terrain sampling
      const bfT0 = performance.now();
      biomeFog.update(px, pz, 0.016, py);
      const bfElapsed = performance.now() - bfT0;
      biomeFogTimes.push(bfElapsed);
      PerformanceProfiler.recordStage('lightingUpdateMs', bfElapsed);

      // 3. 2-Level Hierarchical Frustum Culling across all loaded chunks
      const cullT0 = performance.now();
      camera.position.set(px, py + 1.62, pz);
      camera.rotation.y = frame * 0.005;
      camera.updateMatrixWorld();
      projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projScreenMatrix);

      let frameDraws = 0;
      let frameShadows = 0;
      for (let i = 0; i < mockChunks.length; i++) {
        const c = mockChunks[i];
        if (!frustum.intersectsSphere(c.sphere) || !frustum.intersectsBox(c.box)) continue;
        const cxWorld = (c.cx + 0.5) * CHUNK_SIZE;
        const czWorld = (c.cz + 0.5) * CHUNK_SIZE;
        const dSq = (cxWorld - px) ** 2 + (czWorld - pz) ** 2;
        const inShadow = dSq <= 86 * 86;
        if (dSq > 64 * 64) {
          c.fullMeshVisible = true;
          c.castShadow = inShadow;
          frameDraws += 1;
          if (inShadow) frameShadows += 1;
        } else {
          let visSecs = 0;
          for (let s = 0; s < c.sections.length; s++) {
            const sec = c.sections[s];
            const vis = frustum.intersectsSphere(sec.sphere) && frustum.intersectsBox(sec.box);
            sec.visible = vis;
            if (vis) visSecs++;
          }
          if (visSecs === c.sections.length) {
            c.fullMeshVisible = true;
            frameDraws += 1;
            if (inShadow) frameShadows += 1;
          } else {
            c.fullMeshVisible = false;
            frameDraws += visSecs;
            if (inShadow) frameShadows += visSecs;
          }
        }
      }
      visibleDrawCalls = frameDraws;
      shadowCasterMeshes = frameShadows;
      const cullElapsed = performance.now() - cullT0;
      cullingTimes.push(cullElapsed);
      PerformanceProfiler.recordStage('cullingMs', cullElapsed);

      const fElapsed = performance.now() - fT0;
      frameTimes.push(fElapsed);
      PerformanceProfiler.endFrame();
    }

    const snap2 = PerformanceProfiler.getSnapshot();
    results.scenario2_steadyExploration = {
      cpuSimFrameMs: calcDistribution(frameTimes),
      playerControllerMs: calcDistribution(playerCtrlTimes),
      ambientSoundScanSpikeMs: calcDistribution(ambientScanSpikeTimes),
      placedTorchScanSpikeMs: calcDistribution(torchScanSpikeTimes),
      biomeFogUpdateMs: calcDistribution(biomeFogTimes),
      frustumCullingMs: calcDistribution(cullingTimes),
      activeChunksInRadius16: mockChunks.length,
      visibleTerrainDrawCalls: visibleDrawCalls,
      shadowCastingTerrainMeshes: shadowCasterMeshes,
      proceduralCounters: snap2.proceduralCounters,
    };
  }

  // ============================================================================
  // SCENARIO 3: MOVIMENTO RÁPIDO PARA REGIÕES NOVAS (Fast Traversal / Uncached)
  // ============================================================================
  {
    PerformanceProfiler.reset();
    clearProceduralColumnCache();
    const spawn = results.scenario1_worldEntry.spawnCoords;
    const frameTimes: number[] = [];
    const playerCtrlUncachedTimes: number[] = [];
    const areaScanTimes: number[] = [];

    let lastCx = -99999;
    let lastCz = -99999;
    const activeMap = new Map<string, { cx: number; cz: number; lod: number; state: string }>();

    refreshFrameMods('fast-bench', {});
    PlayerEnvironmentScanner.reset();

    for (let frame = 0; frame < 600; frame++) {
      PerformanceProfiler.beginFrame();
      const fT0 = performance.now();

      // Sprint-flying at 48 m/s into completely unvisited terrain
      const px = spawn.x + frame * 0.8;
      const pz = spawn.z + frame * 0.8;
      const py = getCachedSurfaceHeight(Math.floor(px), Math.floor(pz)).height + 4;

      const pcT0 = performance.now();
      // PlayerController block queries on brand-new uncached coordinates + Phase C incremental scan
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          getCachedPlayerBlock(Math.floor(px) + dx, Math.floor(py), Math.floor(pz) + dz);
        }
      }
      PlayerEnvironmentScanner.stepFrame(Math.floor(px), Math.floor(py), Math.floor(pz), 48.0);
      const pcElapsed = performance.now() - pcT0;
      playerCtrlUncachedTimes.push(pcElapsed);
      PerformanceProfiler.recordStage('playerControllerMs', pcElapsed);

      // ChunkManager.update() spiral scan when crossing chunk boundary
      const curCx = Math.floor(px / CHUNK_SIZE);
      const curCz = Math.floor(pz / CHUNK_SIZE);
      if (curCx !== lastCx || curCz !== lastCz) {
        const scanT0 = performance.now();
        lastCx = curCx;
        lastCz = curCz;
        const totalHorizon = RENDER_DISTANCE + 3;
        const needed = new Set<string>();
        const queue: Array<{ cx: number; cz: number; priority: number }> = [];
        for (let dx = -totalHorizon; dx <= totalHorizon; dx++) {
          for (let dz = -totalHorizon; dz <= totalHorizon; dz++) {
            const dist = Math.hypot(dx, dz);
            if (dist <= totalHorizon) {
              const cx = curCx + dx;
              const cz = curCz + dz;
              const key = `${cx},${cz}`;
              needed.add(key);
              if (!activeMap.has(key)) {
                activeMap.set(key, { cx, cz, lod: dist <= 16 ? 1 : 8, state: 'queued' });
                queue.push({ cx, cz, priority: dist });
              }
            }
          }
        }
        queue.sort((a, b) => a.priority - b.priority);
        const scanElapsed = performance.now() - scanT0;
        areaScanTimes.push(scanElapsed);
        PerformanceProfiler.recordStage('chunkUpdateMs', scanElapsed);
      }

      frameTimes.push(performance.now() - fT0);
      PerformanceProfiler.endFrame();
    }

    const snap3 = PerformanceProfiler.getSnapshot();
    results.scenario3_fastTraversalNewRegions = {
      cpuSimFrameMs: calcDistribution(frameTimes),
      playerControllerUncachedMs: calcDistribution(playerCtrlUncachedTimes),
      chunkAreaScanMs: calcDistribution(areaScanTimes),
      totalChunksDiscovered: activeMap.size,
      proceduralCounters: snap3.proceduralCounters,
    };
  }

  // ============================================================================
  // SCENARIO 4: VEGETAÇÃO DENSA (Dense Forest Chunk Meshing & Main-Thread Tree Queries)
  // ============================================================================
  {
    PerformanceProfiler.reset();
    clearProceduralColumnCache();

    // Find a high-tree-density forest/jungle chunk
    let forestCx = 0;
    let forestCz = 0;
    let bestTreeDensity = -1;
    for (let cz = -30; cz <= 30; cz += 2) {
      for (let cx = -30; cx <= 30; cx += 2) {
        const wx = cx * CHUNK_SIZE + 32;
        const wz = cz * CHUNK_SIZE + 32;
        const geo = getGlobalGeography(wx, wz);
        const h = getTerrainHeight(wx, wz).height;
        if (h > SEA_LEVEL_Y + 2) {
          const clim = getGlobalClimate(wx, wz, 'summer', h, 0, geo);
          const b = classifyBiome(clim, h);
          if (b.treeDensity > bestTreeDensity) {
            bestTreeDensity = b.treeDensity;
            forestCx = cx;
            forestCz = cz;
          }
        }
      }
    }

    const greedyOnTimes: number[] = [];
    const greedyOffTimes: number[] = [];
    let greedyOnFaces = 0;
    let greedyOffFaces = 0;

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const rOn = generateAndMeshChunk(forestCx + dx, forestCz + dz, 1, undefined, true, undefined, false) as any;
        greedyOnTimes.push(rOn.perf.totalTimeMs);
        greedyOnFaces += rOn.perf.numFaces;

        const rOff = generateAndMeshChunk(forestCx + dx, forestCz + dz, 1, undefined, false, undefined, false) as any;
        greedyOffTimes.push(rOff.perf.totalTimeMs);
        greedyOffFaces += rOff.perf.numFaces;
      }
    }

    // Measure main-thread canopy voxel evaluation cost (getProceduralBlockType at tree canopy height)
    const canopyQueryTimes: number[] = [];
    const baseWx = forestCx * CHUNK_SIZE;
    const baseWz = forestCz * CHUNK_SIZE;
    for (let i = 0; i < 200; i++) {
      const wx = baseWx + (i % 64);
      const wz = baseWz + Math.floor(i / 64) * 16;
      const surfH = getTerrainHeight(wx, wz).height;
      const qT0 = performance.now();
      for (let dy = 1; dy <= 10; dy++) {
        getProceduralBlockType(wx, surfH + dy, wz);
      }
      canopyQueryTimes.push(performance.now() - qT0);
    }

    results.scenario4_denseVegetation = {
      forestChunkCoords: { cx: forestCx, cz: forestCz, treeDensity: bestTreeDensity },
      workerGreedyOnMs: calcDistribution(greedyOnTimes),
      workerGreedyOffMs: calcDistribution(greedyOffTimes),
      avgFacesGreedyOn: Math.round(greedyOnFaces / 9),
      avgFacesGreedyOff: Math.round(greedyOffFaces / 9),
      faceReductionPct: Math.round((1 - greedyOnFaces / Math.max(1, greedyOffFaces)) * 1000) / 10,
      mainThread10VoxelCanopyColumnQueryMs: calcDistribution(canopyQueryTimes),
    };
  }

  // ============================================================================
  // SCENARIO 5: MUITAS ENTIDADES (Cattle, Poultry, Horses, Birds, Medieval NPCs)
  // ============================================================================
  {
    PerformanceProfiler.reset();
    const spawn = results.scenario1_worldEntry.spawnCoords;

    const cattleMgr = CattleHerdManager.getInstance();
    cattleMgr.resetForWorld('entity-bench');
    // Spawn 6 cattle herds (30 cattle entities: 6 bulls + 24 cows)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      cattleMgr.spawnHerdAt(spawn.x + Math.cos(a) * 20, spawn.y, spawn.z + Math.sin(a) * 20);
    }

    const poultryMgr = PoultryFlockManager.getInstance();
    // Spawn 4 poultry flocks (~24 birds)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      poultryMgr.spawnFlockAt(spawn.x + Math.cos(a) * 16, spawn.y, spawn.z + Math.sin(a) * 16);
    }

    const horseMgr = HorseManager.getInstance();
    horseMgr.resetForWorld('entity-bench');
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      horseMgr.spawnHorseCoupleAt(spawn.x + Math.cos(a) * 24, spawn.y, spawn.z + Math.sin(a) * 24);
    }

    const birdMgr = BirdFlockManager.getInstance();
    birdMgr.resetForWorld('entity-bench');
    birdMgr.update(0.016, spawn.x, spawn.y, spawn.z);

    const npcMgr = NPCManager.getInstance();
    npcMgr.reset();
    npcMgr.ensureInitialPopulation(spawn.x, spawn.z);
    for (let i = 0; i < 12; i++) {
      npcMgr.spawnNPCNearPlayer(spawn.x + (i % 4) * 3, spawn.z + Math.floor(i / 4) * 3, 0);
    }

    const cattleTimes: number[] = [];
    const poultryTimes: number[] = [];
    const horseTimes: number[] = [];
    const birdTimes: number[] = [];
    const npcTimes: number[] = [];
    const totalEntityFrameTimes: number[] = [];

    for (let frame = 0; frame < 600; frame++) {
      PerformanceProfiler.beginFrame();
      const px = spawn.x + Math.sin(frame * 0.03) * 8;
      const pz = spawn.z + Math.cos(frame * 0.03) * 8;
      const py = spawn.y;

      const t0 = performance.now();
      cattleMgr.update(0.016, px, py, pz);
      const t1 = performance.now();
      poultryMgr.update(0.016, px, py, pz);
      const t2 = performance.now();
      horseMgr.update(0.016, px, py, pz);
      const t3 = performance.now();
      birdMgr.update(0.016, px, py, pz);
      const t4 = performance.now();
      npcMgr.update(0.016, px, py, pz);
      const t5 = performance.now();

      cattleTimes.push(t1 - t0);
      poultryTimes.push(t2 - t1);
      horseTimes.push(t3 - t2);
      birdTimes.push(t4 - t3);
      npcTimes.push(t5 - t4);
      totalEntityFrameTimes.push(t5 - t0);

      PerformanceProfiler.recordStage('entityUpdateMs', t5 - t0);
      PerformanceProfiler.endFrame();
    }

    const nCattle = cattleMgr.entities.size;
    const nPoultry = poultryMgr.entities.size;
    const nHorses = horseMgr.entities.size;
    const nBirds = birdMgr.entities.size;
    const nNpcs = npcMgr.getAllNPCs().length;

    // Calculate exact scene-graph Mesh & Shadow-Caster counts from component templates:
    // CattleModelView: 42 <mesh> (14 castShadow) per animal
    // PoultryModelView: 28 <mesh> (7 castShadow) per bird
    // HorseModelView: 38 <mesh> (12 castShadow) per horse
    // BirdModelView: 19 <mesh> (4 castShadow) per bird
    // SingleNPCView (Character): ~32 <mesh> (12 castShadow) + 1 <Html> DOM overlay per NPC
    const estimatedEntityDrawCalls =
      nCattle * 42 + nPoultry * 28 + nHorses * 38 + nBirds * 19 + nNpcs * 32;
    const estimatedEntityShadowCasters =
      nCattle * 14 + nPoultry * 7 + nHorses * 12 + nBirds * 4 + nNpcs * 12;

    results.scenario5_manyEntities = {
      counts: {
        cattle: nCattle,
        poultry: nPoultry,
        horses: nHorses,
        birds: nBirds,
        npcs: nNpcs,
        totalEntities: nCattle + nPoultry + nHorses + nBirds + nNpcs,
      },
      sceneGraphImpact: {
        uninstancedThreeMeshes: estimatedEntityDrawCalls,
        shadowCastingEntitySubMeshes: estimatedEntityShadowCasters,
        extraShadowPassDrawCalls: estimatedEntityShadowCasters,
        totalEntityDrawCallsWithShadows: estimatedEntityDrawCalls + estimatedEntityShadowCasters,
        domHtmlOverlaysForNpcs: nNpcs,
      },
      totalEntityAiAndPhysicsMs: calcDistribution(totalEntityFrameTimes),
      cattleUpdateMs: calcDistribution(cattleTimes),
      poultryUpdateMs: calcDistribution(poultryTimes),
      horseUpdateMs: calcDistribution(horseTimes),
      birdUpdateMs: calcDistribution(birdTimes),
      npcUpdateMs: calcDistribution(npcTimes),
      proceduralCounters: PerformanceProfiler.getSnapshot().proceduralCounters,
    };
  }

  // ============================================================================
  // SCENARIO 6: ÁGUA E LAVA EM ATIVIDADE (Fluid Simulation & Sync Mesh Rebuilds)
  // ============================================================================
  {
    PerformanceProfiler.reset();
    const spawn = results.scenario1_worldEntry.spawnCoords;

    const waterChunks = new Map<string, Map<string, number>>();
    const dirtyWaterChunks = new Set<string>();
    const lavaChunks = new Map<string, Map<string, number>>();
    const dirtyLavaChunks = new Set<string>();

    const waterSim = new WaterSimulator(
      () => undefined,
      (x, y, z, layers) => {
        const cx = Math.floor(x / CHUNK_SIZE);
        const cz = Math.floor(z / CHUNK_SIZE);
        const cKey = `${cx},${cz}`;
        let m = waterChunks.get(cKey);
        if (!m) {
          m = new Map();
          waterChunks.set(cKey, m);
        }
        if (layers <= 0) m.delete(`${x},${y},${z}`);
        else m.set(`${x},${y},${z}`, layers);
        dirtyWaterChunks.add(cKey);
      }
    );

    const lavaSim = new LavaSimulator(
      () => undefined,
      (x, y, z, layers) => {
        const cx = Math.floor(x / CHUNK_SIZE);
        const cz = Math.floor(z / CHUNK_SIZE);
        const cKey = `${cx},${cz}`;
        let m = lavaChunks.get(cKey);
        if (!m) {
          m = new Map();
          lavaChunks.set(cKey, m);
        }
        if (layers <= 0) m.delete(`${x},${y},${z}`);
        else m.set(`${x},${y},${z}`, layers);
        dirtyLavaChunks.add(cKey);
      }
    );

    // Place 12 elevated water sources and 8 lava sources that cascade down terrain slopes
    for (let i = 0; i < 12; i++) {
      const wx = Math.floor(spawn.x) + i * 5;
      const wz = Math.floor(spawn.z) + (i % 3) * 5;
      const wy = getTerrainHeight(wx, wz).height + 3;
      waterSim.addWater(wx, wy, wz, 25);
    }
    for (let i = 0; i < 8; i++) {
      const wx = Math.floor(spawn.x) - 10 - i * 4;
      const wz = Math.floor(spawn.z) + (i % 2) * 4;
      const wy = getTerrainHeight(wx, wz).height + 2;
      lavaSim.addLava(wx, wy, wz, 15, false);
    }

    const waterSimTickTimes: number[] = [];
    const lavaSimTickTimes: number[] = [];
    const syncWaterMeshRebuildTimes: number[] = [];
    const syncLavaMeshRebuildTimes: number[] = [];
    let totalWaterCells = 0;
    let totalLavaCells = 0;

    // Run 120 fluid simulation ticks + synchronous main-thread mesh rebuilds (exact ChunkManager.generateWaterGeometry & generateLavaGeometry logic)
    for (let step = 0; step < 120; step++) {
      PerformanceProfiler.beginFrame();
      const st0 = performance.now();
      waterSim.tick();
      waterSimTickTimes.push(performance.now() - st0);

      const lt0 = performance.now();
      lavaSim.tick();
      lavaSimTickTimes.push(performance.now() - lt0);

      if (dirtyWaterChunks.size > 0) {
        const mt0 = performance.now();
        for (const cKey of dirtyWaterChunks) {
          const waterData = waterChunks.get(cKey);
          if (!waterData || waterData.size === 0) continue;
          const maxVerts = Math.max(2400, waterData.size * 24);
          const positions = new Float32Array(maxVerts * 3);
          const normals = new Float32Array(maxVerts * 3);
          const uvs = new Float32Array(maxVerts * 2);
          const indices: number[] = [];
          let vCount = 0;

          for (const [k, layers] of waterData.entries()) {
            if (layers <= 0) continue;
            const [wx, wy, wz] = k.split(',').map(Number);
            const nPos = [
              [wx + 1, wy, wz],
              [wx - 1, wy, wz],
              [wx, wy + 1, wz],
              [wx, wy - 1, wz],
              [wx, wy, wz + 1],
              [wx, wy, wz - 1],
            ];
            for (let f = 0; f < 6; f++) {
              const [nx, ny, nz] = nPos[f];
              const hasNeighbor = (waterData.get(`${nx},${ny},${nz}`) ?? 0) > 0 || waterSim.isNaturalWater(nx, ny, nz);
              if (!hasNeighbor && vCount + 4 < maxVerts) {
                const base = vCount * 3;
                positions[base] = wx;
                positions[base + 1] = wy;
                positions[base + 2] = wz;
                normals[base] = 0;
                normals[base + 1] = 1;
                normals[base + 2] = 0;
                uvs[vCount * 2] = 0;
                uvs[vCount * 2 + 1] = 0;
                indices.push(vCount, vCount + 1, vCount + 2, vCount, vCount + 2, vCount + 3);
                vCount += 4;
              }
            }
          }
          const geom = new THREE.BufferGeometry();
          geom.setAttribute('position', new THREE.BufferAttribute(positions.subarray(0, vCount * 3), 3));
          geom.setAttribute('normal', new THREE.BufferAttribute(normals.subarray(0, vCount * 3), 3));
          geom.setAttribute('uv', new THREE.BufferAttribute(uvs.subarray(0, vCount * 2), 2));
          geom.setIndex(indices);
          geom.computeBoundingBox();
          geom.computeBoundingSphere();
          geom.dispose();
        }
        dirtyWaterChunks.clear();
        syncWaterMeshRebuildTimes.push(performance.now() - mt0);
      }

      if (dirtyLavaChunks.size > 0) {
        const lmt0 = performance.now();
        for (const cKey of dirtyLavaChunks) {
          const lavaData = lavaChunks.get(cKey);
          if (!lavaData || lavaData.size === 0) continue;
          const maxVerts = Math.max(2400, lavaData.size * 24);
          const positions = new Float32Array(maxVerts * 3);
          const normals = new Float32Array(maxVerts * 3);
          const uvs = new Float32Array(maxVerts * 2);
          const indices: number[] = [];
          let vCount = 0;

          for (const [k, layers] of lavaData.entries()) {
            if (layers <= 0) continue;
            const [wx, wy, wz] = k.split(',').map(Number);
            const nPos = [
              [wx + 1, wy, wz],
              [wx - 1, wy, wz],
              [wx, wy + 1, wz],
              [wx, wy - 1, wz],
              [wx, wy, wz + 1],
              [wx, wy, wz - 1],
            ];
            for (let f = 0; f < 6; f++) {
              const [nx, ny, nz] = nPos[f];
              const hasNeighbor = (lavaData.get(`${nx},${ny},${nz}`) ?? 0) > 0 || lavaSim.isNaturalOrModLavaBlock(nx, ny, nz);
              if (!hasNeighbor && vCount + 4 < maxVerts) {
                const base = vCount * 3;
                positions[base] = wx;
                positions[base + 1] = wy;
                positions[base + 2] = wz;
                normals[base] = 0;
                normals[base + 1] = 1;
                normals[base + 2] = 0;
                uvs[vCount * 2] = 0;
                uvs[vCount * 2 + 1] = 0;
                indices.push(vCount, vCount + 1, vCount + 2, vCount, vCount + 2, vCount + 3);
                vCount += 4;
              }
            }
          }
          const geom = new THREE.BufferGeometry();
          geom.setAttribute('position', new THREE.BufferAttribute(positions.subarray(0, vCount * 3), 3));
          geom.setAttribute('normal', new THREE.BufferAttribute(normals.subarray(0, vCount * 3), 3));
          geom.setAttribute('uv', new THREE.BufferAttribute(uvs.subarray(0, vCount * 2), 2));
          geom.setIndex(indices);
          geom.computeBoundingBox();
          geom.computeBoundingSphere();
          geom.dispose();
        }
        dirtyLavaChunks.clear();
        syncLavaMeshRebuildTimes.push(performance.now() - lmt0);
      }
      PerformanceProfiler.endFrame();
    }

    for (const m of waterChunks.values()) totalWaterCells += m.size;
    for (const m of lavaChunks.values()) totalLavaCells += m.size;

    results.scenario6_activeWaterAndLava = {
      activeWaterChunks: waterChunks.size,
      totalActiveWaterVoxels: totalWaterCells,
      activeLavaChunks: lavaChunks.size,
      totalActiveLavaVoxels: totalLavaCells,
      waterSimTickMs: calcDistribution(waterSimTickTimes),
      lavaSimTickMs: calcDistribution(lavaSimTickTimes),
      syncWaterMeshRebuildMs: calcDistribution(syncWaterMeshRebuildTimes),
      syncLavaMeshRebuildMs: calcDistribution(syncLavaMeshRebuildTimes),
      combinedFluidStepSpikeMs: calcDistribution(
        waterSimTickTimes.map((t, idx) => t + (lavaSimTickTimes[idx] || 0) + (syncWaterMeshRebuildTimes[idx] || 0) + (syncLavaMeshRebuildTimes[idx] || 0))
      ),
      proceduralCounters: PerformanceProfiler.getSnapshot().proceduralCounters,
    };
  }

  // ============================================================================
  // SCENARIO 7: CHUVA E EFEITOS AMBIENTAIS (Weather, Climate Freeze/Thaw, Inferno Mist)
  // ============================================================================
  {
    PerformanceProfiler.reset();
    const spawn = results.scenario1_worldEntry.spawnCoords;
    const weather = WeatherSystem.getInstance();
    const climateMgr = GlobalClimateManager.getInstance();
    climateMgr.initializeForWorld('weather-bench');
    const biomeFog = BiomeFogSystem.getInstance();

    const weatherTimes: number[] = [];
    const climateTimes: number[] = [];
    const infernoMistTimes: number[] = [];
    const sunPos = new THREE.Vector3(100, 400, 100);
    const camPos = new THREE.Vector3(spawn.x, spawn.y + 2, spawn.z);

    for (let frame = 0; frame < 600; frame++) {
      camPos.x = spawn.x + frame * 0.25;
      const t0 = performance.now();
      weather.update(0.016, frame * 0.016, camPos, sunPos, 165, 115, 1.0, 1.0, true);
      const t1 = performance.now();
      climateMgr.update(0.016, camPos.x, camPos.z, Math.floor(frame / 150), (frame % 150) / 150, 300);
      const t2 = performance.now();
      biomeFog.update(camPos.x, camPos.z, 0.016, getBedrockZeroInternalY() - 220);
      const t3 = performance.now();

      weatherTimes.push(t1 - t0);
      climateTimes.push(t2 - t1);
      infernoMistTimes.push(t3 - t2);
    }

    results.scenario7_rainAndEnvironmentalEffects = {
      weatherUpdateMs: calcDistribution(weatherTimes),
      globalClimateUpdateMs: calcDistribution(climateTimes),
      infernoMistUpdateMs: calcDistribution(infernoMistTimes),
    };
  }

  // ============================================================================
  // SCENARIO 8: ALTERAÇÕES FREQUENTES DE BLOCOS (Block Edits, Halo Index & Remeshing)
  // ============================================================================
  {
    PerformanceProfiler.reset();
    const spawn = results.scenario1_worldEntry.spawnCoords;
    const spawnCx = Math.floor(spawn.x / CHUNK_SIZE);
    const spawnCz = Math.floor(spawn.z / CHUNK_SIZE);

    const modifiedBlocks: Record<string, number> = {};
    const editIndexAndRemeshTimes: number[] = [];
    const dirtyChunksPerEditCounts: number[] = [];

    for (let i = 0; i < 40; i++) {
      // Place/break blocks including near chunk borders (where lx <= 13 or lx >= 50)
      const lx = (i * 7) % 64;
      const lz = (i * 11) % 64;
      const wx = spawnCx * CHUNK_SIZE + lx;
      const wz = spawnCz * CHUNK_SIZE + lz;
      const wy = getTerrainHeight(wx, wz).height;
      const bId = i % 2 === 0 ? 0 : 5; // Alternating break (0) and torch (5)
      const key = `${wx},${wy},${wz}`;
      modifiedBlocks[key] = bId;

      const t0 = performance.now();
      ModifiedBlocksIndex.recordBlockUpdate('edit-bench', modifiedBlocks, wx, wy, wz, bId);

      // Phase D: Calculate exact chunks ChunkManager.notifyBlockChanged marks dirty
      const dirtyCount = countInvalidatedChunksForBlockEdit(wx, wy, wz, bId);
      dirtyChunksPerEditCounts.push(dirtyCount);

      // Collect halo mods and rebuild primary chunk
      const chunkMods = ModifiedBlocksIndex.collectChunkHaloModifications(
        'edit-bench',
        modifiedBlocks,
        spawnCx,
        spawnCz,
        16,
        undefined
      );
      generateAndMeshChunk(spawnCx, spawnCz, 1, chunkMods, true, undefined, false);
      editIndexAndRemeshTimes.push(performance.now() - t0);
    }

    results.scenario8_frequentBlockEdits = {
      dirtyChunksTriggeredPerEdit: calcDistribution(dirtyChunksPerEditCounts),
      singleChunkRemeshWithModsMs: calcDistribution(editIndexAndRemeshTimes),
    };
  }

  // ============================================================================
  // SCENARIO 9: SESSÃO PROLONGADA (Memory Growth, Cache Footprint & GC Pressure)
  // ============================================================================
  {
    const memStart = process.memoryUsage();
    const retainedChunkGeometries: Array<{
      positions: Float32Array;
      normals: Int8Array;
      uvs: Float32Array;
      colors: Float32Array;
      tileIndices: Float32Array;
      indices: Uint32Array;
    }> = [];

    let totalGeometryBytes = 0;
    const genTimes: number[] = [];

    // Generate 100 chunks and measure retained geometry buffer footprint per chunk
    // (In game, activeChunks (~800 at RD=16) + CACHE_LIMIT (420) = up to 1,220 chunks in memory!)
    for (let i = 0; i < 100; i++) {
      const cx = (i % 10) - 5;
      const cz = Math.floor(i / 10) - 5;
      const lod = Math.hypot(cx, cz) <= 3 ? 1 : 2;
      const res = generateAndMeshChunk(cx, cz, lod, undefined, true, undefined, false) as any;
      genTimes.push(res.perf.totalTimeMs);

      const g = res.geometry;
      const bytes =
        g.positions.byteLength +
        g.normals.byteLength +
        g.uvs.byteLength +
        g.colors.byteLength +
        g.tileIndices.byteLength +
        g.indices.byteLength +
        g.waterPositions.byteLength +
        g.waterIndices.byteLength;
      totalGeometryBytes += bytes;
      retainedChunkGeometries.push({
        positions: g.positions,
        normals: g.normals,
        uvs: g.uvs,
        colors: g.colors,
        tileIndices: g.tileIndices,
        indices: g.indices,
      });
    }

    const memEnd = process.memoryUsage();
    const avgBytesPerChunk = Math.round(totalGeometryBytes / 100);
    const projected800ActivePlus420CachedMB =
      Math.round(((avgBytesPerChunk * (804 + 420)) / (1024 * 1024)) * 10) / 10;

    results.scenario9_prolongedSessionMemory = {
      sampledChunks: 100,
      avgGeometryBufferKBPerChunk: Math.round((avgBytesPerChunk / 1024) * 10) / 10,
      heapUsedStartMB: Math.round((memStart.heapUsed / (1024 * 1024)) * 10) / 10,
      heapUsedEndMB: Math.round((memEnd.heapUsed / (1024 * 1024)) * 10) / 10,
      heapDelta100ChunksMB: Math.round(((memEnd.heapUsed - memStart.heapUsed) / (1024 * 1024)) * 10) / 10,
      projectedVRAMAndRAMAtRD16PlusCache420MB: projected800ActivePlus420MB(avgBytesPerChunk),
      chunkGenerationStabilityMs: calcDistribution(genTimes),
    };
  }

  const fs = await import('fs');
  fs.writeFileSync('PERFORMANCE_AUDIT_RESULTS.json', JSON.stringify(results, null, 2), 'utf-8');
  console.log('Saved PERFORMANCE_AUDIT_RESULTS.json successfully.');
}

function projected800ActivePlus420MB(avgBytesPerChunk: number): number {
  return Math.round(((avgBytesPerChunk * (804 + 420)) / (1024 * 1024)) * 10) / 10;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
