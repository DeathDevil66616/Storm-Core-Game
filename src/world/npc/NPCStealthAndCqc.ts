import { SoundEngine } from '../../audio/SoundEngine';
import { useStealthStore, type CqcContextAction } from '../../store/stealthStore';
import { StealthSystem } from '../StealthSystem';
import type { NPCEntity } from './NPCTypesAndSkills';

export function findBestCqcCandidateInMap(
  npcs: Map<string, NPCEntity>,
    px: number,
    py: number,
    pz: number,
    playerYaw: number,
    isSneaking: boolean,
    reflexActive: boolean
  ): { npc: NPCEntity; action: CqcContextAction; distance: number } | null {
    let best: { npc: NPCEntity; action: CqcContextAction; distance: number } | null = null;
    let bestDist = 3.25;
    const lookFwdX = -Math.sin(playerYaw);
    const lookFwdZ = -Math.cos(playerYaw);

    for (const npc of npcs.values()) {
      if (npc.isDead || npc.finisherRole !== 'none' || npc.isFollowingPlayer) continue;
      if (npc.alertState === 'unconscious') continue;
      const dx = npc.x - px;
      const dy = npc.y - py;
      const dz = npc.z - pz;
      if (Math.abs(dy) > 1.8) continue;
      const dist = Math.hypot(dx, dz);
      if (dist > 3.2 || dist < 0.25) continue;

      const invD = 1 / dist;
      const toNpcX = dx * invD;
      const toNpcZ = dz * invD;
      const aimDot = lookFwdX * toNpcX + lookFwdZ * toNpcZ;
      if (aimDot < 0.25 && dist > 1.55) continue;

      // Is player behind NPC? (NPC facing vector vs vector from NPC -> player)
      const npcFwdX = Math.sin(npc.yaw);
      const npcFwdZ = Math.cos(npc.yaw);
      const toPlayerDot = npcFwdX * -toNpcX + npcFwdZ * -toNpcZ;
      const isBehind = toPlayerDot < 0.15;

      if (npc.alertState === 'held_up' && dist <= 2.65) {
        if (dist < bestDist) {
          bestDist = dist;
          best = { npc, action: 'knock_out_ground', distance: dist };
        }
        continue;
      }

      if (reflexActive && dist <= 2.95) {
        if (dist < bestDist) {
          bestDist = dist;
          best = { npc, action: 'takedown', distance: dist };
        }
        continue;
      }

      if (dist <= 2.45 && (isSneaking || isBehind) && npc.alertState !== 'combat') {
        bestDist = dist;
        best = { npc, action: 'takedown', distance: dist };
      } else if (dist <= 3.2 && isBehind && npc.alertState !== 'combat') {
        if (dist < bestDist) {
          bestDist = dist;
          best = { npc, action: 'holdup', distance: dist };
        }
      }
    }
    return best;
  }

export function applyCqcTakedown(
  npcs: Map<string, NPCEntity>,
    npcId: string,
    attackerPos: { x: number; y: number; z: number }
  ): boolean {
    const npc = npcs.get(npcId);
    if (!npc || npc.isDead || npc.finisherRole !== 'none') return false;
    const dist = Math.hypot(npc.x - attackerPos.x, npc.z - attackerPos.z);
    if (dist > 3.25) return false;

    npc.alertState = 'unconscious';
    npc.unconsciousTimer = 38.0;
    npc.suspicion = 0;
    npc.investigateTimer = 0;
    npc.alertReactionTimer = 0;
    npc.alertShoutSent = false;
    npc.combatTargetId = null;
    npc.combatHostile = false;
    npc.isBlocking = false;
    npc.shieldRaiseTimer = 0;
    npc.pendingAttackTimer = 0;
    npc.comboChainRemaining = 0;
    npc.dodgeType = 'none';
    npc.counterAttackDir = 'none';
    npc.isMoving = false;
    npc.isSprinting = false;
    npc.isCrouching = false;
    npc.vx = 0;
    npc.vy = 0;
    npc.vz = 0;
    npc.state = 'idle';
    npc.activeExpression = 'exhausted_intense';
    npc.expressionTimer = 2.0;

    SoundEngine.playStealthCQCTakedownSound(0.92);
    StealthSystem.getInstance().cancelReflexOnNeutralized(npc.id);
    StealthSystem.getInstance().emitNoise(npc.x, npc.y, npc.z, 3.2, 0.22, 'combat', 0.8);
    useStealthStore.getState().pushStealthFeedback(`${npc.name} nocauteado em silêncio`);
    return true;
  }

export function applyCqcHoldUp(
  npcs: Map<string, NPCEntity>,
    npcId: string,
    attackerPos: { x: number; y: number; z: number }
  ): boolean {
    const npc = npcs.get(npcId);
    if (!npc || npc.isDead || npc.finisherRole !== 'none' || npc.alertState === 'unconscious') {
      return false;
    }
    const dist = Math.hypot(npc.x - attackerPos.x, npc.z - attackerPos.z);
    if (dist > 4.2) return false;

    npc.alertState = 'held_up';
    npc.suspicion = 0;
    npc.investigateTimer = 0;
    npc.alertReactionTimer = 0;
    npc.combatTargetId = null;
    npc.combatHostile = false;
    npc.isBlocking = false;
    npc.pendingAttackTimer = 0;
    npc.isMoving = false;
    npc.isSprinting = false;
    npc.vx = 0;
    npc.vy = 0;
    npc.vz = 0;
    npc.state = 'idle';
    npc.activeExpression = 'scared_intense';
    npc.expressionTimer = 4.0;

    SoundEngine.playStealthSuspicionSound(0.65);
    StealthSystem.getInstance().cancelReflexOnNeutralized(npc.id);
    useStealthStore.getState().pushStealthFeedback(`"Parado!" — ${npc.name} se rendeu`);
    return true;
  }
