import type { BlockDef } from '../world/BlockRegistry';
import type { WorldSettings } from '../world/WorldSettings';
import type { ImmutableWorldBlueprint } from '../world/WorldPersistenceManager';
import type { ShadowQualityPresetId } from '../world/shaders/types';
import type { ExecutionProfileId } from '../utils/AdaptivePerformanceManager';
import type { CharacterAppearanceConfig } from '../character/CharacterCustomizationTypes';
import type {
  DedicatedToolSlot,
  EquippedToolsState,
  EquippedHolstersState,
  ToolType,
} from '../world/ToolRegistry';
import type { ArmorSlot, EquippedArmorState } from '../world/ArmorRegistry';

export type GameScreenState =
  | 'menu'
  | 'world_select'
  | 'playing'
  | 'storm_core_creator'
  | 'storm_animation_studio'
  | 'character_creator';

export interface World {
  id: string;
  name: string;
  seed: number;
  createdAt: number;
  modifiedBlocks: Record<string, number>;
  floraClusters?: Record<string, [number, number, number, number]>;
  playerPos?: { x: number; y: number; z: number };
  playerYaw?: number;
  hotbarSlots?: number[];
  hotbarCounts?: number[];
  inventorySlots?: number[];
  inventoryCounts?: number[];
  playerHealth?: number;
  playerHunger?: number;
  playerSaturation?: number;
  playerThirst?: number;
  playerFatigue?: number;
  playerSleep?: number;
  selectedSlotIndex?: number;
  equippedTools?: EquippedToolsState;
  equippedHolsters?: EquippedHolstersState;
  equippedArmor?: EquippedArmorState;
  activeToolSlot?: 'hotbar' | DedicatedToolSlot;
  lastSavedAt?: number;
  settings: WorldSettings;
  immutableBlueprint?: ImmutableWorldBlueprint;
}

export interface DroppedItemEntity {
  id: string;
  blockId: number;
  count: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  vRotX: number;
  vRotY: number;
  vRotZ: number;
  createdAt: number;
  pickupDelayMs: number;
  onGround: boolean;
}

export interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  type: 'info' | 'error' | 'success' | 'system' | 'player';
  time: string;
  teleportAction?: {
    x: number;
    y: number;
    z: number;
    biomeName?: string;
    fogHex?: string;
  };
}

export interface LookedAtBlockInfo {
  blockId: number;
  x: number;
  y: number;
  z: number;
  face: string;
  distance: number;
}

export interface LookedAtAnimalInfo {
  id: string;
  name: string;
  label?: string;
  kind: 'horse' | 'cattle' | 'poultry' | 'bird' | 'npc';
  role?: string;
  distance: number;
  health: number;
  maxHealth: number;
  isTamed?: boolean;
  trust?: number;
  maxTrust?: number;
  personalityName?: string;
  personalityBadgeColor?: string;
  scientificName?: string;
  affinity?: number;
}

export interface SeatedFurnitureState {
  x: number;
  y: number;
  z: number;
  blockId: number;
  seatHeight?: number;
  yaw?: number;
}

export interface WardrobeModalTarget {
  x: number;
  y: number;
  z: number;
  blockId?: number;
}

export interface NavigationState {
  gameState: GameScreenState;
  setGameState: (state: GameScreenState) => void;
  isFullscreen: boolean;
  setFullscreen: (val: boolean) => void;
  toggleFullscreen: () => void;
  isInventoryOpen: boolean;
  setInventoryOpen: (open: boolean) => void;
  isCharacterStatusOpen: boolean;
  setCharacterStatusOpen: (open: boolean) => void;
  toggleCharacterStatus: () => void;
  isSettingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  isChatOpen: boolean;
  setChatOpen: (open: boolean) => void;
  isWorldSettingsOpen: boolean;
  setWorldSettingsOpen: (open: boolean) => void;
  isCharacterCreatorOpen: boolean;
  setCharacterCreatorOpen: (open: boolean) => void;
  activeWardrobeModal: WardrobeModalTarget | null;
  setActiveWardrobeModal: (modal: WardrobeModalTarget | null) => void;
  openWardrobeModal: (x: number, y: number, z: number, blockId?: number) => void;
  closeWardrobeModal: () => void;
  activeNpcModalId: string | null;
  setActiveNpcModalId: (id: string | null) => void;
}

export interface ChatState {
  chatMessages: ChatMessage[];
  addChatMessage: (msg: {
    text: string;
    sender?: string;
    type?: 'info' | 'error' | 'success' | 'system' | 'player';
    teleportAction?: { x: number; y: number; z: number; biomeName?: string; fogHex?: string };
  }) => void;
  clearChat: () => void;
}

export type SprintTier = 'walk' | 'run' | 'fast';

export interface InputState {
  keys: Record<string, boolean>;
  setKey: (code: string, pressed: boolean) => void;
  joystickMove: { x: number; y: number };
  setJoystickMove: (pos: { x: number; y: number }) => void;
  lookDelta: { x: number; y: number };
  addLookDelta: (delta: { x: number; y: number }) => void;
  resetLookDelta: () => void;
  holdingJump: boolean;
  setHoldingJump: (val: boolean) => void;
  holdingCrouch: boolean;
  setHoldingCrouch: (val: boolean) => void;
  crouchToggled: boolean;
  setCrouchToggled: (val: boolean) => void;
  toggleCrouch: () => void;
  proneToggled: boolean;
  setProneToggled: (val: boolean) => void;
  toggleProne: () => void;
  holdingSprint: boolean;
  holdingSprintTier: SprintTier;
  setHoldingSprint: (val: boolean, tier?: SprintTier) => void;
  sprintToggled: boolean;
  sprintTier: SprintTier;
  lastSprintPressTime: number;
  setSprintToggled: (val: boolean) => void;
  setSprintTier: (tier: SprintTier) => void;
  toggleSprint: () => void;
  holdingBlock: boolean;
  setHoldingBlock: (val: boolean) => void;
  holdingBowDraw: boolean;
  setHoldingBowDraw: (val: boolean) => void;
  bowPressCount: number;
  bowCancelRequested: number;
  triggerCancelBowDraw: () => void;
  actionJump: boolean;
  actionJumpAt: number;
  triggerJump: () => void;
  consumeJump: () => void;
  actionBreak: boolean;
  triggerBreak: () => void;
  consumeBreak: () => void;
  actionPlace: boolean;
  triggerPlace: () => void;
  consumePlace: () => void;
  actionDismountHorse: boolean;
  consumeDismountHorse: () => void;
  actionTameHorse: boolean;
  consumeTameHorse: () => void;
  actionMountHorse: boolean;
  consumeMountHorse: () => void;
  actionAttackAnimal: boolean;
  consumeAttackAnimal: () => void;
  actionTameOrMountHorse: boolean;
  triggerTameOrMountHorse: () => void;
  consumeTameOrMountHorse: () => void;
  actionDodge: boolean;
  triggerDodge: () => void;
  consumeDodge: () => void;
  actionRoll: boolean;
  triggerRoll: () => void;
  consumeRoll: () => void;
  actionKick: boolean;
  triggerKick: () => void;
  consumeKick: () => void;
  actionDive: boolean;
  triggerDive: () => void;
  consumeDive: () => void;
  actionWallKnock: boolean;
  triggerWallKnock: () => void;
  consumeWallKnock: () => void;
  actionThrowDecoy: boolean;
  triggerThrowDecoy: () => void;
  consumeThrowDecoy: () => void;
  actionHoldUp: boolean;
  triggerHoldUp: () => void;
  consumeHoldUp: () => void;
  triggerAttackAnimal: (animalId?: string) => void;
  triggerTameHorse: (horseId?: string) => void;
  triggerMountHorse: (horseId?: string) => void;
  triggerDismountHorse: () => void;
  clearGameplayInputs: () => void;
}

export interface SettingsState {
  gameMode: 'creative' | 'survival';
  setGameMode: (mode: 'creative' | 'survival') => void;
  blockDropsEnabled: boolean;
  setBlockDropsEnabled: (enabled: boolean) => void;
  renderDistance: number;
  setRenderDistance: (dist: number) => void;
  horizonDistance: number;
  setHorizonDistance: (dist: number) => void;
  distantVegetationDensity: number;
  setDistantVegetationDensity: (density: number) => void;
  greedyMeshingEnabled: boolean;
  setGreedyMeshingEnabled: (enabled: boolean) => void;
  lodDistanceFactor: number;
  setLodDistanceFactor: (factor: number) => void;
  distanceFogEnabled: boolean;
  setDistanceFogEnabled: (enabled: boolean) => void;
  distanceFogIntensity: number;
  setDistanceFogIntensity: (intensity: number) => void;
  volumetricCloudsEnabled: boolean;
  setVolumetricCloudsEnabled: (enabled: boolean) => void;
  volumetricCloudsQuality: 'fast' | 'realistic' | 'ultra';
  setVolumetricCloudsQuality: (quality: 'fast' | 'realistic' | 'ultra') => void;
  volumetricCloudsDensity: number;
  setVolumetricCloudsDensity: (density: number) => void;
  volumetricCloudsAltitude: number;
  setVolumetricCloudsAltitude: (altitude: number) => void;
  volumetricCloudsThickness: number;
  setVolumetricCloudsThickness: (thickness: number) => void;
  volumetricCloudsCoverage: number;
  setVolumetricCloudsCoverage: (coverage: number) => void;
  volumetricCloudsSpeed: number;
  setVolumetricCloudsSpeed: (speed: number) => void;
  volumetricCloudsPreset: 'few_clouds' | 'many_clouds' | 'overcast_dry' | 'overcast_rainy';
  setVolumetricCloudsPreset: (preset: 'few_clouds' | 'many_clouds' | 'overcast_dry' | 'overcast_rainy') => void;
  volumetricCloudsAutoTransition: boolean;
  setVolumetricCloudsAutoTransition: (enabled: boolean) => void;
  realisticFog3DEnabled: boolean;
  setRealisticFog3DEnabled: (enabled: boolean) => void;
  realisticFog3DDensity: number;
  setRealisticFog3DDensity: (density: number) => void;
  realisticFog3DHeightBase: number;
  setRealisticFog3DHeightBase: (height: number) => void;
  realisticFog3DFalloff: number;
  setRealisticFog3DFalloff: (falloff: number) => void;
  realisticFog3DSunScattering: boolean;
  setRealisticFog3DSunScattering: (enabled: boolean) => void;
  realisticFog3DGroundMist: boolean;
  setRealisticFog3DGroundMist: (enabled: boolean) => void;
  shadowsEnabled: boolean;
  shadowQuality: ShadowQualityPresetId;
  shadowIntensity: number;
  setShadowsEnabled: (enabled: boolean) => void;
  setShadowQuality: (quality: ShadowQualityPresetId) => void;
  setShadowIntensity: (intensity: number) => void;
  foliageMovementEnabled: boolean;
  setFoliageMovementEnabled: (enabled: boolean) => void;
  waterMovementEnabled: boolean;
  setWaterMovementEnabled: (enabled: boolean) => void;
  antiAliasingEnabled: boolean;
  setAntiAliasingEnabled: (enabled: boolean) => void;
  antiAliasingLevel: number;
  setAntiAliasingLevel: (level: number) => void;
  textureResolution: 16 | 32 | 64;
  setTextureResolution: (res: 16 | 32 | 64) => void;
  executionProfile: ExecutionProfileId;
  setExecutionProfile: (profile: ExecutionProfileId) => void;
  adaptiveQualityEnabled: boolean;
  setAdaptiveQualityEnabled: (enabled: boolean) => void;
  vegetationEnabled: boolean;
  setVegetationEnabled: (enabled: boolean) => void;
  grassDensity: number;
  setGrassDensity: (density: number) => void;
  maxEntities: number;
  setMaxEntities: (n: number) => void;
  showDebugOverlay: boolean;
  setShowDebugOverlay: (show: boolean) => void;
  toggleDebugOverlay: () => void;
  showCoordinatesHud: boolean;
  setShowCoordinatesHud: (show: boolean) => void;
  toggleCoordinatesHud: () => void;
  showCompassHud: boolean;
  setShowCompassHud: (show: boolean) => void;
  showThermometerHud: boolean;
  setShowThermometerHud: (show: boolean) => void;
  showWailaHud: boolean;
  setShowWailaHud: (show: boolean) => void;
  toggleWailaHud: () => void;
  showCrosshair: boolean;
  setShowCrosshair: (show: boolean) => void;
  showHotbar: boolean;
  setShowHotbar: (show: boolean) => void;
  showTouchControls: boolean;
  setShowTouchControls: (show: boolean) => void;
  showTopControls: boolean;
  setShowTopControls: (show: boolean) => void;
}

export interface InventoryState {
  selectedBlock: number;
  setSelectedBlock: (block: number | string) => void;
  hotbarSlots: number[];
  hotbarCounts: number[];
  inventorySlots: number[];
  inventoryCounts: number[];
  selectedSlotIndex: number;
  setSelectedSlotIndex: (index: number) => void;
  assignBlockToActiveSlot: (block: number | string) => void;
  setInventorySlot: (index: number, blockId: number, count?: number) => void;
  setHotbarSlot: (index: number, blockId: number, count?: number) => void;
  addItemStackToInventory: (blockId: number, count?: number) => boolean;
  consumeActiveHotbarItem: (amount?: number) => boolean;
  dropActiveHotbarItem: (dropAll?: boolean) => void;
  swapSlots: (
    sourceType: 'inventory' | 'hotbar',
    sourceIndex: number,
    destType: 'inventory' | 'hotbar',
    destIndex: number
  ) => void;
  quickMoveSlot: (fromType: 'inventory' | 'hotbar', fromIndex: number) => void;
  quickAddBlockToPlayer: (blockId: number) => void;
  clearAllPlayerSlots: () => void;
  fillStarterCreativeLoadout: () => void;
  giveBlock: (identifier: string, count?: number) => { success: boolean; blockDef?: BlockDef; message: string };
  equippedTools: EquippedToolsState;
  equippedHolsters: EquippedHolstersState;
  equippedArmor: EquippedArmorState;
  activeToolSlot: 'hotbar' | DedicatedToolSlot;
  setEquippedTool: (slot: DedicatedToolSlot, blockId: number) => void;
  unequipTool: (slot: DedicatedToolSlot) => void;
  setEquippedHolster: (slot: ToolType, blockId: number) => void;
  unequipHolster: (slot: ToolType) => void;
  setEquippedArmor: (slot: ArmorSlot, blockId: number) => void;
  unequipArmor: (slot: ArmorSlot) => void;
  setEquippedShield: (blockId: number) => void;
  unequipShield: () => void;
  setEquippedQuiver: (blockId: number) => void;
  unequipQuiver: () => void;
  depositArrowsToQuiver: (amount?: number) => number;
  withdrawArrowsFromQuiver: (amount?: number) => number;
  setQuiverArrows: (count: number) => void;
  getArrowAmmoCount: () => number;
  consumeArrowAmmo: (amount?: number) => boolean;
  setActiveToolSlot: (slot: 'hotbar' | DedicatedToolSlot) => void;
  autoEquipBestTools: () => void;
  autoEquipBestGear: () => void;
  swordUnsheatheTrigger: number;
  triggerSwordUnsheathe: () => void;
  droppedItems: DroppedItemEntity[];
  spawnDroppedItem: (
    blockId: number,
    count: number,
    x: number,
    y: number,
    z: number,
    velocity?: { vx: number; vy: number; vz: number },
    pickupDelayMs?: number
  ) => void;
  removeDroppedItem: (id: string) => void;
  clearDroppedItems: () => void;
}

export interface PlayerState {
  playerPosition: { x: number; y: number; z: number };
  setPlayerPosition: (pos: { x: number; y: number; z: number }) => void;
  savePlayerPosition: (pos: { x: number; y: number; z: number }) => void;
  playerYaw: number;
  setPlayerYaw: (yaw: number) => void;
  playerChunk: { cx: number; cz: number };
  setPlayerChunk: (cx: number, cz: number) => void;
  teleportTarget: { x: number; y: number; z: number; timestamp: number } | null;
  teleportTo: (x: number, y: number, z: number) => void;
  playerHealth: number;
  playerMaxHealth: number;
  playerHunger: number;
  playerMaxHunger: number;
  playerSaturation: number;
  playerThirst: number;
  playerMaxThirst: number;
  playerFatigue: number;
  playerMaxFatigue: number;
  playerSleep: number;
  playerMaxSleep: number;
  playerTemperature: number;
  playerAmbientTempCelsius: number;
  playerAir: number;
  playerMaxAir: number;
  playerStamina: number;
  playerMaxStamina: number;
  isPlayerStaminaDepleted: boolean;
  isPlayerDead: boolean;
  lastDamageTime: number;
  lastDamageCause: string;
  setPlayerHealth: (hp: number) => void;
  setPlayerHunger: (hunger: number, saturation?: number) => void;
  setPlayerThirst: (thirst: number) => void;
  drinkPlayer: (amount: number) => void;
  setPlayerFatigue: (fatigue: number) => void;
  addPlayerFatigue: (amount: number) => void;
  setPlayerSleep: (sleep: number) => void;
  restPlayer: (sleepAmount: number, fatigueRelief?: number) => void;
  setPlayerTemperature: (tempNorm: number, tempCelsius?: number) => void;
  setPlayerAir: (air: number) => void;
  setPlayerStamina: (stamina: number, depleted: boolean) => void;
  damagePlayer: (amount: number, cause?: string) => void;
  healPlayer: (amount: number) => void;
  feedPlayer: (hungerAmount: number, saturationAmount?: number) => void;
  respawnPlayer: () => void;
  miningProgress: number;
  miningTarget: { x: number; y: number; z: number; blockId: number } | null;
  setMiningState: (progress: number, target: { x: number; y: number; z: number; blockId: number } | null) => void;
  cameraMode: '1st' | '3rd' | '2nd';
  shoulderSide: 'right' | 'left';
  shoulderDistance: number;
  setCameraMode: (mode: '1st' | '3rd' | '2nd') => void;
  toggleShoulderSide: () => void;
  setShoulderDistance: (distance: number) => void;
  cycleCameraMode: () => void;
  isFlying: boolean;
  toggleFlight: () => void;
  lastJumpTime: number;
  isUnderwater: boolean;
  setIsUnderwater: (val: boolean) => void;
  isInWater: boolean;
  setIsInWater: (val: boolean) => void;
  characterAppearance: CharacterAppearanceConfig;
  setCharacterAppearance: (app: Partial<CharacterAppearanceConfig>) => void;
  lookedAtBlock: LookedAtBlockInfo | null;
  setLookedAtBlock: (info: LookedAtBlockInfo | null) => void;
  lookedAtAnimal: LookedAtAnimalInfo | null;
  setLookedAtAnimal: (animal: any) => void;
  lastAnimalHitTime: number;
  recordAnimalHit: () => void;
  mountedHorseId: string | null;
  setMountedHorseId: (id: string | null) => void;
  seatedFurniture: SeatedFurnitureState | null;
  setSeatedFurniture: (seat: any) => void;
  sitOnFurniture: (seat: any) => void;
  standUpFromFurniture: () => void;
}

export interface WorldState {
  worlds: World[];
  currentWorld: World | null;
  createWorld: (name: string, seedInput?: string | number, initialSettings?: Partial<WorldSettings>) => void;
  deleteWorld: (id: string) => void;
  loadWorld: (world: World) => void;
  updateWorldSettings: (worldId: string, newSettings: Partial<WorldSettings>) => void;
  updateCurrentWorldSettings: (newSettings: Partial<WorldSettings>) => void;
  saveWorldConfiguration: (worldId: string, newSettings: Partial<WorldSettings>, newName?: string) => void;
  saveAndExitWorld: () => void;
  autoSaveStatus: 'idle' | 'saving' | 'saved';
  lastAutoSaveTime: number;
  autoSaveWorld: () => boolean;
  timeOfDay: number;
  setTimeOfDay: (time: number) => void;
  dayCycleSpeed: number;
  setDayCycleSpeed: (speed: number) => void;
  worldLoaded: boolean;
  setWorldLoaded: (loaded: boolean) => void;
  loadingPhase: 'idle' | 'fading_in' | 'loading' | 'fading_out';
  setLoadingPhase: (phase: 'idle' | 'fading_in' | 'loading' | 'fading_out') => void;
  loadingStatusText: string;
  setLoadingStatusText: (text: string) => void;
  worldPersistenceReady: boolean;
  worldTexturesReady: boolean;
  worldEntitiesReady: boolean;
  worldChunksReady: boolean;
  setWorldChunksReady: (ready: boolean) => void;
  completeLoadingFadeOut: () => void;
  loadingProgress: number;
  setLoadingProgress: (progress: number) => void;
  updateBlock: (x: number, y: number, z: number, type: number) => void;
  updateBlocksBatch: (changes: Array<{ x: number; y: number; z: number; type: number }>) => void;
  updateFloraCluster: (
    x: number,
    y: number,
    z: number,
    slots: [number, number, number, number] | null,
    fallbackBlockId?: number
  ) => void;
  modifiedBlocksVersion: number;
  modifiedEmittersVersion: number;
  modifiedVolcanicVersion: number;
  openWardrobeCoords: Record<string, boolean>;
  toggleWardrobeDoors: (x: number, y: number, z: number) => void;
}

export type Store =
  NavigationState &
  ChatState &
  InputState &
  SettingsState &
  InventoryState &
  PlayerState &
  WorldState;
