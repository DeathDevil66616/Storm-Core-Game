import React from 'react';
import { Backpack, Compass } from 'lucide-react';
import { useInventoryStore } from '../../store/inventoryStore';
import { useSettingsStore } from '../../store/settingsStore';
import { getBlockIconUrl } from '../../world/TextureAtlas';
import {
  ARROW_ITEM_ID,
  QUIVER_ITEM_ID,
  QUIVER_MAX_ARROWS,
  hasQuiverEquipped,
  getQuiverArrowCount,
  isArrowItem,
  isQuiverItem,
} from '../../world/ArcheryRegistry';
import { InventorySlotButton, HotbarSlotButton } from './CatalogSlotButtons';

export interface SurvivalInventoryGridProps {
  holdingFrom: { type: 'hotbar' | 'inventory'; index: number } | undefined;
  holdingBlockId?: number | null;
  onInventoryTap: (slotIdx: number) => void;
  onHotbarTap: (slotIdx: number) => void;
  onQuiverArrowsUpdated?: (message: string) => void;
}

export function SurvivalInventoryGrid({
  holdingFrom,
  holdingBlockId,
  onInventoryTap,
  onHotbarTap,
  onQuiverArrowsUpdated,
}: SurvivalInventoryGridProps) {
  const inventorySlots = useInventoryStore((s) => s.inventorySlots);
  const inventoryCounts = useInventoryStore((s) => s.inventoryCounts);
  const hotbarSlots = useInventoryStore((s) => s.hotbarSlots);
  const hotbarCounts = useInventoryStore((s) => s.hotbarCounts);
  const selectedSlotIndex = useInventoryStore((s) => s.selectedSlotIndex);
  const equippedArmor = useInventoryStore((s) => s.equippedArmor);
  const setEquippedQuiver = useInventoryStore((s) => s.setEquippedQuiver);
  const unequipQuiver = useInventoryStore((s) => s.unequipQuiver);
  const depositArrowsToQuiver = useInventoryStore((s) => s.depositArrowsToQuiver);
  const withdrawArrowsFromQuiver = useInventoryStore((s) => s.withdrawArrowsFromQuiver);
  const gameMode = useSettingsStore((s) => s.gameMode);

  const quiverEquipped = hasQuiverEquipped(equippedArmor);
  const quiverArrows = getQuiverArrowCount(equippedArmor);

  const handleEquipOrUnequipQuiver = () => {
    const inv = useInventoryStore.getState();
    if (quiverEquipped) {
      unequipQuiver();
      onQuiverArrowsUpdated?.('Aljava guardada no inventário.');
      return;
    }
    const hbIdx = inv.hotbarSlots.findIndex((id) => isQuiverItem(id));
    if (hbIdx !== -1) {
      const nextHotbar = [...inv.hotbarSlots];
      const nextCounts = [...inv.hotbarCounts];
      nextHotbar[hbIdx] = 0;
      nextCounts[hbIdx] = 0;
      useInventoryStore.setState({
        hotbarSlots: nextHotbar,
        hotbarCounts: nextCounts,
        selectedBlock:
          inv.activeToolSlot === 'hotbar' && inv.selectedSlotIndex === hbIdx
            ? 0
            : inv.selectedBlock,
      });
      setEquippedQuiver(QUIVER_ITEM_ID);
      onQuiverArrowsUpdated?.('✓ Aljava equipada nas costas.');
      return;
    }
    const invIdx = inv.inventorySlots.findIndex((id) => isQuiverItem(id));
    if (invIdx !== -1) {
      const nextInv = [...inv.inventorySlots];
      const nextCounts = [...inv.inventoryCounts];
      nextInv[invIdx] = 0;
      nextCounts[invIdx] = 0;
      useInventoryStore.setState({
        inventorySlots: nextInv,
        inventoryCounts: nextCounts,
      });
      setEquippedQuiver(QUIVER_ITEM_ID);
      onQuiverArrowsUpdated?.('✓ Aljava equipada nas costas.');
      return;
    }
    if (gameMode === 'creative') {
      setEquippedQuiver(QUIVER_ITEM_ID);
      onQuiverArrowsUpdated?.('✓ Aljava equipada nas costas.');
    } else {
      onQuiverArrowsUpdated?.('Pegue uma Aljava de Couro primeiro para equipar.');
    }
  };

  const handleDepositArrows = () => {
    if (!quiverEquipped) {
      onQuiverArrowsUpdated?.('Equipe a Aljava de Couro primeiro.');
      return;
    }
    const added = depositArrowsToQuiver(QUIVER_MAX_ARROWS);
    if (added > 0) {
      onQuiverArrowsUpdated?.(`✓ ${added} flecha(s) colocada(s) na aljava.`);
    } else if (quiverArrows >= QUIVER_MAX_ARROWS) {
      onQuiverArrowsUpdated?.('A aljava já está cheia (64 flechas).');
    } else {
      onQuiverArrowsUpdated?.('Pegue flechas no inventário ou catálogo para colocar na aljava.');
    }
  };

  const handleWithdrawArrows = () => {
    if (!quiverEquipped || quiverArrows <= 0) return;
    const removed = withdrawArrowsFromQuiver(QUIVER_MAX_ARROWS);
    if (removed > 0) {
      onQuiverArrowsUpdated?.(`${removed} flecha(s) retirada(s) da aljava.`);
    } else {
      onQuiverArrowsUpdated?.('Inventário cheio para retirar flechas.');
    }
  };

  let filledInvCount = 0;
  for (let i = 0; i < inventorySlots.length; i++) {
    if (inventorySlots[i] > 0) filledInvCount++;
  }
  let filledHotbarCount = 0;
  for (let i = 0; i < hotbarSlots.length; i++) {
    if (hotbarSlots[i] > 0) filledHotbarCount++;
  }

  return (
    <>
      <div className="mb-2 bg-[#161413] px-2 py-1.5 rounded-lg border border-stone-800 flex items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              handleEquipOrUnequipQuiver();
            }}
            className={`w-8 h-8 rounded border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
              quiverEquipped
                ? 'border-amber-500/70 bg-[#29221c] hover:border-amber-300'
                : 'border-dashed border-stone-700 bg-stone-900/50 hover:border-amber-500/60'
            }`}
            title={
              quiverEquipped
                ? 'Aljava equipada (Clique para guardar)'
                : 'Aljava vazia (Clique para equipar)'
            }
          >
            {quiverEquipped ? (
              <img
                src={getBlockIconUrl(QUIVER_ITEM_ID)}
                alt="Aljava"
                className="w-5 h-5 [image-rendering:pixelated] object-contain pointer-events-none"
              />
            ) : (
              <Backpack size={13} className="text-stone-500" />
            )}
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              handleDepositArrows();
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              handleWithdrawArrows();
            }}
            className={`h-8 px-2 rounded border flex items-center gap-1.5 cursor-pointer transition-colors ${
              quiverEquipped && isArrowItem(holdingBlockId)
                ? 'border-amber-400 bg-amber-950/60 ring-1 ring-amber-400'
                : quiverEquipped
                ? 'border-[#3f3833] bg-[#221e1b] hover:border-amber-400'
                : 'border-stone-800 bg-stone-900/40 opacity-65'
            }`}
            title="Clique para colocar flechas na aljava · Botão direito para retirar"
          >
            <img
              src={getBlockIconUrl(ARROW_ITEM_ID)}
              alt="Flechas"
              className="w-4 h-4 [image-rendering:pixelated] object-contain pointer-events-none"
            />
            <span className="text-[10px] font-bold font-mono text-amber-200 tabular-nums">
              {quiverArrows}/{QUIVER_MAX_ARROWS}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {quiverEquipped && (
            <>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  handleDepositArrows();
                }}
                className="px-1.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/45 text-[9px] font-bold text-amber-200 cursor-pointer"
                title="Colocar flechas dentro da aljava"
              >
                + Flechas
              </button>
              {quiverArrows > 0 && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    handleWithdrawArrows();
                  }}
                  className="px-1.5 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-[9px] font-semibold text-stone-300 cursor-pointer"
                  title="Retirar flechas da aljava"
                >
                  Retirar
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="mb-2 flex-1 flex flex-col justify-center">
        <div className="flex items-center justify-between mb-1 px-0.5">
          <span className="text-[10px] sm:text-[11px] font-bold text-stone-300 uppercase tracking-wider flex items-center gap-1">
            <Backpack size={11} className="text-amber-400" />
            Inventário (27 Slots)
          </span>
          <span className="text-[9px] text-stone-400">{filledInvCount}/27</span>
        </div>

        <div className="bg-[#161413] p-1.5 rounded-lg border border-stone-800 grid grid-cols-9 gap-0.5 sm:gap-1">
          {inventorySlots.map((blockId, slotIdx) => (
            <InventorySlotButton
              key={slotIdx}
              slotIdx={slotIdx}
              blockId={blockId}
              count={inventoryCounts[slotIdx] || (blockId > 0 ? 1 : 0)}
              isHoldingThis={
                holdingFrom?.type === 'inventory' && holdingFrom?.index === slotIdx
              }
              onTap={onInventoryTap}
            />
          ))}
        </div>
      </div>

      <div className="flex-shrink-0">
        <div className="flex items-center justify-between mb-1 px-0.5">
          <span className="text-[10px] sm:text-[11px] font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1">
            <Compass size={11} />
            Barra Rápida (9 Slots)
          </span>
          <span className="text-[9px] text-stone-400">{filledHotbarCount}/9</span>
        </div>

        <div className="bg-[#161413] p-1.5 rounded-lg border border-stone-800 grid grid-cols-9 gap-0.5 sm:gap-1">
          {hotbarSlots.map((blockId, slotIdx) => (
            <HotbarSlotButton
              key={slotIdx}
              slotIdx={slotIdx}
              blockId={blockId}
              count={hotbarCounts[slotIdx] || (blockId > 0 ? 1 : 0)}
              isActive={selectedSlotIndex === slotIdx}
              isHoldingThis={
                holdingFrom?.type === 'hotbar' && holdingFrom?.index === slotIdx
              }
              onTap={onHotbarTap}
            />
          ))}
        </div>
      </div>
    </>
  );
}
