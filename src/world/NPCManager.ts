import type { CharacterAppearanceConfig, CharacterGender, FacialExpressionId } from '../character/CharacterCustomizationTypes';
import type { CounterAttackHandMode } from '../components/FirstPersonHand';
import { SoundEngine } from '../audio/SoundEngine';
import { AdaptivePerformanceManager } from '../utils/AdaptivePerformanceManager';
import { EngineRuntimeBridge } from '../engine/EngineRuntimeBridge';
import { AnimalTerrainCache, dampFactor, wrapAngle } from './AnimalTerrainCache';
import {
  getArmorDefenseStats,
  isShieldItem,
  SHIELD_ITEM_ID,
  type EquippedArmorState,
} from './ArmorRegistry';
import { pickNPCDialogueLine } from './NPCPersonalitySystem';
import {
  createRandomNPCAppearance,
  createRandomNPCIdentityAndAppearance,
  type NPCRoleId,
} from './NPCRandomizer';
import {
  getEffectiveAttackDamage,
  getToolDef,
  isToolItem,
  type ToolType,
} from './ToolRegistry';
import { emitBloodDroplets } from '../components/BlockBreakParticles';
import { computeAnatomicalBloodHit } from '../character/CharacterBloodSystem';
import { StealthSystem, hasVoxelLineOfSight } from './StealthSystem';
import { useStealthStore, type CqcContextAction } from '../store/stealthStore';
import {
  FINISHER_DURATION,
  FINISHER_VARIANT_SPECS,
  getSwordSkillProfile,
  getSwordXpForNextLevel,
  getWeaponTypeFromSelected,
  resolveHolsterIdForSlot,
  THREE_CLAMP,
  type NPCCombatPhase,
  type NPCDefenseOutcome,
  type NPCEntity,
  type NPCIncomingWeaponType,
  type NPCStealthAlertState,
  type PlayerCombatTelemetry,
  type PlayerDefenseHandler,
  type PlayerIncomingAttackInfo,
  type SwordSkillProfile,
} from './npc/NPCTypesAndSkills';
import { buildRandomNPCEntity } from './npc/NPCFactory';
import {
  applyCqcHoldUp,
  applyCqcTakedown,
  findBestCqcCandidateInMap,
} from './npc/NPCStealthAndCqc';
import {
  applyNPCDodge,
  beginNPCFinisherChoreography,
  resolveNPCIncomingAttackCore,
  type NPCCombatCallbacks,
} from './npc/NPCCombatSystem';

export {
  FINISHER_DURATION,
  FINISHER_VARIANT_SPECS,
  getSwordSkillProfile,
  getSwordXpForNextLevel,
  type NPCCombatPhase,
  type NPCDefenseOutcome,
  type NPCEntity,
  type NPCIncomingWeaponType,
  type NPCStealthAlertState,
  type PlayerCombatTelemetry,
  type PlayerDefenseHandler,
  type PlayerIncomingAttackInfo,
  type SwordSkillProfile,
};

export class NPCManager {
  private static instance: NPCManager;
  public npcs: Map<string, NPCEntity> = new Map();
  private activeWorldId: string | null = null;
  private npcSeq = 0;
  private listeners: Set<() => void> = new Set();
  private playerDefenseHandler: PlayerDefenseHandler | null = null;
  private playerCombatTelemetry: PlayerCombatTelemetry = {
    isSwingingSword: false,
    isBlocking: false,
    isDodging: false,
    staminaRatio: 1,
    isRecovering: false,
  };

  public static getInstance(): NPCManager {
    if (!NPCManager.instance) {
      NPCManager.instance = new NPCManager();
    }
    return NPCManager.instance;
  }

  public registerPlayerDefenseHandler(handler: PlayerDefenseHandler | null): void {
    this.playerDefenseHandler = handler;
  }

  public setPlayerCombatTelemetry(
    isSwingingSword: boolean,
    isBlocking: boolean,
    isDodging: boolean,
    staminaRatio: number,
    isRecovering: boolean
  ): void {
    this.playerCombatTelemetry.isSwingingSword = isSwingingSword;
    this.playerCombatTelemetry.isBlocking = isBlocking;
    this.playerCombatTelemetry.isDodging = isDodging;
    this.playerCombatTelemetry.staminaRatio = staminaRatio;
    this.playerCombatTelemetry.isRecovering = isRecovering;
  }

  public hasHostileEngagedPlayer(px: number, py: number, pz: number, maxRange: number = 22): boolean {
    const maxSq = maxRange * maxRange;
    for (const npc of this.npcs.values()) {
      if (npc.health <= 0 || !npc.combatHostile || npc.combatTargetId !== 'player') continue;
      const dx = npc.x - px;
      const dy = npc.y - py;
      const dz = npc.z - pz;
      if (dx * dx + dy * dy + dz * dz <= maxSq) {
        return true;
      }
    }
    return false;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  public getAllNPCs(): NPCEntity[] {
    return Array.from(this.npcs.values());
  }

  public getNPCCount(): number {
    return this.npcs.size;
  }

  public getNPCById(id: string): NPCEntity | undefined {
    return this.npcs.get(id);
  }

  public raycastNPC(
    px: number,
    py: number,
    pz: number,
    dx: number,
    dy: number,
    dz: number,
    reach: number,
    checkBehind?: boolean,
    includeDead: boolean = true
  ): { entity: NPCEntity; distance: number; hitX: number; hitY: number; hitZ: number } | null {
    let closest: {
      entity: NPCEntity;
      distance: number;
      hitX: number;
      hitY: number;
      hitZ: number;
    } | null = null;
    let minDist = reach;
    for (const entity of this.npcs.values()) {
      if (!includeDead && (entity.isDead || entity.finisherRole !== 'none')) continue;
      const ex = entity.x - px;
      const ey = entity.y + (entity.isDead ? 0.35 : 0.98) - py;
      const ez = entity.z - pz;
      const dist = Math.hypot(ex, ey, ez);
      if (dist > reach) continue;
      const dot = (ex * dx + ey * dy + ez * dz) / (dist || 1);
      if (dot > 0.72 || (checkBehind && dist < 2.8)) {
        if (dist < minDist) {
          minDist = dist;
          const tProj = THREE_CLAMP(ex * dx + ey * dy + ez * dz, 0.2, reach);
          let rx = px + dx * tProj;
          let ry = py + dy * tProj;
          let rz = pz + dz * tProj;
          const rxRel = rx - entity.x;
          const rzRel = rz - entity.z;
          const rHoriz = Math.hypot(rxRel, rzRel);
          if (rHoriz > 0.42) {
            rx = entity.x + (rxRel / rHoriz) * 0.42;
            rz = entity.z + (rzRel / rHoriz) * 0.42;
          }
          ry = THREE_CLAMP(ry, entity.y + 0.12, entity.y + 1.88);
          closest = { entity, distance: dist, hitX: rx, hitY: ry, hitZ: rz };
        }
      }
    }
    return closest;
  }

  public interactWithNPC(id: string, action: string): void {
    const npc = this.npcs.get(id);
    if (!npc || npc.isDead || npc.finisherRole !== 'none') return;
    if (npc.alertState === 'unconscious') return;
    if (npc.combatTargetId && action === 'greet') {
      // Allow opening modal calmly even after spar
      npc.combatTargetId = null;
      npc.combatHostile = false;
      npc.isBlocking = false;
    }
    npc.alertState = 'calm';
    npc.suspicion = 0;
    npc.investigateTimer = 0;
    npc.alertReactionTimer = 0;
    npc.lostSightTimer = 0;
    npc.state = 'talking';
    npc.stateTimer = 4.5;
    npc.isMoving = false;
    npc.isSprinting = false;
    npc.expressionOverride = 'happy_mild';
    npc.activeExpression = 'happy_mild';
    if (action === 'greet' || action === 'chat') {
      const line = pickNPCDialogueLine(npc.personalityId);
      npc.dialogueHistory = [...npc.dialogueHistory.slice(-7), line];
      if (action === 'chat') {
        npc.affinity = Math.min(100, (npc.affinity ?? 50) + 5);
      }
    }
    this.notify();
  }

  public finishTalking(id: string): void {
    const npc = this.npcs.get(id);
    if (!npc) return;
    if (npc.state === 'talking') {
      npc.state = npc.combatTargetId ? 'fighting' : 'idle';
      npc.stateTimer = 1.5;
      npc.expressionOverride = 'auto';
      npc.activeExpression = 'neutral';
      npc.alertState = 'calm';
      npc.suspicion = 0;
      this.notify();
    }
  }

  public toggleFollowPlayer(id: string): boolean {
    const npc = this.npcs.get(id);
    if (!npc) return false;
    npc.isFollowingPlayer = !npc.isFollowingPlayer;
    if (npc.isFollowingPlayer && !npc.combatTargetId) {
      npc.state = 'walking';
      npc.stateTimer = 3.0;
    }
    this.notify();
    return npc.isFollowingPlayer;
  }

  public equipNPCTool(
    id: string,
    slot: ToolType,
    toolId: number,
    autoWield: boolean = true
  ): void {
    const npc = this.npcs.get(id);
    if (!npc) return;
    npc.equippedHolsters = {
      ...npc.equippedHolsters,
      [slot]: resolveHolsterIdForSlot(slot),
    };
    npc.equippedTools = {
      ...npc.equippedTools,
      [slot]: toolId,
    };
    if (autoWield) {
      npc.selectedBlock = toolId;
      if (slot === 'sword') {
        npc.swordUnsheatheTrigger += 1;
      }
    }
    this.notify();
  }

  public unequipNPCTool(id: string, slot: ToolType): void {
    const npc = this.npcs.get(id);
    if (!npc) return;
    const removedId = npc.equippedTools[slot];
    npc.equippedTools = {
      ...npc.equippedTools,
      [slot]: 0,
    };
    if (removedId > 0 && npc.selectedBlock === removedId) {
      npc.selectedBlock = 0;
    }
    this.notify();
  }

  public wieldNPCSlot(id: string, slot: ToolType | 'unarmed'): void {
    const npc = this.npcs.get(id);
    if (!npc) return;
    if (slot === 'unarmed') {
      npc.selectedBlock = 0;
    } else {
      const toolId = npc.equippedTools[slot] || 0;
      if (toolId > 0) {
        if (npc.equippedHolsters[slot] <= 0) {
          npc.equippedHolsters = {
            ...npc.equippedHolsters,
            [slot]: resolveHolsterIdForSlot(slot),
          };
        }
        npc.selectedBlock = toolId;
        if (slot === 'sword') {
          npc.swordUnsheatheTrigger += 1;
        }
      }
    }
    this.notify();
  }

  public toggleNPCShield(id: string, enabled?: boolean): boolean {
    const npc = this.npcs.get(id);
    if (!npc) return false;
    const currentlyHas = isShieldItem(npc.equippedArmor.shield);
    const nextEnabled = enabled !== undefined ? enabled : !currentlyHas;
    npc.equippedArmor = {
      ...npc.equippedArmor,
      shield: nextEnabled ? SHIELD_ITEM_ID : 0,
    };
    if (!nextEnabled) {
      npc.isBlocking = false;
      npc.shieldRaiseTimer = 0;
    }
    this.notify();
    return nextEnabled;
  }

  public setNPCSwordLevel(id: string, level: number): void {
    const npc = this.npcs.get(id);
    if (!npc) return;
    npc.swordLevel = Math.max(1, Math.min(50, Math.round(level)));
    npc.swordXp = 0;
    const bonusHp = 20 + Math.floor((npc.swordLevel - 1) * 0.45);
    npc.maxHealth = bonusHp;
    npc.health = Math.min(npc.maxHealth, Math.max(npc.health, bonusHp));
    this.notify();
  }

  private awardSwordXp(npc: NPCEntity, amount: number): void {
    if (amount <= 0 || npc.swordLevel >= 50) return;
    npc.swordXp += amount;
    let req = getSwordXpForNextLevel(npc.swordLevel);
    let leveledUp = false;
    while (npc.swordLevel < 50 && npc.swordXp >= req) {
      npc.swordXp -= req;
      npc.swordLevel += 1;
      npc.maxHealth = 20 + Math.floor((npc.swordLevel - 1) * 0.45);
      npc.health = Math.min(npc.maxHealth, npc.health + 2);
      leveledUp = true;
      req = getSwordXpForNextLevel(npc.swordLevel);
    }
    if (leveledUp) {
      npc.triumphTimer = 1.6;
      this.notify();
    }
  }

  private ensureNPCArmedForCombat(npc: NPCEntity): void {
    const curDef = npc.selectedBlock > 0 ? getToolDef(npc.selectedBlock) : null;
    if (curDef) return;
    const order: ToolType[] = ['sword', 'axe', 'pickaxe', 'shovel'];
    for (const slot of order) {
      if (npc.equippedTools[slot] > 0) {
        npc.selectedBlock = npc.equippedTools[slot];
        if (slot === 'sword') {
          npc.swordUnsheatheTrigger += 1;
        }
        return;
      }
    }
  }

  public startDuelWithPlayer(id: string): void {
    const npc = this.npcs.get(id);
    if (!npc) return;
    const wasDead = npc.isDead;
    npc.isDead = false;
    npc.ragdollActive = false;
    npc.finisherRole = 'none';
    npc.finisherPartnerId = null;
    npc.finisherTimer = 0;
    npc.finisherProgress = 0;
    if (wasDead) {
      npc.pendingBloodHits.length = 0;
      npc.bloodResetCount += 1;
    }
    npc.yieldTimer = 0;
    npc.triumphTimer = 0;
    npc.health = npc.maxHealth;
    npc.stamina = npc.maxStamina;
    npc.combatTargetId = 'player';
    npc.combatHostile = true;
    npc.isFollowingPlayer = false;
    npc.state = 'fighting';
    npc.expressionOverride = 'auto';
    npc.activeExpression = 'determined_intense';
    npc.expressionTimer = 1.2;
    npc.attackCooldownTimer = 0.45;
    npc.combatPhase = 'approach';
    npc.combatPhaseTimer = 0.35;
    npc.combatDecisionTimer = 0.12;
    npc.combatComboIndex = 0;
    npc.combatTargetBlockedTime = 0;
    npc.combatTargetWasSwinging = false;
    this.ensureNPCArmedForCombat(npc);
    this.notify();
  }

  public startDuelBetweenNPCs(idA: string, idB: string): void {
    if (idA === idB) return;
    const a = this.npcs.get(idA);
    const b = this.npcs.get(idB);
    if (!a || !b) return;

    for (const [fighter, opp] of [
      [a, b],
      [b, a],
    ] as const) {
      const wasDead = fighter.isDead;
      fighter.isDead = false;
      fighter.ragdollActive = false;
      fighter.finisherRole = 'none';
      fighter.finisherPartnerId = null;
      fighter.finisherTimer = 0;
      fighter.finisherProgress = 0;
      if (wasDead) {
        fighter.pendingBloodHits.length = 0;
        fighter.bloodResetCount += 1;
      }
      fighter.yieldTimer = 0;
      fighter.triumphTimer = 0;
      fighter.health = fighter.maxHealth;
      fighter.stamina = fighter.maxStamina;
      fighter.combatTargetId = opp.id;
      fighter.combatHostile = true;
      fighter.isFollowingPlayer = false;
      fighter.state = 'fighting';
      fighter.expressionOverride = 'auto';
      fighter.activeExpression = 'determined_intense';
      fighter.expressionTimer = 1.2;
      fighter.attackCooldownTimer = 0.4 + Math.random() * 0.35;
      fighter.combatPhase = 'approach';
      fighter.combatPhaseTimer = 0.35;
      fighter.combatDecisionTimer = 0.12 + Math.random() * 0.12;
      fighter.combatComboIndex = 0;
      fighter.combatTargetBlockedTime = 0;
      fighter.combatTargetWasSwinging = false;
      this.ensureNPCArmedForCombat(fighter);
    }
    this.notify();
  }

  public stopNPCCombat(id: string, heal: boolean = true): void {
    const npc = this.npcs.get(id);
    if (!npc) return;
    const prevTarget = npc.combatTargetId;
    const wasDead = npc.isDead;
    npc.combatTargetId = null;
    npc.combatHostile = false;
    npc.isBlocking = false;
    npc.shieldRaiseTimer = 0;
    npc.pendingAttackTimer = 0;
    npc.comboChainRemaining = 0;
    npc.combatPhase = 'hold_stance';
    npc.combatPhaseTimer = 0;
    npc.combatDecisionTimer = 0;
    npc.combatComboIndex = 0;
    npc.combatTargetBlockedTime = 0;
    npc.combatTargetWasSwinging = false;
    npc.dodgeType = 'none';
    npc.dodgeTimer = 0;
    npc.counterAttackDir = 'none';
    npc.counterTimer = 0;
    npc.yieldTimer = 0;
    npc.isCrouching = false;
    npc.alertState = 'calm';
    npc.suspicion = 0;
    npc.investigateTimer = 0;
    npc.unconsciousTimer = 0;
    npc.alertReactionTimer = 0;
    npc.alertShoutSent = false;
    npc.lostSightTimer = 0;
    npc.state = 'idle';
    npc.stateTimer = 2.0;
    npc.activeExpression = 'neutral';
    if (heal) {
      npc.isDead = false;
      npc.ragdollActive = false;
      npc.finisherRole = 'none';
      npc.finisherPartnerId = null;
      npc.finisherTimer = 0;
      npc.finisherProgress = 0;
      npc.health = npc.maxHealth;
      npc.stamina = npc.maxStamina;
      if (wasDead) {
        npc.pendingBloodHits.length = 0;
        npc.bloodResetCount += 1;
      }
    }
    // Also clear symmetric target if fighting another NPC
    if (prevTarget && prevTarget !== 'player') {
      const other = this.npcs.get(prevTarget);
      if (other && other.combatTargetId === npc.id) {
        other.combatTargetId = null;
        other.combatHostile = false;
        other.isBlocking = false;
        other.alertState = 'calm';
        other.suspicion = 0;
        other.state = 'idle';
        other.activeExpression = 'neutral';
        if (heal) {
          other.health = other.maxHealth;
          other.stamina = other.maxStamina;
        }
      }
    }
    this.notify();
  }

  // ---- MGSV Stealth & CQC Operations ----


  public findBestCqcCandidate(
    px: number,
    py: number,
    pz: number,
    playerYaw: number,
    isSneaking: boolean,
    reflexActive: boolean
  ): { npc: NPCEntity; action: CqcContextAction; distance: number } | null {
    return findBestCqcCandidateInMap(this.npcs, px, py, pz, playerYaw, isSneaking, reflexActive);
  }

  public performCqcTakedown(
    npcId: string,
    attackerPos: { x: number; y: number; z: number }
  ): boolean {
    const ok = applyCqcTakedown(this.npcs, npcId, attackerPos);
    if (ok) this.notify();
    return ok;
  }

  public performCqcHoldUp(
    npcId: string,
    attackerPos: { x: number; y: number; z: number }
  ): boolean {
    const ok = applyCqcHoldUp(this.npcs, npcId, attackerPos);
    if (ok) this.notify();
    return ok;
  }

  private getCombatCallbacks(): NPCCombatCallbacks {
    return {
      npcs: this.npcs,
      awardSwordXp: (npc, amount) => this.awardSwordXp(npc, amount),
      ensureNPCArmedForCombat: (npc) => this.ensureNPCArmedForCombat(npc),
      notify: () => this.notify(),
    };
  }

  public markNPC(id: string): boolean {
    const npc = this.npcs.get(id);
    if (!npc || npc.isDead) return false;
    if (!npc.isMarked) {
      npc.isMarked = true;
      SoundEngine.playStealthSuspicionSound(0.42);
      useStealthStore.getState().pushStealthFeedback(`Alvo marcado: ${npc.name}`);
      this.notify();
    }
    return true;
  }

  public setNPCAggroOnSight(id: string, enabled: boolean): void {
    const npc = this.npcs.get(id);
    if (!npc) return;
    npc.aggroOnSight = enabled;
    this.notify();
  }

  public receivePlayerAttack(params: {
    targetId: string;
    damage: number;
    attackerPos: { x: number; y: number; z: number };
    weaponType: NPCIncomingWeaponType;
    isCounterAttack?: boolean;
    isSwordAttack?: boolean;
    hitX?: number;
    hitY?: number;
    hitZ?: number;
  }): NPCDefenseOutcome {
    const target = this.npcs.get(params.targetId);
    if (!target) return 'hit';

    if (target.alertState === 'unconscious') {
      StealthSystem.getInstance().cancelReflexOnNeutralized(target.id);
      target.unconsciousTimer = Math.max(target.unconsciousTimer, 35.0);
    }
    if (target.alertState === 'held_up') {
      target.alertState = 'combat';
      target.suspicion = 1;
      StealthSystem.getInstance().cancelReflexOnNeutralized(target.id);
    }

    const safeDamage =
      params.weaponType === 'unarmed' ? Math.min(2, Math.max(0, params.damage)) : params.damage;

    const outcome = this.resolveNPCIncomingAttack(target, {
      attackerId: 'player',
      attackerName: 'Jogador',
      damage: safeDamage,
      weaponType: params.weaponType,
      attackerX: params.attackerPos.x,
      attackerY: params.attackerPos.y,
      attackerZ: params.attackerPos.z,
      isCounterAttack: params.isCounterAttack,
      hitX: params.hitX,
      hitY: params.hitY,
      hitZ: params.hitZ,
    });
    if (outcome === 'hit' || outcome === 'finisher') {
      StealthSystem.getInstance().cancelReflexOnNeutralized(target.id);
    }
    return outcome;
  }


  private triggerNPCDodge(
    npc: NPCEntity,
    dir: 'left' | 'right' | 'back' | 'front',
    fromX: number,
    fromZ: number,
    queueCounter: boolean
  ): void {
    applyNPCDodge(npc, dir, fromX, fromZ, queueCounter);
  }

  private beginNPCFinisher(
    attacker: NPCEntity | null,
    victim: NPCEntity | null,
    attackerId: string,
    victimId: string,
    attackerPos: { x: number; y: number; z: number },
    victimPos: { x: number; y: number; z: number }
  ) {
    return beginNPCFinisherChoreography(
      this.getCombatCallbacks(),
      attacker,
      victim,
      attackerId,
      victimId,
      attackerPos,
      victimPos
    );
  }

  public beginNPCFinisherOnPlayer(
    npcId: string,
    playerPos: { x: number; y: number; z: number }
  ): {
    alignNpcX: number;
    alignNpcY: number;
    alignNpcZ: number;
    alignPlayerX: number;
    alignPlayerY: number;
    alignPlayerZ: number;
    attackerYaw: number;
    victimYaw: number;
    variant: number;
    duration: number;
    sep: number;
  } | null {
    const attacker = this.npcs.get(npcId);
    if (!attacker || attacker.isDead || attacker.finisherRole !== 'none') return null;
    const align = this.beginNPCFinisher(
      attacker,
      null,
      attacker.id,
      'player',
      { x: attacker.x, y: attacker.y, z: attacker.z },
      playerPos
    );
    this.notify();
    return {
      alignNpcX: align.alignAtkX,
      alignNpcY: align.alignAtkY,
      alignNpcZ: align.alignAtkZ,
      alignPlayerX: align.alignVicX,
      alignPlayerY: align.alignVicY,
      alignPlayerZ: align.alignVicZ,
      attackerYaw: align.attackerYaw,
      victimYaw: align.victimYaw,
      variant: align.variant,
      duration: align.duration,
      sep: align.sep,
    };
  }


  private resolveNPCIncomingAttack(
    target: NPCEntity,
    attack: PlayerIncomingAttackInfo
  ): NPCDefenseOutcome {
    return resolveNPCIncomingAttackCore(this.getCombatCallbacks(), target, attack);
  }

  public rerollNPCAppearance(id: string): void {
    const npc = this.npcs.get(id);
    if (!npc) return;
    const fresh = createRandomNPCAppearance(npc.gender, npc.role as NPCRoleId);
    npc.appearance = fresh.appearance;
    npc.equippedTools = fresh.equippedTools;
    npc.equippedHolsters = fresh.equippedHolsters;
    npc.equippedArmor = fresh.equippedArmor;
    npc.selectedBlock = fresh.selectedBlock;
    this.notify();
  }

  public rerollNPCIdentity(id: string): void {
    const npc = this.npcs.get(id);
    if (!npc) return;
    const fresh = createRandomNPCIdentityAndAppearance();
    npc.name = fresh.name;
    npc.label = fresh.label;
    npc.role = fresh.role;
    npc.gender = fresh.gender;
    npc.personalityId = fresh.personalityId;
    npc.personalityName = fresh.personalityName;
    npc.personalityBadgeColor = fresh.personalityBadgeColor;
    npc.appearance = fresh.appearance;
    npc.equippedTools = fresh.equippedTools;
    npc.equippedHolsters = fresh.equippedHolsters;
    npc.equippedArmor = fresh.equippedArmor;
    npc.selectedBlock = fresh.selectedBlock;
    npc.swordLevel = fresh.swordLevel;
    npc.swordXp = 0;
    npc.maxHealth = 20 + Math.floor((fresh.swordLevel - 1) * 0.45);
    npc.health = npc.maxHealth;
    this.notify();
  }

  public despawnNPC(id: string): void {
    const removed = this.npcs.delete(id);
    if (removed) {
      for (const other of this.npcs.values()) {
        if (other.combatTargetId === id) {
          other.combatTargetId = null;
          other.combatHostile = false;
          other.state = 'idle';
        }
      }
      this.notify();
    }
  }


  public spawnRandomNPCAt(x: number, y: number, z: number, yaw: number = 0): NPCEntity {
    const idx = this.npcSeq++;
    const id = `npc_${idx}_${Math.random().toString(36).slice(2, 6)}`;
    const npc = buildRandomNPCEntity(id, x, y, z, yaw);
    this.npcs.set(id, npc);
    this.notify();
    return npc;
  }

  public spawnCustomNPCNearPlayer(x: number, z: number, yaw: number = 0): NPCEntity {
    const terrain = AnimalTerrainCache.getInstance();
    const gy = terrain.resolveSafeGroundY(x, z) ?? 65;
    return this.spawnRandomNPCAt(x, gy, z, yaw);
  }

  public spawnNPCNearPlayer(x: number, z: number, yaw: number = 0): NPCEntity {
    return this.spawnCustomNPCNearPlayer(x, z, yaw);
  }

  public reset(): void {
    if (this.npcs.size > 0) {
      this.npcs.clear();
      this.notify();
    }
  }

  public resetForWorld(worldId?: string): void {
    this.activeWorldId = worldId ?? null;
    this.npcs.clear();
    this.notify();
  }

  public ensureInitialPopulation(_spawnX: number = 0, _spawnZ: number = 0): void {
    // No automatic spawning on world start.
  }

  private deliverMeleeAttackToTarget(
    attacker: NPCEntity,
    targetId: string,
    damage: number,
    weaponType: NPCIncomingWeaponType,
    isCounterAttack: boolean,
    playerPos: { x: number; y: number; z: number }
  ): void {
    const safeDamage =
      weaponType === 'unarmed' ? Math.min(2, Math.max(0, damage)) : damage;
    if (targetId === 'player') {
      const distP = Math.hypot(playerPos.x - attacker.x, playerPos.z - attacker.z);
      if (distP > 3.1) return;
      if (this.playerDefenseHandler) {
        const outcome = this.playerDefenseHandler({
          attackerId: attacker.id,
          attackerName: attacker.name,
          damage: safeDamage,
          weaponType,
          attackerX: attacker.x,
          attackerY: attacker.y,
          attackerZ: attacker.z,
          isCounterAttack,
        });
        if (outcome === 'hit') {
          this.awardSwordXp(attacker, 15);
          attacker.activeExpression = 'angry_intense';
          attacker.expressionTimer = 0.55;
        } else if (outcome === 'parried_sword' || outcome === 'blocked_shield') {
          attacker.activeExpression = 'surprised';
          attacker.expressionTimer = 0.45;
          attacker.hitImpactCount += 1;
          attacker.hitImpactStrength = 0.72;
        }
      }
      return;
    }

    const victim = this.npcs.get(targetId);
    if (!victim) return;
    const distN = Math.hypot(victim.x - attacker.x, victim.z - attacker.z);
    if (distN > 3.0) return;

    const outcome = this.resolveNPCIncomingAttack(victim, {
      attackerId: attacker.id,
      attackerName: attacker.name,
      damage: safeDamage,
      weaponType,
      attackerX: attacker.x,
      attackerY: attacker.y,
      attackerZ: attacker.z,
      isCounterAttack,
    });
    if (outcome === 'hit') {
      this.awardSwordXp(attacker, 16);
      attacker.activeExpression = 'angry_intense';
      attacker.expressionTimer = 0.55;
    } else if (outcome === 'parried_sword' || outcome === 'blocked_shield') {
      attacker.activeExpression = 'surprised';
      attacker.expressionTimer = 0.45;
      attacker.hitImpactCount += 1;
      attacker.hitImpactStrength = 0.72;
    }
  }

  public update(
    dt: number,
    pxOrPos?: number | { x: number; y: number; z: number },
    py?: number,
    pz?: number
  ): void {
    if (EngineRuntimeBridge.getRenderSettings().maxEntities <= 0) {
      if (this.npcs.size > 0) this.reset();
      return;
    }
    if (this.npcs.size === 0 || dt <= 0) return;

    const playerX = typeof pxOrPos === 'number' ? pxOrPos : (pxOrPos?.x ?? 0);
    const playerY = typeof pxOrPos === 'number' ? (py ?? 65) : (pxOrPos?.y ?? 65);
    const playerZ = typeof pxOrPos === 'number' ? (pz ?? 0) : (pxOrPos?.z ?? 0);
    const terrain = AnimalTerrainCache.getInstance();
    const stealth = StealthSystem.getInstance();
    const stealthRt = stealth.getRuntime();
    const npcTimeScale = stealth.getNpcTimeScale();
    const activeNoises = stealth.getActiveNoises();
    const worldMods = EngineRuntimeBridge.getCurrentWorld()?.modifiedBlocks;

    let slot = 0;
    for (const npc of this.npcs.values()) {
      const dxToPlayer = playerX - npc.x;
      const dyToPlayer = playerY - npc.y;
      const dzToPlayer = playerZ - npc.z;
      const distSq = dxToPlayer * dxToPlayer + dzToPlayer * dzToPlayer;
      const distToPlayer = Math.sqrt(distSq);
      npc.distance = distToPlayer;

      const isBattling =
        Boolean(npc.combatTargetId) ||
        npc.finisherRole !== 'none' ||
        npc.ragdollActive ||
        npc.alertState !== 'calm' ||
        npc.suspicion > 0.04;
      const stride = isBattling
        ? 1
        : AdaptivePerformanceManager.resolveEntityUpdateStride(
            slot++,
            distSq,
            distSq < 6400,
            true
          );
      if (stride <= 0) continue;

      const stepDt = Math.min(0.08, dt * stride) * npcTimeScale;
      npc.stateTimer -= stepDt;
      if (npc.attackCooldownTimer > 0) npc.attackCooldownTimer = Math.max(0, npc.attackCooldownTimer - stepDt);
      if (npc.dodgeCooldownTimer > 0) npc.dodgeCooldownTimer = Math.max(0, npc.dodgeCooldownTimer - stepDt);
      if (npc.expressionTimer > 0) npc.expressionTimer = Math.max(0, npc.expressionTimer - stepDt);
      if (npc.triumphTimer > 0) npc.triumphTimer = Math.max(0, npc.triumphTimer - stepDt);
      if (npc.alertReactionTimer > 0) npc.alertReactionTimer = Math.max(0, npc.alertReactionTimer - stepDt);

      // Active Sword Finisher Choreography (runs even while victim.isDead === true)
      if (npc.finisherRole !== 'none') {
        npc.finisherTimer += stepDt;
        const u = Math.min(1, npc.finisherTimer / Math.max(0.1, npc.finisherDuration));
        npc.finisherProgress = u;

        const alignAlpha = Math.min(1, stepDt * 15);
        npc.x = npc.x + (npc.finisherAlignX - npc.x) * alignAlpha;
        npc.y = npc.y + (npc.finisherAlignY - npc.y) * alignAlpha;
        npc.z = npc.z + (npc.finisherAlignZ - npc.z) * alignAlpha;
        npc.yaw = npc.yaw + wrapAngle(npc.finisherTargetYaw - npc.yaw) * Math.min(1, stepDt * 18);
        npc.targetYaw = npc.finisherTargetYaw;
        npc.isMoving = false;
        npc.isSprinting = false;
        npc.isCrouching = false;
        npc.isBlocking = false;
        npc.vx = 0;
        npc.vy = 0;
        npc.vz = 0;

        if (npc.finisherRole === 'victim') {
          const spec = FINISHER_VARIANT_SPECS[npc.finisherVariant] ?? FINISHER_VARIANT_SPECS[0];
          const fwdX = Math.sin(npc.yaw);
          const fwdZ = Math.cos(npc.yaw);
          npc.activeExpression = u < spec.impaleAt ? 'scared_intense' : 'hurt_intense';

          if (u >= spec.preHitAt && !npc.finisherPreHitDone) {
            npc.finisherPreHitDone = true;
            if (npc.finisherVariant === 1) {
              // Pommel bash stun
              SoundEngine.playSwordHitImpactSound(false, 0.85);
            } else if (npc.finisherVariant === 2) {
              // Abdominal slash
              npc.pendingBloodHits.push(
                computeAnatomicalBloodHit({
                  victimX: npc.x, victimY: npc.y, victimZ: npc.z, victimYaw: npc.yaw,
                  hitX: npc.x + fwdX * 0.16, hitY: npc.y + 0.96, hitZ: npc.z + fwdZ * 0.16,
                  attackerX: npc.x + fwdX, attackerZ: npc.z + fwdZ,
                })
              );
              emitBloodDroplets(npc.x + fwdX * 0.18, npc.y + 0.98, npc.z + fwdZ * 0.18, fwdX * 0.7, 0.45, fwdZ * 0.7, 10);
              SoundEngine.playSwordHitImpactSound(true, 0.88);
            } else if (npc.finisherVariant === 3) {
              // Leg/thigh slash forcing kneel
              npc.pendingBloodHits.push(
                computeAnatomicalBloodHit({
                  victimX: npc.x, victimY: npc.y, victimZ: npc.z, victimYaw: npc.yaw,
                  hitX: npc.x + fwdX * 0.16, hitY: npc.y + 0.54, hitZ: npc.z + fwdZ * 0.16,
                  attackerX: npc.x + fwdX, attackerZ: npc.z + fwdZ,
                })
              );
              emitBloodDroplets(npc.x + fwdX * 0.16, npc.y + 0.56, npc.z + fwdZ * 0.16, fwdX * 0.6, 0.3, fwdZ * 0.6, 9);
              SoundEngine.playSwordHitImpactSound(true, 0.88);
            }
          }

          if (u >= spec.impaleAt && !npc.finisherImpaleDone) {
            npc.finisherImpaleDone = true;
            const impaleY =
              npc.finisherVariant === 1
                ? npc.y + 1.44
                : npc.finisherVariant === 2
                ? npc.y + 1.18
                : npc.finisherVariant === 3
                ? npc.y + 0.92
                : npc.y + 1.24;
            npc.pendingBloodHits.push(
              computeAnatomicalBloodHit({
                victimX: npc.x,
                victimY: npc.y,
                victimZ: npc.z,
                victimYaw: npc.yaw,
                hitX: npc.x + fwdX * 0.15,
                hitY: impaleY,
                hitZ: npc.z + fwdZ * 0.15,
                attackerX: npc.x + fwdX,
                attackerZ: npc.z + fwdZ,
                isFinisherImpale: true,
              })
            );
            emitBloodDroplets(npc.x + fwdX * 0.14, impaleY, npc.z + fwdZ * 0.14, fwdX * 0.45, 0.4, fwdZ * 0.45, 12);
            emitBloodDroplets(npc.x - fwdX * 0.2, impaleY - 0.04, npc.z - fwdZ * 0.2, -fwdX, 0.24, -fwdZ, 14);
            SoundEngine.playSwordFinisherImpaleSound(0.94);
          }
          if (u >= spec.withdrawAt && !npc.finisherWithdrawDone) {
            npc.finisherWithdrawDone = true;
            npc.ragdollActive = true;
            emitBloodDroplets(npc.x + fwdX * 0.16, npc.y + 1.20, npc.z + fwdZ * 0.16, fwdX, 0.42, fwdZ, 10);
            SoundEngine.playSwordFinisherWithdrawSound(0.85);
            this.notify();
          }
        } else {
          npc.activeExpression = u < 0.72 ? 'angry_intense' : 'determined';
        }

        if (u >= 1.0) {
          npc.finisherRole = 'none';
          npc.finisherPartnerId = null;
          npc.finisherProgress = 0;
          npc.finisherTimer = 0;
          npc.state = 'idle';
          npc.isBlocking = false;
          if (!npc.isDead) {
            npc.activeExpression = 'happy_intense';
            npc.expressionTimer = 1.6;
          }
          this.notify();
        }
        continue;
      }

      // Finalized NPC remains in ragdoll indefinitely at exact death coordinates until revived
      if (npc.isDead) {
        npc.isMoving = false;
        npc.isSprinting = false;
        npc.isBlocking = false;
        npc.vx = 0;
        npc.vy = 0;
        npc.vz = 0;
        npc.activeExpression = 'hurt_intense';
        continue;
      }

      // Non-lethal CQC unconscious state (recovers groggy after ~38s)
      if (npc.alertState === 'unconscious') {
        npc.unconsciousTimer -= stepDt;
        npc.isMoving = false;
        npc.isSprinting = false;
        npc.isCrouching = false;
        npc.isBlocking = false;
        npc.vx = 0;
        npc.vy = 0;
        npc.vz = 0;
        npc.activeExpression = 'exhausted_intense';
        if (npc.unconsciousTimer <= 0) {
          npc.alertState = 'suspicious';
          npc.suspicion = 0.45;
          npc.investigateX = npc.x;
          npc.investigateY = npc.y;
          npc.investigateZ = npc.z;
          npc.investigateTimer = 4.5;
          npc.activeExpression = 'surprised';
          npc.expressionTimer = 1.4;
          this.notify();
        }
        continue;
      }

      // Held-Up surrender ("Parado!") — freezes unless player retreats far away
      if (npc.alertState === 'held_up') {
        npc.isMoving = false;
        npc.isSprinting = false;
        npc.isBlocking = false;
        npc.vx = 0;
        npc.vy = 0;
        npc.vz = 0;
        npc.activeExpression = 'scared_intense';
        npc.headYawRelative = Math.sin(performance.now() * 0.004) * 0.25;
        if (distToPlayer > 14.0) {
          npc.alertState = 'suspicious';
          npc.suspicion = 0.65;
          npc.investigateX = playerX;
          npc.investigateY = playerY;
          npc.investigateZ = playerZ;
          npc.investigateTimer = 5.0;
          npc.activeExpression = 'angry';
          npc.expressionTimer = 1.2;
          this.notify();
        }
        continue;
      }

      // Stamina regeneration when not dodging / blocking actively
      if (npc.dodgeType === 'none' && npc.counterAttackDir === 'none' && !npc.isBlocking) {
        const regen = npc.combatTargetId ? 14.5 : 22.0;
        npc.stamina = Math.min(npc.maxStamina, npc.stamina + regen * stepDt);
      }

      // Recover from temporary defeat / knee yield
      if (npc.yieldTimer > 0) {
        npc.yieldTimer = Math.max(0, npc.yieldTimer - stepDt);
        npc.isMoving = false;
        npc.isSprinting = false;
        npc.isCrouching = npc.yieldTimer > 0.5;
        npc.isBlocking = false;
        npc.vx = 0;
        npc.vz = 0;
        npc.activeExpression = npc.yieldTimer > 2.0 ? 'hurt_intense' : 'exhausted';
        if (npc.yieldTimer <= 0) {
          npc.isCrouching = false;
          npc.health = npc.maxHealth;
          npc.stamina = npc.maxStamina;
          npc.activeExpression = 'neutral';
          this.notify();
        }
        continue;
      }

      // Active Dodge Stepping + Counter-Attack Initiation
      if (npc.dodgeType !== 'none') {
        npc.dodgeTimer += stepDt;
        npc.dodgeProgress = Math.min(1, npc.dodgeTimer / Math.max(0.01, npc.dodgeDuration));
        const du = npc.dodgeProgress;
        const speedEnv =
          du < 0.18
            ? Math.sin((du / 0.18) * (Math.PI * 0.5))
            : du < 0.70
            ? 1.0 - 0.35 * ((du - 0.18) / 0.52)
            : Math.pow(Math.max(0, 1 - (du - 0.70) / 0.30), 1.6) * 0.65;
        const dodgeSpd = 11.8 * speedEnv;
        const res = terrain.stepGroundEntity(
          npc.x,
          npc.y,
          npc.z,
          npc.dodgeDirX * dodgeSpd,
          npc.dodgeDirZ * dodgeSpd,
          stepDt
        );
        npc.x = res.x;
        npc.y = res.y;
        npc.z = res.z;
        npc.vx = res.vx;
        npc.vz = res.vz;

        if (npc.dodgePendingCounter && npc.dodgeProgress >= 0.45 && npc.combatTargetId) {
          npc.dodgePendingCounter = false;
          const rawWeapon = getWeaponTypeFromSelected(npc.selectedBlock);
          const handMode: CounterAttackHandMode = rawWeapon === 'arrow' ? 'unarmed' : rawWeapon;
          const dir =
            npc.dodgeType === 'left' ||
            npc.dodgeType === 'right' ||
            npc.dodgeType === 'back' ||
            npc.dodgeType === 'front'
              ? npc.dodgeType
              : 'back';
          const tgtPos =
            npc.combatTargetId === 'player'
              ? { x: playerX, y: playerY, z: playerZ }
              : this.npcs.get(npc.combatTargetId);
          if (tgtPos) {
            const lx = tgtPos.x - npc.x;
            const lz = tgtPos.z - npc.z;
            const lLen = Math.hypot(lx, lz) || 1;
            npc.counterLungeDirX = lx / lLen;
            npc.counterLungeDirZ = lz / lLen;
            npc.targetYaw = Math.atan2(lx, lz);
            npc.yaw = npc.targetYaw;
          }
          npc.dodgeType = 'none';
          npc.dodgeTimer = 0;
          npc.stamina = Math.max(0, npc.stamina - 16);
          npc.counterAttackDir = dir;
          npc.counterAttackHandMode = handMode;
          npc.counterTimer = 0;
          npc.counterAttackDuration = handMode === 'sword' ? 0.42 : 0.48;
          npc.counterAttackProgress = 0;
          npc.counterAttackTriggerCount += 1;
          npc.counterHitSent = false;
          npc.activeExpression = 'angry_intense';
          npc.expressionTimer = 0.7;
          SoundEngine.playCounterAttackSound(handMode, 0.85);
          continue;
        }

        if (npc.dodgeTimer >= npc.dodgeDuration) {
          npc.dodgeType = 'none';
          npc.dodgeTimer = 0;
          npc.dodgeProgress = 0;
        }
        continue;
      }

      // Active Counter-Attack Lunge & Delivery
      if (npc.counterAttackDir !== 'none') {
        npc.counterTimer += stepDt;
        npc.counterAttackProgress = Math.min(
          1,
          npc.counterTimer / Math.max(0.01, npc.counterAttackDuration)
        );
        const cu = npc.counterAttackProgress;
        const lungeEnv =
          cu < 0.20
            ? Math.sin((cu / 0.20) * (Math.PI * 0.5)) * 0.8
            : cu < 0.50
            ? 1.0 - 0.5 * ((cu - 0.20) / 0.30)
            : Math.pow(Math.max(0, 1 - (cu - 0.50) / 0.50), 1.8) * 0.45;
        const lungeSpd = 9.2 * lungeEnv;
        const res = terrain.stepGroundEntity(
          npc.x,
          npc.y,
          npc.z,
          npc.counterLungeDirX * lungeSpd,
          npc.counterLungeDirZ * lungeSpd,
          stepDt
        );
        npc.x = res.x;
        npc.y = res.y;
        npc.z = res.z;
        npc.vx = res.vx;
        npc.vz = res.vz;

        if (!npc.counterHitSent && cu >= 0.28 && npc.combatTargetId) {
          npc.counterHitSent = true;
          const skill = getSwordSkillProfile(npc.swordLevel);
          const weaponType = getWeaponTypeFromSelected(npc.selectedBlock);
          const isNpcUnarmedCounter = weaponType === 'unarmed';
          const baseAtk = getEffectiveAttackDamage(npc.selectedBlock, npc.equippedTools);
          const dmg = isNpcUnarmedCounter
            ? 2
            : Math.max(4, Math.round(baseAtk.damage * skill.damageMult * 1.45));
          this.deliverMeleeAttackToTarget(
            npc,
            npc.combatTargetId,
            dmg,
            weaponType,
            true,
            { x: playerX, y: playerY, z: playerZ }
          );
        }

        if (npc.counterTimer >= npc.counterAttackDuration) {
          npc.counterAttackDir = 'none';
          npc.counterTimer = 0;
          npc.counterAttackProgress = 0;
        }
        continue;
      }

      // 1. Talking Mode
      const yawToPlayer = Math.atan2(dxToPlayer, dzToPlayer);
      if (npc.state === 'talking') {
        npc.isMoving = false;
        npc.isSprinting = false;
        npc.isBlocking = false;
        npc.vx = 0;
        npc.vz = 0;
        npc.targetYaw = yawToPlayer;
        npc.yaw = npc.yaw + wrapAngle(npc.targetYaw - npc.yaw) * dampFactor(6.5, stepDt);
        const pitchToPlayer = Math.atan2(-dyToPlayer, Math.max(0.5, distToPlayer));
        npc.pitch = Math.max(-0.5, Math.min(0.5, pitchToPlayer * 0.7));
        npc.headYawRelative = wrapAngle(yawToPlayer - npc.yaw) * 0.5;
        npc.activeExpression = 'happy_mild';
        if (npc.stateTimer <= 0 && distToPlayer > 6.5) {
          npc.state = 'idle';
          npc.stateTimer = 2.0;
          npc.expressionOverride = 'auto';
          npc.activeExpression = 'neutral';
        }
        continue;
      }

      // 2. Intelligent Tactical Sword & Shield Combat AI (Zero Continuous Circling)
      if (npc.combatTargetId) {
        const targetNpc =
          npc.combatTargetId === 'player' ? null : this.npcs.get(npc.combatTargetId) ?? null;
        const targetObj =
          npc.combatTargetId === 'player'
            ? { x: playerX, y: playerY, z: playerZ, active: true }
            : targetNpc && !targetNpc.isDead && targetNpc.finisherRole === 'none' && targetNpc.yieldTimer <= 0
            ? { x: targetNpc.x, y: targetNpc.y, z: targetNpc.z, active: true }
            : null;

        if (!targetObj) {
          npc.combatTargetId = null;
          npc.combatHostile = false;
          npc.isBlocking = false;
          npc.shieldRaiseTimer = 0;
          npc.pendingAttackTimer = 0;
          npc.comboChainRemaining = 0;
          npc.combatPhase = 'hold_stance';
          npc.state = 'idle';
          npc.stateTimer = 2.0;
        } else {
          npc.state = 'fighting';
          const skill = getSwordSkillProfile(npc.swordLevel);
          const dxT = targetObj.x - npc.x;
          const dyT = targetObj.y - npc.y;
          const dzT = targetObj.z - npc.z;
          const distT = Math.hypot(dxT, dzT);
          const yawT = Math.atan2(dxT, dzT);
          npc.targetYaw = yawT;
          npc.yaw = npc.yaw + wrapAngle(yawT - npc.yaw) * dampFactor(12.5, stepDt);
          npc.headYawRelative = THREE_CLAMP(wrapAngle(yawT - npc.yaw) * 0.6, -0.45, 0.45);
          npc.pitch = THREE_CLAMP(Math.atan2(-dyT, Math.max(0.8, distT)) * 0.65, -0.45, 0.45);

          // Give up combat cleanly if player hides / breaks LoS or runs far away
          let combatHasLos = distT < 3.4;
          if (!combatHasLos && distT < 26) {
            const targetEyeY =
              npc.combatTargetId === 'player'
                ? targetObj.y + (stealthRt.isProne ? 0.35 : stealthRt.isCrouching ? 1.05 : 1.55)
                : targetObj.y + 1.45;
            combatHasLos = hasVoxelLineOfSight(
              npc.x,
              npc.y + 1.55,
              npc.z,
              targetObj.x,
              targetEyeY,
              targetObj.z,
              worldMods
            );
          }

          if (npc.combatTargetId === 'player') {
            npc.alertState = 'combat';
            npc.suspicion = 1.0;

            // Squad shout alert propagates to guards once reflex reaction window clears
            if (!npc.alertShoutSent && npc.alertReactionTimer <= 0) {
              npc.alertShoutSent = true;
              stealth.emitNoise(npc.x, npc.y, npc.z, 17.5, 0.95, 'alert_shout', 1.2);
              for (const ally of this.npcs.values()) {
                if (
                  ally.id === npc.id ||
                  ally.isDead ||
                  ally.isFollowingPlayer ||
                  !ally.aggroOnSight ||
                  ally.alertState === 'unconscious' ||
                  ally.alertState === 'held_up' ||
                  ally.combatTargetId
                ) {
                  continue;
                }
                const dAlly = Math.hypot(ally.x - npc.x, ally.z - npc.z);
                if (dAlly <= 16.5) {
                  ally.combatTargetId = 'player';
                  ally.combatHostile = true;
                  ally.alertState = 'combat';
                  ally.suspicion = 1.0;
                  ally.alertShoutSent = true;
                  ally.state = 'fighting';
                  this.ensureNPCArmedForCombat(ally);
                }
              }
            }

            if (combatHasLos) {
              npc.lostSightTimer = 0;
              npc.investigateX = playerX;
              npc.investigateY = playerY;
              npc.investigateZ = playerZ;
            } else {
              npc.lostSightTimer += stepDt;
            }

            // During Reflex reaction grace or blind smoke/cover wait, guard pauses attacks briefly
            if (npc.alertReactionTimer > 0) {
              npc.pendingAttackTimer = 0;
              npc.isMoving = false;
              npc.vx = 0;
              npc.vz = 0;
              npc.activeExpression = 'surprised_intense';
              continue;
            }

            if (distT > 26 || (npc.lostSightTimer > 7.5 && distT > 9.0)) {
              npc.combatTargetId = null;
              npc.combatHostile = false;
              npc.isBlocking = false;
              npc.shieldRaiseTimer = 0;
              npc.pendingAttackTimer = 0;
              npc.comboChainRemaining = 0;
              npc.combatPhase = 'hold_stance';
              npc.alertState = 'investigating';
              npc.suspicion = 0.72;
              npc.investigateTimer = 6.5;
              npc.lostSightTimer = 0;
              npc.state = 'walking';
              npc.activeExpression = 'determined';
              continue;
            }
          } else if (distT > 26) {
            npc.combatTargetId = null;
            npc.combatHostile = false;
            npc.isBlocking = false;
            npc.shieldRaiseTimer = 0;
            npc.pendingAttackTimer = 0;
            npc.comboChainRemaining = 0;
            npc.combatPhase = 'hold_stance';
            npc.state = 'idle';
            npc.activeExpression = 'neutral';
            continue;
          }

          const hasShield =
            isShieldItem(npc.equippedArmor.shield) || isShieldItem(npc.selectedBlock);
          if (npc.shieldRaiseTimer > 0) {
            npc.shieldRaiseTimer = Math.max(0, npc.shieldRaiseTimer - stepDt);
            npc.isBlocking = hasShield && npc.shieldRaiseTimer > 0 && npc.stamina > 4;
          } else {
            npc.isBlocking = false;
          }

          if (npc.combatPhaseTimer > 0) npc.combatPhaseTimer = Math.max(0, npc.combatPhaseTimer - stepDt);
          if (npc.combatDecisionTimer > 0) npc.combatDecisionTimer = Math.max(0, npc.combatDecisionTimer - stepDt);

          // Read opponent live combat telemetry (Player or Opponent NPC)
          let targetIsSwinging = false;
          let targetIsBlocking = false;
          let targetStaminaRatio = 1.0;
          let targetIsRecovering = false;
          if (npc.combatTargetId === 'player') {
            targetIsSwinging = this.playerCombatTelemetry.isSwingingSword;
            targetIsBlocking = this.playerCombatTelemetry.isBlocking;
            targetStaminaRatio = this.playerCombatTelemetry.staminaRatio;
            targetIsRecovering = this.playerCombatTelemetry.isRecovering;
          } else if (targetNpc) {
            targetIsSwinging =
              targetNpc.pendingAttackTimer > 0 || targetNpc.counterAttackDir !== 'none';
            targetIsBlocking = targetNpc.isBlocking;
            targetStaminaRatio = targetNpc.stamina / Math.max(1, targetNpc.maxStamina);
            targetIsRecovering =
              !targetIsSwinging &&
              !targetIsBlocking &&
              targetNpc.attackCooldownTimer > 0.35 &&
              targetStaminaRatio < 0.35;
          }

          const targetJustFinishedSwing = npc.combatTargetWasSwinging && !targetIsSwinging;
          npc.combatTargetWasSwinging = targetIsSwinging;
          if (targetIsBlocking && distT < 3.5) {
            npc.combatTargetBlockedTime += stepDt;
          } else {
            npc.combatTargetBlockedTime = Math.max(0, npc.combatTargetBlockedTime - stepDt * 1.6);
          }

          // Deliver timed melee hit precisely when the wider sword slash crosses target
          if (npc.pendingAttackTimer > 0) {
            npc.pendingAttackTimer -= stepDt;
            if (npc.pendingAttackTimer <= 0) {
              npc.pendingAttackTimer = 0;
              const wType = getWeaponTypeFromSelected(npc.selectedBlock);
              this.deliverMeleeAttackToTarget(
                npc,
                npc.combatTargetId,
                npc.pendingAttackDamage,
                wType,
                false,
                { x: playerX, y: playerY, z: playerZ }
              );
              if (npc.comboChainRemaining <= 0 && npc.combatPhase === 'commit_attack') {
                npc.combatPhase = 'hold_stance';
                npc.combatPhaseTimer = 0.28 + Math.random() * 0.24;
              }
            }
          }

          // A. Reactive Defense & Clash Intelligence when Opponent Swings
          if (
            targetIsSwinging &&
            distT <= 3.25 &&
            npc.pendingAttackTimer <= 0 &&
            npc.combatDecisionTimer <= 0
          ) {
            npc.combatDecisionTimer = Math.max(0.14, skill.reactionDelay * 0.85);
            const reactionRoll = Math.random();
            if (hasShield && npc.stamina >= 12 && reactionRoll < skill.blockChance * 0.85) {
              npc.combatPhase = 'guard_hold';
              npc.combatPhaseTimer = 0.58 + Math.random() * 0.32;
              npc.shieldRaiseTimer = npc.combatPhaseTimer;
              npc.isBlocking = true;
            } else if (
              skill.level >= 10 &&
              npc.dodgeCooldownTimer <= 0 &&
              npc.stamina >= 22 &&
              reactionRoll < skill.dodgeChance * 0.65
            ) {
              const evades: Array<'left' | 'right' | 'back'> = ['left', 'right', 'back'];
              const chosenEvade = evades[Math.floor(Math.random() * evades.length)];
              const queueRiposte =
                chosenEvade !== 'back' &&
                skill.level >= 14 &&
                npc.stamina >= 34 &&
                Math.random() < skill.counterChance * 0.78;
              this.triggerNPCDodge(npc, chosenEvade, targetObj.x, targetObj.z, queueRiposte);
              continue;
            } else if (
              skill.level >= 22 &&
              npc.attackCooldownTimer <= 0.14 &&
              npc.stamina >= 16 &&
              distT <= 2.45 &&
              Math.random() < 0.36
            ) {
              // Aggressive veteran/master clash attempt
              npc.attackCooldownTimer = 0;
            }
          }

          // B. Punish Openings (Opponent whiffed/finished swing or exhausted)
          if (
            (targetJustFinishedSwing || targetIsRecovering || targetStaminaRatio < 0.24) &&
            distT <= 2.75 &&
            npc.pendingAttackTimer <= 0 &&
            npc.stamina >= 14 &&
            !targetIsBlocking
          ) {
            npc.attackCooldownTimer = Math.min(
              npc.attackCooldownTimer,
              0.12 + skill.reactionDelay * 0.25
            );
            if (npc.combatPhase === 'guard_hold' || npc.combatPhase === 'hold_stance') {
              npc.combatPhaseTimer = Math.min(npc.combatPhaseTimer, 0.12);
            }
          }

          // C. Tactical Attack Decisions inside Strike Reach (<= 2.55m)
          const strikeReach = npc.combatPhase === 'press_step' ? 2.65 : 2.48;
          if (
            distT <= strikeReach &&
            npc.attackCooldownTimer <= 0 &&
            npc.pendingAttackTimer <= 0 &&
            npc.combatPhase !== 'retreat_breath'
          ) {
            // Break prolonged shield turtling with a crisp 1-shot sidestep cut before striking
            if (
              targetIsBlocking &&
              npc.combatTargetBlockedTime > 0.55 &&
              skill.level >= 14 &&
              npc.combatPhase !== 'sidestep_cut' &&
              npc.stamina >= 22 &&
              Math.random() < 0.62
            ) {
              npc.combatPhase = 'sidestep_cut';
              npc.combatPhaseTimer = 0.32;
              npc.strafeDir = Math.random() < 0.5 ? 1 : -1;
              npc.attackCooldownTimer = 0.28;
              npc.isBlocking = false;
              npc.shieldRaiseTimer = 0;
            } else if (npc.stamina >= 11) {
              npc.isBlocking = false;
              npc.shieldRaiseTimer = 0;
              npc.stamina = Math.max(0, npc.stamina - 10);
              npc.swingTriggerCount += 1;

              const baseAtk = getEffectiveAttackDamage(npc.selectedBlock, npc.equippedTools);
              const isNpcUnarmed =
                getWeaponTypeFromSelected(npc.selectedBlock) === 'unarmed';
              const nextComboIdx =
                npc.comboChainRemaining > 0
                  ? ((npc.combatComboIndex + 1) % (isNpcUnarmed ? 4 : 3))
                  : 0;
              npc.combatComboIndex = nextComboIdx;

              const comboPowerMult = isNpcUnarmed
                ? (nextComboIdx === 3 ? 1.28 : nextComboIdx === 2 ? 1.18 : nextComboIdx === 1 ? 1.12 : 0.96)
                : (nextComboIdx === 2 ? 1.24 : nextComboIdx === 1 ? 1.06 : 1.0);
              npc.pendingAttackDamage = isNpcUnarmed
                ? Math.min(2, Math.max(1, Math.round(baseAtk.damage * Math.min(1, skill.damageMult * comboPowerMult))))
                : Math.max(
                    2,
                    Math.round(baseAtk.damage * skill.damageMult * comboPowerMult)
                  );
              // Synced to freestyle boxing punches when unarmed, or wide sword windups when armed
              npc.pendingAttackTimer = isNpcUnarmed
                ? (nextComboIdx === 0 ? 0.13 : nextComboIdx === 1 ? 0.17 : nextComboIdx === 2 ? 0.19 : 0.22)
                : (nextComboIdx === 2 ? 0.34 : nextComboIdx === 1 ? 0.24 : 0.25);

              if (npc.comboChainRemaining > 0) {
                npc.comboChainRemaining -= 1;
                npc.attackCooldownTimer = isNpcUnarmed
                  ? (nextComboIdx === 0 ? 0.28 : nextComboIdx === 3 ? 0.42 : 0.34)
                  : (nextComboIdx === 1 ? 0.52 : 0.44);
              } else {
                const startCombo =
                  Math.random() <
                  Math.min(0.88, skill.comboFollowChance * npc.combatAggression);
                npc.comboChainRemaining = startCombo
                  ? skill.level >= 26 && Math.random() < 0.62
                    ? (isNpcUnarmed ? 3 : 2)
                    : 1
                  : 0;
                npc.attackCooldownTimer =
                  npc.comboChainRemaining > 0
                    ? (isNpcUnarmed ? 0.30 : 0.44)
                    : skill.attackCooldown * (0.85 + Math.random() * 0.40);
              }

              npc.combatPhase = 'commit_attack';
              npc.combatPhaseTimer = isNpcUnarmed
                ? (nextComboIdx === 3 ? 0.52 : 0.42)
                : (nextComboIdx === 2 ? 0.66 : 0.54);
            }
          }

          // D. Tactical Phase Update & Grounded Non-Circling Footwork
          const fwdX = dxT / (distT || 1);
          const fwdZ = dzT / (distT || 1);
          const sideX = -fwdZ;
          const sideZ = fwdX;
          let moveDirX = 0;
          let moveDirZ = 0;

          if (npc.pendingAttackTimer > 0) {
            // Lunge forward intentionally during early windup if slightly far; plant firmly on strike release!
            npc.combatPhase = 'commit_attack';
            if (distT > 1.66 && npc.pendingAttackTimer > 0.08) {
              moveDirX = fwdX;
              moveDirZ = fwdZ;
              npc.isSprinting = false;
              npc.walkSpeed = 2.45;
            }
          } else if (distT > 2.55) {
            npc.combatPhase = 'approach';
            moveDirX = fwdX;
            moveDirZ = fwdZ;
            npc.isSprinting = distT > 4.1 && npc.stamina > 26 && !npc.isBlocking;
            npc.walkSpeed = npc.isSprinting ? 4.85 : npc.isBlocking ? 2.15 : 3.05;
          } else if (distT < 1.18) {
            // Crowded chest-to-chest: take one direct step straight back (never orbit sideways!)
            npc.combatPhase = 'retreat_breath';
            npc.combatPhaseTimer = Math.max(npc.combatPhaseTimer, 0.25);
            moveDirX = -fwdX;
            moveDirZ = -fwdZ;
            npc.isSprinting = false;
            npc.walkSpeed = 2.35;
          } else {
            // Inside duel range (1.18m..2.55m): hold planted stance or execute brief intentional tactical moves
            if (npc.combatPhase === 'approach') {
              npc.combatPhase = 'hold_stance';
              npc.combatPhaseTimer = 0.22 + Math.random() * 0.28;
            }

            if (npc.combatPhaseTimer <= 0) {
              if (npc.stamina < 20) {
                npc.combatPhase = 'retreat_breath';
                npc.combatPhaseTimer = 0.48 + Math.random() * 0.25;
              } else if (
                hasShield &&
                npc.attackCooldownTimer > 0.35 &&
                npc.stamina > 22 &&
                Math.random() < skill.blockChance * 0.68
              ) {
                npc.combatPhase = 'guard_hold';
                npc.combatPhaseTimer = 0.55 + Math.random() * 0.40;
                npc.shieldRaiseTimer = npc.combatPhaseTimer;
                npc.isBlocking = true;
              } else if (distT > 2.08 && npc.attackCooldownTimer < 0.45) {
                npc.combatPhase = 'press_step';
                npc.combatPhaseTimer = 0.28 + Math.random() * 0.16;
              } else {
                npc.combatPhase = 'hold_stance';
                npc.combatPhaseTimer = 0.40 + Math.random() * 0.45;
              }
            }

            if (npc.combatPhase === 'sidestep_cut') {
              moveDirX = sideX * npc.strafeDir * 0.85 + fwdX * 0.45;
              moveDirZ = sideZ * npc.strafeDir * 0.85 + fwdZ * 0.45;
              npc.isSprinting = false;
              npc.walkSpeed = 2.95;
            } else if (npc.combatPhase === 'press_step' && distT > 1.72) {
              moveDirX = fwdX;
              moveDirZ = fwdZ;
              npc.isSprinting = false;
              npc.walkSpeed = 1.95;
            } else if (npc.combatPhase === 'retreat_breath' && distT < 2.32 && npc.stamina < 36) {
              moveDirX = -fwdX;
              moveDirZ = -fwdZ;
              npc.isSprinting = false;
              npc.walkSpeed = 1.85;
            } else {
              // Planted combat stance! Feet stay firmly anchored facing opponent
              moveDirX = 0;
              moveDirZ = 0;
              npc.isSprinting = false;
            }
          }

          const moveLen = Math.hypot(moveDirX, moveDirZ);
          if (moveLen > 0.15) {
            const vxCmd = (moveDirX / moveLen) * npc.walkSpeed;
            const vzCmd = (moveDirZ / moveLen) * npc.walkSpeed;
            const prevY = npc.y;
            const res = terrain.stepGroundEntity(npc.x, npc.y, npc.z, vxCmd, vzCmd, stepDt);
            const moved = Math.hypot(res.x - npc.x, res.z - npc.z);
            npc.x = res.x;
            npc.y = res.y;
            npc.z = res.z;
            npc.vx = res.vx;
            npc.vz = res.vz;
            npc.vy = (res.y - prevY) / Math.max(0.001, stepDt);
            npc.isMoving = moved > 0.002;
            npc.onGround = true;
            if (npc.isMoving) {
              npc.walkPhase += stepDt * (npc.isSprinting ? 12.2 : 8.6);
            }
          } else {
            npc.vx = 0;
            npc.vz = 0;
            npc.vy = 0;
            npc.isMoving = false;
            npc.isSprinting = false;
          }

          // Dynamic Battle Facial Expressions (Pain / Anger / Fear / Fatigue / Focus)
          if (npc.expressionTimer <= 0) {
            const hpRatio = npc.health / Math.max(1, npc.maxHealth);
            if (npc.stamina < 16) {
              npc.activeExpression =
                Math.sin(performance.now() * 0.008) >= 0 ? 'deep_inhale' : 'exhausted';
            } else if (hpRatio <= 0.26) {
              npc.activeExpression = 'scared';
            } else if (npc.pendingAttackTimer > 0 || npc.combatPhase === 'commit_attack') {
              npc.activeExpression = hpRatio < 0.65 ? 'angry_intense' : 'determined_intense';
            } else if (npc.isBlocking || npc.combatPhase === 'guard_hold') {
              npc.activeExpression = 'focused_intense';
            } else if (npc.combatPhase === 'sidestep_cut') {
              npc.activeExpression = 'focused';
            } else if (hpRatio < 0.65) {
              npc.activeExpression = 'angry';
            } else {
              npc.activeExpression = 'determined';
            }
          }
          continue;
        }
      }

      // 3. MGSV Vision Cone + Acoustic Hearing + Investigation Loop
      if (!npc.isFollowingPlayer) {
        // A. Acoustic Perception (Decoys, Wall Knocks, Sprinting, Mining, Dives)
        for (let ni = 0; ni < activeNoises.length; ni++) {
          const ev = activeNoises[ni];
          if (ev.id <= npc.lastHeardNoiseId) continue;
          const nd = Math.hypot(ev.x - npc.x, ev.z - npc.z);
          if (nd > ev.radius) continue;
          npc.lastHeardNoiseId = ev.id;

          if (ev.source === 'decoy' || ev.source === 'wall_knock') {
            npc.investigateX = ev.x;
            npc.investigateY = ev.y;
            npc.investigateZ = ev.z;
            npc.investigateTimer = 7.5;
            npc.alertState = 'investigating';
            npc.suspicion = Math.max(npc.suspicion, 0.56);
            npc.state = 'walking';
            npc.activeExpression = 'surprised';
            npc.expressionTimer = 1.4;
            SoundEngine.playStealthSuspicionSound(0.74);
            break;
          } else if (ev.source !== 'alert_shout') {
            const proximity = 1 - nd / Math.max(1, ev.radius);
            const gain = ev.strength * (0.28 + proximity * 0.55);
            const prevSusp = npc.suspicion;
            npc.suspicion = Math.min(0.92, npc.suspicion + gain);
            npc.investigateX = ev.x;
            npc.investigateY = ev.y;
            npc.investigateZ = ev.z;
            if (npc.suspicion >= 0.45) {
              npc.alertState = 'investigating';
              npc.investigateTimer = 6.0;
              npc.state = 'walking';
              if (prevSusp < 0.45) {
                SoundEngine.playStealthSuspicionSound(0.66);
              }
            } else if (npc.suspicion >= 0.18) {
              npc.alertState = 'suspicious';
              npc.targetYaw = Math.atan2(ev.x - npc.x, ev.z - npc.z);
            }
          }
        }

        // B. Isolated Sight-Aggression Vision Cone (only for NPCs with aggroOnSight enabled)
        let seesPlayerNow = false;
        let maxSightRange = 0;
        if (npc.aggroOnSight) {
          maxSightRange = 4.8 + (stealthRt.visibilityIndex / 100) * 19.5;
          if (distToPlayer <= maxSightRange) {
            const invD = 1 / Math.max(0.01, distToPlayer);
            const toPlayerX = dxToPlayer * invD;
            const toPlayerZ = dzToPlayer * invD;
            const fwdX = Math.sin(npc.yaw);
            const fwdZ = Math.cos(npc.yaw);
            const coneDot = fwdX * toPlayerX + fwdZ * toPlayerZ;
            const peripheralDetect = distToPlayer < 2.25 && (!stealthRt.isProne || stealthRt.visibilityIndex > 35);
            if (coneDot > 0.46 || peripheralDetect) {
              const pEyeY =
                playerY + (stealthRt.isProne ? 0.32 : stealthRt.isCrouching ? 1.02 : 1.54);
              if (
                hasVoxelLineOfSight(
                  npc.x,
                  npc.y + 1.54,
                  npc.z,
                  playerX,
                  pEyeY,
                  playerZ,
                  worldMods
                )
              ) {
                seesPlayerNow = true;
              }
            }
          }
        }

        if (seesPlayerNow) {
          const visFactor = 0.25 + (stealthRt.visibilityIndex / 100) * 1.15;
          const rangeFactor = Math.max(0.22, 1.15 - distToPlayer / Math.max(6, maxSightRange + 2));
          // Cover hides body mass cleanly unless actively peeking far out
          const coverAtten =
            stealthRt.wallCover.active && stealthRt.wallCover.peekDir === 0 ? 0.35 : 1.0;
          const prevSusp = npc.suspicion;
          const gainRate = 0.95 * visFactor * rangeFactor * coverAtten;
          npc.suspicion = Math.min(1.0, npc.suspicion + gainRate * stepDt);
          npc.investigateX = playerX;
          npc.investigateY = playerY;
          npc.investigateZ = playerZ;

          if (npc.suspicion >= 1.0) {
            // Spotted! Trigger Reflex slow-motion window when close/sudden
            npc.alertState = 'combat';
            npc.combatTargetId = 'player';
            npc.combatHostile = true;
            npc.alertShoutSent = false;
            npc.lostSightTimer = 0;
            npc.state = 'fighting';
            npc.combatPhase = 'approach';
            npc.combatPhaseTimer = 0.35;
            npc.activeExpression = 'surprised_intense';
            npc.expressionTimer = 0.9;
            this.ensureNPCArmedForCombat(npc);
            const triggeredReflex = distToPlayer < 16.5 ? stealth.triggerReflexMode(npc.id) : false;
            npc.alertReactionTimer = triggeredReflex ? 0.62 : 0.35;
            SoundEngine.playStealthAlertStingSound(0.92);
            continue;
          } else if (npc.suspicion >= 0.48) {
            if (prevSusp < 0.48) {
              SoundEngine.playStealthSuspicionSound(0.8);
            }
            npc.alertState = 'investigating';
            npc.investigateTimer = 6.2;
            npc.state = 'walking';
            npc.targetYaw = yawToPlayer;
          } else if (npc.suspicion >= 0.14) {
            npc.alertState = 'suspicious';
            npc.targetYaw = yawToPlayer;
          }
        } else {
          // Cool down suspicion smoothly when broken behind walls/bushes
          if (npc.investigateTimer > 0) {
            npc.investigateTimer = Math.max(0, npc.investigateTimer - stepDt);
            if (npc.investigateTimer <= 0 && npc.alertState === 'investigating') {
              npc.alertState = 'suspicious';
            }
          } else if (npc.suspicion > 0) {
            npc.suspicion = Math.max(0, npc.suspicion - stepDt * 0.24);
            if (npc.suspicion <= 0.12) {
              npc.suspicion = 0;
              npc.alertState = 'calm';
            } else if (npc.suspicion < 0.48) {
              npc.alertState = 'suspicious';
            }
          }
        }
      } else {
        npc.alertState = 'calm';
        npc.suspicion = 0;
      }

      // 4. Investigation / Peaceful Idle / Follow / Patrol
      if (npc.triumphTimer > 0 && npc.expressionTimer <= 0) {
        npc.activeExpression = 'happy_intense';
      } else if (npc.expressionTimer <= 0) {
        npc.activeExpression =
          npc.alertState === 'investigating'
            ? 'focused'
            : npc.alertState === 'suspicious'
            ? 'surprised'
            : 'neutral';
      }

      if (npc.isFollowingPlayer) {
        if (distToPlayer > 3.2) {
          npc.state = 'walking';
          npc.targetYaw = yawToPlayer;
          npc.isSprinting = distToPlayer > 9.5;
          npc.walkSpeed = npc.isSprinting ? 4.4 : 2.25;
        } else {
          npc.state = 'idle';
          npc.isMoving = false;
          npc.isSprinting = false;
          npc.targetYaw = yawToPlayer;
        }
      } else if (npc.alertState === 'investigating') {
        const ix = npc.investigateX - npc.x;
        const iz = npc.investigateZ - npc.z;
        const iDist = Math.hypot(ix, iz);
        npc.targetYaw = iDist > 0.15 ? Math.atan2(ix, iz) : npc.targetYaw;
        if (iDist > 1.35) {
          npc.state = 'walking';
          npc.isSprinting = false;
          npc.walkSpeed = 1.95;
        } else {
          npc.state = 'idle';
          npc.isMoving = false;
          npc.isSprinting = false;
          // Scan left/right around suspicious spot
          npc.headYawRelative = Math.sin(performance.now() * 0.0028) * 0.55;
        }
      } else if (npc.alertState === 'suspicious' && npc.suspicion >= 0.16) {
        npc.state = 'idle';
        npc.isMoving = false;
        npc.isSprinting = false;
        npc.walkSpeed = 0;
      } else if (npc.stateTimer <= 0) {
        if (npc.state === 'walking') {
          npc.state = 'idle';
          npc.stateTimer = 2.2 + Math.random() * 3.8;
          npc.isSprinting = false;
        } else {
          npc.state = 'walking';
          npc.stateTimer = 2.6 + Math.random() * 4.5;
          npc.targetYaw = npc.yaw + (Math.random() - 0.5) * 2.4;
          npc.isSprinting = Math.random() < 0.14;
          npc.walkSpeed = npc.isSprinting ? 3.8 : 1.55 + Math.random() * 0.55;
        }
      }

      npc.yaw =
        npc.yaw +
        wrapAngle(npc.targetYaw - npc.yaw) * dampFactor(npc.isSprinting ? 8.5 : 5.2, stepDt);

      if (npc.alertState !== 'investigating') {
        if (npc.state === 'idle' && distToPlayer < 5.5) {
          const rel = wrapAngle(yawToPlayer - npc.yaw);
          if (Math.abs(rel) < 1.25) {
            npc.headYawRelative = rel * 0.45;
            npc.pitch = Math.max(
              -0.4,
              Math.min(0.4, Math.atan2(-dyToPlayer, Math.max(0.8, distToPlayer)) * 0.5)
            );
          } else {
            npc.headYawRelative *= Math.max(0, 1 - stepDt * 4.0);
            npc.pitch *= Math.max(0, 1 - stepDt * 4.0);
          }
        } else {
          npc.headYawRelative *= Math.max(0, 1 - stepDt * 5.0);
          npc.pitch *= Math.max(0, 1 - stepDt * 5.0);
        }
      }

      if (npc.state === 'walking') {
        const dirX = Math.sin(npc.yaw) * npc.walkSpeed;
        const dirZ = Math.cos(npc.yaw) * npc.walkSpeed;
        const prevY = npc.y;
        const res = terrain.stepGroundEntity(npc.x, npc.y, npc.z, dirX, dirZ, stepDt);
        const movedHoriz = Math.hypot(res.x - npc.x, res.z - npc.z);
        npc.x = res.x;
        npc.y = res.y;
        npc.z = res.z;
        npc.vx = res.vx;
        npc.vz = res.vz;
        npc.vy = (res.y - prevY) / Math.max(0.001, stepDt);
        npc.onGround = true;
        npc.isMoving = movedHoriz > 0.002;
        if (npc.isMoving) {
          npc.walkPhase += stepDt * (npc.isSprinting ? 12.2 : 8.4);
        }
        if (res.blocked) {
          npc.targetYaw = npc.yaw + (Math.random() < 0.5 ? 1.45 : -1.45);
          if (npc.alertState === 'investigating') {
            npc.investigateTimer = Math.min(npc.investigateTimer, 1.2);
          } else if (Math.random() < 0.35 && !npc.isFollowingPlayer) {
            npc.state = 'idle';
            npc.stateTimer = 1.6 + Math.random() * 2.0;
            npc.isMoving = false;
            npc.isSprinting = false;
          }
        }
      } else {
        npc.vx = 0;
        npc.vy = 0;
        npc.vz = 0;
        npc.isMoving = false;
        npc.isSprinting = false;
        npc.onGround = true;
      }
    }
  }
}

