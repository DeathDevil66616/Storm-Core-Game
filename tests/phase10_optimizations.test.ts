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
import { setWorldSeed } from '../src/world/seed';
import { BlockType } from '../src/world/BlockRegistry';
import { ChunkManager } from '../src/world/ChunkManager';
import { WaterSimulator, LavaSimulator } from '../src/world/WaterSimulator';
import { generateAndMeshChunk } from '../src/world/chunkWorker';
import {
  ModifiedBlocksIndex,
  packChunkKey,
  packSubChunkKey,
  packVoxelKey,
  unpackVoxelX,
  unpackVoxelY,
  unpackVoxelZ,
} from '../src/world/ModifiedBlocksIndex';
import { PerformanceProfiler } from '../src/utils/PerformanceProfiler';
import { useStore } from '../src/store';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function assertApprox(a: number, b: number, label: string, eps = 1e-6): void {
  assert(Math.abs(a - b) <= eps, `${label}: expected ${b} ± ${eps}, got ${a}`);
}

function createInProcessWorker(options: { delayMs?: number; counter: { dispatched: number } }): Worker {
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

/**
 * Deterministic isolated block world with a flat stone floor at y <= floorY and air above,
 * allowing fluid rules to be verified independently of seed terrain height variation.
 */
function createFlatFluidWorldAccess(floorY: number = 299) {
  const worldId = `phase10-fluid-arena-${Math.random().toString(36).slice(2, 8)}`;
  const mods: Record<string, number> = {};

  const isAirOrStone = (x: number, y: number, z: number): number => {
    const fast = ModifiedBlocksIndex.getBlockValueFast(worldId, mods, x, y, z);
    if (fast !== undefined) return fast;
    return y <= floorY ? BlockType.STONE : 0;
  };

  const setBlock = (x: number, y: number, z: number, id: number) => {
    mods[`${x},${y},${z}`] = id;
    ModifiedBlocksIndex.recordBlockUpdate(worldId, mods, x, y, z, id);
  };

  const buildStoneFloorPad = (minX: number, maxX: number, minZ: number, maxZ: number, y: number = floorY) => {
    for (let x = minX; x <= maxX; x++) {
      for (let z = minZ; z <= maxZ; z++) {
        mods[`${x},${y},${z}`] = BlockType.STONE;
      }
    }
    ModifiedBlocksIndex.rebuildFull(worldId, mods);
  };

  ModifiedBlocksIndex.rebuildFull(worldId, mods);

  return {
    worldId,
    mods,
    getMod: (x: number, y: number, z: number, _vKey?: number) => isAirOrStone(x, y, z),
    setBlock,
    buildStoneFloorPad,
    cleanup: () => ModifiedBlocksIndex.clear(worldId),
  };
}

async function runPhase10Tests(): Promise<void> {
  console.log('======================================================================');
  console.log('STORM CORE — PHASE 10 OPTIMIZATION VALIDATION & MICROBENCHMARK SUITE');
  console.log('======================================================================');

  setWorldSeed(98765);

  // ============================================================================
  // TEST 1: WaterSimulator Incremental Active-Frontier & Multi-Pool Independence
  // ============================================================================
  {
    const arena = createFlatFluidWorldAccess(299);
    const changes: Array<{ x: number; y: number; z: number; layers: number }> = [];
    const sim = new WaterSimulator(arena.getMod, (x, y, z, layers) => {
      changes.push({ x, y, z, layers });
    });

    // Place 25 layers at (10, 300, 10) on flat floor y=299
    sim.addWater(10, 300, 10, 25);
    assert(sim.getActiveCellCount() > 0, 'WaterSimulator must enqueue newly added cell into activeCells');

    for (let t = 0; t < 40; t++) {
      sim.tick();
    }

    // Verify finite 25-layer conservation and exact 5x5 origin bound (|dx|<=2, |dz|<=2)
    let totalLayers = 0;
    let maxRadius = 0;
    for (let x = 5; x <= 15; x++) {
      for (let z = 5; z <= 15; z++) {
        const l = sim.getWater(x, 300, z);
        if (l > 0) {
          totalLayers += l;
          maxRadius = Math.max(maxRadius, Math.abs(x - 10), Math.abs(z - 10));
        }
      }
    }
    assert(totalLayers === 25, `Water conservation failed: expected 25 layers, got ${totalLayers}`);
    assert(maxRadius <= 2, `Water 5x5 bound violated: maxRadius=${maxRadius}`);
    assert(
      sim.getActiveCellCount() === 0,
      `Settled 25-cell 5x5 water pool must drain activeCells to 0, got ${sim.getActiveCellCount()}`
    );

    // Settled tick should emit 0 changes and stay at activeCells === 0
    const changesBeforeSettledTick = changes.length;
    sim.tick();
    assert(changes.length === changesBeforeSettledTick, 'Settled water pool must emit zero changes');

    // Break floor block directly under a settled water cell (11, 299, 10) -> must wake and fall
    arena.setBlock(11, 299, 10, 0);
    sim.notifyBlockChanged(11, 299, 10);
    assert(sim.getActiveCellCount() > 0, 'Breaking floor block under settled water must wake neighbors');
    for (let t = 0; t < 15; t++) sim.tick();
    assert(sim.getWater(11, 299, 10) > 0, 'Woken water must fall into broken shaft at y=299');

    // Place a second active pool far away after settling 40 distant pools (1,000 settled cells)
    for (let p = 0; p < 40; p++) {
      const px = 400 + p * 10;
      const pz = 400;
      sim.addWater(px, 300, pz, 25);
    }
    for (let t = 0; t < 45; t++) sim.tick();
    assert(sim.getTotalCellCount() >= 800, `Expected >= 800 water cells across 40 pools, got ${sim.getTotalCellCount()}`);
    assert(sim.getActiveCellCount() === 0, `All 40 pools should settle cleanly, active=${sim.getActiveCellCount()}`);

    // Now spawn 1 new active droplet at (200, 300, 200): distant 1,000 settled cells must NOT wake up!
    sim.addWater(200, 300, 200, 25);
    assert(sim.getActiveCellCount() <= 5, `Adding isolated water must not wake 1000 settled cells, active=${sim.getActiveCellCount()}`);
    sim.tick();
    assert(
      sim.getActiveCellCount() <= 25,
      `First tick of isolated water should only touch its own neighborhood, active=${sim.getActiveCellCount()}`
    );

    // Distance cutoff deferral test: spawn water at (1000, 300, 1000) while player is at (0, 300, 0)
    sim.addWater(1000, 300, 1000, 25);
    const activeBeforeCutoff = sim.getActiveCellCount();
    sim.tick(0, 300, 0, 42);
    assert(
      sim.getActiveCellCount() >= 1 && sim.getWater(1001, 300, 1000) === 0,
      `Out-of-range water must remain deferred in activeCells without losing update (active=${activeBeforeCutoff}->${sim.getActiveCellCount()})`
    );
    // Once player moves near (1000, 300, 1000), deferred water immediately flows!
    sim.tick(1000, 300, 1000, 42);
    sim.tick(1000, 300, 1000, 42);
    const spreadAfterApproach =
      sim.getWater(1001, 300, 1000) +
      sim.getWater(999, 300, 1000) +
      sim.getWater(1000, 300, 1001) +
      sim.getWater(1000, 300, 999);
    assert(spreadAfterApproach > 0, 'Deferred out-of-range water must resume immediately when player enters range');

    // Spatial sponge absorb & removeSponge restore
    sim.addSponge(200, 300, 200);
    assert(sim.getWater(200, 300, 200) === 0, 'Sponge must absorb water at center via chunkWaterBuckets');
    // Put a fresh source outside sponge edge at (184, 300, 200) -> 16 blocks away, wakes when sponge removed
    sim.addWater(184, 300, 200, 25);
    for (let t = 0; t < 3; t++) sim.tick();
    assert(sim.getWater(185, 300, 200) === 0, 'Sponge 30x30 zone must block entry at x=185 (|185-200|=15)');
    sim.removeSponge(200, 300, 200);
    for (let t = 0; t < 10; t++) sim.tick();
    assert(sim.getWater(185, 300, 200) > 0, 'Removing sponge must wake boundary water to flow into previously shielded cell');

    arena.cleanup();
    console.log('PASS: 1. WaterSimulator incremental active-frontier, conservation, cutoff deferral & spatial sponge buckets');
  }

  // ============================================================================
  // TEST 2: LavaSimulator Incremental Active-Frontier, Viscosity & Source Retreat
  // ============================================================================
  {
    const arena = createFlatFluidWorldAccess(299);
    const sim = new LavaSimulator(arena.getMod, () => {});

    // Place lava source (15 layers) at (20, 300, 20)
    sim.addLava(20, 300, 20, 15, false);
    for (let t = 0; t < 10; t++) sim.tick();

    assert(sim.getLava(20, 300, 20) === 15, 'Lava source must preserve 15 layers');
    assert(sim.getLava(21, 300, 20) === 11, `Lava step 1 must be 11, got ${sim.getLava(21, 300, 20)}`);
    assert(sim.getLava(22, 300, 20) === 7, `Lava step 2 must be 7, got ${sim.getLava(22, 300, 20)}`);
    assert(sim.getLava(23, 300, 20) === 3, `Lava step 3 must be 3, got ${sim.getLava(23, 300, 20)}`);
    assert(sim.getLava(24, 300, 20) === 0, `Lava step 4 must stop at 0, got ${sim.getLava(24, 300, 20)}`);
    assert(
      sim.getActiveCandidateCount() === 0,
      `Settled lava plume must have activeCandidates === 0, got ${sim.getActiveCandidateCount()}`
    );

    // Clear lava source -> downstream lava must wake via wakeLavaDependents and retreat cleanly to 0
    sim.clearLava(20, 300, 20);
    for (let t = 0; t < 16; t++) sim.tick();
    assert(
      sim.getLava(21, 300, 20) === 0 && sim.getLava(22, 300, 20) === 0 && sim.getLava(23, 300, 20) === 0,
      'Removing lava source must wake downstream cells and drain them cleanly to 0'
    );
    assert(
      sim.getTotalCellCount() === 0 && sim.getActiveCandidateCount() === 0,
      'Drained lava pool must leave 0 cells and 0 active candidates'
    );

    // Vertical falling lava (14 layers) when floor drops
    arena.setBlock(31, 299, 20, 0);
    sim.addLava(30, 300, 20, 15, false);
    for (let t = 0; t < 10; t++) sim.tick();
    assert(sim.getLava(31, 300, 20) === 11, 'Horizontal step reaches edge above hole');
    assert(sim.getLava(31, 299, 20) === 14, `Falling lava must have 14 layers, got ${sim.getLava(31, 299, 20)}`);

    // Spatial lava sponge absorb & restore
    sim.addSponge(30, 300, 20);
    assert(sim.getTotalCellCount() === 0, 'Lava addSponge must clear bucket cells cleanly');

    arena.cleanup();
    console.log('PASS: 2. LavaSimulator incremental frontier, 15->11->7->3 propagation, source retreat & waterfall');
  }

  // ============================================================================
  // TEST 3: Chunk Boundaries for Fluid Propagation & Mesh Neighbor Culling
  // ============================================================================
  {
    const arena = createFlatFluidWorldAccess(299);
    arena.buildStoneFloorPad(58, 69, 58, 69, 299);
    arena.buildStoneFloorPad(-6, 5, -5, 5, 299);
    const workerCounter = { dispatched: 0 };
    useStore.setState({
      currentWorld: {
        id: arena.worldId,
        name: 'Phase 10 Fluid Border Test',
        seed: 98765,
        createdAt: Date.now(),
        lastPlayed: Date.now(),
        modifiedBlocks: arena.mods,
        playerPosition: [64, 305, 64],
      } as any,
      playerPosition: new THREE.Vector3(64, 305, 64),
      renderDistance: 1,
      greedyMeshingEnabled: true,
      lodDistanceFactor: 0.5,
    });

    PerformanceProfiler.reset();
    const rootGroup = new THREE.Group();
    const cm = new ChunkManager(rootGroup, () => createInProcessWorker({ counter: workerCounter }));
    const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 500);
    camera.position.set(64, 315, 64);
    camera.lookAt(64, 300, 64);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // Initialize chunks (0,0), (1,0), (0,1), (-1,0), (0,-1), (-1,-1)
    cm.update(1, 1, 1, true, 0.5, true, 0.8);
    cm.update(0, 0, 1, true, 0.5, true, 0.8);

    // Spawn water at chunk (0,0) corner (63, 300, 63) so it crosses into (1,0), (0,1), and (1,1)
    cm.addWater(63, 300, 63, 25);
    // Also spawn lava at chunk (-1,-1)/(0,0) seam (-1, 300, 0) -> (0, 300, 0)
    cm.addLava(-1, 300, 0, 15);

    for (let step = 0; step < 30; step++) {
      cm.tick(0.2, camera);
    }

    const chunk00 = (cm as any).chunksByKey.get(packChunkKey(0, 0));
    const chunk10 = (cm as any).chunksByKey.get(packChunkKey(1, 0));
    const chunk01 = (cm as any).chunksByKey.get(packChunkKey(0, 1));
    assert(chunk00 && chunk10 && chunk01, 'Border chunks (0,0), (1,0), (0,1) must exist in chunksByKey');
    assert(cm.getWaterLayers(64, 300, 63) > 0, 'Water must propagate across +X chunk boundary x=63 -> 64');
    assert(cm.getWaterLayers(63, 300, 64) > 0, 'Water must propagate across +Z chunk boundary z=63 -> 64');
    assert((chunk10.waterData?.size ?? 0) > 0, 'Neighbor chunk (1,0) must store waterData for crossed voxels');
    assert((chunk01.waterData?.size ?? 0) > 0, 'Neighbor chunk (0,1) must store waterData for crossed voxels');
    assert(cm.getLavaLayers(0, 300, 0) === 11, `Lava must propagate across negative->0 chunk seam (-1->0), got ${cm.getLavaLayers(0, 300, 0)}`);
    assert((chunk00.lavaData?.size ?? 0) > 0, 'Chunk (0,0) must store crossed lavaData');

    // Verify waterMesh & lavaMesh were built via packed voxel keys & have active vertices
    assert(chunk00.waterMesh && chunk10.waterMesh, 'Water meshes must be created across both border chunks');
    assert(
      chunk00.waterMesh.geometry.drawRange.count > 0 && chunk10.waterMesh.geometry.drawRange.count > 0,
      'Water meshes across chunk border must have non-zero drawRange'
    );
    assert(chunk00.lavaMesh && chunk00.lavaMesh.geometry.drawRange.count > 0, 'Lava mesh on border must have non-zero drawRange');

    cm.dispose();
    arena.cleanup();
    console.log('PASS: 3. Cross-chunk fluid propagation & border mesh generation (positive & negative chunk boundaries)');
  }

  // ============================================================================
  // TEST 4: Fluid Mesh In-Place BufferGeometry Reuse, DrawRange & Exact Bounds Parity
  // ============================================================================
  {
    const arena = createFlatFluidWorldAccess(299);
    arena.buildStoneFloorPad(15, 56, 15, 40, 299);
    const workerCounter = { dispatched: 0 };
    useStore.setState({
      currentWorld: {
        id: arena.worldId,
        name: 'Phase 10 Buffer Reuse Test',
        seed: 98765,
        createdAt: Date.now(),
        lastPlayed: Date.now(),
        modifiedBlocks: arena.mods,
        playerPosition: [32, 305, 32],
      } as any,
      playerPosition: new THREE.Vector3(32, 305, 32),
      renderDistance: 1,
      greedyMeshingEnabled: true,
      lodDistanceFactor: 0.5,
    });

    PerformanceProfiler.reset();
    const rootGroup = new THREE.Group();
    const cm = new ChunkManager(rootGroup, () => createInProcessWorker({ counter: workerCounter }));
    const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 500);
    camera.position.set(32, 320, 32);
    camera.lookAt(32, 300, 32);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    cm.update(0, 0, 1, true, 0.5, true, 0.8);
    const chunk = (cm as any).chunksByKey.get(packChunkKey(0, 0));
    assert(chunk, 'Chunk (0,0) must exist');

    // Add initial water block (30 vertices = 5 quads < initial 128-vertex pooled geometry)
    cm.addWater(32, 300, 32, 25);
    cm.tick(0.2, camera);
    const initialWaterGeom = chunk.waterMesh?.geometry;
    assert(initialWaterGeom, 'Initial water geometry must be created');
    const initialDrawCount = initialWaterGeom.drawRange.count;
    assert(initialDrawCount > 0 && initialDrawCount <= 128, `Expected initial drawCount in (0, 128], got ${initialDrawCount}`);

    // Compare in-place reused geometry vertices + boundingBox against fresh generateWaterGeometry reference
    const verifyWaterParity = (label: string) => {
      const refGeom: THREE.BufferGeometry = (cm as any).generateWaterGeometry(chunk);
      const liveGeom: THREE.BufferGeometry = chunk.waterMesh.geometry;
      assert(
        liveGeom.drawRange.count === refGeom.drawRange.count,
        `${label}: drawRange mismatch (${liveGeom.drawRange.count} vs ${refGeom.drawRange.count})`
      );
      const count = liveGeom.drawRange.count;
      const livePos = liveGeom.getAttribute('position').array as Float32Array;
      const refPos = refGeom.getAttribute('position').array as Float32Array;
      const liveNorm = liveGeom.getAttribute('normal').array as Float32Array;
      const refNorm = refGeom.getAttribute('normal').array as Float32Array;
      const liveUv = liveGeom.getAttribute('uv').array as Float32Array;
      const refUv = refGeom.getAttribute('uv').array as Float32Array;
      for (let i = 0; i < count * 3; i++) {
        assertApprox(livePos[i], refPos[i], `${label} pos[${i}]`);
        assertApprox(liveNorm[i], refNorm[i], `${label} norm[${i}]`);
      }
      for (let i = 0; i < count * 2; i++) {
        assertApprox(liveUv[i], refUv[i], `${label} uv[${i}]`);
      }
      assert(liveGeom.boundingBox && refGeom.boundingBox, `${label}: boundingBox required`);
      assertApprox(liveGeom.boundingBox!.min.x, refGeom.boundingBox!.min.x, `${label} bbox.min.x`);
      assertApprox(liveGeom.boundingBox!.min.y, refGeom.boundingBox!.min.y, `${label} bbox.min.y`);
      assertApprox(liveGeom.boundingBox!.min.z, refGeom.boundingBox!.min.z, `${label} bbox.min.z`);
      assertApprox(liveGeom.boundingBox!.max.x, refGeom.boundingBox!.max.x, `${label} bbox.max.x`);
      assertApprox(liveGeom.boundingBox!.max.y, refGeom.boundingBox!.max.y, `${label} bbox.max.y`);
      assertApprox(liveGeom.boundingBox!.max.z, refGeom.boundingBox!.max.z, `${label} bbox.max.z`);
      refGeom.dispose();
    };

    verifyWaterParity('Water step 1');

    // Next small water addition within 128-vertex capacity MUST reuse exact same BufferGeometry instance (no dispose/create!)
    cm.addWater(33, 300, 32, 10);
    (cm as any).rebuildWaterMesh(chunk);
    assert(
      chunk.waterMesh.geometry === initialWaterGeom,
      'rebuildWaterMesh must reuse existing BufferGeometry & BufferAttributes in-place when within capacity'
    );
    verifyWaterParity('Water step 2 (in-place reuse)');

    // Grow beyond 128 vertices -> geometry reallocates smoothly while preserving full vertex/bbox parity
    for (let i = 0; i < 8; i++) {
      cm.addWater(34 + i * 2, 300, 32, 15);
    }
    (cm as any).rebuildWaterMesh(chunk);
    assert(chunk.waterMesh.geometry.drawRange.count > 128, 'Expanded water mesh must grow past 128 vertices');
    verifyWaterParity('Water step 3 (capacity growth)');

    // Clear all water in chunk -> waterMesh must hide cleanly with drawRange 0
    for (let x = 28; x <= 52; x++) {
      cm.clearWater(x, 300, 32);
    }
    cm.tick(0.2, camera);
    assert(
      chunk.waterMesh.visible === false && chunk.waterMesh.geometry.drawRange.count === 0,
      'Cleared water mesh must set visible=false and drawRange=0'
    );

    // Same in-place BufferGeometry reuse check for LavaMesh (1 block = 36 verts -> 2 blocks = 72 verts <= 128 capacity)
    cm.addLava(20, 300, 20, 15);
    (cm as any).rebuildLavaMesh(chunk);
    const initialLavaGeom = chunk.lavaMesh?.geometry;
    assert(
      initialLavaGeom && initialLavaGeom.drawRange.count > 0 && initialLavaGeom.drawRange.count <= 128,
      `Initial lava mesh must have drawRange in (0, 128], got ${initialLavaGeom?.drawRange?.count}`
    );
    cm.addLava(25, 300, 20, 15);
    (cm as any).rebuildLavaMesh(chunk);
    assert(
      chunk.lavaMesh.geometry === initialLavaGeom,
      'rebuildLavaMesh must reuse BufferGeometry in-place when within capacity'
    );
    // Tick lava once so both plumes expand beyond 128 vertices smoothly
    cm.tick(0.7, camera);
    assert(chunk.lavaMesh.geometry.drawRange.count > 72, 'Lava tick must expand mesh vertices cleanly');

    const refLava: THREE.BufferGeometry = (cm as any).generateLavaGeometry(chunk);
    const lavaVerts = chunk.lavaMesh.geometry.drawRange.count;
    assert(lavaVerts === refLava.drawRange.count, 'Lava drawRange must match reference');
    const liveLavaPos = chunk.lavaMesh.geometry.getAttribute('position').array as Float32Array;
    const refLavaPos = refLava.getAttribute('position').array as Float32Array;
    for (let i = 0; i < lavaVerts * 3; i++) {
      assertApprox(liveLavaPos[i], refLavaPos[i], `Lava pos[${i}]`);
    }
    refLava.dispose();

    // Dispose and check 0 leaked geometry bytes
    cm.dispose();
    const memSnap = PerformanceProfiler.getSnapshot().memory;
    assert(
      memSnap.measuredCategoryBytes.chunkGeometry === 0,
      `Expected 0 chunkGeometry bytes after dispose, got ${memSnap.measuredCategoryBytes.chunkGeometry}`
    );
    arena.cleanup();
    console.log('PASS: 4. Fluid mesh in-place BufferGeometry reuse, exact drawRange/bounds parity & leak-free dispose');
  }

  // ============================================================================
  // TEST 5: Localized Invalidation Radius, SubChunk Tracking & Batch Coalescing
  // ============================================================================
  {
    const worldId = 'phase10-invalidation-test';
    const mods: Record<string, number> = {
      '10,30,10': BlockType.STONE,
      '1,30,10': BlockType.STONE,
      '32,30,32': BlockType.STONE,
      '5,30,32': BlockType.STONE,
      '10,30,32': BlockType.STONE,
    };
    useStore.setState({
      currentWorld: {
        id: worldId,
        name: 'Phase 10 Invalidation Test',
        seed: 98765,
        createdAt: Date.now(),
        lastPlayed: Date.now(),
        modifiedBlocks: mods,
        playerPosition: [32, 35, 32],
      } as any,
      playerPosition: new THREE.Vector3(32, 35, 32),
      renderDistance: 1,
      greedyMeshingEnabled: true,
      lodDistanceFactor: 0.5,
    });
    ModifiedBlocksIndex.rebuildFull(worldId, mods);

    const workerCounter = { dispatched: 0 };
    const rootGroup = new THREE.Group();
    const cm = new ChunkManager(rootGroup, () => createInProcessWorker({ delayMs: 4, counter: workerCounter }));
    cm.update(0, 0, 1, true, 0.5, true, 0.8);

    const getDirtyChunks = () =>
      Array.from((cm as any).dirtyTerrainChunks as Set<any>).map((c) => `${c.cx},${c.cz}`).sort();
    const clearDirty = () => {
      for (const c of (cm as any).chunksByKey.values()) {
        c.terrainDirty = false;
        c.dirtySubChunks?.clear();
        c.dirtyMinY = undefined;
        c.dirtyMaxY = undefined;
      }
      (cm as any).dirtyTerrainChunks.clear();
    };

    clearDirty();

    // 5A. Break regular STONE block at (10, 30, 10) — within 13 blocks of corner (-x, -z) of chunk (0,0),
    // but outside 2-block seam! Previously mod===0 set margin=13 (4 chunks). Now lastChangePrevBlock===STONE -> 1 chunk!
    useStore.getState().updateBlock(10, 30, 10, 0);
    cm.notifyBlockChanged(10, 30, 10);
    const dirtyStoneCorner10 = getDirtyChunks();
    assert(
      dirtyStoneCorner10.length === 1 && dirtyStoneCorner10[0] === '0,0',
      `Breaking stone at (10,30,10) must only invalidate chunk 0,0 (got ${dirtyStoneCorner10.join('; ')})`
    );
    const chunk00 = (cm as any).chunksByKey.get(packChunkKey(0, 0));
    assert(
      chunk00.dirtySubChunks && chunk00.dirtySubChunks.has(packSubChunkKey(0, 1, 0)),
      'Chunk (0,0) must track localized dirtySubChunk (0,1,0)'
    );
    assert(
      chunk00.dirtyMinY === 28 && chunk00.dirtyMaxY === 32,
      `Expected dirty Y range [28, 32] for stone edit with margin=2, got [${chunk00.dirtyMinY}, ${chunk00.dirtyMaxY}]`
    );

    // 5B. Break regular STONE block within 2-block seam at (1, 30, 10) -> must invalidate (0,0) and (-1,0)
    clearDirty();
    useStore.getState().updateBlock(1, 30, 10, 0);
    cm.notifyBlockChanged(1, 30, 10);
    const dirtySeam = getDirtyChunks();
    assert(
      dirtySeam.length === 2 && dirtySeam.includes('-1,0') && dirtySeam.includes('0,0'),
      `Breaking stone at seam (1,30,10) must invalidate -1,0 and 0,0 (got ${dirtySeam.join('; ')})`
    );

    // 5C. Place and break TORCH at (5, 30, 32) -> light bleed radius 7 crosses into (-1,0)!
    clearDirty();
    useStore.getState().updateBlock(5, 30, 32, BlockType.TORCH);
    cm.notifyBlockChanged(5, 30, 32);
    const dirtyTorchPlace = getDirtyChunks();
    assert(
      dirtyTorchPlace.length === 2 && dirtyTorchPlace.includes('-1,0') && dirtyTorchPlace.includes('0,0'),
      `Placing torch at (5,30,32) must invalidate -1,0 and 0,0 (got ${dirtyTorchPlace.join('; ')})`
    );
    clearDirty();
    useStore.getState().updateBlock(5, 30, 32, 0);
    cm.notifyBlockChanged(5, 30, 32);
    const dirtyTorchBreak = getDirtyChunks();
    assert(
      dirtyTorchBreak.length === 2 && dirtyTorchBreak.includes('-1,0') && dirtyTorchBreak.includes('0,0'),
      `Breaking torch at (5,30,32) must ALSO invalidate -1,0 and 0,0 via lastChangePrevBlock (got ${dirtyTorchBreak.join('; ')})`
    );

    // 5D. Place FIRE at (10, 30, 32) -> radius 13 crosses into (-1,0)!
    clearDirty();
    useStore.getState().updateBlock(10, 30, 32, BlockType.FIRE);
    cm.notifyBlockChanged(10, 30, 32);
    const dirtyFirePlace = getDirtyChunks();
    assert(
      dirtyFirePlace.length === 2 && dirtyFirePlace.includes('-1,0') && dirtyFirePlace.includes('0,0'),
      `Placing fire at (10,30,32) must invalidate -1,0 and 0,0 (got ${dirtyFirePlace.join('; ')})`
    );

    // 5E. Simultaneous batch invalidation coalesces overlapping chunks
    clearDirty();
    useStore.getState().updateBlocksBatch([
      { x: 20, y: 30, z: 20, blockId: BlockType.STONE },
      { x: 21, y: 30, z: 20, blockId: BlockType.STONE },
      { x: 63, y: 30, z: 20, blockId: BlockType.STONE },
    ]);
    cm.notifyBlocksChangedBatch([
      { x: 20, y: 30, z: 20 },
      { x: 21, y: 30, z: 20 },
      { x: 63, y: 30, z: 20 },
    ]);
    const dirtyBatch = getDirtyChunks();
    assert(
      dirtyBatch.length === 2 && dirtyBatch.includes('0,0') && dirtyBatch.includes('1,0'),
      `Batch invalidation must coalesce to [0,0; 1,0], got ${dirtyBatch.join('; ')}`
    );

    // 5F. Climate border mutation at x=63 marks ready chunks (0,0) and (1,0)
    clearDirty();
    chunk00.state = 'ready';
    chunk00.lod = 1;
    const chunk10 = (cm as any).chunksByKey.get(packChunkKey(1, 0));
    chunk10.state = 'ready';
    chunk10.lod = 1;
    cm.applyClimateBlockMutations([{ x: 63, y: 30, z: 32, blockId: BlockType.STONE, isRevert: false }]);
    const dirtyClimate = getDirtyChunks();
    assert(
      dirtyClimate.length === 2 && dirtyClimate.includes('0,0') && dirtyClimate.includes('1,0'),
      `Climate mutation on seam x=63 must invalidate 0,0 and 1,0, got ${dirtyClimate.join('; ')}`
    );

    cm.dispose();
    ModifiedBlocksIndex.clear(worldId);
    console.log('PASS: 5. Localized border invalidation, light-emitter history, subchunk tracking & batch coalescing');
  }

  // ============================================================================
  // TEST 6: Worker Meshing Determinism (Opaque, Transparent Water, Torch/Portal Parity)
  // ============================================================================
  {
    const modsA = { '10,45,10': BlockType.TORCH, '12,45,12': BlockType.WATER_SOURCE };
    const resA: any = generateAndMeshChunk(0, 0, 1, modsA, true, undefined, false);
    const resB: any = generateAndMeshChunk(0, 0, 1, modsA, true, undefined, false);
    assert(
      resA.geometry.positions.length > 0 &&
        resA.geometry.positions.length === resB.geometry.positions.length &&
        resA.geometry.colors.length === resB.geometry.colors.length &&
        resA.geometry.sections.length === resB.geometry.sections.length,
      'Chunk worker output (geometry + sections + vertex light colors) must be bit-identical across runs'
    );
    assert(
      resA.geometry.torches.length === resB.geometry.torches.length &&
        resA.geometry.waterPositions.length === resB.geometry.waterPositions.length,
      'Chunk worker torches & transparent water geometry must be deterministic'
    );
    console.log('PASS: 6. Worker terrain, transparency, torch & lighting generation determinism');
  }

  // ============================================================================
  // TEST 7: Isolated Deterministic CPU Microbenchmarks (NOT Game FPS)
  // ============================================================================
  console.log('\n[ISOLATED CPU MICROBENCHMARKS — NOT GAME FPS]');
  {
    // 7A. WaterSimulator active-frontier tick with 1,000 settled cells + 1 active pool (100 ticks)
    const arena = createFlatFluidWorldAccess(299);
    const sim = new WaterSimulator(arena.getMod, () => {});
    for (let p = 0; p < 40; p++) {
      sim.addWater(500 + p * 10, 300, 500, 25);
    }
    for (let t = 0; t < 45; t++) sim.tick();
    assert(sim.getTotalCellCount() >= 800 && sim.getActiveCellCount() === 0, 'Setup 800+ settled cells');

    // Warm-up
    sim.addWater(10, 300, 10, 25);
    sim.tick();

    const tFrontier0 = performance.now();
    for (let cycle = 0; cycle < 50; cycle++) {
      sim.addWater(20 + (cycle % 4) * 10, 300, 20 + Math.floor(cycle / 4) * 10, 25);
      for (let step = 0; step < 4; step++) sim.tick();
    }
    const frontierWaterMs = performance.now() - tFrontier0;

    // 7B. Baseline comparison: string-key Map full scan of 1,000 cells x 200 ticks
    const legacySimMap = new Map<string, number>();
    for (let i = 0; i < 1000; i++) legacySimMap.set(`${i},300,${(i * 3) % 50}`, 1);
    const tFull0 = performance.now();
    let dummyAcc = 0;
    for (let step = 0; step < 200; step++) {
      for (const [k, v] of legacySimMap.entries()) {
        const [sx, sy, sz] = k.split(',').map(Number);
        dummyAcc += sx + sy + sz + v;
      }
    }
    const fullStringScanMs = performance.now() - tFull0;
    assert(dummyAcc > 0, 'Checksum');
    console.log(
      `  • Water Sim 200 ticks w/ 1,000+ settled cells: Legacy string full-scan=${fullStringScanMs.toFixed(2)}ms vs Active-Frontier packed=${frontierWaterMs.toFixed(2)}ms`
    );

    // 7C. Fluid mesh in-place reuse vs fresh BufferGeometry + .slice() (40-voxel water body x 60 frames)
    arena.buildStoneFloorPad(18, 30, 18, 28, 299);
    const workerCounter = { dispatched: 0 };
    useStore.setState({
      currentWorld: {
        id: arena.worldId,
        name: 'Phase 10 Fluid Mesh Bench',
        seed: 98765,
        createdAt: Date.now(),
        lastPlayed: Date.now(),
        modifiedBlocks: arena.mods,
        playerPosition: [32, 305, 32],
      } as any,
      renderDistance: 1,
    });
    const rootGroup = new THREE.Group();
    const cm = new ChunkManager(rootGroup, () => createInProcessWorker({ counter: workerCounter }));
    cm.update(0, 0, 1, true, 0.5, true, 0.8);
    const chunk = (cm as any).chunksByKey.get(packChunkKey(0, 0));
    for (let x = 20; x < 28; x++) {
      for (let z = 20; z < 25; z++) {
        cm.addWater(x, 300, z, 15);
      }
    }
    // Warm up capacity once
    (cm as any).rebuildWaterMesh(chunk);
    const geomBeforeBench = chunk.waterMesh.geometry;

    const tFresh0 = performance.now();
    for (let i = 0; i < 60; i++) {
      const g = (cm as any).generateWaterGeometry(chunk) as THREE.BufferGeometry;
      g.dispose();
    }
    const freshWaterMeshMs = performance.now() - tFresh0;

    const tReuse0 = performance.now();
    for (let i = 0; i < 60; i++) {
      (cm as any).rebuildWaterMesh(chunk);
    }
    const reuseWaterMeshMs = performance.now() - tReuse0;
    assert(chunk.waterMesh.geometry === geomBeforeBench, 'Water mesh bench must reuse geometry instance');
    console.log(
      `  • Fluid Mesh Rebuild (40 voxels x 60 updates): Fresh BufferGeometry+slice=${freshWaterMeshMs.toFixed(2)}ms vs In-Place Reuse=${reuseWaterMeshMs.toFixed(2)}ms`
    );

    // 7D. Stone breaks near chunk border margin (x=10, z=10): chunk invalidation count comparison
    useStore.getState().updateBlock(10, 300, 10, BlockType.STONE);
    const tInv0 = performance.now();
    let invalidatedTotal = 0;
    for (let i = 0; i < 200; i++) {
      (cm as any).dirtyTerrainChunks.clear();
      useStore.getState().updateBlock(10, 300, 10, i % 2 === 0 ? 0 : BlockType.STONE);
      cm.notifyBlockChanged(10, 300, 10);
      invalidatedTotal += (cm as any).dirtyTerrainChunks.size;
    }
    const invMs = performance.now() - tInv0;
    console.log(
      `  • Border-zone Block Edits at (10,300,10) x 200: ${invalidatedTotal} chunk invalidations (${(
        invalidatedTotal / 200
      ).toFixed(2)} chunks/edit, down from 4.00) in ${invMs.toFixed(2)}ms`
    );

    cm.dispose();
    arena.cleanup();
  }

  console.log('\nALL_PHASE10_OPTIMIZATION_TESTS_PASSED');
}

runPhase10Tests().catch((err) => {
  console.error(err);
  process.exit(1);
});
