import { BlockType, isExplosiveHellstoneBlock, isFloraBlock } from './BlockRegistry';
import { ModifiedBlocksIndex } from './ModifiedBlocksIndex';
import {
  INFERNO_CONFIG,
  sampleInfernoColumn,
} from './inferno';
import {
  CHUNK_SIZE,
  MIN_WORLD_Y,
  MAX_WORLD_Y,
  SEA_LEVEL_Y,
  getBedrockZeroInternalY,
  getTerrainHeight,
  toDisplayY,
  fromDisplayY,
} from './procedural';

export type PortalPlane = 'xy' | 'zy';

export interface PortalBlockMutation {
  x: number;
  y: number;
  z: number;
  type: number;
}

export interface DetectedPortalFrame {
  plane: PortalPlane;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  interiorBlocks: Array<{ x: number; y: number; z: number }>;
  frameBlocks: Array<{ x: number; y: number; z: number }>;
}

export interface PortalActivationResult {
  sourcePortal: DetectedPortalFrame;
  counterpartDeltaY: number;
  counterpartMinY: number;
  mutations: PortalBlockMutation[];
  touchedChunks: Array<{ cx: number; cz: number; isInferno: boolean }>;
}

// High generous safety cap for flood-fill so frames have no practical size limit (up to 4096 interior blocks)
// while still terminating in < 0.4ms if fire is placed in open air.
const MAX_PORTAL_INTERIOR_BLOCKS = 4096;
const MAX_PORTAL_SPAN = 128;

export function isPortalFrameBlock(blockId: number): boolean {
  return blockId === BlockType.HELLSTONE || isExplosiveHellstoneBlock(blockId);
}

export function isPassablePortalInteriorCandidate(blockId: number): boolean {
  return (
    blockId === 0 ||
    blockId === BlockType.FIRE ||
    blockId === BlockType.INFERNO_PORTAL ||
    isFloraBlock(blockId)
  );
}

/**
 * Runs a 2D 4-connected flood-fill in the specified vertical plane ('xy' at fixed Z, or 'zy' at fixed X)
 * starting from (startX, startY, startZ).
 * Succeeds if and only if the connected interior region is 100% enclosed by Pedra Infernal (HELLSTONE).
 */
export function detectClosedVerticalHellstoneFrame(
  startX: number,
  startY: number,
  startZ: number,
  plane: PortalPlane,
  getBlock: (x: number, y: number, z: number) => number
): DetectedPortalFrame | null {
  const bedrockZeroY = getBedrockZeroInternalY();
  const startId = getBlock(startX, startY, startZ);
  if (!isPassablePortalInteriorCandidate(startId)) {
    return null;
  }

  const isSourceInferno = startY < bedrockZeroY;
  const minAllowedY = isSourceInferno ? MIN_WORLD_Y + 2 : bedrockZeroY + 1;
  const maxAllowedY = isSourceInferno ? bedrockZeroY - 1 : MAX_WORLD_Y - 2;

  const visited = new Set<string>();
  const frameSet = new Set<string>();
  const interiorBlocks: Array<{ x: number; y: number; z: number }> = [];
  const frameBlocks: Array<{ x: number; y: number; z: number }> = [];

  const queueU: number[] = [];
  const queueY: number[] = [];

  const startU = plane === 'xy' ? startX : startZ;
  queueU.push(startU);
  queueY.push(startY);
  visited.add(`${startU},${startY}`);

  let minU = startU;
  let maxU = startU;
  let minY = startY;
  let maxY = startY;

  const dU = [1, -1, 0, 0];
  const dY = [0, 0, 1, -1];

  let head = 0;
  while (head < queueU.length) {
    const u = queueU[head];
    const y = queueY[head];
    head++;

    const wx = plane === 'xy' ? u : startX;
    const wz = plane === 'xy' ? startZ : u;
    interiorBlocks.push({ x: wx, y, z: wz });

    if (interiorBlocks.length > MAX_PORTAL_INTERIOR_BLOCKS) {
      return null;
    }

    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;

    if (maxU - minU > MAX_PORTAL_SPAN || maxY - minY > MAX_PORTAL_SPAN) {
      return null;
    }

    for (let dir = 0; dir < 4; dir++) {
      const nu = u + dU[dir];
      const ny = y + dY[dir];
      if (ny < minAllowedY || ny > maxAllowedY) {
        return null;
      }

      const nwx = plane === 'xy' ? nu : startX;
      const nwz = plane === 'xy' ? startZ : nu;
      const nb = getBlock(nwx, ny, nwz);

      if (isPortalFrameBlock(nb)) {
        const fKey = `${nwx},${ny},${nwz}`;
        if (!frameSet.has(fKey)) {
          frameSet.add(fKey);
          frameBlocks.push({ x: nwx, y: ny, z: nwz });
        }
      } else if (isPassablePortalInteriorCandidate(nb)) {
        const vKey = `${nu},${ny}`;
        if (!visited.has(vKey)) {
          visited.add(vKey);
          queueU.push(nu);
          queueY.push(ny);
        }
      } else {
        // Touched a non-Hellstone solid/fluid block -> frame is not purely enclosed by Hellstone
        return null;
      }
    }
  }

  const width = maxU - minU + 1;
  const height = maxY - minY + 1;
  // Minimum vertical portal opening: at least 1 block wide and 2 blocks tall (or 2x2+)
  if (width < 1 || height < 2 || interiorBlocks.length < 2) {
    return null;
  }

  // Also include diagonal corner cells around the interior perimeter so counterpart frames have full solid corners
  const diagU = [-1, 1, -1, 1];
  const diagY = [-1, -1, 1, 1];
  for (let i = 0; i < interiorBlocks.length; i++) {
    const ib = interiorBlocks[i];
    const u = plane === 'xy' ? ib.x : ib.z;
    for (let d = 0; d < 4; d++) {
      const cu = u + diagU[d];
      const cy = ib.y + diagY[d];
      if (visited.has(`${cu},${cy}`)) continue;
      const cwx = plane === 'xy' ? cu : startX;
      const cwz = plane === 'xy' ? startZ : cu;
      const fKey = `${cwx},${cy},${cwz}`;
      if (!frameSet.has(fKey)) {
        frameSet.add(fKey);
        frameBlocks.push({ x: cwx, y: cy, z: cwz });
      }
    }
  }

  return {
    plane,
    minX: plane === 'xy' ? minU : startX,
    maxX: plane === 'xy' ? maxU : startX,
    minY,
    maxY,
    minZ: plane === 'zy' ? minU : startZ,
    maxZ: plane === 'zy' ? maxU : startZ,
    interiorBlocks,
    frameBlocks,
  };
}

/**
 * Calculates the accessible destination Y (internal Y) for the counterpart portal frame
 * at the exact same (X, Z) coordinate in the opposite dimension.
 *
 * Rules:
 * - Overworld -> Inferno:
 *   Uses the exact same (X, Z), calculates the negative Inferno height corresponding to the Overworld Y layer,
 *   and snaps to the most accessible island or terrain in the (X, Z) cavern of the Inferno.
 * - Inferno -> Overworld:
 *   Uses the exact same (X, Z) and snaps to the most accessible Overworld surface at (X, Z).
 */
export function calculateCounterpartPortalMinInternalY(
  portal: DetectedPortalFrame,
  getBlock: (x: number, y: number, z: number) => number
): { counterpartMinY: number; needsSupportPlatform: boolean } {
  const bedrockZeroY = getBedrockZeroInternalY();
  const centerX = Math.round((portal.minX + portal.maxX) * 0.5);
  const centerZ = Math.round((portal.minZ + portal.maxZ) * 0.5);
  const portalHeight = portal.maxY - portal.minY + 1;
  const isSourceInInferno = portal.minY < bedrockZeroY;

  if (!isSourceInInferno) {
    // Source is in Overworld -> Destination is in Inferno (negative Display Y)
    const overworldDisplayY = Math.max(1, toDisplayY(portal.minY));
    // Map Overworld Display Y (typically 60..620, sea level = 358) to a target negative Display Y in the Inferno [-496 .. -35]
    const mappedNegativeDisplayY = Math.max(
      -496,
      Math.min(-35, -Math.round((overworldDisplayY / 620) * 460 + 25))
    );
    const directNegatedDisplayY = Math.max(-496, Math.min(-35, -overworldDisplayY));
    const targetInfernoDisplayY = Math.round(directNegatedDisplayY * 0.65 + mappedNegativeDisplayY * 0.35);

    const col = sampleInfernoColumn(centerX, centerZ);
    const maxSafeTopDisplayY = col.ceilingBottomDisplayY - portalHeight - 3;
    const minSafeBotDisplayY = INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y + 3; // >= -497 (above -500 lava ocean)

    const candidateDisplayYs: number[] = [];

    if (col.hasIsland) {
      candidateDisplayYs.push(col.floorSurfaceDisplayY + 1);
    }
    if (col.hasUpperIsland) {
      candidateDisplayYs.push(col.upperFloorSurfaceDisplayY + 1);
    }

    // Also sample along the portal's horizontal span if center happens to sit right on an island edge
    if (candidateDisplayYs.length === 0) {
      const probeOffsets = [-2, 2, -4, 4];
      for (let i = 0; i < probeOffsets.length; i++) {
        const off = probeOffsets[i];
        const px = portal.plane === 'xy' ? centerX + off : centerX;
        const pz = portal.plane === 'zy' ? centerZ + off : centerZ;
        const pCol = sampleInfernoColumn(px, pz);
        if (pCol.hasIsland) {
          candidateDisplayYs.push(pCol.floorSurfaceDisplayY + 1);
          break;
        }
        if (pCol.hasUpperIsland) {
          candidateDisplayYs.push(pCol.upperFloorSurfaceDisplayY + 1);
          break;
        }
      }
    }

    if (candidateDisplayYs.length > 0) {
      // Pick the island surface in the (X, Z) cavern closest to the target Inferno Y layer corresponding to Overworld Y
      let bestDisplayY = candidateDisplayYs[0];
      let bestDist = Math.abs(bestDisplayY - targetInfernoDisplayY);
      for (let i = 1; i < candidateDisplayYs.length; i++) {
        const d = Math.abs(candidateDisplayYs[i] - targetInfernoDisplayY);
        if (d < bestDist) {
          bestDist = d;
          bestDisplayY = candidateDisplayYs[i];
        }
      }

      bestDisplayY = Math.max(minSafeBotDisplayY, Math.min(maxSafeTopDisplayY, bestDisplayY));
      let internalY = fromDisplayY(bestDisplayY);

      // Step upward if the surface has a local spike, tree trunk, or lava pool so the portal rests on accessible ground
      for (let dy = 0; dy <= 18; dy++) {
        const testY = internalY + dy;
        if (toDisplayY(testY) > maxSafeTopDisplayY) break;
        const blkAt = getBlock(centerX, testY, centerZ);
        const blkAbove = getBlock(centerX, testY + 1, centerZ);
        if (
          (blkAt === 0 || blkAt === BlockType.FIRE || blkAt === BlockType.INFERNO_PORTAL) &&
          (blkAbove === 0 || blkAbove === BlockType.INFERNO_PORTAL)
        ) {
          internalY = testY;
          break;
        }
      }

      return {
        counterpartMinY: internalY,
        needsSupportPlatform: true,
      };
    }

    // No island directly at (centerX, centerZ): place at the corresponding negative Inferno Y with a Hellstone platform
    const fallbackDisplayY = Math.max(
      INFERNO_CONFIG.LAVA_OCEAN_DISPLAY_Y + 18,
      Math.min(maxSafeTopDisplayY, targetInfernoDisplayY)
    );
    return {
      counterpartMinY: fromDisplayY(fallbackDisplayY),
      needsSupportPlatform: true,
    };
  } else {
    // Source is in Inferno -> Destination is in Overworld at the exact same (X, Z)
    const { height } = getTerrainHeight(centerX, centerZ);
    const baseOverworldY = Math.max(height + 1, SEA_LEVEL_Y + 1, bedrockZeroY + 4);
    const clampedY = Math.min(MAX_WORLD_Y - portalHeight - 3, baseOverworldY);
    return {
      counterpartMinY: clampedY,
      needsSupportPlatform: true,
    };
  }
}

/**
 * Builds the full list of block mutations for activating a Hellstone portal AND automatically constructing
 * its linked counterpart Hellstone frame + portal in the opposite dimension at the same (X, Z).
 */
export function buildPortalActivationMutations(
  portal: DetectedPortalFrame,
  getBlock: (x: number, y: number, z: number) => number
): PortalActivationResult {
  const { counterpartMinY, needsSupportPlatform } = calculateCounterpartPortalMinInternalY(portal, getBlock);
  const counterpartDeltaY = counterpartMinY - portal.minY;
  const bedrockZeroY = getBedrockZeroInternalY();

  const mutMap = new Map<string, PortalBlockMutation>();
  const setMut = (x: number, y: number, z: number, type: number) => {
    if (y === bedrockZeroY || y <= MIN_WORLD_Y || y >= MAX_WORLD_Y) return;
    mutMap.set(`${x},${y},${z}`, { x, y, z, type });
  };

  // 1. Fill source frame interior with BlockType.INFERNO_PORTAL
  for (let i = 0; i < portal.interiorBlocks.length; i++) {
    const b = portal.interiorBlocks[i];
    setMut(b.x, b.y, b.z, BlockType.INFERNO_PORTAL);
  }

  // 2. Clear air 3 blocks in front and behind the counterpart portal opening & build a safe Hellstone landing pad beneath
  if (needsSupportPlatform) {
    const padMinX = portal.plane === 'xy' ? portal.minX - 1 : portal.minX - 3;
    const padMaxX = portal.plane === 'xy' ? portal.maxX + 1 : portal.maxX + 3;
    const padMinZ = portal.plane === 'zy' ? portal.minZ - 1 : portal.minZ - 3;
    const padMaxZ = portal.plane === 'zy' ? portal.maxZ + 1 : portal.maxZ + 3;
    const floorY = counterpartMinY - 1;
    const subFloorY = counterpartMinY - 2;

    for (let x = padMinX; x <= padMaxX; x++) {
      for (let z = padMinZ; z <= padMaxZ; z++) {
        const perpDist =
          portal.plane === 'xy' ? Math.abs(z - portal.minZ) : Math.abs(x - portal.minX);
        if (perpDist <= 2) {
          // Solid Hellstone landing platform under the frame and front/back thresholds
          setMut(x, floorY, z, BlockType.HELLSTONE);
          const existingSub = getBlock(x, subFloorY, z);
          if (existingSub === 0 || existingSub === BlockType.LAVA || existingSub === BlockType.WATER) {
            setMut(x, subFloorY, z, BlockType.DARK_BASALT);
          }
        }

        // Clear a walkable 3-block-deep sightline corridor in front and behind the counterpart portal
        const isFrontOrBack =
          portal.plane === 'xy' ? z !== portal.minZ : x !== portal.minX;
        if (isFrontOrBack) {
          const clearTopY = Math.max(portal.maxY + counterpartDeltaY, counterpartMinY + 3);
          for (let cy = counterpartMinY; cy <= clearTopY; cy++) {
            const existing = getBlock(x, cy, z);
            if (existing !== 0 && existing !== BlockType.INFERNO_PORTAL) {
              setMut(x, cy, z, 0);
            }
          }
        }
      }
    }
  }

  // 3. Replicate all Hellstone frame blocks at (x, y + counterpartDeltaY, z)
  for (let i = 0; i < portal.frameBlocks.length; i++) {
    const fb = portal.frameBlocks[i];
    setMut(fb.x, fb.y + counterpartDeltaY, fb.z, BlockType.HELLSTONE);
  }

  // 4. Replicate all portal interior blocks at (x, y + counterpartDeltaY, z)
  for (let i = 0; i < portal.interiorBlocks.length; i++) {
    const ib = portal.interiorBlocks[i];
    setMut(ib.x, ib.y + counterpartDeltaY, ib.z, BlockType.INFERNO_PORTAL);
  }

  const mutations = Array.from(mutMap.values());
  const chunkKeySet = new Set<string>();
  const touchedChunks: Array<{ cx: number; cz: number; isInferno: boolean }> = [];

  for (let i = 0; i < mutations.length; i++) {
    const m = mutations[i];
    const cx = Math.floor(m.x / CHUNK_SIZE);
    const cz = Math.floor(m.z / CHUNK_SIZE);
    const isInf = m.y < bedrockZeroY;
    const cKey = `${cx},${cz},${isInf ? 1 : 0}`;
    if (!chunkKeySet.has(cKey)) {
      chunkKeySet.add(cKey);
      touchedChunks.push({ cx, cz, isInferno: isInf });
    }
  }

  return {
    sourcePortal: portal,
    counterpartDeltaY,
    counterpartMinY,
    mutations,
    touchedChunks,
  };
}

/**
 * Attempts to ignite a vertical Hellstone portal when Fire is placed at (fireX, fireY, fireZ).
 * Tests both vertical orientations ('xy' and 'zy'), plus immediate adjacent interior cells if fire was clicked against a pillar.
 */
export function tryIgniteHellstonePortalAt(
  fireX: number,
  fireY: number,
  fireZ: number,
  getBlock: (x: number, y: number, z: number) => number
): PortalActivationResult | null {
  const candidates: Array<{ x: number; y: number; z: number }> = [
    { x: fireX, y: fireY, z: fireZ },
    { x: fireX, y: fireY + 1, z: fireZ },
  ];

  for (let c = 0; c < candidates.length; c++) {
    const pt = candidates[c];
    const xyFrame = detectClosedVerticalHellstoneFrame(pt.x, pt.y, pt.z, 'xy', getBlock);
    if (xyFrame) {
      return buildPortalActivationMutations(xyFrame, getBlock);
    }
    const zyFrame = detectClosedVerticalHellstoneFrame(pt.x, pt.y, pt.z, 'zy', getBlock);
    if (zyFrame) {
      return buildPortalActivationMutations(zyFrame, getBlock);
    }
  }

  return null;
}

/**
 * If the player placed a Hellstone block to finish closing a frame that ALREADY had a Fire block burning inside it,
 * checks nearby Fire blocks and ignites the portal automatically.
 */
export function tryIgnitePortalFromPlacedHellstone(
  hx: number,
  hy: number,
  hz: number,
  getBlock: (x: number, y: number, z: number) => number
): PortalActivationResult | null {
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      for (let dz = -3; dz <= 3; dz++) {
        if (dx !== 0 && dz !== 0) continue; // Only check along vertical planes sharing X or Z with the placed Hellstone
        const fx = hx + dx;
        const fy = hy + dy;
        const fz = hz + dz;
        if (getBlock(fx, fy, fz) === BlockType.FIRE) {
          const res = tryIgniteHellstonePortalAt(fx, fy, fz, getBlock);
          if (res) return res;
        }
      }
    }
  }
  return null;
}

/**
 * Collects all connected BlockType.INFERNO_PORTAL blocks when a portal block or adjacent Hellstone frame block is broken,
 * returning mutations to clear the broken portal interior back to Air (0).
 */
export function buildPortalDeactivationMutations(
  brokenX: number,
  brokenY: number,
  brokenZ: number,
  getBlock: (x: number, y: number, z: number) => number
): PortalBlockMutation[] {
  const seeds: Array<{ x: number; y: number; z: number }> = [];
  const offsets = [
    [0, 0, 0],
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];

  for (let i = 0; i < offsets.length; i++) {
    const nx = brokenX + offsets[i][0];
    const ny = brokenY + offsets[i][1];
    const nz = brokenZ + offsets[i][2];
    if (getBlock(nx, ny, nz) === BlockType.INFERNO_PORTAL) {
      seeds.push({ x: nx, y: ny, z: nz });
    }
  }

  if (seeds.length === 0) return [];

  const visited = new Set<string>();
  const mutations: PortalBlockMutation[] = [];
  const queue: Array<{ x: number; y: number; z: number }> = [];

  for (let i = 0; i < seeds.length; i++) {
    const s = seeds[i];
    const k = `${s.x},${s.y},${s.z}`;
    if (!visited.has(k)) {
      visited.add(k);
      queue.push(s);
    }
  }

  let head = 0;
  while (head < queue.length && mutations.length < MAX_PORTAL_INTERIOR_BLOCKS) {
    const cur = queue[head++];
    mutations.push({ x: cur.x, y: cur.y, z: cur.z, type: 0 });

    for (let i = 1; i < offsets.length; i++) {
      const nx = cur.x + offsets[i][0];
      const ny = cur.y + offsets[i][1];
      const nz = cur.z + offsets[i][2];
      const k = `${nx},${ny},${nz}`;
      if (!visited.has(k) && getBlock(nx, ny, nz) === BlockType.INFERNO_PORTAL) {
        visited.add(k);
        queue.push({ x: nx, y: ny, z: nz });
      }
    }
  }

  return mutations;
}

/**
 * Resolves the instant counterpart destination when the player walks into a Portal block at (portalX, portalY, portalZ).
 * If a counterpart portal does not yet exist in modifiedBlocks at (portalX, portalZ) in the opposite dimension,
 * generates the counterpart frame mutations automatically so every portal links seamlessly!
 */
export function resolveInstantPortalCrossDestination(
  playerX: number,
  playerY: number,
  playerZ: number,
  portalX: number,
  portalY: number,
  portalZ: number,
  playerYaw: number,
  velX: number,
  velZ: number,
  getBlock: (x: number, y: number, z: number) => number,
  modifiedBlocks?: Record<string, number>
): {
  destX: number;
  destY: number;
  destZ: number;
  destIsInferno: boolean;
  autoCreatedMutations?: PortalBlockMutation[];
} {
  const bedrockZeroY = getBedrockZeroInternalY();
  const sourceIsInferno = portalY < bedrockZeroY;
  const destIsInferno = !sourceIsInferno;

  // 1. Find lowest Y of the source portal column at (portalX, portalZ)
  let sourceMinY = portalY;
  while (
    sourceMinY > MIN_WORLD_Y + 2 &&
    getBlock(portalX, sourceMinY - 1, portalZ) === BlockType.INFERNO_PORTAL
  ) {
    sourceMinY--;
  }
  const relY = Math.max(0, Math.min(32, playerY - sourceMinY));

  // Detect portal plane orientation ('xy' has portal/frame neighbors along X; 'zy' along Z)
  const hasXNeighbor =
    getBlock(portalX + 1, portalY, portalZ) === BlockType.INFERNO_PORTAL ||
    getBlock(portalX - 1, portalY, portalZ) === BlockType.INFERNO_PORTAL ||
    isPortalFrameBlock(getBlock(portalX + 1, portalY, portalZ)) ||
    isPortalFrameBlock(getBlock(portalX - 1, portalY, portalZ));
  const plane: PortalPlane = hasXNeighbor ? 'xy' : 'zy';

  // 2. Search for an existing counterpart portal block at or near (portalX, portalZ) in the opposite dimension
  let destPortalMinY: number | null = null;
  if (modifiedBlocks) {
    const portalBlocks = ModifiedBlocksIndex.getPortalBlocks(undefined, modifiedBlocks);
    for (let i = 0; i < portalBlocks.length; i++) {
      const p = portalBlocks[i];
      if (Math.abs(p.x - portalX) > 6 || Math.abs(p.z - portalZ) > 6) continue;
      const inDestRealm = destIsInferno ? p.y < bedrockZeroY : p.y > bedrockZeroY;
      if (inDestRealm && (destPortalMinY === null || p.y < destPortalMinY)) {
        destPortalMinY = p.y;
      }
    }
  }

  let autoCreatedMutations: PortalBlockMutation[] | undefined;

  // 3. If no counterpart portal exists at (portalX, portalZ) yet, construct a standard 4x5 counterpart frame on the spot!
  if (destPortalMinY === null) {
    const syntheticFrame: DetectedPortalFrame = {
      plane,
      minX: plane === 'xy' ? portalX : portalX,
      maxX: plane === 'xy' ? portalX + 1 : portalX,
      minY: sourceMinY,
      maxY: sourceMinY + 2,
      minZ: plane === 'zy' ? portalZ : portalZ,
      maxZ: plane === 'zy' ? portalZ + 1 : portalZ,
      interiorBlocks: [],
      frameBlocks: [],
    };
    for (let u = -1; u <= 2; u++) {
      for (let dy = -1; dy <= 3; dy++) {
        const wx = plane === 'xy' ? portalX + u : portalX;
        const wy = sourceMinY + dy;
        const wz = plane === 'zy' ? portalZ + u : portalZ;
        if (u >= 0 && u <= 1 && dy >= 0 && dy <= 2) {
          syntheticFrame.interiorBlocks.push({ x: wx, y: wy, z: wz });
        } else {
          syntheticFrame.frameBlocks.push({ x: wx, y: wy, z: wz });
        }
      }
    }
    const built = buildPortalActivationMutations(syntheticFrame, getBlock);
    destPortalMinY = built.counterpartMinY;
    autoCreatedMutations = built.mutations;
  }

  const destY = destPortalMinY + relY;

  // Step cleanly across the destination portal center plane (0.44m past center along travel/look direction)
  // while preserving exact lateral position so camera perspective is 100% continuous across the threshold
  const lookDirX = -Math.sin(playerYaw);
  const lookDirZ = -Math.cos(playerYaw);
  let destX = playerX;
  let destZ = playerZ;
  if (plane === 'xy') {
    const signZ = Math.abs(velZ) > 0.08 ? Math.sign(velZ) : Math.sign(lookDirZ) || 1;
    destZ = portalZ + 0.5 + signZ * 0.44;
  } else {
    const signX = Math.abs(velX) > 0.08 ? Math.sign(velX) : Math.sign(lookDirX) || 1;
    destX = portalX + 0.5 + signX * 0.44;
  }

  return {
    destX,
    destY,
    destZ,
    destIsInferno,
    autoCreatedMutations,
  };
}
