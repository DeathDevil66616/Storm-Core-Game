import React, { useState } from 'react';
import { useWorldStore } from '../../store/worldStore';
import { useSettingsStore } from '../../store/settingsStore';
import {
  ArrowLeft,
  Plus,
  Globe,
  Trash2,
  Dices,
  Settings,
  Play,
  Layers,
  Check,
  Sparkles,
} from 'lucide-react';
import { WorldSettingsModal } from '../WorldSettingsModal';
import {
  WorldGenerationPresetId,
  WORLD_GENERATION_PRESETS,
  AbstractGeographicParams,
  SuperflatConfig,
  getPresetGeographicParams,
  createDefaultSuperflatConfig,
} from '../../world/WorldSettings';
import { deriveWorldSeedChannels, parseSeed } from '../../world/seed';
import {
  MAX_ENTITIES_HARD_CEILING,
  sanitizeMaxEntities,
} from '../../world/EntityPopulationManager';

const SUPERFLAT_BLOCK_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'sc:grass_block', label: 'Bloco de Grama' },
  { id: 'sc:dirt', label: 'Terra' },
  { id: 'sc:coarse_dirt', label: 'Terra Grossa' },
  { id: 'sc:stone', label: 'Pedra' },
  { id: 'sc:deepslate', label: 'Ardósia Profunda (Deepslate)' },
  { id: 'sc:sand', label: 'Areia' },
  { id: 'sc:sandstone', label: 'Arenito' },
  { id: 'sc:red_sand', label: 'Areia Vermelha' },
  { id: 'sc:red_sandstone', label: 'Arenito Vermelho' },
  { id: 'sc:terracotta', label: 'Terracota' },
  { id: 'sc:snow_block', label: 'Bloco de Neve' },
  { id: 'sc:ice', label: 'Gelo Compacto' },
  { id: 'sc:clay', label: 'Argila' },
  { id: 'sc:gravel', label: 'Cascalho' },
  { id: 'sc:limestone', label: 'Calcário' },
  { id: 'sc:marble', label: 'Mármore' },
  { id: 'sc:granite', label: 'Granito' },
  { id: 'sc:basalt', label: 'Basalto' },
];

const SUPERFLAT_TEMPLATES: Array<{
  name: string;
  desc: string;
  config: Partial<SuperflatConfig>;
}> = [
  {
    name: 'Clássico de Grama',
    desc: '1x Grama, 4x Terra, 60x Pedra, Base de Bedrock (Y = 0 → Topo Y = 65)',
    config: {
      surfaceY: 4,
      surfaceBlock: 'sc:grass_block',
      surfaceThickness: 1,
      subsoilBlock: 'sc:dirt',
      subsoilThickness: 4,
      deepBlock: 'sc:stone',
      deepThickness: 60,
      hasBedrockFloor: true,
      allowTerrainVariation: false,
      generateTrees: false,
      generateVegetation: false,
      generateCaves: false,
      generateWater: false,
    },
  },
  {
    name: 'Plataforma de Construção',
    desc: '2x Mármore, 6x Calcário, 80x Pedra, Base de Bedrock (Y = 0 → Topo Y = 88)',
    config: {
      surfaceY: 16,
      surfaceBlock: 'sc:marble',
      surfaceThickness: 2,
      subsoilBlock: 'sc:limestone',
      subsoilThickness: 6,
      deepBlock: 'sc:stone',
      deepThickness: 80,
      hasBedrockFloor: true,
      allowTerrainVariation: false,
      generateTrees: false,
      generateVegetation: false,
      generateCaves: false,
      generateWater: false,
    },
  },
  {
    name: 'Deserto Plano',
    desc: '3x Areia, 8x Arenito, 60x Pedra, Base de Bedrock (Y = 0 → Topo Y = 71)',
    config: {
      surfaceY: 8,
      surfaceBlock: 'sc:sand',
      surfaceThickness: 3,
      subsoilBlock: 'sc:sandstone',
      subsoilThickness: 8,
      deepBlock: 'sc:stone',
      deepThickness: 60,
      hasBedrockFloor: true,
      allowTerrainVariation: false,
      generateTrees: false,
      generateVegetation: false,
      generateCaves: false,
      generateWater: false,
    },
  },
  {
    name: 'Planície Nevada',
    desc: '2x Neve, 4x Terra, 60x Ardósia Profunda, Base de Bedrock (Y = 0 → Topo Y = 66)',
    config: {
      surfaceY: 6,
      surfaceBlock: 'sc:snow_block',
      surfaceThickness: 2,
      subsoilBlock: 'sc:dirt',
      subsoilThickness: 4,
      deepBlock: 'sc:deepslate',
      deepThickness: 60,
      hasBedrockFloor: true,
      allowTerrainVariation: false,
      generateTrees: false,
      generateVegetation: false,
      generateCaves: false,
      generateWater: false,
    },
  },
];

const PRESET_ORDER: WorldGenerationPresetId[] = [
  'pangea',
  'superflat',
];

interface MenuWorldListPanelProps {
  onBack: () => void;
}

export function MenuWorldListPanel({ onBack }: MenuWorldListPanelProps) {
  const worlds = useWorldStore((s) => s.worlds);
  const createWorld = useWorldStore((s) => s.createWorld);
  const deleteWorld = useWorldStore((s) => s.deleteWorld);
  const loadWorld = useWorldStore((s) => s.loadWorld);
  const loadingPhase = useWorldStore((s) => s.loadingPhase);
  const maxEntities = useSettingsStore((s) => s.maxEntities);

  const [isCreating, setIsCreating] = useState(false);
  const [newWorldName, setNewWorldName] = useState('');
  const [newWorldSeed, setNewWorldSeed] = useState('');
  const [newWorldGameMode, setNewWorldGameMode] = useState<'survival' | 'creative'>('survival');
  const [newWorldBlockDrops, setNewWorldBlockDrops] = useState(true);
  const [newWorldMaxEntitiesInput, setNewWorldMaxEntitiesInput] = useState<string>(() =>
    String(maxEntities)
  );
  const [selectedPreset, setSelectedPreset] = useState<WorldGenerationPresetId>('pangea');
  const [geoParams, setGeoParams] = useState<AbstractGeographicParams>(() =>
    getPresetGeographicParams('pangea')
  );
  const [superflatCfg, setSuperflatCfg] = useState<SuperflatConfig>(() =>
    createDefaultSuperflatConfig()
  );
  const previewSeedChannels = deriveWorldSeedChannels(
    parseSeed(newWorldSeed.trim() || '1337')
  );

  const [deletingWorldId, setDeletingWorldId] = useState<string | null>(null);
  const [configuringWorldId, setConfiguringWorldId] = useState<string | null>(null);
  const [launchingWorldId, setLaunchingWorldId] = useState<string | null>(null);

  const configuringWorld = worlds.find((w) => w.id === configuringWorldId) || null;

  const handleLaunchWorld = (world: (typeof worlds)[0]) => {
    if (!world || loadingPhase !== 'idle') return;
    setLaunchingWorldId(world.id);
    loadWorld(world);
  };

  const randomizeSeed = () => {
    setNewWorldSeed(String(Math.floor(Math.random() * 2147483647)));
  };

  const handleSelectPreset = (presetId: WorldGenerationPresetId) => {
    setSelectedPreset(presetId);
    setGeoParams(getPresetGeographicParams(presetId));
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = newWorldName.trim() || 'Novo Mundo';
    const parsedMaxEntities = sanitizeMaxEntities(
      newWorldMaxEntitiesInput.trim() === '' ? maxEntities : Number(newWorldMaxEntitiesInput)
    );
    createWorld(finalName, newWorldSeed.trim() || undefined, {
      worldPreset: selectedPreset,
      geographicParams: geoParams,
      superflatConfig: superflatCfg,
      gameMode: newWorldGameMode,
      blockDropsEnabled: newWorldBlockDrops,
      maxEntities: parsedMaxEntities,
    });
    setIsCreating(false);
    setNewWorldName('');
    setNewWorldSeed('');
  };

  return (
    <div
      className={`flex flex-col text-stone-100 transition-[max-width] duration-200 ${
        isCreating
          ? 'w-[min(94vw,640px)] rounded-xl border border-[#c88a32]/70 bg-[#140e0a]/75 shadow-[0_12px_36px_rgba(0,0,0,0.65)] overflow-hidden'
          : 'w-[min(86vw,300px)] bg-transparent'
      } max-h-[calc(100vh-140px)] sm:max-h-[calc(100vh-155px)]`}
    >
      {/* Barra Superior Transparente do HUD */}
      <div
        className={`flex items-center justify-between gap-2 shrink-0 ${
          isCreating
            ? 'px-3.5 py-2.5 border-b border-[#c88a32]/35 bg-[#1b130d]/80'
            : 'pb-2'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (isCreating) {
                setIsCreating(false);
              } else {
                onBack();
              }
            }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#c88a32]/65 bg-[#1a120d]/60 hover:bg-[#2d1f16]/85 text-[#f4dfbb] hover:text-white text-xs font-bold tracking-wide transition-colors cursor-pointer shrink-0 shadow-sm"
          >
            <ArrowLeft size={13} />
            <span>{isCreating ? 'Cancelar' : 'Voltar'}</span>
          </button>

          {isCreating && (
            <h2 className="text-sm font-bold tracking-wide text-[#f6e4c1] truncate">
              Criar Novo Mundo
            </h2>
          )}
        </div>

        {!isCreating && (
          <button
            type="button"
            onClick={() => {
              setIsCreating(true);
              setNewWorldName('Novo Mundo');
              setNewWorldSeed(String(Math.floor(Math.random() * 2147483647)));
              handleSelectPreset('pangea');
              setSuperflatCfg(createDefaultSuperflatConfig());
            }}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-emerald-500/60 bg-emerald-950/60 hover:bg-emerald-900/80 text-emerald-100 text-xs font-bold tracking-wide transition-colors cursor-pointer shrink-0 shadow-sm"
          >
            <Plus size={13} />
            <span>Novo Mundo</span>
          </button>
        )}
      </div>

      {/* Lista de Mundos: HUD Transparente com Janelas Simples */}
      {!isCreating ? (
        <div className="flex-1 overflow-y-auto pr-1 flex flex-col gap-2">
          {worlds.length === 0 ? (
            <div className="rounded-lg border border-[#c88a32]/45 bg-[#140e0a]/50 px-3.5 py-4 flex flex-col items-center gap-2.5 text-center">
              <Globe size={22} className="text-[#c88a32]/80" />
              <p className="text-xs text-[#dfd1ba]">Nenhum mundo criado.</p>
              <button
                type="button"
                onClick={() => {
                  setIsCreating(true);
                  setNewWorldName('Novo Mundo');
                  setNewWorldSeed(String(Math.floor(Math.random() * 2147483647)));
                  handleSelectPreset('pangea');
                  setSuperflatCfg(createDefaultSuperflatConfig());
                }}
                className="px-3 py-1.5 rounded-md border border-emerald-500/60 bg-emerald-900/70 hover:bg-emerald-800/85 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus size={13} />
                <span>Criar Mundo</span>
              </button>
            </div>
          ) : (
            worlds.map((w, index) => {
              const isLaunching = launchingWorldId === w.id;

              return (
                <div
                  key={`menu-world-${w.id}-${index}`}
                  onClick={() => handleLaunchWorld(w)}
                  onDoubleClick={() => handleLaunchWorld(w)}
                  className="rounded-lg border border-[#c88a32]/55 hover:border-[#f0b454] bg-[#140e0a]/55 hover:bg-[#241911]/75 px-3 py-2 flex items-center justify-between gap-2 transition-all cursor-pointer group active:scale-[0.99] shadow-[0_3px_10px_rgba(0,0,0,0.42)]"
                  title="Clique para entrar neste mundo"
                >
                  {/* Nome simples do mundo */}
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {isLaunching ? (
                      <div className="w-3.5 h-3.5 border-2 border-amber-300 border-t-transparent rounded-full animate-spin shrink-0" />
                    ) : (
                      <Play
                        size={13}
                        fill="currentColor"
                        className="text-emerald-400/85 group-hover:text-emerald-300 shrink-0 transition-colors"
                      />
                    )}
                    <span className="font-semibold text-[13.5px] sm:text-sm text-[#f5ebd9] group-hover:text-white truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                      {w.name}
                    </span>
                  </div>

                  {/* Ações discretas (Configurar / Excluir) */}
                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {deletingWorldId === w.id ? (
                      <div className="flex items-center gap-1 bg-red-950/85 border border-red-500/70 px-1.5 py-0.5 rounded">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteWorld(w.id);
                            setDeletingWorldId(null);
                          }}
                          className="bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded cursor-pointer"
                        >
                          Sim
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeletingWorldId(null);
                          }}
                          className="bg-stone-700 hover:bg-stone-600 text-stone-200 text-[10px] px-1.5 py-0.5 rounded cursor-pointer"
                        >
                          Não
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfiguringWorldId(w.id);
                          }}
                          className="p-1 rounded text-stone-300/70 hover:text-amber-300 hover:bg-black/30 opacity-75 group-hover:opacity-100 transition-all cursor-pointer"
                          title="Configurações do Mundo"
                        >
                          <Settings size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeletingWorldId(w.id);
                          }}
                          className="p-1 rounded text-stone-300/70 hover:text-red-400 hover:bg-black/30 opacity-75 group-hover:opacity-100 transition-all cursor-pointer"
                          title="Excluir mundo"
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <form onSubmit={handleCreate} className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3">
          {/* Nome e Seed */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#1d140e]/85 border border-[#7c5933]/55 p-3 rounded-lg">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#e9d2af] mb-1">
                Nome do Mundo
              </label>
              <input
                type="text"
                autoFocus
                value={newWorldName}
                onChange={(e) => setNewWorldName(e.target.value)}
                placeholder="Novo Mundo"
                className="w-full bg-[#120d09] border border-[#7c5933]/65 rounded-md px-2.5 py-1.5 text-sm font-bold text-white focus:outline-none focus:border-[#d4973e]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#e9d2af]">
                  Semente (Seed)
                </label>
                <button
                  type="button"
                  onClick={randomizeSeed}
                  className="flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer"
                >
                  <Dices size={12} />
                  <span>Aleatória</span>
                </button>
              </div>
              <input
                type="text"
                value={newWorldSeed}
                onChange={(e) => setNewWorldSeed(e.target.value)}
                placeholder="Aleatória se vazio"
                className="w-full bg-[#120d09] border border-[#7c5933]/65 rounded-md px-2.5 py-1.5 text-sm font-mono text-emerald-300 focus:outline-none focus:border-[#d4973e]"
              />
            </div>

            {/* Modo de Jogo & Drop de Blocos */}
            <div className="sm:col-span-2 pt-2.5 border-t border-[#7c5933]/40 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="flex items-center justify-between bg-[#150f0b]/90 border border-[#7c5933]/45 p-2.5 rounded-lg">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 block">
                    Modo de Jogo
                  </span>
                  <span className="text-[10px] text-stone-400">Sobrevivência ou Criativo</span>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setNewWorldGameMode('survival')}
                    className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer ${
                      newWorldGameMode === 'survival'
                        ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                        : 'bg-stone-800 text-stone-300 border-stone-700'
                    }`}
                  >
                    Sobrevivência
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewWorldGameMode('creative')}
                    className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer ${
                      newWorldGameMode === 'creative'
                        ? 'bg-purple-500 text-slate-950 border-purple-300'
                        : 'bg-stone-800 text-stone-300 border-stone-700'
                    }`}
                  >
                    Criativo
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between bg-[#150f0b]/90 border border-[#7c5933]/45 p-2.5 rounded-lg">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300 block">
                    Drop de Blocos 3D
                  </span>
                  <span className="text-[10px] text-stone-400">Física realista ao quebrar</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNewWorldBlockDrops((prev) => !prev)}
                  className={`relative inline-flex h-5 w-10 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    newWorldBlockDrops ? 'bg-emerald-500' : 'bg-stone-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                      newWorldBlockDrops ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="sm:col-span-2 flex items-center justify-between gap-2 bg-[#150f0b]/90 border border-emerald-500/35 p-2.5 rounded-lg">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 block">
                    Limite de Entidades
                  </span>
                  <span className="text-[10px] text-stone-400">
                    Máximo permitido (0 a {MAX_ENTITIES_HARD_CEILING})
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={MAX_ENTITIES_HARD_CEILING}
                    step={1}
                    value={newWorldMaxEntitiesInput}
                    onChange={(e) => setNewWorldMaxEntitiesInput(e.target.value)}
                    onBlur={() => {
                      const sanitized = sanitizeMaxEntities(
                        newWorldMaxEntitiesInput.trim() === ''
                          ? maxEntities
                          : Number(newWorldMaxEntitiesInput)
                      );
                      setNewWorldMaxEntitiesInput(String(sanitized));
                    }}
                    className="w-20 bg-stone-950 border border-emerald-500/60 rounded px-2 py-1 text-xs font-mono font-bold text-emerald-300 text-right focus:outline-none"
                  />
                  <span className="text-[11px] font-mono text-stone-400">entidades</span>
                </div>
              </div>
            </div>
          </div>

          {/* Padrão de Mundo */}
          <div className="bg-[#1d140e]/85 border border-[#7c5933]/55 p-3 rounded-lg space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#f6e4c1]">
                Padrão de Geração
              </h3>
              <span className="px-2 py-0.5 rounded bg-[#140e0a] border border-[#7c5933]/60 text-[11px] font-semibold text-emerald-400">
                {WORLD_GENERATION_PRESETS[selectedPreset].name}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {PRESET_ORDER.map((presetId) => {
                const meta = WORLD_GENERATION_PRESETS[presetId];
                const isSelected = selectedPreset === presetId;
                return (
                  <button
                    key={presetId}
                    type="button"
                    onClick={() => handleSelectPreset(presetId)}
                    className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-950/60 border-emerald-400 shadow'
                        : 'bg-[#150f0b]/85 border-[#7c5933]/50 hover:border-[#c88a32]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-white">{meta.name}</span>
                      {isSelected && (
                        <span className="w-4 h-4 rounded-full bg-emerald-500 text-stone-950 flex items-center justify-center">
                          <Check size={10} strokeWidth={3} />
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-emerald-400/90 leading-tight mt-0.5">
                      {meta.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Configurador Específico */}
          {selectedPreset === 'superflat' ? (
            <div className="bg-[#1d140e]/85 border border-purple-500/45 p-3 rounded-lg space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#7c5933]/40 pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                  <Layers size={14} />
                  <span>Camadas do Superplano</span>
                </span>
                <div className="flex flex-wrap gap-1">
                  {SUPERFLAT_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.name}
                      type="button"
                      onClick={() =>
                        setSuperflatCfg((prev) => ({
                          ...prev,
                          ...tpl.config,
                        }))
                      }
                      className="px-2 py-0.5 rounded bg-[#140e0a] hover:bg-[#312319] border border-[#7c5933]/60 text-[10px] font-semibold text-stone-200 cursor-pointer"
                      title={tpl.desc}
                    >
                      {tpl.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="bg-[#150f0b]/90 border border-[#7c5933]/45 p-2.5 rounded-lg">
                  <div className="flex justify-between text-[11px] font-bold mb-1">
                    <span className="text-stone-200">Altura Base</span>
                    <span className="font-mono text-purple-300">
                      Y ={' '}
                      {superflatCfg.hasBedrockFloor
                        ? superflatCfg.surfaceThickness +
                          superflatCfg.subsoilThickness +
                          superflatCfg.deepThickness
                        : superflatCfg.surfaceY + 358}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="-40"
                    max="140"
                    step="1"
                    value={superflatCfg.surfaceY}
                    onChange={(e) =>
                      setSuperflatCfg((s) => ({ ...s, surfaceY: parseInt(e.target.value, 10) }))
                    }
                    className="w-full accent-purple-500 cursor-pointer"
                  />
                </div>

                <div className="bg-[#150f0b]/90 border border-[#7c5933]/45 p-2.5 rounded-lg space-y-1.5">
                  <div className="flex justify-between text-[11px] font-bold">
                    <span className="text-emerald-300">1. Superfície</span>
                    <span className="font-mono text-stone-300">{superflatCfg.surfaceThickness}m</span>
                  </div>
                  <select
                    value={superflatCfg.surfaceBlock}
                    onChange={(e) =>
                      setSuperflatCfg((s) => ({ ...s, surfaceBlock: e.target.value }))
                    }
                    className="w-full bg-stone-900 border border-stone-700 rounded p-1 text-[11px] text-white"
                  >
                    {SUPERFLAT_BLOCK_OPTIONS.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="range"
                    min="1"
                    max="12"
                    step="1"
                    value={superflatCfg.surfaceThickness}
                    onChange={(e) =>
                      setSuperflatCfg((s) => ({
                        ...s,
                        surfaceThickness: parseInt(e.target.value, 10),
                      }))
                    }
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                </div>

                <div className="bg-[#150f0b]/90 border border-[#7c5933]/45 p-2.5 rounded-lg space-y-1.5">
                  <div className="flex justify-between text-[11px] font-bold">
                    <span className="text-amber-300">2. Subsolo</span>
                    <span className="font-mono text-stone-300">{superflatCfg.subsoilThickness}m</span>
                  </div>
                  <select
                    value={superflatCfg.subsoilBlock}
                    onChange={(e) =>
                      setSuperflatCfg((s) => ({ ...s, subsoilBlock: e.target.value }))
                    }
                    className="w-full bg-stone-900 border border-stone-700 rounded p-1 text-[11px] text-white"
                  >
                    {SUPERFLAT_BLOCK_OPTIONS.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="range"
                    min="0"
                    max="32"
                    step="1"
                    value={superflatCfg.subsoilThickness}
                    onChange={(e) =>
                      setSuperflatCfg((s) => ({
                        ...s,
                        subsoilThickness: parseInt(e.target.value, 10),
                      }))
                    }
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>

                <div className="bg-[#150f0b]/90 border border-[#7c5933]/45 p-2.5 rounded-lg space-y-1.5">
                  <div className="flex justify-between text-[11px] font-bold">
                    <span className="text-cyan-300">3. Rocha Profunda</span>
                    <span className="font-mono text-stone-300">{superflatCfg.deepThickness}m</span>
                  </div>
                  <select
                    value={superflatCfg.deepBlock}
                    onChange={(e) =>
                      setSuperflatCfg((s) => ({ ...s, deepBlock: e.target.value }))
                    }
                    className="w-full bg-stone-900 border border-stone-700 rounded p-1 text-[11px] text-white"
                  >
                    {SUPERFLAT_BLOCK_OPTIONS.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="range"
                    min="4"
                    max="200"
                    step="4"
                    value={superflatCfg.deepThickness}
                    onChange={(e) =>
                      setSuperflatCfg((s) => ({
                        ...s,
                        deepThickness: parseInt(e.target.value, 10),
                      }))
                    }
                    className="w-full accent-cyan-500 cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {[
                  { key: 'hasBedrockFloor' as const, label: 'Base Bedrock' },
                  { key: 'allowTerrainVariation' as const, label: 'Ondulações' },
                  { key: 'generateTrees' as const, label: 'Árvores' },
                  { key: 'generateVegetation' as const, label: 'Vegetação' },
                  { key: 'generateCaves' as const, label: 'Cavernas' },
                  { key: 'generateWater' as const, label: 'Água' },
                ].map((opt) => {
                  const active = superflatCfg[opt.key];
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() =>
                        setSuperflatCfg((s) => ({ ...s, [opt.key]: !s[opt.key] }))
                      }
                      className={`px-2 py-1.5 rounded border text-[11px] font-semibold flex items-center justify-between cursor-pointer ${
                        active
                          ? 'bg-purple-950/60 border-purple-400 text-white'
                          : 'bg-[#150f0b]/80 border-[#7c5933]/45 text-stone-400'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {active && <Check size={12} className="text-purple-300" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="bg-[#1d140e]/85 border border-[#7c5933]/55 p-3 rounded-lg space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#f4dfbb]">
                  <Sparkles size={13} className="text-emerald-400" />
                  <span>Canais da Seed (Geografia Imutável)</span>
                </span>
                <span className="text-[10px] font-mono text-emerald-400">
                  {newWorldSeed.trim() ? `#${previewSeedChannels.masterSeed}` : 'Prévia #1337'}
                </span>
              </div>
              <p className="text-[10px] text-stone-400 leading-snug">
                Planícies e montanhas dos 14 reinos nunca mudam. A seed ajusta micro-relevos, posições de detalhes e a maneira como a vegetação cresce.
              </p>
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                <div className="bg-[#150f0b]/90 p-2 rounded border border-[#7c5933]/40">
                  <div className="text-[10px] font-bold text-emerald-300">Micro-Relevo</div>
                  <div className="text-[10px] font-mono text-stone-300 truncate">{previewSeedChannels.microReliefSeed}</div>
                </div>
                <div className="bg-[#150f0b]/90 p-2 rounded border border-[#7c5933]/40">
                  <div className="text-[10px] font-bold text-amber-300">Detalhes</div>
                  <div className="text-[10px] font-mono text-stone-300 truncate">{previewSeedChannels.detailSeed}</div>
                </div>
                <div className="bg-[#150f0b]/90 p-2 rounded border border-[#7c5933]/40">
                  <div className="text-[10px] font-bold text-cyan-300">Vegetação</div>
                  <div className="text-[10px] font-mono text-stone-300 truncate">{previewSeedChannels.vegetationSeed}</div>
                </div>
              </div>
            </div>
          )}

          {/* Ações do Formulário */}
          <div className="flex gap-2.5 pt-1 shrink-0">
            <button
              type="button"
              onClick={() => setIsCreating(false)}
              className="flex-1 bg-[#36281d] hover:bg-[#493627] text-[#eed9b7] py-2 rounded-lg text-xs font-bold uppercase border border-[#7c5933]/65 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-1 bg-gradient-to-b from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white py-2 rounded-lg text-xs font-bold uppercase shadow cursor-pointer"
            >
              Criar Mundo
            </button>
          </div>
        </form>
      )}

      <WorldSettingsModal
        world={configuringWorld}
        isOpen={!!configuringWorld}
        onClose={() => setConfiguringWorldId(null)}
      />
    </div>
  );
}
