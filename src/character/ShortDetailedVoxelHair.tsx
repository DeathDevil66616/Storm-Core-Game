import React, { useMemo } from 'react';
import * as THREE from 'three';
import {
  BaseVoxelHairProps,
  adjustColorBrightness,
  getHairCardStrandTexture,
  VoxelBlock,
  HairCard,
  BehindEarWrapLocks,
  ScalpFlushColoration,
} from './VoxelHairCommons';

/**
 * ShortDetailedVoxelHair (Cabelo Curto Ultra-Detalhado)
 *
 * Characteristics:
 * 1. 1-block/pixel stepped layers, textured spiky crop.
 * 2. Forehead bangs end at y = 0.12 to 0.14 (clearly well above eyebrows at y ≈ 0.07).
 * 3. Scalp flush coloration layer rente à cabeça on the sides and nape.
 * 4. 100% skull coverage at top and back, clean sculpted tight nape.
 * 5. Volumetric 3D cubic boxes + feathered hair cards on spiky tips and wisps.
 */
export const ShortDetailedVoxelHair: React.FC<BaseVoxelHairProps> = ({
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
    <group name="short-detailed-voxel-hair" scale={[widthScale, lengthScale, widthScale]}>
      {/* 0. SKIN-FLUSH SCALP COLORATION (rente à cabeça em regiões curtas) */}
      <ScalpFlushColoration
        baseCol={baseCol}
        shadowCol={shadowCol}
        deepShadowCol={deepShadowCol}
        hairTexture={hairTexture}
        shortSides={true}
        shortNape={true}
      />

      {/* 1. SOLID SKULL BASE CAP (Flush fade-ready upper shell) */}
      <group name="hair-base-foundations">
        {/* Top Base Crown Cap */}
        <VoxelBlock
          position={[0, 0.270, -0.008]}
          size={[0.502, 0.044, 0.510]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        {/* Upper Occipital Back Shell (leaving lower nape exposed for lighter flush fade) */}
        <VoxelBlock
          position={[0, 0.198, -0.260]}
          size={[0.500, 0.135, 0.034]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        {/* Tight Upper Temple Rim */}
        <VoxelBlock
          position={[0.253, 0.215, -0.01]}
          size={[0.012, 0.085, 0.492]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.253, 0.215, -0.01]}
          size={[0.012, 0.085, 0.492]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0, 0.285, -0.015]}
          size={[0.47, 0.048, 0.48]}
          color={shadowCol}
          texture={hairTexture}
        />
      </group>

      {/* 2. FOREHEAD SHORT JAGGED CROP (Sem tocar nas sobrancelhas: ends y >= 0.12) */}
      <group name="hair-forehead-crop">
        {/* Center Short Lock Tier 1 */}
        <VoxelBlock
          position={[0.0, 0.212, 0.265]}
          size={[0.105, 0.085, 0.040]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.005, 0.175, 0.278]}
          size={[0.088, 0.070, 0.036]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.01, 0.138, 0.286]}
          size={[0.065, 0.048, 0.030]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.01, 0.140, 0.292]}
          size={[0.052, 0.046]}
          direction={[0.04, -0.94, 0.34]}
          outward={[0, 0.32, 0.95]}
          color={brightCol}
          texture={cardTexture}
          alphaType="fringe"
        />

        {/* Left Short Micro-Fringe */}
        <VoxelBlock
          position={[-0.085, 0.215, 0.263]}
          size={[0.095, 0.080, 0.040]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.095, 0.180, 0.276]}
          size={[0.078, 0.065, 0.036]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.105, 0.142, 0.284]}
          size={[0.060, 0.045, 0.030]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.105, 0.141, 0.290]}
          size={[0.048, 0.044]}
          direction={[-0.12, -0.94, 0.32]}
          outward={[-0.16, 0.28, 0.94]}
          color={brightCol}
          texture={cardTexture}
          alphaType="fringe"
        />

        {/* Right Short Micro-Fringe */}
        <VoxelBlock
          position={[0.085, 0.215, 0.263]}
          size={[0.095, 0.080, 0.040]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.095, 0.180, 0.276]}
          size={[0.078, 0.065, 0.036]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.105, 0.142, 0.284]}
          size={[0.060, 0.045, 0.030]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.105, 0.141, 0.290]}
          size={[0.048, 0.044]}
          direction={[0.12, -0.94, 0.32]}
          outward={[0.16, 0.28, 0.94]}
          color={brightCol}
          texture={cardTexture}
          alphaType="fringe"
        />

        {/* Far-Left Temple Notch */}
        <VoxelBlock
          position={[-0.175, 0.205, 0.258]}
          size={[0.088, 0.090, 0.040]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.185, 0.165, 0.272]}
          size={[0.068, 0.068, 0.035]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.192, 0.130, 0.278]}
          size={[0.052, 0.048, 0.028]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.190, 0.142, 0.284]}
          size={[0.050, 0.048]}
          direction={[-0.22, -0.92, 0.32]}
          outward={[-0.36, 0.22, 0.90]}
          color={brightCol}
          texture={cardTexture}
          alphaType="wisps"
        />

        {/* Far-Right Temple Notch */}
        <VoxelBlock
          position={[0.175, 0.205, 0.258]}
          size={[0.088, 0.090, 0.040]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.185, 0.165, 0.272]}
          size={[0.068, 0.068, 0.035]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.192, 0.130, 0.278]}
          size={[0.052, 0.048, 0.028]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.190, 0.142, 0.284]}
          size={[0.050, 0.048]}
          direction={[0.22, -0.92, 0.32]}
          outward={[0.36, 0.22, 0.90]}
          color={brightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
      </group>

      {/* 3. SIDES WITH STEPPED FADE & OVER-EAR DRAPES */}
      <group name="hair-sides-fade">
        {/* Left Side (x > 0) Upper Temple Fade */}
        <VoxelBlock
          position={[0.256, 0.195, 0.05]}
          size={[0.018, 0.085, 0.31]}
          color={shadowCol}
          texture={hairTexture}
        />
        {/* Right Side (x < 0) Upper Temple Fade */}
        <VoxelBlock
          position={[-0.256, 0.195, 0.05]}
          size={[0.018, 0.085, 0.31]}
          color={shadowCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.262, 0.205, 0.07]}
          size={[0.072, 0.058]}
          direction={[0.10, -0.92, 0.36]}
          outward={[0.96, 0.16, 0.22]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[-0.262, 0.205, 0.07]}
          size={[0.072, 0.058]}
          direction={[-0.10, -0.92, 0.36]}
          outward={[-0.96, 0.16, 0.22]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
      </group>

      {/* 4. CROWN & TOP TEXTURED SPIKY CROP */}
      <group name="hair-crown-top-spikes">
        {/* Lush Full Top Base Volume */}
        <VoxelBlock
          position={[0, 0.302, 0.0]}
          size={[0.41, 0.080, 0.42]}
          color={shadowCol}
          texture={hairTexture}
        />

        {/* Center Fore-Top Spike Cluster */}
        <VoxelBlock
          position={[0.0, 0.322, 0.08]}
          size={[0.16, 0.115, 0.18]}
          rotation={[0.12, 0, 0]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.01, 0.362, 0.10]}
          size={[0.11, 0.085, 0.14]}
          rotation={[0.16, 0.04, 0.06]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.01, 0.392, 0.115]}
          size={[0.082, 0.092]}
          direction={[0.04, 0.90, 0.42]}
          outward={[0, 0.42, 0.90]}
          color={brightCol}
          texture={cardTexture}
          alphaType="wisps"
          pointUp
        />
        <HairCard
          position={[0.01, 0.392, 0.115]}
          size={[0.082, 0.092]}
          direction={[0.04, 0.92, 0.38]}
          outward={[0.96, 0.16, 0.22]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
          pointUp
        />

        {/* Left Crown Spire */}
        <VoxelBlock
          position={[-0.125, 0.320, 0.06]}
          size={[0.135, 0.105, 0.165]}
          rotation={[0.10, 0.08, 0.12]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.145, 0.354, 0.075]}
          size={[0.090, 0.078, 0.115]}
          rotation={[0.14, 0.10, 0.16]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.160, 0.380, 0.085]}
          size={[0.072, 0.085]}
          direction={[-0.36, 0.86, 0.36]}
          outward={[-0.45, 0.42, 0.78]}
          color={brightCol}
          texture={cardTexture}
          alphaType="wisps"
          pointUp
        />
        <HairCard
          position={[-0.160, 0.374, 0.065]}
          size={[0.074, 0.082]}
          direction={[-0.34, 0.88, 0.32]}
          outward={[-0.88, 0.44, 0.16]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
          pointUp
        />

        {/* Right Crown Spire */}
        <VoxelBlock
          position={[0.125, 0.320, 0.06]}
          size={[0.135, 0.105, 0.165]}
          rotation={[0.10, -0.08, -0.12]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.145, 0.354, 0.075]}
          size={[0.090, 0.078, 0.115]}
          rotation={[0.14, -0.10, -0.16]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.160, 0.380, 0.085]}
          size={[0.072, 0.085]}
          direction={[0.36, 0.86, 0.36]}
          outward={[0.45, 0.42, 0.78]}
          color={brightCol}
          texture={cardTexture}
          alphaType="wisps"
          pointUp
        />
        <HairCard
          position={[0.160, 0.374, 0.065]}
          size={[0.074, 0.082]}
          direction={[0.34, 0.88, 0.32]}
          outward={[0.88, 0.44, 0.16]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
          pointUp
        />

        {/* Back-Crown Texture Tufts */}
        <VoxelBlock
          position={[0.0, 0.315, -0.11]}
          size={[0.22, 0.105, 0.19]}
          rotation={[-0.08, 0, 0]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.09, 0.338, -0.12]}
          size={[0.125, 0.082, 0.135]}
          rotation={[-0.10, 0.06, 0.06]}
          color={highlightCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.09, 0.338, -0.12]}
          size={[0.125, 0.082, 0.135]}
          rotation={[-0.10, -0.06, -0.06]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.0, 0.368, -0.125]}
          size={[0.095, 0.090]}
          direction={[0, 0.84, -0.54]}
          outward={[0, 0.54, -0.84]}
          color={brightCol}
          texture={cardTexture}
          alphaType="wisps"
          pointUp
        />
      </group>

      {/* 5. BACK & SCULPTED CLEAN TIGHT NAPE */}
      <group name="hair-back-tight-nape" ref={hairBackFlowRef}>
        {/* Upper Back Tier (y = 0.14 to 0.24) */}
        <VoxelBlock
          position={[-0.12, 0.195, -0.275]}
          size={[0.16, 0.13, 0.054]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.0, 0.205, -0.280]}
          size={[0.18, 0.135, 0.060]}
          color={highlightCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.12, 0.195, -0.275]}
          size={[0.16, 0.12, 0.050]}
          color={baseCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.105, 0.148, -0.286]}
          size={[0.074, 0.068]}
          direction={[-0.14, -0.94, -0.30]}
          outward={[-0.24, 0.18, -0.95]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[0.0, 0.150, -0.290]}
          size={[0.090, 0.072]}
          direction={[0, -0.94, -0.34]}
          outward={[0, 0.18, -0.98]}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[0.105, 0.148, -0.286]}
          size={[0.074, 0.068]}
          direction={[0.14, -0.94, -0.30]}
          outward={[0.24, 0.18, -0.95]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[-0.198, 0.168, -0.236]}
          size={[0.068, 0.060]}
          direction={[-0.20, -0.93, -0.30]}
          outward={[-0.68, 0.16, -0.71]}
          color={baseCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        <HairCard
          position={[0.198, 0.168, -0.236]}
          size={[0.068, 0.060]}
          direction={[0.20, -0.93, -0.30]}
          outward={[0.68, 0.16, -0.71]}
          color={baseCol}
          texture={cardTexture}
          alphaType="wisps"
        />
      </group>
    </group>
  );
};
