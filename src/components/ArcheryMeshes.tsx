import React from 'react';
import * as THREE from 'three';

export interface ArrowMeshProps {
  /** If true, arrow nock sits at (0,0,0) and broadhead points toward +Z (z ≈ +0.78). */
  nockAtOrigin?: boolean;
  scale?: number;
}

/**
 * Handcrafted 3D Hunting Arrow Mesh:
 * Birch shaft, crimson & ivory feather fletchings, brass nock/ferrule, and forged steel broadhead.
 */
export const ArrowMesh: React.FC<ArrowMeshProps> = ({
  nockAtOrigin = true,
  scale = 1,
}) => {
  const zOffset = nockAtOrigin ? 0 : -0.76;
  return (
    <group scale={[scale, scale, scale]}>
      <group position={[0, 0, zOffset]}>
        {/* Brass Nock Notch Collar (z = 0.0) */}
        <mesh position={[0, 0, 0.012]}>
          <boxGeometry args={[0.014, 0.014, 0.024]} />
          <meshStandardMaterial color="#eab308" metalness={0.84} roughness={0.26} />
        </mesh>

        {/* Fletching Feathers (3 staggered vanes at z = 0.05..0.16) */}
        <mesh position={[0, 0.018, 0.095]}>
          <boxGeometry args={[0.004, 0.028, 0.105]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.85} />
        </mesh>
        <mesh position={[-0.016, -0.010, 0.095]} rotation={[0, 0, Math.PI * 0.33]}>
          <boxGeometry args={[0.004, 0.028, 0.105]} />
          <meshStandardMaterial color="#dc2626" roughness={0.82} />
        </mesh>
        <mesh position={[0.016, -0.010, 0.095]} rotation={[0, 0, -Math.PI * 0.33]}>
          <boxGeometry args={[0.004, 0.028, 0.105]} />
          <meshStandardMaterial color="#dc2626" roughness={0.82} />
        </mesh>

        {/* Birch Wooden Shaft (z = 0.02 .. 0.69) */}
        <mesh position={[0, 0, 0.355]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.0075, 0.008, 0.67, 6]} />
          <meshStandardMaterial color="#d6b37c" roughness={0.78} />
        </mesh>

        {/* Gold Binding Ferrule behind Broadhead */}
        <mesh position={[0, 0, 0.69]}>
          <boxGeometry args={[0.018, 0.018, 0.024]} />
          <meshStandardMaterial color="#ca8a04" metalness={0.85} roughness={0.24} />
        </mesh>

        {/* Forged Steel Broadhead (Leaf-Profile Blade pointing +Z) */}
        <mesh position={[0, 0, 0.735]} castShadow>
          <boxGeometry args={[0.032, 0.008, 0.072]} />
          <meshStandardMaterial color="#64748b" metalness={0.84} roughness={0.22} />
        </mesh>
        <mesh position={[0, 0, 0.768]} castShadow>
          <boxGeometry args={[0.018, 0.006, 0.048]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.18} />
        </mesh>
        <mesh position={[0, 0, 0.794]}>
          <boxGeometry args={[0.009, 0.005, 0.026]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.15} />
        </mesh>
      </group>
    </group>
  );
};

export interface BowMeshProps {
  bowRootRef?: React.RefObject<THREE.Group | null>;
  upperLimbRef?: React.RefObject<THREE.Group | null>;
  lowerLimbRef?: React.RefObject<THREE.Group | null>;
  upperStringRef?: React.RefObject<THREE.Mesh | null>;
  lowerStringRef?: React.RefObject<THREE.Mesh | null>;
  nockedArrowRef?: React.RefObject<THREE.Group | null>;
}

/**
 * Articulated 3D Recurve Hunting Bow Mesh:
 * Grip centered at (0, 0, 0), limbs span +Y / -Y, arrow aims along +Z, bowstring draws toward -Z.
 */
export const BowMesh: React.FC<BowMeshProps> = ({
  bowRootRef,
  upperLimbRef,
  lowerLimbRef,
  upperStringRef,
  lowerStringRef,
  nockedArrowRef,
}) => {
  return (
    <group ref={bowRootRef} name="held-recurve-bow">
      {/* Central Walnut Riser & Leather Wrapped Palm Grip */}
      <mesh position={[0, 0, 0]} castShadow>
        <boxGeometry args={[0.034, 0.22, 0.042]} />
        <meshStandardMaterial color="#3b200e" roughness={0.86} />
      </mesh>
      <mesh position={[0, 0.01, 0.003]} castShadow>
        <boxGeometry args={[0.038, 0.14, 0.046]} />
        <meshStandardMaterial color="#271911" roughness={0.9} />
      </mesh>
      {/* Brass Grip Collars */}
      <mesh position={[0, 0.095, 0]}>
        <boxGeometry args={[0.040, 0.018, 0.048]} />
        <meshStandardMaterial color="#ca8a04" metalness={0.85} roughness={0.25} />
      </mesh>
      <mesh position={[0, -0.095, 0]}>
        <boxGeometry args={[0.040, 0.018, 0.048]} />
        <meshStandardMaterial color="#ca8a04" metalness={0.85} roughness={0.25} />
      </mesh>
      {/* Arrow Shelf / Sight Rest on Archer's Right (-X) Side */}
      <mesh position={[-0.022, 0.045, 0.008]} castShadow>
        <boxGeometry args={[0.022, 0.016, 0.046]} />
        <meshStandardMaterial color="#92400e" roughness={0.76} />
      </mesh>

      {/* Upper Articulated Recurve Limb (Pivot at y = +0.105) */}
      <group ref={upperLimbRef} position={[0, 0.105, 0]}>
        <mesh position={[0, 0.135, -0.018]} rotation={[-0.14, 0, 0]} castShadow>
          <boxGeometry args={[0.026, 0.28, 0.030]} />
          <meshStandardMaterial color="#7c3e16" roughness={0.72} />
        </mesh>
        <mesh position={[0, 0.34, -0.068]} rotation={[-0.36, 0, 0]} castShadow>
          <boxGeometry args={[0.021, 0.18, 0.022]} />
          <meshStandardMaterial color="#9a5220" roughness={0.68} />
        </mesh>
        {/* Recurve Horn Tip + String Nock at (0, 0.455, -0.072) */}
        <mesh position={[0, 0.435, -0.088]} rotation={[0.28, 0, 0]} castShadow>
          <boxGeometry args={[0.020, 0.068, 0.020]} />
          <meshStandardMaterial color="#fef3c7" roughness={0.55} />
        </mesh>
      </group>

      {/* Lower Articulated Recurve Limb (Pivot at y = -0.105) */}
      <group ref={lowerLimbRef} position={[0, -0.105, 0]}>
        <mesh position={[0, -0.135, -0.018]} rotation={[0.14, 0, 0]} castShadow>
          <boxGeometry args={[0.026, 0.28, 0.030]} />
          <meshStandardMaterial color="#7c3e16" roughness={0.72} />
        </mesh>
        <mesh position={[0, -0.34, -0.068]} rotation={[0.36, 0, 0]} castShadow>
          <boxGeometry args={[0.021, 0.18, 0.022]} />
          <meshStandardMaterial color="#9a5220" roughness={0.68} />
        </mesh>
        {/* Recurve Horn Tip + String Nock at (0, -0.455, -0.072) */}
        <mesh position={[0, -0.435, -0.088]} rotation={[-0.28, 0, 0]} castShadow>
          <boxGeometry args={[0.020, 0.068, 0.020]} />
          <meshStandardMaterial color="#fef3c7" roughness={0.55} />
        </mesh>
      </group>

      {/* Dynamic Two-Segment Bowstring (positioned/oriented per-frame between limb tips & pull vertex) */}
      <mesh ref={upperStringRef} position={[0, 0.28, -0.075]} castShadow={false}>
        <boxGeometry args={[0.0055, 1, 0.0055]} />
        <meshStandardMaterial color="#f5f5f4" roughness={0.65} />
      </mesh>
      <mesh ref={lowerStringRef} position={[0, -0.28, -0.075]} castShadow={false}>
        <boxGeometry args={[0.0055, 1, 0.0055]} />
        <meshStandardMaterial color="#f5f5f4" roughness={0.65} />
      </mesh>

      {/* Nocked Arrow Sliding Along Arrow Rest & String Vertex */}
      <group ref={nockedArrowRef} position={[-0.012, 0.052, -0.075]} visible={false}>
        <ArrowMesh nockAtOrigin scale={0.96} />
      </group>
    </group>
  );
};

export interface QuiverBackMeshProps {
  visibleArrowCount?: number;
  hasBowAttached?: boolean;
  bowInQuiverRef?: React.RefObject<THREE.Group | null>;
  bowInQuiverVisible?: boolean;
}

/**
 * Handcrafted Leather Quiver & Chest Baldric Strap worn on the RIGHT side of the back.
 * Chest-local mouth sits near (-0.237, 0.297, -0.223) behind the right shoulder for clean
 * vertical arrow extraction, with outer leather bow-hooks carrying the unequipped bow.
 */
export const QuiverBackMesh: React.FC<QuiverBackMeshProps> = ({
  visibleArrowCount = 4,
  hasBowAttached = false,
  bowInQuiverRef,
  bowInQuiverVisible = true,
}) => {
  const arrowSlots = [
    { x: -0.026, z: -0.016, rotZ: 0.04, rotX: 0.03, color: '#dc2626' },
    { x: 0.0, z: 0.016, rotZ: -0.02, rotX: -0.04, color: '#f8fafc' },
    { x: 0.026, z: -0.014, rotZ: -0.05, rotX: 0.02, color: '#dc2626' },
    { x: -0.014, z: 0.022, rotZ: 0.03, rotX: -0.02, color: '#f59e0b' },
    { x: 0.018, z: 0.018, rotZ: -0.04, rotX: 0.04, color: '#dc2626' },
  ];

  const countClamped = Math.max(0, Math.min(arrowSlots.length, visibleArrowCount));

  return (
    <group name="equipped-leather-quiver">
      {/* Diagonal Leather Baldric Strap from Right Shoulder (-X, +Y) across Back & Front to Left Waist (+X, -Y) */}
      <mesh position={[0, 0.04, -0.148]} rotation={[0, 0, 0.62]} castShadow>
        <boxGeometry args={[0.048, 0.78, 0.016]} />
        <meshStandardMaterial color="#4a2b16" roughness={0.78} />
      </mesh>
      <mesh position={[0, 0.04, 0.146]} rotation={[0, 0, -0.62]}>
        <boxGeometry args={[0.046, 0.78, 0.014]} />
        <meshStandardMaterial color="#4a2b16" roughness={0.78} />
      </mesh>
      {/* Brass Baldric Buckle on Chest */}
      <mesh position={[-0.08, 0.14, 0.153]} rotation={[0, 0, -0.62]}>
        <boxGeometry args={[0.056, 0.044, 0.016]} />
        <meshStandardMaterial color="#ca8a04" metalness={0.86} roughness={0.24} />
      </mesh>

      {/* Main Tapered Leather Quiver on Right Side of Back (-X) */}
      <group position={[-0.175, 0.055, -0.198]} rotation={[0.1, -0.06, 0.25]}>
        {/* Quiver Leather Body */}
        <mesh position={[0, -0.02, 0]} castShadow>
          <boxGeometry args={[0.125, 0.5, 0.105]} />
          <meshStandardMaterial color="#5c2d16" roughness={0.76} />
        </mesh>
        {/* Reinforced Dark Leather Lip & Collar */}
        <mesh position={[0, 0.225, 0]} castShadow>
          <boxGeometry args={[0.14, 0.055, 0.12]} />
          <meshStandardMaterial color="#2e190e" roughness={0.72} />
        </mesh>
        <mesh position={[0, 0.248, 0]}>
          <boxGeometry args={[0.144, 0.018, 0.124]} />
          <meshStandardMaterial color="#ca8a04" metalness={0.86} roughness={0.22} />
        </mesh>
        {/* Mid Strap + Brass Stud */}
        <mesh position={[0, -0.02, 0]}>
          <boxGeometry args={[0.132, 0.042, 0.112]} />
          <meshStandardMaterial color="#2e190e" roughness={0.8} />
        </mesh>
        <mesh position={[0, -0.02, -0.058]}>
          <boxGeometry args={[0.032, 0.036, 0.012]} />
          <meshStandardMaterial color="#eab308" metalness={0.88} roughness={0.22} />
        </mesh>
        {/* Bottom Leather Cap */}
        <mesh position={[0, -0.27, 0]} castShadow>
          <boxGeometry args={[0.105, 0.045, 0.09]} />
          <meshStandardMaterial color="#2e190e" roughness={0.82} />
        </mesh>

        {/* Outer (-X) Leather Clips & Brass Pins for Hanging the Bow */}
        <mesh position={[-0.07, 0.135, -0.008]} castShadow>
          <boxGeometry args={[0.028, 0.044, 0.038]} />
          <meshStandardMaterial color="#2e190e" roughness={0.74} />
        </mesh>
        <mesh position={[-0.086, 0.135, -0.008]}>
          <boxGeometry args={[0.01, 0.018, 0.018]} />
          <meshStandardMaterial color="#eab308" metalness={0.88} roughness={0.22} />
        </mesh>
        <mesh position={[-0.07, -0.12, -0.008]} castShadow>
          <boxGeometry args={[0.028, 0.044, 0.038]} />
          <meshStandardMaterial color="#2e190e" roughness={0.74} />
        </mesh>
        <mesh position={[-0.086, -0.12, -0.008]}>
          <boxGeometry args={[0.01, 0.018, 0.018]} />
          <meshStandardMaterial color="#eab308" metalness={0.88} roughness={0.22} />
        </mesh>

        {/* Bow Attached to Quiver Clips when Equipped in Bow Slot & Not Drawn */}
        {hasBowAttached && (
          <group
            ref={bowInQuiverRef}
            name="bow-mounted-on-quiver"
            position={[-0.098, 0.02, -0.012]}
            rotation={[0.04, -Math.PI * 0.5, 0]}
            visible={bowInQuiverRef ? undefined : bowInQuiverVisible}
            frustumCulled={false}
          >
            <BowMesh />
          </group>
        )}

        {/* Visible Arrows Resting Inside Quiver Mouth */}
        {arrowSlots.slice(0, countClamped).map((slot, idx) => (
          <group
            key={idx}
            position={[slot.x, 0.24, slot.z]}
            rotation={[slot.rotX, 0, slot.rotZ]}
          >
            <mesh position={[0, 0.075, 0]} castShadow>
              <boxGeometry args={[0.014, 0.17, 0.014]} />
              <meshStandardMaterial color="#d6b37c" roughness={0.78} />
            </mesh>
            <mesh position={[0, 0.14, 0]}>
              <boxGeometry args={[0.038, 0.068, 0.008]} />
              <meshStandardMaterial color={slot.color} roughness={0.84} />
            </mesh>
            <mesh position={[0, 0.14, 0]} rotation={[0, Math.PI * 0.5, 0]}>
              <boxGeometry args={[0.034, 0.062, 0.008]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.84} />
            </mesh>
            <mesh position={[0, 0.175, 0]}>
              <boxGeometry args={[0.016, 0.016, 0.016]} />
              <meshStandardMaterial color="#eab308" metalness={0.86} roughness={0.22} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
};

