import React, { useMemo } from 'react';
import * as THREE from 'three';
import {
  BaseVoxelHairProps,
  adjustColorBrightness,
  getHairCardStrandTexture,
  VoxelBlock,
  HairCard,
  SculptedHairStrand,
  BehindEarWrapLocks,
  ScalpFlushColoration,
} from './VoxelHairCommons';

/**
 * PompadourDetailedHair (Topete Pompadour Vintage / Rockabilly)
 *
 * Distinctive features:
 * - High sweeping upward roll above forehead and crown (y reaches 0.38, curved backward).
 * - Forehead base is cleanly swept upward with zero facial contact.
 * - Sleek retro combed sides with flush scalp coloration base.
 * - Solid covered back and tightly sculpted nape.
 */
export const PompadourDetailedHair: React.FC<BaseVoxelHairProps> = ({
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
    <group name="pompadour-detailed-hair" scale={[widthScale, lengthScale, widthScale]}>
      {/* 0. Scalp Flush Coloration */}
      <ScalpFlushColoration
        baseCol={baseCol}
        shadowCol={shadowCol}
        deepShadowCol={deepShadowCol}
        hairTexture={hairTexture}
        shortSides={true}
        shortNape={true}
      />

      {/* 1. Base Foundations (flush width so faded sides & nape stay visible) */}
      <group name="pompadour-foundations">
        <VoxelBlock position={[0, 0.270, -0.008]} size={[0.502, 0.044, 0.510]} color={deepShadowCol} texture={hairTexture} />
        <VoxelBlock position={[0, 0.20, -0.260]} size={[0.500, 0.125, 0.034]} color={deepShadowCol} texture={hairTexture} />
        <VoxelBlock position={[0.253, 0.215, -0.01]} size={[0.012, 0.085, 0.492]} color={deepShadowCol} texture={hairTexture} />
        <VoxelBlock position={[-0.253, 0.215, -0.01]} size={[0.012, 0.085, 0.492]} color={deepShadowCol} texture={hairTexture} />
      </group>

      {/* 2. Distinct High-Volume Swept Pomp Roll */}
      <group name="pompadour-roll">
        {/* Forward Bulbous Pomp Crest */}
        <VoxelBlock position={[0, 0.292, 0.24]} size={[0.36, 0.145, 0.15]} rotation={[-0.14, 0, 0]} color={baseCol} texture={hairTexture} />
        <VoxelBlock position={[0, 0.348, 0.20]} size={[0.32, 0.132, 0.17]} rotation={[-0.20, 0, 0]} color={highlightCol} texture={hairTexture} />
        <VoxelBlock position={[0, 0.392, 0.12]} size={[0.28, 0.110, 0.19]} rotation={[-0.26, 0, 0]} color={brightCol} texture={hairTexture} />
        <VoxelBlock position={[-0.11, 0.325, 0.18]} size={[0.13, 0.110, 0.16]} rotation={[-0.18, 0.08, 0.10]} color={baseCol} texture={hairTexture} />
        <VoxelBlock position={[0.11, 0.325, 0.18]} size={[0.13, 0.110, 0.16]} rotation={[-0.18, -0.08, -0.10]} color={baseCol} texture={hairTexture} />
        {/* Curved sculpted pomp crest with fiber normal mapping and alpha test */}
        <SculptedHairStrand
          position={[0, 0.428, 0.14]}
          size={[0.23, 0.125]}
          direction={[0, 0.88, -0.46]}
          outward={[0, 0.46, 0.88]}
          color={brightCol}
          highlightColor={adjustColorBrightness(brightCol, 16)}
          longitudinalCurve={0.045}
          transverseArch={0.025}
          alphaType="tapered"
          alphaTest={0.38}
          pointUp
        />
        <HairCard position={[-0.08, 0.345, 0.232]} size={[0.082, 0.092]} direction={[-0.10, 0.92, -0.36]} outward={[-0.22, 0.36, 0.90]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
        <HairCard position={[0, 0.348, 0.242]} size={[0.120, 0.098]} direction={[0, 0.90, -0.42]} outward={[0, 0.42, 0.90]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
        <HairCard position={[0.08, 0.345, 0.232]} size={[0.082, 0.092]} direction={[0.10, 0.92, -0.36]} outward={[0.22, 0.36, 0.90]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
        <HairCard position={[-0.11, 0.388, 0.21]} size={[0.082, 0.095]} direction={[-0.14, 0.92, -0.36]} outward={[-0.28, 0.36, 0.89]} color={brightCol} texture={cardTexture} alphaType="feathered" pointUp />
        <HairCard position={[0, 0.435, 0.15]} size={[0.125, 0.105]} direction={[0, 0.84, -0.54]} outward={[0, 0.54, 0.84]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
        <HairCard position={[0.11, 0.388, 0.21]} size={[0.082, 0.095]} direction={[0.14, 0.92, -0.36]} outward={[0.28, 0.36, 0.89]} color={brightCol} texture={cardTexture} alphaType="feathered" pointUp />
        <HairCard position={[0, 0.385, 0.23]} size={[0.115, 0.095]} direction={[0, 0.92, -0.38]} outward={[0.92, 0.16, 0.36]} color={highlightCol} texture={cardTexture} alphaType="wisps" pointUp />
      </group>

      {/* 3. Crown Sweep Back */}
      <group name="pompadour-crown">
        <VoxelBlock position={[0, 0.335, -0.02]} size={[0.35, 0.115, 0.28]} rotation={[-0.10, 0, 0]} color={baseCol} texture={hairTexture} />
        <VoxelBlock position={[0, 0.315, -0.14]} size={[0.31, 0.100, 0.21]} rotation={[-0.06, 0, 0]} color={highlightCol} texture={hairTexture} />
        <HairCard position={[-0.09, 0.388, -0.04]} size={[0.092, 0.095]} direction={[-0.12, 0.48, -0.87]} outward={[-0.22, 0.85, 0.48]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
        <HairCard position={[0, 0.375, -0.10]} size={[0.110, 0.095]} direction={[0, 0.34, -0.94]} outward={[0, 0.94, 0.34]} color={brightCol} texture={cardTexture} alphaType="feathered" pointUp />
        <HairCard position={[0.09, 0.388, -0.04]} size={[0.092, 0.095]} direction={[0.12, 0.48, -0.87]} outward={[0.22, 0.85, 0.48]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
      </group>

      {/* 4. Sleek Tapered Upper Sides & Flush Fade Behind Ears */}
      <group name="pompadour-sides">
        <VoxelBlock position={[0.256, 0.19, 0.04]} size={[0.016, 0.085, 0.28]} color={shadowCol} texture={hairTexture} />
        <VoxelBlock position={[-0.256, 0.19, 0.04]} size={[0.016, 0.085, 0.28]} color={shadowCol} texture={hairTexture} />
        <HairCard position={[0.264, 0.205, 0.07]} size={[0.060, 0.125]} direction={[0.05, -0.18, -0.98]} outward={[0.98, 0.14, 0.10]} color={baseCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[-0.264, 0.205, 0.07]} size={[0.060, 0.125]} direction={[-0.05, -0.18, -0.98]} outward={[-0.98, 0.14, 0.10]} color={baseCol} texture={cardTexture} alphaType="feathered" />
      </group>

      {/* 5. Tapered Upper Occipital Back */}
      <group name="pompadour-nape" ref={hairBackFlowRef}>
        <VoxelBlock position={[0, 0.195, -0.272]} size={[0.40, 0.115, 0.046]} color={baseCol} texture={hairTexture} />
        <HairCard position={[-0.105, 0.150, -0.282]} size={[0.078, 0.064]} direction={[-0.12, -0.94, -0.32]} outward={[-0.26, 0.18, -0.95]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0, 0.148, -0.286]} size={[0.096, 0.068]} direction={[0, -0.94, -0.34]} outward={[0, 0.18, -0.98]} color={brightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.105, 0.150, -0.282]} size={[0.078, 0.064]} direction={[0.12, -0.94, -0.32]} outward={[0.26, 0.18, -0.95]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[-0.195, 0.168, -0.235]} size={[0.070, 0.060]} direction={[-0.18, -0.93, -0.32]} outward={[-0.68, 0.16, -0.71]} color={baseCol} texture={cardTexture} alphaType="wisps" />
        <HairCard position={[0.195, 0.168, -0.235]} size={[0.070, 0.060]} direction={[0.18, -0.93, -0.32]} outward={[0.68, 0.16, -0.71]} color={baseCol} texture={cardTexture} alphaType="wisps" />
      </group>
    </group>
  );
};
