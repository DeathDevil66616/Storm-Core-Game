import { syncWorldSettingsPatch, useSettingsStore } from '../store/settingsStore';
import { ShaderManager } from '../world/shaders/ShaderManager';
import type { ShadowQualityPresetId } from '../world/shaders/types';
import { IS_MOBILE_DEVICE } from '../utils/deviceProfile';

export type GraphicsQualityPreset = 'low' | 'medium' | 'high' | 'ultra' | 'extreme';
export type ShadowQualityTier = 'low' | 'medium' | 'high' | 'ultra';
export type AmbientOcclusionMode = 'off' | 'ssao' | 'gtao';
export type TreeRenderingQuality = 'low' | 'medium' | 'high' | 'ultra';
export type ToneMappingMode = 'aces' | 'reinhard' | 'cineon' | 'linear';
export type AntiAliasingMode = 'off' | 'fxaa' | 'taa';

export interface GraphicsConfigState {
  preset: GraphicsQualityPreset;
  globalIllumination: boolean;
  atmosphericScattering: boolean;
  volumetricClouds: boolean;
  colorGrading: boolean;
  shadowQuality: ShadowQualityTier;
  ambientOcclusion: AmbientOcclusionMode;
  treeRenderingQuality: TreeRenderingQuality;
  toneMapping: ToneMappingMode;
  antiAliasing: AntiAliasingMode;
  cloudDensity: number;
  cloudSpeed: number;
  fogDensity: number;
  fogHeight: number;
  grassDensity: number;
  grassAnimationIntensity: number;
  sunIntensity: number;
  bloomIntensity: number;
  renderDistance: number;
  horizonDistance: number;
  distantVegetationDensity: number;
  lodDistance: number;
  internalRenderResolution: number;
}

export const GRAPHICS_PRESET_LABELS: Record<
  GraphicsQualityPreset,
  { label: string; desc: string }
> = {
  low: { label: 'Baixo', desc: 'Máximo FPS e leveza extrema' },
  medium: { label: 'Médio', desc: 'Equilíbrio fluido diário' },
  high: { label: 'Alto', desc: 'Sombras suaves e vegetação rica' },
  ultra: { label: 'Ultra', desc: 'Alta densidade e atmosfera viva' },
  extreme: { label: 'Extremo', desc: 'Fidelidade visual máxima' },
};

const STORAGE_GFX_KEY = 'storm_core_graphics_config_v2';

const PRESET_CONFIGS: Record<GraphicsQualityPreset, GraphicsConfigState> = {
  low: {
    preset: 'low',
    globalIllumination: false,
    atmosphericScattering: true,
    volumetricClouds: false,
    colorGrading: true,
    shadowQuality: 'low',
    ambientOcclusion: 'off',
    treeRenderingQuality: 'low',
    toneMapping: 'aces',
    antiAliasing: 'off',
    cloudDensity: 0.6,
    cloudSpeed: 0.8,
    fogDensity: 0.7,
    fogHeight: 64,
    grassDensity: 0.55,
    grassAnimationIntensity: 0,
    sunIntensity: 1.0,
    bloomIntensity: 0.0,
    renderDistance: 6,
    horizonDistance: 24,
    distantVegetationDensity: 0.65,
    lodDistance: 0.75,
    internalRenderResolution: 0.85,
  },
  medium: {
    preset: 'medium',
    globalIllumination: true,
    atmosphericScattering: true,
    volumetricClouds: true,
    colorGrading: true,
    shadowQuality: 'medium',
    ambientOcclusion: 'ssao',
    treeRenderingQuality: 'medium',
    toneMapping: 'aces',
    antiAliasing: 'fxaa',
    cloudDensity: 0.85,
    cloudSpeed: 1.0,
    fogDensity: 1.0,
    fogHeight: 64,
    grassDensity: 1.0,
    grassAnimationIntensity: 0,
    sunIntensity: 1.02,
    bloomIntensity: 0.08,
    renderDistance: 8,
    horizonDistance: 40,
    distantVegetationDensity: 1.0,
    lodDistance: 0.5,
    internalRenderResolution: 1.0,
  },
  high: {
    preset: 'high',
    globalIllumination: true,
    atmosphericScattering: true,
    volumetricClouds: true,
    colorGrading: true,
    shadowQuality: 'high',
    ambientOcclusion: 'ssao',
    treeRenderingQuality: 'high',
    toneMapping: 'aces',
    antiAliasing: 'fxaa',
    cloudDensity: 1.0,
    cloudSpeed: 1.0,
    fogDensity: 1.0,
    fogHeight: 68,
    grassDensity: 1.3,
    grassAnimationIntensity: 0,
    sunIntensity: 1.06,
    bloomIntensity: 0.14,
    renderDistance: 10,
    horizonDistance: 48,
    distantVegetationDensity: 1.15,
    lodDistance: 0.5,
    internalRenderResolution: 1.0,
  },
  ultra: {
    preset: 'ultra',
    globalIllumination: true,
    atmosphericScattering: true,
    volumetricClouds: true,
    colorGrading: true,
    shadowQuality: 'ultra',
    ambientOcclusion: 'gtao',
    treeRenderingQuality: 'ultra',
    toneMapping: 'aces',
    antiAliasing: 'taa',
    cloudDensity: 1.15,
    cloudSpeed: 1.0,
    fogDensity: 1.1,
    fogHeight: 72,
    grassDensity: 1.65,
    grassAnimationIntensity: 0,
    sunIntensity: 1.1,
    bloomIntensity: 0.22,
    renderDistance: 12,
    horizonDistance: 60,
    distantVegetationDensity: 1.3,
    lodDistance: 0.25,
    internalRenderResolution: 1.1,
  },
  extreme: {
    preset: 'extreme',
    globalIllumination: true,
    atmosphericScattering: true,
    volumetricClouds: true,
    colorGrading: true,
    shadowQuality: 'ultra',
    ambientOcclusion: 'gtao',
    treeRenderingQuality: 'ultra',
    toneMapping: 'aces',
    antiAliasing: 'taa',
    cloudDensity: 1.3,
    cloudSpeed: 1.1,
    fogDensity: 1.15,
    fogHeight: 76,
    grassDensity: 2.0,
    grassAnimationIntensity: 0,
    sunIntensity: 1.15,
    bloomIntensity: 0.28,
    renderDistance: 16,
    horizonDistance: 72,
    distantVegetationDensity: 1.45,
    lodDistance: 0.25,
    internalRenderResolution: 1.25,
  },
};

function mapShadowTierToPreset(tier: ShadowQualityTier): ShadowQualityPresetId {
  switch (tier) {
    case 'low':
      return 'light';
    case 'medium':
      return 'moderate';
    case 'high':
      return 'detailed';
    case 'ultra':
      return 'ultra';
  }
}

export class GraphicsSettingsManager {
  private static instance: GraphicsSettingsManager | null = null;
  private config: GraphicsConfigState;
  private listeners: Set<(next: GraphicsConfigState) => void> = new Set();

  private constructor() {
    this.config = IS_MOBILE_DEVICE
      ? {
          ...PRESET_CONFIGS.medium,
          preset: 'low',
          volumetricClouds: true,
          antiAliasing: 'off',
          grassDensity: 0.55,
          renderDistance: 5,
          horizonDistance: 28,
          distantVegetationDensity: 0.75,
          lodDistance: 0.65,
          internalRenderResolution: 0.85,
        }
      : { ...PRESET_CONFIGS.medium };
    this.load();
  }

  public static getInstance(): GraphicsSettingsManager {
    if (!this.instance) {
      this.instance = new GraphicsSettingsManager();
    }
    return this.instance;
  }

  private load(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(STORAGE_GFX_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          this.config = { ...this.config, ...parsed };
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  private save(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_GFX_KEY, JSON.stringify(this.config));
      }
    } catch {
      // ignore storage errors
    }
  }

  public getConfig(): GraphicsConfigState {
    return this.config;
  }

  public applyPreset(preset: GraphicsQualityPreset): void {
    this.config = { ...PRESET_CONFIGS[preset] };
    this.syncToRuntimeStores(this.config);
    syncWorldSettingsPatch({ graphicsPreset: preset });
    this.save();
    this.notify();
  }

  public updateConfig(patch: Partial<GraphicsConfigState>): void {
    this.config = { ...this.config, ...patch };
    this.syncToRuntimeStores(patch);
    this.save();
    this.notify();
  }

  public syncExternal(patch: Partial<GraphicsConfigState>): void {
    this.config = { ...this.config, ...patch };
    this.save();
    this.notify();
  }

  private syncToRuntimeStores(patch: Partial<GraphicsConfigState>): void {
    const store = useSettingsStore.getState();
    const shaderMgr = ShaderManager.getInstance();
    const shaderPatch: Record<string, any> = {};

    if (patch.volumetricClouds !== undefined) {
      store.setVolumetricCloudsEnabled(patch.volumetricClouds);
    }
    if (patch.cloudDensity !== undefined) {
      store.setVolumetricCloudsDensity(patch.cloudDensity);
    }
    if (patch.cloudSpeed !== undefined) {
      store.setVolumetricCloudsSpeed(patch.cloudSpeed);
    }
    if (patch.fogDensity !== undefined) {
      store.setRealisticFog3DDensity(patch.fogDensity);
    }
    if (patch.fogHeight !== undefined) {
      store.setRealisticFog3DHeightBase(patch.fogHeight);
    }
    if (patch.grassDensity !== undefined) {
      store.setGrassDensity(patch.grassDensity);
    }
    if (patch.renderDistance !== undefined) {
      store.setRenderDistance(patch.renderDistance);
    }
    if (patch.horizonDistance !== undefined) {
      store.setHorizonDistance(patch.horizonDistance);
    }
    if (patch.distantVegetationDensity !== undefined) {
      store.setDistantVegetationDensity(patch.distantVegetationDensity);
    }
    if (patch.lodDistance !== undefined) {
      store.setLodDistanceFactor(patch.lodDistance);
    }
    if (patch.shadowQuality !== undefined) {
      const mapped = mapShadowTierToPreset(patch.shadowQuality);
      store.setShadowQuality(mapped);
      shaderPatch.shadowQuality = mapped;
    }
    if (patch.grassAnimationIntensity !== undefined) {
      const active = patch.grassAnimationIntensity > 0.02;
      store.setFoliageMovementEnabled(active);
      shaderPatch.wavingFoliage = active;
      shaderPatch.wavingAmplitude = active ? 0.12 * patch.grassAnimationIntensity : 0.1;
    }
    if (patch.sunIntensity !== undefined) {
      shaderPatch.lightingIntensity = patch.sunIntensity;
    }
    if (patch.bloomIntensity !== undefined) {
      shaderPatch.bloomIntensity = patch.bloomIntensity;
      shaderPatch.bloomEffect = patch.bloomIntensity > 0.01;
    }
    if (patch.antiAliasing !== undefined) {
      store.setAntiAliasingEnabled(patch.antiAliasing !== 'off');
      store.setAntiAliasingLevel(patch.antiAliasing === 'taa' ? 4 : patch.antiAliasing === 'fxaa' ? 2 : 0);
    }

    if (Object.keys(shaderPatch).length > 0) {
      shaderMgr.updateSettings(shaderPatch);
    }
  }

  public subscribe(listener: (next: GraphicsConfigState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const cb of this.listeners) {
      try {
        cb(this.config);
      } catch {
        // ignore listener error
      }
    }
  }
}
