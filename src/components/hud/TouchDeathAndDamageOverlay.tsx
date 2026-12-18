import React, { useEffect, useState } from 'react';
import { Skull, RotateCcw } from 'lucide-react';
import { usePlayerStore } from '../../store/playerStore';
import { useSettingsStore } from '../../store/settingsStore';

export const TouchDeathAndDamageOverlay = React.memo(function TouchDeathAndDamageOverlay() {
  const gameMode = useSettingsStore((s) => s.gameMode);
  const isPlayerDead = usePlayerStore((s) => s.isPlayerDead);
  const lastDamageTime = usePlayerStore((s) => s.lastDamageTime);
  const lastDamageCause = usePlayerStore((s) => s.lastDamageCause);

  const [recentlyDamaged, setRecentlyDamaged] = useState(false);
  useEffect(() => {
    if (lastDamageTime <= 0) {
      setRecentlyDamaged(false);
      return;
    }
    const elapsed = Date.now() - lastDamageTime;
    if (elapsed >= 450) {
      setRecentlyDamaged(false);
      return;
    }
    setRecentlyDamaged(true);
    const timer = window.setTimeout(() => setRecentlyDamaged(false), 450 - elapsed);
    return () => window.clearTimeout(timer);
  }, [lastDamageTime]);

  const [deathOverlayReady, setDeathOverlayReady] = useState(false);
  useEffect(() => {
    if (!isPlayerDead) {
      setDeathOverlayReady(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setDeathOverlayReady(true);
    }, 1350);
    return () => window.clearTimeout(timer);
  }, [isPlayerDead]);

  return (
    <>
      {gameMode === 'survival' && recentlyDamaged && !isPlayerDead && (
        <div className="absolute inset-0 bg-red-600/25 pointer-events-none z-30 transition-opacity duration-200" />
      )}

      {isPlayerDead && deathOverlayReady && (
        <div className="absolute inset-0 z-50 bg-gradient-to-t from-red-950/75 via-red-950/25 to-transparent flex flex-col items-center justify-end pb-10 sm:pb-14 px-6 pointer-events-auto text-center">
          <div className="bg-neutral-950/80 border border-red-500/45 rounded-2xl px-6 py-5 shadow-2xl max-w-md w-full flex flex-col items-center">
            <div className="w-12 h-12 rounded-xl bg-red-500/20 border border-red-400/40 flex items-center justify-center text-red-300 mb-3 shadow-lg">
              <Skull size={26} />
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mb-1">
              Você Morreu!
            </h2>
            <p className="text-xs sm:text-sm text-red-200/90 mb-4">
              Causa: <span className="font-bold text-white">{lastDamageCause || 'Dano fatal'}</span>
            </p>
            <button
              onClick={(e) => {
                e.stopPropagation();
                usePlayerStore.getState().respawnPlayer();
              }}
              className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm flex items-center gap-2 shadow-xl transition-transform active:scale-95 cursor-pointer"
            >
              <RotateCcw size={17} />
              <span>Renascer no Mundo</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
});
