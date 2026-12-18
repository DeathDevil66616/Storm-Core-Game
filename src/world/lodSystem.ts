/**
 * STORM CORE — HIERARCHICAL LOD (1..64), MACRO-TILE PARTITIONING & HORIZON SHADING
 *
 * Pure, dependency-free spatial math shared by ChunkManager (main thread),
 * chunkWorker (background meshing), and headless automated tests.
 */

export type LodLevel = 1 | 2 | 4 | 8 | 16 | 32 | 64;

/**
 * 4-tier Vegetation LOD synchronized with terrain chunk LOD:
 * 0 = Full 3D flora models & clusters (LOD 1)
 * 1 = Streamlined 3D flora models (LOD 2)
 * 2 = Lightweight double-sided crossed botanical cards (LOD 4)
 * 3 = Distant horizon woodland/canopy silhouette cards (LOD 8..64)
 */
export type VegetationLodTier = 0 | 1 | 2 | 3;

export function computeVegetationLodTier(lod: number): VegetationLodTier {
  if (lod <= 1) return 0;
  if (lod <= 2) return 1;
  if (lod <= 4) return 2;
  return 3;
}

export interface LodThresholdConfig {
  renderDistance: number;
  horizonDistance: number;
  lodDistanceFactor: number;
  isInferno: boolean;
  /** Scales only outer LOD 8..64 ring thresholds; never degrades LOD 1 or LOD 2. */
  distantLodScale?: number;
  /** Chunk distance deadband preventing LOD flip-flop thrashing along ring borders. */
  hysteresisChunks?: number;
}

export interface HorizonTileSpec {
  key: string;
  cx: number;
  cz: number;
  spanChunks: 1 | 2 | 4;
  lod: LodLevel;
  dist: number;
}

export interface HorizonSurfaceInput {
  wx: number;
  wz: number;
  rawH: number;
  seaLevelY: number;
  slope: number;
  biomeId: string;
  biomeFamily: string;
  treeDensity: number;
  snowProbability: number;
  temperature: number;
  humidity: number;
  eligibleForSnow: boolean;
  isOcean: boolean;
  isBeach: boolean;
  riverInfluence: number;
  valleyInfluence: number;
  allowNaturalWater: boolean;
  distantVegetationDensity: number;
  kingdomId?: string;
  surfaceBlock?: string;
}

export interface HorizonSurfaceSample {
  r: number;
  g: number;
  b: number;
  canopyLiftMeters: number;
  isWater: boolean;
  isWaterfall: boolean;
}

export function resolveSpanChunksForLod(lod: number): 1 | 2 | 4 {
  if (lod >= 64) return 4;
  if (lod >= 32) return 2;
  return 1;
}

export function getEffectiveHorizonChunks(cfg: LodThresholdConfig): number {
  if (cfg.isInferno) {
    return Math.max(2, Math.round(cfg.renderDistance));
  }
  const safeRender = Math.max(2, cfg.renderDistance);
  const clampedHorizon = Math.max(safeRender, Math.min(80, Math.round(cfg.horizonDistance)));
  return clampedHorizon;
}

interface ResolvedThresholds {
  t12: number;
  t24: number;
  t48: number;
  t8_16: number;
  t16_32: number;
  t32_64: number;
  effectiveHorizon: number;
}

export function computeLodThresholds(cfg: LodThresholdConfig): ResolvedThresholds {
  const safeRender = Math.max(2, cfg.renderDistance);
  const lodF = Math.max(0, Math.min(1, cfg.lodDistanceFactor));
  const distantScale = Math.max(0.45, Math.min(1.25, cfg.distantLodScale ?? 1.0));
  const effectiveHorizon = getEffectiveHorizonChunks(cfg);

  // Near tiers (LOD 1 & LOD 2) NEVER scale down under distantLodScale
  const t12 = lodF <= 0 ? 1e6 : Math.max(2.5, safeRender * (1.0 - 0.65 * lodF));
  const t24 = lodF <= 0 ? 1e6 : Math.max(4.5, safeRender * (1.0 - 0.35 * lodF));
  const t48 = safeRender;

  const outerSpan = Math.max(4, effectiveHorizon - safeRender);
  const t8_16 = safeRender + Math.min(5.0, Math.max(1.8, outerSpan * 0.16 * distantScale));
  const t16_32 = safeRender + Math.max(5.5, outerSpan * 0.42 * distantScale);
  const t32_64 = safeRender + Math.max(10.0, outerSpan * 0.72 * distantScale);

  return { t12, t24, t48, t8_16, t16_32, t32_64, effectiveHorizon };
}

function classifyWithoutHysteresis(
  distChunks: number,
  t: ResolvedThresholds,
  isInferno: boolean,
  allowMacro: boolean
): LodLevel {
  if (!isInferno && distChunks > t.t48) {
    if (allowMacro && distChunks > t.t32_64) return 64;
    if (allowMacro && distChunks > t.t16_32) return 32;
    if (distChunks > t.t8_16) return 16;
    return 8;
  }
  if (distChunks >= t.t24) return 4;
  if (distChunks >= t.t12) return 2;
  return 1;
}

/**
 * Resolves target LOD (1, 2, 4, 8, 16, 32, 64) with +/- hysteresis deadband
 * so camera micro-movements near a threshold never trigger chunk rebuild thrashing.
 */
export function resolveTargetLodWithHysteresis(
  distChunks: number,
  prevLod: number | undefined,
  cfg: LodThresholdConfig,
  allowMacro: boolean = true
): LodLevel {
  const t = computeLodThresholds(cfg);
  const candidate = classifyWithoutHysteresis(distChunks, t, cfg.isInferno, allowMacro);

  if (prevLod === undefined || prevLod === candidate) {
    return candidate;
  }

  const h = Math.max(0, cfg.hysteresisChunks ?? 0.65);
  if (h <= 0) return candidate;

  const movingCoarser = candidate > prevLod;
  const shift = movingCoarser ? h : -h;

  // Evaluate against shifted threshold table when stepping away from previous tier
  const shifted: ResolvedThresholds = {
    t12: t.t12 + shift,
    t24: t.t24 + shift,
    t48: t.t48 + shift,
    t8_16: t.t8_16 + shift,
    t16_32: t.t16_32 + shift,
    t32_64: t.t32_64 + shift,
    effectiveHorizon: t.effectiveHorizon,
  };
  const confirmed = classifyWithoutHysteresis(distChunks, shifted, cfg.isInferno, allowMacro);

  if (movingCoarser) {
    return confirmed > prevLod ? confirmed : (prevLod as LodLevel);
  }
  return confirmed < prevLod ? confirmed : (prevLod as LodLevel);
}

/**
 * Computes minimum Chebyshev/Euclidean horizontal distance from (px, pz) to an axis-aligned
 * chunk block [bx .. bx + span - 1] x [bz .. bz + span - 1].
 */
function minDistanceToChunkBlock(
  px: number,
  pz: number,
  bx: number,
  bz: number,
  span: number
): number {
  const minX = bx;
  const maxX = bx + span - 1;
  const minZ = bz;
  const maxZ = bz + span - 1;
  const nx = Math.max(minX, Math.min(px, maxX));
  const nz = Math.max(minZ, Math.min(pz, maxZ));
  return Math.hypot(nx - px, nz - pz);
}

/**
 * Quadtree-disjoint 4x4 -> 2x2 -> 1x1 world grid partitioning across inner chunks and outer horizon.
 * Guarantees ZERO spatial overlap and ZERO gaps across LOD 1, 2, 4, 8, 16, 32, and 64.
 */
export function buildHorizonRenderGrid(
  playerCx: number,
  playerCz: number,
  cfg: LodThresholdConfig,
  prevActiveLods?: ReadonlyMap<string, number>
): HorizonTileSpec[] {
  const t = computeLodThresholds(cfg);
  const horizon = t.effectiveHorizon;
  const h = Math.max(0, cfg.hysteresisChunks ?? 0.65);
  const useMacroTiles = !cfg.isInferno && horizon > t.t48 + 7;
  const out: HorizonTileSpec[] = [];

  if (!useMacroTiles) {
    for (let x = -horizon; x <= horizon; x++) {
      for (let z = -horizon; z <= horizon; z++) {
        const dist = Math.hypot(x, z);
        if (dist <= horizon) {
          const cx = playerCx + x;
          const cz = playerCz + z;
          const key = `${cx},${cz}`;
          const prev = prevActiveLods?.get(key);
          const lod = resolveTargetLodWithHysteresis(dist, prev, cfg, false);
          out.push({ key, cx, cz, spanChunks: 1, lod, dist });
        }
      }
    }
    return out;
  }

  const minBx = Math.floor((playerCx - horizon) / 4) * 4;
  const maxBx = Math.floor((playerCx + horizon) / 4) * 4;
  const minBz = Math.floor((playerCz - horizon) / 4) * 4;
  const maxBz = Math.floor((playerCz + horizon) / 4) * 4;

  for (let bx = minBx; bx <= maxBx; bx += 4) {
    for (let bz = minBz; bz <= maxBz; bz += 4) {
      const minD4 = minDistanceToChunkBlock(playerCx, playerCz, bx, bz, 4);
      if (minD4 > horizon) continue;

      const centerD4 = Math.hypot(bx + 1.5 - playerCx, bz + 1.5 - playerCz);
      const key4 = `M:4:${bx},${bz}`;
      const had64 = prevActiveLods?.get(key4) === 64;
      const thr64 = t.t32_64 + (had64 ? -h : h);

      if (minD4 > thr64) {
        out.push({ key: key4, cx: bx, cz: bz, spanChunks: 4, lod: 64, dist: centerD4 });
        continue;
      }

      // Subdivide 4x4 into four disjoint 2x2 cells
      for (let ox2 = 0; ox2 < 4; ox2 += 2) {
        for (let oz2 = 0; oz2 < 4; oz2 += 2) {
          const hx = bx + ox2;
          const hz = bz + oz2;
          const minD2 = minDistanceToChunkBlock(playerCx, playerCz, hx, hz, 2);
          if (minD2 > horizon) continue;

          const centerD2 = Math.hypot(hx + 0.5 - playerCx, hz + 0.5 - playerCz);
          const key2 = `M:2:${hx},${hz}`;
          const had32 = prevActiveLods?.get(key2) === 32;
          const thr32 = t.t16_32 + (had32 ? -h : h);

          if (minD2 > thr32) {
            out.push({ key: key2, cx: hx, cz: hz, spanChunks: 2, lod: 32, dist: centerD2 });
            continue;
          }

          // Subdivide 2x2 into four disjoint 1x1 chunks
          for (let ox1 = 0; ox1 < 2; ox1++) {
            for (let oz1 = 0; oz1 < 2; oz1++) {
              const cx = hx + ox1;
              const cz = hz + oz1;
              const dist = Math.hypot(cx - playerCx, cz - playerCz);
              if (dist <= horizon) {
                const key1 = `${cx},${cz}`;
                const prev1 = prevActiveLods?.get(key1);
                const lod = resolveTargetLodWithHysteresis(dist, prev1, cfg, false);
                out.push({ key: key1, cx, cz, spanChunks: 1, lod, dist });
              }
            }
          }
        }
      }
    }
  }

  return out;
}

function hash2D(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothNoise2D(wx: number, wz: number, scale: number): number {
  const sx = wx * scale;
  const sz = wz * scale;
  const ix = Math.floor(sx);
  const iz = Math.floor(sz);
  const fx = sx - ix;
  const fz = sz - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);
  return (a * (1 - ux) + b * ux) * (1 - uz) + (c * (1 - ux) + d * ux) * uz;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Evaluates AAA distant terrain coloration (oceans, lakes, rivers, cascades/waterfalls,
 * sandy riverbanks, rocky cliffs, alpine snow peaks, 3D woodland canopies with autumn accents,
 * and subtle greyish valley-mist grounding) for LOD 8/16/32/64 vertices.
 */
export function evaluateHorizonSurfaceSample(input: HorizonSurfaceInput): HorizonSurfaceSample {
  const {
    wx,
    wz,
    rawH,
    seaLevelY,
    slope,
    biomeId,
    biomeFamily,
    treeDensity,
    snowProbability,
    temperature,
    humidity,
    eligibleForSnow,
    isOcean,
    isBeach,
    riverInfluence,
    valleyInfluence,
    allowNaturalWater,
    distantVegetationDensity,
    kingdomId,
    surfaceBlock,
  } = input;

  // 1. Oceans, Lakes & Rivers
  if (allowNaturalWater && rawH < seaLevelY) {
    const depth = seaLevelY - rawH;
    const shallowFactor = Math.exp(-depth * 0.22);
    const waveShimmer = 0.94 + 0.10 * smoothNoise2D(wx, wz, 0.045);
    const r = ((0.06 + shallowFactor * 0.13) * waveShimmer);
    const g = ((0.34 + shallowFactor * 0.30) * waveShimmer);
    const b = ((0.70 + shallowFactor * 0.22) * waveShimmer);
    return {
      r: clamp01(r),
      g: clamp01(g),
      b: clamp01(b),
      canopyLiftMeters: 0,
      isWater: true,
      isWaterfall: false,
    };
  }

  // Flowing inland rivers / floodplain streams near sea level
  if (allowNaturalWater && !isOcean && riverInfluence > 0.44 && rawH <= seaLevelY + 2.8) {
    const riverTint = clamp01((riverInfluence - 0.44) * 2.8);
    return {
      r: 0.14 * riverTint + 0.56 * (1 - riverTint),
      g: 0.62 * riverTint + 0.60 * (1 - riverTint),
      b: 0.91 * riverTint + 0.44 * (1 - riverTint),
      canopyLiftMeters: 0,
      isWater: true,
      isWaterfall: false,
    };
  }

  // 2. Waterfalls on steep hillside/cliff drainage channels
  const drainageChannel = Math.max(riverInfluence, valleyInfluence * 0.80);
  const waterfallStream =
    allowNaturalWater &&
    !isOcean &&
    rawH > seaLevelY + 1.5 &&
    rawH < seaLevelY + 125 &&
    slope > 0.38 &&
    (riverInfluence > 0.28 || (drainageChannel > 0.42 && humidity > 0.38));

  if (waterfallStream) {
    const foam = 0.82 + 0.18 * smoothNoise2D(wx, wz, 0.14);
    return {
      r: clamp01(0.76 * foam + 0.14),
      g: clamp01(0.89 * foam + 0.09),
      b: clamp01(0.97 * foam + 0.03),
      canopyLiftMeters: 0,
      isWater: true,
      isWaterfall: true,
    };
  }

  let r = 0.26;
  let g = 0.56;
  let b = 0.19;
  let canopyLiftMeters = 0;

  // 3. Coastal beaches, gravel/volcanic shores, karst cenote rims & sandy riverbanks
  if (rawH <= seaLevelY + 2.6 && (isBeach || isOcean || riverInfluence > 0.36)) {
    if (surfaceBlock === 'sc:volcanic_sand') {
      r = 0.25;
      g = 0.25;
      b = 0.27;
    } else if (surfaceBlock === 'sc:beach_gravel' || kingdomId === 'fjellheim' || kingdomId === 'zlatogor') {
      r = 0.48;
      g = 0.50;
      b = 0.52;
    } else if (surfaceBlock === 'sc:white_sand' || kingdomId === 'bellacorte' || kingdomId === 'valdemora') {
      r = 0.90;
      g = 0.87;
      b = 0.76;
    } else {
      r = 0.86;
      g = 0.78;
      b = 0.54;
    }
  } else if (kingdomId === 'valdemora' && (surfaceBlock === 'sc:limestone' || surfaceBlock === 'sc:mossy_soil')) {
    // Valdemora karst cenote limestone rim & emerald tropical margin
    if (surfaceBlock === 'sc:limestone') {
      r = 0.78;
      g = 0.76;
      b = 0.69;
    } else {
      r = 0.16;
      g = 0.53;
      b = 0.19;
      canopyLiftMeters = 1.9;
    }
  } else if ((biomeId === 'desert' || biomeId === 'hot_desert' || biomeFamily === 'Hot Desert') && surfaceBlock && surfaceBlock.includes('grass')) {
    // Natural desert oasis fertile ring
    r = 0.21;
    g = 0.59;
    b = 0.22;
    canopyLiftMeters = 2.1;
  } else if (biomeId === 'desert' || biomeId === 'hot_desert' || biomeId === 'sand_desert' || biomeId === 'rocky_desert' || biomeId === 'extreme_desert' || biomeFamily === 'Hot Desert') {
    const duneShade = 0.92 + 0.12 * smoothNoise2D(wx, wz, 0.03);
    if (surfaceBlock === 'sc:red_dune_sand') {
      r = 0.78 * duneShade;
      g = 0.44 * duneShade;
      b = 0.26 * duneShade;
    } else if (surfaceBlock === 'sc:salt_crust') {
      r = 0.89 * duneShade;
      g = 0.88 * duneShade;
      b = 0.84 * duneShade;
    } else if (surfaceBlock === 'sc:golden_sand') {
      r = 0.89 * duneShade;
      g = 0.72 * duneShade;
      b = 0.36 * duneShade;
    } else {
      r = (slope > 0.46 ? 0.68 : 0.85) * duneShade;
      g = (slope > 0.46 ? 0.54 : 0.72) * duneShade;
      b = (slope > 0.46 ? 0.38 : 0.44) * duneShade;
    }
  } else if (slope > 0.46) {
    // 4. Steep rocky mountain cliffs (granite / slate / chalk & limestone in Ravenshire, Bellacorte & Valdemora)
    const rockVar = 0.88 + 0.18 * smoothNoise2D(wx, wz, 0.06);
    const strata = 0.94 + 0.08 * Math.sin(rawH * 0.45);
    if (kingdomId === 'ravenshire' || kingdomId === 'bellacorte' || kingdomId === 'montclair' || kingdomId === 'valdemora') {
      r = 0.66 * rockVar * strata;
      g = 0.66 * rockVar * strata;
      b = 0.62 * rockVar * strata;
    } else if (kingdomId === 'suryagarh' || kingdomId === 'valdeoro') {
      r = 0.56 * rockVar * strata;
      g = 0.46 * rockVar * strata;
      b = 0.36 * rockVar * strata;
    } else {
      r = 0.41 * rockVar * strata;
      g = 0.44 * rockVar * strata;
      b = 0.48 * rockVar * strata;
    }
  } else if (
    eligibleForSnow ||
    snowProbability > 0.40 ||
    (rawH > 56 && temperature < 0.45)
  ) {
    // 5. Snow-capped peaks & frosted alpine slopes
    const snowSoft = 0.95 + 0.05 * smoothNoise2D(wx, wz, 0.05);
    r = 0.91 * snowSoft;
    g = 0.95 * snowSoft;
    b = 0.99 * snowSoft;
  } else {
    // 6. Biome & Kingdom ground palette (authored in sRGB to match canvas texture atlas, converted to linear on return)
    if (biomeId === 'tropical_rainforest' || biomeId === 'dense_tropical_forest') {
      r = kingdomId === 'suryagarh' ? 0.30 : 0.27;
      g = kingdomId === 'suryagarh' ? 0.60 : 0.57;
      b = 0.21;
    } else if (biomeId === 'temperate_forest' || biomeId === 'mediterranean_woodland') {
      if (kingdomId === 'bellacorte') {
        r = 0.41;
        g = 0.60;
        b = 0.26;
      } else {
        r = 0.36;
        g = 0.62;
        b = 0.22;
      }
    } else if (biomeId === 'taiga' || biomeId === 'boreal_forest' || biomeId === 'boreal_open_forest' || biomeId === 'subalpine_forest') {
      r = 0.28;
      g = 0.49;
      b = 0.23;
    } else if (biomeId === 'savanna' || biomeId === 'dry_savanna' || biomeId === 'tropical_savanna' || biomeId === 'semi_arid_grassland') {
      r = kingdomId === 'valdeoro' ? 0.60 : 0.55;
      g = kingdomId === 'valdeoro' ? 0.62 : 0.61;
      b = 0.26;
    } else if (biomeId === 'swamp' || biomeId === 'temperate_wetland' || biomeId === 'warm_wetland' || biomeId === 'tropical_wetland') {
      r = 0.30;
      g = 0.49;
      b = 0.23;
    } else if (
      biomeId === 'tundra' ||
      biomeId === 'polar_tundra' ||
      biomeId === 'arctic_tundra' ||
      biomeId === 'shrub_tundra'
    ) {
      r = 0.48;
      g = 0.54;
      b = 0.44;
    } else {
      // temperate_prairie / temperate_grassland / meadow — exact match to GRASS_TOP (#65aa3e)
      if (kingdomId === 'westhaven' && riverInfluence < 0.20) {
        r = 0.44;
        g = 0.66;
        b = 0.24;
      } else {
        r = 0.396;
        g = 0.667;
        b = 0.243;
      }
    }

    const kingdomMeadowPatch = smoothNoise2D(wx - 211, wz + 149, 0.045);
    if (kingdomId === 'ravenshire' && kingdomMeadowPatch > 0.78) {
      // Subtle purple heather moorland hills
      r = r * 0.86 + 0.52 * 0.14;
      g = g * 0.86 + 0.44 * 0.14;
      b = b * 0.86 + 0.56 * 0.14;
    } else if (kingdomId === 'montclair' && kingdomMeadowPatch > 0.76) {
      // Subtle lavender meadow sweeps
      r = r * 0.86 + 0.58 * 0.14;
      g = g * 0.86 + 0.50 * 0.14;
      b = b * 0.86 + 0.68 * 0.14;
    }

    // 7. Distant 3D Woodland Canopies (trees, Westhaven riparian corridors & mountain forest belts)
    const vegDensity = clamp01(distantVegetationDensity);
    const effectiveTreeDensity =
      kingdomId === 'westhaven' && riverInfluence > 0.20
        ? Math.max(treeDensity, Math.min(0.86, treeDensity + 0.30))
        : treeDensity;
    if (vegDensity > 0.02 && effectiveTreeDensity > 0.04 && rawH > seaLevelY + 1.5 && slope < 0.44) {
      const clusterNoise = smoothNoise2D(wx, wz, 0.035) * 0.62 + smoothNoise2D(wx + 137, wz - 89, 0.095) * 0.38;
      const canopyThreshold = 1.0 - Math.min(0.86, effectiveTreeDensity * (0.68 + 0.52 * vegDensity));
      if (clusterNoise > canopyThreshold) {
        const crownFactor = clamp01((clusterNoise - canopyThreshold) / Math.max(0.12, 1.0 - canopyThreshold));
        const smoothCrown = crownFactor * crownFactor * (3 - 2 * crownFactor);
        // Gentle terrain-integrated woodland swell (avoids lumpy pillow hills)
        canopyLiftMeters = (0.75 + smoothCrown * 1.45) * Math.min(1.15, 0.58 + vegDensity * 0.57);

        const autumnPatch = smoothNoise2D(wx - 411, wz + 277, 0.055);
        if ((kingdomId === 'tsukishiro' || kingdomId === 'montclair') && autumnPatch > 0.80) {
          r = 0.72 * crownFactor * 0.7 + r * (1 - crownFactor * 0.7);
          g = 0.54 * crownFactor * 0.7 + g * (1 - crownFactor * 0.7);
          b = 0.62 * crownFactor * 0.7 + b * (1 - crownFactor * 0.7);
        } else if ((kingdomId === 'tsukishiro' || biomeId === 'temperate_forest') && autumnPatch > 0.85) {
          r = 0.62 * crownFactor * 0.75 + r * (1 - crownFactor * 0.75);
          g = 0.33 * crownFactor * 0.75 + g * (1 - crownFactor * 0.75);
          b = 0.18 * crownFactor * 0.75 + b * (1 - crownFactor * 0.75);
        } else if (kingdomId === 'bellacorte' && autumnPatch > 0.66) {
          r = 0.35 * crownFactor * 0.65 + r * (1 - crownFactor * 0.65);
          g = 0.50 * crownFactor * 0.65 + g * (1 - crownFactor * 0.65);
          b = 0.28 * crownFactor * 0.65 + b * (1 - crownFactor * 0.65);
        } else if (biomeId === 'taiga' || biomeId === 'boreal_forest' || biomeId === 'boreal_open_forest') {
          r = 0.22 * crownFactor * 0.72 + r * (1 - crownFactor * 0.72);
          g = 0.42 * crownFactor * 0.72 + g * (1 - crownFactor * 0.72);
          b = 0.20 * crownFactor * 0.72 + b * (1 - crownFactor * 0.72);
        } else {
          r = 0.27 * crownFactor * 0.65 + r * (1 - crownFactor * 0.65);
          g = 0.52 * crownFactor * 0.65 + g * (1 - crownFactor * 0.65);
          b = 0.18 * crownFactor * 0.65 + b * (1 - crownFactor * 0.65);
        }
      }
    }
  }

  // Convert sRGB palette values -> Linear space so LOD 8..64 vertexColors match sRGB-decoded GRASS_TOP texture identically
  // (No baked valleyMistWeight here — continuous distance fog blends LOD 4 and LOD 8+ seamlessly!)
  const toLinear = (v: number): number => {
    const c = clamp01(v);
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };

  return {
    r: toLinear(r),
    g: toLinear(g),
    b: toLinear(b),
    canopyLiftMeters,
    isWater: false,
    isWaterfall: false,
  };
}
