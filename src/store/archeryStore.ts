import { create } from 'zustand';

export type BowAnimationStage =
  | 'idle'
  | 'equipping'
  | 'nock'
  | 'ready'
  | 'draw'
  | 'hold'
  | 'release'
  | 'return_arrow'
  | 'empty';

export interface ArcheryHudState {
  bowHeld: boolean;
  bowStage: BowAnimationStage;
  bowDrawForce: number; // 0..1
  bowReloadProgress: number; // 0..1
  bowHasArrowNocked: boolean;
  bowArrowCount: number; // Infinity in creative mode
  bowHasQuiver: boolean;
  bowSweetSpot: boolean;
  bowLastHitAt: number;
  bowLastShotHeadshot: boolean;
  bowFeedbackMessage: string | null;
  bowFeedbackAt: number;

  setBowHudState: (patch: Partial<Omit<ArcheryHudState, 'setBowHudState' | 'recordBowHit' | 'showBowFeedback' | 'clearBowFeedback' | 'resetBowHud'>>) => void;
  recordBowHit: (isHeadshot: boolean) => void;
  showBowFeedback: (message: string) => void;
  clearBowFeedback: () => void;
  resetBowHud: () => void;
}

export const useArcheryStore = create<ArcheryHudState>((set) => ({
  bowHeld: false,
  bowStage: 'idle',
  bowDrawForce: 0,
  bowReloadProgress: 0,
  bowHasArrowNocked: false,
  bowArrowCount: 0,
  bowHasQuiver: false,
  bowSweetSpot: false,
  bowLastHitAt: 0,
  bowLastShotHeadshot: false,
  bowFeedbackMessage: null,
  bowFeedbackAt: 0,

  setBowHudState: (patch) =>
    set((state) => {
      let changed = false;
      for (const k in patch) {
        const key = k as keyof typeof patch;
        if (state[key] !== patch[key]) {
          changed = true;
          break;
        }
      }
      return changed ? { ...state, ...patch } : state;
    }),

  recordBowHit: (isHeadshot) =>
    set({
      bowLastHitAt: Date.now(),
      bowLastShotHeadshot: isHeadshot,
    }),

  showBowFeedback: (message) =>
    set({
      bowFeedbackMessage: message,
      bowFeedbackAt: Date.now(),
    }),

  clearBowFeedback: () =>
    set({
      bowFeedbackMessage: null,
      bowFeedbackAt: 0,
    }),

  resetBowHud: () =>
    set({
      bowHeld: false,
      bowStage: 'idle',
      bowDrawForce: 0,
      bowReloadProgress: 0,
      bowHasArrowNocked: false,
      bowArrowCount: 0,
      bowHasQuiver: false,
      bowSweetSpot: false,
      bowLastHitAt: 0,
      bowLastShotHeadshot: false,
      bowFeedbackMessage: null,
      bowFeedbackAt: 0,
    }),
}));
