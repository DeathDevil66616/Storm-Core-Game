import React, { useState } from 'react';
import { Globe, Sliders, Save, LogOut, CheckCircle2 } from 'lucide-react';
import { useWorldStore } from '../../store/worldStore';
import { useNavigationStore } from '../../store/navigationStore';

export function ActiveWorldBanner() {
  const currentWorld = useWorldStore((s) => s.currentWorld);
  const setWorldSettingsOpen = useNavigationStore((s) => s.setWorldSettingsOpen);

  if (!currentWorld) return null;

  return (
    <div className="mb-5 p-3 rounded-xl bg-gradient-to-r from-emerald-950/40 via-zinc-950/70 to-zinc-900 border border-emerald-500/30 flex items-center justify-between gap-3 shadow-md">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-300 shrink-0">
          <Globe size={18} />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-400">
              Mundo Ativo:
            </span>
            <strong className="text-xs text-white truncate">{currentWorld.name}</strong>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-zinc-400">
            <span>
              Seed: <span className="font-mono text-emerald-300">{currentWorld.seed}</span>
            </span>
            <span>•</span>
            <span>{Object.keys(currentWorld.modifiedBlocks || {}).length} blocos alterados</span>
          </div>
        </div>
      </div>

      <button
        onClick={() => setWorldSettingsOpen(true)}
        className="px-3 py-1.5 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 transition-colors shrink-0 shadow cursor-pointer"
        title="Abrir painel completo de Texturas, Shaders e Horário deste Mundo"
      >
        <Sliders size={14} />
        <span>Configurações do Mundo</span>
      </button>
    </div>
  );
}

export function SettingsWorldActionsBar() {
  const currentWorld = useWorldStore((s) => s.currentWorld);
  const autoSaveWorld = useWorldStore((s) => s.autoSaveWorld);
  const saveAndExitWorld = useWorldStore((s) => s.saveAndExitWorld);
  const setSettingsOpen = useNavigationStore((s) => s.setSettingsOpen);
  const setWorldSettingsOpen = useNavigationStore((s) => s.setWorldSettingsOpen);
  const [manualSaveSuccess, setManualSaveSuccess] = useState(false);

  if (!currentWorld) return null;

  return (
    <div className="mt-6 pt-4 border-t border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-3">
      <div className="flex items-center gap-2 w-full sm:w-auto">
        <button
          type="button"
          onClick={() => {
            const success = autoSaveWorld();
            if (success) {
              setManualSaveSuccess(true);
              setTimeout(() => setManualSaveSuccess(false), 2000);
            }
          }}
          className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white border border-zinc-700 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {manualSaveSuccess ? (
            <>
              <CheckCircle2 size={15} className="text-emerald-400" />
              <span className="text-emerald-400">Mundo Salvo!</span>
            </>
          ) : (
            <>
              <Save size={15} className="text-emerald-400" />
              <span>Salvar Agora</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setSettingsOpen(false);
            setWorldSettingsOpen(true);
          }}
          className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-600/40 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <Sliders size={15} />
          <span>Configurar Mundo</span>
        </button>
      </div>

      <div className="flex items-center gap-2 w-full sm:w-auto">
        <button
          type="button"
          onClick={() => saveAndExitWorld()}
          className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-red-950/70 hover:bg-red-900 text-red-200 hover:text-white border border-red-700/60 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-lg shadow-red-950/50"
          title="Salva todos os blocos colocados/quebrados, horário, inventário e retorna ao menu de mundos"
        >
          <LogOut size={15} />
          <span>Salvar e Sair do Mundo</span>
        </button>

        <button
          type="button"
          onClick={() => setSettingsOpen(false)}
          className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-colors cursor-pointer"
        >
          Voltar
        </button>
      </div>
    </div>
  );
}
