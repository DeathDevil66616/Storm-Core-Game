import * as THREE from 'three';
import { TILE, BLOCK_DEFS, BLOCK_LIST, getBlock, getBlockId } from './BlockRegistry';
import { NATIVE_64_TILES } from './ExtendedPainters';
import { DEFAULT_TEXTURE_RESOLUTION } from './BlockStandards';
import { TexturePipeline } from './BlockMaterialArchitecture';
import { resolveToStormCoreIdentifier, stripTextureFilename } from './BlockIdentifierResolver';
import { EngineRuntimeBridge } from '../engine/EngineRuntimeBridge';
import {
  ATLAS_COLS,
  ATLAS_ROWS,
  ATLAS_TILES,
  TILE_SIZE,
  type TextureResolutionOption,
} from './AtlasConstants';
import {
  TILE_PAINTERS,
  hexToRgba,
  normalizeResolution,
  type PixelPainter,
} from './atlas/AtlasTilePainters';
import { renderBlockIconUrl } from './atlas/AtlasIconRenderer';

export { TILE, ATLAS_COLS, ATLAS_ROWS, ATLAS_TILES, TILE_SIZE };
export type { TextureResolutionOption, PixelPainter };

let cachedAtlasTexture: THREE.CanvasTexture | null = null;
let cachedAtlasCanvas: HTMLCanvasElement | null = null;
let cachedAtlasCtx: CanvasRenderingContext2D | null = null;
let atlasRefCount = 0;
const cachedBlockIconUrls = new Map<number, string>();
const cachedTileIconUrls = new Map<number, string>();
const customTileDataUrls = new Map<number, string>();

let sharedIconCanvas: HTMLCanvasElement | null = null;
let sharedIconCtx: CanvasRenderingContext2D | null = null;
let iconPrewarmScheduled = false;

function getSharedIconCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  if (!sharedIconCanvas || !sharedIconCtx) {
    sharedIconCanvas = document.createElement('canvas');
    sharedIconCanvas.width = TILE_SIZE;
    sharedIconCanvas.height = TILE_SIZE;
    sharedIconCtx = sharedIconCanvas.getContext('2d')!;
    sharedIconCtx.imageSmoothingEnabled = false;
  }
  return { canvas: sharedIconCanvas, ctx: sharedIconCtx };
}

function scheduleIconPrewarm(): void {
  if (iconPrewarmScheduled || typeof window === 'undefined') return;
  iconPrewarmScheduled = true;
  let idx = 0;
  const step = () => {
    const end = Math.min(idx + 5, BLOCK_LIST.length);
    for (; idx < end; idx++) {
      const b = BLOCK_LIST[idx];
      if (b && b.id > 0 && !cachedBlockIconUrls.has(b.id)) {
        getBlockIconUrl(b.id);
      }
    }
    if (idx < BLOCK_LIST.length) {
      if ('requestIdleCallback' in window) {
        (window as any).requestIdleCallback(step, { timeout: 250 });
      } else {
        setTimeout(step, 50);
      }
    }
  };
  setTimeout(step, 600);
}

/**
 * Dilates RGB colors into adjacent transparent pixels (alpha === 0)
 * to completely eliminate black lines and dark fringes around alpha cutouts.
 */
function dilateTileBuffer(
  data: Uint8ClampedArray,
  startX: number,
  startY: number,
  size: number,
  stride: number,
  passes: number = 2
): void {
  for (let pass = 0; pass < passes; pass++) {
    const updates: number[] = [];
    for (let y = 0; y < size; y++) {
      const rowOffset = (startY + y) * stride;
      for (let x = 0; x < size; x++) {
        const idx = (rowOffset + (startX + x)) * 4;
        if (data[idx + 3] === 0) {
          const neighbors = [
            x > 0 ? idx - 4 : -1,
            x < size - 1 ? idx + 4 : -1,
            y > 0 ? idx - stride * 4 : -1,
            y < size - 1 ? idx + stride * 4 : -1,
          ];
          for (const n of neighbors) {
            if (n >= 0 && data[n + 3] > 0) {
              updates.push(idx, data[n], data[n + 1], data[n + 2]);
              break;
            }
          }
        }
      }
    }
    for (let i = 0; i < updates.length; i += 4) {
      const idx = updates[i];
      data[idx] = updates[i + 1];
      data[idx + 1] = updates[i + 2];
      data[idx + 2] = updates[i + 3];
    }
  }
}

export function dilateTileInCanvas(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  size: number
): void {
  try {
    const imgData = ctx.getImageData(startX, startY, size, size);
    dilateTileBuffer(imgData.data, 0, 0, size, size, 2);
    ctx.putImageData(imgData, startX, startY);
  } catch {
    // Ignore canvas security errors if any
  }
}

// 610: High-Fidelity Botanical Texture Atlas for 3D Procedural Flora & Plants
// Quadrant 0 [0..31, 0..31]: Rounded Petal (velvety gradient, radial veins, translucent backlit rim)
// Quadrant 1 [32..63, 0..31]: Foliage Leaf (serrated organic blade, tapered midrib, herringbone veins)
// Quadrant 2 [0..31, 32..63]: Stem Stalk (3D cylindrical lighting, fibrous vascular ridges, subtle node)
// Quadrant 3 [32..63, 32..63]: Pollen / Seed Core (true golden-angle phyllotaxis florets & domed shading)
TILE_PAINTERS[610] = (set) => {
  const toGrayHex = (luma: number): string => {
    const val = Math.max(168, Math.min(255, Math.round(luma * 255)));
    const h = val.toString(16).padStart(2, '0');
    return `#${h}${h}${h}`;
  };

  for (let py = 0; py < 64; py++) {
    for (let px = 0; px < 64; px++) {
      let b = 1.0;

      if (px < 32 && py < 32) {
        // --- QUADRANT 0: Delicate Obovate Botanical Petal (cleanly anchored claw -> rounded blade) ---
        const t = (31.0 - py) / 30.0; // 0 = base claw, 1 = petal tip
        const u = (px - 15.5) / 14.5;

        let maxU = 0.0;
        if (t <= 0.06) {
          maxU = 0.44;
        } else if (t < 0.66) {
          const k = (t - 0.06) / 0.60;
          maxU = 0.44 + Math.pow(Math.sin(k * Math.PI * 0.5), 0.72) * 0.52;
        } else {
          const dt = (t - 0.66) / 0.34;
          maxU = 0.96 * Math.sqrt(Math.max(0.0, 1.0 - dt * dt * 1.03));
        }
        if (t > 0.78) {
          maxU *= 0.96 + 0.04 * Math.cos(u * 5.0);
        }

        const absU = Math.abs(u);
        const edgeDist = maxU - absU;

        const centerSheen = Math.exp(-Math.pow(u / 0.36, 2.0)) * 0.11 * (0.35 + 0.65 * t);
        const veinAngle = Math.atan2(absU * 1.4, t + 0.12);
        const radialVeins = Math.pow(0.5 + 0.5 * Math.sin(veinAngle * 14.0), 2.0) * 0.065 * (1.0 - t * 0.25);
        const rimGlow = edgeDist < 0.14 && edgeDist >= 0 ? 0.09 * (1.0 - edgeDist / 0.14) : 0.0;
        const baseThroat = 0.72 + 0.28 * Math.min(1.0, Math.pow(t / 0.30, 0.75));

        b = (0.85 + centerSheen + rimGlow + radialVeins) * baseThroat;
        if (absU > maxU) {
          set(px, py, toGrayHex(b), 0);
          continue;
        }
      } else if (px >= 32 && py < 32) {
        // --- QUADRANT 1: Slender Tapered Botanical Leaf (sturdy petiole -> serrated blade -> pointed apex) ---
        const lx = px - 32;
        const ly = py;
        const t = (31.0 - ly) / 30.0; // 0 = base, 1 = sharp tip
        const u = (lx - 15.5) / 14.5;
        const absU = Math.abs(u);

        let baseEnv = 0.0;
        if (t < 0.07) {
          baseEnv = 0.36;
        } else {
          const k = (t - 0.07) / 0.93;
          baseEnv = Math.max(0.06, 0.36 * (1.0 - k * 0.85) + Math.sin(Math.pow(k, 0.68) * Math.PI) * (0.94 - 0.28 * k));
        }
        const serration = t > 0.16 && t < 0.88 ? 0.065 * Math.max(0, Math.sin(t * 32.0)) : 0.0;
        const leafMaxU = Math.min(0.98, Math.max(0.06, baseEnv * (0.92 + serration)));

        const midribWidth = 0.10 * (1.0 - t * 0.65);
        const isMidrib = absU < midribWidth;
        const veinPhase = Math.sin(absU * 12.5 - t * 17.5);
        const sideVein = Math.abs(veinPhase) > 0.88 ? 0.10 : 0.0;
        const laminaShade = 0.96 - Math.min(1.0, absU / Math.max(0.18, leafMaxU)) * 0.18;
        const tipLight = t * 0.09;
        const grain = Math.sin(lx * 9.0 + ly * 15.0) * 0.02;

        b = isMidrib ? 1.04 : (0.82 * laminaShade + sideVein + tipLight + grain);
        if (absU > leafMaxU) {
          set(px, py, toGrayHex(b), 0);
          continue;
        }
      } else if (px < 32 && py >= 32) {
        // --- QUADRANT 2: Slender Cylindrical Plant Stem with Vascular Ribs & Node ---
        const lx = px;
        const ly = py - 32;
        const nx = (lx - 15.5) / 15.5;
        const cyl = Math.sqrt(Math.max(0.0, 1.0 - nx * nx * 0.88));
        const fiber = Math.sin(lx * 1.65) * 0.06 + Math.cos(lx * 3.1 + ly * 0.22) * 0.02;
        const nodeShadow = Math.abs(ly - 16) <= 1 ? -0.09 : Math.abs(ly - 14) <= 1 ? 0.06 : 0.0;
        b = 0.70 + cyl * 0.28 + fiber + nodeShadow;
      } else {
        // --- QUADRANT 3: 100% Opaque Phyllotaxis Floret / Organic Cap & Pad Surface ---
        const lx = px - 32;
        const ly = py - 32;
        const dx = lx - 15.5;
        const dy = ly - 15.5;
        const dist = Math.hypot(dx, dy);

        const angle = Math.atan2(dy, dx);
        const normR = Math.min(1.0, dist / 15.5);
        const spiralA = Math.sin(dist * 3.2 + angle * 8.0);
        const spiralB = Math.cos(dist * 3.2 - angle * 5.0);
        const florets = 0.5 + 0.5 * spiralA * spiralB;
        const domeShade = 1.05 - normR * normR * 0.24;
        const stipple = ((Math.sin(lx * 12.9898 + ly * 78.233) * 43758.5453) % 1) * 0.08;
        b = (0.76 + florets * 0.22 + stipple) * domeShade;
      }

      set(px, py, toGrayHex(b), 1.0);
    }
  }
};

let currentAtlasResolution: TextureResolutionOption = DEFAULT_TEXTURE_RESOLUTION;
const cachedResolutionPreviewUrls = new Map<string, string>();
const tileResScratch = new Uint8ClampedArray(TILE_SIZE * TILE_SIZE * 4);

function paintTileToSlot(
  tileIdx: number,
  painter: PixelPainter,
  targetRes: TextureResolutionOption,
  dstData: Uint8ClampedArray,
  dstOffsetX: number,
  dstOffsetY: number,
  dstStride: number
): void {
  const renderRes: number = NATIVE_64_TILES.has(tileIdx) ? TILE_SIZE : normalizeResolution(targetRes);
  const scratchLen = renderRes * renderRes * 4;
  tileResScratch.fill(0, 0, scratchLen);

  let hasAlpha = false;
  let hasOpaque = false;

  painter((x, y, hexColor, alpha = 1) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= renderRes || iy < 0 || iy >= renderRes) return;
    const [r, g, b, a] = hexToRgba(hexColor, alpha);
    const sIdx = (iy * renderRes + ix) * 4;
    tileResScratch[sIdx] = r;
    tileResScratch[sIdx + 1] = g;
    tileResScratch[sIdx + 2] = b;
    tileResScratch[sIdx + 3] = a;
    if (a === 0) hasAlpha = true;
    if (a > 0) hasOpaque = true;
  }, renderRes);

  if (hasAlpha && hasOpaque) {
    dilateTileBuffer(tileResScratch, 0, 0, renderRes, renderRes, 2);
  }

  const scale = TILE_SIZE / renderRes;
  for (let sy = 0; sy < renderRes; sy++) {
    const srcRowOffset = sy * renderRes;
    const dstBasePy = dstOffsetY + sy * scale;
    for (let sx = 0; sx < renderRes; sx++) {
      const sIdx = (srcRowOffset + sx) * 4;
      const r = tileResScratch[sIdx];
      const g = tileResScratch[sIdx + 1];
      const b = tileResScratch[sIdx + 2];
      const a = tileResScratch[sIdx + 3];
      const dstBasePx = dstOffsetX + sx * scale;
      for (let dy = 0; dy < scale; dy++) {
        const dstRowStart = (dstBasePy + dy) * dstStride;
        for (let dx = 0; dx < scale; dx++) {
          const dIdx = (dstRowStart + dstBasePx + dx) * 4;
          dstData[dIdx] = r;
          dstData[dIdx + 1] = g;
          dstData[dIdx + 2] = b;
          dstData[dIdx + 3] = a;
        }
      }
    }
  }
}

function paintBaseTilesToCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  res: TextureResolutionOption = currentAtlasResolution
): void {
  const activeRes = normalizeResolution(res);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const imgData = ctx.createImageData(canvas.width, canvas.height);
  const data = imgData.data;

  for (let tileIdx = 0; tileIdx < ATLAS_TILES; tileIdx++) {
    const painter = TILE_PAINTERS[tileIdx];
    if (!painter) continue;

    const col = tileIdx % ATLAS_COLS;
    const row = Math.floor(tileIdx / ATLAS_COLS);
    paintTileToSlot(tileIdx, painter, activeRes, data, col * TILE_SIZE, row * TILE_SIZE, canvas.width);
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Builds the adaptive Texture Atlas Canvas (2048 x 2048 px, 32x32 slots) at the active resolution (16/32/64).
 */
export function createTerrainAtlas(): THREE.CanvasTexture {
  if (cachedAtlasTexture && cachedAtlasCanvas && cachedAtlasCtx) return cachedAtlasTexture;

  currentAtlasResolution = normalizeResolution(getActiveTextureResolution());

  let canvas = cachedAtlasCanvas;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = ATLAS_COLS * TILE_SIZE; // 32 * 64 = 2048 px
    canvas.height = ATLAS_ROWS * TILE_SIZE; // 32 * 64 = 2048 px
    cachedAtlasCanvas = canvas;
  }
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  cachedAtlasCtx = ctx;

  paintBaseTilesToCanvas(canvas, ctx, currentAtlasResolution);

  // Apply any custom registered textures
  if (customTileDataUrls.size > 0) {
    customTileDataUrls.forEach((dataUrl, tileIdx) => {
      setAtlasTileCustomTexture(tileIdx, dataUrl);
    });
  }

  if (!cachedAtlasTexture) {
    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.flipY = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.addEventListener('dispose', () => {
      if (cachedAtlasTexture === texture) {
        cachedAtlasTexture = null;
        atlasRefCount = 0;
      }
    });
    cachedAtlasTexture = texture;
  } else {
    cachedAtlasTexture.needsUpdate = true;
  }

  scheduleIconPrewarm();

  return cachedAtlasTexture;
}

/**
 * Extracts 64x64 ImageData for any tile index from the atlas canvas.
 */
export function extractTileImageData(tileIdx: number): ImageData | null {
  if (!cachedAtlasCanvas || !cachedAtlasCtx) {
    createTerrainAtlas();
  }
  if (!cachedAtlasCtx) return null;

  const col = tileIdx % ATLAS_COLS;
  const row = Math.floor(tileIdx / ATLAS_COLS);
  try {
    return cachedAtlasCtx.getImageData(col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE);
  } catch (err) {
    console.warn('[TextureAtlas] Failed to extract tile image data:', err);
    return null;
  }
}

/**
 * Extracts a high-res crisp 64x64 Data URL for a specific tile index.
 */
export function extractTileDataUrl(tileIdx: number): string | null {
  const imgData = extractTileImageData(tileIdx);
  if (!imgData) return null;
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = TILE_SIZE;
  tempCanvas.height = TILE_SIZE;
  const ctx = tempCanvas.getContext('2d');
  if (!ctx) return null;
  ctx.putImageData(imgData, 0, 0);
  return tempCanvas.toDataURL('image/png');
}

/**
 * Injects a custom texture (from Data URL or ImageData in 16x16, 32x32, 64x64, 128x128 etc.)
 * into a specific tile index. Resolution does not alter physical block size.
 */
export function setAtlasTileCustomTexture(tileIdx: number, dataUrl: string): Promise<void> {
  if (tileIdx < 0 || tileIdx >= ATLAS_TILES) {
    return Promise.resolve();
  }
  customTileDataUrls.set(tileIdx, dataUrl);
  cachedBlockIconUrls.clear();
  cachedTileIconUrls.clear();
  cachedResolutionPreviewUrls.clear();

  if (!cachedAtlasCanvas || !cachedAtlasCtx) {
    createTerrainAtlas();
  }

  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve();
      return;
    }
    const img = new Image();
    img.onload = () => {
      if (cachedAtlasCtx) {
        const col = tileIdx % ATLAS_COLS;
        const row = Math.floor(tileIdx / ATLAS_COLS);
        cachedAtlasCtx.imageSmoothingEnabled = false;
        cachedAtlasCtx.clearRect(col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        cachedAtlasCtx.drawImage(img, col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        dilateTileInCanvas(cachedAtlasCtx, col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE);
        if (cachedAtlasTexture) {
          cachedAtlasTexture.needsUpdate = true;
        }
      }
      resolve();
    };
    img.onerror = () => {
      resolve();
    };
    img.src = dataUrl;
  });
}

/**
 * Retorna as coordenadas normalizadas de UV e alocação de região no atlas para um tile.
 */
export function getAtlasRegion(tileIdx: number): {
  slotIndex: number;
  col: number;
  row: number;
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
} {
  const col = tileIdx % ATLAS_COLS;
  const row = Math.floor(tileIdx / ATLAS_COLS);
  return {
    slotIndex: tileIdx,
    col,
    row,
    uMin: col / ATLAS_COLS,
    uMax: (col + 1) / ATLAS_COLS,
    vMin: row / ATLAS_ROWS,
    vMax: (row + 1) / ATLAS_ROWS,
  };
}

const originalBlockTiles = new Map<number, { tileTop: number; tileBottom: number; tileSide: number }>();
const allocatedBlockFaceTiles = new Map<string, number>();
let nextDynamicTileSlot = 560;

function ensureOriginalBlockTilesSaved(blockId: number): void {
  if (!originalBlockTiles.has(blockId)) {
    const def = BLOCK_DEFS[blockId];
    if (def) {
      originalBlockTiles.set(blockId, {
        tileTop: def.tileTop,
        tileBottom: def.tileBottom,
        tileSide: def.tileSide,
      });
    }
  }
}

function isTileSharedWithOtherBlocks(blockId: number, tileIdx: number): boolean {
  for (const b of Object.values(BLOCK_DEFS)) {
    if (b.id !== blockId && (b.tileTop === tileIdx || b.tileBottom === tileIdx || b.tileSide === tileIdx)) {
      return true;
    }
  }
  return false;
}

/**
 * Allocates a dedicated atlas tile slot (500..1023) for a block face if its default tile
 * is shared with other blocks, ensuring per-block texture freedom across all blocks.
 */
export function allocateDedicatedBlockTile(
  blockId: number,
  face: 'top' | 'bottom' | 'side' | 'all' = 'all'
): number {
  const def = BLOCK_DEFS[blockId];
  if (!def) return 3;
  ensureOriginalBlockTilesSaved(blockId);

  const currentTile = face === 'top' ? def.tileTop : face === 'bottom' ? def.tileBottom : def.tileSide;
  if (!isTileSharedWithOtherBlocks(blockId, currentTile)) {
    return currentTile;
  }

  const key = `${blockId}:${face}`;
  let slot = allocatedBlockFaceTiles.get(key);
  if (slot === undefined) {
    if (nextDynamicTileSlot < ATLAS_TILES) {
      slot = nextDynamicTileSlot++;
      allocatedBlockFaceTiles.set(key, slot);
      if (TILE_PAINTERS[currentTile] && !TILE_PAINTERS[slot]) {
        TILE_PAINTERS[slot] = TILE_PAINTERS[currentTile];
      }
    } else {
      slot = currentTile;
    }
  }

  const orig = originalBlockTiles.get(blockId)!;
  const wasUniform = orig.tileTop === orig.tileSide && orig.tileBottom === orig.tileSide;

  if (face === 'all' || (face === 'side' && wasUniform)) {
    def.tileSide = slot;
    def.tileTop = slot;
    def.tileBottom = slot;
  } else if (face === 'top') {
    def.tileTop = slot;
  } else if (face === 'bottom') {
    def.tileBottom = slot;
  } else {
    def.tileSide = slot;
  }

  return slot;
}

/**
 * Returns a serializable map of all blocks whose tile indices have been dynamically overridden.
 */
export function getDynamicBlockTilesMap(): Record<number, { tileTop: number; tileBottom: number; tileSide: number }> {
  const result: Record<number, { tileTop: number; tileBottom: number; tileSide: number }> = {};
  for (const [blockId] of originalBlockTiles.entries()) {
    const def = BLOCK_DEFS[blockId];
    if (def) {
      result[blockId] = {
        tileTop: def.tileTop,
        tileBottom: def.tileBottom,
        tileSide: def.tileSide,
      };
    }
  }
  return result;
}

/**
 * Injeta texturas de um Texture Pack externo compatível com estrutura Storm Core ou Minecraft
 * (ex: texturas 16x16, 32x32, 64x64, 128x128).
 * A textura importada é aplicada ao bloco sem alterar geometria, dimensões [0, 1] ou collider.
 */
export function applyTexturePack(
  packName: string,
  textures: Record<string, string>
): { appliedCount: number; packName: string } {
  let applied = 0;
  for (const [rawKey, dataUrl] of Object.entries(textures)) {
    const cleanKey = stripTextureFilename(rawKey);
    const scIdentifier = resolveToStormCoreIdentifier(cleanKey);
    const block = getBlock(scIdentifier);
    if (block) {
      const isTop = cleanKey.includes('top') || cleanKey.includes('up');
      const isBottom = cleanKey.includes('bottom') || cleanKey.includes('down');
      const face: 'top' | 'bottom' | 'side' = isTop ? 'top' : isBottom ? 'bottom' : 'side';
      const targetTile = allocateDedicatedBlockTile(block.id, face);

      setAtlasTileCustomTexture(targetTile, dataUrl);
      TexturePipeline.registerPackAsset(scIdentifier, {
        key: scIdentifier,
        dataUrl,
        sourceName: packName,
      });
      applied++;
    }
  }
  return { appliedCount: applied, packName };
}

/**
 * Clears custom override for a tile, restoring the original generated texture.
 */
export function restoreOriginalTileTexture(tileIdx: number): void {
  customTileDataUrls.delete(tileIdx);
  cachedBlockIconUrls.clear();
  cachedTileIconUrls.clear();
  cachedResolutionPreviewUrls.clear();
  if (cachedAtlasCanvas && cachedAtlasCtx) {
    const col = tileIdx % ATLAS_COLS;
    const row = Math.floor(tileIdx / ATLAS_COLS);
    cachedAtlasCtx.clearRect(col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE);
    const painter = TILE_PAINTERS[tileIdx];
    if (painter) {
      const tileImgData = cachedAtlasCtx.createImageData(TILE_SIZE, TILE_SIZE);
      paintTileToSlot(tileIdx, painter, currentAtlasResolution, tileImgData.data, 0, 0, TILE_SIZE);
      cachedAtlasCtx.putImageData(tileImgData, col * TILE_SIZE, row * TILE_SIZE);
    }
    if (cachedAtlasTexture) {
      cachedAtlasTexture.needsUpdate = true;
    }
  }
}

/**
 * Clears all custom tile overrides, restoring base Storm Core textures and default block tiles.
 */
export function clearAllCustomAtlasTiles(): void {
  customTileDataUrls.clear();
  cachedBlockIconUrls.clear();
  cachedTileIconUrls.clear();
  cachedResolutionPreviewUrls.clear();
  for (const [blockId, orig] of originalBlockTiles.entries()) {
    const def = BLOCK_DEFS[blockId];
    if (def) {
      def.tileTop = orig.tileTop;
      def.tileBottom = orig.tileBottom;
      def.tileSide = orig.tileSide;
    }
  }
  originalBlockTiles.clear();
  allocatedBlockFaceTiles.clear();
  nextDynamicTileSlot = 560;
  if (cachedAtlasCanvas && cachedAtlasCtx) {
    paintBaseTilesToCanvas(cachedAtlasCanvas, cachedAtlasCtx, currentAtlasResolution);
    if (cachedAtlasTexture) {
      cachedAtlasTexture.needsUpdate = true;
    }
  } else {
    createTerrainAtlas();
  }
}

/**
 * Reloads the terrain atlas texture and applies graphic settings (filtering, mipmaps, adaptive resolution 16/32/64).
 */
export function reloadTerrainAtlasWithSettings(options?: {
  filtering?: 'nearest' | 'linear';
  mipmap?: boolean;
  resolution?: number;
}): THREE.CanvasTexture {
  const tex = getActiveAtlasTexture();
  if (options) {
    if (options.resolution === 16 || options.resolution === 32 || options.resolution === 64) {
      if (options.resolution !== currentAtlasResolution) {
        currentAtlasResolution = options.resolution;
        if (cachedAtlasCanvas && cachedAtlasCtx) {
          paintBaseTilesToCanvas(cachedAtlasCanvas, cachedAtlasCtx, currentAtlasResolution);
          if (customTileDataUrls.size > 0) {
            customTileDataUrls.forEach((dataUrl, tileIdx) => {
              setAtlasTileCustomTexture(tileIdx, dataUrl);
            });
          }
          cachedBlockIconUrls.clear();
          cachedTileIconUrls.clear();
        }
      }
    }
    if (options.filtering === 'linear') {
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = options.mipmap ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    } else {
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = options.mipmap ? THREE.NearestMipmapNearestFilter : THREE.NearestFilter;
    }
    tex.generateMipmaps = !!options.mipmap;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Returns the active shared atlas texture or creates it.
 */
export function getActiveAtlasTexture(): THREE.CanvasTexture {
  if (cachedAtlasTexture) return cachedAtlasTexture;
  return createTerrainAtlas();
}

/**
 * Acquires a reference-counted lease on the shared terrain atlas texture.
 * Prevents any single consumer from prematurely disposing the GPU texture while others remain active.
 */
export function acquireTerrainAtlasTexture(): THREE.CanvasTexture {
  const tex = getActiveAtlasTexture();
  atlasRefCount++;
  return tex;
}

/**
 * Releases a reference-counted lease on the shared terrain atlas texture.
 * Disposes the GPU texture and backing offscreen canvas when the last consumer releases.
 */
export function releaseTerrainAtlasTexture(): void {
  if (atlasRefCount > 0) {
    atlasRefCount--;
  }
  if (atlasRefCount === 0) {
    if (cachedAtlasTexture) {
      const tex = cachedAtlasTexture;
      cachedAtlasTexture = null;
      tex.dispose();
    }
    cachedAtlasCanvas = null;
    cachedAtlasCtx = null;
  }
}

export function getTerrainAtlasRefCount(): number {
  return atlasRefCount;
}

/**
 * Sets a custom icon for a block (Data URL or image URL) in the HUD, hotbar, and inventory.
 */
export function setBlockCustomIcon(blockId: number, iconDataUrl: string): void {
  if (blockId > 0 && iconDataUrl) {
    cachedBlockIconUrls.set(blockId, iconDataUrl);
  }
}

export function getBlockIconUrl(blockId: number): string {
  return renderBlockIconUrl(blockId, {
    getSharedIconCanvas,
    cachedBlockIconUrls,
    cachedTileIconUrls,
    customTileDataUrls,
    getCachedAtlasCanvas: () => cachedAtlasCanvas,
    getCurrentAtlasResolution: () => currentAtlasResolution,
    paintTileToSlot,
  });
}

export {
  createTorchGeometry,
  createFireGeometry,
  createMiniVolcanoGeometry,
} from './atlas/SpecialBlockGeometries';

export function getTilePreviewForResolution(tileIdx: number, res?: TextureResolutionOption): string {
  try {
    if (customTileDataUrls.has(tileIdx)) {
      const customDataUrl = extractTileDataUrl(tileIdx);
      if (customDataUrl) return customDataUrl;
    }
    const targetRes = normalizeResolution(res ?? currentAtlasResolution);
    const cacheKey = `${tileIdx}:${targetRes}`;
    const cached = cachedResolutionPreviewUrls.get(cacheKey);
    if (cached) return cached;

    const painter = TILE_PAINTERS[tileIdx];
    if (painter && typeof document !== 'undefined') {
      const { canvas, ctx } = getSharedIconCanvas();
      ctx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
      const imgData = ctx.createImageData(TILE_SIZE, TILE_SIZE);
      paintTileToSlot(tileIdx, painter, targetRes, imgData.data, 0, 0, TILE_SIZE);
      ctx.putImageData(imgData, 0, 0);
      const url = canvas.toDataURL('image/png');
      cachedResolutionPreviewUrls.set(cacheKey, url);
      return url;
    }

    const dataUrl = extractTileDataUrl(tileIdx);
    if (dataUrl) return dataUrl;
  } catch {}
  return 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
}

export function getActiveTextureResolution(): number {
  try {
    const res = EngineRuntimeBridge.getRenderSettings().textureResolution;
    if (res === 16 || res === 32 || res === 64) return res;
  } catch {}
  return DEFAULT_TEXTURE_RESOLUTION;
}

export {
  getOrCreateMultiBoxBlockGeometry,
  createSmallStonesGeometry,
  createAnimalSpawnItemGeometry,
} from './atlas/SpecialBlockGeometries';


