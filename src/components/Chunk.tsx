import React, { useEffect, useState, useRef } from 'react';
import * as THREE from 'three';
import { useStore } from '../store';
import ChunkWorker from '../world/chunkWorker?worker';
import { MIN_WORLD_Y } from '../world/procedural';

// Reuse a single worker instance for all chunks
const chunkWorker = new ChunkWorker();

export const Chunk = React.memo(({ cx, cz, lod = 1 }: { cx: number; cz: number; lod?: number }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const torchMeshRef = useRef<THREE.InstancedMesh>(null);
  const [geometry, setGeometry] = useState<THREE.BufferGeometry | null>(null);
  const [torchCount, setTorchCount] = useState(0);
  
  const currentGeoRef = useRef<THREE.BufferGeometry | null>(null);

  // Final cleanup only when the chunk is completely unmounted (out of render distance)
  useEffect(() => {
    return () => {
      if (currentGeoRef.current) {
        currentGeoRef.current.dispose();
        currentGeoRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const id = `${cx},${cz}_lod${lod}`;
    let isStale = false;
    
    const handleMessage = (e: MessageEvent) => {
      if (isStale) return; // Prevent late worker messages from overwriting a newer LOD request
      
      if (e.data.id === id) {
        if (e.data.error) {
          console.error('Chunk Generation Error:', e.data.error);
          return;
        }

        const { positions, normals, uvs, colors, indices, torches } = e.data.geometry;
        
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.setIndex(new THREE.BufferAttribute(indices, 1));
        
        // Critical for Frustum Culling
        geo.computeBoundingSphere();
        geo.computeBoundingBox();
        
        // Dispose the old geometry ONLY when the new one is fully ready to take its place.
        // This prevents invisible "holes" while walking and upgrading/downgrading LODs.
        if (currentGeoRef.current) {
          currentGeoRef.current.dispose();
        }
        
        currentGeoRef.current = geo;
        setGeometry(geo);
        
        // Handle torches
        if (torches && torches.length > 0 && torchMeshRef.current) {
          const numTorches = torches.length / 3;
          setTorchCount(numTorches);
          
          const dummy = new THREE.Object3D();
          for (let i = 0; i < numTorches; i++) {
            dummy.position.set(torches[i * 3], torches[i * 3 + 1] - 0.25, torches[i * 3 + 2]);
            dummy.scale.set(0.15, 0.5, 0.15);
            dummy.updateMatrix();
            torchMeshRef.current.setMatrixAt(i, dummy.matrix);
          }
          torchMeshRef.current.instanceMatrix.needsUpdate = true;
        } else {
          setTorchCount(0);
        }
      }
    };

    chunkWorker.addEventListener('message', handleMessage);
    
    // Request chunk generation
    chunkWorker.postMessage({ id, cx, cz, lod });

    return () => {
      isStale = true;
      chunkWorker.removeEventListener('message', handleMessage);
    };
  }, [cx, cz, lod]);

  // Use position offset for the whole chunk instead of inside vertices to keep positions local
  return (
    <group position={[cx * 64, MIN_WORLD_Y, cz * 64]}>
      {geometry && (
        <mesh ref={meshRef} geometry={geometry}>
          <meshStandardMaterial vertexColors={true} roughness={0.8} />
        </mesh>
      )}
      <instancedMesh ref={torchMeshRef} args={[undefined as any, undefined as any, 1000]} count={torchCount}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffcc00" emissive="#ffaa00" emissiveIntensity={2} roughness={0.3} />
      </instancedMesh>
    </group>
  );
});
