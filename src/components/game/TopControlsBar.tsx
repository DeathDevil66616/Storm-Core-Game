import React from 'react';
import {
  Settings,
  MessageSquare,
  Save,
  LogOut,
  Sliders,
  Camera,
  Eye,
  User,
  Users,
  Shield,
  Sparkles,
  Activity,
  Wind,
} from 'lucide-react';
import { NPCManager } from '../../world/NPCManager';
import { useWorldStore } from '../../store/worldStore';
import { useSettingsStore } from '../../store/settingsStore';
import { usePlayerStore } from '../../store/playerStore';
import { useNavigationStore } from '../../store/navigationStore';

import { useViewportHudMode } from './useViewportHudMode';

export interface TopControlsBarProps {
  isRealtimeShaderOpen: boolean;
  onToggleRealtimeShader: () => void;
  embedded?: boolean;
}

export function TopControlsBar({
  isRealtimeShaderOpen,
  onToggleRealtimeShader,
  embedded = false,
}: TopControlsBarProps) {
  const autoSaveStatus = useWorldStore((s) => s.autoSaveStatus);
  const saveAndExitWorld = useWorldStore((s) => s.saveAndExitWorld);
  const showTopControls = useSettingsStore((s) => s.showTopControls);
  const gameMode = useSettingsStore((s) => s.gameMode);
  const setGameMode = useSettingsStore((s) => s.setGameMode);
  const cameraMode = usePlayerStore((s) => s.cameraMode);
  const cycleCameraMode = usePlayerStore((s) => s.cycleCameraMode);
  const shoulderSide = usePlayerStore((s) => s.shoulderSide);
  const toggleShoulderSide = usePlayerStore((s) => s.toggleShoulderSide);
  const isFlying = usePlayerStore((s) => s.isFlying);
  const toggleFlight = usePlayerStore((s) => s.toggleFlight);
  const setSettingsOpen = useNavigationStore((s) => s.setSettingsOpen);
  const setChatOpen = useNavigationStore((s) => s.setChatOpen);
  const setCharacterCreatorOpen = useNavigationStore((s) => s.setCharacterCreatorOpen);
  const setCharacterStatusOpen = useNavigationStore((s) => s.setCharacterStatusOpen);
  const { isCompactHud, isPortrait, isShortLandscape } = useViewportHudMode();

  if (!showTopControls) {
    return null;
  }

  const compactBtn = isCompactHud || isShortLandscape;
  const btnPad = compactBtn
    ? 'px-2 py-1 rounded-lg text-[11px] gap-1'
    : 'px-2.5 py-1.5 rounded-xl text-[11px] xl:text-xs gap-1 xl:gap-1.5';
  const showFullLabels = !compactBtn && !isPortrait;
  const showShortCameraLabels = isPortrait && !compactBtn ? false : true;

  const wrapperClass = embedded
    ? 'pointer-events-auto flex flex-wrap justify-end items-center gap-1 xl:gap-1.5 max-w-full'
    : 'absolute top-2 right-2 sm:top-3 sm:right-3 z-40 pointer-events-auto flex flex-wrap justify-end items-center gap-1 sm:gap-1.5 max-w-[calc(100vw-16px)] sm:max-w-[65vw]';

  return (
    <div className={wrapperClass}>
      {autoSaveStatus === 'saved' && (
        <div
          className={`bg-emerald-950/92 border border-emerald-500/50 text-emerald-300 shadow-lg flex items-center font-semibold whitespace-nowrap shrink-0 ${btnPad}`}
        >
          <Save size={compactBtn ? 12 : 14} />
          {showFullLabels && <span>Salvo</span>}
        </div>
      )}

      <button
        onClick={(e) => {
          e.stopPropagation();
          setGameMode(gameMode === 'survival' ? 'creative' : 'survival');
        }}
        className={`border shadow-lg transition-colors flex items-center font-bold cursor-pointer whitespace-nowrap shrink-0 ${btnPad} ${
          gameMode === 'survival'
            ? 'bg-emerald-950/92 hover:bg-emerald-900 text-emerald-300 border-emerald-500/50'
            : 'bg-purple-950/92 hover:bg-purple-900 text-purple-300 border-purple-500/50'
        }`}
        title="Alternar Modo de Jogo: Sobrevivência / Criativo"
      >
        {gameMode === 'survival' ? <Shield size={compactBtn ? 13 : 14} /> : <Sparkles size={compactBtn ? 13 : 14} />}
        {showFullLabels && <span>{gameMode === 'survival' ? 'Sobrevivência' : 'Criativo'}</span>}
      </button>

      {gameMode === 'creative' && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            toggleFlight();
          }}
          className={`border shadow-lg transition-colors flex items-center font-bold cursor-pointer whitespace-nowrap shrink-0 ${btnPad} ${
            isFlying
              ? 'bg-sky-500/92 hover:bg-sky-400 text-slate-950 border-sky-200/70'
              : 'bg-sky-950/92 hover:bg-sky-900 text-sky-300 border-sky-500/45'
          }`}
          title="Alternar Voo no Criativo (Espaço x2)"
        >
          <Wind size={compactBtn ? 13 : 14} />
          {showFullLabels && <span>{isFlying ? 'Voando' : 'Voar'}</span>}
        </button>
      )}

      <button
        onClick={(e) => {
          e.stopPropagation();
          document.exitPointerLock?.();
          setCharacterStatusOpen(true);
        }}
        className={`bg-zinc-900/92 hover:bg-zinc-800 text-amber-300 border border-amber-500/40 shadow-lg transition-colors flex items-center font-bold cursor-pointer whitespace-nowrap shrink-0 ${btnPad}`}
        title="Abrir Status 3D & Equipamentos do Personagem (I / Tab)"
      >
        <Activity size={compactBtn ? 13 : 14} />
        {showFullLabels && <span>Status (I)</span>}
      </button>

      <button
        onClick={(e) => {
          e.stopPropagation();
          document.exitPointerLock?.();
          setCharacterCreatorOpen(true);
        }}
        className={`bg-gradient-to-r from-amber-600/92 to-rose-600/92 hover:from-amber-500 hover:to-rose-500 text-white border border-amber-300/40 shadow-lg transition-colors flex items-center font-bold cursor-pointer whitespace-nowrap shrink-0 ${btnPad}`}
        title="Criar / Personalizar Personagem 3D (Tecla U)"
      >
        <User size={compactBtn ? 13 : 14} />
        {showFullLabels && <span>Personagem</span>}
      </button>

      <button
        onClick={(e) => {
          e.stopPropagation();
          document.exitPointerLock?.();
          const nav = useNavigationStore.getState();
          const mgr = NPCManager.getInstance();
          const all = mgr.getAllNPCs();
          nav.setActiveNpcModalId(all.length > 0 ? all[0].id : '__roster__');
        }}
        className={`bg-zinc-900/92 hover:bg-zinc-800 text-amber-300 border border-amber-400/35 shadow-lg transition-colors flex items-center font-bold cursor-pointer whitespace-nowrap shrink-0 ${btnPad}`}
        title="Gerenciar NPCs & Personalidades (Tecla N ou G ao olhar para um NPC)"
      >
        <Users size={compactBtn ? 13 : 14} />
        {showFullLabels && <span>NPCs</span>}
      </button>

      <button
        onClick={(e) => {
          e.stopPropagation();
          cycleCameraMode();
        }}
        className={`border shadow-lg transition-colors flex items-center font-bold cursor-pointer whitespace-nowrap shrink-0 ${btnPad} ${
          cameraMode === '1st'
            ? 'bg-zinc-900/92 hover:bg-zinc-800 text-white border-white/15'
            : cameraMode === '3rd'
            ? 'bg-sky-600/92 hover:bg-sky-500 text-white border-sky-300/60'
            : 'bg-violet-600/92 hover:bg-violet-500 text-white border-violet-300/60'
        }`}
        title="Alternar Perspectiva: 1ª Pessoa, 3ª Pessoa ou 2ª Pessoa Shoulder Surfing (F5 / V)"
      >
        {cameraMode === '1st' ? (
          <Eye size={compactBtn ? 13 : 14} />
        ) : cameraMode === '3rd' ? (
          <Camera size={compactBtn ? 13 : 14} />
        ) : (
          <User size={compactBtn ? 13 : 14} />
        )}
        {showShortCameraLabels && (
          <span>
            {compactBtn
              ? cameraMode === '1st'
                ? '1ª'
                : cameraMode === '3rd'
                ? '3ª'
                : '2ª'
              : cameraMode === '1st'
              ? '1ª Pessoa'
              : cameraMode === '3rd'
              ? '3ª Pessoa'
              : '2ª Pessoa'}
          </span>
        )}
      </button>

      {(cameraMode === '3rd' || cameraMode === '2nd') && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            toggleShoulderSide();
          }}
          className={`bg-zinc-900/92 hover:bg-zinc-800 text-sky-300 border border-sky-400/40 shadow-lg transition-colors flex items-center font-semibold cursor-pointer whitespace-nowrap shrink-0 ${btnPad}`}
          title="Trocar Ombro da Câmera: Direito / Esquerdo (Tecla B)"
        >
          <span>
            {compactBtn
              ? shoulderSide === 'left'
                ? 'O.Esq'
                : 'O.Dir'
              : shoulderSide === 'left'
              ? 'Ombro Esq.'
              : 'Ombro Dir.'}
          </span>
        </button>
      )}

      <button
        onClick={(e) => {
          e.stopPropagation();
          document.exitPointerLock?.();
          onToggleRealtimeShader();
        }}
        className={`border shadow-lg transition-colors flex items-center font-bold cursor-pointer whitespace-nowrap shrink-0 ${btnPad} ${
          isRealtimeShaderOpen
            ? 'bg-amber-500 text-slate-950 border-amber-300'
            : 'bg-zinc-900/92 text-amber-300 hover:bg-zinc-800 border-amber-500/30'
        }`}
        title="Abrir Painel de Shader em Tempo Real (F7)"
      >
        <Sliders size={compactBtn ? 13 : 14} />
        {showFullLabels && <span>Shaders</span>}
      </button>

      <button
        onClick={(e) => {
          e.stopPropagation();
          document.exitPointerLock?.();
          setChatOpen(true);
        }}
        className={`bg-amber-500/92 hover:bg-amber-500 text-slate-950 border border-amber-400/30 shadow-lg transition-colors flex items-center font-bold cursor-pointer whitespace-nowrap shrink-0 ${btnPad}`}
        title="Abrir Chat & Comandos (/tp @s [coord])"
      >
        <MessageSquare size={compactBtn ? 13 : 14} />
        {!compactBtn && <span>Chat</span>}
      </button>

      <button
        onClick={(e) => {
          e.stopPropagation();
          document.exitPointerLock?.();
          setSettingsOpen(true);
        }}
        className={`bg-zinc-900/92 text-white border border-white/15 shadow-lg hover:bg-zinc-800 transition-colors flex items-center font-bold cursor-pointer whitespace-nowrap shrink-0 ${btnPad}`}
        title="Configurações"
      >
        <Settings size={compactBtn ? 13 : 14} />
        {!compactBtn && <span className="hidden md:inline">Configurações</span>}
      </button>

      <button
        onClick={(e) => {
          e.stopPropagation();
          document.exitPointerLock?.();
          saveAndExitWorld();
        }}
        className={`bg-red-950/92 hover:bg-red-900 text-red-200 hover:text-white border border-red-500/40 shadow-lg transition-colors flex items-center font-bold cursor-pointer whitespace-nowrap shrink-0 ${btnPad}`}
        title="Salvar mundo (blocos, posição, horário e configurações) e retornar ao menu"
      >
        <LogOut size={compactBtn ? 13 : 14} />
        {showFullLabels && <span>Salvar & Sair</span>}
      </button>
    </div>
  );
}
