import React, { useMemo } from 'react';
import * as THREE from 'three';
import {
  adjustColorBrightness,
  getHairCardStrandTexture,
  VoxelBlock,
  HairCard,
  SculptedHairStrand,
  PolygonalBraid3D,
  BehindEarWrapLocks,
  ScalpFlushColoration,
} from './VoxelHairCommons';

export interface HytaleVoxelHairRendererProps {
  hairStyle?: string;
  hairTexture?: THREE.Texture | null;
  hairColorHex?: string;
  hairHighlightHex?: string;
  hairCardLengthScale?: number;
  hairCardWidthScale?: number;
  hairBackFlowRef?: React.RefObject<THREE.Group | null>;
}

function parseHex(hex: string): { r: number; g: number; b: number } {
  const clean = hex ? hex.replace('#', '') : '2b2d42';
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function mixColors(color1: string, color2: string, weight: number): string {
  const c1 = parseHex(color1);
  const c2 = parseHex(color2);
  const r = Math.round(c1.r * (1 - weight) + c2.r * weight);
  const g = Math.round(c1.g * (1 - weight) + c2.g * weight);
  const b = Math.round(c1.b * (1 - weight) + c2.b * weight);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

// Uses shared card-wrapped VoxelBlock from VoxelHairCommons.tsx

const KNOWN_HYTALE_STYLES = new Set([
  'hytale_short_anime_spikes',
  'hytale_short_bowl_crop',
  'hytale_short_emo_sweep',
  'hytale_short_mohawk_punk',
  'hytale_short_flattop_fade',
  'hytale_short_wild_bedhead',
  'hytale_short_undercut_loose_bang',
  'hytale_short_samurai_topknot',
  'hytale_short_curly_quiff',
  'hytale_short_taper_curls',
  'hytale_long_wavy_curls',
  'hytale_long_space_buns',
  'hytale_long_curled_bob',
  'hytale_long_high_ponytail',
  'hytale_long_twin_afro_puffs',
  'hytale_long_shoulder_ringlets',
  'hytale_long_bob_single_clip',
  'hytale_long_straight_sweep',
  'hytale_long_bob_twin_clips_ahoge',
  'hytale_long_viking_braided_halfup',
  'classic_short_fade',
  'slicked_back_executive',
  'side_part_gentleman',
  'undercut_textured',
  'messy_crop_fringe',
  'pompadour_vintage',
  'buzz_cut_lineup',
  'crew_cut_athletic',
  'caesar_cut_texture',
  'french_crop_straight',
  'quiff_volume_modern',
  'rockabilly_quiff',
  'taper_fade_clean',
  'spiky_anime_hero',
  'spiky_wild_berserker',
  'spiky_tapered_phoenix',
  'spiky_dual_crest',
  'wolf_cut_shag',
  'curtain_bangs_kpop',
  'mullet_modern_rebel',
  'messy_bedhead_anime',
  'side_swept_bangs',
  'emo_scene_fringe',
  'cyber_neon_spikes',
  'pixie_layered_chic',
  'pixie_undercut_edgy',
  'bob_straight_blunt',
  'bob_asymmetrical_goth',
  'bob_curly_ringlets',
  'bob_french_fringe',
  'long_bob_lob',
  'long_flowing_straight',
  'long_wavy_siren',
  'long_layered_goddess',
  'wizard_sage_flowing',
  'knight_shoulder_mane',
  'elf_graceful_tresses',
  'gothic_vampire_side',
  'shaggy_surfer_waves',
  'long_money_piece',
  'baroque_curls_noble',
  'samurai_topknot_shaved',
  'man_bun_casual',
  'ponytail_warrior_high',
  'ponytail_low_noble',
  'ponytail_side_anime',
  'twin_tails_anime_high',
  'twin_tails_gothic_low',
  'space_buns_double',
  'half_up_half_down',
  'braided_bun_empress',
  'braids_twin_viking',
  'braids_french_crown',
  'braid_single_side_rogue',
  'braid_fishtail_back',
  'dreadlocks_high_top_bun',
  'dreadlocks_long_cascading',
  'cornrows_geometric',
  'afro_puff_round',
  'afro_tapered_high',
  'afro_black_power',
  'mohawk_punk_spikes',
  'mohawk_braided_valkyrie',
]);

/**
 * HytaleVoxelHairRenderer
 * Provides 100% unique, distinct voxel compositions + natural multi-angle HairCards for all 60+ hairstyle variants.
 */
export const HytaleVoxelHairRenderer: React.FC<HytaleVoxelHairRendererProps> = ({
  hairStyle = 'classic_short_fade',
  hairTexture = null,
  hairColorHex = '#b37b2d',
  hairHighlightHex = '#dcb137',
  hairCardLengthScale = 1.0,
  hairCardWidthScale = 1.0,
  hairBackFlowRef,
}) => {
  const baseCol = hairColorHex || '#b37b2d';
  const highCol = hairHighlightHex || '#dcb137';
  const shadowCol = useMemo(() => mixColors(baseCol, '#000000', 0.28), [baseCol]);
  const deepShadowCol = useMemo(() => mixColors(baseCol, '#000000', 0.48), [baseCol]);
  const accentCol = useMemo(() => mixColors(highCol, '#ffffff', 0.25), [highCol]);
  const brightCol = useMemo(() => adjustColorBrightness(highCol, 18), [highCol]);

  const cardTexture = useMemo(
    () => getHairCardStrandTexture(baseCol, highCol),
    [baseCol, highCol]
  );

  if (!hairStyle || hairStyle === 'bald') {
    return null;
  }

  const lengthScale = Math.max(0.4, Math.min(2.5, hairCardLengthScale));
  const widthScale = Math.max(0.4, Math.min(2.0, hairCardWidthScale));

  const isHytaleMohawk =
    hairStyle === 'hytale_short_mohawk_punk' ||
    hairStyle === 'mohawk_punk_spikes' ||
    hairStyle === 'mohawk_braided_valkyrie';

  const isShavedSideCut =
    isHytaleMohawk ||
    hairStyle === 'undercut_textured' ||
    hairStyle === 'hytale_short_undercut_loose_bang' ||
    hairStyle === 'hytale_short_samurai_topknot' ||
    hairStyle === 'samurai_topknot_shaved' ||
    hairStyle === 'pixie_undercut_edgy';

  const isFlatBuzz =
    hairStyle === 'buzz_cut_lineup' ||
    hairStyle === 'hytale_short_flattop_fade' ||
    hairStyle === 'cornrows_geometric';

  const isSpikyStyle =
    hairStyle === 'hytale_short_anime_spikes' ||
    hairStyle === 'hytale_short_wild_bedhead' ||
    hairStyle === 'spiky_anime_hero' ||
    hairStyle === 'spiky_wild_berserker' ||
    hairStyle === 'spiky_tapered_phoenix' ||
    hairStyle === 'spiky_dual_crest' ||
    hairStyle === 'cyber_neon_spikes' ||
    hairStyle === 'messy_bedhead_anime';

  const hasForeheadFringeBlocks =
    hairStyle === 'hytale_short_anime_spikes' ||
    hairStyle === 'hytale_short_bowl_crop' ||
    hairStyle === 'hytale_short_emo_sweep' ||
    hairStyle === 'hytale_short_undercut_loose_bang' ||
    hairStyle === 'hytale_short_taper_curls' ||
    hairStyle === 'messy_crop_fringe' ||
    hairStyle === 'caesar_cut_texture' ||
    hairStyle === 'french_crop_straight' ||
    hairStyle === 'curtain_bangs_kpop' ||
    hairStyle === 'side_swept_bangs' ||
    hairStyle === 'emo_scene_fringe' ||
    hairStyle === 'bob_french_fringe';

  const hasSideDropBlocks =
    hairStyle === 'hytale_long_wavy_curls' ||
    hairStyle === 'hytale_long_curled_bob' ||
    hairStyle === 'hytale_long_shoulder_ringlets' ||
    hairStyle === 'hytale_long_bob_single_clip' ||
    hairStyle === 'bob_straight_blunt' ||
    hairStyle === 'bob_curly_ringlets' ||
    hairStyle === 'bob_french_fringe' ||
    hairStyle === 'long_bob_lob' ||
    hairStyle === 'long_flowing_straight' ||
    hairStyle === 'long_wavy_siren' ||
    hairStyle === 'long_layered_goddess' ||
    hairStyle === 'wizard_sage_flowing' ||
    hairStyle === 'knight_shoulder_mane' ||
    hairStyle === 'elf_graceful_tresses' ||
    hairStyle === 'shaggy_surfer_waves' ||
    hairStyle === 'baroque_curls_noble' ||
    hairStyle === 'braids_twin_viking' ||
    hairStyle === 'dreadlocks_long_cascading';

  const hasLongBackCenterBlock =
    hairStyle === 'hytale_long_wavy_curls' ||
    hairStyle === 'long_flowing_straight' ||
    hairStyle === 'wizard_sage_flowing' ||
    hairStyle === 'half_up_half_down' ||
    hairStyle === 'dreadlocks_long_cascading' ||
    hairStyle === 'mullet_modern_rebel' ||
    hairStyle === 'braid_fishtail_back';

  return (
    <group name="hytale-distinct-voxel-hair-root" scale={[widthScale, lengthScale, widthScale]}>
      {/* Flush Skin-Close Shaved Coloration for Mohawks & Undercuts */}
      {isShavedSideCut && (
        <ScalpFlushColoration
          baseCol={baseCol}
          shadowCol={shadowCol}
          deepShadowCol={deepShadowCol}
          hairTexture={hairTexture}
          shavedSides={true}
          shavedNape={true}
          isMohawk={isHytaleMohawk}
        />
      )}

      {/* Universal Complete Skull & Rear Coverage Shell (only on non-shaved cuts) */}
      {!isShavedSideCut && (
        <group name="universal-hair-rear-coverage-shell">
          {/* Flush inner crown & temple scalp seals (matte solid under-cap so outer style blocks never z-fight) */}
          <VoxelBlock position={[0, 0.258, -0.01]} size={[0.506, 0.034, 0.506]} color={deepShadowCol} texture={hairTexture} cardWrap={false} />
          <VoxelBlock position={[0.254, 0.14, -0.01]} size={[0.018, 0.235, 0.500]} color={deepShadowCol} texture={hairTexture} cardWrap={false} />
          <VoxelBlock position={[-0.254, 0.14, -0.01]} size={[0.018, 0.235, 0.500]} color={deepShadowCol} texture={hairTexture} cardWrap={false} />
          {/* Exposed rear occiput & lower nape with non-overlapping Y spans */}
          <VoxelBlock position={[0, 0.105, -0.260]} size={[0.514, 0.30, 0.030]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, -0.088, -0.264]} size={[0.456, 0.10, 0.034]} color={shadowCol} texture={hairTexture} />
          {/* Universal Retroauricular Wrap Behind Ears */}
          <BehindEarWrapLocks
            baseCol={baseCol}
            shadowCol={shadowCol}
            deepShadowCol={deepShadowCol}
            highlightCol={highCol}
            hairTexture={hairTexture}
            cardTexture={cardTexture}
            length="medium"
          />
        </group>
      )}

      {/* ========================================================================= */}
      {/* OFFICIAL CONCEPT ART VARIANTS (20 styles)                                 */}
      {/* ========================================================================= */}

      {/* 1. hytale_short_anime_spikes */}
      {hairStyle === 'hytale_short_anime_spikes' && (
        <group>
          <VoxelBlock position={[0, 0.24, -0.01]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.12, 0.22, 0.26]} size={[0.1, 0.12, 0.08]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.2, 0.28]} size={[0.12, 0.14, 0.08]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.12, 0.22, 0.26]} size={[0.1, 0.12, 0.08]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[-0.1, 0.38, 0.02]} size={[0.14, 0.2, 0.14]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0.1, 0.38, 0.02]} size={[0.14, 0.2, 0.14]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.42, 0.08]} size={[0.16, 0.24, 0.16]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* 2. hytale_short_bowl_crop */}
      {hairStyle === 'hytale_short_bowl_crop' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.24, 0.55]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.19, 0.265]} size={[0.5, 0.1, 0.06]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[-0.04, 0.4, 0.02]} size={[0.08, 0.14, 0.08]} rotation={[0, 0, 0.25]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0.04, 0.4, 0.02]} size={[0.08, 0.14, 0.08]} rotation={[0, 0, -0.25]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* 3. hytale_short_emo_sweep */}
      {hairStyle === 'hytale_short_emo_sweep' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0.08, 0.18, 0.25]} size={[0.38, 0.16, 0.07]} rotation={[0, 0, -0.15]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.2, 0.08, 0.24]} size={[0.16, 0.18, 0.06]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.04, 0.39, -0.04]} size={[0.09, 0.15, 0.09]} rotation={[0.2, 0, 0.2]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* 4. hytale_short_mohawk_punk (Grounded skull-to-nape crest with zero gap + pointUp fin cards) */}
      {hairStyle === 'hytale_short_mohawk_punk' && (
        <group name="hytale-short-mohawk-punk">
          {/* Deeply grounded crest base root penetrating skull y = 0.250 */}
          <VoxelBlock position={[0, 0.278, -0.002]} size={[0.128, 0.072, 0.514]} color={deepShadowCol} texture={hairTexture} />
          {/* Forehead corner bridge */}
          <VoxelBlock position={[0, 0.274, 0.222]} size={[0.118, 0.082, 0.095]} rotation={[0.14, 0, 0]} color={shadowCol} texture={hairTexture} />
          {/* Stepped overlapping mohawk crest blocks */}
          <VoxelBlock position={[0, 0.336, 0.122]} size={[0.126, 0.150, 0.168]} rotation={[0.10, 0, 0]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.376, -0.015]} size={[0.128, 0.185, 0.205]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.342, -0.148]} size={[0.120, 0.155, 0.168]} rotation={[-0.14, 0, 0]} color={highCol} texture={hairTexture} />
          {/* 90-degree occipital corner bridge + continuous back-to-nape root spine */}
          <VoxelBlock position={[0, 0.262, -0.228]} size={[0.116, 0.115, 0.105]} rotation={[-0.45, 0, 0]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.120, -0.252]} size={[0.106, 0.290, 0.062]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.245, -0.258]} size={[0.112, 0.145, 0.085]} color={shadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.085, -0.262]} size={[0.102, 0.150, 0.075]} color={baseCol} texture={hairTexture} />
          {/* Root-to-fin intermediate crest bridge cards */}
          <HairCard position={[0, 0.348, 0.12]} size={[0.125, 0.135]} direction={[0, 0.94, 0.32]} outward={[1, 0, 0]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
          <HairCard position={[0, 0.382, -0.015]} size={[0.145, 0.145]} direction={[0, 1, 0]} outward={[1, 0, 0]} color={highCol} texture={cardTexture} alphaType="feathered" pointUp />
          <HairCard position={[0, 0.342, -0.15]} size={[0.125, 0.135]} direction={[0, 0.92, -0.38]} outward={[1, 0, 0]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
          {/* Sculpted upward fin strands + multi-angle directional HairCards */}
          <SculptedHairStrand position={[0, 0.425, 0.115]} size={[0.095, 0.130]} direction={[0, 0.94, 0.34]} outward={[0, 0.34, 0.94]} color={brightCol} highlightColor={accentCol} longitudinalCurve={0.04} transverseArch={0.02} alphaType="tapered" pointUp />
          <SculptedHairStrand position={[0, 0.468, -0.015]} size={[0.102, 0.145]} direction={[0, 1, 0]} outward={[0, 0, 1]} color={brightCol} highlightColor={accentCol} longitudinalCurve={0.04} transverseArch={0.02} alphaType="tapered" pointUp />
          <SculptedHairStrand position={[0, 0.420, -0.148]} size={[0.092, 0.130]} direction={[0, 0.90, -0.44]} outward={[0, 0.44, -0.90]} color={brightCol} highlightColor={accentCol} longitudinalCurve={0.04} transverseArch={0.02} alphaType="tapered" pointUp />
          <HairCard position={[0, 0.415, 0.11]} size={[0.140, 0.145]} direction={[0, 0.94, 0.32]} outward={[1, 0, 0]} color={highCol} texture={cardTexture} alphaType="wisps" pointUp />
          <HairCard position={[0, 0.458, -0.015]} size={[0.165, 0.165]} direction={[0, 1, 0]} outward={[1, 0, 0]} color={brightCol} texture={cardTexture} alphaType="feathered" pointUp />
          <HairCard position={[0, 0.405, -0.15]} size={[0.140, 0.145]} direction={[0, 0.92, -0.38]} outward={[1, 0, 0]} color={highCol} texture={cardTexture} alphaType="wisps" pointUp />
          <HairCard position={[-0.036, 0.440, -0.01]} size={[0.102, 0.140]} direction={[-0.14, 0.98, 0.08]} outward={[-0.90, 0.15, 0.40]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
          <HairCard position={[0.036, 0.440, -0.01]} size={[0.102, 0.140]} direction={[0.14, 0.98, 0.08]} outward={[0.90, 0.15, 0.40]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
          <HairCard position={[0, 0.185, -0.278]} size={[0.090, 0.120]} direction={[0, -0.94, -0.34]} outward={[0, 0.12, -0.99]} color={baseCol} texture={cardTexture} alphaType="feathered" />
          <HairCard position={[0, 0.085, -0.276]} size={[0.088, 0.125]} direction={[0, -0.94, -0.34]} outward={[0, 0.12, -0.99]} color={highCol} texture={cardTexture} alphaType="feathered" />
          <HairCard position={[0, -0.015, -0.272]} size={[0.086, 0.112]} direction={[0, -0.94, -0.34]} outward={[0, 0.12, -0.99]} color={highCol} texture={cardTexture} alphaType="tapered" />
        </group>
      )}

      {/* 5. hytale_short_flattop_fade */}
      {hairStyle === 'hytale_short_flattop_fade' && (
        <group>
          <VoxelBlock position={[0, 0.21, 0]} size={[0.52, 0.16, 0.52]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.35, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
        </group>
      )}

      {/* 6. hytale_short_wild_bedhead */}
      {hairStyle === 'hytale_short_wild_bedhead' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.28, 0.28, 0.04]} size={[0.14, 0.12, 0.12]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.28, 0.28, 0.04]} size={[0.14, 0.12, 0.12]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.4, 0.08]} size={[0.2, 0.22, 0.2]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[-0.14, 0.38, -0.08]} size={[0.16, 0.18, 0.16]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.14, 0.38, -0.08]} size={[0.16, 0.18, 0.16]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* 7. hytale_short_undercut_loose_bang */}
      {hairStyle === 'hytale_short_undercut_loose_bang' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.54, 0.22, 0.54]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.34, -0.02]} size={[0.52, 0.14, 0.52]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.02, 0.18, 0.27]} size={[0.04, 0.18, 0.04]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* 8. hytale_short_samurai_topknot */}
      {hairStyle === 'hytale_short_samurai_topknot' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.38, -0.06]} size={[0.16, 0.06, 0.16]} color="#fbbf24" />
          <VoxelBlock position={[0, 0.46, -0.06]} size={[0.2, 0.14, 0.2]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[-0.08, 0.2, 0.26]} size={[0.04, 0.14, 0.04]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0.08, 0.2, 0.26]} size={[0.04, 0.14, 0.04]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* 9. hytale_short_curly_quiff */}
      {hairStyle === 'hytale_short_curly_quiff' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.38, 0.14]} size={[0.38, 0.2, 0.22]} rotation={[-0.2, 0, 0]} color={accentCol} texture={hairTexture} />
          <HairCard position={[0, 0.345, 0.225]} size={[0.140, 0.105]} direction={[0, 0.92, -0.38]} outward={[0, 0.38, 0.92]} color={highCol} texture={cardTexture} alphaType="feathered" pointUp />
          <HairCard position={[0, 0.440, 0.160]} size={[0.145, 0.115]} direction={[0, 0.80, -0.60]} outward={[0, 0.60, 0.80]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
        </group>
      )}

      {/* 10. hytale_short_taper_curls */}
      {hairStyle === 'hytale_short_taper_curls' && (
        <group>
          <VoxelBlock position={[0, 0.2, 0]} size={[0.52, 0.16, 0.52]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.34, 0]} size={[0.53, 0.18, 0.53]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.24, 0.26]} size={[0.42, 0.1, 0.08]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* 11. hytale_long_wavy_curls */}
      {hairStyle === 'hytale_long_wavy_curls' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.22, 0.55]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.26, 0.02, 0.1]} size={[0.16, 0.34, 0.2]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.26, 0.02, 0.1]} size={[0.16, 0.34, 0.2]} color={highCol} texture={hairTexture} />
          <group ref={hairBackFlowRef}>
            <VoxelBlock position={[0, -0.08, -0.27]} size={[0.5, 0.42, 0.18]} color={shadowCol} texture={hairTexture} />
          </group>
        </group>
      )}

      {/* 12. hytale_long_space_buns */}
      {hairStyle === 'hytale_long_space_buns' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.2, 0.42, -0.02]} size={[0.22, 0.22, 0.22]} rotation={[0.3, 0, -0.3]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0.2, 0.42, -0.02]} size={[0.22, 0.22, 0.22]} rotation={[0.3, 0, 0.3]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* 13. hytale_long_curled_bob */}
      {hairStyle === 'hytale_long_curled_bob' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.23, 0.55]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.27, 0.05, 0.1]} size={[0.18, 0.3, 0.22]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.27, 0.05, 0.1]} size={[0.18, 0.3, 0.22]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* 14. hytale_long_high_ponytail */}
      {hairStyle === 'hytale_long_high_ponytail' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.36, -0.22]} size={[0.16, 0.06, 0.16]} color="#06b6d4" />
          <group ref={hairBackFlowRef} position={[0, 0.36, -0.22]}>
            <VoxelBlock position={[0, -0.16, -0.08]} size={[0.24, 0.44, 0.22]} color={accentCol} texture={hairTexture} />
            <HairCard position={[0, 0.01, -0.14]} size={[0.135, 0.155]} direction={[0, -0.88, -0.46]} outward={[0, 0.46, -0.88]} color={highCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0, -0.17, -0.18]} size={[0.138, 0.165]} direction={[0, -0.96, -0.26]} outward={[0, 0.20, -0.98]} color={brightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[-0.08, -0.18, -0.14]} size={[0.095, 0.150]} direction={[-0.14, -0.96, -0.24]} outward={[-0.70, 0.16, -0.70]} color={highCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[0.08, -0.18, -0.14]} size={[0.095, 0.150]} direction={[0.14, -0.96, -0.24]} outward={[0.70, 0.16, -0.70]} color={highCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[0, -0.36, -0.16]} size={[0.132, 0.165]} direction={[0, -0.96, -0.26]} outward={[0, 0.16, -0.98]} color={brightCol} texture={cardTexture} alphaType="tapered" />
          </group>
        </group>
      )}

      {/* 15. hytale_long_twin_afro_puffs */}
      {hairStyle === 'hytale_long_twin_afro_puffs' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.26, 0.38, 0]} size={[0.28, 0.28, 0.28]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.26, 0.38, 0]} size={[0.28, 0.28, 0.28]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* 16. hytale_long_shoulder_ringlets */}
      {hairStyle === 'hytale_long_shoulder_ringlets' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.22, 0.55]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.28, 0.0, 0.1]} size={[0.2, 0.38, 0.24]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0.28, 0.0, 0.1]} size={[0.2, 0.38, 0.24]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* 17. hytale_long_bob_single_clip */}
      {hairStyle === 'hytale_long_bob_single_clip' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.22, 0.55]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.27, 0.04, 0.1]} size={[0.16, 0.32, 0.2]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.27, 0.04, 0.1]} size={[0.16, 0.32, 0.2]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.26, 0.24, 0.16]} size={[0.03, 0.08, 0.03]} color="#facc15" />
        </group>
      )}

      {/* 18. hytale_long_straight_sweep */}
      {hairStyle === 'hytale_long_straight_sweep' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.22, 0.55]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0.2, -0.06, 0.22]} size={[0.16, 0.36, 0.16]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* 19. hytale_long_bob_twin_clips_ahoge */}
      {hairStyle === 'hytale_long_bob_twin_clips_ahoge' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.22, 0.55]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0.16, 0.22, 0.27]} size={[0.03, 0.08, 0.03]} color="#facc15" />
          <VoxelBlock position={[0.04, 0.44, 0.04]} size={[0.05, 0.18, 0.05]} rotation={[0, 0, 0.6]} color={accentCol} texture={hairTexture} />
          <HairCard position={[0.025, 0.365, 0.045]} size={[0.068, 0.105]} direction={[0.42, 0.90, 0]} outward={[0, 0.35, 0.94]} color={highCol} texture={cardTexture} alphaType="feathered" pointUp />
          <HairCard position={[0.065, 0.475, 0.045]} size={[0.072, 0.115]} direction={[0.55, 0.83, 0]} outward={[0, 0.35, 0.94]} color={brightCol} texture={cardTexture} alphaType="tapered" pointUp />
        </group>
      )}

      {/* 20. hytale_long_viking_braided_halfup */}
      {hairStyle === 'hytale_long_viking_braided_halfup' && (
        <group name="hytale-viking-braided-halfup">
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.22, 0.55]} color={baseCol} texture={hairTexture} />
          {/* Proud lateral temple braids pulling straight back over the sides */}
          <PolygonalBraid3D position={[-0.286, 0.20, 0.04]} rotation={[Math.PI * 0.42, -0.08, -0.14]} radius={0.038} height={0.38} linksCount={6} taper={0.86} color={baseCol} highlightColor={accentCol} />
          <PolygonalBraid3D position={[0.286, 0.20, 0.04]} rotation={[Math.PI * 0.42, 0.08, 0.14]} radius={0.038} height={0.38} linksCount={6} taper={0.86} color={baseCol} highlightColor={accentCol} />
          {/* Converged half-up back braids + heavy central tail */}
          <PolygonalBraid3D position={[-0.105, 0.04, -0.312]} rotation={[-0.12, 0, -0.32]} radius={0.036} height={0.28} linksCount={5} taper={0.84} color={baseCol} highlightColor={highCol} />
          <PolygonalBraid3D position={[0.105, 0.04, -0.312]} rotation={[-0.12, 0, 0.32]} radius={0.036} height={0.28} linksCount={5} taper={0.84} color={baseCol} highlightColor={highCol} />
          <PolygonalBraid3D position={[0, -0.12, -0.326]} rotation={[-0.10, 0, 0]} radius={0.056} height={0.36} linksCount={6} taper={0.75} color={baseCol} highlightColor={accentCol} showBead beadColor="#cbd5e1" beadPosition={0.85} />
          <HairCard position={[0, -0.25, -0.322]} size={[0.084, 0.110]} direction={[0, -0.95, -0.30]} outward={[0, 0.12, -0.99]} color={highCol} texture={cardTexture} alphaType="feathered" />
          <HairCard position={[0, -0.32, -0.322]} size={[0.086, 0.120]} direction={[0, -0.95, -0.30]} outward={[0, 0.12, -0.99]} color={brightCol} texture={cardTexture} alphaType="tapered" />
        </group>
      )}

      {/* ========================================================================= */}
      {/* 40+ ADDITIONAL DISTINCT VARIANTS (Short, Bobs, Spikes, Longs, Braids)     */}
      {/* ========================================================================= */}

      {/* classic_short_fade */}
      {hairStyle === 'classic_short_fade' && (
        <group>
          <VoxelBlock position={[0, 0.23, 0]} size={[0.53, 0.2, 0.53]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.35, 0.02]} size={[0.48, 0.12, 0.48]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* slicked_back_executive */}
      {hairStyle === 'slicked_back_executive' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.38, -0.05]} size={[0.48, 0.16, 0.48]} rotation={[-0.2, 0, 0]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* side_part_gentleman */}
      {hairStyle === 'side_part_gentleman' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0.08, 0.37, 0.02]} size={[0.38, 0.14, 0.46]} rotation={[0, 0, -0.15]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[-0.2, 0.26, 0.05]} size={[0.1, 0.18, 0.3]} color={deepShadowCol} texture={hairTexture} />
        </group>
      )}

      {/* undercut_textured */}
      {hairStyle === 'undercut_textured' && (
        <group>
          <VoxelBlock position={[0, 0.2, 0]} size={[0.52, 0.16, 0.52]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.38, 0.04]} size={[0.46, 0.18, 0.44]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* messy_crop_fringe */}
      {hairStyle === 'messy_crop_fringe' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.2, 0.27]} size={[0.48, 0.1, 0.06]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.38, 0]} size={[0.5, 0.14, 0.5]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* pompadour_vintage */}
      {hairStyle === 'pompadour_vintage' && (
        <group>
          <VoxelBlock position={[0, 0.23, 0]} size={[0.53, 0.2, 0.53]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.44, 0.16]} size={[0.42, 0.22, 0.26]} rotation={[-0.35, 0, 0]} color={accentCol} texture={hairTexture} />
          <HairCard position={[0, 0.345, 0.245]} size={[0.150, 0.115]} direction={[0, 0.90, -0.44]} outward={[0, 0.44, 0.90]} color={highCol} texture={cardTexture} alphaType="feathered" pointUp />
          <HairCard position={[0, 0.465, 0.180]} size={[0.165, 0.125]} direction={[0, 0.72, -0.70]} outward={[0, 0.70, 0.72]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
        </group>
      )}

      {/* buzz_cut_lineup */}
      {hairStyle === 'buzz_cut_lineup' && (
        <group>
          <VoxelBlock position={[0, 0.22, 0]} size={[0.52, 0.17, 0.52]} color={deepShadowCol} texture={hairTexture} cardWrap={false} />
          <VoxelBlock position={[0, 0.32, 0]} size={[0.53, 0.05, 0.53]} color={baseCol} texture={hairTexture} cardWrap={false} />
          <VoxelBlock position={[-0.25, 0.26, 0.14]} size={[0.02, 0.06, 0.02]} color="#ffffff" cardWrap={false} />
        </group>
      )}

      {/* crew_cut_athletic */}
      {hairStyle === 'crew_cut_athletic' && (
        <group>
          <VoxelBlock position={[0, 0.22, 0]} size={[0.52, 0.18, 0.52]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.34, 0]} size={[0.51, 0.08, 0.51]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* caesar_cut_texture */}
      {hairStyle === 'caesar_cut_texture' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.2, 0.27]} size={[0.5, 0.06, 0.05]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* french_crop_straight */}
      {hairStyle === 'french_crop_straight' && (
        <group>
          <VoxelBlock position={[0, 0.22, 0]} size={[0.52, 0.18, 0.52]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.32, 0.05]} size={[0.5, 0.12, 0.44]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.19, 0.275]} size={[0.5, 0.06, 0.04]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* quiff_volume_modern */}
      {hairStyle === 'quiff_volume_modern' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0.06, 0.4, 0.16]} size={[0.3, 0.24, 0.22]} rotation={[-0.4, 0.2, -0.2]} color={accentCol} texture={hairTexture} />
          <HairCard position={[0.04, 0.340, 0.235]} size={[0.125, 0.110]} direction={[0.16, 0.90, -0.40]} outward={[0.18, 0.40, 0.90]} color={highCol} texture={cardTexture} alphaType="feathered" pointUp />
          <HairCard position={[0.08, 0.450, 0.180]} size={[0.135, 0.120]} direction={[0.18, 0.75, -0.64]} outward={[0.20, 0.64, 0.74]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
        </group>
      )}

      {/* rockabilly_quiff */}
      {hairStyle === 'rockabilly_quiff' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.42, 0.2]} size={[0.34, 0.26, 0.24]} rotation={[-0.5, 0, 0]} color={accentCol} texture={hairTexture} />
          <HairCard position={[0, 0.345, 0.265]} size={[0.145, 0.120]} direction={[0, 0.88, -0.48]} outward={[0, 0.48, 0.88]} color={highCol} texture={cardTexture} alphaType="feathered" pointUp />
          <HairCard position={[0, 0.465, 0.225]} size={[0.150, 0.130]} direction={[0, 0.68, -0.73]} outward={[0, 0.73, 0.68]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
        </group>
      )}

      {/* taper_fade_clean */}
      {hairStyle === 'taper_fade_clean' && (
        <group>
          <VoxelBlock position={[0, 0.22, 0]} size={[0.52, 0.16, 0.52]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.36, 0]} size={[0.52, 0.14, 0.52]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* spiky_anime_hero */}
      {hairStyle === 'spiky_anime_hero' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.44, 0.08]} size={[0.22, 0.32, 0.22]} rotation={[-0.3, 0, 0]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[-0.16, 0.4, -0.04]} size={[0.18, 0.26, 0.18]} rotation={[0, 0, -0.4]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.16, 0.4, -0.04]} size={[0.18, 0.26, 0.18]} rotation={[0, 0, 0.4]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* spiky_wild_berserker */}
      {hairStyle === 'spiky_wild_berserker' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.2, 0.4, 0.04]} size={[0.2, 0.3, 0.2]} rotation={[-0.2, 0.4, -0.6]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0.2, 0.4, 0.04]} size={[0.2, 0.3, 0.2]} rotation={[-0.2, -0.4, 0.6]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.45, -0.1]} size={[0.22, 0.34, 0.22]} rotation={[-0.8, 0, 0]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* spiky_tapered_phoenix */}
      {hairStyle === 'spiky_tapered_phoenix' && (
        <group>
          <VoxelBlock position={[0, 0.23, 0]} size={[0.53, 0.2, 0.53]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.39, -0.08]} size={[0.3, 0.28, 0.34]} rotation={[-0.8, 0, 0]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* spiky_dual_crest */}
      {hairStyle === 'spiky_dual_crest' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[-0.12, 0.38, 0]} size={[0.12, 0.28, 0.4]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0.12, 0.38, 0]} size={[0.12, 0.28, 0.4]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* wolf_cut_shag */}
      {hairStyle === 'wolf_cut_shag' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.24, -0.04, -0.2]} size={[0.16, 0.35, 0.2]} color={shadowCol} texture={hairTexture} />
          <VoxelBlock position={[0.24, -0.04, -0.2]} size={[0.16, 0.35, 0.2]} color={shadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.38, 0]} size={[0.48, 0.16, 0.48]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* curtain_bangs_kpop */}
      {hairStyle === 'curtain_bangs_kpop' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.15, 0.18, 0.26]} size={[0.14, 0.22, 0.07]} rotation={[0, 0, 0.25]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0.15, 0.18, 0.26]} size={[0.14, 0.22, 0.07]} rotation={[0, 0, -0.25]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* mullet_modern_rebel */}
      {hairStyle === 'mullet_modern_rebel' && (
        <group>
          <VoxelBlock position={[0, 0.23, 0.05]} size={[0.52, 0.18, 0.4]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, -0.08, -0.26]} size={[0.38, 0.44, 0.22]} color={shadowCol} texture={hairTexture} />
        </group>
      )}

      {/* messy_bedhead_anime */}
      {hairStyle === 'messy_bedhead_anime' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.12, 0.39, 0.08]} size={[0.18, 0.2, 0.18]} rotation={[0.3, 0.2, 0.4]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0.12, 0.39, -0.04]} size={[0.18, 0.2, 0.18]} rotation={[-0.3, -0.2, -0.4]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* side_swept_bangs */}
      {hairStyle === 'side_swept_bangs' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0.06, 0.22, 0.26]} size={[0.38, 0.14, 0.07]} rotation={[0, 0, -0.2]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* emo_scene_fringe */}
      {hairStyle === 'emo_scene_fringe' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[0.08, 0.15, 0.26]} size={[0.42, 0.22, 0.07]} rotation={[0, 0, -0.35]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* cyber_neon_spikes */}
      {hairStyle === 'cyber_neon_spikes' && (
        <group>
          <VoxelBlock position={[0, 0.22, 0]} size={[0.52, 0.18, 0.52]} color="#0f172a" cardWrap={true} />
          <VoxelBlock position={[0, 0.42, 0.08]} size={[0.16, 0.34, 0.16]} color="#38bdf8" cardWrap={true} />
          <VoxelBlock position={[-0.15, 0.38, -0.04]} size={[0.14, 0.28, 0.14]} rotation={[0, 0, -0.4]} color="#38bdf8" cardWrap={true} />
          <VoxelBlock position={[0.15, 0.38, -0.04]} size={[0.14, 0.28, 0.14]} rotation={[0, 0, 0.4]} color="#38bdf8" cardWrap={true} />
        </group>
      )}

      {/* pixie_layered_chic */}
      {hairStyle === 'pixie_layered_chic' && (
        <group>
          <VoxelBlock position={[0, 0.23, 0]} size={[0.53, 0.2, 0.53]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.35, 0.06]} size={[0.46, 0.14, 0.46]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* pixie_undercut_edgy */}
      {hairStyle === 'pixie_undercut_edgy' && (
        <group>
          <VoxelBlock position={[0, 0.2, 0]} size={[0.52, 0.16, 0.52]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[0.06, 0.36, 0.04]} size={[0.44, 0.18, 0.44]} rotation={[0, 0, -0.15]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* bob_straight_blunt */}
      {hairStyle === 'bob_straight_blunt' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.22, 0.55]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.27, 0.0, 0.08]} size={[0.16, 0.35, 0.22]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.27, 0.0, 0.08]} size={[0.16, 0.35, 0.22]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0, -0.05, -0.27]} size={[0.48, 0.38, 0.18]} color={shadowCol} texture={hairTexture} />
        </group>
      )}

      {/* bob_asymmetrical_goth */}
      {hairStyle === 'bob_asymmetrical_goth' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.22, 0.55]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[-0.26, 0.12, 0.08]} size={[0.15, 0.2, 0.2]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.27, -0.12, 0.1]} size={[0.16, 0.5, 0.22]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* bob_curly_ringlets */}
      {hairStyle === 'bob_curly_ringlets' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.22, 0.55]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.28, 0.02, 0.1]} size={[0.2, 0.36, 0.24]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0.28, 0.02, 0.1]} size={[0.2, 0.36, 0.24]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* bob_french_fringe */}
      {hairStyle === 'bob_french_fringe' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.22, 0.55]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.21, 0.27]} size={[0.42, 0.08, 0.05]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[-0.27, 0.02, 0.1]} size={[0.16, 0.3, 0.2]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.27, 0.02, 0.1]} size={[0.16, 0.3, 0.2]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* long_bob_lob */}
      {hairStyle === 'long_bob_lob' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.22, 0.55]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.26, -0.08, 0.1]} size={[0.16, 0.4, 0.2]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.26, -0.08, 0.1]} size={[0.16, 0.4, 0.2]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* long_flowing_straight */}
      {hairStyle === 'long_flowing_straight' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.22, 0.55]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.25, -0.2, 0.12]} size={[0.16, 0.58, 0.18]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.25, -0.2, 0.12]} size={[0.16, 0.58, 0.18]} color={highCol} texture={hairTexture} />
          <group ref={hairBackFlowRef}>
            <VoxelBlock position={[0, -0.16, -0.27]} size={[0.5, 0.62, 0.18]} color={shadowCol} texture={hairTexture} />
          </group>
        </group>
      )}

      {/* long_wavy_siren */}
      {hairStyle === 'long_wavy_siren' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.22, 0.55]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.27, -0.2, 0.14]} size={[0.18, 0.58, 0.2]} rotation={[0, 0, 0.1]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0.27, -0.2, 0.14]} size={[0.18, 0.58, 0.2]} rotation={[0, 0, -0.1]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* long_layered_goddess */}
      {hairStyle === 'long_layered_goddess' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.22, 0.55]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.28, -0.24, 0.12]} size={[0.18, 0.62, 0.18]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0.28, -0.24, 0.12]} size={[0.18, 0.62, 0.18]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* wizard_sage_flowing */}
      {hairStyle === 'wizard_sage_flowing' && (
        <group>
          <VoxelBlock position={[0, 0.26, 0]} size={[0.56, 0.24, 0.56]} color="#f8fafc" cardWrap={true} />
          <VoxelBlock position={[-0.26, -0.4, 0.14]} size={[0.18, 0.9, 0.18]} color="#cbd5e1" cardWrap={true} />
          <VoxelBlock position={[0.26, -0.4, 0.14]} size={[0.18, 0.9, 0.18]} color="#cbd5e1" cardWrap={true} />
          <group ref={hairBackFlowRef}>
            <VoxelBlock position={[0, -0.35, -0.27]} size={[0.52, 0.95, 0.2]} color="#cbd5e1" cardWrap={true} />
          </group>
        </group>
      )}

      {/* knight_shoulder_mane */}
      {hairStyle === 'knight_shoulder_mane' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.22, 0.55]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.27, -0.14, -0.06]} size={[0.18, 0.44, 0.24]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.27, -0.14, -0.06]} size={[0.18, 0.44, 0.24]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* elf_graceful_tresses */}
      {hairStyle === 'elf_graceful_tresses' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.22, 0.55]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.25, -0.22, 0.14]} size={[0.12, 0.6, 0.14]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0.25, -0.22, 0.14]} size={[0.12, 0.6, 0.14]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* gothic_vampire_side */}
      {hairStyle === 'gothic_vampire_side' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.22, 0.55]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[-0.26, -0.16, 0.12]} size={[0.16, 0.5, 0.18]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* shaggy_surfer_waves */}
      {hairStyle === 'shaggy_surfer_waves' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.24, 0.0, 0.15]} size={[0.18, 0.3, 0.2]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0.24, 0.0, 0.15]} size={[0.18, 0.3, 0.2]} color={accentCol} texture={hairTexture} />
        </group>
      )}

      {/* long_money_piece */}
      {hairStyle === 'long_money_piece' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.22, 0.55]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.14, -0.14, 0.26]} size={[0.08, 0.5, 0.08]} color="#fef08a" cardWrap={true} />
          <VoxelBlock position={[0.14, -0.14, 0.26]} size={[0.08, 0.5, 0.08]} color="#fef08a" cardWrap={true} />
        </group>
      )}

      {/* baroque_curls_noble */}
      {hairStyle === 'baroque_curls_noble' && (
        <group>
          <VoxelBlock position={[0, 0.25, 0]} size={[0.55, 0.22, 0.55]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.28, 0.08, 0.08]} size={[0.2, 0.2, 0.24]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0.28, 0.08, 0.08]} size={[0.2, 0.2, 0.24]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[-0.28, -0.12, 0.08]} size={[0.2, 0.2, 0.24]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.28, -0.12, 0.08]} size={[0.2, 0.2, 0.24]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* samurai_topknot_shaved */}
      {hairStyle === 'samurai_topknot_shaved' && (
        <group>
          <VoxelBlock position={[0, 0.21, 0]} size={[0.52, 0.16, 0.52]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.42, -0.06]} size={[0.22, 0.18, 0.22]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* man_bun_casual */}
      {hairStyle === 'man_bun_casual' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.42, -0.1]} size={[0.2, 0.18, 0.2]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* ponytail_warrior_high */}
      {hairStyle === 'ponytail_warrior_high' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.36, -0.22]} size={[0.16, 0.06, 0.16]} color="#ef4444" />
          <group ref={hairBackFlowRef} position={[0, 0.36, -0.22]}>
            <VoxelBlock position={[0, -0.18, -0.08]} size={[0.22, 0.48, 0.2]} color={accentCol} texture={hairTexture} />
            <HairCard position={[0, -0.01, -0.14]} size={[0.125, 0.160]} direction={[0, -0.88, -0.46]} outward={[0, 0.46, -0.88]} color={highCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[0, -0.19, -0.18]} size={[0.130, 0.175]} direction={[0, -0.96, -0.26]} outward={[0, 0.20, -0.98]} color={brightCol} texture={cardTexture} alphaType="feathered" />
            <HairCard position={[-0.08, -0.19, -0.14]} size={[0.092, 0.155]} direction={[-0.14, -0.96, -0.24]} outward={[-0.70, 0.16, -0.70]} color={highCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[0.08, -0.19, -0.14]} size={[0.092, 0.155]} direction={[0.14, -0.96, -0.24]} outward={[0.70, 0.16, -0.70]} color={highCol} texture={cardTexture} alphaType="wisps" />
            <HairCard position={[0, -0.39, -0.16]} size={[0.125, 0.175]} direction={[0, -0.96, -0.26]} outward={[0, 0.16, -0.98]} color={brightCol} texture={cardTexture} alphaType="tapered" />
          </group>
        </group>
      )}

      {/* ponytail_low_noble */}
      {hairStyle === 'ponytail_low_noble' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.08, -0.27]} size={[0.14, 0.05, 0.14]} color="#6366f1" />
          <VoxelBlock position={[0, -0.22, -0.28]} size={[0.2, 0.46, 0.18]} color={accentCol} texture={hairTexture} />
          <HairCard position={[0, -0.05, -0.35]} size={[0.115, 0.155]} direction={[0, -0.96, -0.26]} outward={[0, 0.14, -0.99]} color={highCol} texture={cardTexture} alphaType="feathered" />
          <HairCard position={[0, -0.24, -0.36]} size={[0.122, 0.165]} direction={[0, -0.96, -0.26]} outward={[0, 0.14, -0.99]} color={brightCol} texture={cardTexture} alphaType="feathered" />
          <HairCard position={[0, -0.43, -0.35]} size={[0.118, 0.165]} direction={[0, -0.96, -0.26]} outward={[0, 0.14, -0.99]} color={brightCol} texture={cardTexture} alphaType="tapered" />
        </group>
      )}

      {/* ponytail_side_anime */}
      {hairStyle === 'ponytail_side_anime' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0.24, 0.3, 0.02]} size={[0.14, 0.05, 0.14]} color="#ec4899" />
          <VoxelBlock position={[0.28, -0.06, 0.06]} size={[0.18, 0.44, 0.18]} color={accentCol} texture={hairTexture} />
          <HairCard position={[0.31, 0.11, 0.07]} size={[0.105, 0.145]} direction={[0.12, -0.96, 0.14]} outward={[0.92, 0.10, 0.36]} color={highCol} texture={cardTexture} alphaType="feathered" />
          <HairCard position={[0.32, -0.07, 0.08]} size={[0.110, 0.155]} direction={[0.12, -0.96, 0.14]} outward={[0.92, 0.10, 0.36]} color={brightCol} texture={cardTexture} alphaType="feathered" />
          <HairCard position={[0.32, -0.26, 0.08]} size={[0.105, 0.155]} direction={[0.12, -0.96, 0.14]} outward={[0.92, 0.10, 0.36]} color={brightCol} texture={cardTexture} alphaType="tapered" />
        </group>
      )}

      {/* twin_tails_anime_high */}
      {hairStyle === 'twin_tails_anime_high' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.26, 0.34, -0.06]} size={[0.14, 0.05, 0.14]} color="#06b6d4" />
          <VoxelBlock position={[0.26, 0.34, -0.06]} size={[0.14, 0.05, 0.14]} color="#06b6d4" />
          <VoxelBlock position={[-0.28, -0.08, -0.04]} size={[0.18, 0.52, 0.18]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.28, -0.08, -0.04]} size={[0.18, 0.52, 0.18]} color={accentCol} texture={hairTexture} />
          {[-1, 1].map((side) => (
            <group key={side}>
              <HairCard position={[side * 0.32, 0.13, -0.04]} size={[0.105, 0.155]} direction={[side * 0.12, -0.97, 0.08]} outward={[side * 0.96, 0.10, 0.22]} color={highCol} texture={cardTexture} alphaType="feathered" />
              <HairCard position={[side * 0.33, -0.07, -0.03]} size={[0.112, 0.165]} direction={[side * 0.10, -0.98, 0.08]} outward={[side * 0.96, 0.10, 0.22]} color={brightCol} texture={cardTexture} alphaType="feathered" />
              <HairCard position={[side * 0.33, -0.31, -0.03]} size={[0.108, 0.170]} direction={[side * 0.10, -0.98, 0.08]} outward={[side * 0.96, 0.10, 0.22]} color={brightCol} texture={cardTexture} alphaType="tapered" />
            </group>
          ))}
        </group>
      )}

      {/* twin_tails_gothic_low */}
      {hairStyle === 'twin_tails_gothic_low' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.24, 0.08, 0.1]} size={[0.12, 0.04, 0.12]} color="#0f172a" />
          <VoxelBlock position={[0.24, 0.08, 0.1]} size={[0.12, 0.04, 0.12]} color="#0f172a" />
          <VoxelBlock position={[-0.24, -0.2, 0.12]} size={[0.16, 0.4, 0.16]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.24, -0.2, 0.12]} size={[0.16, 0.4, 0.16]} color={accentCol} texture={hairTexture} />
          {[-1, 1].map((side) => (
            <group key={side}>
              <HairCard position={[side * 0.28, -0.04, 0.14]} size={[0.095, 0.140]} direction={[side * 0.10, -0.96, 0.18]} outward={[side * 0.88, 0.10, 0.46]} color={highCol} texture={cardTexture} alphaType="feathered" />
              <HairCard position={[side * 0.28, -0.21, 0.15]} size={[0.100, 0.150]} direction={[side * 0.10, -0.96, 0.18]} outward={[side * 0.88, 0.10, 0.46]} color={brightCol} texture={cardTexture} alphaType="feathered" />
              <HairCard position={[side * 0.28, -0.37, 0.15]} size={[0.095, 0.145]} direction={[side * 0.10, -0.96, 0.18]} outward={[side * 0.88, 0.10, 0.46]} color={brightCol} texture={cardTexture} alphaType="tapered" />
            </group>
          ))}
        </group>
      )}

      {/* space_buns_double */}
      {hairStyle === 'space_buns_double' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.2, 0.4, 0]} size={[0.22, 0.22, 0.22]} color="#ec4899" cardWrap={true} />
          <VoxelBlock position={[0.2, 0.4, 0]} size={[0.22, 0.22, 0.22]} color="#ec4899" cardWrap={true} />
        </group>
      )}

      {/* half_up_half_down */}
      {hairStyle === 'half_up_half_down' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.38, -0.1]} size={[0.18, 0.16, 0.18]} color={accentCol} texture={hairTexture} />
          <group ref={hairBackFlowRef}>
            <VoxelBlock position={[0, -0.1, -0.27]} size={[0.5, 0.46, 0.18]} color={shadowCol} texture={hairTexture} />
          </group>
        </group>
      )}

      {/* braided_bun_empress (Proud Sculpted Braided Wreath Encircling Imperial Bun) */}
      {hairStyle === 'braided_bun_empress' && (
        <group name="hytale-braided-bun-empress">
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.42, -0.08]} size={[0.24, 0.18, 0.24]} color={highCol} texture={hairTexture} />
          <PolygonalBraid3D position={[0, 0.42, 0.052]} rotation={[0, 0, Math.PI / 2]} radius={0.044} height={0.28} linksCount={5} taper={1} color={baseCol} highlightColor={accentCol} />
          <PolygonalBraid3D position={[0, 0.42, -0.212]} rotation={[0, 0, Math.PI / 2]} radius={0.044} height={0.28} linksCount={5} taper={1} color={baseCol} highlightColor={accentCol} />
          <PolygonalBraid3D position={[0.132, 0.42, -0.08]} rotation={[Math.PI / 2, 0, 0]} radius={0.044} height={0.28} linksCount={5} taper={1} color={baseCol} highlightColor={accentCol} />
          <PolygonalBraid3D position={[-0.132, 0.42, -0.08]} rotation={[Math.PI / 2, 0, 0]} radius={0.044} height={0.28} linksCount={5} taper={1} color={baseCol} highlightColor={accentCol} />
          <VoxelBlock position={[0, 0.46, -0.08]} size={[0.42, 0.026, 0.026]} rotation={[0, 0.2, 0]} color="#fbbf24" />
          <HairCard position={[0, 0.505, -0.08]} size={[0.130, 0.095]} direction={[0, 0.72, -0.68]} outward={[0, 0.85, 0.52]} color={brightCol} texture={cardTexture} alphaType="feathered" pointUp />
        </group>
      )}

      {/* braids_twin_viking (Thick Proud Polygonal Twin Viking Braids + Silver Rings) */}
      {hairStyle === 'braids_twin_viking' && (
        <group name="hytale-braids-twin-viking">
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          {[-1, 1].map((side) => (
            <group key={side}>
              <HairCard position={[side * 0.278, 0.165, 0.12]} size={[0.078, 0.105]} direction={[side * 0.10, -0.96, 0.16]} outward={[side * 0.85, 0.10, 0.50]} color={highCol} texture={cardTexture} alphaType="feathered" />
              <PolygonalBraid3D position={[side * 0.292, -0.08, 0.14]} rotation={[0.10, 0, -side * 0.08]} radius={0.056} height={0.54} linksCount={8} taper={0.76} color={baseCol} highlightColor={accentCol} showBead beadColor="#cbd5e1" beadPosition={0.85} />
              <mesh position={[side * 0.292, 0.02, 0.13]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                <torusGeometry args={[0.068, 0.008, 8, 14]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.22} />
              </mesh>
              <HairCard position={[side * 0.294, -0.32, 0.15]} size={[0.078, 0.110]} direction={[side * 0.10, -0.96, 0.16]} outward={[side * 0.78, 0, 0.62]} color={highCol} texture={cardTexture} alphaType="feathered" />
              <HairCard position={[side * 0.296, -0.39, 0.15]} size={[0.080, 0.120]} direction={[side * 0.10, -0.96, 0.16]} outward={[side * 0.78, 0, 0.62]} color={brightCol} texture={cardTexture} alphaType="tapered" />
            </group>
          ))}
        </group>
      )}

      {/* braids_french_crown (Bold Raised Halo Crown Braid Wrapping All Around) */}
      {hairStyle === 'braids_french_crown' && (
        <group name="hytale-braids-french-crown">
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <PolygonalBraid3D position={[0, 0.382, 0.246]} rotation={[0, 0, Math.PI / 2]} radius={0.044} height={0.52} linksCount={8} taper={1} color={baseCol} highlightColor={accentCol} />
          <PolygonalBraid3D position={[0, 0.382, -0.246]} rotation={[0, 0, Math.PI / 2]} radius={0.044} height={0.52} linksCount={8} taper={1} color={baseCol} highlightColor={accentCol} />
          <PolygonalBraid3D position={[0.258, 0.376, 0]} rotation={[Math.PI / 2, 0, 0]} radius={0.044} height={0.52} linksCount={8} taper={1} color={baseCol} highlightColor={accentCol} />
          <PolygonalBraid3D position={[-0.258, 0.376, 0]} rotation={[Math.PI / 2, 0, 0]} radius={0.044} height={0.52} linksCount={8} taper={1} color={baseCol} highlightColor={accentCol} />
          <HairCard position={[0, 0.395, 0.252]} size={[0.130, 0.080]} direction={[1, 0, 0]} outward={[0, 0.70, 0.70]} color={brightCol} texture={cardTexture} alphaType="feathered" />
          <HairCard position={[0, 0.395, -0.252]} size={[0.130, 0.080]} direction={[-1, 0, 0]} outward={[0, 0.70, -0.70]} color={brightCol} texture={cardTexture} alphaType="feathered" />
        </group>
      )}

      {/* braid_single_side_rogue (Heavy Proud Asymmetric Shoulder Braid) */}
      {hairStyle === 'braid_single_side_rogue' && (
        <group name="hytale-braid-single-side-rogue">
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <HairCard position={[0.275, 0.165, 0.14]} size={[0.082, 0.105]} direction={[0.12, -0.96, 0.18]} outward={[0.72, 0, 0.68]} color={highCol} texture={cardTexture} alphaType="feathered" />
          <PolygonalBraid3D position={[0.290, -0.14, 0.16]} rotation={[0.14, 0.10, -0.12]} radius={0.062} height={0.58} linksCount={8} taper={0.74} color={baseCol} highlightColor={accentCol} showBead beadColor="#b45309" beadPosition={0.85} />
          <HairCard position={[0.305, -0.38, 0.19]} size={[0.082, 0.115]} direction={[0.14, -0.96, 0.18]} outward={[0.72, 0, 0.68]} color={highCol} texture={cardTexture} alphaType="feathered" />
          <HairCard position={[0.310, -0.45, 0.20]} size={[0.084, 0.125]} direction={[0.14, -0.96, 0.18]} outward={[0.72, 0, 0.68]} color={brightCol} texture={cardTexture} alphaType="tapered" />
        </group>
      )}

      {/* braid_fishtail_back (Bold Tightly Plaited Back Fishtail) */}
      {hairStyle === 'braid_fishtail_back' && (
        <group name="hytale-braid-fishtail-back">
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <HairCard position={[0, 0.12, -0.314]} size={[0.102, 0.115]} direction={[0, -0.94, -0.34]} outward={[0, 0.16, -0.98]} color={highCol} texture={cardTexture} alphaType="feathered" />
          <PolygonalBraid3D position={[0, -0.16, -0.326]} rotation={[-0.12, 0, 0]} radius={0.068} height={0.62} linksCount={11} taper={0.74} color={baseCol} highlightColor={accentCol} showBead beadColor="#cbd5e1" beadPosition={0.88} />
          <HairCard position={[0, -0.42, -0.326]} size={[0.095, 0.120]} direction={[0, -0.95, -0.28]} outward={[0, 0.10, -0.99]} color={highCol} texture={cardTexture} alphaType="feathered" />
          <HairCard position={[0, -0.50, -0.326]} size={[0.098, 0.135]} direction={[0, -0.95, -0.28]} outward={[0, 0.10, -0.99]} color={brightCol} texture={cardTexture} alphaType="tapered" />
        </group>
      )}

      {/* dreadlocks_high_top_bun */}
      {hairStyle === 'dreadlocks_high_top_bun' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.44, -0.08]} size={[0.3, 0.26, 0.3]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* dreadlocks_long_cascading */}
      {hairStyle === 'dreadlocks_long_cascading' && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[-0.24, -0.16, 0.14]} size={[0.14, 0.52, 0.16]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0.24, -0.16, 0.14]} size={[0.14, 0.52, 0.16]} color={accentCol} texture={hairTexture} />
          <group ref={hairBackFlowRef}>
            <VoxelBlock position={[0, -0.16, -0.27]} size={[0.48, 0.56, 0.18]} color={shadowCol} texture={hairTexture} />
          </group>
        </group>
      )}

      {/* cornrows_geometric */}
      {hairStyle === 'cornrows_geometric' && (
        <group>
          <VoxelBlock position={[0, 0.21, 0]} size={[0.52, 0.17, 0.52]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.34, 0]} size={[0.5, 0.08, 0.5]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* afro_puff_round */}
      {hairStyle === 'afro_puff_round' && (
        <group>
          <VoxelBlock position={[0, 0.23, 0]} size={[0.53, 0.2, 0.53]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.44, -0.04]} size={[0.42, 0.38, 0.42]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* afro_tapered_high */}
      {hairStyle === 'afro_tapered_high' && (
        <group>
          <VoxelBlock position={[0, 0.2, 0]} size={[0.52, 0.16, 0.52]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.38, 0]} size={[0.5, 0.28, 0.5]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* afro_black_power */}
      {hairStyle === 'afro_black_power' && (
        <group>
          <VoxelBlock position={[0, 0.32, -0.02]} size={[0.62, 0.48, 0.62]} color={highCol} texture={hairTexture} />
        </group>
      )}

      {/* mohawk_punk_spikes (Grounded spiky mohawk crest from forehead to nape + multi-angle pointUp cards) */}
      {hairStyle === 'mohawk_punk_spikes' && (
        <group name="hytale-mohawk-punk-spikes">
          {/* Deep skull-grounded crest root */}
          <VoxelBlock position={[0, 0.278, -0.002]} size={[0.136, 0.072, 0.514]} color={deepShadowCol} texture={hairTexture} />
          {/* Forehead corner bridge */}
          <VoxelBlock position={[0, 0.274, 0.222]} size={[0.126, 0.082, 0.095]} rotation={[0.14, 0, 0]} color={shadowCol} texture={hairTexture} />
          {/* Tall overlapping punk spike blocks (all overlap below y = 0.295) */}
          <VoxelBlock position={[0, 0.370, 0.165]} size={[0.128, 0.205, 0.125]} rotation={[0.20, 0, 0]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.415, 0.045]} size={[0.136, 0.255, 0.140]} rotation={[0.06, 0, 0]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.410, -0.090]} size={[0.132, 0.245, 0.140]} rotation={[-0.10, 0, 0]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.355, -0.195]} size={[0.122, 0.185, 0.125]} rotation={[-0.25, 0, 0]} color={accentCol} texture={hairTexture} />
          {/* 90-degree occipital corner bridge + continuous back-to-nape root spine */}
          <VoxelBlock position={[0, 0.262, -0.228]} size={[0.120, 0.115, 0.105]} rotation={[-0.45, 0, 0]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.118, -0.252]} size={[0.112, 0.295, 0.064]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.235, -0.264]} size={[0.116, 0.140, 0.095]} rotation={[-0.35, 0, 0]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.075, -0.268]} size={[0.104, 0.145, 0.082]} rotation={[-0.20, 0, 0]} color={baseCol} texture={hairTexture} />
          {/* Lower-to-tip intermediate crest bridge cards */}
          <HairCard position={[0, 0.375, 0.17]} size={[0.120, 0.140]} direction={[0, 0.92, 0.38]} outward={[1, 0, 0]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
          <HairCard position={[0, 0.420, 0.04]} size={[0.140, 0.155]} direction={[0, 0.99, 0.08]} outward={[1, 0, 0]} color={highCol} texture={cardTexture} alphaType="feathered" pointUp />
          <HairCard position={[0, 0.410, -0.10]} size={[0.135, 0.150]} direction={[0, 0.95, -0.30]} outward={[1, 0, 0]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
          {/* Point-up punk spike SculptedStrands & multi-angle directional HairCards */}
          <SculptedHairStrand position={[0, 0.458, 0.175]} size={[0.095, 0.145]} direction={[0, 0.92, 0.38]} outward={[0, 0.38, 0.92]} color={brightCol} highlightColor={accentCol} longitudinalCurve={0.04} transverseArch={0.02} alphaType="tapered" pointUp />
          <SculptedHairStrand position={[0, 0.515, 0.045]} size={[0.105, 0.165]} direction={[0, 0.99, 0.10]} outward={[0, 0.10, 0.99]} color={brightCol} highlightColor={accentCol} longitudinalCurve={0.04} transverseArch={0.02} alphaType="tapered" pointUp />
          <SculptedHairStrand position={[0, 0.505, -0.095]} size={[0.100, 0.160]} direction={[0, 0.96, -0.26]} outward={[0, 0.26, -0.96]} color={brightCol} highlightColor={accentCol} longitudinalCurve={0.04} transverseArch={0.02} alphaType="tapered" pointUp />
          <HairCard position={[0, 0.455, 0.17]} size={[0.130, 0.155]} direction={[0, 0.92, 0.38]} outward={[1, 0, 0]} color={accentCol} texture={cardTexture} alphaType="tapered" pointUp />
          <HairCard position={[0, 0.510, 0.04]} size={[0.155, 0.180]} direction={[0, 0.99, 0.08]} outward={[1, 0, 0]} color={brightCol} texture={cardTexture} alphaType="feathered" pointUp />
          <HairCard position={[0, 0.495, -0.10]} size={[0.150, 0.175]} direction={[0, 0.95, -0.30]} outward={[1, 0, 0]} color={accentCol} texture={cardTexture} alphaType="tapered" pointUp />
          <HairCard position={[-0.04, 0.485, 0.02]} size={[0.108, 0.160]} direction={[-0.16, 0.98, 0.06]} outward={[-0.90, 0.15, 0.40]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
          <HairCard position={[0.04, 0.485, 0.02]} size={[0.108, 0.160]} direction={[0.16, 0.98, 0.06]} outward={[0.90, 0.15, 0.40]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
          <HairCard position={[0, 0.195, -0.280]} size={[0.094, 0.125]} direction={[0, -0.93, -0.36]} outward={[0, 0.12, -0.99]} color={highCol} texture={cardTexture} alphaType="feathered" />
          <HairCard position={[0, 0.080, -0.282]} size={[0.092, 0.130]} direction={[0, -0.93, -0.36]} outward={[0, 0.12, -0.99]} color={accentCol} texture={cardTexture} alphaType="feathered" />
          <HairCard position={[0, -0.035, -0.276]} size={[0.090, 0.120]} direction={[0, -0.93, -0.36]} outward={[0, 0.12, -0.99]} color={brightCol} texture={cardTexture} alphaType="tapered" />
        </group>
      )}

      {/* mohawk_braided_valkyrie (Grounded valkyrie mohawk + proud central polygonal braid + crest HairCards) */}
      {hairStyle === 'mohawk_braided_valkyrie' && (
        <group name="hytale-mohawk-braided-valkyrie">
          {/* Deep skull-grounded crest root */}
          <VoxelBlock position={[0, 0.278, -0.002]} size={[0.132, 0.072, 0.514]} color={deepShadowCol} texture={hairTexture} />
          {/* Forehead corner bridge & front crest */}
          <VoxelBlock position={[0, 0.274, 0.222]} size={[0.120, 0.082, 0.095]} rotation={[0.14, 0, 0]} color={shadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.348, 0.120]} size={[0.128, 0.160, 0.175]} rotation={[0.10, 0, 0]} color={highCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.382, -0.020]} size={[0.130, 0.195, 0.205]} color={accentCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.348, -0.152]} size={[0.122, 0.160, 0.170]} rotation={[-0.14, 0, 0]} color={highCol} texture={hairTexture} />
          {/* 90-degree occipital corner bridge + continuous back-to-nape root spine */}
          <VoxelBlock position={[0, 0.262, -0.228]} size={[0.118, 0.115, 0.105]} rotation={[-0.45, 0, 0]} color={deepShadowCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.118, -0.252]} size={[0.110, 0.295, 0.062]} color={deepShadowCol} texture={hairTexture} />
          {/* Valkyrie central braid pushed proud from occipital crest to nape */}
          <PolygonalBraid3D
            position={[0, 0.065, -0.318]}
            rotation={[-0.12, 0, 0]}
            radius={0.058}
            height={0.36}
            linksCount={6}
            taper={0.78}
            color={baseCol}
            highlightColor={highCol}
            showBead={true}
            beadColor="#cbd5e1"
            beadPosition={0.86}
          />
          <VoxelBlock position={[0, -0.115, -0.326]} size={[0.084, 0.028, 0.070]} color="#78350f" />
          {/* Crest root bridges & Valkyrie crest plume HairCards & braid tail */}
          <HairCard position={[0, 0.360, 0.10]} size={[0.130, 0.135]} direction={[0, 0.96, 0.28]} outward={[1, 0, 0]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
          <HairCard position={[0, 0.388, -0.02]} size={[0.150, 0.145]} direction={[0, 1, 0]} outward={[1, 0, 0]} color={highCol} texture={cardTexture} alphaType="feathered" pointUp />
          <HairCard position={[0, 0.350, -0.15]} size={[0.130, 0.135]} direction={[0, 0.92, -0.38]} outward={[1, 0, 0]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
          <HairCard position={[0, 0.440, 0.10]} size={[0.145, 0.150]} direction={[0, 0.96, 0.28]} outward={[1, 0, 0]} color={highCol} texture={cardTexture} alphaType="feathered" pointUp />
          <HairCard position={[0, 0.470, -0.02]} size={[0.175, 0.165]} direction={[0, 1, 0]} outward={[1, 0, 0]} color={brightCol} texture={cardTexture} alphaType="feathered" pointUp />
          <HairCard position={[0, 0.420, -0.15]} size={[0.145, 0.150]} direction={[0, 0.92, -0.38]} outward={[1, 0, 0]} color={highCol} texture={cardTexture} alphaType="wisps" pointUp />
          <HairCard position={[-0.036, 0.448, -0.01]} size={[0.105, 0.145]} direction={[-0.14, 0.98, 0.06]} outward={[-0.90, 0.15, 0.40]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
          <HairCard position={[0.036, 0.448, -0.01]} size={[0.105, 0.145]} direction={[0.14, 0.98, 0.06]} outward={[0.90, 0.15, 0.40]} color={brightCol} texture={cardTexture} alphaType="wisps" pointUp />
          <HairCard position={[0, -0.115, -0.326]} size={[0.084, 0.110]} direction={[0, -0.95, -0.30]} outward={[0, 0.10, -0.99]} color={highCol} texture={cardTexture} alphaType="feathered" />
          <HairCard position={[0, -0.205, -0.328]} size={[0.088, 0.125]} direction={[0, -0.95, -0.30]} outward={[0, 0.10, -0.99]} color={brightCol} texture={cardTexture} alphaType="tapered" />
        </group>
      )}

      {/* ========================================================================= */}
      {/* DIRECTIONAL HAIR CARDS STRICTLY ATTACHED TO EXISTING 3D HYTALE BLOCKS     */}
      {/* ========================================================================= */}
      {!isHytaleMohawk && !isFlatBuzz && (
        <group name="hytale-universal-hair-cards">
          {/* Forehead hairline & fringe cards (ONLY on styles that actually have 3D fringe blocks) */}
          {hasForeheadFringeBlocks && (
            <>
              <HairCard
                position={[-0.065, 0.148, 0.288]}
                size={[0.072, 0.062]}
                direction={[-0.16, -0.95, 0.24]}
                outward={[-0.10, 0.18, 0.98]}
                color={brightCol}
                texture={cardTexture}
                alphaType="fringe"
              />
              <HairCard
                position={[0.065, 0.148, 0.288]}
                size={[0.072, 0.062]}
                direction={[0.16, -0.95, 0.24]}
                outward={[0.10, 0.18, 0.98]}
                color={brightCol}
                texture={cardTexture}
                alphaType="fringe"
              />
              <HairCard
                position={[-0.152, 0.150, 0.280]}
                size={[0.066, 0.068]}
                direction={[-0.24, -0.93, 0.22]}
                outward={[-0.36, 0.16, 0.92]}
                color={brightCol}
                texture={cardTexture}
                alphaType="wisps"
              />
              <HairCard
                position={[0.152, 0.150, 0.280]}
                size={[0.066, 0.068]}
                direction={[0.24, -0.93, 0.22]}
                outward={[0.36, 0.16, 0.92]}
                color={brightCol}
                texture={cardTexture}
                alphaType="wisps"
              />
            </>
          )}

          {/* Side, Temple & Over-Ear Profile HairCards (ONLY on styles with 3D side-drop blocks) */}
          {!isShavedSideCut && hasSideDropBlocks && (
            <>
              <HairCard
                position={[0.280, 0.140, 0.160]}
                size={[0.095, 0.125]}
                direction={[0.14, -0.95, 0.24]}
                outward={[0.88, 0.10, 0.46]}
                color={highCol}
                texture={cardTexture}
                alphaType="feathered"
              />
              <HairCard
                position={[-0.280, 0.140, 0.160]}
                size={[0.095, 0.125]}
                direction={[-0.14, -0.95, 0.24]}
                outward={[-0.88, 0.10, 0.46]}
                color={highCol}
                texture={cardTexture}
                alphaType="feathered"
              />
              <HairCard
                position={[0.292, 0.025, 0.015]}
                size={[0.102, 0.112]}
                direction={[0.20, -0.97, -0.06]}
                outward={[1, 0.08, 0]}
                color={highCol}
                texture={cardTexture}
                alphaType="feathered"
              />
              <HairCard
                position={[-0.292, 0.025, 0.015]}
                size={[0.102, 0.112]}
                direction={[-0.20, -0.97, -0.06]}
                outward={[-1, 0.08, 0]}
                color={highCol}
                texture={cardTexture}
                alphaType="feathered"
              />
              <HairCard
                position={[0.282, -0.065, 0.105]}
                size={[0.064, 0.095]}
                direction={[0.16, -0.96, 0.22]}
                outward={[0.92, 0.06, 0.38]}
                color={brightCol}
                texture={cardTexture}
                alphaType="tapered"
              />
              <HairCard
                position={[-0.282, -0.065, 0.105]}
                size={[0.064, 0.095]}
                direction={[-0.16, -0.96, 0.22]}
                outward={[-0.92, 0.06, 0.38]}
                color={brightCol}
                texture={cardTexture}
                alphaType="tapered"
              />
              {/* Intermediate & lower side drop bridge tiers for long lateral Hytale cuts */}
              {(hairStyle === 'long_flowing_straight' ||
                hairStyle === 'long_wavy_siren' ||
                hairStyle === 'long_layered_goddess' ||
                hairStyle === 'wizard_sage_flowing' ||
                hairStyle === 'elf_graceful_tresses' ||
                hairStyle === 'dreadlocks_long_cascading' ||
                hairStyle === 'long_bob_lob') && (
                <>
                  <HairCard position={[0.284, -0.205, 0.125]} size={[0.082, 0.135]} direction={[0.12, -0.97, 0.16]} outward={[0.90, 0.08, 0.42]} color={highCol} texture={cardTexture} alphaType="feathered" />
                  <HairCard position={[-0.284, -0.205, 0.125]} size={[0.082, 0.135]} direction={[-0.12, -0.97, 0.16]} outward={[-0.90, 0.08, 0.42]} color={highCol} texture={cardTexture} alphaType="feathered" />
                  {hairStyle !== 'long_bob_lob' && (
                    <>
                      <HairCard position={[0.282, -0.375, 0.130]} size={[0.080, 0.140]} direction={[0.10, -0.97, 0.16]} outward={[0.90, 0.08, 0.42]} color={brightCol} texture={cardTexture} alphaType="tapered" />
                      <HairCard position={[-0.282, -0.375, 0.130]} size={[0.080, 0.140]} direction={[-0.10, -0.97, 0.16]} outward={[-0.90, 0.08, 0.42]} color={brightCol} texture={cardTexture} alphaType="tapered" />
                    </>
                  )}
                </>
              )}
            </>
          )}

          {/* 45-degree rear-lateral corner shingles attached directly to universal rear coverage shell */}
          {!isShavedSideCut && (
            <>
              <HairCard
                position={[0.232, 0.04, -0.228]}
                size={[0.092, 0.118]}
                direction={[0.22, -0.93, -0.28]}
                outward={[0.70, 0.10, -0.70]}
                color={highCol}
                texture={cardTexture}
                alphaType="feathered"
              />
              <HairCard
                position={[-0.232, 0.04, -0.228]}
                size={[0.092, 0.118]}
                direction={[-0.22, -0.93, -0.28]}
                outward={[-0.70, 0.10, -0.70]}
                color={highCol}
                texture={cardTexture}
                alphaType="feathered"
              />
            </>
          )}

          {/* Upward Crown Spike HairCards (Root bridges + outer tips ONLY on styles with 3D spikes) */}
          {isSpikyStyle && (
            <>
              {/* Root-to-spike intermediate bridges */}
              <HairCard position={[0, 0.355, 0.045]} size={[0.100, 0.125]} direction={[0.06, 0.95, 0.28]} outward={[0.75, 0.35, 0.56]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
              <HairCard position={[-0.095, 0.345, 0.025]} size={[0.082, 0.110]} direction={[-0.40, 0.88, 0.24]} outward={[-0.76, 0.38, 0.52]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
              <HairCard position={[0.095, 0.345, 0.025]} size={[0.082, 0.110]} direction={[0.40, 0.88, 0.24]} outward={[0.76, 0.38, 0.52]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
              <HairCard position={[0, 0.345, -0.120]} size={[0.090, 0.115]} direction={[0, 0.86, -0.50]} outward={[0, 0.48, -0.88]} color={baseCol} texture={cardTexture} alphaType="feathered" pointUp />
              {/* Extreme spike tips */}
              <HairCard
                position={[0, 0.455, 0.045]}
                size={[0.105, 0.145]}
                direction={[0.08, 0.95, 0.28]}
                outward={[0.75, 0.35, 0.56]}
                color={brightCol}
                texture={cardTexture}
                alphaType="tapered"
                pointUp
              />
              <HairCard
                position={[-0.105, 0.425, 0.025]}
                size={[0.085, 0.125]}
                direction={[-0.42, 0.86, 0.26]}
                outward={[-0.76, 0.38, 0.52]}
                color={highCol}
                texture={cardTexture}
                alphaType="wisps"
                pointUp
              />
              <HairCard
                position={[0.105, 0.425, 0.025]}
                size={[0.085, 0.125]}
                direction={[0.42, 0.86, 0.26]}
                outward={[0.76, 0.38, 0.52]}
                color={highCol}
                texture={cardTexture}
                alphaType="wisps"
                pointUp
              />
              <HairCard
                position={[0, 0.415, -0.135]}
                size={[0.096, 0.130]}
                direction={[0, 0.86, -0.50]}
                outward={[0, 0.48, -0.88]}
                color={brightCol}
                texture={cardTexture}
                alphaType="feathered"
                pointUp
              />
            </>
          )}

          {/* Back, Occiput & Nape / Cascading Rear HairCards */}
          {!isShavedSideCut && (
            <>
              <HairCard
                position={[0, 0.145, -0.296]}
                size={[0.115, 0.125]}
                direction={[0, -0.93, -0.36]}
                outward={[0, 0.18, -0.98]}
                color={highCol}
                texture={cardTexture}
                alphaType="feathered"
              />
              <HairCard
                position={[-0.125, 0.135, -0.290]}
                size={[0.096, 0.115]}
                direction={[-0.16, -0.93, -0.32]}
                outward={[-0.25, 0.16, -0.95]}
                color={baseCol}
                texture={cardTexture}
                alphaType="feathered"
              />
              <HairCard
                position={[0.125, 0.135, -0.290]}
                size={[0.096, 0.115]}
                direction={[0.16, -0.93, -0.32]}
                outward={[0.25, 0.16, -0.95]}
                color={baseCol}
                texture={cardTexture}
                alphaType="feathered"
              />
              {/* Mid-back continuous bridge tier (y = -0.02) bridging occiput into lower back */}
              <HairCard
                position={[0, -0.025, -0.294]}
                size={[0.114, 0.132]}
                direction={[0, -0.93, -0.36]}
                outward={[0, 0.15, -0.98]}
                color={baseCol}
                texture={cardTexture}
                alphaType="feathered"
              />
              <HairCard
                position={[-0.118, -0.015, -0.288]}
                size={[0.092, 0.122]}
                direction={[-0.16, -0.93, -0.32]}
                outward={[-0.25, 0.14, -0.96]}
                color={highCol}
                texture={cardTexture}
                alphaType="feathered"
              />
              <HairCard
                position={[0.118, -0.015, -0.288]}
                size={[0.092, 0.122]}
                direction={[0.16, -0.93, -0.32]}
                outward={[0.25, 0.14, -0.96]}
                color={highCol}
                texture={cardTexture}
                alphaType="feathered"
              />
              {hasLongBackCenterBlock && (
                <>
                  <HairCard
                    position={[0, -0.185, -0.292]}
                    size={[0.112, 0.142]}
                    direction={[0, -0.93, -0.36]}
                    outward={[0, 0.14, -0.99]}
                    color={highCol}
                    texture={cardTexture}
                    alphaType="feathered"
                  />
                  <HairCard
                    position={[-0.114, -0.175, -0.286]}
                    size={[0.090, 0.132]}
                    direction={[-0.16, -0.93, -0.34]}
                    outward={[-0.24, 0.12, -0.96]}
                    color={baseCol}
                    texture={cardTexture}
                    alphaType="feathered"
                  />
                  <HairCard
                    position={[0.114, -0.175, -0.286]}
                    size={[0.090, 0.132]}
                    direction={[0.16, -0.93, -0.34]}
                    outward={[0.24, 0.12, -0.96]}
                    color={baseCol}
                    texture={cardTexture}
                    alphaType="feathered"
                  />
                </>
              )}
              <HairCard
                position={[0, hasLongBackCenterBlock ? -0.355 : -0.135, -0.288]}
                size={[0.108, hasLongBackCenterBlock ? 0.145 : 0.105]}
                direction={[0, -0.93, -0.36]}
                outward={[0, 0.12, -0.99]}
                color={brightCol}
                texture={cardTexture}
                alphaType="tapered"
              />
              <HairCard
                position={[-0.108, hasLongBackCenterBlock ? -0.335 : -0.120, -0.282]}
                size={[0.088, hasLongBackCenterBlock ? 0.130 : 0.096]}
                direction={[-0.16, -0.93, -0.34]}
                outward={[-0.24, 0.12, -0.96]}
                color={highCol}
                texture={cardTexture}
                alphaType="feathered"
              />
              <HairCard
                position={[0.108, hasLongBackCenterBlock ? -0.335 : -0.120, -0.282]}
                size={[0.088, hasLongBackCenterBlock ? 0.130 : 0.096]}
                direction={[0.16, -0.93, -0.34]}
                outward={[0.24, 0.12, -0.96]}
                color={highCol}
                texture={cardTexture}
                alphaType="feathered"
              />
              {hairStyle === 'wizard_sage_flowing' && (
                <>
                  <HairCard position={[0, -0.535, -0.286]} size={[0.112, 0.155]} direction={[0, -0.94, -0.34]} outward={[0, 0.10, -0.99]} color={highCol} texture={cardTexture} alphaType="feathered" />
                  <HairCard position={[-0.105, -0.525, -0.280]} size={[0.092, 0.145]} direction={[-0.12, -0.94, -0.32]} outward={[-0.22, 0.10, -0.97]} color={baseCol} texture={cardTexture} alphaType="feathered" />
                  <HairCard position={[0.105, -0.525, -0.280]} size={[0.092, 0.145]} direction={[0.12, -0.94, -0.32]} outward={[0.22, 0.10, -0.97]} color={baseCol} texture={cardTexture} alphaType="feathered" />
                  <HairCard position={[0, -0.735, -0.282]} size={[0.114, 0.165]} direction={[0, -0.94, -0.34]} outward={[0, 0.10, -0.99]} color={brightCol} texture={cardTexture} alphaType="tapered" />
                  <HairCard position={[-0.105, -0.715, -0.276]} size={[0.092, 0.150]} direction={[-0.12, -0.94, -0.32]} outward={[-0.22, 0.10, -0.97]} color={highCol} texture={cardTexture} alphaType="tapered" />
                  <HairCard position={[0.105, -0.715, -0.276]} size={[0.092, 0.150]} direction={[0.12, -0.94, -0.32]} outward={[0.22, 0.10, -0.97]} color={highCol} texture={cardTexture} alphaType="tapered" />
                </>
              )}
            </>
          )}
        </group>
      )}

      {/* ========================================================================= */}
      {/* DIRECTIONAL MICRO-CARDS FOR FLATTOP FADE & CORNROWS                       */}
      {/* ========================================================================= */}
      {(hairStyle === 'hytale_short_flattop_fade' || hairStyle === 'cornrows_geometric') && (
        <group name="hytale-flattop-cornrow-cards">
          <HairCard
            position={[0, 0.345, 0.10]}
            size={[0.130, 0.068]}
            direction={[0, 0.25, -0.97]}
            outward={[0, 0.97, 0.25]}
            color={brightCol}
            texture={cardTexture}
            alphaType="feathered"
            pointUp
          />
          <HairCard
            position={[-0.11, 0.340, 0.04]}
            size={[0.088, 0.065]}
            direction={[-0.08, 0.25, -0.96]}
            outward={[-0.22, 0.96, 0.18]}
            color={highCol}
            texture={cardTexture}
            alphaType="feathered"
            pointUp
          />
          <HairCard
            position={[0.11, 0.340, 0.04]}
            size={[0.088, 0.065]}
            direction={[0.08, 0.25, -0.96]}
            outward={[0.22, 0.96, 0.18]}
            color={highCol}
            texture={cardTexture}
            alphaType="feathered"
            pointUp
          />
          <HairCard
            position={[0, 0.175, -0.278]}
            size={[0.110, 0.056]}
            direction={[0, -0.94, -0.34]}
            outward={[0, 0.18, -0.98]}
            color={baseCol}
            texture={cardTexture}
            alphaType="feathered"
          />
        </group>
      )}

      {/* ========================================================================= */}
      {/* UNIVERSAL FALLBACK (ONLY for genuinely unmapped IDs, never stacks on top) */}
      {/* ========================================================================= */}
      {hairStyle !== 'bald' && !KNOWN_HYTALE_STYLES.has(hairStyle) && (
        <group>
          <VoxelBlock position={[0, 0.24, 0]} size={[0.54, 0.22, 0.54]} color={baseCol} texture={hairTexture} />
          <VoxelBlock position={[0, 0.36, 0]} size={[0.5, 0.14, 0.5]} color={highCol} texture={hairTexture} />
        </group>
      )}
    </group>
  );
};
