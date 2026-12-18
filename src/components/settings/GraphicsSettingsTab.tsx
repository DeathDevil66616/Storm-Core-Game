import React, { useState } from 'react';
import { Cpu, Layers, Activity, Package, Maximize2, Minimize2, Sparkles } from 'lucide-react';
import { useSettingsStore } from '../../store/settingsStore';
import { useNavigationStore } from '../../store/navigationStore';
import { getTilePreviewForResolution, TILE, TextureResolutionOption } from '../../world/TextureAtlas';
import { EXECUTION_PROFILES, ExecutionProfileId } from '../../utils/AdaptivePerformanceManager';
import {
  EntityPopulationManager,
  MAX_ENTITIES_HARD_CEILING,
  sanitizeMaxEntities,
} from '../../world/EntityPopulationManager';
import {
  GraphicsSettingsManager,
  GRAPHICS_PRESET_LABELS,
  type GraphicsQualityPreset,
  type ShadowQualityTier,
  type AmbientOcclusionMode,
  type TreeRenderingQuality,
  type ToneMappingMode,
  type AntiAliasingMode,
} from '../../settings/GraphicsSettingsManager';

export function GraphicsSettingsTab({ isOpen }: { isOpen: boolean }) {
  const isFullscreen = useNavigationStore((s) => s.isFullscreen);
  const toggleFullscreen = useNavigationStore((s) => s.toggleFullscreen);

  const renderDistance = useSettingsStore((s) => s.renderDistance);
  const setRenderDistance = useSettingsStore((s) => s.setRenderDistance);
  const horizonDistance = useSettingsStore((s) => s.horizonDistance);
  const setHorizonDistance = useSettingsStore((s) => s.setHorizonDistance);
  const distantVegetationDensity = useSettingsStore((s) => s.distantVegetationDensity);
  const setDistantVegetationDensity = useSettingsStore((s) => s.setDistantVegetationDensity);
  const textureResolution = useSettingsStore((s) => s.textureResolution);
  const setTextureResolution = useSettingsStore((s) => s.setTextureResolution);
  const greedyMeshingEnabled = useSettingsStore((s) => s.greedyMeshingEnabled);
  const setGreedyMeshingEnabled = useSettingsStore((s) => s.setGreedyMeshingEnabled);
  const lodDistanceFactor = useSettingsStore((s) => s.lodDistanceFactor);
  const setLodDistanceFactor = useSettingsStore((s) => s.setLodDistanceFactor);
  const executionProfile = useSettingsStore((s) => s.executionProfile);
  const setExecutionProfile = useSettingsStore((s) => s.setExecutionProfile);
  const adaptiveQualityEnabled = useSettingsStore((s) => s.adaptiveQualityEnabled);
  const setAdaptiveQualityEnabled = useSettingsStore((s) => s.setAdaptiveQualityEnabled);
  const vegetationEnabled = useSettingsStore((s) => s.vegetationEnabled);
  const setVegetationEnabled = useSettingsStore((s) => s.setVegetationEnabled);
  const maxEntities = useSettingsStore((s) => s.maxEntities);
  const setMaxEntities = useSettingsStore((s) => s.setMaxEntities);

  const [entityLimitInput, setEntityLimitInput] = useState<string>(() => String(maxEntities));
  const [entityBreakdown, setEntityBreakdown] = useState(() =>
    EntityPopulationManager.getInstance().getPopulationBreakdown()
  );
  const [gfxConfig, setGfxConfig] = useState(() => GraphicsSettingsManager.getInstance().getConfig());

  React.useEffect(() => {
    setGfxConfig(GraphicsSettingsManager.getInstance().getConfig());
    return GraphicsSettingsManager.getInstance().subscribe((next) => setGfxConfig({ ...next }));
  }, []);

  React.useEffect(() => {
    setEntityLimitInput(String(maxEntities));
  }, [maxEntities]);

  React.useEffect(() => {
    if (!isOpen) return;
    const updateStats = () => {
      setEntityBreakdown(EntityPopulationManager.getInstance().getPopulationBreakdown());
    };
    updateStats();
    const interval = setInterval(updateStats, 400);
    const unsub = EntityPopulationManager.getInstance().subscribe(() => updateStats());
    return () => {
      clearInterval(interval);
      unsub();
    };
  }, [isOpen]);

  const gfxMgr = GraphicsSettingsManager.getInstance();

  return (
    <div className="space-y-6">
      {/* Motor Gráfico Avançado */}
      <div className="bg-zinc-950/75 p-4 rounded-xl border border-sky-500/35 shadow-lg space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <label className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
              <Sparkles size={18} className="text-sky-400" />
              Motor Gráfico Avançado (PBR, GI, Sombras &amp; Atmosfera)
            </label>
            <p className="text-xs text-zinc-400 mt-1">
              Ajusta iluminação global, sombras em cascata, nuvens volumétricas, vegetação 3D e pós-processamento HDR em tempo real.
            </p>
          </div>
        </div>

        {/* 5 Presets de Qualidade */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {(['low', 'medium', 'high', 'ultra', 'extreme'] as GraphicsQualityPreset[]).map((pId) => {
            const meta = GRAPHICS_PRESET_LABELS[pId];
            const active = gfxConfig.preset === pId;
            return (
              <button
                key={pId}
                type="button"
                onClick={() => gfxMgr.applyPreset(pId)}
                className={`p-2 rounded-xl border text-left transition-all flex flex-col justify-between gap-1 cursor-pointer ${
                  active
                    ? 'bg-sky-950/60 border-sky-400 text-white shadow-md ring-1 ring-sky-400/40'
                    : 'bg-zinc-900/70 border-zinc-800 text-zinc-300 hover:border-zinc-600 hover:text-white'
                }`}
              >
                <span className="font-bold text-xs">{meta.label}</span>
                <span className="text-[10px] text-zinc-400 leading-tight">{meta.desc}</span>
              </button>
            );
          })}
        </div>

        {/* Interruptores Principais */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-zinc-800/80">
          {([
            { key: 'globalIllumination', label: 'Iluminação Global (GI / SSGI)' },
            { key: 'atmosphericScattering', label: 'Espalhamento Atmosférico (Rayleigh/Mie)' },
            { key: 'volumetricClouds', label: 'Nuvens Volumétricas & Cirrus' },
            { key: 'colorGrading', label: 'Color Grading Cinematográfico' },
          ] as const).map((item) => {
            const val = gfxConfig[item.key];
            return (
              <div key={item.key} className="flex items-center justify-between bg-zinc-900/75 px-3 py-2 rounded-lg border border-zinc-800">
                <span className="text-xs font-medium text-zinc-200">{item.label}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={val}
                  onClick={() => gfxMgr.updateConfig({ [item.key]: !val })}
                  className={`relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                    val ? 'bg-sky-500' : 'bg-zinc-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-200 ${
                      val ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>

        {/* Seletores de Subsistema */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-zinc-800/80">
          <div>
            <label className="text-[11px] font-semibold text-zinc-300 block mb-1">Qualidade das Sombras</label>
            <div className="grid grid-cols-4 gap-1">
              {(['low', 'medium', 'high', 'ultra'] as ShadowQualityTier[]).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => gfxMgr.updateConfig({ shadowQuality: tier })}
                  className={`py-1 rounded text-[11px] font-semibold border uppercase cursor-pointer ${
                    gfxConfig.shadowQuality === tier
                      ? 'bg-sky-600 text-white border-sky-400'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
                  }`}
                >
                  {tier === 'low' ? 'Baixa' : tier === 'medium' ? 'Média' : tier === 'high' ? 'Alta' : 'Ultra'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-zinc-300 block mb-1">Oclusão Ambiental</label>
            <div className="grid grid-cols-3 gap-1">
              {(['off', 'ssao', 'gtao'] as AmbientOcclusionMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => gfxMgr.updateConfig({ ambientOcclusion: mode })}
                  className={`py-1 rounded text-[11px] font-semibold border uppercase cursor-pointer ${
                    gfxConfig.ambientOcclusion === mode
                      ? 'bg-sky-600 text-white border-sky-400'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
                  }`}
                >
                  {mode === 'off' ? 'Off' : mode.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-zinc-300 block mb-1">Qualidade das Árvores</label>
            <div className="grid grid-cols-4 gap-1">
              {(['low', 'medium', 'high', 'ultra'] as TreeRenderingQuality[]).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => gfxMgr.updateConfig({ treeRenderingQuality: tier })}
                  className={`py-1 rounded text-[11px] font-semibold border uppercase cursor-pointer ${
                    gfxConfig.treeRenderingQuality === tier
                      ? 'bg-sky-600 text-white border-sky-400'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
                  }`}
                >
                  {tier === 'low' ? 'Baixa' : tier === 'medium' ? 'Média' : tier === 'high' ? 'Alta' : 'Ultra'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-zinc-300 block mb-1">Tone Mapping</label>
            <div className="grid grid-cols-4 gap-1">
              {(['aces', 'reinhard', 'cineon', 'linear'] as ToneMappingMode[]).map((tm) => (
                <button
                  key={tm}
                  type="button"
                  onClick={() => gfxMgr.updateConfig({ toneMapping: tm })}
                  className={`py-1 rounded text-[11px] font-semibold border uppercase cursor-pointer ${
                    gfxConfig.toneMapping === tm
                      ? 'bg-sky-600 text-white border-sky-400'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
                  }`}
                >
                  {tm}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-zinc-300 block mb-1">Anti-Aliasing</label>
            <div className="grid grid-cols-3 gap-1">
              {(['off', 'fxaa', 'taa'] as AntiAliasingMode[]).map((aa) => (
                <button
                  key={aa}
                  type="button"
                  onClick={() => gfxMgr.updateConfig({ antiAliasing: aa })}
                  className={`py-1 rounded text-[11px] font-semibold border uppercase cursor-pointer ${
                    gfxConfig.antiAliasing === aa
                      ? 'bg-sky-600 text-white border-sky-400'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
                  }`}
                >
                  {aa === 'off' ? 'Off' : aa.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Controles Contínuos (Sliders) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-zinc-800/80">
          <div>
            <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
              <span>Densidade das Nuvens</span>
              <span className="font-mono text-sky-300">{gfxConfig.cloudDensity.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0.2"
              max="1.8"
              step="0.05"
              value={gfxConfig.cloudDensity}
              onChange={(e) => gfxMgr.updateConfig({ cloudDensity: Number(e.target.value) })}
              className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-sky-500"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
              <span>Velocidade das Nuvens</span>
              <span className="font-mono text-sky-300">{gfxConfig.cloudSpeed.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min="0.1"
              max="3.0"
              step="0.05"
              value={gfxConfig.cloudSpeed}
              onChange={(e) => gfxMgr.updateConfig({ cloudSpeed: Number(e.target.value) })}
              className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-sky-500"
            />
          </div>

          <div className="bg-zinc-900/60 p-3 rounded-lg border border-zinc-800/80 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-zinc-200">
              <span className="font-semibold">Vegetação 3D (Grama e Plantas)</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sky-300">
                  {vegetationEnabled && gfxConfig.grassDensity > 0
                    ? `${gfxConfig.grassDensity.toFixed(2)}x`
                    : 'Desativada'}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={vegetationEnabled && gfxConfig.grassDensity > 0}
                  onClick={() => {
                    const nextEnabled = !(vegetationEnabled && gfxConfig.grassDensity > 0);
                    setVegetationEnabled(nextEnabled);
                    if (nextEnabled && gfxConfig.grassDensity <= 0) {
                      gfxMgr.updateConfig({ grassDensity: 1.0 });
                    }
                  }}
                  className={`relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                    vegetationEnabled && gfxConfig.grassDensity > 0 ? 'bg-emerald-500' : 'bg-zinc-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-200 ${
                      vegetationEnabled && gfxConfig.grassDensity > 0 ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
            <input
              type="range"
              min="0"
              max="2.5"
              step="0.1"
              value={vegetationEnabled ? gfxConfig.grassDensity : 0}
              onChange={(e) => {
                const val = Number(e.target.value);
                setVegetationEnabled(val > 0);
                gfxMgr.updateConfig({ grassDensity: val });
              }}
              className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-sky-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] text-zinc-300 mb-1.5 gap-2">
              <span>Movimento da Vegetação (Vento)</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sky-300">
                  {gfxConfig.grassAnimationIntensity > 0.02
                    ? `${gfxConfig.grassAnimationIntensity.toFixed(2)}x`
                    : 'Desligado'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    gfxMgr.updateConfig({
                      grassAnimationIntensity: gfxConfig.grassAnimationIntensity > 0.02 ? 0 : 1.0,
                    })
                  }
                  className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer transition-colors ${
                    gfxConfig.grassAnimationIntensity > 0.02
                      ? 'bg-emerald-600/80 text-white border-emerald-400/70'
                      : 'bg-zinc-800 text-zinc-400 border-zinc-700 hover:text-white'
                  }`}
                >
                  {gfxConfig.grassAnimationIntensity > 0.02 ? 'Ligado' : 'Desligado'}
                </button>
              </div>
            </div>
            <input
              type="range"
              min="0"
              max="2.0"
              step="0.05"
              value={gfxConfig.grassAnimationIntensity}
              onChange={(e) => gfxMgr.updateConfig({ grassAnimationIntensity: Number(e.target.value) })}
              className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-sky-500"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
              <span>Intensidade Solar</span>
              <span className="font-mono text-sky-300">{gfxConfig.sunIntensity.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0.4"
              max="2.2"
              step="0.05"
              value={gfxConfig.sunIntensity}
              onChange={(e) => gfxMgr.updateConfig({ sunIntensity: Number(e.target.value) })}
              className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-sky-500"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
              <span>Intensidade do Bloom HDR</span>
              <span className="font-mono text-sky-300">{gfxConfig.bloomIntensity.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0"
              max="1.5"
              step="0.02"
              value={gfxConfig.bloomIntensity}
              onChange={(e) => gfxMgr.updateConfig({ bloomIntensity: Number(e.target.value) })}
              className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-sky-500"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
              <span>Alcance Avançado (Chunks)</span>
              <span className="font-mono text-sky-300">{gfxConfig.renderDistance}</span>
            </div>
            <input
              type="range"
              min="2"
              max="32"
              step="2"
              value={gfxConfig.renderDistance}
              onChange={(e) => gfxMgr.updateConfig({ renderDistance: Number(e.target.value) })}
              className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-sky-500"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
              <span>Alcance do Horizonte 3D (Chunks)</span>
              <span className="font-mono text-sky-300">{horizonDistance}</span>
            </div>
            <input
              type="range"
              min="8"
              max="80"
              step="2"
              value={horizonDistance}
              onChange={(e) => {
                const val = Number(e.target.value);
                setHorizonDistance(val);
                gfxMgr.syncExternal({ horizonDistance: val });
              }}
              className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-sky-500"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
              <span>Vegetação Distante (Horizonte)</span>
              <span className="font-mono text-sky-300">
                {Math.round(distantVegetationDensity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="1.5"
              step="0.05"
              value={distantVegetationDensity}
              onChange={(e) => {
                const val = Number(e.target.value);
                setDistantVegetationDensity(val);
                gfxMgr.syncExternal({ distantVegetationDensity: val });
              }}
              className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-sky-500"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
              <span>Agressividade LOD</span>
              <span className="font-mono text-sky-300">{gfxConfig.lodDistance.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.25"
              value={gfxConfig.lodDistance}
              onChange={(e) => gfxMgr.updateConfig({ lodDistance: Number(e.target.value) })}
              className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-sky-500"
            />
          </div>

          <div className="sm:col-span-2">
            <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
              <span>Escala de Resolução Interna</span>
              <span className="font-mono text-sky-300">{Math.round(gfxConfig.internalRenderResolution * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.5"
              max="1.25"
              step="0.05"
              value={gfxConfig.internalRenderResolution}
              onChange={(e) => gfxMgr.updateConfig({ internalRenderResolution: Number(e.target.value) })}
              className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-sky-500"
            />
          </div>
        </div>
      </div>

      {/* Modo Tela Cheia */}
      <div className="bg-zinc-950/75 p-4 rounded-xl border border-emerald-500/35 shadow-lg flex items-center justify-between gap-4">
        <div>
          <label className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
            {isFullscreen ? (
              <Minimize2 size={18} className="text-emerald-400" />
            ) : (
              <Maximize2 size={18} className="text-emerald-400" />
            )}
            Modo Tela Cheia (Esticar Área da Tela)
          </label>
          <p className="text-xs text-zinc-400 mt-1">
            Expande e estica o jogo para ocupar 100% de toda a área disponível da tela sem bordas [F11].
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isFullscreen}
          onClick={() => toggleFullscreen()}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
            isFullscreen ? 'bg-emerald-600' : 'bg-zinc-700'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
              isFullscreen ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Perfis de Execução & Qualidade Visual Adaptativa */}
      <div className="bg-zinc-950/75 p-4 rounded-xl border border-amber-500/35 shadow-lg space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <label className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
              <Cpu size={18} className="text-amber-400" />
              Perfil de Execução & Escalabilidade Adaptativa (Fase 4)
            </label>
            <p className="text-xs text-zinc-400 mt-1">
              Controla os orçamentos adaptativos de CPU/GPU, retenção inteligente de memória e escalonamento de tarefas sem alterar dados persistentes do mundo.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-zinc-300 font-medium">Qualidade Adaptativa</span>
            <button
              type="button"
              role="switch"
              aria-checked={adaptiveQualityEnabled}
              onClick={() => setAdaptiveQualityEnabled(!adaptiveQualityEnabled)}
              className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                adaptiveQualityEnabled ? 'bg-amber-500' : 'bg-zinc-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  adaptiveQualityEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(['balanced', 'diagnostic', 'memory_saver', 'high_load'] as ExecutionProfileId[]).map((profId) => {
            const prof = EXECUTION_PROFILES[profId];
            const active = executionProfile === profId;
            return (
              <button
                key={profId}
                type="button"
                onClick={() => setExecutionProfile(profId)}
                className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-1.5 cursor-pointer ${
                  active
                    ? 'bg-amber-950/50 border-amber-400 text-white shadow-md ring-1 ring-amber-400/30'
                    : 'bg-zinc-900/70 border-zinc-800 text-zinc-300 hover:border-zinc-600 hover:text-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs">{prof.labelPt}</span>
                  {active && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-400 text-zinc-950 font-black uppercase">
                      Ativo
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-zinc-400 leading-snug">{prof.descriptionPt}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Limite Máximo de Geração de Entidades */}
      <div className="bg-zinc-950/75 p-4 rounded-xl border border-emerald-500/35 shadow-lg space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <label className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
              <Activity size={18} className="text-emerald-400" />
              Limite Máximo de Geração de Entidades
            </label>
            <p className="text-xs text-zinc-400 mt-1">
              Digite o valor máximo permitido para a geração de entidades no jogo (Aldeões, Cavalos, Gado, Galinhas e Pássaros). A numeração limita imediatamente a geração e remove excedentes.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex flex-col items-end">
              <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-400">
                Valor Máximo (0–{MAX_ENTITIES_HARD_CEILING})
              </span>
              <div className="flex items-center gap-1.5 mt-1">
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
                        setMaxEntities(sanitizeMaxEntities(parsed));
                        setEntityBreakdown(
                          EntityPopulationManager.getInstance().getPopulationBreakdown()
                        );
                      }
                    }
                  }}
                  onBlur={() => {
                    const sanitized = sanitizeMaxEntities(
                      entityLimitInput.trim() === '' ? maxEntities : Number(entityLimitInput)
                    );
                    setMaxEntities(sanitized);
                    setEntityLimitInput(String(sanitized));
                    setEntityBreakdown(
                      EntityPopulationManager.getInstance().getPopulationBreakdown()
                    );
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const sanitized = sanitizeMaxEntities(
                        entityLimitInput.trim() === '' ? maxEntities : Number(entityLimitInput)
                      );
                      setMaxEntities(sanitized);
                      setEntityLimitInput(String(sanitized));
                      setEntityBreakdown(
                        EntityPopulationManager.getInstance().getPopulationBreakdown()
                      );
                      (e.target as HTMLInputElement).blur();
                    }
                  }}
                  placeholder="Ex: 80"
                  className="w-28 bg-zinc-900 border-2 border-emerald-500/60 focus:border-emerald-400 rounded-lg px-3 py-1.5 text-sm font-mono font-black text-emerald-300 text-right focus:outline-none shadow-inner"
                />
                <span className="text-xs font-mono text-zinc-400">entidades</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-zinc-400 mr-1">Valores rápidos:</span>
            {[
              { val: 0, label: '0 (Desativado)' },
              { val: 20, label: '20' },
              { val: 50, label: '50' },
              { val: 80, label: '80 (Padrão)' },
              { val: 150, label: '150' },
              { val: 300, label: '300' },
            ].map((preset) => {
              const active = maxEntities === preset.val;
              return (
                <button
                  key={preset.val}
                  type="button"
                  onClick={() => {
                    setMaxEntities(preset.val);
                    setEntityLimitInput(String(preset.val));
                    setEntityBreakdown(
                      EntityPopulationManager.getInstance().getPopulationBreakdown()
                    );
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition-all cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white border-emerald-400 shadow'
                      : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-600 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-mono flex items-center gap-2">
            <span className="text-zinc-400">Ativas agora:</span>
            <span
              className={`font-black ${
                entityBreakdown.total >= maxEntities && maxEntities > 0
                  ? 'text-amber-400'
                  : maxEntities === 0
                  ? 'text-rose-400'
                  : 'text-emerald-400'
              }`}
            >
              {entityBreakdown.total} / {maxEntities}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-5 gap-1.5 pt-2 border-t border-zinc-800/80 text-[11px]">
          <div className="bg-zinc-900/80 border border-zinc-800/90 rounded-lg p-2 text-center">
            <span className="text-zinc-400 block text-[10px]">Aldeões</span>
            <span className="font-mono font-bold text-zinc-200">{entityBreakdown.npc}</span>
          </div>
          <div className="bg-zinc-900/80 border border-zinc-800/90 rounded-lg p-2 text-center">
            <span className="text-zinc-400 block text-[10px]">Cavalos</span>
            <span className="font-mono font-bold text-zinc-200">{entityBreakdown.horse}</span>
          </div>
          <div className="bg-zinc-900/80 border border-zinc-800/90 rounded-lg p-2 text-center">
            <span className="text-zinc-400 block text-[10px]">Gado</span>
            <span className="font-mono font-bold text-zinc-200">{entityBreakdown.cattle}</span>
          </div>
          <div className="bg-zinc-900/80 border border-zinc-800/90 rounded-lg p-2 text-center">
            <span className="text-zinc-400 block text-[10px]">Galinhas</span>
            <span className="font-mono font-bold text-zinc-200">{entityBreakdown.poultry}</span>
          </div>
          <div className="bg-zinc-900/80 border border-zinc-800/90 rounded-lg p-2 text-center">
            <span className="text-zinc-400 block text-[10px]">Pássaros</span>
            <span className="font-mono font-bold text-zinc-200">{entityBreakdown.bird}</span>
          </div>
        </div>
      </div>

      {/* Resolução das Texturas */}
      <div className="bg-zinc-950/75 p-4 rounded-xl border border-cyan-500/35 shadow-lg space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <label className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
              <Package size={18} className="text-cyan-400" />
              Resolução das Texturas (16x16 Padrão • 32x32 • 64x64)
            </label>
            <p className="text-xs text-zinc-400 mt-1">
              O padrão do jogo é 16x16 suave e estilizado, com escala adaptativa para 32x32 e 64x64 preservando cores e formas.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 font-mono text-xs font-bold shrink-0">
            {textureResolution}x{textureResolution}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {([
            { res: 16 as TextureResolutionOption, label: '16x16', sub: 'Padrão' },
            { res: 32 as TextureResolutionOption, label: '32x32', sub: 'Médio Fiel' },
            { res: 64 as TextureResolutionOption, label: '64x64', sub: 'HD Suave' },
          ]).map((opt) => {
            const active = textureResolution === opt.res;
            return (
              <button
                key={opt.res}
                type="button"
                onClick={() => setTextureResolution(opt.res)}
                className={`p-2.5 rounded-xl border text-left transition-all flex flex-col gap-2 cursor-pointer ${
                  active
                    ? 'bg-cyan-950/50 border-cyan-400 text-white shadow-md shadow-cyan-950/50 ring-1 ring-cyan-400/30'
                    : 'bg-zinc-900/70 border-zinc-800 text-zinc-300 hover:border-zinc-600 hover:text-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-black text-sm">{opt.label}</span>
                  <span
                    className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${
                      active ? 'bg-cyan-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {opt.sub}
                  </span>
                </div>
                <div className="flex items-center justify-center gap-1.5 bg-zinc-950/70 py-1.5 px-2 rounded-lg border border-zinc-800/80">
                  <img
                    src={getTilePreviewForResolution(TILE.GRASS_SIDE, opt.res)}
                    alt={`Grama ${opt.label}`}
                    className="w-8 h-8 rounded border border-zinc-700/60"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  <img
                    src={getTilePreviewForResolution(TILE.BRICKS, opt.res)}
                    alt={`Tijolos ${opt.label}`}
                    className="w-8 h-8 rounded border border-zinc-700/60"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  <img
                    src={getTilePreviewForResolution(TILE.DIAMOND_ORE, opt.res)}
                    alt={`Diamante ${opt.label}`}
                    className="w-8 h-8 rounded border border-zinc-700/60"
                    style={{ imageRendering: 'pixelated' }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Distância de Renderização & Horizonte 3D */}
      <div className="space-y-4">
        <div>
          <div className="flex justify-between items-center mb-2">
            <label className="text-sm font-medium text-zinc-300">Distância de Renderização</label>
            <span className="bg-zinc-800 px-3 py-1 rounded text-sm font-bold text-white border border-zinc-700">
              {renderDistance} Chunks
            </span>
          </div>

          <input
            type="range"
            min="2"
            max="32"
            step="2"
            value={renderDistance}
            onChange={(e) => setRenderDistance(Number(e.target.value))}
            className="w-full h-2 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
          />
          <div className="flex justify-between text-xs text-zinc-500 mt-2 font-mono">
            <span>2</span>
            <span>8</span>
            <span>16</span>
            <span>24</span>
            <span>32</span>
          </div>
        </div>

        <div>
          <div className="flex justify-between items-center mb-2">
            <label className="text-sm font-medium text-zinc-300">Alcance do Horizonte 3D</label>
            <span className="bg-zinc-800 px-3 py-1 rounded text-sm font-bold text-white border border-zinc-700">
              {horizonDistance} Chunks
            </span>
          </div>

          <input
            type="range"
            min="8"
            max="80"
            step="2"
            value={horizonDistance}
            onChange={(e) => {
              const val = Number(e.target.value);
              setHorizonDistance(val);
              gfxMgr.syncExternal({ horizonDistance: val });
            }}
            className="w-full h-2 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-sky-500"
          />
          <div className="flex justify-between text-xs text-zinc-500 mt-2 font-mono">
            <span>8</span>
            <span>24</span>
            <span>44</span>
            <span>64</span>
            <span>80</span>
          </div>
        </div>

        <div>
          <div className="flex justify-between items-center mb-2">
            <label className="text-sm font-medium text-zinc-300">Vegetação Distante</label>
            <span className="bg-zinc-800 px-3 py-1 rounded text-sm font-bold text-white border border-zinc-700">
              {Math.round(distantVegetationDensity * 100)}%
            </span>
          </div>

          <input
            type="range"
            min="0"
            max="1.5"
            step="0.05"
            value={distantVegetationDensity}
            onChange={(e) => {
              const val = Number(e.target.value);
              setDistantVegetationDensity(val);
              gfxMgr.syncExternal({ distantVegetationDensity: val });
            }}
            className="w-full h-2 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
          />
          <div className="flex justify-between text-xs text-zinc-500 mt-2 font-mono">
            <span>0%</span>
            <span>50%</span>
            <span>100%</span>
            <span>150%</span>
          </div>
        </div>
      </div>

      {/* Greedy Meshing & LOD */}
      <div className="border-t border-zinc-800 pt-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <label className="text-sm font-medium text-zinc-300 flex items-center gap-2">
              <Cpu size={16} className="text-emerald-400" />
              Greedy Meshing
            </label>
            <p className="text-xs text-zinc-400 mt-1 max-w-[280px]">
              Funde quads adjacentes idênticos, reduzindo contagem de polígonos.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={greedyMeshingEnabled}
            onClick={() => setGreedyMeshingEnabled(!greedyMeshingEnabled)}
            className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
              greedyMeshingEnabled ? 'bg-emerald-600' : 'bg-zinc-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                greedyMeshingEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="text-sm font-medium text-zinc-300 flex items-center gap-2">
              <Layers size={16} className="text-amber-400" />
              Level of Detail (LOD &gt; 16 Chunks)
            </label>
            <span className="bg-zinc-800 px-2 py-0.5 rounded text-xs font-bold text-white border border-zinc-700">
              {renderDistance <= 16
                ? '1:1 (Ativo em >16)'
                : lodDistanceFactor === 0
                ? 'Desligado'
                : lodDistanceFactor <= 0.35
                ? 'Distante'
                : lodDistanceFactor <= 0.75
                ? 'Padrão'
                : 'Agressivo'}
            </span>
          </div>
          <p className="text-[11px] text-zinc-400 mb-2">
            Malha simplificada de chunks distantes só é ativada acima de 16 chunks de distância de renderização.
          </p>
          <input
            type="range"
            min="0"
            max="1"
            step="0.25"
            value={lodDistanceFactor}
            onChange={(e) => setLodDistanceFactor(Number(e.target.value))}
            className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
          />
        </div>
      </div>
    </div>
  );
}
