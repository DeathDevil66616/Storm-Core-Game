import React, { useEffect, useRef, useState } from 'react';
import { useWorldStore } from '../store/worldStore';

const FADE_OUT_MS = 560;

export function LoadingScreen() {
  const loadingPhase = useWorldStore((s) => s.loadingPhase);
  const loadingProgress = useWorldStore((s) => s.loadingProgress);
  const loadingStatusText = useWorldStore((s) => s.loadingStatusText);
  const currentWorld = useWorldStore((s) => s.currentWorld);
  const completeLoadingFadeOut = useWorldStore((s) => s.completeLoadingFadeOut);

  const [isOpaque, setIsOpaque] = useState(false);
  const rafA = useRef<number | null>(null);
  const rafB = useRef<number | null>(null);
  const fadeOutTimer = useRef<number | null>(null);

  const clearTimers = () => {
    if (rafA.current !== null) {
      window.cancelAnimationFrame(rafA.current);
      rafA.current = null;
    }
    if (rafB.current !== null) {
      window.cancelAnimationFrame(rafB.current);
      rafB.current = null;
    }
    if (fadeOutTimer.current !== null) {
      window.clearTimeout(fadeOutTimer.current);
      fadeOutTimer.current = null;
    }
  };

  useEffect(() => {
    clearTimers();

    if (loadingPhase === 'idle') {
      setIsOpaque(false);
      return;
    }

    if (loadingPhase === 'fading_in') {
      setIsOpaque(false);
      rafA.current = window.requestAnimationFrame(() => {
        rafA.current = null;
        rafB.current = window.requestAnimationFrame(() => {
          rafB.current = null;
          setIsOpaque(true);
        });
      });
      return () => clearTimers();
    }

    if (loadingPhase === 'loading') {
      setIsOpaque(true);
      return () => clearTimers();
    }

    if (loadingPhase === 'fading_out') {
      setIsOpaque(false);
      fadeOutTimer.current = window.setTimeout(() => {
        fadeOutTimer.current = null;
        completeLoadingFadeOut();
      }, FADE_OUT_MS);
      return () => clearTimers();
    }
  }, [loadingPhase, completeLoadingFadeOut]);

  if (loadingPhase === 'idle') {
    return null;
  }

  const percent = Math.max(0, Math.min(100, Math.round(loadingProgress * 100)));
  const isFadingOut = loadingPhase === 'fading_out';

  return (
    <div
      className={`fixed inset-0 z-50 bg-[#0d0a08] flex flex-col items-center justify-center text-stone-100 font-sans transition-opacity ease-out ${
        isFadingOut ? 'duration-500 pointer-events-none' : 'duration-300 pointer-events-auto'
      } ${isOpaque ? 'opacity-100' : 'opacity-0'}`}
    >
      <div className="flex flex-col items-center max-w-md w-full px-8 gap-6">
        <div className="w-14 h-14 border-4 border-[#e5a846] border-t-transparent rounded-full animate-spin" />

        <div className="text-center space-y-1.5">
          {currentWorld?.name && (
            <div className="text-xs font-bold uppercase tracking-[0.2em] text-[#e5a846]/90">
              {currentWorld.name}
            </div>
          )}
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#f8ecd4]">
            Carregando Mundo
          </h2>
          <p className="text-xs sm:text-sm text-stone-400 min-h-[1.25rem]">
            {loadingStatusText || 'Preparando terreno, texturas e entidades...'}
          </p>
        </div>

        <div className="w-full bg-[#1b140e] rounded-full h-3 overflow-hidden border border-[#7c5933]/60 shadow-inner">
          <div
            className="bg-gradient-to-r from-[#d48b2a] via-[#e9ae46] to-emerald-400 h-full transition-all duration-150 ease-out"
            style={{ width: `${Math.max(4, percent)}%` }}
          />
        </div>

        <p className="text-xs text-[#dfd1ba] font-mono tracking-wider">
          {percent}%
        </p>
      </div>
    </div>
  );
}
