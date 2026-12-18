import { useNavigationStore } from '../../store/navigationStore';
import { useChatStore } from '../../store/chatStore';
import { useInputStore } from '../../store/inputStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useInventoryStore } from '../../store/inventoryStore';
import { usePlayerStore } from '../../store/playerStore';
import { useWorldStore } from '../../store/worldStore';
import type { Store } from '../../store/types';
import {
  BlockType,
  isBloodBlock,
  isCorpsePartBlock,
  isFireBlock,
  isInfernoPortalBlock,
  isLavaBlock,
  isSolidCollidableBlock,
  isWaterBlock,
  getBlockId,
} from '../../world/BlockRegistry';
import { GlobalClimateManager } from '../../world/climate/GlobalClimateManager';
import { ModifiedBlocksIndex } from '../../world/ModifiedBlocksIndex';
import { getNearestKingdomSpec } from '../../world/OverworldKingdoms';
import {
  SEA_LEVEL_Y,
  getBedrockZeroInternalY,
  getProceduralBlockType,
  getTerrainHeight,
} from '../../world/procedural';
import { registerSeedChangeListener } from '../../world/seed';
import { registerWorldGenConfigListener } from '../../world/WorldSettings';

const ID_INFERNO_PORTAL = getBlockId('sc:inferno_portal');

// High-speed zero-allocation integer-keyed collision & height caches
const MAX_BLOCK_CACHE_SIZE = 16384;
const MAX_HEIGHT_CACHE_SIZE = 4096;
export const blockCache = new Map<number, number>();
export const heightCache = new Map<number, number>();

export const playerFrameEnvState: {
  worldId: string | null;
  mods: Record<string, number>;
  hasMods: boolean;
  floraClusters: Record<string, [number, number, number, number]>;
} = {
  worldId: null,
  mods: {},
  hasMods: false,
  floraClusters: {},
};

/**
 * Direct domain-store snapshot reader for PlayerController frame loops & defense handlers.
 * Reads directly from the 7 isolated domain stores without touching the legacy useStore facade.
 */
export function getPlayerDomainState(): Store {
  return {
    ...useNavigationStore.getState(),
    ...useChatStore.getState(),
    ...useInputStore.getState(),
    ...useSettingsStore.getState(),
    ...useInventoryStore.getState(),
    ...usePlayerStore.getState(),
    ...useWorldStore.getState(),
  };
}

export function refreshFrameMods(
  explicitWorldId?: string | null,
  explicitMods?: Record<string, number>
): void {
  const cw = useWorldStore.getState().currentWorld;
  if (explicitMods !== undefined) {
    playerFrameEnvState.worldId = explicitWorldId ?? null;
    playerFrameEnvState.mods = explicitMods;
    playerFrameEnvState.hasMods = ModifiedBlocksIndex.hasAnyModifications(
      playerFrameEnvState.worldId,
      playerFrameEnvState.mods
    );
    playerFrameEnvState.floraClusters = cw?.floraClusters || {};
    return;
  }
  const mods = cw?.modifiedBlocks;
  playerFrameEnvState.worldId = cw?.id ?? null;
  playerFrameEnvState.floraClusters = cw?.floraClusters || {};
  if (mods) {
    playerFrameEnvState.mods = mods;
    playerFrameEnvState.hasMods = ModifiedBlocksIndex.hasAnyModifications(
      playerFrameEnvState.worldId,
      mods
    );
  } else {
    playerFrameEnvState.mods = {};
    playerFrameEnvState.hasMods = false;
  }
}

export function clearPlayerControllerCaches(): void {
  blockCache.clear();
  heightCache.clear();
  PlayerEnvironmentScanner.reset();
  playerFrameEnvState.worldId = null;
  playerFrameEnvState.mods = {};
  playerFrameEnvState.hasMods = false;
  playerFrameEnvState.floraClusters = {};
}

export function getPlayerControllerCacheStats(): {
  blockCacheSize: number;
  heightCacheSize: number;
  hasFrameMods: boolean;
} {
  return {
    blockCacheSize: blockCache.size,
    heightCacheSize: heightCache.size,
    hasFrameMods:
      playerFrameEnvState.hasMods || Object.keys(playerFrameEnvState.mods).length > 0,
  };
}

ModifiedBlocksIndex.onColumnModified((colKey: number | null) => {
  if (colKey === null) {
    blockCache.clear();
    heightCache.clear();
    PlayerEnvironmentScanner.reset();
  } else {
    PlayerEnvironmentScanner.notifyColumnModified(colKey);
  }
});

// 52-bit collision-free coordinate packing within IEEE-754 MAX_SAFE_INTEGER
export function packBlockKey(x: number, y: number, z: number): number {
  return (x + 524288) * 4294967296 + (z + 524288) * 4096 + ((y + 2048) & 0xfff);
}

export function packColKey(x: number, z: number): number {
  return ((x & 0xffff) << 16) | (z & 0xffff);
}

export function getCachedSurfaceHeight(
  x: number,
  z: number
): { height: number; wasCacheHit: boolean } {
  const colKey = packColKey(x, z);
  let surfH = heightCache.get(colKey);
  if (surfH !== undefined) {
    return { height: surfH, wasCacheHit: true };
  }
  if (heightCache.size >= MAX_HEIGHT_CACHE_SIZE) {
    const oldest = heightCache.keys().next().value;
    if (oldest !== undefined) heightCache.delete(oldest);
  }
  surfH = getTerrainHeight(x, z).height;
  heightCache.set(colKey, surfH);
  return { height: surfH, wasCacheHit: false };
}

export function getCachedPlayerBlock(x: number, y: number, z: number): number {
  if (playerFrameEnvState.hasMods) {
    const colKey = packColKey(x, z);
    if (
      ModifiedBlocksIndex.isColumnModified(
        playerFrameEnvState.worldId,
        playerFrameEnvState.mods,
        colKey
      )
    ) {
      const mod = playerFrameEnvState.mods[`${x},${y},${z}`];
      if (mod !== undefined) return typeof mod === 'number' ? mod : getBlockId(mod);
    }
  }
  const climateMod = GlobalClimateManager.getInstance().effectsSystem.getClimateModifiedBlock(
    x,
    y,
    z
  );
  if (climateMod) {
    return climateMod.appliedBlockId;
  }
  const bKey = packBlockKey(x, y, z);
  let b = blockCache.get(bKey);
  if (b === undefined) {
    if (blockCache.size >= MAX_BLOCK_CACHE_SIZE) {
      const oldest = blockCache.keys().next().value;
      if (oldest !== undefined) blockCache.delete(oldest);
    }
    b = getProceduralBlockType(x, y, z);
    blockCache.set(bKey, b);
  }
  return b;
}

const ENV_OFFSETS: ReadonlyArray<{ dx: number; dz: number }> = (() => {
  const pts: Array<{ dx: number; dz: number; d: number }> = [];
  for (let dz = -4; dz <= 4; dz += 2) {
    for (let dx = -4; dx <= 4; dx += 2) {
      pts.push({ dx, dz, d: dx * dx + dz * dz });
    }
  }
  pts.sort((a, b) => a.d - b.d);
  return pts.map(({ dx, dz }) => ({ dx, dz }));
})();

const ACOUSTIC_OFFSETS: ReadonlyArray<{ sx: number; sz: number }> = [
  { sx: 0, sz: 0 },
  { sx: -24, sz: 0 },
  { sx: 24, sz: 0 },
  { sx: 0, sz: -24 },
  { sx: 0, sz: 24 },
  { sx: -24, sz: -24 },
  { sx: 24, sz: -24 },
  { sx: -24, sz: 24 },
  { sx: 24, sz: 24 },
];

export interface PlayerEnvironmentScanResult {
  lavaCount: number;
  waterCount: number;
  bloodCount: number;
  fireCount: number;
  portalCount: number;
  subterraneanEnclosure: number;
  nearbyTorchCount: number;
  columnsScannedThisStep: number;
}

/**
 * Multi-frame distributed environmental & acoustic scanner (Phase C optimization).
 * Distributes the 25-column (125-voxel) environmental scan and 9-column subterranean
 * acoustic probe across multiple frames with strict per-frame column and time budgets,
 * while reusing ModifiedBlocksIndex for immediate O(1) detection of player edits.
 */
class IncrementalPlayerEnvironmentScannerImpl {
  private slotLava = new Uint8Array(25);
  private slotWater = new Uint8Array(25);
  private slotBlood = new Uint8Array(25);
  private slotFire = new Uint8Array(25);
  private slotPortal = new Uint8Array(25);
  private slotColKeys = new Int32Array(25).fill(-1);

  private acousticCovered = new Uint8Array(9);
  private acousticColKeys = new Int32Array(9).fill(-1);

  private envCursor = 0;
  private acousticCursor = 0;
  private acousticYCursor = 0;
  private lastAnchorPx = -999999;
  private lastAnchorPy = -999999;
  private lastAnchorPz = -999999;
  private lastModVersion = -1;

  private totalLava = 0;
  private totalWater = 0;
  private totalBlood = 0;
  private totalFire = 0;
  private totalPortal = 0;
  private totalAcousticCovered = 0;

  private indexedTorchCount = 0;
  private indexedFireCount = 0;
  private indexedLavaCount = 0;
  private indexedWaterCount = 0;
  private indexedPortalCount = 0;

  private outResult: PlayerEnvironmentScanResult = {
    lavaCount: 0,
    waterCount: 0,
    bloodCount: 0,
    fireCount: 0,
    portalCount: 0,
    subterraneanEnclosure: 0,
    nearbyTorchCount: 0,
    columnsScannedThisStep: 0,
  };

  public reset(): void {
    this.slotLava.fill(0);
    this.slotWater.fill(0);
    this.slotBlood.fill(0);
    this.slotFire.fill(0);
    this.slotPortal.fill(0);
    this.slotColKeys.fill(-1);
    this.acousticCovered.fill(0);
    this.acousticColKeys.fill(-1);
    this.envCursor = 0;
    this.acousticCursor = 0;
    this.acousticYCursor = 0;
    this.lastAnchorPx = -999999;
    this.lastAnchorPy = -999999;
    this.lastAnchorPz = -999999;
    this.lastModVersion = -1;
    this.totalLava = 0;
    this.totalWater = 0;
    this.totalBlood = 0;
    this.totalFire = 0;
    this.totalPortal = 0;
    this.totalAcousticCovered = 0;
    this.indexedTorchCount = 0;
    this.indexedFireCount = 0;
    this.indexedLavaCount = 0;
    this.indexedWaterCount = 0;
    this.indexedPortalCount = 0;
  }

  public notifyColumnModified(colKey: number): void {
    this.lastModVersion = -1;
    for (let i = 0; i < 25; i++) {
      if (this.slotColKeys[i] === colKey) {
        this.slotColKeys[i] = -1;
      }
    }
    for (let i = 0; i < 9; i++) {
      if (this.acousticColKeys[i] === colKey) {
        this.acousticColKeys[i] = -1;
      }
    }
  }

  private refreshIndexedModifications(px: number, pyFeet: number, pz: number): void {
    const { hasMods, worldId, mods } = playerFrameEnvState;
    if (!hasMods) {
      this.indexedTorchCount = 0;
      this.indexedFireCount = 0;
      this.indexedLavaCount = 0;
      this.indexedWaterCount = 0;
      this.indexedPortalCount = 0;
      return;
    }

    let torches = 0;
    let fires = 0;
    const emitters = ModifiedBlocksIndex.getEmitters(worldId, mods);
    for (let i = 0; i < emitters.length; i++) {
      const e = emitters[i];
      if (Math.abs(e.x - px) <= 14 && Math.abs(e.z - pz) <= 14 && Math.abs(e.y - pyFeet) <= 5) {
        torches++;
        if (Math.abs(e.x - px) <= 4 && Math.abs(e.z - pz) <= 4 && Math.abs(e.y - pyFeet) <= 2) {
          fires++;
        }
      }
    }

    let lavas = 0;
    const volc = ModifiedBlocksIndex.getVolcanicLists(worldId, mods);
    for (let i = 0; i < volc.modMiniVolcanoes.length; i++) {
      const v = volc.modMiniVolcanoes[i];
      if (Math.abs(v.x - px) <= 4 && Math.abs(v.z - pz) <= 4 && Math.abs(v.y - pyFeet) <= 2) {
        lavas++;
      }
    }
    for (let i = 0; i < volc.modFluidBlocks.length; i++) {
      const f = volc.modFluidBlocks[i];
      if (Math.abs(f.x - px) <= 4 && Math.abs(f.z - pz) <= 4 && Math.abs(f.y - pyFeet) <= 2) {
        lavas++;
      }
    }

    let waters = 0;
    const waterList = ModifiedBlocksIndex.getWaterBlocks(worldId, mods);
    for (let i = 0; i < waterList.length; i++) {
      const w = waterList[i];
      if (Math.abs(w.x - px) <= 4 && Math.abs(w.z - pz) <= 4 && Math.abs(w.y - pyFeet) <= 2) {
        waters++;
      }
    }

    let portals = 0;
    const portalList = ModifiedBlocksIndex.getPortalBlocks(worldId, mods);
    for (let i = 0; i < portalList.length; i++) {
      const p = portalList[i];
      if (Math.abs(p.x - px) <= 4 && Math.abs(p.z - pz) <= 4 && Math.abs(p.y - pyFeet) <= 2) {
        portals++;
      }
    }

    this.indexedTorchCount = torches;
    this.indexedFireCount = fires;
    this.indexedLavaCount = lavas;
    this.indexedWaterCount = waters;
    this.indexedPortalCount = portals;
  }

  private scanEnvSlot(
    slotIdx: number,
    px: number,
    pyFeet: number,
    pz: number,
    playerColSurfH: number,
    bedrockZeroY: number
  ): boolean {
    const off = ENV_OFFSETS[slotIdx];
    const wx = px + off.dx;
    const wz = pz + off.dz;
    const colKey = packColKey(wx, wz);
    const isInferno = pyFeet < bedrockZeroY;
    const isColMod =
      playerFrameEnvState.hasMods &&
      ModifiedBlocksIndex.isColumnModified(
        playerFrameEnvState.worldId,
        playerFrameEnvState.mods,
        colKey
      );

    let lava = 0;
    let water = 0;
    let blood = 0;
    let fire = 0;
    let portal = 0;
    let wasUncached = false;

    if (!isInferno && !isColMod) {
      const surf = getCachedSurfaceHeight(wx, wz);
      if (!surf.wasCacheHit) wasUncached = true;
      const surfH = surf.height;
      const nearKingdom = getNearestKingdomSpec(wx, wz);
      const inKingdomPlaza =
        nearKingdom !== null &&
        nearKingdom.chebDist <= 10 &&
        Math.abs(pyFeet - nearKingdom.spec.baseY) <= 6;
      const playerIsSubterranean = pyFeet < playerColSurfH - 2;

      for (let dy = -2; dy <= 2; dy++) {
        const wy = pyFeet + dy;
        const climateMod =
          GlobalClimateManager.getInstance().effectsSystem.getClimateModifiedBlock(wx, wy, wz);
        if (climateMod) {
          const cb = climateMod.appliedBlockId;
          if (isWaterBlock(cb)) water++;
          else if (isLavaBlock(cb)) lava++;
          continue;
        }

        if (wy > surfH) {
          if (wy <= SEA_LEVEL_Y) {
            water++;
          } else if (inKingdomPlaza && wy === nearKingdom!.spec.baseY + 1) {
            water++;
          }
          continue;
        }

        if (playerIsSubterranean && wy < surfH - 2) {
          const b = getCachedPlayerBlock(wx, wy, wz);
          if (isWaterBlock(b)) water++;
          else if (isLavaBlock(b)) lava++;
        }
      }
    } else {
      for (let dy = -2; dy <= 2; dy++) {
        const b = getCachedPlayerBlock(wx, pyFeet + dy, wz);
        if (b <= 0) continue;
        if (
          isLavaBlock(b) ||
          b === BlockType.MINI_VOLCANO ||
          b === BlockType.VOLCANO_ERUPTING_LAVA
        ) {
          lava++;
        } else if (isWaterBlock(b)) {
          water++;
        } else if (isBloodBlock(b) || isCorpsePartBlock(b)) {
          blood++;
        } else if (b === BlockType.FIRE || isFireBlock(b) || b === 5) {
          fire++;
        } else if (b === ID_INFERNO_PORTAL || isInfernoPortalBlock(b)) {
          portal++;
        }
      }
    }

    this.totalLava = this.totalLava - this.slotLava[slotIdx] + lava;
    this.totalWater = this.totalWater - this.slotWater[slotIdx] + water;
    this.totalBlood = this.totalBlood - this.slotBlood[slotIdx] + blood;
    this.totalFire = this.totalFire - this.slotFire[slotIdx] + fire;
    this.totalPortal = this.totalPortal - this.slotPortal[slotIdx] + portal;

    this.slotLava[slotIdx] = lava;
    this.slotWater[slotIdx] = water;
    this.slotBlood[slotIdx] = blood;
    this.slotFire[slotIdx] = fire;
    this.slotPortal[slotIdx] = portal;
    this.slotColKeys[slotIdx] = colKey;

    return wasUncached;
  }

  private stepAcousticColumn(
    px: number,
    pyFeet: number,
    pz: number,
    playerColSurfH: number,
    bedrockZeroY: number
  ): boolean {
    if (pyFeet < bedrockZeroY) {
      this.totalAcousticCovered = 9;
      return false;
    }

    const slotIdx = this.acousticCursor;
    const off = ACOUSTIC_OFFSETS[slotIdx];
    const wx = px + off.sx;
    const wz = pz + off.sz;
    const colKey = packColKey(wx, wz);

    const surf = getCachedSurfaceHeight(wx, wz);
    const surfH = surf.height;

    let covered = 0;
    if (pyFeet < playerColSurfH - 2 && pyFeet < surfH - 2) {
      covered = 1;
    } else if (
      playerFrameEnvState.hasMods &&
      ModifiedBlocksIndex.isColumnModified(
        playerFrameEnvState.worldId,
        playerFrameEnvState.mods,
        colKey
      )
    ) {
      for (let y = pyFeet + 2; y <= pyFeet + 12; y += 2) {
        const mod = playerFrameEnvState.mods[`${wx},${y},${wz}`];
        if (mod !== undefined && isSolidCollidableBlock(mod)) {
          covered = 1;
          break;
        }
      }
    }

    this.totalAcousticCovered = this.totalAcousticCovered - this.acousticCovered[slotIdx] + covered;
    this.acousticCovered[slotIdx] = covered;
    this.acousticColKeys[slotIdx] = colKey;
    this.acousticCursor = (slotIdx + 1) % 9;

    return !surf.wasCacheHit;
  }

  public stepFrame(
    px: number,
    pyFeet: number,
    pz: number,
    horizSpeed: number = 0
  ): PlayerEnvironmentScanResult {
    const t0 = performance.now();
    const bedrockZeroY = getBedrockZeroInternalY();
    const playerColSurfH =
      pyFeet >= bedrockZeroY ? getCachedSurfaceHeight(px, pz).height : bedrockZeroY;
    const curModVersion = ModifiedBlocksIndex.getVersions().allVersion;
    const movedBlock =
      px !== this.lastAnchorPx || pyFeet !== this.lastAnchorPy || pz !== this.lastAnchorPz;
    const modsChanged = curModVersion !== this.lastModVersion;

    if (movedBlock || modsChanged) {
      this.refreshIndexedModifications(px, pyFeet, pz);
      this.lastModVersion = curModVersion;
      if (
        Math.abs(px - this.lastAnchorPx) >= 2 ||
        Math.abs(pz - this.lastAnchorPz) >= 2 ||
        modsChanged
      ) {
        this.envCursor = 0;
      }
      this.lastAnchorPx = px;
      this.lastAnchorPy = pyFeet;
      this.lastAnchorPz = pz;
    }

    const isFastTraversal = horizSpeed > 12.0;
    const maxColumnsPerFrame = isFastTraversal ? 2 : 5;
    const maxUncachedPerFrame = isFastTraversal ? 1 : 2;
    const budgetMs = isFastTraversal ? 0.16 : 0.28;

    let scanned = 0;
    let uncachedCount = 0;

    if (modsChanged) {
      const unc = this.scanEnvSlot(0, px, pyFeet, pz, playerColSurfH, bedrockZeroY);
      scanned++;
      if (unc) uncachedCount++;
      this.envCursor = 1;
    }

    const acUnc = this.stepAcousticColumn(px, pyFeet, pz, playerColSurfH, bedrockZeroY);
    if (acUnc) uncachedCount++;

    while (
      scanned < maxColumnsPerFrame &&
      uncachedCount < maxUncachedPerFrame &&
      performance.now() - t0 < budgetMs
    ) {
      const slotIdx = this.envCursor;
      this.envCursor = (this.envCursor + 1) % 25;
      const unc = this.scanEnvSlot(slotIdx, px, pyFeet, pz, playerColSurfH, bedrockZeroY);
      scanned++;
      if (unc) uncachedCount++;
    }

    this.outResult.lavaCount = Math.max(this.totalLava, this.indexedLavaCount);
    this.outResult.waterCount = Math.max(this.totalWater, this.indexedWaterCount);
    this.outResult.bloodCount = this.totalBlood;
    this.outResult.fireCount = Math.max(this.totalFire, this.indexedFireCount);
    this.outResult.portalCount = Math.max(this.totalPortal, this.indexedPortalCount);
    this.outResult.subterraneanEnclosure = this.totalAcousticCovered / 9;
    this.outResult.nearbyTorchCount = this.indexedTorchCount;
    this.outResult.columnsScannedThisStep = scanned;
    return this.outResult;
  }
}

export const PlayerEnvironmentScanner = new IncrementalPlayerEnvironmentScannerImpl();

registerWorldGenConfigListener(() => {
  blockCache.clear();
  heightCache.clear();
  PlayerEnvironmentScanner.reset();
});

registerSeedChangeListener(() => {
  blockCache.clear();
  heightCache.clear();
  PlayerEnvironmentScanner.reset();
});
