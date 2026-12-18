import { create } from 'zustand';
import { getBlock, getBlockId } from '../world/BlockRegistry';
import { SoundEngine } from '../audio/SoundEngine';
import { isToolItem, getToolDef, isHolsterItem, getHolsterDef, ToolType } from '../world/ToolRegistry';
import {
  isArmorItem,
  getArmorDef,
  getArmorTierRank,
  isShieldItem,
  SHIELD_ITEM_ID,
  ArmorSlot,
} from '../world/ArmorRegistry';
import {
  BOW_ITEM_ID,
  ARROW_ITEM_ID,
  QUIVER_ITEM_ID,
  QUIVER_MAX_ARROWS,
  isBowItem,
  isQuiverItem,
  hasQuiverEquipped,
  getQuiverArrowCount,
} from '../world/ArcheryRegistry';
import { useSettingsStore } from './settingsStore';
import type { DroppedItemEntity, InventoryState } from './types';

let playerThrowOriginProvider: () => { x: number; y: number; z: number; yaw: number } = () => ({
  x: 0,
  y: 72,
  z: 0,
  yaw: Math.PI,
});

export function registerInventoryCrossDomainHooks(hooks: {
  getPlayerThrowOrigin?: () => { x: number; y: number; z: number; yaw: number };
}): void {
  if (hooks.getPlayerThrowOrigin) {
    playerThrowOriginProvider = hooks.getPlayerThrowOrigin;
  }
}

export const useInventoryStore = create<InventoryState>((set, get) => ({
  selectedBlock: 0,
  hotbarSlots: new Array(9).fill(0),
  hotbarCounts: new Array(9).fill(0),
  inventorySlots: new Array(27).fill(0),
  inventoryCounts: new Array(27).fill(0),
  selectedSlotIndex: 0,

  equippedTools: {
    sword: 0,
    pickaxe: 0,
    shovel: 0,
    axe: 0,
    bow: 0,
  },
  equippedHolsters: {
    sword: 0,
    pickaxe: 0,
    shovel: 0,
    axe: 0,
  },
  equippedArmor: {
    helmet: 0,
    chestplate: 0,
    leggings: 0,
    boots: 0,
    shield: 0,
    quiver: 0,
    quiverArrows: 0,
  },
  activeToolSlot: 'hotbar',
  swordUnsheatheTrigger: 0,
  triggerSwordUnsheathe: () => set((state) => ({ swordUnsheatheTrigger: state.swordUnsheatheTrigger + 1 })),

  setSelectedBlock: (block) =>
    set((state) => {
      const blockId = typeof block === 'number' ? block : getBlockId(block);
      if (blockId <= 0) {
        return { selectedBlock: 0 };
      }
      const slotIdx = state.hotbarSlots.indexOf(blockId);
      if (slotIdx !== -1) {
        return { selectedBlock: blockId, selectedSlotIndex: slotIdx };
      }
      const gameMode = useSettingsStore.getState().gameMode;
      const newSlots = [...state.hotbarSlots];
      const newCounts = [...state.hotbarCounts];
      newSlots[state.selectedSlotIndex] = blockId;
      newCounts[state.selectedSlotIndex] =
        gameMode === 'creative' ? 64 : Math.max(1, newCounts[state.selectedSlotIndex] || 1);
      return { selectedBlock: blockId, hotbarSlots: newSlots, hotbarCounts: newCounts };
    }),

  setEquippedTool: (slot, blockId) =>
    set((state) => {
      if (slot === 'bow') {
        if (blockId > 0 && (!hasQuiverEquipped(state.equippedArmor) || !isBowItem(blockId))) {
          return {};
        }
      } else if (blockId > 0 && state.equippedHolsters[slot] <= 0) {
        return {};
      }
      const updated = { ...state.equippedTools, [slot]: blockId };
      const updates: Partial<InventoryState> = { equippedTools: updated };
      if (state.activeToolSlot === slot) {
        updates.selectedBlock = blockId > 0 ? blockId : state.hotbarSlots[state.selectedSlotIndex] || 0;
        if (blockId <= 0) {
          updates.activeToolSlot = 'hotbar';
        } else if (slot === 'sword') {
          updates.swordUnsheatheTrigger = state.swordUnsheatheTrigger + 1;
        }
      }
      return updates;
    }),

  unequipTool: (slot) =>
    set((state) => {
      const currentId = state.equippedTools[slot] || 0;
      if (currentId <= 0) return {};
      get().addItemStackToInventory(currentId, 1);
      const updated = { ...state.equippedTools, [slot]: 0 };
      const updates: Partial<InventoryState> = { equippedTools: updated };
      if (state.activeToolSlot === slot) {
        updates.activeToolSlot = 'hotbar';
        updates.selectedBlock = get().hotbarSlots[get().selectedSlotIndex] || 0;
      }
      return updates;
    }),

  setEquippedHolster: (slot, blockId) =>
    set((state) => {
      if (blockId > 0) {
        const hDef = getHolsterDef(blockId);
        if (!isHolsterItem(blockId) || !hDef || hDef.slot !== slot) return {};
      }
      const updatedHolsters = { ...state.equippedHolsters, [slot]: blockId };
      const updates: Partial<InventoryState> = { equippedHolsters: updatedHolsters };
      if (blockId <= 0 && state.equippedTools[slot] > 0) {
        const prevTool = state.equippedTools[slot];
        get().addItemStackToInventory(prevTool, 1);
        updates.equippedTools = { ...state.equippedTools, [slot]: 0 };
        if (state.activeToolSlot === slot) {
          updates.activeToolSlot = 'hotbar';
          updates.selectedBlock = get().hotbarSlots[get().selectedSlotIndex] || 0;
        }
      }
      return updates;
    }),

  unequipHolster: (slot) =>
    set((state) => {
      const currentHolsterId = state.equippedHolsters[slot];
      if (currentHolsterId <= 0) return {};
      const currentToolId = state.equippedTools[slot];
      if (currentToolId > 0) {
        get().addItemStackToInventory(currentToolId, 1);
      }
      get().addItemStackToInventory(currentHolsterId, 1);
      const updatedHolsters = { ...state.equippedHolsters, [slot]: 0 };
      const updatedTools =
        currentToolId > 0 ? { ...state.equippedTools, [slot]: 0 } : state.equippedTools;
      const updates: Partial<InventoryState> = {
        equippedHolsters: updatedHolsters,
        ...(currentToolId > 0 ? { equippedTools: updatedTools } : {}),
      };
      if (state.activeToolSlot === slot) {
        updates.activeToolSlot = 'hotbar';
        updates.selectedBlock = get().hotbarSlots[get().selectedSlotIndex] || 0;
      }
      return updates;
    }),

  setEquippedArmor: (slot, blockId) =>
    set((state) => {
      if (blockId > 0) {
        const aDef = getArmorDef(blockId);
        if (!isArmorItem(blockId) || !aDef || aDef.slot !== slot) return {};
      }
      return {
        equippedArmor: {
          ...state.equippedArmor,
          [slot]: blockId,
        },
      };
    }),

  unequipArmor: (slot) =>
    set((state) => {
      const currentArmorId = state.equippedArmor[slot] || 0;
      if (currentArmorId <= 0) return {};
      get().addItemStackToInventory(currentArmorId, 1);
      return {
        equippedArmor: {
          ...state.equippedArmor,
          [slot]: 0,
        },
      };
    }),

  setEquippedShield: (blockId) =>
    set((state) => {
      if (blockId > 0 && !isShieldItem(blockId)) return {};
      return {
        equippedArmor: {
          ...state.equippedArmor,
          shield: blockId > 0 ? SHIELD_ITEM_ID : 0,
        },
      };
    }),

  unequipShield: () =>
    set((state) => {
      const currentShieldId = state.equippedArmor.shield || 0;
      if (currentShieldId <= 0) return {};
      get().addItemStackToInventory(currentShieldId, 1);
      return {
        equippedArmor: {
          ...state.equippedArmor,
          shield: 0,
        },
      };
    }),

  setEquippedQuiver: (blockId) =>
    set((state) => {
      if (blockId > 0 && !isQuiverItem(blockId)) return {};
      const nextHasQuiver = blockId > 0;
      const currentBowId = state.equippedTools.bow || 0;
      if (!nextHasQuiver && currentBowId > 0) {
        get().addItemStackToInventory(currentBowId, 1);
      }
      const latest = get();
      const updates: Partial<InventoryState> = {
        equippedArmor: {
          ...latest.equippedArmor,
          quiver: nextHasQuiver ? QUIVER_ITEM_ID : 0,
          quiverArrows: nextHasQuiver ? (latest.equippedArmor.quiverArrows || 0) : 0,
        },
      };
      if (!nextHasQuiver && currentBowId > 0) {
        updates.equippedTools = { ...latest.equippedTools, bow: 0 };
        if (latest.activeToolSlot === 'bow') {
          updates.activeToolSlot = 'hotbar';
          updates.selectedBlock = latest.hotbarSlots[latest.selectedSlotIndex] || 0;
        }
      }
      return updates;
    }),

  unequipQuiver: () =>
    set((state) => {
      const currentQuiverId = state.equippedArmor.quiver || 0;
      if (currentQuiverId <= 0) return {};
      const storedArrows = getQuiverArrowCount(state.equippedArmor);
      const currentBowId = state.equippedTools.bow || 0;
      if (currentBowId > 0) {
        get().addItemStackToInventory(currentBowId, 1);
      }
      get().addItemStackToInventory(currentQuiverId, 1);
      if (storedArrows > 0 && useSettingsStore.getState().gameMode === 'survival') {
        get().addItemStackToInventory(ARROW_ITEM_ID, storedArrows);
      }
      const latest = get();
      const updates: Partial<InventoryState> = {
        equippedArmor: {
          ...latest.equippedArmor,
          quiver: 0,
          quiverArrows: 0,
        },
      };
      if (currentBowId > 0) {
        updates.equippedTools = { ...latest.equippedTools, bow: 0 };
        if (latest.activeToolSlot === 'bow') {
          updates.activeToolSlot = 'hotbar';
          updates.selectedBlock = latest.hotbarSlots[latest.selectedSlotIndex] || 0;
        }
      }
      return updates;
    }),

  depositArrowsToQuiver: (amount = QUIVER_MAX_ARROWS) => {
    const state = get();
    if (!hasQuiverEquipped(state.equippedArmor) || amount <= 0) return 0;
    const currentInQuiver = getQuiverArrowCount(state.equippedArmor);
    const space = QUIVER_MAX_ARROWS - currentInQuiver;
    if (space <= 0) return 0;

    const targetAdd = Math.min(space, Math.max(1, Math.floor(amount)));
    const gameMode = useSettingsStore.getState().gameMode;
    if (gameMode === 'creative') {
      // If creative player has arrows in slots, still pull or top-up cleanly up to targetAdd
      let moved = 0;
      const newHotbar = [...state.hotbarSlots];
      const newHotbarCounts = [...state.hotbarCounts];
      const newInv = [...state.inventorySlots];
      const newInvCounts = [...state.inventoryCounts];
      const selIdx = state.selectedSlotIndex;
      if (newHotbar[selIdx] === ARROW_ITEM_ID && newHotbarCounts[selIdx] > 0) {
        const take = Math.min(targetAdd - moved, newHotbarCounts[selIdx]);
        newHotbarCounts[selIdx] -= take;
        moved += take;
        if (newHotbarCounts[selIdx] <= 0) {
          newHotbar[selIdx] = 0;
          newHotbarCounts[selIdx] = 0;
        }
      }
      const addCount = moved > 0 ? moved : targetAdd;
      set({
        hotbarSlots: newHotbar,
        hotbarCounts: newHotbarCounts,
        inventorySlots: newInv,
        inventoryCounts: newInvCounts,
        selectedBlock:
          state.activeToolSlot === 'hotbar' ? newHotbar[selIdx] || 0 : state.selectedBlock,
        equippedArmor: {
          ...state.equippedArmor,
          quiverArrows: Math.min(QUIVER_MAX_ARROWS, currentInQuiver + addCount),
        },
      });
      return addCount;
    }

    let remaining = targetAdd;
    const newHotbar = [...state.hotbarSlots];
    const newHotbarCounts = [...state.hotbarCounts];
    const newInv = [...state.inventorySlots];
    const newInvCounts = [...state.inventoryCounts];

    // Prefer taking from currently selected hotbar slot first, then inventory, then other hotbar slots
    const selIdx = state.selectedSlotIndex;
    if (newHotbar[selIdx] === ARROW_ITEM_ID && newHotbarCounts[selIdx] > 0) {
      const take = Math.min(remaining, newHotbarCounts[selIdx]);
      newHotbarCounts[selIdx] -= take;
      remaining -= take;
      if (newHotbarCounts[selIdx] <= 0) {
        newHotbar[selIdx] = 0;
        newHotbarCounts[selIdx] = 0;
      }
    }
    for (let i = 0; i < newInv.length && remaining > 0; i++) {
      if (newInv[i] === ARROW_ITEM_ID && newInvCounts[i] > 0) {
        const take = Math.min(remaining, newInvCounts[i]);
        newInvCounts[i] -= take;
        remaining -= take;
        if (newInvCounts[i] <= 0) {
          newInv[i] = 0;
          newInvCounts[i] = 0;
        }
      }
    }
    for (let i = 0; i < newHotbar.length && remaining > 0; i++) {
      if (newHotbar[i] === ARROW_ITEM_ID && newHotbarCounts[i] > 0) {
        const take = Math.min(remaining, newHotbarCounts[i]);
        newHotbarCounts[i] -= take;
        remaining -= take;
        if (newHotbarCounts[i] <= 0) {
          newHotbar[i] = 0;
          newHotbarCounts[i] = 0;
        }
      }
    }

    const moved = targetAdd - remaining;
    if (moved <= 0) return 0;

    set({
      hotbarSlots: newHotbar,
      hotbarCounts: newHotbarCounts,
      inventorySlots: newInv,
      inventoryCounts: newInvCounts,
      selectedBlock:
        state.activeToolSlot === 'hotbar' ? newHotbar[selIdx] || 0 : state.selectedBlock,
      equippedArmor: {
        ...state.equippedArmor,
        quiverArrows: currentInQuiver + moved,
      },
    });
    return moved;
  },

  withdrawArrowsFromQuiver: (amount = QUIVER_MAX_ARROWS) => {
    const state = get();
    const currentInQuiver = getQuiverArrowCount(state.equippedArmor);
    if (currentInQuiver <= 0 || amount <= 0) return 0;
    const toTake = Math.min(currentInQuiver, Math.max(1, Math.floor(amount)));
    const gameMode = useSettingsStore.getState().gameMode;
    if (gameMode === 'survival') {
      const added = state.addItemStackToInventory(ARROW_ITEM_ID, toTake);
      if (!added) return 0;
    }
    set((s) => ({
      equippedArmor: {
        ...s.equippedArmor,
        quiverArrows: Math.max(0, getQuiverArrowCount(s.equippedArmor) - toTake),
      },
    }));
    return toTake;
  },

  setQuiverArrows: (count) =>
    set((state) => ({
      equippedArmor: {
        ...state.equippedArmor,
        quiverArrows: hasQuiverEquipped(state.equippedArmor)
          ? Math.max(0, Math.min(QUIVER_MAX_ARROWS, Math.floor(count)))
          : 0,
      },
    })),

  getArrowAmmoCount: () => {
    return getQuiverArrowCount(get().equippedArmor);
  },

  consumeArrowAmmo: (amount = 1) => {
    if (amount <= 0) return true;
    const state = get();
    if (!hasQuiverEquipped(state.equippedArmor)) return false;
    const currentInQuiver = getQuiverArrowCount(state.equippedArmor);
    if (currentInQuiver < amount) return false;
    const gameMode = useSettingsStore.getState().gameMode;
    if (gameMode === 'creative') {
      return true;
    }
    set({
      equippedArmor: {
        ...state.equippedArmor,
        quiverArrows: currentInQuiver - amount,
      },
    });
    return true;
  },

  setActiveToolSlot: (slot) =>
    set((state) => {
      if (slot === 'hotbar') {
        return {
          activeToolSlot: 'hotbar',
          selectedBlock: state.hotbarSlots[state.selectedSlotIndex] || 0,
        };
      }
      if (slot === 'bow') {
        const bowId = state.equippedTools.bow || 0;
        if (!hasQuiverEquipped(state.equippedArmor) || bowId <= 0) {
          return {};
        }
        return {
          activeToolSlot: 'bow',
          selectedBlock: bowId,
        };
      }
      const holsterId = state.equippedHolsters[slot] || 0;
      const toolId = state.equippedTools[slot] || 0;
      if (holsterId <= 0 || toolId <= 0) {
        return {};
      }
      return {
        activeToolSlot: slot,
        selectedBlock: toolId,
        ...(slot === 'sword' ? { swordUnsheatheTrigger: state.swordUnsheatheTrigger + 1 } : {}),
      };
    }),

  autoEquipBestTools: () =>
    set((state) => {
      const newHolsters = { ...state.equippedHolsters };
      const newEquipped = { ...state.equippedTools };
      const allSlots = [...state.inventorySlots, ...state.hotbarSlots];

      // 1. Equip missing holsters found in inventory/hotbar first
      for (const id of allSlots) {
        if (id > 0 && isHolsterItem(id)) {
          const hd = getHolsterDef(id);
          if (hd && newHolsters[hd.slot] <= 0) {
            newHolsters[hd.slot] = id;
          }
        }
      }

      // 2. Equip best matching tools ONLY for slots that have a support holster equipped
      const tierRanks: Record<string, number> = {
        wood: 1,
        stone: 2,
        iron: 3,
        gold: 4,
        diamond: 5,
        storm: 6,
      };
      const findBest = (type: ToolType) => {
        if (newHolsters[type] <= 0) return 0;
        let bestId = newEquipped[type] || 0;
        let bestRank = 0;
        if (bestId > 0 && isToolItem(bestId)) {
          const d = getToolDef(bestId);
          if (d) bestRank = tierRanks[d.tier] || 0;
        }
        for (const id of allSlots) {
          if (id > 0 && isToolItem(id)) {
            const d = getToolDef(id);
            if (d && d.type === type) {
              const rank = tierRanks[d.tier] || 0;
              if (rank > bestRank) {
                bestRank = rank;
                bestId = id;
              }
            }
          }
        }
        return bestId;
      };
      newEquipped.sword = findBest('sword');
      newEquipped.pickaxe = findBest('pickaxe');
      newEquipped.shovel = findBest('shovel');
      newEquipped.axe = findBest('axe');
      if (hasQuiverEquipped(state.equippedArmor) && !(newEquipped.bow && newEquipped.bow > 0)) {
        if (allSlots.some((id) => isBowItem(id))) {
          newEquipped.bow = BOW_ITEM_ID;
        }
      }
      return { equippedHolsters: newHolsters, equippedTools: newEquipped };
    }),

  autoEquipBestGear: () =>
    set((state) => {
      const newHolsters = { ...state.equippedHolsters };
      const newEquipped = { ...state.equippedTools };
      const newArmor = { ...state.equippedArmor };
      const allSlots = [...state.inventorySlots, ...state.hotbarSlots];

      for (const id of allSlots) {
        if (id > 0 && isHolsterItem(id)) {
          const hd = getHolsterDef(id);
          if (hd && newHolsters[hd.slot] <= 0) {
            newHolsters[hd.slot] = id;
          }
        }
      }

      const tierRanks: Record<string, number> = {
        wood: 1,
        stone: 2,
        iron: 3,
        gold: 4,
        diamond: 5,
        storm: 6,
      };
      const findBestTool = (type: ToolType) => {
        if (newHolsters[type] <= 0) return 0;
        let bestId = newEquipped[type] || 0;
        let bestRank = 0;
        if (bestId > 0 && isToolItem(bestId)) {
          const d = getToolDef(bestId);
          if (d) bestRank = tierRanks[d.tier] || 0;
        }
        for (const id of allSlots) {
          if (id > 0 && isToolItem(id)) {
            const d = getToolDef(id);
            if (d && d.type === type) {
              const rank = tierRanks[d.tier] || 0;
              if (rank > bestRank) {
                bestRank = rank;
                bestId = id;
              }
            }
          }
        }
        return bestId;
      };

      const findBestArmor = (slot: ArmorSlot) => {
        let bestId = newArmor[slot] || 0;
        let bestRank = 0;
        if (bestId > 0 && isArmorItem(bestId)) {
          const d = getArmorDef(bestId);
          if (d) bestRank = getArmorTierRank(d.tier);
        }
        for (const id of allSlots) {
          if (id > 0 && isArmorItem(id)) {
            const d = getArmorDef(id);
            if (d && d.slot === slot) {
              const rank = getArmorTierRank(d.tier);
              if (rank > bestRank) {
                bestRank = rank;
                bestId = id;
              }
            }
          }
        }
        return bestId;
      };

      newEquipped.sword = findBestTool('sword');
      newEquipped.pickaxe = findBestTool('pickaxe');
      newEquipped.shovel = findBestTool('shovel');
      newEquipped.axe = findBestTool('axe');
      newArmor.helmet = findBestArmor('helmet');
      newArmor.chestplate = findBestArmor('chestplate');
      newArmor.leggings = findBestArmor('leggings');
      newArmor.boots = findBestArmor('boots');
      if (!newArmor.shield || newArmor.shield <= 0) {
        if (allSlots.some((id) => isShieldItem(id))) {
          newArmor.shield = SHIELD_ITEM_ID;
        }
      }
      if (!newArmor.quiver || newArmor.quiver <= 0) {
        if (allSlots.some((id) => isQuiverItem(id))) {
          newArmor.quiver = QUIVER_ITEM_ID;
        }
      }
      if (hasQuiverEquipped(newArmor) && !(newEquipped.bow && newEquipped.bow > 0)) {
        if (allSlots.some((id) => isBowItem(id))) {
          newEquipped.bow = BOW_ITEM_ID;
        }
      }

      return {
        equippedHolsters: newHolsters,
        equippedTools: newEquipped,
        equippedArmor: newArmor,
      };
    }),

  setSelectedSlotIndex: (index) =>
    set((state) => {
      const idx = Math.max(0, Math.min(state.hotbarSlots.length - 1, index));
      if (idx !== state.selectedSlotIndex) {
        SoundEngine.playUiClickSound(0.92 + idx * 0.025);
      }
      const targetBlock = state.hotbarSlots[idx] !== undefined ? state.hotbarSlots[idx] : 0;
      const isTargetSword =
        targetBlock > 0 && isToolItem(targetBlock) && getToolDef(targetBlock)?.type === 'sword';
      return {
        selectedSlotIndex: idx,
        activeToolSlot: 'hotbar',
        selectedBlock: targetBlock,
        ...(isTargetSword ? { swordUnsheatheTrigger: state.swordUnsheatheTrigger + 1 } : {}),
      };
    }),

  assignBlockToActiveSlot: (block) =>
    set((state) => {
      const blockId = typeof block === 'number' ? block : getBlockId(block);
      const gameMode = useSettingsStore.getState().gameMode;
      const newSlots = [...state.hotbarSlots];
      const newCounts = [...state.hotbarCounts];
      newSlots[state.selectedSlotIndex] = blockId;
      newCounts[state.selectedSlotIndex] = blockId > 0 ? (gameMode === 'creative' ? 64 : 1) : 0;
      const isSword = blockId > 0 && isToolItem(blockId) && getToolDef(blockId)?.type === 'sword';
      return {
        hotbarSlots: newSlots,
        hotbarCounts: newCounts,
        selectedBlock: blockId,
        ...(isSword ? { swordUnsheatheTrigger: state.swordUnsheatheTrigger + 1 } : {}),
      };
    }),

  setInventorySlot: (index, blockId, count = 1) =>
    set((state) => {
      if (index < 0 || index >= 27) return {};
      const newInv = [...state.inventorySlots];
      const newCounts = [...state.inventoryCounts];
      newInv[index] = blockId;
      newCounts[index] = blockId > 0 ? Math.max(1, count) : 0;
      return { inventorySlots: newInv, inventoryCounts: newCounts };
    }),

  setHotbarSlot: (index, blockId, count = 1) =>
    set((state) => {
      if (index < 0 || index >= 9) return {};
      const newHotbar = [...state.hotbarSlots];
      const newCounts = [...state.hotbarCounts];
      newHotbar[index] = blockId;
      newCounts[index] = blockId > 0 ? Math.max(1, count) : 0;
      const updates: Partial<InventoryState> = { hotbarSlots: newHotbar, hotbarCounts: newCounts };
      if (index === state.selectedSlotIndex) {
        updates.selectedBlock = blockId;
        if (blockId > 0 && isToolItem(blockId) && getToolDef(blockId)?.type === 'sword') {
          updates.swordUnsheatheTrigger = state.swordUnsheatheTrigger + 1;
        }
      }
      return updates;
    }),

  addItemStackToInventory: (blockId, count = 1) => {
    if (blockId <= 0 || count <= 0) return false;
    let remaining = count;
    const state = get();
    const newHotbar = [...state.hotbarSlots];
    const newHotbarCounts = [...state.hotbarCounts];
    const newInv = [...state.inventorySlots];
    const newInvCounts = [...state.inventoryCounts];

    for (let i = 0; i < 9 && remaining > 0; i++) {
      if (newHotbar[i] === blockId && newHotbarCounts[i] < 64) {
        const canAdd = Math.min(remaining, 64 - newHotbarCounts[i]);
        newHotbarCounts[i] += canAdd;
        remaining -= canAdd;
      }
    }
    for (let i = 0; i < 27 && remaining > 0; i++) {
      if (newInv[i] === blockId && newInvCounts[i] < 64) {
        const canAdd = Math.min(remaining, 64 - newInvCounts[i]);
        newInvCounts[i] += canAdd;
        remaining -= canAdd;
      }
    }
    for (let i = 0; i < 9 && remaining > 0; i++) {
      if (newHotbar[i] === 0) {
        const toAdd = Math.min(remaining, 64);
        newHotbar[i] = blockId;
        newHotbarCounts[i] = toAdd;
        remaining -= toAdd;
      }
    }
    for (let i = 0; i < 27 && remaining > 0; i++) {
      if (newInv[i] === 0) {
        const toAdd = Math.min(remaining, 64);
        newInv[i] = blockId;
        newInvCounts[i] = toAdd;
        remaining -= toAdd;
      }
    }

    if (remaining === count) {
      return false;
    }

    set({
      hotbarSlots: newHotbar,
      hotbarCounts: newHotbarCounts,
      inventorySlots: newInv,
      inventoryCounts: newInvCounts,
      selectedBlock: newHotbar[state.selectedSlotIndex] || 0,
    });
    return true;
  },

  consumeActiveHotbarItem: (amount = 1) => {
    const state = get();
    const gameMode = useSettingsStore.getState().gameMode;
    const idx = state.selectedSlotIndex;
    const currentId = state.hotbarSlots[idx] || 0;
    if (currentId <= 0) return false;
    if (gameMode === 'creative') return true;

    const currentCount = state.hotbarCounts[idx] || 1;
    if (currentCount < amount) return false;

    const nextCount = currentCount - amount;
    const newHotbar = [...state.hotbarSlots];
    const newCounts = [...state.hotbarCounts];

    if (nextCount <= 0) {
      newHotbar[idx] = 0;
      newCounts[idx] = 0;
    } else {
      newCounts[idx] = nextCount;
    }

    set({
      hotbarSlots: newHotbar,
      hotbarCounts: newCounts,
      selectedBlock: newHotbar[idx] || 0,
    });
    return true;
  },

  dropActiveHotbarItem: (dropAll = false) => {
    const state = get();
    const gameMode = useSettingsStore.getState().gameMode;
    const idx = state.selectedSlotIndex;
    const blockId = state.hotbarSlots[idx] || 0;
    if (blockId <= 0) return;
    const currentCount = gameMode === 'creative' ? 1 : Math.max(1, state.hotbarCounts[idx] || 1);
    const amountToDrop = dropAll ? currentCount : 1;

    const origin = playerThrowOriginProvider();
    const dirX = -Math.sin(origin.yaw);
    const dirZ = -Math.cos(origin.yaw);
    const px = origin.x + dirX * 0.75;
    const py = origin.y - 0.25;
    const pz = origin.z + dirZ * 0.75;

    state.spawnDroppedItem(
      blockId,
      amountToDrop,
      px,
      py,
      pz,
      {
        vx: dirX * 5.2 + (Math.random() - 0.5) * 0.6,
        vy: 2.8,
        vz: dirZ * 5.2 + (Math.random() - 0.5) * 0.6,
      },
      1400
    );
    SoundEngine.playItemTossSound(blockId);

    if (gameMode === 'survival') {
      state.consumeActiveHotbarItem(amountToDrop);
    }
  },

  swapSlots: (sourceType, sourceIndex, destType, destIndex) =>
    set((state) => {
      const newInv = [...state.inventorySlots];
      const newInvCounts = [...state.inventoryCounts];
      const newHotbar = [...state.hotbarSlots];
      const newHotbarCounts = [...state.hotbarCounts];

      const sourceVal = sourceType === 'inventory' ? newInv[sourceIndex] : newHotbar[sourceIndex];
      const sourceCnt = sourceType === 'inventory' ? newInvCounts[sourceIndex] : newHotbarCounts[sourceIndex];
      const destVal = destType === 'inventory' ? newInv[destIndex] : newHotbar[destIndex];
      const destCnt = destType === 'inventory' ? newInvCounts[destIndex] : newHotbarCounts[destIndex];

      if (sourceVal > 0 && sourceVal === destVal && !(sourceType === destType && sourceIndex === destIndex)) {
        const canTransfer = Math.min(sourceCnt, 64 - destCnt);
        if (canTransfer > 0) {
          const nextSourceCnt = sourceCnt - canTransfer;
          const nextDestCnt = destCnt + canTransfer;
          if (sourceType === 'inventory') {
            newInvCounts[sourceIndex] = nextSourceCnt;
            if (nextSourceCnt <= 0) newInv[sourceIndex] = 0;
          } else {
            newHotbarCounts[sourceIndex] = nextSourceCnt;
            if (nextSourceCnt <= 0) newHotbar[sourceIndex] = 0;
          }
          if (destType === 'inventory') {
            newInvCounts[destIndex] = nextDestCnt;
          } else {
            newHotbarCounts[destIndex] = nextDestCnt;
          }
          return {
            inventorySlots: newInv,
            inventoryCounts: newInvCounts,
            hotbarSlots: newHotbar,
            hotbarCounts: newHotbarCounts,
            selectedBlock: newHotbar[state.selectedSlotIndex] || 0,
          };
        }
      }

      if (sourceType === 'inventory') {
        newInv[sourceIndex] = destVal;
        newInvCounts[sourceIndex] = destCnt;
      } else {
        newHotbar[sourceIndex] = destVal;
        newHotbarCounts[sourceIndex] = destCnt;
      }

      if (destType === 'inventory') {
        newInv[destIndex] = sourceVal;
        newInvCounts[destIndex] = sourceCnt;
      } else {
        newHotbar[destIndex] = sourceVal;
        newHotbarCounts[destIndex] = sourceCnt;
      }

      return {
        inventorySlots: newInv,
        inventoryCounts: newInvCounts,
        hotbarSlots: newHotbar,
        hotbarCounts: newHotbarCounts,
        selectedBlock: newHotbar[state.selectedSlotIndex] !== undefined ? newHotbar[state.selectedSlotIndex] : 0,
      };
    }),

  quickMoveSlot: (fromType, fromIndex) =>
    set((state) => {
      const newInv = [...state.inventorySlots];
      const newInvCounts = [...state.inventoryCounts];
      const newHotbar = [...state.hotbarSlots];
      const newHotbarCounts = [...state.hotbarCounts];

      if (fromType === 'inventory') {
        const blockId = newInv[fromIndex];
        const count = newInvCounts[fromIndex];
        if (!blockId || blockId <= 0) return {};
        let targetHotbarIdx = newHotbar.findIndex((id) => id === 0);
        if (targetHotbarIdx === -1) {
          targetHotbarIdx = state.selectedSlotIndex;
        }
        const existingInHotbar = newHotbar[targetHotbarIdx];
        const existingCnt = newHotbarCounts[targetHotbarIdx];
        newHotbar[targetHotbarIdx] = blockId;
        newHotbarCounts[targetHotbarIdx] = count;
        newInv[fromIndex] = existingInHotbar;
        newInvCounts[fromIndex] = existingCnt;
      } else {
        const blockId = newHotbar[fromIndex];
        const count = newHotbarCounts[fromIndex];
        if (!blockId || blockId <= 0) return {};
        let targetInvIdx = newInv.findIndex((id) => id === 0);
        if (targetInvIdx === -1) {
          targetInvIdx = 0;
        }
        const existingInInv = newInv[targetInvIdx];
        const existingCnt = newInvCounts[targetInvIdx];
        newInv[targetInvIdx] = blockId;
        newInvCounts[targetInvIdx] = count;
        newHotbar[fromIndex] = existingInInv;
        newHotbarCounts[fromIndex] = existingCnt;
      }

      return {
        inventorySlots: newInv,
        inventoryCounts: newInvCounts,
        hotbarSlots: newHotbar,
        hotbarCounts: newHotbarCounts,
        selectedBlock: newHotbar[state.selectedSlotIndex] !== undefined ? newHotbar[state.selectedSlotIndex] : 0,
      };
    }),

  quickAddBlockToPlayer: (blockId) =>
    set((state) => {
      if (blockId <= 0) return {};
      const gameMode = useSettingsStore.getState().gameMode;
      const newHotbar = [...state.hotbarSlots];
      const newHotbarCounts = [...state.hotbarCounts];
      const newInv = [...state.inventorySlots];
      const newInvCounts = [...state.inventoryCounts];

      if (newHotbar[state.selectedSlotIndex] === 0) {
        newHotbar[state.selectedSlotIndex] = blockId;
        newHotbarCounts[state.selectedSlotIndex] = gameMode === 'creative' ? 64 : 1;
        return { hotbarSlots: newHotbar, hotbarCounts: newHotbarCounts, selectedBlock: blockId };
      }

      const emptyHotbarIdx = newHotbar.findIndex((id) => id === 0);
      if (emptyHotbarIdx !== -1) {
        newHotbar[emptyHotbarIdx] = blockId;
        newHotbarCounts[emptyHotbarIdx] = gameMode === 'creative' ? 64 : 1;
        const updates: Partial<InventoryState> = { hotbarSlots: newHotbar, hotbarCounts: newHotbarCounts };
        if (state.selectedBlock === 0) {
          updates.selectedSlotIndex = emptyHotbarIdx;
          updates.selectedBlock = blockId;
        }
        return updates;
      }

      const emptyInvIdx = newInv.findIndex((id) => id === 0);
      if (emptyInvIdx !== -1) {
        newInv[emptyInvIdx] = blockId;
        newInvCounts[emptyInvIdx] = gameMode === 'creative' ? 64 : 1;
        return { inventorySlots: newInv, inventoryCounts: newInvCounts };
      }

      newHotbar[state.selectedSlotIndex] = blockId;
      newHotbarCounts[state.selectedSlotIndex] = gameMode === 'creative' ? 64 : 1;
      return { hotbarSlots: newHotbar, hotbarCounts: newHotbarCounts, selectedBlock: blockId };
    }),

  clearAllPlayerSlots: () =>
    set({
      inventorySlots: new Array(27).fill(0),
      inventoryCounts: new Array(27).fill(0),
      hotbarSlots: new Array(9).fill(0),
      hotbarCounts: new Array(9).fill(0),
      equippedTools: { sword: 0, pickaxe: 0, shovel: 0, axe: 0, bow: 0 },
      equippedHolsters: { sword: 0, pickaxe: 0, shovel: 0, axe: 0 },
      equippedArmor: { helmet: 0, chestplate: 0, leggings: 0, boots: 0, shield: 0, quiver: 0, quiverArrows: 0 },
      activeToolSlot: 'hotbar',
      selectedBlock: 0,
    }),

  fillStarterCreativeLoadout: () =>
    set((state) => {
      const starterHotbar = [
        getBlockId('sc:inferno_portal'),
        getBlockId('sc:grass'),
        getBlockId('sc:dirt'),
        getBlockId('sc:stone'),
        getBlockId('sc:oak_planks'),
        getBlockId('sc:glass'),
        getBlockId('sc:torch'),
        getBlockId('sc:water_source'),
        getBlockId('sc:sponge'),
      ];
      return {
        hotbarSlots: starterHotbar,
        hotbarCounts: new Array(9).fill(64),
        selectedBlock: starterHotbar[state.selectedSlotIndex] || 0,
      };
    }),

  giveBlock: (identifier, count = 1) => {
    const blockDef = getBlock(identifier);
    if (!blockDef || blockDef.id === 0) {
      return {
        success: false,
        message: `Bloco "${identifier}" não encontrado no registro de blocos. Utilize o formato sc:<nome>.`,
      };
    }
    get().addItemStackToInventory(blockDef.id, Math.max(1, count));
    return {
      success: true,
      blockDef,
      message: `Concedido ${count}x [${blockDef.identifier}] (${blockDef.name}) para Você.`,
    };
  },

  droppedItems: [],
  spawnDroppedItem: (blockId, count, x, y, z, velocity, pickupDelayMs = 1150) =>
    set((state) => {
      if (blockId <= 0 || count <= 0) return {};
      const existingIdx = state.droppedItems.findIndex(
        (it) =>
          it.onGround &&
          it.blockId === blockId &&
          it.count + count <= 64 &&
          Math.hypot(it.x - x, it.y - y, it.z - z) < 0.35
      );
      if (existingIdx !== -1) {
        const updated = [...state.droppedItems];
        updated[existingIdx] = {
          ...updated[existingIdx],
          count: updated[existingIdx].count + count,
        };
        return { droppedItems: updated };
      }
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.75 + Math.random() * 0.85;
      const vx = velocity ? velocity.vx : Math.cos(angle) * speed;
      const vy = velocity ? velocity.vy : 1.15 + Math.random() * 0.75;
      const vz = velocity ? velocity.vz : Math.sin(angle) * speed;
      const newItem: DroppedItemEntity = {
        id: crypto.randomUUID(),
        blockId,
        count,
        x,
        y,
        z,
        vx,
        vy,
        vz,
        rotX: (Math.random() - 0.5) * 0.6,
        rotY: Math.random() * Math.PI * 2,
        rotZ: (Math.random() - 0.5) * 0.6,
        vRotX: (Math.random() - 0.5) * 8,
        vRotY: (Math.random() - 0.5) * 10,
        vRotZ: (Math.random() - 0.5) * 8,
        createdAt: performance.now(),
        pickupDelayMs,
        onGround: false,
      };
      const trimmed = state.droppedItems.length >= 160 ? state.droppedItems.slice(-159) : state.droppedItems;
      return { droppedItems: [...trimmed, newItem] };
    }),

  removeDroppedItem: (id) =>
    set((state) => ({
      droppedItems: state.droppedItems.filter((it) => it.id !== id),
    })),

  clearDroppedItems: () => set({ droppedItems: [] }),
}));
