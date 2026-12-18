import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Character } from '../Character';
import { CampfireMesh3D } from '../world/CampfireMesh3D';
import { TentMesh3D } from '../world/TentMesh3D';
import { usePlayerStore } from '../../store/playerStore';
import { useWorldStore } from '../../store/worldStore';
import {
  buildMenuCampWorldSceneData,
  MenuTimeOfDayPreset,
  pickRandomMenuTimeOfDay,
} from '../../world/menuWorld/MenuCampWorld';
import {
  acquireTerrainAtlasTexture,
  releaseTerrainAtlasTexture,
} from '../../world/TextureAtlas';
import { ErrorBoundary } from '../ErrorBoundary';

const MENU_SKY_VERTEX_SHADER = /* glsl */ `
varying vec3 vLocalDir;
void main() {
  vLocalDir = position;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const MENU_SKY_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uZenithColor;
uniform vec3 uMidSkyColor;
uniform vec3 uHorizonColor;
uniform vec3 uSunDir;
uniform vec3 uSunDiscColor;
uniform vec3 uSunGlowColor;

varying vec3 vLocalDir;

void main() {
  vec3 dir = normalize(vLocalDir);
  float h = clamp(dir.y, 0.0, 1.0);

  vec3 sky = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.28, h));
  sky = mix(sky, uZenithColor, smoothstep(0.24, 0.78, h));

  // Solar disc & warm atmospheric bloom behind the forest
  float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
  float disc = smoothstep(0.9965, 0.9985, sunDot);
  float innerGlow = pow(sunDot, 42.0) * 0.85;
  float wideGlow = pow(sunDot, 7.0) * 0.34;
  float horizonWash = pow(1.0 - h, 2.4) * pow(sunDot, 2.2) * 0.45;

  sky += uSunGlowColor * (innerGlow + wideGlow + horizonWash);
  sky = mix(sky, uSunDiscColor * 1.15, disc);

  if (dir.y < 0.0) {
    sky = mix(sky, uHorizonColor * 0.72, clamp(-dir.y * 6.0, 0.0, 1.0));
  }

  gl_FragColor = vec4(sky, 1.0);
}
`;

function MenuSkyAndClouds({ preset }: { preset: MenuTimeOfDayPreset }) {
  const skyMatRef = useRef<THREE.ShaderMaterial>(null);
  const cloudsRef = useRef<THREE.Group>(null);

  const uniforms = useMemo(
    () => ({
      uZenithColor: { value: new THREE.Color(preset.zenithColor) },
      uMidSkyColor: { value: new THREE.Color(preset.midSkyColor) },
      uHorizonColor: { value: new THREE.Color(preset.horizonColor) },
      uSunDir: { value: new THREE.Vector3(...preset.sunDirection).normalize() },
      uSunDiscColor: { value: new THREE.Color(preset.sunDiscColor) },
      uSunGlowColor: { value: new THREE.Color(preset.sunGlowColor) },
    }),
    [preset]
  );

  // Voxel cloud cluster descriptors drifting gently behind the forest
  const clouds = useMemo(
    () => [
      { x: 18, y: 15, z: -56, w: 11, h: 1.6, d: 4.5, speed: 0.14 },
      { x: 4, y: 17, z: -62, w: 14, h: 1.8, d: 5.0, speed: 0.11 },
      { x: -16, y: 16, z: -58, w: 10, h: 1.5, d: 4.0, speed: 0.16 },
      { x: 28, y: 13, z: -64, w: 12, h: 1.4, d: 4.2, speed: 0.09 },
      { x: -6, y: 14, z: -52, w: 8, h: 1.3, d: 3.4, speed: 0.13 },
    ],
    []
  );

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (cloudsRef.current) {
      const children = cloudsRef.current.children;
      for (let i = 0; i < children.length; i++) {
        const base = clouds[i];
        if (!base) continue;
        const wrappedX = ((base.x + t * base.speed + 45) % 90) - 45;
        children[i].position.x = wrappedX;
      }
    }
  });

  return (
    <group>
      <mesh renderOrder={-100}>
        <sphereGeometry args={[180, 32, 24]} />
        <shaderMaterial
          ref={skyMatRef}
          vertexShader={MENU_SKY_VERTEX_SHADER}
          fragmentShader={MENU_SKY_FRAGMENT_SHADER}
          uniforms={uniforms}
          side={THREE.BackSide}
          depthWrite={false}
          fog={false}
        />
      </mesh>

      <group ref={cloudsRef}>
        {clouds.map((cl, idx) => (
          <group key={`menu-cloud-${idx}`} position={[cl.x, cl.y, cl.z]}>
            <mesh>
              <boxGeometry args={[cl.w, cl.h, cl.d]} />
              <meshBasicMaterial color={preset.cloudLitColor} fog={false} />
            </mesh>
            <mesh position={[cl.w * 0.18, cl.h * 0.65, 0.2]}>
              <boxGeometry args={[cl.w * 0.52, cl.h * 0.72, cl.d * 0.78]} />
              <meshBasicMaterial color={preset.sunDiscColor} fog={false} />
            </mesh>
            <mesh position={[-cl.w * 0.12, -cl.h * 0.42, 0]}>
              <boxGeometry args={[cl.w * 0.86, cl.h * 0.35, cl.d * 0.88]} />
              <meshBasicMaterial color={preset.cloudShadowColor} fog={false} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

function MenuCameraRig() {
  const { camera, size } = useThree();
  const basePos = useMemo(() => new THREE.Vector3(0.32, 1.68, 4.92), []);
  const lookTarget = useMemo(() => new THREE.Vector3(0.08, 1.05, -2.4), []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const aspect = size.width / Math.max(1, size.height);
    const portraitBackoff = aspect < 1.15 ? Math.min(2.8, (1.15 - aspect) * 4.5) : 0;
    camera.position.set(
      basePos.x + Math.sin(t * 0.24) * 0.07,
      basePos.y + portraitBackoff * 0.20 + Math.sin(t * 0.38) * 0.035,
      basePos.z + portraitBackoff + Math.cos(t * 0.20) * 0.05
    );
    camera.lookAt(lookTarget);
  });

  return null;
}

function MenuWorldContent({ preset }: { preset: MenuTimeOfDayPreset }) {
  const characterAppearance = usePlayerStore((s) => s.characterAppearance);
  const [worldData, setWorldData] = useState<ReturnType<typeof buildMenuCampWorldSceneData> | null>(null);
  const waterMatRef = useRef<THREE.MeshStandardMaterial>(null);

  useEffect(() => {
    acquireTerrainAtlasTexture();
    const data = buildMenuCampWorldSceneData();
    setWorldData(data);
    return () => {
      setWorldData(null);
      data.solidGeometry.dispose();
      data.waterGeometry.dispose();
      data.floraGeometry.dispose();
      releaseTerrainAtlasTexture();
    };
  }, []);

  useFrame(({ clock }) => {
    if (waterMatRef.current) {
      waterMatRef.current.opacity = 0.78 + Math.sin(clock.getElapsedTime() * 1.4) * 0.04;
    }
  });

  const sunLightPos: [number, number, number] = [
    preset.sunDirection[0] * 48,
    preset.sunDirection[1] * 48,
    preset.sunDirection[2] * 48,
  ];

  return (
    <>
      <fog attach="fog" args={[preset.fogColor, preset.fogNear, preset.fogFar]} />

      <MenuCameraRig />
      <MenuSkyAndClouds preset={preset} />

      {/* Atmospheric & Sunlight from behind the forest */}
      <hemisphereLight
        args={[preset.hemiSkyColor, preset.hemiGroundColor, preset.hemiIntensity]}
      />
      <directionalLight
        position={sunLightPos}
        color={preset.sunColor}
        intensity={preset.sunIntensity}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={5}
        shadow-camera-far={95}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-14}
        shadow-bias={-0.0005}
      />
      {/* Gentle warm sky/campfire bounce fill from front-right so character silhouette reads clearly */}
      <directionalLight position={[-6, 5, 10]} color="#ffbe85" intensity={0.48} />

      {worldData && (
        <>
          {/* Built-in Voxel Terrain, Trees & Camp Clearing */}
          <mesh geometry={worldData.solidGeometry} castShadow receiveShadow>
            <meshStandardMaterial
              map={worldData.atlasTexture}
              vertexColors
              alphaTest={0.5}
              roughness={0.90}
              metalness={0.02}
            />
          </mesh>

          {/* Shimmering Pond Water */}
          <mesh geometry={worldData.waterGeometry} receiveShadow>
            <meshStandardMaterial
              ref={waterMatRef}
              color="#2c7ec9"
              roughness={0.18}
              metalness={0.22}
              transparent
              opacity={0.80}
            />
          </mesh>

          {/* Grass Tufts & Wildflowers */}
          <mesh geometry={worldData.floraGeometry} receiveShadow>
            <meshStandardMaterial
              map={worldData.atlasTexture}
              vertexColors
              alphaTest={0.5}
              side={THREE.DoubleSide}
              roughness={0.92}
            />
          </mesh>

          {/* Explorer Medieval Canvas Tent ('Barraca') behind the fire */}
          <TentMesh3D
            position={worldData.tentPos}
            rotationY={worldData.tentRotationY}
            scale={1.08}
          />

          {/* Burning Campfire ('Fogueira') with live fire, embers, smoke, and warm flicker */}
          <CampfireMesh3D
            position={worldData.campfirePos}
            scale={1.0}
            withLight
            withSmoke
            lightIntensity={11.5}
            lightDistance={15}
          />

          {/* Player's Exact Customized Character Standing Right of Fire Facing Mostly Toward Viewer */}
          <group
            position={worldData.characterPos}
            rotation={[0, worldData.characterRotationY, 0]}
          >
            <Character
              appearanceOverride={characterAppearance}
              isMoving={false}
              isCrouching={false}
              previewPose="idle"
              menuAmbientIdle
            />
          </group>
        </>
      )}
    </>
  );
}

export function MainMenuScene() {
  // Randomized time of day on each Main Menu visit; sun always rises behind the forest
  const [preset] = useState<MenuTimeOfDayPreset>(() => pickRandomMenuTimeOfDay());
  const [contextLost, setContextLost] = useState(false);
  const canvasCleanupRef = useRef<(() => void) | null>(null);
  const isLaunching = useWorldStore((s) => s.loadingPhase !== 'idle');

  useEffect(() => {
    return () => {
      canvasCleanupRef.current?.();
      canvasCleanupRef.current = null;
    };
  }, []);

  const skyFallback = (
    <div
      className="w-full h-full"
      style={{
        background: `linear-gradient(180deg, ${preset.zenithColor} 0%, ${preset.midSkyColor} 50%, ${preset.horizonColor} 100%)`,
      }}
    />
  );

  return (
    <div className="absolute inset-0 w-full h-full overflow-hidden bg-slate-950">
      {!contextLost ? (
        <ErrorBoundary fallback={skyFallback}>
          <Canvas
            className="w-full h-full block"
            frameloop={isLaunching ? 'never' : 'always'}
            shadows="percentage"
            dpr={[1, 1.5]}
            camera={{ fov: 46, near: 0.1, far: 250, position: [0.32, 1.68, 4.92] }}
            gl={{
              antialias: true,
              powerPreference: 'high-performance',
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.02,
            }}
            onCreated={({ gl }) => {
              canvasCleanupRef.current?.();
              const canvasEl = gl.domElement;
              const handleLost = (e: Event) => {
                e.preventDefault();
                setContextLost(true);
              };
              const handleRestored = () => {
                setContextLost(false);
              };
              canvasEl.addEventListener('webglcontextlost', handleLost);
              canvasEl.addEventListener('webglcontextrestored', handleRestored);
              canvasCleanupRef.current = () => {
                canvasEl.removeEventListener('webglcontextlost', handleLost);
                canvasEl.removeEventListener('webglcontextrestored', handleRestored);
              };
            }}
          >
            <MenuWorldContent preset={preset} />
          </Canvas>
        </ErrorBoundary>
      ) : (
        skyFallback
      )}

      {/* Subtle left-edge contrast vignette keeping UI buttons crisp without obscuring the camp */}
      <div
        className="absolute inset-y-0 left-0 w-96 max-w-[65vw] pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(10, 8, 6, 0.45) 0%, rgba(10, 8, 6, 0.16) 55%, rgba(10, 8, 6, 0) 100%)',
        }}
      />
    </div>
  );
}
