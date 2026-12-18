/**
 * STORM CORE ENGINE — ANIMATION RUNTIME MANAGER
 * 
 * Ponto de integração central entre o Multi-Format Animation Runtime
 * e o restante da arquitetura Storm Core (Universal Content Layer,
 * UniversalRuntimeRegistry, TargetResolver).
 */

import { AnimationEngine, AddLayerOptions } from './AnimationEngine';
import { AnimationFormatDetector } from './AnimationFormatDetector';
import { RigArchitecture, RigHumanoidThreeRefs } from './RigArchitecture';
import { 
  AnimationFormatId, 
  LoadedAnimationHandle, 
  BoundAnimationInstance, 
  RigInstance, 
  RigBindingMap 
} from './types';
import { UniversalRuntimeRegistry } from '../content/UniversalRuntimeRegistry';
import { UniversalAsset, ContentType } from '../content/types';

export class AnimationRuntimeManager {
  private static registeredEngines: Map<string, AnimationEngine> = new Map();

  /**
   * Cria e registra um AnimationEngine para uma entidade.
   */
  public static createEngineForEntity(
    entityId: string,
    entityName: string,
    rigRefs: RigHumanoidThreeRefs,
    customAliases?: Record<string, string>
  ): AnimationEngine {
    const rig = RigArchitecture.createHumanoidRig(
      `rig_${entityId}`,
      `Rig: ${entityName}`,
      rigRefs,
      customAliases
    );

    const engine = new AnimationEngine(rig);
    this.registeredEngines.set(entityId, engine);
    return engine;
  }

  public static getEngine(entityId: string): AnimationEngine | undefined {
    return this.registeredEngines.get(entityId);
  }

  public static removeEngine(entityId: string): void {
    const engine = this.registeredEngines.get(entityId);
    if (engine) {
      for (const layer of engine.getAllLayers()) {
        engine.removeLayer(layer.layerId);
      }
      this.registeredEngines.delete(entityId);
    }
  }

  /**
   * Carrega dados de animação em qualquer formato detectado (Bedrock, glTF, Blockbench, Storm Core)
   * sem conversão forçada.
   */
  public static loadAnimation(
    rawAnimationData: unknown,
    animId: string,
    name?: string,
    formatHint?: AnimationFormatId
  ): LoadedAnimationHandle {
    let provider = formatHint ? AnimationFormatDetector.getProvider(formatHint) : null;
    if (!provider) {
      provider = AnimationFormatDetector.detect(rawAnimationData);
    }

    if (!provider) {
      throw new Error(`[AnimationRuntimeManager] Nenhum provider de runtime reconheceu o formato da animação '${animId}'`);
    }

    const handle = provider.load(rawAnimationData, animId, name);

    // Registra na Universal Content Layer como UniversalAsset de tipo ANIMATION
    UniversalRuntimeRegistry.getInstance().registerAsset({
      identity: {
        id: `anim_${handle.id}`,
        uuid: `uuid_anim_${handle.id}`,
        namespace: 'sc',
        type: 'ANIMATION' as ContentType,
        target: `animation:sc:${handle.id}`,
        source: {
          type: 'BaseGame',
          id: 'storm_animation_system',
          name: 'Storm Core Animation Engine'
        },
        version: '1.0.0',
        state: 'SUPPORTED',
        metadata: {
          formatId: handle.formatId,
          duration: handle.duration,
          bonesContained: handle.bonesContained,
          eventsCount: handle.events.length
        },
        createdAt: Date.now(),
        updatedAt: Date.now()
      },
      data: handle
    });

    return handle;
  }

  /**
   * Vincula um LoadedAnimationHandle a um Rig e adiciona como uma camada ativa no AnimationEngine.
   */
  public static attachAnimationToEntity(
    engine: AnimationEngine,
    handle: LoadedAnimationHandle,
    layerOptions: AddLayerOptions,
    customMapping?: RigBindingMap
  ): BoundAnimationInstance {
    const provider = AnimationFormatDetector.getProvider(handle.formatId);
    if (!provider) {
      throw new Error(`[AnimationRuntimeManager] Provider '${handle.formatId}' não encontrado para o handle '${handle.id}'`);
    }

    const boundInstance = provider.bind(handle, engine.getRig(), customMapping);
    engine.addLayer(boundInstance, layerOptions);
    return boundInstance;
  }
}
