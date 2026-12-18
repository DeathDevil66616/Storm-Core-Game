import React, { useEffect, useState } from 'react';
import { Heart, Swords } from 'lucide-react';
import { usePlayerStore } from '../../store/playerStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useInputStore } from '../../store/inputStore';
import { useArcheryStore } from '../../store/archeryStore';
import { isSittableFurnitureBlock, isWardrobeFurnitureBlock } from '../../world/BlockRegistry';

export const TouchCrosshairOverlay = React.memo(function TouchCrosshairOverlay() {
  const showCrosshair = useSettingsStore((s) => s.showCrosshair);
  const showTouchControls = useSettingsStore((s) => s.showTouchControls);
  const isPlayerDead = usePlayerStore((s) => s.isPlayerDead);
  const miningProgress = usePlayerStore((s) => s.miningProgress);
  const lookedAtAnimal = usePlayerStore((s) => s.lookedAtAnimal);
  const lookedAtBlockId = usePlayerStore((s) => s.lookedAtBlock?.blockId ?? 0);
  const lastAnimalHitTime = usePlayerStore((s) => s.lastAnimalHitTime);
  const mountedHorseId = usePlayerStore((s) => s.mountedHorseId);
  const isSeated = usePlayerStore((s) => s.seatedFurniture !== null);

  const bowFeedbackMessage = useArcheryStore((s) => s.bowFeedbackMessage);
  const bowFeedbackAt = useArcheryStore((s) => s.bowFeedbackAt);

  const [recentlyHitAnimal, setRecentlyHitAnimal] = useState(false);
  useEffect(() => {
    if (lastAnimalHitTime <= 0) {
      setRecentlyHitAnimal(false);
      return;
    }
    const elapsed = Date.now() - lastAnimalHitTime;
    if (elapsed >= 280) {
      setRecentlyHitAnimal(false);
      return;
    }
    setRecentlyHitAnimal(true);
    const timer = window.setTimeout(() => setRecentlyHitAnimal(false), 280 - elapsed);
    return () => window.clearTimeout(timer);
  }, [lastAnimalHitTime]);

  useEffect(() => {
    if (!bowFeedbackMessage) return;
    const timer = window.setTimeout(() => {
      useArcheryStore.getState().clearBowFeedback();
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [bowFeedbackMessage, bowFeedbackAt]);

  if (!showCrosshair || isPlayerDead) return null;

  const lookedIsSittable = lookedAtBlockId > 0 && isSittableFurnitureBlock(lookedAtBlockId);
  const lookedIsWardrobe = lookedAtBlockId > 0 && isWardrobeFurnitureBlock(lookedAtBlockId);

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
      <div className="relative flex items-center justify-center">
        <span
          className={`text-3xl font-light leading-none transition-colors duration-75 ${
            recentlyHitAnimal
              ? 'text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.95)] scale-125'
              : lookedAtAnimal
              ? 'text-rose-400 drop-shadow-[0_0_6px_rgba(244,63,94,0.9)]'
              : 'text-white/70'
          }`}
        >
          +
        </span>

        {lookedAtAnimal && (
          <div
            className={`absolute w-7 h-7 rounded-full border-2 transition-transform duration-75 ${
              recentlyHitAnimal
                ? 'border-amber-300 scale-125'
                : 'border-rose-400/85 scale-100'
            }`}
          />
        )}
      </div>

      {lookedAtAnimal && (
        <div className="mt-2.5 px-2.5 py-1 rounded-lg bg-neutral-950/88 border border-rose-500/50 text-[11px] font-bold text-rose-100 flex items-center gap-1.5 shadow-lg whitespace-nowrap">
          <Swords size={12} className="text-rose-400" />
          <span>{lookedAtAnimal.label || lookedAtAnimal.name}</span>
          <span className="text-rose-400/80">·</span>
          <span className="text-emerald-300 font-mono">
            {Math.ceil(lookedAtAnimal.health)}/{lookedAtAnimal.maxHealth} HP
          </span>
          <span className="text-amber-300/95 font-mono text-[10px]">
            [Clique / F / Bater]
          </span>
        </div>
      )}

      {!showTouchControls && lookedAtAnimal?.kind === 'horse' && !mountedHorseId && (
        <div className="mt-2 flex items-center gap-2 pointer-events-auto z-40">
          {!lookedAtAnimal.isTamed ? (
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                useInputStore.getState().triggerTameHorse();
              }}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-pink-600/90 to-amber-600/90 hover:from-pink-500 hover:to-amber-500 border border-pink-300/70 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xl cursor-pointer active:scale-95 transition-all animate-pulse"
              title="Dar carinho para conquistar a confiança e domar o cavalo (Tecla G ou Botão Direito)"
            >
              <Heart size={14} className="fill-pink-200 text-white" />
              <span>
                Domar Cavalo ({Math.round(((lookedAtAnimal.trust ?? 0) / Math.max(1, lookedAtAnimal.maxTrust ?? 100)) * 100)}%)
              </span>
              <span className="text-[10px] font-mono text-amber-100 bg-black/40 px-1.5 py-0.5 rounded">
                [G]
              </span>
            </button>
          ) : (
            <>
              <button
                onPointerDown={(e) => {
                  e.stopPropagation();
                  useInputStore.getState().triggerMountHorse();
                }}
                className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500/95 to-emerald-600/95 hover:from-amber-400 hover:to-emerald-500 border border-amber-200/80 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xl cursor-pointer active:scale-95 transition-all"
                title="Montar no cavalo domado (Tecla G ou Botão Direito)"
              >
                <span>🐎 Montar no Cavalo</span>
                <span className="text-[10px] font-mono text-amber-100 bg-black/40 px-1.5 py-0.5 rounded">
                  [G]
                </span>
              </button>
              <button
                onPointerDown={(e) => {
                  e.stopPropagation();
                  useInputStore.getState().triggerTameHorse();
                }}
                className="px-2.5 py-1.5 rounded-xl bg-pink-600/85 hover:bg-pink-500 border border-pink-300/60 text-white text-xs font-bold flex items-center gap-1 shadow-lg cursor-pointer active:scale-95 transition-all"
                title="Dar carinho no cavalo"
              >
                <Heart size={13} className="fill-pink-200 text-white" />
                <span>Carinho</span>
              </button>
            </>
          )}
        </div>
      )}

      {!showTouchControls && !lookedAtAnimal && !mountedHorseId && (lookedIsSittable || lookedIsWardrobe) && (
        <div className="mt-2 flex items-center gap-2 pointer-events-auto z-40">
          {lookedIsSittable && (
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                useInputStore.getState().triggerMountHorse();
              }}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-600/95 to-stone-800/95 hover:from-amber-500 hover:to-stone-700 border border-amber-300/80 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xl cursor-pointer active:scale-95 transition-all"
              title="Sentar ou Levantar do Móvel Medieval (Tecla G ou Botão Direito)"
            >
              <span>🪑 {isSeated ? 'Levantar do Assento' : 'Sentar no Móvel'}</span>
              <span className="text-[10px] font-mono text-amber-100 bg-black/40 px-1.5 py-0.5 rounded">
                [G / Botão Dir.]
              </span>
            </button>
          )}
          {lookedIsWardrobe && (
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                useInputStore.getState().triggerMountHorse();
              }}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-600/95 to-rose-800/95 hover:from-amber-500 hover:to-rose-700 border border-amber-300/80 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xl cursor-pointer active:scale-95 transition-all"
              title="Abrir Portas do Armário & Vestiário Real (Tecla G ou Botão Direito)"
            >
              <span>🚪 Abrir Armário & Vestiário</span>
              <span className="text-[10px] font-mono text-amber-100 bg-black/40 px-1.5 py-0.5 rounded">
                [G / Botão Dir.]
              </span>
            </button>
          )}
        </div>
      )}

      {miningProgress > 0 && (
        <div className="mt-4 w-24 h-2 bg-black/70 rounded-full overflow-hidden border border-white/25 p-0.5">
          <div
            className="h-full bg-amber-400 rounded-full transition-all duration-75"
            style={{ width: `${Math.round(miningProgress * 100)}%` }}
          />
        </div>
      )}

      {bowFeedbackMessage && (
        <div className="mt-3 px-3 py-1 rounded-xl bg-neutral-950/90 border border-amber-400/55 text-[11px] font-bold text-amber-200 shadow-lg whitespace-nowrap">
          {bowFeedbackMessage}
        </div>
      )}
    </div>
  );
});
