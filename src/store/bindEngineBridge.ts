import { EngineRuntimeBridge } from '../engine/EngineRuntimeBridge';
import { findSafeWorldSpawnPoint } from '../world/terrainGeography';
import { ensureWorldSettings } from '../world/WorldSettings';
import { lockWorldGenerationSettings } from '../world/WorldPersistenceManager';
import { safeSaveWorlds } from './worldPersistence';
import { useWorldStore } from './worldStore';
import { useSettingsStore, registerSettingsCrossDomainHooks } from './settingsStore';
import { usePlayerStore, registerPlayerCrossDomainHooks } from './playerStore';
import { useInventoryStore, registerInventoryCrossDomainHooks } from './inventoryStore';
import { useInputStore, registerInputCrossDomainHooks } from './inputStore';
import { TexturePackManager } from '../world/texturePacks/TexturePackManager';
import type { World } from './types';

let initialized = false;

export function bindEngineAndCrossDomainStores(): void {
  if (initialized) return;
  initialized = true;

  // 1. Bind World & Rendering Engine Bridge (keeps src/world/* 100% decoupled from stores)
  EngineRuntimeBridge.registerProviders({
    getCurrentWorld: () => useWorldStore.getState().currentWorld,
    getPlayerPosition: () => usePlayerStore.getState().playerPosition,
    getTimeOfDay: () => useWorldStore.getState().timeOfDay,
    isWorldLoaded: () => useWorldStore.getState().worldLoaded,
    getRenderSettings: () => {
      const s = useSettingsStore.getState();
      return {
        renderDistance: s.renderDistance,
        horizonDistance: s.horizonDistance,
        greedyMeshingEnabled: s.greedyMeshingEnabled,
        lodDistanceFactor: s.lodDistanceFactor,
        distanceFogEnabled: s.distanceFogEnabled,
        distanceFogIntensity: s.distanceFogIntensity,
        textureResolution: s.textureResolution,
        foliageMovementEnabled: s.foliageMovementEnabled,
        waterMovementEnabled: s.waterMovementEnabled,
        antiAliasingEnabled: s.antiAliasingEnabled,
        antiAliasingLevel: s.antiAliasingLevel,
        vegetationEnabled: s.vegetationEnabled,
        grassDensity: s.grassDensity,
        distantVegetationDensity: s.distantVegetationDensity,
        maxEntities: s.maxEntities,
      };
    },
    subscribeRenderSettings: (listener) => useSettingsStore.subscribe(listener),
  });

  // 2. Settings -> World & Player hooks
  registerSettingsCrossDomainHooks({
    persistWorldSettings: (patch) => {
      const wState = useWorldStore.getState();
      if (!wState.currentWorld) return;
      const merged = lockWorldGenerationSettings(
        ensureWorldSettings({ ...wState.currentWorld.settings, ...patch }),
        wState.currentWorld.immutableBlueprint
      );
      const updatedWorld: World = {
        ...wState.currentWorld,
        settings: merged,
        lastSavedAt: Date.now(),
      };
      const updatedWorlds = wState.worlds.map((w) => (w.id === updatedWorld.id ? updatedWorld : w));
      safeSaveWorlds(updatedWorlds);
      useWorldStore.setState({ currentWorld: updatedWorld, worlds: updatedWorlds });
    },
    onGameModeChanged: (mode) => {
      if (mode === 'survival' && usePlayerStore.getState().isFlying) {
        usePlayerStore.setState({ isFlying: false });
      }
    },
    onWailaToggled: (enabled) => {
      if (!enabled) {
        usePlayerStore.setState({ lookedAtBlock: null });
      }
    },
    onTextureResolutionChanged: (res) => {
      const cur = TexturePackManager.getGraphicSettings().preferredResolution;
      if (cur !== res) {
        TexturePackManager.updateGraphicSettings({ preferredResolution: res });
      }
    },
    onMaxEntitiesChanged: (maxEntities) => {
      if (maxEntities <= 0 && usePlayerStore.getState().mountedHorseId) {
        usePlayerStore.getState().setMountedHorseId(null);
      }
    },
  });

  TexturePackManager.subscribe((_packs, texSettings) => {
    const res = texSettings.preferredResolution;
    if (res === 16 || res === 32 || res === 64) {
      if (useSettingsStore.getState().textureResolution !== res) {
        useSettingsStore.setState({ textureResolution: res });
      }
    }
  });

  // 3. Player -> World persistence hook
  registerPlayerCrossDomainHooks({
    persistPlayerPos: (cleanPos) => {
      const wState = useWorldStore.getState();
      if (!wState.currentWorld) return;
      const updatedWorld: World = { ...wState.currentWorld, playerPos: cleanPos };
      const updatedWorlds = wState.worlds.map((w) => (w.id === updatedWorld.id ? updatedWorld : w));
      safeSaveWorlds(updatedWorlds);
      useWorldStore.setState({ currentWorld: updatedWorld, worlds: updatedWorlds });
    },
    resolveRespawnPos: () => {
      const cw = useWorldStore.getState().currentWorld;
      return cw?.immutableBlueprint?.initialSpawnPos || cw?.playerPos || findSafeWorldSpawnPoint();
    },
  });

  // 4. Inventory -> Player throw origin hook
  registerInventoryCrossDomainHooks({
    getPlayerThrowOrigin: () => {
      const p = usePlayerStore.getState();
      return {
        x: p.playerPosition.x,
        y: p.playerPosition.y,
        z: p.playerPosition.z,
        yaw: p.playerYaw,
      };
    },
  });

  // 5. Input -> Player flight/animal/horse hooks
  registerInputCrossDomainHooks({
    isFlying: () => usePlayerStore.getState().isFlying,
    onJumpTriggered: (now) => {
      const gameMode = useSettingsStore.getState().gameMode;
      const player = usePlayerStore.getState();
      if (gameMode === 'survival') {
        usePlayerStore.setState({ lastJumpTime: now, isFlying: false });
        return;
      }
      const isDoubleTap = player.lastJumpTime > 0 && now - player.lastJumpTime < 380;
      if (isDoubleTap) {
        const nextFlying = !player.isFlying;
        if (nextFlying) {
          useInputStore.getState().setCrouchToggled(false);
          useInputStore.getState().setProneToggled(false);
        }
        usePlayerStore.setState({ lastJumpTime: 0, isFlying: nextFlying });
      } else {
        usePlayerStore.setState({ lastJumpTime: now });
      }
    },
    onAnimalHitTarget: (explicitId) => {
      const player = usePlayerStore.getState();
      const target = explicitId || player.lookedAtAnimal?.id;
      if (target) {
        player.recordAnimalHit();
      }
    },
    onDismountHorse: () => {
      usePlayerStore.getState().setMountedHorseId(null);
    },
  });
}
