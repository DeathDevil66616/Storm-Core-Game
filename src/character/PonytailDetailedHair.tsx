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
 * PonytailDetailedHair (Rabo de Cavalo Alto Guerreiro)
 *
 * Distinctive features:
 * - High gathered ponytail plume erupting from the rear crown with flowing cascade.
 * - Sleek swept-back front with loose temple accent wisps.
 * - Full behind-ear and rear-side wrap locks.
 * - Solid covered back under-shell with high tension taper.
 */
export const PonytailDetailedHair: React.FC<BaseVoxelHairProps> = ({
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
    <group name="ponytail-detailed-hair" scale={[widthScale, lengthScale, widthScale]}>
      {/* 1. Base Foundations */}
      <group name="ponytail-foundations">
        <VoxelBlock position={[0, 0.258, -0.01]} size={[0.524, 0.038, 0.524]} color={deepShadowCol} texture={hairTexture} />
        <VoxelBlock position={[0, 0.08, -0.260]} size={[0.522, 0.36, 0.032]} color={deepShadowCol} texture={hairTexture} />
        <VoxelBlock position={[0.260, 0.14, -0.01]} size={[0.032, 0.24, 0.518]} color={deepShadowCol} texture={hairTexture} />
        <VoxelBlock position={[-0.260, 0.14, -0.01]} size={[0.032, 0.24, 0.518]} color={deepShadowCol} texture={hairTexture} />
      </group>

      {/* 2. Swept-Back Front with Temple Wisps (y >= 0.115, clear of eyebrows) */}
      <group name="ponytail-front">
        <VoxelBlock position={[0, 0.22, 0.262]} size={[0.34, 0.08, 0.030]} color={shadowCol} texture={hairTexture} />
        <VoxelBlock position={[0, 0.25, 0.268]} size={[0.30, 0.06, 0.026]} color={baseCol} texture={hairTexture} />
        {/* Loose temple wisps & swept-back crown cards */}
        <HairCard position={[-0.145, 0.152, 0.278]} size={[0.048, 0.068]} direction={[-0.18, -0.94, 0.28]} outward={[-0.30, 0.18, 0.94]} color={brightCol} texture={cardTexture} alphaType="wisps" />
        <HairCard position={[0.145, 0.152, 0.278]} size={[0.048, 0.068]} direction={[0.18, -0.94, 0.28]} outward={[0.30, 0.18, 0.94]} color={brightCol} texture={cardTexture} alphaType="wisps" />
        <HairCard position={[0, 0.292, 0.220]} size={[0.125, 0.088]} direction={[0, 0.60, -0.80]} outward={[0, 0.80, 0.60]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
        <HairCard position={[-0.115, 0.286, 0.190]} size={[0.086, 0.082]} direction={[0.24, 0.54, -0.80]} outward={[-0.36, 0.82, 0.44]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
        <HairCard position={[0.115, 0.286, 0.190]} size={[0.086, 0.082]} direction={[-0.24, 0.54, -0.80]} outward={[0.36, 0.82, 0.44]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
      </group>

      {/* 3. Sleek Pulled Sides & Full Behind-Ear Wrap */}
      <group name="ponytail-sides">
        <VoxelBlock position={[0.266, 0.15, 0.04]} size={[0.036, 0.18, 0.30]} color={shadowCol} texture={hairTexture} />
        <VoxelBlock position={[-0.266, 0.15, 0.04]} size={[0.036, 0.18, 0.30]} color={shadowCol} texture={hairTexture} />
        <HairCard position={[0.274, 0.06, 0.09]} size={[0.060, 0.078]} direction={[0.10, -0.94, 0.32]} outward={[0.94, 0.12, 0.32]} color={highlightCol} texture={cardTexture} alphaType="wisps" />
        <HairCard position={[-0.274, 0.06, 0.09]} size={[0.060, 0.078]} direction={[-0.10, -0.94, 0.32]} outward={[-0.94, 0.12, 0.32]} color={highlightCol} texture={cardTexture} alphaType="wisps" />
        <HairCard position={[0.270, 0.19, 0.04]} size={[0.065, 0.115]} direction={[-0.14, 0.38, -0.91]} outward={[0.96, 0.18, 0.20]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
        <HairCard position={[-0.270, 0.19, 0.04]} size={[0.065, 0.115]} direction={[0.14, 0.38, -0.91]} outward={[-0.96, 0.18, 0.20]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
        <BehindEarWrapLocks
          baseCol={baseCol}
          shadowCol={shadowCol}
          deepShadowCol={deepShadowCol}
          highlightCol={highlightCol}
          hairTexture={hairTexture}
          cardTexture={cardTexture}
          length="short"
        />
      </group>

      {/* 4. High Ponytail Tie & Flowing Tail Plume (pivoted at tie knot [0, 0.34, -0.16]) */}
      <group name="ponytail-tail" ref={hairBackFlowRef} position={[0, 0.34, -0.16]}>
        {/* Tie Knot Base */}
        <VoxelBlock position={[0, 0, 0]} size={[0.12, 0.12, 0.12]} rotation={[-0.35, 0, 0]} color={deepShadowCol} texture={hairTexture} />
        {/* Tail Segment 1 (High plume) */}
        <VoxelBlock position={[0, 0.04, -0.06]} size={[0.14, 0.12, 0.15]} rotation={[-0.50, 0, 0]} color={baseCol} texture={hairTexture} />
        {/* Tail Segment 2 (Mid cascade) */}
        <VoxelBlock position={[0, -0.06, -0.14]} size={[0.12, 0.16, 0.12]} rotation={[-0.30, 0, 0]} color={highlightCol} texture={hairTexture} />
        {/* Tail Segment 3 (Lower tail) */}
        <VoxelBlock position={[0, -0.20, -0.16]} size={[0.10, 0.18, 0.10]} rotation={[-0.15, 0, 0]} color={baseCol} texture={hairTexture} />
        {/* Plume hair cards (multi-tier & profile angles for lush natural flow) */}
        <HairCard position={[0, 0.085, -0.065]} size={[0.105, 0.115]} direction={[0, -0.78, -0.62]} outward={[0, 0.62, -0.78]} color={brightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0, 0.000, -0.132]} size={[0.105, 0.135]} direction={[0, -0.92, -0.38]} outward={[0, 0.38, -0.92]} color={baseCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0, -0.095, -0.165]} size={[0.095, 0.145]} direction={[0, -0.96, -0.26]} outward={[1, 0.08, -0.20]} color={highlightCol} texture={cardTexture} alphaType="wisps" />
        <HairCard position={[-0.06, -0.12, -0.15]} size={[0.072, 0.125]} direction={[-0.18, -0.94, -0.28]} outward={[-0.45, 0.16, -0.88]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.06, -0.12, -0.15]} size={[0.072, 0.125]} direction={[0.18, -0.94, -0.28]} outward={[0.45, 0.16, -0.88]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0, -0.305, -0.175]} size={[0.105, 0.155]} direction={[0, -0.98, -0.20]} outward={[0, 0.16, -0.98]} color={brightCol} texture={cardTexture} alphaType="tapered" />
        <HairCard position={[0, -0.305, -0.175]} size={[0.090, 0.145]} direction={[0, -0.98, -0.20]} outward={[1, 0.08, -0.16]} color={highlightCol} texture={cardTexture} alphaType="wisps" />
      </group>

      {/* 5. Tightly Pulled Upward Nape */}
      <group name="ponytail-nape">
        <VoxelBlock position={[0, 0.08, -0.274]} size={[0.34, 0.16, 0.044]} color={shadowCol} texture={hairTexture} />
        <VoxelBlock position={[0, -0.02, -0.268]} size={[0.26, 0.10, 0.038]} color={deepShadowCol} texture={hairTexture} />
        <HairCard position={[-0.075, 0.02, -0.280]} size={[0.062, 0.095]} direction={[0.14, 0.96, 0.22]} outward={[-0.22, 0.20, -0.95]} color={baseCol} texture={cardTexture} alphaType="wisps" pointUp />
        <HairCard position={[0.075, 0.02, -0.280]} size={[0.062, 0.095]} direction={[-0.14, 0.96, 0.22]} outward={[0.22, 0.20, -0.95]} color={baseCol} texture={cardTexture} alphaType="wisps" pointUp />
      </group>
    </group>
  );
};
