import * as THREE from 'three';
import { CharacterAppearanceConfig, getAgeGroupProfile } from './CharacterCustomizationTypes';

const faceCanvasCache = new Map<string, THREE.CanvasTexture>();
const MAX_FACE_CACHE_ENTRIES = 360;

/**
 * Procedural High-Definition Voxel Face Generator (256x256 Texel Grid, 512x512 Canvas)
 * - Suporta TODOS os estilos de Olhos (30), Sobrancelhas (34), Narizes (16) e Bocas (22).
 * - Microexpressões graduadas (pouco / moderado / intenso) baseadas em FACS anatômico:
 *   Alegria, Dor, Concentração, Determinação, Irritação, Surpresa, Medo e Fadiga.
 * - Visemas realistas de fala: Vogais (A, E, I, O, U) e Consoantes (M/B/P, F/V, T/D/N, S/Z/C, CH/J/X, K/G/R).
 * - Olhar direcional omnidirecional (esquerda, direita, cima, baixo e diagonais) dentro dos limites anatômicos.
 * - Renderizado com THREE.NearestFilter para nitidez voxel cristalina a 60 FPS.
 */

const GRID_SIZE = 256;
const PX = 2; // 2 pixels de canvas por texel (256 * 2 = 512)

function parseHex(hex: string): [number, number, number] {
  const clean = (hex || '#e0ac69').replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  return [
    parseInt(clean.substring(0, 2), 16) || 0,
    parseInt(clean.substring(2, 4), 16) || 0,
    parseInt(clean.substring(4, 6), 16) || 0,
  ];
}

function adjustBrightness(hex: string, factor: number): string {
  const [r, g, b] = parseHex(hex);
  const nr = Math.min(255, Math.max(0, Math.round(r * factor)));
  const ng = Math.min(255, Math.max(0, Math.round(g * factor)));
  const nb = Math.min(255, Math.max(0, Math.round(b * factor)));
  return `rgb(${nr}, ${ng}, ${nb})`;
}

function mixColors(hex1: string, hex2: string, weight: number): string {
  const [r1, g1, b1] = parseHex(hex1);
  const [r2, g2, b2] = parseHex(hex2);
  const w = Math.min(1, Math.max(0, weight));
  const nr = Math.round(r1 * (1 - w) + r2 * w);
  const ng = Math.round(g1 * (1 - w) + g2 * w);
  const nb = Math.round(b1 * (1 - w) + b2 * w);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

export function getCharacterFaceCanvasTexture(
  cfg: CharacterAppearanceConfig,
  expression: string = 'neutral',
  blinkProgress: number = 0,
  gazeX?: number,
  gazeY?: number
): THREE.CanvasTexture {
  const eyeStyle = cfg.eyeStyle || 'classic_almond';
  const eyebrowStyle = cfg.eyebrowStyle || 'straight_classic';
  const noseStyle = cfg.noseStyle || 'classic_straight';
  const mouthStyle = cfg.mouthStyle || 'classic_natural';
  const eyeColor = cfg.eyeColorHex || '#4a3728';
  const rightEyeColor = cfg.heterochromiaRightEyeHex || eyeColor;
  const browColor = cfg.eyebrowColorHex || '#2b2d42';
  const skinTone = cfg.skinToneHex || '#e0ac69';
  const lipColor = cfg.lipColorHex || '#b26b6b';
  const details = (cfg.skinDetails || []).map(d => (typeof d === 'string' ? d : d?.id || '')).join(',');

  const rawExpr = (expression || 'neutral').toLowerCase();
  const expr =
    rawExpr === 'smile'
      ? 'happy'
      : rawExpr === 'blink'
      ? 'neutral'
      : rawExpr;

  // Normalização anatômica circular do olhar humano (gazeX, gazeY em [-1, 1])
  let gx = Math.max(-1, Math.min(1, gazeX !== undefined ? gazeX : (cfg.eyeGazeX ?? 0)));
  let gy = Math.max(-1, Math.min(1, gazeY !== undefined ? gazeY : (cfg.eyeGazeY ?? 0)));
  const gazeLen = Math.hypot(gx, gy);
  if (gazeLen > 1) {
    gx /= gazeLen;
    gy /= gazeLen;
  }
  const rawQGx = Math.round(gx * 6) / 6;
  const rawQGy = Math.round(gy * 6) / 6;
  const qGx = Object.is(rawQGx, -0) ? 0 : rawQGx;
  const qGy = Object.is(rawQGy, -0) ? 0 : rawQGy;

  const ageGroup = cfg.ageGroup || '18-25';
  const ageProfile = getAgeGroupProfile(ageGroup);
  const gender = cfg.gender || 'male';
  const isFemale = gender === 'female';
  const eyelashStyle = cfg.eyelashStyle || (isFemale ? 'long_curved' : 'natural');
  const eyelinerEnabled = Boolean(cfg.eyelinerEnabled);
  const eyeshadowStyle = cfg.eyeshadowStyle || 'none';
  const eyeshadowColor = cfg.eyeshadowColorHex || '#d8b4fe';
  const blushIntensity = Math.max(0, Math.min(1, cfg.blushIntensity !== undefined ? cfg.blushIntensity : (isFemale ? 0.36 : 0.10)));
  const blushColorPref = cfg.blushColorHex || '#f47286';
  const lipstickFinish = cfg.lipstickFinish || 'natural';
  const quantBlush = Math.round(blushIntensity * 10) / 10;

  const quantBlink = Math.round(blinkProgress * 4) / 4;
  const effectiveBlink = rawExpr === 'blink' ? 1 : quantBlink;
  const cacheKey = `hytale_expr_v8_${gender}_${eyelashStyle}_${eyelinerEnabled ? 1 : 0}_${eyeshadowStyle}_${eyeshadowColor}_${quantBlush}_${blushColorPref}_${lipstickFinish}_${ageGroup}_${eyeStyle}_${eyebrowStyle}_${noseStyle}_${mouthStyle}_${eyeColor}_${rightEyeColor}_${browColor}_${skinTone}_${lipColor}_${details}_${expr}_${effectiveBlink}_${qGx}_${qGy}`;

  const cached = faceCanvasCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    return new THREE.CanvasTexture(canvas);
  }

  ctx.imageSmoothingEnabled = false;

  const setPixel = (gx: number, gy: number, color: string) => {
    const ix = Math.round(gx);
    const iy = Math.round(gy);
    if (ix < 0 || ix >= GRID_SIZE || iy < 0 || iy >= GRID_SIZE) return;
    ctx.fillStyle = color;
    ctx.fillRect(ix * PX, iy * PX, PX, PX);
  };

  const fillPixels = (gx: number, gy: number, gw: number, gh: number, color: string) => {
    const sx = Math.max(0, Math.round(gx));
    const sy = Math.max(0, Math.round(gy));
    const ex = Math.min(GRID_SIZE, Math.round(gx + gw));
    const ey = Math.min(GRID_SIZE, Math.round(gy + gh));
    if (ex <= sx || ey <= sy) return;
    ctx.fillStyle = color;
    ctx.fillRect(sx * PX, sy * PX, (ex - sx) * PX, (ey - sy) * PX);
  };

  const blendPixel = (gx: number, gy: number, color: string, alpha: number) => {
    const ix = Math.round(gx);
    const iy = Math.round(gy);
    if (ix < 0 || ix >= GRID_SIZE || iy < 0 || iy >= GRID_SIZE || alpha <= 0.005) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.fillStyle = color;
    ctx.fillRect(ix * PX, iy * PX, PX, PX);
    ctx.restore();
  };

  const blendBlock = (gx: number, gy: number, gw: number, gh: number, color: string, alpha: number) => {
    if (alpha <= 0.005) return;
    const sx = Math.max(0, Math.round(gx));
    const sy = Math.max(0, Math.round(gy));
    const ex = Math.min(GRID_SIZE, Math.round(gx + gw));
    const ey = Math.min(GRID_SIZE, Math.round(gy + gh));
    if (ex <= sx || ey <= sy) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.fillStyle = color;
    ctx.fillRect(sx * PX, sy * PX, (ex - sx) * PX, (ey - sy) * PX);
    ctx.restore();
  };

  // Deslocamento vertical global do rosto para baixo (proporções mais naturais)
  const FACE_Y_SHIFT = 18;

  // =========================================================================
  // 0. PARÂMETROS CONTÍNUOS FACS (MICROEXPRESSÕES + VISEMAS DE FALA)
  // =========================================================================
  const happyLvl =
    expr === 'happy_mild' ? 0.36 : expr === 'happy' ? 0.72 : expr === 'happy_intense' ? 1.0 : expr === 'wink' ? 0.45 : 0;
  const hurtLvl =
    expr === 'hurt_mild' ? 0.36 : expr === 'hurt' ? 0.72 : expr === 'hurt_intense' ? 1.0 : 0;
  const focusedLvl =
    expr === 'focused_mild' ? 0.36 : expr === 'focused' ? 0.72 : expr === 'focused_intense' ? 1.0 : 0;
  const determinedLvl =
    expr === 'determined_mild' ? 0.36 : expr === 'determined' ? 0.72 : expr === 'determined_intense' ? 1.0 : 0;
  const angryLvl =
    expr === 'angry_mild' ? 0.36 : expr === 'angry' ? 0.72 : expr === 'angry_intense' ? 1.0 : 0;
  const surprisedLvl =
    expr === 'surprised_mild' ? 0.36 : expr === 'surprised' ? 0.72 : expr === 'surprised_intense' ? 1.0 : 0;
  const scaredLvl =
    expr === 'scared_mild' ? 0.36 : expr === 'scared' ? 0.72 : expr === 'scared_intense' ? 1.0 : 0;
  const exhaustedLvl =
    expr === 'exhausted_mild' ? 0.36 : expr === 'exhausted' ? 0.72 : expr === 'exhausted_intense' ? 1.0 : 0;

  const isWink = expr === 'wink';
  const isDeepInhale = expr === 'deep_inhale';
  const isDeepExhale = expr === 'deep_exhale';
  const speechPhoneme = expr.startsWith('speech_') ? expr.slice(7) : null;
  const isSpeechVowel =
    speechPhoneme === 'a' ||
    speechPhoneme === 'e' ||
    speechPhoneme === 'i' ||
    speechPhoneme === 'o' ||
    speechPhoneme === 'u';

  const isHappy = happyLvl > 0;
  const isHurt = hurtLvl > 0;
  const isFocused = focusedLvl > 0;
  const isDetermined = determinedLvl > 0;
  const isAngry = angryLvl > 0;
  const isSurprised = surprisedLvl > 0;
  const isScared = scaredLvl > 0;
  const isExhausted = exhaustedLvl > 0;

  // =========================================================================
  // 1. BASE DE PELE & SOMBREAMENTO ESTRUTURAL DO ROSTO
  // =========================================================================
  ctx.fillStyle = skinTone;
  ctx.fillRect(0, 0, S, S);

  const skinDark1 = adjustBrightness(skinTone, 0.94);
  const skinDark2 = adjustBrightness(skinTone, 0.86);
  const skinDark3 = adjustBrightness(skinTone, 0.78);
  const skinLight1 = adjustBrightness(skinTone, 1.06);
  const skinLight2 = adjustBrightness(skinTone, 1.12);

  fillPixels(0, 0, 256, 4, skinDark3);
  fillPixels(0, 4, 256, 4, skinDark2);
  fillPixels(0, 8, 256, 2, skinDark1);

  if (isFemale) {
    // Contorno facial feminino suave e delicado (maçãs iluminadas e mandíbula afinada sem sombras duras)
    fillPixels(0, 250, 256, 6, skinDark2);
    blendBlock(6, 238, 56, 12, skinDark1, 0.72);
    blendBlock(194, 238, 56, 12, skinDark1, 0.72);
    blendBlock(16, 218, 36, 16, skinDark1, 0.45);
    blendBlock(204, 218, 36, 16, skinDark1, 0.45);
    // Iluminador sutil no arco do cupido, ponta do nariz e queixo delicado
    blendBlock(125, 179 + FACE_Y_SHIFT, 6, 4, skinLight2, 0.28);
    blendBlock(118, 228, 20, 6, skinLight1, 0.22);
  } else {
    fillPixels(0, 248, 256, 8, skinDark3);
    fillPixels(8, 236, 64, 12, skinDark2);
    fillPixels(16, 224, 48, 12, skinDark1);
    fillPixels(184, 236, 64, 12, skinDark2);
    fillPixels(192, 224, 48, 12, skinDark1);
  }

  blendBlock(96, 38, 64, 36, skinLight1, isFemale ? 0.08 : 0.06);
  blendBlock(112, 46, 32, 16, skinLight2, isFemale ? 0.09 : 0.07);

  const detailsList = cfg.skinDetails
    ? cfg.skinDetails.map(d => (typeof d === 'string' ? d : d?.id || ''))
    : [];
  const hasBattleScar = detailsList.some(d => d.includes('scar') || d.includes('batalha'));
  const hasWarPaint = detailsList.some(d => d.includes('paint') || d.includes('runa') || d.includes('guerra'));
  const hasFreckles = detailsList.some(d => d.includes('freckle') || d.includes('sarda'));
  const hasWrinkles = detailsList.some(d => d.includes('wrinkle') || d.includes('veteran') || d.includes('ruga'));

  if (hasFreckles) {
    const freckleTone = adjustBrightness(skinTone, 0.78);
    const freckleCoords = [
      [72, 144], [80, 148], [88, 144], [96, 150], [104, 146],
      [152, 146], [160, 150], [168, 144], [176, 148], [184, 144],
      [76, 152], [92, 156], [164, 156], [180, 152], [116, 150], [140, 150],
    ];
    for (const [fx, fy] of freckleCoords) {
      fillPixels(fx, fy + FACE_Y_SHIFT, 4, 4, freckleTone);
    }
  }

  const ageWrinkleLevel = ageProfile.wrinkleLevel;
  const effectiveWrinkleLvl = Math.min(1, Math.max(ageWrinkleLevel, hasWrinkles ? 0.58 : 0));
  const wrinkleCrease = adjustBrightness(skinTone, 0.72);
  const wrinkleDeep = adjustBrightness(skinTone, 0.62);
  const wrinkleFoldLight = adjustBrightness(skinTone, 1.09);

  if (effectiveWrinkleLvl > 0.08) {
    const w = effectiveWrinkleLvl;

    // Sulcos horizontais progressivos da testa (1 -> 4 linhas onduladas com dobra de luz inferior)
    const foreheadLines: Array<{ y: number; x0: number; x1: number; minW: number; curve: number }> = [
      { y: 60, x0: 84, x1: 172, minW: 0.12, curve: 1.5 },
      { y: 50, x0: 88, x1: 168, minW: 0.30, curve: 2.0 },
      { y: 70, x0: 76, x1: 180, minW: 0.55, curve: 1.2 },
      { y: 41, x0: 96, x1: 160, minW: 0.78, curve: 2.0 },
    ];
    for (const fl of foreheadLines) {
      if (w < fl.minW) continue;
      const lineStr = Math.min(1, (w - fl.minW) / Math.max(0.22, 1 - fl.minW));
      const baseAlpha = 0.16 + lineStr * 0.48;
      const span = fl.x1 - fl.x0;
      for (let x = fl.x0; x <= fl.x1; x += 2) {
        const u = ((x - fl.x0) / span) * 2 - 1;
        const fade = Math.max(0, 1 - u * u * 0.88);
        const archY = Math.round(fl.y + u * u * fl.curve + Math.sin(x * 0.14) * (w > 0.7 ? 1 : 0));
        blendBlock(x, archY, 2, w >= 0.78 ? 3 : 2, w >= 0.78 ? wrinkleDeep : wrinkleCrease, baseAlpha * fade);
        if (w >= 0.38) {
          blendBlock(x, archY + (w >= 0.78 ? 3 : 2), 2, 2, wrinkleFoldLight, baseAlpha * 0.55 * fade);
        }
      }
    }

    // Linhas de expressão da glabela ("11" entre as sobrancelhas) & raiz nasal
    if (w >= 0.28) {
      const gAlpha = 0.18 + (w - 0.28) * 0.58;
      blendBlock(120, 74 + FACE_Y_SHIFT, 2, 16, wrinkleCrease, gAlpha);
      blendBlock(134, 74 + FACE_Y_SHIFT, 2, 16, wrinkleCrease, gAlpha);
      if (w >= 0.55) {
        blendBlock(122, 76 + FACE_Y_SHIFT, 2, 12, wrinkleFoldLight, gAlpha * 0.45);
        blendBlock(132, 76 + FACE_Y_SHIFT, 2, 12, wrinkleFoldLight, gAlpha * 0.45);
        blendBlock(120, 94 + FACE_Y_SHIFT, 16, 2, wrinkleCrease, gAlpha * 0.75);
      }
    }

    // Bolsas e sulcos infraorbitais abaixo dos olhos (envelhecimento palpebral)
    if (w >= 0.34) {
      const bagAlpha = 0.14 + (w - 0.34) * 0.52;
      const bagHue = mixColors(skinTone, '#4a3d4f', 0.25);
      for (let i = 0; i < 48; i += 2) {
        const u = i / 46;
        const arc = Math.sin(u * Math.PI);
        const yOff = Math.round(arc * (3 + w * 2));
        blendBlock(54 + i, 138 + FACE_Y_SHIFT + yOff, 2, 2, wrinkleCrease, bagAlpha * arc);
        blendBlock(154 + i, 138 + FACE_Y_SHIFT + yOff, 2, 2, wrinkleCrease, bagAlpha * arc);
        if (w >= 0.60) {
          blendBlock(56 + i, 141 + FACE_Y_SHIFT + yOff, 2, 3, bagHue, bagAlpha * 0.55 * arc);
          blendBlock(152 + i, 141 + FACE_Y_SHIFT + yOff, 2, 3, bagHue, bagAlpha * 0.55 * arc);
          blendBlock(56 + i, 136 + FACE_Y_SHIFT + yOff, 2, 2, wrinkleFoldLight, bagAlpha * 0.45 * arc);
          blendBlock(152 + i, 136 + FACE_Y_SHIFT + yOff, 2, 2, wrinkleFoldLight, bagAlpha * 0.45 * arc);
        }
      }
    }

    // Têmporas & perda sutil de volume nas maçãs do rosto / maxilar (66+ / 80+)
    if (w >= 0.62) {
      const hollowAlpha = 0.12 + (w - 0.62) * 0.42;
      for (let y = 170; y <= 220; y += 2) {
        const v = (y - 170) / 50;
        const arc = Math.sin(v * Math.PI);
        blendBlock(36 + Math.round(v * 6), y, 6, 2, skinDark2, hollowAlpha * arc);
        blendBlock(214 - Math.round(v * 6), y, 6, 2, skinDark2, hollowAlpha * arc);
      }
      // Manchas senis discretas (têmporas & bochechas) em 66-80 e +80
      if (w >= 0.80) {
        const spotColor = adjustBrightness(skinTone, 0.76);
        const spotAlpha = w >= 0.96 ? 0.34 : 0.22;
        const spots = [
          [32, 100, 4, 4], [220, 106, 4, 4], [42, 182, 4, 3],
          [208, 188, 4, 3], [68, 66, 3, 3], [186, 62, 3, 3],
        ];
        for (const [sx, sy, sw, sh] of spots) {
          blendBlock(sx, sy, sw, sh, spotColor, spotAlpha);
        }
      }
    }
  }

  // =========================================================================
  // 2. BOCHECHAS, BLUSH FEMININO, ILUMINADOR & TENSÃO EMOCIONAL GRADUADA
  // =========================================================================
  const customBlushTone = isFemale || blushIntensity > 0.14 ? blushColorPref : '#f09595';
  const blushTone = isHappy
    ? mixColors(customBlushTone, '#f47286', 0.35)
    : isAngry
    ? mixColors(customBlushTone, '#dc4b4b', 0.65)
    : isHurt
    ? mixColors(customBlushTone, '#e07272', 0.6)
    : isDeepInhale || isDeepExhale
    ? mixColors(customBlushTone, '#f0828c', 0.5)
    : isScared
    ? mixColors(skinTone, '#cbd5e1', 0.35 + scaredLvl * 0.2)
    : customBlushTone;
  const baseBlushBoost = blushIntensity * 0.34;
  const blushAlpha = isHappy
    ? Math.max(0.13 + happyLvl * 0.16, baseBlushBoost + happyLvl * 0.10)
    : isAngry
    ? 0.10 + angryLvl * 0.16 + baseBlushBoost * 0.35
    : isHurt
    ? 0.06 + hurtLvl * 0.11 + baseBlushBoost * 0.35
    : isDeepInhale
    ? 0.24 + baseBlushBoost * 0.35
    : isDeepExhale
    ? 0.20 + baseBlushBoost * 0.35
    : isScared
    ? 0.08 + scaredLvl * 0.10
    : isExhausted
    ? 0.03 + baseBlushBoost * 0.25
    : Math.max(0.06, baseBlushBoost);
  const cheekLift = isHappy
    ? Math.round(-happyLvl * 5)
    : isHurt
    ? Math.round(-hurtLvl * 3)
    : isDeepInhale
    ? -2
    : isDeepExhale
    ? 1
    : isExhausted
    ? Math.round(exhaustedLvl * 3)
    : 0;

  // Rubor orgânico elíptico suavizado (maçãs do rosto mais altas e suaves no rosto feminino)
  const blushCy = (isFemale ? 147 : 150) + FACE_Y_SHIFT;
  for (let dy = -10; dy <= 10; dy += 2) {
    for (let dx = -16; dx <= 16; dx += 2) {
      const distSq = (dx * dx) / 256 + (dy * dy) / 100;
      if (distSq > 1.0) continue;
      const falloff = (1.0 - distSq) * blushAlpha;
      blendBlock(58 + dx, blushCy + cheekLift + dy, 2, 2, blushTone, falloff);
      blendBlock(198 + dx, blushCy + cheekLift + dy, 2, 2, blushTone, falloff);
    }
  }

  if (isFemale || isHappy || expr === 'neutral') {
    const hlAlpha = isFemale ? 0.36 + happyLvl * 0.16 : 0.25 + happyLvl * 0.15;
    blendBlock(46, 141 + FACE_Y_SHIFT + cheekLift, 8, 2, skinLight2, hlAlpha);
    blendBlock(202, 141 + FACE_Y_SHIFT + cheekLift, 8, 2, skinLight2, hlAlpha);
    if (isFemale) {
      blendPixel(44, 143 + FACE_Y_SHIFT + cheekLift, '#fff7ed', 0.22);
      blendPixel(210, 143 + FACE_Y_SHIFT + cheekLift, '#fff7ed', 0.22);
    }
  }

  // Olheiras suaves graduadas por intensidade de fadiga
  if (isExhausted) {
    const bagColor = mixColors(skinTone, '#473d52', 0.22 + exhaustedLvl * 0.14);
    for (let i = 0; i < 52; i += 2) {
      const u = i / 50;
      const arc = Math.sin(u * Math.PI);
      const bagAlpha = (0.18 + exhaustedLvl * 0.36) * arc + 0.06 * exhaustedLvl;
      blendBlock(54 + i, 136 + Math.round(arc * 3), 2, 4, bagColor, bagAlpha);
      blendBlock(150 + i, 136 + Math.round(arc * 3), 2, 4, bagColor, bagAlpha);
      if (exhaustedLvl > 0.5) {
        blendBlock(56 + i, 140 + Math.round(arc * 4), 2, 2, skinDark2, 0.28 * exhaustedLvl * arc);
        blendBlock(152 + i, 140 + Math.round(arc * 4), 2, 2, skinDark2, 0.28 * exhaustedLvl * arc);
      }
    }
  }

  if (isScared) {
    blendBlock(56, 138, 48, 3, skinDark1, 0.20 + scaredLvl * 0.26);
    blendBlock(152, 138, 48, 3, skinDark1, 0.20 + scaredLvl * 0.26);
  } else if (isDeepInhale || isDeepExhale) {
    blendBlock(58, 136, 44, 2, skinDark1, 0.22);
    blendBlock(154, 136, 44, 2, skinDark1, 0.22);
    if (isDeepExhale) {
      blendBlock(82, 178, 12, 8, skinLight1, 0.22);
      blendBlock(162, 178, 12, 8, skinLight1, 0.22);
    }
  }

  // Linhas horizontais de testa graduadas
  const browRaiseTension = Math.max(surprisedLvl, scaredLvl);
  if (browRaiseTension > 0.45) {
    blendBlock(90, 50, 76, 2, skinDark1, 0.25 + browRaiseTension * 0.30);
    if (browRaiseTension > 0.85) {
      blendBlock(98, 42, 60, 2, skinDark1, 0.35);
      blendBlock(96, 58, 64, 2, skinDark1, 0.32);
    }
  } else if (isHurt) {
    blendBlock(104, 58, 48, 2, skinDark2, 0.20 + hurtLvl * 0.35);
    if (hurtLvl > 0.65) {
      blendBlock(110, 64, 36, 2, skinDark1, 0.20 + hurtLvl * 0.25);
    }
  }

  // =========================================================================
  // 3. OLHOS (TODOS OS 30 ESTILOS COM RESPOSTA ANATÔMICA GRADUADA)
  // =========================================================================
  const drawHDEyeVariant = (startX: number, baseY: number, isRight: boolean) => {
    let curEyeColor = isRight ? rightEyeColor : eyeColor;

    if (eyeStyle === 'amber_starlight') curEyeColor = '#d97706';
    else if (eyeStyle === 'emerald_crystal') curEyeColor = '#059669';
    else if (eyeStyle === 'amethyst_royal') curEyeColor = '#7e22ce';
    else if (eyeStyle === 'sapphire_deep') curEyeColor = '#1d4ed8';
    else if (eyeStyle === 'ruby_crimson') curEyeColor = '#dc2626';
    else if (eyeStyle === 'solar_gold') curEyeColor = '#eab308';
    else if (eyeStyle === 'frost_ice') curEyeColor = '#0284c7';
    else if (eyeStyle === 'obsidian_black') curEyeColor = '#18181b';
    else if (eyeStyle === 'vampire_crimson_ring') curEyeColor = '#b91c1c';
    else if (eyeStyle === 'mystic_glowing') curEyeColor = '#6366f1';
    else if (eyeStyle === 'phoenix_blaze') curEyeColor = '#ea580c';
    else if (eyeStyle === 'galaxy_nebula') curEyeColor = '#4338ca';
    else if (eyeStyle === 'cyborg_scanner_lens') curEyeColor = '#ef4444';
    else if (eyeStyle === 'cyber_neon_reticle') curEyeColor = '#06b6d4';
    else if (eyeStyle === 'synthetic_android_ring') curEyeColor = '#38bdf8';

    const lashColor = mixColors(browColor, '#12131a', 0.85);
    const lidCreaseColor = mixColors(skinTone, lashColor, 0.32);
    const softSquintFold = mixColors(skinTone, skinDark3, 0.72);
    const isVoxelCompact = eyeStyle === 'compact_voxel' || eyeStyle === 'classic_minecraft_2x2';
    const isSlim = eyeStyle === 'slim_almond' || eyeStyle === 'deep_set_stoic';
    const isWide = eyeStyle === 'wide_almond' || eyeStyle === 'soft_doe';
    const isRounded = eyeStyle === 'rounded_natural';
    const isSlanted =
      eyeStyle === 'elven_slanted' ||
      eyeStyle === 'cat_eye_sharp' ||
      eyeStyle === 'gothic_dark_eyeliner';

    const eyeWidth = isVoxelCompact ? 44 : isSlim ? 52 : isWide ? 60 : 56;
    const drawStartX = isVoxelCompact ? startX + 6 : startX;
    const baseHeight = isVoxelCompact ? 28 : isSlim ? 28 : isRounded ? 36 : 32;

    const drawFeminineEyeMakeup = (
      lidTopY: number,
      outerCornerY: number,
      isClosedEye: boolean
    ) => {
      // 1. Sombra nos olhos (acompanha pálpebra aberta, fechada, piscada ou expressão)
      if (eyeshadowStyle !== 'none') {
        const esBase = eyeshadowColor;
        const esDark = mixColors(eyeshadowColor, '#18181b', 0.45);
        const esLight = mixColors(eyeshadowColor, '#fff7ed', 0.48);
        const shadowTopY = isClosedEye ? lidTopY - 12 : lidTopY - 10;
        const shadowBotY = isClosedEye ? lidTopY : lidTopY + 2;
        const shadowH = Math.max(4, shadowBotY - shadowTopY);

        for (let i = -2; i < eyeWidth + 4; i += 2) {
          const t = Math.max(0, Math.min(1, i / Math.max(1, eyeWidth)));
          const innerToOuter = isRight ? t : 1 - t;
          const arch = Math.sin(t * Math.PI);
          const colH = Math.max(2, Math.round(shadowH * (0.45 + arch * 0.55)));
          const colY = shadowBotY - colH;

          if (eyeshadowStyle === 'soft_shimmer') {
            blendBlock(drawStartX + i, colY, 2, colH, esBase, (0.28 + arch * 0.24) * (0.65 + innerToOuter * 0.35));
            if (innerToOuter < 0.28) {
              blendBlock(drawStartX + i, shadowBotY - 4, 2, 3, esLight, 0.38);
            }
          } else if (eyeshadowStyle === 'smoky') {
            const smokyCol = mixColors(esBase, esDark, innerToOuter * 0.85);
            blendBlock(drawStartX + i, colY - 1, 2, colH + 1, smokyCol, 0.36 + innerToOuter * 0.38);
            if (!isClosedEye) {
              blendBlock(drawStartX + i, lidTopY + (baseHeight - 2), 2, 3, esDark, 0.22 + innerToOuter * 0.24);
            }
          } else if (eyeshadowStyle === 'cut_crease') {
            blendBlock(drawStartX + i, colY + 2, 2, Math.max(2, colH - 2), esLight, 0.52 * arch + 0.14);
            blendBlock(drawStartX + i, colY, 2, 2, esDark, 0.58 * arch);
          } else if (eyeshadowStyle === 'glitter_glam') {
            blendBlock(drawStartX + i, colY, 2, colH, esBase, 0.34 + arch * 0.30);
            if ((i + (isRight ? 2 : 0)) % 10 === 0 && arch > 0.4) {
              blendBlock(drawStartX + i, colY + 2, 2, 2, '#fffbeb', 0.82);
            }
          }
        }
        // Iluminador sutil no canto interno lacrimal
        const innerX = isRight ? drawStartX - 2 : drawStartX + eyeWidth;
        blendBlock(innerX, lidTopY + (isClosedEye ? -2 : 4), 3, 3, esLight, 0.45);
      }

      // 2. Delineador Gatinho (Winged Eyeliner)
      if (eyelinerEnabled) {
        const linerColor = '#0f1016';
        fillPixels(drawStartX - 1, outerCornerY - 2, eyeWidth + 2, 3, linerColor);
        const wingDir = isRight ? 1 : -1;
        const cornerX = isRight ? drawStartX + eyeWidth : drawStartX - 2;
        fillPixels(cornerX, outerCornerY - 3, 4, 3, linerColor);
        fillPixels(cornerX + wingDir * 3, outerCornerY - 5, 4, 3, linerColor);
        fillPixels(cornerX + wingDir * 6, outerCornerY - 7, 3, 2, linerColor);
      }

      // 3. Cílios Femininos Curvados (upper & outer lashes)
      if (eyelashStyle !== 'natural') {
        const outerDir = isRight ? 1 : -1;
        const cornerX = isRight ? drawStartX + eyeWidth - 2 : drawStartX;
        const lashTint = mixColors(lashColor, '#09090d', 0.9);

        // Linha superior mais definida
        fillPixels(drawStartX + 2, lidTopY - 2, eyeWidth - 4, eyelashStyle === 'dramatic' ? 4 : 3, lashTint);

        // Cílios externos curvados para cima e para fora
        const lashSteps =
          eyelashStyle === 'delicate'
            ? [
                { ox: 1, oy: -4, w: 3, h: 2 },
                { ox: 3, oy: -6, w: 3, h: 2 },
              ]
            : eyelashStyle === 'long_curved'
            ? [
                { ox: 1, oy: -4, w: 3, h: 3 },
                { ox: 3, oy: -7, w: 3, h: 3 },
                { ox: 5, oy: -10, w: 2, h: 3 },
                { ox: -5, oy: -5, w: 2, h: 3 },
              ]
            : eyelashStyle === 'winged_glam'
            ? [
                { ox: 1, oy: -4, w: 4, h: 3 },
                { ox: 4, oy: -7, w: 4, h: 3 },
                { ox: 7, oy: -10, w: 3, h: 2 },
                { ox: -4, oy: -5, w: 2, h: 3 },
                { ox: -10, oy: -4, w: 2, h: 2 },
              ]
            : [
                { ox: 1, oy: -5, w: 4, h: 3 },
                { ox: 4, oy: -8, w: 4, h: 3 },
                { ox: 7, oy: -11, w: 3, h: 3 },
                { ox: -4, oy: -6, w: 2, h: 4 },
                { ox: -10, oy: -6, w: 2, h: 4 },
                { ox: -16, oy: -5, w: 2, h: 3 },
              ];

        for (const ls of lashSteps) {
          const lx = cornerX + outerDir * ls.ox;
          const ly = (isClosedEye ? outerCornerY : lidTopY) + ls.oy;
          fillPixels(lx, ly, ls.w, ls.h, lashTint);
        }

        // Cílios inferiores discretos no canto externo quando olho aberto
        if (!isClosedEye && (eyelashStyle === 'long_curved' || eyelashStyle === 'winged_glam' || eyelashStyle === 'dramatic')) {
          const lowerY = outerCornerY + (isSlim ? 26 : isRounded ? 34 : 30);
          blendBlock(cornerX - outerDir * 2, lowerY, 2, 3, lashTint, 0.72);
          blendBlock(cornerX - outerDir * 8, lowerY, 2, 2, lashTint, 0.55);
          if (eyelashStyle === 'dramatic') {
            blendBlock(cornerX - outerDir * 14, lowerY, 2, 2, lashTint, 0.45);
          }
        }
      }
    };

    if (isWink && !isRight) {
      const arcBaseY = baseY + 22;
      if (eyeshadowStyle !== 'none' || eyelinerEnabled || eyelashStyle !== 'natural') {
        drawFeminineEyeMakeup(arcBaseY - 2, arcBaseY - 2, true);
      }
      for (let i = 0; i < eyeWidth; i += 2) {
        const u = (i / eyeWidth) * 2 - 1;
        const curveY = Math.round(arcBaseY - (1 - u * u) * 7);
        fillPixels(drawStartX + i, curveY, 2, 4, lashColor);
        blendBlock(drawStartX + i, curveY - 6, 2, 2, lidCreaseColor, 0.55);
      }
      blendBlock(drawStartX + 6, arcBaseY + 6, eyeWidth - 12, 2, mixColors(skinTone, skinDark2, 0.5), 0.45);
      return;
    }

    // Abertura ocular graduada (surpresa, medo, respiração profunda e atenção nas vogais)
    const wideScale = Math.max(surprisedLvl, scaredLvl);
    const expandTop = wideScale > 0 ? Math.round(2 + wideScale * 6) : isDeepInhale || isSpeechVowel ? 2 : 0;
    const expandBot = wideScale > 0 ? Math.round(1 + wideScale * 5) : 0;
    const startY = baseY - expandTop;
    const eyeHeight = baseHeight + expandTop + expandBot;

    const isDemon = eyeStyle === 'demon_black_sclera';
    const isCyberDark =
      eyeStyle === 'cyborg_scanner_lens' ||
      eyeStyle === 'cyber_neon_reticle' ||
      eyeStyle === 'synthetic_android_ring';
    const scleraColor = isDemon ? '#111827' : isCyberDark ? '#1e293b' : '#faf8f5';
    const scleraShadow = isDemon ? '#090d16' : isCyberDark ? '#0f172a' : '#e4dfd7';

    // Sclera + sombreamento esférico
    fillPixels(drawStartX, startY + 4, eyeWidth, eyeHeight, scleraColor);
    fillPixels(drawStartX, startY + 4, 4, eyeHeight, scleraShadow);
    fillPixels(drawStartX + eyeWidth - 4, startY + 4, 4, eyeHeight, scleraShadow);
    fillPixels(drawStartX, startY + 4, eyeWidth, 3, scleraShadow);

    // Abertura ocular visível estimada (para manter a pupila sempre dentro dos limites humanos)
    let visTop = startY + 4;
    let visBot = startY + 4 + eyeHeight;
    if (isHurt) {
      visTop = startY + Math.round(eyeHeight * (0.22 + hurtLvl * 0.34) - (2 + hurtLvl * 2) + 4);
      visBot = startY + 4 + eyeHeight - Math.round(eyeHeight * (0.15 + hurtLvl * 0.26) + (1.5 + hurtLvl * 2));
    } else {
      if (isFocused) {
        visTop = Math.max(visTop, startY + Math.round(3 + focusedLvl * 9) + 2);
        visBot = Math.min(visBot, startY + 4 + eyeHeight - Math.round(2 + focusedLvl * 5));
      }
      if (isDetermined) {
        visTop = Math.max(visTop, startY + Math.round(3 + determinedLvl * 4 + (2 + determinedLvl * 5) * 0.5) + 3);
      }
      if (isAngry) {
        visTop = Math.max(visTop, startY + Math.round(1 + angryLvl * 4 + (5 + angryLvl * 14) * 0.45) + 4);
        visBot = Math.min(visBot, startY + 4 + eyeHeight - Math.round(1 + angryLvl * 3));
      }
      if (isExhausted) {
        visTop = Math.max(visTop, startY + Math.round(eyeHeight * (0.18 + exhaustedLvl * 0.42)) + 5);
      }
      if (isDeepExhale) {
        visTop = Math.max(visTop, startY + Math.round(eyeHeight * 0.24) + 5);
      }
      if (isHappy) {
        visBot = Math.min(visBot, startY + 4 + eyeHeight - Math.round(3 + happyLvl * 10));
      }
    }
    const visOpenH = Math.max(6, visBot - visTop);
    const visCenterY = (visTop + visBot) * 0.5;

    // Deslocamento anatômico do globo ocular dentro da esclera
    const irisW = isVoxelCompact ? 24 : 32;
    const irisH = wideScale > 0 ? Math.min(eyeHeight, baseHeight + 4) : eyeHeight;
    const maxShiftX = Math.min(13, Math.round((eyeWidth - irisW) / 2));
    const gazeOffsetX = Math.round(qGx * maxShiftX);

    const maxShiftUp = Math.min(8, Math.max(3, Math.round(visOpenH * 0.34 + expandTop * 0.4)));
    const maxShiftDown = Math.min(8, Math.max(3, Math.round(visOpenH * 0.34 + expandBot * 0.4)));
    const gazeOffsetY = qGy < 0 ? Math.round(qGy * maxShiftUp) : Math.round(qGy * maxShiftDown);

    const neutralIrisCy = startY + 4 + eyeHeight * 0.5;
    const baseIrisCy = Math.round(neutralIrisCy * 0.65 + visCenterY * 0.35 + exhaustedLvl * 1.5);
    const minVisibleCy = Math.min(visCenterY, visTop + 2);
    const maxVisibleCy = Math.max(visCenterY, visBot - 2);
    const irisCy = Math.max(minVisibleCy, Math.min(maxVisibleCy, baseIrisCy + gazeOffsetY));

    const irisX = drawStartX + Math.round((eyeWidth - irisW) / 2) + gazeOffsetX;
    const irisY = irisCy - Math.round(irisH / 2);
    const irisCx = irisX + Math.round(irisW / 2);

    const iTopShadow = adjustBrightness(curEyeColor, 0.38);
    const iMidUpper = adjustBrightness(curEyeColor, 0.68);
    const iMid = curEyeColor;
    const iLowerBright = adjustBrightness(curEyeColor, 1.35);
    const iBounceGold = adjustBrightness(curEyeColor, 1.75);

    // Clip estrito ao contorno da esclera para impedir qualquer vazamento de íris/pupila na pele
    ctx.save();
    ctx.beginPath();
    ctx.rect(drawStartX * PX, (startY + 4) * PX, eyeWidth * PX, eyeHeight * PX);
    ctx.clip();

    if (eyeStyle === 'phoenix_blaze') {
      fillPixels(irisX, irisY, irisW, Math.round(irisH * 0.25), '#991b1b');
      fillPixels(irisX, irisY + Math.round(irisH * 0.25), irisW, Math.round(irisH * 0.3), '#ea580c');
      fillPixels(irisX, irisY + Math.round(irisH * 0.55), irisW, Math.round(irisH * 0.25), '#f59e0b');
      fillPixels(irisX + 4, irisY + Math.round(irisH * 0.8), irisW - 8, Math.round(irisH * 0.2), '#fef08a');
    } else if (eyeStyle === 'galaxy_nebula') {
      fillPixels(irisX, irisY, irisW, irisH, '#1e1b4b');
      fillPixels(irisX + 4, irisY + 6, irisW - 8, irisH - 12, '#6d28d9');
      fillPixels(irisX + 8, irisY + 12, irisW - 16, Math.max(8, irisH - 20), '#db2777');
      setPixel(irisX + 4, irisY + 6, '#f8fafc');
      setPixel(irisX + irisW - 6, irisY + 18, '#f0abfc');
      setPixel(irisX + 10, irisY + irisH - 6, '#38bdf8');
    } else if (eyeStyle === 'mystic_glowing') {
      fillPixels(irisX, irisY, irisW, irisH, '#312e81');
      fillPixels(irisX + 4, irisY + 4, irisW - 8, irisH - 8, '#4f46e5');
      fillPixels(irisX + 8, irisY + 8, irisW - 16, irisH - 16, '#38bdf8');
      fillPixels(irisX + Math.round(irisW / 2) - 1, irisY + 4, 2, irisH - 8, '#a5f3fc');
      fillPixels(irisX + 4, irisY + Math.round(irisH / 2) - 1, irisW - 8, 2, '#a5f3fc');
    } else if (eyeStyle === 'vampire_crimson_ring') {
      fillPixels(irisX, irisY, irisW, irisH, '#450a0a');
      fillPixels(irisX + 2, irisY + 2, irisW - 4, irisH - 4, '#dc2626');
      fillPixels(irisX + 6, irisY + 6, irisW - 12, irisH - 12, '#7f1d1d');
    } else if (eyeStyle === 'cyborg_scanner_lens') {
      fillPixels(irisX - 2, irisY, irisW + 4, irisH, '#475569');
      fillPixels(irisX + 2, irisY + 4, irisW - 4, irisH - 8, '#dc2626');
      fillPixels(irisX + 6, irisY + 8, irisW - 12, Math.max(8, irisH - 16), '#f97316');
    } else if (eyeStyle === 'cyber_neon_reticle') {
      fillPixels(irisX, irisY, irisW, irisH, '#083344');
      fillPixels(irisX + 2, irisY + 2, irisW - 4, 3, '#22d3ee');
      fillPixels(irisX + 2, irisY + irisH - 5, irisW - 4, 3, '#22d3ee');
      fillPixels(irisX + 2, irisY + 2, 3, irisH - 4, '#22d3ee');
      fillPixels(irisX + irisW - 5, irisY + 2, 3, irisH - 4, '#22d3ee');
      fillPixels(irisX + 6, irisY + Math.round(irisH / 2) - 1, irisW - 12, 2, '#67e8f9');
    } else if (eyeStyle === 'synthetic_android_ring') {
      fillPixels(irisX, irisY, irisW, irisH, '#0f172a');
      fillPixels(irisX + 3, irisY + 3, irisW - 6, irisH - 6, '#38bdf8');
      fillPixels(irisX + 7, irisY + 7, irisW - 14, irisH - 14, '#0f172a');
    } else if (isVoxelCompact) {
      fillPixels(irisX, irisY, irisW, Math.round(irisH * 0.5), iMidUpper);
      fillPixels(irisX, irisY + Math.round(irisH * 0.5), irisW, Math.round(irisH * 0.5), iMid);
      fillPixels(irisX + 4, irisY + irisH - 5, irisW - 8, 4, iLowerBright);
    } else {
      const hStep = Math.max(4, Math.floor(irisH / 5));
      fillPixels(irisX, irisY, irisW, hStep, iTopShadow);
      fillPixels(irisX, irisY + hStep, irisW, hStep, iMidUpper);
      fillPixels(irisX, irisY + hStep * 2, irisW, hStep, iMid);
      fillPixels(irisX, irisY + hStep * 3, irisW, hStep, iLowerBright);
      fillPixels(irisX + 4, irisY + hStep * 4, irisW - 8, Math.max(4, irisH - hStep * 4), iBounceGold);
    }

    for (let y = irisY; y < irisY + irisH; y += 2) {
      fillPixels(irisX, y, 3, 2, iTopShadow);
      fillPixels(irisX + irisW - 3, y, 3, 2, iTopShadow);
    }

    // Pupila com contração graduada em susto/surpresa acompanhando o olhar
    const isCat = eyeStyle === 'cat_feline_slits' || eyeStyle === 'dragon_draconic';
    const pupilColor = isDemon ? '#05070c' : '#0e1017';
    const pW = isCat ? 6 : wideScale > 0.8 ? 4 : wideScale > 0.4 ? 6 : 8;
    const pH = isCat
      ? Math.max(18, irisH - 8)
      : wideScale > 0.8
      ? 7
      : wideScale > 0.4
      ? 10
      : 14;
    fillPixels(irisCx - Math.round(pW / 2), irisCy - Math.round(pH / 2), pW, pH, pupilColor);

    // Reflexos oculares ajustados à abertura e posição atual do globo ocular
    if (!isExhausted) {
      const glintSize = wideScale > 0.5 || happyLvl > 0.5 ? 7 : 6;
      const desiredGlintX = irisX + 6;
      const desiredGlintY = isHurt ? irisY + Math.round(irisH * (0.32 + hurtLvl * 0.14)) : irisY + 6;
      const glintX = Math.max(drawStartX + 3, Math.min(drawStartX + eyeWidth - glintSize - 3, desiredGlintX));
      const glintY = Math.max(
        Math.max(startY + 5, visTop),
        Math.min(Math.min(startY + 4 + eyeHeight - glintSize - 2, visBot - glintSize), desiredGlintY)
      );
      fillPixels(glintX, glintY, glintSize, glintSize, '#ffffff');
      const subGlintX = Math.max(drawStartX + 3, Math.min(drawStartX + eyeWidth - 6, irisX + irisW - 10));
      const subGlintY = Math.max(startY + 6, Math.min(startY + 4 + eyeHeight - 6, irisY + irisH - 10));
      blendPixel(subGlintX, subGlintY, '#ffffff', 0.72);
      if (isHappy) {
        fillPixels(subGlintX, Math.max(startY + 5, irisY + 8), 4, 4, '#ffffff');
      }
    } else {
      const dullY = Math.max(visTop + 1, Math.min(startY + 4 + eyeHeight - 6, irisY + Math.round(irisH * (0.45 + exhaustedLvl * 0.18))));
      blendBlock(Math.max(drawStartX + 3, irisX + 6), dullY, 4, 4, '#ffffff', 0.65 - exhaustedLvl * 0.25);
    }

    ctx.restore();

    // =====================================================================
    // CLIPPING ANATÔMICO DE PÁLPEBRAS GRADUADO
    // =====================================================================
    if (isHurt) {
      const topRatio = 0.22 + hurtLvl * 0.34; // 0.34 (leve) -> 0.46 (dor) -> 0.56 (muita dor)
      const botRatio = 0.15 + hurtLvl * 0.26; // 0.24 -> 0.34 -> 0.41
      for (let i = 0; i < eyeWidth; i += 2) {
        const innerToOuter = isRight ? i / eyeWidth : 1 - i / eyeWidth;
        const arch = Math.sin(innerToOuter * Math.PI);
        const topDrop = Math.round(eyeHeight * topRatio - arch * (2 + hurtLvl * 2) + (1 - innerToOuter) * (1 + hurtLvl * 2.5));
        fillPixels(drawStartX + i, startY - 4, 2, topDrop + 6, skinTone);
        blendBlock(drawStartX + i, startY + topDrop - 2, 2, 3, softSquintFold, 0.35 + hurtLvl * 0.30);
        fillPixels(drawStartX + i, startY + topDrop + 1, 2, 4, lashColor);

        const botRise = Math.round(eyeHeight * botRatio + arch * (1.5 + hurtLvl * 2));
        const botY = startY + 4 + eyeHeight - botRise;
        fillPixels(drawStartX + i, botY, 2, botRise + 4, skinTone);
        fillPixels(drawStartX + i, botY - 1, 2, 2, mixColors(skinTone, lashColor, 0.35 + hurtLvl * 0.28));
        blendBlock(drawStartX + i, botY + 4, 2, 2, softSquintFold, 0.30 + hurtLvl * 0.30);
      }

      if (hurtLvl >= 0.5) {
        const outerX = isRight ? drawStartX + eyeWidth + 2 : drawStartX - 8;
        const outerDir = isRight ? 1 : -1;
        const midY = startY + Math.round(eyeHeight * 0.52);
        const cfAlpha = 0.35 + hurtLvl * 0.40;
        blendBlock(outerX, midY - 4, 6, 2, softSquintFold, cfAlpha);
        blendBlock(outerX, midY + 4, 6, 2, softSquintFold, cfAlpha);
        if (hurtLvl >= 0.85) {
          blendBlock(outerX + outerDir * 2, midY - 7, 5, 2, softSquintFold, cfAlpha * 0.8);
          blendBlock(outerX + outerDir * 2, midY + 7, 5, 2, softSquintFold, cfAlpha * 0.8);
        }
      }
    }

    if (isHappy) {
      // Duchenne cheek raise graduado (pouco feliz = 4px -> feliz = 9px -> muito feliz = 13px)
      const maxRise = Math.round(3 + happyLvl * 10);
      for (let i = 0; i < eyeWidth; i += 2) {
        const u = (i / eyeWidth) * 2 - 1;
        const rise = Math.round((1 - u * u * 0.65) * maxRise);
        const clipY = startY + 4 + eyeHeight - rise;
        fillPixels(drawStartX + i, clipY, 2, rise + 2, skinTone);
        fillPixels(drawStartX + i, clipY, 2, 2, mixColors(skinTone, lashColor, 0.25 + happyLvl * 0.25));
        blendBlock(drawStartX + i, clipY + 4, 2, 2, skinDark1, 0.25 + happyLvl * 0.30);
      }
      if (happyLvl >= 0.6) {
        const outerX = isRight ? drawStartX + eyeWidth + 2 : drawStartX - 6;
        blendBlock(outerX, startY + eyeHeight - 6, 5, 2, skinDark2, 0.25 + happyLvl * 0.30);
      }
    }

    if (isFocused) {
      const topDrop = Math.round(3 + focusedLvl * 9);
      const botRise = Math.round(2 + focusedLvl * 5);
      fillPixels(drawStartX - 2, startY - 2, eyeWidth + 4, topDrop + 2, skinTone);
      fillPixels(drawStartX, startY + topDrop - 2, eyeWidth, 4, lashColor);
      fillPixels(drawStartX, startY + 4 + eyeHeight - botRise, eyeWidth, botRise + 2, skinTone);
      fillPixels(drawStartX + 3, startY + 4 + eyeHeight - botRise - 1, eyeWidth - 6, 2, mixColors(skinTone, lashColor, 0.22 + focusedLvl * 0.20));
    }

    if (isDetermined) {
      const baseDrop = Math.round(3 + determinedLvl * 4);
      const slantDrop = Math.round(2 + determinedLvl * 5);
      for (let i = 0; i < eyeWidth; i += 2) {
        const innerToOuter = isRight ? i / eyeWidth : 1 - i / eyeWidth;
        const drop = Math.round(baseDrop + (1 - innerToOuter) * slantDrop);
        fillPixels(drawStartX + i, startY - 2, 2, drop + 2, skinTone);
        fillPixels(drawStartX + i, startY + drop, 2, 5, lashColor);
      }
    }

    if (isAngry) {
      const outerDrop = Math.round(1 + angryLvl * 4);
      const slantSpan = Math.round(5 + angryLvl * 14);
      for (let i = 0; i < eyeWidth; i += 2) {
        const innerToOuter = isRight ? i / eyeWidth : 1 - i / eyeWidth;
        const drop = Math.round(outerDrop + (1 - innerToOuter) * slantSpan);
        fillPixels(drawStartX + i, startY - 4, 2, drop + 4, skinTone);
        fillPixels(drawStartX + i, startY + drop, 2, 6, lashColor);

        const lowerTight = Math.round(1 + angryLvl * 3 + (1 - innerToOuter) * angryLvl * 2);
        const clipY = startY + 4 + eyeHeight - lowerTight;
        fillPixels(drawStartX + i, clipY, 2, lowerTight + 2, skinTone);
        blendBlock(drawStartX + i, clipY - 1, 2, 2, lashColor, 0.20 + angryLvl * 0.25);
      }
    }

    if (isExhausted) {
      const drop = Math.round(eyeHeight * (0.18 + exhaustedLvl * 0.42));
      fillPixels(drawStartX - 2, startY - 2, eyeWidth + 4, drop + 4, skinTone);
      blendBlock(drawStartX + 4, startY + drop - 1, eyeWidth - 8, 3, skinDark2, 0.30 + exhaustedLvl * 0.28);
      fillPixels(drawStartX, startY + drop + 2, eyeWidth, 5, lashColor);
    }

    if (isDeepExhale) {
      const drop = Math.round(eyeHeight * 0.24);
      fillPixels(drawStartX - 2, startY - 2, eyeWidth + 4, drop + 4, skinTone);
      blendBlock(drawStartX + 4, startY + drop - 1, eyeWidth - 8, 2, lidCreaseColor, 0.45);
      fillPixels(drawStartX, startY + drop + 2, eyeWidth, 5, lashColor);
    }

    if (!isFocused && !isDetermined && !isAngry && !isExhausted && !isHurt && !isDeepExhale) {
      fillPixels(drawStartX + 4, startY - 4, eyeWidth - 8, 8, lashColor);
      fillPixels(drawStartX, startY, 4, 4, lashColor);
      fillPixels(drawStartX + eyeWidth - 4, startY, 4, 4, lashColor);
    }

    if (isSlanted && !isHurt) {
      const wingW = eyeStyle === 'gothic_dark_eyeliner' ? 10 : 6;
      const wingY = isAngry ? startY + 2 : startY - 6;
      if (isRight) {
        fillPixels(drawStartX + eyeWidth - 2, wingY, wingW, 5, lashColor);
        if (eyeStyle === 'gothic_dark_eyeliner') {
          fillPixels(drawStartX + eyeWidth + 4, wingY - 4, 4, 4, lashColor);
        }
      } else {
        fillPixels(drawStartX - wingW + 2, wingY, wingW, 5, lashColor);
        if (eyeStyle === 'gothic_dark_eyeliner') {
          fillPixels(drawStartX - wingW - 2, wingY - 4, 4, 4, lashColor);
        }
      }
    }

    if (!isHurt) {
      const creaseY = wideScale > 0 ? startY - 12 : startY - 9;
      fillPixels(drawStartX + 8, creaseY, eyeWidth - 16, 2, lidCreaseColor);
    }

    // Maquiagem dos olhos (sombra, delineador gatinho e cílios curvados)
    if (eyeshadowStyle !== 'none' || eyelinerEnabled || eyelashStyle !== 'natural') {
      const activeLidTopY =
        effectiveBlink > 0.05
          ? startY - 4 + Math.min(eyeHeight + 4, Math.ceil(effectiveBlink * (eyeHeight + 4)))
          : isHurt
          ? startY + Math.round(eyeHeight * (0.22 + hurtLvl * 0.34))
          : isFocused
          ? startY + Math.round(3 + focusedLvl * 9)
          : isExhausted
          ? startY + Math.round(eyeHeight * (0.18 + exhaustedLvl * 0.42)) + 2
          : isDeepExhale
          ? startY + Math.round(eyeHeight * 0.24) + 2
          : startY;
      drawFeminineEyeMakeup(activeLidTopY, activeLidTopY + 2, effectiveBlink > 0.65);
    }

    if (effectiveBlink > 0.05) {
      const fullDrop = eyeHeight + 4;
      const rowsToDrop = Math.min(fullDrop, Math.ceil(effectiveBlink * fullDrop));
      fillPixels(drawStartX - 4, startY - 4, eyeWidth + 8, rowsToDrop + 2, skinTone);
      const dropLashY = startY - 4 + rowsToDrop;
      fillPixels(drawStartX, dropLashY, eyeWidth, 6, lashColor);
      if (effectiveBlink > 0.55 && (eyeshadowStyle !== 'none' || eyelinerEnabled || eyelashStyle !== 'natural')) {
        drawFeminineEyeMakeup(dropLashY, dropLashY, true);
      }
    }
  };

  drawHDEyeVariant(52, 100 + FACE_Y_SHIFT, false);
  drawHDEyeVariant(148, 100 + FACE_Y_SHIFT, true);

  // Pés de galinha etários nos cantos externos dos olhos (fora da esclera)
  if (effectiveWrinkleLvl >= 0.24) {
    const cfAlpha = 0.20 + (effectiveWrinkleLvl - 0.24) * 0.56;
    for (let step = 0; step < 14; step += 2) {
      const fade = 1 - step / 16;
      // Canto externo esquerdo (x decrescendo para fora)
      blendBlock(44 - step, 118 + FACE_Y_SHIFT - Math.round(step * 0.45), 2, 2, wrinkleCrease, cfAlpha * fade);
      blendBlock(44 - step, 124 + FACE_Y_SHIFT, 2, 2, wrinkleCrease, cfAlpha * 0.9 * fade);
      if (effectiveWrinkleLvl >= 0.50) {
        blendBlock(44 - step, 130 + FACE_Y_SHIFT + Math.round(step * 0.45), 2, 2, wrinkleCrease, cfAlpha * 0.85 * fade);
      }
      // Canto externo direito (x crescendo para fora)
      blendBlock(210 + step, 118 + FACE_Y_SHIFT - Math.round(step * 0.45), 2, 2, wrinkleCrease, cfAlpha * fade);
      blendBlock(210 + step, 124 + FACE_Y_SHIFT, 2, 2, wrinkleCrease, cfAlpha * 0.9 * fade);
      if (effectiveWrinkleLvl >= 0.50) {
        blendBlock(210 + step, 130 + FACE_Y_SHIFT + Math.round(step * 0.45), 2, 2, wrinkleCrease, cfAlpha * 0.85 * fade);
      }
    }
  }

  // =========================================================================
  // 4. SOBRANCELHAS (TODAS AS 34 VARIANTES COM RESPOSTA GRADUADA)
  // =========================================================================
  const drawHDEyebrowVariant = (baseStartX: number, isRight: boolean) => {
    const isHeavy =
      eyebrowStyle === 'bushy_thick' ||
      eyebrowStyle === 'straight_bold' ||
      eyebrowStyle === 'bushy_wild' ||
      eyebrowStyle === 'short_thick';
    const isThin =
      eyebrowStyle === 'straight_thin' || eyebrowStyle === 'feathered_soft';
    const isShort = eyebrowStyle === 'short_minimal' || eyebrowStyle === 'short_thick';

    const browWidth = isShort ? 38 : 60;
    const startX = isShort && !isRight ? baseStartX + 20 : baseStartX;

    const isScarLeft = (eyebrowStyle === 'slit_scar_left' || eyebrowStyle === 'double_slit_left') && !isRight;
    const isScarRight = eyebrowStyle === 'slit_scar_right' && isRight;
    const isDoubleScar = eyebrowStyle === 'broken_double_scar';
    const isTripleScar = eyebrowStyle === 'triple_slit_rebel';
    const isLightning = eyebrowStyle === 'lightning_cut_brow';

    const isRing = eyebrowStyle === 'pierced_eyebrow_ring';
    const isBarbell = eyebrowStyle === 'pierced_double_barbell';
    const isGem = eyebrowStyle === 'pierced_gem_stud';

    const baseY = 76 + FACE_Y_SHIFT;
    const bColor = mixColors(browColor, '#12131a', 0.85);
    const bSoftTail = mixColors(bColor, skinTone, 0.28);

    const getExprOffsetY = (gx: number): number => {
      const rawT = Math.max(0, Math.min(1, (gx - startX) / Math.max(1, browWidth)));
      const u = isRight ? rawT : 1 - rawT;

      if (isAngry) return Math.round(((1 - u) * 16 - u * 4) * (0.35 + angryLvl * 0.72));
      if (isDetermined) return Math.round(((1 - u) * 9 - u * 2) * (0.4 + determinedLvl * 0.65));
      if (isFocused) return Math.round(((1 - u) * 5 + 2) * (0.4 + focusedLvl * 0.68));
      if (isSurprised) return Math.round((-5 - surprisedLvl * 9) - Math.sin(u * Math.PI) * (2 + surprisedLvl * 3));
      if (isScared) return Math.round((-(1 - u) * (4 + scaredLvl * 8)) - u * 2);
      if (isHurt) {
        return Math.round((-(1 - u) * 6 + Math.sin(u * Math.PI * 0.7) * 5 + u * 6) * (0.45 + hurtLvl * 0.65));
      }
      if (isExhausted) return Math.round((1 + u * 5) * (0.4 + exhaustedLvl * 0.7));
      if (isDeepInhale) return Math.round(-2.5 - Math.sin(u * Math.PI) * 2.5);
      if (isDeepExhale) return Math.round(1.5 + u * 2.5);
      if (isHappy) {
        const winkExtra = isWink && !isRight ? 6 : isWink && isRight ? -3 : 0;
        return Math.round((-2 - happyLvl * 4) - Math.sin(u * Math.PI) * (1.5 + happyLvl * 2) + winkExtra);
      }
      if (isSpeechVowel) {
        return Math.round(-2 - Math.sin(u * Math.PI) * 1.5);
      }
      return 0;
    };

    const fillBrowBlock = (gx: number, gy: number, gw: number, gh: number, color: string) => {
      for (let x = gx; x < gx + gw; x += 2) {
        const dy = getExprOffsetY(x);
        fillPixels(x, gy + dy, 2, gh, color);
      }
    };

    const blendBrowBlock = (gx: number, gy: number, gw: number, gh: number, color: string, alpha: number) => {
      for (let x = gx; x < gx + gw; x += 2) {
        const dy = getExprOffsetY(x);
        for (let y = gy + dy; y < gy + dy + gh; y += 2) {
          blendPixel(x, y, color, alpha);
        }
      }
    };

    switch (eyebrowStyle) {
      case 'arched_noble':
      case 'arched_high':
      case 'arched_sharp':
      case 'dramatic_arch': {
        const peakLift = eyebrowStyle === 'dramatic_arch' || eyebrowStyle === 'arched_high' ? 8 : 6;
        if (isRight) {
          fillBrowBlock(startX, baseY + 4, 12, 8, bColor);
          fillBrowBlock(startX + 12, baseY, 24, 8, bColor);
          fillBrowBlock(startX + 36, baseY - peakLift, 16, 6, bColor);
          fillBrowBlock(startX + 52, baseY, 8, 4, bSoftTail);
        } else {
          fillBrowBlock(startX, baseY, 8, 4, bSoftTail);
          fillBrowBlock(startX + 8, baseY - peakLift, 16, 6, bColor);
          fillBrowBlock(startX + 24, baseY, 24, 8, bColor);
          fillBrowBlock(startX + 48, baseY + 4, 12, 8, bColor);
        }
        break;
      }

      case 'curved_soft':
      case 'curved_high':
      case 'feathered_soft': {
        const lift = eyebrowStyle === 'curved_high' ? -3 : 0;
        if (isRight) {
          fillBrowBlock(startX, baseY + 4 + lift, 12, 4, bColor);
          fillBrowBlock(startX + 12, baseY + lift, 32, 8, bColor);
          fillBrowBlock(startX + 44, baseY + 4 + lift, 16, 4, bSoftTail);
        } else {
          fillBrowBlock(startX, baseY + 4 + lift, 16, 4, bSoftTail);
          fillBrowBlock(startX + 16, baseY + lift, 32, 8, bColor);
          fillBrowBlock(startX + 48, baseY + 4 + lift, 12, 4, bColor);
        }
        break;
      }

      case 'tapered_blade':
      case 'straight_tapered':
      case 'goth_sharp_peak':
        if (isRight) {
          fillBrowBlock(startX, baseY + 6, 16, 8, bColor);
          fillBrowBlock(startX + 16, baseY - 2, 28, 8, bColor);
          fillBrowBlock(startX + 44, baseY - 4, 16, 4, bSoftTail);
        } else {
          fillBrowBlock(startX, baseY - 4, 16, 4, bSoftTail);
          fillBrowBlock(startX + 16, baseY - 2, 28, 8, bColor);
          fillBrowBlock(startX + 44, baseY + 6, 16, 8, bColor);
        }
        break;

      case 'feathered_wild':
      case 'bushy_wild':
        fillBrowBlock(startX, baseY, browWidth, 10, bColor);
        for (let x = startX; x < startX + browWidth; x += 6) {
          fillBrowBlock(x, baseY - 4, 4, 4, bColor);
        }
        break;

      case 'ombre_powder':
        for (let x = 0; x < browWidth; x += 4) {
          const alpha = isRight ? x / browWidth : 1 - x / browWidth;
          blendBrowBlock(startX + x, baseY, 4, 6, bColor, 0.4 + alpha * 0.5);
        }
        break;

      case 'clean_shaven_fade':
        fillBrowBlock(startX, baseY, browWidth, 8, bColor);
        if (isRight) fillBrowBlock(startX, baseY, 12, 8, mixColors(bColor, skinTone, 0.5));
        else fillBrowBlock(startX + browWidth - 12, baseY, 12, 8, mixColors(bColor, skinTone, 0.5));
        break;

      case 'double_line_cyber':
        fillBrowBlock(startX, baseY, browWidth, 4, bColor);
        fillBrowBlock(startX + 4, baseY + 8, browWidth - 8, 4, bColor);
        break;

      case 'segmented_cyber':
        fillBrowBlock(startX, baseY, 16, 6, bColor);
        fillBrowBlock(startX + 20, baseY - 2, 20, 6, bColor);
        fillBrowBlock(startX + 44, baseY, 16, 4, bColor);
        break;

      case 'tribal_notched':
        fillBrowBlock(startX, baseY, 16, 8, bColor);
        fillBrowBlock(startX + 20, baseY + 2, 16, 8, bColor);
        fillBrowBlock(startX + 40, baseY, 16, 8, bColor);
        break;

      case 'stoic_flat':
        fillBrowBlock(startX, baseY + 2, browWidth, 7, bColor);
        break;

      case 'short_minimal':
      case 'short_thick':
        fillBrowBlock(startX, baseY + 1, browWidth, isHeavy ? 9 : 6, bColor);
        break;

      case 'straight_classic':
      default:
        if (isFemale) {
          // Sobrancelha feminina delicadamente afunilada na cauda
          if (isRight) {
            fillBrowBlock(startX, baseY + 3, 16, 6, bColor);
            fillBrowBlock(startX + 16, baseY, 26, 6, bColor);
            fillBrowBlock(startX + 42, baseY - 1, 18, 4, bSoftTail);
          } else {
            fillBrowBlock(startX, baseY - 1, 18, 4, bSoftTail);
            fillBrowBlock(startX + 18, baseY, 26, 6, bColor);
            fillBrowBlock(startX + 44, baseY + 3, 16, 6, bColor);
          }
        } else {
          if (isRight) {
            fillBrowBlock(startX, baseY + 4, 16, 8, bColor);
            fillBrowBlock(startX + 16, baseY, 28, 8, bColor);
            fillBrowBlock(startX + 44, baseY, 16, 4, bSoftTail);
          } else {
            fillBrowBlock(startX, baseY, 16, 4, bSoftTail);
            fillBrowBlock(startX + 16, baseY, 28, 8, bColor);
            fillBrowBlock(startX + 44, baseY + 4, 16, 8, bColor);
          }
        }
        if (isHeavy) fillBrowBlock(startX + 8, baseY - 4, browWidth - 16, 4, bColor);
        if (isThin) fillBrowBlock(startX, baseY + 1, browWidth, 4, bColor);
        break;
    }

    if (isScarLeft || isScarRight || isDoubleScar) {
      fillBrowBlock(startX + Math.round(browWidth * 0.45), baseY - 6, 8, 18, skinTone);
    }
    if (eyebrowStyle === 'double_slit_left' && !isRight) {
      fillBrowBlock(startX + 18, baseY - 6, 6, 18, skinTone);
      fillBrowBlock(startX + 34, baseY - 6, 6, 18, skinTone);
    }
    if (isTripleScar) {
      fillBrowBlock(startX + 16, baseY - 6, 6, 18, skinTone);
      fillBrowBlock(startX + 28, baseY - 6, 6, 18, skinTone);
      fillBrowBlock(startX + 40, baseY - 6, 6, 18, skinTone);
    }
    if (isLightning) {
      fillBrowBlock(startX + 24, baseY - 6, 6, 10, skinTone);
      fillBrowBlock(startX + 30, baseY + 2, 6, 10, skinTone);
    }

    const anchorX = isRight ? startX + Math.round(browWidth * 0.72) : startX + Math.round(browWidth * 0.22);
    const anchorDy = getExprOffsetY(anchorX);
    if (isRing) {
      fillPixels(anchorX, baseY + anchorDy - 4, 6, 16, '#facc15');
      fillPixels(anchorX + 2, baseY + anchorDy - 2, 2, 12, '#ffffff');
    }
    if (isBarbell) {
      fillPixels(anchorX - 4, baseY + anchorDy - 6, 6, 6, '#cbd5e1');
      fillPixels(anchorX - 4, baseY + anchorDy + 8, 6, 6, '#cbd5e1');
      fillPixels(anchorX - 2, baseY + anchorDy - 4, 2, 16, '#94a3b8');
    }
    if (isGem) {
      fillPixels(anchorX, baseY + anchorDy, 6, 6, '#38bdf8');
      fillPixels(anchorX, baseY + anchorDy, 3, 3, '#ffffff');
    }
  };

  drawHDEyebrowVariant(48, false);
  drawHDEyebrowVariant(148, true);

  // Vincos anatômicos de glabela escalados pela intensidade emocional
  const glabellaIntensity = Math.max(angryLvl, hurtLvl);
  if (glabellaIntensity > 0) {
    const crease = adjustBrightness(skinTone, 0.75);
    const gAlpha = 0.38 + glabellaIntensity * 0.56;
    blendBlock(118, 76 + FACE_Y_SHIFT, 3, 16, crease, gAlpha);
    blendBlock(135, 76 + FACE_Y_SHIFT, 3, 16, crease, gAlpha);
    blendBlock(121, 84 + FACE_Y_SHIFT, 14, 4, skinDark2, 0.25 + glabellaIntensity * 0.40);
    if (hurtLvl >= 0.6) {
      blendBlock(118, 94 + FACE_Y_SHIFT, 20, 2, crease, 0.35 + hurtLvl * 0.45);
    }
  } else if (isDetermined || isFocused) {
    const fInt = Math.max(determinedLvl, focusedLvl);
    blendBlock(125, 82 + FACE_Y_SHIFT, 6, 8, skinDark1, 0.28 + fInt * 0.36);
  }

  // =========================================================================
  // 5. NARIZ (TODOS OS 16 ESTILOS COM MICRO-REAÇÃO UNIFICADA)
  // =========================================================================
  const nBridgeLight = adjustBrightness(skinTone, 1.14);
  const nTipSoftShadow = adjustBrightness(skinTone, 0.84);
  const nTipSpecular = adjustBrightness(skinTone, 1.22);
  const nNostrilShadow = adjustBrightness(skinTone, 0.76);

  const noseDy = (isHurt
    ? Math.round(-hurtLvl * 3.5)
    : isHappy
    ? Math.round(-happyLvl * 2)
    : isAngry
    ? Math.round(-angryLvl * 1.5)
    : isDeepInhale
    ? -1
    : isDeepExhale
    ? 1
    : isExhausted
    ? Math.round(exhaustedLvl * 1.5)
    : 0) + FACE_Y_SHIFT;
  const isFlaredNose = angryLvl >= 0.6 || scaredLvl >= 0.6 || surprisedLvl >= 0.6 || hurtLvl >= 0.6 || isDeepInhale;

  switch (noseStyle) {
    case 'button_cute':
    case 'pixie_petite':
    case 'dainty_upturned':
      fillPixels(124, 144 + noseDy, 8, 8, nBridgeLight);
      fillPixels(124, 148 + noseDy, 4, 4, nTipSpecular);
      fillPixels(120 - (isFlaredNose ? 2 : 0), 156 + noseDy, 16 + (isFlaredNose ? 4 : 0), 4, nTipSoftShadow);
      break;

    case 'soft_anime_shadow':
      fillPixels(124, 142 + noseDy, 4, 12, skinDark1);
      fillPixels(124, 152 + noseDy, 8, 4, nTipSoftShadow);
      break;

    case 'straight_noble':
    case 'elf_slender_bridge':
    case 'regal_high_bridge':
      fillPixels(124, 124 + noseDy, 4, 28, nBridgeLight);
      fillPixels(128, 124 + noseDy, 4, 28, adjustBrightness(skinTone, 0.94));
      fillPixels(120 - (isFlaredNose ? 2 : 0), 156 + noseDy, 16 + (isFlaredNose ? 4 : 0), 4, nTipSoftShadow);
      break;

    case 'aquiline_sculpted':
      fillPixels(124, 122 + noseDy, 6, 26, nBridgeLight);
      fillPixels(122, 148 + noseDy, 12, 8, nTipSpecular);
      fillPixels(118 - (isFlaredNose ? 2 : 0), 156 + noseDy, 20 + (isFlaredNose ? 4 : 0), 4, nTipSoftShadow);
      break;

    case 'broad_warrior':
      fillPixels(122, 124 + noseDy, 12, 28, nBridgeLight);
      fillPixels(124, 148 + noseDy, 8, 6, nTipSpecular);
      fillPixels(114 - (isFlaredNose ? 2 : 0), 154 + noseDy, 28 + (isFlaredNose ? 4 : 0), 6, nTipSoftShadow);
      fillPixels(114, 156 + noseDy, 4, 4, nNostrilShadow);
      fillPixels(138, 156 + noseDy, 4, 4, nNostrilShadow);
      break;

    case 'bandage_cross':
      fillPixels(108, 142 + noseDy, 40, 12, '#fef9c3');
      fillPixels(124, 142 + noseDy, 8, 12, '#f59e0b');
      fillPixels(108, 154 + noseDy, 40, 4, adjustBrightness(skinTone, 0.85));
      break;

    case 'scarred_bridge':
      fillPixels(124, 124 + noseDy, 8, 28, nBridgeLight);
      fillPixels(120, 156 + noseDy, 16, 4, nTipSoftShadow);
      fillPixels(116, 134 + noseDy, 24, 4, adjustBrightness(skinTone, 0.72));
      fillPixels(118, 138 + noseDy, 20, 2, adjustBrightness(skinTone, 1.08));
      break;

    case 'septum_gold_ring':
      fillPixels(124, 124 + noseDy, 8, 28, nBridgeLight);
      fillPixels(124, 148 + noseDy, 4, 4, nTipSpecular);
      fillPixels(120, 156 + noseDy, 16, 4, nTipSoftShadow);
      fillPixels(122, 160 + noseDy, 12, 6, '#facc15');
      fillPixels(125, 160 + noseDy, 6, 3, skinTone);
      break;

    case 'nostril_stud_diamond':
      fillPixels(124, 124 + noseDy, 8, 28, nBridgeLight);
      fillPixels(124, 148 + noseDy, 4, 4, nTipSpecular);
      fillPixels(120, 156 + noseDy, 16, 4, nTipSoftShadow);
      fillPixels(136, 150 + noseDy, 5, 5, '#38bdf8');
      fillPixels(137, 151 + noseDy, 2, 2, '#ffffff');
      break;

    case 'pierced_double_rings':
      fillPixels(124, 124 + noseDy, 8, 28, nBridgeLight);
      fillPixels(124, 148 + noseDy, 4, 4, nTipSpecular);
      fillPixels(120, 156 + noseDy, 16, 4, nTipSoftShadow);
      fillPixels(122, 160 + noseDy, 12, 5, '#facc15');
      fillPixels(136, 150 + noseDy, 4, 8, '#cbd5e1');
      break;

    case 'clean_none':
      break;

    case 'classic_straight':
    default:
      fillPixels(124, 124 + noseDy, 8, 28, nBridgeLight);
      fillPixels(124, 148 + noseDy, 4, 4, nTipSpecular);
      fillPixels(120 - (isFlaredNose ? 2 : 0), 156 + noseDy, 16 + (isFlaredNose ? 4 : 0), 4, nTipSoftShadow);
      break;
  }

  blendBlock(125, 166 + noseDy, 6, 10, skinDark1, 0.35);

  if (isHurt) {
    blendBlock(120, 134 + noseDy, 16, 2, skinDark2, 0.30 + hurtLvl * 0.45);
    blendBlock(122, 138 + noseDy, 12, 2, skinDark2, 0.20 + hurtLvl * 0.35);
    if (hurtLvl >= 0.5) {
      for (let s = 0; s < 14; s += 2) {
        const nlAlpha = (0.32 + hurtLvl * 0.36) - s * 0.022;
        blendBlock(110 - Math.round(s * 0.65), 158 + FACE_Y_SHIFT + s, 3, 2, skinDark2, nlAlpha);
        blendBlock(143 + Math.round(s * 0.65), 158 + FACE_Y_SHIFT + s, 3, 2, skinDark2, nlAlpha);
      }
    }
  } else if (happyLvl >= 0.6) {
    for (let s = 0; s < 10; s += 2) {
      const nlAlpha = (0.20 + happyLvl * 0.24) - s * 0.025;
      blendBlock(106 - Math.round(s * 0.6), 164 + FACE_Y_SHIFT + s, 2, 2, skinDark1, nlAlpha);
      blendBlock(148 + Math.round(s * 0.6), 164 + FACE_Y_SHIFT + s, 2, 2, skinDark1, nlAlpha);
    }
  }
  if (isFlaredNose && noseStyle !== 'clean_none') {
    fillPixels(114, 154 + noseDy, 4, 4, nNostrilShadow);
    fillPixels(138, 154 + noseDy, 4, 4, nNostrilShadow);
  }

  // =========================================================================
  // 6. BOCAS & VISEMAS DE FALA (22 ESTILOS + MICROEXPRESSÕES + FONEMAS)
  // =========================================================================
  const lMain = lipColor;
  const lHighlight = adjustBrightness(lipColor, 1.20);
  const lineDark = mixColors(lipColor, '#18181b', 0.68);
  const chinShadow = adjustBrightness(skinTone, 0.85);
  const cavityDark = '#291016';
  const tongueTone = '#b65b68';
  const tongueShadow = '#8e414d';
  const teethBright = '#f1ede4';
  const teethShade = '#d6cfc2';

  const lHue =
    mouthStyle === 'goth_black_lipstick'
      ? '#27272a'
      : mouthStyle === 'ruby_red_lipstick'
      ? '#b91c1c'
      : mouthStyle === 'plum_velvet_lipstick'
      ? '#581c87'
      : mouthStyle === 'cupids_bow_coral'
      ? '#f43f5e'
      : mouthStyle === 'nude_nude_lipstick'
      ? '#c89b7b'
      : mouthStyle === 'soft_blush_lips'
      ? mixColors(lipColor, '#fb7185', 0.35)
      : lMain;

  const isFullLips =
    isFemale ||
    lipstickFinish !== 'natural' ||
    mouthStyle === 'natural_full_lips' ||
    mouthStyle === 'cupids_bow_coral' ||
    mouthStyle === 'ruby_red_lipstick' ||
    mouthStyle === 'goth_black_lipstick' ||
    mouthStyle === 'plum_velvet_lipstick' ||
    mouthStyle === 'nude_nude_lipstick' ||
    mouthStyle === 'lip_gloss_rosy' ||
    mouthStyle === 'soft_blush_lips';

  const hasGloss =
    lipstickFinish === 'glossy' ||
    lipstickFinish === 'satin' ||
    (lipstickFinish !== 'matte' &&
      (mouthStyle === 'lip_gloss_rosy' ||
        mouthStyle === 'ruby_red_lipstick' ||
        mouthStyle === 'cupids_bow_coral' ||
        mouthStyle === 'small_closed_pout'));
  const lipDisplayColor = (dx: number): string => {
    if (lipstickFinish === 'ombre') {
      const centerMix = Math.max(0, 1 - Math.abs(dx) / Math.max(8, baseHalfW));
      return mixColors(lHighlight, mixColors(lHue, '#3b0764', 0.34), centerMix);
    }
    if (lipstickFinish === 'matte') {
      return mixColors(lHue, lineDark, 0.14);
    }
    return lHue;
  };

  const isCatMouth = mouthStyle === 'closed_cat_mouth';
  const hasFang = mouthStyle === 'closed_fanged_lip';
  const isSmallPout = mouthStyle === 'small_closed_pout';
  const hasWheat = mouthStyle === 'closed_straw_wheat';
  const hasPipe = mouthStyle === 'closed_pipe_smoke';
  const hasSingleRing = mouthStyle === 'lip_ring_silver';
  const hasDoubleRing = mouthStyle === 'double_lip_piercing';
  const hasLabret = mouthStyle === 'lip_labret_stud';
  const hasStitched = mouthStyle === 'stitched_scar_lip';

  const baseMouthY = 192 + FACE_Y_SHIFT;
  const baseHalfW = isSmallPout
    ? 14
    : isFocused
    ? Math.round(22 - focusedLvl * 3)
    : isHurt
    ? Math.round(23 + hurtLvl * 4)
    : happyLvl > 0.85
    ? 27
    : 24;

  const evalMouthY = (dx: number): number => {
    const u = Math.min(1, Math.abs(dx) / Math.max(8, baseHalfW));
    const s = dx / Math.max(8, baseHalfW);

    if (isHappy) {
      if (isWink) {
        const sideLift = s > 0 ? 8 : 3;
        return baseMouthY + 2 - Math.round(u * u * sideLift);
      }
      if (isCatMouth) {
        return baseMouthY + Math.round(Math.sin(Math.abs(dx) * 0.24) * 3) - Math.round(u * u * (3 + happyLvl * 4));
      }
      return baseMouthY + 2 - Math.round(u * u * (4 + happyLvl * 6));
    }

    if (isAngry) {
      return baseMouthY - 1 + Math.round(u * u * (3 + angryLvl * 4.5));
    }

    if (isHurt) {
      return baseMouthY - 1 + Math.round(u * u * (2.5 + hurtLvl * 4));
    }

    if (isExhausted) {
      return baseMouthY + 1 + Math.round(u * u * (2 + exhaustedLvl * 3));
    }

    if (isDetermined) {
      return baseMouthY - 1 + Math.round(u * u * (1 + determinedLvl * 2));
    }

    if (isFocused) {
      return baseMouthY;
    }

    if (isDeepInhale || isDeepExhale) {
      return baseMouthY + 1;
    }

    // Estado NEUTRO: assinatura do estilo
    if (mouthStyle === 'closed_smirk_left') {
      return dx < 0 ? baseMouthY - Math.round(u * u * 5) : baseMouthY;
    }
    if (mouthStyle === 'closed_smirk_right') {
      return dx > 0 ? baseMouthY - Math.round(u * u * 5) : baseMouthY;
    }
    if (mouthStyle === 'gentle_closed_smile') {
      return baseMouthY - Math.round(u * u * 4);
    }
    if (mouthStyle === 'closed_cat_mouth') {
      return baseMouthY + Math.round(Math.sin(Math.abs(dx) * 0.25) * 3);
    }
    return baseMouthY;
  };

  let anchorRightCornerY = baseMouthY;
  let anchorLeftLipY = baseMouthY + 6;
  let anchorRightLipY = baseMouthY + 6;
  let anchorCenterLowerY = baseMouthY + 10;

  const drawOvalOpenMouth = (
    halfOpenW: number,
    halfOpenH: number,
    centerY: number,
    opts: {
      fearTilt?: number;
      lipThickness?: number;
      showUpperTeeth?: number;
      showLowerTeeth?: number;
      showTongue?: 'floor' | 'tip' | 'none';
      squareFactor?: number;
    } = {}
  ) => {
    const {
      fearTilt = 0,
      lipThickness = isFullLips ? 4 : 3,
      showUpperTeeth = 2,
      showLowerTeeth = 0,
      showTongue = 'none',
      squareFactor = 0,
    } = opts;
    const lipRimColor = isFullLips ? lHue : mixColors(lHue, lineDark, 0.42);
    const outerHalfW = halfOpenW + 2;

    for (let dx = -outerHalfW; dx <= outerHalfW; dx += 2) {
      const nx = Math.min(1, Math.abs(dx) / Math.max(2, outerHalfW));
      const shapePow = 2 + squareFactor * 2; // 2 = elipse, >2 = retângulo arredondado
      const localHalfH = Math.pow(Math.max(0, 1 - Math.pow(nx, shapePow)), 1 / shapePow) * (halfOpenH + 1);
      const tilt = nx * nx * fearTilt;
      const topY = Math.round(centerY - localHalfH + tilt);
      const botY = Math.round(centerY + localHalfH + tilt);

      fillPixels(128 + dx, topY - lipThickness + 1, 2, lipThickness, lipRimColor);
      fillPixels(128 + dx, botY, 2, lipThickness, lipRimColor);

      if (Math.abs(dx) < halfOpenW) {
        const innerTop = topY + 1;
        const innerBot = botY;
        const innerH = innerBot - innerTop;
        if (innerH > 0) {
          fillPixels(128 + dx, innerTop, 2, innerH, cavityDark);

          if (showUpperTeeth > 0 && Math.abs(dx) < halfOpenW - 2 && innerH >= showUpperTeeth + 1) {
            const isGap = Math.abs(dx) % 8 === 0;
            fillPixels(128 + dx, innerTop, 2, showUpperTeeth, isGap ? teethShade : teethBright);
          }

          if (showLowerTeeth > 0 && Math.abs(dx) < halfOpenW - 3 && innerH >= showLowerTeeth + 3) {
            fillPixels(128 + dx, innerBot - showLowerTeeth, 2, showLowerTeeth, teethShade);
          }

          if (showTongue === 'floor' && Math.abs(dx) < halfOpenW - 3 && innerH >= 6) {
            const tH = Math.min(4, Math.floor(innerH * 0.4));
            fillPixels(128 + dx, innerBot - tH, 2, tH, Math.abs(dx) < halfOpenW - 5 ? tongueTone : tongueShadow);
          } else if (showTongue === 'tip' && Math.abs(dx) <= 6 && innerH >= 4) {
            // Ponta da língua atrás dos dentes superiores (T / D / N / L)
            fillPixels(128 + dx, innerTop + showUpperTeeth, 2, Math.min(3, innerH - showUpperTeeth), tongueTone);
          }
        }
      }
    }

    if (hasGloss) {
      fillPixels(126, centerY + halfOpenH + 1, 4, 2, '#ffffff');
    }
    fillPixels(118, centerY + halfOpenH + lipThickness + 4, 20, 3, chinShadow);

    anchorRightCornerY = centerY + Math.round(fearTilt * 0.7);
    anchorLeftLipY = centerY + Math.round(halfOpenH * 0.8);
    anchorRightLipY = centerY + Math.round(halfOpenH * 0.8);
    anchorCenterLowerY = centerY + halfOpenH + lipThickness + 2;
  };

  if (speechPhoneme) {
    // =====================================================================
    // VISEMAS DE FALA (VOGAIS A, E, I, O, U + CONSOANTES M/B/P, F/V, T/D/N, S/Z, CH/J, K/G)
    // =====================================================================
    switch (speechPhoneme) {
      case 'a':
        drawOvalOpenMouth(isSmallPout ? 8 : 11, 8, baseMouthY + 2, {
          showUpperTeeth: 3,
          showTongue: 'floor',
        });
        break;
      case 'e':
        drawOvalOpenMouth(isSmallPout ? 12 : 17, 5, baseMouthY + 1, {
          showUpperTeeth: 2,
          showLowerTeeth: 2,
        });
        break;
      case 'i':
        drawOvalOpenMouth(isSmallPout ? 13 : 20, 3.5, baseMouthY, {
          showUpperTeeth: 3,
          showLowerTeeth: 2,
          squareFactor: 0.25,
        });
        break;
      case 'o':
        drawOvalOpenMouth(isSmallPout ? 6 : 8, 6.5, baseMouthY + 2, {
          lipThickness: isFullLips ? 5 : 4,
          showUpperTeeth: 1,
          showTongue: 'none',
        });
        break;
      case 'u':
        drawOvalOpenMouth(5, 3.5, baseMouthY + 2, {
          lipThickness: isFullLips ? 5 : 4,
          showUpperTeeth: 0,
        });
        // Preguinhas sutis de bico nos lados
        blendBlock(118, baseMouthY, 2, 4, skinDark2, 0.45);
        blendBlock(136, baseMouthY, 2, 4, skinDark2, 0.45);
        break;
      case 'mbp': {
        // Bilabial: lábios pressionados firmemente para dentro
        const pressW = isSmallPout ? 13 : 21;
        for (let dx = -pressW; dx < pressW; dx += 2) {
          const gx = 128 + dx;
          const u = Math.abs(dx) / pressW;
          const gy = baseMouthY + Math.round(u * u * 1.5);
          if (Math.abs(dx) < pressW - 4) {
            fillPixels(gx, gy - 2, 2, 2, isFullLips ? lHue : mixColors(skinTone, lHue, 0.45));
            fillPixels(gx, gy + 3, 2, isFullLips ? 4 : 3, isFullLips ? lHue : lHighlight);
          }
          fillPixels(gx, gy, 2, 3, lineDark);
        }
        blendBlock(128 - pressW - 2, baseMouthY, 3, 4, chinShadow, 0.65);
        blendBlock(128 + pressW, baseMouthY, 3, 4, chinShadow, 0.65);
        fillPixels(118, baseMouthY + 9, 20, 3, chinShadow);
        break;
      }
      case 'fv': {
        // Labiodental: incisivos superiores repousando sobre o lábio inferior
        const fvW = isSmallPout ? 13 : 19;
        for (let dx = -fvW; dx < fvW; dx += 2) {
          const gx = 128 + dx;
          const u = Math.abs(dx) / fvW;
          const gy = baseMouthY + Math.round(u * u * 2);
          // Lábio superior levemente erguido
          if (Math.abs(dx) < fvW - 3) {
            fillPixels(gx, gy - 4, 2, 3, isFullLips ? lHue : mixColors(skinTone, lHue, 0.6));
          }
          // Lábio inferior retraído sob os dentes
          if (Math.abs(dx) < fvW - 4) {
            fillPixels(gx, gy + 3, 2, isFullLips ? 5 : 4, isFullLips ? lHue : lHighlight);
          }
          // Linha escura e dentes superiores mordendo suavemente o lábio inferior
          if (Math.abs(dx) < 10) {
            const isGap = Math.abs(dx) % 6 === 0;
            fillPixels(gx, gy - 1, 2, 2, cavityDark);
            fillPixels(gx, gy, 2, 4, isGap ? teethShade : teethBright);
          } else {
            fillPixels(gx, gy, 2, 3, lineDark);
          }
        }
        fillPixels(118, baseMouthY + 10, 20, 3, chinShadow);
        break;
      }
      case 'tdn':
        drawOvalOpenMouth(isSmallPout ? 11 : 15, 4, baseMouthY + 1, {
          showUpperTeeth: 2,
          showTongue: 'tip',
        });
        break;
      case 'sz':
        drawOvalOpenMouth(isSmallPout ? 12 : 18, 3, baseMouthY, {
          showUpperTeeth: 2,
          showLowerTeeth: 2,
          squareFactor: 0.35,
        });
        break;
      case 'chj':
        drawOvalOpenMouth(isSmallPout ? 9 : 13, 4.5, baseMouthY + 1, {
          lipThickness: isFullLips ? 5 : 4,
          showUpperTeeth: 2,
          showLowerTeeth: 2,
          squareFactor: 0.45,
        });
        break;
      case 'kg':
      default:
        drawOvalOpenMouth(isSmallPout ? 10 : 14, 5.5, baseMouthY + 2, {
          showUpperTeeth: 2,
          showTongue: 'none',
        });
        break;
    }
  } else if (isDeepInhale) {
    // Respirada funda: boca aberta arredondada puxando bastante ar
    drawOvalOpenMouth(isSmallPout ? 7 : 10, 5.5, baseMouthY + 1, {
      lipThickness: isFullLips ? 4 : 3,
      showUpperTeeth: 2,
      showTongue: 'none',
    });
  } else if (isDeepExhale) {
    // Expirada funda: lábios arredondados/entreabertos soltando o ar com força
    drawOvalOpenMouth(isSmallPout ? 5 : 7, 2.8, baseMouthY + 2, {
      lipThickness: isFullLips ? 5 : 4,
      showUpperTeeth: 0,
      showTongue: 'none',
    });
    blendBlock(114, baseMouthY + 1, 4, 4, skinDark1, 0.35);
    blendBlock(138, baseMouthY + 1, 4, 4, skinDark1, 0.35);
  } else if (isSurprised || isScared) {
    // Surpresa & Medo graduados (oval arredondada em surpresa, arqueada tensa com dentes em susto)
    if (isScared) {
      const halfOpenW = isSmallPout ? 8 + Math.round(scaredLvl * 3) : 9 + Math.round(scaredLvl * 8);
      const halfOpenH = 2.5 + scaredLvl * 5;
      drawOvalOpenMouth(halfOpenW, halfOpenH, baseMouthY + 2, {
        fearTilt: 2 + scaredLvl * 3,
        showUpperTeeth: scaredLvl > 0.5 ? 2 : 0,
        showLowerTeeth: scaredLvl > 0.85 ? 2 : 0,
        squareFactor: 0.25,
      });
    } else {
      const halfOpenW = isSmallPout ? 5 + Math.round(surprisedLvl * 3) : 6 + Math.round(surprisedLvl * 5);
      const halfOpenH = 3 + surprisedLvl * 7;
      drawOvalOpenMouth(halfOpenW, halfOpenH, baseMouthY + 1, {
        showUpperTeeth: surprisedLvl > 0.5 ? 2 : 0,
        showTongue: surprisedLvl > 0.85 ? 'floor' : 'none',
      });
    }
  } else if (isHurt && hurtLvl >= 0.55) {
    // Careta de dor moderada/intensa com dentes cerrados (zero zigue-zague)
    const startDx = -baseHalfW;
    const endDx = baseHalfW;
    const maxGapHalf = hurtLvl >= 0.9 ? 5.0 : 3.5;

    for (let dx = startDx; dx < endDx; dx += 2) {
      const gx = 128 + dx;
      const u = Math.min(1, Math.abs(dx) / Math.max(8, baseHalfW));
      const gy = evalMouthY(dx);
      const gapHalf = Math.round((1 - u * u) * maxGapHalf);
      const upperLipEdge = gy - gapHalf;
      const lowerLipEdge = gy + gapHalf + 2;

      if (Math.abs(dx) < baseHalfW - 2) {
        const bowDip = Math.abs(dx) < 3 ? 1 : 0;
        fillPixels(gx, upperLipEdge - (isFullLips ? 4 : 3) + bowDip, 2, (isFullLips ? 4 : 3) - bowDip, lHue);
      }
      if (Math.abs(dx) < baseHalfW - 4) {
        fillPixels(gx, lowerLipEdge + 1, 2, isFullLips ? 5 : 4, isFullLips ? lHue : lHighlight);
      }

      if (Math.abs(dx) < baseHalfW - 6 && gapHalf >= 1) {
        const isToothGap = Math.abs(dx) % 8 === 0;
        fillPixels(gx, upperLipEdge, 2, 2, teethShade);
        fillPixels(gx, upperLipEdge + 2, 2, Math.max(2, lowerLipEdge - upperLipEdge - 2), isToothGap ? teethShade : teethBright);
        if (hurtLvl >= 0.9 && lowerLipEdge - upperLipEdge >= 8) {
          // Linha sutil de mordida entre dentes superiores e inferiores
          blendBlock(gx, Math.round((upperLipEdge + lowerLipEdge) * 0.5), 2, 1, teethShade, 0.65);
        }
      } else {
        fillPixels(gx, upperLipEdge, 2, Math.max(2, lowerLipEdge - upperLipEdge), cavityDark);
      }

      fillPixels(gx, upperLipEdge - 1, 2, 2, lineDark);
      fillPixels(gx, lowerLipEdge, 2, 2, lineDark);
    }

    const leftCornerY = evalMouthY(startDx);
    const rightCornerY = evalMouthY(endDx - 2);
    blendBlock(128 + startDx - 3, leftCornerY - 1, 3, 6, chinShadow, 0.55 + hurtLvl * 0.30);
    blendBlock(128 + endDx + 1, rightCornerY - 1, 3, 6, chinShadow, 0.55 + hurtLvl * 0.30);
    blendBlock(120, evalMouthY(0) + 12, 16, 3, chinShadow, 0.60 + hurtLvl * 0.30);
    blendBlock(123, evalMouthY(0) + 16, 10, 2, skinDark2, 0.30 + hurtLvl * 0.25);

    anchorRightCornerY = rightCornerY;
    anchorLeftLipY = evalMouthY(-12) + 4;
    anchorRightLipY = evalMouthY(12) + 4;
    anchorCenterLowerY = evalMouthY(0) + 10;
  } else if (angryLvl >= 0.9) {
    // Fúria máxima: rosnado com dentes cerrados à mostra
    const startDx = -baseHalfW;
    const endDx = baseHalfW;
    for (let dx = startDx; dx < endDx; dx += 2) {
      const gx = 128 + dx;
      const u = Math.min(1, Math.abs(dx) / Math.max(8, baseHalfW));
      const gy = evalMouthY(dx);
      const gapHalf = Math.round((1 - u * u) * 3.5);
      const upperEdge = gy - gapHalf;
      const lowerEdge = gy + gapHalf + 2;

      if (Math.abs(dx) < baseHalfW - 3) {
        fillPixels(gx, upperEdge - 3, 2, 3, isFullLips ? lHue : mixColors(skinTone, lHue, 0.6));
        fillPixels(gx, lowerEdge + 1, 2, 4, isFullLips ? lHue : lHighlight);
      }
      if (Math.abs(dx) < baseHalfW - 5 && gapHalf >= 1) {
        const isToothGap = Math.abs(dx) % 8 === 0;
        fillPixels(gx, upperEdge, 2, lowerEdge - upperEdge, isToothGap ? teethShade : teethBright);
      } else {
        fillPixels(gx, upperEdge, 2, Math.max(2, lowerEdge - upperEdge), cavityDark);
      }
      fillPixels(gx, upperEdge - 1, 2, 2, lineDark);
      fillPixels(gx, lowerEdge, 2, 2, lineDark);
    }
    blendBlock(128 + startDx - 3, evalMouthY(startDx), 3, 6, chinShadow, 0.85);
    blendBlock(128 + endDx + 1, evalMouthY(endDx - 2), 3, 6, chinShadow, 0.85);
    fillPixels(118, evalMouthY(0) + 12, 20, 3, chinShadow);
  } else if (isHappy && happyLvl >= 0.6 && !isCatMouth && !isSmallPout && !isWink) {
    // Sorriso radiante graduado (Feliz -> Muito Feliz)
    const startDx = -baseHalfW;
    const endDx = baseHalfW;
    const maxOpen = happyLvl >= 0.9 ? 8.5 : 5.0;

    for (let dx = startDx; dx < endDx; dx += 2) {
      const gx = 128 + dx;
      const u = Math.min(1, Math.abs(dx) / Math.max(8, baseHalfW));
      const gy = evalMouthY(dx);
      const smileOpen = Math.round((1 - u * u) * maxOpen);

      if (Math.abs(dx) < baseHalfW - 2) {
        const bowDip = Math.abs(dx) < 3 ? 1 : 0;
        fillPixels(gx, gy - (isFullLips ? 4 : 2) + bowDip, 2, isFullLips ? 4 - bowDip : 2, lHue);
      }

      if (smileOpen >= 2 && Math.abs(dx) < baseHalfW - 5) {
        const teethRows = Math.min(happyLvl >= 0.9 ? 5 : 4, smileOpen);
        fillPixels(gx, gy + 1, 2, teethRows, Math.abs(dx) > baseHalfW - 9 ? teethShade : teethBright);
        if (smileOpen > teethRows) {
          fillPixels(gx, gy + 1 + teethRows, 2, smileOpen - teethRows, cavityDark);
          if (happyLvl >= 0.9 && smileOpen - teethRows >= 3 && Math.abs(dx) < 10) {
            fillPixels(gx, gy + smileOpen - 1, 2, 2, tongueTone);
          }
        }
      }

      const lowerStart = gy + 1 + smileOpen;
      if (Math.abs(dx) < baseHalfW - 5) {
        fillPixels(gx, lowerStart + 1, 2, isFullLips ? 5 : 4, isFullLips ? lHue : lHighlight);
      }

      fillPixels(gx, gy, 2, 2, lineDark);
      fillPixels(gx, lowerStart, 2, 2, lineDark);
    }

    const leftCornerY = evalMouthY(startDx);
    const rightCornerY = evalMouthY(endDx - 2);
    blendBlock(128 + startDx - 4, leftCornerY - 3, 3, 5, chinShadow, 0.55 + happyLvl * 0.25);
    blendBlock(128 + endDx + 2, rightCornerY - 3, 3, 5, chinShadow, 0.55 + happyLvl * 0.25);

    if (hasGloss) {
      fillPixels(125, evalMouthY(0) + Math.round(maxOpen) + 3, 6, 2, '#ffffff');
    }
    fillPixels(118, evalMouthY(0) + Math.round(maxOpen) + 9, 20, 3, chinShadow);

    anchorRightCornerY = rightCornerY;
    anchorLeftLipY = evalMouthY(-12) + 6;
    anchorRightLipY = evalMouthY(12) + 6;
    anchorCenterLowerY = evalMouthY(0) + Math.round(maxOpen) + 6;
  } else {
    // Boca contínua fechada ou levemente entreaberta (neutro, pouco feliz, piscadela, pouca dor, focado, determinado, irritado, cansado)
    const startDx = -baseHalfW;
    const endDx = baseHalfW;

    for (let dx = startDx; dx < endDx; dx += 2) {
      const gx = 128 + dx;
      const u = Math.min(1, Math.abs(dx) / Math.max(8, baseHalfW));
      const gy = evalMouthY(dx);

      if ((isFullLips || isAngry || isHurt) && Math.abs(dx) < baseHalfW - 4) {
        const bowDip = Math.abs(dx) < 3 ? 1 : 0;
        const upCol = isFullLips ? lipDisplayColor(dx) : mixColors(skinTone, lipDisplayColor(dx), 0.55);
        fillPixels(gx, gy - 3 + bowDip, 2, 3 - bowDip, upCol);
      }

      if (Math.abs(dx) < baseHalfW - 6) {
        const lowerH = isFullLips ? 6 : isSmallPout ? 5 : 4;
        const lowerColor =
          isFullLips || isSmallPout
            ? lipDisplayColor(dx)
            : isExhausted
            ? adjustBrightness(skinTone, 0.90)
            : lHighlight;
        fillPixels(gx, gy + 3, 2, lowerH, lowerColor);
      }

      // Fadiga moderada/intensa: entreabertura cansada / suspiro
      if (isExhausted && exhaustedLvl >= 0.55 && Math.abs(dx) < (exhaustedLvl >= 0.9 ? 13 : 10)) {
        const maxH = exhaustedLvl >= 0.9 ? 6 : 3;
        const openH = Math.round((1 - u * u * 3.5) * maxH);
        if (openH > 0) {
          fillPixels(gx, gy + 1, 2, openH, cavityDark);
        }
      }

      fillPixels(gx, gy, 2, 3, lineDark);
    }

    const leftCornerY = evalMouthY(startDx);
    const rightCornerY = evalMouthY(endDx - 2);
    if (isHappy) {
      blendBlock(128 + startDx - 3, leftCornerY - 2, 3, 4, chinShadow, 0.65);
      blendBlock(128 + endDx + 1, rightCornerY - 2, 3, 4, chinShadow, 0.65);
    } else if (isAngry || isHurt) {
      blendBlock(128 + startDx - 3, leftCornerY + 1, 3, 5, chinShadow, 0.72);
      blendBlock(128 + endDx + 1, rightCornerY + 1, 3, 5, chinShadow, 0.72);
    }

    if (hasFang) {
      const fangY = evalMouthY(-12);
      fillPixels(116, fangY + 2, 4, 5, '#ffffff');
    }

    if (hasGloss) {
      const glossY = evalMouthY(0) + 5;
      if (lipstickFinish === 'satin') {
        blendBlock(125, glossY, 6, 2, '#ffffff', 0.55);
      } else {
        fillPixels(124, glossY, 8, 2, '#ffffff');
        blendBlock(125, evalMouthY(0) - 3, 6, 1, '#fff7ed', 0.45);
      }
    }

    const centerY = evalMouthY(0);
    fillPixels(118, centerY + (isFullLips ? 11 : 9), 20, 3, chinShadow);

    anchorRightCornerY = rightCornerY;
    anchorLeftLipY = evalMouthY(-12) + 4;
    anchorRightLipY = evalMouthY(12) + 4;
    anchorCenterLowerY = centerY + 8;
  }

  // Acessórios labiais ancorados dinamicamente ao Y atual da boca
  if (hasWheat) {
    fillPixels(144, anchorRightCornerY, 24, 4, '#eab308');
    fillPixels(164, anchorRightCornerY - 6, 8, 8, '#facc15');
  }

  if (hasPipe) {
    fillPixels(140, anchorRightCornerY, 16, 6, '#78350f');
    fillPixels(152, anchorRightCornerY - 8, 8, 16, '#78350f');
    fillPixels(154, anchorRightCornerY - 12, 4, 4, '#ef4444');
  }

  if (hasSingleRing || hasDoubleRing) {
    fillPixels(114, anchorLeftLipY - 1, 4, 11, '#cbd5e1');
    fillPixels(114, anchorLeftLipY + 3, 4, 3, '#ffffff');
  }

  if (hasDoubleRing) {
    fillPixels(138, anchorRightLipY - 1, 4, 11, '#cbd5e1');
    fillPixels(138, anchorRightLipY + 3, 4, 3, '#ffffff');
  }

  if (hasLabret) {
    fillPixels(126, anchorCenterLowerY + 2, 4, 4, '#cbd5e1');
    fillPixels(126, anchorCenterLowerY + 2, 2, 2, '#ffffff');
  }

  if (hasStitched) {
    for (let x = 112; x <= 144; x += 8) {
      const sy = isSurprised || isScared || speechPhoneme ? baseMouthY - 2 : evalMouthY(x - 128) - 4;
      fillPixels(x, sy, 2, 12, '#450a0a');
    }
  }

  // =========================================================================
  // 6B. VINCOS ETÁRIOS INFERIORES (NASOLABIAIS, MARIONETE, LÁBIOS & QUEIXO)
  // =========================================================================
  if (effectiveWrinkleLvl >= 0.16) {
    const w = effectiveWrinkleLvl;
    const foldAlpha = 0.16 + w * 0.48;

    // Sulcos nasolabiais ("bigode chinês"): das abas do nariz descendo ao lado da boca
    const foldSteps = w >= 0.65 ? 36 : w >= 0.35 ? 28 : 20;
    for (let s = 0; s < foldSteps; s += 2) {
      const u = s / foldSteps;
      const arcOut = Math.round(Math.sin(u * Math.PI * 0.75) * 10 + u * 6);
      const fy = 158 + FACE_Y_SHIFT + Math.round(u * 36);
      const fade = Math.sin(u * Math.PI * 0.92);
      const thickness = w >= 0.72 ? 3 : 2;
      blendBlock(108 - arcOut, fy, thickness, 2, w >= 0.78 ? wrinkleDeep : wrinkleCrease, foldAlpha * fade);
      blendBlock(146 + arcOut, fy, thickness, 2, w >= 0.78 ? wrinkleDeep : wrinkleCrease, foldAlpha * fade);
      if (w >= 0.48) {
        blendBlock(105 - arcOut, fy, 2, 2, wrinkleFoldLight, foldAlpha * 0.48 * fade);
        blendBlock(149 + arcOut, fy, 2, 2, wrinkleFoldLight, foldAlpha * 0.48 * fade);
      }
    }

    // Linhas de marionete (cantos da boca até a linha da mandíbula) & vinco do queixo
    if (w >= 0.52) {
      const mAlpha = 0.18 + (w - 0.52) * 0.65;
      for (let s = 0; s < 22; s += 2) {
        const u = s / 22;
        const fade = 1 - u * 0.7;
        const my = 216 + Math.round(s * 0.85);
        blendBlock(94 - Math.round(u * 4), my, 2, 2, wrinkleCrease, mAlpha * fade);
        blendBlock(160 + Math.round(u * 4), my, 2, 2, wrinkleCrease, mAlpha * fade);
      }
      // Sulco horizontal abaixo do lábio inferior / queixo
      blendBlock(114, 228, 28, 2, wrinkleCrease, mAlpha * 0.85);
      if (w >= 0.76) {
        blendBlock(116, 230, 24, 2, wrinkleFoldLight, mAlpha * 0.50);
        // Pequenas rugas verticais periorais acima do lábio superior (66+ / +80)
        for (let lx = 112; lx <= 144; lx += 8) {
          blendBlock(lx, 179 + FACE_Y_SHIFT, 2, 6, wrinkleCrease, mAlpha * 0.55);
        }
      }
    }
  }

  // =========================================================================
  // 7. CICATRIZES E PINTURAS DE GUERRA TRIBAIS HD
  // =========================================================================
  if (hasBattleScar) {
    const scarTone = adjustBrightness(skinTone, 0.70);
    const scarLight = adjustBrightness(skinTone, 1.08);
    for (let y = 64 + FACE_Y_SHIFT; y <= 160 + FACE_Y_SHIFT; y += 4) {
      const x = Math.round(168 + Math.sin(y * 0.1) * 6);
      fillPixels(x, y, 4, 4, scarTone);
      if (y % 8 === 0) fillPixels(x + 4, y, 4, 4, scarLight);
    }
  }

  if (hasWarPaint) {
    const warColor = '#dc2626';
    fillPixels(36, 136 + FACE_Y_SHIFT + cheekLift, 32, 4, warColor);
    fillPixels(188, 136 + FACE_Y_SHIFT + cheekLift, 32, 4, warColor);
    fillPixels(124, 48, 8, 8, warColor);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;

  if (faceCanvasCache.size >= MAX_FACE_CACHE_ENTRIES) {
    const oldestKey = faceCanvasCache.keys().next().value;
    if (oldestKey) {
      const oldTex = faceCanvasCache.get(oldestKey);
      oldTex?.dispose();
      faceCanvasCache.delete(oldestKey);
    }
  }
  faceCanvasCache.set(cacheKey, texture);
  return texture;
}
