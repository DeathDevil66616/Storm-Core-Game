import React, { useMemo } from 'react';
import * as THREE from 'three';
import {
  BaseVoxelHairProps,
  adjustColorBrightness,
  getHairCardStrandTexture,
  VoxelBlock,
  HairCard,
  BehindEarWrapLocks,
} from './VoxelHairCommons';

/**
 * VeryLongDetailedVoxelHair (Cabelo Muito Comprido Ultra-Detalhado)
 *
 * Characteristics:
 * 1. 1-block/pixel stepped layers, epic waist-length cascading fantasy mane.
 * 2. Forehead bangs end at y = 0.12 (well above eyebrows at y ≈ 0.07).
 * 3. Sides pass over the ears and flow down over chest (y down to -0.48).
 * 4. 100% skull coverage, massive stepped cascading back locks reaching down to y = -0.72.
 * 5. Volumetric 3D cubic boxes + cascading layered hair cards along the length and tips.
 */
export const VeryLongDetailedVoxelHair: React.FC<BaseVoxelHairProps> = ({
  hairColorHex = '#5c3822',
  hairHighlightHex = '#7c4b2e',
  hairCardLengthScale = 1.0,
  hairCardWidthScale = 1.0,
  hairTexture = null,
  hairBackFlowRef,
}) => {
  const baseCol = hairColorHex || '#5c3822';
  const highlightCol = hairHighlightHex || adjustColorBrightness(baseCol, 22);
  const brightCol = adjustColorBrightness(highlightCol, 18);
  const shadowCol = useMemo(() => adjustColorBrightness(baseCol, -22), [baseCol]);
  const deepShadowCol = useMemo(() => adjustColorBrightness(baseCol, -40), [baseCol]);

  const cardTexture = useMemo(
    () => getHairCardStrandTexture(baseCol, highlightCol),
    [baseCol, highlightCol]
  );

  const lengthScale = Math.max(0.7, Math.min(1.4, hairCardLengthScale));
  const widthScale = Math.max(0.7, Math.min(1.4, hairCardWidthScale));

  return (
    <group name="very-long-detailed-voxel-hair" scale={[widthScale, lengthScale, widthScale]}>
      {/* 1. SOLID SKULL BASE CAP & COMPLETE INTERNAL SHELL */}
      <group name="hair-base-foundations">
        {/* Top Base Crown Cap */}
        <VoxelBlock
          position={[0, 0.258, -0.01]}
          size={[0.524, 0.038, 0.524]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        {/* Full Back Shell Base */}
        <VoxelBlock
          position={[0, 0.08, -0.260]}
          size={[0.522, 0.36, 0.032]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        {/* Upper Side Cap Bases */}
        <VoxelBlock
          position={[0.260, 0.14, -0.01]}
          size={[0.032, 0.24, 0.518]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.260, 0.14, -0.01]}
          size={[0.032, 0.24, 0.518]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        {/* Volumetric Corner & Back-Mane Fillers */}
        <VoxelBlock
          position={[0.22, 0.18, 0.18]}
          size={[0.075, 0.15, 0.075]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.22, 0.18, 0.18]}
          size={[0.075, 0.15, 0.075]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.22, 0.16, -0.20]}
          size={[0.075, 0.22, 0.075]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.22, 0.16, -0.20]}
          size={[0.075, 0.22, 0.075]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0, 0.272, -0.02]}
          size={[0.48, 0.035, 0.48]}
          color={shadowCol}
          texture={hairTexture}
        />
      </group>

      {/* 2. FOREHEAD SWEPT BANGS (Sem tocar nas sobrancelhas: ends y >= 0.12) */}
      <group name="hair-forehead-swept">
        {/* Main Swept Fringe (Right to Left flow) */}
        <VoxelBlock
          position={[-0.04, 0.20, 0.262]}
          size={[0.085, 0.095, 0.034]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.055, 0.16, 0.274]}
          size={[0.075, 0.08, 0.030]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.07, 0.122, 0.282]}
          size={[0.06, 0.055, 0.025]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.075, 0.145, 0.288]}
          size={[0.056, 0.056]}
          direction={[-0.20, -0.94, 0.28]}
          outward={[-0.16, 0.24, 0.96]}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
        />

        {/* Right Swept Lock */}
        <VoxelBlock
          position={[0.06, 0.205, 0.260]}
          size={[0.08, 0.09, 0.034]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.075, 0.165, 0.272]}
          size={[0.068, 0.075, 0.030]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.09, 0.128, 0.280]}
          size={[0.052, 0.052, 0.024]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.095, 0.146, 0.286]}
          size={[0.052, 0.056]}
          direction={[0.20, -0.94, 0.28]}
          outward={[0.16, 0.24, 0.96]}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
        />

        {/* Framing Temple Locks */}
        <VoxelBlock
          position={[-0.16, 0.18, 0.258]}
          size={[0.08, 0.12, 0.032]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.175, 0.13, 0.270]}
          size={[0.065, 0.085, 0.028]}
          color={baseCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.178, 0.146, 0.280]}
          size={[0.058, 0.062]}
          direction={[-0.22, -0.92, 0.30]}
          outward={[-0.36, 0.20, 0.91]}
          color={brightCol}
          texture={cardTexture}
          alphaType="tapered"
        />
        <HairCard
          position={[-0.200, 0.125, 0.258]}
          size={[0.056, 0.082]}
          direction={[-0.22, -0.94, 0.26]}
          outward={[-0.56, 0.18, 0.80]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[-0.215, 0.085, 0.244]}
          size={[0.062, 0.092]}
          direction={[-0.22, -0.94, 0.24]}
          outward={[-0.64, 0.16, 0.75]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />

        <VoxelBlock
          position={[0.16, 0.18, 0.258]}
          size={[0.08, 0.12, 0.032]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.175, 0.13, 0.270]}
          size={[0.065, 0.085, 0.028]}
          color={baseCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.178, 0.146, 0.280]}
          size={[0.058, 0.062]}
          direction={[0.22, -0.92, 0.30]}
          outward={[0.36, 0.20, 0.91]}
          color={brightCol}
          texture={cardTexture}
          alphaType="tapered"
        />
        <HairCard
          position={[0.200, 0.125, 0.258]}
          size={[0.056, 0.082]}
          direction={[0.22, -0.94, 0.26]}
          outward={[0.56, 0.18, 0.80]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[0.215, 0.085, 0.244]}
          size={[0.062, 0.092]}
          direction={[0.22, -0.94, 0.24]}
          outward={[0.64, 0.16, 0.75]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
      </group>

      {/* 3. SIDES: OVER-EAR DRAPES & LONG FRONT CHEST TENDRILS (y down to -0.48) */}
      <group name="hair-sides-chest-tendrils">
        {/* Left Side (x > 0) */}
        <VoxelBlock
          position={[0.268, 0.14, 0.08]}
          size={[0.038, 0.18, 0.22]}
          color={shadowCol}
          texture={hairTexture}
        />
        {/* Over-ear drape lock */}
        <VoxelBlock
          position={[0.278, 0.035, -0.015]}
          size={[0.042, 0.15, 0.14]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.286, 0.01, -0.02]}
          size={[0.028, 0.10, 0.09]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.29, -0.035, -0.015]}
          size={[0.052, 0.082]}
          direction={[0.16, -0.98, 0]}
          outward={[0.16, 0.10, 0.98]}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[0.298, -0.025, -0.015]}
          size={[0.105, 0.110]}
          direction={[0.14, -0.98, 0.04]}
          outward={[0.98, 0.12, 0]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        {/* Front tendril upper segment (y = -0.08) */}
        <VoxelBlock
          position={[0.268, -0.08, 0.10]}
          size={[0.034, 0.15, 0.085]}
          color={baseCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.284, -0.130, 0.09]}
          size={[0.072, 0.112]}
          direction={[0.10, -0.98, 0.12]}
          outward={[0.95, 0.10, 0.28]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        {/* Front tendril mid segment (y = -0.22) */}
        <VoxelBlock
          position={[0.264, -0.21, 0.08]}
          size={[0.032, 0.14, 0.075]}
          color={shadowCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.278, -0.245, 0.08]}
          size={[0.074, 0.115]}
          direction={[0.08, -0.98, 0.10]}
          outward={[0.96, 0.10, 0.24]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        {/* Front tendril chest segment (y = -0.34) */}
        <VoxelBlock
          position={[0.260, -0.33, 0.07]}
          size={[0.028, 0.13, 0.065]}
          color={baseCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.274, -0.365, 0.07]}
          size={[0.068, 0.115]}
          direction={[0.06, -0.98, 0.10]}
          outward={[0.96, 0.10, 0.22]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        {/* Front tendril bottom tip (y = -0.44) */}
        <VoxelBlock
          position={[0.258, -0.43, 0.06]}
          size={[0.024, 0.10, 0.055]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.258, -0.495, 0.06]}
          size={[0.052, 0.108]}
          direction={[0.08, -0.98, 0.12]}
          outward={[0.28, 0.12, 0.95]}
          color={brightCol}
          texture={cardTexture}
          alphaType="tapered"
        />
        <HairCard
          position={[0.268, -0.485, 0.06]}
          size={[0.064, 0.108]}
          direction={[0.06, -0.98, 0.10]}
          outward={[0.96, 0.10, 0.22]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
        />

        {/* Right Side (x < 0) */}
        <VoxelBlock
          position={[-0.268, 0.14, 0.08]}
          size={[0.038, 0.18, 0.22]}
          color={shadowCol}
          texture={hairTexture}
        />
        {/* Over-ear drape lock */}
        <VoxelBlock
          position={[-0.278, 0.035, -0.015]}
          size={[0.042, 0.15, 0.14]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.286, 0.01, -0.02]}
          size={[0.028, 0.10, 0.09]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.29, -0.035, -0.015]}
          size={[0.052, 0.082]}
          direction={[-0.16, -0.98, 0]}
          outward={[-0.16, 0.10, 0.98]}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[-0.298, -0.025, -0.015]}
          size={[0.105, 0.110]}
          direction={[-0.14, -0.98, 0.04]}
          outward={[-0.98, 0.12, 0]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        {/* Front tendril upper segment */}
        <VoxelBlock
          position={[-0.268, -0.08, 0.10]}
          size={[0.034, 0.15, 0.085]}
          color={baseCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.284, -0.130, 0.09]}
          size={[0.072, 0.112]}
          direction={[-0.10, -0.98, 0.12]}
          outward={[-0.95, 0.10, 0.28]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        {/* Front tendril mid segment */}
        <VoxelBlock
          position={[-0.264, -0.21, 0.08]}
          size={[0.032, 0.14, 0.075]}
          color={shadowCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.278, -0.245, 0.08]}
          size={[0.074, 0.115]}
          direction={[-0.08, -0.98, 0.10]}
          outward={[-0.96, 0.10, 0.24]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        {/* Front tendril chest segment */}
        <VoxelBlock
          position={[-0.260, -0.33, 0.07]}
          size={[0.028, 0.13, 0.065]}
          color={baseCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.274, -0.365, 0.07]}
          size={[0.068, 0.115]}
          direction={[-0.06, -0.98, 0.10]}
          outward={[-0.96, 0.10, 0.22]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        {/* Front tendril bottom tip */}
        <VoxelBlock
          position={[-0.258, -0.43, 0.06]}
          size={[0.024, 0.10, 0.055]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.258, -0.495, 0.06]}
          size={[0.052, 0.108]}
          direction={[-0.08, -0.98, 0.12]}
          outward={[-0.28, 0.12, 0.95]}
          color={brightCol}
          texture={cardTexture}
          alphaType="tapered"
        />
        <HairCard
          position={[-0.268, -0.485, 0.06]}
          size={[0.064, 0.108]}
          direction={[-0.06, -0.98, 0.10]}
          outward={[-0.96, 0.10, 0.22]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        {/* Full coverage behind ears and rear-sides */}
        <BehindEarWrapLocks
          baseCol={baseCol}
          shadowCol={shadowCol}
          deepShadowCol={deepShadowCol}
          highlightCol={highlightCol}
          hairTexture={hairTexture}
          cardTexture={cardTexture}
          length="very_long"
        />
      </group>

      {/* 4. CROWN & TOP NOBLE VOLUME */}
      <group name="hair-crown-top-very-long">
        <VoxelBlock
          position={[0, 0.31, 0.02]}
          size={[0.24, 0.10, 0.30]}
          rotation={[0.05, 0, 0]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.09, 0.335, 0.03]}
          size={[0.13, 0.08, 0.18]}
          rotation={[0.06, 0.05, 0.06]}
          color={highlightCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.09, 0.335, 0.03]}
          size={[0.13, 0.08, 0.18]}
          rotation={[0.06, -0.05, -0.06]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.0, 0.362, 0.05]}
          size={[0.084, 0.096]}
          direction={[0, 0.65, -0.76]}
          outward={[0, 0.76, 0.65]}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
          pointUp
        />
        <HairCard
          position={[-0.10, 0.358, 0.04]}
          size={[0.076, 0.090]}
          direction={[-0.58, 0.62, -0.52]}
          outward={[-0.45, 0.82, 0.34]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
          pointUp
        />
        <HairCard
          position={[0.10, 0.358, 0.04]}
          size={[0.076, 0.090]}
          direction={[0.58, 0.62, -0.52]}
          outward={[0.45, 0.82, 0.34]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
          pointUp
        />
        <HairCard
          position={[0.0, 0.360, -0.05]}
          size={[0.098, 0.092]}
          direction={[0, -0.45, -0.89]}
          outward={[0, 0.89, -0.45]}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
      </group>

      {/* 5. BACK & EPIC WAIST-LENGTH CASCADING MANE (y down to -0.72) */}
      <group name="hair-back-waist-mane" ref={hairBackFlowRef}>
        {/* Tier 1: Upper Back (y = 0.14 to 0.24) */}
        <VoxelBlock
          position={[-0.14, 0.19, -0.276]}
          size={[0.16, 0.13, 0.048]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.0, 0.20, -0.282]}
          size={[0.18, 0.135, 0.054]}
          color={highlightCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.14, 0.19, -0.276]}
          size={[0.16, 0.13, 0.048]}
          color={baseCol}
          texture={hairTexture}
        />

        {/* Tier 2: Mid Skull Back (y = 0.02 to 0.14) */}
        <VoxelBlock
          position={[-0.15, 0.08, -0.280]}
          size={[0.16, 0.135, 0.050]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.0, 0.075, -0.288]}
          size={[0.19, 0.140, 0.056]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.15, 0.08, -0.280]}
          size={[0.16, 0.135, 0.050]}
          color={shadowCol}
          texture={hairTexture}
        />
        {/* Upper-Back Continuous Bridge Cards (y = 0.11) */}
        <HairCard position={[-0.125, 0.110, -0.296]} size={[0.095, 0.135]} direction={[-0.12, -0.94, -0.30]} outward={[-0.22, 0.16, -0.96]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.0, 0.115, -0.302]} size={[0.118, 0.142]} direction={[0, -0.94, -0.34]} outward={[0, 0.18, -0.98]} color={brightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.125, 0.110, -0.296]} size={[0.095, 0.135]} direction={[0.12, -0.94, -0.30]} outward={[0.22, 0.16, -0.96]} color={highlightCol} texture={cardTexture} alphaType="feathered" />

        {/* Tier 3: Neck / Nape (y = -0.10 to 0.02) */}
        <VoxelBlock
          position={[-0.16, -0.06, -0.276]}
          size={[0.14, 0.145, 0.046]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.0, -0.07, -0.284]}
          size={[0.19, 0.155, 0.052]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.16, -0.06, -0.276]}
          size={[0.14, 0.145, 0.046]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        {/* Nape Continuous Bridge Cards (y = -0.04) */}
        <HairCard position={[-0.120, -0.040, -0.294]} size={[0.096, 0.138]} direction={[-0.12, -0.94, -0.30]} outward={[-0.22, 0.16, -0.96]} color={baseCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.0, -0.045, -0.300]} size={[0.118, 0.145]} direction={[0, -0.94, -0.34]} outward={[0, 0.16, -0.98]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.120, -0.040, -0.294]} size={[0.096, 0.138]} direction={[0.12, -0.94, -0.30]} outward={[0.22, 0.16, -0.96]} color={baseCol} texture={cardTexture} alphaType="feathered" />

        {/* Tier 4: Shoulder Blade Flow (y = -0.24 to -0.10) */}
        <VoxelBlock
          position={[-0.16, -0.19, -0.272]}
          size={[0.13, 0.15, 0.044]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.0, -0.20, -0.280]}
          size={[0.18, 0.16, 0.048]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.16, -0.19, -0.272]}
          size={[0.13, 0.15, 0.044]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        {/* Shoulder-Blade Continuous Bridge Cards (y = -0.19) */}
        <HairCard position={[-0.115, -0.190, -0.290]} size={[0.096, 0.142]} direction={[-0.12, -0.94, -0.30]} outward={[-0.22, 0.16, -0.96]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.0, -0.195, -0.296]} size={[0.116, 0.150]} direction={[0, -0.94, -0.34]} outward={[0, 0.16, -0.98]} color={brightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.115, -0.190, -0.290]} size={[0.096, 0.142]} direction={[0.12, -0.94, -0.30]} outward={[0.22, 0.16, -0.96]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[-0.184, -0.240, -0.238]} size={[0.088, 0.145]} direction={[-0.16, -0.94, -0.28]} outward={[-0.84, 0.14, -0.52]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.184, -0.240, -0.238]} size={[0.088, 0.145]} direction={[0.16, -0.94, -0.28]} outward={[0.84, 0.14, -0.52]} color={highlightCol} texture={cardTexture} alphaType="feathered" />

        {/* Tier 5: Mid Back Flow (y = -0.38 to -0.24) */}
        <VoxelBlock
          position={[-0.14, -0.33, -0.268]}
          size={[0.12, 0.15, 0.042]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.0, -0.34, -0.276]}
          size={[0.17, 0.16, 0.046]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.14, -0.33, -0.268]}
          size={[0.12, 0.15, 0.042]}
          color={shadowCol}
          texture={hairTexture}
        />
        {/* Mid-Back Strand Cards */}
        <HairCard
          position={[-0.105, -0.345, -0.286]}
          size={[0.095, 0.145]}
          direction={[-0.12, -0.94, -0.30]}
          outward={[-0.22, 0.16, -0.96]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        <HairCard
          position={[0.0, -0.355, -0.292]}
          size={[0.115, 0.155]}
          direction={[0, -0.94, -0.34]}
          outward={[0, 0.16, -0.98]}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[0.105, -0.345, -0.286]}
          size={[0.095, 0.145]}
          direction={[0.12, -0.94, -0.30]}
          outward={[0.22, 0.16, -0.96]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />

        {/* Tier 6: Lower Back Flow (y = -0.52 to -0.38) */}
        <VoxelBlock
          position={[-0.12, -0.47, -0.264]}
          size={[0.11, 0.15, 0.038]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.0, -0.48, -0.272]}
          size={[0.16, 0.16, 0.044]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.12, -0.47, -0.264]}
          size={[0.11, 0.15, 0.038]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        {/* Lower-Back Strand Cards */}
        <HairCard
          position={[-0.095, -0.515, -0.282]}
          size={[0.088, 0.145]}
          direction={[-0.12, -0.94, -0.30]}
          outward={[-0.22, 0.16, -0.96]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[0.0, -0.525, -0.288]}
          size={[0.105, 0.150]}
          direction={[0, -0.94, -0.34]}
          outward={[0, 0.16, -0.98]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        <HairCard
          position={[0.095, -0.515, -0.282]}
          size={[0.088, 0.145]}
          direction={[0.12, -0.94, -0.30]}
          outward={[0.22, 0.16, -0.96]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />

        {/* Tier 7: Cascading Waist Tips (y = -0.66 to -0.52) */}
        <VoxelBlock
          position={[-0.09, -0.60, -0.260]}
          size={[0.09, 0.14, 0.034]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.0, -0.62, -0.268]}
          size={[0.13, 0.15, 0.040]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.09, -0.60, -0.260]}
          size={[0.09, 0.14, 0.034]}
          color={shadowCol}
          texture={hairTexture}
        />
        {/* Pre-Tip Waist Continuous Bridge Cards (y = -0.615) */}
        <HairCard position={[-0.088, -0.615, -0.278]} size={[0.090, 0.138]} direction={[-0.10, -0.94, -0.32]} outward={[-0.18, 0.16, -0.97]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.0, -0.625, -0.284]} size={[0.108, 0.148]} direction={[0, -0.94, -0.34]} outward={[0, 0.16, -0.98]} color={brightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.088, -0.615, -0.278]} size={[0.090, 0.138]} direction={[0.10, -0.94, -0.32]} outward={[0.18, 0.16, -0.97]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[-0.158, -0.585, -0.242]} size={[0.084, 0.140]} direction={[-0.16, -0.94, -0.28]} outward={[-0.84, 0.14, -0.52]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.158, -0.585, -0.242]} size={[0.084, 0.140]} direction={[0.16, -0.94, -0.28]} outward={[0.84, 0.14, -0.52]} color={highlightCol} texture={cardTexture} alphaType="feathered" />

        {/* Waist Length Cascading Hair Cards (5 columns + rear-side edge wraps) */}
        <HairCard
          position={[0.0, -0.715, -0.272]}
          size={[0.110, 0.155]}
          direction={[0, -0.93, -0.36]}
          outward={[0, 0.16, -0.98]}
          color={brightCol}
          texture={cardTexture}
          alphaType="tapered"
        />
        <HairCard
          position={[-0.068, -0.695, -0.266]}
          size={[0.092, 0.142]}
          direction={[-0.10, -0.94, -0.32]}
          outward={[-0.18, 0.16, -0.97]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[0.068, -0.695, -0.266]}
          size={[0.092, 0.142]}
          direction={[0.10, -0.94, -0.32]}
          outward={[0.18, 0.16, -0.97]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[-0.132, -0.665, -0.256]}
          size={[0.080, 0.132]}
          direction={[-0.16, -0.93, -0.32]}
          outward={[-0.42, 0.16, -0.89]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        <HairCard
          position={[0.132, -0.665, -0.256]}
          size={[0.080, 0.132]}
          direction={[0.16, -0.93, -0.32]}
          outward={[0.42, 0.16, -0.89]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        <HairCard
          position={[-0.178, -0.455, -0.228]}
          size={[0.086, 0.145]}
          direction={[-0.16, -0.94, -0.28]}
          outward={[-0.84, 0.14, -0.52]}
          color={baseCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        <HairCard
          position={[0.178, -0.455, -0.228]}
          size={[0.086, 0.145]}
          direction={[0.16, -0.94, -0.28]}
          outward={[0.84, 0.14, -0.52]}
          color={baseCol}
          texture={cardTexture}
          alphaType="wisps"
        />
      </group>
    </group>
  );
};
