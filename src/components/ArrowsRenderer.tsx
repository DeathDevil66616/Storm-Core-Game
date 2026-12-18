import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ArrowManager } from '../world/ArrowPhysics';
import { ArrowMesh } from './ArcheryMeshes';

const MAX_POOLED_ARROWS = 64;

/**
 * Zero-allocation Pooled 3D Arrow Projectile Renderer.
 * Updates active flight trajectories & embedded block/surface shaft vibration directly inside useFrame.
 */
export const ArrowsRenderer: React.FC = () => {
  const poolRefs = useRef<Array<THREE.Group | null>>([]);
  const slots = useMemo(() => Array.from({ length: MAX_POOLED_ARROWS }, (_, i) => i), []);

  useFrame(() => {
    const arrows = ArrowManager.getInstance().getArrows();
    const activeCount = Math.min(arrows.length, MAX_POOLED_ARROWS);

    for (let i = 0; i < MAX_POOLED_ARROWS; i++) {
      const grp = poolRefs.current[i];
      if (!grp) continue;

      if (i >= activeCount) {
        if (grp.visible) grp.visible = false;
        continue;
      }

      const a = arrows[i];
      grp.visible = true;
      grp.position.set(a.x, a.y, a.z);
      grp.rotation.order = 'YXZ';

      let vibX = 0;
      let vibZ = 0;
      if (a.stuck && a.wobbleTimer > 0) {
        const env = a.wobbleTimer / 0.45;
        const osc = Math.sin(a.wobbleTimer * 56.0);
        vibX = osc * env * 0.085;
        vibZ = Math.cos(a.wobbleTimer * 44.0) * env * 0.045;
      }

      grp.rotation.set(-a.pitch + vibX, a.yaw, vibZ);
    }
  });

  return (
    <group name="active-world-arrows">
      {slots.map((idx) => (
        <group
          key={idx}
          ref={(el) => {
            poolRefs.current[idx] = el;
          }}
          visible={false}
        >
          <ArrowMesh nockAtOrigin={false} scale={0.96} />
        </group>
      ))}
    </group>
  );
};
