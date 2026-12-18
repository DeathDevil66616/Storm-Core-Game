import type { BlockDef } from './BlockRegistry';
import type { EquippedArmorState } from './ArmorRegistry';

export const BOW_ITEM_ID = 3055;
export const ARROW_ITEM_ID = 3056;
export const QUIVER_ITEM_ID = 3057;

export const BOW_BLOCK_DEF: BlockDef = {
  id: BOW_ITEM_ID,
  identifier: 'sc:bow',
  name: 'Arco Recurvo de Caçador',
  category: 'Utility',
  tileTop: 0,
  tileBottom: 0,
  tileSide: 0,
  isSolidCollision: false,
  transparent: true,
  renderType: 'CUSTOM_MODEL',
};

export const ARROW_BLOCK_DEF: BlockDef = {
  id: ARROW_ITEM_ID,
  identifier: 'sc:arrow',
  name: 'Flecha de Caça',
  category: 'Utility',
  tileTop: 0,
  tileBottom: 0,
  tileSide: 0,
  isSolidCollision: false,
  transparent: true,
  renderType: 'CUSTOM_MODEL',
};

export const QUIVER_BLOCK_DEF: BlockDef = {
  id: QUIVER_ITEM_ID,
  identifier: 'sc:quiver',
  name: 'Aljava de Couro',
  category: 'Utility',
  tileTop: 0,
  tileBottom: 0,
  tileSide: 0,
  isSolidCollision: false,
  transparent: true,
  renderType: 'CUSTOM_MODEL',
};

export function isBowItem(idOrIdentifier: number | string | undefined | null): boolean {
  if (!idOrIdentifier) return false;
  if (typeof idOrIdentifier === 'number') {
    return idOrIdentifier === BOW_ITEM_ID;
  }
  const key = idOrIdentifier.toLowerCase().trim();
  return key === 'sc:bow' || key === 'bow' || key === 'arco';
}

export function isArrowItem(idOrIdentifier: number | string | undefined | null): boolean {
  if (!idOrIdentifier) return false;
  if (typeof idOrIdentifier === 'number') {
    return idOrIdentifier === ARROW_ITEM_ID;
  }
  const key = idOrIdentifier.toLowerCase().trim();
  return key === 'sc:arrow' || key === 'arrow' || key === 'flecha';
}

export function isQuiverItem(idOrIdentifier: number | string | undefined | null): boolean {
  if (!idOrIdentifier) return false;
  if (typeof idOrIdentifier === 'number') {
    return idOrIdentifier === QUIVER_ITEM_ID;
  }
  const key = idOrIdentifier.toLowerCase().trim();
  return key === 'sc:quiver' || key === 'quiver' || key === 'aljava';
}

export function isArcheryItem(idOrIdentifier: number | string | undefined | null): boolean {
  return (
    isBowItem(idOrIdentifier) ||
    isArrowItem(idOrIdentifier) ||
    isQuiverItem(idOrIdentifier)
  );
}

export const QUIVER_MAX_ARROWS = 64;

export function hasQuiverEquipped(equippedArmor?: Partial<EquippedArmorState> | null): boolean {
  return (equippedArmor?.quiver ?? 0) === QUIVER_ITEM_ID;
}

export function getQuiverArrowCount(equippedArmor?: Partial<EquippedArmorState> | null): number {
  if (!hasQuiverEquipped(equippedArmor)) return 0;
  return Math.max(0, Math.min(QUIVER_MAX_ARROWS, Math.floor(equippedArmor?.quiverArrows ?? 0)));
}

/**
 * Quiver speeds up arrow extraction/nocking and draw cadence by 32%.
 */
export function getQuiverDrawSpeedMult(equippedArmor?: Partial<EquippedArmorState> | null): number {
  return hasQuiverEquipped(equippedArmor) ? 1.32 : 1.0;
}

export function countArrowsInStorage(
  hotbarSlots: ReadonlyArray<number>,
  hotbarCounts: ReadonlyArray<number>,
  inventorySlots: ReadonlyArray<number>,
  inventoryCounts: ReadonlyArray<number>
): number {
  let total = 0;
  for (let i = 0; i < hotbarSlots.length; i++) {
    if (hotbarSlots[i] === ARROW_ITEM_ID) {
      total += Math.max(0, hotbarCounts[i] || 0);
    }
  }
  for (let i = 0; i < inventorySlots.length; i++) {
    if (inventorySlots[i] === ARROW_ITEM_ID) {
      total += Math.max(0, inventoryCounts[i] || 0);
    }
  }
  return total;
}

export function drawBowIconToCanvas(ctx: CanvasRenderingContext2D, size = 64): void {
  ctx.save();
  ctx.clearRect(0, 0, size, size);
  const s = size / 64;

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(size * 0.5, size * 0.9, size * 0.28, size * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();

  // Taut bowstring spanning top-right horn nock to bottom-left horn nock
  ctx.strokeStyle = '#e7e5e4';
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath();
  ctx.moveTo(47 * s, 11 * s);
  ctx.lineTo(15 * s, 50 * s);
  ctx.stroke();

  // Recurve bow stave (warm dark walnut outer curve + highlight)
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 6.2 * s;
  ctx.beginPath();
  ctx.moveTo(47 * s, 11 * s);
  ctx.bezierCurveTo(38 * s, 9 * s, 18 * s, 19 * s, 21 * s, 30 * s);
  ctx.bezierCurveTo(22 * s, 40 * s, 11 * s, 43 * s, 15 * s, 50 * s);
  ctx.stroke();

  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 3.8 * s;
  ctx.beginPath();
  ctx.moveTo(47 * s, 11 * s);
  ctx.bezierCurveTo(38 * s, 9 * s, 18 * s, 19 * s, 21 * s, 30 * s);
  ctx.bezierCurveTo(22 * s, 40 * s, 11 * s, 43 * s, 15 * s, 50 * s);
  ctx.stroke();

  // Yew wood inner belly highlight
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  ctx.moveTo(45 * s, 12 * s);
  ctx.bezierCurveTo(36 * s, 11 * s, 20 * s, 20 * s, 22 * s, 30 * s);
  ctx.bezierCurveTo(23 * s, 39 * s, 13 * s, 43 * s, 16 * s, 49 * s);
  ctx.stroke();

  // Leather stitched central riser grip
  ctx.strokeStyle = '#292524';
  ctx.lineWidth = 5.4 * s;
  ctx.beginPath();
  ctx.moveTo(20.5 * s, 26.5 * s);
  ctx.lineTo(22 * s, 34.5 * s);
  ctx.stroke();

  ctx.strokeStyle = '#ca8a04';
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath();
  ctx.moveTo(19.5 * s, 27 * s);
  ctx.lineTo(22.8 * s, 27 * s);
  ctx.moveTo(20.2 * s, 34 * s);
  ctx.lineTo(23.6 * s, 34 * s);
  ctx.stroke();

  // Ivory horn limb tips
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.arc(47.5 * s, 11 * s, 2.3 * s, 0, Math.PI * 2);
  ctx.arc(14.8 * s, 50.2 * s, 2.3 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawArrowIconToCanvas(ctx: CanvasRenderingContext2D, size = 64): void {
  ctx.save();
  ctx.clearRect(0, 0, size, size);
  const s = size / 64;

  // Shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.beginPath();
  ctx.ellipse(size * 0.5, size * 0.89, size * 0.26, size * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();

  // Fletching feathers at bottom-left
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(10 * s, 54 * s);
  ctx.lineTo(13 * s, 42 * s);
  ctx.lineTo(21 * s, 40 * s);
  ctx.lineTo(17 * s, 47 * s);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(10 * s, 54 * s);
  ctx.lineTo(22 * s, 51 * s);
  ctx.lineTo(24 * s, 43 * s);
  ctx.lineTo(17 * s, 47 * s);
  ctx.closePath();
  ctx.fill();

  // Birch wooden shaft
  ctx.strokeStyle = '#78350f';
  ctx.lineCap = 'round';
  ctx.lineWidth = 4.4 * s;
  ctx.beginPath();
  ctx.moveTo(11 * s, 53 * s);
  ctx.lineTo(47 * s, 17 * s);
  ctx.stroke();

  ctx.strokeStyle = '#d6b37c';
  ctx.lineWidth = 2.6 * s;
  ctx.beginPath();
  ctx.moveTo(11.5 * s, 52.5 * s);
  ctx.lineTo(46.5 * s, 17.5 * s);
  ctx.stroke();

  // Gold binding collar
  ctx.fillStyle = '#eab308';
  ctx.beginPath();
  ctx.arc(45 * s, 19 * s, 2.5 * s, 0, Math.PI * 2);
  ctx.fill();

  // Forged steel broadhead tip (top-right)
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.moveTo(55 * s, 9 * s);
  ctx.lineTo(41 * s, 14 * s);
  ctx.lineTo(45 * s, 19 * s);
  ctx.lineTo(50 * s, 23 * s);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(55 * s, 9 * s);
  ctx.lineTo(43 * s, 14.5 * s);
  ctx.lineTo(46 * s, 18 * s);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

export function drawQuiverIconToCanvas(ctx: CanvasRenderingContext2D, size = 64): void {
  ctx.save();
  ctx.clearRect(0, 0, size, size);
  const s = size / 64;

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(size * 0.5, size * 0.89, size * 0.27, size * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(32 * s, 34 * s);
  ctx.rotate(0.42);

  // 3 visible arrows sticking out of top mouth
  const arrowOffsets = [-5.5 * s, 0, 5.5 * s];
  for (let i = 0; i < arrowOffsets.length; i++) {
    const ox = arrowOffsets[i];
    // shaft
    ctx.fillStyle = '#d6b37c';
    ctx.fillRect(ox - 1.2 * s, -26 * s, 2.4 * s, 14 * s);
    // fletching
    ctx.fillStyle = i === 1 ? '#f8fafc' : '#dc2626';
    ctx.fillRect(ox - 3 * s, -27 * s, 6 * s, 6 * s);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(ox - 1.5 * s, -28 * s, 3 * s, 2 * s);
  }

  // Leather quiver body (tapered pouch)
  ctx.fillStyle = '#3f2010';
  ctx.beginPath();
  ctx.moveTo(-10 * s, -14 * s);
  ctx.lineTo(10 * s, -14 * s);
  ctx.lineTo(7 * s, 21 * s);
  ctx.lineTo(-7 * s, 21 * s);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#6d391c';
  ctx.beginPath();
  ctx.moveTo(-8.5 * s, -12 * s);
  ctx.lineTo(8.5 * s, -12 * s);
  ctx.lineTo(5.8 * s, 19 * s);
  ctx.lineTo(-5.8 * s, 19 * s);
  ctx.closePath();
  ctx.fill();

  // Stitched leather highlight
  ctx.fillStyle = '#8b4a26';
  ctx.fillRect(-5 * s, -9 * s, 4 * s, 24 * s);

  // Brass rim & straps
  ctx.fillStyle = '#ca8a04';
  ctx.fillRect(-10.5 * s, -15.5 * s, 21 * s, 4 * s);
  ctx.fillStyle = '#29150b';
  ctx.fillRect(-8 * s, 0 * s, 16 * s, 4 * s);
  ctx.fillStyle = '#eab308';
  ctx.fillRect(-2.2 * s, -0.5 * s, 4.4 * s, 5 * s);
  ctx.fillStyle = '#ca8a04';
  ctx.fillRect(-7 * s, 18 * s, 14 * s, 4 * s);

  ctx.restore();
  ctx.restore();
}
