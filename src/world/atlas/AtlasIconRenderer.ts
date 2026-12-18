import { BLOCK_DEFS, BlockType, isWaterBlock, isBloodBlock, isCorpsePartBlock, getBlock, getBlockId } from '../BlockRegistry';
import { isMedievalFurnitureBlock, decodeMedievalFurnitureBlock } from '../MedievalFurniture';
import {
  isToolItem,
  getToolDef,
  drawToolIconToCanvas,
  isHolsterItem,
  getHolsterDef,
  drawHolsterIconToCanvas,
} from '../ToolRegistry';
import {
  isArmorItem,
  getArmorDef,
  drawArmorIconToCanvas,
  WATER_FLASK_ID,
  drawWaterFlaskIconToCanvas,
  SHIELD_ITEM_ID,
  drawShieldIconToCanvas,
} from '../ArmorRegistry';
import {
  BOW_ITEM_ID,
  ARROW_ITEM_ID,
  QUIVER_ITEM_ID,
  drawBowIconToCanvas,
  drawArrowIconToCanvas,
  drawQuiverIconToCanvas,
} from '../ArcheryRegistry';
import { ATLAS_COLS, TILE_SIZE, type TextureResolutionOption } from '../AtlasConstants';
import { TILE_PAINTERS, type PixelPainter } from './AtlasTilePainters';

export interface AtlasIconRendererDeps {
  getSharedIconCanvas: () => { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D };
  cachedBlockIconUrls: Map<number, string>;
  cachedTileIconUrls: Map<number, string>;
  customTileDataUrls: Map<number, string>;
  getCachedAtlasCanvas: () => HTMLCanvasElement | null;
  getCurrentAtlasResolution: () => TextureResolutionOption;
  paintTileToSlot: (
    tileIdx: number,
    painter: PixelPainter,
    res: TextureResolutionOption,
    data: Uint8ClampedArray,
    slotX: number,
    slotY: number,
    stride: number
  ) => void;
}

export function renderBlockIconUrl(blockId: number, deps: AtlasIconRendererDeps): string {
  if (!blockId || blockId <= 0 || typeof document === 'undefined') {
    return 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  }

  const existing = deps.cachedBlockIconUrls.get(blockId);
  if (existing !== undefined) {
    return existing;
  }

  const { canvas, ctx } = deps.getSharedIconCanvas();

  // Dedicated Medieval Tools custom icon rendering (64x64)
  if (isToolItem(blockId)) {
    const tool = getToolDef(blockId);
    if (tool) {
      drawToolIconToCanvas(ctx, tool, TILE_SIZE);
      const url = canvas.toDataURL();
      deps.cachedBlockIconUrls.set(blockId, url);
      return url;
    }
  }

  // Dedicated Tool Holster / Support custom icon rendering (64x64)
  if (isHolsterItem(blockId)) {
    const holster = getHolsterDef(blockId);
    if (holster) {
      drawHolsterIconToCanvas(ctx, holster, TILE_SIZE);
      const url = canvas.toDataURL();
      deps.cachedBlockIconUrls.set(blockId, url);
      return url;
    }
  }

  // Dedicated Armor custom icon rendering (64x64)
  if (isArmorItem(blockId)) {
    const armor = getArmorDef(blockId);
    if (armor) {
      drawArmorIconToCanvas(ctx, armor, TILE_SIZE);
      const url = canvas.toDataURL();
      deps.cachedBlockIconUrls.set(blockId, url);
      return url;
    }
  }

  // Water Flask custom icon rendering (64x64)
  if (blockId === WATER_FLASK_ID) {
    drawWaterFlaskIconToCanvas(ctx, TILE_SIZE);
    const url = canvas.toDataURL();
    deps.cachedBlockIconUrls.set(blockId, url);
    return url;
  }

  // Round Shield custom icon rendering (64x64)
  if (blockId === SHIELD_ITEM_ID) {
    drawShieldIconToCanvas(ctx, TILE_SIZE);
    const url = canvas.toDataURL();
    deps.cachedBlockIconUrls.set(blockId, url);
    return url;
  }

  // Archery items custom icon rendering (64x64)
  if (blockId === BOW_ITEM_ID) {
    drawBowIconToCanvas(ctx, TILE_SIZE);
    const url = canvas.toDataURL();
    deps.cachedBlockIconUrls.set(blockId, url);
    return url;
  }
  if (blockId === ARROW_ITEM_ID) {
    drawArrowIconToCanvas(ctx, TILE_SIZE);
    const url = canvas.toDataURL();
    deps.cachedBlockIconUrls.set(blockId, url);
    return url;
  }
  if (blockId === QUIVER_ITEM_ID) {
    drawQuiverIconToCanvas(ctx, TILE_SIZE);
    const url = canvas.toDataURL();
    deps.cachedBlockIconUrls.set(blockId, url);
    return url;
  }

  // Medieval 3D Furniture custom icon rendering (64x64)
  if (isMedievalFurnitureBlock(blockId)) {
    const furn = decodeMedievalFurnitureBlock(blockId);
    ctx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
    if (furn) {
      const cat = furn.archetype.category;
      // Shadow ellipse
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(32, 54, 20, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      if (cat === 'chairs_thrones') {
        const isThrone = furn.archetype.key.includes('throne');
        ctx.fillStyle = isThrone ? '#501214' : '#5c3e21';
        ctx.fillRect(isThrone ? 16 : 20, 8, isThrone ? 32 : 24, isThrone ? 36 : 30);
        if (isThrone) {
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(24, 4, 16, 6);
          ctx.fillRect(28, 2, 8, 3);
        }
        ctx.fillStyle = isThrone ? '#991b1b' : '#3a2412';
        ctx.fillRect(16, 38, 32, 10);
        ctx.fillStyle = isThrone ? '#dc2626' : '#854d0e';
        ctx.fillRect(18, 36, 28, 6);
        ctx.fillStyle = '#2e1c0d';
        ctx.fillRect(18, 46, 5, 12);
        ctx.fillRect(41, 46, 5, 12);
      } else if (cat === 'beds_bedrooms') {
        ctx.fillStyle = '#452814';
        ctx.fillRect(10, 36, 44, 16);
        ctx.fillStyle = '#991b1b';
        ctx.fillRect(12, 28, 40, 12);
        ctx.fillStyle = '#f3f4f6';
        ctx.fillRect(36, 24, 14, 8);
        ctx.fillStyle = '#2e1c0d';
        ctx.fillRect(8, 12, 4, 42);
        ctx.fillRect(52, 12, 4, 42);
        if (furn.archetype.multiBlock && furn.archetype.multiBlock.height >= 2) {
          ctx.fillStyle = '#7f1d1d';
          ctx.fillRect(6, 8, 52, 6);
        }
      } else if (cat === 'chests_safes') {
        ctx.fillStyle = '#5c3e21';
        ctx.fillRect(12, 24, 40, 26);
        ctx.fillStyle = '#784d28';
        ctx.fillRect(10, 16, 44, 10);
        ctx.fillStyle = '#374151';
        ctx.fillRect(18, 16, 5, 34);
        ctx.fillRect(41, 16, 5, 34);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(29, 24, 6, 8);
      } else if (cat === 'workshop_forge') {
        ctx.fillStyle = '#452814';
        ctx.fillRect(20, 36, 24, 20);
        ctx.fillStyle = '#4b5563';
        ctx.fillRect(14, 24, 36, 12);
        ctx.fillStyle = '#6b7280';
        ctx.fillRect(8, 22, 12, 6);
        ctx.fillRect(18, 20, 28, 4);
      } else if (cat === 'arcane_fantasy') {
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(22, 34, 20, 22);
        ctx.fillStyle = '#06b6d4';
        ctx.beginPath();
        ctx.moveTo(32, 10);
        ctx.lineTo(42, 24);
        ctx.lineTo(32, 38);
        ctx.lineTo(22, 24);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#67e8f9';
        ctx.fillRect(30, 18, 4, 10);
      } else if (cat === 'religious_temple') {
        ctx.fillStyle = '#64748b';
        ctx.fillRect(12, 26, 40, 26);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(10, 24, 44, 5);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(29, 14, 6, 10);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(18, 16, 4, 8);
        ctx.fillRect(42, 16, 4, 8);
      } else {
        ctx.fillStyle = '#5c3e21';
        ctx.fillRect(14, 18, 36, 14);
        ctx.fillStyle = '#784d28';
        ctx.fillRect(10, 28, 44, 8);
        ctx.fillStyle = '#2e1c0d';
        ctx.fillRect(14, 36, 6, 18);
        ctx.fillRect(44, 36, 6, 18);
      }
    }
    const url = canvas.toDataURL();
    deps.cachedBlockIconUrls.set(blockId, url);
    return url;
  }

  // Water preview (64x64)
  if (isWaterBlock(blockId)) {
    ctx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(8, 12, 48, 12);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.fillRect(12, 14, 20, 4);
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 32, TILE_SIZE, 8);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(16, 44, 32, 10);
    const url = canvas.toDataURL();
    deps.cachedBlockIconUrls.set(blockId, url);
    return url;
  }

  // Blood fluid preview (64x64) — dense opaque crimson blood with light reflection sheen
  if (isBloodBlock(blockId)) {
    ctx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
    ctx.fillStyle = '#520408';
    ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
    ctx.fillStyle = '#7a070c';
    ctx.fillRect(4, 6, 56, 20);
    ctx.fillStyle = '#9e0b12';
    ctx.fillRect(10, 10, 36, 8);
    ctx.fillStyle = 'rgba(255, 195, 195, 0.65)';
    ctx.fillRect(14, 12, 18, 3);
    ctx.fillStyle = '#3b0306';
    ctx.fillRect(0, 34, TILE_SIZE, 10);
    ctx.fillStyle = '#8c090f';
    ctx.fillRect(12, 46, 40, 10);
    ctx.fillStyle = 'rgba(255, 180, 180, 0.45)';
    ctx.fillRect(18, 48, 14, 3);
    const url = canvas.toDataURL();
    deps.cachedBlockIconUrls.set(blockId, url);
    return url;
  }

  // Handcrafted 64x64 icon for all 108 Decomposing Corpse Body Part variants (IDs 1601..1708)
  if (isCorpsePartBlock(blockId)) {
    ctx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
    const vIdx = blockId - BlockType.CORPSE_PART_START;
    const anatomyIdx = Math.floor(vIdx / 12) % 9;
    const decayIdx = Math.floor((vIdx % 12) / 3) % 4;
    const poseIdx = vIdx % 3;

    // 1. Puddle of blood underneath
    const bloodGrad = ctx.createRadialGradient(32, 50, 4, 32, 50, 26);
    bloodGrad.addColorStop(0, '#8c090f');
    bloodGrad.addColorStop(0.55, '#5e0509');
    bloodGrad.addColorStop(0.88, '#3b0306');
    bloodGrad.addColorStop(1, 'rgba(59, 3, 6, 0)');
    ctx.fillStyle = bloodGrad;
    ctx.beginPath();
    ctx.ellipse(32, 50, 25, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    // Specular glint on the blood puddle
    ctx.fillStyle = 'rgba(255, 185, 185, 0.55)';
    ctx.fillRect(20, 48, 10, 2);

    // 2. Cadaveric decomposition palette
    const fleshMain =
      decayIdx === 0 ? '#786d72' : decayIdx === 1 ? '#5c6b54' : decayIdx === 2 ? '#543e30' : '#7a1c20';
    const fleshDark =
      decayIdx === 0 ? '#4f4348' : decayIdx === 1 ? '#3d4737' : decayIdx === 2 ? '#36261d' : '#4a0d10';
    const fleshRot =
      decayIdx === 0 ? '#5c141b' : decayIdx === 1 ? '#293324' : decayIdx === 2 ? '#291512' : '#bfb49f';
    const boneCol = '#cfc5b2';
    const clothCol = poseIdx === 0 ? '#3b2826' : poseIdx === 1 ? '#363b38' : '#4a181b';

    ctx.save();
    ctx.translate(32, 34);
    ctx.rotate((poseIdx - 1) * 0.18);

    if (anatomyIdx === 0 || anatomyIdx === 1) {
      // Cabeça Decomposta / Crânio Exposto (0.50 x 0.50 x 0.50 proportion)
      ctx.fillStyle = fleshDark;
      ctx.fillRect(-15, -16, 30, 28);
      ctx.fillStyle = fleshMain;
      ctx.fillRect(-13, -14, 26, 24);
      if (anatomyIdx === 1 || decayIdx === 3) {
        // Exposed skull plate on right half
        ctx.fillStyle = boneCol;
        ctx.fillRect(0, -14, 13, 22);
      }
      // Decomposed tattered hair scalp cap
      ctx.fillStyle = '#241a16';
      ctx.fillRect(-15, -17, 30, 6);
      // Hollow dark eye sockets
      ctx.fillStyle = '#1a080a';
      ctx.fillRect(-10, -5, 6, 5);
      ctx.fillRect(4, -5, 6, 5);
      // Necrotic patches & severed neck bone
      ctx.fillStyle = fleshRot;
      ctx.fillRect(-8, 3, 10, 5);
      ctx.fillStyle = boneCol;
      ctx.fillRect(-4, 11, 8, 5);
    } else if (anatomyIdx === 2 || anatomyIdx === 3) {
      // Tronco Decomposto / Costelas Abertas (0.50 x 0.65 x 0.25 proportion)
      ctx.fillStyle = fleshDark;
      ctx.fillRect(-18, -13, 36, 24);
      ctx.fillStyle = clothCol;
      ctx.fillRect(-16, -11, 32, 20);
      ctx.fillStyle = fleshMain;
      ctx.fillRect(-10, -9, 20, 16);
      if (anatomyIdx === 3 || decayIdx === 3) {
        // Open necrotic cavity + 3D ribcage bars
        ctx.fillStyle = '#2e0508';
        ctx.fillRect(-8, -7, 16, 14);
        ctx.fillStyle = boneCol;
        for (let r = -5; r <= 5; r += 4) {
          ctx.fillRect(-10, r, 7, 2);
          ctx.fillRect(3, r, 7, 2);
        }
        ctx.fillRect(-1, -8, 2, 16);
      } else {
        ctx.fillStyle = fleshRot;
        ctx.fillRect(-6, -4, 12, 8);
      }
    } else if (anatomyIdx === 4 || anatomyIdx === 5) {
      // Braço Direito / Braço Esquerdo Decomposto (0.24 x 0.65 x 0.24 proportion)
      const dir = anatomyIdx === 4 ? 1 : -1;
      ctx.fillStyle = boneCol;
      ctx.fillRect(-22 * dir - 3, -3, 8, 6);
      ctx.fillStyle = clothCol;
      ctx.fillRect(-15 * dir - 5, -7, 12, 14);
      ctx.fillStyle = fleshDark;
      ctx.fillRect(-4 * dir - 12, -6, 24, 12);
      ctx.fillStyle = fleshMain;
      ctx.fillRect(-4 * dir - 10, -4, 20, 8);
      ctx.fillStyle = fleshRot;
      ctx.fillRect(-2, -3, 8, 5);
    } else if (anatomyIdx === 6 || anatomyIdx === 7) {
      // Perna Direita / Perna Esquerda Decomposta (0.24 x 0.65 x 0.24 proportion)
      const dir = anatomyIdx === 6 ? 1 : -1;
      ctx.fillStyle = boneCol;
      ctx.fillRect(-22 * dir - 3, -3, 8, 6);
      ctx.fillStyle = fleshDark;
      ctx.fillRect(-14, -7, 26, 14);
      ctx.fillStyle = fleshMain;
      ctx.fillRect(-12, -5, 22, 10);
      ctx.fillStyle = fleshRot;
      ctx.fillRect(-5, -3, 9, 6);
      // Tattered boot at end of leg
      ctx.fillStyle = '#1f1918';
      ctx.fillRect(10 * dir - 5, -8, 10, 16);
    } else {
      // Busto + Membro de Cadáver
      ctx.fillStyle = fleshDark;
      ctx.fillRect(-16, -10, 26, 20);
      ctx.fillStyle = fleshMain;
      ctx.fillRect(-14, -8, 22, 16);
      ctx.fillStyle = boneCol;
      ctx.fillRect(-10, -4, 14, 3);
      ctx.fillRect(-10, 2, 14, 3);
      // Attached decomposing head/arm
      ctx.fillStyle = fleshMain;
      ctx.fillRect(8, -14, 14, 14);
      ctx.fillStyle = '#1a080a';
      ctx.fillRect(12, -9, 4, 4);
    }
    ctx.restore();

    const url = canvas.toDataURL();
    deps.cachedBlockIconUrls.set(blockId, url);
    return url;
  }

  // Handcrafted Mini Vulcão icon (deformed craggy volcanic cone with glowing caldera & lava spill)
  if (blockId === getBlockId('sc:mini_volcano') || blockId === BlockType.MINI_VOLCANO) {
    ctx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
    const aura = ctx.createRadialGradient(34, 20, 2, 34, 22, 24);
    aura.addColorStop(0, 'rgba(255, 120, 24, 0.50)');
    aura.addColorStop(0.55, 'rgba(210, 42, 10, 0.22)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

    ctx.beginPath();
    ctx.moveTo(6, 56);
    ctx.lineTo(10, 45);
    ctx.lineTo(16, 39);
    ctx.lineTo(19, 28);
    ctx.lineTo(24, 17);
    ctx.lineTo(30, 20);
    ctx.lineTo(37, 19);
    ctx.lineTo(43, 15);
    ctx.lineTo(48, 26);
    ctx.lineTo(54, 34);
    ctx.lineTo(58, 47);
    ctx.lineTo(60, 56);
    ctx.lineTo(46, 60);
    ctx.lineTo(28, 61);
    ctx.lineTo(14, 59);
    ctx.closePath();
    const coneGrad = ctx.createLinearGradient(12, 16, 54, 58);
    coneGrad.addColorStop(0, '#7a221c');
    coneGrad.addColorStop(0.45, '#4e1613');
    coneGrad.addColorStop(1, '#260b0a');
    ctx.fillStyle = coneGrad;
    ctx.fill();

    ctx.fillStyle = '#1b0707';
    ctx.beginPath();
    ctx.moveTo(24, 17);
    ctx.lineTo(28, 36);
    ctx.lineTo(20, 57);
    ctx.lineTo(14, 57);
    ctx.lineTo(21, 35);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#8c2920';
    ctx.beginPath();
    ctx.moveTo(43, 15);
    ctx.lineTo(49, 32);
    ctx.lineTo(55, 54);
    ctx.lineTo(47, 56);
    ctx.lineTo(42, 34);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2d0806';
    ctx.beginPath();
    ctx.ellipse(33, 19, 10, 4.5, -0.08, 0, Math.PI * 2);
    ctx.fill();

    const lavaGrad = ctx.createRadialGradient(33, 19, 1, 33, 19, 8.5);
    lavaGrad.addColorStop(0, '#fff394');
    lavaGrad.addColorStop(0.45, '#ff8814');
    lavaGrad.addColorStop(0.85, '#dc2808');
    lavaGrad.addColorStop(1, '#681006');
    ctx.fillStyle = lavaGrad;
    ctx.beginPath();
    ctx.ellipse(33, 19.5, 8.2, 3.3, -0.08, 0, Math.PI * 2);
    ctx.fill();

    const url = canvas.toDataURL();
    deps.cachedBlockIconUrls.set(blockId, url);
    return url;
  }

  // Handcrafted Torch icon (scaled to TILE_SIZE)
  if (blockId === getBlockId('sc:torch')) {
    ctx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
    const s = TILE_SIZE / 32;
    const fr = (x: number, y: number, w: number, h: number) => ctx.fillRect(x * s, y * s, w * s, h * s);
    ctx.fillStyle = '#3b2311';
    fr(13, 13, 6, 18);
    ctx.fillStyle = '#633d20';
    fr(14, 13, 4, 18);
    ctx.fillStyle = '#915e34';
    fr(14, 13, 2, 17);
    ctx.fillStyle = '#334155';
    fr(12, 12, 8, 2);
    ctx.fillStyle = '#94a3b8';
    fr(13, 12, 2, 1);
    fr(17, 12, 2, 1);
    ctx.fillStyle = '#1c1917';
    fr(12, 9, 8, 3);
    ctx.fillStyle = '#ea580c';
    fr(13, 10, 2, 1);
    fr(16, 9, 2, 1);
    ctx.fillStyle = '#facc15';
    fr(14, 9, 2, 1);
    ctx.fillStyle = '#dc2626';
    fr(12, 5, 8, 4);
    fr(13, 3, 6, 2);
    fr(15, 1, 2, 2);
    ctx.fillStyle = '#f97316';
    fr(13, 4, 6, 5);
    fr(14, 2, 4, 2);
    ctx.fillStyle = '#facc15';
    fr(14, 5, 4, 4);
    fr(15, 3, 2, 2);
    ctx.fillStyle = '#ffffff';
    fr(15, 6, 2, 2);
    ctx.fillStyle = '#fde047';
    fr(11, 3, 1, 1);
    fr(20, 4, 1, 1);

    const url = canvas.toDataURL();
    deps.cachedBlockIconUrls.set(blockId, url);
    return url;
  }

  // Handcrafted Fogueira (Campfire) icon (64x64)
  if (blockId === BlockType.CAMPFIRE || blockId === 531) {
    ctx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
    // Warm glow aura
    const glow = ctx.createRadialGradient(32, 32, 3, 32, 32, 26);
    glow.addColorStop(0, 'rgba(255, 165, 36, 0.55)');
    glow.addColorStop(0.6, 'rgba(234, 88, 12, 0.18)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

    // Stone ring base
    const stonePositions = [
      [10, 44, 10, 8], [21, 47, 10, 9], [33, 47, 10, 9], [44, 44, 10, 8],
      [14, 40, 8, 6], [42, 40, 8, 6],
    ];
    stonePositions.forEach(([sx, sy, sw, sh], idx) => {
      ctx.fillStyle = idx % 2 === 0 ? '#78716c' : '#57534e';
      ctx.fillRect(sx, sy, sw, sh);
      ctx.fillStyle = '#a8a29e';
      ctx.fillRect(sx, sy, sw, 2);
    });

    // Crossed oak logs + glowing ember bed
    ctx.fillStyle = '#451a03';
    ctx.fillRect(14, 38, 36, 6);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(16, 36, 32, 5);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(22, 40, 20, 4);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(27, 41, 10, 2);

    // Pixelated multi-tone flame
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(20, 24, 24, 14);
    ctx.fillRect(24, 16, 16, 10);
    ctx.fillRect(29, 10, 6, 8);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(22, 26, 20, 12);
    ctx.fillRect(26, 18, 12, 10);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(25, 29, 14, 9);
    ctx.fillRect(28, 22, 8, 8);
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(29, 31, 6, 6);

    const url = canvas.toDataURL();
    deps.cachedBlockIconUrls.set(blockId, url);
    return url;
  }

  // Handcrafted Barraca (Medieval Canvas Tent) icon (64x64)
  if (blockId === BlockType.CAMPING_TENT || blockId === 1754) {
    ctx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(32, 53, 24, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tent A-frame sloped canvas sides
    ctx.fillStyle = '#d6c3a3';
    ctx.beginPath();
    ctx.moveTo(32, 14);
    ctx.lineTo(8, 52);
    ctx.lineTo(56, 52);
    ctx.closePath();
    ctx.fill();

    // Right shaded side & dark tent interior opening
    ctx.fillStyle = '#b49e7b';
    ctx.beginPath();
    ctx.moveTo(32, 14);
    ctx.lineTo(42, 52);
    ctx.lineTo(56, 52);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#291e17';
    ctx.beginPath();
    ctx.moveTo(32, 20);
    ctx.lineTo(20, 52);
    ctx.lineTo(44, 52);
    ctx.closePath();
    ctx.fill();

    // Repair fabric patches on left slope
    ctx.fillStyle = '#8b6343';
    ctx.fillRect(18, 34, 7, 7);
    ctx.fillRect(13, 43, 6, 5);

    // Wooden vertical post + crossed X ridge poles + hemp rope knot
    ctx.strokeStyle = '#6b3e1b';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(26, 8);
    ctx.lineTo(38, 22);
    ctx.moveTo(38, 8);
    ctx.lineTo(26, 22);
    ctx.moveTo(32, 14);
    ctx.lineTo(32, 52);
    ctx.stroke();

    ctx.fillStyle = '#c4a676';
    ctx.fillRect(29, 12, 6, 5);

    const url = canvas.toDataURL();
    deps.cachedBlockIconUrls.set(blockId, url);
    return url;
  }

  // Handcrafted Invocar NPC (Medieval Humanoid Summon Crest) icon (64x64)
  if (blockId === BlockType.SPAWN_NPC || blockId === 1755) {
    ctx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
    const s = TILE_SIZE / 32;
    const fr = (x: number, y: number, w: number, h: number) => ctx.fillRect(x * s, y * s, w * s, h * s);

    // Warm golden aura glow
    const glow = ctx.createRadialGradient(16 * s, 16 * s, 2 * s, 16 * s, 16 * s, 15 * s);
    glow.addColorStop(0, 'rgba(251, 191, 36, 0.55)');
    glow.addColorStop(0.65, 'rgba(59, 130, 246, 0.25)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

    // Parchment / Crest backing
    ctx.fillStyle = '#451a03';
    fr(5, 4, 22, 24);
    ctx.fillStyle = '#f59e0b';
    fr(6, 5, 20, 22);
    ctx.fillStyle = '#1e293b';
    fr(7, 6, 18, 20);

    // Stylized Medieval NPC Figure Silhouette inside crest
    // Hair
    ctx.fillStyle = '#5c3822';
    fr(12, 8, 8, 3);
    fr(11, 9, 1, 3);
    fr(20, 9, 1, 3);
    // Face
    ctx.fillStyle = '#f0c097';
    fr(12, 11, 8, 5);
    // Eyes
    ctx.fillStyle = '#1e293b';
    fr(13, 13, 2, 1);
    fr(17, 13, 2, 1);
    // Tunic & Gold Trim
    ctx.fillStyle = '#1e3a8a';
    fr(10, 16, 12, 8);
    ctx.fillStyle = '#facc15';
    fr(15, 16, 2, 8);
    fr(10, 20, 12, 1);
    // Arms
    ctx.fillStyle = '#2563eb';
    fr(8, 16, 2, 6);
    fr(22, 16, 2, 6);
    ctx.fillStyle = '#f0c097';
    fr(8, 22, 2, 2);
    fr(22, 22, 2, 2);

    // Plus spark badge on top-right
    ctx.fillStyle = '#fde047';
    fr(23, 5, 4, 2);
    fr(24, 4, 2, 4);

    const url = canvas.toDataURL();
    deps.cachedBlockIconUrls.set(blockId, url);
    return url;
  }

  const def = BLOCK_DEFS[blockId];
  const tileIdx = def ? (def.tileSide || def.tileTop) : 3;

  // Check if a custom texture exists
  if (deps.customTileDataUrls.has(tileIdx)) {
    const customUrl = deps.customTileDataUrls.get(tileIdx)!;
    deps.cachedBlockIconUrls.set(blockId, customUrl);
    return customUrl;
  }

  // Check if we already generated an icon for this tileIdx
  const existingTileUrl = deps.cachedTileIconUrls.get(tileIdx);
  if (existingTileUrl !== undefined) {
    deps.cachedBlockIconUrls.set(blockId, existingTileUrl);
    return existingTileUrl;
  }

  // Fast path: copy the 32x32 region directly from deps.getCachedAtlasCanvas() instead of re-running procedural noise painters!
  if (deps.getCachedAtlasCanvas()) {
    const col = tileIdx % ATLAS_COLS;
    const row = Math.floor(tileIdx / ATLAS_COLS);
    ctx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
    ctx.drawImage(
      deps.getCachedAtlasCanvas(),
      col * TILE_SIZE,
      row * TILE_SIZE,
      TILE_SIZE,
      TILE_SIZE,
      0,
      0,
      TILE_SIZE,
      TILE_SIZE
    );
    const url = canvas.toDataURL();
    deps.cachedTileIconUrls.set(tileIdx, url);
    deps.cachedBlockIconUrls.set(blockId, url);
    return url;
  }

  const painter = TILE_PAINTERS[tileIdx];

  if (painter) {
    const imgData = ctx.createImageData(TILE_SIZE, TILE_SIZE);
    deps.paintTileToSlot(tileIdx, painter, deps.getCurrentAtlasResolution(), imgData.data, 0, 0, TILE_SIZE);
    ctx.putImageData(imgData, 0, 0);
  }

  const url = canvas.toDataURL();
  deps.cachedTileIconUrls.set(tileIdx, url);
  deps.cachedBlockIconUrls.set(blockId, url);
  return url;
}
