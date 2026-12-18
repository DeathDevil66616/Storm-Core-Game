/**
 * STORM CORE SHADER PIPELINE — SHADER MANAGER
 * 
 * Gerencia os pacotes de shaders, injeção de vertex/fragment uniforms,
 * vento em folhagens, ondas de água e color grading atmosférico.
 */

import {
  ShaderPackId,
  ShaderPackSettings,
  ShadowQualityPresetConfig,
  ShadowQualityPresetId,
  SHADOW_QUALITY_PRESETS,
  isValidShadowQualityPreset,
} from './types';

const STORAGE_SHADERS_KEY = 'storm_core_shaders_v4';

export const SHADER_PRESETS: Record<ShaderPackId, ShaderPackSettings> = {
  vanilla_plus: {
    id: 'vanilla_plus',
    name: 'Vanilla Plus (AAA Visuals)',
    author: 'Storm Engine Team',
    description: 'Iluminação cinematográfica calorosa, contraste vibrante, raios crepusculares e água cristalina.',
    enabled: true,
    shadowsEnabled: false,
    shadowQuality: 'moderate',
    wavingFoliage: false,
    wavingSpeed: 1.15,
    wavingAmplitude: 0.12,
    waterShaders: true,
    waterWaves: false,
    waterTransparency: 0.72,
    waterCaustics: true,
    waterDepthAbsorption: true,
    lightingIntensity: 1.06,
    brightness: 0.01,
    contrast: 1.04,
    shadowIntensity: 1.04,
    colorWarmth: 0.06,
    bloomIntensity: 0.14,
    godRaysEnabled: true,
    godRaysIntensity: 0.58,
    bloomEffect: true,
    tonemapping: 'ACES',
    colorSaturation: 1.12,
    vibrance: 1.08,
    sunColorTint: '#ffeed1',
    shadowColorTint: '#526885',
    celShading: false,
    outlineEffect: false,
    retroDithering: false
  },
  bsl_vibrant: {
    id: 'bsl_vibrant',
    name: 'BSL Shaders (Vibrant Edition)',
    author: 'Capt Tatsu / Ported to Storm',
    description: 'Iluminação calorosa, raios solares divinos (God Rays), grama e folhas balançando com o vento e água dinâmica.',
    enabled: false,
    shadowsEnabled: false,
    shadowQuality: 'detailed',
    wavingFoliage: false,
    wavingSpeed: 1.6,
    wavingAmplitude: 0.18,
    waterShaders: true,
    waterWaves: true,
    waterTransparency: 0.65,
    waterCaustics: true,
    waterDepthAbsorption: true,
    lightingIntensity: 1.12,
    brightness: 0.02,
    contrast: 1.06,
    shadowIntensity: 1.15,
    colorWarmth: 0.14,
    bloomIntensity: 0.35,
    godRaysEnabled: true,
    godRaysIntensity: 0.85,
    bloomEffect: true,
    tonemapping: 'ACES',
    colorSaturation: 1.18,
    vibrance: 1.12,
    sunColorTint: '#fef08a',
    shadowColorTint: '#38bdf8',
    celShading: false,
    outlineEffect: false,
    retroDithering: false
  },
  complementary_reimagined: {
    id: 'complementary_reimagined',
    name: 'Complementary Reimagined',
    author: 'EminGT / Ported to Storm',
    description: 'Equilíbrio impecável entre realismo atmosférico e a estética original em blocos com dispersão de luz crepuscular.',
    enabled: false,
    shadowsEnabled: false,
    shadowQuality: 'moderate',
    wavingFoliage: false,
    wavingSpeed: 1.3,
    wavingAmplitude: 0.14,
    waterShaders: true,
    waterWaves: true,
    waterTransparency: 0.7,
    waterCaustics: true,
    waterDepthAbsorption: true,
    lightingIntensity: 1.08,
    brightness: 0.02,
    contrast: 1.04,
    shadowIntensity: 1.08,
    colorWarmth: 0.08,
    bloomIntensity: 0.28,
    godRaysEnabled: true,
    godRaysIntensity: 0.7,
    bloomEffect: true,
    tonemapping: 'ACES',
    colorSaturation: 1.14,
    vibrance: 1.08,
    sunColorTint: '#fef3c7',
    shadowColorTint: '#64748b',
    celShading: false,
    outlineEffect: false,
    retroDithering: false
  },
  sildurs_vibrant: {
    id: 'sildurs_vibrant',
    name: "Sildur's Vibrant Extreme",
    author: 'Sildur / Ported to Storm',
    description: 'Cores hiper saturadas, água cristalina com reflexo especular de alto contraste e ventania intensa nas folhas.',
    enabled: false,
    shadowsEnabled: false,
    shadowQuality: 'ultra',
    wavingFoliage: false,
    wavingSpeed: 2.2,
    wavingAmplitude: 0.25,
    waterShaders: true,
    waterWaves: true,
    waterTransparency: 0.55,
    waterCaustics: true,
    waterDepthAbsorption: true,
    lightingIntensity: 1.18,
    brightness: 0.03,
    contrast: 1.10,
    shadowIntensity: 1.24,
    colorWarmth: 0.18,
    bloomIntensity: 0.45,
    godRaysEnabled: true,
    godRaysIntensity: 1.0,
    bloomEffect: true,
    tonemapping: 'ACES',
    colorSaturation: 1.24,
    vibrance: 1.16,
    sunColorTint: '#fde047',
    shadowColorTint: '#0284c7',
    celShading: false,
    outlineEffect: false,
    retroDithering: false
  },
  anime_cel_shading: {
    id: 'anime_cel_shading',
    name: 'Anime & Comic Cel-Shading',
    author: 'Storm Visual Arts',
    description: 'Estilo desenho animado e mangá com bandas de iluminação discretas e contornos marcantes nos blocos.',
    enabled: false,
    shadowsEnabled: false,
    shadowQuality: 'light',
    wavingFoliage: false,
    wavingSpeed: 1.0,
    wavingAmplitude: 0.12,
    waterShaders: true,
    waterWaves: false,
    waterTransparency: 0.8,
    waterCaustics: false,
    waterDepthAbsorption: false,
    lightingIntensity: 1.1,
    brightness: 0.04,
    contrast: 1.18,
    shadowIntensity: 1.15,
    colorWarmth: 0.05,
    bloomIntensity: 0.2,
    godRaysEnabled: false,
    godRaysIntensity: 0.4,
    bloomEffect: false,
    tonemapping: 'Linear',
    colorSaturation: 1.35,
    vibrance: 1.25,
    sunColorTint: '#ffffff',
    shadowColorTint: '#334155',
    celShading: true,
    outlineEffect: true,
    retroDithering: false
  },
  retro_nostalgia_16bit: {
    id: 'retro_nostalgia_16bit',
    name: 'Retro Nostalgia 16-Bit',
    author: 'Vintage Pixel Team',
    description: 'Estética clássica de console retrô com paleta de cores quantizada e dither nostálgico dos anos 90.',
    enabled: false,
    shadowsEnabled: false,
    shadowQuality: 'ultra_light',
    wavingFoliage: false,
    wavingSpeed: 0.8,
    wavingAmplitude: 0.08,
    waterShaders: false,
    waterWaves: false,
    waterTransparency: 0.85,
    waterCaustics: false,
    waterDepthAbsorption: false,
    lightingIntensity: 0.95,
    brightness: -0.02,
    contrast: 1.15,
    shadowIntensity: 1.2,
    colorWarmth: -0.1,
    bloomIntensity: 0.0,
    godRaysEnabled: false,
    godRaysIntensity: 0.2,
    bloomEffect: false,
    tonemapping: 'Linear',
    colorSaturation: 0.95,
    vibrance: 0.9,
    sunColorTint: '#fef08a',
    shadowColorTint: '#1e293b',
    celShading: false,
    outlineEffect: false,
    retroDithering: true
  },
  custom: {
    id: 'custom',
    name: 'Shader Pack Personalizado',
    author: 'Usuário',
    description: 'Configuração manual sob medida com parâmetros ajustáveis em tempo real.',
    enabled: false,
    shadowsEnabled: false,
    shadowQuality: 'moderate',
    wavingFoliage: false,
    wavingSpeed: 1.5,
    wavingAmplitude: 0.15,
    waterShaders: true,
    waterWaves: true,
    waterTransparency: 0.7,
    waterCaustics: true,
    waterDepthAbsorption: true,
    lightingIntensity: 1.1,
    brightness: 0.0,
    contrast: 1.08,
    shadowIntensity: 1.15,
    colorWarmth: 0.1,
    bloomIntensity: 0.35,
    godRaysEnabled: true,
    godRaysIntensity: 0.75,
    bloomEffect: true,
    tonemapping: 'ACES',
    colorSaturation: 1.25,
    vibrance: 1.15,
    sunColorTint: '#fef08a',
    shadowColorTint: '#475569',
    celShading: false,
    outlineEffect: false,
    retroDithering: false
  }
};

export class ShaderManager {
  private static instance: ShaderManager | null = null;
  private currentSettings: ShaderPackSettings;
  private listeners: Set<() => void> = new Set();

  private constructor() {
    this.currentSettings = {
      ...SHADER_PRESETS.vanilla_plus,
      shadowsEnabled: false,
      shadowQuality: 'moderate',
      wavingFoliage: false,
    };
    this.load();
  }

  public static getInstance(): ShaderManager {
    if (!this.instance) {
      this.instance = new ShaderManager();
    }
    return this.instance;
  }

  private load(): void {
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        const saved = localStorage.getItem(STORAGE_SHADERS_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          this.currentSettings = {
            ...this.currentSettings,
            ...parsed,
            shadowsEnabled:
              typeof parsed.shadowsEnabled === 'boolean' ? parsed.shadowsEnabled : false,
            wavingFoliage:
              typeof parsed.wavingFoliage === 'boolean' ? parsed.wavingFoliage : false,
            shadowQuality: isValidShadowQualityPreset(parsed.shadowQuality)
              ? parsed.shadowQuality
              : 'moderate',
          };
        }
      }
    } catch (e) {
      console.warn('[ShaderManager] Falha ao ler shaders salvos:', e);
    }
  }

  private reclaimLocalStorageQuota(): void {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
    try {
      // 1. Compact large climate state snapshots in localStorage
      const keysToInspect: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('storm_core_climate_state_v1_')) {
          keysToInspect.push(k);
        }
      }
      for (const key of keysToInspect) {
        try {
          const raw = localStorage.getItem(key);
          if (raw && raw.length > 16384) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
              parsed.cells = Array.isArray(parsed.cells) ? parsed.cells.slice(0, 64) : [];
              parsed.climateModifiedBlocks = [];
              localStorage.setItem(key, JSON.stringify(parsed));
            }
          }
        } catch {
          try {
            localStorage.removeItem(key);
          } catch {}
        }
      }

      // 2. Compact inline modifiedBlocks in voxel_worlds (full modifiedBlocks live in IndexedDB)
      const rawWorlds = localStorage.getItem('voxel_worlds');
      if (rawWorlds && rawWorlds.length > 250000) {
        const parsedWorlds = JSON.parse(rawWorlds);
        if (Array.isArray(parsedWorlds)) {
          const compacted = parsedWorlds.map((w) => {
            if (!w || typeof w !== 'object') return w;
            const modKeys = w.modifiedBlocks ? Object.keys(w.modifiedBlocks) : [];
            if (modKeys.length > 500) {
              const trimmed: Record<string, number> = {};
              const slice = modKeys.slice(-500);
              for (let i = 0; i < slice.length; i++) {
                trimmed[slice[i]] = w.modifiedBlocks[slice[i]];
              }
              return { ...w, modifiedBlocks: trimmed };
            }
            return w;
          });
          localStorage.setItem('voxel_worlds', JSON.stringify(compacted));
        }
      }
    } catch {}
  }

  public save(): void {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      const serialized = JSON.stringify(this.currentSettings);
      try {
        localStorage.setItem(STORAGE_SHADERS_KEY, serialized);
      } catch {
        this.reclaimLocalStorageQuota();
        try {
          localStorage.setItem(STORAGE_SHADERS_KEY, serialized);
        } catch {
          // Mantém as configurações em memória e persistidas no WorldSettings
        }
      }
    }
    this.notifyListeners();
  }

  public getSettings(): ShaderPackSettings {
    return this.currentSettings;
  }

  public getActiveShadowConfig(): ShadowQualityPresetConfig {
    const q = isValidShadowQualityPreset(this.currentSettings.shadowQuality)
      ? this.currentSettings.shadowQuality
      : 'moderate';
    return SHADOW_QUALITY_PRESETS[q];
  }

  public setShadowsEnabled(enabled: boolean): void {
    this.currentSettings = {
      ...this.currentSettings,
      shadowsEnabled: Boolean(enabled),
    };
    this.save();
  }

  public setShadowQuality(quality: ShadowQualityPresetId, autoEnable?: boolean): void {
    if (!isValidShadowQualityPreset(quality)) return;
    this.currentSettings = {
      ...this.currentSettings,
      shadowQuality: quality,
      ...(autoEnable !== undefined ? { shadowsEnabled: autoEnable } : {}),
    };
    this.save();
  }

  public getAllPackets(): ShaderPackSettings[] {
    return Object.values(SHADER_PRESETS).map((preset) =>
      preset.id === this.currentSettings.id
        ? { ...this.currentSettings }
        : { ...preset, enabled: false }
    );
  }

  public getPacket(id: ShaderPackId): ShaderPackSettings | undefined {
    if (id === this.currentSettings.id) {
      return { ...this.currentSettings };
    }
    return SHADER_PRESETS[id] ? { ...SHADER_PRESETS[id], enabled: false } : undefined;
  }

  public applyPreset(presetId: ShaderPackId, preserveShadows: boolean = true): void {
    const preset = SHADER_PRESETS[presetId];
    if (preset) {
      const prevShadowsEnabled = this.currentSettings.shadowsEnabled;
      const prevShadowQuality = this.currentSettings.shadowQuality;
      this.currentSettings = {
        ...preset,
        enabled: true,
        shadowsEnabled: preserveShadows ? prevShadowsEnabled : preset.shadowsEnabled,
        shadowQuality: preserveShadows ? prevShadowQuality : preset.shadowQuality,
      };
      this.save();
    }
  }

  public updateSettings(partial: Partial<ShaderPackSettings>): void {
    const nextQuality =
      partial.shadowQuality !== undefined && isValidShadowQualityPreset(partial.shadowQuality)
        ? partial.shadowQuality
        : this.currentSettings.shadowQuality;
    const nextEnabled =
      typeof partial.shadowsEnabled === 'boolean'
        ? partial.shadowsEnabled
        : this.currentSettings.shadowsEnabled;
    this.currentSettings = {
      ...this.currentSettings,
      ...partial,
      shadowsEnabled: nextEnabled,
      shadowQuality: nextQuality,
    };
    this.save();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}

