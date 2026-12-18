import React, { useState, useEffect, useRef } from 'react';
import { useNavigationStore } from '../../store/navigationStore';
import { PlayerAnimationBridge, CharacterAnimationPresetId } from '../../world/animation/PlayerAnimationBridge';
import { 
  Zap, Upload, CheckCircle2, Play, 
  ExternalLink, Layers, Sparkles 
} from 'lucide-react';

interface PresetOption {
  id: CharacterAnimationPresetId;
  name: string;
  format: string;
  formatColor: string;
  description: string;
}

const PRESETS: PresetOption[] = [
  {
    id: 'bedrock_authentic',
    name: 'Minecraft Bedrock Authentic Walk',
    format: 'Bedrock *.animation.json',
    formatColor: 'bg-emerald-950 text-emerald-300 border-emerald-700/60',
    description: 'Movimentação original e fiel do Minecraft Bedrock com balanço de braços e pernas em graus nativos.'
  },
  {
    id: 'gltf_breathing_walk',
    name: 'glTF 2.0 Fluid Breathing & Walk',
    format: 'glTF / GLB Samplers',
    formatColor: 'bg-sky-950 text-sky-300 border-sky-700/60',
    description: 'Interpolação cúbica suave de caminhada combinada com oscilação orgânica do tórax em camada aditiva.'
  },
  {
    id: 'blockbench_combat_action',
    name: 'Blockbench Combat Action',
    format: 'Blockbench *.bbmodel',
    formatColor: 'bg-amber-950 text-amber-300 border-amber-700/60',
    description: 'Golpe dinâmico com espada ou ferramenta no braço direito utilizando máscara de ossos independente.'
  },
  {
    id: 'vanilla_classic',
    name: 'Vanilla Procedural Swing',
    format: 'Storm Core Procedural',
    formatColor: 'bg-purple-950 text-purple-300 border-purple-700/60',
    description: 'Balanço harmônico tradicional com amortecimento rápido ao parar.'
  }
];

export function AnimationSettingsTab() {
  const setGameState = useNavigationStore(s => s.setGameState);
  const setSettingsOpen = useNavigationStore(s => s.setSettingsOpen);
  const bridge = PlayerAnimationBridge.getInstance();

  const [activeId, setActiveId] = useState<CharacterAnimationPresetId>(bridge.getPresetId());
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsub = bridge.subscribe(() => {
      setActiveId(bridge.getPresetId());
    });
    return unsub;
  }, [bridge]);

  const handleSelectPreset = (id: CharacterAnimationPresetId) => {
    bridge.applyPreset(id);
    setActiveId(id);
    setStatusMsg(`Pacote de animação '${id}' ativado no personagem!`);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        let parsed: unknown = text;
        try {
          parsed = JSON.parse(text);
        } catch {}

        bridge.setCustomAnimation(parsed, file.name);
        setStatusMsg(`Animação externa '${file.name}' carregada e aplicada ao jogador!`);
      } catch (err: any) {
        setStatusMsg(`Erro ao ler arquivo: ${err.message}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col gap-4 text-sm">
      {/* Banner */}
      <div className="bg-gradient-to-r from-purple-950/60 via-indigo-950/60 to-cyan-950/60 border border-purple-800/40 rounded-xl p-3.5 flex items-center justify-between">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <Zap size={16} className="text-purple-400" />
            <span className="font-bold text-white text-xs sm:text-sm">Runtime de Animações Multi-Formato</span>
            <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] px-1.5 py-0.2 rounded font-mono">
              Zero Conversão
            </span>
          </div>
          <p className="text-xs text-zinc-400">
            Diferentes formatos executam diretamente no modelo do personagem em camadas sincronizadas.
          </p>
        </div>

        <button
          onClick={() => {
            setSettingsOpen(false);
            setGameState('storm_animation_studio');
          }}
          className="flex items-center gap-1.5 bg-purple-600 hover:bg-purple-500 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-all shadow-md shrink-0"
          title="Abrir o estúdio 3D avançado com inspeção de ossos e camadas"
        >
          <span>Abrir Studio 3D</span>
          <ExternalLink size={13} />
        </button>
      </div>

      {/* Import Action */}
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors shadow">
          <Upload size={14} />
          <span>Importar Animação Externa (*.json, *.bbmodel, *.glb, *.stormanim)</span>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.bbmodel,.gltf,.glb,.stormanim"
            onChange={handleFileUpload}
            className="hidden"
          />
        </label>
      </div>

      {statusMsg && (
        <div className="p-2.5 rounded-lg text-xs flex items-center gap-2 border bg-emerald-950/70 border-emerald-800 text-emerald-200">
          <CheckCircle2 size={16} />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Preset List */}
      <div className="flex flex-col gap-2.5">
        <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
          <Layers size={14} className="text-purple-400" />
          Pacotes de Animação do Personagem
        </span>

        <div className="grid grid-cols-1 gap-2">
          {PRESETS.map((p) => {
            const isSelected = activeId === p.id;
            return (
              <button
                key={p.id}
                onClick={() => handleSelectPreset(p.id)}
                className={`p-3 rounded-xl border text-left transition-all flex items-start justify-between gap-3 ${
                  isSelected
                    ? 'bg-purple-950/50 border-purple-500 shadow-md'
                    : 'bg-zinc-950 hover:bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-white'
                }`}
              >
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-white">{p.name}</span>
                    <span className={`text-[9px] px-1.5 py-0.2 rounded font-mono border ${p.formatColor}`}>
                      {p.format}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400">{p.description}</p>
                </div>

                <div className="shrink-0 pt-0.5">
                  {isSelected ? (
                    <span className="flex items-center gap-1 text-xs text-purple-300 font-bold bg-purple-900/60 px-2 py-0.5 rounded-full border border-purple-700/60">
                      <CheckCircle2 size={13} /> Ativo
                    </span>
                  ) : (
                    <span className="text-xs text-zinc-500 hover:text-zinc-300">Selecionar</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
