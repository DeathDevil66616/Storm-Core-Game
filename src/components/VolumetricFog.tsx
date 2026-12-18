import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { PerformanceProfiler } from '../utils/PerformanceProfiler';
import { useSettingsStore } from '../store/settingsStore';
import { useWorldStore } from '../store/worldStore';
import { usePlayerStore } from '../store/playerStore';
import { DEVICE_PERF_PROFILE } from '../utils/deviceProfile';
import { BiomeFogSystem } from '../world/BiomeFogSystem';
import {
  VolumetricFogSystem,
  computeAdaptiveFogHorizonBounds,
} from '../world/VolumetricFogSystem';
import {
  MIST_SHELL_VERTEX_SHADER,
  MIST_SHELL_FRAGMENT_SHADER,
  GOD_RAYS_VERTEX_SHADER,
  GOD_RAYS_FRAGMENT_SHADER,
} from './atmosphere/VolumetricFogShaders';
import { CONFIG } from '../config';
import { getBedrockZeroInternalY, getTerrainHeight } from '../world/procedural';
import {
  acquireCloudNoise3D,
  getOrCreateCloudNoise3D,
  releaseCloudNoise3D,
} from '../utils/cloudNoise';
import { ShaderManager } from '../world/shaders/ShaderManager';
import { WeatherSystem } from '../world/WeatherSystem';
import { AdaptivePerformanceManager } from '../utils/AdaptivePerformanceManager';

interface VolumetricFogProps {
  sunPosition: THREE.Vector3;
  moonPosition: THREE.Vector3;
}

const SHELL_OUTER_FRACS = DEVICE_PERF_PROFILE.isMobile
  ? [0.36, 0.94]
  : [0.22, 0.56, 0.95];
const SHELL_COUNT = SHELL_OUTER_FRACS.length;



const _godRaysCamForward = new THREE.Vector3();
const _godRaysSunDir = new THREE.Vector3();
const _godRaysSunProj = new THREE.Vector3();
const _godRaysColorScratch = new THREE.Color();
const _godRaysNoonTint = new THREE.Color('#ffe8b3');
const _godRaysSunsetTint = new THREE.Color('#ff9d4a');

/**
 * Renders 7 concentric world-anchored 3D volumetric mist shells that the player
 * physically walks through and that thicken naturally near the circular chunk
 * rendering boundary without staining the upper sky dome.
 * Also executes the main forward render pass at priority 1.
 */
export function VolumetricFog({ sunPosition }: VolumetricFogProps) {
  const { gl, scene, camera, size } = useThree();
  const mistGroupRef = useRef<THREE.Group>(null);
  const godRaysSkyRef = useRef<THREE.Mesh>(null);
  const godRaysFgRef = useRef<THREE.Mesh>(null);
  const lastGridRef = useRef({ gx: -999999, gz: -999999, height: 10 });
  const smoothedTerrainYRef = useRef<number | null>(null);

  const { shellGeo, shellMaterials } = useMemo(() => {
    const geo = new THREE.SphereGeometry(1, 24, 14);
    const sharedFogUniforms = VolumetricFogSystem.getInstance().getUniforms();
    const initialNoise = getOrCreateCloudNoise3D(48);

    const mats: THREE.ShaderMaterial[] = [];
    for (let i = 0; i < SHELL_COUNT; i++) {
      const mat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: MIST_SHELL_VERTEX_SHADER,
        fragmentShader: MIST_SHELL_FRAGMENT_SHADER,
        uniforms: {
          uNoiseTexture3D: { value: initialNoise },
          uShellOuterRadius: { value: 10.0 },
          uShellSlab: { value: new THREE.Vector4(1.0, 10.0, 9.0, i) },
        },
        side: THREE.BackSide,
        transparent: true,
        depthTest: true,
        depthWrite: false,
        toneMapped: true,
        fog: false,
      });
      // Share live VolumetricFogSystem uniform references without cloning values
      Object.assign(mat.uniforms, sharedFogUniforms);
      mat.customProgramCacheKey = () => 'volumetric-mist-shell-v1';
      mats.push(mat);
    }

    return { shellGeo: geo, shellMaterials: mats };
  }, []);

  const { godRaysGeo, godRaysSkyMat, godRaysFgMat } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(2, 2);
    const makeMat = (clipDepth: number, depthTest: boolean, key: string) =>
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: GOD_RAYS_VERTEX_SHADER,
        fragmentShader: GOD_RAYS_FRAGMENT_SHADER,
        uniforms: {
          uClipDepth: { value: clipDepth },
          uSunScreenUv: { value: new THREE.Vector2(0.5, 0.5) },
          uSunBeamColor: { value: new THREE.Color('#ffe8b3') },
          uAspect: { value: 1.77 },
          uStrength: { value: 0.0 },
          uTime: { value: 0.0 },
        },
        transparent: true,
        depthTest,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: true,
        fog: false,
        name: key,
      });
    const skyMat = makeMat(0.99995, true, 'storm-god-rays-sky');
    skyMat.customProgramCacheKey = () => 'storm-god-rays-sky-v1';
    const fgMat = makeMat(0.0, false, 'storm-god-rays-fg');
    fgMat.customProgramCacheKey = () => 'storm-god-rays-fg-v1';
    return { godRaysGeo: geo, godRaysSkyMat: skyMat, godRaysFgMat: fgMat };
  }, []);

  useEffect(() => {
    const tex = acquireCloudNoise3D(48);
    for (let i = 0; i < shellMaterials.length; i++) {
      shellMaterials[i].uniforms.uNoiseTexture3D.value = tex;
    }
    return () => {
      releaseCloudNoise3D();
    };
  }, [shellMaterials]);

  useEffect(() => {
    return () => {
      shellGeo.dispose();
      for (let i = 0; i < shellMaterials.length; i++) {
        shellMaterials[i].dispose();
      }
      godRaysGeo.dispose();
      godRaysSkyMat.dispose();
      godRaysFgMat.dispose();
    };
  }, [shellGeo, shellMaterials, godRaysGeo, godRaysSkyMat, godRaysFgMat]);

  // Priority 1: executes after DayNightCycle, BiomeFogSystem, and frustum/occlusion culling
  useFrame(({ clock }, delta) => {
    const s = useSettingsStore.getState();
    const wState = useWorldStore.getState();
    const pState = usePlayerStore.getState();
    const biomeFog = BiomeFogSystem.getInstance();
    const isInferno =
      biomeFog.isInfernoActive || camera.position.y < getBedrockZeroInternalY() + 0.5;
    const renderDistance = s.renderDistance || CONFIG.DEFAULT_RENDER_DISTANCE;

    const fogEnabled = Boolean(s.realisticFog3DEnabled);
    const horizonDistance = s.horizonDistance;
    const bounds = computeAdaptiveFogHorizonBounds({
      renderDistance,
      lodDistanceFactor: s.lodDistanceFactor,
      isInferno,
      chunkSize: CONFIG.CHUNK_SIZE,
      fogDensity: fogEnabled ? s.realisticFog3DDensity : 0.0,
      fogIntensity: fogEnabled ? biomeFog.currentBiomeHazeIntensity : 0.0,
      horizonDistance,
    });

    // Cached 2x2 terrain height lookup for smooth ground-hugging mist anchor & cave fade
    let subFactor = 0.0;
    let anchorWorldY = camera.position.y - 8.0;
    if (!isInferno) {
      const gx = Math.floor(camera.position.x) >> 1;
      const gz = Math.floor(camera.position.z) >> 1;
      const isLargeJump =
        smoothedTerrainYRef.current === null ||
        Math.abs(gx - lastGridRef.current.gx) > 16 ||
        Math.abs(gz - lastGridRef.current.gz) > 16;

      if (gx !== lastGridRef.current.gx || gz !== lastGridRef.current.gz) {
        lastGridRef.current.gx = gx;
        lastGridRef.current.gz = gz;
        try {
          lastGridRef.current.height = getTerrainHeight(
            Math.floor(camera.position.x),
            Math.floor(camera.position.z)
          ).height;
        } catch {
          // Keep last valid height if world generator is mid-init
        }
      }

      const localTerrainY = lastGridRef.current.height;
      if (smoothedTerrainYRef.current === null || isLargeJump) {
        smoothedTerrainYRef.current = localTerrainY;
      } else {
        smoothedTerrainYRef.current = THREE.MathUtils.lerp(
          smoothedTerrainYRef.current,
          localTerrainY,
          Math.min(1.0, Math.max(0.02, delta * 3.0))
        );
      }

      const camAboveGround = THREE.MathUtils.clamp(
        camera.position.y - smoothedTerrainYRef.current,
        -8.0,
        16.0
      );
      anchorWorldY = smoothedTerrainYRef.current + camAboveGround * 0.35;

      const subDepth =
        camera.position.y < localTerrainY - 2.5
          ? localTerrainY - 2.5 - camera.position.y
          : 0.0;
      subFactor = THREE.MathUtils.clamp(subDepth / 14.0, 0.0, 1.0);
    }

    const subOrUnderwaterFactor = pState.isUnderwater ? 1.0 : subFactor;

    VolumetricFogSystem.getInstance().update({
      enabled: fogEnabled,
      density: s.realisticFog3DDensity,
      heightBase: s.realisticFog3DHeightBase,
      falloff: s.realisticFog3DFalloff,
      sunScattering: s.realisticFog3DSunScattering,
      groundMist: s.realisticFog3DGroundMist,
      elapsedTime: clock.getElapsedTime(),
      cameraPosition: camera.position,
      sunPosition,
      baseFogColor: biomeFog.currentActiveFogColor,
      inScatterColor: biomeFog.currentInScatterColor,
      volumetricExtinction: biomeFog.currentVolumetricExtinction,
      anisotropyG: biomeFog.currentAnisotropyG,
      valleyMistBoost: biomeFog.currentValleyMistBoost,
      subOrUnderwaterFactor,
      horizonStartMeters: bounds.horizonStartMeters,
      chunkLoadLimitMeters: bounds.chunkLoadLimitMeters,
      silhouetteEndMeters: bounds.silhouetteEndMeters,
      isInferno,
      fogIntensity: biomeFog.currentBiomeHazeIntensity,
      anchorWorldY,
    });

    const showMistShells =
      fogEnabled && wState.worldLoaded && subOrUnderwaterFactor < 0.99 && bounds.circularRenderRadius > 4;

    if (mistGroupRef.current) {
      if (mistGroupRef.current.visible !== showMistShells) {
        mistGroupRef.current.visible = showMistShells;
      }
      if (showMistShells) {
        const R = bounds.circularRenderRadius;
        for (let i = 0; i < SHELL_COUNT; i++) {
          const rIn = i === 0 ? Math.min(1.5, R * 0.016) : SHELL_OUTER_FRACS[i - 1] * R;
          const rOut = SHELL_OUTER_FRACS[i] * R;
          const u = shellMaterials[i].uniforms;
          u.uShellOuterRadius.value = rOut;
          u.uShellSlab.value.set(rIn, rOut, Math.max(0.5, rOut - rIn), i);
        }
      }
    }

    // Crepuscular God-Rays volumetric scatter pass (gated cleanly by shader setting & adaptive engine)
    const shaderSettings = ShaderManager.getInstance().getSettings();
    const adaptiveGodRays = AdaptivePerformanceManager.visualState.godRaysEnabled;
    const godRaysActive =
      Boolean(shaderSettings.godRaysEnabled) &&
      adaptiveGodRays &&
      !isInferno &&
      wState.worldLoaded &&
      subOrUnderwaterFactor < 0.92;

    if (godRaysActive) {
      _godRaysSunDir.copy(sunPosition);
      if (_godRaysSunDir.lengthSq() > 0.001) {
        _godRaysSunDir.normalize();
      } else {
        _godRaysSunDir.set(0.3, 0.85, 0.2).normalize();
      }
      camera.getWorldDirection(_godRaysCamForward);
      const camSunAlign = _godRaysCamForward.dot(_godRaysSunDir);
      const sunElevFade = THREE.MathUtils.smoothstep(_godRaysSunDir.y, -0.06, 0.16);
      const viewAlignFade = THREE.MathUtils.smoothstep(camSunAlign, -0.05, 0.72);
      const weather = WeatherSystem.getInstance();
      const weatherAtten = Math.max(
        0.18,
        1.0 - weather.sunCloudShadow * 0.45 - weather.overheadDarkness * 0.65
      );
      const baseIntensity =
        THREE.MathUtils.clamp(shaderSettings.godRaysIntensity ?? 0.58, 0.0, 1.5) *
        sunElevFade *
        viewAlignFade *
        weatherAtten *
        (1.0 - subOrUnderwaterFactor);

      if (baseIntensity > 0.004) {
        _godRaysSunProj
          .copy(camera.position)
          .addScaledVector(_godRaysSunDir, 1000.0)
          .project(camera);
        const sunU = _godRaysSunProj.x * 0.5 + 0.5;
        const sunV = _godRaysSunProj.y * 0.5 + 0.5;
        const sunsetMix = THREE.MathUtils.clamp((0.28 - Math.abs(_godRaysSunDir.y)) / 0.28, 0, 1);
        _godRaysColorScratch.copy(_godRaysNoonTint).lerp(_godRaysSunsetTint, sunsetMix);
        const aspect = size.width / Math.max(1, size.height);
        const elapsed = clock.getElapsedTime();

        const su = godRaysSkyMat.uniforms;
        su.uSunScreenUv.value.set(sunU, sunV);
        su.uSunBeamColor.value.copy(_godRaysColorScratch);
        su.uAspect.value = aspect;
        su.uStrength.value = baseIntensity * 0.44;
        su.uTime.value = elapsed;

        const fu = godRaysFgMat.uniforms;
        fu.uSunScreenUv.value.set(sunU, sunV);
        fu.uSunBeamColor.value.copy(_godRaysColorScratch);
        fu.uAspect.value = aspect;
        fu.uStrength.value = baseIntensity * 0.12;
        fu.uTime.value = elapsed;

        if (godRaysSkyRef.current) godRaysSkyRef.current.visible = true;
        if (godRaysFgRef.current) godRaysFgRef.current.visible = true;
      } else {
        if (godRaysSkyRef.current) godRaysSkyRef.current.visible = false;
        if (godRaysFgRef.current) godRaysFgRef.current.visible = false;
      }
    } else {
      if (godRaysSkyRef.current) godRaysSkyRef.current.visible = false;
      if (godRaysFgRef.current) godRaysFgRef.current.visible = false;
    }

    PerformanceProfiler.attachRenderer(gl);
    const renderCpuT0 = performance.now();
    PerformanceProfiler.beginGpuPass(gl, 'main');

    gl.setRenderTarget(null);
    gl.render(scene, camera);

    PerformanceProfiler.endGpuPass(gl, 'main');
    PerformanceProfiler.recordStage('renderSubmissionMs', performance.now() - renderCpuT0);
    PerformanceProfiler.recordMainRenderAfterPass(gl);
    if (PerformanceProfiler.isOverlayOpen()) {
      PerformanceProfiler.inspectSceneCounts(scene);
    }
    PerformanceProfiler.endFrame(gl);
  }, 1);

  return (
    <>
      <group ref={mistGroupRef} visible={false}>
        {shellMaterials.map((mat, i) => (
          <mesh
            key={i}
            geometry={shellGeo}
            material={mat}
            renderOrder={19 - i}
            frustumCulled={false}
          />
        ))}
      </group>
      <mesh
        ref={godRaysSkyRef}
        geometry={godRaysGeo}
        material={godRaysSkyMat}
        renderOrder={-850}
        frustumCulled={false}
        visible={false}
      />
      <mesh
        ref={godRaysFgRef}
        geometry={godRaysGeo}
        material={godRaysFgMat}
        renderOrder={40}
        frustumCulled={false}
        visible={false}
      />
    </>
  );
}
