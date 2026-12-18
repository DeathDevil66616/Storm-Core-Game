import React, { useRef, useMemo, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useSettingsStore } from '../store/settingsStore';
import { useWorldStore } from '../store/worldStore';
import { usePlayerStore } from '../store/playerStore';
import { ProceduralSkyDome } from './ProceduralSkyDome';
import { getTerrainHeight, clearProceduralColumnCache, getBedrockZeroInternalY } from '../world/procedural';
import { setActiveGlobalClimateCalendar, getActiveGlobalClimateCalendar } from '../world/climate';
import { GlobalClimateManager } from '../world/climate/GlobalClimateManager';
import { BiomeFogSystem } from '../world/BiomeFogSystem';
import { ShaderManager } from '../world/shaders/ShaderManager';
import { WeatherSystem } from '../world/WeatherSystem';
import { PerformanceProfiler } from '../utils/PerformanceProfiler';
import { VolumetricFog } from './VolumetricFog';
import { CONFIG } from '../config';
import { VolumetricClouds } from './VolumetricClouds';
import { WeatherPrecipitation } from './WeatherPrecipitation';
import {
  CELESTIAL_QUAD_VERTEX_SHADER,
  REALISTIC_SUN_FRAGMENT_SHADER,
  REALISTIC_MOON_FRAGMENT_SHADER,
  getOrCreateMoonAtlasTexture,
} from './atmosphere/CelestialShadersAndMoonAtlas';

const FOG_UNDERWATER_COLOR = new THREE.Color('#0284c7'); // Vibrant ocean blue
const FOG_CAVE_COLOR = new THREE.Color('#05070c'); // Deep subterranean cavern shadow
const CAVE_AMBIENT_COLOR = new THREE.Color('#141926'); // Subtle mineral subterranean bounce
const INFERNO_SUN_COLOR = new THREE.Color('#e8d5d2'); // Soft neutral-warm light with subtle reddish hint so grey rocks keep their natural color
const INFERNO_HEMI_SKY = new THREE.Color('#b88e8e'); // Muted dusty-rose ceiling hemisphere light
const INFERNO_HEMI_GROUND = new THREE.Color('#c9826b'); // Restrained warm ember bounce from below
const INFERNO_AMBIENT_COLOR = new THREE.Color('#d6c4c1'); // Balanced mineral-warm ambient fill with minimal red cast

// Reusable static palette and scratch colors for zero-allocation useFrame lighting
const SUN_MIDDAY_LIGHT = new THREE.Color('#fff4d6');
const SUN_SUNSET_LIGHT = new THREE.Color('#ff8e38');
const SUN_CLOUD_SHADOW_TINT = new THREE.Color('#c2d4ec');
const LIGHTNING_FLASH_COLOR = new THREE.Color('#dceeff');
const FOG_OVERCAST_DAY_COLOR = new THREE.Color('#738296');
const MOON_LIGHT_COLOR = new THREE.Color('#8cbaff');

const HEMI_DAY_SKY = new THREE.Color('#7bc2ff');
const HEMI_SUNSET_SKY = new THREE.Color('#ff965e');
const HEMI_NIGHT_SKY = new THREE.Color('#1d315c');
const HEMI_DAY_GROUND = new THREE.Color('#6f7456');
const HEMI_SUNSET_GROUND = new THREE.Color('#755340');
const HEMI_NIGHT_GROUND = new THREE.Color('#18223a');
const _hemiSkyScratch = new THREE.Color();
const _hemiGroundScratch = new THREE.Color();

const AMB_DAY_COLOR = new THREE.Color('#c2d8f8');
const AMB_NIGHT_COLOR = new THREE.Color('#131e38');
const _skyClearColor = new THREE.Color('#8fcaff');



export function DayNightCycle() {
  const renderDistance = useSettingsStore(s => s.renderDistance);
  const dayCycleSpeed = useWorldStore(s => s.dayCycleSpeed);
  const setTimeOfDay = useWorldStore(s => s.setTimeOfDay);
  const { gl, camera, scene } = useThree();

  const localTimeRef = useRef<number>(useWorldStore.getState().timeOfDay);
  const lastStoreTimeOfDayRef = useRef<number>(localTimeRef.current);

  useEffect(() => {
    const unsub = useWorldStore.subscribe((state) => {
      if (state.timeOfDay !== lastStoreTimeOfDayRef.current) {
        lastStoreTimeOfDayRef.current = state.timeOfDay;
        if (Math.abs(state.timeOfDay - localTimeRef.current) > 1e-4) {
          localTimeRef.current = state.timeOfDay;
        }
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    const syncInterval = setInterval(() => {
      if (Math.abs(useWorldStore.getState().timeOfDay - localTimeRef.current) > 1e-5) {
        lastStoreTimeOfDayRef.current = localTimeRef.current;
        setTimeOfDay(localTimeRef.current);
      }
    }, 1000);
    return () => {
      clearInterval(syncInterval);
      if (Math.abs(useWorldStore.getState().timeOfDay - localTimeRef.current) > 1e-5) {
        lastStoreTimeOfDayRef.current = localTimeRef.current;
        setTimeOfDay(localTimeRef.current);
      }
    };
  }, [setTimeOfDay]);

  const horizonDistance = useSettingsStore(s => s.horizonDistance);
  const effectiveHorizonChunks = Math.max(renderDistance + 4, horizonDistance);
  const chunkRadius = effectiveHorizonChunks * 36;
  const celestialDistance = Math.max(2200, chunkRadius * 1.45);
  const skyDistance = Math.max(3600, chunkRadius * 2.25);
  const targetCameraFar = Math.max(4800, chunkRadius * 2.8);

  const sunLightRef = useRef<THREE.DirectionalLight>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const ambientLightRef = useRef<THREE.AmbientLight>(null);
  const sunMeshRef = useRef<THREE.Mesh>(null);
  const moonMeshRef = useRef<THREE.Mesh>(null);
  const sunShaderMatRef = useRef<THREE.ShaderMaterial>(null);
  const moonShaderMatRef = useRef<THREE.ShaderMaterial>(null);
  const skyGroupRef = useRef<THREE.Group>(null);
  const subterraneanRef = useRef<number>(0);
  const elapsedClockDaysRef = useRef<number>(0);
  const moonIlluminationRef = useRef<number>(0.85);
  const starRotationRef = useRef<number>(0);
  const lastShadowSnapRef = useRef<{ x: number; y: number; z: number; theta: number }>({ x: -99999, y: -99999, z: -99999, theta: -999 });
  const shadowFrameCounterRef = useRef<number>(0);
  const appliedShadowConfigRef = useRef<{ enabled: boolean; quality: string }>({
    enabled: false,
    quality: '',
  });
  const lastSurfCacheRef = useRef<{ bx: number; bz: number; height: number }>({ bx: -999999, bz: -999999, height: 10 });

  const sunUniforms = useMemo(
    () => ({
      uSunElevation: { value: 0.5 },
      uSunsetFactor: { value: 0.0 },
      uOpacity: { value: 1.0 },
      uTime: { value: 0.0 },
    }),
    []
  );

  const moonUniforms = useMemo(
    () => ({
      uMoonAtlasTex: { value: getOrCreateMoonAtlasTexture() },
      uMoonPhaseAngle: { value: 0.45 },
      uMoonIllumination: { value: 0.85 },
      uMoonElevation: { value: 0.5 },
      uDayFactor: { value: 0.0 },
      uOpacity: { value: 1.0 },
    }),
    []
  );

  const sunPos = useMemo(() => new THREE.Vector3(), []);
  const moonPos = useMemo(() => new THREE.Vector3(), []);
  const thetaRef = useRef<number>(0);

  const cycleDuration = 300; // 5 minutes in seconds

  // Initialize shadow camera bounds once on mount from active shader settings
  useEffect(() => {
    const shaderMgr = ShaderManager.getInstance();
    const settings = shaderMgr.getSettings();
    const shadowCfg = shaderMgr.getActiveShadowConfig();
    const enabled = Boolean(settings.shadowsEnabled);
    gl.shadowMap.enabled = enabled;
    gl.shadowMap.autoUpdate = false;
    if (sunLightRef.current) {
      sunLightRef.current.castShadow = false;
      sunLightRef.current.shadow.mapSize.set(shadowCfg.mapSize, shadowCfg.mapSize);
      sunLightRef.current.shadow.radius = 2.0;
      sunLightRef.current.shadow.camera.left = -shadowCfg.frustumHalfSize;
      sunLightRef.current.shadow.camera.right = shadowCfg.frustumHalfSize;
      sunLightRef.current.shadow.camera.top = shadowCfg.frustumHalfSize;
      sunLightRef.current.shadow.camera.bottom = -shadowCfg.frustumHalfSize;
      sunLightRef.current.shadow.camera.near = 1.0;
      sunLightRef.current.shadow.camera.far = shadowCfg.cameraFar;
      sunLightRef.current.shadow.bias = shadowCfg.bias;
      sunLightRef.current.shadow.normalBias = shadowCfg.normalBias;
      sunLightRef.current.shadow.camera.updateProjectionMatrix();
      sunLightRef.current.shadow.autoUpdate = false;
      sunLightRef.current.shadow.needsUpdate = enabled;
    }
  }, [gl]);

  useEffect(() => {
    scene.fog = null;
  }, [scene]);

  useFrame((state, delta) => {
    const lgtT0 = performance.now();
    try {
    if (dayCycleSpeed > 0) {
      const nextTime = localTimeRef.current + (delta / cycleDuration) * dayCycleSpeed;
      if (nextTime >= 1.0) {
        elapsedClockDaysRef.current += Math.floor(nextTime);
      }
      localTimeRef.current = nextTime % 1.0;
    }
    (window as any).__liveTimeOfDay = localTimeRef.current;
    // Theta: 0.0 = Meia-noite (-PI/2), 0.25 = Amanhecer (0), 0.5 = Meio-dia (PI/2), 0.75 = Pôr do sol (PI)
    const theta = localTimeRef.current * Math.PI * 2 - Math.PI / 2;
    thetaRef.current = theta;

    // Starry sky moves continuously in the same celestial arc, at 0.30x of the Moon's angular speed
    starRotationRef.current = (elapsedClockDaysRef.current + localTimeRef.current) * Math.PI * 2.0 * 0.30;

    // Orbit around Z axis (sun rises in X, sets in -X) with slight Z tilt
    const sunX = Math.cos(theta) * celestialDistance;
    const sunY = Math.sin(theta) * celestialDistance;
    const sunZ = Math.sin(theta) * celestialDistance * 0.4;

    const moonX = Math.cos(theta + Math.PI) * celestialDistance;
    const moonY = Math.sin(theta + Math.PI) * celestialDistance;
    const moonZ = Math.sin(theta + Math.PI) * celestialDistance * 0.4;

    sunPos.set(sunX, sunY, sunZ);
    moonPos.set(moonX, moonY, moonZ);

    const bedrockZeroY = getBedrockZeroInternalY();
    const isInfernoRealm = camera.position.y < bedrockZeroY + 0.5;

    // Ensure camera far plane matches chunk generation boundary and sky distance
    if (camera.far !== targetCameraFar) {
      camera.far = targetCameraFar;
      camera.updateProjectionMatrix();
    }

    // Real-time shader parameters (O(1) reference read, zero allocation)
    const shaderMgr = ShaderManager.getInstance();
    const shaderSettings = shaderMgr.getSettings();
    const shadowsEnabled = Boolean(shaderSettings.shadowsEnabled);
    const shadowConfig = shaderMgr.getActiveShadowConfig();
    PerformanceProfiler.updateShadowConfig(
      shadowsEnabled && !isInfernoRealm,
      shadowConfig.mapSize,
      shadowConfig.mapSize,
      shadowConfig.updateIntervalFrames
    );
    const rtLightMult = shaderSettings.lightingIntensity ?? 1.0;
    const rtShadowMult = shaderSettings.shadowIntensity ?? 1.0;
    // Higher shadowIntensity reduces ambient fill in shadowed areas so directional shadows look deeper
    const rtAmbientShadowFill = THREE.MathUtils.clamp(1.25 - rtShadowMult * 0.25, 0.45, 1.35);

    // Synchronize Three.js shadow map settings when preset or enabled state changes
    if (
      appliedShadowConfigRef.current.enabled !== shadowsEnabled ||
      appliedShadowConfigRef.current.quality !== shadowConfig.id
    ) {
      appliedShadowConfigRef.current.enabled = shadowsEnabled;
      appliedShadowConfigRef.current.quality = shadowConfig.id;

      const targetMapType =
        shadowConfig.filterType === 'basic'
          ? THREE.BasicShadowMap
          : shadowConfig.filterType === 'pcf_soft'
          ? THREE.PCFSoftShadowMap
          : THREE.PCFShadowMap;

      const mapTypeChanged = gl.shadowMap.type !== targetMapType;
      const enabledChanged = gl.shadowMap.enabled !== shadowsEnabled;
      gl.shadowMap.enabled = shadowsEnabled;
      gl.shadowMap.type = targetMapType;
      gl.shadowMap.autoUpdate = false;
      gl.shadowMap.needsUpdate = shadowsEnabled;

      if (sunLightRef.current) {
        const sh = sunLightRef.current.shadow;
        if (!shadowsEnabled) {
          sunLightRef.current.castShadow = false;
          if (sh.map) {
            sh.map.dispose();
            (sh as any).map = null;
          }
        } else {
          if (sh.mapSize.width !== shadowConfig.mapSize || sh.mapSize.height !== shadowConfig.mapSize) {
            sh.mapSize.set(shadowConfig.mapSize, shadowConfig.mapSize);
            if (sh.map) {
              sh.map.dispose();
              (sh as any).map = null;
            }
          }
          sh.camera.left = -shadowConfig.frustumHalfSize;
          sh.camera.right = shadowConfig.frustumHalfSize;
          sh.camera.top = shadowConfig.frustumHalfSize;
          sh.camera.bottom = -shadowConfig.frustumHalfSize;
          sh.camera.near = 1.0;
          sh.camera.far = shadowConfig.cameraFar;
          sh.bias = shadowConfig.bias;
          sh.normalBias = shadowConfig.normalBias;
          sh.radius = 2.0;
          sh.camera.updateProjectionMatrix();
          sh.autoUpdate = false;
          sh.needsUpdate = true;
          lastShadowSnapRef.current.x = -99999;
        }
      }

      if (enabledChanged || mapTypeChanged) {
        scene.traverse((obj: any) => {
          if (obj.isMesh && obj.material) {
            if (Array.isArray(obj.material)) {
              for (let i = 0; i < obj.material.length; i++) {
                if (obj.material[i]) obj.material[i].needsUpdate = true;
              }
            } else {
              obj.material.needsUpdate = true;
            }
          }
        });
      }
    }

    const biomeFog = BiomeFogSystem.getInstance();
    biomeFog.update(camera.position.x, camera.position.z, delta, camera.position.y);

    if (isInfernoRealm) {
      if (skyGroupRef.current && skyGroupRef.current.visible) {
        skyGroupRef.current.visible = false;
      }
      if (sunLightRef.current) {
        if (sunLightRef.current.castShadow) {
          sunLightRef.current.castShadow = false;
        }
        const snapX = Math.round(camera.position.x * 0.5) * 2;
        const snapY = Math.round(camera.position.y * 0.5) * 2;
        const snapZ = Math.round(camera.position.z * 0.5) * 2;
        const lastSnap = lastShadowSnapRef.current;
        if (snapX !== lastSnap.x || snapY !== lastSnap.y || snapZ !== lastSnap.z) {
          lastSnap.x = snapX;
          lastSnap.y = snapY;
          lastSnap.z = snapZ;
          sunLightRef.current.position.set(snapX + 32, snapY + 54, snapZ + 28);
          sunLightRef.current.target.position.set(snapX, snapY, snapZ);
          sunLightRef.current.target.updateMatrixWorld();
        }
        sunLightRef.current.color.copy(INFERNO_SUN_COLOR);
        sunLightRef.current.intensity = 1.08 * rtLightMult;
      }
      if (hemiLightRef.current) {
        const islTintW = biomeFog.currentIslandFogWeight * 0.24;
        hemiLightRef.current.color.copy(INFERNO_HEMI_SKY).lerp(biomeFog.currentSunsetColor, islTintW);
        hemiLightRef.current.groundColor.copy(INFERNO_HEMI_GROUND).lerp(biomeFog.currentDayColor, islTintW);
        hemiLightRef.current.intensity = 0.78 * rtAmbientShadowFill * rtLightMult;
      }
      if (ambientLightRef.current) {
        ambientLightRef.current.color.copy(INFERNO_AMBIENT_COLOR);
        ambientLightRef.current.intensity = 0.64 * rtAmbientShadowFill * rtLightMult;
      }
      if (sunMeshRef.current && sunMeshRef.current.visible) sunMeshRef.current.visible = false;
      if (moonMeshRef.current && moonMeshRef.current.visible) moonMeshRef.current.visible = false;

      if (scene.fog) {
        scene.fog = null;
      }
      _skyClearColor.copy(biomeFog.currentDayColor);
      biomeFog.syncSceneFog(_skyClearColor, chunkRadius * 4, chunkRadius * 5, false);
      if (!scene.background || !(scene.background instanceof THREE.Color)) {
        scene.background = new THREE.Color().copy(_skyClearColor);
        gl.setClearColor(_skyClearColor, 1);
      } else if (!scene.background.equals(_skyClearColor)) {
        scene.background.copy(_skyClearColor);
        gl.setClearColor(_skyClearColor, 1);
      }
      return;
    }

    // Update GlobalClimateManager (40-day global seasonal calendar, regional cells, atmospheric moisture & cryosphere)
    const settingsState = useSettingsStore.getState();
    const worldLoaded = useWorldStore.getState().worldLoaded;
    const climateMgr = GlobalClimateManager.getInstance();
    const prevCal = getActiveGlobalClimateCalendar();
    climateMgr.update(
      delta,
      camera.position.x,
      camera.position.z,
      elapsedClockDaysRef.current,
      localTimeRef.current,
      cycleDuration / Math.max(0.1, dayCycleSpeed || 1),
      camera
    );
    const cal = climateMgr.getCalendarState();
    if (
      prevCal.season !== cal.seasonId ||
      Math.abs(prevCal.continuousCycleDay - cal.continuousCycleDay) > 0.05
    ) {
      setActiveGlobalClimateCalendar(cal.seasonId, cal.continuousCycleDay);
      if (prevCal.season !== cal.seasonId) {
        clearProceduralColumnCache();
        lastSurfCacheRef.current.bx = -999999;
      }
    }

    // Update WeatherSystem (4 cloud states, horizon-to-horizon transition, cloud-in-front-of-sun shadow, rain & thunder)
    const weatherT0 = performance.now();
    const weather = WeatherSystem.getInstance();
    weather.update(
      delta,
      state.clock.getElapsedTime(),
      camera.position,
      sunPos,
      settingsState.volumetricCloudsAltitude,
      115.0,
      settingsState.volumetricCloudsSpeed,
      settingsState.volumetricCloudsDensity,
      settingsState.volumetricCloudsEnabled
    );
    PerformanceProfiler.accumulateStage('weatherMs', performance.now() - weatherT0);

    const sunCloudShadow = weather.sunCloudShadow; // 0.0 = sun clear, 1.0 = cloud blocking sun relative to player
    const skyDarkness = weather.overheadDarkness;  // 0.0 = clear/cumulus, 0.24 = light overcast, 0.86 = dark storm clouds
    const lightningFlash = weather.lightningFlash; // 0.0 .. 1.0 thunder flash

    const isDay = sunY > 0;

    // Evaluate camera subterranean relative depth (cached O(1) integer column lookup)
    const isCameraUninitialized =
      !worldLoaded ||
      (Math.abs(camera.position.x) < 0.001 &&
       Math.abs(camera.position.y) < 0.001 &&
       Math.abs(camera.position.z) < 0.001) ||
      (Math.abs(camera.position.x) < 0.01 &&
       Math.abs(camera.position.z) < 0.01 &&
       Math.abs(camera.position.y - 64) < 1.0) ||
      !Number.isFinite(camera.position.x) ||
      !Number.isFinite(camera.position.y) ||
      !Number.isFinite(camera.position.z);

    let targetSubFactor = 0;
    if (!isCameraUninitialized) {
      const camBx = Math.floor(camera.position.x);
      const camBz = Math.floor(camera.position.z);
      if (camBx !== lastSurfCacheRef.current.bx || camBz !== lastSurfCacheRef.current.bz) {
        lastSurfCacheRef.current.bx = camBx;
        lastSurfCacheRef.current.bz = camBz;
        lastSurfCacheRef.current.height = getTerrainHeight(camBx, camBz).height;
      }
      const localSurfY = lastSurfCacheRef.current.height;
      const rawSubDepth = camera.position.y < localSurfY - 2.0 ? (localSurfY - 2.0) - camera.position.y : 0;
      targetSubFactor = THREE.MathUtils.clamp(rawSubDepth / 16.0, 0, 1);
    } else {
      targetSubFactor = 0;
      subterraneanRef.current = 0;
    }

    subterraneanRef.current = THREE.MathUtils.lerp(
      subterraneanRef.current,
      targetSubFactor,
      Math.min(1.0, delta * 6.0)
    );
    const subFactor = isCameraUninitialized ? 0 : subterraneanRef.current;

    if (skyGroupRef.current) {
      const showSky = subFactor < 0.95;
      if (skyGroupRef.current.visible !== showSky) {
        skyGroupRef.current.visible = showSky;
      }
    }

    // 8-day synodic lunar cycle driven persistently by GlobalClimateManager continuousCycleDay
    const lunarCycleDays = 8.0;
    const lunarProgress =
      ((((cal.continuousCycleDay - 1.0 + 6.0) % lunarCycleDays) + lunarCycleDays) % lunarCycleDays) /
      lunarCycleDays;
    const lunarPhaseAngle = lunarProgress * Math.PI * 2.0;
    const moonIllum = 0.5 + 0.5 * Math.cos(lunarPhaseAngle);
    moonIlluminationRef.current = moonIllum;

    // Normalize celestial directions
    const sunLen = Math.hypot(sunX, sunY, sunZ) || 1;
    const sunDirX = sunX / sunLen;
    const sunDirY = sunY / sunLen;
    const sunDirZ = sunZ / sunLen;

    const moonLen = Math.hypot(moonX, moonY, moonZ) || 1;
    const moonDirX = moonX / moonLen;
    const moonDirY = moonY / moonLen;
    const moonDirZ = moonZ / moonLen;

    const dayFactor = THREE.MathUtils.clamp((sunDirY + 0.14) / 0.48, 0, 1);
    const nightWeight = THREE.MathUtils.clamp(-sunDirY / 0.35, 0, 1);

    // Normalized horizon twilight factor (dawn / dusk)
    const sunsetRange = THREE.MathUtils.clamp((0.28 - Math.abs(sunDirY)) / 0.28, 0, 1);
    const sunsetElev = THREE.MathUtils.clamp((sunDirY + 0.12) / 0.20, 0, 1);
    const sunsetFactor = Math.pow(sunsetRange * sunsetElev, 1.35);

    const cloudHemiAtten = Math.max(0.52, 1.0 - sunCloudShadow * 0.16 - skyDarkness * 0.28);

    if (sunLightRef.current) {
      // Snap shadow camera anchor to preset grid to prevent per-frame shadow map re-rendering & texel shimmering
      const snapStep = shadowsEnabled ? shadowConfig.snapGridBlocks : 4.0;
      const snapX = Math.round(camera.position.x / snapStep) * snapStep;
      const snapY = Math.round(camera.position.y / snapStep) * snapStep;
      const snapZ = Math.round(camera.position.z / snapStep) * snapStep;
      const lastSnap = lastShadowSnapRef.current;
      const needsTransformUpdate =
        snapX !== lastSnap.x ||
        snapY !== lastSnap.y ||
        snapZ !== lastSnap.z ||
        Math.abs(theta - lastSnap.theta) > (shadowsEnabled ? 0.035 : 0.05);

      if (isDay) {
        const shouldCastShadow =
          shadowsEnabled && sunDirY > 0.04 && subFactor < 0.85 && rtShadowMult > 0.05;

        if (needsTransformUpdate) {
          lastSnap.x = snapX;
          lastSnap.y = snapY;
          lastSnap.z = snapZ;
          lastSnap.theta = theta;
          const lightDist = shadowsEnabled ? Math.max(45, shadowConfig.frustumHalfSize * 1.35) : 55;
          sunLightRef.current.position.set(
            snapX + sunDirX * lightDist,
            snapY + Math.max(20, sunDirY * lightDist),
            snapZ + sunDirZ * lightDist
          );
          sunLightRef.current.target.position.set(snapX, snapY, snapZ);
          sunLightRef.current.target.updateMatrixWorld();
          if (shouldCastShadow) {
            sunLightRef.current.shadow.needsUpdate = true;
            gl.shadowMap.needsUpdate = true;
            shadowFrameCounterRef.current = 0;
          }
        }

        if (sunLightRef.current.castShadow !== shouldCastShadow) {
          sunLightRef.current.castShadow = shouldCastShadow;
          if (shouldCastShadow) {
            sunLightRef.current.shadow.needsUpdate = true;
            gl.shadowMap.needsUpdate = true;
            shadowFrameCounterRef.current = 0;
          }
        }
        if (shouldCastShadow && !needsTransformUpdate) {
          shadowFrameCounterRef.current =
            (shadowFrameCounterRef.current + 1) % Math.max(1, shadowConfig.updateIntervalFrames);
          if (shadowFrameCounterRef.current === 0) {
            sunLightRef.current.shadow.needsUpdate = true;
            gl.shadowMap.needsUpdate = true;
          }
        }

        // Smooth color: golden white at noon -> warm amber-coral at sunset, cooled slightly when a cloud is in front of the sun
        sunLightRef.current.color.lerpColors(SUN_MIDDAY_LIGHT, SUN_SUNSET_LIGHT, sunsetFactor);
        if (sunCloudShadow > 0.01 || skyDarkness > 0.05) {
          sunLightRef.current.color.lerp(
            SUN_CLOUD_SHADOW_TINT,
            Math.min(0.75, sunCloudShadow * 0.42 + skyDarkness * 0.35)
          );
        }
        if (lightningFlash > 0.01) {
          sunLightRef.current.color.lerp(LIGHTNING_FLASH_COLOR, lightningFlash * 0.8);
        }

        // Crisp AAA sunlit warmth vs cool sky-blue shadow contrast without crushing crevices
        const cloudSunAtten = Math.max(0.35, 1.0 - sunCloudShadow * 0.32 - skyDarkness * 0.24);
        sunLightRef.current.intensity =
          (dayFactor * 1.54 * rtLightMult * cloudSunAtten + lightningFlash * 1.4) *
          (1.0 - subFactor);
      } else {
        if (needsTransformUpdate) {
          lastSnap.x = snapX;
          lastSnap.y = snapY;
          lastSnap.z = snapZ;
          lastSnap.theta = theta;
          const lightDist = 50;
          sunLightRef.current.position.set(
            snapX + moonDirX * lightDist,
            snapY + Math.max(15, moonDirY * lightDist),
            snapZ + moonDirZ * lightDist
          );
          sunLightRef.current.target.position.set(snapX, snapY, snapZ);
          sunLightRef.current.target.updateMatrixWorld();
        }
        if (sunLightRef.current.castShadow) {
          sunLightRef.current.castShadow = false;
        }
        sunLightRef.current.color.copy(MOON_LIGHT_COLOR);
        if (lightningFlash > 0.01) {
          sunLightRef.current.color.lerp(LIGHTNING_FLASH_COLOR, lightningFlash * 0.85);
        }
        const nightCloudAtten = Math.max(0.35, 1.0 - skyDarkness * 0.45);
        // Night illumination scales realistically with active Lunar Phase (New Moon vs Full Moon)
        sunLightRef.current.intensity =
          (nightWeight * (0.14 + 0.28 * moonIllum) * rtLightMult * nightCloudAtten + lightningFlash * 1.8) *
          (1.0 - subFactor);
      }
    }

    // Dynamic natural hemisphere skylight (sky dome + earth bounce, attenuating in subterranean caves & cloud shadow)
    if (hemiLightRef.current) {
      _hemiSkyScratch.lerpColors(HEMI_DAY_SKY, biomeFog.currentDayColor, 0.35);
      _hemiSkyScratch.lerp(HEMI_SUNSET_SKY, sunsetFactor);
      _hemiGroundScratch.lerpColors(HEMI_DAY_GROUND, HEMI_SUNSET_GROUND, sunsetFactor);

      hemiLightRef.current.color.lerpColors(HEMI_NIGHT_SKY, _hemiSkyScratch, dayFactor);
      hemiLightRef.current.groundColor.lerpColors(HEMI_NIGHT_GROUND, _hemiGroundScratch, dayFactor);
      if (subFactor > 0.001) {
        hemiLightRef.current.color.lerp(CAVE_AMBIENT_COLOR, subFactor);
        hemiLightRef.current.groundColor.lerp(FOG_CAVE_COLOR, subFactor);
      }

      const dayHemi = 0.82 * rtAmbientShadowFill * rtLightMult * cloudHemiAtten;
      const nightHemi = (0.28 + 0.10 * moonIllum) * rtAmbientShadowFill * rtLightMult;
      const surfHemi = nightHemi + dayFactor * (dayHemi - nightHemi) + lightningFlash * 0.65;
      hemiLightRef.current.intensity = THREE.MathUtils.lerp(surfHemi, 0.18, subFactor);
    }

    // Soft balanced ambient fill (keeps shadow crevices clean and readable without crushing dark colors)
    if (ambientLightRef.current) {
      ambientLightRef.current.color.lerpColors(AMB_NIGHT_COLOR, AMB_DAY_COLOR, dayFactor);
      if (subFactor > 0.001) {
        ambientLightRef.current.color.lerp(CAVE_AMBIENT_COLOR, subFactor);
      }

      const cloudAmbAtten = Math.max(0.62, 1.0 - sunCloudShadow * 0.12 - skyDarkness * 0.20);
      const dayAmbient = 0.34 * rtAmbientShadowFill * rtLightMult * cloudAmbAtten;
      const nightAmbient = 0.18 * rtAmbientShadowFill * rtLightMult;
      const surfAmbient = nightAmbient + dayFactor * (dayAmbient - nightAmbient) + lightningFlash * 0.45;
      ambientLightRef.current.intensity = THREE.MathUtils.lerp(surfAmbient, 0.14, subFactor);
    }

    if (sunMeshRef.current) {
      // Smooth horizon visibility fade + attenuation when clouds block the sun
      const sunCloudDim = Math.max(0.28, 1.0 - sunCloudShadow * 0.52 - skyDarkness * 0.32);
      const sunVis = THREE.MathUtils.clamp((sunDirY + 0.08) / 0.16, 0, 1) * sunCloudDim * (1.0 - subFactor);
      const sunVisible = sunVis > 0.005;
      if (sunMeshRef.current.visible !== sunVisible) {
        sunMeshRef.current.visible = sunVisible;
      }
      if (sunVisible) {
        sunMeshRef.current.position.set(
          camera.position.x + sunX,
          camera.position.y + sunY,
          camera.position.z + sunZ
        );
        sunMeshRef.current.quaternion.copy(camera.quaternion);
        if (sunShaderMatRef.current) {
          const su = sunShaderMatRef.current.uniforms;
          su.uSunElevation.value = sunDirY;
          su.uSunsetFactor.value = sunsetFactor;
          su.uOpacity.value = sunVis;
          su.uTime.value = state.clock.getElapsedTime();
        }
      }
    }

    if (moonMeshRef.current) {
      const moonCloudDim = Math.max(0.32, 1.0 - skyDarkness * 0.55);
      const moonVis = THREE.MathUtils.clamp((moonDirY + 0.08) / 0.16, 0, 1) * moonCloudDim * (1.0 - subFactor);
      const moonVisible = moonVis > 0.005;
      if (moonMeshRef.current.visible !== moonVisible) {
        moonMeshRef.current.visible = moonVisible;
      }
      if (moonVisible) {
        moonMeshRef.current.position.set(
          camera.position.x + moonX,
          camera.position.y + moonY,
          camera.position.z + moonZ
        );
        // Anchor lunar orientation to world-up so camera tilt never spins craters/maria upside down
        moonMeshRef.current.lookAt(camera.position);
        if (moonShaderMatRef.current) {
          const mu = moonShaderMatRef.current.uniforms;
          mu.uMoonPhaseAngle.value = lunarPhaseAngle;
          mu.uMoonIllumination.value = moonIllum;
          mu.uMoonElevation.value = moonDirY;
          mu.uDayFactor.value = dayFactor;
          mu.uOpacity.value = moonVis;
        }
      }
    }
    
    // Synchronize scene background & clearColor without any scene fog
    if (scene.fog) {
      scene.fog = null;
    }
    const isUnderwater = usePlayerStore.getState().isUnderwater;
    if (isUnderwater) {
      _skyClearColor.lerp(FOG_UNDERWATER_COLOR, 0.2);
    } else {
      const mix = Math.sin(theta);
      if (mix > 0.2) {
        _skyClearColor.lerpColors(biomeFog.currentSunsetColor, biomeFog.currentDayColor, (mix - 0.2) / 0.8);
        if (skyDarkness > 0.05 || weather.rainIntensity > 0.05) {
          _skyClearColor.lerp(
            FOG_OVERCAST_DAY_COLOR,
            Math.min(0.65, skyDarkness * 0.45 + weather.rainIntensity * 0.22)
          );
        }
      } else if (mix > 0) {
        _skyClearColor.lerpColors(biomeFog.currentNightColor, biomeFog.currentSunsetColor, mix / 0.2);
      } else if (mix > -0.2) {
        _skyClearColor.lerpColors(biomeFog.currentNightColor, biomeFog.currentSunsetColor, (mix + 0.2) / 0.2);
      } else {
        _skyClearColor.copy(biomeFog.currentNightColor);
      }
      if (subFactor > 0.001) {
        _skyClearColor.lerp(FOG_CAVE_COLOR, subFactor);
      }
    }

    biomeFog.syncSceneFog(_skyClearColor, chunkRadius * 4, chunkRadius * 5, false);

    // Smart performance sync: only update background & clearColor when color changes
    if (!scene.background || !(scene.background instanceof THREE.Color)) {
      scene.background = new THREE.Color().copy(_skyClearColor);
      gl.setClearColor(_skyClearColor, 1);
    } else if (!scene.background.equals(_skyClearColor)) {
      scene.background.copy(_skyClearColor);
      gl.setClearColor(_skyClearColor, 1);
    }
    } finally {
      PerformanceProfiler.accumulateStage('lightingMs', performance.now() - lgtT0);
    }
  });

  return (
    <group>
      <group ref={skyGroupRef}>
        {/* Procedural Atmospheric SkyDome */}
        <ProceduralSkyDome
          sunPosition={sunPos}
          moonPosition={moonPos}
          theta={thetaRef.current}
          moonIlluminationRef={moonIlluminationRef}
          starRotationRef={starRotationRef}
          radius={skyDistance}
        />

        {/* Natural Procedural Solar Photosphere & Exponential Corona */}
        <mesh ref={sunMeshRef} renderOrder={-950}>
          <planeGeometry args={[420, 420]} />
          <shaderMaterial
            ref={sunShaderMatRef}
            vertexShader={CELESTIAL_QUAD_VERTEX_SHADER}
            fragmentShader={REALISTIC_SUN_FRAGMENT_SHADER}
            uniforms={sunUniforms}
            transparent
            depthWrite={false}
            fog={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>

        {/* Realistic 3D-Shaded Cratered Moon with Persistent Lunar Phases */}
        <mesh ref={moonMeshRef} renderOrder={-950}>
          <planeGeometry args={[220, 220]} />
          <shaderMaterial
            ref={moonShaderMatRef}
            vertexShader={CELESTIAL_QUAD_VERTEX_SHADER}
            fragmentShader={REALISTIC_MOON_FRAGMENT_SHADER}
            uniforms={moonUniforms}
            transparent
            depthWrite={false}
            fog={false}
          />
        </mesh>
      </group>

      {/* Soft natural hemisphere skylight + ground bounce */}
      <hemisphereLight
        ref={hemiLightRef}
        args={['#86c4ff', '#7f7261', 0.86]}
      />

      {/* Primary Key Sun/Moon Directional Light with Soft PCF Shadows */}
      <directionalLight
        ref={sunLightRef}
        color="#fff2d6"
        intensity={1.32}
        castShadow={false}
      />

      {/* Soft balanced ambient fill */}
      <ambientLight ref={ambientLightRef} color="#cadcf7" intensity={0.36} />

      {/* Photorealistic Volumetric Fog with Rayleigh/Mie anisotropic scattering */}
      <VolumetricFog sunPosition={sunPos} moonPosition={moonPos} />

      {/* Photorealistic Volumetric 3D Perlin-Worley Clouds Dome */}
      <VolumetricClouds
        sunPosition={sunPos}
        moonPosition={moonPos}
        moonIlluminationRef={moonIlluminationRef}
        radius={Math.max(2600, skyDistance * 0.85)}
      />

      {/* Real 3D Physical Precipitation Particles (Rain streaks / Snow flakes) */}
      <WeatherPrecipitation subterraneanFactorRef={subterraneanRef} sunPosition={sunPos} />
    </group>
  );
}
