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
 * LongDetailedVoxelHair (Cabelo Comprido Ultra-Detalhado)
 *
 * Characteristics:
 * 1. 1-block/pixel stepped layers, flowing shoulder-length mane.
 * 2. Forehead bangs parted at center, ending at y = 0.11 to 0.13 (well above eyebrows at y ≈ 0.07).
 * 3. Sides drape over the ears and cascade past the jaw over the shoulders (y down to -0.32).
 * 4. 100% skull coverage, cascading layered back tresses falling down to y = -0.42.
 * 5. Volumetric 3D cubic boxes + layered hair cards at tips and flowing tendrils.
 */
export const LongDetailedVoxelHair: React.FC<BaseVoxelHairProps> = ({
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
    <group name="long-detailed-voxel-hair" scale={[widthScale, lengthScale, widthScale]}>
      {/* 1. SOLID SKULL BASE CAP & FULL INTERNAL SHELL */}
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
        {/* Volumetric Corner & Under-Mane Fillers */}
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
          size={[0.075, 0.20, 0.075]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.22, 0.16, -0.20]}
          size={[0.075, 0.20, 0.075]}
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

      {/* 2. FOREHEAD CURTAIN BANGS (Sem tocar nas sobrancelhas: ends y >= 0.11) */}
      <group name="hair-forehead-curtain">
        {/* Left Parted Bang Lock Tier 1 */}
        <VoxelBlock
          position={[-0.05, 0.20, 0.262]}
          size={[0.075, 0.10, 0.034]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.065, 0.16, 0.274]}
          size={[0.065, 0.08, 0.030]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.08, 0.12, 0.282]}
          size={[0.052, 0.055, 0.025]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.085, 0.144, 0.288]}
          size={[0.054, 0.056]}
          direction={[-0.18, -0.94, 0.28]}
          outward={[-0.18, 0.24, 0.95]}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[-0.036, 0.148, 0.286]}
          size={[0.044, 0.058]}
          direction={[-0.12, -0.95, 0.28]}
          outward={[-0.10, 0.24, 0.96]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />

        {/* Right Parted Bang Lock Tier 1 */}
        <VoxelBlock
          position={[0.05, 0.20, 0.262]}
          size={[0.075, 0.10, 0.034]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.065, 0.16, 0.274]}
          size={[0.065, 0.08, 0.030]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.08, 0.12, 0.282]}
          size={[0.052, 0.055, 0.025]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.085, 0.144, 0.288]}
          size={[0.054, 0.056]}
          direction={[0.18, -0.94, 0.28]}
          outward={[0.18, 0.24, 0.95]}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[0.036, 0.148, 0.286]}
          size={[0.044, 0.058]}
          direction={[0.12, -0.95, 0.28]}
          outward={[0.10, 0.24, 0.96]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />

        {/* Outer Temple Framing Locks */}
        <VoxelBlock
          position={[-0.15, 0.18, 0.258]}
          size={[0.082, 0.12, 0.032]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.165, 0.135, 0.270]}
          size={[0.068, 0.085, 0.028]}
          color={baseCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.175, 0.146, 0.280]}
          size={[0.056, 0.062]}
          direction={[-0.22, -0.92, 0.30]}
          outward={[-0.36, 0.20, 0.91]}
          color={brightCol}
          texture={cardTexture}
          alphaType="tapered"
        />
        <HairCard
          position={[-0.200, 0.125, 0.258]}
          size={[0.056, 0.078]}
          direction={[-0.22, -0.94, 0.26]}
          outward={[-0.56, 0.18, 0.80]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[-0.215, 0.090, 0.246]}
          size={[0.058, 0.088]}
          direction={[-0.22, -0.94, 0.24]}
          outward={[-0.64, 0.16, 0.75]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />

        <VoxelBlock
          position={[0.15, 0.18, 0.258]}
          size={[0.082, 0.12, 0.032]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.165, 0.135, 0.270]}
          size={[0.068, 0.085, 0.028]}
          color={baseCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.175, 0.146, 0.280]}
          size={[0.056, 0.062]}
          direction={[0.22, -0.92, 0.30]}
          outward={[0.36, 0.20, 0.91]}
          color={brightCol}
          texture={cardTexture}
          alphaType="tapered"
        />
        <HairCard
          position={[0.200, 0.125, 0.258]}
          size={[0.056, 0.078]}
          direction={[0.22, -0.94, 0.26]}
          outward={[0.56, 0.18, 0.80]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[0.215, 0.090, 0.246]}
          size={[0.058, 0.088]}
          direction={[0.22, -0.94, 0.24]}
          outward={[0.64, 0.16, 0.75]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
      </group>

      {/* 3. SIDES: OVER-EAR DRAPES & FLOWING FRONT SHOULDER TRESSES */}
      <group name="hair-sides-long-flow">
        {/* Left Side (x > 0) */}
        {/* Upper Side Volume */}
        <VoxelBlock
          position={[0.266, 0.14, 0.08]}
          size={[0.038, 0.18, 0.22]}
          color={shadowCol}
          texture={hairTexture}
        />
        {/* Over-ear drape lock: fully covers top and outer ear */}
        <VoxelBlock
          position={[0.276, 0.035, -0.015]}
          size={[0.042, 0.15, 0.14]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.285, 0.01, -0.02]}
          size={[0.028, 0.10, 0.09]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.288, -0.035, -0.015]}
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
        {/* Flowing side tendril past jaw (y = -0.10) */}
        <VoxelBlock
          position={[0.268, -0.08, 0.08]}
          size={[0.034, 0.15, 0.085]}
          color={baseCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.284, -0.145, 0.08]}
          size={[0.072, 0.105]}
          direction={[0.10, -0.98, 0.10]}
          outward={[0.96, 0.10, 0.24]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        {/* Flowing front shoulder lock (y = -0.22) */}
        <VoxelBlock
          position={[0.262, -0.20, 0.06]}
          size={[0.032, 0.14, 0.075]}
          color={shadowCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.280, -0.235, 0.06]}
          size={[0.070, 0.102]}
          direction={[0.08, -0.98, 0.10]}
          outward={[0.96, 0.10, 0.22]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <VoxelBlock
          position={[0.268, -0.28, 0.05]}
          size={[0.026, 0.09, 0.065]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.272, -0.335, 0.05]}
          size={[0.050, 0.098]}
          direction={[0.10, -0.98, 0.14]}
          outward={[0.30, 0.12, 0.94]}
          color={brightCol}
          texture={cardTexture}
          alphaType="tapered"
        />
        <HairCard
          position={[0.282, -0.325, 0.05]}
          size={[0.068, 0.102]}
          direction={[0.08, -0.98, 0.10]}
          outward={[0.96, 0.10, 0.22]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
        />

        {/* Right Side (x < 0) */}
        {/* Upper Side Volume */}
        <VoxelBlock
          position={[-0.266, 0.14, 0.08]}
          size={[0.038, 0.18, 0.22]}
          color={shadowCol}
          texture={hairTexture}
        />
        {/* Over-ear drape lock */}
        <VoxelBlock
          position={[-0.276, 0.035, -0.015]}
          size={[0.042, 0.15, 0.14]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.285, 0.01, -0.02]}
          size={[0.028, 0.10, 0.09]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.288, -0.035, -0.015]}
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
        {/* Flowing side tendril past jaw */}
        <VoxelBlock
          position={[-0.268, -0.08, 0.08]}
          size={[0.034, 0.15, 0.085]}
          color={baseCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.284, -0.145, 0.08]}
          size={[0.072, 0.105]}
          direction={[-0.10, -0.98, 0.10]}
          outward={[-0.96, 0.10, 0.24]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        {/* Flowing front shoulder lock */}
        <VoxelBlock
          position={[-0.262, -0.20, 0.06]}
          size={[0.032, 0.14, 0.075]}
          color={shadowCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.280, -0.235, 0.06]}
          size={[0.070, 0.102]}
          direction={[-0.08, -0.98, 0.10]}
          outward={[-0.96, 0.10, 0.22]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <VoxelBlock
          position={[-0.268, -0.28, 0.05]}
          size={[0.026, 0.09, 0.065]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.272, -0.335, 0.05]}
          size={[0.050, 0.098]}
          direction={[-0.10, -0.98, 0.14]}
          outward={[-0.30, 0.12, 0.94]}
          color={brightCol}
          texture={cardTexture}
          alphaType="tapered"
        />
        <HairCard
          position={[-0.282, -0.325, 0.05]}
          size={[0.068, 0.102]}
          direction={[-0.08, -0.98, 0.10]}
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
          length="long"
        />
      </group>

      {/* 4. CROWN & TOP FLOWING VOLUME */}
      <group name="hair-crown-top-long">
        <VoxelBlock
          position={[0, 0.305, 0.02]}
          size={[0.22, 0.095, 0.28]}
          rotation={[0.06, 0, 0]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.08, 0.33, 0.04]}
          size={[0.12, 0.075, 0.16]}
          rotation={[0.08, 0.06, 0.08]}
          color={highlightCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.08, 0.33, 0.04]}
          size={[0.12, 0.075, 0.16]}
          rotation={[0.08, -0.06, -0.08]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.0, 0.358, 0.06]}
          size={[0.082, 0.092]}
          direction={[0, 0.65, -0.76]}
          outward={[0, 0.76, 0.65]}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
          pointUp
        />
        <HairCard
          position={[-0.09, 0.352, 0.05]}
          size={[0.074, 0.088]}
          direction={[-0.58, 0.62, -0.52]}
          outward={[-0.45, 0.82, 0.34]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
          pointUp
        />
        <HairCard
          position={[0.09, 0.352, 0.05]}
          size={[0.074, 0.088]}
          direction={[0.58, 0.62, -0.52]}
          outward={[0.45, 0.82, 0.34]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
          pointUp
        />
        <HairCard
          position={[0.0, 0.355, -0.04]}
          size={[0.096, 0.090]}
          direction={[0, -0.45, -0.89]}
          outward={[0, 0.89, -0.45]}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
      </group>

      {/* 5. BACK & CASCADING SHOULDER-LENGTH TRESSES (y down to -0.42) */}
      <group name="hair-back-cascading-long" ref={hairBackFlowRef}>
        {/* Upper Back Tier (y = 0.14 to 0.24) */}
        <VoxelBlock
          position={[-0.14, 0.19, -0.274]}
          size={[0.15, 0.13, 0.046]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.0, 0.20, -0.280]}
          size={[0.16, 0.135, 0.052]}
          color={highlightCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.14, 0.19, -0.274]}
          size={[0.15, 0.13, 0.046]}
          color={baseCol}
          texture={hairTexture}
        />

        {/* Mid Back Tier (y = 0.02 to 0.14) */}
        <VoxelBlock
          position={[-0.15, 0.075, -0.278]}
          size={[0.15, 0.135, 0.048]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.0, 0.07, -0.286]}
          size={[0.18, 0.140, 0.054]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.15, 0.075, -0.278]}
          size={[0.15, 0.135, 0.048]}
          color={shadowCol}
          texture={hairTexture}
        />
        {/* Upper-Back Continuous Bridge Cards (y = 0.13) */}
        <HairCard position={[-0.120, 0.130, -0.294]} size={[0.092, 0.125]} direction={[-0.14, -0.94, -0.30]} outward={[-0.22, 0.16, -0.96]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.0, 0.135, -0.300]} size={[0.110, 0.132]} direction={[0, -0.94, -0.34]} outward={[0, 0.18, -0.98]} color={brightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.120, 0.130, -0.294]} size={[0.092, 0.125]} direction={[0.14, -0.94, -0.30]} outward={[0.22, 0.16, -0.96]} color={highlightCol} texture={cardTexture} alphaType="feathered" />

        {/* Lower Nape Tier (y = -0.10 to 0.02) */}
        <VoxelBlock
          position={[-0.16, -0.06, -0.274]}
          size={[0.13, 0.145, 0.044]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.0, -0.07, -0.282]}
          size={[0.18, 0.155, 0.050]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.16, -0.06, -0.274]}
          size={[0.13, 0.145, 0.044]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        {/* Nape Continuous Bridge Cards (y = -0.03) */}
        <HairCard position={[-0.115, -0.030, -0.292]} size={[0.092, 0.125]} direction={[-0.14, -0.94, -0.30]} outward={[-0.22, 0.16, -0.96]} color={baseCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.0, -0.035, -0.298]} size={[0.108, 0.132]} direction={[0, -0.94, -0.34]} outward={[0, 0.16, -0.98]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.115, -0.030, -0.292]} size={[0.092, 0.125]} direction={[0.14, -0.94, -0.30]} outward={[0.22, 0.16, -0.96]} color={baseCol} texture={cardTexture} alphaType="feathered" />

        {/* Flowing Shoulder Mantle Tier (y = -0.22 to -0.10) */}
        <VoxelBlock
          position={[-0.15, -0.18, -0.270]}
          size={[0.12, 0.14, 0.042]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.0, -0.19, -0.278]}
          size={[0.17, 0.15, 0.046]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.15, -0.18, -0.270]}
          size={[0.12, 0.14, 0.042]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        {/* Mid-Back Cascading Strand Cards */}
        <HairCard
          position={[-0.10, -0.175, -0.292]}
          size={[0.088, 0.118]}
          direction={[-0.14, -0.94, -0.30]}
          outward={[-0.22, 0.16, -0.96]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        <HairCard
          position={[0.0, -0.185, -0.296]}
          size={[0.102, 0.125]}
          direction={[0, -0.94, -0.34]}
          outward={[0, 0.16, -0.98]}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[0.10, -0.175, -0.292]}
          size={[0.088, 0.118]}
          direction={[0.14, -0.94, -0.30]}
          outward={[0.22, 0.16, -0.96]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />

        {/* Long Shoulder-Length Tips (y = -0.34 to -0.22) */}
        <VoxelBlock
          position={[-0.13, -0.30, -0.266]}
          size={[0.10, 0.13, 0.038]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.0, -0.32, -0.274]}
          size={[0.15, 0.14, 0.042]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.13, -0.30, -0.266]}
          size={[0.10, 0.13, 0.038]}
          color={shadowCol}
          texture={hairTexture}
        />
        {/* Pre-Tip Continuous Bridge Cards (y = -0.285) */}
        <HairCard position={[-0.090, -0.285, -0.286]} size={[0.088, 0.118]} direction={[-0.12, -0.93, -0.34]} outward={[-0.20, 0.16, -0.96]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.0, -0.295, -0.292]} size={[0.104, 0.126]} direction={[0, -0.93, -0.36]} outward={[0, 0.18, -0.98]} color={brightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.090, -0.285, -0.286]} size={[0.088, 0.118]} direction={[0.12, -0.93, -0.34]} outward={[0.20, 0.16, -0.96]} color={highlightCol} texture={cardTexture} alphaType="feathered" />

        {/* Hair Cards at Shoulder Tips (5 columns + side profile wraps) */}
        <HairCard
          position={[0.0, -0.395, -0.278]}
          size={[0.104, 0.125]}
          direction={[0, -0.92, -0.38]}
          outward={[0, 0.18, -0.98]}
          color={brightCol}
          texture={cardTexture}
          alphaType="tapered"
        />
        <HairCard
          position={[-0.078, -0.382, -0.274]}
          size={[0.088, 0.112]}
          direction={[-0.12, -0.93, -0.34]}
          outward={[-0.20, 0.16, -0.96]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[0.078, -0.382, -0.274]}
          size={[0.088, 0.112]}
          direction={[0.12, -0.93, -0.34]}
          outward={[0.20, 0.16, -0.96]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[-0.155, -0.355, -0.262]}
          size={[0.080, 0.105]}
          direction={[-0.18, -0.92, -0.34]}
          outward={[-0.45, 0.16, -0.88]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        <HairCard
          position={[0.155, -0.355, -0.262]}
          size={[0.080, 0.105]}
          direction={[0.18, -0.92, -0.34]}
          outward={[0.45, 0.16, -0.88]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        <HairCard
          position={[-0.195, -0.250, -0.228]}
          size={[0.085, 0.120]}
          direction={[-0.18, -0.94, -0.28]}
          outward={[-0.84, 0.14, -0.52]}
          color={baseCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        <HairCard
          position={[0.195, -0.250, -0.228]}
          size={[0.085, 0.120]}
          direction={[0.18, -0.94, -0.28]}
          outward={[0.84, 0.14, -0.52]}
          color={baseCol}
          texture={cardTexture}
          alphaType="wisps"
        />
      </group>
    </group>
  );
};
