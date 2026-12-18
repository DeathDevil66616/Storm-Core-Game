import React from 'react';
import * as THREE from 'three';
import { MasterDetailedVoxelHair } from './MasterDetailedVoxelHair';
import { ShortDetailedVoxelHair } from './ShortDetailedVoxelHair';
import { LongDetailedVoxelHair } from './LongDetailedVoxelHair';
import { VeryLongDetailedVoxelHair } from './VeryLongDetailedVoxelHair';
import { CaesarCutDetailedHair } from './CaesarCutDetailedHair';
import { PompadourDetailedHair } from './PompadourDetailedHair';
import { BobDetailedHair } from './BobDetailedHair';
import { WolfCutDetailedHair } from './WolfCutDetailedHair';
import { PonytailDetailedHair } from './PonytailDetailedHair';
import { HytaleVoxelHairRenderer } from './HytaleVoxelHairRenderer';
import { NordicVoxelHairEngine } from './NordicVoxelHairEngine';
import { NORDIC_HAIRSTYLE_MAP } from './NordicHairDatabase';

export interface CharacterHairRendererProps {
  hairStyle?: string;
  hairTexture?: THREE.Texture | null;
  hairColorHex?: string;
  hairHighlightHex?: string;
  hairCardLengthScale?: number;
  hairCardWidthScale?: number;
  hairBackFlowRef?: React.RefObject<THREE.Group | null>;
}

/**
 * CharacterHairRenderer
 * Renders distinct, non-duplicated 3D voxel + hair card hairstyles.
 * Every hairstyle covers the top, back, AND rear-sides of the head, passing behind the ears.
 */
export const CharacterHairRenderer: React.FC<CharacterHairRendererProps> = ({
  hairStyle = 'classic_short_fade',
  hairTexture = null,
  hairColorHex = '#5c3822',
  hairHighlightHex = '#7c4b2e',
  hairCardLengthScale = 1.0,
  hairCardWidthScale = 1.0,
  hairBackFlowRef,
}) => {
  if (!hairStyle || hairStyle === 'bald') {
    return null;
  }

  // 0. Authentic Nordic Hairstyles Database (150 Official Styles)
  const nordicEntry = NORDIC_HAIRSTYLE_MAP.get(hairStyle);
  if (nordicEntry) {
    return (
      <NordicVoxelHairEngine
        config={nordicEntry.config}
        hairTexture={hairTexture}
        hairColorHex={hairColorHex}
        hairHighlightHex={hairHighlightHex}
        hairCardLengthScale={hairCardLengthScale}
        hairCardWidthScale={hairCardWidthScale}
        hairBackFlowRef={hairBackFlowRef}
      />
    );
  }

  // 1. Caesar Cut / French Crop (Distinct Horizontal Blunt Fringe & Square Top)
  if (hairStyle === 'caesar_cut_texture' || hairStyle === 'french_crop_straight') {
    return (
      <CaesarCutDetailedHair
        hairTexture={hairTexture}
        hairColorHex={hairColorHex}
        hairHighlightHex={hairHighlightHex}
        hairCardLengthScale={hairCardLengthScale}
        hairCardWidthScale={hairCardWidthScale}
        hairBackFlowRef={hairBackFlowRef}
      />
    );
  }

  // 2. Pompadour Vintage / Rockabilly (Distinct Upward & Backward Pomp Roll)
  if (
    hairStyle === 'pompadour_vintage' ||
    hairStyle === 'rockabilly_quiff' ||
    hairStyle === 'quiff_volume_modern' ||
    hairStyle === 'slicked_back_executive'
  ) {
    return (
      <PompadourDetailedHair
        hairTexture={hairTexture}
        hairColorHex={hairColorHex}
        hairHighlightHex={hairHighlightHex}
        hairCardLengthScale={hairCardLengthScale}
        hairCardWidthScale={hairCardWidthScale}
        hairBackFlowRef={hairBackFlowRef}
      />
    );
  }

  // 3. Bob / Chanel (Distinct Chin-Length Inward Curved Bob)
  if (
    hairStyle === 'bob_straight_blunt' ||
    hairStyle === 'bob_french_fringe' ||
    hairStyle === 'long_bob_lob' ||
    hairStyle === 'bob_asymmetrical_goth' ||
    hairStyle === 'bob_curly_ringlets' ||
    hairStyle === 'hytale_long_curled_bob' ||
    hairStyle === 'hytale_long_bob_single_clip' ||
    hairStyle === 'hytale_long_bob_twin_clips_ahoge'
  ) {
    return (
      <BobDetailedHair
        hairTexture={hairTexture}
        hairColorHex={hairColorHex}
        hairHighlightHex={hairHighlightHex}
        hairCardLengthScale={hairCardLengthScale}
        hairCardWidthScale={hairCardWidthScale}
        hairBackFlowRef={hairBackFlowRef}
      />
    );
  }

  // 4. Wolf Cut / Shag (Distinct Flared Wing Locks Behind Ears & Mullet Nape)
  if (hairStyle === 'wolf_cut_shag' || hairStyle === 'mullet_modern_rebel') {
    return (
      <WolfCutDetailedHair
        hairTexture={hairTexture}
        hairColorHex={hairColorHex}
        hairHighlightHex={hairHighlightHex}
        hairCardLengthScale={hairCardLengthScale}
        hairCardWidthScale={hairCardWidthScale}
        hairBackFlowRef={hairBackFlowRef}
      />
    );
  }

  // 5. Ponytail Warrior (Distinct High Pulled Plume & Sleek Behind-Ear Wrap)
  if (hairStyle === 'ponytail_warrior_high' || hairStyle === 'ponytail_low_noble' || hairStyle === 'hytale_long_high_ponytail') {
    return (
      <PonytailDetailedHair
        hairTexture={hairTexture}
        hairColorHex={hairColorHex}
        hairHighlightHex={hairHighlightHex}
        hairCardLengthScale={hairCardLengthScale}
        hairCardWidthScale={hairCardWidthScale}
        hairBackFlowRef={hairBackFlowRef}
      />
    );
  }

  // 6. Cabelo Curto (Distinct Spiky Forward Textured Crop & Taper)
  if (hairStyle === 'cabelo_curto' || hairStyle === 'short_detailed_crop' || hairStyle === 'crew_cut_athletic') {
    return (
      <ShortDetailedVoxelHair
        hairTexture={hairTexture}
        hairColorHex={hairColorHex}
        hairHighlightHex={hairHighlightHex}
        hairCardLengthScale={hairCardLengthScale}
        hairCardWidthScale={hairCardWidthScale}
        hairBackFlowRef={hairBackFlowRef}
      />
    );
  }

  // 7. Cabelo Comprido (Distinct Shoulder-Length Parted Mane Over Front Collarbones)
  if (
    hairStyle === 'cabelo_comprido' ||
    hairStyle === 'long_detailed_flowing' ||
    hairStyle === 'long_flowing_straight' ||
    hairStyle === 'long_wavy_siren' ||
    hairStyle === 'long_layered_goddess' ||
    hairStyle === 'knight_shoulder_mane'
  ) {
    return (
      <LongDetailedVoxelHair
        hairTexture={hairTexture}
        hairColorHex={hairColorHex}
        hairHighlightHex={hairHighlightHex}
        hairCardLengthScale={hairCardLengthScale}
        hairCardWidthScale={hairCardWidthScale}
        hairBackFlowRef={hairBackFlowRef}
      />
    );
  }

  // 8. Cabelo Muito Comprido (Distinct Epic Waist-Length Cascading Mane)
  if (
    hairStyle === 'cabelo_muito_comprido' ||
    hairStyle === 'very_long_detailed_cascading' ||
    hairStyle === 'wizard_sage_flowing' ||
    hairStyle === 'elf_graceful_tresses' ||
    hairStyle === 'dreadlocks_long_cascading'
  ) {
    return (
      <VeryLongDetailedVoxelHair
        hairTexture={hairTexture}
        hairColorHex={hairColorHex}
        hairHighlightHex={hairHighlightHex}
        hairCardLengthScale={hairCardLengthScale}
        hairCardWidthScale={hairCardWidthScale}
        hairBackFlowRef={hairBackFlowRef}
      />
    );
  }

  // 9. Penteado Comum / Aventureiro (Default Reference Turnaround Style)
  const isCommonHairstyle =
    hairStyle === 'classic_short_fade' ||
    hairStyle === 'default' ||
    hairStyle === 'adventurer_tousled' ||
    hairStyle === 'messy_adventurer' ||
    hairStyle === 'hytale_short_wild_bedhead' ||
    hairStyle === 'classic_short' ||
    !hairStyle;

  if (isCommonHairstyle) {
    return (
      <MasterDetailedVoxelHair
        hairTexture={hairTexture}
        hairColorHex={hairColorHex}
        hairHighlightHex={hairHighlightHex}
        hairCardLengthScale={hairCardLengthScale}
        hairCardWidthScale={hairCardWidthScale}
        hairBackFlowRef={hairBackFlowRef}
      />
    );
  }

  // 10. Variantes Temáticas Especiais com Concha Universal e Retroauricular Total
  return (
    <HytaleVoxelHairRenderer
      hairStyle={hairStyle}
      hairTexture={hairTexture}
      hairColorHex={hairColorHex}
      hairHighlightHex={hairHighlightHex}
      hairCardLengthScale={hairCardLengthScale}
      hairCardWidthScale={hairCardWidthScale}
      hairBackFlowRef={hairBackFlowRef}
    />
  );
};
