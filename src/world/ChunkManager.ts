import * as THREE from 'three';
import { CONFIG } from '../config';
import ChunkWorker from './chunkWorker?worker';
import { WaterSimulator, LavaSimulator } from './WaterSimulator';
import { EngineRuntimeBridge } from '../engine/EngineRuntimeBridge';
import { createTorchGeometry } from './atlas/SpecialBlockGeometries';
import { 
  acquireTerrainAtlasTexture,
  releaseTerrainAtlasTexture,
  getActiveAtlasTexture, 
  setAtlasTileCustomTexture,
  allocateDedicatedBlockTile,
  getDynamicBlockTilesMap
} from './TextureAtlas';
import {
  MIN_WORLD_Y,
  getBedrockZeroInternalY,
} from './procedural';
import { getWorldSeed, setWorldSeed } from './seed';
import {
  getWorldGenerationConfig,
  setWorldGenerationConfig,
} from './WorldSettings';
import {
  WorldPersistenceManager,
  extractLockedWorldGenerationConfig,
} from './WorldPersistenceManager';
import { getSerializedCustomModelsMap, loadAllCustomBlocks } from './StormCoreCreatorManager';
import { VegetationRenderRegistry } from './renderables/VegetationRenderRegistry';
import {
  VolumetricFogSystem,
  computeAdaptiveFogHorizonBounds,
} from './VolumetricFogSystem';
import { GlobalClimateManager } from './climate/GlobalClimateManager';
import { isLavaBlock, isWaterBlock } from './BlockRegistry';
import type { PortalActivationResult } from './PortalSystem';
import {
  ModifiedBlocksIndex,
  markDirtySubChunksForBlockChangeInto,
  packChunkKey,
  packVoxelKey,
  resolveBlockChangeBorderMargin,
} from './ModifiedBlocksIndex';
import {
  VoxelGeometryRenderer,
  TerrainMaterialRenderer,
  WaterRenderer,
} from './shaders/TerrainSurfaceShaders';
import { PerformanceProfiler } from '../utils/PerformanceProfiler';
import { AdaptivePerformanceManager } from '../utils/AdaptivePerformanceManager';
import {
  buildHorizonRenderGrid,
  resolveSpanChunksForLod,
} from './lodSystem';
import {
  ChunkTask,
  compareChunkTaskSortPriority,
  ChunkSectionMesh,
  ChunkState,
  ResolvedChunk,
} from './chunks/ChunkTypes';
import {
  CHUNK_FADE_DURATION_MS,
  CHUNK_FADE_ALPHAS,
  SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS,
  setupAtmosphericFog,
} from './chunks/ChunkAtmosphereBridge';
import {
  createWaterTexture,
  getFluidPoolBytes,
  shrinkFluidScratchBuffers,
  fillWaterGeometryBuffers,
  fillLavaGeometryBuffers,
  applyWaterGeometryUpdate,
  applyLavaGeometryUpdate,
} from './chunks/FluidMeshBuilder';
import { ChunkOcclusionCuller } from './chunks/ChunkOcclusionCuller';
import { PortalViewRenderer } from './chunks/PortalViewRenderer';




export class ChunkManager {
  private group: THREE.Group;
  private workers: Worker[] = [];
  private idleWorkers: Worker[] = [];
  private workerInitTimer: ReturnType<typeof setTimeout> | null = null;
  private activeChunks = new Map<string, ChunkState>();
  private chunksByKey = new Map<number, ChunkState>();
  private activeChunkList: ChunkState[] = [];
  private requestQueue: ChunkTask[] = [];
  private resolveQueue: ResolvedChunk[] = [];
  private reqCallbacks = new Map<number, (data: any) => void>();
  private reqWorkers = new Map<number, Worker>();
  private reqIdCounter = 0;
  
  private lastUpdateCx: number | null = null;
  private lastUpdateCz: number | null = null;
  private lastRenderDist: number | null = null;
  private lastHorizonDist: number | null = null;
  private lastDistantVeg: number | null = null;
  private lastDistantLodScale: number | null = null;
  private lastGreedyMeshing: boolean | null = null;
  private lastLodFactor: number | null = null;
  private lastVegetationEnabled: boolean | null = null;
  
  private atlasTexture: THREE.CanvasTexture;
  private material: THREE.MeshLambertMaterial;
  private fadeMaterials: THREE.MeshLambertMaterial[] = [];
  private fadingChunks = new Set<ChunkState>();
  private torchMaterial: THREE.MeshLambertMaterial;
  private torchGeometry: THREE.BufferGeometry;
  
  private waterSimulator: WaterSimulator;
  private lavaSimulator: LavaSimulator;
  private waterMaterial: THREE.MeshLambertMaterial;
  private portalViewRenderer: PortalViewRenderer;
  private crystalMaterial: THREE.MeshLambertMaterial;
  private waterSimAccumulator = 0;
  private lavaSimAccumulator = 0;
  private isInfernoRealm = false;
  private forceInfernoPreload = false;
  private preloadTargetChunk: { cx: number; cz: number } | null = null;

  // Opposite-realm preview chunk cache for portals
  private oppositeRealmChunks = new Map<string, ChunkState>();

  // Active tracking sets to avoid scanning all chunks every frame
  private activeWaterChunks = new Set<ChunkState>();
  private dirtyWaterChunks = new Set<ChunkState>();
  private activeLavaChunks = new Set<ChunkState>();
  private dirtyLavaChunks = new Set<ChunkState>();
  private dirtyTerrainChunks = new Set<ChunkState>();
  private portalChunks = new Set<ChunkState>();
  private readonly touchedChunkKeysScratch = new Set<number>();
  private lastFluidPoolBytesReported = 0;
  private readonly recordDirtySubChunk = (
    cx: number,
    cz: number,
    subKeyPacked: number,
    minWy: number,
    maxWy: number
  ): void => {
    const chunk = this.chunksByKey.get(packChunkKey(cx, cz));
    if (!chunk) return;
    if (!chunk.dirtySubChunks) chunk.dirtySubChunks = new Set<number>();
    chunk.dirtySubChunks.add(subKeyPacked);
    chunk.dirtyMinY = chunk.dirtyMinY !== undefined ? Math.min(chunk.dirtyMinY, minWy) : minWy;
    chunk.dirtyMaxY = chunk.dirtyMaxY !== undefined ? Math.max(chunk.dirtyMaxY, maxWy) : maxWy;
  };

  private culler = new ChunkOcclusionCuller();
  private torchDummy = new THREE.Object3D();

  // Performance telemetry counters
  private frameCount = 0;
  private frameTimeAcc = 0;
  private rebuildCountThisSec = 0;
  private totalChunkBufferBytes = 0;
  private lod1BufferBytes = 0;
  private lod2BufferBytes = 0;
  private lod4BufferBytes = 0;
  private horizonBufferBytes = 0;
  private unsubscribeHydration?: () => void;
  private climateModifiedBlocks: Record<string, number> = {};
  private climateModifiedCount = 0;
  private workerStatsPayload = {
    workerCount: 0,
    idleWorkers: 0,
    busyWorkers: 0,
    queuedTasks: 0,
    resolvingTasks: 0,
    avgQueueAgeMs: 0,
    maxQueueAgeMs: 0,
  };

  public metrics = {
    fps: 60,
    frameTime: 16.6,
    drawCalls: 0,
    visibleChunks: 0,
    loadedChunks: 0,
    cachedChunks: 0,
    queuedChunks: 0,
    generatingChunks: 0,
    activeWaterChunks: 0,
    dirtyWaterChunks: 0,
    dirtyTerrainChunks: 0,
    terrainMeshCount: 0,
    naturalWaterMeshCount: 0,
    dynamicWaterMeshCount: 0,
    torchMeshCount: 0,
    geometryRebuildsPerSec: 0,
    waterUpdateMs: 0,
    meshRebuildMs: 0,
    chunkProcessingMs: 0,
    playerCx: 0,
    playerCz: 0,
    rendered: 0,
    queued: 0,
    generating: 0,
    greedyMeshing: true,
    lodFactor: 0.5,
    lod1Chunks: 0,
    lod2Chunks: 0,
    lod4Chunks: 0,
    lod8Chunks: 0,
    lod16Chunks: 0,
    lod32Chunks: 0,
    lod64Chunks: 0,
    horizonChunks: 0,
    horizonDistance: 44,
    memoryBreakdownBytes: {
      lod1: 0,
      lod2: 0,
      lod4: 0,
      horizon: 0,
    },
    distanceFog: true,
    fogIntensity: 0.8,
  };

  constructor(group: THREE.Group, workerFactory?: () => Worker) {
    this.group = group;
    this.isInfernoRealm = EngineRuntimeBridge.getPlayerPosition().y < getBedrockZeroInternalY();
    
    // Shared high-performance Lambert materials with Storm Core Texture Atlas
    // (Lambertian diffuse + vertex color AO + shadow mapping reduces fragment shader ALU cost by ~70% vs GGX PBR)
    this.atlasTexture = acquireTerrainAtlasTexture();
    this.material = new THREE.MeshLambertMaterial({
      map: this.atlasTexture,
      vertexColors: true,
      alphaTest: 0.5,
      side: THREE.FrontSide,
      shadowSide: THREE.FrontSide,
      fog: false,
    });
    this.material.defines = { USE_GREEDY_ATLAS: '' };
    setupAtmosphericFog(this.material, 1.0, 'storm-terrain-lambert-v1');

    // Quantized IGN fade-in material steps sharing the exact same compiled WebGL shader program
    for (let f = 0; f < CHUNK_FADE_ALPHAS.length; f++) {
      const fMat = new THREE.MeshLambertMaterial({
        map: this.atlasTexture,
        vertexColors: true,
        alphaTest: 0.5,
        side: THREE.FrontSide,
        shadowSide: THREE.FrontSide,
        fog: false,
      });
      fMat.defines = { USE_GREEDY_ATLAS: '' };
      setupAtmosphericFog(fMat, CHUNK_FADE_ALPHAS[f], 'storm-terrain-lambert-v1');
      this.fadeMaterials.push(fMat);
    }
    
    // Handcrafted realistic torch geometry (carved wood shaft + iron sconce + ember coal + radiant flame)
    this.torchGeometry = createTorchGeometry();
    this.torchMaterial = new THREE.MeshLambertMaterial({
      map: this.atlasTexture,
      vertexColors: true,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      fog: false,
    });
    setupAtmosphericFog(this.torchMaterial);
    
    this.waterMaterial = new THREE.MeshLambertMaterial({ 
        color: 0xffffff,
        map: createWaterTexture(),
        transparent: true, 
        opacity: 1.0, 
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
    });
    this.waterMaterial.defines = { USE_WATER_SHADER: '' };
    setupAtmosphericFog(this.waterMaterial);

    const atlasImg = this.atlasTexture.image as { width?: number; height?: number } | undefined;
    if (atlasImg?.width && atlasImg?.height) {
      PerformanceProfiler.recordResourceCreated('textures', 1);
    }
    this.portalViewRenderer = new PortalViewRenderer(this.group, this.isInfernoRealm);

    // Translucent, softly glowing material for Abyssal Crystals (single pastel/neon color + 3D gradient)
    this.crystalMaterial = new THREE.MeshLambertMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    this.crystalMaterial.defines = { USE_CRYSTAL_SHADER: '' };
    setupAtmosphericFog(this.crystalMaterial);

    this.waterSimulator = new WaterSimulator(
        (x, y, z, voxelKey) => {
            const world = EngineRuntimeBridge.getCurrentWorld();
            if (world) {
                return ModifiedBlocksIndex.getBlockValueFast(world.id, world.modifiedBlocks, x, y, z, voxelKey);
            }
            return undefined;
        },
        (x, y, z, layers, voxelKey, chunkKey) => {
            const cKey = chunkKey !== undefined ? chunkKey : packChunkKey(x >> 6, z >> 6);
            const chunk = this.chunksByKey.get(cKey);
            if (chunk) {
                if (!chunk.waterData) chunk.waterData = new Map();
                const localKey = voxelKey !== undefined ? voxelKey : packVoxelKey(x, y, z);
                const prevLayers = chunk.waterData.get(localKey) ?? 0;
                // Only mark dirty if layer count actually changed by >= 1 or was removed
                if (Math.abs(prevLayers - layers) >= 1 || (layers <= 0 && prevLayers > 0)) {
                    if (layers <= 0) {
                        chunk.waterData.delete(localKey);
                        if (chunk.waterData.size === 0) {
                            this.activeWaterChunks.delete(chunk);
                        }
                    } else {
                        chunk.waterData.set(localKey, layers);
                        this.activeWaterChunks.add(chunk);
                    }
                    chunk.waterDirty = true;
                    this.dirtyWaterChunks.add(chunk);
                }
            }
        }
    );

    this.lavaSimulator = new LavaSimulator(
        (x, y, z, voxelKey) => {
            const world = EngineRuntimeBridge.getCurrentWorld();
            if (world) {
                return ModifiedBlocksIndex.getBlockValueFast(world.id, world.modifiedBlocks, x, y, z, voxelKey);
            }
            return undefined;
        },
        (x, y, z, layers, voxelKey, chunkKey) => {
            const cKey = chunkKey !== undefined ? chunkKey : packChunkKey(x >> 6, z >> 6);
            const chunk = this.chunksByKey.get(cKey);
            if (chunk) {
                if (!chunk.lavaData) chunk.lavaData = new Map();
                const localKey = voxelKey !== undefined ? voxelKey : packVoxelKey(x, y, z);
                const prevLayers = chunk.lavaData.get(localKey) ?? 0;
                if (Math.abs(prevLayers - layers) >= 1 || (layers <= 0 && prevLayers > 0)) {
                    if (layers <= 0) {
                        chunk.lavaData.delete(localKey);
                        if (chunk.lavaData.size === 0) {
                            this.activeLavaChunks.delete(chunk);
                        }
                    } else {
                        chunk.lavaData.set(localKey, layers);
                        this.activeLavaChunks.add(chunk);
                    }
                    chunk.lavaDirty = true;
                    this.dirtyLavaChunks.add(chunk);
                }
            }
        }
    );

    // Register any existing sponges or sources from current world
    const currentWorld = EngineRuntimeBridge.getCurrentWorld();
    if (currentWorld?.modifiedBlocks) {
        const mods = currentWorld.modifiedBlocks;
        for (const key in mods) {
            const type = mods[key];
            const c1 = key.indexOf(',');
            const c2 = c1 !== -1 ? key.indexOf(',', c1 + 1) : -1;
            if (c1 === -1 || c2 === -1) continue;
            const x = parseInt(key.slice(0, c1), 10);
            const y = parseInt(key.slice(c1 + 1, c2), 10);
            const z = parseInt(key.slice(c2 + 1), 10);
            if (type === 7 || isWaterBlock(type)) {
                this.waterSimulator.notifyBlockChanged(x, y, z);
            } else if (isLavaBlock(type)) {
                this.lavaSimulator.addLava(x, y, z, 15, true);
                this.lavaSimulator.notifyBlockChanged(x, y, z);
            } else if (type === 8) {
                this.waterSimulator.addSponge(x, y, z);
                this.lavaSimulator.addSponge(x, y, z);
            }
        }
    }
    
    // Sync active world seed & immutable generation config
    const activeSeed = currentWorld?.seed !== undefined ? currentWorld.seed : getWorldSeed();
    const activeGenConfig = extractLockedWorldGenerationConfig(currentWorld);
    setWorldGenerationConfig(activeGenConfig);
    setWorldSeed(activeSeed);

    if (currentWorld?.id) {
      WorldPersistenceManager.activateWorld(currentWorld.id).catch(() => {});
      const climateMgr = GlobalClimateManager.getInstance();
      climateMgr.initializeForWorld(currentWorld.id);
      climateMgr.registerWorldBlockCallbacks(
        this.applyClimateBlockMutations.bind(this),
        (x, y, z) => {
          const w = EngineRuntimeBridge.getCurrentWorld();
          return !!(w && ModifiedBlocksIndex.getBlockValueFast(w.id, w.modifiedBlocks, x, y, z) !== undefined);
        }
      );
      climateMgr.reapplyPersistedClimateBlocksToWorld(this.applyClimateBlockMutations.bind(this));
    }

    this.unsubscribeHydration = WorldPersistenceManager.onHydrated(() => {
      // When IndexedDB finishes hydrating persisted chunks for this world,
      // only mark already-built Overworld LOD 1 chunks dirty (queued chunks automatically pick up persisted data in processQueue).
      if (this.isInfernoRealm) return;
      for (const [, chunk] of this.activeChunks.entries()) {
        if (
          chunk.lod === 1 &&
          (chunk.state === 'ready' || chunk.state === 'generating') &&
          WorldPersistenceManager.getPersistedChunk(chunk.cx, chunk.cz)
        ) {
          if (chunk.state === 'generating') {
            chunk.terrainDirty = true;
          } else {
            this.markTerrainDirty(chunk.cx, chunk.cz);
          }
        }
      }
    });

    // Init workers pool (spawn worker 0 synchronously; stagger extra HTTP workers so browser caches the bundle in 1 request)
    const initOneWorker = () => {
      const worker = workerFactory ? workerFactory() : new ChunkWorker();
      worker.onmessage = this.handleWorkerMessage.bind(this);
      worker.onerror = (err) => {
        console.warn('Chunk worker error, recovering worker:', err);
        if (!this.idleWorkers.includes(worker)) {
          this.idleWorkers.push(worker);
        }
        this.metrics.generating = Math.max(0, this.metrics.generating - 1);
        this.processQueue();
      };
      // Send seed & world generation config initialization to worker
      worker.postMessage({ type: 'setSeed', seed: activeSeed, worldGenConfig: activeGenConfig });
      worker.postMessage({ type: 'setBlockTiles', blockTiles: getDynamicBlockTilesMap() });
      const customModels = getSerializedCustomModelsMap();
      worker.postMessage({ type: 'setCustomModels', models: customModels });
      const vegDefs = VegetationRenderRegistry.getWorkerSerializableDefinitions();
      worker.postMessage({ type: 'setVegetationDefinitions', definitions: vegDefs });
      this.workers.push(worker);
      this.idleWorkers.push(worker);
    };

    initOneWorker();
    if (workerFactory || CONFIG.MAX_WORKERS <= 1) {
      for (let i = 1; i < CONFIG.MAX_WORKERS; i++) {
        initOneWorker();
      }
    } else {
      this.workerInitTimer = setTimeout(() => {
        this.workerInitTimer = null;
        for (let i = 1; i < CONFIG.MAX_WORKERS; i++) {
          initOneWorker();
        }
        PerformanceProfiler.recordResourceCreated('workers', CONFIG.MAX_WORKERS - 1);
        this.syncWorkerAndMemoryMetrics();
        this.processQueue();
      }, 350);
    }
    PerformanceProfiler.recordResourceCreated('materials', 7);
    PerformanceProfiler.recordResourceCreated('workers', this.workers.length);
    this.syncWorkerAndMemoryMetrics();
  }

  private pushTaskToQueue(task: ChunkTask): void {
    if (task.enqueuedAt === undefined) {
      task.enqueuedAt = performance.now();
    }
    this.requestQueue.push(task);
  }

  private adjustChunkTierBytes(lod: number, delta: number): void {
    if (delta === 0) return;
    if (lod >= 8) {
      this.horizonBufferBytes = Math.max(0, this.horizonBufferBytes + delta);
    } else if (lod === 4) {
      this.lod4BufferBytes = Math.max(0, this.lod4BufferBytes + delta);
    } else if (lod === 2) {
      this.lod2BufferBytes = Math.max(0, this.lod2BufferBytes + delta);
    } else {
      this.lod1BufferBytes = Math.max(0, this.lod1BufferBytes + delta);
    }
    this.totalChunkBufferBytes =
      this.lod1BufferBytes +
      this.lod2BufferBytes +
      this.lod4BufferBytes +
      this.horizonBufferBytes;
    this.metrics.memoryBreakdownBytes.lod1 = this.lod1BufferBytes;
    this.metrics.memoryBreakdownBytes.lod2 = this.lod2BufferBytes;
    this.metrics.memoryBreakdownBytes.lod4 = this.lod4BufferBytes;
    this.metrics.memoryBreakdownBytes.horizon = this.horizonBufferBytes;
    this.syncChunkMemoryEntries();
  }

  private syncChunkMemoryEntries(): void {
    PerformanceProfiler.setMemoryBufferBytes('chunk_lod1', 'chunkGeometry', this.lod1BufferBytes);
    PerformanceProfiler.setMemoryBufferBytes('chunk_lod2', 'chunkGeometry', this.lod2BufferBytes);
    PerformanceProfiler.setMemoryBufferBytes('chunk_lod4', 'chunkGeometry', this.lod4BufferBytes);
    PerformanceProfiler.setMemoryBufferBytes('chunk_horizon', 'chunkGeometry', this.horizonBufferBytes);
  }

  private applyChunkTerrainMaterial(chunk: ChunkState, mat: THREE.MeshLambertMaterial): void {
    if (chunk.fullMesh && chunk.fullMesh.material !== mat) {
      chunk.fullMesh.material = mat;
    }
    if (chunk.sectionMeshes) {
      for (let i = 0; i < chunk.sectionMeshes.length; i++) {
        const sm = chunk.sectionMeshes[i].mesh;
        if (sm.material !== mat) sm.material = mat;
      }
    }
    if (chunk.mesh && chunk.mesh.material !== mat) {
      chunk.mesh.material = mat;
    }
  }

  private syncWorkerAndMemoryMetrics(): void {
    let totalAge = 0;
    let maxAge = 0;
    const qLen = this.requestQueue.length;
    if (qLen > 0) {
      const now = performance.now();
      for (let i = 0; i < qLen; i++) {
        const enq = this.requestQueue[i].enqueuedAt;
        if (enq !== undefined) {
          const age = now > enq ? now - enq : 0;
          totalAge += age;
          if (age > maxAge) maxAge = age;
        }
      }
    }
    const totalWorkers = this.workers.length;
    const idleWorkers = this.idleWorkers.length;
    const stats = this.workerStatsPayload;
    stats.workerCount = totalWorkers;
    stats.idleWorkers = idleWorkers;
    stats.busyWorkers = totalWorkers > idleWorkers ? totalWorkers - idleWorkers : 0;
    stats.queuedTasks = qLen;
    stats.resolvingTasks = this.resolveQueue.length;
    stats.avgQueueAgeMs = qLen > 0 ? totalAge / qLen : 0;
    stats.maxQueueAgeMs = maxAge;
    PerformanceProfiler.updateWorkerPoolState(stats);

    const fluidPoolBytes = getFluidPoolBytes();
    PerformanceProfiler.setMemoryBufferBytes('chunk_fluid_pools', 'fluidPools', fluidPoolBytes);
    this.syncChunkMemoryEntries();
  }

  public syncCustomModels() {
    const customBlocks = loadAllCustomBlocks();
    for (const cb of customBlocks) {
      if (cb.customTextureUrl) {
        const sideTile = allocateDedicatedBlockTile(cb.id, 'side');
        cb.tileSide = sideTile;
        setAtlasTileCustomTexture(sideTile, cb.customTextureUrl);
      }
      if (cb.customTopTextureUrl) {
        const topTile = allocateDedicatedBlockTile(cb.id, 'top');
        cb.tileTop = topTile;
        setAtlasTileCustomTexture(topTile, cb.customTopTextureUrl);
      }
      if (cb.customBottomTextureUrl) {
        const bottomTile = allocateDedicatedBlockTile(cb.id, 'bottom');
        cb.tileBottom = bottomTile;
        setAtlasTileCustomTexture(bottomTile, cb.customBottomTextureUrl);
      }
      const vegDef = VegetationRenderRegistry.getDefinitionByBlockId(cb.id) ||
        (cb.identifier ? VegetationRenderRegistry.getDefinitionByTarget(cb.identifier) : undefined);
      if (vegDef) {
        vegDef.textureReference.atlasTile = cb.tileSide;
        if (vegDef.uvStrategy) {
          vegDef.uvStrategy.atlasTileId = cb.tileSide;
        }
      }
    }

    const dynamicTiles = getDynamicBlockTilesMap();
    this.workers.forEach(w => w.postMessage({ type: 'setBlockTiles', blockTiles: dynamicTiles }));

    const models = getSerializedCustomModelsMap();
    this.workers.forEach(w => w.postMessage({ type: 'setCustomModels', models }));

    const vegDefs = VegetationRenderRegistry.getWorkerSerializableDefinitions();
    this.workers.forEach(w => w.postMessage({ type: 'setVegetationDefinitions', definitions: vegDefs }));

    this.atlasTexture = getActiveAtlasTexture();
    if (this.material) {
      this.material.map = this.atlasTexture;
      this.material.needsUpdate = true;
    }
    if (this.atlasTexture) {
      this.atlasTexture.needsUpdate = true;
    }
    // Re-queue all active chunks to re-render in place
    const rtDistantVeg = EngineRuntimeBridge.getRenderSettings().distantVegetationDensity ?? 1.0;
    for (const [k, chunk] of this.activeChunks.entries()) {
      chunk.version++;
      const task: ChunkTask = {
        key: chunk.key ?? k,
        cx: chunk.cx,
        cz: chunk.cz,
        lod: chunk.lod,
        spanChunks: chunk.spanChunks ?? resolveSpanChunksForLod(chunk.lod),
        distantVegetationDensity: rtDistantVeg,
        dist: 0,
        version: chunk.version,
        priority: 0,
        isInferno: this.isInfernoRealm,
      };
      chunk.queuedTask = task;
      this.pushTaskToQueue(task);
    }
    this.processQueue();
  }

  private handleWorkerMessage(e: MessageEvent) {
    const { reqId, ...data } = e.data;
    
    // Free the worker
    const worker = e.target as Worker;
    if (!this.idleWorkers.includes(worker)) {
      this.idleWorkers.push(worker);
    }
    this.metrics.generating = Math.max(0, this.metrics.generating - 1);
    
    if (reqId !== undefined) {
      this.reqWorkers.delete(reqId);
    }
    if (data.error === 'Cancelled') {
      PerformanceProfiler.cancelledChunkTasks++;
    } else if (!data.error && data.perf) {
      PerformanceProfiler.recordWorkerTaskCompleted({
        terrainSamplingMs: data.perf.terrainSamplingMs ?? data.perf.heightTimeMs,
        chunkGenerationMs: data.perf.chunkGenerationMs ?? data.perf.sliceTimeMs,
        greedyMeshingMs: data.perf.greedyMeshingMs ?? data.perf.meshTimeMs,
        floraGeometryMs: data.perf.floraGeometryMs,
        workerExecutionMs: data.perf.totalTimeMs ?? data.perf.genMs,
        bytesTransferred: data.perf.bytesTransferred,
      });
    }
    const callback = this.reqCallbacks.get(reqId);
    if (callback) {
      callback(data);
      this.reqCallbacks.delete(reqId);
    }
    
    this.syncWorkerAndMemoryMetrics();
    this.processQueue();
  }

  private processQueue() {
    if (this.requestQueue.length === 0 || this.idleWorkers.length === 0) return;
    
    // Precompute effective frustum-aware sort priority once per queued task (O(N)) before sorting
    const qLen = this.requestQueue.length;
    if (qLen > 1) {
      if (this.culler.cameraInitialized) {
        for (let i = 0; i < qLen; i++) {
          const t = this.requestQueue[i];
          let inF = true;
          if (!t.isOppositePreview) {
            const c = t.key
              ? this.activeChunks.get(t.key)
              : this.chunksByKey.get(packChunkKey(t.cx, t.cz));
            inF = c?.boundingBox ? this.culler.isVolumeInFrustum(c.boundingBox, c.boundingSphere) : true;
          }
          t.sortPriority = t.priority - (inF ? 4.5 : 0);
        }
      } else {
        for (let i = 0; i < qLen; i++) {
          const t = this.requestQueue[i];
          t.sortPriority = t.priority;
        }
      }
      this.requestQueue.sort(compareChunkTaskSortPriority);
    }

    const world = EngineRuntimeBridge.getCurrentWorld();
    const worldId = world?.id;
    const renderSettings = EngineRuntimeBridge.getRenderSettings();
    const rawMods = world ? world.modifiedBlocks : undefined;
    const rawFloraClusters = world ? world.floraClusters : undefined;
    const hasClimateMods = this.climateModifiedCount > 0;
    const seed = world?.seed !== undefined ? world.seed : getWorldSeed();
    const worldGenConfig = world
      ? extractLockedWorldGenerationConfig(world)
      : getWorldGenerationConfig();
    const greedyMeshing = renderSettings.greedyMeshingEnabled;
    const vegetationEnabled = renderSettings.vegetationEnabled && renderSettings.grassDensity > 0;

    // Limit tasks started per cycle (boost dispatch during initial world loading behind LoadingScreen)
    const isInitialLoad = !EngineRuntimeBridge.isWorldLoaded();
    const maxTasksPerCycle = isInitialLoad
      ? Math.max(CONFIG.MAX_TASKS_STARTED_PER_CYCLE, this.workers.length * 2)
      : CONFIG.MAX_TASKS_STARTED_PER_CYCLE;
    let tasksStarted = 0;
    while (this.idleWorkers.length > 0 && this.requestQueue.length > 0 && tasksStarted < maxTasksPerCycle) {
      const worker = this.idleWorkers.pop()!;
      const task = this.requestQueue.shift()!;
      const key = task.key ?? `${task.cx},${task.cz}`;

      const chunk = task.isOppositePreview
        ? this.oppositeRealmChunks.get(key)
        : task.key
        ? this.activeChunks.get(key)
        : this.chunksByKey.get(packChunkKey(task.cx, task.cz));
      if (!chunk || chunk.version !== task.version) {
        // Stale or cancelled task
        PerformanceProfiler.staleChunkTasks++;
        this.idleWorkers.push(worker);
        continue;
      }
      const dispatchWaitMs = task.enqueuedAt !== undefined ? Math.max(0, performance.now() - task.enqueuedAt) : 0;
      PerformanceProfiler.recordWorkerTaskDispatched(dispatchWaitMs);

      chunk.queuedTask = undefined;
      chunk.activeTask = task;
      chunk.state = 'generating';
      chunk.generatingIsInferno = Boolean(task.isInferno ?? this.isInfernoRealm);
      this.metrics.queued = this.requestQueue.length;
      this.metrics.generating++;

      const reqId = ++this.reqIdCounter;
      chunk.activeReqId = reqId;
      this.reqWorkers.set(reqId, worker);

      this.reqCallbacks.set(reqId, (data) => {
        this.resolveQueue.push({ key, task, data });
      });

      const spanChunks = task.spanChunks ?? resolveSpanChunksForLod(task.lod);
      const isFarHorizonOrMacro = task.lod >= 8 || spanChunks > 1;

      // O(1) spatial bucket extraction for modifiedBlocks (skipped for far horizon/macro tiles)
      const chunkMods =
        !isFarHorizonOrMacro && (rawMods || hasClimateMods)
          ? ModifiedBlocksIndex.collectChunkHaloModifications(
              worldId,
              rawMods,
              task.cx,
              task.cz,
              16,
              hasClimateMods ? this.climateModifiedBlocks : undefined
            )
          : undefined;
      const chunkFloraClusters =
        !isFarHorizonOrMacro && rawFloraClusters
          ? ModifiedBlocksIndex.collectChunkFloraClusters(worldId, rawFloraClusters, task.cx, task.cz, 16)
          : undefined;
      
      const persisted =
        !isFarHorizonOrMacro && world
          ? WorldPersistenceManager.getPersistedChunk(task.cx, task.cz)
          : undefined;
      const persistedChunkPayload = persisted
        ? {
            surfaceY: persisted.surfaceY,
            surfaceBlock: persisted.surfaceBlock,
            subsurfaceBlock: persisted.subsurfaceBlock,
            subsoilBlock: persisted.subsoilBlock,
            rockBlock: persisted.rockBlock,
            floraBlock: persisted.floraBlock,
          }
        : undefined;

      worker.postMessage({
        reqId,
        cx: task.cx,
        cz: task.cz,
        lod: task.lod,
        spanChunks,
        distantVegetationDensity:
          task.distantVegetationDensity ?? renderSettings.distantVegetationDensity ?? 1.0,
        version: task.version,
        modifiedBlocks: chunkMods,
        floraClusters: chunkFloraClusters,
        seed,
        worldGenConfig,
        greedyMeshing,
        vegetationEnabled,
        persistedChunk: persistedChunkPayload,
        isInferno: task.isInferno ?? this.isInfernoRealm,
      });
      tasksStarted++;
    }
    if (tasksStarted > 0) {
      this.syncWorkerAndMemoryMetrics();
    }
  }

  public isChunkInFrustum(chunk: ChunkState): boolean {
    return this.culler.isVolumeInFrustum(chunk.boundingBox, chunk.boundingSphere);
  }

  public isWorldBoxHorizonOccluded(box?: THREE.Box3): boolean {
    return this.culler.isWorldBoxHorizonOccluded(box, this.isInfernoRealm);
  }

  public updateFrustumCulling(camera: THREE.Camera): void {
    const visibleCount = this.culler.updateFrustumCulling(
      camera,
      this.isInfernoRealm,
      this.chunksByKey,
      this.activeChunkList
    );
    if (visibleCount !== null) {
      this.metrics.visibleChunks = visibleCount;
    }
  }

  private syncFluidPoolProfilerBytes(): void {
    const poolBytes = getFluidPoolBytes();
    if (poolBytes !== this.lastFluidPoolBytesReported) {
      this.lastFluidPoolBytesReported = poolBytes;
      PerformanceProfiler.setMemoryBufferBytes('chunk_fluid_pools', 'fluidPools', poolBytes);
    }
  }

  private rebuildWaterMesh(chunk: ChunkState) {
    const t0 = performance.now();
    this.rebuildCountThisSec++;

    if (!chunk.waterData || chunk.waterData.size === 0) {
      if (chunk.waterMesh) {
        chunk.waterMesh.visible = false;
        chunk.waterMesh.geometry.setDrawRange(0, 0);
      }
      this.activeWaterChunks.delete(chunk);
      this.dirtyWaterChunks.delete(chunk);
      return;
    }

    const info = fillWaterGeometryBuffers(chunk, this.waterSimulator);
    if (info.vertexCount === 0) {
      if (chunk.waterMesh) {
        chunk.waterMesh.visible = false;
        chunk.waterMesh.geometry.setDrawRange(0, 0);
      }
      this.dirtyWaterChunks.delete(chunk);
      return;
    }

    this.syncFluidPoolProfilerBytes();
    const activeGeom = applyWaterGeometryUpdate(
      chunk,
      info,
      this.waterMaterial,
      this.group,
      (lod, delta) => this.adjustChunkTierBytes(lod, delta)
    );
    if (activeGeom.boundingBox && chunk.boundingBox && isFinite(activeGeom.boundingBox.min.x)) {
      chunk.boundingBox.union(activeGeom.boundingBox);
      if (!chunk.boundingSphere) chunk.boundingSphere = new THREE.Sphere();
      chunk.boundingBox.getBoundingSphere(chunk.boundingSphere);
    }

    chunk.waterMesh!.visible = this.culler.isVolumeInFrustum(
      activeGeom.boundingBox ?? chunk.boundingBox,
      activeGeom.boundingSphere ?? chunk.boundingSphere
    );
    this.culler.cameraDirty = true;

    this.activeWaterChunks.add(chunk);
    this.metrics.meshRebuildMs = Math.round((performance.now() - t0) * 100) / 100;
  }

  private rebuildLavaMesh(chunk: ChunkState) {
    if (!chunk.lavaData || chunk.lavaData.size === 0) {
      if (chunk.lavaMesh) {
        chunk.lavaMesh.visible = false;
        chunk.lavaMesh.geometry.setDrawRange(0, 0);
      }
      this.activeLavaChunks.delete(chunk);
      this.dirtyLavaChunks.delete(chunk);
      return;
    }

    const info = fillLavaGeometryBuffers(chunk, this.lavaSimulator);
    if (info.vertexCount === 0) {
      if (chunk.lavaMesh) {
        chunk.lavaMesh.visible = false;
        chunk.lavaMesh.geometry.setDrawRange(0, 0);
      }
      this.dirtyLavaChunks.delete(chunk);
      return;
    }

    this.syncFluidPoolProfilerBytes();
    const activeGeom = applyLavaGeometryUpdate(
      chunk,
      info,
      this.material,
      this.group,
      (lod, delta) => this.adjustChunkTierBytes(lod, delta)
    );
    if (activeGeom.boundingBox && chunk.boundingBox && isFinite(activeGeom.boundingBox.min.x)) {
      chunk.boundingBox.union(activeGeom.boundingBox);
      if (!chunk.boundingSphere) chunk.boundingSphere = new THREE.Sphere();
      chunk.boundingBox.getBoundingSphere(chunk.boundingSphere);
    }

    chunk.lavaMesh!.visible = this.culler.isVolumeInFrustum(
      activeGeom.boundingBox ?? chunk.boundingBox,
      activeGeom.boundingSphere ?? chunk.boundingSphere
    );
    this.culler.cameraDirty = true;
    this.activeLavaChunks.add(chunk);
  }

  private finalizeChunk(key: string, task: ChunkTask, data: any): boolean {
    const finalizeT0 = performance.now();
    const isOpposite = Boolean(task.isOppositePreview);
    const chunk = isOpposite ? this.oppositeRealmChunks.get(key) : this.activeChunks.get(key);
    if (!chunk || chunk.version !== task.version) {
      PerformanceProfiler.staleChunkTasks++;
      return false; // Stale request
    }
    chunk.activeTask = undefined;
    chunk.activeReqId = undefined;
    
    if (data.error) {
      if (data.error !== 'Cancelled') {
        console.error('Chunk Generation Error:', data.error);
        const retries = (task.retryCount ?? 0) + 1;
        if (retries <= 2) {
          chunk.version++;
          chunk.state = 'queued';
          const retryTask: ChunkTask = {
            ...task,
            version: chunk.version,
            retryCount: retries,
            priority: task.priority + retries * 2,
          };
          chunk.queuedTask = retryTask;
          this.pushTaskToQueue(retryTask);
        } else {
          // Ensure a permanently failed chunk cannot deadlock world loading forever
          chunk.state = 'ready';
        }
      }
      return false;
    }

    if (!isOpposite && Boolean(task.isInferno) !== this.isInfernoRealm) {
      PerformanceProfiler.staleChunkTasks++;
      chunk.version++;
      chunk.state = 'queued';
      const reTask: ChunkTask = {
        ...task,
        version: chunk.version,
        isInferno: this.isInfernoRealm,
      };
      chunk.queuedTask = reTask;
      this.pushTaskToQueue(reTask);
      this.processQueue();
      return false;
    }
    if (isOpposite && Boolean(task.isInferno) === this.isInfernoRealm) {
      PerformanceProfiler.staleChunkTasks++;
      return false;
    }
    
    if (data.generatedChunkColumns && task.lod === 1 && !task.isInferno && !this.isInfernoRealm) {
      const activeWorld = EngineRuntimeBridge.getCurrentWorld();
      if (activeWorld?.id) {
        WorldPersistenceManager.recordGeneratedChunk(
          activeWorld.id,
          task.cx,
          task.cz,
          data.generatedChunkColumns
        );
      }
    }

    const {
      positions,
      normals,
      uvs,
      colors,
      indices,
      sections,
      occVisBits,
      occColumns,
      torches,
      tileIndices,
      bbox,
      waterBbox,
      portalBbox,
      crystalBbox,
      torchBbox,
    } = data.geometry;

    const baseWx = task.cx * CONFIG.CHUNK_SIZE;
    const baseWy = MIN_WORLD_Y;
    const baseWz = task.cz * CONFIG.CHUNK_SIZE;
    const chunkOccOriginY = task.isInferno ? MIN_WORLD_Y : getBedrockZeroInternalY();
    const inShadowRange = VoxelGeometryRenderer.getInstance().isChunkInShadowRange(task.lod, task.dist);

    const gpuUploadT0 = performance.now();
    // Create shared GPU BufferAttributes once per chunk (all 3D sub-chunk sections share the same WebGL VBOs!)
    const posAttr = new THREE.BufferAttribute(positions, 3);
    const normAttr = new THREE.BufferAttribute(normals, 3, true);
    const uvAttr = new THREE.BufferAttribute(uvs, 2);
    const colAttr = new THREE.BufferAttribute(colors, 3);
    const tileAttr =
      tileIndices && tileIndices.length > 0 ? new THREE.BufferAttribute(tileIndices, 1) : undefined;
    const idxAttr = new THREE.BufferAttribute(indices, 1);
    let gpuUploadAccMs = performance.now() - gpuUploadT0;

    const sectionMeshes: ChunkSectionMesh[] = [];
    if (sections && sections.length >= 8 && indices.length > 0) {
      for (let s = 0; s < sections.length; s += 8) {
        const indexStart = sections[s];
        const indexCount = sections[s + 1];
        if (indexCount <= 0) continue;

        const sMinX = sections[s + 2];
        const sMinY = sections[s + 3];
        const sMinZ = sections[s + 4];
        const sMaxX = sections[s + 5];
        const sMaxY = sections[s + 6];
        const sMaxZ = sections[s + 7];

        const secGeo = new THREE.BufferGeometry();
        secGeo.setAttribute('position', posAttr);
        secGeo.setAttribute('normal', normAttr);
        secGeo.setAttribute('uv', uvAttr);
        secGeo.setAttribute('color', colAttr);
        if (tileAttr) secGeo.setAttribute('tileIndex', tileAttr);
        secGeo.setIndex(idxAttr);
        secGeo.setDrawRange(indexStart, indexCount);

        secGeo.boundingBox = new THREE.Box3(
          new THREE.Vector3(sMinX, sMinY, sMinZ),
          new THREE.Vector3(sMaxX, sMaxY, sMaxZ)
        );
        secGeo.boundingSphere = new THREE.Sphere();
        secGeo.boundingBox.getBoundingSphere(secGeo.boundingSphere);

        const secMesh = new THREE.Mesh(secGeo, this.material);
        secMesh.position.set(baseWx, baseWy, baseWz);
        secMesh.matrixAutoUpdate = false;
        secMesh.updateMatrix();
        secMesh.receiveShadow = inShadowRange;
        secMesh.castShadow = inShadowRange;
        secMesh.frustumCulled = false;

        const worldBox = new THREE.Box3(
          new THREE.Vector3(baseWx + sMinX, baseWy + sMinY, baseWz + sMinZ),
          new THREE.Vector3(baseWx + sMaxX, baseWy + sMaxY, baseWz + sMaxZ)
        );
        const worldSphere = new THREE.Sphere();
        worldBox.getBoundingSphere(worldSphere);

        const minQx = sMinX + 0.6 >= 32 ? 1 : 0;
        const maxQx = sMaxX - 0.6 >= 32 ? 1 : 0;
        const minQz = sMinZ + 0.6 >= 32 ? 1 : 0;
        const maxQz = sMaxZ - 0.6 >= 32 ? 1 : 0;
        const minQy = Math.max(0, Math.min(23, Math.floor((baseWy + sMinY + 0.6 - chunkOccOriginY) / 32)));
        const maxQy = Math.max(0, Math.min(23, Math.floor((baseWy + sMaxY - 0.6 - chunkOccOriginY) / 32)));

        sectionMeshes.push({ mesh: secMesh, worldBox, worldSphere, minQx, maxQx, minQy, maxQy, minQz, maxQz });
      }
    } else if (indices && indices.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', posAttr);
      geo.setAttribute('normal', normAttr);
      geo.setAttribute('uv', uvAttr);
      geo.setAttribute('color', colAttr);
      if (tileAttr) geo.setAttribute('tileIndex', tileAttr);
      geo.setIndex(idxAttr);
      if (bbox && bbox.length === 6) {
        geo.boundingBox = new THREE.Box3(
          new THREE.Vector3(bbox[0], bbox[1], bbox[2]),
          new THREE.Vector3(bbox[3], bbox[4], bbox[5])
        );
      } else {
        geo.computeBoundingBox();
      }
      if (geo.boundingBox) {
        geo.boundingSphere = new THREE.Sphere();
        geo.boundingBox.getBoundingSphere(geo.boundingSphere);
      }
      const secMesh = new THREE.Mesh(geo, this.material);
      secMesh.position.set(baseWx, baseWy, baseWz);
      secMesh.matrixAutoUpdate = false;
      secMesh.updateMatrix();
      secMesh.receiveShadow = inShadowRange;
      secMesh.castShadow = inShadowRange;
      secMesh.frustumCulled = false;

      const bMin = geo.boundingBox ? geo.boundingBox.min : new THREE.Vector3(0, 0, 0);
      const bMax = geo.boundingBox ? geo.boundingBox.max : new THREE.Vector3(CONFIG.CHUNK_SIZE, 64, CONFIG.CHUNK_SIZE);
      const worldBox = new THREE.Box3(
        new THREE.Vector3(baseWx + bMin.x, baseWy + bMin.y, baseWz + bMin.z),
        new THREE.Vector3(baseWx + bMax.x, baseWy + bMax.y, baseWz + bMax.z)
      );
      const worldSphere = new THREE.Sphere();
      worldBox.getBoundingSphere(worldSphere);
      const minQy = Math.max(0, Math.min(23, Math.floor((baseWy + bMin.y - chunkOccOriginY) / 32)));
      const maxQy = Math.max(0, Math.min(23, Math.floor((baseWy + bMax.y - chunkOccOriginY) / 32)));
      sectionMeshes.push({
        mesh: secMesh,
        worldBox,
        worldSphere,
        minQx: 0,
        maxQx: 1,
        minQy,
        maxQy,
        minQz: 0,
        maxQz: 1,
      });
    }

    let fullMesh: THREE.Mesh | undefined;
    let primaryMesh: THREE.Mesh;
    if (sectionMeshes.length > 0) {
      if (sectionMeshes.length > 1) {
        const fullGeo = new THREE.BufferGeometry();
        fullGeo.setAttribute('position', posAttr);
        fullGeo.setAttribute('normal', normAttr);
        fullGeo.setAttribute('uv', uvAttr);
        fullGeo.setAttribute('color', colAttr);
        if (tileAttr) fullGeo.setAttribute('tileIndex', tileAttr);
        fullGeo.setIndex(idxAttr);
        if (bbox && bbox.length === 6) {
          fullGeo.boundingBox = new THREE.Box3(
            new THREE.Vector3(bbox[0], bbox[1], bbox[2]),
            new THREE.Vector3(bbox[3], bbox[4], bbox[5])
          );
          fullGeo.boundingSphere = new THREE.Sphere();
          fullGeo.boundingBox.getBoundingSphere(fullGeo.boundingSphere);
        }
        fullMesh = new THREE.Mesh(fullGeo, this.material);
        fullMesh.position.set(baseWx, baseWy, baseWz);
        fullMesh.matrixAutoUpdate = false;
        fullMesh.updateMatrix();
        fullMesh.receiveShadow = inShadowRange;
        fullMesh.castShadow = inShadowRange;
        fullMesh.frustumCulled = false;
      }
      primaryMesh = fullMesh ?? sectionMeshes[0].mesh;
    } else {
      const emptyGeo = new THREE.BufferGeometry();
      primaryMesh = new THREE.Mesh(emptyGeo, this.material);
      primaryMesh.position.set(baseWx, baseWy, baseWz);
      primaryMesh.matrixAutoUpdate = false;
      primaryMesh.updateMatrix();
      primaryMesh.visible = false;
    }

    const buildAuxWorldBounds = (
      auxBbox: number[] | undefined,
      auxGeo: THREE.BufferGeometry
    ): { box: THREE.Box3; sphere: THREE.Sphere } => {
      if (auxBbox && auxBbox.length === 6) {
        auxGeo.boundingBox = new THREE.Box3(
          new THREE.Vector3(auxBbox[0], auxBbox[1], auxBbox[2]),
          new THREE.Vector3(auxBbox[3], auxBbox[4], auxBbox[5])
        );
      } else if (!auxGeo.boundingBox) {
        auxGeo.computeBoundingBox();
      }
      if (auxGeo.boundingBox) {
        auxGeo.boundingSphere = new THREE.Sphere();
        auxGeo.boundingBox.getBoundingSphere(auxGeo.boundingSphere);
      }
      const lb = auxGeo.boundingBox;
      const box = lb
        ? new THREE.Box3(
            new THREE.Vector3(baseWx + lb.min.x, baseWy + lb.min.y, baseWz + lb.min.z),
            new THREE.Vector3(baseWx + lb.max.x, baseWy + lb.max.y, baseWz + lb.max.z)
          )
        : new THREE.Box3(
            new THREE.Vector3(baseWx, baseWy, baseWz),
            new THREE.Vector3(baseWx + CONFIG.CHUNK_SIZE, baseWy + 64, baseWz + CONFIG.CHUNK_SIZE)
          );
      const sphere = new THREE.Sphere();
      box.getBoundingSphere(sphere);
      return { box, sphere };
    };

    // Handle Torches
    let torchMesh: THREE.InstancedMesh | undefined;
    let torchWorldBox: THREE.Box3 | undefined;
    let torchWorldSphere: THREE.Sphere | undefined;
    if (torches && torches.length > 0) {
      const numTorches = torches.length / 3;
      torchMesh = new THREE.InstancedMesh(this.torchGeometry, this.torchMaterial, numTorches);
      torchMesh.position.set(baseWx, baseWy, baseWz);
      torchMesh.matrixAutoUpdate = false;
      torchMesh.updateMatrix();
      torchMesh.frustumCulled = false;

      const dummy = this.torchDummy;
      for (let i = 0; i < numTorches; i++) {
        dummy.position.set(torches[i * 3], torches[i * 3 + 1], torches[i * 3 + 2]);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        torchMesh.setMatrixAt(i, dummy.matrix);
      }
      torchMesh.instanceMatrix.needsUpdate = true;
      if (torchBbox && torchBbox.length === 6) {
        torchMesh.boundingBox = new THREE.Box3(
          new THREE.Vector3(torchBbox[0], torchBbox[1], torchBbox[2]),
          new THREE.Vector3(torchBbox[3], torchBbox[4], torchBbox[5])
        );
        torchMesh.boundingSphere = new THREE.Sphere();
        torchMesh.boundingBox.getBoundingSphere(torchMesh.boundingSphere);
      } else {
        torchMesh.computeBoundingBox();
        if (torchMesh.boundingBox) {
          torchMesh.boundingSphere = new THREE.Sphere();
          torchMesh.boundingBox.getBoundingSphere(torchMesh.boundingSphere);
        }
      }
      const tb = torchMesh.boundingBox;
      if (tb) {
        torchWorldBox = new THREE.Box3(
          new THREE.Vector3(baseWx + tb.min.x, baseWy + tb.min.y, baseWz + tb.min.z),
          new THREE.Vector3(baseWx + tb.max.x, baseWy + tb.max.y, baseWz + tb.max.z)
        );
        torchWorldSphere = new THREE.Sphere();
        torchWorldBox.getBoundingSphere(torchWorldSphere);
      }
    }

    // Handle natural water surface mesh
    let naturalWaterMesh: THREE.Mesh | undefined;
    let naturalWaterWorldBox: THREE.Box3 | undefined;
    let naturalWaterWorldSphere: THREE.Sphere | undefined;
    if (data.geometry.waterPositions && data.geometry.waterPositions.length > 0) {
      const auxGpuT0 = performance.now();
      const waterGeo = new THREE.BufferGeometry();
      waterGeo.setAttribute('position', new THREE.BufferAttribute(data.geometry.waterPositions, 3));
      waterGeo.setAttribute('normal', new THREE.BufferAttribute(data.geometry.waterNormals, 3));
      waterGeo.setAttribute('uv', new THREE.BufferAttribute(data.geometry.waterUvs, 2));
      waterGeo.setIndex(new THREE.BufferAttribute(data.geometry.waterIndices, 1));
      gpuUploadAccMs += performance.now() - auxGpuT0;
      const wb = buildAuxWorldBounds(waterBbox, waterGeo);
      naturalWaterWorldBox = wb.box;
      naturalWaterWorldSphere = wb.sphere;

      naturalWaterMesh = new THREE.Mesh(waterGeo, this.waterMaterial);
      naturalWaterMesh.position.set(baseWx, baseWy, baseWz);
      naturalWaterMesh.matrixAutoUpdate = false;
      naturalWaterMesh.updateMatrix();
      naturalWaterMesh.renderOrder = 10;
      naturalWaterMesh.frustumCulled = false;
    }

    // Handle transparent Portal do Inferno mesh
    let portalMesh: THREE.Mesh | undefined;
    let portalWorldBox: THREE.Box3 | undefined;
    let portalWorldSphere: THREE.Sphere | undefined;
    if (data.geometry.portalPositions && data.geometry.portalPositions.length > 0) {
      const auxGpuT0 = performance.now();
      const portalGeo = new THREE.BufferGeometry();
      portalGeo.setAttribute('position', new THREE.BufferAttribute(data.geometry.portalPositions, 3));
      portalGeo.setAttribute('normal', new THREE.BufferAttribute(data.geometry.portalNormals, 3));
      portalGeo.setAttribute('uv', new THREE.BufferAttribute(data.geometry.portalUvs, 2));
      portalGeo.setIndex(new THREE.BufferAttribute(data.geometry.portalIndices, 1));
      gpuUploadAccMs += performance.now() - auxGpuT0;
      const pb = buildAuxWorldBounds(portalBbox, portalGeo);
      portalWorldBox = pb.box;
      portalWorldSphere = pb.sphere;

      portalMesh = new THREE.Mesh(portalGeo, this.portalViewRenderer.portalMaterial);
      portalMesh.position.set(baseWx, baseWy, baseWz);
      portalMesh.matrixAutoUpdate = false;
      portalMesh.updateMatrix();
      portalMesh.renderOrder = 12;
      portalMesh.frustumCulled = false;
    }

    // Handle transparent Abyssal Crystal mesh (single pastel-neon color + 3D gradient)
    let crystalMesh: THREE.Mesh | undefined;
    let crystalWorldBox: THREE.Box3 | undefined;
    let crystalWorldSphere: THREE.Sphere | undefined;
    if (data.geometry.crystalPositions && data.geometry.crystalPositions.length > 0) {
      const auxGpuT0 = performance.now();
      const crystalGeo = new THREE.BufferGeometry();
      crystalGeo.setAttribute('position', new THREE.BufferAttribute(data.geometry.crystalPositions, 3));
      crystalGeo.setAttribute('normal', new THREE.BufferAttribute(data.geometry.crystalNormals, 3));
      crystalGeo.setAttribute('color', new THREE.BufferAttribute(data.geometry.crystalColors, 3));
      crystalGeo.setIndex(new THREE.BufferAttribute(data.geometry.crystalIndices, 1));
      gpuUploadAccMs += performance.now() - auxGpuT0;
      const cb = buildAuxWorldBounds(crystalBbox, crystalGeo);
      crystalWorldBox = cb.box;
      crystalWorldSphere = cb.sphere;

      crystalMesh = new THREE.Mesh(crystalGeo, this.crystalMaterial);
      crystalMesh.position.set(baseWx, baseWy, baseWz);
      crystalMesh.matrixAutoUpdate = false;
      crystalMesh.updateMatrix();
      crystalMesh.renderOrder = 11;
      crystalMesh.frustumCulled = false;
    }

    // Tight hierarchical chunk bounding box & sphere (union of actual vertex bounds only)
    if (bbox && bbox.length === 6 && isFinite(bbox[0]) && isFinite(bbox[3])) {
      const minBx = baseWx + bbox[0] - 0.5;
      const minBy = baseWy + bbox[1] - 0.5;
      const minBz = baseWz + bbox[2] - 0.5;
      const maxBx = baseWx + bbox[3] + 0.5;
      const maxBy = baseWy + bbox[4] + 0.5;
      const maxBz = baseWz + bbox[5] + 0.5;

      if (chunk.boundingBox) {
        chunk.boundingBox.min.set(minBx, minBy, minBz);
        chunk.boundingBox.max.set(maxBx, maxBy, maxBz);
      } else {
        chunk.boundingBox = new THREE.Box3(
          new THREE.Vector3(minBx, minBy, minBz),
          new THREE.Vector3(maxBx, maxBy, maxBz)
        );
      }
      if (chunk.waterMesh?.geometry.boundingBox && isFinite(chunk.waterMesh.geometry.boundingBox.min.x)) {
        chunk.boundingBox.union(chunk.waterMesh.geometry.boundingBox);
      }
      if (chunk.lavaMesh?.geometry.boundingBox && isFinite(chunk.lavaMesh.geometry.boundingBox.min.x)) {
        chunk.boundingBox.union(chunk.lavaMesh.geometry.boundingBox);
      }
      if (!chunk.boundingSphere) {
        chunk.boundingSphere = new THREE.Sphere();
      }
      chunk.boundingBox.getBoundingSphere(chunk.boundingSphere);
    }

    const hadExistingMesh = Boolean(chunk.mesh || chunk.fullMesh || (chunk.sectionMeshes && chunk.sectionMeshes.length > 0));

    // Cleanup old terrain meshes before assigning new ones
    this.disposeTerrainMeshes(chunk);

    const terrainBytes =
      (positions?.byteLength ?? 0) +
      (normals?.byteLength ?? 0) +
      (uvs?.byteLength ?? 0) +
      (colors?.byteLength ?? 0) +
      (tileIndices?.byteLength ?? 0) +
      (indices?.byteLength ?? 0) +
      (torchMesh ? torchMesh.instanceMatrix.array.byteLength : 0) +
      (data.geometry.waterPositions?.byteLength ?? 0) +
      (data.geometry.waterNormals?.byteLength ?? 0) +
      (data.geometry.waterUvs?.byteLength ?? 0) +
      (data.geometry.waterIndices?.byteLength ?? 0) +
      (data.geometry.portalPositions?.byteLength ?? 0) +
      (data.geometry.portalNormals?.byteLength ?? 0) +
      (data.geometry.portalUvs?.byteLength ?? 0) +
      (data.geometry.portalIndices?.byteLength ?? 0) +
      (data.geometry.crystalPositions?.byteLength ?? 0) +
      (data.geometry.crystalNormals?.byteLength ?? 0) +
      (data.geometry.crystalColors?.byteLength ?? 0) +
      (data.geometry.crystalIndices?.byteLength ?? 0);

    chunk.terrainBufferBytes = terrainBytes;
    chunk.terrainBufferLod = task.lod;
    if (terrainBytes > 0) {
      PerformanceProfiler.recordResourceCreated('geometries', 1);
    }
    this.adjustChunkTierBytes(task.lod, terrainBytes);

    chunk.mesh = primaryMesh;
    chunk.fullMesh = fullMesh;
    chunk.sectionMeshes = sectionMeshes;
    chunk.torchMesh = torchMesh;
    chunk.torchWorldBox = torchWorldBox;
    chunk.torchWorldSphere = torchWorldSphere;
    chunk.naturalWaterMesh = naturalWaterMesh;
    chunk.naturalWaterWorldBox = naturalWaterWorldBox;
    chunk.naturalWaterWorldSphere = naturalWaterWorldSphere;
    chunk.portalMesh = portalMesh;
    chunk.portalWorldBox = portalWorldBox;
    chunk.portalWorldSphere = portalWorldSphere;
    if (portalMesh && !isOpposite) {
      this.portalChunks.add(chunk);
    }
    chunk.crystalMesh = crystalMesh;
    chunk.crystalWorldBox = crystalWorldBox;
    chunk.crystalWorldSphere = crystalWorldSphere;
    chunk.occVisBits = occVisBits && occVisBits.length === 96 ? occVisBits : undefined;
    chunk.occColumns = occColumns && occColumns.length === 128 ? occColumns : undefined;
    chunk.isInferno = task.isInferno ?? this.isInfernoRealm;
    chunk.lod = task.lod;
    chunk.spanChunks = task.spanChunks ?? resolveSpanChunksForLod(task.lod);
    chunk.state = 'ready';
    chunk.wasInFrustum = undefined;

    const shouldFadeIn =
      !isOpposite &&
      EngineRuntimeBridge.isWorldLoaded() &&
      this.fadeMaterials.length > 0 &&
      indices?.length > 0 &&
      (hadExistingMesh || task.dist > 1.5);
    if (shouldFadeIn) {
      chunk.fadeStartMs = performance.now();
      this.applyChunkTerrainMaterial(chunk, this.fadeMaterials[0]);
      this.fadingChunks.add(chunk);
    } else {
      chunk.fadeStartMs = undefined;
      this.fadingChunks.delete(chunk);
    }

    if (portalWorldBox) {
      chunk.portalCounterpartDeltaY = this.portalViewRenderer.computePortalCounterpartDeltaY(
        portalWorldBox,
        Boolean(chunk.isInferno)
      );
      if (!isOpposite) {
        this.ensureOppositePortalPreviewChunks(chunk.cx, chunk.cz);
      }
    } else {
      chunk.portalCounterpartDeltaY = undefined;
    }

    const targetGroup = isOpposite ? this.portalViewRenderer.oppositeRealmGroup : this.group;
    if (fullMesh) {
      targetGroup.add(fullMesh);
    }
    for (let i = 0; i < sectionMeshes.length; i++) {
      targetGroup.add(sectionMeshes[i].mesh);
    }
    if (torchMesh) targetGroup.add(torchMesh);
    if (naturalWaterMesh) targetGroup.add(naturalWaterMesh);
    if (portalMesh && !isOpposite) targetGroup.add(portalMesh);
    if (crystalMesh) targetGroup.add(crystalMesh);

    if (isOpposite) {
      if (fullMesh) {
        fullMesh.visible = true;
        for (let i = 0; i < sectionMeshes.length; i++) {
          sectionMeshes[i].mesh.visible = false;
        }
      } else {
        for (let i = 0; i < sectionMeshes.length; i++) {
          sectionMeshes[i].mesh.visible = true;
        }
      }
      if (torchMesh) torchMesh.visible = true;
      if (naturalWaterMesh) naturalWaterMesh.visible = true;
      if (crystalMesh) crystalMesh.visible = true;
      this.portalViewRenderer.portalOppositeDirty = true;
      const finTotal = performance.now() - finalizeT0;
      const finCpu = Math.max(0, finTotal - gpuUploadAccMs);
      PerformanceProfiler.accumulateStage('gpuBufferUploadMs', gpuUploadAccMs);
      PerformanceProfiler.accumulateStage('chunkFinalizationMs', finCpu);
      return true;
    }

    // Maintain water mesh if active
    if (chunk.waterMesh && !chunk.waterMesh.parent) {
      this.group.add(chunk.waterMesh);
    } else if (chunk.waterData && chunk.waterData.size > 0 && !chunk.waterMesh) {
      this.rebuildWaterMesh(chunk);
    }

    // Frustum-aware visibility check on all 3D sub-chunk sections & auxiliary meshes
    this.culler.applyChunkFrustumVisibility(chunk, this.isInfernoRealm);
    this.culler.occDirty = true;

    // If a block was modified or desired LOD changed while the worker was generating this chunk,
    // immediately queue a follow-up rebuild while keeping the newly built mesh visible!
    const targetLod = chunk.desiredLod ?? chunk.lod;
    if (chunk.terrainDirty || targetLod !== chunk.lod || Boolean(chunk.isInferno) !== this.isInfernoRealm) {
      const wasDirtyEdit = Boolean(chunk.terrainDirty);
      chunk.terrainDirty = false;
      chunk.dirtySubChunks?.clear();
      chunk.dirtyMinY = undefined;
      chunk.dirtyMaxY = undefined;
      chunk.version++;
      chunk.state = 'queued';
      const dist = chunk.desiredDist ?? task.dist;
      const nextTask: ChunkTask = {
        key: chunk.key ?? key,
        cx: chunk.cx,
        cz: chunk.cz,
        lod: targetLod,
        spanChunks: resolveSpanChunksForLod(targetLod),
        distantVegetationDensity: task.distantVegetationDensity,
        dist,
        priority: wasDirtyEdit ? -10 + dist : dist,
        version: chunk.version,
        isInferno: this.isInfernoRealm,
      };
      chunk.queuedTask = nextTask;
      this.pushTaskToQueue(nextTask);
      this.processQueue();
    } else {
      chunk.dirtySubChunks?.clear();
      chunk.dirtyMinY = undefined;
      chunk.dirtyMaxY = undefined;
    }
    const finalizeTotalMs = performance.now() - finalizeT0;
    const finalizeCpuMs = Math.max(0, finalizeTotalMs - gpuUploadAccMs);
    PerformanceProfiler.accumulateStage('gpuBufferUploadMs', gpuUploadAccMs);
    PerformanceProfiler.accumulateStage('chunkFinalizationMs', finalizeCpuMs);
    return true;
  }

  private disposeTerrainMeshes(chunk: ChunkState) {
    chunk.dirtySubChunks?.clear();
    chunk.dirtyMinY = undefined;
    chunk.dirtyMaxY = undefined;
    chunk.occVisBits = undefined;
    chunk.occColumns = undefined;
    chunk.occStamp = undefined;
    chunk.occEntryFaces = undefined;
    chunk.fadeStartMs = undefined;
    this.fadingChunks.delete(chunk);
    if (chunk.terrainBufferBytes && chunk.terrainBufferBytes > 0) {
      PerformanceProfiler.recordResourceDisposed('geometries', 1);
      const freed = chunk.terrainBufferBytes;
      const prevLod = chunk.terrainBufferLod ?? chunk.lod;
      chunk.terrainBufferBytes = 0;
      chunk.terrainBufferLod = undefined;
      this.adjustChunkTierBytes(prevLod, -freed);
    }
    if (chunk.fullMesh) {
      chunk.fullMesh.removeFromParent();
      chunk.fullMesh.geometry.dispose();
      chunk.fullMesh = undefined;
    }
    if (chunk.sectionMeshes && chunk.sectionMeshes.length > 0) {
      for (let i = 0; i < chunk.sectionMeshes.length; i++) {
        const sm = chunk.sectionMeshes[i].mesh;
        sm.removeFromParent();
        sm.geometry.dispose();
      }
      chunk.sectionMeshes = undefined;
      chunk.mesh = undefined;
    } else if (chunk.mesh) {
      chunk.mesh.removeFromParent();
      chunk.mesh.geometry.dispose();
      chunk.mesh = undefined;
    }
    if (chunk.torchMesh) {
      chunk.torchMesh.removeFromParent();
      chunk.torchMesh.dispose();
      chunk.torchMesh = undefined;
    }
    if (chunk.naturalWaterMesh) {
      chunk.naturalWaterMesh.removeFromParent();
      chunk.naturalWaterMesh.geometry.dispose();
      chunk.naturalWaterMesh = undefined;
    }
    if (chunk.portalMesh) {
      this.portalChunks.delete(chunk);
      chunk.portalMesh.removeFromParent();
      chunk.portalMesh.geometry.dispose();
      chunk.portalMesh = undefined;
    }
    if (chunk.crystalMesh) {
      chunk.crystalMesh.removeFromParent();
      chunk.crystalMesh.geometry.dispose();
      chunk.crystalMesh = undefined;
    }
  }

  private disposeChunkMeshes(chunk: ChunkState) {
    this.disposeTerrainMeshes(chunk);
    if (chunk.waterMesh) {
      if (chunk.waterBufferBytes && chunk.waterBufferBytes > 0) {
        PerformanceProfiler.recordResourceDisposed('geometries', 1);
        const wBytes = chunk.waterBufferBytes;
        chunk.waterBufferBytes = 0;
        this.adjustChunkTierBytes(chunk.terrainBufferLod ?? chunk.lod, -wBytes);
      }
      this.group.remove(chunk.waterMesh);
      chunk.waterMesh.geometry.dispose();
      chunk.waterMesh = undefined;
    }
    if (chunk.lavaMesh) {
      if (chunk.lavaBufferBytes && chunk.lavaBufferBytes > 0) {
        PerformanceProfiler.recordResourceDisposed('geometries', 1);
        const lBytes = chunk.lavaBufferBytes;
        chunk.lavaBufferBytes = 0;
        this.adjustChunkTierBytes(chunk.terrainBufferLod ?? chunk.lod, -lBytes);
      }
      this.group.remove(chunk.lavaMesh);
      chunk.lavaMesh.geometry.dispose();
      chunk.lavaMesh = undefined;
    }
    this.syncChunkMemoryEntries();
    chunk.waterData?.clear();
    chunk.waterData = undefined;
    chunk.lavaData?.clear();
    chunk.lavaData = undefined;
    chunk.activeTask = undefined;
    chunk.queuedTask = undefined;
    chunk.activeReqId = undefined;
    chunk.boundingBox = undefined;
    chunk.boundingSphere = undefined;
    this.activeWaterChunks.delete(chunk);
    this.dirtyWaterChunks.delete(chunk);
    this.activeLavaChunks.delete(chunk);
    this.dirtyLavaChunks.delete(chunk);
    this.dirtyTerrainChunks.delete(chunk);
    this.portalChunks.delete(chunk);
  }

  private removeFromScene(chunk: ChunkState) {
    if (chunk.fullMesh) {
      this.group.remove(chunk.fullMesh);
    }
    if (chunk.sectionMeshes && chunk.sectionMeshes.length > 0) {
      for (let i = 0; i < chunk.sectionMeshes.length; i++) {
        this.group.remove(chunk.sectionMeshes[i].mesh);
      }
    } else if (chunk.mesh) {
      this.group.remove(chunk.mesh);
    }
    if (chunk.torchMesh) {
      this.group.remove(chunk.torchMesh);
    }
    if (chunk.naturalWaterMesh) {
      this.group.remove(chunk.naturalWaterMesh);
    }
    if (chunk.portalMesh) {
      this.group.remove(chunk.portalMesh);
      this.portalChunks.delete(chunk);
    }
    if (chunk.crystalMesh) {
      this.group.remove(chunk.crystalMesh);
    }
    if (chunk.waterMesh) {
      this.group.remove(chunk.waterMesh);
    }
    if (chunk.lavaMesh) {
      this.group.remove(chunk.lavaMesh);
    }
  }

  private addToScene(chunk: ChunkState) {
    if (chunk.fullMesh) {
      this.group.add(chunk.fullMesh);
    }
    if (chunk.sectionMeshes && chunk.sectionMeshes.length > 0) {
      for (let i = 0; i < chunk.sectionMeshes.length; i++) {
        this.group.add(chunk.sectionMeshes[i].mesh);
      }
    } else if (chunk.mesh) {
      this.group.add(chunk.mesh);
    }
    if (chunk.torchMesh) {
      this.group.add(chunk.torchMesh);
    }
    if (chunk.naturalWaterMesh) {
      this.group.add(chunk.naturalWaterMesh);
    }
    if (chunk.portalMesh) {
      this.group.add(chunk.portalMesh);
      this.portalChunks.add(chunk);
    }
    if (chunk.crystalMesh) {
      this.group.add(chunk.crystalMesh);
    }
    if (chunk.waterMesh) {
      this.group.add(chunk.waterMesh);
    }
    if (chunk.lavaMesh) {
      this.group.add(chunk.lavaMesh);
    }
  }

  private cancelTask(chunk: ChunkState) {
    if (chunk.activeReqId !== undefined || chunk.queuedTask !== undefined || chunk.activeTask !== undefined) {
      PerformanceProfiler.cancelledChunkTasks++;
    }
    if (chunk.activeReqId !== undefined) {
      const reqId = chunk.activeReqId;
      this.reqCallbacks.delete(reqId);
      this.reqWorkers.delete(reqId);
      chunk.activeReqId = undefined;
    }
    chunk.activeTask = undefined;
    chunk.queuedTask = undefined;
    chunk.version++;
  }

  public addWater(x: number, y: number, z: number, layers: number = 25) {
      this.waterSimulator.addWater(x, y, z, layers);
  }

  public clearWater(x: number, y: number, z: number) {
      this.waterSimulator.clearWater(x, y, z);
  }

  public addLava(x: number, y: number, z: number, layers: number = 15) {
      this.lavaSimulator.addLava(x, y, z, layers, false);
  }

  public clearLava(x: number, y: number, z: number) {
      this.lavaSimulator.clearLava(x, y, z);
  }

  public getLavaLayers(x: number, y: number, z: number): number {
      return this.lavaSimulator.getLava(x, y, z);
  }

  public addSponge(x: number, y: number, z: number) {
      this.waterSimulator.addSponge(x, y, z);
      this.lavaSimulator.addSponge(x, y, z);
      this.markAreaDirty(x - 15, z - 15, x + 15, z + 15);
  }

  public removeSponge(x: number, y: number, z: number) {
      this.waterSimulator.removeSponge(x, y, z);
      this.lavaSimulator.removeSponge(x, y, z);
      this.markAreaDirty(x - 15, z - 15, x + 15, z + 15);
  }

  public markAreaDirty(minX: number, minZ: number, maxX: number, maxZ: number) {
      const minCx = Math.floor(minX / CONFIG.CHUNK_SIZE);
      const maxCx = Math.floor(maxX / CONFIG.CHUNK_SIZE);
      const minCz = Math.floor(minZ / CONFIG.CHUNK_SIZE);
      const maxCz = Math.floor(maxZ / CONFIG.CHUNK_SIZE);
      for (let cx = minCx; cx <= maxCx; cx++) {
          for (let cz = minCz; cz <= maxCz; cz++) {
              const chunk = this.chunksByKey.get(packChunkKey(cx, cz));
              if (chunk) {
                  chunk.waterDirty = true;
                  this.dirtyWaterChunks.add(chunk);
                  chunk.lavaDirty = true;
                  this.dirtyLavaChunks.add(chunk);
              }
          }
      }
  }

  public getWaterLayers(x: number, y: number, z: number): number {
      return this.waterSimulator.getWater(x, y, z);
  }

  public markTerrainDirty(cx: number, cz: number) {
    const chunk = this.chunksByKey.get(packChunkKey(cx, cz));
    if (chunk) {
      chunk.terrainDirty = true;
      this.dirtyTerrainChunks.add(chunk);
    }
  }

  private applySingleBlockInvalidation(
    x: number,
    y: number,
    z: number,
    batchTouchedChunks?: Set<number>
  ): void {
    const vKey = packVoxelKey(x, y, z);
    this.waterSimulator.notifyBlockChanged(x, y, z, vKey);
    this.lavaSimulator.notifyBlockChanged(x, y, z, vKey);

    const cx = x >> 6;
    const cz = z >> 6;
    if (batchTouchedChunks) {
      batchTouchedChunks.add(packChunkKey(cx, cz));
    } else {
      this.markTerrainDirty(cx, cz);
    }
    this.portalViewRenderer.portalOppositeDirty = true;

    const world = EngineRuntimeBridge.getCurrentWorld();
    const mod = world
      ? ModifiedBlocksIndex.getBlockValueFast(world.id, world.modifiedBlocks, x, y, z, vKey)
      : undefined;

    if (mod === 0 || mod === undefined) {
      this.portalViewRenderer.checkClearFlashOnAirBlock(x, y, z);
    }

    // Use ModifiedBlocksIndex.lastChangePrevBlock (recorded on every store update) so normal stone/dirt
    // breaks use a 2-block seam margin instead of needlessly rebuilding 13-block emitter radius chunks.
    // Only fall back to margin 13 if no previous block was recorded for an air/delete mutation.
    const resolvedMargin = resolveBlockChangeBorderMargin(x, y, z, mod);
    const hasRecordedPrev = ModifiedBlocksIndex.lastChangePrevBlock.has(vKey);
    const effectiveMargin =
      !hasRecordedPrev && (mod === 0 || mod === undefined)
        ? 13
        : Math.max(2, resolvedMargin);

    markDirtySubChunksForBlockChangeInto(x, y, z, mod, this.recordDirtySubChunk, effectiveMargin);

    const lx = x - cx * CONFIG.CHUNK_SIZE;
    const lz = z - cz * CONFIG.CHUNK_SIZE;
    const markNeighbor = (nx: number, nz: number) => {
      if (batchTouchedChunks) {
        batchTouchedChunks.add(packChunkKey(nx, nz));
      } else {
        this.markTerrainDirty(nx, nz);
      }
    };

    const touchNegX = lx <= effectiveMargin;
    const touchPosX = lx >= CONFIG.CHUNK_SIZE - 1 - effectiveMargin;
    const touchNegZ = lz <= effectiveMargin;
    const touchPosZ = lz >= CONFIG.CHUNK_SIZE - 1 - effectiveMargin;

    if (touchNegX) markNeighbor(cx - 1, cz);
    if (touchPosX) markNeighbor(cx + 1, cz);
    if (touchNegZ) markNeighbor(cx, cz - 1);
    if (touchPosZ) markNeighbor(cx, cz + 1);
    if (touchNegX && touchNegZ) markNeighbor(cx - 1, cz - 1);
    if (touchPosX && touchNegZ) markNeighbor(cx + 1, cz - 1);
    if (touchNegX && touchPosZ) markNeighbor(cx - 1, cz + 1);
    if (touchPosX && touchPosZ) markNeighbor(cx + 1, cz + 1);
  }

  public notifyBlockChanged(x: number, y: number, z: number) {
    this.applySingleBlockInvalidation(x, y, z);
  }

  public notifyBlocksChangedBatch(positions: ReadonlyArray<{ x: number; y: number; z: number }>) {
    if (!positions || positions.length === 0) return;
    this.touchedChunkKeysScratch.clear();
    for (let i = 0; i < positions.length; i++) {
      const p = positions[i];
      this.applySingleBlockInvalidation(p.x, p.y, p.z, this.touchedChunkKeysScratch);
    }
    for (const cKey of this.touchedChunkKeysScratch) {
      const chunk = this.chunksByKey.get(cKey);
      if (chunk) {
        chunk.terrainDirty = true;
        this.dirtyTerrainChunks.add(chunk);
      }
    }
    this.touchedChunkKeysScratch.clear();
  }

  public rebuildChunkMesh(cx: number, cz: number) {
    this.markTerrainDirty(cx, cz);
  }

  public tick(delta: number = 0.016, camera?: THREE.Camera, gl?: THREE.WebGLRenderer) {
    TerrainMaterialRenderer.getInstance().sync();
    WaterRenderer.getInstance().sync();
    this.portalViewRenderer.tickPortalAnimation(delta, this.isInfernoRealm, this.activeChunks);
    // 0. Update atmospheric cloud wind, camera, 3-chunk vertical fog boundary uniforms, and active chunk fade-ins
    if (this.fadingChunks.size > 0) {
      const nowFadeMs = performance.now();
      for (const fc of this.fadingChunks) {
        if (fc.fadeStartMs === undefined || fc.state !== 'ready') {
          this.applyChunkTerrainMaterial(fc, this.material);
          fc.fadeStartMs = undefined;
          this.fadingChunks.delete(fc);
          continue;
        }
        const elapsedFade = nowFadeMs - fc.fadeStartMs;
        if (elapsedFade >= CHUNK_FADE_DURATION_MS) {
          this.applyChunkTerrainMaterial(fc, this.material);
          fc.fadeStartMs = undefined;
          this.fadingChunks.delete(fc);
        } else {
          const uFade = Math.max(0, Math.min(1, elapsedFade / CHUNK_FADE_DURATION_MS));
          const smoothFade = uFade * uFade * (3 - 2 * uFade);
          const stepIdx = Math.min(
            this.fadeMaterials.length - 1,
            Math.max(0, Math.floor(smoothFade * this.fadeMaterials.length))
          );
          this.applyChunkTerrainMaterial(fc, this.fadeMaterials[stepIdx]);
        }
      }
    }

    const cloudOffsets = (window as any).__cloudWindOffsets;
    if (camera) {
      const rtRenderTick = EngineRuntimeBridge.getRenderSettings();
      const renderDistChunks = this.lastRenderDist ?? rtRenderTick.renderDistance ?? CONFIG.DEFAULT_RENDER_DISTANCE;
      const horizonDistChunks = this.lastHorizonDist ?? rtRenderTick.horizonDistance ?? 44;
      const volFogUniforms = VolumetricFogSystem.getInstance().getUniforms();
      const fogBounds = computeAdaptiveFogHorizonBounds({
        renderDistance: renderDistChunks,
        horizonDistance: horizonDistChunks,
        lodDistanceFactor: this.lastLodFactor ?? 0.5,
        isInferno: this.isInfernoRealm,
        chunkSize: CONFIG.CHUNK_SIZE,
        fogDensity: volFogUniforms.uFog3DDensity.value,
        fogIntensity: this.metrics.distanceFog ? (this.metrics.fogIntensity ?? 0.8) : 0.0,
      });
      const verticalFogStartMeters = fogBounds.horizonStartMeters;
      const loadLimitMeters = fogBounds.chunkLoadLimitMeters;
      const silhouetteEndMeters = fogBounds.silhouetteEndMeters;

      // Detect vertical transition between Upper World (Y >= 0) and Inferno (Y < 0)
      const bedrockY = getBedrockZeroInternalY();
      const playerY = EngineRuntimeBridge.getPlayerPosition().y;
      const inInfernoY = playerY < bedrockY || camera.position.y < bedrockY;
      if (inInfernoY && this.forceInfernoPreload) {
        this.forceInfernoPreload = false;
      }
      const targetInferno = this.forceInfernoPreload || inInfernoY;
      if (targetInferno !== this.isInfernoRealm) {
        this.setVerticalRealm(
          targetInferno,
          Math.floor(camera.position.x / CONFIG.CHUNK_SIZE),
          Math.floor(camera.position.z / CONFIG.CHUNK_SIZE)
        );
      }

      SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uCameraWorldPos.value.copy(camera.position);
      SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uVerticalFogStartMeters.value = verticalFogStartMeters;
      SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uChunkLoadLimitMeters.value = loadLimitMeters;
      SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uSilhouetteEndMeters.value = silhouetteEndMeters;
      if (cloudOffsets) {
        SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uCloudWindOffsetLow.value.copy(cloudOffsets.windOffsetLow);
        SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uCloudWindOffsetDark.value.copy(cloudOffsets.windOffsetDark);
        SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uCloudWindOffsetHigh.value.copy(cloudOffsets.windOffsetHigh);
      }
    }

    // 1. Frame time & FPS profiling without string allocation
    this.frameCount++;
    this.frameTimeAcc += delta;
    if (this.frameTimeAcc >= 0.5) {
      this.metrics.fps = Math.round(this.frameCount / this.frameTimeAcc);
      this.metrics.frameTime = Math.round(((this.frameTimeAcc / this.frameCount) * 1000) * 10) / 10;
      this.metrics.geometryRebuildsPerSec = Math.round(this.rebuildCountThisSec / this.frameTimeAcc);
      this.frameCount = 0;
      this.frameTimeAcc = 0;
      this.rebuildCountThisSec = 0;
    }

    // 2. Decoupled fluid simulation (fixed timestep tick accumulator)
    let waterSimFrameMs = 0;
    this.waterSimAccumulator += delta;
    if (this.waterSimAccumulator >= 0.16) {
      const wt0 = performance.now();
      this.waterSimulator.tick();
      waterSimFrameMs += performance.now() - wt0;
      this.metrics.waterUpdateMs = Math.round(waterSimFrameMs * 100) / 100;
      this.waterSimAccumulator = 0;
    }

    // 2b. Slow, heavy, viscous lava fluid simulation (4x slower than water: 0.65s per step)
    let lavaSimFrameMs = 0;
    this.lavaSimAccumulator += delta;
    if (this.lavaSimAccumulator >= 0.65) {
      const lt0 = performance.now();
      this.lavaSimulator.tick();
      lavaSimFrameMs += performance.now() - lt0;
      this.lavaSimAccumulator = 0;
    }

    // 3. Rebuild dirty terrain chunks only (using specialized Set)
    if (this.dirtyTerrainChunks.size > 0) {
      const centerCx = this.lastUpdateCx ?? 0;
      const centerCz = this.lastUpdateCz ?? 0;
      let queuedAnyDirty = false;
      for (const chunk of this.dirtyTerrainChunks) {
        if (chunk.state === 'cached') {
          chunk.terrainDirty = true;
          continue;
        }
        const dist = Math.hypot(chunk.cx - centerCx, chunk.cz - centerCz);
        if (chunk.state === 'generating') {
          // Keep terrainDirty = true so finalizeChunk immediately queues the follow-up update
          // as soon as the in-flight worker completes without discarding the first mesh!
          chunk.terrainDirty = true;
          continue;
        }
        if (chunk.state === 'queued' && chunk.queuedTask && chunk.queuedTask.version === chunk.version) {
          chunk.queuedTask.priority = Math.min(chunk.queuedTask.priority, -10 + dist);
          chunk.queuedTask.isInferno = this.isInfernoRealm;
          chunk.terrainDirty = false;
          queuedAnyDirty = true;
          continue;
        }
        chunk.version++;
        chunk.state = 'queued';
        chunk.terrainDirty = false;
        const task: ChunkTask = {
          key: chunk.key,
          cx: chunk.cx,
          cz: chunk.cz,
          lod: chunk.lod,
          spanChunks: chunk.spanChunks ?? resolveSpanChunksForLod(chunk.lod),
          dist,
          priority: -10 + dist,
          version: chunk.version,
          isInferno: this.isInfernoRealm,
        };
        chunk.queuedTask = task;
        this.pushTaskToQueue(task);
        queuedAnyDirty = true;
      }
      this.dirtyTerrainChunks.clear();
      if (queuedAnyDirty) {
        this.processQueue();
      }
    }

    // 4. Rebuild dirty water & lava chunks with per-frame AdaptivePerformanceManager time budget
    const fluidBudgetMs = Math.max(1.5, AdaptivePerformanceManager.budgets.waterUpdateBudgetMs || 3.0);
    if (this.dirtyWaterChunks.size > 0) {
      const wMeshT0 = performance.now();
      let rebuiltW = 0;
      for (const chunk of this.dirtyWaterChunks) {
        if (!chunk.waterDirty) {
          this.dirtyWaterChunks.delete(chunk);
          continue;
        }
        this.rebuildWaterMesh(chunk);
        chunk.waterDirty = false;
        this.dirtyWaterChunks.delete(chunk);
        rebuiltW++;
        if (rebuiltW >= 1 && performance.now() - wMeshT0 >= fluidBudgetMs) {
          break;
        }
      }
      waterSimFrameMs += performance.now() - wMeshT0;
    }
    if (this.dirtyLavaChunks.size > 0) {
      const lMeshT0 = performance.now();
      let rebuiltL = 0;
      for (const chunk of this.dirtyLavaChunks) {
        if (!chunk.lavaDirty) {
          this.dirtyLavaChunks.delete(chunk);
          continue;
        }
        this.rebuildLavaMesh(chunk);
        chunk.lavaDirty = false;
        this.dirtyLavaChunks.delete(chunk);
        rebuiltL++;
        if (rebuiltL >= 1 && performance.now() - lMeshT0 >= fluidBudgetMs) {
          break;
        }
      }
      lavaSimFrameMs += performance.now() - lMeshT0;
    }

    if (waterSimFrameMs > 0) {
      PerformanceProfiler.accumulateStage('waterSimulationMs', waterSimFrameMs);
    }
    if (lavaSimFrameMs > 0) {
      PerformanceProfiler.accumulateStage('lavaSimulationMs', lavaSimFrameMs);
    }

    // 5. Process resolved worker chunk meshes with time-budgeted queue draining
    let meshesCreated = 0;
    const isInitialLoad = !EngineRuntimeBridge.isWorldLoaded();
    const adaptiveMaxMeshes = Math.max(2, AdaptivePerformanceManager.budgets.maxChunksFinalizedPerFrame || 4);
    const adaptiveFinalizeBudget = Math.max(2.0, AdaptivePerformanceManager.budgets.chunkFinalizeBudgetMs || 4.5);
    const maxMeshesPerCycle = isInitialLoad
      ? Math.max(CONFIG.MAX_MESHES_CREATED_PER_CYCLE, 32)
      : Math.max(CONFIG.MAX_MESHES_CREATED_PER_CYCLE, adaptiveMaxMeshes);
    const finalizeBudgetMs = isInitialLoad
      ? 28.0
      : Math.max(adaptiveFinalizeBudget, CONFIG.FRAME_UPLOAD_BUDGET_MS * 1.4);
    if (this.resolveQueue.length > 0) {
      const ct0 = performance.now();
      while (this.resolveQueue.length > 0 && meshesCreated < maxMeshesPerCycle) {
        if (meshesCreated > 0 && performance.now() - ct0 >= finalizeBudgetMs) {
          break;
        }
        const resolved = this.resolveQueue.shift()!;
        if (this.finalizeChunk(resolved.key, resolved.task, resolved.data)) {
          meshesCreated++;
        }
        if (resolved.data) {
          resolved.data.geometry = null;
          resolved.data.generatedChunkColumns = null;
          (resolved as { data: any }).data = null;
        }
      }
      if (meshesCreated > 0) {
        this.updateMetrics();
      }
      this.metrics.chunkProcessingMs = Math.round((performance.now() - ct0) * 100) / 100;
    }

    if (isInitialLoad && this.idleWorkers.length > 0 && this.requestQueue.length > 0) {
      this.processQueue();
    }
    this.syncWorkerAndMemoryMetrics();
    // 6. Camera Frustum Culling & Visibility Management (sets visible=false, no scene removal)
    if (camera) {
      this.syncAfterPlayerFrame(camera, gl, true);
    }
  }

  /**
   * Synchronizes camera-dependent shader uniforms, 2-level hierarchical frustum culling,
   * and live offscreen portal view rendering immediately after the camera pose is updated.
   */
  public syncAfterPlayerFrame(
    camera: THREE.Camera,
    gl?: THREE.WebGLRenderer,
    skipCameraUniformCopy: boolean = false
  ): void {
    if (!skipCameraUniformCopy) {
      SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uCameraWorldPos.value.copy(camera.position);
    }

    this.updateFrustumCulling(camera);
    if (gl) {
      this.portalViewRenderer.renderPortalView(
        gl,
        camera,
        this.culler.projScreenMatrix,
        this.isInfernoRealm,
        this.portalChunks,
        this.oppositeRealmChunks,
        this.ensureOppositePortalPreviewChunks.bind(this)
      );
    }
  }

  public update(
    rawPlayerCx: number, 
    rawPlayerCz: number, 
    renderDistance: number, 
    greedyMeshing: boolean = true, 
    lodDistanceFactor: number = 0.5,
    distanceFog: boolean = true,
    fogIntensity: number = 0.8,
    vegetationEnabled?: boolean,
    horizonDistance?: number,
    distantVegetationDensity?: number
  ) {
    const playerCx =
      this.forceInfernoPreload && this.preloadTargetChunk ? this.preloadTargetChunk.cx : rawPlayerCx;
    const playerCz =
      this.forceInfernoPreload && this.preloadTargetChunk ? this.preloadTargetChunk.cz : rawPlayerCz;
    const prevIsInferno = this.isInfernoRealm;
    if (!this.forceInfernoPreload) {
      const bedrockY = getBedrockZeroInternalY();
      const playerY = EngineRuntimeBridge.getPlayerPosition().y;
      this.isInfernoRealm = playerY < bedrockY;
    }
    const realmChanged = prevIsInferno !== this.isInfernoRealm;
    this.metrics.playerCx = playerCx;
    this.metrics.playerCz = playerCz;
    this.metrics.greedyMeshing = greedyMeshing;
    this.metrics.lodFactor = lodDistanceFactor;
    this.metrics.distanceFog = distanceFog;
    this.metrics.fogIntensity = fogIntensity;
    
    const rtRender = EngineRuntimeBridge.getRenderSettings();
    const effectiveVegetationEnabled =
      vegetationEnabled !== undefined
        ? vegetationEnabled
        : rtRender.vegetationEnabled && rtRender.grassDensity > 0;
    const rawHorizonDist = horizonDistance ?? rtRender.horizonDistance ?? 44;
    const adaptiveVisual = AdaptivePerformanceManager.getVisualState();
    const distantLodScale = adaptiveVisual.distantLodScale ?? 1.0;
    const rawDistantVeg =
      distantVegetationDensity ?? rtRender.distantVegetationDensity ?? 1.0;
    const effectiveDistantVeg =
      Math.round(Math.max(0, rawDistantVeg * (adaptiveVisual.distantVegetationDensityScale ?? 1.0)) * 20) / 20;
    const effectiveHorizonDist = Math.max(renderDistance, Math.min(80, Math.round(rawHorizonDist)));
    this.metrics.horizonDistance = effectiveHorizonDist;

    // Check if greedy meshing or vegetation visibility changed; if so, invalidate existing chunks to regenerate
    const greedyChanged = this.lastGreedyMeshing !== null && this.lastGreedyMeshing !== greedyMeshing;
    const lodChanged = this.lastLodFactor !== null && this.lastLodFactor !== lodDistanceFactor;
    const vegetationChanged =
      this.lastVegetationEnabled !== null && this.lastVegetationEnabled !== effectiveVegetationEnabled;
    const horizonChanged = this.lastHorizonDist !== null && this.lastHorizonDist !== effectiveHorizonDist;
    const distantLodScaleChanged =
      this.lastDistantLodScale !== null && Math.abs(this.lastDistantLodScale - distantLodScale) > 0.01;
    const distantVegChanged =
      this.lastDistantVeg !== null && Math.abs(this.lastDistantVeg - effectiveDistantVeg) >= 0.1;

    this.lastGreedyMeshing = greedyMeshing;
    this.lastLodFactor = lodDistanceFactor;
    this.lastVegetationEnabled = effectiveVegetationEnabled;
    this.lastHorizonDist = effectiveHorizonDist;
    this.lastDistantLodScale = distantLodScale;
    this.lastDistantVeg = effectiveDistantVeg;

    // Only perform the heavy area scan if we actually moved, render distance changed, or rendering settings changed
    if (
      greedyChanged ||
      lodChanged ||
      vegetationChanged ||
      horizonChanged ||
      distantLodScaleChanged ||
      distantVegChanged ||
      realmChanged ||
      this.lastUpdateCx !== playerCx ||
      this.lastUpdateCz !== playerCz ||
      this.lastRenderDist !== renderDistance
    ) {
      this.lastUpdateCx = playerCx;
      this.lastUpdateCz = playerCz;
      this.lastRenderDist = renderDistance;

      if (greedyChanged || vegetationChanged) {
        for (const ch of this.activeChunks.values()) {
          if (ch.state === 'cached') {
            ch.terrainDirty = true;
          }
        }
      }
      
      const needed = new Set<string>();
      let queueChanged = false;
      let activeChanged = false;
      const now = Date.now();
      const prevActiveLods = new Map<string, number>();
      for (const [k, ch] of this.activeChunks.entries()) {
        if (ch.state !== 'cached') {
          prevActiveLods.set(k, ch.lod);
        }
      }

      // 1. Hierarchical quadtree-disjoint grid across LOD 1, 2, 4, 8, 16, 32 (2x2), and 64 (4x4)
      const gridTiles = buildHorizonRenderGrid(
        playerCx,
        playerCz,
        {
          renderDistance,
          horizonDistance: effectiveHorizonDist,
          lodDistanceFactor,
          isInferno: this.isInfernoRealm,
          distantLodScale,
          hysteresisChunks: 0.65,
        },
        prevActiveLods
      );

      for (let gi = 0; gi < gridTiles.length; gi++) {
        const tile = gridTiles[gi];
        const { key, cx, cz, spanChunks, lod: targetLod, dist } = tile;
        needed.add(key);

        const chunk = this.activeChunks.get(key);
        if (!chunk) {
          const minX = cx * CONFIG.CHUNK_SIZE;
          const minZ = cz * CONFIG.CHUNK_SIZE;
          const worldSpan = CONFIG.CHUNK_SIZE * spanChunks;
          const initMinY = this.isInfernoRealm ? MIN_WORLD_Y + 38 : -64;
          const initMaxY = this.isInfernoRealm ? MIN_WORLD_Y + 558 : 160;
          const initBox = new THREE.Box3(
            new THREE.Vector3(minX, initMinY, minZ),
            new THREE.Vector3(minX + worldSpan, initMaxY, minZ + worldSpan)
          );
          const initSphere = new THREE.Sphere();
          initBox.getBoundingSphere(initSphere);
          const newChunk: ChunkState = {
            key,
            cx,
            cz,
            lod: targetLod,
            spanChunks,
            state: 'queued',
            version: 1,
            lastUsed: now,
            boundingBox: initBox,
            boundingSphere: initSphere,
          };
          if (spanChunks === 1 && targetLod <= 4) {
            const chunkWater = this.waterSimulator.getWaterInChunk(cx, cz);
            if (chunkWater.size > 0) {
              newChunk.waterData = new Map(chunkWater);
              newChunk.waterDirty = true;
              this.dirtyWaterChunks.add(newChunk);
              this.activeWaterChunks.add(newChunk);
            }
            const chunkLava = this.lavaSimulator.getLavaInChunk(cx, cz);
            if (chunkLava.size > 0) {
              newChunk.lavaData = new Map(chunkLava);
              newChunk.lavaDirty = true;
              this.dirtyLavaChunks.add(newChunk);
              this.activeLavaChunks.add(newChunk);
            }
          }
          this.activeChunks.set(key, newChunk);
          if (spanChunks === 1) {
            this.chunksByKey.set(packChunkKey(cx, cz), newChunk);
          }
          const task: ChunkTask = {
            key,
            cx,
            cz,
            lod: targetLod,
            spanChunks,
            distantVegetationDensity: effectiveDistantVeg,
            dist,
            priority: dist + (spanChunks > 1 ? 6 : 0),
            version: 1,
            isInferno: this.isInfernoRealm,
          };
          newChunk.queuedTask = task;
          this.pushTaskToQueue(task);
          queueChanged = true;
          activeChanged = true;
        } else {
          chunk.lastUsed = now;
          const inShadowRange = VoxelGeometryRenderer.getInstance().isChunkInShadowRange(targetLod, dist);
          if (chunk.sectionMeshes && chunk.sectionMeshes.length > 0) {
            if (chunk.fullMesh) {
              if (chunk.fullMesh.castShadow !== inShadowRange) chunk.fullMesh.castShadow = inShadowRange;
              if (chunk.fullMesh.receiveShadow !== inShadowRange) chunk.fullMesh.receiveShadow = inShadowRange;
            }
            for (let i = 0; i < chunk.sectionMeshes.length; i++) {
              const sm = chunk.sectionMeshes[i].mesh;
              if (sm.castShadow !== inShadowRange) sm.castShadow = inShadowRange;
              if (sm.receiveShadow !== inShadowRange) sm.receiveShadow = inShadowRange;
            }
          } else if (chunk.mesh) {
            if (chunk.mesh.castShadow !== inShadowRange) chunk.mesh.castShadow = inShadowRange;
            if (chunk.mesh.receiveShadow !== inShadowRange) chunk.mesh.receiveShadow = inShadowRange;
          }

          chunk.desiredLod = targetLod;
          chunk.desiredDist = dist;
          const needsLodRebuild = chunk.state === 'ready' && chunk.lod !== targetLod;
          const needsGreedyRebuild = chunk.state === 'ready' && greedyChanged;
          const needsVegetationRebuild =
            chunk.state === 'ready' && (vegetationChanged || (targetLod >= 8 && distantVegChanged));
          const chunkTargetInferno =
            chunk.state === 'ready'
              ? Boolean(chunk.isInferno)
              : Boolean((chunk.activeTask ?? chunk.queuedTask)?.isInferno);
          const needsRealmRebuild =
            chunk.state !== 'cached' && chunkTargetInferno !== this.isInfernoRealm;

          if (needsLodRebuild || needsGreedyRebuild || needsVegetationRebuild || needsRealmRebuild) {
            if (needsRealmRebuild) {
              this.disposeTerrainMeshes(chunk);
            }
            this.cancelTask(chunk);
            chunk.state = 'queued';
            const task: ChunkTask = {
              key,
              cx,
              cz,
              lod: targetLod,
              spanChunks,
              distantVegetationDensity: effectiveDistantVeg,
              dist,
              priority: this.forceInfernoPreload && dist <= 1.5 ? -20 + dist : dist + (spanChunks > 1 ? 6 : 0),
              version: chunk.version,
              isInferno: this.isInfernoRealm,
            };
            chunk.queuedTask = task;
            this.pushTaskToQueue(task);
            queueChanged = true;
          } else if (chunk.state === 'cached') {
            if (
              chunk.mesh &&
              !chunk.terrainDirty &&
              chunk.lod === targetLod &&
              Boolean(chunk.isInferno) === this.isInfernoRealm
            ) {
              chunk.state = 'ready';
              chunk.wasInFrustum = undefined;
              this.addToScene(chunk);
              this.culler.applyChunkFrustumVisibility(chunk, this.isInfernoRealm);
              this.culler.cameraDirty = true;
              if (chunk.waterData && chunk.waterData.size > 0) {
                this.activeWaterChunks.add(chunk);
              }
              if (chunk.lavaData && chunk.lavaData.size > 0) {
                this.activeLavaChunks.add(chunk);
              }
            } else {
              chunk.terrainDirty = false;
              this.disposeTerrainMeshes(chunk);
              chunk.version++;
              chunk.state = 'queued';
              const task: ChunkTask = {
                key,
                cx,
                cz,
                lod: targetLod,
                spanChunks,
                distantVegetationDensity: effectiveDistantVeg,
                dist,
                priority: this.forceInfernoPreload && dist <= 1.5 ? -20 + dist : dist + (spanChunks > 1 ? 6 : 0),
                version: chunk.version,
                isInferno: this.isInfernoRealm,
              };
              chunk.queuedTask = task;
              this.pushTaskToQueue(task);
              queueChanged = true;
            }
          } else if (chunk.state === 'queued') {
            const task = chunk.queuedTask;
            if (task && task.version === chunk.version) {
              task.priority =
                this.forceInfernoPreload && dist <= 1.5 ? -20 + dist : dist + (spanChunks > 1 ? 6 : 0);
              task.lod = targetLod;
              task.spanChunks = spanChunks;
              task.distantVegetationDensity = effectiveDistantVeg;
              task.isInferno = this.isInfernoRealm;
            }
          } else if (
            chunk.state === 'generating' &&
            (Boolean(chunk.generatingIsInferno ?? chunk.isInferno) !== this.isInfernoRealm ||
              greedyChanged ||
              vegetationChanged)
          ) {
            this.cancelTask(chunk);
            chunk.state = 'queued';
            const task: ChunkTask = {
              key,
              cx,
              cz,
              lod: targetLod,
              spanChunks,
              distantVegetationDensity: effectiveDistantVeg,
              dist,
              priority: this.forceInfernoPreload && dist <= 1.5 ? -20 + dist : dist + (spanChunks > 1 ? 6 : 0),
              version: chunk.version,
              isInferno: this.isInfernoRealm,
            };
            chunk.queuedTask = task;
            this.pushTaskToQueue(task);
            queueChanged = true;
          }
        }
      }
      
      // 2. Remove out-of-bounds chunks and apply Dual LRU Cache (count + byte budget)
      const cachedEntries: Array<[string, ChunkState]> = [];
      for (const [key, chunk] of this.activeChunks.entries()) {
        if (!needed.has(key)) {
          if (chunk.state === 'ready' || chunk.state === 'generating' || chunk.state === 'queued') {
            this.culler.setChunkAllInvisible(chunk);
            this.removeFromScene(chunk);

            chunk.state = 'cached';
            this.culler.cameraDirty = true;
            this.cancelTask(chunk);
            this.fadingChunks.delete(chunk);
            this.activeWaterChunks.delete(chunk);
            this.dirtyWaterChunks.delete(chunk);
            this.activeLavaChunks.delete(chunk);
            this.dirtyLavaChunks.delete(chunk);
            this.dirtyTerrainChunks.delete(chunk);
          }
          if (chunk.state === 'cached') {
            cachedEntries.push([key, chunk]);
          }
        }
      }
      
      // Dual LRU cleanup: evict cached chunks when count > budgetMaxChunks OR total bytes > maxCachedBufferMb
      const adaptiveMaxChunks =
        AdaptivePerformanceManager.budgets.maxCachedChunks > 0
          ? Math.min(CONFIG.CACHE_LIMIT, AdaptivePerformanceManager.budgets.maxCachedChunks)
          : CONFIG.CACHE_LIMIT;
      const adaptiveMaxBytes =
        Math.max(48, AdaptivePerformanceManager.budgets.maxCachedBufferMb || 256) * 1024 * 1024;
      if (
        cachedEntries.length > adaptiveMaxChunks ||
        (this.totalChunkBufferBytes > adaptiveMaxBytes && cachedEntries.length > 0)
      ) {
        cachedEntries.sort((a, b) => {
          const dt = a[1].lastUsed - b[1].lastUsed;
          if (Math.abs(dt) > 3500) return dt;
          return (b[1].lod - a[1].lod) || dt;
        });
        let remainingCached = cachedEntries.length;
        for (const [key, chunk] of cachedEntries) {
          if (remainingCached <= adaptiveMaxChunks && this.totalChunkBufferBytes <= adaptiveMaxBytes) {
            break;
          }
          this.disposeChunkMeshes(chunk);
          this.activeChunks.delete(key);
          if ((chunk.spanChunks ?? 1) === 1) {
            this.chunksByKey.delete(packChunkKey(chunk.cx, chunk.cz));
          }
          remainingCached--;
          activeChanged = true;
        }
      }
      
      // 3. Clean up request queue (remove stale requests)
      if (queueChanged) {
        const prevQueueLen = this.requestQueue.length;
        this.requestQueue = this.requestQueue.filter(t => {
          const tKey = t.key ?? `${t.cx},${t.cz}`;
          const c = t.isOppositePreview
            ? this.oppositeRealmChunks.get(tKey)
            : t.key
            ? this.activeChunks.get(tKey)
            : this.chunksByKey.get(packChunkKey(t.cx, t.cz));
          return c && c.version === t.version && c.state === 'queued';
        });
        const droppedStale = prevQueueLen - this.requestQueue.length;
        if (droppedStale > 0) {
          PerformanceProfiler.staleChunkTasks += droppedStale;
        }
        this.metrics.queued = this.requestQueue.length;
        this.processQueue();
      }
      
      if (activeChanged) {
        this.activeChunkList = Array.from(this.activeChunks.values());
      }

      this.updateMetrics();
    } else {
      this.processQueue();
    }
  }
  
  private updateMetrics() {
    let rendered = 0;
    let terrainCount = 0;
    let naturalWaterCount = 0;
    let dynamicWaterCount = 0;
    let torchCount = 0;
    let loadedCount = 0;
    let cachedCount = 0;
    let l1 = 0;
    let l2 = 0;
    let l4 = 0;
    let l8 = 0;
    let l16 = 0;
    let l32 = 0;
    let l64 = 0;

    let totalSubchunks = 0;
    const list = this.activeChunkList;
    const len = list.length;
    for (let i = 0; i < len; i++) {
      const c = list[i];
      if (c.state === 'ready' || c.mesh) {
        loadedCount++;
        if (c.lod === 64) l64++;
        else if (c.lod === 32) l32++;
        else if (c.lod === 16) l16++;
        else if (c.lod === 8) l8++;
        else if (c.lod === 4) l4++;
        else if (c.lod === 2) l2++;
        else l1++;

        if (c.sectionMeshes) {
          totalSubchunks += c.sectionMeshes.length;
        } else if (c.mesh) {
          totalSubchunks += 1;
        }
        if (c.mesh) terrainCount++;
        if (c.naturalWaterMesh) naturalWaterCount++;
        if (c.waterMesh) dynamicWaterCount++;
        if (c.torchMesh) torchCount++;
        if (c.mesh && c.state !== 'cached') rendered++;
      } else if (c.state === 'cached') {
        cachedCount++;
      }
    }

    this.metrics.rendered = rendered;
    this.metrics.loadedChunks = loadedCount;
    this.metrics.cachedChunks = cachedCount;
    this.metrics.lod1Chunks = l1;
    this.metrics.lod2Chunks = l2;
    this.metrics.lod4Chunks = l4;
    this.metrics.lod8Chunks = l8;
    this.metrics.lod16Chunks = l16;
    this.metrics.lod32Chunks = l32;
    this.metrics.lod64Chunks = l64;
    this.metrics.horizonChunks = l8 + l16 + l32 + l64;
    this.metrics.terrainMeshCount = terrainCount;
    this.metrics.naturalWaterMeshCount = naturalWaterCount;
    this.metrics.dynamicWaterMeshCount = dynamicWaterCount;
    this.metrics.torchMeshCount = torchCount;
    this.metrics.activeWaterChunks = this.activeWaterChunks.size;
    this.metrics.dirtyWaterChunks = this.dirtyWaterChunks.size;
    this.metrics.dirtyTerrainChunks = this.dirtyTerrainChunks.size;
    this.metrics.queuedChunks = this.requestQueue.length;
    this.metrics.queued = this.requestQueue.length;
    this.metrics.generatingChunks = this.workers.length - this.idleWorkers.length;
    this.metrics.generating = this.metrics.generatingChunks;
    PerformanceProfiler.updateChunkVisibilityMetrics({
      activeChunks: this.activeChunks.size,
      loadedChunks: loadedCount,
      cachedChunks: cachedCount,
    });
  }
  
  public drainInitialLoadQueue(maxMeshes: number = 32, budgetMs: number = 28.0): number {
    if (this.dirtyTerrainChunks.size > 0) {
      const centerCx = this.lastUpdateCx ?? 0;
      const centerCz = this.lastUpdateCz ?? 0;
      let queuedAnyDirty = false;
      for (const chunk of this.dirtyTerrainChunks) {
        if (chunk.state === 'cached') {
          chunk.terrainDirty = true;
          continue;
        }
        const dist = Math.hypot(chunk.cx - centerCx, chunk.cz - centerCz);
        if (chunk.state === 'generating') {
          chunk.terrainDirty = true;
          continue;
        }
        if (chunk.state === 'queued' && chunk.queuedTask && chunk.queuedTask.version === chunk.version) {
          chunk.queuedTask.priority = Math.min(chunk.queuedTask.priority, -10 + dist);
          chunk.queuedTask.isInferno = this.isInfernoRealm;
          chunk.terrainDirty = false;
          queuedAnyDirty = true;
          continue;
        }
        chunk.version++;
        chunk.state = 'queued';
        chunk.terrainDirty = false;
        const task: ChunkTask = {
          cx: chunk.cx,
          cz: chunk.cz,
          lod: chunk.lod,
          dist,
          priority: -10 + dist,
          version: chunk.version,
          isInferno: this.isInfernoRealm,
        };
        chunk.queuedTask = task;
        this.pushTaskToQueue(task);
        queuedAnyDirty = true;
      }
      this.dirtyTerrainChunks.clear();
      if (queuedAnyDirty) {
        this.processQueue();
      }
    }

    let meshesCreated = 0;
    if (this.resolveQueue.length > 0) {
      const ct0 = performance.now();
      while (this.resolveQueue.length > 0 && meshesCreated < maxMeshes) {
        if (meshesCreated > 0 && performance.now() - ct0 >= budgetMs) {
          break;
        }
        const resolved = this.resolveQueue.shift()!;
        if (this.finalizeChunk(resolved.key, resolved.task, resolved.data)) {
          meshesCreated++;
        }
        if (resolved.data) {
          resolved.data.geometry = null;
          resolved.data.generatedChunkColumns = null;
          (resolved as { data: any }).data = null;
        }
      }
      if (meshesCreated > 0) {
        this.updateMetrics();
      }
      this.metrics.chunkProcessingMs = Math.round((performance.now() - ct0) * 100) / 100;
    }

    if (this.idleWorkers.length > 0 && this.requestQueue.length > 0) {
      this.processQueue();
    }
    this.syncWorkerAndMemoryMetrics();
    return meshesCreated;
  }

  public getInitialLoadingProgress(): number {
    return this.getWorldLoadingStatus().progress;
  }

  public getWorldLoadingStatus(): {
    total: number;
    readyCount: number;
    innerTotal: number;
    innerReady: number;
    playableTotal: number;
    playableReady: number;
    playableChunksReady: boolean;
    pendingTasks: number;
    allChunksReady: boolean;
    progress: number;
  } {
    if (this.activeChunks.size === 0) {
      return {
        total: 0,
        readyCount: 0,
        innerTotal: 0,
        innerReady: 0,
        playableTotal: 0,
        playableReady: 0,
        playableChunksReady: false,
        pendingTasks: 0,
        allChunksReady: false,
        progress: 0,
      };
    }

    const centerCx = this.lastUpdateCx ?? 0;
    const centerCz = this.lastUpdateCz ?? 0;
    const playableRadius = Math.min(this.lastRenderDist ?? CONFIG.DEFAULT_RENDER_DISTANCE, 3.2);
    const playableRadiusSq = playableRadius * playableRadius;

    let total = 0;
    let readyCount = 0;
    let innerTotal = 0;
    let innerReady = 0;
    let playableTotal = 0;
    let playableReady = 0;

    this.activeChunks.forEach((c) => {
      if (c.state === 'cached') return;
      total++;
      const isCleanReady = c.state === 'ready' && !c.terrainDirty && !c.waterDirty && !c.lavaDirty;
      if (isCleanReady) readyCount++;
      if (c.lod <= 4) {
        innerTotal++;
        if (isCleanReady) innerReady++;
      }
      const dcx = c.cx - centerCx;
      const dcz = c.cz - centerCz;
      if (dcx * dcx + dcz * dcz <= playableRadiusSq) {
        playableTotal++;
        if (isCleanReady) playableReady++;
      }
    });

    const pendingTasks =
      this.requestQueue.length +
      this.resolveQueue.length +
      this.dirtyTerrainChunks.size +
      this.dirtyWaterChunks.size +
      this.dirtyLavaChunks.size;

    const playableChunksReady = playableTotal > 0 && playableReady === playableTotal;
    const allChunksReady = total > 0 && readyCount === total && pendingTasks === 0;
    const progress =
      playableTotal > 0 ? playableReady / playableTotal : total > 0 ? readyCount / total : 0;

    return {
      total,
      readyCount,
      innerTotal,
      innerReady,
      playableTotal,
      playableReady,
      playableChunksReady,
      pendingTasks,
      allChunksReady,
      progress,
    };
  }
  
  /**
   * Applies batched seasonal climate block mutations (surface water freezing to ice, snow accumulation,
   * and gradual spring thaw) without polluting the player's modifiedBlocks dictionary.
   */
  public applyClimateBlockMutations(
    changes: Array<{ x: number; y: number; z: number; blockId: number; isRevert: boolean }>
  ): void {
    if (!changes || changes.length === 0) return;
    this.touchedChunkKeysScratch.clear();

    for (let i = 0; i < changes.length; i++) {
      const c = changes[i];
      const key = `${c.x},${c.y},${c.z}`;
      if (c.isRevert) {
        if (this.climateModifiedBlocks[key] !== undefined) {
          delete this.climateModifiedBlocks[key];
          if (this.climateModifiedCount > 0) this.climateModifiedCount--;
        }
      } else {
        if (this.climateModifiedBlocks[key] === undefined) {
          this.climateModifiedCount++;
        }
        this.climateModifiedBlocks[key] = c.blockId;
      }

      const cx = c.x >> 6;
      const cz = c.z >> 6;
      this.touchedChunkKeysScratch.add(packChunkKey(cx, cz));
      const lx = c.x - cx * CONFIG.CHUNK_SIZE;
      const lz = c.z - cz * CONFIG.CHUNK_SIZE;
      if (lx === 0) this.touchedChunkKeysScratch.add(packChunkKey(cx - 1, cz));
      else if (lx === CONFIG.CHUNK_SIZE - 1) this.touchedChunkKeysScratch.add(packChunkKey(cx + 1, cz));
      if (lz === 0) this.touchedChunkKeysScratch.add(packChunkKey(cx, cz - 1));
      else if (lz === CONFIG.CHUNK_SIZE - 1) this.touchedChunkKeysScratch.add(packChunkKey(cx, cz + 1));
    }

    for (const cKey of this.touchedChunkKeysScratch) {
      const chunk = this.chunksByKey.get(cKey);
      if (chunk && chunk.state === 'ready' && chunk.lod <= 2) {
        chunk.terrainDirty = true;
        this.dirtyTerrainChunks.add(chunk);
      }
    }
    this.touchedChunkKeysScratch.clear();
  }

  public dispose() {
    GlobalClimateManager.getInstance().saveActiveWorldClimate();
    this.climateModifiedBlocks = {};
    this.climateModifiedCount = 0;
    if (this.unsubscribeHydration) {
      this.unsubscribeHydration();
      this.unsubscribeHydration = undefined;
    }
    if (this.workerInitTimer !== null) {
      clearTimeout(this.workerInitTimer);
      this.workerInitTimer = null;
    }
    WorldPersistenceManager.flushPendingChunks().catch(() => {});
    const workerCount = this.workers.length;
    for (let i = 0; i < workerCount; i++) {
      const w = this.workers[i];
      w.onmessage = null;
      w.onerror = null;
      w.terminate();
    }
    if (workerCount > 0) {
      PerformanceProfiler.recordResourceDisposed('workers', workerCount);
    }
    this.workers.length = 0;
    this.idleWorkers.length = 0;
    this.resolveQueue.length = 0;
    this.requestQueue = [];
    this.reqCallbacks.clear();
    this.reqWorkers.clear();

    this.activeChunks.forEach(c => this.disposeChunkMeshes(c));
    this.activeChunks.clear();
    this.activeChunkList.length = 0;
    this.chunksByKey.clear();
    this.oppositeRealmChunks.forEach(c => this.disposeChunkMeshes(c));
    this.oppositeRealmChunks.clear();
    this.portalChunks.clear();
    this.activeWaterChunks.clear();
    this.dirtyWaterChunks.clear();
    this.activeLavaChunks.clear();
    this.dirtyLavaChunks.clear();
    this.dirtyTerrainChunks.clear();
    this.touchedChunkKeysScratch.clear();

    this.fadingChunks.clear();
    for (const fm of this.fadeMaterials) {
      fm.dispose();
    }
    this.fadeMaterials.length = 0;

    this.waterSimulator.reset();
    this.lavaSimulator.reset();
    shrinkFluidScratchBuffers();

    this.portalViewRenderer.dispose();
    PerformanceProfiler.removeMemoryBufferEntry('chunk_lod1');
    PerformanceProfiler.removeMemoryBufferEntry('chunk_lod2');
    PerformanceProfiler.removeMemoryBufferEntry('chunk_lod4');
    PerformanceProfiler.removeMemoryBufferEntry('chunk_horizon');
    PerformanceProfiler.removeMemoryBufferEntry('chunk_fluid_pools');
    this.totalChunkBufferBytes = 0;
    this.lod1BufferBytes = 0;
    this.lod2BufferBytes = 0;
    this.lod4BufferBytes = 0;
    this.horizonBufferBytes = 0;
    const atlasImg = this.atlasTexture.image as { width?: number; height?: number } | undefined;
    if (atlasImg?.width && atlasImg?.height) {
      PerformanceProfiler.recordResourceDisposed('textures', 1);
    }
    this.torchGeometry.dispose();
    this.torchMaterial.dispose();
    this.material.dispose();
    if (this.waterMaterial.map) {
      this.waterMaterial.map.dispose();
      this.waterMaterial.map = null;
    }
    this.waterMaterial.dispose();
    this.crystalMaterial.dispose();
    PerformanceProfiler.recordResourceDisposed('materials', 7);
    releaseTerrainAtlasTexture();
    PerformanceProfiler.updateWorkerPoolState({
      workerCount: 0,
      busyWorkers: 0,
      idleWorkers: 0,
      queuedTasks: 0,
      resolvingTasks: 0,
      avgQueueAgeMs: 0,
      maxQueueAgeMs: 0,
    });
  }

  /**
   * Ensures a lightweight 3x3 chunk window around (centerCx, centerCz) in the opposite dimension
   * is generated into `oppositeRealmChunks` for live see-through portal rendering and 0ms crossing.
   */
  public ensureOppositePortalPreviewChunks(centerCx: number, centerCz: number, forceRebuild = false): void {
    const oppositeIsInferno = !this.isInfernoRealm;
    this.portalViewRenderer.portalFocusChunk = { cx: centerCx, cz: centerCz };
    const now = Date.now();
    let queuedAny = false;
    const initMinY = oppositeIsInferno ? MIN_WORLD_Y + 38 : -64;
    const initMaxY = oppositeIsInferno ? MIN_WORLD_Y + 558 : 160;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const cx = centerCx + dx;
        const cz = centerCz + dz;
        const key = `${cx},${cz}`;
        const dist = Math.hypot(dx, dz);
        let oppChunk = this.oppositeRealmChunks.get(key);

        if (!oppChunk) {
          const minX = cx * CONFIG.CHUNK_SIZE;
          const minZ = cz * CONFIG.CHUNK_SIZE;
          const initBox = new THREE.Box3(
            new THREE.Vector3(minX, initMinY, minZ),
            new THREE.Vector3(minX + CONFIG.CHUNK_SIZE, initMaxY, minZ + CONFIG.CHUNK_SIZE)
          );
          const initSphere = new THREE.Sphere();
          initBox.getBoundingSphere(initSphere);
          oppChunk = {
            cx,
            cz,
            lod: 1,
            state: 'queued',
            version: 1,
            lastUsed: now,
            isInferno: oppositeIsInferno,
            boundingBox: initBox,
            boundingSphere: initSphere,
          };
          this.oppositeRealmChunks.set(key, oppChunk);
          const task: ChunkTask = {
            cx,
            cz,
            lod: 1,
            dist,
            priority: 2.2 + dist,
            version: 1,
            isInferno: oppositeIsInferno,
            isOppositePreview: true,
          };
          oppChunk.queuedTask = task;
          this.pushTaskToQueue(task);
          queuedAny = true;
        } else if (
          forceRebuild ||
          Boolean(oppChunk.isInferno) !== oppositeIsInferno ||
          (oppChunk.state === 'queued' && !oppChunk.queuedTask)
        ) {
          this.cancelTask(oppChunk);
          oppChunk.state = 'queued';
          oppChunk.isInferno = oppositeIsInferno;
          const task: ChunkTask = {
            cx,
            cz,
            lod: 1,
            dist,
            priority: 2.2 + dist,
            version: oppChunk.version,
            isInferno: oppositeIsInferno,
            isOppositePreview: true,
          };
          oppChunk.queuedTask = task;
          this.pushTaskToQueue(task);
          queuedAny = true;
        }
      }
    }

    // Evict opposite preview chunks far from the active portal focus to keep memory footprint tiny
    if (this.oppositeRealmChunks.size > 12) {
      for (const [k, c] of this.oppositeRealmChunks.entries()) {
        if (Math.abs(c.cx - centerCx) > 2 || Math.abs(c.cz - centerCz) > 2) {
          this.cancelTask(c);
          this.disposeChunkMeshes(c);
          this.oppositeRealmChunks.delete(k);
        }
      }
    }

    if (queuedAny) {
      this.processQueue();
    }
  }

  /**
   * Called when a vertical Hellstone & Fire portal is ignited so both the source chunk
   * and the opposite-dimension counterpart chunk rebuild immediately, while emitting
   * a 3-second blinding red ignition flash that subsides to reveal the live portal view.
   */
  public notifyPortalActivated(result: PortalActivationResult): void {
    const { srcCx, srcCz } = this.portalViewRenderer.triggerActivationFlash(result);

    for (let i = 0; i < result.touchedChunks.length; i++) {
      const tc = result.touchedChunks[i];
      if (tc.isInferno === this.isInfernoRealm) {
        this.markTerrainDirty(tc.cx, tc.cz);
      }
    }

    this.ensureOppositePortalPreviewChunks(srcCx, srcCz, true);
    this.portalViewRenderer.portalOppositeDirty = true;
  }

  /**
   * Instantly swaps pre-cached opposite-dimension chunks into the active scene when the player walks
   * through an Immersive Portal, achieving 0ms dimension transition and immediate reverse portal view.
   */
  public instantSwitchRealm(
    destIsInferno: boolean,
    destX: number,
    _destY: number,
    destZ: number
  ): void {
    if (this.isInfernoRealm === destIsInferno) return;
    this.portalViewRenderer.clearPortalActivationFlash();

    const destCx = Math.floor(destX / CONFIG.CHUNK_SIZE);
    const destCz = Math.floor(destZ / CONFIG.CHUNK_SIZE);
    this.isInfernoRealm = destIsInferno;
    this.portalViewRenderer.portalOppositeDirty = true;
    this.dirtyTerrainChunks.clear();
    if (this.portalViewRenderer.portalMaterial.uniforms) {
      this.portalViewRenderer.portalMaterial.uniforms.uIsInfernoSource.value = destIsInferno ? 1.0 : 0.0;
    }

    const newOppositeMap = new Map<string, ChunkState>();
    const oppositeGroup = this.portalViewRenderer.oppositeRealmGroup;

    // 1. Move nearby ready chunks of the old realm into newOppositeMap & oppositeRealmGroup
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const key = `${destCx + dx},${destCz + dz}`;
        const prevActive = this.activeChunks.get(key);
        if (
          prevActive &&
          prevActive.state === 'ready' &&
          prevActive.mesh &&
          Boolean(prevActive.isInferno) === !destIsInferno
        ) {
          this.removeFromScene(prevActive);
          if (prevActive.fullMesh) {
            oppositeGroup.add(prevActive.fullMesh);
            prevActive.fullMesh.visible = true;
          }
          if (prevActive.sectionMeshes) {
            for (let i = 0; i < prevActive.sectionMeshes.length; i++) {
              const sm = prevActive.sectionMeshes[i].mesh;
              oppositeGroup.add(sm);
              sm.visible = !prevActive.fullMesh;
            }
          }
          if (prevActive.torchMesh) {
            oppositeGroup.add(prevActive.torchMesh);
            prevActive.torchMesh.visible = true;
          }
          if (prevActive.naturalWaterMesh) {
            oppositeGroup.add(prevActive.naturalWaterMesh);
            prevActive.naturalWaterMesh.visible = true;
          }
          if (prevActive.crystalMesh) {
            oppositeGroup.add(prevActive.crystalMesh);
            prevActive.crystalMesh.visible = true;
          }
          newOppositeMap.set(key, prevActive);
          this.activeChunks.delete(key);
          this.chunksByKey.delete(packChunkKey(prevActive.cx, prevActive.cz));
        }
      }
    }

    // 2. Dispose old-realm terrain meshes on remaining active chunks so old dimension blocks never linger
    const initMinY = destIsInferno ? MIN_WORLD_Y + 38 : -64;
    const initMaxY = destIsInferno ? MIN_WORLD_Y + 558 : 160;
    for (const [key, chunk] of this.activeChunks.entries()) {
      if (Boolean(chunk.isInferno) !== destIsInferno) {
        this.cancelTask(chunk);
        this.disposeChunkMeshes(chunk);
        this.activeChunks.delete(key);
        if ((chunk.spanChunks ?? 1) === 1) {
          this.chunksByKey.delete(packChunkKey(chunk.cx, chunk.cz));
        }
      }
    }

    // 3. Move pre-loaded (or in-flight generating) opposite-realm chunks into activeChunks & main scene group immediately!
    for (const [key, oppChunk] of this.oppositeRealmChunks.entries()) {
      if (
        oppChunk.state === 'ready' &&
        oppChunk.mesh &&
        Boolean(oppChunk.isInferno) === destIsInferno
      ) {
        const existing = this.activeChunks.get(key);
        if (existing) {
          this.cancelTask(existing);
          this.disposeChunkMeshes(existing);
        }
        this.addToScene(oppChunk);
        if (oppChunk.fullMesh) {
          oppChunk.fullMesh.visible = true;
          if (oppChunk.sectionMeshes) {
            for (let i = 0; i < oppChunk.sectionMeshes.length; i++) {
              oppChunk.sectionMeshes[i].mesh.visible = false;
            }
          }
        } else if (oppChunk.sectionMeshes) {
          for (let i = 0; i < oppChunk.sectionMeshes.length; i++) {
            oppChunk.sectionMeshes[i].mesh.visible = true;
          }
        }
        if (oppChunk.portalMesh) oppChunk.portalMesh.visible = true;
        if (oppChunk.naturalWaterMesh) oppChunk.naturalWaterMesh.visible = true;
        if (oppChunk.torchMesh) oppChunk.torchMesh.visible = true;
        if (oppChunk.crystalMesh) oppChunk.crystalMesh.visible = true;
        oppChunk.wasInFrustum = true;
        this.activeChunks.set(key, oppChunk);
        this.chunksByKey.set(packChunkKey(oppChunk.cx, oppChunk.cz), oppChunk);
      } else if (
        oppChunk.state === 'generating' &&
        Boolean(oppChunk.generatingIsInferno ?? oppChunk.isInferno) === destIsInferno &&
        oppChunk.activeTask
      ) {
        // Keep the in-flight worker task running and route its completion directly into activeChunks!
        oppChunk.activeTask.isOppositePreview = false;
        if (!oppChunk.boundingBox) {
          const minX = oppChunk.cx * CONFIG.CHUNK_SIZE;
          const minZ = oppChunk.cz * CONFIG.CHUNK_SIZE;
          oppChunk.boundingBox = new THREE.Box3(
            new THREE.Vector3(minX, initMinY, minZ),
            new THREE.Vector3(minX + CONFIG.CHUNK_SIZE, initMaxY, minZ + CONFIG.CHUNK_SIZE)
          );
          oppChunk.boundingSphere = new THREE.Sphere();
          oppChunk.boundingBox.getBoundingSphere(oppChunk.boundingSphere);
        }
        this.activeChunks.set(key, oppChunk);
        this.chunksByKey.set(packChunkKey(oppChunk.cx, oppChunk.cz), oppChunk);
      } else {
        this.cancelTask(oppChunk);
        this.disposeChunkMeshes(oppChunk);
      }
    }

    this.oppositeRealmChunks = newOppositeMap;
    this.activeChunkList = Array.from(this.activeChunks.values());
    this.culler.cameraDirty = true;

    // 4. Force full horizon scan around (destCx, destCz) so every needed chunk (including any 3x3 chunk that wasn't ready) is created & queued
    this.requestQueue = [];
    this.lastUpdateCx = null;
    this.lastUpdateCz = null;
    const st = EngineRuntimeBridge.getRenderSettings();
    this.update(
      destCx,
      destCz,
      st.renderDistance,
      st.greedyMeshingEnabled,
      st.lodDistanceFactor,
      st.distanceFogEnabled,
      st.distanceFogIntensity,
      st.vegetationEnabled && st.grassDensity > 0
    );

    // 5. Ensure any missing chunks in the 3x3 opposite preview window are queued
    this.ensureOppositePortalPreviewChunks(destCx, destCz, false);
    this.processQueue();
  }

  /**
   * Switches active chunk generation between the Upper World (Y >= 0) and the Inferno (Y = -1 .. -520)
   * and prioritizes the target arrival chunks.
   */
  public setVerticalRealm(isInferno: boolean, focusCx?: number, focusCz?: number): void {
    this.portalViewRenderer.clearPortalActivationFlash();
    this.isInfernoRealm = isInferno;
    this.requestQueue = [];
    this.dirtyTerrainChunks.clear();
    const centerCx = focusCx ?? this.lastUpdateCx ?? 0;
    const centerCz = focusCz ?? this.lastUpdateCz ?? 0;
    const initMinY = isInferno ? MIN_WORLD_Y + 38 : -64;
    const initMaxY = isInferno ? MIN_WORLD_Y + 558 : 160;

    for (const chunk of this.activeChunks.values()) {
      if (chunk.state === 'cached' && chunk.isInferno !== isInferno) {
        this.disposeTerrainMeshes(chunk);
        continue;
      }
      if (chunk.state === 'cached') continue;
      if (Boolean(chunk.isInferno) !== isInferno) {
        this.disposeTerrainMeshes(chunk);
      }
      const minX = chunk.cx * CONFIG.CHUNK_SIZE;
      const minZ = chunk.cz * CONFIG.CHUNK_SIZE;
      if (chunk.boundingBox) {
        chunk.boundingBox.min.set(minX, initMinY, minZ);
        chunk.boundingBox.max.set(minX + CONFIG.CHUNK_SIZE, initMaxY, minZ + CONFIG.CHUNK_SIZE);
      } else {
        chunk.boundingBox = new THREE.Box3(
          new THREE.Vector3(minX, initMinY, minZ),
          new THREE.Vector3(minX + CONFIG.CHUNK_SIZE, initMaxY, minZ + CONFIG.CHUNK_SIZE)
        );
      }
      if (!chunk.boundingSphere) chunk.boundingSphere = new THREE.Sphere();
      chunk.boundingBox.getBoundingSphere(chunk.boundingSphere);

      this.cancelTask(chunk);
      chunk.state = 'queued';
      const dist = Math.hypot(chunk.cx - centerCx, chunk.cz - centerCz);
      const task: ChunkTask = {
        cx: chunk.cx,
        cz: chunk.cz,
        lod: dist <= 2.5 ? 1 : chunk.lod,
        dist,
        priority: dist,
        version: chunk.version,
        isInferno,
      };
      chunk.queuedTask = task;
      this.pushTaskToQueue(task);
    }
    this.culler.cameraDirty = true;
    this.processQueue();
  }

  /**
   * Preloads the Inferno Central Island destination chunks at highest priority before teleporting.
   */
  public preloadInfernoAround(destX: number, destZ: number): void {
    const destCx = Math.floor(destX / CONFIG.CHUNK_SIZE);
    const destCz = Math.floor(destZ / CONFIG.CHUNK_SIZE);
    this.forceInfernoPreload = true;
    this.preloadTargetChunk = { cx: destCx, cz: destCz };
    this.dirtyTerrainChunks.clear();

    const st = EngineRuntimeBridge.getRenderSettings();
    this.isInfernoRealm = true;
    this.lastUpdateCx = null;
    this.lastUpdateCz = null;
    this.update(
      destCx,
      destCz,
      st.renderDistance,
      st.greedyMeshingEnabled,
      st.lodDistanceFactor,
      st.distanceFogEnabled,
      st.distanceFogIntensity,
      st.vegetationEnabled && st.grassDensity > 0
    );
  }

  /**
   * Returns true once the destination Inferno chunk at (destX, destZ) is generated, meshed, and ready.
   */
  public isInfernoChunkReadyAtWorldPos(destX: number, destZ: number): boolean {
    const destCx = Math.floor(destX / CONFIG.CHUNK_SIZE);
    const destCz = Math.floor(destZ / CONFIG.CHUNK_SIZE);
    const chunk = this.chunksByKey.get(packChunkKey(destCx, destCz));
    return !!(chunk && chunk.state === 'ready' && chunk.isInferno === true && chunk.mesh);
  }

  /**
   * Clears the forced Inferno preload lock once teleportation completes or aborts.
   */
  public clearInfernoPreload(): void {
    this.forceInfernoPreload = false;
    this.preloadTargetChunk = null;
  }

  /**
   * Prepares and verifies that the Inferno Central Island destination chunks are generated and ready
   * before completing a Portal do Inferno teleportation.
   */
  public prepareInfernoTeleport(destX: number, destZ: number): boolean {
    if (!this.forceInfernoPreload) {
      this.preloadInfernoAround(destX, destZ);
    }
    return this.isInfernoChunkReadyAtWorldPos(destX, destZ);
  }
}
