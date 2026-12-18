import React, { useMemo } from 'react';
import * as THREE from 'three';
import { CharacterAppearanceConfig } from './CharacterCustomizationTypes';
import { getCharacterFaceCanvasTexture } from './CharacterProceduralFace';

export interface CharacterFaceRendererProps {
  meshRef?: React.RefObject<THREE.Mesh | null>;
  appearance?: CharacterAppearanceConfig;
  eyeStyle?: string;
  eyebrowStyle?: string;
  noseStyle?: string;
  mouthStyle?: string;
  eyeColorHex?: string;
  rightEyeColorHex?: string;
  eyebrowColorHex?: string;
  skinToneHex?: string;
  skinUndertoneHex?: string;
  lipColorHex?: string;
  skinDetails?: any[];
  expression?: string;
  blinkProgress?: number;
  gazeX?: number;
  gazeY?: number;
}

/**
 * CharacterFaceRenderer
 * Substitui os blocos 3D salientes do rosto por desenhos fixos 2D nítidos em alta definição,
 * proporcionando estética limpa e sem distorções poligonais no rosto.
 */
export const CharacterFaceRenderer: React.FC<CharacterFaceRendererProps> = ({
  meshRef,
  appearance,
  eyeStyle,
  eyebrowStyle,
  noseStyle,
  mouthStyle,
  eyeColorHex,
  rightEyeColorHex,
  eyebrowColorHex,
  skinToneHex,
  skinUndertoneHex,
  lipColorHex,
  skinDetails,
  expression = 'neutral',
  blinkProgress = 0,
  gazeX,
  gazeY,
}) => {
  const mergedCfg: CharacterAppearanceConfig = useMemo(() => {
    return {
      shirtStyle: 'med_squire_doublet',
      shirtColorHex: '#1e3a8a',
      shirtSecondaryHex: '#f59e0b',
      coatStyle: 'none',
      coatColorHex: '#451a03',
      coatSecondaryHex: '#d97706',
      bottomStyle: 'med_hose_trousers',
      bottomColorHex: '#44403c',
      bottomSecondaryHex: '#78350f',
      shoeStyle: 'med_boots_riding',
      shoeColorHex: '#5c2d16',
      shoeSoleHex: '#291001',
      headwear: 'none',
      headwearColorHex: '#1e1b4b',
      headwearAccentHex: '#fbbf24',
      accessories: [],
      ...(appearance || {}),
      eyeStyle: eyeStyle || appearance?.eyeStyle || 'classic_almond',
      eyebrowStyle: eyebrowStyle || appearance?.eyebrowStyle || 'straight_classic',
      noseStyle: noseStyle || appearance?.noseStyle || 'classic_straight',
      mouthStyle: mouthStyle || appearance?.mouthStyle || 'classic_natural',
      eyeColorHex: eyeColorHex || appearance?.eyeColorHex || '#4a3728',
      heterochromiaRightEyeHex: rightEyeColorHex || appearance?.heterochromiaRightEyeHex || eyeColorHex || '#4a3728',
      eyebrowColorHex: eyebrowColorHex || appearance?.eyebrowColorHex || '#2b2d42',
      skinToneHex: skinToneHex || appearance?.skinToneHex || '#e0ac69',
      skinUndertoneHex: skinUndertoneHex || appearance?.skinUndertoneHex || '#c68642',
      lipColorHex: lipColorHex || appearance?.lipColorHex || '#b26b6b',
      skinDetails: skinDetails || appearance?.skinDetails || [],
    };
  }, [
    appearance,
    eyeStyle,
    eyebrowStyle,
    noseStyle,
    mouthStyle,
    eyeColorHex,
    rightEyeColorHex,
    eyebrowColorHex,
    skinToneHex,
    skinUndertoneHex,
    lipColorHex,
    skinDetails,
  ]);

  const faceTexture = useMemo(() => {
    return getCharacterFaceCanvasTexture(mergedCfg, expression, blinkProgress, gazeX, gazeY);
  }, [mergedCfg, expression, blinkProgress, gazeX, gazeY]);

  return (
    <group name="character-face-fixed-drawing-root">
      {/* Front Face Plane (Flush at z = +0.25 with culled headBox front face -> zero z-fighting) */}
      <mesh ref={meshRef} position={[0, 0, 0.25]} castShadow receiveShadow={false}>
        <planeGeometry args={[0.5, 0.5]} />
        <meshStandardMaterial
          map={faceTexture}
          roughness={0.78}
        />
      </mesh>
    </group>
  );
};
