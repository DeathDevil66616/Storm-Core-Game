import React, { useState, useEffect, useCallback } from 'react';
import { useNavigationStore } from '../store/navigationStore';
import { useInventoryStore } from '../store/inventoryStore';
import { BLOCK_DEFS, BlockDef } from '../world/BlockRegistry';
import { decodeMedievalFurnitureBlock } from '../world/MedievalFurniture';
import { getBlockIconUrl } from '../world/TextureAtlas';
import { X, Package, Shield, ArrowDownUp } from 'lucide-react';

const STORAGE_SLOT_COUNT = 27;

function getStorageStorageKey(x: number, y: number, z: number): string {
  return `sc_furn_storage_${x}_${y}_${z}`;
}

export function MedievalFurnitureStorageModal() {
  const activeWardrobeModal = useNavigationStore(s => s.activeWardrobeModal);
  const closeWardrobeModal = useNavigationStore(s => s.closeWardrobeModal);
  const hotbarSlots = useInventoryStore(s => s.hotbarSlots);
  const inventorySlots = useInventoryStore(s => s.inventorySlots);
  const setHotbarSlot = useInventoryStore(s => s.setHotbarSlot);
  const setInventorySlot = useInventoryStore(s => s.setInventorySlot);

  // Storage container contents (27 slots)
  const [chestSlots, setChestSlots] = useState<number[]>(() => new Array(STORAGE_SLOT_COUNT).fill(0));

  // Load container contents when modal opens
  useEffect(() => {
    if (!activeWardrobeModal) return;
    const { x, y, z } = activeWardrobeModal;
    const key = getStorageStorageKey(x, y, z);
    try {
      const saved = localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === STORAGE_SLOT_COUNT) {
          setChestSlots(parsed);
          return;
        }
      }
    } catch {
      // ignore
    }
    setChestSlots(new Array(STORAGE_SLOT_COUNT).fill(0));
  }, [activeWardrobeModal]);

  // Save container contents on change
  const saveChestSlots = useCallback((newSlots: number[]) => {
    setChestSlots(newSlots);
    if (!activeWardrobeModal) return;
    const { x, y, z } = activeWardrobeModal;
    const key = getStorageStorageKey(x, y, z);
    try {
      localStorage.setItem(key, JSON.stringify(newSlots));
    } catch {
      // ignore
    }
  }, [activeWardrobeModal]);

  // Move item from Chest to Player
  const handleChestSlotClick = (slotIdx: number) => {
    const itemInChest = chestSlots[slotIdx];
    if (itemInChest <= 0) return;

    // 1. Try empty hotbar slot
    const emptyHotbarIdx = hotbarSlots.findIndex(id => id === 0);
    if (emptyHotbarIdx !== -1) {
      setHotbarSlot(emptyHotbarIdx, itemInChest);
      const nextChest = [...chestSlots];
      nextChest[slotIdx] = 0;
      saveChestSlots(nextChest);
      return;
    }

    // 2. Try empty inventory slot
    const emptyInvIdx = inventorySlots.findIndex(id => id === 0);
    if (emptyInvIdx !== -1) {
      setInventorySlot(emptyInvIdx, itemInChest);
      const nextChest = [...chestSlots];
      nextChest[slotIdx] = 0;
      saveChestSlots(nextChest);
      return;
    }
  };

  // Move item from Player Hotbar to Chest
  const handleHotbarSlotClick = (slotIdx: number) => {
    const itemInHotbar = hotbarSlots[slotIdx];
    if (itemInHotbar <= 0) return;

    const emptyChestIdx = chestSlots.findIndex(id => id === 0);
    if (emptyChestIdx !== -1) {
      const nextChest = [...chestSlots];
      nextChest[emptyChestIdx] = itemInHotbar;
      saveChestSlots(nextChest);
      setHotbarSlot(slotIdx, 0);
    }
  };

  // Move item from Player Inventory to Chest
  const handleInventorySlotClick = (slotIdx: number) => {
    const itemInInv = inventorySlots[slotIdx];
    if (itemInInv <= 0) return;

    const emptyChestIdx = chestSlots.findIndex(id => id === 0);
    if (emptyChestIdx !== -1) {
      const nextChest = [...chestSlots];
      nextChest[emptyChestIdx] = itemInInv;
      saveChestSlots(nextChest);
      setInventorySlot(slotIdx, 0);
    }
  };

  // Close on Escape or E
  useEffect(() => {
    if (!activeWardrobeModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyE') {
        e.preventDefault();
        closeWardrobeModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeWardrobeModal, closeWardrobeModal]);

  if (!activeWardrobeModal) return null;

  const blockDef: BlockDef | undefined = activeWardrobeModal.blockId ? BLOCK_DEFS[activeWardrobeModal.blockId] : undefined;
  const furn = activeWardrobeModal.blockId ? decodeMedievalFurnitureBlock(activeWardrobeModal.blockId) : null;
  const title = furn?.name || blockDef?.name || 'Compartimento de Armazenamento Medieval';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 select-none">
      <div className="w-full max-w-lg bg-[#27211c] border-2 border-[#544436] rounded-xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="bg-[#1c1815] border-b border-[#47392c] px-3.5 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Package size={16} className="text-amber-400" />
            <h3 className="text-sm font-bold text-amber-200 tracking-wide">{title}</h3>
          </div>
          <button
            onClick={closeWardrobeModal}
            className="text-stone-400 hover:text-white bg-stone-800 hover:bg-stone-700 p-1 rounded-md transition-colors"
            title="Fechar (ESC / E)"
          >
            <X size={14} />
          </button>
        </div>

        {/* Content */}
        <div className="p-3.5 space-y-3">
          {/* Storage Grid (27 slots) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold text-stone-300 uppercase tracking-wider flex items-center gap-1">
                <Shield size={12} className="text-amber-400" />
                Espaço de Armazenamento (Toque para retirar)
              </span>
              <span className="text-[10px] text-stone-400">
                {chestSlots.filter(id => id > 0).length} / {STORAGE_SLOT_COUNT}
              </span>
            </div>
            <div className="grid grid-cols-9 gap-1 bg-[#181412] p-2 rounded-lg border border-[#3d3228]">
              {chestSlots.map((blkId, idx) => {
                const def = blkId > 0 ? BLOCK_DEFS[blkId] : undefined;
                return (
                  <button
                    key={`chest-slot-${idx}`}
                    onClick={() => handleChestSlotClick(idx)}
                    className={`w-9 h-9 rounded flex items-center justify-center border transition-all ${
                      blkId > 0
                        ? 'border-amber-700/60 bg-[#2f2620] hover:border-amber-400 hover:scale-105'
                        : 'border-stone-800 bg-stone-900/40 hover:border-stone-700'
                    }`}
                    title={def ? def.name : 'Vazio'}
                  >
                    {blkId > 0 && (
                      <img
                        src={getBlockIconUrl(blkId)}
                        alt={def?.name || ''}
                        className="w-7 h-7 [image-rendering:pixelated] object-contain pointer-events-none"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-center text-amber-400/80 text-[10px] gap-1 font-semibold">
            <ArrowDownUp size={12} />
            <span>Toque nos itens abaixo para guardar no baú / armário</span>
          </div>

          {/* Player Inventory (27 slots) */}
          <div>
            <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider mb-1 block">
              Mochila do Jogador
            </span>
            <div className="grid grid-cols-9 gap-1 bg-[#181412] p-2 rounded-lg border border-[#3d3228]">
              {inventorySlots.map((blkId, idx) => {
                const def = blkId > 0 ? BLOCK_DEFS[blkId] : undefined;
                return (
                  <button
                    key={`inv-slot-${idx}`}
                    onClick={() => handleInventorySlotClick(idx)}
                    className={`w-9 h-9 rounded flex items-center justify-center border transition-all ${
                      blkId > 0
                        ? 'border-stone-700 bg-[#28221c] hover:border-amber-400 hover:scale-105'
                        : 'border-stone-800/80 bg-stone-900/30'
                    }`}
                    title={def ? def.name : 'Vazio'}
                  >
                    {blkId > 0 && (
                      <img
                        src={getBlockIconUrl(blkId)}
                        alt={def?.name || ''}
                        className="w-7 h-7 [image-rendering:pixelated] object-contain pointer-events-none"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Player Hotbar (9 slots) */}
          <div>
            <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider mb-1 block">
              Barra Rápida
            </span>
            <div className="grid grid-cols-9 gap-1 bg-[#181412] p-2 rounded-lg border border-amber-900/50">
              {hotbarSlots.map((blkId, idx) => {
                const def = blkId > 0 ? BLOCK_DEFS[blkId] : undefined;
                return (
                  <button
                    key={`hotbar-slot-${idx}`}
                    onClick={() => handleHotbarSlotClick(idx)}
                    className={`w-9 h-9 rounded flex items-center justify-center border transition-all ${
                      blkId > 0
                        ? 'border-amber-600/60 bg-[#31251c] hover:border-amber-400 hover:scale-105'
                        : 'border-stone-800/80 bg-stone-900/30'
                    }`}
                    title={def ? def.name : 'Vazio'}
                  >
                    {blkId > 0 && (
                      <img
                        src={getBlockIconUrl(blkId)}
                        alt={def?.name || ''}
                        className="w-7 h-7 [image-rendering:pixelated] object-contain pointer-events-none"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
