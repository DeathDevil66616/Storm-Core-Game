import * as THREE from 'three';
import { CONFIG } from '../../config';
import { DEVICE_PERF_PROFILE } from '../../utils/deviceProfile';
import { EngineRuntimeBridge } from '../../engine/EngineRuntimeBridge';
import {
  MIN_WORLD_Y,
  SEA_LEVEL_Y,
  getBedrockZeroInternalY,
  getTerrainHeight,
  toDisplayY,
  fromDisplayY,
} from '../procedural';
import { INFERNO_CONFIG, sampleInfernoColumn } from '../inferno';
import { BlockType } from '../BlockRegistry';
import { VolumetricFogSystem } from '../VolumetricFogSystem';
import { PerformanceProfiler } from '../../utils/PerformanceProfiler';
import type { PortalActivationResult } from '../PortalSystem';
import { SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS } from './ChunkAtmosphereBridge';
import type { ChunkState } from './ChunkTypes';

const _portalCamBackupPos = new THREE.Vector3();

export class PortalViewRenderer {
  public readonly oppositeRealmGroup = new THREE.Group();
  public readonly portalMaterial: THREE.ShaderMaterial;
  public portalOppositeDirty = true;
  public portalFocusChunk: { cx: number; cz: number } | null = null;

  private portalRenderTarget: THREE.WebGLRenderTarget;
  private portalScene: THREE.Scene;
  private portalCamera = new THREE.PerspectiveCamera(75, 1, 0.1, 1500);
  private portalAmbientLight: THREE.AmbientLight;
  private portalDirLight: THREE.DirectionalLight;
  private portalSkyMesh: THREE.Mesh;
  private portalSkyMaterial: THREE.ShaderMaterial;
  private portalInfernoBg = new THREE.Color(0x4a1e12);
  private portalOverworldBg = new THREE.Color(0x78b6e8);
  private portalOverworldDaySky = new THREE.Color(0x78b6e8);
  private portalOverworldSunsetSky = new THREE.Color(0xe57c48);
  private portalOverworldNightSky = new THREE.Color(0x060a14);
  private portalSunNoonColor = new THREE.Color(0xfff6e5);
  private portalSunSunsetColor = new THREE.Color(0xff8a42);
  private portalMoonColor = new THREE.Color(0x6e8ac8);
  private portalAmbDayColor = new THREE.Color(0xdceeff);
  private portalAmbNightColor = new THREE.Color(0x16223d);
  private lastPortalCamPos = new THREE.Vector3(Infinity, Infinity, Infinity);
  private lastPortalCamQuat = new THREE.Quaternion();
  private lastPortalTimeOfDay = -1;
  private lastPortalRenderMs = 0;
  private portalFrustum = new THREE.Frustum();
  private portalProjScreenMatrix = new THREE.Matrix4();
  private portalClipPlaneWorld = new THREE.Plane();
  private portalClipPlaneCam = new THREE.Plane();
  private portalClipNormal = new THREE.Vector3();
  private portalClipPoint = new THREE.Vector3();
  private portalCornerVec = new THREE.Vector4();
  private combinedPortalBox = new THREE.Box3();

  // 3-second blinding red ignition flash state (triggered exclusively on portal frame activation)
  private portalActivationStartMs = -1;
  private readonly portalActivationDurationMs = 3000;
  private portalActivationCenter = new THREE.Vector3();
  private portalActivationRadius = 0;
  private portalActivationChunkKey: string | null = null;
  private portalActivationLight: THREE.PointLight;
  private portalActivationHaloMaterial: THREE.ShaderMaterial;
  private portalActivationHaloMesh: THREE.Mesh;

  constructor(group: THREE.Group, initialIsInfernoRealm: boolean) {
    this.portalScene = new THREE.Scene();
    this.portalScene.fog = null;
    this.portalAmbientLight = new THREE.AmbientLight(0xffffff, 0.85);
    this.portalDirLight = new THREE.DirectionalLight(0xfff4e0, 1.15);
    this.portalDirLight.position.set(120, 320, 90);

    this.portalSkyMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uIsInfernoDest: { value: 1.0 },
        uDayFactor: { value: 1.0 },
        uSunsetFactor: { value: 0.0 },
        uSunDir: { value: new THREE.Vector3(0.0, 1.0, 0.0) },
      },
      vertexShader: `
        varying vec3 vLocalDir;
        void main() {
          vLocalDir = normalize(position);
          vec4 clipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = vec4(clipPos.xy, 0.0, clipPos.w);
        }
      `,
      fragmentShader: `
        uniform float uIsInfernoDest;
        uniform float uDayFactor;
        uniform float uSunsetFactor;
        uniform vec3 uSunDir;
        varying vec3 vLocalDir;

        float hashStar(vec3 p) {
          p = fract(p * vec3(443.897, 441.423, 437.195));
          p += dot(p, p.yzx + 19.19);
          return fract((p.x + p.y) * p.z);
        }

        void main() {
          vec3 dir = normalize(vLocalDir);
          float y = dir.y;

          if (uIsInfernoDest > 0.5) {
            vec3 lavaGlow = vec3(0.88, 0.28, 0.07);
            vec3 midCavern = vec3(0.32, 0.11, 0.06);
            vec3 upperVault = vec3(0.11, 0.035, 0.025);
            float upT = smoothstep(-0.35, 0.65, y);
            vec3 col = mix(lavaGlow, midCavern, smoothstep(-0.45, 0.08, y));
            col = mix(col, upperVault, upT);
            gl_FragColor = vec4(col, 1.0);
            return;
          }

          vec3 dayZenith = vec3(0.28, 0.58, 0.92);
          vec3 dayHorizon = vec3(0.62, 0.82, 0.98);
          vec3 sunsetZenith = vec3(0.24, 0.32, 0.58);
          vec3 sunsetHorizon = vec3(0.95, 0.48, 0.24);
          vec3 nightZenith = vec3(0.015, 0.025, 0.065);
          vec3 nightHorizon = vec3(0.05, 0.08, 0.16);

          vec3 zenith = mix(nightZenith, mix(dayZenith, sunsetZenith, uSunsetFactor), uDayFactor);
          vec3 horizon = mix(nightHorizon, mix(dayHorizon, sunsetHorizon, uSunsetFactor), uDayFactor);
          float hBlend = pow(clamp(1.0 - max(0.0, y), 0.0, 1.0), 1.75);
          vec3 skyCol = mix(zenith, horizon, hBlend);

          if (y < 0.0) {
            vec3 groundBounce = mix(vec3(0.02, 0.03, 0.06), vec3(0.28, 0.42, 0.34), uDayFactor);
            skyCol = mix(horizon, groundBounce, smoothstep(0.0, -0.35, y));
          }

          vec3 sDir = normalize(uSunDir);
          float sunCos = dot(dir, sDir);
          float sunHalo = pow(max(0.0, sunCos), 12.0) * (0.35 + 0.45 * uSunsetFactor) * smoothstep(-0.15, 0.1, sDir.y);
          float sunDisc = smoothstep(0.9965, 0.9985, sunCos) * smoothstep(-0.08, 0.05, sDir.y);
          vec3 sunCol = mix(vec3(1.0, 0.96, 0.86), vec3(1.0, 0.55, 0.22), uSunsetFactor);
          skyCol += sunCol * (sunHalo + sunDisc * 1.35);

          float moonCos = dot(dir, -sDir);
          float moonDisc = smoothstep(0.9972, 0.9988, moonCos) * (1.0 - uDayFactor * 0.85);
          float moonHalo = pow(max(0.0, moonCos), 20.0) * 0.18 * (1.0 - uDayFactor);
          skyCol += vec3(0.75, 0.85, 1.0) * (moonHalo + moonDisc * 0.95);

          if (uDayFactor < 0.45 && y > 0.02) {
            float starVis = (1.0 - smoothstep(0.05, 0.45, uDayFactor)) * smoothstep(0.02, 0.22, y);
            vec3 starCell = floor(dir * 165.0);
            float sVal = hashStar(starCell);
            if (sVal > 0.992) {
              float brightness = (sVal - 0.992) * 125.0;
              skyCol += vec3(0.88, 0.93, 1.0) * brightness * starVis;
            }
          }

          gl_FragColor = vec4(skyCol, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
    });
    const skyGeo = new THREE.SphereGeometry(420, 16, 10);
    this.portalSkyMesh = new THREE.Mesh(skyGeo, this.portalSkyMaterial);
    this.portalSkyMesh.renderOrder = -10;
    this.portalSkyMesh.frustumCulled = false;

    this.portalScene.add(
      this.portalSkyMesh,
      this.portalAmbientLight,
      this.portalDirLight,
      this.oppositeRealmGroup
    );
    this.portalRenderTarget = new THREE.WebGLRenderTarget(512, 320, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false,
    });
    const initRtBytes = 512 * 320 * 8;
    PerformanceProfiler.setMemoryBufferBytes('portal_render_target', 'portalRenderTarget', initRtBytes, 'ESTIMATED');
    PerformanceProfiler.recordResourceCreated('renderTargets', 1);

    this.portalMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uPortalViewTex: { value: this.portalRenderTarget.texture },
        uPortalTexReady: { value: 0.0 },
        uTime: { value: 0.0 },
        uIsInfernoSource: { value: initialIsInfernoRealm ? 1.0 : 0.0 },
        uOverworldDayFactor: { value: 1.0 },
        uOverworldSunsetFactor: { value: 0.0 },
        uActivationActive: { value: 0.0 },
        uActivationProgress: { value: 1.0 },
        uActivationCenter: { value: new THREE.Vector3() },
        uActivationRadius: { value: 0.0 },
      },
      vertexShader: `
        varying vec4 vPortalClipPos;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPosition.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vPortalClipPos = projectionMatrix * viewMatrix * worldPosition;
          gl_Position = vPortalClipPos;
        }
      `,
      fragmentShader: `
        uniform sampler2D uPortalViewTex;
        uniform float uPortalTexReady;
        uniform float uTime;
        uniform float uIsInfernoSource;
        uniform float uOverworldDayFactor;
        uniform float uOverworldSunsetFactor;
        uniform float uActivationActive;
        uniform float uActivationProgress;
        uniform vec3 uActivationCenter;
        uniform float uActivationRadius;
        varying vec4 vPortalClipPos;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec2 vUv;

        void main() {
          vec2 ndc = vPortalClipPos.xy / max(0.0001, vPortalClipPos.w);
          vec2 screenUV = ndc * 0.5 + 0.5;

          float isZY = step(0.5, abs(vWorldNormal.x));
          float isXZ = step(0.5, abs(vWorldNormal.y));
          float localU = fract(isZY > 0.5 ? vWorldPos.z : vWorldPos.x);
          float localV = fract(isXZ > 0.5 ? vWorldPos.z : vWorldPos.y);

          float cMask = floor(vUv.x + 0.5);
          float dMask = floor(vUv.y + 0.5);
          float hasNegU = mod(cMask, 2.0);
          float hasPosU = mod(floor(cMask * 0.5), 2.0);
          float hasNegV = mod(floor(cMask * 0.25), 2.0);
          float hasPosV = mod(floor(cMask * 0.125), 2.0);

          float hasC00 = mod(dMask, 2.0);
          float hasC10 = mod(floor(dMask * 0.5), 2.0);
          float hasC01 = mod(floor(dMask * 0.25), 2.0);
          float hasC11 = mod(floor(dMask * 0.125), 2.0);

          float borderGlow = 0.0;
          borderGlow = max(borderGlow, hasNegU * (1.0 - smoothstep(0.0, 0.24, localU)));
          borderGlow = max(borderGlow, hasPosU * smoothstep(0.76, 1.0, localU));
          borderGlow = max(borderGlow, hasNegV * (1.0 - smoothstep(0.0, 0.24, localV)));
          borderGlow = max(borderGlow, hasPosV * smoothstep(0.76, 1.0, localV));

          borderGlow = max(borderGlow, hasC00 * (1.0 - smoothstep(0.0, 0.24, length(vec2(localU, localV)))));
          borderGlow = max(borderGlow, hasC10 * (1.0 - smoothstep(0.0, 0.24, length(vec2(1.0 - localU, localV)))));
          borderGlow = max(borderGlow, hasC01 * (1.0 - smoothstep(0.0, 0.24, length(vec2(localU, 1.0 - localV)))));
          borderGlow = max(borderGlow, hasC11 * (1.0 - smoothstep(0.0, 0.24, length(vec2(1.0 - localU, 1.0 - localV)))));

          float edgeMask = borderGlow * borderGlow;
          vec2 heatRipple = vec2(
            sin(vWorldPos.y * 5.0 + uTime * 3.2) * 0.0022,
            cos((vWorldPos.x + vWorldPos.z) * 5.0 - uTime * 2.7) * 0.0022
          ) * edgeMask;

          vec2 sampleUV = clamp(screenUV + heatRipple, 0.002, 0.998);

          float horizonGrad = clamp(screenUV.y, 0.0, 1.0);
          vec3 fallbackInferno = mix(vec3(0.68, 0.22, 0.08), vec3(0.18, 0.04, 0.02), smoothstep(0.15, 0.85, horizonGrad));
          vec3 owGroundDay = vec3(0.32, 0.54, 0.28);
          vec3 owGroundNight = vec3(0.03, 0.05, 0.09);
          vec3 owSkyDay = mix(vec3(0.52, 0.76, 0.96), vec3(0.92, 0.48, 0.28), uOverworldSunsetFactor);
          vec3 owSkyNight = vec3(0.024, 0.035, 0.075);
          vec3 owGround = mix(owGroundNight, owGroundDay, uOverworldDayFactor);
          vec3 owSky = mix(owSkyNight, owSkyDay, uOverworldDayFactor);
          vec3 fallbackOverworld = mix(owGround, owSky, smoothstep(0.25, 0.75, horizonGrad));
          vec3 fallbackView = uIsInfernoSource > 0.5 ? fallbackOverworld : fallbackInferno;

          vec3 livePortalColor = texture2D(uPortalViewTex, sampleUV).rgb;
          vec3 portalView = mix(fallbackView, livePortalColor, uPortalTexReady);

          float wavePhase = (isZY > 0.5 ? vWorldPos.z : vWorldPos.x) * 2.6 + vWorldPos.y * 2.6;
          float pulse = 0.5 + 0.5 * sin(uTime * 3.4 + wavePhase);
          float secondaryWave = 0.5 + 0.5 * cos(uTime * 4.8 - wavePhase * 1.4);
          vec3 deepMagma = vec3(0.82, 0.16, 0.02);
          vec3 brightEmber = vec3(1.0, 0.68, 0.18);
          vec3 emberRimColor = mix(deepMagma, brightEmber, pulse * 0.7 + secondaryWave * 0.3);

          float innerHalo = smoothstep(0.0, 0.85, borderGlow) * (0.38 + 0.16 * pulse);
          float outerCore = smoothstep(0.55, 1.0, borderGlow) * 0.52;
          float rimFactor = clamp(innerHalo + outerCore, 0.0, 0.92);
          vec3 finalColor = mix(portalView, emberRimColor, rimFactor);

          if (uActivationActive > 0.5) {
            float distToAct = length(vWorldPos - uActivationCenter);
            if (distToAct <= uActivationRadius) {
              float p = clamp(uActivationProgress, 0.0, 1.0);
              float radial = clamp(distToAct / max(0.5, uActivationRadius * 0.72), 0.0, 1.0);
              float flashDecay = pow(1.0 - p, 2.35);
              float centerClear = (1.0 - radial) * smoothstep(0.14, 0.86, p) * 0.36;
              float glareMask = clamp(flashDecay * (1.22 - centerClear), 0.0, 1.0);
              float coreFlicker = 0.72 + 0.28 * sin(uTime * 22.0 - radial * 5.5);
              vec3 crimsonCore = mix(
                vec3(1.0, 0.04, 0.02),
                vec3(1.0, 0.58, 0.44),
                pow(flashDecay, 1.35) * coreFlicker * (1.0 - radial * 0.45)
              );
              vec3 exposedPortal = finalColor * (1.0 + flashDecay * 2.1) + vec3(0.95, 0.03, 0.015) * flashDecay * 0.85;
              finalColor = mix(exposedPortal, crimsonCore, glareMask);
            }
          }

          gl_FragColor = vec4(finalColor, 0.985);
        }
      `,
      transparent: true,
      depthWrite: true,
      side: THREE.DoubleSide,
    });

    this.portalActivationLight = new THREE.PointLight(0xff1810, 0, 44, 1.3);
    this.portalActivationLight.visible = false;
    group.add(this.portalActivationLight);

    this.portalActivationHaloMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uProgress: { value: 1.0 },
        uTime: { value: 0.0 },
        uApertureRatio: { value: new THREE.Vector2(0.6, 0.7) },
        uChunkPortalReady: { value: 0.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uProgress;
        uniform float uTime;
        uniform vec2 uApertureRatio;
        uniform float uChunkPortalReady;
        varying vec2 vUv;

        void main() {
          float p = clamp(uProgress, 0.0, 1.0);
          vec2 centered = (vUv - 0.5) * 2.0;
          vec2 normBox = abs(centered) / max(vec2(0.05), uApertureRatio);
          float boxDist = max(normBox.x, normBox.y);
          float radialDist = length(centered);

          float flashDecay = pow(1.0 - p, 2.35);
          float pulse = 0.82 + 0.18 * sin(uTime * 24.0 - radialDist * 4.5);

          float insideAperture = 1.0 - smoothstep(0.92, 1.06, boxDist);
          float outerCorona = exp(-max(0.0, boxDist - 0.75) * 2.6) * (1.0 - smoothstep(0.72, 1.0, radialDist));
          float coreBoost = mix(insideAperture, insideAperture * 0.72, uChunkPortalReady);
          float intensity = clamp((coreBoost * 1.15 + outerCorona * 0.95) * flashDecay * pulse, 0.0, 1.0);
          if (intensity < 0.004) discard;

          vec3 deepRed = vec3(1.0, 0.03, 0.015);
          vec3 blindingWhiteRed = vec3(1.0, 0.62, 0.48);
          vec3 col = mix(deepRed, blindingWhiteRed, pow(intensity, 1.45));
          gl_FragColor = vec4(col, intensity);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.portalActivationHaloMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      this.portalActivationHaloMaterial
    );
    this.portalActivationHaloMesh.matrixAutoUpdate = false;
    this.portalActivationHaloMesh.frustumCulled = false;
    this.portalActivationHaloMesh.renderOrder = 15;
    this.portalActivationHaloMesh.visible = false;
    group.add(this.portalActivationHaloMesh);
  }

  public computePortalCounterpartDeltaY(
    portalBox: THREE.Box3,
    isSourceInferno: boolean
  ): number {
    const bedrockZeroY = getBedrockZeroInternalY();
    const centerX = Math.round((portalBox.min.x + portalBox.max.x) * 0.5);
    const centerZ = Math.round((portalBox.min.z + portalBox.max.z) * 0.5);
    const sourceMinY = Math.round(portalBox.min.y);
    const destIsInferno = !isSourceInferno;

    const world = EngineRuntimeBridge.getCurrentWorld();
    const mods = world?.modifiedBlocks;
    if (mods) {
      let bestDestMinY: number | null = null;
      for (const k in mods) {
        if (mods[k] !== BlockType.INFERNO_PORTAL) continue;
        const c1 = k.indexOf(',');
        const c2 = k.indexOf(',', c1 + 1);
        const bx = parseInt(k.slice(0, c1), 10);
        if (Math.abs(bx - centerX) > 6) continue;
        const bz = parseInt(k.slice(c2 + 1), 10);
        if (Math.abs(bz - centerZ) > 6) continue;
        const by = parseInt(k.slice(c1 + 1, c2), 10);
        if (Number.isFinite(by)) {
          const inDest = destIsInferno ? by < bedrockZeroY : by > bedrockZeroY;
          if (inDest && (bestDestMinY === null || by < bestDestMinY)) {
            bestDestMinY = by;
          }
        }
      }
      if (bestDestMinY !== null) {
        return bestDestMinY - sourceMinY;
      }
    }

    if (destIsInferno) {
      const overworldDisplayY = Math.max(1, toDisplayY(sourceMinY));
      const mappedNegativeDisplayY = Math.max(
        -496,
        Math.min(-35, -Math.round((overworldDisplayY / 620) * 460 + 25))
      );
      const directNegatedDisplayY = Math.max(-496, Math.min(-35, -overworldDisplayY));
      const targetInfernoDisplayY = Math.round(
        directNegatedDisplayY * 0.65 + mappedNegativeDisplayY * 0.35
      );
      const col = sampleInfernoColumn(centerX, centerZ);
      const minSafeBotDisplayY = INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y + 3;
      const maxSafeTopDisplayY = col.ceilingBottomDisplayY - 6;
      let destDisplayY = targetInfernoDisplayY;
      if (col.hasIsland && col.hasUpperIsland) {
        const d1 = Math.abs(col.floorSurfaceDisplayY + 1 - targetInfernoDisplayY);
        const d2 = Math.abs(col.upperFloorSurfaceDisplayY + 1 - targetInfernoDisplayY);
        destDisplayY =
          d1 <= d2 ? col.floorSurfaceDisplayY + 1 : col.upperFloorSurfaceDisplayY + 1;
      } else if (col.hasIsland) {
        destDisplayY = col.floorSurfaceDisplayY + 1;
      } else if (col.hasUpperIsland) {
        destDisplayY = col.upperFloorSurfaceDisplayY + 1;
      }
      destDisplayY = Math.max(minSafeBotDisplayY, Math.min(maxSafeTopDisplayY, destDisplayY));
      return fromDisplayY(destDisplayY) - sourceMinY;
    } else {
      const { height } = getTerrainHeight(centerX, centerZ);
      const destY = Math.max(height + 1, SEA_LEVEL_Y + 1, bedrockZeroY + 4);
      return destY - sourceMinY;
    }
  }

  public clearPortalActivationFlash(): void {
    this.portalActivationStartMs = -1;
    this.portalActivationChunkKey = null;
    if (this.portalMaterial.uniforms) {
      this.portalMaterial.uniforms.uActivationActive.value = 0.0;
      this.portalMaterial.uniforms.uActivationProgress.value = 1.0;
    }
    this.portalActivationHaloMesh.visible = false;
    this.portalActivationLight.visible = false;
    this.portalActivationLight.intensity = 0;
    this.portalOppositeDirty = true;
  }

  public checkClearFlashOnAirBlock(x: number, y: number, z: number): void {
    if (
      this.portalActivationStartMs > 0 &&
      Math.hypot(
        x + 0.5 - this.portalActivationCenter.x,
        y + 0.5 - this.portalActivationCenter.y,
        z + 0.5 - this.portalActivationCenter.z
      ) <= this.portalActivationRadius
    ) {
      this.clearPortalActivationFlash();
    }
  }

  public tickPortalAnimation(
    delta: number,
    isInfernoRealm: boolean,
    activeChunks: Map<string, ChunkState>
  ): void {
    if (this.portalMaterial.uniforms) {
      this.portalMaterial.uniforms.uTime.value += delta;
      this.portalMaterial.uniforms.uIsInfernoSource.value = isInfernoRealm ? 1.0 : 0.0;
    }
    if (this.portalActivationStartMs > 0) {
      const elapsedMs = performance.now() - this.portalActivationStartMs;
      if (elapsedMs < this.portalActivationDurationMs) {
        const progress = Math.max(0, Math.min(1, elapsedMs / this.portalActivationDurationMs));
        if (this.portalMaterial.uniforms) {
          this.portalMaterial.uniforms.uActivationActive.value = 1.0;
          this.portalMaterial.uniforms.uActivationProgress.value = progress;
        }
        const haloU = this.portalActivationHaloMaterial.uniforms;
        if (haloU) {
          haloU.uProgress.value = progress;
          haloU.uTime.value = this.portalMaterial.uniforms?.uTime.value ?? 0;
          const actChunk = this.portalActivationChunkKey
            ? activeChunks.get(this.portalActivationChunkKey)
            : undefined;
          haloU.uChunkPortalReady.value =
            actChunk && actChunk.state === 'ready' && actChunk.portalMesh ? 1.0 : 0.0;
        }
        this.portalActivationLight.intensity = 42.0 * Math.pow(1.0 - progress, 2.35);
      } else {
        this.clearPortalActivationFlash();
      }
    }
  }

  public triggerActivationFlash(result: PortalActivationResult): { srcCx: number; srcCz: number } {
    const sp = result.sourcePortal;
    const spanX = sp.maxX - sp.minX + 1;
    const spanY = sp.maxY - sp.minY + 1;
    const spanZ = sp.maxZ - sp.minZ + 1;
    const centerX = sp.minX + spanX * 0.5;
    const centerY = sp.minY + spanY * 0.5;
    const centerZ = sp.minZ + spanZ * 0.5;
    const srcCx = Math.floor(centerX / CONFIG.CHUNK_SIZE);
    const srcCz = Math.floor(centerZ / CONFIG.CHUNK_SIZE);

    this.portalActivationStartMs = performance.now();
    this.portalActivationChunkKey = `${srcCx},${srcCz}`;
    this.portalActivationCenter.set(centerX, centerY, centerZ);
    this.portalActivationRadius = Math.hypot(spanX, spanY, spanZ) * 0.65 + 0.85;

    if (this.portalMaterial.uniforms) {
      this.portalMaterial.uniforms.uActivationActive.value = 1.0;
      this.portalMaterial.uniforms.uActivationProgress.value = 0.0;
      this.portalMaterial.uniforms.uActivationCenter.value.copy(this.portalActivationCenter);
      this.portalMaterial.uniforms.uActivationRadius.value = this.portalActivationRadius;
    }

    const isXYPlane = spanX >= spanZ;
    const haloMargin = 2.2;
    const widthU = (isXYPlane ? spanX : spanZ) + haloMargin;
    const heightV = spanY + haloMargin;
    this.portalActivationHaloMesh.position.set(centerX, centerY, centerZ);
    this.portalActivationHaloMesh.rotation.set(0, isXYPlane ? 0 : Math.PI * 0.5, 0);
    this.portalActivationHaloMesh.scale.set(widthU, heightV, 1);
    this.portalActivationHaloMesh.updateMatrix();
    this.portalActivationHaloMesh.visible = true;

    const haloU = this.portalActivationHaloMaterial.uniforms;
    if (haloU) {
      haloU.uProgress.value = 0.0;
      haloU.uChunkPortalReady.value = 0.0;
      haloU.uApertureRatio.value.set(
        (isXYPlane ? spanX : spanZ) / widthU,
        spanY / heightV
      );
    }

    this.portalActivationLight.position.set(centerX, centerY, centerZ);
    this.portalActivationLight.intensity = 42.0;
    this.portalActivationLight.visible = true;
    this.portalOppositeDirty = true;

    return { srcCx, srcCz };
  }

  private computePortalScreenRect(
    portalBox: THREE.Box3,
    camera: THREE.Camera,
    projScreenMatrix: THREE.Matrix4
  ): { minU: number; minV: number; maxU: number; maxV: number } | null {
    if (portalBox.distanceToPoint(camera.position) <= 1.4) {
      return { minU: 0, minV: 0, maxU: 1, maxV: 1 };
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let anyFront = false;
    let anyNearClip = false;

    const bMin = portalBox.min;
    const bMax = portalBox.max;
    const v = this.portalCornerVec;

    for (let i = 0; i < 8; i++) {
      const x = (i & 1) === 0 ? bMin.x : bMax.x;
      const y = (i & 2) === 0 ? bMin.y : bMax.y;
      const z = (i & 4) === 0 ? bMin.z : bMax.z;
      v.set(x, y, z, 1.0).applyMatrix4(projScreenMatrix);
      if (v.w <= 0.12) {
        anyNearClip = true;
      } else {
        anyFront = true;
        const invW = 1.0 / v.w;
        const nx = v.x * invW;
        const ny = v.y * invW;
        if (nx < minX) minX = nx;
        if (nx > maxX) maxX = nx;
        if (ny < minY) minY = ny;
        if (ny > maxY) maxY = ny;
      }
    }

    if (!anyFront) return null;
    if (anyNearClip) {
      return { minU: 0, minV: 0, maxU: 1, maxV: 1 };
    }
    if (maxX < -1.04 || minX > 1.04 || maxY < -1.04 || minY > 1.04) {
      return null;
    }

    const margin = 0.04;
    const minU = Math.max(0, Math.min(1, minX * 0.5 + 0.5 - margin));
    const maxU = Math.max(0, Math.min(1, maxX * 0.5 + 0.5 + margin));
    const minV = Math.max(0, Math.min(1, minY * 0.5 + 0.5 - margin));
    const maxV = Math.max(0, Math.min(1, maxY * 0.5 + 0.5 + margin));
    if (maxU <= minU || maxV <= minV) return null;

    return { minU, minV, maxU, maxV };
  }

  private applyObliquePortalClipPlane(portalBox: THREE.Box3, deltaY: number): void {
    this.portalClipPlaneWorld.normal.set(0, 0, 0);
    const sizeX = portalBox.max.x - portalBox.min.x;
    const sizeZ = portalBox.max.z - portalBox.min.z;
    const centerX = (portalBox.min.x + portalBox.max.x) * 0.5;
    const centerY = (portalBox.min.y + portalBox.max.y) * 0.5 + deltaY;
    const centerZ = (portalBox.min.z + portalBox.max.z) * 0.5;
    const camPos = this.portalCamera.position;

    let perpDist = 0;
    if (sizeZ <= sizeX) {
      const dz = centerZ - camPos.z;
      perpDist = Math.abs(dz);
      if (perpDist <= 0.75) return;
      const signZ = dz >= 0 ? 1 : -1;
      this.portalClipNormal.set(0, 0, signZ);
      this.portalClipPoint.set(centerX, centerY, centerZ - signZ * 0.28);
    } else {
      const dx = centerX - camPos.x;
      perpDist = Math.abs(dx);
      if (perpDist <= 0.75) return;
      const signX = dx >= 0 ? 1 : -1;
      this.portalClipNormal.set(signX, 0, 0);
      this.portalClipPoint.set(centerX - signX * 0.28, centerY, centerZ);
    }

    this.portalClipPlaneWorld.setFromNormalAndCoplanarPoint(
      this.portalClipNormal,
      this.portalClipPoint
    );
    this.portalClipPlaneCam
      .copy(this.portalClipPlaneWorld)
      .applyMatrix4(this.portalCamera.matrixWorldInverse);

    if (this.portalClipPlaneCam.constant > 0) {
      this.portalClipPlaneCam.negate();
    }

    const cx = this.portalClipPlaneCam.normal.x;
    const cy = this.portalClipPlaneCam.normal.y;
    const cz = this.portalClipPlaneCam.normal.z;
    const cw = this.portalClipPlaneCam.constant;

    const e = this.portalCamera.projectionMatrix.elements;
    const maxSlope =
      Math.abs(cx) / Math.max(1e-4, Math.abs(e[0])) +
      Math.abs(cy) / Math.max(1e-4, Math.abs(e[5])) -
      cz;
    if (maxSlope <= 1e-4) return;
    const scale = 1.85 / Math.max(1.0, maxSlope);

    e[2] = cx * scale;
    e[6] = cy * scale;
    e[10] = cz * scale + 1.0;
    e[14] = cw * scale;
  }

  public renderPortalView(
    gl: THREE.WebGLRenderer,
    camera: THREE.Camera,
    projScreenMatrix: THREE.Matrix4,
    isInfernoRealm: boolean,
    portalChunks: Set<ChunkState>,
    oppositeRealmChunks: Map<string, ChunkState>,
    ensureOppositePreview: (cx: number, cz: number, forceRebuild: boolean) => void
  ): void {
    if (portalChunks.size === 0) {
      return;
    }

    let closestPortalChunk: ChunkState | null = null;
    let closestPortalDist = Infinity;

    for (const c of portalChunks) {
      if (c.state === 'ready' && c.portalMesh && c.portalWorldBox) {
        const d = c.portalWorldBox.distanceToPoint(camera.position);
        if (d < closestPortalDist) {
          closestPortalDist = d;
          closestPortalChunk = c;
        }
      }
    }

    if (!closestPortalChunk || closestPortalDist > 68) {
      return;
    }

    if (
      !this.portalFocusChunk ||
      this.portalFocusChunk.cx !== closestPortalChunk.cx ||
      this.portalFocusChunk.cz !== closestPortalChunk.cz
    ) {
      ensureOppositePreview(closestPortalChunk.cx, closestPortalChunk.cz, false);
    }

    this.combinedPortalBox.copy(closestPortalChunk.portalWorldBox!);
    let anyPortalMeshVisible = Boolean(closestPortalChunk.portalMesh?.visible);
    if (portalChunks.size > 1) {
      for (const c2 of portalChunks) {
        if (
          c2 !== closestPortalChunk &&
          c2.state === 'ready' &&
          c2.portalMesh &&
          c2.portalWorldBox &&
          Math.abs(c2.cx - closestPortalChunk.cx) <= 1 &&
          Math.abs(c2.cz - closestPortalChunk.cz) <= 1 &&
          c2.portalWorldBox.distanceToPoint(camera.position) <= 68
        ) {
          this.combinedPortalBox.union(c2.portalWorldBox);
          if (c2.portalMesh.visible) anyPortalMeshVisible = true;
        }
      }
    }

    if (!anyPortalMeshVisible) {
      return;
    }

    const screenRect = this.computePortalScreenRect(this.combinedPortalBox, camera, projScreenMatrix);
    if (!screenRect) {
      return;
    }

    const nowMs = performance.now();
    if (
      this.portalActivationStartMs > 0 &&
      nowMs - this.portalActivationStartMs < 420 &&
      this.combinedPortalBox.distanceToPoint(this.portalActivationCenter) <= 2.5
    ) {
      this.portalOppositeDirty = true;
      return;
    }

    const rawLiveTime = (window as any).__liveTimeOfDay;
    const liveTimeOfDay =
      typeof rawLiveTime === 'number' && Number.isFinite(rawLiveTime)
        ? rawLiveTime
        : EngineRuntimeBridge.getTimeOfDay() ?? 0.35;
    const theta = liveTimeOfDay * Math.PI * 2 - Math.PI / 2;
    const sunDirX = Math.cos(theta);
    const sunDirY = Math.sin(theta);
    const sunDirZ = Math.sin(theta) * 0.4;
    const mix = sunDirY;
    const dayFactor = THREE.MathUtils.smoothstep(mix, -0.22, 0.28);
    const sunsetFactor = Math.pow(Math.max(0, 1.0 - Math.abs(mix) * 2.3), 1.6);

    if (this.portalMaterial.uniforms) {
      this.portalMaterial.uniforms.uOverworldDayFactor.value = dayFactor;
      this.portalMaterial.uniforms.uOverworldSunsetFactor.value = sunsetFactor;
    }

    let anyOppositeReady = false;
    for (const opp of oppositeRealmChunks.values()) {
      if (opp.state === 'ready' && opp.mesh) {
        anyOppositeReady = true;
        break;
      }
    }
    if (!anyOppositeReady) {
      if (this.portalMaterial.uniforms) {
        this.portalMaterial.uniforms.uPortalTexReady.value = 0.0;
      }
      return;
    }

    const screenArea = (screenRect.maxU - screenRect.minU) * (screenRect.maxV - screenRect.minV);
    const perspCam = camera as THREE.PerspectiveCamera;
    const aspect = perspCam.isPerspectiveCamera && perspCam.aspect > 0.1 ? perspCam.aspect : 1.6;
    const baseTargetH =
      closestPortalDist < 8.5 || screenArea > 0.18
        ? 448
        : closestPortalDist < 22 || screenArea > 0.04
        ? 320
        : 192;
    const targetH = Math.min(DEVICE_PERF_PROFILE.portalMaxHeight, baseTargetH);
    const targetW = Math.min(
      DEVICE_PERF_PROFILE.isMobile ? 424 : 832,
      Math.max(160, Math.round((targetH * aspect) / 8) * 8)
    );
    if (this.portalRenderTarget.width !== targetW || this.portalRenderTarget.height !== targetH) {
      this.portalRenderTarget.setSize(targetW, targetH);
      PerformanceProfiler.setMemoryBufferBytes('portal_render_target', 'portalRenderTarget', targetW * targetH * 8, 'ESTIMATED');
      this.portalOppositeDirty = true;
    }

    const baseIntervalMs =
      closestPortalDist > 26 || screenArea < 0.025
        ? 52
        : closestPortalDist > 14 && screenArea < 0.09
        ? 28
        : 0;
    const minIntervalMs = Math.max(DEVICE_PERF_PROFILE.portalMinIntervalMs, baseIntervalMs);
    if (minIntervalMs > 0 && !this.portalOppositeDirty && nowMs - this.lastPortalRenderMs < minIntervalMs) {
      return;
    }
    const posDeltaSq = camera.position.distanceToSquared(this.lastPortalCamPos);
    const quatDot = Math.abs(camera.quaternion.dot(this.lastPortalCamQuat));
    const timeDelta = Math.abs(liveTimeOfDay - this.lastPortalTimeOfDay);
    if (
      !this.portalOppositeDirty &&
      posDeltaSq < 0.000025 &&
      quatDot > 0.999995 &&
      timeDelta < 0.0012
    ) {
      return;
    }
    const portalPrepT0 = performance.now();
    this.lastPortalCamPos.copy(camera.position);
    this.lastPortalCamQuat.copy(camera.quaternion);
    this.lastPortalTimeOfDay = liveTimeOfDay;
    this.lastPortalRenderMs = nowMs;
    this.portalOppositeDirty = false;

    const deltaY =
      closestPortalChunk.portalCounterpartDeltaY ??
      this.computePortalCounterpartDeltaY(
        closestPortalChunk.portalWorldBox!,
        Boolean(closestPortalChunk.isInferno)
      );
    closestPortalChunk.portalCounterpartDeltaY = deltaY;

    if (perspCam.isPerspectiveCamera) {
      this.portalCamera.fov = perspCam.fov;
      this.portalCamera.aspect = perspCam.aspect;
      this.portalCamera.far = perspCam.far;
    }
    this.portalCamera.near = 0.12;
    this.portalCamera.position.set(
      camera.position.x,
      camera.position.y + deltaY,
      camera.position.z
    );
    this.portalCamera.quaternion.copy(camera.quaternion);
    this.portalCamera.updateMatrixWorld(true);
    this.portalCamera.updateProjectionMatrix();

    this.portalProjScreenMatrix.multiplyMatrices(
      this.portalCamera.projectionMatrix,
      this.portalCamera.matrixWorldInverse
    );
    this.portalFrustum.setFromProjectionMatrix(this.portalProjScreenMatrix);

    this.applyObliquePortalClipPlane(this.combinedPortalBox, deltaY);
    const hasObliquePlane = this.portalClipPlaneWorld.normal.lengthSq() > 0.5;
    const isVolumeInPortalView = (box?: THREE.Box3, sphere?: THREE.Sphere): boolean => {
      if (sphere) {
        if (hasObliquePlane && this.portalClipPlaneWorld.distanceToPoint(sphere.center) < -sphere.radius) {
          return false;
        }
        if (!this.portalFrustum.intersectsSphere(sphere)) {
          return false;
        }
      }
      if (box) {
        return this.portalFrustum.intersectsBox(box);
      }
      return true;
    };

    for (const opp of oppositeRealmChunks.values()) {
      if (opp.state !== 'ready') continue;
      const chunkVisible = isVolumeInPortalView(opp.boundingBox, opp.boundingSphere);
      const secs = opp.sectionMeshes;
      if (!chunkVisible) {
        if (opp.fullMesh && opp.fullMesh.visible) opp.fullMesh.visible = false;
        if (secs) {
          for (let i = 0; i < secs.length; i++) {
            if (secs[i].mesh.visible) secs[i].mesh.visible = false;
          }
        }
        if (opp.torchMesh && opp.torchMesh.visible) opp.torchMesh.visible = false;
        if (opp.naturalWaterMesh && opp.naturalWaterMesh.visible) opp.naturalWaterMesh.visible = false;
        if (opp.crystalMesh && opp.crystalMesh.visible) opp.crystalMesh.visible = false;
        continue;
      }

      if (secs && secs.length > 0) {
        let allSecsVisible = true;
        for (let i = 0; i < secs.length; i++) {
          const sec = secs[i];
          const vis = isVolumeInPortalView(sec.worldBox, sec.worldSphere);
          if (sec.mesh.visible !== vis) sec.mesh.visible = vis;
          if (!vis) allSecsVisible = false;
        }
        if (opp.fullMesh) {
          if (allSecsVisible) {
            if (!opp.fullMesh.visible) opp.fullMesh.visible = true;
            for (let i = 0; i < secs.length; i++) {
              if (secs[i].mesh.visible) secs[i].mesh.visible = false;
            }
          } else if (opp.fullMesh.visible) {
            opp.fullMesh.visible = false;
          }
        }
      } else if (opp.fullMesh && !opp.fullMesh.visible) {
        opp.fullMesh.visible = true;
      }

      if (opp.torchMesh) {
        const vis = isVolumeInPortalView(opp.torchWorldBox, opp.torchWorldSphere);
        if (opp.torchMesh.visible !== vis) opp.torchMesh.visible = vis;
      }
      if (opp.naturalWaterMesh) {
        const vis = isVolumeInPortalView(opp.naturalWaterWorldBox, opp.naturalWaterWorldSphere);
        if (opp.naturalWaterMesh.visible !== vis) opp.naturalWaterMesh.visible = vis;
      }
      if (opp.crystalMesh) {
        const vis = isVolumeInPortalView(opp.crystalWorldBox, opp.crystalWorldSphere);
        if (opp.crystalMesh.visible !== vis) opp.crystalMesh.visible = vis;
      }
    }

    const destIsInferno = !isInfernoRealm;
    this.portalSkyMesh.position.copy(this.portalCamera.position);
    this.portalSkyMesh.updateMatrixWorld();
    const skyU = this.portalSkyMaterial.uniforms;
    if (skyU) {
      skyU.uIsInfernoDest.value = destIsInferno ? 1.0 : 0.0;
      skyU.uDayFactor.value = dayFactor;
      skyU.uSunsetFactor.value = sunsetFactor;
      skyU.uSunDir.value.set(sunDirX, sunDirY, sunDirZ).normalize();
    }

    if (destIsInferno) {
      this.portalScene.background = this.portalInfernoBg;
      this.portalAmbientLight.color.setHex(0xffb48a);
      this.portalAmbientLight.intensity = 0.72;
      this.portalDirLight.color.setHex(0xff8a4c);
      this.portalDirLight.intensity = 0.88;
      this.portalDirLight.position.set(
        this.portalCamera.position.x + 32,
        this.portalCamera.position.y + 54,
        this.portalCamera.position.z + 28
      );
    } else {
      this.portalOverworldBg
        .copy(this.portalOverworldDaySky)
        .lerp(this.portalOverworldSunsetSky, sunsetFactor);
      this.portalOverworldBg.lerpColors(
        this.portalOverworldNightSky,
        this.portalOverworldBg,
        dayFactor
      );
      this.portalScene.background = this.portalOverworldBg;

      this.portalAmbientLight.color.lerpColors(
        this.portalAmbNightColor,
        this.portalAmbDayColor,
        dayFactor
      );
      this.portalAmbientLight.intensity = THREE.MathUtils.lerp(0.22, 0.88, dayFactor);

      if (sunDirY > 0) {
        this.portalDirLight.color.lerpColors(
          this.portalSunNoonColor,
          this.portalSunSunsetColor,
          sunsetFactor
        );
        this.portalDirLight.intensity = 0.16 + dayFactor * 1.18;
        this.portalDirLight.position.set(
          this.portalCamera.position.x + sunDirX * 120,
          this.portalCamera.position.y + Math.max(24, sunDirY * 120),
          this.portalCamera.position.z + sunDirZ * 120
        );
      } else {
        this.portalDirLight.color.copy(this.portalMoonColor);
        this.portalDirLight.intensity = 0.14 + Math.max(0, -mix) * 0.24;
        this.portalDirLight.position.set(
          this.portalCamera.position.x - sunDirX * 100,
          this.portalCamera.position.y + Math.max(20, -sunDirY * 100),
          this.portalCamera.position.z - sunDirZ * 100
        );
      }
    }
    this.portalDirLight.target.position.copy(this.portalCamera.position);
    this.portalDirLight.target.updateMatrixWorld();

    const volFogU = VolumetricFogSystem.getInstance().getUniforms();
    _portalCamBackupPos.copy(SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uCameraWorldPos.value);
    const prevSilhouetteEnd = SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uSilhouetteEndMeters.value;
    const prevFogEnabled = volFogU.uFog3DEnabled.value;
    const prevFogBoundsX = volFogU.uFog3DHorizonBounds.value.x;
    const prevFogBoundsY = volFogU.uFog3DHorizonBounds.value.y;
    const prevFogBoundsZ = volFogU.uFog3DHorizonBounds.value.z;
    const prevFogBoundsW = volFogU.uFog3DHorizonBounds.value.w;
    SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uCameraWorldPos.value.copy(this.portalCamera.position);
    SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uSilhouetteEndMeters.value = 256.0;
    volFogU.uFog3DEnabled.value = 0.0;
    volFogU.uFog3DCameraPos.value.copy(this.portalCamera.position);
    volFogU.uFog3DHorizonBounds.value.set(96.0, 224.0, 256.0, isInfernoRealm ? 0.0 : 1.0);

    const rtW = this.portalRenderTarget.width;
    const rtH = this.portalRenderTarget.height;
    const scX = Math.max(0, Math.floor(screenRect.minU * rtW));
    const scY = Math.max(0, Math.floor(screenRect.minV * rtH));
    const scW = Math.min(rtW - scX, Math.ceil((screenRect.maxU - screenRect.minU) * rtW));
    const scH = Math.min(rtH - scY, Math.ceil((screenRect.maxV - screenRect.minV) * rtH));
    this.portalRenderTarget.scissor.set(scX, scY, Math.max(1, scW), Math.max(1, scH));
    this.portalRenderTarget.scissorTest = true;

    const portalPrepMs = performance.now() - portalPrepT0;
    let visibleOppChunks = 0;
    let visibleOppSections = 0;
    for (const opp of oppositeRealmChunks.values()) {
      if (opp.state !== 'ready') continue;
      let chunkHasVisible = false;
      if (opp.fullMesh && opp.fullMesh.visible) {
        chunkHasVisible = true;
        visibleOppSections += opp.sectionMeshes ? opp.sectionMeshes.length : 1;
      } else if (opp.sectionMeshes) {
        let secVis = 0;
        for (let i = 0; i < opp.sectionMeshes.length; i++) {
          if (opp.sectionMeshes[i].mesh.visible) secVis++;
        }
        if (secVis > 0) {
          chunkHasVisible = true;
          visibleOppSections += secVis;
        }
      }
      if (!chunkHasVisible && (opp.torchMesh?.visible || opp.naturalWaterMesh?.visible || opp.crystalMesh?.visible)) {
        chunkHasVisible = true;
      }
      if (chunkHasVisible) visibleOppChunks++;
    }

    const portalRenderT0 = performance.now();
    const prevTarget = gl.getRenderTarget();
    const prevAutoClear = gl.autoClear;
    const prevShadowAutoUpdate = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false;
    PerformanceProfiler.attachRenderer(gl);
    PerformanceProfiler.beginGpuPass(gl, 'portal');
    gl.setRenderTarget(this.portalRenderTarget);
    gl.autoClear = true;
    gl.clear();
    gl.render(this.portalScene, this.portalCamera);
    PerformanceProfiler.endGpuPass(gl, 'portal');
    const portalRenderCpuMs = performance.now() - portalRenderT0;

    const pInfo = gl.info.render;
    const pCalls = pInfo.calls || 0;
    const pTris = pInfo.triangles || 0;
    const pPoints = pInfo.points || 0;
    const pLines = pInfo.lines || 0;

    gl.setRenderTarget(prevTarget);
    gl.autoClear = prevAutoClear;
    gl.shadowMap.autoUpdate = prevShadowAutoUpdate;

    SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uCameraWorldPos.value.copy(_portalCamBackupPos);
    SHARED_TERRAIN_ATMOSPHERIC_UNIFORMS.uSilhouetteEndMeters.value = prevSilhouetteEnd;
    volFogU.uFog3DEnabled.value = prevFogEnabled;
    volFogU.uFog3DCameraPos.value.copy(camera.position);
    volFogU.uFog3DHorizonBounds.value.set(prevFogBoundsX, prevFogBoundsY, prevFogBoundsZ, prevFogBoundsW);

    if (this.portalMaterial.uniforms) {
      this.portalMaterial.uniforms.uPortalTexReady.value = 1.0;
    }

    PerformanceProfiler.recordPortalRender({
      resolutionWidth: rtW,
      resolutionHeight: rtH,
      drawCalls: pCalls,
      triangles: pTris,
      points: pPoints,
      lines: pLines,
      prepCpuMs: portalPrepMs,
      renderCpuMs: portalRenderCpuMs,
      visibleOppositeChunks: visibleOppChunks,
      visibleOppositeSections: visibleOppSections,
      rtBytes: rtW * rtH * 8,
    });
  }

  public dispose(): void {
    PerformanceProfiler.recordResourceDisposed('renderTargets', 1);
    PerformanceProfiler.removeMemoryBufferEntry('portal_render_target');
    this.portalRenderTarget.dispose();
    this.portalSkyMesh.geometry.dispose();
    this.portalSkyMaterial.dispose();
    this.portalActivationHaloMesh.geometry.dispose();
    this.portalActivationHaloMaterial.dispose();
    this.portalMaterial.dispose();
  }
}
