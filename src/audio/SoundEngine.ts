/**
 * STORM CORE REALISTIC FOLEY & ACOUSTIC SOUND ENGINE
 * 
 * Provides real-time procedural physical Foley synthesis using Web Audio API,
 * spatial room reverb convolution, material resonance profiles, and integration
 * with CustomSoundManager for custom recorded/uploaded sound effects.
 */

import {
  BlockSoundAction,
  CustomAudioEntry,
  GameSoundEventId,
  customSoundManager,
} from './CustomSoundManager';
import { BLOCK_DEFS, BlockType } from '../world/BlockRegistry';

export type AcousticsPreset =
  | 'studio_natural'
  | 'cavern_deep'
  | 'dry_monitor'
  | 'open_air'
  | 'cave'
  | 'hall'
  | 'cathedral';

export interface SoundSettings {
  soundEnabled: boolean;
  masterVolume: number;
  blockSoundsVolume: number;
  footstepsVolume: number;
  ambientVolume: number;
  reverbAmount?: number;
  acousticsPreset: AcousticsPreset;
}

export type MaterialSoundArchetype =
  | 'grass_turf'
  | 'soil_dirt'
  | 'coarse_gravel'
  | 'fine_sand'
  | 'wet_clay_mud'
  | 'crisp_snow'
  | 'glacial_ice'
  | 'igneous_stone'
  | 'deep_slate_basalt'
  | 'sandstone_terracotta'
  | 'volcanic_hellstone'
  | 'crystalline_quartz'
  | 'obsidian_glassy'
  | 'metallic_iron_copper'
  | 'hardwood_log'
  | 'wooden_planks'
  | 'bamboo_cane'
  | 'foliage_leaves'
  | 'petrified_bone';

export interface MaterialArchetypeDef {
  id: MaterialSoundArchetype;
  labelPt: string;
  descriptionPt: string;
}

export const ALL_MATERIAL_ARCHETYPES: readonly MaterialArchetypeDef[] = [
  { id: 'grass_turf', labelPt: 'Grama & Vegetação Rasteira', descriptionPt: 'Manto vegetal macio com sussurro foley de folhas' },
  { id: 'soil_dirt', labelPt: 'Terra & Solo Úmido', descriptionPt: 'Solo argiloso rico e surdo com amortecimento rápido' },
  { id: 'coarse_gravel', labelPt: 'Cascalho & Seixos', descriptionPt: 'Seixos soltos colidindo com estalidos crocantes' },
  { id: 'fine_sand', labelPt: 'Areia Seca & Dunas', descriptionPt: 'Atrito granulado fino e suave de quartzo' },
  { id: 'wet_clay_mud', labelPt: 'Lama & Argila Plástica', descriptionPt: 'Impacto plástico e viscoso não-newtoniano' },
  { id: 'crisp_snow', labelPt: 'Neve Fresca & Geada', descriptionPt: 'Cristais de gelo rompendo com estalido fofo e agudo' },
  { id: 'glacial_ice', labelPt: 'Gelo Glacial & Cristalino', descriptionPt: 'Superfície escorregadia rígida com estalos vítreos' },
  { id: 'igneous_stone', labelPt: 'Pedra & Granito', descriptionPt: 'Ressonância mineral firme e sólida' },
  { id: 'deep_slate_basalt', labelPt: 'Ardósia & Basalto Denso', descriptionPt: 'Rocha metamórfica densa com timbres graves pesados' },
  { id: 'sandstone_terracotta', labelPt: 'Arenito & Terracota', descriptionPt: 'Sedimento poroso com textura rústica e granular' },
  { id: 'volcanic_hellstone', labelPt: 'Hellstone & Crosta Vulcânica', descriptionPt: 'Ressonância ígnea oca com estalidos de calor' },
  { id: 'crystalline_quartz', labelPt: 'Quartzo & Cristais', descriptionPt: 'Harmônicos brilhantes de alta frequência cristalina' },
  { id: 'obsidian_glassy', labelPt: 'Obsidiana & Vidro', descriptionPt: 'Impacto vítreo ultrarrígido sem amortecimento elástico' },
  { id: 'metallic_iron_copper', labelPt: 'Metais (Ferro, Cobre, Ouro)', descriptionPt: 'Ressonância metálica brilhante com cauda harmônica' },
  { id: 'hardwood_log', labelPt: 'Tronco Maciço de Madeira', descriptionPt: 'Madeira densa não desbastada com ressonância profunda' },
  { id: 'wooden_planks', labelPt: 'Tábuas & Marcenaria', descriptionPt: 'Estruturas de tábuas de madeira secas e polidas' },
  { id: 'bamboo_cane', labelPt: 'Bambu & Cana-de-Açúcar', descriptionPt: 'Colmos ocos vegetais estaladiços' },
  { id: 'foliage_leaves', labelPt: 'Folhagens & Copas de Árvore', descriptionPt: 'Folhas farfalhando suavemente com dispersão ampla' },
  { id: 'petrified_bone', labelPt: 'Ossos & Estruturas Calcárias', descriptionPt: 'Matriz de hidroxiapatita estaladiça' },
];

export function getArchetypeLabelPt(archetype: MaterialSoundArchetype): string {
  const match = ALL_MATERIAL_ARCHETYPES.find((a) => a.id === archetype);
  return match ? match.labelPt : archetype;
}

export interface BlockAcousticProfile {
  archetype: MaterialSoundArchetype;
  labelPt: string;
  baseFreqHz: number;
  formant1Hz: number;
  formant2Hz: number;
  damping: number;
  resonance: number;
  noiseRatio: number;
  volumeMultiplier: number;
}

const ARCHETYPE_DEFAULTS: Record<MaterialSoundArchetype, Omit<BlockAcousticProfile, 'archetype' | 'labelPt'>> = {
  grass_turf: { baseFreqHz: 280, formant1Hz: 850, formant2Hz: 1800, damping: 14.0, resonance: 1.2, noiseRatio: 0.65, volumeMultiplier: 0.9 },
  soil_dirt: { baseFreqHz: 160, formant1Hz: 420, formant2Hz: 980, damping: 18.0, resonance: 1.0, noiseRatio: 0.50, volumeMultiplier: 1.0 },
  coarse_gravel: { baseFreqHz: 320, formant1Hz: 1200, formant2Hz: 2600, damping: 11.0, resonance: 2.2, noiseRatio: 0.75, volumeMultiplier: 1.05 },
  fine_sand: { baseFreqHz: 220, formant1Hz: 900, formant2Hz: 2100, damping: 16.0, resonance: 1.1, noiseRatio: 0.70, volumeMultiplier: 0.85 },
  wet_clay_mud: { baseFreqHz: 110, formant1Hz: 320, formant2Hz: 650, damping: 22.0, resonance: 0.8, noiseRatio: 0.40, volumeMultiplier: 1.0 },
  crisp_snow: { baseFreqHz: 480, formant1Hz: 1800, formant2Hz: 3800, damping: 9.0, resonance: 2.5, noiseRatio: 0.80, volumeMultiplier: 0.95 },
  glacial_ice: { baseFreqHz: 650, formant1Hz: 1450, formant2Hz: 3100, damping: 8.0, resonance: 4.0, noiseRatio: 0.35, volumeMultiplier: 1.0 },
  igneous_stone: { baseFreqHz: 260, formant1Hz: 780, formant2Hz: 1600, damping: 10.0, resonance: 3.0, noiseRatio: 0.40, volumeMultiplier: 1.0 },
  deep_slate_basalt: { baseFreqHz: 180, formant1Hz: 520, formant2Hz: 1250, damping: 12.0, resonance: 3.5, noiseRatio: 0.35, volumeMultiplier: 1.1 },
  sandstone_terracotta: { baseFreqHz: 230, formant1Hz: 680, formant2Hz: 1400, damping: 13.0, resonance: 2.0, noiseRatio: 0.55, volumeMultiplier: 0.95 },
  volcanic_hellstone: { baseFreqHz: 200, formant1Hz: 620, formant2Hz: 1350, damping: 10.0, resonance: 4.5, noiseRatio: 0.45, volumeMultiplier: 1.15 },
  crystalline_quartz: { baseFreqHz: 920, formant1Hz: 2400, formant2Hz: 4800, damping: 6.0, resonance: 6.0, noiseRatio: 0.20, volumeMultiplier: 1.0 },
  obsidian_glassy: { baseFreqHz: 840, formant1Hz: 2100, formant2Hz: 4200, damping: 7.0, resonance: 5.5, noiseRatio: 0.25, volumeMultiplier: 1.05 },
  metallic_iron_copper: { baseFreqHz: 440, formant1Hz: 1320, formant2Hz: 3500, damping: 4.0, resonance: 7.0, noiseRatio: 0.15, volumeMultiplier: 1.1 },
  hardwood_log: { baseFreqHz: 190, formant1Hz: 480, formant2Hz: 1100, damping: 11.0, resonance: 3.0, noiseRatio: 0.30, volumeMultiplier: 1.0 },
  wooden_planks: { baseFreqHz: 240, formant1Hz: 580, formant2Hz: 1300, damping: 9.0, resonance: 3.8, noiseRatio: 0.28, volumeMultiplier: 1.0 },
  bamboo_cane: { baseFreqHz: 380, formant1Hz: 1150, formant2Hz: 2400, damping: 12.0, resonance: 4.2, noiseRatio: 0.40, volumeMultiplier: 0.95 },
  foliage_leaves: { baseFreqHz: 340, formant1Hz: 1200, formant2Hz: 2800, damping: 15.0, resonance: 1.0, noiseRatio: 0.85, volumeMultiplier: 0.8 },
  petrified_bone: { baseFreqHz: 420, formant1Hz: 1050, formant2Hz: 2200, damping: 10.0, resonance: 3.5, noiseRatio: 0.35, volumeMultiplier: 1.0 },
};

export function classifyBlockArchetype(blockId: number): MaterialSoundArchetype {
  const customOverride = customSoundManager.getBlockAcousticOverride(blockId);
  if (customOverride?.archetypeOverride) {
    return customOverride.archetypeOverride;
  }

  const def = BLOCK_DEFS[blockId];
  const name = (def?.name || '').toLowerCase();
  const ident = (def?.identifier || '').toLowerCase();

  if (ident.includes('grass') || name.includes('grass')) {
    if (def?.category === 'Foliage' || ident.includes('short') || ident.includes('tall')) return 'foliage_leaves';
    return 'grass_turf';
  }
  if (ident.includes('leaves') || def?.isTransparentLeaves || def?.isFlora || def?.category === 'Foliage') {
    return 'foliage_leaves';
  }
  if (ident.includes('dirt') || ident.includes('soil') || ident.includes('humus') || ident.includes('peat')) {
    return 'soil_dirt';
  }
  if (ident.includes('gravel') || ident.includes('pebble') || ident.includes('scree') || ident.includes('talus')) {
    return 'coarse_gravel';
  }
  if (ident.includes('sand') && !ident.includes('stone')) {
    return 'fine_sand';
  }
  if (ident.includes('clay') || ident.includes('mud') || ident.includes('silt')) {
    return 'wet_clay_mud';
  }
  if (ident.includes('snow')) {
    return 'crisp_snow';
  }
  if (ident.includes('ice')) {
    return 'glacial_ice';
  }
  if (ident.includes('log') || ident.includes('wood') || ident.includes('trunk')) {
    return 'hardwood_log';
  }
  if (ident.includes('plank') || ident.includes('crafting') || ident.includes('chest') || ident.includes('barrel') || ident.includes('door') || ident.includes('fence')) {
    return 'wooden_planks';
  }
  if (ident.includes('bamboo') || ident.includes('cane') || ident.includes('reed')) {
    return 'bamboo_cane';
  }
  if (ident.includes('bone') || ident.includes('corpse')) {
    return 'petrified_bone';
  }
  if (ident.includes('hell') || ident.includes('magma') || ident.includes('lava') || ident.includes('sulfur') || ident.includes('abyssal') || ident.includes('fumarole')) {
    return 'volcanic_hellstone';
  }
  if (ident.includes('obsidian') || ident.includes('glass')) {
    return 'obsidian_glassy';
  }
  if (ident.includes('quartz') || ident.includes('crystal') || ident.includes('amethyst') || ident.includes('diamond') || ident.includes('emerald')) {
    return 'crystalline_quartz';
  }
  if (ident.includes('iron') || ident.includes('gold') || ident.includes('copper') || ident.includes('chain') || ident.includes('anvil') || ident.includes('hopper')) {
    return 'metallic_iron_copper';
  }
  if (ident.includes('sandstone') || ident.includes('terracotta') || ident.includes('brick')) {
    return 'sandstone_terracotta';
  }
  if (ident.includes('deepslate') || ident.includes('basalt') || ident.includes('tuff') || ident.includes('bedrock')) {
    return 'deep_slate_basalt';
  }
  return 'igneous_stone';
}

export function getBlockAcousticProfile(blockId: number): BlockAcousticProfile {
  const archetype = classifyBlockArchetype(blockId);
  const base = ARCHETYPE_DEFAULTS[archetype];
  const override = customSoundManager.getBlockAcousticOverride(blockId);

  return {
    archetype,
    labelPt: getArchetypeLabelPt(archetype),
    baseFreqHz: (base.baseFreqHz + (override?.pitchOffsetSemitones ? override.pitchOffsetSemitones * 12 : 0)),
    formant1Hz: base.formant1Hz,
    formant2Hz: base.formant2Hz,
    damping: base.damping,
    resonance: base.resonance,
    noiseRatio: base.noiseRatio,
    volumeMultiplier: base.volumeMultiplier * (override?.volumeMultiplier ?? 1.0),
  };
}

export class SoundEngine {
  private static instance: SoundEngine | null = null;
  private static ctx: AudioContext | null = null;
  private static noiseBuffer: AudioBuffer | null = null;
  private static masterGain: GainNode | null = null;
  private static blockGain: GainNode | null = null;
  private static footstepGain: GainNode | null = null;
  private static ambientGain: GainNode | null = null;
  private static ambientLoops: Map<string, { audio: HTMLAudioElement; gain?: GainNode }> = new Map();

  private static readonly STORAGE_KEY = 'storm_core_sound_settings_v1';

  private static settings: SoundSettings = SoundEngine.loadSavedSettings();

  private static loadSavedSettings(): SoundSettings {
    const defaults: SoundSettings = {
      soundEnabled: true,
      masterVolume: 0.85,
      blockSoundsVolume: 0.90,
      footstepsVolume: 0.75,
      ambientVolume: 0.65,
      acousticsPreset: 'studio_natural',
    };
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(SoundEngine.STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            return {
              soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : defaults.soundEnabled,
              masterVolume: typeof parsed.masterVolume === 'number' && !isNaN(parsed.masterVolume) ? Math.max(0, Math.min(1, parsed.masterVolume)) : defaults.masterVolume,
              blockSoundsVolume: typeof parsed.blockSoundsVolume === 'number' && !isNaN(parsed.blockSoundsVolume) ? Math.max(0, Math.min(1, parsed.blockSoundsVolume)) : defaults.blockSoundsVolume,
              footstepsVolume: typeof parsed.footstepsVolume === 'number' && !isNaN(parsed.footstepsVolume) ? Math.max(0, Math.min(1, parsed.footstepsVolume)) : defaults.footstepsVolume,
              ambientVolume: typeof parsed.ambientVolume === 'number' && !isNaN(parsed.ambientVolume) ? Math.max(0, Math.min(1, parsed.ambientVolume)) : defaults.ambientVolume,
              acousticsPreset: typeof parsed.acousticsPreset === 'string' ? (parsed.acousticsPreset as AcousticsPreset) : defaults.acousticsPreset,
            };
          }
        }
      }
    } catch {
      // ignore storage errors
    }
    return defaults;
  }

  private static saveSettings(): void {
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        localStorage.setItem(SoundEngine.STORAGE_KEY, JSON.stringify(SoundEngine.settings));
      }
    } catch {
      // ignore storage errors
    }
  }

  public static getInstance(): SoundEngine {
    if (!SoundEngine.instance) {
      SoundEngine.instance = new SoundEngine();
    }
    return SoundEngine.instance;
  }

  private static initAudio(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!SoundEngine.ctx) {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtxClass) return null;
      try {
        SoundEngine.ctx = new AudioCtxClass();
        SoundEngine.masterGain = SoundEngine.ctx.createGain();
        SoundEngine.blockGain = SoundEngine.ctx.createGain();
        SoundEngine.footstepGain = SoundEngine.ctx.createGain();
        SoundEngine.ambientGain = SoundEngine.ctx.createGain();

        SoundEngine.blockGain.connect(SoundEngine.masterGain);
        SoundEngine.footstepGain.connect(SoundEngine.masterGain);
        SoundEngine.ambientGain.connect(SoundEngine.masterGain);
        SoundEngine.masterGain.connect(SoundEngine.ctx.destination);

        SoundEngine.applyGainSettings();

        // Create 2-second white noise buffer for procedural Foley synthesizers
        const sampleRate = SoundEngine.ctx.sampleRate;
        SoundEngine.noiseBuffer = SoundEngine.ctx.createBuffer(1, sampleRate * 2, sampleRate);
        const data = SoundEngine.noiseBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      } catch (err) {
        console.warn('SoundEngine: Failed to create AudioContext', err);
      }
    }
    if (SoundEngine.ctx && SoundEngine.ctx.state === 'suspended') {
      SoundEngine.ctx.resume().catch(() => {});
    }
    return SoundEngine.ctx;
  }

  private static applyGainSettings(): void {
    if (!SoundEngine.masterGain || !SoundEngine.blockGain || !SoundEngine.footstepGain || !SoundEngine.ambientGain) return;
    const s = SoundEngine.settings;
    const master = s.soundEnabled ? s.masterVolume : 0;
    SoundEngine.masterGain.gain.setValueAtTime(master, SoundEngine.ctx?.currentTime || 0);
    SoundEngine.blockGain.gain.setValueAtTime(s.blockSoundsVolume, SoundEngine.ctx?.currentTime || 0);
    SoundEngine.footstepGain.gain.setValueAtTime(s.footstepsVolume, SoundEngine.ctx?.currentTime || 0);
    SoundEngine.ambientGain.gain.setValueAtTime(s.ambientVolume, SoundEngine.ctx?.currentTime || 0);
  }

  public static getSettings(): SoundSettings {
    return { ...SoundEngine.settings };
  }

  public static updateSettings(newSettings: Partial<SoundSettings>): void {
    SoundEngine.settings = { ...SoundEngine.settings, ...newSettings };
    SoundEngine.applyGainSettings();
    SoundEngine.saveSettings();
  }

  public static setReverbPreset(preset: AcousticsPreset): void {
    SoundEngine.settings.acousticsPreset = preset;
    SoundEngine.saveSettings();
  }

  public static setCustomArchetypeSoundUrl(_archetype: MaterialSoundArchetype, _action: BlockSoundAction, _url: string): void {
    // Registered via CustomSoundManager
  }

  public static clearAllCustomSoundUrls(): void {
    customSoundManager.clearAll();
  }

  public static resetToDefaults(): void {
    SoundEngine.settings = {
      soundEnabled: true,
      masterVolume: 0.85,
      blockSoundsVolume: 0.90,
      footstepsVolume: 0.75,
      ambientVolume: 0.65,
      acousticsPreset: 'studio_natural',
    };
    SoundEngine.applyGainSettings();
    SoundEngine.saveSettings();
  }

  public static invalidateBlockCache(_blockId?: number): void {
    // Invalidate any runtime lookup caches if needed
  }

  public static isArchetypeOverridden(blockId: number): boolean {
    return !!customSoundManager.getBlockAcousticOverride(blockId)?.archetypeOverride;
  }

  public static overrideBlockArchetype(blockId: number, archetype: MaterialSoundArchetype): void {
    customSoundManager.setBlockAcousticOverride(blockId, { archetypeOverride: archetype });
  }

  public static removeBlockArchetypeOverride(blockId: number): void {
    customSoundManager.resetBlockAll(blockId);
  }

  // Plays a procedural synthesized or custom audio transient
  private static synthesizeFoley(
    profile: BlockAcousticProfile,
    action: BlockSoundAction,
    gainDest: GainNode,
    volumeScale: number = 1.0
  ): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;

    const t = ctx.currentTime;
    const dur = action === 'break' ? 0.22 : action === 'place' ? 0.14 : action === 'hit' ? 0.09 : 0.11;
    const effectiveVol = Math.max(0, Math.min(2.0, profile.volumeMultiplier * volumeScale));

    // 1. Noise Generator (Friction/Transient)
    if (SoundEngine.noiseBuffer && profile.noiseRatio > 0.05) {
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = SoundEngine.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(profile.formant1Hz, t);
      filter.Q.setValueAtTime(profile.resonance, t);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(profile.noiseRatio * effectiveVol, t);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      noiseSource.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(gainDest);

      noiseSource.start(t);
      noiseSource.stop(t + dur);
    }

    // 2. Resonant Body Oscillator (Tonal Impact)
    if (profile.noiseRatio < 0.95) {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      const oscFilter = ctx.createBiquadFilter();

      osc.type = action === 'break' ? 'sawtooth' : 'triangle';
      const f0 = Math.max(40, profile.baseFreqHz * (action === 'step' ? 0.95 : action === 'break' ? 1.15 : 1.0));
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, f0 * 0.45), t + dur);

      oscFilter.type = 'lowpass';
      oscFilter.frequency.setValueAtTime(profile.formant2Hz, t);

      const tonalVol = (1.0 - profile.noiseRatio * 0.5) * effectiveVol * 0.75;
      oscGain.gain.setValueAtTime(tonalVol, t);
      oscGain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(oscFilter);
      oscFilter.connect(oscGain);
      oscGain.connect(gainDest);

      osc.start(t);
      osc.stop(t + dur);
    }
  }

  private static playAudioDataUrl(url: string, volume: number = 1.0, pitchRate: number = 1.0): void {
    if (!SoundEngine.settings.soundEnabled) return;
    try {
      const audio = new Audio(url);
      audio.volume = Math.max(0, Math.min(1.0, volume * SoundEngine.settings.masterVolume));
      if (pitchRate !== 1.0 && typeof audio.playbackRate !== 'undefined') {
        audio.playbackRate = Math.max(0.25, Math.min(3.0, pitchRate));
      }
      audio.play().catch(() => {});
    } catch {}
  }

  public static playMaterialSound(archetype: MaterialSoundArchetype, action: BlockSoundAction, volume: number = 1.0): void {
    const base = ARCHETYPE_DEFAULTS[archetype];
    const profile: BlockAcousticProfile = {
      archetype,
      labelPt: getArchetypeLabelPt(archetype),
      ...base,
    };
    if (SoundEngine.blockGain) {
      SoundEngine.synthesizeFoley(profile, action, SoundEngine.blockGain, volume);
    }
  }

  public static playSynthesizedStep(_profile: BlockAcousticProfile, _volume: number = 1.0): void {
    // Footstep sound effects disabled
  }

  public static playSynthesizedHit(profile: BlockAcousticProfile, volume: number = 1.0): void {
    if (SoundEngine.blockGain) SoundEngine.synthesizeFoley(profile, 'hit', SoundEngine.blockGain, volume);
  }

  public static playSynthesizedBreak(profile: BlockAcousticProfile, volume: number = 1.0): void {
    if (SoundEngine.blockGain) SoundEngine.synthesizeFoley(profile, 'break', SoundEngine.blockGain, volume);
  }

  public static playSynthesizedPlace(profile: BlockAcousticProfile, volume: number = 1.0): void {
    if (SoundEngine.blockGain) SoundEngine.synthesizeFoley(profile, 'place', SoundEngine.blockGain, volume);
  }

  public static previewBlockAction(blockId: number, action: BlockSoundAction): any {
    const custom = customSoundManager.getBlockCustomEntry(blockId, action);
    if (custom?.dataBase64) {
      SoundEngine.playAudioDataUrl(custom.dataBase64, 1.0);
      return { isCustom: true, title: `Som Personalizado (#${blockId} - ${action})` };
    }
    const profile = getBlockAcousticProfile(blockId);
    if (SoundEngine.blockGain) {
      SoundEngine.synthesizeFoley(profile, action, SoundEngine.blockGain, 1.0);
    }
    return { isCustom: false, title: `Foley Físico: ${profile.labelPt}` };
  }

  public static previewGameEvent(eventId: GameSoundEventId): any {
    const custom = customSoundManager.getEventCustomEntry(eventId);
    if (custom?.dataBase64) {
      SoundEngine.playAudioDataUrl(custom.dataBase64, 1.0);
      return { isCustom: true, title: `Evento Custom: ${eventId}` };
    }
    // Check if a built-in sound exists in sounds/
    const baseUrl = import.meta.env.BASE_URL || './';
    const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
    const builtInPath = `${normalizedBase}sounds/${eventId}.wav`;
    SoundEngine.playAudioDataUrl(builtInPath, 1.0);
    return { isCustom: false, title: `Evento Original: ${eventId}` };
  }

  public static playBlockBreakSound(blockId: number, volume: number = 1.0): void {
    const custom = customSoundManager.getBlockCustomEntry(blockId, 'break');
    if (custom?.dataBase64) {
      SoundEngine.playAudioDataUrl(custom.dataBase64, volume * SoundEngine.settings.blockSoundsVolume);
      return;
    }
    const profile = getBlockAcousticProfile(blockId);
    if (SoundEngine.blockGain) {
      SoundEngine.synthesizeFoley(profile, 'break', SoundEngine.blockGain, volume);
    }
  }

  public static playBlockStepSound(
    _groundBlk: number,
    _footBlk?: number,
    _isSprinting?: boolean,
    _isCrouching?: boolean
  ): void {
    // Footstep sound effects disabled
  }

  public static playBlockPlaceSound(blockId: number, volume: number = 1.0): void {
    const custom = customSoundManager.getBlockCustomEntry(blockId, 'place');
    if (custom?.dataBase64) {
      SoundEngine.playAudioDataUrl(custom.dataBase64, volume * SoundEngine.settings.blockSoundsVolume);
      return;
    }
    const profile = getBlockAcousticProfile(blockId);
    if (SoundEngine.blockGain) {
      SoundEngine.synthesizeFoley(profile, 'place', SoundEngine.blockGain, volume);
    }
  }

  public static playBlockHitSound(blockId: number, volume: number = 1.0): void {
    const custom = customSoundManager.getBlockCustomEntry(blockId, 'hit');
    if (custom?.dataBase64) {
      SoundEngine.playAudioDataUrl(custom.dataBase64, volume * SoundEngine.settings.blockSoundsVolume);
      return;
    }
    const profile = getBlockAcousticProfile(blockId);
    if (SoundEngine.blockGain) {
      SoundEngine.synthesizeFoley(profile, 'hit', SoundEngine.blockGain, volume);
    }
  }

  public static playBlockMineHitSound(blockId: number, progress: number = 0.5): void {
    const profile = getBlockAcousticProfile(blockId);
    const vol = 0.7 + progress * 0.4;
    SoundEngine.playBlockHitSound(blockId, vol);
  }

  public static playBlockJumpSound(blockId: number): void {
    const custom = customSoundManager.getEventCustomEntry('player_jump');
    if (custom?.dataBase64) {
      SoundEngine.playAudioDataUrl(custom.dataBase64, SoundEngine.settings.footstepsVolume);
      return;
    }
    const profile = getBlockAcousticProfile(blockId);
    if (SoundEngine.footstepGain) {
      SoundEngine.synthesizeFoley(profile, 'step', SoundEngine.footstepGain, 1.3);
    }
  }

  public static playBlockLandSound(blockId: number, speed: number = 1.0): void {
    const custom = customSoundManager.getEventCustomEntry('player_land_heavy');
    if (custom?.dataBase64) {
      SoundEngine.playAudioDataUrl(custom.dataBase64, Math.min(1.5, speed) * SoundEngine.settings.footstepsVolume);
      return;
    }
    const profile = getBlockAcousticProfile(blockId);
    if (SoundEngine.footstepGain) {
      SoundEngine.synthesizeFoley(profile, 'step', SoundEngine.footstepGain, Math.min(1.6, speed * 1.3));
    }
  }

  public static playHorseWhinnySound(volume: number = 0.75, _panic: boolean = false): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(450, t);
    osc.frequency.linearRampToValueAtTime(780, t + 0.15);
    osc.frequency.linearRampToValueAtTime(320, t + 0.45);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(volume * 0.4, t + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    osc.connect(gain);
    gain.connect(SoundEngine.masterGain || ctx.destination);
    osc.start(t);
    osc.stop(t + 0.45);
  }

  public static playHorseHoofStep(volume: number = 0.85, _gallop: boolean = false): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.08);
    gain.gain.setValueAtTime(volume * 0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    osc.connect(gain);
    gain.connect(SoundEngine.footstepGain || ctx.destination);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  public static playPortalTeleportSound(): void {
    SoundEngine.previewGameEvent('portal_teleport');
  }

  public static playExplosionSound(): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    if (SoundEngine.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = SoundEngine.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(400, t);
      filter.frequency.exponentialRampToValueAtTime(80, t + 0.8);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(1.2 * SoundEngine.settings.masterVolume, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(SoundEngine.masterGain || ctx.destination);
      src.start(t);
      src.stop(t + 0.9);
    }
  }

  public static playEatSound(_blockId?: number): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, t);
    osc.frequency.exponentialRampToValueAtTime(160, t + 0.1);
    gain.gain.setValueAtTime(0.4 * SoundEngine.settings.masterVolume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    osc.connect(gain);
    gain.connect(SoundEngine.masterGain || ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  public static playPortalActivateSound(): void {
    SoundEngine.previewGameEvent('portal_activate');
  }

  public static playWaterSplash(volume: number = 0.5): void {
    const custom = customSoundManager.getEventCustomEntry('water_splash');
    if (custom?.dataBase64) {
      SoundEngine.playAudioDataUrl(custom.dataBase64, volume * SoundEngine.settings.blockSoundsVolume);
      return;
    }
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    // Minnaert bubble bubble-oscillator effect
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(180, t + 0.25);
    gain.gain.setValueAtTime(volume * 0.6 * SoundEngine.settings.blockSoundsVolume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    osc.connect(gain);
    gain.connect(SoundEngine.blockGain || ctx.destination);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  public static playLavaPop(volume: number = 0.6): void {
    SoundEngine.previewGameEvent('lava_pop');
  }

  public static playBloodPuddleSplash(volume: number = 0.8): void {
    SoundEngine.previewGameEvent('blood_puddle_squelch');
  }

  public static playPlayerDamageSound(dmgType: string = 'hit'): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = dmgType === 'fall' ? 'sawtooth' : 'triangle';
    const startF = dmgType === 'fall' ? 120 : dmgType === 'fire' ? 380 : 220;
    osc.frequency.setValueAtTime(startF, t);
    osc.frequency.exponentialRampToValueAtTime(startF * 0.5, t + 0.18);
    gain.gain.setValueAtTime(0.7 * SoundEngine.settings.masterVolume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(gain);
    gain.connect(SoundEngine.masterGain || ctx.destination);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  public static playUiClickSound(pitch: number = 1.0): void {
    const custom = customSoundManager.getEventCustomEntry('ui_click');
    if (custom?.dataBase64) {
      SoundEngine.playAudioDataUrl(custom.dataBase64, 0.4 * SoundEngine.settings.masterVolume, pitch);
      return;
    }
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const baseFreq = 880 * Math.max(0.4, Math.min(2.5, pitch));
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.8, t + 0.04);
    gain.gain.setValueAtTime(0.25 * SoundEngine.settings.masterVolume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    osc.connect(gain);
    gain.connect(SoundEngine.masterGain || ctx.destination);
    osc.start(t);
    osc.stop(t + 0.04);
  }

  public static playItemTossSound(_blockId?: number): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(540, t + 0.08);
    gain.gain.setValueAtTime(0.25 * SoundEngine.settings.masterVolume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    osc.connect(gain);
    gain.connect(SoundEngine.masterGain || ctx.destination);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  /**
   * Procedural Sword Draw / Unsheathe Sound
   * Synthesizes metallic friction scraping against the leather throat followed by a crisp resonant blade ring.
   */
  public static playSwordUnsheatheSound(volume: number = 0.85): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    // 1. Steel blade scrape friction (filtered noise sweep)
    const bufferSize = ctx.sampleRate * 0.45;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(1400, t);
    bpf.frequency.exponentialRampToValueAtTime(3800, t + 0.35);
    bpf.Q.setValueAtTime(4.2, t);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, t);
    noiseGain.gain.linearRampToValueAtTime(0.24 * masterVol, t + 0.06);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);

    noise.connect(bpf);
    bpf.connect(noiseGain);
    noiseGain.connect(SoundEngine.masterGain || ctx.destination);
    noise.start(t);
    noise.stop(t + 0.45);

    // 2. Clear metallic ringing harmonic (chime resonance)
    const ringOsc = ctx.createOscillator();
    const ringGain = ctx.createGain();
    ringOsc.type = 'sine';
    ringOsc.frequency.setValueAtTime(2150, t + 0.12);
    ringOsc.frequency.exponentialRampToValueAtTime(2280, t + 0.28);
    ringOsc.frequency.exponentialRampToValueAtTime(2180, t + 0.85);

    ringGain.gain.setValueAtTime(0.0001, t);
    ringGain.gain.setValueAtTime(0.0001, t + 0.12);
    ringGain.gain.linearRampToValueAtTime(0.28 * masterVol, t + 0.18);
    ringGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);

    ringOsc.connect(ringGain);
    ringGain.connect(SoundEngine.masterGain || ctx.destination);
    ringOsc.start(t + 0.12);
    ringOsc.stop(t + 0.85);
  }

  /**
   * Procedural Sword Flourish / Blade Snap Sound
   * Synthesizes an airy metallic whoosh followed by high blade ring when turning the sword forward into ready stance.
   */
  public static playSwordFlourishSound(volume: number = 0.80): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    // 1. Blade air whoosh (swept noise)
    const bufferSize = ctx.sampleRate * 0.22;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(650, t);
    bpf.frequency.exponentialRampToValueAtTime(1750, t + 0.12);
    bpf.Q.setValueAtTime(3.8, t);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, t);
    noiseGain.gain.linearRampToValueAtTime(0.22 * masterVol, t + 0.04);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

    noise.connect(bpf);
    bpf.connect(noiseGain);
    noiseGain.connect(SoundEngine.masterGain || ctx.destination);
    noise.start(t);
    noise.stop(t + 0.22);

    // 2. High blade harmonic ping
    const pingOsc = ctx.createOscillator();
    const pingGain = ctx.createGain();
    pingOsc.type = 'sine';
    pingOsc.frequency.setValueAtTime(2450, t + 0.05);
    pingOsc.frequency.exponentialRampToValueAtTime(2380, t + 0.40);

    pingGain.gain.setValueAtTime(0.0001, t);
    pingGain.gain.setValueAtTime(0.0001, t + 0.05);
    pingGain.gain.linearRampToValueAtTime(0.20 * masterVol, t + 0.09);
    pingGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);

    pingOsc.connect(pingGain);
    pingGain.connect(SoundEngine.masterGain || ctx.destination);
    pingOsc.start(t + 0.05);
    pingOsc.stop(t + 0.45);
  }

  /**
   * Procedural Sword Sheathe Sound
   * Synthesizes a smooth descending leather-throat slide followed by a crisp metallic crossguard lock click.
   */
  public static playSwordSheatheSound(volume: number = 0.78): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    // 1. Soft descending blade-in-scabbard friction slide
    const slideDur = 0.34;
    const bufferSize = Math.floor(ctx.sampleRate * slideDur);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(2400, t);
    bpf.frequency.exponentialRampToValueAtTime(750, t + slideDur);
    bpf.Q.setValueAtTime(3.2, t);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, t);
    noiseGain.gain.linearRampToValueAtTime(0.18 * masterVol, t + 0.05);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + slideDur);

    noise.connect(bpf);
    bpf.connect(noiseGain);
    noiseGain.connect(SoundEngine.masterGain || ctx.destination);
    noise.start(t);
    noise.stop(t + slideDur);

    // 2. Final crossguard lock clack at the end of the slide
    const clickTime = t + 0.30;
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(860, clickTime);
    clickOsc.frequency.exponentialRampToValueAtTime(240, clickTime + 0.06);

    clickGain.gain.setValueAtTime(0.0001, t);
    clickGain.gain.setValueAtTime(0.0001, clickTime);
    clickGain.gain.linearRampToValueAtTime(0.28 * masterVol, clickTime + 0.006);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, clickTime + 0.075);

    clickOsc.connect(clickGain);
    clickGain.connect(SoundEngine.masterGain || ctx.destination);
    clickOsc.start(clickTime);
    clickOsc.stop(clickTime + 0.08);
  }

  /**
   * Procedural Pickaxe Unhook Sound
   * Leather ring friction slide + short wooden shaft & iron head lift clink.
   */
  public static playPickaxeUnhookSound(volume: number = 0.75): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    const dur = 0.20;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(900, t);
    bpf.frequency.exponentialRampToValueAtTime(1750, t + dur);
    bpf.Q.setValueAtTime(3.0, t);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, t);
    noiseGain.gain.linearRampToValueAtTime(0.18 * masterVol, t + 0.04);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(bpf);
    bpf.connect(noiseGain);
    noiseGain.connect(SoundEngine.masterGain || ctx.destination);
    noise.start(t);
    noise.stop(t + dur);

    const clinkOsc = ctx.createOscillator();
    const clinkGain = ctx.createGain();
    clinkOsc.type = 'triangle';
    clinkOsc.frequency.setValueAtTime(640, t + 0.05);
    clinkOsc.frequency.exponentialRampToValueAtTime(1120, t + 0.13);
    clinkGain.gain.setValueAtTime(0.0001, t);
    clinkGain.gain.setValueAtTime(0.0001, t + 0.05);
    clinkGain.gain.linearRampToValueAtTime(0.16 * masterVol, t + 0.06);
    clinkGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    clinkOsc.connect(clinkGain);
    clinkGain.connect(SoundEngine.masterGain || ctx.destination);
    clinkOsc.start(t + 0.05);
    clinkOsc.stop(t + 0.17);
  }

  /**
   * Procedural Pickaxe Holster / Fit Sound
   * Descending shaft slide into leather ring followed by a crisp iron collar seat thud.
   */
  public static playPickaxeHolsterSound(volume: number = 0.75): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    const dur = 0.24;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(1400, t);
    bpf.frequency.exponentialRampToValueAtTime(520, t + dur);
    bpf.Q.setValueAtTime(2.6, t);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, t);
    noiseGain.gain.linearRampToValueAtTime(0.16 * masterVol, t + 0.04);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(bpf);
    bpf.connect(noiseGain);
    noiseGain.connect(SoundEngine.masterGain || ctx.destination);
    noise.start(t);
    noise.stop(t + dur);

    const seatTime = t + 0.18;
    const seatOsc = ctx.createOscillator();
    const seatGain = ctx.createGain();
    seatOsc.type = 'triangle';
    seatOsc.frequency.setValueAtTime(420, seatTime);
    seatOsc.frequency.exponentialRampToValueAtTime(160, seatTime + 0.07);
    seatGain.gain.setValueAtTime(0.0001, t);
    seatGain.gain.setValueAtTime(0.0001, seatTime);
    seatGain.gain.linearRampToValueAtTime(0.26 * masterVol, seatTime + 0.008);
    seatGain.gain.exponentialRampToValueAtTime(0.0001, seatTime + 0.085);
    seatOsc.connect(seatGain);
    seatGain.connect(SoundEngine.masterGain || ctx.destination);
    seatOsc.start(seatTime);
    seatOsc.stop(seatTime + 0.09);
  }

  /**
   * Procedural Sword Combat Slash Sound (per-combo weight & velocity profile)
   */
  public static playSwordSlashSound(comboIndex: 0 | 1 | 2 = 0, volume: number = 0.72): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    const isHeavy = comboIndex === 2;
    const isRising = comboIndex === 1;
    const dur = isHeavy ? 0.25 : 0.17;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    const startFreq = isHeavy ? 520 : isRising ? 760 : 880;
    const peakFreq = isHeavy ? 1850 : isRising ? 2450 : 2700;
    const endFreq = isHeavy ? 380 : 620;
    bpf.frequency.setValueAtTime(startFreq, t);
    bpf.frequency.exponentialRampToValueAtTime(peakFreq, t + dur * 0.36);
    bpf.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    bpf.Q.setValueAtTime(isHeavy ? 1.8 : 2.3, t);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, t);
    nGain.gain.linearRampToValueAtTime((isHeavy ? 0.34 : 0.26) * masterVol, t + dur * 0.28);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(bpf);
    bpf.connect(nGain);
    nGain.connect(SoundEngine.masterGain || ctx.destination);
    noise.start(t);
    noise.stop(t + dur);

    // Subtle steel blade air-whistle harmonic
    const bladeOsc = ctx.createOscillator();
    const bladeGain = ctx.createGain();
    bladeOsc.type = 'triangle';
    bladeOsc.frequency.setValueAtTime(isHeavy ? 260 : isRising ? 340 : 390, t);
    bladeOsc.frequency.exponentialRampToValueAtTime(isHeavy ? 110 : 185, t + dur * 0.85);
    bladeGain.gain.setValueAtTime(0.0001, t);
    bladeGain.gain.linearRampToValueAtTime((isHeavy ? 0.14 : 0.08) * masterVol, t + dur * 0.22);
    bladeGain.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.88);
    bladeOsc.connect(bladeGain);
    bladeGain.connect(SoundEngine.masterGain || ctx.destination);
    bladeOsc.start(t);
    bladeOsc.stop(t + dur * 0.9);
  }

  /**
   * Procedural Axe Unhook Sound
   * Firm leather strap release snap + heavy iron/wood upward pull.
   */
  public static playAxeUnhookSound(volume: number = 0.78): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    const latchOsc = ctx.createOscillator();
    const latchGain = ctx.createGain();
    latchOsc.type = 'triangle';
    latchOsc.frequency.setValueAtTime(520, t);
    latchOsc.frequency.exponentialRampToValueAtTime(190, t + 0.055);
    latchGain.gain.setValueAtTime(0.0001, t);
    latchGain.gain.linearRampToValueAtTime(0.24 * masterVol, t + 0.006);
    latchGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
    latchOsc.connect(latchGain);
    latchGain.connect(SoundEngine.masterGain || ctx.destination);
    latchOsc.start(t);
    latchOsc.stop(t + 0.07);

    const dur = 0.24;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(650, t + 0.02);
    bpf.frequency.exponentialRampToValueAtTime(1450, t + dur);
    bpf.Q.setValueAtTime(2.8, t);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, t);
    noiseGain.gain.linearRampToValueAtTime(0.20 * masterVol, t + 0.06);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(bpf);
    bpf.connect(noiseGain);
    noiseGain.connect(SoundEngine.masterGain || ctx.destination);
    noise.start(t + 0.02);
    noise.stop(t + dur);
  }

  /**
   * Procedural Axe Holster / Back Latch Sound
   * Descending leather cradle slide + solid locking click behind shoulder.
   */
  public static playAxeHolsterSound(volume: number = 0.78): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    const dur = 0.26;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(1250, t);
    bpf.frequency.exponentialRampToValueAtTime(440, t + dur);
    bpf.Q.setValueAtTime(2.5, t);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, t);
    noiseGain.gain.linearRampToValueAtTime(0.18 * masterVol, t + 0.05);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(bpf);
    bpf.connect(noiseGain);
    noiseGain.connect(SoundEngine.masterGain || ctx.destination);
    noise.start(t);
    noise.stop(t + dur);

    const seatTime = t + 0.20;
    const seatOsc = ctx.createOscillator();
    const seatGain = ctx.createGain();
    seatOsc.type = 'triangle';
    seatOsc.frequency.setValueAtTime(360, seatTime);
    seatOsc.frequency.exponentialRampToValueAtTime(135, seatTime + 0.08);
    seatGain.gain.setValueAtTime(0.0001, t);
    seatGain.gain.setValueAtTime(0.0001, seatTime);
    seatGain.gain.linearRampToValueAtTime(0.28 * masterVol, seatTime + 0.008);
    seatGain.gain.exponentialRampToValueAtTime(0.0001, seatTime + 0.095);
    seatOsc.connect(seatGain);
    seatGain.connect(SoundEngine.masterGain || ctx.destination);
    seatOsc.start(seatTime);
    seatOsc.stop(seatTime + 0.10);
  }

  /**
   * Procedural Shovel Unhook Sound
   */
  public static playShovelUnhookSound(volume: number = 0.75): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    const latchOsc = ctx.createOscillator();
    const latchGain = ctx.createGain();
    latchOsc.type = 'sine';
    latchOsc.frequency.setValueAtTime(680, t);
    latchOsc.frequency.exponentialRampToValueAtTime(280, t + 0.045);
    latchGain.gain.setValueAtTime(0.0001, t);
    latchGain.gain.linearRampToValueAtTime(0.18 * masterVol, t + 0.005);
    latchGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    latchOsc.connect(latchGain);
    latchGain.connect(SoundEngine.masterGain || ctx.destination);
    latchOsc.start(t);
    latchOsc.stop(t + 0.06);

    const dur = 0.22;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(820, t + 0.02);
    bpf.frequency.exponentialRampToValueAtTime(1700, t + dur);
    bpf.Q.setValueAtTime(3.1, t);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, t);
    noiseGain.gain.linearRampToValueAtTime(0.17 * masterVol, t + 0.05);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(bpf);
    bpf.connect(noiseGain);
    noiseGain.connect(SoundEngine.masterGain || ctx.destination);
    noise.start(t + 0.02);
    noise.stop(t + dur);
  }

  /**
   * Procedural Shovel Holster / Back Seat Sound
   */
  public static playShovelHolsterSound(volume: number = 0.75): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    const dur = 0.24;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(1450, t);
    bpf.frequency.exponentialRampToValueAtTime(500, t + dur);
    bpf.Q.setValueAtTime(2.7, t);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, t);
    noiseGain.gain.linearRampToValueAtTime(0.16 * masterVol, t + 0.04);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(bpf);
    bpf.connect(noiseGain);
    noiseGain.connect(SoundEngine.masterGain || ctx.destination);
    noise.start(t);
    noise.stop(t + dur);

    const seatTime = t + 0.18;
    const seatOsc = ctx.createOscillator();
    const seatGain = ctx.createGain();
    seatOsc.type = 'triangle';
    seatOsc.frequency.setValueAtTime(480, seatTime);
    seatOsc.frequency.exponentialRampToValueAtTime(185, seatTime + 0.065);
    seatGain.gain.setValueAtTime(0.0001, t);
    seatGain.gain.setValueAtTime(0.0001, seatTime);
    seatGain.gain.linearRampToValueAtTime(0.24 * masterVol, seatTime + 0.007);
    seatGain.gain.exponentialRampToValueAtTime(0.0001, seatTime + 0.08);
    seatOsc.connect(seatGain);
    seatGain.connect(SoundEngine.masterGain || ctx.destination);
    seatOsc.start(seatTime);
    seatOsc.stop(seatTime + 0.085);
  }

  /**
   * Procedural Sword Hit / Impact Sound
   * Combines crisp steel bite, resonant blade ring, and weighted strike impact.
   */
  public static playSwordHitImpactSound(heavy: boolean = false, volume: number = 0.78): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    // 1. Weighted low impact thud
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(heavy ? 185 : 225, t);
    bodyOsc.frequency.exponentialRampToValueAtTime(heavy ? 52 : 68, t + (heavy ? 0.13 : 0.095));
    bodyGain.gain.setValueAtTime(0.0001, t);
    bodyGain.gain.linearRampToValueAtTime((heavy ? 0.36 : 0.28) * masterVol, t + 0.005);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.15 : 0.11));
    bodyOsc.connect(bodyGain);
    bodyGain.connect(SoundEngine.masterGain || ctx.destination);
    bodyOsc.start(t);
    bodyOsc.stop(t + 0.16);

    // 2. Crisp metallic bite transient
    const dur = heavy ? 0.14 : 0.10;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(heavy ? 2400 : 3000, t);
    bpf.frequency.exponentialRampToValueAtTime(850, t + dur);
    bpf.Q.setValueAtTime(2.2, t);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, t);
    nGain.gain.linearRampToValueAtTime((heavy ? 0.26 : 0.21) * masterVol, t + 0.004);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    noise.connect(bpf);
    bpf.connect(nGain);
    nGain.connect(SoundEngine.masterGain || ctx.destination);
    noise.start(t);
    noise.stop(t + dur);

    // 3. Resonant steel harmonic ring
    const ringOsc = ctx.createOscillator();
    const ringGain = ctx.createGain();
    ringOsc.type = 'sine';
    ringOsc.frequency.setValueAtTime(heavy ? 920 : 1220, t);
    ringOsc.frequency.exponentialRampToValueAtTime(heavy ? 760 : 1040, t + 0.18);
    ringGain.gain.setValueAtTime(0.0001, t);
    ringGain.gain.linearRampToValueAtTime((heavy ? 0.11 : 0.085) * masterVol, t + 0.004);
    ringGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
    ringOsc.connect(ringGain);
    ringGain.connect(SoundEngine.masterGain || ctx.destination);
    ringOsc.start(t);
    ringOsc.stop(t + 0.20);
  }

  /**
   * Procedural Freestyle Boxing / Street-Brawler Punch Air Whoosh
   */
  public static playUnarmedPunchWhooshSound(comboIndex: 0 | 1 | 2 | 3 = 0, volume: number = 0.72): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    const isHeavy = comboIndex === 1 || comboIndex === 2 || comboIndex === 3;
    const dur = comboIndex === 3 ? 0.20 : comboIndex === 0 ? 0.12 : 0.16;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    const startFreq = comboIndex === 0 ? 780 : comboIndex === 2 ? 420 : 500;
    const peakFreq = comboIndex === 0 ? 1850 : comboIndex === 3 ? 1620 : 1480;
    bpf.frequency.setValueAtTime(startFreq, t);
    bpf.frequency.exponentialRampToValueAtTime(peakFreq, t + dur * 0.42);
    bpf.frequency.exponentialRampToValueAtTime(280, t + dur);
    bpf.Q.setValueAtTime(isHeavy ? 1.55 : 2.1, t);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, t);
    nGain.gain.linearRampToValueAtTime((isHeavy ? 0.24 : 0.18) * masterVol, t + 0.025);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(bpf);
    bpf.connect(nGain);
    nGain.connect(SoundEngine.masterGain || ctx.destination);
    noise.start(t);
    noise.stop(t + dur);

    // Subtle shoulder/sleeve snap transient
    const snapOsc = ctx.createOscillator();
    const snapGain = ctx.createGain();
    snapOsc.type = 'sine';
    snapOsc.frequency.setValueAtTime(comboIndex === 0 ? 190 : 140, t + 0.01);
    snapOsc.frequency.exponentialRampToValueAtTime(52, t + 0.075);
    snapGain.gain.setValueAtTime(0.0001, t);
    snapGain.gain.linearRampToValueAtTime((isHeavy ? 0.13 : 0.08) * masterVol, t + 0.015);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    snapOsc.connect(snapGain);
    snapGain.connect(SoundEngine.masterGain || ctx.destination);
    snapOsc.start(t + 0.01);
    snapOsc.stop(t + 0.085);
  }

  /**
   * Procedural Bare-Knuckle / Boxing Punch Impact Thud
   */
  public static playUnarmedPunchImpactSound(heavy: boolean = false, volume: number = 0.80): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    // Deep body/chin thump
    const thumpOsc = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thumpOsc.type = 'triangle';
    thumpOsc.frequency.setValueAtTime(heavy ? 155 : 185, t);
    thumpOsc.frequency.exponentialRampToValueAtTime(heavy ? 38 : 48, t + (heavy ? 0.14 : 0.10));
    thumpGain.gain.setValueAtTime(0.0001, t);
    thumpGain.gain.linearRampToValueAtTime((heavy ? 0.42 : 0.34) * masterVol, t + 0.004);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.16 : 0.12));
    thumpOsc.connect(thumpGain);
    thumpGain.connect(SoundEngine.masterGain || ctx.destination);
    thumpOsc.start(t);
    thumpOsc.stop(t + 0.17);

    // Crisp leather/knuckle smack noise transient
    const dur = heavy ? 0.095 : 0.07;
    const bufLen = Math.floor(ctx.sampleRate * dur);
    const nBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = nBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) ch[i] = Math.random() * 2 - 1;
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = nBuf;
    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(heavy ? 1150 : 1480, t);
    bpf.frequency.exponentialRampToValueAtTime(340, t + dur);
    bpf.Q.setValueAtTime(1.5, t);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, t);
    nGain.gain.linearRampToValueAtTime((heavy ? 0.28 : 0.22) * masterVol, t + 0.003);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    nSrc.connect(bpf);
    bpf.connect(nGain);
    nGain.connect(SoundEngine.masterGain || ctx.destination);
    nSrc.start(t);
    nSrc.stop(t + dur + 0.01);
  }

  /**
   * Procedural Dodge & Omnidirectional Roll Sound
   * Dash whoosh + leather gear shift + tumble thud for rolls.
   */
  public static playDodgeSound(
    dodgeType: 'left' | 'right' | 'back' | 'front' | 'roll_front' | 'roll_back' | 'roll_left' | 'roll_right',
    volume: number = 0.78
  ): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;
    const isRoll =
      dodgeType === 'roll_front' ||
      dodgeType === 'roll_back' ||
      dodgeType === 'roll_left' ||
      dodgeType === 'roll_right';

    // Air / cloth burst whoosh
    const dur = isRoll ? 0.42 : 0.26;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    const startFreq =
      dodgeType === 'front'
        ? 1040
        : dodgeType === 'back'
        ? 640
        : isRoll
        ? 700
        : 840;
    const midFreq =
      dodgeType === 'front'
        ? 2050
        : dodgeType === 'back'
        ? 1120
        : isRoll
        ? 1420
        : 1580;
    bpf.frequency.setValueAtTime(startFreq, t);
    bpf.frequency.exponentialRampToValueAtTime(midFreq, t + dur * 0.35);
    bpf.frequency.exponentialRampToValueAtTime(340, t + dur);
    bpf.Q.setValueAtTime(isRoll ? 1.8 : 2.3, t);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, t);
    nGain.gain.linearRampToValueAtTime((isRoll ? 0.24 : 0.20) * masterVol, t + 0.035);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(bpf);
    bpf.connect(nGain);
    nGain.connect(SoundEngine.masterGain || ctx.destination);
    noise.start(t);
    noise.stop(t + dur);

    // Push-off boot thump
    const pushOsc = ctx.createOscillator();
    const pushGain = ctx.createGain();
    pushOsc.type = 'sine';
    pushOsc.frequency.setValueAtTime(dodgeType === 'front' ? 185 : 165, t);
    pushOsc.frequency.exponentialRampToValueAtTime(62, t + 0.08);
    pushGain.gain.setValueAtTime(0.0001, t);
    pushGain.gain.linearRampToValueAtTime(0.22 * masterVol, t + 0.006);
    pushGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    pushOsc.connect(pushGain);
    pushGain.connect(SoundEngine.masterGain || ctx.destination);
    pushOsc.start(t);
    pushOsc.stop(t + 0.095);

    if (isRoll) {
      // Shoulder/lateral roll thump + recovery foot plant synchronized to slower roll cadence
      const rollThudTime = t + 0.32;
      const thudOsc = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thudOsc.type = 'triangle';
      thudOsc.frequency.setValueAtTime(dodgeType === 'roll_back' ? 116 : 132, rollThudTime);
      thudOsc.frequency.exponentialRampToValueAtTime(44, rollThudTime + 0.16);
      thudGain.gain.setValueAtTime(0.0001, t);
      thudGain.gain.setValueAtTime(0.0001, rollThudTime);
      thudGain.gain.linearRampToValueAtTime(0.28 * masterVol, rollThudTime + 0.015);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, rollThudTime + 0.18);
      thudOsc.connect(thudGain);
      thudGain.connect(SoundEngine.masterGain || ctx.destination);
      thudOsc.start(rollThudTime);
      thudOsc.stop(rollThudTime + 0.19);

      const plantTime = t + 0.80;
      const plantOsc = ctx.createOscillator();
      const plantGain = ctx.createGain();
      plantOsc.type = 'sine';
      plantOsc.frequency.setValueAtTime(140, plantTime);
      plantOsc.frequency.exponentialRampToValueAtTime(56, plantTime + 0.09);
      plantGain.gain.setValueAtTime(0.0001, t);
      plantGain.gain.setValueAtTime(0.0001, plantTime);
      plantGain.gain.linearRampToValueAtTime(0.22 * masterVol, plantTime + 0.01);
      plantGain.gain.exponentialRampToValueAtTime(0.0001, plantTime + 0.105);
      plantOsc.connect(plantGain);
      plantGain.connect(SoundEngine.masterGain || ctx.destination);
      plantOsc.start(plantTime);
      plantOsc.stop(plantTime + 0.11);
    }
  }

  /**
   * Procedural Martial-Arts / Street Kick Whoosh (pivot + leg whip air tear)
   */
  public static playKickWhooshSound(comboIndex: 0 | 1 | 2 = 0, volume: number = 0.82): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    const isHeavy = comboIndex === 2;
    const dur = comboIndex === 2 ? 0.24 : comboIndex === 1 ? 0.19 : 0.16;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    const startFreq = comboIndex === 0 ? 520 : comboIndex === 1 ? 460 : 360;
    const peakFreq = comboIndex === 0 ? 1520 : comboIndex === 1 ? 1740 : 1380;
    bpf.frequency.setValueAtTime(startFreq, t + 0.03);
    bpf.frequency.exponentialRampToValueAtTime(peakFreq, t + dur * 0.48);
    bpf.frequency.exponentialRampToValueAtTime(220, t + dur);
    bpf.Q.setValueAtTime(isHeavy ? 1.4 : 1.8, t);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, t);
    nGain.gain.linearRampToValueAtTime((isHeavy ? 0.30 : 0.23) * masterVol, t + 0.06);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(bpf);
    bpf.connect(nGain);
    nGain.connect(SoundEngine.masterGain || ctx.destination);
    noise.start(t);
    noise.stop(t + dur);

    // Planted boot pivot snap
    const pivotOsc = ctx.createOscillator();
    const pivotGain = ctx.createGain();
    pivotOsc.type = 'triangle';
    pivotOsc.frequency.setValueAtTime(isHeavy ? 132 : 162, t);
    pivotOsc.frequency.exponentialRampToValueAtTime(48, t + 0.08);
    pivotGain.gain.setValueAtTime(0.0001, t);
    pivotGain.gain.linearRampToValueAtTime(0.18 * masterVol, t + 0.008);
    pivotGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    pivotOsc.connect(pivotGain);
    pivotGain.connect(SoundEngine.masterGain || ctx.destination);
    pivotOsc.start(t);
    pivotOsc.stop(t + 0.095);
  }

  /**
   * Procedural Heavy Boot / Shin Kick Impact Thud
   */
  public static playKickImpactSound(heavy: boolean = false, volume: number = 0.88): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    const thumpOsc = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thumpOsc.type = 'triangle';
    thumpOsc.frequency.setValueAtTime(heavy ? 128 : 148, t);
    thumpOsc.frequency.exponentialRampToValueAtTime(heavy ? 32 : 40, t + (heavy ? 0.19 : 0.14));
    thumpGain.gain.setValueAtTime(0.0001, t);
    thumpGain.gain.linearRampToValueAtTime((heavy ? 0.50 : 0.40) * masterVol, t + 0.004);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.21 : 0.16));
    thumpOsc.connect(thumpGain);
    thumpGain.connect(SoundEngine.masterGain || ctx.destination);
    thumpOsc.start(t);
    thumpOsc.stop(t + 0.22);

    const dur = heavy ? 0.11 : 0.08;
    const bufLen = Math.floor(ctx.sampleRate * dur);
    const nBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = nBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) ch[i] = Math.random() * 2 - 1;
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = nBuf;
    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(heavy ? 880 : 1120, t);
    bpf.frequency.exponentialRampToValueAtTime(240, t + dur);
    bpf.Q.setValueAtTime(1.3, t);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, t);
    nGain.gain.linearRampToValueAtTime((heavy ? 0.30 : 0.24) * masterVol, t + 0.003);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    nSrc.connect(bpf);
    bpf.connect(nGain);
    nGain.connect(SoundEngine.masterGain || ctx.destination);
    nSrc.start(t);
    nSrc.stop(t + dur + 0.01);
  }

  /**
   * Procedural Dodge Counter-Attack Riposte Sound
   * Sharp weight-transfer snap + high-velocity weapon slash/whoosh.
   */
  public static playCounterAttackSound(
    handMode: 'unarmed' | 'sword' | 'axe' | 'pickaxe' | 'shovel',
    volume: number = 0.85
  ): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    const isHeavy = handMode === 'axe' || handMode === 'pickaxe';
    const isBlade = handMode === 'sword';

    // Crisp pivot boot drive
    const stepOsc = ctx.createOscillator();
    const stepGain = ctx.createGain();
    stepOsc.type = 'triangle';
    stepOsc.frequency.setValueAtTime(isHeavy ? 140 : 180, t);
    stepOsc.frequency.exponentialRampToValueAtTime(55, t + 0.085);
    stepGain.gain.setValueAtTime(0.0001, t);
    stepGain.gain.linearRampToValueAtTime(0.24 * masterVol, t + 0.006);
    stepGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
    stepOsc.connect(stepGain);
    stepGain.connect(SoundEngine.masterGain || ctx.destination);
    stepOsc.start(t);
    stepOsc.stop(t + 0.10);

    // High-velocity riposte air tear
    const whooshDelay = 0.06;
    const whooshDur = isHeavy ? 0.24 : 0.18;
    const bufLen = Math.floor(ctx.sampleRate * whooshDur);
    const nBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = nBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = nBuf;
    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(isBlade ? 1600 : isHeavy ? 620 : 980, t + whooshDelay);
    bpf.frequency.exponentialRampToValueAtTime(isBlade ? 3400 : isHeavy ? 1280 : 1850, t + whooshDelay + whooshDur * 0.4);
    bpf.frequency.exponentialRampToValueAtTime(420, t + whooshDelay + whooshDur);
    bpf.Q.setValueAtTime(isBlade ? 3.0 : 1.9, t + whooshDelay);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, t);
    nGain.gain.setValueAtTime(0.0001, t + whooshDelay);
    nGain.gain.linearRampToValueAtTime(0.28 * masterVol, t + whooshDelay + 0.025);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t + whooshDelay + whooshDur);
    nSrc.connect(bpf);
    bpf.connect(nGain);
    nGain.connect(SoundEngine.masterGain || ctx.destination);
    nSrc.start(t + whooshDelay);
    nSrc.stop(t + whooshDelay + whooshDur + 0.01);

    // Steel counter shimmer for sword/tools
    if (handMode !== 'unarmed') {
      const shimmerOsc = ctx.createOscillator();
      const shimmerGain = ctx.createGain();
      shimmerOsc.type = 'sine';
      shimmerOsc.frequency.setValueAtTime(isBlade ? 1480 : 880, t + 0.04);
      shimmerOsc.frequency.exponentialRampToValueAtTime(isBlade ? 2150 : 1120, t + 0.19);
      shimmerGain.gain.setValueAtTime(0.0001, t);
      shimmerGain.gain.setValueAtTime(0.0001, t + 0.04);
      shimmerGain.gain.linearRampToValueAtTime((isBlade ? 0.095 : 0.05) * masterVol, t + 0.065);
      shimmerGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.21);
      shimmerOsc.connect(shimmerGain);
      shimmerGain.connect(SoundEngine.masterGain || ctx.destination);
      shimmerOsc.start(t + 0.04);
      shimmerOsc.stop(t + 0.22);
    }
  }

  /**
   * Procedural Round Shield Block Sound
   * Heavy oak-plank impact thud + forged iron boss (umbo) ring.
   */
  public static playShieldBlockSound(heavy: boolean = false, volume: number = 0.9): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    // 1. Resonant oak wood thump
    const woodOsc = ctx.createOscillator();
    const woodGain = ctx.createGain();
    woodOsc.type = 'triangle';
    woodOsc.frequency.setValueAtTime(heavy ? 185 : 220, t);
    woodOsc.frequency.exponentialRampToValueAtTime(58, t + (heavy ? 0.16 : 0.12));
    woodGain.gain.setValueAtTime(0.0001, t);
    woodGain.gain.linearRampToValueAtTime((heavy ? 0.42 : 0.34) * masterVol, t + 0.006);
    woodGain.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.18 : 0.14));
    woodOsc.connect(woodGain);
    woodGain.connect(SoundEngine.masterGain || ctx.destination);
    woodOsc.start(t);
    woodOsc.stop(t + 0.19);

    // 2. Iron boss / rim metallic clang
    const metalOsc = ctx.createOscillator();
    const metalGain = ctx.createGain();
    metalOsc.type = 'sine';
    metalOsc.frequency.setValueAtTime(heavy ? 920 : 1080, t);
    metalOsc.frequency.exponentialRampToValueAtTime(540, t + 0.14);
    metalGain.gain.setValueAtTime(0.0001, t);
    metalGain.gain.linearRampToValueAtTime(0.16 * masterVol, t + 0.005);
    metalGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    metalOsc.connect(metalGain);
    metalGain.connect(SoundEngine.masterGain || ctx.destination);
    metalOsc.start(t);
    metalOsc.stop(t + 0.17);

    // 3. Splinter/grain transient burst
    const bufLen = Math.floor(ctx.sampleRate * 0.07);
    const nBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = nBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) ch[i] = Math.random() * 2 - 1;
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = nBuf;
    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(1400, t);
    bpf.Q.setValueAtTime(1.8, t);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, t);
    nGain.gain.linearRampToValueAtTime(0.24 * masterVol, t + 0.004);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.068);
    nSrc.connect(bpf);
    bpf.connect(nGain);
    nGain.connect(SoundEngine.masterGain || ctx.destination);
    nSrc.start(t);
    nSrc.stop(t + 0.075);
  }

  /**
   * Procedural Sword-vs-Sword Clash / Parry Ring
   * Crisp steel collision transient + high-Q dual-harmonic blade ring.
   */
  public static playSwordClashParrySound(volume: number = 0.92): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    // 1. Sharp metallic scrape burst
    const bufLen = Math.floor(ctx.sampleRate * 0.11);
    const nBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = nBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) ch[i] = Math.random() * 2 - 1;
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = nBuf;
    const hpf = ctx.createBiquadFilter();
    hpf.type = 'bandpass';
    hpf.frequency.setValueAtTime(3400, t);
    hpf.Q.setValueAtTime(2.6, t);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, t);
    nGain.gain.linearRampToValueAtTime(0.32 * masterVol, t + 0.003);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.105);
    nSrc.connect(hpf);
    hpf.connect(nGain);
    nGain.connect(SoundEngine.masterGain || ctx.destination);
    nSrc.start(t);
    nSrc.stop(t + 0.115);

    // 2. Dual inharmonic forged steel blade ringing
    const freqs = [2180, 3290, 4420];
    for (let i = 0; i < freqs.length; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freqs[i], t);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.96, t + 0.34);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime((i === 0 ? 0.16 : 0.10) * masterVol, t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35 - i * 0.04);
      osc.connect(gain);
      gain.connect(SoundEngine.masterGain || ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    }
  }

  /**
   * Procedural Sword Finisher Chest Impale Sound
   * Visceral deep chest impact + metallic slide + resonant low ring.
   */
  public static playSwordFinisherImpaleSound(volume: number = 0.92): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    // 1. Heavy visceral chest thud
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'triangle';
    thudOsc.frequency.setValueAtTime(165, t);
    thudOsc.frequency.exponentialRampToValueAtTime(36, t + 0.24);
    thudGain.gain.setValueAtTime(0.0001, t);
    thudGain.gain.linearRampToValueAtTime(0.45 * masterVol, t + 0.008);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.27);
    thudOsc.connect(thudGain);
    thudGain.connect(SoundEngine.masterGain || ctx.destination);
    thudOsc.start(t);
    thudOsc.stop(t + 0.28);

    // 2. Wet blade penetration burst
    const dur = 0.22;
    const bufLen = Math.floor(ctx.sampleRate * dur);
    const nBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = nBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) ch[i] = Math.random() * 2 - 1;
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = nBuf;
    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(2100, t);
    bpf.frequency.exponentialRampToValueAtTime(520, t + dur);
    bpf.Q.setValueAtTime(1.6, t);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, t);
    nGain.gain.linearRampToValueAtTime(0.30 * masterVol, t + 0.012);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    nSrc.connect(bpf);
    bpf.connect(nGain);
    nGain.connect(SoundEngine.masterGain || ctx.destination);
    nSrc.start(t);
    nSrc.stop(t + dur + 0.01);

    // 3. Low steel sustain
    const steelOsc = ctx.createOscillator();
    const steelGain = ctx.createGain();
    steelOsc.type = 'sine';
    steelOsc.frequency.setValueAtTime(640, t);
    steelOsc.frequency.exponentialRampToValueAtTime(480, t + 0.28);
    steelGain.gain.setValueAtTime(0.0001, t);
    steelGain.gain.linearRampToValueAtTime(0.09 * masterVol, t + 0.01);
    steelGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.29);
    steelOsc.connect(steelGain);
    steelGain.connect(SoundEngine.masterGain || ctx.destination);
    steelOsc.start(t);
    steelOsc.stop(t + 0.30);
  }

  /**
   * Procedural Sword Finisher Blade Withdrawal Sound
   * Crisp wet steel extraction zip + subtle cloth/leather slide.
   */
  public static playSwordFinisherWithdrawSound(volume: number = 0.85): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    const dur = 0.18;
    const bufLen = Math.floor(ctx.sampleRate * dur);
    const nBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = nBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) ch[i] = Math.random() * 2 - 1;
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = nBuf;
    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(950, t);
    bpf.frequency.exponentialRampToValueAtTime(2800, t + dur * 0.65);
    bpf.frequency.exponentialRampToValueAtTime(1400, t + dur);
    bpf.Q.setValueAtTime(2.4, t);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, t);
    nGain.gain.linearRampToValueAtTime(0.24 * masterVol, t + 0.02);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    nSrc.connect(bpf);
    bpf.connect(nGain);
    nGain.connect(SoundEngine.masterGain || ctx.destination);
    nSrc.start(t);
    nSrc.stop(t + dur + 0.01);

    const zipOsc = ctx.createOscillator();
    const zipGain = ctx.createGain();
    zipOsc.type = 'triangle';
    zipOsc.frequency.setValueAtTime(760, t);
    zipOsc.frequency.exponentialRampToValueAtTime(1520, t + 0.12);
    zipGain.gain.setValueAtTime(0.0001, t);
    zipGain.gain.linearRampToValueAtTime(0.085 * masterVol, t + 0.015);
    zipGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    zipOsc.connect(zipGain);
    zipGain.connect(SoundEngine.masterGain || ctx.destination);
    zipOsc.start(t);
    zipOsc.stop(t + 0.16);
  }

  public static playStealthWallKnockSound(volume: number = 0.85): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    for (let k = 0; k < 2; k++) {
      const start = t + k * 0.115;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(k === 0 ? 185 : 210, start);
      osc.frequency.exponentialRampToValueAtTime(74, start + 0.065);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.32 * masterVol, start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.075);
      osc.connect(gain);
      gain.connect(SoundEngine.masterGain || ctx.destination);
      osc.start(start);
      osc.stop(start + 0.08);
    }
  }

  public static playStealthSuspicionSound(volume: number = 0.75): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(510, t + 0.16);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.14 * masterVol, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(gain);
    gain.connect(SoundEngine.masterGain || ctx.destination);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  public static playStealthAlertStingSound(volume: number = 0.92): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(740, t);
    osc1.frequency.setValueAtTime(1110, t + 0.06);
    osc2.frequency.setValueAtTime(370, t);
    osc2.frequency.setValueAtTime(555, t + 0.06);

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(2800, t);
    lpf.frequency.exponentialRampToValueAtTime(950, t + 0.34);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.28 * masterVol, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);

    osc1.connect(lpf);
    osc2.connect(lpf);
    lpf.connect(gain);
    gain.connect(SoundEngine.masterGain || ctx.destination);
    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.38);
    osc2.stop(t + 0.38);
  }

  public static playStealthReflexSlowMoSound(volume: number = 0.9): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    const sub = ctx.createOscillator();
    const gain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(210, t);
    sub.frequency.exponentialRampToValueAtTime(42, t + 0.55);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.36 * masterVol, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    sub.connect(gain);
    gain.connect(SoundEngine.masterGain || ctx.destination);
    sub.start(t);
    sub.stop(t + 0.62);
  }

  public static playStealthCQCTakedownSound(volume: number = 0.88): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    const thud = ctx.createOscillator();
    const tGain = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(140, t + 0.14);
    thud.frequency.exponentialRampToValueAtTime(46, t + 0.34);
    tGain.gain.setValueAtTime(0.0001, t);
    tGain.gain.setValueAtTime(0.0001, t + 0.14);
    tGain.gain.linearRampToValueAtTime(0.32 * masterVol, t + 0.16);
    tGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
    thud.connect(tGain);
    tGain.connect(SoundEngine.masterGain || ctx.destination);
    thud.start(t + 0.14);
    thud.stop(t + 0.38);
  }

  public static playDolphinDiveSound(volume: number = 0.85): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    // Launch whoosh + chest slide thump
    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(165, t + 0.18);
    thump.frequency.exponentialRampToValueAtTime(52, t + 0.38);
    tGain.gain.setValueAtTime(0.0001, t);
    tGain.gain.setValueAtTime(0.0001, t + 0.18);
    tGain.gain.linearRampToValueAtTime(0.32 * masterVol, t + 0.20);
    tGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    thump.connect(tGain);
    tGain.connect(SoundEngine.masterGain || ctx.destination);
    thump.start(t + 0.18);
    thump.stop(t + 0.44);
  }

  public static playBowNockSound(fromQuiver: boolean = false, volume: number = 0.65): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    if (fromQuiver) {
      const rustleDur = 0.14;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * rustleDur), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.setValueAtTime(1400, t);
      bpf.frequency.exponentialRampToValueAtTime(2600, t + rustleDur);
      bpf.Q.setValueAtTime(2.6, t);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, t);
      nGain.gain.linearRampToValueAtTime(0.14 * masterVol, t + 0.03);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + rustleDur);
      noise.connect(bpf);
      bpf.connect(nGain);
      nGain.connect(SoundEngine.masterGain || ctx.destination);
      noise.start(t);
      noise.stop(t + rustleDur);
    }

    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    const clickAt = fromQuiver ? t + 0.11 : t;
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(920, clickAt);
    clickOsc.frequency.exponentialRampToValueAtTime(340, clickAt + 0.045);
    clickGain.gain.setValueAtTime(0.0001, clickAt);
    clickGain.gain.linearRampToValueAtTime(0.18 * masterVol, clickAt + 0.005);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, clickAt + 0.055);
    clickOsc.connect(clickGain);
    clickGain.connect(SoundEngine.masterGain || ctx.destination);
    clickOsc.start(clickAt);
    clickOsc.stop(clickAt + 0.06);
  }

  public static playBowDrawCreakSound(volume: number = 0.55): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    const creakOsc = ctx.createOscillator();
    const creakGain = ctx.createGain();
    creakOsc.type = 'sawtooth';
    creakOsc.frequency.setValueAtTime(145, t);
    creakOsc.frequency.linearRampToValueAtTime(220, t + 0.28);
    creakOsc.frequency.linearRampToValueAtTime(185, t + 0.45);
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'bandpass';
    lpf.frequency.setValueAtTime(480, t);
    lpf.Q.setValueAtTime(3.2, t);
    creakGain.gain.setValueAtTime(0.0001, t);
    creakGain.gain.linearRampToValueAtTime(0.065 * masterVol, t + 0.12);
    creakGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
    creakOsc.connect(lpf);
    lpf.connect(creakGain);
    creakGain.connect(SoundEngine.masterGain || ctx.destination);
    creakOsc.start(t);
    creakOsc.stop(t + 0.5);
  }

  public static playBowReleaseSound(charge: number = 1.0, volume: number = 0.85): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const c = Math.max(0.1, Math.min(1.0, charge));
    const masterVol = volume * (0.62 + 0.38 * c) * SoundEngine.settings.masterVolume;

    // 1. Bowstring damped harmonic twang
    const twangOsc = ctx.createOscillator();
    const twangGain = ctx.createGain();
    twangOsc.type = 'triangle';
    twangOsc.frequency.setValueAtTime(160 + 85 * c, t);
    twangOsc.frequency.exponentialRampToValueAtTime(72 + 24 * c, t + 0.24);
    twangGain.gain.setValueAtTime(0.0001, t);
    twangGain.gain.linearRampToValueAtTime(0.32 * masterVol, t + 0.005);
    twangGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    twangOsc.connect(twangGain);
    twangGain.connect(SoundEngine.masterGain || ctx.destination);
    twangOsc.start(t);
    twangOsc.stop(t + 0.30);

    // 2. Arrow air whistle whoosh
    const dur = 0.18 + 0.08 * c;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(1200 + 1600 * c, t);
    bpf.frequency.exponentialRampToValueAtTime(520, t + dur);
    bpf.Q.setValueAtTime(2.4, t);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, t);
    nGain.gain.linearRampToValueAtTime(0.28 * masterVol, t + 0.014);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    noise.connect(bpf);
    bpf.connect(nGain);
    nGain.connect(SoundEngine.masterGain || ctx.destination);
    noise.start(t);
    noise.stop(t + dur);
  }

  public static playArrowImpactBlockSound(_blockId: number, speed: number = 35, volume: number = 0.78): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const sNorm = Math.max(0.25, Math.min(1.0, speed / 52));
    const masterVol = volume * (0.45 + 0.55 * sNorm) * SoundEngine.settings.masterVolume;

    const thud = ctx.createOscillator();
    const tGain = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(240 + 90 * sNorm, t);
    thud.frequency.exponentialRampToValueAtTime(68, t + 0.11);
    tGain.gain.setValueAtTime(0.0001, t);
    tGain.gain.linearRampToValueAtTime(0.30 * masterVol, t + 0.004);
    tGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    thud.connect(tGain);
    tGain.connect(SoundEngine.masterGain || ctx.destination);
    thud.start(t);
    thud.stop(t + 0.15);

    // Shaft vibration rattle
    const vib = ctx.createOscillator();
    const vGain = ctx.createGain();
    vib.type = 'sine';
    vib.frequency.setValueAtTime(115, t + 0.015);
    vib.frequency.linearRampToValueAtTime(92, t + 0.22);
    vGain.gain.setValueAtTime(0.0001, t);
    vGain.gain.linearRampToValueAtTime(0.09 * masterVol, t + 0.025);
    vGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    vib.connect(vGain);
    vGain.connect(SoundEngine.masterGain || ctx.destination);
    vib.start(t);
    vib.stop(t + 0.25);
  }

  public static playArrowImpactFleshSound(isHeadshot: boolean = false, volume: number = 0.88): void {
    const ctx = SoundEngine.initAudio();
    if (!ctx || !SoundEngine.settings.soundEnabled) return;
    const t = ctx.currentTime;
    const masterVol = volume * SoundEngine.settings.masterVolume;

    const thwack = ctx.createOscillator();
    const tGain = ctx.createGain();
    thwack.type = 'triangle';
    thwack.frequency.setValueAtTime(isHeadshot ? 320 : 195, t);
    thwack.frequency.exponentialRampToValueAtTime(58, t + 0.14);
    tGain.gain.setValueAtTime(0.0001, t);
    tGain.gain.linearRampToValueAtTime((isHeadshot ? 0.40 : 0.32) * masterVol, t + 0.004);
    tGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    thwack.connect(tGain);
    tGain.connect(SoundEngine.masterGain || ctx.destination);
    thwack.start(t);
    thwack.stop(t + 0.18);

    if (isHeadshot) {
      const ding = ctx.createOscillator();
      const dGain = ctx.createGain();
      ding.type = 'sine';
      ding.frequency.setValueAtTime(1320, t);
      ding.frequency.exponentialRampToValueAtTime(1760, t + 0.08);
      dGain.gain.setValueAtTime(0.0001, t);
      dGain.gain.linearRampToValueAtTime(0.20 * masterVol, t + 0.006);
      dGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      ding.connect(dGain);
      dGain.connect(SoundEngine.masterGain || ctx.destination);
      ding.start(t);
      ding.stop(t + 0.16);
    }
  }

  public static updateEnvironmentAmbience(params: {
    inWater?: boolean;
    inLava?: boolean;
    nearBlood?: boolean;
    isInferno?: boolean;
    weatherRain?: number;
    elevation?: number;
    playerY?: number;
    playerSpeed?: number;
    isUnderwater?: boolean;
    isInWater?: boolean;
    nearbyLavaFactor?: number;
    nearbyWaterFactor?: number;
    nearbyBloodFactor?: number;
    nearbyFireFactor?: number;
    nearbyPortalFactor?: number;
    weatherIntensity?: number;
  }): void {
    // Manages low-volume background environmental sound loops
    if (!SoundEngine.settings.soundEnabled) {
      SoundEngine.ambientLoops.forEach((l) => l.audio.pause());
      return;
    }
  }
}
