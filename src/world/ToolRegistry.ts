import type { BlockDef } from './BlockRegistry';

export type ToolType = 'sword' | 'pickaxe' | 'shovel' | 'axe';
export type DedicatedToolSlot = ToolType | 'bow';
export type ToolTier = 'wood' | 'stone' | 'iron' | 'gold' | 'diamond' | 'storm';

export interface ToolDef {
  id: number;
  identifier: string;
  type: ToolType;
  tier: ToolTier;
  name: string;
  tierLabel: string;
  typeLabel: string;
  description: string;
  attackDamageBonus: number;
  miningSpeed: number;
  durability: number;
  primaryColor: string;
  accentColor: string;
  handleColor: string;
  glowColor?: string;
  blockDef: BlockDef;
}

export interface EquippedToolsState {
  sword: number;
  pickaxe: number;
  shovel: number;
  axe: number;
  bow?: number;
}

export interface EquippedHolstersState {
  sword: number;
  pickaxe: number;
  shovel: number;
  axe: number;
}

export interface HolsterDef {
  id: number;
  identifier: string;
  slot: ToolType;
  name: string;
  slotLabel: string;
  mountLocationLabel: string;
  description: string;
  primaryColor: string;
  accentColor: string;
  metalColor: string;
  blockDef: BlockDef;
}

export const TIER_CONFIG: Record<
  ToolTier,
  {
    tierLabel: string;
    speed: number;
    damage: number;
    durability: number;
    primaryColor: string;
    accentColor: string;
    handleColor: string;
    glowColor?: string;
  }
> = {
  wood: {
    tierLabel: 'Madeira',
    speed: 2.0,
    damage: 2,
    durability: 60,
    primaryColor: '#854d0e',
    accentColor: '#a16207',
    handleColor: '#543820',
  },
  stone: {
    tierLabel: 'Pedra',
    speed: 3.5,
    damage: 3,
    durability: 132,
    primaryColor: '#78716c',
    accentColor: '#a8a29e',
    handleColor: '#5c3e21',
  },
  iron: {
    tierLabel: 'Ferro',
    speed: 5.5,
    damage: 5,
    durability: 251,
    primaryColor: '#e2e8f0',
    accentColor: '#f8fafc',
    handleColor: '#543820',
  },
  gold: {
    tierLabel: 'Ouro',
    speed: 9.0,
    damage: 4,
    durability: 44,
    primaryColor: '#eab308',
    accentColor: '#fef08a',
    handleColor: '#543820',
    glowColor: '#facc15',
  },
  diamond: {
    tierLabel: 'Diamante',
    speed: 8.0,
    damage: 7,
    durability: 1562,
    primaryColor: '#06b6d4',
    accentColor: '#67e8f9',
    handleColor: '#3b2512',
    glowColor: '#22d3ee',
  },
  storm: {
    tierLabel: 'Tempestade',
    speed: 12.0,
    damage: 10,
    durability: 3120,
    primaryColor: '#a855f7',
    accentColor: '#e9d5ff',
    handleColor: '#1e1b4b',
    glowColor: '#c084fc',
  },
};

export const TOOL_TYPES: ToolType[] = ['sword', 'pickaxe', 'shovel', 'axe'];
export const TOOL_TIERS: ToolTier[] = ['wood', 'stone', 'iron', 'gold', 'diamond', 'storm'];

const TYPE_NAMES: Record<ToolType, { typeLabel: string; baseDesc: string; icon: string }> = {
  sword: {
    typeLabel: 'Espada',
    baseDesc: 'Arma de combate corpo a corpo de alta velocidade com bônus de dano de corte.',
    icon: '🗡️',
  },
  pickaxe: {
    typeLabel: 'Picareta',
    baseDesc: 'Ferramenta essencial para minerar pedras, minérios, rochas e alvenaria rapidamente.',
    icon: '⛏️',
  },
  shovel: {
    typeLabel: 'Pá',
    baseDesc: 'Ferramenta de escavação ideal para terra, areia, cascalho, argila e neve.',
    icon: '🌾',
  },
  axe: {
    typeLabel: 'Machado',
    baseDesc: 'Ferramenta para cortar troncos, madeira, tábuas e mobílias com agilidade.',
    icon: '🪓',
  },
};

export const TOOLS_BY_ID: Record<number, ToolDef> = {};
export const TOOLS_BY_IDENTIFIER: Record<string, ToolDef> = {};
export const TOOLS_LIST: ToolDef[] = [];

// Base starting ID for dedicated tools (clean range 3001..3024)
let toolIdCounter = 3001;

for (const type of TOOL_TYPES) {
  for (const tier of TOOL_TIERS) {
    const tierCfg = TIER_CONFIG[tier];
    const typeMeta = TYPE_NAMES[type];
    const id = toolIdCounter++;
    const identifier = `sc:${tier}_${type}`;
    const name = `${typeMeta.typeLabel} de ${tierCfg.tierLabel}`;
    const description = `${typeMeta.baseDesc} Material: ${tierCfg.tierLabel}. Velocidade de mineração: ${tierCfg.speed}x. Dano extra: +${tierCfg.damage}. Durabilidade: ${tierCfg.durability}.`;

    const blockDef: BlockDef = {
      id,
      identifier,
      name,
      category: 'Utility',
      tileTop: 0,
      tileBottom: 0,
      tileSide: 0,
      isSolidCollision: false,
      transparent: true,
      renderType: 'CUSTOM_MODEL',
    };

    const toolDef: ToolDef = {
      id,
      identifier,
      type,
      tier,
      name,
      tierLabel: tierCfg.tierLabel,
      typeLabel: typeMeta.typeLabel,
      description,
      attackDamageBonus: tierCfg.damage,
      miningSpeed: tierCfg.speed,
      durability: tierCfg.durability,
      primaryColor: tierCfg.primaryColor,
      accentColor: tierCfg.accentColor,
      handleColor: tierCfg.handleColor,
      glowColor: tierCfg.glowColor,
      blockDef,
    };

    TOOLS_BY_ID[id] = toolDef;
    TOOLS_BY_IDENTIFIER[identifier] = toolDef;
    TOOLS_LIST.push(toolDef);
  }
}

/**
 * Checks if a block ID is one of the 24 registered tool items.
 */
export function isToolItem(id: number): boolean {
  return id >= 3001 && id <= 3024 && Boolean(TOOLS_BY_ID[id]);
}

/**
 * Retrieves tool definition by numeric ID.
 */
export function getToolDef(id: number): ToolDef | null {
  return TOOLS_BY_ID[id] || null;
}

/**
 * Retrieves tool definition by identifier string.
 */
export function getToolDefByIdentifier(identifier: string): ToolDef | null {
  const clean = identifier.toLowerCase().trim();
  if (TOOLS_BY_IDENTIFIER[clean]) return TOOLS_BY_IDENTIFIER[clean];
  if (!clean.startsWith('sc:') && TOOLS_BY_IDENTIFIER[`sc:${clean}`]) {
    return TOOLS_BY_IDENTIFIER[`sc:${clean}`];
  }
  return null;
}

// ============================================================================
// DEDICATED TOOL HOLSTERS & SUPPORTS (IDs 3025..3028)
// ============================================================================
export const HOLSTERS_BY_ID: Record<number, HolsterDef> = {};
export const HOLSTERS_BY_IDENTIFIER: Record<string, HolsterDef> = {};
export const HOLSTERS_LIST: HolsterDef[] = [];

const HOLSTER_SPECS: Array<{
  id: number;
  identifier: string;
  slot: ToolType;
  name: string;
  slotLabel: string;
  mountLocationLabel: string;
  description: string;
  primaryColor: string;
  accentColor: string;
  metalColor: string;
}> = [
  {
    id: 3025,
    identifier: 'sc:holster_sword',
    slot: 'sword',
    name: 'Bainha de Espada',
    slotLabel: 'Suporte de Espada',
    mountLocationLabel: 'Cintura Esquerda',
    description:
      'Bainha de couro reforçado com biqueira dourada para portar e sacar espadas na cintura esquerda.',
    primaryColor: '#4a2c15',
    accentColor: '#7c4a21',
    metalColor: '#d97706',
  },
  {
    id: 3026,
    identifier: 'sc:holster_pickaxe',
    slot: 'pickaxe',
    name: 'Suporte de Picareta',
    slotLabel: 'Suporte de Picareta',
    mountLocationLabel: 'Cintura Direita',
    description:
      'Coldre lateral de couro e argola de aço forjado para prender picaretas no cinto direito.',
    primaryColor: '#452813',
    accentColor: '#6f4120',
    metalColor: '#94a3b8',
  },
  {
    id: 3027,
    identifier: 'sc:holster_shovel',
    slot: 'shovel',
    name: 'Suporte de Pá',
    slotLabel: 'Suporte de Pá',
    mountLocationLabel: 'Costas (Direita)',
    description:
      'Talabarte diagonal de couro com alça traseira para carregar pás com firmeza nas costas.',
    primaryColor: '#452813',
    accentColor: '#734521',
    metalColor: '#b45309',
  },
  {
    id: 3028,
    identifier: 'sc:holster_axe',
    slot: 'axe',
    name: 'Suporte de Machado',
    slotLabel: 'Suporte de Machado',
    mountLocationLabel: 'Costas (Esquerda)',
    description:
      'Alça cruzada de couro espesso e gancho metálico para fixar machados de guerra nas costas.',
    primaryColor: '#3f2310',
    accentColor: '#6b3e1d',
    metalColor: '#64748b',
  },
];

for (const spec of HOLSTER_SPECS) {
  const blockDef: BlockDef = {
    id: spec.id,
    identifier: spec.identifier,
    name: spec.name,
    category: 'Utility',
    tileTop: 0,
    tileBottom: 0,
    tileSide: 0,
    isSolidCollision: false,
    transparent: true,
    renderType: 'CUSTOM_MODEL',
  };
  const holsterDef: HolsterDef = {
    ...spec,
    blockDef,
  };
  HOLSTERS_BY_ID[spec.id] = holsterDef;
  HOLSTERS_BY_IDENTIFIER[spec.identifier] = holsterDef;
  HOLSTERS_LIST.push(holsterDef);
}

export function isHolsterItem(id: number): boolean {
  return id >= 3025 && id <= 3028 && Boolean(HOLSTERS_BY_ID[id]);
}

export function getHolsterDef(id: number): HolsterDef | null {
  return HOLSTERS_BY_ID[id] || null;
}

export function getHolsterDefByIdentifier(identifier: string): HolsterDef | null {
  const clean = identifier.toLowerCase().trim();
  if (HOLSTERS_BY_IDENTIFIER[clean]) return HOLSTERS_BY_IDENTIFIER[clean];
  if (!clean.startsWith('sc:') && HOLSTERS_BY_IDENTIFIER[`sc:${clean}`]) {
    return HOLSTERS_BY_IDENTIFIER[`sc:${clean}`];
  }
  return null;
}

/**
 * Checks if a tool type is effective against a specific block ID.
 */
export function isToolAppropriateForBlock(toolType: ToolType, blockId: number, blockIdentifier?: string): boolean {
  if (blockId <= 0) return false;
  const idStr = (blockIdentifier || '').toLowerCase();

  switch (toolType) {
    case 'pickaxe':
      // Stone, Cobblestone, Deepslate, Granite, Diorite, Andesite, Tuff, Basalt, Sandstone, Ores, Bricks, Hellstone
      return (
        blockId === 3 || // Stone
        (blockId >= 18 && blockId <= 24) || // Granite..Sandstone
        (blockId >= 87 && blockId <= 101) || // Basalt..Obsidian
        blockId >= 1550 || // Precious ores & deepslate
        idStr.includes('stone') ||
        idStr.includes('cobble') ||
        idStr.includes('deepslate') ||
        idStr.includes('ore') ||
        idStr.includes('brick') ||
        idStr.includes('basalt') ||
        idStr.includes('granite') ||
        idStr.includes('diorite') ||
        idStr.includes('andesite') ||
        idStr.includes('hellstone') ||
        idStr.includes('iron') ||
        idStr.includes('gold') ||
        idStr.includes('diamond') ||
        idStr.includes('tuff')
      );

    case 'shovel':
      // Dirt, Grass, Sand, Gravel, Mud, Clay, Snow, Snow Block
      return (
        blockId === 1 || // Grass
        blockId === 2 || // Dirt
        (blockId >= 9 && blockId <= 14) || // Coarse dirt..Mud
        (blockId >= 16 && blockId <= 17) || // Snow
        (blockId >= 43 && blockId <= 86) || // Soils & ground covers
        idStr.includes('dirt') ||
        idStr.includes('grass') ||
        idStr.includes('sand') ||
        idStr.includes('gravel') ||
        idStr.includes('clay') ||
        idStr.includes('mud') ||
        idStr.includes('soil') ||
        idStr.includes('snow') ||
        idStr.includes('peat')
      );

    case 'axe':
      // Logs, Planks, Wood variants, Furniture, Fences, Leaves
      return (
        (blockId >= 26 && blockId <= 35) || // Logs & Leaves
        (blockId >= 1800 && blockId <= 2200) || // Furniture & Wood variants
        idStr.includes('log') ||
        idStr.includes('wood') ||
        idStr.includes('plank') ||
        idStr.includes('furniture') ||
        idStr.includes('fence') ||
        idStr.includes('gate') ||
        idStr.includes('door') ||
        idStr.includes('chair') ||
        idStr.includes('table') ||
        idStr.includes('wardrobe') ||
        idStr.includes('chest') ||
        idStr.includes('bed') ||
        idStr.includes('bark')
      );

    case 'sword':
      // Web, Bamboo, Leaves
      return (
        idStr.includes('web') ||
        idStr.includes('leaf') ||
        idStr.includes('leaves') ||
        idStr.includes('bamboo')
      );
  }
}

/**
 * Calculates effective mining speed against a target block, checking the active held item
 * and equipped dedicated tool slots.
 */
export function getEffectiveMiningSpeed(
  blockId: number,
  blockIdentifier: string,
  heldBlockId: number,
  equippedTools: EquippedToolsState
): { speed: number; usedTool: ToolDef | null } {
  // 1. Direct held tool takes first priority
  const heldTool = isToolItem(heldBlockId) ? getToolDef(heldBlockId) : null;
  if (heldTool) {
    const isEffective = isToolAppropriateForBlock(heldTool.type, blockId, blockIdentifier);
    return {
      speed: isEffective ? heldTool.miningSpeed : Math.max(1.0, heldTool.miningSpeed * 0.35),
      usedTool: heldTool,
    };
  }

  // 2. Check dedicated tool slots
  let matchingSlotId = 0;
  if (isToolAppropriateForBlock('pickaxe', blockId, blockIdentifier)) {
    matchingSlotId = equippedTools.pickaxe;
  } else if (isToolAppropriateForBlock('shovel', blockId, blockIdentifier)) {
    matchingSlotId = equippedTools.shovel;
  } else if (isToolAppropriateForBlock('axe', blockId, blockIdentifier)) {
    matchingSlotId = equippedTools.axe;
  } else if (isToolAppropriateForBlock('sword', blockId, blockIdentifier)) {
    matchingSlotId = equippedTools.sword;
  }

  if (matchingSlotId > 0 && isToolItem(matchingSlotId)) {
    const dedicatedTool = getToolDef(matchingSlotId);
    if (dedicatedTool) {
      return { speed: dedicatedTool.miningSpeed, usedTool: dedicatedTool };
    }
  }

  return { speed: 1.0, usedTool: null };
}

/**
 * Calculates effective attack damage against mobs/animals, taking the best sword equipped.
 */
export function getEffectiveAttackDamage(
  heldBlockId: number,
  _equippedTools?: EquippedToolsState
): { damage: number; usedSword: ToolDef | null } {
  const baseDamage = 2; // Unarmed punch damage (max 2 HP)

  const heldTool = isToolItem(heldBlockId) ? getToolDef(heldBlockId) : null;
  if (heldTool) {
    return {
      damage: 2 + heldTool.attackDamageBonus,
      usedSword: heldTool,
    };
  }

  return { damage: baseDamage, usedSword: null };
}

/**
 * Renders a crisp 64x64 pixel-art icon for a tool item on a 2D canvas.
 */
export function drawToolIconToCanvas(
  ctx: CanvasRenderingContext2D,
  tool: ToolDef,
  size = 64
): void {
  ctx.save();
  ctx.clearRect(0, 0, size, size);

  const { type, primaryColor, accentColor, handleColor, glowColor } = tool;

  // Subtle ground drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(size * 0.5, size * 0.88, size * 0.32, size * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();

  // Glow halo for Gold / Diamond / Storm
  if (glowColor) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 10;
  }

  const s = size / 64;

  if (type === 'sword') {
    // Diagonal sword oriented 45 degrees
    ctx.save();
    ctx.translate(size * 0.5, size * 0.5);
    ctx.rotate(-Math.PI * 0.25);

    // Blade core
    ctx.fillStyle = primaryColor;
    ctx.fillRect(-3 * s, -26 * s, 6 * s, 34 * s);

    // Blade sharp tip
    ctx.beginPath();
    ctx.moveTo(-3 * s, -26 * s);
    ctx.lineTo(0, -32 * s);
    ctx.lineTo(3 * s, -26 * s);
    ctx.closePath();
    ctx.fill();

    // Blade highlight ridge
    ctx.fillStyle = accentColor;
    ctx.fillRect(-1 * s, -28 * s, 2 * s, 36 * s);

    // Crossguard
    ctx.fillStyle = '#475569';
    ctx.fillRect(-11 * s, 8 * s, 22 * s, 4 * s);
    ctx.fillStyle = accentColor;
    ctx.fillRect(-9 * s, 9 * s, 4 * s, 2 * s);
    ctx.fillRect(5 * s, 9 * s, 4 * s, 2 * s);

    // Grip Handle
    ctx.fillStyle = handleColor;
    ctx.fillRect(-2 * s, 12 * s, 4 * s, 11 * s);

    // Pommel
    ctx.fillStyle = '#475569';
    ctx.fillRect(-4 * s, 23 * s, 8 * s, 4 * s);
    ctx.fillStyle = accentColor;
    ctx.fillRect(-2 * s, 24 * s, 4 * s, 2 * s);

    ctx.restore();
  } else if (type === 'pickaxe') {
    // Pickaxe angled 45 degrees
    ctx.save();
    ctx.translate(size * 0.5, size * 0.5);
    ctx.rotate(-Math.PI * 0.25);

    // Handle shaft
    ctx.fillStyle = handleColor;
    ctx.fillRect(-2 * s, -14 * s, 4 * s, 40 * s);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(0, -14 * s, 2 * s, 40 * s);

    // Curved arched pick head
    ctx.fillStyle = primaryColor;
    // Left pick arm
    ctx.beginPath();
    ctx.moveTo(-18 * s, -8 * s);
    ctx.lineTo(-24 * s, -14 * s);
    ctx.lineTo(-2 * s, -24 * s);
    ctx.lineTo(0, -18 * s);
    ctx.closePath();
    ctx.fill();

    // Right pick arm
    ctx.beginPath();
    ctx.moveTo(18 * s, -8 * s);
    ctx.lineTo(24 * s, -14 * s);
    ctx.lineTo(2 * s, -24 * s);
    ctx.lineTo(0, -18 * s);
    ctx.closePath();
    ctx.fill();

    // Pick tips & highlight
    ctx.fillStyle = accentColor;
    ctx.fillRect(-24 * s, -14 * s, 4 * s, 3 * s);
    ctx.fillRect(20 * s, -14 * s, 4 * s, 3 * s);

    // Central head collar
    ctx.fillStyle = '#334155';
    ctx.fillRect(-4 * s, -22 * s, 8 * s, 8 * s);

    ctx.restore();
  } else if (type === 'axe') {
    // Battle/chopping Axe angled 45 degrees
    ctx.save();
    ctx.translate(size * 0.5, size * 0.5);
    ctx.rotate(-Math.PI * 0.25);

    // Handle shaft
    ctx.fillStyle = handleColor;
    ctx.fillRect(-2.5 * s, -16 * s, 5 * s, 42 * s);

    // Axe head (crescent cutting bit on left)
    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.moveTo(3 * s, -24 * s);
    ctx.lineTo(-14 * s, -28 * s);
    ctx.lineTo(-24 * s, -18 * s);
    ctx.lineTo(-20 * s, -4 * s);
    ctx.lineTo(-2 * s, -10 * s);
    ctx.closePath();
    ctx.fill();

    // Cutting bit blade edge
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(-14 * s, -28 * s);
    ctx.lineTo(-24 * s, -18 * s);
    ctx.lineTo(-20 * s, -4 * s);
    ctx.lineTo(-17 * s, -8 * s);
    ctx.lineTo(-20 * s, -18 * s);
    ctx.closePath();
    ctx.fill();

    // Axe socket & rear poll
    ctx.fillStyle = '#334155';
    ctx.fillRect(-3 * s, -22 * s, 6 * s, 12 * s);
    ctx.fillRect(3 * s, -20 * s, 5 * s, 8 * s);

    ctx.restore();
  } else if (type === 'shovel') {
    // Spade Shovel angled 45 degrees
    ctx.save();
    ctx.translate(size * 0.5, size * 0.5);
    ctx.rotate(-Math.PI * 0.25);

    // Shaft
    ctx.fillStyle = handleColor;
    ctx.fillRect(-2 * s, -10 * s, 4 * s, 32 * s);

    // D-Handle Grip at base
    ctx.fillStyle = '#334155';
    ctx.fillRect(-5 * s, 22 * s, 10 * s, 4 * s);
    ctx.fillRect(-5 * s, 18 * s, 3 * s, 4 * s);
    ctx.fillRect(2 * s, 18 * s, 3 * s, 4 * s);
    ctx.fillStyle = handleColor;
    ctx.fillRect(-2 * s, 18 * s, 4 * s, 4 * s);

    // Metal Spade Scoop
    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.moveTo(-10 * s, -14 * s);
    ctx.lineTo(10 * s, -14 * s);
    ctx.lineTo(8 * s, -26 * s);
    ctx.lineTo(0, -31 * s);
    ctx.lineTo(-8 * s, -26 * s);
    ctx.closePath();
    ctx.fill();

    // Spine & Cutting Edge Highlight
    ctx.fillStyle = accentColor;
    ctx.fillRect(-1.5 * s, -29 * s, 3 * s, 15 * s);
    ctx.beginPath();
    ctx.moveTo(8 * s, -26 * s);
    ctx.lineTo(0, -31 * s);
    ctx.lineTo(-8 * s, -26 * s);
    ctx.lineTo(-6 * s, -24 * s);
    ctx.lineTo(0, -28 * s);
    ctx.lineTo(6 * s, -24 * s);
    ctx.closePath();
    ctx.fill();

    // Socket sleeve
    ctx.fillStyle = '#334155';
    ctx.fillRect(-3.5 * s, -14 * s, 7 * s, 5 * s);

    ctx.restore();
  }

  ctx.restore();
}

/**
 * Renders a crisp 64x64 pixel-art icon for a holster/support item on a 2D canvas.
 */
export function drawHolsterIconToCanvas(
  ctx: CanvasRenderingContext2D,
  holster: HolsterDef,
  size = 64
): void {
  ctx.save();
  ctx.clearRect(0, 0, size, size);

  const s = size / 64;
  const { slot, primaryColor, accentColor, metalColor } = holster;

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
  ctx.beginPath();
  ctx.ellipse(size * 0.5, size * 0.88, size * 0.30, size * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();

  if (slot === 'sword') {
    // Diagonal scabbard with brass throat & chape + hip belt loop
    ctx.save();
    ctx.translate(size * 0.5, size * 0.5);
    ctx.rotate(-Math.PI * 0.23);

    // Belt loop strap
    ctx.fillStyle = accentColor;
    ctx.fillRect(-10 * s, -16 * s, 20 * s, 5 * s);
    ctx.fillStyle = metalColor;
    ctx.fillRect(-3 * s, -17 * s, 6 * s, 7 * s);

    // Scabbard body
    ctx.fillStyle = primaryColor;
    ctx.fillRect(-4.5 * s, -20 * s, 9 * s, 42 * s);
    ctx.fillStyle = accentColor;
    ctx.fillRect(-1.5 * s, -18 * s, 3 * s, 36 * s);

    // Throat collar
    ctx.fillStyle = metalColor;
    ctx.fillRect(-6 * s, -22 * s, 12 * s, 5 * s);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(-4 * s, -21 * s, 8 * s, 2 * s);

    // Chape tip
    ctx.fillStyle = metalColor;
    ctx.beginPath();
    ctx.moveTo(-4.5 * s, 21 * s);
    ctx.lineTo(4.5 * s, 21 * s);
    ctx.lineTo(0, 29 * s);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  } else if (slot === 'pickaxe') {
    // Leather hip belt frog + forged steel D-ring
    ctx.fillStyle = primaryColor;
    ctx.fillRect(14 * s, 12 * s, 36 * s, 10 * s);
    ctx.fillStyle = accentColor;
    ctx.fillRect(16 * s, 14 * s, 32 * s, 6 * s);
    // Belt buckle
    ctx.fillStyle = metalColor;
    ctx.fillRect(26 * s, 11 * s, 12 * s, 12 * s);
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(29 * s, 14 * s, 6 * s, 6 * s);

    // Hanging frog tab
    ctx.fillStyle = primaryColor;
    ctx.fillRect(23 * s, 22 * s, 18 * s, 15 * s);
    ctx.fillStyle = accentColor;
    ctx.fillRect(25 * s, 24 * s, 14 * s, 11 * s);

    // Forged steel tool ring
    ctx.strokeStyle = metalColor;
    ctx.lineWidth = 4.5 * s;
    ctx.beginPath();
    ctx.arc(32 * s, 42 * s, 11 * s, 0, Math.PI * 2);
    ctx.stroke();

    // Rivets
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(26 * s, 25 * s, 2.5 * s, 2.5 * s);
    ctx.fillRect(35.5 * s, 25 * s, 2.5 * s, 2.5 * s);
  } else if (slot === 'axe') {
    // Cross-back leather baldric strap + heavy iron cradle ring
    ctx.save();
    ctx.translate(size * 0.5, size * 0.5);
    ctx.rotate(Math.PI * 0.24);
    ctx.fillStyle = primaryColor;
    ctx.fillRect(-5 * s, -28 * s, 10 * s, 56 * s);
    ctx.fillStyle = accentColor;
    ctx.fillRect(-2 * s, -26 * s, 4 * s, 52 * s);
    ctx.restore();

    // Central steel cradle & clamp
    ctx.fillStyle = '#334155';
    ctx.fillRect(22 * s, 23 * s, 20 * s, 18 * s);
    ctx.strokeStyle = metalColor;
    ctx.lineWidth = 4 * s;
    ctx.strokeRect(24 * s, 25 * s, 16 * s, 14 * s);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(30 * s, 30 * s, 4 * s, 4 * s);
  } else {
    // Shovel diagonal baldric strap + bottom cup cradle
    ctx.save();
    ctx.translate(size * 0.5, size * 0.5);
    ctx.rotate(-Math.PI * 0.24);
    ctx.fillStyle = primaryColor;
    ctx.fillRect(-5 * s, -28 * s, 10 * s, 56 * s);
    ctx.fillStyle = accentColor;
    ctx.fillRect(-2 * s, -26 * s, 4 * s, 52 * s);
    ctx.restore();

    // Lower leather pocket & brass keeper
    ctx.fillStyle = primaryColor;
    ctx.fillRect(22 * s, 32 * s, 20 * s, 16 * s);
    ctx.fillStyle = metalColor;
    ctx.fillRect(20 * s, 31 * s, 24 * s, 4 * s);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(30 * s, 37 * s, 4 * s, 5 * s);
  }

  ctx.restore();
}

