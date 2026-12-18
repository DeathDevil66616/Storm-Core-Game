import * as THREE from 'three';

/**
 * MedievalCartoonClothes
 * High-craft 128x128 hand-drawn Cartoon Canvas 2D texture & PBR material engine
 * exclusively for 100% medieval masculine outfits (tunics, doublets, gambesons,
 * chainmail hauberks, plate cuirasses, royal/ranger mantles, breeches, greaves,
 * riding boots & steel sabatons).
 *
 * Uses smooth anti-aliased Cartoon ink contours (#1b120b), cel-shaded highlight/shadow
 * bands, SRGBColorSpace, mipmapped Linear filtering, and 8x anisotropic filtering.
 */

export type MedievalTopId =
  | 'med_squire_doublet'
  | 'med_noble_velvet_tunic'
  | 'med_knight_plate_cuirass'
  | 'med_chainmail_hauberk'
  | 'med_ranger_gambeson'
  | 'med_peasant_linen_tunic'
  | 'med_blacksmith_jerkin'
  | 'med_viking_fur_tunic'
  | 'med_alchemist_robe_top'
  | 'med_templar_tabard';

export type MedievalCoatId =
  | 'med_coat_royal_ermine'
  | 'med_coat_nordic_fur'
  | 'med_coat_paladin_pauldrons'
  | 'med_coat_brigandine_long'
  | 'med_coat_ranger_cloak';

export type MedievalBottomId =
  | 'med_hose_trousers'
  | 'med_leather_breeches'
  | 'med_noble_slashed_hose'
  | 'med_knight_greaves'
  | 'med_quilted_chausses';

export type MedievalShoeId =
  | 'med_boots_riding'
  | 'med_boots_peasant'
  | 'med_boots_nordic_fur'
  | 'med_boots_steel_sabatons'
  | 'med_boots_noble_buckled';

const MEDIEVAL_TOP_SET = new Set<string>([
  'med_squire_doublet',
  'med_noble_velvet_tunic',
  'med_knight_plate_cuirass',
  'med_chainmail_hauberk',
  'med_ranger_gambeson',
  'med_peasant_linen_tunic',
  'med_blacksmith_jerkin',
  'med_viking_fur_tunic',
  'med_alchemist_robe_top',
  'med_templar_tabard',
]);

const MEDIEVAL_COAT_SET = new Set<string>([
  'med_coat_royal_ermine',
  'med_coat_nordic_fur',
  'med_coat_paladin_pauldrons',
  'med_coat_brigandine_long',
  'med_coat_ranger_cloak',
]);

const MEDIEVAL_BOTTOM_SET = new Set<string>([
  'med_hose_trousers',
  'med_leather_breeches',
  'med_noble_slashed_hose',
  'med_knight_greaves',
  'med_quilted_chausses',
]);

const MEDIEVAL_SHOE_SET = new Set<string>([
  'med_boots_riding',
  'med_boots_peasant',
  'med_boots_nordic_fur',
  'med_boots_steel_sabatons',
  'med_boots_noble_buckled',
]);

export function isMedievalMaleTop(id?: string): id is MedievalTopId {
  return !!id && MEDIEVAL_TOP_SET.has(id);
}

export function isMedievalMaleCoat(id?: string): id is MedievalCoatId {
  return !!id && MEDIEVAL_COAT_SET.has(id);
}

export function isMedievalMaleBottom(id?: string): id is MedievalBottomId {
  return !!id && MEDIEVAL_BOTTOM_SET.has(id);
}

export function isMedievalMaleShoe(id?: string): id is MedievalShoeId {
  return !!id && MEDIEVAL_SHOE_SET.has(id);
}

const INK = '#1a110b';
const texCache = new Map<string, THREE.CanvasTexture>();
const matArrayCache = new Map<string, THREE.MeshStandardMaterial[]>();
const MAX_TEX_CACHE = 420;
const MAX_MAT_CACHE = 160;

function parseHex(hex: string): [number, number, number] {
  const clean = (hex || '#475569').replace('#', '').trim();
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
  return `rgb(${Math.round(r1 * (1 - t) + r2 * t)},${Math.round(g1 * (1 - t) + g2 * t)},${Math.round(
    b1 * (1 - t) + b2 * t
  )})`;
}

function makeCanvas(size = 128): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  if (typeof document === 'undefined') {
    const empty = { width: size, height: size } as unknown as HTMLCanvasElement;
    return [empty, null];
  }
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d', { alpha: false });
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }
  return [c, ctx];
}

function registerCartoonTex(key: string, canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;

  if (texCache.size >= MAX_TEX_CACHE) {
    const oldestKey = texCache.keys().next().value;
    if (oldestKey) {
      texCache.get(oldestKey)?.dispose();
      texCache.delete(oldestKey);
    }
  }
  texCache.set(key, tex);
  return tex;
}

function cacheMatArray(key: string, mats: THREE.MeshStandardMaterial[]): THREE.MeshStandardMaterial[] {
  if (matArrayCache.size >= MAX_MAT_CACHE) {
    const oldest = matArrayCache.keys().next().value;
    if (oldest) {
      matArrayCache.get(oldest)?.forEach((m) => m.dispose());
      matArrayCache.delete(oldest);
    }
  }
  matArrayCache.set(key, mats);
  return mats;
}

export function disposeMedievalCartoonClothesCaches() {
  texCache.forEach((t) => t.dispose());
  texCache.clear();
  matArrayCache.forEach((arr) => arr.forEach((m) => m.dispose()));
  matArrayCache.clear();
}

// ============================================================================
// CARTOON DRAWING PRIMITIVES (128x128 Vector Shading & Medieval Detailing)
// ============================================================================

function fillCartoonSurface(
  ctx: CanvasRenderingContext2D,
  S: number,
  baseHex: string,
  material: 'cloth' | 'velvet' | 'leather' | 'metal' | 'chainmail' | 'linen'
) {
  const light = shade(baseHex, 1.24);
  const mid = baseHex;
  const dark = shade(baseHex, 0.72);
  const coreShadow = shade(baseHex, 0.52);

  const grad = ctx.createLinearGradient(0, 0, S, S);
  grad.addColorStop(0, light);
  grad.addColorStop(0.28, mid);
  grad.addColorStop(0.76, mid);
  grad.addColorStop(1, dark);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  if (material === 'metal') {
    // Diagonal comic/cartoon metallic luster bands
    ctx.save();
    ctx.fillStyle = shade(baseHex, 1.48);
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    ctx.moveTo(S * 0.08, 0);
    ctx.lineTo(S * 0.24, 0);
    ctx.lineTo(S * 0.05, S);
    ctx.lineTo(0, S);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.moveTo(S * 0.28, 0);
    ctx.lineTo(S * 0.34, 0);
    ctx.lineTo(S * 0.14, S);
    ctx.lineTo(S * 0.09, S);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (material === 'velvet') {
    // Soft plush vertical sheen bands
    ctx.save();
    ctx.fillStyle = light;
    ctx.globalAlpha = 0.2;
    for (let i = 0; i < 4; i++) {
      const bx = S * (0.14 + i * 0.23);
      ctx.fillRect(bx, 0, S * 0.06, S);
    }
    ctx.restore();
  } else if (material === 'linen') {
    // Subtle hand-woven medieval crosshatch slubs
    ctx.save();
    ctx.strokeStyle = dark;
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = 1;
    for (let y = 6; y < S; y += 8) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y);
      ctx.stroke();
    }
    for (let x = 6; x < S; x += 10) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, S);
      ctx.stroke();
    }
    ctx.restore();
  } else if (material === 'leather') {
    // Warm cel highlight streak + subtle hide grain arcs
    ctx.save();
    ctx.strokeStyle = coreShadow;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 6; i++) {
      const y = S * (0.12 + i * 0.15);
      ctx.beginPath();
      ctx.moveTo(S * 0.08, y);
      ctx.quadraticCurveTo(S * 0.45, y + 4, S * 0.88, y - 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Cartoon edge rim shadows on sides for crisp 3D volume
  ctx.fillStyle = 'rgba(20, 10, 4, 0.18)';
  ctx.fillRect(0, 0, S * 0.06, S);
  ctx.fillRect(S * 0.92, 0, S * 0.08, S);

  // Subtle ink outline frame along outer edges
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.strokeRect(1, 1, S - 2, S - 2);
}

function drawChainmailOverlay(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  w: number,
  h: number,
  steelHex: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();

  const dark = shade(steelHex, 0.48);
  const mid = steelHex;
  const spec = shade(steelHex, 1.48);

  ctx.fillStyle = shade(steelHex, 0.62);
  ctx.fillRect(x0, y0, w, h);

  const stepX = 11;
  const stepY = 8;
  for (let row = -1; row <= Math.ceil(h / stepY) + 1; row++) {
    const cy = y0 + row * stepY;
    const offX = row % 2 === 0 ? 0 : stepX * 0.5;
    for (let col = -1; col <= Math.ceil(w / stepX) + 1; col++) {
      const cx = x0 + col * stepX + offX;
      // Dark shadow ring
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(cx, cy + 0.8, 4.4, 0, Math.PI * 2);
      ctx.stroke();

      // Steel ring
      ctx.strokeStyle = mid;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
      ctx.stroke();

      // Top-left specular arc
      ctx.strokeStyle = spec;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, 4.0, Math.PI * 1.05, Math.PI * 1.78);
      ctx.stroke();

      // Inner dark shadow crescent
      ctx.strokeStyle = dark;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, 2.9, 0.2, Math.PI * 0.9);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawDiamondQuilting(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  w: number,
  h: number,
  baseHex: string,
  stitchHex: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();

  const cell = 22;
  const shadow = shade(baseHex, 0.65);
  const highlight = shade(baseHex, 1.22);

  // Diagonal puff shading + stitched seams
  for (let d = -h; d < w + h; d += cell) {
    // Puff shadow border
    ctx.strokeStyle = shadow;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(x0 + d, y0);
    ctx.lineTo(x0 + d - h, y0 + h);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x0 + d, y0);
    ctx.lineTo(x0 + d + h, y0 + h);
    ctx.stroke();

    // Inner bright pillow edge
    ctx.strokeStyle = highlight;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x0 + d + 2, y0);
    ctx.lineTo(x0 + d - h + 2, y0 + h);
    ctx.stroke();

    // Dashed hand stitching
    ctx.strokeStyle = stitchHex;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x0 + d, y0);
    ctx.lineTo(x0 + d - h, y0 + h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x0 + d, y0);
    ctx.lineTo(x0 + d + h, y0 + h);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Tuft dimple rivets at intersections
  for (let y = y0 + cell * 0.5; y < y0 + h; y += cell * 0.5) {
    const rowIdx = Math.round((y - y0) / (cell * 0.5));
    const offset = rowIdx % 2 === 0 ? 0 : cell * 0.5;
    for (let x = x0 + offset; x < x0 + w; x += cell) {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(x, y, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = stitchHex;
      ctx.beginPath();
      ctx.arc(x - 0.5, y - 0.5, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawClothFolds(ctx: CanvasRenderingContext2D, S: number, baseHex: string) {
  ctx.save();
  ctx.strokeStyle = shade(baseHex, 0.58);
  ctx.lineWidth = 2.4;
  // Soft V/drape folds across chest and waist
  const folds = [
    [S * 0.18, S * 0.25, S * 0.34, S * 0.42],
    [S * 0.82, S * 0.26, S * 0.65, S * 0.44],
    [S * 0.22, S * 0.58, S * 0.46, S * 0.66],
    [S * 0.78, S * 0.56, S * 0.58, S * 0.65],
  ];
  for (const [x1, y1, x2, y2] of folds) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) * 0.5, y2 + 4, x2, y2);
    ctx.stroke();

    ctx.strokeStyle = shade(baseHex, 1.25);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x1, y1 - 2.2);
    ctx.quadraticCurveTo((x1 + x2) * 0.5, y2 + 1.8, x2, y2 - 2.2);
    ctx.stroke();
    ctx.strokeStyle = shade(baseHex, 0.58);
    ctx.lineWidth = 2.4;
  }
  ctx.restore();
}

function drawCartoonBelt(
  ctx: CanvasRenderingContext2D,
  S: number,
  beltY: number,
  beltH: number,
  beltHex: string,
  buckleHex: string,
  isFront: boolean
) {
  const darkBelt = shade(beltHex, 0.58);
  const lightBelt = shade(beltHex, 1.28);

  // Drop shadow under belt
  ctx.fillStyle = 'rgba(15, 8, 3, 0.36)';
  ctx.fillRect(0, beltY + beltH, S, 5);

  // Belt strap body
  const bGrad = ctx.createLinearGradient(0, beltY, 0, beltY + beltH);
  bGrad.addColorStop(0, lightBelt);
  bGrad.addColorStop(0.35, beltHex);
  bGrad.addColorStop(1, darkBelt);
  ctx.fillStyle = bGrad;
  ctx.fillRect(0, beltY, S, beltH);

  // Crisp ink edges
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, beltY);
  ctx.lineTo(S, beltY);
  ctx.moveTo(0, beltY + beltH);
  ctx.lineTo(S, beltY + beltH);
  ctx.stroke();

  // Saddle stitching
  ctx.save();
  ctx.strokeStyle = shade(beltHex, 1.55);
  ctx.lineWidth = 1.1;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(2, beltY + 3.2);
  ctx.lineTo(S - 2, beltY + 3.2);
  ctx.moveTo(2, beltY + beltH - 3.2);
  ctx.lineTo(S - 2, beltY + beltH - 3.2);
  ctx.stroke();
  ctx.restore();

  if (isFront) {
    // Hanging strap end
    const tongueX = S * 0.54;
    ctx.fillStyle = darkBelt;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(tongueX, beltY + beltH - 1);
    ctx.lineTo(tongueX + 12, beltY + beltH - 1);
    ctx.lineTo(tongueX + 12, beltY + beltH + 14);
    ctx.lineTo(tongueX + 6, beltY + beltH + 20);
    ctx.lineTo(tongueX, beltY + beltH + 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Forged metallic buckle
    const bw = 22;
    const bh = beltH + 6;
    const bx = (S - bw) * 0.5;
    const by = beltY - 3;

    ctx.fillStyle = 'rgba(15,8,3,0.4)';
    ctx.fillRect(bx + 2, by + 2, bw, bh);

    ctx.fillStyle = buckleHex;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 4);
    ctx.fill();
    ctx.stroke();

    // Inner buckle cutout
    ctx.fillStyle = darkBelt;
    ctx.beginPath();
    ctx.roundRect(bx + 5, by + 4.5, bw - 10, bh - 9, 2);
    ctx.fill();
    ctx.stroke();

    // Buckle prong + specular glint
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(bx + 5, by + bh * 0.5);
    ctx.lineTo(bx + bw * 0.58, by + bh * 0.5);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bx + 3, by + 2, 7, 2.2);
  }
}

function drawNeckCutout(
  ctx: CanvasRenderingContext2D,
  S: number,
  skinTone: string,
  skinUndertone: string,
  collarHex: string,
  laced: boolean,
  laceHex: string
) {
  const cx = S * 0.5;
  const topW = S * 0.28;
  const depth = S * 0.22;

  // Exposed chest/neck skin inside V-neck
  const skGrad = ctx.createLinearGradient(cx, 0, cx, depth);
  skGrad.addColorStop(0, shade(skinUndertone, 0.88));
  skGrad.addColorStop(0.5, skinTone);
  skGrad.addColorStop(1, skinUndertone);
  ctx.fillStyle = skGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx - topW * 0.5, 0);
  ctx.lineTo(cx + topW * 0.5, 0);
  ctx.quadraticCurveTo(cx + topW * 0.25, depth * 0.65, cx, depth);
  ctx.quadraticCurveTo(cx - topW * 0.25, depth * 0.65, cx - topW * 0.5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Rolled collar lapel flaps framing V-neck
  ctx.fillStyle = collarHex;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  // Left flap
  ctx.beginPath();
  ctx.moveTo(cx - topW * 0.52, 0);
  ctx.lineTo(cx - topW * 0.82, 0);
  ctx.quadraticCurveTo(cx - topW * 0.45, depth * 0.72, cx, depth + 5);
  ctx.quadraticCurveTo(cx - topW * 0.26, depth * 0.58, cx - topW * 0.52, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Right flap
  ctx.beginPath();
  ctx.moveTo(cx + topW * 0.52, 0);
  ctx.lineTo(cx + topW * 0.82, 0);
  ctx.quadraticCurveTo(cx + topW * 0.45, depth * 0.72, cx, depth + 5);
  ctx.quadraticCurveTo(cx + topW * 0.26, depth * 0.58, cx + topW * 0.52, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (laced) {
    // Criss-cross leather lacing & brass eyelets
    ctx.strokeStyle = laceHex;
    ctx.lineWidth = 2.2;
    const rows = [S * 0.055, S * 0.11, S * 0.165];
    for (let i = 0; i < rows.length - 1; i++) {
      const yA = rows[i];
      const yB = rows[i + 1];
      const wA = topW * (0.34 - i * 0.09);
      const wB = topW * (0.34 - (i + 1) * 0.09);
      ctx.beginPath();
      ctx.moveTo(cx - wA, yA);
      ctx.lineTo(cx + wB, yB);
      ctx.moveTo(cx + wA, yA);
      ctx.lineTo(cx - wB, yB);
      ctx.stroke();
    }
    rows.forEach((ry, i) => {
      const w = topW * (0.34 - i * 0.09);
      [cx - w, cx + w].forEach((ex) => {
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(ex, ry, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(ex, ry, 1.3, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  }
}

function drawHeraldicCrest(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  shieldHex: string,
  trimHex: string,
  emblem: 'fleur' | 'cross' | 'moon' | 'crown' | 'runes'
) {
  ctx.save();
  if (emblem === 'cross') {
    // Bold Crusader Cross Pattee
    ctx.fillStyle = trimHex;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    const arm = size * 0.55;
    const flare = size * 0.24;
    const neck = size * 0.14;
    ctx.beginPath();
    ctx.moveTo(cx - flare, cy - arm);
    ctx.lineTo(cx + flare, cy - arm);
    ctx.lineTo(cx + neck, cy - neck);
    ctx.lineTo(cx + arm, cy - flare);
    ctx.lineTo(cx + arm, cy + flare);
    ctx.lineTo(cx + neck, cy + neck);
    ctx.lineTo(cx + flare, cy + arm);
    ctx.lineTo(cx - flare, cy + arm);
    ctx.lineTo(cx - neck, cy + neck);
    ctx.lineTo(cx - arm, cy + flare);
    ctx.lineTo(cx - arm, cy - flare);
    ctx.lineTo(cx - neck, cy - neck);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (emblem === 'moon') {
    // Alchemist golden crescent moon & star
    ctx.fillStyle = trimHex;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = shieldHex;
    ctx.beginPath();
    ctx.arc(cx + size * 0.16, cy - size * 0.08, size * 0.34, 0, Math.PI * 2);
    ctx.fill();

    // Small 4-point star
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    const sx = cx + size * 0.18;
    const sy = cy - size * 0.05;
    const r = size * 0.18;
    ctx.moveTo(sx, sy - r);
    ctx.lineTo(sx + r * 0.3, sy - r * 0.3);
    ctx.lineTo(sx + r, sy);
    ctx.lineTo(sx + r * 0.3, sy + r * 0.3);
    ctx.lineTo(sx, sy + r);
    ctx.lineTo(sx - r * 0.3, sy + r * 0.3);
    ctx.lineTo(sx - r, sy);
    ctx.lineTo(sx - r * 0.3, sy - r * 0.3);
    ctx.closePath();
    ctx.fill();
  } else if (emblem === 'crown') {
    // Royal shield + golden crown
    ctx.fillStyle = shieldHex;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.42, cy - size * 0.42);
    ctx.lineTo(cx + size * 0.42, cy - size * 0.42);
    ctx.lineTo(cx + size * 0.42, cy + size * 0.05);
    ctx.quadraticCurveTo(cx, cy + size * 0.52, cx, cy + size * 0.52);
    ctx.quadraticCurveTo(cx, cy + size * 0.52, cx - size * 0.42, cy + size * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = trimHex;
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.26, cy + size * 0.12);
    ctx.lineTo(cx - size * 0.28, cy - size * 0.16);
    ctx.lineTo(cx - size * 0.1, cy - size * 0.02);
    ctx.lineTo(cx, cy - size * 0.24);
    ctx.lineTo(cx + size * 0.1, cy - size * 0.02);
    ctx.lineTo(cx + size * 0.28, cy - size * 0.16);
    ctx.lineTo(cx + size * 0.26, cy + size * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (emblem === 'runes') {
    // Nordic knotwork shield boss
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.38, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = trimHex;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.38, 0, Math.PI * 2);
    ctx.stroke();

    // Inner rune cross
    ctx.beginPath();
    ctx.moveTo(cx, cy - size * 0.34);
    ctx.lineTo(cx, cy + size * 0.34);
    ctx.moveTo(cx - size * 0.22, cy - size * 0.14);
    ctx.lineTo(cx + size * 0.22, cy + size * 0.14);
    ctx.moveTo(cx + size * 0.22, cy - size * 0.14);
    ctx.lineTo(cx - size * 0.22, cy + size * 0.14);
    ctx.stroke();
  } else {
    // Fleur-de-lis crest
    ctx.fillStyle = trimHex;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - size * 0.42);
    ctx.quadraticCurveTo(cx + size * 0.18, cy - size * 0.1, cx, cy + size * 0.22);
    ctx.quadraticCurveTo(cx - size * 0.18, cy - size * 0.1, cx, cy - size * 0.42);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx - size * 0.18, cy + size * 0.02, size * 0.14, 0, Math.PI * 2);
    ctx.arc(cx + size * 0.18, cy + size * 0.02, size * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawFurTufts(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  w: number,
  h: number,
  furHex: string,
  ermineSpots = false
) {
  ctx.save();
  const base = furHex;
  const light = shade(furHex, 1.2);
  const dark = shade(furHex, 0.68);

  const grad = ctx.createLinearGradient(x0, y0, x0, y0 + h);
  grad.addColorStop(0, light);
  grad.addColorStop(0.65, base);
  grad.addColorStop(1, dark);
  ctx.fillStyle = grad;
  ctx.fillRect(x0, y0, w, h);

  // Scalloped cartoon fur silhouette along bottom edge
  ctx.fillStyle = base;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  const scallops = 6;
  const step = w / scallops;
  ctx.beginPath();
  ctx.moveTo(x0, y0 + h - 4);
  for (let i = 0; i < scallops; i++) {
    const sx = x0 + i * step;
    ctx.quadraticCurveTo(sx + step * 0.5, y0 + h + 7, sx + step, y0 + h - 4);
  }
  ctx.lineTo(x0 + w, y0);
  ctx.lineTo(x0, y0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Drawn fur tuft V-strokes
  ctx.strokeStyle = dark;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < scallops; i++) {
    const tx = x0 + (i + 0.5) * step;
    const ty = y0 + h * 0.45;
    ctx.beginPath();
    ctx.moveTo(tx - 4, ty - 4);
    ctx.lineTo(tx, ty + 4);
    ctx.lineTo(tx + 4, ty - 3);
    ctx.stroke();
  }

  if (ermineSpots) {
    // Royal teardrop black ermine tails
    for (let i = 0; i < 4; i++) {
      const ex = x0 + w * (0.16 + i * 0.22);
      const ey = y0 + h * 0.5;
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.moveTo(ex, ey - 5);
      ctx.lineTo(ex + 3.5, ey + 5);
      ctx.lineTo(ex - 3.5, ey + 5);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

// ============================================================================
// 1. TORSO & SLEEVE TEXTURE ENGINE (10 MEDIEVAL MASCULINE TOPS)
// ============================================================================

function getTorsoMaterialProps(styleId: MedievalTopId): { roughness: number; metalness: number } {
  switch (styleId) {
    case 'med_knight_plate_cuirass':
      return { roughness: 0.26, metalness: 0.78 };
    case 'med_chainmail_hauberk':
      return { roughness: 0.38, metalness: 0.66 };
    case 'med_blacksmith_jerkin':
    case 'med_ranger_gambeson':
      return { roughness: 0.68, metalness: 0.1 };
    case 'med_noble_velvet_tunic':
    case 'med_alchemist_robe_top':
      return { roughness: 0.72, metalness: 0.14 };
    default:
      return { roughness: 0.82, metalness: 0.05 };
  }
}

function buildTopFaceTexture(
  styleId: MedievalTopId,
  primaryHex: string,
  secondaryHex: string,
  skinToneHex: string,
  skinUndertoneHex: string,
  face: 'front' | 'back' | 'side' | 'top'
): THREE.CanvasTexture {
  const key = `mtop_${styleId}_${primaryHex}_${secondaryHex}_${skinToneHex}_${face}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const S = 128;
  const [canvas, ctx] = makeCanvas(S);
  if (!ctx) return registerCartoonTex(key, canvas);

  const isFront = face === 'front';
  const isBack = face === 'back';

  // Top neck shoulder cap
  if (face === 'top') {
    const capColor =
      styleId === 'med_knight_plate_cuirass' || styleId === 'med_chainmail_hauberk'
        ? shade(primaryHex, 0.85)
        : primaryHex;
    ctx.fillStyle = capColor;
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = secondaryHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, S - 8, S - 8);
    // Subtle neck collar ring
    ctx.fillStyle = shade(skinUndertoneHex, 0.92);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(S * 0.5, S * 0.5, S * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    return registerCartoonTex(key, canvas);
  }

  switch (styleId) {
    case 'med_squire_doublet': {
      fillCartoonSurface(ctx, S, primaryHex, 'cloth');
      drawClothFolds(ctx, S, primaryHex);
      // Gold embroidered vertical hem & shoulder trim
      ctx.fillStyle = secondaryHex;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.fillRect(0, S - 14, S, 12);
      ctx.strokeRect(0, S - 14, S, 12);
      if (isFront) {
        // Center embroidered seam
        ctx.fillStyle = secondaryHex;
        ctx.fillRect(S * 0.47, S * 0.2, S * 0.06, S * 0.65);
        ctx.strokeRect(S * 0.47, S * 0.2, S * 0.06, S * 0.65);
        drawNeckCutout(ctx, S, skinToneHex, skinUndertoneHex, shade(primaryHex, 1.15), true, secondaryHex);
      } else if (isBack) {
        ctx.strokeStyle = shade(primaryHex, 0.55);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(S * 0.5, 4);
        ctx.lineTo(S * 0.5, S * 0.72);
        ctx.stroke();
      }
      drawCartoonBelt(ctx, S, S * 0.72, 16, '#5c2d16', secondaryHex, isFront);
      break;
    }

    case 'med_noble_velvet_tunic': {
      fillCartoonSurface(ctx, S, primaryHex, 'velvet');
      // Ornate gold shoulders + vertical royal brocade panels
      ctx.fillStyle = secondaryHex;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.fillRect(0, S - 15, S, 13);
      ctx.strokeRect(0, S - 15, S, 13);
      if (isFront) {
        // Slashed chest ribbon panes
        [-1, 1].forEach((dir) => {
          const px = S * 0.5 + dir * 24;
          ctx.fillStyle = mix(primaryHex, secondaryHex, 0.78);
          ctx.beginPath();
          ctx.roundRect(px - 6, S * 0.14, 12, S * 0.42, 6);
          ctx.fill();
          ctx.stroke();
        });
        // Gold center doublet trim + jewel buttons
        ctx.fillStyle = secondaryHex;
        ctx.fillRect(S * 0.45, 0, S * 0.1, S);
        ctx.strokeRect(S * 0.45, 0, S * 0.1, S);
        for (let by = 18; by <= 82; by += 16) {
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(S * 0.5, by, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        // Small noble V-collar trim
        drawNeckCutout(ctx, S, skinToneHex, skinUndertoneHex, secondaryHex, false, secondaryHex);
      } else if (isBack) {
        drawHeraldicCrest(ctx, S * 0.5, S * 0.42, 42, primaryHex, secondaryHex, 'crown');
      }
      drawCartoonBelt(ctx, S, S * 0.71, 17, shade(primaryHex, 0.45), secondaryHex, isFront);
      break;
    }

    case 'med_knight_plate_cuirass': {
      fillCartoonSurface(ctx, S, primaryHex, 'metal');
      // Articulated gorget + riveted waist faulds
      ctx.fillStyle = shade(primaryHex, 0.86);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      // Waist fauld tiers at bottom
      for (let tier = 0; tier < 3; tier++) {
        const fy = S * 0.72 + tier * 11;
        ctx.fillStyle = tier % 2 === 0 ? primaryHex : shade(primaryHex, 0.82);
        ctx.fillRect(0, fy, S, 11);
        ctx.strokeRect(0, fy, S, 11);
      }
      // Gold/brass trim gorget at top
      ctx.fillStyle = secondaryHex;
      ctx.beginPath();
      ctx.moveTo(S * 0.14, 0);
      ctx.lineTo(S * 0.86, 0);
      ctx.quadraticCurveTo(S * 0.5, S * 0.24, S * 0.14, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (isFront) {
        // Sculpted breastplate center sternum crease + specular gleam
        ctx.strokeStyle = shade(primaryHex, 0.48);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(S * 0.5, S * 0.18);
        ctx.lineTo(S * 0.5, S * 0.68);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(S * 0.47, S * 0.2);
        ctx.lineTo(S * 0.47, S * 0.64);
        ctx.stroke();

        // Carved pectoral bevel arcs + rivets
        [-1, 1].forEach((dir) => {
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(S * 0.5 + dir * 40, S * 0.28);
          ctx.quadraticCurveTo(S * 0.5 + dir * 22, S * 0.56, S * 0.5, S * 0.5);
          ctx.stroke();

          [0.12, 0.45, 0.64].forEach((ry) => {
            ctx.fillStyle = secondaryHex;
            ctx.beginPath();
            ctx.arc(S * (0.5 + dir * 0.36), S * ry, 2.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          });
        });
        drawHeraldicCrest(ctx, S * 0.5, S * 0.38, 30, primaryHex, secondaryHex, 'fleur');
      } else if (isBack) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(S * 0.5, 16);
        ctx.lineTo(S * 0.5, S * 0.72);
        ctx.stroke();
      }
      drawCartoonBelt(ctx, S, S * 0.68, 13, '#451a03', secondaryHex, isFront);
      break;
    }

    case 'med_chainmail_hauberk': {
      fillCartoonSurface(ctx, S, primaryHex, 'chainmail');
      drawChainmailOverlay(ctx, 0, 0, S, S, primaryHex);
      if (isFront || isBack) {
        // Colored cloth tabard strip over chainmail
        const tabGrad = ctx.createLinearGradient(S * 0.24, 0, S * 0.76, 0);
        tabGrad.addColorStop(0, shade(secondaryHex, 0.85));
        tabGrad.addColorStop(0.5, shade(secondaryHex, 1.15));
        tabGrad.addColorStop(1, shade(secondaryHex, 0.75));
        ctx.fillStyle = tabGrad;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.8;
        ctx.fillRect(S * 0.22, S * 0.14, S * 0.56, S * 0.86);
        ctx.strokeRect(S * 0.22, S * 0.14, S * 0.56, S * 0.86);

        if (isFront) {
          // Diagonal heavy leather baldric strap across chest
          ctx.fillStyle = '#5c2d16';
          ctx.beginPath();
          ctx.moveTo(0, S * 0.14);
          ctx.lineTo(S * 0.2, 0);
          ctx.lineTo(S, S * 0.66);
          ctx.lineTo(S, S * 0.82);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      drawCartoonBelt(ctx, S, S * 0.72, 16, '#451a03', '#fbbf24', isFront);
      break;
    }

    case 'med_ranger_gambeson': {
      fillCartoonSurface(ctx, S, primaryHex, 'cloth');
      drawDiamondQuilting(ctx, 0, 0, S, S, primaryHex, shade(secondaryHex, 1.35));
      if (isFront) {
        // Leather shoulder harness + diagonal strap
        ctx.fillStyle = secondaryHex;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(S * 0.76, 0);
        ctx.lineTo(S * 0.96, 0);
        ctx.lineTo(S * 0.24, S * 0.74);
        ctx.lineTo(S * 0.04, S * 0.74);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Chest brass buckle on baldric
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.roundRect(S * 0.44, S * 0.34, 16, 14, 3);
        ctx.fill();
        ctx.stroke();

        drawNeckCutout(ctx, S, skinToneHex, skinUndertoneHex, secondaryHex, true, '#d97706');
      }
      drawCartoonBelt(ctx, S, S * 0.71, 17, secondaryHex, '#fbbf24', isFront);
      break;
    }

    case 'med_peasant_linen_tunic': {
      fillCartoonSurface(ctx, S, primaryHex, 'linen');
      drawClothFolds(ctx, S, primaryHex);
      // Rustic stitched patch at lower corner
      ctx.fillStyle = mix(primaryHex, secondaryHex, 0.42);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(S * 0.7, S * 0.48, 22, 22, 3);
      ctx.fill();
      ctx.stroke();
      if (isFront) {
        drawNeckCutout(ctx, S, skinToneHex, skinUndertoneHex, shade(primaryHex, 0.88), true, secondaryHex);
      }
      // Hemp rope / simple rustic belt
      drawCartoonBelt(ctx, S, S * 0.73, 13, secondaryHex, '#d6d3d1', isFront);
      break;
    }

    case 'med_blacksmith_jerkin': {
      // Linen undershirt upper chest + thick dark leather riveted blacksmith apron
      fillCartoonSurface(ctx, S, '#e7dcc8', 'linen');
      if (isFront) {
        drawNeckCutout(ctx, S, skinToneHex, skinUndertoneHex, '#d6c5a3', true, '#78350f');
      }
      // Thick leather apron body
      ctx.fillStyle = primaryHex;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.roundRect(S * 0.1, S * 0.22, S * 0.8, S * 0.78, 6);
      ctx.fill();
      ctx.stroke();

      // Shoulder leather buckle straps
      [S * 0.22, S * 0.7].forEach((sx) => {
        ctx.fillStyle = shade(primaryHex, 0.85);
        ctx.fillRect(sx, 0, 12, S * 0.26);
        ctx.strokeRect(sx, 0, 12, S * 0.26);
        ctx.fillStyle = secondaryHex;
        ctx.beginPath();
        ctx.arc(sx + 6, S * 0.23, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      if (isFront) {
        // Heavy riveted utility chest pocket + copper rivets
        ctx.fillStyle = shade(primaryHex, 0.78);
        ctx.beginPath();
        ctx.roundRect(S * 0.28, S * 0.4, S * 0.44, 24, 4);
        ctx.fill();
        ctx.stroke();
        [S * 0.32, S * 0.68].forEach((rx) => {
          ctx.fillStyle = secondaryHex;
          ctx.beginPath();
          ctx.arc(rx, S * 0.44, 2.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
      }
      drawCartoonBelt(ctx, S, S * 0.72, 16, shade(primaryHex, 0.72), secondaryHex, isFront);
      break;
    }

    case 'med_viking_fur_tunic': {
      fillCartoonSurface(ctx, S, primaryHex, 'cloth');
      drawClothFolds(ctx, S, primaryHex);
      // Nordic fur pelt across upper shoulders
      drawFurTufts(ctx, 0, 0, S, 30, secondaryHex, false);
      // Runic lower border band
      ctx.fillStyle = shade(primaryHex, 0.65);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.fillRect(0, S - 16, S, 14);
      ctx.strokeRect(0, S - 16, S, 14);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      for (let x = 8; x < S - 8; x += 16) {
        ctx.beginPath();
        ctx.moveTo(x, S - 13);
        ctx.lineTo(x + 6, S - 5);
        ctx.lineTo(x + 12, S - 13);
        ctx.stroke();
      }
      if (isFront) {
        // Crossed leather chest harness + bronze ring boss
        ctx.strokeStyle = INK;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(14, 22);
        ctx.lineTo(S - 14, S * 0.72);
        ctx.moveTo(S - 14, 22);
        ctx.lineTo(14, S * 0.72);
        ctx.stroke();

        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(14, 22);
        ctx.lineTo(S - 14, S * 0.72);
        ctx.moveTo(S - 14, 22);
        ctx.lineTo(14, S * 0.72);
        ctx.stroke();

        drawHeraldicCrest(ctx, S * 0.5, S * 0.44, 34, primaryHex, '#f59e0b', 'runes');
      }
      drawCartoonBelt(ctx, S, S * 0.71, 17, '#451a03', '#f59e0b', isFront);
      break;
    }

    case 'med_alchemist_robe_top': {
      fillCartoonSurface(ctx, S, primaryHex, 'velvet');
      // Arcane golden runes down front/back hem
      ctx.fillStyle = secondaryHex;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.fillRect(0, S - 14, S, 12);
      ctx.strokeRect(0, S - 14, S, 12);
      if (isFront) {
        // Central mystical trim stole
        ctx.fillStyle = shade(primaryHex, 0.72);
        ctx.fillRect(S * 0.37, 0, S * 0.26, S);
        ctx.strokeRect(S * 0.37, 0, S * 0.26, S);

        ctx.fillStyle = secondaryHex;
        ctx.fillRect(S * 0.37, 0, 5, S);
        ctx.fillRect(S * 0.63 - 5, 0, 5, S);

        drawHeraldicCrest(ctx, S * 0.5, S * 0.36, 36, primaryHex, secondaryHex, 'moon');
        // Small glowing chest vials on strap
        [
          { x: S * 0.23, col: '#ef4444' },
          { x: S * 0.77, col: '#38bdf8' },
        ].forEach((v) => {
          ctx.fillStyle = v.col;
          ctx.beginPath();
          ctx.roundRect(v.x - 5, S * 0.54, 10, 14, 3);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(v.x - 3, S * 0.5, 6, 4);
        });
      } else if (isBack) {
        drawHeraldicCrest(ctx, S * 0.5, S * 0.38, 40, primaryHex, secondaryHex, 'moon');
      }
      drawCartoonBelt(ctx, S, S * 0.72, 16, '#451a03', secondaryHex, isFront);
      break;
    }

    case 'med_templar_tabard': {
      fillCartoonSurface(ctx, S, primaryHex, 'cloth');
      // Chainmail collar yoke at top
      drawChainmailOverlay(ctx, 0, 0, S, 20, '#64748b');
      drawClothFolds(ctx, S, primaryHex);
      if (isFront || isBack) {
        drawHeraldicCrest(ctx, S * 0.5, S * 0.44, 52, primaryHex, secondaryHex, 'cross');
      }
      drawCartoonBelt(ctx, S, S * 0.72, 17, '#451a03', '#fbbf24', isFront);
      break;
    }
  }

  return registerCartoonTex(key, canvas);
}

export function getMedievalTorsoMaterials(
  styleId: string,
  primaryHex: string,
  secondaryHex: string,
  skinToneHex: string,
  skinUndertoneHex: string
): THREE.MeshStandardMaterial[] | null {
  if (!isMedievalMaleTop(styleId)) return null;

  const key = `mtorso_mats_${styleId}_${primaryHex}_${secondaryHex}_${skinToneHex}`;
  const cached = matArrayCache.get(key);
  if (cached) return cached;

  const { roughness, metalness } = getTorsoMaterialProps(styleId);
  const sideTex = buildTopFaceTexture(styleId, primaryHex, secondaryHex, skinToneHex, skinUndertoneHex, 'side');
  const topTex = buildTopFaceTexture(styleId, primaryHex, secondaryHex, skinToneHex, skinUndertoneHex, 'top');
  const frontTex = buildTopFaceTexture(styleId, primaryHex, secondaryHex, skinToneHex, skinUndertoneHex, 'front');
  const backTex = buildTopFaceTexture(styleId, primaryHex, secondaryHex, skinToneHex, skinUndertoneHex, 'back');

  const mk = (map: THREE.CanvasTexture) =>
    new THREE.MeshStandardMaterial({
      map,
      roughness,
      metalness,
    });

  // BoxGeometry face order: [+X Left, -X Right, +Y Top, -Y Bottom, +Z Front, -Z Back]
  const mats = [mk(sideTex), mk(sideTex), mk(topTex), mk(sideTex), mk(frontTex), mk(backTex)];
  return cacheMatArray(key, mats);
}

export function getMedievalSleeveTexture(
  styleId: string,
  primaryHex: string,
  secondaryHex: string,
  skinToneHex: string,
  skinUndertoneHex: string,
  segment: 'upper' | 'lower'
): THREE.CanvasTexture | null {
  if (!isMedievalMaleTop(styleId)) return null;

  const key = `msleeve_${styleId}_${primaryHex}_${secondaryHex}_${skinToneHex}_${segment}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const S = 128;
  const [canvas, ctx] = makeCanvas(S);
  if (!ctx) return registerCartoonTex(key, canvas);

  if (segment === 'upper') {
    if (styleId === 'med_knight_plate_cuirass') {
      fillCartoonSurface(ctx, S, primaryHex, 'metal');
      // Sculpted steel shoulder pauldron tiers
      ctx.fillStyle = shade(primaryHex, 1.18);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.fillRect(0, 0, S, S * 0.56);
      ctx.strokeRect(0, 0, S, S * 0.56);
      ctx.fillStyle = secondaryHex;
      ctx.fillRect(0, S * 0.5, S, 10);
      ctx.strokeRect(0, S * 0.5, S, 10);
    } else if (styleId === 'med_chainmail_hauberk' || styleId === 'med_templar_tabard') {
      const mailHex = styleId === 'med_templar_tabard' ? '#64748b' : primaryHex;
      fillCartoonSurface(ctx, S, mailHex, 'chainmail');
      drawChainmailOverlay(ctx, 0, 0, S, S, mailHex);
    } else if (styleId === 'med_ranger_gambeson') {
      fillCartoonSurface(ctx, S, primaryHex, 'cloth');
      drawDiamondQuilting(ctx, 0, 0, S, S, primaryHex, shade(secondaryHex, 1.35));
      // Leather shoulder cap
      ctx.fillStyle = secondaryHex;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.fillRect(0, 0, S, S * 0.34);
      ctx.strokeRect(0, 0, S, S * 0.34);
    } else if (styleId === 'med_blacksmith_jerkin') {
      // Rolled linen short sleeve over arm
      fillCartoonSurface(ctx, S, '#e7dcc8', 'linen');
      ctx.fillStyle = shade('#e7dcc8', 0.85);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.fillRect(0, S * 0.62, S, 14);
      ctx.strokeRect(0, S * 0.62, S, 14);
      // Exposed bicep skin below rolled sleeve
      ctx.fillStyle = skinToneHex;
      ctx.fillRect(0, S * 0.74, S, S * 0.26);
    } else if (styleId === 'med_viking_fur_tunic') {
      fillCartoonSurface(ctx, S, primaryHex, 'cloth');
      drawFurTufts(ctx, 0, 0, S, 36, secondaryHex, false);
    } else {
      fillCartoonSurface(ctx, S, primaryHex, styleId === 'med_noble_velvet_tunic' ? 'velvet' : 'cloth');
      // Decorative upper cuff stripe
      ctx.fillStyle = secondaryHex;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.fillRect(0, 0, S, 14);
      ctx.strokeRect(0, 0, S, 14);
    }
  } else {
    // LOWER FOREARM SLEEVE
    if (styleId === 'med_knight_plate_cuirass') {
      fillCartoonSurface(ctx, S, primaryHex, 'metal');
      // Steel vambrace + gold wrist trim
      ctx.fillStyle = secondaryHex;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.fillRect(0, S - 18, S, 14);
      ctx.strokeRect(0, S - 18, S, 14);
      ctx.fillRect(0, 4, S, 12);
      ctx.strokeRect(0, 4, S, 12);
    } else if (styleId === 'med_blacksmith_jerkin' || styleId === 'med_peasant_linen_tunic') {
      // Bare cartoon forearm skin with wrapped leather bracer!
      ctx.fillStyle = skinToneHex;
      ctx.fillRect(0, 0, S, S);
      ctx.fillStyle = shade(skinUndertoneHex, 0.9);
      ctx.fillRect(0, 0, S * 0.12, S);
      const wrapCol = styleId === 'med_blacksmith_jerkin' ? primaryHex : secondaryHex;
      // Forearm leather bracer
      ctx.fillStyle = wrapCol;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.fillRect(0, S * 0.36, S, S * 0.42);
      ctx.strokeRect(0, S * 0.36, S, S * 0.42);
      // Straps
      [0.44, 0.56, 0.68].forEach((ry) => {
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(S * 0.44, S * ry, 14, 6);
        ctx.strokeRect(S * 0.44, S * ry, 14, 6);
      });
    } else if (styleId === 'med_chainmail_hauberk' || styleId === 'med_templar_tabard') {
      const mailHex = styleId === 'med_templar_tabard' ? '#64748b' : primaryHex;
      fillCartoonSurface(ctx, S, mailHex, 'chainmail');
      drawChainmailOverlay(ctx, 0, 0, S, S, mailHex);
      // Leather wrist bracer cuff
      ctx.fillStyle = '#5c2d16';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.fillRect(0, S * 0.52, S, S * 0.36);
      ctx.strokeRect(0, S * 0.52, S, S * 0.36);
    } else if (styleId === 'med_ranger_gambeson' || styleId === 'med_viking_fur_tunic') {
      fillCartoonSurface(ctx, S, primaryHex, 'cloth');
      // Stitched leather archery/warrior bracer over sleeve
      ctx.fillStyle = styleId === 'med_ranger_gambeson' ? secondaryHex : '#5c2d16';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.fillRect(0, S * 0.42, S, S * 0.44);
      ctx.strokeRect(0, S * 0.42, S, S * 0.44);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(S * 0.32, S * 0.48);
      ctx.lineTo(S * 0.68, S * 0.8);
      ctx.moveTo(S * 0.68, S * 0.48);
      ctx.lineTo(S * 0.32, S * 0.8);
      ctx.stroke();
    } else {
      // Noble velvet / Squire doublet / Alchemist cuffs
      fillCartoonSurface(ctx, S, primaryHex, 'velvet');
      ctx.fillStyle = secondaryHex;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.fillRect(0, S * 0.72, S, 18);
      ctx.strokeRect(0, S * 0.72, S, 18);
      // Crisp linen wrist ruffle peek at bottom
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(0, S * 0.86, S, 12);
      ctx.strokeRect(0, S * 0.86, S, 12);
    }
  }

  return registerCartoonTex(key, canvas);
}

// ============================================================================
// 2. MEDIEVAL COATS & MANTLES TEXTURE ENGINE (5 STYLES)
// ============================================================================

export function getMedievalCoatTexture(
  coatStyle: string,
  primaryHex: string,
  secondaryHex: string,
  part: 'body' | 'sleeve' | 'tail'
): THREE.CanvasTexture | null {
  if (!isMedievalMaleCoat(coatStyle)) return null;

  const key = `mcoat_${coatStyle}_${primaryHex}_${secondaryHex}_${part}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const S = 128;
  const [canvas, ctx] = makeCanvas(S);
  if (!ctx) return registerCartoonTex(key, canvas);

  switch (coatStyle) {
    case 'med_coat_royal_ermine': {
      fillCartoonSurface(ctx, S, primaryHex, 'velvet');
      drawClothFolds(ctx, S, primaryHex);
      if (part === 'body') {
        drawFurTufts(ctx, 0, 0, S, 28, secondaryHex, true);
        // Gold heraldic hem
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.4;
        ctx.fillRect(0, S - 14, S, 12);
        ctx.strokeRect(0, S - 14, S, 12);
      } else if (part === 'sleeve') {
        drawFurTufts(ctx, 0, S - 28, S, 26, secondaryHex, true);
      } else {
        // Long tail cloak trim with ermine
        drawFurTufts(ctx, 0, S - 24, S, 24, secondaryHex, true);
      }
      break;
    }

    case 'med_coat_nordic_fur': {
      fillCartoonSurface(ctx, S, primaryHex, 'cloth');
      drawClothFolds(ctx, S, primaryHex);
      if (part === 'body') {
        drawFurTufts(ctx, 0, 0, S, 36, secondaryHex, false);
        // Runic lower trim
        ctx.fillStyle = shade(secondaryHex, 0.78);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.fillRect(0, S - 14, S, 12);
        ctx.strokeRect(0, S - 14, S, 12);
      } else {
        drawFurTufts(ctx, 0, S - 26, S, 24, secondaryHex, false);
      }
      break;
    }

    case 'med_coat_paladin_pauldrons': {
      fillCartoonSurface(ctx, S, primaryHex, 'cloth');
      if (part === 'body') {
        // Golden paladin surcoat border & central cross motif
        ctx.fillStyle = secondaryHex;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.4;
        ctx.fillRect(0, S - 14, S, 12);
        ctx.strokeRect(0, S - 14, S, 12);
        drawHeraldicCrest(ctx, S * 0.5, S * 0.42, 46, primaryHex, '#facc15', 'cross');
      } else {
        fillCartoonSurface(ctx, S, secondaryHex, 'metal');
      }
      break;
    }

    case 'med_coat_brigandine_long': {
      fillCartoonSurface(ctx, S, primaryHex, 'leather');
      // Cartoon brigandine riveted stud rows
      const cols = 5;
      const rows = 5;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const sx = S * (0.12 + c * 0.19);
          const sy = S * (0.14 + r * 0.17);
          ctx.fillStyle = INK;
          ctx.beginPath();
          ctx.arc(sx, sy + 1, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = secondaryHex;
          ctx.beginPath();
          ctx.arc(sx, sy, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(sx - 1.1, sy - 1.1, 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (part === 'body') {
        drawCartoonBelt(ctx, S, S * 0.72, 15, shade(primaryHex, 0.55), secondaryHex, true);
      }
      break;
    }

    case 'med_coat_ranger_cloak': {
      fillCartoonSurface(ctx, S, primaryHex, 'cloth');
      drawClothFolds(ctx, S, primaryHex);
      if (part === 'body') {
        // Stitched leather shoulder yoke
        ctx.fillStyle = secondaryHex;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(S, 0);
        ctx.lineTo(S, S * 0.24);
        ctx.quadraticCurveTo(S * 0.5, S * 0.36, 0, S * 0.24);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // Subtle forest leaf border along hem
      ctx.fillStyle = shade(secondaryHex, 0.92);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.fillRect(0, S - 12, S, 10);
      ctx.strokeRect(0, S - 12, S, 10);
      break;
    }
  }

  return registerCartoonTex(key, canvas);
}

// ============================================================================
// 3. MEDIEVAL BOTTOMS & TROUSERS TEXTURE ENGINE (5 STYLES)
// ============================================================================

export function getMedievalBottomTexture(
  bottomStyle: string,
  primaryHex: string,
  secondaryHex: string,
  part: 'pelvis' | 'upperLeg' | 'lowerLeg'
): THREE.CanvasTexture | null {
  if (!isMedievalMaleBottom(bottomStyle)) return null;

  const key = `mbot_${bottomStyle}_${primaryHex}_${secondaryHex}_${part}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const S = 128;
  const [canvas, ctx] = makeCanvas(S);
  if (!ctx) return registerCartoonTex(key, canvas);

  switch (bottomStyle) {
    case 'med_hose_trousers': {
      fillCartoonSurface(ctx, S, primaryHex, 'cloth');
      drawClothFolds(ctx, S, primaryHex);
      if (part === 'pelvis') {
        drawCartoonBelt(ctx, S, S * 0.14, 24, secondaryHex, '#fbbf24', true);
      } else if (part === 'upperLeg') {
        // Stitched vertical trouser seam
        ctx.strokeStyle = shade(primaryHex, 0.5);
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(S * 0.5, 4);
        ctx.lineTo(S * 0.5, S - 4);
        ctx.stroke();
      } else {
        // Knee dart + ankle cuff seam
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(S * 0.18, S * 0.14);
        ctx.quadraticCurveTo(S * 0.5, S * 0.24, S * 0.82, S * 0.14);
        ctx.stroke();
      }
      break;
    }

    case 'med_leather_breeches': {
      fillCartoonSurface(ctx, S, primaryHex, 'leather');
      if (part === 'pelvis') {
        drawCartoonBelt(ctx, S, S * 0.12, 26, shade(primaryHex, 0.58), secondaryHex, true);
      } else if (part === 'upperLeg') {
        // Thigh leather pouch & twin brass thigh straps
        [S * 0.34, S * 0.68].forEach((sy) => {
          ctx.fillStyle = shade(primaryHex, 0.65);
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.4;
          ctx.fillRect(0, sy, S, 14);
          ctx.strokeRect(0, sy, S, 14);
          ctx.fillStyle = secondaryHex;
          ctx.beginPath();
          ctx.roundRect(S * 0.42, sy - 2, 16, 18, 3);
          ctx.fill();
          ctx.stroke();
        });
      } else {
        // Stitched calf gaiter wraps
        ctx.fillStyle = shade(primaryHex, 0.72);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.fillRect(0, 0, S, 22);
        ctx.strokeRect(0, 0, S, 22);
      }
      break;
    }

    case 'med_noble_slashed_hose': {
      if (part === 'pelvis' || part === 'upperLeg') {
        fillCartoonSurface(ctx, S, primaryHex, 'velvet');
        // Vertical Renaissance puffed slashed fabric panes
        const panes = 4;
        const pw = S / panes;
        for (let i = 0; i < panes; i++) {
          const px = i * pw;
          ctx.fillStyle = secondaryHex;
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.roundRect(px + 6, 8, pw - 12, S - 24, 8);
          ctx.fill();
          ctx.stroke();
        }
        // Bottom garter cuff band
        ctx.fillStyle = shade(primaryHex, 0.65);
        ctx.fillRect(0, S - 16, S, 15);
        ctx.strokeRect(0, S - 16, S, 15);
      } else {
        // Fitted lower silk hose
        fillCartoonSurface(ctx, S, mix(primaryHex, secondaryHex, 0.35), 'velvet');
      }
      break;
    }

    case 'med_knight_greaves': {
      fillCartoonSurface(ctx, S, primaryHex, 'metal');
      if (part === 'pelvis') {
        drawCartoonBelt(ctx, S, S * 0.14, 24, '#451a03', secondaryHex, true);
      } else if (part === 'upperLeg') {
        // Articulated thigh cuisse plates with gold border + rivets
        [S * 0.25, S * 0.55, S * 0.82].forEach((py) => {
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(0, py);
          ctx.lineTo(S, py);
          ctx.stroke();
        });
        ctx.fillStyle = secondaryHex;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.fillRect(0, S - 14, S, 12);
        ctx.strokeRect(0, S - 14, S, 12);
      } else {
        // Sculpted cartoon Knee Poleyn Guard at top + center shin ridge
        ctx.fillStyle = shade(primaryHex, 1.2);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.roundRect(S * 0.16, 2, S * 0.68, 34, 8);
        ctx.fill();
        ctx.stroke();

        // Gold cross boss on knee guard
        ctx.fillStyle = secondaryHex;
        ctx.beginPath();
        ctx.arc(S * 0.5, 19, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Shin greave ridge
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(S * 0.48, 38);
        ctx.lineTo(S * 0.48, S - 6);
        ctx.stroke();
      }
      break;
    }

    case 'med_quilted_chausses': {
      fillCartoonSurface(ctx, S, primaryHex, 'cloth');
      drawDiamondQuilting(ctx, 0, 0, S, S, primaryHex, shade(secondaryHex, 1.3));
      if (part === 'pelvis') {
        drawCartoonBelt(ctx, S, S * 0.14, 24, secondaryHex, '#d97706', true);
      } else if (part === 'lowerLeg') {
        // Leather knee reinforcement pad + leg bindings
        ctx.fillStyle = secondaryHex;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(S * 0.18, 4, S * 0.64, 30, 6);
        ctx.fill();
        ctx.stroke();

        // Lower criss-cross shin ties
        ctx.strokeStyle = shade(secondaryHex, 1.2);
        ctx.lineWidth = 3;
        for (let y = 44; y < S - 12; y += 22) {
          ctx.beginPath();
          ctx.moveTo(8, y);
          ctx.lineTo(S - 8, y + 16);
          ctx.moveTo(S - 8, y);
          ctx.lineTo(8, y + 16);
          ctx.stroke();
        }
      }
      break;
    }
  }

  return registerCartoonTex(key, canvas);
}

// ============================================================================
// 4. MEDIEVAL FOOTWEAR TEXTURE ENGINE (5 STYLES)
// ============================================================================

export function getMedievalShoeTexture(
  shoeStyle: string,
  primaryHex: string,
  secondaryHex: string,
  part: 'upper' | 'shaft'
): THREE.CanvasTexture | null {
  if (!isMedievalMaleShoe(shoeStyle)) return null;

  const key = `mshoe_${shoeStyle}_${primaryHex}_${secondaryHex}_${part}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const S = 128;
  const [canvas, ctx] = makeCanvas(S);
  if (!ctx) return registerCartoonTex(key, canvas);

  switch (shoeStyle) {
    case 'med_boots_riding': {
      fillCartoonSurface(ctx, S, primaryHex, 'leather');
      if (part === 'shaft') {
        // Turned-over top cuff
        ctx.fillStyle = shade(primaryHex, 0.78);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(S, 0);
        ctx.lineTo(S, S * 0.28);
        ctx.quadraticCurveTo(S * 0.5, S * 0.38, 0, S * 0.28);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Ankle spur strap & brass buckle + stitched toe cap
        drawCartoonBelt(ctx, S, S * 0.34, 16, secondaryHex, '#fbbf24', true);
        ctx.strokeStyle = shade(primaryHex, 1.35);
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(S * 0.5, S * 0.78, S * 0.28, Math.PI, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }

    case 'med_boots_peasant': {
      fillCartoonSurface(ctx, S, primaryHex, 'leather');
      // Rustic hemp lacing across vamp + stitched sole welt
      ctx.fillStyle = shade(primaryHex, 0.65);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.fillRect(0, S * 0.76, S, 16);
      ctx.strokeRect(0, S * 0.76, S, 16);
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 3;
      for (let y = S * 0.22; y < S * 0.65; y += 16) {
        ctx.beginPath();
        ctx.moveTo(S * 0.28, y);
        ctx.lineTo(S * 0.72, y + 12);
        ctx.moveTo(S * 0.72, y);
        ctx.lineTo(S * 0.28, y + 12);
        ctx.stroke();
      }
      break;
    }

    case 'med_boots_nordic_fur': {
      fillCartoonSurface(ctx, S, primaryHex, 'leather');
      if (part === 'shaft') {
        drawFurTufts(ctx, 0, 0, S, 36, secondaryHex, false);
        // Criss-cross bindings below fur
        ctx.strokeStyle = '#1a110b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(10, 48);
        ctx.lineTo(S - 10, 74);
        ctx.moveTo(S - 10, 48);
        ctx.lineTo(10, 74);
        ctx.stroke();
      } else {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.4;
        ctx.fillStyle = shade(primaryHex, 0.74);
        ctx.fillRect(0, S * 0.68, S, 22);
        ctx.strokeRect(0, S * 0.68, S, 22);
      }
      break;
    }

    case 'med_boots_steel_sabatons': {
      fillCartoonSurface(ctx, S, primaryHex, 'metal');
      // Articulated overlapping steel plate lames + rivets
      const step = part === 'shaft' ? 24 : 20;
      for (let y = 18; y < S - 10; y += step) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.quadraticCurveTo(S * 0.5, y + 10, S, y);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(8, y - 3);
        ctx.quadraticCurveTo(S * 0.5, y + 6, S - 8, y - 3);
        ctx.stroke();

        [S * 0.16, S * 0.84].forEach((rx) => {
          ctx.fillStyle = secondaryHex;
          ctx.beginPath();
          ctx.arc(rx, y - 5, 2.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
      }
      if (part === 'shaft') {
        ctx.fillStyle = secondaryHex;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.4;
        ctx.fillRect(0, 0, S, 12);
        ctx.strokeRect(0, 0, S, 12);
      }
      break;
    }

    case 'med_boots_noble_buckled': {
      fillCartoonSurface(ctx, S, primaryHex, 'leather');
      if (part === 'shaft') {
        // Golden bordered turnover cuff
        ctx.fillStyle = shade(primaryHex, 0.8);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
        ctx.fillRect(0, 0, S, 30);
        ctx.strokeRect(0, 0, S, 30);
        ctx.fillStyle = secondaryHex;
        ctx.fillRect(0, 26, S, 8);
        ctx.strokeRect(0, 26, S, 8);
      } else {
        drawCartoonBelt(ctx, S, S * 0.36, 15, shade(primaryHex, 0.65), secondaryHex, true);
        // Pointed gold toe accent line
        ctx.strokeStyle = secondaryHex;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(S * 0.25, S * 0.84);
        ctx.quadraticCurveTo(S * 0.5, S * 0.68, S * 0.75, S * 0.84);
        ctx.stroke();
      }
      break;
    }
  }

  return registerCartoonTex(key, canvas);
}
