/**
 * STORM CORE ENGINE — STORM ANIMATION RUNTIME PROVIDER
 * 
 * Executa animações nativas do motor Storm Core (*.stormanim).
 * Suporta canais procedurais, osciladores harmônicos de física (molas/amortecimento),
 * dinâmicas de respiração e impacto, e trilhas de keyframes de alta precisão.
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

export interface StormProceduralChannel {
  bone: string;
  type: 'harmonic' | 'spring' | 'noise' | 'step';
  property: 'position' | 'rotation';
  axis: 'x' | 'y' | 'z';
  frequency: number;
  amplitude: number;
  phaseOffset?: number;
  damping?: number;
}

export interface StormKeyframeTrack {
  bone: string;
  times: number[];
  positions?: number[][]; // [x,y,z][]
  rotations?: number[][]; // [pitch,yaw,roll][] in radians
  scales?: number[][];
}

export interface StormCoreRawAnimation {
  format: 'stormanim';
  version: 1;
  name: string;
  duration: number;
  loop?: boolean;
  proceduralChannels?: StormProceduralChannel[];
  keyframeTracks?: StormKeyframeTrack[];
  events?: AnimationTimelineEvent[];
  [key: string]: unknown;
}

export class StormCoreAnimationProvider implements AnimationRuntimeProvider<StormCoreRawAnimation> {
  public readonly formatId = 'stormanim';

  public readonly capabilities: ProviderCapabilities = {
    supportsKeyframes: true,
    supportsCurves: true,
    supportsMolangExpressions: false,
    supportsBoneMasking: true,
    supportsAdditiveBlend: true,
    supportsTimelineEvents: true,
    supportsMorphTargets: false,
    supportsProceduralPhysics: true
  };

  public detect(raw: unknown, filenameHint?: string): boolean {
    if (filenameHint && filenameHint.endsWith('.stormanim')) return true;
    if (typeof raw === 'object' && raw !== null) {
      const obj = raw as Record<string, unknown>;
      if (obj.format === 'stormanim' || obj.storm_animation_version === 1) return true;
    }
    return false;
  }

  public validate(raw: unknown): { valid: boolean; error?: string; metadata?: Record<string, unknown> } {
    if (!raw || typeof raw !== 'object') {
      return { valid: false, error: 'Storm Core animation must be an object' };
    }
    const obj = raw as Record<string, unknown>;
    if (obj.format !== 'stormanim' && obj.storm_animation_version !== 1) {
      return { valid: false, error: 'Invalid Storm Core animation signature' };
    }

    return {
      valid: true,
      metadata: {
        proceduralChannels: Array.isArray(obj.proceduralChannels) ? obj.proceduralChannels.length : 0,
        keyframeTracks: Array.isArray(obj.keyframeTracks) ? obj.keyframeTracks.length : 0,
        name: obj.name || 'storm_anim'
      }
    };
  }

  public load(raw: StormCoreRawAnimation, id: string, name?: string): LoadedAnimationHandle<StormCoreRawAnimation> {
    const duration = raw.duration || 1.0;
    const bonesContained: string[] = [];

    if (raw.proceduralChannels) {
      for (const ch of raw.proceduralChannels) {
        if (!bonesContained.includes(ch.bone)) bonesContained.push(ch.bone);
      }
    }
    if (raw.keyframeTracks) {
      for (const trk of raw.keyframeTracks) {
        if (!bonesContained.includes(trk.bone)) bonesContained.push(trk.bone);
      }
    }

    return {
      id,
      name: name || raw.name || id,
      formatId: this.formatId,
      duration,
      loopByDefault: raw.loop !== false,
      raw,
      bonesContained,
      events: raw.events || [],
      metadata: {
        version: raw.version || 1
      }
    };
  }

  public bind(
    handle: LoadedAnimationHandle<StormCoreRawAnimation>,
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

  public evaluate(
    instance: BoundAnimationInstance,
    time: number,
    _context: AnimationEvalContext
  ): EvaluatedTransformOutput {
    const output: EvaluatedTransformOutput = new Map();
    const anim = instance.handle.raw as StormCoreRawAnimation;
    if (!anim) return output;

    // 1. Processar canais procedurais
    if (anim.proceduralChannels) {
      for (const ch of anim.proceduralChannels) {
        const canonical = instance.resolvedBoneBindings.get(ch.bone);
        if (!canonical) continue;

        let delta = output.get(canonical);
        if (!delta) {
          delta = {};
          output.set(canonical, delta);
        }

        let val = 0;
        const phase = (ch.phaseOffset || 0) + time * ch.frequency * Math.PI * 2;

        if (ch.type === 'harmonic') {
          val = Math.sin(phase) * ch.amplitude;
        } else if (ch.type === 'spring') {
          const damping = ch.damping || 2;
          val = Math.sin(phase) * ch.amplitude * Math.exp(-damping * (time % (anim.duration || 1)));
        } else if (ch.type === 'noise') {
          val = (Math.sin(phase * 1.3) + Math.cos(phase * 0.7)) * 0.5 * ch.amplitude;
        }

        if (ch.property === 'rotation') {
          if (!delta.rotation) delta.rotation = [0, 0, 0];
          const axisIdx = ch.axis === 'x' ? 0 : ch.axis === 'y' ? 1 : 2;
          delta.rotation[axisIdx] += val;
        } else if (ch.property === 'position') {
          if (!delta.position) delta.position = [0, 0, 0];
          const axisIdx = ch.axis === 'x' ? 0 : ch.axis === 'y' ? 1 : 2;
          delta.position[axisIdx] += val;
        }
      }
    }

    // 2. Processar trilhas de keyframes
    if (anim.keyframeTracks) {
      for (const trk of anim.keyframeTracks) {
        const canonical = instance.resolvedBoneBindings.get(trk.bone);
        if (!canonical || trk.times.length === 0) continue;

        let delta = output.get(canonical);
        if (!delta) {
          delta = {};
          output.set(canonical, delta);
        }

        if (trk.rotations && trk.rotations.length > 0) {
          const rot = this.sampleKeyframes(trk.times, trk.rotations, time);
          if (rot) {
            if (!delta.rotation) {
              delta.rotation = [rot[0], rot[1], rot[2]];
            } else {
              delta.rotation[0] += rot[0];
              delta.rotation[1] += rot[1];
              delta.rotation[2] += rot[2];
            }
          }
        }

        if (trk.positions && trk.positions.length > 0) {
          const pos = this.sampleKeyframes(trk.times, trk.positions, time);
          if (pos) {
            if (!delta.position) {
              delta.position = [pos[0], pos[1], pos[2]];
            } else {
              delta.position[0] += pos[0];
              delta.position[1] += pos[1];
              delta.position[2] += pos[2];
            }
          }
        }
      }
    }

    return output;
  }

  private sampleKeyframes(times: number[], values: number[][], time: number): [number, number, number] | null {
    if (times.length === 0 || values.length === 0) return null;
    if (time <= times[0]) return [values[0][0], values[0][1], values[0][2]];
    if (time >= times[times.length - 1]) {
      const last = values[values.length - 1];
      return [last[0], last[1], last[2]];
    }

    for (let i = 0; i < times.length - 1; i++) {
      const t0 = times[i];
      const t1 = times[i + 1];
      if (time >= t0 && time <= t1) {
        const span = t1 - t0;
        const alpha = span > 0 ? (time - t0) / span : 0;
        const v0 = values[i];
        const v1 = values[i + 1];
        return [
          v0[0] + (v1[0] - v0[0]) * alpha,
          v0[1] + (v1[1] - v0[1]) * alpha,
          v0[2] + (v1[2] - v0[2]) * alpha
        ];
      }
    }

    const last = values[values.length - 1];
    return [last[0], last[1], last[2]];
  }

  public dispose(_instance: BoundAnimationInstance): void {}
}
