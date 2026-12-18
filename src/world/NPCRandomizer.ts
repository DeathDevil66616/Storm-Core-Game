import {
  AgeGroupId,
  BEARD_STYLES,
  BodyBuildId,
  BodyHeightId,
  BOTTOM_CATALOG,
  CharacterAppearanceConfig,
  CharacterGender,
  COAT_CATALOG,
  DEFAULT_CHARACTER_APPEARANCE,
  DRESS_CATALOG,
  EYEBROW_STYLES,
  EYE_STYLES,
  FEMININE_MAKEUP_PRESETS,
  HAIR_STYLES,
  MOUTH_STYLES,
  NOSE_STYLES,
  SHIRT_CATALOG,
  SHOE_CATALOG,
} from '../character/CharacterCustomizationTypes';
import { SHIELD_ITEM_ID, type EquippedArmorState } from './ArmorRegistry';
import { HOLSTERS_LIST, TOOLS_LIST, type EquippedHolstersState, type EquippedToolsState } from './ToolRegistry';

export type NPCRoleId =
  | 'villager'
  | 'blacksmith'
  | 'merchant'
  | 'guard'
  | 'herbalist'
  | 'scholar'
  | 'noble'
  | 'traveler';

export interface RandomizedNPCSpec {
  name: string;
  label: string;
  role: NPCRoleId;
  gender: CharacterGender;
  personalityId: 'friendly' | 'curious' | 'merchant' | 'cautious';
  personalityName: string;
  personalityBadgeColor: string;
  appearance: CharacterAppearanceConfig;
  equippedTools: EquippedToolsState;
  equippedHolsters: EquippedHolstersState;
  equippedArmor: Partial<EquippedArmorState>;
  selectedBlock: number;
  swordLevel: number;
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickWeighted<T>(items: readonly { item: T; weight: number }[]): T {
  const total = items.reduce((s, e) => s + e.weight, 0);
  let r = Math.random() * total;
  for (const e of items) {
    r -= e.weight;
    if (r <= 0) return e.item;
  }
  return items[items.length - 1].item;
}

const SKIN_PALETTES: Array<{ tone: string; undertone: string }> = [
  { tone: '#fde2c8', undertone: '#e7b48f' },
  { tone: '#f7d5b2', undertone: '#d9a176' },
  { tone: '#efc297', undertone: '#c88c5c' },
  { tone: '#e0ac69', undertone: '#c68642' },
  { tone: '#cb8d55', undertone: '#a16230' },
  { tone: '#a86c3b', undertone: '#7e4820' },
  { tone: '#855029', undertone: '#5c3114' },
  { tone: '#5c3818', undertone: '#3b2009' },
];

const HAIR_PALETTES: Array<{ main: string; hi: string; eyebrow: string; silver?: boolean }> = [
  { main: '#1e1b18', hi: '#3a3531', eyebrow: '#171412' },
  { main: '#2c1e16', hi: '#4a3325', eyebrow: '#241812' },
  { main: '#4a2e1b', hi: '#6e472c', eyebrow: '#3b2415' },
  { main: '#694024', hi: '#8f5a36', eyebrow: '#52311a' },
  { main: '#8c441c', hi: '#b8622e', eyebrow: '#6e3414' },
  { main: '#a86429', hi: '#d48942', eyebrow: '#824b1e' },
  { main: '#c49642', hi: '#e6ba63', eyebrow: '#9c7430' },
  { main: '#d9b86c', hi: '#f2d896', eyebrow: '#ab8d49' },
  { main: '#64748b', hi: '#94a3b8', eyebrow: '#475569', silver: true },
  { main: '#cbd5e1', hi: '#f1f5f9', eyebrow: '#94a3b8', silver: true },
];

const EYE_COLORS = [
  '#3b281c',
  '#4a3728',
  '#2c5282',
  '#3182ce',
  '#2f855a',
  '#38a169',
  '#718096',
  '#b7791f',
  '#6b46c1',
];

const NATURAL_EYE_IDS = [
  'classic_almond',
  'noble_almond',
  'slim_almond',
  'wide_almond',
  'rounded_natural',
  'elven_slanted',
  'deep_set_stoic',
  'soft_doe',
  'amber_starlight',
  'emerald_crystal',
  'sapphire_deep',
  'solar_gold',
];

const NATURAL_EYEBROW_IDS = [
  'straight_classic',
  'straight_bold',
  'straight_thin',
  'arched_noble',
  'arched_high',
  'curved_soft',
  'stoic_flat',
  'bushy_thick',
  'feathered_soft',
  'slit_scar_left',
];

const NATURAL_NOSE_IDS = [
  'classic_straight',
  'straight_noble',
  'button_cute',
  'dainty_upturned',
  'elf_slender_bridge',
  'regal_high_bridge',
  'aquiline_sculpted',
  'broad_warrior',
];

const NATURAL_MOUTH_IDS = [
  'classic_natural',
  'closed_smirk_left',
  'closed_smirk_right',
  'gentle_closed_smile',
  'stoic_pressed_line',
  'natural_full_lips',
  'soft_blush_lips',
];

const MALE_MEDIEVAL_ACCENTS = [
  ['#1e3a8a', '#f59e0b'],
  ['#7f1d1d', '#facc15'],
  ['#14532d', '#d97706'],
  ['#312e81', '#e2e8f0'],
  ['#451a03', '#b45309'],
  ['#334155', '#e2e8f0'],
  ['#581c87', '#facc15'],
  ['#78350f', '#fef3c7'],
  ['#0f766e', '#fde68a'],
];

const FEMALE_MEDIEVAL_PALETTES = [
  ['#7e22ce', '#facc15'],
  ['#be123c', '#fda4af'],
  ['#0f766e', '#fef3c7'],
  ['#1e3a8a', '#fde047'],
  ['#92400e', '#fef3c7'],
  ['#15803d', '#fde68a'],
  ['#db2777', '#fbcfe8'],
  ['#581c87', '#eab308'],
  ['#881337', '#fde047'],
];

const MALE_FIRST_NAMES = [
  'Alden',
  'Brasa',
  'Caio',
  'Dante',
  'Eirik',
  'Ferraz',
  'Gael',
  'Heitor',
  'Iago',
  'Lúcio',
  'Mateus',
  'Otávio',
  'Pedro',
  'Rowan',
  'Táles',
  'Tristão',
];

const FEMALE_FIRST_NAMES = [
  'Alana',
  'Beatriz',
  'Clara',
  'Dália',
  'Elisa',
  'Flora',
  'Helena',
  'Íris',
  'Lívia',
  'Lúcia',
  'Marina',
  'Olívia',
  'Rosa',
  'Sofia',
  'Valéria',
];

const SURNAMES = [
  'do Vale',
  'da Colina',
  'Valente',
  'da Floresta',
  'Antigo',
  'Sol',
  'Luar',
  'da Guarda',
  'Monteiro',
  'Ferreiro',
  'Real',
  'Peregrino',
];

const ROLE_META: Record<
  NPCRoleId,
  {
    labelMale: string;
    labelFemale: string;
    personalityId: 'friendly' | 'curious' | 'merchant' | 'cautious';
    personalityName: string;
    badgeColor: string;
  }
> = {
  villager: {
    labelMale: 'Aldeão',
    labelFemale: 'Aldeã',
    personalityId: 'friendly',
    personalityName: 'Amigável',
    badgeColor: '#10b981',
  },
  blacksmith: {
    labelMale: 'Ferreiro',
    labelFemale: 'Ferreira',
    personalityId: 'cautious',
    personalityName: 'Ferreiro Robusto',
    badgeColor: '#f97316',
  },
  merchant: {
    labelMale: 'Mercador',
    labelFemale: 'Mercadora',
    personalityId: 'merchant',
    personalityName: 'Comerciante',
    badgeColor: '#f59e0b',
  },
  guard: {
    labelMale: 'Guarda Real',
    labelFemale: 'Guarda Real',
    personalityId: 'cautious',
    personalityName: 'Vigilante',
    badgeColor: '#8b5cf6',
  },
  herbalist: {
    labelMale: 'Herbalista',
    labelFemale: 'Herbalista',
    personalityId: 'friendly',
    personalityName: 'Acolhedor',
    badgeColor: '#22c55e',
  },
  scholar: {
    labelMale: 'Erudito',
    labelFemale: 'Erudita',
    personalityId: 'curious',
    personalityName: 'Curioso',
    badgeColor: '#38bdf8',
  },
  noble: {
    labelMale: 'Nobre',
    labelFemale: 'Dama Nobre',
    personalityId: 'curious',
    personalityName: 'Aristocrático',
    badgeColor: '#e879f9',
  },
  traveler: {
    labelMale: 'Viajante',
    labelFemale: 'Viajante',
    personalityId: 'curious',
    personalityName: 'Aventureiro',
    badgeColor: '#0ea5e9',
  },
};

function resolveHolsterId(slot: 'sword' | 'pickaxe' | 'shovel' | 'axe'): number {
  return HOLSTERS_LIST.find((h) => h.slot === slot)?.id ?? 0;
}

function resolveToolId(slot: 'sword' | 'pickaxe' | 'shovel' | 'axe', tier: 'wood' | 'stone' | 'iron' | 'gold' | 'diamond'): number {
  return TOOLS_LIST.find((t) => t.type === slot && t.tier === tier)?.id ?? 0;
}

export function createRandomNPCAppearance(
  genderInput?: CharacterGender,
  roleInput?: NPCRoleId
): {
  gender: CharacterGender;
  role: NPCRoleId;
  appearance: CharacterAppearanceConfig;
  equippedTools: EquippedToolsState;
  equippedHolsters: EquippedHolstersState;
  equippedArmor: Partial<EquippedArmorState>;
  selectedBlock: number;
  swordLevel: number;
} {
  const gender: CharacterGender = genderInput ?? (Math.random() < 0.5 ? 'male' : 'female');
  const roles: NPCRoleId[] = ['villager', 'blacksmith', 'merchant', 'guard', 'herbalist', 'scholar', 'noble', 'traveler'];
  const role: NPCRoleId = roleInput ?? pick(roles);

  const skin = pick(SKIN_PALETTES);
  const ageGroup = pickWeighted<AgeGroupId>([
    { item: '18-25', weight: 32 },
    { item: '26-35', weight: 30 },
    { item: '36-50', weight: 20 },
    { item: '50-65', weight: 12 },
    { item: '66-80', weight: 6 },
  ]);

  const bodyHeight = pickWeighted<BodyHeightId>([
    { item: 'medium', weight: 46 },
    { item: 'small', weight: 18 },
    { item: 'large', weight: 18 },
    { item: 'very_small', weight: 7 },
    { item: 'dwarf', weight: 6 },
    { item: 'very_large', weight: 5 },
  ]);

  const bodyBuild =
    role === 'blacksmith' || role === 'guard'
      ? pickWeighted<BodyBuildId>([
          { item: 'muscular', weight: 44 },
          { item: 'standard', weight: 32 },
          { item: 'fat', weight: 16 },
          { item: 'thin', weight: 8 },
        ])
      : pickWeighted<BodyBuildId>([
          { item: 'standard', weight: 40 },
          { item: 'thin', weight: 22 },
          { item: 'muscular', weight: 15 },
          { item: 'very_thin', weight: 8 },
          { item: 'fat', weight: 10 },
          { item: 'very_fat', weight: 5 },
        ]);

  const isElder = ageGroup === '50-65' || ageGroup === '66-80';
  const naturalHairs = HAIR_PALETTES.filter((p) => !p.silver);
  const silverHairs = HAIR_PALETTES.filter((p) => p.silver);
  const hairPalette = isElder && Math.random() < 0.65 ? pick(silverHairs) : pick(naturalHairs);

  const eyeColorHex = pick(EYE_COLORS);
  const heterochromiaRightEyeHex = Math.random() < 0.08 ? pick(EYE_COLORS) : eyeColorHex;

  const skinDetails: string[] = [];
  if (Math.random() < 0.22) skinDetails.push('freckles');
  if ((role === 'guard' || role === 'traveler' || Math.random() < 0.1) && Math.random() < 0.45) {
    skinDetails.push('battle_scar');
  }
  if (isElder || Math.random() < 0.12) skinDetails.push('wrinkles');

  // Hair selection grouped coherently by gender while exposing rich variety
  const femHairPool = HAIR_STYLES.filter(
    (h) =>
      h.category === 'femininos' ||
      h.category === 'longos' ||
      h.category === 'trancas' ||
      h.category === 'coques' ||
      h.category === 'rabos'
  );
  const maleHairPool = HAIR_STYLES.filter(
    (h) =>
      h.category === 'curtos' ||
      h.category === 'medios' ||
      h.category === 'trancas' ||
      h.category === 'moicanos' ||
      h.category === 'undercuts' ||
      h.category === 'coques'
  );
  const hairStyle =
    gender === 'female'
      ? (pick(femHairPool.length ? femHairPool : HAIR_STYLES).id)
      : (pick(maleHairPool.length ? maleHairPool : HAIR_STYLES).id);

  const eyeStyle = pick(NATURAL_EYE_IDS);
  const eyebrowStyle = pick(NATURAL_EYEBROW_IDS);
  const noseStyle = pick(NATURAL_NOSE_IDS);
  const mouthStyle = pick(NATURAL_MOUTH_IDS);

  const mascShirts = SHIRT_CATALOG.filter((s) => s.category === 'masculine');
  const mascCoats = COAT_CATALOG.filter((c) => c.category === 'masculine');
  const mascBottoms = BOTTOM_CATALOG.filter((b) => b.category === 'masculine');
  const mascShoes = SHOE_CATALOG.filter((s) => s.category === 'masculine');

  const femShirts = SHIRT_CATALOG.filter((s) => s.category === 'feminine');
  const femBottoms = BOTTOM_CATALOG.filter((b) => b.category === 'feminine');
  const femShoes = SHOE_CATALOG.filter((s) => s.category === 'feminine');
  const validDresses = DRESS_CATALOG.filter((d) => d.id !== 'none');

  let appearance: CharacterAppearanceConfig;

  if (gender === 'male') {
    const shirt =
      role === 'guard'
        ? pick(mascShirts.filter((s) => s.id === 'med_knight_plate_cuirass' || s.id === 'med_chainmail_hauberk' || s.id === 'med_templar_tabard'))
        : role === 'blacksmith'
        ? pick(mascShirts.filter((s) => s.id === 'med_blacksmith_jerkin' || s.id === 'med_peasant_linen_tunic' || s.id === 'med_ranger_gambeson'))
        : role === 'noble'
        ? pick(mascShirts.filter((s) => s.id === 'med_noble_velvet_tunic' || s.id === 'med_alchemist_robe_top' || s.id === 'med_squire_doublet'))
        : pick(mascShirts);

    const accentPair = Math.random() < 0.5 && shirt.defaultColor
      ? [shirt.defaultColor, shirt.defaultSecondary || '#f59e0b']
      : pick(MALE_MEDIEVAL_ACCENTS);

    const hasCoat = role === 'noble' ? Math.random() < 0.75 : role === 'traveler' ? Math.random() < 0.65 : Math.random() < 0.42;
    const coat = hasCoat ? pick(mascCoats) : COAT_CATALOG[0];
    const bottom = pick(mascBottoms);
    const shoe = pick(mascShoes);
    const beardChance = role === 'blacksmith' || role === 'scholar' || isElder ? 0.68 : 0.45;
    const beardPool = BEARD_STYLES.filter((b) => b.id !== 'none');
    const beardStyle = Math.random() < beardChance ? pick(beardPool).id : 'none';

    appearance = {
      ...DEFAULT_CHARACTER_APPEARANCE,
      gender: 'male',
      ageGroup,
      bodyHeight,
      bodyBuild,
      skinToneHex: skin.tone,
      skinUndertoneHex: skin.undertone,
      skinDetails,
      hairStyle,
      hairColorHex: hairPalette.main,
      hairHighlightHex: hairPalette.hi,
      eyebrowColorHex: hairPalette.eyebrow,
      beardStyle,
      beardColorHex: hairPalette.main,
      beardHighlightHex: hairPalette.hi,
      eyeStyle,
      eyeColorHex,
      heterochromiaRightEyeHex,
      eyebrowStyle,
      noseStyle,
      mouthStyle,
      lipColorHex: '#a86464',
      shirtStyle: shirt.id,
      shirtColorHex: accentPair[0],
      shirtSecondaryHex: accentPair[1],
      coatStyle: coat.id,
      coatColorHex: coat.defaultColor || accentPair[0],
      coatSecondaryHex: coat.defaultSecondary || accentPair[1],
      bottomStyle: bottom.id,
      bottomColorHex: bottom.defaultColor || '#44403c',
      bottomSecondaryHex: bottom.defaultSecondary || '#78350f',
      shoeStyle: shoe.id,
      shoeColorHex: shoe.defaultColor || '#5c2d16',
      shoeSoleHex: shoe.defaultSecondary || '#291001',
      dressStyle: 'none',
      eyelashStyle: 'natural',
      eyelinerEnabled: false,
      eyeshadowStyle: 'none',
      blushIntensity: 0.08,
      lipstickFinish: 'natural',
      expressionMode: 'auto',
      eyeGazeMode: 'auto',
    };
  } else {
    const useDress = role === 'noble' ? Math.random() < 0.78 : Math.random() < 0.56;
    const dress = useDress ? pick(validDresses) : DRESS_CATALOG[0];
    const shirt = pick(femShirts);
    const bottom = pick(femBottoms);
    const shoe = pick(femShoes);
    const femPalette = Math.random() < 0.55 && dress.id !== 'none'
      ? [dress.defaultColor, dress.defaultSecondary]
      : pick(FEMALE_MEDIEVAL_PALETTES);
    const makeup = pick(FEMININE_MAKEUP_PRESETS);
    const useCloak = !useDress && Math.random() < 0.25;
    const cloak = COAT_CATALOG.find((c) => c.id === 'med_coat_ranger_cloak') || COAT_CATALOG[0];

    appearance = {
      ...DEFAULT_CHARACTER_APPEARANCE,
      gender: 'female',
      bustSize: 0.28 + Math.random() * 0.56,
      ageGroup,
      bodyHeight,
      bodyBuild,
      skinToneHex: skin.tone,
      skinUndertoneHex: skin.undertone,
      skinDetails,
      hairStyle,
      hairColorHex: hairPalette.main,
      hairHighlightHex: hairPalette.hi,
      eyebrowColorHex: hairPalette.eyebrow,
      beardStyle: 'none',
      eyeStyle,
      eyeColorHex,
      heterochromiaRightEyeHex,
      eyebrowStyle,
      noseStyle,
      mouthStyle,
      eyelashStyle: makeup.eyelashStyle,
      eyelinerEnabled: makeup.eyelinerEnabled,
      eyeshadowStyle: makeup.eyeshadowStyle,
      eyeshadowColorHex: makeup.eyeshadowColorHex,
      blushIntensity: makeup.blushIntensity,
      blushColorHex: makeup.blushColorHex,
      lipstickFinish: makeup.lipstickFinish,
      lipColorHex: makeup.lipColorHex,
      dressStyle: dress.id,
      dressColorHex: femPalette[0],
      dressSecondaryHex: femPalette[1],
      shirtStyle: shirt.id,
      shirtColorHex: femPalette[0],
      shirtSecondaryHex: femPalette[1],
      coatStyle: useCloak ? cloak.id : 'none',
      coatColorHex: cloak.defaultColor || '#14532d',
      coatSecondaryHex: cloak.defaultSecondary || '#92400e',
      bottomStyle: bottom.id,
      bottomColorHex: femPalette[0],
      bottomSecondaryHex: femPalette[1],
      shoeStyle: shoe.id,
      shoeColorHex: shoe.defaultColor || '#4a1d1f',
      shoeSoleHex: shoe.defaultSecondary || '#1c1917',
      expressionMode: 'auto',
      eyeGazeMode: 'auto',
    };
  }

  // Optional medieval tools, holsters & simple round shield coherent with NPC role
  const equippedTools: EquippedToolsState = { sword: 0, pickaxe: 0, shovel: 0, axe: 0 };
  const equippedHolsters: EquippedHolstersState = { sword: 0, pickaxe: 0, shovel: 0, axe: 0 };
  const equippedArmor: Partial<EquippedArmorState> = {};
  let selectedBlock = 0;
  let swordLevel = 1 + Math.floor(Math.random() * 12);

  if (role === 'guard') {
    swordLevel = 22 + Math.floor(Math.random() * 26); // Lv 22..47
    equippedHolsters.sword = resolveHolsterId('sword');
    equippedTools.sword = resolveToolId('sword', swordLevel >= 38 ? 'diamond' : Math.random() < 0.7 ? 'iron' : 'stone');
    equippedArmor.shield = SHIELD_ITEM_ID;
    if (Math.random() < 0.55) {
      selectedBlock = equippedTools.sword;
    }
  } else if (role === 'blacksmith') {
    swordLevel = 12 + Math.floor(Math.random() * 19); // Lv 12..30
    equippedHolsters.pickaxe = resolveHolsterId('pickaxe');
    equippedTools.pickaxe = resolveToolId('pickaxe', 'iron');
    if (Math.random() < 0.6) {
      equippedHolsters.axe = resolveHolsterId('axe');
      equippedTools.axe = resolveToolId('axe', 'iron');
    }
    if (Math.random() < 0.45) {
      equippedHolsters.sword = resolveHolsterId('sword');
      equippedTools.sword = resolveToolId('sword', 'iron');
    }
    if (Math.random() < 0.35) {
      equippedArmor.shield = SHIELD_ITEM_ID;
    }
  } else if (role === 'traveler') {
    swordLevel = 10 + Math.floor(Math.random() * 23); // Lv 10..32
    if (Math.random() < 0.72) {
      equippedHolsters.sword = resolveHolsterId('sword');
      equippedTools.sword = resolveToolId('sword', Math.random() < 0.55 ? 'iron' : 'stone');
    }
    if (Math.random() < 0.5) {
      equippedHolsters.axe = resolveHolsterId('axe');
      equippedTools.axe = resolveToolId('axe', 'stone');
    }
    if (Math.random() < 0.55) {
      equippedArmor.shield = SHIELD_ITEM_ID;
    }
  } else if (role === 'noble') {
    swordLevel = 8 + Math.floor(Math.random() * 18); // Lv 8..25
    if (Math.random() < 0.55) {
      equippedHolsters.sword = resolveHolsterId('sword');
      equippedTools.sword = resolveToolId('sword', Math.random() < 0.5 ? 'gold' : 'iron');
    }
    if (Math.random() < 0.30) {
      equippedArmor.shield = SHIELD_ITEM_ID;
    }
  } else if (role === 'herbalist') {
    swordLevel = 3 + Math.floor(Math.random() * 12);
    if (Math.random() < 0.65) {
      equippedHolsters.shovel = resolveHolsterId('shovel');
      equippedTools.shovel = resolveToolId('shovel', 'iron');
    }
  } else {
    swordLevel = 1 + Math.floor(Math.random() * 14);
    if (Math.random() < 0.25) {
      equippedHolsters.axe = resolveHolsterId('axe');
      equippedTools.axe = resolveToolId('axe', 'wood');
    } else if (Math.random() < 0.22) {
      equippedHolsters.pickaxe = resolveHolsterId('pickaxe');
      equippedTools.pickaxe = resolveToolId('pickaxe', 'stone');
    }
  }

  return {
    gender,
    role,
    appearance,
    equippedTools,
    equippedHolsters,
    equippedArmor,
    selectedBlock,
    swordLevel,
  };
}

export function createRandomNPCIdentityAndAppearance(roleInput?: NPCRoleId): RandomizedNPCSpec {
  const rolled = createRandomNPCAppearance(undefined, roleInput);
  const firstName =
    rolled.gender === 'female' ? pick(FEMALE_FIRST_NAMES) : pick(MALE_FIRST_NAMES);
  const surname = pick(SURNAMES);
  const roleInfo = ROLE_META[rolled.role];
  const label = rolled.gender === 'female' ? roleInfo.labelFemale : roleInfo.labelMale;

  return {
    name: `${firstName} ${surname}`,
    label,
    role: rolled.role,
    gender: rolled.gender,
    personalityId: roleInfo.personalityId,
    personalityName: roleInfo.personalityName,
    personalityBadgeColor: roleInfo.badgeColor,
    appearance: rolled.appearance,
    equippedTools: rolled.equippedTools,
    equippedHolsters: rolled.equippedHolsters,
    equippedArmor: rolled.equippedArmor,
    selectedBlock: rolled.selectedBlock,
    swordLevel: rolled.swordLevel,
  };
}
