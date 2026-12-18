import React, { useRef, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Grid } from '@react-three/drei';
import * as THREE from 'three';
import { AnimationEngine } from '../../world/animation/AnimationEngine';
import { RigArchitecture } from '../../world/animation/RigArchitecture';

interface PuppetModelProps {
  engine: AnimationEngine | null;
  onRigReady: (rigRefs: {
    root: THREE.Object3D;
    body: THREE.Object3D;
    head: THREE.Object3D;
    arm_left: THREE.Object3D;
    arm_right: THREE.Object3D;
    leg_left: THREE.Object3D;
    leg_right: THREE.Object3D;
    held_item_main: THREE.Object3D;
  }) => void;
}

function PuppetModel({ engine, onRigReady }: PuppetModelProps) {
  const rootRef = useRef<THREE.Group>(null);
  const waistRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const heldItemRef = useRef<THREE.Group>(null);

  useEffect(() => {
    if (
      rootRef.current &&
      bodyRef.current &&
      headRef.current &&
      leftArmRef.current &&
      rightArmRef.current &&
      leftLegRef.current &&
      rightLegRef.current &&
      heldItemRef.current
    ) {
      onRigReady({
        root: rootRef.current,
        body: bodyRef.current,
        head: headRef.current,
        arm_left: leftArmRef.current,
        arm_right: rightArmRef.current,
        leg_left: leftLegRef.current,
        leg_right: rightLegRef.current,
        held_item_main: heldItemRef.current
      });
    }
  }, [onRigReady]);

  useFrame((state, delta) => {
    if (engine) {
      // Step the engine forward in time
      engine.update(delta, state.clock.getElapsedTime());
    }
  });

  return (
    <group ref={rootRef} position={[0, 0, 0]}>
      {/* Root/Pelvis reference */}
      <group ref={waistRef} position={[0, 1.125, 0]}>
        {/* Torso/Body */}
        <group ref={bodyRef} position={[0, 0, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.5, 0.75, 0.25]} />
            <meshStandardMaterial color="#0284c7" roughness={0.7} />
          </mesh>

          {/* Head */}
          <group ref={headRef} position={[0, 0.625, 0]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[0.5, 0.5, 0.5]} />
              <meshStandardMaterial color="#fcd5b4" roughness={0.6} />
            </mesh>
            {/* Simple stylized eyes */}
            <mesh position={[-0.12, 0.05, 0.255]}>
              <planeGeometry args={[0.08, 0.08]} />
              <meshBasicMaterial color="#1e3a8a" />
            </mesh>
            <mesh position={[0.12, 0.05, 0.255]}>
              <planeGeometry args={[0.08, 0.08]} />
              <meshBasicMaterial color="#1e3a8a" />
            </mesh>
          </group>

          {/* Left Arm */}
          <group ref={leftArmRef} position={[0.375, 0.375, 0]}>
            <mesh position={[0, -0.375, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.25, 0.75, 0.25]} />
              <meshStandardMaterial color="#0ea5e9" roughness={0.7} />
            </mesh>
          </group>

          {/* Right Arm */}
          <group ref={rightArmRef} position={[-0.375, 0.375, 0]}>
            <mesh position={[0, -0.375, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.25, 0.75, 0.25]} />
              <meshStandardMaterial color="#0ea5e9" roughness={0.7} />
            </mesh>
            {/* Held Item: Stylized Sword */}
            <group ref={heldItemRef} position={[0, -0.65, 0.2]} rotation={[0.5, 0, 0]}>
              {/* Blade */}
              <mesh position={[0, 0.3, 0]} castShadow>
                <boxGeometry args={[0.06, 0.65, 0.03]} />
                <meshStandardMaterial color="#38bdf8" metalness={0.7} roughness={0.2} />
              </mesh>
              {/* Guard */}
              <mesh position={[0, 0, 0]} castShadow>
                <boxGeometry args={[0.2, 0.05, 0.06]} />
                <meshStandardMaterial color="#64748b" metalness={0.5} roughness={0.4} />
              </mesh>
              {/* Hilt */}
              <mesh position={[0, -0.15, 0]}>
                <boxGeometry args={[0.05, 0.25, 0.05]} />
                <meshStandardMaterial color="#78350f" roughness={0.8} />
              </mesh>
            </group>
          </group>
        </group>
      </group>

      {/* Left Leg */}
      <group ref={leftLegRef} position={[0.125, 0.75, 0]}>
        <mesh position={[0, -0.375, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.25, 0.75, 0.25]} />
          <meshStandardMaterial color="#1e3a8a" roughness={0.8} />
        </mesh>
      </group>

      {/* Right Leg */}
      <group ref={rightLegRef} position={[-0.125, 0.75, 0]}>
        <mesh position={[0, -0.375, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.25, 0.75, 0.25]} />
          <meshStandardMaterial color="#1e3a8a" roughness={0.8} />
        </mesh>
      </group>
    </group>
  );
}

export function AnimationPuppetViewport({
  engine,
  onRigReady
}: {
  engine: AnimationEngine | null;
  onRigReady: (rigRefs: {
    root: THREE.Object3D;
    body: THREE.Object3D;
    head: THREE.Object3D;
    arm_left: THREE.Object3D;
    arm_right: THREE.Object3D;
    leg_left: THREE.Object3D;
    leg_right: THREE.Object3D;
    held_item_main: THREE.Object3D;
  }) => void;
}) {
  return (
    <div className="w-full h-full relative bg-radial from-stone-900 to-stone-950 overflow-hidden">
      <Canvas
        camera={{ position: [0, 1.6, 3.8], fov: 45 }}
        shadows
        gl={{ antialias: true, alpha: false }}
      >
        <ambientLight intensity={0.8} />
        <directionalLight
          position={[5, 8, 5]}
          intensity={1.4}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <pointLight position={[-4, 3, -4]} intensity={0.4} color="#38bdf8" />

        <PuppetModel engine={engine} onRigReady={onRigReady} />

        {/* Floor Grid */}
        <Grid
          position={[0, 0, 0]}
          args={[10, 10]}
          cellSize={0.5}
          cellThickness={1}
          cellColor="#334155"
          sectionSize={2}
          sectionThickness={1.5}
          sectionColor="#0ea5e9"
          fadeDistance={15}
          fadeStrength={1.2}
        />

        <OrbitControls
          makeDefault
          target={[0, 0.9, 0]}
          maxPolarAngle={Math.PI / 2 - 0.05}
          minDistance={1.2}
          maxDistance={8}
        />
      </Canvas>
    </div>
  );
}
