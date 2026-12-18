import { FastNoise2D } from './noise';
import { getBlockId } from './BlockRegistry';
import { registerSeedChangeListener, deriveSeed, getActiveDetailSeed } from './seed';
import { sampleKingdomFieldAt } from './OverworldKingdoms';

const geologyPlutonNoise = new FastNoise2D(2001);
const deepslateNoise = new FastNoise2D(2002);
const strataNoise = new FastNoise2D(2003);
const metamorphicNoise = new FastNoise2D(2004);

registerSeedChangeListener(() => {
  const detailSeed = getActiveDetailSeed();
  geologyPlutonNoise.reseed(deriveSeed(detailSeed, 40));
  deepslateNoise.reseed(deriveSeed(detailSeed, 41));
  strataNoise.reseed(deriveSeed(detailSeed, 42));
  metamorphicNoise.reseed(deriveSeed(detailSeed, 43));
});

/**
 * Returns the geological rock identifier for a given 3D position (x, y, z).
 * Maintains continuous continental spatial coherence and regional geological provinces.
 */
export function getGeologicalRock(
  x: number,
  y: number,
  z: number,
  isArid: boolean = false,
  isRedArid: boolean = false
): string {
  // Bedrock floor (technical bottom margin)
  if (y <= -358) {
    return 'sc:bedrock';
  }

  // Deep crustal layers (below deep ocean floor down into bedrock transition)
  if (y <= -260) {
    const dNoise = deepslateNoise.noise2D(x * 0.02, z * 0.02);
    if (y < -295 || (y < -260 && dNoise > -0.2)) {
      return 'sc:deepslate';
    }
    return 'sc:tuff';
  }

  const kf = sampleKingdomFieldAt(x, z);
  const strata = Math.sin((y + strataNoise.noise2D(x * 0.015, z * 0.015) * 4) * 0.7);

  // Arid geological formations: Sandstone, Red Sandstone, and banded Terracotta
  if (isArid && y > 0) {
    if (strata > 0.6) {
      return 'sc:terracotta';
    }
    return isRedArid || kf.weights.valdemora > 0.35 ? 'sc:red_sandstone' : 'sc:sandstone';
  }

  // Coherent plutonic, karst, sedimentary & metamorphic provinces (scale: ~400-800 blocks)
  const g1 = geologyPlutonNoise.fbm(x * 0.0015, z * 0.0015, 2);
  const g2 = geologyPlutonNoise.fbm((x + 800) * 0.002, (z - 500) * 0.002, 2);
  const g3 = metamorphicNoise.fbm((x - 1200) * 0.0018, (z + 900) * 0.0018, 2);
  const g4 = metamorphicNoise.fbm((x + 1600) * 0.0022, (z + 1600) * 0.0022, 2);

  // Smooth regional weights across adjacent territories (no hard borders)
  const wChalkKarst =
    (kf.weights.ravenshire || 0) * 0.95 +
    (kf.weights.montclair || 0) * 0.75 +
    (kf.weights.bellacorte || 0) * 0.85;
  const wVolcanic =
    (kf.weights.tsukishiro || 0) * 1.05 +
    (kf.weights.valdemora || 0) * 0.65;
  const wMetamorphic =
    (kf.weights.zlatogor || 0) * 0.95 +
    (kf.weights.fjellheim || 0) * 0.75 +
    (kf.weights.suryagarh || 0) * 0.90;
  const wGranitic =
    (kf.weights.fjellheim || 0) * 0.85 +
    (kf.weights.eisenwald || 0) * 0.95 +
    (kf.weights.auriverde || 0) * 0.65;
  const wAridStrata =
    (kf.weights.dar_al_nur || 0) * 0.90 +
    (kf.weights.valdeoro || 0) * 0.85 +
    (kf.weights.valdemora || 0) * 0.45;

  // Regional shallow sedimentary & volcanic signatures blended smoothly with base noise
  if (y > -36 && wAridStrata > 0.32 && strata > 0.12 - wAridStrata * 0.35) {
    if (strata > 0.62) return 'sc:terracotta';
    return (kf.weights.valdemora || 0) > (kf.weights.valdeoro || 0) ? 'sc:red_sandstone' : 'sc:sandstone';
  }

  if (y > -45 && wChalkKarst > 0.30) {
    if ((kf.weights.bellacorte || 0) + (kf.weights.montclair || 0) > 0.38 && g2 > 0.05) {
      return g2 > 0.36 ? 'sc:marble' : 'sc:limestone';
    }
    if ((kf.weights.ravenshire || 0) > 0.32 && g2 > 0.12) {
      return g2 > 0.34 ? 'sc:chalk' : 'sc:limestone';
    }
  }

  const g1Shifted = g1 + (wGranitic - wVolcanic) * 0.28;
  const g2Shifted = g2 + wChalkKarst * 0.24;
  const g3Shifted = g3 + wMetamorphic * 0.28;

  if (g1Shifted > 0.56) {
    return 'sc:granite';
  } else if (g1Shifted > 0.42) {
    return (kf.weights.valdemora || 0) > 0.28 ? 'sc:rhyolite' : 'sc:granite';
  } else if (g1Shifted < -0.58) {
    return 'sc:basalt';
  } else if (g1Shifted < -0.44) {
    return 'sc:volcanic_rock';
  } else if (g1Shifted < -0.32) {
    return 'sc:andesite';
  }

  if (g2Shifted > 0.54) {
    return 'sc:marble';
  } else if (g2Shifted > 0.34) {
    return 'sc:limestone';
  } else if (g2Shifted > 0.22) {
    return 'sc:diorite';
  } else if (g2Shifted < -0.50) {
    return 'sc:shale';
  } else if (g2Shifted < -0.36) {
    return 'sc:conglomerate';
  }

  if (g3Shifted > 0.54) {
    return 'sc:quartzite';
  } else if (g3Shifted > 0.40) {
    return 'sc:gneiss';
  } else if (g3Shifted > 0.28) {
    return 'sc:schist';
  } else if (g3Shifted < -0.52) {
    return 'sc:deepslate';
  } else if (g3Shifted < -0.36) {
    return 'sc:slate';
  }

  if (g4 > 0.62) {
    return y < -160 ? 'sc:obsidian_natural' : 'sc:tuff';
  } else if (g4 < -0.60) {
    return 'sc:limestone';
  }

  // Standard continental basement rock
  return 'sc:stone';
}

/**
 * Resolve a estratigrafia submersa (leitos oceânicos rasos, plataforma continental,
 * fundo abissal, leitos de rios e fundos de lagos) em conformidade com a Seção 11 do Master Prompt.
 */
export function resolveSubmergedStratigraphy(
  x: number,
  z: number,
  surfY: number,
  slope: number,
  isOcean: boolean,
  riverInfluence: number,
  lakeInfluence: number
): {
  surfaceBlock: string;
  subsurfaceBlock: string;
  subsoilBlock: string;
  rockBlock: string;
} {
  const n = strataNoise.noise2D(x * 0.012, z * 0.012);
  const kf = sampleKingdomFieldAt(x, z);

  // 1. Leitos fluviais e lacustres (rios e lagos continentais)
  if (!isOcean && (riverInfluence > 0.22 || lakeInfluence > 0.22)) {
    const isGlacialOrMountainStream = kf.fjordBias > 0.35 || kf.mountainMult > 1.24;
    if (slope > 0.14 || (isGlacialOrMountainStream && n > 0.05) || (n > 0.42 && kf.clayRichness <= 0.56)) {
      // Rio de correnteza / degelo / cascalho aluvial
      return {
        surfaceBlock: isGlacialOrMountainStream && n > 0.25 ? 'sc:river_stone' : 'sc:river_gravel',
        subsurfaceBlock: 'sc:gravel',
        subsoilBlock: 'sc:sandstone',
        rockBlock: getGeologicalRock(x, surfY - 16, z, false, false),
      };
    }
    if (lakeInfluence > riverInfluence || kf.clayRichness > 0.56 || n < -0.15) {
      // Fundo lacustre, estuário ou planície aluvial rica em argila e silte (Ravenshire, Auriverde, Suryagarh)
      return {
        surfaceBlock: n < -0.25 || kf.clayRichness > 0.62 ? 'sc:clay' : 'sc:river_silt',
        subsurfaceBlock: kf.clayRichness > 0.55 ? 'sc:alluvial_sediment' : 'sc:clay',
        subsoilBlock: 'sc:shale',
        rockBlock: getGeologicalRock(x, surfY - 16, z, false, false),
      };
    }
    return {
      surfaceBlock: 'sc:sand',
      subsurfaceBlock: 'sc:river_silt',
      subsoilBlock: 'sc:sandstone',
      rockBlock: getGeologicalRock(x, surfY - 16, z, false, false),
    };
  }

  // 2. Zona costeira e plataforma rasa (0 a -6 blocos)
  if (surfY >= -6) {
    return {
      surfaceBlock: n > 0.55 ? 'sc:gravel' : kf.clayRichness > 0.64 && n < -0.35 ? 'sc:river_silt' : 'sc:sand',
      subsurfaceBlock: 'sc:sand',
      subsoilBlock: 'sc:sandstone',
      rockBlock: n >= 0 ? 'sc:limestone' : 'sc:sandstone',
    };
  }

  // 3. Plataforma continental intermediária (-7 a -20 blocos)
  if (surfY >= -20) {
    const surf = n > 0.25 ? 'sc:sand' : n > -0.25 ? 'sc:silty_soil' : 'sc:clay';
    const sub = n > 0.0 ? 'sc:silty_soil' : 'sc:clay';
    const subsoil = n > 0.1 ? 'sc:limestone' : 'sc:shale';
    return {
      surfaceBlock: surf,
      subsurfaceBlock: sub,
      subsoilBlock: subsoil,
      rockBlock: getGeologicalRock(x, surfY - 16, z, false, false),
    };
  }

  // 4. Oceano profundo / bacia abissal (< -20 blocos): sedimentos marinhos finos sobre crosta oceânica (basalto/andesito)
  const deepSurf = n > 0.35 ? 'sc:gravel' : n > -0.20 ? 'sc:clay' : 'sc:silty_soil';
  return {
    surfaceBlock: deepSurf,
    subsurfaceBlock: 'sc:shale',
    subsoilBlock: 'sc:basalt',
    rockBlock: n > 0.0 ? 'sc:andesite' : 'sc:basalt',
  };
}


export function getGeologicalRockId(
  x: number,
  y: number,
  z: number,
  isArid: boolean = false,
  isRedArid: boolean = false
): number {
  return getBlockId(getGeologicalRock(x, y, z, isArid, isRedArid));
}
