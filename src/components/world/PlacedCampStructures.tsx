import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useWorldStore } from '../../store/worldStore';
import { ModifiedBlocksIndex, type CampStructureInfo } from '../../world/ModifiedBlocksIndex';
import { CAMPFIRE_BLOCK_ID } from '../../world/structures/CampfireStructure';
import { CAMPING_TENT_BLOCK_ID } from '../../world/structures/TentStructure';
import {
  CAMPFIRE_SPARK_COUNT,
  SPARK_PALETTE_COLORS,
  acquireSharedCampfireAssets,
  createInitialSparks,
  getSharedCampfireAssets,
  releaseSharedCampfireAssets,
  stepCampfireSparkAndWriteMatrix,
  type SharedCampfireAssets,
  type SparkParticle,
} from './CampfireMesh3D';
import {
  acquireSharedTentAssets,
  getSharedTentAssets,
  releaseSharedTentAssets,
  type SharedTentAssets,
} from './TentMesh3D';
import { PerformanceProfiler } from '../../utils/PerformanceProfiler';

export interface CampfireInstanceSpec {
  key: string;
  x: number;
  y: number;
  z: number;
  rotationY?: number;
  scale?: number;
}

export interface TentInstanceSpec {
  key: string;
  x: number;
  y: number;
  z: number;
  rotationY?: number;
  scale?: number;
}

export interface BatchedStructureGroupState {
  campfires: CampfireInstanceSpec[];
  tents: TentInstanceSpec[];
  campfireCap: number;
  tentCap: number;
  campfireMeshes: {
    stones: THREE.InstancedMesh;
    ember: THREE.InstancedMesh;
    coals: THREE.InstancedMesh;
    logs: THREE.InstancedMesh;
    halos: THREE.InstancedMesh;
    flameBody: THREE.InstancedMesh;
    flameCore: THREE.InstancedMesh;
    sparks: THREE.InstancedMesh;
  } | null;
  tentMeshes: {
    canvasWalls: THREE.InstancedMesh;
    backTriangle: THREE.InstancedMesh;
    groundAndPillow: THREE.InstancedMesh;
    bedroll: THREE.InstancedMesh;
    woodFrame: THREE.InstancedMesh;
    ropeCoils: THREE.InstancedMesh;
  } | null;
  sparkPools: SparkParticle[][];
  campfireAssets: SharedCampfireAssets;
  tentAssets: SharedTentAssets;
}

function writeStructureInstanceMatrix(
  arr: Float32Array,
  idx: number,
  x: number,
  y: number,
  z: number,
  rotY: number,
  scale: number
): void {
  const c = Math.cos(rotY) * scale;
  const s = Math.sin(rotY) * scale;
  const base = idx << 4;
  arr[base] = c;
  arr[base + 1] = 0;
  arr[base + 2] = -s;
  arr[base + 3] = 0;
  arr[base + 4] = 0;
  arr[base + 5] = scale;
  arr[base + 6] = 0;
  arr[base + 7] = 0;
  arr[base + 8] = s;
  arr[base + 9] = 0;
  arr[base + 10] = c;
  arr[base + 11] = 0;
  arr[base + 12] = x;
  arr[base + 13] = y;
  arr[base + 14] = z;
  arr[base + 15] = 1;
}

function computeInstancedStructureBounds(
  specs: readonly { x: number; y: number; z: number; scale?: number }[],
  halfExtentXZ: number,
  minLocalY: number,
  maxLocalY: number,
  outBox: THREE.Box3,
  outSphere: THREE.Sphere
): void {
  if (specs.length === 0) {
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
  for (let i = 0; i < specs.length; i++) {
    const item = specs[i];
    const sc = item.scale ?? 1;
    const ex = halfExtentXZ * sc;
    const minItemY = item.y + minLocalY * sc;
    const maxItemY = item.y + maxLocalY * sc;
    if (item.x - ex < minX) minX = item.x - ex;
    if (item.x + ex > maxX) maxX = item.x + ex;
    if (minItemY < minY) minY = minItemY;
    if (maxItemY > maxY) maxY = maxItemY;
    if (item.z - ex < minZ) minZ = item.z - ex;
    if (item.z + ex > maxZ) maxZ = item.z + ex;
  }
  outBox.min.set(minX, minY, minZ);
  outBox.max.set(maxX, maxY, maxZ);
  outBox.getBoundingSphere(outSphere);
}

function createInstancedBatch(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  capacity: number,
  name: string,
  castShadow: boolean,
  receiveShadow: boolean,
  renderOrder = 0
): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, capacity);
  m.name = name;
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  m.renderOrder = renderOrder;
  m.count = 0;
  m.visible = false;
  m.boundingBox = new THREE.Box3();
  m.boundingSphere = new THREE.Sphere();
  m.frustumCulled = true;
  return m;
}

export function createBatchedStructureGroupState(): BatchedStructureGroupState {
  return {
    campfires: [],
    tents: [],
    campfireCap: 0,
    tentCap: 0,
    campfireMeshes: null,
    tentMeshes: null,
    sparkPools: [],
    campfireAssets: getSharedCampfireAssets(),
    tentAssets: getSharedTentAssets(),
  };
}

function structureSpecsEqual(
  a: readonly CampfireInstanceSpec[],
  b: readonly CampfireInstanceSpec[]
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const ai = a[i];
    const bi = b[i];
    if (
      ai.key !== bi.key ||
      ai.x !== bi.x ||
      ai.y !== bi.y ||
      ai.z !== bi.z ||
      (ai.rotationY ?? 0) !== (bi.rotationY ?? 0) ||
      (ai.scale ?? 1) !== (bi.scale ?? 1)
    ) {
      return false;
    }
  }
  return true;
}

export function syncBatchedStructures(
  state: BatchedStructureGroupState,
  group: THREE.Group,
  campfires: readonly CampfireInstanceSpec[],
  tents: readonly TentInstanceSpec[]
): void {
  const campAssets = state.campfireAssets;
  const tentAssets = state.tentAssets;

  // --- 1. Sync Campfire InstancedMeshes (8 shared draw calls for any N campfires) ---
  if (!structureSpecsEqual(state.campfires, campfires)) {
    const campCount = campfires.length;
    if (campCount === 0) {
      if (state.campfireMeshes) {
        const cm = state.campfireMeshes;
        const list = [cm.stones, cm.ember, cm.coals, cm.logs, cm.halos, cm.flameBody, cm.flameCore, cm.sparks];
        for (let i = 0; i < list.length; i++) {
          list[i].count = 0;
          list[i].visible = false;
        }
      }
      state.campfires = [];
      state.sparkPools.length = 0;
    } else {
      if (!state.campfireMeshes || campCount > state.campfireCap) {
        if (state.campfireMeshes) {
          const cm = state.campfireMeshes;
          const old = [cm.stones, cm.ember, cm.coals, cm.logs, cm.halos, cm.flameBody, cm.flameCore, cm.sparks];
          for (let i = 0; i < old.length; i++) {
            group.remove(old[i]);
            old[i].dispose();
          }
        }
        const nextCap = Math.max(8, Math.ceil(campCount * 1.5));
        state.campfireCap = nextCap;
        const sparksMesh = createInstancedBatch(
          campAssets.sparkGeo,
          campAssets.sparkMat,
          nextCap * CAMPFIRE_SPARK_COUNT,
          'campfires-sparks',
          false,
          false,
          0
        );
        sparksMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        for (let i = 0; i < nextCap * CAMPFIRE_SPARK_COUNT; i++) {
          sparksMesh.setColorAt(i, SPARK_PALETTE_COLORS[i % 3]);
        }
        if (sparksMesh.instanceColor) sparksMesh.instanceColor.needsUpdate = true;

        state.campfireMeshes = {
          stones: createInstancedBatch(campAssets.stonesGeo, campAssets.stonesMat, nextCap, 'campfires-stones', true, true),
          ember: createInstancedBatch(campAssets.emberGeo, campAssets.emberMat, nextCap, 'campfires-ember', false, true),
          coals: createInstancedBatch(campAssets.coalsGeo, campAssets.coalsMat, nextCap, 'campfires-coals', false, false),
          logs: createInstancedBatch(campAssets.logsGeo, campAssets.logsMat, nextCap, 'campfires-logs', true, true),
          halos: createInstancedBatch(campAssets.halosGeo, campAssets.haloMat, nextCap, 'campfires-halos', false, false, 1),
          flameBody: createInstancedBatch(campAssets.flameBodyGeo, campAssets.flameBodyMat, nextCap, 'campfires-flame-body', false, false, 2),
          flameCore: createInstancedBatch(campAssets.flameCoreGeo, campAssets.flameCoreMat, nextCap, 'campfires-flame-core', false, false, 3),
          sparks: sparksMesh,
        };
        const cm = state.campfireMeshes;
        group.add(cm.stones, cm.ember, cm.coals, cm.logs, cm.halos, cm.flameBody, cm.flameCore, cm.sparks);
      }

      const cm = state.campfireMeshes;
      const partMeshes = [cm.stones, cm.ember, cm.coals, cm.logs, cm.halos, cm.flameBody, cm.flameCore];
      for (let m = 0; m < partMeshes.length; m++) {
        const arr = partMeshes[m].instanceMatrix.array as Float32Array;
        for (let i = 0; i < campCount; i++) {
          const cf = campfires[i];
          writeStructureInstanceMatrix(arr, i, cf.x, cf.y, cf.z, cf.rotationY ?? 0, cf.scale ?? 1);
        }
        partMeshes[m].count = campCount;
        partMeshes[m].visible = true;
        partMeshes[m].instanceMatrix.needsUpdate = true;
        computeInstancedStructureBounds(
          campfires,
          0.95,
          0,
          1.5,
          partMeshes[m].boundingBox!,
          partMeshes[m].boundingSphere!
        );
      }

      while (state.sparkPools.length < campCount) {
        state.sparkPools.push(createInitialSparks());
      }
      state.sparkPools.length = campCount;
      cm.sparks.count = campCount * CAMPFIRE_SPARK_COUNT;
      cm.sparks.visible = true;
      computeInstancedStructureBounds(
        campfires,
        1.1,
        0,
        2.2,
        cm.sparks.boundingBox!,
        cm.sparks.boundingSphere!
      );
      state.campfires = campfires.slice();
    }
  }

  // --- 2. Sync Tent InstancedMeshes (6 shared draw calls for any M tents) ---
  if (!structureSpecsEqual(state.tents, tents)) {
    const tentCount = tents.length;
    if (tentCount === 0) {
      if (state.tentMeshes) {
        const tm = state.tentMeshes;
        const list = [tm.canvasWalls, tm.backTriangle, tm.groundAndPillow, tm.bedroll, tm.woodFrame, tm.ropeCoils];
        for (let i = 0; i < list.length; i++) {
          list[i].count = 0;
          list[i].visible = false;
        }
      }
      state.tents = [];
    } else {
      if (!state.tentMeshes || tentCount > state.tentCap) {
        if (state.tentMeshes) {
          const tm = state.tentMeshes;
          const old = [tm.canvasWalls, tm.backTriangle, tm.groundAndPillow, tm.bedroll, tm.woodFrame, tm.ropeCoils];
          for (let i = 0; i < old.length; i++) {
            group.remove(old[i]);
            old[i].dispose();
          }
        }
        const nextCap = Math.max(8, Math.ceil(tentCount * 1.5));
        state.tentCap = nextCap;
        state.tentMeshes = {
          canvasWalls: createInstancedBatch(tentAssets.canvasWallsGeo, tentAssets.canvasWallsMat, nextCap, 'tents-canvas-walls', true, true),
          backTriangle: createInstancedBatch(tentAssets.backTriangleGeo, tentAssets.backTriangleMat, nextCap, 'tents-back-triangle', true, true),
          groundAndPillow: createInstancedBatch(tentAssets.groundAndPillowGeo, tentAssets.groundAndPillowMat, nextCap, 'tents-ground-pillow', true, true),
          bedroll: createInstancedBatch(tentAssets.bedrollGeo, tentAssets.bedrollMat, nextCap, 'tents-bedroll', true, true),
          woodFrame: createInstancedBatch(tentAssets.woodFrameGeo, tentAssets.woodFrameMat, nextCap, 'tents-wood-frame', true, true),
          ropeCoils: createInstancedBatch(tentAssets.ropeCoilsGeo, tentAssets.ropeCoilsMat, nextCap, 'tents-rope-coils', true, false),
        };
        const tm = state.tentMeshes;
        group.add(tm.canvasWalls, tm.backTriangle, tm.groundAndPillow, tm.bedroll, tm.woodFrame, tm.ropeCoils);
      }

      const tm = state.tentMeshes;
      const partMeshes = [tm.canvasWalls, tm.backTriangle, tm.groundAndPillow, tm.bedroll, tm.woodFrame, tm.ropeCoils];
      for (let m = 0; m < partMeshes.length; m++) {
        const arr = partMeshes[m].instanceMatrix.array as Float32Array;
        for (let i = 0; i < tentCount; i++) {
          const tn = tents[i];
          writeStructureInstanceMatrix(arr, i, tn.x, tn.y, tn.z, tn.rotationY ?? 0, tn.scale ?? 1);
        }
        partMeshes[m].count = tentCount;
        partMeshes[m].visible = true;
        partMeshes[m].instanceMatrix.needsUpdate = true;
        computeInstancedStructureBounds(
          tents,
          1.45,
          0,
          1.85,
          partMeshes[m].boundingBox!,
          partMeshes[m].boundingSphere!
        );
      }
      state.tents = tents.slice();
    }
  }
}

export function disposeBatchedStructureGroupState(
  state: BatchedStructureGroupState,
  group?: THREE.Group | null
): void {
  if (state.campfireMeshes) {
    const cm = state.campfireMeshes;
    const list = [cm.stones, cm.ember, cm.coals, cm.logs, cm.halos, cm.flameBody, cm.flameCore, cm.sparks];
    for (let i = 0; i < list.length; i++) {
      if (group) group.remove(list[i]);
      list[i].dispose();
    }
    state.campfireMeshes = null;
  }
  if (state.tentMeshes) {
    const tm = state.tentMeshes;
    const list = [tm.canvasWalls, tm.backTriangle, tm.groundAndPillow, tm.bedroll, tm.woodFrame, tm.ropeCoils];
    for (let i = 0; i < list.length; i++) {
      if (group) group.remove(list[i]);
      list[i].dispose();
    }
    state.tentMeshes = null;
  }
  state.campfires = [];
  state.tents = [];
  state.sparkPools.length = 0;
}

export function partitionCampStructures(structures: readonly CampStructureInfo[]): {
  campfires: CampfireInstanceSpec[];
  tents: TentInstanceSpec[];
} {
  const campfires: CampfireInstanceSpec[] = [];
  const tents: TentInstanceSpec[] = [];
  for (let i = 0; i < structures.length; i++) {
    const item = structures[i];
    if (item.blockId === CAMPFIRE_BLOCK_ID) {
      campfires.push({
        key: item.key,
        x: item.x + 0.5,
        y: item.y,
        z: item.z + 0.5,
      });
    } else if (item.blockId === CAMPING_TENT_BLOCK_ID) {
      tents.push({
        key: item.key,
        x: item.x + 0.5,
        y: item.y,
        z: item.z + 0.5,
      });
    }
  }
  return { campfires, tents };
}

/**
 * Renders interactive custom 3D structures placed by the player in playable worlds
 * (Campfires / Fogueiras & Tents / Barracas) via cross-structure InstancedMesh batching
 * decoupled from greedy voxel chunk meshes:
 * - Any N placed campfires render in 8 draw calls total (instead of 44 * N)
 * - Any M placed tents render in 6 draw calls total (instead of 20 * M)
 */
export function PlacedCampStructures() {
  const worldId = useWorldStore((s) => s.currentWorld?.id);
  const modifiedBlocksVersion = useWorldStore((s) => s.modifiedBlocksVersion);

  const groupRef = useRef<THREE.Group>(null);
  const batchStateRef = useRef<BatchedStructureGroupState | null>(null);
  if (!batchStateRef.current) {
    batchStateRef.current = createBatchedStructureGroupState();
  }

  const { campfires, tents } = useMemo(() => {
    const mods = useWorldStore.getState().currentWorld?.modifiedBlocks;
    const list = ModifiedBlocksIndex.getStructures(worldId, mods);
    return partitionCampStructures(list);
  }, [worldId, modifiedBlocksVersion]);

  useEffect(() => {
    const group = groupRef.current;
    const state = batchStateRef.current;
    if (!group || !state) return;
    syncBatchedStructures(state, group, campfires, tents);
  }, [campfires, tents]);

  useEffect(() => {
    acquireSharedCampfireAssets();
    acquireSharedTentAssets();
    return () => {
      if (batchStateRef.current) {
        disposeBatchedStructureGroupState(batchStateRef.current, groupRef.current);
      }
      releaseSharedCampfireAssets();
      releaseSharedTentAssets();
    };
  }, []);

  useFrame(({ clock, camera }, rawDelta) => {
    const state = batchStateRef.current;
    if (!state || state.campfires.length === 0 || !state.campfireMeshes) return;

    const camX = camera.position.x;
    const camY = camera.position.y;
    const camZ = camera.position.z;
    const campList = state.campfires;
    const maxSparkDistSq = 44 * 44;
    let anyNear = false;
    for (let c = 0; c < campList.length; c++) {
      const cf = campList[c];
      const dx = cf.x - camX;
      const dy = cf.y - camY;
      const dz = cf.z - camZ;
      if (dx * dx + dy * dy + dz * dz <= maxSparkDistSq) {
        anyNear = true;
        break;
      }
    }

    const spMesh = state.campfireMeshes.sparks;
    if (!anyNear) {
      if (spMesh.visible) spMesh.visible = false;
      return;
    }
    if (!spMesh.visible) spMesh.visible = true;

    const dt = Math.min(rawDelta, 0.05);
    const t = clock.getElapsedTime();

    const visualT0 = performance.now();
    state.campfireAssets.updateTime(t);
    PerformanceProfiler.accumulateStage('entityVisualMs', performance.now() - visualT0);

    const partT0 = performance.now();
    const spArr = spMesh.instanceMatrix.array as Float32Array;
    for (let c = 0; c < campList.length; c++) {
      const cf = campList[c];
      const pool = state.sparkPools[c];
      const sc = cf.scale ?? 1;
      const baseInstance = c * CAMPFIRE_SPARK_COUNT;
      for (let s = 0; s < CAMPFIRE_SPARK_COUNT; s++) {
        stepCampfireSparkAndWriteMatrix(
          pool[s],
          s,
          t,
          dt,
          spArr,
          (baseInstance + s) << 4,
          cf.x,
          cf.y,
          cf.z,
          sc
        );
      }
    }
    spMesh.instanceMatrix.needsUpdate = true;
    PerformanceProfiler.accumulateStage('particleUpdatesMs', performance.now() - partT0);
  });

  return <group ref={groupRef} name="placed-camp-structures" />;
}
