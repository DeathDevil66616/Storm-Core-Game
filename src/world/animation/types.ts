/**
 * STORM CORE ENGINE — MULTI-FORMAT ANIMATION RUNTIME
 * ARCHITECTURAL CONTRACTS & FOUNDATION TYPES
 * 
 * Princípios Fundamentais:
 * 1. FORMATO ≠ ENGINE: O formato externo define como a animação está armazenada.
 *    O Runtime Provider define como aquele formato é executado.
 *    O Animation Engine orquestra a execução.
 * 2. COEXISTÊNCIA MULTI-FORMATO: Múltiplos formatos (Bedrock, GLTF/GLB, Blockbench, Storm Core)
 *    coexistem no mesmo projeto e executam simultaneamente no mesmo modelo/entidade.
 * 3. NÃO-CONVERSÃO: Não converter obrigatoriamente formatos externos para um formato único.
 *    Cada provider preserva e interpreta seu formato nativo.
 * 4. RESOLUÇÃO DE CONFLITOS: Canais, máscaras de bones, prioridades, blending e exclusividade.
 * 5. BINDING & MAPPING DE RIG: Mapeamento desacoplado de bones/joints/nodes externos para o rig alvo.
 */

import * as THREE from 'three';

// ============================================================================
// 1. FORMAT IDENTIFIERS & METADATA
// ============================================================================

export type AnimationFormatId =
  | 'bedrock'      // Minecraft Bedrock animation (*.animation.json)
  | 'gltf'         // glTF / GLB animation clips (*.gltf, *.glb)
  | 'blockbench'   // Blockbench project animations (*.bbmodel)
  | 'stormanim'    // Storm Core native procedural & keyframe animation (*.stormanim)
  | string;        // Extensible for future animation runtimes (e.g. Live2D, FBX, BVH)

export interface ProviderCapabilities {
  supportsKeyframes: boolean;
  supportsCurves: boolean;
  supportsMolangExpressions: boolean;
  supportsBoneMasking: boolean;
  supportsAdditiveBlend: boolean;
  supportsTimelineEvents: boolean;
  supportsMorphTargets?: boolean;
  supportsProceduralPhysics?: boolean;
}

// ============================================================================
// 2. RIG & SKELETON ARCHITECTURE
// ============================================================================

export type StandardRigBoneId =
  | 'root'
  | 'waist'
  | 'body'
  | 'head'
  | 'arm_left'
  | 'arm_right'
  | 'leg_left'
  | 'leg_right'
  | 'held_item_main'
  | 'held_item_off'
  | 'cape'
  | string;

export interface BoneTransformDelta {
  position?: [number, number, number];
  rotation?: [number, number, number]; // Radians [pitch, yaw, roll]
  rotationOrder?: THREE.EulerOrder;
  scale?: [number, number, number];
  visible?: boolean;
}

export interface RigNode {
  id: string;
  name: string;
  parent?: string;
  children: string[];
  object3D?: THREE.Object3D;
  initialTransform: {
    position: [number, number, number];
    rotation: [number, number, number];
    scale: [number, number, number];
  };
  currentDelta: BoneTransformDelta;
}

export interface RigInstance {
  id: string;
  name: string;
  rootObject: THREE.Object3D;
  nodes: Map<string, RigNode>;
  boneAliases: Map<string, string>; // external bone name -> canonical rig node id
}

export type RigBindingMap = Record<string, string>; // { "leftArm": "arm_left", "Arm.R": "arm_right" }

// Predefined Bone Masks
export type BoneMask = string[]; // List of bone IDs permitted to be modified by layer

export const STANDARD_BONE_MASKS = {
  FULL_BODY: [] as string[], // Empty means no restriction (all bones)
  UPPER_BODY: ['waist', 'body', 'head', 'arm_left', 'arm_right', 'held_item_main', 'held_item_off'],
  LOWER_BODY: ['root', 'waist', 'leg_left', 'leg_right'],
  ARMS_ONLY: ['arm_left', 'arm_right', 'held_item_main', 'held_item_off'],
  RIGHT_ARM_ACTION: ['arm_right', 'held_item_main'],
  LEFT_ARM_ACTION: ['arm_left', 'held_item_off'],
  HEAD_ONLY: ['head'],
};

// ============================================================================
// 3. LOADED & BOUND ANIMATION ARTIFACTS
// ============================================================================

export interface LoadedAnimationHandle<TRaw = unknown> {
  id: string;
  name: string;
  formatId: AnimationFormatId;
  duration: number; // in seconds
  loopByDefault: boolean;
  raw: TRaw; // The intact original data
  bonesContained: string[];
  events: AnimationTimelineEvent[];
  metadata: Record<string, unknown>;
}

export interface BoundAnimationInstance {
  handle: LoadedAnimationHandle;
  provider: AnimationRuntimeProvider;
  targetRig: RigInstance;
  resolvedBoneBindings: Map<string, string>; // external bone -> target rig node id
  state: BoundInstanceState;
}

export interface BoundInstanceState {
  instanceId: string;
  localTime: number;
  duration: number;
  playbackSpeed: number;
  playState: 'STOPPED' | 'PLAYING' | 'PAUSED';
  loopMode: 'ONCE' | 'LOOP' | 'PING_PONG';
  isPingPongReversing?: boolean;
}

// ============================================================================
// 4. ANIMATION TIMELINE EVENTS
// ============================================================================

export interface AnimationTimelineEvent {
  time: number; // in seconds
  eventName: string;
  parameters?: Record<string, unknown>;
}

export type AnimationEventListener = (event: AnimationTimelineEvent, layerId: string) => void;

// ============================================================================
// 5. EVALUATION CONTEXT & TRANSFORM OUTPUT
// ============================================================================

export interface AnimationEvalContext {
  deltaSeconds: number;
  globalTime: number;
  entityParameters?: Record<string, number | boolean | string>;
  molangVariables?: Record<string, number>;
}

export type EvaluatedTransformOutput = Map<string, BoneTransformDelta>; // boneId -> delta

// ============================================================================
// 6. ANIMATION LAYERS & CONFLICT RESOLUTION
// ============================================================================

export type BlendMode = 'OVERRIDE' | 'ADDITIVE' | 'BLEND';

export type LayerPlayState = 'STOPPED' | 'PLAYING' | 'PAUSED' | 'FADING_IN' | 'FADING_OUT';

export interface ChannelOwnershipRule {
  boneId: string;
  channel: 'all' | 'position' | 'rotation' | 'scale';
  exclusiveOwnerLayerId: string;
  timeoutSeconds?: number;
}

export interface AnimationLayer {
  layerId: string;
  name: string;
  priority: number; // Higher numbers take precedence
  weight: number;   // 0.0 to 1.0
  blendMode: BlendMode;
  boneMask?: BoneMask; // If set, only affects specified bones
  boundAnimation: BoundAnimationInstance;
  state: LayerPlayState;
  speed: number;
  loopMode: 'ONCE' | 'LOOP' | 'PING_PONG';
  currentTime: number;
  fadeTimeRemaining?: number;
  fadeDuration?: number;
  fadeTargetWeight?: number;
  fadeInitialWeight?: number;
}

// ============================================================================
// 7. ANIMATION RUNTIME PROVIDER CONTRACT
// ============================================================================

export interface AnimationRuntimeProvider<TRaw = unknown> {
  readonly formatId: AnimationFormatId;
  readonly capabilities: ProviderCapabilities;

  /**
   * Detects if the raw input matches this format.
   */
  detect(raw: unknown, filenameHint?: string): boolean;

  /**
   * Validates the integrity of the format structure without modifying it.
   */
  validate(raw: unknown): { valid: boolean; error?: string; metadata?: Record<string, unknown> };

  /**
   * Loads the native animation into an immutable handle, preserving original data.
   */
  load(raw: TRaw, id: string, name?: string): LoadedAnimationHandle<TRaw>;

  /**
   * Binds the loaded animation to a target rig instance using optional binding overrides.
   */
  bind(
    handle: LoadedAnimationHandle<TRaw>,
    rig: RigInstance,
    customMapping?: RigBindingMap
  ): BoundAnimationInstance;

  /**
   * Evaluates bone transform deltas at specified local time.
   */
  evaluate(
    instance: BoundAnimationInstance,
    time: number,
    context: AnimationEvalContext
  ): EvaluatedTransformOutput;

  /**
   * Cleans up resources allocated for a bound instance.
   */
  dispose(instance: BoundAnimationInstance): void;
}
