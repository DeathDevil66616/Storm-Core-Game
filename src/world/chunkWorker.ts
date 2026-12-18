import {
  getTerrainHeight,
  CHUNK_SIZE,
  MIN_WORLD_Y,
  MAX_WORLD_Y,
  CHUNK_HEIGHT,
  SEA_LEVEL_Y,
  getBedrockZeroInternalY,
} from './procedural';
import {
  INFERNO_CONFIG,
  sampleInfernoColumn,
  evaluateInfernoVoxel,
  getProceduralInfernoFireDisplayY,
} from './inferno';
import {
  calculatePhysicalTerrainHeight,
  getGlobalClimateInto,
  getGlobalGeographyInto,
} from './climate';
import { hasCascadeWaterfallAt } from './terrainGeography';
import { classifyBiome, resolveCoastalShoreSubstrate, BiomeState } from './biomes';
import { getGeologicalRock, resolveSubmergedStratigraphy } from './geology';
import {
  collectRegionalPrimitivesForBox,
  buildColumnSubterraneanProfileInto,
  sampleColumnCaveNoiseInto,
  evaluateSubterraneanVoxel,
  evaluateCaveAtPoint,
} from './caves';
import { getTreeAt, getGroundFloraAt, getBambooStalkHeight, treeCellHash } from './vegetation';
import { isCorpsePartBlock, getBlockId } from './BlockRegistry';
import { setWorldSeed, getWorldSeed } from './seed';
import { getWorldGenerationConfig, setWorldGenerationConfig } from './WorldSettings';
import {
  ID_TORCH,
  ID_WATER,
  ID_STONE,
  ID_BEDROCK,
  ID_DIRT,
  ID_GRASS,
  ID_SNOW_BLOCK,
  ID_ICE,
  ID_LAVA,
  ID_ABYSSAL_CRYSTAL,
  ID_SULFUR_LIQUID,
  ID_FIRE,
  ID_ABYSSAL_GRASS_BLOCK,
  ID_CRIMSON_GRASS_BLOCK,
  ID_VOLCANO_ERUPTING_LAVA,
  ID_BLOOD,
  ID_BAMBOO,
  ID_CAMPFIRE,
  IS_CUBIC_EMPTY_OR_FLORA,
  IS_WATER,
  IS_LAVA,
  IS_PORTAL_BLOCK,
  IS_LEAF_BLOCK,
  IS_SOLID_AO,
  IS_VOID_FACE,
  MAX_COLUMNS,
  colSurfaceY,
  colSurfaceBlock,
  colSubsurfaceBlock,
  colSubsoilBlock,
  colRockBlock,
  colFlora,
  colTemp,
  colHumidity,
  colPrecip,
  colTreeDensity,
  colCascadeWater,
  colBiomes,
  reusableGeoGrid,
  reusableCaveGrid,
  reusableInfernoGrid,
  reusableWarpXGrid,
  reusableWarpZGrid,
  reusableRoughnessGrid,
  reusableBorderIce,
  workerScratchClimate,
  workerScratchCaveNoise,
  workerProceduralFireCoords,
  workerProceduralCorpseCoords,
  workerCrystalVoxelCoords,
  workerPortalVoxelCoords,
  workerTorchLightSources,
  pushWorkerTorchLight,
  reusableBorderColReady,
  colLavaTopWy,
  vtxLavaWy,
  vtxLavaHDist,
  vtxLavaSrcLx,
  vtxLavaSrcLz,
  slicePackedIndices,
  workerBufs,
  geomCounters,
  waterCounters,
  portalCounters,
  crystalCounters,
  resetStep6GeometryCounters,
  ensureSliceMaskCapacity,
  ensureActiveViCapacity,
  ensureLeafVoxelCapacity,
  ensureTorchCapacity,
  getAbyssalCrystalLightColor,
  applyBlockTileOverrides,
  applyCustomModelsUpdate,
  applyVegetationDefinitionsUpdate,
} from './worker/WorkerConstantsAndBuffers';
import {
  generateFarSilhouetteChunk,
  type WorkerPersistedChunkInput,
} from './worker/HorizonSilhouetteMesher';
import {
  step6Bounds,
  buildStep6MaskAxis0,
  buildStep6MaskAxis1,
  buildStep6MaskAxis2,
  emitStep6GreedyQuads,
} from './worker/GreedyVoxelMesher';
import { extractWaterMesh } from './worker/WaterMeshExtractor';
import { extractPortalMesh, extractCrystalMesh } from './worker/PortalAndCrystalMesher';
import { extractFloraAndCustomModels } from './worker/FloraAndModelMesher';
import { computeConservativeOcclusionData } from './worker/ChunkOcclusionBuilder';
import { buildSubChunkSectionsAndBboxes } from './worker/SubChunkPartitioner';

export {
  isProceduralBotanicalBlock,
  resolveWorkerRenderable,
  isCustom3DModelBlock,
  type WorkerRenderType,
  type WorkerRenderableResolution,
} from './worker/WorkerConstantsAndBuffers';

// Bounded set to track cancelled worker requests without unbounded memory growth
const MAX_CANCELLED_REQS = 2048;
const cancelledReqs = new Set<number>();

function markReqCancelled(reqId: number): void {
  if (cancelledReqs.has(reqId)) {
    cancelledReqs.delete(reqId);
  } else if (cancelledReqs.size >= MAX_CANCELLED_REQS) {
    const oldest = cancelledReqs.values().next().value;
    if (oldest !== undefined) {
      cancelledReqs.delete(oldest);
    }
  }
  cancelledReqs.add(reqId);
}

/**
 * High-performance terrain and geometry generator.
 *
 * Implements full column data caching, branch-free active slice population,
 * pre-allocated typed geometry buffers, torch spatial pruning, and zero JS array allocations.
 */
export function generateAndMeshChunk(
  cx: number,
  cz: number,
  lod: number = 1,
  modifiedBlocks?: Record<string, number | string>,
  greedyMeshing: boolean = true,
  persistedChunk?: WorkerPersistedChunkInput,
  isInferno: boolean = false,
  floraClusters?: Record<string, [number, number, number, number]>,
  vegetationEnabled: boolean = true,
  spanChunks: number = 1,
  distantVegetationDensity: number = 1.0
) {
  if (!isInferno && lod >= 8) {
    return generateFarSilhouetteChunk(
      cx,
      cz,
      lod,
      persistedChunk,
      spanChunks,
      distantVegetationDensity
    );
  }
  if (isInferno && lod >= 8) {
    lod = 4;
  }
  const t0 = performance.now();
  const worldSeed = getWorldSeed();
  const bedrockY = getBedrockZeroInternalY();
  const hasPersisted =
    !isInferno &&
    !!(
      persistedChunk &&
      persistedChunk.surfaceY &&
      persistedChunk.surfaceY.length === 4096
    );

  const startX = cx * CHUNK_SIZE;
  const startZ = cz * CHUNK_SIZE;
  const dimsX = Math.floor(CHUNK_SIZE / lod);
  const dimsZ = Math.floor(CHUNK_SIZE / lod);
  const gridBaseWorldY = Math.floor(MIN_WORLD_Y / lod) * lod;
  const gridYOffset = gridBaseWorldY - MIN_WORLD_Y;
  const totalDimsY = Math.floor(CHUNK_HEIGHT / lod) + 2;

  // =========================================================================
  // STEP 1: 2D GENERATION SAMPLE FIELD WITH 1-BLOCK BORDER
  // =========================================================================
  const gridStrideX = dimsX + 2;
  const gridStrideZ = dimsZ + 2;
  const gridSize = gridStrideX * gridStrideZ;
  if (workerBufs.reusableHeightGrid.length < gridSize) {
    workerBufs.reusableHeightGrid = new Float32Array(gridSize);
  }
  const heightGrid = workerBufs.reusableHeightGrid;

  let minChunkCaveY = Infinity;
  let minSurfaceHeight = Infinity;
  let maxSurfaceHeight = -Infinity;
  let minInfernoFloorDisplayY = 0;
  let maxInfernoFloorFeatureDisplayY = -520;
  let minInfernoCeilingBottomDisplayY = 0;
  let chunkHasInfernoPillarOrSkull = false;
  let hasIslandOrModLava = false;
  let hasElevatedLava = false;
  let maxChunkLavaWy = -32000;
  const oceanLavaWy = bedrockY + INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y;
  colLavaTopWy.fill(-32000, 0, gridSize);

  if (isInferno) {
    for (let lz = -1; lz <= dimsZ; lz++) {
      const rowOffset = (lz + 1) * gridStrideX;
      const wz = startZ + lz * lod;
      for (let lx = -1; lx <= dimsX; lx++) {
        const wx = startX + lx * lod;
        const gIdx = rowOffset + (lx + 1);
        const infCol = sampleInfernoColumn(wx, wz, worldSeed);
        reusableInfernoGrid[gIdx] = infCol;
        if (!infCol.isOutsideInfernoPerimeter && !infCol.isOuterContainmentWall && (lx === -1 || lx === dimsX || lz === -1 || lz === dimsZ)) {
          colLavaTopWy[gIdx] = oceanLavaWy;
          hasIslandOrModLava = true;
          if (oceanLavaWy > maxChunkLavaWy) maxChunkLavaWy = oceanLavaWy;
        }
        if (
          infCol.inSkullFortressBounds &&
          (lx === -1 || lx === dimsX || lz === -1 || lz === dimsZ) &&
          evaluateInfernoVoxel(wx, INFERNO_CONFIG.SKULL_FORTRESS.baseDisplayY, wz, worldSeed, infCol) === ID_LAVA
        ) {
          const skLavaWy = bedrockY + INFERNO_CONFIG.SKULL_FORTRESS.baseDisplayY;
          colLavaTopWy[gIdx] = skLavaWy;
          hasIslandOrModLava = true;
          hasElevatedLava = true;
          if (skLavaWy > maxChunkLavaWy) maxChunkLavaWy = skLavaWy;
        }

        if (infCol.floorSurfaceDisplayY < minInfernoFloorDisplayY) {
          minInfernoFloorDisplayY = infCol.floorSurfaceDisplayY;
        }
        const topFeat = Math.max(
          infCol.floorSurfaceDisplayY + 1,
          infCol.featureTopDisplayY,
          infCol.hasNaturalArch ? infCol.archTopDisplayY : -520,
          INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y
        );
        if (topFeat > maxInfernoFloorFeatureDisplayY) {
          maxInfernoFloorFeatureDisplayY = topFeat;
        }
        if (infCol.ceilingBottomDisplayY < minInfernoCeilingBottomDisplayY) {
          minInfernoCeilingBottomDisplayY = infCol.ceilingBottomDisplayY;
        }
        if (infCol.hasColossalPillar || infCol.inSkullFortressBounds) {
          chunkHasInfernoPillarOrSkull = true;
        }

        if (lx >= 0 && lx < dimsX && lz >= 0 && lz < dimsZ) {
          const colIdx = lz * dimsX + lx;
          colSurfaceY[colIdx] = bedrockY + infCol.floorSurfaceDisplayY;
          colFlora[colIdx] = infCol.floraBlockId;
        }
      }
    }
    minSurfaceHeight = bedrockY + INFERNO_CONFIG.BOTTOM_DISPLAY_Y;
    maxSurfaceHeight = bedrockY;
  } else {
    const step1GenConfig = getWorldGenerationConfig();
    const evaluateCavesInChunk =
      lod <= 2 && (!step1GenConfig.isFlatMode || step1GenConfig.superflatConfig.generateCaves);
    const minSampleWx = startX - lod;
    const maxSampleWx = startX + dimsX * lod;
    const minSampleWz = startZ - lod;
    const maxSampleWz = startZ + dimsZ * lod;
    const regionalCaves = evaluateCavesInChunk
      ? collectRegionalPrimitivesForBox(minSampleWx, maxSampleWx, minSampleWz, maxSampleWz)
      : { chambers: [], passages: [], fissures: [], entrances: [] };

    for (let lz = -1; lz <= dimsZ; lz++) {
      const rowOffset = (lz + 1) * gridStrideX;
      const wz = startZ + lz * lod;

      for (let lx = -1; lx <= dimsX; lx++) {
        const wx = startX + lx * lod;
        const gIdx = rowOffset + (lx + 1);
        const geo = reusableGeoGrid[gIdx];
        getGlobalGeographyInto(wx, wz, geo);

        let surfH: number;
        if (hasPersisted && lx >= 0 && lx < dimsX && lz >= 0 && lz < dimsZ) {
          const pColIdx = (lz * lod) * 64 + (lx * lod);
          surfH = persistedChunk!.surfaceY[pColIdx];
        } else {
          surfH = calculatePhysicalTerrainHeight(wx, wz, geo);
        }
        heightGrid[gIdx] = surfH;

        const roundSurfH = Math.round(surfH);
        if ((lx < 0 || lx >= dimsX || lz < 0 || lz >= dimsZ) && roundSurfH < SEA_LEVEL_Y) {
          getGlobalClimateInto(wx, wz, 'summer', roundSurfH, 0, geo, workerScratchClimate);
          reusableBorderIce[gIdx] =
            workerScratchClimate.eligibleForSurfaceIce || workerScratchClimate.temperature <= 0.26 ? 1 : 0;
        } else {
          reusableBorderIce[gIdx] = 0;
        }

        const caveProf = reusableCaveGrid[gIdx];
        if (evaluateCavesInChunk) {
          buildColumnSubterraneanProfileInto(
            wx,
            wz,
            roundSurfH,
            geo,
            regionalCaves.chambers,
            regionalCaves.passages,
            regionalCaves.fissures,
            regionalCaves.entrances,
            caveProf
          );
          if (caveProf.hasCaves) {
            sampleColumnCaveNoiseInto(wx, wz, workerScratchCaveNoise);
            reusableWarpXGrid[gIdx] = workerScratchCaveNoise.warpX;
            reusableWarpZGrid[gIdx] = workerScratchCaveNoise.warpZ;
            reusableRoughnessGrid[gIdx] = workerScratchCaveNoise.roughness;
            const effMinCaveY = lod === 1 ? caveProf.minCaveY : Math.max(caveProf.minCaveY, roundSurfH - 24);
            if (effMinCaveY < minChunkCaveY) {
              minChunkCaveY = effMinCaveY;
            }
          }
        } else {
          caveProf.hasCaves = false;
        }
      }
    }

    // =========================================================================
    // STEP 2: COMPACT COLUMN DATA CACHE POPULATION (100% SYNCHRONIZED WITH PROCEDURAL.TS)
    // =========================================================================
    const step2GenConfig = getWorldGenerationConfig();
    const step2IsFlatMode = step2GenConfig.isFlatMode;
    const step2FlatCfg = step2GenConfig.superflatConfig;
    const flatSurfBlockId = step2IsFlatMode ? getBlockId(step2FlatCfg.surfaceBlock || 'sc:grass_block') : 0;
    const flatSubBlockId = step2IsFlatMode ? getBlockId(step2FlatCfg.subsoilBlock || 'sc:dirt') : 0;
    const flatDeepBlockId = step2IsFlatMode ? getBlockId(step2FlatCfg.deepBlock || 'sc:stone') : 0;
    const flatAllowTrees = !step2IsFlatMode || step2FlatCfg.generateTrees;

    for (let lz = 0; lz < dimsZ; lz++) {
      const colRowOffset = lz * dimsX;
      const wz = startZ + lz * lod;
      const gridRow = (lz + 1) * gridStrideX;

      for (let lx = 0; lx < dimsX; lx++) {
        const colIdx = colRowOffset + lx;
        const wx = startX + lx * lod;
        const gIdx = gridRow + (lx + 1);
        const surfH = heightGrid[gIdx];
        const roundSurfH = Math.round(surfH);
        colSurfaceY[colIdx] = roundSurfH;

        if (roundSurfH < minSurfaceHeight) minSurfaceHeight = roundSurfH;
        if (roundSurfH > maxSurfaceHeight) maxSurfaceHeight = roundSurfH;

        const hE = heightGrid[gridRow + (lx + 2)];
        const hW = heightGrid[gridRow + lx];
        const hS = heightGrid[(lz + 2) * gridStrideX + (lx + 1)];
        const hN = heightGrid[lz * gridStrideX + (lx + 1)];
        const dx = (hE - hW) / (2 * lod);
        const dz = (hS - hN) / (2 * lod);
        const slope = Math.min(1.0, Math.hypot(dx, dz) * 0.5);

        const geo = reusableGeoGrid[gIdx];
        getGlobalClimateInto(wx, wz, 'summer', roundSurfH, slope, geo, workerScratchClimate);
        const biome = classifyBiome(workerScratchClimate, roundSurfH);
        const temp = workerScratchClimate.temperature;
        const humidity = workerScratchClimate.humidity;
        const precip = workerScratchClimate.precipitation;

        const isCascadeCol =
          !step2IsFlatMode &&
          roundSurfH >= 3 &&
          hasCascadeWaterfallAt(wx, wz, roundSurfH, slope, geo, humidity)
            ? 1
            : 0;
        colCascadeWater[colIdx] = isCascadeCol;

        colTemp[colIdx] = temp;
        colHumidity[colIdx] = humidity;
        colPrecip[colIdx] = precip;
        colTreeDensity[colIdx] = flatAllowTrees && !isCascadeCol ? biome.treeDensity : 0;
        colBiomes[colIdx] = biome;
        reusableBorderIce[gIdx] =
          roundSurfH < SEA_LEVEL_Y && (workerScratchClimate.eligibleForSurfaceIce || temp <= 0.26) ? 1 : 0;

        if (hasPersisted) {
          const pColIdx = (lz * lod) * 64 + (lx * lod);
          colSurfaceBlock[colIdx] = persistedChunk!.surfaceBlock[pColIdx];
          colSubsurfaceBlock[colIdx] = persistedChunk!.subsurfaceBlock[pColIdx];
          colSubsoilBlock[colIdx] = persistedChunk!.subsoilBlock[pColIdx];
          colRockBlock[colIdx] = persistedChunk!.rockBlock[pColIdx];
          colFlora[colIdx] = persistedChunk!.floraBlock[pColIdx];
          continue;
        }

        let surfBlockId: number;
        let subBlockId: number;
        let subsoilBlockId: number;

        if (step2IsFlatMode) {
          colSurfaceBlock[colIdx] = flatSurfBlockId;
          colSubsurfaceBlock[colIdx] = flatSubBlockId;
          colSubsoilBlock[colIdx] = flatDeepBlockId;
          colRockBlock[colIdx] = flatDeepBlockId;
          if (step2FlatCfg.generateVegetation) {
            const floraStr = getGroundFloraAt(wx, roundSurfH, wz, flatSurfBlockId, biome);
            colFlora[colIdx] = floraStr ? getBlockId(floraStr) : 0;
          } else {
            colFlora[colIdx] = 0;
          }
        } else {
          let subStratRockBlock: string | null = null;
          if (roundSurfH < SEA_LEVEL_Y) {
            const subStrat = resolveSubmergedStratigraphy(
              wx,
              wz,
              roundSurfH,
              slope,
              geo.isOcean,
              geo.riverInfluence,
              geo.lakeInfluence
            );
            surfBlockId = getBlockId(subStrat.surfaceBlock);
            subBlockId = getBlockId(subStrat.subsurfaceBlock);
            subsoilBlockId = getBlockId(subStrat.subsoilBlock);
            subStratRockBlock = subStrat.rockBlock;
          } else if (roundSurfH === SEA_LEVEL_Y && (geo.isBeach || geo.isOcean)) {
            const shore = resolveCoastalShoreSubstrate(wx, wz, geo.riverInfluence);
            surfBlockId = getBlockId(shore.surfaceBlock);
            subBlockId = getBlockId(shore.subsurfaceBlock);
            subsoilBlockId = getBlockId(shore.subsoilBlock);
          } else if (slope > 0.52) {
            surfBlockId = ID_STONE;
            subBlockId = ID_STONE;
            subsoilBlockId = ID_STONE;
          } else if (workerScratchClimate.eligibleForSnow || (biome.snowProbability > 0.50 && temp <= 0.26)) {
            surfBlockId = ID_SNOW_BLOCK;
            subBlockId = ID_DIRT;
            subsoilBlockId = getBlockId(biome.deepBlock);
          } else {
            surfBlockId = getBlockId(biome.surfaceBlock);
            subBlockId = getBlockId(biome.subsurfaceBlock);
            subsoilBlockId = getBlockId(biome.deepBlock);
          }

          colSurfaceBlock[colIdx] = surfBlockId;
          colSubsurfaceBlock[colIdx] = subBlockId;
          colSubsoilBlock[colIdx] = subsoilBlockId;

          const isArid = biome.family === 'Hot Desert' || biome.family === 'Tropical Savanna / Cerrado';
          const isRedArid = biome.biome.includes('red');
          if (roundSurfH < -20 && geo.isOcean) {
            colRockBlock[colIdx] = getBlockId(subStratRockBlock!);
          } else {
            colRockBlock[colIdx] = getBlockId(getGeologicalRock(wx, roundSurfH - 17, wz, isArid, isRedArid));
          }

          if (isCascadeCol) {
            colFlora[colIdx] = 0;
          } else {
            const floraStr = getGroundFloraAt(wx, roundSurfH, wz, surfBlockId, biome);
            colFlora[colIdx] = floraStr ? getBlockId(floraStr) : 0;
          }
        }
      }
    }
  }

  const t1 = performance.now();

  // =========================================================================
  // STEP 3: VERTICAL ACTIVE WINDOW DETERMINATION & SINGLE-PASS MODIFIED BLOCKS FILTER
  // =========================================================================
  const genConfig = getWorldGenerationConfig();
  const isFlatMode = genConfig.isFlatMode;
  const flatCfg = genConfig.superflatConfig;
  const allowNaturalWater = !isInferno && (!isFlatMode || flatCfg.generateWater);
  const allowTrees = !isInferno && (!isFlatMode || flatCfg.generateTrees);
  const effectiveVegetationEnabled =
    isInferno || (vegetationEnabled && (!isFlatMode || flatCfg.generateVegetation));
  const step3FlatSurfBlockId = isFlatMode ? getBlockId(flatCfg.surfaceBlock || 'sc:grass_block') : 0;
  const step3FlatSubBlockId = isFlatMode ? getBlockId(flatCfg.subsoilBlock || 'sc:dirt') : 0;
  const step3FlatDeepBlockId = isFlatMode ? getBlockId(flatCfg.deepBlock || 'sc:stone') : 0;
  const step3FlatSurfThick = Math.max(1, flatCfg.surfaceThickness);
  const step3FlatSubThick = Math.max(0, flatCfg.subsoilThickness);
  const step3FlatDeepThick = Math.max(1, flatCfg.deepThickness);
  const step3FlatHasBedrock = flatCfg.hasBedrockFloor;

  let minActiveWorldY: number;
  let maxActiveWorldY: number;

  if (isInferno) {
    minActiveWorldY = bedrockY + INFERNO_CONFIG.BOTTOM_DISPLAY_Y;
    maxActiveWorldY = bedrockY - 1;
  } else {
    minActiveWorldY = minSurfaceHeight - 4;
    if (minChunkCaveY < minActiveWorldY) {
      minActiveWorldY = minChunkCaveY - 2;
    }
    maxActiveWorldY = maxSurfaceHeight + (lod >= 4 ? 20 : 16);

    if (allowNaturalWater && minSurfaceHeight <= SEA_LEVEL_Y) {
      if (maxActiveWorldY < SEA_LEVEL_Y + 2) {
        maxActiveWorldY = SEA_LEVEL_Y + 2;
      }
      if (minActiveWorldY > -4) {
        minActiveWorldY = -4;
      }
    }
  }

  let hasModifiedWater = false;
  const localModBlocks: Array<{ wx: number; wy: number; wz: number; bType: number }> = [];
  if (modifiedBlocks) {
    const minSearchX = startX - 13;
    const maxSearchX = startX + CHUNK_SIZE + 13;
    const minSearchZ = startZ - 13;
    const maxSearchZ = startZ + CHUNK_SIZE + 13;
    for (const key of Object.keys(modifiedBlocks)) {
      const c1 = key.indexOf(',');
      const c2 = key.indexOf(',', c1 + 1);
      if (c1 === -1 || c2 === -1) continue;
      const wx = Number(key.slice(0, c1));
      const wz = Number(key.slice(c2 + 1));
      if (wx < minSearchX || wx > maxSearchX || wz < minSearchZ || wz > maxSearchZ) continue;
      const wy = Number(key.slice(c1 + 1, c2));
      if (isInferno && wy > bedrockY + 2) continue;
      if (!isInferno && wy < bedrockY - 2) continue;
      const rawVal = modifiedBlocks[key];
      const bType = typeof rawVal === 'number' ? rawVal : getBlockId(rawVal);
      if (IS_WATER[bType]) hasModifiedWater = true;
      localModBlocks.push({ wx, wy, wz, bType });

      if (
        wx >= startX - 2 &&
        wx <= startX + CHUNK_SIZE + 2 &&
        wz >= startZ - 2 &&
        wz <= startZ + CHUNK_SIZE + 2
      ) {
        if (wy - 2 < minActiveWorldY) minActiveWorldY = wy - 2;
        if (wy + 2 > maxActiveWorldY) maxActiveWorldY = wy + 2;
      }
    }
  }

  let localFloraClusters: Map<string, [number, number, number, number]> | null = null;
  if (floraClusters && lod < 4 && (isInferno || effectiveVegetationEnabled)) {
    for (const key of Object.keys(floraClusters)) {
      const c1 = key.indexOf(',');
      const c2 = key.indexOf(',', c1 + 1);
      if (c1 === -1 || c2 === -1) continue;
      const wx = Number(key.slice(0, c1));
      const wz = Number(key.slice(c2 + 1));
      if (wx < startX || wx >= startX + CHUNK_SIZE || wz < startZ || wz >= startZ + CHUNK_SIZE) continue;
      const wy = Number(key.slice(c1 + 1, c2));
      if (isInferno && wy > bedrockY + 2) continue;
      if (!isInferno && wy < bedrockY - 2) continue;
      if (!localFloraClusters) localFloraClusters = new Map();
      localFloraClusters.set(key, floraClusters[key]);
      if (wy - 2 < minActiveWorldY) minActiveWorldY = wy - 2;
      if (wy + 2 > maxActiveWorldY) maxActiveWorldY = wy + 2;
    }
  }

  if (isInferno) {
    minActiveWorldY = Math.max(MIN_WORLD_Y, bedrockY + INFERNO_CONFIG.BOTTOM_DISPLAY_Y);
    maxActiveWorldY = Math.min(MAX_WORLD_Y, bedrockY - 1);
  } else {
    minActiveWorldY = Math.max(bedrockY, Math.floor(minActiveWorldY) - 2);
    maxActiveWorldY = Math.min(MAX_WORLD_Y, Math.ceil(maxActiveWorldY) + 2);
  }

  const minLy = Math.max(0, Math.floor((minActiveWorldY - gridBaseWorldY) / lod));
  const maxLy = Math.min(totalDimsY - 1, Math.floor((maxActiveWorldY - gridBaseWorldY) / lod) + 1);
  const activeLayers = maxLy - minLy + 1;

  // =========================================================================
  // STEP 4: COMPACT ACTIVE SLICE POPULATION (NATURAL 3D TERRAIN & SUBTERRANEAN GEOLOGY)
  // =========================================================================
  const strideY = dimsX;
  const strideZ = dimsX * activeLayers;
  const sliceLen = dimsX * activeLayers * dimsZ;
  if (workerBufs.reusableActiveSlice.length < sliceLen) {
    workerBufs.reusableActiveSlice = new Uint16Array(Math.max(workerBufs.reusableActiveSlice.length * 2, sliceLen));
  } else {
    workerBufs.reusableActiveSlice.fill(0, 0, sliceLen);
  }
  const activeSlice = workerBufs.reusableActiveSlice;

  if (workerBufs.reusableLayerHasVoid.length < activeLayers + 2) {
    workerBufs.reusableLayerHasVoid = new Uint8Array(activeLayers + 64);
  } else {
    workerBufs.reusableLayerHasVoid.fill(0, 0, activeLayers + 2);
  }
  const layerHasVoid = workerBufs.reusableLayerHasVoid;

  if (workerBufs.reusableLayerHasBlocks.length < activeLayers + 2) {
    workerBufs.reusableLayerHasBlocks = new Uint8Array(activeLayers + 64);
  } else {
    workerBufs.reusableLayerHasBlocks.fill(0, 0, activeLayers + 2);
  }
  const layerHasBlocks = workerBufs.reusableLayerHasBlocks;

  if (workerBufs.reusableLayerBlockDiff.length < activeLayers + 4) {
    workerBufs.reusableLayerBlockDiff = new Int32Array(activeLayers + 64);
    workerBufs.reusableLayerVoidDiff = new Int32Array(activeLayers + 64);
  } else {
    workerBufs.reusableLayerBlockDiff.fill(0, 0, activeLayers + 4);
    workerBufs.reusableLayerVoidDiff.fill(0, 0, activeLayers + 4);
  }
  const layerBlockDiff = workerBufs.reusableLayerBlockDiff;
  const layerVoidDiff = workerBufs.reusableLayerVoidDiff;

  const totalBorderCols = 2 * (dimsZ + 2) + 2 * dimsX;
  reusableBorderColReady.fill(0, 0, totalBorderCols);
  const borderNeededSize = totalBorderCols * activeLayers;
  if (workerBufs.reusableBorderSlice.length < borderNeededSize) {
    workerBufs.reusableBorderSlice = new Uint16Array(Math.max(workerBufs.reusableBorderSlice.length * 2, borderNeededSize + 4096));
  }
  const borderColReady = reusableBorderColReady;
  const borderSlice = workerBufs.reusableBorderSlice;

  let hasAnyWaterInChunk = (allowNaturalWater && minSurfaceHeight < SEA_LEVEL_Y) || hasModifiedWater;
  let minWaterLyInChunk =
    allowNaturalWater && minSurfaceHeight < SEA_LEVEL_Y
      ? Math.max(minLy, Math.floor((minSurfaceHeight - gridBaseWorldY) / lod))
      : maxLy + 1;
  let maxWaterLyInChunk =
    allowNaturalWater && minSurfaceHeight < SEA_LEVEL_Y
      ? Math.min(maxLy, Math.floor((SEA_LEVEL_Y - gridBaseWorldY) / lod) + 1)
      : minLy - 1;

  let leafVoxelCount = 0;
  workerProceduralFireCoords.length = 0;
  workerProceduralCorpseCoords.length = 0;
  workerCrystalVoxelCoords.length = 0;
  const proceduralFireCoords = workerProceduralFireCoords;
  const proceduralCorpseCoords = workerProceduralCorpseCoords;
  const crystalVoxelCoords = workerCrystalVoxelCoords;

  if (isInferno) {
    layerHasVoid.fill(1, 0, activeLayers + 2);

    const oceanTopLy = Math.min(
      maxLy,
      Math.floor((bedrockY + INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y + lod - gridBaseWorldY) / lod)
    );

    for (let lz = 0; lz < dimsZ; lz++) {
      const zSliceOffset = lz * strideZ;
      const gridRow = (lz + 1) * gridStrideX;
      const wz = startZ + lz * lod;

      for (let lx = 0; lx < dimsX; lx++) {
        const colBase = lx + zSliceOffset;
        const gIdx = gridRow + (lx + 1);
        const wx = startX + lx * lod;
        const infCol = reusableInfernoGrid[gIdx];

        if (infCol.isOutsideInfernoPerimeter) {
          continue;
        }

        if (infCol.isOuterContainmentWall) {
          for (let ly = minLy; ly <= maxLy; ly++) {
            const wy = gridBaseWorldY + ly * lod;
            const relLy = ly - minLy;
            const sliceIdx = colBase + relLy * strideY;
            if (wy < bedrockY) {
              const infBlk = evaluateInfernoVoxel(wx, wy - bedrockY, wz, worldSeed, infCol);
              activeSlice[sliceIdx] = infBlk;
              if (infBlk !== 0) layerHasBlocks[relLy] = 1;
            }
          }
        } else {
          const isFastOceanCol =
            !infCol.isCentralIsland &&
            !infCol.inSkullFortressBounds &&
            (!infCol.hasIsland || infCol.islandBottomDisplayY > INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y);
          const botShellTopDispY = infCol.bottomContainmentTopDisplayY;

          for (let ly = minLy; ly <= oceanTopLy; ly++) {
            const wy = gridBaseWorldY + ly * lod;
            const relLy = ly - minLy;
            const sliceIdx = colBase + relLy * strideY;
            if (wy < bedrockY) {
              const dispY = wy - bedrockY;
              const infBlk =
                isFastOceanCol && dispY > botShellTopDispY && dispY <= INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y
                  ? ID_LAVA
                  : evaluateInfernoVoxel(wx, dispY, wz, worldSeed, infCol);
              activeSlice[sliceIdx] = infBlk;
              if (infBlk !== 0) layerHasBlocks[relLy] = 1;
              if (IS_LAVA[infBlk] === 1) {
                colLavaTopWy[gIdx] = wy;
                hasIslandOrModLava = true;
                if (wy > maxChunkLavaWy) maxChunkLavaWy = wy;
                if (wy > oceanLavaWy) hasElevatedLava = true;
              }
            }
          }

          if (infCol.hasIsland) {
            const islBotWy = bedrockY + infCol.islandBottomDisplayY - lod;
            const topFeatureDisplayY = infCol.inSkullFortressBounds
              ? Math.max(infCol.floorSurfaceDisplayY + 2 * lod, INFERNO_CONFIG.SKULL_FORTRESS.topDisplayY + 2 * lod)
              : Math.max(infCol.floorSurfaceDisplayY + 2 * lod, infCol.featureTopDisplayY + lod);
            const islTopWy = bedrockY + topFeatureDisplayY;
            const islMinLy = Math.max(
              oceanTopLy + 1,
              Math.floor((islBotWy - gridBaseWorldY) / lod)
            );
            const islMaxLy = Math.min(
              maxLy,
              Math.floor((islTopWy - gridBaseWorldY) / lod)
            );

            const fType = infCol.featureType;
            const canFastFillIslandBody =
              lod === 1 &&
              !infCol.isCentralIsland &&
              !infCol.inSkullFortressBounds;

            if (canFastFillIslandBody) {
              const surfDispY = infCol.floorSurfaceDisplayY;
              const botDispY = infCol.islandBottomDisplayY;
              const subRockDispY = infCol.subFloorRockDisplayY;
              const surfBlk = infCol.surfaceBlockId;
              const subBlk = infCol.subsurfaceBlockId;
              const deepBlk = infCol.deepBlockId;
              const bodyTopDispY =
                fType === 'crystal_spire'
                  ? surfDispY - 15
                  : fType === 'obsidian_spire'
                    ? surfDispY - 10
                    : fType === 'sulfur_pool_feature' || fType === 'blood_pool_feature'
                      ? surfDispY - 7
                      : fType === 'bone_rib'
                        ? surfDispY - 3
                        : surfDispY;
              const surfMinDispY =
                surfBlk === ID_ABYSSAL_GRASS_BLOCK || surfBlk === ID_CRIMSON_GRASS_BLOCK
                  ? surfDispY
                  : surfDispY - 1;

              const bodyMinLy = Math.max(islMinLy, bedrockY + botDispY - gridBaseWorldY);
              const bodyMaxLy = Math.min(islMaxLy, bedrockY + bodyTopDispY - gridBaseWorldY);

              for (let ly = bodyMinLy; ly <= bodyMaxLy; ly++) {
                const dispY = gridBaseWorldY + ly - bedrockY;
                const relLy = ly - minLy;
                activeSlice[colBase + relLy * strideY] =
                  dispY >= surfMinDispY ? surfBlk : dispY >= subRockDispY ? subBlk : deepBlk;
                layerHasBlocks[relLy] = 1;
              }

              if (fType === 'none') {
                if (infCol.floraBlockId > 0) {
                  const floraLy = bedrockY + surfDispY + 1 - gridBaseWorldY;
                  if (floraLy >= islMinLy && floraLy <= islMaxLy) {
                    const relLy = floraLy - minLy;
                    activeSlice[colBase + relLy * strideY] = infCol.floraBlockId;
                    layerHasBlocks[relLy] = 1;
                    if (infCol.floraBlockId === ID_FIRE) {
                      proceduralFireCoords.push(lx, floraLy, lz);
                    }
                  }
                }
              } else {
                const featMinLy = Math.max(islMinLy, bodyMaxLy + 1);
                for (let ly = featMinLy; ly <= islMaxLy; ly++) {
                  const wy = gridBaseWorldY + ly;
                  if (wy < bedrockY) {
                    const infBlk = evaluateInfernoVoxel(wx, wy - bedrockY, wz, worldSeed, infCol);
                    if (infBlk !== 0) {
                      const relLy = ly - minLy;
                      activeSlice[colBase + relLy * strideY] = infBlk;
                      layerHasBlocks[relLy] = 1;
                      if (IS_LAVA[infBlk] === 1) {
                        colLavaTopWy[gIdx] = wy;
                        hasIslandOrModLava = true;
                        if (wy > maxChunkLavaWy) maxChunkLavaWy = wy;
                        if (wy > oceanLavaWy) hasElevatedLava = true;
                      } else if (infBlk === ID_FIRE || infBlk === ID_VOLCANO_ERUPTING_LAVA) {
                        proceduralFireCoords.push(lx, ly, lz);
                      } else if (isCorpsePartBlock(infBlk)) {
                        proceduralCorpseCoords.push(lx, ly, lz);
                      } else if (infBlk === ID_ABYSSAL_CRYSTAL) {
                        crystalVoxelCoords.push(lx, ly, lz);
                      } else if (IS_LEAF_BLOCK[infBlk]) {
                        ensureLeafVoxelCapacity(leafVoxelCount + 1);
                        const leafVoxelBuf = workerBufs.leafVoxelBuf;
                        leafVoxelBuf[leafVoxelCount * 3] = lx;
                        leafVoxelBuf[leafVoxelCount * 3 + 1] = ly;
                        leafVoxelBuf[leafVoxelCount * 3 + 2] = lz;
                        leafVoxelCount++;
                      }
                    }
                  }
                }
              }
            } else {
              for (let ly = islMinLy; ly <= islMaxLy; ly++) {
                const wy = gridBaseWorldY + ly * lod;
                const relLy = ly - minLy;
                const sliceIdx = colBase + relLy * strideY;
                if (wy < bedrockY) {
                  let evalDispY = wy - bedrockY;
                  if (lod > 1 && evalDispY < infCol.floorSurfaceDisplayY && evalDispY + lod > infCol.floorSurfaceDisplayY) {
                    evalDispY = infCol.floorSurfaceDisplayY;
                  } else if (
                    lod > 1 &&
                    infCol.floraBlockId === ID_FIRE &&
                    evalDispY > infCol.floorSurfaceDisplayY &&
                    evalDispY - lod <= infCol.floorSurfaceDisplayY + 1
                  ) {
                    evalDispY = infCol.floorSurfaceDisplayY + 1;
                  }
                  const infBlk = evaluateInfernoVoxel(wx, evalDispY, wz, worldSeed, infCol);
                  activeSlice[sliceIdx] = infBlk;
                  if (infBlk !== 0) layerHasBlocks[relLy] = 1;
                  if (IS_LAVA[infBlk] === 1) {
                    colLavaTopWy[gIdx] = wy;
                    hasIslandOrModLava = true;
                    if (wy > maxChunkLavaWy) maxChunkLavaWy = wy;
                    if (wy > oceanLavaWy) hasElevatedLava = true;
                  } else if (infBlk === ID_FIRE || infBlk === ID_VOLCANO_ERUPTING_LAVA) {
                    proceduralFireCoords.push(lx, ly, lz);
                  } else if (isCorpsePartBlock(infBlk)) {
                    proceduralCorpseCoords.push(lx, ly, lz);
                  } else if (infBlk === ID_ABYSSAL_CRYSTAL) {
                    crystalVoxelCoords.push(lx, ly, lz);
                  } else if (lod === 1 && IS_LEAF_BLOCK[infBlk]) {
                    ensureLeafVoxelCapacity(leafVoxelCount + 1);
                    const leafVoxelBuf = workerBufs.leafVoxelBuf;
                    leafVoxelBuf[leafVoxelCount * 3] = lx;
                    leafVoxelBuf[leafVoxelCount * 3 + 1] = ly;
                    leafVoxelBuf[leafVoxelCount * 3 + 2] = lz;
                    leafVoxelCount++;
                  }
                }
              }
            }
          }

          if (infCol.hasUpperIsland) {
            const upBotWy = bedrockY + infCol.upperIslandBottomDisplayY! - lod;
            const upTopFeatureDisplayY = Math.max(
              infCol.upperFloorSurfaceDisplayY! + 2 * lod,
              (infCol.upperFeatureTopDisplayY ?? infCol.upperFloorSurfaceDisplayY!) + lod
            );
            const upTopWy = bedrockY + upTopFeatureDisplayY;
            const upMinLy = Math.max(
              oceanTopLy + 1,
              Math.floor((upBotWy - gridBaseWorldY) / lod)
            );
            const upMaxLy = Math.min(
              maxLy,
              Math.floor((upTopWy - gridBaseWorldY) / lod)
            );
            for (let ly = upMinLy; ly <= upMaxLy; ly++) {
              const wy = gridBaseWorldY + ly * lod;
              const relLy = ly - minLy;
              const sliceIdx = colBase + relLy * strideY;
              if (wy < bedrockY) {
                let evalDispY = wy - bedrockY;
                if (lod > 1 && evalDispY < infCol.upperFloorSurfaceDisplayY! && evalDispY + lod > infCol.upperFloorSurfaceDisplayY!) {
                  evalDispY = infCol.upperFloorSurfaceDisplayY!;
                }
                const infBlk = evaluateInfernoVoxel(wx, evalDispY, wz, worldSeed, infCol);
                activeSlice[sliceIdx] = infBlk;
                if (infBlk !== 0) layerHasBlocks[relLy] = 1;
                if (IS_LAVA[infBlk] === 1) {
                  colLavaTopWy[gIdx] = wy;
                  hasIslandOrModLava = true;
                  if (wy > maxChunkLavaWy) maxChunkLavaWy = wy;
                  if (wy > oceanLavaWy) hasElevatedLava = true;
                } else if (infBlk === ID_FIRE || infBlk === ID_VOLCANO_ERUPTING_LAVA) {
                  proceduralFireCoords.push(lx, ly, lz);
                } else if (isCorpsePartBlock(infBlk)) {
                  proceduralCorpseCoords.push(lx, ly, lz);
                } else if (infBlk === ID_ABYSSAL_CRYSTAL) {
                  crystalVoxelCoords.push(lx, ly, lz);
                } else if (lod === 1 && IS_LEAF_BLOCK[infBlk]) {
                  ensureLeafVoxelCapacity(leafVoxelCount + 1);
                  const leafVoxelBuf = workerBufs.leafVoxelBuf;
                  leafVoxelBuf[leafVoxelCount * 3] = lx;
                  leafVoxelBuf[leafVoxelCount * 3 + 1] = ly;
                  leafVoxelBuf[leafVoxelCount * 3 + 2] = lz;
                  leafVoxelCount++;
                }
              }
            }
          }

          const ceilMinLy = Math.max(
            minLy,
            Math.floor((bedrockY + infCol.ceilingBottomDisplayY - lod - gridBaseWorldY) / lod)
          );
          for (let ly = ceilMinLy; ly <= maxLy; ly++) {
            const wy = gridBaseWorldY + ly * lod;
            const relLy = ly - minLy;
            const sliceIdx = colBase + relLy * strideY;
            if (wy < bedrockY) {
              const infBlk = evaluateInfernoVoxel(wx, wy - bedrockY, wz, worldSeed, infCol);
              activeSlice[sliceIdx] = infBlk;
              if (infBlk !== 0) layerHasBlocks[relLy] = 1;
            }
          }
        }
      }
    }
  } else {
    const flatSurfThick = Math.max(1, flatCfg.surfaceThickness);
    const flatSubThick = Math.max(0, flatCfg.subsoilThickness);
    const flatDeepThick = Math.max(1, flatCfg.deepThickness);
    const flatHasBedrock = flatCfg.hasBedrockFloor;
    const applyLodTopBias = !isFlatMode || flatCfg.allowTerrainVariation;
    const lodTopBias = lod > 1 && applyLodTopBias ? (lod >> 1) - 1 : 0;

    for (let lz = 0; lz < dimsZ; lz++) {
      const colRowOffset = lz * dimsX;
      const zSliceOffset = lz * strideZ;
      const gridRow = (lz + 1) * gridStrideX;
      const wz = startZ + lz * lod;

      for (let lx = 0; lx < dimsX; lx++) {
        const colIdx = colRowOffset + lx;
        const colBase = lx + zSliceOffset;
        const gIdx = gridRow + (lx + 1);
        const wx = startX + lx * lod;

        const surfY = colSurfaceY[colIdx];
        const surfBlock = colSurfaceBlock[colIdx];
        const subBlock = colSubsurfaceBlock[colIdx];
        const subsoilBlock = colSubsoilBlock[colIdx];
        const defaultRock = colRockBlock[colIdx];
        const temp = colTemp[colIdx];
        const humidity = colHumidity[colIdx];

        const caveProf = reusableCaveGrid[gIdx];
        const hasColCaves = caveProf.hasCaves;
        const cMinY = caveProf.minCaveY;
        const cMaxY = caveProf.maxCaveY;
        const warpX = reusableWarpXGrid[gIdx];
        const warpZ = reusableWarpZGrid[gIdx];
        const roughness = reusableRoughnessGrid[gIdx];

        let surfaceCarvedOpen = false;
        const effSurfY = surfY >= SEA_LEVEL_Y ? Math.max(SEA_LEVEL_Y, surfY - lodTopBias) : surfY;
        const isBambooCol =
          lod === 1 &&
          effectiveVegetationEnabled &&
          effSurfY >= SEA_LEVEL_Y &&
          colFlora[colIdx] === ID_BAMBOO &&
          !(allowNaturalWater && colCascadeWater[colIdx] === 1);
        const bambooH = isBambooCol ? getBambooStalkHeight(wx, wz) : 0;
        const colMaxWy =
          allowNaturalWater && surfY < SEA_LEVEL_Y
            ? SEA_LEVEL_Y
            : effSurfY + Math.max(lod, bambooH);
        const colMaxLy = Math.min(maxLy, Math.floor((colMaxWy - gridBaseWorldY) / lod));
        const effCMinY = lod === 1 ? cMinY : Math.max(cMinY, surfY - 24);

        const solidTopLy = Math.min(maxLy, Math.floor((effSurfY - gridBaseWorldY) / lod));
        const colBlockTopLy = allowNaturalWater && surfY < SEA_LEVEL_Y ? colMaxLy : solidTopLy;
        if (colBlockTopLy >= minLy) {
          layerBlockDiff[0]++;
          layerBlockDiff[colBlockTopLy - minLy + 1]--;
        }
        const voidStartRel = Math.max(0, solidTopLy - minLy + 1);
        if (voidStartRel < activeLayers) {
          layerVoidDiff[voidStartRel]++;
          layerVoidDiff[activeLayers]--;
        }
        if (
          solidTopLy >= minLy &&
          solidTopLy <= maxLy &&
          (IS_VOID_FACE[surfBlock] !== 0 || IS_LEAF_BLOCK[surfBlock] !== 0 || IS_LAVA[surfBlock] !== 0)
        ) {
          const sRel = solidTopLy - minLy;
          layerVoidDiff[sRel]++;
          layerVoidDiff[sRel + 1]--;
        }

        for (let ly = minLy; ly <= colMaxLy; ly++) {
          const wy = gridBaseWorldY + ly * lod;
          const relLy = ly - minLy;
          const sliceIdx = colBase + relLy * strideY;

          if (wy <= bedrockY) {
            activeSlice[sliceIdx] = ID_BEDROCK;
            continue;
          }

          if (wy <= effSurfY) {
            if (hasColCaves && wy >= effCMinY && wy <= cMaxY) {
              const caveBlk = evaluateSubterraneanVoxel(
                wx,
                wy,
                wz,
                surfY,
                temp,
                humidity,
                caveProf,
                warpX,
                warpZ,
                roughness
              );
              if (caveBlk !== null) {
                activeSlice[sliceIdx] = caveBlk;
                if (
                  IS_VOID_FACE[caveBlk] !== 0 ||
                  IS_LEAF_BLOCK[caveBlk] !== 0 ||
                  IS_LAVA[caveBlk] !== 0 ||
                  caveBlk === ID_SULFUR_LIQUID ||
                  caveBlk === ID_BLOOD
                ) {
                  layerVoidDiff[relLy]++;
                  layerVoidDiff[relLy + 1]--;
                  if (wy >= effSurfY - lod) {
                    surfaceCarvedOpen = true;
                  }
                  if (IS_WATER[caveBlk]) {
                    hasAnyWaterInChunk = true;
                    if (ly < minWaterLyInChunk) minWaterLyInChunk = ly;
                    if (ly > maxWaterLyInChunk) maxWaterLyInChunk = ly;
                  }
                }
                continue;
              }
            }

            if (isFlatMode) {
              const depthBlocks = effSurfY - wy;
              if (depthBlocks < flatSurfThick || (lod > 1 && wy > effSurfY - lod)) {
                activeSlice[sliceIdx] = surfBlock;
              } else if (depthBlocks < flatSurfThick + flatSubThick) {
                activeSlice[sliceIdx] = subBlock;
              } else if (flatHasBedrock && depthBlocks >= flatSurfThick + flatSubThick + flatDeepThick) {
                activeSlice[sliceIdx] = ID_BEDROCK;
              } else {
                activeSlice[sliceIdx] = subsoilBlock;
              }
            } else if (wy < effSurfY - 16 * lod) {
              activeSlice[sliceIdx] = defaultRock;
            } else if (wy < effSurfY - 4 * lod) {
              activeSlice[sliceIdx] = subsoilBlock;
            } else if (wy < effSurfY) {
              activeSlice[sliceIdx] = subBlock;
            } else {
              activeSlice[sliceIdx] = surfBlock;
            }
          } else if (allowNaturalWater && wy <= SEA_LEVEL_Y && surfY < SEA_LEVEL_Y) {
            if (wy === SEA_LEVEL_Y && reusableBorderIce[gIdx] === 1) {
              activeSlice[sliceIdx] = ID_ICE;
            } else {
              activeSlice[sliceIdx] = ID_WATER;
            }
          } else if (ly === solidTopLy + 1) {
            if (surfaceCarvedOpen) {
              colFlora[colIdx] = 0;
              colTreeDensity[colIdx] = 0;
            } else if (allowNaturalWater && colCascadeWater[colIdx] === 1) {
              activeSlice[sliceIdx] = ID_WATER;
              hasAnyWaterInChunk = true;
              if (ly < minWaterLyInChunk) minWaterLyInChunk = ly;
              if (ly > maxWaterLyInChunk) maxWaterLyInChunk = ly;
              layerBlockDiff[relLy]++;
              layerBlockDiff[relLy + 1]--;
              layerVoidDiff[relLy]++;
              layerVoidDiff[relLy + 1]--;
            } else if (effectiveVegetationEnabled && colFlora[colIdx] > 0) {
              activeSlice[sliceIdx] = colFlora[colIdx];
              layerBlockDiff[relLy]++;
              layerBlockDiff[relLy + 1]--;
              layerVoidDiff[relLy]++;
              layerVoidDiff[relLy + 1]--;
            }
          } else if (isBambooCol && !surfaceCarvedOpen && wy > effSurfY + 1 && wy <= effSurfY + bambooH) {
            activeSlice[sliceIdx] = ID_BAMBOO;
            layerBlockDiff[relLy]++;
            layerBlockDiff[relLy + 1]--;
            layerVoidDiff[relLy]++;
            layerVoidDiff[relLy + 1]--;
          }
        }
      }
    }

    const applyBorderLodSkirt = lod > 1 && (!isFlatMode || flatCfg.allowTerrainVariation);
    for (let lz = -1; lz <= dimsZ; lz++) {
      const gridRow = (lz + 1) * gridStrideX;
      for (let lx = -1; lx <= dimsX; lx++) {
        if (lx >= 0 && lx < dimsX && lz >= 0 && lz < dimsZ) continue;
        const gIdx = gridRow + (lx + 1);
        const neighborH = Math.round(heightGrid[gIdx]);
        const effNeighborH =
          neighborH >= SEA_LEVEL_Y
            ? Math.max(SEA_LEVEL_Y, neighborH - (applyBorderLodSkirt ? lod * 2 : 0))
            : neighborH;
        const bTopVoidStartLy = Math.max(minLy, Math.floor((effNeighborH - gridBaseWorldY) / lod) + 1);
        if (bTopVoidStartLy <= maxLy) {
          layerVoidDiff[bTopVoidStartLy - minLy]++;
          layerVoidDiff[activeLayers]--;
        }
        const caveProf = reusableCaveGrid[gIdx];
        if (caveProf && caveProf.hasCaves) {
          const bMinLy = Math.max(minLy, Math.floor((caveProf.minCaveY - gridBaseWorldY) / lod));
          const bMaxLy = Math.min(maxLy, Math.ceil((caveProf.maxCaveY - gridBaseWorldY) / lod));
          if (bMinLy <= bMaxLy) {
            layerVoidDiff[bMinLy - minLy]++;
            layerVoidDiff[bMaxLy - minLy + 1]--;
          }
        }
      }
    }

    let accB = 0;
    let accV = 0;
    for (let rel = 0; rel < activeLayers; rel++) {
      accB += layerBlockDiff[rel];
      accV += layerVoidDiff[rel];
      if (accB > 0) layerHasBlocks[rel] = 1;
      if (accV > 0) layerHasVoid[rel] = 1;
    }
  }

  // =========================================================================
  // STEP 5: TREE STAMPING (REUSING COLUMN DATA CACHE)
  // =========================================================================
  if (lod <= 4 && allowTrees) {
    const minTreeX = startX - 4;
    const maxTreeX = startX + CHUNK_SIZE + 4;
    const minTreeZ = startZ - 4;
    const maxTreeZ = startZ + CHUNK_SIZE + 4;

    const minCellX = Math.floor(minTreeX / 5);
    const maxCellX = Math.floor(maxTreeX / 5);
    const minCellZ = Math.floor(minTreeZ / 5);
    const maxCellZ = Math.floor(maxTreeZ / 5);

    for (let czIdx = minCellZ; czIdx <= maxCellZ; czIdx++) {
      for (let cxIdx = minCellX; cxIdx <= maxCellX; cxIdx++) {
        const cellHash = treeCellHash(cxIdx, czIdx, 999);
        if (cellHash > 0.85) continue;

        const targetOffX = Math.floor(treeCellHash(cxIdx, czIdx, 11) * 5);
        const targetOffZ = Math.floor(treeCellHash(cxIdx, czIdx, 22) * 5);
        const treeX = cxIdx * 5 + targetOffX;
        const treeZ = czIdx * 5 + targetOffZ;
        if (
          treeX < startX - 3 ||
          treeX >= startX + CHUNK_SIZE + 3 ||
          treeZ < startZ - 3 ||
          treeZ >= startZ + CHUNK_SIZE + 3
        ) {
          continue;
        }

        const localGridX = Math.floor((treeX - startX) / lod);
        const localGridZ = Math.floor((treeZ - startZ) / lod);

        let baseH: number;
        let baseBiome: BiomeState;
        const isNearChunkBorder =
          lod > 1 ||
          localGridX < 3 ||
          localGridX >= dimsX - 3 ||
          localGridZ < 3 ||
          localGridZ >= dimsZ - 3;

        if (!isNearChunkBorder && localGridX >= 0 && localGridX < dimsX && localGridZ >= 0 && localGridZ < dimsZ) {
          const colIdx = localGridZ * dimsX + localGridX;
          if (cellHash > colTreeDensity[colIdx]) continue;
          baseH = colSurfaceY[colIdx];
          if (baseH <= 0) continue;
          baseBiome = colBiomes[colIdx];
        } else {
          const res = getTerrainHeight(treeX, treeZ);
          baseH = res.height;
          baseBiome = res.biome;
          if (baseH <= 0 || cellHash > baseBiome.treeDensity) continue;
          const c0 = evaluateCaveAtPoint(treeX, baseH, treeZ, baseH, res.climate.temperature, res.climate.humidity, res.geo);
          if (c0 === 0 || c0 === 6) continue;
          const c1 = evaluateCaveAtPoint(treeX, baseH - 1, treeZ, baseH, res.climate.temperature, res.climate.humidity, res.geo);
          if (c1 === 0 || c1 === 6) continue;
        }

        const tree = getTreeAt(treeX, baseH, treeZ, baseBiome);
        if (!tree) continue;

        const voxelStep = lod >= 4 ? 2 : 1;
        for (let i = 0; i < tree.voxels.length; i += voxelStep) {
          const v = tree.voxels[i];
          const vx = treeX + v.dx;
          const vy = baseH + v.dy;
          const vz = treeZ + v.dz;

          const lx = Math.floor((vx - startX) / lod);
          const ly = Math.floor((vy - gridBaseWorldY) / lod);
          const lz = Math.floor((vz - startZ) / lod);

          if (lx >= 0 && lx < dimsX && lz >= 0 && lz < dimsZ && ly >= minLy && ly <= maxLy) {
            const targetSurfY = colSurfaceY[lz * dimsX + lx];
            if (vy <= targetSurfY || vy > targetSurfY + 18 || (targetSurfY < SEA_LEVEL_Y && vy <= SEA_LEVEL_Y)) continue;
            const relLy = ly - minLy;
            const idx = lx + relLy * strideY + lz * strideZ;
            if (activeSlice[idx] === 0 || IS_CUBIC_EMPTY_OR_FLORA[activeSlice[idx]]) {
              const placedId = v.blockId !== undefined ? v.blockId : getBlockId(v.block);
              activeSlice[idx] = placedId;
              layerHasBlocks[relLy] = 1;
              layerHasVoid[relLy] = 1;
              if (IS_LEAF_BLOCK[placedId]) {
                ensureLeafVoxelCapacity(leafVoxelCount + 1);
                const leafVoxelBuf = workerBufs.leafVoxelBuf;
                leafVoxelBuf[leafVoxelCount * 3] = lx;
                leafVoxelBuf[leafVoxelCount * 3 + 1] = ly;
                leafVoxelBuf[leafVoxelCount * 3 + 2] = lz;
                leafVoxelCount++;
              }
            }
          }
        }
      }
    }
  }

  workerPortalVoxelCoords.length = 0;
  const portalVoxelCoords = workerPortalVoxelCoords;
  let hasBorderMods = false;
  const borderModMap = new Map<number, number>();
  if (localModBlocks.length > 0) {
    for (let i = 0; i < localModBlocks.length; i++) {
      const m = localModBlocks[i];
      const lx = Math.floor((m.wx - startX) / lod);
      const ly = Math.floor((m.wy - gridBaseWorldY) / lod);
      const lz = Math.floor((m.wz - startZ) / lod);
      if (ly >= minLy && ly <= maxLy) {
        const relLy = ly - minLy;
        layerHasVoid[relLy] = 1;
        if (relLy > 0) layerHasVoid[relLy - 1] = 1;
        if (relLy + 1 < activeLayers + 2) layerHasVoid[relLy + 1] = 1;
        if (m.bType !== 0) layerHasBlocks[relLy] = 1;
        if (IS_WATER[m.bType]) {
          hasAnyWaterInChunk = true;
          if (ly < minWaterLyInChunk) minWaterLyInChunk = ly;
          if (ly > maxWaterLyInChunk) maxWaterLyInChunk = ly;
        }
        if (lx >= 0 && lx < dimsX && lz >= 0 && lz < dimsZ) {
          activeSlice[lx + relLy * strideY + lz * strideZ] = m.bType;
          if (IS_LAVA[m.bType] === 1) {
            colLavaTopWy[(lz + 1) * gridStrideX + (lx + 1)] = m.wy;
            hasIslandOrModLava = true;
            if (m.wy > maxChunkLavaWy) maxChunkLavaWy = m.wy;
            if (m.wy > oceanLavaWy) hasElevatedLava = true;
          }
          if (IS_PORTAL_BLOCK[m.bType]) {
            portalVoxelCoords.push(lx, ly, lz);
          }
          if (m.bType === ID_ABYSSAL_CRYSTAL) {
            crystalVoxelCoords.push(lx, ly, lz);
          }
          if (IS_LEAF_BLOCK[m.bType]) {
            ensureLeafVoxelCapacity(leafVoxelCount + 1);
            const leafVoxelBuf = workerBufs.leafVoxelBuf;
            leafVoxelBuf[leafVoxelCount * 3] = lx;
            leafVoxelBuf[leafVoxelCount * 3 + 1] = ly;
            leafVoxelBuf[leafVoxelCount * 3 + 2] = lz;
            leafVoxelCount++;
          }
        } else if (lx >= -1 && lx <= dimsX && lz >= -1 && lz <= dimsZ) {
          hasBorderMods = true;
          borderModMap.set(((lz + 1) * gridStrideX + (lx + 1)) * activeLayers + relLy, m.bType);
        }
      }
    }
  }

  const t2 = performance.now();

  // =========================================================================
  // STEP 6: MESHING OVER ACTIVE VERTICAL SPAN (ZERO-ALLOCATION HOT PATH)
  // =========================================================================
  resetStep6GeometryCounters();

  let torchCount = 0;
  workerTorchLightSources.length = 0;
  if (lod < 4 && proceduralFireCoords.length > 0) {
    for (let i = 0; i < proceduralFireCoords.length; i += 3) {
      const fx = proceduralFireCoords[i];
      const fy = proceduralFireCoords[i + 1];
      const fz = proceduralFireCoords[i + 2];
      if (fx >= 0 && fx < dimsX && fz >= 0 && fz < dimsZ && fy >= minLy && fy <= maxLy) {
        const fb = activeSlice[fx + (fy - minLy) * strideY + fz * strideZ];
        if (fb === ID_FIRE || fb === ID_VOLCANO_ERUPTING_LAVA) {
          pushWorkerTorchLight(fx * lod + 0.5, fy * lod + 0.5, fz * lod + 0.5, true, false, 0, 0, 0);
        }
      }
    }
  }

  if (isInferno && lod < 4) {
    const margin = 13;
    let hasMods = false;
    if (modifiedBlocks) {
      for (const _k in modifiedBlocks) {
        hasMods = true;
        break;
      }
    }
    for (let wzM = startZ - margin; wzM < startZ + CHUNK_SIZE + margin; wzM++) {
      const inZ = wzM >= startZ && wzM < startZ + CHUNK_SIZE;
      for (let wxM = startX - margin; wxM < startX + CHUNK_SIZE + margin; wxM++) {
        if (inZ && wxM >= startX && wxM < startX + CHUNK_SIZE) {
          wxM = startX + CHUNK_SIZE - 1;
          continue;
        }
        const fireDispY = getProceduralInfernoFireDisplayY(wxM, wzM, worldSeed);
        if (fireDispY !== null) {
          const fireWy = bedrockY + fireDispY;
          if (hasMods && modifiedBlocks![`${wxM},${fireWy},${wzM}`] !== undefined) continue;
          pushWorkerTorchLight(
            wxM - startX + 0.5,
            fireWy - MIN_WORLD_Y + 0.5,
            wzM - startZ + 0.5,
            true,
            false,
            0,
            0,
            0
          );
        }
      }
    }
  }

  if (lod < 4 && crystalVoxelCoords.length > 0) {
    const totalCrystalVoxels = Math.floor(crystalVoxelCoords.length / 3);
    const stepVoxels = Math.max(1, Math.floor(totalCrystalVoxels / 64));
    let crystalLightCount = 0;
    for (let vIdx = 0; vIdx < totalCrystalVoxels && crystalLightCount < 64; vIdx += stepVoxels) {
      const i = vIdx * 3;
      const cxL = crystalVoxelCoords[i];
      const cyL = crystalVoxelCoords[i + 1];
      const czL = crystalVoxelCoords[i + 2];
      if (cxL >= 0 && cxL < dimsX && czL >= 0 && czL < dimsZ && cyL >= minLy && cyL <= maxLy) {
        if (activeSlice[cxL + (cyL - minLy) * strideY + czL * strideZ] === ID_ABYSSAL_CRYSTAL) {
          const [lr, lg, lb] = getAbyssalCrystalLightColor(startX + cxL * lod, startZ + czL * lod);
          pushWorkerTorchLight(cxL * lod + 0.5, cyL * lod + 0.5, czL * lod + 0.5, false, true, lr, lg, lb);
          crystalLightCount++;
        }
      }
    }
  }

  if (lod < 4 && localModBlocks.length > 0) {
    for (let i = 0; i < localModBlocks.length; i++) {
      const m = localModBlocks[i];
      if (m.bType === ID_TORCH || m.bType === ID_FIRE || m.bType === ID_ABYSSAL_CRYSTAL || m.bType === ID_CAMPFIRE) {
        const { wx, wy, wz } = m;
        const isF = m.bType === ID_FIRE || m.bType === ID_CAMPFIRE;
        const isC = m.bType === ID_ABYSSAL_CRYSTAL;
        const margin = isF ? 13 : isC ? 12 : 8;
        if (m.bType === ID_TORCH) {
          const lx = Math.floor((wx - startX) / lod);
          const ly = Math.floor((wy - gridBaseWorldY) / lod);
          const lz = Math.floor((wz - startZ) / lod);

          if (lx >= 0 && lx < dimsX && lz >= 0 && lz < dimsZ && ly >= 0 && ly < totalDimsY) {
            ensureTorchCapacity(torchCount * 3 + 3);
            const tBuf = workerBufs.torchBuf;
            tBuf[torchCount * 3] = lx * lod + 0.5;
            tBuf[torchCount * 3 + 1] = ly * lod + gridYOffset + 0.5;
            tBuf[torchCount * 3 + 2] = lz * lod + 0.5;
            torchCount++;
          }
        }

        if (
          wx >= startX - margin &&
          wx <= startX + dimsX * lod + margin &&
          wz >= startZ - margin &&
          wz <= startZ + dimsZ * lod + margin &&
          wy >= MIN_WORLD_Y - margin &&
          wy <= MIN_WORLD_Y + totalDimsY * lod + margin
        ) {
          if (isC) {
            const [lr, lg, lb] = getAbyssalCrystalLightColor(wx, wz);
            pushWorkerTorchLight(wx - startX + 0.5, wy - MIN_WORLD_Y + 0.5, wz - startZ + 0.5, false, true, lr, lg, lb);
          } else {
            pushWorkerTorchLight(wx - startX + 0.5, wy - MIN_WORLD_Y + 0.5, wz - startZ + 0.5, isF, false, 0, 0, 0);
          }
        }
      }
    }
  }

  const populateBorderColumn = (lx: number, lz: number, bSlot: number) => {
    const destBase = bSlot * activeLayers;
    const gIdx = (lz + 1) * gridStrideX + (lx + 1);
    const wx = startX + lx * lod;
    const wz = startZ + lz * lod;

    if (isInferno) {
      const infCol = reusableInfernoGrid[gIdx];
      for (let ly = minLy; ly <= maxLy; ly++) {
        const wy = gridBaseWorldY + ly * lod;
        const relLy = ly - minLy;
        let blk = 0;
        if (wy === bedrockY) {
          blk = ID_BEDROCK;
        } else if (wy < bedrockY && wy >= bedrockY + INFERNO_CONFIG.BOTTOM_DISPLAY_Y) {
          let evalDispY = wy - bedrockY;
          if (lod > 1 && infCol) {
            if (infCol.hasIsland && evalDispY < infCol.floorSurfaceDisplayY && evalDispY + lod > infCol.floorSurfaceDisplayY) {
              evalDispY = infCol.floorSurfaceDisplayY;
            } else if (
              infCol.hasUpperIsland &&
              evalDispY < infCol.upperFloorSurfaceDisplayY! &&
              evalDispY + lod > infCol.upperFloorSurfaceDisplayY!
            ) {
              evalDispY = infCol.upperFloorSurfaceDisplayY!;
            }
          }
          blk = evaluateInfernoVoxel(wx, evalDispY, wz, worldSeed, infCol);
        }
        borderSlice[destBase + relLy] = blk;
      }
    } else {
      const neighborH = Math.round(heightGrid[gIdx]);
      const applyBorderLodSkirt = lod > 1 && (!isFlatMode || flatCfg.allowTerrainVariation);
      const effNeighborH =
        neighborH >= SEA_LEVEL_Y
          ? Math.max(SEA_LEVEL_Y, neighborH - (applyBorderLodSkirt ? lod * 2 : 0))
          : neighborH;
      const caveProf = reusableCaveGrid[gIdx];
      const hasColCaves = Boolean(caveProf && caveProf.hasCaves);
      const effBorderCaveMinY = hasColCaves
        ? lod === 1
          ? caveProf.minCaveY
          : Math.max(caveProf.minCaveY, neighborH - 24)
        : Infinity;
      const effBorderCaveMaxY = hasColCaves ? caveProf.maxCaveY : -Infinity;
      const nearLx = Math.max(0, Math.min(dimsX - 1, lx));
      const nearLz = Math.max(0, Math.min(dimsZ - 1, lz));
      const nearColIdx = nearLz * dimsX + nearLx;
      const colTempVal = colTemp[nearColIdx];
      const colHumVal = colHumidity[nearColIdx];
      const warpX = reusableWarpXGrid[gIdx];
      const warpZ = reusableWarpZGrid[gIdx];
      const rough = reusableRoughnessGrid[gIdx];
      const borderIce = reusableBorderIce[gIdx] === 1;
      const stoneTopWy = neighborH - lod;

      for (let ly = minLy; ly <= maxLy; ly++) {
        const wy = gridBaseWorldY + ly * lod;
        const relLy = ly - minLy;
        let blk = 0;
        if (wy > effNeighborH) {
          if (allowNaturalWater && wy <= SEA_LEVEL_Y && neighborH < SEA_LEVEL_Y) {
            blk = wy === SEA_LEVEL_Y && borderIce ? ID_ICE : ID_WATER;
          }
        } else if (wy <= bedrockY) {
          blk = ID_BEDROCK;
        } else {
          let resolved = false;
          if (hasColCaves && wy >= effBorderCaveMinY && wy <= effBorderCaveMaxY) {
            const caveBlk = evaluateSubterraneanVoxel(
              wx,
              wy,
              wz,
              neighborH,
              colTempVal,
              colHumVal,
              caveProf,
              warpX,
              warpZ,
              rough
            );
            if (caveBlk !== null) {
              blk = caveBlk;
              resolved = true;
            }
          }
          if (!resolved) {
            if (isFlatMode) {
              const depthBlocks = effNeighborH - wy;
              if (depthBlocks < step3FlatSurfThick || (lod > 1 && wy > effNeighborH - lod)) {
                blk = step3FlatSurfBlockId;
              } else if (depthBlocks < step3FlatSurfThick + step3FlatSubThick) {
                blk = step3FlatSubBlockId;
              } else if (step3FlatHasBedrock && depthBlocks >= step3FlatSurfThick + step3FlatSubThick + step3FlatDeepThick) {
                blk = ID_BEDROCK;
              } else {
                blk = step3FlatDeepBlockId;
              }
            } else {
              blk = wy >= stoneTopWy ? ID_GRASS : ID_STONE;
            }
          }
        }
        borderSlice[destBase + relLy] = blk;
      }
    }

    if (hasBorderMods) {
      const modColBase = gIdx * activeLayers;
      for (let relLy = 0; relLy < activeLayers; relLy++) {
        const bMod = borderModMap.get(modColBase + relLy);
        if (bMod !== undefined) {
          borderSlice[destBase + relLy] = bMod;
        }
      }
    }
  };

  function getBorderBlockSlow(lx: number, ly: number, lz: number): number {
    if (lx < -1 || lx > dimsX || lz < -1 || lz > dimsZ) return 0;
    if (ly >= minLy) {
      let bSlot = 0;
      if (lx === -1) bSlot = lz + 1;
      else if (lx === dimsX) bSlot = dimsZ + 3 + lz;
      else if (lz === -1) bSlot = (dimsZ + 2) * 2 + lx;
      else bSlot = (dimsZ + 2) * 2 + dimsX + lx;
      if (borderColReady[bSlot] === 0) {
        populateBorderColumn(lx, lz, bSlot);
        borderColReady[bSlot] = 1;
      }
      return borderSlice[bSlot * activeLayers + (ly - minLy)];
    }

    const gIdx = (lz + 1) * gridStrideX + (lx + 1);
    if (hasBorderMods && ly >= minLy && ly <= maxLy) {
      const bMod = borderModMap.get(gIdx * activeLayers + (ly - minLy));
      if (bMod !== undefined) return bMod;
    }
    const wy = gridBaseWorldY + ly * lod;
    if (isInferno) {
      if (wy === bedrockY) return ID_BEDROCK;
      if (wy > bedrockY || wy < bedrockY + INFERNO_CONFIG.BOTTOM_DISPLAY_Y) return 0;
      return evaluateInfernoVoxel(startX + lx * lod, wy - bedrockY, startZ + lz * lod, worldSeed, reusableInfernoGrid[gIdx]);
    }
    return wy <= bedrockY ? ID_BEDROCK : ID_STONE;
  }

  function getBlock(lx: number, ly: number, lz: number): number {
    if (ly > maxLy) {
      if (isInferno) {
        return gridBaseWorldY + ly * lod === bedrockY ? ID_BEDROCK : 0;
      }
      return 0;
    }
    if (lx >= 0 && lx < dimsX && lz >= 0 && lz < dimsZ) {
      if (ly < minLy) {
        const wy = gridBaseWorldY + ly * lod;
        if (isInferno) {
          return wy <= bedrockY + INFERNO_CONFIG.BOTTOM_DISPLAY_Y ? ID_BEDROCK : 0;
        }
        return wy <= bedrockY ? ID_BEDROCK : ID_STONE;
      }
      return activeSlice[lx + (ly - minLy) * strideY + lz * strideZ];
    }
    return getBorderBlockSlow(lx, ly, lz);
  }

  const vSpan = maxLy - minLy + 1;
  const maxSliceSize = Math.max(dimsX * dimsZ, Math.max(dimsX * vSpan, dimsZ * vSpan));
  ensureSliceMaskCapacity(maxSliceSize);

  function isSolidAO(bx: number, by: number, bz: number): number {
    const blk =
      bx >= 0 && bx < dimsX && by >= minLy && by <= maxLy && bz >= 0 && bz < dimsZ
        ? activeSlice[bx + (by - minLy) * strideY + bz * strideZ]
        : getBlock(bx, by, bz);
    return IS_SOLID_AO[blk];
  }

  const vtxStrideX = dimsX + 1;
  if (hasIslandOrModLava) {
    const searchRad = Math.min(14, Math.max(4, Math.ceil(16 / lod)));
    const diagHalfLod = Math.SQRT1_2 * lod;
    for (let vz = 0; vz <= dimsZ; vz++) {
      const vRow = vz * vtxStrideX;
      const adjCz = Math.min(dimsZ - 1, vz);
      const adjGRow = (adjCz + 1) * gridStrideX;
      for (let vx = 0; vx <= dimsX; vx++) {
        if (!hasElevatedLava) {
          const adjCx = Math.min(dimsX - 1, vx);
          const directLavaWy = colLavaTopWy[adjGRow + (adjCx + 1)];
          if (directLavaWy === oceanLavaWy) {
            vtxLavaWy[vRow + vx] = oceanLavaWy;
            vtxLavaHDist[vRow + vx] = diagHalfLod;
            vtxLavaSrcLx[vRow + vx] = adjCx;
            vtxLavaSrcLz[vRow + vx] = adjCz;
            continue;
          }
        }
        let bestDistSq = 9999;
        let bestLavaWy = -32000;
        let bestCx = 0;
        let bestCz = 0;
        const minCz = Math.max(-1, vz - searchRad);
        const maxCz = Math.min(dimsZ, vz + searchRad - 1);
        const minCx = Math.max(-1, vx - searchRad);
        const maxCx = Math.min(dimsX, vx + searchRad - 1);
        for (let cz = minCz; cz <= maxCz; cz++) {
          const gRow = (cz + 1) * gridStrideX;
          const dz = (cz + 0.5 - vz) * lod;
          const dzSq = dz * dz;
          for (let cx = minCx; cx <= maxCx; cx++) {
            const lWy = colLavaTopWy[gRow + (cx + 1)];
            if (lWy > -30000) {
              const dx = (cx + 0.5 - vx) * lod;
              const dSq = dx * dx + dzSq;
              if (dSq < bestDistSq) {
                bestDistSq = dSq;
                bestLavaWy = lWy;
                bestCx = cx;
                bestCz = cz;
              }
            }
          }
        }
        vtxLavaWy[vRow + vx] = bestLavaWy;
        vtxLavaHDist[vRow + vx] = bestLavaWy > -30000 ? Math.sqrt(bestDistSq) : 999;
        vtxLavaSrcLx[vRow + vx] = bestCx;
        vtxLavaSrcLz[vRow + vx] = bestCz;
      }
    }
  }

  const canComputeAO = lod === 1 && !isInferno;
  ensureActiveViCapacity(vSpan);
  const activeViList = workerBufs.activeViList;
  let activeViCount = 0;
  for (let vi = 0; vi < vSpan; vi++) {
    if (layerHasBlocks[vi] !== 0 && layerHasVoid[vi] !== 0) {
      activeViList[activeViCount++] = vi;
    }
  }
  workerBufs.maskBuffer.fill(0, 0, maxSliceSize);
  const hasTorches = workerTorchLightSources.length > 0;

  for (let d = 0; d < 3; d++) {
    if (d !== 1 && activeViCount === 0) continue;

    const dStart = d === 1 ? minLy : 0;
    const dEnd = d === 1 ? maxLy : (d === 0 ? dimsX - 1 : dimsZ - 1);
    const uLen = d === 1 ? dimsX : (d === 0 ? dimsZ : dimsX);

    for (let dirIdx = 0; dirIdx < 2; dirIdx++) {
      const dir = dirIdx === 0 ? 1 : -1;

      for (let xd = dStart; xd <= dEnd; xd++) {
        if (d === 1) {
          if (layerHasBlocks[xd - minLy] === 0) {
            continue;
          }
          const neighborRelLy = xd + dir - minLy;
          if (
            neighborRelLy >= 0 &&
            neighborRelLy < activeLayers &&
            layerHasVoid[neighborRelLy] === 0
          ) {
            continue;
          }
          buildStep6MaskAxis1(
            activeSlice,
            xd,
            dir,
            dimsX,
            dimsZ,
            minLy,
            maxLy,
            strideY,
            strideZ,
            lod,
            canComputeAO,
            hasTorches,
            getBlock,
            isSolidAO
          );
        } else if (d === 0) {
          buildStep6MaskAxis0(
            activeSlice,
            activeViCount,
            xd,
            dir,
            dimsX,
            dimsZ,
            minLy,
            maxLy,
            vSpan,
            strideY,
            strideZ,
            lod,
            canComputeAO,
            hasTorches,
            getBorderBlockSlow,
            isSolidAO
          );
        } else {
          buildStep6MaskAxis2(
            activeSlice,
            activeViCount,
            xd,
            dir,
            dimsX,
            dimsZ,
            minLy,
            maxLy,
            vSpan,
            strideY,
            strideZ,
            lod,
            canComputeAO,
            hasTorches,
            getBorderBlockSlow,
            isSolidAO
          );
        }

        if (step6Bounds[1] < 0) continue;

        emitStep6GreedyQuads(
          activeSlice,
          layerHasBlocks,
          d,
          dir,
          xd,
          uLen,
          dimsX,
          dimsZ,
          minLy,
          maxLy,
          strideY,
          strideZ,
          lod,
          startX,
          startZ,
          gridBaseWorldY,
          gridYOffset,
          isInferno,
          greedyMeshing,
          hasIslandOrModLava,
          maxChunkLavaWy,
          vtxStrideX,
          getBlock
        );
      }
    }
  }

  const tAfterStep6 = performance.now();

  // =========================================================================
  // STEP 7: WATER EXTRACTION (GREEDY-MESHED SURFACE & SUBTERRANEAN HYDROGRAPHY)
  // =========================================================================
  if (hasAnyWaterInChunk && minWaterLyInChunk <= maxWaterLyInChunk) {
    extractWaterMesh({
      activeSlice,
      layerHasVoid,
      minLy,
      maxLy,
      minWaterLyInChunk,
      maxWaterLyInChunk,
      hasModifiedWater,
      dimsX,
      dimsZ,
      strideY,
      strideZ,
      lod,
      gridBaseWorldY,
      gridYOffset,
      greedyMeshing,
      getBlock,
    });
  }
  const tAfterStep7 = performance.now();

  // =========================================================================
  // STEP 7.5: TRANSPARENT PORTAL DO INFERNO MESH EXTRACTION
  // =========================================================================
  extractPortalMesh(portalVoxelCoords, lod, gridYOffset, getBlock);

  // =========================================================================
  // STEP 7.6: TRANSPARENT ABYSSAL CRYSTAL MESH EXTRACTION
  // =========================================================================
  extractCrystalMesh(crystalVoxelCoords, lod, startX, startZ, gridYOffset, getBlock);

  // =========================================================================
  // STEP 8: FLORA CROSS-QUAD & CUSTOM 3D MODEL MESH EXTRACTION
  // =========================================================================
  const tFlora0 = performance.now();
  if (lod <= 4) {
    extractFloraAndCustomModels({
      activeSlice,
      dimsX,
      dimsZ,
      minLy,
      maxLy,
      strideY,
      strideZ,
      gridStrideX,
      lod,
      startX,
      startZ,
      gridBaseWorldY,
      gridYOffset,
      bedrockY,
      isInferno,
      effectiveVegetationEnabled,
      modifiedBlocks,
      localModBlocks,
      localFloraClusters,
      getBlock,
    });
  }
  const tAfterFlora = performance.now();

  // =========================================================================
  // STEP 8.5: CONSERVATIVE OCCLUSION CULLING DATA
  // =========================================================================
  const { occVisBits, occColumns } = computeConservativeOcclusionData(
    activeSlice,
    layerHasBlocks,
    layerHasVoid,
    minLy,
    maxLy,
    activeLayers,
    strideY,
    strideZ,
    gridBaseWorldY,
    bedrockY,
    lod,
    isInferno
  );

  const tAfterOcc = performance.now();

  // =========================================================================
  // STEP 9: 3D SUB-CHUNK SECTION PARTITIONING & TIGHT VERTEX AABB COMPUTATION
  // =========================================================================
  const {
    sectionsBuf,
    exactWaterBbox,
    exactPortalBbox,
    exactCrystalBbox,
    exactTorchBbox,
    chunkMinX,
    chunkMinY,
    chunkMinZ,
    chunkMaxX,
    chunkMaxY,
    chunkMaxZ,
  } = buildSubChunkSectionsAndBboxes({
    lod,
    isInferno,
    occVisBits,
    torchCount,
    minLy,
    maxLy,
    chunkSize: CHUNK_SIZE,
  });

  const t3 = performance.now();

  const generatedChunkColumns =
    !isInferno && !hasPersisted && lod === 1
      ? {
          surfaceY: colSurfaceY.slice(0, MAX_COLUMNS),
          surfaceBlock: colSurfaceBlock.slice(0, MAX_COLUMNS),
          subsurfaceBlock: colSubsurfaceBlock.slice(0, MAX_COLUMNS),
          subsoilBlock: colSubsoilBlock.slice(0, MAX_COLUMNS),
          rockBlock: colRockBlock.slice(0, MAX_COLUMNS),
          floraBlock: colFlora.slice(0, MAX_COLUMNS),
        }
      : undefined;

  return {
    geometry: {
      positions: workerBufs.posBuf.slice(0, geomCounters.pIdx),
      normals: workerBufs.normBuf.slice(0, geomCounters.nIdx),
      uvs: workerBufs.uvBuf.slice(0, geomCounters.uvIdx),
      colors: workerBufs.colBuf.slice(0, geomCounters.cIdx),
      tileIndices: workerBufs.tileBuf.slice(0, geomCounters.tIdx),
      indices: slicePackedIndices(workerBufs.idxBuf, geomCounters.iIdx, geomCounters.indexOffset),
      sections: sectionsBuf,
      occVisBits,
      occColumns,
      torches: workerBufs.torchBuf.slice(0, torchCount * 3),
      waterPositions: workerBufs.waterPosBuf.slice(0, waterCounters.wpIdx),
      waterNormals: workerBufs.waterNormBuf.slice(0, waterCounters.wnIdx),
      waterUvs: workerBufs.waterUvBuf.slice(0, waterCounters.wuvIdx),
      waterIndices: slicePackedIndices(workerBufs.waterIdxBuf, waterCounters.wiIdx, waterCounters.waterIndexOffset),
      portalPositions: workerBufs.portalPosBuf.slice(0, portalCounters.ppIdx),
      portalNormals: workerBufs.portalNormBuf.slice(0, portalCounters.pnIdx),
      portalUvs: workerBufs.portalUvBuf.slice(0, portalCounters.puvIdx),
      portalIndices: slicePackedIndices(workerBufs.portalIdxBuf, portalCounters.piIdx, portalCounters.portalIndexOffset),
      crystalPositions: workerBufs.crystalPosBuf.slice(0, crystalCounters.cpIdx),
      crystalNormals: workerBufs.crystalNormBuf.slice(0, crystalCounters.cnIdx),
      crystalColors: workerBufs.crystalColBuf.slice(0, crystalCounters.ccIdx),
      crystalIndices: slicePackedIndices(workerBufs.crystalIdxBuf, crystalCounters.ciIdx, crystalCounters.crystalIndexOffset),
      bbox: [chunkMinX, chunkMinY, chunkMinZ, chunkMaxX, chunkMaxY, chunkMaxZ],
      waterBbox: exactWaterBbox,
      portalBbox: exactPortalBbox,
      crystalBbox: exactCrystalBbox,
      torchBbox: exactTorchBbox,
    },
    generatedChunkColumns,
    perf: {
      heightTimeMs: Math.round((t1 - t0) * 100) / 100,
      sliceTimeMs: Math.round((t2 - t1) * 100) / 100,
      meshTimeMs: Math.round((t3 - t2) * 100) / 100,
      terrainSamplingMs: Math.round((t1 - t0) * 1000) / 1000,
      chunkGenerationMs: Math.round((t2 - t1) * 1000) / 1000,
      greedyMeshingMs: Math.round(((tFlora0 - t2) + (t3 - tAfterFlora)) * 1000) / 1000,
      step6Ms: Math.round((tAfterStep6 - t2) * 1000) / 1000,
      step7Ms: Math.round((tAfterStep7 - tAfterStep6) * 1000) / 1000,
      occMs: Math.round((tAfterOcc - tAfterFlora) * 1000) / 1000,
      sectionMs: Math.round((t3 - tAfterOcc) * 1000) / 1000,
      floraGeometryMs: Math.round((tAfterFlora - tFlora0) * 1000) / 1000,
      totalTimeMs: Math.round((t3 - t0) * 1000) / 1000,
      activeLayers,
      numFaces: geomCounters.iIdx / 6,
    },
  };
}

// Worker message handler
if (typeof self !== 'undefined') {
  self.onmessage = async (e) => {
    const {
      id,
      cx,
      cz,
      reqId,
      lod = 1,
      spanChunks = 1,
      distantVegetationDensity = 1.0,
      cancelReqId,
      modifiedBlocks,
      floraClusters,
      seed,
      type,
      greedyMeshing = true,
      customModels,
      blockTiles,
      persistedChunk,
      isInferno = false,
      vegetationEnabled = true,
    } = e.data;

    if (type === 'setBlockTiles' || blockTiles !== undefined) {
      applyBlockTileOverrides(blockTiles || e.data.tiles);
      if (type === 'setBlockTiles') return;
    }

    if (type === 'setCustomModels' || customModels !== undefined) {
      applyCustomModelsUpdate(customModels || e.data.models);
      if (type === 'setCustomModels') return;
    }

    if (type === 'setVegetationDefinitions' || e.data.vegetationDefinitions !== undefined) {
      applyVegetationDefinitionsUpdate(e.data.vegetationDefinitions || e.data.definitions);
      if (type === 'setVegetationDefinitions') return;
    }

    if (e.data.worldGenConfig !== undefined) {
      setWorldGenerationConfig(e.data.worldGenConfig);
    }
    if (type === 'setWorldGenConfig') {
      return;
    }

    if (type === 'setSeed' && seed !== undefined) {
      if (getWorldSeed() !== seed) {
        setWorldSeed(seed);
      }
      return;
    }

    if (seed !== undefined && getWorldSeed() !== seed) {
      setWorldSeed(seed);
    }

    if (cancelReqId !== undefined) {
      markReqCancelled(cancelReqId);
      return;
    }

    if (reqId !== undefined && cancelledReqs.has(reqId)) {
      cancelledReqs.delete(reqId);
      self.postMessage({ id, reqId, error: 'Cancelled' });
      return;
    }

    try {
      const { geometry, perf, generatedChunkColumns } = generateAndMeshChunk(
        cx,
        cz,
        lod,
        modifiedBlocks,
        greedyMeshing,
        persistedChunk,
        isInferno,
        floraClusters,
        vegetationEnabled,
        spanChunks,
        distantVegetationDensity
      ) as any;

      if (reqId !== undefined && cancelledReqs.has(reqId)) {
        cancelledReqs.delete(reqId);
        self.postMessage({ id, reqId, error: 'Cancelled' });
        return;
      }

      const transferables = [
        geometry.positions.buffer,
        geometry.normals.buffer,
        geometry.uvs.buffer,
        geometry.colors.buffer,
        geometry.tileIndices.buffer,
        geometry.indices.buffer,
        geometry.sections.buffer,
        geometry.torches.buffer,
        geometry.waterPositions.buffer,
        geometry.waterNormals.buffer,
        geometry.waterUvs.buffer,
        geometry.waterIndices.buffer,
        geometry.portalPositions.buffer,
        geometry.portalNormals.buffer,
        geometry.portalUvs.buffer,
        geometry.portalIndices.buffer,
        geometry.crystalPositions.buffer,
        geometry.crystalNormals.buffer,
        geometry.crystalColors.buffer,
        geometry.crystalIndices.buffer,
      ];
      if (geometry.occVisBits?.byteLength > 0) {
        transferables.push(geometry.occVisBits.buffer);
      }
      if (geometry.occColumns?.byteLength > 0) {
        transferables.push(geometry.occColumns.buffer);
      }

      if (generatedChunkColumns) {
        transferables.push(
          generatedChunkColumns.surfaceY.buffer,
          generatedChunkColumns.surfaceBlock.buffer,
          generatedChunkColumns.subsurfaceBlock.buffer,
          generatedChunkColumns.subsoilBlock.buffer,
          generatedChunkColumns.rockBlock.buffer,
          generatedChunkColumns.floraBlock.buffer
        );
      }

      let bytesTransferred = 0;
      for (let ti = 0; ti < transferables.length; ti++) {
        bytesTransferred += transferables[ti]?.byteLength ?? 0;
      }
      if (perf && typeof perf === 'object') {
        perf.bytesTransferred = bytesTransferred;
      }

      (self as any).postMessage({ id, reqId, cx, cz, geometry, perf, generatedChunkColumns }, transferables);
    } catch (err: any) {
      self.postMessage({ id, reqId, error: err.message });
    }
  };
}

// Vite `?worker` replaces exports in bundle; this satisfies Node/tsx ESM default import inspection during headless tests.
export default (null as unknown as { new (): Worker });
