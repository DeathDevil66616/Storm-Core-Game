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

export type MasterDetailedVoxelHairProps = BaseVoxelHairProps;

/**
 * MasterDetailedVoxelHair
 *
 * Implements an extremely detailed 3D sculpted anime adventurer hairstyle matching
 * the reference turnaround illustration:
 *
 * 1. 1-block/pixel stepped depth per layer (jagged, volumetric, layered locks).
 * 2. Bangs/franja cover upper forehead without touching the eyebrows.
 * 3. Sides pass over the ears with cascading sideburns.
 * 4. Crown and back of head completely covered with stepped 3D voxel clusters.
 * 5. Integrated hair cards (mechas em card) seamlessly accenting tips and crown.
 */
export const MasterDetailedVoxelHair: React.FC<MasterDetailedVoxelHairProps> = ({
  hairColorHex = '#5c3822',
  hairHighlightHex = '#7c4b2e',
  hairCardLengthScale = 1.0,
  hairCardWidthScale = 1.0,
  hairTexture = null,
  hairBackFlowRef,
}) => {
  // Generate harmonious 5-tier shading palette
  const baseCol = hairColorHex || '#5c3822';
  const highlightCol = hairHighlightHex || adjustColorBrightness(baseCol, 22);
  const brightCol = adjustColorBrightness(highlightCol, 18);
  const shadowCol = useMemo(() => adjustColorBrightness(baseCol, -22), [baseCol]);
  const deepShadowCol = useMemo(() => adjustColorBrightness(baseCol, -40), [baseCol]);

  // Procedural hair card texture for fine strand accents
  const cardTexture = useMemo(
    () => getHairCardStrandTexture(baseCol, highlightCol),
    [baseCol, highlightCol]
  );

  const lengthScale = Math.max(0.7, Math.min(1.4, hairCardLengthScale));
  const widthScale = Math.max(0.7, Math.min(1.4, hairCardWidthScale));

  return (
    <group name="master-detailed-voxel-hair" scale={[widthScale, lengthScale, widthScale]}>
      {/* ========================================================================= */}
      {/* 1. SOLID SKULL BASE CAP & COMPLETE REAR UNDERLAYER                        */}
      {/* ========================================================================= */}
      <group name="hair-base-foundations">
        {/* Top Base Crown Cap */}
        <VoxelBlock
          position={[0, 0.268, -0.01]}
          size={[0.538, 0.044, 0.538]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        {/* Full Back Shell Base (non-intersecting below top cap) */}
        <VoxelBlock
          position={[0, 0.072, -0.264]}
          size={[0.526, 0.345, 0.042]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        {/* Upper Side Cap Bases (clean clearance from top cap and back shell) */}
        <VoxelBlock
          position={[0.264, 0.132, 0.002]}
          size={[0.042, 0.228, 0.484]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.264, 0.132, 0.002]}
          size={[0.042, 0.228, 0.484]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        {/* Volumetric Corner & Bevel Fillers (Preenchimento Denso sem Vazios) */}
        <VoxelBlock
          position={[0.225, 0.185, 0.20]}
          size={[0.088, 0.160, 0.088]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.225, 0.185, 0.20]}
          size={[0.088, 0.160, 0.088]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.225, 0.175, -0.20]}
          size={[0.088, 0.185, 0.088]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.225, 0.175, -0.20]}
          size={[0.088, 0.185, 0.088]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0, 0.296, -0.02]}
          size={[0.492, 0.042, 0.492]}
          color={shadowCol}
          texture={hairTexture}
        />
      </group>

      {/* ========================================================================= */}
      {/* 2. FOREHEAD BANGS / FRANJA (Connected Crown-to-Temples & Brow-Safe >=0.115)*/}
      {/* ========================================================================= */}
      <group name="hair-forehead-bangs">
        {/* Universal Crown-to-Forehead Slope Bridge & Temple Corner Wraps (Zero Gaps!) */}
        <VoxelBlock
          position={[0, 0.258, 0.228]}
          size={[0.464, 0.078, 0.110]}
          rotation={[0.16, 0, 0]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.205, 0.194, 0.244]}
          size={[0.076, 0.145, 0.056]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.205, 0.194, 0.244]}
          size={[0.076, 0.145, 0.056]}
          color={shadowCol}
          texture={hairTexture}
        />

        {/* Center-Left Primary Lock (Stepped 3D relief, bottom at y = 0.119) */}
        <VoxelBlock
          position={[-0.044, 0.204, 0.264]}
          size={[0.118, 0.125, 0.046]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.048, 0.168, 0.278]}
          size={[0.098, 0.088, 0.038]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.052, 0.144, 0.286]}
          size={[0.072, 0.050, 0.032]}
          color={highlightCol}
          texture={hairTexture}
        />
        {/* Center-Left Hair Card Tip (bottom = 0.145 - 0.028 = 0.117) */}
        <HairCard
          position={[-0.048, 0.145, 0.292]}
          size={[0.068, 0.056]}
          direction={[-0.14, -0.96, 0.24]}
          outward={[-0.08, 0.18, 0.98]}
          color={brightCol}
          texture={cardTexture}
          alphaType="fringe"
        />
        <HairCard
          position={[-0.102, 0.146, 0.288]}
          size={[0.062, 0.056]}
          direction={[-0.22, -0.94, 0.24]}
          outward={[-0.18, 0.18, 0.96]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />

        {/* Center-Right Complementary Lock */}
        <VoxelBlock
          position={[0.054, 0.206, 0.263]}
          size={[0.112, 0.122, 0.046]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.058, 0.172, 0.276]}
          size={[0.094, 0.086, 0.038]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.062, 0.146, 0.284]}
          size={[0.068, 0.050, 0.030]}
          color={highlightCol}
          texture={hairTexture}
        />
        {/* Center-Right Hair Card Tip (bottom = 0.145 - 0.028 = 0.117) */}
        <HairCard
          position={[0.058, 0.145, 0.290]}
          size={[0.066, 0.056]}
          direction={[0.14, -0.96, 0.24]}
          outward={[0.08, 0.18, 0.98]}
          color={brightCol}
          texture={cardTexture}
          alphaType="fringe"
        />
        <HairCard
          position={[0.110, 0.146, 0.286]}
          size={[0.062, 0.056]}
          direction={[0.22, -0.94, 0.24]}
          outward={[0.18, 0.18, 0.96]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />

        {/* Far-Left Fringe Lock (Frames left temple down to y = 0.119) */}
        <VoxelBlock
          position={[-0.146, 0.198, 0.261]}
          size={[0.112, 0.128, 0.044]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.154, 0.165, 0.274]}
          size={[0.092, 0.088, 0.036]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.162, 0.144, 0.280]}
          size={[0.070, 0.050, 0.030]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.162, 0.144, 0.286]}
          size={[0.068, 0.058]}
          direction={[-0.24, -0.94, 0.22]}
          outward={[-0.36, 0.18, 0.92]}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
        />

        {/* Far-Right Fringe Lock (Frames right temple down to y = 0.119) */}
        <VoxelBlock
          position={[0.146, 0.198, 0.261]}
          size={[0.112, 0.128, 0.044]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.154, 0.165, 0.274]}
          size={[0.092, 0.088, 0.036]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.162, 0.144, 0.280]}
          size={[0.070, 0.050, 0.030]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.162, 0.144, 0.286]}
          size={[0.068, 0.058]}
          direction={[0.24, -0.94, 0.22]}
          outward={[0.36, 0.18, 0.92]}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
        />

        {/* Central Split Accent Wedge (Upper-to-mid forehead volume bridge) */}
        <VoxelBlock
          position={[0.005, 0.228, 0.278]}
          size={[0.072, 0.086, 0.038]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.005, 0.172, 0.292]}
          size={[0.064, 0.070]}
          direction={[-0.10, -0.97, 0.22]}
          outward={[0, 0.16, 0.98]}
          color={brightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
      </group>

      {/* ========================================================================= */}
      {/* 3. SIDES & SIDEBURNS (Passing OVER the ears, framing the jaw)              */}
      {/* Ears are at x = ±0.258, y = -0.02, z = -0.02                              */}
      {/* ========================================================================= */}
      <group name="hair-sides-over-ears">
        {/* LEFT SIDE (x > 0) */}
        {/* Front Temple Transition */}
        <VoxelBlock
          position={[0.268, 0.13, 0.16]}
          size={[0.048, 0.195, 0.135]}
          color={shadowCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.278, 0.145, 0.168]}
          size={[0.095, 0.125]}
          direction={[0.12, -0.96, 0.24]}
          outward={[0.88, 0.12, 0.45]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        {/* Sideburn in front of ear */}
        <VoxelBlock
          position={[0.272, 0.01, 0.12]}
          size={[0.044, 0.175, 0.105]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.278, -0.055, 0.10]}
          size={[0.036, 0.095, 0.075]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.282, -0.09, 0.095]}
          size={[0.058, 0.088]}
          direction={[0.16, -0.96, 0.22]}
          outward={[0.92, 0.05, 0.38]}
          roll={-0.48}
          color={brightCol}
          texture={cardTexture}
          alphaType="tapered"
        />
        <HairCard
          position={[0.292, -0.075, 0.110]}
          size={[0.074, 0.092]}
          direction={[0.16, -0.96, 0.22]}
          outward={[0.92, 0.05, 0.38]}
          roll={0.52}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />

        {/* OVER-EAR DRAPE LOCK: Covers top and outer body of the ear */}
        <VoxelBlock
          position={[0.278, 0.038, -0.015]}
          size={[0.054, 0.160, 0.155]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.290, 0.012, -0.020]}
          size={[0.036, 0.110, 0.105]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.296, -0.025, -0.015]}
          size={[0.068, 0.096]}
          direction={[0.20, -0.97, -0.06]}
          outward={[1, 0.08, 0]}
          roll={-0.50}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[0.306, -0.025, -0.015]}
          size={[0.105, 0.105]}
          direction={[0.20, -0.97, -0.06]}
          outward={[1, 0.08, 0]}
          roll={0.50}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
        />

        {/* Behind-Ear Lock */}
        <VoxelBlock
          position={[0.270, 0.02, -0.14]}
          size={[0.048, 0.195, 0.135]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.278, -0.05, -0.13]}
          size={[0.036, 0.105, 0.090]}
          color={baseCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.292, -0.065, -0.135]}
          size={[0.088, 0.102]}
          direction={[0.18, -0.95, -0.24]}
          outward={[0.92, 0.05, -0.38]}
          color={brightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        <HairCard
          position={[0.292, -0.065, -0.135]}
          size={[0.076, 0.096]}
          direction={[0.18, -0.95, -0.24]}
          outward={[0.92, 0.05, -0.38]}
          roll={0.52}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        {/* Rear-Lateral 45° Corner Shingles (Left) */}
        <HairCard
          position={[0.232, 0.04, -0.228]}
          size={[0.090, 0.115]}
          direction={[0.22, -0.93, -0.28]}
          outward={[0.70, 0.10, -0.70]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[0.224, -0.06, -0.222]}
          size={[0.082, 0.105]}
          direction={[0.22, -0.93, -0.28]}
          outward={[0.70, 0.10, -0.70]}
          roll={-0.48}
          color={brightCol}
          texture={cardTexture}
          alphaType="tapered"
        />

        {/* RIGHT SIDE (x < 0) */}
        {/* Front Temple Transition */}
        <VoxelBlock
          position={[-0.268, 0.13, 0.16]}
          size={[0.048, 0.195, 0.135]}
          color={shadowCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.278, 0.145, 0.168]}
          size={[0.095, 0.125]}
          direction={[-0.12, -0.96, 0.24]}
          outward={[-0.88, 0.12, 0.45]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        {/* Sideburn in front of ear */}
        <VoxelBlock
          position={[-0.272, 0.01, 0.12]}
          size={[0.044, 0.175, 0.105]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.278, -0.055, 0.10]}
          size={[0.036, 0.095, 0.075]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.282, -0.09, 0.095]}
          size={[0.058, 0.088]}
          direction={[-0.16, -0.96, 0.22]}
          outward={[-0.92, 0.05, 0.38]}
          roll={0.48}
          color={brightCol}
          texture={cardTexture}
          alphaType="tapered"
        />
        <HairCard
          position={[-0.292, -0.075, 0.110]}
          size={[0.074, 0.092]}
          direction={[-0.16, -0.96, 0.22]}
          outward={[-0.92, 0.05, 0.38]}
          roll={-0.52}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />

        {/* OVER-EAR DRAPE LOCK: Covers top and outer body of the right ear */}
        <VoxelBlock
          position={[-0.278, 0.038, -0.015]}
          size={[0.054, 0.160, 0.155]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.290, 0.012, -0.020]}
          size={[0.036, 0.110, 0.105]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.296, -0.025, -0.015]}
          size={[0.068, 0.096]}
          direction={[-0.20, -0.97, -0.06]}
          outward={[-1, 0.08, 0]}
          roll={0.50}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[-0.306, -0.025, -0.015]}
          size={[0.105, 0.105]}
          direction={[-0.20, -0.97, -0.06]}
          outward={[-1, 0.08, 0]}
          roll={-0.50}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
        />

        {/* Behind-Ear Lock */}
        <VoxelBlock
          position={[-0.270, 0.02, -0.14]}
          size={[0.048, 0.195, 0.135]}
          color={shadowCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.292, -0.065, -0.135]}
          size={[0.088, 0.102]}
          direction={[-0.18, -0.95, -0.24]}
          outward={[-0.92, 0.05, -0.38]}
          color={brightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        <HairCard
          position={[-0.292, -0.065, -0.135]}
          size={[0.076, 0.096]}
          direction={[-0.18, -0.95, -0.24]}
          outward={[-0.92, 0.05, -0.38]}
          roll={-0.52}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        {/* Rear-Lateral 45° Corner Shingles (Right) */}
        <HairCard
          position={[-0.232, 0.04, -0.228]}
          size={[0.090, 0.115]}
          direction={[-0.22, -0.93, -0.28]}
          outward={[-0.70, 0.10, -0.70]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[-0.224, -0.06, -0.222]}
          size={[0.082, 0.105]}
          direction={[-0.22, -0.93, -0.28]}
          outward={[-0.70, 0.10, -0.70]}
          roll={0.48}
          color={brightCol}
          texture={cardTexture}
          alphaType="tapered"
        />
        {/* Dedicated Retroauricular Behind-Ear Wraparound Locks */}
        <BehindEarWrapLocks
          baseCol={baseCol}
          shadowCol={shadowCol}
          deepShadowCol={deepShadowCol}
          highlightCol={highlightCol}
          hairTexture={hairTexture}
          cardTexture={cardTexture}
          length="medium"
        />
      </group>

      {/* ========================================================================= */}
      {/* 4. CROWN & TOP CLUSTERS (Layered 3D Jagged Anime Tousled Tufts)            */}
      {/* ========================================================================= */}
      <group name="hair-crown-top-clusters">
        {/* Dense Crown Base Dome */}
        <VoxelBlock
          position={[0, 0.305, 0.0]}
          size={[0.45, 0.085, 0.44]}
          color={shadowCol}
          texture={hairTexture}
        />

        {/* Center Crest Spike (Heroic tuft reaching y = 0.39) */}
        <VoxelBlock
          position={[0, 0.330, 0.04]}
          size={[0.175, 0.13, 0.21]}
          rotation={[0.10, 0, 0]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.02, 0.375, 0.06]}
          size={[0.115, 0.095, 0.145]}
          rotation={[0.14, -0.05, 0.08]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.0, 0.358, 0.062]}
          size={[0.088, 0.098]}
          direction={[-0.10, 0.94, 0.30]}
          outward={[0, 0.35, 0.94]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
          pointUp
        />
        <HairCard
          position={[0.0, 0.405, 0.075]}
          size={[0.092, 0.108]}
          direction={[-0.12, 0.94, 0.30]}
          outward={[0, 0.35, 0.94]}
          color={brightCol}
          texture={cardTexture}
          alphaType="tapered"
          pointUp
        />
        <HairCard
          position={[0.0, 0.398, 0.045]}
          size={[0.105, 0.108]}
          direction={[0.14, 0.96, 0.22]}
          outward={[0.80, 0.35, 0.48]}
          roll={0.78}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
          pointUp
        />

        {/* Front-Left Top Tuft */}
        <VoxelBlock
          position={[-0.145, 0.325, 0.08]}
          size={[0.16, 0.12, 0.19]}
          rotation={[0.12, 0.08, 0.10]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.175, 0.358, 0.10]}
          size={[0.105, 0.088, 0.125]}
          rotation={[0.16, 0.10, 0.14]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.168, 0.345, 0.095]}
          size={[0.078, 0.094]}
          direction={[-0.42, 0.86, 0.28]}
          outward={[-0.78, 0.35, 0.52]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
          pointUp
        />
        <HairCard
          position={[-0.192, 0.382, 0.115]}
          size={[0.082, 0.102]}
          direction={[-0.45, 0.84, 0.30]}
          outward={[-0.78, 0.35, 0.52]}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
          pointUp
        />
        <HairCard
          position={[-0.192, 0.382, 0.115]}
          size={[0.076, 0.096]}
          direction={[-0.45, 0.84, 0.30]}
          outward={[-0.78, 0.35, 0.52]}
          roll={0.62}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
          pointUp
        />

        {/* Front-Right Top Tuft */}
        <VoxelBlock
          position={[0.145, 0.325, 0.08]}
          size={[0.16, 0.12, 0.19]}
          rotation={[0.12, -0.08, -0.10]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.175, 0.358, 0.10]}
          size={[0.105, 0.088, 0.125]}
          rotation={[0.16, -0.10, -0.14]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.168, 0.345, 0.095]}
          size={[0.078, 0.094]}
          direction={[0.42, 0.86, 0.28]}
          outward={[0.78, 0.35, 0.52]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
          pointUp
        />
        <HairCard
          position={[0.192, 0.382, 0.115]}
          size={[0.082, 0.102]}
          direction={[0.45, 0.84, 0.30]}
          outward={[0.78, 0.35, 0.52]}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
          pointUp
        />
        <HairCard
          position={[0.192, 0.382, 0.115]}
          size={[0.076, 0.096]}
          direction={[0.45, 0.84, 0.30]}
          outward={[0.78, 0.35, 0.52]}
          roll={-0.62}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
          pointUp
        />

        {/* Mid-Crown Lateral Spikes (Left & Right Flairs matching Figure 2 & 4) */}
        <VoxelBlock
          position={[-0.228, 0.295, -0.02]}
          size={[0.125, 0.115, 0.19]}
          rotation={[0, 0, 0.22]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[-0.228, 0.308, -0.015]}
          size={[0.088, 0.096]}
          direction={[-0.58, 0.80, -0.05]}
          outward={[-0.86, 0.50, 0]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
          pointUp
        />
        <HairCard
          position={[-0.262, 0.328, -0.015]}
          size={[0.095, 0.102]}
          direction={[-0.62, 0.78, -0.05]}
          outward={[-0.86, 0.50, 0]}
          color={brightCol}
          texture={cardTexture}
          alphaType="wisps"
          pointUp
        />
        <HairCard
          position={[-0.262, 0.328, -0.015]}
          size={[0.088, 0.096]}
          direction={[-0.62, 0.78, -0.05]}
          outward={[-0.86, 0.50, 0]}
          roll={0.54}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
          pointUp
        />
        <VoxelBlock
          position={[0.228, 0.295, -0.02]}
          size={[0.125, 0.115, 0.19]}
          rotation={[0, 0, -0.22]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.228, 0.308, -0.015]}
          size={[0.088, 0.096]}
          direction={[0.58, 0.80, -0.05]}
          outward={[0.86, 0.50, 0]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
          pointUp
        />
        <HairCard
          position={[0.262, 0.328, -0.015]}
          size={[0.095, 0.102]}
          direction={[0.62, 0.78, -0.05]}
          outward={[0.86, 0.50, 0]}
          color={brightCol}
          texture={cardTexture}
          alphaType="wisps"
          pointUp
        />
        <HairCard
          position={[0.262, 0.328, -0.015]}
          size={[0.088, 0.096]}
          direction={[0.62, 0.78, -0.05]}
          outward={[0.86, 0.50, 0]}
          roll={-0.54}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
          pointUp
        />

        {/* Back-Crown Cowlick / Shaggy Tuft Clusters */}
        <VoxelBlock
          position={[0, 0.330, -0.12]}
          size={[0.195, 0.13, 0.19]}
          rotation={[-0.12, 0, 0]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.115, 0.312, -0.14]}
          size={[0.145, 0.112, 0.165]}
          rotation={[-0.14, 0.08, 0.08]}
          color={highlightCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.115, 0.312, -0.14]}
          size={[0.145, 0.112, 0.165]}
          rotation={[-0.14, -0.08, -0.08]}
          color={highlightCol}
          texture={hairTexture}
        />
        <HairCard
          position={[0.0, 0.342, -0.142]}
          size={[0.082, 0.096]}
          direction={[0, 0.88, -0.48]}
          outward={[0, 0.45, -0.89]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
          pointUp
        />
        <HairCard
          position={[0.0, 0.382, -0.155]}
          size={[0.084, 0.105]}
          direction={[0, 0.88, -0.48]}
          outward={[0, 0.45, -0.89]}
          color={brightCol}
          texture={cardTexture}
          alphaType="tapered"
          pointUp
        />
        <HairCard
          position={[-0.115, 0.358, -0.155]}
          size={[0.072, 0.092]}
          direction={[-0.34, 0.84, -0.42]}
          outward={[-0.42, 0.38, -0.82]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
          pointUp
        />
        <HairCard
          position={[0.115, 0.358, -0.155]}
          size={[0.072, 0.092]}
          direction={[0.34, 0.84, -0.42]}
          outward={[0.42, 0.38, -0.82]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
          pointUp
        />
      </group>

      {/* ========================================================================= */}
      {/* 5. BACK & NAPE (COMPLETE 100% COVERAGE down to the neck collar)           */}
      {/* ========================================================================= */}
      <group name="hair-back-and-nape" ref={hairBackFlowRef}>
        {/* Upper Back Tier (y = 0.14 to 0.26) */}
        <VoxelBlock
          position={[-0.15, 0.205, -0.278]}
          size={[0.175, 0.145, 0.058]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.0, 0.215, -0.285]}
          size={[0.195, 0.150, 0.066]}
          color={highlightCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.15, 0.205, -0.278]}
          size={[0.175, 0.145, 0.058]}
          color={baseCol}
          texture={hairTexture}
        />

        {/* Upper Back Occiput Directional Shingle Cards (y = 0.21) */}
        <HairCard
          position={[-0.135, 0.175, -0.305]}
          size={[0.095, 0.118]}
          direction={[-0.16, -0.93, -0.32]}
          outward={[-0.24, 0.18, -0.95]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[0.0, 0.182, -0.312]}
          size={[0.115, 0.125]}
          direction={[0, -0.93, -0.36]}
          outward={[0, 0.20, -0.98]}
          color={brightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[0.135, 0.175, -0.305]}
          size={[0.095, 0.118]}
          direction={[0.16, -0.93, -0.32]}
          outward={[0.24, 0.18, -0.95]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
        />

        {/* Mid Back Tier (y = 0.02 to 0.14) */}
        <VoxelBlock
          position={[-0.155, 0.085, -0.280]}
          size={[0.165, 0.145, 0.058]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.052, 0.075, -0.288]}
          size={[0.14, 0.140, 0.066]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.052, 0.075, -0.288]}
          size={[0.14, 0.140, 0.066]}
          color={baseCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.155, 0.085, -0.280]}
          size={[0.165, 0.145, 0.058]}
          color={shadowCol}
          texture={hairTexture}
        />
        {/* Mid-Back Shaggy Layer Hair Cards */}
        <HairCard
          position={[-0.105, 0.030, -0.298]}
          size={[0.092, 0.108]}
          direction={[-0.14, -0.92, -0.34]}
          outward={[-0.20, 0.14, -0.97]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[0.0, 0.040, -0.304]}
          size={[0.098, 0.115]}
          direction={[0, -0.92, -0.38]}
          outward={[0, 0.16, -0.98]}
          color={brightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        <HairCard
          position={[0.105, 0.030, -0.298]}
          size={[0.092, 0.108]}
          direction={[0.14, -0.92, -0.34]}
          outward={[0.20, 0.14, -0.97]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="feathered"
        />

        {/* Lower Back / Nape Tier: 5 distinct pointed lock clusters reaching y = -0.12 */}
        <VoxelBlock
          position={[-0.165, -0.050, -0.274]}
          size={[0.13, 0.150, 0.048]}
          color={deepShadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[-0.068, -0.080, -0.280]}
          size={[0.11, 0.160, 0.052]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.0, -0.095, -0.285]}
          size={[0.10, 0.160, 0.056]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.068, -0.080, -0.280]}
          size={[0.11, 0.160, 0.052]}
          color={shadowCol}
          texture={hairTexture}
        />
        <VoxelBlock
          position={[0.165, -0.050, -0.274]}
          size={[0.13, 0.150, 0.048]}
          color={deepShadowCol}
          texture={hairTexture}
        />

        {/* Nape Feather Hair Cards (Mechas em card nas costas e laterais traseiras com orientação Hytale) */}
        <HairCard
          position={[0.0, -0.148, -0.290]}
          size={[0.098, 0.108]}
          direction={[0, -0.92, -0.36]}
          outward={[0, 0.12, -0.99]}
          color={baseCol}
          texture={cardTexture}
          alphaType="tapered"
        />
        <HairCard
          position={[0.0, -0.148, -0.290]}
          size={[0.088, 0.102]}
          direction={[0, -0.92, -0.36]}
          outward={[0, 0.12, -0.99]}
          roll={0.58}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        <HairCard
          position={[-0.095, -0.132, -0.286]}
          size={[0.086, 0.100]}
          direction={[-0.14, -0.92, -0.34]}
          outward={[-0.22, 0.12, -0.96]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[0.095, -0.132, -0.286]}
          size={[0.086, 0.100]}
          direction={[0.14, -0.92, -0.34]}
          outward={[0.22, 0.12, -0.96]}
          color={baseCol}
          texture={cardTexture}
          alphaType="feathered"
        />
        <HairCard
          position={[-0.175, -0.108, -0.278]}
          size={[0.076, 0.096]}
          direction={[-0.20, -0.92, -0.32]}
          outward={[-0.38, 0.12, -0.92]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        <HairCard
          position={[0.175, -0.108, -0.278]}
          size={[0.076, 0.096]}
          direction={[0.20, -0.92, -0.32]}
          outward={[0.38, 0.12, -0.92]}
          color={highlightCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        <HairCard
          position={[-0.220, -0.025, -0.242]}
          size={[0.084, 0.105]}
          direction={[-0.22, -0.93, -0.28]}
          outward={[-0.70, 0.10, -0.70]}
          roll={0.48}
          color={baseCol}
          texture={cardTexture}
          alphaType="wisps"
        />
        <HairCard
          position={[0.220, -0.025, -0.242]}
          size={[0.084, 0.105]}
          direction={[0.22, -0.93, -0.28]}
          outward={[0.70, 0.10, -0.70]}
          roll={-0.48}
          color={baseCol}
          texture={cardTexture}
          alphaType="wisps"
        />
      </group>
    </group>
  );
};
