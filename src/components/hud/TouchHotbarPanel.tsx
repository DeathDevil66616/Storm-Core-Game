import React, { useEffect, useState } from 'react';
import {
  ArrowUp,
  ArrowDown,
  Backpack,
  Heart,
  Drumstick,
  Swords,
  Activity,
} from 'lucide-react';
import { useInventoryStore } from '../../store/inventoryStore';
import { useInputStore } from '../../store/inputStore';
import { useSettingsStore } from '../../store/settingsStore';
import { usePlayerStore } from '../../store/playerStore';
import { useNavigationStore } from '../../store/navigationStore';
import { getBlockIconUrl } from '../../world/TextureAtlas';
import { BLOCK_DEFS } from '../../world/BlockRegistry';
import { DedicatedToolSlot, getToolDef } from '../../world/ToolRegistry';
import { BOW_BLOCK_DEF, hasQuiverEquipped, getQuiverArrowCount } from '../../world/ArcheryRegistry';

const HotbarButton = React.memo(function HotbarButton({
  slotIdx,
  blockType,
  count,
  gameMode,
  isActive,
  isShortLandscape,
}: {
  slotIdx: number;
  blockType: number;
  count: number;
  gameMode: 'creative' | 'survival';
  isActive: boolean;
  isShortLandscape: boolean;
}) {
  const def = blockType > 0 ? BLOCK_DEFS[blockType] : null;
  const name = def ? def.name : 'Vazio (Mão Livre)';

  const sizeClass = isShortLandscape
    ? 'w-8 h-8 rounded-lg'
    : 'w-[29px] h-[29px] min-[390px]:w-8 min-[390px]:h-8 sm:w-10 sm:h-10 md:w-11 md:h-11 rounded-lg sm:rounded-xl';

  return (
    <button
      onPointerDown={(e) => {
        e.stopPropagation();
        useInventoryStore.getState().setSelectedSlotIndex(slotIdx);
      }}
      onWheel={(e) => {
        e.stopPropagation();
        const s = useInventoryStore.getState();
        const total = s.hotbarSlots.length;
        if (e.deltaY > 0) {
          s.setSelectedSlotIndex((s.selectedSlotIndex + 1) % total);
        } else if (e.deltaY < 0) {
          s.setSelectedSlotIndex((s.selectedSlotIndex - 1 + total) % total);
        }
      }}
      className={`${sizeClass} flex-shrink-0 border-2 relative flex items-center justify-center p-0.5 sm:p-1 transition-transform ${
        isActive
          ? 'border-amber-400 bg-slate-800 scale-105 z-10'
          : blockType > 0
          ? 'border-slate-700/80 bg-slate-800/90 hover:border-slate-500'
          : 'border-slate-800/60 bg-slate-900/60 hover:border-slate-700'
      }`}
      title={`${slotIdx + 1}: ${name}${blockType > 0 && gameMode === 'survival' ? ` (x${count})` : ''}`}
    >
      {blockType > 0 && (
        <img
          src={getBlockIconUrl(blockType)}
          alt={name}
          decoding="async"
          className={
            isShortLandscape
              ? 'w-5 h-5 [image-rendering:pixelated] object-contain pointer-events-none'
              : 'w-4 h-4 min-[390px]:w-5 min-[390px]:h-5 sm:w-6 sm:h-6 [image-rendering:pixelated] object-contain pointer-events-none'
          }
        />
      )}
      {blockType > 0 && (gameMode === 'survival' || count > 1) && (
        <span className="absolute top-0 left-0.5 text-[7px] sm:text-[9px] font-mono text-amber-300 font-extrabold bg-black/80 px-0.5 sm:px-1 rounded leading-none pointer-events-none">
          {count}
        </span>
      )}
      <span className="absolute bottom-0 right-0.5 text-[7px] sm:text-[9px] font-mono text-white/90 font-bold bg-black/70 px-0.5 sm:px-1 rounded leading-none pointer-events-none">
        {slotIdx + 1}
      </span>
    </button>
  );
});

const TouchStaminaBar = React.memo(function TouchStaminaBar() {
  const gameMode = useSettingsStore((s) => s.gameMode);
  const playerStamina = usePlayerStore((s) => s.playerStamina);
  const isPlayerStaminaDepleted = usePlayerStore((s) => s.isPlayerStaminaDepleted);
  if (gameMode !== 'survival' || playerStamina >= 99.5) return null;
  return (
    <div className="w-full px-2 mb-1">
      <div className="w-full h-1.5 bg-neutral-950/85 rounded-full border border-white/10 overflow-hidden shadow-sm">
        <div
          className={`h-full transition-all duration-75 ${
            isPlayerStaminaDepleted
              ? 'bg-gradient-to-r from-orange-500 to-amber-400 animate-pulse'
              : 'bg-gradient-to-r from-emerald-500 to-cyan-400'
          }`}
          style={{ width: `${Math.max(2, Math.min(100, playerStamina))}%` }}
        />
      </div>
    </div>
  );
});

const TouchSurvivalStatusBars = React.memo(function TouchSurvivalStatusBars({
  isCompactHud,
}: {
  isCompactHud: boolean;
}) {
  const gameMode = useSettingsStore((s) => s.gameMode);
  const playerHealth = usePlayerStore((s) => s.playerHealth);
  const playerHunger = usePlayerStore((s) => s.playerHunger);
  const playerAir = usePlayerStore((s) => s.playerAir);
  const isUnderwater = usePlayerStore((s) => s.isUnderwater);
  const lastDamageTime = usePlayerStore((s) => s.lastDamageTime);
  const selectedBlock = useInventoryStore((s) => s.selectedBlock);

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

  if (gameMode !== 'survival') return null;

  const activeBlockDef = selectedBlock > 0 ? BLOCK_DEFS[selectedBlock] : null;

  return (
    <div className="w-full flex flex-col items-center gap-1 px-1">
      {(isUnderwater || playerAir < 19.9) && (
        <div className="flex justify-end gap-0.5 pr-1">
          {Array.from({ length: 10 }).map((_, idx) => {
            const bubbleVal = (idx + 1) * 2;
            const filled = playerAir >= bubbleVal - 0.5;
            return (
              <div
                key={idx}
                className={`w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 rounded-full border ${
                  filled
                    ? 'bg-sky-400/90 border-sky-200 shadow-sm'
                    : 'bg-sky-950/40 border-sky-500/30'
                }`}
              />
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 sm:gap-4 bg-neutral-950/90 px-2 sm:px-3 py-0.5 sm:py-1 rounded-xl border border-white/10 shadow-md max-w-full">
        <div className="flex items-center gap-0.5 shrink-0" title={`Vida: ${Math.ceil(playerHealth)} / 20`}>
          {Array.from({ length: 10 }).map((_, i) => {
            const hpThreshold = (i + 1) * 2;
            const isFull = playerHealth >= hpThreshold;
            const isHalf = !isFull && playerHealth >= hpThreshold - 1;
            return (
              <Heart
                key={i}
                size={isCompactHud ? 12 : 14}
                className={`transition-transform ${
                  recentlyDamaged ? 'scale-110' : ''
                } ${
                  isFull
                    ? 'fill-red-500 text-red-400'
                    : isHalf
                    ? 'fill-red-500/55 text-red-400'
                    : 'fill-neutral-800 text-neutral-600'
                }`}
              />
            );
          })}
        </div>

        {!isCompactHud && (
          <span className="text-[10px] font-bold text-stone-300 truncate max-w-[140px]">
            {activeBlockDef ? activeBlockDef.name : 'Sobrevivência'}
          </span>
        )}

        <div className="flex items-center gap-0.5 shrink-0" title={`Fome: ${Math.ceil(playerHunger)} / 20`}>
          {Array.from({ length: 10 }).map((_, i) => {
            const hungerThreshold = (i + 1) * 2;
            const isFull = playerHunger >= hungerThreshold;
            const isHalf = !isFull && playerHunger >= hungerThreshold - 1;
            return (
              <Drumstick
                key={i}
                size={isCompactHud ? 12 : 14}
                className={
                  isFull
                    ? 'fill-amber-500 text-amber-300'
                    : isHalf
                    ? 'fill-amber-500/55 text-amber-400'
                    : 'fill-neutral-800 text-neutral-600'
                }
              />
            );
          })}
        </div>
      </div>
    </div>
  );
});

const TouchDedicatedToolBar = React.memo(function TouchDedicatedToolBar() {
  const equippedTools = useInventoryStore((s) => s.equippedTools);
  const equippedHolsters = useInventoryStore((s) => s.equippedHolsters);
  const equippedArmor = useInventoryStore((s) => s.equippedArmor);
  const activeToolSlot = useInventoryStore((s) => s.activeToolSlot);
  const setActiveToolSlot = useInventoryStore((s) => s.setActiveToolSlot);

  const quiverArrowCount = getQuiverArrowCount(equippedArmor);
  const availableToolSlots = (
    [
      { type: 'sword' as DedicatedToolSlot, label: 'Espada', keyHint: 'Z' },
      { type: 'pickaxe' as DedicatedToolSlot, label: 'Picareta', keyHint: 'X' },
      { type: 'axe' as DedicatedToolSlot, label: 'Machado', keyHint: 'H' },
      { type: 'shovel' as DedicatedToolSlot, label: 'Pá', keyHint: 'V' },
      { type: 'bow' as DedicatedToolSlot, label: 'Arco', keyHint: 'M' },
    ] as const
  ).filter(({ type }) =>
    type === 'bow'
      ? hasQuiverEquipped(equippedArmor) && (equippedTools.bow || 0) > 0
      : (equippedHolsters[type] || 0) > 0 && (equippedTools[type] || 0) > 0
  );

  if (availableToolSlots.length === 0) return null;

  return (
    <div className="flex flex-wrap justify-center items-center gap-1 sm:gap-1.5 pointer-events-auto bg-neutral-950/85 px-2 py-1 rounded-xl border border-white/10 shadow-lg max-w-full">
      <span className="text-[9px] font-extrabold uppercase tracking-wider text-amber-400 flex items-center gap-1 font-mono pr-0.5">
        <Swords size={12} />
        <span className="hidden sm:inline">Ferramentas:</span>
      </span>
      {availableToolSlots.map(({ type, label, keyHint }) => {
        const toolId = equippedTools[type] || 0;
        const isEmpunhado = activeToolSlot === type;
        const toolDef = toolId > 0 ? getToolDef(toolId) : null;

        return (
          <button
            key={type}
            onPointerDown={(e) => {
              e.stopPropagation();
              setActiveToolSlot(isEmpunhado ? 'hotbar' : type);
            }}
            onWheel={(e) => {
              e.stopPropagation();
              setActiveToolSlot(type);
            }}
            className={`relative w-7 h-7 sm:w-9 sm:h-9 rounded-lg border flex items-center justify-center transition-all cursor-pointer ${
              isEmpunhado
                ? 'border-amber-400 bg-amber-950/80 ring-2 ring-amber-400/80 shadow-md scale-105'
                : 'border-neutral-700 bg-neutral-900/90 hover:border-amber-400/70 hover:bg-neutral-800'
            }`}
            title={
              type === 'bow'
                ? `${BOW_BLOCK_DEF.name} (${keyHint})\nPendurado na aljava (${quiverArrowCount} flechas)\nClique para ${isEmpunhado ? 'guardar' : 'empunhar'}`
                : toolDef
                ? `${toolDef.name} (${keyHint})\nVelocidade: ${toolDef.miningSpeed}x | Dano: +${toolDef.attackDamageBonus}\nClique para ${isEmpunhado ? 'guardar' : 'empunhar'}`
                : `${label} (${keyHint})`
            }
          >
            <img
              src={getBlockIconUrl(toolId)}
              alt={label}
              className="w-5 h-5 sm:w-6 sm:h-6 [image-rendering:pixelated] object-contain pointer-events-none"
            />
            {isEmpunhado && (
              <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-400 ring-1 ring-black" />
            )}
            <span className="absolute -bottom-1 -right-0.5 text-[7px] font-mono font-bold text-stone-400 bg-black/75 px-0.5 rounded leading-none pointer-events-none">
              {keyHint}
            </span>
          </button>
        );
      })}
    </div>
  );
});

interface TouchHotbarPanelProps {
  isShortLandscape: boolean;
  isCompactHud: boolean;
}

export const TouchHotbarPanel = React.memo(function TouchHotbarPanel({
  isShortLandscape,
  isCompactHud,
}: TouchHotbarPanelProps) {
  const showHotbar = useSettingsStore((s) => s.showHotbar);
  const showTouchControls = useSettingsStore((s) => s.showTouchControls);
  const showTopControls = useSettingsStore((s) => s.showTopControls);
  const gameMode = useSettingsStore((s) => s.gameMode);

  const hotbarSlots = useInventoryStore((s) => s.hotbarSlots);
  const hotbarCounts = useInventoryStore((s) => s.hotbarCounts);
  const selectedSlotIndex = useInventoryStore((s) => s.selectedSlotIndex);

  const mountedHorseId = usePlayerStore((s) => s.mountedHorseId);
  const seatedFurniture = usePlayerStore((s) => s.seatedFurniture);

  if (!showHotbar) return null;

  const seatedDef = seatedFurniture ? BLOCK_DEFS[seatedFurniture.blockId] : null;

  return (
    <div className="absolute bottom-1.5 sm:bottom-2.5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 sm:gap-1.5 z-20 max-w-[calc(100vw-8px)]">
      {!showTouchControls && seatedFurniture && !mountedHorseId && (
        <div className="pointer-events-auto flex items-center gap-2 bg-neutral-950/92 border border-amber-400/50 px-3 py-1 rounded-2xl shadow-xl max-w-full">
          <span className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5 truncate">
            <span>🪑 Sentado: {seatedDef ? seatedDef.name : 'Assento Medieval'}</span>
          </span>
          <button
            onPointerDown={(e) => {
              e.stopPropagation();
              useInputStore.getState().triggerDismountHorse();
            }}
            className="px-2.5 py-1 rounded-xl bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-500 hover:to-rose-500 text-white text-xs font-extrabold border border-amber-200/70 shadow-md flex items-center gap-1 cursor-pointer active:scale-95 transition-all shrink-0"
            title="Levantar do Assento (Espaço / X / G)"
          >
            <ArrowUp size={14} />
            <span>Levantar</span>
          </button>
        </div>
      )}

      {!showTouchControls && mountedHorseId && (
        <div className="pointer-events-auto flex items-center gap-2 bg-neutral-950/92 border border-amber-400/50 px-3 py-1 rounded-2xl shadow-xl max-w-full">
          <span className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5 truncate">
            <span>🐎 Montado no Cavalo</span>
          </span>
          <button
            onPointerDown={(e) => {
              e.stopPropagation();
              useInputStore.getState().triggerDismountHorse();
            }}
            className="px-2.5 py-1 rounded-xl bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-white text-xs font-extrabold border border-amber-200/70 shadow-md flex items-center gap-1 cursor-pointer active:scale-95 transition-all shrink-0"
            title="Sair do Cavalo (Tecla X ou G)"
          >
            <ArrowDown size={14} />
            <span>Sair do Cavalo</span>
          </button>
        </div>
      )}

      <TouchStaminaBar />
      <TouchSurvivalStatusBars isCompactHud={isCompactHud} />
      <TouchDedicatedToolBar />

      <div className="flex gap-[3px] min-[390px]:gap-1 sm:gap-1.5 pointer-events-auto bg-neutral-950/90 px-1.5 sm:px-2.5 py-1 sm:py-1.5 rounded-xl sm:rounded-2xl items-center border border-white/10 shadow-xl max-w-full">
        {hotbarSlots.map((blockType, slotIdx) => (
          <HotbarButton
            key={slotIdx}
            slotIdx={slotIdx}
            blockType={blockType}
            count={hotbarCounts[slotIdx] || (blockType > 0 ? 1 : 0)}
            gameMode={gameMode}
            isActive={selectedSlotIndex === slotIdx}
            isShortLandscape={isShortLandscape}
          />
        ))}

        <div className="w-px h-6 sm:h-8 bg-white/20 mx-0.5 flex-shrink-0" />

        {!showTopControls && (
          <button
            onPointerDown={(e) => {
              e.stopPropagation();
              document.exitPointerLock?.();
              useNavigationStore.getState().setCharacterStatusOpen(true);
            }}
            className={`${
              isShortLandscape
                ? 'w-8 h-8 rounded-lg'
                : 'w-[29px] h-[29px] min-[390px]:w-8 min-[390px]:h-8 sm:w-10 sm:h-10 md:w-11 md:h-11 rounded-lg sm:rounded-xl'
            } flex-shrink-0 bg-stone-800/90 hover:bg-stone-700 text-amber-300 border-2 border-stone-600 hover:border-amber-400 flex items-center justify-center transition-colors shadow-md cursor-pointer`}
            title="Ver Status 3D & Equipamentos do Personagem (I / Tab)"
          >
            <Activity size={isCompactHud ? 16 : 19} />
          </button>
        )}

        <button
          onPointerDown={(e) => {
            e.stopPropagation();
            document.exitPointerLock?.();
            useNavigationStore.getState().setInventoryOpen(true);
          }}
          className={`${
            isShortLandscape
              ? 'w-8 h-8 rounded-lg'
              : 'w-[29px] h-[29px] min-[390px]:w-8 min-[390px]:h-8 sm:w-10 sm:h-10 md:w-11 md:h-11 rounded-lg sm:rounded-xl'
          } flex-shrink-0 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-2 border-amber-500/40 hover:border-amber-400 flex items-center justify-center transition-colors shadow-md cursor-pointer`}
          title="Ver Itens & Inventário Completo (E)"
        >
          <Backpack size={isCompactHud ? 16 : 19} />
        </button>
      </div>
    </div>
  );
});
