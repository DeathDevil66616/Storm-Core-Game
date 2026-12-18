import { getTerrainHeight, toDisplayY, fromDisplayY } from './procedural';
import { BIOME_DEFINITIONS, BiomeDefinition } from './biomeDefinitions';
import { WORLD_HALF_SIZE } from './climate';
import { getWorldGenerationConfig } from './WorldSettings';
import { resolveBiomeFogProfile } from './BiomeFogSystem';
import { BlockType } from './BlockRegistry';
import { getWorldSeed } from './seed';
import {
  INFERNO_BIOMES,
  InfernoBiomeId,
  InfernoIslandDescriptor,
  getCentralIslandDescriptor,
  getIslandForCell,
  getInfernoIslandAt,
  sampleInfernoColumn,
  evaluateInfernoVoxel,
  findSafeInfernoCentralIslandDestination,
  getGiantVolcanoCenterForIsland,
  INFERNO_CONFIG,
} from './inferno';

export interface LocateBiomeResult {
  found: boolean;
  biomeId: string;
  biomeName: string;
  x: number;
  y: number;
  z: number;
  distance: number;
  directionLabel: string;
  fogLabel: string;
  fogHex: string;
  temperature: number;
  humidity: number;
  message: string;
}

export interface SearchableBiomeOption {
  id: string;
  displayName: string;
  aliases: string[];
  optimalLatitudes: number[]; // Normalized latitude abs [0..1] where this biome thrives
  dimension?: 'overworld' | 'inferno';
  fogColorHex?: string;
}

export const SEARCHABLE_BIOMES: SearchableBiomeOption[] = [
  {
    id: 'tundra',
    displayName: 'Tundra',
    aliases: ['tundra', 'sc:tundra', 'minecraft:tundra', 'artico', 'ártico', 'polar', 'ice_plains', 'snowy_tundra', 'gelado'],
    optimalLatitudes: [-0.90, -0.80, -0.96],
    dimension: 'overworld',
  },
  {
    id: 'taiga',
    displayName: 'Taiga',
    aliases: ['taiga', 'sc:taiga', 'minecraft:taiga', 'boreal', 'floresta_boreal', 'floresta boreal', 'pinheiros', 'spruce'],
    optimalLatitudes: [-0.66, -0.54, -0.78],
    dimension: 'overworld',
  },
  {
    id: 'temperate_forest',
    displayName: 'Floresta Temperada',
    aliases: [
      'temperate_forest',
      'sc:temperate_forest',
      'floresta_temperada',
      'floresta temperada',
      'floresta',
      'forest',
      'minecraft:forest',
      'bosque',
    ],
    optimalLatitudes: [-0.24, -0.08, -0.38, 0.08],
    dimension: 'overworld',
  },
  {
    id: 'temperate_prairie',
    displayName: 'Pradaria Temperada',
    aliases: [
      'temperate_prairie',
      'sc:temperate_prairie',
      'pradaria_temperada',
      'pradaria temperada',
      'pradaria',
      'prairie',
      'plains',
      'minecraft:plains',
      'planicie',
      'planície',
      'campo',
      'campos',
      'grassland',
    ],
    optimalLatitudes: [-0.18, -0.34, 0.0],
    dimension: 'overworld',
  },
  {
    id: 'tropical_rainforest',
    displayName: 'Floresta Tropical',
    aliases: [
      'tropical_rainforest',
      'sc:tropical_rainforest',
      'floresta_tropical',
      'floresta tropical',
      'selva',
      'jungle',
      'minecraft:jungle',
      'rainforest',
      'amazonia',
      'amazônia',
      'tropical',
    ],
    optimalLatitudes: [0.35, 0.52, 0.22],
    dimension: 'overworld',
  },
  {
    id: 'savanna',
    displayName: 'Savana',
    aliases: [
      'savanna',
      'sc:savanna',
      'minecraft:savanna',
      'savana',
      'savannah',
      'cerrado',
      'estepa',
      'acacia',
    ],
    optimalLatitudes: [0.44, 0.62, 0.28],
    dimension: 'overworld',
  },
  {
    id: 'desert',
    displayName: 'Deserto',
    aliases: [
      'desert',
      'sc:desert',
      'minecraft:desert',
      'deserto',
      'dunas',
      'arid',
      'arido',
      'árido',
    ],
    optimalLatitudes: [0.84, 0.70, 0.94],
    dimension: 'overworld',
  },
  {
    id: 'swamp',
    displayName: 'Pântano',
    aliases: [
      'swamp',
      'sc:swamp',
      'minecraft:swamp',
      'pantano',
      'pântano',
      'mangue',
      'manguezal',
      'charco',
      'wetland',
      'wetlands',
      'marsh',
    ],
    optimalLatitudes: [0.28, 0.48, -0.15, 0.60],
    dimension: 'overworld',
  },
  {
    id: 'ocean',
    displayName: 'Oceano',
    aliases: [
      'ocean',
      'sc:ocean',
      'minecraft:ocean',
      'oceano',
      'mar',
      'sea',
      'costa',
      'deep_ocean',
    ],
    optimalLatitudes: [0.0, -0.50, 0.50],
    dimension: 'overworld',
  },
  {
    id: 'alpine_snow',
    displayName: 'Pico Alpino Nevado',
    aliases: [
      'alpine_snow',
      'sc:alpine_snow',
      'alpine',
      'alpino',
      'montanha_nevada',
      'montanha nevada',
      'pico_nevado',
      'pico nevado',
      'neve',
      'snow',
      'snowy_peaks',
      'jagged_peaks',
    ],
    optimalLatitudes: [-0.75, -0.58, -0.88],
    dimension: 'overworld',
  },
  // =========================================================================
  // OS 10 BIOMAS OFICIAIS DO INFERNO
  // =========================================================================
  {
    id: 'ermos_de_basalto',
    displayName: 'Ermos de Basalto',
    aliases: [
      'ermos_de_basalto',
      'sc:ermos_de_basalto',
      'ermos de basalto',
      'basalto',
      'ermos',
      'basalt_wastes',
      'basalt wastes',
      'basalt_deltas',
      'ilha_central',
      'ilha central',
      'fortaleza_do_cranio',
      'fortaleza do cranio',
    ],
    optimalLatitudes: [],
    dimension: 'inferno',
    fogColorHex: INFERNO_BIOMES.ermos_de_basalto.fogColorHex,
  },
  {
    id: 'floresta_carmesim',
    displayName: 'Floresta Carmesim',
    aliases: [
      'floresta_carmesim',
      'sc:floresta_carmesim',
      'floresta carmesim',
      'carmesim',
      'crimson_forest',
      'crimson forest',
      'crimson',
    ],
    optimalLatitudes: [],
    dimension: 'inferno',
    fogColorHex: INFERNO_BIOMES.floresta_carmesim.fogColorHex,
  },
  {
    id: 'deserto_de_cinzas',
    displayName: 'Deserto de Cinzas',
    aliases: [
      'deserto_de_cinzas',
      'sc:deserto_de_cinzas',
      'deserto de cinzas',
      'cinzas',
      'cinza',
      'ash_desert',
      'ash desert',
      'ash_wastes',
      'ash',
    ],
    optimalLatitudes: [],
    dimension: 'inferno',
    fogColorHex: INFERNO_BIOMES.deserto_de_cinzas.fogColorHex,
  },
  {
    id: 'cordilheira_de_obsidiana',
    displayName: 'Cordilheira de Obsidiana',
    aliases: [
      'cordilheira_de_obsidiana',
      'sc:cordilheira_de_obsidiana',
      'cordilheira de obsidiana',
      'cordilheira',
      'obsidiana',
      'obsidian_ridge',
      'obsidian ridge',
      'obsidian_mountains',
      'obsidian',
    ],
    optimalLatitudes: [],
    dimension: 'inferno',
    fogColorHex: INFERNO_BIOMES.cordilheira_de_obsidiana.fogColorHex,
  },
  {
    id: 'pantano_de_enxofre',
    displayName: 'Pântano de Enxofre',
    aliases: [
      'pantano_de_enxofre',
      'sc:pantano_de_enxofre',
      'pantano de enxofre',
      'pântano de enxofre',
      'enxofre',
      'sulfur_swamp',
      'sulfur swamp',
      'sulfur',
    ],
    optimalLatitudes: [],
    dimension: 'inferno',
    fogColorHex: INFERNO_BIOMES.pantano_de_enxofre.fogColorHex,
  },
  {
    id: 'cemiterio_de_ossos',
    displayName: 'Cemitério de Ossos',
    aliases: [
      'cemiterio_de_ossos',
      'sc:cemiterio_de_ossos',
      'cemiterio de ossos',
      'cemitério de ossos',
      'cemiterio',
      'cemitério',
      'ossos',
      'osso',
      'bone_graveyard',
      'bone graveyard',
      'bone_wastes',
      'bones',
    ],
    optimalLatitudes: [],
    dimension: 'inferno',
    fogColorHex: INFERNO_BIOMES.cemiterio_de_ossos.fogColorHex,
  },
  {
    id: 'jardins_de_cristal_abissal',
    displayName: 'Jardins de Cristal Abissal',
    aliases: [
      'jardins_de_cristal_abissal',
      'sc:jardins_de_cristal_abissal',
      'jardins de cristal abissal',
      'jardim de cristal abissal',
      'jardins de cristal',
      'jardim de cristal',
      'cristal abissal',
      'cristal_abissal',
      'cristal',
      'cristais',
      'abyssal_crystal_gardens',
      'crystal_gardens',
      'crystal',
    ],
    optimalLatitudes: [],
    dimension: 'inferno',
    fogColorHex: INFERNO_BIOMES.jardins_de_cristal_abissal.fogColorHex,
  },
  {
    id: 'selva_abissal',
    displayName: 'Selva Abissal',
    aliases: [
      'selva_abissal',
      'sc:selva_abissal',
      'selva abissal',
      'abissal',
      'abyssal_jungle',
      'abyssal jungle',
    ],
    optimalLatitudes: [],
    dimension: 'inferno',
    fogColorHex: INFERNO_BIOMES.selva_abissal.fogColorHex,
  },
  {
    id: 'campos_fumegantes',
    displayName: 'Campos Fumegantes',
    aliases: [
      'campos_fumegantes',
      'sc:campos_fumegantes',
      'campos fumegantes',
      'campo fumegante',
      'fumegantes',
      'fumegante',
      'fumarolas',
      'fumarola',
      'steaming_fields',
      'steaming fields',
      'fumarole_fields',
    ],
    optimalLatitudes: [],
    dimension: 'inferno',
    fogColorHex: INFERNO_BIOMES.campos_fumegantes.fogColorHex,
  },
  {
    id: 'ermos_de_areia_sangrenta',
    displayName: 'Ermos de Areia Sangrenta',
    aliases: [
      'ermos_de_areia_sangrenta',
      'sc:ermos_de_areia_sangrenta',
      'ermos de areia sangrenta',
      'areia sangrenta',
      'areia_sangrenta',
      'sangrenta',
      'sangrento',
      'blood_sand_wastes',
      'blood sand wastes',
      'blood_sand',
    ],
    optimalLatitudes: [],
    dimension: 'inferno',
    fogColorHex: INFERNO_BIOMES.ermos_de_areia_sangrenta.fogColorHex,
  },
];

/**
 * Normalizes a user query string by stripping accents, lowercase, and standardizing separators.
 */
function normalizeBiomeQuery(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^['"]+|['"]+$/g, '')
    .replace(/[\s-]+/g, '_');
}

/**
 * Resolves user input (ID, Portuguese name, English name, or partial match) to a SearchableBiomeOption.
 */
export function resolveTargetBiomeOption(query: string): SearchableBiomeOption | null {
  const norm = normalizeBiomeQuery(query);
  if (!norm) return null;

  const withoutPrefix = norm.replace(/^(sc:|minecraft:|biome:)/, '');

  // 1. Exact match against id or normalized aliases
  for (const option of SEARCHABLE_BIOMES) {
    if (option.id === withoutPrefix || option.id === norm) {
      return option;
    }
    for (const alias of option.aliases) {
      const normAlias = normalizeBiomeQuery(alias);
      if (normAlias === norm || normAlias === withoutPrefix) {
        return option;
      }
    }
  }

  // 2. Substring / prefix fuzzy match
  for (const option of SEARCHABLE_BIOMES) {
    const normDisplay = normalizeBiomeQuery(option.displayName);
    if (
      option.id.includes(withoutPrefix) ||
      normDisplay.includes(withoutPrefix) ||
      option.aliases.some(a => normalizeBiomeQuery(a).includes(withoutPrefix))
    ) {
      return option;
    }
  }

  return null;
}

/**
 * Computes human-readable 8-point cardinal direction from (fromX, fromZ) to (toX, toZ).
 * Note: In standard world coordinates, -Z is North (Norte), +Z is South (Sul), +X is East (Leste), -X is West (Oeste).
 */
function getCardinalDirectionLabel(fromX: number, fromZ: number, toX: number, toZ: number): string {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  if (Math.hypot(dx, dz) < 8) return 'Aqui mesmo';

  const angle = Math.atan2(dz, dx) * (180 / Math.PI); // -180 to +180 (0 = East/+X, -90 = North/-Z, +90 = South/+Z)
  if (angle >= -22.5 && angle < 22.5) return 'Leste (E)';
  if (angle >= 22.5 && angle < 67.5) return 'Sudeste (SE)';
  if (angle >= 67.5 && angle < 112.5) return 'Sul (S)';
  if (angle >= 112.5 && angle < 157.5) return 'Sudoeste (SW)';
  if (angle >= -67.5 && angle < -22.5) return 'Nordeste (NE)';
  if (angle >= -112.5 && angle < -67.5) return 'Norte (N)';
  if (angle >= -157.5 && angle < -112.5) return 'Noroeste (NW)';
  return 'Oeste (W)';
}

/**
 * Evaluates whether a world column (x, z) is a valid, emerged, walkable instance of the target biome.
 */
function matchesTargetBiomeAt(x: number, z: number, targetId: string): {
  matches: boolean;
  height: number;
  temp: number;
  humidity: number;
} {
  const col = getTerrainHeight(x, z);
  const h = col.height;
  const isOcean = col.geo.isOcean || h <= -2;

  if (targetId === 'ocean') {
    return {
      matches: isOcean && h <= -4,
      height: Math.max(1, h),
      temp: col.climate.temperature,
      humidity: col.climate.humidity,
    };
  }

  // All terrestrial biomes must be on actual emerged land above sea level
  if (isOcean || h < (targetId === 'swamp' ? 0 : 1)) {
    return { matches: false, height: h, temp: col.climate.temperature, humidity: col.climate.humidity };
  }

  if (targetId === 'alpine_snow') {
    const isSnowPeak = h > 38 && col.biome.snowProbability > 0.55;
    return {
      matches: isSnowPeak,
      height: h,
      temp: col.climate.temperature,
      humidity: col.climate.humidity,
    };
  }

  return {
    matches: col.biome.biome === targetId,
    height: h,
    temp: col.climate.temperature,
    humidity: col.climate.humidity,
  };
}

/**
 * Verifies that a candidate coordinate is inside a cohesive biome patch (not a 1-block edge artifact).
 */
function isCohesiveBiomePatch(x: number, z: number, targetId: string): boolean {
  let confirmCount = 0;
  const offsets = [
    [12, 0],
    [-12, 0],
    [0, 12],
    [0, -12],
  ];
  for (let i = 0; i < offsets.length; i++) {
    if (matchesTargetBiomeAt(x + offsets[i][0], z + offsets[i][1], targetId).matches) {
      confirmCount++;
      if (confirmCount >= 2) return true;
    }
  }
  return false;
}

/**
 * Finds a safe, solid, walkable surface coordinate on a given Inferno island, avoiding lava, sulfur pools, and pillars.
 */
function findSafeSpotOnInfernoIsland(
  island: InfernoIslandDescriptor,
  originX: number,
  originZ: number,
  seed: number
): { x: number; displayY: number; z: number } {
  if (island.isCentralIsland) {
    const dest = findSafeInfernoCentralIslandDestination(seed);
    return {
      x: Math.floor(dest.x),
      displayY: dest.displayY,
      z: Math.floor(dest.z),
    };
  }

  if (island.biomeId === 'campos_fumegantes') {
    const gv = getGiantVolcanoCenterForIsland(island, seed);
    for (const southDist of [54, 58, 62, 50, 66]) {
      for (const sideOff of [0, -6, 6, -12, 12]) {
        const cx = gv.vx + sideOff;
        const cz = gv.vz + southDist;
        const col = sampleInfernoColumn(cx, cz, seed);
        const isUpperMatch = Boolean(col.hasUpperIsland && col.upperIslandBiomeId === island.biomeId);
        const isMainMatch = Boolean(col.hasIsland && col.biomeId === island.biomeId && !col.isCentralIsland);
        if (!isUpperMatch && !isMainMatch) continue;
        const groundY = isUpperMatch ? col.upperFloorSurfaceDisplayY! : col.floorSurfaceDisplayY;
        const footBlock = evaluateInfernoVoxel(cx, groundY, cz, seed, col);
        const above1 = evaluateInfernoVoxel(cx, groundY + 1, cz, seed, col);
        const above2 = evaluateInfernoVoxel(cx, groundY + 2, cz, seed, col);
        if (footBlock === BlockType.HELLSTONE && above1 === 0 && above2 === 0) {
          return { x: cx, displayY: groundY + 1, z: cz };
        }
      }
    }
  }

  const radii = [0, 8, 16, 24, 34, 46, 60, 76, 92];
  for (const r of radii) {
    const steps = r === 0 ? 1 : Math.max(8, Math.floor((2 * Math.PI * r) / 10));
    for (let s = 0; s < steps; s++) {
      const angle = (s / steps) * Math.PI * 2;
      const cx = Math.round(island.centerX + Math.cos(angle) * r);
      const cz = Math.round(island.centerZ + Math.sin(angle) * r);
      const col = sampleInfernoColumn(cx, cz, seed);
      const isUpperMatch = Boolean(col.hasUpperIsland && col.upperIslandBiomeId === island.biomeId);
      const isMainMatch = Boolean(col.hasIsland && col.biomeId === island.biomeId && !col.isCentralIsland);
      if ((!isUpperMatch && !isMainMatch) || col.hasColossalPillar) {
        continue;
      }

      const groundY = isUpperMatch ? col.upperFloorSurfaceDisplayY! : col.floorSurfaceDisplayY;
      if (groundY <= INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y + 20) continue;

      for (let testY = groundY + 6; testY >= groundY - 4; testY--) {
        const footBlock = evaluateInfernoVoxel(cx, testY, cz, seed, col);
        if (
          footBlock <= 0 ||
          footBlock === BlockType.LAVA ||
          footBlock === BlockType.SULFUR_LIQUID ||
          footBlock === BlockType.EXPLOSIVE_HELLSTONE ||
          footBlock === BlockType.INFERNO_PORTAL ||
          footBlock === BlockType.BIOLUMINESCENT_FLORA
        ) {
          continue;
        }

        let headroomClear = true;
        for (let h = 1; h <= 4; h++) {
          const above = evaluateInfernoVoxel(cx, testY + h, cz, seed, col);
          if (above > 0 && above !== BlockType.BIOLUMINESCENT_FLORA) {
            headroomClear = false;
            break;
          }
        }
        if (!headroomClear) continue;

        return { x: cx, displayY: testY + 1, z: cz };
      }
    }
  }

  const fallbackCol = sampleInfernoColumn(island.centerX, island.centerZ, seed);
  const fallbackSurfY =
    fallbackCol.hasUpperIsland && fallbackCol.upperFloorSurfaceDisplayY !== undefined
      ? fallbackCol.upperFloorSurfaceDisplayY
      : fallbackCol.floorSurfaceDisplayY;
  return {
    x: island.centerX,
    displayY: Math.max(INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y + 25, fallbackSurfY + 2),
    z: island.centerZ,
  };
}

/**
 * Locates any of the 10 official Inferno biomes across the Central Island and procedural floating islands.
 */
function locateInfernoBiomeInWorld(
  targetOption: SearchableBiomeOption,
  startX: number,
  startZ: number,
  originY?: number
): LocateBiomeResult {
  const targetId = targetOption.id as InfernoBiomeId;
  const biomeInfo = INFERNO_BIOMES[targetId];
  const seed = getWorldSeed();
  const isPlayerInInferno = originY !== undefined && toDisplayY(originY) < 0;

  if (isPlayerInInferno) {
    const hereCol = sampleInfernoColumn(startX, startZ, seed);
    const hereIsland = getInfernoIslandAt(startX, startZ, seed);
    if (hereCol.hasIsland && hereCol.biomeId === targetId && hereIsland) {
      const safeHere = findSafeSpotOnInfernoIsland(hereIsland, startX, startZ, seed);
      const internalHereY = fromDisplayY(safeHere.displayY);
      return {
        found: true,
        biomeId: targetId,
        biomeName: biomeInfo.displayName,
        x: safeHere.x,
        y: internalHereY,
        z: safeHere.z,
        distance: 0,
        directionLabel: 'Aqui mesmo',
        fogLabel: `${biomeInfo.family} (Inferno)`,
        fogHex: biomeInfo.fogColorHex,
        temperature: biomeInfo.temperatureCelsius,
        humidity: 0.12,
        message: `Você já está no bioma do Inferno ${biomeInfo.displayName} (${targetId}) em [X: ${safeHere.x}, Y: ${safeHere.displayY}, Z: ${safeHere.z}]!\n• Família & Temperatura: ${biomeInfo.family} (${biomeInfo.temperatureCelsius} °C)`,
      };
    }
  }

  const candidateIslands: InfernoIslandDescriptor[] = [];
  if (targetId === 'ermos_de_basalto') {
    candidateIslands.push(getCentralIslandDescriptor());
  }

  const maxMacroCell = Math.ceil(INFERNO_CONFIG.HALF_EXTENT_XZ / INFERNO_CONFIG.ISLAND_GRID_CELL_SIZE);
  for (let cellX = -maxMacroCell; cellX < maxMacroCell; cellX++) {
    for (let cellZ = -maxMacroCell; cellZ < maxMacroCell; cellZ++) {
      const isl = getIslandForCell(cellX, cellZ, seed, false);
      if (isl && isl.biomeId === targetId) {
        candidateIslands.push(isl);
      }
      const upperIsl = getIslandForCell(cellX, cellZ, seed, true);
      if (upperIsl && upperIsl.biomeId === targetId && (!isl || upperIsl.id !== isl.id)) {
        candidateIslands.push(upperIsl);
      }
    }
  }

  candidateIslands.sort((a, b) => {
    const ax = a.isCentralIsland ? INFERNO_CONFIG.CENTRAL_ISLAND.arrivalPlazaX : a.centerX;
    const az = a.isCentralIsland ? INFERNO_CONFIG.CENTRAL_ISLAND.arrivalPlazaZ : a.centerZ;
    const bx = b.isCentralIsland ? INFERNO_CONFIG.CENTRAL_ISLAND.arrivalPlazaX : b.centerX;
    const bz = b.isCentralIsland ? INFERNO_CONFIG.CENTRAL_ISLAND.arrivalPlazaZ : b.centerZ;
    return Math.hypot(ax - startX, az - startZ) - Math.hypot(bx - startX, bz - startZ);
  });

  if (candidateIslands.length === 0) {
    return {
      found: false,
      biomeId: targetId,
      biomeName: biomeInfo.displayName,
      x: startX,
      y: fromDisplayY(-299),
      z: startZ,
      distance: 0,
      directionLabel: '-',
      fogLabel: biomeInfo.family,
      fogHex: biomeInfo.fogColorHex,
      temperature: biomeInfo.temperatureCelsius,
      humidity: 0.12,
      message: `Não foi possível localizar o bioma do Inferno ${biomeInfo.displayName} (${targetId}).`,
    };
  }

  const bestIsland = candidateIslands[0];
  const safeSpot = findSafeSpotOnInfernoIsland(bestIsland, startX, startZ, seed);
  const bestInternalY = fromDisplayY(safeSpot.displayY);
  const bestDist = Math.round(Math.hypot(safeSpot.x - startX, safeSpot.z - startZ));
  const directionLabel = getCardinalDirectionLabel(startX, startZ, safeSpot.x, safeSpot.z);

  return {
    found: true,
    biomeId: targetId,
    biomeName: biomeInfo.displayName,
    x: safeSpot.x,
    y: bestInternalY,
    z: safeSpot.z,
    distance: bestDist,
    directionLabel,
    fogLabel: `${biomeInfo.family} (Inferno)`,
    fogHex: biomeInfo.fogColorHex,
    temperature: biomeInfo.temperatureCelsius,
    humidity: 0.12,
    message: `Bioma do Inferno ${biomeInfo.displayName} (${targetId}) localizado em [X: ${safeSpot.x}, Y: ${safeSpot.displayY}, Z: ${safeSpot.z}] (${bestDist} blocos ao ${directionLabel}).\n• Família & Temperatura: ${biomeInfo.family} (${biomeInfo.temperatureCelsius} °C)\n• Use /tp @s ${safeSpot.x} ${safeSpot.displayY} ${safeSpot.z} ou clique no botão abaixo para teleportar!`,
  };
}

/**
 * Authoritative `/locate biome` engine.
 * Performs:
 * 1. Inferno island biome resolution for all 10 official Inferno biomes.
 * 2. Expanding concentric ring search around `(originX, originZ)` for nearby surface occurrences.
 * 3. Climate-guided latitudinal band search across the planet if the target biome belongs to a distant thermal zone.
 * 4. Fine local refinement so the returned coordinate is a safe, emerged surface inside the biome.
 */
export function locateBiomeInWorld(
  rawQuery: string,
  originX: number,
  originZ: number,
  originY?: number
): LocateBiomeResult {
  const targetOption = resolveTargetBiomeOption(rawQuery);

  if (!targetOption) {
    const validList = SEARCHABLE_BIOMES.map(b => `${b.displayName} (${b.id})`).join(', ');
    return {
      found: false,
      biomeId: '',
      biomeName: rawQuery,
      x: Math.floor(originX),
      y: 70,
      z: Math.floor(originZ),
      distance: 0,
      directionLabel: '-',
      fogLabel: '-',
      fogHex: '#84c2e8',
      temperature: 0.5,
      humidity: 0.5,
      message: `Bioma "${rawQuery}" não reconhecido.\nBiomas disponíveis: ${validList}`,
    };
  }

  const targetId = targetOption.id;
  const startX = Math.floor(originX);
  const startZ = Math.floor(originZ);

  if (targetOption.dimension === 'inferno') {
    return locateInfernoBiomeInWorld(targetOption, startX, startZ, originY);
  }

  // Check if player is already standing in the requested biome
  const hereCheck = matchesTargetBiomeAt(startX, startZ, targetId);
  if (hereCheck.matches && isCohesiveBiomePatch(startX, startZ, targetId)) {
    const col = getTerrainHeight(startX, startZ);
    const fog = resolveBiomeFogProfile(col.biome.biome, col.biome.family, col.height, col.biome.snowProbability);
    const safeY = targetId === 'ocean' ? Math.max(2, col.height + 2) : col.height + 2;
    const dispY = Math.max(0, toDisplayY(safeY));
    return {
      found: true,
      biomeId: targetId,
      biomeName: targetOption.displayName,
      x: startX,
      y: safeY,
      z: startZ,
      distance: 0,
      directionLabel: 'Aqui mesmo',
      fogLabel: fog.label,
      fogHex: fog.dayColorHex,
      temperature: Math.round(hereCheck.temp * 100) / 100,
      humidity: Math.round(hereCheck.humidity * 100) / 100,
      message: `Você já está no bioma ${targetOption.displayName} (${targetId}) em [X: ${startX}, Y: ${dispY}, Z: ${startZ}]!`,
    };
  }

  let bestX = startX;
  let bestZ = startZ;
  let bestY = 70;
  let bestDist = Infinity;
  let bestTemp = 0.5;
  let bestHumidity = 0.5;
  let foundCohesive = false;
  let fallbackMatch: { x: number; y: number; z: number; dist: number; temp: number; humidity: number } | null = null;

  // PHASE 1: Concentric ring scan outward from player position (radius 32 to 3200 blocks)
  const maxLocalRadius = 3200;
  const radialStep = 48;

  for (let r = 32; r <= maxLocalRadius; r += radialStep) {
    // Number of angular samples around the ring (spaced roughly every 56 blocks)
    const numSamples = Math.max(12, Math.min(96, Math.floor((2 * Math.PI * r) / 56)));
    let ringFoundCohesive = false;

    for (let s = 0; s < numSamples; s++) {
      const angle = (s / numSamples) * Math.PI * 2;
      const cx = Math.round(startX + Math.cos(angle) * r);
      const cz = Math.round(startZ + Math.sin(angle) * r);

      if (Math.abs(cx) > WORLD_HALF_SIZE || Math.abs(cz) > WORLD_HALF_SIZE) continue;

      const check = matchesTargetBiomeAt(cx, cz, targetId);
      if (check.matches) {
        const dist = Math.round(Math.hypot(cx - startX, cz - startZ));
        if (!fallbackMatch || dist < fallbackMatch.dist) {
          fallbackMatch = {
            x: cx,
            y: targetId === 'ocean' ? Math.max(2, check.height + 2) : check.height + 2,
            z: cz,
            dist,
            temp: check.temp,
            humidity: check.humidity,
          };
        }

        if (dist < bestDist && isCohesiveBiomePatch(cx, cz, targetId)) {
          bestX = cx;
          bestZ = cz;
          bestY = targetId === 'ocean' ? Math.max(2, check.height + 2) : check.height + 2;
          bestDist = dist;
          bestTemp = check.temp;
          bestHumidity = check.humidity;
          foundCohesive = true;
          ringFoundCohesive = true;
        }
      }
    }

    // Stop expanding as soon as we found a cohesive biome patch in the closest ring
    if (ringFoundCohesive) {
      break;
    }
  }

  // PHASE 2: Climate-Guided Planetary Latitudinal Band Search
  // If the target biome is in a thermal zone further than 3200 blocks away (e.g. searching for Tundra from Equator, or Desert from Polar North)
  if (!foundCohesive) {
    const genConfig = getWorldGenerationConfig();
    const climateScale = genConfig.geographicParams.climateScaleFactor || 1.0;

    // Build candidate Z bands along the continuous North (-Z) to South (+Z) continental axis
    const candidateZs: number[] = [];
    for (const latNorm of targetOption.optimalLatitudes) {
      const targetZ = Math.round((latNorm * WORLD_HALF_SIZE) / climateScale);
      for (const offset of [0, -180, 180, -360, 360]) {
        const zBand = Math.max(-WORLD_HALF_SIZE + 64, Math.min(WORLD_HALF_SIZE - 64, targetZ + offset));
        candidateZs.push(zBand);
      }
    }

    // Sort candidate Z lines by proximity to the player's current Z
    candidateZs.sort((a, b) => Math.abs(a - startZ) - Math.abs(b - startZ));

    for (let zi = 0; zi < candidateZs.length; zi++) {
      const cz = candidateZs[zi];
      // If even the Z distance alone is already further than our best cohesive match, skip
      if (Math.abs(cz - startZ) >= bestDist) continue;

      // Scan X outward from startX in both +X and -X directions
      for (let dx = 0; dx <= WORLD_HALF_SIZE; dx += 64) {
        const xCandidates = dx === 0 ? [startX] : [startX + dx, startX - dx];
        for (const cx of xCandidates) {
          if (Math.abs(cx) > WORLD_HALF_SIZE - 64) continue;
          const dist = Math.round(Math.hypot(cx - startX, cz - startZ));
          if (dist >= bestDist) continue;

          const check = matchesTargetBiomeAt(cx, cz, targetId);
          if (check.matches) {
            if (!fallbackMatch || dist < fallbackMatch.dist) {
              fallbackMatch = {
                x: cx,
                y: targetId === 'ocean' ? Math.max(2, check.height + 2) : check.height + 2,
                z: cz,
                dist,
                temp: check.temp,
                humidity: check.humidity,
              };
            }
            if (isCohesiveBiomePatch(cx, cz, targetId)) {
              bestX = cx;
              bestZ = cz;
              bestY = targetId === 'ocean' ? Math.max(2, check.height + 2) : check.height + 2;
              bestDist = dist;
              bestTemp = check.temp;
              bestHumidity = check.humidity;
              foundCohesive = true;
              break;
            }
          }
        }
        if (foundCohesive && Math.abs(cz - startZ) + dx > bestDist) {
          break;
        }
      }
    }
  }

  // Use single-column match if no multi-column patch was found (e.g. narrow swamp/beach)
  if (!foundCohesive && fallbackMatch) {
    bestX = fallbackMatch.x;
    bestY = fallbackMatch.y;
    bestZ = fallbackMatch.z;
    bestDist = fallbackMatch.dist;
    bestTemp = fallbackMatch.temp;
    bestHumidity = fallbackMatch.humidity;
    foundCohesive = true;
  }

  if (!foundCohesive) {
    return {
      found: false,
      biomeId: targetId,
      biomeName: targetOption.displayName,
      x: startX,
      y: 70,
      z: startZ,
      distance: 0,
      directionLabel: '-',
      fogLabel: '-',
      fogHex: '#84c2e8',
      temperature: 0.5,
      humidity: 0.5,
      message: `Não foi possível encontrar o bioma ${targetOption.displayName} (${targetId}) neste mundo (verifique se o mundo é Superplano ou se possui restrições geográficas).`,
    };
  }

  const finalCol = getTerrainHeight(bestX, bestZ);
  const fogProfile = resolveBiomeFogProfile(
    targetId === 'ocean' || targetId === 'alpine_snow' ? targetId : finalCol.biome.biome,
    finalCol.biome.family,
    finalCol.height,
    finalCol.biome.snowProbability
  );
  const directionLabel = getCardinalDirectionLabel(startX, startZ, bestX, bestZ);
  const dispBestY = Math.max(0, toDisplayY(bestY));

  return {
    found: true,
    biomeId: targetId,
    biomeName: targetOption.displayName,
    x: bestX,
    y: bestY,
    z: bestZ,
    distance: bestDist,
    directionLabel,
    fogLabel: fogProfile.label,
    fogHex: fogProfile.dayColorHex,
    temperature: Math.round(bestTemp * 100) / 100,
    humidity: Math.round(bestHumidity * 100) / 100,
    message: `Bioma ${targetOption.displayName} (${targetId}) localizado em [X: ${bestX}, Y: ${dispBestY}, Z: ${bestZ}] (${bestDist} blocos ao ${directionLabel}).\n• Fog Atmosférico: ${fogProfile.label} (${fogProfile.dayColorHex})\n• Use /tp @s ${bestX} ${dispBestY} ${bestZ} ou clique no botão abaixo para teleportar!`,
  };
}
