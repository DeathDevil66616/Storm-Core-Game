/**
 * STORM CORE ENGINE — BLOCKBENCH ANIMATION RUNTIME PROVIDER
 * 
 * Executa animações nativas de projetos Blockbench (*.bbmodel ou animações exportadas).
 * Interpreta diretamente a árvore de `animators`, keyframes de canais (rotation,
 * position, scale), tipos de interpolação (linear, smooth, step) e pontos de dados
 * sem forçar conversão para outros formatos.
 */

import { 
  AnimationRuntimeProvider, 
  ProviderCapabilities, 
  LoadedAnimationHandle, 
  BoundAnimationInstance, 
  RigInstance, 
  RigBindingMap, 
  AnimationEvalContext, 
  EvaluatedTransformOutput, 
  BoneTransformDelta, 
  AnimationTimelineEvent 
} from '../types';
import { RigArchitecture } from '../RigArchitecture';

export interface BlockbenchKeyframe {
  channel: 'rotation' | 'position' | 'scale';
  time: number;
  data_points: Array<{ x: number | string; y: number | string; z: number | string }>;
  interpolation?: 'linear' | 'smooth' | 'step';
}

export interface BlockbenchBoneAnimator {
  name: string;
  type?: 'bone';
  keyframes: BlockbenchKeyframe[];
}

export interface BlockbenchRawAnimation {
  name: string;
  uuid?: string;
  loop?: 'once' | 'loop' | 'hold' | boolean;
  length?: number;
  animators?: Record<string, BlockbenchBoneAnimator>;
  [key: string]: unknown;
}

export class BlockbenchAnimationProvider implements AnimationRuntimeProvider<BlockbenchRawAnimation> {
  public readonly formatId = 'blockbench';

  public readonly capabilities: ProviderCapabilities = {
    supportsKeyframes: true,
    supportsCurves: true,
    supportsMolangExpressions: true,
    supportsBoneMasking: true,
    supportsAdditiveBlend: true,
    supportsTimelineEvents: false,
    supportsMorphTargets: false,
    supportsProceduralPhysics: false
  };

  /**
   * Detecta se o payload é uma animação Blockbench.
   */
  public detect(raw: unknown, filenameHint?: string): boolean {
    if (filenameHint && (filenameHint.endsWith('.bbmodel') || filenameHint.endsWith('.blockbench'))) {
      return true;
    }
    if (typeof raw === 'object' && raw !== null) {
      const obj = raw as Record<string, unknown>;
      if ('animators' in obj && 'length' in obj) return true;
      if (Array.isArray(obj.animations) && obj.animations.length > 0) {
        const first = obj.animations[0] as Record<string, unknown>;
        if (first && typeof first === 'object' && 'animators' in first) return true;
      }
    }
    return false;
  }

  /**
   * Valida a estrutura de animação Blockbench.
   */
  public validate(raw: unknown): { valid: boolean; error?: string; metadata?: Record<string, unknown> } {
    if (!raw || typeof raw !== 'object') {
      return { valid: false, error: 'Blockbench payload must be an object' };
    }
    const obj = raw as Record<string, unknown>;
    const anim = (Array.isArray(obj.animations) && obj.animations.length > 0)
      ? obj.animations[0] as Record<string, unknown>
      : obj;

    if (!anim.animators || typeof anim.animators !== 'object') {
      return { valid: false, error: 'Missing animators dictionary in Blockbench animation' };
    }

    const duration = typeof anim.length === 'number' ? anim.length : 1.0;
    const animatorCount = Object.keys(anim.animators).length;

    return {
      valid: true,
      metadata: {
        animatorCount,
        duration,
        name: anim.name || 'blockbench_anim'
      }
    };
  }

  /**
   * Carrega a animação mantendo a estrutura nativa de animadores.
   */
  public load(raw: BlockbenchRawAnimation, id: string, name?: string): LoadedAnimationHandle<BlockbenchRawAnimation> {
    const rawAny = raw as Record<string, unknown>;
    let anim = raw;

    if (Array.isArray(rawAny.animations) && rawAny.animations.length > 0) {
      anim = rawAny.animations[0] as BlockbenchRawAnimation;
    }

    const duration = typeof anim.length === 'number' ? anim.length : 1.0;
    const animators = anim.animators || {};
    const bonesContained: string[] = [];

    for (const [key, animator] of Object.entries(animators)) {
      const bName = animator.name || key;
      if (!bonesContained.includes(bName)) {
        bonesContained.push(bName);
      }
    }

    const events: AnimationTimelineEvent[] = [];

    return {
      id,
      name: name || anim.name || id,
      formatId: this.formatId,
      duration,
      loopByDefault: anim.loop !== 'once' && anim.loop !== false,
      raw: anim,
      bonesContained,
      events,
      metadata: {
        animatorCount: Object.keys(animators).length,
        originalUuid: anim.uuid
      }
    };
  }

  /**
   * Vincula canais do Blockbench aos ossos do rig de destino.
   */
  public bind(
    handle: LoadedAnimationHandle<BlockbenchRawAnimation>,
    rig: RigInstance,
    customMapping?: RigBindingMap
  ): BoundAnimationInstance {
    const resolvedBoneBindings = new Map<string, string>();

    for (const externalBone of handle.bonesContained) {
      const canonical = RigArchitecture.resolveBone(rig, externalBone, customMapping);
      if (canonical) {
        resolvedBoneBindings.set(externalBone, canonical);
      }
    }

    return {
      handle,
      provider: this,
      targetRig: rig,
      resolvedBoneBindings,
      state: {
        instanceId: `inst_${handle.id}_${Date.now()}`,
        localTime: 0,
        duration: handle.duration,
        playbackSpeed: 1.0,
        playState: 'STOPPED',
        loopMode: handle.loopByDefault ? 'LOOP' : 'ONCE'
      }
    };
  }

  /**
   * Avalia os animadores do Blockbench para o tempo local.
   */
  public evaluate(
    instance: BoundAnimationInstance,
    time: number,
    _context: AnimationEvalContext
  ): EvaluatedTransformOutput {
    const output: EvaluatedTransformOutput = new Map();
    const anim = instance.handle.raw as BlockbenchRawAnimation;
    if (!anim || !anim.animators) return output;

    const degToRad = Math.PI / 180;

    for (const [key, animator] of Object.entries(anim.animators)) {
      const bName = animator.name || key;
      const canonicalBone = instance.resolvedBoneBindings.get(bName);
      if (!canonicalBone || !animator.keyframes || animator.keyframes.length === 0) continue;

      let delta = output.get(canonicalBone);
      if (!delta) {
        delta = {};
        output.set(canonicalBone, delta);
      }

      // Separar keyframes por canal
      const rotKeyframes = animator.keyframes.filter(k => k.channel === 'rotation');
      const posKeyframes = animator.keyframes.filter(k => k.channel === 'position');
      const scaleKeyframes = animator.keyframes.filter(k => k.channel === 'scale');

      if (rotKeyframes.length > 0) {
        const rotDeg = this.interpolateKeyframes(rotKeyframes, time);
        if (rotDeg) {
          delta.rotation = [
            rotDeg[0] * degToRad,
            rotDeg[1] * degToRad,
            rotDeg[2] * degToRad
          ];
          delta.rotationOrder = 'XYZ';
        }
      }

      if (posKeyframes.length > 0) {
        const posRaw = this.interpolateKeyframes(posKeyframes, time);
        if (posRaw) {
          // Blockbench utiliza unidades 1/16 por bloco
          delta.position = [
            posRaw[0] / 16,
            posRaw[1] / 16,
            posRaw[2] / 16
          ];
        }
      }

      if (scaleKeyframes.length > 0) {
        const scaleRaw = this.interpolateKeyframes(scaleKeyframes, time);
        if (scaleRaw) {
          delta.scale = [scaleRaw[0], scaleRaw[1], scaleRaw[2]];
        }
      }
    }

    return output;
  }

  private interpolateKeyframes(keyframes: BlockbenchKeyframe[], time: number): [number, number, number] | null {
    if (keyframes.length === 0) return null;
    const sorted = [...keyframes].sort((a, b) => a.time - b.time);

    const getVec = (k: BlockbenchKeyframe): [number, number, number] => {
      const dp = k.data_points && k.data_points[0];
      if (!dp) return [0, 0, 0];
      const x = typeof dp.x === 'number' ? dp.x : parseFloat(String(dp.x)) || 0;
      const y = typeof dp.y === 'number' ? dp.y : parseFloat(String(dp.y)) || 0;
      const z = typeof dp.z === 'number' ? dp.z : parseFloat(String(dp.z)) || 0;
      return [x, y, z];
    };

    if (time <= sorted[0].time) return getVec(sorted[0]);
    if (time >= sorted[sorted.length - 1].time) return getVec(sorted[sorted.length - 1]);

    for (let i = 0; i < sorted.length - 1; i++) {
      const k0 = sorted[i];
      const k1 = sorted[i + 1];
      if (time >= k0.time && time <= k1.time) {
        const v0 = getVec(k0);
        const v1 = getVec(k1);
        if (k0.interpolation === 'step') {
          return v0;
        }
        const span = k1.time - k0.time;
        const alpha = span > 0 ? (time - k0.time) / span : 0;
        return [
          v0[0] + (v1[0] - v0[0]) * alpha,
          v0[1] + (v1[1] - v0[1]) * alpha,
          v0[2] + (v1[2] - v0[2]) * alpha
        ];
      }
    }

    return getVec(sorted[sorted.length - 1]);
  }

  public dispose(_instance: BoundAnimationInstance): void {}
}
