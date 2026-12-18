import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { X, Trash2, Compass, Info, Check } from 'lucide-react';
import { BLOCK_DEFS } from '../world/BlockRegistry';
import { useInventoryStore } from '../store/inventoryStore';
import { useNavigationStore } from '../store/navigationStore';
import { useSettingsStore } from '../store/settingsStore';
import { CreativeCatalogGrid } from './inventory/CreativeCatalogGrid';
import { SurvivalInventoryGrid } from './inventory/SurvivalInventoryGrid';

export function InventoryModal() {
  const isInventoryOpen = useNavigationStore((s) => s.isInventoryOpen);
  if (!isInventoryOpen) return null;
  return <InventoryModalContent />;
}

function InventoryModalContent() {
  const isInventoryOpen = useNavigationStore((s) => s.isInventoryOpen);
  const setInventoryOpen = useNavigationStore((s) => s.setInventoryOpen);
  const hotbarSlots = useInventoryStore((s) => s.hotbarSlots);
  const selectedBlock = useInventoryStore((s) => s.selectedBlock);
  const gameMode = useSettingsStore((s) => s.gameMode);

  const [holdingItem, setHoldingItem] = useState<{
    blockId: number;
    from?: { type: 'hotbar' | 'inventory'; index: number };
  } | null>(null);
  const holdingItemRef = useRef(holdingItem);
  holdingItemRef.current = holdingItem;

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimeout = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    if (toastTimeout.current) clearTimeout(toastTimeout.current);
    setToastMessage(msg);
    toastTimeout.current = window.setTimeout(() => setToastMessage(null), 1800);
  }, []);

  const hotbarSet = useMemo(() => {
    const s = new Set<number>();
    for (let i = 0; i < hotbarSlots.length; i++) {
      if (hotbarSlots[i] > 0) s.add(hotbarSlots[i]);
    }
    return s;
  }, [hotbarSlots]);

  useEffect(() => {
    if (!isInventoryOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyE') {
        const target = document.activeElement?.tagName.toLowerCase();
        if (target === 'input' && e.code === 'KeyE') {
          return;
        }
        e.preventDefault();
        setHoldingItem(null);
        setInventoryOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isInventoryOpen, setInventoryOpen]);

  const handleCatalogItemTap = useCallback(
    (blockId: number) => {
      const inv = useInventoryStore.getState();
      const def = BLOCK_DEFS[blockId];
      const blockName = def ? def.name : `Bloco #${blockId}`;

      const targetSlot = inv.selectedSlotIndex;
      inv.setHotbarSlot(targetSlot, blockId);
      inv.setSelectedBlock(blockId);
      inv.setActiveToolSlot('hotbar');
      showToast(`✓ ${blockName} no Slot ${targetSlot + 1}`);
      setHoldingItem(null);
    },
    [showToast]
  );

  const handleHotbarSlotTap = useCallback(
    (slotIdx: number) => {
      const inv = useInventoryStore.getState();
      inv.setSelectedSlotIndex(slotIdx);
      const currentInSlot = inv.hotbarSlots[slotIdx] || 0;
      const prevHolding = holdingItemRef.current;

      if (prevHolding) {
        inv.setHotbarSlot(slotIdx, prevHolding.blockId);
        inv.setSelectedBlock(prevHolding.blockId);
        inv.setActiveToolSlot('hotbar');

        if (prevHolding.from) {
          if (prevHolding.from.type === 'hotbar' && prevHolding.from.index !== slotIdx) {
            inv.setHotbarSlot(prevHolding.from.index, currentInSlot);
          } else if (prevHolding.from.type === 'inventory') {
            inv.setInventorySlot(prevHolding.from.index, currentInSlot);
          }
        }
        const def = BLOCK_DEFS[prevHolding.blockId];
        showToast(`✓ Slot ${slotIdx + 1}: ${def?.name || 'Item'}`);
        setHoldingItem(null);
      } else if (currentInSlot > 0) {
        const def = BLOCK_DEFS[currentInSlot];
        showToast(`Selecionado: ${def?.name}. Toque em outro slot para mover.`);
        setHoldingItem({ blockId: currentInSlot, from: { type: 'hotbar', index: slotIdx } });
      } else {
        setHoldingItem(null);
      }
    },
    [showToast]
  );

  const handleInventorySlotTap = useCallback(
    (slotIdx: number) => {
      const inv = useInventoryStore.getState();
      const currentInSlot = inv.inventorySlots[slotIdx] || 0;
      const prevHolding = holdingItemRef.current;

      if (prevHolding) {
        inv.setInventorySlot(slotIdx, prevHolding.blockId);

        if (prevHolding.from) {
          if (prevHolding.from.type === 'hotbar') {
            inv.setHotbarSlot(prevHolding.from.index, currentInSlot);
            if (prevHolding.from.index === inv.selectedSlotIndex) {
              inv.setSelectedBlock(currentInSlot);
            }
          } else if (prevHolding.from.type === 'inventory' && prevHolding.from.index !== slotIdx) {
            inv.setInventorySlot(prevHolding.from.index, currentInSlot);
          }
        }
        const def = BLOCK_DEFS[prevHolding.blockId];
        showToast(`✓ Guardado: ${def?.name || 'Item'}`);
        setHoldingItem(null);
      } else if (currentInSlot > 0) {
        const def = BLOCK_DEFS[currentInSlot];
        showToast(`Selecionado: ${def?.name}. Toque na Barra para equipar.`);
        setHoldingItem({ blockId: currentInSlot, from: { type: 'inventory', index: slotIdx } });
      } else {
        setHoldingItem(null);
      }
    },
    [showToast]
  );

  const handleClearHotbar = () => {
    const inv = useInventoryStore.getState();
    for (let i = 0; i < 9; i++) {
      inv.setHotbarSlot(i, 0);
    }
    inv.setSelectedBlock(0);
    setHoldingItem(null);
    showToast('Barra rápida esvaziada.');
  };

  const handleClose = () => {
    setHoldingItem(null);
    setInventoryOpen(false);
  };

  return (
    <div
      id="inventory-hud-modal"
      onPointerDown={(e) => {
        e.stopPropagation();
      }}
      className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-1 sm:p-3 select-none overflow-hidden pointer-events-auto touch-auto"
    >
      <div
        className="relative w-[min(96vw,780px)] h-[min(92vh,460px)] bg-[#292522] border-2 sm:border-3 border-[#4a423b] rounded-xl shadow-2xl flex flex-col overflow-hidden text-stone-200 pointer-events-auto"
        style={{
          boxShadow: '0 0 0 2px #181513, 0 20px 40px -10px rgba(0,0,0,0.9)',
        }}
      >
        {/* Header */}
        <div className="bg-[#1c1917] border-b border-[#4a423b] px-3 py-1.5 sm:py-2 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              <Compass size={14} />
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-xs sm:text-sm font-bold text-white tracking-wide font-sans truncate">
                Blocos & Inventário
              </h2>
              <span className="text-[11px] font-medium text-amber-300/90 whitespace-nowrap shrink-0">
                · {gameMode === 'creative' ? 'Criativo' : 'Sobrevivência'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              id="btn-clear-hotbar"
              onClick={handleClearHotbar}
              className="bg-stone-800 hover:bg-stone-700 active:bg-stone-900 text-stone-300 hover:text-white border border-stone-600 text-[10px] sm:text-xs px-2 py-1 rounded flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Esvaziar barra rápida"
            >
              <Trash2 size={11} className="text-amber-400" />
              <span>Esvaziar Barra</span>
            </button>

            <button
              id="btn-close-inventory"
              onClick={handleClose}
              className="bg-red-950/70 hover:bg-red-800 border border-red-700/80 text-red-200 hover:text-white px-2 py-1 rounded transition-colors flex items-center gap-1 text-[10px] sm:text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
              title="Fechar (E / ESC)"
            >
              <X size={14} />
              <span>Fechar</span>
            </button>
          </div>
        </div>

        {toastMessage && (
          <div className="bg-amber-400 text-stone-950 px-2.5 py-0.5 text-[11px] font-bold flex items-center justify-center gap-1.5 flex-shrink-0 border-b border-amber-500">
            <Check size={12} />
            <span>{toastMessage}</span>
          </div>
        )}

        <div className="flex-1 min-h-0 flex flex-row divide-x divide-[#4a423b] overflow-hidden">
          <CreativeCatalogGrid
            hotbarSet={hotbarSet}
            selectedBlock={selectedBlock}
            holdingBlockId={holdingItem?.blockId ?? null}
            onSelectBlock={handleCatalogItemTap}
          />

          <div className="w-1/2 flex flex-col p-2.5 sm:p-3 bg-[#221e1c] min-h-0 justify-between overflow-y-auto">
            <SurvivalInventoryGrid
              holdingFrom={holdingItem?.from}
              holdingBlockId={holdingItem?.blockId ?? null}
              onInventoryTap={handleInventorySlotTap}
              onHotbarTap={handleHotbarSlotTap}
              onQuiverArrowsUpdated={showToast}
            />
          </div>
        </div>

        <div className="bg-[#171413] border-t border-[#4a423b] px-3 py-1.5 flex justify-between items-center text-[10px] text-stone-400 flex-shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <Info size={12} className="text-amber-400 flex-shrink-0" />
            <span className="truncate">
              Toque em qualquer bloco do catálogo para equipar na barra rápida ou organizar seu inventário.
            </span>
          </div>
          <div className="font-mono text-stone-500 hidden sm:block flex-shrink-0">
            Atalho: <kbd className="bg-stone-800 px-1 py-0.5 rounded border border-stone-700 text-stone-300">E</kbd>
          </div>
        </div>
      </div>
    </div>
  );
}
