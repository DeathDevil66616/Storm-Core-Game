/**
 * Unified Layered World Seed Management System.
 *
 * All Overworld worlds share the canonical 14-Kingdom continental macro-geography
 * (coastlines, plains, mountains, plateaus, and river corridors remain invariant).
 *
 * The active world seed deterministically derives isolated sub-channels:
 *  - microReliefSeed: micro-relief variations inside each immutable landform
 *  - detailSeed: surface/subterranean detail positions (outcrops, rocks, logs, caves, ores, flora spots)
 *  - vegetationSeed: vegetation spatial clustering (groves/clearings) & growth morphology (same species types)
 */

export interface WorldSeedChannels {
  masterSeed: number;
  microReliefSeed: number;
  detailSeed: number;
  vegetationSeed: number;
}

let currentWorldSeed: number = 1337;
let currentSeedChannels: WorldSeedChannels = deriveWorldSeedChannels(currentWorldSeed);
const seedChangeListeners: Array<(seed: number) => void> = [];

/**
 * Parses user input (numeric or string) into a robust 32-bit unsigned integer seed.
 * Blank or undefined values produce a pseudo-random integer.
 */
export function parseSeed(input?: string | number | null): number {
  if (input === undefined || input === null || input === '') {
    return Math.floor(Math.random() * 2147483647);
  }
  if (typeof input === 'number') {
    return (input >>> 0) || 1337;
  }
  const str = String(input).trim();
  const parsedInt = parseInt(str, 10);
  if (!isNaN(parsedInt) && String(parsedInt) === str) {
    return (parsedInt >>> 0) || 1337;
  }
  // Deterministic 32-bit polynomial string hash
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return (Math.abs(hash) >>> 0) || 1337;
}

/**
 * Deterministically derives an uncorrelated 32-bit sub-seed from a seed and salt
 * using a high-entropy integer mixer (Murmur3 / SplitMix32 finalizer).
 */
export function deriveSeed(worldSeed: number, salt: number): number {
  let s = (worldSeed ^ Math.imul(salt, 0x9E3779B9)) >>> 0;
  s = (s + 0x6D2B79F5) >>> 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return (t ^ (t >>> 14)) >>> 0;
}

/**
 * Computes the complete set of isolated world-generation seed channels from a master seed.
 */
export function deriveWorldSeedChannels(masterSeed: number): WorldSeedChannels {
  const norm = (masterSeed >>> 0) || 1337;
  return {
    masterSeed: norm,
    microReliefSeed: deriveSeed(norm, 1001),
    detailSeed: deriveSeed(norm, 2002),
    vegetationSeed: deriveSeed(norm, 3003),
  };
}

/**
 * Returns the currently active master world seed.
 */
export function getWorldSeed(): number {
  return currentWorldSeed;
}

/**
 * Returns the active isolated seed channels for micro-relief, detail placement, and vegetation generation.
 */
export function getWorldSeedChannels(): WorldSeedChannels {
  return currentSeedChannels;
}

export function getActiveMicroReliefSeed(): number {
  return currentSeedChannels.microReliefSeed;
}

export function getActiveDetailSeed(): number {
  return currentSeedChannels.detailSeed;
}

export function getActiveVegetationSeed(): number {
  return currentSeedChannels.vegetationSeed;
}

/**
 * Fast deterministic 32-bit coordinate hash in [0, 1) parameterized by any seed channel.
 */
export function seedMix01(x: number, z: number, salt: number, channelSeed: number): number {
  let h =
    Math.imul(x | 0, 374761393) ^
    Math.imul(z | 0, 668265263) ^
    Math.imul((salt | 0) ^ (channelSeed | 0), 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Deterministically maps a seed + salt to a continuous float in [0, 1).
 */
export function deriveUnitFloat(seed: number, salt: number): number {
  return (deriveSeed(seed, salt) >>> 0) / 4294967296;
}

/**
 * Deterministically derives bounded 2D coordinate offsets (X, Z) from a seed and salt.
 * Used for shifting micro-relief details and vegetation patterns without displacing macro-geography.
 */
export function deriveCoordOffset(worldSeed: number, salt: number, range: number = 80000): { x: number; z: number } {
  const sX = deriveSeed(worldSeed, salt * 17 + 101);
  const sZ = deriveSeed(worldSeed, salt * 31 + 203);
  const x = (sX % range) - range * 0.5;
  const z = (sZ % range) - range * 0.5;
  return { x, z };
}

/**
 * Registers a callback invoked whenever the world seed changes.
 */
export function registerSeedChangeListener(listener: (seed: number) => void): () => void {
  seedChangeListeners.push(listener);
  listener(currentWorldSeed);
  return () => {
    const idx = seedChangeListeners.indexOf(listener);
    if (idx !== -1) seedChangeListeners.splice(idx, 1);
  };
}

/**
 * Sets the active world seed, recomputes all seed channels, and notifies all generation systems.
 */
export function setWorldSeed(seed: number): void {
  currentWorldSeed = seed >>> 0;
  currentSeedChannels = deriveWorldSeedChannels(currentWorldSeed);
  for (let i = 0; i < seedChangeListeners.length; i++) {
    try {
      seedChangeListeners[i](currentWorldSeed);
    } catch (err) {
      console.error('Error in seed change listener:', err);
    }
  }
}
