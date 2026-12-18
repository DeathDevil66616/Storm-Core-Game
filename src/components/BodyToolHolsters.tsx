import React from 'react';
import * as THREE from 'three';
import { getToolDef, ToolDef } from '../world/ToolRegistry';
import { QUIVER_ITEM_ID, isBowItem } from '../world/ArcheryRegistry';
import { QuiverBackMesh } from './ArcheryMeshes';

interface SheathedToolMeshProps {
  tool: ToolDef;
  isBattleaxe?: boolean;
  scaleOverride?: number;
}

/**
 * Procedural 3D Weapon/Tool Model for Body Sheaths, Unsheathe Animation & Hand Manipulation.
 * Renders an imposing, realistic blade/pick/axe/shovel with matching tier materials.
 */
export const SheathedToolMesh: React.FC<SheathedToolMeshProps> = ({ tool, isBattleaxe = false, scaleOverride }) => {
  const isSword = tool.type === 'sword';
  const isPick = tool.type === 'pickaxe';
  const isAxe = tool.type === 'axe';
  const isShovel = tool.type === 'shovel';

  // Imposing, heroic scale for sword and properly proportioned tools
  const finalScale = scaleOverride ?? (isSword ? 1.18 : 0.90);

  return (
    <group scale={[finalScale, finalScale, finalScale]}>
      {/* ================================================================= */}
      {/* SWORD: Crossguard at origin (y=0), Hilt UP (y>0), Blade DOWN (y<0) */}
      {/* ================================================================= */}
      {isSword && (
        <>
          {/* Leather Wrapped Extended Handle / Two-Handed Grip (UP: y=0 to y=0.22) */}
          <mesh position={[0, 0.11, 0]} castShadow>
            <boxGeometry args={[0.042, 0.22, 0.042]} />
            <meshStandardMaterial color={tool.handleColor} roughness={0.78} />
          </mesh>

          {/* Sculpted Pommel at Top (Faceted Gold Diamond Pommel, Figure 2) */}
          <mesh position={[0, 0.245, 0]} castShadow>
            <boxGeometry args={[0.078, 0.055, 0.078]} />
            <meshStandardMaterial color="#ca8a04" metalness={0.85} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.245, 0]}>
            <boxGeometry args={[0.086, 0.022, 0.086]} />
            <meshStandardMaterial color="#eab308" metalness={0.90} roughness={0.20} />
          </mesh>

          {/* Broad Steel Crossguard with Gold Quillons at Scabbard Mouth (y=0) */}
          <mesh position={[0, 0.0, 0]} castShadow>
            <boxGeometry args={[0.28, 0.046, 0.056]} />
            <meshStandardMaterial color="#334155" metalness={0.80} roughness={0.25} />
          </mesh>
          <mesh position={[-0.13, 0.0, 0]}>
            <boxGeometry args={[0.038, 0.054, 0.060]} />
            <meshStandardMaterial color="#ca8a04" metalness={0.88} roughness={0.20} />
          </mesh>
          <mesh position={[0.13, 0.0, 0]}>
            <boxGeometry args={[0.038, 0.054, 0.060]} />
            <meshStandardMaterial color="#ca8a04" metalness={0.88} roughness={0.20} />
          </mesh>

          {/* Main Formidable Blade pointing DOWN (0.74m length, y < 0, rests inside scabbard) */}
          <mesh position={[0, -0.37, 0]} castShadow>
            <boxGeometry args={[0.068, 0.74, 0.022]} />
            <meshStandardMaterial
              color={tool.primaryColor}
              metalness={0.82}
              roughness={0.20}
              emissive={tool.glowColor || '#000000'}
              emissiveIntensity={tool.glowColor ? 0.5 : 0}
            />
          </mesh>
          {/* Central Fuller & Blood Groove */}
          <mesh position={[0, -0.36, 0]}>
            <boxGeometry args={[0.024, 0.68, 0.028]} />
            <meshStandardMaterial color={tool.accentColor} metalness={0.88} roughness={0.18} />
          </mesh>
          {/* Tapered Piercing Sword Tip at bottom */}
          <mesh position={[0, -0.795, 0]} castShadow>
            <boxGeometry args={[0.046, 0.11, 0.022]} />
            <meshStandardMaterial color={tool.accentColor} metalness={0.85} roughness={0.2} />
          </mesh>
        </>
      )}

      {/* ================================================================= */}
      {/* PICKAXE: Pick Head UP (y>0), Handle / Shaft DOWN (y<0)            */}
      {/* ================================================================= */}
      {isPick && (
        <>
          {/* Center Collar around Head */}
          <mesh position={[0, 0.02, 0]} castShadow>
            <boxGeometry args={[0.068, 0.07, 0.068]} />
            <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.28} />
          </mesh>

          {/* Curved Pick Head Spikes at Top (Forward/Back along Z for hip alignment) */}
          <mesh position={[0, 0.01, 0.11]} rotation={[-0.18, 0, 0]} castShadow>
            <boxGeometry args={[0.046, 0.046, 0.17]} />
            <meshStandardMaterial color={tool.primaryColor} metalness={0.75} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0.01, -0.11]} rotation={[0.18, 0, 0]} castShadow>
            <boxGeometry args={[0.046, 0.046, 0.17]} />
            <meshStandardMaterial color={tool.primaryColor} metalness={0.75} roughness={0.28} />
          </mesh>
          {/* Diamond Accent Tips */}
          <mesh position={[0, -0.02, 0.20]}>
            <boxGeometry args={[0.038, 0.032, 0.048]} />
            <meshStandardMaterial color={tool.accentColor} metalness={0.85} roughness={0.18} />
          </mesh>
          <mesh position={[0, -0.02, -0.20]}>
            <boxGeometry args={[0.038, 0.032, 0.048]} />
            <meshStandardMaterial color={tool.accentColor} metalness={0.85} roughness={0.18} />
          </mesh>

          {/* Wooden Shaft extending DOWNWARDS along leg */}
          <mesh position={[0, -0.24, 0]} castShadow>
            <boxGeometry args={[0.034, 0.48, 0.034]} />
            <meshStandardMaterial color={tool.handleColor} roughness={0.78} />
          </mesh>
          {/* Shaft Grip Band */}
          <mesh position={[0, -0.22, 0]}>
            <boxGeometry args={[0.038, 0.18, 0.038]} />
            <meshStandardMaterial color="#5c3821" roughness={0.85} />
          </mesh>
          {/* Gold Pommel Cap at Bottom (Matching Figure 4 Gold Fitting) */}
          <mesh position={[0, -0.49, 0]} castShadow>
            <boxGeometry args={[0.048, 0.036, 0.048]} />
            <meshStandardMaterial color="#ca8a04" metalness={0.88} roughness={0.22} />
          </mesh>
        </>
      )}

      {/* ================================================================= */}
      {/* AXE / BATTLEAXE: Handle UP (y>0), Axe Head DOWN (y<0)             */}
      {/* ================================================================= */}
      {isAxe && (
        <>
          {/* Wooden Shaft extending UPWARDS (handle grip sticks up behind right shoulder) */}
          <mesh position={[0, 0.055, 0]} castShadow>
            <boxGeometry args={[0.036, 0.58, 0.036]} />
            <meshStandardMaterial color={tool.handleColor} roughness={0.78} />
          </mesh>
          {/* Leather Grip Wrap at Top Handle (grabbed by right fist at y=+0.20) */}
          <mesh position={[0, 0.20, 0]}>
            <boxGeometry args={[0.041, 0.22, 0.041]} />
            <meshStandardMaterial color="#3d2314" roughness={0.85} />
          </mesh>
          {/* Brass Butt Fitting at Top Tip */}
          <mesh position={[0, 0.355, 0]} castShadow>
            <boxGeometry args={[0.048, 0.032, 0.048]} />
            <meshStandardMaterial color="#ca8a04" metalness={0.85} roughness={0.25} />
          </mesh>

          {/* Central Iron Eye Collar (at bottom y=-0.22) */}
          <mesh position={[0, -0.22, 0]} castShadow>
            <boxGeometry args={[0.065, 0.08, 0.065]} />
            <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.28} />
          </mesh>
          {/* Primary Crescent Axe Blade (pointing outward) */}
          <mesh position={[-0.10, -0.22, 0]} castShadow>
            <boxGeometry args={[0.16, isBattleaxe ? 0.20 : 0.15, 0.042]} />
            <meshStandardMaterial color={tool.primaryColor} metalness={0.75} roughness={0.28} />
          </mesh>
          <mesh position={[-0.18, -0.22, 0]} castShadow>
            <boxGeometry args={[0.032, isBattleaxe ? 0.22 : 0.17, 0.022]} />
            <meshStandardMaterial color={tool.accentColor} metalness={0.85} roughness={0.18} />
          </mesh>

          {/* Double-sided Battleaxe Blade or Heavy Hammer Poll */}
          {isBattleaxe ? (
            <>
              <mesh position={[0.10, -0.22, 0]} castShadow>
                <boxGeometry args={[0.16, 0.20, 0.042]} />
                <meshStandardMaterial color={tool.primaryColor} metalness={0.75} roughness={0.28} />
              </mesh>
              <mesh position={[0.18, -0.22, 0]} castShadow>
                <boxGeometry args={[0.032, 0.22, 0.022]} />
                <meshStandardMaterial color={tool.accentColor} metalness={0.85} roughness={0.18} />
              </mesh>
            </>
          ) : (
            <mesh position={[0.05, -0.22, 0]} castShadow>
              <boxGeometry args={[0.065, 0.06, 0.055]} />
              <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.28} />
            </mesh>
          )}
        </>
      )}

      {/* ================================================================= */}
      {/* SHOVEL: Handle UP (y>0), Spade Head DOWN (y<0)                    */}
      {/* ================================================================= */}
      {isShovel && (
        <>
          {/* Wooden Shaft extending UPWARDS (handle grip sticks up behind left shoulder) */}
          <mesh position={[0, 0.045, 0]} castShadow>
            <boxGeometry args={[0.034, 0.58, 0.034]} />
            <meshStandardMaterial color={tool.handleColor} roughness={0.78} />
          </mesh>
          {/* Leather Grip Wrap at Top Handle (grabbed by left fist at y=+0.20) */}
          <mesh position={[0, 0.20, 0]}>
            <boxGeometry args={[0.039, 0.20, 0.039]} />
            <meshStandardMaterial color="#5c3821" roughness={0.85} />
          </mesh>
          {/* End D-Grip / Butt Plate at Top Tip */}
          <mesh position={[0, 0.345, 0]}>
            <boxGeometry args={[0.086, 0.034, 0.034]} />
            <meshStandardMaterial color="#ca8a04" metalness={0.85} roughness={0.25} />
          </mesh>

          {/* Iron Socket Collar (at bottom y=-0.23) */}
          <mesh position={[0, -0.23, 0]} castShadow>
            <boxGeometry args={[0.055, 0.065, 0.055]} />
            <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.28} />
          </mesh>
          {/* Main Curved Steel Spade Blade pointing DOWN */}
          <mesh position={[0, -0.35, 0]} castShadow>
            <boxGeometry args={[0.14, 0.19, 0.024]} />
            <meshStandardMaterial color={tool.primaryColor} metalness={0.75} roughness={0.28} />
          </mesh>
          {/* Raised Side Scoop Rims (on -Z concave bowl side) */}
          <mesh position={[-0.063, -0.34, -0.011]}>
            <boxGeometry args={[0.016, 0.17, 0.016]} />
            <meshStandardMaterial color={tool.primaryColor} metalness={0.75} roughness={0.28} />
          </mesh>
          <mesh position={[0.063, -0.34, -0.011]}>
            <boxGeometry args={[0.016, 0.17, 0.016]} />
            <meshStandardMaterial color={tool.primaryColor} metalness={0.75} roughness={0.28} />
          </mesh>
          {/* Hardened Beveled Cutting Edge at Bottom */}
          <mesh position={[0, -0.45, 0]} castShadow>
            <boxGeometry args={[0.12, 0.036, 0.018]} />
            <meshStandardMaterial color={tool.accentColor} metalness={0.85} roughness={0.18} />
          </mesh>
          {/* Center Reinforcement Spine on back (+Z) */}
          <mesh position={[0, -0.34, 0.012]}>
            <boxGeometry args={[0.024, 0.17, 0.022]} />
            <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.25} />
          </mesh>
        </>
      )}
    </group>
  );
};

interface BodyToolHolstersProps {
  equippedTools?: {
    sword?: number;
    pickaxe?: number;
    shovel?: number;
    axe?: number;
    bow?: number;
  };
  equippedHolsters?: {
    sword?: number;
    pickaxe?: number;
    shovel?: number;
    axe?: number;
  };
  equippedArmor?: {
    quiver?: number;
  };
  quiverArrowCount?: number;
  selectedBlock?: number;
  swordDrawProgress?: number;
  swordDrawRef?: React.RefObject<THREE.Group | null>;
  scabbardPivotRef?: React.RefObject<THREE.Group | null>;
  pickaxeDrawRef?: React.RefObject<THREE.Group | null>;
  pickaxeHolsterPivotRef?: React.RefObject<THREE.Group | null>;
  axeDrawRef?: React.RefObject<THREE.Group | null>;
  axeHolsterPivotRef?: React.RefObject<THREE.Group | null>;
  shovelDrawRef?: React.RefObject<THREE.Group | null>;
  shovelHolsterPivotRef?: React.RefObject<THREE.Group | null>;
  bowInQuiverRef?: React.RefObject<THREE.Group | null>;
}

/**
 * Authentic Handcrafted Leather Holsters & Physical Mounts on Player's Body.
 * Every individual holster/support (sword scabbard, pickaxe frog, axe back mount,
 * shovel back mount, quiver) and its harness/baldric strap only appears when equipped.
 */
export const BodyToolHolsters: React.FC<BodyToolHolstersProps> = ({
  equippedTools,
  equippedHolsters,
  equippedArmor,
  quiverArrowCount = 4,
  selectedBlock = 0,
  swordDrawProgress,
  swordDrawRef,
  scabbardPivotRef,
  pickaxeDrawRef,
  pickaxeHolsterPivotRef,
  axeDrawRef,
  axeHolsterPivotRef,
  shovelDrawRef,
  shovelHolsterPivotRef,
  bowInQuiverRef,
}) => {
  const swordHolsterId = equippedHolsters?.sword || 0;
  const pickaxeHolsterId = equippedHolsters?.pickaxe || 0;
  const axeHolsterId = equippedHolsters?.axe || 0;
  const shovelHolsterId = equippedHolsters?.shovel || 0;
  const hasQuiver = (equippedArmor?.quiver || 0) === QUIVER_ITEM_ID;

  const hasSwordHolster = swordHolsterId > 0;
  const hasPickaxeHolster = pickaxeHolsterId > 0;
  const hasAxeHolster = axeHolsterId > 0;
  const hasShovelHolster = shovelHolsterId > 0;
  const hasAnyWaistHolster = hasSwordHolster || hasPickaxeHolster;
  const hasAnyBackHolster = hasAxeHolster || hasShovelHolster;

  // Resolve tool definitions from store/props (mounted on body only when both holster & tool are equipped)
  const swordId = hasSwordHolster ? equippedTools?.sword || 0 : 0;
  const pickaxeId = hasPickaxeHolster ? equippedTools?.pickaxe || 0 : 0;
  const axeId = hasAxeHolster ? equippedTools?.axe || 0 : 0;
  const shovelId = hasShovelHolster ? equippedTools?.shovel || 0 : 0;
  const hasBowAttached = hasQuiver && isBowItem(equippedTools?.bow);

  const swordDef = swordId > 0 ? getToolDef(swordId) : null;
  const pickaxeDef = pickaxeId > 0 ? getToolDef(pickaxeId) : null;
  const axeDef = axeId > 0 ? getToolDef(axeId) : null;
  const shovelDef = shovelId > 0 ? getToolDef(shovelId) : null;

  // Tools actively held in hand are un-sheathed from body to avoid duplication
  const isHoldingSword = selectedBlock > 0 && selectedBlock === swordId;
  const isHoldingPickaxe = selectedBlock > 0 && selectedBlock === pickaxeId;
  const isHoldingAxe = selectedBlock > 0 && selectedBlock === axeId;
  const isHoldingShovel = selectedBlock > 0 && selectedBlock === shovelId;
  const isHoldingBow = isBowItem(selectedBlock);

  if (!hasAnyWaistHolster && !hasAnyBackHolster && !hasQuiver) {
    return null;
  }

  // Leather Palette (Rich weathered saddle brown leather with dark stitched borders & brass/gold buckles)
  const LEATHER_DARK = '#2e190e';
  const LEATHER_MAIN = '#54321d';
  const LEATHER_LIGHT = '#754528';
  const BRASS_BUCKLE = '#ca8a04';
  const BRASS_ACCENT = '#eab308';
  const STEEL_RING = '#64748b';

  return (
    <group name="character-body-tool-holsters">
      {/* ================================================================= */}
      {/* 1. CINTO COMPLETO DE COURO ARTESANAL (WAIST HARNESS AROUND BODY)  */}
      {/* ================================================================= */}
      {hasAnyWaistHolster && (
        <group name="leather-waist-harness">
          {/* Right Hip Belt Plate (Supports Pickaxe) */}
          {hasPickaxeHolster && (
            <>
              <mesh position={[-0.262, -0.278, 0]} castShadow>
                <boxGeometry args={[0.038, 0.088, 0.278]} />
                <meshStandardMaterial color={LEATHER_MAIN} roughness={0.74} />
              </mesh>
              <mesh position={[-0.266, -0.278, 0]}>
                <boxGeometry args={[0.034, 0.096, 0.284]} />
                <meshStandardMaterial color={LEATHER_DARK} roughness={0.82} />
              </mesh>
              <mesh position={[-0.282, -0.255, 0.07]}>
                <boxGeometry args={[0.012, 0.016, 0.016]} />
                <meshStandardMaterial color={BRASS_BUCKLE} metalness={0.85} roughness={0.25} />
              </mesh>
              <mesh position={[-0.282, -0.30, 0.07]}>
                <boxGeometry args={[0.012, 0.016, 0.016]} />
                <meshStandardMaterial color={BRASS_BUCKLE} metalness={0.85} roughness={0.25} />
              </mesh>
              <mesh position={[-0.282, -0.255, -0.07]}>
                <boxGeometry args={[0.012, 0.016, 0.016]} />
                <meshStandardMaterial color={BRASS_BUCKLE} metalness={0.85} roughness={0.25} />
              </mesh>
              <mesh position={[-0.282, -0.30, -0.07]}>
                <boxGeometry args={[0.012, 0.016, 0.016]} />
                <meshStandardMaterial color={BRASS_BUCKLE} metalness={0.85} roughness={0.25} />
              </mesh>
            </>
          )}

          {/* Left Hip Belt Plate (Supports Sword Scabbard) */}
          {hasSwordHolster && (
            <>
              <mesh position={[0.262, -0.278, 0]} castShadow>
                <boxGeometry args={[0.038, 0.088, 0.278]} />
                <meshStandardMaterial color={LEATHER_MAIN} roughness={0.74} />
              </mesh>
              <mesh position={[0.266, -0.278, 0]}>
                <boxGeometry args={[0.034, 0.096, 0.284]} />
                <meshStandardMaterial color={LEATHER_DARK} roughness={0.82} />
              </mesh>
              <mesh position={[0.282, -0.255, 0.07]}>
                <boxGeometry args={[0.012, 0.016, 0.016]} />
                <meshStandardMaterial color={BRASS_BUCKLE} metalness={0.85} roughness={0.25} />
              </mesh>
              <mesh position={[0.282, -0.30, 0.07]}>
                <boxGeometry args={[0.012, 0.016, 0.016]} />
                <meshStandardMaterial color={BRASS_BUCKLE} metalness={0.85} roughness={0.25} />
              </mesh>
              <mesh position={[0.282, -0.255, -0.07]}>
                <boxGeometry args={[0.012, 0.016, 0.016]} />
                <meshStandardMaterial color={BRASS_BUCKLE} metalness={0.85} roughness={0.25} />
              </mesh>
              <mesh position={[0.282, -0.30, -0.07]}>
                <boxGeometry args={[0.012, 0.016, 0.016]} />
                <meshStandardMaterial color={BRASS_BUCKLE} metalness={0.85} roughness={0.25} />
              </mesh>
            </>
          )}

          {/* Rear Belt Band */}
          <mesh position={[0, -0.278, -0.134]} castShadow>
            <boxGeometry args={[0.51, 0.084, 0.032]} />
            <meshStandardMaterial color={LEATHER_MAIN} roughness={0.74} />
          </mesh>

          {/* Front Belt Band */}
          <mesh position={[0, -0.278, 0.132]} castShadow>
            <boxGeometry args={[0.51, 0.084, 0.030]} />
            <meshStandardMaterial color={LEATHER_DARK} roughness={0.78} />
          </mesh>
        </group>
      )}

      {/* ================================================================= */}
      {/* 2. ESPADA (LATERAL ESQUERDA: CABO PRA CIMA, LÂMINA PRA BAIXO)     */}
      {/* ================================================================= */}
      {hasSwordHolster && (
        <group
          ref={scabbardPivotRef}
          name="sword-hip-holster"
          position={[0.284, -0.26, 0.04]}
          rotation={[0.48, 0.12, -0.16]}
        >
          {/* Upper Leather Scabbard Throat / Mouth at belt level */}
          <mesh position={[0, 0.01, 0]} castShadow>
            <boxGeometry args={[0.086, 0.074, 0.062]} />
            <meshStandardMaterial color={LEATHER_DARK} roughness={0.68} />
          </mesh>
          {/* Brass Throat Rim Fitting (Gold trim at top of sheath) */}
          <mesh position={[0, 0.042, 0]}>
            <boxGeometry args={[0.092, 0.020, 0.068]} />
            <meshStandardMaterial color={BRASS_ACCENT} metalness={0.88} roughness={0.20} />
          </mesh>

          {/* Full Leather Scabbard Body */}
          <mesh position={[0, -0.43, 0]} castShadow>
            <boxGeometry args={[0.078, 0.85, 0.048]} />
            <meshStandardMaterial color="#24201c" roughness={0.72} />
          </mesh>
          {/* Decorative Leather & Gold Wrapping Bands */}
          <mesh position={[0, -0.18, 0]}>
            <boxGeometry args={[0.082, 0.036, 0.052]} />
            <meshStandardMaterial color={LEATHER_LIGHT} roughness={0.65} />
          </mesh>
          <mesh position={[0, -0.43, 0]}>
            <boxGeometry args={[0.082, 0.036, 0.052]} />
            <meshStandardMaterial color={LEATHER_LIGHT} roughness={0.65} />
          </mesh>
          <mesh position={[0, -0.68, 0]}>
            <boxGeometry args={[0.082, 0.036, 0.052]} />
            <meshStandardMaterial color={LEATHER_LIGHT} roughness={0.65} />
          </mesh>
          {/* Brass Chape (Gold protective tip at the bottom of scabbard) */}
          <mesh position={[0, -0.86, 0]} castShadow>
            <boxGeometry args={[0.064, 0.065, 0.042]} />
            <meshStandardMaterial color={BRASS_BUCKLE} metalness={0.88} roughness={0.2} />
          </mesh>
          <mesh position={[0, -0.898, 0]}>
            <boxGeometry args={[0.046, 0.020, 0.034]} />
            <meshStandardMaterial color={BRASS_ACCENT} metalness={0.92} roughness={0.18} />
          </mesh>

          {/* Dual Leather Suspension Straps connecting Scabbard to Left Hip Belt */}
          <mesh position={[-0.024, 0.045, -0.015]} rotation={[-0.42, 0, 0.16]}>
            <boxGeometry args={[0.016, 0.13, 0.034]} />
            <meshStandardMaterial color={LEATHER_MAIN} roughness={0.8} />
          </mesh>
          <mesh position={[-0.023, 0.075, -0.015]}>
            <boxGeometry args={[0.012, 0.024, 0.024]} />
            <meshStandardMaterial color={STEEL_RING} metalness={0.9} roughness={0.2} />
          </mesh>

          {swordDef && (
            <group
              ref={swordDrawRef}
              position={[0, 0, 0]}
              visible={swordDrawRef ? undefined : (!isHoldingSword || (typeof swordDrawProgress === 'number' && swordDrawProgress < 0.62))}
            >
              <SheathedToolMesh tool={swordDef} />
            </group>
          )}
        </group>
      )}

      {/* ================================================================= */}
      {/* 3. PICARETA (LATERAL DIREITA: PONTA PRA CIMA, CABO PRA BAIXO)     */}
      {/* ================================================================= */}
      {hasPickaxeHolster && (
        <group
          ref={pickaxeHolsterPivotRef}
          name="pickaxe-hip-holster"
          position={[-0.282, -0.26, 0.02]}
          rotation={[0.06, 0, 0.06]}
        >
          <mesh position={[0, -0.02, 0]} castShadow>
            <boxGeometry args={[0.074, 0.09, 0.074]} />
            <meshStandardMaterial color={LEATHER_MAIN} roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.025, 0]}>
            <boxGeometry args={[0.080, 0.022, 0.080]} />
            <meshStandardMaterial color={LEATHER_DARK} roughness={0.8} />
          </mesh>
          <mesh position={[-0.036, 0.0, 0]}>
            <boxGeometry args={[0.016, 0.045, 0.055]} />
            <meshStandardMaterial color={STEEL_RING} metalness={0.85} roughness={0.3} />
          </mesh>
          <mesh position={[-0.040, 0.03, 0.02]}>
            <boxGeometry args={[0.01, 0.014, 0.014]} />
            <meshStandardMaterial color={BRASS_BUCKLE} metalness={0.85} roughness={0.25} />
          </mesh>
          <mesh position={[-0.040, -0.03, 0.02]}>
            <boxGeometry args={[0.01, 0.014, 0.014]} />
            <meshStandardMaterial color={BRASS_BUCKLE} metalness={0.85} roughness={0.25} />
          </mesh>
          <mesh position={[0, -0.16, 0]}>
            <boxGeometry args={[0.058, 0.04, 0.058]} />
            <meshStandardMaterial color={LEATHER_DARK} roughness={0.75} />
          </mesh>

          {pickaxeDef && (
            <group
              ref={pickaxeDrawRef}
              position={[0, 0, 0]}
              visible={pickaxeDrawRef ? undefined : !isHoldingPickaxe}
            >
              <SheathedToolMesh tool={pickaxeDef} />
            </group>
          )}
        </group>
      )}

      {/* ================================================================= */}
      {/* 4. BANDOLEIRAS TRANSVERSAIS DE COURO NAS COSTAS (INDIVIDUAIS)     */}
      {/* ================================================================= */}
      {hasAnyBackHolster && (
        <group name="leather-back-baldrics">
          {/* Baldric 1 (Right Shoulder -X,+Y to Left Hip +X,-Y) supporting Axe */}
          {hasAxeHolster && (
            <mesh position={[-0.02, 0.04, -0.142]} rotation={[0, 0, 0.66]} castShadow>
              <boxGeometry args={[0.052, 0.78, 0.018]} />
              <meshStandardMaterial color={LEATHER_MAIN} roughness={0.72} />
            </mesh>
          )}
          {/* Baldric 2 (Left Shoulder +X,+Y to Right Hip -X,-Y) supporting Shovel */}
          {hasShovelHolster && (
            <mesh position={[0.02, 0.04, -0.144]} rotation={[0, 0, -0.66]} castShadow>
              <boxGeometry args={[0.052, 0.78, 0.018]} />
              <meshStandardMaterial color={LEATHER_DARK} roughness={0.75} />
            </mesh>
          )}

          {/* Center Crossing Medallion & Buckle */}
          <mesh position={[0, 0.04, -0.155]}>
            <boxGeometry args={[0.088, 0.088, 0.016]} />
            <meshStandardMaterial color={LEATHER_DARK} roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.04, -0.164]}>
            <boxGeometry args={[0.056, 0.056, 0.014]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.88} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.04, -0.170]}>
            <boxGeometry args={[0.034, 0.034, 0.012]} />
            <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.3} />
          </mesh>
        </group>
      )}

      {/* ================================================================= */}
      {/* 5. MACHADO (COSTAS: OMBRO DIREITO -X, CABO PRA CIMA, LÂMINA ABAIXO) */}
      {/* ================================================================= */}
      {hasAxeHolster && (
        <group
          ref={axeHolsterPivotRef}
          name="axe-back-holster"
          position={[-0.06, 0.09, -0.176]}
          rotation={[-0.08, 0.04, 0.58]}
        >
          {/* Back Leather Support Plate */}
          <mesh position={[0, -0.02, 0.014]} castShadow>
            <boxGeometry args={[0.095, 0.22, 0.032]} />
            <meshStandardMaterial color={LEATHER_MAIN} roughness={0.7} />
          </mesh>
          {/* Upper Shaft Retaining Latch Ring (y=+0.05) */}
          <mesh position={[0, 0.05, 0]}>
            <boxGeometry args={[0.072, 0.038, 0.066]} />
            <meshStandardMaterial color={LEATHER_DARK} roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.05, -0.038]}>
            <boxGeometry args={[0.038, 0.022, 0.014]} />
            <meshStandardMaterial color={BRASS_BUCKLE} metalness={0.85} roughness={0.25} />
          </mesh>
          {/* Lower Shaft Cradle Loop (y=-0.10) */}
          <mesh position={[0, -0.10, 0]}>
            <boxGeometry args={[0.074, 0.040, 0.068]} />
            <meshStandardMaterial color={LEATHER_LIGHT} roughness={0.65} />
          </mesh>

          {axeDef && (
            <group
              ref={axeDrawRef}
              position={[0, 0, 0]}
              visible={axeDrawRef ? undefined : !isHoldingAxe}
            >
              <SheathedToolMesh tool={axeDef} isBattleaxe={axeDef.tier === 'storm' || axeDef.tier === 'diamond'} />
            </group>
          )}
        </group>
      )}

      {/* ================================================================= */}
      {/* 6. PÁ (COSTAS: OMBRO ESQUERDO +X, CABO PRA CIMA, CONCHA ABAIXO)   */}
      {/* ================================================================= */}
      {hasShovelHolster && (
        <group
          ref={shovelHolsterPivotRef}
          name="shovel-back-holster"
          position={[0.06, 0.09, -0.210]}
          rotation={[-0.08, -0.04, -0.58]}
        >
          {/* Back Leather Support Plate */}
          <mesh position={[0, -0.02, 0.014]} castShadow>
            <boxGeometry args={[0.092, 0.22, 0.032]} />
            <meshStandardMaterial color={LEATHER_DARK} roughness={0.72} />
          </mesh>
          {/* Upper Shaft Retaining Latch Ring (y=+0.05) */}
          <mesh position={[0, 0.05, 0]}>
            <boxGeometry args={[0.070, 0.038, 0.064]} />
            <meshStandardMaterial color={LEATHER_MAIN} roughness={0.68} />
          </mesh>
          <mesh position={[0, 0.05, -0.036]}>
            <boxGeometry args={[0.036, 0.022, 0.014]} />
            <meshStandardMaterial color={BRASS_BUCKLE} metalness={0.85} roughness={0.25} />
          </mesh>
          {/* Lower Shaft Cradle Loop (y=-0.10) */}
          <mesh position={[0, -0.10, 0]}>
            <boxGeometry args={[0.072, 0.040, 0.066]} />
            <meshStandardMaterial color={LEATHER_LIGHT} roughness={0.65} />
          </mesh>

          {shovelDef && (
            <group
              ref={shovelDrawRef}
              position={[0, 0, 0]}
              visible={shovelDrawRef ? undefined : !isHoldingShovel}
            >
              <SheathedToolMesh tool={shovelDef} />
            </group>
          )}
        </group>
      )}

      {/* ================================================================= */}
      {/* 7. ALJAVA DE COURO + ARCO PRESO NA LATERAL DIREITA DAS COSTAS     */}
      {/* ================================================================= */}
      {hasQuiver && (
        <QuiverBackMesh
          visibleArrowCount={quiverArrowCount}
          hasBowAttached={hasBowAttached}
          bowInQuiverRef={bowInQuiverRef}
          bowInQuiverVisible={!isHoldingBow}
        />
      )}
    </group>
  );
};

