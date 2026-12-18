import { MIN_WORLD_Y } from '../procedural';
import { INFERNO_CONFIG } from '../inferno';
import {
  HAS_CUSTOM_MODEL,
  IS_CUBIC_EMPTY_OR_FLORA,
  IS_OPAQUE_OCCLUDER,
  IS_OPEN_OCC,
} from './WorkerConstantsAndBuffers';

export const OCC_NUM_Y = 24;
export const OCC_BAND_SIZE = 32;
export const OCC_OVERWORLD_BASE_LOCAL_Y = 520; // bedrockY (-358) - MIN_WORLD_Y (-878) = 520
const OCC_CELL_COUNT = OCC_NUM_Y * 4; // 96 32x32x32 cells per chunk
const OCC_ALL_OPEN_MASK = 0x3fffff; // 15 face-pair bits (0..14) + 6 face-open bits (15..20) + hasAir (21)
const OCC_PAIR_BIT = new Int32Array(36);
(() => {
  let bit = 0;
  for (let a = 0; a < 6; a++) {
    for (let b = a + 1; b < 6; b++) {
      const mask = 1 << bit++;
      OCC_PAIR_BIT[a * 6 + b] = mask;
      OCC_PAIR_BIT[b * 6 + a] = mask;
    }
  }
})();
const occVisVisited = new Uint8Array(32768);
const occVisQueue = new Int32Array(32768);
const occOpenSlice = new Uint8Array(32768);

export function computeConservativeOcclusionData(
  activeSlice: Uint16Array,
  layerHasBlocks: Uint8Array,
  layerHasVoid: Uint8Array,
  minLy: number,
  maxLy: number,
  _activeLayers: number,
  strideY: number,
  strideZ: number,
  gridBaseWorldY: number,
  bedrockY: number,
  lod: number,
  isInferno: boolean
): { occVisBits: Uint32Array; occColumns: Int16Array } {
  let occVisBits: Uint32Array;
  if (lod <= 2) {
    occVisBits = new Uint32Array(OCC_CELL_COUNT);
    const step = OCC_BAND_SIZE / lod;
    const stepSq = step * step;
    const stepVol = step * stepSq;
    const occBaseWorldY = isInferno ? MIN_WORLD_Y : bedrockY;
    const shift = step === 32 ? 5 : 4;
    const shift2 = shift + shift;
    const stepMask = step - 1;

    for (let qy = 0; qy < OCC_NUM_Y; qy++) {
      const cellWorldMinY = occBaseWorldY + qy * OCC_BAND_SIZE;
      const lyStart = Math.floor((cellWorldMinY - gridBaseWorldY) / lod);
      const lyEnd = lyStart + step - 1;

      if (lyStart > maxLy) {
        for (let qxz = 0; qxz < 4; qxz++) {
          occVisBits[(qy << 2) | qxz] = OCC_ALL_OPEN_MASK;
        }
        continue;
      }
      if (lyEnd < minLy) {
        const belowMask =
          isInferno && gridBaseWorldY + lyEnd * lod > bedrockY + INFERNO_CONFIG.BOTTOM_DISPLAY_Y
            ? OCC_ALL_OPEN_MASK
            : 0;
        for (let qxz = 0; qxz < 4; qxz++) {
          occVisBits[(qy << 2) | qxz] = belowMask;
        }
        continue;
      }

      const overlapStart = Math.max(minLy, lyStart);
      const overlapEnd = Math.min(maxLy, lyEnd);
      let anyVoid = lyEnd > maxLy || (isInferno && lyStart < minLy);
      let anyBlocks = !isInferno && lyStart < minLy;
      for (let ly = overlapStart; ly <= overlapEnd; ly++) {
        const rel = ly - minLy;
        if (layerHasVoid[rel]) anyVoid = true;
        if (layerHasBlocks[rel]) anyBlocks = true;
      }

      if (!anyVoid) continue;
      if (!anyBlocks) {
        for (let qxz = 0; qxz < 4; qxz++) {
          occVisBits[(qy << 2) | qxz] = OCC_ALL_OPEN_MASK;
        }
        continue;
      }

      for (let qz = 0; qz < 2; qz++) {
        const zOff = qz * step;
        for (let qx = 0; qx < 2; qx++) {
          const xOff = qx * step;
          let openCount = 0;
          for (let vy = 0; vy < step; vy++) {
            const ay = lyStart + vy;
            const ySliceOff = vy * stepSq;
            if (ay > maxLy) {
              const fillVal = !(isInferno && gridBaseWorldY + ay * lod === bedrockY) ? 1 : 0;
              occOpenSlice.fill(fillVal, ySliceOff, ySliceOff + stepSq);
              if (fillVal === 1) openCount += stepSq;
            } else if (ay < minLy) {
              const fillVal =
                isInferno && gridBaseWorldY + ay * lod > bedrockY + INFERNO_CONFIG.BOTTOM_DISPLAY_Y ? 1 : 0;
              occOpenSlice.fill(fillVal, ySliceOff, ySliceOff + stepSq);
              if (fillVal === 1) openCount += stepSq;
            } else {
              const yBase = xOff + (ay - minLy) * strideY;
              for (let vz = 0; vz < step; vz++) {
                const rowBase = yBase + (zOff + vz) * strideZ;
                const occRow = ySliceOff + vz * step;
                for (let vx = 0; vx < step; vx++) {
                  const open = IS_OPEN_OCC[activeSlice[rowBase + vx]];
                  occOpenSlice[occRow + vx] = open;
                  openCount += open;
                }
              }
            }
          }

          if (openCount === stepVol) {
            occVisBits[(qy << 2) | (qz << 1) | qx] = OCC_ALL_OPEN_MASK;
            continue;
          }
          if (openCount === 0) {
            occVisBits[(qy << 2) | (qz << 1) | qx] = 0;
            continue;
          }

          occVisVisited.fill(0, 0, stepVol);
          let cellMask = 0;

          for (let vy = 0; vy < step && cellMask !== OCC_ALL_OPEN_MASK; vy++) {
            const onYFace = vy === 0 || vy === stepMask;
            const ySliceOff = vy * stepSq;
            for (let vz = 0; vz < step && cellMask !== OCC_ALL_OPEN_MASK; vz++) {
              const onZFace = vz === 0 || vz === stepMask;
              const rowOff = ySliceOff + vz * step;
              for (let vx = 0; vx < step; vx++) {
                if (!onYFace && !onZFace && vx !== 0 && vx !== stepMask) continue;
                const startIdx = rowOff + vx;
                if (occVisVisited[startIdx] !== 0 || occOpenSlice[startIdx] === 0) continue;

                occVisVisited[startIdx] = 1;
                let qHead = 0;
                let qTail = 0;
                occVisQueue[qTail++] = startIdx;
                let faceMask = 0;

                while (qHead < qTail) {
                  const cur = occVisQueue[qHead++];
                  const cy = cur >>> shift2;
                  const cz = (cur >>> shift) & stepMask;
                  const cxLocal = cur & stepMask;

                  if (cxLocal === 0) faceMask |= 1;
                  if (cxLocal === stepMask) faceMask |= 2;
                  if (cy === 0) faceMask |= 4;
                  if (cy === stepMask) faceMask |= 8;
                  if (cz === 0) faceMask |= 16;
                  if (cz === stepMask) faceMask |= 32;
                  if (faceMask === 63) break;

                  if (cxLocal > 0) {
                    const ni = cur - 1;
                    if (occVisVisited[ni] === 0 && occOpenSlice[ni] !== 0) {
                      occVisVisited[ni] = 1;
                      occVisQueue[qTail++] = ni;
                    }
                  }
                  if (cxLocal < stepMask) {
                    const ni = cur + 1;
                    if (occVisVisited[ni] === 0 && occOpenSlice[ni] !== 0) {
                      occVisVisited[ni] = 1;
                      occVisQueue[qTail++] = ni;
                    }
                  }
                  if (cy > 0) {
                    const ni = cur - stepSq;
                    if (occVisVisited[ni] === 0 && occOpenSlice[ni] !== 0) {
                      occVisVisited[ni] = 1;
                      occVisQueue[qTail++] = ni;
                    }
                  }
                  if (cy < stepMask) {
                    const ni = cur + stepSq;
                    if (occVisVisited[ni] === 0 && occOpenSlice[ni] !== 0) {
                      occVisVisited[ni] = 1;
                      occVisQueue[qTail++] = ni;
                    }
                  }
                  if (cz > 0) {
                    const ni = cur - step;
                    if (occVisVisited[ni] === 0 && occOpenSlice[ni] !== 0) {
                      occVisVisited[ni] = 1;
                      occVisQueue[qTail++] = ni;
                    }
                  }
                  if (cz < stepMask) {
                    const ni = cur + step;
                    if (occVisVisited[ni] === 0 && occOpenSlice[ni] !== 0) {
                      occVisVisited[ni] = 1;
                      occVisQueue[qTail++] = ni;
                    }
                  }
                }

                if (faceMask === 63) {
                  cellMask = OCC_ALL_OPEN_MASK;
                  break;
                }
                cellMask |= (faceMask << 15) | 0x200000;
                for (let fA = 0; fA < 5; fA++) {
                  if ((faceMask & (1 << fA)) === 0) continue;
                  for (let fB = fA + 1; fB < 6; fB++) {
                    if ((faceMask & (1 << fB)) !== 0) {
                      cellMask |= OCC_PAIR_BIT[fA * 6 + fB];
                    }
                  }
                }
              }
            }
          }

          occVisBits[(qy << 2) | (qz << 1) | qx] = cellMask;
        }
      }
    }
  } else {
    occVisBits = new Uint32Array(0);
  }

  let occColumns: Int16Array;
  if (!isInferno && lod <= 4) {
    occColumns = new Int16Array(128);
    const cellCols = Math.max(1, 8 / lod);
    const minSolidBlocks = Math.max(1, Math.ceil(4 / lod));
    let occTopLy = maxLy;
    while (occTopLy >= minLy && layerHasBlocks[occTopLy - minLy] === 0) {
      occTopLy--;
    }
    for (let oz = 0; oz < 8; oz++) {
      for (let ox = 0; ox < 8; ox++) {
        let cellSealMaxY = 32767;
        let cellSealMinY = -32768;
        let cellValid = true;

        for (let dz = 0; dz < cellCols && cellValid; dz++) {
          const lz = oz * cellCols + dz;
          const zSliceOff = lz * strideZ;
          for (let dx = 0; dx < cellCols; dx++) {
            const lx = ox * cellCols + dx;
            const colBase = lx + zSliceOff;

            let foundSpan = false;
            let ly = occTopLy;
            while (ly >= minLy) {
              while (ly >= minLy) {
                const blk = activeSlice[colBase + (ly - minLy) * strideY];
                if (
                  IS_OPAQUE_OCCLUDER[blk] !== 0 &&
                  HAS_CUSTOM_MODEL[blk] === 0 &&
                  IS_CUBIC_EMPTY_OR_FLORA[blk] === 0
                ) {
                  break;
                }
                ly--;
              }
              if (ly < minLy) break;

              const spanTopLy = ly;
              while (ly >= minLy) {
                const blk = activeSlice[colBase + (ly - minLy) * strideY];
                if (
                  IS_OPAQUE_OCCLUDER[blk] === 0 ||
                  HAS_CUSTOM_MODEL[blk] !== 0 ||
                  IS_CUBIC_EMPTY_OR_FLORA[blk] !== 0
                ) {
                  break;
                }
                ly--;
              }
              const spanBotLy = ly + 1;
              if (spanTopLy - spanBotLy + 1 >= minSolidBlocks || spanBotLy === minLy) {
                const topWy = gridBaseWorldY + spanTopLy * lod;
                const botWy = spanBotLy === minLy ? bedrockY : gridBaseWorldY + spanBotLy * lod;
                if (topWy < cellSealMaxY) cellSealMaxY = topWy;
                if (botWy > cellSealMinY) cellSealMinY = botWy;
                foundSpan = true;
                break;
              }
            }

            if (!foundSpan) {
              cellValid = false;
              break;
            }
          }
        }

        const outIdx = (oz * 8 + ox) * 2;
        if (!cellValid || cellSealMaxY - cellSealMinY < 4) {
          occColumns[outIdx] = 32767;
          occColumns[outIdx + 1] = -32768;
        } else {
          occColumns[outIdx] = cellSealMinY;
          occColumns[outIdx + 1] = cellSealMaxY;
        }
      }
    }
  } else {
    occColumns = new Int16Array(0);
  }

  return { occVisBits, occColumns };
}
