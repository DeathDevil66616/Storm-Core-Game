import { create } from 'zustand';

export type StealthStance = 'stand' | 'crouch' | 'prone' | 'cover';
export type StealthAlertPhase = 'calm' | 'suspicious' | 'alert';
export type CqcContextAction = 'takedown' | 'holdup' | 'knock_out_ground';

export interface SuspicionArcEntry {
  npcId: string;
  relAngleRad: number;
  suspicion: number; // 0..1
  state: 'suspicious' | 'investigating' | 'combat';
  distance: number;
}

export interface MarkedNpcIndicator {
  id: string;
  name: string;
  screenX: number; // 0..1 viewport normalized
  screenY: number; // 0..1 viewport normalized
  inFront: boolean;
  distance: number;
  alertState: 'calm' | 'suspicious' | 'investigating' | 'combat' | 'unconscious' | 'held_up';
  suspicion: number;
  isMarked: boolean;
  hpRatio: number;
}

export interface CqcPromptInfo {
  npcId: string;
  npcName: string;
  action: CqcContextAction;
  distance: number;
}

export interface StealthHudState {
  stance: StealthStance;
  isProne: boolean;
  isWallCover: boolean;
  wallPeekSide: -1 | 0 | 1;
  canCornerPeekLeft: boolean;
  canCornerPeekRight: boolean;
  isDiveActive: boolean;
  inFoliage: boolean;
  inShadow: boolean;
  visibilityIndex: number; // 0..100 (higher = easier to spot, 0 = near invisible)
  camouflageIndex: number; // 0..100 (100 - visibilityIndex)
  noiseLevel: number; // 0..100
  reflexActive: boolean;
  reflexProgress: number; // 0..1 remaining
  alertPhase: StealthAlertPhase;
  cqcPrompt: CqcPromptInfo | null;
  suspicionArcs: SuspicionArcEntry[];
  markedIndicators: MarkedNpcIndicator[];
  lastStealthFeedback: string;
  lastStealthFeedbackAt: number;

  setStealthSnapshot: (patch: Partial<StealthHudState>) => void;
  pushStealthFeedback: (msg: string) => void;
  resetStealthHud: () => void;
}

export const useStealthStore = create<StealthHudState>((set) => ({
  stance: 'stand',
  isProne: false,
  isWallCover: false,
  wallPeekSide: 0,
  canCornerPeekLeft: false,
  canCornerPeekRight: false,
  isDiveActive: false,
  inFoliage: false,
  inShadow: false,
  visibilityIndex: 45,
  camouflageIndex: 55,
  noiseLevel: 0,
  reflexActive: false,
  reflexProgress: 0,
  alertPhase: 'calm',
  cqcPrompt: null,
  suspicionArcs: [],
  markedIndicators: [],
  lastStealthFeedback: '',
  lastStealthFeedbackAt: 0,

  setStealthSnapshot: (patch) => set(patch),
  pushStealthFeedback: (msg) =>
    set({
      lastStealthFeedback: msg,
      lastStealthFeedbackAt: Date.now(),
    }),
  resetStealthHud: () =>
    set({
      stance: 'stand',
      isProne: false,
      isWallCover: false,
      wallPeekSide: 0,
      canCornerPeekLeft: false,
      canCornerPeekRight: false,
      isDiveActive: false,
      inFoliage: false,
      inShadow: false,
      visibilityIndex: 45,
      camouflageIndex: 55,
      noiseLevel: 0,
      reflexActive: false,
      reflexProgress: 0,
      alertPhase: 'calm',
      cqcPrompt: null,
      suspicionArcs: [],
      markedIndicators: [],
    }),
}));
