/**
 * STORM CORE ENGINE — ANIMATION FORMAT DETECTOR
 * 
 * Inspeciona dados brutos ou dicas de arquivo e identifica qual formato
 * de animação está presente sem forçar nenhuma conversão.
 */

import { AnimationFormatId, AnimationRuntimeProvider } from './types';
import { BedrockAnimationProvider } from './providers/BedrockAnimationProvider';
import { GltfAnimationProvider } from './providers/GltfAnimationProvider';
import { BlockbenchAnimationProvider } from './providers/BlockbenchAnimationProvider';
import { StormCoreAnimationProvider } from './providers/StormCoreAnimationProvider';

export class AnimationFormatDetector {
  private static providers: Map<AnimationFormatId, AnimationRuntimeProvider> = new Map();

  static {
    // Registro padrão dos 4 runtimes
    this.registerProvider(new BedrockAnimationProvider());
    this.registerProvider(new GltfAnimationProvider());
    this.registerProvider(new BlockbenchAnimationProvider());
    this.registerProvider(new StormCoreAnimationProvider());
  }

  /**
   * Registra um novo provedor de runtime no detector.
   */
  public static registerProvider(provider: AnimationRuntimeProvider): void {
    this.providers.set(provider.formatId, provider);
  }

  /**
   * Obtém um provedor pelo ID.
   */
  public static getProvider(formatId: AnimationFormatId): AnimationRuntimeProvider | undefined {
    return this.providers.get(formatId);
  }

  /**
   * Lista todos os provedores registrados.
   */
  public static getAllProviders(): AnimationRuntimeProvider[] {
    return Array.from(this.providers.values());
  }

  /**
   * Detecta qual provedor é capaz de interpretar o recurso de animação.
   */
  public static detect(raw: unknown, filenameHint?: string): AnimationRuntimeProvider | null {
    // 1. Testar por provedores registrados
    for (const provider of this.providers.values()) {
      if (provider.detect(raw, filenameHint)) {
        return provider;
      }
    }

    // 2. Fallbacks baseados em heurísticas estruturais de JSON
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        return this.detect(parsed, filenameHint);
      } catch {
        // Not a JSON string
      }
    }

    return null;
  }
}
