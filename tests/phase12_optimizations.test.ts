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
import {
  acquireTerrainAtlasTexture,
  releaseTerrainAtlasTexture,
  getTerrainAtlasRefCount,
  getActiveAtlasTexture,
} from '../src/world/TextureAtlas';
import {
  acquireSharedSmokeNoiseTexture,
  releaseSharedSmokeNoiseTexture,
  acquireSharedSmokePlaneGeometry,
  releaseSharedSmokePlaneGeometry,
  getSharedSmokeAssetStats,
} from '../src/utils/realSmokeShader';
import {
  acquireCloudNoise3D,
  releaseCloudNoise3D,
  getCloudNoiseCacheStats,
  disposeCloudNoise3D,
} from '../src/utils/cloudNoise';
import { WeatherSystem } from '../src/world/WeatherSystem';
import {
  acquireSharedCampfireAssets,
  releaseSharedCampfireAssets,
  getSharedCampfireAssetRefCount,
  disposeSharedCampfireAssets,
} from '../src/components/world/CampfireMesh3D';
import {
  acquireSharedTentAssets,
  releaseSharedTentAssets,
  getSharedTentAssetRefCount,
  disposeSharedTentAssets,
} from '../src/components/world/TentMesh3D';
import {
  acquireEnvironmentMaterials,
  releaseEnvironmentMaterials,
  getEnvironmentMaterialsRefCount,
  disposeEnvironmentMaterials,
} from '../src/environment/core/Materials';
import {
  acquireCompiledEnvironmentAssets,
  releaseCompiledEnvironmentAssets,
  getCompiledEnvironmentAssetsRefCount,
  prewarmAllEnvironmentAssets,
  disposeAllCompiledAssets,
} from '../src/environment/core/AssetFactory';
import { ensureEnvironmentRegistryInitialized } from '../src/environment/registry/AssetRegistry';
import {
  createOwnedCulledBoxShellGeometry,
  getCulledBoxShellGeometry,
  getCharacterFabricTexture,
  getCharacterProceduralCacheStats,
  disposeCharacterProceduralResourceCaches,
} from '../src/character/CharacterProceduralTextures';
import {
  getHairCardStrandTexture,
  getVoxelHairFiberTexture,
  getShavedScalpTexture,
  getVoxelHairCacheStats,
  disposeVoxelHairCaches,
} from '../src/character/VoxelHairCommons';
import {
  getCachedBoxGeometry,
  createCurvedHairRibbonGeometry,
  createBlockHairCardWrapGeometry,
  getProceduralBraidAlbedoTexture,
  getProceduralHairCacheStats,
  disposeProceduralHairCaches,
} from '../src/character/ProceduralHairSystem';
import { ChunkManager } from '../src/world/ChunkManager';
import { ModifiedBlocksIndex, packVoxelKey } from '../src/world/ModifiedBlocksIndex';
import { PerformanceProfiler } from '../src/utils/PerformanceProfiler';
import { setWorldSeed } from '../src/world/seed';
import { BlockType } from '../src/world/BlockRegistry';
import { refreshFrameMods, clearPlayerControllerCaches, getPlayerControllerCacheStats } from '../src/components/PlayerController';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function createMockWorkerFactory() {
  const createdWorkers: Array<{ terminated: boolean; onmessage: any; onerror: any }> = [];
  const factory = (): Worker => {
    const workerObj = {
      terminated: false,
      onmessage: null as any,
      onerror: null as any,
      postMessage(_msg: any) {
        // Silent noop in lifecycle test
      },
      terminate() {
        workerObj.terminated = true;
      },
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() {
        return true;
      },
    };
    createdWorkers.push(workerObj);
    return workerObj as unknown as Worker;
  };
  return { factory, createdWorkers };
}

function testSharedResourceRefcounting(): void {
  console.log('1. Testing reference-counted shared textures, geometries, and materials...');

  // TextureAtlas refcounting + premature dispose safety
  while (getTerrainAtlasRefCount() > 0) releaseTerrainAtlasTexture();
  const atlas1 = acquireTerrainAtlasTexture();
  const atlas2 = acquireTerrainAtlasTexture();
  assert(atlas1 === atlas2, 'TextureAtlas acquire returns the same shared texture');
  assert(getTerrainAtlasRefCount() === 2, 'TextureAtlas refCount increments to 2');

  let atlasDisposedCount = 0;
  atlas1.addEventListener('dispose', () => {
    atlasDisposedCount++;
  });
  releaseTerrainAtlasTexture();
  assert(getTerrainAtlasRefCount() === 1, 'TextureAtlas refCount decrements to 1');
  assert(atlasDisposedCount === 0, 'TextureAtlas NOT disposed while another consumer holds a lease');
  releaseTerrainAtlasTexture();
  assert(getTerrainAtlasRefCount() === 0, 'TextureAtlas refCount reaches 0');
  assert(atlasDisposedCount === 1, 'TextureAtlas disposes cleanly when last consumer releases');
  // Re-acquiring produces a fresh valid instance
  const atlas3 = getActiveAtlasTexture();
  assert(atlas3 !== atlas1, 'Re-creating TextureAtlas after full release allocates a fresh instance');
  acquireTerrainAtlasTexture();
  releaseTerrainAtlasTexture();

  // realSmokeShader shared plane & noise texture
  const smokeNoise1 = acquireSharedSmokeNoiseTexture();
  const smokeNoise2 = acquireSharedSmokeNoiseTexture();
  const smokePlane1 = acquireSharedSmokePlaneGeometry();
  acquireSharedSmokePlaneGeometry();
  let smokeNoiseDisposed = 0;
  let smokePlaneDisposed = 0;
  smokeNoise1.addEventListener('dispose', () => smokeNoiseDisposed++);
  smokePlane1.addEventListener('dispose', () => smokePlaneDisposed++);
  assert(smokeNoise1 === smokeNoise2, 'Smoke noise texture is shared across consumers');
  assert(getSharedSmokeAssetStats().noiseTextureRefCount === 2, 'Smoke noise refCount is 2');
  releaseSharedSmokeNoiseTexture();
  releaseSharedSmokePlaneGeometry();
  assert(smokeNoiseDisposed === 0 && smokePlaneDisposed === 0, 'Smoke assets stay alive while leased');
  releaseSharedSmokeNoiseTexture();
  releaseSharedSmokePlaneGeometry();
  assert(smokeNoiseDisposed === 1 && smokePlaneDisposed === 1, 'Smoke assets dispose cleanly at refCount 0');
  assert(
    !getSharedSmokeAssetStats().noiseTextureActive && !getSharedSmokeAssetStats().planeGeometryActive,
    'Smoke asset cache clears references after final release'
  );

  // cloudNoise3D refcounting + incremental grid release
  disposeCloudNoise3D();
  const cloud1 = acquireCloudNoise3D(8);
  const cloud2 = acquireCloudNoise3D(8);
  assert(cloud1 === cloud2, 'Cloud 3D noise texture shared at matching resolution');
  assert(getCloudNoiseCacheStats().refCount === 2, 'Cloud noise refCount is 2');
  let cloudDisposed = 0;
  cloud1.addEventListener('dispose', () => cloudDisposed++);
  releaseCloudNoise3D();
  assert(cloudDisposed === 0, 'Cloud noise stays alive at refCount 1');
  releaseCloudNoise3D();
  assert(cloudDisposed === 1 && !getCloudNoiseCacheStats().active, 'Cloud noise disposes at refCount 0');

  // WeatherSystem roof height texture refcounting
  const weather = WeatherSystem.getInstance();
  weather.disposeRoofTexture();
  const roof1 = weather.acquireRoofHeightTexture(0, 16, 0);
  const roof2 = weather.acquireRoofHeightTexture(0, 16, 0);
  assert(roof1 === roof2, 'Roof height texture is shared across leases');
  assert(weather.getRoofCacheStats().roofTextureRefCount === 2, 'Roof texture refCount is 2');
  let roofDisposed = 0;
  roof1.addEventListener('dispose', () => roofDisposed++);
  weather.releaseRoofHeightTexture();
  assert(roofDisposed === 0, 'Roof texture remains alive while refCount > 0');
  weather.releaseRoofHeightTexture();
  assert(
    roofDisposed === 1 && !weather.getRoofCacheStats().roofTextureActive,
    'Roof texture and column cache clear on final release'
  );

  // Campfire & Tent shared assets
  disposeSharedCampfireAssets();
  const cf1 = acquireSharedCampfireAssets();
  const cf2 = acquireSharedCampfireAssets();
  assert(cf1 === cf2 && getSharedCampfireAssetRefCount() === 2, 'Campfire assets refcounted');
  let cfGeoDisposed = 0;
  cf1.stonesGeo.addEventListener('dispose', () => cfGeoDisposed++);
  releaseSharedCampfireAssets();
  assert(cfGeoDisposed === 0, 'Campfire stonesGeo alive while refCount > 0');
  releaseSharedCampfireAssets();
  assert(cfGeoDisposed === 1 && getSharedCampfireAssetRefCount() === 0, 'Campfire assets disposed at refCount 0');

  disposeSharedTentAssets();
  const t1 = acquireSharedTentAssets();
  acquireSharedTentAssets();
  assert(getSharedTentAssetRefCount() === 2, 'Tent assets refcounted');
  let tGeoDisposed = 0;
  t1.canvasWallsGeo.addEventListener('dispose', () => tGeoDisposed++);
  releaseSharedTentAssets();
  assert(tGeoDisposed === 0, 'Tent geometry alive while refCount > 0');
  releaseSharedTentAssets();
  assert(tGeoDisposed === 1 && getSharedTentAssetRefCount() === 0, 'Tent assets disposed at refCount 0');

  // Environment Materials & Compiled AssetFactory assets
  disposeAllCompiledAssets();
  disposeEnvironmentMaterials();
  ensureEnvironmentRegistryInitialized();
  prewarmAllEnvironmentAssets();
  const envMats1 = acquireEnvironmentMaterials();
  acquireEnvironmentMaterials();
  acquireCompiledEnvironmentAssets();
  acquireCompiledEnvironmentAssets();
  assert(getEnvironmentMaterialsRefCount() === 2, 'Environment materials refCount is 2');
  assert(getCompiledEnvironmentAssetsRefCount() === 2, 'Compiled assets refCount is 2');
  let envMatDisposed = 0;
  envMats1.foliage_matte.addEventListener('dispose', () => envMatDisposed++);
  releaseEnvironmentMaterials();
  releaseCompiledEnvironmentAssets();
  assert(envMatDisposed === 0, 'Environment materials alive while leased');
  releaseEnvironmentMaterials();
  releaseCompiledEnvironmentAssets();
  assert(
    envMatDisposed === 1 &&
      getEnvironmentMaterialsRefCount() === 0 &&
      getCompiledEnvironmentAssetsRefCount() === 0,
    'Environment materials and compiled assets dispose cleanly at refCount 0'
  );
}

function testFirstPersonOwnershipAndCharacterLru(): void {
  console.log('2. Testing FirstPersonHand owned geometry isolation & Character/Hair bounded LRU caches...');

  disposeCharacterProceduralResourceCaches();
  const sharedBox = getCulledBoxShellGeometry(0.16, 0.48, 0.16);
  const ownedBox = createOwnedCulledBoxShellGeometry(0.16, 0.48, 0.16);
  assert(sharedBox !== ownedBox, 'createOwnedCulledBoxShellGeometry creates an isolated instance');

  let sharedDisposed = 0;
  let ownedDisposed = 0;
  sharedBox.addEventListener('dispose', () => sharedDisposed++);
  ownedBox.addEventListener('dispose', () => ownedDisposed++);

  ownedBox.dispose();
  assert(ownedDisposed === 1, 'Owned geometry disposes cleanly');
  assert(sharedDisposed === 0, 'Disposing owned FirstPersonHand geometry MUST NOT poison shared cache');

  // Eviction & bound test on CharacterProceduralTextures
  let evictedCount = 0;
  for (let i = 0; i < 150; i++) {
    const g = getCulledBoxShellGeometry(0.1 + i * 0.01, 0.2, 0.2);
    g.addEventListener('dispose', () => evictedCount++);
    const hex = `#${((0x100000 + i * 997) & 0xffffff).toString(16).padStart(6, '0')}`;
    getCharacterFabricTexture('cotton', hex, '#111111');
  }
  const cpStats = getCharacterProceduralCacheStats();
  assert(
    cpStats.geometries === cpStats.maxGeometries,
    `CharacterProceduralTextures geometry cache capped at ${cpStats.maxGeometries} (got ${cpStats.geometries})`
  );
  assert(
    cpStats.textures === cpStats.maxTextures,
    `CharacterProceduralTextures texture cache capped at ${cpStats.maxTextures} (got ${cpStats.textures})`
  );
  assert(evictedCount === 150 - cpStats.maxGeometries, 'LRU evicted character geometries were explicitly disposed');
  disposeCharacterProceduralResourceCaches();
  assert(
    getCharacterProceduralCacheStats().geometries === 0 && getCharacterProceduralCacheStats().textures === 0,
    'disposeCharacterProceduralResourceCaches clears all entries'
  );

  // VoxelHairCommons & ProceduralHairSystem bounded LRU
  disposeVoxelHairCaches();
  disposeProceduralHairCaches();
  let hairTexEvicted = 0;
  let hairGeoEvicted = 0;
  for (let i = 0; i < 140; i++) {
    const hex = `#${((0x200000 + i * 733) & 0xffffff).toString(16).padStart(6, '0')}`;
    const tex = getHairCardStrandTexture(hex, '#ffffff');
    tex.addEventListener('dispose', () => hairTexEvicted++);
    getVoxelHairFiberTexture(hex, '#eeeeee');
    getShavedScalpTexture(hex, 'shaved');
    getProceduralBraidAlbedoTexture(hex, '#dddddd', 4);

    const box = getCachedBoxGeometry(0.05 + i * 0.005, 0.1, 0.1);
    box.addEventListener('dispose', () => hairGeoEvicted++);
    createCurvedHairRibbonGeometry(0.1 + i * 0.005, 0.3, 0.04, 0.02);
    createBlockHairCardWrapGeometry(0.1 + i * 0.01, 0.1, 0.1);
  }
  const vhStats = getVoxelHairCacheStats();
  const phStats = getProceduralHairCacheStats();
  assert(vhStats.hairCardTextures === 48, `hairCardTextureCache bounded to 48 (got ${vhStats.hairCardTextures})`);
  assert(vhStats.voxelFiberTextures === 48, `voxelFiberTextureCache bounded to 48 (got ${vhStats.voxelFiberTextures})`);
  assert(vhStats.shavedScalpTextures === 48, `shavedScalpTextureCache bounded to 48 (got ${vhStats.shavedScalpTextures})`);
  assert(hairTexEvicted === 140 - 48, 'Evicted hair textures explicitly call dispose()');
  assert(hairGeoEvicted === 140 - 96, 'Evicted hair geometries explicitly call dispose()');
  disposeVoxelHairCaches();
  disposeProceduralHairCaches();
  assert(
    getVoxelHairCacheStats().hairCardTextures === 0 && getProceduralHairCacheStats().geometries === 0,
    'Full hair cache disposal resets counts to 0'
  );
}

function testWorldSwitchBoundsAndSeedInvalidation(): void {
  console.log('3. Testing ModifiedBlocksIndex world/history bounds & seed invalidation...');

  ModifiedBlocksIndex.clear();
  for (let w = 0; w < 6; w++) {
    const mods: Record<string, number> = {
      [`${w},10,${w}`]: BlockType.STONE,
    };
    ModifiedBlocksIndex.rebuildFull(`world_${w}`, mods);
  }
  const mbiAfterWorlds = ModifiedBlocksIndex.getCacheStats();
  assert(
    mbiAfterWorlds.cachedWorlds <= mbiAfterWorlds.maxCachedWorlds,
    `ModifiedBlocksIndex retained worlds (${mbiAfterWorlds.cachedWorlds}) <= MAX_CACHED_WORLDS (${mbiAfterWorlds.maxCachedWorlds})`
  );

  // Record 2600 block updates -> lastChangePrevBlock stays <= MAX_PREV_BLOCK_HISTORY (2048)
  const activeMods: Record<string, number> = {};
  for (let i = 0; i < 2600; i++) {
    activeMods[`${i},20,0`] = BlockType.STONE;
    ModifiedBlocksIndex.recordBlockUpdate('world_5', activeMods, i, 20, 0, BlockType.DIRT);
  }
  const mbiHistory = ModifiedBlocksIndex.getCacheStats();
  assert(
    mbiHistory.prevBlockHistorySize <= mbiHistory.maxPrevBlockHistory,
    `ModifiedBlocksIndex.lastChangePrevBlock (${mbiHistory.prevBlockHistorySize}) <= ${mbiHistory.maxPrevBlockHistory}`
  );
  ModifiedBlocksIndex.clear();

  // PlayerController frameMods cleanup + seed invalidation
  refreshFrameMods('test_world_cleanup', { '0,5,0': BlockType.STONE });
  assert(getPlayerControllerCacheStats().hasFrameMods, 'PlayerController holds active frameMods before cleanup');
  clearPlayerControllerCaches();
  assert(
    !getPlayerControllerCacheStats().hasFrameMods &&
      getPlayerControllerCacheStats().blockCacheSize === 0 &&
      getPlayerControllerCacheStats().heightCacheSize === 0,
    'clearPlayerControllerCaches releases frameMods and clears collision/height caches'
  );

  // Seed change listener fires cleanly
  setWorldSeed(123456);
  setWorldSeed(654321);
}

function testChunkManagerLifecycleCycles(): void {
  console.log('4. Testing 12 ChunkManager create -> simulate -> dispose cycles for zero leaks...');

  PerformanceProfiler.reset();
  const { factory, createdWorkers } = createMockWorkerFactory();
  const atlasImgWidthBefore = (getActiveAtlasTexture().image as any)?.width;
  assert(typeof atlasImgWidthBefore === 'number' && atlasImgWidthBefore > 0, 'Test canvas image dimensions active');

  let prevLeakDiagCount = 0;
  for (let cycle = 0; cycle < 12; cycle++) {
    const sceneGroup = new THREE.Group();
    const cm = new ChunkManager(sceneGroup, factory);

    // Populate chunks, water & lava cells so eviction/dispose exercises all code paths
    (cm as any).chunksByKey.set(0, {
      cx: 0,
      cz: 0,
      state: 'ready',
      version: 1,
      lod: 1,
      lastUsed: cycle,
      waterData: new Map<number, number>([[packVoxelKey(2, 64, 2), 25]]),
      lavaData: new Map<number, number>([[packVoxelKey(4, 30, 4), 15]]),
      boundingBox: new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(64, 128, 64)),
      boundingSphere: new THREE.Sphere(new THREE.Vector3(32, 64, 32), 64),
    });
    (cm as any).activeChunks.set('0,0', (cm as any).chunksByKey.get(0));
    cm.addWater(2, 64, 2, 25);
    cm.addLava(4, 30, 4, 15);

    const waterTex = (cm as any).waterMaterial.map as THREE.CanvasTexture | null;
    assert(waterTex !== null, `Cycle ${cycle}: waterMaterial.map should exist before dispose`);
    let waterTexDisposed = 0;
    waterTex!.addEventListener('dispose', () => waterTexDisposed++);

    cm.dispose();

    assert(waterTexDisposed === 1, `Cycle ${cycle}: ChunkManager.dispose() must dispose waterMaterial.map`);
    assert((cm as any).waterMaterial.map === null, `Cycle ${cycle}: waterMaterial.map cleared to null`);
    assert(getTerrainAtlasRefCount() === 0, `Cycle ${cycle}: shared TerrainAtlas refCount returns to 0 after dispose`);

    const snap = PerformanceProfiler.getSnapshot();
    assert(snap.memory.measuredEngineBuffersBytes === 0, `Cycle ${cycle}: measuredEngineBuffersBytes == 0 after dispose`);
    assert(snap.memory.resourcesByType.geometries.active === 0, `Cycle ${cycle}: active geometries == 0`);
    assert(snap.memory.resourcesByType.textures.active === 0, `Cycle ${cycle}: active textures == 0`);
    assert(snap.memory.resourcesByType.renderTargets.active === 0, `Cycle ${cycle}: active renderTargets == 0`);
    assert(snap.memory.resourcesByType.materials.active === 0, `Cycle ${cycle}: active materials == 0`);
    assert(snap.memory.resourcesByType.workers.active === 0, `Cycle ${cycle}: active workers == 0`);
    assert(snap.workers.workerCount === 0, `Cycle ${cycle}: profiler workerCount reset to 0`);
    prevLeakDiagCount = createdWorkers.length;
  }

  assert(prevLeakDiagCount > 0, 'Mock workers were spawned across cycles');
  assert(
    createdWorkers.every((w) => w.terminated && w.onmessage === null && w.onerror === null),
    'All workers terminated and had onmessage/onerror detached across 12 create/dispose cycles'
  );
  PerformanceProfiler.recordMemoryTrendSample();
  const cleanDiag = PerformanceProfiler.getMemoryLeakDiagnostics();
  assert(
    cleanDiag.status === 'CLEAN' && !cleanDiag.workerConsistency.orphanedPendingTasks,
    `Expected CLEAN leak diagnostics after 12 cycles, got ${cleanDiag.status} (${cleanDiag.warnings.join(', ')})`
  );
}

function testLeakDiagnosticsDetection(): void {
  console.log('5. Testing PerformanceProfiler.getMemoryLeakDiagnostics() leak & orphan detection...');

  PerformanceProfiler.reset();
  // 1) Clean state
  const initialDiag = PerformanceProfiler.getMemoryLeakDiagnostics();
  assert(initialDiag.status === 'CLEAN', 'Fresh reset state reports CLEAN');

  // 2) Simulated orphaned worker tasks (queued tasks > 0 with workerCount == 0)
  PerformanceProfiler.updateWorkerPoolState({
    workerCount: 0,
    busyWorkers: 0,
    idleWorkers: 0,
    queuedTasks: 5,
    resolvingTasks: 0,
    avgQueueAgeMs: 120,
    maxQueueAgeMs: 250,
  });
  const orphanDiag = PerformanceProfiler.getMemoryLeakDiagnostics();
  assert(
    orphanDiag.status === 'LEAK_SUSPECTED' &&
      orphanDiag.workerConsistency.orphanedPendingTasks &&
      orphanDiag.warnings.includes('orphaned_pending_worker_tasks'),
    'Detects orphaned pending worker tasks when workerCount is 0'
  );

  // 3) Simulated monotonic buffer growth + excessive undisposed RTs
  PerformanceProfiler.reset();
  for (let i = 1; i <= 8; i++) {
    PerformanceProfiler.setMemoryBufferBytes('leak_sim', 'chunkGeometry', i * 3 * 1024 * 1024);
    PerformanceProfiler.recordMemoryTrendSample();
  }
  PerformanceProfiler.recordResourceCreated('renderTargets', 10);
  const leakDiag = PerformanceProfiler.getMemoryLeakDiagnostics();
  assert(
    leakDiag.status === 'LEAK_SUSPECTED' &&
      leakDiag.warnings.includes('excessive_active_render_targets') &&
      leakDiag.warnings.includes('sustained_monotonic_buffer_growth') &&
      leakDiag.growthTrend.netDeltaBytes >= 21 * 1024 * 1024,
    `Detects sustained monotonic buffer growth & excessive RTs (warnings=${leakDiag.warnings.join(',')})`
  );
  PerformanceProfiler.reset();
}

function runAllPhase12Tests(): void {
  console.log('=== STORM CORE PHASE 12 MEMORY MANAGEMENT & LEAK PREVENTION SUITE ===');
  testSharedResourceRefcounting();
  testFirstPersonOwnershipAndCharacterLru();
  testWorldSwitchBoundsAndSeedInvalidation();
  testChunkManagerLifecycleCycles();
  testLeakDiagnosticsDetection();
  console.log('ALL PHASE 12 OPTIMIZATION & LIFECYCLE TESTS PASSED SUCCESSFULLY.');
}

runAllPhase12Tests();
