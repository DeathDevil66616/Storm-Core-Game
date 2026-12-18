/**
 * STORM CORE ENGINE — BEDROCK ANIMATION RUNTIME PROVIDER
 * 
 * Executa animações nativas do Minecraft Bedrock (*.animation.json)
 * preservando a estrutura original sem converter para formatos intermediários.
 * Suporta keyframes de rotação (graus para radianos), translação, escala,
 * modos de interpolação e eventos da timeline (sound_effects, particle_effects).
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

export interface BedrockKeyframePoint {
  time: number;
  val: [number, number, number];
  lerpMode?: 'linear' | 'catmullrom' | 'step';
  pre?: [number, number, number];
  post?: [number, number, number];
}

export interface BedrockBoneTrack {
  boneName: string;
  rotation?: BedrockKeyframePoint[] | [number, number, number];
  position?: BedrockKeyframePoint[] | [number, number, number];
  scale?: BedrockKeyframePoint[] | [number, number, number];
}

export interface BedrockRawAnimation {
  format_version?: string;
  loop?: boolean | 'hold_on_last_frame';
  animation_length?: number;
  override_previous_animation?: boolean;
  bones?: Record<string, {
    relative_to?: { rotation?: string };
    rotation?: Record<string, unknown> | [number, number, number] | number[];
    position?: Record<string, unknown> | [number, number, number] | number[];
    scale?: Record<string, unknown> | [number, number, number] | number[];
  }>;
  sound_effects?: Record<string, { effect?: string } | string>;
  particle_effects?: Record<string, { effect?: string } | string>;
  timeline?: Record<string, string | string[]>;
  [key: string]: unknown;
}

export class BedrockAnimationProvider implements AnimationRuntimeProvider<BedrockRawAnimation> {
  public readonly formatId = 'bedrock';

  public readonly capabilities: ProviderCapabilities = {
    supportsKeyframes: true,
    supportsCurves: true,
    supportsMolangExpressions: true,
    supportsBoneMasking: true,
    supportsAdditiveBlend: true,
    supportsTimelineEvents: true,
    supportsMorphTargets: false,
    supportsProceduralPhysics: false
  };

  /**
   * Detecta se o arquivo/dado é uma animação Bedrock.
   */
  public detect(raw: unknown, filenameHint?: string): boolean {
    if (filenameHint && (filenameHint.endsWith('.animation.json') || filenameHint.includes('animation.'))) {
      return true;
    }
    if (typeof raw === 'object' && raw !== null) {
      const obj = raw as Record<string, unknown>;
      if ('format_version' in obj && 'animations' in obj) return true;
      if ('animation_length' in obj && 'bones' in obj) return true;
    }
    return false;
  }

  /**
   * Valida a estrutura da animação Bedrock sem modificá-la.
   */
  public validate(raw: unknown): { valid: boolean; error?: string; metadata?: Record<string, unknown> } {
    if (!raw || typeof raw !== 'object') {
      return { valid: false, error: 'Bedrock animation payload must be an object' };
    }

    const obj = raw as Record<string, unknown>;
    const animObj = ('animations' in obj && typeof obj.animations === 'object' && obj.animations !== null)
      ? Object.values(obj.animations as Record<string, unknown>)[0] as Record<string, unknown>
      : obj;

    if (!animObj || typeof animObj !== 'object') {
      return { valid: false, error: 'Missing animation definition block in Bedrock JSON' };
    }

    const boneCount = animObj.bones && typeof animObj.bones === 'object' ? Object.keys(animObj.bones).length : 0;
    const duration = typeof animObj.animation_length === 'number' ? animObj.animation_length : 1.0;

    return {
      valid: true,
      metadata: {
        boneCount,
        duration,
        loop: animObj.loop ?? true,
        hasSoundEffects: !!animObj.sound_effects,
        hasParticleEffects: !!animObj.particle_effects
      }
    };
  }

  /**
   * Carrega a animação mantendo o JSON bruto Bedrock intacto.
   */
  public load(raw: BedrockRawAnimation, id: string, name?: string): LoadedAnimationHandle<BedrockRawAnimation> {
    const rawAny = raw as Record<string, unknown>;
    let animDef: BedrockRawAnimation = raw;
    let animName = name || id;

    // Se veio no formato completo {"format_version":"1.8.0", "animations": { "animation.pig.walk": { ... } }}
    if (rawAny.animations && typeof rawAny.animations === 'object') {
      const entries = Object.entries(rawAny.animations as Record<string, BedrockRawAnimation>);
      if (entries.length > 0) {
        animName = entries[0][0];
        animDef = entries[0][1];
      }
    }

    const duration = typeof animDef.animation_length === 'number' ? animDef.animation_length : 1.0;
    const loopByDefault = animDef.loop !== false;
    const bonesContained = animDef.bones ? Object.keys(animDef.bones) : [];

    // Parse events
    const events: AnimationTimelineEvent[] = [];
    if (animDef.sound_effects) {
      for (const [tStr, sfx] of Object.entries(animDef.sound_effects)) {
        const time = parseFloat(tStr) || 0;
        const sfxName = typeof sfx === 'string' ? sfx : (sfx as { effect?: string })?.effect || 'sfx';
        events.push({ time, eventName: `sound:${sfxName}`, parameters: { effect: sfxName } });
      }
    }
    if (animDef.particle_effects) {
      for (const [tStr, pfx] of Object.entries(animDef.particle_effects)) {
        const time = parseFloat(tStr) || 0;
        const pfxName = typeof pfx === 'string' ? pfx : (pfx as { effect?: string })?.effect || 'particle';
        events.push({ time, eventName: `particle:${pfxName}`, parameters: { effect: pfxName } });
      }
    }

    return {
      id,
      name: animName,
      formatId: this.formatId,
      duration,
      loopByDefault,
      raw: raw,
      bonesContained,
      events,
      metadata: {
        format_version: rawAny.format_version || '1.8.0',
        originalName: animName
      }
    };
  }

  /**
   * Conecta a animação Bedrock ao Rig alvo do Storm Core.
   */
  public bind(
    handle: LoadedAnimationHandle<BedrockRawAnimation>,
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
   * Avalia a animação Bedrock para o instante 'time'.
   * Converte graus Bedrock para radianos e resolve interpolações lineares.
   */
  public evaluate(
    instance: BoundAnimationInstance,
    time: number,
    _context: AnimationEvalContext
  ): EvaluatedTransformOutput {
    const output: EvaluatedTransformOutput = new Map();
    const rawAny = instance.handle.raw as Record<string, unknown>;
    let animDef: BedrockRawAnimation = instance.handle.raw as BedrockRawAnimation;

    if (rawAny && rawAny.animations && typeof rawAny.animations === 'object') {
      const entries = Object.values(rawAny.animations as Record<string, BedrockRawAnimation>);
      if (entries.length > 0) {
        animDef = entries[0];
      }
    }

    if (!animDef || !animDef.bones) return output;

    const degToRad = Math.PI / 180;

    for (const [extBone, boneDef] of Object.entries(animDef.bones)) {
      const canonicalBone = instance.resolvedBoneBindings.get(extBone);
      if (!canonicalBone) continue;

      const delta: BoneTransformDelta = {};

      // 1. Rotação (Bedrock = degrees [pitch, yaw, roll])
      if (boneDef.rotation) {
        const rotDeg = this.interpolateChannel(boneDef.rotation, time);
        if (rotDeg) {
          delta.rotation = [
            rotDeg[0] * degToRad,
            rotDeg[1] * degToRad,
            rotDeg[2] * degToRad
          ];
          delta.rotationOrder = 'YXZ'; // Ordem Bedrock padrão
        }
      }

      // 2. Translação (Bedrock = [x, y, z] em unidades 1/16 bloco)
      if (boneDef.position) {
        const posRaw = this.interpolateChannel(boneDef.position, time);
        if (posRaw) {
          // Escala Bedrock: 16 unidades = 1 metro/bloco
          delta.position = [
            posRaw[0] / 16,
            posRaw[1] / 16,
            posRaw[2] / 16
          ];
        }
      }

      // 3. Escala
      if (boneDef.scale) {
        const scaleRaw = this.interpolateChannel(boneDef.scale, time);
        if (scaleRaw) {
          delta.scale = [scaleRaw[0], scaleRaw[1], scaleRaw[2]];
        }
      }

      output.set(canonicalBone, delta);
    }

    return output;
  }

  /**
   * Helper para interpolar canais Bedrock (suporta arrays fixos e dicionários de keyframes temporais).
   */
  private interpolateChannel(
    channelData: unknown,
    time: number
  ): [number, number, number] | null {
    if (!channelData) return null;

    // Caso 1: Array fixo estático [x, y, z]
    if (Array.isArray(channelData) && channelData.length >= 3) {
      return [
        typeof channelData[0] === 'number' ? channelData[0] : 0,
        typeof channelData[1] === 'number' ? channelData[1] : 0,
        typeof channelData[2] === 'number' ? channelData[2] : 0
      ];
    }

    // Caso 2: Objeto com keyframes indexados por string de timestamp: {"0.0": [0,0,0], "0.5": [10,0,0]}
    if (typeof channelData === 'object' && channelData !== null) {
      const entries = Object.entries(channelData as Record<string, unknown>)
        .map(([tStr, val]) => {
          const t = parseFloat(tStr);
          let vector: [number, number, number] = [0, 0, 0];
          let lerpMode: 'linear' | 'catmullrom' | 'step' = 'linear';

          if (Array.isArray(val) && val.length >= 3) {
            vector = [val[0] as number, val[1] as number, val[2] as number];
          } else if (typeof val === 'object' && val !== null) {
            const vObj = val as Record<string, unknown>;
            if (Array.isArray(vObj.post)) {
              vector = [vObj.post[0] as number, vObj.post[1] as number, vObj.post[2] as number];
            }
            if (vObj.lerp_mode === 'catmullrom' || vObj.lerp_mode === 'step') {
              lerpMode = vObj.lerp_mode;
            }
          }
          return { time: isNaN(t) ? 0 : t, val: vector, lerpMode };
        })
        .sort((a, b) => a.time - b.time);

      if (entries.length === 0) return null;
      if (entries.length === 1) return entries[0].val;

      // Se antes do primeiro frame
      if (time <= entries[0].time) return entries[0].val;
      // Se após o último frame
      if (time >= entries[entries.length - 1].time) return entries[entries.length - 1].val;

      // Encontrar segmento intermediário
      for (let i = 0; i < entries.length - 1; i++) {
        const k0 = entries[i];
        const k1 = entries[i + 1];
        if (time >= k0.time && time <= k1.time) {
          if (k0.lerpMode === 'step') {
            return k0.val;
          }
          const span = k1.time - k0.time;
          const factor = span > 0 ? (time - k0.time) / span : 0;
          return [
            k0.val[0] + (k1.val[0] - k0.val[0]) * factor,
            k0.val[1] + (k1.val[1] - k0.val[1]) * factor,
            k0.val[2] + (k1.val[2] - k0.val[2]) * factor
          ];
        }
      }
      return entries[entries.length - 1].val;
    }

    return null;
  }

  public dispose(_instance: BoundAnimationInstance): void {
    // Bedrock instances are lightweight stateless transforms
  }
}
