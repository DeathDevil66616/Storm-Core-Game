import React, { useState, useEffect } from 'react';
import { ShaderManager, SHADER_PRESETS } from '../../world/shaders/ShaderManager';
import {
  ShaderPackId,
  ShaderPackSettings,
  ShadowQualityPresetId,
  SHADOW_QUALITY_ORDER,
  SHADOW_QUALITY_PRESETS,
} from '../../world/shaders/types';
import { useSettingsStore } from '../../store/settingsStore';
import { useWorldStore } from '../../store/worldStore';
import { GraphicsSettingsManager } from '../../settings/GraphicsSettingsManager';
import { 
  Sun, Wind, Waves, Sparkles, Sliders, CheckCircle2, 
  Palette, Layers, Save, Moon
} from 'lucide-react';

export function ShaderSettingsTab() {
  const [settings, setSettings] = useState<ShaderPackSettings>(ShaderManager.getInstance().getSettings());
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const unsub = ShaderManager.getInstance().subscribe(() => {
      setSettings({ ...ShaderManager.getInstance().getSettings() });
    });
    return unsub;
  }, []);

  const syncActiveShaderToWorld = () => {
    const current = ShaderManager.getInstance().getSettings();
    const worldStore = useWorldStore.getState();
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

  const handleSelectPreset = (id: ShaderPackId) => {
    ShaderManager.getInstance().applyPreset(id, true);
    const next = ShaderManager.getInstance().getSettings();
    useSettingsStore.getState().setFoliageMovementEnabled(Boolean(next.wavingFoliage));
    useSettingsStore.getState().setWaterMovementEnabled(Boolean(next.waterWaves));
    syncActiveShaderToWorld();
  };

  const handleToggleShadows = (enabled: boolean) => {
    useSettingsStore.getState().setShadowsEnabled(enabled);
  };

  const handleSelectShadowQuality = (quality: ShadowQualityPresetId, enableNow?: boolean) => {
    if (enableNow !== undefined) {
      useSettingsStore.getState().setShadowsEnabled(enableNow);
    }
    useSettingsStore.getState().setShadowQuality(quality);
  };

  const handleToggle = (key: keyof ShaderPackSettings, val: boolean) => {
    if (key === 'wavingFoliage') {
      useSettingsStore.getState().setFoliageMovementEnabled(val);
      GraphicsSettingsManager.getInstance().updateConfig({ grassAnimationIntensity: val ? 1.0 : 0 });
    } else if (key === 'waterWaves') {
      useSettingsStore.getState().setWaterMovementEnabled(val);
    }
    ShaderManager.getInstance().updateSettings({ [key]: val });
    ShaderManager.getInstance().save();
    syncActiveShaderToWorld();
  };

  const handleChangeNumber = (key: keyof ShaderPackSettings, val: number) => {
    if (key === 'shadowIntensity') {
      useSettingsStore.getState().setShadowIntensity(val);
      return;
    }
    ShaderManager.getInstance().updateSettings({ [key]: val });
    ShaderManager.getInstance().save();
    syncActiveShaderToWorld();
  };

  const handleSaveShaderConfig = () => {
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
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const activeShadowPreset =
    SHADOW_QUALITY_PRESETS[settings.shadowQuality] || SHADOW_QUALITY_PRESETS.moderate;

  return (
    <div className="flex flex-col gap-4 text-sm">
      {/* Active Pack Summary Banner + Save Button */}
      <div className="bg-gradient-to-r from-amber-950/50 via-sky-950/50 to-indigo-950/50 border border-sky-800/40 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <Sparkles size={16} className="text-yellow-400" />
            <span className="font-bold text-white text-xs sm:text-sm">{settings.name}</span>
            <span className="bg-sky-500/20 text-sky-400 border border-sky-500/30 text-[9px] px-1.5 py-0.2 rounded font-mono">
              Shader Pack Ativo
            </span>
            <span
              className={`text-[9px] px-1.5 py-0.2 rounded font-mono border ${
                settings.shadowsEnabled
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  : 'bg-zinc-800/80 text-zinc-400 border-zinc-700'
              }`}
            >
              Sombras: {settings.shadowsEnabled ? activeShadowPreset.label : 'Desligadas'}
            </span>
          </div>
          <p className="text-xs text-zinc-400">{settings.description}</p>
        </div>

        <button
          type="button"
          onClick={handleSaveShaderConfig}
          className={`px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer border ${
            savedNotice
              ? 'bg-emerald-600 text-white border-emerald-400 shadow-lg shadow-emerald-950/50'
              : 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-300 shadow-md'
          }`}
        >
          {savedNotice ? <CheckCircle2 size={14} /> : <Save size={14} />}
          <span>{savedNotice ? 'Configuração Salva!' : 'Salvar Configuração'}</span>
        </button>
      </div>

      {/* Shadow Configuration Section (Part of Shader Configuration) */}
      <div className="bg-zinc-950/90 border border-amber-500/30 rounded-xl p-3.5 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 border-b border-zinc-800 pb-2.5">
          <div className="flex items-center gap-2">
            <Moon size={16} className="text-amber-400" />
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  Sombras Dinâmicas do Shader
                </span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                    settings.shadowsEnabled
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                  }`}
                >
                  {settings.shadowsEnabled ? `Ativas (${activeShadowPreset.label})` : 'Desligadas (Padrão)'}
                </span>
              </div>
              <span className="text-[11px] text-zinc-400">
                Por padrão desligadas para máximo desempenho. Ative e escolha entre 5 padrões de qualidade.
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleToggleShadows(!settings.shadowsEnabled)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer shrink-0 ${
              settings.shadowsEnabled
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-400'
                : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border-zinc-700'
            }`}
          >
            {settings.shadowsEnabled ? 'Sombras: Ligadas' : 'Sombras: Desligadas'}
          </button>
        </div>

        {/* 5 Shadow Presets Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {/* Option 0: Off (Default) */}
          <button
            type="button"
            onClick={() => handleToggleShadows(false)}
            className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-1 cursor-pointer ${
              !settings.shadowsEnabled
                ? 'bg-zinc-900 border-amber-500/80 shadow-md shadow-amber-950/30'
                : 'bg-zinc-950/70 hover:bg-zinc-900 border-zinc-800/90 text-zinc-400'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-bold text-xs text-white">Desligadas (Padrão)</span>
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700/50 font-mono">
                0 Custo
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 leading-snug">
              Desativa totalmente o mapa de sombras direcionais para 0 impacto na GPU/CPU.
            </p>
          </button>

          {/* The 5 Shadow Quality Presets */}
          {SHADOW_QUALITY_ORDER.map((presetId) => {
            const preset = SHADOW_QUALITY_PRESETS[presetId];
            const isSelected = settings.shadowsEnabled && settings.shadowQuality === preset.id;
            const isConfiguredPreset = !settings.shadowsEnabled && settings.shadowQuality === preset.id;

            const badgeClass =
              preset.id === 'ultra_light'
                ? 'bg-emerald-950 text-emerald-300 border-emerald-700/50'
                : preset.id === 'light'
                ? 'bg-teal-950 text-teal-300 border-teal-700/50'
                : preset.id === 'moderate'
                ? 'bg-sky-950 text-sky-300 border-sky-700/50'
                : preset.id === 'detailed'
                ? 'bg-amber-950 text-amber-300 border-amber-700/50'
                : 'bg-purple-950 text-purple-300 border-purple-700/50';

            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectShadowQuality(preset.id, true)}
                className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-1 cursor-pointer ${
                  isSelected
                    ? 'bg-sky-950/60 border-sky-400 shadow-md shadow-sky-950/40'
                    : isConfiguredPreset
                    ? 'bg-zinc-900/70 border-zinc-700 text-zinc-300'
                    : 'bg-zinc-950/70 hover:bg-zinc-900 border-zinc-800/90 text-zinc-300'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-xs text-white">{preset.label}</span>
                    {isSelected && <CheckCircle2 size={13} className="text-sky-400 shrink-0" />}
                  </div>
                  <span className={`text-[9px] px-1.5 py-0.5 rounded border font-mono ${badgeClass}`}>
                    {preset.costLabel}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-snug">{preset.description}</p>
                <div className="flex items-center justify-between text-[9px] text-zinc-500 font-mono pt-1 border-t border-zinc-800/60">
                  <span>Mapa: {preset.mapSize}px</span>
                  <span>Alcance: {preset.frustumHalfSize * 2}m</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Preset Packs Grid */}
      <div className="flex flex-col gap-2">
        <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
          <Layers size={14} className="text-sky-400" />
          Pacotes de Shaders Disponíveis
        </span>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {Object.values(SHADER_PRESETS).filter(p => p.id !== 'custom').map((pack) => {
            const isSelected = settings.id === pack.id;
            return (
              <button
                key={pack.id}
                onClick={() => handleSelectPreset(pack.id)}
                className={`p-3 rounded-xl border text-left transition-all flex flex-col gap-1 relative cursor-pointer ${
                  isSelected
                    ? 'bg-sky-950/60 border-sky-500 shadow-md shadow-sky-950/50'
                    : 'bg-zinc-950 hover:bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-white">{pack.name}</span>
                  {isSelected && <CheckCircle2 size={16} className="text-sky-400" />}
                </div>
                <p className="text-[11px] text-zinc-400 line-clamp-2 leading-relaxed">{pack.description}</p>
                <span className="text-[9px] text-zinc-500 mt-1">Por {pack.author}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Real-time Fine-Tuning Controls */}
      <div className="bg-zinc-950/80 border border-zinc-800 rounded-xl p-3.5 flex flex-col gap-3">
        <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-zinc-800 pb-2">
          <Sliders size={14} className="text-purple-400" />
          Parâmetros do Pipeline Gráfico
        </span>

        {/* Waving Vegetation (Grass & Plants) */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wind size={16} className="text-emerald-400" />
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-white">Movimento da Vegetação (Grama e Plantas)</span>
              <span className="text-[10px] text-zinc-500">Por padrão desativado. Ativa balanço suave pelo vento na grama e plantas.</span>
            </div>
          </div>
          <button
            onClick={() => handleToggle('wavingFoliage', !settings.wavingFoliage)}
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
              settings.wavingFoliage ? 'bg-emerald-600' : 'bg-zinc-700'
            }`}
          >
            <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
              settings.wavingFoliage ? 'translate-x-4' : 'translate-x-1'
            }`} />
          </button>
        </div>

        {/* Water Waves */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Waves size={16} className="text-sky-400" />
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-white">Ondas e Reflexos na Água</span>
              <span className="text-[10px] text-zinc-500">Transparência dinâmica e reflexos de luz</span>
            </div>
          </div>
          <button
            onClick={() => handleToggle('waterWaves', !settings.waterWaves)}
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
              settings.waterWaves ? 'bg-sky-600' : 'bg-zinc-700'
            }`}
          >
            <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
              settings.waterWaves ? 'translate-x-4' : 'translate-x-1'
            }`} />
          </button>
        </div>

        {/* God Rays */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sun size={16} className="text-yellow-400" />
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-white">Raios Solares Atmosféricos (God Rays)</span>
              <span className="text-[10px] text-zinc-500">Feixes de luz crepuscular entre as montanhas</span>
            </div>
          </div>
          <button
            onClick={() => handleToggle('godRaysEnabled', !settings.godRaysEnabled)}
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
              settings.godRaysEnabled ? 'bg-yellow-600' : 'bg-zinc-700'
            }`}
          >
            <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
              settings.godRaysEnabled ? 'translate-x-4' : 'translate-x-1'
            }`} />
          </button>
        </div>

        {/* Cel-Shading */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Palette size={16} className="text-purple-400" />
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-white">Cel-Shading & Contornos Estilizados</span>
              <span className="text-[10px] text-zinc-500">Aparência de desenho animado / mangá</span>
            </div>
          </div>
          <button
            onClick={() => handleToggle('celShading', !settings.celShading)}
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
              settings.celShading ? 'bg-purple-600' : 'bg-zinc-700'
            }`}
          >
            <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
              settings.celShading ? 'translate-x-4' : 'translate-x-1'
            }`} />
          </button>
        </div>

        {/* Real-time Fine-Tuning Sliders: Lighting, Brightness, Contrast, Saturation, Shadows, Warmth */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-zinc-800/80">
          {/* Lighting Intensity */}
          <div className="flex flex-col gap-1 bg-zinc-900/70 p-2.5 rounded-lg border border-zinc-800/80">
            <div className="flex justify-between text-xs text-zinc-300">
              <span>Iluminação Direta:</span>
              <span className="font-mono tabular-nums text-amber-400 font-semibold">{Math.round((settings.lightingIntensity ?? 1.0) * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.4"
              max="2.0"
              step="0.05"
              value={settings.lightingIntensity ?? 1.0}
              onChange={(e) => handleChangeNumber('lightingIntensity', parseFloat(e.target.value))}
              className="w-full accent-amber-500 h-1.5 bg-zinc-800 rounded appearance-none cursor-pointer"
            />
          </div>

          {/* Shadow Intensity */}
          <div className="flex flex-col gap-1 bg-zinc-900/70 p-2.5 rounded-lg border border-zinc-800/80">
            <div className="flex justify-between text-xs text-zinc-300">
              <span>Intensidade de Sombras:</span>
              <span className="font-mono tabular-nums text-sky-400 font-semibold">{Math.round((settings.shadowIntensity ?? 1.0) * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.0"
              max="1.8"
              step="0.05"
              value={settings.shadowIntensity ?? 1.0}
              onChange={(e) => handleChangeNumber('shadowIntensity', parseFloat(e.target.value))}
              className="w-full accent-sky-500 h-1.5 bg-zinc-800 rounded appearance-none cursor-pointer"
            />
          </div>

          {/* Saturation */}
          <div className="flex flex-col gap-1 bg-zinc-900/70 p-2.5 rounded-lg border border-zinc-800/80">
            <div className="flex justify-between text-xs text-zinc-300">
              <span>Saturação de Cores:</span>
              <span className="font-mono tabular-nums text-emerald-400 font-semibold">{Math.round((settings.colorSaturation ?? 1.15) * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.0"
              max="2.0"
              step="0.05"
              value={settings.colorSaturation ?? 1.15}
              onChange={(e) => handleChangeNumber('colorSaturation', parseFloat(e.target.value))}
              className="w-full accent-emerald-500 h-1.5 bg-zinc-800 rounded appearance-none cursor-pointer"
            />
          </div>

          {/* Contrast */}
          <div className="flex flex-col gap-1 bg-zinc-900/70 p-2.5 rounded-lg border border-zinc-800/80">
            <div className="flex justify-between text-xs text-zinc-300">
              <span>Contraste Dinâmico:</span>
              <span className="font-mono tabular-nums text-purple-400 font-semibold">{Math.round((settings.contrast ?? 1.0) * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.5"
              max="1.8"
              step="0.04"
              value={settings.contrast ?? 1.0}
              onChange={(e) => handleChangeNumber('contrast', parseFloat(e.target.value))}
              className="w-full accent-purple-500 h-1.5 bg-zinc-800 rounded appearance-none cursor-pointer"
            />
          </div>

          {/* Brightness */}
          <div className="flex flex-col gap-1 bg-zinc-900/70 p-2.5 rounded-lg border border-zinc-800/80">
            <div className="flex justify-between text-xs text-zinc-300">
              <span>Brilho / Exposição:</span>
              <span className="font-mono tabular-nums text-yellow-300 font-semibold">
                {(settings.brightness ?? 0) >= 0 ? `+${Math.round((settings.brightness ?? 0) * 100)}%` : `${Math.round((settings.brightness ?? 0) * 100)}%`}
              </span>
            </div>
            <input
              type="range"
              min="-0.3"
              max="0.3"
              step="0.02"
              value={settings.brightness ?? 0.0}
              onChange={(e) => handleChangeNumber('brightness', parseFloat(e.target.value))}
              className="w-full accent-yellow-400 h-1.5 bg-zinc-800 rounded appearance-none cursor-pointer"
            />
          </div>

          {/* Color Warmth */}
          <div className="flex flex-col gap-1 bg-zinc-900/70 p-2.5 rounded-lg border border-zinc-800/80">
            <div className="flex justify-between text-xs text-zinc-300">
              <span>Temperatura de Cor:</span>
              <span className="font-mono tabular-nums text-orange-300 font-semibold">
                {(settings.colorWarmth ?? 0) > 0.02 ? `Quente (+${Math.round((settings.colorWarmth ?? 0) * 100)})` : (settings.colorWarmth ?? 0) < -0.02 ? `Frio (${Math.round((settings.colorWarmth ?? 0) * 100)})` : 'Neutro'}
              </span>
            </div>
            <input
              type="range"
              min="-1.0"
              max="1.0"
              step="0.05"
              value={settings.colorWarmth ?? 0.0}
              onChange={(e) => handleChangeNumber('colorWarmth', parseFloat(e.target.value))}
              className="w-full accent-orange-400 h-1.5 bg-zinc-800 rounded appearance-none cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

