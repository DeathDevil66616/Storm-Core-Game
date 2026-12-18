import { CHUNK_SIZE, MIN_WORLD_Y, SEA_LEVEL_Y } from '../procedural';
import { calculatePhysicalTerrainHeight, getGlobalClimateInto, getGlobalGeography } from '../climate';
import { classifyBiome } from '../biomes';
import { evaluateHorizonSurfaceSample, resolveSpanChunksForLod } from '../lodSystem';
import { sampleKingdomFieldAt } from '../OverworldKingdoms';
import { getWorldGenerationConfig } from '../WorldSettings';
import { workerScratchClimate } from './WorkerConstantsAndBuffers';

const srgbToLinear = (v: number): number => {
  const c = Math.max(0, Math.min(1, v));
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
};

export interface WorkerPersistedChunkInput {
  surfaceY: Int16Array;
  surfaceBlock: Uint16Array;
  subsurfaceBlock: Uint16Array;
  subsoilBlock: Uint16Array;
  rockBlock: Uint16Array;
  floraBlock: Uint16Array;
}

/**
 * Dynamic multi-tier horizon & macro-LOD terrain generator (LOD 8, 16, 32, 64).
 * Supports single-chunk (LOD 8/16) and quadtree macro-tiles (LOD 32 = 2x2 chunks, LOD 64 = 4x4 chunks),
 * computing true topographic heightfields, analytical mountain normals, biome soil/grass/snow/sand,
 * oceans/rivers/waterfalls, 3D woodland canopies, and adaptive perimeter skirts (tileIndex = -2.0).
 */
export function generateFarSilhouetteChunk(
  cx: number,
  cz: number,
  lod: number,
  persistedChunk?: WorkerPersistedChunkInput,
  spanChunksInput?: number,
  distantVegetationDensity: number = 1.0
) {
  const t0 = performance.now();
  const spanChunks = Math.max(1, spanChunksInput ?? resolveSpanChunksForLod(lod));
  const worldSpan = CHUNK_SIZE * spanChunks;
  const startX = cx * CHUNK_SIZE;
  const startZ = cz * CHUNK_SIZE;
  const stepMeters = Math.max(8, lod);
  const cells = Math.max(2, Math.floor(worldSpan / stepMeters));
  const stride = cells + 1;
  const vertCount = stride * stride;

  const rawGrid = new Float32Array(vertCount);
  const hGrid = new Float32Array(vertCount);
  const colR = new Float32Array(vertCount);
  const colG = new Float32Array(vertCount);
  const colB = new Float32Array(vertCount);

  const canopyGrid = new Float32Array(vertCount);
  const treeDensityGrid = new Float32Array(vertCount);
  const slopeGrid = new Float32Array(vertCount);
  const coniferGrid = new Uint8Array(vertCount);
  const waterGrid = new Uint8Array(vertCount);
  const aridGrid = new Uint8Array(vertCount);
  const snowGrid = new Uint8Array(vertCount);

  const genConfig = getWorldGenerationConfig();
  const allowNaturalWater = !genConfig.isFlatMode || genConfig.superflatConfig.generateWater;
  const isFlat = genConfig.isFlatMode;
  let minLocalY = Infinity;
  let maxLocalY = -Infinity;
  const hasPersistedY =
    spanChunks === 1 &&
    !!(persistedChunk && persistedChunk.surfaceY && persistedChunk.surfaceY.length === 4096);

  // Pass 1: Sample authoritative physical terrain height across grid
  for (let iz = 0; iz <= cells; iz++) {
    const wz = startZ + iz * stepMeters;
    const rowOff = iz * stride;
    const localZ = Math.min(63, iz * stepMeters);
    for (let ix = 0; ix <= cells; ix++) {
      const wx = startX + ix * stepMeters;
      const localX = Math.min(63, ix * stepMeters);
      let rawH: number;
      if (hasPersistedY && ix < cells && iz < cells) {
        rawH = persistedChunk!.surfaceY[localZ * 64 + localX];
      } else {
        const geo = getGlobalGeography(wx, wz);
        rawH = Math.round(calculatePhysicalTerrainHeight(wx, wz, geo));
      }
      rawGrid[rowOff + ix] = rawH;
    }
  }

  // Pass 2: Evaluate slope, climate/biome, dynamic terrain/water/waterfall/canopy color & height
  const stepInv = 1.0 / (2.0 * stepMeters);
  for (let iz = 0; iz <= cells; iz++) {
    const wz = startZ + iz * stepMeters;
    const rowOff = iz * stride;
    for (let ix = 0; ix <= cells; ix++) {
      const wx = startX + ix * stepMeters;
      const idx = rowOff + ix;
      const rawH = rawGrid[idx];

      const geo = getGlobalGeography(wx, wz);
      const hW = ix > 0 ? rawGrid[idx - 1] : calculatePhysicalTerrainHeight(wx - stepMeters, wz);
      const hE = ix < cells ? rawGrid[idx + 1] : calculatePhysicalTerrainHeight(wx + stepMeters, wz);
      const hN = iz > 0 ? rawGrid[idx - stride] : calculatePhysicalTerrainHeight(wx, wz - stepMeters);
      const hS = iz < cells ? rawGrid[idx + stride] : calculatePhysicalTerrainHeight(wx, wz + stepMeters);
      const slope = Math.min(1.0, Math.hypot((hE - hW) * stepInv, (hS - hN) * stepInv) * 0.55);

      if (isFlat) {
        const clampedH = allowNaturalWater && rawH < SEA_LEVEL_Y ? SEA_LEVEL_Y + 0.92 : rawH + 1.0;
        const ly = clampedH - MIN_WORLD_Y;
        hGrid[idx] = ly;
        const isFlatWater = allowNaturalWater && rawH < SEA_LEVEL_Y;
        colR[idx] = srgbToLinear(isFlatWater ? 0.14 : 0.396);
        colG[idx] = srgbToLinear(isFlatWater ? 0.48 : 0.667);
        colB[idx] = srgbToLinear(isFlatWater ? 0.78 : 0.243);
        waterGrid[idx] = isFlatWater ? 1 : 0;
        if (ly < minLocalY) minLocalY = ly;
        if (ly > maxLocalY) maxLocalY = ly;
        continue;
      }

      getGlobalClimateInto(wx, wz, 'summer', rawH, slope, geo, workerScratchClimate);
      const biome = classifyBiome(workerScratchClimate, rawH);

      const kfHorizon = sampleKingdomFieldAt(wx, wz);
      const sample = evaluateHorizonSurfaceSample({
        wx,
        wz,
        rawH,
        seaLevelY: SEA_LEVEL_Y,
        slope,
        biomeId: biome.biome,
        biomeFamily: biome.family,
        treeDensity: biome.treeDensity,
        snowProbability: biome.snowProbability,
        temperature: workerScratchClimate.temperature,
        humidity: workerScratchClimate.humidity,
        eligibleForSnow: workerScratchClimate.eligibleForSnow,
        isOcean: geo.isOcean,
        isBeach: geo.isBeach,
        riverInfluence: geo.riverInfluence,
        valleyInfluence: geo.valleyInfluence,
        allowNaturalWater,
        distantVegetationDensity,
        kingdomId: kfHorizon.dominantId,
        surfaceBlock: biome.surfaceBlock,
      });

      // Keep world-deterministic canopy lift flush on border vertices to prevent sunken trench seams between horizon tiles
      const canopyLift = sample.canopyLiftMeters * 0.58;
      const clampedH =
        allowNaturalWater && rawH < SEA_LEVEL_Y
          ? SEA_LEVEL_Y + 0.92
          : rawH + 1.0 + canopyLift;
      const ly = clampedH - MIN_WORLD_Y;

      hGrid[idx] = ly;
      colR[idx] = sample.r;
      colG[idx] = sample.g;
      colB[idx] = sample.b;
      canopyGrid[idx] = sample.isWater ? 0 : sample.canopyLiftMeters;
      treeDensityGrid[idx] = sample.isWater ? 0 : biome.treeDensity;
      slopeGrid[idx] = slope;
      waterGrid[idx] = sample.isWater ? 1 : 0;
      const bId = biome.biome;
      aridGrid[idx] =
        bId === 'desert' ||
        bId === 'hot_desert' ||
        bId === 'sand_desert' ||
        bId === 'rocky_desert' ||
        bId === 'extreme_desert' ||
        biome.family === 'Hot Desert'
          ? 1
          : 0;
      snowGrid[idx] =
        workerScratchClimate.eligibleForSnow || biome.snowProbability > 0.40 || (rawH > 56 && workerScratchClimate.temperature < 0.45)
          ? 1
          : 0;
      coniferGrid[idx] =
        bId === 'taiga' ||
        bId === 'boreal_forest' ||
        bId === 'boreal_open_forest' ||
        bId === 'subalpine_forest' ||
        kfHorizon.dominantId === 'fjellheim' ||
        kfHorizon.dominantId === 'zlatogor'
          ? 1
          : 0;

      if (ly < minLocalY) minLocalY = ly;
      if (ly > maxLocalY) maxLocalY = ly;
    }
  }

  // Deterministic lightweight spatial hash for organic distant vegetation placement
  const hashCoord = (ax: number, az: number, salt: number): number => {
    const s = Math.sin((ax * 127.1 + az * 311.7 + salt * 74.7)) * 43758.5453123;
    return s - Math.floor(s);
  };

  interface HorizonTreeCard {
    cx: number;
    baseY: number;
    cz: number;
    halfW: number;
    height: number;
    angle: number;
    r: number;
    g: number;
    b: number;
    tileId: number;
  }
  const treeCards: HorizonTreeCard[] = [];
  const vegScale = Math.max(0.25, Math.min(1, distantVegetationDensity));
  if (!isFlat) {
    const lodScaleBoost = Math.min(2.6, Math.max(1.0, stepMeters * 0.11));

    const pushGroundedCard = (
      ix: number,
      iz: number,
      ox: number,
      oz: number,
      idx00: number,
      idx10: number,
      idx11: number,
      idx01: number,
      halfW: number,
      height: number,
      angle: number,
      r: number,
      g: number,
      b: number,
      tileId: number,
      sinkRatio: number = 0.14
    ) => {
      const yTop = hGrid[idx00] * (1 - ox) + hGrid[idx10] * ox;
      const yBot = hGrid[idx01] * (1 - ox) + hGrid[idx11] * ox;
      const groundY = yTop * (1 - oz) + yBot * oz;
      const anchorTop = groundY + height;
      if (anchorTop > maxLocalY) maxLocalY = anchorTop;
      treeCards.push({
        cx: (ix + ox) * stepMeters,
        baseY: groundY - Math.max(0.45, height * sinkRatio),
        cz: (iz + oz) * stepMeters,
        halfW,
        height,
        angle,
        r: Math.max(0.02, Math.min(1.0, r)),
        g: Math.max(0.02, Math.min(1.0, g)),
        b: Math.max(0.02, Math.min(1.0, b)),
        tileId,
      });
    };

    for (let iz = 0; iz < cells; iz++) {
      const r0 = iz * stride;
      const r1 = (iz + 1) * stride;
      for (let ix = 0; ix < cells; ix++) {
        const idx00 = r0 + ix;
        const idx10 = r0 + ix + 1;
        const idx11 = r1 + ix + 1;
        const idx01 = r1 + ix;

        const waterCount =
          waterGrid[idx00] + waterGrid[idx10] + waterGrid[idx11] + waterGrid[idx01];
        if (waterCount === 4) continue;
        const isShoreline = waterCount > 0 && waterCount < 4;

        const avgCanopy =
          (canopyGrid[idx00] + canopyGrid[idx10] + canopyGrid[idx11] + canopyGrid[idx01]) * 0.25;
        const avgTreeDens =
          (treeDensityGrid[idx00] + treeDensityGrid[idx10] + treeDensityGrid[idx11] + treeDensityGrid[idx01]) * 0.25;
        const avgSlope =
          (slopeGrid[idx00] + slopeGrid[idx10] + slopeGrid[idx11] + slopeGrid[idx01]) * 0.25;
        const isArid = aridGrid[idx00] + aridGrid[idx10] + aridGrid[idx11] + aridGrid[idx01] >= 2;
        const isSnow = snowGrid[idx00] + snowGrid[idx10] + snowGrid[idx11] + snowGrid[idx01] >= 2;
        const isConifer =
          coniferGrid[idx00] + coniferGrid[idx10] + coniferGrid[idx11] + coniferGrid[idx01] >= 2;

        const avgR = (colR[idx00] + colR[idx10] + colR[idx11] + colR[idx01]) * 0.25;
        const avgG = (colG[idx00] + colG[idx10] + colG[idx11] + colG[idx01]) * 0.25;
        const avgB = (colB[idx00] + colB[idx10] + colB[idx11] + colB[idx01]) * 0.25;

        const cellWx = startX + (ix + 0.5) * stepMeters;
        const cellWz = startZ + (iz + 0.5) * stepMeters;

        // 1. SIMPLIFIED TREES (dense forests + sparse meadow/savanna/riparian trees)
        if (!isShoreline && (avgCanopy > 0.14 || avgTreeDens > 0.08)) {
          const copiesPerCell = lod <= 8 ? 1 : avgCanopy > 0.5 ? 2 : 1;
          for (let cp = 0; cp < copiesPerCell; cp++) {
            const hExist = hashCoord(cellWx, cellWz, cp * 13 + 3);
            const treeProb = Math.min(
              1.0,
              (0.24 + avgCanopy * 0.18 + avgTreeDens * 0.52) * (0.55 + vegScale * 0.45)
            );
            if (hExist > treeProb) continue;

            const ox = 0.18 + hashCoord(cellWx, cellWz, cp * 17 + 11) * 0.64;
            const oz = 0.18 + hashCoord(cellWx, cellWz, cp * 23 + 29) * 0.64;
            const sizeJitter = 0.76 + hashCoord(cellWx, cellWz, cp * 31 + 43) * 0.48;
            const treeH = (3.6 + Math.max(0.5, avgCanopy) * 1.35) * sizeJitter * (0.82 + 0.32 * lodScaleBoost);
            const halfW = (isConifer ? 0.34 : 0.44) * treeH * (0.86 + 0.24 * hashCoord(cellWx, cellWz, cp * 37 + 5));
            const angle = hashCoord(cellWx, cellWz, cp * 41 + 61) * Math.PI;
            const colorVar = 0.88 + hashCoord(cellWx, cellWz, cp * 47 + 7) * 0.22;
            pushGroundedCard(
              ix, iz, ox, oz, idx00, idx10, idx11, idx01,
              halfW, treeH, angle,
              avgR * 0.90 * colorVar,
              avgG * 1.00 * colorVar,
              avgB * 0.88 * colorVar,
              isConifer ? -4.0 : -3.0,
              0.12
            );
          }
        }

        // 2. DELICATE MEADOW GRASS TUFT BLADES (tileId = -6.0; low ground-hugging blades matching linear ground color)
        if (!isShoreline && !isSnow && !isArid && avgSlope < 0.48) {
          const grassProb = (lod <= 8 ? 0.88 : lod <= 16 ? 0.80 : 0.66) * (0.62 + 0.38 * vegScale);
          if (hashCoord(cellWx, cellWz, 73) < grassProb) {
            const ox = 0.14 + hashCoord(cellWx, cellWz, 79) * 0.72;
            const oz = 0.14 + hashCoord(cellWx, cellWz, 83) * 0.72;
            const gSize = 0.72 + hashCoord(cellWx, cellWz, 89) * 0.50;
            const grassH = (0.58 + 0.42 * gSize) * (0.72 + 0.24 * lodScaleBoost);
            const grassHalfW = grassH * (1.25 + 0.45 * hashCoord(cellWx, cellWz, 97));
            const angle = hashCoord(cellWx, cellWz, 101) * Math.PI;
            const gTint = 0.96 + hashCoord(cellWx, cellWz, 107) * 0.08;
            pushGroundedCard(
              ix, iz, ox, oz, idx00, idx10, idx11, idx01,
              grassHalfW, grassH, angle,
              avgR * gTint,
              avgG * gTint,
              avgB * gTint,
              -6.0,
              0.14
            );
          }
        }

        // 3. SIMPLIFIED WILDFLOWERS, REEDS, DESERT SCRUB & LOW WOODY SHRUBS
        if (!isSnow) {
          const plantHash = hashCoord(cellWx, cellWz, 113);
          const wantReed = isShoreline && !isArid;
          const wantScrub = isArid && plantHash < 0.36;
          const wantFlowerOrShrub = !isShoreline && !isArid && avgSlope < 0.42 && plantHash < (lod <= 8 ? 0.42 : 0.32);
          if (wantReed || wantScrub || wantFlowerOrShrub) {
            const ox = 0.20 + hashCoord(cellWx, cellWz, 127) * 0.60;
            const oz = 0.20 + hashCoord(cellWx, cellWz, 131) * 0.60;
            const pSize = 0.75 + hashCoord(cellWx, cellWz, 137) * 0.46;
            const angle = hashCoord(cellWx, cellWz, 139) * Math.PI;
            let pr = avgR * 0.92;
            let pg = avgG * 0.98;
            let pb = avgB * 0.90;
            let pTile = -6.0;
            let pH = 0.85;
            let pHalfW = 0.85;

            if (wantReed) {
              pTile = -6.0;
              pH = 1.25 * pSize * (0.76 + 0.26 * lodScaleBoost);
              pHalfW = 0.78 * pH;
              pr = srgbToLinear(0.34);
              pg = srgbToLinear(0.55);
              pb = srgbToLinear(0.24);
            } else if (wantScrub) {
              const isCactus = hashCoord(cellWx, cellWz, 149) > 0.60;
              pTile = isCactus ? -4.0 : -3.0;
              pH = (isCactus ? 1.55 : 1.15) * pSize * (0.76 + 0.26 * lodScaleBoost);
              pHalfW = (isCactus ? 0.42 : 0.82) * pH;
              pr = srgbToLinear(isCactus ? 0.28 : 0.56);
              pg = srgbToLinear(isCactus ? 0.48 : 0.49);
              pb = srgbToLinear(isCactus ? 0.23 : 0.28);
            } else {
              const flowerPick = hashCoord(cellWx, cellWz, 151);
              if (flowerPick > 0.64) {
                // Muted natural wildflower flecks blended 78% with underlying meadow grass on wispy -6.0 tufts
                pTile = -6.0;
                pH = (0.62 + 0.34 * pSize) * (0.72 + 0.24 * lodScaleBoost);
                pHalfW = pH * 1.22;
                let fr = srgbToLinear(0.76);
                let fg = srgbToLinear(0.68);
                let fb = srgbToLinear(0.34);
                if (flowerPick > 0.88) {
                  fr = srgbToLinear(0.74); fg = srgbToLinear(0.56); fb = srgbToLinear(0.60);
                } else if (flowerPick > 0.76) {
                  fr = srgbToLinear(0.58); fg = srgbToLinear(0.50); fb = srgbToLinear(0.68);
                }
                pr = avgR * 0.78 + fr * 0.22;
                pg = avgG * 0.78 + fg * 0.22;
                pb = avgB * 0.78 + fb * 0.22;
              } else {
                // Low woody shrub / fern cluster on natural lacy -3.0 card matching surrounding foliage
                pTile = -3.0;
                pH = (0.95 + 0.50 * pSize) * (0.74 + 0.26 * lodScaleBoost);
                pHalfW = pH * 0.92;
                pr = avgR * 0.84;
                pg = avgG * 0.94;
                pb = avgB * 0.82;
              }
            }
            pushGroundedCard(
              ix, iz, ox, oz, idx00, idx10, idx11, idx01,
              pHalfW, pH, angle,
              pr, pg, pb,
              pTile,
              0.14
            );
          }
        }

        // 4. SIMPLIFIED TERRAIN DETAILS (boulders, rock outcrops & coastal stones gated to slopes/shorelines/arid/snow)
        const rockProb =
          avgSlope > 0.32 ? 0.62 :
          avgSlope > 0.22 ? 0.28 :
          isShoreline ? 0.32 :
          (isArid || isSnow) ? 0.24 :
          0.04;
        if (hashCoord(cellWx, cellWz, 163) < rockProb) {
          const ox = 0.22 + hashCoord(cellWx, cellWz, 167) * 0.56;
          const oz = 0.22 + hashCoord(cellWx, cellWz, 173) * 0.56;
          const rSize = 0.68 + hashCoord(cellWx, cellWz, 179) * 0.58;
          const rockH = (0.85 + avgSlope * 2.2) * rSize * (0.72 + 0.28 * lodScaleBoost);
          const rockHalfW = rockH * (1.05 + 0.42 * hashCoord(cellWx, cellWz, 181));
          const angle = hashCoord(cellWx, cellWz, 191) * Math.PI;
          const rShade = 0.80 + hashCoord(cellWx, cellWz, 193) * 0.24;
          const rockR = srgbToLinear(isSnow ? 0.72 * rShade : isArid ? 0.66 * rShade : 0.48 * rShade);
          const rockG = srgbToLinear(isSnow ? 0.76 * rShade : isArid ? 0.54 * rShade : 0.50 * rShade);
          const rockB = srgbToLinear(isSnow ? 0.82 * rShade : isArid ? 0.40 * rShade : 0.51 * rShade);
          pushGroundedCard(
            ix, iz, ox, oz, idx00, idx10, idx11, idx01,
            rockHalfW, rockH, angle,
            rockR, rockG, rockB,
            -5.0,
            0.30
          );
        }
      }
    }
  }

  const terrainQuads = cells * cells + 4 * cells;
  const treeQuads = treeCards.length * 4; // 2 crossed planes x 2 sides (FrontSide material)
  const totalQuads = terrainQuads + treeQuads;
  const positions = new Float32Array(totalQuads * 12);
  const normals = new Int8Array(totalQuads * 12);
  const uvs = new Float32Array(totalQuads * 8);
  const colors = new Float32Array(totalQuads * 12);
  const tileIndices = new Float32Array(totalQuads * 4);
  const indices = new Uint16Array(totalQuads * 6);

  let pIdx = 0;
  let nIdx = 0;
  let uvIdx = 0;
  let cIdx = 0;
  let tIdx = 0;
  let iIdx = 0;
  let vOffset = 0;

  const emitColoredQuad = (
    x0: number, y0: number, z0: number, r0: number, g0: number, b0: number,
    x1: number, y1: number, z1: number, r1: number, g1: number, b1: number,
    x2: number, y2: number, z2: number, r2: number, g2: number, b2: number,
    x3: number, y3: number, z3: number, r3: number, g3: number, b3: number,
    nx: number, ny: number, nz: number,
    shadeMul: number,
    tileId: number = -2.0,
    u0: number = 0, v0: number = 0,
    u1: number = 0, v1: number = 0,
    u2: number = 0, v2: number = 0,
    u3: number = 0, v3: number = 0
  ) => {
    positions[pIdx++] = x0; positions[pIdx++] = y0; positions[pIdx++] = z0;
    positions[pIdx++] = x1; positions[pIdx++] = y1; positions[pIdx++] = z1;
    positions[pIdx++] = x2; positions[pIdx++] = y2; positions[pIdx++] = z2;
    positions[pIdx++] = x3; positions[pIdx++] = y3; positions[pIdx++] = z3;

    uvs[uvIdx++] = u0; uvs[uvIdx++] = v0;
    uvs[uvIdx++] = u1; uvs[uvIdx++] = v1;
    uvs[uvIdx++] = u2; uvs[uvIdx++] = v2;
    uvs[uvIdx++] = u3; uvs[uvIdx++] = v3;

    const qnx = Math.max(-127, Math.min(127, Math.round(nx * 127)));
    const qny = Math.max(-127, Math.min(127, Math.round(ny * 127)));
    const qnz = Math.max(-127, Math.min(127, Math.round(nz * 127)));
    for (let k = 0; k < 4; k++) {
      normals[nIdx++] = qnx;
      normals[nIdx++] = qny;
      normals[nIdx++] = qnz;
      tileIndices[tIdx++] = tileId;
    }

    colors[cIdx++] = Math.min(1.0, r0 * shadeMul);
    colors[cIdx++] = Math.min(1.0, g0 * shadeMul);
    colors[cIdx++] = Math.min(1.0, b0 * shadeMul);

    colors[cIdx++] = Math.min(1.0, r1 * shadeMul);
    colors[cIdx++] = Math.min(1.0, g1 * shadeMul);
    colors[cIdx++] = Math.min(1.0, b1 * shadeMul);

    colors[cIdx++] = Math.min(1.0, r2 * shadeMul);
    colors[cIdx++] = Math.min(1.0, g2 * shadeMul);
    colors[cIdx++] = Math.min(1.0, b2 * shadeMul);

    colors[cIdx++] = Math.min(1.0, r3 * shadeMul);
    colors[cIdx++] = Math.min(1.0, g3 * shadeMul);
    colors[cIdx++] = Math.min(1.0, b3 * shadeMul);

    indices[iIdx++] = vOffset;
    indices[iIdx++] = vOffset + 1;
    indices[iIdx++] = vOffset + 2;
    indices[iIdx++] = vOffset;
    indices[iIdx++] = vOffset + 2;
    indices[iIdx++] = vOffset + 3;
    vOffset += 4;
  };

  const skirtDepth = Math.max(56, stepMeters * 3.0);

  for (let iz = 0; iz < cells; iz++) {
    const z0 = iz * stepMeters;
    const z1 = (iz + 1) * stepMeters;
    const r0 = iz * stride;
    const r1 = (iz + 1) * stride;

    for (let ix = 0; ix < cells; ix++) {
      const x0 = ix * stepMeters;
      const x1 = (ix + 1) * stepMeters;

      const idx00 = r0 + ix;
      const idx10 = r0 + ix + 1;
      const idx11 = r1 + ix + 1;
      const idx01 = r1 + ix;

      const y00 = hGrid[idx00];
      const y10 = hGrid[idx10];
      const y11 = hGrid[idx11];
      const y01 = hGrid[idx01];

      const dx = ((y10 - y00) + (y11 - y01)) * 0.5;
      const dz = ((y01 - y00) + (y11 - y10)) * 0.5;
      const nxRaw = -dx / stepMeters;
      const nzRaw = -dz / stepMeters;
      const nLen = Math.hypot(nxRaw, 1.0, nzRaw) || 1.0;
      const nx = nxRaw / nLen;
      const ny = 1.0 / nLen;
      const nz = nzRaw / nLen;
      const slopeShade = Math.max(0.84, Math.min(1.06, 0.98 - (dx * 0.004 + dz * 0.003)));

      emitColoredQuad(
        x0, y00, z0, colR[idx00], colG[idx00], colB[idx00],
        x0, y01, z1, colR[idx01], colG[idx01], colB[idx01],
        x1, y11, z1, colR[idx11], colG[idx11], colB[idx11],
        x1, y10, z0, colR[idx10], colG[idx10], colB[idx10],
        nx, ny, nz,
        slopeShade
      );

      if (iz === 0) {
        emitColoredQuad(
          x0, y00 - skirtDepth, z0, colR[idx00] * 0.80, colG[idx00] * 0.82, colB[idx00] * 0.86,
          x0, y00, z0, colR[idx00], colG[idx00], colB[idx00],
          x1, y10, z0, colR[idx10], colG[idx10], colB[idx10],
          x1, y10 - skirtDepth, z0, colR[idx10] * 0.80, colG[idx10] * 0.82, colB[idx10] * 0.86,
          0, 0, -1,
          0.90
        );
      }
      if (iz === cells - 1) {
        emitColoredQuad(
          x0, y01, z1, colR[idx01], colG[idx01], colB[idx01],
          x0, y01 - skirtDepth, z1, colR[idx01] * 0.80, colG[idx01] * 0.82, colB[idx01] * 0.86,
          x1, y11 - skirtDepth, z1, colR[idx11] * 0.80, colG[idx11] * 0.82, colB[idx11] * 0.86,
          x1, y11, z1, colR[idx11], colG[idx11], colB[idx11],
          0, 0, 1,
          0.92
        );
      }
      if (ix === 0) {
        emitColoredQuad(
          x0, y00 - skirtDepth, z0, colR[idx00] * 0.78, colG[idx00] * 0.80, colB[idx00] * 0.85,
          x0, y01 - skirtDepth, z1, colR[idx01] * 0.78, colG[idx01] * 0.80, colB[idx01] * 0.85,
          x0, y01, z1, colR[idx01], colG[idx01], colB[idx01],
          x0, y00, z0, colR[idx00], colG[idx00], colB[idx00],
          -1, 0, 0,
          0.88
        );
      }
      if (ix === cells - 1) {
        emitColoredQuad(
          x1, y10, z0, colR[idx10], colG[idx10], colB[idx10],
          x1, y11, z1, colR[idx11], colG[idx11], colB[idx11],
          x1, y11 - skirtDepth, z1, colR[idx11] * 0.82, colG[idx11] * 0.84, colB[idx11] * 0.88,
          x1, y10 - skirtDepth, z0, colR[idx10] * 0.82, colG[idx10] * 0.84, colB[idx10] * 0.88,
          1, 0, 0,
          0.94
        );
      }
    }
  }

  // Emit double-sided crossed canopy silhouette quads (tileIndex = -3.0 broadleaf, -4.0 conifer)
  for (let i = 0; i < treeCards.length; i++) {
    const tc = treeCards[i];
    const topY = tc.baseY + tc.height;
    for (let plane = 0; plane < 2; plane++) {
      const ang = tc.angle + plane * (Math.PI * 0.5);
      const dx = Math.cos(ang) * tc.halfW;
      const dz = Math.sin(ang) * tc.halfW;
      const x0 = tc.cx - dx;
      const z0 = tc.cz - dz;
      const x1 = tc.cx + dx;
      const z1 = tc.cz + dz;
      const pnx = -Math.sin(ang);
      const pnz = Math.cos(ang);
      const planeShade = plane === 0 ? 1.02 : 0.94;

      const isMeadowCard = tc.tileId < -5.5;
      const baseMul = isMeadowCard ? 0.92 : 0.86;
      const topMul = isMeadowCard ? 1.04 : 1.05;

      // Front face (CCW facing +pn)
      emitColoredQuad(
        x0, tc.baseY, z0, tc.r * baseMul, tc.g * baseMul, tc.b * baseMul,
        x1, tc.baseY, z1, tc.r * baseMul, tc.g * baseMul, tc.b * baseMul,
        x1, topY, z1, tc.r * topMul, tc.g * topMul, tc.b * topMul,
        x0, topY, z0, tc.r * topMul, tc.g * topMul, tc.b * topMul,
        pnx, 0.28, pnz,
        planeShade,
        tc.tileId,
        0, 0, 1, 0, 1, 1, 0, 1
      );

      // Back face (reversed winding facing -pn)
      emitColoredQuad(
        x1, tc.baseY, z1, tc.r * baseMul, tc.g * baseMul, tc.b * baseMul,
        x0, tc.baseY, z0, tc.r * baseMul, tc.g * baseMul, tc.b * baseMul,
        x0, topY, z0, tc.r * topMul, tc.g * topMul, tc.b * topMul,
        x1, topY, z1, tc.r * topMul, tc.g * topMul, tc.b * topMul,
        -pnx, 0.28, -pnz,
        planeShade * 0.97,
        tc.tileId,
        0, 0, 1, 0, 1, 1, 0, 1
      );
    }
  }

  const t1 = performance.now();
  const minSilY = Math.max(0, minLocalY - skirtDepth);
  const maxSilY = maxLocalY + 2;
  const silSections = new Float32Array([
    0,
    iIdx,
    0,
    minSilY,
    0,
    worldSpan,
    maxSilY,
    worldSpan,
  ]);
  return {
    geometry: {
      positions,
      normals,
      uvs,
      colors,
      tileIndices,
      indices,
      sections: silSections,
      torches: new Float32Array(0),
      waterPositions: new Float32Array(0),
      waterNormals: new Int8Array(0),
      waterUvs: new Float32Array(0),
      waterIndices: new Uint32Array(0),
      portalPositions: new Float32Array(0),
      portalNormals: new Int8Array(0),
      portalUvs: new Float32Array(0),
      portalIndices: new Uint32Array(0),
      crystalPositions: new Float32Array(0),
      crystalNormals: new Int8Array(0),
      crystalColors: new Float32Array(0),
      crystalIndices: new Uint32Array(0),
      bbox: [0, minSilY, 0, worldSpan, maxSilY, worldSpan],
    },
    perf: {
      genMs: Math.round((t1 - t0) * 100) / 100,
      meshMs: 0,
      heightTimeMs: Math.round((t1 - t0) * 100) / 100,
      sliceTimeMs: 0,
      terrainSamplingMs: Math.round((t1 - t0) * 1000) / 1000,
      chunkGenerationMs: 0,
      greedyMeshingMs: 0,
      floraGeometryMs: 0,
      totalTimeMs: Math.round((t1 - t0) * 1000) / 1000,
      quads: totalQuads,
    },
  };
}
