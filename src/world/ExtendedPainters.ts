import { EXTENDED_BLOCK_DATA } from './ExtendedBlocks';

export type PixelSetter = (x: number, y: number, color: string, alpha?: number) => void;
export type PainterFn = (set: PixelSetter, res?: number) => void;

export function hash(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453;
  return n - Math.floor(n);
}

export function smoothNoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = x0 + 1;
  const y1 = y0 + 1;
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash(x0, y0, seed);
  const n10 = hash(x1, y0, seed);
  const n01 = hash(x0, y1, seed);
  const n11 = hash(x1, y1, seed);

  const nx0 = n00 * (1 - sx) + n10 * sx;
  const nx1 = n01 * (1 - sx) + n11 * sx;
  return nx0 * (1 - sy) + nx1 * sy;
}

export function smoothNoiseRes(u: number, v: number, scale: number, seed: number): number {
  return smoothNoise(u * scale, v * scale, seed);
}

export function voronoi(x: number, y: number, seed: number): { dist: number; id: number } {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let minDist = 999;
  let minId = 0;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = xi + dx;
      const cy = yi + dy;
      const px = cx + hash(cx, cy, seed);
      const py = cy + hash(cx, cy, seed + 1337);
      const d = Math.sqrt((x - px) ** 2 + (y - py) ** 2);
      if (d < minDist) {
        minDist = d;
        minId = hash(cx, cy, seed + 777);
      }
    }
  }
  return { dist: minDist, id: minId };
}

export function voronoiRes(u: number, v: number, cells: number, seed: number): { dist: number; id: number; edgeDist: number } {
  const x = u * cells;
  const y = v * cells;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let d1 = 999;
  let d2 = 999;
  let minId = 0;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = xi + dx;
      const cy = yi + dy;
      const wcx = ((cx % cells) + cells) % cells;
      const wcy = ((cy % cells) + cells) % cells;
      const px = cx + 0.18 + hash(wcx, wcy, seed) * 0.64;
      const py = cy + 0.18 + hash(wcx, wcy, seed + 1337) * 0.64;
      const d = Math.hypot(x - px, y - py);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        minId = hash(wcx, wcy, seed + 777);
      } else if (d < d2) {
        d2 = d;
      }
    }
  }
  return { dist: d1, id: minId, edgeDist: d2 - d1 };
}

const hexRgbCache = new Map<string, [number, number, number]>();

export function hexToRgb(hex: string): [number, number, number] {
  let cached = hexRgbCache.get(hex);
  if (cached) return cached;
  const h = hex.charCodeAt(0) === 35 ? hex.slice(1) : hex;
  const r = parseInt(h.substring(0, 2), 16) || 0;
  const g = parseInt(h.substring(2, 4), 16) || 0;
  const b = parseInt(h.substring(4, 6), 16) || 0;
  cached = [r, g, b];
  hexRgbCache.set(hex, cached);
  return cached;
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const rc = clamp(r).toString(16).padStart(2, '0');
  const gc = clamp(g).toString(16).padStart(2, '0');
  const bc = clamp(b).toString(16).padStart(2, '0');
  return `#${rc}${gc}${bc}`;
}

export function lerpColor(c1: string, c2: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(c1);
  const [r2, g2, b2] = hexToRgb(c2);
  const clampedT = Math.max(0, Math.min(1, t));
  return rgbToHex(
    r1 + (r2 - r1) * clampedT,
    g1 + (g2 - g1) * clampedT,
    b1 + (b2 - b1) * clampedT
  );
}

export function shadeColor(color: string, amount: number): string {
  const [r, g, b] = hexToRgb(color);
  return rgbToHex(r * amount, g * amount, b * amount);
}

export function sampleSoftRamp64(palette: readonly string[], t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (palette.length - 1);
  const idx0 = Math.floor(scaled);
  const idx1 = Math.min(palette.length - 1, idx0 + 1);
  const frac = scaled - idx0;
  const smoothFrac = frac * frac * (3 - 2 * frac);
  return lerpColor(palette[idx0], palette[idx1], smoothFrac);
}

/**
 * Harmonizes two colors into a smooth, clean plasticized Hytale x Bare Bones 5-stop tonal ramp
 * with zero harsh contrast or muddy extremes.
 */
export function buildNaturalSoftRamp(c1: string, c2: string, maxContrast: number = 0.16): string[] {
  const [r1, g1, b1] = hexToRgb(c1);
  const [r2, g2, b2] = hexToRgb(c2);
  const avgR = r1 * 0.54 + r2 * 0.46;
  const avgG = g1 * 0.54 + g2 * 0.46;
  const avgB = b1 * 0.54 + b2 * 0.46;
  const lum = avgR * 0.299 + avgG * 0.587 + avgB * 0.114;
  // Clean Bare Bones chroma preservation with subtle plastic smoothing
  const calmR = avgR * 0.93 + lum * 0.07;
  const calmG = avgG * 0.93 + lum * 0.07;
  const calmB = avgB * 0.93 + lum * 0.07;

  const lowHex = rgbToHex(
    calmR * (1 - maxContrast * 0.48) + (r1 - avgR) * 0.25,
    calmG * (1 - maxContrast * 0.48) + (g1 - avgG) * 0.25,
    calmB * (1 - maxContrast * 0.48) + (b1 - avgB) * 0.25
  );
  const midHex = rgbToHex(calmR, calmG, calmB);
  const highHex = rgbToHex(
    calmR * (1 + maxContrast * 0.48) + (r2 - avgR) * 0.25,
    calmG * (1 + maxContrast * 0.48) + (g2 - avgG) * 0.25,
    calmB * (1 + maxContrast * 0.48) + (b2 - avgB) * 0.25
  );

  return [
    lowHex,
    lerpColor(lowHex, midHex, 0.5),
    midHex,
    lerpColor(midHex, highHex, 0.5),
    highHex,
  ];
}

/**
 * Smooth periodic organic noise across normalized [0..1] tile coordinates.
 * Intentionally omits high-frequency grain to yield the smooth, plasticized Hytale x Bare Bones look.
 */
export function fbmRes(u: number, v: number, freq: number, seed: number): number {
  const ax = u * Math.PI * 2.0;
  const ay = v * Math.PI * 2.0;
  const wx = u * freq + Math.sin(ax + Math.cos(ay) * 0.7) * (freq * 0.06);
  const wy = v * freq + Math.cos(ay - Math.sin(ax) * 0.7) * (freq * 0.06);
  const n1 = smoothNoise(wx, wy, seed);
  const n2 = smoothNoise(wx * 1.9, wy * 1.9, seed + 17);
  return Math.max(0, Math.min(1, n1 * 0.68 + n2 * 0.32));
}

function normRes(res?: number): number {
  return res === 32 || res === 64 || res === 16 ? res : 16;
}

function setPxRes(
  set: PixelSetter,
  px: number,
  py: number,
  res: number,
  color: string,
  alpha: number = 1
): void {
  if (px >= 0 && px < res && py >= 0 && py < res) {
    set(px, py, color, alpha);
  }
}

/**
 * Only fixed shader-driven metadata & 4-quadrant 3D flora atlas stay locked at 64x64.
 * All regular blocks and flora render adaptively at 16x16 (default), 32x32, or 64x64.
 */
export const NATIVE_64_TILES = new Set<number>([
  515, // FIRE (shader flame)
  542, // VOLCANIC_LIQUID_LAVA (shader magma)
  543, // VOLCANIC_SMOKE (shader smoke)
  610, // TILE_PROCEDURAL_3D_FLORA (4-quadrant 3D floral atlas)
]);

export function registerExtendedPainters(painters: Record<number, PainterFn>) {
  for (const block of EXTENDED_BLOCK_DATA) {
    const pColor = block.primaryColor;
    const sColor = block.secondaryColor || shadeColor(pColor, 1.18);
    const pattern = block.texturePattern;
    const seed = block.id * 107 + 31;
    const key = block.enumKey;

    if (!painters[block.tileTop]) {
      painters[block.tileTop] = (rawSet: PixelSetter, res: number = 16) => {
        const r = normRes(res);
        if (pattern === 'log_bark') {
          paintPattern(rawSet, 'log_top', pColor, sColor, seed, true, key, r);
        } else {
          paintPattern(rawSet, pattern, pColor, sColor, seed, true, key, r);
        }
      };
    }

    if (!painters[block.tileSide]) {
      painters[block.tileSide] = (rawSet: PixelSetter, res: number = 16) => {
        paintPattern(rawSet, pattern, pColor, sColor, seed, false, key, normRes(res));
      };
    }

    if (!painters[block.tileBottom]) {
      painters[block.tileBottom] = (rawSet: PixelSetter, res: number = 16) => {
        paintPattern(rawSet, pattern, pColor, sColor, seed, false, key, normRes(res));
      };
    }
  }
  registerMinecraftFamilyPainters(painters);
}

export const MC_FAMILY_TILES = {
  COBBLESTONE: 418,
  MOSSY_COBBLESTONE: 419,
  STONE_BRICKS: 420,
  MOSSY_STONE_BRICKS: 421,
  CHISELED_STONE_BRICKS: 422,
  DEEPSLATE_BRICKS: 423,
  BRICKS: 424,
  NETHER_BRICKS: 425,
  END_STONE: 426,
  QUARTZ_BLOCK: 427,
  PRISMARINE: 428,
  BLACKSTONE: 429,
  MUD_BRICKS: 430,
  OAK_PLANKS: 431,
  BIRCH_PLANKS: 432,
  SPRUCE_PLANKS: 433,
  JUNGLE_PLANKS: 434,
  ACACIA_PLANKS: 435,
  DARK_OAK_PLANKS: 436,
  CHERRY_PLANKS: 437,
  CRIMSON_PLANKS: 438,
  WARPED_PLANKS: 439,
  BAMBOO_PLANKS: 440,
  COAL_ORE: 441,
  IRON_ORE: 442,
  GOLD_ORE: 443,
  DIAMOND_ORE: 444,
  EMERALD_ORE: 445,
  LAPIS_ORE: 446,
  REDSTONE_ORE: 447,
  COPPER_ORE: 448,
  NETHER_QUARTZ_ORE: 449,
  SILVER_ORE: 559,
  IRON_BLOCK: 450,
  GOLD_BLOCK: 451,
  DIAMOND_BLOCK: 452,
  EMERALD_BLOCK: 453,
  LAPIS_BLOCK: 454,
  REDSTONE_BLOCK: 455,
  COPPER_BLOCK: 456,
  OXIDIZED_COPPER: 457,
  AMETHYST_BLOCK: 458,
  COAL_BLOCK: 459,
  NETHERRACK: 460,
  SOUL_SAND: 461,
  GLOWSTONE: 462,
  SEA_LANTERN: 463,
  MAGMA_BLOCK: 464,
  GLASS: 465,
  CRAFTING_TOP: 466,
  CRAFTING_SIDE: 467,
  FURNACE_SIDE: 468,
  BOOKSHELF: 469,
  CHEST_SIDE: 470,
  TNT_SIDE: 471,
  TNT_TOP: 472,
  WOOL: 473,
  CONCRETE: 474,
  HAY_SIDE: 475,
  PUMPKIN_SIDE: 476,
  HONEYCOMB: 477,
  SLIME_BLOCK: 478,
  RAIL: 479,
  LADDER: 480,
  IRON_BARS: 481,
  LANTERN: 482,
  SAPLING: 483,
  TUBE_CORAL: 484,
  BRAIN_CORAL: 485,
  BUBBLE_CORAL: 486,
  FIRE_CORAL: 487,
  HORN_CORAL: 488,
  DEAD_CORAL: 489,
  BAMBOO_STALK: 490,
  BERRY_BUSH: 491,
  CROPS_WHEAT: 492,
  NETHER_FUNGUS: 493,
  COBWEB: 494,
  RED_MUSHROOM_CAP: 495,
  BROWN_MUSHROOM_CAP: 496,
  DRIED_KELP_BLOCK: 497,
  SCULK: 498,
  PORTAL: 499,
} as const;

function registerMinecraftFamilyPainters(painters: Record<number, PainterFn>) {
  const T = MC_FAMILY_TILES;

  // Smooth plasticized Hytale x Bare Bones Wood Planks (4 clean planks, gentle top bevel & soft joint seams)
  const makePlanksPainter = (baseHex: string, seed: number): PainterFn => (set, res = 16) => {
    const r = normRes(res);
    const plankH = Math.max(2, Math.floor(r / 4));
    const ramp = buildNaturalSoftRamp(shadeColor(baseHex, 0.90), shadeColor(baseHex, 1.09), 0.14);
    const seamCol = shadeColor(baseHex, 0.74);
    const hiCol = shadeColor(baseHex, 1.12);

    for (let py = 0; py < r; py++) {
      const plankIdx = Math.floor(py / plankH);
      const inPlankY = py % plankH;
      const jointX = Math.round((((plankIdx * 7 + 3) % 16) / 16) * r) % r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const v = (py + 0.5) / r;
        const wave = smoothNoiseRes(u, v + plankIdx * 0.25, 4.5, seed);
        const plankTone = ((plankIdx * 17 + seed) % 5) * 0.04;
        let col = sampleSoftRamp64(ramp, Math.min(1, wave * 0.72 + plankTone + 0.10));

        if (inPlankY === plankH - 1 || px === jointX) {
          col = lerpColor(col, seamCol, 0.62);
        } else if (inPlankY === 0) {
          col = lerpColor(col, hiCol, 0.32);
        }
        setPxRes(set, px, py, r, col, 1);
      }
    }
  };

  painters[T.OAK_PLANKS] = makePlanksPainter('#ab8650', 4310);
  painters[T.BIRCH_PLANKS] = makePlanksPainter('#d6c484', 4320);
  painters[T.SPRUCE_PLANKS] = makePlanksPainter('#755432', 4330);
  painters[T.JUNGLE_PLANKS] = makePlanksPainter('#b27d58', 4340);
  painters[T.ACACIA_PLANKS] = makePlanksPainter('#b86335', 4350);
  painters[T.DARK_OAK_PLANKS] = makePlanksPainter('#4c341d', 4360);
  painters[T.CHERRY_PLANKS] = makePlanksPainter('#e3b2ac', 4370);
  painters[T.CRIMSON_PLANKS] = makePlanksPainter('#743750', 4380);
  painters[T.WARPED_PLANKS] = makePlanksPainter('#2e7a73', 4390);
  painters[T.BAMBOO_PLANKS] = makePlanksPainter('#d0ba5c', 4400);

  // Smooth Cobblestone & Mossy Cobblestone (rounded Bare Bones cushion stones with gentle staggered masonry)
  const makeCobblePainter = (mossy: boolean): PainterFn => (set, res = 16) => {
    const r = normRes(res);
    const stoneRamp = ['#73777d', '#7c8086', '#85898f', '#8e9298', '#989ca2'];
    const mossRamp = ['#4f8232', '#5c933a', '#6aa344', '#78b350'];
    const rows = 3;
    const rowH = Math.max(3, Math.floor(r / rows));

    for (let py = 0; py < r; py++) {
      const rIdx = Math.floor(py / rowH);
      const inRow = py % rowH;
      const colW = Math.max(4, Math.floor(r / (rIdx % 2 === 0 ? 3 : 2)));
      const offset = (rIdx % 2) * Math.floor(colW * 0.45);
      const v = (py + 0.5) / r;

      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const cIdx = Math.floor((px + offset) / colW);
        const inCol = (px + offset) % colW;
        const macro = fbmRes(u, v, 2.4, 4181);
        const stoneId = hash(cIdx, rIdx, 4180);

        const isJoint = inRow === rowH - 1 || inCol === colW - 1;
        const isHighlight = !isJoint && (inRow === 0 || inCol === 0);

        let col = sampleSoftRamp64(stoneRamp, stoneId * 0.45 + macro * 0.45 + 0.08);
        if (isJoint) {
          col = lerpColor(col, '#63676d', 0.65);
        } else if (isHighlight) {
          col = lerpColor(col, '#a4a8ae', 0.35);
        }

        if (mossy) {
          const mossMask = fbmRes(u, v, 2.6, 4189) + (isJoint ? 0.12 : 0);
          if (mossMask > 0.58) {
            const mT = Math.min(1, (mossMask - 0.58) / 0.25);
            col = lerpColor(col, sampleSoftRamp64(mossRamp, macro), mT * 0.85);
          }
        }
        setPxRes(set, px, py, r, col, 1);
      }
    }
  };
  painters[T.COBBLESTONE] = makeCobblePainter(false);
  painters[T.MOSSY_COBBLESTONE] = makeCobblePainter(true);

  // Smooth Plasticized Masonry Bricks
  const makeBrickPainter = (
    brickCol: string,
    mortarCol: string,
    rows: number,
    mossy: boolean,
    seed: number
  ): PainterFn => (set, res = 16) => {
    const r = normRes(res);
    const rowH = Math.max(2, Math.floor(r / rows));
    const colW = rowH * 2;
    const ramp = buildNaturalSoftRamp(shadeColor(brickCol, 0.91), shadeColor(brickCol, 1.09), 0.14);
    const hiCol = shadeColor(brickCol, 1.12);
    const mossRamp = ['#4b7a30', '#588a38', '#669b43', '#74ac4f'];

    for (let py = 0; py < r; py++) {
      const rIdx = Math.floor(py / rowH);
      const inRow = py % rowH;
      const offset = (rIdx % 2) * Math.floor(colW / 2);
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const v = (py + 0.5) / r;
        const inCol = (px + offset) % colW;
        const brickId = hash(Math.floor((px + offset) / colW), rIdx, seed);
        const macro = fbmRes(u, v, 3.0, seed + 13);

        let col = sampleSoftRamp64(ramp, brickId * 0.45 + macro * 0.55);
        if (inRow === rowH - 1 || inCol === colW - 1) {
          col = mortarCol;
        } else if (inRow === 0 || inCol === 0) {
          col = lerpColor(col, hiCol, 0.34);
        }

        if (mossy) {
          const mossField = fbmRes(u, v, 3.2, seed + 71) + (inRow === rowH - 1 || inCol === colW - 1 ? 0.14 : 0);
          if (mossField > 0.58) {
            const mT = Math.min(1, (mossField - 0.58) / 0.24);
            col = lerpColor(col, sampleSoftRamp64(mossRamp, macro), mT * 0.82);
          }
        }
        setPxRes(set, px, py, r, col, 1);
      }
    }
  };

  painters[T.STONE_BRICKS] = makeBrickPainter('#80848a', '#606469', 2, false, 4200);
  painters[T.MOSSY_STONE_BRICKS] = makeBrickPainter('#80848a', '#55664d', 2, true, 4210);
  painters[T.CHISELED_STONE_BRICKS] = (set, res = 16) => {
    const r = normRes(res);
    const stoneRamp = ['#65686e', '#74787e', '#82868c', '#92969c'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const d = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2.0;
        const ring = d > 0.84 ? 0.15 : d > 0.68 ? 0.82 : d > 0.48 ? 0.25 : d > 0.28 ? 0.86 : 0.45;
        const macro = fbmRes(u, v, 3.0, 4220);
        setPxRes(set, px, py, r, sampleSoftRamp64(stoneRamp, ring * 0.78 + macro * 0.22), 1);
      }
    }
  };
  painters[T.DEEPSLATE_BRICKS] = makeBrickPainter('#42454f', '#2e3038', 2, false, 4230);
  painters[T.BRICKS] = makeBrickPainter('#a65846', '#cfc7ba', 4, false, 4240);
  painters[T.NETHER_BRICKS] = makeBrickPainter('#4e3638', '#2f2021', 4, false, 4250);
  painters[T.MUD_BRICKS] = makeBrickPainter('#8d6e56', '#6b513e', 2, false, 4300);

  painters[T.END_STONE] = (set, res = 16) => {
    const r = normRes(res);
    const endRamp = ['#ccc796', '#d6d1a1', '#e0dbac', '#eae5b8'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const vor = voronoiRes(u, v, 3, 4260);
        const macro = fbmRes(u, v, 3.0, 4261);
        const val = (1.0 - Math.min(1.0, vor.dist * 1.15)) * 0.44 + macro * 0.56;
        setPxRes(set, px, py, r, sampleSoftRamp64(endRamp, val), 1);
      }
    }
  };

  painters[T.QUARTZ_BLOCK] = (set, res = 16) => {
    const r = normRes(res);
    const quartzRamp = ['#e2ddd4', '#eae6de', '#f1ede6', '#f7f4ef'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const macro = fbmRes(u, v, 2.5, 4270);
        const border = Math.min(px, py, r - 1 - px, r - 1 - py) === 0 ? 0.15 : 0.72;
        setPxRes(set, px, py, r, sampleSoftRamp64(quartzRamp, macro * 0.45 + border * 0.55), 1);
      }
    }
  };

  painters[T.PRISMARINE] = (set, res = 16) => {
    const r = normRes(res);
    const prisRamp = ['#44786e', '#50877d', '#5c968b', '#6ba69b'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const vor = voronoiRes(u, v, 3, 4280);
        const macro = fbmRes(u, v, 3.0, 4281);
        const val = (1.0 - Math.min(1.0, vor.dist * 1.2)) * 0.48 + macro * 0.52;
        setPxRes(set, px, py, r, sampleSoftRamp64(prisRamp, val), 1);
      }
    }
  };
  painters[T.BLACKSTONE] = makeBrickPainter('#3a3640', '#25222a', 2, false, 4290);

  // Smooth Plasticized Ore Painter (chunky Bare Bones / Hytale mineral nuggets + preserved alpha = 0.94 on precious veins)
  const makeOrePainter = (
    gemMain: string,
    gemLight: string,
    gemDark: string,
    seed: number,
    isPreciousReflective: boolean,
    gemSpec: string = '#ffffff',
    bgBase: string = '#767a80'
  ): PainterFn => (set, res = 16) => {
    const r = normRes(res);
    const stoneRamp = buildNaturalSoftRamp(shadeColor(bgBase, 0.92), shadeColor(bgBase, 1.08), 0.12);
    const gemRamp = [gemDark, gemMain, gemLight, gemSpec];
    const clusters: Array<[number, number, number]> = [
      [0.50, 0.50, 0.145], // Central nugget cluster (covers UV [0.375..0.625] for protruding 3D nuggets)
      [0.22, 0.24, 0.095],
      [0.76, 0.25, 0.100],
      [0.24, 0.76, 0.095],
      [0.76, 0.77, 0.100],
      [0.50, 0.19, 0.072],
      [0.19, 0.50, 0.072],
      [0.81, 0.50, 0.072],
    ];

    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const strata = fbmRes(u, v * 1.3, 3.0, seed);
        let col = sampleSoftRamp64(stoneRamp, strata);
        let isOreVein = false;

        const inCentralWindow = isPreciousReflective && u >= 0.375 && u <= 0.625 && v >= 0.375 && v <= 0.625;
        let maxGem = 0;
        let minSocket = 999;

        for (const [cx, cy, rad] of clusters) {
          const d = Math.hypot(u - cx, v - cy);
          if (d < rad) {
            const gT = 1.0 - d / rad;
            if (gT > maxGem) maxGem = gT;
          } else {
            const sd = d - rad;
            if (sd < minSocket) minSocket = sd;
          }
        }

        if (inCentralWindow && maxGem < 0.38) {
          maxGem = 0.42;
        }

        if (maxGem > 0.05) {
          isOreVein = isPreciousReflective;
          const topHighlight = (u + v) < 1.0 ? 0.18 : -0.06;
          const facetVal = Math.max(0, Math.min(1, maxGem * 0.78 + topHighlight + 0.12));
          col = sampleSoftRamp64(gemRamp, facetVal);
        } else if (minSocket < 0.045) {
          col = shadeColor(col, 0.84);
        }

        setPxRes(set, px, py, r, col, isOreVein ? 0.94 : 1.0);
      }
    }
  };

  painters[T.COAL_ORE] = makeOrePainter('#2e3034', '#43464b', '#1f2024', 4410, false);
  painters[T.IRON_ORE] = makeOrePainter('#d8a780', '#f7e6d4', '#7a5234', 4420, true, '#ffffff');
  painters[T.GOLD_ORE] = makeOrePainter('#f7c424', '#fef08a', '#9c5d12', 4430, true, '#fffbeb');
  painters[T.DIAMOND_ORE] = makeOrePainter('#2eb5f5', '#a6ecff', '#0c6b9c', 4440, true, '#f0faff');
  painters[T.SILVER_ORE] = makeOrePainter('#d2dce6', '#f8fafc', '#576578', 4495, true, '#ffffff');
  painters[T.EMERALD_ORE] = makeOrePainter('#32b57d', '#73d9ac', '#208258', 4450, false);
  painters[T.LAPIS_ORE] = makeOrePainter('#3c6ad1', '#7098eb', '#264996', 4460, false);
  painters[T.REDSTONE_ORE] = makeOrePainter('#d44e4e', '#f08282', '#9c3232', 4470, false);
  painters[T.COPPER_ORE] = makeOrePainter('#d67854', '#eba082', '#4c8c72', 4480, false);
  painters[T.NETHER_QUARTZ_ORE] = makeOrePainter('#f0eae0', '#ffffff', '#cbc3b4', 4490, false, '#ffffff', '#6b524b');

  // Smooth Plasticized Metal & Mineral Blocks (glossy Bare Bones border + soft diagonal sheen)
  const makeMetalBlockPainter = (baseHex: string, seed: number): PainterFn => (set, res = 16) => {
    const r = normRes(res);
    const ramp = buildNaturalSoftRamp(shadeColor(baseHex, 0.90), shadeColor(baseHex, 1.12), 0.18);
    const borderCol = shadeColor(baseHex, 0.80);
    const hiBorder = shadeColor(baseHex, 1.14);
    const rimW = Math.max(1, Math.round(r / 16));

    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const sheen = Math.sin((u + v) * Math.PI * 1.5) * 0.5 + 0.5;
        const macro = fbmRes(u, v, 2.5, seed);
        let col = sampleSoftRamp64(ramp, sheen * 0.58 + macro * 0.42);

        const isTopLeftRim = (px < rimW || py < rimW) && px < r - rimW && py < r - rimW;
        const isBotRightRim = px >= r - rimW || py >= r - rimW;
        if (isBotRightRim) {
          col = lerpColor(col, borderCol, 0.65);
        } else if (isTopLeftRim) {
          col = lerpColor(col, hiBorder, 0.55);
        }
        setPxRes(set, px, py, r, col, 1);
      }
    }
  };

  painters[T.IRON_BLOCK] = makeMetalBlockPainter('#dce0e4', 4500);
  painters[T.GOLD_BLOCK] = makeMetalBlockPainter('#ecc43c', 4510);
  painters[T.DIAMOND_BLOCK] = makeMetalBlockPainter('#5ad8ce', 4520);
  painters[T.EMERALD_BLOCK] = makeMetalBlockPainter('#36c473', 4530);
  painters[T.LAPIS_BLOCK] = makeMetalBlockPainter('#3660c4', 4540);
  painters[T.REDSTONE_BLOCK] = makeMetalBlockPainter('#bc3026', 4550);
  painters[T.COPPER_BLOCK] = makeMetalBlockPainter('#c97558', 4560);
  painters[T.OXIDIZED_COPPER] = makeMetalBlockPainter('#5aa88c', 4570);
  painters[T.AMETHYST_BLOCK] = makeMetalBlockPainter('#8f68e3', 4580);
  painters[T.COAL_BLOCK] = makeMetalBlockPainter('#2a2c30', 4590);

  painters[T.NETHERRACK] = (set, res = 16) => {
    const r = normRes(res);
    const ramp = ['#361b1c', '#452122', '#542728', '#632e2e'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const vor = voronoiRes(u, v, 3, 4600);
        const macro = fbmRes(u, v, 3.0, 4601);
        const val = (1.0 - Math.min(1.0, vor.dist * 1.25)) * 0.45 + macro * 0.55;
        setPxRes(set, px, py, r, sampleSoftRamp64(ramp, val), 1);
      }
    }
  };

  painters[T.SOUL_SAND] = (set, res = 16) => {
    const r = normRes(res);
    const ramp = ['#3d2e24', '#4a382c', '#574335', '#634e3e'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const vor = voronoiRes(u, v, 3, 4610);
        const macro = fbmRes(u, v, 3.0, 4611);
        setPxRes(set, px, py, r, sampleSoftRamp64(ramp, (1.0 - vor.dist) * 0.4 + macro * 0.6), 1);
      }
    }
  };

  painters[T.GLOWSTONE] = (set, res = 16) => {
    const r = normRes(res);
    const ramp = ['#9e6318', '#cfa028', '#f0cf4a', '#fef39e'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const vor = voronoiRes(u, v, 3, 4620);
        const macro = fbmRes(u, v, 3.0, 4621);
        const val = (1.0 - Math.min(1.0, vor.dist * 1.2)) * 0.55 + macro * 0.45;
        setPxRes(set, px, py, r, sampleSoftRamp64(ramp, val), 1);
      }
    }
  };

  painters[T.SEA_LANTERN] = (set, res = 16) => {
    const r = normRes(res);
    const seaRamp = ['#73a8a2', '#92c4bd', '#b4ded8', '#d6f2ee', '#ebf9f7'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const edge = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2.0;
        const macro = fbmRes(u, v, 2.5, 4630);
        setPxRes(set, px, py, r, sampleSoftRamp64(seaRamp, (1.0 - edge * 0.72) * 0.76 + macro * 0.24), 1);
      }
    }
  };

  // Magma Block: dark volcanic crust plates separated by glowing yellow-orange-red magma veins
  painters[T.MAGMA_BLOCK] = (set, res = 16) => {
    const r = normRes(res);
    const magmaRamp = ['#2b1012', '#521818', '#b83214', '#f27816', '#ffc226', '#fff280'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const vor = voronoiRes(u, v, 3, 4641);
        const pulse = fbmRes(u, v, 3.0, 4643);
        const channel = Math.max(0, 1.0 - vor.edgeDist / 0.16);
        const val = channel > 0.1 ? Math.min(1, 0.35 + channel * 0.55 + pulse * 0.12) : pulse * 0.22;
        setPxRes(set, px, py, r, sampleSoftRamp64(magmaRamp, val), 1);
      }
    }
  };

  // Smooth Bare Bones Glass with crisp beveled frame and diagonal specular glints
  painters[T.GLASS] = (set, res = 16) => {
    const r = normRes(res);
    const rim = Math.max(1, Math.round(r / 16));
    for (let py = 0; py < r; py++) {
      for (let px = 0; px < r; px++) {
        const borderDist = Math.min(px, py, r - 1 - px, r - 1 - py);
        const u = (px + 0.5) / r;
        const v = (py + 0.5) / r;
        const glint1 = Math.abs(u + v - 0.44) < 0.065 && u >= 0.12 && u <= 0.34;
        const glint2 = Math.abs(u + v - 0.66) < 0.050 && u >= 0.20 && u <= 0.42;
        if (borderDist < rim) {
          const isTopLeft = px < rim || py < rim;
          setPxRes(set, px, py, r, isTopLeft ? '#bfd4e6' : '#96aec2', 1);
        } else if (glint1 || glint2) {
          setPxRes(set, px, py, r, '#eef7fd', 1);
        } else {
          setPxRes(set, px, py, r, '#d6e9f7', 0);
        }
      }
    }
  };

  painters[T.CRAFTING_TOP] = (set, res = 16) => {
    const r = normRes(res);
    const woodRamp = buildNaturalSoftRamp('#8e6338', '#b07d4a', 0.14);
    const frameRamp = buildNaturalSoftRamp('#5c3c1e', '#744e28', 0.14);
    const borderW = Math.max(1, Math.round(r * 0.12));
    const g1 = Math.round(r * 0.35);
    const g2 = Math.round(r * 0.65);

    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const border = px < borderW || py < borderW || px >= r - borderW || py >= r - borderW;
        const grid = !border && (px === g1 || px === g2 || py === g1 || py === g2);
        const grain = smoothNoiseRes(u, v, 3.0, 4660);
        if (border) {
          setPxRes(set, px, py, r, sampleSoftRamp64(frameRamp, grain), 1);
        } else if (grid) {
          setPxRes(set, px, py, r, '#4c3018', 1);
        } else {
          setPxRes(set, px, py, r, sampleSoftRamp64(woodRamp, grain), 1);
        }
      }
    }
  };

  painters[T.CRAFTING_SIDE] = (set, res = 16) => {
    const r = normRes(res);
    painters[T.OAK_PLANKS](set, r);
    const rimH = Math.max(3, Math.round(r * 0.25));
    const rimRamp = buildNaturalSoftRamp('#6e4825', '#875c30', 0.14);
    for (let py = 0; py < rimH; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const grain = smoothNoiseRes(u, v, 3.0, 4670);
        setPxRes(set, px, py, r, py === rimH - 1 ? '#4c3018' : sampleSoftRamp64(rimRamp, grain), 1);
      }
    }
    const toolX1 = Math.round(r * 0.31);
    const toolX2 = Math.round(r * 0.66);
    const toolY0 = Math.round(r * 0.34);
    const toolY1 = Math.round(r * 0.72);
    const w = Math.max(0, Math.floor(r / 32));
    for (let py = toolY0; py <= toolY1; py++) {
      for (let dx = -w; dx <= w; dx++) {
        setPxRes(set, toolX1 + dx, py, r, '#c4ced9', 1);
        setPxRes(set, toolX2 + dx, py, r, '#5d6b7d', 1);
      }
    }
  };

  painters[T.FURNACE_SIDE] = (set, res = 16) => {
    const r = normRes(res);
    painters[T.COBBLESTONE](set, r);
    const x0 = Math.round(r * 0.25);
    const x1 = Math.round(r * 0.75) - 1;
    const y0 = Math.round(r * 0.22);
    const yMid = Math.round(r * 0.50);
    const y1 = Math.round(r * 0.81);
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        if (py === yMid) {
          setPxRes(set, px, py, r, '#5a5d62', 1);
        } else if (py > yMid) {
          const glow = smoothNoiseRes((px + 0.5) / r, (py + 0.5) / r, 4.0, 4680);
          setPxRes(set, px, py, r, lerpColor('#c24929', '#ed8934', glow), 1);
        } else {
          setPxRes(set, px, py, r, '#2c2e33', 1);
        }
      }
    }
  };

  painters[T.BOOKSHELF] = (set, res = 16) => {
    const r = normRes(res);
    const bookColors = ['#993834', '#3d7348', '#38598c', '#9e702e', '#6b4087', '#32706a'];
    const woodRamp = buildNaturalSoftRamp('#967545', '#b59058', 0.14);
    const topBand = Math.max(2, Math.round(r * 0.12));
    const midY0 = Math.round(r * 0.44);
    const midY1 = Math.round(r * 0.56);
    const spineW = Math.max(2, Math.round(r / 8));

    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const grain = smoothNoiseRes(u, v, 3.0, 4690);
        if (py < topBand || py >= r - topBand || (py >= midY0 && py < midY1) || px < 1 || px >= r - 1) {
          setPxRes(set, px, py, r, sampleSoftRamp64(woodRamp, grain), 1);
        } else {
          const spineIdx = Math.floor(px / spineW) + (py >= midY1 ? 3 : 0);
          const baseBook = bookColors[spineIdx % bookColors.length];
          const isSpineEdge = px % spineW === 0;
          setPxRes(set, px, py, r, isSpineEdge ? shadeColor(baseBook, 0.85) : baseBook, 1);
        }
      }
    }
  };

  painters[T.CHEST_SIDE] = (set, res = 16) => {
    const r = normRes(res);
    const woodRamp = buildNaturalSoftRamp('#8e5e2a', '#ad763a', 0.15);
    const rim = Math.max(1, Math.round(r / 16));
    const lidY = Math.round(r * 0.32);
    const lx0 = Math.round(r * 0.43);
    const lx1 = Math.round(r * 0.56);
    const ly0 = Math.round(r * 0.25);
    const ly1 = Math.round(r * 0.45);

    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const isRim = px < rim || py < rim || px >= r - rim || py >= r - rim || Math.abs(py - lidY) < rim;
        const isLatch = px >= lx0 && px <= lx1 && py >= ly0 && py <= ly1;
        const grain = smoothNoiseRes(u, v, 3.0, 4700);
        if (isLatch) {
          setPxRes(set, px, py, r, lerpColor('#cca32b', '#edc751', grain), 1);
        } else if (isRim) {
          setPxRes(set, px, py, r, '#4a2f16', 1);
        } else {
          setPxRes(set, px, py, r, sampleSoftRamp64(woodRamp, grain), 1);
        }
      }
    }
  };

  painters[T.TNT_SIDE] = (set, res = 16) => {
    const r = normRes(res);
    const redRamp = ['#a82e2e', '#b53636', '#c23d3d', '#cf4646'];
    const bandY0 = Math.round(r * 0.34);
    const bandY1 = Math.round(r * 0.66);
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const stickPhase = Math.sin((u * 4.0 % 1.0) * Math.PI);
        if (py >= bandY0 && py <= bandY1) {
          const isText = py >= bandY0 + 1 && py <= bandY1 - 1 && (Math.abs(u - 0.22) < 0.04 || Math.abs(u - 0.45) < 0.04 || Math.abs(u - 0.56) < 0.04 || Math.abs(u - 0.78) < 0.04);
          setPxRes(set, px, py, r, isText ? '#27272a' : '#ebe7df', 1);
        } else {
          setPxRes(set, px, py, r, sampleSoftRamp64(redRamp, stickPhase * 0.75 + 0.15), 1);
        }
      }
    }
  };

  painters[T.TNT_TOP] = (set, res = 16) => {
    const r = normRes(res);
    const redRamp = ['#9e2a2a', '#ad3232', '#bd3c3c', '#c94646'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const d = Math.hypot(u - 0.5, v - 0.5);
        const n = fbmRes(u, v, 3.0, 4720);
        if (d < 0.15) {
          setPxRes(set, px, py, r, '#323236', 1);
        } else {
          setPxRes(set, px, py, r, sampleSoftRamp64(redRamp, n), 1);
        }
      }
    }
  };

  painters[T.WOOL] = (set, res = 16) => {
    const r = normRes(res);
    const woolRamp = ['#e3e8ee', '#e8edf2', '#edf1f5', '#f2f5f8', '#f7f9fb'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const macro = fbmRes(u, v, 3.0, 4730);
        const weave = ((px + py) & 1) * 0.14;
        setPxRes(set, px, py, r, sampleSoftRamp64(woolRamp, macro * 0.8 + weave), 1);
      }
    }
  };

  painters[T.CONCRETE] = (set, res = 16) => {
    const r = normRes(res);
    const concRamp = ['#d5d9de', '#dadde2', '#dfe2e6', '#e4e7eb'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const macro = fbmRes(u, v, 2.5, 4740);
        setPxRes(set, px, py, r, sampleSoftRamp64(concRamp, macro), 1);
      }
    }
  };

  painters[T.HAY_SIDE] = (set, res = 16) => {
    const r = normRes(res);
    const hayRamp = ['#ba8f2a', '#c79c32', '#d4a93a', '#e0b744'];
    const s1 = Math.round(r * 0.25);
    const s2 = Math.round(r * 0.70);
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      const isStrap = py === s1 || py === s2;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const straw = smoothNoiseRes(u, v, 4.0, 4750);
        setPxRes(set, px, py, r, isStrap ? '#9e3028' : sampleSoftRamp64(hayRamp, straw), 1);
      }
    }
  };

  painters[T.PUMPKIN_SIDE] = (set, res = 16) => {
    const r = normRes(res);
    const pumpRamp = ['#b35717', '#c2611d', '#cf6c23', '#dc772b'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const rib = Math.sin((u * 4.0 % 1.0) * Math.PI);
        const macro = fbmRes(u, v, 2.5, 4760);
        setPxRes(set, px, py, r, sampleSoftRamp64(pumpRamp, rib * 0.72 + macro * 0.28), 1);
      }
    }
  };

  painters[T.HONEYCOMB] = (set, res = 16) => {
    const r = normRes(res);
    const honeyRamp = ['#c97e1b', '#d98c23', '#e69a2c', '#f2aa38'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const vor = voronoiRes(u, v, 3, 4770);
        const cell = Math.max(0, Math.min(1, 1.0 - vor.dist * 1.4));
        setPxRes(set, px, py, r, sampleSoftRamp64(honeyRamp, cell), 1);
      }
    }
  };

  painters[T.SLIME_BLOCK] = (set, res = 16) => {
    const r = normRes(res);
    const slimeRamp = ['#52ad67', '#61bd76', '#70cc85', '#82d996'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const core = u >= 0.25 && u <= 0.75 && v >= 0.25 && v <= 0.75 ? 0.28 : 0.74;
        const macro = fbmRes(u, v, 2.5, 4780);
        setPxRes(set, px, py, r, sampleSoftRamp64(slimeRamp, core * 0.68 + macro * 0.32), 1);
      }
    }
  };

  painters[T.RAIL] = (set, res = 16) => {
    const r = normRes(res);
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      const isTie = (v * 4.0) % 1.0 > 0.35 && (v * 4.0) % 1.0 < 0.65;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const isRail = Math.abs(u - 0.23) < 0.06 || Math.abs(u - 0.77) < 0.06;
        if (isRail) setPxRes(set, px, py, r, '#9aa8b8', 1);
        else if (isTie && u >= 0.12 && u <= 0.88) setPxRes(set, px, py, r, '#78502c', 1);
        else setPxRes(set, px, py, r, '#000000', 0);
      }
    }
  };

  painters[T.LADDER] = (set, res = 16) => {
    const r = normRes(res);
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      const isRung = (v * 4.0) % 1.0 > 0.35 && (v * 4.0) % 1.0 < 0.65;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const isPole = Math.abs(u - 0.19) < 0.06 || Math.abs(u - 0.81) < 0.06;
        if (isPole || (isRung && u >= 0.14 && u <= 0.86)) setPxRes(set, px, py, r, '#94673a', 1);
        else setPxRes(set, px, py, r, '#000000', 0);
      }
    }
  };

  painters[T.IRON_BARS] = (set, res = 16) => {
    const r = normRes(res);
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const bar =
          Math.abs(u - 0.21) < 0.05 ||
          Math.abs(u - 0.50) < 0.055 ||
          Math.abs(u - 0.79) < 0.05 ||
          v < 0.07 ||
          Math.abs(v - 0.50) < 0.045 ||
          v > 0.93;
        setPxRes(set, px, py, r, bar ? '#8b99a8' : '#000000', bar ? 1 : 0);
      }
    }
  };

  painters[T.LANTERN] = (set, res = 16) => {
    const r = normRes(res);
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        if (u >= 0.43 && u <= 0.57 && v >= 0.12 && v <= 0.29) {
          setPxRes(set, px, py, r, '#475569', 1);
        } else if (u >= 0.30 && u <= 0.70 && v >= 0.29 && v <= 0.88) {
          const frame = u < 0.37 || u > 0.63 || v < 0.36 || v > 0.81;
          const glow = Math.max(0, 1.0 - Math.hypot(u - 0.5, v - 0.58) / 0.28);
          setPxRes(set, px, py, r, frame ? '#334155' : lerpColor('#e08e26', '#fce57e', glow), 1);
        } else {
          setPxRes(set, px, py, r, '#000000', 0);
        }
      }
    }
  };

  painters[T.SAPLING] = (set, res = 16) => {
    paintDetailedFlora32(set, '#497d28', '#73ad44', 4830, 'SAPLING', normRes(res));
  };

  const makeCoralPainter = (colMain: string, colLight: string): PainterFn => (set, res = 16) => {
    const r = normRes(res);
    const ramp = buildNaturalSoftRamp(colMain, colLight, 0.20);
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const dx = (u - 0.5) / 0.42;
        const dy = (v - 0.56) / 0.42;
        const rad = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx);
        const branchWave = Math.cos(angle * 7.0 + Math.sin(rad * 4.0) * 0.8) * 0.5 + 0.5;
        if (rad < 0.94 && (rad < 0.35 || branchWave > 0.42) && v <= 0.96) {
          setPxRes(set, px, py, r, sampleSoftRamp64(ramp, (1.0 - v) * 0.65 + branchWave * 0.35), 1);
        } else {
          setPxRes(set, px, py, r, '#000000', 0);
        }
      }
    }
  };
  painters[T.TUBE_CORAL] = makeCoralPainter('#3666d4', '#6999f0');
  painters[T.BRAIN_CORAL] = makeCoralPainter('#c73e7f', '#eb7bb0');
  painters[T.BUBBLE_CORAL] = makeCoralPainter('#8640c7', '#b57ceb');
  painters[T.FIRE_CORAL] = makeCoralPainter('#c73b3b', '#eb7575');
  painters[T.HORN_CORAL] = makeCoralPainter('#c49021', '#ebc252');
  painters[T.DEAD_CORAL] = makeCoralPainter('#6e7b8a', '#96a3b3');

  painters[T.BAMBOO_STALK] = (set, res = 16) => {
    const r = normRes(res);
    const stalkRamp = ['#446b1f', '#527e26', '#61912f', '#72a339', '#83b544'];
    const nodeStep = Math.max(4, Math.round(r / 4));
    for (let py = 0; py < r; py++) {
      const isNode = py % nodeStep === 0;
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        if (u >= 0.37 && u <= 0.63) {
          const cyl = 1.0 - Math.abs(u - 0.5) / 0.14;
          setPxRes(set, px, py, r, isNode ? '#3a5919' : sampleSoftRamp64(stalkRamp, cyl), 1);
        } else if ((Math.abs(v - 0.22) < 0.05 || Math.abs(v - 0.59) < 0.05) && u >= 0.18 && u <= 0.82) {
          setPxRes(set, px, py, r, '#72a339', 1);
        } else {
          setPxRes(set, px, py, r, '#000000', 0);
        }
      }
    }
  };

  painters[T.BERRY_BUSH] = (set, res = 16) => {
    paintDetailedFlora32(set, '#40631a', '#c23636', 4910, 'BERRY_SHRUB', normRes(res));
  };

  painters[T.CROPS_WHEAT] = (set, res = 16) => {
    const r = normRes(res);
    const wheatRamp = ['#855a1e', '#9e7026', '#b88630', '#d19d3a', '#e6b74c', '#f2db79'];
    for (let py = 0; py < r; py++) {
      for (let px = 0; px < r; px++) setPxRes(set, px, py, r, '#000000', 0);
    }
    const stalks = [0.12, 0.25, 0.37, 0.50, 0.63, 0.75, 0.88];
    for (let i = 0; i < stalks.length; i++) {
      const bx = stalks[i] * r;
      const topY = Math.round((0.14 + (i % 3) * 0.06) * r);
      for (let py = topY; py < r; py++) {
        const t = 1.0 - (py - topY) / Math.max(1, r - 1 - topY);
        const sx = Math.round(bx + Math.sin((1 - t) * 2.5 + i) * (r * 0.025));
        const col = sampleSoftRamp64(wheatRamp, t);
        setPxRes(set, sx, py, r, col, 1);
        if (py <= topY + Math.round(r * 0.24) && r >= 32) {
          setPxRes(set, sx + 1, py, r, shadeColor(col, 0.93), 1);
        }
      }
    }
  };

  painters[T.NETHER_FUNGUS] = (set, res = 16) => {
    paintDetailedFlora32(set, '#a31f1f', '#f97316', 4930, 'FUNGUS', normRes(res));
  };

  painters[T.COBWEB] = (set, res = 16) => {
    const r = normRes(res);
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const rad = Math.hypot(u - 0.5, v - 0.5);
        const eps = Math.max(0.032, 0.6 / r);
        const spoke =
          Math.abs(u - v) < eps ||
          Math.abs(u + v - 1.0) < eps ||
          Math.abs(u - 0.5) < eps ||
          Math.abs(v - 0.5) < eps;
        const ring = Math.abs(rad - 0.19) < eps || Math.abs(rad - 0.38) < eps;
        setPxRes(set, px, py, r, spoke || ring ? '#e4eaf0' : '#000000', spoke || ring ? 1 : 0);
      }
    }
  };

  painters[T.RED_MUSHROOM_CAP] = (set, res = 16) => {
    const r = normRes(res);
    const redCapRamp = ['#a82c2c', '#b83535', '#c73f3f', '#d44c4c'];
    const spots: Array<[number, number, number]> = [
      [0.25, 0.25, 0.095],
      [0.70, 0.31, 0.10],
      [0.37, 0.69, 0.09],
      [0.75, 0.72, 0.085],
    ];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        let col = sampleSoftRamp64(redCapRamp, fbmRes(u, v, 2.5, 4950));
        for (const [cx, cy, rad] of spots) {
          if (Math.hypot(u - cx, v - cy) < rad) {
            col = '#f2efe8';
            break;
          }
        }
        setPxRes(set, px, py, r, col, 1);
      }
    }
  };

  painters[T.BROWN_MUSHROOM_CAP] = (set, res = 16) => {
    const r = normRes(res);
    const brownCapRamp = ['#734c2e', '#7e5534', '#895e3b', '#966842'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        setPxRes(set, px, py, r, sampleSoftRamp64(brownCapRamp, fbmRes(u, v, 2.5, 4960)), 1);
      }
    }
  };

  painters[T.DRIED_KELP_BLOCK] = (set, res = 16) => {
    const r = normRes(res);
    const kelpRamp = ['#2a3a22', '#314328', '#394d2f', '#425737'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const tie = Math.abs(u - 0.5) < 0.06 || Math.abs(v - 0.5) < 0.06;
        setPxRes(set, px, py, r, tie ? '#ccc5b8' : sampleSoftRamp64(kelpRamp, fbmRes(u, v, 3.0, 4970)), 1);
      }
    }
  };

  painters[T.SCULK] = (set, res = 16) => {
    const r = normRes(res);
    const sculkRamp = ['#0e2a3d', '#123850', '#184b68', '#226582', '#328ca8'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        setPxRes(set, px, py, r, sampleSoftRamp64(sculkRamp, fbmRes(u, v, 3.2, 4980)), 1);
      }
    }
  };

  painters[T.PORTAL] = (set, res = 16) => {
    const r = normRes(res);
    const portalRamp = ['#6327a6', '#7733bf', '#8d44d4', '#a35be6', '#ba7af5'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const dx = (u - 0.5) * 2.0;
        const dy = (v - 0.5) * 2.0;
        const swirl = Math.sin(Math.atan2(dy, dx) * 3.0 + Math.hypot(dx, dy) * 7.5) * 0.5 + 0.5;
        setPxRes(set, px, py, r, sampleSoftRamp64(portalRamp, swirl), 1);
      }
    }
  };

  // ============================================================================
  // ADAPTIVE INFERNO / ABYSSAL / CRIMSON / CORPSE TILES (109, 500..558)
  // Smooth plasticized Hytale x Bare Bones finish across 16x16 / 32x32 / 64x64
  // ============================================================================

  const distToSegNorm = (u: number, v: number, x0: number, y0: number, x1: number, y1: number) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const lenSq = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((u - x0) * dx + (v - y0) * dy) / lenSq));
    return { dist: Math.hypot(u - (x0 + t * dx), v - (y0 + t * dy)), t };
  };

  // 109: Infernal Obsidian (deep midnight-blue glassy surface with subtle violet conchoidal sheen)
  painters[109] = (set, res = 16) => {
    const r = normRes(res);
    const obsidianRamp = ['#030612', '#060c1f', '#0a132c', '#120e28', '#191336'];
    const fissures: Array<[number, number, number, number]> = [
      [0.14, 0.22, 0.58, 0.48],
      [0.54, 0.19, 0.82, 0.42],
      [0.22, 0.66, 0.60, 0.86],
    ];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const n = fbmRes(u, v, 2.8, 1093);
        let minD = 999;
        for (const [x0, y0, x1, y1] of fissures) {
          const d = distToSegNorm(u, v, x0, y0, x1, y1).dist;
          if (d < minD) minD = d;
        }
        const col = minD < 0.03 ? '#15102b' : sampleSoftRamp64(obsidianRamp, n * 0.85 + 0.1);
        setPxRes(set, px, py, r, col, 1);
      }
    }
  };

  // 500: Inferno Portal (ruby-wine vortex with translucent plasma alpha)
  painters[500] = (set, res = 16) => {
    const r = normRes(res);
    const portalRamp = ['#380512', '#6e0b22', '#ab1535', '#e33b48', '#ff9466'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const dx = u - 0.5;
        const dy = v - 0.5;
        const rad = Math.hypot(dx, dy) * 2.0;
        const ang = Math.atan2(dy, dx);
        const energy = Math.sin(ang * 3.0 - rad * 9.0) * 0.35 + Math.cos(ang * 5.0 + rad * 6.0) * 0.25 + 0.5;
        const val = Math.max(0, Math.min(1, energy + (rad < 0.2 ? 0.3 : 0)));
        const alpha = Math.max(0.54, Math.min(0.86, 0.56 + val * 0.28));
        setPxRes(set, px, py, r, sampleSoftRamp64(portalRamp, val), alpha);
      }
    }
  };

  // 501: Lava Infernal (smooth periodic convection cells, 100% seamless)
  painters[501] = (set, res = 16) => {
    const r = normRes(res);
    const lavaRamp = ['#5c120b', '#9e210e', '#d94512', '#f77d16', '#ffc629', '#fff7a8'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      const ay = v * Math.PI * 2.0;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const ax = u * Math.PI * 2.0;
        const vor = voronoiRes(u + Math.sin(ay) * 0.06, v + Math.cos(ax) * 0.06, 3, 5011);
        const stream = Math.sin(ax * 2.0 + ay * 2.0) * 0.5 + 0.5;
        const vein = Math.max(0, 1.0 - vor.edgeDist / 0.22);
        const heat = Math.max(0, Math.min(1, 0.35 + vein * 0.45 + stream * 0.22 - (1.0 - Math.min(1, vor.dist * 1.4)) * 0.22));
        setPxRes(set, px, py, r, sampleSoftRamp64(lavaRamp, heat), 1);
      }
    }
  };

  // 502 & 522 & 551..558: Hellstone & Explosive Hellstone variants
  const hellstoneRamp = ['#2f323a', '#393d46', '#434853', '#4e5461', '#5a616f'];
  const paintExplosiveHellstone = (
    set: PixelSetter,
    res: number,
    cracks: ReadonlyArray<[number, number, number, number]>,
    seed: number
  ) => {
    const lavaCrackRamp = ['#9e2412', '#e65217', '#ff9422', '#ffd147'];
    for (let py = 0; py < res; py++) {
      const v = (py + 0.5) / res;
      for (let px = 0; px < res; px++) {
        const u = (px + 0.5) / res;
        const baseN = fbmRes(u, v, 3.0, seed);
        const vor = voronoiRes(u, v, 3, 5022);
        let col = sampleSoftRamp64(hellstoneRamp, baseN * 0.65 + (1.0 - Math.min(1, vor.dist * 1.2)) * 0.35);

        let minRatio = 999;
        let tip = 0;
        for (const [x0, y0, x1, y1] of cracks) {
          const resSeg = distToSegNorm(u, v, x0, y0, x1, y1);
          const taper = Math.sin(resSeg.t * Math.PI);
          const hw = 0.014 + 0.020 * taper;
          const ratio = resSeg.dist / hw;
          if (ratio < minRatio) {
            minRatio = ratio;
            tip = taper;
          }
        }

        if (minRatio < 1.0 && tip > 0.12) {
          col = sampleSoftRamp64(lavaCrackRamp, (1.0 - minRatio) * 0.65 + tip * 0.35);
        } else if (minRatio < 1.75) {
          col = '#22252c';
        }
        setPxRes(set, px, py, res, col, 1);
      }
    }
  };

  painters[502] = (set, res = 16) => paintExplosiveHellstone(set, normRes(res), [], 5020);
  painters[522] = (set, res = 16) => paintExplosiveHellstone(set, normRes(res), [[0.13, 0.23, 0.59, 0.34], [0.44, 0.70, 0.88, 0.83], [0.16, 0.76, 0.34, 0.58]], 5028);
  painters[551] = (set, res = 16) => paintExplosiveHellstone(set, normRes(res), [[0.14, 0.83, 0.86, 0.17], [0.52, 0.48, 0.78, 0.69]], 5510);
  painters[552] = (set, res = 16) => paintExplosiveHellstone(set, normRes(res), [[0.17, 0.20, 0.52, 0.52], [0.83, 0.23, 0.52, 0.52], [0.52, 0.52, 0.45, 0.88]], 5520);
  painters[553] = (set, res = 16) => paintExplosiveHellstone(set, normRes(res), [[0.14, 0.16, 0.47, 0.34], [0.47, 0.34, 0.28, 0.61], [0.28, 0.61, 0.86, 0.89]], 5530);
  painters[554] = (set, res = 16) => paintExplosiveHellstone(set, normRes(res), [[0.16, 0.20, 0.84, 0.80], [0.81, 0.17, 0.19, 0.83], [0.50, 0.50, 0.77, 0.42]], 5540);
  painters[555] = (set, res = 16) => paintExplosiveHellstone(set, normRes(res), [[0.11, 0.22, 0.73, 0.19], [0.17, 0.48, 0.89, 0.45], [0.13, 0.75, 0.84, 0.73]], 5550);
  painters[556] = (set, res = 16) => paintExplosiveHellstone(set, normRes(res), [[0.45, 0.47, 0.16, 0.19], [0.45, 0.47, 0.86, 0.25], [0.45, 0.47, 0.72, 0.89], [0.45, 0.47, 0.11, 0.56]], 5560);
  painters[557] = (set, res = 16) => paintExplosiveHellstone(set, normRes(res), [[0.16, 0.41, 0.34, 0.22], [0.34, 0.22, 0.83, 0.38], [0.19, 0.64, 0.41, 0.81], [0.41, 0.81, 0.86, 0.61]], 5570);
  painters[558] = (set, res = 16) => paintExplosiveHellstone(set, normRes(res), [[0.11, 0.17, 0.89, 0.34], [0.39, 0.31, 0.45, 0.58], [0.13, 0.56, 0.73, 0.66], [0.45, 0.58, 0.28, 0.86], [0.73, 0.66, 0.81, 0.89]], 5580);

  // 503 & 504: Dark Basalt Top & Side
  painters[503] = (set, res = 16) => {
    const r = normRes(res);
    const basaltRamp = ['#2b2d32', '#35383e', '#41454c', '#4e5259'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const vor = voronoiRes(u, v, 3, 5030);
        const col = vor.edgeDist < 0.08 ? '#25272b' : sampleSoftRamp64(basaltRamp, (1.0 - vor.dist) * 0.5 + fbmRes(u, v, 2.5, 5031) * 0.5);
        setPxRes(set, px, py, r, col, 1);
      }
    }
  };
  painters[504] = (set, res = 16) => {
    const r = normRes(res);
    const basaltRamp = ['#2c2f34', '#383b41', '#454950', '#545860'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const ridge = Math.sin(u * Math.PI * 8.0) * 0.5 + 0.5;
        const val = ridge * 0.6 + fbmRes(u, v * 0.5, 2.5, 5041) * 0.4;
        setPxRes(set, px, py, r, sampleSoftRamp64(basaltRamp, val), 1);
      }
    }
  };

  // 505 & 506: Crimson Log Top & Side (rich brown bark with subtle crimson accents)
  painters[505] = (set, res = 16) => {
    const r = normRes(res);
    const barkRamp = ['#3b2416', '#4a2e1b', '#5a3822'];
    const ringRamp = ['#4b2f1d', '#5c3a24', '#6d462c'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const dist = Math.hypot((u - 0.5) * 2, (v - 0.5) * 2) * 0.68 + Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 0.64;
        const n = fbmRes(u, v, 3.0, 5050);
        if (dist > 0.85) {
          setPxRes(set, px, py, r, dist > 0.90 && Math.abs(u - 0.25) < 0.08 ? '#c72227' : sampleSoftRamp64(barkRamp, n), 1);
        } else {
          const ring = Math.sin(dist * Math.PI * 5.0) * 0.5 + 0.5;
          setPxRes(set, px, py, r, sampleSoftRamp64(ringRamp, ring * 0.65 + n * 0.35), 1);
        }
      }
    }
  };
  painters[506] = (set, res = 16) => {
    const r = normRes(res);
    const barkRamp = ['#362012', '#452a19', '#573620', '#664128'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const ridge = Math.sin(u * Math.PI * 8.0 + Math.sin(v * Math.PI * 2) * 0.6) * 0.5 + 0.5;
        const isVein = (Math.hypot((u - 0.23) * 2.5, v - 0.20) < 0.08) || (Math.hypot((u - 0.72) * 2.5, v - 0.75) < 0.08);
        setPxRes(set, px, py, r, isVein ? '#cc252a' : sampleSoftRamp64(barkRamp, ridge * 0.65 + fbmRes(u, v * 0.4, 3.0, 5061) * 0.35), 1);
      }
    }
  };

  // 507 & 533: Crimson Canopy
  const paintCrimsonCanopy = (set: PixelSetter, res: number, bakeSilhouette: boolean) => {
    const canopyRamp = ['#4a090d', '#7d1216', '#ad2018', '#db4b14', '#f77818'];
    for (let py = 0; py < res; py++) {
      const v = (py + 0.5) / res;
      for (let px = 0; px < res; px++) {
        const u = (px + 0.5) / res;
        if (bakeSilhouette) {
          const rad = Math.hypot((u - 0.5) * 2, (v - 0.5) * 2);
          const lobe = 0.86 + 0.14 * Math.cos(Math.atan2(v - 0.5, u - 0.5) * 8.0);
          if (rad > lobe) {
            setPxRes(set, px, py, res, '#300508', 0);
            continue;
          }
        }
        const vor = voronoiRes(u, v, 3, 5072);
        const macro = fbmRes(u, v, 3.0, 5074);
        const relief = (1.0 - Math.min(1, vor.dist * 1.35)) * 0.58 + macro * 0.42;
        setPxRes(set, px, py, res, sampleSoftRamp64(canopyRamp, relief), 1);
      }
    }
  };
  painters[507] = (set, res = 16) => paintCrimsonCanopy(set, normRes(res), false);
  painters[533] = (set, res = 16) => paintCrimsonCanopy(set, normRes(res), true);

  // 508: Volcanic Ash Sand
  painters[508] = (set, res = 16) => {
    const r = normRes(res);
    const ashRamp = ['#524942', '#61574f', '#6e635a', '#7a6f65'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const ripple = Math.sin((u * 1.5 + v * 2.5) * Math.PI * 2.0) * 0.5 + 0.5;
        setPxRes(set, px, py, r, sampleSoftRamp64(ashRamp, ripple * 0.4 + fbmRes(u, v, 3.0, 5082) * 0.6), 1);
      }
    }
  };

  // 509: Sulfur Crust
  painters[509] = (set, res = 16) => {
    const r = normRes(res);
    const sulfurRamp = ['#383028', '#5e4320', '#966b22', '#c29434', '#d6aa42'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const vor = voronoiRes(u, v, 3, 5092);
        const crust = fbmRes(u, v, 2.8, 5091) * 0.6 + (1.0 - Math.min(1, vor.dist * 1.2)) * 0.4;
        setPxRes(set, px, py, r, sampleSoftRamp64(sulfurRamp, crust), 1);
      }
    }
  };

  // 510: Sulfur Liquid
  painters[510] = (set, res = 16) => {
    const r = normRes(res);
    const liqRamp = ['#6e5018', '#967724', '#bfa12e', '#d9bf3b', '#f2d868'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      const ay = v * Math.PI * 2.0;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const ax = u * Math.PI * 2.0;
        const flow = Math.sin(ax * 2.0 + Math.cos(ay * 2.0)) * 0.25 + Math.cos(ay * 3.0 - Math.sin(ax * 2.0)) * 0.25 + 0.5;
        setPxRes(set, px, py, r, sampleSoftRamp64(liqRamp, flow * 0.65 + fbmRes(u, v, 2.5, 5101) * 0.35), 1);
      }
    }
  };

  // 511 & 512: Petrified Bone
  const paintPetrifiedBone = (set: PixelSetter, res: number, seed: number) => {
    const boneRamp = ['#4b4f57', '#8b9099', '#cfd3d8', '#e0e3e8'];
    for (let py = 0; py < res; py++) {
      const v = (py + 0.5) / res;
      for (let px = 0; px < res; px++) {
        const u = (px + 0.5) / res;
        const vor = voronoiRes(u, v, 3, seed);
        const spot = vor.dist < 0.16 && vor.id < 0.45 ? 0.15 : 0.82;
        setPxRes(set, px, py, res, sampleSoftRamp64(boneRamp, spot * 0.72 + fbmRes(u, v, 2.5, seed + 1) * 0.28), 1);
      }
    }
  };
  painters[511] = (set, res = 16) => paintPetrifiedBone(set, normRes(res), 5110);
  painters[512] = (set, res = 16) => paintPetrifiedBone(set, normRes(res), 5120);

  // 513: Abyssal Crystal (smooth translucent cyan-pastel 3D gradient)
  painters[513] = (set, res = 16) => {
    const r = normRes(res);
    const ramp = ['#63b8f2', '#7ed4ff', '#b0ecff', '#d6f7ff'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const grad = (1.0 - v) * 0.65 + (1.0 - u) * 0.35;
        setPxRes(set, px, py, r, sampleSoftRamp64(ramp, grad), 0.78);
      }
    }
  };

  // 514: Crystallized Quartz (pure pastel iridescent white)
  painters[514] = (set, res = 16) => {
    const r = normRes(res);
    const tones = ['#ebfaff', '#f4ecff', '#ffedf7', '#ebfff6', '#fff3eb'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const t = Math.sin((u + v) * Math.PI * 2.0) * 0.5 + 0.5;
        setPxRes(set, px, py, r, lerpColor('#ffffff', sampleSoftRamp64(tones, t), 0.55), 1);
      }
    }
  };

  // 516: Crimson Fungi
  painters[516] = (set, res = 16) => {
    paintDetailedFlora32(set, '#992222', '#db5e32', 5160, 'FUNGUS_CRIMSON', normRes(res));
  };

  // 517: Geothermal Rock
  painters[517] = (set, res = 16) => {
    const r = normRes(res);
    const rockRamp = ['#322d2b', '#423b37', '#524944', '#665445'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const fD = Math.min(
          distToSegNorm(u, v, 0.17, 0.27, 0.45, 0.20).dist,
          distToSegNorm(u, v, 0.55, 0.42, 0.83, 0.33).dist,
          distToSegNorm(u, v, 0.23, 0.70, 0.65, 0.62).dist
        );
        const col = fD < 0.028 ? '#96472b' : fD < 0.055 ? '#6e5230' : sampleSoftRamp64(rockRamp, fbmRes(u, v, 3.0, 5173));
        setPxRes(set, px, py, r, col, 1);
      }
    }
  };

  // 518: Crimson Sand
  painters[518] = (set, res = 16) => {
    const r = normRes(res);
    const sandRamp = ['#6b4d40', '#7c5d4f', '#8e6e5f', '#a18171', '#b09180'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const dune = Math.sin((u * 1.4 + v * 2.2) * Math.PI * 2.0) * 0.5 + 0.5;
        setPxRes(set, px, py, r, sampleSoftRamp64(sandRamp, dune * 0.45 + fbmRes(u, v, 2.5, 5184) * 0.55), 1);
      }
    }
  };

  // 519: Ferruginous Rock
  painters[519] = (set, res = 16) => {
    const r = normRes(res);
    const ferroRamp = ['#3d312e', '#593b30', '#754d41', '#8d5f50'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const strata = Math.sin((v * 3.0 + Math.sin(u * Math.PI * 2.0) * 0.2) * Math.PI * 2.0) * 0.5 + 0.5;
        setPxRes(set, px, py, r, sampleSoftRamp64(ferroRamp, strata * 0.65 + fbmRes(u, v, 2.5, 5191) * 0.35), 1);
      }
    }
  };

  // 520: Compacted Ash Tuff
  painters[520] = (set, res = 16) => {
    const r = normRes(res);
    const tuffRamp = ['#3d3936', '#4a4542', '#58524d', '#68615b'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const vor = voronoiRes(u, v, 3, 5201);
        setPxRes(set, px, py, r, sampleSoftRamp64(tuffRamp, (1.0 - vor.dist) * 0.4 + fbmRes(u, v, 2.8, 5202) * 0.6), 1);
      }
    }
  };

  // 521: Eroded Ash Soil Side
  painters[521] = (set, res = 16) => {
    const r = normRes(res);
    const ashRamp = ['#4b4642', '#5c5550', '#6d655e'];
    for (let px = 0; px < r; px++) {
      const u = (px + 0.5) / r;
      const hang = Math.round(r * (0.22 + Math.sin(u * Math.PI * 6.0) * 0.05));
      for (let py = 0; py < r; py++) {
        const v = (py + 0.5) / r;
        const col = py < hang ? sampleSoftRamp64(ashRamp, fbmRes(u, v, 3.0, 5213)) : sampleSoftRamp64(hellstoneRamp, fbmRes(u, v, 3.0, 5020));
        setPxRes(set, px, py, r, col, 1);
      }
    }
  };

  // 523, 524, 525: Abyssal Grass & Dirt
  const abyssalDirtRamp = ['#262422', '#2f2c2a', '#393633', '#45413d'];
  const abyssalGrassRamp = ['#184a2e', '#1f613c', '#287a4c', '#35945f'];

  painters[523] = (set, res = 16) => {
    const r = normRes(res);
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        setPxRes(set, px, py, r, sampleSoftRamp64(abyssalGrassRamp, fbmRes(u, v, 3.0, 5232)), 1);
      }
    }
  };
  painters[524] = (set, res = 16) => {
    const r = normRes(res);
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        setPxRes(set, px, py, r, sampleSoftRamp64(abyssalDirtRamp, fbmRes(u, v, 3.0, 5240)), 1);
      }
    }
  };
  painters[525] = (set, res = 16) => {
    const r = normRes(res);
    for (let px = 0; px < r; px++) {
      const u = (px + 0.5) / r;
      const hang = Math.max(2, Math.round(r * (0.24 + Math.sin(u * Math.PI * 4.0) * 0.06)));
      for (let py = 0; py < r; py++) {
        const v = (py + 0.5) / r;
        const col = py < hang ? sampleSoftRamp64(abyssalGrassRamp, fbmRes(u, v, 3.0, 5252)) : sampleSoftRamp64(abyssalDirtRamp, fbmRes(u, v, 3.0, 5240));
        setPxRes(set, px, py, r, col, 1);
      }
    }
  };

  // 526..528 & 537..539: Abyssal / Crimson 3-tier grass flora
  const paintBiomeGrassFlora = (set: PixelSetter, res: number, tier: 'short' | 'medium' | 'tall', ramp: readonly string[], seed: number) => {
    for (let py = 0; py < res; py++) {
      for (let px = 0; px < res; px++) setPxRes(set, px, py, res, '#000000', 0);
    }
    const bladeCount = Math.max(7, Math.round(res * 0.45));
    const minFrac = tier === 'short' ? 0.50 : tier === 'medium' ? 0.25 : 0.08;
    const maxFrac = tier === 'short' ? 0.72 : tier === 'medium' ? 0.48 : 0.30;
    for (let b = 0; b < bladeCount; b++) {
      const bx = (b + 0.5) / bladeCount;
      const topY = Math.round((minFrac + hash(b, 2, seed) * (maxFrac - minFrac)) * res);
      const lean = (b % 2 === 0 ? 1 : -1) * 0.08;
      for (let py = res - 1; py >= topY; py--) {
        const t = (res - 1 - py) / Math.max(1, res - 1 - topY);
        const gx = Math.max(0, Math.min(res - 1, Math.round((bx + lean * t * t) * res)));
        setPxRes(set, gx, py, res, sampleSoftRamp64(ramp, t), 1);
      }
    }
  };

  painters[526] = (set, res = 16) => paintBiomeGrassFlora(set, normRes(res), 'short', abyssalGrassRamp, 5260);
  painters[527] = (set, res = 16) => paintBiomeGrassFlora(set, normRes(res), 'medium', abyssalGrassRamp, 5270);
  painters[528] = (set, res = 16) => paintBiomeGrassFlora(set, normRes(res), 'tall', abyssalGrassRamp, 5280);

  // 529..532: Abyssal Log & Canopy
  painters[529] = (set, res = 16) => {
    const r = normRes(res);
    const barkRamp = ['#2a281d', '#3a3727', '#4a4632'];
    const heartRamp = ['#403d2a', '#4f4b34', '#5f5b3f'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const dist = Math.hypot((u - 0.5) * 2, (v - 0.5) * 2) * 0.68 + Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 0.64;
        const n = fbmRes(u, v, 3.0, 5290);
        if (dist > 0.85) {
          setPxRes(set, px, py, r, dist > 0.90 && Math.abs(u - 0.5) < 0.08 ? '#1ca66d' : sampleSoftRamp64(barkRamp, n), 1);
        } else {
          setPxRes(set, px, py, r, sampleSoftRamp64(heartRamp, (Math.sin(dist * Math.PI * 5) * 0.5 + 0.5) * 0.65 + n * 0.35), 1);
        }
      }
    }
  };
  painters[530] = (set, res = 16) => {
    const r = normRes(res);
    const barkRamp = ['#29271b', '#383525', '#494531', '#5c583d'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const ridge = Math.sin(u * Math.PI * 8.0) * 0.5 + 0.5;
        const isEmerald = Math.hypot((u - 0.25) * 2.5, v - 0.35) < 0.08 || Math.hypot((u - 0.72) * 2.5, v - 0.68) < 0.08;
        setPxRes(set, px, py, r, isEmerald ? '#22ba7c' : sampleSoftRamp64(barkRamp, ridge * 0.65 + fbmRes(u, v * 0.4, 3.0, 5301) * 0.35), 1);
      }
    }
  };
  const paintAbyssalCanopy = (set: PixelSetter, res: number, bakeSilhouette: boolean) => {
    const ramp = ['#123b24', '#1d5c38', '#2a7b4d', '#4ab560', '#92d93b'];
    for (let py = 0; py < res; py++) {
      const v = (py + 0.5) / res;
      for (let px = 0; px < res; px++) {
        const u = (px + 0.5) / res;
        if (bakeSilhouette) {
          const rad = Math.hypot((u - 0.5) * 2, (v - 0.5) * 2);
          const lobe = 0.86 + 0.14 * Math.cos(Math.atan2(v - 0.5, u - 0.5) * 8.0);
          if (rad > lobe) {
            setPxRes(set, px, py, res, '#0c2617', 0);
            continue;
          }
        }
        const vor = voronoiRes(u, v, 3, 5312);
        const macro = fbmRes(u, v, 3.0, 5314);
        setPxRes(set, px, py, res, sampleSoftRamp64(ramp, (1.0 - Math.min(1, vor.dist * 1.3)) * 0.55 + macro * 0.45), 1);
      }
    }
  };
  painters[531] = (set, res = 16) => paintAbyssalCanopy(set, normRes(res), false);
  painters[532] = (set, res = 16) => paintAbyssalCanopy(set, normRes(res), true);

  // 534..539: Crimson Grass & Dirt
  const crimsonDirtRamp = ['#4a120d', '#5c1711', '#701d13', '#8c2b16'];
  const crimsonGrassRamp = ['#5c0e10', '#871616', '#b82b16', '#eb5e18'];

  painters[534] = (set, res = 16) => {
    const r = normRes(res);
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        setPxRes(set, px, py, r, sampleSoftRamp64(crimsonGrassRamp, fbmRes(u, v, 3.0, 5342)), 1);
      }
    }
  };
  painters[535] = (set, res = 16) => {
    const r = normRes(res);
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        setPxRes(set, px, py, r, sampleSoftRamp64(crimsonDirtRamp, fbmRes(u, v, 3.0, 5350)), 1);
      }
    }
  };
  painters[536] = (set, res = 16) => {
    const r = normRes(res);
    for (let px = 0; px < r; px++) {
      const u = (px + 0.5) / r;
      const hang = Math.max(2, Math.round(r * (0.24 + Math.sin(u * Math.PI * 4.0) * 0.06)));
      for (let py = 0; py < r; py++) {
        const v = (py + 0.5) / r;
        const col = py < hang ? sampleSoftRamp64(crimsonGrassRamp, fbmRes(u, v, 3.0, 5362)) : sampleSoftRamp64(crimsonDirtRamp, fbmRes(u, v, 3.0, 5350));
        setPxRes(set, px, py, r, col, 1);
      }
    }
  };
  painters[537] = (set, res = 16) => paintBiomeGrassFlora(set, normRes(res), 'short', crimsonGrassRamp, 5370);
  painters[538] = (set, res = 16) => paintBiomeGrassFlora(set, normRes(res), 'medium', crimsonGrassRamp, 5380);
  painters[539] = (set, res = 16) => paintBiomeGrassFlora(set, normRes(res), 'tall', crimsonGrassRamp, 5390);

  // 540 & 541: Mini Volcano Slope & Caldera
  painters[540] = (set, res = 16) => {
    const r = normRes(res);
    const slopeRamp = ['#2a2d35', '#373b45', '#464b57', '#565d6b'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const rib = Math.sin(u * Math.PI * 6.0) * 0.35 + 0.5;
        setPxRes(set, px, py, r, sampleSoftRamp64(slopeRamp, rib * 0.45 + fbmRes(u, v, 3.0, 5404) * 0.55), 1);
      }
    }
  };
  painters[541] = (set, res = 16) => {
    const r = normRes(res);
    const calderaRamp = ['#451510', '#8f200c', '#e6490c', '#ffa31a', '#fff380'];
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const rad = Math.hypot((u - 0.5) * 2, (v - 0.5) * 2);
        const heat = (1.0 - Math.min(1, rad * 0.65)) * 0.65 + fbmRes(u, v, 3.0, 5414) * 0.35;
        setPxRes(set, px, py, r, sampleSoftRamp64(calderaRamp, heat), 1);
      }
    }
  };

  // 542: Volcanic Liquid Lava (same seamless convection look, rendered at 64x64 for shader)
  painters[542] = painters[501];

  // 544: Blood (solid opaque crimson)
  painters[544] = (set, res = 16) => {
    const r = normRes(res);
    for (let py = 0; py < r; py++) {
      for (let px = 0; px < r; px++) setPxRes(set, px, py, r, '#8a080e', 1);
    }
  };

  // 545..550: Corpse textures
  const makeCorpseTex = (baseRamp: readonly string[], stainCol: string, seed: number): PainterFn => (set, res = 16) => {
    const r = normRes(res);
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const n = fbmRes(u, v, 3.0, seed);
        const stain = fbmRes(u, v, 2.2, seed + 17);
        let col = sampleSoftRamp64(baseRamp, n);
        if (stain > 0.68) col = lerpColor(col, stainCol, 0.78);
        setPxRes(set, px, py, r, col, 1);
      }
    }
  };
  painters[545] = makeCorpseTex(['#5e5358', '#73686c', '#877d80'], '#5c1419', 5451);
  painters[546] = makeCorpseTex(['#3b4735', '#4e5d46', '#67755f'], '#591417', 5461);
  painters[547] = makeCorpseTex(['#36261d', '#4b372b', '#664d3e'], '#4d0e11', 5471);
  painters[548] = makeCorpseTex(['#a69a86', '#bfb49f', '#d4cbb8'], '#6e1418', 5481);
  painters[549] = makeCorpseTex(['#241918', '#332422', '#422f2d'], '#54090d', 5491);
  painters[550] = makeCorpseTex(['#2c2f2c', '#3c3f3c', '#4e524e'], '#5e0b0f', 5501);
}

/**
 * Smooth plasticized Hytale x Bare Bones pattern painter for all extended blocks,
 * cleanly scaled across 16x16 (default), 32x32, and 64x64.
 */
function paintPattern(
  set: PixelSetter,
  pattern: string,
  c1: string,
  c2: string,
  seed: number,
  isTop: boolean,
  enumKey: string | undefined,
  res: number
) {
  const k = (enumKey || '').toUpperCase();

  switch (pattern) {
    case 'soil': {
      const isCover =
        k.includes('COVER') ||
        k.includes('MEADOW') ||
        k.includes('PRAIRIE') ||
        k.includes('STEPPE') ||
        k.includes('TUNDRA') ||
        k.includes('ALPINE');
      const isLitter = k.includes('LITTER') || k.includes('FLOOR') || k.includes('PINE');
      const isMossy = k.includes('MOSS');

      if (isTop && (isCover || isMossy || isLitter)) {
        const turfBase = isLitter ? c1 : c2;
        const turfRamp = buildNaturalSoftRamp(shadeColor(turfBase, 0.92), shadeColor(turfBase, 1.09), 0.14);
        for (let py = 0; py < res; py++) {
          const v = (py + 0.5) / res;
          for (let px = 0; px < res; px++) {
            const u = (px + 0.5) / res;
            setPxRes(set, px, py, res, sampleSoftRamp64(turfRamp, fbmRes(u, v, 3.0, seed)), 1);
          }
        }
        return;
      }

      const soilRamp = buildNaturalSoftRamp(c1, isCover || isMossy ? shadeColor(c1, 1.12) : c2, 0.14);
      const hasGrassOverhang = !isTop && (isCover || isMossy);
      const turfRamp = hasGrassOverhang
        ? buildNaturalSoftRamp(shadeColor(c2, 0.92), shadeColor(c2, 1.09), 0.14)
        : soilRamp;

      for (let py = 0; py < res; py++) {
        const v = (py + 0.5) / res;
        for (let px = 0; px < res; px++) {
          const u = (px + 0.5) / res;
          const strata = smoothNoiseRes(u, v * 1.4, 3.0, seed + 13);
          const macro = fbmRes(u, v, 2.2, seed + 2);
          const val = macro * 0.64 + strata * 0.36;
          setPxRes(set, px, py, res, sampleSoftRamp64(soilRamp, val), 1);
        }
      }

      if (hasGrassOverhang) {
        const shadowSoil = shadeColor(c1, 0.90);
        for (let px = 0; px < res; px++) {
          const u = (px + 0.5) / res;
          const wave = Math.sin(u * Math.PI * 4.0 + seed * 0.1) * 0.045 + Math.cos(u * Math.PI * 2.0) * 0.025;
          const hang = Math.max(2, Math.round((0.24 + wave) * res));
          for (let py = 0; py <= hang && py < res; py++) {
            const v = (py + 0.5) / res;
            if (py < hang - 1) {
              const topBoost = Math.max(0, 1.0 - py / Math.max(1, hang)) * 0.28;
              setPxRes(set, px, py, res, sampleSoftRamp64(turfRamp, fbmRes(u, v, 2.4, seed + 53) * 0.65 + topBoost), 1);
            } else if (py === hang - 1) {
              const lipCol = sampleSoftRamp64(turfRamp, 0.35);
              setPxRes(set, px, py, res, shadeColor(lipCol, 0.89), 1);
            } else {
              setPxRes(set, px, py, res, shadowSoil, 1);
            }
          }
        }
      }
      break;
    }

    case 'stone': {
      const isMarble = k.includes('MARBLE') || k.includes('QUARTZITE');
      const isMossyStone = k.includes('MOSSY');
      const stoneRamp = buildNaturalSoftRamp(c1, c2, 0.14);
      const mossRamp = ['#4f8232', '#5c933a', '#6aa344', '#78b350'];

      for (let py = 0; py < res; py++) {
        const v = (py + 0.5) / res;
        for (let px = 0; px < res; px++) {
          const u = (px + 0.5) / rSafe(res);
          const strata = fbmRes(u, v * 1.3, 2.2, seed);
          const wave = Math.sin((v + (smoothNoiseRes(u, v, 2.2, seed + 17) - 0.5) * 0.14) * Math.PI * 3.0) * 0.5 + 0.5;
          let col = sampleSoftRamp64(stoneRamp, strata * 0.62 + wave * 0.38);

          if (isMarble) {
            const vein = Math.max(0, 1.0 - Math.abs(Math.sin((u + v) * Math.PI * 2.5 + strata * 2.0)) / 0.22);
            if (vein > 0) col = lerpColor(col, '#d4c8b4', vein * 0.45);
          } else if (isMossyStone) {
            const m = fbmRes(u, v, 2.6, seed + 79);
            if (m > 0.58) col = lerpColor(col, sampleSoftRamp64(mossRamp, strata), Math.min(1, (m - 0.58) / 0.25) * 0.82);
          }
          setPxRes(set, px, py, res, col, 1);
        }
      }
      break;
    }

    case 'gravel': {
      const gravelRamp = buildNaturalSoftRamp(c1, c2, 0.14);
      for (let py = 0; py < res; py++) {
        const v = (py + 0.5) / res;
        for (let px = 0; px < res; px++) {
          const u = (px + 0.5) / res;
          const vor = voronoiRes(u, v, 3, seed);
          const dome = Math.max(0, 1.0 - Math.min(1, vor.dist * 1.25));
          const col = sampleSoftRamp64(gravelRamp, dome * 0.52 + vor.id * 0.24 + fbmRes(u, v, 2.2, seed + 37) * 0.24);
          setPxRes(set, px, py, res, col, 1);
        }
      }
      break;
    }

    case 'sand': {
      const sandRamp = buildNaturalSoftRamp(c1, c2, 0.12);
      for (let py = 0; py < res; py++) {
        const v = (py + 0.5) / res;
        for (let px = 0; px < res; px++) {
          const u = (px + 0.5) / res;
          const ripple = Math.sin((v * 3.0 + Math.sin(u * Math.PI * 2.0) * 0.15) * Math.PI * 2.0) * 0.5 + 0.5;
          setPxRes(set, px, py, res, sampleSoftRamp64(sandRamp, ripple * 0.42 + fbmRes(u, v, 2.5, seed + 11) * 0.58), 1);
        }
      }
      break;
    }

    case 'log_bark': {
      const isMossy = k.includes('MOSS');
      const barkRamp = buildNaturalSoftRamp(c1, c2, 0.16);
      const mossRamp = ['#4b7a30', '#588a38', '#669b43', '#74ac4f'];
      for (let py = 0; py < res; py++) {
        const v = (py + 0.5) / res;
        for (let px = 0; px < res; px++) {
          const u = (px + 0.5) / res;
          const ridge = Math.sin((u + Math.sin(v * Math.PI * 2.0) * 0.03) * Math.PI * 8.0) * 0.5 + 0.5;
          let col = sampleSoftRamp64(barkRamp, ridge * 0.62 + fbmRes(u, v * 0.4, 3.0, seed + 13) * 0.38);
          if (isMossy) {
            const m = fbmRes(u, v, 3.0, seed + 71);
            if (m > 0.58) col = lerpColor(col, sampleSoftRamp64(mossRamp, ridge), Math.min(1, (m - 0.58) / 0.25) * 0.78);
          }
          setPxRes(set, px, py, res, col, 1);
        }
      }
      break;
    }

    case 'log_top': {
      const barkRimRamp = buildNaturalSoftRamp(shadeColor(c1, 0.76), shadeColor(c1, 0.92), 0.14);
      const heartRamp = buildNaturalSoftRamp(c1, shadeColor(c2, 1.10), 0.16);
      const cambium = shadeColor(c1, 0.88);
      for (let py = 0; py < res; py++) {
        const v = (py + 0.5) / res;
        for (let px = 0; px < res; px++) {
          const u = (px + 0.5) / res;
          const dx = (u - 0.5) * 2.0;
          const dy = (v - 0.5) * 2.0;
          const dist = Math.hypot(dx, dy) * 0.65 + Math.max(Math.abs(dx), Math.abs(dy)) * 0.35;
          const grain = fbmRes(u, v, 2.5, seed);
          if (dist > 0.84) {
            setPxRes(set, px, py, res, sampleSoftRamp64(barkRimRamp, grain), 1);
          } else if (dist > 0.76) {
            setPxRes(set, px, py, res, cambium, 1);
          } else {
            const ring = Math.sin(dist * Math.PI * 6.0) * 0.5 + 0.5;
            setPxRes(set, px, py, res, sampleSoftRamp64(heartRamp, ring * 0.65 + grain * 0.35), 1);
          }
        }
      }
      break;
    }

    case 'leaves': {
      paintBotanicalLeaves32(set, c1, c2, seed, k, res);
      break;
    }

    case 'flora': {
      paintDetailedFlora32(set, c1, c2, seed, k, res);
      break;
    }

    case 'moss': {
      const mossRamp = buildNaturalSoftRamp(c1, c2, 0.16);
      for (let py = 0; py < res; py++) {
        const v = (py + 0.5) / res;
        for (let px = 0; px < res; px++) {
          const u = (px + 0.5) / res;
          const vor = voronoiRes(u, v, 3, seed + 13);
          setPxRes(set, px, py, res, sampleSoftRamp64(mossRamp, (1.0 - Math.min(1, vor.dist * 1.3)) * 0.45 + fbmRes(u, v, 2.5, seed) * 0.55), 1);
        }
      }
      break;
    }

    case 'wood': {
      const woodRamp = buildNaturalSoftRamp(c1, c2, 0.14);
      const plankH = Math.max(2, Math.floor(res / 4));
      const seamCol = shadeColor(c1, 0.76);
      const hiCol = shadeColor(c2, 1.08);
      for (let py = 0; py < res; py++) {
        const pIdx = Math.floor(py / plankH);
        const inY = py % plankH;
        const jX = Math.round((((pIdx * 7 + 3) % 16) / 16) * res) % res;
        const v = (py + 0.5) / res;
        for (let px = 0; px < res; px++) {
          const u = (px + 0.5) / res;
          let col = sampleSoftRamp64(woodRamp, fbmRes(u, v + pIdx * 0.25, 3.0, seed));
          if (inY === plankH - 1 || px === jX) col = lerpColor(col, seamCol, 0.55);
          else if (inY === 0) col = lerpColor(col, hiCol, 0.26);
          setPxRes(set, px, py, res, col, 1);
        }
      }
      break;
    }

    default: {
      const ramp = buildNaturalSoftRamp(c1, c2, 0.14);
      for (let py = 0; py < res; py++) {
        const v = (py + 0.5) / res;
        for (let px = 0; px < res; px++) {
          const u = (px + 0.5) / res;
          setPxRes(set, px, py, res, sampleSoftRamp64(ramp, fbmRes(u, v, 2.8, seed)), 1);
        }
      }
    }
  }
}

function rSafe(r: number): number {
  return r > 0 ? r : 16;
}

const MC_BROADLEAF_MASK_16: readonly string[] = [
  '1232..0232.0121.',
  '0121013320.121.0',
  '.0110.0110.01232',
  '10..232..023210.',
  '21013320123310.0',
  '11.0110.0110..23',
  '.0232.0232..1232',
  '013320.010.0110.',
  '12210.0232.0232.',
  '10..123320123201',
  '..01110.0110.012',
  '02320.0232..2332',
  '1332..132.01110.',
  '110.0110.023201.',
  '.0232..0123310..',
  '01210101210.0232',
];

const MC_CONIFER_MASK_16: readonly string[] = [
  '12310.02320.0121',
  '01220.01210.0120',
  '.010..12320.010.',
  '01210123310..012',
  '1232001210.01232',
  '0110..010.012210',
  '.0.012320.0110..',
  '120123310.0.0123',
  '23201210.0120122',
  '110.010..1231010',
  '.0.01232001210..',
  '010123310.010.01',
  '12001210.0120123',
  '010.010.01231012',
  '..01232001210.01',
  '01123310.010..01',
];

/**
 * Resolution-adaptive Minecraft Fancy Leaves x Storm Core (Hytale x Bare Bones) Painter (16x16 / 32x32 / 64x64).
 * Produces authentic Minecraft-style transparent leaf cutouts (~24% airy gaps) with smooth Storm Core leaf clusters.
 */
export function paintBotanicalLeaves32(
  set: PixelSetter,
  c1: string,
  c2: string,
  seed: number,
  k: string = '',
  res: number = 16
): void {
  const r = normRes(res);
  const leafRamp = buildNaturalSoftRamp(shadeColor(c1, 0.86), shadeColor(c2, 1.08), 0.24);
  const isConifer =
    k.includes('PINE') ||
    k.includes('FIR') ||
    k.includes('SPRUCE') ||
    k.includes('CEDAR') ||
    k.includes('LARCH') ||
    k.includes('HEMLOCK') ||
    k.includes('JUNIPER') ||
    k.includes('CYPRESS');

  const mask = isConifer ? MC_CONIFER_MASK_16 : MC_BROADLEAF_MASK_16;
  const shiftX = Math.abs(seed * 5) % 16;
  const shiftY = Math.abs(seed * 3) % 16;
  const flipX = !isConifer && (seed & 1) === 1;
  const flipY = !isConifer && (seed & 2) === 2;

  const sampleMaskCell = (gx: number, gy: number): string => {
    const wx = ((gx % 16) + 16) % 16;
    const wy = ((gy % 16) + 16) % 16;
    const sx = (flipX ? 15 - wx : wx + shiftX) % 16;
    const sy = (flipY ? 15 - wy : wy + shiftY) % 16;
    return mask[sy][sx];
  };

  // Precompute r x r opaque grid so blossom dots never float inside transparent cutouts
  const opaqueMask = new Uint8Array(r * r);

  for (let py = 0; py < r; py++) {
    const v = (py + 0.5) / r;
    const fy = v * 16.0;
    const gy = Math.floor(fy) % 16;
    const subY = fy - Math.floor(fy);

    for (let px = 0; px < r; px++) {
      const u = (px + 0.5) / r;
      const fx = u * 16.0;
      const gx = Math.floor(fx) % 16;
      const subX = fx - Math.floor(fx);

      const ch = sampleMaskCell(gx, gy);
      let isHole = ch === '.';

      // At 32x32 and 64x64, gently round outer leaf cluster corners bordering diagonal gaps
      if (!isHole && r >= 32) {
        const dxEdge = subX < 0.25 ? -1 : subX > 0.75 ? 1 : 0;
        const dyEdge = subY < 0.25 ? -1 : subY > 0.75 ? 1 : 0;
        if (dxEdge !== 0 && dyEdge !== 0) {
          const nSideX = sampleMaskCell(gx + dxEdge, gy) === '.';
          const nSideY = sampleMaskCell(gx, gy + dyEdge) === '.';
          if (nSideX && nSideY) {
            isHole = true;
          }
        }
      }

      if (isHole) {
        setPxRes(set, px, py, r, '#000000', 0);
        continue;
      }

      opaqueMask[py * r + px] = 1;

      const baseTone =
        ch === '0' ? 0.16 : ch === '1' ? 0.42 : ch === '2' ? 0.70 : 0.94;
      const macro = fbmRes(u, v, 2.6, seed + 17);
      const sunLift = (1.0 - v) * 0.10;
      const val = Math.max(0, Math.min(1, baseTone * 0.74 + macro * 0.20 + sunLift));
      setPxRes(set, px, py, r, sampleSoftRamp64(leafRamp, val), 1);
    }
  }

  // Optional species blossoms (Cherry, Flowering, Jungle) placed strictly on opaque leaf pixels
  if (k.includes('CHERRY') || k.includes('FLOWERING') || k.includes('JUNGLE')) {
    const petalCol = k.includes('JUNGLE') ? '#de647c' : '#f2bdd8';
    const centerCol = '#f2df74';
    const dotCenters = [
      [0.25, 0.28],
      [0.68, 0.22],
      [0.44, 0.62],
      [0.78, 0.74],
    ];
    for (const [cx, cy] of dotCenters) {
      const px = Math.round(cx * (r - 1));
      const py = Math.round(cy * (r - 1));
      if (opaqueMask[py * r + px] === 0) continue;
      setPxRes(set, px, py, r, centerCol, 1);
      if (r >= 32) {
        if (px + 1 < r && opaqueMask[py * r + (px + 1)]) setPxRes(set, px + 1, py, r, petalCol, 1);
        if (px - 1 >= 0 && opaqueMask[py * r + (px - 1)]) setPxRes(set, px - 1, py, r, petalCol, 1);
        if (py + 1 < r && opaqueMask[(py + 1) * r + px]) setPxRes(set, px, py + 1, r, petalCol, 1);
        if (py - 1 >= 0 && opaqueMask[(py - 1) * r + px]) setPxRes(set, px, py - 1, r, petalCol, 1);
      } else {
        const nx = Math.min(r - 1, px + 1);
        if (opaqueMask[py * r + nx]) setPxRes(set, nx, py, r, petalCol, 1);
      }
    }
  }
}

/**
 * Resolution-adaptive Hytale x Bare Bones Botanical Flora Painter (16x16 / 32x32 / 64x64).
 * Clean silhouettes and smooth plasticized petal/leaf ramps at every resolution.
 */
function paintDetailedFlora32(
  rawSet: PixelSetter,
  c1: string,
  c2: string,
  seed: number,
  k: string,
  res: number = 16
) {
  const r = normRes(res);
  for (let py = 0; py < r; py++) {
    for (let px = 0; px < r; px++) setPxRes(rawSet, px, py, r, '#000000', 0);
  }

  const drawStem = (uX: number, topV: number, colLight: string, colDark: string) => {
    const y0 = Math.max(1, Math.round(topV * r));
    const sx = Math.round(uX * (r - 1));
    for (let py = y0; py < r; py++) {
      setPxRes(rawSet, sx, py, r, colLight, 1);
      if (r >= 32 && sx + 1 < r) setPxRes(rawSet, sx + 1, py, r, colDark, 1);
    }
  };

  const drawBlossom = (cxU: number, cyV: number, radU: number, petalDark: string, petalLight: string, mioloCol: string) => {
    const ramp = buildNaturalSoftRamp(petalDark, petalLight, 0.22);
    const cx = cxU * r;
    const cy = cyV * r;
    const rad = Math.max(1.8, radU * r);
    const mioloR = Math.max(0.85, rad * 0.34);
    const span = Math.ceil(rad);
    for (let dy = -span; dy <= span; dy++) {
      for (let dx = -span; dx <= span; dx++) {
        const d = Math.hypot(dx, dy);
        if (d <= mioloR) {
          setPxRes(rawSet, Math.round(cx + dx), Math.round(cy + dy), r, mioloCol, 1);
        } else if (d <= rad) {
          const lobe = 0.5 + 0.5 * Math.cos(Math.atan2(dy, dx) * 5.0);
          if (d <= rad * (0.72 + 0.28 * lobe)) {
            const sun = Math.max(0, Math.min(1, (d / rad) * 0.6 + (0.5 - dy / (rad * 2)) * 0.4));
            setPxRes(rawSet, Math.round(cx + dx), Math.round(cy + dy), r, sampleSoftRamp64(ramp, sun), 1);
          }
        }
      }
    }
  };

  // 1. Mushrooms / Fungi
  if (k.includes('FUNGUS') || k.includes('MUSHROOM')) {
    const redCap = k.includes('CRIMSON') || k.includes('FOREST') || k.includes('LARGE') || c1.toLowerCase().includes('#9') || c1.toLowerCase().includes('#a');
    const drawMush = (cxU: number, baseV: number, hV: number, rxU: number, ryV: number, isRed: boolean) => {
      const cx = Math.round(cxU * (r - 1));
      const yBot = Math.min(r - 1, Math.round(baseV * (r - 1)));
      const yTop = Math.max(1, Math.round((baseV - hV) * (r - 1)));
      for (let py = yTop; py <= yBot; py++) {
        setPxRes(rawSet, cx, py, r, '#e8e4dc', 1);
        if (r >= 32) setPxRes(rawSet, cx + 1, py, r, '#cfc9be', 1);
      }
      const rx = Math.max(2, Math.round(rxU * r));
      const ry = Math.max(2, Math.round(ryV * r));
      for (let dy = -ry; dy <= 0; dy++) {
        for (let dx = -rx; dx <= rx; dx++) {
          if ((dx / rx) ** 2 + (dy / ry) ** 2 <= 1.0) {
            const spot = isRed && Math.abs(dx) === Math.round(rx * 0.45) && dy === -Math.round(ry * 0.45);
            const col = spot ? '#f7f5f0' : isRed ? (dy < -ry * 0.4 ? '#eb4c3b' : '#b82824') : (dy < -ry * 0.4 ? '#b8835b' : '#855836');
            setPxRes(rawSet, cx + dx, yTop + dy, r, col, 1);
          }
        }
      }
    };
    drawMush(0.50, 0.98, 0.44, 0.28, 0.22, redCap);
    drawMush(0.24, 0.98, 0.25, 0.16, 0.14, redCap);
    return;
  }

  // 2. Ferns / Horsetail
  if (k.includes('FERN') || k.includes('HORSETAIL') || k.includes('UNDERSTORY')) {
    const ramp = buildNaturalSoftRamp(shadeColor(c1, 0.85), shadeColor(c2, 1.15), 0.20);
    drawStem(0.5, 0.18, ramp[3], ramp[0]);
    for (let row = 0; row < 5; row++) {
      const py = Math.round((0.25 + row * 0.13) * r);
      const span = Math.max(2, Math.round(Math.sin(((row + 0.5) / 5) * Math.PI) * r * 0.34));
      for (let d = 1; d <= span; d++) {
        const t = d / span;
        const col = sampleSoftRamp64(ramp, 0.25 + t * 0.7);
        const arch = Math.floor(t * t * (r * 0.08));
        setPxRes(rawSet, Math.round(r * 0.5) - d, py - arch, r, col, 1);
        setPxRes(rawSet, Math.round(r * 0.5) + d, py - arch, r, col, 1);
      }
    }
    return;
  }

  // 3. Reeds / Cattails
  if (k.includes('CATTAILS') || k.includes('REEDS') || k.includes('RUSH') || k.includes('SEDGE')) {
    const stalks = [0.22, 0.44, 0.66, 0.82];
    stalks.forEach((sx, idx) => {
      drawStem(sx, idx === 1 || idx === 2 ? 0.10 : 0.24, '#5a8f19', '#3f6912');
      if ((k.includes('CATTAILS') || k.includes('REEDS')) && (idx === 1 || idx === 2)) {
        const y0 = Math.round(0.22 * r);
        const y1 = Math.round(0.46 * r);
        const cx = Math.round(sx * (r - 1));
        for (let py = y0; py <= y1; py++) {
          setPxRes(rawSet, cx, py, r, '#8f4716', 1);
          if (r >= 32) setPxRes(rawSet, cx + 1, py, r, '#6b330c', 1);
        }
      }
    });
    return;
  }

  // 4. Lily Pad / Aquatic
  if (k.includes('LILY_PAD') || k.includes('DUCKWEED') || k.includes('ALGAE')) {
    const ramp = buildNaturalSoftRamp(c1, shadeColor(c2, 1.15), 0.16);
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const dx = u - 0.5;
        const dy = v - 0.5;
        const dist = Math.hypot(dx, dy);
        const notch = dx > 0.04 && Math.abs(dy) < dx * 0.45;
        if (dist <= 0.40 && !notch) {
          setPxRes(setCheck(rawSet), px, py, r, sampleSoftRamp64(ramp, 1.0 - dist * 1.6), 1);
        }
      }
    }
    return;
  }

  // 5. Kelp / Water Weed
  if (k.includes('WATER_WEED') || k.includes('KELP') || k.includes('SEAWEED')) {
    const ramp = buildNaturalSoftRamp(c1, shadeColor(c2, 1.18), 0.18);
    for (const sx of [0.28, 0.52, 0.74]) {
      for (let py = Math.round(0.12 * r); py < r; py++) {
        const v = (py + 0.5) / r;
        const wx = Math.round((sx + Math.sin(v * Math.PI * 3.0) * 0.06) * (r - 1));
        setPxRes(rawSet, wx, py, r, sampleSoftRamp64(ramp, 1.0 - v * 0.6), 1);
      }
    }
    return;
  }

  // 6. Grasses & Clumps
  if (k.includes('GRASS') || k.includes('CLUMP')) {
    const ramp = buildNaturalSoftRamp(shadeColor(c1, 0.85), shadeColor(c2, 1.15), 0.22);
    const count = Math.max(6, Math.round(r * 0.40));
    for (let i = 0; i < count; i++) {
      const bx = (i + 0.5) / count;
      const topY = Math.round((0.18 + hash(i, 1, seed) * 0.35) * r);
      const lean = (i % 2 === 0 ? 1 : -1) * 0.09;
      for (let py = r - 1; py >= topY; py--) {
        const t = (r - 1 - py) / Math.max(1, r - 1 - topY);
        const px = Math.max(0, Math.min(r - 1, Math.round((bx + lean * t * t) * r)));
        setPxRes(rawSet, px, py, r, sampleSoftRamp64(ramp, t), 1);
      }
    }
    return;
  }

  // 7. Shrubs, Bushes, Brambles & Saplings
  if (
    k.includes('SHRUB') ||
    k.includes('BUSH') ||
    k.includes('BRAMBLE') ||
    k.includes('SCRUB') ||
    (k.includes('HEATH') && !k.includes('FLOWER')) ||
    k.includes('SAPLING')
  ) {
    drawStem(0.5, 0.48, '#7c5836', '#4a331d');
    const crownRamp = buildNaturalSoftRamp(shadeColor(c1, 0.85), shadeColor(c2, 1.15), 0.20);
    for (let py = 0; py < r; py++) {
      const v = (py + 0.5) / r;
      for (let px = 0; px < r; px++) {
        const u = (px + 0.5) / r;
        const d = Math.hypot((u - 0.5) / 0.34, (v - 0.36) / 0.28);
        if (d <= 1.0) {
          const sun = Math.max(0, Math.min(1, 0.55 - (v - 0.36) * 1.4));
          setPxRes(rawSet, px, py, r, sampleSoftRamp64(crownRamp, sun), 1);
        }
      }
    }
    if (k.includes('BERRY')) {
      for (const [bx, by] of [[0.35, 0.34], [0.58, 0.28], [0.46, 0.44], [0.64, 0.42]]) {
        setPxRes(rawSet, Math.round(bx * r), Math.round(by * r), r, '#ef4444', 1);
      }
    }
    return;
  }

  // 8. Twigs
  if (k.includes('TWIG') || k.includes('BRANCH') || k.includes('DRIFTWOOD')) {
    drawStem(0.5, 0.28, shadeColor(c2, 1.1), shadeColor(c1, 0.75));
    const midY = Math.round(r * 0.62);
    for (let d = 1; d <= Math.round(r * 0.25); d++) {
      setPxRes(rawSet, Math.round(r * 0.5) - d, midY - d, r, c1, 1);
      setPxRes(rawSet, Math.round(r * 0.5) + d, midY - d - 1, r, c1, 1);
    }
    return;
  }

  // 9. Clover / Herbs & All Flowers
  drawStem(0.48, 0.32, '#47a64c', '#266b2a');
  const leafY = Math.round(r * 0.74);
  const cx = Math.round(r * 0.48);
  for (let d = 1; d <= Math.max(2, Math.round(r * 0.18)); d++) {
    setPxRes(rawSet, cx - d, leafY - Math.floor(d * 0.5), r, '#47a64c', 1);
    setPxRes(rawSet, cx + d, leafY - Math.floor(d * 0.5), r, '#388e3c', 1);
  }

  if (k.includes('CLOVER')) {
    drawBlossom(0.48, 0.30, 0.22, shadeColor(c1, 0.8), shadeColor(c2, 1.15), '#bbf7d0');
  } else if (k.includes('HERB') || k.includes('LAVENDER') || k.includes('BLUEBELL') || k === 'FOREST_FLOWER' || k === 'HEATH_FLOWER') {
    const pCol = k === 'HEATH_FLOWER' ? '#db2777' : '#8b5cf6';
    drawBlossom(0.48, 0.26, 0.21, shadeColor(pCol, 0.72), shadeColor(pCol, 1.25), '#fef08a');
  } else {
    const petalCol =
      k === 'WILDFLOWER' ? '#3b82f6' :
      k === 'MEADOW_FLOWER' ? '#ec4899' :
      k === 'TROPICAL_FLOWER' ? '#f43f5e' :
      k === 'ALPINE_FLOWER' ? '#e2e8f0' :
      k === 'PRAIRIE_FLOWER' ? '#a855f7' :
      k === 'SMALL_FLOWER' ? '#e11d48' :
      k === 'TUNDRA_FLOWER' ? '#eab308' : c1;
    drawBlossom(0.48, 0.28, 0.25, shadeColor(petalCol, 0.75), shadeColor(petalCol, 1.22), '#facc15');
  }
}

function setCheck(fn: PixelSetter): PixelSetter {
  return fn;
}
