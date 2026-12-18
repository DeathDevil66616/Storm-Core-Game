import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { VoxelWorld } from '../VoxelWorld';
import { PlayerController } from '../PlayerController';
import { DayNightCycle } from '../DayNightCycle';
import { PlacedTorchLights } from '../PlacedTorchLights';
import { PlacedCampStructures } from '../world/PlacedCampStructures';
import { BlockBreakParticles } from '../BlockBreakParticles';
import { LavaVolcanicEffects } from '../LavaVolcanicEffects';
import { EnvironmentInstancedRenderer } from '../../environment/rendering/EnvironmentInstancedRenderer';
import { NPCRenderer } from '../NPCRenderer';
import { useWorldStore } from '../../store/worldStore';
import { usePlayerStore } from '../../store/playerStore';
import { useSettingsStore } from '../../store/settingsStore';
import { GraphicsSettingsManager } from '../../settings/GraphicsSettingsManager';
import { DEVICE_PERF_PROFILE } from '../../utils/deviceProfile';
import { StealthWorldEffects } from '../StealthWorldEffects';
import { ArrowsRenderer } from '../ArrowsRenderer';
import { ArrowManager } from '../../world/ArrowPhysics';
import { ErrorBoundary } from '../ErrorBoundary';
import { useNavigationStore } from '../../store/navigationStore';

export function GameWorldScene() {
  const currentWorldId = useWorldStore((s) => s.currentWorld?.id);
  const worldChunksReady = useWorldStore((s) => s.worldChunksReady);
  const shadowsEnabled = useSettingsStore((s) => s.shadowsEnabled);
  const renderDistance = useSettingsStore((s) => s.renderDistance);
  const [gfxConfig, setGfxConfig] = useState(() => GraphicsSettingsManager.getInstance().getConfig());
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    return GraphicsSettingsManager.getInstance().subscribe((next) => {
      setGfxConfig({ ...next });
    });
  }, []);

  useEffect(() => {
    ArrowManager.getInstance().clearAll();
    return () => {
      ArrowManager.getInstance().clearAll();
    };
  }, [currentWorldId]);

  const maxDpr = DEVICE_PERF_PROFILE.maxDpr;
  const nativeDpr =
    typeof window !== 'undefined' ? Math.max(1, Math.min(maxDpr, window.devicePixelRatio || 1)) : 1.15;
  const renderScale = Math.max(0.75, Math.min(1.25, gfxConfig.internalRenderResolution || 1.0));
  const targetDpr = DEVICE_PERF_PROFILE.isMobile
    ? Math.max(0.95, Math.min(maxDpr, Math.round(nativeDpr * renderScale * 100) / 100))
    : Math.max(1, Math.min(maxDpr, Math.round(nativeDpr * renderScale * 100) / 100));
  const antialiasEnabled =
    DEVICE_PERF_PROFILE.allowHardwareMsaa &&
    gfxConfig.antiAliasing !== 'off' &&
    targetDpr <= 1.5;

  const initialCameraPos = useMemo<[number, number, number]>(() => {
    const currentWorld = useWorldStore.getState().currentWorld;
    const storePlayerPos = usePlayerStore.getState().playerPosition;
    const spawnPos =
      currentWorld?.playerPos &&
      Number.isFinite(currentWorld.playerPos.x) &&
      Number.isFinite(currentWorld.playerPos.y) &&
      Number.isFinite(currentWorld.playerPos.z)
        ? currentWorld.playerPos
        : storePlayerPos &&
          Number.isFinite(storePlayerPos.x) &&
          Number.isFinite(storePlayerPos.y) &&
          Number.isFinite(storePlayerPos.z)
        ? storePlayerPos
        : { x: 0, y: 72, z: 0 };
    return [spawnPos.x, spawnPos.y + 1.62, spawnPos.z];
  }, [currentWorldId]);

  const horizonDistance = useSettingsStore((s) => s.horizonDistance);
  const cameraConfig = useMemo(
    () => ({
      fov: 75,
      near: 0.08,
      far: Math.max(4800, Math.max(renderDistance + 4, horizonDistance) * 36 * 2.8),
      position: initialCameraPos,
    }),
    [renderDistance, horizonDistance, initialCameraPos]
  );

  if (contextLost) {
    return (
      <div className="absolute inset-0 bg-[#090705] text-stone-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-amber-500/30 bg-stone-950/95 p-6 text-center space-y-4">
          <h2 className="text-lg font-bold text-amber-200">Contexto gráfico interrompido</h2>
          <p className="text-sm text-stone-400">
            O renderizador 3D perdeu o contexto WebGL. Você pode tentar restaurar ou voltar ao menu.
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setContextLost(false)}
              className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold cursor-pointer"
            >
              Tentar Novamente
            </button>
            <button
              type="button"
              onClick={() => useNavigationStore.getState().setGameState('menu')}
              className="px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-sm font-semibold border border-stone-700 cursor-pointer"
            >
              Menu Principal
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary
      title="Erro ao renderizar o mundo"
      onReset={() => {
        useNavigationStore.getState().setGameState('menu');
      }}
    >
      <Canvas
        className="absolute inset-0 w-full h-full block z-0"
        frameloop={worldChunksReady ? 'always' : 'demand'}
        shadows={shadowsEnabled && worldChunksReady ? (DEVICE_PERF_PROFILE.isMobile ? 'percentage' : 'soft') : false}
        dpr={targetDpr}
        gl={{
          powerPreference: 'high-performance',
          antialias: antialiasEnabled,
          stencil: false,
          depth: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.02,
        }}
        camera={cameraConfig}
        onCreated={({ gl }) => {
          const canvasEl = gl.domElement;
          canvasEl.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setContextLost(true);
          });
          canvasEl.addEventListener('webglcontextrestored', () => {
            setContextLost(false);
          });
        }}
      >
        <PlayerController key={`player-controller-${currentWorldId || 'default'}`} />
        <DayNightCycle />
        <VoxelWorld key={`voxel-world-${currentWorldId || 'default'}`} />
        {worldChunksReady && (
          <>
            <EnvironmentInstancedRenderer key={`env-assets-${currentWorldId || 'default'}`} />
            <PlacedTorchLights />
            <PlacedCampStructures />
            <NPCRenderer key={`npcs-${currentWorldId || 'default'}`} />
            <BlockBreakParticles />
            <LavaVolcanicEffects />
            <StealthWorldEffects />
            <ArrowsRenderer />
          </>
        )}
      </Canvas>
    </ErrorBoundary>
  );
}
