/**
 * STORM CORE ENGINE — DECOUPLED UV STRATEGIES
 * 
 * Implementação pura das estratégias de cálculo e projeção de UV para vegetação.
 * Desacopla a vegetação da fórmula fixa do atlas de blocos (tileIndex, atlas 32x16).
 * 
 * Suporta:
 * - ATLAS_TILE_UV (mapeamento linear de slots no TextureAtlas existente)
 * - INDEPENDENT_TEXTURE_UV (textura autônoma 0.0..1.0 completa)
 * - NORMALIZED_QUAD_UV (quad normalizado por face)
 * - REPEAT_UV (tiling / repetição procedural)
 * - CLAMP_UV (proteção contra bordas sangradas)
 * - PROCEDURAL_UV_MAPPER (mapeador baseado em parâmetros locais)
 */

import { UVStrategyType, UVStrategyConfig } from './types';

export interface QuadUVCoords {
  u0: number; v0: number;
  u1: number; v1: number;
  u2: number; v2: number;
  u3: number; v3: number;
}

export class UVStrategyResolver {
  /**
   * Resolve as coordenadas UV de um quad baseado na estratégia configurada.
   */
  public static resolveQuadUV(
    config: UVStrategyConfig,
    quadIndex: number = 0,
    faceOrientation: 'top' | 'side' | 'bottom' | 'diagonal' = 'diagonal'
  ): QuadUVCoords {
    switch (config.strategy) {
      case 'INDEPENDENT_TEXTURE_UV':
        return this.resolveIndependentUV(config);

      case 'NORMALIZED_QUAD_UV':
        return this.resolveNormalizedQuadUV(config);

      case 'REPEAT_UV':
        return this.resolveRepeatUV(config);

      case 'CLAMP_UV':
        return this.resolveClampUV(config);

      case 'PROCEDURAL_UV_MAPPER':
        return this.resolveProceduralUV(config, quadIndex, faceOrientation);

      case 'ATLAS_TILE_UV':
      default:
        return this.resolveAtlasTileUV(config);
    }
  }

  /**
   * 1. ATLAS_TILE_UV:
   * Mantém o padrão unitário 0..1 por quad, onde o tileIndex no vertex attribute
   * orienta a GPU para a coordenada de atlas no shader.
   */
  public static resolveAtlasTileUV(config: UVStrategyConfig): QuadUVCoords {
    const flipV = config.flipV ?? false;
    const vMin = flipV ? 1.0 : 0.0;
    const vMax = flipV ? 0.0 : 1.0;

    return {
      u0: 0.0, v0: vMin,
      u1: 1.0, v1: vMin,
      u2: 1.0, v2: vMax,
      u3: 0.0, v3: vMax,
    };
  }

  /**
   * 2. INDEPENDENT_TEXTURE_UV:
   * Coordenadas completas para texturas individuais externas que não residem no atlas de blocos.
   * Suporta offset e scale customizados.
   */
  public static resolveIndependentUV(config: UVStrategyConfig): QuadUVCoords {
    const uOff = config.uvOffset ? config.uvOffset[0] : 0.0;
    const vOff = config.uvOffset ? config.uvOffset[1] : 0.0;
    const uScale = config.uvScale ? config.uvScale[0] : 1.0;
    const vScale = config.uvScale ? config.uvScale[1] : 1.0;

    const u0 = uOff;
    const u1 = uOff + uScale;
    const v0 = vOff;
    const v1 = vOff + vScale;

    return {
      u0,
      v0,
      u1,
      v1: v0,
      u2: u1,
      v2: v1,
      u3: u0,
      v3: v1,
    };
  }

  /**
   * 3. NORMALIZED_QUAD_UV:
   * Coordenadas canônicas por quad 0.0..1.0 sem margem ou distorção.
   */
  public static resolveNormalizedQuadUV(config: UVStrategyConfig): QuadUVCoords {
    return {
      u0: 0.0, v0: 0.0,
      u1: 1.0, v1: 0.0,
      u2: 1.0, v2: 1.0,
      u3: 0.0, v3: 1.0,
    };
  }

  /**
   * 4. REPEAT_UV:
   * Permite que plantas altas ou trepadeiras repitam a textura N vezes verticalmente.
   */
  public static resolveRepeatUV(config: UVStrategyConfig): QuadUVCoords {
    const repeatU = config.uvScale ? config.uvScale[0] : 1.0;
    const repeatV = config.uvScale ? config.uvScale[1] : 2.0;

    return {
      u0: 0.0, v0: 0.0,
      u1: repeatU, v1: 0.0,
      u2: repeatU, v2: repeatV,
      u3: 0.0, v3: repeatV,
    };
  }

  /**
   * 5. CLAMP_UV:
   * Sub-retângulo com margem de segurança contra bleed de pixels vizinhos (texel margin).
   */
  public static resolveClampUV(config: UVStrategyConfig, inset: number = 0.002): QuadUVCoords {
    const min = inset;
    const max = 1.0 - inset;

    return {
      u0: min, v0: min,
      u1: max, v1: min,
      u2: max, v2: max,
      u3: min, v3: max,
    };
  }

  /**
   * 6. PROCEDURAL_UV_MAPPER:
   * Mapeamento dinâmico baseado na orientação da face (ex: topos de caule vs folhas).
   */
  public static resolveProceduralUV(
    config: UVStrategyConfig,
    quadIndex: number,
    orientation: 'top' | 'side' | 'bottom' | 'diagonal'
  ): QuadUVCoords {
    if (orientation === 'top') {
      // Subquadrante superior da textura
      return {
        u0: 0.0, v0: 0.0,
        u1: 0.5, v1: 0.0,
        u2: 0.5, v2: 0.5,
        u3: 0.0, v3: 0.5,
      };
    }

    if (orientation === 'side') {
      // Subquadrante inferior da textura
      return {
        u0: 0.0, v0: 0.5,
        u1: 0.5, v1: 0.5,
        u2: 0.5, v2: 1.0,
        u3: 0.0, v3: 1.0,
      };
    }

    // Padrão diagonal completo
    return {
      u0: 0.0, v0: 0.0,
      u1: 1.0, v1: 0.0,
      u2: 1.0, v2: 1.0,
      u3: 0.0, v3: 1.0,
    };
  }
}
