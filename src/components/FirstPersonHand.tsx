import React, { useEffect } from 'react';
import * as THREE from 'three';
import { RootState } from '@react-three/fiber';
import type { BloodHitEvent } from '../character/CharacterBloodSystem';

export type DodgeAnimType =
  | 'none'
  | 'left'
  | 'right'
  | 'back'
  | 'front'
  | 'roll_front'
  | 'roll_back'
  | 'roll_left'
  | 'roll_right';

export type CounterAttackDir = 'none' | 'left' | 'right' | 'back' | 'front';
export type CounterAttackHandMode = 'unarmed' | 'sword' | 'axe' | 'pickaxe' | 'shovel';

export interface FirstPersonTelemetry {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  charYaw?: number;
  pitch: number;
  onGround: boolean;
  isMoving: boolean;
  isCrouching: boolean;
  isSprinting?: boolean;
  sprintTier?: 'walk' | 'run' | 'fast';
  sprintIntensity?: number;
  isFlying: boolean;
  isInWater: boolean;
  isSubmerged?: boolean;
  isSwimmableWater?: boolean;
  waterDepth?: number;
  waterDiveActive?: boolean;
  waterDiveProgress?: number;
  postDiveMermaidFactor?: number;
  swingTriggerCount: number;
  walkPhase: number;
  walkWeight: number;
  localMoveX?: number;
  localMoveZ?: number;
  landingDip: number;
  groundClearance?: number;
  fallDistance?: number;
  pettingProgress?: number; // 0..1 while petting a horse
  isMountedOnHorse?: boolean;
  mountTransitionProgress?: number; // 0..1 during mounting vault animation
  horseWalkPhase?: number;
  horseSpeedFactor?: number;
  horseGallopFactor?: number;
  horseRearBlend?: number;
  horseRearProgress?: number;
  activeExpression?: string;
  headYawRelative?: number;
  turnAngularVel?: number;
  staminaRatio?: number;
  isStaminaDepleted?: boolean;
  sprintBrakeActive?: boolean;
  sprintBrakeProgress?: number;
  sprintBrakeIntensity?: number;
  sprintBrakeRemainingZ?: number;
  isToolBusy?: boolean;
  is1PToolBusy?: boolean;
  cameraMode?: '1st' | '2nd' | '3rd';
  stepCharacter?: (state: RootState, dt: number) => void;
  eyeWorldPos?: THREE.Vector3;
  hitImpactCount?: number;
  hitImpactStrength?: number;
  dodgeType?: DodgeAnimType;
  dodgeProgress?: number;
  dodgeDuration?: number;
  dodgeTriggerCount?: number;
  counterAttackDir?: CounterAttackDir;
  counterAttackProgress?: number;
  counterAttackDuration?: number;
  counterAttackTriggerCount?: number;
  counterAttackHandMode?: CounterAttackHandMode;
  counterAttackCrouching?: boolean;
  counterAttackSpeedNorm?: number;
  kickActive?: boolean;
  kickProgress?: number;
  kickDuration?: number;
  kickComboIndex?: 0 | 1 | 2;
  kickTriggerCount?: number;
  isBlocking?: boolean;
  inCombat?: boolean;
  blockImpactCount?: number;
  parryTriggerCount?: number;
  parryProgress?: number;
  finisherRole?: 'none' | 'attacker' | 'victim';
  finisherProgress?: number;
  finisherVariant?: number;
  ragdollActive?: boolean;
  ragdollImpulseX?: number;
  ragdollImpulseZ?: number;
  isProne?: boolean;
  moveSpeedNorm?: number;
  proneEntryActive?: boolean;
  proneEntryProgress?: number;
  proneEntrySpeedNorm?: number;
  isWallCover?: boolean;
  wallCoverNx?: number;
  wallCoverNz?: number;
  wallPeekDir?: -1 | 0 | 1;
  wallHeight?: number;
  dolphinDiveActive?: boolean;
  dolphinDiveProgress?: number;
  proneGetupActive?: boolean;
  proneGetupProgress?: number;
  proneGetupToCrouch?: boolean;
  wallKnockProgress?: number;
  decoyThrowProgress?: number;
  cqcActionActive?: boolean;
  cqcActionProgress?: number;
  isUnconscious?: boolean;
  isHeldUp?: boolean;
  bloodHitsQueue?: BloodHitEvent[];
  bloodResetCount?: number;
  bowStage?:
    | 'idle'
    | 'equipping'
    | 'nock'
    | 'ready'
    | 'draw'
    | 'hold'
    | 'release'
    | 'return_arrow';
  bowHasArrow?: boolean;
  bowEquipProgress?: number;
  bowNockProgress?: number;
  bowReturnProgress?: number;
  bowReleaseRecoil?: number;
  bowReleaseProgress?: number;
  bowDrawActive?: boolean;
  bowDrawForce?: number;
  bowFirePending?: boolean;
  bowFireCharge?: number;
  sampleGroundY?: (wx: number, wz: number, curY: number) => number;
  syncHandTransform?: (state: RootState, dt: number, camera: THREE.Camera) => void;
}

interface FirstPersonHandProps {
  telemetryRef: React.MutableRefObject<FirstPersonTelemetry>;
}

/**
 * FirstPersonHand is retired as a duplicate viewmodel: 1st-person view now renders
 * the unified full-body Character rig centered cleanly at the character's eyes.
 */
export function FirstPersonHand({ telemetryRef }: FirstPersonHandProps) {
  useEffect(() => {
    telemetryRef.current.is1PToolBusy = false;
    telemetryRef.current.syncHandTransform = undefined;
  }, [telemetryRef]);

  return null;
}
