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
 * WolfCutDetailedHair (Wolf Cut / Shag Rebelde Repicado)
 *
 * Distinctive features:
 * - Shaggy razor-cut jagged crown with rebellious texture.
 * - Flared lateral wing locks spreading outwards around and behind the ears.
 * - Elongated shaggy mullet nape tail falling down to y = -0.22.
 * - Comprehensive behind-ear and rear-side wrap.
 */
export const WolfCutDetailedHair: React.FC<BaseVoxelHairProps> = ({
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
    <group name="wolf-cut-detailed-hair" scale={[widthScale, lengthScale, widthScale]}>
      {/* 1. Base Foundations */}
      <group name="wolf-foundations">
        <VoxelBlock position={[0, 0.258, -0.01]} size={[0.524, 0.038, 0.524]} color={deepShadowCol} texture={hairTexture} />
        <VoxelBlock position={[0, 0.08, -0.260]} size={[0.522, 0.36, 0.032]} color={deepShadowCol} texture={hairTexture} />
        <VoxelBlock position={[0.260, 0.14, -0.01]} size={[0.032, 0.24, 0.518]} color={deepShadowCol} texture={hairTexture} />
        <VoxelBlock position={[-0.260, 0.14, -0.01]} size={[0.032, 0.24, 0.518]} color={deepShadowCol} texture={hairTexture} />
      </group>

      {/* 2. Shaggy Wispy Curtain Fringe (y >= 0.115, clear of eyebrows) */}
      <group name="wolf-fringe">
        <VoxelBlock position={[-0.06, 0.19, 0.264]} size={[0.09, 0.10, 0.032]} color={shadowCol} texture={hairTexture} />
        <VoxelBlock position={[-0.07, 0.15, 0.274]} size={[0.07, 0.07, 0.028]} color={baseCol} texture={hairTexture} />
        <VoxelBlock position={[-0.08, 0.12, 0.280]} size={[0.05, 0.045, 0.024]} color={highlightCol} texture={hairTexture} />
        <HairCard position={[-0.088, 0.146, 0.286]} size={[0.054, 0.058]} direction={[-0.22, -0.93, 0.28]} outward={[-0.18, 0.24, 0.95]} color={brightCol} texture={cardTexture} alphaType="wisps" />
        <HairCard position={[-0.148, 0.148, 0.276]} size={[0.056, 0.064]} direction={[-0.30, -0.91, 0.28]} outward={[-0.34, 0.22, 0.91]} color={highlightCol} texture={cardTexture} alphaType="feathered" />

        <VoxelBlock position={[0.06, 0.19, 0.264]} size={[0.09, 0.10, 0.032]} color={shadowCol} texture={hairTexture} />
        <VoxelBlock position={[0.07, 0.15, 0.274]} size={[0.07, 0.07, 0.028]} color={baseCol} texture={hairTexture} />
        <VoxelBlock position={[0.08, 0.12, 0.280]} size={[0.05, 0.045, 0.024]} color={highlightCol} texture={hairTexture} />
        <HairCard position={[0.088, 0.146, 0.286]} size={[0.054, 0.058]} direction={[0.22, -0.93, 0.28]} outward={[0.18, 0.24, 0.95]} color={brightCol} texture={cardTexture} alphaType="wisps" />
        <HairCard position={[0.148, 0.148, 0.276]} size={[0.056, 0.064]} direction={[0.30, -0.91, 0.28]} outward={[0.34, 0.22, 0.91]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
      </group>

      {/* 3. Tousled Crown Shag */}
      <group name="wolf-crown">
        <VoxelBlock position={[0, 0.31, 0.04]} size={[0.18, 0.10, 0.20]} rotation={[0.12, 0, 0]} color={baseCol} texture={hairTexture} />
        <VoxelBlock position={[-0.09, 0.33, 0.02]} size={[0.12, 0.08, 0.16]} rotation={[0.14, 0.08, 0.12]} color={highlightCol} texture={hairTexture} />
        <VoxelBlock position={[0.09, 0.33, 0.02]} size={[0.12, 0.08, 0.16]} rotation={[0.14, -0.08, -0.12]} color={highlightCol} texture={hairTexture} />
        <HairCard position={[0, 0.375, 0.04]} size={[0.105, 0.092]} direction={[0, 0.88, -0.46]} outward={[0, 0.46, 0.88]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
        <HairCard position={[-0.105, 0.368, 0.02]} size={[0.084, 0.088]} direction={[-0.32, 0.88, -0.34]} outward={[-0.65, 0.56, 0.50]} color={highlightCol} texture={cardTexture} alphaType="wisps" pointUp />
        <HairCard position={[0.105, 0.368, 0.02]} size={[0.084, 0.088]} direction={[0.32, 0.88, -0.34]} outward={[0.65, 0.56, 0.50]} color={highlightCol} texture={cardTexture} alphaType="wisps" pointUp />
        <HairCard position={[0, 0.345, -0.11]} size={[0.110, 0.092]} direction={[0, 0.72, -0.69]} outward={[0, 0.69, -0.72]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
      </group>

      {/* 4. Distinct Flared Lateral Wings (Spreading behind and around ears) */}
      <group name="wolf-flared-sides">
        {/* Left Wing Flare */}
        <VoxelBlock position={[0.29, 0.08, -0.04]} size={[0.048, 0.12, 0.14]} rotation={[0, 0, -0.25]} color={baseCol} texture={hairTexture} />
        <VoxelBlock position={[0.31, 0.05, -0.05]} size={[0.034, 0.08, 0.10]} rotation={[0, 0, -0.32]} color={highlightCol} texture={hairTexture} />
        <HairCard position={[0.296, 0.082, -0.04]} size={[0.086, 0.102]} direction={[0.28, -0.94, -0.10]} outward={[0.92, 0.34, 0.16]} color={baseCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.32, 0.02, -0.05]} size={[0.058, 0.085]} direction={[0.36, -0.92, -0.14]} outward={[0.24, 0.18, 0.95]} color={brightCol} texture={cardTexture} alphaType="wisps" />
        <HairCard position={[0.326, 0.02, -0.04]} size={[0.105, 0.115]} direction={[0.34, -0.93, -0.10]} outward={[0.92, 0.34, 0.16]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.300, -0.04, 0.06]} size={[0.072, 0.095]} direction={[0.28, -0.94, 0.18]} outward={[0.88, 0.24, 0.40]} color={brightCol} texture={cardTexture} alphaType="wisps" />

        {/* Right Wing Flare */}
        <VoxelBlock position={[-0.29, 0.08, -0.04]} size={[0.048, 0.12, 0.14]} rotation={[0, 0, 0.25]} color={baseCol} texture={hairTexture} />
        <VoxelBlock position={[-0.31, 0.05, -0.05]} size={[0.034, 0.08, 0.10]} rotation={[0, 0, 0.32]} color={highlightCol} texture={hairTexture} />
        <HairCard position={[-0.296, 0.082, -0.04]} size={[0.086, 0.102]} direction={[-0.28, -0.94, -0.10]} outward={[-0.92, 0.34, 0.16]} color={baseCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[-0.32, 0.02, -0.05]} size={[0.058, 0.085]} direction={[-0.36, -0.92, -0.14]} outward={[-0.24, 0.18, 0.95]} color={brightCol} texture={cardTexture} alphaType="wisps" />
        <HairCard position={[-0.326, 0.02, -0.04]} size={[0.105, 0.115]} direction={[-0.34, -0.93, -0.10]} outward={[-0.92, 0.34, 0.16]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[-0.300, -0.04, 0.06]} size={[0.072, 0.095]} direction={[-0.28, -0.94, 0.18]} outward={[-0.88, 0.24, 0.40]} color={brightCol} texture={cardTexture} alphaType="wisps" />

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

      {/* 5. Shaggy Elongated Mullet Nape (y down to -0.22) */}
      <group name="wolf-mullet-nape" ref={hairBackFlowRef}>
        <VoxelBlock position={[0, 0.12, -0.276]} size={[0.36, 0.16, 0.046]} color={baseCol} texture={hairTexture} />
        <VoxelBlock position={[0, -0.02, -0.274]} size={[0.32, 0.16, 0.044]} color={shadowCol} texture={hairTexture} />
        <VoxelBlock position={[0, -0.15, -0.270]} size={[0.24, 0.14, 0.040]} color={baseCol} texture={hairTexture} />
        <HairCard position={[-0.125, -0.11, -0.282]} size={[0.072, 0.095]} direction={[-0.20, -0.92, -0.34]} outward={[-0.32, 0.18, -0.93]} color={highlightCol} texture={cardTexture} alphaType="wisps" />
        <HairCard position={[0.125, -0.11, -0.282]} size={[0.072, 0.095]} direction={[0.20, -0.92, -0.34]} outward={[0.32, 0.18, -0.93]} color={highlightCol} texture={cardTexture} alphaType="wisps" />
        <HairCard position={[-0.205, -0.07, -0.230]} size={[0.072, 0.096]} direction={[-0.24, -0.92, -0.30]} outward={[-0.70, 0.16, -0.69]} color={baseCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.205, -0.07, -0.230]} size={[0.072, 0.096]} direction={[0.24, -0.92, -0.30]} outward={[0.70, 0.16, -0.69]} color={baseCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[-0.072, -0.165, -0.278]} size={[0.070, 0.098]} direction={[-0.14, -0.93, -0.34]} outward={[-0.22, 0.16, -0.96]} color={baseCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0, -0.168, -0.282]} size={[0.090, 0.106]} direction={[0, -0.93, -0.36]} outward={[0, 0.16, -0.98]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[0.072, -0.165, -0.278]} size={[0.070, 0.098]} direction={[0.14, -0.93, -0.34]} outward={[0.22, 0.16, -0.96]} color={baseCol} texture={cardTexture} alphaType="feathered" />
        <HairCard position={[-0.085, -0.225, -0.274]} size={[0.068, 0.100]} direction={[-0.16, -0.93, -0.34]} outward={[-0.22, 0.16, -0.96]} color={highlightCol} texture={cardTexture} alphaType="tapered" />
        <HairCard position={[0, -0.238, -0.278]} size={[0.088, 0.110]} direction={[0, -0.93, -0.36]} outward={[0, 0.16, -0.98]} color={brightCol} texture={cardTexture} alphaType="tapered" />
        <HairCard position={[0.085, -0.225, -0.274]} size={[0.068, 0.100]} direction={[0.16, -0.93, -0.34]} outward={[0.22, 0.16, -0.96]} color={highlightCol} texture={cardTexture} alphaType="tapered" />
      </group>
    </group>
  );
};
