import {
  SEA_LEVEL_Y,
  getTerrainHeight,
  isProceduralAboveSurfaceAir,
  isSurfaceCarvedByCave,
} from '../../world/procedural';
import { coordHash, treeCellHash } from '../../world/vegetation';
import type { Season } from '../../world/climate';
import { getWorldGenerationConfig } from '../../world/WorldSettings';
import { isInsideKingdomClearZone, sampleKingdomFieldAt, type KingdomId } from '../../world/OverworldKingdoms';
import { ModifiedBlocksIndex, packColumnKey, type CampStructureInfo } from '../../world/ModifiedBlocksIndex';
import { getCompiledEnvironmentAsset } from '../core/AssetFactory';
import { ensureEnvironmentRegistryInitialized } from '../registry/AssetRegistry';
import {
  getBiomeEnvironmentProfile,
  getGrassCarpetConfig,
  pickWeightedEntry,
  resolveEnvironmentZone,
  type EnvironmentZoneKey,
} from './BiomeDistributionProfiles';

export const ENV_CELL_SIZE = 32;

export interface CellAssetPlacement {
  assetId: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
  cosR: number;
  sinR: number;
  rCol: number;
  gCol: number;
  bCol: number;
}

export interface SampleCellOptions {
  worldId?: string | null;
  modifiedBlocks?: Record<string, number>;
  season: Season;
  densityMultiplier: number;
}

/** Fast deterministic integer bit-mix in [0, 1) without Math/float trig overhead */
function fastMix01(a: number, b: number, c: number): number {
  let h = (Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) * 2.3283064365386963e-10;
}

function createPlacement(
  assetId: string,
  x: number,
  y: number,
  z: number,
  rotY: number,
  scale: number,
  salt: number
): CellAssetPlacement {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const hTint = fastMix01(ix * 13, iz * 17, salt);
  const hWarm = fastMix01(iz * 19, ix * 11, 37);
  const luma = 0.93 + hTint * 0.13;
  const warmShift = (hWarm - 0.5) * 0.045;
  return {
    assetId,
    x,
    y,
    z,
    rotY,
    scale,
    cosR: Math.cos(rotY) * scale,
    sinR: Math.sin(rotY) * scale,
    rCol: luma + warmShift,
    gCol: luma + warmShift * 0.35,
    bCol: luma - warmShift * 0.65,
  };
}

/** Smooth 2D value noise for organic meadow clearings vs clustered vegetation pockets */
function clearingNoise(wx: number, wz: number): number {
  const s = 18.0;
  const x0 = Math.floor(wx / s);
  const z0 = Math.floor(wz / s);
  const fx = wx / s - x0;
  const fz = wz / s - z0;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const n00 = treeCellHash(x0, z0, 411);
  const n10 = treeCellHash(x0 + 1, z0, 411);
  const n01 = treeCellHash(x0, z0 + 1, 411);
  const n11 = treeCellHash(x0 + 1, z0 + 1, 411);

  const nx0 = n00 + (n10 - n00) * ux;
  const nx1 = n01 + (n11 - n01) * ux;
  return nx0 + (nx1 - nx0) * uz;
}

function isNearCampStructure(wx: number, wz: number, structures: CampStructureInfo[]): boolean {
  for (let i = 0; i < structures.length; i++) {
    const dx = wx - (structures[i].x + 0.5);
    const dz = wz - (structures[i].z + 0.5);
    if (dx * dx + dz * dz < 9.0) return true;
  }
  return false;
}

function isColumnValidForPlacement(
  wx: number,
  wz: number,
  modColSet: Set<number> | null,
  season: Season,
  footprintRadius: number,
  maxSlope: number,
  structures: CampStructureInfo[],
  precomputedCol?: ReturnType<typeof getTerrainHeight>,
  colCache?: Map<number, ReturnType<typeof getTerrainHeight>>
): { valid: boolean; y: number } {
  const bx = Math.floor(wx);
  const bz = Math.floor(wz);

  if (isInsideKingdomClearZone(bx, bz)) return { valid: false, y: 0 };
  if (structures.length > 0 && isNearCampStructure(wx, wz, structures)) return { valid: false, y: 0 };

  const colKey = packColumnKey(bx, bz);
  if (modColSet !== null && modColSet.has(colKey)) {
    return { valid: false, y: 0 };
  }

  let col = precomputedCol;
  if (!col) {
    col = colCache?.get(colKey);
    if (!col) {
      col = getTerrainHeight(bx, bz, season);
      if (colCache) colCache.set(colKey, col);
    }
  }
  const h = col.height;

  // Reject submerged columns & frozen open ocean sheets
  if (h < SEA_LEVEL_Y) return { valid: false, y: 0 };
  if (h === SEA_LEVEL_Y && col.geo.isOcean && !col.geo.isBeach) return { valid: false, y: 0 };
  if (col.climate.slope > maxSlope) return { valid: false, y: 0 };

  if (isSurfaceCarvedByCave(bx, h, bz, col.climate.temperature, col.climate.humidity, col.geo)) {
    return { valid: false, y: 0 };
  }

  // Ensure no procedural tree trunk, mushroom block, or surface water occupies (bx, h + 1, bz)
  if (!isProceduralAboveSurfaceAir(bx, h, bz, col.biome, col.climate, col.geo, season, true)) {
    return { valid: false, y: 0 };
  }

  // Verify footprint flatness so large logs/stumps/rocks never float over step edges.
  // Exact 1x1 block-aligned carpets skip neighbor-step rejection because they stay strictly within [bx, bx+1]x[bz, bz+1].
  if (footprintRadius > 0) {
    const r = Math.max(0.35, footprintRadius);
    const maxAllowedDelta = footprintRadius >= 0.45 ? 0 : 1;

    for (let i = 0; i < 4; i++) {
      const sx = Math.floor(i === 0 ? wx - r : i === 1 ? wx + r : wx);
      const sz = Math.floor(i === 2 ? wz - r : i === 3 ? wz + r : wz);
      const nKey = packColumnKey(sx, sz);
      if (modColSet !== null && modColSet.has(nKey)) {
        return { valid: false, y: 0 };
      }
      let ncol = colCache?.get(nKey);
      if (!ncol) {
        ncol = getTerrainHeight(sx, sz, season);
        if (colCache) colCache.set(nKey, ncol);
      }
      if (Math.abs(ncol.height - h) > maxAllowedDelta || ncol.height < SEA_LEVEL_Y) {
        return { valid: false, y: 0 };
      }
    }
  }

  // Top face of integer voxel (bx, h, bz) sits strictly at y = h + 1.0
  return { valid: true, y: h + 1.0 };
}

function isSurfaceValidForMeadowGrass(surfaceBlock: string): boolean {
  if (surfaceBlock.includes('dry_soil') || surfaceBlock.includes('cracked_soil')) {
    return false;
  }
  return (
    surfaceBlock.includes('grass') ||
    surfaceBlock.includes('moss') ||
    surfaceBlock.includes('podzol') ||
    surfaceBlock.includes('savanna') ||
    surfaceBlock.includes('dirt') ||
    surfaceBlock.includes('loam') ||
    surfaceBlock.includes('soil')
  );
}

function applyKingdomPropFlavor(
  assetId: string,
  kingdomId: KingdomId,
  zone: EnvironmentZoneKey,
  surfaceBlock: string,
  roll: number
): string {
  if (kingdomId === 'montclair' && (zone === 'temperate_prairie' || zone === 'temperate_forest')) {
    if (roll > 0.78) return 'flower_lavender_tall';
    if (roll > 0.64) return 'flower_purple_dense';
    if (roll > 0.52) return 'flower_pink_spire';
    if (roll > 0.44 && assetId.startsWith('tile_')) return 'tile_pink_flower_meadow';
  } else if (kingdomId === 'ravenshire' && (zone === 'temperate_forest' || zone === 'temperate_prairie')) {
    if (roll > 0.76) return 'fern_dense';
    if (roll > 0.60) return 'flower_purple_dense';
    if (roll > 0.50 && assetId.startsWith('rock_')) return 'rock_mossy_large';
  } else if (kingdomId === 'westhaven' && zone === 'temperate_prairie') {
    if (roll > 0.76) return 'flower_sunflower';
    if (roll > 0.62) return 'flower_yellow_cluster';
    if (roll > 0.50 && assetId.startsWith('grass_')) return 'grass_yellow_tipped';
  } else if (kingdomId === 'tsukishiro' && (zone === 'temperate_forest' || zone === 'mountain' || zone === 'autumn')) {
    if (roll > 0.80) return 'flower_pink_spire';
    if (roll > 0.64) return 'leaf_pile_crimson';
    if (roll > 0.52) return 'fern_autumn_red';
  } else if (kingdomId === 'eisenwald' && (zone === 'temperate_forest' || zone === 'autumn')) {
    if (roll > 0.76) return 'leaf_pile_orange';
    if (roll > 0.62) return 'fern_medium';
  } else if (kingdomId === 'valdemora') {
    if (surfaceBlock === 'sc:limestone' || surfaceBlock === 'sc:mossy_soil') {
      if (roll > 0.66) return 'jungle_broadleaf_rosette';
      if (roll > 0.48) return 'jungle_giant_fern';
    } else if (zone === 'savanna' || zone === 'desert') {
      if (roll > 0.72) return 'desert_agave_succulent';
      if (roll > 0.54) return 'desert_dry_shrub_small';
    }
  } else if ((kingdomId === 'auriverde' || kingdomId === 'suryagarh') && (zone === 'tropical_rainforest' || zone === 'swamp')) {
    if (roll > 0.74) return 'jungle_broadleaf_rosette';
    if (roll > 0.56) return 'jungle_giant_fern';
  } else if ((kingdomId === 'fjellheim' || kingdomId === 'zlatogor') && (zone === 'taiga' || zone === 'tundra' || zone === 'mountain')) {
    if (roll > 0.74) return 'snow_berry_bush';
    if (roll > 0.58) return 'mountain_purple_flower_rock';
  }
  return assetId;
}

/**
 * Generates deterministic, non-overlapping, biome-accurate 3D voxel environment placements
 * for one 32x32 spatial cell.
 */
export function sampleEnvironmentCell(
  cellX: number,
  cellZ: number,
  options: SampleCellOptions
): CellAssetPlacement[] {
  ensureEnvironmentRegistryInitialized();

  const genConfig = getWorldGenerationConfig();
  if (genConfig.isFlatMode && !genConfig.superflatConfig.generateVegetation) {
    return [];
  }
  if (options.densityMultiplier <= 0) {
    return [];
  }

  const baseX = cellX * ENV_CELL_SIZE;
  const baseZ = cellZ * ENV_CELL_SIZE;
  const colCache = new Map<number, ReturnType<typeof getTerrainHeight>>();
  const getCachedTerrainCol = (bx: number, bz: number): ReturnType<typeof getTerrainHeight> => {
    const ck = packColumnKey(bx, bz);
    let col = colCache.get(ck);
    if (!col) {
      col = getTerrainHeight(bx, bz, options.season);
      colCache.set(ck, col);
    }
    return col;
  };

  // Evaluate cell center biome/geography to calibrate baseline slot budget
  const centerCol = getCachedTerrainCol(baseX + ENV_CELL_SIZE / 2, baseZ + ENV_CELL_SIZE / 2);
  const centerZone = resolveEnvironmentZone(
    centerCol.biome,
    centerCol.climate,
    centerCol.geo,
    centerCol.height,
    options.season
  );
  const centerProfile = getBiomeEnvironmentProfile(centerZone);

  const centerKf = sampleKingdomFieldAt(baseX + ENV_CELL_SIZE / 2, baseZ + ENV_CELL_SIZE / 2);
  const clampedDensity = Math.max(0.25, Math.min(1.6, options.densityMultiplier));
  const regionalBoost = 1.0 + Math.max(-0.15, Math.min(0.25, (centerKf.flowerRichness - 0.7) * 0.28));
  const slotCount = Math.round(centerProfile.baseSlotsPerCell * clampedDensity * regionalBoost);

  const structures = ModifiedBlocksIndex.getStructures(options.worldId, options.modifiedBlocks);
  const hasStructures = structures.length > 0;
  const modColSet = ModifiedBlocksIndex.getModifiedColumnSet(options.worldId, options.modifiedBlocks);

  const placements: CellAssetPlacement[] = [];
  const occupiedSpots: Array<{ x: number; z: number; r: number }> = [];

  const overlapsOccupied = (px: number, pz: number, pr: number): boolean => {
    for (let i = 0; i < occupiedSpots.length; i++) {
      const o = occupiedSpots[i];
      const dx = px - o.x;
      const dz = pz - o.z;
      const minD = pr + o.r;
      if (dx * dx + dz * dz < minD * minD) return true;
    }
    return false;
  };

  for (let slot = 0; slot < slotCount; slot++) {
    const rx = coordHash(cellX * 97 + slot, cellZ * 53 + slot * 3, 101);
    const rz = coordHash(cellX * 59 + slot * 7, cellZ * 89 + slot, 202);
    const wx = baseX + 0.5 + rx * (ENV_CELL_SIZE - 1);
    const wz = baseZ + 0.5 + rz * (ENV_CELL_SIZE - 1);

    const bx = Math.floor(wx);
    const bz = Math.floor(wz);

    // Organic clearing mask creates open paths & sunny clearings just like Reference C
    const cVal = clearingNoise(wx, wz);
    const localCol = getCachedTerrainCol(bx, bz);
    if (localCol.height < SEA_LEVEL_Y) continue;

    const zone = resolveEnvironmentZone(
      localCol.biome,
      localCol.climate,
      localCol.geo,
      localCol.height,
      options.season
    );
    const profile = getBiomeEnvironmentProfile(zone);

    if (cVal < profile.clearingThreshold) continue;

    const tierRoll = coordHash(bx, bz, 303 + slot);
    const assetRoll = coordHash(bx + slot, bz - slot, 404);
    const rotRoll = coordHash(bx * 3, bz * 5, 505 + slot);
    const scaleRoll = coordHash(bx * 7, bz * 2, 606 + slot);

    const localKf = sampleKingdomFieldAt(bx, bz);
    const midTierLimit = localKf.flowerRichness > 1.0 ? 0.54 : 0.44;
    const chosenEntry =
      tierRoll < 0.095
        ? pickWeightedEntry(profile.heroAssets, assetRoll)
        : tierRoll < midTierLimit
        ? pickWeightedEntry(profile.midAssets, assetRoll)
        : pickWeightedEntry(profile.groundAssets, assetRoll);

    const flavoredAssetId = applyKingdomPropFlavor(
      chosenEntry.id,
      localKf.dominantId,
      zone,
      localCol.biome.surfaceBlock,
      coordHash(bx + 19, bz - 23, 359 + slot)
    );
    const compiled = getCompiledEnvironmentAsset(flavoredAssetId) ?? getCompiledEnvironmentAsset(chosenEntry.id);
    if (!compiled) continue;
    const resolvedAssetId = getCompiledEnvironmentAsset(flavoredAssetId) ? flavoredAssetId : chosenEntry.id;

    const isFullBlockGrass = resolvedAssetId.startsWith('grass_');
    const px = isFullBlockGrass ? bx + 0.5 : wx;
    const pz = isFullBlockGrass ? bz + 0.5 : wz;

    const footprintR = compiled.meta.flatFootprintRadius;
    if (overlapsOccupied(px, pz, footprintR * 0.85)) continue;

    const check = isColumnValidForPlacement(
      px,
      pz,
      modColSet,
      options.season,
      isFullBlockGrass ? 0 : footprintR,
      profile.maxSlope,
      structures,
      localCol,
      colCache
    );
    if (!check.valid) continue;

    const scale = isFullBlockGrass
      ? 1.0
      : compiled.meta.minScale + (compiled.meta.maxScale - compiled.meta.minScale) * scaleRoll;
    // Cardinal 90° alignment for full-block grass carpets; 45° or free rotation for organic props
    const rotY = isFullBlockGrass
      ? Math.floor(rotRoll * 4) * (Math.PI / 2)
      : compiled.meta.subcategory === 'HollowLogs' || compiled.meta.category === 'GroundCover'
      ? Math.floor(rotRoll * 8) * (Math.PI / 4)
      : rotRoll * Math.PI * 2;

    placements.push(createPlacement(resolvedAssetId, px, check.y, pz, rotY, scale, slot));
    occupiedSpots.push({ x: px, z: pz, r: footprintR * 0.85 });

    // Companion micro-ecosystem clustering around Hero focal pieces (logs + mushrooms + ferns, stumps + clovers)
    if (chosenEntry.companions && chosenEntry.companions.length > 0) {
      for (let ci = 0; ci < chosenEntry.companions.length; ci++) {
        const comp = chosenEntry.companions[ci];
        const compChance = coordHash(bx + ci * 13, bz - ci * 17, 707);
        if (compChance > comp.chance) continue;

        const compCompiled = getCompiledEnvironmentAsset(comp.id);
        if (!compCompiled) continue;

        const ang = coordHash(bx + ci, bz + ci * 7, 808) * Math.PI * 2;
        const dist = comp.minR + coordHash(bx - ci * 5, bz + ci * 3, 909) * (comp.maxR - comp.minR);
        const compIsGrass = comp.id.startsWith('grass_');
        const rawCx = wx + Math.cos(ang) * dist;
        const rawCz = wz + Math.sin(ang) * dist;
        const cx = compIsGrass ? Math.floor(rawCx) + 0.5 : rawCx;
        const cz = compIsGrass ? Math.floor(rawCz) + 0.5 : rawCz;

        const compR = compCompiled.meta.flatFootprintRadius;
        if (overlapsOccupied(cx, cz, compR * 0.78)) continue;

        const compCheck = isColumnValidForPlacement(
          cx,
          cz,
          modColSet,
          options.season,
          compIsGrass ? 0 : compR,
          profile.maxSlope,
          structures,
          undefined,
          colCache
        );
        if (!compCheck.valid) continue;

        const compScale = compIsGrass
          ? 1.0
          : compCompiled.meta.minScale +
            (compCompiled.meta.maxScale - compCompiled.meta.minScale) *
              coordHash(Math.floor(cx), Math.floor(cz), 1010 + ci);

        const compRotY = compIsGrass
          ? Math.floor(coordHash(Math.floor(cx) * 5, Math.floor(cz) * 3, 1111 + ci) * 4) * (Math.PI / 2)
          : coordHash(Math.floor(cx) * 5, Math.floor(cz) * 3, 1111 + ci) * Math.PI * 2;

        placements.push(createPlacement(comp.id, cx, compCheck.y, cz, compRotY, compScale, 100 + ci));
        occupiedSpots.push({ x: cx, z: cz, r: compR * 0.78 });
      }
    }
  }

  // Dedicated Full-Block Grass Carpet pass: covers nearly all grass blocks across grassy biomes
  // in natural waves of short (baixa), medium (média), and tall (alta) PNG-textured grass.
  const centerGrassCfg = getGrassCarpetConfig(centerZone);
  if (centerGrassCfg.coverage > 0.01 || centerZone === 'mountain') {
    const occupiedBlocks = new Set<number>();
    for (let i = 0; i < occupiedSpots.length; i++) {
      const o = occupiedSpots[i];
      const ox = Math.floor(o.x);
      const oz = Math.floor(o.z);
      const span = o.r >= 0.72 ? 1 : 0;
      for (let dz = -span; dz <= span; dz++) {
        for (let dx = -span; dx <= span; dx++) {
          occupiedBlocks.add(packColumnKey(ox + dx, oz + dz));
        }
      }
    }

    const densityFactor = Math.min(1.05, Math.max(0.40, clampedDensity));
    const inv14 = 1.0 / 14.0;
    const inv18 = 1.0 / 18.0;

    for (let dz = 0; dz < ENV_CELL_SIZE; dz++) {
      const bz = baseZ + dz;

      // Row-cached macro-cell corner hashes for smoothFieldNoise(14.0, 1201) & (18.0, 1409)
      const z0p = Math.floor(bz * inv14);
      const fzp = bz * inv14 - z0p;
      const uzp = fzp * fzp * (3 - 2 * fzp);
      let lastX0p = 2147483647;
      let pN00 = 0, pN10 = 0, pN01 = 0, pN11 = 0;

      const z0h = Math.floor(bz * inv18);
      const fzh = bz * inv18 - z0h;
      const uzh = fzh * fzh * (3 - 2 * fzh);
      let lastX0h = 2147483647;
      let hN00 = 0, hN10 = 0, hN01 = 0, hN11 = 0;

      for (let dx = 0; dx < ENV_CELL_SIZE; dx++) {
        const bx = baseX + dx;
        const colKey = packColumnKey(bx, bz);
        if (occupiedBlocks.has(colKey)) continue;
        if (isInsideKingdomClearZone(bx, bz)) continue;
        if (hasStructures && isNearCampStructure(bx + 0.5, bz + 0.5, structures)) continue;
        if (modColSet !== null && modColSet.has(colKey)) {
          continue;
        }

        const localCol = getCachedTerrainCol(bx, bz);
        const h = localCol.height;
        if (h < SEA_LEVEL_Y) continue;
        if (h === SEA_LEVEL_Y && localCol.geo.isOcean && !localCol.geo.isBeach) continue;
        if (localCol.climate.slope > 0.52) continue;
        if (
          localCol.climate.eligibleForSnow ||
          (localCol.biome.snowProbability > 0.5 && localCol.climate.temperature <= 0.26)
        ) {
          continue;
        }
        if (!isSurfaceValidForMeadowGrass(localCol.biome.surfaceBlock)) continue;

        const zone = resolveEnvironmentZone(
          localCol.biome,
          localCol.climate,
          localCol.geo,
          h,
          options.season
        );
        const grassCfg = getGrassCarpetConfig(zone);
        if (grassCfg.coverage <= 0.01) continue;

        const x0p = Math.floor(bx * inv14);
        if (x0p !== lastX0p) {
          lastX0p = x0p;
          pN00 = treeCellHash(x0p, z0p, 1201);
          pN10 = treeCellHash(x0p + 1, z0p, 1201);
          pN01 = treeCellHash(x0p, z0p + 1, 1201);
          pN11 = treeCellHash(x0p + 1, z0p + 1, 1201);
        }
        const fxp = bx * inv14 - x0p;
        const uxp = fxp * fxp * (3 - 2 * fxp);
        const pNx0 = pN00 + (pN10 - pN00) * uxp;
        const pNx1 = pN01 + (pN11 - pN01) * uxp;
        const rawPatch = pNx0 + (pNx1 - pNx0) * uzp;

        const patchWave = Math.max(0, Math.min(1, (rawPatch - 0.5) * 1.6 + 0.5));
        const microRoll = treeCellHash(bx, bz, 1307);
        const effectiveCov = Math.min(0.92, grassCfg.coverage * densityFactor);
        const skipChance = Math.max(0.005, 1.0 - effectiveCov);
        if (microRoll < skipChance * (0.35 + 1.0 * (1.0 - patchWave))) continue;

        if (isSurfaceCarvedByCave(bx, h, bz, localCol.climate.temperature, localCol.climate.humidity, localCol.geo)) {
          continue;
        }
        if (!isProceduralAboveSurfaceAir(bx, h, bz, localCol.biome, localCol.climate, localCol.geo, options.season, true)) {
          continue;
        }

        // Smooth regional transition between short, medium, and tall grass
        const x0h = Math.floor(bx * inv18);
        if (x0h !== lastX0h) {
          lastX0h = x0h;
          hN00 = treeCellHash(x0h, z0h, 1409);
          hN10 = treeCellHash(x0h + 1, z0h, 1409);
          hN01 = treeCellHash(x0h, z0h + 1, 1409);
          hN11 = treeCellHash(x0h + 1, z0h + 1, 1409);
        }
        const fxh = bx * inv18 - x0h;
        const uxh = fxh * fxh * (3 - 2 * fxh);
        const hNx0 = hN00 + (hN10 - hN00) * uxh;
        const hNx1 = hN01 + (hN11 - hN01) * uxh;
        const rawHeightWave = hNx0 + (hNx1 - hNx0) * uzh;

        const heightWave = Math.max(0, Math.min(1, (rawHeightWave - 0.5) * 2.1 + 0.5));
        const heightField =
          heightWave * 0.76 +
          treeCellHash(bx * 3, bz * 5, 1511) * 0.24 +
          (grassCfg.tallBias - 0.5) * 0.34;

        let grassId = 'grass_medium';
        if (heightField < 0.35) {
          grassId = 'grass_short';
        } else if (heightField < 0.65) {
          grassId = 'grass_medium';
        } else {
          const tallVariant = treeCellHash(bx * 7, bz * 11, 1613);
          const preferYellowTips = centerKf.dominantId === 'westhaven' || centerKf.dominantId === 'valdeoro';
          const preferDenseTall =
            centerKf.dominantId === 'yunling' ||
            centerKf.dominantId === 'auriverde' ||
            centerKf.dominantId === 'suryagarh' ||
            centerKf.dominantId === 'ravenshire';
          if (grassCfg.allowYellowTips && tallVariant > (preferYellowTips ? 0.45 : 0.68)) {
            grassId = 'grass_yellow_tipped';
          } else if (grassCfg.allowDenseTall && tallVariant > (preferDenseTall ? 0.28 : 0.42)) {
            grassId = 'grass_dense_tall';
          } else if (tallVariant < 0.18) {
            grassId = 'grass_mixed_irregular';
          } else {
            grassId = 'grass_tall';
          }
        }

        const rotIdx = Math.floor(treeCellHash(bx * 13, bz * 17, 1717) * 4);
        const rotY = rotIdx * (Math.PI / 2);
        // Exact integer cos/sin for cardinal 90° grass rotations
        const cosR = rotIdx === 0 ? 1 : rotIdx === 2 ? -1 : 0;
        const sinR = rotIdx === 1 ? 1 : rotIdx === 3 ? -1 : 0;
        const hTint = fastMix01(bx * 13, bz * 17, rotIdx + 7);
        const hWarm = fastMix01(bz * 19, bx * 11, 37);
        const luma = 0.93 + hTint * 0.13;
        const warmShift = (hWarm - 0.5) * 0.045;

        placements.push({
          assetId: grassId,
          x: bx + 0.5,
          y: h + 1.0,
          z: bz + 0.5,
          rotY,
          scale: 1.0,
          cosR,
          sinR,
          rCol: luma + warmShift,
          gCol: luma + warmShift * 0.35,
          bCol: luma - warmShift * 0.65,
        });
      }
    }
  }

  return placements;
}
