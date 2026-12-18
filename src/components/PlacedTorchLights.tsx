import React, { useMemo, useRef, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useWorldStore } from '../store/worldStore';
import { DEVICE_PERF_PROFILE } from '../utils/deviceProfile';
import {
  BlockType,
  getBlockId,
  isFireBlock,
  isFlammableBlock,
  isEternalFireBaseBlock,
  isExplosiveHellstoneBlock,
  isWaterBlock,
  isSolidCollidableBlock,
} from '../world/BlockRegistry';
import { getBedrockZeroInternalY, getProceduralBlockType, MIN_WORLD_Y } from '../world/procedural';
import { getProceduralInfernoFireDisplayY } from '../world/inferno';
import { getWorldSeed, registerSeedChangeListener } from '../world/seed';
import { registerWorldGenConfigListener } from '../world/WorldSettings';
import { ModifiedBlocksIndex } from '../world/ModifiedBlocksIndex';
import {
  acquireSharedSmokeNoiseTexture,
  acquireSharedSmokePlaneGeometry,
  createRealSmokeMaterial,
  getSharedSmokePlaneGeometry,
  hideSmokeParticleInstance,
  releaseSharedSmokeNoiseTexture,
  releaseSharedSmokePlaneGeometry,
  writeSmokeParticleInstance,
} from '../utils/realSmokeShader';
import { AdaptivePerformanceManager } from '../utils/AdaptivePerformanceManager';
import { PerformanceProfiler } from '../utils/PerformanceProfiler';

let _exportedActiveTorchSmokeCount = 0;
export function getActiveTorchSmokeCount(): number {
  return _exportedActiveTorchSmokeCount;
}

const MAX_ACTIVE_TORCH_LIGHTS = DEVICE_PERF_PROFILE.maxPointLights;
const MAX_SMOKE_PARTICLES = DEVICE_PERF_PROFILE.isMobile ? 48 : 96;
const ID_TORCH = getBlockId('sc:torch');
const ID_FIRE = BlockType.FIRE;
const ID_ABYSSAL_CRYSTAL = BlockType.ABYSSAL_CRYSTAL;

const CRYSTAL_LIGHT_HEX: readonly number[] = [
  0x2ef0ff, // 0: Cyan / Aqua Light
  0xb866ff, // 1: Lavender / Lilac Light
  0xff47ad, // 2: Rose / Sakura Pink Light
  0x2eff9e, // 3: Mint / Seafoam Light
  0x4d88ff, // 4: Periwinkle Blue Light
  0xff8547, // 5: Peach / Coral Light
  0xaaff38, // 6: Lime Light
  0xee42ff, // 7: Orchid / Magenta Light
  0x1fd4ff, // 8: Ice Cerulean Blue Light
  0xffdb38, // 9: Warm Amber / Lemon Light
  0x8538ff, // 10: Electric Amethyst Purple Light
  0x24fc7a, // 11: Emerald Jade Green Light
  0xff5c72, // 12: Flamingo Blush Pink Light
  0x5caeff, // 13: Sky / Baby Blue Light
  0xd480ff, // 14: Wisteria / Mauve Light
  0x1cf5d8, // 15: Turquoise / Celeste Light
  0xffa333, // 16: Apricot / Tangerine Light
  0xfc389a, // 17: Hot Rose Quartz Pink Light
  0x5c5cff, // 18: Indigo Iris Blue-Violet Light
  0x6bff6b, // 19: Honeydew / Spring Green Light
  0xff6bd6, // 20: Cotton Candy Pink Light
  0x42e8f0, // 21: Glacier Frost Cyan Light
  0xcf42f5, // 22: Heliotrope Violet Light
  0xeef547, // 23: Citrine / Canary Yellow Light
];

function getCrystalLightHex(wx: number, wz: number): number {
  const cellX = Math.floor(wx / 26);
  const cellZ = Math.floor(wz / 26);
  const h = Math.abs(Math.imul(cellX ^ 0x5bd1e995, 73856093) ^ Math.imul(cellZ ^ 0x1b873593, 83492791)) >>> 0;
  return CRYSTAL_LIGHT_HEX[h % CRYSTAL_LIGHT_HEX.length];
}

interface EmitterData {
  key: string;
  x: number;
  y: number;
  z: number;
  isFire: boolean;
  isLava?: boolean;
  isCrystal?: boolean;
  crystalHex?: number;
  colorHex?: number;
  blockId?: number;
  lightLevel?: number;
  distance?: number;
  intensity?: number;
  decay?: number;
  flicker?: boolean;
}

const reusableNearby: Array<{ emitter: EmitterData; distSq: number }> = [];
const _smokeDummyObj = new THREE.Object3D();
const _smokeColorScratch = new THREE.Color();
const _camForwardScratch = new THREE.Vector3();
const MAX_INFERNO_CHUNK_FIRE_CACHE = 256;
const _infernoChunkFireCache = new Map<string, Array<{ x: number; dispY: number; z: number }>>();

registerSeedChangeListener(() => {
  _infernoChunkFireCache.clear();
});

registerWorldGenConfigListener(() => {
  _infernoChunkFireCache.clear();
});

function isHellstoneSupport(id: number): boolean {
  return id === BlockType.HELLSTONE || isExplosiveHellstoneBlock(id);
}

export function PlacedTorchLights() {
  const worldId = useWorldStore(s => s.currentWorld?.id);
  const emittersVersion = useWorldStore(s => s.modifiedEmittersVersion);

  // O(1) indexed lookup of all placed torches, fire blocks, and abyssal crystal blocks
  const emitters = useMemo(() => {
    const mods = useWorldStore.getState().currentWorld?.modifiedBlocks;
    return ModifiedBlocksIndex.getEmitters(worldId, mods);
  }, [worldId, emittersVersion]);

  // Light element references
  const lightRefs = useRef<(THREE.PointLight | null)[]>([]);
  const poolSize = MAX_ACTIVE_TORCH_LIGHTS;

  // Ultra-lightweight InstancedMesh Volumetric Real Smoke Pool (96 slots, 1 draw call, zero CPU matrix/trig math)
  const smokeMeshRef = useRef<THREE.InstancedMesh>(null);
  const smokeState = useRef({
    active: new Uint8Array(MAX_SMOKE_PARTICLES),
    isFireSource: new Uint8Array(MAX_SMOKE_PARTICLES),
    px: new Float32Array(MAX_SMOKE_PARTICLES),
    py: new Float32Array(MAX_SMOKE_PARTICLES),
    pz: new Float32Array(MAX_SMOKE_PARTICLES),
    vx: new Float32Array(MAX_SMOKE_PARTICLES),
    vy: new Float32Array(MAX_SMOKE_PARTICLES),
    vz: new Float32Array(MAX_SMOKE_PARTICLES),
    age: new Float32Array(MAX_SMOKE_PARTICLES),
    maxAge: new Float32Array(MAX_SMOKE_PARTICLES),
    baseScale: new Float32Array(MAX_SMOKE_PARTICLES),
    rotBase: new Float32Array(MAX_SMOKE_PARTICLES),
    rotSpeed: new Float32Array(MAX_SMOKE_PARTICLES),
    shade: new Float32Array(MAX_SMOKE_PARTICLES),
    seed: new Float32Array(MAX_SMOKE_PARTICLES),
    activeSmokeCount: 0,
    spawnAcc: 0,
    naturalScanAcc: 0,
    lastScanX: -999999,
    lastScanY: -999999,
    lastScanZ: -999999,
    lastModsVersion: -1,
    naturalFires: [] as EmitterData[],
    nextSlot: 0,
    fireTickAcc: 0,
    fireAges: new Map<string, number>(),
  });

  const smokeGeometry = useMemo(() => getSharedSmokePlaneGeometry(), []);
  const smokeMaterial = useMemo(() => createRealSmokeMaterial(), []);

  // Reset fire state when switching worlds
  useEffect(() => {
    _infernoChunkFireCache.clear();
    smokeState.current.fireAges.clear();
    smokeState.current.naturalFires.length = 0;
    smokeState.current.lastScanX = -999999;
  }, [worldId]);

  // Initialize all smoke instances to inactive (scale 0) & lease shared smoke GPU assets
  useEffect(() => {
    acquireSharedSmokePlaneGeometry();
    acquireSharedSmokeNoiseTexture();
    const mesh = smokeMeshRef.current;
    if (mesh) {
      const matArr = mesh.instanceMatrix.array as Float32Array;
      for (let i = 0; i < MAX_SMOKE_PARTICLES; i++) {
        hideSmokeParticleInstance(matArr, i);
      }
      mesh.instanceMatrix.needsUpdate = true;
      PerformanceProfiler.setMemoryBufferBytes(
        'torch_smoke_buffers',
        'particleBuffers',
        matArr.byteLength
      );
    }
    return () => {
      PerformanceProfiler.removeMemoryBufferEntry('torch_smoke_buffers');
      PerformanceProfiler.setParticleCounts({ torchSmoke: 0 });
      smokeState.current.fireAges.clear();
      smokeState.current.naturalFires.length = 0;
      _infernoChunkFireCache.clear();
      smokeMaterial.dispose();
      releaseSharedSmokeNoiseTexture();
      releaseSharedSmokePlaneGeometry();
    };
  }, [smokeMaterial]);

  const frameTickRef = useRef(0);

  useFrame(({ camera, clock }, rawDelta) => {
    const t0 = performance.now();
    frameTickRef.current = (frameTickRef.current + 1) | 0;
    const dt = Math.min(rawDelta, 0.05);
    const camX = camera.position.x;
    const camY = camera.position.y;
    const camZ = camera.position.z;
    const time = clock.getElapsedTime();
    const st = smokeState.current;
    const visState = AdaptivePerformanceManager.getVisualState();
    const smokeMaxDistSq = visState.torchSmokeMaxDistMeters * visState.torchSmokeMaxDistMeters;
    const envStride = visState.secondaryEnvEffectStride;
    const maxAllowedPointLights = Math.min(poolSize, visState.pointLightMaxCount);

    // 0. Movement-gated O(1)-filtered scan for procedural fires in the Inferno near the player
    st.naturalScanAcc += dt;
    if (st.naturalScanAcc >= 0.40) {
      st.naturalScanAcc = 0;
      const bedrockZeroY = getBedrockZeroInternalY();
      if (camY < bedrockZeroY + 4) {
        const storeSt = useWorldStore.getState();
        const mods = storeSt.currentWorld?.modifiedBlocks;
        const modsVer = storeSt.modifiedBlocksVersion;
        const baseX = Math.floor(camX);
        const baseY = Math.floor(camY);
        const baseZ = Math.floor(camZ);
        if (
          Math.abs(baseX - st.lastScanX) >= 2 ||
          Math.abs(baseY - st.lastScanY) >= 2 ||
          Math.abs(baseZ - st.lastScanZ) >= 2 ||
          st.lastModsVersion !== modsVer
        ) {
          st.lastScanX = baseX;
          st.lastScanY = baseY;
          st.lastScanZ = baseZ;
          st.lastModsVersion = modsVer;

          const seed = getWorldSeed();
          const found: EmitterData[] = [];
          const camDispY = baseY - bedrockZeroY;
          const scanRad = 38;
          const scanRadSq = scanRad * scanRad;
          const minCx = Math.floor((baseX - scanRad) / 16);
          const maxCx = Math.floor((baseX + scanRad) / 16);
          const minCz = Math.floor((baseZ - scanRad) / 16);
          const maxCz = Math.floor((baseZ + scanRad) / 16);

          for (let cx = minCx; cx <= maxCx; cx++) {
            for (let cz = minCz; cz <= maxCz; cz++) {
              const ck = `${cx},${cz}`;
              let chunkFires = _infernoChunkFireCache.get(ck);
              if (!chunkFires) {
                chunkFires = [];
                const startX = cx * 16;
                const startZ = cz * 16;
                for (let lz = 0; lz < 16; lz++) {
                  const wz = startZ + lz;
                  for (let lx = 0; lx < 16; lx++) {
                    const wx = startX + lx;
                    const fDispY = getProceduralInfernoFireDisplayY(wx, wz, seed);
                    if (fDispY !== null) {
                      chunkFires.push({ x: wx, dispY: fDispY, z: wz });
                    }
                  }
                }
                if (_infernoChunkFireCache.size >= MAX_INFERNO_CHUNK_FIRE_CACHE) {
                  const oldestKey = _infernoChunkFireCache.keys().next().value;
                  if (oldestKey !== undefined) {
                    _infernoChunkFireCache.delete(oldestKey);
                  }
                }
                _infernoChunkFireCache.set(ck, chunkFires);
              } else {
                // Touch LRU order
                _infernoChunkFireCache.delete(ck);
                _infernoChunkFireCache.set(ck, chunkFires);
              }

              for (let f = 0; f < chunkFires.length; f++) {
                const fire = chunkFires[f];
                const dx = fire.x - baseX;
                const dz = fire.z - baseZ;
                if (dx * dx + dz * dz <= scanRadSq) {
                  const by = bedrockZeroY + fire.dispY;
                  if (Math.abs(by - baseY) <= 32) {
                    const mk = `${fire.x},${by},${fire.z}`;
                    if (mods && mods[mk] !== undefined) continue;
                    found.push({ key: mk, x: fire.x, y: by, z: fire.z, isFire: true });
                  }
                }
              }
            }
          }
          st.naturalFires = found;
        }
      } else if (st.naturalFires.length > 0) {
        st.naturalFires = [];
        st.lastScanX = -999999;
      }
    }

    const smokeMesh = smokeMeshRef.current;
    if (emitters.length === 0 && st.naturalFires.length === 0 && st.activeSmokeCount === 0) {
      for (let i = 0; i < poolSize; i++) {
        const light = lightRefs.current[i];
        if (light && (light.visible || light.intensity !== 0)) {
          light.intensity = 0;
          light.visible = false;
        }
      }
      if (smokeMesh && (smokeMesh.visible || smokeMesh.count !== 0)) {
        smokeMesh.count = 0;
        smokeMesh.visible = false;
      }
      PerformanceProfiler.setParticleCounts({ torchSmoke: 0 });
      PerformanceProfiler.accumulateStage('lightingMs', performance.now() - t0);
      return;
    }

    if (st.activeSmokeCount > 0) {
      smokeMaterial.uniforms.uTime.value = time;
    }

    // 1. Find closest placed torches & fire blocks (including natural fires on Pedra Infernal) within 64 blocks radius
    const maxRangeSq = 64 * 64;
    let nearbyCount = 0;

    const pushNearby = (e: EmitterData) => {
      const dx = e.x + 0.5 - camX;
      const dy = e.y + 0.6 - camY;
      const dz = e.z + 0.5 - camZ;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq < maxRangeSq) {
        if (nearbyCount < reusableNearby.length) {
          reusableNearby[nearbyCount].emitter = e;
          reusableNearby[nearbyCount].distSq = distSq;
        } else {
          reusableNearby.push({ emitter: e, distSq });
        }
        nearbyCount++;
      }
    };

    for (let i = 0; i < emitters.length; i++) {
      pushNearby(emitters[i]);
    }
    for (let i = 0; i < st.naturalFires.length; i++) {
      pushNearby(st.naturalFires[i]);
    }

    reusableNearby.length = nearbyCount;
    if (nearbyCount > 1) {
      reusableNearby.sort((a, b) => a.distSq - b.distSq);
    }

    // 2. Update dynamic flickering point lights (tightened range + behind-camera filter + cap of 6 to limit shader NUM_POINT_LIGHTS cost)
    const pointLightCap = Math.min(maxAllowedPointLights, 6);
    const maxPointLightDistSq = 32 * 32;
    camera.getWorldDirection(_camForwardScratch);
    const fwdX = _camForwardScratch.x;
    const fwdY = _camForwardScratch.y;
    const fwdZ = _camForwardScratch.z;

    let assignedLights = 0;
    for (let idx = 0; idx < nearbyCount && assignedLights < pointLightCap; idx++) {
      const item = reusableNearby[idx];
      if (item.distSq > maxPointLightDistSq) break;
      const em = item.emitter;

      // Skip emitters > 10m away that sit clearly behind the camera view
      if (item.distSq > 100) {
        const dx = em.x + 0.5 - camX;
        const dy = em.y + 0.6 - camY;
        const dz = em.z + 0.5 - camZ;
        const dot = dx * fwdX + dy * fwdY + dz * fwdZ;
        if (dot < -0.25 * Math.sqrt(item.distSq)) continue;
      }

      const light = lightRefs.current[assignedLights];
      assignedLights++;
      if (!light) continue;

      if (!light.visible) light.visible = true;
      const phase = em.x * 0.73 + em.z * 1.31;
      if (em.isCrystal) {
        light.position.set(em.x + 0.5, em.y + 0.5, em.z + 0.5);
        light.distance = em.distance ?? 34;
        light.decay = em.decay ?? 1.30;
        light.color.setHex(em.crystalHex ?? 0x2ef0ff);
        light.intensity = (em.intensity ?? 9.5) + Math.sin(time * 2.4 + phase) * 0.45;
      } else {
        const posY = em.y + (em.isFire ? 1.15 : em.isLava ? 0.95 : 0.88);
        light.position.set(em.x + 0.5, posY, em.z + 0.5);
        light.distance = em.distance ?? (em.isFire ? 68 : em.isLava ? 54 : 38);
        light.decay = em.decay ?? (em.isFire ? 1.15 : em.isLava ? 1.20 : 1.28);
        const colorHex = em.colorHex ?? em.crystalHex ?? (em.isFire ? 0xff9224 : em.isLava ? 0xff5a10 : 0xffa834);
        light.color.setHex(colorHex);

        const baseInt = em.intensity ?? (em.isFire ? 18.5 : em.isLava ? 16.5 : 10.5);
        if (em.flicker !== false) {
          const speed = em.isFire ? 11.5 : 8.5;
          const amp = em.isFire ? 1.5 : 0.65;
          const flicker =
            Math.sin(time * speed + phase) * amp +
            Math.cos(time * 17.0 + phase * 0.74) * (amp * 0.45);
          light.intensity = Math.max(0.1, baseInt + flicker);
        } else {
          light.intensity = baseInt;
        }
      }
    }

    for (let i = assignedLights; i < poolSize; i++) {
      const light = lightRefs.current[i];
      if (light && (light.visible || light.intensity !== 0)) {
        light.intensity = 0;
        light.visible = false;
      }
    }

    // 3. Spawn real volumetric smoke wisps from nearby Fire blocks & Torch tips (within adaptive smoke distance)
    const particleT0 = performance.now();
    st.spawnAcc += dt;
    if (st.spawnAcc >= 0.065 * envStride && nearbyCount > 0) {
      st.spawnAcc = 0;
      const maxSmokeEmitCheck = Math.min(nearbyCount, 12);
      for (let i = 0; i < maxSmokeEmitCheck; i++) {
        const item = reusableNearby[i];
        if (item.distSq > smokeMaxDistSq) break;
        const em = item.emitter;
        if (em.isCrystal || em.isLava) continue;
        const isCamp = em.blockId === 531;
        const isTorchLike = em.isFire || em.blockId === ID_TORCH || em.blockId === 5 || isCamp;
        if (!isTorchLike) continue;
        const chance = em.isFire ? 0.58 : isCamp ? 0.65 : 0.32;
        if (Math.random() > chance) continue;

        let slot: number;
        if (st.activeSmokeCount < MAX_SMOKE_PARTICLES) {
          slot = st.activeSmokeCount++;
        } else {
          slot = st.nextSlot;
          st.nextSlot = (st.nextSlot + 1) % MAX_SMOKE_PARTICLES;
        }

        st.active[slot] = 1;
        st.isFireSource[slot] = em.isFire ? 1 : 0;
        const spread = em.isFire ? 0.64 : 0.14;
        st.px[slot] = em.x + 0.5 + (Math.random() - 0.5) * spread;
        st.py[slot] = em.y + (em.isFire ? 1.55 + Math.random() * 0.45 : 0.96 + Math.random() * 0.10);
        st.pz[slot] = em.z + 0.5 + (Math.random() - 0.5) * spread;
        st.vx[slot] = (Math.random() - 0.5) * (em.isFire ? 0.22 : 0.12);
        st.vy[slot] = (em.isFire ? 0.78 : 0.52) + Math.random() * (em.isFire ? 0.42 : 0.22);
        st.vz[slot] = (Math.random() - 0.5) * (em.isFire ? 0.22 : 0.12);
        st.age[slot] = 0;
        st.maxAge[slot] = (em.isFire ? 2.1 : 1.55) + Math.random() * 0.85;
        st.baseScale[slot] = em.isFire ? 0.44 + Math.random() * 0.24 : 0.22 + Math.random() * 0.12;
        st.rotBase[slot] = Math.random() * Math.PI * 2;
        st.rotSpeed[slot] = (Math.random() - 0.5) * 1.1;
        st.shade[slot] = em.isFire ? 0.22 + Math.random() * 0.18 : 0.34 + Math.random() * 0.18;
        st.seed[slot] = Math.random() * 100.0;
      }
    }

    // 4. Advance & render compacted active smoke particles in single InstancedMesh (direct Float32Array write)
    const mesh = smokeMeshRef.current;
    if (mesh && st.activeSmokeCount > 0) {
      smokeMaterial.uniforms.uTime.value = time;
      const matArr = mesh.instanceMatrix.array as Float32Array;
      let i = 0;
      while (i < st.activeSmokeCount) {
        st.age[i] += dt;
        const lifeNorm = st.age[i] / st.maxAge[i];
        if (lifeNorm >= 1.0) {
          const last = --st.activeSmokeCount;
          if (i < last) {
            st.isFireSource[i] = st.isFireSource[last];
            st.px[i] = st.px[last];
            st.py[i] = st.py[last];
            st.pz[i] = st.pz[last];
            st.vx[i] = st.vx[last];
            st.vy[i] = st.vy[last];
            st.vz[i] = st.vz[last];
            st.age[i] = st.age[last];
            st.maxAge[i] = st.maxAge[last];
            st.baseScale[i] = st.baseScale[last];
            st.rotBase[i] = st.rotBase[last];
            st.rotSpeed[i] = st.rotSpeed[last];
            st.shade[i] = st.shade[last];
            st.seed[i] = st.seed[last];
          }
          st.active[last] = 0;
          continue;
        }

        // Upward thermal buoyancy (lateral organic curl is computed directly in Vertex Shader on GPU!)
        st.vy[i] = Math.max(0.32, st.vy[i] * (1.0 - 0.18 * dt));
        st.px[i] += st.vx[i] * dt;
        st.py[i] += st.vy[i] * dt;
        st.pz[i] += st.vz[i] * dt;

        // Real smoke continuously expands as it rises and mixes with ambient air
        const isFire = st.isFireSource[i] === 1;
        const expandFactor = 0.72 + Math.pow(lifeNorm, 0.72) * (isFire ? 1.85 : 1.35);
        const worldScale = st.baseScale[i] * expandFactor;

        // Smooth fade-in at flame tip and natural volumetric dissipation at top
        const fadeIn = lifeNorm < 0.14 ? lifeNorm / 0.14 : 1.0;
        const fadeOut = lifeNorm > 0.35 ? Math.max(0.0, 1.0 - (lifeNorm - 0.35) / 0.65) : 1.0;
        const opacity = fadeIn * fadeOut * (isFire ? 0.56 : 0.38);

        const rotRad = st.rotBase[i] + st.age[i] * st.rotSpeed[i];
        const g = st.shade[i] + lifeNorm * 0.18;

        // Warm firelight under-glow illuminates the bottom of the smoke plume near the flames
        const underGlow = isFire
          ? Math.max(0.0, 1.0 - lifeNorm * 2.2) * 0.95
          : Math.max(0.0, 1.0 - lifeNorm * 2.8) * 0.55;

        writeSmokeParticleInstance(
          matArr,
          i,
          st.px[i],
          st.py[i],
          st.pz[i],
          worldScale,
          g + 0.03,
          g + 0.015,
          g,
          opacity,
          rotRad,
          lifeNorm,
          st.seed[i],
          underGlow,
          1.0,
          0.48,
          0.12,
          isFire ? 1.14 : 1.08
        );
        i++;
      }

      if (st.activeSmokeCount > 0) {
        mesh.count = st.activeSmokeCount;
        if (!mesh.visible) mesh.visible = true;
        mesh.instanceMatrix.needsUpdate = true;
      } else {
        mesh.count = 0;
        if (mesh.visible) mesh.visible = false;
      }
    } else if (mesh && (mesh.visible || mesh.count !== 0)) {
      mesh.count = 0;
      mesh.visible = false;
    }
    _exportedActiveTorchSmokeCount = st.activeSmokeCount;
    const particleElapsed = performance.now() - particleT0;
    PerformanceProfiler.accumulateStage('particleUpdatesMs', particleElapsed);
    PerformanceProfiler.setParticleCounts({ torchSmoke: st.activeSmokeCount });

    // 5. Throttled Fire Physics & Spread Simulator (runs once every 1.25s — zero frame impact)
    st.fireTickAcc += dt;
    if (st.fireTickAcc >= 1.25) {
      const tickDt = st.fireTickAcc;
      st.fireTickAcc = 0;

      const cm = (window as any).chunkManager;
      const storeState = useWorldStore.getState();
      const mods = storeState.currentWorld?.modifiedBlocks;
      if (cm && mods) {
        const bedrockZeroY = getBedrockZeroInternalY();
        const getBlk = (bx: number, by: number, bz: number): number => {
          const mk = `${bx},${by},${bz}`;
          if (mods[mk] !== undefined) return mods[mk];
          if (cm.getWorldBlockAt) return cm.getWorldBlockAt(bx, by, bz);
          return getProceduralBlockType(bx, by, bz);
        };
        const hasWaterAt = (bx: number, by: number, bz: number): boolean => {
          const b = getBlk(bx, by, bz);
          if (isWaterBlock(b)) return true;
          if (cm.getWaterLayers && cm.getWaterLayers(bx, by, bz) > 0) return true;
          return false;
        };

        let activeFireTotal = 0;
        for (let i = 0; i < emitters.length; i++) {
          if (emitters[i].isFire) activeFireTotal++;
        }

        for (let i = 0; i < emitters.length; i++) {
          const em = emitters[i];
          if (!em.isFire) continue;
          const { key, x, y, z } = em;

          const belowId = getBlk(x, y - 1, z);

          // REGRA ESPECIAL: Pedra Infernal (Hellstone) pega fogo sem apagar!
          // O fogo colocado ou que surge na Pedra Infernal NUNCA apaga sozinho (só apaga se for apagado manualmente ou se a Pedra Infernal embaixo for quebrada).
          if (isHellstoneSupport(belowId)) {
            // Ainda pode espalhar fogo para blocos inflamáveis ou outras Pedras Infernais adjacentes, mas nunca se apaga!
            if (activeFireTotal < 24 && Math.random() < 0.25) {
              const ox = Math.floor(Math.random() * 3) - 1;
              const oy = Math.floor(Math.random() * 3) - 1;
              const oz = Math.floor(Math.random() * 3) - 1;
              const tx = x + ox;
              const ty = y + oy;
              const tz = z + oz;
              if (
                ty > MIN_WORLD_Y + 2 &&
                ty !== bedrockZeroY &&
                getBlk(tx, ty, tz) === 0 &&
                !hasWaterAt(tx, ty, tz)
              ) {
                const targetBelow = getBlk(tx, ty - 1, tz);
                const targetSupport =
                  isHellstoneSupport(targetBelow) ||
                  isFlammableBlock(targetBelow) ||
                  isFlammableBlock(getBlk(tx + 1, ty, tz)) ||
                  isFlammableBlock(getBlk(tx - 1, ty, tz)) ||
                  isFlammableBlock(getBlk(tx, ty, tz + 1)) ||
                  isFlammableBlock(getBlk(tx, ty, tz - 1));
                if (targetSupport) {
                  storeState.updateBlock(tx, ty, tz, ID_FIRE);
                  cm.notifyBlockChanged(tx, ty, tz);
                  activeFireTotal++;
                }
              }
            }
            continue;
          }

          // A) Extinguish immediately if touched by water (for non-Hellstone blocks)
          if (
            hasWaterAt(x, y, z) ||
            hasWaterAt(x, y + 1, z) ||
            hasWaterAt(x + 1, y, z) ||
            hasWaterAt(x - 1, y, z) ||
            hasWaterAt(x, y, z + 1) ||
            hasWaterAt(x, y, z - 1)
          ) {
            st.fireAges.delete(key);
            storeState.updateBlock(x, y, z, 0);
            cm.notifyBlockChanged(x, y, z);
            continue;
          }

          const adjFlammable =
            isFlammableBlock(belowId) ||
            isFlammableBlock(getBlk(x + 1, y, z)) ||
            isFlammableBlock(getBlk(x - 1, y, z)) ||
            isFlammableBlock(getBlk(x, y, z + 1)) ||
            isFlammableBlock(getBlk(x, y, z - 1)) ||
            isFlammableBlock(getBlk(x, y + 1, z));

          // B) Extinguish if block below was broken and no adjacent flammable block supports it
          if (!isSolidCollidableBlock(belowId) && !adjFlammable) {
            st.fireAges.delete(key);
            storeState.updateBlock(x, y, z, 0);
            cm.notifyBlockChanged(x, y, z);
            continue;
          }

          // C) Eternal fire on other eternal base blocks (Magma Block, Dark Basalt, Coal Ore)
          const isEternal = isEternalFireBaseBlock(belowId);
          if (isEternal && !adjFlammable) {
            continue;
          }

          const prevAge = st.fireAges.get(key) ?? 0;
          const nextAge = prevAge + tickDt;
          st.fireAges.set(key, nextAge);

          // D) Flammable block spread & consumption (also ignites nearby Pedra Infernal!)
          if (adjFlammable) {
            if (activeFireTotal < 24 && Math.random() < 0.28) {
              const ox = Math.floor(Math.random() * 3) - 1;
              const oy = Math.floor(Math.random() * 3) - 1;
              const oz = Math.floor(Math.random() * 3) - 1;
              const tx = x + ox;
              const ty = y + oy;
              const tz = z + oz;
              if (
                ty > MIN_WORLD_Y + 2 &&
                ty !== bedrockZeroY &&
                getBlk(tx, ty, tz) === 0 &&
                !hasWaterAt(tx, ty, tz)
              ) {
                const targetBelow = getBlk(tx, ty - 1, tz);
                const targetSupport =
                  isHellstoneSupport(targetBelow) ||
                  isFlammableBlock(targetBelow) ||
                  isFlammableBlock(getBlk(tx + 1, ty, tz)) ||
                  isFlammableBlock(getBlk(tx - 1, ty, tz)) ||
                  isFlammableBlock(getBlk(tx, ty, tz + 1)) ||
                  isFlammableBlock(getBlk(tx, ty, tz - 1));
                if (targetSupport) {
                  storeState.updateBlock(tx, ty, tz, ID_FIRE);
                  cm.notifyBlockChanged(tx, ty, tz);
                  activeFireTotal++;
                }
              }
            }

            // Consume adjacent flammable block after burning for ~7.5s
            if (nextAge >= 7.5) {
              const neighbors: Array<[number, number, number]> = [
                [x, y - 1, z],
                [x + 1, y, z],
                [x - 1, y, z],
                [x, y, z + 1],
                [x, y, z - 1],
                [x, y + 1, z],
              ];
              for (const [nx, ny, nz] of neighbors) {
                const nb = getBlk(nx, ny, nz);
                if (isFlammableBlock(nb) && ny !== bedrockZeroY && ny > MIN_WORLD_Y + 1) {
                  const spreadUp = getBlk(nx, ny + 1, nz) === 0 && Math.random() < 0.45;
                  storeState.updateBlock(nx, ny, nz, spreadUp ? ID_FIRE : 0);
                  cm.notifyBlockChanged(nx, ny, nz);
                  break;
                }
              }
              if (!isEternal) {
                st.fireAges.delete(key);
                storeState.updateBlock(x, y, z, 0);
                cm.notifyBlockChanged(x, y, z);
              } else {
                st.fireAges.set(key, 0);
              }
            }
          } else if (!isEternal && nextAge >= 14.0) {
            // E) Non-flammable, non-eternal surface fire naturally burns out after ~14s
            st.fireAges.delete(key);
            storeState.updateBlock(x, y, z, 0);
            cm.notifyBlockChanged(x, y, z);
          }
        }
      }
    }
    const totalTorchMs = performance.now() - t0;
    PerformanceProfiler.accumulateStage('lightingMs', Math.max(0, totalTorchMs - particleElapsed));
  });

  return (
    <group name="placed-torch-lights-and-smoke">
      {Array.from({ length: poolSize }).map((_, i) => (
        <pointLight
          key={i}
          ref={el => (lightRefs.current[i] = el)}
          color="#ffa834"
          intensity={0}
          distance={36}
          decay={1.35}
          visible={false}
        />
      ))}
      <instancedMesh
        ref={smokeMeshRef}
        args={[smokeGeometry, smokeMaterial, MAX_SMOKE_PARTICLES]}
        count={0}
        visible={false}
        frustumCulled={false}
      />
    </group>
  );
}
