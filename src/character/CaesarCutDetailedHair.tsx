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
 * CaesarCutDetailedHair (Corte César / French Crop Texturizado)
 *
 * Distinctive features:
 * - Straight horizontal blunt micro-fringe across upper forehead (y = 0.13, well above eyebrows).
 * - Textured square top with forward-combed ridges.
 * - Scalp-flush coloration rente à cabeça on sides and nape fade.
 * - Full solid back and clean tapered nape.
 */
export const CaesarCutDetailedHair: React.FC<BaseVoxelHairProps> = ({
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
    <group name="caesar-cut-detailed-hair" scale={[widthScale, lengthScale, widthScale]}>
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
      <group name="caesar-foundations">
        <VoxelBlock position={[0, 0.270, -0.008]} size={[0.502, 0.044, 0.510]} color={deepShadowCol} texture={hairTexture} />
        <VoxelBlock position={[0, 0.20, -0.260]} size={[0.500, 0.125, 0.034]} color={deepShadowCol} texture={hairTexture} />
        <VoxelBlock position={[0.253, 0.215, -0.01]} size={[0.012, 0.085, 0.492]} color={deepShadowCol} texture={hairTexture} />
        <VoxelBlock position={[-0.253, 0.215, -0.01]} size={[0.012, 0.085, 0.492]} color={deepShadowCol} texture={hairTexture} />
      </group>

      {/* 2. Distinct Straight Horizontal Blunt Fringe (y >= 0.115, zero contact with eyebrows) */}
      <group name="caesar-fringe">
        <VoxelBlock position={[0, 0.202, 0.266]} size={[0.37, 0.088, 0.042]} color={shadowCol} texture={hairTexture} />
        <VoxelBlock position={[0, 0.165, 0.278]} size={[0.35, 0.062, 0.038]} color={baseCol} texture={hairTexture} />
        <VoxelBlock position={[0, 0.135, 0.285]} size={[0.32, 0.038, 0.032]} color={highlightCol} texture={hairTexture} />
        {/* Curved polygonal blunt fringe ribbon + layered directional fringe HairCards */}
        <SculptedHairStrand
          position={[0, 0.140, 0.292]}
          size={[0.30, 0.048]}
          direction={[0, -0.94, 0.34]}
          outward={[0, 0.34, 0.94]}
          color={brightCol}
          highlightColor={adjustColorBrightness(brightCol, 15)}
          longitudinalCurve={0.015}
          transverseArch={0.012}
          alphaType="fringe"
          alphaTest={0.38}
        />
        <HairCard position={[-0.125, 0.141, 0.292]} size={[0.075, 0.048]} direction={[-0.10, -0.94, 0.32]} outward={[-0.18, 0.30, 0.94]} color={highlightCol} texture={cardTexture} alphaType="fringe" />
        <HairCard position={[-0.042, 0.140, 0.296]} size={[0.080, 0.048]} direction={[0, -0.94, 0.34]} outward={[0, 0.32, 0.95]} color={brightCol} texture={cardTexture} alphaType="fringe" />
        <HairCard position={[0.042, 0.140, 0.296]} size={[0.080, 0.048]} direction={[0, -0.94, 0.34]} outward={[0, 0.32, 0.95]} color={brightCol} texture={cardTexture} alphaType="fringe" />
        <HairCard position={[0.125, 0.141, 0.292]} size={[0.075, 0.048]} direction={[0.10, -0.94, 0.32]} outward={[0.18, 0.30, 0.94]} color={highlightCol} texture={cardTexture} alphaType="fringe" />
      </group>

      {/* 3. Textured Square Flat Crown (Multi-layered full top, combed forward) */}
      <group name="caesar-crown">
        <VoxelBlock position={[0, 0.300, 0.01]} size={[0.41, 0.095, 0.42]} color={baseCol} texture={hairTexture} />
        <VoxelBlock position={[-0.09, 0.332, 0.04]} size={[0.165, 0.065, 0.21]} color={highlightCol} texture={hairTexture} />
        <VoxelBlock position={[0.09, 0.332, 0.04]} size={[0.165, 0.065, 0.21]} color={highlightCol} texture={hairTexture} />
        <VoxelBlock position={[0, 0.328, -0.09]} size={[0.28, 0.060, 0.18]} color={shadowCol} texture={hairTexture} />
        <SculptedHairStrand
          position={[0, 0.362, 0.05]}
          size={[0.18, 0.14]}
          direction={[0, 0.35, 0.94]}
          outward={[0, 0.94, -0.35]}
          color={brightCol}
          highlightColor={adjustColorBrightness(brightCol, 15)}
          longitudinalCurve={0.025}
          transverseArch={0.015}
          normalStrength={2.0}
          pointUp
        />
        <HairCard position={[-0.10, 0.358, 0.08]} size={[0.095, 0.082]} direction={[-0.18, 0.42, 0.89]} outward={[-0.22, 0.88, -0.42]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
        <HairCard position={[0.10, 0.358, 0.08]} size={[0.095, 0.082]} direction={[0.18, 0.42, 0.89]} outward={[0.22, 0.88, -0.42]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
        <HairCard position={[0, 0.358, 0.16]} size={[0.12, 0.080]} direction={[0, 0.26, 0.96]} outward={[0, 0.96, -0.26]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
        <HairCard position={[0, 0.352, -0.11]} size={[0.13, 0.088]} direction={[0, -0.52, -0.85]} outward={[0, 0.85, -0.52]} color={baseCol} texture={cardTexture} alphaType="feathered" />
      </group>

      {/* 4. Tight Upper Temple Fade & Flush Directional Crop */}
      <group name="caesar-sides">
        <VoxelBlock position={[0.256, 0.185, 0.04]} size={[0.016, 0.085, 0.25]} color={shadowCol} texture={hairTexture} />
        <VoxelBlock position={[-0.256, 0.185, 0.04]} size={[0.016, 0.085, 0.25]} color={shadowCol} texture={hairTexture} />
        <HairCard position={[0.262, 0.195, 0.09]} size={[0.075, 0.056]} direction={[0.12, -0.88, 0.46]} outward={[0.96, 0.16, 0.22]} color={baseCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[-0.262, 0.195, 0.09]} size={[0.075, 0.056]} direction={[-0.12, -0.88, 0.46]} outward={[-0.96, 0.16, 0.22]} color={baseCol} texture={cardTexture} alphaType="feathered" />
      </group>

      {/* 5. Tapered Upper Back Nape */}
      <group name="caesar-nape" ref={hairBackFlowRef}>
        <VoxelBlock position={[0, 0.185, -0.272]} size={[0.40, 0.115, 0.046]} color={shadowCol} texture={hairTexture} />
        <HairCard position={[-0.105, 0.145, -0.282]} size={[0.078, 0.064]} direction={[-0.14, -0.94, -0.30]} outward={[-0.26, 0.18, -0.95]} color={baseCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0, 0.142, -0.286]} size={[0.096, 0.068]} direction={[0, -0.94, -0.34]} outward={[0, 0.18, -0.98]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.105, 0.145, -0.282]} size={[0.078, 0.064]} direction={[0.14, -0.94, -0.30]} outward={[0.26, 0.18, -0.95]} color={baseCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[-0.195, 0.165, -0.235]} size={[0.070, 0.058]} direction={[-0.20, -0.93, -0.30]} outward={[-0.68, 0.16, -0.71]} color={baseCol} texture={cardTexture} alphaType="wisps" />
        <HairCard position={[0.195, 0.165, -0.235]} size={[0.070, 0.058]} direction={[0.20, -0.93, -0.30]} outward={[0.68, 0.16, -0.71]} color={baseCol} texture={cardTexture} alphaType="wisps" />
      </group>
    </group>
  );
};
