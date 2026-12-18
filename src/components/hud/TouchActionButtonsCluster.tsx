import React, { useEffect, useRef } from 'react';
import {
  Pickaxe,
  Box,
  ArrowUp,
  ArrowDown,
  ChevronsDown,
  Backpack,
  Zap,
  Heart,
  RotateCcw,
  ArrowUpFromLine,
  Apple,
  Swords,
  Wind,
  Shield,
  Footprints,
  Hand,
  Radio,
  Minus,
  Crosshair,
} from 'lucide-react';
import { useInventoryStore } from '../../store/inventoryStore';
import { useInputStore } from '../../store/inputStore';
import { useSettingsStore } from '../../store/settingsStore';
import { usePlayerStore } from '../../store/playerStore';
import { useStealthStore } from '../../store/stealthStore';
import { isEdibleSurvivalItem, isSittableFurnitureBlock, isWardrobeFurnitureBlock } from '../../world/BlockRegistry';
import { isToolItem } from '../../world/ToolRegistry';
import { isShieldItem } from '../../world/ArmorRegistry';
import { isBowItem, isArrowItem, isQuiverItem, hasQuiverEquipped, getQuiverArrowCount } from '../../world/ArcheryRegistry';

interface TouchActionButtonsClusterProps {
  bottomStackClearance: number;
  isShortLandscape: boolean;
  isPortrait: boolean;
  isCompactHud: boolean;
}

export const TouchActionButtonsCluster = React.memo(function TouchActionButtonsCluster({
  bottomStackClearance,
  isShortLandscape,
  isPortrait,
  isCompactHud,
}: TouchActionButtonsClusterProps) {
  const showTouchControls = useSettingsStore((s) => s.showTouchControls);
  const gameMode = useSettingsStore((s) => s.gameMode);

  const selectedBlock = useInventoryStore((s) => s.selectedBlock);
  const equippedArmor = useInventoryStore((s) => s.equippedArmor);

  const holdingCrouch = useInputStore((s) => s.holdingCrouch);
  const crouchToggled = useInputStore((s) => s.crouchToggled);
  const holdingSprint = useInputStore((s) => s.holdingSprint);
  const holdingSprintTier = useInputStore((s) => s.holdingSprintTier);
  const sprintToggled = useInputStore((s) => s.sprintToggled);
  const sprintTier = useInputStore((s) => s.sprintTier);
  const holdingBlock = useInputStore((s) => s.holdingBlock);
  const holdingBowDraw = useInputStore((s) => s.holdingBowDraw);

  const isFlying = usePlayerStore((s) => s.isFlying);
  const isInWater = usePlayerStore((s) => s.isInWater);
  const playerHunger = usePlayerStore((s) => s.playerHunger);
  const lookedAtAnimal = usePlayerStore((s) => s.lookedAtAnimal);
  const lookedAtBlockId = usePlayerStore((s) => s.lookedAtBlock?.blockId ?? 0);
  const mountedHorseId = usePlayerStore((s) => s.mountedHorseId);
  const isSeated = usePlayerStore((s) => s.seatedFurniture !== null);

  const isProne = useStealthStore((s) => s.isProne);
  const isWallCover = useStealthStore((s) => s.isWallCover);
  const cqcPrompt = useStealthStore((s) => s.cqcPrompt);

  const touchBreakHeldRef = useRef(false);
  const bowPointerIdRef = useRef<number | null>(null);
  const bowPointerLastRef = useRef({ x: 0, y: 0 });

  const releaseTouchBreak = () => {
    if (touchBreakHeldRef.current) {
      touchBreakHeldRef.current = false;
      useInputStore.getState().consumeBreak();
    }
  };

  const releaseBowPointer = (pointerId?: number) => {
    if (bowPointerIdRef.current === null) return;
    if (pointerId !== undefined && bowPointerIdRef.current !== pointerId) return;
    bowPointerIdRef.current = null;
    if (useInputStore.getState().holdingBowDraw) {
      useInputStore.getState().setHoldingBowDraw(false);
    }
  };

  useEffect(() => {
    const handleGlobalPointerEnd = (e: PointerEvent) => {
      releaseBowPointer(e.pointerId);
    };
    const handleReset = () => {
      releaseTouchBreak();
      if (bowPointerIdRef.current !== null) {
        bowPointerIdRef.current = null;
        useInputStore.getState().triggerCancelBowDraw();
      }
    };
    window.addEventListener('pointerup', handleGlobalPointerEnd);
    window.addEventListener('pointercancel', handleGlobalPointerEnd);
    window.addEventListener('blur', handleReset);
    document.addEventListener('visibilitychange', handleReset);
    return () => {
      window.removeEventListener('pointerup', handleGlobalPointerEnd);
      window.removeEventListener('pointercancel', handleGlobalPointerEnd);
      window.removeEventListener('blur', handleReset);
      document.removeEventListener('visibilitychange', handleReset);
      releaseTouchBreak();
      if (bowPointerIdRef.current !== null) {
        bowPointerIdRef.current = null;
        useInputStore.getState().triggerCancelBowDraw();
      }
    };
  }, []);

  if (!showTouchControls) return null;

  const hasRoundShield = isShieldItem(equippedArmor?.shield) || isShieldItem(selectedBlock);
  const isHoldingBow = isBowItem(selectedBlock);
  const quiverEquipped = hasQuiverEquipped(equippedArmor);
  const quiverArrowCount = getQuiverArrowCount(equippedArmor);
  const isCrouchingActive = (holdingCrouch || crouchToggled) && !isFlying && !isProne;

  const effectiveSprintTier = isCrouchingActive
    ? 'walk'
    : holdingSprint
    ? holdingSprintTier === 'fast' || sprintTier === 'fast'
      ? 'fast'
      : 'run'
    : sprintTier !== 'walk'
    ? sprintTier
    : sprintToggled
    ? 'run'
    : 'walk';
  const isSprintingActive = effectiveSprintTier !== 'walk';

  const activeEdible = selectedBlock > 0 ? isEdibleSurvivalItem(selectedBlock).edible : false;
  const lookedIsSittable = lookedAtBlockId > 0 && isSittableFurnitureBlock(lookedAtBlockId);
  const lookedIsWardrobe = lookedAtBlockId > 0 && isWardrobeFurnitureBlock(lookedAtBlockId);

  const actionBtnSize = isCompactHud ? 'w-11 h-11 rounded-xl' : 'w-14 h-14 rounded-2xl';
  const wideActionBtnSize = isCompactHud ? 'w-13 h-11 rounded-xl' : 'w-16 h-14 rounded-2xl';
  const actionIconSize = isCompactHud ? 18 : 22;

  return (
    <div
      style={{ bottom: `${bottomStackClearance}px` }}
      className={`absolute right-3 sm:right-6 flex flex-wrap justify-end gap-1.5 sm:gap-2 z-20 ${
        isShortLandscape
          ? 'max-w-[252px]'
          : isPortrait
          ? 'max-w-[min(198px,calc(100vw-124px))]'
          : 'max-w-[340px]'
      }`}
    >
      {lookedAtAnimal?.kind === 'npc' && (
        <button
          onPointerDown={(e) => {
            e.stopPropagation();
            useInputStore.getState().triggerMountHorse();
          }}
          className={`${wideActionBtnSize} border-2 border-amber-300 bg-gradient-to-br from-amber-500/85 to-indigo-600/85 text-white flex flex-col items-center justify-center transition-all shadow-xl ring-2 ring-amber-400/50 scale-105 cursor-pointer active:scale-95`}
          title="Conversar com NPC & Personalidades (Tecla G)"
        >
          <span className="text-base sm:text-lg leading-none">💬</span>
          <span className="text-[8px] font-extrabold uppercase tracking-tight leading-none mt-0.5">
            Conversar
          </span>
        </button>
      )}

      {lookedAtAnimal?.kind === 'horse' && !mountedHorseId && (
        <>
          {!lookedAtAnimal.isTamed ? (
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                useInputStore.getState().triggerTameHorse();
              }}
              className={`${wideActionBtnSize} border-2 border-pink-300 bg-gradient-to-br from-pink-600/85 to-amber-600/85 text-white flex flex-col items-center justify-center transition-all shadow-xl ring-2 ring-pink-400/50 scale-105 cursor-pointer active:scale-95`}
              title="Domar Cavalo — Dar Carinho para conquistar a confiança (Tecla G)"
            >
              <Heart size={actionIconSize} className="fill-pink-200 text-white animate-bounce" />
              <span className="text-[8px] font-extrabold uppercase tracking-tight leading-none mt-0.5">
                Domar ({Math.round(((lookedAtAnimal.trust ?? 0) / Math.max(1, lookedAtAnimal.maxTrust ?? 100)) * 100)}%)
              </span>
            </button>
          ) : (
            <>
              <button
                onPointerDown={(e) => {
                  e.stopPropagation();
                  useInputStore.getState().triggerMountHorse();
                }}
                className={`${wideActionBtnSize} border-2 border-amber-300 bg-gradient-to-br from-amber-500/85 to-emerald-600/85 text-white flex flex-col items-center justify-center transition-all shadow-xl ring-2 ring-amber-400/50 scale-105 cursor-pointer active:scale-95`}
                title="Montar no Cavalo Domado (Tecla G)"
              >
                <span className="text-base sm:text-lg leading-none">🐎</span>
                <span className="text-[8px] font-extrabold uppercase tracking-tight leading-none mt-0.5">
                  Montar
                </span>
              </button>
              <button
                onPointerDown={(e) => {
                  e.stopPropagation();
                  useInputStore.getState().triggerTameHorse();
                }}
                className={`${actionBtnSize} border border-pink-300/80 bg-pink-600/70 text-white flex flex-col items-center justify-center transition-all shadow-lg cursor-pointer active:scale-95`}
                title="Dar Carinho no Cavalo"
              >
                <Heart size={actionIconSize} className="fill-pink-200 text-white" />
                <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5">
                  Carinho
                </span>
              </button>
            </>
          )}
        </>
      )}

      {mountedHorseId && (
        <button
          onPointerDown={(e) => {
            e.stopPropagation();
            useInputStore.getState().triggerDismountHorse();
          }}
          className={`${wideActionBtnSize} border-2 border-amber-300 bg-gradient-to-br from-rose-600/85 to-amber-700/85 text-white flex flex-col items-center justify-center transition-all shadow-xl ring-2 ring-amber-400/50 scale-105 cursor-pointer active:scale-95`}
          title="Sair do Cavalo (Desmontar - Tecla X ou G)"
        >
          <ArrowDown size={actionIconSize} className="text-amber-200" />
          <span className="text-[8px] font-extrabold uppercase tracking-tight leading-none mt-0.5">
            Sair Cavalo
          </span>
        </button>
      )}

      {(isSeated || lookedIsSittable || lookedIsWardrobe) && !mountedHorseId && (
        <button
          onPointerDown={(e) => {
            e.stopPropagation();
            if (isSeated && !lookedIsWardrobe) {
              useInputStore.getState().triggerDismountHorse();
            } else {
              useInputStore.getState().triggerMountHorse();
            }
          }}
          className={`${wideActionBtnSize} border-2 border-amber-300 bg-gradient-to-br from-amber-600/90 to-stone-800/90 text-white flex flex-col items-center justify-center transition-all shadow-xl ring-2 ring-amber-400/50 scale-105 cursor-pointer active:scale-95`}
          title={
            lookedIsWardrobe
              ? 'Abrir Portas do Armário & Vestiário (Tecla G)'
              : isSeated
              ? 'Levantar da Cadeira/Trono (Espaço / X / G)'
              : 'Sentar na Cadeira/Trono (Tecla G)'
          }
        >
          <span className="text-base sm:text-lg leading-none">
            {lookedIsWardrobe ? '🚪' : '🪑'}
          </span>
          <span className="text-[8px] font-extrabold uppercase tracking-tight leading-none mt-0.5">
            {lookedIsWardrobe ? 'Vestiário' : isSeated ? 'Levantar' : 'Sentar'}
          </span>
        </button>
      )}

      {!isProne && (
        <>
          <button
            onPointerDown={(e) => {
              e.stopPropagation();
              useInputStore.getState().triggerAttackAnimal();
            }}
            className={`${actionBtnSize} border flex flex-col items-center justify-center transition-all shadow-lg cursor-pointer ${
              lookedAtAnimal
                ? 'bg-rose-600/65 border-rose-300 text-white ring-2 ring-rose-400/60 scale-105'
                : 'bg-rose-500/35 border-rose-400/60 text-rose-100 active:bg-rose-500/60'
            }`}
            title="Bater no Animal (Atacar com a mira ou de perto - Tecla F)"
          >
            <Swords size={actionIconSize} className={lookedAtAnimal ? 'text-amber-200' : ''} />
            <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5">
              Bater
            </span>
          </button>

          <button
            onPointerDown={(e) => {
              e.stopPropagation();
              useInputStore.getState().triggerKick();
            }}
            className={`${actionBtnSize} border flex flex-col items-center justify-center transition-all shadow-lg cursor-pointer ${
              lookedAtAnimal
                ? 'bg-orange-600/65 border-orange-300 text-white ring-2 ring-orange-400/60 scale-105'
                : 'bg-orange-500/35 border-orange-400/60 text-orange-100 active:bg-orange-500/60'
            }`}
            title="Chutar (Combo de 3 chutes com os pés - Tecla L)"
          >
            <Footprints size={actionIconSize} className={lookedAtAnimal ? 'text-amber-200' : ''} />
            <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5">
              Chutar
            </span>
          </button>
        </>
      )}

      <button
        onPointerDown={(e) => {
          e.stopPropagation();
          touchBreakHeldRef.current = true;
          useInputStore.getState().triggerBreak();
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          releaseTouchBreak();
        }}
        onPointerLeave={(e) => {
          e.stopPropagation();
          releaseTouchBreak();
        }}
        onPointerCancel={(e) => {
          e.stopPropagation();
          releaseTouchBreak();
        }}
        className={`${actionBtnSize} bg-red-500/30 border border-red-500/50 flex flex-col items-center justify-center text-white active:bg-red-500/50 transition-colors shadow-lg cursor-pointer`}
        title="Segure para Quebrar Bloco"
      >
        <Pickaxe size={actionIconSize} />
        <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5">
          Quebrar
        </span>
      </button>

      {isHoldingBow && !isProne && (
        <button
          type="button"
          onTouchStart={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          onTouchCancel={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            bowPointerIdRef.current = e.pointerId;
            bowPointerLastRef.current = { x: e.clientX, y: e.clientY };
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Ignore pointer capture errors
            }
            useInputStore.getState().setHoldingBowDraw(true);
          }}
          onPointerMove={(e) => {
            if (bowPointerIdRef.current !== e.pointerId) return;
            e.stopPropagation();
            const dx = e.clientX - bowPointerLastRef.current.x;
            const dy = e.clientY - bowPointerLastRef.current.y;
            bowPointerLastRef.current = { x: e.clientX, y: e.clientY };
            if (Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25) {
              useInputStore.getState().addLookDelta({ x: dx, y: dy });
            }
          }}
          onPointerUp={(e) => {
            e.preventDefault();
            e.stopPropagation();
            try {
              if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            } catch {
              // Ignore release errors
            }
            releaseBowPointer(e.pointerId);
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            releaseBowPointer(e.pointerId);
          }}
          className={`${wideActionBtnSize} relative touch-none select-none border flex flex-col items-center justify-center transition-colors shadow-lg cursor-pointer ${
            holdingBowDraw
              ? 'bg-amber-500/65 border-amber-300 text-amber-50 ring-2 ring-amber-300/70'
              : quiverEquipped && quiverArrowCount > 0
              ? 'bg-amber-500/35 border-amber-400/65 text-amber-100 active:bg-amber-500/55'
              : 'bg-stone-800/70 border-amber-500/40 text-amber-200/80 active:bg-amber-500/40'
          }`}
          title="Segure para levantar o arco, arraste para mirar e solte para atirar"
        >
          <span
            className={`absolute top-0.5 right-1 text-[8px] font-mono font-extrabold pointer-events-none ${
              !quiverEquipped || quiverArrowCount <= 0 ? 'text-rose-300' : 'text-amber-200'
            }`}
          >
            {!quiverEquipped ? '!' : quiverArrowCount}
          </span>
          <Crosshair size={actionIconSize} className="pointer-events-none" />
          <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5 pointer-events-none">
            {holdingBowDraw ? 'Soltar' : 'Mirar'}
          </span>
        </button>
      )}

      {!isToolItem(selectedBlock) && !isBowItem(selectedBlock) && (
        <button
          onPointerDown={(e) => {
            e.stopPropagation();
            useInputStore.getState().triggerPlace();
          }}
          className={`${actionBtnSize} ${
            isQuiverItem(selectedBlock) || isArrowItem(selectedBlock)
              ? 'bg-amber-500/35 border-amber-400/70 text-amber-100 active:bg-amber-500/55'
              : 'bg-blue-500/30 border-blue-500/50 text-white active:bg-blue-500/50'
          } border flex flex-col items-center justify-center transition-colors shadow-lg cursor-pointer`}
          title={
            isQuiverItem(selectedBlock)
              ? 'Equipar Aljava de Couro nas costas'
              : isArrowItem(selectedBlock)
              ? 'Colocar flechas dentro da Aljava'
              : gameMode === 'survival' && activeEdible && playerHunger < 20
              ? 'Comer Alimento'
              : 'Colocar Bloco'
          }
        >
          {isQuiverItem(selectedBlock) ? (
            <>
              <Backpack size={actionIconSize} className="text-amber-200" />
              <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5 text-amber-100">
                Equipar
              </span>
            </>
          ) : isArrowItem(selectedBlock) ? (
            <>
              <Backpack size={actionIconSize} className="text-amber-200" />
              <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5 text-amber-100">
                + Aljava
              </span>
            </>
          ) : gameMode === 'survival' && activeEdible && playerHunger < 20 ? (
            <>
              <Apple size={actionIconSize} className="text-emerald-300" />
              <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5 text-emerald-200">
                Comer
              </span>
            </>
          ) : (
            <>
              <Box size={actionIconSize} />
              <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5">
                Colocar
              </span>
            </>
          )}
        </button>
      )}

      {selectedBlock > 0 && (
        <button
          onPointerDown={(e) => {
            e.stopPropagation();
            useInventoryStore.getState().dropActiveHotbarItem(false);
          }}
          className={`${actionBtnSize} bg-amber-500/25 border border-amber-400/50 flex flex-col items-center justify-center text-amber-200 active:bg-amber-500/45 transition-colors shadow-lg cursor-pointer`}
          title="Largar Item 3D no chão (Q)"
        >
          <ArrowUpFromLine size={actionIconSize - 2} />
          <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5">
            Largar
          </span>
        </button>
      )}

      <button
        onPointerDown={(e) => {
          e.stopPropagation();
          useInputStore.getState().toggleSprint();
        }}
        className={`${actionBtnSize} border flex flex-col items-center justify-center transition-all shadow-lg relative cursor-pointer ${
          effectiveSprintTier === 'fast'
            ? 'bg-amber-500/55 border-amber-300 text-amber-100 ring-2 ring-amber-300/60'
            : effectiveSprintTier === 'run'
            ? 'bg-emerald-500/45 border-emerald-400 text-emerald-200 ring-2 ring-emerald-400/40'
            : 'bg-white/20 border-white/40 text-white active:bg-white/40'
        }`}
        title="1x Corrida | 2x Corrida Rápida | 1x Desativar (R / Ctrl)"
      >
        <Zap
          size={actionIconSize}
          className={
            effectiveSprintTier === 'fast'
              ? 'fill-amber-300 text-amber-100'
              : isSprintingActive
              ? 'fill-emerald-300 text-emerald-200'
              : ''
          }
        />
        <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5">
          {isFlying
            ? effectiveSprintTier === 'fast'
              ? 'Turbo MAX'
              : effectiveSprintTier === 'run'
              ? 'Turbo 1'
              : 'Voo Rápido'
            : effectiveSprintTier === 'fast'
            ? 'Rápida'
            : effectiveSprintTier === 'run'
            ? 'Corrida'
            : 'Correr'}
        </span>
      </button>

      <button
        onPointerDown={(e) => {
          e.stopPropagation();
          const input = useInputStore.getState();
          const player = usePlayerStore.getState();
          input.setHoldingCrouch(true);
          if (!player.isFlying && !player.isInWater) {
            input.toggleCrouch();
          }
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          useInputStore.getState().setHoldingCrouch(false);
        }}
        onPointerLeave={(e) => {
          e.stopPropagation();
          useInputStore.getState().setHoldingCrouch(false);
        }}
        className={`${actionBtnSize} border flex flex-col items-center justify-center transition-all shadow-lg relative cursor-pointer ${
          isCrouchingActive
            ? 'bg-amber-500/45 border-amber-400 text-amber-200 ring-2 ring-amber-400/40'
            : holdingCrouch
            ? 'bg-white/35 border-white/60 text-white'
            : 'bg-white/20 border-white/40 text-white active:bg-white/40'
        }`}
        title="Agachar / Esgueirar (Shift / C)"
      >
        {isFlying || isInWater ? <ArrowDown size={actionIconSize} /> : <ChevronsDown size={actionIconSize} />}
        <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5">
          {isFlying ? 'Descer' : isCrouchingActive ? 'Agachado' : 'Agachar'}
        </span>
      </button>

      {!isFlying && !mountedHorseId && !isSeated && (
        <button
          onPointerDown={(e) => {
            e.stopPropagation();
            useInputStore.getState().toggleProne();
          }}
          className={`${actionBtnSize} border flex flex-col items-center justify-center transition-all shadow-lg cursor-pointer ${
            isProne
              ? 'bg-emerald-500/45 border-emerald-300 text-emerald-100 ring-2 ring-emerald-400/50'
              : 'bg-white/20 border-white/40 text-white active:bg-white/40'
          }`}
          title="Deitar / Rastejar (P)"
        >
          <Minus size={actionIconSize - 2} />
          <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5">
            {isProne ? 'Deitado' : 'Deitar'}
          </span>
        </button>
      )}

      {isSprintingActive && !isFlying && !isInWater && !mountedHorseId && (
        <button
          onPointerDown={(e) => {
            e.stopPropagation();
            useInputStore.getState().triggerDive();
          }}
          className={`${actionBtnSize} bg-amber-500/40 border border-amber-300 flex flex-col items-center justify-center text-amber-100 active:bg-amber-500/60 transition-colors shadow-lg cursor-pointer`}
          title="Mergulho Tático (C correndo)"
        >
          <Wind size={actionIconSize - 2} />
          <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5">
            Mergulho
          </span>
        </button>
      )}

      {cqcPrompt && (!isProne || cqcPrompt.action === 'holdup') && (
        <button
          onPointerDown={(e) => {
            e.stopPropagation();
            if (cqcPrompt.action === 'holdup') {
              useInputStore.getState().triggerHoldUp();
            } else if (!isProne) {
              useInputStore.getState().triggerAttackAnimal();
            }
          }}
          className={`${wideActionBtnSize} border-2 border-amber-300 bg-rose-700/80 text-white flex flex-col items-center justify-center transition-all shadow-xl ring-2 ring-amber-400/50 scale-105 cursor-pointer active:scale-95`}
          title={cqcPrompt.action === 'holdup' ? 'Render Guarda (G)' : 'Nocaute Silencioso CQC (F)'}
        >
          <Hand size={actionIconSize - 2} />
          <span className="text-[8px] font-extrabold uppercase tracking-tight leading-none mt-0.5">
            {cqcPrompt.action === 'holdup' ? 'Render' : 'CQC'}
          </span>
        </button>
      )}

      <button
        onPointerDown={(e) => {
          e.stopPropagation();
          if (isWallCover || isCrouchingActive) {
            useInputStore.getState().triggerWallKnock();
          } else {
            useInputStore.getState().triggerThrowDecoy();
          }
        }}
        className={`${actionBtnSize} bg-stone-700/65 border border-stone-400/50 flex flex-col items-center justify-center text-stone-100 active:bg-stone-600 transition-colors shadow-lg cursor-pointer`}
        title={isWallCover || isCrouchingActive ? 'Bater na Parede para atrair guarda (Y)' : 'Arremessar Isca Sonora (Y)'}
      >
        <Radio size={actionIconSize - 2} />
        <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5">
          {isWallCover || isCrouchingActive ? 'Bater' : 'Isca'}
        </span>
      </button>

      <button
        onPointerDown={(e) => {
          e.stopPropagation();
          useInputStore.getState().triggerDodge();
        }}
        className={`${actionBtnSize} bg-sky-500/25 border border-sky-300/50 flex flex-col items-center justify-center text-sky-100 active:bg-sky-500/45 transition-colors shadow-lg cursor-pointer`}
        title="Esquivar em 4 Direções (Alt)"
      >
        <Wind size={actionIconSize - 2} />
        <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5">
          Esquivar
        </span>
      </button>

      <button
        onPointerDown={(e) => {
          e.stopPropagation();
          useInputStore.getState().triggerRoll();
        }}
        className={`${actionBtnSize} bg-indigo-500/25 border border-indigo-300/50 flex flex-col items-center justify-center text-indigo-100 active:bg-indigo-500/45 transition-colors shadow-lg cursor-pointer`}
        title="Rolar em Todas as Direções (K)"
      >
        <RotateCcw size={actionIconSize - 2} />
        <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5">
          Rolar
        </span>
      </button>

      {hasRoundShield && (
        <button
          onPointerDown={(e) => {
            e.stopPropagation();
            useInputStore.getState().setHoldingBlock(true);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            useInputStore.getState().setHoldingBlock(false);
          }}
          onPointerLeave={(e) => {
            e.stopPropagation();
            useInputStore.getState().setHoldingBlock(false);
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            useInputStore.getState().setHoldingBlock(false);
          }}
          className={`${actionBtnSize} border flex flex-col items-center justify-center transition-all shadow-lg cursor-pointer ${
            holdingBlock
              ? 'bg-cyan-500/45 border-cyan-300 text-cyan-100 ring-2 ring-cyan-300/50'
              : 'bg-cyan-500/20 border-cyan-300/45 text-cyan-100 active:bg-cyan-500/45'
          }`}
          title="Defender com Escudo Redondo (J / Botão Direito)"
        >
          <Shield size={actionIconSize - 2} />
          <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5">
            Defender
          </span>
        </button>
      )}

      {gameMode === 'creative' && (
        <button
          onPointerDown={(e) => {
            e.stopPropagation();
            usePlayerStore.getState().toggleFlight();
          }}
          className={`${actionBtnSize} border flex flex-col items-center justify-center transition-colors shadow-lg cursor-pointer ${
            isFlying
              ? 'bg-sky-400/50 border-sky-200 text-sky-50'
              : 'bg-sky-500/20 border-sky-300/45 text-sky-100 active:bg-sky-500/45'
          }`}
          title="Alternar Voo no Criativo (Espaço x2)"
        >
          <Wind size={actionIconSize - 2} />
          <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5">
            {isFlying ? 'Voando' : 'Voar'}
          </span>
        </button>
      )}

      {!isProne && (
        <button
          onPointerDown={(e) => {
            e.stopPropagation();
            useInputStore.getState().setHoldingJump(true);
            useInputStore.getState().triggerJump();
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            useInputStore.getState().setHoldingJump(false);
          }}
          onPointerLeave={(e) => {
            e.stopPropagation();
            useInputStore.getState().setHoldingJump(false);
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            useInputStore.getState().setHoldingJump(false);
          }}
          className={`${actionBtnSize} bg-white/20 border border-white/40 flex flex-col items-center justify-center text-white active:bg-white/40 transition-colors shadow-lg cursor-pointer`}
          title="Pular (Espaço)"
        >
          <ArrowUp size={actionIconSize} />
          <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5">
            Pular
          </span>
        </button>
      )}
    </div>
  );
});
