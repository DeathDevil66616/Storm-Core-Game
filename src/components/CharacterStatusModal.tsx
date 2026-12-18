import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  X,
  Activity,
  Heart,
  Drumstick,
  Droplets,
  Moon,
  Zap,
  Wind,
  Thermometer,
  Shield,
  Swords,
  Sword,
  Pickaxe,
  Axe,
  Shovel,
  Lock,
  Sparkles,
  RotateCcw,
  Check,
  User,
  Backpack,
  Gauge,
  Crosshair,
} from 'lucide-react';
import { Character } from './Character';
import { useNavigationStore } from '../store/navigationStore';
import { usePlayerStore } from '../store/playerStore';
import { useInventoryStore } from '../store/inventoryStore';
import { useSettingsStore } from '../store/settingsStore';
import { useInputStore } from '../store/inputStore';
import { useWorldStore } from '../store/worldStore';
import { BLOCK_DEFS } from '../world/BlockRegistry';
import { getBlockIconUrl } from '../world/TextureAtlas';
import { toDisplayY } from '../world/procedural';
import { INFERNO_CONFIG } from '../world/inferno';
import {
  ARMOR_SLOTS,
  ArmorSlot,
  SHIELD_ITEM_ID,
  isShieldItem,
  getArmorDef,
  getArmorDefenseStats,
  getArmorTierRank,
  isArmorItem,
} from '../world/ArmorRegistry';
import {
  DedicatedToolSlot,
  ToolType,
  getToolDef,
  getHolsterDef,
  isToolItem,
  isHolsterItem,
  getEffectiveAttackDamage,
} from '../world/ToolRegistry';
import {
  BOW_ITEM_ID,
  BOW_BLOCK_DEF,
  ARROW_ITEM_ID,
  QUIVER_ITEM_ID,
  QUIVER_MAX_ARROWS,
  isBowItem,
  isQuiverItem,
  hasQuiverEquipped,
} from '../world/ArcheryRegistry';

class StatusWebGLErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-[#141110] text-stone-300">
          <User size={28} className="text-amber-400 mb-2 opacity-80" />
          <p className="text-xs font-semibold">Pré-visualização 3D indisponível</p>
          <p className="text-[11px] text-stone-400 mt-1">
            Os slots de equipamento e o painel de status continuam ativos.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

const ARMOR_SLOT_META: Record<ArmorSlot, { label: string; shortLabel: string }> = {
  helmet: { label: 'Elmo', shortLabel: 'Elmo' },
  chestplate: { label: 'Peitoral', shortLabel: 'Peitoral' },
  leggings: { label: 'Calças', shortLabel: 'Calças' },
  boots: { label: 'Botas', shortLabel: 'Botas' },
};

const TOOL_SLOT_META: ReadonlyArray<{
  type: DedicatedToolSlot;
  label: string;
  holsterLabel: string;
  keyHint: string;
}> = [
  { type: 'sword', label: 'Espada', holsterLabel: 'Bainha', keyHint: 'Z' },
  { type: 'pickaxe', label: 'Picareta', holsterLabel: 'Sup. Pic.', keyHint: 'X' },
  { type: 'axe', label: 'Machado', holsterLabel: 'Sup. Mac.', keyHint: 'H' },
  { type: 'shovel', label: 'Pá', holsterLabel: 'Sup. Pá', keyHint: 'V' },
  { type: 'bow', label: 'Arco', holsterLabel: 'Aljava', keyHint: 'M' },
];

const TOOL_TIER_RANK: Record<string, number> = {
  wood: 1,
  stone: 2,
  iron: 3,
  gold: 4,
  diamond: 5,
  storm: 6,
};

function renderEmptyToolIcon(type: DedicatedToolSlot) {
  switch (type) {
    case 'sword':
      return <Sword size={14} className="text-stone-500" />;
    case 'pickaxe':
      return <Pickaxe size={14} className="text-stone-500" />;
    case 'axe':
      return <Axe size={14} className="text-stone-500" />;
    case 'shovel':
      return <Shovel size={14} className="text-stone-500" />;
    case 'bow':
      return <Crosshair size={14} className="text-stone-500" />;
  }
}

function StatusMeter({
  icon,
  label,
  valueText,
  statusText,
  percent,
  barColor,
  subText,
}: {
  icon: React.ReactNode;
  label: string;
  valueText: string;
  statusText: string;
  percent: number;
  barColor: string;
  subText?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div className="bg-[#181513] border border-[#3a332d] rounded-lg px-2.5 py-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 min-w-0">
          {icon}
          <span className="font-semibold text-stone-200 truncate">{label}</span>
          <span className="text-[11px] text-stone-400 truncate">· {statusText}</span>
        </div>
        <span className="font-mono text-xs font-bold text-stone-100 tabular-nums whitespace-nowrap shrink-0">
          {valueText}
        </span>
      </div>
      <div className="w-full h-1.5 bg-stone-900 rounded-full overflow-hidden mt-1.5 border border-stone-800">
        <div
          className={`h-full transition-all duration-150 ${barColor}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
      {subText && (
        <div className="mt-1 text-[10px] text-stone-400 font-mono tabular-nums truncate">
          {subText}
        </div>
      )}
    </div>
  );
}

export function CharacterStatusModal() {
  const isCharacterStatusOpen = useNavigationStore((s) => s.isCharacterStatusOpen);
  if (!isCharacterStatusOpen) return null;
  return <CharacterStatusModalContent />;
}

function CharacterStatusModalContent() {
  const setCharacterStatusOpen = useNavigationStore((s) => s.setCharacterStatusOpen);
  const setInventoryOpen = useNavigationStore((s) => s.setInventoryOpen);

  const gameMode = useSettingsStore((s) => s.gameMode);
  const timeOfDay = useWorldStore((s) => s.timeOfDay);

  const playerPosition = usePlayerStore((s) => s.playerPosition);
  const playerHealth = usePlayerStore((s) => s.playerHealth);
  const playerMaxHealth = usePlayerStore((s) => s.playerMaxHealth);
  const playerHunger = usePlayerStore((s) => s.playerHunger);
  const playerMaxHunger = usePlayerStore((s) => s.playerMaxHunger);
  const playerSaturation = usePlayerStore((s) => s.playerSaturation);
  const playerThirst = usePlayerStore((s) => s.playerThirst);
  const playerMaxThirst = usePlayerStore((s) => s.playerMaxThirst);
  const playerFatigue = usePlayerStore((s) => s.playerFatigue);
  const playerMaxFatigue = usePlayerStore((s) => s.playerMaxFatigue);
  const playerSleep = usePlayerStore((s) => s.playerSleep);
  const playerMaxSleep = usePlayerStore((s) => s.playerMaxSleep);
  const playerTemperature = usePlayerStore((s) => s.playerTemperature);
  const playerAmbientTempCelsius = usePlayerStore((s) => s.playerAmbientTempCelsius);
  const playerAir = usePlayerStore((s) => s.playerAir);
  const playerMaxAir = usePlayerStore((s) => s.playerMaxAir);
  const playerStamina = usePlayerStore((s) => s.playerStamina);
  const isPlayerStaminaDepleted = usePlayerStore((s) => s.isPlayerStaminaDepleted);
  const isFlying = usePlayerStore((s) => s.isFlying);
  const isInWater = usePlayerStore((s) => s.isInWater);
  const isUnderwater = usePlayerStore((s) => s.isUnderwater);
  const mountedHorseId = usePlayerStore((s) => s.mountedHorseId);
  const seatedFurniture = usePlayerStore((s) => s.seatedFurniture);

  const holdingCrouch = useInputStore((s) => s.holdingCrouch);
  const crouchToggled = useInputStore((s) => s.crouchToggled);
  const isCrouching = (holdingCrouch || crouchToggled) && !isFlying;

  const selectedBlock = useInventoryStore((s) => s.selectedBlock);
  const equippedTools = useInventoryStore((s) => s.equippedTools);
  const equippedHolsters = useInventoryStore((s) => s.equippedHolsters);
  const equippedArmor = useInventoryStore((s) => s.equippedArmor);
  const activeToolSlot = useInventoryStore((s) => s.activeToolSlot);
  const setActiveToolSlot = useInventoryStore((s) => s.setActiveToolSlot);
  const unequipArmor = useInventoryStore((s) => s.unequipArmor);
  const unequipShield = useInventoryStore((s) => s.unequipShield);
  const unequipQuiver = useInventoryStore((s) => s.unequipQuiver);
  const depositArrowsToQuiver = useInventoryStore((s) => s.depositArrowsToQuiver);
  const withdrawArrowsFromQuiver = useInventoryStore((s) => s.withdrawArrowsFromQuiver);
  const getArrowAmmoCount = useInventoryStore((s) => s.getArrowAmmoCount);
  const unequipHolster = useInventoryStore((s) => s.unequipHolster);
  const unequipTool = useInventoryStore((s) => s.unequipTool);
  const autoEquipBestGear = useInventoryStore((s) => s.autoEquipBestGear);

  const [contextLost, setContextLost] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimeout = useRef<number | null>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const canvasCleanupRef = useRef<(() => void) | null>(null);

  const showToast = useCallback((msg: string) => {
    if (toastTimeout.current) clearTimeout(toastTimeout.current);
    setToastMessage(msg);
    toastTimeout.current = window.setTimeout(() => setToastMessage(null), 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimeout.current) clearTimeout(toastTimeout.current);
      if (canvasCleanupRef.current) canvasCleanupRef.current();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyI' || e.code === 'Tab') {
        e.preventDefault();
        setCharacterStatusOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setCharacterStatusOpen]);

  const armorStats = useMemo(() => getArmorDefenseStats(equippedArmor), [equippedArmor]);
  const attackInfo = useMemo(
    () => getEffectiveAttackDamage(selectedBlock, equippedTools),
    [selectedBlock, equippedTools]
  );

  const displayY = Math.max(INFERNO_CONFIG.MIN_Y, Math.round(toDisplayY(playerPosition.y)));
  const isInInferno = displayY < 0;

  const postureLabel = mountedHorseId
    ? 'Montado'
    : seatedFurniture
    ? 'Descansando'
    : isUnderwater
    ? 'Submerso'
    : isInWater
    ? 'Na Água'
    : isFlying
    ? 'Voando'
    : isCrouching
    ? 'Agachado'
    : 'Em Pé';

  const dayHour = Math.floor(((timeOfDay % 1 + 1) % 1) * 24);
  const timePhaseLabel =
    dayHour >= 6 && dayHour < 18 ? 'Dia' : dayHour >= 18 && dayHour < 20 ? 'Entardecer' : 'Noite';

  const thermalStatus =
    playerAmbientTempCelsius < 4
      ? { label: 'Muito Frio', color: 'bg-sky-400', text: 'text-sky-300' }
      : playerAmbientTempCelsius < 14
      ? { label: 'Frio', color: 'bg-cyan-400', text: 'text-cyan-300' }
      : playerAmbientTempCelsius <= 29
      ? { label: 'Ameno', color: 'bg-emerald-400', text: 'text-emerald-300' }
      : playerAmbientTempCelsius <= 38
      ? { label: 'Quente', color: 'bg-amber-400', text: 'text-amber-300' }
      : { label: 'Escaldante', color: 'bg-rose-500', text: 'text-rose-300' };

  const fatigueStatus =
    playerFatigue < 25
      ? { label: 'Descansado', color: 'bg-emerald-400' }
      : playerFatigue < 55
      ? { label: 'Moderado', color: 'bg-amber-400' }
      : playerFatigue < 80
      ? { label: 'Cansado', color: 'bg-orange-500' }
      : { label: 'Exausto', color: 'bg-rose-500' };

  const sleepStatus =
    playerSleep >= 70
      ? { label: 'Descansado', color: 'bg-indigo-400' }
      : playerSleep >= 40
      ? { label: 'Estável', color: 'bg-violet-400' }
      : playerSleep >= 18
      ? { label: 'Com Sono', color: 'bg-amber-400' }
      : { label: 'Exausto', color: 'bg-rose-500' };

  const consumeFromOwnedAndSwap = useCallback(
    (
      source: { type: 'hotbar' | 'inventory'; index: number },
      newId: number,
      previousEquippedId: number
    ) => {
      const inv = useInventoryStore.getState();
      const isSurvival = useSettingsStore.getState().gameMode === 'survival';
      if (isSurvival) {
        const slots = source.type === 'hotbar' ? inv.hotbarSlots : inv.inventorySlots;
        const counts = source.type === 'hotbar' ? inv.hotbarCounts : inv.inventoryCounts;
        const currentCount = counts[source.index] || 1;
        if (slots[source.index] === newId) {
          if (currentCount > 1) {
            if (source.type === 'hotbar') {
              inv.setHotbarSlot(source.index, newId, currentCount - 1);
            } else {
              inv.setInventorySlot(source.index, newId, currentCount - 1);
            }
            if (previousEquippedId > 0) {
              inv.addItemStackToInventory(previousEquippedId, 1);
            }
          } else {
            if (source.type === 'hotbar') {
              inv.setHotbarSlot(source.index, previousEquippedId, previousEquippedId > 0 ? 1 : 0);
            } else {
              inv.setInventorySlot(source.index, previousEquippedId, previousEquippedId > 0 ? 1 : 0);
            }
          }
        }
      } else if (previousEquippedId > 0 && previousEquippedId !== newId) {
        inv.addItemStackToInventory(previousEquippedId, 1);
      }
    },
    []
  );

  const findOwnedArmorCandidate = useCallback((slot: ArmorSlot) => {
    const inv = useInventoryStore.getState();
    let best: { id: number; rank: number; source: { type: 'hotbar' | 'inventory'; index: number } } | null =
      null;

    for (let i = 0; i < inv.hotbarSlots.length; i++) {
      const id = inv.hotbarSlots[i];
      if (id > 0 && isArmorItem(id)) {
        const def = getArmorDef(id);
        if (def && def.slot === slot) {
          const rank = getArmorTierRank(def.tier);
          if (!best || rank > best.rank) {
            best = { id, rank, source: { type: 'hotbar', index: i } };
          }
        }
      }
    }
    for (let i = 0; i < inv.inventorySlots.length; i++) {
      const id = inv.inventorySlots[i];
      if (id > 0 && isArmorItem(id)) {
        const def = getArmorDef(id);
        if (def && def.slot === slot) {
          const rank = getArmorTierRank(def.tier);
          if (!best || rank > best.rank) {
            best = { id, rank, source: { type: 'inventory', index: i } };
          }
        }
      }
    }
    return best;
  }, []);

  const findOwnedHolsterCandidate = useCallback((slot: ToolType) => {
    const inv = useInventoryStore.getState();
    for (let i = 0; i < inv.hotbarSlots.length; i++) {
      const id = inv.hotbarSlots[i];
      if (id > 0 && isHolsterItem(id) && getHolsterDef(id)?.slot === slot) {
        return { id, source: { type: 'hotbar' as const, index: i } };
      }
    }
    for (let i = 0; i < inv.inventorySlots.length; i++) {
      const id = inv.inventorySlots[i];
      if (id > 0 && isHolsterItem(id) && getHolsterDef(id)?.slot === slot) {
        return { id, source: { type: 'inventory' as const, index: i } };
      }
    }
    return null;
  }, []);

  const findOwnedToolCandidate = useCallback((slot: ToolType) => {
    const inv = useInventoryStore.getState();
    let best: { id: number; rank: number; source: { type: 'hotbar' | 'inventory'; index: number } } | null =
      null;

    for (let i = 0; i < inv.hotbarSlots.length; i++) {
      const id = inv.hotbarSlots[i];
      if (id > 0 && isToolItem(id)) {
        const def = getToolDef(id);
        if (def && def.type === slot) {
          const rank = TOOL_TIER_RANK[def.tier] || 0;
          if (!best || rank > best.rank) {
            best = { id, rank, source: { type: 'hotbar', index: i } };
          }
        }
      }
    }
    for (let i = 0; i < inv.inventorySlots.length; i++) {
      const id = inv.inventorySlots[i];
      if (id > 0 && isToolItem(id)) {
        const def = getToolDef(id);
        if (def && def.type === slot) {
          const rank = TOOL_TIER_RANK[def.tier] || 0;
          if (!best || rank > best.rank) {
            best = { id, rank, source: { type: 'inventory', index: i } };
          }
        }
      }
    }
    return best;
  }, []);

  const handleArmorSlotClick = useCallback(
    (slot: ArmorSlot) => {
      const inv = useInventoryStore.getState();
      const currentId = inv.equippedArmor[slot] || 0;
      const currentDef = currentId > 0 ? getArmorDef(currentId) : null;
      const candidate = findOwnedArmorCandidate(slot);

      if (candidate && (!currentDef || candidate.rank > getArmorTierRank(currentDef.tier))) {
        inv.setEquippedArmor(slot, candidate.id);
        consumeFromOwnedAndSwap(candidate.source, candidate.id, currentId);
        const newDef = getArmorDef(candidate.id);
        showToast(`${newDef?.name || ARMOR_SLOT_META[slot].label} equipado.`);
        return;
      }

      if (currentId > 0) {
        unequipArmor(slot);
        showToast(`${currentDef?.name || ARMOR_SLOT_META[slot].label} guardado no inventário.`);
      } else {
        showToast(
          `Nenhum ${ARMOR_SLOT_META[slot].label.toLowerCase()} encontrado. Pegue na aba Armaduras do Inventário (E).`
        );
      }
    },
    [consumeFromOwnedAndSwap, findOwnedArmorCandidate, showToast, unequipArmor]
  );

  const handleShieldSlotClick = useCallback(() => {
    const inv = useInventoryStore.getState();
    const currentShieldId = inv.equippedArmor.shield || 0;
    if (currentShieldId > 0) {
      unequipShield();
      showToast('Escudo Redondo guardado no inventário.');
      return;
    }
    let foundSource: { type: 'hotbar' | 'inventory'; index: number } | null = null;
    for (let i = 0; i < inv.hotbarSlots.length; i++) {
      if (isShieldItem(inv.hotbarSlots[i])) {
        foundSource = { type: 'hotbar', index: i };
        break;
      }
    }
    if (!foundSource) {
      for (let i = 0; i < inv.inventorySlots.length; i++) {
        if (isShieldItem(inv.inventorySlots[i])) {
          foundSource = { type: 'inventory', index: i };
          break;
        }
      }
    }
    if (foundSource) {
      inv.setEquippedShield(SHIELD_ITEM_ID);
      consumeFromOwnedAndSwap(foundSource, SHIELD_ITEM_ID, 0);
      showToast('Escudo Redondo equipado no braço esquerdo (segure J ou Botão Dir. para defender).');
    } else if (useSettingsStore.getState().gameMode === 'creative') {
      inv.setEquippedShield(SHIELD_ITEM_ID);
      showToast('Escudo Redondo equipado no braço esquerdo.');
    } else {
      showToast('Nenhum Escudo Redondo no inventário. Pegue na aba Armaduras do Inventário (E).');
    }
  }, [consumeFromOwnedAndSwap, showToast, unequipShield]);

  const handleQuiverSlotClick = useCallback(() => {
    const inv = useInventoryStore.getState();
    const currentQuiverId = inv.equippedArmor.quiver || 0;
    if (currentQuiverId > 0) {
      unequipQuiver();
      showToast('Aljava de Couro guardada no inventário.');
      return;
    }
    let foundSource: { type: 'hotbar' | 'inventory'; index: number } | null = null;
    for (let i = 0; i < inv.hotbarSlots.length; i++) {
      if (isQuiverItem(inv.hotbarSlots[i])) {
        foundSource = { type: 'hotbar', index: i };
        break;
      }
    }
    if (!foundSource) {
      for (let i = 0; i < inv.inventorySlots.length; i++) {
        if (isQuiverItem(inv.inventorySlots[i])) {
          foundSource = { type: 'inventory', index: i };
          break;
        }
      }
    }
    if (foundSource) {
      inv.setEquippedQuiver(QUIVER_ITEM_ID);
      consumeFromOwnedAndSwap(foundSource, QUIVER_ITEM_ID, 0);
      showToast('Aljava de Couro equipada nas costas (+32% velocidade de recarga do arco).');
    } else if (useSettingsStore.getState().gameMode === 'creative') {
      inv.setEquippedQuiver(QUIVER_ITEM_ID);
      showToast('Aljava de Couro equipada nas costas (+32% velocidade de recarga do arco).');
    } else {
      showToast('Nenhuma Aljava de Couro no inventário. Pegue na aba Ferramentas do Inventário (E).');
    }
  }, [consumeFromOwnedAndSwap, showToast, unequipQuiver]);

  const handleHolsterSlotClick = useCallback(
    (slotType: DedicatedToolSlot, holsterLabel: string) => {
      if (slotType === 'bow') {
        handleQuiverSlotClick();
        return;
      }
      const inv = useInventoryStore.getState();
      const currentId = inv.equippedHolsters[slotType] || 0;
      if (currentId > 0) {
        unequipHolster(slotType);
        showToast(`${getHolsterDef(currentId)?.name || holsterLabel} removido.`);
        return;
      }
      const candidate = findOwnedHolsterCandidate(slotType);
      if (candidate) {
        inv.setEquippedHolster(slotType, candidate.id);
        consumeFromOwnedAndSwap(candidate.source, candidate.id, 0);
        showToast(`${getHolsterDef(candidate.id)?.name || holsterLabel} equipado.`);
      } else {
        showToast(
          `Adquira ${holsterLabel} na aba Ferramentas & Suportes do Inventário (E).`
        );
      }
    },
    [consumeFromOwnedAndSwap, findOwnedHolsterCandidate, handleQuiverSlotClick, showToast, unequipHolster]
  );

  const handleToolSlotClick = useCallback(
    (slotType: DedicatedToolSlot, label: string, holsterLabel: string) => {
      const inv = useInventoryStore.getState();
      if (slotType === 'bow') {
        if (!hasQuiverEquipped(inv.equippedArmor)) {
          showToast('Bloqueado: equipe a Aljava primeiro.');
          return;
        }
        const currentBowId = inv.equippedTools.bow || 0;
        if (currentBowId > 0) {
          if (inv.activeToolSlot === 'bow') {
            setActiveToolSlot('hotbar');
            showToast('Arco pendurado na aljava.');
          } else {
            setActiveToolSlot('bow');
            showToast(`${BOW_BLOCK_DEF.name} empunhado.`);
          }
          return;
        }
        let bowSource: { type: 'hotbar' | 'inventory'; index: number } | null = null;
        for (let i = 0; i < inv.hotbarSlots.length; i++) {
          if (isBowItem(inv.hotbarSlots[i])) {
            bowSource = { type: 'hotbar', index: i };
            break;
          }
        }
        if (!bowSource) {
          for (let i = 0; i < inv.inventorySlots.length; i++) {
            if (isBowItem(inv.inventorySlots[i])) {
              bowSource = { type: 'inventory', index: i };
              break;
            }
          }
        }
        if (bowSource) {
          inv.setEquippedTool('bow', BOW_ITEM_ID);
          consumeFromOwnedAndSwap(bowSource, BOW_ITEM_ID, 0);
          showToast(`${BOW_BLOCK_DEF.name} equipado na aljava.`);
        } else if (useSettingsStore.getState().gameMode === 'creative') {
          inv.setEquippedTool('bow', BOW_ITEM_ID);
          showToast(`${BOW_BLOCK_DEF.name} equipado na aljava.`);
        } else {
          showToast('Nenhum Arco no inventário. Pegue na aba Ferramentas do Inventário (E).');
        }
        return;
      }

      const hasHolster = (inv.equippedHolsters[slotType] || 0) > 0;
      if (!hasHolster) {
        showToast(`Bloqueado: equipe ${holsterLabel} primeiro.`);
        return;
      }

      const currentId = inv.equippedTools[slotType] || 0;
      if (currentId > 0) {
        if (inv.activeToolSlot === slotType) {
          setActiveToolSlot('hotbar');
          showToast(`${label} guardada no suporte.`);
        } else {
          setActiveToolSlot(slotType);
          showToast(`${getToolDef(currentId)?.name || label} empunhada.`);
        }
        return;
      }

      const candidate = findOwnedToolCandidate(slotType);
      if (candidate) {
        inv.setEquippedTool(slotType, candidate.id);
        consumeFromOwnedAndSwap(candidate.source, candidate.id, 0);
        showToast(`${getToolDef(candidate.id)?.name || label} equipada no suporte.`);
      } else {
        showToast(`Nenhuma ${label.toLowerCase()} no inventário. Pegue no Inventário (E).`);
      }
    },
    [consumeFromOwnedAndSwap, findOwnedToolCandidate, setActiveToolSlot, showToast]
  );

  const activeToolId = activeToolSlot !== 'hotbar' ? equippedTools[activeToolSlot] || 0 : 0;
  const activeToolObj =
    activeToolSlot !== 'hotbar' && activeToolSlot !== 'bow' && activeToolId > 0
      ? getToolDef(activeToolId)
      : isToolItem(selectedBlock)
      ? getToolDef(selectedBlock)
      : null;

  const heldItemName =
    activeToolSlot === 'bow' && activeToolId > 0
      ? BOW_BLOCK_DEF.name
      : activeToolSlot !== 'hotbar' && activeToolId > 0
      ? getToolDef(activeToolId)?.name || activeToolSlot
      : selectedBlock > 0 && BLOCK_DEFS[selectedBlock]
      ? BLOCK_DEFS[selectedBlock].name
      : 'Mão Livre';

  return (
    <div
      id="character-status-hud-modal"
      onPointerDown={(e) => {
        e.stopPropagation();
      }}
      className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-1.5 sm:p-4 select-none overflow-hidden pointer-events-auto touch-auto"
    >
      <div
        className="relative w-[min(97vw,1080px)] h-[min(94vh,640px)] bg-[#24201d] border-2 border-[#4a423b] rounded-xl shadow-2xl flex flex-col overflow-hidden text-stone-200 pointer-events-auto"
        style={{
          boxShadow: '0 0 0 2px #161311, 0 24px 48px -12px rgba(0,0,0,0.92)',
        }}
      >
        {/* Top Bar */}
        <div className="bg-[#191614] border-b border-[#4a423b] px-3 sm:px-4 py-2 flex items-center justify-between gap-2 flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              <Activity size={15} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-xs sm:text-sm font-bold text-white tracking-wide truncate">
                  Status do Personagem & Equipamentos
                </h2>
                <span className="hidden sm:inline text-[11px] font-medium text-stone-400 whitespace-nowrap shrink-0 tabular-nums">
                  · {gameMode === 'creative' ? 'Criativo' : 'Sobrevivência'} ·{' '}
                  {isInInferno ? 'Inferno' : 'Superfície'} · {timePhaseLabel}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setInventoryOpen(true)}
              className="bg-stone-800 hover:bg-stone-700 text-amber-200 border border-amber-500/40 text-[10px] sm:text-xs px-2.5 py-1 rounded flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Abrir Blocos & Inventário (E)"
            >
              <Backpack size={12} className="text-amber-400" />
              <span>Inventário (E)</span>
            </button>

            <button
              id="btn-close-character-status"
              type="button"
              onClick={() => setCharacterStatusOpen(false)}
              className="bg-red-950/75 hover:bg-red-800 border border-red-700/80 text-red-200 hover:text-white px-2.5 py-1 rounded transition-colors flex items-center gap-1 text-[10px] sm:text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
              title="Fechar (I / Tab / ESC)"
            >
              <X size={14} />
              <span>Fechar</span>
            </button>
          </div>
        </div>

        {toastMessage && (
          <div className="bg-amber-400 text-stone-950 px-3 py-1 text-[11px] font-bold flex items-center justify-center gap-1.5 flex-shrink-0 border-b border-amber-500">
            <Check size={12} />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Main Split: Left (Real 3D Character) | Right Top (Equipment Slots) + Right Bottom (Status Dashboard) */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row divide-y lg:divide-y-0 lg:divide-x divide-[#4a423b] overflow-hidden">
          {/* LEFT: REAL 3D INTERACTIVE CHARACTER */}
          <div className="lg:w-[37%] flex flex-col bg-[#1b1816] min-h-[240px] lg:min-h-0 p-2.5 sm:p-3">
            <div className="flex-1 min-h-0 relative rounded-lg border border-[#3d352e] bg-gradient-to-b from-[#231f1c] via-[#181513] to-[#110f0e] overflow-hidden flex flex-col">
              <div className="flex-1 min-h-0 relative">
                <StatusWebGLErrorBoundary>
                  {contextLost ? (
                    <div className="w-full h-full flex flex-col items-center justify-center text-stone-300 p-4 text-center">
                      <p className="text-xs font-semibold">Contexto WebGL perdido</p>
                      <p className="text-[11px] text-stone-400 mt-1">
                        Restaurando visualização 3D automaticamente...
                      </p>
                    </div>
                  ) : (
                    <Canvas
                      camera={{ position: [0, 1.12, 2.95], fov: 40 }}
                      shadows
                      className="w-full h-full cursor-grab active:cursor-grabbing"
                      onCreated={({ gl }) => {
                        const canvas = gl.domElement;
                        const onLost = (ev: Event) => {
                          ev.preventDefault();
                          setContextLost(true);
                        };
                        const onRestored = () => setContextLost(false);
                        canvas.addEventListener('webglcontextlost', onLost);
                        canvas.addEventListener('webglcontextrestored', onRestored);
                        canvasCleanupRef.current = () => {
                          canvas.removeEventListener('webglcontextlost', onLost);
                          canvas.removeEventListener('webglcontextrestored', onRestored);
                        };
                      }}
                    >
                      <ambientLight intensity={1.15} />
                      <directionalLight
                        position={[3, 5, 4]}
                        intensity={1.75}
                        castShadow
                        shadow-mapSize-width={512}
                        shadow-mapSize-height={512}
                      />
                      <directionalLight position={[-3, 3, -3]} intensity={0.65} />
                      <pointLight position={[0, 2.2, 1.6]} intensity={0.45} />

                      <group position={[0, -0.66, 0]}>
                        <Character
                          isMoving={false}
                          isCrouching={isCrouching}
                          selectedBlock={selectedBlock}
                          equippedTools={equippedTools}
                          equippedHolsters={equippedHolsters}
                          equippedArmor={equippedArmor}
                        />
                      </group>

                      {/* Pedestal */}
                      <mesh position={[0, -0.69, 0]} receiveShadow>
                        <cylinderGeometry args={[0.85, 0.96, 0.08, 32]} />
                        <meshStandardMaterial color="#2a2420" roughness={0.75} metalness={0.2} />
                      </mesh>
                      <mesh position={[0, -0.74, 0]}>
                        <cylinderGeometry args={[1.0, 1.08, 0.05, 32]} />
                        <meshStandardMaterial color="#161311" roughness={0.9} />
                      </mesh>

                      <OrbitControls
                        ref={controlsRef}
                        enablePan={false}
                        minDistance={1.35}
                        maxDistance={4.6}
                        minPolarAngle={Math.PI * 0.16}
                        maxPolarAngle={Math.PI * 0.6}
                        target={[0, 0.48, 0]}
                      />
                    </Canvas>
                  )}
                </StatusWebGLErrorBoundary>

                <button
                  type="button"
                  onClick={() => controlsRef.current?.reset()}
                  className="absolute top-2 right-2 p-1.5 rounded-md bg-black/65 hover:bg-stone-800 border border-stone-700/80 text-stone-300 hover:text-white cursor-pointer"
                  title="Centralizar câmera 3D"
                >
                  <RotateCcw size={12} />
                </button>
              </div>

              <div className="bg-[#151211] border-t border-[#38312b] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10px]">
                <span className="text-stone-300 truncate tabular-nums">
                  Defesa{' '}
                  <strong className="text-amber-300">
                    {armorStats.totalDefense}/{armorStats.maxDefense}
                  </strong>{' '}
                  · -{armorStats.damageReductionPct}% dano
                  {(equippedArmor.shield || 0) > 0 && ' · Escudo Ativo'}
                </span>
                <span className="text-stone-400 truncate">
                  {armorStats.equippedPieces}/4 peças
                </span>
              </div>
            </div>
          </div>

          {/* RIGHT: TOP (EQUIPMENT SLOTS) + BOTTOM (REAL CHARACTER STATUS) */}
          <div className="lg:w-[63%] flex flex-col min-h-0 divide-y divide-[#4a423b] overflow-hidden">
            {/* TOP RIGHT: ARMOR, SUPPORTS & TOOLS SLOTS */}
            <div className="bg-[#181513] p-2.5 sm:p-3 flex-shrink-0 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Shield size={12} />
                  Equipamentos (Armaduras, Suportes & Ferramentas)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    autoEquipBestGear();
                    showToast('Melhores equipamentos do inventário equipados.');
                  }}
                  className="bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/45 text-amber-200 px-2.5 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  title="Equipar automaticamente suportes, ferramentas e armaduras disponíveis no inventário"
                >
                  <Sparkles size={10} />
                  <span>Auto-Equipar</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {/* Armor + Shield + Quiver Slots (6 cols) */}
                <div className="bg-[#131110] border border-[#38312b] rounded-lg p-1.5">
                  <div className="flex items-center justify-between px-1 mb-1 text-[10px] text-stone-400 font-semibold">
                    <span>Armaduras, Escudo & Aljava</span>
                    <span className="font-mono tabular-nums">{armorStats.equippedPieces}/4</span>
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    {ARMOR_SLOTS.map((slot) => {
                      const armorId = equippedArmor[slot] || 0;
                      const armorDef = armorId > 0 ? getArmorDef(armorId) : null;
                      const meta = ARMOR_SLOT_META[slot];
                      return (
                        <div key={slot} className="relative">
                          <button
                            type="button"
                            onClick={() => handleArmorSlotClick(slot)}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              if (armorId > 0) {
                                unequipArmor(slot);
                                showToast(`${armorDef?.name || meta.label} removido.`);
                              }
                            }}
                            className={`w-full h-14 rounded-md border flex flex-col items-center justify-center px-1 transition-colors cursor-pointer ${
                              armorDef
                                ? 'bg-[#29221c] border-amber-500/60 hover:border-amber-300'
                                : 'bg-[#191614] border-dashed border-stone-700 hover:border-amber-500/50'
                            }`}
                            title={
                              armorDef
                                ? `${armorDef.name} (+${armorDef.defense} Defesa) — Clique ou botão direito para remover`
                                : `${meta.label} (Vazio) — Clique para equipar do inventário`
                            }
                          >
                            {armorDef ? (
                              <>
                                <img
                                  src={getBlockIconUrl(armorId)}
                                  alt={armorDef.name}
                                  className="w-6 h-6 [image-rendering:pixelated] object-contain pointer-events-none"
                                />
                                <span className="text-[9px] font-semibold text-stone-200 truncate w-full text-center leading-tight mt-0.5">
                                  +{armorDef.defense} {meta.shortLabel}
                                </span>
                              </>
                            ) : (
                              <>
                                <Shield size={13} className="text-stone-600 mb-0.5" />
                                <span className="text-[9px] text-stone-400 font-medium">
                                  {meta.shortLabel}
                                </span>
                              </>
                            )}
                          </button>
                          {armorId > 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                unequipArmor(slot);
                                showToast(`${armorDef?.name || meta.label} removido.`);
                              }}
                              className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-stone-900 border border-stone-600 text-stone-300 hover:bg-red-800 hover:text-white flex items-center justify-center cursor-pointer"
                              title={`Remover ${armorDef?.name || meta.label}`}
                            >
                              <X size={8} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {/* Round Shield Slot (Left Arm) */}
                    {(() => {
                      const shieldId = equippedArmor.shield || 0;
                      const hasShield = isShieldItem(shieldId);
                      return (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={handleShieldSlotClick}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              if (hasShield) {
                                unequipShield();
                                showToast('Escudo Redondo removido.');
                              }
                            }}
                            className={`w-full h-14 rounded-md border flex flex-col items-center justify-center px-1 transition-colors cursor-pointer ${
                              hasShield
                                ? 'bg-[#29221c] border-amber-500/70 hover:border-amber-300'
                                : 'bg-[#191614] border-dashed border-stone-700 hover:border-amber-500/50'
                            }`}
                            title={
                              hasShield
                                ? 'Escudo Redondo (Braço Esquerdo · J ou Botão Dir. defende golpes) — Clique ou botão direito para remover'
                                : 'Escudo (Vazio) — Clique para equipar Escudo Redondo'
                            }
                          >
                            {hasShield ? (
                              <>
                                <img
                                  src={getBlockIconUrl(SHIELD_ITEM_ID)}
                                  alt="Escudo Redondo"
                                  className="w-6 h-6 [image-rendering:pixelated] object-contain pointer-events-none"
                                />
                                <span className="text-[9px] font-semibold text-amber-200 truncate w-full text-center leading-tight mt-0.5">
                                  Escudo
                                </span>
                              </>
                            ) : (
                              <>
                                <Shield size={13} className="text-stone-600 mb-0.5" />
                                <span className="text-[9px] text-stone-400 font-medium">
                                  Escudo
                                </span>
                              </>
                            )}
                          </button>
                          {hasShield && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                unequipShield();
                                showToast('Escudo Redondo removido.');
                              }}
                              className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-stone-900 border border-stone-600 text-stone-300 hover:bg-red-800 hover:text-white flex items-center justify-center cursor-pointer"
                              title="Remover Escudo Redondo"
                            >
                              <X size={8} />
                            </button>
                          )}
                        </div>
                      );
                    })()}
                    {/* Leather Quiver Slot (Back Shoulder) */}
                    {(() => {
                      const quiverId = equippedArmor.quiver || 0;
                      const hasQuiver = isQuiverItem(quiverId);
                      const arrowTotal = getArrowAmmoCount();
                      return (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={handleQuiverSlotClick}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              if (hasQuiver) {
                                unequipQuiver();
                                showToast('Aljava de Couro removida.');
                              }
                            }}
                            className={`w-full h-14 rounded-md border flex flex-col items-center justify-center px-1 transition-colors cursor-pointer ${
                              hasQuiver
                                ? 'bg-[#29221c] border-amber-500/70 hover:border-amber-300'
                                : 'bg-[#191614] border-dashed border-stone-700 hover:border-amber-500/50'
                            }`}
                            title={
                              hasQuiver
                                ? `Aljava de Couro (Costas · +32% recarga · ${gameMode === 'creative' ? '∞' : arrowTotal} flechas) — Clique ou botão direito para remover`
                                : 'Aljava (Vazio) — Clique para equipar Aljava de Couro'
                            }
                          >
                            {hasQuiver ? (
                              <>
                                <img
                                  src={getBlockIconUrl(QUIVER_ITEM_ID)}
                                  alt="Aljava de Couro"
                                  className="w-6 h-6 [image-rendering:pixelated] object-contain pointer-events-none"
                                />
                                <span className="text-[9px] font-semibold text-amber-200 truncate w-full text-center leading-tight mt-0.5 tabular-nums">
                                  {arrowTotal}/{QUIVER_MAX_ARROWS}
                                </span>
                              </>
                            ) : (
                              <>
                                <Backpack size={13} className="text-stone-600 mb-0.5" />
                                <span className="text-[9px] text-stone-400 font-medium">
                                  Aljava
                                </span>
                              </>
                            )}
                          </button>
                          {hasQuiver && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                unequipQuiver();
                                showToast('Aljava de Couro removida.');
                              }}
                              className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-stone-900 border border-stone-600 text-stone-300 hover:bg-red-800 hover:text-white flex items-center justify-center cursor-pointer"
                              title="Remover Aljava de Couro"
                            >
                              <X size={8} />
                            </button>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Quiver Arrow Loading Controls */}
                  {isQuiverItem(equippedArmor.quiver || 0) && (
                    <div className="mt-1.5 pt-1.5 border-t border-[#2d2722] flex items-center justify-between gap-2 px-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <img
                          src={getBlockIconUrl(ARROW_ITEM_ID)}
                          alt="Flechas na Aljava"
                          className="w-4 h-4 [image-rendering:pixelated] object-contain shrink-0"
                        />
                        <span className="text-[10px] text-stone-300 truncate tabular-nums">
                          Flechas na Aljava:{' '}
                          <strong className="text-amber-300">
                            {getArrowAmmoCount()}/{QUIVER_MAX_ARROWS}
                          </strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const added = depositArrowsToQuiver(QUIVER_MAX_ARROWS);
                            if (added > 0) {
                              showToast(`${added} flecha(s) colocada(s) na aljava.`);
                            } else if (getArrowAmmoCount() >= QUIVER_MAX_ARROWS) {
                              showToast('A aljava já está cheia (64 flechas).');
                            } else {
                              showToast('Nenhuma flecha no inventário para colocar na aljava.');
                            }
                          }}
                          className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/45 text-[10px] font-semibold text-amber-200 cursor-pointer"
                          title="Colocar flechas do inventário dentro da aljava"
                        >
                          + Colocar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const removed = withdrawArrowsFromQuiver(QUIVER_MAX_ARROWS);
                            if (removed > 0) {
                              showToast(`${removed} flecha(s) retirada(s) da aljava.`);
                            } else {
                              showToast('Aljava vazia ou inventário sem espaço.');
                            }
                          }}
                          className="px-2 py-0.5 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-[10px] font-semibold text-stone-200 cursor-pointer"
                          title="Retirar flechas da aljava para o inventário"
                        >
                          - Retirar
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Support Holsters + Tools Slots (5 paired columns including Bow on Quiver) */}
                <div className="bg-[#131110] border border-[#38312b] rounded-lg p-1.5">
                  <div className="flex items-center justify-between px-1 mb-1 text-[10px] text-stone-400 font-semibold">
                    <span>Suportes & Ferramentas</span>
                    <span>Clique para equipar/empunhar</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {TOOL_SLOT_META.map(({ type, label, holsterLabel, keyHint }) => {
                      const isBowSlot = type === 'bow';
                      const holsterId = isBowSlot ? equippedArmor.quiver || 0 : equippedHolsters[type] || 0;
                      const holster = !isBowSlot && holsterId > 0 ? getHolsterDef(holsterId) : null;
                      const holsterDisplayName = isBowSlot
                        ? 'Aljava de Couro'
                        : holster?.name || holsterLabel;
                      const toolId = equippedTools[type] || 0;
                      const tool = !isBowSlot && toolId > 0 ? getToolDef(toolId) : null;
                      const hasBowInSlot = isBowSlot && isBowItem(toolId);
                      const hasItemInSlot = isBowSlot ? hasBowInSlot : Boolean(tool);
                      const hasHolster = isBowSlot ? isQuiverItem(holsterId) : holsterId > 0;
                      const isEmpunhado = activeToolSlot === type;

                      return (
                        <div key={type} className="flex flex-col gap-1">
                          {/* Holster / Support Slot */}
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => handleHolsterSlotClick(type, holsterLabel)}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                if (hasHolster) {
                                  if (isBowSlot) {
                                    unequipQuiver();
                                  } else {
                                    unequipHolster(type);
                                  }
                                  showToast(`${holsterDisplayName} removido.`);
                                }
                              }}
                              className={`w-full h-6 rounded border flex items-center justify-center gap-1 px-1 transition-colors cursor-pointer ${
                                hasHolster
                                  ? 'bg-[#2a2118] border-amber-600/70 hover:border-amber-400'
                                  : 'bg-[#171413] border-dashed border-stone-700 hover:border-amber-500/50'
                              }`}
                              title={
                                hasHolster
                                  ? `${holsterDisplayName} — Clique ou botão direito para remover`
                                  : `${holsterLabel} (Vazio) — Clique para equipar do inventário`
                              }
                            >
                              {hasHolster ? (
                                <img
                                  src={getBlockIconUrl(holsterId)}
                                  alt={holsterDisplayName}
                                  className="w-4 h-4 [image-rendering:pixelated] object-contain pointer-events-none"
                                />
                              ) : (
                                <span className="text-[8px] text-stone-400 truncate">
                                  {holsterLabel}
                                </span>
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
                                  showToast(`${holsterDisplayName} removido.`);
                                }}
                                className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-stone-900 border border-stone-600 text-stone-300 hover:bg-red-800 hover:text-white flex items-center justify-center cursor-pointer"
                                title={`Remover ${holsterDisplayName}`}
                              >
                                <X size={8} />
                              </button>
                            )}
                          </div>

                          {/* Tool Slot (Gated by Support Holster / Quiver) */}
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => handleToolSlotClick(type, label, holsterLabel)}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                if (toolId > 0) {
                                  unequipTool(type);
                                  showToast(`${isBowSlot ? BOW_BLOCK_DEF.name : tool?.name || label} removido.`);
                                }
                              }}
                              className={`w-full h-8 rounded border flex items-center justify-center gap-0.5 px-1 transition-colors ${
                                !hasHolster
                                  ? 'bg-[#12100f] border-dashed border-stone-800 opacity-50 cursor-not-allowed'
                                  : isEmpunhado
                                  ? 'bg-amber-950/75 border-amber-400 ring-1 ring-amber-400 cursor-pointer'
                                  : hasItemInSlot
                                  ? 'bg-stone-900 border-stone-600 hover:border-amber-400 cursor-pointer'
                                  : 'bg-[#171413] border-dashed border-amber-700/50 hover:border-amber-400 cursor-pointer'
                              }`}
                              title={
                                !hasHolster
                                  ? `Indisponível: equipe ${holsterLabel} acima primeiro`
                                  : hasItemInSlot
                                  ? `${isBowSlot ? BOW_BLOCK_DEF.name : tool?.name || label} (${keyHint}) — Clique para ${
                                      isEmpunhado ? 'guardar' : 'empunhar'
                                    } · Botão dir. para remover`
                                  : `${label} (Vazio) — Clique para equipar do inventário`
                              }
                            >
                              {hasItemInSlot ? (
                                <img
                                  src={getBlockIconUrl(toolId)}
                                  alt={isBowSlot ? BOW_BLOCK_DEF.name : tool?.name || label}
                                  className="w-5 h-5 [image-rendering:pixelated] object-contain pointer-events-none"
                                />
                              ) : !hasHolster ? (
                                <Lock size={10} className="text-stone-500" />
                              ) : (
                                renderEmptyToolIcon(type)
                              )}
                              <span className="text-[8px] text-stone-400 font-mono">{keyHint}</span>
                            </button>
                            {toolId > 0 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  unequipTool(type);
                                  showToast(`${isBowSlot ? BOW_BLOCK_DEF.name : tool?.name || label} removido.`);
                                }}
                                className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-stone-900 border border-stone-600 text-stone-300 hover:bg-red-800 hover:text-white flex items-center justify-center cursor-pointer"
                                title={`Remover ${isBowSlot ? BOW_BLOCK_DEF.name : tool?.name || label}`}
                              >
                                <X size={8} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* BOTTOM RIGHT: REAL CHARACTER STATUS DASHBOARD */}
            <div className="flex-1 flex flex-col bg-[#211d1b] min-h-0 overflow-y-auto p-3 sm:p-3.5 space-y-2.5">
            {/* Summary Row */}
            <div className="bg-[#181513] border border-[#3a332d] rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wider text-stone-400 font-semibold">
                  Estado Atual
                </div>
                <div className="text-stone-100 font-semibold mt-0.5 tabular-nums">
                  {postureLabel} · {isInInferno ? 'Inferno' : 'Superfície'} ·{' '}
                  {gameMode === 'creative' ? 'Criativo' : 'Sobrevivência'}
                </div>
              </div>
              <div className="text-right font-mono text-[11px] text-stone-300 tabular-nums">
                <div>
                  X {Math.round(playerPosition.x)} · Y {displayY} · Z {Math.round(playerPosition.z)}
                </div>
                <div className="text-amber-300 truncate max-w-[190px]">Em mãos: {heldItemName}</div>
              </div>
            </div>

            {/* Vitals & Needs */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-300">
                  Necessidades & Vigor
                </span>
                <span className="text-[10px] text-stone-400">
                  {gameMode === 'creative' ? 'Modo Criativo (sem desgaste)' : 'Simulação Ativa'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <StatusMeter
                  icon={<Heart size={13} className="text-rose-400 shrink-0" />}
                  label="Vida"
                  statusText={
                    playerHealth >= 16 ? 'Saudável' : playerHealth >= 8 ? 'Ferido' : 'Crítico'
                  }
                  valueText={`${playerHealth.toFixed(1)}/${playerMaxHealth}`}
                  percent={(playerHealth / Math.max(1, playerMaxHealth)) * 100}
                  barColor="bg-rose-500"
                />

                <StatusMeter
                  icon={<Drumstick size={13} className="text-amber-400 shrink-0" />}
                  label="Fome"
                  statusText={
                    playerHunger >= 14 ? 'Saciado' : playerHunger >= 6 ? 'Com Fome' : 'Faminto'
                  }
                  valueText={`${Math.round(playerHunger)}/${playerMaxHunger}`}
                  percent={(playerHunger / Math.max(1, playerMaxHunger)) * 100}
                  barColor="bg-amber-500"
                  subText={`Saturação: ${playerSaturation.toFixed(1)}/20`}
                />

                <StatusMeter
                  icon={<Droplets size={13} className="text-sky-400 shrink-0" />}
                  label="Sede"
                  statusText={
                    playerThirst >= 14
                      ? 'Hidratado'
                      : playerThirst >= 6
                      ? 'Com Sede'
                      : 'Desidratado'
                  }
                  valueText={`${playerThirst.toFixed(1)}/${playerMaxThirst}`}
                  percent={(playerThirst / Math.max(1, playerMaxThirst)) * 100}
                  barColor="bg-sky-400"
                  subText="Cantil de Água ou água pura restaura"
                />

                <StatusMeter
                  icon={<Zap size={13} className="text-emerald-400 shrink-0" />}
                  label="Vigor"
                  statusText={
                    gameMode === 'creative'
                      ? 'Ilimitado'
                      : isPlayerStaminaDepleted
                      ? 'Exausto'
                      : playerStamina >= 99
                      ? 'Pronto'
                      : 'Recuperando'
                  }
                  valueText={gameMode === 'creative' ? '∞' : `${Math.round(playerStamina)}%`}
                  percent={gameMode === 'creative' ? 100 : playerStamina}
                  barColor={
                    gameMode === 'creative'
                      ? 'bg-emerald-400'
                      : isPlayerStaminaDepleted
                      ? 'bg-orange-500'
                      : 'bg-cyan-400'
                  }
                  subText={
                    gameMode === 'creative'
                      ? 'Sem gasto ao correr ou esquivar'
                      : 'Corrida & esquiva consomem vigor'
                  }
                />

                <StatusMeter
                  icon={<Gauge size={13} className="text-orange-400 shrink-0" />}
                  label="Cansaço"
                  statusText={fatigueStatus.label}
                  valueText={`${Math.round(playerFatigue)}%`}
                  percent={(playerFatigue / Math.max(1, playerMaxFatigue)) * 100}
                  barColor={fatigueStatus.color}
                  subText="Parado, sentado ou na cama reduz cansaço"
                />

                <StatusMeter
                  icon={<Moon size={13} className="text-indigo-400 shrink-0" />}
                  label="Sono"
                  statusText={sleepStatus.label}
                  valueText={`${Math.round(playerSleep)}%`}
                  percent={(playerSleep / Math.max(1, playerMaxSleep)) * 100}
                  barColor={sleepStatus.color}
                  subText="Sente-se em camas ou tendas para repousar"
                />

                <StatusMeter
                  icon={<Wind size={13} className="text-cyan-300 shrink-0" />}
                  label="Oxigênio"
                  statusText={isUnderwater ? 'Submerso' : 'Ar Livre'}
                  valueText={`${Math.round(playerAir)}/${playerMaxAir}`}
                  percent={(playerAir / Math.max(1, playerMaxAir)) * 100}
                  barColor="bg-sky-300"
                />

                <StatusMeter
                  icon={<Thermometer size={13} className={`shrink-0 ${thermalStatus.text}`} />}
                  label="Temperatura"
                  statusText={thermalStatus.label}
                  valueText={`${playerAmbientTempCelsius.toFixed(1)} °C`}
                  percent={playerTemperature * 100}
                  barColor={thermalStatus.color}
                  subText={
                    armorStats.thermalInsulation > 0
                      ? `Isolamento da armadura: +${(armorStats.thermalInsulation * 25).toFixed(1)} °C`
                      : 'Sem isolamento térmico equipado'
                  }
                />
              </div>
            </div>

            {/* Defense, Combat & Tool Readiness */}
            <div className="space-y-1.5">
              <div className="px-0.5 text-[11px] font-bold uppercase tracking-wider text-stone-300">
                Defesa, Combate & Ferramenta
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="bg-[#181513] border border-[#3a332d] rounded-lg px-2.5 py-2">
                  <div className="flex items-center gap-1.5 text-[11px] text-stone-400">
                    <Shield size={12} className="text-amber-400" />
                    <span>Defesa Total</span>
                  </div>
                  <div className="text-sm font-bold font-mono text-stone-100 mt-1 tabular-nums">
                    {armorStats.totalDefense} / {armorStats.maxDefense}
                  </div>
                  <div className="text-[10px] text-stone-400 tabular-nums">
                    Mitigação: {armorStats.damageReductionPct}%
                  </div>
                </div>

                <div className="bg-[#181513] border border-[#3a332d] rounded-lg px-2.5 py-2">
                  <div className="flex items-center gap-1.5 text-[11px] text-stone-400">
                    <Swords size={12} className="text-rose-400" />
                    <span>Poder de Ataque</span>
                  </div>
                  <div className="text-sm font-bold font-mono text-stone-100 mt-1 tabular-nums">
                    {attackInfo.damage} dano
                  </div>
                  <div className="text-[10px] text-stone-400 truncate">
                    {attackInfo.usedSword ? attackInfo.usedSword.name : 'Mão Livre (Base 2)'}
                  </div>
                </div>

                <div className="bg-[#181513] border border-[#3a332d] rounded-lg px-2.5 py-2">
                  <div className="flex items-center gap-1.5 text-[11px] text-stone-400">
                    <Pickaxe size={12} className="text-sky-400" />
                    <span>Ferramenta Ativa</span>
                  </div>
                  <div className="text-sm font-bold font-mono text-stone-100 mt-1 tabular-nums">
                    {activeToolObj ? `${activeToolObj.miningSpeed}x veloc.` : '1.0x padrão'}
                  </div>
                  <div className="text-[10px] text-stone-400 truncate">
                    {activeToolObj
                      ? `${activeToolObj.name}`
                      : 'Empunhe com Z / X / H / V'}
                  </div>
                </div>
              </div>
            </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-[#161311] border-t border-[#4a423b] px-3 sm:px-4 py-1.5 flex items-center justify-between text-[10px] text-stone-400 flex-shrink-0">
          <span className="truncate">
            Arraste o modelo 3D para inspecionar armadura e equipamentos. Clique nos slots para equipar ou remover.
          </span>
          <div className="font-mono text-stone-500 hidden sm:flex items-center gap-2 shrink-0">
            <span>
              Status:{' '}
              <kbd className="bg-stone-800 px-1 py-0.5 rounded border border-stone-700 text-stone-300">
                I
              </kbd>{' '}
              /{' '}
              <kbd className="bg-stone-800 px-1 py-0.5 rounded border border-stone-700 text-stone-300">
                Tab
              </kbd>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
