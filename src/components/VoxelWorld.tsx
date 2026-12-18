import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useThree, useFrame } from '@react-three/fiber';
import { usePlayerStore } from '../store/playerStore';
import { useSettingsStore } from '../store/settingsStore';
import { useWorldStore } from '../store/worldStore';
import { ChunkManager } from '../world/ChunkManager';
import { VoxelShaderPipeline } from '../world/shaders/VoxelShaderPipeline';
import { PerformanceProfiler } from '../utils/PerformanceProfiler';
import { AdaptivePerformanceManager } from '../utils/AdaptivePerformanceManager';
import { CattleHerdManager } from '../world/CattleHerdManager';
import { PoultryFlockManager } from '../world/PoultryFlockManager';
import { HorseManager } from '../world/HorseManager';
import { BirdFlockManager } from '../world/BirdFlockManager';
import { NPCManager } from '../world/NPCManager';

const REQUIRED_SETTLED_RENDER_FRAMES = 2;

export function VoxelWorld() {
  const playerChunk = usePlayerStore(s => s.playerChunk);
  const renderDistance = useSettingsStore(s => s.renderDistance);
  const greedyMeshingEnabled = useSettingsStore(s => s.greedyMeshingEnabled);
  const lodDistanceFactor = useSettingsStore(s => s.lodDistanceFactor);
  const distanceFogEnabled = useSettingsStore(s => s.distanceFogEnabled);
  const distanceFogIntensity = useSettingsStore(s => s.distanceFogIntensity);
  const vegetationEnabled = useSettingsStore(s => s.vegetationEnabled);
  const grassDensity = useSettingsStore(s => s.grassDensity);
  const horizonDistance = useSettingsStore(s => s.horizonDistance);
  const distantVegetationDensity = useSettingsStore(s => s.distantVegetationDensity);
  
  const groupRef = useRef<THREE.Group>(null);
  const managerRef = useRef<ChunkManager | null>(null);
  const settledFramesRef = useRef(0);
  const lastReportedProgressRef = useRef(-1);
  const lastReportedStatusRef = useRef('');
  const { gl, invalidate } = useThree();
  const worldChunksReady = useWorldStore((s) => s.worldChunksReady);

  const syncInitialLoadingGate = (countSettledFrame: boolean) => {
    const manager = managerRef.current;
    if (!manager) return;
    const wStore = useWorldStore.getState();
    if (wStore.worldLoaded) return;

    const chunkStatus = manager.getWorldLoadingStatus();
    const subsystemsReady =
      wStore.worldPersistenceReady &&
      wStore.worldTexturesReady &&
      wStore.worldEntitiesReady &&
      chunkStatus.playableChunksReady;

    if (subsystemsReady && !wStore.worldChunksReady) {
      wStore.setWorldChunksReady(true);
      invalidate();
    }

    if (subsystemsReady && wStore.worldChunksReady && countSettledFrame) {
      settledFramesRef.current += 1;
    } else if (!subsystemsReady) {
      settledFramesRef.current = 0;
    }

    const pPersistence = wStore.worldPersistenceReady ? 0.1 : 0.02;
    const pTextures = wStore.worldTexturesReady ? 0.1 : 0.02;
    const pChunks = 0.75 * chunkStatus.progress;
    const pSettle =
      subsystemsReady && wStore.worldChunksReady
        ? (Math.min(settledFramesRef.current, REQUIRED_SETTLED_RENDER_FRAMES) /
            REQUIRED_SETTLED_RENDER_FRAMES) *
          0.05
        : 0;
    const rawProgress = Math.min(0.99, pPersistence + pTextures + pChunks + pSettle);

    if (Math.abs(rawProgress - lastReportedProgressRef.current) >= 0.01) {
      lastReportedProgressRef.current = rawProgress;
      wStore.setLoadingProgress(rawProgress);
    }

    let nextStatus = 'Preparando renderização...';
    if (!wStore.worldTexturesReady) {
      nextStatus = 'Carregando texturas e atlas...';
    } else if (!wStore.worldPersistenceReady) {
      nextStatus = 'Carregando dados salvos do mundo...';
    } else if (!chunkStatus.playableChunksReady) {
      nextStatus = `Carregando terreno e chunks (${chunkStatus.playableReady}/${Math.max(
        1,
        chunkStatus.playableTotal
      )})...`;
    } else if (!wStore.worldEntitiesReady) {
      nextStatus = 'Inicializando criaturas e entidades...';
    } else {
      nextStatus = 'Finalizando renderização 3D...';
    }

    if (nextStatus !== lastReportedStatusRef.current) {
      lastReportedStatusRef.current = nextStatus;
      wStore.setLoadingStatusText(nextStatus);
    }

    if (settledFramesRef.current >= REQUIRED_SETTLED_RENDER_FRAMES) {
      lastReportedProgressRef.current = 1;
      wStore.setWorldLoaded(true);
    }
  };

  useEffect(() => {
    if (worldChunksReady) return;
    const timer = window.setInterval(() => {
      if (managerRef.current) {
        managerRef.current.drainInitialLoadQueue();
        syncInitialLoadingGate(false);
      }
    }, 25);
    return () => window.clearInterval(timer);
  }, [worldChunksReady]);

  // Start frame profiler strictly before all default priority-0 simulation hooks
  useFrame(() => {
    PerformanceProfiler.beginFrame(gl);
  }, -100);

  // Track real WebGL Draw calls, tick ChunkManager, Shader Pipeline, and complete loading gate
  useFrame((state, delta) => {
    const shT0 = performance.now();
    VoxelShaderPipeline.getInstance().updateTime(delta, state.clock.getElapsedTime());
    const shElapsed = performance.now() - shT0;
    PerformanceProfiler.accumulateStage('lightingMs', shElapsed);

    const calls = gl.info.render.calls;
    (window as any).glDrawCalls = calls;
    if (managerRef.current) {
      managerRef.current.metrics.drawCalls = calls;
      const chunkT0 = performance.now();
      managerRef.current.tick(delta, state.camera, gl);
      PerformanceProfiler.recordStage('chunkTickMs', performance.now() - chunkT0);
      syncInitialLoadingGate(true);
    }

    const totalEntities =
      CattleHerdManager.getInstance().entities.size +
      PoultryFlockManager.getInstance().entities.size +
      HorseManager.getInstance().entities.size +
      BirdFlockManager.getInstance().entities.size +
      NPCManager.getInstance().getNPCCount();
    PerformanceProfiler.updateEntityMetrics(
      totalEntities,
      PerformanceProfiler.activeLogicEntities,
      0
    );

    AdaptivePerformanceManager.tick(performance.now());
  });

  // Initialize ChunkManager once
  useEffect(() => {
    if (!groupRef.current) return;
    settledFramesRef.current = 0;
    lastReportedProgressRef.current = -1;
    lastReportedStatusRef.current = '';

    const manager = new ChunkManager(groupRef.current);
    managerRef.current = manager;
    
    // Attach to window for diagnostics overlay
    (window as any).chunkManager = manager;
    (window as any).performanceProfiler = PerformanceProfiler;
    (window as any).adaptivePerformanceManager = AdaptivePerformanceManager;

    return () => {
      manager.dispose();
      managerRef.current = null;
      delete (window as any).chunkManager;
    };
  }, []);

  // Handle Updates
  useEffect(() => {
    if (!managerRef.current) return;
    
    const effectiveVegetation = vegetationEnabled && grassDensity > 0;
    managerRef.current.update(
      playerChunk.cx, 
      playerChunk.cz, 
      renderDistance, 
      greedyMeshingEnabled, 
      lodDistanceFactor,
      distanceFogEnabled,
      distanceFogIntensity,
      effectiveVegetation,
      horizonDistance,
      distantVegetationDensity
    );
  }, [
    playerChunk.cx,
    playerChunk.cz,
    renderDistance,
    greedyMeshingEnabled,
    lodDistanceFactor,
    distanceFogEnabled,
    distanceFogIntensity,
    vegetationEnabled,
    grassDensity,
    horizonDistance,
    distantVegetationDensity,
  ]);

  return <group ref={groupRef} />;
}
