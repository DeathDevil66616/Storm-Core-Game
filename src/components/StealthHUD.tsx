import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Leaf, Moon } from 'lucide-react';
import { useStealthStore } from '../store/stealthStore';
import { useWorldStore } from '../store/worldStore';
import { useNavigationStore } from '../store/navigationStore';
import { usePlayerStore } from '../store/playerStore';

function StanceGlyph({ stance }: { stance: 'stand' | 'crouch' | 'prone' | 'cover' }) {
  if (stance === 'prone') {
    return (
      <svg viewBox="0 0 28 16" className="w-6 h-4 fill-current">
        <circle cx="23" cy="6" r="2.4" />
        <path d="M3 12.5 L12 10.5 L20 10.5 L21 13 L4 14 Z" />
        <path d="M18 10.5 L23 12.5 L21.5 14 L16.5 12 Z" />
      </svg>
    );
  }
  if (stance === 'cover') {
    return (
      <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current">
        <rect x="2" y="2" width="4" height="20" opacity="0.55" />
        <circle cx="13" cy="5.5" r="2.3" />
        <path d="M9.5 9.5 L16 9.5 L15.5 16 L17 21 L14.5 21 L13.2 16.2 L11.5 21 L9.2 21 L10.2 15 Z" />
      </svg>
    );
  }
  if (stance === 'crouch') {
    return (
      <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current">
        <circle cx="14" cy="6.5" r="2.3" />
        <path d="M9.5 10 L15.5 10.8 L14.8 15.6 L18 19 L16 21 L12.2 17 L10 21 L7.8 21 L10.4 15 Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current">
      <circle cx="12" cy="4.2" r="2.2" />
      <path d="M9.5 7.5 L14.5 7.5 L14.2 14 L15.2 21.5 L13 21.5 L12 15.2 L11 21.5 L8.8 21.5 L9.8 14 Z" />
    </svg>
  );
}

export const StealthHUD = React.memo(function StealthHUD() {
  const worldLoaded = useWorldStore((s) => s.worldLoaded);
  const isPlayerDead = usePlayerStore((s) => s.isPlayerDead);
  const isInventoryOpen = useNavigationStore((s) => s.isInventoryOpen);
  const isCharacterStatusOpen = useNavigationStore((s) => s.isCharacterStatusOpen);
  const isSettingsOpen = useNavigationStore((s) => s.isSettingsOpen);
  const activeNpcModalId = useNavigationStore((s) => s.activeNpcModalId);

  if (
    !worldLoaded ||
    isPlayerDead ||
    isInventoryOpen ||
    isCharacterStatusOpen ||
    isSettingsOpen ||
    activeNpcModalId !== null
  ) {
    return null;
  }

  return <StealthHUDInner />;
});

const StealthHUDInner = React.memo(function StealthHUDInner() {
  const stance = useStealthStore((s) => s.stance);
  const wallPeekSide = useStealthStore((s) => s.wallPeekSide);
  const canCornerPeekLeft = useStealthStore((s) => s.canCornerPeekLeft);
  const canCornerPeekRight = useStealthStore((s) => s.canCornerPeekRight);
  const inFoliage = useStealthStore((s) => s.inFoliage);
  const inShadow = useStealthStore((s) => s.inShadow);
  const camouflageIndex = useStealthStore((s) => s.camouflageIndex);
  const noiseLevel = useStealthStore((s) => s.noiseLevel);
  const reflexActive = useStealthStore((s) => s.reflexActive);
  const reflexProgress = useStealthStore((s) => s.reflexProgress);
  const alertPhase = useStealthStore((s) => s.alertPhase);
  const cqcPrompt = useStealthStore((s) => s.cqcPrompt);
  const suspicionArcs = useStealthStore((s) => s.suspicionArcs);
  const markedIndicators = useStealthStore((s) => s.markedIndicators);
  const lastStealthFeedback = useStealthStore((s) => s.lastStealthFeedback);
  const lastStealthFeedbackAt = useStealthStore((s) => s.lastStealthFeedbackAt);

  const [toastVisible, setToastVisible] = useState(false);

  useEffect(() => {
    if (!lastStealthFeedback || lastStealthFeedbackAt <= 0) {
      setToastVisible(false);
      return;
    }
    setToastVisible(true);
    const id = window.setTimeout(() => setToastVisible(false), 2400);
    return () => window.clearTimeout(id);
  }, [lastStealthFeedback, lastStealthFeedbackAt]);

  const stanceLabel =
    stance === 'prone'
      ? 'DEITADO'
      : stance === 'cover'
      ? 'COBERTURA'
      : stance === 'crouch'
      ? 'FURTIVO'
      : 'EM PÉ';

  const alertColor =
    alertPhase === 'alert'
      ? 'text-rose-400'
      : alertPhase === 'suspicious'
      ? 'text-amber-300'
      : 'text-emerald-300';

  const alertLabel =
    alertPhase === 'alert' ? 'ALERTA' : alertPhase === 'suspicious' ? 'SUSPEITA' : 'OCULTO';

  return (
    <div className="pointer-events-none fixed inset-0 z-25 select-none overflow-hidden">
      {/* Reflex Mode Subtle Peripheral Vignette + Slow-Mo Countdown */}
      {reflexActive && (
        <>
          <div
            className="absolute inset-0 transition-opacity duration-150"
            style={{
              background:
                'radial-gradient(circle at center, rgba(0,0,0,0) 52%, rgba(239,68,68,0.22) 86%, rgba(127,29,29,0.42) 100%)',
            }}
          />
          <div className="absolute top-16 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1">
            <span className="text-[11px] font-mono font-bold tracking-[0.26em] text-rose-300 uppercase drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
              MODO REFLEXO
            </span>
            <div className="w-40 h-1 bg-black/50 overflow-hidden">
              <div
                className="h-full bg-rose-400 transition-transform duration-75 origin-left"
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, reflexProgress))})` }}
              />
            </div>
          </div>
        </>
      )}

      {/* Directional Suspicion Arcs around Crosshair */}
      {suspicionArcs.length > 0 && (
        <svg
          viewBox="-100 -100 200 200"
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-56 h-56 sm:w-64 sm:h-64 opacity-90"
        >
          {suspicionArcs.map((arc) => {
            const deg = (arc.relAngleRad * 180) / Math.PI;
            const color =
              arc.state === 'combat'
                ? '#ef4444'
                : arc.state === 'investigating'
                ? '#fbbf24'
                : '#f8fafc';
            const strokeW = arc.state === 'combat' ? 4.5 : 2.5 + arc.suspicion * 1.8;
            const alpha = arc.state === 'combat' ? 0.92 : 0.35 + arc.suspicion * 0.6;
            return (
              <g key={arc.npcId} transform={`rotate(${deg})`}>
                <path
                  d="M -22 -74 A 78 78 0 0 1 22 -74"
                  fill="none"
                  stroke={color}
                  strokeWidth={strokeW}
                  strokeLinecap="round"
                  opacity={alpha}
                />
              </g>
            );
          })}
        </svg>
      )}

      {/* Marked Target Diamonds (HUD Projected Telemetry) */}
      {markedIndicators.map((m) => {
        const diamondColor =
          m.alertState === 'combat'
            ? 'text-rose-400'
            : m.alertState === 'investigating' || m.alertState === 'suspicious'
            ? 'text-amber-300'
            : m.alertState === 'unconscious'
            ? 'text-slate-300'
            : m.alertState === 'held_up'
            ? 'text-sky-300'
            : 'text-yellow-300';

        return (
          <div
            key={m.id}
            style={{
              left: `${(m.screenX * 100).toFixed(2)}%`,
              top: `${(m.screenY * 100).toFixed(2)}%`,
            }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] ${diamondColor}`}
          >
            <span className="text-[11px] font-bold">
              {m.alertState === 'unconscious' ? 'Zzz' : m.alertState === 'held_up' ? '▲' : '◆'}
            </span>
            <span className="text-[9px] font-mono font-bold text-white/90 tabular-nums mt-0.5">
              {Math.round(m.distance)}m
            </span>
          </div>
        );
      })}

      {/* Contextual CQC / Hold-Up Prompt */}
      {cqcPrompt && (
        <div className="absolute bottom-36 sm:bottom-40 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 text-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
          <div className="text-xs sm:text-sm font-bold tracking-wide text-amber-200 border-b border-amber-400/60 pb-0.5 px-2">
            {cqcPrompt.action === 'holdup'
              ? `[G] Render ${cqcPrompt.npcName}`
              : cqcPrompt.action === 'knock_out_ground'
              ? `[F] Nocautear ${cqcPrompt.npcName} · Rendeu-se`
              : `[F] Nocaute Silencioso CQC — ${cqcPrompt.npcName}`}
          </div>
        </div>
      )}

      {/* Transient Tactical Feedback Message */}
      {toastVisible && lastStealthFeedback && (
        <div className="absolute top-28 left-1/2 -translate-x-1/2 text-xs sm:text-sm font-semibold tracking-wide text-stone-100 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] transition-opacity duration-300">
          {lastStealthFeedback}
        </div>
      )}

      {/* Clean Minimal Bottom-Left Stealth Status Telemetry (Unboxed, Borderless Typography) */}
      <div className="hidden sm:flex fixed bottom-3 left-3 flex-col gap-1 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
        <div className="flex items-center gap-2">
          <span className={alertColor}>
            <StanceGlyph stance={stance} />
          </span>
          <span className="text-xs font-extrabold tracking-wider uppercase">{stanceLabel}</span>
          {stance === 'cover' && (canCornerPeekLeft || canCornerPeekRight) && (
            <span className="text-[11px] font-mono text-amber-300">
              {canCornerPeekLeft ? (wallPeekSide === -1 ? '◀ ESQ' : '◂') : ''}
              {canCornerPeekRight ? (wallPeekSide === 1 ? 'DIR ▶' : '▸') : ''}
            </span>
          )}
          <span className={`text-[10px] font-mono font-bold tracking-widest ml-1 ${alertColor}`}>
            {alertLabel}
          </span>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-stone-200/95">
          <span className="flex items-center gap-1" title="Índice de Camuflagem">
            {camouflageIndex >= 65 ? (
              <EyeOff size={12} className="text-emerald-300" />
            ) : (
              <Eye size={12} className="text-amber-300" />
            )}
            <span>CAMO {camouflageIndex}%</span>
          </span>
          {inFoliage && (
            <span className="flex items-center gap-0.5 text-emerald-300">
              <Leaf size={11} />
              <span>MATO</span>
            </span>
          )}
          {inShadow && (
            <span className="flex items-center gap-0.5 text-sky-300">
              <Moon size={11} />
              <span>SOMBRA</span>
            </span>
          )}
        </div>

        {/* Slim Acoustic Level Hairline */}
        <div className="flex items-center gap-2">
          <span className="text-[9px] font-mono tracking-wider text-stone-300/85">SOM</span>
          <div className="w-24 h-1 bg-black/45 overflow-hidden">
            <div
              className={`h-full transition-transform duration-75 origin-left ${
                noiseLevel >= 65
                  ? 'bg-rose-400'
                  : noiseLevel >= 30
                  ? 'bg-amber-300'
                  : 'bg-emerald-300'
              }`}
              style={{ transform: `scaleX(${Math.max(0.03, Math.min(1, noiseLevel / 100))})` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
});
