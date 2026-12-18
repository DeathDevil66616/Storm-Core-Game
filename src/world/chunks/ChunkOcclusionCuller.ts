import * as THREE from 'three';
import { CONFIG } from '../../config';
import { MIN_WORLD_Y, getBedrockZeroInternalY } from '../procedural';
import { packChunkKey } from '../ModifiedBlocksIndex';
import { PerformanceProfiler } from '../../utils/PerformanceProfiler';
import type { ChunkState, ChunkSectionMesh } from './ChunkTypes';

export class ChunkOcclusionCuller {
  public frustum = new THREE.Frustum();
  public projScreenMatrix = new THREE.Matrix4();
  public lastProjScreenMatrix = new THREE.Matrix4();
  public cameraDirty = true;
  public occDirty = true;
  public cameraInitialized = false;
  public lastCullCamPos = new THREE.Vector3();

  private occEpoch = 0;
  private occCullingActive = false;
  private occOriginY = -358;
  private readonly OCC_BFS_CAP = 16384;
  private occBfsSx = new Int32Array(16384);
  private occBfsSy = new Uint8Array(16384);
  private occBfsSz = new Int32Array(16384);
  private occBoxScratch = new THREE.Box3();
  private readonly HORIZON_BINS = 256;
  private horizonSlope = new Float32Array(256);
  private horizonBaseY = new Float32Array(256);
  private horizonDistMax = new Float32Array(256);
  private inFrustumChunksScratch: ChunkState[] = [];
  private readonly OCC_PAIR_BIT = (() => {
    const tbl = new Int32Array(36);
    let bit = 0;
    for (let a = 0; a < 6; a++) {
      for (let b = a + 1; b < 6; b++) {
        const m = 1 << bit++;
        tbl[a * 6 + b] = m;
        tbl[b * 6 + a] = m;
      }
    }
    return tbl;
  })();
  private readonly OCC_DX = new Int8Array([-1, 1, 0, 0, 0, 0]);
  private readonly OCC_DY = new Int8Array([0, 0, -1, 1, 0, 0]);
  private readonly OCC_DZ = new Int8Array([0, 0, 0, 0, -1, 1]);

  public isVolumeInFrustum(box?: THREE.Box3, sphere?: THREE.Sphere): boolean {
    if (!this.cameraInitialized || !box) return true;
    if (sphere && !this.frustum.intersectsSphere(sphere)) return false;
    return this.frustum.intersectsBox(box);
  }

  public isWorldBoxHorizonOccluded(box: THREE.Box3 | undefined, isInfernoRealm: boolean): boolean {
    if (!this.cameraInitialized || !box || box.isEmpty() || isInfernoRealm) return false;
    const camX = this.lastCullCamPos.x;
    const camY = this.lastCullCamPos.y;
    const camZ = this.lastCullCamPos.z;

    const minX = box.min.x;
    const maxX = box.max.x;
    const minZ = box.min.z;
    const maxZ = box.max.z;

    if (camX >= minX - 2.0 && camX <= maxX + 2.0 && camZ >= minZ - 2.0 && camZ <= maxZ + 2.0) {
      return false;
    }

    const nearX = Math.max(minX, Math.min(camX, maxX));
    const nearZ = Math.max(minZ, Math.min(camZ, maxZ));
    const dMin = Math.hypot(nearX - camX, nearZ - camZ);
    if (dMin < 12.0) return false;

    const farX = Math.abs(minX - camX) > Math.abs(maxX - camX) ? minX : maxX;
    const farZ = Math.abs(minZ - camZ) > Math.abs(maxZ - camZ) ? minZ : maxZ;
    const dMax = Math.hypot(farX - camX, farZ - camZ);

    const midX = (minX + maxX) * 0.5;
    const midZ = (minZ + maxZ) * 0.5;
    const angCenter = Math.atan2(midZ - camZ, midX - camX);

    const wrapPi = (a: number): number => {
      if (a > Math.PI) return a - Math.PI * 2;
      if (a < -Math.PI) return a + Math.PI * 2;
      return a;
    };

    const a0 = wrapPi(Math.atan2(minZ - camZ, minX - camX) - angCenter);
    const a1 = wrapPi(Math.atan2(minZ - camZ, maxX - camX) - angCenter);
    const a2 = wrapPi(Math.atan2(maxZ - camZ, minX - camX) - angCenter);
    const a3 = wrapPi(Math.atan2(maxZ - camZ, maxX - camX) - angCenter);

    const minDelta = Math.min(a0, a1, a2, a3);
    const maxDelta = Math.max(a0, a1, a2, a3);
    const TWO_PI = Math.PI * 2;
    const binScale = this.HORIZON_BINS / TWO_PI;

    const b0 = Math.floor((angCenter + minDelta) * binScale);
    const b1 = Math.ceil((angCenter + maxDelta) * binScale);
    const span = b1 - b0 + 1;
    if (span <= 0 || span >= 128) return false;

    const boxMinY = box.min.y;
    const boxMaxY = box.max.y;
    const dForMaxSlope = boxMaxY >= camY ? dMin : dMax;
    const targetMaxSlope = (boxMaxY - camY) / Math.max(1.0, dForMaxSlope);
    const binsMask = this.HORIZON_BINS - 1;

    for (let b = b0; b <= b1; b++) {
      const idx = b & binsMask;
      const hSlope = this.horizonSlope[idx];
      if (hSlope < -1e8) return false;
      if (targetMaxSlope >= hSlope - 0.002) return false;
      const hBase = this.horizonBaseY[idx];
      if (boxMinY < hBase || camY < hBase) return false;
      if (dMin <= this.horizonDistMax[idx] + 1.0) return false;
    }

    return true;
  }

  private insertChunkHorizonOccluders(chunk: ChunkState, isInfernoRealm: boolean): void {
    const cols = chunk.occColumns;
    if (!cols || cols.length !== 128 || isInfernoRealm) return;

    const camX = this.lastCullCamPos.x;
    const camY = this.lastCullCamPos.y;
    const camZ = this.lastCullCamPos.z;
    const baseWx = chunk.cx * CONFIG.CHUNK_SIZE;
    const baseWz = chunk.cz * CONFIG.CHUNK_SIZE;
    const TWO_PI = Math.PI * 2;
    const binScale = this.HORIZON_BINS / TWO_PI;
    const binsMask = this.HORIZON_BINS - 1;

    const wrapPi = (a: number): number => {
      if (a > Math.PI) return a - TWO_PI;
      if (a < -Math.PI) return a + TWO_PI;
      return a;
    };

    for (let oz = 0; oz < 8; oz++) {
      const z0 = baseWz + oz * 8;
      const z1 = z0 + 8;
      const midZ = z0 + 4;
      const nearZ = Math.max(z0, Math.min(camZ, z1));

      for (let ox = 0; ox < 8; ox++) {
        const idx = (oz * 8 + ox) * 2;
        const sealMinY = cols[idx];
        const sealMaxY = cols[idx + 1];
        if (sealMaxY - sealMinY < 4 || sealMinY > camY) continue;

        const x0 = baseWx + ox * 8;
        const x1 = x0 + 8;
        const midX = x0 + 4;
        const nearX = Math.max(x0, Math.min(camX, x1));
        const dMin = Math.hypot(nearX - camX, nearZ - camZ);
        if (dMin < 10.0) continue;

        const farX = Math.abs(x0 - camX) > Math.abs(x1 - camX) ? x0 : x1;
        const farZ = Math.abs(z0 - camZ) > Math.abs(z1 - camZ) ? z0 : z1;
        const dMax = Math.hypot(farX - camX, farZ - camZ);

        const angCenter = Math.atan2(midZ - camZ, midX - camX);
        const a0 = wrapPi(Math.atan2(z0 - camZ, x0 - camX) - angCenter);
        const a1 = wrapPi(Math.atan2(z0 - camZ, x1 - camX) - angCenter);
        const a2 = wrapPi(Math.atan2(z1 - camZ, x0 - camX) - angCenter);
        const a3 = wrapPi(Math.atan2(z1 - camZ, x1 - camX) - angCenter);

        const b0 = Math.ceil((angCenter + Math.min(a0, a1, a2, a3)) * binScale);
        const b1 = Math.floor((angCenter + Math.max(a0, a1, a2, a3)) * binScale);
        if (b1 < b0 || b1 - b0 >= 64) continue;

        const dForOcc = sealMaxY >= camY ? dMax : dMin;
        const occSlope = (sealMaxY - camY) / Math.max(1.0, dForOcc);

        for (let b = b0; b <= b1; b++) {
          const bIdx = b & binsMask;
          const prevSlope = this.horizonSlope[bIdx];
          if (occSlope > prevSlope) {
            this.horizonSlope[bIdx] = occSlope;
            this.horizonBaseY[bIdx] =
              prevSlope < -1e8 ? sealMinY : Math.max(this.horizonBaseY[bIdx], sealMinY);
            this.horizonDistMax[bIdx] =
              prevSlope < -1e8 ? dMax : Math.max(this.horizonDistMax[bIdx], dMax);
          }
        }
      }
    }
  }

  private runSubchunkOcclusionBfs(
    camera: THREE.Camera,
    isInfernoRealm: boolean,
    chunksByKey: Map<number, ChunkState>,
    activeChunkList: ChunkState[]
  ): void {
    this.occOriginY = isInfernoRealm ? MIN_WORLD_Y : getBedrockZeroInternalY();
    const camX = camera.position.x;
    const camY = camera.position.y;
    const camZ = camera.position.z;

    const camSx = Math.floor(camX / 32);
    const camSz = Math.floor(camZ / 32);
    const camSy = Math.max(0, Math.min(23, Math.floor((camY - this.occOriginY) / 32)));

    const camChunk = chunksByKey.get(packChunkKey(camSx >> 1, camSz >> 1));
    if (!camChunk || camChunk.state !== 'ready' || !camChunk.occVisBits || camChunk.occVisBits.length !== 96) {
      this.occCullingActive = false;
      return;
    }

    this.occCullingActive = true;
    this.occEpoch = (this.occEpoch + 1) >>> 0;
    if (this.occEpoch === 0) {
      for (let i = 0; i < activeChunkList.length; i++) {
        activeChunkList[i].occStamp?.fill(0);
      }
      this.occEpoch = 1;
    }
    const epoch = this.occEpoch;
    let qHead = 0;
    let qTail = 0;

    const seedCell = (sx: number, sy: number, sz: number) => {
      if (sy < 0 || sy >= 24 || qTail >= this.OCC_BFS_CAP) return;
      const ch = chunksByKey.get(packChunkKey(sx >> 1, sz >> 1));
      if (!ch || ch.state !== 'ready' || !ch.occVisBits || ch.occVisBits.length !== 96) return;
      if (!ch.occStamp) ch.occStamp = new Uint32Array(96);
      if (!ch.occEntryFaces) ch.occEntryFaces = new Uint8Array(96);
      const cIdx = (sy << 2) | ((sz & 1) << 1) | (sx & 1);
      if (ch.occStamp[cIdx] !== epoch) {
        ch.occStamp[cIdx] = epoch;
        ch.occEntryFaces[cIdx] = 64;
        this.occBfsSx[qTail] = sx;
        this.occBfsSy[qTail] = sy;
        this.occBfsSz[qTail] = sz;
        qTail++;
      }
    };

    seedCell(camSx, camSy, camSz);
    const localFx = camX - camSx * 32;
    const localFz = camZ - camSz * 32;
    const localFy = camY - (this.occOriginY + camSy * 32);
    if (localFx < 1.2) seedCell(camSx - 1, camSy, camSz);
    else if (localFx > 30.8) seedCell(camSx + 1, camSy, camSz);
    if (localFy < 1.2) seedCell(camSx, camSy - 1, camSz);
    else if (localFy > 30.8) seedCell(camSx, camSy + 1, camSz);
    if (localFz < 1.2) seedCell(camSx, camSy, camSz - 1);
    else if (localFz > 30.8) seedCell(camSx, camSy, camSz + 1);

    const DX = this.OCC_DX;
    const DY = this.OCC_DY;
    const DZ = this.OCC_DZ;
    const pairTbl = this.OCC_PAIR_BIT;

    while (qHead < qTail) {
      const sx = this.occBfsSx[qHead];
      const sy = this.occBfsSy[qHead];
      const sz = this.occBfsSz[qHead];
      qHead++;

      const ch = chunksByKey.get(packChunkKey(sx >> 1, sz >> 1));
      if (!ch || !ch.occVisBits || !ch.occEntryFaces) continue;
      const cIdx = (sy << 2) | ((sz & 1) << 1) | (sx & 1);
      const vis = ch.occVisBits[cIdx];
      if ((vis & 0x200000) === 0) continue;
      const enteredMask = ch.occEntryFaces[cIdx];
      const isSeed = (enteredMask & 64) !== 0;

      for (let dir = 0; dir < 6; dir++) {
        if (dir === 0 && sx > camSx) continue;
        if (dir === 1 && sx < camSx) continue;
        if (dir === 2 && sy > camSy) continue;
        if (dir === 3 && sy < camSy) continue;
        if (dir === 4 && sz > camSz) continue;
        if (dir === 5 && sz < camSz) continue;

        let canExit = false;
        if (isSeed) {
          canExit = (vis & (1 << (15 + dir))) !== 0;
        } else {
          for (let f = 0; f < 6; f++) {
            if ((enteredMask & (1 << f)) !== 0 && f !== dir && (vis & pairTbl[f * 6 + dir]) !== 0) {
              canExit = true;
              break;
            }
          }
        }
        if (!canExit) continue;

        const nsx = sx + DX[dir];
        const nsy = sy + DY[dir];
        const nsz = sz + DZ[dir];
        if (nsy < 0 || nsy >= 24) continue;

        const nCh = chunksByKey.get(packChunkKey(nsx >> 1, nsz >> 1));
        if (!nCh || nCh.state !== 'ready') continue;

        if (Math.abs(nsx - camSx) > 1 || Math.abs(nsy - camSy) > 1 || Math.abs(nsz - camSz) > 1) {
          const wx0 = nsx * 32;
          const wy0 = this.occOriginY + nsy * 32;
          const wz0 = nsz * 32;
          this.occBoxScratch.min.set(wx0, wy0, wz0);
          this.occBoxScratch.max.set(wx0 + 32, wy0 + 32, wz0 + 32);
          if (!this.frustum.intersectsBox(this.occBoxScratch)) continue;
        }

        if (!nCh.occVisBits || nCh.occVisBits.length !== 96) continue;
        if (!nCh.occStamp) nCh.occStamp = new Uint32Array(96);
        if (!nCh.occEntryFaces) nCh.occEntryFaces = new Uint8Array(96);
        const nIdx = (nsy << 2) | ((nsz & 1) << 1) | (nsx & 1);
        const enterBit = 1 << (dir ^ 1);

        if (nCh.occStamp[nIdx] !== epoch) {
          nCh.occStamp[nIdx] = epoch;
          nCh.occEntryFaces[nIdx] = enterBit;
          if (qTail < this.OCC_BFS_CAP && (nCh.occVisBits[nIdx] & 0x200000) !== 0) {
            this.occBfsSx[qTail] = nsx;
            this.occBfsSy[qTail] = nsy;
            this.occBfsSz[qTail] = nsz;
            qTail++;
          }
        } else if ((nCh.occEntryFaces[nIdx] & enterBit) === 0) {
          nCh.occEntryFaces[nIdx] |= enterBit;
          if (qTail < this.OCC_BFS_CAP && (nCh.occVisBits[nIdx] & 0x200000) !== 0) {
            this.occBfsSx[qTail] = nsx;
            this.occBfsSy[qTail] = nsy;
            this.occBfsSz[qTail] = nsz;
            qTail++;
          }
        }
      }
    }
  }

  private isSectionReachedByBfs(chunk: ChunkState, sec: ChunkSectionMesh): boolean {
    if (!this.occCullingActive || !chunk.occVisBits || chunk.occVisBits.length !== 96) {
      return true;
    }
    const stamp = chunk.occStamp;
    if (!stamp) return false;
    const epoch = this.occEpoch;
    for (let qy = sec.minQy; qy <= sec.maxQy; qy++) {
      const yBase = qy << 2;
      for (let qz = sec.minQz; qz <= sec.maxQz; qz++) {
        const zBase = yBase | (qz << 1);
        for (let qx = sec.minQx; qx <= sec.maxQx; qx++) {
          if (stamp[zBase | qx] === epoch) return true;
        }
      }
    }
    return false;
  }

  private isWorldBoxReachedByBfs(chunk: ChunkState, box?: THREE.Box3): boolean {
    if (!this.occCullingActive || !box || !chunk.occVisBits || chunk.occVisBits.length !== 96) {
      return true;
    }
    const stamp = chunk.occStamp;
    if (!stamp) return false;
    const epoch = this.occEpoch;
    const baseWx = chunk.cx * CONFIG.CHUNK_SIZE;
    const baseWz = chunk.cz * CONFIG.CHUNK_SIZE;
    const minQx = box.min.x - baseWx >= 32 ? 1 : 0;
    const maxQx = box.max.x - baseWx >= 32 ? 1 : 0;
    const minQz = box.min.z - baseWz >= 32 ? 1 : 0;
    const maxQz = box.max.z - baseWz >= 32 ? 1 : 0;
    const minQy = Math.max(0, Math.min(23, Math.floor((box.min.y - this.occOriginY) / 32)));
    const maxQy = Math.max(0, Math.min(23, Math.floor((box.max.y - this.occOriginY) / 32)));
    for (let qy = minQy; qy <= maxQy; qy++) {
      const yBase = qy << 2;
      for (let qz = minQz; qz <= maxQz; qz++) {
        const zBase = yBase | (qz << 1);
        for (let qx = minQx; qx <= maxQx; qx++) {
          if (stamp[zBase | qx] === epoch) return true;
        }
      }
    }
    return false;
  }

  public setChunkAllInvisible(chunk: ChunkState): void {
    if (chunk.fullMesh && chunk.fullMesh.visible) chunk.fullMesh.visible = false;
    if (chunk.sectionMeshes) {
      for (let i = 0; i < chunk.sectionMeshes.length; i++) {
        const m = chunk.sectionMeshes[i].mesh;
        if (m.visible) m.visible = false;
      }
    }
    if (chunk.mesh && chunk.mesh.visible) chunk.mesh.visible = false;
    if (chunk.torchMesh && chunk.torchMesh.visible) chunk.torchMesh.visible = false;
    if (chunk.naturalWaterMesh && chunk.naturalWaterMesh.visible) chunk.naturalWaterMesh.visible = false;
    if (chunk.portalMesh && chunk.portalMesh.visible) chunk.portalMesh.visible = false;
    if (chunk.crystalMesh && chunk.crystalMesh.visible) chunk.crystalMesh.visible = false;
    if (chunk.waterMesh && chunk.waterMesh.visible) chunk.waterMesh.visible = false;
    if (chunk.lavaMesh && chunk.lavaMesh.visible) chunk.lavaMesh.visible = false;
    chunk.wasInFrustum = false;
  }

  public applyChunkFrustumVisibility(
    chunk: ChunkState,
    isInfernoRealm: boolean,
    checkOcclusion: boolean = false
  ): boolean {
    if (!this.isVolumeInFrustum(chunk.boundingBox, chunk.boundingSphere)) {
      if (chunk.wasInFrustum !== false) {
        this.setChunkAllInvisible(chunk);
      }
      return false;
    }

    if (checkOcclusion && this.isWorldBoxHorizonOccluded(chunk.boundingBox, isInfernoRealm)) {
      this.setChunkAllInvisible(chunk);
      chunk.wasInFrustum = true;
      return false;
    }

    chunk.wasInFrustum = true;
    let anyVisible = false;
    const secs = chunk.sectionMeshes;
    const hasAux =
      Boolean(chunk.torchMesh) ||
      Boolean(chunk.naturalWaterMesh) ||
      Boolean(chunk.portalMesh) ||
      Boolean(chunk.crystalMesh) ||
      Boolean(chunk.waterMesh) ||
      Boolean(chunk.lavaMesh);

    const halfSpan = 0.5 * (chunk.spanChunks ?? 1);
    const chunkCenterX = (chunk.cx + halfSpan) * CONFIG.CHUNK_SIZE;
    const chunkCenterZ = (chunk.cz + halfSpan) * CONFIG.CHUNK_SIZE;
    const dxCam = this.cameraInitialized ? chunkCenterX - this.lastCullCamPos.x : 0;
    const dzCam = this.cameraInitialized ? chunkCenterZ - this.lastCullCamPos.z : 0;
    const horizDistSq = dxCam * dxCam + dzCam * dzCam;

    if (secs && secs.length > 0) {
      if (secs.length === 1) {
        if (chunk.fullMesh && chunk.fullMesh.visible) chunk.fullMesh.visible = false;
        const sec0 = secs[0];
        const vis =
          !checkOcclusion ||
          (this.isSectionReachedByBfs(chunk, sec0) &&
            !this.isWorldBoxHorizonOccluded(sec0.worldBox, isInfernoRealm));
        if (sec0.mesh.visible !== vis) sec0.mesh.visible = vis;
        if (!hasAux) return vis;
        if (vis) anyVisible = true;
      } else {
        let visibleSecCount = 0;
        for (let i = 0; i < secs.length; i++) {
          const sec = secs[i];
          const vis =
            this.isVolumeInFrustum(sec.worldBox, sec.worldSphere) &&
            (!checkOcclusion ||
              (this.isSectionReachedByBfs(chunk, sec) &&
                !this.isWorldBoxHorizonOccluded(sec.worldBox, isInfernoRealm)));
          if (vis) visibleSecCount++;
          if (sec.mesh.visible !== vis) sec.mesh.visible = vis;
        }
        if (visibleSecCount > 0) {
          anyVisible = true;
          if (visibleSecCount === secs.length && chunk.fullMesh) {
            if (!chunk.fullMesh.visible) chunk.fullMesh.visible = true;
            for (let i = 0; i < secs.length; i++) {
              const m = secs[i].mesh;
              if (m.visible) m.visible = false;
            }
          } else if (chunk.fullMesh && chunk.fullMesh.visible) {
            chunk.fullMesh.visible = false;
          }
        } else if (chunk.fullMesh && chunk.fullMesh.visible) {
          chunk.fullMesh.visible = false;
        }
      }
    } else if (chunk.mesh) {
      if (chunk.mesh.visible) chunk.mesh.visible = false;
    }

    if (chunk.torchMesh) {
      const vis =
        horizDistSq <= 384 * 384 &&
        this.isVolumeInFrustum(chunk.torchWorldBox, chunk.torchWorldSphere) &&
        (!checkOcclusion ||
          (this.isWorldBoxReachedByBfs(chunk, chunk.torchWorldBox) &&
            !this.isWorldBoxHorizonOccluded(chunk.torchWorldBox, isInfernoRealm)));
      if (chunk.torchMesh.visible !== vis) chunk.torchMesh.visible = vis;
      if (vis) anyVisible = true;
    }
    if (chunk.naturalWaterMesh) {
      const vis =
        this.isVolumeInFrustum(chunk.naturalWaterWorldBox, chunk.naturalWaterWorldSphere) &&
        (!checkOcclusion ||
          (this.isWorldBoxReachedByBfs(chunk, chunk.naturalWaterWorldBox) &&
            !this.isWorldBoxHorizonOccluded(chunk.naturalWaterWorldBox, isInfernoRealm)));
      if (chunk.naturalWaterMesh.visible !== vis) chunk.naturalWaterMesh.visible = vis;
      if (vis) anyVisible = true;
    }
    if (chunk.portalMesh) {
      const vis =
        this.isVolumeInFrustum(chunk.portalWorldBox, chunk.portalWorldSphere) &&
        (!checkOcclusion || !this.isWorldBoxHorizonOccluded(chunk.portalWorldBox, isInfernoRealm));
      if (chunk.portalMesh.visible !== vis) chunk.portalMesh.visible = vis;
      if (vis) anyVisible = true;
    }
    if (chunk.crystalMesh) {
      const vis =
        this.isVolumeInFrustum(chunk.crystalWorldBox, chunk.crystalWorldSphere) &&
        (!checkOcclusion ||
          (this.isWorldBoxReachedByBfs(chunk, chunk.crystalWorldBox) &&
            !this.isWorldBoxHorizonOccluded(chunk.crystalWorldBox, isInfernoRealm)));
      if (chunk.crystalMesh.visible !== vis) chunk.crystalMesh.visible = vis;
      if (vis) anyVisible = true;
    }
    if (chunk.waterMesh) {
      const wGeo = chunk.waterMesh.geometry;
      const vis =
        wGeo.drawRange.count > 0 &&
        this.isVolumeInFrustum(wGeo.boundingBox ?? undefined, wGeo.boundingSphere ?? undefined) &&
        (!checkOcclusion || !this.isWorldBoxHorizonOccluded(wGeo.boundingBox ?? undefined, isInfernoRealm));
      if (chunk.waterMesh.visible !== vis) chunk.waterMesh.visible = vis;
      if (vis) anyVisible = true;
    }
    if (chunk.lavaMesh) {
      const lGeo = chunk.lavaMesh.geometry;
      const vis =
        lGeo.drawRange.count > 0 &&
        this.isVolumeInFrustum(lGeo.boundingBox ?? undefined, lGeo.boundingSphere ?? undefined) &&
        (!checkOcclusion || !this.isWorldBoxHorizonOccluded(lGeo.boundingBox ?? undefined, isInfernoRealm));
      if (chunk.lavaMesh.visible !== vis) chunk.lavaMesh.visible = vis;
      if (vis) anyVisible = true;
    }

    return anyVisible;
  }

  public updateFrustumCulling(
    camera: THREE.Camera,
    isInfernoRealm: boolean,
    chunksByKey: Map<number, ChunkState>,
    activeChunkList: ChunkState[]
  ): number | null {
    const cullT0 = performance.now();
    this.cameraInitialized = true;
    camera.updateMatrixWorld();
    this.lastCullCamPos.copy(camera.position);
    this.projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    let matrixChanged = false;
    const pe = this.projScreenMatrix.elements;
    const lpe = this.lastProjScreenMatrix.elements;
    for (let i = 0; i < 16; i++) {
      if (Math.abs(pe[i] - lpe[i]) > 1e-5) {
        matrixChanged = true;
        break;
      }
    }
    if (!matrixChanged && !this.cameraDirty && !this.occDirty) {
      PerformanceProfiler.accumulateStage('chunkCullingMs', performance.now() - cullT0);
      return null;
    }

    this.lastProjScreenMatrix.copy(this.projScreenMatrix);
    this.cameraDirty = false;
    this.occDirty = false;
    this.frustum.setFromProjectionMatrix(this.projScreenMatrix);

    this.runSubchunkOcclusionBfs(camera, isInfernoRealm, chunksByKey, activeChunkList);

    this.horizonSlope.fill(-1e9);
    this.horizonBaseY.fill(-1e9);
    this.horizonDistMax.fill(1e9);

    const camX = camera.position.x;
    const camZ = camera.position.z;
    const inFrustumList = this.inFrustumChunksScratch;
    inFrustumList.length = 0;

    const len = activeChunkList.length;
    for (let i = 0; i < len; i++) {
      const chunk = activeChunkList[i];
      if (chunk.state === 'cached') continue;
      if (!chunk.mesh && !chunk.waterMesh && !chunk.lavaMesh) continue;

      if (!this.isVolumeInFrustum(chunk.boundingBox, chunk.boundingSphere)) {
        if (chunk.wasInFrustum !== false) {
          this.setChunkAllInvisible(chunk);
        }
        continue;
      }

      const halfSpan = 0.5 * (chunk.spanChunks ?? 1);
      const cxW = (chunk.cx + halfSpan) * CONFIG.CHUNK_SIZE - camX;
      const czW = (chunk.cz + halfSpan) * CONFIG.CHUNK_SIZE - camZ;
      chunk.distSqCam = cxW * cxW + czW * czW;
      inFrustumList.push(chunk);
    }

    if (inFrustumList.length > 1) {
      inFrustumList.sort((a, b) => a.distSqCam! - b.distSqCam!);
    }

    let visibleCount = 0;
    let visibleSections = 0;
    for (let i = 0; i < inFrustumList.length; i++) {
      const chunk = inFrustumList[i];
      if (this.applyChunkFrustumVisibility(chunk, isInfernoRealm, true)) {
        visibleCount++;
      }
      if (!isInfernoRealm && chunk.occColumns && chunk.occColumns.length === 128) {
        this.insertChunkHorizonOccluders(chunk, isInfernoRealm);
      }
      if (chunk.fullMesh && chunk.fullMesh.visible) {
        visibleSections += chunk.sectionMeshes ? chunk.sectionMeshes.length : 1;
      } else if (chunk.sectionMeshes) {
        for (let s = 0; s < chunk.sectionMeshes.length; s++) {
          if (chunk.sectionMeshes[s].mesh.visible) visibleSections++;
        }
      } else if (chunk.mesh && chunk.mesh.visible) {
        visibleSections += 1;
      }
    }
    inFrustumList.length = 0;

    PerformanceProfiler.updateChunkVisibilityMetrics({
      visibleChunks: visibleCount,
      visibleSections,
    });
    PerformanceProfiler.accumulateStage('chunkCullingMs', performance.now() - cullT0);
    return visibleCount;
  }
}
