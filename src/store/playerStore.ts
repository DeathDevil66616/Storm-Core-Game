import { create } from 'zustand';
import {
  BOTTOM_CATALOG,
  COAT_CATALOG,
  DEFAULT_CHARACTER_APPEARANCE,
  SHIRT_CATALOG,
  SHOE_CATALOG,
} from '../character/CharacterCustomizationTypes';
import { findSafeWorldSpawnPoint } from '../world/terrainGeography';
import { SoundEngine } from '../audio/SoundEngine';
import { getArmorDefenseStats } from '../world/ArmorRegistry';
import { useSettingsStore } from './settingsStore';
import { useInputStore } from './inputStore';
import { useInventoryStore } from './inventoryStore';
import type { PlayerState } from './types';

let persistPlayerPosHook: ((pos: { x: number; y: number; z: number }) => void) | null = null;
let resolveRespawnPosHook: (() => { x: number; y: number; z: number }) | null = null;

export function registerPlayerCrossDomainHooks(hooks: {
  persistPlayerPos?: (pos: { x: number; y: number; z: number }) => void;
  resolveRespawnPos?: () => { x: number; y: number; z: number };
}): void {
  if (hooks.persistPlayerPos) persistPlayerPosHook = hooks.persistPlayerPos;
  if (hooks.resolveRespawnPos) resolveRespawnPosHook = hooks.resolveRespawnPos;
}

const CHARACTER_APPEARANCE_STORAGE_KEY = 'storm_core_character_appearance_v1';

function loadSavedCharacterAppearance() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(CHARACTER_APPEARANCE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const hasShirt = SHIRT_CATALOG.some((s) => s.id === parsed.shirtStyle);
          const hasCoat = COAT_CATALOG.some((c) => c.id === parsed.coatStyle);
          const hasBottom = BOTTOM_CATALOG.some((b) => b.id === parsed.bottomStyle);
          const hasShoe = SHOE_CATALOG.some((s) => s.id === parsed.shoeStyle);

          return {
            ...DEFAULT_CHARACTER_APPEARANCE,
            ...parsed,
            shirtStyle: hasShirt ? parsed.shirtStyle : DEFAULT_CHARACTER_APPEARANCE.shirtStyle,
            shirtColorHex: hasShirt && parsed.shirtColorHex ? parsed.shirtColorHex : DEFAULT_CHARACTER_APPEARANCE.shirtColorHex,
            shirtSecondaryHex: hasShirt && parsed.shirtSecondaryHex ? parsed.shirtSecondaryHex : DEFAULT_CHARACTER_APPEARANCE.shirtSecondaryHex,
            coatStyle: hasCoat ? parsed.coatStyle : DEFAULT_CHARACTER_APPEARANCE.coatStyle,
            coatColorHex: hasCoat && parsed.coatColorHex ? parsed.coatColorHex : DEFAULT_CHARACTER_APPEARANCE.coatColorHex,
            coatSecondaryHex: hasCoat && parsed.coatSecondaryHex ? parsed.coatSecondaryHex : DEFAULT_CHARACTER_APPEARANCE.coatSecondaryHex,
            bottomStyle: hasBottom ? parsed.bottomStyle : DEFAULT_CHARACTER_APPEARANCE.bottomStyle,
            bottomColorHex: hasBottom && parsed.bottomColorHex ? parsed.bottomColorHex : DEFAULT_CHARACTER_APPEARANCE.bottomColorHex,
            bottomSecondaryHex: hasBottom && parsed.bottomSecondaryHex ? parsed.bottomSecondaryHex : DEFAULT_CHARACTER_APPEARANCE.bottomSecondaryHex,
            shoeStyle: hasShoe ? parsed.shoeStyle : DEFAULT_CHARACTER_APPEARANCE.shoeStyle,
            shoeColorHex: hasShoe && parsed.shoeColorHex ? parsed.shoeColorHex : DEFAULT_CHARACTER_APPEARANCE.shoeColorHex,
            shoeSoleHex: hasShoe && parsed.shoeSoleHex ? parsed.shoeSoleHex : DEFAULT_CHARACTER_APPEARANCE.shoeSoleHex,
            headwear: 'none' as const,
            accessories: [] as string[],
          };
        }
      }
    }
  } catch {
    // Ignore storage parse/access errors
  }
  return DEFAULT_CHARACTER_APPEARANCE;
}

function saveCharacterAppearanceToStorage(appearance: typeof DEFAULT_CHARACTER_APPEARANCE) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CHARACTER_APPEARANCE_STORAGE_KEY, JSON.stringify(appearance));
    }
  } catch {
    // Ignore storage quota/access errors
  }
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  playerPosition: { x: 0, y: 0, z: 0 },
  setPlayerPosition: (pos) => set({ playerPosition: pos }),
  savePlayerPosition: (pos) => {
    if (
      isNaN(pos.x) ||
      isNaN(pos.y) ||
      isNaN(pos.z) ||
      !isFinite(pos.x) ||
      !isFinite(pos.y) ||
      !isFinite(pos.z)
    ) {
      return;
    }
    const cleanPos = {
      x: Math.round(pos.x * 100) / 100,
      y: Math.round(pos.y * 100) / 100,
      z: Math.round(pos.z * 100) / 100,
    };
    if (persistPlayerPosHook) {
      persistPlayerPosHook(cleanPos);
    }
  },

  playerYaw: Math.PI,
  setPlayerYaw: (yaw) => set({ playerYaw: yaw }),

  playerChunk: { cx: 0, cz: 0 },
  setPlayerChunk: (cx, cz) => set({ playerChunk: { cx, cz } }),

  teleportTarget: null,
  teleportTo: (x, y, z) => {
    if (isNaN(x) || isNaN(y) || isNaN(z) || !isFinite(x) || !isFinite(y) || !isFinite(z)) {
      return;
    }
    const cleanPos = {
      x: Math.round(x * 100) / 100,
      y: Math.round(y * 100) / 100,
      z: Math.round(z * 100) / 100,
    };
    const target = { x: cleanPos.x, y: cleanPos.y, z: cleanPos.z, timestamp: Date.now() };
    const newCx = Math.floor(cleanPos.x / 64);
    const newCz = Math.floor(cleanPos.z / 64);
    if (persistPlayerPosHook) {
      persistPlayerPosHook(cleanPos);
    }
    set({
      teleportTarget: target,
      playerPosition: cleanPos,
      playerChunk: { cx: newCx, cz: newCz },
    });
  },

  playerHealth: 20,
  playerMaxHealth: 20,
  playerHunger: 20,
  playerMaxHunger: 20,
  playerSaturation: 5,
  playerThirst: 20,
  playerMaxThirst: 20,
  playerFatigue: 0,
  playerMaxFatigue: 100,
  playerSleep: 100,
  playerMaxSleep: 100,
  playerTemperature: 0.48,
  playerAmbientTempCelsius: 22.0,
  playerAir: 20,
  playerMaxAir: 20,
  playerStamina: 100,
  playerMaxStamina: 100,
  isPlayerStaminaDepleted: false,
  isPlayerDead: false,
  lastDamageTime: 0,
  lastDamageCause: '',

  setPlayerHealth: (hp) =>
    set((state) => {
      const clamped = Math.max(0, Math.min(state.playerMaxHealth, hp));
      return {
        playerHealth: clamped,
        isPlayerDead: clamped <= 0,
      };
    }),

  setPlayerHunger: (hunger, saturation) =>
    set((state) => ({
      playerHunger: Math.max(0, Math.min(state.playerMaxHunger, hunger)),
      playerSaturation:
        saturation !== undefined ? Math.max(0, Math.min(20, saturation)) : state.playerSaturation,
    })),

  setPlayerThirst: (thirst) =>
    set((state) => ({
      playerThirst: Math.max(0, Math.min(state.playerMaxThirst, thirst)),
    })),

  drinkPlayer: (amount) =>
    set((state) => {
      if (state.isPlayerDead || amount <= 0) return {};
      return {
        playerThirst: Math.min(
          state.playerMaxThirst,
          Math.round((state.playerThirst + amount) * 10) / 10
        ),
      };
    }),

  setPlayerFatigue: (fatigue) =>
    set((state) => ({
      playerFatigue: Math.max(0, Math.min(state.playerMaxFatigue, fatigue)),
    })),

  addPlayerFatigue: (amount) =>
    set((state) => {
      if (state.isPlayerDead || useSettingsStore.getState().gameMode !== 'survival') return {};
      return {
        playerFatigue: Math.max(
          0,
          Math.min(state.playerMaxFatigue, state.playerFatigue + amount)
        ),
      };
    }),

  setPlayerSleep: (sleep) =>
    set((state) => ({
      playerSleep: Math.max(0, Math.min(state.playerMaxSleep, sleep)),
    })),

  restPlayer: (sleepAmount, fatigueRelief = 0) =>
    set((state) => {
      if (state.isPlayerDead) return {};
      return {
        playerSleep: Math.max(0, Math.min(state.playerMaxSleep, state.playerSleep + sleepAmount)),
        playerFatigue: Math.max(
          0,
          Math.min(state.playerMaxFatigue, state.playerFatigue - fatigueRelief)
        ),
      };
    }),

  setPlayerTemperature: (tempNorm, tempCelsius) =>
    set({
      playerTemperature: Math.max(0, Math.min(1, isNaN(tempNorm) ? 0.48 : tempNorm)),
      ...(tempCelsius !== undefined && !isNaN(tempCelsius)
        ? { playerAmbientTempCelsius: Math.round(tempCelsius * 10) / 10 }
        : {}),
    }),

  setPlayerAir: (air) =>
    set((state) => ({
      playerAir: Math.max(0, Math.min(state.playerMaxAir, air)),
    })),

  setPlayerStamina: (stamina, depleted) =>
    set((state) => ({
      playerStamina: Math.max(0, Math.min(state.playerMaxStamina, stamina)),
      isPlayerStaminaDepleted: depleted,
    })),

  damagePlayer: (amount, cause = 'Dano ambiental') =>
    set((state) => {
      const gameMode = useSettingsStore.getState().gameMode;
      if (gameMode === 'creative' || state.isPlayerDead || amount <= 0) return {};
      const now = Date.now();
      if (now - state.lastDamageTime < 350 && cause !== 'Queda fatal' && cause !== 'Explosão') {
        return {};
      }
      const bypassesArmor =
        cause === 'Inanição' || cause === 'Desidratação' || cause === 'Afogamento';
      const armorStats = bypassesArmor
        ? null
        : getArmorDefenseStats(useInventoryStore.getState().equippedArmor);
      const mitigatedAmount =
        armorStats && armorStats.damageReductionPct > 0
          ? Math.max(0.2, amount * (1 - armorStats.damageReductionPct / 100))
          : amount;
      const nextHp = Math.max(0, Math.round((state.playerHealth - mitigatedAmount) * 10) / 10);
      const dmgType =
        cause.toLowerCase().includes('queda')
          ? 'fall'
          : cause.toLowerCase().includes('fogo') || cause.toLowerCase().includes('lava')
          ? 'fire'
          : cause.toLowerCase().includes('afog')
          ? 'drown'
          : 'hit';
      SoundEngine.playPlayerDamageSound(dmgType);
      return {
        playerHealth: nextHp,
        isPlayerDead: nextHp <= 0,
        lastDamageTime: now,
        lastDamageCause: cause,
      };
    }),

  healPlayer: (amount) =>
    set((state) => {
      if (state.isPlayerDead || amount <= 0) return {};
      return {
        playerHealth: Math.min(
          state.playerMaxHealth,
          Math.round((state.playerHealth + amount) * 10) / 10
        ),
      };
    }),

  feedPlayer: (hungerAmount, saturationAmount = 2) =>
    set((state) => {
      if (state.isPlayerDead) return {};
      return {
        playerHunger: Math.min(state.playerMaxHunger, state.playerHunger + hungerAmount),
        playerSaturation: Math.min(20, state.playerSaturation + saturationAmount),
      };
    }),

  respawnPlayer: () => {
    const spawnPos = resolveRespawnPosHook ? resolveRespawnPosHook() : findSafeWorldSpawnPoint();
    const target = { x: spawnPos.x, y: spawnPos.y + 1.5, z: spawnPos.z, timestamp: Date.now() };
    useInputStore.setState({ actionBreak: false, actionPlace: false });
    set({
      playerHealth: 20,
      playerHunger: 20,
      playerSaturation: 5,
      playerThirst: 20,
      playerFatigue: 0,
      playerSleep: 100,
      playerAir: 20,
      playerStamina: 100,
      isPlayerStaminaDepleted: false,
      isPlayerDead: false,
      lastDamageCause: '',
      teleportTarget: target,
      playerPosition: { x: target.x, y: target.y, z: target.z },
      miningProgress: 0,
      miningTarget: null,
    });
  },

  miningProgress: 0,
  miningTarget: null,
  setMiningState: (progress, target) => set({ miningProgress: progress, miningTarget: target }),

  cameraMode: '1st',
  shoulderSide: 'right',
  shoulderDistance: 2.5,
  setCameraMode: (mode) => set({ cameraMode: mode }),
  toggleShoulderSide: () =>
    set((state) => ({ shoulderSide: state.shoulderSide === 'right' ? 'left' : 'right' })),
  setShoulderDistance: (distance) =>
    set({ shoulderDistance: Math.max(1.2, Math.min(5.0, distance)) }),
  cycleCameraMode: () =>
    set((state) => ({
      cameraMode:
        state.cameraMode === '1st' ? '3rd' : state.cameraMode === '3rd' ? '2nd' : '1st',
    })),

  isFlying: false,
  toggleFlight: () =>
    set((state) => {
      const gameMode = useSettingsStore.getState().gameMode;
      if (gameMode === 'survival') return { isFlying: false };
      const nextFlying = !state.isFlying;
      if (nextFlying) {
        useInputStore.getState().setCrouchToggled(false);
      }
      return { isFlying: nextFlying };
    }),
  lastJumpTime: 0,

  isUnderwater: false,
  setIsUnderwater: (val) => set({ isUnderwater: val }),
  isInWater: false,
  setIsInWater: (val) => set({ isInWater: val }),

  characterAppearance: loadSavedCharacterAppearance(),
  setCharacterAppearance: (app) =>
    set((state) => {
      const next = { ...state.characterAppearance, ...app };
      saveCharacterAppearanceToStorage(next);
      return {
        characterAppearance: next,
      };
    }),

  lookedAtBlock: null,
  setLookedAtBlock: (info) => set({ lookedAtBlock: info }),

  lookedAtAnimal: null,
  setLookedAtAnimal: (animal) => set({ lookedAtAnimal: animal }),
  lastAnimalHitTime: 0,
  recordAnimalHit: () => set({ lastAnimalHitTime: Date.now() }),
  mountedHorseId: null,
  setMountedHorseId: (id) => set({ mountedHorseId: id }),
  seatedFurniture: null,
  setSeatedFurniture: (seat) => set({ seatedFurniture: seat }),
  sitOnFurniture: (seat) => set({ seatedFurniture: seat }),
  standUpFromFurniture: () => set({ seatedFurniture: null }),
}));
