import { FastNoise2D } from './noise';
import { getGlobalGeography, calculatePhysicalTerrainHeight, GlobalGeography } from './terrainGeography';
import { getBlockId, BlockType } from './BlockRegistry';
import { registerSeedChangeListener, deriveSeed, getActiveDetailSeed } from './seed';
import { BEDROCK_LEVEL_Y, SEA_LEVEL_Y } from './procedural';
import { getWorldGenerationConfig, registerWorldGenConfigListener } from './WorldSettings';
import { sampleKingdomFieldAt, type KingdomFieldSample } from './OverworldKingdoms';

// ============================================================================
// STORM CORE — SUBTERRANEAN GEOLOGY, KARST & CAVE ARCHITECTURE
// ============================================================================
// Implements the two-level subterranean generation architecture:
// - LEVEL 1 (Invisible Geological Structure): Regional macro-planning (96x96
//   macro-cells) defining cavernous potential, massive solid-rock zones,
//   relative depth tiers, chamber topology, inter-chamber & cross-region
//   passages, vertical shafts, tectonic fissures, piezometric water tables,
//   and topographically coherent surface entrances.
// - LEVEL 2 (Physical Voxel Formation): 3D volumetric deformation, natural
//   load-bearing pillars, rock terraces, lithological wall/floor/ceiling
//   differentiation, and hydrographic flooding.
// ============================================================================

const MACRO_REGION_SIZE = 96;

// Dedicated deterministic noise fields for 3D volumetric refinement & lithology
const cavePotentialNoise = new FastNoise2D(5101);
const caveWarpNoiseX = new FastNoise2D(5102);
const caveWarpNoiseY = new FastNoise2D(5103);
const caveWarpNoiseZ = new FastNoise2D(5104);
const caveRoughnessNoise = new FastNoise2D(5105);
const caveLithologyNoise = new FastNoise2D(5106);
const cavePillarNoise = new FastNoise2D(5107);

// Cache of planned macro-regions (keyed by packed (rx, rz))
const regionPlanCache = new Map<number, SubterraneanRegionPlan>();

registerSeedChangeListener(() => {
  const detailSeed = getActiveDetailSeed();
  cavePotentialNoise.reseed(deriveSeed(detailSeed, 501));
  caveWarpNoiseX.reseed(deriveSeed(detailSeed, 502));
  caveWarpNoiseY.reseed(deriveSeed(detailSeed, 503));
  caveWarpNoiseZ.reseed(deriveSeed(detailSeed, 504));
  caveRoughnessNoise.reseed(deriveSeed(detailSeed, 505));
  caveLithologyNoise.reseed(deriveSeed(detailSeed, 506));
  cavePillarNoise.reseed(deriveSeed(detailSeed, 507));
  regionPlanCache.clear();
});

// Deterministic coordinate hash in [0, 1) driven by active detailSeed channel
function regionHash(rx: number, rz: number, salt: number): number {
  const seed = getActiveDetailSeed();
  let h = Math.imul(rx, 374761393) ^ Math.imul(rz, 668265263) ^ Math.imul(salt ^ seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export type RelativeDepthZone =
  | 'SUBSOIL_SUPERFICIAL'
  | 'SHALLOW_CAVES'
  | 'INTERMEDIATE_CAVES'
  | 'DEEP_CAVES'
  | 'ABYSSAL_DEPTHS';

export type GeologicalProvinceType =
  | 'KARST_LIMESTONE'
  | 'SEDIMENTARY_STRATA'
  | 'METAMORPHIC_BELT'
  | 'PLUTONIC_MASSIVE'
  | 'VOLCANIC_ABYSSAL';

export interface CaveChamber {
  cx: number;
  cy: number;
  cz: number;
  rx: number;
  ry: number;
  rz: number;
  cosA: number;
  sinA: number;
  floorFlatten: number;
  ceilingArch: number;
  hasPillars: boolean;
  hasTerraces: boolean;
  isIsolated: boolean;
  waterLevelY: number; // -Infinity if dry
  minRoofThickness: number;
  zone: RelativeDepthZone;
  // AABB bounds in world space (including wall lining margin)
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface CavePassage {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  rHorizA: number;
  rVertA: number;
  rHorizB: number;
  rVertB: number;
  sinuosityAmp: number;
  sinuosityFreq: number;
  phase: number;
  hasPinchBlockage: boolean;
  pinchT: number;
  isVerticalShaft: boolean;
  waterLevelY: number; // -Infinity if dry
  minRoofThickness: number;
  // AABB bounds in world space
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface CaveFissure {
  cx: number;
  cy: number;
  cz: number;
  cosA: number;
  sinA: number;
  halfLength: number;
  halfWidth: number;
  halfHeight: number;
  dipTilt: number; // Horizontal shift per vertical unit
  waterLevelY: number;
  minRoofThickness: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface CaveEntrance {
  sx: number; // Surface mouth X
  sy: number; // Surface mouth Y
  sz: number; // Surface mouth Z
  tx: number; // Target subterranean chamber/gallery X
  ty: number; // Target subterranean chamber/gallery Y
  tz: number; // Target subterranean chamber/gallery Z
  mouthRadiusX: number;
  mouthRadiusY: number;
  throatRadius: number;
  isPartiallyBlocked: boolean;
  waterLevelY: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface SubterraneanRegionPlan {
  rx: number;
  rz: number;
  cavernPotential: number;
  isMassiveRockZone: boolean;
  province: GeologicalProvinceType;
  strikeAngle: number;
  regionalWaterTableY: number;
  chambers: CaveChamber[];
  passages: CavePassage[];
  fissures: CaveFissure[];
  entrances: CaveEntrance[];
  // Anchor nodes used for deterministic cross-region gallery connections
  primaryAnchor: { x: number; y: number; z: number; waterY: number; valid: boolean };
  deepAnchor: { x: number; y: number; z: number; waterY: number; valid: boolean };
}

// Pre-resolved numeric block IDs for subterranean geology
const ID_AIR = 0;
const ID_WATER = BlockType.WATER;
const ID_ICE = BlockType.ICE;
const ID_STONE = BlockType.STONE;
const ID_BEDROCK = BlockType.BEDROCK;
const ID_GRAVEL = BlockType.GRAVEL;
const ID_SAND = BlockType.SAND;
const ID_CLAY = BlockType.CLAY;
const ID_MUD = BlockType.MUD;
const ID_COARSE_DIRT = BlockType.COARSE_DIRT;
const ID_GRANITE = BlockType.GRANITE;
const ID_DIORITE = BlockType.DIORITE;
const ID_ANDESITE = BlockType.ANDESITE;
const ID_TUFF = BlockType.TUFF;
const ID_DEEPSLATE = BlockType.DEEPSLATE;
const ID_SANDSTONE = BlockType.SANDSTONE;
const ID_RED_SANDSTONE = BlockType.RED_SANDSTONE;
const ID_TERRACOTTA = BlockType.TERRACOTTA;
const ID_MOSS_BLOCK = BlockType.MOSS_BLOCK;
const ID_EXPOSED_ROOTS = BlockType.EXPOSED_ROOTS;
const ID_ROCKY_SOIL = BlockType.ROCKY_SOIL;
const ID_PERMAFROST = BlockType.PERMAFROST;
const ID_BASALT = BlockType.BASALT;
const ID_RHYOLITE = BlockType.RHYOLITE;
const ID_LIMESTONE = BlockType.LIMESTONE;
const ID_CHALK = BlockType.CHALK;
const ID_SHALE = BlockType.SHALE;
const ID_SLATE = BlockType.SLATE;
const ID_QUARTZITE = BlockType.QUARTZITE;
const ID_MARBLE = BlockType.MARBLE;
const ID_SCHIST = BlockType.SCHIST;
const ID_GNEISS = BlockType.GNEISS;
const ID_CONGLOMERATE = BlockType.CONGLOMERATE;
const ID_BRECCIA = BlockType.BRECCIA;
const ID_VOLCANIC_ROCK = BlockType.VOLCANIC_ROCK;
const ID_OBSIDIAN_NATURAL = BlockType.OBSIDIAN_NATURAL;
const ID_SCREE = BlockType.SCREE;
const ID_TALUS = BlockType.TALUS;
const ID_RIVER_GRAVEL = BlockType.RIVER_GRAVEL;
const ID_RIVER_STONE = BlockType.RIVER_STONE;
const ID_SEDIMENT = BlockType.SEDIMENT;
const ID_ALLUVIAL_SEDIMENT = BlockType.ALLUVIAL_SEDIMENT;
const ID_WET_SAND = BlockType.WET_SAND;
const ID_MOSSY_STONE = BlockType.MOSSY_STONE;
const ID_IRON_ORE = getBlockId('sc:iron_ore') || getBlockId('iron_ore') || 74;
const ID_SILVER_ORE = getBlockId('sc:silver_ore') || getBlockId('silver_ore') || 75;
const ID_GOLD_ORE = getBlockId('sc:gold_ore') || getBlockId('gold_ore') || 76;
const ID_DIAMOND_ORE = getBlockId('sc:diamond_ore') || getBlockId('diamond_ore') || 78;
const ID_EMERALD_ORE = getBlockId('sc:emerald_ore') || 0;
const ID_LAPIS_ORE = getBlockId('sc:lapis_ore') || 0;
const ID_AMETHYST_BLOCK = getBlockId('sc:amethyst_block') || 0;

/**
 * Classifies the relative depth zone based on distance below local surface:
 * PROFUNDIDADE RELATIVA = ALTITUDE DA SUPERFÍCIE LOCAL - ALTITUDE DA FORMAÇÃO
 */
export function classifyRelativeDepthZone(surfaceY: number, y: number): RelativeDepthZone {
  const relDepth = surfaceY - y;
  if (relDepth < 22) return 'SUBSOIL_SUPERFICIAL';
  if (relDepth < 55) return 'SHALLOW_CAVES';
  if (relDepth < 120) return 'INTERMEDIATE_CAVES';
  if (relDepth < 215) return 'DEEP_CAVES';
  return 'ABYSSAL_DEPTHS';
}

/**
 * Determines the dominant geological province at (x, z), linking rock composition
 * with subterranean morphology.
 */
export function getGeologicalProvinceAt(x: number, z: number, geo: GlobalGeography): GeologicalProvinceType {
  const litho = caveLithologyNoise.fbm(x * 0.0014, z * 0.0014, 2);
  const meta = caveLithologyNoise.fbm((x + 1400) * 0.0018, (z - 900) * 0.0018, 2);
  const kf = sampleKingdomFieldAt(x, z);

  if (geo.mountainInfluence > 0.48) {
    const metaBias = (kf.weights.zlatogor || 0) + (kf.weights.suryagarh || 0) + (kf.weights.fjellheim || 0) * 0.5;
    return meta + metaBias * 0.25 > 0.15 ? 'METAMORPHIC_BELT' : 'KARST_LIMESTONE';
  }
  if (geo.plateauInfluence > 0.35 || geo.canyonInfluence > 0.25) {
    const karstBias = (kf.weights.ravenshire || 0) + (kf.weights.bellacorte || 0) + (kf.weights.montclair || 0);
    return litho + karstBias * 0.30 > 0.0 ? 'KARST_LIMESTONE' : 'SEDIMENTARY_STRATA';
  }
  const lithoShifted = litho + ((kf.weights.eisenwald || 0) + (kf.weights.fjellheim || 0) - (kf.weights.tsukishiro || 0)) * 0.24;
  if (lithoShifted > 0.36) {
    return 'PLUTONIC_MASSIVE';
  }
  if (lithoShifted < -0.35) {
    return 'VOLCANIC_ABYSSAL';
  }
  if (meta > 0.28) {
    return 'KARST_LIMESTONE';
  }
  if (meta < -0.28) {
    return 'METAMORPHIC_BELT';
  }
  return 'SEDIMENTARY_STRATA';
}

function packRegionKey(rx: number, rz: number): number {
  return ((rx & 0xffff) << 16) | (rz & 0xffff);
}

/**
 * Deterministically builds (or retrieves from cache) the Level 1 Invisible
 * Geological Structure for macro-region (rx, rz) without generating neighboring
 * cross-links yet.
 */
function getBaseRegionPlan(rx: number, rz: number): SubterraneanRegionPlan {
  const key = packRegionKey(rx, rz);
  const cached = regionPlanCache.get(key);
  if (cached) return cached;

  const baseX = rx * MACRO_REGION_SIZE;
  const baseZ = rz * MACRO_REGION_SIZE;
  const centerX = baseX + MACRO_REGION_SIZE * 0.5;
  const centerZ = baseZ + MACRO_REGION_SIZE * 0.5;

  const centerGeo = getGlobalGeography(centerX, centerZ);
  const centerSurfY = Math.round(calculatePhysicalTerrainHeight(centerX, centerZ, centerGeo));
  const province = getGeologicalProvinceAt(centerX, centerZ, centerGeo);

  // Evaluate regional cavernous potential from relief + lithological province + macro noise
  const rawPot = (cavePotentialNoise.fbm(centerX * 0.0022, centerZ * 0.0022, 2) + 1) * 0.5;
  let provinceBias = 0.0;
  if (province === 'KARST_LIMESTONE') provinceBias = 0.22;
  else if (province === 'SEDIMENTARY_STRATA') provinceBias = 0.08;
  else if (province === 'METAMORPHIC_BELT') provinceBias = 0.12;
  else if (province === 'PLUTONIC_MASSIVE') provinceBias = -0.26; // Extensive solid rock zones!
  else if (province === 'VOLCANIC_ABYSSAL') provinceBias = -0.05;

  const reliefBoost =
    centerGeo.mountainInfluence * 0.24 +
    centerGeo.plateauInfluence * 0.18 +
    centerGeo.hillInfluence * 0.08;

  // Deep ocean floor has lower shallow cave density to preserve oceanic crust
  const oceanPenalty = centerGeo.isOcean && centerGeo.oceanDistance > 0.12 ? -0.25 : 0.0;

  const cavernPotential = Math.max(0, Math.min(1, rawPot + provinceBias + reliefBoost + oceanPenalty));
  const isMassiveRockZone = cavernPotential < 0.30;

  // Predominant tectonic strike angle for galleries and fissures
  const strikeAngle = regionHash(rx, rz, 10) * Math.PI;

  // Regional water table (piezometric surface) linked with surface hydrography
  let regionalWaterTableY = SEA_LEVEL_Y - 6;
  if (centerGeo.riverInfluence > 0.18 || centerGeo.lakeInfluence > 0.18) {
    regionalWaterTableY = Math.max(SEA_LEVEL_Y, centerSurfY - 8);
  } else if (centerGeo.isOcean || centerGeo.isCoastalLand) {
    // Coastal & marine aquifer at sea level
    regionalWaterTableY = SEA_LEVEL_Y;
  } else if (centerGeo.plateauInfluence > 0.4 || centerGeo.mountainInfluence > 0.45) {
    // Perched mountain/plateau aquifer in karate/sedimentary basins
    if (regionHash(rx, rz, 19) > 0.55) {
      regionalWaterTableY = Math.round(centerSurfY * 0.32);
    }
  }

  const chambers: CaveChamber[] = [];
  const passages: CavePassage[] = [];
  const fissures: CaveFissure[] = [];
  const entrances: CaveEntrance[] = [];

  // Determine how many chambers this macro-region hosts
  let targetChamberCount = 0;
  if (isMassiveRockZone) {
    // Massive solid rock region: only a rare isolated pocket (30% chance)
    targetChamberCount = regionHash(rx, rz, 21) > 0.70 ? 1 : 0;
  } else {
    const maxChambers =
      centerGeo.mountainInfluence > 0.45
        ? 8
        : centerGeo.plateauInfluence > 0.35
        ? 7
        : 5;
    targetChamberCount = Math.max(3, 2 + Math.floor(cavernPotential * (maxChambers - 1)));
  }

  for (let i = 0; i < targetChamberCount; i++) {
    const h1 = regionHash(rx, rz, 100 + i * 17);
    const h2 = regionHash(rx, rz, 101 + i * 17);
    const h3 = regionHash(rx, rz, 102 + i * 17);
    const h4 = regionHash(rx, rz, 103 + i * 17);
    const h5 = regionHash(rx, rz, 104 + i * 17);

    // Margin inside region so chambers are well distributed
    const cx = baseX + 14 + h1 * (MACRO_REGION_SIZE - 28);
    const cz = baseZ + 14 + h2 * (MACRO_REGION_SIZE - 28);

    const localGeo = getGlobalGeography(cx, cz);
    const localSurfY = Math.round(calculatePhysicalTerrainHeight(cx, cz, localGeo));

    // Choose Relative Depth Zone based on index and geology
    let relDepth: number;
    let zone: RelativeDepthZone;
    if (isMassiveRockZone) {
      // Isolated deep pocket
      relDepth = 75 + h3 * 110;
      zone = 'DEEP_CAVES';
    } else if (i === 0 && localSurfY > SEA_LEVEL_Y + 6) {
      // Shallow / Subsoil transition chamber
      relDepth = 16 + h3 * 24;
      zone = relDepth < 22 ? 'SUBSOIL_SUPERFICIAL' : 'SHALLOW_CAVES';
    } else if (i === 1) {
      // Intermediate system hub
      relDepth = 48 + h3 * 55;
      zone = 'INTERMEDIATE_CAVES';
    } else if (i === 2) {
      // Deep cavern or mountain interior hall
      relDepth = 95 + h3 * 85;
      zone = 'DEEP_CAVES';
    } else if (i === 3 && h4 > 0.45) {
      // Abyssal depth vault
      relDepth = 175 + h3 * 110;
      zone = 'ABYSSAL_DEPTHS';
    } else {
      // Distributed across shallow, intermediate, and deep tiers
      relDepth = 26 + h3 * 145;
      zone = classifyRelativeDepthZone(localSurfY, localSurfY - relDepth);
    }

    const cy = Math.round(localSurfY - relDepth);
    if (cy <= BEDROCK_LEVEL_Y + 12) continue;

    // Chamber dimensions and morphology based on zone & province
    let rxRad = 6 + h4 * 7;
    let ryRad = 4 + h5 * 4.5;
    let rzRad = 6 + regionHash(rx, rz, 105 + i * 17) * 7;

    if (zone === 'SUBSOIL_SUPERFICIAL') {
      rxRad = 4.0 + h4 * 4.0;
      ryRad = 2.8 + h5 * 2.2;
      rzRad = 4.0 + h3 * 4.0;
    } else if (zone === 'INTERMEDIATE_CAVES' && province === 'KARST_LIMESTONE') {
      // Grand karst hall
      rxRad = 9.0 + h4 * 9.5;
      ryRad = 5.5 + h5 * 5.5;
      rzRad = 8.5 + h3 * 8.5;
    } else if (zone === 'DEEP_CAVES' || zone === 'ABYSSAL_DEPTHS') {
      if (h4 > 0.68) {
        // Tall vertical vault / abyssal chamber
        rxRad = 6.5 + h4 * 6.0;
        ryRad = 10.0 + h5 * 10.0;
        rzRad = 6.5 + h3 * 6.0;
      } else {
        // Wide deep cavern
        rxRad = 8.5 + h4 * 9.0;
        ryRad = 5.5 + h5 * 5.5;
        rzRad = 8.0 + h3 * 8.5;
      }
    }

    // Strict roof thickness verification so surface or seabed is never breached by chambers
    const minRoofThickness =
      localSurfY <= SEA_LEVEL_Y + 2
        ? Math.ceil(ryRad + 12) // Extra thick roof under oceans/lakes/rivers
        : localGeo.mountainInfluence > 0.35
        ? Math.ceil(ryRad + 7)
        : Math.ceil(ryRad + 9);

    if (cy + minRoofThickness > localSurfY) {
      continue;
    }

    const angle = strikeAngle + (h5 - 0.5) * 1.1;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    // Some small/deep pockets remain completely isolated (Section 3 & 8)
    const isIsolated = isMassiveRockZone || (i >= 3 && h5 > 0.76);

    // Special geological formations: pillars in wide halls, terraces in stratified/large halls
    const maxHorizR = Math.max(rxRad, rzRad);
    const hasPillars = maxHorizR >= 10.5 && h4 > 0.32;
    const hasTerraces =
      (province === 'SEDIMENTARY_STRATA' || province === 'KARST_LIMESTONE') &&
      maxHorizR >= 8.5 &&
      h5 > 0.35;

    // Hydrographic integration: flood lower portion of chamber if below local aquifer/water table
    let waterLevelY = -Infinity;
    const floorY = Math.round(cy - ryRad * 0.65);
    if (floorY < regionalWaterTableY && h3 > 0.25) {
      // Flood up to regional water table or lower chamber basin
      waterLevelY = Math.min(regionalWaterTableY, Math.round(cy - ryRad * 0.15));
    }

    const pad = maxHorizR + 4;
    const vPad = ryRad + 4;

    chambers.push({
      cx,
      cy,
      cz,
      rx: rxRad,
      ry: ryRad,
      rz: rzRad,
      cosA,
      sinA,
      floorFlatten: 0.45 + h4 * 0.25,
      ceilingArch: 0.85 + h5 * 0.35,
      hasPillars,
      hasTerraces,
      isIsolated,
      waterLevelY,
      minRoofThickness,
      zone,
      minX: cx - pad,
      maxX: cx + pad,
      minY: cy - vPad,
      maxY: cy + vPad,
      minZ: cz - pad,
      maxZ: cz + pad,
    });
  }

  // Connect non-isolated chambers within this region via galleries and vertical shafts
  const connectable = chambers.filter((c) => !c.isIsolated);
  for (let i = 0; i < connectable.length - 1; i++) {
    const cA = connectable[i];
    const cB = connectable[i + 1];
    passages.push(createPassageBetweenChambers(cA, cB, rx, rz, i));

    // Secondary loop/branch passage for complex networks
    if (i + 2 < connectable.length && regionHash(rx, rz, 300 + i) > 0.45) {
      passages.push(createPassageBetweenChambers(cA, connectable[i + 2], rx, rz, i + 50));
    }
  }

  // Add a natural dead-end gallery or vertical abyssal shaft branching off a chamber
  if (connectable.length > 0 && !isMassiveRockZone) {
    const host = connectable[0];
    const hBranch = regionHash(rx, rz, 410);
    if (hBranch > 0.35) {
      const branchAngle = strikeAngle + (hBranch - 0.5) * 2.2;
      const dist = 18 + regionHash(rx, rz, 411) * 24;
      const bx = host.cx + Math.cos(branchAngle) * dist;
      const bz = host.cz + Math.sin(branchAngle) * dist;
      const isVertical = regionHash(rx, rz, 412) > 0.62 && host.cy - 38 > BEDROCK_LEVEL_Y + 15;
      const by = isVertical
        ? host.cy - (24 + Math.round(regionHash(rx, rz, 413) * 28))
        : host.cy + Math.round((regionHash(rx, rz, 413) - 0.5) * 14);

      const minX = Math.min(host.cx, bx) - 7;
      const maxX = Math.max(host.cx, bx) + 7;
      const minY = Math.min(host.cy, by) - 7;
      const maxY = Math.max(host.cy, by) + 7;
      const minZ = Math.min(host.cz, bz) - 7;
      const maxZ = Math.max(host.cz, bz) + 7;

      passages.push({
        ax: host.cx,
        ay: host.cy,
        az: host.cz,
        bx,
        by,
        bz,
        rHorizA: isVertical ? 3.2 : 3.6,
        rVertA: isVertical ? 4.5 : 3.0,
        rHorizB: isVertical ? 2.6 : 2.0,
        rVertB: isVertical ? 3.5 : 1.8,
        sinuosityAmp: isVertical ? 2.2 : 4.5,
        sinuosityFreq: 0.09,
        phase: hBranch * 6.28,
        hasPinchBlockage: regionHash(rx, rz, 414) > 0.65,
        pinchT: 0.4 + regionHash(rx, rz, 415) * 0.3,
        isVerticalShaft: isVertical,
        waterLevelY: host.waterLevelY,
        minRoofThickness: 8,
        minX,
        maxX,
        minY,
        maxY,
        minZ,
        maxZ,
      });
    }
  }

  // Geological Fissures / Tectonic Faults (Section 3)
  const fissureCount = isMassiveRockZone
    ? regionHash(rx, rz, 500) > 0.78
      ? 1
      : 0
    : centerGeo.mountainInfluence > 0.35 || centerGeo.canyonInfluence > 0.2 || province === 'METAMORPHIC_BELT'
    ? 2
    : regionHash(rx, rz, 500) > 0.45
    ? 1
    : 0;

  for (let f = 0; f < fissureCount; f++) {
    const hf1 = regionHash(rx, rz, 510 + f * 11);
    const hf2 = regionHash(rx, rz, 511 + f * 11);
    const hf3 = regionHash(rx, rz, 512 + f * 11);

    const fx = baseX + 18 + hf1 * (MACRO_REGION_SIZE - 36);
    const fz = baseZ + 18 + hf2 * (MACRO_REGION_SIZE - 36);
    const fGeo = getGlobalGeography(fx, fz);
    const fSurfY = Math.round(calculatePhysicalTerrainHeight(fx, fz, fGeo));

    const halfHeight = 10 + hf3 * 16;
    const relD = 28 + hf1 * 85;
    const fy = Math.round(fSurfY - relD);
    if (fy - halfHeight <= BEDROCK_LEVEL_Y + 10 || fy + halfHeight + 9 > fSurfY) continue;

    const fAngle = strikeAngle + (hf2 - 0.5) * 0.5;
    const cosA = Math.cos(fAngle);
    const sinA = Math.sin(fAngle);
    const halfLength = 14 + hf3 * 18;
    const halfWidth = 1.3 + hf1 * 1.3;
    const dipTilt = (hf2 - 0.5) * 0.35;

    const horizReach = halfLength + halfWidth + Math.abs(dipTilt * halfHeight) + 4;
    const waterLevelY = fy - halfHeight < regionalWaterTableY && hf3 > 0.4 ? regionalWaterTableY : -Infinity;

    fissures.push({
      cx: fx,
      cy: fy,
      cz: fz,
      cosA,
      sinA,
      halfLength,
      halfWidth,
      halfHeight,
      dipTilt,
      waterLevelY,
      minRoofThickness: fSurfY <= SEA_LEVEL_Y + 2 ? 12 : 7,
      minX: fx - horizReach,
      maxX: fx + horizReach,
      minY: fy - halfHeight - 3,
      maxY: fy + halfHeight + 3,
      minZ: fz - horizReach,
      maxZ: fz + horizReach,
    });
  }

  // Natural Surface Entrances (Section 4 & 8: separated from chamber existence!)
  // Only create surface access when local relief and geology justify it.
  if (connectable.length > 0 && !isMassiveRockZone) {
    const shallowTarget = connectable[0];
    const entranceRoll = regionHash(rx, rz, 601);

    // Mountains, plateaus, canyons, and hills have higher natural entrance probability;
    // Plains only rarely have a discrete entrance.
    const entranceThreshold =
      centerGeo.mountainInfluence > 0.38 || centerGeo.canyonInfluence > 0.22
        ? 0.38
        : centerGeo.plateauInfluence > 0.30 || centerGeo.hillInfluence > 0.35
        ? 0.52
        : 0.76; // Plains: only 24% of regions get a surface entrance!

    if (entranceRoll > entranceThreshold) {
      const dirAngle = strikeAngle + (regionHash(rx, rz, 602) - 0.5) * 1.5;
      const horizOffset = 14 + regionHash(rx, rz, 603) * 18;
      const sx = Math.round(shallowTarget.cx + Math.cos(dirAngle) * horizOffset);
      const sz = Math.round(shallowTarget.cz + Math.sin(dirAngle) * horizOffset);
      const sGeo = getGlobalGeography(sx, sz);
      const sy = Math.round(calculatePhysicalTerrainHeight(sx, sz, sGeo));

      // Only open well above sea level and away from oceans/rivers/lakes so entrances never breach water bodies
      if (
        sy >= SEA_LEVEL_Y + 6 &&
        !sGeo.isOcean &&
        !sGeo.isBeach &&
        sGeo.riverInfluence < 0.08 &&
        sGeo.lakeInfluence < 0.08 &&
        sy - shallowTarget.cy <= 46 &&
        sy - shallowTarget.cy >= 8
      ) {
        const isPlains =
          sGeo.mountainInfluence < 0.15 &&
          sGeo.plateauInfluence < 0.15 &&
          sGeo.hillInfluence < 0.22;

        // Discreet entrance mouth on plains; wider arch on mountain/canyon slopes
        const mouthRadiusX = isPlains ? 2.1 : 2.8 + regionHash(rx, rz, 604) * 1.4;
        const mouthRadiusY = isPlains ? 2.0 : 2.5 + regionHash(rx, rz, 605) * 1.3;
        const throatRadius = isPlains ? 1.9 : 2.4;
        const isPartiallyBlocked = regionHash(rx, rz, 606) > 0.78;

        const pad = Math.max(mouthRadiusX, mouthRadiusY) + 5;
        entrances.push({
          sx,
          sy,
          sz,
          tx: shallowTarget.cx,
          ty: shallowTarget.cy,
          tz: shallowTarget.cz,
          mouthRadiusX,
          mouthRadiusY,
          throatRadius,
          isPartiallyBlocked,
          waterLevelY: sy <= SEA_LEVEL_Y + 1 ? SEA_LEVEL_Y : shallowTarget.waterLevelY,
          minX: Math.min(sx, shallowTarget.cx) - pad,
          maxX: Math.max(sx, shallowTarget.cx) + pad,
          minY: Math.min(sy, shallowTarget.cy) - pad,
          maxY: Math.max(sy, shallowTarget.cy) + pad,
          minZ: Math.min(sz, shallowTarget.cz) - pad,
          maxZ: Math.max(sz, shallowTarget.cz) + pad,
        });
      }
    }
  }

  const primaryAnchor =
    connectable.length > 0
      ? {
          x: connectable[0].cx,
          y: connectable[0].cy,
          z: connectable[0].cz,
          waterY: connectable[0].waterLevelY,
          valid: true,
        }
      : { x: centerX, y: centerSurfY - 40, z: centerZ, waterY: -Infinity, valid: false };

  const deepChamber = connectable.length > 1 ? connectable[connectable.length - 1] : connectable[0];
  const deepAnchor = deepChamber
    ? {
        x: deepChamber.cx,
        y: deepChamber.cy,
        z: deepChamber.cz,
        waterY: deepChamber.waterLevelY,
        valid: true,
      }
    : { x: centerX, y: centerSurfY - 90, z: centerZ, waterY: -Infinity, valid: false };

  const plan: SubterraneanRegionPlan = {
    rx,
    rz,
    cavernPotential,
    isMassiveRockZone,
    province,
    strikeAngle,
    regionalWaterTableY,
    chambers,
    passages,
    fissures,
    entrances,
    primaryAnchor,
    deepAnchor,
  };

  if (regionPlanCache.size >= 96) {
    const oldestKey = regionPlanCache.keys().next().value;
    if (oldestKey !== undefined) regionPlanCache.delete(oldestKey);
  }
  regionPlanCache.set(key, plan);
  return plan;
}

function createPassageBetweenChambers(
  cA: CaveChamber,
  cB: CaveChamber,
  rx: number,
  rz: number,
  salt: number
): CavePassage {
  const h1 = regionHash(rx, rz, 200 + salt * 7);
  const h2 = regionHash(rx, rz, 201 + salt * 7);
  const dy = Math.abs(cA.cy - cB.cy);
  const dxz = Math.hypot(cA.cx - cB.cx, cA.cz - cB.cz);
  const isVerticalShaft = dy > dxz * 0.85 && dy > 16;

  const rHorizA = isVerticalShaft ? 2.6 + h1 * 1.4 : 2.4 + h1 * 2.2;
  const rVertA = isVerticalShaft ? 3.5 + h2 * 1.5 : 2.2 + h2 * 1.8;
  const rHorizB = isVerticalShaft ? 2.5 + h2 * 1.4 : 2.2 + h2 * 2.0;
  const rVertB = isVerticalShaft ? 3.5 + h1 * 1.5 : 2.1 + h1 * 1.7;
  const sinuosityAmp = isVerticalShaft ? 2.0 + h1 * 2.0 : 3.5 + h1 * 4.5;

  const pad = Math.max(rHorizA, rHorizB) + sinuosityAmp + 4;
  const vPad = Math.max(rVertA, rVertB) + 4;

  // Water flows through connecting passages if either chamber is flooded above the passage floor
  const minChamberY = Math.min(cA.cy, cB.cy);
  let waterLevelY = -Infinity;
  const maxWater = Math.max(cA.waterLevelY, cB.waterLevelY);
  if (maxWater > minChamberY - 4) {
    waterLevelY = maxWater;
  }

  return {
    ax: cA.cx,
    ay: cA.cy,
    az: cA.cz,
    bx: cB.cx,
    by: cB.cy,
    bz: cB.cz,
    rHorizA,
    rVertA,
    rHorizB,
    rVertB,
    sinuosityAmp,
    sinuosityFreq: 0.075 + h2 * 0.04,
    phase: h1 * 6.283,
    hasPinchBlockage: h2 > 0.78,
    pinchT: 0.35 + h1 * 0.3,
    isVerticalShaft,
    waterLevelY,
    minRoofThickness: Math.max(cA.minRoofThickness, cB.minRoofThickness, 8),
    minX: Math.min(cA.cx, cB.cx) - pad,
    maxX: Math.max(cA.cx, cB.cx) + pad,
    minY: Math.min(cA.cy, cB.cy) - vPad,
    maxY: Math.max(cA.cy, cB.cy) + vPad,
    minZ: Math.min(cA.cz, cB.cz) - pad,
    maxZ: Math.max(cA.cz, cB.cz) + vPad,
  };
}

// Cache of cross-region passages so neighbor links are computed deterministically once per region
const crossRegionPassageCache = new Map<number, CavePassage[]>();

interface CachedPointColumnCave {
  profile: ColumnSubterraneanProfile;
  warpX: number;
  warpZ: number;
  roughness: number;
}
const pointColumnCaveCache = new Map<number, CachedPointColumnCave>();

registerSeedChangeListener(() => {
  crossRegionPassageCache.clear();
  pointColumnCaveCache.clear();
});

registerWorldGenConfigListener(() => {
  regionPlanCache.clear();
  crossRegionPassageCache.clear();
  pointColumnCaveCache.clear();
});

function getCrossRegionPassages(rx: number, rz: number): CavePassage[] {
  const key = packRegionKey(rx, rz);
  const cached = crossRegionPassageCache.get(key);
  if (cached) return cached;

  const plan = getBaseRegionPlan(rx, rz);
  const links: CavePassage[] = [];

  if (plan.primaryAnchor.valid) {
    // Link East (+X) region
    const eastPlan = getBaseRegionPlan(rx + 1, rz);
    if (eastPlan.primaryAnchor.valid && regionHash(rx, rz, 701) > 0.28) {
      links.push(
        createAnchorLinkPassage(
          plan.primaryAnchor,
          eastPlan.primaryAnchor,
          rx,
          rz,
          710
        )
      );
    }
    // Link South (+Z) region
    const southPlan = getBaseRegionPlan(rx, rz + 1);
    if (southPlan.primaryAnchor.valid && regionHash(rx, rz, 702) > 0.28) {
      links.push(
        createAnchorLinkPassage(
          plan.primaryAnchor,
          southPlan.primaryAnchor,
          rx,
          rz,
          720
        )
      );
    }
  }

  if (plan.deepAnchor.valid) {
    const diagPlan = getBaseRegionPlan(rx + 1, rz + 1);
    if (diagPlan.deepAnchor.valid && regionHash(rx, rz, 703) > 0.52) {
      links.push(
        createAnchorLinkPassage(
          plan.deepAnchor,
          diagPlan.deepAnchor,
          rx,
          rz,
          730
        )
      );
    }
  }

  if (crossRegionPassageCache.size >= 96) {
    const oldestKey = crossRegionPassageCache.keys().next().value;
    if (oldestKey !== undefined) crossRegionPassageCache.delete(oldestKey);
  }
  crossRegionPassageCache.set(key, links);
  return links;
}

function createAnchorLinkPassage(
  a: { x: number; y: number; z: number; waterY: number },
  b: { x: number; y: number; z: number; waterY: number },
  rx: number,
  rz: number,
  salt: number
): CavePassage {
  const h1 = regionHash(rx, rz, salt);
  const h2 = regionHash(rx, rz, salt + 1);
  const rHoriz = 2.6 + h1 * 1.8;
  const rVert = 2.3 + h2 * 1.5;
  const sinuosityAmp = 4.0 + h1 * 4.5;
  const pad = rHoriz + sinuosityAmp + 4;
  const vPad = rVert + 4;
  const waterLevelY = Math.max(a.waterY, b.waterY);

  return {
    ax: a.x,
    ay: a.y,
    az: a.z,
    bx: b.x,
    by: b.y,
    bz: b.z,
    rHorizA: rHoriz,
    rVertA: rVert,
    rHorizB: rHoriz,
    rVertB: rVert,
    sinuosityAmp,
    sinuosityFreq: 0.065,
    phase: h2 * 6.283,
    hasPinchBlockage: h1 > 0.82,
    pinchT: 0.5,
    isVerticalShaft: false,
    waterLevelY,
    minRoofThickness: 9,
    minX: Math.min(a.x, b.x) - pad,
    maxX: Math.max(a.x, b.x) + pad,
    minY: Math.min(a.y, b.y) - vPad,
    maxY: Math.max(a.y, b.y) + vPad,
    minZ: Math.min(a.z, b.z) - pad,
    maxZ: Math.max(a.z, b.z) + pad,
  };
}

// ============================================================================
// LEVEL 2 — VOLUMETRIC EVALUATION & LITHOLOGICAL MATERIAL ASSIGNMENT
// ============================================================================

export interface ColumnSubterraneanProfile {
  hasCaves: boolean;
  minCaveY: number;
  maxCaveY: number;
  province: GeologicalProvinceType;
  chambers: CaveChamber[];
  passages: CavePassage[];
  passageLocalMinY?: number[];
  passageLocalMaxY?: number[];
  fissures: CaveFissure[];
  entrances: CaveEntrance[];
}

const EMPTY_CHAMBERS: CaveChamber[] = [];
const EMPTY_PASSAGES: CavePassage[] = [];
const EMPTY_FISSURES: CaveFissure[] = [];
const EMPTY_ENTRANCES: CaveEntrance[] = [];

const EMPTY_CAVE_PROFILE: ColumnSubterraneanProfile = {
  hasCaves: false,
  minCaveY: Infinity,
  maxCaveY: -Infinity,
  province: 'SEDIMENTARY_STRATA',
  chambers: EMPTY_CHAMBERS,
  passages: EMPTY_PASSAGES,
  fissures: EMPTY_FISSURES,
  entrances: EMPTY_ENTRANCES,
};

/**
 * Builds a pre-filtered 2D column profile for (wx, wz) given the overlapping
 * regional primitives. Used both for fast chunk column culling and single-point queries.
 * Zero heap allocations when the column intersects no cave primitives.
 */
export function buildColumnSubterraneanProfileInto(
  wx: number,
  wz: number,
  surfaceY: number,
  provinceOrGeo: GeologicalProvinceType | GlobalGeography,
  allChambers: CaveChamber[],
  allPassages: CavePassage[],
  allFissures: CaveFissure[],
  allEntrances: CaveEntrance[],
  out: ColumnSubterraneanProfile
): boolean {
  out.chambers.length = 0;
  out.passages.length = 0;
  if (out.passageLocalMinY) out.passageLocalMinY.length = 0;
  else out.passageLocalMinY = [];
  if (out.passageLocalMaxY) out.passageLocalMaxY.length = 0;
  else out.passageLocalMaxY = [];
  out.fissures.length = 0;
  out.entrances.length = 0;

  if (
    allChambers.length === 0 &&
    allPassages.length === 0 &&
    allFissures.length === 0 &&
    allEntrances.length === 0
  ) {
    out.hasCaves = false;
    out.minCaveY = Infinity;
    out.maxCaveY = -Infinity;
    return false;
  }

  let minCaveY = Infinity;
  let maxCaveY = -Infinity;
  let count = 0;

  for (let i = 0; i < allChambers.length; i++) {
    const c = allChambers[i];
    if (wx >= c.minX && wx <= c.maxX && wz >= c.minZ && wz <= c.maxZ) {
      const safeMaxY = Math.min(c.maxY, surfaceY - c.minRoofThickness + 2);
      if (c.minY < safeMaxY) {
        const dx = wx - c.cx;
        const dz = wz - c.cz;
        const lx = dx * c.cosA + dz * c.sinA;
        const lz = -dx * c.sinA + dz * c.cosA;
        const rxPad = c.rx + 5.0;
        const rzPad = c.rz + 5.0;
        if ((lx * lx) / (rxPad * rxPad) + (lz * lz) / (rzPad * rzPad) <= 1.0) {
          out.chambers.push(c);
          count++;
          if (c.minY < minCaveY) minCaveY = c.minY;
          if (safeMaxY > maxCaveY) maxCaveY = safeMaxY;
        }
      }
    }
  }

  for (let i = 0; i < allPassages.length; i++) {
    const p = allPassages[i];
    if (wx >= p.minX && wx <= p.maxX && wz >= p.minZ && wz <= p.maxZ) {
      const safeMaxY = Math.min(p.maxY, surfaceY - p.minRoofThickness + 2);
      if (p.minY < safeMaxY) {
        const abx = p.bx - p.ax;
        const abz = p.bz - p.az;
        const hLenSq = abx * abx + abz * abz;
        const maxRHoriz = Math.max(p.rHorizA, p.rHorizB) + p.sinuosityAmp + 5.5;
        let tHoriz = 0.5;
        let hDistSq = 0;
        if (hLenSq > 1.0) {
          tHoriz = Math.max(0, Math.min(1, ((wx - p.ax) * abx + (wz - p.az) * abz) / hLenSq));
          const projX = p.ax + abx * tHoriz;
          const projZ = p.az + abz * tHoriz;
          const dx = wx - projX;
          const dz = wz - projZ;
          hDistSq = dx * dx + dz * dz;
        } else {
          const dx = wx - p.ax;
          const dz = wz - p.az;
          hDistSq = dx * dx + dz * dz;
        }

        if (hDistSq <= maxRHoriz * maxRHoriz) {
          if (hLenSq <= 25.0) {
            out.passages.push(p);
            out.passageLocalMinY!.push(p.minY);
            out.passageLocalMaxY!.push(safeMaxY);
            count++;
            if (p.minY < minCaveY) minCaveY = p.minY;
            if (safeMaxY > maxCaveY) maxCaveY = safeMaxY;
          } else {
            const tRaw = ((wx - p.ax) * abx + (wz - p.az) * abz) / hLenSq;
            const hSlack = (maxRHoriz + 1.5) / Math.sqrt(hLenSq);
            const tMin = Math.max(0, tRaw - hSlack);
            const tMax = Math.min(1, tRaw + hSlack);
            const yAtTMin = p.ay + (p.by - p.ay) * tMin;
            const yAtTMax = p.ay + (p.by - p.ay) * tMax;
            const vMargin = Math.max(p.rVertA, p.rVertB) * 1.25 + 6.5;
            const localMinY = Math.max(p.minY, Math.min(yAtTMin, yAtTMax) - vMargin);
            const localMaxY = Math.min(safeMaxY, Math.max(yAtTMin, yAtTMax) + vMargin);
            if (localMinY < localMaxY) {
              out.passages.push(p);
              out.passageLocalMinY!.push(localMinY);
              out.passageLocalMaxY!.push(localMaxY);
              count++;
              if (localMinY < minCaveY) minCaveY = localMinY;
              if (localMaxY > maxCaveY) maxCaveY = localMaxY;
            }
          }
        }
      }
    }
  }

  for (let i = 0; i < allFissures.length; i++) {
    const f = allFissures[i];
    if (wx >= f.minX && wx <= f.maxX && wz >= f.minZ && wz <= f.maxZ) {
      const safeMaxY = Math.min(f.maxY, surfaceY - f.minRoofThickness + 2);
      if (f.minY < safeMaxY) {
        const dx = wx - f.cx;
        const dz = wz - f.cz;
        const along = Math.abs(dx * f.cosA + dz * f.sinA);
        const across = Math.abs(-dx * f.sinA + dz * f.cosA);
        const maxAcross = f.halfWidth + Math.abs(f.dipTilt * f.halfHeight) + 5.5;
        if (along <= f.halfLength + 5.0 && across <= maxAcross) {
          out.fissures.push(f);
          count++;
          if (f.minY < minCaveY) minCaveY = f.minY;
          if (safeMaxY > maxCaveY) maxCaveY = safeMaxY;
        }
      }
    }
  }

  for (let i = 0; i < allEntrances.length; i++) {
    const e = allEntrances[i];
    if (wx >= e.minX && wx <= e.maxX && wz >= e.minZ && wz <= e.maxZ) {
      const abx = e.tx - e.sx;
      const abz = e.tz - e.sz;
      const hLenSq = abx * abx + abz * abz;
      const maxR = Math.max(e.mouthRadiusX, e.throatRadius) + 7.5;
      let tHoriz = 0.5;
      let hDistSq = 0;
      if (hLenSq > 1.0) {
        tHoriz = Math.max(0, Math.min(1, ((wx - e.sx) * abx + (wz - e.sz) * abz) / hLenSq));
        const projX = e.sx + abx * tHoriz;
        const projZ = e.sz + abz * tHoriz;
        const dx = wx - projX;
        const dz = wz - projZ;
        hDistSq = dx * dx + dz * dz;
      } else {
        const dx = wx - e.sx;
        const dz = wz - e.sz;
        hDistSq = dx * dx + dz * dz;
      }
      if (hDistSq <= maxR * maxR) {
        out.entrances.push(e);
        count++;
        if (e.minY < minCaveY) minCaveY = e.minY;
        if (surfaceY + 2 > maxCaveY) maxCaveY = surfaceY + 2;
      }
    }
  }

  if (count === 0 || minCaveY >= maxCaveY) {
    out.hasCaves = false;
    out.minCaveY = Infinity;
    out.maxCaveY = -Infinity;
    out.chambers.length = 0;
    out.passages.length = 0;
    out.fissures.length = 0;
    out.entrances.length = 0;
    return false;
  }

  out.hasCaves = true;
  out.minCaveY = Math.max(BEDROCK_LEVEL_Y + 4, Math.floor(minCaveY));
  out.maxCaveY = Math.ceil(maxCaveY);
  out.province =
    typeof provinceOrGeo === 'string'
      ? provinceOrGeo
      : getGeologicalProvinceAt(wx, wz, provinceOrGeo);
  return true;
}

export function buildColumnSubterraneanProfile(
  wx: number,
  wz: number,
  surfaceY: number,
  provinceOrGeo: GeologicalProvinceType | GlobalGeography,
  allChambers: CaveChamber[],
  allPassages: CavePassage[],
  allFissures: CaveFissure[],
  allEntrances: CaveEntrance[]
): ColumnSubterraneanProfile {
  if (
    allChambers.length === 0 &&
    allPassages.length === 0 &&
    allFissures.length === 0 &&
    allEntrances.length === 0
  ) {
    return EMPTY_CAVE_PROFILE;
  }

  const out: ColumnSubterraneanProfile = {
    hasCaves: false,
    minCaveY: Infinity,
    maxCaveY: -Infinity,
    province: 'SEDIMENTARY_STRATA',
    chambers: [],
    passages: [],
    fissures: [],
    entrances: [],
  };

  if (
    !buildColumnSubterraneanProfileInto(
      wx,
      wz,
      surfaceY,
      provinceOrGeo,
      allChambers,
      allPassages,
      allFissures,
      allEntrances,
      out
    )
  ) {
    return EMPTY_CAVE_PROFILE;
  }

  if (out.chambers.length === 0) out.chambers = EMPTY_CHAMBERS;
  if (out.passages.length === 0) out.passages = EMPTY_PASSAGES;
  if (out.fissures.length === 0) out.fissures = EMPTY_FISSURES;
  if (out.entrances.length === 0) out.entrances = EMPTY_ENTRANCES;
  return out;
}

/**
 * Collects all Level 1 geological primitives from the macro-regions overlapping
 * the world bounding box [minWx..maxWx, minWz..maxWz].
 */
export function collectRegionalPrimitivesForBox(
  minWx: number,
  maxWx: number,
  minWz: number,
  maxWz: number
): {
  chambers: CaveChamber[];
  passages: CavePassage[];
  fissures: CaveFissure[];
  entrances: CaveEntrance[];
} {
  const genConfig = getWorldGenerationConfig();
  if (genConfig.isFlatMode && !genConfig.superflatConfig.generateCaves) {
    return {
      chambers: EMPTY_CHAMBERS,
      passages: EMPTY_PASSAGES,
      fissures: EMPTY_FISSURES,
      entrances: EMPTY_ENTRANCES,
    };
  }

  const minRx = Math.floor((minWx - 48) / MACRO_REGION_SIZE);
  const maxRx = Math.floor((maxWx + 48) / MACRO_REGION_SIZE);
  const minRz = Math.floor((minWz - 48) / MACRO_REGION_SIZE);
  const maxRz = Math.floor((maxWz + 48) / MACRO_REGION_SIZE);

  const chambers: CaveChamber[] = [];
  const passages: CavePassage[] = [];
  const fissures: CaveFissure[] = [];
  const entrances: CaveEntrance[] = [];

  for (let rz = minRz; rz <= maxRz; rz++) {
    for (let rx = minRx; rx <= maxRx; rx++) {
      const plan = getBaseRegionPlan(rx, rz);

      for (let i = 0; i < plan.chambers.length; i++) {
        const c = plan.chambers[i];
        if (c.maxX >= minWx && c.minX <= maxWx && c.maxZ >= minWz && c.minZ <= maxWz) {
          chambers.push(c);
        }
      }
      for (let i = 0; i < plan.passages.length; i++) {
        const p = plan.passages[i];
        if (p.maxX >= minWx && p.minX <= maxWx && p.maxZ >= minWz && p.minZ <= maxWz) {
          passages.push(p);
        }
      }
      for (let i = 0; i < plan.fissures.length; i++) {
        const f = plan.fissures[i];
        if (f.maxX >= minWx && f.minX <= maxWx && f.maxZ >= minWz && f.minZ <= maxWz) {
          fissures.push(f);
        }
      }
      for (let i = 0; i < plan.entrances.length; i++) {
        const e = plan.entrances[i];
        if (e.maxX >= minWx && e.minX <= maxWx && e.maxZ >= minWz && e.minZ <= maxWz) {
          entrances.push(e);
        }
      }

      const crossLinks = getCrossRegionPassages(rx, rz);
      for (let i = 0; i < crossLinks.length; i++) {
        const p = crossLinks[i];
        if (p.maxX >= minWx && p.minX <= maxWx && p.maxZ >= minWz && p.minZ <= maxWz) {
          passages.push(p);
        }
      }
    }
  }

  return { chambers, passages, fissures, entrances };
}

/**
 * Evaluates a single voxel (wx, wy, wz) against the column's subterranean profile.
 *
 * Returns:
 * - `null` if the voxel is untouched by any subterranean cavity or wall lining
 * - `0` (`ID_AIR`) if carved into an open subterranean cavity
 * - `ID_WATER` / `ID_ICE` if carved into a flooded subterranean aquifer / river / lake
 * - A positive geological block ID (`ID_LIMESTONE`, `ID_SLATE`, `ID_MUD`, `ID_BRECCIA`, etc.)
 *   when the voxel forms the geological floor, terrace, pillar, or wall lining of a cave!
 */
export function evaluateSubterraneanVoxel(
  wx: number,
  wy: number,
  wz: number,
  surfaceY: number,
  temperature: number,
  humidity: number,
  profile: ColumnSubterraneanProfile,
  warpX: number,
  warpZ: number,
  roughness: number
): number | null {
  if (!profile.hasCaves || wy < profile.minCaveY || wy > profile.maxCaveY) {
    return null;
  }
  if (wy <= BEDROCK_LEVEL_Y + 3) {
    return null;
  }

  const chambers = profile.chambers;
  const passages = profile.passages;
  const pMins = profile.passageLocalMinY;
  const pMaxs = profile.passageLocalMaxY;
  const fissures = profile.fissures;
  const entrances = profile.entrances;
  const dyWarp = roughness * 1.25;
  const py = wy + dyWarp;

  let anyCover = false;
  for (let i = 0; i < chambers.length; i++) {
    const c = chambers[i];
    if (wy >= c.minY && wy <= c.maxY && wy <= surfaceY - c.minRoofThickness) {
      anyCover = true;
      break;
    }
  }
  if (!anyCover) {
    for (let i = 0; i < passages.length; i++) {
      const p = passages[i];
      const loY = pMins ? pMins[i] : p.minY;
      const hiY = pMaxs ? pMaxs[i] : p.maxY;
      if (wy >= loY && wy <= hiY && wy <= surfaceY - p.minRoofThickness) {
        anyCover = true;
        break;
      }
    }
  }
  if (!anyCover) {
    for (let i = 0; i < fissures.length; i++) {
      const f = fissures[i];
      if (
        wy >= f.minY &&
        wy <= f.maxY &&
        wy <= surfaceY - f.minRoofThickness &&
        Math.abs(py - f.cy) <= f.halfHeight
      ) {
        anyCover = true;
        break;
      }
    }
  }
  if (!anyCover) {
    for (let i = 0; i < entrances.length; i++) {
      const e = entrances[i];
      if (wy >= e.minY && wy <= e.maxY && !(surfaceY <= SEA_LEVEL_Y + 2 && wy > surfaceY - 5)) {
        anyCover = true;
        break;
      }
    }
  }
  if (!anyCover) {
    return null;
  }

  // Controlled 3D volumetric coordinate deformation (prevents perfect spheres or cylinders)
  const yPhase = wy * 0.11;
  const dxWarp = warpX + Math.sin(yPhase + wz * 0.05) * 1.35;
  const dzWarp = warpZ + Math.cos(yPhase + wx * 0.05) * 1.35;

  const px = wx + dxWarp;
  const pz = wz + dzWarp;

  let minSignedField = 10.0; // < 1.0 means inside cavity; [1.0 .. 1.28] means cave wall/floor/ceiling lining
  let activeWaterY = -Infinity;
  let isFloorZone = false;
  let isCeilingZone = false;
  let isFractureWall = false;

  // 1. Evaluate Chambers (with floor flattening, dome arches, terraces, and natural pillars)
  for (let i = 0; i < chambers.length; i++) {
    const c = chambers[i];
    if (wy < c.minY || wy > c.maxY) continue;
    // Enforce minimum roof thickness below surface
    if (wy > surfaceY - c.minRoofThickness) continue;

    const relX = px - c.cx;
    const relZ = pz - c.cz;
    const localX = relX * c.cosA + relZ * c.sinA;
    const localZ = -relX * c.sinA + relZ * c.cosA;
    let localY = py - c.cy;

    // Flatten floor and arch ceiling for natural walkable halls
    if (localY < 0) {
      localY /= 1.0 - c.floorFlatten * 0.42;
    } else {
      localY /= c.ceilingArch;
    }

    // Rock terraces: stepped horizontal shelves along chamber walls
    let terraceIndent = 0;
    if (c.hasTerraces && localY < c.ry * 0.25) {
      const stepPhase = Math.sin(wy * 0.65);
      if (stepPhase > 0.35) {
        terraceIndent = 0.14 * stepPhase;
      }
    }

    let dNorm =
      (localX * localX) / (c.rx * c.rx) +
      (localY * localY) / (c.ry * c.ry) +
      (localZ * localZ) / (c.rz * c.rz) +
      terraceIndent +
      roughness * 0.16;

    // Natural rock columns / pillars inside large chambers (Section 3)
    if (c.hasPillars && dNorm < 0.82) {
      const pVal = cavePillarNoise.noise2D(wx * 0.085, wz * 0.085);
      // Pillar forms near high peaks of pillar noise, wider at base and ceiling
      const vertT = Math.abs(py - c.cy) / c.ry;
      const pillarFlare = 0.62 - vertT * 0.14;
      if (pVal > pillarFlare) {
        // Solid rock column supporting the cavern roof
        dNorm = 1.08;
      }
    }

    if (dNorm < minSignedField) {
      minSignedField = dNorm;
      if (c.waterLevelY > activeWaterY) activeWaterY = c.waterLevelY;
      if (localY < -c.ry * 0.42) isFloorZone = true;
      if (localY > c.ry * 0.48) isCeilingZone = true;
    }
  }

  // 2. Evaluate Connecting Passages & Vertical Shafts
  for (let i = 0; i < passages.length; i++) {
    const p = passages[i];
    const loY = pMins ? pMins[i] : p.minY;
    const hiY = pMaxs ? pMaxs[i] : p.maxY;
    if (wy < loY || wy > hiY) continue;
    if (wy > surfaceY - p.minRoofThickness) continue;

    const abx = p.bx - p.ax;
    const aby = p.by - p.ay;
    const abz = p.bz - p.az;
    const lenSq = abx * abx + aby * aby + abz * abz;
    if (lenSq < 1e-4) continue;

    let t = ((wx - p.ax) * abx + (wy - p.ay) * aby + (wz - p.az) * abz) / lenSq;
    if (t < -0.05 || t > 1.05) continue;
    t = Math.max(0, Math.min(1, t));

    const maxRV = Math.max(p.rVertA, p.rVertB) * 1.2 + (p.isVerticalShaft ? 0.2 : 1.85);
    if (Math.abs(py - (p.ay + aby * t)) > maxRV) continue;
    const maxRH = Math.max(p.rHorizA, p.rHorizB) * 1.2 + p.sinuosityAmp + 0.25;
    if (Math.abs(px - (p.ax + abx * t)) > maxRH || Math.abs(pz - (p.az + abz * t)) > maxRH) continue;

    // Sinuous lateral & vertical displacement along passage parameter t
    const sinWave = Math.sin(t * Math.PI) * Math.sin(t * 12.0 * p.sinuosityFreq + p.phase);
    const cosWave = Math.sin(t * Math.PI) * Math.cos(t * 9.0 * p.sinuosityFreq + p.phase);

    // Perpendicular horizontal unit vector
    const hLen = Math.hypot(abx, abz) || 1;
    const perpX = -abz / hLen;
    const perpZ = abx / hLen;

    const centerPx = p.ax + abx * t + perpX * sinWave * p.sinuosityAmp;
    const centerPy = p.ay + aby * t + (p.isVerticalShaft ? 0 : cosWave * 1.8);
    const centerPz = p.az + abz * t + perpZ * sinWave * p.sinuosityAmp;

    let rH = p.rHorizA + (p.rHorizB - p.rHorizA) * t;
    let rV = p.rVertA + (p.rVertB - p.rVertA) * t;

    // Partial rock blockage / narrowing along passage (Section 5)
    if (p.hasPinchBlockage) {
      const dt = Math.abs(t - p.pinchT);
      if (dt < 0.14) {
        const pinch = 0.52 + (dt / 0.14) * 0.48;
        rH *= pinch;
        rV *= pinch;
      }
    }

    const dx = px - centerPx;
    let dy = py - centerPy;
    const dz = pz - centerPz;

    // Flatten gallery floor for natural traversal
    if (!p.isVerticalShaft && dy < 0) {
      dy *= 1.38;
    }

    const dNorm = (dx * dx + dz * dz) / (rH * rH) + (dy * dy) / (rV * rV) + roughness * 0.18;
    if (dNorm < minSignedField) {
      minSignedField = dNorm;
      if (p.waterLevelY > activeWaterY) activeWaterY = p.waterLevelY;
      if (dy < -rV * 0.45) isFloorZone = true;
      if (dy > rV * 0.5) isCeilingZone = true;
    }
  }

  // 3. Evaluate Geological Fissures / Tectonic Faults
  for (let i = 0; i < fissures.length; i++) {
    const f = fissures[i];
    if (wy < f.minY || wy > f.maxY) continue;
    if (wy > surfaceY - f.minRoofThickness) continue;

    const relY = py - f.cy;
    if (Math.abs(relY) > f.halfHeight) continue;

    // Tilted fault plane shift with altitude
    const relX = px - (f.cx + relY * f.dipTilt * -f.sinA);
    const relZ = pz - (f.cz + relY * f.dipTilt * f.cosA);

    const along = relX * f.cosA + relZ * f.sinA;
    const across = -relX * f.sinA + relZ * f.cosA;

    const normAlong = Math.abs(along) / f.halfLength;
    if (normAlong > 1.05) continue;

    // Taper width at ends and top/bottom of fissure
    const endTaper = Math.max(0.25, 1.0 - normAlong * normAlong);
    const vertTaper = Math.max(0.35, 1.0 - Math.pow(relY / f.halfHeight, 2) * 0.65);
    const effHalfWidth = f.halfWidth * endTaper * vertTaper;

    const dNorm = Math.abs(across) / Math.max(0.6, effHalfWidth) + roughness * 0.15;
    if (dNorm < minSignedField) {
      minSignedField = dNorm;
      isFractureWall = true;
      if (f.waterLevelY > activeWaterY) activeWaterY = f.waterLevelY;
      if (relY < -f.halfHeight * 0.65) isFloorZone = true;
    }
  }

  // 4. Evaluate Controlled Natural Surface Entrances (Section 8)
  for (let i = 0; i < entrances.length; i++) {
    const e = entrances[i];
    if (wy < e.minY || wy > e.maxY) continue;
    // Never allow entrance tunnels to breach submerged riverbeds, lake floors, or coastlines
    if (surfaceY <= SEA_LEVEL_Y + 2 && wy > surfaceY - 5) continue;

    const abx = e.tx - e.sx;
    const aby = e.ty - e.sy;
    const abz = e.tz - e.sz;
    const lenSq = abx * abx + aby * aby + abz * abz;
    if (lenSq < 1e-4) continue;

    let t = ((wx - e.sx) * abx + (wy - e.sy) * aby + (wz - e.sz) * abz) / lenSq;
    if (t < -0.08 || t > 1.05) continue;
    t = Math.max(0, Math.min(1, t));

    let rH = e.mouthRadiusX * (1 - t) + e.throatRadius * t;
    let rV = e.mouthRadiusY * (1 - t) + e.throatRadius * t;
    if (Math.abs(py - (e.sy + aby * t)) > rV * 1.2) continue;
    if (Math.abs(px - (e.sx + abx * t)) > rH * 1.2 + 2.6 || Math.abs(pz - (e.sz + abz * t)) > rH * 1.2 + 2.6) continue;

    // Slight natural curve on entrance tunnel
    const curve = Math.sin(t * Math.PI) * 2.5;
    const hLen = Math.hypot(abx, abz) || 1;
    const perpX = -abz / hLen;
    const perpZ = abx / hLen;

    const cx = e.sx + abx * t + perpX * curve;
    const cy = e.sy + aby * t;
    const cz = e.sz + abz * t + perpZ * curve;

    if (e.isPartiallyBlocked && t > 0.15 && t < 0.45) {
      rH *= 0.68;
      rV *= 0.68;
    }

    const dx = px - cx;
    let dy = py - cy;
    const dz = pz - cz;
    if (dy < 0) dy *= 1.35;

    const dNorm = (dx * dx + dz * dz) / (rH * rH) + (dy * dy) / (rV * rV) + roughness * 0.14;
    if (dNorm < minSignedField) {
      minSignedField = dNorm;
      if (e.waterLevelY > activeWaterY) activeWaterY = e.waterLevelY;
      if (dy < -rV * 0.45) isFloorZone = true;
    }
  }

  // 5. Materialize Cavity (Air or Subterranean Hydrography)
  if (minSignedField < 1.0) {
    // Check if flooded by subterranean water table, underground river, or coastal/river connection
    if (wy <= activeWaterY) {
      if (wy === activeWaterY && temperature <= 0.24) {
        return ID_ICE;
      }
      return ID_WATER;
    }
    return ID_AIR;
  }

  // 6. Materialize Subterranean Geological Lining & Exposed Ore Veins (Walls, Floors, Ceilings - Section 6)
  if (minSignedField <= 1.34 && wy < surfaceY - 2) {
    return selectCaveBoundaryMaterial(
      wx,
      wy,
      wz,
      surfaceY,
      temperature,
      humidity,
      profile.province,
      activeWaterY,
      isFloorZone,
      isCeilingZone,
      isFractureWall,
      roughness
    );
  }

  return null;
}

/**
 * Deterministic 3D subterranean ore vein generator for cave walls, ceilings, pillars, and rocky floors.
 * Depth hierarchy (relative depth below local surface `relDepth = surfaceY - wy`):
 * - Iron Ore (Minério de Ferro): Moderately deep layers (relDepth 26..150, peak 28..95) — most common.
 * - Silver Ore (Minério de Prata): Deeper intermediate/deep layers (relDepth 58..195, peak 62..145) — deeper than Iron, shallower than Gold & Diamond.
 * - Gold Ore (Minério de Ouro) & Diamond Ore (Minério de Diamante): Deepest cave layers (relDepth >= 92, reachable in deep caverns & abyssal vaults) — relatively rare yet reliably discoverable.
 */
function evaluateSubterraneanOreVein(
  wx: number,
  wy: number,
  wz: number,
  relDepth: number,
  roughness: number,
  kf: KingdomFieldSample
): number | null {
  if (relDepth < 26 || wy <= BEDROCK_LEVEL_Y + 4) {
    return null;
  }

  // Organic 3D coordinate warp using precomputed column roughness so veins form natural geological lodes
  const wxW = wx + roughness * 1.15;
  const wyW = wy + roughness * 0.75;
  const wzW = wz - roughness * 1.15;

  const cellX = Math.floor(wxW / 6);
  const cellY = Math.floor(wyW / 5);
  const cellZ = Math.floor(wzW / 6);

  const seed = getActiveDetailSeed();
  let h =
    Math.imul(cellX, 374761393) ^
    Math.imul(cellY, 668265263) ^
    Math.imul(cellZ, 2147483647) ^
    Math.imul(seed ^ 0x5f3759df, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  const u = (h ^ (h >>> 16)) >>> 0;

  const hType = (u & 0x3ff) * 0.0009765625; // / 1024.0

  // Continuous regional mineral abundance multipliers
  const goldScale = Math.max(0.70, Math.min(2.25, kf.goldMult));
  const ironSilverScale = Math.max(0.75, Math.min(1.75, kf.ironSilverMult));
  const gemScale = Math.max(0.65, Math.min(2.40, kf.gemstoneMult));

  let oreId = 0;
  let maxDistSq = 0;

  if (relDepth >= 92) {
    // Deepest cave tier: Gold, Diamond, Regional Gemstones (Emerald/Lapis/Amethyst in gem belts), Silver, deep Iron
    const pDiamond = Math.min(0.19, 0.085 * gemScale);
    const gemBonusSpan = gemScale > 1.05 ? Math.min(0.11, (gemScale - 1.0) * 0.08) : 0.02;
    const pGem = pDiamond + gemBonusSpan;
    const pGold = pGem + Math.min(0.24, 0.115 * goldScale);
    const pSilver = pGold + Math.min(0.18, 0.135 * ironSilverScale);
    const pIron = pSilver + Math.min(0.15, 0.11 * ironSilverScale);

    if (hType < pDiamond) {
      oreId = ID_DIAMOND_ORE;
      maxDistSq = 3.55;
    } else if (hType < pGem) {
      const gemRoll = (hType - pDiamond) / Math.max(1e-5, gemBonusSpan);
      if (gemRoll < 0.42 && ID_EMERALD_ORE > 0) {
        oreId = ID_EMERALD_ORE;
      } else if (gemRoll < 0.78 && ID_LAPIS_ORE > 0) {
        oreId = ID_LAPIS_ORE;
      } else if (ID_AMETHYST_BLOCK > 0) {
        oreId = ID_AMETHYST_BLOCK;
      } else {
        oreId = ID_DIAMOND_ORE;
      }
      maxDistSq = 3.45;
    } else if (hType < pGold) {
      oreId = ID_GOLD_ORE;
      maxDistSq = 3.85 + (goldScale > 1.4 ? 0.35 : 0);
    } else if (relDepth <= 195 && hType < pSilver) {
      oreId = ID_SILVER_ORE;
      maxDistSq = 4.05;
    } else if (relDepth <= 150 && hType < pIron) {
      oreId = ID_IRON_ORE;
      maxDistSq = 4.15;
    } else {
      return null;
    }
  } else if (relDepth >= 58) {
    // Intermediate cave tier: Silver & Iron, plus shallow Gold lodes in gold-rich provinces (Eisenwald / Valdeoro)
    const shallowGoldSpan = relDepth >= 68 && goldScale > 1.3 ? Math.min(0.085, (goldScale - 1.25) * 0.09) : 0;
    const pSilver = shallowGoldSpan + Math.min(0.28, 0.21 * ironSilverScale);
    const pIron = pSilver + Math.min(0.32, 0.24 * ironSilverScale);

    if (hType < shallowGoldSpan) {
      oreId = ID_GOLD_ORE;
      maxDistSq = 3.65;
    } else if (hType < pSilver) {
      oreId = ID_SILVER_ORE;
      maxDistSq = 4.15;
    } else if (hType < pIron) {
      oreId = ID_IRON_ORE;
      maxDistSq = 4.45;
    } else {
      return null;
    }
  } else {
    // Moderately deep cave tier (relDepth 26..57): Iron Ore, enriched in Zlatogor / Fjellheim / Eisenwald
    const pIron = Math.min(0.48, 0.32 * ironSilverScale);
    if (hType < pIron) {
      oreId = ID_IRON_ORE;
      maxDistSq = 4.60;
    } else {
      return null;
    }
  }

  const hX = ((u >>> 10) & 0x7f) * 0.0078740157;
  const hY = ((u >>> 17) & 0x7f) * 0.0078740157;
  const hZ = ((u >>> 24) & 0xff) * 0.0039215686;

  const dx = wxW - (cellX * 6 + 1.35 + hX * 3.3);
  const dy = (wyW - (cellY * 5 + 1.10 + hY * 2.8)) * 1.12;
  const dz = wzW - (cellZ * 6 + 1.35 + hZ * 3.3);

  if (dx * dx + dy * dy + dz * dz <= maxDistSq) {
    return oreId;
  }
  return null;
}

/**
 * Selects realistic geological block IDs for cave floors, ceilings, and walls
 * according to relative depth, regional geological province, moisture, and temperature.
 */
function selectCaveBoundaryMaterial(
  wx: number,
  wy: number,
  wz: number,
  surfaceY: number,
  temperature: number,
  humidity: number,
  province: GeologicalProvinceType,
  waterLevelY: number,
  isFloorZone: boolean,
  isCeilingZone: boolean,
  isFractureWall: boolean,
  roughness: number
): number {
  const relDepth = surfaceY - wy;

  // 1. Frozen / Permafrost subterranean regions
  if (temperature <= 0.22 && relDepth < 55) {
    if (isCeilingZone && roughness > 0.35) return ID_ICE;
    return relDepth < 25 ? ID_PERMAFROST : ID_SLATE;
  }

  // 2. Near subterranean water bodies (underground rivers, flooded basins, humid karst)
  if (waterLevelY > -1000 && Math.abs(wy - waterLevelY) <= 3) {
    if (isFloorZone) {
      if (roughness > 0.25) return ID_RIVER_GRAVEL;
      if (roughness < -0.20) return ID_CLAY;
      return humidity > 0.55 ? ID_MUD : ID_WET_SAND;
    }
    if (humidity > 0.62 && roughness > 0.3) {
      return ID_MOSSY_STONE;
    }
    return ID_RIVER_STONE;
  }

  // 3. Superficial Subsoil Zone (roots, rocky soil, organic/humid transitions)
  if (relDepth < 20) {
    if (isCeilingZone && roughness > 0.28) {
      return ID_EXPOSED_ROOTS;
    }
    if (isFloorZone) {
      if (humidity > 0.68 && roughness > 0.2) return ID_MOSS_BLOCK;
      return roughness > 0.0 ? ID_ROCKY_SOIL : ID_COARSE_DIRT;
    }
    return ID_ROCKY_SOIL;
  }

  // 3.5 Precious Subterranean Mineral Veins (Iron, Silver, Gold, Diamond & Gemstones exposed in cave walls, ceilings & floors)
  if (relDepth >= 26 && wy > BEDROCK_LEVEL_Y + 4) {
    const kf = sampleKingdomFieldAt(wx, wz);
    const oreVeinId = evaluateSubterraneanOreVein(wx, wy, wz, relDepth, roughness, kf);
    if (oreVeinId !== null) {
      return oreVeinId;
    }
  }

  // 4. Tectonic Fracture & Fault Walls (breccia, scree, talus, loose rock)
  if (isFractureWall) {
    if (isFloorZone) {
      return roughness > 0.15 ? ID_SCREE : ID_TALUS;
    }
    return roughness > 0.2 ? ID_BRECCIA : ID_SLATE;
  }

  // 5. Deep & Abyssal Zones (relDepth > 140 or wy < -180)
  if (relDepth > 150 || wy < -180) {
    if (wy < -240) {
      if (roughness > 0.42) return ID_OBSIDIAN_NATURAL;
      return roughness > -0.15 ? ID_DEEPSLATE : ID_BASALT;
    }
    if (isFloorZone && roughness > 0.3) return ID_SCREE;
    return roughness > 0.1 ? ID_DEEPSLATE : ID_TUFF;
  }

  // 6. Regional Geological Province Differentiation
  switch (province) {
    case 'KARST_LIMESTONE': {
      if (isFloorZone) {
        if (humidity > 0.6 && roughness > 0.25) return ID_CLAY;
        if (roughness < -0.25) return ID_ALLUVIAL_SEDIMENT;
        return ID_LIMESTONE;
      }
      if (roughness > 0.38) return ID_MARBLE;
      if (roughness < -0.38) return ID_CHALK;
      return ID_LIMESTONE;
    }

    case 'SEDIMENTARY_STRATA': {
      const band = Math.sin(wy * 0.45 + roughness * 2.0);
      if (isFloorZone) {
        return roughness > 0.2 ? ID_SEDIMENT : ID_SAND;
      }
      if (band > 0.45) return ID_CONGLOMERATE;
      if (band < -0.35) return ID_SHALE;
      return temperature > 0.62 ? (roughness > 0.2 ? ID_TERRACOTTA : ID_RED_SANDSTONE) : ID_SANDSTONE;
    }

    case 'METAMORPHIC_BELT': {
      if (isFloorZone && roughness > 0.22) return ID_TALUS;
      if (roughness > 0.35) return ID_QUARTZITE;
      if (roughness < -0.25) return ID_GNEISS;
      return wy % 7 === 0 ? ID_SCHIST : ID_SLATE;
    }

    case 'PLUTONIC_MASSIVE': {
      if (isFloorZone && roughness > 0.3) return ID_GRAVEL;
      if (roughness > 0.25) return ID_GRANITE;
      if (roughness < -0.25) return ID_DIORITE;
      return ID_ANDESITE;
    }

    case 'VOLCANIC_ABYSSAL':
    default: {
      if (isFloorZone && roughness > 0.25) return ID_SCREE;
      if (roughness > 0.25) return ID_BASALT;
      if (roughness < -0.25) return ID_RHYOLITE;
      return ID_VOLCANIC_ROCK;
    }
  }
}

/**
 * Evaluates subterranean coordinate warping and roughness once per 2D column (wx, wz).
 */
export function sampleColumnCaveNoiseInto(
  wx: number,
  wz: number,
  out: { warpX: number; warpZ: number; roughness: number }
): { warpX: number; warpZ: number; roughness: number } {
  out.warpX = caveWarpNoiseX.noise2D(wx * 0.035, wz * 0.035) * 2.8;
  out.warpZ = caveWarpNoiseZ.noise2D(wx * 0.035, wz * 0.035) * 2.8;
  out.roughness = caveRoughnessNoise.noise2D(wx * 0.09, wz * 0.09);
  return out;
}

export function sampleColumnCaveNoise(wx: number, wz: number): {
  warpX: number;
  warpZ: number;
  roughness: number;
} {
  return sampleColumnCaveNoiseInto(wx, wz, { warpX: 0, warpZ: 0, roughness: 0 });
}

/**
 * Single-point subterranean query used by `getProceduralBlock(x, y, z)` for
 * player physics collision, raycasting, mining, and water simulation.
 * Guaranteed 100% consistent with chunk worker generation.
 */
export function evaluateCaveAtPoint(
  wx: number,
  wy: number,
  wz: number,
  surfaceY: number,
  temperature: number,
  humidity: number,
  geo: GlobalGeography
): number | null {
  const genConfig = getWorldGenerationConfig();
  if (genConfig.isFlatMode && !genConfig.superflatConfig.generateCaves) {
    return null;
  }
  if (wy > surfaceY + 1 || wy <= BEDROCK_LEVEL_Y + 3) {
    return null;
  }

  const colKey = ((wx & 0xffff) << 16) | (wz & 0xffff);
  let cachedCol = pointColumnCaveCache.get(colKey);
  if (cachedCol === undefined) {
    // When querying within the top 6 blocks of the surface (wy > surfaceY - 7),
    // chambers (minRoofThickness >= 10), passages (minRoofThickness >= 8), and
    // fissures (minRoofThickness >= 7) are 100% excluded by roof thickness rules.
    // Only natural surface entrances can ever reach wy > surfaceY - 7.
    if (wy > surfaceY - 7) {
      if (surfaceY <= SEA_LEVEL_Y + 2 && wy > surfaceY - 5) {
        return null;
      }
      const minRx = Math.floor((wx - 8) / MACRO_REGION_SIZE);
      const maxRx = Math.floor((wx + 8) / MACRO_REGION_SIZE);
      const minRz = Math.floor((wz - 8) / MACRO_REGION_SIZE);
      const maxRz = Math.floor((wz + 8) / MACRO_REGION_SIZE);
      let hitsEntranceBBox = false;
      for (let rz = minRz; rz <= maxRz && !hitsEntranceBBox; rz++) {
        for (let rx = minRx; rx <= maxRx; rx++) {
          const plan = getBaseRegionPlan(rx, rz);
          for (let i = 0; i < plan.entrances.length; i++) {
            const e = plan.entrances[i];
            if (
              wx >= e.minX &&
              wx <= e.maxX &&
              wz >= e.minZ &&
              wz <= e.maxZ &&
              wy >= e.minY &&
              wy <= e.maxY
            ) {
              hitsEntranceBBox = true;
              break;
            }
          }
        }
      }
      if (!hitsEntranceBBox) {
        return null;
      }
    }

    if (pointColumnCaveCache.size > 2048) {
      pointColumnCaveCache.clear();
    }
    const { chambers, passages, fissures, entrances } = collectRegionalPrimitivesForBox(wx, wx, wz, wz);
    const profile = buildColumnSubterraneanProfile(
      wx,
      wz,
      surfaceY,
      geo,
      chambers,
      passages,
      fissures,
      entrances
    );
    if (!profile.hasCaves) {
      cachedCol = { profile, warpX: 0, warpZ: 0, roughness: 0 };
    } else {
      const cn = sampleColumnCaveNoise(wx, wz);
      cachedCol = { profile, warpX: cn.warpX, warpZ: cn.warpZ, roughness: cn.roughness };
    }
    pointColumnCaveCache.set(colKey, cachedCol);
  }

  const profile = cachedCol.profile;
  if (!profile.hasCaves || wy < profile.minCaveY || wy > profile.maxCaveY) {
    return null;
  }

  return evaluateSubterraneanVoxel(
    wx,
    wy,
    wz,
    surfaceY,
    temperature,
    humidity,
    profile,
    cachedCol.warpX,
    cachedCol.warpZ,
    cachedCol.roughness
  );
}
