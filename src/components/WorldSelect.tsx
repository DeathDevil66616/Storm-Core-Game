import React, { useState } from 'react';
import { useNavigationStore } from '../store/navigationStore';
import { useWorldStore } from '../store/worldStore';
import { useSettingsStore } from '../store/settingsStore';
import {
  ArrowLeft,
  Plus,
  Globe,
  Trash2,
  Dices,
  Settings,
  Play,
  Package,
  Sun,
  Clock,
  Blocks,
  Compass,
  Mountain,
  Layers,
  Check,
  Sparkles,
} from 'lucide-react';
import { WorldSettingsModal } from './WorldSettingsModal';
import {
  WorldGenerationPresetId,
  WORLD_GENERATION_PRESETS,
  AbstractGeographicParams,
  SuperflatConfig,
  getPresetGeographicParams,
  createDefaultSuperflatConfig,
} from '../world/WorldSettings';
import { deriveWorldSeedChannels, parseSeed } from '../world/seed';
import {
  MAX_ENTITIES_HARD_CEILING,
  sanitizeMaxEntities,
} from '../world/EntityPopulationManager';

const SUPERFLAT_BLOCK_OPTIONS: Array<{ id: string; label: string; color: string }> = [
  { id: 'sc:grass_block', label: 'Bloco de Grama', color: '#4d9e34' },
  { id: 'sc:dirt', label: 'Terra', color: '#79553a' },
  { id: 'sc:coarse_dirt', label: 'Terra Grossa', color: '#65462f' },
  { id: 'sc:stone', label: 'Pedra', color: '#7d7d7d' },
  { id: 'sc:deepslate', label: 'Ardósia Profunda (Deepslate)', color: '#4a4a4f' },
  { id: 'sc:sand', label: 'Areia', color: '#dbcfa0' },
  { id: 'sc:sandstone', label: 'Arenito', color: '#d5c48c' },
  { id: 'sc:red_sand', label: 'Areia Vermelha', color: '#b85d29' },
  { id: 'sc:red_sandstone', label: 'Arenito Vermelho', color: '#a64d1f' },
  { id: 'sc:terracotta', label: 'Terracota', color: '#985f45' },
  { id: 'sc:snow_block', label: 'Bloco de Neve', color: '#f0f7fa' },
  { id: 'sc:ice', label: 'Gelo Compacto', color: '#91b9f7' },
  { id: 'sc:clay', label: 'Argila', color: '#9ea4b0' },
  { id: 'sc:gravel', label: 'Cascalho', color: '#837f7e' },
  { id: 'sc:limestone', label: 'Calcário', color: '#c9c3b1' },
  { id: 'sc:marble', label: 'Mármore', color: '#e6e4e0' },
  { id: 'sc:granite', label: 'Granito', color: '#9a6b56' },
  { id: 'sc:basalt', label: 'Basalto', color: '#3b3a3f' },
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
    name: 'Plataforma de Construção (Pedra)',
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

export function WorldSelect() {
  const setGameState = useNavigationStore((s) => s.setGameState);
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

  const handleLaunchWorld = (world: (typeof worlds)[0]) => {
    if (!world || loadingPhase !== 'idle') return;
    setLaunchingWorldId(world.id);
    loadWorld(world);
  };

  const configuringWorld = worlds.find((w) => w.id === configuringWorldId) || null;

  const randomizeSeed = () => {
    setNewWorldSeed(String(Math.floor(Math.random() * 2147483647)));
  };

  const handleSelectPreset = (presetId: WorldGenerationPresetId) => {
    setSelectedPreset(presetId);
    setGeoParams(getPresetGeographicParams(presetId));
  };

  const formatWorldTime = (fraction: number = 0.35) => {
    const totalMinutes = Math.floor(fraction * 24 * 60);
    const hours = Math.floor(totalMinutes / 60) % 24;
    const minutes = totalMinutes % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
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

  const renderPresetBadgeIcon = (presetId: WorldGenerationPresetId) => {
    if (presetId === 'superflat') {
      return <Layers size={18} className="text-purple-400" />;
    }
    return <Globe size={18} className="text-emerald-400" />;
  };

  return (
    <div className="absolute inset-0 bg-stone-900 z-20 flex flex-col p-4 sm:p-6 text-stone-100">
      <div className="flex items-center gap-4 mb-5">
        <button
          onClick={() => {
            if (isCreating) {
              setIsCreating(false);
            } else {
              setGameState('menu');
            }
          }}
          className="p-3 bg-stone-800 rounded-lg text-stone-300 hover:text-white transition-colors border-b-4 border-stone-950 active:border-b-0 active:translate-y-1 cursor-pointer"
        >
          <ArrowLeft size={24} />
        </button>
        <div>
          <h2 className="text-2xl font-bold uppercase tracking-wider">
            {isCreating ? 'Criar Novo Mundo — Configuração Global' : 'Selecionar Mundo'}
          </h2>
          <p className="text-xs text-stone-400">
            {isCreating
              ? 'Escolha a macrogeografia, seed e parâmetros estruturais do gerador global.'
              : 'Cada mundo possui suas próprias configurações persistentes de macrogeografia, texturas e shaders.'}
          </p>
        </div>
      </div>

      {!isCreating ? (
        <div className="flex-1 flex flex-col gap-4 overflow-y-auto pb-4">
          <button
            onClick={() => {
              setIsCreating(true);
              setNewWorldName('Novo Mundo');
              setNewWorldSeed(String(Math.floor(Math.random() * 2147483647)));
              handleSelectPreset('pangea');
              setSuperflatCfg(createDefaultSuperflatConfig());
            }}
            className="w-full bg-green-600/20 hover:bg-green-600/30 text-green-400 p-5 rounded-xl border-2 border-dashed border-green-600/50 flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Plus size={30} />
            <span className="font-bold uppercase tracking-wider text-sm">Criar Novo Mundo</span>
          </button>

          {worlds.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-stone-500 font-medium">
              Nenhum mundo criado.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {worlds.map((w, index) => {
                const modBlocksCount = Object.keys(w.modifiedBlocks || {}).length;
                const activePackName = w.settings?.texturePackId || 'Padrão Storm Core';
                const timeStr = formatWorldTime(w.settings?.timeOfDay ?? 0.35);
                const presetId: WorldGenerationPresetId = w.settings?.worldPreset || 'pangea';
                const presetMeta =
                  presetId === 'superflat'
                    ? WORLD_GENERATION_PRESETS.superflat
                    : WORLD_GENERATION_PRESETS.pangea;
                const lastSavedStr = w.lastSavedAt
                  ? new Date(w.lastSavedAt).toLocaleDateString([], {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : 'Recente';

                const isLaunching = launchingWorldId === w.id;

                return (
                  <div
                    key={`world-item-${w.id}-${index}`}
                    onClick={() => handleLaunchWorld(w)}
                    onDoubleClick={() => handleLaunchWorld(w)}
                    className="bg-stone-800/90 border border-stone-700/80 hover:border-green-500/80 hover:bg-stone-800 p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-l-4 border-l-green-500 transition-all shadow-md cursor-pointer group active:scale-[0.99]"
                    title="Clique em qualquer lugar do card para iniciar este mundo"
                  >
                    <div className="flex items-start gap-4 pointer-events-none">
                      <div className="w-12 h-12 bg-stone-700 rounded-xl flex items-center justify-center text-stone-300 shrink-0 mt-0.5 group-hover:bg-green-600/20 group-hover:text-green-400 transition-colors">
                        {renderPresetBadgeIcon(presetId)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <h3 className="font-bold text-lg text-white group-hover:text-green-300 transition-colors">{w.name}</h3>
                          <span className="px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-600/40 text-[11px] font-semibold text-emerald-300">
                            {presetMeta.name}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-stone-900 border border-stone-700 text-[11px] font-mono text-stone-300">
                            Seed: {w.seed ?? 1337}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 text-xs text-stone-400 mt-1.5 flex-wrap">
                          <span className="flex items-center gap-1 text-cyan-300">
                            <Package size={13} />
                            <span>{activePackName}</span>
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1 text-amber-300">
                            <Sun size={13} />
                            <span>Hora: {timeStr}</span>
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1 text-stone-300">
                            <Blocks size={13} />
                            <span>{modBlocksCount} blocos alterados</span>
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1 text-stone-400">
                            <Clock size={13} />
                            <span>Salvo: {lastSavedStr}</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfiguringWorldId(w.id);
                        }}
                        className="bg-stone-700 hover:bg-stone-600 text-stone-200 hover:text-white px-3.5 py-2.5 rounded-lg transition-colors flex items-center gap-1.5 font-bold text-xs uppercase border border-stone-600 cursor-pointer shadow"
                        title="Configurações do Mundo (Geografia, Texturas, Shaders, Atmosfera)"
                      >
                        <Settings size={16} className="text-amber-400" />
                        <span>Configurações</span>
                      </button>

                      {deletingWorldId === w.id ? (
                        <div className="flex items-center gap-1.5 bg-red-950/80 border border-red-600/70 px-2.5 py-1.5 rounded-lg">
                          <span className="text-xs text-red-200 font-semibold">Excluir?</span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteWorld(w.id);
                              setDeletingWorldId(null);
                            }}
                            className="bg-red-600 hover:bg-red-500 text-white text-xs font-bold px-2.5 py-1 rounded transition-colors cursor-pointer"
                          >
                            Sim
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeletingWorldId(null);
                            }}
                            className="bg-stone-700 hover:bg-stone-600 text-stone-300 text-xs px-2 py-1 rounded transition-colors cursor-pointer"
                          >
                            Não
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeletingWorldId(w.id);
                          }}
                          className="bg-stone-700 hover:bg-red-600 text-stone-300 hover:text-white p-2.5 rounded-lg transition-colors border border-stone-600 cursor-pointer"
                          title="Excluir mundo"
                        >
                          <Trash2 size={18} />
                        </button>
                      )}

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleLaunchWorld(w);
                        }}
                        disabled={isLaunching}
                        className="bg-green-600 hover:bg-green-500 active:scale-95 text-white px-5 py-2.5 rounded-lg font-bold uppercase text-xs flex items-center gap-1.5 transition-all shadow-lg shadow-green-950/40 cursor-pointer disabled:opacity-75"
                      >
                        {isLaunching ? (
                          <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <Play size={14} fill="currentColor" />
                        )}
                        <span>{isLaunching ? 'Carregando...' : 'Jogar'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleCreate}
          className="flex-1 overflow-y-auto pr-1 pb-6 max-w-5xl mx-auto w-full flex flex-col gap-5"
        >
          {/* Linha 1: Nome do Mundo e Semente (Seed) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-stone-800/80 border border-stone-700/80 p-4 rounded-xl">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-300 mb-1.5">
                Nome do Mundo
              </label>
              <input
                type="text"
                autoFocus
                value={newWorldName}
                onChange={(e) => setNewWorldName(e.target.value)}
                placeholder="Novo Mundo"
                className="w-full bg-stone-900 border border-stone-700 rounded-lg p-2.5 text-base font-bold text-white focus:outline-none focus:border-green-500 transition-colors"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-300">
                  Semente do Mundo (Seed)
                </label>
                <button
                  type="button"
                  onClick={randomizeSeed}
                  className="flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 font-semibold transition-colors cursor-pointer"
                >
                  <Dices size={14} />
                  <span>Gerar Aleatória</span>
                </button>
              </div>
              <input
                type="text"
                value={newWorldSeed}
                onChange={(e) => setNewWorldSeed(e.target.value)}
                placeholder="Deixe em branco para aleatória"
                className="w-full bg-stone-900 border border-stone-700 rounded-lg p-2.5 text-base font-mono text-emerald-300 focus:outline-none focus:border-green-500 transition-colors"
              />
            </div>

            {/* Modo de Jogo & Drop de Blocos 3D */}
            <div className="md:col-span-2 pt-3 border-t border-stone-700/80 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex items-center justify-between bg-stone-900/80 border border-stone-700/80 p-3 rounded-xl">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-300 block">
                    Modo de Jogo
                  </span>
                  <span className="text-[11px] text-stone-400">
                    Sobrevivência inclui vida, fome, fôlego e consumo de blocos.
                  </span>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setNewWorldGameMode('survival')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                      newWorldGameMode === 'survival'
                        ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                        : 'bg-stone-800 text-stone-300 border-stone-700 hover:bg-stone-700'
                    }`}
                  >
                    Sobrevivência
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewWorldGameMode('creative')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                      newWorldGameMode === 'creative'
                        ? 'bg-purple-500 text-slate-950 border-purple-300'
                        : 'bg-stone-800 text-stone-300 border-stone-700 hover:bg-stone-700'
                    }`}
                  >
                    Criativo
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between bg-stone-900/80 border border-stone-700/80 p-3 rounded-xl">
                <div className="pr-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-300 block">
                    Drop de Blocos e Itens 3D
                  </span>
                  <span className="text-[11px] text-stone-400">
                    Queda de blocos e itens em 3D com física realista ao quebrar.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setNewWorldBlockDrops((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    newWorldBlockDrops ? 'bg-emerald-500' : 'bg-stone-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                      newWorldBlockDrops ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Limite Máximo de Geração de Entidades */}
              <div className="md:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-stone-900/80 border border-emerald-500/40 p-3.5 rounded-xl">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-300 block">
                    Limite Máximo de Geração de Entidades
                  </span>
                  <span className="text-[11px] text-stone-400">
                    Digite o valor máximo permitido para a geração de entidades no mundo (0 a {MAX_ENTITIES_HARD_CEILING}).
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                      className="w-24 bg-stone-950 border-2 border-emerald-500/60 focus:border-emerald-400 rounded-lg px-2.5 py-1.5 text-sm font-mono font-black text-emerald-300 text-right focus:outline-none"
                    />
                    <span className="text-xs font-mono text-stone-400">entidades</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Linha 2: Modo de Geração do Mundo */}
          <div className="bg-stone-800/80 border border-stone-700/80 p-4 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                  Padrão de Geração do Mundo
                </h3>
                <p className="text-xs text-stone-400">
                  Todos os mundos padrão seguem o continente único dos 14 Reinos, variando apenas pela Seed.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-stone-900 border border-stone-700 text-xs font-semibold text-emerald-400">
                {WORLD_GENERATION_PRESETS[selectedPreset].name}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PRESET_ORDER.map((presetId) => {
                const meta = WORLD_GENERATION_PRESETS[presetId];
                const isSelected = selectedPreset === presetId;
                return (
                  <button
                    key={presetId}
                    type="button"
                    onClick={() => handleSelectPreset(presetId)}
                    className={`p-3.5 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-950/50 border-emerald-400 shadow-lg shadow-emerald-950/40'
                        : 'bg-stone-900/80 border-stone-700/80 hover:border-stone-500'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="p-2 rounded-lg bg-stone-800 border border-stone-700">
                          {renderPresetBadgeIcon(presetId)}
                        </div>
                        {isSelected && (
                          <span className="w-5 h-5 rounded-full bg-emerald-500 text-stone-950 flex items-center justify-center">
                            <Check size={13} strokeWidth={3} />
                          </span>
                        )}
                      </div>
                      <div className="font-bold text-sm text-white">{meta.name}</div>
                      <div className="text-[11px] font-medium text-emerald-400/90 mt-0.5">
                        {meta.subtitle}
                      </div>
                      <p className="text-[11px] text-stone-400 mt-2 leading-relaxed">
                        {meta.description}
                      </p>
                    </div>

                    <div className="mt-3 pt-2 border-t border-stone-800 flex flex-wrap gap-1">
                      {meta.highlights.map((h) => (
                        <span
                          key={h}
                          className="px-1.5 py-0.5 rounded bg-stone-800/90 text-[10px] text-stone-300"
                        >
                          {h}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Linha 3: Configurador Específico (Superplano vs Parâmetros Geográficos Abstratos) */}
          {selectedPreset === 'superflat' ? (
            <div className="bg-stone-800/80 border border-purple-500/40 p-4 rounded-xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-700 pb-3">
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-purple-300 flex items-center gap-2">
                    <Layers size={16} />
                    <span>Configuração Estrutural do Superplano</span>
                  </h3>
                  <p className="text-xs text-stone-400">
                    Personalize a altura da superfície, materiais e espessura das camadas subterrâneas e elementos opcionais.
                  </p>
                </div>

                {/* Templates rápidos */}
                <div className="flex flex-wrap gap-1.5">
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
                      className="px-2.5 py-1 rounded-lg bg-stone-900 hover:bg-stone-700 border border-stone-700 text-[11px] font-semibold text-stone-200 transition-colors cursor-pointer"
                      title={tpl.desc}
                    >
                      {tpl.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Altura da Superfície & Resumo Visual de Camadas */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-stone-900/90 border border-stone-700/80 p-3.5 rounded-xl flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-xs font-bold text-stone-200">Altura da Superfície</span>
                      <span className="px-2 py-0.5 rounded bg-purple-950 border border-purple-500/40 font-mono text-xs font-bold text-purple-300">
                        Y ={' '}
                        {superflatCfg.hasBedrockFloor
                          ? superflatCfg.surfaceThickness +
                            superflatCfg.subsoilThickness +
                            superflatCfg.deepThickness
                          : superflatCfg.surfaceY + 358}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-400 mb-3">
                      Camada mais funda (Bedrock) = Y = 0; camadas acima lidas positivamente.
                    </p>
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
                  <div className="flex justify-between text-[10px] text-stone-500 font-mono mt-1">
                    <span>Base Y = 0</span>
                    <span>
                      Topo Y ={' '}
                      {superflatCfg.hasBedrockFloor
                        ? superflatCfg.surfaceThickness +
                          superflatCfg.subsoilThickness +
                          superflatCfg.deepThickness
                        : superflatCfg.surfaceY + 358}
                    </span>
                    <span>+140m</span>
                  </div>
                </div>

                {/* Camada 1: Superfície */}
                <div className="bg-stone-900/90 border border-stone-700/80 p-3.5 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-300">1. Camada Superficial</span>
                    <span className="text-[11px] font-mono text-stone-300">
                      {superflatCfg.surfaceThickness} {superflatCfg.surfaceThickness === 1 ? 'bloco' : 'blocos'}
                    </span>
                  </div>
                  <select
                    value={superflatCfg.surfaceBlock}
                    onChange={(e) =>
                      setSuperflatCfg((s) => ({ ...s, surfaceBlock: e.target.value }))
                    }
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg p-2 text-xs font-semibold text-white"
                  >
                    {SUPERFLAT_BLOCK_OPTIONS.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                  <div>
                    <div className="flex justify-between text-[10px] text-stone-400 mb-1">
                      <span>Espessura</span>
                      <span>{superflatCfg.surfaceThickness}m</span>
                    </div>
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
                </div>

                {/* Camada 2: Subsolo */}
                <div className="bg-stone-900/90 border border-stone-700/80 p-3.5 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-300">2. Camada de Subsolo</span>
                    <span className="text-[11px] font-mono text-stone-300">
                      {superflatCfg.subsoilThickness} {superflatCfg.subsoilThickness === 1 ? 'bloco' : 'blocos'}
                    </span>
                  </div>
                  <select
                    value={superflatCfg.subsoilBlock}
                    onChange={(e) =>
                      setSuperflatCfg((s) => ({ ...s, subsoilBlock: e.target.value }))
                    }
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg p-2 text-xs font-semibold text-white"
                  >
                    {SUPERFLAT_BLOCK_OPTIONS.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                  <div>
                    <div className="flex justify-between text-[10px] text-stone-400 mb-1">
                      <span>Profundidade</span>
                      <span>{superflatCfg.subsoilThickness}m</span>
                    </div>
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
                </div>

                {/* Camada 3: Rocha Profunda */}
                <div className="bg-stone-900/90 border border-stone-700/80 p-3.5 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-cyan-300">3. Camada Inferior</span>
                    <span className="text-[11px] font-mono text-stone-300">
                      {superflatCfg.deepThickness} blocos
                    </span>
                  </div>
                  <select
                    value={superflatCfg.deepBlock}
                    onChange={(e) =>
                      setSuperflatCfg((s) => ({ ...s, deepBlock: e.target.value }))
                    }
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg p-2 text-xs font-semibold text-white"
                  >
                    {SUPERFLAT_BLOCK_OPTIONS.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                  <div>
                    <div className="flex justify-between text-[10px] text-stone-400 mb-1">
                      <span>Profundidade</span>
                      <span>{superflatCfg.deepThickness}m</span>
                    </div>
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
              </div>

              {/* Opções de Bedrock, Variações de Terreno e Elementos Naturais */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-1">
                {[
                  {
                    key: 'hasBedrockFloor' as const,
                    label: 'Base de Bedrock',
                    desc: 'Camada rochosa final',
                  },
                  {
                    key: 'allowTerrainVariation' as const,
                    label: 'Variações de Terreno',
                    desc: 'Ondulações suaves',
                  },
                  {
                    key: 'generateTrees' as const,
                    label: 'Gerar Árvores',
                    desc: 'Árvores na superfície',
                  },
                  {
                    key: 'generateVegetation' as const,
                    label: 'Gerar Vegetação',
                    desc: 'Grama alta e flores',
                  },
                  {
                    key: 'generateCaves' as const,
                    label: 'Gerar Cavernas',
                    desc: 'Sistemas subterrâneos',
                  },
                  {
                    key: 'generateWater' as const,
                    label: 'Gerar Água',
                    desc: 'Água se Y < 0',
                  },
                ].map((opt) => {
                  const active = superflatCfg[opt.key];
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() =>
                        setSuperflatCfg((s) => ({ ...s, [opt.key]: !s[opt.key] }))
                      }
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        active
                          ? 'bg-purple-950/50 border-purple-400 text-white'
                          : 'bg-stone-900/70 border-stone-700/70 text-stone-400 hover:border-stone-600'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full mb-1">
                        <span className="text-xs font-bold">{opt.label}</span>
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center ${
                            active ? 'bg-purple-500 text-white' : 'bg-stone-800'
                          }`}
                        >
                          {active && <Check size={11} />}
                        </span>
                      </div>
                      <span className="text-[10px] text-stone-400">{opt.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="bg-stone-800/80 border border-stone-700/80 p-4 rounded-xl space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles size={16} className="text-emerald-400 shrink-0" />
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-stone-100">
                      Sistema de Seeds — Canais Imutáveis por Território
                    </h4>
                    <p className="text-[11px] text-stone-400">
                      Planícies continuam estritamente planícies e montanhas continuam montanhas. A seed varia apenas micro-relevos, posições de detalhes e a maneira como a vegetação cresce.
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-md bg-stone-900 border border-stone-700 text-[11px] font-mono text-emerald-400 shrink-0">
                  {newWorldSeed.trim() ? `Seed #${previewSeedChannels.masterSeed}` : 'Prévia padrão #1337'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-stone-700/80">
                <div className="bg-stone-900/85 p-3 rounded-lg border border-stone-700/60 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-emerald-300 font-bold flex items-center gap-1.5">
                      <Mountain size={13} />
                      Micro-Relevo
                    </span>
                    <span className="font-mono text-stone-300 text-[11px]">
                      {previewSeedChannels.microReliefSeed}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-400 leading-snug">
                    Ondulações internas, cristas secundárias, meandros leves de rios e micro-dunas dentro de cada reino.
                  </p>
                </div>

                <div className="bg-stone-900/85 p-3 rounded-lg border border-stone-700/60 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-amber-300 font-bold flex items-center gap-1.5">
                      <Compass size={13} />
                      Detalhes & Subsolo
                    </span>
                    <span className="font-mono text-stone-300 text-[11px]">
                      {previewSeedChannels.detailSeed}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-400 leading-snug">
                    Posição de rochas, troncos caídos, câmaras de cavernas, estratos do solo e poços dos oásis.
                  </p>
                </div>

                <div className="bg-stone-900/85 p-3 rounded-lg border border-stone-700/60 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-cyan-300 font-bold flex items-center gap-1.5">
                      <Sparkles size={13} />
                      Vegetação (Estilo)
                    </span>
                    <span className="font-mono text-stone-300 text-[11px]">
                      {previewSeedChannels.vegetationSeed}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-400 leading-snug">
                    Agrupamento dos bosques, clareiras e formato das copas mantendo as espécies nativas de cada região.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Botões de Ação */}
          <div className="flex gap-4 pt-1">
            <button
              type="button"
              onClick={() => setIsCreating(false)}
              className="flex-1 bg-stone-700 hover:bg-stone-600 p-3.5 rounded-xl font-bold uppercase border-b-4 border-stone-950 active:border-b-0 active:translate-y-1 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-1 bg-green-600 hover:bg-green-500 text-white p-3.5 rounded-xl font-bold uppercase border-b-4 border-green-800 active:border-b-0 active:translate-y-1 transition-colors shadow-lg shadow-green-950/50 cursor-pointer"
            >
              Criar Mundo ({WORLD_GENERATION_PRESETS[selectedPreset].name})
            </button>
          </div>
        </form>
      )}

      {/* Modal de Configurações Dedicado por Mundo */}
      <WorldSettingsModal
        world={configuringWorld}
        isOpen={!!configuringWorld}
        onClose={() => setConfiguringWorldId(null)}
      />
    </div>
  );
}
