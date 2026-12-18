import React, { useMemo, useRef, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { usePlayerStore } from '../store/playerStore';
import {
  WeatherSystem,
  WEATHER_WIND_DIR_X,
  WEATHER_WIND_DIR_Z,
  ROOF_GRID_SIZE,
} from '../world/WeatherSystem';
import { GlobalClimateManager } from '../world/climate/GlobalClimateManager';
import { PerformanceProfiler } from '../utils/PerformanceProfiler';
import { AdaptivePerformanceManager } from '../utils/AdaptivePerformanceManager';
import { IS_MOBILE_DEVICE } from '../utils/deviceProfile';

const RAIN_COUNT = IS_MOBILE_DEVICE ? 560 : 1200;
const BOX_XZ = 46.0;
const BOX_Y = 36.0;

const precipVertexShader = /* glsl */ `
  attribute vec3 aSeed;
  uniform float uTime;
  uniform vec3 uCameraPosition;
  uniform float uRainIntensity;
  uniform float uSnowMode; // 0.0 = rain streaks, 1.0 = drifting snow flakes
  uniform vec2 uWindDir;
  uniform sampler2D uRoofMap;

  varying float vAlpha;

  void main() {
    // Rain falls fast (26..36 m/s); snow drifts down gently (3.6..6.2 m/s)
    float rainSpeed = 26.0 + aSeed.x * 10.0;
    float snowSpeed = 3.6 + aSeed.x * 2.6;
    float speed = mix(rainSpeed, snowSpeed, uSnowMode);
    float isTop = aSeed.z;

    // Gentle sinusoidal horizontal flutter for snow flakes
    float flutterPhase = uTime * (1.6 + aSeed.y * 1.4) + aSeed.x * 6.2831;
    vec2 snowFlutter = vec2(cos(flutterPhase), sin(flutterPhase * 0.85)) * (0.65 * uSnowMode);

    // Wrap XZ seamlessly around camera position in GPU hardware
    vec2 relXZ = mod(position.xz + snowFlutter - uCameraPosition.xz + ${BOX_XZ.toFixed(1)} * 0.5, ${BOX_XZ.toFixed(1)}) - ${BOX_XZ.toFixed(1)} * 0.5;
    float relY = mod(position.y - uTime * speed - uCameraPosition.y + ${BOX_Y.toFixed(1)} * 0.5, ${BOX_Y.toFixed(1)}) - ${BOX_Y.toFixed(1)} * 0.5;

    // Rain has long vertical streaks (0.75..1.20m); snow has compact flake segments (0.14..0.24m)
    float rawRainLen = 0.75 + aSeed.x * 0.45;
    float rawSnowLen = 0.14 + aSeed.x * 0.10;
    float rawStreakLen = mix(rawRainLen, rawSnowLen, uSnowMode);
    float streakLen = rawStreakLen * isTop;
    float windSlant = mix(0.18, 0.55, uSnowMode);

    float baseWorldX = uCameraPosition.x + relXZ.x;
    float baseWorldY = uCameraPosition.y + relY;
    float baseWorldZ = uCameraPosition.z + relXZ.y;

    // Sample toroidal 64x64 roof/structure height map at the particle's world XZ column
    vec2 roofUv = fract((floor(vec2(baseWorldX, baseWorldZ)) + 0.5) / ${ROOF_GRID_SIZE.toFixed(1)});
    vec4 roofTex = texture2D(uRoofMap, roofUv);
    float encodedRoof = floor(roofTex.r * 255.0 + 0.5) + floor(roofTex.g * 255.0 + 0.5) * 256.0;
    float roofY = encodedRoof / 16.0 - 512.0;

    // Occlude particles below roofs/structures and clamp bottom of streak at roof surface
    float topWorldY = baseWorldY + rawStreakLen;
    float roofVisible = step(roofY + 0.02, topWorldY);
    float clampedY = max(baseWorldY + streakLen, roofY);
    float effectiveLen = max(0.0, clampedY - max(baseWorldY, roofY)) * isTop;

    vec3 worldPos = vec3(
      baseWorldX - uWindDir.x * effectiveLen * windSlant,
      clampedY,
      baseWorldZ - uWindDir.y * effectiveLen * windSlant
    );

    // Distance fade near edges of the precipitation cylinder so particles never pop in
    float distXZ = length(relXZ);
    float edgeFade = 1.0 - smoothstep(${(BOX_XZ * 0.34).toFixed(1)}, ${(BOX_XZ * 0.5).toFixed(1)}, distXZ);
    float vertFade = smoothstep(-${(BOX_Y * 0.5).toFixed(1)}, -${(BOX_Y * 0.32).toFixed(1)}, relY) *
                     (1.0 - smoothstep(${(BOX_Y * 0.32).toFixed(1)}, ${(BOX_Y * 0.5).toFixed(1)}, relY));

    float topAlpha = mix(isTop > 0.5 ? 0.18 : 0.52, isTop > 0.5 ? 0.72 : 0.88, uSnowMode);
    vAlpha = edgeFade * vertFade * uRainIntensity * topAlpha * roofVisible;

    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  }
`;

const precipFragmentShader = /* glsl */ `
  uniform vec3 uRainColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.004) discard;
    gl_FragColor = vec4(uRainColor, vAlpha);
  }
`;

const RAIN_DAY_COLOR = new THREE.Color('#c8dcf0');
const RAIN_NIGHT_COLOR = new THREE.Color('#4a6282');
const SNOW_DAY_COLOR = new THREE.Color('#f4f9ff');
const SNOW_NIGHT_COLOR = new THREE.Color('#9ab4d4');

export function WeatherPrecipitation({
  subterraneanFactorRef,
  sunPosition,
}: {
  subterraneanFactorRef: React.MutableRefObject<number>;
  sunPosition: THREE.Vector3;
}) {
  const linesRef = useRef<THREE.LineSegments>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const snowBlendRef = useRef<number>(0);
  const { camera } = useThree();

  const geometry = useMemo(() => {
    const positions = new Float32Array(RAIN_COUNT * 2 * 3);
    const seeds = new Float32Array(RAIN_COUNT * 2 * 3);

    for (let i = 0; i < RAIN_COUNT; i++) {
      const x = (Math.random() - 0.5) * BOX_XZ;
      const y = (Math.random() - 0.5) * BOX_Y;
      const z = (Math.random() - 0.5) * BOX_XZ;
      const speedSeed = Math.random();
      const phaseSeed = Math.random();

      const i6 = i * 6;
      positions[i6] = x;
      positions[i6 + 1] = y;
      positions[i6 + 2] = z;
      seeds[i6] = speedSeed;
      seeds[i6 + 1] = phaseSeed;
      seeds[i6 + 2] = 0.0;

      positions[i6 + 3] = x;
      positions[i6 + 4] = y;
      positions[i6 + 5] = z;
      seeds[i6 + 3] = speedSeed;
      seeds[i6 + 4] = phaseSeed;
      seeds[i6 + 5] = 1.0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
    return geo;
  }, []);

  useEffect(() => {
    const posBytes = geometry.getAttribute('position')?.array?.byteLength ?? 0;
    const seedBytes = geometry.getAttribute('aSeed')?.array?.byteLength ?? 0;
    PerformanceProfiler.setMemoryBufferBytes('weather_precip_buffers', 'particleBuffers', posBytes + seedBytes);
    PerformanceProfiler.recordResourceCreated('geometries', 1);
    const weather = WeatherSystem.getInstance();
    weather.acquireRoofHeightTexture(0, 16, 0);
    return () => {
      PerformanceProfiler.removeMemoryBufferEntry('weather_precip_buffers');
      PerformanceProfiler.recordResourceDisposed('geometries', 1);
      PerformanceProfiler.setParticleCounts({ precipitationVertices: 0 });
      geometry.dispose();
      matRef.current?.dispose();
      weather.releaseRoofHeightTexture();
    };
  }, [geometry]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uCameraPosition: { value: new THREE.Vector3() },
      uRainIntensity: { value: 0 },
      uSnowMode: { value: 0 },
      uWindDir: { value: new THREE.Vector2(WEATHER_WIND_DIR_X, WEATHER_WIND_DIR_Z) },
      uRainColor: { value: new THREE.Color('#c8dcf0') },
      uRoofMap: {
        value: WeatherSystem.getInstance().syncRoofHeightTexture(0, 16, 0),
      },
    }),
    []
  );

  useFrame(({ clock }, delta) => {
    const t0 = performance.now();
    try {
      const weather = WeatherSystem.getInstance();
      const climateMgr = GlobalClimateManager.getInstance();
      const isUnderwater = usePlayerStore.getState().isUnderwater;
      const subFactor = subterraneanFactorRef.current;

      // Combine WeatherSystem rain intensity with persistent polar snowfall when T <= -20 °C
      const rawIntensity = Math.max(
        weather.rainIntensity,
        climateMgr.playerTemperatureCelsius <= -20.0
          ? climateMgr.playerPrecipitationIntensity
          : 0.0
      );
      const effectivePrecip = rawIntensity * (1.0 - subFactor);
      if (!linesRef.current || !matRef.current) return;

      if (effectivePrecip <= 0.005 || isUnderwater) {
        if (linesRef.current.visible) {
          linesRef.current.visible = false;
        }
        PerformanceProfiler.setParticleCounts({ precipitationVertices: 0 });
        return;
      }

      if (!linesRef.current.visible) {
        linesRef.current.visible = true;
      }

      const densityMult = AdaptivePerformanceManager.visualState.weatherDensityMultiplier;
      const activeStreaks = Math.max(256, Math.floor(RAIN_COUNT * densityMult));
      geometry.setDrawRange(0, activeStreaks * 2);
      PerformanceProfiler.setParticleCounts({ precipitationVertices: activeStreaks * 2 });

      // Ensure incremental roof cache advances even when polar snowfall is active without overcast rain
      weather.updateRoofCacheIncremental(camera.position.x, camera.position.y, camera.position.z, 0.25, 16);
      const roofTex = weather.syncRoofHeightTexture(
        camera.position.x,
        camera.position.y,
        camera.position.z
      );

      // Precipitation becomes snow whenever local temperature <= 0 °C (Seção 8.2)
      const targetSnow = climateMgr.playerTemperatureCelsius <= 0.0 ? 1.0 : 0.0;
      snowBlendRef.current = THREE.MathUtils.lerp(
        snowBlendRef.current,
        targetSnow,
        Math.min(1.0, delta * 3.0)
      );

      const u = matRef.current.uniforms;
      u.uTime.value = clock.getElapsedTime();
      u.uCameraPosition.value.copy(camera.position);
      u.uRainIntensity.value = effectivePrecip;
      u.uSnowMode.value = snowBlendRef.current;
      u.uRoofMap.value = roofTex;

      const dayFactor = THREE.MathUtils.clamp((sunPosition.y + 100) / 400, 0, 1);
      if (snowBlendRef.current > 0.5) {
        u.uRainColor.value.lerpColors(SNOW_NIGHT_COLOR, SNOW_DAY_COLOR, dayFactor);
      } else {
        u.uRainColor.value.lerpColors(RAIN_NIGHT_COLOR, RAIN_DAY_COLOR, dayFactor);
      }
      if (weather.lightningFlash > 0.05) {
        u.uRainColor.value.lerp(SUN_FLASH_WHITE, weather.lightningFlash * 0.65);
      }
    } finally {
      PerformanceProfiler.accumulateStage('weatherMs', performance.now() - t0);
    }
  });

  return (
    <lineSegments ref={linesRef} geometry={geometry} visible={false} frustumCulled={false} renderOrder={20}>
      <shaderMaterial
        ref={matRef}
        vertexShader={precipVertexShader}
        fragmentShader={precipFragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </lineSegments>
  );
}

const SUN_FLASH_WHITE = new THREE.Color('#eef6ff');
