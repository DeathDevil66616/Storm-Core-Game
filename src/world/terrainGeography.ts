import { FastNoise2D } from './noise';
import {
  registerSeedChangeListener,
  deriveSeed,
  deriveCoordOffset,
  deriveUnitFloat,
  getActiveMicroReliefSeed,
} from './seed';
import {
  getWorldGenerationConfig,
  registerWorldGenConfigListener,
} from './WorldSettings';
import {
  applyKingdomTerrainHeightOverride,
  sampleKingdomFieldAt,
  sampleDesertOasisInfluence,
  sampleValdemoraCenoteInfluence,
  type KingdomFieldSample,
} from './OverworldKingdoms';

/**
 * Canonical 14-Kingdom Continental Geography & Seed-Driven Micro-Relief System.
 *
 * IMMUTABLE MACRO-GEOGRAPHY (shared identically across all world seeds):
 *  - Continental silhouette, coastlines, bays (Bellacorte Crescent Bay + central island,
 *    Tsukishiro eastern bay, Fjellheim fjords), and NW archipelago.
 *  - Immutable landform distribution: plains ALWAYS stay plains, mountains ALWAYS stay mountains,
 *    plateaus ALWAYS stay plateaus, and canonical river corridors stay in their basins.
 *
 * SEED-DRIVEN VARIATION (via active microReliefSeed):
 *  - Unique micro-reliefs inside each immutable environment: peak horn/ridge shapes inside
 *    mountains, mesa shelf undulations inside plateaus, knolls inside hills, gentle ripples
 *    (strictly bounded ±2 blocks) inside plains, windward dune phases, and tiny river meanders.
 */

export const WORLD_HALF_SIZE = 5120;
export const SEA_LEVEL_Y = 0;
export const MIN_NATURAL_Y = -310;
export const MAX_NATURAL_Y = 310;

// ============================================================================
// 1. CANONICAL MACRO NOISE GENERATORS (INVARIANT ACROSS ALL SEEDS)
// ============================================================================
const canonicalCoastNoise = new FastNoise2D(2001);
const canonicalWarpNoise = new FastNoise2D(2002);
const canonicalFjordNoise = new FastNoise2D(2004);
const canonicalRiverNoise = new FastNoise2D(2008);
const canonicalLakeNoise = new FastNoise2D(2010);

// ============================================================================
// 2. SEED-DRIVEN MICRO-RELIEF NOISE GENERATORS (RESEEDED BY microReliefSeed)
// ============================================================================
const microRidgeNoise = new FastNoise2D(3104);
const microPlateauNoise = new FastNoise2D(3105);
const microHillNoise = new FastNoise2D(3106);
const microValleyNoise = new FastNoise2D(3107);
const microRiverMeanderNoise = new FastNoise2D(3108);
const microDuneNoise = new FastNoise2D(3109);
const microDetailNoise = new FastNoise2D(3111);
const microOceanFloorNoise = new FastNoise2D(3112);

let microRidgeOffset = { x: 0, z: 0 };
let microPlateauOffset = { x: 0, z: 0 };
let microHillOffset = { x: 0, z: 0 };
let microDetailOffset = { x: 0, z: 0 };
let microDuneAngle = 0.45;
let microDunePhase = 0.0;

// Fast 4x4 grid anchor cache
const geoAnchorCache = new Map<number, GlobalGeography>();

// Zero-allocation direct-mapped TypedArray cache for integer (x, z) physical terrain heights
const HEIGHT_CACHE_MASK = 8191;
const heightCacheKeys = new Int32Array(8192);
const heightCacheStamps = new Int32Array(8192);
const heightCacheValues = new Float64Array(8192);
let heightCacheSeedStamp = 1;

function invalidateGeographicCaches(): void {
  geoAnchorCache.clear();
  heightCacheSeedStamp = (heightCacheSeedStamp + 1) | 0;
  if (heightCacheSeedStamp <= 0) {
    heightCacheStamps.fill(0);
    heightCacheSeedStamp = 1;
  }
}

function applyMicroReliefSeed(microSeed: number): void {
  microRidgeNoise.reseed(deriveSeed(microSeed, 11));
  microPlateauNoise.reseed(deriveSeed(microSeed, 12));
  microHillNoise.reseed(deriveSeed(microSeed, 13));
  microValleyNoise.reseed(deriveSeed(microSeed, 14));
  microRiverMeanderNoise.reseed(deriveSeed(microSeed, 15));
  microDuneNoise.reseed(deriveSeed(microSeed, 16));
  microDetailNoise.reseed(deriveSeed(microSeed, 17));
  microOceanFloorNoise.reseed(deriveSeed(microSeed, 18));

  microRidgeOffset = deriveCoordOffset(microSeed, 21, 50000);
  microPlateauOffset = deriveCoordOffset(microSeed, 22, 50000);
  microHillOffset = deriveCoordOffset(microSeed, 23, 40000);
  microDetailOffset = deriveCoordOffset(microSeed, 24, 30000);

  microDuneAngle = 0.28 + deriveUnitFloat(microSeed, 31) * 0.55;
  microDunePhase = deriveUnitFloat(microSeed, 32) * Math.PI * 2;

  invalidateGeographicCaches();
}

registerSeedChangeListener(() => {
  applyMicroReliefSeed(getActiveMicroReliefSeed());
});

registerWorldGenConfigListener(() => {
  invalidateGeographicCaches();
});

applyMicroReliefSeed(getActiveMicroReliefSeed());

function getGeoAnchor(gx: number, gz: number): GlobalGeography {
  const key = ((gx & 0xffff) << 16) | (gz & 0xffff);
  let cached = geoAnchorCache.get(key);
  if (cached !== undefined) return cached;
  if (geoAnchorCache.size > 4096) {
    geoAnchorCache.clear();
  }
  cached = computeExactGlobalGeography(gx, gz);
  geoAnchorCache.set(key, cached);
  return cached;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Rotated elliptical signed-distance influence: positive inside ellipse, negative outside.
 */
function ellipseSdf(
  x: number,
  z: number,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  angle: number = 0
): number {
  const dx = x - cx;
  const dz = z - cz;
  let lx = dx;
  let lz = dz;
  if (angle !== 0) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    lx = dx * c - dz * s;
    lz = dx * s + dz * c;
  }
  const d = Math.hypot(lx / rx, lz / rz);
  return 1.0 - d;
}

/**
 * Smooth Gaussian / bell falloff over a rotated ellipse [0..1].
 */
function ellipseField(
  x: number,
  z: number,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  angle: number = 0
): number {
  const dx = x - cx;
  const dz = z - cz;
  let lx = dx;
  let lz = dz;
  if (angle !== 0) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    lx = dx * c - dz * s;
    lz = dx * s + dz * c;
  }
  const d = Math.hypot(lx / rx, lz / rz);
  if (d >= 1.0) return 0;
  const t = 1.0 - d;
  return t * t * (3.0 - 2.0 * t);
}

/**
 * Smooth distance falloff [0..1] to a 2D line segment (capsule).
 */
function capsuleField(
  x: number,
  z: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  halfWidth: number
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  let t = 0;
  if (lenSq > 1e-6) {
    t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / lenSq));
  }
  const px = ax + vx * t;
  const pz = az + vz * t;
  const dist = Math.hypot(x - px, z - pz);
  if (dist >= halfWidth) return 0;
  const u = 1.0 - dist / halfWidth;
  return u * u * (3.0 - 2.0 * u);
}

/**
 * Smooth maximum for merging adjacent landmasses organically.
 */
function smoothMax(a: number, b: number, k: number = 0.14): number {
  const h = Math.max(k - Math.abs(a - b), 0.0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}

export interface GlobalGeography {
  // Continental mask (< 0 = Ocean, >= 0 = Land, 0 = Coastline)
  continentalMask: number;
  inlandDistance: number;    // 0 at coast, up to 1.0 deep inland
  oceanDistance: number;     // 0 at coast, up to 1.0 in deep ocean

  // Geographic regional formations
  isOcean: boolean;
  isBeach: boolean;
  isCoastalLand: boolean;

  // Regional influences (0.0 to 1.0)
  mountainInfluence: number;
  mountainCore: number;
  plateauInfluence: number;
  hillInfluence: number;
  valleyInfluence: number;
  riverInfluence: number;
  canyonInfluence: number;
  lakeInfluence: number;
  ravineInfluence: number;

  // Authoritative relief allowance (0.0 = flat plains, 1.0 = mountain peak)
  terrainPotential: number;
}

// ============================================================================
// 3. CANONICAL CONTINENTAL MASK (14-KINGDOM CONTINENT + BAYS + ARCHIPELAGOS)
// ============================================================================
function evaluateCanonicalContinentalMask(x: number, z: number): number {
  const kf = sampleKingdomFieldAt(x, z);

  // Fixed canonical macro & coastal warping (NEVER reseeded by masterSeed)
  const macroWarpX = canonicalWarpNoise.fbm(x * 0.00024 + 1.7, z * 0.00024 - 2.4, 2, 2.0, 0.5) * 195;
  const macroWarpZ = canonicalWarpNoise.fbm(x * 0.00024 - 3.8, z * 0.00024 + 4.1, 2, 2.0, 0.5) * 195;

  const coastWarpAmp = 90 * (0.75 + 0.35 * kf.coastalIrregularityMult);
  const coastWarpX = canonicalWarpNoise.noise2D(x * 0.00085 - 5.1, z * 0.00085 + 2.9) * coastWarpAmp;
  const coastWarpZ = canonicalWarpNoise.noise2D(x * 0.00085 + 4.3, z * 0.00085 - 6.2) * coastWarpAmp;

  const wx = x + macroWarpX + coastWarpX;
  const wz = z + macroWarpZ + coastWarpZ;

  // Continental landmass lobes anchored directly to the 14-kingdom reference map:
  const fjellLobe = ellipseSdf(wx, wz, -260, -2960, 1020, 860, -0.10);
  const zlatLobe = ellipseSdf(wx, wz, 1060, -2380, 1060, 920, 0.24);
  const ravenLobe = ellipseSdf(wx, wz, -1480, -1820, 740, 680, 0.32);
  const coreHeartland = ellipseSdf(wx, wz, -160, -520, 1880, 1780, -0.04);
  const westHeadland = ellipseSdf(wx, wz, -1640, -480, 660, 720, 0.08);
  const valdeoroCoast = ellipseSdf(wx, wz, -1680, 780, 640, 760, -0.06);
  const tsukishiroNorth = ellipseSdf(wx, wz, 1780, -760, 680, 760, 0.16);
  const tsukishiroPeninsula = ellipseSdf(wx, wz, 1980, 140, 400, 740, -0.18);
  const auriverdeBasin = ellipseSdf(wx, wz, 560, 920, 1380, 1180, 0.06);
  const suryagarhSE = ellipseSdf(wx, wz, 1460, 1720, 860, 860, 0.18);
  const bellacorteArc = ellipseSdf(wx, wz, -680, 1220, 920, 640, 0.0);
  const valdemoraSW = ellipseSdf(wx, wz, -1280, 2500, 860, 820, -0.20);
  const darAlNurCape = ellipseSdf(wx, wz, 340, 2980, 1040, 840, 0.14);

  let hull = smoothMax(fjellLobe, zlatLobe, 0.18);
  hull = smoothMax(hull, ravenLobe, 0.18);
  hull = smoothMax(hull, coreHeartland, 0.22);
  hull = smoothMax(hull, westHeadland, 0.16);
  hull = smoothMax(hull, valdeoroCoast, 0.16);
  hull = smoothMax(hull, tsukishiroNorth, 0.18);
  hull = smoothMax(hull, tsukishiroPeninsula, 0.15);
  hull = smoothMax(hull, auriverdeBasin, 0.20);
  hull = smoothMax(hull, suryagarhSE, 0.18);
  hull = smoothMax(hull, bellacorteArc, 0.16);
  hull = smoothMax(hull, valdemoraSW, 0.16);
  hull = smoothMax(hull, darAlNurCape, 0.18);

  // Subtle fixed coastal detail (interior stays solidly protected above sea level)
  const cDetail = canonicalCoastNoise.fbm(wx * 0.00072, wz * 0.00072, 3, 2.0, 0.5);
  const interiorProtection = smoothstep(0.08, 0.36, hull);
  let mask = hull * 0.92 + cDetail * 0.14 * (1.0 - interiorProtection * 0.72) + interiorProtection * 0.10;

  // Signature Southern Crescent Bay / Inland Sea south of Bellacorte (-620, +1940)
  const crescentBay = ellipseField(wx, wz, -620, 1950, 560, 330, -0.05);
  if (crescentBay > 0) {
    mask -= crescentBay * 0.72;
  }

  // Southern opening strait from Bellacorte Crescent Bay to southern ocean (between Valdemora & Dar al-Nur)
  const bayStrait = capsuleField(wx, wz, -560, 2120, -610, 3480, 220);
  if (bayStrait > 0) {
    mask -= bayStrait * 0.68;
  }

  // Iconic small central island inside Bellacorte Crescent Bay
  const bayIsland = ellipseField(wx, wz, -560, 1930, 145, 100, 0.18);
  if (bayIsland > 0) {
    mask = Math.max(mask, -0.08 + bayIsland * 0.34);
  }

  // Tsukishiro sheltered eastern bay (east coast cove south of Tsukishiro peninsula)
  const eastBay = ellipseField(wx, wz, 1780, 480, 280, 260, 0.2);
  if (eastBay > 0) {
    mask -= eastBay * 0.42;
  }

  // Fjellheim northern coastal fjords (jagged glacial sea inlets along the northernmost tip)
  if (kf.fjordBias > 0.25 && hull > -0.18 && hull < 0.30 && wz < -2750) {
    const fjordBand = Math.abs(canonicalFjordNoise.noise2D((wx - 700) * 0.0024, (wz + 900) * 0.0024));
    if (fjordBand < 0.15) {
      const fjordCarve = Math.pow(1.0 - fjordBand / 0.15, 1.45) * kf.fjordBias * 0.36;
      mask -= fjordCarve;
    }
  }

  // Diagonal NW Ravenshire offshore archipelago (prominent island cluster NW of Ravenshire)
  const nwArchEnvelope = ellipseField(wx, wz, -2140, -2180, 620, 560, 0.55);
  if (nwArchEnvelope > 0.05) {
    const islandWave = canonicalCoastNoise.fbm((wx + 3100) * 0.0024, (wz - 2400) * 0.0024, 3, 2.0, 0.52);
    const isletSignal = (islandWave + 0.18) * nwArchEnvelope;
    if (isletSignal > 0.12) {
      mask = Math.max(mask, (isletSignal - 0.12) * 1.45);
    }
  }

  // Southern offshore coastal islets (SW Valdemora & SE Dar al-Nur)
  const swIslets = ellipseField(wx, wz, -1180, 3360, 480, 260, -0.2);
  if (swIslets > 0.1) {
    const wv = canonicalCoastNoise.fbm((wx - 1200) * 0.0030, (wz + 900) * 0.0030, 2, 2.0, 0.5);
    if ((wv + 0.15) * swIslets > 0.14) {
      mask = Math.max(mask, ((wv + 0.15) * swIslets - 0.14) * 1.35);
    }
  }
  const seIslets = ellipseField(wx, wz, 960, 3620, 420, 240, 0.25);
  if (seIslets > 0.1) {
    const wv = canonicalCoastNoise.fbm((wx + 800) * 0.0032, (wz - 1700) * 0.0032, 2, 2.0, 0.5);
    if ((wv + 0.15) * seIslets > 0.14) {
      mask = Math.max(mask, ((wv + 0.15) * seIslets - 0.14) * 1.35);
    }
  }

  // Perimeter deep world ocean transition
  const edgeDist = Math.max(Math.abs(x), Math.abs(z));
  if (edgeDist > 3850) {
    const edgeT = Math.min(1.0, (edgeDist - 3850) / 950);
    const smoothEdge = smoothstep(0, 1, edgeT);
    mask = mask * (1.0 - smoothEdge) - 0.85 * smoothEdge;
  }

  return mask;
}

// ============================================================================
// 4. IMMUTABLE LANDFORM ENVELOPES (PLAINS ALWAYS PLAINS; MOUNTAINS ALWAYS MOUNTAINS)
// ============================================================================

/**
 * Computes strictly protected plains mask [0..1].
 * Inside protected plains cores (Westhaven, Eisenwald plains, Auriverde basin,
 * Valdemora plains, Montclair meadows, Dar al-Nur flat floor, world spawn),
 * mountain and plateau influences are locked to 0 across ALL world seeds.
 */
function evaluateProtectedPlainsMask(x: number, z: number): number {
  const westhavenPlains = ellipseField(x, z, -1580, -480, 680, 620, 0.06);
  const eisenwaldPlains = ellipseField(x, z, -360, -1320, 700, 520, -0.08);
  const montclairMeadows = ellipseField(x, z, -680, -120, 520, 420, 0.12);
  const auriverdeBasin = ellipseField(x, z, 460, 740, 820, 660, 0.05);
  const valdemoraPlains = ellipseField(x, z, -1240, 2540, 620, 540, -0.15);
  const suryagarhDeltaPlains = ellipseField(x, z, 1080, 1820, 480, 440, 0.1);
  const spawnHeartlandPlain = ellipseField(x, z, 0, 0, 280, 280, 0.0);

  return Math.max(
    westhavenPlains,
    eisenwaldPlains,
    montclairMeadows,
    auriverdeBasin,
    valdemoraPlains,
    suryagarhDeltaPlains,
    spawnHeartlandPlain
  );
}

/**
 * Evaluates canonical immutable mountain belt influence [0..1] on the continent.
 */
function evaluateCanonicalMountainSignal(x: number, z: number, inlandDistance: number): number {
  if (inlandDistance <= 0.03) return 0;

  const warpX = canonicalWarpNoise.noise2D(x * 0.00055 + 2.1, z * 0.00055 - 1.4) * 95;
  const warpZ = canonicalWarpNoise.noise2D(x * 0.00055 - 3.3, z * 0.00055 + 2.7) * 95;
  const mx = x + warpX;
  const mz = z + warpZ;

  // 7 canonical continental mountain cordilleras matching the 14-kingdom map
  const fjellRange = capsuleField(mx, mz, -760, -2960, 240, -2900, 410) * 0.94;
  const zlatCordillera = Math.max(
    capsuleField(mx, mz, 540, -2700, 1520, -2140, 480),
    ellipseField(mx, mz, 1140, -2460, 540, 380, 0.25)
  ) * 1.00;
  const ravenRidges = capsuleField(mx, mz, -1760, -2160, -1080, -2060, 280) * 0.72;
  const yunlingKarst = Math.max(
    capsuleField(mx, mz, 520, -560, 1120, -120, 360),
    capsuleField(mx, mz, 900, -580, 1280, -260, 280)
  ) * 0.92;
  const tsukishiroSpine = capsuleField(mx, mz, 1660, -1120, 1920, -440, 290) * 0.80;
  const bellacorteNorthRidge = capsuleField(mx, mz, -960, 820, -260, 920, 240) * 0.74;
  const darAlNurDesertRange = capsuleField(mx, mz, 260, 2680, 840, 3180, 290) * 0.78;

  const rawRange = Math.max(
    fjellRange,
    zlatCordillera,
    ravenRidges,
    yunlingKarst,
    tsukishiroSpine,
    bellacorteNorthRidge,
    darAlNurDesertRange
  );

  if (rawRange <= 0.04) return 0;

  const plainMask = evaluateProtectedPlainsMask(x, z);
  const plainSuppress = Math.max(0, 1.0 - plainMask * 1.45);
  const coastalTaper = Math.min(1.0, (inlandDistance - 0.03) / 0.09);

  return Math.max(0, Math.min(1.0, rawRange * plainSuppress * coastalTaper));
}

/**
 * Evaluates canonical immutable plateau / mesa regions [0..1].
 */
function evaluateCanonicalPlateauSignal(
  x: number,
  z: number,
  inlandDistance: number,
  mountainInfluence: number
): number {
  if (inlandDistance <= 0.06 || mountainInfluence >= 0.45) return 0;

  const warpX = canonicalWarpNoise.noise2D(x * 0.0005 + 5.2, z * 0.0005 - 3.7) * 75;
  const warpZ = canonicalWarpNoise.noise2D(x * 0.0005 - 4.1, z * 0.0005 + 6.3) * 75;
  const px = x + warpX;
  const pz = z + warpZ;

  const zlatBench = ellipseField(px, pz, 980, -1780, 560, 360, 0.15) * 0.85;
  const valdeoroMesas = ellipseField(px, pz, -1660, 820, 480, 480, -0.1) * 0.92;
  const suryagarhMesas = ellipseField(px, pz, 1520, 1500, 580, 520, 0.2) * 0.95;
  const yunlingTerrace = ellipseField(px, pz, 420, -140, 360, 300, 0.05) * 0.78;
  const darAlNurPlateau = ellipseField(px, pz, 760, 2820, 420, 360, 0.1) * 0.84;

  const raw = Math.max(zlatBench, valdeoroMesas, suryagarhMesas, yunlingTerrace, darAlNurPlateau);
  if (raw <= 0.05) return 0;

  const plainMask = evaluateProtectedPlainsMask(x, z);
  const plainSuppress = Math.max(0, 1.0 - plainMask * 1.4);
  const coastalTaper = Math.min(1.0, (inlandDistance - 0.06) / 0.10);
  const mountainBlend = mountainInfluence > 0.2 ? Math.max(0, 1.0 - (mountainInfluence - 0.2) / 0.25) : 1.0;

  return Math.max(0, Math.min(1.0, raw * plainSuppress * coastalTaper * mountainBlend));
}

/**
 * Evaluates canonical immutable rolling hills regions [0..1].
 */
function evaluateCanonicalHillSignal(
  x: number,
  z: number,
  inlandDistance: number,
  mountainInfluence: number,
  plateauInfluence: number
): number {
  if (inlandDistance <= 0.04 || plateauInfluence >= 0.45 || mountainInfluence >= 0.45) return 0;

  const montclairHills = ellipseField(x, z, -820, 260, 480, 380, 0.15) * 0.78;
  const ravenshireHills = ellipseField(x, z, -1520, -1560, 520, 440, -0.2) * 0.74;
  const tsukishiroHills = ellipseField(x, z, 1820, -160, 420, 460, -0.1) * 0.72;
  const bellacorteHills = ellipseField(x, z, -960, 1380, 460, 340, 0.1) * 0.74;
  const valdemoraFoothills = ellipseField(x, z, -1420, 2960, 380, 280, -0.2) * 0.65;

  const hillZone = Math.max(montclairHills, ravenshireHills, tsukishiroHills, bellacorteHills, valdemoraFoothills);
  if (hillZone <= 0.04) return 0;

  const plainMask = evaluateProtectedPlainsMask(x, z);
  const plainSuppress = Math.max(0, 1.0 - plainMask * 1.35);
  const coastalTaper = Math.min(1.0, (inlandDistance - 0.04) / 0.10);

  return Math.max(0, Math.min(1.0, hillZone * plainSuppress * coastalTaper));
}

/**
 * Evaluates canonical continental river corridors (immutable river basins with gentle micro-meander).
 */
function evaluateCanonicalRiverInfluence(x: number, z: number): number {
  const kf = sampleKingdomFieldAt(x, z);
  const regionalRiver = kf.riverMult;
  if (regionalRiver < 0.40) return 0; // Arid Dar al-Nur desert core suppresses big rivers

  // Small micro-relief meander (<= 10 blocks) inside the fixed canonical river path
  const mx = x + microRiverMeanderNoise.noise2D(x * 0.006, z * 0.006) * 9.0;
  const mz = z + microRiverMeanderNoise.noise2D(x * 0.006 + 4.2, z * 0.006 - 3.1) * 9.0;

  // Canonical river branches draining highlands to the western bay, Crescent Bay, and SE coast:
  // 1. Fjellheim / Zlatogor meltwater into Eisenwald & Westhaven west harbor
  const rNorthWest1 = capsuleField(mx, mz, -220, -2500, -480, -1350, 34);
  const rZlatEisen = capsuleField(mx, mz, 720, -2100, -320, -1250, 36);
  const rWesthaven = capsuleField(mx, mz, -320, -1250, -2100, -420, 42);
  // 2. Yunling waterfall river into Auriverde & south to Bellacorte Crescent Bay / Suryagarh delta
  const rYunlingAuri = capsuleField(mx, mz, 840, -180, 480, 740, 38);
  const rAuriBellacorte = capsuleField(mx, mz, 480, 740, -380, 1740, 42);
  const rSuryagarhDelta = capsuleField(mx, mz, 480, 740, 1680, 2120, 44);
  // 3. Montclair winding stream to Valdeoro / Crescent Bay
  const rMontclairWest = capsuleField(mx, mz, -420, -220, -1840, 360, 32);

  // Subtle organic meander from fixed canonical river noise
  const riverWarp = canonicalRiverNoise.fbm(mx * 0.0014, mz * 0.0014, 2, 2.0, 0.5) * 0.25;
  const corridor = Math.max(
    rNorthWest1,
    rZlatEisen,
    rWesthaven,
    rYunlingAuri,
    rAuriBellacorte,
    rSuryagarhDelta,
    rMontclairWest
  );

  if (corridor <= 0.15) return 0;
  const shaped = Math.max(0, Math.min(1.0, corridor * (0.85 + riverWarp)));
  return Math.pow(shaped, 1.35);
}

/**
 * Fast evaluation of only mountainInfluence at (x, z) for upwind rain-shadow calculation.
 */
export function getUpwindMountainInfluence(x: number, z: number): number {
  const config = getWorldGenerationConfig();
  if (config.isFlatMode) return 0;

  const continentalMask = evaluateCanonicalContinentalMask(x, z);
  if (continentalMask < 0) return 0;

  const inlandDistance = Math.min(1.0, continentalMask / 0.42);
  return evaluateCanonicalMountainSignal(x, z, inlandDistance);
}

function computeExactGlobalGeography(x: number, z: number): GlobalGeography {
  return fillExactGlobalGeography(x, z, {
    continentalMask: 0,
    inlandDistance: 0,
    oceanDistance: 0,
    isOcean: false,
    isBeach: false,
    isCoastalLand: false,
    mountainInfluence: 0,
    mountainCore: 0,
    plateauInfluence: 0,
    hillInfluence: 0,
    valleyInfluence: 0,
    riverInfluence: 0,
    canyonInfluence: 0,
    lakeInfluence: 0,
    ravineInfluence: 0,
    terrainPotential: 0,
  });
}

function fillExactGlobalGeography(x: number, z: number, out: GlobalGeography): GlobalGeography {
  const config = getWorldGenerationConfig();
  if (config.isFlatMode) {
    out.continentalMask = 1.0;
    out.inlandDistance = 1.0;
    out.oceanDistance = 0.0;
    out.isOcean = false;
    out.isBeach = false;
    out.isCoastalLand = false;
    out.mountainInfluence = 0;
    out.mountainCore = 0;
    out.plateauInfluence = 0;
    out.hillInfluence = 0;
    out.valleyInfluence = 0;
    out.riverInfluence = 0;
    out.canyonInfluence = 0;
    out.lakeInfluence = 0;
    out.ravineInfluence = 0;
    out.terrainPotential = config.superflatConfig.allowTerrainVariation ? 0.05 : 0.0;
    return out;
  }

  const continentalMask = evaluateCanonicalContinentalMask(x, z);
  const isOcean = continentalMask < 0;
  const inlandDistance = isOcean ? 0 : Math.min(1.0, continentalMask / 0.42);
  const oceanDistance = isOcean ? Math.min(1.0, -continentalMask / 0.38) : 0;

  const isBeach = !isOcean && inlandDistance < 0.045;
  const isCoastalLand = !isOcean && inlandDistance < 0.12;

  // Immutable macro landform envelopes
  const mountainInfluence = isOcean ? 0 : evaluateCanonicalMountainSignal(x, z, inlandDistance);
  const mountainCore = mountainInfluence > 0.42 ? Math.pow((mountainInfluence - 0.42) / 0.58, 1.25) : 0;

  const plateauInfluence = isOcean ? 0 : evaluateCanonicalPlateauSignal(x, z, inlandDistance, mountainInfluence);
  const hillInfluence = isOcean
    ? 0
    : evaluateCanonicalHillSignal(x, z, inlandDistance, mountainInfluence, plateauInfluence);

  // Canyons slicing gently through high plateaus (seeded position inside plateaus only)
  let canyonInfluence = 0;
  if (plateauInfluence > 0.25) {
    const canRaw = Math.abs(microValleyNoise.fbm(x * 0.00055 + 7.8, z * 0.00055 - 6.2, 2, 2.0, 0.5));
    if (canRaw < 0.06) {
      canyonInfluence = Math.pow(1.0 - canRaw / 0.06, 1.5) * plateauInfluence * 0.75;
    }
  }

  // Canonical river corridors
  const riverInfluence = isOcean ? 0 : evaluateCanonicalRiverInfluence(x, z);

  // Mountain & highland valleys
  let valleyInfluence = 0;
  if (!isOcean && mountainInfluence > 0.15) {
    const valleyRaw = Math.abs(microValleyNoise.fbm(x * 0.00075 + 1.1, z * 0.00075 - 2.7, 2, 2.0, 0.5));
    if (valleyRaw < 0.12) {
      valleyInfluence = Math.pow(1.0 - valleyRaw / 0.12, 1.4);
    }
  }

  // Canonical inland lakes (glacial Fjellheim/Zlatogor lakes & Auriverde rainforest oxbow lakes)
  let lakeInfluence = 0;
  if (!isOcean && inlandDistance > 0.10 && mountainInfluence < 0.28) {
    const lakeFjell = ellipseField(x, z, -120, -2380, 140, 95, 0.3);
    const lakeAuri = ellipseField(x, z, 280, 520, 130, 95, -0.2);
    const lakeEisen = ellipseField(x, z, -520, -1580, 110, 85, 0.1);
    const kf = sampleKingdomFieldAt(x, z);
    const fixedLake = Math.max(lakeFjell, lakeAuri, lakeEisen);
    if (fixedLake > 0) {
      lakeInfluence = fixedLake;
    } else if (kf.lakeMult >= 1.15) {
      const bRaw = canonicalLakeNoise.fbm(x * 0.00042 - 3.4, z * 0.00042 + 4.1, 3, 2.0, 0.5);
      const lakeThreshold = -0.38;
      if (bRaw < lakeThreshold) {
        lakeInfluence = Math.min(1.0, (lakeThreshold - bRaw) / 0.22);
      }
    }
  }

  // Minor ravines inside hills/plateaus (never inside flat plains or world spawn)
  let ravineInfluence = 0;
  if (!isOcean && inlandDistance > 0.08 && mountainInfluence < 0.55 && (plateauInfluence > 0.25 || hillInfluence > 0.35)) {
    const ravRaw = Math.abs(microValleyNoise.noise2D(x * 0.0014 + 9.1, z * 0.0014 - 8.4));
    if (ravRaw < 0.018) {
      ravineInfluence = Math.pow(1.0 - ravRaw / 0.018, 1.8) * 0.7;
    }
  }

  // Authoritative Terrain Potential (Plains STRICTLY <= 0.035; Mountains >= 0.40..1.0)
  let terrainPotential = 0.0;
  if (mountainCore > 0) {
    terrainPotential = 0.78 + 0.22 * mountainCore;
  } else if (mountainInfluence > 0.35) {
    const t = (mountainInfluence - 0.35) / 0.30;
    terrainPotential = 0.52 + 0.26 * Math.min(1.0, t);
  } else if (mountainInfluence > 0) {
    const t = mountainInfluence / 0.35;
    terrainPotential = 0.28 + 0.24 * t;
  } else if (plateauInfluence > 0.20) {
    terrainPotential = 0.24 + 0.18 * plateauInfluence;
  } else if (hillInfluence > 0.35) {
    terrainPotential = 0.14 + 0.16 * ((hillInfluence - 0.35) / 0.65);
  } else if (hillInfluence > 0.15) {
    terrainPotential = 0.04 + 0.10 * ((hillInfluence - 0.15) / 0.20);
  } else {
    // Protected plains & lowlands: strictly bounded micro-relief allowance
    terrainPotential = 0.025 * Math.max(0, hillInfluence / 0.15);
  }

  terrainPotential = Math.max(0.0, Math.min(1.0, terrainPotential));

  out.continentalMask = continentalMask;
  out.inlandDistance = inlandDistance;
  out.oceanDistance = oceanDistance;
  out.isOcean = isOcean;
  out.isBeach = isBeach;
  out.isCoastalLand = isCoastalLand;
  out.mountainInfluence = mountainInfluence;
  out.mountainCore = mountainCore;
  out.plateauInfluence = plateauInfluence;
  out.hillInfluence = hillInfluence;
  out.valleyInfluence = valleyInfluence;
  out.riverInfluence = riverInfluence;
  out.canyonInfluence = canyonInfluence;
  out.lakeInfluence = lakeInfluence;
  out.ravineInfluence = ravineInfluence;
  out.terrainPotential = terrainPotential;
  return out;
}

export function getGlobalGeographyInto(x: number, z: number, out: GlobalGeography): GlobalGeography {
  const ix = Math.round(x);
  const iz = Math.round(z);
  const x0 = ix & ~3;
  const z0 = iz & ~3;
  if (ix === x0 && iz === z0) {
    const a = getGeoAnchor(x0, z0);
    out.continentalMask = a.continentalMask;
    out.inlandDistance = a.inlandDistance;
    out.oceanDistance = a.oceanDistance;
    out.isOcean = a.isOcean;
    out.isBeach = a.isBeach;
    out.isCoastalLand = a.isCoastalLand;
    out.mountainInfluence = a.mountainInfluence;
    out.mountainCore = a.mountainCore;
    out.plateauInfluence = a.plateauInfluence;
    out.hillInfluence = a.hillInfluence;
    out.valleyInfluence = a.valleyInfluence;
    out.riverInfluence = a.riverInfluence;
    out.canyonInfluence = a.canyonInfluence;
    out.lakeInfluence = a.lakeInfluence;
    out.ravineInfluence = a.ravineInfluence;
    out.terrainPotential = a.terrainPotential;
    return out;
  }

  const x1 = x0 + 4;
  const z1 = z0 + 4;
  const tx = (ix - x0) * 0.25;
  const tz = (iz - z0) * 0.25;

  const g00 = getGeoAnchor(x0, z0);
  const g10 = getGeoAnchor(x1, z0);
  const g01 = getGeoAnchor(x0, z1);
  const g11 = getGeoAnchor(x1, z1);

  const w00 = (1 - tx) * (1 - tz);
  const w10 = tx * (1 - tz);
  const w01 = (1 - tx) * tz;
  const w11 = tx * tz;

  const config = getWorldGenerationConfig();
  const continentalMask = g00.continentalMask * w00 + g10.continentalMask * w10 + g01.continentalMask * w01 + g11.continentalMask * w11;
  const isOcean = !config.isFlatMode && continentalMask < 0;
  const inlandDistance = isOcean ? 0 : Math.min(1.0, continentalMask / 0.42);
  const oceanDistance = isOcean ? Math.min(1.0, -continentalMask / 0.38) : 0;

  out.continentalMask = continentalMask;
  out.inlandDistance = inlandDistance;
  out.oceanDistance = oceanDistance;
  out.isOcean = isOcean;
  out.isBeach = !isOcean && !config.isFlatMode && inlandDistance < 0.045;
  out.isCoastalLand = !isOcean && !config.isFlatMode && inlandDistance < 0.12;
  out.mountainInfluence = g00.mountainInfluence * w00 + g10.mountainInfluence * w10 + g01.mountainInfluence * w01 + g11.mountainInfluence * w11;
  out.mountainCore = g00.mountainCore * w00 + g10.mountainCore * w10 + g01.mountainCore * w01 + g11.mountainCore * w11;
  out.plateauInfluence = g00.plateauInfluence * w00 + g10.plateauInfluence * w10 + g01.plateauInfluence * w01 + g11.plateauInfluence * w11;
  out.hillInfluence = g00.hillInfluence * w00 + g10.hillInfluence * w10 + g01.hillInfluence * w01 + g11.hillInfluence * w11;
  out.valleyInfluence = g00.valleyInfluence * w00 + g10.valleyInfluence * w10 + g01.valleyInfluence * w01 + g11.valleyInfluence * w11;
  out.riverInfluence = g00.riverInfluence * w00 + g10.riverInfluence * w10 + g01.riverInfluence * w01 + g11.riverInfluence * w11;
  out.canyonInfluence = g00.canyonInfluence * w00 + g10.canyonInfluence * w10 + g01.canyonInfluence * w01 + g11.canyonInfluence * w11;
  out.lakeInfluence = g00.lakeInfluence * w00 + g10.lakeInfluence * w10 + g01.lakeInfluence * w01 + g11.lakeInfluence * w11;
  out.ravineInfluence = g00.ravineInfluence * w00 + g10.ravineInfluence * w10 + g01.ravineInfluence * w01 + g11.ravineInfluence * w11;
  out.terrainPotential = g00.terrainPotential * w00 + g10.terrainPotential * w10 + g01.terrainPotential * w01 + g11.terrainPotential * w11;
  return out;
}

export function getGlobalGeography(x: number, z: number): GlobalGeography {
  const ix = Math.round(x);
  const iz = Math.round(z);
  const x0 = ix & ~3;
  const z0 = iz & ~3;
  if (ix === x0 && iz === z0) {
    return getGeoAnchor(x0, z0);
  }

  const x1 = x0 + 4;
  const z1 = z0 + 4;
  const tx = (ix - x0) * 0.25;
  const tz = (iz - z0) * 0.25;

  const g00 = getGeoAnchor(x0, z0);
  const g10 = getGeoAnchor(x1, z0);
  const g01 = getGeoAnchor(x0, z1);
  const g11 = getGeoAnchor(x1, z1);

  const w00 = (1 - tx) * (1 - tz);
  const w10 = tx * (1 - tz);
  const w01 = (1 - tx) * tz;
  const w11 = tx * tz;

  const config = getWorldGenerationConfig();
  const continentalMask = g00.continentalMask * w00 + g10.continentalMask * w10 + g01.continentalMask * w01 + g11.continentalMask * w11;
  const isOcean = !config.isFlatMode && continentalMask < 0;
  const inlandDistance = isOcean ? 0 : Math.min(1.0, continentalMask / 0.42);
  const oceanDistance = isOcean ? Math.min(1.0, -continentalMask / 0.38) : 0;
  const isBeach = !isOcean && !config.isFlatMode && inlandDistance < 0.045;
  const isCoastalLand = !isOcean && !config.isFlatMode && inlandDistance < 0.12;

  return {
    continentalMask,
    inlandDistance,
    oceanDistance,
    isOcean,
    isBeach,
    isCoastalLand,
    mountainInfluence: g00.mountainInfluence * w00 + g10.mountainInfluence * w10 + g01.mountainInfluence * w01 + g11.mountainInfluence * w11,
    mountainCore: g00.mountainCore * w00 + g10.mountainCore * w10 + g01.mountainCore * w01 + g11.mountainCore * w11,
    plateauInfluence: g00.plateauInfluence * w00 + g10.plateauInfluence * w10 + g01.plateauInfluence * w01 + g11.plateauInfluence * w11,
    hillInfluence: g00.hillInfluence * w00 + g10.hillInfluence * w10 + g01.hillInfluence * w01 + g11.hillInfluence * w11,
    valleyInfluence: g00.valleyInfluence * w00 + g10.valleyInfluence * w10 + g01.valleyInfluence * w01 + g11.valleyInfluence * w11,
    riverInfluence: g00.riverInfluence * w00 + g10.riverInfluence * w10 + g01.riverInfluence * w01 + g11.riverInfluence * w11,
    canyonInfluence: g00.canyonInfluence * w00 + g10.canyonInfluence * w10 + g01.canyonInfluence * w01 + g11.canyonInfluence * w11,
    lakeInfluence: g00.lakeInfluence * w00 + g10.lakeInfluence * w10 + g01.lakeInfluence * w01 + g11.lakeInfluence * w11,
    ravineInfluence: g00.ravineInfluence * w00 + g10.ravineInfluence * w10 + g01.ravineInfluence * w01 + g11.ravineInfluence * w11,
    terrainPotential: g00.terrainPotential * w00 + g10.terrainPotential * w10 + g01.terrainPotential * w01 + g11.terrainPotential * w11,
  };
}

// ============================================================================
// 5. FINAL HEIGHT COMPUTATION (IMMUTABLE LANDFORMS + SEED MICRO-RELIEF)
// ============================================================================
export function calculatePhysicalTerrainHeight(x: number, z: number, precomputedGeo?: GlobalGeography): number {
  const config = getWorldGenerationConfig();

  // Superflat optional mode
  if (config.isFlatMode) {
    const flat = config.superflatConfig;
    if (!flat.allowTerrainVariation) {
      return flat.surfaceY;
    }
    const amp = Math.max(1, Math.min(32, flat.terrainVariationAmplitude || 4));
    const wave =
      microHillNoise.noise2D((x + microHillOffset.x) * 0.004, (z + microHillOffset.z) * 0.004) * 0.7 +
      microDetailNoise.noise2D((x + microDetailOffset.x) * 0.015, (z + microDetailOffset.z) * 0.015) * 0.3;
    return Math.round(flat.surfaceY + wave * amp);
  }

  const ix = x | 0;
  const iz = z | 0;
  const isIntCoord = x === ix && z === iz;
  let cacheSlot = 0;
  let packedKey = 0;

  if (isIntCoord) {
    packedKey = ((ix & 0xffff) << 16) | (iz & 0xffff);
    cacheSlot = (((ix * 73856093) ^ (iz * 19349663)) >>> 0) & HEIGHT_CACHE_MASK;
    if (heightCacheStamps[cacheSlot] === heightCacheSeedStamp && heightCacheKeys[cacheSlot] === packedKey) {
      return heightCacheValues[cacheSlot];
    }
  }

  const geo = precomputedGeo ?? getGlobalGeography(x, z);

  // 1. OCEAN BATHYMETRY (Immutable shelf + seed-driven submarine micro-sediment)
  if (geo.isOcean) {
    const oDist = geo.oceanDistance;
    let bathymetry: number;

    if (oDist < 0.05) {
      bathymetry = -1.0 - (oDist / 0.05) * 9.0;
    } else if (oDist < 0.18) {
      const t = (oDist - 0.05) / 0.13;
      bathymetry = -10.0 - t * 28.0;
    } else if (oDist < 0.42) {
      const t = (oDist - 0.18) / 0.24;
      bathymetry = -38.0 - smoothstep(0, 1, t) * 87.0;
    } else {
      const t = Math.min(1.0, (oDist - 0.42) / 0.45);
      const abyssalBase = -125.0 - t * 80.0;
      const abyssalHills = microOceanFloorNoise.noise2D((x + microDetailOffset.x) * 0.001, (z + microDetailOffset.z) * 0.001) * 14.0;
      bathymetry = abyssalBase + abyssalHills;
    }

    const subSediment = microDetailNoise.noise2D((x + microDetailOffset.x) * 0.015, (z + microDetailOffset.z) * 0.015) * 1.5;
    const rawOceanRes = Math.max(MIN_NATURAL_Y, Math.min(0, bathymetry + subSediment));
    const oceanRes = applyKingdomTerrainHeightOverride(x, z, rawOceanRes);
    if (isIntCoord) {
      heightCacheKeys[cacheSlot] = packedKey;
      heightCacheStamps[cacheSlot] = heightCacheSeedStamp;
      heightCacheValues[cacheSlot] = oceanRes;
    }
    return oceanRes;
  }

  // 2. TERRESTRIAL LANDMASSES (Bounded Strictly Inside Immutable Landform Envelopes)
  const inDist = geo.inlandDistance;

  // A. Protected Lowlands & Plains Base (Y = 4 to 13, gentle micro-undulations only)
  const plainMicroWave =
    (microHillNoise.noise2D((x + microHillOffset.x) * 0.0018, (z + microHillOffset.z) * 0.0018) + 1.0) * 0.5;
  const baseLowland = 4.0 + smoothstep(0.0, 0.25, inDist) * (4.5 + plainMicroWave * 2.5);

  // B. Rolling Hills (bounded inside immutable hillInfluence; seed alters hillock crests)
  let hillElevation = 0;
  if (geo.hillInfluence > 0) {
    const hillShape = (microHillNoise.billow((x + microHillOffset.x) * 0.0022, (z + microHillOffset.z) * 0.0022, 2) + 1.0) * 0.5;
    hillElevation = geo.hillInfluence * (14.0 + 28.0 * hillShape);
  }

  // C. Stepped Plateaus & Mesas (bounded inside immutable plateauInfluence; seed varies terrace steps & shelf cap)
  let plateauElevation = 0;
  if (geo.plateauInfluence > 0) {
    const rawPlateau = 52.0 + 40.0 * ((microPlateauNoise.noise2D((x + microPlateauOffset.x) * 0.0012, (z + microPlateauOffset.z) * 0.0012) + 1.0) * 0.5);
    const terraceStep = 14.0;
    const terraceNorm = rawPlateau / terraceStep;
    const terraceFrac = terraceNorm - Math.floor(terraceNorm);
    const steppedPlateau = Math.floor(terraceNorm) * terraceStep + terraceStep * smoothstep(0.65, 1.0, terraceFrac);
    plateauElevation = geo.plateauInfluence * steppedPlateau;
  }

  // D. Plateau Canyons
  let canyonCut = 0;
  if (geo.canyonInfluence > 0) {
    canyonCut = geo.canyonInfluence * (plateauElevation * 0.85 + 16.0);
  }

  // E. Mountain Ranges & Peaks (bounded inside immutable mountainInfluence; seed sculpts peak crests & spurs)
  let mountainElevation = 0;
  if (geo.mountainInfluence > 0) {
    const foothills = geo.mountainInfluence * 32.0;
    const alpineRidges = microRidgeNoise.ridged((x + microRidgeOffset.x) * 0.0014, (z + microRidgeOffset.z) * 0.0014, 4, 2.05, 0.55);
    const ridgeElevation = geo.mountainInfluence * (60.0 + 118.0 * alpineRidges);

    let peakElevation = 0;
    if (geo.mountainCore > 0) {
      const hornPeak = microRidgeNoise.ridged((x + microRidgeOffset.x) * 0.0024 + 3.1, (z + microRidgeOffset.z) * 0.0024 - 2.7, 3, 2.1, 0.6);
      peakElevation = geo.mountainCore * (46.0 + 62.0 * hornPeak);
    }

    const mountainValleyCarve = geo.mountainInfluence * (geo.valleyInfluence * 38.0);
    mountainElevation = foothills + ridgeElevation + peakElevation - mountainValleyCarve;
  }

  // Strictly enforce terrainPotential envelope so plains can NEVER gain mountain/plateau height
  const maxAllowedAboveLowland = 8.0 + geo.terrainPotential * 285.0;
  const rawPositiveRelief = Math.min(maxAllowedAboveLowland, hillElevation + plateauElevation + mountainElevation);

  // F. River Channels, Lakes & Ravines
  let riverCarve = 0;
  if (geo.riverInfluence > 0) {
    riverCarve = geo.riverInfluence * 24.0;
  }

  let lakeCarve = 0;
  if (geo.lakeInfluence > 0) {
    lakeCarve = geo.lakeInfluence * 15.0;
  }

  let ravineCut = 0;
  if (geo.ravineInfluence > 0) {
    ravineCut = geo.ravineInfluence * 28.0;
  }

  const kf = sampleKingdomFieldAt(x, z);
  const cascadeChuteCarve =
    kf.waterfallAffinity >= 0.50 && geo.mountainInfluence > 0.15 && geo.valleyInfluence > 0.35
      ? Math.min(2.2, (geo.valleyInfluence - 0.35) * 3.4 * kf.waterfallAffinity)
      : 0;
  let terrestrialHeight =
    baseLowland + rawPositiveRelief - canyonCut - riverCarve - lakeCarve - ravineCut - cascadeChuteCarve;

  // G. Seed-sculpted Sand Dunes inside arid Dar al-Nur / Valdemora zones
  if (kf.duneBias > 0.25 && geo.mountainInfluence < 0.25 && inDist > 0.06) {
    const duneCoord = x * Math.cos(microDuneAngle) * 0.036 + z * Math.sin(microDuneAngle) * 0.036 + microDunePhase;
    const duneCrest = Math.sin(duneCoord + microDuneNoise.noise2D((x + microDetailOffset.x) * 0.01, (z + microDetailOffset.z) * 0.01) * 3.0);
    const duneHeight = (0.5 + 0.5 * duneCrest) * 9.5 * (kf.duneBias - 0.20) * Math.min(1.0, (inDist - 0.06) / 0.10);
    terrestrialHeight += duneHeight;
  }

  // H. Coastal transition: beaches vs coastal cliffs
  const beachWidth = 0.045;
  if (inDist < beachWidth) {
    const coastT = inDist / beachWidth;
    const headlandWave = microDetailNoise.noise2D((x + microDetailOffset.x) * 0.0028, (z + microDetailOffset.z) * 0.0028);
    const cliffFactor = smoothstep(0.10, 0.55, Math.max(0, Math.min(1, kf.coastalCliffBias * 0.85 + headlandWave * 0.45)));
    if (mountainElevation < 20 && plateauElevation < 20) {
      const beachBlend = 0.6 + smoothstep(0, 1, coastT) * (terrestrialHeight - 0.6);
      const cliffRise = 4.0 + smoothstep(0.08, 0.45, coastT) * (10.5 * kf.coastalCliffBias + 4.0);
      terrestrialHeight = beachBlend * (1.0 - cliffFactor) + Math.max(terrestrialHeight, cliffRise) * cliffFactor;
    }
  }

  // I. Natural Desert Oasis basin & shallow pool (Dar al-Nur western oasis belt)
  const oasisInf = sampleDesertOasisInfluence(x, z, kf.oasisAffinity);
  if (oasisInf > 0.02) {
    if (oasisInf > 0.46) {
      const poolDepth = smoothstep(0.46, 0.85, oasisInf) * 2.8;
      terrestrialHeight = Math.min(terrestrialHeight, -poolDepth);
    } else {
      const bankT = smoothstep(0.02, 0.46, oasisInf);
      const oasisBankY = 1.6 + (1.0 - bankT) * 2.5;
      terrestrialHeight = terrestrialHeight * (1.0 - bankT) + oasisBankY * bankT;
    }
  }

  // I2. Valdemora Limestone Karst Cenote sinkholes (sheer limestone pit with sunken turquoise pool)
  const cenoteInf =
    (kf.weights.valdemora || 0) > 0.24 &&
    geo.mountainInfluence < 0.35 &&
    inDist > 0.08 &&
    Math.hypot(x + 1240, z - 2540) > 55
      ? sampleValdemoraCenoteInfluence(x, z, kf.weights.valdemora)
      : 0;
  if (cenoteInf > 0.02) {
    if (cenoteInf > 0.45) {
      const sinkDepth = 2.0 + smoothstep(0.45, 0.88, cenoteInf) * 4.2;
      terrestrialHeight = Math.min(terrestrialHeight, -sinkDepth);
    } else if (cenoteInf > 0.30) {
      const wallT = smoothstep(0.30, 0.45, cenoteInf);
      const ledgeY = Math.max(2.0, terrestrialHeight * (1.0 - wallT * 0.65));
      terrestrialHeight = Math.min(terrestrialHeight, ledgeY);
    }
  }

  // J. Controlled Micro-Relief Surface Ripples (strictly bounded ±1.9 in plains, ±2.8 in hills/peaks)
  const detailAmp = geo.mountainInfluence < 0.05 && geo.plateauInfluence < 0.05 && geo.hillInfluence < 0.15
    ? 0.85
    : 0.90 + 0.55 * Math.min(1.0, geo.terrainPotential * 2.5);
  const detail1 = microDetailNoise.noise2D((x + microDetailOffset.x) * 0.014, (z + microDetailOffset.z) * 0.014) * 1.45 * detailAmp;
  const detail2 = microDetailNoise.noise2D((x + microDetailOffset.x) * 0.042, (z + microDetailOffset.z) * 0.042) * 0.50 * detailAmp;
  const rippleScale = oasisInf > 0.25 || cenoteInf > 0.28 ? 0.15 : 1.0;
  const rawFinalHeight = Math.max(
    MIN_NATURAL_Y,
    Math.min(MAX_NATURAL_Y, terrestrialHeight + (detail1 + detail2) * rippleScale)
  );
  const finalHeight = applyKingdomTerrainHeightOverride(x, z, rawFinalHeight);

  if (isIntCoord) {
    heightCacheKeys[cacheSlot] = packedKey;
    heightCacheStamps[cacheSlot] = heightCacheSeedStamp;
    heightCacheValues[cacheSlot] = finalHeight;
  }

  return finalHeight;
}

/**
 * Deterministic safe terrestrial spawn locator inside the central heartland of the canonical continent.
 */
export function findSafeWorldSpawnPoint(): { x: number; y: number; z: number } {
  const config = getWorldGenerationConfig();
  if (config.isFlatMode) {
    const h = Math.round(calculatePhysicalTerrainHeight(0, 0));
    return { x: 0, y: h + 2, z: 0 };
  }

  const h0 = Math.round(calculatePhysicalTerrainHeight(0, 0));
  if (h0 >= 2 && h0 <= 85) {
    return { x: 0, y: h0 + 2, z: 0 };
  }

  const anchors = [
    { x: 0, z: 0 },
    { x: -340, z: -240 },
    { x: -340, z: -1350 },
  ];

  for (let a = 0; a < anchors.length; a++) {
    const ax = anchors[a].x;
    const az = anchors[a].z;
    const ah = Math.round(calculatePhysicalTerrainHeight(ax, az));
    if (ah >= 2 && ah <= 95) {
      return { x: ax, y: ah + 2, z: az };
    }

    for (let r = 24; r <= 1200; r += 24) {
      const steps = Math.min(24, Math.max(8, Math.floor(r / 32)));
      for (let s = 0; s < steps; s++) {
        const angle = (s / steps) * Math.PI * 2;
        const tx = Math.round(ax + Math.cos(angle) * r);
        const tz = Math.round(az + Math.sin(angle) * r);
        const th = Math.round(calculatePhysicalTerrainHeight(tx, tz));
        if (th >= 2 && th <= 95) {
          return { x: tx, y: th + 2, z: tz };
        }
      }
    }
  }

  return { x: 0, y: Math.max(3, h0 + 2), z: 0 };
}

/**
 * Shared deterministic predicate for mountain/cliff waterfall cascade water ribbons
 * synchronized across chunkWorker meshing, procedural physics queries, and distant LOD shading.
 */
export function hasCascadeWaterfallAt(
  x: number,
  z: number,
  surfaceY: number,
  slope: number,
  geo: GlobalGeography,
  humidity: number,
  precomputedKf?: KingdomFieldSample
): boolean {
  if (geo.isOcean || surfaceY < 3 || surfaceY > 125 || slope <= 0.34) return false;
  const kf = precomputedKf ?? sampleKingdomFieldAt(x, z);
  if (kf.waterfallAffinity < 0.45) return false;
  const drainage = Math.max(geo.riverInfluence, geo.valleyInfluence * 0.85);
  return geo.riverInfluence > 0.26 || (drainage > 0.44 && humidity > 0.42);
}

