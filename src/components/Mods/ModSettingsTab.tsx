import React, { useState, useEffect, useRef } from 'react';
import { ModManager } from '../../world/mods/ModManager';
import { StormMod } from '../../world/mods/types';
import { 
  Puzzle, Plus, Upload, CheckCircle2, AlertCircle, 
  Trash2, ShieldCheck, Zap, Sliders, ArrowUp, ArrowDown,
  Code2, ExternalLink
} from 'lucide-react';

export function ModSettingsTab() {
  const [mods, setMods] = useState<StormMod[]>([]);
  const [physics, setPhysics] = useState(ModManager.getInstance().getCombinedPhysicsModifiers());
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isScriptModalOpen, setIsScriptModalOpen] = useState(false);
  const [customScriptName, setCustomScriptName] = useState('MyCustomMechanicsMod');
  const [customScriptCode, setCustomScriptCode] = useState(`// Storm Core Open Source Mod Script
// Modifica mecânicas em tempo real!
export default {
  name: "MyCustomMechanicsMod",
  physics: {
    walkSpeedMultiplier: 1.25,
    jumpForceMultiplier: 1.30,
    reachDistance: 6.0
  },
  onBlockBreak(ctx) {
    // console.log("Bloco quebrado em:", ctx.x, ctx.y, ctx.z);
  }
};`);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = () => {
    setMods(ModManager.getInstance().getAllMods());
    setPhysics(ModManager.getInstance().getCombinedPhysicsModifiers());
  };

  useEffect(() => {
    refresh();
    const unsub = ModManager.getInstance().subscribe(refresh);
    return unsub;
  }, []);

  const handleToggle = (id: string, current: boolean) => {
    ModManager.getInstance().toggleMod(id, !current);
    setStatusMsg({
      type: 'success',
      text: `Mod ${!current ? 'ativado' : 'desativado'} com sucesso! Mecânicas atualizadas.`
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const newMod = ModManager.getInstance().importFromPayload(text, file.name);
        setStatusMsg({
          type: 'success',
          text: `Mod '${newMod.name}' importado com sucesso via Storm Modding Engine!`
        });
      } catch (err: any) {
        setStatusMsg({
          type: 'error',
          text: `Erro ao importar mod: ${err.message}`
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCreateScriptMod = () => {
    if (!customScriptName.trim()) return;

    try {
      const newMod: StormMod = {
        id: `custom_${Date.now()}`,
        name: customScriptName.trim(),
        version: '1.0.0',
        author: 'Desenvolvedor Comunitário',
        description: 'Mod customizado em código aberto.',
        format: 'storm_script',
        enabled: true,
        priority: 6,
        icon: '💻',
        rawScript: customScriptCode,
        physicsModifiers: {
          walkSpeedMultiplier: 1.2,
          jumpForceMultiplier: 1.25,
          reachDistance: 5.5
        }
      };

      ModManager.getInstance().registerMod(newMod);
      setIsScriptModalOpen(false);
      setStatusMsg({
        type: 'success',
        text: `Mod '${newMod.name}' compilado e ativado no jogo!`
      });
    } catch (e: any) {
      setStatusMsg({
        type: 'error',
        text: `Erro de sintaxe no script: ${e.message}`
      });
    }
  };

  return (
    <div className="flex flex-col gap-4 text-sm">
      {/* Overview & Physics Banner */}
      <div className="bg-gradient-to-r from-purple-950/60 to-indigo-950/60 border border-purple-800/50 rounded-xl p-3.5 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-purple-300 font-bold text-xs uppercase tracking-wider">
            <Zap size={15} />
            <span>Mecânicas Ativas dos Mods</span>
          </div>
          <span className="text-[10px] text-zinc-400 font-mono">
            {mods.filter(m => m.enabled).length} de {mods.length} mods ativos
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono pt-1">
          <div className="bg-zinc-950/60 p-2 rounded-lg border border-zinc-800/80">
            <span className="text-zinc-500 block text-[9px]">Velocidade</span>
            <span className="text-cyan-400 font-bold">{((physics.walkSpeedMultiplier || 1.0) * 100).toFixed(0)}%</span>
          </div>
          <div className="bg-zinc-950/60 p-2 rounded-lg border border-zinc-800/80">
            <span className="text-zinc-500 block text-[9px]">Força do Pulo</span>
            <span className="text-emerald-400 font-bold">{((physics.jumpForceMultiplier || 1.0) * 100).toFixed(0)}%</span>
          </div>
          <div className="bg-zinc-950/60 p-2 rounded-lg border border-zinc-800/80">
            <span className="text-zinc-500 block text-[9px]">Alcance (Reach)</span>
            <span className="text-amber-400 font-bold">{physics.reachDistance?.toFixed(1) || '4.5'} blocos</span>
          </div>
          <div className="bg-zinc-950/60 p-2 rounded-lg border border-zinc-800/80">
            <span className="text-zinc-500 block text-[9px]">Gravidade</span>
            <span className="text-purple-400 font-bold">{((physics.gravityMultiplier || 1.0) * 100).toFixed(0)}%</span>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors shadow">
            <Upload size={14} />
            <span>Importar Mod / Add-on</span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".mcaddon,.mcpack,.json,.js,.ts,.stormmod"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>

          <button
            onClick={() => setIsScriptModalOpen(true)}
            className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border border-zinc-700"
          >
            <Code2 size={14} className="text-purple-400" />
            <span>Novo Script Mod</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className={`p-2.5 rounded-lg text-xs flex items-center gap-2 border ${
          statusMsg.type === 'success' 
            ? 'bg-emerald-950/70 border-emerald-800 text-emerald-200' 
            : 'bg-red-950/70 border-red-800 text-red-200'
        }`}>
          {statusMsg.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Mods List */}
      <div className="flex flex-col gap-2.5 max-h-[380px] overflow-y-auto pr-1">
        {mods.map((mod) => (
          <div
            key={mod.id}
            className={`p-3 rounded-xl border transition-all flex items-start justify-between gap-3 ${
              mod.enabled 
                ? 'bg-zinc-900 border-zinc-700 shadow-md' 
                : 'bg-zinc-950/50 border-zinc-800/80 opacity-75'
            }`}
          >
            <div className="flex items-start gap-3 flex-1">
              <span className="text-2xl select-none p-1.5 bg-zinc-950 rounded-lg border border-zinc-800 shrink-0">
                {mod.icon || '🧩'}
              </span>

              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-white text-xs sm:text-sm">{mod.name}</span>
                  <span className="text-[10px] text-zinc-500 font-mono">v{mod.version}</span>
                  <span className={`text-[9px] px-1.5 py-0.2 rounded font-semibold uppercase ${
                    mod.format === 'bedrock_behavior' 
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-800/60'
                      : 'bg-purple-950 text-purple-300 border border-purple-800/60'
                  }`}>
                    {mod.format === 'bedrock_behavior' ? 'Bedrock Addon' : 'Storm Script'}
                  </span>
                </div>

                <p className="text-xs text-zinc-400 line-clamp-2">{mod.description}</p>
                <span className="text-[10px] text-zinc-500">Por {mod.author}</span>
              </div>
            </div>

            {/* Toggle Switch */}
            <div className="flex items-center gap-2 shrink-0 pt-1">
              <button
                onClick={() => handleToggle(mod.id, mod.enabled)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
                  mod.enabled ? 'bg-emerald-600' : 'bg-zinc-700'
                }`}
                title={mod.enabled ? 'Desativar Mod' : 'Ativar Mod'}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    mod.enabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Script Creation Modal */}
      {isScriptModalOpen && (
        <div className="fixed inset-0 z-[120] bg-black/85 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-5 w-full max-w-lg flex flex-col gap-3 shadow-2xl text-white">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <span className="font-bold text-sm flex items-center gap-2">
                <Code2 size={18} className="text-purple-400" />
                Criar Script Mod (Open Source API)
              </span>
              <button onClick={() => setIsScriptModalOpen(false)} className="text-zinc-400 hover:text-white">✕</button>
            </div>

            <div>
              <label className="text-xs text-zinc-400 block mb-1">Nome do Mod:</label>
              <input
                type="text"
                value={customScriptName}
                onChange={e => setCustomScriptName(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-purple-500 font-mono"
              />
            </div>

            <div>
              <label className="text-xs text-zinc-400 block mb-1">Código JavaScript / TypeScript:</label>
              <textarea
                rows={7}
                value={customScriptCode}
                onChange={e => setCustomScriptCode(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg p-3 text-xs text-emerald-400 font-mono focus:outline-none focus:border-purple-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-800">
              <button
                onClick={() => setIsScriptModalOpen(false)}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-300"
              >
                Cancelar
              </button>
              <button
                onClick={handleCreateScriptMod}
                className="px-4 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 font-bold text-xs text-white"
              >
                Salvar & Ativar Mod
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
