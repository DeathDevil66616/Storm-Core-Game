import * as THREE from 'three';
import { ShaderManager } from './ShaderManager';
import { AdaptivePerformanceManager } from '../../utils/AdaptivePerformanceManager';

export const TERRAIN_MATERIAL_GLSL_HELPERS = /* glsl */ `
vec3 applyTerrainSurfacePBRAndGI(
  vec3 litColor,
  vec3 albedoColor,
  vec3 worldPos,
  vec3 worldNormal,
  vec3 cameraPos,
  float tileIdx,
  float cloudSunShadow
) {
  vec3 n = normalize(worldNormal);
  vec3 viewDir = normalize(cameraPos - worldPos + vec3(0.0, 0.0001, 0.0));

  // Soft hemispherical ground-to-sky ambient bounce: cool sky-blue shadow fill vs warm golden sunlit highlight
  float skyBounce = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 giFill = mix(vec3(0.89, 0.94, 1.03), vec3(1.06, 1.03, 0.97), skyBounce);

  // Fast mineral/foliage fresnel sheen + subtle botanical subsurface glow on sunlit vegetation
  float oneMinusNdotV = 1.0 - clamp(abs(dot(n, viewDir)), 0.0, 1.0);
  float fresnel = oneMinusNdotV * oneMinusNdotV * oneMinusNdotV;
  float smoothHint = (abs(tileIdx - 12.0) < 0.5 || abs(tileIdx - 13.0) < 0.5) ? 0.14 : 0.04;
  vec3 rimTint = mix(vec3(0.0), vec3(0.16, 0.20, 0.26), smoothHint) * fresnel * (1.0 - cloudSunShadow * 0.45);
  float isBotanical = (albedoColor.g > albedoColor.r * 1.08 && albedoColor.g > albedoColor.b * 1.12) ? 1.0 : 0.0;
  vec3 botanicalSss = vec3(0.06, 0.10, 0.02) * isBotanical * (0.35 + 0.65 * skyBounce) * (1.0 - cloudSunShadow * 0.5);

  return litColor * giFill + albedoColor * (rimTint + botanicalSss);
}
`;

export const WATER_SHADER_GLSL_EVAL = /* glsl */ `
vec4 evaluateEnhancedWaterSurface(
  vec3 worldPos,
  vec3 worldNormal,
  vec3 cameraPos,
  vec4 sample1,
  vec4 sample2,
  float time,
  float horizDist
) {
  vec3 n = normalize(worldNormal);
  vec3 viewDir = normalize(cameraPos - worldPos + vec3(0.0, 0.001, 0.0));
  float ndotv = clamp(abs(dot(n, viewDir)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, 2.4);

  vec4 blended = mix(sample1, sample2, 0.42);
  float causticHighlight = smoothstep(0.74, 0.96, blended.g);

  vec3 deepWater = vec3(0.07, 0.33, 0.59);
  vec3 shallowWater = vec3(0.18, 0.60, 0.84);
  vec3 skyReflect = vec3(0.66, 0.87, 1.00);

  vec3 baseCol = mix(deepWater, shallowWater, 0.46 + 0.34 * blended.b);
  baseCol += vec3(0.26, 0.36, 0.44) * (causticHighlight * 0.58);

  // Subtle sun-aligned wave glints close to camera
  float rippleSparkle = sin(worldPos.x * 2.1 + time * 2.4) * cos(worldPos.z * 2.3 - time * 1.9);
  float glint = smoothstep(0.76, 0.98, rippleSparkle) * (1.0 - smoothstep(32.0, 125.0, horizDist)) * 0.22;

  vec3 finalCol = mix(baseCol, skyReflect, fresnel * 0.58) + vec3(glint);
  float alpha = clamp(0.72 + fresnel * 0.22 + causticHighlight * 0.06, 0.68, 0.94);
  return vec4(finalCol, alpha);
}
`;

export class VoxelGeometryRenderer {
  private static instance: VoxelGeometryRenderer | null = null;

  public static getInstance(): VoxelGeometryRenderer {
    if (!this.instance) {
      this.instance = new VoxelGeometryRenderer();
    }
    return this.instance;
  }

  public isChunkInShadowRange(lod: number, distInChunks: number): boolean {
    const s = ShaderManager.getInstance().getSettings();
    if (!s.shadowsEnabled) return false;
    if (lod > 2) return false;
    const shadowCfg = ShaderManager.getInstance().getActiveShadowConfig();
    const adaptiveScale = Math.max(
      0.45,
      Math.min(1.0, (AdaptivePerformanceManager.visualState.chunkShadowDistanceMeters ?? 48) / 48)
    );
    return distInChunks <= Math.max(1.2, shadowCfg.chunkShadowMaxDist * adaptiveScale);
  }
}

export class TerrainMaterialRenderer {
  private static instance: TerrainMaterialRenderer | null = null;
  private readonly uniforms: Record<string, { value: any }> = {
    uTerrainPbrStrength: { value: 1.0 },
  };

  public static getInstance(): TerrainMaterialRenderer {
    if (!this.instance) {
      this.instance = new TerrainMaterialRenderer();
    }
    return this.instance;
  }

  public getUniforms(): Record<string, { value: any }> {
    return this.uniforms;
  }

  public sync(): void {
    const s = ShaderManager.getInstance().getSettings();
    this.uniforms.uTerrainPbrStrength.value = s.lightingIntensity ?? 1.0;
  }
}

export class WaterRenderer {
  private static instance: WaterRenderer | null = null;
  public readonly uniforms: Record<string, { value: any }> = {
    uWaterTransparency: { value: 0.75 },
    uWaterWaves: { value: 1.0 },
  };

  public static getInstance(): WaterRenderer {
    if (!this.instance) {
      this.instance = new WaterRenderer();
    }
    return this.instance;
  }

  public sync(): void {
    const s = ShaderManager.getInstance().getSettings();
    this.uniforms.uWaterTransparency.value = s.waterTransparency ?? 0.75;
    const waveScale = Math.max(0.0, Math.min(1.0, AdaptivePerformanceManager.visualState.waterWaveDetail ?? 1.0));
    this.uniforms.uWaterWaves.value = s.waterWaves ? waveScale : 0.0;
  }
}
