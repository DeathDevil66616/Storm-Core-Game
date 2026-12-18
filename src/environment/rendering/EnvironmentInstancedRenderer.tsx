import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useWorldStore } from '../../store/worldStore';
import { useSettingsStore } from '../../store/settingsStore';
import { GraphicsSettingsManager } from '../../settings/GraphicsSettingsManager';
import { getActiveGlobalClimateCalendar } from '../../world/climate';
import { getBedrockZeroInternalY } from '../../world/procedural';
import { getWorldGenerationConfig } from '../../world/WorldSettings';
import { ModifiedBlocksIndex } from '../../world/ModifiedBlocksIndex';
import {
  acquireCompiledEnvironmentAssets,
  getCompiledEnvironmentAsset,
  getCompiledEnvironmentAssetsRefCount,
  releaseCompiledEnvironmentAssets,
} from '../core/AssetFactory';
import {
  ENVIRONMENT_DISTANCE_UNIFORMS,
  acquireEnvironmentMaterials,
  getEnvironmentMaterial,
  releaseEnvironmentMaterials,
} from '../core/Materials';
import type { CompiledEnvironmentAsset } from '../core/types';
import { ensureEnvironmentRegistryInitialized } from '../registry/AssetRegistry';
import {
  ENV_CELL_SIZE,
  sampleEnvironmentCell,
  type CellAssetPlacement,
} from '../placement/TerrainSurfaceSampler';
import { PerformanceProfiler } from '../../utils/PerformanceProfiler';
import { AdaptivePerformanceManager } from '../../utils/AdaptivePerformanceManager';
import { DEVICE_PERF_PROFILE } from '../../utils/deviceProfile';

const MAX_CELL_BUILDS_PER_FRAME = DEVICE_PERF_PROFILE.envCellBuildsPerFrame;
const LOD0_MAX_DISTANCE = DEVICE_PERF_PROFILE.grassLod0Distance;
const MAX_GRASS_DISTANCE = DEVICE_PERF_PROFILE.maxGrassDistance;
const MAX_CELL_CACHE = DEVICE_PERF_PROFILE.isMobile ? 96 : 180;
// Conservative margin accounting for wind-sway vertex shader displacement
const ENV_WIND_SWAY_PADDING_XZ = 0.45;
const ENV_BOUNDS_PADDING_Y = 0.2;
const _envFrustum = new THREE.Frustum();
const _envProjScreenMatrix = new THREE.Matrix4();
const _envCamForward = new THREE.Vector3();
const ENV_REBUILD_MOVE_DIST_SQ = 6.0 * 6.0;

interface CachedCellData {
  key: number;
  cx: number;
  cz: number;
  placements: CellAssetPlacement[];
  lastUsedFrame: number;
}

interface AssetBatchDescriptor {
  assetId: string;
  isGrass: boolean;
  lod0Key: string;
  lod1Key: string;
  compiled: CompiledEnvironmentAsset;
  horizRadius: number;
  localMinY: number;
  localMaxY: number;
}

interface InstancedBatchEntry {
  mesh: THREE.InstancedMesh;
  assetId: string;
  isLod1: boolean;
  capacity: number;
  desc: AssetBatchDescriptor;
  prevItems: CellAssetPlacement[];
  prevCount: number;
}

/** Lossless 53-bit integer key for 2D cell coords in [-2097152, +2097151] */
export function packEnvCellKey(cx: number, cz: number): number {
  return (cx + 0x200000) * 0x400000 + (cz + 0x200000);
}

/**
 * Computes conservative tight world-space bounding box & sphere for a batch of
 * environment instances (accounting for per-instance scale, rotation, and wind sway)
 * so Three.js can safely frustum-cull empty/offscreen batches in main and shadow passes.
 */
export function computeEnvironmentBatchBounds(
  items: readonly Pick<CellAssetPlacement, 'x' | 'y' | 'z' | 'scale'>[],
  count: number,
  horizRadius: number,
  localMinY: number,
  localMaxY: number,
  outBox: THREE.Box3,
  outSphere: THREE.Sphere
): void {
  if (count <= 0) {
    outBox.makeEmpty();
    outSphere.center.set(0, 0, 0);
    outSphere.radius = 0;
    return;
  }

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  let maxScale = 1.0;

  for (let i = 0; i < count; i++) {
    const p = items[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
    if (p.scale > maxScale) maxScale = p.scale;
  }

  const padXZ = horizRadius * maxScale + ENV_WIND_SWAY_PADDING_XZ;
  const minYPad = Math.min(0, localMinY) * maxScale - 0.1;
  const maxYPad = Math.max(0.5, localMaxY) * maxScale + ENV_BOUNDS_PADDING_Y;

  outBox.min.set(minX - padXZ, minY + minYPad, minZ - padXZ);
  outBox.max.set(maxX + padXZ, maxY + maxYPad, maxZ + padXZ);
  outBox.getBoundingSphere(outSphere);
}

const descriptorCache = new Map<string, AssetBatchDescriptor | null>();
function getAssetBatchDescriptor(assetId: string): AssetBatchDescriptor | null {
  let cached = descriptorCache.get(assetId);
  if (cached !== undefined) return cached;

  const compiled = getCompiledEnvironmentAsset(assetId);
  if (!compiled) {
    descriptorCache.set(assetId, null);
    return null;
  }

  const b0 = compiled.boundingBox;
  if (!compiled.lod1.boundingBox) compiled.lod1.computeBoundingBox();
  const b1 = compiled.lod1.boundingBox;

  const minX = b1 ? Math.min(b0.min.x, b1.min.x) : b0.min.x;
  const maxX = b1 ? Math.max(b0.max.x, b1.max.x) : b0.max.x;
  const minY = b1 ? Math.min(b0.min.y, b1.min.y) : b0.min.y;
  const maxY = b1 ? Math.max(b0.max.y, b1.max.y) : b0.max.y;
  const minZ = b1 ? Math.min(b0.min.z, b1.min.z) : b0.min.z;
  const maxZ = b1 ? Math.max(b0.max.z, b1.max.z) : b0.max.z;

  // Use maximum XZ radial extent so arbitrary Y-rotation fits inside +/- padXZ
  const maxExtXZ = Math.max(Math.abs(minX), Math.abs(maxX), Math.abs(minZ), Math.abs(maxZ));
  const horizRadius = Math.hypot(maxExtXZ, maxExtXZ);

  cached = {
    assetId,
    isGrass: assetId.charCodeAt(0) === 103 && assetId.startsWith('grass_'),
    lod0Key: `${assetId}|0`,
    lod1Key: `${assetId}|1`,
    compiled,
    horizRadius,
    localMinY: minY,
    localMaxY: maxY,
  };
  descriptorCache.set(assetId, cached);
  return cached;
}

/**
 * High-FPS batched InstancedMesh streaming renderer for the 3D Voxel Environment Asset System
 * and Large-Scale Cartoon PNG Grass Carpet System.
 * Uses direct Float32Array instanceMatrix/instanceColor writes, precomputed trig/color values,
 * per-batch reference-equality skip, tight frustum bounding volumes, and 4-triangle LOD1 grass.
 */
export function EnvironmentInstancedRenderer() {
  const { camera } = useThree();
  const groupRef = useRef<THREE.Group>(null);

  const worldId = useWorldStore((s) => s.currentWorld?.id);
  const worldSeed = useWorldStore((s) => s.currentWorld?.seed);
  const modifiedBlocksVersion = useWorldStore((s) => s.modifiedBlocksVersion);
  const shadowsEnabled = useSettingsStore((s) => s.shadowsEnabled);
  const renderDistance = useSettingsStore((s) => s.renderDistance);

  const stateRef = useRef({
    cells: new Map<number, CachedCellData>(),
    batches: new Map<string, InstancedBatchEntry>(),
    reusableBuckets: new Map<string, { desc: AssetBatchDescriptor; isLod1: boolean; items: CellAssetPlacement[] }>(),
    activeCellsScratch: [] as CachedCellData[],
    dirtyAll: true,
    lastCamCx: 999999,
    lastCamCz: 999999,
    lastRebuildCamX: 999999,
    lastRebuildCamZ: 999999,
    lastMaxEnvRadius: -1,
    lastMaxGrassRadius: -1,
    lastSeason: '',
    lastDensity: -1,
    lastModVersion: -1,
    lastShadows: shadowsEnabled,
    frameCounter: 0,
    needsRebuildBatches: true,
    hasMissingCells: true,
    hasLastCamMatrix: false,
    lastCamWorldElements: new Float32Array(16),
    lastProjM00: 0,
    cachedChunkManager: null as { isWorldBoxHorizonOccluded?: (box?: THREE.Box3) => boolean } | null,
    warmedSpawn: false,
  });

  // Reset cached cells whenever world/seed changes
  useEffect(() => {
    ensureEnvironmentRegistryInitialized();
    const st = stateRef.current;
    st.cells.clear();
    st.dirtyAll = true;
    st.needsRebuildBatches = true;
    st.hasMissingCells = true;
    st.hasLastCamMatrix = false;
    st.lastRebuildCamX = 999999;
    st.lastRebuildCamZ = 999999;
    st.warmedSpawn = false;
  }, [worldId, worldSeed]);

  // Listen to individual column block edits and invalidate only the affected 32x32 spatial cell(s)
  useEffect(() => {
    return ModifiedBlocksIndex.onColumnModified((colKey) => {
      const st = stateRef.current;
      if (colKey === null) {
        st.cells.clear();
        st.needsRebuildBatches = true;
        st.hasMissingCells = true;
        st.hasLastCamMatrix = false;
        return;
      }
      const bxSigned = (colKey >> 16) << 16 >> 16;
      const bzSigned = (colKey & 0xffff) << 16 >> 16;
      const cx = Math.floor(bxSigned / ENV_CELL_SIZE);
      const cz = Math.floor(bzSigned / ENV_CELL_SIZE);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          st.cells.delete(packEnvCellKey(cx + dx, cz + dz));
        }
      }
      st.needsRebuildBatches = true;
      st.hasMissingCells = true;
      st.hasLastCamMatrix = false;
    });
  }, []);

  // Update shadow casting on cached instanced meshes when settings toggle
  useEffect(() => {
    const st = stateRef.current;
    st.lastShadows = shadowsEnabled;
    for (const entry of st.batches.values()) {
      const nextCast = !entry.isLod1 && shadowsEnabled && Boolean(entry.desc.compiled.meta.castShadow);
      if (entry.mesh.castShadow !== nextCast) {
        entry.mesh.castShadow = nextCast;
      }
    }
  }, [shadowsEnabled]);

  // Dispose GPU instanced meshes and release shared material/geometry leases cleanly on unmount
  useEffect(() => {
    acquireEnvironmentMaterials();
    acquireCompiledEnvironmentAssets();
    const st = stateRef.current;
    return () => {
      for (const entry of st.batches.values()) {
        entry.mesh.dispose();
        if (entry.mesh.parent) entry.mesh.parent.remove(entry.mesh);
        entry.prevItems.length = 0;
      }
      st.batches.clear();
      st.cells.clear();
      st.reusableBuckets.clear();
      st.activeCellsScratch.length = 0;
      releaseEnvironmentMaterials();
      releaseCompiledEnvironmentAssets();
      if (getCompiledEnvironmentAssetsRefCount() === 0) {
        descriptorCache.clear();
      }
      PerformanceProfiler.removeMemoryBufferEntry('environment_instanced_buffers');
      PerformanceProfiler.updateEnvironmentVisibilityMetrics(0, 0);
    };
  }, []);

  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;

    const st = stateRef.current;
    st.frameCounter++;

    // Hide Overworld environment props cleanly when player descends into the subterranean Inferno realm
    const isInferno = camera.position.y < getBedrockZeroInternalY();
    if (isInferno) {
      if (group.visible) group.visible = false;
      PerformanceProfiler.updateEnvironmentVisibilityMetrics(0, 0);
      return;
    }

    const gfx = GraphicsSettingsManager.getInstance().getConfig();
    const density = gfx.grassDensity;
    const rtVegEnabled = useSettingsStore.getState().vegetationEnabled;
    const genConfig = getWorldGenerationConfig();
    const vegAllowed =
      rtVegEnabled &&
      density > 0 &&
      (!genConfig.isFlatMode || genConfig.superflatConfig.generateVegetation);

    if (!vegAllowed) {
      if (st.cells.size > 0) st.cells.clear();
      for (const batch of st.batches.values()) {
        if (batch.mesh.count !== 0) batch.mesh.count = 0;
        if (batch.mesh.visible) batch.mesh.visible = false;
        batch.prevCount = 0;
        batch.prevItems.length = 0;
      }
      st.lastDensity = -1;
      st.needsRebuildBatches = true;
      st.hasMissingCells = true;
      st.hasLastCamMatrix = false;
      if (group.visible) group.visible = false;
      PerformanceProfiler.updateEnvironmentVisibilityMetrics(0, 0);
      return;
    }

    if (!group.visible) group.visible = true;

    const { season } = getActiveGlobalClimateCalendar();

    if (
      st.lastDensity !== density ||
      st.lastSeason !== season ||
      st.lastModVersion !== modifiedBlocksVersion
    ) {
      if (st.lastDensity !== density || st.lastSeason !== season) {
        st.cells.clear();
      }
      st.lastDensity = density;
      st.lastSeason = season;
      st.lastModVersion = modifiedBlocksVersion;
      st.needsRebuildBatches = true;
      st.hasMissingCells = true;
    }

    const camX = camera.position.x;
    const camZ = camera.position.z;
    const camCx = Math.floor(camX / ENV_CELL_SIZE);
    const camCz = Math.floor(camZ / ENV_CELL_SIZE);

    const movedSinceRebuildSq =
      (camX - st.lastRebuildCamX) * (camX - st.lastRebuildCamX) +
      (camZ - st.lastRebuildCamZ) * (camZ - st.lastRebuildCamZ);
    if (
      camCx !== st.lastCamCx ||
      camCz !== st.lastCamCz ||
      movedSinceRebuildSq >= ENV_REBUILD_MOVE_DIST_SQ
    ) {
      st.lastCamCx = camCx;
      st.lastCamCz = camCz;
      st.lastRebuildCamX = camX;
      st.lastRebuildCamZ = camZ;
      st.needsRebuildBatches = true;
      st.hasMissingCells = true;
    }

    const adaptiveVis = AdaptivePerformanceManager.visualState;
    const effectiveEnvRadiusScale = adaptiveVis.envDrawDistanceScale ?? 1.0;
    const baseMaxEnvRadius = Math.min(
      DEVICE_PERF_PROFILE.maxEnvRadius,
      Math.max(DEVICE_PERF_PROFILE.isMobile ? 56 : 68, renderDistance * (DEVICE_PERF_PROFILE.isMobile ? 34 : 44))
    );
    const maxEnvRadius = Math.max(36, Math.round(baseMaxEnvRadius * effectiveEnvRadiusScale));
    const maxGrassRadius = Math.min(Math.round(MAX_GRASS_DISTANCE * effectiveEnvRadiusScale), maxEnvRadius);

    // Keep live shader fade distances matched exactly to CPU culling radii so nothing pops sharply
    ENVIRONMENT_DISTANCE_UNIFORMS.uMaxGrassDistance.value = maxGrassRadius;
    ENVIRONMENT_DISTANCE_UNIFORMS.uMaxEnvDistance.value = maxEnvRadius;

    if (st.lastMaxEnvRadius !== maxEnvRadius || st.lastMaxGrassRadius !== maxGrassRadius) {
      st.lastMaxEnvRadius = maxEnvRadius;
      st.lastMaxGrassRadius = maxGrassRadius;
      st.needsRebuildBatches = true;
      st.hasMissingCells = true;
    }

    let builtCount = 0;
    const activeCellList = st.activeCellsScratch;

    if (st.needsRebuildBatches || st.hasMissingCells) {
      const cellRadius = Math.ceil((maxEnvRadius + ENV_CELL_SIZE * 0.5) / ENV_CELL_SIZE);
      const maxBuildsThisFrame = !st.warmedSpawn
        ? DEVICE_PERF_PROFILE.isMobile ? 6 : 10
        : MAX_CELL_BUILDS_PER_FRAME;
      const frameBudgetMs = !st.warmedSpawn
        ? DEVICE_PERF_PROFILE.isMobile ? 12.0 : 20.0
        : DEVICE_PERF_PROFILE.envFrameBudgetMs;
      const buildStartMs = performance.now();

      const worldState = useWorldStore.getState();
      const activeMods = worldState.currentWorld?.modifiedBlocks;
      const activeWorldId = worldState.currentWorld?.id;

      // Bias missing-cell streaming toward the player's forward view direction so grass/flowers
      // directly ahead are always already loaded before the player reaches them.
      camera.getWorldDirection(_envCamForward);
      const fLen = Math.hypot(_envCamForward.x, _envCamForward.z) || 1.0;
      const fwdX = _envCamForward.x / fLen;
      const fwdZ = _envCamForward.z / fLen;

      activeCellList.length = 0;
      const missingCells: Array<{ cx: number; cz: number; key: number; score: number }> = [];
      let anyMissing = false;

      const samplingT0 = performance.now();
      for (let dz = -cellRadius; dz <= cellRadius; dz++) {
        for (let dx = -cellRadius; dx <= cellRadius; dx++) {
          const cx = camCx + dx;
          const cz = camCz + dz;
          const cellCenterX = (cx + 0.5) * ENV_CELL_SIZE;
          const cellCenterZ = (cz + 0.5) * ENV_CELL_SIZE;
          const relX = cellCenterX - camX;
          const relZ = cellCenterZ - camZ;
          const distToCam = Math.hypot(relX, relZ);
          const forwardDot = distToCam > 1e-3 ? (relX * fwdX + relZ * fwdZ) / distToCam : 1.0;
          const prefetchLimit = maxEnvRadius + ENV_CELL_SIZE * (forwardDot > 0.25 ? 1.15 : 0.72);
          if (distToCam > prefetchLimit) continue;

          const key = packEnvCellKey(cx, cz);
          const cached = st.cells.get(key);
          if (cached) {
            cached.lastUsedFrame = st.frameCounter;
            if (distToCam <= maxEnvRadius + ENV_CELL_SIZE * 0.78) {
              activeCellList.push(cached);
            }
          } else {
            // Forward cells receive a strong priority bonus (lower score = built sooner)
            const dirBonus = forwardDot > 0.0 ? forwardDot * ENV_CELL_SIZE * 1.15 : forwardDot * ENV_CELL_SIZE * 0.25;
            missingCells.push({ cx, cz, key, score: distToCam - dirBonus });
          }
        }
      }

      if (missingCells.length > 0) {
        missingCells.sort((a, b) => a.score - b.score);
        for (let i = 0; i < missingCells.length; i++) {
          if (
            builtCount >= maxBuildsThisFrame ||
            (builtCount >= 1 && performance.now() - buildStartMs >= frameBudgetMs)
          ) {
            anyMissing = true;
            break;
          }
          const m = missingCells[i];
          const placements = sampleEnvironmentCell(m.cx, m.cz, {
            worldId: activeWorldId,
            modifiedBlocks: activeMods,
            season,
            densityMultiplier: density,
          });
          const cached: CachedCellData = { key: m.key, cx: m.cx, cz: m.cz, placements, lastUsedFrame: st.frameCounter };
          st.cells.set(m.key, cached);
          activeCellList.push(cached);
          builtCount++;
          st.needsRebuildBatches = true;
        }
      }

      st.hasMissingCells = anyMissing;
      const samplingElapsed = performance.now() - samplingT0;
      PerformanceProfiler.accumulateStage('environmentSamplingMs', samplingElapsed);

      if (!st.warmedSpawn && builtCount === 0 && !anyMissing) {
        st.warmedSpawn = true;
      }

      // Adaptive LRU cell cache trim so memory stays tight while exploring across the infinite world
      const adaptiveCellCacheLimit = Math.max(
        40,
        Math.min(MAX_CELL_CACHE, AdaptivePerformanceManager.budgets.envCacheLimit || MAX_CELL_CACHE)
      );
      if (st.cells.size > adaptiveCellCacheLimit) {
        let oldestKey: number | null = null;
        let oldestFrame = Infinity;
        for (const [k, v] of st.cells.entries()) {
          if (v.lastUsedFrame < oldestFrame) {
            oldestFrame = v.lastUsedFrame;
            oldestKey = k;
          }
        }
        if (oldestKey !== null) {
          st.cells.delete(oldestKey);
          st.hasMissingCells = true;
        }
      }
    }

    const updateEnvironmentBatchVisibility = (forceVisibilityCheck: boolean): boolean => {
      camera.updateMatrixWorld();
      const mwEl = camera.matrixWorld.elements;
      const projM00 = camera.projectionMatrix.elements[0];
      let camMoved = forceVisibilityCheck || !st.hasLastCamMatrix || Math.abs(projM00 - st.lastProjM00) > 1e-5;
      if (!camMoved) {
        const prevEl = st.lastCamWorldElements;
        for (let i = 0; i < 16; i++) {
          if (Math.abs(mwEl[i] - prevEl[i]) > 1e-5) {
            camMoved = true;
            break;
          }
        }
      }
      if (!camMoved) return false;

      st.lastCamWorldElements.set(mwEl);
      st.lastProjM00 = projM00;
      st.hasLastCamMatrix = true;

      camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      _envProjScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      _envFrustum.setFromProjectionMatrix(_envProjScreenMatrix);

      const cm =
        st.cachedChunkManager ||
        (st.cachedChunkManager = (window as unknown as {
          chunkManager?: { isWorldBoxHorizonOccluded?: (box?: THREE.Box3) => boolean };
        }).chunkManager || null);

      for (const b of st.batches.values()) {
        const mesh = b.mesh;
        if (mesh.count <= 0) {
          if (mesh.visible) mesh.visible = false;
          continue;
        }
        // Preserve offscreen shadow casters (e.g. trees behind camera casting shadows forward);
        // Three.js native frustumCulled still culls them per render pass.
        if (mesh.castShadow) {
          if (!mesh.visible) mesh.visible = true;
          continue;
        }
        const box = mesh.boundingBox;
        const sphere = mesh.boundingSphere;
        let vis = true;
        if (sphere && !_envFrustum.intersectsSphere(sphere)) {
          vis = false;
        } else if (box && !_envFrustum.intersectsBox(box)) {
          vis = false;
        } else if (box && cm?.isWorldBoxHorizonOccluded?.(box)) {
          vis = false;
        }
        if (mesh.visible !== vis) {
          mesh.visible = vis;
        }
      }
      return true;
    };

    const reportVisibleEnvironmentMetrics = () => {
      let visBatches = 0;
      let visInstances = 0;
      for (const b of st.batches.values()) {
        if (b.mesh.visible && b.mesh.count > 0) {
          visBatches++;
          visInstances += b.mesh.count;
        }
      }
      PerformanceProfiler.updateEnvironmentVisibilityMetrics(visBatches, visInstances);
    };

    if (!st.needsRebuildBatches && builtCount === 0) {
      if (updateEnvironmentBatchVisibility(false)) {
        reportVisibleEnvironmentMetrics();
      }
      return;
    }
    st.needsRebuildBatches = false;
    const rebuildT0 = performance.now();

    // Clear reusable bucket arrays in-place (zero allocation per rebuild)
    const buckets = st.reusableBuckets;
    for (const bucket of buckets.values()) {
      bucket.items.length = 0;
    }

    const lod0CutoffSq = LOD0_MAX_DISTANCE * LOD0_MAX_DISTANCE;
    // Small +2m CPU margin behind the shader IGN fade ensures instances are already 100% transparent before removal
    const maxDistSq = (maxEnvRadius + 2) * (maxEnvRadius + 2);
    const maxGrassDistSq = (maxGrassRadius + 2) * (maxGrassRadius + 2);
    const nearVegScale = Math.max(0.7, Math.min(1.0, adaptiveVis.nearVegetationDensityScale ?? 1.0));
    const nearGrassStepMod = nearVegScale >= 0.92 ? 1 : nearVegScale >= 0.72 ? 4 : 3;

    for (let ci = 0; ci < activeCellList.length; ci++) {
      const cell = activeCellList[ci];
      const list = cell.placements;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        const desc = getAssetBatchDescriptor(p.assetId);
        if (!desc) continue;

        const ddx = p.x - camX;
        const ddz = p.z - camZ;
        const distSq = ddx * ddx + ddz * ddz;
        if (distSq > (desc.isGrass ? maxGrassDistSq : maxDistSq)) continue;
        if (desc.isGrass && nearGrassStepMod > 1 && distSq > 256 && (i % nearGrassStepMod) === 0) {
          continue;
        }

        const isLod1 = distSq > lod0CutoffSq;
        const baseKey = isLod1 ? desc.lod1Key : desc.lod0Key;
        // Stable world-aligned 64m bucket key prevents quadrant thrashing & buffer recreation on 32m cell crossings
        const bucketKey = desc.isGrass
          ? `${baseKey}|g${Math.floor(p.x / 64)},${Math.floor(p.z / 64)}`
          : baseKey;
        let bucket = buckets.get(bucketKey);
        if (!bucket) {
          bucket = { desc, isLod1, items: [] };
          buckets.set(bucketKey, bucket);
        }
        bucket.items.push(p);
      }
    }

    // Hide any existing batch meshes that currently have 0 visible instances
    for (const [bucketKey, batch] of st.batches.entries()) {
      const bucket = buckets.get(bucketKey);
      if (!bucket || bucket.items.length === 0) {
        if (batch.mesh.count !== 0) batch.mesh.count = 0;
        if (batch.mesh.visible) batch.mesh.visible = false;
        batch.prevCount = 0;
        batch.prevItems.length = 0;
      }
    }

    let capacityChanged = false;

    // Populate / grow batched InstancedMeshes with direct Float32Array writes & dirty diffing
    for (const [bucketKey, bucket] of buckets.entries()) {
      const items = bucket.items;
      const needed = items.length;
      if (needed === 0) continue;

      const { desc, isLod1 } = bucket;
      const compiled = desc.compiled;
      let batch = st.batches.get(bucketKey);
      let recreated = false;

      if (!batch || needed > batch.capacity) {
        const nextCap = Math.max(32, Math.ceil(needed * 1.45));
        if (batch) {
          group.remove(batch.mesh);
          batch.mesh.dispose();
        }
        const geo = isLod1 ? compiled.lod1 : compiled.lod0;
        const mat = getEnvironmentMaterial(compiled.meta.materialChannel);
        const imesh = new THREE.InstancedMesh(geo, mat, nextCap);
        imesh.name = `env-batch:${bucketKey}`;
        imesh.boundingBox = new THREE.Box3();
        imesh.boundingSphere = new THREE.Sphere();
        imesh.frustumCulled = true;
        imesh.castShadow = !isLod1 && st.lastShadows && compiled.meta.castShadow;
        imesh.receiveShadow = !isLod1 || !desc.isGrass;
        imesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        imesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(nextCap * 3), 3);
        imesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
        group.add(imesh);
        batch = {
          mesh: imesh,
          assetId: desc.assetId,
          isLod1,
          capacity: nextCap,
          desc,
          prevItems: [],
          prevCount: 0,
        };
        st.batches.set(bucketKey, batch);
        recreated = true;
        capacityChanged = true;
      }

      const imesh = batch.mesh;
      if (!imesh.visible) imesh.visible = true;
      if (imesh.count !== needed) imesh.count = needed;

      // Exact reference-equality check: skip full Float32Array rewrites & GPU uploads when unchanged
      let dirty = recreated || needed !== batch.prevCount;
      if (!dirty) {
        const prev = batch.prevItems;
        for (let i = 0; i < needed; i++) {
          if (items[i] !== prev[i]) {
            dirty = true;
            break;
          }
        }
      }
      if (!dirty) continue;

      const matArr = imesh.instanceMatrix.array as Float32Array;
      const colorArr = imesh.instanceColor!.array as Float32Array;
      const prev = batch.prevItems;
      prev.length = needed;

      for (let i = 0; i < needed; i++) {
        const p = items[i];
        prev[i] = p;
        const s = p.scale;
        const c = p.cosR;
        const sn = p.sinR;
        const mBase = i << 4;

        matArr[mBase] = c;
        matArr[mBase + 1] = 0;
        matArr[mBase + 2] = -sn;
        matArr[mBase + 3] = 0;
        matArr[mBase + 4] = 0;
        matArr[mBase + 5] = s;
        matArr[mBase + 6] = 0;
        matArr[mBase + 7] = 0;
        matArr[mBase + 8] = sn;
        matArr[mBase + 9] = 0;
        matArr[mBase + 10] = c;
        matArr[mBase + 11] = 0;
        matArr[mBase + 12] = p.x;
        matArr[mBase + 13] = p.y;
        matArr[mBase + 14] = p.z;
        matArr[mBase + 15] = 1;

        const cBase = i * 3;
        colorArr[cBase] = p.rCol;
        colorArr[cBase + 1] = p.gCol;
        colorArr[cBase + 2] = p.bCol;
      }
      batch.prevCount = needed;
      imesh.instanceMatrix.needsUpdate = true;
      if (imesh.instanceColor) imesh.instanceColor.needsUpdate = true;

      if (!imesh.boundingBox) imesh.boundingBox = new THREE.Box3();
      if (!imesh.boundingSphere) imesh.boundingSphere = new THREE.Sphere();
      computeEnvironmentBatchBounds(
        items,
        needed,
        desc.horizRadius,
        desc.localMinY,
        desc.localMaxY,
        imesh.boundingBox,
        imesh.boundingSphere
      );
    }

    PerformanceProfiler.accumulateStage('environmentBatchRebuildMs', performance.now() - rebuildT0);
    if (capacityChanged) {
      let totalEnvBytes = 0;
      for (const b of st.batches.values()) {
        totalEnvBytes += (b.mesh.instanceMatrix?.array?.byteLength ?? 0) + (b.mesh.instanceColor?.array?.byteLength ?? 0);
      }
      PerformanceProfiler.setMemoryBufferBytes('environment_instanced_buffers', 'environmentBuffers', totalEnvBytes, 'MEASURED');
    }
    updateEnvironmentBatchVisibility(true);
    reportVisibleEnvironmentMetrics();
  });

  return <group ref={groupRef} name="voxel-environment-assets" />;
}
