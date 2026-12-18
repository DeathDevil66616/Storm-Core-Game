import React from 'react';
import { Swords, Sword, Pickaxe, Axe, Shovel, Crosshair, Sparkles, Trash2, Shield, Lock, X } from 'lucide-react';
import { BLOCK_DEFS } from '../../world/BlockRegistry';
import { getBlockIconUrl } from '../../world/TextureAtlas';
import { DedicatedToolSlot, getToolDef, getHolsterDef } from '../../world/ToolRegistry';
import { BOW_BLOCK_DEF, hasQuiverEquipped, isBowItem } from '../../world/ArcheryRegistry';
import { PlayerPaperdoll } from '../PlayerPaperdoll';
import { useInventoryStore } from '../../store/inventoryStore';

export interface EquipmentPanelProps {
  onHolsterSlotTap: (slotType: DedicatedToolSlot) => void;
  onToolSlotTap: (slotType: DedicatedToolSlot) => void;
  onClearAll: () => void;
  onToast: (msg: string) => void;
}

export function EquipmentPanel({
  onHolsterSlotTap,
  onToolSlotTap,
  onClearAll,
  onToast,
}: EquipmentPanelProps) {
  const equippedTools = useInventoryStore((s) => s.equippedTools);
  const equippedHolsters = useInventoryStore((s) => s.equippedHolsters);
  const equippedArmor = useInventoryStore((s) => s.equippedArmor);
  const activeToolSlot = useInventoryStore((s) => s.activeToolSlot);
  const selectedBlock = useInventoryStore((s) => s.selectedBlock);
  const unequipTool = useInventoryStore((s) => s.unequipTool);
  const unequipHolster = useInventoryStore((s) => s.unequipHolster);
  const unequipQuiver = useInventoryStore((s) => s.unequipQuiver);
  const autoEquipBestTools = useInventoryStore((s) => s.autoEquipBestTools);

  const activeToolId = activeToolSlot !== 'hotbar' ? equippedTools[activeToolSlot] || 0 : 0;

  return (
    <div className="flex gap-2 items-stretch bg-[#171413] p-2 rounded-lg border border-stone-800 mb-2 flex-shrink-0">
      <div className="flex-shrink-0 flex items-center">
        <PlayerPaperdoll className="relative w-15 sm:w-18 h-24 sm:h-26 bg-stone-950 rounded-md border border-stone-800 overflow-hidden flex items-center justify-center cursor-grab active:cursor-grabbing select-none" />
      </div>

      <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-1">
            <Swords size={12} className="text-amber-400" />
            <span className="text-[10px] sm:text-[11px] font-bold text-amber-300 uppercase tracking-wider">
              Suportes & Ferramentas
            </span>
          </div>
          <button
            onClick={() => {
              autoEquipBestTools();
              onToast('✓ Suportes e ferramentas do inventário equipados!');
            }}
            className="text-[8px] sm:text-[9px] bg-amber-500/20 hover:bg-amber-500/40 text-amber-300 border border-amber-500/40 px-1.5 py-0.5 rounded flex items-center gap-1 transition-colors font-bold cursor-pointer"
            title="Equipar suportes e melhores ferramentas disponíveis no inventário"
          >
            <Sparkles size={10} />
            <span>Auto-Equipar</span>
          </button>
        </div>

        <div className="grid grid-cols-5 gap-1">
          {(
            [
              {
                type: 'sword' as DedicatedToolSlot,
                label: 'Espada',
                holsterLabel: 'Bainha',
                emptyIcon: <Sword size={14} className="text-stone-600" />,
              },
              {
                type: 'pickaxe' as DedicatedToolSlot,
                label: 'Picareta',
                holsterLabel: 'Sup. Pic.',
                emptyIcon: <Pickaxe size={14} className="text-stone-600" />,
              },
              {
                type: 'axe' as DedicatedToolSlot,
                label: 'Machado',
                holsterLabel: 'Sup. Mac.',
                emptyIcon: <Axe size={14} className="text-stone-600" />,
              },
              {
                type: 'shovel' as DedicatedToolSlot,
                label: 'Pá',
                holsterLabel: 'Sup. Pá',
                emptyIcon: <Shovel size={14} className="text-stone-600" />,
              },
              {
                type: 'bow' as DedicatedToolSlot,
                label: 'Arco',
                holsterLabel: 'Aljava',
                emptyIcon: <Crosshair size={14} className="text-stone-600" />,
              },
            ] as const
          ).map(({ type, label, holsterLabel, emptyIcon }) => {
            const isBowSlot = type === 'bow';
            const holsterId = isBowSlot ? equippedArmor.quiver || 0 : equippedHolsters[type] || 0;
            const holster = !isBowSlot && holsterId > 0 ? getHolsterDef(holsterId) : null;
            const holsterDisplayName = isBowSlot ? 'Aljava de Couro' : holster?.name || holsterLabel;
            const toolId = equippedTools[type] || 0;
            const tool = !isBowSlot && toolId > 0 ? getToolDef(toolId) : null;
            const hasItem = isBowSlot ? isBowItem(toolId) : Boolean(tool);
            const isEmpunhado = activeToolSlot === type;
            const hasHolster = isBowSlot ? hasQuiverEquipped(equippedArmor) : holsterId > 0;

            return (
              <div key={type} className="flex flex-col items-center gap-0.5">
                {/* Individual Support / Holster / Quiver Slot */}
                <div className="relative w-full">
                  <button
                    onClick={() => onHolsterSlotTap(type)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      if (hasHolster) {
                        if (isBowSlot) {
                          unequipQuiver();
                        } else {
                          unequipHolster(type);
                        }
                        onToast(`Suporte removido: ${holsterDisplayName}`);
                      }
                    }}
                    className={`w-full h-6 rounded border flex items-center justify-center gap-1 px-1 transition-all touch-manipulation cursor-pointer ${
                      hasHolster
                        ? 'border-amber-700/80 bg-[#2a2118] hover:border-amber-400'
                        : 'border-dashed border-stone-800 bg-stone-950/70 hover:border-amber-500/50'
                    }`}
                    title={
                      hasHolster
                        ? `${holsterDisplayName} — Clique ou botão direito para remover`
                        : `${holsterLabel} (Vazio) — Adicione o item de suporte correspondente aqui`
                    }
                  >
                    {hasHolster ? (
                      <img
                        src={getBlockIconUrl(holsterId)}
                        alt={holsterDisplayName}
                        className="w-4 h-4 [image-rendering:pixelated] object-contain pointer-events-none"
                      />
                    ) : (
                      <div className="flex items-center gap-0.5 opacity-55">
                        <Shield size={10} className="text-amber-500/70" />
                        <span className="text-[7px] font-semibold text-stone-400 truncate">
                          {holsterLabel}
                        </span>
                      </div>
                    )}
                  </button>
                  {hasHolster && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isBowSlot) {
                          unequipQuiver();
                        } else {
                          unequipHolster(type);
                        }
                        onToast(`Suporte removido: ${holsterDisplayName}`);
                      }}
                      className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-stone-900 border border-stone-600 text-stone-300 hover:bg-red-800 hover:text-white flex items-center justify-center cursor-pointer"
                      title={`Remover ${holsterDisplayName}`}
                    >
                      <X size={8} />
                    </button>
                  )}
                </div>

                {/* Individual Tool Slot (Requires matching Support Holster / Quiver above) */}
                <div className="relative w-full">
                  <button
                    disabled={!hasHolster}
                    onClick={() => {
                      if (!hasHolster) return;
                      onToolSlotTap(type);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      if (toolId > 0) {
                        unequipTool(type);
                        onToast(`Desequipado: ${isBowSlot ? BOW_BLOCK_DEF.name : tool?.name || label}`);
                      }
                    }}
                    className={`group relative w-full h-9 sm:h-10 rounded-md border flex flex-col items-center justify-center p-0.5 transition-all touch-manipulation ${
                      !hasHolster
                        ? 'border-dashed border-stone-800/80 bg-stone-950/40 opacity-45 cursor-not-allowed'
                        : isEmpunhado
                        ? 'border-amber-400 bg-amber-950/70 ring-1 ring-amber-400 shadow-sm cursor-pointer'
                        : hasItem
                        ? 'border-stone-700 bg-stone-900/90 hover:border-amber-400 hover:bg-stone-800 cursor-pointer'
                        : 'border-dashed border-amber-700/50 bg-stone-950/70 hover:border-amber-400 cursor-pointer'
                    }`}
                    title={
                      !hasHolster
                        ? `Indisponível: equipe ${holsterLabel} acima primeiro`
                        : hasItem
                        ? isBowSlot
                          ? `${BOW_BLOCK_DEF.name}\nPendurado na aljava · (Toque para empunhar / X ou botão direito para remover)`
                          : `${tool!.name}\nVelocidade: ${tool!.miningSpeed}x | Dano: +${tool!.attackDamageBonus} | Durabilidade: ${tool!.durability}\n(Toque para empunhar / X ou botão direito para remover)`
                        : `Slot de ${label} (Vazio) — Selecione ${label} para equipar`
                    }
                  >
                    {hasItem ? (
                      <>
                        <img
                          src={getBlockIconUrl(toolId)}
                          alt={isBowSlot ? BOW_BLOCK_DEF.name : tool?.name || label}
                          className="w-5 h-5 sm:w-5.5 sm:h-5.5 [image-rendering:pixelated] object-contain pointer-events-none"
                        />
                        {!isBowSlot && tool && (
                          <span className="absolute bottom-0 inset-x-0 text-[7px] font-mono text-center leading-none text-stone-300 font-bold bg-black/60 rounded-b truncate px-0.5">
                            {tool.tierLabel.slice(0, 3).toUpperCase()}
                          </span>
                        )}
                      </>
                    ) : !hasHolster ? (
                      <div className="flex flex-col items-center opacity-50">
                        <Lock size={11} className="text-stone-500" />
                      </div>
                    ) : (
                      <div className="opacity-45">{emptyIcon}</div>
                    )}
                  </button>
                  {toolId > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        unequipTool(type);
                        onToast(`Removido: ${isBowSlot ? BOW_BLOCK_DEF.name : tool?.name || label}`);
                      }}
                      className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-stone-900 border border-stone-600 text-stone-300 hover:bg-red-800 hover:text-white flex items-center justify-center cursor-pointer"
                      title={`Remover ${isBowSlot ? BOW_BLOCK_DEF.name : tool?.name || label}`}
                    >
                      <X size={8} />
                    </button>
                  )}
                </div>

                <span className="text-[8px] text-stone-400 font-medium leading-none">
                  {label}
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-1 pt-1 border-t border-stone-800/80 flex items-center justify-between text-[9px]">
          <div className="flex items-center gap-1 truncate text-stone-300">
            <span className="text-stone-500 font-semibold">Empunhando:</span>
            <span className="font-bold text-amber-300 truncate max-w-[95px] sm:max-w-[125px]">
              {activeToolSlot === 'bow' && activeToolId > 0
                ? BOW_BLOCK_DEF.name
                : activeToolSlot !== 'hotbar' && activeToolId > 0
                ? getToolDef(activeToolId)?.name || activeToolSlot
                : selectedBlock > 0 && BLOCK_DEFS[selectedBlock]
                ? BLOCK_DEFS[selectedBlock].name
                : 'Barra Rápida'}
            </span>
          </div>

          <button
            id="btn-clear-all-slots"
            onClick={onClearAll}
            className="bg-red-950/30 hover:bg-red-900/50 text-red-300 px-1.5 py-0.5 rounded border border-red-800/40 text-[9px] flex items-center gap-0.5 transition-colors cursor-pointer"
            title="Limpar todos os suportes, ferramentas, barra e inventário"
          >
            <Trash2 size={9} />
            <span>Limpar</span>
          </button>
        </div>
      </div>
    </div>
  );
}
