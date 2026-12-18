import type {
  CharacterAppearanceConfig,
  CharacterGender,
  FacialExpressionId,
} from '../../character/CharacterCustomizationTypes';
import type {
  CounterAttackDir,
  CounterAttackHandMode,
  DodgeAnimType,
} from '../../components/FirstPersonHand';
import type { BloodHitEvent } from '../../character/CharacterBloodSystem';
import type { EquippedArmorState } from '../ArmorRegistry';
import type { NPCRoleId } from '../NPCRandomizer';
import {
  getToolDef,
  HOLSTERS_LIST,
  isToolItem,
  type EquippedHolstersState,
  type EquippedToolsState,
  type ToolType,
} from '../ToolRegistry';

export type NPCStealthAlertState =
  | 'calm'
  | 'suspicious'
  | 'investigating'
  | 'combat'
  | 'unconscious'
  | 'held_up';

export const FINISHER_DURATION = 1.55;
export const FINISHER_VARIANT_SPECS = [
  { duration: 1.55, sep: 1.24, preHitAt: 9.9, impaleAt: 0.34, withdrawAt: 0.78 }, // 0: Chest Impale & Twist
  { duration: 1.65, sep: 1.08, preHitAt: 0.16, impaleAt: 0.42, withdrawAt: 0.80 }, // 1: Pommel Bash & Neck/Collar Pierce
  { duration: 1.72, sep: 1.12, preHitAt: 0.22, impaleAt: 0.46, withdrawAt: 0.80 }, // 2: Gut Slash & Downward Spine Execution
  { duration: 1.70, sep: 1.10, preHitAt: 0.20, impaleAt: 0.48, withdrawAt: 0.82 }, // 3: Leg Slash Kneel & Overhead Chest Plunge
  { duration: 1.60, sep: 1.18, preHitAt: 9.9, impaleAt: 0.40, withdrawAt: 0.78 }, // 4: Pivot Spin & Half-Sword Heart Thrust
] as const;

export type NPCIncomingWeaponType = 'sword' | 'axe' | 'pickaxe' | 'shovel' | 'unarmed' | 'arrow';
export type NPCDefenseOutcome =
  | 'hit'
  | 'parried_sword'
  | 'blocked_shield'
  | 'dodged'
  | 'finisher';

export interface PlayerIncomingAttackInfo {
  attackerId: string;
  attackerName: string;
  damage: number;
  weaponType: NPCIncomingWeaponType;
  attackerX: number;
  attackerY: number;
  attackerZ: number;
  isCounterAttack?: boolean;
  hitX?: number;
  hitY?: number;
  hitZ?: number;
}

export type PlayerDefenseHandler = (attack: PlayerIncomingAttackInfo) => NPCDefenseOutcome;

export type NPCCombatPhase =
  | 'approach'
  | 'hold_stance'
  | 'press_step'
  | 'commit_attack'
  | 'guard_hold'
  | 'sidestep_cut'
  | 'retreat_breath';

export interface PlayerCombatTelemetry {
  isSwingingSword: boolean;
  isBlocking: boolean;
  isDodging: boolean;
  staminaRatio: number;
  isRecovering: boolean;
}

export interface SwordSkillProfile {
  level: number;
  rankLabelPt: string;
  reactionDelay: number;
  parryChance: number;
  blockChance: number;
  dodgeChance: number;
  counterChance: number;
  comboFollowChance: number;
  attackCooldown: number;
  damageMult: number;
  strafeIntensity: number;
}

export function getSwordSkillProfile(rawLevel: number): SwordSkillProfile {
  const level = Math.max(1, Math.min(50, Math.round(rawLevel || 1)));
  const skill = (level - 1) / 49;

  let rankLabelPt = 'Recruta Inexperiente';
  if (level >= 46) rankLabelPt = 'Grão-Mestre da Espada';
  else if (level >= 36) rankLabelPt = 'Mestre Duelista';
  else if (level >= 26) rankLabelPt = 'Veterano de Guerra';
  else if (level >= 16) rankLabelPt = 'Espadachim Hábil';
  else if (level >= 6) rankLabelPt = 'Aprendiz da Lâmina';

  return {
    level,
    rankLabelPt,
    reactionDelay: 0.68 - skill * 0.59,
    parryChance: 0.08 + Math.pow(skill, 0.92) * 0.70,
    blockChance: 0.16 + Math.pow(skill, 0.85) * 0.69,
    dodgeChance: 0.06 + Math.pow(skill, 1.05) * 0.56,
    counterChance: level < 8 ? 0 : Math.min(0.82, ((level - 8) / 42) * 0.80),
    comboFollowChance: 0.08 + skill * 0.72,
    attackCooldown: 1.78 - skill * 0.94,
    damageMult: 0.72 + skill * 0.93,
    strafeIntensity: 0.16 + skill * 0.84,
  };
}

export function getSwordXpForNextLevel(level: number): number {
  const clamped = Math.max(1, Math.min(50, Math.round(level)));
  return 60 + clamped * 22;
}

export interface NPCEntity {
  id: string;
  name: string;
  label?: string;
  kind: 'npc';
  role?: NPCRoleId | string;
  gender: CharacterGender;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  targetYaw: number;
  pitch: number;
  headYawRelative: number;
  onGround: boolean;
  isMoving: boolean;
  isSprinting: boolean;
  isCrouching: boolean;
  walkSpeed: number;
  walkPhase: number;
  health: number;
  maxHealth: number;
  state: 'idle' | 'walking' | 'talking' | 'busy' | 'fighting';
  stateTimer: number;
  personalityName?: string;
  personalityBadgeColor?: string;
  personalityId?: string;
  affinity: number;
  isFollowingPlayer: boolean;
  dialogueHistory: string[];
  distance?: number;
  expressionOverride?: FacialExpressionId;
  activeExpression: string;
  appearance: CharacterAppearanceConfig;
  equippedTools: EquippedToolsState;
  equippedHolsters: EquippedHolstersState;
  equippedArmor: Partial<EquippedArmorState>;
  selectedBlock: number;
  // Combat, Lv 1-50 Sword Experience & Shield State
  swordLevel: number;
  swordXp: number;
  stamina: number;
  maxStamina: number;
  combatTargetId: string | null;
  combatHostile: boolean;
  duelWins: number;
  duelLosses: number;
  isBlocking: boolean;
  blockImpactCount: number;
  parryTriggerCount: number;
  swingTriggerCount: number;
  hitImpactCount: number;
  hitImpactStrength: number;
  swordUnsheatheTrigger: number;
  dodgeType: DodgeAnimType;
  dodgeProgress: number;
  dodgeDuration: number;
  dodgeTriggerCount: number;
  counterAttackDir: CounterAttackDir;
  counterAttackProgress: number;
  counterAttackDuration: number;
  counterAttackTriggerCount: number;
  counterAttackHandMode: CounterAttackHandMode;
  // Internal AI / Timing Fields
  attackCooldownTimer: number;
  pendingAttackTimer: number;
  pendingAttackDamage: number;
  comboChainRemaining: number;
  shieldRaiseTimer: number;
  dodgeTimer: number;
  dodgeCooldownTimer: number;
  dodgeDirX: number;
  dodgeDirZ: number;
  dodgePendingCounter: boolean;
  counterTimer: number;
  counterHitSent: boolean;
  counterLungeDirX: number;
  counterLungeDirZ: number;
  expressionTimer: number;
  yieldTimer: number;
  strafeDir: number;
  strafeFlipTimer: number;
  triumphTimer: number;
  combatPhase: NPCCombatPhase;
  combatPhaseTimer: number;
  combatDecisionTimer: number;
  combatComboIndex: number;
  combatTargetBlockedTime: number;
  combatTargetWasSwinging: boolean;
  combatAggression: number;
  // Finisher, Ragdoll & Localized Blood Stains
  isDead: boolean;
  finisherRole: 'none' | 'attacker' | 'victim';
  finisherPartnerId: string | null;
  finisherVariant: number;
  finisherTimer: number;
  finisherDuration: number;
  finisherProgress: number;
  finisherPreHitDone: boolean;
  finisherImpaleDone: boolean;
  finisherWithdrawDone: boolean;
  finisherAlignX: number;
  finisherAlignY: number;
  finisherAlignZ: number;
  finisherTargetYaw: number;
  ragdollActive: boolean;
  ragdollImpulseX: number;
  ragdollImpulseZ: number;
  pendingBloodHits: BloodHitEvent[];
  bloodResetCount: number;
  // MGSV Stealth Perception, Suspicion, Reflex & CQC Status
  alertState: NPCStealthAlertState;
  suspicion: number; // 0..1
  lastHeardNoiseId: number;
  investigateX: number;
  investigateY: number;
  investigateZ: number;
  investigateTimer: number;
  unconsciousTimer: number;
  isMarked: boolean;
  alertReactionTimer: number;
  alertShoutSent: boolean;
  lostSightTimer: number;
  aggroOnSight?: boolean;
}

export function resolveHolsterIdForSlot(slot: ToolType): number {
  return HOLSTERS_LIST.find((h) => h.slot === slot)?.id ?? 0;
}

export function getWeaponTypeFromSelected(selectedBlock: number): NPCIncomingWeaponType {
  if (selectedBlock > 0 && isToolItem(selectedBlock)) {
    const def = getToolDef(selectedBlock);
    if (
      def &&
      (def.type === 'sword' || def.type === 'axe' || def.type === 'pickaxe' || def.type === 'shovel')
    ) {
      return def.type;
    }
  }
  return 'unarmed';
}

export function THREE_CLAMP(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}
