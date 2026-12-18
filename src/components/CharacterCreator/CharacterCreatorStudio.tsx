import React, { useState, useRef, useMemo, useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { 
  X, Check, RotateCcw, Shuffle, Sparkles, User,
  Eye, Shirt, Scissors, Smile,
  Activity, Search, Volume2, Square
} from 'lucide-react';
import { usePlayerStore } from '../../store/playerStore';
import { useWorldStore } from '../../store/worldStore';
import { Character } from '../Character';
import {
  CharacterAppearanceConfig,
  DEFAULT_CHARACTER_APPEARANCE,
  HAIR_STYLES,
  BEARD_STYLES,
  EYE_STYLES,
  EYEBROW_STYLES,
  NOSE_STYLES,
  MOUTH_STYLES,
  PHYSICAL_DETAILS_OPTIONS,
  FACIAL_EXPRESSIONS,
  SHIRT_CATALOG,
  COAT_CATALOG,
  BOTTOM_CATALOG,
  SHOE_CATALOG,
  DRESS_CATALOG,
  DressCategoryId,
  AGE_GROUPS,
  getAgeGroupProfile,
  BODY_HEIGHTS,
  getBodyHeightProfile,
  BODY_BUILDS,
  getBodyBuildProfile,
  EYELASH_STYLES,
  EYESHADOW_STYLES,
  LIPSTICK_FINISHES,
  FEMININE_MAKEUP_PRESETS,
  CharacterGender,
  FacialExpressionId,
} from '../../character/CharacterCustomizationTypes';

export interface CharacterCreatorStudioProps {
  onClose?: () => void;
  isModal?: boolean;
}

const SKIN_TONES = [
  { label: 'Muito Claro', tone: '#ffe0bd', undertone: '#e8b896' },
  { label: 'Claro Natural', tone: '#f3c79a', undertone: '#d9a372' },
  { label: 'Dourado Médio', tone: '#e0ac69', undertone: '#c68642' },
  { label: 'Bronzeado', tone: '#c68642', undertone: '#9e5e2e' },
  { label: 'Moreno Escuro', tone: '#8d5524', undertone: '#623512' },
  { label: 'Ébano Profundo', tone: '#4a2c11', undertone: '#2f1807' },
];

// 21 Cores Oficiais de Cabelo Hytale (Paleta Canônica da Imagem Oficial)
const HAIR_COLORS = [
  '#1c1d22', // 1. Preto Meia-Noite
  '#321e17', // 2. Chocolate Escuro
  '#5b2416', // 3. Castanho Acobreado
  '#78421c', // 4. Bronze Terroso
  '#b37b2d', // 5. Loiro Dourado Mel
  '#a38f65', // 6. Loiro Cinza Médio
  '#cbb58c', // 7. Loiro Platinado Creme
  '#dcb137', // 8. Amarelo Solar Dourado
  '#7a808d', // 9. Grisalho Prateado
  '#91887e', // 10. Taupe / Cinza Carvalho
  '#d5dde6', // 11. Branco Gelo / Alvo
  '#631b20', // 12. Borgonha Profundo
  '#9e1a1a', // 13. Vermelho Carmesim
  '#cb4b16', // 14. Laranja Flamejante
  '#15803d', // 15. Verde Esmeralda Folha
  '#0e7490', // 16. Azul Turquesa / Ciano
  '#1d4ed8', // 17. Azul Safira Real
  '#7dd3fc', // 18. Azul Geada / Celeste
  '#581c87', // 19. Roxo Imperial
  '#9d174d', // 20. Rosa Magenta Vívido
  '#f472b6', // 21. Rosa Pastel Sakura
];

const EYE_COLORS = [
  '#4a3728', '#2563eb', '#059669', '#15803d', '#7c3aed',
  '#b45309', '#0891b2', '#18181b', '#dc2626', '#eab308'
];

const LIP_COLORS = [
  '#b26b6b', '#d4747e', '#e11d48', '#991b1b', '#831843', '#be123c', '#9a3412', '#78350f', '#4c0519'
];

const EYESHADOW_COLORS = [
  '#f5d0c5', '#f472b6', '#d8b4fe', '#d6a27b', '#eab308', '#7e22ce', '#0ea5e9', '#10b981', '#27272a'
];

const BLUSH_COLORS = [
  '#f47286', '#fb7185', '#f9a8d4', '#fb923c', '#e11d48', '#be185d'
];

const PRESET_CLOTH_COLORS = [
  '#dc2626', '#ea580c', '#f59e0b', '#16a34a', '#059669',
  '#0284c7', '#2563eb', '#7c3aed', '#db2777', '#18181b',
  '#4b5563', '#94a3b8', '#cbd5e1', '#f3f4f6', '#450a0a', '#581c87'
];

export function CharacterCreatorStudio({ onClose, isModal = false }: CharacterCreatorStudioProps) {
  const currentAppearance = usePlayerStore(s => s.characterAppearance);
  const setCharacterAppearance = usePlayerStore(s => s.setCharacterAppearance);
  const autoSaveWorld = useWorldStore(s => s.autoSaveWorld);

  const [appearance, setAppearance] = useState<CharacterAppearanceConfig>(() => ({
    ...DEFAULT_CHARACTER_APPEARANCE,
    ...(currentAppearance || {}),
    headwear: 'none',
    accessories: [],
  }));

  const [activeTab, setActiveTab] = useState<'face' | 'hair' | 'clothes' | 'animation'>('face');
  const [dressCategoryFilter, setDressCategoryFilter] = useState<DressCategoryId>('all');
  const [previewPose, setPreviewPose] = useState<'idle' | 'walk' | 'run' | 'jump_standing' | 'jump_walk' | 'jump_run'>('idle');
  const [expressionOverride, setExpressionOverride] = useState<FacialExpressionId>(
    () => (currentAppearance?.expressionMode as FacialExpressionId) || 'auto'
  );
  const [exprBarFilter, setExprBarFilter] = useState<'base' | 'emotion' | 'speech'>('emotion');
  const [isSpeakingPreview, setIsSpeakingPreview] = useState(false);
  const [speechPreviewViseme, setSpeechPreviewViseme] = useState<FacialExpressionId>('speech_a');
  const [eyeGazeMode, setEyeGazeMode] = useState<'auto' | 'manual'>(
    () => currentAppearance?.eyeGazeMode || 'auto'
  );
  const [eyeGazeX, setEyeGazeX] = useState<number>(() => currentAppearance?.eyeGazeX ?? 0);
  const [eyeGazeY, setEyeGazeY] = useState<number>(() => currentAppearance?.eyeGazeY ?? 0);
  const [isDraggingGaze, setIsDraggingGaze] = useState(false);
  const [hasHeterochromia, setHasHeterochromia] = useState<boolean>(() => {
    return Boolean(
      appearance.heterochromiaRightEyeHex &&
      appearance.heterochromiaRightEyeHex !== appearance.eyeColorHex
    );
  });
  const [notification, setNotification] = useState<string | null>(null);
  const [hairCategoryFilter, setHairCategoryFilter] = useState<string>('all');
  const [hairSearchQuery, setHairSearchQuery] = useState<string>('');

  useEffect(() => {
    if (!isSpeakingPreview) return;
    const sequence: FacialExpressionId[] = [
      'speech_mbp', 'speech_a', 'speech_tdn', 'speech_e',
      'speech_sz', 'speech_i', 'speech_fv', 'speech_o',
      'speech_chj', 'speech_u', 'speech_kg', 'speech_a',
      'speech_tdn', 'speech_o', 'speech_mbp', 'speech_e',
    ];
    let idx = 0;
    setSpeechPreviewViseme(sequence[0]);
    const timer = window.setInterval(() => {
      idx = (idx + 1) % sequence.length;
      setSpeechPreviewViseme(sequence[idx]);
    }, 155);
    return () => window.clearInterval(timer);
  }, [isSpeakingPreview]);

  const effectiveExpression: FacialExpressionId = isSpeakingPreview
    ? speechPreviewViseme
    : expressionOverride;

  const selectExpression = (id: FacialExpressionId) => {
    setIsSpeakingPreview(false);
    setExpressionOverride(id);
    handleUpdate('expressionMode', id);
  };

  const setManualGaze = (rawX: number, rawY: number) => {
    let gx = Math.max(-1, Math.min(1, rawX));
    let gy = Math.max(-1, Math.min(1, rawY));
    const len = Math.hypot(gx, gy);
    if (len > 1) {
      gx /= len;
      gy /= len;
    }
    const rx = Math.round(gx * 100) / 100;
    const ry = Math.round(gy * 100) / 100;
    setEyeGazeMode('manual');
    setEyeGazeX(rx);
    setEyeGazeY(ry);
    setAppearance(prev => ({
      ...prev,
      eyeGazeMode: 'manual',
      eyeGazeX: rx,
      eyeGazeY: ry,
    }));
  };

  const setAutoGaze = () => {
    setEyeGazeMode('auto');
    setEyeGazeX(0);
    setEyeGazeY(0);
    setAppearance(prev => ({
      ...prev,
      eyeGazeMode: 'auto',
      eyeGazeX: 0,
      eyeGazeY: 0,
    }));
  };

  const handleGazePadPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    setManualGaze(nx, ny);
  };

  const filteredHairStyles = useMemo(() => {
    return HAIR_STYLES.filter((style) => {
      if (hairCategoryFilter !== 'all' && style.category && style.category !== hairCategoryFilter) {
        return false;
      }
      if (hairSearchQuery.trim()) {
        const q = hairSearchQuery.toLowerCase().trim();
        return style.name.toLowerCase().includes(q) || style.id.toLowerCase().includes(q);
      }
      return true;
    });
  }, [hairCategoryFilter, hairSearchQuery]);

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 2500);
  };

  const handleUpdate = (field: keyof CharacterAppearanceConfig, value: any) => {
    setAppearance(prev => ({ ...prev, [field]: value }));
  };

  const toggleSkinDetail = (detailId: string) => {
    setAppearance(prev => {
      const current = prev.skinDetails || [];
      const has = current.some(d => (typeof d === 'string' ? d === detailId : d?.id === detailId));
      const next = has
        ? current.filter(d => (typeof d === 'string' ? d !== detailId : d?.id !== detailId))
        : [...current, detailId];
      return { ...prev, skinDetails: next };
    });
  };

  const isDetailSelected = (detailId: string) => {
    const current = appearance.skinDetails || [];
    return current.some(d => (typeof d === 'string' ? d === detailId : d?.id === detailId));
  };

  const handleSave = () => {
    setCharacterAppearance(appearance);
    autoSaveWorld();
    showNotification('Aparência salva com sucesso!');
    setTimeout(() => {
      onClose?.();
    }, 400);
  };

  const handleReset = () => {
    setIsSpeakingPreview(false);
    setAppearance({ ...DEFAULT_CHARACTER_APPEARANCE });
    setHasHeterochromia(false);
    setExpressionOverride((DEFAULT_CHARACTER_APPEARANCE.expressionMode as FacialExpressionId) || 'auto');
    setEyeGazeMode('auto');
    setEyeGazeX(0);
    setEyeGazeY(0);
    showNotification('Aparência redefinida para o padrão.');
  };

  const handleRandomizeFace = () => {
    const randomItem = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const randomEye = randomItem(EYE_STYLES).id;
    const randomEyebrow = randomItem(EYEBROW_STYLES).id;
    const randomNose = randomItem(NOSE_STYLES).id;
    const randomMouth = randomItem(MOUTH_STYLES).id;
    const randomEyeColor = randomItem(EYE_COLORS);
    const randomHetero = Math.random() < 0.25 ? randomItem(EYE_COLORS) : randomEyeColor;
    const randomLip = randomItem(LIP_COLORS);

    setAppearance(prev => ({
      ...prev,
      eyeStyle: randomEye,
      eyebrowStyle: randomEyebrow,
      noseStyle: randomNose,
      mouthStyle: randomMouth,
      eyeColorHex: randomEyeColor,
      heterochromiaRightEyeHex: randomHetero,
      lipColorHex: randomLip,
    }));
    setHasHeterochromia(randomEyeColor !== randomHetero);
    showNotification('Rosto sorteado (+430.000 combinações possíveis)!');
  };

  const switchGender = (nextGender: CharacterGender) => {
    if (nextGender === 'female') {
      setAppearance(prev => ({
        ...prev,
        gender: 'female',
        headwear: 'none',
        accessories: [],
        beardStyle: 'none',
        bustSize: prev.bustSize !== undefined ? prev.bustSize : 0.55,
        hairStyle:
          !prev.hairStyle || prev.hairStyle === DEFAULT_CHARACTER_APPEARANCE.hairStyle
            ? 'long_wavy_siren'
            : prev.hairStyle,
        eyebrowStyle:
          !prev.eyebrowStyle || prev.eyebrowStyle === DEFAULT_CHARACTER_APPEARANCE.eyebrowStyle
            ? 'arched_noble'
            : prev.eyebrowStyle,
        noseStyle:
          !prev.noseStyle || prev.noseStyle === DEFAULT_CHARACTER_APPEARANCE.noseStyle
            ? 'dainty_upturned'
            : prev.noseStyle,
        mouthStyle:
          !prev.mouthStyle || prev.mouthStyle === DEFAULT_CHARACTER_APPEARANCE.mouthStyle
            ? 'lip_gloss_rosy'
            : prev.mouthStyle,
        lipColorHex:
          !prev.lipColorHex || prev.lipColorHex === DEFAULT_CHARACTER_APPEARANCE.lipColorHex
            ? '#d4747e'
            : prev.lipColorHex,
        eyelashStyle:
          !prev.eyelashStyle || prev.eyelashStyle === 'natural'
            ? 'long_curved'
            : prev.eyelashStyle,
        eyeshadowStyle:
          !prev.eyeshadowStyle || prev.eyeshadowStyle === 'none'
            ? 'soft_shimmer'
            : prev.eyeshadowStyle,
        eyeshadowColorHex: prev.eyeshadowColorHex || '#f5d0c5',
        blushIntensity:
          prev.blushIntensity === undefined || prev.blushIntensity <= 0.12
            ? 0.38
            : prev.blushIntensity,
        blushColorHex: prev.blushColorHex || '#f47286',
        lipstickFinish:
          !prev.lipstickFinish || prev.lipstickFinish === 'natural'
            ? 'satin'
            : prev.lipstickFinish,
        dressStyle:
          (!prev.dressStyle || prev.dressStyle === 'none') &&
          prev.shirtStyle === DEFAULT_CHARACTER_APPEARANCE.shirtStyle
            ? 'dress_vaidoso_couture_ruffles'
            : prev.dressStyle,
        dressColorHex:
          (!prev.dressStyle || prev.dressStyle === 'none') &&
          prev.shirtStyle === DEFAULT_CHARACTER_APPEARANCE.shirtStyle
            ? '#db2777'
            : prev.dressColorHex,
        dressSecondaryHex:
          (!prev.dressStyle || prev.dressStyle === 'none') &&
          prev.shirtStyle === DEFAULT_CHARACTER_APPEARANCE.shirtStyle
            ? '#fbcfe8'
            : prev.dressSecondaryHex,
        shirtStyle:
          prev.shirtStyle === DEFAULT_CHARACTER_APPEARANCE.shirtStyle
            ? 'modern_fitted_blouse'
            : prev.shirtStyle,
        shirtColorHex:
          prev.shirtColorHex === DEFAULT_CHARACTER_APPEARANCE.shirtColorHex
            ? '#f43f5e'
            : prev.shirtColorHex,
        shirtSecondaryHex:
          prev.shirtSecondaryHex === DEFAULT_CHARACTER_APPEARANCE.shirtSecondaryHex
            ? '#fbcfe8'
            : prev.shirtSecondaryHex,
        bottomStyle:
          prev.bottomStyle === DEFAULT_CHARACTER_APPEARANCE.bottomStyle
            ? 'flared_midi_skirt'
            : prev.bottomStyle,
        bottomColorHex:
          prev.bottomColorHex === DEFAULT_CHARACTER_APPEARANCE.bottomColorHex
            ? '#be185d'
            : prev.bottomColorHex,
        bottomSecondaryHex:
          prev.bottomSecondaryHex === DEFAULT_CHARACTER_APPEARANCE.bottomSecondaryHex
            ? '#f9a8d4'
            : prev.bottomSecondaryHex,
        shoeStyle:
          prev.shoeStyle === DEFAULT_CHARACTER_APPEARANCE.shoeStyle
            ? 'princess_glass_heels'
            : prev.shoeStyle,
        shoeColorHex:
          prev.shoeStyle === DEFAULT_CHARACTER_APPEARANCE.shoeStyle
            ? '#ec4899'
            : prev.shoeColorHex,
        shoeSoleHex:
          prev.shoeStyle === DEFAULT_CHARACTER_APPEARANCE.shoeStyle
            ? '#fef08a'
            : prev.shoeSoleHex,
      }));
      showNotification('Modo Feminino ativado!');
    } else {
      const currentShirtFem = SHIRT_CATALOG.find(s => s.id === appearance.shirtStyle)?.category === 'feminine';
      const currentBottomFem = BOTTOM_CATALOG.find(b => b.id === appearance.bottomStyle)?.category === 'feminine';
      const currentShoeFem = SHOE_CATALOG.find(s => s.id === appearance.shoeStyle)?.category === 'feminine';
      setAppearance(prev => ({
        ...prev,
        gender: 'male',
        headwear: 'none',
        accessories: [],
        dressStyle: 'none',
        shirtStyle: currentShirtFem ? DEFAULT_CHARACTER_APPEARANCE.shirtStyle : prev.shirtStyle,
        shirtColorHex: currentShirtFem ? DEFAULT_CHARACTER_APPEARANCE.shirtColorHex : prev.shirtColorHex,
        shirtSecondaryHex: currentShirtFem ? DEFAULT_CHARACTER_APPEARANCE.shirtSecondaryHex : prev.shirtSecondaryHex,
        bottomStyle: currentBottomFem ? DEFAULT_CHARACTER_APPEARANCE.bottomStyle : prev.bottomStyle,
        bottomColorHex: currentBottomFem ? DEFAULT_CHARACTER_APPEARANCE.bottomColorHex : prev.bottomColorHex,
        bottomSecondaryHex: currentBottomFem ? DEFAULT_CHARACTER_APPEARANCE.bottomSecondaryHex : prev.bottomSecondaryHex,
        shoeStyle: currentShoeFem ? DEFAULT_CHARACTER_APPEARANCE.shoeStyle : prev.shoeStyle,
        shoeColorHex: currentShoeFem ? DEFAULT_CHARACTER_APPEARANCE.shoeColorHex : prev.shoeColorHex,
        shoeSoleHex: currentShoeFem ? DEFAULT_CHARACTER_APPEARANCE.shoeSoleHex : prev.shoeSoleHex,
        eyelashStyle: prev.eyelashStyle === 'long_curved' ? 'natural' : prev.eyelashStyle,
        eyelinerEnabled: false,
        eyeshadowStyle: 'none',
        blushIntensity: 0.10,
        lipstickFinish: 'natural',
      }));
      showNotification('Modo Masculino ativado!');
    }
  };

  const applyMakeupPreset = (presetId: string) => {
    const preset = FEMININE_MAKEUP_PRESETS.find(p => p.id === presetId);
    if (!preset) return;
    setAppearance(prev => ({
      ...prev,
      eyelashStyle: preset.eyelashStyle,
      eyelinerEnabled: preset.eyelinerEnabled,
      eyeshadowStyle: preset.eyeshadowStyle,
      eyeshadowColorHex: preset.eyeshadowColorHex,
      blushIntensity: preset.blushIntensity,
      blushColorHex: preset.blushColorHex,
      lipstickFinish: preset.lipstickFinish,
      lipColorHex: preset.lipColorHex,
    }));
    showNotification(`Maquiagem "${preset.name}" aplicada!`);
  };

  const handleRandomizeCharacter = (forcedGender?: CharacterGender) => {
    const randomItem = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const randomTone = randomItem(SKIN_TONES);
    const chosenGender: CharacterGender = forcedGender || (Math.random() < 0.5 ? 'female' : 'male');
    const isFemale = chosenGender === 'female';
    const femHairPool = HAIR_STYLES.filter(
      h => h.category === 'femininos' || h.category === 'longos' || h.category === 'trancas' || h.category === 'coques'
    );
    const femMakeup = randomItem(FEMININE_MAKEUP_PRESETS);
    const femShirts = SHIRT_CATALOG.filter(s => s.category === 'feminine');
    const mascShirts = SHIRT_CATALOG.filter(s => s.category !== 'feminine');
    const femBottoms = BOTTOM_CATALOG.filter(b => b.category === 'feminine');
    const mascBottoms = BOTTOM_CATALOG.filter(b => b.category !== 'feminine');
    const femShoes = SHOE_CATALOG.filter(s => s.category === 'feminine');
    const mascShoes = SHOE_CATALOG.filter(s => s.category !== 'feminine');
    const dressPool = DRESS_CATALOG.filter(d => d.id !== 'none');
    const pickedDress = isFemale && Math.random() < 0.72 ? randomItem(dressPool) : null;
    const pickedShirt = isFemale ? randomItem(femShirts) : randomItem(mascShirts);
    const pickedCoat = isFemale ? COAT_CATALOG[0] : (Math.random() < 0.45 ? randomItem(COAT_CATALOG) : COAT_CATALOG[0]);
    const pickedBottom = isFemale ? randomItem(femBottoms) : randomItem(mascBottoms);
    const pickedShoe = isFemale ? randomItem(femShoes) : randomItem(mascShoes);
    const femBrows = EYEBROW_STYLES.filter(
      b => b.id.includes('arched') || b.id.includes('curved') || b.id.includes('thin') || b.id.includes('soft') || b.id.includes('ombre')
    );
    const femNoses = NOSE_STYLES.filter(
      n => n.id === 'button_cute' || n.id === 'pixie_petite' || n.id === 'dainty_upturned' || n.id === 'elf_slender_bridge' || n.id === 'straight_noble'
    );
    const femMouths = MOUTH_STYLES.filter(
      m => m.id.includes('lips') || m.id.includes('lipstick') || m.id.includes('gloss') || m.id.includes('cupids') || m.id.includes('smile') || m.id.includes('pout')
    );

    const randomized: CharacterAppearanceConfig = {
      ...DEFAULT_CHARACTER_APPEARANCE,
      gender: chosenGender,
      bustSize: isFemale ? Math.round((0.20 + Math.random() * 0.76) * 20) / 20 : 0.55,
      skinToneHex: randomTone.tone,
      skinUndertoneHex: randomTone.undertone,
      hairStyle: isFemale ? randomItem(femHairPool).id : randomItem(HAIR_STYLES).id,
      hairColorHex: randomItem(HAIR_COLORS),
      hairHighlightHex: randomItem(HAIR_COLORS),
      beardStyle: isFemale ? 'none' : randomItem(BEARD_STYLES).id,
      beardColorHex: randomItem(HAIR_COLORS),
      eyeStyle: randomItem(EYE_STYLES).id,
      eyebrowStyle: isFemale ? randomItem(femBrows).id : randomItem(EYEBROW_STYLES).id,
      noseStyle: isFemale ? randomItem(femNoses).id : randomItem(NOSE_STYLES).id,
      mouthStyle: isFemale ? randomItem(femMouths).id : randomItem(MOUTH_STYLES).id,
      eyeColorHex: randomItem(EYE_COLORS),
      heterochromiaRightEyeHex: randomItem(EYE_COLORS),
      lipColorHex: isFemale ? femMakeup.lipColorHex : randomItem(LIP_COLORS),
      eyelashStyle: isFemale ? femMakeup.eyelashStyle : 'natural',
      eyelinerEnabled: isFemale ? femMakeup.eyelinerEnabled : false,
      eyeshadowStyle: isFemale ? femMakeup.eyeshadowStyle : 'none',
      eyeshadowColorHex: femMakeup.eyeshadowColorHex,
      blushIntensity: isFemale ? femMakeup.blushIntensity : 0.10,
      blushColorHex: femMakeup.blushColorHex,
      lipstickFinish: isFemale ? femMakeup.lipstickFinish : 'natural',
      dressStyle: pickedDress ? pickedDress.id : 'none',
      dressColorHex: pickedDress ? pickedDress.defaultColor : '#be185d',
      dressSecondaryHex: pickedDress ? pickedDress.defaultSecondary : '#fde047',
      shirtStyle: pickedShirt.id,
      shirtColorHex: pickedShirt.defaultColor || randomItem(PRESET_CLOTH_COLORS),
      shirtSecondaryHex: pickedShirt.defaultSecondary || randomItem(PRESET_CLOTH_COLORS),
      coatStyle: pickedCoat.id,
      coatColorHex: pickedCoat.defaultColor || randomItem(PRESET_CLOTH_COLORS),
      coatSecondaryHex: pickedCoat.defaultSecondary || randomItem(PRESET_CLOTH_COLORS),
      bottomStyle: pickedBottom.id,
      bottomColorHex: pickedBottom.defaultColor || randomItem(PRESET_CLOTH_COLORS),
      bottomSecondaryHex: pickedBottom.defaultSecondary || randomItem(PRESET_CLOTH_COLORS),
      shoeStyle: pickedShoe.id,
      shoeColorHex: pickedShoe.defaultColor || randomItem(PRESET_CLOTH_COLORS),
      shoeSoleHex: pickedShoe.defaultSecondary || '#fef08a',
      headwear: 'none',
      accessories: [],
      expressionMode: 'auto',
      eyeGazeMode: 'auto',
      eyeGazeX: 0,
      eyeGazeY: 0,
      ageGroup: randomItem(AGE_GROUPS).id,
      bodyHeight: randomItem(BODY_HEIGHTS).id,
      bodyBuild: randomItem(BODY_BUILDS).id,
    };
    setAppearance(randomized);
    setExpressionOverride('auto');
    setEyeGazeMode('auto');
    setEyeGazeX(0);
    setEyeGazeY(0);
    showNotification(isFemale ? 'Personagem feminina sorteada!' : 'Personagem aleatório gerado!');
  };

  const handleRandomize = () => handleRandomizeCharacter();

  return (
    <div className={`fixed inset-0 z-50 flex flex-col bg-slate-950 text-slate-100 ${isModal ? 'p-2 sm:p-6' : 'p-0'}`}>
      {/* Studio Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-slate-900/90 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-gradient-to-br from-amber-500 to-rose-600 rounded-xl text-white shadow-lg">
            <User size={20} />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              Estúdio de Personagem 3D
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                Personalização & Animações
              </span>
            </h1>
            <p className="text-xs text-slate-400 hidden sm:block">
              Peças modeladas em 3D, expressões faciais, olhos, nariz, boca, roupas e animações fluidas
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleRandomize}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700 transition cursor-pointer"
            title="Gerar combinações aleatórias"
          >
            <Shuffle size={14} className="text-amber-400" />
            <span className="hidden sm:inline">Aleatório</span>
          </button>

          <button
            onClick={handleReset}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700 transition cursor-pointer"
            title="Voltar para a aparência padrão"
          >
            <RotateCcw size={14} />
            <span className="hidden sm:inline">Padrão</span>
          </button>

          <button
            onClick={handleSave}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg shadow-lg shadow-emerald-900/40 border border-emerald-400/30 transition cursor-pointer"
          >
            <Check size={15} />
            <span>Salvar & Aplicar</span>
          </button>

          {onClose && (
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
              title="Fechar"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Main Studio Body: 3D Viewport on Left, Customization Inspector on Right */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden relative">
        {/* Left 3D Interactive Character Viewport */}
        <div className="flex-1 relative bg-gradient-to-b from-slate-900 to-slate-950 flex flex-col min-h-[300px]">
          <Canvas
            camera={{ position: [0, 1.25, 2.95], fov: 42 }}
            shadows
            className="w-full h-full cursor-grab active:cursor-grabbing"
          >
            <ambientLight intensity={1.15} />
            <directionalLight
              position={[3, 5, 4]}
              intensity={1.8}
              castShadow
              shadow-mapSize-width={1024}
              shadow-mapSize-height={1024}
            />
            <directionalLight position={[-3, 3, -3]} intensity={0.65} />
            <pointLight position={[0, 2.2, 1.5]} intensity={0.5} />

            <group position={[0, -0.65, 0]}>
              <Character
                isMoving={previewPose === 'walk' || previewPose === 'run'}
                isCrouching={false}
                appearanceOverride={appearance}
                previewPose={previewPose}
                expressionOverride={effectiveExpression}
                eyeGazeOverride={{ mode: eyeGazeMode, x: eyeGazeX, y: eyeGazeY }}
              />
            </group>

            {/* Pedestal platform */}
            <mesh position={[0, -0.68, 0]} receiveShadow>
              <cylinderGeometry args={[0.9, 1.0, 0.08, 32]} />
              <meshStandardMaterial color="#1e293b" roughness={0.7} metalness={0.2} />
            </mesh>
            <mesh position={[0, -0.73, 0]}>
              <cylinderGeometry args={[1.05, 1.15, 0.06, 32]} />
              <meshStandardMaterial color="#0f172a" roughness={0.9} />
            </mesh>

            <OrbitControls
              enablePan={false}
              minDistance={1.2}
              maxDistance={4.8}
              minPolarAngle={Math.PI * 0.15}
              maxPolarAngle={Math.PI * 0.58}
              target={[0, 0.52, 0]}
            />
          </Canvas>

          {/* Quick Floating Facial Expression Viewer Bar */}
          <div className="absolute top-3 left-1/2 -translate-x-1/2 max-w-[96%] bg-slate-900/95 border border-slate-700/80 rounded-xl px-2.5 py-1.5 shadow-2xl flex flex-col gap-1.5 z-10">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono flex items-center gap-1 pr-1">
                  <Smile size={12} className="text-amber-400" /> Expressão:
                </span>
                {(
                  [
                    { id: 'base', label: 'Base' },
                    { id: 'emotion', label: 'Microexpressões' },
                    { id: 'speech', label: 'Fala (Vogais/Cons.)' },
                  ] as const
                ).map(cat => (
                  <button
                    key={cat.id}
                    onClick={() => setExprBarFilter(cat.id)}
                    className={`px-2 py-0.5 text-[10px] font-bold rounded-md transition cursor-pointer ${
                      exprBarFilter === cat.id
                        ? 'bg-slate-700 text-amber-300 border border-amber-500/40'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setIsSpeakingPreview(prev => !prev)}
                className={`flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-md transition cursor-pointer shrink-0 ${
                  isSpeakingPreview
                    ? 'bg-rose-600 text-white shadow'
                    : 'bg-emerald-600/80 hover:bg-emerald-500 text-white'
                }`}
                title="Simular sequência contínua de vogais e consoantes"
              >
                {isSpeakingPreview ? <Square size={10} /> : <Volume2 size={11} />}
                {isSpeakingPreview ? 'Parar Fala' : 'Simular Fala'}
              </button>
            </div>
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {FACIAL_EXPRESSIONS.filter(e => e.category === exprBarFilter).map(expr => {
                const shortLabel = expr.shortLabel || expr.name.split(' / ')[0];
                const isSelected = !isSpeakingPreview && expressionOverride === expr.id;
                const isLiveSpeech = isSpeakingPreview && speechPreviewViseme === expr.id;
                return (
                  <button
                    key={expr.id}
                    onClick={() => selectExpression(expr.id)}
                    title={expr.name}
                    className={`px-2 py-1 text-[11px] font-bold rounded-lg transition whitespace-nowrap cursor-pointer shrink-0 ${
                      isSelected || isLiveSpeech
                        ? 'bg-amber-500 text-slate-950 shadow-md'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Floating Omnidirectional Eye Gaze Pad */}
          <div className="hidden sm:flex flex-col items-center gap-1.5 absolute top-24 left-3 bg-slate-900/90 border border-slate-700/80 rounded-2xl p-2.5 shadow-2xl z-10 w-[112px]">
            <div className="w-full flex items-center justify-between gap-1">
              <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider font-mono flex items-center gap-1">
                <Eye size={11} className="text-amber-400" /> Olhar
              </span>
              <button
                onClick={setAutoGaze}
                className={`px-1.5 py-0.5 text-[9px] font-bold rounded transition cursor-pointer ${
                  eyeGazeMode === 'auto'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
                title="Movimento ocular natural automático"
              >
                Auto
              </button>
            </div>
            <div
              onPointerDown={e => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setIsDraggingGaze(true);
                handleGazePadPointer(e);
              }}
              onPointerMove={e => {
                if (isDraggingGaze) handleGazePadPointer(e);
              }}
              onPointerUp={() => setIsDraggingGaze(false)}
              onPointerCancel={() => setIsDraggingGaze(false)}
              className="relative w-16 h-16 rounded-full bg-slate-950 border border-slate-700 cursor-crosshair touch-none select-none shadow-inner"
              title="Arraste para mover as pupilas (lados, cima, baixo e diagonais)"
            >
              <div className="absolute inset-x-2 top-1/2 h-px bg-slate-800 pointer-events-none" />
              <div className="absolute inset-y-2 left-1/2 w-px bg-slate-800 pointer-events-none" />
              <div
                className={`absolute w-3.5 h-3.5 rounded-full -translate-x-1/2 -translate-y-1/2 pointer-events-none transition-colors ${
                  eyeGazeMode === 'manual'
                    ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.85)] ring-2 ring-amber-200/70'
                    : 'bg-slate-500 ring-1 ring-slate-400/50'
                }`}
                style={{
                  left: `${50 + eyeGazeX * 36}%`,
                  top: `${50 + eyeGazeY * 36}%`,
                }}
              />
            </div>
            <button
              onClick={() => setManualGaze(0, 0)}
              className="w-full py-0.5 text-[9px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-md transition cursor-pointer"
            >
              Centralizar
            </button>
          </div>

          {/* Quick Floating Animation & Pose Selector Bar */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-slate-900 border border-slate-700/80 rounded-2xl px-3 py-1.5 shadow-2xl flex items-center gap-2 z-10">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono flex items-center gap-1">
              <Activity size={12} className="text-amber-400" /> Pose:
            </span>
            {(
              [
                { id: 'idle', label: 'Respiração' },
                { id: 'walk', label: 'Caminhar' },
                { id: 'run', label: 'Correr' },
                { id: 'jump_standing', label: 'Pulo Parado' },
                { id: 'jump_walk', label: 'Pulo Andando' },
                { id: 'jump_run', label: 'Pulo Correndo' },
              ] as const
            ).map(pose => (
              <button
                key={pose.id}
                onClick={() => setPreviewPose(pose.id)}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition whitespace-nowrap cursor-pointer ${
                  previewPose === pose.id
                    ? 'bg-amber-500 text-slate-950 shadow-md'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {pose.label}
              </button>
            ))}
          </div>
        </div>

        {/* Right Customization Inspector Panel */}
        <div className="w-full md:w-96 lg:w-[440px] bg-slate-900/95 border-t md:border-t-0 md:border-l border-slate-800 flex flex-col h-1/2 md:h-full overflow-hidden">
          {/* Tabs Navigation */}
          <div className="flex border-b border-slate-800 bg-slate-950/70 p-1.5 gap-1 overflow-x-auto">
            <button
              onClick={() => setActiveTab('face')}
              className={`flex-1 min-w-[70px] flex items-center justify-center gap-1 py-2 text-xs font-semibold rounded-lg transition cursor-pointer ${
                activeTab === 'face'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Eye size={13} />
              <span>Corpo/Rosto</span>
            </button>
            <button
              onClick={() => setActiveTab('hair')}
              className={`flex-1 min-w-[70px] flex items-center justify-center gap-1 py-2 text-xs font-semibold rounded-lg transition cursor-pointer ${
                activeTab === 'hair'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Scissors size={13} />
              <span>Cabelo</span>
            </button>
            <button
              onClick={() => setActiveTab('clothes')}
              className={`flex-1 min-w-[70px] flex items-center justify-center gap-1 py-2 text-xs font-semibold rounded-lg transition cursor-pointer ${
                activeTab === 'clothes'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Shirt size={13} />
              <span>Roupas</span>
            </button>
            <button
              onClick={() => setActiveTab('animation')}
              className={`flex-1 min-w-[70px] flex items-center justify-center gap-1 py-2 text-xs font-semibold rounded-lg transition cursor-pointer ${
                activeTab === 'animation'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Smile size={13} />
              <span>Expressões</span>
            </button>
          </div>

          {/* Tab Content Panels (Scrollable) */}
          <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs text-slate-200">
            {/* =============================================================== */}
            {/* TAB: ROSTO & CORPO (Eyes, Eyebrows, Noses, Mouths, Skin, Scars) */}
            {/* =============================================================== */}
            {activeTab === 'face' && (
              <>
                {/* 2000+ Combinations Badge & Quick Face Randomizer */}
                <div className="p-3 rounded-2xl bg-gradient-to-r from-amber-500/15 via-rose-500/15 to-purple-500/15 border border-amber-500/30 flex flex-col sm:flex-row items-center justify-between gap-2 shadow-lg">
                  <div>
                    <div className="flex items-center gap-1.5 font-bold text-amber-300 text-xs">
                      <Sparkles size={14} className="text-amber-400" />
                      Traços Faciais 2D Fixos & Nítidos
                    </div>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      +430.000 combinações únicas entre 32 olhos, 24 sobrancelhas, 20 narizes e 28 bocas desenhadas.
                    </p>
                  </div>
                  <button
                    onClick={handleRandomizeFace}
                    className="w-full sm:w-auto px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-xl shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Shuffle size={13} />
                    <span>Sortear Rosto</span>
                  </button>
                </div>

                {/* Gênero / Anatomia (Masculino / Feminino) + Gerador de Mulher */}
                <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-slate-200">Gênero & Traços Anatômicos</label>
                    <button
                      onClick={() => handleRandomizeCharacter('female')}
                      className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                    >
                      <Shuffle size={11} />
                      <span>Sortear Mulher</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => switchGender('male')}
                      className={`p-2.5 rounded-xl border font-bold text-xs transition cursor-pointer flex items-center justify-center gap-2 ${
                        (appearance.gender || 'male') === 'male'
                          ? 'border-amber-400 bg-amber-500/20 text-white shadow-sm'
                          : 'border-slate-800 bg-slate-900/60 hover:border-slate-700 text-slate-300'
                      }`}
                    >
                      <span>♂ Masculino</span>
                    </button>
                    <button
                      onClick={() => switchGender('female')}
                      className={`p-2.5 rounded-xl border font-bold text-xs transition cursor-pointer flex items-center justify-center gap-2 ${
                        appearance.gender === 'female'
                          ? 'border-rose-400 bg-rose-500/20 text-white shadow-sm'
                          : 'border-slate-800 bg-slate-900/60 hover:border-slate-700 text-slate-300'
                      }`}
                    >
                      <span>♀ Feminino</span>
                    </button>
                  </div>

                  {/* Controle de Tamanho dos Seios (quando Feminino) */}
                  {appearance.gender === 'female' && (
                    <div className="pt-2 border-t border-slate-800/80 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="font-bold text-rose-200 text-[11px]">Tamanho dos Seios</label>
                        <span className="text-[11px] font-mono text-rose-300 font-bold">
                          {Math.round((appearance.bustSize ?? 0.55) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={appearance.bustSize ?? 0.55}
                        onChange={e => handleUpdate('bustSize', parseFloat(e.target.value))}
                        className="w-full accent-rose-400 bg-slate-800 h-1.5 rounded-lg cursor-pointer"
                      />
                      <div className="grid grid-cols-5 gap-1">
                        {[
                          { label: 'Discreto', val: 0.15 },
                          { label: 'Pequeno', val: 0.35 },
                          { label: 'Médio', val: 0.55 },
                          { label: 'Grande', val: 0.78 },
                          { label: 'Volumoso', val: 1.0 },
                        ].map(opt => {
                          const active = Math.abs((appearance.bustSize ?? 0.55) - opt.val) < 0.06;
                          return (
                            <button
                              key={opt.label}
                              onClick={() => handleUpdate('bustSize', opt.val)}
                              className={`py-1 px-1 rounded-lg border text-[10px] font-semibold transition cursor-pointer ${
                                active
                                  ? 'border-rose-400 bg-rose-500/25 text-white'
                                  : 'border-slate-800 bg-slate-900/70 hover:border-slate-700 text-slate-400'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Estatura (Tamanho do Corpo) */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="font-bold text-slate-300">Estatura / Tamanho do Corpo</label>
                    <span className="text-[10px] text-amber-400 font-mono">
                      {getBodyHeightProfile(appearance.bodyHeight).label} ({Math.round(getBodyHeightProfile(appearance.bodyHeight).heightScale * 100)}%)
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {BODY_HEIGHTS.map(h => {
                      const currentHeight = appearance.bodyHeight || 'medium';
                      const isSelected = currentHeight === h.id;
                      return (
                        <button
                          key={h.id}
                          onClick={() => handleUpdate('bodyHeight', h.id)}
                          className={`p-2 rounded-xl border transition text-left cursor-pointer ${
                            isSelected
                              ? 'border-amber-400 bg-amber-500/20 text-white shadow-sm'
                              : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-300'
                          }`}
                        >
                          <div className="font-bold text-xs">{h.label}</div>
                          <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                            {h.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Biotipo / Formato do Corpo (Combinável com qualquer estatura) */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="font-bold text-slate-300">Formato do Corpo (Biotipo)</label>
                    <span className="text-[10px] text-amber-400 font-mono">
                      {getBodyHeightProfile(appearance.bodyHeight).label} • {getBodyBuildProfile(appearance.bodyBuild).label}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {BODY_BUILDS.map(b => {
                      const currentBuild = appearance.bodyBuild || 'standard';
                      const isSelected = currentBuild === b.id;
                      return (
                        <button
                          key={b.id}
                          onClick={() => handleUpdate('bodyBuild', b.id)}
                          className={`p-2 rounded-xl border transition text-left cursor-pointer ${
                            isSelected
                              ? 'border-amber-400 bg-amber-500/20 text-white shadow-sm'
                              : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-300'
                          }`}
                        >
                          <div className="font-bold text-xs">{b.label}</div>
                          <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                            {b.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Faixa Etária & Envelhecimento Físico */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="font-bold text-slate-300">Faixa Etária (Idade)</label>
                    <span className="text-[10px] text-amber-400 font-mono">
                      {getAgeGroupProfile(appearance.ageGroup).subtitle}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {AGE_GROUPS.map(group => {
                      const currentAge = appearance.ageGroup || '18-25';
                      const isSelected = currentAge === group.id;
                      return (
                        <button
                          key={group.id}
                          onClick={() => handleUpdate('ageGroup', group.id)}
                          className={`p-2 rounded-xl border transition text-left cursor-pointer ${
                            isSelected
                              ? 'border-amber-400 bg-amber-500/20 text-white shadow-sm'
                              : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-300'
                          }`}
                        >
                          <div className="font-bold text-xs">{group.label} anos</div>
                          <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                            {group.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {(() => {
                    const prof = getAgeGroupProfile(appearance.ageGroup);
                    const wrinklePct = Math.round(prof.wrinkleLevel * 100);
                    const curveDeg = Math.round((prof.spineCurve * 180) / Math.PI);
                    const runPct = Math.round(prof.sprintAnimMult * 100);
                    return (
                      <div className="mt-2 px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800/90 flex items-center justify-between text-[10px] text-slate-400">
                        <span>Rugas: <strong className="text-amber-300">{wrinklePct}%</strong></span>
                        <span>Curvatura: <strong className="text-amber-300">{curveDeg}°</strong></span>
                        <span>Corrida: <strong className={runPct < 100 ? 'text-rose-300' : 'text-emerald-300'}>{runPct}%</strong></span>
                      </div>
                    );
                  })()}
                </div>

                {/* Tom de Pele */}
                <div>
                  <label className="block font-bold text-slate-300 mb-2">Tom de Pele & Subtom</label>
                  <div className="grid grid-cols-3 gap-2">
                    {SKIN_TONES.map(item => {
                      const isSelected = appearance.skinToneHex === item.tone;
                      return (
                        <button
                          key={item.tone}
                          onClick={() => {
                            handleUpdate('skinToneHex', item.tone);
                            handleUpdate('skinUndertoneHex', item.undertone);
                          }}
                          className={`flex items-center gap-2 p-2 rounded-xl border transition text-left cursor-pointer ${
                            isSelected
                              ? 'border-amber-400 bg-amber-500/15 text-white'
                              : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-300'
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-full border border-black/30 shadow-inner flex-shrink-0"
                            style={{ backgroundColor: item.tone }}
                          />
                          <span className="text-[11px] truncate font-medium">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Estilos de Sobrancelhas */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="font-bold text-slate-300">Desenho das Sobrancelhas</label>
                    <span className="text-[10px] text-amber-400 font-mono">{EYEBROW_STYLES.length} Estilos</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                    {EYEBROW_STYLES.map(style => (
                      <button
                        key={style.id}
                        onClick={() => handleUpdate('eyebrowStyle', style.id)}
                        className={`p-2.5 rounded-xl border text-left font-medium transition cursor-pointer ${
                          (appearance.eyebrowStyle || 'classic_medium') === style.id
                            ? 'border-amber-400 bg-amber-500/20 text-white shadow-sm'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-300'
                        }`}
                      >
                        {style.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Estilos de Olhos */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="font-bold text-slate-300">Desenho Fixo dos Olhos</label>
                    <span className="text-[10px] text-amber-400 font-mono">{EYE_STYLES.length} Estilos</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
                    {EYE_STYLES.map(style => (
                      <button
                        key={style.id}
                        onClick={() => handleUpdate('eyeStyle', style.id)}
                        className={`p-2.5 rounded-xl border text-left font-medium transition cursor-pointer ${
                          (appearance.eyeStyle || 'classic_almond') === style.id
                            ? 'border-amber-400 bg-amber-500/20 text-white shadow-sm'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-300'
                        }`}
                      >
                        {style.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Cor dos Olhos */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="font-bold text-slate-300">
                      Cor dos Olhos {hasHeterochromia ? '(Olho Esquerdo)' : ''}
                    </label>
                    <button
                      onClick={() => {
                        const next = !hasHeterochromia;
                        setHasHeterochromia(next);
                        if (!next) {
                          handleUpdate('heterochromiaRightEyeHex', appearance.eyeColorHex);
                        }
                      }}
                      className={`text-[10px] font-mono px-2 py-0.5 rounded border transition cursor-pointer ${
                        hasHeterochromia
                          ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                          : 'border-slate-700 bg-slate-800 text-slate-400'
                      }`}
                    >
                      Heterocromia (Olhos Diferentes)
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2 items-center">
                    {EYE_COLORS.map(color => (
                      <button
                        key={color}
                        onClick={() => {
                          handleUpdate('eyeColorHex', color);
                          if (!hasHeterochromia) {
                            handleUpdate('heterochromiaRightEyeHex', color);
                          }
                        }}
                        className={`w-7 h-7 rounded-full border-2 transition transform hover:scale-110 cursor-pointer ${
                          appearance.eyeColorHex === color ? 'border-amber-400 ring-2 ring-amber-400/40 scale-105' : 'border-slate-700'
                        }`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                    <input
                      type="color"
                      value={appearance.eyeColorHex || '#4a3728'}
                      onChange={e => {
                        handleUpdate('eyeColorHex', e.target.value);
                        if (!hasHeterochromia) {
                          handleUpdate('heterochromiaRightEyeHex', e.target.value);
                        }
                      }}
                      className="w-7 h-7 rounded-lg cursor-pointer bg-transparent border-0"
                    />
                  </div>
                </div>

                {/* Heterocromia: Cor do Olho Direito */}
                {hasHeterochromia && (
                  <div className="p-3 rounded-xl bg-amber-950/20 border border-amber-500/30">
                    <label className="block font-bold text-amber-300 mb-2">
                      Cor do Olho Direito (Heterocromia Ativa)
                    </label>
                    <div className="flex flex-wrap gap-2 items-center">
                      {EYE_COLORS.map(color => (
                        <button
                          key={color}
                          onClick={() => handleUpdate('heterochromiaRightEyeHex', color)}
                          className={`w-7 h-7 rounded-full border-2 transition transform hover:scale-110 cursor-pointer ${
                            appearance.heterochromiaRightEyeHex === color ? 'border-amber-400 ring-2 ring-amber-400/40 scale-105' : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                      <input
                        type="color"
                        value={appearance.heterochromiaRightEyeHex || appearance.eyeColorHex || '#4a3728'}
                        onChange={e => handleUpdate('heterochromiaRightEyeHex', e.target.value)}
                        className="w-7 h-7 rounded-lg cursor-pointer bg-transparent border-0"
                      />
                    </div>
                  </div>
                )}

                {/* Estilos de Nariz Desenho Fixo */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="font-bold text-slate-300">Desenho Fixo de Nariz</label>
                    <span className="text-[10px] text-amber-400 font-mono">{NOSE_STYLES.length} Estilos</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                    {NOSE_STYLES.map(style => (
                      <button
                        key={style.id}
                        onClick={() => handleUpdate('noseStyle', style.id)}
                        className={`p-2.5 rounded-xl border text-left font-medium transition cursor-pointer ${
                          (appearance.noseStyle || 'classic_straight') === style.id
                            ? 'border-amber-400 bg-amber-500/20 text-white shadow-sm'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-300'
                        }`}
                      >
                        {style.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Estilos de Boca Desenho Fixo & Lábios */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="font-bold text-slate-300">Desenho Fixo de Boca & Expressão</label>
                    <span className="text-[10px] text-amber-400 font-mono">{MOUTH_STYLES.length} Estilos</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 mb-3 max-h-52 overflow-y-auto pr-1">
                    {MOUTH_STYLES.map(style => (
                      <button
                        key={style.id}
                        onClick={() => handleUpdate('mouthStyle', style.id)}
                        className={`p-2.5 rounded-xl border text-left font-medium transition cursor-pointer ${
                          (appearance.mouthStyle || 'classic_natural') === style.id
                            ? 'border-amber-400 bg-amber-500/20 text-white shadow-sm'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-300'
                        }`}
                      >
                        {style.name}
                      </button>
                    ))}
                  </div>

                  <label className="block font-bold text-slate-400 mb-1.5 text-[11px]">Cor dos Lábios</label>
                  <div className="flex flex-wrap gap-2 items-center">
                    {LIP_COLORS.map(color => (
                      <button
                        key={color}
                        onClick={() => handleUpdate('lipColorHex', color)}
                        className={`w-6 h-6 rounded-md border-2 transition cursor-pointer ${
                          appearance.lipColorHex === color ? 'border-amber-400 scale-110' : 'border-slate-700'
                        }`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                    <input
                      type="color"
                      value={appearance.lipColorHex || '#b26b6b'}
                      onChange={e => handleUpdate('lipColorHex', e.target.value)}
                      className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                    />
                  </div>
                </div>

                {/* Maquiagem Feminina & Acabamentos */}
                <div className="p-3 rounded-2xl bg-rose-950/15 border border-rose-500/25 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-rose-200 flex items-center gap-1.5">
                      <Sparkles size={13} className="text-rose-400" />
                      Maquiagem & Traços Delicados
                    </label>
                    <span className="text-[10px] text-rose-300 font-mono">
                      {appearance.gender === 'female' ? 'Ativo' : 'Opcional'}
                    </span>
                  </div>

                  {/* Presets Rápidos de Maquiagem */}
                  <div>
                    <div className="text-[10px] font-semibold text-slate-400 mb-1.5">Predefinições Rápidas</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {FEMININE_MAKEUP_PRESETS.map(preset => (
                        <button
                          key={preset.id}
                          onClick={() => applyMakeupPreset(preset.id)}
                          className="p-1.5 rounded-lg border border-slate-800 bg-slate-950/70 hover:border-rose-400/60 hover:bg-rose-500/15 text-[10px] font-semibold text-slate-200 transition cursor-pointer text-center"
                        >
                          {preset.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Cílios & Delineador */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-300">Cílios & Delineador</span>
                      <button
                        onClick={() => handleUpdate('eyelinerEnabled', !appearance.eyelinerEnabled)}
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold transition cursor-pointer ${
                          appearance.eyelinerEnabled
                            ? 'border-rose-400 bg-rose-500/25 text-white'
                            : 'border-slate-700 bg-slate-900 text-slate-400'
                        }`}
                      >
                        Delineador Gatinho: {appearance.eyelinerEnabled ? 'SIM' : 'NÃO'}
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {EYELASH_STYLES.map(lash => (
                        <button
                          key={lash.id}
                          onClick={() => handleUpdate('eyelashStyle', lash.id)}
                          className={`p-1.5 rounded-lg border text-[10px] font-semibold transition cursor-pointer ${
                            (appearance.eyelashStyle || 'natural') === lash.id
                              ? 'border-rose-400 bg-rose-500/25 text-white'
                              : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-300'
                          }`}
                        >
                          {lash.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Sombra nos Olhos */}
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-semibold text-slate-300">Sombra nas Pálpebras</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {EYESHADOW_STYLES.map(es => (
                        <button
                          key={es.id}
                          onClick={() => handleUpdate('eyeshadowStyle', es.id)}
                          className={`p-1.5 rounded-lg border text-[10px] font-semibold transition cursor-pointer ${
                            (appearance.eyeshadowStyle || 'none') === es.id
                              ? 'border-rose-400 bg-rose-500/25 text-white'
                              : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-300'
                          }`}
                        >
                          {es.name}
                        </button>
                      ))}
                    </div>
                    {(appearance.eyeshadowStyle || 'none') !== 'none' && (
                      <div className="flex flex-wrap gap-1.5 items-center pt-1">
                        {EYESHADOW_COLORS.map(color => (
                          <button
                            key={color}
                            onClick={() => handleUpdate('eyeshadowColorHex', color)}
                            className={`w-5 h-5 rounded-full border-2 transition cursor-pointer ${
                              appearance.eyeshadowColorHex === color ? 'border-rose-300 scale-110' : 'border-slate-700'
                            }`}
                            style={{ backgroundColor: color }}
                          />
                        ))}
                        <input
                          type="color"
                          value={appearance.eyeshadowColorHex || '#d8b4fe'}
                          onChange={e => handleUpdate('eyeshadowColorHex', e.target.value)}
                          className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                        />
                      </div>
                    )}
                  </div>

                  {/* Blush / Rubor Facial */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-300">Blush nas Maçãs</span>
                      <span className="text-[10px] font-mono text-rose-300">
                        {Math.round((appearance.blushIntensity ?? 0.1) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={appearance.blushIntensity ?? 0.1}
                      onChange={e => handleUpdate('blushIntensity', parseFloat(e.target.value))}
                      className="w-full accent-rose-400 bg-slate-800 h-1.5 rounded-lg cursor-pointer"
                    />
                    <div className="flex flex-wrap gap-1.5 items-center">
                      {BLUSH_COLORS.map(color => (
                        <button
                          key={color}
                          onClick={() => handleUpdate('blushColorHex', color)}
                          className={`w-5 h-5 rounded-full border-2 transition cursor-pointer ${
                            appearance.blushColorHex === color ? 'border-rose-300 scale-110' : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                      <input
                        type="color"
                        value={appearance.blushColorHex || '#f47286'}
                        onChange={e => handleUpdate('blushColorHex', e.target.value)}
                        className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                      />
                    </div>
                  </div>

                  {/* Acabamento do Batom */}
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-semibold text-slate-300">Acabamento do Batom</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {LIPSTICK_FINISHES.map(fin => (
                        <button
                          key={fin.id}
                          onClick={() => handleUpdate('lipstickFinish', fin.id)}
                          className={`p-1.5 rounded-lg border text-[10px] font-semibold transition cursor-pointer ${
                            (appearance.lipstickFinish || 'natural') === fin.id
                              ? 'border-rose-400 bg-rose-500/25 text-white'
                              : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-300'
                          }`}
                        >
                          {fin.name}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Detalhes Físicos de Rosto & Corpo */}
                <div>
                  <label className="block font-bold text-slate-300 mb-2">Detalhes Físicos de Rosto & Corpo</label>
                  <div className="grid grid-cols-1 gap-2">
                    {PHYSICAL_DETAILS_OPTIONS.map(det => {
                      const active = isDetailSelected(det.id);
                      return (
                        <button
                          key={det.id}
                          onClick={() => toggleSkinDetail(det.id)}
                          className={`flex items-center justify-between p-2.5 rounded-xl border transition cursor-pointer ${
                            active
                              ? 'border-amber-400 bg-amber-500/20 text-white'
                              : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-300'
                          }`}
                        >
                          <span className="font-medium">{det.name}</span>
                          <span
                            className={`w-4 h-4 rounded flex items-center justify-center border text-[10px] font-bold ${
                              active ? 'bg-amber-500 border-amber-400 text-slate-950' : 'border-slate-700 bg-slate-800 text-transparent'
                            }`}
                          >
                            ✓
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {/* =============================================================== */}
            {/* TAB: CABELOS & BARBAS 3D                                        */}
            {/* =============================================================== */}
            {activeTab === 'hair' && (
              <>
                {/* Penteado 3D */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="block font-bold text-slate-200">150 Penteados Nórdicos Viking</label>
                      <span className="text-[11px] text-slate-400">100% Nórdico com Camadas 3D de 1 pixel e Mechas Hair Cards</span>
                    </div>
                    <span className="text-[11px] font-mono text-amber-400 bg-amber-950/60 border border-amber-500/30 px-2 py-0.5 rounded-full font-semibold">
                      {filteredHairStyles.length} de {HAIR_STYLES.length}
                    </span>
                  </div>

                  {/* Search Bar */}
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Buscar por nome, número ou estilo (ex: trança, 14, âmbar, coque)..."
                      value={hairSearchQuery}
                      onChange={(e) => setHairSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-8 py-2 bg-slate-950/80 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-400/80 transition"
                    />
                    {hairSearchQuery && (
                      <button
                        onClick={() => setHairSearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 text-xs px-1 cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {/* Category Pills */}
                  <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-thin text-xs">
                    {[
                      { id: 'all', label: 'Todos' },
                      { id: 'femininos', label: '♀ Femininos' },
                      { id: 'curtos', label: 'Curtos' },
                      { id: 'medios', label: 'Médios' },
                      { id: 'longos', label: 'Longos' },
                      { id: 'trancas', label: 'Tranças' },
                      { id: 'coques', label: 'Coques' },
                      { id: 'rabos', label: 'Rabos' },
                      { id: 'moicanos', label: 'Moicanos' },
                      { id: 'ornamentos', label: 'Ornamentos' },
                      { id: 'undercuts', label: 'Undercuts' },
                    ].map((cat) => (
                      <button
                        key={cat.id}
                        onClick={() => setHairCategoryFilter(cat.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition cursor-pointer ${
                          hairCategoryFilter === cat.id
                            ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                            : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  {/* Hair Style Grid */}
                  <div className="grid grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
                    {filteredHairStyles.map((style) => {
                      const isSelected = appearance.hairStyle === style.id;
                      return (
                        <button
                          key={style.id}
                          onClick={() => handleUpdate('hairStyle', style.id)}
                          className={`p-2.5 rounded-xl border text-left font-medium transition cursor-pointer relative text-xs flex items-start justify-between gap-1.5 ${
                            isSelected
                              ? 'border-amber-400 bg-amber-500/20 text-white shadow-sm ring-1 ring-amber-400/30'
                              : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-300 hover:text-slate-100'
                          }`}
                        >
                          <span className="line-clamp-2 leading-relaxed">{style.name}</span>
                          {isSelected && (
                            <span className="w-4 h-4 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center text-[10px] shrink-0 font-bold mt-0.5">
                              ✓
                            </span>
                          )}
                        </button>
                      );
                    })}
                    {filteredHairStyles.length === 0 && (
                      <div className="col-span-2 py-6 text-center text-xs text-slate-500">
                        Nenhum corte encontrado com &quot;{hairSearchQuery}&quot;.
                      </div>
                    )}
                  </div>
                </div>

                {/* Cor do Cabelo & Mechas */}
                <div>
                  <label className="block font-bold text-slate-300 mb-1.5">Cor Primária do Cabelo</label>
                  <div className="flex flex-wrap gap-2 items-center mb-3">
                    {HAIR_COLORS.map(color => (
                      <button
                        key={color}
                        onClick={() => {
                          handleUpdate('hairColorHex', color);
                          if (appearance.beardStyle !== 'none') {
                            handleUpdate('beardColorHex', color);
                          }
                        }}
                        className={`w-7 h-7 rounded-full border-2 transition transform hover:scale-110 cursor-pointer ${
                          appearance.hairColorHex === color ? 'border-amber-400 ring-2 ring-amber-400/40 scale-105' : 'border-slate-700'
                        }`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                    <input
                      type="color"
                      value={appearance.hairColorHex || '#2b2d42'}
                      onChange={e => handleUpdate('hairColorHex', e.target.value)}
                      className="w-7 h-7 rounded-lg cursor-pointer bg-transparent border-0"
                    />
                  </div>

                  <label className="block font-bold text-slate-400 mb-1.5 text-[11px]">
                    Reflexos / Mechas de Cabelo
                  </label>
                  <div className="flex flex-wrap gap-2 items-center">
                    {HAIR_COLORS.map(color => (
                      <button
                        key={color}
                        onClick={() => handleUpdate('hairHighlightHex', color)}
                        className={`w-6 h-6 rounded-md border-2 transition cursor-pointer ${
                          appearance.hairHighlightHex === color ? 'border-amber-400 scale-110' : 'border-slate-700'
                        }`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                    <input
                      type="color"
                      value={appearance.hairHighlightHex || '#3d405b'}
                      onChange={e => handleUpdate('hairHighlightHex', e.target.value)}
                      className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                    />
                  </div>
                </div>

                {/* Ajuste Dinâmico das Mechas Esculpidas Hytale (Comprimento & Volume / Largura) */}
                <div className="p-3.5 rounded-2xl bg-amber-950/20 border border-amber-500/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-amber-300 flex items-center gap-1.5 text-xs">
                      <Scissors size={14} className="text-amber-400" />
                      Ajuste Dinâmico das Mechas 3D Esculpidas
                    </label>
                    <span className="text-[10px] text-amber-400 font-mono">Polígonos Hytale 3D</span>
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-1 text-[11px]">
                      <span className="font-medium text-slate-300">Comprimento das Mechas</span>
                      <span className="font-mono text-amber-400 font-bold">
                        {((appearance.hairCardLengthScale ?? 1.0) * 100).toFixed(0)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.5"
                      max="2.0"
                      step="0.05"
                      value={appearance.hairCardLengthScale ?? 1.0}
                      onChange={e => handleUpdate('hairCardLengthScale', parseFloat(e.target.value))}
                      className="w-full accent-amber-500 bg-slate-800 h-1.5 rounded-lg cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-1 text-[11px]">
                      <span className="font-medium text-slate-300">Volume / Largura das Mechas</span>
                      <span className="font-mono text-amber-400 font-bold">
                        {((appearance.hairCardWidthScale ?? 1.0) * 100).toFixed(0)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.6"
                      max="1.6"
                      step="0.05"
                      value={appearance.hairCardWidthScale ?? 1.0}
                      onChange={e => handleUpdate('hairCardWidthScale', parseFloat(e.target.value))}
                      className="w-full accent-amber-500 bg-slate-800 h-1.5 rounded-lg cursor-pointer"
                    />
                  </div>
                </div>

                {/* Estilo de Barba 3D */}
                <div>
                  <label className="block font-bold text-slate-300 mb-2">Barbas & Bigodes Modelados em 3D</label>
                  <div className="grid grid-cols-1 gap-1.5 max-h-56 overflow-y-auto pr-1">
                    {BEARD_STYLES.map(style => (
                      <button
                        key={style.id}
                        onClick={() => handleUpdate('beardStyle', style.id)}
                        className={`p-2 rounded-xl border text-left font-medium transition cursor-pointer ${
                          appearance.beardStyle === style.id
                            ? 'border-amber-400 bg-amber-500/20 text-white shadow-sm'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-400'
                        }`}
                      >
                        {style.name}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* =============================================================== */}
            {/* TAB: ROUPAS & VESTIDOS PIXEL ART                                */}
            {/* =============================================================== */}
            {activeTab === 'clothes' && (
              <>
                {/* Vestidos Femininos em Pixel Art (5 Categorias) */}
                <div className="p-3 rounded-2xl bg-gradient-to-br from-rose-950/30 via-fuchsia-950/20 to-slate-950/70 border border-rose-500/30 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <label className="font-bold text-rose-200 flex items-center gap-1.5">
                        <Sparkles size={13} className="text-rose-400" />
                        Vestidos Femininos (Pixel Art)
                      </label>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        Muito grandes, decotados, vaidosos, camponeses e da nobreza
                      </p>
                    </div>
                    {appearance.dressStyle && appearance.dressStyle !== 'none' && (
                      <button
                        onClick={() => handleUpdate('dressStyle', 'none')}
                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-300 border border-slate-700 cursor-pointer shrink-0"
                      >
                        Remover Vestido
                      </button>
                    )}
                  </div>

                  {/* Filtros por Categoria */}
                  <div className="flex gap-1 overflow-x-auto pb-1">
                    {(
                      [
                        { id: 'all', label: 'Todos' },
                        { id: 'muito_grande', label: 'Muito Grandes' },
                        { id: 'decotado', label: 'Decotados' },
                        { id: 'vaidoso', label: 'Vaidosos' },
                        { id: 'campones', label: 'Camponeses' },
                        { id: 'nobreza', label: 'Nobreza' },
                      ] as const
                    ).map(cat => (
                      <button
                        key={cat.id}
                        onClick={() => setDressCategoryFilter(cat.id)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap transition cursor-pointer ${
                          dressCategoryFilter === cat.id
                            ? 'bg-rose-500 text-white shadow-sm'
                            : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  {/* Lista de Vestidos */}
                  <div className="grid grid-cols-1 gap-1.5 max-h-56 overflow-y-auto pr-1">
                    {DRESS_CATALOG.filter(
                      d => d.id === 'none' || dressCategoryFilter === 'all' || d.category === dressCategoryFilter
                    ).map(dress => {
                      const isSelected = (appearance.dressStyle || 'none') === dress.id;
                      return (
                        <button
                          key={dress.id}
                          onClick={() => {
                            if (dress.id === 'none') {
                              handleUpdate('dressStyle', 'none');
                            } else {
                              setAppearance(prev => ({
                                ...prev,
                                dressStyle: dress.id,
                                dressColorHex: dress.defaultColor,
                                dressSecondaryHex: dress.defaultSecondary,
                                coatStyle: 'none',
                              }));
                            }
                          }}
                          className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                            isSelected
                              ? 'border-rose-400 bg-rose-500/20 text-white shadow-sm'
                              : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-xs">{dress.name}</span>
                            {dress.id !== 'none' && (
                              <span className="flex items-center gap-1 shrink-0">
                                <span
                                  className="w-3 h-3 rounded-full border border-white/30"
                                  style={{ backgroundColor: dress.defaultColor }}
                                />
                                <span
                                  className="w-3 h-3 rounded-full border border-white/30"
                                  style={{ backgroundColor: dress.defaultSecondary }}
                                />
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">{dress.subtitle}</div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Cores do Vestido Ativo */}
                  {appearance.dressStyle && appearance.dressStyle !== 'none' && (
                    <div className="pt-2 border-t border-rose-500/20 space-y-2">
                      <div>
                        <label className="block font-semibold text-rose-200 mb-1 text-[10px]">
                          Cor Principal do Vestido
                        </label>
                        <div className="flex flex-wrap gap-1.5 items-center">
                          {PRESET_CLOTH_COLORS.map(color => (
                            <button
                              key={color}
                              onClick={() => handleUpdate('dressColorHex', color)}
                              className={`w-6 h-6 rounded-md border-2 transition cursor-pointer ${
                                appearance.dressColorHex === color ? 'border-rose-300 scale-110' : 'border-slate-700'
                              }`}
                              style={{ backgroundColor: color }}
                            />
                          ))}
                          <input
                            type="color"
                            value={appearance.dressColorHex || '#be185d'}
                            onChange={e => handleUpdate('dressColorHex', e.target.value)}
                            className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block font-semibold text-amber-200 mb-1 text-[10px]">
                          Cor Secundária (Rendas / Ouro / Laços)
                        </label>
                        <div className="flex flex-wrap gap-1.5 items-center">
                          {['#fde047', '#fbcfe8', '#ffffff', '#fef3c7', '#38bdf8', '#e879f9', '#fda4af', '#18181b', '#facc15', '#dc2626'].map(color => (
                            <button
                              key={color}
                              onClick={() => handleUpdate('dressSecondaryHex', color)}
                              className={`w-6 h-6 rounded-md border-2 transition cursor-pointer ${
                                appearance.dressSecondaryHex === color ? 'border-amber-300 scale-110' : 'border-slate-700'
                              }`}
                              style={{ backgroundColor: color }}
                            />
                          ))}
                          <input
                            type="color"
                            value={appearance.dressSecondaryHex || '#fde047'}
                            onChange={e => handleUpdate('dressSecondaryHex', e.target.value)}
                            className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {appearance.dressStyle && appearance.dressStyle !== 'none' && (
                  <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
                    Vestido ativo no corpo inteiro. Selecionar uma blusa ou saia/calça abaixo alterna para conjunto separado.
                  </div>
                )}

                {/* Camisas / Túnicas Medievais / Corpetes */}
                <div>
                  <label className="block font-bold text-slate-300 mb-2">Túnicas, Gibões & Peitorais Medievais</label>
                  <div className="grid grid-cols-1 gap-1.5 max-h-52 overflow-y-auto pr-1">
                    {SHIRT_CATALOG.filter(s => appearance.gender === 'female' || s.category !== 'feminine').map(shirt => (
                      <button
                        key={shirt.id}
                        onClick={() =>
                          setAppearance(prev => ({
                            ...prev,
                            dressStyle: 'none',
                            shirtStyle: shirt.id,
                            shirtColorHex: shirt.defaultColor || prev.shirtColorHex,
                            shirtSecondaryHex: shirt.defaultSecondary || prev.shirtSecondaryHex,
                          }))
                        }
                        className={`p-2 rounded-xl border text-left font-medium transition cursor-pointer flex items-center justify-between gap-2 ${
                          (!appearance.dressStyle || appearance.dressStyle === 'none') &&
                          appearance.shirtStyle === shirt.id
                            ? 'border-amber-400 bg-amber-500/20 text-white shadow-sm'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-400'
                        }`}
                      >
                        <span>{shirt.name}</span>
                        {shirt.defaultColor && (
                          <span className="flex items-center gap-1 shrink-0">
                            <span className="w-3 h-3 rounded-full border border-white/30" style={{ backgroundColor: shirt.defaultColor }} />
                            {shirt.defaultSecondary && (
                              <span className="w-3 h-3 rounded-full border border-white/30" style={{ backgroundColor: shirt.defaultSecondary }} />
                            )}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>

                  <div className="mt-2 space-y-1.5">
                    <div className="flex flex-wrap gap-2 items-center">
                      {PRESET_CLOTH_COLORS.map(color => (
                        <button
                          key={color}
                          onClick={() => handleUpdate('shirtColorHex', color)}
                          className={`w-6 h-6 rounded-md border-2 transition cursor-pointer ${
                            appearance.shirtColorHex === color ? 'border-amber-400 scale-110' : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                      <input
                        type="color"
                        value={appearance.shirtColorHex || '#1e3a8a'}
                        onChange={e => handleUpdate('shirtColorHex', e.target.value)}
                        className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                        title="Cor Principal"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5 items-center pt-1">
                      <span className="text-[10px] font-semibold text-amber-200/80 mr-1">Detalhe / Cinto:</span>
                      {['#f59e0b', '#facc15', '#78350f', '#451a03', '#b91c1c', '#cbd5e1', '#f8fafc', '#1c1917'].map(color => (
                        <button
                          key={color}
                          onClick={() => handleUpdate('shirtSecondaryHex', color)}
                          className={`w-5 h-5 rounded-md border-2 transition cursor-pointer ${
                            appearance.shirtSecondaryHex === color ? 'border-amber-300 scale-110' : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                      <input
                        type="color"
                        value={appearance.shirtSecondaryHex || '#f59e0b'}
                        onChange={e => handleUpdate('shirtSecondaryHex', e.target.value)}
                        className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                        title="Cor Secundária"
                      />
                    </div>
                  </div>
                </div>

                {/* Mantos / Capas Medievais 3D */}
                <div>
                  <label className="block font-bold text-slate-300 mb-2">Mantos & Capas Medievais Modeladas</label>
                  <div className="grid grid-cols-1 gap-1.5">
                    {COAT_CATALOG.map(coat => (
                      <button
                        key={coat.id}
                        onClick={() =>
                          setAppearance(prev => ({
                            ...prev,
                            coatStyle: coat.id,
                            coatColorHex: coat.defaultColor || prev.coatColorHex,
                            coatSecondaryHex: coat.defaultSecondary || prev.coatSecondaryHex,
                          }))
                        }
                        className={`p-2 rounded-xl border text-left font-medium transition cursor-pointer flex items-center justify-between gap-2 ${
                          appearance.coatStyle === coat.id
                            ? 'border-amber-400 bg-amber-500/20 text-white shadow-sm'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-400'
                        }`}
                      >
                        <span>{coat.name}</span>
                        {coat.defaultColor && (
                          <span className="flex items-center gap-1 shrink-0">
                            <span className="w-3 h-3 rounded-full border border-white/30" style={{ backgroundColor: coat.defaultColor }} />
                            {coat.defaultSecondary && (
                              <span className="w-3 h-3 rounded-full border border-white/30" style={{ backgroundColor: coat.defaultSecondary }} />
                            )}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>

                  {appearance.coatStyle !== 'none' && (
                    <div className="mt-2 space-y-1.5">
                      <div className="flex flex-wrap gap-2 items-center">
                        {PRESET_CLOTH_COLORS.map(color => (
                          <button
                            key={color}
                            onClick={() => handleUpdate('coatColorHex', color)}
                            className={`w-6 h-6 rounded-md border-2 transition cursor-pointer ${
                              appearance.coatColorHex === color ? 'border-amber-400 scale-110' : 'border-slate-700'
                            }`}
                            style={{ backgroundColor: color }}
                          />
                        ))}
                        <input
                          type="color"
                          value={appearance.coatColorHex || '#581c87'}
                          onChange={e => handleUpdate('coatColorHex', e.target.value)}
                          className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5 items-center pt-1">
                        <span className="text-[10px] font-semibold text-amber-200/80 mr-1">Pele / Metal / Borda:</span>
                        {['#f8fafc', '#78350f', '#cbd5e1', '#d97706', '#facc15', '#451a03', '#1c1917'].map(color => (
                          <button
                            key={color}
                            onClick={() => handleUpdate('coatSecondaryHex', color)}
                            className={`w-5 h-5 rounded-md border-2 transition cursor-pointer ${
                              appearance.coatSecondaryHex === color ? 'border-amber-300 scale-110' : 'border-slate-700'
                            }`}
                            style={{ backgroundColor: color }}
                          />
                        ))}
                        <input
                          type="color"
                          value={appearance.coatSecondaryHex || '#d97706'}
                          onChange={e => handleUpdate('coatSecondaryHex', e.target.value)}
                          className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Calças / Culotes Medievais / Saias */}
                <div>
                  <label className="block font-bold text-slate-300 mb-2">Calças, Culotes & Grevas Medievais</label>
                  <div className="grid grid-cols-1 gap-1.5">
                    {BOTTOM_CATALOG.filter(b => appearance.gender === 'female' || b.category !== 'feminine').map(bottom => (
                      <button
                        key={bottom.id}
                        onClick={() =>
                          setAppearance(prev => ({
                            ...prev,
                            dressStyle: 'none',
                            bottomStyle: bottom.id,
                            bottomColorHex: bottom.defaultColor || prev.bottomColorHex,
                            bottomSecondaryHex: bottom.defaultSecondary || prev.bottomSecondaryHex,
                          }))
                        }
                        className={`p-2 rounded-xl border text-left font-medium transition cursor-pointer flex items-center justify-between gap-2 ${
                          (!appearance.dressStyle || appearance.dressStyle === 'none') &&
                          appearance.bottomStyle === bottom.id
                            ? 'border-amber-400 bg-amber-500/20 text-white shadow-sm'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-400'
                        }`}
                      >
                        <span>{bottom.name}</span>
                        {bottom.defaultColor && (
                          <span className="flex items-center gap-1 shrink-0">
                            <span className="w-3 h-3 rounded-full border border-white/30" style={{ backgroundColor: bottom.defaultColor }} />
                            {bottom.defaultSecondary && (
                              <span className="w-3 h-3 rounded-full border border-white/30" style={{ backgroundColor: bottom.defaultSecondary }} />
                            )}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>

                  <div className="mt-2 space-y-1.5">
                    <div className="flex flex-wrap gap-2 items-center">
                      {PRESET_CLOTH_COLORS.map(color => (
                        <button
                          key={color}
                          onClick={() => handleUpdate('bottomColorHex', color)}
                          className={`w-6 h-6 rounded-md border-2 transition cursor-pointer ${
                            appearance.bottomColorHex === color ? 'border-amber-400 scale-110' : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                      <input
                        type="color"
                        value={appearance.bottomColorHex || '#44403c'}
                        onChange={e => handleUpdate('bottomColorHex', e.target.value)}
                        className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5 items-center pt-1">
                      <span className="text-[10px] font-semibold text-amber-200/80 mr-1">Cinto / Fivela / Detalhe:</span>
                      {['#78350f', '#d97706', '#facc15', '#451a03', '#f59e0b', '#cbd5e1', '#1c1917'].map(color => (
                        <button
                          key={color}
                          onClick={() => handleUpdate('bottomSecondaryHex', color)}
                          className={`w-5 h-5 rounded-md border-2 transition cursor-pointer ${
                            appearance.bottomSecondaryHex === color ? 'border-amber-300 scale-110' : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                      <input
                        type="color"
                        value={appearance.bottomSecondaryHex || '#78350f'}
                        onChange={e => handleUpdate('bottomSecondaryHex', e.target.value)}
                        className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                      />
                    </div>
                  </div>
                </div>

                {/* Botas Medievais & Calçados */}
                <div>
                  <label className="block font-bold text-slate-300 mb-2">Botas Medievais, Escarpes & Calçados</label>
                  <div className="grid grid-cols-1 gap-1.5">
                    {SHOE_CATALOG.filter(s => appearance.gender === 'female' || s.category !== 'feminine').map(shoe => (
                      <button
                        key={shoe.id}
                        onClick={() =>
                          setAppearance(prev => ({
                            ...prev,
                            shoeStyle: shoe.id,
                            shoeColorHex: shoe.defaultColor || prev.shoeColorHex,
                            shoeSoleHex: shoe.defaultSecondary || prev.shoeSoleHex,
                          }))
                        }
                        className={`p-2 rounded-xl border text-left font-medium transition cursor-pointer flex items-center justify-between gap-2 ${
                          appearance.shoeStyle === shoe.id
                            ? 'border-amber-400 bg-amber-500/20 text-white shadow-sm'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-400'
                        }`}
                      >
                        <span>{shoe.name}</span>
                        {shoe.defaultColor && (
                          <span className="flex items-center gap-1 shrink-0">
                            <span className="w-3 h-3 rounded-full border border-white/30" style={{ backgroundColor: shoe.defaultColor }} />
                            {shoe.defaultSecondary && (
                              <span className="w-3 h-3 rounded-full border border-white/30" style={{ backgroundColor: shoe.defaultSecondary }} />
                            )}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 space-y-1.5">
                    <div className="flex flex-wrap gap-2 items-center">
                      {PRESET_CLOTH_COLORS.map(color => (
                        <button
                          key={color}
                          onClick={() => handleUpdate('shoeColorHex', color)}
                          className={`w-6 h-6 rounded-md border-2 transition cursor-pointer ${
                            appearance.shoeColorHex === color ? 'border-amber-400 scale-110' : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                      <input
                        type="color"
                        value={appearance.shoeColorHex || '#5c2d16'}
                        onChange={e => handleUpdate('shoeColorHex', e.target.value)}
                        className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5 items-center pt-1">
                      <span className="text-[10px] font-semibold text-amber-200/80 mr-1">Sola / Pele / Fivela:</span>
                      {['#291001', '#451a03', '#e7e5e4', '#f59e0b', '#facc15', '#1c1917', '#64748b'].map(color => (
                        <button
                          key={color}
                          onClick={() => handleUpdate('shoeSoleHex', color)}
                          className={`w-5 h-5 rounded-md border-2 transition cursor-pointer ${
                            appearance.shoeSoleHex === color ? 'border-amber-300 scale-110' : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                      <input
                        type="color"
                        value={appearance.shoeSoleHex || '#291001'}
                        onChange={e => handleUpdate('shoeSoleHex', e.target.value)}
                        className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                      />
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* =============================================================== */}
            {/* TAB: EXPRESSÕES & ANIMAÇÕES                                     */}
            {/* =============================================================== */}
            {activeTab === 'animation' && (
              <>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-slate-300">Visualizador de Expressões & Fala</label>
                    <span className="text-[10px] text-amber-400 font-mono">{FACIAL_EXPRESSIONS.length} Modos</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Todas as variantes de olhos, sobrancelhas, narizes e bocas respondem às microexpressões graduadas e visemas de fala.
                  </p>

                  {/* Base & Dinâmica */}
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 font-mono">
                      Base & Dinâmica
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {FACIAL_EXPRESSIONS.filter(e => e.category === 'base').map(expr => {
                        const isSelected = !isSpeakingPreview && expressionOverride === expr.id;
                        return (
                          <button
                            key={expr.id}
                            onClick={() => selectExpression(expr.id)}
                            className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                              isSelected
                                ? 'border-amber-400 bg-amber-500/20 text-white shadow-sm'
                                : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-300'
                            }`}
                          >
                            <div className="font-bold text-xs text-white">{expr.shortLabel || expr.name}</div>
                            <div className="text-[9px] text-slate-400 mt-0.5 leading-tight">
                              {expr.id === 'auto' ? 'Por pose/jogo' : expr.name.split(' / ')[1] || expr.name}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Microexpressões Graduadas */}
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 font-mono">
                      Microexpressões por Intensidade (Leve / Média / Intensa)
                    </div>
                    <div className="space-y-2">
                      {(['Alegria', 'Dor', 'Concentração', 'Determinação', 'Irritação', 'Surpresa', 'Medo', 'Fadiga', 'Respiração'] as const).map(groupName => {
                        const items = FACIAL_EXPRESSIONS.filter(
                          e => e.category === 'emotion' && e.group === groupName
                        );
                        return (
                          <div key={groupName} className="bg-slate-950/50 border border-slate-800/80 rounded-xl p-2">
                            <div className="text-[10px] font-bold text-slate-300 mb-1.5">{groupName}</div>
                            <div className={`grid gap-1.5 ${items.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                              {items.map(expr => {
                                const isSelected = !isSpeakingPreview && expressionOverride === expr.id;
                                return (
                                  <button
                                    key={expr.id}
                                    onClick={() => selectExpression(expr.id)}
                                    title={expr.name}
                                    className={`px-2 py-1.5 rounded-lg border text-center text-[11px] font-semibold transition cursor-pointer ${
                                      isSelected
                                        ? 'border-amber-400 bg-amber-500/25 text-white shadow-sm'
                                        : 'border-slate-800 bg-slate-900/70 hover:border-slate-700 text-slate-300'
                                    }`}
                                  >
                                    {expr.shortLabel || expr.name.split(' / ')[0]}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Fala: Vogais e Consoantes */}
                  <div className="bg-slate-950/50 border border-slate-800/80 rounded-xl p-2.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300 font-mono">
                        Fala — Vogais & Consoantes
                      </div>
                      <button
                        onClick={() => setIsSpeakingPreview(prev => !prev)}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                          isSpeakingPreview
                            ? 'bg-rose-600 text-white'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        }`}
                      >
                        {isSpeakingPreview ? <Square size={10} /> : <Volume2 size={12} />}
                        {isSpeakingPreview ? 'Parar Simulação' : 'Testar Fala Contínua'}
                      </button>
                    </div>

                    <div>
                      <div className="text-[10px] font-semibold text-amber-300/90 mb-1">Vogais</div>
                      <div className="grid grid-cols-5 gap-1.5">
                        {FACIAL_EXPRESSIONS.filter(e => e.group === 'Vogais').map(expr => {
                          const isSelected = (!isSpeakingPreview && expressionOverride === expr.id) || (isSpeakingPreview && speechPreviewViseme === expr.id);
                          return (
                            <button
                              key={expr.id}
                              onClick={() => selectExpression(expr.id)}
                              title={expr.name}
                              className={`py-1.5 px-1 rounded-lg border text-center text-[11px] font-bold transition cursor-pointer ${
                                isSelected
                                  ? 'border-amber-400 bg-amber-500/25 text-white'
                                  : 'border-slate-800 bg-slate-900/70 hover:border-slate-700 text-slate-300'
                              }`}
                            >
                              {(expr.shortLabel || expr.name).replace('Vogal ', '')}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] font-semibold text-amber-300/90 mb-1">Consoantes</div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {FACIAL_EXPRESSIONS.filter(e => e.group === 'Consoantes').map(expr => {
                          const isSelected = (!isSpeakingPreview && expressionOverride === expr.id) || (isSpeakingPreview && speechPreviewViseme === expr.id);
                          return (
                            <button
                              key={expr.id}
                              onClick={() => selectExpression(expr.id)}
                              title={expr.name}
                              className={`py-1.5 px-2 rounded-lg border text-center text-[11px] font-semibold transition cursor-pointer ${
                                isSelected
                                  ? 'border-amber-400 bg-amber-500/25 text-white'
                                  : 'border-slate-800 bg-slate-900/70 hover:border-slate-700 text-slate-300'
                              }`}
                            >
                              {expr.shortLabel || expr.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Direção do Olhar (Pupilas) */}
                  <div className="bg-slate-950/50 border border-slate-800/80 rounded-xl p-2.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300 font-mono">
                        Direção do Olhar (Pupilas 360°)
                      </div>
                      <button
                        onClick={setAutoGaze}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition cursor-pointer ${
                          eyeGazeMode === 'auto'
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {eyeGazeMode === 'auto' ? 'Automático (Ativo)' : 'Ativar Automático'}
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-snug">
                      Compatível com todos os formatos de olho, detalhes faciais e expressões, sempre respeitando os limites anatômicos.
                    </p>
                    <div className="flex items-center gap-3">
                      <div
                        onPointerDown={e => {
                          e.currentTarget.setPointerCapture(e.pointerId);
                          setIsDraggingGaze(true);
                          handleGazePadPointer(e);
                        }}
                        onPointerMove={e => {
                          if (isDraggingGaze) handleGazePadPointer(e);
                        }}
                        onPointerUp={() => setIsDraggingGaze(false)}
                        onPointerCancel={() => setIsDraggingGaze(false)}
                        className="relative w-24 h-24 rounded-full bg-slate-950 border border-slate-700 cursor-crosshair touch-none select-none shrink-0 shadow-inner"
                        title="Arraste para direcionar as pupilas"
                      >
                        <div className="absolute inset-x-3 top-1/2 h-px bg-slate-800 pointer-events-none" />
                        <div className="absolute inset-y-3 left-1/2 w-px bg-slate-800 pointer-events-none" />
                        <div
                          className={`absolute w-4 h-4 rounded-full -translate-x-1/2 -translate-y-1/2 pointer-events-none ${
                            eyeGazeMode === 'manual'
                              ? 'bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.85)] ring-2 ring-amber-200/70'
                              : 'bg-slate-500 ring-1 ring-slate-400/50'
                          }`}
                          style={{
                            left: `${50 + eyeGazeX * 38}%`,
                            top: `${50 + eyeGazeY * 38}%`,
                          }}
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-1 flex-1">
                        {(
                          [
                            { label: '↖', x: -0.71, y: -0.71, title: 'Diagonal Superior Esquerda' },
                            { label: '↑', x: 0, y: -1, title: 'Cima' },
                            { label: '↗', x: 0.71, y: -0.71, title: 'Diagonal Superior Direita' },
                            { label: '←', x: -1, y: 0, title: 'Esquerda' },
                            { label: '•', x: 0, y: 0, title: 'Centro' },
                            { label: '→', x: 1, y: 0, title: 'Direita' },
                            { label: '↙', x: -0.71, y: 0.71, title: 'Diagonal Inferior Esquerda' },
                            { label: '↓', x: 0, y: 1, title: 'Baixo' },
                            { label: '↘', x: 0.71, y: 0.71, title: 'Diagonal Inferior Direita' },
                          ] as const
                        ).map(dir => {
                          const isCurrent =
                            eyeGazeMode === 'manual' &&
                            Math.hypot(eyeGazeX - dir.x, eyeGazeY - dir.y) < 0.16;
                          return (
                            <button
                              key={dir.title}
                              onClick={() => setManualGaze(dir.x, dir.y)}
                              title={dir.title}
                              className={`py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                                isCurrent
                                  ? 'border-amber-400 bg-amber-500/25 text-white'
                                  : 'border-slate-800 bg-slate-900/70 hover:border-slate-700 text-slate-300'
                              }`}
                            >
                              {dir.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="font-bold text-slate-300">Simulação de Locomoção & Pulos Realistas</label>
                    <span className="text-[10px] text-amber-400 font-mono">Actions & Stuff</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'idle', label: 'Parado (Respiração Torácica)', desc: 'Movimento ribcage suave sem afundar no chão' },
                        { id: 'walk', label: 'Caminhada (Passo Firme)', desc: 'Anti-deslizamento: solas fixas ao solo a cada passo' },
                        { id: 'run', label: 'Corrida Atlética', desc: 'Arco frontal e flexão profunda de joelhos e braços' },
                        { id: 'jump_standing', label: 'Pulo Parado', desc: 'Perna líder flexiona, perna reta amortece o pouso' },
                        { id: 'jump_walk', label: 'Pulo Andando', desc: 'Passo aéreo em passada aberta com braços contrabalançados' },
                        { id: 'jump_run', label: 'Pulo Correndo (Sprint Leap)', desc: 'Impulso explosivo com salto amplo e aterrissagem ágil' },
                      ] as const
                    ).map(p => (
                      <button
                        key={p.id}
                        onClick={() => setPreviewPose(p.id)}
                        className={`p-2.5 rounded-xl border text-left font-medium transition cursor-pointer ${
                          previewPose === p.id
                            ? 'border-amber-400 bg-amber-500/20 text-white shadow-sm'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 text-slate-400'
                        }`}
                      >
                        <div className="font-bold text-xs text-white">{p.label}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5 leading-tight">{p.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Floating Notification Toast */}
      {notification && (
        <div className="absolute bottom-6 right-6 z-50 bg-slate-900 border border-amber-400/50 text-white px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2 text-xs font-semibold animate-fade-in">
          <Sparkles size={16} className="text-amber-400" />
          <span>{notification}</span>
        </div>
      )}
    </div>
  );
}
