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
 * BobDetailedHair (Chanel Clássico / Bob Francês Arredondado)
 *
 * Distinctive features:
 * - Chin-length rounded inward-curving locks (y down to -0.12).
 * - Soft layered fringe ending safely above eyebrows (y = 0.12).
 * - Full envelopment passing over and cleanly behind the ears, framing the jawline.
 * - Uniform curved rear volume hugging the back of the skull and neck.
 */
export const BobDetailedHair: React.FC<BaseVoxelHairProps> = ({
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
    <group name="bob-detailed-hair" scale={[widthScale, lengthScale, widthScale]}>
      {/* 1. Base Foundations */}
      <group name="bob-foundations">
        <VoxelBlock position={[0, 0.258, -0.01]} size={[0.524, 0.038, 0.524]} color={deepShadowCol} texture={hairTexture} />
        <VoxelBlock position={[0, 0.08, -0.260]} size={[0.522, 0.36, 0.032]} color={deepShadowCol} texture={hairTexture} />
        <VoxelBlock position={[0.260, 0.14, -0.01]} size={[0.032, 0.24, 0.518]} color={deepShadowCol} texture={hairTexture} />
        <VoxelBlock position={[-0.260, 0.14, -0.01]} size={[0.032, 0.24, 0.518]} color={deepShadowCol} texture={hairTexture} />
      </group>

      {/* 2. Soft French Fringe (y >= 0.115, clear of eyebrows) */}
      <group name="bob-fringe">
        <VoxelBlock position={[0, 0.19, 0.264]} size={[0.32, 0.09, 0.032]} color={shadowCol} texture={hairTexture} />
        <VoxelBlock position={[0, 0.155, 0.274]} size={[0.30, 0.07, 0.028]} color={baseCol} texture={hairTexture} />
        <VoxelBlock position={[0, 0.125, 0.280]} size={[0.26, 0.04, 0.024]} color={highlightCol} texture={hairTexture} />
        <HairCard position={[-0.105, 0.142, 0.284]} size={[0.064, 0.052]} direction={[-0.10, -0.94, 0.32]} outward={[-0.18, 0.28, 0.94]} color={highlightCol} texture={cardTexture} alphaType="fringe" />
        <HairCard position={[0, 0.141, 0.288]} size={[0.078, 0.052]} direction={[0, -0.94, 0.34]} outward={[0, 0.30, 0.95]} color={brightCol} texture={cardTexture} alphaType="fringe" />
        <HairCard position={[0.105, 0.142, 0.284]} size={[0.064, 0.052]} direction={[0.10, -0.94, 0.32]} outward={[0.18, 0.28, 0.94]} color={highlightCol} texture={cardTexture} alphaType="fringe" />
      </group>

      {/* 3. Smooth Rounded Crown */}
      <group name="bob-crown">
        <VoxelBlock position={[0, 0.29, 0.0]} size={[0.42, 0.075, 0.42]} color={baseCol} texture={hairTexture} />
        <VoxelBlock position={[0, 0.315, 0.0]} size={[0.32, 0.055, 0.32]} color={highlightCol} texture={hairTexture} />
        <HairCard position={[-0.11, 0.325, 0.04]} size={[0.092, 0.105]} direction={[-0.86, -0.46, 0.18]} outward={[-0.44, 0.88, 0.16]} color={brightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.11, 0.325, 0.04]} size={[0.092, 0.105]} direction={[0.86, -0.46, 0.18]} outward={[0.44, 0.88, 0.16]} color={brightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0, 0.320, -0.10]} size={[0.115, 0.100]} direction={[0, -0.48, -0.88]} outward={[0, 0.88, -0.48]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
      </group>

      {/* 4. Enveloping Chin-Length Jawline Sides & Full Behind-Ear Wrap */}
      <group name="bob-sides">
        {/* Left Side Chin Drop (y down to -0.12, soft inward curve at chin) */}
        <VoxelBlock position={[0.272, 0.06, 0.08]} size={[0.038, 0.22, 0.22]} color={baseCol} texture={hairTexture} />
        <VoxelBlock position={[0.276, -0.06, 0.06]} size={[0.034, 0.14, 0.16]} color={highlightCol} texture={hairTexture} />
        <VoxelBlock position={[0.270, -0.11, 0.04]} size={[0.028, 0.08, 0.12]} color={shadowCol} texture={hairTexture} />
        <HairCard position={[0.276, -0.135, 0.04]} size={[0.058, 0.086]} direction={[-0.22, -0.96, 0.16]} outward={[0.92, 0.18, 0.34]} color={brightCol} texture={cardTexture} alphaType="tapered" />
        <HairCard position={[0.282, -0.105, 0.06]} size={[0.105, 0.115]} direction={[-0.18, -0.97, 0.14]} outward={[0.96, 0.16, 0.22]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.268, -0.105, 0.12]} size={[0.072, 0.095]} direction={[-0.18, -0.96, 0.22]} outward={[0.84, 0.18, 0.51]} color={brightCol} texture={cardTexture} alphaType="wisps" />

        {/* Right Side Chin Drop */}
        <VoxelBlock position={[-0.272, 0.06, 0.08]} size={[0.038, 0.22, 0.22]} color={baseCol} texture={hairTexture} />
        <VoxelBlock position={[-0.276, -0.06, 0.06]} size={[0.034, 0.14, 0.16]} color={highlightCol} texture={hairTexture} />
        <VoxelBlock position={[-0.270, -0.11, 0.04]} size={[0.028, 0.08, 0.12]} color={shadowCol} texture={hairTexture} />
        <HairCard position={[-0.276, -0.135, 0.04]} size={[0.058, 0.086]} direction={[0.22, -0.96, 0.16]} outward={[-0.92, 0.18, 0.34]} color={brightCol} texture={cardTexture} alphaType="tapered" />
        <HairCard position={[-0.282, -0.105, 0.06]} size={[0.105, 0.115]} direction={[0.18, -0.97, 0.14]} outward={[-0.96, 0.16, 0.22]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[-0.268, -0.105, 0.12]} size={[0.072, 0.095]} direction={[0.18, -0.96, 0.22]} outward={[-0.84, 0.18, 0.51]} color={brightCol} texture={cardTexture} alphaType="wisps" />

        {/* Full Behind Ear Wrap */}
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

      {/* 5. Curved Rear Bob */}
      <group name="bob-nape" ref={hairBackFlowRef}>
        <VoxelBlock position={[0, 0.12, -0.276]} size={[0.42, 0.18, 0.050]} color={baseCol} texture={hairTexture} />
        <VoxelBlock position={[0, -0.02, -0.272]} size={[0.38, 0.14, 0.045]} color={shadowCol} texture={hairTexture} />
        <VoxelBlock position={[0, -0.10, -0.268]} size={[0.32, 0.08, 0.038]} color={deepShadowCol} texture={hairTexture} />
        <HairCard position={[-0.12, -0.120, -0.272]} size={[0.092, 0.092]} direction={[-0.10, -0.96, -0.26]} outward={[-0.28, 0.16, -0.95]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0, -0.128, -0.276]} size={[0.122, 0.096]} direction={[0, -0.96, -0.28]} outward={[0, 0.16, -0.98]} color={brightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.12, -0.120, -0.272]} size={[0.092, 0.092]} direction={[0.10, -0.96, -0.26]} outward={[0.28, 0.16, -0.95]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[-0.210, -0.105, -0.222]} size={[0.082, 0.096]} direction={[-0.08, -0.96, -0.26]} outward={[-0.68, 0.16, -0.71]} color={baseCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.210, -0.105, -0.222]} size={[0.082, 0.096]} direction={[0.08, -0.96, -0.26]} outward={[0.68, 0.16, -0.71]} color={baseCol} texture={cardTexture} alphaType="feathered" />
      </group>
    </group>
  );
};
