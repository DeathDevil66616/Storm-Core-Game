import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { StealthSystem } from '../world/StealthSystem';

const MAX_DECOY_POOL = 6;

export function StealthWorldEffects() {
  const decoyRefs = useRef<(THREE.Mesh | null)[]>([]);

  const decoyGeo = useMemo(() => new THREE.SphereGeometry(0.11, 10, 8), []);
  const decoyMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#d97706',
        emissive: '#92400e',
        emissiveIntensity: 0.45,
        roughness: 0.35,
        metalness: 0.45,
      }),
    []
  );

  useFrame(() => {
    const stealth = StealthSystem.getInstance();
    const decoys = stealth.getActiveDecoys();
    for (let i = 0; i < MAX_DECOY_POOL; i++) {
      const mesh = decoyRefs.current[i];
      if (!mesh) continue;
      const d = decoys[i];
      if (!d || !d.active) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      mesh.position.set(d.x, d.y, d.z);
    }
  });

  return (
    <group>
      {Array.from({ length: MAX_DECOY_POOL }).map((_, idx) => (
        <mesh
          key={`decoy-${idx}`}
          ref={(el) => {
            decoyRefs.current[idx] = el;
          }}
          geometry={decoyGeo}
          material={decoyMat}
          visible={false}
        />
      ))}
    </group>
  );
}
