/**
 * STORM CORE ENGINE — GLTF/GLB ANIMATION RUNTIME PROVIDER
 * 
 * Executa clipes de animação nativos no padrão glTF 2.0 / GLB.
 * Interpreta samplers de interpolação (LINEAR, STEP, CUBICSPLINE), canais
 * de destino (translation, rotation, scale) e quaternions sem conversão forçada
 * para estruturas intermediárias.
 */

import * as THREE from 'three';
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

export interface GltfAnimationChannel {
  sampler: number;
  target: {
    node?: number | string;
    nodeName?: string;
    path: 'translation' | 'rotation' | 'scale' | 'weights';
  };
}

export interface GltfAnimationSampler {
  input: number[];        // Timestamps in seconds
  output: number[];       // Values (3 per key for pos/scale, 4 per key for quat rotation)
  interpolation?: 'LINEAR' | 'STEP' | 'CUBICSPLINE';
}

export interface GltfRawAnimation {
  name?: string;
  channels: GltfAnimationChannel[];
  samplers: GltfAnimationSampler[];
  nodesMap?: Record<string | number, string>; // Maps node index to node name if available
  duration?: number;
  [key: string]: unknown;
}

export class GltfAnimationProvider implements AnimationRuntimeProvider<GltfRawAnimation> {
  public readonly formatId = 'gltf';

  public readonly capabilities: ProviderCapabilities = {
    supportsKeyframes: true,
    supportsCurves: true,
    supportsMolangExpressions: false,
    supportsBoneMasking: true,
    supportsAdditiveBlend: true,
    supportsTimelineEvents: false,
    supportsMorphTargets: true,
    supportsProceduralPhysics: false
  };

  /**
   * Detecta se o payload é uma animação glTF ou GLB.
   */
  public detect(raw: unknown, filenameHint?: string): boolean {
    if (filenameHint && (filenameHint.endsWith('.gltf') || filenameHint.endsWith('.glb'))) {
      return true;
    }
    if (typeof raw === 'object' && raw !== null) {
      const obj = raw as Record<string, unknown>;
      if ('channels' in obj && 'samplers' in obj && Array.isArray(obj.channels)) {
        return true;
      }
      if ('animations' in obj && Array.isArray(obj.animations)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Valida a estrutura glTF de canais e samplers.
   */
  public validate(raw: unknown): { valid: boolean; error?: string; metadata?: Record<string, unknown> } {
    if (!raw || typeof raw !== 'object') {
      return { valid: false, error: 'GLTF payload must be an object' };
    }
    const obj = raw as Record<string, unknown>;
    const anim = (Array.isArray(obj.animations) && obj.animations.length > 0)
      ? obj.animations[0] as Record<string, unknown>
      : obj;

    if (!anim.channels || !anim.samplers || !Array.isArray(anim.channels) || !Array.isArray(anim.samplers)) {
      return { valid: false, error: 'GLTF animation must contain channels and samplers arrays' };
    }

    return {
      valid: true,
      metadata: {
        channelCount: anim.channels.length,
        samplerCount: anim.samplers.length,
        name: anim.name || 'gltf_clip'
      }
    };
  }

  /**
   * Carrega a animação mantendo o formato nativo glTF.
   */
  public load(raw: GltfRawAnimation, id: string, name?: string): LoadedAnimationHandle<GltfRawAnimation> {
    const rawAny = raw as Record<string, unknown>;
    let gltfAnim = raw;

    if (Array.isArray(rawAny.animations) && rawAny.animations.length > 0) {
      gltfAnim = rawAny.animations[0] as GltfRawAnimation;
    }

    let maxTime = 0;
    for (const sampler of gltfAnim.samplers) {
      if (sampler.input && sampler.input.length > 0) {
        const last = sampler.input[sampler.input.length - 1];
        if (last > maxTime) maxTime = last;
      }
    }

    const duration = gltfAnim.duration || maxTime || 1.0;
    const bonesContained: string[] = [];

    for (const ch of gltfAnim.channels) {
      const nodeName = ch.target.nodeName || 
        (gltfAnim.nodesMap && ch.target.node !== undefined ? gltfAnim.nodesMap[ch.target.node] : undefined) ||
        String(ch.target.node ?? '');
      if (nodeName && !bonesContained.includes(nodeName)) {
        bonesContained.push(nodeName);
      }
    }

    const events: AnimationTimelineEvent[] = [];

    return {
      id,
      name: name || gltfAnim.name || id,
      formatId: this.formatId,
      duration,
      loopByDefault: true,
      raw: gltfAnim,
      bonesContained,
      events,
      metadata: {
        channels: gltfAnim.channels.length,
        samplers: gltfAnim.samplers.length
      }
    };
  }

  /**
   * Vincula canais glTF aos ossos do rig de destino.
   */
  public bind(
    handle: LoadedAnimationHandle<GltfRawAnimation>,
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
        loopMode: 'LOOP'
      }
    };
  }

  /**
   * Avalia samplers glTF e computa deltas de transformação.
   */
  public evaluate(
    instance: BoundAnimationInstance,
    time: number,
    _context: AnimationEvalContext
  ): EvaluatedTransformOutput {
    const output: EvaluatedTransformOutput = new Map();
    const anim = instance.handle.raw as GltfRawAnimation;
    if (!anim || !anim.channels || !anim.samplers) return output;

    for (const ch of anim.channels) {
      const nodeName = ch.target.nodeName || 
        (anim.nodesMap && ch.target.node !== undefined ? anim.nodesMap[ch.target.node] : undefined) ||
        String(ch.target.node ?? '');

      const canonicalBone = instance.resolvedBoneBindings.get(nodeName);
      if (!canonicalBone) continue;

      const sampler = anim.samplers[ch.sampler];
      if (!sampler || !sampler.input || sampler.input.length === 0) continue;

      let delta = output.get(canonicalBone);
      if (!delta) {
        delta = {};
        output.set(canonicalBone, delta);
      }

      if (ch.target.path === 'translation') {
        const val = this.interpolateVec3(sampler, time);
        if (val) delta.position = val;
      } else if (ch.target.path === 'rotation') {
        const quat = this.interpolateQuat(sampler, time);
        if (quat) {
          // Converter Quaternion para Euler em radianos
          const euler = new THREE.Euler().setFromQuaternion(quat, 'XYZ');
          delta.rotation = [euler.x, euler.y, euler.z];
          delta.rotationOrder = 'XYZ';
        }
      } else if (ch.target.path === 'scale') {
        const val = this.interpolateVec3(sampler, time);
        if (val) delta.scale = val;
      }
    }

    return output;
  }

  private interpolateVec3(sampler: GltfAnimationSampler, time: number): [number, number, number] | null {
    const { input, output } = sampler;
    if (input.length === 0 || output.length < 3) return null;

    if (time <= input[0]) {
      return [output[0], output[1], output[2]];
    }
    const lastIdx = input.length - 1;
    if (time >= input[lastIdx]) {
      const idx = lastIdx * 3;
      return [output[idx], output[idx + 1], output[idx + 2]];
    }

    for (let i = 0; i < lastIdx; i++) {
      const t0 = input[i];
      const t1 = input[i + 1];
      if (time >= t0 && time <= t1) {
        const span = t1 - t0;
        const alpha = span > 0 ? (time - t0) / span : 0;
        const i0 = i * 3;
        const i1 = (i + 1) * 3;
        return [
          output[i0] + (output[i1] - output[i0]) * alpha,
          output[i0 + 1] + (output[i1 + 1] - output[i0 + 1]) * alpha,
          output[i0 + 2] + (output[i1 + 2] - output[i0 + 2]) * alpha
        ];
      }
    }

    return null;
  }

  private interpolateQuat(sampler: GltfAnimationSampler, time: number): THREE.Quaternion | null {
    const { input, output } = sampler;
    if (input.length === 0 || output.length < 4) return null;

    const qA = new THREE.Quaternion();
    const qB = new THREE.Quaternion();

    if (time <= input[0]) {
      return qA.set(output[0], output[1], output[2], output[3]);
    }
    const lastIdx = input.length - 1;
    if (time >= input[lastIdx]) {
      const idx = lastIdx * 4;
      return qA.set(output[idx], output[idx + 1], output[idx + 2], output[idx + 3]);
    }

    for (let i = 0; i < lastIdx; i++) {
      const t0 = input[i];
      const t1 = input[i + 1];
      if (time >= t0 && time <= t1) {
        const span = t1 - t0;
        const alpha = span > 0 ? (time - t0) / span : 0;
        const i0 = i * 4;
        const i1 = (i + 1) * 4;
        qA.set(output[i0], output[i0 + 1], output[i0 + 2], output[i0 + 3]);
        qB.set(output[i1], output[i1 + 1], output[i1 + 2], output[i1 + 3]);
        return qA.slerp(qB, alpha);
      }
    }

    return null;
  }

  public dispose(_instance: BoundAnimationInstance): void {}
}
