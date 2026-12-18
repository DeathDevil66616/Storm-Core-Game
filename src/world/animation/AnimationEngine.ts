/**
 * STORM CORE ENGINE — MULTI-FORMAT ANIMATION ENGINE
 * 
 * Orquestrador central de animações de múltiplos formatos coexistentes.
 * Não interpreta internamente nenhum formato específico — delega a avaliação
 * para os respectivos AnimationRuntimeProviders.
 * 
 * Responsabilidades:
 * - Gerenciamento de múltiplas camadas (Layers) e prioridades
 * - Resolução explícita de conflitos (Bone Masking, Channel Ownership, Exclusividade Temporária)
 * - Modos de composição (OVERRIDE, BLEND, ADDITIVE)
 * - Fading suave e cross-fade entre animações
 * - Disparo de eventos da timeline para a entidade / motor
 * - Aplicação final no esqueleto / RigInstance
 */

import { 
  RigInstance, 
  AnimationLayer, 
  BoundAnimationInstance, 
  BlendMode, 
  BoneMask, 
  BoneTransformDelta, 
  ChannelOwnershipRule, 
  AnimationEventListener, 
  AnimationEvalContext,
  AnimationTimelineEvent
} from './types';
import { RigArchitecture } from './RigArchitecture';

export interface AddLayerOptions {
  layerId: string;
  name?: string;
  priority?: number;
  weight?: number;
  blendMode?: BlendMode;
  boneMask?: BoneMask;
  speed?: number;
  loopMode?: 'ONCE' | 'LOOP' | 'PING_PONG';
  autoPlay?: boolean;
}

export interface BoneControlReport {
  boneId: string;
  activeControllerLayerId?: string;
  activeProviderId?: string;
  blendMode?: BlendMode;
  weight?: number;
  isLockedExclusive?: boolean;
}

export class AnimationEngine {
  private rig: RigInstance;
  private layers: Map<string, AnimationLayer> = new Map();
  private channelOwnerships: Map<string, ChannelOwnershipRule> = new Map(); // boneId -> rule
  private eventListeners: Set<AnimationEventListener> = new Set();

  constructor(rig: RigInstance) {
    this.rig = rig;
  }

  public getRig(): RigInstance {
    return this.rig;
  }

  // ==========================================================================
  // 1. LAYER MANAGEMENT & LIFECYCLE
  // ==========================================================================

  /**
   * Adiciona uma camada de animação ao orquestrador.
   */
  public addLayer(
    boundAnimation: BoundAnimationInstance,
    options: AddLayerOptions
  ): AnimationLayer {
    const layerId = options.layerId;
    const layer: AnimationLayer = {
      layerId,
      name: options.name || boundAnimation.handle.name || layerId,
      priority: options.priority ?? 0,
      weight: options.weight ?? 1.0,
      blendMode: options.blendMode ?? 'OVERRIDE',
      boneMask: options.boneMask,
      boundAnimation,
      state: options.autoPlay ? 'PLAYING' : 'STOPPED',
      speed: options.speed ?? 1.0,
      loopMode: options.loopMode ?? (boundAnimation.handle.loopByDefault ? 'LOOP' : 'ONCE'),
      currentTime: 0
    };

    this.layers.set(layerId, layer);
    return layer;
  }

  /**
   * Remove uma camada de animação e libera suas exclusividades.
   */
  public removeLayer(layerId: string): void {
    const layer = this.layers.get(layerId);
    if (!layer) return;

    // Liberar bloqueios exclusivos desta camada
    this.releaseExclusiveLocksForLayer(layerId);

    // Descartar instância no provider
    layer.boundAnimation.provider.dispose(layer.boundAnimation);
    this.layers.delete(layerId);
  }

  public getLayer(layerId: string): AnimationLayer | undefined {
    return this.layers.get(layerId);
  }

  public getAllLayers(): AnimationLayer[] {
    return Array.from(this.layers.values());
  }

  public play(layerId: string): void {
    const layer = this.layers.get(layerId);
    if (layer) {
      layer.state = 'PLAYING';
    }
  }

  public pause(layerId: string): void {
    const layer = this.layers.get(layerId);
    if (layer) {
      layer.state = 'PAUSED';
    }
  }

  public stop(layerId: string): void {
    const layer = this.layers.get(layerId);
    if (layer) {
      layer.state = 'STOPPED';
      layer.currentTime = 0;
      this.releaseExclusiveLocksForLayer(layerId);
    }
  }

  public setLayerWeight(layerId: string, weight: number): void {
    const layer = this.layers.get(layerId);
    if (layer) {
      layer.weight = Math.max(0, Math.min(1, weight));
    }
  }

  public setLayerSpeed(layerId: string, speed: number): void {
    const layer = this.layers.get(layerId);
    if (layer) {
      layer.speed = speed;
    }
  }

  public setBoneMask(layerId: string, mask?: BoneMask): void {
    const layer = this.layers.get(layerId);
    if (layer) {
      layer.boneMask = mask;
    }
  }

  // ==========================================================================
  // 2. CROSS-FADING & TRANSITIONS
  // ==========================================================================

  public fadeIn(layerId: string, durationSeconds: number): void {
    const layer = this.layers.get(layerId);
    if (!layer) return;

    layer.state = 'FADING_IN';
    layer.fadeInitialWeight = layer.weight;
    layer.fadeTargetWeight = 1.0;
    layer.fadeDuration = Math.max(0.01, durationSeconds);
    layer.fadeTimeRemaining = layer.fadeDuration;
  }

  public fadeOut(layerId: string, durationSeconds: number): void {
    const layer = this.layers.get(layerId);
    if (!layer) return;

    layer.state = 'FADING_OUT';
    layer.fadeInitialWeight = layer.weight;
    layer.fadeTargetWeight = 0.0;
    layer.fadeDuration = Math.max(0.01, durationSeconds);
    layer.fadeTimeRemaining = layer.fadeDuration;
  }

  public crossFade(fromLayerId: string, toLayerId: string, durationSeconds: number): void {
    this.fadeOut(fromLayerId, durationSeconds);
    this.play(toLayerId);
    this.fadeIn(toLayerId, durationSeconds);
  }

  // ==========================================================================
  // 3. CHANNEL OWNERSHIP & TEMPORARY EXCLUSIVITY
  // ==========================================================================

  /**
   * Adquire controle exclusivo sobre um osso para uma camada durante um tempo limitado.
   */
  public acquireExclusiveChannel(
    layerId: string,
    boneId: string,
    timeoutSeconds?: number
  ): boolean {
    const current = this.channelOwnerships.get(boneId);
    if (current && current.exclusiveOwnerLayerId !== layerId) {
      const ownerLayer = this.layers.get(current.exclusiveOwnerLayerId);
      const requester = this.layers.get(layerId);
      if (ownerLayer && requester && ownerLayer.priority > requester.priority) {
        return false; // Rejeitado: dono atual tem maior prioridade
      }
    }

    this.channelOwnerships.set(boneId, {
      boneId,
      channel: 'all',
      exclusiveOwnerLayerId: layerId,
      timeoutSeconds
    });
    return true;
  }

  public releaseExclusiveChannel(boneId: string): void {
    this.channelOwnerships.delete(boneId);
  }

  public releaseExclusiveLocksForLayer(layerId: string): void {
    for (const [boneId, rule] of this.channelOwnerships.entries()) {
      if (rule.exclusiveOwnerLayerId === layerId) {
        this.channelOwnerships.delete(boneId);
      }
    }
  }

  // ==========================================================================
  // 4. EVENT SUBSCRIPTION
  // ==========================================================================

  public addEventListener(listener: AnimationEventListener): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  private dispatchEvent(event: AnimationTimelineEvent, layerId: string): void {
    for (const listener of this.eventListeners) {
      try {
        listener(event, layerId);
      } catch (err) {
        console.error(`[AnimationEngine] Erro no listener de evento:`, err);
      }
    }
  }

  // ==========================================================================
  // 5. UPDATE CYCLE & TRANSFORM COMPOSITION
  // ==========================================================================

  /**
   * Atualiza todas as camadas ativas, resolve conflitos e aplica no Rig.
   */
  public update(deltaSeconds: number, globalTime: number): void {
    // 1. Atualizar timeouts de exclusividade
    for (const [boneId, rule] of Array.from(this.channelOwnerships.entries())) {
      if (rule.timeoutSeconds !== undefined) {
        rule.timeoutSeconds -= deltaSeconds;
        if (rule.timeoutSeconds <= 0) {
          this.channelOwnerships.delete(boneId);
        }
      }
    }

    // 2. Ordenar camadas por prioridade crescente (camadas de menor prioridade avaliadas primeiro)
    const sortedLayers = Array.from(this.layers.values()).sort((a, b) => a.priority - b.priority);

    // Mapa de deltas acumulados finais por osso
    const finalAccumulatedDeltas = new Map<string, BoneTransformDelta>();

    const evalContext: AnimationEvalContext = {
      deltaSeconds,
      globalTime
    };

    // 3. Avaliar cada camada
    for (const layer of sortedLayers) {
      if (layer.state === 'STOPPED' || layer.state === 'PAUSED') continue;

      // Gerenciar transições de Fade
      if (layer.fadeTimeRemaining !== undefined && layer.fadeDuration) {
        layer.fadeTimeRemaining -= deltaSeconds;
        const progress = 1 - Math.max(0, layer.fadeTimeRemaining / layer.fadeDuration);
        const startW = layer.fadeInitialWeight ?? 0;
        const endW = layer.fadeTargetWeight ?? 1;
        layer.weight = startW + (endW - startW) * progress;

        if (layer.fadeTimeRemaining <= 0) {
          layer.fadeTimeRemaining = undefined;
          if (layer.state === 'FADING_OUT') {
            layer.state = 'STOPPED';
            this.releaseExclusiveLocksForLayer(layer.layerId);
            continue;
          } else if (layer.state === 'FADING_IN') {
            layer.state = 'PLAYING';
          }
        }
      }

      if (layer.weight <= 0.0001) continue;

      const prevTime = layer.currentTime;
      const duration = layer.boundAnimation.handle.duration || 1.0;

      // Avançar tempo da camada
      let nextTime = prevTime + deltaSeconds * layer.speed;

      if (layer.loopMode === 'LOOP') {
        if (duration > 0) {
          nextTime = nextTime % duration;
        }
      } else if (layer.loopMode === 'ONCE') {
        if (nextTime >= duration) {
          nextTime = duration;
          layer.state = 'STOPPED';
          this.releaseExclusiveLocksForLayer(layer.layerId);
        }
      }

      layer.currentTime = nextTime;

      // Disparar eventos da timeline que cruzaram o tempo
      if (layer.boundAnimation.handle.events.length > 0) {
        for (const evt of layer.boundAnimation.handle.events) {
          if (
            (prevTime <= evt.time && nextTime >= evt.time) ||
            (prevTime > nextTime && (evt.time >= prevTime || evt.time <= nextTime)) // Envolveu o loop
          ) {
            this.dispatchEvent(evt, layer.layerId);
          }
        }
      }

      // Avaliação pelo provider específico do formato nativo
      const layerOutput = layer.boundAnimation.provider.evaluate(
        layer.boundAnimation,
        layer.currentTime,
        evalContext
      );

      // 4. Composição com resolução de conflito de canais e máscaras
      for (const [boneId, boneDelta] of layerOutput.entries()) {
        // Verificar Bone Mask
        if (layer.boneMask && layer.boneMask.length > 0 && !layer.boneMask.includes(boneId)) {
          continue; // Não autorizado a modificar este osso
        }

        // Verificar Exclusividade de Canal
        const ownership = this.channelOwnerships.get(boneId);
        if (ownership && ownership.exclusiveOwnerLayerId !== layer.layerId) {
          const owner = this.layers.get(ownership.exclusiveOwnerLayerId);
          if (owner && owner.priority > layer.priority) {
            continue; // Bloqueado por canal exclusivo de camada com maior prioridade
          }
        }

        // Aplicar combinação conforme o BlendMode da camada
        let existingDelta = finalAccumulatedDeltas.get(boneId);
        if (!existingDelta) {
          existingDelta = {
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            visible: true
          };
          finalAccumulatedDeltas.set(boneId, existingDelta);
        }

        const w = layer.weight;

        if (layer.blendMode === 'OVERRIDE') {
          // Sobreposição ponderada (lerp de 0 a 1)
          if (boneDelta.position && existingDelta.position) {
            existingDelta.position = [
              existingDelta.position[0] * (1 - w) + boneDelta.position[0] * w,
              existingDelta.position[1] * (1 - w) + boneDelta.position[1] * w,
              existingDelta.position[2] * (1 - w) + boneDelta.position[2] * w
            ];
          }
          if (boneDelta.rotation && existingDelta.rotation) {
            existingDelta.rotation = [
              existingDelta.rotation[0] * (1 - w) + boneDelta.rotation[0] * w,
              existingDelta.rotation[1] * (1 - w) + boneDelta.rotation[1] * w,
              existingDelta.rotation[2] * (1 - w) + boneDelta.rotation[2] * w
            ];
            if (boneDelta.rotationOrder) existingDelta.rotationOrder = boneDelta.rotationOrder;
          }
          if (boneDelta.scale && existingDelta.scale) {
            existingDelta.scale = [
              existingDelta.scale[0] * (1 - w) + boneDelta.scale[0] * w,
              existingDelta.scale[1] * (1 - w) + boneDelta.scale[1] * w,
              existingDelta.scale[2] * (1 - w) + boneDelta.scale[2] * w
            ];
          }
        } else if (layer.blendMode === 'ADDITIVE') {
          // Adição vetorial de offset
          if (boneDelta.position && existingDelta.position) {
            existingDelta.position[0] += boneDelta.position[0] * w;
            existingDelta.position[1] += boneDelta.position[1] * w;
            existingDelta.position[2] += boneDelta.position[2] * w;
          }
          if (boneDelta.rotation && existingDelta.rotation) {
            existingDelta.rotation[0] += boneDelta.rotation[0] * w;
            existingDelta.rotation[1] += boneDelta.rotation[1] * w;
            existingDelta.rotation[2] += boneDelta.rotation[2] * w;
          }
          if (boneDelta.scale && existingDelta.scale) {
            existingDelta.scale[0] *= 1 + (boneDelta.scale[0] - 1) * w;
            existingDelta.scale[1] *= 1 + (boneDelta.scale[1] - 1) * w;
            existingDelta.scale[2] *= 1 + (boneDelta.scale[2] - 1) * w;
          }
        } else if (layer.blendMode === 'BLEND') {
          // Mistura suave padrão
          if (boneDelta.position && existingDelta.position) {
            existingDelta.position[0] = existingDelta.position[0] * (1 - w) + boneDelta.position[0] * w;
            existingDelta.position[1] = existingDelta.position[1] * (1 - w) + boneDelta.position[1] * w;
            existingDelta.position[2] = existingDelta.position[2] * (1 - w) + boneDelta.position[2] * w;
          }
          if (boneDelta.rotation && existingDelta.rotation) {
            existingDelta.rotation[0] = existingDelta.rotation[0] * (1 - w) + boneDelta.rotation[0] * w;
            existingDelta.rotation[1] = existingDelta.rotation[1] * (1 - w) + boneDelta.rotation[1] * w;
            existingDelta.rotation[2] = existingDelta.rotation[2] * (1 - w) + boneDelta.rotation[2] * w;
          }
        }
      }
    }

    // 5. Aplicar deltas compostos diretamente no RigInstance
    for (const [boneId, delta] of finalAccumulatedDeltas.entries()) {
      RigArchitecture.applyDelta(this.rig, boneId, delta);
    }
  }

  // ==========================================================================
  // 6. INTROSPECTION & AUDITING
  // ==========================================================================

  /**
   * Retorna um relatório auditável de qual provider e camada está controlando cada osso.
   */
  public inspectBoneControl(): Map<string, BoneControlReport> {
    const report = new Map<string, BoneControlReport>();

    for (const boneId of this.rig.nodes.keys()) {
      let controllingLayer: AnimationLayer | undefined;
      const ownership = this.channelOwnerships.get(boneId);

      if (ownership) {
        controllingLayer = this.layers.get(ownership.exclusiveOwnerLayerId);
      } else {
        // Encontrar a camada com maior prioridade que afeta este osso
        let maxPriority = -Infinity;
        for (const layer of this.layers.values()) {
          if (layer.state !== 'PLAYING' && layer.state !== 'FADING_IN') continue;
          if (layer.boneMask && !layer.boneMask.includes(boneId)) continue;
          
          // Verificar se a animação realmente afeta este osso
          const targetsBone = Array.from(layer.boundAnimation.resolvedBoneBindings.values()).includes(boneId);
          if (!targetsBone) continue;

          if (layer.priority > maxPriority) {
            maxPriority = layer.priority;
            controllingLayer = layer;
          }
        }
      }

      report.set(boneId, {
        boneId,
        activeControllerLayerId: controllingLayer?.layerId,
        activeProviderId: controllingLayer?.boundAnimation.provider.formatId,
        blendMode: controllingLayer?.blendMode,
        weight: controllingLayer?.weight,
        isLockedExclusive: !!ownership
      });
    }

    return report;
  }
}
