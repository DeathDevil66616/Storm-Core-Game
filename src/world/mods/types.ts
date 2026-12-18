/**
 * STORM CORE MODDING & ADD-ON ENGINE — TYPES & CONTRACTS
 * 
 * Arquitetura de código aberto para modificação completa de mecânicas,
 * blocos, entidades, física do jogador e regras do mundo.
 * Suporta formatos Bedrock Behavior Pack (*.mcaddon, *.json) e Storm Core Scripts (*.js, *.ts, *.stormmod).
 */

export interface PlayerPhysicsModifiers {
  walkSpeedMultiplier?: number;
  sprintSpeedMultiplier?: number;
  jumpForceMultiplier?: number;
  gravityMultiplier?: number;
  reachDistance?: number; // default: 4.5 blocks
  canDoubleJump?: boolean;
  canFlyInSurvival?: boolean;
  fallDamageReduction?: number;
  swimSpeedMultiplier?: number;
}

export interface CustomBlockBehavior {
  blockId: number;
  identifier: string;
  name: string;
  hardness?: number; // mining time factor
  luminance?: number;
  isSolid?: boolean;
  slipFactor?: number; // ice = 0.98, normal = 0.6
  onBreak?: (context: BlockBreakContext) => void;
  onPlace?: (context: BlockPlaceContext) => void;
  onInteract?: (context: BlockInteractContext) => void;
  onStepOn?: (context: BlockStepContext) => void;
}

export interface BlockBreakContext {
  x: number;
  y: number;
  z: number;
  blockId: number;
  playerPos: { x: number; y: number; z: number };
  cancelDefaultBreak: () => void;
  dropItems: (items: { id: number; count: number }[]) => void;
  destroyBlock: (x: number, y: number, z: number, playSound?: boolean) => void;
}

export interface BlockPlaceContext {
  x: number;
  y: number;
  z: number;
  blockId: number;
  playerPos: { x: number; y: number; z: number };
  cancelDefaultPlace: () => void;
}

export interface BlockInteractContext {
  x: number;
  y: number;
  z: number;
  blockId: number;
  playerPos: { x: number; y: number; z: number };
  showToast: (msg: string) => void;
}

export interface BlockStepContext {
  x: number;
  y: number;
  z: number;
  playerPos: { x: number; y: number; z: number };
  applyImpulse: (x: number, y: number, z: number) => void;
}

export interface ModTickContext {
  delta: number;
  worldTime: number;
  playerPos: { x: number; y: number; z: number };
  playerYaw: number;
  isMoving: boolean;
  isGrounded: boolean;
  isSubmerged: boolean;
  applyPlayerImpulse: (vx: number, vy: number, vz: number) => void;
  teleportPlayer: (x: number, y: number, z: number) => void;
  showToast: (msg: string) => void;
  modifyWorldBlock: (x: number, y: number, z: number, newBlockId: number) => void;
}

export interface StormMod {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  format: 'bedrock_behavior' | 'storm_script' | 'community_mod';
  enabled: boolean;
  icon?: string;
  priority: number; // Higher runs first
  physicsModifiers?: PlayerPhysicsModifiers;
  customBlocks?: CustomBlockBehavior[];
  onInit?: () => void;
  onTick?: (context: ModTickContext) => void;
  onBlockBreak?: (context: BlockBreakContext) => void;
  onBlockPlace?: (context: BlockPlaceContext) => void;
  onBlockInteract?: (context: BlockInteractContext) => void;
  onStepOn?: (context: BlockStepContext) => void;
  rawScript?: string;
  manifest?: Record<string, unknown>;
}
