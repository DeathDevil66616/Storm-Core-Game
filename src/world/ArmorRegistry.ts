import type { BlockDef } from './BlockRegistry';

export type ArmorSlot = 'helmet' | 'chestplate' | 'leggings' | 'boots';
export type ArmorTier = 'leather' | 'chainmail' | 'iron' | 'gold' | 'diamond' | 'storm';

export interface EquippedArmorState {
  helmet: number;
  chestplate: number;
  leggings: number;
  boots: number;
  shield?: number;
  quiver?: number;
  quiverArrows?: number;
}

export interface ArmorDef {
  id: number;
  identifier: string;
  slot: ArmorSlot;
  tier: ArmorTier;
  name: string;
  tierLabel: string;
  slotLabel: string;
  description: string;
  defense: number;
  durability: number;
  warmth: number;
  primaryColor: string;
  accentColor: string;
  trimColor: string;
  glowColor?: string;
  metalness: number;
  roughness: number;
  blockDef: BlockDef;
}

export const WATER_FLASK_ID = 3053;

export const WATER_FLASK_BLOCK_DEF: BlockDef = {
  id: WATER_FLASK_ID,
  identifier: 'sc:water_flask',
  name: 'Cantil de Água',
  category: 'Utility',
  tileTop: 0,
  tileBottom: 0,
  tileSide: 0,
  isSolidCollision: false,
  transparent: true,
  renderType: 'CUSTOM_MODEL',
};

export const SHIELD_ITEM_ID = 3054;

export const ROUND_SHIELD_BLOCK_DEF: BlockDef = {
  id: SHIELD_ITEM_ID,
  identifier: 'sc:round_shield',
  name: 'Escudo Redondo',
  category: 'Utility',
  tileTop: 0,
  tileBottom: 0,
  tileSide: 0,
  isSolidCollision: false,
  transparent: true,
  renderType: 'CUSTOM_MODEL',
};

export function isShieldItem(idOrIdentifier: number | string | undefined | null): boolean {
  if (!idOrIdentifier) return false;
  if (typeof idOrIdentifier === 'number') {
    return idOrIdentifier === SHIELD_ITEM_ID;
  }
  const key = idOrIdentifier.toLowerCase().trim();
  return key === 'sc:round_shield' || key === 'round_shield';
}

export const ARMOR_SLOTS: ArmorSlot[] = ['helmet', 'chestplate', 'leggings', 'boots'];
export const ARMOR_TIERS: ArmorTier[] = [
  'leather',
  'chainmail',
  'iron',
  'gold',
  'diamond',
  'storm',
];

const ARMOR_TIER_META: Record<
  ArmorTier,
  {
    tierLabel: string;
    rank: number;
    durabilityMult: number;
    warmth: number;
    primaryColor: string;
    accentColor: string;
    trimColor: string;
    glowColor?: string;
    metalness: number;
    roughness: number;
    defenseBySlot: Record<ArmorSlot, number>;
  }
> = {
  leather: {
    tierLabel: 'Couro',
    rank: 1,
    durabilityMult: 55,
    warmth: 0.14,
    primaryColor: '#7c4a27',
    accentColor: '#a16236',
    trimColor: '#452714',
    metalness: 0.08,
    roughness: 0.85,
    defenseBySlot: { helmet: 1, chestplate: 3, leggings: 2, boots: 1 },
  },
  chainmail: {
    tierLabel: 'Cota de Malha',
    rank: 2,
    durabilityMult: 110,
    warmth: 0.04,
    primaryColor: '#64748b',
    accentColor: '#94a3b8',
    trimColor: '#334155',
    metalness: 0.72,
    roughness: 0.45,
    defenseBySlot: { helmet: 2, chestplate: 5, leggings: 4, boots: 1 },
  },
  iron: {
    tierLabel: 'Ferro',
    rank: 3,
    durabilityMult: 165,
    warmth: 0.05,
    primaryColor: '#cbd5e1',
    accentColor: '#f8fafc',
    trimColor: '#475569',
    metalness: 0.86,
    roughness: 0.28,
    defenseBySlot: { helmet: 2, chestplate: 6, leggings: 5, boots: 2 },
  },
  gold: {
    tierLabel: 'Ouro',
    rank: 4,
    durabilityMult: 77,
    warmth: 0.06,
    primaryColor: '#eab308',
    accentColor: '#fef08a',
    trimColor: '#92400e',
    glowColor: '#facc15',
    metalness: 0.9,
    roughness: 0.2,
    defenseBySlot: { helmet: 2, chestplate: 5, leggings: 3, boots: 1 },
  },
  diamond: {
    tierLabel: 'Diamante',
    rank: 5,
    durabilityMult: 330,
    warmth: 0.08,
    primaryColor: '#06b6d4',
    accentColor: '#a5f3fc',
    trimColor: '#0e7490',
    glowColor: '#22d3ee',
    metalness: 0.78,
    roughness: 0.18,
    defenseBySlot: { helmet: 3, chestplate: 8, leggings: 6, boots: 3 },
  },
  storm: {
    tierLabel: 'Tempestade',
    rank: 6,
    durabilityMult: 520,
    warmth: 0.12,
    primaryColor: '#7e22ce',
    accentColor: '#e9d5ff',
    trimColor: '#3b0764',
    glowColor: '#c084fc',
    metalness: 0.88,
    roughness: 0.16,
    defenseBySlot: { helmet: 4, chestplate: 9, leggings: 7, boots: 4 },
  },
};

const ARMOR_SLOT_META: Record<
  ArmorSlot,
  {
    slotLabel: string;
    durabilityFactor: number;
    baseDesc: string;
  }
> = {
  helmet: {
    slotLabel: 'Elmo',
    durabilityFactor: 11,
    baseDesc: 'Proteção cranial forjada para absorver impactos e flechas.',
  },
  chestplate: {
    slotLabel: 'Peitoral',
    durabilityFactor: 16,
    baseDesc: 'Couraça torácica reforçada com ombreiras integradas.',
  },
  leggings: {
    slotLabel: 'Calças',
    durabilityFactor: 15,
    baseDesc: 'Proteção articulada para coxas, joelhos e quadris.',
  },
  boots: {
    slotLabel: 'Botas',
    durabilityFactor: 13,
    baseDesc: 'Calçados blindados para marcha segura em terreno hostil.',
  },
};

export const ARMORS_LIST: ArmorDef[] = [];
export const ARMORS_BY_ID: Record<number, ArmorDef> = {};
export const ARMORS_BY_IDENTIFIER: Record<string, ArmorDef> = {};

let nextArmorId = 3029;
for (const tier of ARMOR_TIERS) {
  const tMeta = ARMOR_TIER_META[tier];
  for (const slot of ARMOR_SLOTS) {
    const sMeta = ARMOR_SLOT_META[slot];
    const id = nextArmorId++;
    const identifier = `sc:${tier}_${slot}`;
    const name = `${sMeta.slotLabel} de ${tMeta.tierLabel}`;
    const defense = tMeta.defenseBySlot[slot];
    const durability = Math.round((tMeta.durabilityMult * sMeta.durabilityFactor) / 10);

    const blockDef: BlockDef = {
      id,
      identifier,
      name,
      category: tier === 'storm' ? 'Custom' : 'Utility',
      tileTop: 0,
      tileBottom: 0,
      tileSide: 0,
      isSolidCollision: false,
      transparent: true,
      renderType: 'CUSTOM_MODEL',
    };

    const armorDef: ArmorDef = {
      id,
      identifier,
      slot,
      tier,
      name,
      tierLabel: tMeta.tierLabel,
      slotLabel: sMeta.slotLabel,
      description: `${sMeta.baseDesc} (+${defense} Defesa · Material: ${tMeta.tierLabel})`,
      defense,
      durability,
      warmth: tMeta.warmth,
      primaryColor: tMeta.primaryColor,
      accentColor: tMeta.accentColor,
      trimColor: tMeta.trimColor,
      glowColor: tMeta.glowColor,
      metalness: tMeta.metalness,
      roughness: tMeta.roughness,
      blockDef,
    };

    ARMORS_LIST.push(armorDef);
    ARMORS_BY_ID[id] = armorDef;
    ARMORS_BY_IDENTIFIER[identifier] = armorDef;
  }
}

export function isArmorItem(idOrIdentifier: number | string | undefined | null): boolean {
  if (!idOrIdentifier) return false;
  if (typeof idOrIdentifier === 'number') {
    return ARMORS_BY_ID[idOrIdentifier] !== undefined;
  }
  const key = idOrIdentifier.toLowerCase().trim();
  const scKey = key.startsWith('sc:') ? key : `sc:${key}`;
  return ARMORS_BY_IDENTIFIER[scKey] !== undefined;
}

export function getArmorDef(idOrIdentifier: number | string | undefined | null): ArmorDef | undefined {
  if (!idOrIdentifier) return undefined;
  if (typeof idOrIdentifier === 'number') {
    return ARMORS_BY_ID[idOrIdentifier];
  }
  const key = idOrIdentifier.toLowerCase().trim();
  const scKey = key.startsWith('sc:') ? key : `sc:${key}`;
  return ARMORS_BY_IDENTIFIER[scKey];
}

export function getArmorTierRank(tier: ArmorTier): number {
  return ARMOR_TIER_META[tier]?.rank ?? 0;
}

export function getArmorDefenseStats(equippedArmor?: Partial<EquippedArmorState> | null): {
  totalDefense: number;
  maxDefense: number;
  damageReductionPct: number;
  thermalInsulation: number;
  equippedPieces: number;
} {
  if (!equippedArmor) {
    return {
      totalDefense: 0,
      maxDefense: 24,
      damageReductionPct: 0,
      thermalInsulation: 0,
      equippedPieces: 0,
    };
  }

  let totalDefense = 0;
  let thermalInsulation = 0;
  let equippedPieces = 0;

  for (const slot of ARMOR_SLOTS) {
    const id = equippedArmor[slot] || 0;
    if (id > 0) {
      const def = ARMORS_BY_ID[id];
      if (def) {
        totalDefense += def.defense;
        thermalInsulation += def.warmth;
        equippedPieces += 1;
      }
    }
  }

  const maxDefense = 24;
  // Cap physical/hazard armor mitigation at 78%
  const damageReductionPct = Math.min(78, Math.round((totalDefense / maxDefense) * 78));

  return {
    totalDefense,
    maxDefense,
    damageReductionPct,
    thermalInsulation: Math.round(thermalInsulation * 100) / 100,
    equippedPieces,
  };
}

export function drawArmorIconToCanvas(
  ctx: CanvasRenderingContext2D,
  armor: ArmorDef,
  size = 64
): void {
  ctx.save();
  ctx.clearRect(0, 0, size, size);

  const s = size / 64;
  const { slot, primaryColor, accentColor, trimColor, glowColor } = armor;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(size * 0.5, size * 0.88, size * 0.3, size * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();

  if (glowColor) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 9;
  }

  if (slot === 'helmet') {
    ctx.fillStyle = trimColor;
    ctx.fillRect(14 * s, 14 * s, 36 * s, 34 * s);
    ctx.fillStyle = primaryColor;
    ctx.fillRect(16 * s, 12 * s, 32 * s, 30 * s);
    ctx.fillStyle = accentColor;
    ctx.fillRect(20 * s, 14 * s, 24 * s, 5 * s);
    ctx.fillRect(29 * s, 12 * s, 6 * s, 18 * s);
    // Visor cutout
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(20 * s, 28 * s, 24 * s, 12 * s);
    ctx.fillStyle = trimColor;
    ctx.fillRect(30 * s, 26 * s, 4 * s, 14 * s);
  } else if (slot === 'chestplate') {
    // Pauldrons + Chest torso
    ctx.fillStyle = trimColor;
    ctx.fillRect(8 * s, 12 * s, 48 * s, 18 * s);
    ctx.fillRect(16 * s, 14 * s, 32 * s, 38 * s);
    ctx.fillStyle = primaryColor;
    ctx.fillRect(10 * s, 14 * s, 14 * s, 14 * s);
    ctx.fillRect(40 * s, 14 * s, 14 * s, 14 * s);
    ctx.fillRect(18 * s, 14 * s, 28 * s, 35 * s);
    // Collar cutout
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(25 * s, 12 * s, 14 * s, 8 * s);
    // Specular chest crest & belt
    ctx.fillStyle = accentColor;
    ctx.fillRect(28 * s, 24 * s, 8 * s, 10 * s);
    ctx.fillStyle = trimColor;
    ctx.fillRect(18 * s, 42 * s, 28 * s, 5 * s);
  } else if (slot === 'leggings') {
    ctx.fillStyle = trimColor;
    ctx.fillRect(14 * s, 12 * s, 36 * s, 12 * s);
    ctx.fillRect(14 * s, 22 * s, 15 * s, 32 * s);
    ctx.fillRect(35 * s, 22 * s, 15 * s, 32 * s);
    ctx.fillStyle = primaryColor;
    ctx.fillRect(16 * s, 14 * s, 32 * s, 8 * s);
    ctx.fillRect(16 * s, 22 * s, 11 * s, 30 * s);
    ctx.fillRect(37 * s, 22 * s, 11 * s, 30 * s);
    // Knee plates
    ctx.fillStyle = accentColor;
    ctx.fillRect(17 * s, 33 * s, 9 * s, 5 * s);
    ctx.fillRect(38 * s, 33 * s, 9 * s, 5 * s);
  } else {
    // Boots
    ctx.fillStyle = trimColor;
    ctx.fillRect(12 * s, 20 * s, 16 * s, 32 * s);
    ctx.fillRect(36 * s, 20 * s, 16 * s, 32 * s);
    ctx.fillRect(10 * s, 42 * s, 20 * s, 10 * s);
    ctx.fillRect(34 * s, 42 * s, 20 * s, 10 * s);
    ctx.fillStyle = primaryColor;
    ctx.fillRect(14 * s, 22 * s, 12 * s, 24 * s);
    ctx.fillRect(38 * s, 22 * s, 12 * s, 24 * s);
    ctx.fillRect(12 * s, 44 * s, 16 * s, 6 * s);
    ctx.fillRect(36 * s, 44 * s, 16 * s, 6 * s);
    ctx.fillStyle = accentColor;
    ctx.fillRect(14 * s, 22 * s, 12 * s, 4 * s);
    ctx.fillRect(38 * s, 22 * s, 12 * s, 4 * s);
  }

  ctx.restore();
}

export function drawWaterFlaskIconToCanvas(
  ctx: CanvasRenderingContext2D,
  size = 64
): void {
  ctx.save();
  ctx.clearRect(0, 0, size, size);
  const s = size / 64;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(size * 0.5, size * 0.89, size * 0.28, size * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cork & neck
  ctx.fillStyle = '#92400e';
  ctx.fillRect(27 * s, 8 * s, 10 * s, 7 * s);
  ctx.fillStyle = '#475569';
  ctx.fillRect(25 * s, 14 * s, 14 * s, 6 * s);

  // Leather & cyan water flask body
  ctx.fillStyle = '#78350f';
  ctx.fillRect(16 * s, 20 * s, 32 * s, 32 * s);
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(19 * s, 24 * s, 26 * s, 24 * s);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(22 * s, 27 * s, 14 * s, 12 * s);
  ctx.fillStyle = '#bae6fd';
  ctx.fillRect(23 * s, 28 * s, 5 * s, 7 * s);

  // Diagonal leather strap
  ctx.fillStyle = '#451a03';
  ctx.fillRect(16 * s, 32 * s, 32 * s, 5 * s);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(29 * s, 31 * s, 6 * s, 7 * s);

  ctx.restore();
}

export function drawShieldIconToCanvas(
  ctx: CanvasRenderingContext2D,
  size = 64
): void {
  ctx.save();
  ctx.clearRect(0, 0, size, size);
  const s = size / 64;
  const cx = 32 * s;
  const cy = 31 * s;

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
  ctx.beginPath();
  ctx.ellipse(size * 0.5, size * 0.89, size * 0.29, size * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();

  // Outer forged iron rim
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(cx, cy, 24 * s, 0, Math.PI * 2);
  ctx.fill();

  // Rim highlight
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2.2 * s;
  ctx.beginPath();
  ctx.arc(cx, cy, 22.5 * s, Math.PI * 0.85, Math.PI * 1.85);
  ctx.stroke();

  // Oak wooden planks disk
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 19.5 * s, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = '#854d0e';
  ctx.fillRect(12 * s, 11 * s, 40 * s, 40 * s);

  // Vertical wooden plank stripes
  const plankColors = ['#713f12', '#92400e', '#a16207', '#854d0e', '#78350f'];
  const pw = (40 * s) / plankColors.length;
  for (let i = 0; i < plankColors.length; i++) {
    ctx.fillStyle = plankColors[i];
    ctx.fillRect(12 * s + i * pw, 11 * s, pw - 0.8 * s, 40 * s);
    ctx.fillStyle = 'rgba(41, 21, 7, 0.55)';
    ctx.fillRect(12 * s + (i + 1) * pw - 0.8 * s, 11 * s, 1.0 * s, 40 * s);
  }

  // Subtle horizontal iron cross brace behind boss
  ctx.fillStyle = 'rgba(51, 65, 85, 0.55)';
  ctx.fillRect(12 * s, 29 * s, 40 * s, 4 * s);
  ctx.restore();

  // Rim iron rivets
  ctx.fillStyle = '#cbd5e1';
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rx = cx + Math.cos(a) * 21.4 * s;
    const ry = cy + Math.sin(a) * 21.4 * s;
    ctx.beginPath();
    ctx.arc(rx, ry, 1.35 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Raised central iron boss (umbo)
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.arc(cx, cy, 8.2 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#94a3b8';
  ctx.beginPath();
  ctx.arc(cx - 0.8 * s, cy - 0.8 * s, 5.8 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(cx - 2.0 * s, cy - 2.0 * s, 2.2 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
