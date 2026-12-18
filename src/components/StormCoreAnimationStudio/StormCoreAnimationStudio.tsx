import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigationStore } from '../../store/navigationStore';
import { AnimationEngine } from '../../world/animation/AnimationEngine';
import { AnimationFormatDetector } from '../../world/animation/AnimationFormatDetector';
import { AnimationRuntimeManager } from '../../world/animation/AnimationRuntimeManager';
import { RigArchitecture } from '../../world/animation/RigArchitecture';
import { 
  STANDARD_BONE_MASKS, 
  BlendMode, 
  BoneMask, 
  AnimationTimelineEvent,
  RigInstance,
  LoadedAnimationHandle
} from '../../world/animation/types';
import { 
  SAMPLE_BEDROCK_WALK, 
  SAMPLE_GLTF_BREATHING, 
  SAMPLE_BLOCKBENCH_SLASH, 
  SAMPLE_STORM_IMPACT,
  SAMPLE_BEDROCK_SNEAK
} from '../../world/animation/AnimationSamplePresets';
import { AnimationPuppetViewport } from './AnimationPuppetViewport';
import { 
  Play, Pause, Square, ArrowLeft, Plus, Trash2, 
  Sparkles, Layers, Shield, Activity, Upload, 
  RefreshCw, Sliders, CheckCircle2, AlertCircle, 
  FileCode2, Box, Eye, Lock, Unlock, Zap
} from 'lucide-react';

interface EventLogItem {
  id: string;
  eventName: string;
  layerId: string;
  time: string;
  params?: Record<string, unknown>;
}

export function StormCoreAnimationStudio() {
  const setGameState = useNavigationStore(s => s.setGameState);

  const [engine, setEngine] = useState<AnimationEngine | null>(null);
  const [rigInstance, setRigInstance] = useState<RigInstance | null>(null);
  const [activeLayers, setActiveLayers] = useState<any[]>([]);
  const [eventLogs, setEventLogs] = useState<EventLogItem[]>([]);
  const [boneAuditMap, setBoneAuditMap] = useState<Record<string, any>>({});
  const [importStatus, setImportStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [selectedBoneMaskKey, setSelectedBoneMaskKey] = useState<string>('FULL_BODY');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const auditIntervalRef = useRef<number | null>(null);

  // Setup Rig and Engine when 3D Puppet is ready
  const handleRigReady = useCallback((refs: {
    root: any;
    body: any;
    head: any;
    arm_left: any;
    arm_right: any;
    leg_left: any;
    leg_right: any;
    held_item_main: any;
  }) => {
    const rig = RigArchitecture.createHumanoidRig('studio_puppet_rig', 'Puppet Humanoid', refs);
    const eng = new AnimationEngine(rig);

    // Event listener
    eng.addEventListener((evt: AnimationTimelineEvent, layerId: string) => {
      setEventLogs(prev => [
        {
          id: `${Date.now()}_${Math.random()}`,
          eventName: evt.eventName,
          layerId,
          time: new Date().toLocaleTimeString(),
          params: evt.parameters
        },
        ...prev.slice(0, 19)
      ]);
    });

    setRigInstance(rig);
    setEngine(eng);
  }, []);

  // Sync layers state from engine
  const refreshLayers = useCallback(() => {
    if (!engine) return;
    setActiveLayers([...engine.getAllLayers()]);
  }, [engine]);

  // Periodic Audit Monitor (100ms)
  useEffect(() => {
    if (!engine) return;

    auditIntervalRef.current = window.setInterval(() => {
      const report = engine.inspectBoneControl();
      const obj: Record<string, any> = {};
      for (const [bone, rep] of report.entries()) {
        const node = engine.getRig().nodes.get(bone);
        obj[bone] = {
          ...rep,
          currentDelta: node?.currentDelta
        };
      }
      setBoneAuditMap(obj);
      refreshLayers();
    }, 120);

    return () => {
      if (auditIntervalRef.current) clearInterval(auditIntervalRef.current);
    };
  }, [engine, refreshLayers]);

  // Helper to load and attach preset
  const addPresetLayer = (
    raw: unknown,
    animId: string,
    layerId: string,
    displayName: string,
    options: {
      priority: number;
      blendMode: BlendMode;
      weight: number;
      boneMask?: BoneMask;
      loopMode?: 'LOOP' | 'ONCE' | 'PING_PONG';
    }
  ) => {
    if (!engine) return;

    try {
      const handle = AnimationRuntimeManager.loadAnimation(raw, animId, displayName);
      AnimationRuntimeManager.attachAnimationToEntity(engine, handle, {
        layerId,
        name: displayName,
        priority: options.priority,
        blendMode: options.blendMode,
        weight: options.weight,
        boneMask: options.boneMask,
        loopMode: options.loopMode,
        autoPlay: true
      });
      refreshLayers();
      setImportStatus({
        type: 'success',
        message: `Animação '${displayName}' adicionada via Runtime '${handle.formatId.toUpperCase()}'. Formato preservado intacto!`
      });
    } catch (err: any) {
      setImportStatus({
        type: 'error',
        message: err.message || 'Falha ao carregar animação'
      });
    }
  };

  // 1-Click Multiplicity Demo: Load All 4 Formats Simultaneously
  const handleLoadAllFourSimultaneously = () => {
    if (!engine) return;

    // Clear existing
    for (const l of engine.getAllLayers()) {
      engine.removeLayer(l.layerId);
    }

    // 1. Bedrock Walk
    addPresetLayer(SAMPLE_BEDROCK_WALK, 'bedrock_walk', 'layer_bedrock', 'Bedrock Walk Cycle', {
      priority: 0,
      blendMode: 'OVERRIDE',
      weight: 1.0,
      loopMode: 'LOOP'
    });

    // 2. glTF Breathing
    addPresetLayer(SAMPLE_GLTF_BREATHING, 'gltf_breathing', 'layer_gltf', 'glTF Chest Breathing', {
      priority: 1,
      blendMode: 'ADDITIVE',
      weight: 0.8,
      loopMode: 'LOOP'
    });

    // 3. Blockbench Sword Slash (Arms only)
    addPresetLayer(SAMPLE_BLOCKBENCH_SLASH, 'bb_slash', 'layer_blockbench', 'Blockbench Slash Action', {
      priority: 5,
      blendMode: 'OVERRIDE',
      weight: 1.0,
      boneMask: STANDARD_BONE_MASKS.RIGHT_ARM_ACTION,
      loopMode: 'LOOP'
    });

    // 4. Storm Core Procedural Spring Impact
    addPresetLayer(SAMPLE_STORM_IMPACT, 'storm_hit', 'layer_storm', 'Storm Core Physics Spring', {
      priority: 10,
      blendMode: 'ADDITIVE',
      weight: 0.9,
      loopMode: 'LOOP'
    });

    setImportStatus({
      type: 'success',
      message: 'Multiplicidade Ativa: 4 formatos distintos (Bedrock, glTF, Blockbench, Storm Core) coexistindo no mesmo modelo sem conversão intermediária!'
    });
  };

  // External File Upload Handling
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !engine) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        let parsed: unknown = text;
        try {
          parsed = JSON.parse(text);
        } catch {
          // Keep as string or buffer
        }

        const detected = AnimationFormatDetector.detect(parsed, file.name);
        if (!detected) {
          setImportStatus({
            type: 'error',
            message: `Formato não reconhecido para o arquivo '${file.name}'. Formatos aceitos: .animation.json (Bedrock), .gltf/.glb (glTF), .bbmodel (Blockbench), .stormanim (Storm Core).`
          });
          return;
        }

        const animId = `imported_${Date.now()}`;
        const layerId = `layer_${animId}`;
        const handle = AnimationRuntimeManager.loadAnimation(parsed, animId, file.name, detected.formatId);

        AnimationRuntimeManager.attachAnimationToEntity(engine, handle, {
          layerId,
          name: file.name,
          priority: 2,
          blendMode: 'OVERRIDE',
          weight: 1.0,
          autoPlay: true
        });

        refreshLayers();
        setImportStatus({
          type: 'success',
          message: `Arquivo '${file.name}' detectado com sucesso como '${detected.formatId.toUpperCase()}'. Integrado sem conversão!`
        });
      } catch (err: any) {
        setImportStatus({
          type: 'error',
          message: `Erro na importação: ${err.message}`
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const getFormatBadge = (formatId: string) => {
    switch (formatId) {
      case 'bedrock':
        return <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-emerald-950 text-emerald-300 border border-emerald-700/60">Bedrock</span>;
      case 'gltf':
        return <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-sky-950 text-sky-300 border border-sky-700/60">glTF 2.0</span>;
      case 'blockbench':
        return <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-amber-950 text-amber-300 border border-amber-700/60">Blockbench</span>;
      case 'stormanim':
        return <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-purple-950 text-purple-300 border border-purple-700/60">Storm Core</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-stone-800 text-stone-300">{formatId}</span>;
    }
  };

  return (
    <div className="absolute inset-0 bg-stone-950 flex flex-col z-30 select-none overflow-hidden text-stone-100 font-sans">
      {/* Top Header */}
      <header className="h-14 bg-stone-900 border-b border-stone-800 px-4 flex items-center justify-between shrink-0 shadow-xl z-20">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setGameState('menu')}
            className="p-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 hover:text-white transition-colors"
            title="Voltar ao Menu Principal"
          >
            <ArrowLeft size={18} />
          </button>

          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-purple-600 via-indigo-600 to-cyan-500 flex items-center justify-center shadow-md shadow-indigo-950/50">
              <Zap size={20} className="text-purple-200" />
            </div>
            <div className="flex flex-col">
              <span className="font-black text-xs uppercase tracking-wider text-white flex items-center gap-2">
                Storm Core Animation Runtime
                <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] px-1.5 py-0.2 rounded font-mono font-normal">
                  Multi-Format Coexistence
                </span>
              </span>
              <span className="text-[10px] text-purple-300 font-bold tracking-tight -mt-0.5">
                Bedrock • glTF/GLB • Blockbench • Storm Core Procedural
              </span>
            </div>
          </div>
        </div>

        {/* Header Right Actions */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={handleLoadAllFourSimultaneously}
            className="flex items-center gap-2 bg-gradient-to-r from-purple-600 via-indigo-600 to-cyan-600 hover:from-purple-500 hover:via-indigo-500 hover:to-cyan-500 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all shadow-md shadow-indigo-950/50 border-b-2 border-indigo-950 active:border-b-0 active:translate-y-0.5"
            title="Carrega 4 animações de formatos diferentes rodando simultaneamente no mesmo modelo"
          >
            <Sparkles size={14} className="text-cyan-200" />
            <span>Demonstração de Multiplicidade (4 Formatos)</span>
          </button>

          <label className="flex items-center gap-1.5 bg-stone-800 hover:bg-stone-700 text-stone-200 hover:text-white px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border border-stone-700 transition-colors">
            <Upload size={14} className="text-stone-400" />
            <span>Importar Arquivo Externo</span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.bbmodel,.gltf,.glb,.stormanim"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>
      </header>

      {/* Import Status Alert Banner */}
      {importStatus && (
        <div className={`px-4 py-2 text-xs flex items-center justify-between border-b ${
          importStatus.type === 'success' 
            ? 'bg-emerald-950/80 border-emerald-800 text-emerald-200' 
            : 'bg-red-950/80 border-red-800 text-red-200'
        }`}>
          <div className="flex items-center gap-2">
            {importStatus.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{importStatus.message}</span>
          </div>
          <button 
            onClick={() => setImportStatus(null)}
            className="text-stone-400 hover:text-white font-bold ml-4"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Workspace: 3 Columns (Presets/Layers, 3D Puppeteer, Bones Auditor/Events) */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Column: Preset Library & Active Layers */}
        <div className="w-80 bg-stone-900 border-r border-stone-800 flex flex-col shrink-0 overflow-y-auto">
          {/* Section 1: Presets Library */}
          <div className="p-3 border-b border-stone-800 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-stone-400 flex items-center gap-1.5">
                <Box size={14} className="text-purple-400" />
                Presets de Demonstração
              </span>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              <button
                onClick={() => addPresetLayer(SAMPLE_BEDROCK_WALK, 'bedrock_walk', `layer_bedrock_${Date.now()}`, 'Bedrock Walk', {
                  priority: 0,
                  blendMode: 'OVERRIDE',
                  weight: 1.0,
                  loopMode: 'LOOP'
                })}
                className="flex items-center justify-between p-2 rounded-lg bg-stone-950 hover:bg-stone-800 border border-stone-800 text-left text-xs transition-colors group"
              >
                <div className="flex flex-col">
                  <span className="font-semibold text-stone-200 group-hover:text-white">Minecraft Bedrock Walk</span>
                  <span className="text-[10px] text-stone-500">*.animation.json • Pernas & Braços</span>
                </div>
                {getFormatBadge('bedrock')}
              </button>

              <button
                onClick={() => addPresetLayer(SAMPLE_GLTF_BREATHING, 'gltf_breathing', `layer_gltf_${Date.now()}`, 'glTF Breathing', {
                  priority: 1,
                  blendMode: 'ADDITIVE',
                  weight: 0.8,
                  loopMode: 'LOOP'
                })}
                className="flex items-center justify-between p-2 rounded-lg bg-stone-950 hover:bg-stone-800 border border-stone-800 text-left text-xs transition-colors group"
              >
                <div className="flex flex-col">
                  <span className="font-semibold text-stone-200 group-hover:text-white">glTF 2.0 Breathing</span>
                  <span className="text-[10px] text-stone-500">Samplers & Quaternions • Torso</span>
                </div>
                {getFormatBadge('gltf')}
              </button>

              <button
                onClick={() => addPresetLayer(SAMPLE_BLOCKBENCH_SLASH, 'bb_slash', `layer_bb_${Date.now()}`, 'Blockbench Slash', {
                  priority: 5,
                  blendMode: 'OVERRIDE',
                  weight: 1.0,
                  boneMask: STANDARD_BONE_MASKS.RIGHT_ARM_ACTION,
                  loopMode: 'LOOP'
                })}
                className="flex items-center justify-between p-2 rounded-lg bg-stone-950 hover:bg-stone-800 border border-stone-800 text-left text-xs transition-colors group"
              >
                <div className="flex flex-col">
                  <span className="font-semibold text-stone-200 group-hover:text-white">Blockbench Sword Slash</span>
                  <span className="text-[10px] text-stone-500">*.bbmodel • Bone Mask: Braço R</span>
                </div>
                {getFormatBadge('blockbench')}
              </button>

              <button
                onClick={() => addPresetLayer(SAMPLE_STORM_IMPACT, 'storm_hit', `layer_storm_${Date.now()}`, 'Storm Core Spring Hit', {
                  priority: 10,
                  blendMode: 'ADDITIVE',
                  weight: 1.0,
                  loopMode: 'LOOP'
                })}
                className="flex items-center justify-between p-2 rounded-lg bg-stone-950 hover:bg-stone-800 border border-stone-800 text-left text-xs transition-colors group"
              >
                <div className="flex flex-col">
                  <span className="font-semibold text-stone-200 group-hover:text-white">Storm Core Spring Recoil</span>
                  <span className="text-[10px] text-stone-500">Harmônicos & Físicas • Cabeça/Corpo</span>
                </div>
                {getFormatBadge('stormanim')}
              </button>

              <button
                onClick={() => addPresetLayer(SAMPLE_BEDROCK_SNEAK, 'bedrock_sneak', `layer_sneak_${Date.now()}`, 'Bedrock Sneak/Crouch', {
                  priority: 2,
                  blendMode: 'OVERRIDE',
                  weight: 1.0,
                  loopMode: 'LOOP'
                })}
                className="flex items-center justify-between p-2 rounded-lg bg-stone-950 hover:bg-stone-800 border border-stone-800 text-left text-xs transition-colors group"
              >
                <div className="flex flex-col">
                  <span className="font-semibold text-stone-200 group-hover:text-white">Bedrock Crouch / Sneak</span>
                  <span className="text-[10px] text-stone-500">Agachamento • Deslocamento Y</span>
                </div>
                {getFormatBadge('bedrock')}
              </button>
            </div>
          </div>

          {/* Section 2: Active Layers Orchestrator */}
          <div className="p-3 flex-1 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-stone-400 flex items-center gap-1.5">
                <Layers size={14} className="text-cyan-400" />
                Camadas Ativas ({activeLayers.length})
              </span>
              {activeLayers.length > 0 && (
                <button
                  onClick={() => {
                    if (!engine) return;
                    for (const l of engine.getAllLayers()) engine.removeLayer(l.layerId);
                    refreshLayers();
                  }}
                  className="text-[10px] text-red-400 hover:text-red-300 font-semibold"
                >
                  Limpar Todas
                </button>
              )}
            </div>

            {activeLayers.length === 0 ? (
              <div className="p-6 border border-dashed border-stone-800 rounded-xl text-center text-xs text-stone-500 flex flex-col items-center gap-2">
                <Layers size={24} className="text-stone-600" />
                <span>Nenhuma camada de animação ativa no momento.</span>
                <span className="text-[10px] text-stone-600">Selecione um preset acima ou clique na Demonstração de Multiplicidade.</span>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {activeLayers.map((layer) => {
                  const formatId = layer.boundAnimation.provider.formatId;
                  const isPlaying = layer.state === 'PLAYING' || layer.state === 'FADING_IN';

                  return (
                    <div
                      key={layer.layerId}
                      className="bg-stone-950 border border-stone-800 rounded-xl p-3 flex flex-col gap-2.5 relative shadow-md"
                    >
                      {/* Layer Header */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 truncate">
                          <span className="font-bold text-xs text-white truncate">{layer.name}</span>
                          {getFormatBadge(formatId)}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              if (!engine) return;
                              if (isPlaying) engine.pause(layer.layerId);
                              else engine.play(layer.layerId);
                              refreshLayers();
                            }}
                            className="p-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 hover:text-white"
                            title={isPlaying ? 'Pausar' : 'Reproduzir'}
                          >
                            {isPlaying ? <Pause size={12} /> : <Play size={12} />}
                          </button>
                          <button
                            onClick={() => {
                              if (!engine) return;
                              engine.stop(layer.layerId);
                              refreshLayers();
                            }}
                            className="p-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 hover:text-white"
                            title="Parar"
                          >
                            <Square size={12} />
                          </button>
                          <button
                            onClick={() => {
                              if (!engine) return;
                              engine.removeLayer(layer.layerId);
                              refreshLayers();
                            }}
                            className="p-1 rounded hover:bg-red-950 text-stone-400 hover:text-red-400"
                            title="Remover Camada"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>

                      {/* Weight & Priority Controls */}
                      <div className="grid grid-cols-2 gap-2 text-[10px]">
                        <div>
                          <div className="flex justify-between text-stone-400 mb-0.5">
                            <span>Peso (Blend)</span>
                            <span className="font-mono text-cyan-400">{(layer.weight * 100).toFixed(0)}%</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.05"
                            value={layer.weight}
                            onChange={(e) => {
                              if (!engine) return;
                              engine.setLayerWeight(layer.layerId, parseFloat(e.target.value));
                              refreshLayers();
                            }}
                            className="w-full accent-cyan-500 h-1 bg-stone-800 rounded appearance-none"
                          />
                        </div>

                        <div>
                          <div className="flex justify-between text-stone-400 mb-0.5">
                            <span>Prioridade</span>
                            <span className="font-mono text-purple-400">#{layer.priority}</span>
                          </div>
                          <input
                            type="range"
                            min="-5"
                            max="15"
                            step="1"
                            value={layer.priority}
                            onChange={(e) => {
                              layer.priority = parseInt(e.target.value);
                              refreshLayers();
                            }}
                            className="w-full accent-purple-500 h-1 bg-stone-800 rounded appearance-none"
                          />
                        </div>
                      </div>

                      {/* Blend Mode & Bone Mask Selectors */}
                      <div className="grid grid-cols-2 gap-2 text-[10px]">
                        <div>
                          <span className="text-stone-500 block mb-0.5">Modo de Blend</span>
                          <select
                            value={layer.blendMode}
                            onChange={(e) => {
                              layer.blendMode = e.target.value as BlendMode;
                              refreshLayers();
                            }}
                            className="w-full bg-stone-900 border border-stone-800 rounded px-1.5 py-1 text-stone-200 text-[10px]"
                          >
                            <option value="OVERRIDE">OVERRIDE</option>
                            <option value="ADDITIVE">ADDITIVE</option>
                            <option value="BLEND">BLEND</option>
                          </select>
                        </div>

                        <div>
                          <span className="text-stone-500 block mb-0.5">Máscara de Bones</span>
                          <select
                            value={
                              layer.boneMask?.length === 0 || !layer.boneMask ? 'FULL_BODY' :
                              layer.boneMask.includes('arm_right') && layer.boneMask.length <= 2 ? 'RIGHT_ARM_ACTION' :
                              layer.boneMask.includes('arm_left') && layer.boneMask.length <= 2 ? 'LEFT_ARM_ACTION' :
                              layer.boneMask.includes('waist') && layer.boneMask.includes('head') ? 'UPPER_BODY' :
                              layer.boneMask.includes('leg_left') ? 'LOWER_BODY' : 'CUSTOM'
                            }
                            onChange={(e) => {
                              const maskKey = e.target.value as keyof typeof STANDARD_BONE_MASKS;
                              if (engine) {
                                engine.setBoneMask(layer.layerId, STANDARD_BONE_MASKS[maskKey] || undefined);
                                refreshLayers();
                              }
                            }}
                            className="w-full bg-stone-900 border border-stone-800 rounded px-1.5 py-1 text-stone-200 text-[10px]"
                          >
                            <option value="FULL_BODY">Corpo Inteiro</option>
                            <option value="UPPER_BODY">Tronco Superior</option>
                            <option value="LOWER_BODY">Membros Inferiores</option>
                            <option value="RIGHT_ARM_ACTION">Apenas Braço R</option>
                            <option value="LEFT_ARM_ACTION">Apenas Braço L</option>
                            <option value="HEAD_ONLY">Apenas Cabeça</option>
                          </select>
                        </div>
                      </div>

                      {/* Smooth Transitions & Speed */}
                      <div className="flex items-center justify-between text-[10px] pt-1 border-t border-stone-900">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              if (engine) engine.fadeIn(layer.layerId, 0.6);
                              refreshLayers();
                            }}
                            className="px-1.5 py-0.5 bg-stone-800 hover:bg-stone-700 rounded text-stone-300"
                          >
                            Fade In (0.6s)
                          </button>
                          <button
                            onClick={() => {
                              if (engine) engine.fadeOut(layer.layerId, 0.6);
                              refreshLayers();
                            }}
                            className="px-1.5 py-0.5 bg-stone-800 hover:bg-stone-700 rounded text-stone-300"
                          >
                            Fade Out
                          </button>
                        </div>

                        <div className="flex items-center gap-1 text-stone-400">
                          <span>Velocidade:</span>
                          <span className="font-mono text-white">{layer.speed.toFixed(1)}x</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Center: 3D Puppet Canvas Viewport */}
        <div className="flex-1 relative flex flex-col bg-stone-950">
          <AnimationPuppetViewport engine={engine} onRigReady={handleRigReady} />

          {/* Viewport Floating HUD Overlay */}
          <div className="absolute top-4 left-4 bg-stone-950/80 backdrop-blur-md border border-stone-800/80 rounded-xl p-3 flex flex-col gap-1.5 pointer-events-none shadow-xl max-w-sm">
            <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-400 font-bold flex items-center gap-1.5">
              <Activity size={12} />
              Runtime Orchestrator Status
            </span>
            <div className="text-xs text-stone-300">
              {activeLayers.length} camada(s) em execução simultânea • Zero Conversão Intermediária
            </div>
            <div className="text-[10px] text-stone-500">
              O modelo está recebendo transformações compostas em tempo real por múltiplos providers de formato.
            </div>
          </div>
        </div>

        {/* Right Column: Bone Audit & Timeline Events Feed */}
        <div className="w-88 bg-stone-900 border-l border-stone-800 flex flex-col shrink-0 overflow-y-auto">
          {/* Section 1: Bone Ownership & Conflict Resolution Audit */}
          <div className="p-3 border-b border-stone-800 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-stone-400 flex items-center gap-1.5">
                <Shield size={14} className="text-emerald-400" />
                Auditoria de Controle de Bones
              </span>
            </div>

            <div className="text-[10px] text-stone-400">
              Resolução explícita de conflitos entre providers e camadas por prioridade e exclusividade de canal:
            </div>

            <div className="flex flex-col gap-1.5">
              {['head', 'body', 'arm_left', 'arm_right', 'leg_left', 'leg_right', 'held_item_main'].map((boneId) => {
                const audit = boneAuditMap[boneId];
                const activeLayer = audit?.activeControllerLayerId ? engine?.getLayer(audit.activeControllerLayerId) : null;
                const isLocked = audit?.isLockedExclusive;

                return (
                  <div
                    key={boneId}
                    className="p-2 rounded-lg bg-stone-950 border border-stone-800/80 flex flex-col gap-1 text-[11px]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-stone-200">{boneId}</span>
                      {isLocked ? (
                        <span className="flex items-center gap-1 text-[9px] font-mono text-amber-400 bg-amber-950/60 px-1 rounded border border-amber-700/50">
                          <Lock size={10} /> Canal Bloqueado
                        </span>
                      ) : (
                        <span className="text-[9px] font-mono text-stone-500">Compartilhado</span>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-stone-500">Controlador:</span>
                      {activeLayer ? (
                        <div className="flex items-center gap-1.5">
                          <span className="text-white font-semibold truncate max-w-[120px]">{activeLayer.name}</span>
                          {getFormatBadge(activeLayer.boundAnimation.provider.formatId)}
                        </div>
                      ) : (
                        <span className="text-stone-600 italic">Nenhum (Rig Neutro)</span>
                      )}
                    </div>

                    {/* Quick Exclusivity Channel Toggle Button */}
                    <div className="flex justify-end pt-1">
                      <button
                        onClick={() => {
                          if (!engine) return;
                          if (isLocked) {
                            engine.releaseExclusiveChannel(boneId);
                          } else {
                            // Find highest priority layer to lock
                            const layers = engine.getAllLayers();
                            if (layers.length > 0) {
                              engine.acquireExclusiveChannel(layers[0].layerId, boneId, 3.0);
                            }
                          }
                          refreshLayers();
                        }}
                        className={`text-[9px] px-1.5 py-0.5 rounded flex items-center gap-1 transition-colors ${
                          isLocked 
                            ? 'bg-amber-950 hover:bg-stone-800 text-amber-300' 
                            : 'bg-stone-900 hover:bg-stone-800 text-stone-400 hover:text-stone-200'
                        }`}
                        title="Adquirir ou liberar trava temporária exclusiva sobre este osso"
                      >
                        {isLocked ? <Unlock size={10} /> : <Lock size={10} />}
                        <span>{isLocked ? 'Liberar Exclusividade' : 'Travar Exclusivo (3s)'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 2: Real-time Timeline Events Feed */}
          <div className="p-3 flex-1 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-stone-400 flex items-center gap-1.5">
                <Activity size={14} className="text-cyan-400" />
                Feed de Eventos da Timeline
              </span>
              {eventLogs.length > 0 && (
                <button
                  onClick={() => setEventLogs([])}
                  className="text-[10px] text-stone-500 hover:text-stone-300"
                >
                  Limpar
                </button>
              )}
            </div>

            <div className="text-[10px] text-stone-500">
              Notificações emitidas por eventos nativos (sound_effects, triggers, particles):
            </div>

            <div className="flex-1 flex flex-col gap-1.5 overflow-y-auto max-h-80">
              {eventLogs.length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-stone-800 text-center text-xs text-stone-600">
                  Nenhum evento disparado ainda.
                </div>
              ) : (
                eventLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-2 rounded bg-stone-950 border border-stone-800/80 text-[10px] flex flex-col gap-0.5 font-mono"
                  >
                    <div className="flex items-center justify-between text-stone-400">
                      <span className="text-cyan-400 font-bold">{log.eventName}</span>
                      <span className="text-stone-600 text-[9px]">{log.time}</span>
                    </div>
                    <div className="text-stone-500 text-[9px]">
                      Origem: {log.layerId}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
