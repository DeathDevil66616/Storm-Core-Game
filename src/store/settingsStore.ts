import { create } from 'zustand';
import type { WorldSettings } from '../world/WorldSettings';
import type { ShadowQualityPresetId } from '../world/shaders/types';
import {
  AdaptivePerformanceManager,
  type ExecutionProfileId,
} from '../utils/AdaptivePerformanceManager';
import {
  DEFAULT_MAX_ENTITIES,
  EntityPopulationManager,
  sanitizeMaxEntities,
} from '../world/EntityPopulationManager';
import { ShaderManager } from '../world/shaders/ShaderManager';
import { DEVICE_PERF_PROFILE } from '../utils/deviceProfile';
import type { SettingsState } from './types';

const STORAGE_GLOBAL_SETTINGS_KEY = 'storm_core_global_settings_v1';

let persistWorldSettingsHook: ((patch: Partial<WorldSettings>) => void) | null = null;
let onGameModeChangedHook: ((mode: 'creative' | 'survival') => void) | null = null;
let onWailaToggledHook: ((enabled: boolean) => void) | null = null;
let onTextureResolutionChangedHook: ((res: 16 | 32 | 64) => void) | null = null;
let onMaxEntitiesChangedHook: ((maxEntities: number) => void) | null = null;

export function registerSettingsCrossDomainHooks(hooks: {
  persistWorldSettings?: (patch: Partial<WorldSettings>) => void;
  onGameModeChanged?: (mode: 'creative' | 'survival') => void;
  onWailaToggled?: (enabled: boolean) => void;
  onTextureResolutionChanged?: (res: 16 | 32 | 64) => void;
  onMaxEntitiesChanged?: (maxEntities: number) => void;
}): void {
  if (hooks.persistWorldSettings) persistWorldSettingsHook = hooks.persistWorldSettings;
  if (hooks.onGameModeChanged) onGameModeChangedHook = hooks.onGameModeChanged;
  if (hooks.onWailaToggled) onWailaToggledHook = hooks.onWailaToggled;
  if (hooks.onTextureResolutionChanged) onTextureResolutionChangedHook = hooks.onTextureResolutionChanged;
  if (hooks.onMaxEntitiesChanged) onMaxEntitiesChangedHook = hooks.onMaxEntitiesChanged;
}

export function syncWorldSettingsPatch(patch: Partial<WorldSettings>): void {
  if (persistWorldSettingsHook) {
    persistWorldSettingsHook(patch);
  }
}

function syncWorldSetting<K extends keyof WorldSettings>(key: K, value: WorldSettings[K]): void {
  if (persistWorldSettingsHook) {
    persistWorldSettingsHook({ [key]: value } as Partial<WorldSettings>);
  }
}

export interface PersistedGlobalSettings {
  gameMode: 'creative' | 'survival';
  blockDropsEnabled: boolean;
  renderDistance: number;
  horizonDistance: number;
  distantVegetationDensity: number;
  greedyMeshingEnabled: boolean;
  lodDistanceFactor: number;
  distanceFogEnabled: boolean;
  distanceFogIntensity: number;
  volumetricCloudsEnabled: boolean;
  volumetricCloudsQuality: 'fast' | 'realistic' | 'ultra';
  volumetricCloudsDensity: number;
  volumetricCloudsAltitude: number;
  volumetricCloudsThickness: number;
  volumetricCloudsCoverage: number;
  volumetricCloudsSpeed: number;
  volumetricCloudsPreset: 'few_clouds' | 'many_clouds' | 'overcast_dry' | 'overcast_rainy';
  volumetricCloudsAutoTransition: boolean;
  realisticFog3DEnabled: boolean;
  realisticFog3DDensity: number;
  realisticFog3DHeightBase: number;
  realisticFog3DFalloff: number;
  realisticFog3DSunScattering: boolean;
  realisticFog3DGroundMist: boolean;
  shadowsEnabled: boolean;
  shadowQuality: ShadowQualityPresetId;
  shadowIntensity: number;
  foliageMovementEnabled: boolean;
  waterMovementEnabled: boolean;
  antiAliasingEnabled: boolean;
  antiAliasingLevel: number;
  vegetationEnabled: boolean;
  grassDensity: number;
  textureResolution: 16 | 32 | 64;
  executionProfile: ExecutionProfileId;
  adaptiveQualityEnabled: boolean;
  maxEntities: number;
  showDebugOverlay: boolean;
  showCoordinatesHud: boolean;
  showCompassHud: boolean;
  showThermometerHud: boolean;
  showWailaHud: boolean;
  showCrosshair: boolean;
  showHotbar: boolean;
  showTouchControls: boolean;
  showTopControls: boolean;
}

const DEFAULT_GLOBAL_SETTINGS: PersistedGlobalSettings = {
  gameMode: 'survival',
  blockDropsEnabled: true,
  renderDistance: DEVICE_PERF_PROFILE.defaultRenderDistance,
  horizonDistance: DEVICE_PERF_PROFILE.isMobile ? 28 : 44,
  distantVegetationDensity: DEVICE_PERF_PROFILE.isMobile ? 0.75 : 1.0,
  greedyMeshingEnabled: true,
  lodDistanceFactor: DEVICE_PERF_PROFILE.defaultLodDistanceFactor,
  distanceFogEnabled: false,
  distanceFogIntensity: 0.0,
  volumetricCloudsEnabled: true,
  volumetricCloudsQuality: DEVICE_PERF_PROFILE.defaultCloudsQuality,
  volumetricCloudsDensity: 0.85,
  volumetricCloudsAltitude: 175,
  volumetricCloudsThickness: 120,
  volumetricCloudsCoverage: 0.52,
  volumetricCloudsSpeed: 1.0,
  volumetricCloudsPreset: 'few_clouds',
  volumetricCloudsAutoTransition: true,
  realisticFog3DEnabled: true,
  realisticFog3DDensity: 1.0,
  realisticFog3DHeightBase: 64,
  realisticFog3DFalloff: 0.028,
  realisticFog3DSunScattering: true,
  realisticFog3DGroundMist: true,
  shadowsEnabled: false,
  shadowQuality: 'moderate',
  shadowIntensity: 1.0,
  foliageMovementEnabled: false,
  waterMovementEnabled: true,
  antiAliasingEnabled: !DEVICE_PERF_PROFILE.isMobile,
  antiAliasingLevel: DEVICE_PERF_PROFILE.isMobile ? 0 : 2,
  vegetationEnabled: true,
  grassDensity: DEVICE_PERF_PROFILE.defaultGrassDensity,
  textureResolution: 16,
  executionProfile: 'balanced',
  adaptiveQualityEnabled: true,
  maxEntities: Math.min(DEFAULT_MAX_ENTITIES, DEVICE_PERF_PROFILE.defaultMaxEntities),
  showDebugOverlay: false,
  showCoordinatesHud: true,
  showCompassHud: true,
  showThermometerHud: true,
  showWailaHud: true,
  showCrosshair: true,
  showHotbar: true,
  showTouchControls: true,
  showTopControls: true,
};

function loadSavedGlobalSettings(): PersistedGlobalSettings {
  const defaults = { ...DEFAULT_GLOBAL_SETTINGS };
  try {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
      return defaults;
    }
    const raw = localStorage.getItem(STORAGE_GLOBAL_SETTINGS_KEY);
    if (!raw) return defaults;
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') return defaults;

    const num = (v: unknown, fb: number, min: number, max: number) =>
      typeof v === 'number' && !Number.isNaN(v) && Number.isFinite(v)
        ? Math.min(max, Math.max(min, v))
        : fb;
    const bool = (v: unknown, fb: boolean) => (typeof v === 'boolean' ? v : fb);

    return {
      gameMode: p.gameMode === 'creative' || p.gameMode === 'survival' ? p.gameMode : defaults.gameMode,
      blockDropsEnabled: bool(p.blockDropsEnabled, defaults.blockDropsEnabled),
      renderDistance: num(p.renderDistance, defaults.renderDistance, 2, 32),
      horizonDistance: Math.round(num(p.horizonDistance, defaults.horizonDistance, 8, 80)),
      distantVegetationDensity: num(
        p.distantVegetationDensity,
        defaults.distantVegetationDensity,
        0,
        1.5
      ),
      greedyMeshingEnabled: bool(p.greedyMeshingEnabled, defaults.greedyMeshingEnabled),
      lodDistanceFactor: num(p.lodDistanceFactor, defaults.lodDistanceFactor, 0, 1),
      distanceFogEnabled: bool(p.distanceFogEnabled, defaults.distanceFogEnabled),
      distanceFogIntensity: num(p.distanceFogIntensity, defaults.distanceFogIntensity, 0, 1),
      volumetricCloudsEnabled: bool(p.volumetricCloudsEnabled, defaults.volumetricCloudsEnabled),
      volumetricCloudsQuality:
        p.volumetricCloudsQuality === 'fast' ||
        p.volumetricCloudsQuality === 'realistic' ||
        p.volumetricCloudsQuality === 'ultra'
          ? p.volumetricCloudsQuality
          : defaults.volumetricCloudsQuality,
      volumetricCloudsDensity: num(p.volumetricCloudsDensity, defaults.volumetricCloudsDensity, 0.2, 1.5),
      volumetricCloudsAltitude: num(p.volumetricCloudsAltitude, defaults.volumetricCloudsAltitude, 120, 260),
      volumetricCloudsThickness: num(p.volumetricCloudsThickness, defaults.volumetricCloudsThickness, 40, 240),
      volumetricCloudsCoverage: num(p.volumetricCloudsCoverage, defaults.volumetricCloudsCoverage, 0.1, 0.9),
      volumetricCloudsSpeed: num(p.volumetricCloudsSpeed, defaults.volumetricCloudsSpeed, 0.1, 3.0),
      volumetricCloudsPreset:
        p.volumetricCloudsPreset === 'few_clouds' ||
        p.volumetricCloudsPreset === 'many_clouds' ||
        p.volumetricCloudsPreset === 'overcast_dry' ||
        p.volumetricCloudsPreset === 'overcast_rainy'
          ? p.volumetricCloudsPreset
          : defaults.volumetricCloudsPreset,
      volumetricCloudsAutoTransition: bool(p.volumetricCloudsAutoTransition, defaults.volumetricCloudsAutoTransition),
      realisticFog3DEnabled: bool(p.realisticFog3DEnabled, defaults.realisticFog3DEnabled),
      realisticFog3DDensity: num(p.realisticFog3DDensity, defaults.realisticFog3DDensity, 0.1, 2.5),
      realisticFog3DHeightBase: num(p.realisticFog3DHeightBase, defaults.realisticFog3DHeightBase, 30, 140),
      realisticFog3DFalloff: num(p.realisticFog3DFalloff, defaults.realisticFog3DFalloff, 0.005, 0.08),
      realisticFog3DSunScattering: bool(p.realisticFog3DSunScattering, defaults.realisticFog3DSunScattering),
      realisticFog3DGroundMist: bool(p.realisticFog3DGroundMist, defaults.realisticFog3DGroundMist),
      shadowsEnabled: bool(p.shadowsEnabled, defaults.shadowsEnabled),
      shadowQuality: typeof p.shadowQuality === 'string' ? (p.shadowQuality as ShadowQualityPresetId) : defaults.shadowQuality,
      shadowIntensity: num(p.shadowIntensity, defaults.shadowIntensity, 0, 1.8),
      foliageMovementEnabled: bool(p.foliageMovementEnabled, defaults.foliageMovementEnabled),
      waterMovementEnabled: bool(p.waterMovementEnabled, defaults.waterMovementEnabled),
      antiAliasingEnabled: bool(p.antiAliasingEnabled, defaults.antiAliasingEnabled),
      antiAliasingLevel: Math.round(num(p.antiAliasingLevel, defaults.antiAliasingLevel, 0, 8)),
      vegetationEnabled: bool(p.vegetationEnabled, defaults.vegetationEnabled),
      grassDensity: num(p.grassDensity, defaults.grassDensity, 0, 2.0),
      textureResolution:
        p.textureResolution === 16 || p.textureResolution === 32 || p.textureResolution === 64
          ? p.textureResolution
          : defaults.textureResolution,
      executionProfile:
        p.executionProfile === 'balanced' ||
        p.executionProfile === 'diagnostic' ||
        p.executionProfile === 'memory_saver' ||
        p.executionProfile === 'high_load'
          ? p.executionProfile
          : defaults.executionProfile,
      adaptiveQualityEnabled: bool(p.adaptiveQualityEnabled, defaults.adaptiveQualityEnabled),
      maxEntities: typeof p.maxEntities === 'number' ? sanitizeMaxEntities(p.maxEntities) : defaults.maxEntities,
      showDebugOverlay: bool(p.showDebugOverlay, defaults.showDebugOverlay),
      showCoordinatesHud: bool(p.showCoordinatesHud, defaults.showCoordinatesHud),
      showCompassHud: bool(p.showCompassHud, defaults.showCompassHud),
      showThermometerHud: bool(p.showThermometerHud, defaults.showThermometerHud),
      showWailaHud: bool(p.showWailaHud, defaults.showWailaHud),
      showCrosshair: bool(p.showCrosshair, defaults.showCrosshair),
      showHotbar: bool(p.showHotbar, defaults.showHotbar),
      showTouchControls: bool(p.showTouchControls, defaults.showTouchControls),
      showTopControls: bool(p.showTopControls, defaults.showTopControls),
    };
  } catch {
    return defaults;
  }
}

export function extractGlobalSettingsSnapshot(state: SettingsState): PersistedGlobalSettings {
  return {
    gameMode: state.gameMode,
    blockDropsEnabled: state.blockDropsEnabled,
    renderDistance: state.renderDistance,
    horizonDistance: state.horizonDistance,
    distantVegetationDensity: state.distantVegetationDensity,
    greedyMeshingEnabled: state.greedyMeshingEnabled,
    lodDistanceFactor: state.lodDistanceFactor,
    distanceFogEnabled: state.distanceFogEnabled,
    distanceFogIntensity: state.distanceFogIntensity,
    volumetricCloudsEnabled: state.volumetricCloudsEnabled,
    volumetricCloudsQuality: state.volumetricCloudsQuality,
    volumetricCloudsDensity: state.volumetricCloudsDensity,
    volumetricCloudsAltitude: state.volumetricCloudsAltitude,
    volumetricCloudsThickness: state.volumetricCloudsThickness,
    volumetricCloudsCoverage: state.volumetricCloudsCoverage,
    volumetricCloudsSpeed: state.volumetricCloudsSpeed,
    volumetricCloudsPreset: state.volumetricCloudsPreset,
    volumetricCloudsAutoTransition: state.volumetricCloudsAutoTransition,
    realisticFog3DEnabled: state.realisticFog3DEnabled,
    realisticFog3DDensity: state.realisticFog3DDensity,
    realisticFog3DHeightBase: state.realisticFog3DHeightBase,
    realisticFog3DFalloff: state.realisticFog3DFalloff,
    realisticFog3DSunScattering: state.realisticFog3DSunScattering,
    realisticFog3DGroundMist: state.realisticFog3DGroundMist,
    shadowsEnabled: state.shadowsEnabled,
    shadowQuality: state.shadowQuality,
    shadowIntensity: state.shadowIntensity,
    foliageMovementEnabled: state.foliageMovementEnabled,
    waterMovementEnabled: state.waterMovementEnabled,
    antiAliasingEnabled: state.antiAliasingEnabled,
    antiAliasingLevel: state.antiAliasingLevel,
    vegetationEnabled: state.vegetationEnabled,
    grassDensity: state.grassDensity,
    textureResolution: state.textureResolution,
    executionProfile: state.executionProfile,
    adaptiveQualityEnabled: state.adaptiveQualityEnabled,
    maxEntities: state.maxEntities,
    showDebugOverlay: state.showDebugOverlay,
    showCoordinatesHud: state.showCoordinatesHud,
    showCompassHud: state.showCompassHud,
    showThermometerHud: state.showThermometerHud,
    showWailaHud: state.showWailaHud,
    showCrosshair: state.showCrosshair,
    showHotbar: state.showHotbar,
    showTouchControls: state.showTouchControls,
    showTopControls: state.showTopControls,
  };
}

export function persistGlobalSettingsState(state: SettingsState): void {
  try {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      localStorage.setItem(
        STORAGE_GLOBAL_SETTINGS_KEY,
        JSON.stringify(extractGlobalSettingsSnapshot(state))
      );
    }
  } catch {
    // ignore storage errors
  }
}

const initialSettings = loadSavedGlobalSettings();
AdaptivePerformanceManager.setExecutionProfile(initialSettings.executionProfile);
AdaptivePerformanceManager.setAdaptiveQualityEnabled(initialSettings.adaptiveQualityEnabled);
EntityPopulationManager.getInstance().setMaxEntities(initialSettings.maxEntities);

export const useSettingsStore = create<SettingsState>((set, get) => ({
  gameMode: initialSettings.gameMode,
  setGameMode: (mode) => {
    set({ gameMode: mode });
    persistGlobalSettingsState(get());
    if (onGameModeChangedHook) onGameModeChangedHook(mode);
    syncWorldSetting('gameMode', mode);
  },

  blockDropsEnabled: initialSettings.blockDropsEnabled,
  setBlockDropsEnabled: (enabled) => {
    set({ blockDropsEnabled: enabled });
    persistGlobalSettingsState(get());
    syncWorldSetting('blockDropsEnabled', enabled);
  },

  renderDistance: initialSettings.renderDistance,
  setRenderDistance: (dist) => {
    const val = Math.min(32, Math.max(2, dist));
    set({ renderDistance: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('renderDistance', val);
  },

  horizonDistance: initialSettings.horizonDistance,
  setHorizonDistance: (dist) => {
    const val = Math.min(80, Math.max(8, Math.round(dist)));
    set({ horizonDistance: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('horizonDistance', val);
  },

  distantVegetationDensity: initialSettings.distantVegetationDensity,
  setDistantVegetationDensity: (density) => {
    const val = Math.min(1.5, Math.max(0.0, density));
    set({ distantVegetationDensity: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('distantVegetationDensity', val);
  },

  greedyMeshingEnabled: initialSettings.greedyMeshingEnabled,
  setGreedyMeshingEnabled: (enabled) => {
    set({ greedyMeshingEnabled: enabled });
    persistGlobalSettingsState(get());
    syncWorldSetting('greedyMeshingEnabled', enabled);
  },

  lodDistanceFactor: initialSettings.lodDistanceFactor,
  setLodDistanceFactor: (factor) => {
    const val = Math.min(1.0, Math.max(0.0, factor));
    set({ lodDistanceFactor: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('lodDistanceFactor', val);
  },

  distanceFogEnabled: initialSettings.distanceFogEnabled,
  setDistanceFogEnabled: (enabled) => {
    set({ distanceFogEnabled: enabled });
    persistGlobalSettingsState(get());
    syncWorldSetting('distanceFogEnabled', enabled);
  },

  distanceFogIntensity: initialSettings.distanceFogIntensity,
  setDistanceFogIntensity: (intensity) => {
    const val = Math.min(1.0, Math.max(0.0, intensity));
    set({ distanceFogIntensity: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('distanceFogIntensity', val);
  },

  volumetricCloudsEnabled: initialSettings.volumetricCloudsEnabled,
  setVolumetricCloudsEnabled: (enabled) => {
    set({ volumetricCloudsEnabled: enabled });
    persistGlobalSettingsState(get());
    syncWorldSetting('volumetricCloudsEnabled', enabled);
  },

  volumetricCloudsQuality: initialSettings.volumetricCloudsQuality,
  setVolumetricCloudsQuality: (quality) => {
    set({ volumetricCloudsQuality: quality });
    persistGlobalSettingsState(get());
    syncWorldSetting('volumetricCloudsQuality', quality);
  },

  volumetricCloudsDensity: initialSettings.volumetricCloudsDensity,
  setVolumetricCloudsDensity: (density) => {
    const val = Math.min(1.5, Math.max(0.2, density));
    set({ volumetricCloudsDensity: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('volumetricCloudsDensity', val);
  },

  volumetricCloudsAltitude: initialSettings.volumetricCloudsAltitude,
  setVolumetricCloudsAltitude: (altitude) => {
    const val = Math.min(260, Math.max(120, altitude));
    set({ volumetricCloudsAltitude: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('volumetricCloudsAltitude', val);
  },

  volumetricCloudsThickness: initialSettings.volumetricCloudsThickness,
  setVolumetricCloudsThickness: (thickness) => {
    const val = Math.min(240, Math.max(40, thickness));
    set({ volumetricCloudsThickness: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('volumetricCloudsThickness', val);
  },

  volumetricCloudsCoverage: initialSettings.volumetricCloudsCoverage,
  setVolumetricCloudsCoverage: (coverage) => {
    const val = Math.min(0.9, Math.max(0.1, coverage));
    set({ volumetricCloudsCoverage: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('volumetricCloudsCoverage', val);
  },

  volumetricCloudsSpeed: initialSettings.volumetricCloudsSpeed,
  setVolumetricCloudsSpeed: (speed) => {
    const val = Math.min(3.0, Math.max(0.1, speed));
    set({ volumetricCloudsSpeed: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('volumetricCloudsSpeed', val);
  },

  volumetricCloudsPreset: initialSettings.volumetricCloudsPreset,
  setVolumetricCloudsPreset: (preset) => {
    const ws = (globalThis as any).__weatherSystemInstance;
    const autoTransition = get().volumetricCloudsAutoTransition;
    if (ws) {
      ws.transitionToPreset(preset, autoTransition);
    }
    set({ volumetricCloudsPreset: preset });
    persistGlobalSettingsState(get());
    syncWorldSetting('volumetricCloudsPreset', preset);
  },

  volumetricCloudsAutoTransition: initialSettings.volumetricCloudsAutoTransition,
  setVolumetricCloudsAutoTransition: (enabled) => {
    const ws = (globalThis as any).__weatherSystemInstance;
    if (ws) {
      ws.setAutoCycleEnabled(enabled);
    }
    set({ volumetricCloudsAutoTransition: enabled });
    persistGlobalSettingsState(get());
    syncWorldSetting('volumetricCloudsAutoTransition', enabled);
  },

  realisticFog3DEnabled: initialSettings.realisticFog3DEnabled,
  setRealisticFog3DEnabled: (enabled) => {
    set({ realisticFog3DEnabled: enabled });
    persistGlobalSettingsState(get());
    syncWorldSetting('realisticFog3DEnabled', enabled);
  },

  realisticFog3DDensity: initialSettings.realisticFog3DDensity,
  setRealisticFog3DDensity: (density) => {
    const val = Math.min(2.5, Math.max(0.1, density));
    set({ realisticFog3DDensity: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('realisticFog3DDensity', val);
  },

  realisticFog3DHeightBase: initialSettings.realisticFog3DHeightBase,
  setRealisticFog3DHeightBase: (height) => {
    const val = Math.min(140, Math.max(30, height));
    set({ realisticFog3DHeightBase: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('realisticFog3DHeightBase', val);
  },

  realisticFog3DFalloff: initialSettings.realisticFog3DFalloff,
  setRealisticFog3DFalloff: (falloff) => {
    const val = Math.min(0.08, Math.max(0.005, falloff));
    set({ realisticFog3DFalloff: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('realisticFog3DFalloff', val);
  },

  realisticFog3DSunScattering: initialSettings.realisticFog3DSunScattering,
  setRealisticFog3DSunScattering: (enabled) => {
    set({ realisticFog3DSunScattering: enabled });
    persistGlobalSettingsState(get());
    syncWorldSetting('realisticFog3DSunScattering', enabled);
  },

  realisticFog3DGroundMist: initialSettings.realisticFog3DGroundMist,
  setRealisticFog3DGroundMist: (enabled) => {
    set({ realisticFog3DGroundMist: enabled });
    persistGlobalSettingsState(get());
    syncWorldSetting('realisticFog3DGroundMist', enabled);
  },

  shadowsEnabled: initialSettings.shadowsEnabled,
  shadowQuality: initialSettings.shadowQuality,
  shadowIntensity: initialSettings.shadowIntensity,
  setShadowsEnabled: (enabled) => {
    set({ shadowsEnabled: enabled });
    persistGlobalSettingsState(get());
    ShaderManager.getInstance().setShadowsEnabled(enabled);
    syncWorldSetting('shadowsEnabled', enabled);
  },
  setShadowQuality: (quality) => {
    set({ shadowQuality: quality });
    persistGlobalSettingsState(get());
    ShaderManager.getInstance().setShadowQuality(quality);
    syncWorldSetting('shadowQuality', quality);
  },
  setShadowIntensity: (intensity) => {
    set({ shadowIntensity: intensity });
    persistGlobalSettingsState(get());
    ShaderManager.getInstance().updateSettings({ shadowIntensity: intensity });
    syncWorldSetting('shadowIntensity', intensity);
  },

  foliageMovementEnabled: initialSettings.foliageMovementEnabled,
  setFoliageMovementEnabled: (enabled) => {
    set({ foliageMovementEnabled: enabled });
    persistGlobalSettingsState(get());
    const shaderMgr = ShaderManager.getInstance();
    if (shaderMgr.getSettings().wavingFoliage !== enabled) {
      shaderMgr.updateSettings({ wavingFoliage: enabled });
    }
    syncWorldSetting('foliageMovementEnabled', enabled);
  },
  waterMovementEnabled: initialSettings.waterMovementEnabled,
  setWaterMovementEnabled: (enabled) => {
    set({ waterMovementEnabled: enabled });
    persistGlobalSettingsState(get());
    const shaderMgr = ShaderManager.getInstance();
    if (shaderMgr.getSettings().waterWaves !== enabled) {
      shaderMgr.updateSettings({ waterWaves: enabled });
    }
    syncWorldSetting('waterMovementEnabled', enabled);
  },
  antiAliasingEnabled: initialSettings.antiAliasingEnabled,
  setAntiAliasingEnabled: (enabled) => {
    set({ antiAliasingEnabled: enabled });
    persistGlobalSettingsState(get());
    syncWorldSetting('antiAliasingEnabled', enabled);
  },
  antiAliasingLevel: initialSettings.antiAliasingLevel,
  setAntiAliasingLevel: (level) => {
    const val = Math.max(0, Math.min(8, Math.round(level)));
    set({ antiAliasingLevel: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('antiAliasingLevel', val);
  },

  vegetationEnabled: initialSettings.vegetationEnabled,
  setVegetationEnabled: (enabled) => {
    set({ vegetationEnabled: enabled });
    persistGlobalSettingsState(get());
    syncWorldSetting('vegetationEnabled', enabled);
  },

  grassDensity: initialSettings.grassDensity,
  setGrassDensity: (density) => {
    const val = Math.max(0, Math.min(2.0, density));
    set({ grassDensity: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('grassDensity', val);
  },

  textureResolution: initialSettings.textureResolution,
  setTextureResolution: (res) => {
    set({ textureResolution: res });
    persistGlobalSettingsState(get());
    if (onTextureResolutionChangedHook) onTextureResolutionChangedHook(res);
    syncWorldSetting('textureResolution', res);
  },
  executionProfile: initialSettings.executionProfile,
  setExecutionProfile: (profile) => {
    AdaptivePerformanceManager.setExecutionProfile(profile);
    set({ executionProfile: profile });
    persistGlobalSettingsState(get());
    syncWorldSetting('executionProfile', profile);
  },
  adaptiveQualityEnabled: initialSettings.adaptiveQualityEnabled,
  setAdaptiveQualityEnabled: (enabled) => {
    AdaptivePerformanceManager.setAdaptiveQualityEnabled(enabled);
    set({ adaptiveQualityEnabled: enabled });
    persistGlobalSettingsState(get());
    syncWorldSetting('adaptiveQualityEnabled', enabled);
  },
  maxEntities: initialSettings.maxEntities,
  setMaxEntities: (n) => {
    const sanitized = sanitizeMaxEntities(n);
    set({ maxEntities: sanitized });
    EntityPopulationManager.getInstance().setMaxEntities(sanitized);
    if (onMaxEntitiesChangedHook) onMaxEntitiesChangedHook(sanitized);
    persistGlobalSettingsState(get());
    syncWorldSetting('maxEntities', sanitized);
  },

  showDebugOverlay: initialSettings.showDebugOverlay,
  setShowDebugOverlay: (show) => {
    set({ showDebugOverlay: show });
    persistGlobalSettingsState(get());
    syncWorldSetting('showDebugOverlay', show);
  },
  toggleDebugOverlay: () => {
    const nextVal = !get().showDebugOverlay;
    set({ showDebugOverlay: nextVal });
    persistGlobalSettingsState(get());
    syncWorldSetting('showDebugOverlay', nextVal);
  },

  showCoordinatesHud: initialSettings.showCoordinatesHud,
  setShowCoordinatesHud: (show) => {
    set({ showCoordinatesHud: show });
    persistGlobalSettingsState(get());
    syncWorldSetting('showCoordinatesHud', show);
  },
  toggleCoordinatesHud: () => {
    const nextVal = !get().showCoordinatesHud;
    set({ showCoordinatesHud: nextVal });
    persistGlobalSettingsState(get());
    syncWorldSetting('showCoordinatesHud', nextVal);
  },

  showCompassHud: initialSettings.showCompassHud,
  setShowCompassHud: (val) => {
    set({ showCompassHud: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('showCompassHud', val);
  },

  showThermometerHud: initialSettings.showThermometerHud,
  setShowThermometerHud: (val) => {
    set({ showThermometerHud: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('showThermometerHud', val);
  },

  showWailaHud: initialSettings.showWailaHud,
  setShowWailaHud: (val) => {
    set({ showWailaHud: val });
    persistGlobalSettingsState(get());
    if (onWailaToggledHook) onWailaToggledHook(val);
    syncWorldSetting('showWailaHud', val);
  },
  toggleWailaHud: () => {
    const next = !get().showWailaHud;
    set({ showWailaHud: next });
    persistGlobalSettingsState(get());
    if (onWailaToggledHook) onWailaToggledHook(next);
    syncWorldSetting('showWailaHud', next);
  },

  showCrosshair: initialSettings.showCrosshair,
  setShowCrosshair: (val) => {
    set({ showCrosshair: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('showCrosshair', val);
  },

  showHotbar: initialSettings.showHotbar,
  setShowHotbar: (val) => {
    set({ showHotbar: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('showHotbar', val);
  },

  showTouchControls: initialSettings.showTouchControls,
  setShowTouchControls: (val) => {
    set({ showTouchControls: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('showTouchControls', val);
  },

  showTopControls: initialSettings.showTopControls,
  setShowTopControls: (val) => {
    set({ showTopControls: val });
    persistGlobalSettingsState(get());
    syncWorldSetting('showTopControls', val);
  },
}));
