import { SoundEngine } from '../../audio/SoundEngine';
import { emitBloodDroplets } from '../../components/BlockBreakParticles';
import { computeAnatomicalBloodHit } from '../../character/CharacterBloodSystem';
import { AnimalTerrainCache, wrapAngle } from '../AnimalTerrainCache';
import { getArmorDefenseStats, isShieldItem } from '../ArmorRegistry';
import {
  FINISHER_VARIANT_SPECS,
  getSwordSkillProfile,
  getWeaponTypeFromSelected,
  type NPCDefenseOutcome,
  type NPCEntity,
  type PlayerIncomingAttackInfo,
} from './NPCTypesAndSkills';

export interface NPCCombatCallbacks {
  npcs: Map<string, NPCEntity>;
  awardSwordXp: (npc: NPCEntity, amount: number) => void;
  ensureNPCArmedForCombat: (npc: NPCEntity) => void;
  notify: () => void;
}

export function applyNPCDodge(
    npc: NPCEntity,
    dir: 'left' | 'right' | 'back' | 'front',
    fromX: number,
    fromZ: number,
    queueCounter: boolean
  ): void {
    const dx = npc.x - fromX;
    const dz = npc.z - fromZ;
    const len = Math.hypot(dx, dz) || 1;
    const awayX = dx / len;
    const awayZ = dz / len;
    const rightX = -awayZ;
    const rightZ = awayX;

    let moveX = awayX;
    let moveZ = awayZ;
    if (dir === 'left') {
      moveX = -rightX * 0.92 + awayX * 0.25;
      moveZ = -rightZ * 0.92 + awayZ * 0.25;
    } else if (dir === 'right') {
      moveX = rightX * 0.92 + awayX * 0.25;
      moveZ = rightZ * 0.92 + awayZ * 0.25;
    } else if (dir === 'front') {
      moveX = -awayX;
      moveZ = -awayZ;
    }
    const mLen = Math.hypot(moveX, moveZ) || 1;

    npc.stamina = Math.max(0, npc.stamina - 16);
    npc.dodgeType = dir;
    npc.dodgeTimer = 0;
    npc.dodgeDuration = dir === 'back' ? 0.42 : 0.40;
    npc.dodgeProgress = 0;
    npc.dodgeTriggerCount += 1;
    npc.dodgeDirX = moveX / mLen;
    npc.dodgeDirZ = moveZ / mLen;
    npc.dodgeCooldownTimer = 1.05;
    npc.dodgePendingCounter = queueCounter;
    npc.isBlocking = false;
    npc.shieldRaiseTimer = 0;
    npc.activeExpression = 'focused_intense';
    npc.expressionTimer = 0.55;
    SoundEngine.playDodgeSound(dir, 0.7);
  }

export function beginNPCFinisherChoreography(
  deps: NPCCombatCallbacks,
    attacker: NPCEntity | null,
    victim: NPCEntity | null,
    attackerId: string,
    victimId: string,
    attackerPos: { x: number; y: number; z: number },
    victimPos: { x: number; y: number; z: number }
  ): {
    alignAtkX: number;
    alignAtkY: number;
    alignAtkZ: number;
    alignVicX: number;
    alignVicY: number;
    alignVicZ: number;
    attackerYaw: number;
    victimYaw: number;
    variant: number;
    duration: number;
    sep: number;
  } {
    const terrain = AnimalTerrainCache.getInstance();
    const variant = Math.floor(Math.random() * FINISHER_VARIANT_SPECS.length);
    const spec = FINISHER_VARIANT_SPECS[variant] ?? FINISHER_VARIANT_SPECS[0];
    let dx = victimPos.x - attackerPos.x;
    let dz = victimPos.z - attackerPos.z;
    let len = Math.hypot(dx, dz);
    if (len < 0.05) {
      const fallbackYaw = attacker ? attacker.yaw : victim ? victim.yaw + Math.PI : 0;
      dx = Math.sin(fallbackYaw);
      dz = Math.cos(fallbackYaw);
      len = 1;
    }
    const nx = dx / len;
    const nz = dz / len;
    const sep = spec.sep;
    const midX = attackerPos.x * 0.3 + victimPos.x * 0.7;
    const midZ = attackerPos.z * 0.3 + victimPos.z * 0.7;
    const alignAtkX = midX - nx * (sep * 0.5);
    const alignAtkZ = midZ - nz * (sep * 0.5);
    const alignVicX = midX + nx * (sep * 0.5);
    const alignVicZ = midZ + nz * (sep * 0.5);
    const alignAtkY = terrain.resolveSafeGroundY(alignAtkX, alignAtkZ, attackerPos.y) ?? attackerPos.y;
    const alignVicY = terrain.resolveSafeGroundY(alignVicX, alignVicZ, victimPos.y) ?? victimPos.y;
    const attackerYaw = Math.atan2(nx, nz);
    const victimYaw = wrapAngle(attackerYaw + Math.PI);

    if (attacker) {
      attacker.finisherRole = 'attacker';
      attacker.finisherPartnerId = victimId;
      attacker.finisherVariant = variant;
      attacker.finisherTimer = 0;
      attacker.finisherDuration = spec.duration;
      attacker.finisherProgress = 0;
      attacker.finisherPreHitDone = false;
      attacker.finisherImpaleDone = false;
      attacker.finisherWithdrawDone = false;
      attacker.finisherAlignX = alignAtkX;
      attacker.finisherAlignY = alignAtkY;
      attacker.finisherAlignZ = alignAtkZ;
      attacker.finisherTargetYaw = attackerYaw;
      attacker.combatTargetId = null;
      attacker.combatHostile = false;
      attacker.isBlocking = false;
      attacker.shieldRaiseTimer = 0;
      attacker.pendingAttackTimer = 0;
      attacker.dodgeType = 'none';
      attacker.dodgeTimer = 0;
      attacker.counterAttackDir = 'none';
      attacker.counterTimer = 0;
      attacker.isCrouching = false;
      attacker.isMoving = false;
      attacker.isSprinting = false;
      attacker.vx = 0;
      attacker.vy = 0;
      attacker.vz = 0;
      attacker.state = 'fighting';
      attacker.duelWins += 1;
      attacker.triumphTimer = 2.8;
      attacker.activeExpression = 'angry_intense';
      attacker.expressionTimer = spec.duration + 0.4;
      deps.awardSwordXp(attacker, 55 + (victim ? victim.swordLevel * 3 : 20));
    }

    if (victim) {
      victim.isDead = true;
      victim.health = 0;
      victim.yieldTimer = 0;
      victim.duelLosses += 1;
      victim.finisherRole = 'victim';
      victim.finisherPartnerId = attackerId;
      victim.finisherVariant = variant;
      victim.finisherTimer = 0;
      victim.finisherDuration = spec.duration;
      victim.finisherProgress = 0;
      victim.finisherPreHitDone = false;
      victim.finisherImpaleDone = false;
      victim.finisherWithdrawDone = false;
      victim.finisherAlignX = alignVicX;
      victim.finisherAlignY = alignVicY;
      victim.finisherAlignZ = alignVicZ;
      victim.finisherTargetYaw = victimYaw;
      victim.ragdollActive = false;
      // Variant-aware collapse direction (backwards / forwards / lateral tumble)
      const rightX = -nz;
      const rightZ = nx;
      if (variant === 2) {
        victim.ragdollImpulseX = nx * 1.15 + rightX * 0.45;
        victim.ragdollImpulseZ = nz * 1.15 + rightZ * 0.45;
      } else if (variant === 3) {
        victim.ragdollImpulseX = rightX * 1.45 - nx * 0.75;
        victim.ragdollImpulseZ = rightZ * 1.45 - nz * 0.75;
      } else if (variant === 4) {
        victim.ragdollImpulseX = -rightX * 1.95 + nx * 1.25;
        victim.ragdollImpulseZ = -rightZ * 1.95 + nz * 1.25;
      } else {
        victim.ragdollImpulseX = nx * 2.15;
        victim.ragdollImpulseZ = nz * 2.15;
      }
      victim.combatTargetId = null;
      victim.combatHostile = false;
      victim.isBlocking = false;
      victim.shieldRaiseTimer = 0;
      victim.pendingAttackTimer = 0;
      victim.dodgeType = 'none';
      victim.dodgeTimer = 0;
      victim.counterAttackDir = 'none';
      victim.counterTimer = 0;
      victim.isCrouching = false;
      victim.isMoving = false;
      victim.isSprinting = false;
      victim.vx = 0;
      victim.vy = 0;
      victim.vz = 0;
      victim.state = 'idle';
      victim.activeExpression = 'hurt_intense';
      victim.expressionTimer = 3.2;

      for (const other of this.npcs.values()) {
        if (other.id !== attackerId && other.combatTargetId === victim.id) {
          other.combatTargetId = null;
          other.combatHostile = false;
          other.isBlocking = false;
          other.state = 'idle';
        }
      }
    }

    return {
      alignAtkX,
      alignAtkY,
      alignAtkZ,
      alignVicX,
      alignVicY,
      alignVicZ,
      attackerYaw,
      victimYaw,
      variant,
      duration: spec.duration,
      sep,
    };
  }


export function resolveNPCIncomingAttackCore(
  deps: NPCCombatCallbacks,
    target: NPCEntity,
    attack: PlayerIncomingAttackInfo
  ): NPCDefenseOutcome {
    if (target.isDead || target.finisherRole !== 'none' || target.yieldTimer > 0) {
      return 'dodged';
    }

    const skill = getSwordSkillProfile(target.swordLevel);
    const dx = attack.attackerX - target.x;
    const dz = attack.attackerZ - target.z;
    const dist = Math.hypot(dx, dz) || 1;
    const toAtkX = dx / dist;
    const toAtkZ = dz / dist;
    const fwdX = Math.sin(target.yaw);
    const fwdZ = Math.cos(target.yaw);
    const facingDot = fwdX * toAtkX + fwdZ * toAtkZ;
    const threatInFront = facingDot > (skill.level >= 25 ? -0.35 : -0.15);

    // 1. Active dodge evasion window
    if (target.dodgeType !== 'none' && target.dodgeProgress < 0.72) {
      deps.awardSwordXp(target, 10);
      return 'dodged';
    }

    // Ensure NPC immediately locks attention on attacker if struck peacefully or in duel
    const hadTarget = target.combatTargetId === attack.attackerId;
    if (!target.combatTargetId) {
      target.combatTargetId = attack.attackerId;
      target.combatHostile = true;
      target.state = 'fighting';
      target.expressionOverride = 'auto';
      target.combatPhase = 'hold_stance';
      target.combatPhaseTimer = 0.28;
      target.combatDecisionTimer = 0.14;
      target.combatComboIndex = 0;
      target.combatTargetBlockedTime = 0;
      target.combatTargetWasSwinging = false;
      deps.ensureNPCArmedForCombat(target);
      if (attack.attackerId === 'player') {
        target.affinity = Math.max(0, (target.affinity ?? 50) - 18);
      }
    }

    const yawToAtk = Math.atan2(dx, dz);
    const wieldedType = getWeaponTypeFromSelected(target.selectedBlock);
    const hasShield =
      isShieldItem(target.equippedArmor.shield) || isShieldItem(target.selectedBlock);

    // 2. NPC Sword-vs-Sword Active Parry Defense!
    if (
      wieldedType === 'sword' &&
      attack.weaponType === 'sword' &&
      threatInFront &&
      target.stamina >= 6 &&
      target.counterAttackDir === 'none'
    ) {
      const rollChance = Math.min(
        0.88,
        skill.parryChance +
          (hadTarget ? 0.08 : 0.0) +
          (target.isBlocking ? 0.06 : 0.0) -
          (attack.isCounterAttack ? 0.14 : 0.0)
      );
      if (Math.random() < rollChance) {
        target.stamina = Math.max(0, target.stamina - 6);
        target.parryTriggerCount += 1;
        target.shieldRaiseTimer = 0;
        target.isBlocking = false;
        target.yaw = yawToAtk;
        target.targetYaw = yawToAtk;
        target.activeExpression = skill.level >= 22 ? 'focused_intense' : 'determined_intense';
        target.expressionTimer = 0.78;
        target.pendingAttackTimer = 0;
        // Veteran+ chance to launch quick riposte after steel clash
        if (skill.level >= 16 && Math.random() < skill.parryChance * 0.55) {
          target.attackCooldownTimer = Math.min(target.attackCooldownTimer, 0.24);
        }
        deps.awardSwordXp(target, 18 + Math.round(attack.damage * 1.5));
        SoundEngine.playSwordClashParrySound(0.92);
        deps.notify();
        return 'parried_sword';
      }
    }

    // 3. Round Shield Defense (blocks ANY type of strike!)
    if (
      hasShield &&
      (target.isBlocking ||
        (threatInFront &&
          attack.weaponType !== 'arrow' &&
          target.stamina >= 8 &&
          Math.random() < Math.min(0.90, skill.blockChance + (hadTarget ? 0.08 : 0))))
    ) {
      target.isBlocking = true;
      target.shieldRaiseTimer = Math.max(target.shieldRaiseTimer, 0.85);
      target.stamina = Math.max(0, target.stamina - 8);
      target.blockImpactCount += 1;
      target.yaw = yawToAtk;
      target.targetYaw = yawToAtk;
      target.vx -= toAtkX * 2.1;
      target.vz -= toAtkZ * 2.1;
      target.activeExpression = 'determined_intense';
      target.expressionTimer = 0.72;
      deps.awardSwordXp(target, 14 + Math.round(attack.damage * 1.4));
      SoundEngine.playShieldBlockSound(attack.damage >= 5, 0.9);
      deps.notify();
      return 'blocked_shield';
    }

    // 4. Reactive Evasive Dodge (+ possible Dodge Counter-Attack for Lv 8+, melee only)
    if (
      attack.weaponType !== 'arrow' &&
      threatInFront &&
      target.dodgeCooldownTimer <= 0 &&
      target.dodgeType === 'none' &&
      target.counterAttackDir === 'none' &&
      target.stamina >= 18 &&
      Math.random() < skill.dodgeChance
    ) {
      const dodgeChoices: Array<'left' | 'right' | 'back'> = ['left', 'right', 'back'];
      const chosenDir = dodgeChoices[Math.floor(Math.random() * dodgeChoices.length)];
      const canCounter =
        skill.level >= 8 &&
        target.stamina >= 32 &&
        Math.random() < skill.counterChance;
      target.targetYaw = yawToAtk;
      applyNPCDodge(target, chosenDir, attack.attackerX, attack.attackerZ, canCounter);
      deps.awardSwordXp(target, 12);
      return 'dodged';
    }

    // 5. Strike Connects!
    const armorStats = getArmorDefenseStats(target.equippedArmor);
    const mitigated =
      armorStats.damageReductionPct > 0
        ? Math.max(0.5, attack.damage * (1 - armorStats.damageReductionPct / 100))
        : attack.damage;

    if (attack.weaponType === 'sword' || attack.weaponType === 'arrow') {
      const bloodHit = computeAnatomicalBloodHit({
        victimX: target.x,
        victimY: target.y,
        victimZ: target.z,
        victimYaw: target.yaw,
        hitX: attack.hitX,
        hitY: attack.hitY,
        hitZ: attack.hitZ,
        attackerX: attack.attackerX,
        attackerZ: attack.attackerZ,
        isCounterAttack: attack.isCounterAttack,
      });
      target.pendingBloodHits.push(bloodHit);
      const bx = attack.hitX ?? target.x + toAtkX * 0.22;
      const by = attack.hitY ?? target.y + 1.15;
      const bz = attack.hitZ ?? target.z + toAtkZ * 0.22;
      emitBloodDroplets(bx, by, bz, -toAtkX, 0.45, -toAtkZ, attack.isCounterAttack ? 12 : 8);
    }

    // Check lethal Sword Finisher (Player -> NPC or NPC -> NPC)
    if (attack.weaponType === 'sword' && target.health - mitigated <= 0) {
      const attackerNpc =
        attack.attackerId !== 'player' ? deps.npcs.get(attack.attackerId) ?? null : null;
      beginNPCFinisherChoreography(deps, 
        attackerNpc,
        target,
        attack.attackerId,
        target.id,
        { x: attack.attackerX, y: attack.attackerY, z: attack.attackerZ },
        { x: target.x, y: target.y, z: target.z }
      );
      SoundEngine.playSwordHitImpactSound(true, 0.85);
      deps.notify();
      return 'finisher';
    }

    target.health = Math.max(0, Math.round((target.health - mitigated) * 10) / 10);
    target.hitImpactCount += 1;
    target.hitImpactStrength = attack.isCounterAttack ? 1.25 : 0.95;
    target.vx -= toAtkX * (attack.isCounterAttack ? 4.4 : 2.8);
    target.vz -= toAtkZ * (attack.isCounterAttack ? 4.4 : 2.8);
    target.pendingAttackTimer = 0; // Interrupt windup on clean hit!

    const hpRatio = target.health / Math.max(1, target.maxHealth);
    if (target.health <= 0) {
      // True lethal ragdoll death on any fatal blow (axe, pickaxe, shovel, unarmed, etc.)
      target.duelLosses += 1;
      target.isDead = true;
      target.ragdollActive = true;
      const knockSpeed = attack.isCounterAttack ? 3.8 : attack.weaponType === 'axe' ? 3.4 : 2.7;
      target.ragdollImpulseX = -toAtkX * knockSpeed;
      target.ragdollImpulseZ = -toAtkZ * knockSpeed;
      target.yieldTimer = 0;
      target.isCrouching = false;
      target.isBlocking = false;
      target.shieldRaiseTimer = 0;
      target.activeExpression = 'hurt_intense';
      target.expressionTimer = 2.8;
      const victorNpc =
        attack.attackerId !== 'player' ? deps.npcs.get(attack.attackerId) : undefined;
      if (victorNpc) {
        victorNpc.duelWins += 1;
        victorNpc.combatTargetId = null;
        victorNpc.combatHostile = false;
        victorNpc.isBlocking = false;
        victorNpc.state = 'idle';
        victorNpc.triumphTimer = 2.6;
        victorNpc.activeExpression = 'happy_intense';
        victorNpc.expressionTimer = 2.6;
        deps.awardSwordXp(victorNpc, 45 + target.swordLevel * 3);
      }
      target.combatTargetId = null;
      target.combatHostile = false;
      target.state = 'idle';
    } else if (hpRatio <= 0.25) {
      target.activeExpression = 'scared_intense';
      target.expressionTimer = 0.95;
    } else if (mitigated >= 4.5) {
      target.activeExpression = 'hurt_intense';
      target.expressionTimer = 0.72;
    } else {
      target.activeExpression = 'hurt';
      target.expressionTimer = 0.56;
    }

    SoundEngine.playSwordHitImpactSound(attack.weaponType === 'sword', 0.85);
    deps.notify();
    return 'hit';
  }
