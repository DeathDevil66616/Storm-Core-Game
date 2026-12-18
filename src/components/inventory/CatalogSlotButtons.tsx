import React from 'react';
import { BLOCK_DEFS, BlockType } from '../../world/BlockRegistry';
import { getBlockIconUrl } from '../../world/TextureAtlas';
import type { IndexedCatalogBlock } from '../../inventory/CatalogIndex';

export interface CatalogItemProps {
  item: IndexedCatalogBlock;
  isInHotbar: boolean;
  isEquipped: boolean;
  isHolding: boolean;
  onSelect: (blockId: number) => void;
}

export const CatalogItemButton = React.memo(function CatalogItemButton({
  item,
  isInHotbar,
  isEquipped,
  isHolding,
  onSelect,
}: CatalogItemProps) {
  const { def, domId } = item;
  return (
    <button
      id={domId}
      onPointerDown={(e) => {
        e.stopPropagation();
        onSelect(def.id);
      }}
      className={`group relative h-[44px] rounded-lg border flex flex-col items-center justify-between p-1 touch-manipulation ${
        isHolding || isEquipped
          ? 'border-amber-400 bg-amber-950/50 ring-1 ring-amber-400'
          : 'border-[#38322e] bg-[#221e1b] hover:border-amber-400/70 hover:bg-stone-800'
      }`}
      title={`Toque para pegar: ${def.name}`}
    >
      {isInHotbar && (
        <span
          className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-amber-400"
          title="Na barra"
        />
      )}

      <div className="my-auto flex items-center justify-center">
        <img
          src={getBlockIconUrl(def.id)}
          alt={def.name}
          decoding="async"
          className="w-6 h-6 sm:w-6.5 sm:h-6.5 [image-rendering:pixelated] object-contain pointer-events-none"
        />
      </div>

      <span className="text-[8px] sm:text-[9px] text-stone-300 truncate w-full text-center font-medium leading-none pointer-events-none">
        {def.id === BlockType.SPAWN_NPC
          ? 'Invocar NPC'
          : def.id === BlockType.IRON_ORE
          ? 'Minério de Ferro'
          : def.id === BlockType.SILVER_ORE
            ? 'Minério de Prata'
            : def.id === BlockType.GOLD_ORE
              ? 'Minério de Ouro'
              : def.id === BlockType.DIAMOND_ORE
                ? 'Minério de Diamante'
                : def.name}
      </span>
    </button>
  );
});

export interface InventorySlotProps {
  slotIdx: number;
  blockId: number;
  count: number;
  isHoldingThis: boolean;
  onTap: (slotIdx: number) => void;
}

export const InventorySlotButton = React.memo(function InventorySlotButton({
  slotIdx,
  blockId,
  count,
  isHoldingThis,
  onTap,
}: InventorySlotProps) {
  const def = blockId > 0 ? BLOCK_DEFS[blockId] : null;
  return (
    <button
      id={`inventory-slot-${slotIdx}`}
      onPointerDown={(e) => {
        e.stopPropagation();
        onTap(slotIdx);
      }}
      className={`aspect-square min-h-[26px] sm:min-h-[30px] rounded border relative flex items-center justify-center touch-manipulation ${
        isHoldingThis
          ? 'border-amber-400 bg-amber-950/60 ring-1 ring-amber-400'
          : blockId > 0
          ? 'border-[#3f3833] bg-[#221e1b] hover:border-amber-400'
          : 'border-stone-800/80 bg-stone-900/40 hover:border-stone-700'
      }`}
      title={def ? `${def.name} (x${count})` : `Slot #${slotIdx + 1}`}
    >
      {blockId > 0 && (
        <img
          src={getBlockIconUrl(blockId)}
          alt={def?.name || ''}
          decoding="async"
          className="w-5 h-5 sm:w-5.5 sm:h-5.5 [image-rendering:pixelated] object-contain pointer-events-none"
        />
      )}
      {blockId > 0 && count > 1 && (
        <span className="absolute bottom-0.5 right-0.5 text-[8px] font-mono text-amber-200 font-bold bg-black/75 px-0.5 rounded leading-none pointer-events-none">
          {count}
        </span>
      )}
    </button>
  );
});

export interface HotbarSlotProps {
  slotIdx: number;
  blockId: number;
  count: number;
  isActive: boolean;
  isHoldingThis: boolean;
  onTap: (slotIdx: number) => void;
}

export const HotbarSlotButton = React.memo(function HotbarSlotButton({
  slotIdx,
  blockId,
  count,
  isActive,
  isHoldingThis,
  onTap,
}: HotbarSlotProps) {
  const def = blockId > 0 ? BLOCK_DEFS[blockId] : null;
  return (
    <button
      id={`hud-hotbar-slot-${slotIdx}`}
      onPointerDown={(e) => {
        e.stopPropagation();
        onTap(slotIdx);
      }}
      className={`aspect-square min-h-[28px] sm:min-h-[34px] rounded border relative flex items-center justify-center touch-manipulation ${
        isHoldingThis
          ? 'border-cyan-400 bg-cyan-950/60 ring-1 ring-cyan-400 z-10'
          : isActive
          ? 'border-amber-400 bg-amber-950/50 ring-1 ring-amber-400 z-10'
          : blockId > 0
          ? 'border-[#3f3833] bg-[#221e1b] hover:border-amber-400'
          : 'border-stone-800/80 bg-stone-900/40 hover:border-stone-700'
      }`}
      title={`${slotIdx + 1}: ${def ? `${def.name} (x${count})` : 'Vazio'}`}
    >
      {blockId > 0 && (
        <img
          src={getBlockIconUrl(blockId)}
          alt={def?.name || ''}
          decoding="async"
          className="w-5.5 h-5.5 sm:w-6.5 sm:h-6.5 [image-rendering:pixelated] object-contain pointer-events-none"
        />
      )}
      {blockId > 0 && count > 1 && (
        <span className="absolute top-0.5 left-0.5 text-[8px] font-mono text-amber-200 font-bold bg-black/75 px-0.5 rounded leading-none pointer-events-none">
          {count}
        </span>
      )}
      <span className="absolute bottom-0.5 right-0.5 text-[7px] font-mono text-stone-400 font-bold pointer-events-none leading-none">
        {slotIdx + 1}
      </span>
    </button>
  );
});
