import React, { useState, useEffect } from 'react';
import { ShaderManager } from '../../world/shaders/ShaderManager';
import {
  ShaderPackId,
  ShaderPackSettings,
  ShadowQualityPresetId,
  SHADOW_QUALITY_ORDER,
  SHADOW_QUALITY_PRESETS,
} from '../../world/shaders/types';
import { useSettingsStore } from '../../store/settingsStore';
import { useWorldStore } from '../../store/worldStore';
import { X, RotateCcw, Sliders, Save, CheckCircle2, Moon } from 'lucide-react';

interface RealtimeShaderHUDProps {
  isOpen: boolean;
  onClose: () => void;
}

export function RealtimeShaderHUD({ isOpen, onClose }: RealtimeShaderHUDProps) {
  const [settings, setSettings] = useState<ShaderPackSettings>(
    ShaderManager.getInstance().getSettings()
  );
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const unsub = ShaderManager.getInstance().subscribe(() => {
      setSettings({ ...ShaderManager.getInstance().getSettings() });
    });
    return unsub;
  }, []);

  if (!isOpen) return null;

  const syncRealtimeShaderToWorld = () => {
    const current = ShaderManager.getInstance().getSettings();
    const settingsStore = useSettingsStore.getState();
    const worldStore = useWorldStore.getState();
    settingsStore.setFoliageMovementEnabled(Boolean(current.wavingFoliage));
    settingsStore.setWaterMovementEnabled(Boolean(current.waterWaves));
    if (worldStore.currentWorld) {
      worldStore.updateCurrentWorldSettings({
        shadowsEnabled: Boolean(current.shadowsEnabled),
        shadowQuality: current.shadowQuality || 'moderate',
        shadowIntensity: current.shadowIntensity ?? 1.0,
        foliageMovementEnabled: Boolean(current.wavingFoliage),
        waterMovementEnabled: Boolean(current.waterWaves),
        shaderPackId: current.id,
        shaderSettings: { ...current },
      });
    }
  };

  const updateNumber = (key: keyof ShaderPackSettings, val: number) => {
    if (key === 'shadowIntensity') {
      useSettingsStore.getState().setShadowIntensity(val);
      return;
    }
    ShaderManager.getInstance().updateSettings({ [key]: val, id: 'custom', name: 'Shader em Tempo Real' });
    syncRealtimeShaderToWorld();
  };

  const applyPreset = (id: ShaderPackId) => {
    ShaderManager.getInstance().applyPreset(id, true);
    syncRealtimeShaderToWorld();
  };

  const resetNeutral = () => {
    ShaderManager.getInstance().applyPreset('vanilla_plus', false);
    const current = ShaderManager.getInstance().getSettings();
    const settingsStore = useSettingsStore.getState();
    settingsStore.setShadowsEnabled(Boolean(current.shadowsEnabled));
    settingsStore.setShadowQuality(current.shadowQuality || 'moderate');
    settingsStore.setShadowIntensity(current.shadowIntensity ?? 1.0);
    syncRealtimeShaderToWorld();
  };

  const handleToggleShadows = (enabled: boolean) => {
    useSettingsStore.getState().setShadowsEnabled(enabled);
  };

  const handleSelectShadowQuality = (quality: ShadowQualityPresetId) => {
    useSettingsStore.getState().setShadowsEnabled(true);
    useSettingsStore.getState().setShadowQuality(quality);
  };

  const handleSave = () => {
    const current = ShaderManager.getInstance().getSettings();
    ShaderManager.getInstance().save();
    const settingsStore = useSettingsStore.getState();
    const worldStore = useWorldStore.getState();
    settingsStore.setShadowsEnabled(Boolean(current.shadowsEnabled));
    settingsStore.setShadowQuality(current.shadowQuality || 'moderate');
    settingsStore.setShadowIntensity(current.shadowIntensity ?? 1.0);
    if (worldStore.currentWorld) {
      worldStore.updateCurrentWorldSettings({
        shadowsEnabled: Boolean(current.shadowsEnabled),
        shadowQuality: current.shadowQuality || 'moderate',
        shadowIntensity: current.shadowIntensity ?? 1.0,
        shaderPackId: current.id,
        shaderSettings: { ...current },
      });
      worldStore.autoSaveWorld();
    }
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2200);
  };

  const activeShadowPreset =
    SHADOW_QUALITY_PRESETS[settings.shadowQuality] || SHADOW_QUALITY_PRESETS.moderate;

  return (
    <div
      className="fixed top-2 right-2 sm:top-14 sm:right-4 z-50 w-[min(22rem,calc(100vw-16px))] max-h-[calc(100dvh-16px)] sm:max-h-[calc(100dvh-72px)] overflow-y-auto bg-zinc-950/95 border border-zinc-800 rounded-xl p-3 sm:p-4 shadow-2xl text-zinc-100 pointer-events-auto"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-3 mb-3 border-b border-zinc-800/80">
        <div className="flex items-center gap-2">
          <Sliders size={16} className="text-amber-400" />
          <div>
            <h3 className="text-sm font-semibold text-white leading-tight">Shader & Sombras</h3>
            <p className="text-[11px] text-zinc-400">Ajuste em tempo real e persistência no mundo</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleSave}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
              savedNotice
                ? 'bg-emerald-600 text-white'
                : 'bg-amber-500 hover:bg-amber-400 text-zinc-950'
            }`}
            title="Salvar configurações de shaders e sombras no mundo"
          >
            {savedNotice ? <CheckCircle2 size={12} /> : <Save size={12} />}
            <span>{savedNotice ? 'Salvo!' : 'Salvar'}</span>
          </button>
          <button
            type="button"
            onClick={resetNeutral}
            className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
            title="Restaurar padrão (Sombras desligadas)"
          >
            <RotateCcw size={14} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
            title="Fechar painel (F7)"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Shadow Configuration inside Shader HUD */}
      <div className="mb-3.5 p-2.5 rounded-xl bg-zinc-900/80 border border-zinc-800">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5">
            <Moon size={13} className="text-amber-400" />
            <span className="text-[11px] font-bold text-white uppercase tracking-wider">
              Sombras do Shader
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleToggleShadows(!settings.shadowsEnabled)}
            className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
              settings.shadowsEnabled
                ? 'bg-emerald-600 text-white border-emerald-400'
                : 'bg-zinc-800 text-zinc-300 border-zinc-700 hover:bg-zinc-700'
            }`}
          >
            {settings.shadowsEnabled ? 'Ativadas' : 'Desligadas (Padrão)'}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => handleToggleShadows(false)}
            className={`py-1.5 px-2 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer ${
              !settings.shadowsEnabled
                ? 'bg-amber-500 text-zinc-950 font-bold'
                : 'bg-zinc-950 hover:bg-zinc-800 text-zinc-400 border border-zinc-800'
            }`}
            title="Desligar sombras (0 custo)"
          >
            Desligadas
          </button>
          {SHADOW_QUALITY_ORDER.map((presetId) => {
            const preset = SHADOW_QUALITY_PRESETS[presetId];
            const active = settings.shadowsEnabled && settings.shadowQuality === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectShadowQuality(preset.id)}
                className={`py-1.5 px-2 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-500 text-zinc-950 font-bold'
                    : 'bg-zinc-950 hover:bg-zinc-800 text-zinc-300 border border-zinc-800'
                }`}
                title={`${preset.label}: ${preset.description}`}
              >
                {preset.shortLabel}
              </button>
            );
          })}
        </div>

        <p className="text-[10px] text-zinc-400 mt-2 leading-snug">
          {settings.shadowsEnabled
            ? `${activeShadowPreset.label} (${activeShadowPreset.costLabel}): ${activeShadowPreset.description}`
            : 'Sombras desligadas por padrão — 0 custo para o desempenho.'}
        </p>
      </div>

      {/* Quick Presets */}
      <div className="mb-3.5">
        <div className="text-[11px] text-zinc-400 mb-1.5 font-medium">Perfis de Shader</div>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'vanilla_plus', label: 'Padrão' },
              { id: 'bsl_vibrant', label: 'BSL Quente' },
              { id: 'complementary_reimagined', label: 'Realista' },
              { id: 'sildurs_vibrant', label: 'Vibrante' },
              { id: 'anime_cel_shading', label: 'Cel-Shade' },
              { id: 'retro_nostalgia_16bit', label: 'Retrô 16b' },
            ] as const
          ).map((preset) => {
            const active = settings.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-zinc-950 font-semibold'
                    : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Real-time Sliders */}
      <div className="space-y-3 text-xs">
        {/* Iluminação */}
        <div>
          <div className="flex justify-between mb-1">
            <span className="text-zinc-300">Iluminação</span>
            <span className="font-mono tabular-nums text-amber-400">
              {Math.round((settings.lightingIntensity ?? 1.0) * 100)}%
            </span>
          </div>
          <input
            type="range"
            min="0.4"
            max="2.0"
            step="0.05"
            value={settings.lightingIntensity ?? 1.0}
            onChange={(e) => updateNumber('lightingIntensity', parseFloat(e.target.value))}
            className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-amber-400"
          />
        </div>

        {/* Intensidade de Sombras */}
        <div>
          <div className="flex justify-between mb-1">
            <span className="text-zinc-300">Intensidade de Sombras</span>
            <span className="font-mono tabular-nums text-sky-400">
              {Math.round((settings.shadowIntensity ?? 1.0) * 100)}%
            </span>
          </div>
          <input
            type="range"
            min="0.0"
            max="1.8"
            step="0.05"
            value={settings.shadowIntensity ?? 1.0}
            onChange={(e) => updateNumber('shadowIntensity', parseFloat(e.target.value))}
            className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-sky-400"
          />
        </div>

        {/* Saturação */}
        <div>
          <div className="flex justify-between mb-1">
            <span className="text-zinc-300">Saturação</span>
            <span className="font-mono tabular-nums text-emerald-400">
              {Math.round((settings.colorSaturation ?? 1.15) * 100)}%
            </span>
          </div>
          <input
            type="range"
            min="0.0"
            max="2.0"
            step="0.05"
            value={settings.colorSaturation ?? 1.15}
            onChange={(e) => updateNumber('colorSaturation', parseFloat(e.target.value))}
            className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-emerald-400"
          />
        </div>

        {/* Contraste */}
        <div>
          <div className="flex justify-between mb-1">
            <span className="text-zinc-300">Contraste</span>
            <span className="font-mono tabular-nums text-purple-400">
              {Math.round((settings.contrast ?? 1.0) * 100)}%
            </span>
          </div>
          <input
            type="range"
            min="0.5"
            max="1.8"
            step="0.04"
            value={settings.contrast ?? 1.0}
            onChange={(e) => updateNumber('contrast', parseFloat(e.target.value))}
            className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-purple-400"
          />
        </div>

        {/* Brilho */}
        <div>
          <div className="flex justify-between mb-1">
            <span className="text-zinc-300">Brilho</span>
            <span className="font-mono tabular-nums text-yellow-300">
              {(settings.brightness ?? 0) >= 0
                ? `+${Math.round((settings.brightness ?? 0) * 100)}%`
                : `${Math.round((settings.brightness ?? 0) * 100)}%`}
            </span>
          </div>
          <input
            type="range"
            min="-0.3"
            max="0.3"
            step="0.02"
            value={settings.brightness ?? 0.0}
            onChange={(e) => updateNumber('brightness', parseFloat(e.target.value))}
            className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-yellow-400"
          />
        </div>

        {/* Temperatura de Cor */}
        <div>
          <div className="flex justify-between mb-1">
            <span className="text-zinc-300">Temperatura de Cor</span>
            <span className="font-mono tabular-nums text-orange-300">
              {(settings.colorWarmth ?? 0) > 0.02
                ? `Quente (+${Math.round((settings.colorWarmth ?? 0) * 100)})`
                : (settings.colorWarmth ?? 0) < -0.02
                ? `Frio (${Math.round((settings.colorWarmth ?? 0) * 100)})`
                : 'Neutro'}
            </span>
          </div>
          <input
            type="range"
            min="-1.0"
            max="1.0"
            step="0.05"
            value={settings.colorWarmth ?? 0.0}
            onChange={(e) => updateNumber('colorWarmth', parseFloat(e.target.value))}
            className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-orange-400"
          />
        </div>
      </div>
    </div>
  );
}

