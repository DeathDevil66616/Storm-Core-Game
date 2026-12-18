import * as THREE from 'three';

/**
 * CharacterPixelArtClothes
 * Procedural 64x64 / 32x32 Pixel Art texture engine for feminine outfits, dresses,
 * exposed décolleté skin necklines, lace hems, brocade, aprons, ribbons, and shoes.
 * Uses NearestFilter + SRGBColorSpace for authentic crisp pixel-art aesthetics.
 */

const pixelTexCache = new Map<string, THREE.CanvasTexture>();
const pixelMatArrayCache = new Map<string, THREE.MeshStandardMaterial[]>();
const MAX_PIXEL_TEX_CACHE = 420;
const MAX_MAT_ARRAY_CACHE = 160;

function parseHex(hex: string): [number, number, number] {
  const clean = (hex || '#be185d').replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  return [
    parseInt(clean.substring(0, 2), 16) || 0,
    parseInt(clean.substring(2, 4), 16) || 0,
    parseInt(clean.substring(4, 6), 16) || 0,
  ];
}

function shade(hex: string, factor: number): string {
  const [r, g, b] = parseHex(hex);
  const nr = Math.min(255, Math.max(0, Math.round(r * factor)));
  const ng = Math.min(255, Math.max(0, Math.round(g * factor)));
  const nb = Math.min(255, Math.max(0, Math.round(b * factor)));
  return `rgb(${nr},${ng},${nb})`;
}

function mix(hex1: string, hex2: string, w: number): string {
  const [r1, g1, b1] = parseHex(hex1);
  const [r2, g2, b2] = parseHex(hex2);
  const t = Math.max(0, Math.min(1, w));
  return `rgb(${Math.round(r1 * (1 - t) + r2 * t)},${Math.round(g1 * (1 - t) + g2 * t)},${Math.round(b1 * (1 - t) + b2 * t)})`;
}

function registerTex(key: string, canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;

  if (pixelTexCache.size >= MAX_PIXEL_TEX_CACHE) {
    const oldestKey = pixelTexCache.keys().next().value;
    if (oldestKey) {
      pixelTexCache.get(oldestKey)?.dispose();
      pixelTexCache.delete(oldestKey);
    }
  }
  pixelTexCache.set(key, tex);
  return tex;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  if (typeof document === 'undefined') {
    const empty = { width: size, height: size } as unknown as HTMLCanvasElement;
    return [empty, null];
  }
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d', { alpha: false });
  if (ctx) ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function drawPixelFabricBase(
  ctx: CanvasRenderingContext2D,
  size: number,
  primaryHex: string,
  secondaryHex: string,
  motif: 'silk' | 'velvet' | 'brocade' | 'lace' | 'peasant' | 'starlight'
) {
  const dark = shade(primaryHex, 0.72);
  const midDark = shade(primaryHex, 0.86);
  const light = shade(primaryHex, 1.15);
  const bright = shade(primaryHex, 1.28);

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Subtle pixel-art dithering & vertical weave
      const dither = (x + y) % 2 === 0;
      if (motif === 'velvet') {
        if ((x % 4 === 0 && dither) || Math.sin(x * 0.55) > 0.72) {
          ctx.fillStyle = midDark;
          ctx.fillRect(x, y, 1, 1);
        } else if (x % 6 === 2 && y % 3 === 0) {
          ctx.fillStyle = light;
          ctx.fillRect(x, y, 1, 1);
        }
      } else if (motif === 'brocade') {
        // Damask diamond pixel motif
        const dx = (x % 8) - 4;
        const dy = (y % 8) - 4;
        const manhattan = Math.abs(dx) + Math.abs(dy);
        if (manhattan === 2 || manhattan === 3) {
          ctx.fillStyle = mix(primaryHex, secondaryHex, 0.35);
          ctx.fillRect(x, y, 1, 1);
        } else if (manhattan === 0) {
          ctx.fillStyle = mix(primaryHex, secondaryHex, 0.55);
          ctx.fillRect(x, y, 1, 1);
        } else if (dither && (x + y) % 4 === 0) {
          ctx.fillStyle = midDark;
          ctx.fillRect(x, y, 1, 1);
        }
      } else if (motif === 'starlight') {
        // Diagonal glossy silk bands + pixel sparkles
        const band = ((x + y) % 10) < 2;
        if (band) {
          ctx.fillStyle = light;
          ctx.fillRect(x, y, 1, 1);
        } else if ((x * 13 + y * 29) % 47 === 0) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x, y, 1, 1);
        } else if ((x * 7 + y * 19) % 31 === 0) {
          ctx.fillStyle = secondaryHex;
          ctx.fillRect(x, y, 1, 1);
        } else if (dither && (x % 3 === 0)) {
          ctx.fillStyle = midDark;
          ctx.fillRect(x, y, 1, 1);
        }
      } else if (motif === 'peasant') {
        // Textured rustic linen cross-hatch pixel grain
        if (y % 4 === 0 && x % 2 === 0) {
          ctx.fillStyle = midDark;
          ctx.fillRect(x, y, 1, 1);
        } else if (x % 4 === 0 && y % 2 === 1) {
          ctx.fillStyle = light;
          ctx.fillRect(x, y, 1, 1);
        }
      } else if (motif === 'lace') {
        if ((x % 4 === 0 && y % 4 === 0) || (x % 4 === 2 && y % 4 === 2)) {
          ctx.fillStyle = mix(primaryHex, secondaryHex, 0.45);
          ctx.fillRect(x, y, 1, 1);
        } else if (dither) {
          ctx.fillStyle = midDark;
          ctx.fillRect(x, y, 1, 1);
        }
      } else {
        // Satin / silk vertical fold shading
        const wave = Math.sin((x / size) * Math.PI * 6);
        if (wave > 0.55 && dither) {
          ctx.fillStyle = bright;
          ctx.fillRect(x, y, 1, 1);
        } else if (wave < -0.55 && dither) {
          ctx.fillStyle = dark;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }
}

export type NecklineType =
  | 'sweetheart'
  | 'deep_v'
  | 'off_shoulder'
  | 'square_noble'
  | 'peasant_laced'
  | 'corset_strapless'
  | 'high_lace';

export interface PixelOutfitSpec {
  id: string;
  primaryHex: string;
  secondaryHex: string;
  skinToneHex: string;
  skinUndertoneHex: string;
  motif: 'silk' | 'velvet' | 'brocade' | 'lace' | 'peasant' | 'starlight';
  neckline: NecklineType;
  hasCorsetLacing?: boolean;
  hasGoldTrim?: boolean;
  hasRuffleTrim?: boolean;
  hasWaistSash?: boolean;
  hasApron?: boolean;
  hasSplitUnderskit?: boolean;
  hasFloralHem?: boolean;
  hasStarSparkles?: boolean;
  hasNecklaceGem?: boolean;
}

export function resolveFeminineOutfitSpec(
  styleId: string,
  primaryHex: string,
  secondaryHex: string,
  skinToneHex: string,
  skinUndertoneHex: string
): PixelOutfitSpec | null {
  switch (styleId) {
    // -----------------------------------------------------------------------
    // 1. VESTIDOS MUITO GRANDES (BALLGOWN / PRINCESS / BAROQUE)
    // -----------------------------------------------------------------------
    case 'dress_grand_imperial_ballgown':
      return {
        id: styleId,
        primaryHex,
        secondaryHex,
        skinToneHex,
        skinUndertoneHex,
        motif: 'brocade',
        neckline: 'sweetheart',
        hasCorsetLacing: true,
        hasGoldTrim: true,
        hasRuffleTrim: true,
        hasWaistSash: true,
        hasSplitUnderskit: true,
        hasNecklaceGem: true,
      };
    case 'dress_grand_princess_tulle':
      return {
        id: styleId,
        primaryHex,
        secondaryHex,
        skinToneHex,
        skinUndertoneHex,
        motif: 'silk',
        neckline: 'off_shoulder',
        hasCorsetLacing: true,
        hasRuffleTrim: true,
        hasWaistSash: true,
        hasStarSparkles: true,
        hasNecklaceGem: true,
      };
    case 'dress_grand_baroque_pannier':
      return {
        id: styleId,
        primaryHex,
        secondaryHex,
        skinToneHex,
        skinUndertoneHex,
        motif: 'brocade',
        neckline: 'square_noble',
        hasCorsetLacing: true,
        hasGoldTrim: true,
        hasRuffleTrim: true,
        hasSplitUnderskit: true,
        hasWaistSash: true,
      };

    // -----------------------------------------------------------------------
    // 2. VESTIDOS DECOTADOS
    // -----------------------------------------------------------------------
    case 'dress_decote_sweetheart_gala':
      return {
        id: styleId,
        primaryHex,
        secondaryHex,
        skinToneHex,
        skinUndertoneHex,
        motif: 'velvet',
        neckline: 'sweetheart',
        hasCorsetLacing: true,
        hasGoldTrim: true,
        hasWaistSash: true,
        hasNecklaceGem: true,
      };
    case 'dress_decote_siren_deep_v':
      return {
        id: styleId,
        primaryHex,
        secondaryHex,
        skinToneHex,
        skinUndertoneHex,
        motif: 'starlight',
        neckline: 'deep_v',
        hasGoldTrim: true,
        hasWaistSash: true,
        hasStarSparkles: true,
        hasNecklaceGem: true,
      };
    case 'dress_decote_offshoulder_charm':
      return {
        id: styleId,
        primaryHex,
        secondaryHex,
        skinToneHex,
        skinUndertoneHex,
        motif: 'silk',
        neckline: 'off_shoulder',
        hasCorsetLacing: true,
        hasRuffleTrim: true,
        hasWaistSash: true,
      };

    // -----------------------------------------------------------------------
    // 3. VESTIDOS ESTILIZADOS & MUITO VAIDOSOS
    // -----------------------------------------------------------------------
    case 'dress_vaidoso_couture_ruffles':
      return {
        id: styleId,
        primaryHex,
        secondaryHex,
        skinToneHex,
        skinUndertoneHex,
        motif: 'lace',
        neckline: 'sweetheart',
        hasCorsetLacing: true,
        hasRuffleTrim: true,
        hasWaistSash: true,
        hasStarSparkles: true,
        hasNecklaceGem: true,
      };
    case 'dress_vaidoso_starlight_slit':
      return {
        id: styleId,
        primaryHex,
        secondaryHex,
        skinToneHex,
        skinUndertoneHex,
        motif: 'starlight',
        neckline: 'corset_strapless',
        hasGoldTrim: true,
        hasWaistSash: true,
        hasStarSparkles: true,
        hasNecklaceGem: true,
      };
    case 'dress_vaidoso_doll_corset':
      return {
        id: styleId,
        primaryHex,
        secondaryHex,
        skinToneHex,
        skinUndertoneHex,
        motif: 'lace',
        neckline: 'sweetheart',
        hasCorsetLacing: true,
        hasRuffleTrim: true,
        hasWaistSash: true,
      };

    // -----------------------------------------------------------------------
    // 4. VESTIDOS CAMPONESES
    // -----------------------------------------------------------------------
    case 'dress_campones_tavern_apron':
      return {
        id: styleId,
        primaryHex,
        secondaryHex,
        skinToneHex,
        skinUndertoneHex,
        motif: 'peasant',
        neckline: 'peasant_laced',
        hasCorsetLacing: true,
        hasApron: true,
        hasRuffleTrim: true,
      };
    case 'dress_campones_meadow_floral':
      return {
        id: styleId,
        primaryHex,
        secondaryHex,
        skinToneHex,
        skinUndertoneHex,
        motif: 'peasant',
        neckline: 'off_shoulder',
        hasCorsetLacing: true,
        hasFloralHem: true,
        hasRuffleTrim: true,
        hasWaistSash: true,
      };

    // -----------------------------------------------------------------------
    // 5. VESTIDOS DA NOBREZA
    // -----------------------------------------------------------------------
    case 'dress_nobreza_duchess_court':
      return {
        id: styleId,
        primaryHex,
        secondaryHex,
        skinToneHex,
        skinUndertoneHex,
        motif: 'velvet',
        neckline: 'square_noble',
        hasCorsetLacing: true,
        hasGoldTrim: true,
        hasSplitUnderskit: true,
        hasWaistSash: true,
        hasNecklaceGem: true,
      };
    case 'dress_nobreza_queen_regalia':
      return {
        id: styleId,
        primaryHex,
        secondaryHex,
        skinToneHex,
        skinUndertoneHex,
        motif: 'brocade',
        neckline: 'sweetheart',
        hasGoldTrim: true,
        hasRuffleTrim: true,
        hasSplitUnderskit: true,
        hasWaistSash: true,
        hasNecklaceGem: true,
      };

    // -----------------------------------------------------------------------
    // 6. ROUPAS FEMININAS RECRIADAS (BLUSAS / CORPETES)
    // -----------------------------------------------------------------------
    case 'medieval_princess_bodice':
      return {
        id: styleId,
        primaryHex,
        secondaryHex,
        skinToneHex,
        skinUndertoneHex,
        motif: 'brocade',
        neckline: 'sweetheart',
        hasCorsetLacing: true,
        hasGoldTrim: true,
        hasWaistSash: true,
        hasNecklaceGem: true,
      };
    case 'modern_fitted_blouse':
      return {
        id: styleId,
        primaryHex,
        secondaryHex,
        skinToneHex,
        skinUndertoneHex,
        motif: 'lace',
        neckline: 'off_shoulder',
        hasRuffleTrim: true,
        hasWaistSash: true,
      };
    case 'fem_peasant_chemise':
      return {
        id: styleId,
        primaryHex,
        secondaryHex,
        skinToneHex,
        skinUndertoneHex,
        motif: 'peasant',
        neckline: 'peasant_laced',
        hasCorsetLacing: true,
        hasRuffleTrim: true,
      };
    case 'fem_noble_velvet_bodice':
      return {
        id: styleId,
        primaryHex,
        secondaryHex,
        skinToneHex,
        skinUndertoneHex,
        motif: 'velvet',
        neckline: 'square_noble',
        hasGoldTrim: true,
        hasCorsetLacing: true,
        hasNecklaceGem: true,
      };
    default:
      return null;
  }
}

/**
 * Generates a 32x32 front bodice pixel-art texture showing real skin décolleté,
 * neckline rim shadows, corset lacing, gold/lace trim, and waist sash.
 */
function createBodiceFaceTexture(
  spec: PixelOutfitSpec,
  face: 'front' | 'back' | 'side' | 'top'
): THREE.CanvasTexture {
  const key = `px_bodice_${face}_${spec.id}_${spec.primaryHex}_${spec.secondaryHex}_${spec.skinToneHex}_${spec.skinUndertoneHex}`;
  const existing = pixelTexCache.get(key);
  if (existing) return existing;

  const S = 32;
  const [canvas, ctx] = makeCanvas(S);
  if (!ctx) return new THREE.CanvasTexture(canvas);

  drawPixelFabricBase(ctx, S, spec.primaryHex, spec.secondaryHex, spec.motif);

  const skin = spec.skinToneHex;
  const skinShadow = mix(spec.skinToneHex, spec.skinUndertoneHex, 0.58);
  const skinDeep = shade(spec.skinUndertoneHex, 0.78);
  const skinLight = shade(spec.skinToneHex, 1.07);
  const fabricDark = shade(spec.primaryHex, 0.56);
  const trimCol = spec.secondaryHex;
  const trimLight = shade(trimCol, 1.2);
  const trimDark = shade(trimCol, 0.72);

  // Side pixel corset/rib shading
  if (face === 'front' || face === 'back') {
    for (let y = 0; y < S; y++) {
      ctx.fillStyle = fabricDark;
      ctx.fillRect(0, y, 2, 1);
      ctx.fillRect(S - 2, y, 2, 1);
      if (y % 2 === 0) {
        ctx.fillRect(2, y, 1, 1);
        ctx.fillRect(S - 3, y, 1, 1);
      }
    }
  }

  if (face === 'top') {
    // Bare skin across shoulder/neck top for decotado / off-shoulder / sweetheart / noble square necklines
    if (
      spec.neckline === 'off_shoulder' ||
      spec.neckline === 'corset_strapless' ||
      spec.neckline === 'sweetheart' ||
      spec.neckline === 'deep_v' ||
      spec.neckline === 'peasant_laced' ||
      spec.neckline === 'square_noble'
    ) {
      ctx.fillStyle = skin;
      ctx.fillRect(0, 0, S, S);
      // Neck collar shadow in center
      ctx.fillStyle = skinShadow;
      ctx.fillRect(10, 10, 12, 12);
      // Shoulder straps for sweetheart/deep_v/square_noble
      if (spec.neckline === 'sweetheart' || spec.neckline === 'deep_v' || spec.neckline === 'square_noble') {
        ctx.fillStyle = spec.primaryHex;
        ctx.fillRect(2, 0, 5, S);
        ctx.fillRect(S - 7, 0, 5, S);
        ctx.fillStyle = trimCol;
        ctx.fillRect(6, 0, 1, S);
        ctx.fillRect(S - 7, 0, 1, S);
      }
    }
  }

  if (face === 'side') {
    if (spec.neckline === 'off_shoulder' || spec.neckline === 'corset_strapless') {
      ctx.fillStyle = skin;
      ctx.fillRect(0, 0, S, 10);
      ctx.fillStyle = skinShadow;
      ctx.fillRect(0, 9, S, 1);
      ctx.fillStyle = trimCol;
      ctx.fillRect(0, 10, S, 2);
    }
  }

  if (face === 'front') {
    const cx = S / 2;

    // 1. Draw exposed skin neckline & décolleté!
    for (let y = 0; y < 18; y++) {
      for (let x = 0; x < S; x++) {
        const dx = Math.abs(x + 0.5 - cx);
        let isSkin = false;
        let isChemise = false;

        if (spec.neckline === 'sweetheart') {
          // Heart-shaped décolleté scoop + shoulder straps
          const arch = 11 - Math.abs(dx - 5.5) * 0.45;
          const centerDip = dx < 2.5 ? 12.5 : arch;
          if (y < centerDip && dx < 11) isSkin = true;
          if (y < 4 && dx > 12) isSkin = true;
        } else if (spec.neckline === 'deep_v') {
          // Dramatic plunging V neckline
          const vDepth = 16.5 - dx * 1.35;
          if (y < vDepth) isSkin = true;
          if (y < 3 && dx > 11) isSkin = true;
        } else if (spec.neckline === 'off_shoulder') {
          // Bare collarbones across full chest width down to y=9
          const wave = 8.5 + Math.cos((dx / 16) * Math.PI) * 2.2;
          if (y < wave) isSkin = true;
        } else if (spec.neckline === 'corset_strapless') {
          // Bare shoulders + sweetheart strapless line
          const strapY = 9.5 + (dx < 3 ? 2.5 : 0);
          if (y < strapY) isSkin = true;
        } else if (spec.neckline === 'square_noble') {
          // Regal square Renaissance décolleté
          if (y < 10 && dx < 9.5) isSkin = true;
        } else if (spec.neckline === 'peasant_laced') {
          // Bare upper chest + cream peasant chemise ruffle above corset
          if (y < 7 && dx < 10) isSkin = true;
          else if (y >= 7 && y < 12 && dx < 12) isChemise = true;
        }

        if (isSkin) {
          ctx.fillStyle = skin;
          ctx.fillRect(x, y, 1, 1);
          // Collarbone pixel highlights
          if (y === 3 && dx >= 3 && dx <= 11) {
            ctx.fillStyle = skinLight;
            ctx.fillRect(x, y, 1, 1);
          }
          if (y === 4 && dx >= 4 && dx <= 10) {
            ctx.fillStyle = skinShadow;
            ctx.fillRect(x, y, 1, 1);
          }
          // Subtle cleavage shadow at bottom center of neckline
          if (dx < 1.2 && y >= 7) {
            ctx.fillStyle = skinDeep;
            ctx.fillRect(x, y, 1, 1);
          }
        } else if (isChemise) {
          ctx.fillStyle = (x + y) % 2 === 0 ? '#fffbeb' : '#fef3c7';
          ctx.fillRect(x, y, 1, 1);
          if (y === 7) {
            ctx.fillStyle = '#d6c7b2';
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
    }

    // 2. Crisp pixel-art trim along the neckline border
    for (let x = 1; x < S - 1; x++) {
      const dx = Math.abs(x + 0.5 - cx);
      let edgeY = -1;
      if (spec.neckline === 'sweetheart' && dx < 11) {
        edgeY = Math.round(dx < 2.5 ? 12.5 : 11 - Math.abs(dx - 5.5) * 0.45);
      } else if (spec.neckline === 'deep_v' && dx < 12) {
        edgeY = Math.round(16.5 - dx * 1.35);
      } else if (spec.neckline === 'off_shoulder') {
        edgeY = Math.round(8.5 + Math.cos((dx / 16) * Math.PI) * 2.2);
      } else if (spec.neckline === 'corset_strapless') {
        edgeY = Math.round(9.5 + (dx < 3 ? 2.5 : 0));
      } else if (spec.neckline === 'square_noble' && dx <= 9.5) {
        edgeY = 10;
      } else if (spec.neckline === 'peasant_laced' && dx < 12) {
        edgeY = 12;
      }

      if (edgeY >= 1 && edgeY < S - 2) {
        ctx.fillStyle = trimCol;
        ctx.fillRect(x, edgeY, 1, spec.hasRuffleTrim && x % 2 === 0 ? 2 : 1);
        ctx.fillStyle = trimLight;
        if (x % 3 === 0) ctx.fillRect(x, edgeY, 1, 1);
        ctx.fillStyle = fabricDark;
        ctx.fillRect(x, edgeY + 2, 1, 1);
      }
    }

    // 3. Vertical corset boning & criss-cross pixel lacing
    if (spec.hasCorsetLacing) {
      // Boning lines
      for (let y = 13; y < 27; y++) {
        ctx.fillStyle = fabricDark;
        ctx.fillRect(9, y, 1, 1);
        ctx.fillRect(22, y, 1, 1);
      }
      // Center corset panel shadow
      ctx.fillStyle = shade(spec.primaryHex, 0.78);
      ctx.fillRect(13, 14, 6, 13);
      // Criss-cross pixel laces & eyelets
      for (let row = 0; row < 4; row++) {
        const ly = 15 + row * 3;
        ctx.fillStyle = trimDark;
        ctx.fillRect(12, ly, 1, 1);
        ctx.fillRect(19, ly, 1, 1);
        ctx.fillStyle = trimLight;
        ctx.fillRect(13, ly, 1, 1);
        ctx.fillRect(18, ly, 1, 1);
        ctx.fillRect(14, ly + 1, 1, 1);
        ctx.fillRect(17, ly + 1, 1, 1);
        ctx.fillRect(15, ly + 2, 2, 1);
      }
    }

    // 4. Optional jewel brooch / pendant at neckline center
    if (spec.hasNecklaceGem) {
      const gemY = spec.neckline === 'deep_v' ? 10 : 7;
      ctx.fillStyle = '#fde047';
      ctx.fillRect(15, gemY - 1, 2, 1);
      ctx.fillStyle = trimCol;
      ctx.fillRect(14, gemY, 4, 3);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(15, gemY + 1, 2, 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(15, gemY + 1, 1, 1);
    }

    // 5. Waist sash / V-waist princess point
    if (spec.hasWaistSash) {
      for (let x = 0; x < S; x++) {
        const dx = Math.abs(x + 0.5 - cx);
        const sashTop = Math.round(26 + (spec.hasGoldTrim ? Math.max(0, 3 - dx * 0.25) : 0));
        ctx.fillStyle = trimCol;
        ctx.fillRect(x, sashTop, 1, S - sashTop);
        ctx.fillStyle = trimDark;
        ctx.fillRect(x, sashTop, 1, 1);
      }
      ctx.fillStyle = trimLight;
      ctx.fillRect(14, 28, 4, 2);
    }
  }

  if (face === 'back') {
    // Open back cut or corset back lacing
    if (spec.neckline === 'deep_v' || spec.neckline === 'off_shoulder' || spec.neckline === 'corset_strapless') {
      for (let y = 0; y < 12; y++) {
        const halfW = Math.max(0, 8 - y * 0.65);
        ctx.fillStyle = skin;
        ctx.fillRect(Math.round(16 - halfW), y, Math.round(halfW * 2), 1);
      }
    }
    if (spec.hasCorsetLacing) {
      for (let row = 0; row < 5; row++) {
        const ly = 11 + row * 3;
        ctx.fillStyle = trimLight;
        ctx.fillRect(14, ly, 4, 1);
        ctx.fillRect(15, ly + 1, 2, 1);
      }
    }
    if (spec.hasWaistSash) {
      ctx.fillStyle = trimCol;
      ctx.fillRect(0, 27, S, 5);
    }
  }

  return registerTex(key, canvas);
}

export function getPixelArtBodiceMaterials(
  styleId: string,
  primaryHex: string,
  secondaryHex: string,
  skinToneHex: string,
  skinUndertoneHex: string
): THREE.MeshStandardMaterial[] | null {
  const spec = resolveFeminineOutfitSpec(styleId, primaryHex, secondaryHex, skinToneHex, skinUndertoneHex);
  if (!spec) return null;

  const matKey = `bodice_mats_${spec.id}_${primaryHex}_${secondaryHex}_${skinToneHex}_${skinUndertoneHex}`;
  const cached = pixelMatArrayCache.get(matKey);
  if (cached) return cached;

  const sideTex = createBodiceFaceTexture(spec, 'side');
  const topTex = createBodiceFaceTexture(spec, 'top');
  const frontTex = createBodiceFaceTexture(spec, 'front');
  const backTex = createBodiceFaceTexture(spec, 'back');

  const rough = spec.motif === 'silk' || spec.motif === 'starlight' ? 0.45 : spec.motif === 'velvet' ? 0.88 : 0.72;
  const metal = spec.hasGoldTrim ? 0.14 : 0.04;

  const makeMat = (map: THREE.Texture) =>
    new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: metal });

  // Three.js BoxGeometry groups order: [+X, -X, +Y, -Y, +Z (front), -Z (back)]
  const mats = [
    makeMat(sideTex),
    makeMat(sideTex),
    makeMat(topTex),
    makeMat(sideTex),
    makeMat(frontTex),
    makeMat(backTex),
  ];

  if (pixelMatArrayCache.size >= MAX_MAT_ARRAY_CACHE) {
    const oldest = pixelMatArrayCache.keys().next().value;
    if (oldest) {
      pixelMatArrayCache.get(oldest)?.forEach((m) => m.dispose());
      pixelMatArrayCache.delete(oldest);
    }
  }
  pixelMatArrayCache.set(matKey, mats);
  return mats;
}

/**
 * Generates crisp 32x32 pixel-art texture for the 3D breast mounds,
 * showing upper exposed skin décolleté + scalloped lace/gold trim on low-cut dresses!
 */
export function getPixelArtBustTexture(
  styleId: string,
  primaryHex: string,
  secondaryHex: string,
  skinToneHex: string,
  skinUndertoneHex: string
): THREE.CanvasTexture | null {
  const spec = resolveFeminineOutfitSpec(styleId, primaryHex, secondaryHex, skinToneHex, skinUndertoneHex);
  if (!spec) return null;

  const key = `px_bust_${spec.id}_${primaryHex}_${secondaryHex}_${skinToneHex}_${skinUndertoneHex}`;
  const cached = pixelTexCache.get(key);
  if (cached) return cached;

  const S = 32;
  const [canvas, ctx] = makeCanvas(S);
  if (!ctx) return new THREE.CanvasTexture(canvas);

  drawPixelFabricBase(ctx, S, spec.primaryHex, spec.secondaryHex, spec.motif);

  const isLowCut =
    spec.neckline === 'sweetheart' ||
    spec.neckline === 'deep_v' ||
    spec.neckline === 'off_shoulder' ||
    spec.neckline === 'corset_strapless' ||
    spec.neckline === 'square_noble' ||
    spec.neckline === 'peasant_laced';

  if (isLowCut) {
    const skin = spec.skinToneHex;
    const skinHighlight = shade(spec.skinToneHex, 1.09);
    const skinShadow = mix(spec.skinToneHex, spec.skinUndertoneHex, 0.55);

    const cutDepth =
      spec.neckline === 'deep_v'
        ? 14
        : spec.neckline === 'sweetheart' || spec.neckline === 'corset_strapless'
          ? 12
          : spec.neckline === 'off_shoulder'
            ? 10
            : 9;

    for (let y = 0; y < cutDepth; y++) {
      for (let x = 0; x < S; x++) {
        ctx.fillStyle = y < cutDepth - 3 && x > 6 && x < 26 ? skinHighlight : skin;
        if (y === cutDepth - 1) ctx.fillStyle = skinShadow;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    // Trim edge right along the bust line
    ctx.fillStyle = spec.secondaryHex;
    for (let x = 0; x < S; x++) {
      const scallop = spec.hasRuffleTrim && x % 2 === 0 ? 2 : 1;
      ctx.fillRect(x, cutDepth, 1, scallop);
    }
    ctx.fillStyle = shade(spec.primaryHex, 0.65);
    ctx.fillRect(0, cutDepth + 2, S, 1);
  } else {
    // Covered bust pixel shading highlight
    ctx.fillStyle = shade(spec.primaryHex, 1.18);
    ctx.fillRect(6, 6, 18, 8);
    ctx.fillStyle = shade(spec.primaryHex, 0.72);
    ctx.fillRect(0, 26, S, 6);
  }

  // Under-cup subtle contour shadow
  ctx.fillStyle = shade(spec.primaryHex, 0.68);
  ctx.fillRect(0, S - 3, S, 3);

  return registerTex(key, canvas);
}

/**
 * Generates crisp 64x64 pixel-art skirt / dress panel texture with vertical pleats,
 * scalloped lace hem, gold filigree, peasant floral border, or apron overlay.
 */
export function getPixelArtSkirtTexture(
  styleId: string,
  primaryHex: string,
  secondaryHex: string,
  variant: 'main' | 'underskirt' | 'apron' | 'ruffle' = 'main'
): THREE.CanvasTexture {
  const key = `px_skirt_${variant}_${styleId}_${primaryHex}_${secondaryHex}`;
  const cached = pixelTexCache.get(key);
  if (cached) return cached;

  const S = 64;
  const [canvas, ctx] = makeCanvas(S);
  if (!ctx) return new THREE.CanvasTexture(canvas);

  const isStarlight = styleId.includes('starlight') || styleId.includes('princess');
  const isBrocade = styleId.includes('imperial') || styleId.includes('baroque') || styleId.includes('queen') || styleId.includes('duchess');
  const isPeasant = styleId.includes('campones');
  const isLace = styleId.includes('vaidoso') || styleId.includes('ruffle') || styleId.includes('doll') || styleId.includes('midi');

  const baseColor =
    variant === 'underskirt' || variant === 'ruffle'
      ? secondaryHex
      : variant === 'apron'
        ? '#fefce8'
        : primaryHex;
  const accentColor =
    variant === 'underskirt' || variant === 'ruffle'
      ? primaryHex
      : variant === 'apron'
        ? secondaryHex
        : secondaryHex;

  if (variant === 'apron') {
    drawPixelFabricBase(ctx, S, '#fef9c3', '#e7e5e4', 'peasant');
    // Pixel-art embroidered pocket & lace hem on peasant apron
    ctx.fillStyle = '#e7e5e4';
    ctx.fillRect(18, 22, 28, 18);
    ctx.fillStyle = accentColor;
    ctx.fillRect(18, 22, 28, 2);
    ctx.fillStyle = '#ca8a04';
    ctx.fillRect(17, 22, 1, 18);
    ctx.fillRect(46, 22, 1, 18);
    ctx.fillRect(17, 40, 30, 1);
    // Scalloped apron hem
    for (let x = 0; x < S; x++) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, S - 4 + (x % 4 < 2 ? 0 : 1), 1, 3);
    }
    return registerTex(key, canvas);
  }

  drawPixelFabricBase(
    ctx,
    S,
    baseColor,
    accentColor,
    isStarlight ? 'starlight' : isBrocade ? 'brocade' : isPeasant ? 'peasant' : isLace ? 'lace' : 'silk'
  );

  // Vertical crisp pixel-art pleat folds across the skirt
  const foldDark = shade(baseColor, 0.65);
  const foldMid = shade(baseColor, 0.80);
  const foldLight = shade(baseColor, 1.22);
  for (let x = 0; x < S; x++) {
    const phase = x % 8;
    if (phase === 0) {
      ctx.fillStyle = foldDark;
      ctx.fillRect(x, 0, 1, S - 8);
    } else if (phase === 1) {
      ctx.fillStyle = foldMid;
      ctx.fillRect(x, 0, 1, S - 8);
    } else if (phase === 4) {
      for (let y = 4; y < S - 10; y += 2) {
        ctx.fillStyle = foldLight;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // Top waist gather shadow
  ctx.fillStyle = shade(baseColor, 0.62);
  ctx.fillRect(0, 0, S, 3);

  // Ornate pixel-art hem border (Gold filigree / Lace scallops / Floral meadow)
  const trimLight = shade(accentColor, 1.22);
  const trimDark = shade(accentColor, 0.72);

  if (isBrocade || variant === 'underskirt') {
    // Rich gold/accent filigree pixel border at bottom 12px
    ctx.fillStyle = trimDark;
    ctx.fillRect(0, S - 12, S, 1);
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, S - 11, S, 3);
    for (let x = 0; x < S; x++) {
      if (x % 6 === 3) {
        ctx.fillStyle = trimLight;
        ctx.fillRect(x, S - 14, 2, 2);
        ctx.fillRect(x - 1, S - 10, 4, 2);
      }
      if (x % 8 === 0) {
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(x + 2, S - 7, 2, 2);
      }
    }
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, S - 4, S, 4);
  } else if (isPeasant) {
    // Pixel-art wildflowers + rustic embroidered ribbon hem
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, S - 8, S, 2);
    ctx.fillRect(0, S - 3, S, 2);
    for (let x = 3; x < S - 3; x += 8) {
      // Green leaves
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(x - 1, S - 10, 4, 1);
      // Tiny pixel flower petals
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(x, S - 12, 2, 2);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(x + 1, S - 11, 1, 1);
    }
  } else if (isStarlight) {
    // Sparkling stardust gradient hem
    for (let y = S - 16; y < S; y++) {
      for (let x = 0; x < S; x++) {
        if (y >= S - 3) {
          ctx.fillStyle = accentColor;
          ctx.fillRect(x, y, 1, 1);
        } else if ((x * 11 + y * 23) % 13 === 0) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x, y, 1, 1);
        } else if ((x * 5 + y * 17) % 11 === 0) {
          ctx.fillStyle = accentColor;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  } else {
    // Crisp scalloped lace pixel hem
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, S - 7, S, 4);
    for (let x = 0; x < S; x++) {
      if (x % 4 === 1 || x % 4 === 2) {
        ctx.fillStyle = trimLight;
        ctx.fillRect(x, S - 3, 1, 3);
        ctx.fillStyle = '#ffffff';
        if (x % 4 === 1) ctx.fillRect(x, S - 6, 1, 1);
      } else {
        ctx.fillStyle = foldDark;
        ctx.fillRect(x, S - 3, 1, 3);
      }
    }
  }

  return registerTex(key, canvas);
}

/**
 * Generates crisp 32x32 pixel-art shoe texture (heels, boots, or ribbon ballet flats).
 */
export function getPixelArtShoeTexture(
  shoeStyle: string,
  shoeColorHex: string,
  shoeSoleHex: string
): THREE.CanvasTexture | null {
  if (
    shoeStyle !== 'heeled_ankle_boots' &&
    shoeStyle !== 'ballet_flats' &&
    shoeStyle !== 'princess_glass_heels'
  ) {
    return null;
  }
  const key = `px_shoe_${shoeStyle}_${shoeColorHex}_${shoeSoleHex}`;
  const cached = pixelTexCache.get(key);
  if (cached) return cached;

  const S = 32;
  const [canvas, ctx] = makeCanvas(S);
  if (!ctx) return new THREE.CanvasTexture(canvas);

  ctx.fillStyle = shoeColorHex;
  ctx.fillRect(0, 0, S, S);

  const highlight = shade(shoeColorHex, 1.25);
  const dark = shade(shoeColorHex, 0.68);

  // Pixel shading & glossy highlights
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      if ((x + y) % 5 === 0) {
        ctx.fillStyle = dark;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  ctx.fillStyle = highlight;
  ctx.fillRect(4, 6, 12, 3);
  ctx.fillRect(6, 9, 8, 2);

  if (shoeStyle === 'heeled_ankle_boots') {
    // Pixel ankle strap + gold buckle
    ctx.fillStyle = dark;
    ctx.fillRect(0, 8, S, 4);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(12, 7, 8, 6);
    ctx.fillStyle = shoeColorHex;
    ctx.fillRect(14, 9, 4, 2);
  } else if (shoeStyle === 'princess_glass_heels') {
    // Sparkling pixel gem trim
    ctx.fillStyle = shoeSoleHex;
    ctx.fillRect(0, 26, S, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(14, 10, 4, 4);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(13, 11, 6, 2);
  } else {
    // Ribbon tie lines on ballet flats
    ctx.fillStyle = shoeSoleHex;
    ctx.fillRect(0, 0, S, 3);
    ctx.fillRect(13, 4, 6, 4);
  }

  return registerTex(key, canvas);
}
