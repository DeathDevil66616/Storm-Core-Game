import React from 'react';
import {
  Navigation,
  Compass,
  Thermometer,
  Activity,
  Crosshair,
  Layout,
  Smartphone,
  Settings,
  Box,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { useSettingsStore } from '../../store/settingsStore';
import { useNavigationStore } from '../../store/navigationStore';
import { AudioSettingsSection } from './AudioSettingsSection';

export function HudGameplaySettingsTab({
  onOpenSoundStudio,
}: {
  onOpenSoundStudio: () => void;
}) {
  const isFullscreen = useNavigationStore((s) => s.isFullscreen);
  const toggleFullscreen = useNavigationStore((s) => s.toggleFullscreen);

  const showCoordinatesHud = useSettingsStore((s) => s.showCoordinatesHud);
  const setShowCoordinatesHud = useSettingsStore((s) => s.setShowCoordinatesHud);
  const showCompassHud = useSettingsStore((s) => s.showCompassHud);
  const setShowCompassHud = useSettingsStore((s) => s.setShowCompassHud);
  const showThermometerHud = useSettingsStore((s) => s.showThermometerHud);
  const setShowThermometerHud = useSettingsStore((s) => s.setShowThermometerHud);
  const showDebugOverlay = useSettingsStore((s) => s.showDebugOverlay);
  const setShowDebugOverlay = useSettingsStore((s) => s.setShowDebugOverlay);
  const showWailaHud = useSettingsStore((s) => s.showWailaHud);
  const setShowWailaHud = useSettingsStore((s) => s.setShowWailaHud);
  const showCrosshair = useSettingsStore((s) => s.showCrosshair);
  const setShowCrosshair = useSettingsStore((s) => s.setShowCrosshair);
  const showHotbar = useSettingsStore((s) => s.showHotbar);
  const setShowHotbar = useSettingsStore((s) => s.setShowHotbar);
  const showTouchControls = useSettingsStore((s) => s.showTouchControls);
  const setShowTouchControls = useSettingsStore((s) => s.setShowTouchControls);
  const showTopControls = useSettingsStore((s) => s.showTopControls);
  const setShowTopControls = useSettingsStore((s) => s.setShowTopControls);
  const gameMode = useSettingsStore((s) => s.gameMode);
  const setGameMode = useSettingsStore((s) => s.setGameMode);
  const blockDropsEnabled = useSettingsStore((s) => s.blockDropsEnabled);
  const setBlockDropsEnabled = useSettingsStore((s) => s.setBlockDropsEnabled);

  return (
    <div className="space-y-3.5">
      <div className="bg-amber-500/10 border border-amber-500/20 p-3 rounded-xl mb-4">
        <p className="text-xs text-amber-200/90 leading-relaxed">
          Ative ou desative cada elemento visual da tela separadamente para personalizar sua jogabilidade, modo cinematográfico ou capturas de tela.
        </p>
      </div>

      {/* 0. Modo Tela Cheia */}
      <div className="flex items-center justify-between p-3 bg-zinc-950/75 rounded-xl border border-emerald-500/35 hover:border-emerald-500/60 transition-colors">
        <div className="pr-3">
          <label className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
            {isFullscreen ? (
              <Minimize2 size={17} className="text-emerald-400" />
            ) : (
              <Maximize2 size={17} className="text-emerald-400" />
            )}
            Tela Cheia do Jogo (Esticar Tela Completa) [F11]
          </label>
          <p className="text-xs text-zinc-400 mt-0.5">
            Ativa ou desativa a tela cheia, permitindo que toda a área disponível da tela seja ocupada pelo jogo.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isFullscreen}
          onClick={() => toggleFullscreen()}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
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

      {/* 1. HUD de Navegação & Coordenadas */}
      <div className="flex items-center justify-between p-3 bg-zinc-950/60 rounded-xl border border-zinc-800 hover:border-zinc-700 transition-colors">
        <div className="pr-3">
          <label className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
            <Navigation size={17} className="text-emerald-400" />
            Painel de Coordenadas XYZ & Bioma
          </label>
          <p className="text-xs text-zinc-400 mt-0.5">
            Exibe posição do jogador no bloco/sub-bloco, camada vertical e bioma atual [F3].
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={showCoordinatesHud}
          onClick={() => setShowCoordinatesHud(!showCoordinatesHud)}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
            showCoordinatesHud ? 'bg-emerald-600' : 'bg-zinc-700'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
              showCoordinatesHud ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* 2. Bússola 3D */}
      <div className="flex items-center justify-between p-3 bg-zinc-950/60 rounded-xl border border-zinc-800 hover:border-zinc-700 transition-colors">
        <div className="pr-3">
          <label className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
            <Compass size={17} className="text-amber-400" />
            Bússola de Navegação
          </label>
          <p className="text-xs text-zinc-400 mt-0.5">
            Rosa dos ventos com agulha magnética, pontos cardeais (N/S/L/O) e graus de azimute.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={showCompassHud}
          onClick={() => setShowCompassHud(!showCompassHud)}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
            showCompassHud ? 'bg-amber-600' : 'bg-zinc-700'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
              showCompassHud ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* 3. Termômetro Climático */}
      <div className="flex items-center justify-between p-3 bg-zinc-950/60 rounded-xl border border-zinc-800 hover:border-zinc-700 transition-colors">
        <div className="pr-3">
          <label className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
            <Thermometer size={17} className="text-rose-400" />
            Termômetro de Mercúrio
          </label>
          <p className="text-xs text-zinc-400 mt-0.5">
            Instrumento de mercúrio medindo temperatura ambiente e lapse rate de altitude.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={showThermometerHud}
          onClick={() => setShowThermometerHud(!showThermometerHud)}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
            showThermometerHud ? 'bg-rose-600' : 'bg-zinc-700'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
              showThermometerHud ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* 4. Painel de Diagnóstico F3 */}
      <div className="flex items-center justify-between p-3 bg-zinc-950/60 rounded-xl border border-zinc-800 hover:border-zinc-700 transition-colors">
        <div className="pr-3">
          <label className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
            <Activity size={17} className="text-cyan-400" />
            Painel de Métricas & Diagnóstico (F3)
          </label>
          <p className="text-xs text-zinc-400 mt-0.5">
            Estatísticas completas de FPS, draw calls, chunks carregados e tempo de processamento.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={showDebugOverlay}
          onClick={() => setShowDebugOverlay(!showDebugOverlay)}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
            showDebugOverlay ? 'bg-cyan-600' : 'bg-zinc-700'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
              showDebugOverlay ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* 5. Retículo Central (Crosshair) */}
      <div className="flex items-center justify-between p-3 bg-zinc-950/60 rounded-xl border border-zinc-800 hover:border-zinc-700 transition-colors">
        <div className="pr-3">
          <label className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
            <Crosshair size={17} className="text-zinc-200" />
            Retículo / Mira Central (+)
          </label>
          <p className="text-xs text-zinc-400 mt-0.5">
            Mira no centro da tela para orientação ao quebrar e colocar blocos.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={showCrosshair}
          onClick={() => setShowCrosshair(!showCrosshair)}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
            showCrosshair ? 'bg-blue-600' : 'bg-zinc-700'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
              showCrosshair ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Modo de Jogo & Drop de Blocos 3D */}
      <div className="p-3.5 bg-emerald-950/25 rounded-xl border border-emerald-500/35 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <label className="text-sm font-bold text-emerald-300 flex items-center gap-2">
              <Box size={17} className="text-emerald-400" />
              Modo de Jogo (Sobrevivência / Criativo)
            </label>
            <p className="text-xs text-zinc-400 mt-0.5">
              Em Sobrevivência, há vida, fome, fôlego, mineração progressiva e consumo de blocos ao construir.
            </p>
          </div>
          <div className="flex gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={() => setGameMode('survival')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                gameMode === 'survival'
                  ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow'
                  : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:bg-zinc-800'
              }`}
            >
              Sobrevivência
            </button>
            <button
              type="button"
              onClick={() => setGameMode('creative')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                gameMode === 'creative'
                  ? 'bg-purple-500 text-slate-950 border-purple-300 shadow'
                  : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:bg-zinc-800'
              }`}
            >
              Criativo
            </button>
          </div>
        </div>

        <div className="pt-2.5 border-t border-emerald-500/20 flex items-center justify-between">
          <div className="pr-3">
            <label className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
              <Box size={16} className="text-amber-400" />
              Queda de Blocos e Itens em 3D (Drop de Blocos)
            </label>
            <p className="text-xs text-zinc-400 mt-0.5">
              Ativa ou desativa a queda de itens e blocos 3D com física realista quando blocos são quebrados.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={blockDropsEnabled}
            onClick={() => setBlockDropsEnabled(!blockDropsEnabled)}
            className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
              blockDropsEnabled ? 'bg-emerald-500' : 'bg-zinc-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                blockDropsEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Sistema de Som Completo */}
      <AudioSettingsSection onOpenSoundStudio={onOpenSoundStudio} />

      {/* 5b. WAILA */}
      <div className="flex items-center justify-between p-3 bg-zinc-950/60 rounded-xl border border-zinc-800 hover:border-zinc-700 transition-colors">
        <div className="pr-3">
          <label className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
            <Crosshair size={17} className="text-amber-400" />
            WAILA — Identificador de Bloco na Mira [F4]
          </label>
          <p className="text-xs text-zinc-400 mt-0.5">
            Exibe no topo o ícone, nome, ID técnico, categoria e coordenadas do bloco apontado pela cruz.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={showWailaHud}
          onClick={() => setShowWailaHud(!showWailaHud)}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
            showWailaHud ? 'bg-blue-600' : 'bg-zinc-700'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
              showWailaHud ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* 6. Barra de Atalhos (Hotbar) */}
      <div className="flex items-center justify-between p-3 bg-zinc-950/60 rounded-xl border border-zinc-800 hover:border-zinc-700 transition-colors">
        <div className="pr-3">
          <label className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
            <Layout size={17} className="text-violet-400" />
            Barra de Atalhos (Hotbar Slots 1-9)
          </label>
          <p className="text-xs text-zinc-400 mt-0.5">
            Barra inferior com os 9 blocos selecionados e botão de abrir a mochila de itens.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={showHotbar}
          onClick={() => setShowHotbar(!showHotbar)}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
            showHotbar ? 'bg-violet-600' : 'bg-zinc-700'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
              showHotbar ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* 7. Controles Touch */}
      <div className="flex items-center justify-between p-3 bg-zinc-950/60 rounded-xl border border-zinc-800 hover:border-zinc-700 transition-colors">
        <div className="pr-3">
          <label className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
            <Smartphone size={17} className="text-green-400" />
            Controles Touch na Tela (Mobile)
          </label>
          <p className="text-xs text-zinc-400 mt-0.5">
            Joystick analógico virtual de movimento e botões táteis (Pular, Quebrar, Colocar).
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={showTouchControls}
          onClick={() => setShowTouchControls(!showTouchControls)}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
            showTouchControls ? 'bg-green-600' : 'bg-zinc-700'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
              showTouchControls ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* 8. Barra Superior */}
      <div className="flex items-center justify-between p-3 bg-zinc-950/60 rounded-xl border border-zinc-800 hover:border-zinc-700 transition-colors">
        <div className="pr-3">
          <label className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
            <Settings size={17} className="text-slate-300" />
            Barra Superior de Atalhos
          </label>
          <p className="text-xs text-zinc-400 mt-0.5">
            Botões de acesso rápido ao Chat (/tp @s), Configurações e indicador de Salvamento.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={showTopControls}
          onClick={() => setShowTopControls(!showTopControls)}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
            showTopControls ? 'bg-slate-500' : 'bg-zinc-700'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
              showTopControls ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>
    </div>
  );
}
