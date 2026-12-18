import * as THREE from 'three';
import { BLOCK_DEFS, BlockType } from '../BlockRegistry';
import { ATLAS_COLS, ATLAS_ROWS, TILE_SIZE, getActiveAtlasTexture } from '../TextureAtlas';
import { TILE } from '../TileConstants';

export interface MenuTimeOfDayPreset {
  id: string;
  label: string;
  zenithColor: string;
  midSkyColor: string;
  horizonColor: string;
  sunDiscColor: string;
  sunGlowColor: string;
  cloudLitColor: string;
  cloudShadowColor: string;
  sunDirection: [number, number, number];
  sunIntensity: number;
  sunColor: string;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  fogColor: string;
  fogNear: number;
  fogFar: number;
}

/**
 * Menu-only randomized time-of-day presets.
 * Rule: Sun ALWAYS rises in the background behind the forest (-Z, slightly right of center).
 * Completely isolated from DayNightCycle / gameplay worlds.
 */
const MENU_TIME_PRESETS: readonly MenuTimeOfDayPreset[] = [
  {
    // Classic golden-rose forest sunrise matching reference mood
    id: 'rose_sunrise',
    label: 'Amanhecer Dourado',
    zenithColor: '#363b8e',
    midSkyColor: '#9f5289',
    horizonColor: '#f78e52',
    sunDiscColor: '#fff7d6',
    sunGlowColor: '#ffaa44',
    cloudLitColor: '#f5b090',
    cloudShadowColor: '#7a4d7b',
    sunDirection: [0.33, 0.21, -0.92],
    sunIntensity: 2.35,
    sunColor: '#ffad5c',
    hemiSkyColor: '#9f7db8',
    hemiGroundColor: '#2d2318',
    hemiIntensity: 0.72,
    fogColor: '#c76e5c',
    fogNear: 24,
    fogFar: 68,
  },
  {
    // Warm amber first-light dawn behind the trees
    id: 'amber_dawn',
    label: 'Alvorada Âmbar',
    zenithColor: '#232f6d',
    midSkyColor: '#7b4978',
    horizonColor: '#fb7f3c',
    sunDiscColor: '#fff0b8',
    sunGlowColor: '#ff8529',
    cloudLitColor: '#ff9d66',
    cloudShadowColor: '#5c3c61',
    sunDirection: [0.27, 0.16, -0.95],
    sunIntensity: 2.15,
    sunColor: '#ff9645',
    hemiSkyColor: '#7d6299',
    hemiGroundColor: '#231a12',
    hemiIntensity: 0.65,
    fogColor: '#b35c45',
    fogNear: 22,
    fogFar: 64,
  },
  {
    // Fresh sunlit morning clearing rising above the forest ridge
    id: 'fresh_morning',
    label: 'Manhã na Floresta',
    zenithColor: '#2e6fe0',
    midSkyColor: '#73a8eb',
    horizonColor: '#ffcf8f',
    sunDiscColor: '#fffbe6',
    sunGlowColor: '#ffd478',
    cloudLitColor: '#fff2de',
    cloudShadowColor: '#99b3d6',
    sunDirection: [0.31, 0.24, -0.92],
    sunIntensity: 2.55,
    sunColor: '#ffdca8',
    hemiSkyColor: '#9cc4f5',
    hemiGroundColor: '#3d3424',
    hemiIntensity: 0.90,
    fogColor: '#d9c5aa',
    fogNear: 28,
    fogFar: 74,
  },
  {
    // Vibrant peach & lavender skybreak
    id: 'lavender_morning',
    label: 'Brisa da Aurora',
    zenithColor: '#3a4ba6',
    midSkyColor: '#b36b99',
    horizonColor: '#ffad66',
    sunDiscColor: '#fff7d4',
    sunGlowColor: '#ffb85c',
    cloudLitColor: '#ffc9a3',
    cloudShadowColor: '#7a5a8f',
    sunDirection: [0.31, 0.23, -0.92],
    sunIntensity: 2.40,
    sunColor: '#ffc27a',
    hemiSkyColor: '#b287c4',
    hemiGroundColor: '#30271b',
    hemiIntensity: 0.78,
    fogColor: '#d48d72',
    fogNear: 25,
    fogFar: 70,
  },
];

export function pickRandomMenuTimeOfDay(): MenuTimeOfDayPreset {
  const idx = Math.floor(Math.random() * MENU_TIME_PRESETS.length);
  const base = MENU_TIME_PRESETS[idx];
  // Slight organic sun variation while strictly keeping sun rising behind the forest (-Z)
  const jitterX = (Math.random() - 0.5) * 0.06;
  const jitterY = (Math.random() - 0.5) * 0.03;
  const vec = new THREE.Vector3(
    base.sunDirection[0] + jitterX,
    Math.max(0.16, Math.min(0.26, base.sunDirection[1] + jitterY)),
    base.sunDirection[2]
  ).normalize();
  return {
    ...base,
    sunDirection: [vec.x, vec.y, vec.z],
  };
}

export interface MenuCampWorldSceneData {
  solidGeometry: THREE.BufferGeometry;
  waterGeometry: THREE.BufferGeometry;
  floraGeometry: THREE.BufferGeometry;
  atlasTexture: THREE.CanvasTexture;
  campfirePos: [number, number, number];
  tentPos: [number, number, number];
  tentRotationY: number;
  characterPos: [number, number, number];
  characterRotationY: number;
}

const WORLD_X0 = -34;
const WORLD_X1 = 36;
const WORLD_Z0 = -40;
const WORLD_Z1 = 10;
const WORLD_Y0 = -3;
const WORLD_Y1 = 16;

const SIZE_X = WORLD_X1 - WORLD_X0 + 1;
const SIZE_Y = WORLD_Y1 - WORLD_Y0 + 1;
const SIZE_Z = WORLD_Z1 - WORLD_Z0 + 1;

function hashInt(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647);
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function getTileUVs(tileIdx: number): [number, number, number, number] {
  const col = tileIdx % ATLAS_COLS;
  const row = Math.floor(tileIdx / ATLAS_COLS);
  const padU = 0.5 / (ATLAS_COLS * TILE_SIZE);
  const padV = 0.5 / (ATLAS_ROWS * TILE_SIZE);
  const u0 = col / ATLAS_COLS + padU;
  const u1 = (col + 1) / ATLAS_COLS - padU;
  // Terrain Atlas uses texture.flipY = false: canvas Y=0 (tile top) is v=0, tile bottom is v=(row+1)/ATLAS_ROWS
  const vTop = row / ATLAS_ROWS + padV;
  const vBottom = (row + 1) / ATLAS_ROWS - padV;
  return [u0, vBottom, u1, vTop];
}

function isOpaqueSolidBlock(id: number): boolean {
  if (id <= 0 || id === BlockType.WATER_SOURCE || id === BlockType.WATER) return false;
  const def = BLOCK_DEFS[id];
  if (!def) return true;
  if (def.isFlora || def.isTransparentLeaves) return false;
  return true;
}

/**
 * Generates the dedicated built-in Main Menu voxel world entirely in memory from engine definitions,
 * completely isolated from player saves in worldStore.
 */
export function buildMenuCampWorldSceneData(): MenuCampWorldSceneData {
  const grid = new Uint16Array(SIZE_X * SIZE_Y * SIZE_Z);
  const floraList: Array<{ x: number; y: number; z: number; tileId: number; scale: number; tint: [number, number, number] }> = [];

  const inBounds = (wx: number, wy: number, wz: number) =>
    wx >= WORLD_X0 && wx <= WORLD_X1 && wy >= WORLD_Y0 && wy <= WORLD_Y1 && wz >= WORLD_Z0 && wz <= WORLD_Z1;

  const idxOf = (wx: number, wy: number, wz: number) =>
    (wx - WORLD_X0) + (wz - WORLD_Z0) * SIZE_X + (wy - WORLD_Y0) * SIZE_X * SIZE_Z;

  const setBlk = (wx: number, wy: number, wz: number, id: number) => {
    if (!inBounds(wx, wy, wz)) return;
    grid[idxOf(wx, wy, wz)] = id;
  };

  const getBlk = (wx: number, wy: number, wz: number): number => {
    if (!inBounds(wx, wy, wz)) return 0;
    return grid[idxOf(wx, wy, wz)];
  };

  // Camp focal coordinates (ground top face is at y = 0.0)
  // Positioned close to the camera so the tent, campfire, and character fill the foreground cleanly
  // while keeping the character's feet clearly visible above the bottom frame edge.
  const campfirePos: [number, number, number] = [0.18, 0.0, 1.32];
  const tentPos: [number, number, number] = [-1.18, 0.0, -0.08];
  const tentRotationY = 0.54;
  const characterPos: [number, number, number] = [1.42, 0.0, 1.08];
  // Turned mostly toward the screen (+Z) with a natural ~24 deg angle toward the campfire (-X)
  const characterRotationY = -0.42;

  // 1. Sculpt rolling forest clearing, dirt camp patch, and scenic pond on the right
  for (let wz = WORLD_Z0; wz <= WORLD_Z1; wz++) {
    for (let wx = WORLD_X0; wx <= WORLD_X1; wx++) {
      // Flat clearing near camp, gentle stepped rise into forest hills behind (-Z)
      const distCamp = Math.hypot((wx - 0.2) * 0.78, wz - 0.5);
      const pondDist = Math.hypot((wx - 8.2) * 0.72, (wz + 6.5) * 0.95);
      const isPond = pondDist < 4.9 && wz < -1.5 && wx > 2.2;

      let topY = -1; // top face at y = 0.0
      if (!isPond && distCamp > 5.5) {
        const backSlope = Math.max(0, (-wz - 6.0) * 0.16);
        const ridgeWave = Math.sin(wx * 0.22 + 0.5) * 0.9 + Math.cos(wz * 0.18) * 0.7;
        // Leave a deliberate scenic sun-peek valley around wx in [5..11] on the far treeline!
        const sunGap = Math.exp(-Math.pow((wx - 8.0) / 5.5, 2)) * 2.2;
        const h = Math.max(0, Math.floor(backSlope + ridgeWave - sunGap));
        topY = Math.min(4, -1 + h);
      }

      if (isPond) {
        const pondFloor = pondDist < 2.6 ? -3 : -2;
        for (let wy = WORLD_Y0; wy <= pondFloor; wy++) {
          setBlk(wx, wy, wz, wy === pondFloor ? BlockType.SAND : BlockType.DIRT);
        }
        setBlk(wx, -1, wz, BlockType.WATER_SOURCE);
      } else {
        for (let wy = WORLD_Y0; wy <= topY; wy++) {
          if (wy === topY) {
            // Warm organic dirt path/clearing around campfire & tent
            const fireD = Math.hypot(wx + 0.5 - campfirePos[0], wz + 0.5 - campfirePos[2]);
            const tentD = Math.hypot(wx + 0.5 - tentPos[0], wz + 0.5 - tentPos[2]);
            const noise = hashInt(wx, 0, wz);
            if (fireD < 2.3 || tentD < 1.7 || (fireD < 3.5 && noise > 0.45)) {
              setBlk(wx, wy, wz, noise > 0.65 ? BlockType.COARSE_DIRT : BlockType.DIRT);
            } else {
              setBlk(wx, wy, wz, BlockType.GRASS);
            }
          } else {
            setBlk(wx, wy, wz, wy < topY - 2 ? BlockType.STONE : BlockType.DIRT);
          }
        }
      }
    }
  }

  // Helper to get terrain top block Y at (wx, wz)
  const getTopBlockY = (wx: number, wz: number): number => {
    for (let wy = WORLD_Y1; wy >= WORLD_Y0; wy--) {
      if (getBlk(wx, wy, wz) > 0) return wy;
    }
    return -1;
  };

  // Helper to grow realistic voxel trees (Oak, Birch, Spruce)
  const placeTree = (tx: number, tz: number, style: 'oak' | 'birch' | 'spruce' | 'grand_oak') => {
    const baseY = getTopBlockY(tx, tz);
    if (getBlk(tx, baseY, tz) === BlockType.WATER_SOURCE) return;
    const startY = baseY + 1;

    if (style === 'grand_oak') {
      // Hero framing oak tree behind the left UI & tent
      const trunkH = 7;
      for (let dy = 0; dy < trunkH; dy++) {
        setBlk(tx, startY + dy, tz, BlockType.OAK_LOG);
        setBlk(tx - 1, startY + dy, tz, BlockType.OAK_LOG);
        if (dy < 3) setBlk(tx, startY + dy, tz + 1, BlockType.OAK_LOG);
      }
      // Broad overhanging leafy boughs framing top-left of camera view
      for (let dy = 4; dy <= 9; dy++) {
        const rad = dy <= 5 ? 4 : dy <= 7 ? 5 : 3;
        for (let dz = -rad; dz <= rad + 2; dz++) {
          for (let dx = -rad; dx <= rad + 3; dx++) {
            const dist = Math.hypot(dx - 1.0, dz - 0.5) + Math.abs(dy - 6.5) * 0.55;
            if (dist <= rad + 0.5 && hashInt(tx + dx, startY + dy, tz + dz) > 0.14) {
              if (getBlk(tx + dx, startY + dy, tz + dz) === 0) {
                setBlk(tx + dx, startY + dy, tz + dz, BlockType.OAK_LEAVES);
              }
            }
          }
        }
      }
      return;
    }

    const logId =
      style === 'birch' ? BlockType.BIRCH_LOG : style === 'spruce' ? BlockType.SPRUCE_LOG : BlockType.OAK_LOG;
    const leafId =
      style === 'birch'
        ? BlockType.BIRCH_LEAVES
        : style === 'spruce'
          ? BlockType.SPRUCE_LEAVES
          : BlockType.OAK_LEAVES;

    const trunkH = style === 'spruce' ? 7 : 5 + Math.floor(hashInt(tx, 7, tz) * 2);
    for (let dy = 0; dy < trunkH; dy++) {
      setBlk(tx, startY + dy, tz, logId);
    }

    if (style === 'spruce') {
      for (let dy = 2; dy <= trunkH + 2; dy++) {
        const r = dy >= trunkH + 1 ? 0 : dy >= trunkH - 1 ? 1 : dy >= 4 ? 2 : 3;
        for (let dz = -r; dz <= r; dz++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.abs(dx) + Math.abs(dz) <= r + 1) {
              if (getBlk(tx + dx, startY + dy, tz + dz) === 0) {
                setBlk(tx + dx, startY + dy, tz + dz, leafId);
              }
            }
          }
        }
      }
    } else {
      for (let dy = trunkH - 2; dy <= trunkH + 2; dy++) {
        const r = dy === trunkH + 2 ? 1 : 2;
        for (let dz = -r; dz <= r; dz++) {
          for (let dx = -r; dx <= r; dx++) {
            const corner = Math.abs(dx) === r && Math.abs(dz) === r;
            if (corner && hashInt(tx + dx, startY + dy, tz + dz) > 0.45) continue;
            if (getBlk(tx + dx, startY + dy, tz + dz) === 0) {
              setBlk(tx + dx, startY + dy, tz + dz, leafId);
            }
          }
        }
      }
    }
  };

  // 2. Hero Left Foreground Tree + Lush Background Forest (leaving a scenic sun window on the upper-right ridge!)
  placeTree(-4, -2, 'grand_oak');

  const forestTrees: Array<[number, number, 'oak' | 'birch' | 'spruce']> = [
    [-10, -5, 'oak'], [-14, -10, 'spruce'], [-7, -9, 'oak'], [-3, -9, 'oak'],
    [1, -11, 'oak'], [-12, -16, 'oak'], [-6, -15, 'birch'], [-1, -17, 'oak'],
    [4, -16, 'oak'], [10, -14, 'birch'], [14, -9, 'birch'], [15, -4, 'oak'],
    [12, -19, 'spruce'], [17, -14, 'oak'], [-16, -6, 'oak'], [-18, -14, 'oak'],
    [-11, -24, 'oak'], [-5, -24, 'spruce'], [0, -25, 'oak'], [14, -23, 'birch'],
    [19, -20, 'oak'], [-15, -28, 'spruce'], [-8, -31, 'oak'], [-2, -32, 'oak'],
    [13, -30, 'oak'], [18, -28, 'spruce'], [-19, -22, 'oak'], [21, -10, 'birch'],
    [-24, -12, 'oak'], [-26, -22, 'spruce'], [-29, -17, 'oak'], [-24, -30, 'oak'],
    [24, -16, 'oak'], [27, -25, 'spruce'], [30, -18, 'oak'], [25, -31, 'oak'],
    [-31, -27, 'spruce'], [31, -28, 'birch'],
  ];
  for (const [tx, tz, st] of forestTrees) {
    placeTree(tx, tz, st);
  }

  // 3. Populate procedural 3D grass tufts & wildflowers around clearing and meadow
  for (let wz = WORLD_Z0 + 2; wz <= WORLD_Z1 - 1; wz++) {
    for (let wx = WORLD_X0 + 2; wx <= WORLD_X1 - 2; wx++) {
      const topY = getTopBlockY(wx, wz);
      const topBlk = getBlk(wx, topY, wz);
      if (topBlk !== BlockType.GRASS) continue;
      if (getBlk(wx, topY + 1, wz) !== 0) continue;

      // Keep area immediately around campfire/tent/character clean
      const fireD = Math.hypot(wx + 0.5 - campfirePos[0], wz + 0.5 - campfirePos[2]);
      const charD = Math.hypot(wx + 0.5 - characterPos[0], wz + 0.5 - characterPos[2]);
      const tentD = Math.hypot(wx + 0.5 - tentPos[0], wz + 0.5 - tentPos[2]);
      if (fireD < 1.85 || charD < 1.1 || tentD < 1.5) continue;

      const r = hashInt(wx, 17, wz);
      if (r > 0.44) {
        const isFlower = r > 0.90;
        const flowerTileA = BLOCK_DEFS[BlockType.WILDFLOWER]?.tileSide ?? TILE.SHORT_GRASS;
        const flowerTileB = BLOCK_DEFS[BlockType.MEADOW_FLOWER]?.tileSide ?? TILE.SHORT_GRASS;
        const flowerTileC = BLOCK_DEFS[BlockType.FOREST_FLOWER]?.tileSide ?? TILE.SHORT_GRASS;
        const tileId = isFlower
          ? (r > 0.96 ? flowerTileA : r > 0.93 ? flowerTileB : flowerTileC)
          : (r > 0.72 ? TILE.TALL_GRASS : TILE.SHORT_GRASS);
        const scale = isFlower ? 0.60 : r > 0.72 ? 0.85 : 0.58;
        floraList.push({
          x: wx,
          y: topY + 1,
          z: wz,
          tileId,
          scale,
          tint: isFlower ? [1.0, 1.0, 1.0] : [0.95, 1.0, 0.88],
        });
      }
    }
  }

  // 4. Build greedy face-culled solid geometry (with baked campfire warm radial glow!)
  const sPos: number[] = [];
  const sNorm: number[] = [];
  const sUv: number[] = [];
  const sCol: number[] = [];
  const sIdx: number[] = [];
  let sVerts = 0;

  const wPos: number[] = [];
  const wNorm: number[] = [];
  const wUv: number[] = [];
  const wCol: number[] = [];
  const wIdx: number[] = [];
  let wVerts = 0;

  const pushQuad = (
    posArr: number[], normArr: number[], uvArr: number[], colArr: number[], idxArr: number[],
    vBase: number,
    p0: [number, number, number], p1: [number, number, number], p2: [number, number, number], p3: [number, number, number],
    n: [number, number, number],
    u0: number, v0: number, u1: number, v1: number,
    c: [number, number, number]
  ) => {
    posArr.push(...p0, ...p1, ...p2, ...p3);
    normArr.push(...n, ...n, ...n, ...n);
    uvArr.push(u0, v0, u1, v0, u1, v1, u0, v1);
    colArr.push(c[0], c[1], c[2], c[0], c[1], c[2], c[0], c[1], c[2], c[0], c[1], c[2]);
    idxArr.push(vBase, vBase + 1, vBase + 2, vBase, vBase + 2, vBase + 3);
    return vBase + 4;
  };

  for (let wy = WORLD_Y0; wy <= WORLD_Y1; wy++) {
    for (let wz = WORLD_Z0; wz <= WORLD_Z1; wz++) {
      for (let wx = WORLD_X0; wx <= WORLD_X1; wx++) {
        const blk = getBlk(wx, wy, wz);
        if (blk === 0) continue;

        if (blk === BlockType.WATER_SOURCE) {
          if (getBlk(wx, wy + 1, wz) === 0) {
            const [u0, v0, u1, v1] = getTileUVs(TILE.ICE);
            // Water surface sits slightly inset (top = wy + 0.84 -> y = -0.16)
            const yTop = wy + 0.84;
            wVerts = pushQuad(
              wPos, wNorm, wUv, wCol, wIdx, wVerts,
              [wx, yTop, wz + 1], [wx + 1, yTop, wz + 1], [wx + 1, yTop, wz], [wx, yTop, wz],
              [0, 1, 0], u0, v0, u1, v1, [0.22, 0.56, 0.82]
            );
          }
          continue;
        }

        const def = BLOCK_DEFS[blk];
        const isLeaves = !!def?.isTransparentLeaves;
        const tileTop = def?.tileTop ?? TILE.STONE;
        const tileBottom = def?.tileBottom ?? TILE.STONE;
        const tileSide = def?.tileSide ?? TILE.STONE;

        // Warm campfire light bounce on nearby clearing ground (gives cozy campfire ambiance without blowing out textures)
        const fireDist = Math.hypot(wx + 0.5 - campfirePos[0], wy + 0.5 - campfirePos[1], wz + 0.5 - campfirePos[2]);
        const fireGlow = Math.max(0, 1.0 - fireDist / 5.2);
        const fireSq = fireGlow * fireGlow;
        const warmR = 1.0 + fireSq * 0.25;
        const warmG = 1.0 + fireSq * 0.05;
        const warmB = 1.0 - fireSq * 0.18;

        const isVisibleNeighbor = (nx: number, ny: number, nz: number): boolean => {
          const nb = getBlk(nx, ny, nz);
          if (nb === 0) return true;
          if (isLeaves && nb === blk) return false;
          return !isOpaqueSolidBlock(nb);
        };

        const x0 = wx, x1 = wx + 1;
        const y0 = wy, y1 = wy + 1;
        const z0 = wz, z1 = wz + 1;

        if (isVisibleNeighbor(wx, wy + 1, wz)) {
          const [u0, v0, u1, v1] = getTileUVs(tileTop);
          sVerts = pushQuad(
            sPos, sNorm, sUv, sCol, sIdx, sVerts,
            [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0],
            [0, 1, 0], u0, v0, u1, v1, [1.0 * warmR, 1.0 * warmG, 1.0 * warmB]
          );
        }
        if (isVisibleNeighbor(wx, wy - 1, wz)) {
          const [u0, v0, u1, v1] = getTileUVs(tileBottom);
          sVerts = pushQuad(
            sPos, sNorm, sUv, sCol, sIdx, sVerts,
            [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
            [0, -1, 0], u0, v0, u1, v1, [0.65, 0.65, 0.65]
          );
        }
        if (isVisibleNeighbor(wx + 1, wy, wz)) {
          const [u0, v0, u1, v1] = getTileUVs(tileSide);
          sVerts = pushQuad(
            sPos, sNorm, sUv, sCol, sIdx, sVerts,
            [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1],
            [1, 0, 0], u0, v0, u1, v1, [0.88 * warmR, 0.88 * warmG, 0.88 * warmB]
          );
        }
        if (isVisibleNeighbor(wx - 1, wy, wz)) {
          const [u0, v0, u1, v1] = getTileUVs(tileSide);
          sVerts = pushQuad(
            sPos, sNorm, sUv, sCol, sIdx, sVerts,
            [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0],
            [-1, 0, 0], u0, v0, u1, v1, [0.82 * warmR, 0.82 * warmG, 0.82 * warmB]
          );
        }
        if (isVisibleNeighbor(wx, wy, wz + 1)) {
          const [u0, v0, u1, v1] = getTileUVs(tileSide);
          sVerts = pushQuad(
            sPos, sNorm, sUv, sCol, sIdx, sVerts,
            [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
            [0, 0, 1], u0, v0, u1, v1, [0.94 * warmR, 0.94 * warmG, 0.94 * warmB]
          );
        }
        if (isVisibleNeighbor(wx, wy, wz - 1)) {
          const [u0, v0, u1, v1] = getTileUVs(tileSide);
          sVerts = pushQuad(
            sPos, sNorm, sUv, sCol, sIdx, sVerts,
            [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0],
            [0, 0, -1], u0, v0, u1, v1, [0.86 * warmR, 0.86 * warmG, 0.86 * warmB]
          );
        }
      }
    }
  }

  // 5. Build crossed grass tuft & wildflower BufferGeometry (DoubleSide billboard cross)
  const fPos: number[] = [];
  const fNorm: number[] = [];
  const fUv: number[] = [];
  const fCol: number[] = [];
  const fIdx: number[] = [];
  let fVerts = 0;

  for (let i = 0; i < floraList.length; i++) {
    const fl = floraList[i];
    const [u0, v0, u1, v1] = getTileUVs(fl.tileId);
    const jx = (hashInt(fl.x, 3, fl.z) - 0.5) * 0.25;
    const jz = (hashInt(fl.x, 5, fl.z) - 0.5) * 0.25;
    const cx = fl.x + 0.5 + jx;
    const cz = fl.z + 0.5 + jz;
    const by = fl.y;
    const h = fl.scale;
    const r = 0.36;

    const fireD = Math.hypot(cx - campfirePos[0], by - campfirePos[1], cz - campfirePos[2]);
    const fg = Math.max(0, 1.0 - fireD / 5.2);
    const cr = fl.tint[0] * (1.0 + fg * fg * 0.45);
    const cg = fl.tint[1] * (1.0 + fg * fg * 0.12);
    const cb = fl.tint[2] * (1.0 - fg * fg * 0.20);

    // Diagonal cross plane A
    fVerts = pushQuad(
      fPos, fNorm, fUv, fCol, fIdx, fVerts,
      [cx - r, by, cz - r], [cx + r, by, cz + r], [cx + r, by + h, cz + r], [cx - r, by + h, cz - r],
      [0, 1, 0], u0, v0, u1, v1, [cr, cg, cb]
    );
    // Diagonal cross plane B
    fVerts = pushQuad(
      fPos, fNorm, fUv, fCol, fIdx, fVerts,
      [cx - r, by, cz + r], [cx + r, by, cz - r], [cx + r, by + h, cz - r], [cx - r, by + h, cz + r],
      [0, 1, 0], u0, v0, u1, v1, [cr, cg, cb]
    );
  }

  const makeGeo = (p: number[], n: number[], u: number[], c: number[], ix: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.setIndex(ix);
    g.computeBoundingSphere();
    return g;
  };

  return {
    solidGeometry: makeGeo(sPos, sNorm, sUv, sCol, sIdx),
    waterGeometry: makeGeo(wPos, wNorm, wUv, wCol, wIdx),
    floraGeometry: makeGeo(fPos, fNorm, fUv, fCol, fIdx),
    atlasTexture: getActiveAtlasTexture(),
    campfirePos,
    tentPos,
    tentRotationY,
    characterPos,
    characterRotationY,
  };
}
