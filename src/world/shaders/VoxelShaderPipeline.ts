/**
 * STORM CORE SHADER PIPELINE — VOXEL SHADER PIPELINE
 * 
 * Injeta shaders customizados (vento em folhagens, cel-shading,
 * tonemapping ACES, reflexos de água e saturação vibrante)
 * diretamente no pipeline de renderização do Three.js.
 */

import * as THREE from 'three';
import { ShaderManager } from './ShaderManager';
import { WeatherSystem } from '../WeatherSystem';
import { getActiveTextureResolution } from '../TextureAtlas';
import { EngineRuntimeBridge } from '../../engine/EngineRuntimeBridge';

export class VoxelShaderPipeline {
  private static instance: VoxelShaderPipeline | null = null;
  private uniforms: Record<string, { value: any }> = {
    uTime: { value: 0 },
    uCloudSunShadow: { value: 0.0 },
    uTextureResolution: { value: 16.0 },
    uWavingEnabled: { value: 0.0 },
    uWavingSpeed: { value: 1.2 },
    uWavingAmp: { value: 0.12 },
    uWaterMovementEnabled: { value: 1.0 },
    uAntiAliasingLevel: { value: 4.0 },
    uCelShading: { value: 0 },
    uRetroDither: { value: 0 },
    uSaturation: { value: 1.15 },
    uVibrance: { value: 1.05 },
    uLightingIntensity: { value: 1.0 },
    uBrightness: { value: 0.0 },
    uContrast: { value: 1.02 },
    uShadowIntensity: { value: 1.0 },
    uColorWarmth: { value: 0.0 },
    uBloomIntensity: { value: 0.0 },
    uSunTint: { value: new THREE.Color('#fffbeb') },
    uShadowTint: { value: new THREE.Color('#475569') }
  };

  private constructor() {
    this.syncWithShaderManager();
    ShaderManager.getInstance().subscribe(() => this.syncWithShaderManager());
    EngineRuntimeBridge.subscribeRenderSettings(() => this.syncWithShaderManager());
  }

  public static getInstance(): VoxelShaderPipeline {
    if (!this.instance) {
      this.instance = new VoxelShaderPipeline();
    }
    return this.instance;
  }

  public getUniforms(): Record<string, { value: any }> {
    return this.uniforms;
  }

  private syncWithShaderManager(): void {
    const s = ShaderManager.getInstance().getSettings();
    const renderSettings = EngineRuntimeBridge.getRenderSettings();
    this.uniforms.uTextureResolution.value = getActiveTextureResolution();
    this.uniforms.uWavingEnabled.value = renderSettings.foliageMovementEnabled ? 1.0 : 0.0;
    this.uniforms.uWavingSpeed.value = s.wavingSpeed ?? 1.2;
    this.uniforms.uWavingAmp.value = s.wavingAmplitude ?? 0.12;
    this.uniforms.uWaterMovementEnabled.value = renderSettings.waterMovementEnabled ? 1.0 : 0.0;
    this.uniforms.uAntiAliasingLevel.value = renderSettings.antiAliasingEnabled
      ? renderSettings.antiAliasingLevel
      : 0.0;
    this.uniforms.uCelShading.value = s.celShading ? 1.0 : 0.0;
    this.uniforms.uRetroDither.value = s.retroDithering ? 1.0 : 0.0;
    this.uniforms.uSaturation.value = s.colorSaturation ?? 1.15;
    this.uniforms.uVibrance.value = s.vibrance ?? 1.05;
    this.uniforms.uLightingIntensity.value = s.lightingIntensity ?? 1.0;
    this.uniforms.uBrightness.value = s.brightness ?? 0.0;
    this.uniforms.uContrast.value = s.contrast ?? 1.02;
    this.uniforms.uShadowIntensity.value = s.shadowIntensity ?? 1.0;
    this.uniforms.uColorWarmth.value = s.colorWarmth ?? 0.0;
    this.uniforms.uBloomIntensity.value = s.bloomEffect ? (s.bloomIntensity ?? 0.35) : (s.bloomIntensity ?? 0.0) * 0.5;
    this.uniforms.uSunTint.value.set(s.sunColorTint || '#fffbeb');
    this.uniforms.uShadowTint.value.set(s.shadowColorTint || '#475569');
  }

  public updateTime(delta: number, elapsedTime: number): void {
    this.uniforms.uTime.value = elapsedTime;
    this.uniforms.uCloudSunShadow.value = WeatherSystem.getInstance().sunCloudShadow;
    this.uniforms.uTextureResolution.value = getActiveTextureResolution();
    const renderSettings = EngineRuntimeBridge.getRenderSettings();
    this.uniforms.uWavingEnabled.value = renderSettings.foliageMovementEnabled ? 1.0 : 0.0;
    this.uniforms.uWaterMovementEnabled.value = renderSettings.waterMovementEnabled ? 1.0 : 0.0;
    this.uniforms.uAntiAliasingLevel.value = renderSettings.antiAliasingEnabled
      ? renderSettings.antiAliasingLevel
      : 0.0;
  }

  /**
   * Configura o onBeforeCompile para aplicar waving foliage e grading em meshStandardMaterial.
   */
  public attachToMaterial(material: THREE.Material): void {
    material.onBeforeCompile = (shader) => {
      // Injetar uniforms
      shader.uniforms.uTime = this.uniforms.uTime;
      shader.uniforms.uWavingEnabled = this.uniforms.uWavingEnabled;
      shader.uniforms.uWavingSpeed = this.uniforms.uWavingSpeed;
      shader.uniforms.uWavingAmp = this.uniforms.uWavingAmp;
      shader.uniforms.uCelShading = this.uniforms.uCelShading;
      shader.uniforms.uSaturation = this.uniforms.uSaturation;
      shader.uniforms.uVibrance = this.uniforms.uVibrance;
      shader.uniforms.uSunTint = this.uniforms.uSunTint;
      shader.uniforms.uShadowTint = this.uniforms.uShadowTint;

      // Injetar vertex shader para balanço de vento (folhas e vegetação)
      shader.vertexShader = `
        uniform float uTime;
        uniform float uWavingEnabled;
        uniform float uWavingSpeed;
        uniform float uWavingAmp;
        ${shader.vertexShader}
      `;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        if (uWavingEnabled > 0.5) {
          // Detectar vegetação estritamente por predominância verde e ancorar pela base local
          bool isFoliage = (vColor.g > 0.42 && vColor.g > vColor.r * 1.12 && vColor.g > vColor.b * 1.15);
          if (isFoliage) {
            float localH = clamp(fract(position.y + 0.001), 0.0, 1.0);
            float weight = localH * localH;
            float windPhase = uTime * uWavingSpeed * 2.4 + position.x * 0.8 + position.z * 0.8;
            float waveX = sin(windPhase) * uWavingAmp * 0.24 * weight;
            float waveZ = cos(windPhase * 0.85) * uWavingAmp * 0.24 * weight;
            transformed.x += waveX;
            transformed.z += waveZ;
          }
        }
        `
      );

      // Injetar fragment shader para Cel-Shading e saturação vibrante
      shader.fragmentShader = `
        uniform float uCelShading;
        uniform float uSaturation;
        uniform float uVibrance;
        ${shader.fragmentShader}
      `;

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        #include <opaque_fragment>
        
        // Hue-Preserving Luminance Cel-Shading
        if (uCelShading > 0.5) {
          float cLuma = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          if (cLuma > 0.0005) {
            float pLuma = pow(cLuma, 0.4545);
            float qPLuma = floor(pLuma * 4.5 + 0.5) / 4.5;
            float qLuma = pow(max(qPLuma, 0.0), 2.2);
            float targetLuma = max(qLuma, cLuma * 0.55);
            gl_FragColor.rgb *= clamp(targetLuma / cLuma, 0.45, 1.8);
          }
        }

        // Color Saturation & Vibrance Grading (Linear-HDR, hue-safe clamp)
        if (uSaturation != 1.0 || uVibrance != 1.0) {
          float luma = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          gl_FragColor.rgb = mix(vec3(luma), gl_FragColor.rgb, clamp(uSaturation * uVibrance, 0.78, 1.24));
        }
        `
      );
    };
  }
}
