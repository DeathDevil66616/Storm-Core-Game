/**
 * Character Customization Types and Standard Item Catalogs
 */
import { NORDIC_HAIRSTYLES_LIST } from './NordicHairDatabase';

export interface CatalogItem {
  id: string;
  name: string;
  fabricPattern?: 'cotton' | 'leather' | 'denim' | 'wool' | 'silk' | 'metal' | 'chainmail' | 'windbreaker';
  defaultColor?: string;
  defaultSecondary?: string;
  category?: string;
}

export const SHIRT_CATALOG: CatalogItem[] = [
  // Masculine Medieval Wardrobes (Cartoon Hand-Drawn Textures)
  { id: 'med_squire_doublet', name: 'Túnica Laceda de Escudeiro', fabricPattern: 'cotton', defaultColor: '#1e3a8a', defaultSecondary: '#f59e0b', category: 'masculine' },
  { id: 'med_noble_velvet_tunic', name: 'Gibão Real de Veludo & Ouro', fabricPattern: 'silk', defaultColor: '#7f1d1d', defaultSecondary: '#facc15', category: 'masculine' },
  { id: 'med_knight_plate_cuirass', name: 'Armadura de Aço de Cavaleiro', fabricPattern: 'metal', defaultColor: '#94a3b8', defaultSecondary: '#f59e0b', category: 'masculine' },
  { id: 'med_chainmail_hauberk', name: 'Cota de Malha de Guerra', fabricPattern: 'chainmail', defaultColor: '#64748b', defaultSecondary: '#92400e', category: 'masculine' },
  { id: 'med_ranger_gambeson', name: 'Gambeson Acolchoado de Patrulheiro', fabricPattern: 'leather', defaultColor: '#365314', defaultSecondary: '#78350f', category: 'masculine' },
  { id: 'med_peasant_linen_tunic', name: 'Túnica Rústica de Camponês', fabricPattern: 'cotton', defaultColor: '#d6c5a3', defaultSecondary: '#78350f', category: 'masculine' },
  { id: 'med_blacksmith_jerkin', name: 'Colete de Couro de Ferreiro', fabricPattern: 'leather', defaultColor: '#451a03', defaultSecondary: '#b45309', category: 'masculine' },
  { id: 'med_viking_fur_tunic', name: 'Túnica Nórdica com Pele de Lobo', fabricPattern: 'wool', defaultColor: '#334155', defaultSecondary: '#d6d3d1', category: 'masculine' },
  { id: 'med_alchemist_robe_top', name: 'Túnica Arcana de Alquimista', fabricPattern: 'silk', defaultColor: '#312e81', defaultSecondary: '#eab308', category: 'masculine' },
  { id: 'med_templar_tabard', name: 'Sobreveste de Cruzado Templário', fabricPattern: 'cotton', defaultColor: '#f8fafc', defaultSecondary: '#b91c1c', category: 'masculine' },
  // Feminine Tops Preserved Intact
  { id: 'medieval_tavern_corset_blouse', name: '♀ Blusa Medieval com Corpete', fabricPattern: 'silk', defaultColor: '#fef3c7', defaultSecondary: '#78350f', category: 'feminine' },
  { id: 'medieval_princess_bodice', name: '♀ Corpete Real Decotado (Pixel Art)', fabricPattern: 'silk', defaultColor: '#7e22ce', defaultSecondary: '#facc15', category: 'feminine' },
  { id: 'modern_fitted_blouse', name: '♀ Blusa Vaidosinha com Babados (Pixel Art)', fabricPattern: 'silk', defaultColor: '#f43f5e', defaultSecondary: '#fbcfe8', category: 'feminine' },
  { id: 'fem_peasant_chemise', name: '♀ Blusa Camponesa Ombro a Ombro (Pixel Art)', fabricPattern: 'silk', defaultColor: '#92400e', defaultSecondary: '#fef3c7', category: 'feminine' },
  { id: 'fem_noble_velvet_bodice', name: '♀ Túnica da Nobreza Veludo & Ouro (Pixel Art)', fabricPattern: 'silk', defaultColor: '#581c87', defaultSecondary: '#eab308', category: 'feminine' },
];

export const COAT_CATALOG: CatalogItem[] = [
  { id: 'none', name: 'Sem Casaco / Manto Livre', fabricPattern: 'cotton' },
  { id: 'med_coat_royal_ermine', name: 'Manto Real Imperial de Arminho', fabricPattern: 'silk', defaultColor: '#581c87', defaultSecondary: '#f8fafc', category: 'masculine' },
  { id: 'med_coat_nordic_fur', name: 'Manto Nórdico de Pele Pesada', fabricPattern: 'wool', defaultColor: '#7f1d1d', defaultSecondary: '#78350f', category: 'masculine' },
  { id: 'med_coat_paladin_pauldrons', name: 'Sobreveste com Ombreiras de Paladino', fabricPattern: 'metal', defaultColor: '#1e3a8a', defaultSecondary: '#cbd5e1', category: 'masculine' },
  { id: 'med_coat_brigandine_long', name: 'Sobretudo de Brigandina Cravejada', fabricPattern: 'leather', defaultColor: '#451a03', defaultSecondary: '#d97706', category: 'masculine' },
  { id: 'med_coat_ranger_cloak', name: 'Capa Longa de Patrulheiro Medieval', fabricPattern: 'wool', defaultColor: '#14532d', defaultSecondary: '#92400e', category: 'masculine' },
];

export const BOTTOM_CATALOG: CatalogItem[] = [
  // Masculine Medieval Bottoms
  { id: 'med_hose_trousers', name: 'Calças Medievais de Lã & Cinto', fabricPattern: 'wool', defaultColor: '#44403c', defaultSecondary: '#78350f', category: 'masculine' },
  { id: 'med_leather_breeches', name: 'Culotes de Couro com Fivelas', fabricPattern: 'leather', defaultColor: '#78350f', defaultSecondary: '#d97706', category: 'masculine' },
  { id: 'med_noble_slashed_hose', name: 'Calções Nobres Bufantes & Meias', fabricPattern: 'silk', defaultColor: '#7f1d1d', defaultSecondary: '#facc15', category: 'masculine' },
  { id: 'med_knight_greaves', name: 'Calça com Grevas & Coxotes de Aço', fabricPattern: 'metal', defaultColor: '#64748b', defaultSecondary: '#f59e0b', category: 'masculine' },
  { id: 'med_quilted_chausses', name: 'Calças Acolchoadas de Escudeiro', fabricPattern: 'cotton', defaultColor: '#365314', defaultSecondary: '#451a03', category: 'masculine' },
  // Feminine Skirts Preserved Intact
  { id: 'skirt_pleated', name: '♀ Saia Curta Pregueada Vaidosinha (Pixel Art)', fabricPattern: 'silk', defaultColor: '#be185d', defaultSecondary: '#fce7f3', category: 'feminine' },
  { id: 'flared_midi_skirt', name: '♀ Saia Midi Rodada com Renda (Pixel Art)', fabricPattern: 'silk', defaultColor: '#db2777', defaultSecondary: '#f9a8d4', category: 'feminine' },
  { id: 'flowing_maxi_skirt', name: '♀ Saia Longa da Nobreza com Fenda (Pixel Art)', fabricPattern: 'silk', defaultColor: '#4c1d95', defaultSecondary: '#facc15', category: 'feminine' },
  { id: 'ballgown_hoop_skirt', name: '♀ Saia Muito Grande de Baile Armada (Pixel Art)', fabricPattern: 'silk', defaultColor: '#7e22ce', defaultSecondary: '#fde047', category: 'feminine' },
];

export const SHOE_CATALOG: CatalogItem[] = [
  // Masculine Medieval Footwear
  { id: 'med_boots_riding', name: 'Botas Medievais de Montaria', fabricPattern: 'leather', defaultColor: '#5c2d16', defaultSecondary: '#291001', category: 'masculine' },
  { id: 'med_boots_peasant', name: 'Botinas Rústicas com Tiras', fabricPattern: 'leather', defaultColor: '#78350f', defaultSecondary: '#451a03', category: 'masculine' },
  { id: 'med_boots_nordic_fur', name: 'Botas Nórdicas Forradas de Pele', fabricPattern: 'leather', defaultColor: '#451a03', defaultSecondary: '#e7e5e4', category: 'masculine' },
  { id: 'med_boots_steel_sabatons', name: 'Escarpes de Aço de Cavaleiro', fabricPattern: 'metal', defaultColor: '#94a3b8', defaultSecondary: '#f59e0b', category: 'masculine' },
  { id: 'med_boots_noble_buckled', name: 'Botas Nobres com Fivelas Douradas', fabricPattern: 'leather', defaultColor: '#3b0764', defaultSecondary: '#facc15', category: 'masculine' },
  // Feminine Footwear Preserved Intact
  { id: 'heeled_ankle_boots', name: '♀ Botinhas Femininas Salto & Fivela (Pixel Art)', fabricPattern: 'leather', defaultColor: '#4a1d1f', defaultSecondary: '#1c1917', category: 'feminine' },
  { id: 'ballet_flats', name: '♀ Sapatilhas Delicadas com Laço (Pixel Art)', fabricPattern: 'silk', defaultColor: '#f43f5e', defaultSecondary: '#fbcfe8', category: 'feminine' },
  { id: 'princess_glass_heels', name: '♀ Salto Fino de Gala com Brilho (Pixel Art)', fabricPattern: 'silk', defaultColor: '#ec4899', defaultSecondary: '#fef08a', category: 'feminine' },
];

export type DressCategoryId = 'all' | 'muito_grande' | 'decotado' | 'vaidoso' | 'campones' | 'nobreza';

export interface DressCatalogItem {
  id: string;
  name: string;
  category: Exclude<DressCategoryId, 'all'> | 'none';
  subtitle: string;
  defaultColor: string;
  defaultSecondary: string;
  skirtSilhouette: 'grand_imperial' | 'grand_tulle' | 'grand_pannier' | 'decote_slit' | 'vaidoso_ruffle' | 'vaidoso_doll' | 'peasant_apron' | 'peasant_floral' | 'noble_court';
  sleeveStyle: 'puff_short' | 'off_shoulder_puff' | 'sleeveless' | 'bell_noble' | 'straps';
  hasBow?: boolean;
  hasTrain?: boolean;
  hasApron?: boolean;
  hasBrooch?: boolean;
}

export const DRESS_CATALOG: DressCatalogItem[] = [
  {
    id: 'none',
    name: 'Sem Vestido (Usar Blusa + Saia/Calça)',
    category: 'none',
    subtitle: 'Combinação livre de peças separadas',
    defaultColor: '#be185d',
    defaultSecondary: '#fde047',
    skirtSilhouette: 'decote_slit',
    sleeveStyle: 'sleeveless',
  },
  // 1. VESTIDOS MUITO GRANDES
  {
    id: 'dress_grand_imperial_ballgown',
    name: 'Vestido Imperial Muito Grande',
    category: 'muito_grande',
    subtitle: 'Crinolina gigante 3 camadas, anquinhas & cauda real',
    defaultColor: '#7e22ce',
    defaultSecondary: '#facc15',
    skirtSilhouette: 'grand_imperial',
    sleeveStyle: 'puff_short',
    hasBow: true,
    hasTrain: true,
    hasBrooch: true,
  },
  {
    id: 'dress_grand_princess_tulle',
    name: 'Vestido Princesa Gigante em Tule',
    category: 'muito_grande',
    subtitle: 'Saia imensa bufante, babados pastel & laço de cetim',
    defaultColor: '#ec4899',
    defaultSecondary: '#fce7f3',
    skirtSilhouette: 'grand_tulle',
    sleeveStyle: 'off_shoulder_puff',
    hasBow: true,
    hasTrain: true,
    hasBrooch: true,
  },
  {
    id: 'dress_grand_baroque_pannier',
    name: 'Vestido Barroco Muito Grande (Anquinhas)',
    category: 'muito_grande',
    subtitle: 'Quadris arquitetônicos largos, brocado & ouro',
    defaultColor: '#881337',
    defaultSecondary: '#fde047',
    skirtSilhouette: 'grand_pannier',
    sleeveStyle: 'bell_noble',
    hasBow: true,
    hasTrain: true,
  },
  // 2. VESTIDOS DECOTADOS
  {
    id: 'dress_decote_sweetheart_gala',
    name: 'Vestido Decotado Coração de Gala',
    category: 'decotado',
    subtitle: 'Decote coração profundo, corpete & fenda elegante',
    defaultColor: '#be123c',
    defaultSecondary: '#fda4af',
    skirtSilhouette: 'decote_slit',
    sleeveStyle: 'straps',
    hasBrooch: true,
  },
  {
    id: 'dress_decote_siren_deep_v',
    name: 'Vestido Decotado V Profundo Sereia',
    category: 'decotado',
    subtitle: 'Decote V acentuado, brilho estelar & fenda lateral',
    defaultColor: '#1e1b4b',
    defaultSecondary: '#38bdf8',
    skirtSilhouette: 'decote_slit',
    sleeveStyle: 'sleeveless',
    hasBrooch: true,
    hasTrain: true,
  },
  {
    id: 'dress_decote_offshoulder_charm',
    name: 'Vestido Decotado Ombro a Ombro',
    category: 'decotado',
    subtitle: 'Ombros nus, babados no colo & saia evasê fluida',
    defaultColor: '#0f766e',
    defaultSecondary: '#fef3c7',
    skirtSilhouette: 'vaidoso_ruffle',
    sleeveStyle: 'off_shoulder_puff',
    hasBow: true,
  },
  // 3. VESTIDOS ESTILIZADOS E MUITO VAIDOSOS
  {
    id: 'dress_vaidoso_couture_ruffles',
    name: 'Vestido Vaidoso Babados & Laços',
    category: 'vaidoso',
    subtitle: 'Alta costura com laços duplos, camadas de renda & joia',
    defaultColor: '#db2777',
    defaultSecondary: '#fbcfe8',
    skirtSilhouette: 'vaidoso_ruffle',
    sleeveStyle: 'puff_short',
    hasBow: true,
    hasBrooch: true,
  },
  {
    id: 'dress_vaidoso_starlight_slit',
    name: 'Vestido Estilizado Brilho Estelar',
    category: 'vaidoso',
    subtitle: 'Tomara-que-caia glamouroso, fenda & cintilação pixel art',
    defaultColor: '#4c1d95',
    defaultSecondary: '#e879f9',
    skirtSilhouette: 'decote_slit',
    sleeveStyle: 'sleeveless',
    hasBow: true,
    hasBrooch: true,
  },
  {
    id: 'dress_vaidoso_doll_corset',
    name: 'Vestido Boneca Vaidosinha Renda & Fitas',
    category: 'vaidoso',
    subtitle: 'Saia armada média com anágua de renda & laçarote',
    defaultColor: '#e11d48',
    defaultSecondary: '#fff1f2',
    skirtSilhouette: 'vaidoso_doll',
    sleeveStyle: 'puff_short',
    hasBow: true,
  },
  // 4. VESTIDOS CAMPONESES
  {
    id: 'dress_campones_tavern_apron',
    name: 'Vestido Camponês com Avental & Corpete',
    category: 'campones',
    subtitle: 'Camisa creme bufante, corpete amarrado & avental',
    defaultColor: '#92400e',
    defaultSecondary: '#fef3c7',
    skirtSilhouette: 'peasant_apron',
    sleeveStyle: 'puff_short',
    hasApron: true,
  },
  {
    id: 'dress_campones_meadow_floral',
    name: 'Vestido Camponês Campestre Florido',
    category: 'campones',
    subtitle: 'Ombro a ombro camponês com barra bordada de flores',
    defaultColor: '#15803d',
    defaultSecondary: '#fde68a',
    skirtSilhouette: 'peasant_floral',
    sleeveStyle: 'off_shoulder_puff',
    hasBow: true,
  },
  // 5. VESTIDOS DA NOBREZA
  {
    id: 'dress_nobreza_duchess_court',
    name: 'Vestido da Nobreza (Corte da Duquesa)',
    category: 'nobreza',
    subtitle: 'Veludo real, sobressaia aberta & brocado dourado',
    defaultColor: '#581c87',
    defaultSecondary: '#eab308',
    skirtSilhouette: 'noble_court',
    sleeveStyle: 'bell_noble',
    hasTrain: true,
    hasBrooch: true,
  },
  {
    id: 'dress_nobreza_queen_regalia',
    name: 'Vestido da Nobreza (Rainha Imperial)',
    category: 'nobreza',
    subtitle: 'Traje real luxuoso, corpete dourado & cauda majestosa',
    defaultColor: '#7f1d1d',
    defaultSecondary: '#facc15',
    skirtSilhouette: 'grand_imperial',
    sleeveStyle: 'bell_noble',
    hasTrain: true,
    hasBrooch: true,
    hasBow: true,
  },
];

// Acessórios de cabeça removidos
export const HEADWEAR_CATALOG: CatalogItem[] = [];

export const HAIR_STYLES: { id: string; name: string; category?: string }[] = [
  // Penteado Padrão (Compatibilidade)
  { id: 'classic_short_fade', name: '★ Penteado Padrão (Aventureiro Nórdico)', category: 'curtos' },

  // Penteados Femininos & Delicados Esculpidos em Camadas
  { id: 'long_wavy_siren', name: '♀ Ondas Longas Sereia', category: 'femininos' },
  { id: 'long_layered_goddess', name: '♀ Longo em Camadas Volumosas', category: 'femininos' },
  { id: 'elf_graceful_tresses', name: '♀ Longo Élfico Gracioso (Cintura)', category: 'femininos' },
  { id: 'bob_straight_blunt', name: '♀ Chanel Reto Clássico', category: 'femininos' },
  { id: 'bob_french_fringe', name: '♀ Chanel Francês com Franja', category: 'femininos' },
  { id: 'long_bob_lob', name: '♀ Long Bob Moderno', category: 'femininos' },
  { id: 'bob_curly_ringlets', name: '♀ Chanel Cacheado Delicado', category: 'femininos' },
  { id: 'hytale_long_curled_bob', name: '♀ Chanel Ondulado Pontas Viradas', category: 'femininos' },
  { id: 'ponytail_low_noble', name: '♀ Rabo de Cavalo Baixo Nobre', category: 'femininos' },
  { id: 'ponytail_warrior_high', name: '♀ Rabo de Cavalo Alto', category: 'femininos' },
  { id: 'wolf_cut_shag', name: '♀ Wolf Cut Feminino Repicado', category: 'femininos' },

  // Coleção Completa Oficial dos 150 Penteados Nórdicos
  ...NORDIC_HAIRSTYLES_LIST.map((h) => ({
    id: h.id,
    name: h.name,
    category: h.category,
  })),
];

export const BEARD_STYLES = [
  { id: 'none', name: 'Sem Barba' },
  { id: 'medieval_knight_royal_vandyke', name: 'Van Dyke Real Nobre' },
  { id: 'medieval_king_imperial_tri_braid', name: 'Trança Real com Anéis de Ouro' },
  { id: 'medieval_pirate_beaded_dread_beard', name: 'Barba Pirata com Miçangas' },
  { id: 'medieval_forked_viking_beard', name: 'Barba Viking Bifurcada' },
  { id: 'medieval_dwarven_braided_beard', name: 'Barba Anã Trançada' },
  { id: 'medieval_wizard_flowing_beard', name: 'Barba de Mago Longa' },
  { id: 'medieval_blacksmith_singed_full', name: 'Barba de Ferreiro com Anel' },
  { id: 'modern_french_fork_short_beard', name: 'Barba French Fork Cerrada' },
  { id: 'modern_balbo_disconnected_beard', name: 'Barba Balbo Estilizada' },
  { id: 'modern_viking_hipster_bun_beard', name: 'Barba Viking com Nó' },
];

export const EYE_STYLES = [
  // Formatos & Tamanhos (Naturais & Sem Expressão Forçada)
  { id: 'classic_almond', name: 'Amendoado Clássico' },
  { id: 'noble_almond', name: 'Amendoado Nobre Refinado' },
  { id: 'slim_almond', name: 'Amendoado Fino Elegante' },
  { id: 'wide_almond', name: 'Amendoado Amplo Hytale' },
  { id: 'rounded_natural', name: 'Arredondado Natural' },
  { id: 'compact_voxel', name: 'Voxel Compacto 2x2' },
  { id: 'elven_slanted', name: 'Élfico Inclinado Gracioso' },
  { id: 'cat_eye_sharp', name: 'Cat Eye Delineado Marcante' },
  { id: 'deep_set_stoic', name: 'Olhos Profundos Estóicos' },
  { id: 'soft_doe', name: 'Olhar Suave Doce' },

  // Cores & Íris Esfoliadas
  { id: 'amber_starlight', name: 'Íris Estelar Âmbar' },
  { id: 'emerald_crystal', name: 'Esmeralda Facetada' },
  { id: 'amethyst_royal', name: 'Ametista Real Facetada' },
  { id: 'sapphire_deep', name: 'Safira das Profundezas' },
  { id: 'ruby_crimson', name: 'Rubi Carmesim Vívido' },
  { id: 'solar_gold', name: 'Dourado Solar Reluzente' },
  { id: 'frost_ice', name: 'Cristal de Gelo Boreal' },
  { id: 'obsidian_black', name: 'Obsidiana Profunda' },

  // Pupilas Especializadas & Místicas
  { id: 'cat_feline_slits', name: 'Pupilas Felinas (Fenda Vertical)' },
  { id: 'dragon_draconic', name: 'Pupilas Dracônicas Diamante' },
  { id: 'demon_black_sclera', name: 'Esclera Sombria Invertida' },
  { id: 'vampire_crimson_ring', name: 'Anel Carmesim Vampírico' },
  { id: 'mystic_glowing', name: 'Arcano Rúnico com Brilho Místico' },
  { id: 'phoenix_blaze', name: 'Chama Eterna da Fênix' },
  { id: 'galaxy_nebula', name: 'Nebulosa Cósmica Radiante' },

  // Cibernéticos & Retrô
  { id: 'cyborg_scanner_lens', name: 'Lente Óptica Cibernética' },
  { id: 'cyber_neon_reticle', name: 'Mira Holográfica Neon Ciano' },
  { id: 'synthetic_android_ring', name: 'Halo Sintético de Androide' },
  { id: 'classic_minecraft_2x2', name: 'Pixel Voxel Minecraft' },
  { id: 'gothic_dark_eyeliner', name: 'Delineado Gótico Alado' },
];

export const EYEBROW_STYLES = [
  // Formatos & Curvaturas Clássicas
  { id: 'straight_classic', name: 'Reta Clássica Equilibrada' },
  { id: 'straight_bold', name: 'Reta Marcada Encorpada' },
  { id: 'straight_thin', name: 'Reta Fina Delicada' },
  { id: 'straight_tapered', name: 'Reta Afunilada Samurai' },
  { id: 'arched_noble', name: 'Arqueada Nobre Elegante' },
  { id: 'arched_high', name: 'Arco Alto Élfico Suave' },
  { id: 'arched_sharp', name: 'Arqueada Angulada Marcada' },
  { id: 'curved_soft', name: 'Curvada Suave Acolhedora' },
  { id: 'curved_high', name: 'Curva Alta Aristocrática' },
  { id: 'tapered_blade', name: 'Lâmina Afiada Katana' },
  { id: 'stoic_flat', name: 'Estóica Plana e Firme' },
  { id: 'dramatic_arch', name: 'Arco Dramático de Gala' },

  // Densas, Rústicas & Texturizadas
  { id: 'bushy_thick', name: 'Espessa e Robusta Nórdica' },
  { id: 'bushy_wild', name: 'Espessa Selvagem Desarrumada' },
  { id: 'feathered_wild', name: 'Pena Selvagem Texturizada' },
  { id: 'feathered_soft', name: 'Textura Suave Fio a Fio' },
  { id: 'short_minimal', name: 'Curta Minimalista Anime' },
  { id: 'short_thick', name: 'Curta Robusta Voxel' },
  { id: 'goth_sharp_peak', name: 'Pico Gótico Angulado' },
  { id: 'ombre_powder', name: 'Ombré Suave Gradiente' },
  { id: 'clean_shaven_fade', name: 'Degradê Navalhado Moderno' },

  // Cicatrizes de Batalha & Cortes
  { id: 'slit_scar_left', name: 'Corte de Batalha (Esquerda)' },
  { id: 'slit_scar_right', name: 'Corte Navalha (Direita)' },
  { id: 'double_slit_left', name: 'Corte Duplo na Esquerda' },
  { id: 'broken_double_scar', name: 'Cicatrizes em Ambas Sobrancelhas' },
  { id: 'triple_slit_rebel', name: 'Tríplice Corte Rebelde' },
  { id: 'lightning_cut_brow', name: 'Corte em Relâmpago' },

  // Piercings & Modificações
  { id: 'pierced_eyebrow_ring', name: 'Piercing Argola Dourada' },
  { id: 'pierced_double_barbell', name: 'Piercing Duplo Barbell' },
  { id: 'pierced_gem_stud', name: 'Piercing Ponto de Diamante' },
  { id: 'double_line_cyber', name: 'Linha Dupla Cyber' },
  { id: 'segmented_cyber', name: 'Traços Digitais Segmentados' },
  { id: 'tribal_notched', name: 'Notches Tribais Chevron' },
];

export const NOSE_STYLES = [
  // Clássicos, Esculpidos & Naturais
  { id: 'classic_straight', name: 'Reto Clássico com Sombra' },
  { id: 'straight_noble', name: 'Reto Nobre de Perfil Fino' },
  { id: 'button_cute', name: 'Botão Arrebitado Delicado' },
  { id: 'pixie_petite', name: 'Pixie Pequeno com Brilho' },
  { id: 'dainty_upturned', name: 'Ponta Arrebitada Suave' },
  { id: 'soft_anime_shadow', name: 'Sombra Suave Minimalista' },
  { id: 'elf_slender_bridge', name: 'Ponte Fina Graciosa Élfica' },
  { id: 'regal_high_bridge', name: 'Ponte Alta Imperial' },
  { id: 'aquiline_sculpted', name: 'Aquilino / Romano Esculpido' },
  { id: 'broad_warrior', name: 'Largo e Robusto de Guerreiro' },

  // Curativos, Cicatrizes & Adornos
  { id: 'scarred_bridge', name: 'Ponte com Cicatriz' },
  { id: 'bandage_cross', name: 'Curativo Adesivo Cruzado' },
  { id: 'septum_gold_ring', name: 'Argola Septal Dourada' },
  { id: 'nostril_stud_diamond', name: 'Piercing Diamante na Narina' },
  { id: 'pierced_double_rings', name: 'Argolas Duplas Ouro e Prata' },
  { id: 'clean_none', name: 'Minimalista Liso (Sem Nariz)' },
];

export const MOUTH_STYLES = [
  // Bocas Estritamente Fechadas & Contornos
  { id: 'classic_natural', name: 'Natural Fechada Suave' },
  { id: 'closed_smirk_left', name: 'Meio Sorriso Fechado Confiante' },
  { id: 'closed_smirk_right', name: 'Meio Sorriso Fechado Direita' },
  { id: 'gentle_closed_smile', name: 'Sorriso Fechado Acolhedor' },
  { id: 'stoic_pressed_line', name: 'Linha Fechada Estóica' },
  { id: 'natural_full_lips', name: 'Lábios Volumosos Fechados' },
  { id: 'small_closed_pout', name: 'Biquinho Fechado Delicado' },

  // Batons & Brilhos (Todos em Bocas Fechadas)
  { id: 'cupids_bow_coral', name: 'Arco do Cupido Coral (Fechado)' },
  { id: 'lip_gloss_rosy', name: 'Lábios Hidratados Gloss (Fechado)' },
  { id: 'soft_blush_lips', name: 'Gradiente Natural Coral (Fechado)' },
  { id: 'ruby_red_lipstick', name: 'Batom Vermelho Rubi (Fechado)' },
  { id: 'goth_black_lipstick', name: 'Batom Negro Gótico (Fechado)' },
  { id: 'plum_velvet_lipstick', name: 'Batom Ameixa Nobre (Fechado)' },
  { id: 'nude_nude_lipstick', name: 'Batom Nude Elegante (Fechado)' },

  // Estilizados, Fangs & Acessórios em Bocas Fechadas
  { id: 'closed_fanged_lip', name: 'Caninos Discretos em Lábio Fechado' },
  { id: 'closed_cat_mouth', name: 'Boquinha de Gato :3 (Fechada)' },
  { id: 'closed_straw_wheat', name: 'Ramo de Trigo (Lábios Fechados)' },
  { id: 'closed_pipe_smoke', name: 'Cachimbo Medieval (Lábios Fechados)' },
  { id: 'lip_ring_silver', name: 'Piercing Argola em Lábio Fechado' },
  { id: 'lip_labret_stud', name: 'Ponto Labret em Lábio Fechado' },
  { id: 'double_lip_piercing', name: 'Argolas Duplas em Lábio Fechado' },
  { id: 'stitched_scar_lip', name: 'Cicatriz Suturada (Lábios Fechados)' },
];

export const PHYSICAL_DETAILS_OPTIONS = [
  { id: 'battle_scar', name: 'Cicatriz de Batalha (Olho Direito)' },
  { id: 'war_paint', name: 'Pintura de Guerra Tribal (Rubro)' },
  { id: 'freckles', name: 'Sardas Naturais nas Bochechas' },
  { id: 'wrinkles', name: 'Marcas de Expressão / Veterano' },
];

export type AgeGroupId = '18-25' | '26-35' | '36-50' | '50-65' | '66-80' | '80+';

export interface AgeGroupProfile {
  id: AgeGroupId;
  label: string;
  subtitle: string;
  wrinkleLevel: number;
  spineCurve: number;
  bodyLean: number;
  kneeFlex: number;
  walkAnimMult: number;
  sprintAnimMult: number;
  sprintMoveMult: number;
  sprintStrideMult: number;
}

export const AGE_GROUPS: AgeGroupProfile[] = [
  {
    id: '18-25',
    label: '18 - 25',
    subtitle: 'Jovem',
    wrinkleLevel: 0.0,
    spineCurve: 0.0,
    bodyLean: 0.0,
    kneeFlex: 0.0,
    walkAnimMult: 1.0,
    sprintAnimMult: 1.0,
    sprintMoveMult: 1.0,
    sprintStrideMult: 1.0,
  },
  {
    id: '26-35',
    label: '26 - 35',
    subtitle: 'Jovem Adulto',
    wrinkleLevel: 0.16,
    spineCurve: 0.025,
    bodyLean: 0.005,
    kneeFlex: 0.01,
    walkAnimMult: 1.0,
    sprintAnimMult: 1.0,
    sprintMoveMult: 1.0,
    sprintStrideMult: 1.0,
  },
  {
    id: '36-50',
    label: '36 - 50',
    subtitle: 'Adulto',
    wrinkleLevel: 0.40,
    spineCurve: 0.08,
    bodyLean: 0.02,
    kneeFlex: 0.04,
    walkAnimMult: 0.98,
    sprintAnimMult: 0.96,
    sprintMoveMult: 0.97,
    sprintStrideMult: 0.96,
  },
  {
    id: '50-65',
    label: '50 - 65',
    subtitle: 'Meia-Idade',
    wrinkleLevel: 0.66,
    spineCurve: 0.19,
    bodyLean: 0.045,
    kneeFlex: 0.10,
    walkAnimMult: 0.90,
    sprintAnimMult: 0.74,
    sprintMoveMult: 0.80,
    sprintStrideMult: 0.84,
  },
  {
    id: '66-80',
    label: '66 - 80',
    subtitle: 'Idoso',
    wrinkleLevel: 0.88,
    spineCurve: 0.31,
    bodyLean: 0.075,
    kneeFlex: 0.18,
    walkAnimMult: 0.80,
    sprintAnimMult: 0.56,
    sprintMoveMult: 0.64,
    sprintStrideMult: 0.70,
  },
  {
    id: '80+',
    label: '+80',
    subtitle: 'Ancião',
    wrinkleLevel: 1.0,
    spineCurve: 0.43,
    bodyLean: 0.11,
    kneeFlex: 0.26,
    walkAnimMult: 0.68,
    sprintAnimMult: 0.40,
    sprintMoveMult: 0.48,
    sprintStrideMult: 0.56,
  },
];

export function getAgeGroupProfile(ageGroup?: AgeGroupId | string): AgeGroupProfile {
  return AGE_GROUPS.find((g) => g.id === ageGroup) || AGE_GROUPS[0];
}

export type BodyHeightId = 'dwarf' | 'very_small' | 'small' | 'medium' | 'large' | 'very_large';

export interface BodyHeightProfile {
  id: BodyHeightId;
  label: string;
  subtitle: string;
  heightScale: number;
  limbLengthMult: number;
  torsoYMult: number;
  headScaleMult: number;
  torsoWidthMult: number;
  armThickMult: number;
  legThickMult: number;
  eyeHeightRatio: number;
}

export const BODY_HEIGHTS: BodyHeightProfile[] = [
  {
    id: 'dwarf',
    label: 'Anão',
    subtitle: 'Compacto & Robusto',
    heightScale: 0.64,
    limbLengthMult: 0.80,
    torsoYMult: 0.94,
    headScaleMult: 1.18,
    torsoWidthMult: 1.16,
    armThickMult: 1.12,
    legThickMult: 1.14,
    eyeHeightRatio: 0.64,
  },
  {
    id: 'very_small',
    label: 'Muito Pequeno',
    subtitle: 'Baixíssimo',
    heightScale: 0.72,
    limbLengthMult: 0.96,
    torsoYMult: 0.98,
    headScaleMult: 1.06,
    torsoWidthMult: 0.96,
    armThickMult: 0.94,
    legThickMult: 0.94,
    eyeHeightRatio: 0.74,
  },
  {
    id: 'small',
    label: 'Pequeno',
    subtitle: 'Estatura Baixa',
    heightScale: 0.86,
    limbLengthMult: 0.98,
    torsoYMult: 0.99,
    headScaleMult: 1.02,
    torsoWidthMult: 0.98,
    armThickMult: 0.98,
    legThickMult: 0.98,
    eyeHeightRatio: 0.87,
  },
  {
    id: 'medium',
    label: 'Médio',
    subtitle: 'Altura Padrão',
    heightScale: 1.0,
    limbLengthMult: 1.0,
    torsoYMult: 1.0,
    headScaleMult: 1.0,
    torsoWidthMult: 1.0,
    armThickMult: 1.0,
    legThickMult: 1.0,
    eyeHeightRatio: 1.0,
  },
  {
    id: 'large',
    label: 'Grande',
    subtitle: 'Alto',
    heightScale: 1.14,
    limbLengthMult: 1.02,
    torsoYMult: 1.01,
    headScaleMult: 0.97,
    torsoWidthMult: 1.04,
    armThickMult: 1.04,
    legThickMult: 1.03,
    eyeHeightRatio: 1.13,
  },
  {
    id: 'very_large',
    label: 'Muito Grande',
    subtitle: 'Colossal',
    heightScale: 1.28,
    limbLengthMult: 1.04,
    torsoYMult: 1.02,
    headScaleMult: 0.94,
    torsoWidthMult: 1.08,
    armThickMult: 1.08,
    legThickMult: 1.06,
    eyeHeightRatio: 1.26,
  },
];

export function getBodyHeightProfile(bodyHeight?: BodyHeightId | string): BodyHeightProfile {
  return BODY_HEIGHTS.find((h) => h.id === bodyHeight) || BODY_HEIGHTS[3];
}

export type BodyBuildId = 'very_thin' | 'thin' | 'standard' | 'muscular' | 'fat' | 'very_fat';

export interface BodyBuildProfile {
  id: BodyBuildId;
  label: string;
  subtitle: string;
  torsoX: number;
  torsoZ: number;
  torsoY: number;
  pelvisX: number;
  pelvisZ: number;
  armThick: number;
  forearmThick: number;
  legThick: number;
  headWidth: number;
  headDepth: number;
  armAbductionOut: number;
}

export const BODY_BUILDS: BodyBuildProfile[] = [
  {
    id: 'very_thin',
    label: 'Muito Magro',
    subtitle: 'Esguio & Fino',
    torsoX: 0.74,
    torsoZ: 0.72,
    torsoY: 0.98,
    pelvisX: 0.74,
    pelvisZ: 0.72,
    armThick: 0.66,
    forearmThick: 0.64,
    legThick: 0.68,
    headWidth: 0.93,
    headDepth: 0.94,
    armAbductionOut: -0.02,
  },
  {
    id: 'thin',
    label: 'Magro',
    subtitle: 'Leve & Atlético',
    torsoX: 0.86,
    torsoZ: 0.85,
    torsoY: 0.99,
    pelvisX: 0.86,
    pelvisZ: 0.85,
    armThick: 0.80,
    forearmThick: 0.78,
    legThick: 0.82,
    headWidth: 0.96,
    headDepth: 0.97,
    armAbductionOut: -0.01,
  },
  {
    id: 'standard',
    label: 'Padrão',
    subtitle: 'Equilibrado',
    torsoX: 1.0,
    torsoZ: 1.0,
    torsoY: 1.0,
    pelvisX: 1.0,
    pelvisZ: 1.0,
    armThick: 1.0,
    forearmThick: 1.0,
    legThick: 1.0,
    headWidth: 1.0,
    headDepth: 1.0,
    armAbductionOut: 0.0,
  },
  {
    id: 'muscular',
    label: 'Musculoso',
    subtitle: 'Ombros Largos (V)',
    torsoX: 1.28,
    torsoZ: 1.24,
    torsoY: 1.02,
    pelvisX: 1.02,
    pelvisZ: 1.04,
    armThick: 1.30,
    forearmThick: 1.18,
    legThick: 1.20,
    headWidth: 1.02,
    headDepth: 1.01,
    armAbductionOut: 0.055,
  },
  {
    id: 'fat',
    label: 'Gordo',
    subtitle: 'Cheio & Robusto',
    torsoX: 1.28,
    torsoZ: 1.50,
    torsoY: 1.01,
    pelvisX: 1.32,
    pelvisZ: 1.48,
    armThick: 1.24,
    forearmThick: 1.16,
    legThick: 1.26,
    headWidth: 1.06,
    headDepth: 1.06,
    armAbductionOut: 0.07,
  },
  {
    id: 'very_fat',
    label: 'Muito Gordo',
    subtitle: 'Corpulento',
    torsoX: 1.48,
    torsoZ: 1.84,
    torsoY: 1.02,
    pelvisX: 1.54,
    pelvisZ: 1.78,
    armThick: 1.42,
    forearmThick: 1.30,
    legThick: 1.44,
    headWidth: 1.12,
    headDepth: 1.12,
    armAbductionOut: 0.12,
  },
];

export function getBodyBuildProfile(bodyBuild?: BodyBuildId | string): BodyBuildProfile {
  return BODY_BUILDS.find((b) => b.id === bodyBuild) || BODY_BUILDS[2];
}

export type FacialExpressionCategory = 'base' | 'emotion' | 'speech';

export interface FacialExpressionOption {
  id: FacialExpressionId;
  name: string;
  shortLabel?: string;
  category: FacialExpressionCategory;
  group?: string;
}

export const FACIAL_EXPRESSIONS: FacialExpressionOption[] = [
  // Base & Dinâmica
  { id: 'auto', name: 'Dinâmica Automática (Por Pose / Jogo)', shortLabel: 'Auto', category: 'base', group: 'Modo Base' },
  { id: 'neutral', name: 'Neutra / Repouso', shortLabel: 'Neutra', category: 'base', group: 'Modo Base' },
  { id: 'wink', name: 'Piscadela Confiante', shortLabel: 'Piscadela', category: 'base', group: 'Modo Base' },

  // Alegria (Microexpressões graduadas)
  { id: 'happy_mild', name: 'Pouco Feliz / Sorriso Sutil', shortLabel: 'Pouco Feliz', category: 'emotion', group: 'Alegria' },
  { id: 'happy', name: 'Feliz / Sorriso Radiante', shortLabel: 'Feliz', category: 'emotion', group: 'Alegria' },
  { id: 'happy_intense', name: 'Muito Feliz / Alegria Plena', shortLabel: 'Muito Feliz', category: 'emotion', group: 'Alegria' },

  // Dor (Microexpressões graduadas)
  { id: 'hurt_mild', name: 'Pouca Dor / Desconforto', shortLabel: 'Pouca Dor', category: 'emotion', group: 'Dor' },
  { id: 'hurt', name: 'Ferida / Dor Moderada', shortLabel: 'Dor', category: 'emotion', group: 'Dor' },
  { id: 'hurt_intense', name: 'Muita Dor / Agonia', shortLabel: 'Muita Dor', category: 'emotion', group: 'Dor' },

  // Concentração (Microexpressões graduadas)
  { id: 'focused_mild', name: 'Pouco Concentrada / Atenta', shortLabel: 'Pouco Foco', category: 'emotion', group: 'Concentração' },
  { id: 'focused', name: 'Focada / Concentrada', shortLabel: 'Focada', category: 'emotion', group: 'Concentração' },
  { id: 'focused_intense', name: 'Muito Concentrada / Foco Total', shortLabel: 'Muito Foco', category: 'emotion', group: 'Concentração' },

  // Determinação (Microexpressões graduadas)
  { id: 'determined_mild', name: 'Pouco Determinada / Firme', shortLabel: 'Pouco Determ.', category: 'emotion', group: 'Determinação' },
  { id: 'determined', name: 'Determinada / Resoluta', shortLabel: 'Determinada', category: 'emotion', group: 'Determinação' },
  { id: 'determined_intense', name: 'Muito Determinada / Implacável', shortLabel: 'Muito Determ.', category: 'emotion', group: 'Determinação' },

  // Irritação / Fúria (Microexpressões graduadas)
  { id: 'angry_mild', name: 'Pouco Irritada / Desagrado', shortLabel: 'Pouco Irrit.', category: 'emotion', group: 'Irritação' },
  { id: 'angry', name: 'Irritada / Carranca Firme', shortLabel: 'Irritada', category: 'emotion', group: 'Irritação' },
  { id: 'angry_intense', name: 'Muito Irritada / Fúria', shortLabel: 'Muita Fúria', category: 'emotion', group: 'Irritação' },

  // Surpresa (Microexpressões graduadas)
  { id: 'surprised_mild', name: 'Pouco Surpresa / Curiosa', shortLabel: 'Pouco Surpr.', category: 'emotion', group: 'Surpresa' },
  { id: 'surprised', name: 'Surpresa / Espanto', shortLabel: 'Surpresa', category: 'emotion', group: 'Surpresa' },
  { id: 'surprised_intense', name: 'Muito Surpresa / Choque', shortLabel: 'Muito Surpr.', category: 'emotion', group: 'Surpresa' },

  // Medo / Alerta (Microexpressões graduadas)
  { id: 'scared_mild', name: 'Pouco Assustada / Apreensiva', shortLabel: 'Pouco Susto', category: 'emotion', group: 'Medo' },
  { id: 'scared', name: 'Assustada / Alerta', shortLabel: 'Assustada', category: 'emotion', group: 'Medo' },
  { id: 'scared_intense', name: 'Muito Assustada / Pavor', shortLabel: 'Muito Susto', category: 'emotion', group: 'Medo' },

  // Cansaço / Fadiga (Microexpressões graduadas)
  { id: 'exhausted_mild', name: 'Pouco Cansada / Abatida', shortLabel: 'Pouco Cans.', category: 'emotion', group: 'Fadiga' },
  { id: 'exhausted', name: 'Cansada / Fadigada', shortLabel: 'Cansada', category: 'emotion', group: 'Fadiga' },
  { id: 'exhausted_intense', name: 'Muito Cansada / Exausta', shortLabel: 'Exausta', category: 'emotion', group: 'Fadiga' },

  // Respiração Profunda (Sem Estamina após Correr)
  { id: 'deep_inhale', name: 'Respirada Funda / Puxando o Ar', shortLabel: 'Respirada Funda', category: 'emotion', group: 'Respiração' },
  { id: 'deep_exhale', name: 'Expirada Funda / Soltando o Ar', shortLabel: 'Expirada Funda', category: 'emotion', group: 'Respiração' },

  // Fala: Vogais (Visemas)
  { id: 'speech_a', name: 'Fala — Vogal "A" (Aberta)', shortLabel: 'Vogal A', category: 'speech', group: 'Vogais' },
  { id: 'speech_e', name: 'Fala — Vogal "E" (Média)', shortLabel: 'Vogal E', category: 'speech', group: 'Vogais' },
  { id: 'speech_i', name: 'Fala — Vogal "I" (Esticada)', shortLabel: 'Vogal I', category: 'speech', group: 'Vogais' },
  { id: 'speech_o', name: 'Fala — Vogal "O" (Arredondada)', shortLabel: 'Vogal O', category: 'speech', group: 'Vogais' },
  { id: 'speech_u', name: 'Fala — Vogal "U" (Bico Fechado)', shortLabel: 'Vogal U', category: 'speech', group: 'Vogais' },

  // Fala: Consoantes (Visemas)
  { id: 'speech_mbp', name: 'Fala — Consoantes M / B / P (Bilabial)', shortLabel: 'M / B / P', category: 'speech', group: 'Consoantes' },
  { id: 'speech_fv', name: 'Fala — Consoantes F / V (Labiodental)', shortLabel: 'F / V', category: 'speech', group: 'Consoantes' },
  { id: 'speech_tdn', name: 'Fala — Consoantes T / D / N / L (Alveolar)', shortLabel: 'T / D / N', category: 'speech', group: 'Consoantes' },
  { id: 'speech_sz', name: 'Fala — Consoantes S / Z / C (Sibilante)', shortLabel: 'S / Z / C', category: 'speech', group: 'Consoantes' },
  { id: 'speech_chj', name: 'Fala — Consoantes CH / J / X (Pós-alveolar)', shortLabel: 'CH / J / X', category: 'speech', group: 'Consoantes' },
  { id: 'speech_kg', name: 'Fala — Consoantes K / G / R (Velar)', shortLabel: 'K / G / R', category: 'speech', group: 'Consoantes' },
];

export type ActiveExpressionState =
  | 'neutral'
  | 'happy_mild'
  | 'happy'
  | 'happy_intense'
  | 'hurt_mild'
  | 'hurt'
  | 'hurt_intense'
  | 'scared_mild'
  | 'scared'
  | 'scared_intense'
  | 'exhausted_mild'
  | 'exhausted'
  | 'exhausted_intense'
  | 'determined_mild'
  | 'determined'
  | 'determined_intense'
  | 'focused_mild'
  | 'focused'
  | 'focused_intense'
  | 'angry_mild'
  | 'angry'
  | 'angry_intense'
  | 'surprised_mild'
  | 'surprised'
  | 'surprised_intense'
  | 'deep_inhale'
  | 'deep_exhale'
  | 'speech_a'
  | 'speech_e'
  | 'speech_i'
  | 'speech_o'
  | 'speech_u'
  | 'speech_mbp'
  | 'speech_fv'
  | 'speech_tdn'
  | 'speech_sz'
  | 'speech_chj'
  | 'speech_kg'
  | 'blink'
  | 'wink'
  | 'smile'
  | string;

export type FacialExpressionId = ActiveExpressionState | 'auto';

export type CharacterGender = 'male' | 'female';
export type EyelashStyleId = 'natural' | 'delicate' | 'long_curved' | 'winged_glam' | 'dramatic';
export type EyeshadowStyleId = 'none' | 'soft_shimmer' | 'smoky' | 'cut_crease' | 'glitter_glam';
export type LipstickFinishId = 'natural' | 'satin' | 'glossy' | 'matte' | 'ombre';

export const EYELASH_STYLES: { id: EyelashStyleId; name: string }[] = [
  { id: 'natural', name: 'Naturais' },
  { id: 'delicate', name: 'Delicados' },
  { id: 'long_curved', name: 'Longos Curvados' },
  { id: 'winged_glam', name: 'Gatinho Alongado' },
  { id: 'dramatic', name: 'Volumosos Glam' },
];

export const EYESHADOW_STYLES: { id: EyeshadowStyleId; name: string }[] = [
  { id: 'none', name: 'Sem Sombra' },
  { id: 'soft_shimmer', name: 'Brilho Suave' },
  { id: 'smoky', name: 'Esfumado Clássico' },
  { id: 'cut_crease', name: 'Cut Crease' },
  { id: 'glitter_glam', name: 'Cintilante Glam' },
];

export const LIPSTICK_FINISHES: { id: LipstickFinishId; name: string }[] = [
  { id: 'natural', name: 'Natural' },
  { id: 'satin', name: 'Acetinado' },
  { id: 'glossy', name: 'Gloss Brilhante' },
  { id: 'matte', name: 'Matte Aveludado' },
  { id: 'ombre', name: 'Ombré Degradê' },
];

export interface MakeupPreset {
  id: string;
  name: string;
  eyelashStyle: EyelashStyleId;
  eyelinerEnabled: boolean;
  eyeshadowStyle: EyeshadowStyleId;
  eyeshadowColorHex: string;
  blushIntensity: number;
  blushColorHex: string;
  lipstickFinish: LipstickFinishId;
  lipColorHex: string;
}

export const FEMININE_MAKEUP_PRESETS: MakeupPreset[] = [
  {
    id: 'natural_delicada',
    name: 'Natural Delicada',
    eyelashStyle: 'delicate',
    eyelinerEnabled: false,
    eyeshadowStyle: 'soft_shimmer',
    eyeshadowColorHex: '#f5d0c5',
    blushIntensity: 0.36,
    blushColorHex: '#f47286',
    lipstickFinish: 'satin',
    lipColorHex: '#d4747e',
  },
  {
    id: 'romantica_rose',
    name: 'Romântica Rosé',
    eyelashStyle: 'long_curved',
    eyelinerEnabled: true,
    eyeshadowStyle: 'soft_shimmer',
    eyeshadowColorHex: '#f472b6',
    blushIntensity: 0.52,
    blushColorHex: '#fb7185',
    lipstickFinish: 'glossy',
    lipColorHex: '#e11d48',
  },
  {
    id: 'gatinho_classico',
    name: 'Gatinho Clássico',
    eyelashStyle: 'winged_glam',
    eyelinerEnabled: true,
    eyeshadowStyle: 'cut_crease',
    eyeshadowColorHex: '#d6a27b',
    blushIntensity: 0.42,
    blushColorHex: '#f47286',
    lipstickFinish: 'matte',
    lipColorHex: '#b91c1c',
  },
  {
    id: 'realeza_dourada',
    name: 'Realeza Dourada',
    eyelashStyle: 'dramatic',
    eyelinerEnabled: true,
    eyeshadowStyle: 'glitter_glam',
    eyeshadowColorHex: '#eab308',
    blushIntensity: 0.44,
    blushColorHex: '#fb923c',
    lipstickFinish: 'satin',
    lipColorHex: '#be123c',
  },
  {
    id: 'gotica_noturna',
    name: 'Gótica Noturna',
    eyelashStyle: 'dramatic',
    eyelinerEnabled: true,
    eyeshadowStyle: 'smoky',
    eyeshadowColorHex: '#7e22ce',
    blushIntensity: 0.25,
    blushColorHex: '#be185d',
    lipstickFinish: 'matte',
    lipColorHex: '#4c0519',
  },
  {
    id: 'sem_maquiagem',
    name: 'Cara Limpa',
    eyelashStyle: 'delicate',
    eyelinerEnabled: false,
    eyeshadowStyle: 'none',
    eyeshadowColorHex: '#d8b4fe',
    blushIntensity: 0.14,
    blushColorHex: '#f47286',
    lipstickFinish: 'natural',
    lipColorHex: '#c47b7b',
  },
];

export interface CharacterAppearanceConfig {
  shirtStyle: string;
  shirtColorHex: string;
  shirtSecondaryHex: string;
  coatStyle: string;
  coatColorHex: string;
  coatSecondaryHex: string;
  bottomStyle: string;
  bottomColorHex: string;
  bottomSecondaryHex: string;
  shoeStyle: string;
  shoeColorHex: string;
  shoeSoleHex: string;
  headwear: string;
  headwearColorHex: string;
  headwearAccentHex: string;
  skinDetails: any[];
  accessories: any[];

  noseStyle?: string;
  mouthStyle?: string;
  eyeColorHex?: string;
  eyebrowColorHex?: string;
  skinToneHex?: string;
  skinUndertoneHex?: string;
  lipColorHex?: string;
  hairStyle?: string;
  hairColorHex?: string;
  hairHighlightHex?: string;
  accessoryColorHex?: string;
  vitiligoContrast?: number;
  skinDetailIntensity?: number;

  beardStyle?: string;
  beardColorHex?: string;
  beardHighlightHex?: string;
  expressionMode?: string;
  eyebrowThickness?: number;
  heterochromiaRightEyeHex?: string;
  eyeStyle?: string;
  eyebrowStyle?: string;
  hairCardLengthScale?: number;
  hairCardWidthScale?: number;
  eyeGazeMode?: 'auto' | 'manual';
  eyeGazeX?: number;
  eyeGazeY?: number;
  ageGroup?: AgeGroupId;
  bodyHeight?: BodyHeightId;
  bodyBuild?: BodyBuildId;

  gender?: CharacterGender;
  bustSize?: number;
  eyelashStyle?: EyelashStyleId;
  eyelinerEnabled?: boolean;
  eyeshadowStyle?: EyeshadowStyleId;
  eyeshadowColorHex?: string;
  blushIntensity?: number;
  blushColorHex?: string;
  lipstickFinish?: LipstickFinishId;

  dressStyle?: string;
  dressColorHex?: string;
  dressSecondaryHex?: string;
}

export const DEFAULT_CHARACTER_APPEARANCE: CharacterAppearanceConfig = {
  shirtStyle: 'med_squire_doublet',
  shirtColorHex: '#1e3a8a',
  shirtSecondaryHex: '#f59e0b',
  coatStyle: 'none',
  coatColorHex: '#451a03',
  coatSecondaryHex: '#d97706',
  bottomStyle: 'med_hose_trousers',
  bottomColorHex: '#44403c',
  bottomSecondaryHex: '#78350f',
  shoeStyle: 'med_boots_riding',
  shoeColorHex: '#5c2d16',
  shoeSoleHex: '#291001',
  headwear: 'none',
  headwearColorHex: '#1e1b4b',
  headwearAccentHex: '#fbbf24',
  skinDetails: [],
  accessories: [],
  skinToneHex: '#e0ac69',
  skinUndertoneHex: '#c68642',
  lipColorHex: '#b26b6b',
  eyeColorHex: '#4a3728',
  heterochromiaRightEyeHex: '#4a3728',
  eyebrowColorHex: '#382013',
  hairStyle: 'classic_short_fade',
  hairColorHex: '#5c3822',
  hairHighlightHex: '#7c4b2e',
  eyeStyle: 'classic_almond',
  eyebrowStyle: 'straight_classic',
  noseStyle: 'classic_straight',
  mouthStyle: 'classic_natural',
  accessoryColorHex: '#d97706',
  vitiligoContrast: 0,
  skinDetailIntensity: 0.5,
  beardStyle: 'none',
  beardColorHex: '#2b2d42',
  beardHighlightHex: '#3d405b',
  expressionMode: 'auto',
  eyebrowThickness: 1.0,
  hairCardLengthScale: 1.0,
  hairCardWidthScale: 1.0,
  eyeGazeMode: 'auto',
  eyeGazeX: 0,
  eyeGazeY: 0,
  ageGroup: '18-25',
  bodyHeight: 'medium',
  bodyBuild: 'standard',
  gender: 'male',
  bustSize: 0.55,
  eyelashStyle: 'natural',
  eyelinerEnabled: false,
  eyeshadowStyle: 'none',
  eyeshadowColorHex: '#d8b4fe',
  blushIntensity: 0.10,
  blushColorHex: '#f47286',
  lipstickFinish: 'natural',
  dressStyle: 'none',
  dressColorHex: '#be185d',
  dressSecondaryHex: '#fde047',
};
