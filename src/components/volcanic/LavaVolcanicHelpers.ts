import * as THREE from 'three';
import { IS_MOBILE_DEVICE } from '../../utils/deviceProfile';

export const MAX_LAVA_FRAGMENTS = IS_MOBILE_DEVICE ? 220 : 540;
export const MAX_SMOKE_PUFFS = IS_MOBILE_DEVICE ? 300 : 820;
export const MAX_ACTIVE_SURFACES = IS_MOBILE_DEVICE ? 80 : 160;
export const MAX_CONCURRENT_GEYSERS = IS_MOBILE_DEVICE ? 3 : 6;
export const MAX_MINI_VOLCANO_VENTS = IS_MOBILE_DEVICE ? 56 : 110;
export const MAX_CONCURRENT_MINI_GEYSERS = IS_MOBILE_DEVICE ? 4 : 7;

export interface LavaSurfacePoint {
  x: number;
  y: number;
  z: number;
  surfaceY: number;
  isSulfur: boolean;
}

export interface MiniVolcanoVent {
  x: number;
  y: number;
  z: number;
  craterX: number;
  craterY: number;
  craterZ: number;
  craterScale: number;
  contSmokeAccum: number;
  geyserCooldown: number;
  geyserActive: boolean;
  geyserAge: number;
  geyserSmokeAccum: number;
  geyserTargetHeight: number;
  geyserIntensity: number;
  geyserSizeScale: number;
  geyserVolumeScale: number;
  geyserDecayRate: number;
  procFreq1: number;
  procFreq2: number;
  procFreq3: number;
  procPhase1: number;
  procPhase2: number;
}

export interface LavaFragment {
  active: boolean;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  sx: number;
  sy: number;
  sz: number;
  age: number;
  maxAge: number;
  floorY: number;
  isGeyserJet: boolean;
  isSulfur: boolean;
  isBubblePop: boolean;
}

export interface GeyserSmokePuff {
  active: boolean;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  rotRad: number;
  vRot: number;
  baseScale: number;
  maxScale: number;
  age: number;
  maxAge: number;
  shade: number;
  seed: number;
  isSulfur: boolean;
  isGeyserPlume: boolean;
  isMiniVolcano: boolean;
  volumeOpacity: number;
}

export interface ActiveGeyser {
  active: boolean;
  x: number;
  y: number;
  z: number;
  age: number;
  duration: number;
  targetHeight: number;
  jetVelocity: number;
  intensity: number;
  emitAccum: number;
  smokeAccum: number;
  isSulfur: boolean;
}

export const COLOR_WHITE_HOT = new THREE.Color('#fff49c');
export const COLOR_BRIGHT_YELLOW = new THREE.Color('#ffbe24');
export const COLOR_MOLTEN_ORANGE = new THREE.Color('#ff5508');
export const COLOR_COOLING_RED = new THREE.Color('#8f1605');
export const COLOR_COOLED_CRUST = new THREE.Color('#221311');

export const SULFUR_FOAM_BRIGHT = new THREE.Color('#faea78');
export const SULFUR_YELLOW_HOT = new THREE.Color('#e3bc38');
export const SULFUR_GREENISH_MID = new THREE.Color('#b5a42b');
export const SULFUR_OCHRE_WARM = new THREE.Color('#9c7320');
export const SULFUR_VISCOUS_DARK = new THREE.Color('#664915');

export const TEMP_COLOR = new THREE.Color();

export const SMOKE_DARKEST = new THREE.Color('#1e1f22');
export const SMOKE_MID_DARK = new THREE.Color('#2a2b30');
export const SMOKE_CHARCOAL = new THREE.Color('#35373d');

export const SULFUR_SMOKE_DARK = new THREE.Color('#4f4726');
export const SULFUR_SMOKE_MID = new THREE.Color('#7a6c34');
export const SULFUR_SMOKE_LIGHT = new THREE.Color('#a89443');

export const MINI_VOLC_SMOKE_DARK = new THREE.Color('#5c6068');
export const MINI_VOLC_SMOKE_MID = new THREE.Color('#7a7f88');
export const MINI_VOLC_SMOKE_LIGHT = new THREE.Color('#9ea3ad');

export function computeMiniVolcanoCraterInfo(
  wx: number,
  wy: number,
  wz: number
): { craterX: number; craterY: number; craterZ: number; craterScale: number } {
  let h =
    (Math.imul(wx | 0, 374761393) +
      Math.imul(wy | 0, 668265263) +
      Math.imul(wz | 0, 2147483647)) |
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  const rand0 = ((h >>> 0) & 0xff) * 0.0039215686;
  const rand1 = ((h >>> 8) & 0xff) * 0.0039215686;
  const rand2 = ((h >>> 16) & 0xff) * 0.0039215686;
  const rand3 = ((h >>> 24) & 0xff) * 0.0039215686;
  const variant = ((h >>> 3) & 0x7fffffff) % 6;

  const baseCx = wx + 0.50 + (rand0 - 0.5) * 0.08;
  const baseCz = wz + 0.50 + (rand1 - 0.5) * 0.08;
  const leanAng = rand2 * Math.PI * 2.0;

  let volcHeight = 0.94 + rand1 * 0.18;
  let craterScale = 1.00;
  let leanMag = 0.065 + rand3 * 0.045;

  if (variant === 1) {
    volcHeight = 0.68 + rand1 * 0.14;
    craterScale = 1.36;
    leanMag = 0.04 + rand3 * 0.03;
  } else if (variant === 2) {
    volcHeight = 1.18 + rand1 * 0.22;
    craterScale = 0.78;
    leanMag = 0.105 + rand3 * 0.055;
  } else if (variant === 3) {
    volcHeight = 0.96 + rand1 * 0.16;
    craterScale = 1.08;
  } else if (variant === 4) {
    volcHeight = 0.88 + rand1 * 0.18;
    craterScale = 0.94;
  } else if (variant === 5) {
    volcHeight = 0.92 + rand1 * 0.20;
    craterScale = 1.18;
    leanMag = 0.08 + rand3 * 0.04;
  }

  const tiltX = Math.cos(leanAng) * leanMag;
  const tiltZ = Math.sin(leanAng) * leanMag;

  return {
    craterX: baseCx + 0.94 * tiltX,
    craterY: wy + volcHeight * 0.86,
    craterZ: baseCz + 0.94 * tiltZ,
    craterScale,
  };
}

export function computeCoolingFragmentColor(
  progress: number,
  isSulfur: boolean,
  isBubblePop: boolean,
  out: THREE.Color
): void {
  const t = Math.max(0, Math.min(1, progress));
  if (isSulfur) {
    if (isBubblePop && t < 0.35) {
      out.lerpColors(SULFUR_FOAM_BRIGHT, SULFUR_YELLOW_HOT, t / 0.35);
    } else if (t < 0.25) {
      out.lerpColors(SULFUR_FOAM_BRIGHT, SULFUR_YELLOW_HOT, t / 0.25);
    } else if (t < 0.55) {
      out.lerpColors(SULFUR_YELLOW_HOT, SULFUR_GREENISH_MID, (t - 0.25) / 0.30);
    } else if (t < 0.82) {
      out.lerpColors(SULFUR_GREENISH_MID, SULFUR_OCHRE_WARM, (t - 0.55) / 0.27);
    } else {
      out.lerpColors(SULFUR_OCHRE_WARM, SULFUR_VISCOUS_DARK, (t - 0.82) / 0.18);
    }
    return;
  }
  if (t < 0.2) {
    out.lerpColors(COLOR_WHITE_HOT, COLOR_BRIGHT_YELLOW, t / 0.2);
  } else if (t < 0.5) {
    out.lerpColors(COLOR_BRIGHT_YELLOW, COLOR_MOLTEN_ORANGE, (t - 0.2) / 0.3);
  } else if (t < 0.78) {
    out.lerpColors(COLOR_MOLTEN_ORANGE, COLOR_COOLING_RED, (t - 0.5) / 0.28);
  } else {
    out.lerpColors(COLOR_COOLING_RED, COLOR_COOLED_CRUST, (t - 0.78) / 0.22);
  }
}
