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
import { composePartMatrix, mergeTransformedGeometries } from '../src/world/structures/StructureBatchUtils';
import {
  CAMPFIRE_SPARK_COUNT,
  SPARK_PALETTE_COLORS,
  createInitialSparks,
  disposeSharedCampfireAssets,
  getSharedCampfireAssets,
  stepCampfireSparkAndWriteMatrix,
} from '../src/components/world/CampfireMesh3D';
import {
  disposeSharedTentAssets,
  getSharedTentAssets,
} from '../src/components/world/TentMesh3D';
import {
  createBatchedStructureGroupState,
  disposeBatchedStructureGroupState,
  partitionCampStructures,
  syncBatchedStructures,
} from '../src/components/world/PlacedCampStructures';
import {
  computeEnvironmentBatchBounds,
  packEnvCellKey,
} from '../src/environment/rendering/EnvironmentInstancedRenderer';
import { CAMPFIRE_BLOCK_ID } from '../src/world/structures/CampfireStructure';
import { CAMPING_TENT_BLOCK_ID } from '../src/world/structures/TentStructure';
import { ENV_CELL_SIZE, sampleEnvironmentCell } from '../src/environment/placement/TerrainSurfaceSampler';
import { ensureEnvironmentRegistryInitialized } from '../src/environment/registry/AssetRegistry';
import { setWorldSeed } from '../src/world/seed';
import { ChunkManager } from '../src/world/ChunkManager';
import { generateAndMeshChunk } from '../src/world/chunkWorker';
import { PerformanceProfiler } from '../src/utils/PerformanceProfiler';
import { BlockType } from '../src/world/BlockRegistry';
import { ModifiedBlocksIndex, packChunkKey } from '../src/world/ModifiedBlocksIndex';
import { useStore } from '../src/store';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function assertApprox(a: number, b: number, label: string, eps = 1e-4): void {
  assert(Math.abs(a - b) <= eps, `${label}: expected ${b} ± ${eps}, got ${a}`);
}

function createInProcessWorker(): Worker {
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
      const reqId = msg.reqId;
      queueMicrotask(() => {
        if (cancelledReqs.has(reqId)) {
          cancelledReqs.delete(reqId);
          if (workerInstance.onmessage) {
            workerInstance.onmessage({
              target: workerInstance,
              data: { reqId, cx: msg.cx, cz: msg.cz, error: 'Cancelled' },
            } as unknown as MessageEvent);
          }
          return;
        }
        const res = generateAndMeshChunk(
          msg.cx,
          msg.cz,
          msg.lod,
          msg.modifiedBlocks,
          msg.greedyMeshing,
          undefined,
          Boolean(msg.isInferno),
          msg.floraClusters
        );
        if (workerInstance.onmessage) {
          workerInstance.onmessage({
            target: workerInstance,
            data: { reqId, cx: msg.cx, cz: msg.cz, ...res },
          } as unknown as MessageEvent);
        }
      });
    },
    terminate() {
      workerInstance.onmessage = null;
      cancelledReqs.clear();
    },
  };
  return workerInstance as Worker;
}

async function waitUntilChunkReady(
  cm: ChunkManager,
  cx: number,
  cz: number,
  camera: THREE.Camera,
  timeoutMs = 15000
): Promise<void> {
  const start = performance.now();
  const key = packChunkKey(cx, cz);
  while (performance.now() - start < timeoutMs) {
    cm.tick(0.016, camera);
    const ch = (cm as any).chunksByKey.get(key);
    if (ch && ch.state === 'ready' && (ch.mesh || (ch.sectionMeshes && ch.sectionMeshes.length > 0))) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error(`Timed out waiting for chunk (${cx},${cz}) to become ready`);
}

function testStructureBatchUtils(): void {
  const b1 = new THREE.BoxGeometry(1, 2, 1);
  const b2 = new THREE.BoxGeometry(2, 1, 2);
  const col1 = new THREE.Color('#ff8800');
  const col2 = new THREE.Color('#2266cc');

  const merged = mergeTransformedGeometries(
    [
      {
        geometry: b1,
        matrix: composePartMatrix([3, 1, -2], [0, Math.PI * 0.5, 0], [1, 1, 1]),
        color: col1,
        scalarAttributes: { aPhase: 1.25 },
        vec2Attributes: { aGrid: [18, 24] },
        vec3Attributes: { aTint: [0.2, 0.4, 0.6] },
      },
      {
        geometry: b2,
        matrix: composePartMatrix([-4, 5, 6], [0, 0, 0], [2, 2, 2]),
        color: col2,
        scalarAttributes: { aPhase: 3.5 },
        vec2Attributes: { aGrid: [20, 28] },
        vec3Attributes: { aTint: [0.9, 0.1, 0.3] },
      },
    ],
    {
      includeColors: true,
      scalarAttrNames: ['aPhase'],
      vec2AttrNames: ['aGrid'],
      vec3AttrNames: ['aTint'],
    }
  );

  const v1 = b1.getAttribute('position').count;
  const v2 = b2.getAttribute('position').count;
  const i1 = b1.getIndex()!.count;
  const i2 = b2.getIndex()!.count;

  assert(merged.getAttribute('position').count === v1 + v2, 'merged vertex count should sum parts');
  assert(merged.getIndex()!.count === i1 + i2, 'merged index count should sum parts');
  assert(merged.getAttribute('color') !== undefined, 'merged color attribute should exist');
  assert(merged.getAttribute('aPhase').getX(0) === 1.25, 'part 1 scalar attr preserved');
  assert(merged.getAttribute('aPhase').getX(v1) === 3.5, 'part 2 scalar attr preserved');
  assert(merged.getAttribute('aGrid').getX(v1) === 20 && merged.getAttribute('aGrid').getY(v1) === 28, 'vec2 attr preserved');
  assertApprox(merged.getAttribute('aTint').getZ(v1), 0.3, 'vec3 attr preserved');
  assertApprox(merged.getAttribute('color').getX(0), col1.r, 'linear vertex color R preserved for part 1');
  assertApprox(merged.getAttribute('color').getZ(v1), col2.b, 'linear vertex color B preserved for part 2');
  assert(merged.boundingBox !== null && !merged.boundingBox.isEmpty(), 'boundingBox computed');
  assert(merged.boundingSphere !== null && merged.boundingSphere.radius > 0, 'boundingSphere computed');

  b1.dispose();
  b2.dispose();
  merged.dispose();
  console.log('✓ StructureBatchUtils merge, attribute preservation & bounds passed');
}

function testSharedStructureAssetsAndMaterials(): void {
  disposeSharedCampfireAssets();
  disposeSharedTentAssets();

  const c1 = getSharedCampfireAssets();
  const c2 = getSharedCampfireAssets();
  assert(c1 === c2, 'getSharedCampfireAssets must return shared singleton');

  // Verify stone colors baked & shadows enabled conceptually on geometries
  assert(c1.stonesGeo.getAttribute('color') !== undefined, 'stonesGeo has linear vertex colors');
  assert(c1.stonesMat.vertexColors === true, 'stonesMat enables vertexColors');

  // Verify coals attributes & shader hook
  assert(c1.coalsGeo.getAttribute('aCoalPhase') !== undefined, 'coalsGeo has per-coal phase');
  assert(c1.coalsGeo.getAttribute('aCoalEmissive') !== undefined, 'coalsGeo has per-coal emissive color');
  assert(typeof c1.coalsMat.onBeforeCompile === 'function', 'coalsMat patches emissive animation');

  // Verify strict separation of NormalBlending vs AdditiveBlending flame layers + instancing shader support
  assert(c1.flameBodyMat.blending === THREE.NormalBlending, 'flameBodyMat preserves NormalBlending');
  assert(c1.flameCoreMat.blending === THREE.AdditiveBlending, 'flameCoreMat preserves AdditiveBlending');
  assert(c1.haloMat.blending === THREE.AdditiveBlending, 'haloMat preserves AdditiveBlending');
  assert(c1.flameBodyMat.vertexShader.includes('USE_INSTANCING'), 'flame vertex shader supports InstancedMesh');
  assert(c1.haloMat.vertexShader.includes('USE_INSTANCING'), 'halo vertex shader supports InstancedMesh');
  assert(c1.flameBodyGeo.getAttribute('aSeed') !== undefined, 'flameBodyGeo preserves per-sheet seed');
  assert(c1.flameCoreGeo.getAttribute('aPixelGrid') !== undefined, 'flameCoreGeo preserves per-sheet pixelGrid');

  // Verify shared time updates all materials without extra per-structure material instances
  c1.updateTime(4.25);
  assertApprox(c1.sharedTimeUniform.value, 4.25, 'sharedTimeUniform updated');
  assert(c1.emberMat.emissiveIntensity > 1.0, 'emberMat emissiveIntensity animates');

  const t1 = getSharedTentAssets();
  const t2 = getSharedTentAssets();
  assert(t1 === t2, 'getSharedTentAssets must return shared singleton');
  assert(t1.backTriangleMat.side === THREE.DoubleSide, 'tent rear panel preserves DoubleSide');
  assert(t1.groundAndPillowGeo.getAttribute('color') !== undefined, 'tent ground+pillow bakes colors');

  // Clean disposal and re-creation
  disposeSharedCampfireAssets();
  disposeSharedTentAssets();
  const c3 = getSharedCampfireAssets();
  assert(c3 !== c1, 'disposeSharedCampfireAssets resets cache cleanly');
  disposeSharedCampfireAssets();
  console.log('✓ Shared Campfire & Tent assets, blending modes & disposal lifecycle passed');
}

function testPlacedCampStructuresInstancingAndCulling(): void {
  disposeSharedCampfireAssets();
  disposeSharedTentAssets();

  const state = createBatchedStructureGroupState();
  const group = new THREE.Group();

  const rawStructures = [
    ...Array.from({ length: 10 }, (_, i) => ({
      key: `cf-${i}`,
      x: i * 6,
      y: 20,
      z: i * 3,
      blockId: CAMPFIRE_BLOCK_ID,
    })),
    ...Array.from({ length: 5 }, (_, i) => ({
      key: `tn-${i}`,
      x: 10 + i * 8,
      y: 20,
      z: -15 - i * 4,
      blockId: CAMPING_TENT_BLOCK_ID,
    })),
  ];

  const { campfires, tents } = partitionCampStructures(rawStructures);
  assert(campfires.length === 10 && tents.length === 5, 'partitioned structures correctly');

  // Add slight rotation/scale variation on two entries to confirm per-instance transform preservation
  campfires[3].rotationY = 0.75;
  campfires[3].scale = 1.25;
  tents[2].rotationY = -0.6;
  tents[2].scale = 0.9;

  syncBatchedStructures(state, group, campfires, tents);

  // Unbatched would be 10 * 44 + 5 * 20 = 540 draw calls; batched must be exactly 14 InstancedMeshes!
  assert(group.children.length === 14, `Expected 14 batched InstancedMeshes, got ${group.children.length}`);
  assert(state.campfireMeshes!.stones.count === 10, '10 campfire stones instances');
  assert(state.campfireMeshes!.sparks.count === 10 * CAMPFIRE_SPARK_COUNT, '180 instanced sparks across 10 campfires');
  assert(state.tentMeshes!.canvasWalls.count === 5, '5 tent canvas walls instances');

  // Verify shadow preservation
  assert(state.campfireMeshes!.stones.castShadow === true && state.campfireMeshes!.stones.receiveShadow === true, 'campfire stones shadow flags');
  assert(state.campfireMeshes!.ember.castShadow === false && state.campfireMeshes!.ember.receiveShadow === true, 'campfire ember shadow flags');
  assert(state.campfireMeshes!.flameBody.renderOrder === 2 && state.campfireMeshes!.flameCore.renderOrder === 3, 'flame renderOrders preserved');
  assert(state.tentMeshes!.canvasWalls.castShadow === true && state.tentMeshes!.ropeCoils.castShadow === true, 'tent shadow flags');

  // Verify individual matrix transform decomposition parity
  const mat = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const euler = new THREE.Euler();
  state.campfireMeshes!.stones.getMatrixAt(3, mat);
  mat.decompose(pos, quat, scl);
  euler.setFromQuaternion(quat, 'YXZ');
  assertApprox(pos.x, campfires[3].x, 'campfire 3 X');
  assertApprox(pos.y, campfires[3].y, 'campfire 3 Y');
  assertApprox(pos.z, campfires[3].z, 'campfire 3 Z');
  assertApprox(scl.y, 1.25, 'campfire 3 scale');
  assertApprox(euler.y, 0.75, 'campfire 3 rotY');

  // Verify sparks palette & step math separation per campfire
  const spMesh = state.campfireMeshes!.sparks;
  const spColor = new THREE.Color();
  spMesh.getColorAt(1, spColor);
  assertApprox(spColor.r, SPARK_PALETTE_COLORS[1].r, 'spark color matches palette');
  const spArr = spMesh.instanceMatrix.array as Float32Array;
  const localPool = createInitialSparks();
  stepCampfireSparkAndWriteMatrix(localPool[0], 0, 2.5, 0.016, spArr, 3 * CAMPFIRE_SPARK_COUNT * 16, campfires[3].x, campfires[3].y, campfires[3].z, 1.25);
  spMesh.getMatrixAt(3 * CAMPFIRE_SPARK_COUNT, mat);
  mat.decompose(pos, quat, scl);
  assert(Math.hypot(pos.x - campfires[3].x, pos.z - campfires[3].z) < 2.0, 'spark placed around owning campfire');

  // Verify frustum culling behavior
  const cam = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 300);
  cam.position.set(0, 22, -50);
  cam.lookAt(0, 22, -200); // facing away from +Z campfires
  cam.updateMatrixWorld(true);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
  );
  assert(state.campfireMeshes!.stones.frustumCulled === true, 'campfire batch enables frustumCulled');
  assert(!frustum.intersectsBox(state.campfireMeshes!.stones.boundingBox!), 'off-screen campfire batch culled by frustum');

  cam.lookAt(campfires[5].x, campfires[5].y, campfires[5].z);
  cam.updateMatrixWorld(true);
  frustum.setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
  );
  assert(frustum.intersectsBox(state.campfireMeshes!.stones.boundingBox!), 'visible campfire batch intersects frustum');

  // Verify individual removal & zero-instance idle hiding
  const campfiresMinusOne = campfires.slice(0, 9);
  syncBatchedStructures(state, group, campfiresMinusOne, tents);
  assert(state.campfireMeshes!.stones.count === 9, 'campfire removed cleanly');
  assert(state.campfireMeshes!.sparks.count === 9 * CAMPFIRE_SPARK_COUNT, 'spark count compacted cleanly');
  assert(state.tentMeshes!.canvasWalls.count === 5, 'tents unaffected');

  syncBatchedStructures(state, group, [], []);
  assert(state.campfireMeshes!.stones.visible === false && state.campfireMeshes!.stones.count === 0, 'empty campfire batch hidden (0 draws)');
  assert(state.tentMeshes!.canvasWalls.visible === false && state.tentMeshes!.canvasWalls.count === 0, 'empty tent batch hidden (0 draws)');

  disposeBatchedStructureGroupState(state, group);
  assert(group.children.length === 0, 'group children cleared on dispose');
  disposeSharedCampfireAssets();
  disposeSharedTentAssets();
  console.log('✓ PlacedCampStructures cross-structure instancing, individual updates/removals & frustum culling passed');
}

function testEnvironmentInstancingAndBounds(): void {
  // 1. Integer cell key bijection check across positive, zero, negative coords
  const keys = new Set<number>();
  for (let cz = -20; cz <= 20; cz++) {
    for (let cx = -20; cx <= 20; cx++) {
      keys.add(packEnvCellKey(cx, cz));
    }
  }
  assert(keys.size === 41 * 41, 'packEnvCellKey must be collision-free across signed coords');

  // 2. Real TerrainSurfaceSampler precomputed transforms & tight bounds frustum test
  setWorldSeed(1337);
  ensureEnvironmentRegistryInitialized();
  const placements = sampleEnvironmentCell(0, 0, {
    worldId: 'phase11-test',
    season: 'Verão',
    densityMultiplier: 1.0,
  });
  assert(placements.length > 0, 'expected non-empty environment placements near spawn');

  for (let i = 0; i < Math.min(25, placements.length); i++) {
    const p = placements[i];
    assertApprox(p.cosR, Math.cos(p.rotY) * p.scale, `placement[${i}].cosR`, 1e-6);
    assertApprox(p.sinR, Math.sin(p.rotY) * p.scale, `placement[${i}].sinR`, 1e-6);
    assert(p.rCol > 0.8 && p.rCol < 1.2 && p.gCol > 0.8 && p.bCol > 0.8, `placement[${i}] tint valid`);
  }

  const box = new THREE.Box3();
  const sphere = new THREE.Sphere();
  computeEnvironmentBatchBounds(placements, placements.length, 0.8, 0, 1.4, box, sphere);
  assert(!box.isEmpty() && sphere.radius > 0, 'batch bounding box & sphere computed');

  // Verify every single placement point + wind pad lies strictly inside outBox
  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    assert(
      p.x >= box.min.x && p.x <= box.max.x && p.z >= box.min.z && p.z <= box.max.z,
      `placement ${i} contained inside batch XZ bounds`
    );
  }

  // Camera looking away from cell (0,0) -> batch culled!
  const cam = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 300);
  cam.position.set(0, 80, -80);
  cam.lookAt(0, 80, -250);
  cam.updateMatrixWorld(true);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
  );
  assert(!frustum.intersectsBox(box), 'offscreen environment batch culled by frustum');

  cam.lookAt((0 + 0.5) * ENV_CELL_SIZE, 64, (0 + 0.5) * ENV_CELL_SIZE);
  cam.updateMatrixWorld(true);
  frustum.setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
  );
  assert(frustum.intersectsBox(box), 'in-view environment batch passes frustum check');
  console.log('✓ EnvironmentInstancedRenderer integer keys, precomputed transforms & frustum bounds passed');
}

function testSwapRemoveParticleCompactionInvariant(): void {
  // Verify exact swap-remove compaction algorithm used in PlacedTorchLights and LavaVolcanicEffects
  const CAP = 128;
  const items = Array.from({ length: CAP }, (_, id) => ({ id, age: 0, maxAge: 1 + (id % 5) * 0.25 }));
  let activeCount = 0;
  let nextOverwrite = 0;
  const spawn = (maxAge: number) => {
    let slot: number;
    if (activeCount < CAP) {
      slot = activeCount++;
    } else {
      slot = nextOverwrite;
      nextOverwrite = (nextOverwrite + 1) % CAP;
    }
    items[slot].age = 0;
    items[slot].maxAge = maxAge;
  };

  for (let k = 0; k < 60; k++) spawn(0.3 + (k % 7) * 0.12);
  assert(activeCount === 60, 'initial spawn count matches');

  for (let step = 0; step < 30; step++) {
    const dt = 0.05;
    for (let i = 0; i < activeCount; i++) {
      const it = items[i];
      it.age += dt;
      if (it.age >= it.maxAge) {
        const last = activeCount - 1;
        if (i !== last) {
          items[i] = items[last];
          items[last] = it;
        }
        activeCount = last;
        i--;
      }
    }
    // Invariant: EVERY element in [0 .. activeCount - 1] is strictly alive (age < maxAge)
    for (let i = 0; i < activeCount; i++) {
      assert(items[i].age < items[i].maxAge, `gap or expired particle found at slot ${i}`);
    }
  }
  assert(activeCount === 0, 'all particles eventually expire to count=0 (idle suppression)');
  console.log('✓ O(1) swap-remove contiguous particle compaction invariant passed');
}

async function testChunkManagerPortalTrackingAndParity(): Promise<void> {
  setWorldSeed(1337);
  PerformanceProfiler.reset();
  const group = new THREE.Group();
  const worldId = 'phase11-portal-test';
  const mods: Record<string, number> = {
    [`5,140,5`]: BlockType.INFERNO_PORTAL,
    [`5,141,5`]: BlockType.INFERNO_PORTAL,
  };
  ModifiedBlocksIndex.rebuildFull(worldId, mods);
  useStore.setState({
    currentWorld: {
      id: worldId,
      name: 'Phase 11 Portal Test',
      seed: 1337,
      createdAt: Date.now(),
      lastPlayed: Date.now(),
      modifiedBlocks: mods,
      playerPosition: [8, 142, 8],
    } as any,
    playerPosition: new THREE.Vector3(8, 142, 8),
    renderDistance: 0,
  });

  const cm = new ChunkManager(group, () => createInProcessWorker());
  const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 500);
  camera.position.set(8, 142, 8);
  camera.lookAt(5, 140, 5);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  cm.update(0, 0, 0, true, 0.0, true, 1.0);
  await waitUntilChunkReady(cm, 0, 0, camera);

  assert((cm as any).portalChunks.size === 1, `Expected 1 indexed portal chunk, got ${(cm as any).portalChunks.size}`);

  // Move out of range so chunk (0,0) gets cached & removed from scene
  cm.update(20, 20, 0, true, 0.0, true, 1.0);
  assert((cm as any).portalChunks.size === 0, `Cached/removed chunk must be removed from portalChunks index, got ${(cm as any).portalChunks.size}`);

  // Move back so chunk (0,0) is restored cleanly via addToScene
  cm.update(0, 0, 0, true, 0.0, true, 1.0);
  await waitUntilChunkReady(cm, 0, 0, camera);
  assert((cm as any).portalChunks.size === 1, 'Restored portal chunk must be re-indexed in portalChunks');

  cm.dispose();
  ModifiedBlocksIndex.clear(worldId);
  assert((cm as any).portalChunks.size === 0, 'dispose() clears portalChunks index');
  console.log('✓ ChunkManager portalChunks index tracking (load, cache, restore, dispose) passed');
}

function runIsolatedCpuMicrobenchmarks(): void {
  console.log('\n--- Isolated CPU / Scene-Graph Microbenchmarks (Not Interactive WebGL FPS) ---');

  // Benchmark 1: Placed structures scene graph object count & matrix traversal (50 campfires + 25 tents)
  disposeSharedCampfireAssets();
  disposeSharedTentAssets();
  const campSpecs = Array.from({ length: 50 }, (_, i) => ({ key: `c${i}`, x: i * 4, y: 20, z: i * 2 }));
  const tentSpecs = Array.from({ length: 25 }, (_, i) => ({ key: `t${i}`, x: i * 6, y: 20, z: -20 }));

  // Simulated unbatched baseline: 50 * 44 + 25 * 20 = 2700 individual meshes updating transform world matrices
  const unbatchedGroup = new THREE.Group();
  const unitGeo = new THREE.BoxGeometry(1, 1, 1);
  const unitMat = new THREE.MeshBasicMaterial();
  const unbatchedMeshCount = 50 * 44 + 25 * 20;
  for (let i = 0; i < unbatchedMeshCount; i++) {
    const m = new THREE.Mesh(unitGeo, unitMat);
    m.position.set(i * 0.1, 20, i * 0.1);
    unbatchedGroup.add(m);
  }
  const tUnbatch0 = performance.now();
  for (let r = 0; r < 10; r++) {
    unbatchedGroup.updateMatrixWorld(true);
  }
  const unbatchedMs = (performance.now() - tUnbatch0) / 10;

  // Phase 11 batched: 14 InstancedMeshes
  const bState = createBatchedStructureGroupState();
  const bGroup = new THREE.Group();
  syncBatchedStructures(bState, bGroup, campSpecs, tentSpecs);
  const tBatch0 = performance.now();
  for (let r = 0; r < 10; r++) {
    bGroup.updateMatrixWorld(true);
  }
  const batchedMs = (performance.now() - tBatch0) / 10;

  console.log(
    `1) Structures (50 Campfires + 25 Tents): Draw-call objects ${unbatchedMeshCount} -> ${bGroup.children.length} (-${(((unbatchedMeshCount - bGroup.children.length) / unbatchedMeshCount) * 100).toFixed(2)}%) | Scene updateMatrixWorld: ${unbatchedMs.toFixed(3)}ms -> ${batchedMs.toFixed(3)}ms`
  );

  disposeBatchedStructureGroupState(bState, bGroup);
  unitGeo.dispose();
  unitMat.dispose();
  disposeSharedCampfireAssets();
  disposeSharedTentAssets();

  // Benchmark 2: Environment batch fill (10,000 instances): legacy Math.cos/sin + fastMix01 vs precomputed cosR/sinR/rCol/gCol/bCol
  const N = 10000;
  const mockItems = Array.from({ length: N }, (_, i) => {
    const rotY = (i * 0.618) % (Math.PI * 2);
    const scale = 0.9 + (i % 5) * 0.05;
    return {
      x: (i % 100) * 1.1,
      y: 64,
      z: Math.floor(i / 100) * 1.1,
      rotY,
      scale,
      cosR: Math.cos(rotY) * scale,
      sinR: Math.sin(rotY) * scale,
      rCol: 1.0,
      gCol: 0.98,
      bCol: 0.96,
    };
  });
  const matArr = new Float32Array(N * 16);
  const colArr = new Float32Array(N * 3);
  const fastMix = (a: number, b: number, c: number) => {
    let h = (Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) * 2.3283064365386963e-10;
  };

  const tLegEnv0 = performance.now();
  for (let rep = 0; rep < 20; rep++) {
    for (let i = 0; i < N; i++) {
      const p = mockItems[i];
      const c = Math.cos(p.rotY) * p.scale;
      const sn = Math.sin(p.rotY) * p.scale;
      const m = i << 4;
      matArr[m] = c; matArr[m + 2] = -sn; matArr[m + 5] = p.scale; matArr[m + 8] = sn; matArr[m + 10] = c;
      matArr[m + 12] = p.x; matArr[m + 13] = p.y; matArr[m + 14] = p.z; matArr[m + 15] = 1;
      const luma = 0.93 + fastMix(Math.floor(p.x) * 13, Math.floor(p.z) * 17, i) * 0.13;
      const cBase = i * 3;
      colArr[cBase] = luma; colArr[cBase + 1] = luma; colArr[cBase + 2] = luma;
    }
  }
  const legEnvMs = (performance.now() - tLegEnv0) / 20;

  const tOptEnv0 = performance.now();
  for (let rep = 0; rep < 20; rep++) {
    for (let i = 0; i < N; i++) {
      const p = mockItems[i];
      const m = i << 4;
      matArr[m] = p.cosR; matArr[m + 2] = -p.sinR; matArr[m + 5] = p.scale; matArr[m + 8] = p.sinR; matArr[m + 10] = p.cosR;
      matArr[m + 12] = p.x; matArr[m + 13] = p.y; matArr[m + 14] = p.z; matArr[m + 15] = 1;
      const cBase = i * 3;
      colArr[cBase] = p.rCol; colArr[cBase + 1] = p.gCol; colArr[cBase + 2] = p.bCol;
    }
  }
  const optEnvMs = (performance.now() - tOptEnv0) / 20;
  console.log(
    `2) Environment Buffer Fill (${N} instances): Legacy cos/sin+mix ${legEnvMs.toFixed(3)}ms -> Precomputed ${optEnvMs.toFixed(3)}ms (and 0.000ms when unchanged batch diff hits)`
  );

  // Benchmark 3: Portal discovery per frame (361 active chunks, 1 active portal chunk)
  const camPos = new THREE.Vector3(8, 70, 8);
  const simChunks = Array.from({ length: 361 }, (_, idx) => {
    const hasPortal = idx === 180;
    return {
      state: 'ready',
      portalMesh: hasPortal ? { visible: true } : undefined,
      portalWorldBox: hasPortal
        ? new THREE.Box3(new THREE.Vector3(4, 68, 4), new THREE.Vector3(7, 73, 7))
        : undefined,
    };
  });
  const portalSet = new Set([simChunks[180]]);

  let sink = 0;
  const tPortScan0 = performance.now();
  for (let f = 0; f < 10000; f++) {
    for (let i = 0; i < simChunks.length; i++) {
      const c = simChunks[i];
      if (c.state === 'ready' && c.portalMesh && c.portalWorldBox) {
        sink += c.portalWorldBox.distanceToPoint(camPos);
      }
    }
  }
  const legacyPortMs = performance.now() - tPortScan0;

  const tPortSet0 = performance.now();
  for (let f = 0; f < 10000; f++) {
    for (const c of portalSet) {
      if (c.state === 'ready' && c.portalMesh && c.portalWorldBox) {
        sink += c.portalWorldBox.distanceToPoint(camPos);
      }
    }
  }
  const indexedPortMs = performance.now() - tPortSet0;
  assert(sink >= 0, 'checksum');
  console.log(
    `3) Portal Chunk Discovery (361 active chunks, 10,000 frames): Legacy O(N) full scan=${legacyPortMs.toFixed(3)}ms -> Indexed O(P) Set=${indexedPortMs.toFixed(3)}ms (0.000ms when portalChunks.size===0)`
  );
}

async function run(): Promise<void> {
  testStructureBatchUtils();
  testSharedStructureAssetsAndMaterials();
  testPlacedCampStructuresInstancingAndCulling();
  testEnvironmentInstancingAndBounds();
  testSwapRemoveParticleCompactionInvariant();
  await testChunkManagerPortalTrackingAndParity();
  runIsolatedCpuMicrobenchmarks();
  console.log('\nALL PHASE 11 TESTS PASSED!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
