import React, { useState, useEffect, useRef } from 'react';
import { 
  X, Settings, Package, CloudFog, Globe, Save, 
  RotateCcw, Check, Sparkles, Sliders, Sun, Moon, 
  Sunrise, Sunset, Compass, Thermometer, Crosshair, 
  Layout, Eye, Layers, Copy, CheckCircle2, Trash2, Lock, ShieldCheck, Volume2
} from 'lucide-react';
import type { World } from '../store/types';
import { useWorldStore } from '../store/worldStore';
import {
  WorldSettings,
  ensureWorldSettings,
  createDefaultWorldSettings,
  WORLD_GENERATION_PRESETS,
  WorldGenerationPresetId,
} from '../world/WorldSettings';
import { lockWorldGenerationSettings } from '../world/WorldPersistenceManager';
import { deriveWorldSeedChannels } from '../world/seed';
import { TexturePackManager, InstalledTexturePack } from '../world/texturePacks';
import { getTilePreviewForResolution, TextureResolutionOption } from '../world/TextureAtlas';
import { TILE } from '../world/BlockRegistry';
import { DeleteTexturePackModal } from './TexturePack/DeleteTexturePackModal';
import { SoundStudioPanel } from './SoundStudioPanel';
import {
  SHADOW_QUALITY_ORDER,
  SHADOW_QUALITY_PRESETS,
} from '../world/shaders/types';
import {
  MAX_ENTITIES_HARD_CEILING,
  sanitizeMaxEntities,
} from '../world/EntityPopulationManager';

interface WorldSettingsModalProps {
  world: World | null;
  isOpen: boolean;
  onClose: () => void;
}

export function WorldSettingsModal({ world, isOpen, onClose }: WorldSettingsModalProps) {
  const saveWorldConfiguration = useWorldStore(s => s.saveWorldConfiguration);
  const updateWorldSettings = useWorldStore(s => s.updateWorldSettings);

  const [activeTab, setActiveTab] = useState<'textures' | 'shaders' | 'sounds' | 'general'>('textures');
  const [worldName, setWorldName] = useState('');
  const [settings, setSettings] = useState<WorldSettings>(createDefaultWorldSettings());
  const settingsRef = useRef<WorldSettings>(settings);
  const [installedPacks, setInstalledPacks] = useState<InstalledTexturePack[]>([]);
  const [packToDelete, setPackToDelete] = useState<InstalledTexturePack | null>(null);
  const [copiedSeed, setCopiedSeed] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [entityLimitInput, setEntityLimitInput] = useState<string>('80');

  useEffect(() => {
    if (isOpen && world) {
      setWorldName(world.name);
      const ensured = ensureWorldSettings(world.settings);
      settingsRef.current = ensured;
      setSettings(ensured);
      setEntityLimitInput(String(ensured.maxEntities));
    }
  }, [isOpen, world?.id]);

  useEffect(() => {
    if (isOpen) {
      setInstalledPacks(TexturePackManager.getInstalledPacks());
    }
  }, [isOpen]);

  if (!isOpen || !world) return null;

  const patchSettings = (updater: Partial<WorldSettings> | ((prev: WorldSettings) => WorldSettings)) => {
    const prev = settingsRef.current;
    const nextRaw = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
    const next = lockWorldGenerationSettings(ensureWorldSettings(nextRaw), world.immutableBlueprint);
    settingsRef.current = next;
    setSettings(next);
    updateWorldSettings(world.id, next);
  };

  const handleConfirmDeletePack = async (packId: string) => {
    await TexturePackManager.removePack(packId);
    setInstalledPacks(TexturePackManager.getInstalledPacks());
    if (settingsRef.current.texturePackId === packId) {
      patchSettings({ texturePackId: null });
    }
  };

  const handleSave = () => {
    const finalName = worldName.trim() || world.name;
    saveWorldConfiguration(world.id, settingsRef.current, finalName);

    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 500);
  };

  const handleResetDefaults = () => {
    const defaults = lockWorldGenerationSettings(createDefaultWorldSettings(), world.immutableBlueprint);
    settingsRef.current = defaults;
    setSettings(defaults);
    setEntityLimitInput(String(defaults.maxEntities));
    updateWorldSettings(world.id, defaults);
  };

  const handleCopySeed = () => {
    navigator.clipboard?.writeText(String(world.seed));
    setCopiedSeed(true);
    setTimeout(() => setCopiedSeed(false), 2000);
  };

  // Converte 0.0 - 1.0 em formato de hora HH:MM
  const formatTime = (fraction: number) => {
    const totalMinutes = Math.floor(fraction * 24 * 60);
    const hours = Math.floor(totalMinutes / 60) % 24;
    const minutes = totalMinutes % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
  };

  const modifiedBlocksCount = Object.keys(world.modifiedBlocks || {}).length;

  return (
    <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/85 p-3 sm:p-4 pointer-events-auto">
      <div
        className={`bg-zinc-900 border border-zinc-700/80 rounded-2xl ${
          activeTab === 'sounds' ? 'w-[940px]' : 'w-[700px]'
        } max-w-[96vw] max-h-[90vh] overflow-hidden shadow-2xl flex flex-col text-white relative transition-all`}
      >
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 bg-zinc-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-green-500/10 text-green-400 border border-green-500/20">
              <Globe size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-lg">{world.name}</h3>
                <span className="px-2 py-0.5 rounded-full bg-zinc-800 text-[11px] font-mono text-emerald-400 border border-zinc-700">
                  Seed: {world.seed}
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Configurações dedicadas e salvas permanentemente para este mundo
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 hover:bg-white/10 text-zinc-400 hover:text-white rounded-full transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 pt-3 pb-2 bg-zinc-950/30 border-b border-zinc-800/80">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1 bg-zinc-950/80 rounded-xl border border-zinc-800 text-xs font-semibold">
            <button
              onClick={() => setActiveTab('textures')}
              className={`py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-all ${
                activeTab === 'textures'
                  ? 'bg-cyan-600 text-white shadow-md'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Package size={16} />
              <span>Texturas</span>
            </button>

            <button
              onClick={() => setActiveTab('shaders')}
              className={`py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-all ${
                activeTab === 'shaders'
                  ? 'bg-blue-600 text-white shadow-md'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <CloudFog size={16} />
              <span>Shaders & Clima</span>
            </button>

            <button
              onClick={() => setActiveTab('sounds')}
              className={`py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-all ${
                activeTab === 'sounds'
                  ? 'bg-amber-500 text-black font-bold shadow-md'
                  : 'text-amber-300/90 hover:text-amber-200 bg-amber-500/10'
              }`}
            >
              <Volume2 size={16} />
              <span>Sons & Eventos</span>
            </button>

            <button
              onClick={() => setActiveTab('general')}
              className={`py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-all ${
                activeTab === 'general'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Globe size={16} />
              <span>Mundo & Gameplay</span>
            </button>
          </div>
        </div>

        {/* Content Area */}
        <div className="p-6 overflow-y-auto flex-1 text-xs space-y-5">
          {activeTab === 'sounds' && <SoundStudioPanel />}
          
          {/* TAB 1: TEXTURAS */}
          {activeTab === 'textures' && (
            <div className="space-y-5">
              <div className="p-3.5 bg-cyan-950/20 border border-cyan-500/20 rounded-xl">
                <span className="font-bold text-cyan-300 block mb-1">Pacote de Texturas Exclusivo</span>
                <p className="text-zinc-300 leading-relaxed text-[11px]">
                  Cada mundo possui sua própria seleção de texturas ativa. Ao carregar este mundo, o jogo ativa automaticamente o pacote escolhido abaixo.
                </p>
              </div>

              {/* Pacote Ativo Selection */}
              <div className="space-y-2">
                <label className="font-bold text-zinc-300 text-xs block uppercase tracking-wider">
                  Selecione o Pacote de Texturas
                </label>

                {/* Opção Padrão */}
                <div 
                  onClick={() => patchSettings({ texturePackId: null })}
                  className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                    settings.texturePackId === null 
                      ? 'bg-cyan-950/40 border-cyan-400 shadow-md' 
                      : 'bg-zinc-950/40 border-zinc-800 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-zinc-800 border border-zinc-700 flex items-center justify-center text-cyan-400">
                      <Package size={20} />
                    </div>
                    <div>
                      <h4 className="font-bold text-white text-xs">Padrão Storm Core</h4>
                      <p className="text-[11px] text-zinc-400">Estilo canônico procedural de alta fidelidade</p>
                    </div>
                  </div>
                  {settings.texturePackId === null && (
                    <div className="w-5 h-5 rounded-full bg-cyan-500 flex items-center justify-center text-white">
                      <Check size={13} />
                    </div>
                  )}
                </div>

                {/* Lista de Pacotes Importados */}
                {installedPacks.map(pack => {
                  const isSelected = settings.texturePackId === pack.id || settings.texturePackId === pack.name;
                  return (
                    <div 
                      key={pack.id}
                      onClick={() => patchSettings({ texturePackId: pack.id })}
                      className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                        isSelected 
                          ? 'bg-cyan-950/40 border-cyan-400 shadow-md' 
                          : 'bg-zinc-950/40 border-zinc-800 hover:border-zinc-700'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {pack.iconUrl ? (
                          <img src={pack.iconUrl} alt="" className="w-9 h-9 rounded-lg object-cover border border-zinc-700 shrink-0" />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-zinc-800 border border-zinc-700 flex items-center justify-center shrink-0 text-zinc-400">
                            <Package size={18} />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-white text-xs truncate">{pack.name}</h4>
                            <span className="px-1.5 py-0.2 rounded bg-zinc-800 text-[10px] text-zinc-400 font-mono">v{pack.version}</span>
                          </div>
                          <p className="text-[11px] text-zinc-400 mt-0.5 truncate">
                            Autor: <strong className="text-zinc-300">{pack.author}</strong> • {pack.appliedTextures} texturas aplicadas
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {isSelected && (
                          <div className="w-5 h-5 rounded-full bg-cyan-500 flex items-center justify-center text-white shrink-0 shadow-sm">
                            <Check size={13} />
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPackToDelete(pack);
                          }}
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-500/15 border border-transparent hover:border-red-500/30 transition-colors cursor-pointer"
                          title={`Excluir ${pack.name}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Parâmetros de Filtragem do Mundo */}
              <div className="p-4 rounded-xl bg-zinc-950/50 border border-zinc-800 space-y-4">
                <span className="font-bold text-zinc-200 block border-b border-zinc-800 pb-2">
                  Resolução (16x16 Padrão • 32x32 • 64x64) e Filtragem Gráfica
                </span>

                {/* Seletor de Resolução 16x16 / 32x32 / 64x64 */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-zinc-300 font-semibold">Resolução das Texturas</label>
                    <span className="text-[11px] font-mono text-cyan-400 font-bold">
                      {(settings.textureResolution === 16 || settings.textureResolution === 32 || settings.textureResolution === 64 ? settings.textureResolution : 16)}x{(settings.textureResolution === 16 || settings.textureResolution === 32 || settings.textureResolution === 64 ? settings.textureResolution : 16)}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    O padrão é 16x16 estilizado, mantendo as mesmas cores e formas ao alternar para 32x32 ou 64x64.
                  </p>
                  <div className="grid grid-cols-3 gap-2.5 pt-1">
                    {([
                      { res: 16 as TextureResolutionOption, label: '16x16', sub: 'Padrão' },
                      { res: 32 as TextureResolutionOption, label: '32x32', sub: 'Médio' },
                      { res: 64 as TextureResolutionOption, label: '64x64', sub: 'HD Suave' },
                    ]).map((opt) => {
                      const activeRes =
                        settings.textureResolution === 16 ||
                        settings.textureResolution === 32 ||
                        settings.textureResolution === 64
                          ? settings.textureResolution
                          : 16;
                      const isSel = activeRes === opt.res;
                      return (
                        <button
                          key={opt.res}
                          type="button"
                          onClick={() => {
                            patchSettings({ textureResolution: opt.res });
                            TexturePackManager.updateGraphicSettings({ preferredResolution: opt.res });
                          }}
                          className={`p-2.5 rounded-xl border text-left transition-all flex flex-col gap-2 cursor-pointer ${
                            isSel
                              ? 'bg-cyan-950/50 border-cyan-400 text-white shadow-md'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-white'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-black text-xs text-white">{opt.label}</span>
                            <span
                              className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${
                                isSel ? 'bg-cyan-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400'
                              }`}
                            >
                              {opt.sub}
                            </span>
                          </div>
                          <div className="flex items-center justify-center gap-1.5 bg-zinc-950/70 py-1.5 px-2 rounded-lg border border-zinc-800/80">
                            <img
                              src={getTilePreviewForResolution(TILE.GRASS_SIDE, opt.res)}
                              alt={`Grama ${opt.label}`}
                              className="w-7 h-7 rounded border border-zinc-700/60"
                              style={{ imageRendering: 'pixelated' }}
                            />
                            <img
                              src={getTilePreviewForResolution(TILE.BRICKS, opt.res)}
                              alt={`Tijolos ${opt.label}`}
                              className="w-7 h-7 rounded border border-zinc-700/60"
                              style={{ imageRendering: 'pixelated' }}
                            />
                            <img
                              src={getTilePreviewForResolution(TILE.DIAMOND_ORE, opt.res)}
                              alt={`Diamante ${opt.label}`}
                              className="w-7 h-7 rounded border border-zinc-700/60"
                              style={{ imageRendering: 'pixelated' }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-zinc-800/80">
                  <div>
                    <label className="text-zinc-400 font-medium block mb-1.5">Filtragem de Textura</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => patchSettings({ textureFiltering: 'nearest' })}
                        className={`py-2 px-2.5 rounded-lg border text-xs font-semibold ${
                          settings.textureFiltering === 'nearest'
                            ? 'bg-cyan-600 border-cyan-400 text-white'
                            : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                        }`}
                      >
                        Pixel Art (Nearest)
                      </button>
                      <button
                        onClick={() => patchSettings({ textureFiltering: 'linear' })}
                        className={`py-2 px-2.5 rounded-lg border text-xs font-semibold ${
                          settings.textureFiltering === 'linear'
                            ? 'bg-cyan-600 border-cyan-400 text-white'
                            : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                        }`}
                      >
                        Suave (Linear)
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="text-zinc-400 font-medium block mb-1.5">Mipmapping</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => patchSettings({ textureMipmap: true })}
                        className={`py-2 px-2.5 rounded-lg border text-xs font-semibold ${
                          settings.textureMipmap
                            ? 'bg-cyan-600 border-cyan-400 text-white'
                            : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                        }`}
                      >
                        Ativado
                      </button>
                      <button
                        onClick={() => patchSettings({ textureMipmap: false })}
                        className={`py-2 px-2.5 rounded-lg border text-xs font-semibold ${
                          !settings.textureMipmap
                            ? 'bg-cyan-600 border-cyan-400 text-white'
                            : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                        }`}
                      >
                        Desativado
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
                  <div>
                    <span className="font-semibold text-zinc-300 block">Anti-Bleeding Padding</span>
                    <span className="text-[10px] text-zinc-500">Impede vazamento de pixels entre blocos vizinhos no atlas</span>
                  </div>
                  <button
                    onClick={() => patchSettings(s => ({ ...s, textureAntiBleeding: !s.textureAntiBleeding }))}
                    className={`w-11 h-6 rounded-full transition-colors relative ${settings.textureAntiBleeding ? 'bg-cyan-600' : 'bg-zinc-800'}`}
                  >
                    <span className={`block w-4 h-4 bg-white rounded-full transition-transform transform ${settings.textureAntiBleeding ? 'translate-x-6' : 'translate-x-1'}`} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SHADERS & ATMOSFERA */}
          {activeTab === 'shaders' && (
            <div className="space-y-4">
              {/* Sombras Dinâmicas do Shader */}
              <div className="p-4 rounded-xl bg-zinc-950/60 border border-amber-500/30 space-y-3">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-zinc-100 block">Sombras do Shader</span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                          settings.shadowsEnabled
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                        }`}
                      >
                        {settings.shadowsEnabled
                          ? `Ativas (${SHADOW_QUALITY_PRESETS[settings.shadowQuality]?.label || 'Moderado'})`
                          : 'Desligadas (Padrão)'}
                      </span>
                    </div>
                    <span className="text-[10px] text-zinc-400">
                      Desligadas por padrão. Ative ou escolha entre os 5 padrões de qualidade e salve no mundo.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      patchSettings((s) => ({ ...s, shadowsEnabled: !s.shadowsEnabled }))
                    }
                    className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                      settings.shadowsEnabled ? 'bg-emerald-600' : 'bg-zinc-800'
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 bg-white rounded-full transition-transform transform ${
                        settings.shadowsEnabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => patchSettings({ shadowsEnabled: false })}
                    className={`p-2.5 rounded-xl border text-left transition-all flex flex-col gap-1 cursor-pointer ${
                      !settings.shadowsEnabled
                        ? 'bg-zinc-900 border-amber-500/80 text-white'
                        : 'bg-zinc-950/70 hover:bg-zinc-900 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-white">Desligadas (Padrão)</span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700/50 font-mono">
                        0 Custo
                      </span>
                    </div>
                    <p className="text-[10px] text-zinc-400 leading-snug">
                      Sombras desativadas para 0 custo no desempenho.
                    </p>
                  </button>

                  {SHADOW_QUALITY_ORDER.map((presetId) => {
                    const preset = SHADOW_QUALITY_PRESETS[presetId];
                    const isSelected =
                      settings.shadowsEnabled && settings.shadowQuality === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          patchSettings({
                            shadowsEnabled: true,
                            shadowQuality: preset.id,
                          })
                        }
                        className={`p-2.5 rounded-xl border text-left transition-all flex flex-col gap-1 cursor-pointer ${
                          isSelected
                            ? 'bg-blue-950/60 border-blue-400 text-white'
                            : 'bg-zinc-950/70 hover:bg-zinc-900 border-zinc-800 text-zinc-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-xs text-white">{preset.label}</span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-900 text-blue-300 border border-zinc-700 font-mono">
                            {preset.costLabel}
                          </span>
                        </div>
                        <p className="text-[10px] text-zinc-400 leading-snug">
                          {preset.description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {settings.shadowsEnabled && (
                  <div className="pt-2 border-t border-zinc-800">
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-zinc-400">Intensidade das Sombras</span>
                      <span className="text-zinc-200 font-mono">
                        {Math.round((settings.shadowIntensity ?? 1.0) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.0"
                      max="1.8"
                      step="0.05"
                      value={settings.shadowIntensity ?? 1.0}
                      onChange={(e) =>
                        patchSettings({
                          shadowIntensity: parseFloat(e.target.value),
                        })
                      }
                      className="w-full accent-blue-500 cursor-pointer"
                    />
                  </div>
                )}
              </div>

              {/* Distância de Renderização */}
              <div className="p-4 rounded-xl bg-zinc-950/50 border border-zinc-800 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-zinc-200">Distância de Renderização</span>
                  <span className="text-blue-400 font-mono font-bold text-sm">{settings.renderDistance} Chunks</span>
                </div>
                <input 
                  type="range" 
                  min="2" 
                  max="32" 
                  step="1"
                  value={settings.renderDistance}
                  onChange={e => patchSettings({ renderDistance: parseInt(e.target.value, 10) })}
                  className="w-full accent-blue-500 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-zinc-500 font-mono">
                  <span>2 (Rápido)</span>
                  <span>8 (Padrão)</span>
                  <span>16 (Alto)</span>
                  <span>32 (Extremo)</span>
                </div>
              </div>

              {/* Nuvens Volumétricas */}
              <div className="p-4 rounded-xl bg-zinc-950/50 border border-zinc-800 space-y-3">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                  <div>
                    <span className="font-bold text-zinc-200 block">Nuvens Volumétricas Raymarched</span>
                    <span className="text-[10px] text-zinc-500">Nuvens procedural 3D densas com iluminação dinâmica</span>
                  </div>
                  <button
                    onClick={() => patchSettings(s => ({ ...s, volumetricCloudsEnabled: !s.volumetricCloudsEnabled }))}
                    className={`w-11 h-6 rounded-full transition-colors relative ${settings.volumetricCloudsEnabled ? 'bg-blue-600' : 'bg-zinc-800'}`}
                  >
                    <span className={`block w-4 h-4 bg-white rounded-full transition-transform transform ${settings.volumetricCloudsEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
                  </button>
                </div>

                {settings.volumetricCloudsEnabled && (
                  <div className="space-y-3 pt-1">
                    <div>
                      <label className="text-zinc-400 font-medium block mb-1">Qualidade das Nuvens</label>
                      <div className="grid grid-cols-3 gap-2">
                        {(['fast', 'realistic', 'ultra'] as const).map(q => (
                          <button
                            key={q}
                            onClick={() => patchSettings({ volumetricCloudsQuality: q })}
                            className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold capitalize ${
                              settings.volumetricCloudsQuality === q
                                ? 'bg-blue-600 border-blue-400 text-white'
                                : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                            }`}
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <div className="flex justify-between text-[11px] mb-1">
                          <span className="text-zinc-400">Altitude</span>
                          <span className="text-zinc-200 font-mono">{settings.volumetricCloudsAltitude}m</span>
                        </div>
                        <input 
                          type="range" 
                          min="120" 
                          max="260" 
                          step="5"
                          value={settings.volumetricCloudsAltitude}
                          onChange={e => patchSettings({ volumetricCloudsAltitude: parseInt(e.target.value, 10) })}
                          className="w-full accent-blue-500"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[11px] mb-1">
                          <span className="text-zinc-400">Velocidade do Vento</span>
                          <span className="text-zinc-200 font-mono">{settings.volumetricCloudsSpeed.toFixed(1)}x</span>
                        </div>
                        <input 
                          type="range" 
                          min="0.1" 
                          max="3.0" 
                          step="0.1"
                          value={settings.volumetricCloudsSpeed}
                          onChange={e => patchSettings({ volumetricCloudsSpeed: parseFloat(e.target.value) })}
                          className="w-full accent-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Otimizações Técnicas */}
              <div className="p-4 rounded-xl bg-zinc-950/50 border border-zinc-800 space-y-3">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                  <div>
                    <span className="font-bold text-zinc-200 block">Greedy Meshing Voxel</span>
                    <span className="text-[10px] text-zinc-500">Funde faces coplanares idênticas reduzindo o draw-call do renderer</span>
                  </div>
                  <button
                    onClick={() => patchSettings(s => ({ ...s, greedyMeshingEnabled: !s.greedyMeshingEnabled }))}
                    className={`w-11 h-6 rounded-full transition-colors relative ${settings.greedyMeshingEnabled ? 'bg-blue-600' : 'bg-zinc-800'}`}
                  >
                    <span className={`block w-4 h-4 bg-white rounded-full transition-transform transform ${settings.greedyMeshingEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
                  </button>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-zinc-400">Fator de Distância LOD (Nível de Detalhe)</span>
                    <span className="text-zinc-200 font-mono">
                      {settings.lodDistanceFactor === 0 ? 'Desativado (LOD 1)' : `${(settings.lodDistanceFactor * 100).toFixed(0)}%`}
                    </span>
                  </div>
                  <input 
                    type="range" 
                    min="0.0" 
                    max="1.0" 
                    step="0.1"
                    value={settings.lodDistanceFactor}
                    onChange={e => patchSettings({ lodDistanceFactor: parseFloat(e.target.value) })}
                    className="w-full accent-blue-500"
                  />
                  <div className="flex justify-between text-[10px] text-zinc-500 font-mono mt-1">
                    <span>0 (Qualidade Máxima)</span>
                    <span>0.5 (Equilibrado)</span>
                    <span>1.0 (Máx Performance)</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
                  <div>
                    <span className="font-bold text-zinc-200 block">Vegetação 3D (Grama e Plantas)</span>
                    <span className="text-[10px] text-zinc-500">Ativa ou desativa completamente a geração e renderização de gramas e plantas</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => patchSettings(s => ({
                      ...s,
                      vegetationEnabled: !s.vegetationEnabled,
                      grassDensity: !s.vegetationEnabled && s.grassDensity <= 0 ? 1.0 : s.grassDensity,
                    }))}
                    className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${settings.vegetationEnabled && settings.grassDensity > 0 ? 'bg-emerald-600' : 'bg-zinc-800'}`}
                  >
                    <span className={`block w-4 h-4 bg-white rounded-full transition-transform transform ${settings.vegetationEnabled && settings.grassDensity > 0 ? 'translate-x-6' : 'translate-x-1'}`} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: MUNDO & GAMEPLAY */}
          {activeTab === 'general' && (
            <div className="space-y-4">
              {/* Nome do Mundo & Seed */}
              <div className="p-4 rounded-xl bg-zinc-950/50 border border-zinc-800 space-y-3">
                <div>
                  <label className="font-bold text-zinc-300 block mb-1">Nome do Mundo</label>
                  <input 
                    type="text" 
                    value={worldName}
                    onChange={e => setWorldName(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-lg p-2.5 text-white font-bold focus:outline-none focus:border-emerald-500 transition-colors"
                  />
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-zinc-800 text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="text-zinc-400">Semente (Seed):</span>
                    <span className="font-mono text-emerald-400 font-bold">{world.seed}</span>
                    <button 
                      onClick={handleCopySeed}
                      className="p-1 hover:bg-zinc-800 rounded text-zinc-400 hover:text-white transition-colors"
                      title="Copiar Seed"
                    >
                      {copiedSeed ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                    </button>
                  </div>
                  <div className="text-zinc-500">
                    Blocos Modificados: <strong className="text-zinc-300">{modifiedBlocksCount}</strong>
                  </div>
                </div>
              </div>

              {/* Persistência & Blueprint Geográfico Imutável (Congelado na Criação) */}
              {(() => {
                const resolvedPreset = (world.immutableBlueprint?.presetId || settings.worldPreset || 'pangea') as WorldGenerationPresetId;
                const displayStyleName =
                  resolvedPreset === 'superflat'
                    ? WORLD_GENERATION_PRESETS.superflat.name
                    : WORLD_GENERATION_PRESETS.pangea.name;
                const seedChannels = deriveWorldSeedChannels(world.seed ?? 1337);
                return (
                  <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <ShieldCheck size={16} className="text-emerald-400 shrink-0" />
                        <div>
                          <span className="font-bold text-emerald-200 block">
                            Persistência Imutável do Mundo (Congelada na Criação)
                          </span>
                          <span className="text-[10px] text-zinc-400">
                            A macrogeografia dos 14 reinos é fixa; esta seed determina os micro-relevos, posições de detalhes e a maneira da vegetação.
                          </span>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 font-bold text-[11px] flex items-center gap-1 shrink-0">
                        <Lock size={11} />
                        <span>{displayStyleName}</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-emerald-500/20 text-[11px]">
                      <div className="bg-zinc-950/60 border border-zinc-800 rounded-lg p-2">
                        <span className="text-[10px] text-zinc-500 block">Padrão Geográfico</span>
                        <span className="font-bold text-zinc-200">{displayStyleName}</span>
                      </div>
                      <div className="bg-zinc-950/60 border border-zinc-800 rounded-lg p-2">
                        <span className="text-[10px] text-zinc-500 block">Blueprint / Gerador</span>
                        <span className="font-mono font-bold text-emerald-400">
                          {world.immutableBlueprint?.generatorVersion || 'storm-core-gen-1.0.0'}
                        </span>
                      </div>
                      <div className="bg-zinc-950/60 border border-zinc-800 rounded-lg p-2">
                        <span className="text-[10px] text-zinc-500 block">Alterações do Player</span>
                        <span className="font-bold text-amber-300">
                          {modifiedBlocksCount} blocos
                        </span>
                      </div>
                    </div>

                    {resolvedPreset !== 'superflat' && (
                      <div className="grid grid-cols-3 gap-2 text-[10px]">
                        <div className="bg-zinc-950/50 border border-zinc-800/80 rounded-lg p-2">
                          <span className="text-emerald-300 font-semibold block">Micro-Relevo</span>
                          <span className="font-mono text-zinc-300">{seedChannels.microReliefSeed}</span>
                        </div>
                        <div className="bg-zinc-950/50 border border-zinc-800/80 rounded-lg p-2">
                          <span className="text-amber-300 font-semibold block">Detalhes</span>
                          <span className="font-mono text-zinc-300">{seedChannels.detailSeed}</span>
                        </div>
                        <div className="bg-zinc-950/50 border border-zinc-800/80 rounded-lg p-2">
                          <span className="text-cyan-300 font-semibold block">Vegetação</span>
                          <span className="font-mono text-zinc-300">{seedChannels.vegetationSeed}</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Horário do Dia */}
              <div className="p-4 rounded-xl bg-zinc-950/50 border border-zinc-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-zinc-200 block">Horário do Dia (Hora do Mundo)</span>
                    <span className="text-[10px] text-zinc-500">Posiciona o sol e a lua exatamente no horário especificado</span>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-700 font-mono text-amber-400 font-bold text-sm">
                    {formatTime(settings.timeOfDay)}
                  </span>
                </div>

                <input 
                  type="range" 
                  min="0" 
                  max="1" 
                  step="0.01"
                  value={settings.timeOfDay}
                  onChange={e => patchSettings({ timeOfDay: parseFloat(e.target.value) })}
                  className="w-full accent-amber-500"
                />

                {/* Presets de Horário */}
                <div className="grid grid-cols-4 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => patchSettings({ timeOfDay: 0.25 })}
                    className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 flex flex-col items-center gap-1 text-[11px] font-semibold"
                  >
                    <Sunrise size={16} className="text-amber-400" />
                    <span>06:00 Amanhecer</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => patchSettings({ timeOfDay: 0.50 })}
                    className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 flex flex-col items-center gap-1 text-[11px] font-semibold"
                  >
                    <Sun size={16} className="text-yellow-400" />
                    <span>12:00 Meio-dia</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => patchSettings({ timeOfDay: 0.75 })}
                    className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 flex flex-col items-center gap-1 text-[11px] font-semibold"
                  >
                    <Sunset size={16} className="text-orange-400" />
                    <span>18:00 Pôr do Sol</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => patchSettings({ timeOfDay: 0.0 })}
                    className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 flex flex-col items-center gap-1 text-[11px] font-semibold"
                  >
                    <Moon size={16} className="text-blue-300" />
                    <span>00:00 Meia-noite</span>
                  </button>
                </div>

                {/* Velocidade do Ciclo Dia/Noite */}
                <div className="pt-2 border-t border-zinc-800">
                  <label className="text-zinc-400 font-medium block mb-1.5">Velocidade do Ciclo Dia/Noite</label>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { label: 'Congelado', val: 0.0 },
                      { label: '0.5x (10 min)', val: 0.5 },
                      { label: '1.0x (5 min)', val: 1.0 },
                      { label: '2.0x (2.5 min)', val: 2.0 },
                    ].map(speed => (
                      <button
                        key={speed.label}
                        type="button"
                        onClick={() => patchSettings({ dayCycleSpeed: speed.val })}
                        className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold ${
                          settings.dayCycleSpeed === speed.val
                            ? 'bg-amber-600 border-amber-400 text-white'
                            : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                        }`}
                      >
                        {speed.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Modo de Jogo & Queda de Blocos 3D */}
              <div className="p-4 rounded-xl bg-emerald-950/25 border border-emerald-500/35 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-emerald-300 block">Modo de Jogo</span>
                    <span className="text-[11px] text-zinc-400">
                      Sobrevivência inclui vida, fome, fôlego e consumo de itens.
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => patchSettings({ gameMode: 'survival' })}
                      className={`py-1.5 px-3 rounded-lg border text-xs font-bold ${
                        settings.gameMode === 'survival'
                          ? 'bg-emerald-500 border-emerald-300 text-slate-950'
                          : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                      }`}
                    >
                      Sobrevivência
                    </button>
                    <button
                      type="button"
                      onClick={() => patchSettings({ gameMode: 'creative' })}
                      className={`py-1.5 px-3 rounded-lg border text-xs font-bold ${
                        settings.gameMode === 'creative'
                          ? 'bg-purple-500 border-purple-300 text-slate-950'
                          : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                      }`}
                    >
                      Criativo
                    </button>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-emerald-500/20 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-zinc-100 block">
                      Queda de Blocos e Itens 3D (Drop de Blocos)
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      Ativa ou desativa a queda de itens 3D com física realista quando blocos são quebrados.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      patchSettings(s => ({ ...s, blockDropsEnabled: !(s.blockDropsEnabled ?? true) }))
                    }
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      (settings.blockDropsEnabled ?? true) ? 'bg-emerald-500' : 'bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                        (settings.blockDropsEnabled ?? true) ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Limite Máximo de Geração de Entidades do Mundo */}
                <div className="pt-2.5 border-t border-emerald-500/20 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-emerald-300 block">
                        Limite Máximo de Geração de Entidades
                      </span>
                      <span className="text-[11px] text-zinc-400">
                        Digite o valor máximo permitido para a geração de entidades neste mundo (0 a {MAX_ENTITIES_HARD_CEILING}).
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        min={0}
                        max={MAX_ENTITIES_HARD_CEILING}
                        step={1}
                        value={entityLimitInput}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setEntityLimitInput(raw);
                          if (raw.trim() !== '') {
                            const parsed = Number(raw);
                            if (Number.isFinite(parsed) && parsed >= 0) {
                              patchSettings({
                                maxEntities: sanitizeMaxEntities(parsed),
                              });
                            }
                          }
                        }}
                        onBlur={() => {
                          const sanitized = sanitizeMaxEntities(
                            entityLimitInput.trim() === ''
                              ? settings.maxEntities
                              : Number(entityLimitInput)
                          );
                          patchSettings({ maxEntities: sanitized });
                          setEntityLimitInput(String(sanitized));
                        }}
                        className="w-24 bg-zinc-900 border-2 border-emerald-500/60 focus:border-emerald-400 rounded-lg px-2.5 py-1 text-xs font-mono font-black text-emerald-300 text-right focus:outline-none"
                      />
                      <span className="text-[11px] font-mono text-zinc-400">entidades</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { val: 0, label: '0 (Desativado)' },
                      { val: 20, label: '20' },
                      { val: 50, label: '50' },
                      { val: 80, label: '80 (Padrão)' },
                      { val: 150, label: '150' },
                      { val: 300, label: '300' },
                    ].map((preset) => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => {
                          patchSettings({ maxEntities: preset.val });
                          setEntityLimitInput(String(preset.val));
                        }}
                        className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold border transition-all cursor-pointer ${
                          settings.maxEntities === preset.val
                            ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                            : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:bg-zinc-800'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* HUDs e Interface do Mundo */}
              <div className="p-4 rounded-xl bg-zinc-950/50 border border-zinc-800 space-y-3">
                <span className="font-bold text-zinc-200 block border-b border-zinc-800 pb-2">
                  Visibilidade de Elementos de Interface (HUD)
                </span>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { label: 'Painel Debug / FPS', key: 'showDebugOverlay' },
                    { label: 'Coordenadas (F3)', key: 'showCoordinatesHud' },
                    { label: 'Bússola 3D', key: 'showCompassHud' },
                    { label: 'Termômetro', key: 'showThermometerHud' },
                    { label: 'WAILA (Bloco na Mira)', key: 'showWailaHud' },
                    { label: 'Mira Central', key: 'showCrosshair' },
                    { label: 'Barra de Acesso Rápido', key: 'showHotbar' },
                    { label: 'Controles Touch', key: 'showTouchControls' },
                    { label: 'Barra Superior', key: 'showTopControls' },
                  ].map(hud => {
                    const active = (settings as any)[hud.key];
                    return (
                      <button
                        key={hud.key}
                        type="button"
                        onClick={() => patchSettings(s => ({ ...s, [hud.key]: !(s as any)[hud.key] }))}
                        className={`p-2.5 rounded-lg border text-left flex items-center justify-between transition-colors ${
                          active 
                            ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200' 
                            : 'bg-zinc-900 border-zinc-800 text-zinc-500'
                        }`}
                      >
                        <span className="text-[11px] font-medium">{hud.label}</span>
                        <div className={`w-3.5 h-3.5 rounded flex items-center justify-center ${active ? 'bg-emerald-500 text-white' : 'bg-zinc-800'}`}>
                          {active && <Check size={10} />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-zinc-800 bg-zinc-950/80">
          <button
            onClick={handleResetDefaults}
            className="px-3.5 py-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800/80 border border-zinc-700/60 flex items-center gap-1.5 transition-colors font-medium"
          >
            <RotateCcw size={14} />
            <span>Restaurar Padrões</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-zinc-700 text-zinc-300 hover:text-white font-medium transition-colors"
            >
              Cancelar
            </button>
            <button
              onClick={handleSave}
              className="px-6 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold shadow-lg shadow-emerald-950/50 flex items-center gap-2 transition-all hover:scale-[1.02]"
            >
              {savedSuccess ? (
                <>
                  <CheckCircle2 size={16} />
                  <span>Salvo!</span>
                </>
              ) : (
                <>
                  <Save size={16} />
                  <span>Salvar Configurações</span>
                </>
              )}
            </button>
          </div>
        </div>

      </div>

      {/* Pop-up Modal de Confirmação de Exclusão de Pacote */}
      <DeleteTexturePackModal
        isOpen={!!packToDelete}
        pack={packToDelete}
        onClose={() => setPackToDelete(null)}
        onConfirm={handleConfirmDeletePack}
      />
    </div>
  );
}
