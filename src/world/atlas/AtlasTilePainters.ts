import { TILE } from '../BlockRegistry';
import {
  registerExtendedPainters,
  paintBotanicalLeaves32,
  PainterFn,
  PixelSetter,
  smoothNoiseRes,
  voronoiRes,
  lerpColor,
  shadeColor,
  sampleSoftRamp64,
  fbmRes,
} from '../ExtendedPainters';
import { DEFAULT_TEXTURE_RESOLUTION } from '../BlockStandards';
import type { TextureResolutionOption } from '../AtlasConstants';

export type PixelPainter = PainterFn;

export function normalizeResolution(res?: number): TextureResolutionOption {
  if (res === 16 || res === 32 || res === 64) return res;
  return DEFAULT_TEXTURE_RESOLUTION;
}

const hexColorCache = new Map<string, [number, number, number]>();

export function hexToRgba(hex: string, alpha: number = 1): [number, number, number, number] {
  let rgb = hexColorCache.get(hex);
  if (!rgb) {
    let c = hex.charCodeAt(0) === 35 ? hex.slice(1) : hex;
    if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    const num = parseInt(c, 16);
    rgb = [(num >> 16) & 255, (num >> 8) & 255, num & 255];
    hexColorCache.set(hex, rgb);
  }
  const aByte = alpha === 1 ? 255 : alpha > 1 ? Math.min(255, Math.round(alpha)) : Math.max(0, Math.round(alpha * 255));
  return [rgb[0], rgb[1], rgb[2], aByte];
}

function setResPx(
  set: PixelSetter,
  px: number,
  py: number,
  res: number,
  color: string,
  alpha: number = 1
): void {
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  if (ix >= 0 && ix < res && iy >= 0 && iy < res) {
    set(ix, iy, color, alpha);
  }
}

/**
 * Soft plasticized Bare Bones x Hytale rounded block cushion light across UV [0..1].
 * Gently lifts the upper-left faces and softens lower-right edges without harsh borders.
 */
function plasticCushionTone(u: number, v: number): number {
  const topLift = (1.0 - v) * 0.14;
  const rimSoft =
    Math.min(u, 1.0 - u, v, 1.0 - v) < 0.08 ? -0.05 : 0.0;
  return topLift + rimSoft;
}

export const TILE_PAINTERS: Record<number, PixelPainter> = {};

// =========================================================================
// SMOOTH PLASTICIZED (HYTALE x BARE BONES) ADAPTIVE TILE PAINTERS (16/32/64)
// =========================================================================

function paintSmoothSoil(
  set: PixelSetter,
  res: number,
  seed: number = 201
): void {
  // Balanced warm earthy clay-brown (avoids red-heavy crushing in shadows)
  const dirtRamp = ['#7b593f', '#846044', '#8d684a', '#967050', '#a07957'];
  for (let py = 0; py < res; py++) {
    const v = (py + 0.5) / res;
    for (let px = 0; px < res; px++) {
      const u = (px + 0.5) / res;
      const macro = fbmRes(u, v, 2.3, seed);
      const strata = smoothNoiseRes(u, v * 1.4, 3.2, seed + 19);
      const cushion = plasticCushionTone(u, v) * 0.65;
      const val = Math.max(0, Math.min(1, macro * 0.56 + strata * 0.28 + cushion + 0.08));
      setResPx(set, px, py, res, sampleSoftRamp64(dirtRamp, val));
    }
  }
}

// 0: Grass Top (001 sc:grass) - Smooth lush Bare Bones x Hytale meadow turf
TILE_PAINTERS[TILE.GRASS_TOP] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const grassRamp = ['#508e31', '#5a9c37', '#65aa3e', '#70b746', '#7cc44f'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const macro = fbmRes(u, v, 2.2, 101);
      const softTuft = smoothNoiseRes(u, v, 3.6, 102);
      const val = Math.max(
        0,
        Math.min(
          1,
          macro * 0.54 +
            softTuft * 0.30 +
            plasticCushionTone(u, v) * 0.55 +
            0.08
        )
      );
      setResPx(set, px, py, R, sampleSoftRamp64(grassRamp, val));
    }
  }
};

// 1: Grass Side (001 sc:grass) - Clean Bare Bones soil with smooth plasticized grass overhang
TILE_PAINTERS[TILE.GRASS_SIDE] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const grassRamp = ['#4d8a2f', '#599b36', '#66ab3f', '#73ba47', '#81c852'];
  paintSmoothSoil(set, R, 201);

  for (let px = 0; px < R; px++) {
    const u = (px + 0.5) / R;
    // Gentle 2-lobe Bare Bones turf overhang without spiky jitter
    const wave =
      Math.sin(u * Math.PI * 4.0) * 0.045 +
      Math.cos(u * Math.PI * 2.0 + 0.4) * 0.025;
    const hangV = 0.25 + wave;
    const hangPx = Math.max(2, Math.round(hangV * R));

    for (let py = 0; py <= hangPx && py < R; py++) {
      const v = (py + 0.5) / R;
      const macro = fbmRes(u, v, 2.4, 107);
      const topHighlight = Math.max(0, 1.0 - py / Math.max(1, hangPx)) * 0.38;
      const gVal = Math.max(0, Math.min(1, macro * 0.46 + topHighlight + 0.14));
      const grassCol = sampleSoftRamp64(grassRamp, gVal);

      if (py < hangPx - 1) {
        setResPx(set, px, py, R, grassCol);
      } else if (py === hangPx - 1) {
        // Soft shaded grass lip instead of harsh black/crimson outline
        setResPx(set, px, py, R, shadeColor(grassCol, 0.89));
      } else {
        // Subtle warm soil contact transition directly beneath the grass lip
        setResPx(set, px, py, R, '#6e4e36');
      }
    }
  }
};

// 2: Dirt (002 sc:dirt) - Smooth plasticized loamy earth
TILE_PAINTERS[TILE.DIRT] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  paintSmoothSoil(set, normalizeResolution(res), 201);
};

// 3: Stone (003 sc:stone) - Smooth sculpted Hytale x Bare Bones stone without noisy cracks
TILE_PAINTERS[TILE.STONE] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const stoneRamp = ['#7b7f86', '#83878e', '#8b8f96', '#93979e', '#9ca0a7'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const strataWave = Math.sin((v + (smoothNoiseRes(u, v, 2.2, 301) - 0.5) * 0.14) * Math.PI * 3.0) * 0.5 + 0.5;
      const macro = fbmRes(u, v * 1.25, 2.2, 302);
      const cushion = plasticCushionTone(u, v) * 0.65;
      const val = Math.max(
        0,
        Math.min(1, strataWave * 0.34 + macro * 0.48 + cushion + 0.10)
      );
      setResPx(set, px, py, R, sampleSoftRamp64(stoneRamp, val));
    }
  }
};

// 4: Bedrock (004 sc:bedrock) - Smooth dark metamorphic plates
TILE_PAINTERS[TILE.BEDROCK] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const bedrockRamp = ['#25282e', '#2d3138', '#363b43', '#40454e', '#4a505a'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const fold = fbmRes(u + Math.sin(v * Math.PI * 2) * 0.08, v, 3.6, 401);
      const plate = voronoiRes(u, v, 4, 402);
      const val = Math.max(0, Math.min(1, fold * 0.62 + (1.0 - Math.min(1, plate.dist)) * 0.38));
      setResPx(set, px, py, R, sampleSoftRamp64(bedrockRamp, val));
    }
  }
};

// 5: Sponge (008 sc:sponge) - Clean yellow sponge with soft rounded cushion pores
TILE_PAINTERS[TILE.SPONGE] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const spongeRamp = ['#c2a647', '#ccb150', '#d6bc5a', '#e0c765', '#ead272'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const cell = voronoiRes(u, v, 4, 501);
      const n = fbmRes(u, v, 3.0, 502);
      const poreMask = Math.max(0, 1.0 - cell.dist / 0.34);
      const baseCol = sampleSoftRamp64(spongeRamp, n * 0.7 + plasticCushionTone(u, v));
      const col = poreMask > 0.05 ? lerpColor(baseCol, '#987c2c', poreMask * 0.68) : baseCol;
      setResPx(set, px, py, R, col);
    }
  }
};

// 6: Wood Stick (005 sc:torch) - Smooth carved wooden handle & wrought-iron collar
TILE_PAINTERS[TILE.WOOD_STICK] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const ironRamp = ['#3c4756', '#4c596b', '#5e6e82', '#738499', '#8798ad'];
  const ropeRamp = ['#82491e', '#945627', '#a66531', '#b6733c'];
  const woodRamp = ['#54361d', '#634125', '#734d2d', '#825936', '#91653f'];

  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const edgeDist = Math.min(u, 1.0 - u) * 2.0;
      const grain = smoothNoiseRes(u, v, 4.0, 602);

      if (v <= 0.15) {
        const val = Math.max(0, Math.min(1, edgeDist * 0.72 + grain * 0.28));
        setResPx(set, px, py, R, sampleSoftRamp64(ironRamp, val));
      } else if (v <= 0.24) {
        const braid = Math.sin((u + v) * Math.PI * 10.0) * 0.5 + 0.5;
        const val = Math.max(0, Math.min(1, edgeDist * 0.65 + braid * 0.35));
        setResPx(set, px, py, R, sampleSoftRamp64(ropeRamp, val));
      } else {
        const topWarmth = Math.max(0, 1.0 - (v - 0.24) / 0.76) * 0.16;
        const val = Math.max(0, Math.min(1, edgeDist * 0.58 + grain * 0.26 + topWarmth));
        setResPx(set, px, py, R, sampleSoftRamp64(woodRamp, val));
      }
    }
  }
};

// 7: Coal Ember & Flame (005 sc:torch) - Smooth glowing ember head & plasticized flame
TILE_PAINTERS[TILE.COAL_EMBER] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      if (v < 0.5) {
        const nx = (u - 0.5) * 2.0;
        const ny = v * 2.0;
        const coreDist = Math.hypot(nx * 0.9, (ny - 0.65) * 1.05);
        const t = Math.max(0, Math.min(1, 1.0 - coreDist));
        const flameRamp = ['#c9351f', '#e55c20', '#f79124', '#fbd04d', '#fef5b0', '#ffffff'];
        setResPx(set, px, py, R, sampleSoftRamp64(flameRamp, t));
      } else {
        const vr = voronoiRes(u, (v - 0.5) * 2.0, 4, 705);
        const topHeat = Math.max(0, 1.0 - (v - 0.5) * 2.0);
        if (vr.dist > 0.36) {
          const emberT = Math.max(0, Math.min(1, (vr.dist - 0.36) * 2.4 + topHeat * 0.55));
          const emberRamp = ['#58271d', '#98371c', '#dc5e21', '#f7a532', '#fee993'];
          setResPx(set, px, py, R, sampleSoftRamp64(emberRamp, emberT));
        } else {
          const coalRamp = ['#231d1b', '#2c2522', '#362d29', '#403631'];
          setResPx(set, px, py, R, sampleSoftRamp64(coalRamp, vr.id * 0.7 + topHeat * 0.3));
        }
      }
    }
  }
};

// 8: Coarse Dirt (009 sc:coarse_dirt) - Smooth soil with chunky rounded pebbles
TILE_PAINTERS[TILE.COARSE_DIRT] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const dirtRamp = ['#705038', '#79573e', '#825f45', '#8c684d', '#957054'];
  const pebbleRamp = ['#7d7770', '#89837b', '#958f87'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const macro = fbmRes(u, v, 2.4, 801);
      const peb = voronoiRes(u, v, 3, 802);
      const soilCol = sampleSoftRamp64(dirtRamp, macro * 0.72 + plasticCushionTone(u, v) * 0.6 + 0.1);
      if (peb.id > 0.60 && peb.dist < 0.32) {
        const pebCol = sampleSoftRamp64(pebbleRamp, 1.0 - peb.dist);
        setResPx(set, px, py, R, lerpColor(soilCol, pebCol, 0.85));
      } else {
        setResPx(set, px, py, R, soilCol);
      }
    }
  }
};

// 9: Gravel (010 sc:gravel) - Smooth rounded Bare Bones x Hytale river cobbles
TILE_PAINTERS[TILE.GRAVEL] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const gravelRamp = ['#756f6b', '#7f7974', '#89837e', '#938d88', '#9d9792'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const peb = voronoiRes(u, v, 3, 901);
      const macro = fbmRes(u, v, 2.4, 902);
      const dome = Math.max(0, 1.0 - peb.dist * 1.25);
      const val = Math.max(0, Math.min(1, dome * 0.45 + macro * 0.35 + peb.id * 0.20));
      setResPx(set, px, py, R, sampleSoftRamp64(gravelRamp, val));
    }
  }
};

// 10: Sand (011 sc:sand) - Silky sunlit coastal sand with gentle waves
TILE_PAINTERS[TILE.SAND] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const sandRamp = ['#d5c693', '#dccd9a', '#e3d5a2', '#eadca9', '#efe2b1'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const warp = (smoothNoiseRes(u, v, 3.0, 1001) - 0.5) * 0.45;
      const ripple = Math.sin((u * 3.0 + v * 5.0 + warp) * Math.PI) * 0.5 + 0.5;
      const macro = fbmRes(u, v, 2.8, 1002);
      const val = Math.max(0, Math.min(1, ripple * 0.42 + macro * 0.42 + plasticCushionTone(u, v)));
      setResPx(set, px, py, R, sampleSoftRamp64(sandRamp, val));
    }
  }
};

// 11: Red Sand (012 sc:red_sand) - Smooth warm canyon sand
TILE_PAINTERS[TILE.RED_SAND] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const redSandRamp = ['#b85c2d', '#c16434', '#ca6c3b', '#d37442', '#dc7d4a'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const warp = (smoothNoiseRes(u, v, 3.0, 1101) - 0.5) * 0.45;
      const ripple = Math.sin((u * 3.0 - v * 5.0 + warp) * Math.PI) * 0.5 + 0.5;
      const macro = fbmRes(u, v, 2.8, 1102);
      const val = Math.max(0, Math.min(1, ripple * 0.42 + macro * 0.42 + plasticCushionTone(u, v)));
      setResPx(set, px, py, R, sampleSoftRamp64(redSandRamp, val));
    }
  }
};

// 12: Clay (013 sc:clay) - Velvety smooth riverbed clay
TILE_PAINTERS[TILE.CLAY] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const clayRamp = ['#8f97a3', '#979fab', '#a0a8b3', '#a8b0bb', '#b0b8c3'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const macro = fbmRes(u, v, 2.8, 1201);
      const val = Math.max(0, Math.min(1, macro * 0.74 + plasticCushionTone(u, v) + 0.1));
      setResPx(set, px, py, R, sampleSoftRamp64(clayRamp, val));
    }
  }
};

// 13: Mud (014 sc:mud) - Smooth organic wetland mud
TILE_PAINTERS[TILE.MUD] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const mudRamp = ['#3d2f27', '#44352c', '#4c3c32', '#544338', '#5c4a3f'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const macro = fbmRes(u, v, 3.2, 1301);
      const clod = voronoiRes(u, v, 3, 1302);
      const val = Math.max(0, Math.min(1, macro * 0.65 + (1.0 - Math.min(1, clod.dist)) * 0.35));
      setResPx(set, px, py, R, sampleSoftRamp64(mudRamp, val));
    }
  }
};

// 14: Ice (015 sc:ice) - Clean frosted glacial ice with smooth glossy highlights
TILE_PAINTERS[TILE.ICE] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const iceRamp = ['#84b5e6', '#8ebee9', '#99c7ef', '#a4d0f4', '#b1d9f9'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const macro = fbmRes(u, v, 2.8, 1401);
      const sheenBand = Math.abs((u + v * 0.8) - 0.85) < 0.14 ? 0.25 : 0.0;
      const baseCol = sampleSoftRamp64(iceRamp, macro * 0.72 + plasticCushionTone(u, v));
      setResPx(set, px, py, R, sheenBand > 0 ? lerpColor(baseCol, '#dff1ff', sheenBand) : baseCol);
    }
  }
};

// 15: Snow Side (016 sc:snow) - Smooth powder snow mantle over clean soil
TILE_PAINTERS[TILE.SNOW_SIDE] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const snowRamp = ['#e6eff8', '#ecf3fa', '#f2f7fc', '#f7fafe', '#fcfdff'];
  paintSmoothSoil(set, R, 1501);

  for (let px = 0; px < R; px++) {
    const u = (px + 0.5) / R;
    const drift =
      Math.sin(u * Math.PI * 4.0) * 0.05 +
      Math.cos(u * Math.PI * 8.0) * 0.028;
    const hangV = 0.25 + drift;
    const hangPx = Math.max(2, Math.round(hangV * R));

    for (let py = 0; py <= hangPx && py < R; py++) {
      const v = (py + 0.5) / R;
      const n = fbmRes(u, v, 2.6, 1503);
      const topLight = Math.max(0, 1.0 - py / Math.max(1, hangPx)) * 0.35;
      const snowCol = sampleSoftRamp64(snowRamp, n * 0.65 + topLight);
      if (py < hangPx - 1) {
        setResPx(set, px, py, R, snowCol);
      } else if (py === hangPx - 1) {
        setResPx(set, px, py, R, '#d2e2f2');
      } else {
        setResPx(set, px, py, R, '#6e4e36');
      }
    }
  }
};

// 16: Snow Block (017 sc:snow_block) - Velvety alpine powder snow
TILE_PAINTERS[TILE.SNOW_BLOCK] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const snowRamp = ['#e8f0f9', '#edf4fb', '#f3f7fc', '#f8fbfe', '#fcfdff'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const drift = fbmRes(u, v, 2.6, 1601);
      const val = Math.max(0, Math.min(1, drift * 0.78 + plasticCushionTone(u, v)));
      setResPx(set, px, py, R, sampleSoftRamp64(snowRamp, val));
    }
  }
};

// 17: Granite (018 sc:granite) - Smooth warm rose-terracotta granite
TILE_PAINTERS[TILE.GRANITE] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const graniteRamp = ['#926354', '#9b6b5c', '#a47364', '#ad7c6c', '#b68575'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const macro = fbmRes(u, v, 3.2, 1701);
      const crystal = voronoiRes(u, v, 4, 1702);
      const val = Math.max(0, Math.min(1, macro * 0.55 + crystal.id * 0.28 + plasticCushionTone(u, v)));
      setResPx(set, px, py, R, sampleSoftRamp64(graniteRamp, val));
    }
  }
};

// 18: Diorite (019 sc:diorite) - Clean smooth ivory-gray diorite
TILE_PAINTERS[TILE.DIORITE] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const dioriteRamp = ['#b8b5b0', '#c2bfba', '#ccc9c4', '#d6d3ce', '#e0ddd8'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const macro = fbmRes(u, v, 3.2, 1801);
      const crystal = voronoiRes(u, v, 4, 1802);
      const val = Math.max(
        0,
        Math.min(1, macro * 0.55 + (1.0 - Math.min(1, crystal.dist)) * 0.28 + plasticCushionTone(u, v))
      );
      setResPx(set, px, py, R, sampleSoftRamp64(dioriteRamp, val));
    }
  }
};

// 19: Andesite (020 sc:andesite) - Calm plasticized neutral gray stone
TILE_PAINTERS[TILE.ANDESITE] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const andesiteRamp = ['#737679', '#7b7e81', '#838689', '#8b8e91', '#939699'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const macro = fbmRes(u, v, 3.0, 1901);
      const val = Math.max(0, Math.min(1, macro * 0.72 + plasticCushionTone(u, v) + 0.1));
      setResPx(set, px, py, R, sampleSoftRamp64(andesiteRamp, val));
    }
  }
};

// 20: Tuff (021 sc:tuff) - Smooth weathered olive-gray volcanic ash tuff
TILE_PAINTERS[TILE.TUFF] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const tuffRamp = ['#50544a', '#585c51', '#606459', '#686c61', '#707469'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const macro = fbmRes(u, v, 3.2, 2001);
      const clast = voronoiRes(u, v, 3, 2002);
      const val = Math.max(0, Math.min(1, macro * 0.58 + (1.0 - Math.min(1, clast.dist)) * 0.28 + plasticCushionTone(u, v)));
      setResPx(set, px, py, R, sampleSoftRamp64(tuffRamp, val));
    }
  }
};

// 21: Deepslate (022 sc:deepslate) - Smooth foliated slate layers
TILE_PAINTERS[TILE.DEEPSLATE] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const slateRamp = ['#32353d', '#393c45', '#40444e', '#484c57', '#505560'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const strata = Math.sin((v + Math.sin(u * Math.PI * 2) * 0.04) * Math.PI * 6.0) * 0.5 + 0.5;
      const macro = fbmRes(u, v, 3.0, 2101);
      const val = Math.max(0, Math.min(1, strata * 0.42 + macro * 0.44 + plasticCushionTone(u, v)));
      setResPx(set, px, py, R, sampleSoftRamp64(slateRamp, val));
    }
  }
};

// 22: Sandstone Side (023 sc:sandstone) - Clean layered warm sandstone
TILE_PAINTERS[TILE.SANDSTONE_SIDE] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const sandstoneRamp = ['#cbbd88', '#d2c591', '#dacd9a', '#e2d5a3', '#eadcad'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const band = Math.sin((v + (smoothNoiseRes(u, v, 3.0, 2201) - 0.5) * 0.06) * Math.PI * 6.0) * 0.5 + 0.5;
      const macro = fbmRes(u, v, 2.8, 2202);
      const topCap = v < 0.18 ? (1.0 - v / 0.18) * 0.22 : 0.0;
      const val = Math.max(0, Math.min(1, band * 0.44 + macro * 0.40 + topCap));
      setResPx(set, px, py, R, sampleSoftRamp64(sandstoneRamp, val));
    }
  }
};

// 23: Sandstone Top (023 sc:sandstone) - Smooth wind-polished sandstone top
TILE_PAINTERS[TILE.SANDSTONE_TOP] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const sandstoneRamp = ['#cfc18d', '#d6c895', '#ded09d', '#e5d8a6', '#ece0b0'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const macro = fbmRes(u, v, 2.8, 2301);
      const val = Math.max(0, Math.min(1, macro * 0.78 + plasticCushionTone(u, v) + 0.08));
      setResPx(set, px, py, R, sampleSoftRamp64(sandstoneRamp, val));
    }
  }
};

// 24: Red Sandstone Side (024 sc:red_sandstone) - Smooth stratified canyon sandstone
TILE_PAINTERS[TILE.RED_SANDSTONE_SIDE] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const redSandstoneRamp = ['#ae5627', '#b75e2e', '#c06635', '#c96e3c', '#d27744'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const band = Math.sin((v + (smoothNoiseRes(u, v, 3.0, 2401) - 0.5) * 0.06) * Math.PI * 6.0) * 0.5 + 0.5;
      const macro = fbmRes(u, v, 2.8, 2402);
      const topCap = v < 0.18 ? (1.0 - v / 0.18) * 0.22 : 0.0;
      const val = Math.max(0, Math.min(1, band * 0.44 + macro * 0.40 + topCap));
      setResPx(set, px, py, R, sampleSoftRamp64(redSandstoneRamp, val));
    }
  }
};

// 25: Red Sandstone Top (024 sc:red_sandstone) - Smooth canyon sandstone top
TILE_PAINTERS[TILE.RED_SANDSTONE_TOP] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const redSandstoneRamp = ['#b25829', '#bb6030', '#c46837', '#cd703e', '#d67846'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const macro = fbmRes(u, v, 2.8, 2501);
      const val = Math.max(0, Math.min(1, macro * 0.78 + plasticCushionTone(u, v) + 0.08));
      setResPx(set, px, py, R, sampleSoftRamp64(redSandstoneRamp, val));
    }
  }
};

function paintSmoothLogBark(
  set: PixelSetter,
  res: number,
  barkRamp: readonly string[],
  seed: number,
  ridgeCount: number = 4.0,
  mossRamp?: readonly string[]
): void {
  for (let py = 0; py < res; py++) {
    const v = (py + 0.5) / res;
    for (let px = 0; px < res; px++) {
      const u = (px + 0.5) / res;
      const warpU = u + Math.sin(v * Math.PI * 2.0 + seed) * 0.03;
      const ridge = Math.sin(warpU * Math.PI * 2.0 * ridgeCount) * 0.5 + 0.5;
      const fiber = smoothNoiseRes(u, v, 3.0, seed + 11);
      const val = Math.max(0, Math.min(1, ridge * 0.58 + fiber * 0.34 + 0.08));
      let col = sampleSoftRamp64(barkRamp, val);

      if (mossRamp) {
        const mossNoise = fbmRes(u, v, 3.2, seed + 71);
        if (mossNoise > 0.58) {
          const mossT = Math.min(1, (mossNoise - 0.58) / 0.25);
          col = lerpColor(col, sampleSoftRamp64(mossRamp, fiber), mossT * 0.78);
        }
      }
      setResPx(set, px, py, res, col);
    }
  }
}

function paintSmoothLogTop(
  set: PixelSetter,
  res: number,
  barkRimRamp: readonly string[],
  cambiumColor: string,
  heartwoodRamp: readonly string[],
  seed: number
): void {
  for (let py = 0; py < res; py++) {
    const v = (py + 0.5) / res;
    for (let px = 0; px < res; px++) {
      const u = (px + 0.5) / res;
      const dx = (u - 0.5) * 2.0;
      const dy = (v - 0.5) * 2.0;
      const cheb = Math.max(Math.abs(dx), Math.abs(dy));
      const rad = Math.hypot(dx, dy);
      const shapeDist = rad * 0.55 + cheb * 0.45;
      const grain = smoothNoiseRes(u, v, 4.0, seed);

      if (shapeDist > 0.85) {
        setResPx(set, px, py, res, sampleSoftRamp64(barkRimRamp, grain));
      } else if (shapeDist > 0.77) {
        const t = (shapeDist - 0.77) / 0.08;
        setResPx(set, px, py, res, lerpColor(cambiumColor, sampleSoftRamp64(barkRimRamp, grain), t));
      } else {
        const ringWave = Math.sin(shapeDist * Math.PI * 6.0 + (grain - 0.5) * 0.9) * 0.5 + 0.5;
        const val = Math.max(0, Math.min(1, ringWave * 0.62 + grain * 0.30 + 0.08));
        setResPx(set, px, py, res, sampleSoftRamp64(heartwoodRamp, val));
      }
    }
  }
}

// 26: Terracotta (025 sc:terracotta) - Clean warm baked clay terracotta
TILE_PAINTERS[TILE.TERRACOTTA] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const terraRamp = ['#8a5039', '#925740', '#9b5f47', '#a4674e', '#ad6f55'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const strata = Math.sin(v * Math.PI * 4.0 + smoothNoiseRes(u, v, 3.0, 2601) * 0.8) * 0.5 + 0.5;
      const macro = fbmRes(u, v, 2.8, 2602);
      const val = Math.max(0, Math.min(1, strata * 0.35 + macro * 0.50 + plasticCushionTone(u, v)));
      setResPx(set, px, py, R, sampleSoftRamp64(terraRamp, val));
    }
  }
};

// 27: Oak Log Side (026 sc:oak_log)
TILE_PAINTERS[TILE.OAK_LOG_SIDE] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const oakBarkRamp = ['#4f3820', '#594026', '#64492d', '#6f5234', '#7b5c3b'];
  paintSmoothLogBark(set, normalizeResolution(res), oakBarkRamp, 2701, 4.0);
};

// 28: Oak Log Top (026 sc:oak_log)
TILE_PAINTERS[TILE.OAK_LOG_TOP] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const oakBarkRim = ['#4a351e', '#563e24', '#63482b'];
  const oakHeartwood = ['#9e7d49', '#a98751', '#b49159', '#bf9c62', '#caa76b'];
  paintSmoothLogTop(set, normalizeResolution(res), oakBarkRim, '#6d5131', oakHeartwood, 2801);
};

// 29: Oak Leaves (027 sc:oak_leaves)
TILE_PAINTERS[TILE.OAK_LEAVES] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  paintBotanicalLeaves32(set, '#3b6f24', '#6ca443', 2901, 'OAK_LEAVES', normalizeResolution(res));
};

// 30: Birch Log Side (028 sc:birch_log)
TILE_PAINTERS[TILE.BIRCH_LOG_SIDE] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const birchBarkRamp = ['#d6d0c5', '#ded8ce', '#e6e1d7', '#ede8df', '#f4f0e8'];
  const lenticelRamp = ['#4e4841', '#635d54', '#787167'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const sheet = smoothNoiseRes(u, v, 3.0, 3001);
      let col = sampleSoftRamp64(birchBarkRamp, sheet * 0.72 + plasticCushionTone(u, v) + 0.14);

      const markField = smoothNoiseRes(u, v * 3.8, 7.0, 3003);
      const markMask = smoothNoiseRes(u, v * 1.6, 4.0, 3004);
      if (markField > 0.72 && markMask > 0.50) {
        const markStrength = Math.min(1, ((markField - 0.72) / 0.20) * ((markMask - 0.50) / 0.30));
        col = lerpColor(col, sampleSoftRamp64(lenticelRamp, 1.0 - markStrength), markStrength * 0.80);
      }
      setResPx(set, px, py, R, col);
    }
  }
};

// 31: Birch Log Top (028 sc:birch_log)
TILE_PAINTERS[TILE.BIRCH_LOG_TOP] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const birchBarkRim = ['#d2ccc1', '#dcd6cc', '#e6e1d7'];
  const birchHeartwood = ['#c5b78c', '#cfc196', '#d8cba0', '#e1d5ab', '#e9deb6'];
  paintSmoothLogTop(set, normalizeResolution(res), birchBarkRim, '#b0a480', birchHeartwood, 3101);
};

// 32: Birch Leaves (029 sc:birch_leaves)
TILE_PAINTERS[TILE.BIRCH_LEAVES] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  paintBotanicalLeaves32(set, '#4f7f27', '#84bd48', 3201, 'BIRCH_LEAVES', normalizeResolution(res));
};

// 33: Spruce Log Side (030 sc:spruce_log)
TILE_PAINTERS[TILE.SPRUCE_LOG_SIDE] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const spruceBarkRamp = ['#312115', '#3a281a', '#443020', '#4e3826', '#58402c'];
  paintSmoothLogBark(set, normalizeResolution(res), spruceBarkRamp, 3301, 5.0);
};

// 34: Spruce Log Top (030 sc:spruce_log)
TILE_PAINTERS[TILE.SPRUCE_LOG_TOP] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const spruceBarkRim = ['#2f2014', '#392719', '#442f1f'];
  const spruceHeartwood = ['#5f4428', '#6a4d2f', '#755636', '#805f3d', '#8b6844'];
  paintSmoothLogTop(set, normalizeResolution(res), spruceBarkRim, '#4c351f', spruceHeartwood, 3401);
};

// 35: Spruce Leaves (031 sc:spruce_leaves)
TILE_PAINTERS[TILE.SPRUCE_LEAVES] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  paintBotanicalLeaves32(set, '#265031', '#4d8458', 3501, 'SPRUCE_LEAVES', normalizeResolution(res));
};

// 36: Acacia Log Side (032 sc:acacia_log)
TILE_PAINTERS[TILE.ACACIA_LOG_SIDE] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const acaciaBarkRamp = ['#585550', '#625e59', '#6c6862', '#76726c', '#807c76'];
  paintSmoothLogBark(set, normalizeResolution(res), acaciaBarkRamp, 3601, 4.0);
};

// 37: Acacia Log Top (032 sc:acacia_log)
TILE_PAINTERS[TILE.ACACIA_LOG_TOP] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const acaciaBarkRim = ['#55524d', '#605d57', '#6c6862'];
  const acaciaHeartwood = ['#aa582b', '#b66132', '#c26b39', '#ce7541', '#d87f49'];
  paintSmoothLogTop(set, normalizeResolution(res), acaciaBarkRim, '#7e4d2e', acaciaHeartwood, 3701);
};

// 38: Acacia Leaves (033 sc:acacia_leaves)
TILE_PAINTERS[TILE.ACACIA_LEAVES] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  paintBotanicalLeaves32(set, '#516a24', '#85a83e', 3801, 'ACACIA_LEAVES', normalizeResolution(res));
};

// 39: Jungle Log Side (034 sc:jungle_log)
TILE_PAINTERS[TILE.JUNGLE_LOG_SIDE] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const jungleBarkRamp = ['#4b3923', '#564229', '#614b30', '#6c5436', '#775e3d'];
  const mossRamp = ['#3f6126', '#4d7330', '#5c853a', '#6b9645'];
  paintSmoothLogBark(set, normalizeResolution(res), jungleBarkRamp, 3901, 3.5, mossRamp);
};

// 40: Jungle Log Top (034 sc:jungle_log)
TILE_PAINTERS[TILE.JUNGLE_LOG_TOP] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const jungleBarkRim = ['#493722', '#554129', '#624b30'];
  const jungleHeartwood = ['#8b693b', '#967242', '#a17b49', '#ac8551', '#b68e59'];
  paintSmoothLogTop(set, normalizeResolution(res), jungleBarkRim, '#6c512e', jungleHeartwood, 4001);
};

// 41: Jungle Leaves (035 sc:jungle_leaves)
TILE_PAINTERS[TILE.JUNGLE_LEAVES] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  paintBotanicalLeaves32(set, '#2f6d24', '#63b043', 4101, 'JUNGLE_LEAVES', normalizeResolution(res));
};

// 42: Short Grass (036 sc:short_grass) - Clean Bare Bones x Hytale grassy tuft blades
TILE_PAINTERS[TILE.SHORT_GRASS] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  for (let py = 0; py < R; py++) {
    for (let px = 0; px < R; px++) {
      setResPx(set, px, py, R, '#5a9c37', 0);
    }
  }

  const ramp = ['#48842c', '#549533', '#62a63c', '#72b846', '#84c850', '#98d95e'];
  const s = R / 64;

  // Dense basal turf layer
  for (let px = 0; px < R; px++) {
    const u = (px + 0.5) / R;
    const turfTop = Math.round((52 - Math.sin(u * Math.PI * 6) * 2.5) * s);
    for (let py = turfTop; py < R; py++) {
      const ht = (R - 1 - py) / Math.max(1, R - 1 - turfTop);
      setResPx(set, px, py, R, ramp[Math.min(3, Math.floor(ht * 3.5))], 1);
    }
  }

  const bladeCount = R <= 16 ? 7 : R <= 32 ? 12 : 20;
  for (let b = 0; b < bladeCount; b++) {
    const h1 = ((b * 73 + 19) % 100) / 100;
    const h2 = ((b * 37 + 53) % 100) / 100;
    const baseU = (b + 0.5) / bladeCount + (h1 - 0.5) * 0.04;
    const topV = 0.36 + h2 * 0.24;
    const archDir = (b % 2 === 0 ? 1 : -1) * (0.45 + h1 * 0.75);
    const leanU = 0.07 * archDir;

    const topPy = Math.max(0, Math.round(topV * R));
    for (let py = topPy; py < R; py++) {
      const v = (py + 0.5) / R;
      const t = (1.0 - v) / Math.max(0.05, 1.0 - topV);
      const cu = baseU + Math.pow(t, 1.45) * leanU;
      const halfW = Math.max(0.5, (1.0 - Math.pow(t, 1.25) * 0.78) * Math.max(0.75, 2.0 * s));
      const minX = Math.max(0, Math.floor(cu * R - halfW));
      const maxX = Math.min(R - 1, Math.ceil(cu * R + halfW));
      for (let px = minX; px <= maxX; px++) {
        const tone = Math.max(0, Math.min(0.99, t * 0.78 + (b % 2) * 0.12));
        setResPx(set, px, py, R, ramp[Math.min(ramp.length - 1, Math.floor(tone * ramp.length))], 1);
      }
    }
  }
};

// 43: Tall Grass (037 sc:tall_grass) - Tall prairie grass blades with warm golden plumes
TILE_PAINTERS[TILE.TALL_GRASS] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  for (let py = 0; py < R; py++) {
    for (let px = 0; px < R; px++) {
      setResPx(set, px, py, R, '#5a9c37', 0);
    }
  }

  const ramp = ['#48842c', '#549533', '#62a63c', '#72b846', '#84c850', '#98d95e'];
  const s = R / 64;

  for (let px = 0; px < R; px++) {
    const u = (px + 0.5) / R;
    const turfTop = Math.round((50 - Math.sin(u * Math.PI * 6 + 1.0) * 2.5) * s);
    for (let py = turfTop; py < R; py++) {
      const ht = (R - 1 - py) / Math.max(1, R - 1 - turfTop);
      setResPx(set, px, py, R, ramp[Math.min(3, Math.floor(ht * 3.5))], 1);
    }
  }

  const bladeCount = R <= 16 ? 7 : R <= 32 ? 13 : 22;
  for (let b = 0; b < bladeCount; b++) {
    const h1 = ((b * 67 + 11) % 100) / 100;
    const h2 = ((b * 43 + 29) % 100) / 100;
    const baseU = (b + 0.5) / bladeCount + (h1 - 0.5) * 0.04;
    const topV = 0.08 + h2 * 0.25;
    const archDir = (b % 2 === 0 ? 1 : -1) * (0.45 + h1 * 0.8);
    const leanU = 0.09 * archDir;
    const hasSeed = b % 3 === 1 && topV <= 0.26;

    const topPy = Math.max(0, Math.round(topV * R));
    for (let py = topPy; py < R; py++) {
      const v = (py + 0.5) / R;
      const t = (1.0 - v) / Math.max(0.05, 1.0 - topV);
      const cu = baseU + Math.pow(t, 1.45) * leanU;
      const halfW = Math.max(0.5, (1.0 - Math.pow(t, 1.25) * 0.78) * Math.max(0.75, 2.0 * s));
      const minX = Math.max(0, Math.floor(cu * R - halfW));
      const maxX = Math.min(R - 1, Math.ceil(cu * R + halfW));
      for (let px = minX; px <= maxX; px++) {
        let col: string;
        if (hasSeed && t >= 0.78) {
          col = t >= 0.90 ? '#f6cf52' : '#dea734';
        } else {
          const tone = Math.max(0, Math.min(0.99, t * 0.78 + (b % 2) * 0.12));
          col = ramp[Math.min(ramp.length - 1, Math.floor(tone * ramp.length))];
        }
        setResPx(set, px, py, R, col, 1);
      }
    }
  }
};

function paintSmoothFern(set: PixelSetter, res: number, isLarge: boolean): void {
  const frondRamp = ['#46822c', '#539434', '#60a63b', '#70b745', '#82c850', '#96d95e'];
  for (let py = 0; py < res; py++) {
    for (let px = 0; px < res; px++) {
      setResPx(set, px, py, res, '#5a9c37', 0);
    }
  }

  const topV = isLarge ? 0.08 : 0.16;
  const centerL = Math.floor(res / 2) - 1;
  const centerR = Math.floor(res / 2);

  for (let py = Math.round(topV * res); py < res; py++) {
    const v = (py + 0.5) / res;
    const t = 1.0 - (v - topV) / (1.0 - topV);
    setResPx(set, centerL, py, res, sampleSoftRamp64(frondRamp, 0.32 + t * 0.4), 1);
    setResPx(set, centerR, py, res, sampleSoftRamp64(frondRamp, 0.22 + t * 0.35), 1);
  }

  const branchCount = res <= 16 ? 5 : res <= 32 ? 8 : 11;
  for (let b = 0; b < branchCount; b++) {
    const progress = b / Math.max(1, branchCount - 1);
    const basePy = Math.round((topV + 0.06 + progress * (0.86 - topV)) * res);
    const maxSpan = Math.max(2, Math.round((0.12 + Math.sin(progress * Math.PI * 0.88) * (isLarge ? 0.34 : 0.28)) * res));
    for (let d = 1; d <= maxSpan; d++) {
      const u = d / Math.max(1, maxSpan);
      const arch = Math.round(u * u * (res * 0.06));
      const fy = basePy - arch;
      const baseVal = 0.28 + (1.0 - progress) * 0.34 + u * 0.36;
      const colMid = sampleSoftRamp64(frondRamp, baseVal);
      setResPx(set, centerL - d, fy, res, colMid, 1);
      setResPx(set, centerR + d, fy, res, colMid, 1);
      if (res >= 32 && u < 0.85) {
        setResPx(set, centerL - d, fy - 1, res, sampleSoftRamp64(frondRamp, Math.min(1, baseVal + 0.12)), 1);
        setResPx(set, centerR + d, fy - 1, res, sampleSoftRamp64(frondRamp, Math.min(1, baseVal + 0.12)), 1);
      }
    }
  }
}

// 44: Fern (038 sc:fern)
TILE_PAINTERS[TILE.FERN] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  paintSmoothFern(set, normalizeResolution(res), false);
};

// 45: Large Fern (039 sc:large_fern)
TILE_PAINTERS[TILE.LARGE_FERN] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  paintSmoothFern(set, normalizeResolution(res), true);
};

// 46: Dead Bush (040 sc:dead_bush) - Clean desert dry branches
TILE_PAINTERS[TILE.DEAD_BUSH] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const twigRamp = ['#543a21', '#654729', '#775633', '#89653d', '#9a7448'];
  for (let py = 0; py < R; py++) {
    for (let px = 0; px < R; px++) {
      setResPx(set, px, py, R, '#775633', 0);
    }
  }

  const drawBranch = (u0: number, v0: number, u1: number, v1: number, radiusPx: number) => {
    const x0 = u0 * R;
    const y0 = v0 * R;
    const x1 = u1 * R;
    const y1 = v1 * R;
    const steps = Math.max(4, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      const r = Math.max(0.55, radiusPx * (1.0 - t * 0.35));
      for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) {
        for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
          if (Math.hypot(dx, dy) <= r) {
            const shade = Math.max(0, Math.min(1, t * 0.55 + (1.0 - (dx + r) / (2 * r)) * 0.45));
            setResPx(set, Math.round(cx + dx), Math.round(cy + dy), R, sampleSoftRamp64(twigRamp, shade), 1);
          }
        }
      }
    }
  };

  const s = R / 64;
  drawBranch(0.50, 0.98, 0.50, 0.50, Math.max(0.75, 2.2 * s));
  drawBranch(0.50, 0.72, 0.22, 0.34, Math.max(0.65, 1.6 * s));
  drawBranch(0.50, 0.66, 0.76, 0.32, Math.max(0.65, 1.6 * s));
  drawBranch(0.50, 0.52, 0.34, 0.16, Math.max(0.55, 1.3 * s));
  drawBranch(0.50, 0.52, 0.65, 0.19, Math.max(0.55, 1.3 * s));
  drawBranch(0.30, 0.44, 0.14, 0.22, Math.max(0.5, 1.0 * s));
  drawBranch(0.70, 0.41, 0.84, 0.22, Math.max(0.5, 1.0 * s));
};

// 47: Cactus Side (041 sc:cactus) - Clean fluted saguaro cactus ribs with soft spines
TILE_PAINTERS[TILE.CACTUS_SIDE] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const cactusRamp = ['#315820', '#3d6b28', '#4a7f31', '#58933b', '#67a646', '#76b852'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const ribPhase = ((u * 4.0) % 1.0) * Math.PI * 2.0;
      const ribHeight = Math.sin(ribPhase - Math.PI * 0.5) * 0.5 + 0.5;
      const ribIdx = Math.floor(u * 4.0);
      const macro = fbmRes(u, v, 2.8, 4701);
      const val = Math.max(0, Math.min(1, ribHeight * 0.72 + macro * 0.18 + plasticCushionTone(u, v) * 0.5));
      let col = sampleSoftRamp64(cactusRamp, val);

      const areoleV = ((ribIdx % 2 === 0 ? 0.25 : 0.0) + 0.22) % 0.5;
      const localV = (v % 0.5) - areoleV;
      const localU = (u * 4.0) % 1.0 - 0.5;
      if (Math.hypot(localU * 0.25, localV) < 0.055) {
        col = '#ded8cc';
      }
      setResPx(set, px, py, R, col, 1);
    }
  }
};

// 48: Cactus Top (041 sc:cactus) - Star-ribbed smooth cactus crown
TILE_PAINTERS[TILE.CACTUS_TOP] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const cactusRamp = ['#315820', '#3e6d28', '#4c8232', '#5b963d', '#6ba948'];
  for (let py = 0; py < R; py++) {
    const v = (py + 0.5) / R;
    for (let px = 0; px < R; px++) {
      const u = (px + 0.5) / R;
      const dx = (u - 0.5) * 2.0;
      const dy = (v - 0.5) * 2.0;
      const r = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const ribWave = Math.cos(angle * 8.0) * 0.5 + 0.5;

      if (r < 0.22) {
        setResPx(set, px, py, R, '#cfc9bc', 1);
      } else {
        const rimShade = r > 0.85 ? Math.max(0.65, 1.0 - (r - 0.85) * 1.1) : 1.0;
        const val = Math.max(0, Math.min(1, (ribWave * 0.64 + (1.0 - r * 0.3) * 0.36) * rimShade));
        setResPx(set, px, py, R, sampleSoftRamp64(cactusRamp, val), 1);
      }
    }
  }
};

// 49: Sugar Cane (042 sc:sugar_cane) - Clean bamboo-style segmented stalks
TILE_PAINTERS[TILE.SUGAR_CANE] = (set, res = DEFAULT_TEXTURE_RESOLUTION) => {
  const R = normalizeResolution(res);
  const stalkRamp = ['#456e25', '#55832e', '#669838', '#79ad43', '#8dc150', '#a0d260'];
  for (let py = 0; py < R; py++) {
    for (let px = 0; px < R; px++) {
      setResPx(set, px, py, R, '#669838', 0);
    }
  }

  const s = R / 64;
  const stalks = [
    { cu: 0.26, halfW: Math.max(0.85, 4.5 * s), nodeOff: 0.0 },
    { cu: 0.52, halfW: Math.max(1.0, 5.0 * s), nodeOff: 0.14 },
    { cu: 0.76, halfW: Math.max(0.85, 4.2 * s), nodeOff: 0.07 },
  ];

  for (const st of stalks) {
    const cx = st.cu * R;
    const minX = Math.max(0, Math.floor(cx - st.halfW));
    const maxX = Math.min(R - 1, Math.ceil(cx + st.halfW));
    for (let py = 0; py < R; py++) {
      const v = (py + 0.5) / R;
      const nodePhase = ((v + st.nodeOff) * 3.0) % 1.0;
      const isNode = nodePhase < 0.08;
      const isNodeHi = nodePhase >= 0.08 && nodePhase < 0.15;

      for (let px = minX; px <= maxX; px++) {
        const nx = (px + 0.5 - cx) / st.halfW;
        if (Math.abs(nx) <= 1.0) {
          const cyl = Math.sqrt(Math.max(0, 1.0 - nx * nx));
          const light = cyl * 0.72 + (1.0 - (nx + 1.0) * 0.5) * 0.28;
          let col = sampleSoftRamp64(stalkRamp, light);
          if (isNode) col = lerpColor(col, '#3b5b21', 0.55);
          else if (isNodeHi) col = lerpColor(col, '#b8df85', 0.45);
          setResPx(set, px, py, R, col, 1);
        }
      }
    }
  }
};

// 515: Fire (sc:fire) - Fixed 64x64 organic teardrop multi-tongue flame (shader tile)
TILE_PAINTERS[TILE.FIRE] = (set) => {
  for (let py = 0; py < 64; py++) {
    for (let px = 0; px < 64; px++) {
      set(px, py, '#000000', 0);
    }
  }

  for (let py = 0; py < 64; py++) {
    const h = 1.0 - (py + 0.5) / 64.0;
    for (let px = 0; px < 64; px++) {
      const fx = (px + 0.5) / 64.0;
      const sway = Math.sin(h * 4.2 + 0.35) * 0.045 * h * h;
      const dx = fx - 0.5 - sway;
      const ax = Math.abs(dx) * 2.0;

      const baseBowl = Math.max(0, Math.min(1, (h + 0.04 * (1.0 - ax * ax)) / 0.14));
      const smoothBowl = baseBowl * baseBowl * (3.0 - 2.0 * baseBowl);
      const heightEnv = smoothBowl * Math.pow(Math.max(0.0, 1.0 - h * 1.08), 0.72);

      const centerLobe = Math.exp(-Math.pow(dx * 3.5, 2.0));
      const leftLobe = 0.58 * Math.exp(-Math.pow((dx + 0.15) * 5.4, 2.0)) * (1.0 - h * 0.32);
      const rightLobe = 0.58 * Math.exp(-Math.pow((dx - 0.15) * 5.4, 2.0)) * (1.0 - h * 0.32);
      const shapeEnv = Math.min(1.15, centerLobe + leftLobe * 0.55 + rightLobe * 0.55);

      const wave =
        Math.sin(fx * 11.0 + h * 9.5 + 0.7) * 0.06 +
        Math.cos(fx * 17.0 - h * 13.0 + 1.4) * 0.04;
      const radialMask = Math.max(0.0, Math.min(1.0, (0.80 - ax) / 0.42));
      const heat = shapeEnv * heightEnv + wave * shapeEnv * radialMask * (0.3 + 0.7 * h);

      if (ax > 0.78 || h > 0.92 || heat < 0.28) {
        continue;
      }

      const tNorm = Math.max(0.0, Math.min(1.0, (heat - 0.28) / 0.68));
      let r: number, g: number, b: number;
      if (h < 0.09 && ax < 0.34 && heat > 0.72) {
        r = 218; g = 240; b = 255;
      } else if (tNorm > 0.82) {
        const u = (tNorm - 0.82) / 0.18;
        r = 255;
        g = Math.round(224 + 28 * u);
        b = Math.round(70 + 155 * u);
      } else if (tNorm > 0.52) {
        const u = (tNorm - 0.52) / 0.30;
        r = 255;
        g = Math.round(125 + 99 * u);
        b = Math.round(14 + 56 * u);
      } else if (tNorm > 0.22) {
        const u = (tNorm - 0.22) / 0.30;
        r = Math.round(215 + 40 * u);
        g = Math.round(38 + 87 * u);
        b = Math.round(6 + 8 * u);
      } else {
        const u = tNorm / 0.22;
        r = Math.round(85 + 130 * u);
        g = Math.round(10 + 28 * u);
        b = Math.round(4 + 2 * u);
      }
      const hex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
      set(px, py, hex, 1.0);
    }
  }
};

// Register all extended procedural tile painters (soils, minerals, logs, leaves, flowers, abyssal/inferno)
registerExtendedPainters(TILE_PAINTERS);
