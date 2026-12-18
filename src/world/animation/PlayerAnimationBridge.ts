/**
 * STORM CORE ANIMATION RUNTIME — PLAYER ANIMATION BRIDGE
 * 
 * Conecta o Multi-Format Animation Runtime diretamente ao personagem do jogador,
 * permitindo que pacotes de animação externos (Bedrock *.animation.json, glTF, Blockbench)
 * substituam ou aprimorem as animações de caminhada, corrida, agachamento, pulo e ataque.
 */

import * as THREE from 'three';
import { AnimationEngine } from './AnimationEngine';
import { AnimationRuntimeManager } from './AnimationRuntimeManager';
import { AnimationFormatDetector } from './AnimationFormatDetector';
import { RigArchitecture, RigHumanoidThreeRefs } from './RigArchitecture';
import { LoadedAnimationHandle, RigInstance } from './types';
import { 
  SAMPLE_BEDROCK_WALK, 
  SAMPLE_GLTF_BREATHING, 
  SAMPLE_BLOCKBENCH_SLASH, 
  SAMPLE_BEDROCK_SNEAK 
} from './AnimationSamplePresets';

export type CharacterAnimationPresetId = 
  | 'vanilla_classic'
  | 'bedrock_authentic'
  | 'gltf_breathing_walk'
  | 'blockbench_combat_action'
  | 'ninja_sprint'
  | 'custom_pack';

export interface PlayerAnimState {
  isMoving: boolean;
  isCrouching: boolean;
  isAttacking?: boolean;
  speed: number;
}

export class PlayerAnimationBridge {
  private static instance: PlayerAnimationBridge | null = null;
  private currentPresetId: CharacterAnimationPresetId = 'bedrock_authentic';
  private customHandle: LoadedAnimationHandle | null = null;
  private engine: AnimationEngine | null = null;
  private dummyRig: RigInstance | null = null;
  private listeners: Set<() => void> = new Set();

  private constructor() {
    this.initDefaultEngine();
  }

  public static getInstance(): PlayerAnimationBridge {
    if (!this.instance) {
      this.instance = new PlayerAnimationBridge();
    }
    return this.instance;
  }

  private static readonly STORAGE_KEY = 'storm_core_animation_preset_v1';

  private initDefaultEngine(): void {
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        const saved = localStorage.getItem(PlayerAnimationBridge.STORAGE_KEY);
        if (
          saved === 'vanilla_classic' ||
          saved === 'bedrock_authentic' ||
          saved === 'gltf_breathing_walk' ||
          saved === 'blockbench_combat_action' ||
          saved === 'ninja_sprint'
        ) {
          this.currentPresetId = saved;
        }
      }
    } catch {
      // ignore storage errors
    }

    const root = new THREE.Group();
    const refs: RigHumanoidThreeRefs = {
      root,
      body: new THREE.Group(),
      head: new THREE.Group(),
      leftArm: new THREE.Group(),
      rightArm: new THREE.Group(),
      leftLeg: new THREE.Group(),
      rightLeg: new THREE.Group()
    };
    this.dummyRig = RigArchitecture.createHumanoidRig('player_bridge_rig', 'Player Rig', refs);
    this.engine = new AnimationEngine(this.dummyRig);
    this.applyPreset(this.currentPresetId);
  }

  public getPresetId(): CharacterAnimationPresetId {
    return this.currentPresetId;
  }

  public applyPreset(presetId: CharacterAnimationPresetId): void {
    this.currentPresetId = presetId;
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined' && presetId !== 'custom_pack') {
        localStorage.setItem(PlayerAnimationBridge.STORAGE_KEY, presetId);
      }
    } catch {
      // ignore storage errors
    }
    if (!this.engine) return;

    // Limpar camadas anteriores
    for (const l of this.engine.getAllLayers()) {
      this.engine.removeLayer(l.layerId);
    }

    if (presetId === 'bedrock_authentic') {
      const handle = AnimationRuntimeManager.loadAnimation(SAMPLE_BEDROCK_WALK, 'player_bedrock_walk', 'Bedrock Walk');
      AnimationRuntimeManager.attachAnimationToEntity(this.engine, handle, {
        layerId: 'base_walk',
        priority: 0,
        blendMode: 'OVERRIDE',
        weight: 1.0,
        autoPlay: true
      });
    } else if (presetId === 'gltf_breathing_walk') {
      const walkHandle = AnimationRuntimeManager.loadAnimation(SAMPLE_BEDROCK_WALK, 'player_gltf_walk', 'Walk Base');
      const breathHandle = AnimationRuntimeManager.loadAnimation(SAMPLE_GLTF_BREATHING, 'player_gltf_breath', 'glTF Breath');
      AnimationRuntimeManager.attachAnimationToEntity(this.engine, walkHandle, {
        layerId: 'base_walk',
        priority: 0,
        blendMode: 'OVERRIDE',
        weight: 1.0,
        autoPlay: true
      });
      AnimationRuntimeManager.attachAnimationToEntity(this.engine, breathHandle, {
        layerId: 'breath_additive',
        priority: 1,
        blendMode: 'ADDITIVE',
        weight: 0.9,
        autoPlay: true
      });
    } else if (presetId === 'blockbench_combat_action') {
      const walkHandle = AnimationRuntimeManager.loadAnimation(SAMPLE_BEDROCK_WALK, 'player_walk', 'Walk Base');
      const slashHandle = AnimationRuntimeManager.loadAnimation(SAMPLE_BLOCKBENCH_SLASH, 'player_slash', 'Blockbench Slash');
      AnimationRuntimeManager.attachAnimationToEntity(this.engine, walkHandle, {
        layerId: 'base_walk',
        priority: 0,
        blendMode: 'OVERRIDE',
        weight: 1.0,
        autoPlay: true
      });
      AnimationRuntimeManager.attachAnimationToEntity(this.engine, slashHandle, {
        layerId: 'combat_slash',
        priority: 5,
        blendMode: 'OVERRIDE',
        weight: 1.0,
        boneMask: ['arm_right', 'held_item_main'],
        autoPlay: true
      });
    }

    this.notifyListeners();
  }

  public setCustomAnimation(raw: unknown, filenameHint?: string): void {
    if (!this.engine) return;

    try {
      const provider = AnimationFormatDetector.detect(raw, filenameHint);
      if (!provider) throw new Error('Formato de animação não suportado.');

      const handle = AnimationRuntimeManager.loadAnimation(raw, `custom_anim_${Date.now()}`, filenameHint || 'Custom Anim', provider.formatId);
      this.customHandle = handle;
      this.currentPresetId = 'custom_pack';

      for (const l of this.engine.getAllLayers()) {
        this.engine.removeLayer(l.layerId);
      }

      AnimationRuntimeManager.attachAnimationToEntity(this.engine, handle, {
        layerId: 'custom_layer',
        priority: 1,
        blendMode: 'OVERRIDE',
        weight: 1.0,
        autoPlay: true
      });

      this.notifyListeners();
    } catch (e) {
      console.error('[PlayerAnimationBridge] Falha ao carregar animação personalizada:', e);
    }
  }

  public update(delta: number, time: number): void {
    if (this.engine) {
      this.engine.update(delta, time);
    }
  }

  public getBoneTransform(boneId: string): {
    position?: [number, number, number];
    rotation?: [number, number, number];
    scale?: [number, number, number];
  } | undefined {
    return this.dummyRig?.nodes.get(boneId)?.currentDelta;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notifyListeners(): void {
    for (const l of this.listeners) l();
  }
}
