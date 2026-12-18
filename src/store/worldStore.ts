import { create } from 'zustand';
import { parseSeed, setWorldSeed } from '../world/seed';
import { getBlockId } from '../world/BlockRegistry';
import {
  WorldSettings,
  ensureWorldSettings,
  setWorldGenerationConfig,
  buildWorldGenerationConfig,
} from '../world/WorldSettings';
import { findSafeWorldSpawnPoint } from '../world/terrainGeography';
import { TexturePackManager } from '../world/texturePacks/TexturePackManager';
import {
  ImmutableWorldBlueprint,
  WorldPersistenceManager,
  createImmutableWorldBlueprint,
  extractLockedWorldGenerationConfig,
  lockWorldGenerationSettings,
} from '../world/WorldPersistenceManager';
import { GlobalClimateManager } from '../world/climate/GlobalClimateManager';
import { EntityPopulationManager } from '../world/EntityPopulationManager';
import { NPCManager } from '../world/NPCManager';
import { ShaderManager } from '../world/shaders/ShaderManager';
import { GraphicsSettingsManager } from '../settings/GraphicsSettingsManager';
import { AdaptivePerformanceManager } from '../utils/AdaptivePerformanceManager';
import { ModifiedBlocksIndex } from '../world/ModifiedBlocksIndex';
import { WeatherSystem } from '../world/WeatherSystem';
import { normalizeWorldRecord, safeLoadWorlds, safeSaveWorlds } from './worldPersistence';
import { useNavigationStore } from './navigationStore';
import {
  extractGlobalSettingsSnapshot,
  persistGlobalSettingsState,
  useSettingsStore,
} from './settingsStore';
import { useInventoryStore } from './inventoryStore';
import { usePlayerStore } from './playerStore';
import { useInputStore } from './inputStore';
import type { World, WorldState } from './types';

const LOADING_FADE_IN_MS = 340;
let worldLoadEpoch = 0;
let pendingLoadMountTimer: number | null = null;

function cancelPendingWorldMount(): void {
  if (pendingLoadMountTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(pendingLoadMountTimer);
    pendingLoadMountTimer = null;
  }
}

function applyWorldSettingsToSettingsStore(merged: WorldSettings): void {
  const settingsState = useSettingsStore.getState();
  const nextGameMode = merged.gameMode || settingsState.gameMode;
  const nextMaxEntities =
    typeof merged.maxEntities === 'number' ? merged.maxEntities : settingsState.maxEntities;

  useSettingsStore.setState({
    gameMode: nextGameMode,
    blockDropsEnabled: merged.blockDropsEnabled ?? settingsState.blockDropsEnabled,
    renderDistance: merged.renderDistance,
    horizonDistance: merged.horizonDistance ?? settingsState.horizonDistance,
    distantVegetationDensity:
      merged.distantVegetationDensity ?? settingsState.distantVegetationDensity,
    greedyMeshingEnabled: merged.greedyMeshingEnabled,
    lodDistanceFactor: merged.lodDistanceFactor,
    foliageMovementEnabled:
      merged.foliageMovementEnabled ?? settingsState.foliageMovementEnabled,
    waterMovementEnabled: merged.waterMovementEnabled ?? settingsState.waterMovementEnabled,
    antiAliasingEnabled: merged.antiAliasingEnabled ?? settingsState.antiAliasingEnabled,
    antiAliasingLevel: merged.antiAliasingLevel ?? settingsState.antiAliasingLevel,
    vegetationEnabled: merged.vegetationEnabled ?? settingsState.vegetationEnabled,
    grassDensity: merged.grassDensity ?? settingsState.grassDensity,
    executionProfile: merged.executionProfile ?? settingsState.executionProfile,
    adaptiveQualityEnabled:
      merged.adaptiveQualityEnabled ?? settingsState.adaptiveQualityEnabled,
    maxEntities: nextMaxEntities,
    distanceFogEnabled: merged.distanceFogEnabled,
    distanceFogIntensity: merged.distanceFogIntensity,
    realisticFog3DEnabled: merged.realisticFog3DEnabled,
    realisticFog3DDensity: merged.realisticFog3DDensity,
    realisticFog3DHeightBase: merged.realisticFog3DHeightBase,
    realisticFog3DFalloff: merged.realisticFog3DFalloff,
    realisticFog3DSunScattering: merged.realisticFog3DSunScattering,
    realisticFog3DGroundMist: merged.realisticFog3DGroundMist,
    volumetricCloudsEnabled: merged.volumetricCloudsEnabled,
    volumetricCloudsQuality: merged.volumetricCloudsQuality,
    volumetricCloudsDensity: merged.volumetricCloudsDensity,
    volumetricCloudsAltitude: merged.volumetricCloudsAltitude,
    volumetricCloudsThickness:
      merged.volumetricCloudsThickness ?? settingsState.volumetricCloudsThickness,
    volumetricCloudsCoverage:
      merged.volumetricCloudsCoverage ?? settingsState.volumetricCloudsCoverage,
    volumetricCloudsSpeed: merged.volumetricCloudsSpeed,
    volumetricCloudsPreset: merged.volumetricCloudsPreset ?? 'few_clouds',
    volumetricCloudsAutoTransition: merged.volumetricCloudsAutoTransition ?? true,
    showDebugOverlay: merged.showDebugOverlay ?? settingsState.showDebugOverlay,
    showCoordinatesHud: merged.showCoordinatesHud,
    showCompassHud: merged.showCompassHud,
    showThermometerHud: merged.showThermometerHud,
    showWailaHud: merged.showWailaHud ?? settingsState.showWailaHud,
    showCrosshair: merged.showCrosshair,
    showHotbar: merged.showHotbar,
    showTouchControls: merged.showTouchControls ?? settingsState.showTouchControls,
    showTopControls: merged.showTopControls,
    shadowsEnabled: merged.shadowsEnabled ?? settingsState.shadowsEnabled,
    shadowQuality: merged.shadowQuality ?? settingsState.shadowQuality,
    shadowIntensity: merged.shadowIntensity ?? settingsState.shadowIntensity,
    textureResolution: merged.textureResolution ?? 16,
  });

  persistGlobalSettingsState(useSettingsStore.getState());
  AdaptivePerformanceManager.setExecutionProfile(
    merged.executionProfile ?? settingsState.executionProfile
  );
  AdaptivePerformanceManager.setAdaptiveQualityEnabled(
    merged.adaptiveQualityEnabled ?? settingsState.adaptiveQualityEnabled
  );
  EntityPopulationManager.getInstance().setMaxEntities(nextMaxEntities);
  const weather = WeatherSystem.getInstance();
  weather.setAutoCycleEnabled(merged.volumetricCloudsAutoTransition ?? true);
  weather.transitionToPreset(merged.volumetricCloudsPreset ?? 'few_clouds', false);

  GraphicsSettingsManager.getInstance().syncExternal({
    ...(merged.graphicsPreset ? { preset: merged.graphicsPreset } : {}),
    volumetricClouds: merged.volumetricCloudsEnabled,
    cloudDensity: merged.volumetricCloudsDensity,
    cloudSpeed: merged.volumetricCloudsSpeed,
    fogDensity: merged.realisticFog3DDensity,
    fogHeight: merged.realisticFog3DHeightBase,
    grassDensity: merged.grassDensity,
    renderDistance: merged.renderDistance,
    horizonDistance: merged.horizonDistance ?? settingsState.horizonDistance,
    distantVegetationDensity:
      merged.distantVegetationDensity ?? settingsState.distantVegetationDensity,
    lodDistance: merged.lodDistanceFactor,
    antiAliasing: !merged.antiAliasingEnabled
      ? 'off'
      : merged.antiAliasingLevel >= 4
      ? 'taa'
      : 'fxaa',
  });

  const shaderMgr = ShaderManager.getInstance();
  if (merged.shaderPackId && shaderMgr.getSettings().id !== merged.shaderPackId) {
    shaderMgr.applyPreset(merged.shaderPackId, true);
  }
  const targetShadowsEnabled = merged.shadowsEnabled ?? settingsState.shadowsEnabled;
  const targetShadowQuality = merged.shadowQuality ?? settingsState.shadowQuality;
  const targetShadowIntensity = merged.shadowIntensity ?? settingsState.shadowIntensity;
  const targetWavingFoliage =
    merged.foliageMovementEnabled ?? settingsState.foliageMovementEnabled;
  const targetWaterWaves = merged.waterMovementEnabled ?? settingsState.waterMovementEnabled;

  shaderMgr.updateSettings({
    ...(merged.shaderSettings || {}),
    shadowsEnabled: targetShadowsEnabled,
    shadowQuality: targetShadowQuality,
    shadowIntensity: targetShadowIntensity,
    wavingFoliage: targetWavingFoliage,
    waterWaves: targetWaterWaves,
  });

  if (nextGameMode === 'survival' && usePlayerStore.getState().isFlying) {
    usePlayerStore.setState({ isFlying: false });
  }
  if (nextMaxEntities <= 0 && usePlayerStore.getState().mountedHorseId) {
    usePlayerStore.getState().setMountedHorseId(null);
  }
}

function buildConsolidatedWorldSettings(currentWorld: World): WorldSettings {
  const s = useSettingsStore.getState();
  const wState = useWorldStore.getState();
  const activePack = TexturePackManager.getActivePack();
  const textureSettings = TexturePackManager.getSettings();
  const shaderSettings = ShaderManager.getInstance().getSettings();
  const gfxConfig = GraphicsSettingsManager.getInstance().getConfig();

  return {
    ...ensureWorldSettings(currentWorld.settings),
    texturePackId: activePack ? activePack.id : (currentWorld.settings?.texturePackId ?? null),
    textureResolution: s.textureResolution,
    textureFiltering: textureSettings?.filtering || currentWorld.settings?.textureFiltering || 'nearest',
    textureMipmap: textureSettings?.mipmap ?? currentWorld.settings?.textureMipmap ?? false,
    textureAntiBleeding: textureSettings?.antiBleeding ?? currentWorld.settings?.textureAntiBleeding ?? true,
    graphicsPreset: gfxConfig.preset,
    shaderPackId: shaderSettings.id,
    shaderSettings: { ...shaderSettings },
    renderDistance: s.renderDistance,
    horizonDistance: s.horizonDistance,
    distantVegetationDensity: s.distantVegetationDensity,
    greedyMeshingEnabled: s.greedyMeshingEnabled,
    lodDistanceFactor: s.lodDistanceFactor,
    foliageMovementEnabled: s.foliageMovementEnabled,
    waterMovementEnabled: s.waterMovementEnabled,
    antiAliasingEnabled: s.antiAliasingEnabled,
    antiAliasingLevel: s.antiAliasingLevel,
    vegetationEnabled: s.vegetationEnabled,
    grassDensity: s.grassDensity,
    executionProfile: s.executionProfile,
    adaptiveQualityEnabled: s.adaptiveQualityEnabled,
    maxEntities: s.maxEntities,
    distanceFogEnabled: s.distanceFogEnabled,
    distanceFogIntensity: s.distanceFogIntensity,
    realisticFog3DEnabled: s.realisticFog3DEnabled,
    realisticFog3DDensity: s.realisticFog3DDensity,
    realisticFog3DHeightBase: s.realisticFog3DHeightBase,
    realisticFog3DFalloff: s.realisticFog3DFalloff,
    realisticFog3DSunScattering: s.realisticFog3DSunScattering,
    realisticFog3DGroundMist: s.realisticFog3DGroundMist,
    volumetricCloudsEnabled: s.volumetricCloudsEnabled,
    volumetricCloudsQuality: s.volumetricCloudsQuality,
    volumetricCloudsDensity: s.volumetricCloudsDensity,
    volumetricCloudsAltitude: s.volumetricCloudsAltitude,
    volumetricCloudsThickness: s.volumetricCloudsThickness,
    volumetricCloudsCoverage: s.volumetricCloudsCoverage,
    volumetricCloudsSpeed: s.volumetricCloudsSpeed,
    volumetricCloudsPreset: s.volumetricCloudsPreset,
    volumetricCloudsAutoTransition: s.volumetricCloudsAutoTransition,
    timeOfDay: wState.timeOfDay,
    dayCycleSpeed: wState.dayCycleSpeed,
    showDebugOverlay: s.showDebugOverlay,
    showCoordinatesHud: s.showCoordinatesHud,
    showCompassHud: s.showCompassHud,
    showThermometerHud: s.showThermometerHud,
    showWailaHud: s.showWailaHud,
    showCrosshair: s.showCrosshair,
    showHotbar: s.showHotbar,
    showTouchControls: s.showTouchControls,
    showTopControls: s.showTopControls,
    gameMode: s.gameMode,
    blockDropsEnabled: s.blockDropsEnabled,
    shadowsEnabled: s.shadowsEnabled,
    shadowQuality: s.shadowQuality,
    shadowIntensity: s.shadowIntensity,
  };
}

export const useWorldStore = create<WorldState>((set, get) => ({
  worlds: safeLoadWorlds(),
  currentWorld: null,
  autoSaveStatus: 'idle',
  lastAutoSaveTime: 0,
  timeOfDay: 0.35,
  dayCycleSpeed: 1.0,
  worldLoaded: false,
  loadingPhase: 'idle',
  loadingStatusText: 'Preparando mundo...',
  worldPersistenceReady: false,
  worldTexturesReady: false,
  worldEntitiesReady: false,
  worldChunksReady: false,
  loadingProgress: 0,
  modifiedBlocksVersion: 0,
  modifiedEmittersVersion: 0,
  modifiedVolcanicVersion: 0,
  openWardrobeCoords: {},

  setTimeOfDay: (time) => set({ timeOfDay: Math.max(0, Math.min(1, time)) }),
  setDayCycleSpeed: (speed) => set({ dayCycleSpeed: Math.max(0, Math.min(5, speed)) }),
  setWorldChunksReady: (ready) => set({ worldChunksReady: ready }),
  setWorldLoaded: (loaded) =>
    set((state) => {
      if (loaded) {
        return {
          worldLoaded: true,
          worldChunksReady: true,
          loadingProgress: 1,
          loadingStatusText: 'Mundo pronto!',
          loadingPhase: state.loadingPhase === 'idle' ? 'idle' : 'fading_out',
        };
      }
      return { worldLoaded: false, worldChunksReady: false };
    }),
  setLoadingPhase: (phase) => set({ loadingPhase: phase }),
  setLoadingStatusText: (text) => set({ loadingStatusText: text }),
  completeLoadingFadeOut: () =>
    set((state) =>
      state.loadingPhase === 'fading_out'
        ? { loadingPhase: 'idle' }
        : state
    ),
  setLoadingProgress: (progress) => set({ loadingProgress: progress }),

  createWorld: (name, seedInput, initialSettings) =>
    set((state) => {
      const seed = parseSeed(seedInput);
      const globalPrefs = extractGlobalSettingsSnapshot(useSettingsStore.getState());
      const activeShader = ShaderManager.getInstance().getSettings();
      const activeGfx = GraphicsSettingsManager.getInstance().getConfig();
      const settings = ensureWorldSettings({
        ...globalPrefs,
        graphicsPreset: activeGfx.preset,
        shaderPackId: activeShader.id,
        shaderSettings: { ...activeShader },
        ...initialSettings,
      });
      setWorldGenerationConfig(
        buildWorldGenerationConfig(settings.worldPreset, settings.geographicParams, settings.superflatConfig)
      );
      setWorldSeed(seed);
      const initialSpawnPos = findSafeWorldSpawnPoint();
      const immutableBlueprint = createImmutableWorldBlueprint(seed, settings, initialSpawnPos);
      const lockedSettings = lockWorldGenerationSettings(settings, immutableBlueprint);
      const newWorld: World = {
        id: crypto.randomUUID(),
        name,
        seed,
        createdAt: Date.now(),
        playerPos: initialSpawnPos,
        modifiedBlocks: {},
        floraClusters: {},
        hotbarSlots: new Array(9).fill(0),
        hotbarCounts: new Array(9).fill(0),
        inventorySlots: new Array(27).fill(0),
        inventoryCounts: new Array(27).fill(0),
        equippedTools: {
          sword: 0,
          pickaxe: 0,
          shovel: 0,
          axe: 0,
          bow: 0,
        },
        equippedHolsters: {
          sword: 0,
          pickaxe: 0,
          shovel: 0,
          axe: 0,
        },
        equippedArmor: {
          helmet: 0,
          chestplate: 0,
          leggings: 0,
          boots: 0,
          shield: 0,
          quiver: 0,
          quiverArrows: 0,
        },
        activeToolSlot: 'hotbar',
        playerHealth: 20,
        playerHunger: 20,
        playerSaturation: 5,
        playerThirst: 20,
        playerFatigue: 0,
        playerSleep: 100,
        selectedSlotIndex: 0,
        settings: lockedSettings,
        immutableBlueprint,
      };
      const updated = [...state.worlds, newWorld];
      safeSaveWorlds(updated);
      return { worlds: updated };
    }),

  deleteWorld: (id) =>
    set((state) => {
      const updated = state.worlds.filter((w) => w.id !== id);
      safeSaveWorlds(updated);
      WorldPersistenceManager.deleteWorldFromIndexedDB(id).catch(() => {});
      return {
        worlds: updated,
        currentWorld: state.currentWorld?.id === id ? null : state.currentWorld,
      };
    }),

  updateWorldSettings: (worldId, newSettings) => {
    const state = get();
    const updatedWorlds = state.worlds.map((w) => {
      if (w.id === worldId) {
        const merged = lockWorldGenerationSettings(
          ensureWorldSettings({ ...w.settings, ...newSettings }),
          w.immutableBlueprint
        );
        return {
          ...w,
          settings: merged,
          lastSavedAt: Date.now(),
        };
      }
      return w;
    });
    safeSaveWorlds(updatedWorlds);

    const isCurrent = state.currentWorld?.id === worldId;
    if (isCurrent && state.currentWorld) {
      const merged = lockWorldGenerationSettings(
        ensureWorldSettings({ ...state.currentWorld.settings, ...newSettings }),
        state.currentWorld.immutableBlueprint
      );
      setWorldGenerationConfig(extractLockedWorldGenerationConfig(state.currentWorld));

      if (
        newSettings.texturePackId !== undefined ||
        newSettings.textureResolution !== undefined ||
        newSettings.textureFiltering !== undefined ||
        newSettings.textureMipmap !== undefined ||
        newSettings.textureAntiBleeding !== undefined
      ) {
        TexturePackManager.applyWorldTextureConfig(merged.texturePackId, {
          filtering: merged.textureFiltering,
          mipmap: merged.textureMipmap,
          antiBleeding: merged.textureAntiBleeding,
          preferredResolution: merged.textureResolution ?? 16,
        });
      }

      applyWorldSettingsToSettingsStore(merged);
      set({
        worlds: updatedWorlds,
        currentWorld: { ...state.currentWorld, settings: merged, lastSavedAt: Date.now() },
        timeOfDay: merged.timeOfDay,
        dayCycleSpeed: merged.dayCycleSpeed,
      });
      return;
    }

    set({ worlds: updatedWorlds });
  },

  saveWorldConfiguration: (worldId, newSettings, newName) => {
    const state = get();
    const updatedWorlds = state.worlds.map((w) => {
      if (w.id === worldId) {
        const merged = lockWorldGenerationSettings(
          ensureWorldSettings({ ...w.settings, ...newSettings }),
          w.immutableBlueprint
        );
        return {
          ...w,
          name: newName && newName.trim() ? newName.trim() : w.name,
          settings: merged,
          lastSavedAt: Date.now(),
        };
      }
      return w;
    });
    safeSaveWorlds(updatedWorlds);

    const isCurrent = state.currentWorld?.id === worldId;
    if (isCurrent && state.currentWorld) {
      const merged = lockWorldGenerationSettings(
        ensureWorldSettings({ ...state.currentWorld.settings, ...newSettings }),
        state.currentWorld.immutableBlueprint
      );
      setWorldGenerationConfig(extractLockedWorldGenerationConfig(state.currentWorld));
      if (
        newSettings.texturePackId !== undefined ||
        newSettings.textureResolution !== undefined ||
        newSettings.textureFiltering !== undefined ||
        newSettings.textureMipmap !== undefined ||
        newSettings.textureAntiBleeding !== undefined
      ) {
        TexturePackManager.applyWorldTextureConfig(merged.texturePackId, {
          filtering: merged.textureFiltering,
          mipmap: merged.textureMipmap,
          antiBleeding: merged.textureAntiBleeding,
          preferredResolution: merged.textureResolution ?? 16,
        });
      }

      applyWorldSettingsToSettingsStore(merged);
      set({
        worlds: updatedWorlds,
        currentWorld: {
          ...state.currentWorld,
          name: newName && newName.trim() ? newName.trim() : state.currentWorld.name,
          settings: merged,
          lastSavedAt: Date.now(),
        },
        timeOfDay: merged.timeOfDay,
        dayCycleSpeed: merged.dayCycleSpeed,
      });
      return;
    }

    set({ worlds: updatedWorlds });
  },

  updateCurrentWorldSettings: (newSettings) => {
    const current = get().currentWorld;
    if (current) {
      get().updateWorldSettings(current.id, newSettings);
    }
  },

  saveAndExitWorld: () => {
    const state = get();
    if (!state.currentWorld) {
      try {
        if (document.pointerLockElement) document.exitPointerLock?.();
      } catch {}
      useNavigationStore.setState({
        gameState: 'world_select',
        isSettingsOpen: false,
        isWorldSettingsOpen: false,
      });
      return;
    }

    const player = usePlayerStore.getState();
    const inv = useInventoryStore.getState();
    const pos = player.playerPosition;
    const cleanPos =
      pos &&
      typeof pos.x === 'number' &&
      !isNaN(pos.x) &&
      isFinite(pos.x) &&
      !isNaN(pos.y) &&
      isFinite(pos.y) &&
      !isNaN(pos.z) &&
      isFinite(pos.z)
        ? {
            x: Math.round(pos.x * 100) / 100,
            y: Math.round(pos.y * 100) / 100,
            z: Math.round(pos.z * 100) / 100,
          }
        : state.currentWorld.playerPos;

    const consolidatedSettings = buildConsolidatedWorldSettings(state.currentWorld);

    const savedWorld: World = {
      ...state.currentWorld,
      playerPos: cleanPos,
      playerYaw: player.playerYaw,
      hotbarSlots: [...inv.hotbarSlots],
      hotbarCounts: [...inv.hotbarCounts],
      inventorySlots: [...inv.inventorySlots],
      inventoryCounts: [...inv.inventoryCounts],
      playerHealth: player.playerHealth,
      playerHunger: player.playerHunger,
      playerSaturation: player.playerSaturation,
      playerThirst: player.playerThirst,
      playerFatigue: player.playerFatigue,
      playerSleep: player.playerSleep,
      selectedSlotIndex: inv.selectedSlotIndex,
      equippedTools: { ...inv.equippedTools },
      equippedHolsters: { ...inv.equippedHolsters },
      equippedArmor: { ...inv.equippedArmor },
      activeToolSlot: inv.activeToolSlot,
      lastSavedAt: Date.now(),
      settings: lockWorldGenerationSettings(consolidatedSettings, state.currentWorld.immutableBlueprint),
    };

    WorldPersistenceManager.flushPendingChunks().catch(() => {});
    GlobalClimateManager.getInstance().saveActiveWorldClimate();

    const updatedWorlds = state.worlds.map((w) => (w.id === savedWorld.id ? savedWorld : w));
    safeSaveWorlds(updatedWorlds);

    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {}

    cancelPendingWorldMount();
    worldLoadEpoch++;
    set({
      currentWorld: null,
      worlds: updatedWorlds,
      autoSaveStatus: 'idle',
      worldLoaded: false,
      loadingPhase: 'idle',
      loadingProgress: 0,
      worldPersistenceReady: false,
      worldTexturesReady: false,
      worldEntitiesReady: false,
      worldChunksReady: false,
    });
    useNavigationStore.setState({
      gameState: 'world_select',
      isSettingsOpen: false,
      isWorldSettingsOpen: false,
      isChatOpen: false,
      isInventoryOpen: false,
      isCharacterStatusOpen: false,
    });
  },

  autoSaveWorld: () => {
    const state = get();
    const nav = useNavigationStore.getState();
    if (nav.gameState !== 'playing' || !state.currentWorld) return false;

    const player = usePlayerStore.getState();
    const inv = useInventoryStore.getState();
    const pos = player.playerPosition;
    const cleanPos =
      pos &&
      typeof pos.x === 'number' &&
      !isNaN(pos.x) &&
      isFinite(pos.x) &&
      !isNaN(pos.y) &&
      isFinite(pos.y) &&
      !isNaN(pos.z) &&
      isFinite(pos.z)
        ? {
            x: Math.round(pos.x * 100) / 100,
            y: Math.round(pos.y * 100) / 100,
            z: Math.round(pos.z * 100) / 100,
          }
        : state.currentWorld.playerPos;

    const consolidatedSettings = buildConsolidatedWorldSettings(state.currentWorld);

    const updatedWorld: World = {
      ...state.currentWorld,
      playerPos: cleanPos,
      playerYaw: player.playerYaw,
      hotbarSlots: [...inv.hotbarSlots],
      hotbarCounts: [...inv.hotbarCounts],
      inventorySlots: [...inv.inventorySlots],
      inventoryCounts: [...inv.inventoryCounts],
      playerHealth: player.playerHealth,
      playerHunger: player.playerHunger,
      playerSaturation: player.playerSaturation,
      playerThirst: player.playerThirst,
      playerFatigue: player.playerFatigue,
      playerSleep: player.playerSleep,
      selectedSlotIndex: inv.selectedSlotIndex,
      equippedTools: { ...inv.equippedTools },
      equippedHolsters: { ...inv.equippedHolsters },
      equippedArmor: { ...inv.equippedArmor },
      activeToolSlot: inv.activeToolSlot,
      lastSavedAt: Date.now(),
      settings: lockWorldGenerationSettings(consolidatedSettings, state.currentWorld.immutableBlueprint),
    };

    WorldPersistenceManager.flushPendingChunks().catch(() => {});
    GlobalClimateManager.getInstance().saveActiveWorldClimate();

    const updatedWorlds = state.worlds.map((w) => (w.id === updatedWorld.id ? updatedWorld : w));
    safeSaveWorlds(updatedWorlds);
    set({
      currentWorld: updatedWorld,
      worlds: updatedWorlds,
      lastAutoSaveTime: Date.now(),
      autoSaveStatus: 'saved',
    });

    setTimeout(() => {
      if (get().autoSaveStatus === 'saved') {
        set({ autoSaveStatus: 'idle' });
      }
    }, 2500);

    return true;
  },

  loadWorld: (rawWorld) => {
    cancelPendingWorldMount();
    const myEpoch = ++worldLoadEpoch;

    const world = normalizeWorldRecord(rawWorld);
    const settings = world.settings;
    setWorldGenerationConfig(extractLockedWorldGenerationConfig(world));
    setWorldSeed(world.seed);
    GlobalClimateManager.getInstance().initializeForWorld(world.id);
    EntityPopulationManager.getInstance().setMaxEntities(settings.maxEntities);
    NPCManager.getInstance().resetForWorld(world.id);

    const spawnPos =
      world.playerPos && typeof world.playerPos.x === 'number' && !isNaN(world.playerPos.x)
        ? world.playerPos
        : world.immutableBlueprint?.initialSpawnPos
        ? world.immutableBlueprint.initialSpawnPos
        : findSafeWorldSpawnPoint();

    const updatedBlueprint: ImmutableWorldBlueprint | undefined = world.immutableBlueprint
      ? {
          ...world.immutableBlueprint,
          initialSpawnPos: world.immutableBlueprint.initialSpawnPos || spawnPos,
        }
      : undefined;

    const loadedWorld: World = {
      ...world,
      playerPos: spawnPos,
      settings,
      immutableBlueprint: updatedBlueprint,
    };

    const currentWorlds = get().worlds.map((w) => (w.id === loadedWorld.id ? loadedWorld : w));
    safeSaveWorlds(currentWorlds);

    // 1. Update World Store & start LoadingScreen fade-in before mounting heavy 3D gameplay scene
    set({
      worlds: currentWorlds,
      currentWorld: loadedWorld,
      worldLoaded: false,
      loadingPhase: 'fading_in',
      loadingStatusText: 'Preparando mundo e texturas...',
      worldPersistenceReady: false,
      worldTexturesReady: false,
      worldEntitiesReady: true,
      worldChunksReady: false,
      loadingProgress: 0,
      timeOfDay: settings.timeOfDay,
      dayCycleSpeed: settings.dayCycleSpeed,
    });

    WorldPersistenceManager.activateWorld(world.id)
      .catch(() => 0)
      .finally(() => {
        if (worldLoadEpoch === myEpoch) {
          set({ worldPersistenceReady: true });
        }
      });

    TexturePackManager.applyWorldTextureConfig(settings.texturePackId, {
      filtering: settings.textureFiltering,
      mipmap: settings.textureMipmap,
      antiBleeding: settings.textureAntiBleeding,
      preferredResolution: settings.textureResolution ?? 16,
    })
      .catch(() => {})
      .finally(() => {
        if (worldLoadEpoch === myEpoch) {
          set({ worldTexturesReady: true });
        }
      });

    // 2. Update Settings Store
    applyWorldSettingsToSettingsStore(settings);

    // 3. Reset Input Store
    useInputStore.setState({
      crouchToggled: false,
      holdingCrouch: false,
      holdingJump: false,
      holdingSprint: false,
      holdingSprintTier: 'walk',
      sprintToggled: false,
      sprintTier: 'walk',
      lastSprintPressTime: 0,
      holdingBlock: false,
      holdingBowDraw: false,
      keys: {},
      joystickMove: { x: 0, y: 0 },
      actionBreak: false,
      actionPlace: false,
    });

    // 4. Update Player Store
    const playerPatch: Record<string, any> = {
      isFlying: false,
      cameraMode: '1st',
      playerHealth: typeof world.playerHealth === 'number' && world.playerHealth > 0 ? world.playerHealth : 20,
      playerHunger: typeof world.playerHunger === 'number' ? world.playerHunger : 20,
      playerSaturation: typeof world.playerSaturation === 'number' ? world.playerSaturation : 5,
      playerThirst: typeof world.playerThirst === 'number' ? world.playerThirst : 20,
      playerFatigue: typeof world.playerFatigue === 'number' ? world.playerFatigue : 0,
      playerSleep: typeof world.playerSleep === 'number' ? world.playerSleep : 100,
      playerAir: 20,
      playerStamina: 100,
      isPlayerStaminaDepleted: false,
      isPlayerDead: false,
      miningProgress: 0,
      miningTarget: null,
      lookedAtBlock: null,
      playerPosition: spawnPos,
      playerChunk: {
        cx: Math.floor(spawnPos.x / 64),
        cz: Math.floor(spawnPos.z / 64),
      },
    };
    if (typeof world.playerYaw === 'number') {
      playerPatch.playerYaw = world.playerYaw;
    }
    usePlayerStore.setState(playerPatch);

    // 5. Update Inventory Store
    const inventorySlots =
      Array.isArray(world.inventorySlots) && world.inventorySlots.length === 27
        ? [...world.inventorySlots]
        : new Array(27).fill(0);
    const inventoryCounts =
      Array.isArray(world.inventorySlots) && world.inventorySlots.length === 27
        ? Array.isArray(world.inventoryCounts) && world.inventoryCounts.length === 27
          ? [...world.inventoryCounts]
          : world.inventorySlots.map((id) => (id > 0 ? 1 : 0))
        : new Array(27).fill(0);
    const hotbarSlots =
      Array.isArray(world.hotbarSlots) && world.hotbarSlots.length === 9
        ? [...world.hotbarSlots]
        : new Array(9).fill(0);
    const hotbarCounts =
      Array.isArray(world.hotbarSlots) && world.hotbarSlots.length === 9
        ? Array.isArray(world.hotbarCounts) && world.hotbarCounts.length === 9
          ? [...world.hotbarCounts]
          : world.hotbarSlots.map((id) => (id > 0 ? 1 : 0))
        : new Array(9).fill(0);
    const selIdx =
      typeof world.selectedSlotIndex === 'number' && world.selectedSlotIndex >= 0 && world.selectedSlotIndex < 9
        ? world.selectedSlotIndex
        : 0;
    const equippedHolsters =
      world.equippedHolsters && typeof world.equippedHolsters === 'object'
        ? {
            sword: typeof world.equippedHolsters.sword === 'number' ? world.equippedHolsters.sword : 0,
            pickaxe: typeof world.equippedHolsters.pickaxe === 'number' ? world.equippedHolsters.pickaxe : 0,
            shovel: typeof world.equippedHolsters.shovel === 'number' ? world.equippedHolsters.shovel : 0,
            axe: typeof world.equippedHolsters.axe === 'number' ? world.equippedHolsters.axe : 0,
          }
        : { sword: 0, pickaxe: 0, shovel: 0, axe: 0 };
    const equippedTools =
      world.equippedTools && typeof world.equippedTools === 'object'
        ? {
            sword: typeof world.equippedTools.sword === 'number' ? world.equippedTools.sword : 0,
            pickaxe: typeof world.equippedTools.pickaxe === 'number' ? world.equippedTools.pickaxe : 0,
            shovel: typeof world.equippedTools.shovel === 'number' ? world.equippedTools.shovel : 0,
            axe: typeof world.equippedTools.axe === 'number' ? world.equippedTools.axe : 0,
            bow: typeof world.equippedTools.bow === 'number' ? world.equippedTools.bow : 0,
          }
        : { sword: 0, pickaxe: 0, shovel: 0, axe: 0, bow: 0 };
    const equippedArmor =
      world.equippedArmor && typeof world.equippedArmor === 'object'
        ? {
            helmet: typeof world.equippedArmor.helmet === 'number' ? world.equippedArmor.helmet : 0,
            chestplate: typeof world.equippedArmor.chestplate === 'number' ? world.equippedArmor.chestplate : 0,
            leggings: typeof world.equippedArmor.leggings === 'number' ? world.equippedArmor.leggings : 0,
            boots: typeof world.equippedArmor.boots === 'number' ? world.equippedArmor.boots : 0,
            shield: typeof world.equippedArmor.shield === 'number' ? world.equippedArmor.shield : 0,
            quiver: typeof world.equippedArmor.quiver === 'number' ? world.equippedArmor.quiver : 0,
            quiverArrows: typeof world.equippedArmor.quiverArrows === 'number' ? world.equippedArmor.quiverArrows : 0,
          }
        : { helmet: 0, chestplate: 0, leggings: 0, boots: 0, shield: 0, quiver: 0, quiverArrows: 0 };
    const activeTool = world.activeToolSlot || 'hotbar';
    const activeToolId = activeTool !== 'hotbar' ? (equippedTools[activeTool] || 0) : 0;
    const selectedBlock = activeToolId > 0 ? activeToolId : hotbarSlots[selIdx] || 0;

    useInventoryStore.setState({
      droppedItems: [],
      inventorySlots,
      inventoryCounts,
      hotbarSlots,
      hotbarCounts,
      selectedSlotIndex: selIdx,
      equippedTools,
      equippedHolsters,
      equippedArmor,
      activeToolSlot: activeTool,
      selectedBlock,
    });

    // 6. Navigate to Playing Screen once LoadingScreen fade-in curtain is opaque
    if (typeof window !== 'undefined') {
      pendingLoadMountTimer = window.setTimeout(() => {
        pendingLoadMountTimer = null;
        if (worldLoadEpoch !== myEpoch) return;
        const st = get();
        if (!st.worldLoaded && st.loadingPhase === 'fading_in') {
          set({ loadingPhase: 'loading' });
        }
        useNavigationStore.setState({ gameState: 'playing' });
      }, LOADING_FADE_IN_MS);
    } else {
      useNavigationStore.setState({ gameState: 'playing' });
    }
  },

  updateBlock: (x, y, z, type) =>
    set((state) => {
      if (!state.currentWorld) return state;
      const blockId = typeof type === 'number' ? type : getBlockId(type);
      const key = `${x},${y},${z}`;
      const newModified = { ...state.currentWorld.modifiedBlocks, [key]: blockId };
      let newFloraClusters = state.currentWorld.floraClusters;
      if (newFloraClusters && newFloraClusters[key] !== undefined) {
        newFloraClusters = { ...newFloraClusters };
        delete newFloraClusters[key];
      }
      const updatedWorld = {
        ...state.currentWorld,
        modifiedBlocks: newModified,
        ...(newFloraClusters ? { floraClusters: newFloraClusters } : {}),
      };
      ModifiedBlocksIndex.recordBlockUpdate(updatedWorld.id, newModified, x, y, z, blockId);
      const updatedWorlds = state.worlds.map((w) => (w.id === updatedWorld.id ? updatedWorld : w));
      safeSaveWorlds(updatedWorlds);
      const nextVer = (state.modifiedBlocksVersion || 0) + 1;
      return {
        currentWorld: updatedWorld,
        worlds: updatedWorlds,
        modifiedBlocksVersion: nextVer,
        modifiedEmittersVersion: nextVer,
        modifiedVolcanicVersion: nextVer,
      };
    }),

  updateBlocksBatch: (changes) =>
    set((state) => {
      if (!state.currentWorld || !changes || changes.length === 0) return state;
      const newModified = { ...state.currentWorld.modifiedBlocks };
      let newFloraClusters = state.currentWorld.floraClusters;
      let clustersCopied = false;
      for (let i = 0; i < changes.length; i++) {
        const c = changes[i];
        const blockId = typeof c.type === 'number' ? c.type : getBlockId(c.type);
        const key = `${c.x},${c.y},${c.z}`;
        newModified[key] = blockId;
        if (newFloraClusters && newFloraClusters[key] !== undefined) {
          if (!clustersCopied) {
            newFloraClusters = { ...newFloraClusters };
            clustersCopied = true;
          }
          delete newFloraClusters[key];
        }
      }
      const updatedWorld = {
        ...state.currentWorld,
        modifiedBlocks: newModified,
        ...(newFloraClusters ? { floraClusters: newFloraClusters } : {}),
      };
      for (let i = 0; i < changes.length; i++) {
        const c = changes[i];
        const blockId = typeof c.type === 'number' ? c.type : getBlockId(c.type);
        ModifiedBlocksIndex.recordBlockUpdate(updatedWorld.id, newModified, c.x, c.y, c.z, blockId);
      }
      const updatedWorlds = state.worlds.map((w) => (w.id === updatedWorld.id ? updatedWorld : w));
      safeSaveWorlds(updatedWorlds);
      const nextVer = (state.modifiedBlocksVersion || 0) + 1;
      return {
        currentWorld: updatedWorld,
        worlds: updatedWorlds,
        modifiedBlocksVersion: nextVer,
        modifiedEmittersVersion: nextVer,
        modifiedVolcanicVersion: nextVer,
      };
    }),

  updateFloraCluster: (x, y, z, slots, fallbackBlockId = 0) =>
    set((state) => {
      if (!state.currentWorld) return state;
      const key = `${x},${y},${z}`;
      const newModified = { ...state.currentWorld.modifiedBlocks };
      const newFloraClusters = { ...(state.currentWorld.floraClusters || {}) };

      let firstActive = 0;
      const normalizedSlots: [number, number, number, number] = [0, 0, 0, 0];
      if (slots) {
        for (let i = 0; i < 4; i++) {
          const val = (slots[i] || 0) | 0;
          normalizedSlots[i] = val > 0 ? val : 0;
          if (firstActive === 0 && normalizedSlots[i] > 0) {
            firstActive = normalizedSlots[i];
          }
        }
      }

      const effBlockId = firstActive > 0 ? firstActive : fallbackBlockId;
      if (firstActive > 0) {
        newFloraClusters[key] = normalizedSlots;
        newModified[key] = firstActive;
      } else {
        delete newFloraClusters[key];
        newModified[key] = fallbackBlockId;
      }

      const updatedWorld = {
        ...state.currentWorld,
        modifiedBlocks: newModified,
        floraClusters: newFloraClusters,
      };
      ModifiedBlocksIndex.recordBlockUpdate(updatedWorld.id, newModified, x, y, z, effBlockId);
      const updatedWorlds = state.worlds.map((w) => (w.id === updatedWorld.id ? updatedWorld : w));
      safeSaveWorlds(updatedWorlds);
      const nextVer = (state.modifiedBlocksVersion || 0) + 1;
      return {
        currentWorld: updatedWorld,
        worlds: updatedWorlds,
        modifiedBlocksVersion: nextVer,
        modifiedEmittersVersion: nextVer,
        modifiedVolcanicVersion: nextVer,
      };
    }),

  toggleWardrobeDoors: (x, y, z) =>
    set((state) => {
      const key = `${x},${y},${z}`;
      return {
        openWardrobeCoords: {
          ...state.openWardrobeCoords,
          [key]: !state.openWardrobeCoords[key],
        },
      };
    }),
}));

// Hydrate & reconcile worlds from IndexedDB on startup
if (typeof window !== 'undefined') {
  WorldPersistenceManager.loadWorldsFromIndexedDB()
    .then((idbRawWorlds) => {
      if (!Array.isArray(idbRawWorlds) || idbRawWorlds.length === 0) return;
      const state = useWorldStore.getState();
      const mergedMap = new Map<string, World>();
      for (const lw of state.worlds) {
        mergedMap.set(lw.id, normalizeWorldRecord(lw));
      }
      let changed = false;
      for (const rawIdb of idbRawWorlds) {
        if (!rawIdb || !rawIdb.id) continue;
        const iw = normalizeWorldRecord(rawIdb);
        const existing = mergedMap.get(iw.id);
        if (!existing) {
          mergedMap.set(iw.id, iw);
          changed = true;
        } else {
          const existingModsCount = Object.keys(existing.modifiedBlocks || {}).length;
          const idbModsCount = Object.keys(iw.modifiedBlocks || {}).length;
          const idbNewer = (iw.lastSavedAt || 0) > (existing.lastSavedAt || 0);
          if (idbModsCount > existingModsCount || idbNewer) {
            const combinedMods = idbNewer
              ? { ...existing.modifiedBlocks, ...iw.modifiedBlocks }
              : { ...iw.modifiedBlocks, ...existing.modifiedBlocks };
            const combinedClusters = idbNewer
              ? { ...(existing.floraClusters || {}), ...(iw.floraClusters || {}) }
              : { ...(iw.floraClusters || {}), ...(existing.floraClusters || {}) };
            const bp = existing.immutableBlueprint || iw.immutableBlueprint;
            mergedMap.set(iw.id, {
              ...(idbNewer ? iw : existing),
              immutableBlueprint: bp,
              seed: bp ? bp.seed : existing.seed,
              modifiedBlocks: combinedMods,
              floraClusters: combinedClusters,
              settings: lockWorldGenerationSettings((idbNewer ? iw : existing).settings, bp),
            });
            changed = true;
          }
        }
      }
      if (changed) {
        useWorldStore.setState({ worlds: Array.from(mergedMap.values()) });
      }
    })
    .catch(() => {});
}
