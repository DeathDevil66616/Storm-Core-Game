import React, { useMemo } from 'react';
import * as THREE from 'three';
import {
  BaseVoxelHairProps,
  adjustColorBrightness,
  getHairCardStrandTexture,
  VoxelBlock,
  HairCard,
  SculptedHairStrand,
  PolygonalBraid3D,
  BehindEarWrapLocks,
  ScalpFlushColoration,
} from './VoxelHairCommons';
import { NordicHairConfig } from './NordicHairDatabase';

export interface NordicVoxelHairEngineProps extends BaseVoxelHairProps {
  config: NordicHairConfig;
}

/**
 * NordicVoxelHairEngine
 * Renders 150 uniquely differentiated historical & fantasy Nordic/Viking hairstyles
 * with modular 3D voxel + sculpted ribbon + polygonal braid architecture,
 * procedural curly ringlets, S-waves, disheveled cowlicks, outward/inward tip curls,
 * specialized mohawk crests, full up-dos vs half-up cascades, and handcrafted 3D ornaments.
 */
export const NordicVoxelHairEngine: React.FC<NordicVoxelHairEngineProps> = ({
  config,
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

  // Core structural & stylistic trait resolution
  const partStyle = config.partStyle || 'none';
  const tipStyle = config.tipStyle || 'natural';
  const mohawkStyle = config.mohawkStyle || 'spiky_fin';
  const braidVariant = config.braidVariant || 'standard';
  const ornamentStyle = config.ornamentStyle || 'none';
  const knotVariant = config.knotVariant || 'standard';
  const silhouette = config.silhouette || 'standard';

  const isMohawk = config.braid === 'mohawk';
  const isShavedSides = config.sides === 'shaved' || (isMohawk && config.sides !== 'trimmed');
  const isTrimmedSides = config.sides === 'trimmed';
  const isShavedNape = config.nape === 'shaved';
  const isShortNape = config.nape === 'short' || config.length === 'short';

  const isSideBun = knotVariant === 'side_bun';
  const isHalfUp = knotVariant === 'half_up';
  const isFullUpdo = config.knot !== 'none' && !isHalfUp;
  const isInvertedMullet = silhouette === 'inverted_mullet';
  const isLongMullet = silhouette === 'long_mullet';
  const isPoofy = silhouette === 'poofy_volume';
  const isSleek = silhouette === 'sleek_flat';
  const isAsymmetric = silhouette === 'asymmetric_irregular';

  const isCurly = config.texture === 'curly';
  const isWavy = config.texture === 'wavy';
  const isDisheveled = config.texture === 'disheveled';
  const isFlared = config.texture === 'flared' || tipStyle === 'curled_out';
  const isCurledIn = tipStyle === 'curled_in';
  const isCurledTipsOnly = tipStyle === 'curled_tips';
  const isLooseBraidEnds = tipStyle === 'loose_ends';

  const normalFlowType: 'straight' | 'wavy' | 'curly' | 'dense' = isCurly
    ? 'curly'
    : isWavy
    ? 'wavy'
    : 'straight';

  // Nordic Ornament Material Colors
  const amberCol = '#f59e0b';
  const bronzeCol = '#b45309';
  const silverCol = '#cbd5e1';
  const boneCol = '#fef3c7';
  const leatherCol = '#78350f';
  const ribbonCol = '#991b1b';
  const tealWoolCol = '#0d9488';
  const saffronWoolCol = '#d97706';
  const indigoClothCol = '#1e40af';
  const linenClothCol = '#e7e5e4';

  const ornamentColor = useMemo(() => {
    switch (config.ornament) {
      case 'amber':
        return amberCol;
      case 'bronze':
        return bronzeCol;
      case 'silver':
        return silverCol;
      case 'bone':
        return boneCol;
      case 'leather':
        return leatherCol;
      case 'ribbon':
        return ribbonCol;
      default:
        return baseCol;
    }
  }, [config.ornament, baseCol]);

  const cardTexture = useMemo(
    () => getHairCardStrandTexture(baseCol, highlightCol),
    [baseCol, highlightCol]
  );

  const lengthScale = Math.max(0.7, Math.min(1.4, hairCardLengthScale));
  const widthScale = Math.max(0.7, Math.min(1.4, hairCardWidthScale));

  const behindEarLength =
    isFullUpdo
      ? 'short'
      : config.length === 'waist'
      ? 'very_long'
      : config.length === 'shoulder'
      ? 'long'
      : config.length === 'medium'
      ? 'medium'
      : 'short';

  const braidBaseRadius =
    braidVariant === 'thick_heavy'
      ? 0.062
      : braidVariant === 'thin_temple'
      ? 0.020
      : braidVariant === 'loose_boho'
      ? 0.044
      : 0.048;

  const showSideAccessoryAtTip =
    ornamentStyle === 'metallic_pendants' ||
    ornamentStyle === 'cloth_tails' ||
    ornamentStyle === 'fabric_ribbons';

  return (
    <group name="nordic-voxel-hair-engine-root" scale={[widthScale, lengthScale, widthScale]}>
      {/* ===================================================================== */}
      {/* 0. SKIN-FLUSH SCALP COLORATION (rente à cabeça em regiões curtas)       */}
      {/* ===================================================================== */}
      <ScalpFlushColoration
        baseCol={baseCol}
        shadowCol={shadowCol}
        deepShadowCol={deepShadowCol}
        hairTexture={hairTexture}
        shavedSides={isShavedSides}
        shortSides={isTrimmedSides}
        shavedNape={isShavedNape}
        shortNape={isShortNape}
        isMohawk={isMohawk}
        highNape={isShavedNape && (config.knot !== 'none' || config.ponytail !== 'none' || config.length === 'short')}
      />

      {/* ===================================================================== */}
      {/* 1. SOLID SKULL FOUNDATION & RETROAURICULAR REAR-SIDE BEHIND-EAR WRAP   */}
      {/* ===================================================================== */}
      <group name="nordic-skull-foundations">
        {isMohawk ? (
          <VoxelBlock
            position={[0, 0.278, -0.002]}
            size={[mohawkStyle === 'thick_dragon_braid' ? 0.145 : 0.130, 0.072, 0.514]}
            color={deepShadowCol}
            texture={hairTexture}
          />
        ) : isShavedSides ? (
          <VoxelBlock position={[0, 0.273, -0.005]} size={[0.496, 0.046, 0.510]} color={deepShadowCol} texture={hairTexture} />
        ) : isTrimmedSides ? (
          <VoxelBlock position={[0, 0.269, -0.008]} size={[0.504, 0.046, 0.516]} color={deepShadowCol} texture={hairTexture} />
        ) : (
          <VoxelBlock position={[0, 0.268, -0.01]} size={[0.538, 0.044, 0.538]} color={deepShadowCol} texture={hairTexture} />
        )}

        {/* Back Shell Base */}
        {!isMohawk && !isShavedNape && (
          <VoxelBlock
            position={[0, 0.072, -0.263]}
            size={[isShavedSides || isTrimmedSides ? 0.492 : 0.526, 0.345, 0.042]}
            color={deepShadowCol}
            texture={hairTexture}
          />
        )}
        {!isMohawk && isShavedNape && (
          <VoxelBlock
            position={[0, 0.214, -0.260]}
            size={[isShavedSides || isTrimmedSides ? 0.492 : 0.524, 0.102, 0.030]}
            color={deepShadowCol}
            texture={hairTexture}
          />
        )}

        {/* Crown-to-Forehead & Temple-to-Forehead Connection Bridges (Zero Scalp/Notch Gaps!) */}
        {!isMohawk && (
          <>
            <VoxelBlock
              position={[0, config.fringe === 'top_volume' ? 0.282 : 0.264, config.fringe === 'top_volume' ? 0.202 : 0.222]}
              size={[
                isShavedSides ? 0.376 : isTrimmedSides ? 0.422 : 0.468,
                config.fringe === 'top_volume' ? 0.068 : 0.076,
                0.118,
              ]}
              rotation={[config.fringe === 'top_volume' ? -0.14 : 0.16, 0, 0]}
              color={shadowCol}
              texture={hairTexture}
            />
            {isShavedSides && (
              <>
                <VoxelBlock position={[0.172, 0.246, 0.226]} size={[0.044, 0.062, 0.088]} rotation={[0.12, 0, 0]} color={deepShadowCol} texture={hairTexture} />
                <VoxelBlock position={[-0.172, 0.246, 0.226]} size={[0.044, 0.062, 0.088]} rotation={[0.12, 0, 0]} color={deepShadowCol} texture={hairTexture} />
              </>
            )}
          </>
        )}

        {/* Upper Side Cap Bases */}
        {!isShavedSides && isTrimmedSides && (
          <>
            <VoxelBlock position={[0.254, 0.218, -0.01]} size={[0.012, 0.085, 0.480]} color={deepShadowCol} texture={hairTexture} />
            <VoxelBlock position={[-0.254, 0.218, -0.01]} size={[0.012, 0.085, 0.480]} color={deepShadowCol} texture={hairTexture} />
            <VoxelBlock position={[0.216, 0.214, 0.224]} size={[0.068, 0.112, 0.086]} color={shadowCol} texture={hairTexture} />
            <VoxelBlock position={[-0.216, 0.214, 0.224]} size={[0.068, 0.112, 0.086]} color={shadowCol} texture={hairTexture} />
          </>
        )}
        {!isShavedSides && !isTrimmedSides && (
          <>
            <VoxelBlock position={[0.264, 0.132, 0.002]} size={[0.042, 0.228, 0.484]} color={deepShadowCol} texture={hairTexture} />
            <VoxelBlock position={[-0.264, 0.132, 0.002]} size={[0.042, 0.228, 0.484]} color={deepShadowCol} texture={hairTexture} />
            <VoxelBlock position={[0.224, 0.194, 0.205]} size={[0.092, 0.168, 0.106]} color={shadowCol} texture={hairTexture} />
            <VoxelBlock position={[-0.224, 0.194, 0.205]} size={[0.092, 0.168, 0.106]} color={shadowCol} texture={hairTexture} />
            <VoxelBlock position={[0.206, 0.168, 0.250]} size={[0.072, 0.104, 0.048]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[-0.206, 0.168, 0.250]} size={[0.072, 0.104, 0.048]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0.225, 0.165, -0.185]} size={[0.088, 0.185, 0.088]} color={deepShadowCol} texture={hairTexture} />
            <VoxelBlock position={[-0.225, 0.165, -0.185]} size={[0.088, 0.185, 0.088]} color={deepShadowCol} texture={hairTexture} />
          </>
        )}

        <BehindEarWrapLocks
          baseCol={baseCol}
          shadowCol={shadowCol}
          deepShadowCol={deepShadowCol}
          highlightCol={highlightCol}
          hairTexture={hairTexture}
          cardTexture={cardTexture}
          length={behindEarLength}
          shavedSides={isShavedSides || isTrimmedSides}
        />
      </group>

      {/* ===================================================================== */}
      {/* 2. SIDES: OVER-EAR DRAPES, CURLS, INWARD/OUTWARD FLIPS                */}
      {/* ===================================================================== */}
      {!isShavedSides && (
        <group name="nordic-sides">
          {config.sides !== 'tight' && config.sides !== 'trimmed' && (
            <>
              {/* Temple Flow HairCards (adapt backward/upward when swept_back / top_volume / full updo) */}
              <HairCard
                position={[0.258, 0.145, 0.168]}
                size={[0.072, 0.095]}
                direction={
                  config.fringe === 'swept_back' || config.fringe === 'top_volume' || isFullUpdo
                    ? [0.12, 0.36, -0.92]
                    : [0.16, -0.88, -0.44]
                }
                outward={[0.92, 0.08, 0.38]}
                color={highlightCol}
                texture={cardTexture}
                alphaType="feathered"
              />
              <HairCard
                position={[-0.258, 0.145, 0.168]}
                size={[0.072, 0.095]}
                direction={
                  config.fringe === 'swept_back' || config.fringe === 'top_volume' || isFullUpdo
                    ? [-0.12, 0.36, -0.92]
                    : [-0.16, -0.88, -0.44]
                }
                outward={[-0.92, 0.08, 0.38]}
                color={highlightCol}
                texture={cardTexture}
                alphaType="feathered"
              />

              {/* Left Side Over-Ear (downward & slightly outward/back with Hytale crossed X-cards) */}
              <VoxelBlock
                position={[isPoofy ? 0.286 : 0.278, 0.045, -0.015]}
                size={[isPoofy ? 0.072 : 0.056, 0.165, 0.165]}
                color={baseCol}
                texture={hairTexture}
              />
              <VoxelBlock
                position={[isPoofy ? 0.304 : 0.292, 0.02, -0.02]}
                size={[isPoofy ? 0.050 : 0.038, 0.115, 0.115]}
                color={highlightCol}
                texture={hairTexture}
              />
              <SculptedHairStrand
                position={[isPoofy ? 0.312 : 0.300, 0.035, 0.01]}
                size={[0.095, 0.15]}
                direction={[0.20, -0.95, -0.22]}
                outward={[1, 0, 0.10]}
                color={highlightCol}
                highlightColor={brightCol}
                longitudinalCurve={0.035}
                transverseArch={0.018}
                normalMapType={normalFlowType}
                normalStrength={2.0}
              />
              <HairCard
                position={[isPoofy ? 0.318 : 0.306, -0.030, -0.015]}
                size={[0.105, 0.118]}
                direction={[0.26, -0.93, -0.24]}
                outward={[1, 0, 0]}
                color={brightCol}
                texture={cardTexture}
                alphaType="feathered"
              />
              <HairCard
                position={[isPoofy ? 0.314 : 0.302, -0.032, -0.015]}
                size={[0.094, 0.115]}
                direction={[0.26, -0.93, -0.24]}
                outward={[1, 0, 0]}
                roll={0.54}
                color={highlightCol}
                texture={cardTexture}
                alphaType="wisps"
              />
              <HairCard
                position={[0.298, -0.040, 0.055]}
                size={[0.085, 0.108]}
                direction={[0.22, -0.95, -0.18]}
                outward={[0.92, 0, 0.38]}
                color={highlightCol}
                texture={cardTexture}
                alphaType="wisps"
              />

              {/* Right Side Over-Ear (asymmetrical if isAsymmetric) */}
              <VoxelBlock
                position={[isPoofy ? -0.286 : -0.278, isAsymmetric ? 0.068 : 0.045, -0.015]}
                size={[isPoofy ? 0.072 : 0.056, isAsymmetric ? 0.135 : 0.165, 0.165]}
                color={baseCol}
                texture={hairTexture}
              />
              <VoxelBlock
                position={[isPoofy ? -0.304 : -0.292, isAsymmetric ? 0.052 : 0.02, -0.02]}
                size={[isPoofy ? 0.050 : 0.038, isAsymmetric ? 0.095 : 0.115, 0.115]}
                color={highlightCol}
                texture={hairTexture}
              />
              <SculptedHairStrand
                position={[isPoofy ? -0.312 : -0.300, isAsymmetric ? 0.058 : 0.035, 0.01]}
                size={[0.095, isAsymmetric ? 0.12 : 0.15]}
                direction={[-0.20, -0.95, -0.22]}
                outward={[-1, 0, 0.10]}
                color={highlightCol}
                highlightColor={brightCol}
                longitudinalCurve={0.035}
                transverseArch={0.018}
                normalMapType={normalFlowType}
                normalStrength={2.0}
              />
              <HairCard
                position={[isPoofy ? -0.318 : -0.306, -0.030, -0.015]}
                size={[0.105, 0.118]}
                direction={[-0.26, -0.93, -0.24]}
                outward={[-1, 0, 0]}
                color={brightCol}
                texture={cardTexture}
                alphaType="feathered"
              />
              <HairCard
                position={[isPoofy ? -0.314 : -0.302, -0.032, -0.015]}
                size={[0.094, 0.115]}
                direction={[-0.26, -0.93, -0.24]}
                outward={[-1, 0, 0]}
                roll={-0.54}
                color={highlightCol}
                texture={cardTexture}
                alphaType="wisps"
              />
              <HairCard
                position={[-0.298, -0.040, 0.055]}
                size={[0.085, 0.108]}
                direction={[-0.22, -0.95, -0.18]}
                outward={[-0.92, 0, 0.38]}
                color={highlightCol}
                texture={cardTexture}
                alphaType="wisps"
              />

              {/* 45-degree Rear-Lateral Diagonal Transition Cards (bridges sides & back silhouette) */}
              {!isFullUpdo && (
                <>
                  <HairCard
                    position={[0.236, 0.045, -0.228]}
                    size={[0.095, 0.118]}
                    direction={[0.42, -0.82, -0.38]}
                    outward={[0.72, 0.10, -0.68]}
                    color={highlightCol}
                    texture={cardTexture}
                    alphaType="feathered"
                  />
                  <HairCard
                    position={[-0.236, 0.045, -0.228]}
                    size={[0.095, 0.118]}
                    direction={[-0.42, -0.82, -0.38]}
                    outward={[-0.72, 0.10, -0.68]}
                    color={highlightCol}
                    texture={cardTexture}
                    alphaType="feathered"
                  />
                  <HairCard
                    position={[0.228, -0.068, -0.224]}
                    size={[0.092, 0.112]}
                    direction={[0.38, -0.84, -0.38]}
                    outward={[0.70, 0.12, -0.70]}
                    roll={0.44}
                    color={brightCol}
                    texture={cardTexture}
                    alphaType="wisps"
                  />
                  <HairCard
                    position={[-0.228, -0.068, -0.224]}
                    size={[0.092, 0.112]}
                    direction={[-0.38, -0.84, -0.38]}
                    outward={[-0.70, 0.12, -0.70]}
                    roll={-0.44}
                    color={brightCol}
                    texture={cardTexture}
                    alphaType="wisps"
                  />
                </>
              )}
            </>
          )}

          {/* Irregular Trimmed Sides (for nordic_126) */}
          {isTrimmedSides && isAsymmetric && (
            <>
              <VoxelBlock position={[0.260, 0.12, 0.06]} size={[0.028, 0.08, 0.12]} rotation={[0, 0, -0.15]} color={baseCol} texture={hairTexture} />
              <VoxelBlock position={[-0.262, 0.15, -0.04]} size={[0.030, 0.09, 0.14]} rotation={[0, 0, 0.18]} color={highlightCol} texture={hairTexture} />
              <HairCard position={[0.270, 0.07, 0.04]} size={[0.058, 0.082]} direction={[0.28, -0.92, -0.26]} outward={[1, 0, 0.2]} color={brightCol} texture={cardTexture} alphaType="wisps" />
              <HairCard position={[-0.270, 0.09, -0.02]} size={[0.058, 0.088]} direction={[-0.28, -0.92, -0.26]} outward={[-1, 0, 0.2]} color={brightCol} texture={cardTexture} alphaType="wisps" />
            </>
          )}

          {/* Sideburns / Cheek Framing Locks */}
          {(config.sides === 'draped' || config.sides === 'wing') && !isFullUpdo && (
            <>
              <VoxelBlock position={[0.272, 0.015, 0.115]} size={[0.046, 0.165, 0.095]} color={baseCol} texture={hairTexture} />
              <VoxelBlock
                position={[-0.272, isAsymmetric ? -0.015 : 0.015, 0.115]}
                size={[0.046, isAsymmetric ? 0.205 : 0.165, 0.095]}
                color={baseCol}
                texture={hairTexture}
              />
              <HairCard
                position={[0.280, -0.06, 0.105]}
                size={[0.056, 0.096]}
                direction={[0.16, -0.95, 0.24]}
                outward={[0.55, 0, 0.84]}
                color={brightCol}
                texture={cardTexture}
                alphaType="tapered"
              />
              <HairCard
                position={[-0.280, isAsymmetric ? -0.095 : -0.06, 0.105]}
                size={[0.056, isAsymmetric ? 0.118 : 0.096]}
                direction={[-0.16, -0.95, 0.24]}
                outward={[-0.55, 0, 0.84]}
                color={brightCol}
                texture={cardTexture}
                alphaType="tapered"
              />
              <HairCard
                position={[0.288, -0.065, 0.115]}
                size={[0.074, 0.098]}
                direction={[0.18, -0.96, 0.20]}
                outward={[0.92, 0, 0.38]}
                roll={0.42}
                color={highlightCol}
                texture={cardTexture}
                alphaType="wisps"
              />
              <HairCard
                position={[-0.288, -0.065, 0.115]}
                size={[0.074, 0.098]}
                direction={[-0.18, -0.96, 0.20]}
                outward={[-0.92, 0, 0.38]}
                roll={-0.42}
                color={highlightCol}
                texture={cardTexture}
                alphaType="wisps"
              />

              {/* Extra long cheekbone tendrils for wispy long styles (#118, #123, #050) */}
              {config.fringe === 'wispy' && (config.length === 'shoulder' || config.length === 'waist') && (
                <>
                  <SculptedHairStrand
                    position={[0.242, -0.11, 0.165]}
                    size={[0.052, 0.175]}
                    direction={[0.14, -0.96, 0.24]}
                    outward={[0.55, 0, 0.84]}
                    color={highlightCol}
                    highlightColor={brightCol}
                    longitudinalCurve={0.03}
                    transverseArch={0.015}
                    normalMapType={normalFlowType}
                    taperFactor={0.45}
                  />
                  <SculptedHairStrand
                    position={[-0.242, isAsymmetric ? -0.145 : -0.11, 0.165]}
                    size={[0.052, isAsymmetric ? 0.21 : 0.175]}
                    direction={[-0.14, -0.96, 0.24]}
                    outward={[-0.55, 0, 0.84]}
                    color={highlightCol}
                    highlightColor={brightCol}
                    longitudinalCurve={0.03}
                    transverseArch={0.015}
                    normalMapType={normalFlowType}
                    taperFactor={0.45}
                  />
                </>
              )}
            </>
          )}

          {/* Flared Wing & Outward Curled Tips (#009, #014, #051, #148) */}
          {(config.sides === 'wing' || isFlared) && (
            <>
              <VoxelBlock
                position={[isInvertedMullet ? 0.312 : 0.296, 0.055, -0.04]}
                size={[isInvertedMullet ? 0.078 : 0.060, 0.145, 0.155]}
                rotation={[0, 0, isInvertedMullet ? -0.34 : -0.24]}
                color={baseCol}
                texture={hairTexture}
              />
              <VoxelBlock
                position={[isInvertedMullet ? -0.312 : -0.296, 0.055, -0.04]}
                size={[isInvertedMullet ? 0.078 : 0.060, 0.145, 0.155]}
                rotation={[0, 0, isInvertedMullet ? 0.34 : 0.24]}
                color={baseCol}
                texture={hairTexture}
              />
              {/* Upturned outward curled tip paddles */}
              {tipStyle === 'curled_out' && (
                <>
                  <VoxelBlock position={[0.318, -0.115, -0.015]} size={[0.064, 0.052, 0.140]} rotation={[0, 0, 0.58]} color={highlightCol} texture={hairTexture} />
                  <VoxelBlock position={[-0.318, -0.115, -0.015]} size={[0.064, 0.052, 0.140]} rotation={[0, 0, -0.58]} color={highlightCol} texture={hairTexture} />
                  <HairCard
                    position={[0.348, -0.105, 0.02]}
                    size={[0.088, 0.098]}
                    direction={[0.84, 0.52, 0.08]}
                    outward={[0.45, -0.25, 0.85]}
                    color={brightCol}
                    texture={cardTexture}
                    alphaType="tapered"
                  />
                  <HairCard
                    position={[-0.348, -0.105, 0.02]}
                    size={[0.088, 0.098]}
                    direction={[-0.84, 0.52, 0.08]}
                    outward={[-0.45, -0.25, 0.85]}
                    color={brightCol}
                    texture={cardTexture}
                    alphaType="tapered"
                  />
                </>
              )}
              <HairCard
                position={[0.324, 0.035, -0.04]}
                size={[0.098, 0.122]}
                direction={[0.80, -0.54, -0.24]}
                outward={[0.60, 0.35, 0.72]}
                color={brightCol}
                texture={cardTexture}
                alphaType="feathered"
              />
              <HairCard
                position={[-0.324, 0.035, -0.04]}
                size={[0.098, 0.122]}
                direction={[-0.80, -0.54, -0.24]}
                outward={[-0.60, 0.35, 0.72]}
                color={brightCol}
                texture={cardTexture}
                alphaType="feathered"
              />
            </>
          )}

          {/* Inward Curled Pageboy Tips (#147) */}
          {isCurledIn && (
            <group name="nordic-curled-in-sides">
              <VoxelBlock position={[0.252, -0.120, 0.015]} size={[0.055, 0.062, 0.175]} rotation={[0, 0, 0.42]} color={highlightCol} texture={hairTexture} />
              <VoxelBlock position={[-0.252, -0.120, 0.015]} size={[0.055, 0.062, 0.175]} rotation={[0, 0, -0.42]} color={highlightCol} texture={hairTexture} />
              <SculptedHairStrand
                position={[0.244, -0.145, 0.045]}
                size={[0.095, 0.105]}
                direction={[-0.46, -0.85, 0.22]}
                outward={[0.88, -0.35, 0.30]}
                color={brightCol}
                highlightColor={brightCol}
                longitudinalCurve={-0.055}
                transverseArch={0.02}
                normalStrength={2.2}
              />
              <SculptedHairStrand
                position={[-0.244, -0.145, 0.045]}
                size={[0.095, 0.105]}
                direction={[0.46, -0.85, 0.22]}
                outward={[-0.88, -0.35, 0.30]}
                color={brightCol}
                highlightColor={brightCol}
                longitudinalCurve={-0.055}
                transverseArch={0.02}
                normalStrength={2.2}
              />
            </group>
          )}

          {/* Curly Side Ringlets (for full curly medium/shoulder/waist styles) */}
          {isCurly && !isCurledTipsOnly && config.length !== 'short' && (
            <group name="nordic-curly-sides">
              <VoxelBlock position={[0.298, 0.08, 0.04]} size={[0.058, 0.085, 0.085]} rotation={[0.18, 0.25, -0.15]} color={highlightCol} texture={hairTexture} />
              <VoxelBlock position={[0.312, -0.02, -0.02]} size={[0.062, 0.088, 0.088]} rotation={[-0.22, 0.15, -0.12]} color={baseCol} texture={hairTexture} />
              <VoxelBlock position={[0.296, -0.11, 0.06]} size={[0.056, 0.085, 0.082]} rotation={[0.24, -0.18, -0.18]} color={brightCol} texture={hairTexture} />

              <VoxelBlock position={[-0.298, isAsymmetric ? 0.04 : 0.08, 0.04]} size={[0.058, 0.085, 0.085]} rotation={[0.22, -0.25, 0.15]} color={highlightCol} texture={hairTexture} />
              <VoxelBlock position={[-0.312, -0.04, -0.02]} size={[0.062, 0.088, 0.088]} rotation={[-0.18, -0.15, 0.12]} color={baseCol} texture={hairTexture} />
              <VoxelBlock position={[-0.296, isAsymmetric ? -0.15 : -0.11, 0.06]} size={[0.056, 0.085, 0.082]} rotation={[0.20, 0.18, 0.18]} color={brightCol} texture={hairTexture} />

              <HairCard position={[0.316, -0.08, 0.02]} size={[0.076, 0.098]} direction={[0.35, -0.90, 0.24]} outward={[0.94, 0, 0.34]} color={brightCol} texture={cardTexture} alphaType="wisps" />
              <HairCard position={[-0.316, -0.08, 0.02]} size={[0.076, 0.098]} direction={[-0.35, -0.90, 0.24]} outward={[-0.94, 0, 0.34]} color={brightCol} texture={cardTexture} alphaType="wisps" />

              {(config.length === 'shoulder' || config.length === 'waist') && (
                <>
                  <VoxelBlock position={[0.288, -0.21, -0.01]} size={[0.060, 0.092, 0.092]} rotation={[0.30, 0.20, -0.15]} color={shadowCol} texture={hairTexture} />
                  <VoxelBlock position={[-0.288, -0.22, -0.01]} size={[0.060, 0.092, 0.092]} rotation={[-0.26, -0.20, 0.15]} color={shadowCol} texture={hairTexture} />
                  <SculptedHairStrand position={[0.302, -0.23, 0.05]} size={[0.075, 0.125]} direction={[0.24, -0.95, 0.18]} outward={[0.94, 0, 0.34]} color={brightCol} highlightColor={brightCol} longitudinalCurve={0.055} transverseArch={0.025} normalMapType="curly" normalStrength={2.4} />
                  <SculptedHairStrand position={[-0.302, -0.23, 0.05]} size={[0.075, 0.125]} direction={[-0.24, -0.95, 0.18]} outward={[-0.94, 0, 0.34]} color={brightCol} highlightColor={brightCol} longitudinalCurve={0.055} transverseArch={0.025} normalMapType="curly" normalStrength={2.4} />
                </>
              )}
            </group>
          )}
        </group>
      )}

      {/* ===================================================================== */}
      {/* 3. FOREHEAD FRINGE & FRONT SILHOUETTE (Connected & Brow-Safe >=0.115) */}
      {/* ===================================================================== */}
      <group name="nordic-front-fringe">
        {/* Parted Curtain (Supports center_soft, center_sharp, deep_side) */}
        {config.fringe === 'parted' && (
          <>
            {/* Seamless Crown-to-Hairline Root Bridge */}
            <VoxelBlock
              position={[partStyle === 'deep_side' ? -0.068 : -0.095, 0.242, 0.258]}
              size={[partStyle === 'deep_side' ? 0.235 : 0.190, 0.088, 0.052]}
              color={shadowCol}
              texture={hairTexture}
            />
            <VoxelBlock
              position={[partStyle === 'deep_side' ? 0.128 : 0.095, 0.242, 0.258]}
              size={[partStyle === 'deep_side' ? 0.145 : 0.190, 0.088, 0.052]}
              color={shadowCol}
              texture={hairTexture}
            />

            {/* Left Curtain (Fuller across upper & mid forehead down to y = 0.120) */}
            <VoxelBlock
              position={[partStyle === 'deep_side' ? -0.055 : -0.092, 0.186, 0.268]}
              size={[partStyle === 'deep_side' ? 0.215 : 0.155, 0.098, 0.044]}
              color={baseCol}
              texture={hairTexture}
            />
            <VoxelBlock
              position={[partStyle === 'deep_side' ? -0.072 : -0.106, 0.148, 0.280]}
              size={[partStyle === 'deep_side' ? 0.185 : 0.132, 0.056, 0.036]}
              color={highlightCol}
              texture={hairTexture}
            />
            {!isShavedSides && (
              <VoxelBlock position={[-0.172, 0.156, 0.268]} size={[0.078, 0.076, 0.040]} color={baseCol} texture={hairTexture} />
            )}
            <SculptedHairStrand
              position={[partStyle === 'deep_side' ? -0.065 : -0.096, 0.150, 0.292]}
              size={[partStyle === 'deep_side' ? 0.135 : 0.102, 0.062]}
              direction={[-0.44, -0.88, 0.18]}
              outward={[-0.14, 0.12, 0.98]}
              color={highlightCol}
              highlightColor={brightCol}
              longitudinalCurve={0.030}
              transverseArch={0.014}
              normalMapType={normalFlowType}
              alphaType="fringe"
              alphaTest={0.38}
            />
            <HairCard position={[-0.048, 0.146, 0.292]} size={[0.068, 0.054]} direction={[-0.38, -0.90, 0.22]} outward={[-0.08, 0.14, 0.98]} color={brightCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[-0.118, 0.145, 0.288]} size={[0.072, 0.054]} direction={[-0.48, -0.85, 0.20]} outward={[-0.22, 0.14, 0.96]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            {!isShavedSides && (
              <HairCard position={[-0.178, 0.145, 0.278]} size={[0.066, 0.056]} direction={[-0.56, -0.80, 0.20]} outward={[-0.42, 0.14, 0.90]} color={brightCol} texture={cardTexture} alphaType="feathered" />
            )}

            {/* Right Curtain */}
            <VoxelBlock
              position={[partStyle === 'deep_side' ? 0.122 : 0.092, 0.186, 0.268]}
              size={[partStyle === 'deep_side' ? 0.115 : 0.155, 0.098, 0.044]}
              color={baseCol}
              texture={hairTexture}
            />
            <VoxelBlock
              position={[partStyle === 'deep_side' ? 0.134 : 0.106, 0.148, 0.280]}
              size={[partStyle === 'deep_side' ? 0.098 : 0.132, 0.056, 0.036]}
              color={highlightCol}
              texture={hairTexture}
            />
            {!isShavedSides && (
              <VoxelBlock position={[0.172, 0.156, 0.268]} size={[0.078, 0.076, 0.040]} color={baseCol} texture={hairTexture} />
            )}
            <SculptedHairStrand
              position={[partStyle === 'deep_side' ? 0.136 : 0.096, 0.150, 0.292]}
              size={[partStyle === 'deep_side' ? 0.088 : 0.102, 0.062]}
              direction={[0.44, -0.88, 0.18]}
              outward={[0.14, 0.12, 0.98]}
              color={highlightCol}
              highlightColor={brightCol}
              longitudinalCurve={0.030}
              transverseArch={0.014}
              normalMapType={normalFlowType}
              alphaType="fringe"
              alphaTest={0.38}
            />
            <HairCard position={[partStyle === 'deep_side' ? 0.105 : 0.048, 0.146, 0.292]} size={[0.068, 0.054]} direction={[0.38, -0.90, 0.22]} outward={[0.08, 0.14, 0.98]} color={brightCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[0.118, 0.145, 0.288]} size={[0.072, 0.054]} direction={[0.48, -0.85, 0.20]} outward={[0.22, 0.14, 0.96]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            {!isShavedSides && (
              <HairCard position={[0.178, 0.145, 0.278]} size={[0.066, 0.056]} direction={[0.56, -0.80, 0.20]} outward={[0.42, 0.14, 0.90]} color={brightCol} texture={cardTexture} alphaType="feathered" />
            )}
          </>
        )}

        {/* Straight Horizontal Crop (Lush Forehead Band, Zero Gaps, Brow-Safe >=0.116) */}
        {config.fringe === 'straight' && (
          <>
            <VoxelBlock
              position={[0, 0.244, 0.258]}
              size={[isShavedSides ? 0.368 : isTrimmedSides ? 0.415 : 0.448, 0.088, 0.050]}
              color={shadowCol}
              texture={hairTexture}
            />
            <VoxelBlock
              position={[0, 0.194, 0.269]}
              size={[isShavedSides ? 0.356 : isTrimmedSides ? 0.398 : 0.432, 0.092, 0.044]}
              color={baseCol}
              texture={hairTexture}
            />
            <VoxelBlock
              position={[0, 0.150, 0.280]}
              size={[isShavedSides ? 0.336 : 0.396, 0.062, 0.036]}
              color={highlightCol}
              texture={hairTexture}
            />
            {/* Stepped 1-voxel front locks for tactile relief */}
            <VoxelBlock position={[-0.115, 0.144, 0.287]} size={[0.092, 0.048, 0.028]} color={highlightCol} texture={hairTexture} />
            <VoxelBlock position={[0.0, 0.146, 0.288]} size={[0.102, 0.046, 0.028]} color={brightCol} texture={hairTexture} />
            <VoxelBlock position={[0.115, 0.144, 0.287]} size={[0.092, 0.048, 0.028]} color={highlightCol} texture={hairTexture} />
            {!isShavedSides && (
              <>
                <VoxelBlock position={[-0.195, 0.156, 0.264]} size={[0.062, 0.076, 0.040]} color={baseCol} texture={hairTexture} />
                <VoxelBlock position={[0.195, 0.156, 0.264]} size={[0.062, 0.076, 0.040]} color={baseCol} texture={hairTexture} />
              </>
            )}
            <SculptedHairStrand
              position={[0, 0.146, 0.292]}
              size={[0.28, 0.054]}
              direction={[0, -0.97, 0.24]}
              outward={[0, 0.15, 0.98]}
              color={brightCol}
              longitudinalCurve={0.015}
              transverseArch={0.010}
              alphaType="fringe"
              alphaTest={0.38}
            />
            <HairCard position={[-0.142, 0.145, 0.290]} size={[0.078, 0.054]} direction={[-0.10, -0.97, 0.22]} outward={[-0.16, 0.14, 0.98]} color={highlightCol} texture={cardTexture} alphaType="fringe" />
            <HairCard position={[-0.070, 0.144, 0.294]} size={[0.082, 0.054]} direction={[-0.04, -0.97, 0.24]} outward={[-0.06, 0.14, 0.99]} color={brightCol} texture={cardTexture} alphaType="fringe" />
            <HairCard position={[0, 0.144, 0.295]} size={[0.090, 0.054]} direction={[0, -0.97, 0.24]} outward={[0, 0.14, 0.99]} color={brightCol} texture={cardTexture} alphaType="fringe" />
            <HairCard position={[0.070, 0.144, 0.294]} size={[0.082, 0.054]} direction={[0.04, -0.97, 0.24]} outward={[0.06, 0.14, 0.99]} color={brightCol} texture={cardTexture} alphaType="fringe" />
            <HairCard position={[0.142, 0.145, 0.290]} size={[0.078, 0.054]} direction={[0.10, -0.97, 0.22]} outward={[0.16, 0.14, 0.98]} color={highlightCol} texture={cardTexture} alphaType="fringe" />
          </>
        )}

        {/* Long Swept Side Fringe / Deep Side Part (Connected on Both Temples!) */}
        {config.fringe === 'long_sweep' && (
          <>
            {/* Full Crown-to-Hairline Anchor Span */}
            <VoxelBlock
              position={[0, 0.246, 0.258]}
              size={[isShavedSides ? 0.368 : isTrimmedSides ? 0.415 : 0.448, 0.086, 0.050]}
              color={shadowCol}
              texture={hairTexture}
            />
            {/* Right-side tuck from the deep side part */}
            <VoxelBlock
              position={[0.148, 0.194, 0.268]}
              size={[isShavedSides ? 0.095 : 0.135, 0.088, 0.042]}
              color={baseCol}
              texture={hairTexture}
            />
            <VoxelBlock
              position={[0.166, 0.156, 0.276]}
              size={[0.085, 0.062, 0.034]}
              rotation={[0, 0, 0.12]}
              color={highlightCol}
              texture={hairTexture}
            />

            {/* Primary Swept Curtain flowing from +0.08 across to -0.21 */}
            <VoxelBlock
              position={[-0.025, 0.192, 0.270]}
              size={[partStyle === 'deep_side' ? 0.245 : 0.215, 0.096, 0.044]}
              rotation={[0, 0, -0.06]}
              color={baseCol}
              texture={hairTexture}
            />
            <VoxelBlock
              position={[-0.072, 0.152, 0.281]}
              size={[partStyle === 'deep_side' ? 0.210 : 0.180, 0.064, 0.036]}
              rotation={[0, 0, -0.10]}
              color={highlightCol}
              texture={hairTexture}
            />
            {!isShavedSides && (
              <VoxelBlock position={[-0.178, 0.160, 0.268]} size={[0.078, 0.082, 0.040]} color={baseCol} texture={hairTexture} />
            )}
            <SculptedHairStrand
              position={[-0.085, 0.148, 0.292]}
              size={[partStyle === 'deep_side' ? 0.158 : 0.132, 0.062]}
              direction={[-0.58, -0.78, 0.22]}
              outward={[-0.10, 0.14, 0.98]}
              color={highlightCol}
              highlightColor={brightCol}
              longitudinalCurve={0.036}
              transverseArch={0.018}
              normalMapType={normalFlowType}
              alphaType="tapered"
              alphaTest={0.38}
            />
            <HairCard position={[0.015, 0.152, 0.292]} size={[0.084, 0.054]} direction={[-0.62, -0.75, 0.22]} outward={[0.02, 0.14, 0.99]} color={brightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[-0.062, 0.146, 0.294]} size={[0.086, 0.056]} direction={[-0.58, -0.78, 0.22]} outward={[-0.10, 0.14, 0.98]} color={brightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[-0.145, 0.146, 0.284]} size={[0.078, 0.058]} direction={[-0.52, -0.82, 0.22]} outward={[-0.32, 0.14, 0.94]} color={highlightCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[0.158, 0.150, 0.282]} size={[0.068, 0.054]} direction={[0.42, -0.88, 0.20]} outward={[0.28, 0.14, 0.95]} color={highlightCol} texture={cardTexture} alphaType="wisps" />
          </>
        )}

        {/* Swept Back (Natural Rounded Forehead Hairline Sweeping Smoothly Into Crown!) */}
        {config.fringe === 'swept_back' && (
          <>
            <VoxelBlock
              position={[0, 0.278, 0.236]}
              size={[isShavedSides ? 0.368 : isTrimmedSides ? 0.415 : 0.448, 0.084, 0.092]}
              rotation={[-0.24, 0, 0]}
              color={baseCol}
              texture={hairTexture}
            />
            <VoxelBlock
              position={[0, 0.224, 0.264]}
              size={[isShavedSides ? 0.354 : isTrimmedSides ? 0.402 : 0.432, 0.086, 0.044]}
              color={shadowCol}
              texture={hairTexture}
            />
            {/* Center contoured hairline peak & temple tapers (bottom ~0.168 / ~0.152) */}
            <VoxelBlock position={[0, 0.198, 0.272]} size={[0.145, 0.056, 0.036]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[-0.162, 0.194, 0.266]} size={[0.082, 0.078, 0.040]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0.162, 0.194, 0.266]} size={[0.082, 0.078, 0.040]} color={baseCol} texture={hairTexture} />

            <SculptedHairStrand
              position={[0, 0.276, 0.262]}
              size={[0.165, 0.088]}
              direction={[0, 0.72, -0.69]}
              outward={[0, 0.65, 0.76]}
              color={brightCol}
              highlightColor={brightCol}
              longitudinalCurve={0.032}
              transverseArch={0.018}
              normalMapType={normalFlowType}
              alphaType="feathered"
              pointUp
            />
            <HairCard position={[-0.115, 0.266, 0.266]} size={[0.090, 0.078]} direction={[-0.22, 0.68, -0.70]} outward={[-0.25, 0.65, 0.72]} color={highlightCol} texture={cardTexture} alphaType="wisps" pointUp />
            <HairCard position={[0, 0.292, 0.258]} size={[0.112, 0.080]} direction={[0, 0.62, -0.78]} outward={[0, 0.75, 0.66]} color={brightCol} texture={cardTexture} alphaType="feathered" pointUp />
            <HairCard position={[0.115, 0.266, 0.266]} size={[0.090, 0.078]} direction={[0.22, 0.68, -0.70]} outward={[0.25, 0.65, 0.72]} color={highlightCol} texture={cardTexture} alphaType="wisps" pointUp />
            <HairCard position={[-0.172, 0.214, 0.272]} size={[0.070, 0.074]} direction={[-0.35, 0.62, -0.70]} outward={[-0.42, 0.45, 0.78]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
            <HairCard position={[0.172, 0.214, 0.272]} size={[0.070, 0.074]} direction={[0.35, 0.62, -0.70]} outward={[0.42, 0.45, 0.78]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
          </>
        )}

        {/* Top Volume / Norse Battle Quiff (Rooted Hairline Anchor + Tall Quiff) */}
        {config.fringe === 'top_volume' && !isMohawk && (
          <>
            {/* Solid Forehead Hairline Under-Anchor so Quiff Never Hovers */}
            <VoxelBlock
              position={[0, 0.226, 0.258]}
              size={[isShavedSides ? 0.352 : isTrimmedSides ? 0.398 : 0.428, 0.084, 0.052]}
              color={shadowCol}
              texture={hairTexture}
            />
            <VoxelBlock position={[-0.155, 0.206, 0.258]} size={[0.084, 0.078, 0.044]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0.155, 0.206, 0.258]} size={[0.084, 0.078, 0.044]} color={baseCol} texture={hairTexture} />

            <VoxelBlock
              position={[0, isPoofy || isLongMullet ? 0.286 : 0.272, 0.24]}
              size={[0.32, isPoofy || isLongMullet ? 0.145 : 0.125, 0.165]}
              rotation={[-0.12, 0, 0]}
              color={baseCol}
              texture={hairTexture}
            />
            <VoxelBlock
              position={[0, isPoofy || isLongMullet ? 0.345 : 0.328, 0.20]}
              size={[0.28, isPoofy || isLongMullet ? 0.130 : 0.11, 0.165]}
              rotation={[-0.18, 0, 0]}
              color={highlightCol}
              texture={hairTexture}
            />
            <VoxelBlock position={[-0.10, 0.305, 0.22]} size={[0.12, 0.095, 0.14]} rotation={[-0.14, 0.08, 0.10]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0.10, 0.305, 0.22]} size={[0.12, 0.095, 0.14]} rotation={[-0.14, -0.08, -0.10]} color={baseCol} texture={hairTexture} />

            {/* Curly Top Ringlets (#132) */}
            {isCurly && (
              <>
                <VoxelBlock position={[-0.08, 0.375, 0.22]} size={[0.095, 0.075, 0.095]} rotation={[0.22, 0.25, 0.18]} color={brightCol} texture={hairTexture} />
                <VoxelBlock position={[0.075, 0.382, 0.19]} size={[0.095, 0.080, 0.095]} rotation={[-0.20, -0.22, -0.16]} color={highlightCol} texture={hairTexture} />
                <VoxelBlock position={[0, 0.398, 0.11]} size={[0.115, 0.085, 0.105]} rotation={[0.18, 0.30, 0]} color={brightCol} texture={hairTexture} />
              </>
            )}

            {/* Lower-to-Crest Bridging Quiff Cards */}
            <HairCard position={[0, 0.275, 0.272]} size={[0.130, 0.088]} direction={[0, 0.90, -0.44]} outward={[0, 0.40, 0.92]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
            <HairCard position={[-0.088, 0.305, 0.248]} size={[0.086, 0.085]} direction={[-0.18, 0.86, -0.48]} outward={[-0.25, 0.45, 0.86]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
            <HairCard position={[0.088, 0.305, 0.248]} size={[0.086, 0.085]} direction={[0.18, 0.86, -0.48]} outward={[0.25, 0.45, 0.86]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />

            <SculptedHairStrand
              position={[0, 0.365, 0.21]}
              size={[0.15, 0.11]}
              direction={[0, 0.86, -0.50]}
              outward={[0, 0.48, 0.88]}
              color={brightCol}
              longitudinalCurve={0.04}
              transverseArch={0.02}
              normalMapType={normalFlowType}
              alphaType="tapered"
              alphaTest={0.38}
              pointUp
            />
            <HairCard position={[-0.145, 0.244, 0.274]} size={[0.070, 0.080]} direction={[-0.32, 0.72, -0.62]} outward={[-0.36, 0.35, 0.86]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
            <HairCard position={[0.145, 0.244, 0.274]} size={[0.070, 0.080]} direction={[0.32, 0.72, -0.62]} outward={[0.36, 0.35, 0.86]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
            <HairCard position={[-0.095, 0.358, 0.215]} size={[0.082, 0.092]} direction={[-0.24, 0.80, -0.55]} outward={[-0.28, 0.55, 0.78]} color={brightCol} texture={cardTexture} alphaType="feathered" pointUp />
            <HairCard position={[0.095, 0.358, 0.215]} size={[0.082, 0.092]} direction={[0.24, 0.80, -0.55]} outward={[0.28, 0.55, 0.78]} color={brightCol} texture={cardTexture} alphaType="feathered" pointUp />
            <HairCard position={[0, 0.385, 0.165]} size={[0.114, 0.100]} direction={[0, 0.70, -0.71]} outward={[0, 0.72, 0.69]} color={highlightCol} texture={cardTexture} alphaType="wisps" pointUp />
            <HairCard position={[0, 0.392, 0.185]} size={[0.105, 0.095]} direction={[0, 0.74, -0.67]} outward={[0, 0.70, 0.71]} roll={0.62} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
          </>
        )}

        {/* Wispy Jagged Locks (Connected Crown-to-Forehead + Staggered Jagged Strands, Brow-Safe) */}
        {config.fringe === 'wispy' && (
          <>
            <VoxelBlock
              position={[0, 0.246, 0.258]}
              size={[isShavedSides ? 0.368 : isTrimmedSides ? 0.415 : 0.448, 0.086, 0.050]}
              color={shadowCol}
              texture={hairTexture}
            />
            <VoxelBlock position={[-0.132, 0.186, 0.268]} size={[0.105, 0.094, 0.042]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[-0.025, 0.194, 0.270]} size={[0.105, 0.092, 0.042]} color={shadowCol} texture={hairTexture} />
            <VoxelBlock position={[0.098, isAsymmetric ? 0.198 : 0.188, 0.268]} size={[0.115, 0.088, 0.042]} color={baseCol} texture={hairTexture} />
            {!isShavedSides && (
              <>
                <VoxelBlock position={[-0.186, 0.166, 0.266]} size={[0.068, 0.088, 0.038]} color={highlightCol} texture={hairTexture} />
                <VoxelBlock position={[0.186, isAsymmetric ? 0.178 : 0.166, 0.266]} size={[0.068, 0.084, 0.038]} color={highlightCol} texture={hairTexture} />
              </>
            )}

            <SculptedHairStrand
              position={[-0.082, tipStyle === 'jagged' ? 0.152 : 0.148, 0.288]}
              size={[0.082, 0.060]}
              direction={[-0.30, -0.92, 0.24]}
              outward={[-0.12, 0.14, 0.98]}
              color={highlightCol}
              highlightColor={brightCol}
              longitudinalCurve={0.028}
              transverseArch={0.014}
              alphaType="wisps"
              alphaTest={0.38}
            />
            <SculptedHairStrand
              position={[0.082, isAsymmetric ? 0.158 : 0.148, 0.288]}
              size={[0.082, isAsymmetric ? 0.054 : 0.060]}
              direction={[0.26, -0.94, 0.22]}
              outward={[0.12, 0.14, 0.98]}
              color={highlightCol}
              highlightColor={brightCol}
              longitudinalCurve={0.028}
              transverseArch={0.014}
              alphaType="wisps"
              alphaTest={0.38}
            />
            <HairCard position={[-0.155, 0.148, 0.282]} size={[0.060, 0.056]} direction={[-0.36, -0.90, 0.24]} outward={[-0.34, 0.14, 0.93]} color={highlightCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[-0.038, 0.146, 0.292]} size={[0.058, 0.056]} direction={[-0.22, -0.94, 0.24]} outward={[-0.08, 0.14, 0.98]} color={brightCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[0.026, 0.150, 0.290]} size={[0.056, 0.054]} direction={[0.18, -0.95, 0.24]} outward={[0.06, 0.14, 0.99]} color={brightCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[0.148, isAsymmetric ? 0.156 : 0.148, 0.282]} size={[0.060, 0.054]} direction={[0.38, -0.90, 0.22]} outward={[0.34, 0.14, 0.93]} color={highlightCol} texture={cardTexture} alphaType="wisps" />
          </>
        )}

        {/* Twin Front Accent Braids (With Lush Connected Forehead Curtains + Outer Temple Braids!) */}
        {config.fringe === 'twin_front_braids' && (
          <>
            {/* Connected Forehead Curtain Underlay */}
            <VoxelBlock
              position={[0, 0.244, 0.258]}
              size={[isShavedSides ? 0.368 : isTrimmedSides ? 0.415 : 0.448, 0.086, 0.050]}
              color={shadowCol}
              texture={hairTexture}
            />
            <VoxelBlock position={[-0.088, 0.184, 0.268]} size={[0.145, 0.094, 0.042]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0.088, 0.184, 0.268]} size={[0.145, 0.094, 0.042]} color={baseCol} texture={hairTexture} />
            <HairCard position={[-0.062, 0.146, 0.288]} size={[0.068, 0.056]} direction={[-0.36, -0.90, 0.22]} outward={[-0.10, 0.14, 0.98]} color={brightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0.062, 0.146, 0.288]} size={[0.068, 0.056]} direction={[0.36, -0.90, 0.22]} outward={[0.10, 0.14, 0.98]} color={brightCol} texture={cardTexture} alphaType="feathered" />

            {/* Left Braid Root Pad + Proud Polygonal Braid framing outer cheek */}
            <VoxelBlock position={[-0.194, 0.214, 0.276]} size={[0.064, 0.072, 0.048]} color={baseCol} texture={hairTexture} />
            <HairCard position={[-0.196, 0.175, 0.296]} size={[0.048, 0.068]} direction={[-0.08, -0.96, 0.24]} outward={[-0.22, 0.12, 0.97]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <PolygonalBraid3D
              position={[-0.204, 0.082, 0.292]}
              rotation={[0.10, 0, -0.06]}
              radius={0.029}
              height={0.26}
              linksCount={4}
              taper={0.82}
              color={baseCol}
              highlightColor={highlightCol}
              showBead={config.ornament !== 'none'}
              beadColor={ornamentColor}
              beadPosition={0.88}
            />
            <HairCard position={[-0.212, -0.015, 0.304]} size={[0.042, 0.065]} direction={[-0.10, -0.97, 0.20]} outward={[-0.25, 0, 0.96]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[-0.214, -0.065, 0.308]} size={[0.044, 0.064]} direction={[-0.10, -0.97, 0.20]} outward={[-0.25, 0, 0.96]} color={brightCol} texture={cardTexture} alphaType="tapered" />

            {/* Right Braid Root Pad + Proud Polygonal Braid framing outer cheek */}
            <VoxelBlock position={[0.194, 0.214, 0.276]} size={[0.064, 0.072, 0.048]} color={baseCol} texture={hairTexture} />
            <HairCard position={[0.196, 0.175, 0.296]} size={[0.048, 0.068]} direction={[0.08, -0.96, 0.24]} outward={[0.22, 0.12, 0.97]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <PolygonalBraid3D
              position={[0.204, 0.082, 0.292]}
              rotation={[0.10, 0, 0.06]}
              radius={0.029}
              height={0.26}
              linksCount={4}
              taper={0.82}
              color={baseCol}
              highlightColor={highlightCol}
              showBead={config.ornament !== 'none'}
              beadColor={ornamentColor}
              beadPosition={0.88}
            />
            <HairCard position={[0.212, -0.015, 0.304]} size={[0.042, 0.065]} direction={[0.10, -0.97, 0.20]} outward={[0.25, 0, 0.96]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0.214, -0.065, 0.308]} size={[0.044, 0.064]} direction={[0.10, -0.97, 0.20]} outward={[0.25, 0, 0.96]} color={brightCol} texture={cardTexture} alphaType="tapered" />

            {ornamentStyle === 'metallic_pendants' && (
              <>
                <mesh position={[-0.216, -0.078, 0.312]} castShadow>
                  <octahedronGeometry args={[0.025, 0]} />
                  <meshStandardMaterial color={silverCol} metalness={0.88} roughness={0.22} />
                </mesh>
                <mesh position={[0.216, -0.078, 0.312]} castShadow>
                  <octahedronGeometry args={[0.025, 0]} />
                  <meshStandardMaterial color={silverCol} metalness={0.88} roughness={0.22} />
                </mesh>
              </>
            )}
          </>
        )}

        {/* Twisted Front Locks (Full Forehead Parted Base + Swept Twisted Locks) */}
        {config.fringe === 'twisted_front' && (
          <>
            <VoxelBlock
              position={[0, 0.244, 0.258]}
              size={[isShavedSides ? 0.368 : isTrimmedSides ? 0.415 : 0.448, 0.086, 0.050]}
              color={shadowCol}
              texture={hairTexture}
            />
            <VoxelBlock position={[-0.088, 0.184, 0.268]} size={[0.142, 0.092, 0.042]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0.088, 0.184, 0.268]} size={[0.142, 0.092, 0.042]} color={baseCol} texture={hairTexture} />

            {/* Upper & Lower Sculpted Twist Segments Sweeping Outward */}
            <VoxelBlock position={[-0.135, 0.214, 0.278]} size={[0.062, 0.086, 0.042]} rotation={[0, 0, 0.26]} color={highlightCol} texture={hairTexture} />
            <VoxelBlock position={[-0.172, 0.158, 0.276]} size={[0.056, 0.078, 0.040]} rotation={[0, 0, 0.14]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0.135, 0.214, 0.278]} size={[0.062, 0.086, 0.042]} rotation={[0, 0, -0.26]} color={highlightCol} texture={hairTexture} />
            <VoxelBlock position={[0.172, 0.158, 0.276]} size={[0.056, 0.078, 0.040]} rotation={[0, 0, -0.14]} color={baseCol} texture={hairTexture} />

            <HairCard position={[-0.060, 0.146, 0.288]} size={[0.066, 0.054]} direction={[-0.36, -0.90, 0.22]} outward={[-0.10, 0.14, 0.98]} color={brightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0.060, 0.146, 0.288]} size={[0.066, 0.054]} direction={[0.36, -0.90, 0.22]} outward={[0.10, 0.14, 0.98]} color={brightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[-0.178, 0.145, 0.282]} size={[0.058, 0.056]} direction={[-0.22, -0.94, 0.24]} outward={[-0.36, 0.12, 0.92]} color={brightCol} texture={cardTexture} alphaType="tapered" />
            <HairCard position={[0.178, 0.145, 0.282]} size={[0.058, 0.056]} direction={[0.22, -0.94, 0.24]} outward={[0.36, 0.12, 0.92]} color={brightCol} texture={cardTexture} alphaType="tapered" />
          </>
        )}

        {/* Leather / Metal / Braided Hair Browband (With Full Hair Underlay + Peeking Bangs!) */}
        {config.fringe === 'browband' && (
          <>
            {/* Solid Hair Foundation Behind & Above Browband */}
            <VoxelBlock
              position={[0, 0.236, 0.256]}
              size={[isShavedSides ? 0.368 : isTrimmedSides ? 0.415 : 0.448, 0.114, 0.048]}
              color={shadowCol}
              texture={hairTexture}
            />
            <VoxelBlock
              position={[0, 0.264, 0.266]}
              size={[isShavedSides ? 0.348 : isTrimmedSides ? 0.395 : 0.426, 0.066, 0.038]}
              color={baseCol}
              texture={hairTexture}
            />
            {/* Soft Fringe Locks Peeking Out Beneath Browband (Brow-Safe >= 0.116) */}
            <VoxelBlock position={[-0.095, 0.152, 0.268]} size={[0.142, 0.058, 0.038]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0.095, 0.152, 0.268]} size={[0.142, 0.058, 0.038]} color={baseCol} texture={hairTexture} />
            {!isShavedSides && (
              <>
                <VoxelBlock position={[-0.188, 0.172, 0.258]} size={[0.064, 0.088, 0.042]} color={baseCol} texture={hairTexture} />
                <VoxelBlock position={[0.188, 0.172, 0.258]} size={[0.064, 0.088, 0.042]} color={baseCol} texture={hairTexture} />
              </>
            )}

            {braidVariant === 'embedded_crown' ? (
              /* Front Braided Hair Headband (#139) */
              <group name="nordic-front-braid-headband">
                <PolygonalBraid3D
                  position={[0, 0.202, 0.296]}
                  rotation={[0, 0, Math.PI * 0.5]}
                  radius={0.030}
                  height={isShavedSides ? 0.37 : 0.42}
                  linksCount={6}
                  taper={1.0}
                  color={highlightCol}
                  highlightColor={brightCol}
                  showBead
                  beadColor={silverCol}
                  beadPosition={0.5}
                />
                <HairCard position={[-0.105, 0.146, 0.288]} size={[0.072, 0.054]} direction={[-0.26, -0.94, 0.22]} outward={[-0.20, 0.14, 0.97]} color={brightCol} texture={cardTexture} alphaType="wisps" />
                <HairCard position={[0.105, 0.146, 0.288]} size={[0.072, 0.054]} direction={[0.26, -0.94, 0.22]} outward={[0.20, 0.14, 0.97]} color={brightCol} texture={cardTexture} alphaType="wisps" />
              </group>
            ) : (
              /* Leather / Silver / Royal Circlet Browband (#085, #143) */
              <>
                <VoxelBlock
                  position={[0, 0.188, 0.276]}
                  size={[isShavedSides ? 0.368 : 0.432, ornamentStyle === 'fabric_ribbons' ? 0.040 : 0.028, 0.036]}
                  color={
                    ornamentStyle === 'fabric_ribbons'
                      ? ribbonCol
                      : config.ornament === 'silver' || ornamentStyle === 'crown_circlet'
                      ? silverCol
                      : leatherCol
                  }
                />
                {ornamentStyle === 'crown_circlet' && (
                  <mesh position={[0, 0.192, 0.298]} castShadow>
                    <octahedronGeometry args={[0.022, 0]} />
                    <meshStandardMaterial color="#38bdf8" metalness={0.5} roughness={0.12} emissive="#0284c7" emissiveIntensity={0.45} />
                  </mesh>
                )}
                <HairCard position={[-0.11, 0.232, 0.278]} size={[0.078, 0.058]} direction={[-0.20, 0.72, -0.66]} outward={[-0.20, 0.45, 0.87]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
                <HairCard position={[0.11, 0.232, 0.278]} size={[0.078, 0.058]} direction={[0.20, 0.72, -0.66]} outward={[0.20, 0.45, 0.87]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
                <HairCard position={[-0.092, 0.146, 0.284]} size={[0.074, 0.054]} direction={[-0.24, -0.94, 0.22]} outward={[-0.16, 0.14, 0.98]} color={brightCol} texture={cardTexture} alphaType="feathered" />
                <HairCard position={[0.092, 0.146, 0.284]} size={[0.074, 0.054]} direction={[0.24, -0.94, 0.22]} outward={[0.16, 0.14, 0.98]} color={brightCol} texture={cardTexture} alphaType="feathered" />
              </>
            )}
          </>
        )}
      </group>

      {/* ===================================================================== */}
      {/* 4. CROWN, PARTING GROOVES, MOHAWKS & TIED KNOTS/PONYTAILS             */}
      {/* ===================================================================== */}
      <group name="nordic-crown">
        {/* A. LOOSE STYLES CROWN VOLUME */}
        {!isMohawk &&
          config.knot !== 'warrior_bun' &&
          config.knot !== 'high_topknot' &&
          config.knot !== 'braided_bun' &&
          config.knot !== 'double_buns' &&
          config.ponytail !== 'high_warrior' &&
          config.ponytail !== 'braided' && (
            <group name="nordic-loose-crown">
              <VoxelBlock
                position={[0, isSleek ? 0.298 : 0.305, 0.01]}
                size={[
                  isShavedSides ? 0.36 : isTrimmedSides ? 0.40 : isPoofy ? 0.48 : 0.45,
                  isSleek ? 0.086 : isPoofy ? 0.125 : 0.105,
                  0.44,
                ]}
                rotation={[0.05, 0, 0]}
                color={baseCol}
                texture={hairTexture}
              />

              {/* Center Sharp Parting Groove (#006, #142) vs Deep Side Parting (#040, #144) vs Soft Part */}
              {partStyle === 'center_sharp' ? (
                <>
                  <VoxelBlock position={[-0.115, 0.335, 0.03]} size={[0.18, 0.082, 0.28]} rotation={[0.06, 0, 0.06]} color={highlightCol} texture={hairTexture} />
                  <VoxelBlock position={[0.115, 0.335, 0.03]} size={[0.18, 0.082, 0.28]} rotation={[0.06, 0, -0.06]} color={highlightCol} texture={hairTexture} />
                  <VoxelBlock position={[0, 0.355, 0.03]} size={[0.028, 0.022, 0.38]} color={deepShadowCol} texture={hairTexture} />
                </>
              ) : partStyle === 'deep_side' ? (
                <>
                  <VoxelBlock position={[-0.065, 0.352, 0.04]} size={[0.24, 0.095, 0.28]} rotation={[0.08, 0.08, 0.10]} color={highlightCol} texture={hairTexture} />
                  <VoxelBlock position={[0.135, 0.326, 0.02]} size={[0.12, 0.072, 0.24]} rotation={[0.06, -0.06, -0.08]} color={baseCol} texture={hairTexture} />
                  <VoxelBlock position={[0.080, 0.342, 0.04]} size={[0.024, 0.020, 0.32]} color={deepShadowCol} texture={hairTexture} />
                </>
              ) : (
                <>
                  <VoxelBlock
                    position={[-0.105, 0.342, 0.03]}
                    size={[isShavedSides ? 0.14 : isPoofy ? 0.195 : 0.175, 0.092, 0.25]}
                    rotation={[0.08, 0.06, 0.08]}
                    color={highlightCol}
                    texture={hairTexture}
                  />
                  <VoxelBlock
                    position={[0.105, 0.342, 0.03]}
                    size={[isShavedSides ? 0.14 : isPoofy ? 0.195 : 0.175, 0.092, 0.25]}
                    rotation={[0.08, -0.06, -0.08]}
                    color={highlightCol}
                    texture={hairTexture}
                  />
                  <VoxelBlock position={[0, 0.358, 0.05]} size={[0.185, 0.080, 0.24]} rotation={[0.06, 0, 0]} color={highlightCol} texture={hairTexture} />
                </>
              )}

              <VoxelBlock position={[0, 0.318, -0.14]} size={[isShavedSides ? 0.30 : 0.36, 0.092, 0.17]} rotation={[-0.10, 0, 0]} color={shadowCol} texture={hairTexture} />

              {/* Curly Crown Puff Clusters */}
              {isCurly && !isCurledTipsOnly && (
                <group name="nordic-curly-crown">
                  <VoxelBlock position={[-0.08, 0.376, 0.08]} size={[0.11, 0.076, 0.11]} rotation={[0.20, 0.18, 0.14]} color={brightCol} texture={hairTexture} />
                  <VoxelBlock position={[0.085, 0.374, 0.05]} size={[0.11, 0.076, 0.11]} rotation={[-0.18, -0.20, -0.14]} color={highlightCol} texture={hairTexture} />
                  <VoxelBlock position={[0, 0.382, -0.08]} size={[0.125, 0.082, 0.115]} rotation={[0.15, 0.28, 0]} color={brightCol} texture={hairTexture} />
                </group>
              )}

              {/* Disheveled Wild Crown Cowlick Spikes (#012, #048, #114, #115, #119, #120, #126) */}
              {isDisheveled && (
                <group name="nordic-disheveled-cowlicks">
                  <VoxelBlock position={[-0.08, 0.398, 0.04]} size={[0.056, 0.115, 0.056]} rotation={[0.35, 0.2, 0.42]} color={brightCol} texture={hairTexture} />
                  <VoxelBlock position={[0.09, 0.402, -0.03]} size={[0.052, 0.125, 0.052]} rotation={[-0.38, -0.15, -0.45]} color={highlightCol} texture={hairTexture} />
                  <VoxelBlock position={[0.02, 0.392, -0.12]} size={[0.058, 0.105, 0.058]} rotation={[-0.55, 0.25, -0.22]} color={brightCol} texture={hairTexture} />
                  {/* Root-to-Tip Cowlick Bridging Cards */}
                  <HairCard position={[-0.06, 0.388, 0.04]} size={[0.084, 0.102]} direction={[-0.45, 0.84, 0.30]} outward={[-0.25, 0.55, 0.79]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
                  <HairCard position={[0.07, 0.392, -0.02]} size={[0.084, 0.104]} direction={[0.42, 0.86, -0.28]} outward={[0.35, 0.50, 0.79]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
                  <HairCard position={[0.01, 0.380, -0.10]} size={[0.086, 0.100]} direction={[0.10, 0.82, -0.56]} outward={[0, 0.55, -0.84]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
                  {/* Cowlick Extremity Cards */}
                  <HairCard position={[-0.07, 0.435, 0.06]} size={[0.088, 0.118]} direction={[-0.45, 0.84, 0.30]} outward={[-0.25, 0.55, 0.79]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
                  <HairCard position={[-0.07, 0.435, 0.06]} size={[0.084, 0.115]} direction={[-0.45, 0.84, 0.30]} outward={[-0.25, 0.55, 0.79]} roll={1.15} color={highlightCol} texture={cardTexture} alphaType="wisps" pointUp />
                  <HairCard position={[0.08, 0.440, -0.02]} size={[0.088, 0.122]} direction={[0.42, 0.86, -0.28]} outward={[0.35, 0.50, 0.79]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
                  <HairCard position={[0.08, 0.440, -0.02]} size={[0.084, 0.118]} direction={[0.42, 0.86, -0.28]} outward={[0.35, 0.50, 0.79]} roll={-1.15} color={highlightCol} texture={cardTexture} alphaType="wisps" pointUp />
                  <HairCard position={[0, 0.425, -0.14]} size={[0.094, 0.112]} direction={[0.10, 0.82, -0.56]} outward={[0, 0.55, -0.84]} color={highlightCol} texture={cardTexture} alphaType="wisps" pointUp />
                </group>
              )}

              {/* Parting-Aware Crown HairCards & Sculpted Ribbons (Hytale lateral sweep / swept-back / posterior whorl) */}
              <SculptedHairStrand
                position={[0, 0.382, 0.04]}
                size={[0.14, 0.15]}
                direction={
                  partStyle === 'deep_side'
                    ? [-0.90, -0.26, 0.34]
                    : config.fringe === 'swept_back' || config.fringe === 'top_volume'
                    ? [0, 0.12, -0.99]
                    : [0, 0.18, -0.98]
                }
                outward={[0, 1, 0]}
                color={brightCol}
                highlightColor={brightCol}
                longitudinalCurve={0.04}
                transverseArch={0.025}
                normalMapType={normalFlowType}
                normalStrength={2.1}
                pointUp
              />
              <SculptedHairStrand
                position={[-0.095, 0.368, 0.02]}
                size={[0.11, 0.13]}
                direction={
                  config.fringe === 'swept_back' || config.fringe === 'top_volume'
                    ? [-0.12, 0.14, -0.98]
                    : [-0.92, -0.30, 0.18]
                }
                outward={[-0.28, 0.96, 0]}
                color={highlightCol}
                highlightColor={brightCol}
                longitudinalCurve={0.035}
                transverseArch={0.02}
                normalMapType={normalFlowType}
                normalStrength={2.0}
              />
              <SculptedHairStrand
                position={[0.095, 0.368, 0.02]}
                size={[0.11, 0.13]}
                direction={
                  config.fringe === 'swept_back' || config.fringe === 'top_volume'
                    ? [0.12, 0.14, -0.98]
                    : [0.92, -0.30, 0.18]
                }
                outward={[0.28, 0.96, 0]}
                color={highlightCol}
                highlightColor={brightCol}
                longitudinalCurve={0.035}
                transverseArch={0.02}
                normalMapType={normalFlowType}
                normalStrength={2.0}
              />
              <HairCard
                position={[0, 0.398, -0.03]}
                size={[0.135, 0.098]}
                direction={
                  partStyle === 'deep_side'
                    ? [-0.92, -0.22, -0.32]
                    : [0, 0.16, -0.98]
                }
                outward={[0, 1, 0.08]}
                color={brightCol}
                texture={cardTexture}
                alphaType="feathered"
                pointUp
              />
              <HairCard
                position={[-0.12, 0.378, -0.02]}
                size={[0.098, 0.088]}
                direction={
                  config.fringe === 'swept_back' || config.fringe === 'top_volume'
                    ? [-0.18, 0.14, -0.97]
                    : [-0.88, -0.38, 0.18]
                }
                outward={[-0.36, 0.92, 0.12]}
                color={highlightCol}
                texture={cardTexture}
                alphaType="wisps"
              />
              <HairCard
                position={[0.12, 0.378, -0.02]}
                size={[0.098, 0.088]}
                direction={
                  config.fringe === 'swept_back' || config.fringe === 'top_volume'
                    ? [0.18, 0.14, -0.97]
                    : [0.88, -0.38, 0.18]
                }
                outward={[0.36, 0.92, 0.12]}
                color={highlightCol}
                texture={cardTexture}
                alphaType="wisps"
              />
              {/* Posterior Crown Whorl flowing back and down onto upper occiput */}
              <HairCard
                position={[0, 0.352, -0.20]}
                size={[0.145, 0.098]}
                direction={[0, -0.38, -0.92]}
                outward={[0, 0.88, -0.48]}
                color={baseCol}
                texture={cardTexture}
                alphaType="feathered"
              />
            </group>
          )}

        {/* B. GATHERED CROWN TENSION (for centered knots/ponytails - converging toward tie hub) */}
        {!isMohawk &&
          !isSideBun &&
          (config.knot === 'warrior_bun' ||
            config.knot === 'high_topknot' ||
            config.knot === 'braided_bun' ||
            config.ponytail === 'high_warrior' ||
            config.ponytail === 'braided') && (
            <group name="nordic-gathered-crown-tension">
              <VoxelBlock position={[0, 0.288, -0.01]} size={[isShavedSides ? 0.33 : 0.38, 0.066, 0.38]} rotation={[0.05, 0, 0]} color={deepShadowCol} texture={hairTexture} />
              <VoxelBlock position={[0, 0.318, 0.08]} size={[0.20, 0.068, 0.19]} rotation={[0.14, 0, 0]} color={baseCol} texture={hairTexture} />
              <VoxelBlock position={[0, 0.334, -0.02]} size={[0.16, 0.062, 0.16]} rotation={[0.08, 0, 0]} color={highlightCol} texture={hairTexture} />
              <VoxelBlock position={[-0.105, 0.312, 0.02]} size={[0.115, 0.060, 0.22]} rotation={[0.08, 0.12, 0.14]} color={baseCol} texture={hairTexture} />
              <VoxelBlock position={[0.105, 0.312, 0.02]} size={[0.115, 0.060, 0.22]} rotation={[0.08, -0.12, -0.14]} color={baseCol} texture={hairTexture} />
              <VoxelBlock position={[0, 0.302, -0.16]} size={[0.18, 0.065, 0.13]} rotation={[-0.22, 0, 0]} color={shadowCol} texture={hairTexture} />
              <SculptedHairStrand position={[-0.08, 0.338, 0.04]} size={[0.078, 0.115]} direction={[0.38, 0.18, -0.90]} outward={[-0.24, 0.96, 0.12]} color={brightCol} highlightColor={brightCol} longitudinalCurve={0.035} transverseArch={0.020} normalStrength={2.2} pointUp />
              <SculptedHairStrand position={[0.08, 0.338, 0.04]} size={[0.078, 0.115]} direction={[-0.38, 0.18, -0.90]} outward={[0.24, 0.96, 0.12]} color={brightCol} highlightColor={brightCol} longitudinalCurve={0.035} transverseArch={0.020} normalStrength={2.2} pointUp />
              <SculptedHairStrand position={[0, 0.346, 0.06]} size={[0.090, 0.105]} direction={[0, 0.16, -0.98]} outward={[0, 0.98, 0.18]} color={brightCol} highlightColor={brightCol} longitudinalCurve={0.035} transverseArch={0.020} normalStrength={2.2} pointUp />
              {/* Converging tension HairCards pulling cleanly into tie hub [0, 0.34, -0.11] */}
              <HairCard position={[-0.09, 0.342, 0.10]} size={[0.070, 0.095]} direction={[0.40, 0.12, -0.91]} outward={[-0.25, 0.94, 0.20]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
              <HairCard position={[0.09, 0.342, 0.10]} size={[0.070, 0.095]} direction={[-0.40, 0.12, -0.91]} outward={[0.25, 0.94, 0.20]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
              <HairCard position={[-0.145, 0.318, -0.02]} size={[0.070, 0.095]} direction={[0.76, 0.24, -0.60]} outward={[-0.65, 0.74, 0.15]} color={highlightCol} texture={cardTexture} alphaType="wisps" pointUp />
              <HairCard position={[0.145, 0.318, -0.02]} size={[0.070, 0.095]} direction={[-0.76, 0.24, -0.60]} outward={[0.65, 0.74, 0.15]} color={highlightCol} texture={cardTexture} alphaType="wisps" pointUp />
            </group>
          )}

        {/* B2. SIDE BUN SWEEP CROWN & ASYMMETRIC SIDE BUN (#088) */}
        {isSideBun && (
          <group name="nordic-side-bun-architecture">
            <VoxelBlock position={[0, 0.295, -0.01]} size={[0.42, 0.075, 0.42]} rotation={[0.05, 0, 0]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[-0.09, 0.320, 0.02]} size={[0.20, 0.068, 0.26]} rotation={[0.06, 0.18, 0.22]} color={highlightCol} texture={hairTexture} />
            {/* Swept crown cards pulling diagonally toward right behind-ear side bun */}
            <HairCard position={[0.05, 0.340, 0.02]} size={[0.092, 0.115]} direction={[-0.78, -0.34, -0.52]} outward={[0.12, 0.98, 0.12]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[-0.13, 0.280, -0.04]} size={[0.088, 0.115]} direction={[-0.62, -0.68, -0.38]} outward={[-0.55, 0.80, -0.22]} color={brightCol} texture={cardTexture} alphaType="feathered" />
            {/* Side Bun anchored off-center right (-x) behind ear */}
            <VoxelBlock position={[-0.235, 0.070, -0.115]} size={[0.065, 0.110, 0.110]} color={leatherCol} />
            <VoxelBlock position={[-0.275, 0.070, -0.115]} size={[0.105, 0.125, 0.125]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[-0.312, 0.082, -0.125]} size={[0.068, 0.090, 0.095]} color={highlightCol} texture={hairTexture} />
            <SculptedHairStrand position={[-0.325, 0.085, -0.115]} size={[0.085, 0.105]} direction={[-0.24, -0.92, -0.30]} outward={[-0.90, 0.12, -0.42]} color={brightCol} highlightColor={brightCol} longitudinalCurve={0.04} transverseArch={0.02} />
            <HairCard position={[-0.310, 0.030, -0.125]} size={[0.088, 0.108]} direction={[-0.30, -0.90, -0.30]} outward={[-0.90, 0.10, -0.42]} roll={-0.48} color={brightCol} texture={cardTexture} alphaType="wisps" />
          </group>
        )}

        {/* C. DOUBLE BUNS CROWN */}
        {!isMohawk && config.knot === 'double_buns' && (
          <group name="nordic-double-buns-crown">
            <VoxelBlock position={[-0.105, 0.312, 0.01]} size={[0.165, 0.080, 0.32]} rotation={[0.06, 0.08, 0.10]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0.105, 0.312, 0.01]} size={[0.165, 0.080, 0.32]} rotation={[0.06, -0.08, -0.10]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0, 0.292, 0.01]} size={[0.036, 0.026, 0.32]} color={deepShadowCol} texture={hairTexture} />
            <HairCard position={[-0.09, 0.352, 0.05]} size={[0.078, 0.088]} direction={[-0.72, 0.45, -0.52]} outward={[-0.32, 0.90, 0.28]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
            <HairCard position={[0.09, 0.352, 0.05]} size={[0.078, 0.088]} direction={[0.72, 0.45, -0.52]} outward={[0.32, 0.90, 0.28]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
          </group>
        )}

        {/* D. MOHAWK VARIANTS (5 Visually Distinct Sculptures Anchored to Skull!) */}
        {isMohawk && (
          <group name="nordic-mohawk-crest">
            {/* Universal Forehead-to-Occipital-to-Nape Solid Root Spine (zero gaps!) */}
            <VoxelBlock position={[0, 0.274, 0.222]} size={[0.122, 0.082, 0.095]} rotation={[0.14, 0, 0]} color={shadowCol} texture={hairTexture} />
            <VoxelBlock position={[0, 0.226, 0.252]} size={[0.110, 0.066, 0.054]} rotation={[0.12, 0, 0]} color={shadowCol} texture={hairTexture} />
            <VoxelBlock position={[0, 0.194, 0.264]} size={[0.088, 0.046, 0.036]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0, 0.262, -0.228]} size={[0.118, 0.115, 0.105]} rotation={[-0.45, 0, 0]} color={deepShadowCol} texture={hairTexture} />
            <VoxelBlock position={[0, 0.118, -0.252]} size={[0.108, 0.295, 0.062]} color={deepShadowCol} texture={hairTexture} />

            {/* Variant 1: Spiky Punk Fin Mohawk (#028) */}
            {mohawkStyle === 'spiky_fin' && (
              <>
                <VoxelBlock position={[0, 0.350, 0.218]} size={[0.092, 0.135, 0.082]} rotation={[0.28, 0, 0]} color={highlightCol} texture={hairTexture} />
                <VoxelBlock position={[0, 0.390, 0.105]} size={[0.102, 0.175, 0.095]} rotation={[0.12, 0, 0]} color={brightCol} texture={hairTexture} />
                <VoxelBlock position={[0, 0.415, -0.020]} size={[0.104, 0.195, 0.100]} color={highlightCol} texture={hairTexture} />
                <VoxelBlock position={[0, 0.382, -0.145]} size={[0.096, 0.165, 0.090]} rotation={[-0.18, 0, 0]} color={baseCol} texture={hairTexture} />
                <VoxelBlock position={[0, 0.265, -0.258]} size={[0.092, 0.138, 0.082]} rotation={[-0.55, 0, 0]} color={highlightCol} texture={hairTexture} />
                <VoxelBlock position={[0, 0.125, -0.265]} size={[0.086, 0.140, 0.072]} color={baseCol} texture={hairTexture} />
                <VoxelBlock position={[0, -0.008, -0.262]} size={[0.078, 0.120, 0.064]} color={shadowCol} texture={hairTexture} />
                {/* Mid-Fin Root-to-Tip Bridging Cards */}
                <HairCard position={[0, 0.345, 0.185]} size={[0.115, 0.125]} direction={[0, 0.90, 0.42]} outward={[1, 0, 0]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
                <HairCard position={[0, 0.365, -0.020]} size={[0.145, 0.135]} direction={[0, 1, 0]} outward={[1, 0, 0]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
                <HairCard position={[0, 0.075, -0.284]} size={[0.092, 0.135]} direction={[0, -0.95, -0.30]} outward={[0, 0.10, -0.99]} color={baseCol} texture={cardTexture} alphaType="feathered" />
                <HairCard position={[0, -0.055, -0.282]} size={[0.082, 0.120]} direction={[0, -0.95, -0.30]} outward={[0, 0.10, -0.99]} color={highlightCol} texture={cardTexture} alphaType="tapered" />
                <SculptedHairStrand position={[0, 0.475, 0.105]} size={[0.088, 0.135]} direction={[0, 0.96, 0.28]} outward={[0, 0.25, 0.96]} color={brightCol} highlightColor={brightCol} normalStrength={2.6} taperFactor={0.30} alphaType="wisps" pointUp />
                <SculptedHairStrand position={[0, 0.505, -0.020]} size={[0.096, 0.145]} direction={[0, 1, 0]} outward={[1, 0, 0]} color={brightCol} highlightColor={brightCol} normalStrength={2.6} taperFactor={0.28} alphaType="tapered" pointUp />
                <SculptedHairStrand position={[0, 0.465, -0.150]} size={[0.088, 0.130]} direction={[0, 0.88, -0.46]} outward={[0, 0.42, -0.90]} color={brightCol} highlightColor={brightCol} normalStrength={2.6} taperFactor={0.32} alphaType="wisps" pointUp />
              </>
            )}

            {/* Variant 2: Braided Spine Crest Mohawk (#017) */}
            {mohawkStyle === 'braided_crest' && (
              <>
                <VoxelBlock position={[0, 0.318, 0.01]} size={[0.120, 0.085, 0.420]} color={baseCol} texture={hairTexture} />
                <PolygonalBraid3D
                  position={[0, 0.402, 0.01]}
                  rotation={[Math.PI * 0.5, 0, 0]}
                  radius={0.052}
                  height={0.45}
                  linksCount={6}
                  taper={0.95}
                  color={highlightCol}
                  highlightColor={brightCol}
                  showBead
                  beadColor={silverCol}
                  beadPosition={0.5}
                />
                <PolygonalBraid3D
                  position={[0, 0.11, -0.312]}
                  rotation={[-0.08, 0, 0]}
                  radius={0.048}
                  height={0.36}
                  linksCount={5}
                  taper={0.78}
                  color={baseCol}
                  highlightColor={highlightCol}
                  showBead
                  beadColor={silverCol}
                  beadPosition={0.85}
                />
                <HairCard position={[0, -0.015, -0.315]} size={[0.072, 0.095]} direction={[0, -0.95, -0.30]} outward={[0, 0, -1]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
                <HairCard position={[0, -0.090, -0.318]} size={[0.078, 0.110]} direction={[0, -0.95, -0.30]} outward={[0, 0, -1]} color={brightCol} texture={cardTexture} alphaType="tapered" />
              </>
            )}

            {/* Variant 3: Undulating Wavy Mane Mohawk w/ Trimmed Sides (#029) */}
            {mohawkStyle === 'wavy_mane' && (
              <>
                <VoxelBlock position={[-0.015, 0.335, 0.13]} size={[0.138, 0.130, 0.165]} rotation={[0.10, 0.16, 0.08]} color={highlightCol} texture={hairTexture} />
                <VoxelBlock position={[0.018, 0.355, -0.01]} size={[0.138, 0.145, 0.185]} rotation={[0, -0.18, -0.08]} color={baseCol} texture={hairTexture} />
                <VoxelBlock position={[-0.015, 0.335, -0.145]} size={[0.132, 0.135, 0.165]} rotation={[-0.16, 0.16, 0.06]} color={highlightCol} texture={hairTexture} />
                <VoxelBlock position={[0, 0.145, -0.260]} size={[0.118, 0.245, 0.080]} color={shadowCol} texture={hairTexture} />
                <HairCard position={[0, 0.060, -0.285]} size={[0.100, 0.135]} direction={[0, -0.95, -0.30]} outward={[0, 0.10, -0.99]} color={baseCol} texture={cardTexture} alphaType="feathered" />
                <SculptedHairStrand position={[0, 0.422, 0.0]} size={[0.115, 0.145]} direction={[0, 0.96, -0.24]} outward={[0.96, 0, 0.26]} color={brightCol} highlightColor={brightCol} normalMapType="wavy" longitudinalCurve={0.055} transverseArch={0.025} pointUp />
              </>
            )}

            {/* Variant 4: Tall Voluminous Plume + Thin Silver-Beaded Side Braid (#136) */}
            {mohawkStyle === 'tall_plume_thin_braid' && (
              <>
                <VoxelBlock position={[0, 0.345, 0.125]} size={[0.148, 0.165, 0.175]} rotation={[0.12, 0, 0]} color={baseCol} texture={hairTexture} />
                <VoxelBlock position={[0, 0.395, -0.010]} size={[0.145, 0.215, 0.205]} color={highlightCol} texture={hairTexture} />
                <VoxelBlock position={[0, 0.352, -0.148]} size={[0.135, 0.165, 0.175]} rotation={[-0.18, 0, 0]} color={baseCol} texture={hairTexture} />
                <VoxelBlock position={[0, 0.140, -0.262]} size={[0.112, 0.260, 0.082]} color={shadowCol} texture={hairTexture} />
                {/* Thin Silver-Beaded Temple Side Braid pushed proud */}
                <PolygonalBraid3D
                  position={[0.118, 0.180, -0.286]}
                  rotation={[-0.12, 0, -0.08]}
                  radius={0.025}
                  height={0.39}
                  linksCount={7}
                  taper={0.85}
                  color={highlightCol}
                  highlightColor={brightCol}
                  showBead
                  beadColor={silverCol}
                  beadPosition={0.72}
                />
                <HairCard position={[0, 0.365, -0.015]} size={[0.140, 0.140]} direction={[0, 0.98, -0.18]} outward={[1, 0, 0]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
                <HairCard position={[0, 0.060, -0.288]} size={[0.095, 0.135]} direction={[0, -0.95, -0.30]} outward={[0, 0.10, -0.99]} color={baseCol} texture={cardTexture} alphaType="tapered" />
                <SculptedHairStrand position={[0, 0.495, -0.015]} size={[0.115, 0.155]} direction={[0, 0.98, -0.18]} outward={[1, 0, 0]} color={brightCol} highlightColor={brightCol} normalMapType="wavy" longitudinalCurve={0.05} transverseArch={0.025} taperFactor={0.44} alphaType="feathered" pointUp />
              </>
            )}

            {/* Variant 5: Thick Heavy Dragon Braid Crest (#137) */}
            {mohawkStyle === 'thick_dragon_braid' && (
              <>
                <VoxelBlock position={[0, 0.312, 0.01]} size={[0.140, 0.075, 0.43]} color={shadowCol} texture={hairTexture} />
                <PolygonalBraid3D
                  position={[0, 0.405, 0.01]}
                  rotation={[Math.PI * 0.5, 0, 0]}
                  radius={0.072}
                  height={0.46}
                  linksCount={5}
                  taper={0.95}
                  color={baseCol}
                  highlightColor={highlightCol}
                  showBead
                  beadColor={leatherCol}
                  beadPosition={0.45}
                />
                <PolygonalBraid3D
                  position={[0, 0.07, -0.324]}
                  rotation={[-0.08, 0, 0]}
                  radius={0.066}
                  height={0.44}
                  linksCount={6}
                  taper={0.78}
                  color={baseCol}
                  highlightColor={highlightCol}
                  showBead
                  beadColor={leatherCol}
                  beadPosition={0.82}
                />
                <VoxelBlock position={[0, -0.165, -0.330]} size={[0.096, 0.034, 0.078]} color={leatherCol} />
                <HairCard position={[0, -0.115, -0.328]} size={[0.090, 0.110]} direction={[0, -0.95, -0.30]} outward={[0, 0, -1]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
                <HairCard position={[0, -0.230, -0.334]} size={[0.098, 0.125]} direction={[0, -0.95, -0.30]} outward={[0, 0, -1]} color={brightCol} texture={cardTexture} alphaType="tapered" />
                <HairCard position={[0, -0.230, -0.334]} size={[0.090, 0.120]} direction={[0, -0.95, -0.30]} outward={[1, 0, 0]} color={highlightCol} texture={cardTexture} alphaType="wisps" />
              </>
            )}

            {/* Shared Multi-Angle Crossed Hytale Mohawk Fin HairCards */}
            <HairCard position={[0, 0.415, 0.11]} size={[0.145, 0.148]} direction={[0, 0.94, 0.34]} outward={[1, 0, 0]} color={highlightCol} texture={cardTexture} alphaType="wisps" pointUp />
            <HairCard position={[0, 0.455, -0.02]} size={[0.172, 0.168]} direction={[0, 1, 0]} outward={[1, 0, 0]} roll={0.42} color={brightCol} texture={cardTexture} alphaType="feathered" pointUp />
            <HairCard position={[0, 0.455, -0.02]} size={[0.162, 0.162]} direction={[0, 1, 0]} outward={[1, 0, 0]} roll={-0.42} color={highlightCol} texture={cardTexture} alphaType="wisps" pointUp />
            <HairCard position={[0, 0.405, -0.15]} size={[0.145, 0.148]} direction={[0, 0.82, -0.57]} outward={[1, 0, 0]} color={highlightCol} texture={cardTexture} alphaType="wisps" pointUp />
            <HairCard position={[0, 0.220, -0.295]} size={[0.108, 0.128]} direction={[0, -0.94, -0.34]} outward={[1, 0, 0]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
          </group>
        )}

        {/* E. CROWN HALO / CROSS-TOP BRAIDS (#061, #070, #071, #090, #091) */}
        {config.braid === 'crown' && (
          <group name="nordic-crown-halo">
            {braidVariant === 'cross_top' ? (
              /* Crossed Diagonal X-Plaits Over Crown (#071) */
              <>
                <PolygonalBraid3D position={[0, 0.382, 0.01]} rotation={[Math.PI * 0.5, 0, 0.65]} radius={0.032} height={0.46} linksCount={6} taper={1.0} color={highlightCol} highlightColor={brightCol} showBead beadColor={bronzeCol} beadPosition={0.5} />
                <PolygonalBraid3D position={[0, 0.382, 0.01]} rotation={[Math.PI * 0.5, 0, -0.65]} radius={0.032} height={0.46} linksCount={6} taper={1.0} color={baseCol} highlightColor={highlightCol} showBead beadColor={bronzeCol} beadPosition={0.5} />
              </>
            ) : (
              <>
                <PolygonalBraid3D position={[0, 0.338, 0.242]} rotation={[0, 0, Math.PI * 0.5]} radius={braidVariant === 'embedded_crown' ? 0.035 : 0.031} height={0.38} linksCount={5} taper={1.0} color={highlightCol} highlightColor={brightCol} />
                <PolygonalBraid3D position={[0.256, 0.328, 0.0]} rotation={[Math.PI * 0.5, 0, 0]} radius={0.031} height={0.38} linksCount={5} taper={1.0} color={baseCol} highlightColor={highlightCol} />
                <PolygonalBraid3D position={[-0.256, 0.328, 0.0]} rotation={[Math.PI * 0.5, 0, 0]} radius={0.031} height={0.38} linksCount={5} taper={1.0} color={baseCol} highlightColor={highlightCol} />
                <PolygonalBraid3D position={[0, 0.318, -0.242]} rotation={[0, 0, Math.PI * 0.5]} radius={0.031} height={0.38} linksCount={5} taper={1.0} color={shadowCol} highlightColor={baseCol} />
              </>
            )}
          </group>
        )}

        {/* EMBEDDED CROWN FRENCH/DUTCH BRAID ON TOP (#024, #068) */}
        {config.braid === 'central' && braidVariant === 'embedded_crown' && (
          <PolygonalBraid3D
            position={[0, 0.384, 0.01]}
            rotation={[Math.PI * 0.5, 0, 0]}
            radius={0.048}
            height={0.44}
            linksCount={6}
            taper={1.0}
            color={highlightCol}
            highlightColor={brightCol}
          />
        )}

        {/* HIGH PARIETAL TWIN CROWN BRAIDS (#026, #066) */}
        {config.braid === 'twin_lateral' && braidVariant === 'double_high' && (
          <>
            <PolygonalBraid3D position={[-0.138, 0.378, 0.0]} rotation={[Math.PI * 0.5, 0, 0]} radius={0.033} height={0.42} linksCount={6} taper={1.0} color={highlightCol} highlightColor={brightCol} />
            <PolygonalBraid3D position={[0.138, 0.378, 0.0]} rotation={[Math.PI * 0.5, 0, 0]} radius={0.033} height={0.42} linksCount={6} taper={1.0} color={highlightCol} highlightColor={brightCol} />
          </>
        )}

        {/* =================================================================== */}
        {/* TIED HAIR SCULPTURES (BUNS, TOPKNOTS, PONYTAILS + 3D ORNAMENTS)     */}
        {/* =================================================================== */}

        {/* 1. WARRIOR BUN (Standard, Half-Up, Messy Improvised, Oval Brooch, Bone Pins) */}
        {config.knot === 'warrior_bun' && !isSideBun && (
          <group name="nordic-warrior-bun">
            <VoxelBlock position={[0, 0.318, -0.095]} size={[0.145, 0.020, 0.145]} color={leatherCol} />
            <VoxelBlock position={[0, 0.336, -0.095]} size={[0.138, 0.020, 0.138]} color={leatherCol} />

            {config.ornament !== 'none' && ornamentStyle !== 'oval_brooch' && ornamentStyle !== 'bone_pins' && (
              <VoxelBlock position={[0, 0.326, -0.070]} size={[0.050, 0.038, 0.036]} color={ornamentColor} />
            )}

            {/* Main folded bun loop (tilted off-kilter if messy_improvised #120) */}
            <VoxelBlock
              position={[knotVariant === 'messy_improvised' ? 0.022 : 0, 0.372, -0.090]}
              size={[isHalfUp ? 0.128 : 0.152, isHalfUp ? 0.082 : 0.098, 0.132]}
              rotation={[-0.18, 0, knotVariant === 'messy_improvised' ? -0.22 : 0]}
              color={baseCol}
              texture={hairTexture}
            />
            <VoxelBlock
              position={[knotVariant === 'messy_improvised' ? 0.028 : 0, 0.412, -0.112]}
              size={[0.125, 0.078, 0.115]}
              rotation={[-0.28, 0, knotVariant === 'messy_improvised' ? -0.24 : 0]}
              color={highlightCol}
              texture={hairTexture}
            />
            <VoxelBlock position={[0, 0.365, -0.142]} size={[0.130, 0.068, 0.068]} color={deepShadowCol} texture={hairTexture} />
            <VoxelBlock position={[0, 0.388, -0.190]} size={[0.092, 0.095, 0.105]} rotation={[-0.50, 0, 0]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0, 0.368, -0.240]} size={[0.075, 0.075, 0.082]} rotation={[-0.58, 0, 0]} color={highlightCol} texture={hairTexture} />

            {/* Crossed Bone Hairpins (#105) */}
            {ornamentStyle === 'bone_pins' && (
              <group name="nordic-bone-pins">
                <VoxelBlock position={[0, 0.378, -0.105]} size={[0.275, 0.016, 0.016]} rotation={[0, 0.15, 0.48]} color={boneCol} />
                <VoxelBlock position={[0.118, 0.435, -0.090]} size={[0.032, 0.032, 0.032]} color={boneCol} />
                <VoxelBlock position={[0, 0.378, -0.115]} size={[0.275, 0.016, 0.016]} rotation={[0, -0.15, -0.48]} color={boneCol} />
                <VoxelBlock position={[-0.118, 0.435, -0.100]} size={[0.032, 0.032, 0.032]} color={boneCol} />
              </group>
            )}

            {/* Ornate Norse Oval Tortoise Brooch (#108) */}
            {ornamentStyle === 'oval_brooch' && (
              <group name="nordic-oval-brooch">
                <VoxelBlock position={[0, 0.385, -0.168]} size={[0.105, 0.072, 0.034]} rotation={[-0.30, 0, 0]} color={bronzeCol} />
                <VoxelBlock position={[0, 0.385, -0.184]} size={[0.078, 0.048, 0.022]} rotation={[-0.30, 0, 0]} color={amberCol} />
                <VoxelBlock position={[0, 0.385, -0.194]} size={[0.032, 0.032, 0.016]} rotation={[-0.30, 0, 0]} color={silverCol} />
              </group>
            )}

            {/* Messy Improvised Bun Skewer & Escaping Spikes (#120) */}
            {knotVariant === 'messy_improvised' && (
              <group name="nordic-messy-improvised-extras">
                <VoxelBlock position={[0.015, 0.380, -0.095]} size={[0.26, 0.014, 0.014]} rotation={[0, 0.25, -0.35]} color={leatherCol} />
                <VoxelBlock position={[-0.085, 0.425, -0.08]} size={[0.046, 0.095, 0.046]} rotation={[0.35, 0.2, 0.55]} color={brightCol} texture={hairTexture} />
                <VoxelBlock position={[0.095, 0.410, -0.14]} size={[0.044, 0.105, 0.044]} rotation={[-0.45, -0.25, -0.48]} color={highlightCol} texture={hairTexture} />
                <HairCard position={[-0.07, 0.410, -0.085]} size={[0.072, 0.092]} direction={[-0.52, 0.80, 0.28]} outward={[-0.35, 0.45, 0.82]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
                <HairCard position={[0.075, 0.398, -0.132]} size={[0.072, 0.092]} direction={[0.48, 0.78, -0.40]} outward={[0.35, 0.45, -0.82]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
                <HairCard position={[-0.09, 0.455, -0.09]} size={[0.078, 0.098]} direction={[-0.52, 0.80, 0.28]} outward={[-0.35, 0.45, 0.82]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
                <HairCard position={[0.10, 0.440, -0.15]} size={[0.078, 0.098]} direction={[0.48, 0.78, -0.40]} outward={[0.35, 0.45, -0.82]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
              </group>
            )}

            {/* Sculpted bun ribbons & quill HairCards */}
            <SculptedHairStrand position={[0, 0.445, -0.098]} size={[0.105, 0.11]} direction={[0, -0.16, -0.98]} outward={[0, 0.98, -0.18]} color={brightCol} highlightColor={brightCol} longitudinalCurve={0.06} transverseArch={0.03} normalStrength={2.2} taperFactor={0.7} />
            <SculptedHairStrand position={[0, 0.402, -0.165]} size={[0.098, 0.105]} direction={[0, -0.52, -0.85]} outward={[0, 0.85, -0.52]} color={highlightCol} highlightColor={brightCol} longitudinalCurve={0.05} transverseArch={0.025} normalStrength={2.0} taperFactor={0.7} />
            <SculptedHairStrand position={[0, 0.372, -0.268]} size={[0.092, 0.125]} direction={[0, -0.78, -0.62]} outward={[0, 0.62, -0.78]} color={brightCol} highlightColor={brightCol} longitudinalCurve={0.04} transverseArch={0.02} normalStrength={2.4} taperFactor={0.4} />
            <HairCard position={[-0.055, 0.380, -0.245]} size={[0.074, 0.108]} direction={[-0.28, -0.74, -0.60]} outward={[-0.42, 0.55, -0.72]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0.055, 0.380, -0.245]} size={[0.074, 0.108]} direction={[0.28, -0.74, -0.60]} outward={[0.42, 0.55, -0.72]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0, 0.355, -0.285]} size={[0.092, 0.118]} direction={[0, -0.76, -0.65]} outward={[1, 0, 0]} color={brightCol} texture={cardTexture} alphaType="wisps" />
          </group>
        )}

        {/* 2. HIGH TOPKNOT (#087) */}
        {config.knot === 'high_topknot' && (
          <group name="nordic-high-topknot">
            <VoxelBlock position={[0, 0.338, -0.068]} size={[0.155, 0.060, 0.155]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0, 0.365, -0.068]} size={[0.120, 0.022, 0.120]} color={leatherCol} />
            <VoxelBlock position={[0, 0.388, -0.068]} size={[0.108, 0.020, 0.108]} color={config.ornament !== 'none' ? ornamentColor : silverCol} />
            <VoxelBlock position={[0, 0.410, -0.068]} size={[0.098, 0.020, 0.098]} color={leatherCol} />
            <VoxelBlock position={[0, 0.392, -0.068]} size={[0.095, 0.105, 0.095]} color={shadowCol} texture={hairTexture} />
            <VoxelBlock position={[0, 0.452, -0.068]} size={[0.108, 0.090, 0.108]} color={highlightCol} texture={hairTexture} />
            <HairCard position={[0, 0.435, -0.068]} size={[0.105, 0.110]} direction={[0, 0.98, 0.12]} outward={[0.7, 0, 0.7]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
            <SculptedHairStrand position={[0, 0.492, -0.042]} size={[0.082, 0.11]} direction={[0, 0.94, 0.34]} outward={[0, -0.25, 0.97]} color={brightCol} highlightColor={brightCol} longitudinalCurve={0.04} transverseArch={0.02} normalStrength={2.2} taperFactor={0.5} pointUp />
            <SculptedHairStrand position={[0, 0.492, -0.094]} size={[0.082, 0.11]} direction={[0, 0.94, -0.34]} outward={[0, -0.25, -0.97]} color={brightCol} highlightColor={brightCol} longitudinalCurve={0.04} transverseArch={0.02} normalStrength={2.2} taperFactor={0.5} pointUp />
            <SculptedHairStrand position={[-0.048, 0.492, -0.068]} size={[0.082, 0.11]} direction={[-0.34, 0.94, 0]} outward={[-0.97, -0.25, 0]} color={brightCol} highlightColor={brightCol} longitudinalCurve={0.04} transverseArch={0.02} normalStrength={2.2} taperFactor={0.5} pointUp />
            <SculptedHairStrand position={[0.048, 0.492, -0.068]} size={[0.082, 0.11]} direction={[0.34, 0.94, 0]} outward={[0.97, -0.25, 0]} color={brightCol} highlightColor={brightCol} longitudinalCurve={0.04} transverseArch={0.02} normalStrength={2.2} taperFactor={0.5} pointUp />
            <HairCard position={[0, 0.505, -0.068]} size={[0.114, 0.118]} direction={[0, 0.98, 0.18]} outward={[0.7, 0, 0.7]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
            <HairCard position={[0, 0.505, -0.068]} size={[0.114, 0.118]} direction={[0, 0.98, -0.18]} outward={[-0.7, 0, 0.7]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
          </group>
        )}

        {/* 3. BRAIDED BUN (#083, #090, #099) - Proud 3D Coiled Plaits */}
        {config.knot === 'braided_bun' && (
          <group name="nordic-braided-bun">
            <VoxelBlock position={[0, 0.336, -0.112]} size={[0.164, 0.042, 0.164]} color={deepShadowCol} texture={hairTexture} />
            <VoxelBlock position={[0, 0.394, -0.116]} size={[0.160, 0.058, 0.080]} rotation={[0, 0, 0.12]} color={highlightCol} texture={hairTexture} />
            <VoxelBlock position={[0.080, 0.354, -0.116]} size={[0.064, 0.118, 0.080]} rotation={[0, 0, 0.12]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0, 0.308, -0.116]} size={[0.160, 0.058, 0.080]} rotation={[0, 0, 0.12]} color={shadowCol} texture={hairTexture} />
            <VoxelBlock position={[-0.080, 0.354, -0.116]} size={[0.064, 0.118, 0.080]} rotation={[0, 0, 0.12]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0, 0.354, -0.142]} size={[0.084, 0.084, 0.076]} color={highlightCol} texture={hairTexture} />
            {/* Proud 3D Braided Ring Elements */}
            <PolygonalBraid3D position={[0, 0.402, -0.132]} rotation={[0, 0, Math.PI * 0.5]} radius={0.032} height={0.175} linksCount={4} taper={0.95} color={highlightCol} highlightColor={brightCol} />
            <PolygonalBraid3D position={[0, 0.302, -0.132]} rotation={[0, 0, -Math.PI * 0.5]} radius={0.032} height={0.175} linksCount={4} taper={0.95} color={baseCol} highlightColor={highlightCol} />
            <PolygonalBraid3D position={[-0.086, 0.352, -0.132]} rotation={[0, 0, 0.06]} radius={0.030} height={0.135} linksCount={3} taper={0.95} color={baseCol} highlightColor={highlightCol} />
            <PolygonalBraid3D position={[0.086, 0.352, -0.132]} rotation={[0, 0, -0.06]} radius={0.030} height={0.135} linksCount={3} taper={0.95} color={baseCol} highlightColor={highlightCol} />
            <VoxelBlock
              position={[0, 0.354, -0.142]}
              size={[0.295, 0.018, 0.018]}
              rotation={[0, 0, 0.20]}
              color={config.ornament === 'silver' ? silverCol : config.ornament === 'bronze' ? bronzeCol : boneCol}
            />
            <VoxelBlock
              position={[-0.148, 0.382, -0.142]}
              size={[0.038, 0.038, 0.038]}
              color={config.ornament === 'silver' ? silverCol : config.ornament === 'bronze' ? bronzeCol : boneCol}
            />
            <SculptedHairStrand position={[0, 0.412, -0.135]} size={[0.105, 0.092]} direction={[0.96, 0.12, -0.24]} outward={[0, 0.35, -0.94]} color={brightCol} highlightColor={brightCol} longitudinalCurve={0.05} transverseArch={0.025} normalStrength={2.2} />
            <SculptedHairStrand position={[0, 0.298, -0.135]} size={[0.105, 0.092]} direction={[-0.96, -0.12, -0.24]} outward={[0, -0.35, -0.94]} color={highlightCol} highlightColor={brightCol} longitudinalCurve={0.05} transverseArch={0.025} normalStrength={2.0} />
            <HairCard position={[-0.105, 0.348, -0.142]} size={[0.064, 0.088]} direction={[0.15, -0.96, -0.24]} outward={[-0.48, 0.12, -0.87]} color={highlightCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[0.105, 0.348, -0.142]} size={[0.064, 0.088]} direction={[-0.15, 0.96, -0.24]} outward={[0.48, -0.12, -0.87]} color={highlightCol} texture={cardTexture} alphaType="wisps" pointUp />
          </group>
        )}

        {/* 4. DOUBLE WARRIOR BUNS (#084, #089) */}
        {config.knot === 'double_buns' && (
          <group name="nordic-double-buns">
            <group name="left-warrior-bun">
              <VoxelBlock position={[-0.145, 0.326, -0.058]} size={[0.108, 0.024, 0.108]} color={config.ornament !== 'none' ? ornamentColor : leatherCol} />
              <VoxelBlock position={[-0.145, 0.365, -0.058]} size={[0.118, 0.095, 0.118]} color={baseCol} texture={hairTexture} />
              <VoxelBlock position={[-0.145, 0.402, -0.058]} size={[0.094, 0.064, 0.094]} color={highlightCol} texture={hairTexture} />
              <SculptedHairStrand position={[-0.145, 0.432, -0.058]} size={[0.072, 0.088]} direction={[-0.28, 0.94, -0.18]} outward={[0, 0.25, 0.97]} color={brightCol} highlightColor={brightCol} longitudinalCurve={0.04} transverseArch={0.02} normalMapType={normalFlowType} normalStrength={2.0} taperFactor={0.5} pointUp />
              <HairCard position={[-0.145, 0.425, -0.058]} size={[0.094, 0.094]} direction={[-0.24, 0.95, -0.18]} outward={[-0.92, 0.15, 0.35]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
            </group>
            <group name="right-warrior-bun">
              <VoxelBlock position={[0.145, 0.326, -0.058]} size={[0.108, 0.024, 0.108]} color={config.ornament !== 'none' ? ornamentColor : leatherCol} />
              <VoxelBlock position={[0.145, 0.365, -0.058]} size={[0.118, 0.095, 0.118]} color={baseCol} texture={hairTexture} />
              <VoxelBlock position={[0.145, 0.402, -0.058]} size={[0.094, 0.064, 0.094]} color={highlightCol} texture={hairTexture} />
              <SculptedHairStrand position={[0.145, 0.432, -0.058]} size={[0.072, 0.088]} direction={[0.28, 0.94, -0.18]} outward={[0, 0.25, 0.97]} color={brightCol} highlightColor={brightCol} longitudinalCurve={0.04} transverseArch={0.02} normalMapType={normalFlowType} normalStrength={2.0} taperFactor={0.5} pointUp />
              <HairCard position={[0.145, 0.425, -0.058]} size={[0.094, 0.094]} direction={[0.24, 0.95, -0.18]} outward={[0.92, 0.15, 0.35]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
            </group>
          </group>
        )}

        {/* 5. HIGH WARRIOR PONYTAIL */}
        {config.ponytail === 'high_warrior' && (
          <group name="nordic-high-warrior-ponytail">
            <VoxelBlock position={[0, 0.335, -0.148]} size={[0.145, 0.052, 0.145]} color={leatherCol} />
            {config.ornament !== 'none' && (
              <VoxelBlock position={[0, 0.335, -0.148]} size={[0.154, 0.026, 0.154]} color={ornamentColor} />
            )}
            <VoxelBlock position={[0, 0.395, -0.195]} size={[0.142, 0.108, 0.140]} rotation={[-0.42, 0, 0]} color={highlightCol} texture={hairTexture} />
            <VoxelBlock position={[0, 0.325, -0.282]} size={[0.132, 0.148, 0.115]} rotation={[-0.30, 0, 0]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0, 0.190, -0.322]} size={[0.120, 0.155, 0.098]} rotation={[-0.18, 0, 0]} color={shadowCol} texture={hairTexture} />
            <VoxelBlock position={[0, 0.055, -0.328]} size={[0.106, 0.155, 0.086]} rotation={[-0.10, 0, 0]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0, -0.075, -0.322]} size={[0.092, 0.142, 0.074]} color={deepShadowCol} texture={hairTexture} />
            <HairCard position={[0, 0.355, -0.282]} size={[0.118, 0.135]} direction={[0, -0.78, -0.62]} outward={[0, 0.62, -0.78]} color={baseCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0, 0.140, -0.342]} size={[0.112, 0.145]} direction={[0, -0.96, -0.28]} outward={[0, 0.20, -0.98]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0, -0.068, -0.338]} size={[0.104, 0.135]} direction={[0, -0.97, -0.24]} outward={[0, 0.18, -0.98]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <SculptedHairStrand position={[0, 0.432, -0.236]} size={[0.115, 0.135]} direction={[0, -0.50, -0.86]} outward={[0, 0.86, -0.50]} color={brightCol} highlightColor={brightCol} longitudinalCurve={0.05} transverseArch={0.025} normalStrength={2.2} />
            <SculptedHairStrand position={[0, 0.258, -0.338]} size={[0.120, 0.155]} direction={[0, -0.94, -0.34]} outward={[0, 0.34, -0.94]} color={highlightCol} highlightColor={brightCol} longitudinalCurve={0.05} transverseArch={0.025} normalStrength={2.2} />
            <SculptedHairStrand position={[0, 0.020, -0.348]} size={[0.110, 0.155]} direction={[0, -0.98, -0.20]} outward={[0, 0.20, -0.98]} color={baseCol} highlightColor={highlightCol} longitudinalCurve={0.04} transverseArch={0.02} normalStrength={2.0} />
            <SculptedHairStrand position={[0, -0.152, -0.336]} size={[0.098, 0.138]} direction={[0, -0.97, -0.22]} outward={[0, 0.22, -0.97]} color={baseCol} highlightColor={highlightCol} longitudinalCurve={0.03} transverseArch={0.02} normalStrength={2.0} taperFactor={0.45} />
            <HairCard position={[-0.062, 0.235, -0.320]} size={[0.088, 0.155]} direction={[-0.14, -0.93, -0.34]} outward={[-0.45, 0.20, -0.87]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0.062, 0.235, -0.320]} size={[0.088, 0.155]} direction={[0.14, -0.93, -0.34]} outward={[0.45, 0.20, -0.87]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0, 0.040, -0.334]} size={[0.100, 0.155]} direction={[0, -0.98, -0.20]} outward={[1, 0, 0]} color={baseCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[0, -0.165, -0.328]} size={[0.108, 0.145]} direction={[0, -0.96, -0.28]} outward={[0, 0.20, -0.98]} color={brightCol} texture={cardTexture} alphaType="tapered" />
          </group>
        )}

        {/* 6. BRAIDED PONYTAIL (Proud 3D Braid + Plume Transition Cards) */}
        {config.ponytail === 'braided' && (
          <group name="nordic-braided-ponytail">
            <VoxelBlock position={[0, 0.335, -0.148]} size={[0.145, 0.052, 0.145]} color={leatherCol} />
            {config.ornament !== 'none' && (
              <VoxelBlock position={[0, 0.335, -0.148]} size={[0.154, 0.026, 0.154]} color={ornamentColor} />
            )}
            <PolygonalBraid3D
              position={[0, 0.228, -0.272]}
              rotation={[-0.36, 0, 0]}
              radius={0.060}
              height={0.28}
              linksCount={3}
              taper={0.92}
              color={baseCol}
              highlightColor={highlightCol}
              showBead={true}
              beadColor={config.ornament !== 'none' ? ornamentColor : amberCol}
              beadPosition={0.90}
            />
            <PolygonalBraid3D
              position={[0, -0.040, -0.338]}
              rotation={[-0.12, 0, 0]}
              radius={0.052}
              height={0.32}
              linksCount={4}
              taper={0.75}
              color={baseCol}
              highlightColor={highlightCol}
              showBead={true}
              beadColor={config.ornament !== 'none' ? ornamentColor : silverCol}
              beadPosition={0.85}
            />
            <VoxelBlock position={[0, -0.215, -0.326]} size={[0.078, 0.028, 0.066]} color={leatherCol} />
            <HairCard position={[0, 0.335, -0.205]} size={[0.088, 0.095]} direction={[0, -0.62, -0.78]} outward={[0, 0.78, -0.62]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0, -0.195, -0.328]} size={[0.078, 0.105]} direction={[0, -0.96, -0.26]} outward={[0, 0, -1]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0, -0.280, -0.328]} size={[0.082, 0.125]} direction={[0, -0.96, -0.26]} outward={[0, 0, -1]} color={brightCol} texture={cardTexture} alphaType="tapered" />
            <HairCard position={[0, -0.280, -0.328]} size={[0.078, 0.120]} direction={[0, -0.96, -0.26]} outward={[1, 0, 0]} color={highlightCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[-0.05, 0.295, -0.230]} size={[0.058, 0.086]} direction={[0.25, -0.58, -0.77]} outward={[-0.30, 0.72, -0.62]} color={highlightCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[0.05, 0.295, -0.230]} size={[0.058, 0.086]} direction={[-0.25, -0.58, -0.77]} outward={[0.30, 0.72, -0.62]} color={highlightCol} texture={cardTexture} alphaType="wisps" />
          </group>
        )}
      </group>

      {/* ===================================================================== */}
      {/* 5. BACK, NAPE, CURLS, WAVES, MULLETS & CASCADING BRAIDS               */}
      {/* ===================================================================== */}
      <group name="nordic-back-nape" ref={hairBackFlowRef}>
        {/* Tier 1: Upper Back volume */}
        {!isMohawk && !isShavedNape && (
          <group name="nordic-upper-back">
            <VoxelBlock position={[-0.15, 0.195, -0.278]} size={[0.18, 0.145, 0.058]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0, 0.205, -0.285]} size={[0.20, 0.150, 0.066]} color={highlightCol} texture={hairTexture} />
            <VoxelBlock position={[0.15, 0.195, -0.278]} size={[0.18, 0.145, 0.058]} color={baseCol} texture={hairTexture} />
            {/* Hytale upward-combed nape tension cards for full up-dos */}
            {isFullUpdo && (
              <>
                <HairCard position={[-0.135, 0.150, -0.304]} size={[0.095, 0.135]} direction={[0.22, 0.94, 0.25]} outward={[-0.25, 0.15, -0.96]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
                <HairCard position={[0, 0.165, -0.310]} size={[0.120, 0.145]} direction={[0, 0.95, 0.30]} outward={[0, 0.18, -0.98]} color={brightCol} texture={cardTexture} alphaType="feathered" pointUp />
                <HairCard position={[0.135, 0.150, -0.304]} size={[0.095, 0.135]} direction={[-0.22, 0.94, 0.25]} outward={[0.25, 0.15, -0.96]} color={highlightCol} texture={cardTexture} alphaType="feathered" pointUp />
              </>
            )}
          </group>
        )}
        {!isMohawk && isShavedNape && (
          <group name="nordic-upper-back-undercut">
            <VoxelBlock position={[-0.105, 0.224, -0.272]} size={[0.14, 0.085, 0.044]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0, 0.234, -0.278]} size={[0.16, 0.095, 0.050]} color={highlightCol} texture={hairTexture} />
            <VoxelBlock position={[0.105, 0.224, -0.272]} size={[0.14, 0.085, 0.044]} color={baseCol} texture={hairTexture} />
          </group>
        )}

        {/* Tier 2: Mid Back volume (only if nape is NOT shaved and not a clean side-bun sweep) */}
        {!isMohawk && !isShavedNape && (
          <group name="nordic-mid-back">
            <VoxelBlock position={[-0.15, 0.08, -0.280]} size={[0.17, 0.145, 0.058]} color={shadowCol} texture={hairTexture} />
            <VoxelBlock position={[0, 0.075, -0.288]} size={[0.20, 0.150, 0.066]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0.15, 0.08, -0.280]} size={[0.17, 0.145, 0.058]} color={shadowCol} texture={hairTexture} />
            {/* Occiput downward shingle cards */}
            {!isFullUpdo && (
              <>
                <HairCard position={[-0.145, 0.105, -0.304]} size={[0.100, 0.128]} direction={[-0.18, -0.94, -0.28]} outward={[-0.28, 0.16, -0.95]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
                <HairCard position={[0, 0.115, -0.314]} size={[0.125, 0.135]} direction={[0, -0.94, -0.32]} outward={[0, 0.18, -0.98]} color={brightCol} texture={cardTexture} alphaType="feathered" />
                <HairCard position={[0.145, 0.105, -0.304]} size={[0.100, 0.128]} direction={[0.18, -0.94, -0.28]} outward={[0.28, 0.16, -0.95]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
              </>
            )}
          </group>
        )}

        {/* Low Nape Knot Variants (Standard, Coiled Nape Roll, Wooden Comb, Criss-Cross Leather Cords) */}
        {config.knot === 'nape_knot' && (
          <group name="nordic-nape-knot-sculpted">
            <VoxelBlock position={[0, 0.030, -0.280]} size={[0.210, 0.130, 0.056]} color={shadowCol} texture={hairTexture} />

            {knotVariant === 'coiled_nape_wrap' ? (
              /* Horizontal Rolled Chignon Around Nape (#097, #106) */
              <group name="nordic-coiled-nape-wrap">
                <VoxelBlock position={[0, -0.058, -0.296]} size={[0.310, 0.088, 0.096]} color={baseCol} texture={hairTexture} />
                <VoxelBlock position={[0, -0.058, -0.326]} size={[0.240, 0.062, 0.058]} color={highlightCol} texture={hairTexture} />
                <VoxelBlock position={[-0.135, -0.058, -0.294]} size={[0.045, 0.094, 0.102]} color={leatherCol} />
                <VoxelBlock position={[0.135, -0.058, -0.294]} size={[0.045, 0.094, 0.102]} color={leatherCol} />
                <SculptedHairStrand position={[0, -0.058, -0.354]} size={[0.21, 0.072]} direction={[1, 0, 0]} outward={[0, 0, -1]} color={brightCol} highlightColor={brightCol} longitudinalCurve={0.035} transverseArch={0.025} />
              </group>
            ) : knotVariant === 'twisted_chignon' ? (
              /* Cross-Twisted Figure-8 Chignon Knot (#092) */
              <group name="nordic-twisted-chignon">
                <VoxelBlock position={[-0.045, -0.075, -0.312]} size={[0.095, 0.135, 0.082]} rotation={[0, 0, 0.48]} color={highlightCol} texture={hairTexture} />
                <VoxelBlock position={[0.045, -0.075, -0.312]} size={[0.095, 0.135, 0.082]} rotation={[0, 0, -0.48]} color={baseCol} texture={hairTexture} />
                <VoxelBlock position={[0, -0.075, -0.322]} size={[0.068, 0.044, 0.065]} color={leatherCol} />
                <HairCard position={[-0.052, -0.095, -0.348]} size={[0.075, 0.105]} direction={[0.52, -0.82, -0.22]} outward={[0, 0.1, -1]} color={brightCol} texture={cardTexture} alphaType="feathered" />
                <HairCard position={[0.052, -0.095, -0.348]} size={[0.075, 0.105]} direction={[-0.52, -0.82, -0.22]} outward={[0, 0.1, -1]} color={brightCol} texture={cardTexture} alphaType="feathered" />
              </group>
            ) : (
              /* Classic Teardrop Nape Knot */
              <>
                <VoxelBlock
                  position={[0, -0.048, -0.292]}
                  size={[0.155, 0.042, 0.075]}
                  color={config.ornament !== 'none' ? ornamentColor : leatherCol}
                />
                <VoxelBlock position={[0, -0.048, -0.328]} size={[0.048, 0.030, 0.018]} color={silverCol} />
                <VoxelBlock position={[0, -0.102, -0.322]} size={[0.148, 0.122, 0.104]} color={baseCol} texture={hairTexture} />
                <VoxelBlock position={[0, -0.118, -0.340]} size={[0.114, 0.088, 0.076]} color={highlightCol} texture={hairTexture} />
                <VoxelBlock position={[0, -0.178, -0.308]} size={[0.094, 0.102, 0.056]} color={shadowCol} texture={hairTexture} />
                <HairCard position={[0, -0.235, -0.312]} size={[0.090, 0.115]} direction={[0, -0.94, -0.34]} outward={[0, 0.12, -0.99]} color={brightCol} texture={cardTexture} alphaType="tapered" />
                <HairCard position={[0, -0.235, -0.312]} size={[0.082, 0.110]} direction={[0, -0.94, -0.34]} outward={[0, 0.12, -0.99]} roll={0.62} color={highlightCol} texture={cardTexture} alphaType="wisps" />
              </>
            )}

            {/* Carved Norse Wooden Comb (#106) */}
            {ornamentStyle === 'wooden_comb' && (
              <group name="nordic-wooden-comb">
                <VoxelBlock position={[0, 0.012, -0.302]} size={[0.195, 0.038, 0.022]} color="#5c2d16" />
                <VoxelBlock position={[0, 0.020, -0.314]} size={[0.145, 0.014, 0.012]} color={bronzeCol} />
                {[-0.068, -0.034, 0, 0.034, 0.068].map((xOff, idx) => (
                  <VoxelBlock key={idx} position={[xOff, -0.028, -0.302]} size={[0.012, 0.055, 0.014]} color="#78350f" />
                ))}
              </group>
            )}

            {/* Criss-Cross Interlaced Leather Cords Over Nape (#111) */}
            {ornamentStyle === 'cord_criss_cross' && (
              <group name="nordic-cord-criss-cross">
                <VoxelBlock position={[0, -0.03, -0.328]} size={[0.165, 0.016, 0.018]} rotation={[0, 0, 0.45]} color={leatherCol} />
                <VoxelBlock position={[0, -0.03, -0.328]} size={[0.165, 0.016, 0.018]} rotation={[0, 0, -0.45]} color={leatherCol} />
                <VoxelBlock position={[0, -0.10, -0.342]} size={[0.155, 0.016, 0.018]} rotation={[0, 0, 0.42]} color={leatherCol} />
                <VoxelBlock position={[0, -0.10, -0.342]} size={[0.155, 0.016, 0.018]} rotation={[0, 0, -0.42]} color={leatherCol} />
              </group>
            )}

            <HairCard position={[-0.068, -0.160, -0.320]} size={[0.068, 0.095]} direction={[-0.28, -0.92, -0.28]} outward={[-0.32, 0.10, -0.94]} color={highlightCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[0.068, -0.160, -0.320]} size={[0.068, 0.095]} direction={[0.28, -0.92, -0.28]} outward={[0.32, 0.10, -0.94]} color={highlightCol} texture={cardTexture} alphaType="wisps" />
          </group>
        )}

        {/* Low Noble Ponytail (#094) */}
        {config.ponytail === 'low_noble' && (
          <group name="nordic-low-noble-ponytail">
            <VoxelBlock
              position={[0, -0.060, -0.290]}
              size={[0.152, 0.046, 0.078]}
              color={config.ornament !== 'none' ? ornamentColor : leatherCol}
            />
            <VoxelBlock position={[0, -0.148, -0.298]} size={[0.138, 0.138, 0.070]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0, -0.262, -0.292]} size={[0.120, 0.132, 0.062]} color={shadowCol} texture={hairTexture} />
            <VoxelBlock position={[0, -0.370, -0.284]} size={[0.106, 0.125, 0.054]} color={deepShadowCol} texture={hairTexture} />
            <HairCard position={[0, -0.220, -0.328]} size={[0.115, 0.145]} direction={[0, -0.95, -0.30]} outward={[0, 0.10, -0.99]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0, -0.325, -0.305]} size={[0.096, 0.145]} direction={[0, -0.95, -0.30]} outward={[0, 0.10, -0.99]} roll={0.62} color={baseCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[-0.042, -0.425, -0.282]} size={[0.078, 0.132]} direction={[-0.14, -0.94, -0.30]} outward={[-0.26, 0.10, -0.96]} color={highlightCol} texture={cardTexture} alphaType="tapered" />
            <HairCard position={[0, -0.438, -0.286]} size={[0.105, 0.142]} direction={[0, -0.94, -0.32]} outward={[0, 0.10, -0.99]} color={brightCol} texture={cardTexture} alphaType="tapered" />
            <HairCard position={[0, -0.438, -0.286]} size={[0.095, 0.135]} direction={[0, -0.94, -0.32]} outward={[0, 0.10, -0.99]} roll={-0.62} color={highlightCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[0.042, -0.425, -0.282]} size={[0.078, 0.132]} direction={[0.14, -0.94, -0.30]} outward={[0.26, 0.10, -0.96]} color={highlightCol} texture={cardTexture} alphaType="tapered" />
          </group>
        )}

        {/* Short Length Tight Nape Finish */}
        {config.length === 'short' && !isShavedNape && !isMohawk && !isFullUpdo && (
          <group name="nordic-short-nape">
            <VoxelBlock position={[0, -0.01, -0.272]} size={[0.32, 0.10, 0.048]} color={deepShadowCol} texture={hairTexture} />
            <VoxelBlock position={[0, -0.052, -0.268]} size={[0.25, 0.07, 0.038]} color={deepShadowCol} texture={hairTexture} />
            <HairCard position={[-0.095, -0.075, -0.272]} size={[0.078, 0.064]} direction={[-0.16, -0.92, -0.32]} outward={[-0.22, 0.12, -0.96]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0, -0.082, -0.276]} size={[0.094, 0.068]} direction={[0, -0.93, -0.34]} outward={[0, 0.14, -0.99]} color={baseCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0.095, -0.075, -0.272]} size={[0.078, 0.064]} direction={[0.16, -0.92, -0.32]} outward={[0.22, 0.12, -0.96]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
          </group>
        )}

        {/* Medium Length Nape Finish (skipped for clean full up-dos and inverted mullet's cropped nape) */}
        {config.length === 'medium' && !isShavedNape && !isMohawk && !isFullUpdo && !isInvertedMullet && (
          <group name="nordic-medium-nape">
            <VoxelBlock position={[-0.14, -0.06, -0.276]} size={[0.155, 0.155, 0.054]} color={deepShadowCol} texture={hairTexture} />
            <VoxelBlock position={[0, -0.07, -0.284]} size={[0.20, 0.165, 0.062]} color={shadowCol} texture={hairTexture} />
            <VoxelBlock position={[0.14, -0.06, -0.276]} size={[0.155, 0.155, 0.054]} color={deepShadowCol} texture={hairTexture} />
            <VoxelBlock position={[-0.10, -0.17, -0.276]} size={[0.13, 0.13, 0.048]} color={shadowCol} texture={hairTexture} />
            <VoxelBlock position={[0, -0.175, -0.280]} size={[0.19, 0.135, 0.056]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0.10, -0.17, -0.276]} size={[0.13, 0.13, 0.048]} color={shadowCol} texture={hairTexture} />

            {/* Long Mullet Trailing Nape (#127) */}
            {isLongMullet && (
              <>
                <VoxelBlock position={[0, -0.295, -0.282]} size={[0.185, 0.165, 0.062]} color={baseCol} texture={hairTexture} />
                <VoxelBlock position={[0, -0.415, -0.278]} size={[0.145, 0.135, 0.054]} color={highlightCol} texture={hairTexture} />
                {/* Continuous Mid-Mullet Cascade Cards */}
                <HairCard position={[-0.065, -0.320, -0.294]} size={[0.084, 0.125]} direction={[-0.10, -0.94, -0.32]} outward={[-0.22, 0.12, -0.96]} color={baseCol} texture={cardTexture} alphaType="feathered" />
                <HairCard position={[0, -0.325, -0.302]} size={[0.115, 0.135]} direction={[0, -0.94, -0.34]} outward={[0, 0.14, -0.99]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
                <HairCard position={[0.065, -0.320, -0.294]} size={[0.084, 0.125]} direction={[0.10, -0.94, -0.32]} outward={[0.22, 0.12, -0.96]} color={baseCol} texture={cardTexture} alphaType="feathered" />
                <HairCard position={[0, -0.410, -0.298]} size={[0.110, 0.128]} direction={[0, -0.94, -0.34]} outward={[0, 0.14, -0.99]} color={highlightCol} texture={cardTexture} alphaType="wisps" />
                <SculptedHairStrand position={[0, -0.485, -0.280]} size={[0.125, 0.140]} direction={[0, -0.94, -0.34]} outward={[0, 0.14, -0.99]} color={brightCol} highlightColor={brightCol} taperFactor={0.40} />
              </>
            )}

            {/* Curly Medium Nape Coils (#054) */}
            {isCurly && (
              <>
                <VoxelBlock position={[-0.11, -0.16, -0.305]} size={[0.088, 0.095, 0.076]} rotation={[0.22, 0.18, 0.12]} color={highlightCol} texture={hairTexture} />
                <VoxelBlock position={[0, -0.19, -0.312]} size={[0.105, 0.105, 0.082]} rotation={[-0.18, 0.25, 0]} color={brightCol} texture={hairTexture} />
                <VoxelBlock position={[0.11, -0.16, -0.305]} size={[0.088, 0.095, 0.076]} rotation={[0.22, -0.18, -0.12]} color={highlightCol} texture={hairTexture} />
              </>
            )}

            <SculptedHairStrand position={[-0.08, -0.23, -0.282]} size={[0.085, 0.105]} direction={[-0.10, -0.93, -0.34]} outward={[-0.18, 0.14, -0.97]} color={baseCol} highlightColor={highlightCol} longitudinalCurve={isCurledIn ? -0.05 : 0.035} transverseArch={0.018} normalMapType={normalFlowType} normalStrength={2.0} taperFactor={0.55} />
            <SculptedHairStrand position={[0.08, -0.23, -0.282]} size={[0.085, 0.105]} direction={[0.10, -0.93, -0.34]} outward={[0.18, 0.14, -0.97]} color={baseCol} highlightColor={highlightCol} longitudinalCurve={isCurledIn ? -0.05 : 0.035} transverseArch={0.018} normalMapType={normalFlowType} normalStrength={2.0} taperFactor={0.55} />
            <HairCard position={[-0.145, -0.14, -0.292]} size={[0.088, 0.108]} direction={[-0.22, -0.92, -0.32]} outward={[-0.36, 0.12, -0.92]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[-0.145, -0.14, -0.292]} size={[0.082, 0.102]} direction={[-0.22, -0.92, -0.32]} outward={[-0.36, 0.12, -0.92]} roll={0.52} color={baseCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[0.145, -0.14, -0.292]} size={[0.088, 0.108]} direction={[0.22, -0.92, -0.32]} outward={[0.36, 0.12, -0.92]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0.145, -0.14, -0.292]} size={[0.082, 0.102]} direction={[0.22, -0.92, -0.32]} outward={[0.36, 0.12, -0.92]} roll={-0.52} color={baseCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[-0.10, -0.235, -0.288]} size={[0.085, 0.105]} direction={[-0.14, -0.93, -0.34]} outward={[-0.22, 0.12, -0.96]} color={highlightCol} texture={cardTexture} alphaType="tapered" />
            <HairCard position={[0, -0.245, -0.290]} size={[0.105, 0.115]} direction={[0, -0.93, -0.36]} outward={[0, 0.14, -0.99]} color={brightCol} texture={cardTexture} alphaType="tapered" />
            <HairCard position={[0.10, -0.235, -0.288]} size={[0.085, 0.105]} direction={[0.14, -0.93, -0.34]} outward={[0.22, 0.12, -0.96]} color={highlightCol} texture={cardTexture} alphaType="tapered" />
          </group>
        )}

        {/* Inverted Mullet Short Cropped Nape (#014) */}
        {isInvertedMullet && (
          <group name="nordic-inverted-mullet-short-nape">
            <VoxelBlock position={[0, -0.015, -0.270]} size={[0.30, 0.105, 0.044]} color={deepShadowCol} texture={hairTexture} />
            <HairCard position={[0, -0.065, -0.276]} size={[0.110, 0.068]} direction={[0, -0.94, -0.34]} outward={[0, 0.14, -0.99]} color={baseCol} texture={cardTexture} alphaType="feathered" />
          </group>
        )}

        {/* Shoulder Length Flow (Rendered ONLY when NOT a full up-do!) */}
        {(config.length === 'shoulder' || config.length === 'waist') && !isMohawk && !isFullUpdo && (
          <group name="nordic-shoulder-flow">
            {/* Upper & Mid Shoulder Cascade */}
            <VoxelBlock position={[-0.15, -0.06, isWavy ? -0.290 : -0.278]} size={[isPoofy ? 0.185 : 0.16, 0.155, 0.056]} color={deepShadowCol} texture={hairTexture} />
            <VoxelBlock position={[0, -0.07, -0.286]} size={[0.20, 0.165, 0.066]} color={shadowCol} texture={hairTexture} />
            <VoxelBlock position={[0.15, -0.06, isWavy ? -0.290 : -0.278]} size={[isPoofy ? 0.185 : 0.16, 0.155, 0.056]} color={deepShadowCol} texture={hairTexture} />

            <VoxelBlock position={[-0.145, -0.19, isWavy ? -0.264 : -0.274]} size={[isPoofy ? 0.175 : 0.15, 0.155, 0.054]} color={deepShadowCol} texture={hairTexture} />
            <VoxelBlock position={[0, -0.20, isWavy ? -0.298 : -0.282]} size={[0.195, 0.165, 0.062]} color={shadowCol} texture={hairTexture} />
            <VoxelBlock position={[0.145, -0.19, isWavy ? -0.264 : -0.274]} size={[isPoofy ? 0.175 : 0.15, 0.155, 0.054]} color={deepShadowCol} texture={hairTexture} />

            <VoxelBlock position={[-0.135, isAsymmetric ? -0.28 : -0.32, isWavy ? -0.288 : -0.270]} size={[0.135, isAsymmetric ? 0.115 : 0.150, 0.050]} color={shadowCol} texture={hairTexture} />
            <VoxelBlock position={[0, -0.325, -0.278]} size={[0.19, 0.155, 0.058]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0.135, isAsymmetric ? -0.36 : -0.32, isWavy ? -0.288 : -0.270]} size={[0.135, isAsymmetric ? 0.180 : 0.150, 0.050]} color={shadowCol} texture={hairTexture} />

            {/* Full 3D Curly Ringlet Clusters Along Back (#041, #046, #117, #124, #140) OR Curled Tips Only (#052) */}
            {isCurly && (
              <group name="nordic-back-curls">
                {!isCurledTipsOnly && (
                  <>
                    <VoxelBlock position={[-0.14, -0.12, -0.305]} size={[0.095, 0.105, 0.075]} rotation={[0.25, 0.18, 0.12]} color={highlightCol} texture={hairTexture} />
                    <VoxelBlock position={[0.14, -0.14, -0.305]} size={[0.095, 0.105, 0.075]} rotation={[-0.22, -0.18, -0.12]} color={highlightCol} texture={hairTexture} />
                    <VoxelBlock position={[0, -0.22, -0.314]} size={[0.115, 0.115, 0.082]} rotation={[0.22, 0.25, 0]} color={brightCol} texture={hairTexture} />
                  </>
                )}
                {/* Bottom Springy Ringlet Curls (ALL curly styles incl. #052!) */}
                <VoxelBlock position={[-0.125, -0.355, -0.296]} size={[0.095, 0.105, 0.082]} rotation={[0.32, 0.24, 0.14]} color={brightCol} texture={hairTexture} />
                <VoxelBlock position={[0, -0.370, -0.304]} size={[0.115, 0.115, 0.088]} rotation={[-0.28, -0.22, 0]} color={highlightCol} texture={hairTexture} />
                <VoxelBlock position={[0.125, isAsymmetric ? -0.405 : -0.355, -0.296]} size={[0.095, 0.105, 0.082]} rotation={[0.32, -0.24, -0.14]} color={brightCol} texture={hairTexture} />
              </group>
            )}

            {/* Distributed Silver Rings Along Loose Waves (#109) */}
            {ornamentStyle === 'rings_distributed' && config.braid === 'none' && (
              <group name="nordic-loose-hair-rings">
                {[
                  [-0.14, -0.14, -0.312],
                  [0.14, -0.18, -0.312],
                  [-0.08, -0.28, -0.310],
                  [0.09, -0.32, -0.310],
                  [0, -0.20, -0.318],
                  [0.26, -0.14, 0.06],
                  [-0.26, -0.16, 0.06],
                ].map(([rx, ry, rz], idx) => (
                  <mesh key={idx} position={[rx, ry, rz]} rotation={[0.2, idx * 0.4, 0]} castShadow>
                    <torusGeometry args={[0.022, 0.006, 8, 14]} />
                    <meshStandardMaterial color={silverCol} metalness={0.88} roughness={0.20} />
                  </mesh>
                ))}
              </group>
            )}

            {/* Sculpted Ribbons & Layered / Feathered / Tapered HairCards */}
            <SculptedHairStrand position={[-0.105, -0.25, -0.286]} size={[0.10, 0.155]} direction={[-0.10, -0.94, -0.32]} outward={[-0.18, 0.12, -0.97]} color={baseCol} highlightColor={highlightCol} longitudinalCurve={0.04} transverseArch={0.02} normalMapType={normalFlowType} normalStrength={2.2} />
            <SculptedHairStrand position={[0.105, -0.25, -0.286]} size={[0.10, 0.155]} direction={[0.10, -0.94, -0.32]} outward={[0.18, 0.12, -0.97]} color={baseCol} highlightColor={highlightCol} longitudinalCurve={0.04} transverseArch={0.02} normalMapType={normalFlowType} normalStrength={2.2} />
            <SculptedHairStrand position={[-0.085, -0.39, -0.282]} size={[0.095, 0.145]} direction={[-0.08, -0.94, -0.34]} outward={[-0.16, 0.12, -0.98]} color={baseCol} highlightColor={highlightCol} longitudinalCurve={0.045} transverseArch={0.02} normalMapType={normalFlowType} normalStrength={2.2} taperFactor={tipStyle === 'layered' ? 0.72 : 0.55} />
            <SculptedHairStrand position={[0.085, -0.39, -0.282]} size={[0.095, 0.145]} direction={[0.08, -0.94, -0.34]} outward={[0.16, 0.12, -0.98]} color={baseCol} highlightColor={highlightCol} longitudinalCurve={0.045} transverseArch={0.02} normalMapType={normalFlowType} normalStrength={2.2} taperFactor={tipStyle === 'layered' ? 0.72 : 0.55} />
            <SculptedHairStrand position={[0, -0.40, -0.286]} size={[0.125, 0.155]} direction={[0, -0.93, -0.36]} outward={[0, 0.14, -0.99]} color={baseCol} highlightColor={highlightCol} longitudinalCurve={0.05} transverseArch={0.025} normalMapType={normalFlowType} normalStrength={2.2} taperFactor={0.5} />

            {/* Mid-Cascade HairCards with crossed Hytale X-cards on lateral silhouettes */}
            <HairCard position={[-0.175, -0.18, -0.285]} size={[0.088, 0.138]} direction={[-0.20, -0.93, -0.30]} outward={[-0.42, 0.10, -0.90]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[-0.175, -0.18, -0.285]} size={[0.082, 0.132]} direction={[-0.20, -0.93, -0.30]} outward={[-0.42, 0.10, -0.90]} roll={0.54} color={baseCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[0, -0.19, -0.308]} size={[0.135, 0.145]} direction={[0, -0.94, -0.34]} outward={[0, 0.12, -0.99]} color={brightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0.175, -0.18, -0.285]} size={[0.088, 0.138]} direction={[0.20, -0.93, -0.30]} outward={[0.42, 0.10, -0.90]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0.175, -0.18, -0.285]} size={[0.082, 0.132]} direction={[0.20, -0.93, -0.30]} outward={[0.42, 0.10, -0.90]} roll={-0.54} color={baseCol} texture={cardTexture} alphaType="wisps" />

            {/* Lower-Shoulder Continuous Bridge Tier (y = -0.30, bridging mid-cascade into tips) */}
            <HairCard position={[-0.135, -0.300, -0.292]} size={[0.090, 0.132]} direction={[-0.14, -0.93, -0.32]} outward={[-0.28, 0.10, -0.95]} color={baseCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0, -0.305, -0.302]} size={[0.125, 0.140]} direction={[0, -0.94, -0.34]} outward={[0, 0.12, -0.99]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0.135, -0.300, -0.292]} size={[0.090, 0.132]} direction={[0.14, -0.93, -0.32]} outward={[0.28, 0.10, -0.95]} color={baseCol} texture={cardTexture} alphaType="feathered" />

            {/* Layered Waterfall Steps (#146, #045, #050) */}
            {tipStyle === 'layered' && (
              <>
                <HairCard position={[-0.14, -0.24, -0.305]} size={[0.095, 0.125]} direction={[-0.18, -0.91, -0.36]} outward={[-0.30, 0.16, -0.94]} color={brightCol} texture={cardTexture} alphaType="feathered" />
                <HairCard position={[0.14, -0.24, -0.305]} size={[0.095, 0.125]} direction={[0.18, -0.91, -0.36]} outward={[0.30, 0.16, -0.94]} color={brightCol} texture={cardTexture} alphaType="feathered" />
              </>
            )}

            {/* Shoulder Tip HairCards */}
            <HairCard position={[-0.145, -0.395, -0.280]} size={[0.085, 0.125]} direction={[-0.16, -0.93, -0.32]} outward={[-0.32, 0.10, -0.94]} color={highlightCol} texture={cardTexture} alphaType="tapered" />
            <HairCard position={[0, -0.415, -0.292]} size={[0.120, 0.135]} direction={[0, -0.93, -0.36]} outward={[0, 0.12, -0.99]} color={brightCol} texture={cardTexture} alphaType="tapered" />
            <HairCard position={[0.145, -0.395, -0.280]} size={[0.085, 0.125]} direction={[0.16, -0.93, -0.32]} outward={[0.32, 0.10, -0.94]} color={highlightCol} texture={cardTexture} alphaType="tapered" />
          </group>
        )}

        {/* Waist Length Flow (y down to -0.72) */}
        {config.length === 'waist' && !isMohawk && !isFullUpdo && (
          <group name="nordic-waist-flow">
            <VoxelBlock position={[-0.12, -0.46, isWavy ? -0.280 : -0.268]} size={[isPoofy ? 0.145 : 0.125, 0.165, 0.048]} color={deepShadowCol} texture={hairTexture} />
            <VoxelBlock position={[0, -0.465, -0.276]} size={[0.185, 0.170, 0.056]} color={shadowCol} texture={hairTexture} />
            <VoxelBlock position={[0.12, -0.46, isWavy ? -0.280 : -0.268]} size={[isPoofy ? 0.145 : 0.125, 0.165, 0.048]} color={deepShadowCol} texture={hairTexture} />

            <VoxelBlock position={[-0.10, -0.60, isWavy ? -0.254 : -0.264]} size={[0.105, 0.155, 0.044]} color={shadowCol} texture={hairTexture} />
            <VoxelBlock position={[0, -0.605, isWavy ? -0.286 : -0.272]} size={[0.165, 0.165, 0.052]} color={baseCol} texture={hairTexture} />
            <VoxelBlock position={[0.10, -0.60, isWavy ? -0.254 : -0.264]} size={[0.105, 0.155, 0.044]} color={shadowCol} texture={hairTexture} />

            {isCurly && (
              <>
                <VoxelBlock position={[-0.095, -0.56, -0.295]} size={[0.095, 0.115, 0.080]} rotation={[0.25, 0.22, 0.12]} color={highlightCol} texture={hairTexture} />
                <VoxelBlock position={[0, -0.64, -0.300]} size={[0.115, 0.125, 0.085]} rotation={[-0.22, -0.20, 0]} color={brightCol} texture={hairTexture} />
                <VoxelBlock position={[0.095, -0.56, -0.295]} size={[0.095, 0.115, 0.080]} rotation={[0.25, -0.22, -0.12]} color={highlightCol} texture={hairTexture} />
              </>
            )}

            {/* Continuous Waist Cascade Bridge Cards (y = -0.38 & -0.62) */}
            <HairCard position={[-0.115, -0.405, -0.288]} size={[0.090, 0.142]} direction={[-0.12, -0.94, -0.30]} outward={[-0.28, 0.10, -0.95]} color={baseCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0, -0.415, -0.296]} size={[0.122, 0.150]} direction={[0, -0.94, -0.32]} outward={[0, 0.10, -0.99]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0.115, -0.405, -0.288]} size={[0.090, 0.142]} direction={[0.12, -0.94, -0.30]} outward={[0.28, 0.10, -0.95]} color={baseCol} texture={cardTexture} alphaType="feathered" />

            <SculptedHairStrand position={[-0.085, -0.70, -0.272]} size={[0.095, 0.15]} direction={[-0.08, -0.94, -0.32]} outward={[-0.20, 0.10, -0.97]} color={baseCol} highlightColor={highlightCol} longitudinalCurve={0.04} transverseArch={0.02} normalMapType={normalFlowType} normalStrength={2.1} taperFactor={0.48} />
            <SculptedHairStrand position={[0.085, -0.70, -0.272]} size={[0.095, 0.15]} direction={[0.08, -0.94, -0.32]} outward={[0.20, 0.10, -0.97]} color={baseCol} highlightColor={highlightCol} longitudinalCurve={0.04} transverseArch={0.02} normalMapType={normalFlowType} normalStrength={2.1} taperFactor={0.48} />
            <SculptedHairStrand position={[0, -0.715, -0.278]} size={[0.125, 0.16]} direction={[0, -0.94, -0.34]} outward={[0, 0.10, -0.99]} color={baseCol} highlightColor={highlightCol} longitudinalCurve={0.04} transverseArch={0.025} normalMapType={normalFlowType} normalStrength={2.2} taperFactor={0.45} />

            <HairCard position={[-0.135, -0.52, -0.285]} size={[0.088, 0.15]} direction={[-0.14, -0.94, -0.30]} outward={[-0.36, 0.10, -0.93]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[-0.135, -0.52, -0.285]} size={[0.080, 0.145]} direction={[-0.14, -0.94, -0.30]} outward={[-0.36, 0.10, -0.93]} roll={0.52} color={baseCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[0, -0.53, -0.298]} size={[0.125, 0.16]} direction={[0, -0.94, -0.32]} outward={[0, 0.10, -0.99]} color={brightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0.135, -0.52, -0.285]} size={[0.088, 0.15]} direction={[0.14, -0.94, -0.30]} outward={[0.36, 0.10, -0.93]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0.135, -0.52, -0.285]} size={[0.080, 0.145]} direction={[0.14, -0.94, -0.30]} outward={[0.36, 0.10, -0.93]} roll={-0.52} color={baseCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[-0.095, -0.625, -0.282]} size={[0.086, 0.140]} direction={[-0.10, -0.94, -0.32]} outward={[-0.24, 0.10, -0.96]} color={baseCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0, -0.630, -0.290]} size={[0.115, 0.150]} direction={[0, -0.94, -0.34]} outward={[0, 0.10, -0.99]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0.095, -0.625, -0.282]} size={[0.086, 0.140]} direction={[0.10, -0.94, -0.32]} outward={[0.24, 0.10, -0.96]} color={baseCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[-0.095, -0.72, -0.276]} size={[0.088, 0.145]} direction={[-0.10, -0.94, -0.32]} outward={[-0.24, 0.10, -0.96]} color={highlightCol} texture={cardTexture} alphaType="tapered" />
            <HairCard position={[0, -0.735, -0.282]} size={[0.115, 0.155]} direction={[0, -0.94, -0.34]} outward={[0, 0.10, -0.99]} color={brightCol} texture={cardTexture} alphaType="tapered" />
            <HairCard position={[0.095, -0.72, -0.276]} size={[0.088, 0.145]} direction={[0.10, -0.94, -0.32]} outward={[0.24, 0.10, -0.96]} color={highlightCol} texture={cardTexture} alphaType="tapered" />
          </group>
        )}

        {/* =================================================================== */}
        {/* CASCADING BRAIDS (Differentiated by variant, thickness & ornaments) */}
        {/* =================================================================== */}

        {/* Central Norse Braid (Proud 3D Relief + Root/Tip Card Bridges) */}
        {config.braid === 'central' && (
          <group name="nordic-central-braid">
            <PolygonalBraid3D
              position={[0, braidVariant === 'nape_low' ? -0.15 : -0.06, -0.334]}
              rotation={[-0.12, 0, 0]}
              radius={braidBaseRadius * 1.15}
              height={braidVariant === 'nape_low' ? 0.36 : config.length === 'waist' ? 0.60 : 0.47}
              linksCount={config.length === 'waist' ? 8 : 6}
              taper={0.78}
              color={baseCol}
              highlightColor={highlightCol}
              showBead={config.ornament !== 'none'}
              beadColor={ornamentColor}
              beadPosition={0.85}
            />

            {/* Incorporated Mini Feeder Braids Merging Into Heavy Central Plait (#080) */}
            {braidVariant === 'mini_incorporated' && (
              <>
                <PolygonalBraid3D position={[0.125, 0.08, -0.312]} rotation={[-0.12, 0, 0.38]} radius={0.028} height={0.25} linksCount={4} taper={0.85} color={highlightCol} highlightColor={brightCol} />
                <PolygonalBraid3D position={[-0.125, 0.08, -0.312]} rotation={[-0.12, 0, -0.38]} radius={0.028} height={0.25} linksCount={4} taper={0.85} color={highlightCol} highlightColor={brightCol} />
              </>
            )}

            {/* Central Ornament Variations: Rings (#035), Silver Cuffs (#075, #102), Bone Beads (#101), Leather Wraps (#034) */}
            {(ornamentStyle === 'rings_distributed' || ornamentStyle === 'cuffs_prata') && (
              <group name="nordic-central-braid-rings">
                {[-0.02, -0.12, -0.22].map((ry, idx) => (
                  <mesh key={idx} position={[0, ry, -0.334]} rotation={[Math.PI / 2 - 0.12, 0, 0]} castShadow>
                    <cylinderGeometry
                      args={[
                        braidBaseRadius * 1.40,
                        braidBaseRadius * 1.40,
                        ornamentStyle === 'cuffs_prata' ? 0.032 : 0.014,
                        14,
                      ]}
                    />
                    <meshStandardMaterial color={ornamentColor} metalness={0.85} roughness={0.22} />
                  </mesh>
                ))}
              </group>
            )}
            {ornamentStyle === 'beads_bone' && (
              <group name="nordic-central-bone-beads">
                {[0.02, -0.10, -0.21].map((by, idx) => (
                  <VoxelBlock key={idx} position={[0, by, -0.334]} size={[0.124, 0.034, 0.124]} rotation={[-0.12, 0.4, 0]} color={boneCol} />
                ))}
              </group>
            )}
            {ornamentStyle === 'leather_wraps' && (
              <group name="nordic-central-leather-wraps">
                {[0.04, -0.06, -0.16].map((ly, idx) => (
                  <VoxelBlock key={idx} position={[0, ly, -0.334]} size={[0.144, 0.024, 0.144]} rotation={[-0.12, 0, idx % 2 === 0 ? 0.25 : -0.25]} color={leatherCol} />
                ))}
              </group>
            )}

            <HairCard position={[0, braidVariant === 'nape_low' ? 0.02 : 0.14, -0.312]} size={[0.088, 0.100]} direction={[0, -0.94, -0.34]} outward={[0, 0.16, -0.98]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0, config.length === 'waist' ? -0.32 : -0.255, -0.328]} size={[0.082, 0.105]} direction={[0, -0.96, -0.26]} outward={[0, 0.10, -0.99]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0, config.length === 'waist' ? -0.40 : -0.330, -0.328]} size={[0.084, 0.118]} direction={[0, -0.96, -0.26]} outward={[0, 0.10, -0.99]} color={brightCol} texture={cardTexture} alphaType="tapered" />
            <HairCard position={[0, config.length === 'waist' ? -0.40 : -0.330, -0.328]} size={[0.078, 0.112]} direction={[0, -0.96, -0.26]} outward={[0, 0.10, -0.99]} roll={Math.PI / 2} color={highlightCol} texture={cardTexture} alphaType="wisps" />
          </group>
        )}

        {/* Fishtail Braid (Proud 3D Relief + Card Bridges) */}
        {config.braid === 'fishtail' && (
          <group name="nordic-fishtail-braid">
            <PolygonalBraid3D
              position={[0, -0.07, -0.336]}
              rotation={[-0.14, 0, 0]}
              radius={0.062}
              height={config.length === 'waist' ? 0.62 : 0.49}
              linksCount={config.length === 'waist' ? 11 : 8}
              taper={0.75}
              color={baseCol}
              highlightColor={highlightCol}
              showBead={config.ornament !== 'none'}
              beadColor={ornamentColor}
              beadPosition={0.88}
            />
            <HairCard position={[0, 0.14, -0.312]} size={[0.092, 0.102]} direction={[0, -0.94, -0.34]} outward={[0, 0.16, -0.98]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0, config.length === 'waist' ? -0.34 : -0.275, -0.330]} size={[0.084, 0.108]} direction={[0, -0.95, -0.28]} outward={[0, 0.10, -0.99]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0, config.length === 'waist' ? -0.42 : -0.350, -0.330]} size={[0.088, 0.122]} direction={[0, -0.95, -0.28]} outward={[0, 0.10, -0.99]} color={brightCol} texture={cardTexture} alphaType="tapered" />
            <HairCard position={[0, config.length === 'waist' ? -0.42 : -0.350, -0.330]} size={[0.082, 0.116]} direction={[0, -0.95, -0.28]} outward={[0, 0.10, -0.99]} roll={Math.PI / 2} color={highlightCol} texture={cardTexture} alphaType="wisps" />
          </group>
        )}

        {/* Twin Lateral Braids (Pushed Proud + Ornament Synced + Continuous Tassels) */}
        {config.braid === 'twin_lateral' && (
          <group name="nordic-twin-lateral-braids">
            {[1, -1].map((sideSign) => {
              const xPos = braidVariant === 'thin_temple' ? sideSign * 0.278 : sideSign * 0.298;
              const zPos = braidVariant === 'thin_temple' ? 0.165 : 0.108;
              const braidHeight = isLooseBraidEnds ? 0.31 : config.length === 'waist' ? 0.58 : 0.45;
              const braidY = isLooseBraidEnds ? -0.04 : config.length === 'waist' ? -0.18 : -0.12;
              const rad = braidVariant === 'thin_temple' ? 0.023 : braidVariant === 'thick_heavy' ? 0.048 : 0.037;

              return (
                <group key={sideSign}>
                  <HairCard
                    position={[xPos * 0.96, braidY + braidHeight * 0.48, zPos - 0.015]}
                    size={[0.058, 0.085]}
                    direction={[sideSign * 0.10, -0.96, 0.16]}
                    outward={[sideSign * 0.85, 0.10, 0.50]}
                    color={highlightCol}
                    texture={cardTexture}
                    alphaType="feathered"
                  />
                  <PolygonalBraid3D
                    position={[xPos, braidY, zPos]}
                    rotation={[0.10, 0, -sideSign * 0.08]}
                    radius={rad}
                    height={braidHeight}
                    linksCount={isLooseBraidEnds ? 5 : 7}
                    taper={0.78}
                    color={baseCol}
                    highlightColor={highlightCol}
                    showBead={config.ornament !== 'none'}
                    beadColor={ornamentColor}
                    beadPosition={0.85}
                  />

                  {/* Multicolor Braided Wool Wraps (#104) */}
                  {ornamentStyle === 'wool_multicolor' && (
                    <>
                      <VoxelBlock position={[xPos, 0.02, zPos]} size={[rad * 2.5, 0.032, rad * 2.5]} color={tealWoolCol} />
                      <VoxelBlock position={[xPos, -0.09, zPos + 0.01]} size={[rad * 2.5, 0.032, rad * 2.5]} color={saffronWoolCol} />
                      <VoxelBlock position={[xPos, -0.20, zPos + 0.02]} size={[rad * 2.5, 0.032, rad * 2.5]} color={ribbonCol} />
                    </>
                  )}

                  {/* Woven Fabric Ribbon Bows (#077) */}
                  {ornamentStyle === 'fabric_ribbons' && (
                    <>
                      <VoxelBlock position={[xPos, -0.02, zPos + 0.01]} size={[rad * 2.8, 0.026, rad * 2.8]} color={ribbonCol} />
                      <VoxelBlock position={[xPos, -0.22, zPos + 0.02]} size={[rad * 2.6, 0.026, rad * 2.6]} color={ribbonCol} />
                      <SculptedHairStrand position={[xPos + sideSign * 0.02, -0.29, zPos + 0.03]} size={[0.034, 0.095]} direction={[sideSign * 0.24, -0.95, 0.12]} outward={[sideSign * 0.6, 0, 0.8]} color={ribbonCol} highlightColor="#dc2626" taperFactor={0.85} />
                    </>
                  )}

                  {/* Small Cloth Strips / Streamers (#112) */}
                  {ornamentStyle === 'cloth_tails' && (
                    <>
                      <VoxelBlock position={[xPos, -0.18, zPos + 0.02]} size={[rad * 2.4, 0.022, rad * 2.4]} color={indigoClothCol} />
                      <SculptedHairStrand position={[xPos + sideSign * 0.022, -0.28, zPos + 0.02]} size={[0.028, 0.11]} direction={[sideSign * 0.22, -0.95, 0.14]} outward={[sideSign * 0.6, 0, 0.8]} color={linenClothCol} highlightColor="#ffffff" taperFactor={0.75} />
                      <SculptedHairStrand position={[xPos - sideSign * 0.016, -0.27, zPos + 0.03]} size={[0.024, 0.095]} direction={[-sideSign * 0.18, -0.96, 0.10]} outward={[sideSign * 0.5, 0, 0.85]} color={indigoClothCol} highlightColor="#3b82f6" taperFactor={0.75} />
                    </>
                  )}

                  {/* Glowing Amber Beads (#074, #100) */}
                  {ornamentStyle === 'beads_amber' && (
                    <>
                      <mesh position={[xPos, -0.02, zPos]} castShadow>
                        <dodecahedronGeometry args={[rad * 1.45, 0]} />
                        <meshStandardMaterial color={amberCol} metalness={0.2} roughness={0.14} emissive="#92400e" emissiveIntensity={0.35} />
                      </mesh>
                      <mesh position={[xPos, -0.16, zPos + 0.015]} castShadow>
                        <dodecahedronGeometry args={[rad * 1.40, 0]} />
                        <meshStandardMaterial color={amberCol} metalness={0.2} roughness={0.14} emissive="#92400e" emissiveIntensity={0.35} />
                      </mesh>
                    </>
                  )}

                  {/* Criss-Cross Leather Cord Binding Along Braid (#076) */}
                  {ornamentStyle === 'cord_criss_cross' && (
                    <>
                      <VoxelBlock position={[xPos, -0.02, zPos + 0.01]} size={[rad * 2.4, 0.015, rad * 2.4]} rotation={[0, 0, 0.45]} color={leatherCol} />
                      <VoxelBlock position={[xPos, -0.08, zPos + 0.015]} size={[rad * 2.4, 0.015, rad * 2.4]} rotation={[0, 0, -0.45]} color={leatherCol} />
                      <VoxelBlock position={[xPos, -0.14, zPos + 0.02]} size={[rad * 2.4, 0.015, rad * 2.4]} rotation={[0, 0, 0.45]} color={leatherCol} />
                    </>
                  )}

                  {/* Silver Hoop Rings (#103) */}
                  {ornamentStyle === 'rings_distributed' && (
                    <>
                      <mesh position={[xPos, 0.01, zPos]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                        <torusGeometry args={[rad * 1.32, 0.006, 8, 14]} />
                        <meshStandardMaterial color={silverCol} metalness={0.9} roughness={0.18} />
                      </mesh>
                      <mesh position={[xPos, -0.13, zPos + 0.01]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                        <torusGeometry args={[rad * 1.28, 0.006, 8, 14]} />
                        <meshStandardMaterial color={silverCol} metalness={0.9} roughness={0.18} />
                      </mesh>
                    </>
                  )}

                  {/* Loose Unbound Flared Brush Tassels (#036, #056) vs Tight Tip w/ Root Bridge */}
                  {isLooseBraidEnds ? (
                    <>
                      <HairCard position={[xPos, -0.195, zPos + 0.015]} size={[0.068, 0.115]} direction={[sideSign * 0.14, -0.96, 0.14]} outward={[sideSign * 0.72, 0, 0.68]} color={baseCol} texture={cardTexture} alphaType="feathered" />
                      <SculptedHairStrand position={[xPos, -0.255, zPos + 0.02]} size={[0.072, 0.145]} direction={[sideSign * 0.14, -0.96, 0.14]} outward={[sideSign * 0.72, 0, 0.68]} color={brightCol} highlightColor={brightCol} longitudinalCurve={0.04} transverseArch={0.02} normalMapType="wavy" taperFactor={0.95} alphaType="feathered" />
                      <HairCard position={[xPos + sideSign * 0.018, -0.265, zPos + 0.02]} size={[0.075, 0.145]} direction={[sideSign * 0.22, -0.94, 0.16]} outward={[sideSign * 0.75, 0, 0.65]} roll={0.48} color={highlightCol} texture={cardTexture} alphaType="wisps" />
                    </>
                  ) : (
                    <>
                      <HairCard position={[xPos - sideSign * 0.004, braidY - braidHeight * 0.48, zPos + 0.008]} size={[0.056, 0.095]} direction={[sideSign * 0.10, -0.97, 0.12]} outward={[sideSign * 0.70, 0, 0.70]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
                      <HairCard position={[xPos - sideSign * 0.004, braidY - braidHeight * 0.54, zPos + 0.01]} size={[0.058, 0.108]} direction={[sideSign * 0.10, -0.97, 0.12]} outward={[sideSign * 0.70, 0, 0.70]} color={brightCol} texture={cardTexture} alphaType="tapered" />
                      {!showSideAccessoryAtTip && (
                        <HairCard position={[xPos - sideSign * 0.004, braidY - braidHeight * 0.54, zPos + 0.01]} size={[0.054, 0.102]} direction={[sideSign * 0.10, -0.97, 0.12]} outward={[sideSign * 0.70, 0, 0.70]} roll={Math.PI / 2} color={highlightCol} texture={cardTexture} alphaType="wisps" />
                      )}
                    </>
                  )}
                </group>
              );
            })}
          </group>
        )}

        {/* Multiple Parallel / Disordered Norse Braids (#018, #057, #062, #107, #119, #141, #150) */}
        {config.braid === 'multiple' && (
          <group name="nordic-multiple-braids">
            <PolygonalBraid3D
              position={[0, config.length === 'waist' ? -0.14 : -0.06, -0.334]}
              rotation={[-0.12, 0, braidVariant === 'asymmetrical_trio' ? 0.08 : 0]}
              radius={braidVariant === 'thin_temple' ? 0.031 : 0.050}
              height={isLooseBraidEnds ? 0.38 : config.length === 'waist' ? 0.56 : 0.45}
              linksCount={config.length === 'waist' ? 8 : 6}
              taper={0.80}
              color={baseCol}
              highlightColor={highlightCol}
              showBead={config.ornament !== 'none'}
              beadColor={ornamentColor}
              beadPosition={0.85}
            />
            <PolygonalBraid3D
              position={[0.122, braidVariant === 'asymmetrical_trio' ? -0.02 : -0.06, -0.320]}
              rotation={[-0.12, 0, -0.05]}
              radius={braidVariant === 'thin_temple' ? 0.026 : 0.041}
              height={braidVariant === 'asymmetrical_trio' ? 0.34 : isLooseBraidEnds ? 0.36 : config.length === 'waist' ? 0.54 : 0.43}
              linksCount={6}
              taper={0.78}
              color={shadowCol}
              highlightColor={baseCol}
              showBead={config.ornament !== 'none'}
              beadColor={ornamentColor}
              beadPosition={0.82}
            />
            <PolygonalBraid3D
              position={[-0.122, braidVariant === 'asymmetrical_trio' ? -0.12 : -0.06, -0.320]}
              rotation={[-0.12, 0, 0.09]}
              radius={braidVariant === 'thin_temple' ? 0.026 : 0.041}
              height={braidVariant === 'asymmetrical_trio' ? 0.46 : isLooseBraidEnds ? 0.36 : config.length === 'waist' ? 0.54 : 0.43}
              linksCount={6}
              taper={0.78}
              color={shadowCol}
              highlightColor={baseCol}
              showBead={config.ornament !== 'none'}
              beadColor={ornamentColor}
              beadPosition={0.82}
            />
            {/* Interwoven criss-cross connector straps for #150 or #107 */}
            {(braidVariant === 'mini_incorporated' || ornamentStyle === 'leather_wraps') && (
              <>
                <VoxelBlock position={[0, -0.06, -0.326]} size={[0.27, 0.022, 0.052]} color={ornamentStyle === 'leather_wraps' ? leatherCol : silverCol} />
                <VoxelBlock position={[0, -0.22, -0.326]} size={[0.26, 0.022, 0.052]} color={ornamentStyle === 'leather_wraps' ? leatherCol : silverCol} />
              </>
            )}
            <HairCard position={[0, isLooseBraidEnds ? -0.295 : -0.245, -0.328]} size={[isLooseBraidEnds ? 0.105 : 0.072, 0.115]} direction={[0, -0.96, -0.28]} outward={[0, 0.10, -0.99]} color={baseCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0, isLooseBraidEnds ? -0.385 : -0.315, -0.328]} size={[isLooseBraidEnds ? 0.108 : 0.072, 0.128]} direction={[0, -0.96, -0.28]} outward={[0, 0.10, -0.99]} color={brightCol} texture={cardTexture} alphaType={isLooseBraidEnds ? 'feathered' : 'tapered'} />
            <HairCard position={[0, isLooseBraidEnds ? -0.385 : -0.315, -0.328]} size={[isLooseBraidEnds ? 0.098 : 0.068, 0.120]} direction={[0, -0.96, -0.28]} outward={[0, 0.10, -0.99]} roll={Math.PI / 2} color={highlightCol} texture={cardTexture} alphaType="wisps" />
          </group>
        )}

        {/* Double Nape Braids (#023 nape_low vs #067 double_high vs #135) */}
        {config.braid === 'double_nape' && (
          <group name="nordic-double-nape-braids">
            <PolygonalBraid3D
              position={[0.078, braidVariant === 'double_high' ? 0.02 : -0.10, -0.330]}
              rotation={[-0.12, 0, -0.04]}
              radius={0.047}
              height={braidVariant === 'double_high' ? 0.50 : 0.43}
              linksCount={6}
              taper={0.75}
              color={baseCol}
              highlightColor={highlightCol}
              showBead={config.ornament !== 'none'}
              beadColor={ornamentColor}
              beadPosition={0.86}
            />
            <PolygonalBraid3D
              position={[-0.078, braidVariant === 'double_high' ? 0.02 : -0.10, -0.330]}
              rotation={[-0.12, 0, 0.04]}
              radius={0.047}
              height={braidVariant === 'double_high' ? 0.50 : 0.43}
              linksCount={6}
              taper={0.75}
              color={baseCol}
              highlightColor={highlightCol}
              showBead={config.ornament !== 'none'}
              beadColor={ornamentColor}
              beadPosition={0.86}
            />
            <HairCard position={[0.082, -0.265, -0.326]} size={[0.064, 0.095]} direction={[0.06, -0.96, -0.26]} outward={[0.16, 0.10, -0.98]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[-0.082, -0.265, -0.326]} size={[0.064, 0.095]} direction={[-0.06, -0.96, -0.26]} outward={[-0.16, 0.10, -0.98]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0.084, -0.335, -0.326]} size={[0.066, 0.102]} direction={[0.06, -0.96, -0.26]} outward={[0.16, 0.10, -0.98]} color={brightCol} texture={cardTexture} alphaType="tapered" />
            <HairCard position={[0.084, -0.335, -0.326]} size={[0.062, 0.098]} direction={[0.06, -0.96, -0.26]} outward={[0.16, 0.10, -0.98]} roll={Math.PI / 2} color={highlightCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[-0.084, -0.335, -0.326]} size={[0.066, 0.102]} direction={[-0.06, -0.96, -0.26]} outward={[-0.16, 0.10, -0.98]} color={brightCol} texture={cardTexture} alphaType="tapered" />
            <HairCard position={[-0.084, -0.335, -0.326]} size={[0.062, 0.098]} direction={[-0.06, -0.96, -0.26]} outward={[-0.16, 0.10, -0.98]} roll={Math.PI / 2} color={highlightCol} texture={cardTexture} alphaType="wisps" />
          </group>
        )}

        {/* Converging Braids & Interwoven Corset Lattice (#039, #072, #081, #093, #099, #111) */}
        {config.braid === 'converging' && (
          <group name="nordic-converging-braids">
            <PolygonalBraid3D position={[0.135, 0.06, -0.306]} rotation={[-0.14, 0, 0.32]} radius={0.036} height={0.26} linksCount={3} taper={0.9} color={baseCol} highlightColor={highlightCol} />
            <PolygonalBraid3D position={[-0.135, 0.06, -0.306]} rotation={[-0.14, 0, -0.32]} radius={0.036} height={0.26} linksCount={3} taper={0.9} color={baseCol} highlightColor={highlightCol} />
            {braidVariant === 'corset_lattice' ? (
              /* Crossed Lattice Structure (#081, #099) */
              <>
                <PolygonalBraid3D position={[0.065, -0.04, -0.322]} rotation={[-0.12, 0, -0.45]} radius={0.033} height={0.23} linksCount={3} taper={0.9} color={highlightCol} highlightColor={brightCol} />
                <PolygonalBraid3D position={[-0.065, -0.04, -0.322]} rotation={[-0.12, 0, 0.45]} radius={0.033} height={0.23} linksCount={3} taper={0.9} color={highlightCol} highlightColor={brightCol} />
              </>
            ) : (
              <>
                <VoxelBlock position={[0, -0.05, -0.324]} size={[0.115, 0.030, 0.064]} color={leatherCol} />
                {!isFullUpdo && (
                  <>
                    <PolygonalBraid3D
                      position={[0, -0.16, -0.334]}
                      rotation={[-0.10, 0, 0]}
                      radius={0.062}
                      height={0.36}
                      linksCount={5}
                      taper={0.72}
                      color={baseCol}
                      highlightColor={highlightCol}
                      showBead={config.ornament !== 'none'}
                      beadColor={ornamentColor}
                      beadPosition={0.85}
                    />
                    <HairCard position={[0, -0.295, -0.328]} size={[0.080, 0.105]} direction={[0, -0.96, -0.28]} outward={[0, 0.10, -0.99]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
                    <HairCard position={[0, -0.365, -0.328]} size={[0.084, 0.115]} direction={[0, -0.96, -0.28]} outward={[0, 0.10, -0.99]} color={brightCol} texture={cardTexture} alphaType="tapered" />
                    <HairCard position={[0, -0.365, -0.328]} size={[0.078, 0.110]} direction={[0, -0.96, -0.28]} outward={[0, 0.10, -0.99]} roll={Math.PI / 2} color={highlightCol} texture={cardTexture} alphaType="wisps" />
                  </>
                )}
              </>
            )}
          </group>
        )}

        {/* Asymmetric Side Braid (#025, #063, #065, #069 embedded Dutch side braid, #122 asymmetrical trio) */}
        {config.braid === 'side' && (
          <group name="nordic-side-braid">
            {braidVariant === 'embedded_crown' && (
              /* Raised Dutch braid arcing over top-left temple down behind ear (#025, #069) */
              <PolygonalBraid3D
                position={[0.224, 0.278, 0.04]}
                rotation={[Math.PI * 0.42, 0.15, -0.45]}
                radius={0.038}
                height={0.31}
                linksCount={5}
                taper={0.92}
                color={highlightCol}
                highlightColor={brightCol}
              />
            )}
            <HairCard position={[0.264, 0.165, 0.115]} size={[0.068, 0.095]} direction={[0.14, -0.96, 0.18]} outward={[0.70, 0, 0.70]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <PolygonalBraid3D
              position={[0.270, -0.06, 0.145]}
              rotation={[0.16, 0.12, -0.14]}
              radius={braidVariant === 'thick_heavy' ? 0.065 : 0.051}
              height={0.51}
              linksCount={7}
              taper={0.72}
              color={baseCol}
              highlightColor={highlightCol}
              showBead={config.ornament !== 'none'}
              beadColor={ornamentColor}
              beadPosition={0.85}
            />
            {braidVariant === 'asymmetrical_trio' && (
              /* Opposite staggered thinner secondary braid on left side (#122) */
              <PolygonalBraid3D
                position={[-0.276, -0.02, 0.125]}
                rotation={[0.12, -0.10, 0.10]}
                radius={0.027}
                height={0.35}
                linksCount={6}
                taper={0.78}
                color={highlightCol}
                highlightColor={brightCol}
                showBead
                beadColor={amberCol}
                beadPosition={0.8}
              />
            )}
            <HairCard position={[0.284, -0.285, 0.180]} size={[0.070, 0.108]} direction={[0.14, -0.96, 0.18]} outward={[0.70, 0, 0.70]} color={highlightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0.290, -0.348, 0.185]} size={[0.072, 0.118]} direction={[0.14, -0.96, 0.18]} outward={[0.70, 0, 0.70]} color={brightCol} texture={cardTexture} alphaType="tapered" />
            <HairCard position={[0.290, -0.348, 0.185]} size={[0.068, 0.112]} direction={[0.14, -0.96, 0.18]} outward={[0.70, 0, 0.70]} roll={Math.PI / 2} color={highlightCol} texture={cardTexture} alphaType="wisps" />
          </group>
        )}
      </group>
    </group>
  );
};
