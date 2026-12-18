import { create } from 'zustand';
import type { InputState, SprintTier } from './types';
import { useStealthStore } from './stealthStore';

let flightCheckProvider: () => boolean = () => false;
let animalHitTargetProvider: (explicitId?: string) => void = () => {};
let creativeDoubleTapFlightCallback: (now: number) => void = () => {};
let dismountHorseCallback: () => void = () => {};

export function registerInputCrossDomainHooks(hooks: {
  isFlying?: () => boolean;
  onAnimalHitTarget?: (explicitId?: string) => void;
  onJumpTriggered?: (now: number) => void;
  onDismountHorse?: () => void;
}): void {
  if (hooks.isFlying) flightCheckProvider = hooks.isFlying;
  if (hooks.onAnimalHitTarget) animalHitTargetProvider = hooks.onAnimalHitTarget;
  if (hooks.onJumpTriggered) creativeDoubleTapFlightCallback = hooks.onJumpTriggered;
  if (hooks.onDismountHorse) dismountHorseCallback = hooks.onDismountHorse;
}

export const useInputStore = create<InputState>((set, get) => ({
  keys: {},
  setKey: (code, pressed) => set((state) => ({ keys: { ...state.keys, [code]: pressed } })),

  joystickMove: { x: 0, y: 0 },
  setJoystickMove: (pos) => set({ joystickMove: pos }),

  lookDelta: { x: 0, y: 0 },
  addLookDelta: (delta) =>
    set((state) => ({
      lookDelta: { x: state.lookDelta.x + delta.x, y: state.lookDelta.y + delta.y },
    })),
  resetLookDelta: () => set({ lookDelta: { x: 0, y: 0 } }),

  holdingJump: false,
  setHoldingJump: (val) =>
    set((state) => ({
      holdingJump: val && !(state.proneToggled || useStealthStore.getState().isProne) ? true : false,
    })),
  holdingCrouch: false,
  setHoldingCrouch: (val) => set({ holdingCrouch: val }),
  holdingBlock: false,
  setHoldingBlock: (val) => set({ holdingBlock: val }),
  holdingBowDraw: false,
  bowPressCount: 0,
  setHoldingBowDraw: (val) =>
    set((state) => {
      const canDraw = Boolean(val && !(state.proneToggled || useStealthStore.getState().isProne));
      return {
        holdingBowDraw: canDraw,
        bowPressCount: canDraw ? state.bowPressCount + 1 : state.bowPressCount,
      };
    }),
  bowCancelRequested: 0,
  triggerCancelBowDraw: () =>
    set((state) => ({
      holdingBowDraw: false,
      bowCancelRequested: state.bowCancelRequested + 1,
    })),
  crouchToggled: false,
  setCrouchToggled: (val) =>
    set((state) => ({
      crouchToggled: val,
      proneToggled: val ? false : state.proneToggled,
    })),
  toggleCrouch: () =>
    set((state) => {
      const flying = flightCheckProvider();
      if (state.proneToggled) {
        // Stepping up from prone lands smoothly into stealth crouch
        return {
          proneToggled: false,
          crouchToggled: true,
          sprintToggled: !flying ? false : state.sprintToggled,
          sprintTier: !flying ? 'walk' : state.sprintTier,
          lastSprintPressTime: !flying ? 0 : state.lastSprintPressTime,
        };
      }
      const next = !state.crouchToggled;
      return {
        crouchToggled: next,
        sprintToggled: next && !flying ? false : state.sprintToggled,
        sprintTier: next && !flying ? 'walk' : state.sprintTier,
        lastSprintPressTime: next && !flying ? 0 : state.lastSprintPressTime,
      };
    }),
  proneToggled: false,
  setProneToggled: (val) =>
    set((state) => ({
      proneToggled: val,
      crouchToggled: val ? false : state.crouchToggled,
      sprintToggled: val ? false : state.sprintToggled,
      sprintTier: val ? 'walk' : state.sprintTier,
      holdingJump: val ? false : state.holdingJump,
      holdingBowDraw: val ? false : state.holdingBowDraw,
      actionJump: val ? false : state.actionJump,
      actionJumpAt: val ? 0 : state.actionJumpAt,
      actionAttackAnimal: val ? false : state.actionAttackAnimal,
      actionKick: val ? false : state.actionKick,
    })),
  toggleProne: () =>
    set((state) => {
      const flying = flightCheckProvider();
      if (flying) return state;
      const next = !state.proneToggled;
      return {
        proneToggled: next,
        crouchToggled: next ? false : state.crouchToggled,
        sprintToggled: next ? false : state.sprintToggled,
        sprintTier: next ? 'walk' : state.sprintTier,
        lastSprintPressTime: next ? 0 : state.lastSprintPressTime,
        holdingJump: next ? false : state.holdingJump,
        holdingBowDraw: next ? false : state.holdingBowDraw,
        actionJump: next ? false : state.actionJump,
        actionJumpAt: next ? 0 : state.actionJumpAt,
        actionAttackAnimal: next ? false : state.actionAttackAnimal,
        actionKick: next ? false : state.actionKick,
      };
    }),

  holdingSprint: false,
  holdingSprintTier: 'walk',
  setHoldingSprint: (val, tier) =>
    set((state) => ({
      holdingSprint: val,
      holdingSprintTier: val ? (tier ?? 'run') : 'walk',
      proneToggled: val ? false : state.proneToggled,
    })),
  sprintToggled: false,
  sprintTier: 'walk',
  lastSprintPressTime: 0,
  setSprintToggled: (val) =>
    set((state) => ({
      sprintToggled: val,
      sprintTier: val ? 'run' : 'walk',
      lastSprintPressTime: 0,
      proneToggled: val ? false : state.proneToggled,
    })),
  setSprintTier: (tier) =>
    set((state) => {
      const flying = flightCheckProvider();
      const active = tier !== 'walk';
      return {
        sprintTier: tier,
        sprintToggled: active,
        lastSprintPressTime: 0,
        crouchToggled: active && !flying ? false : state.crouchToggled,
        proneToggled: active && !flying ? false : state.proneToggled,
      };
    }),
  toggleSprint: () =>
    set((state) => {
      const now = Date.now();
      const flying = flightCheckProvider();
      let nextTier: SprintTier = 'walk';
      let nextPressTime = 0;

      if (state.sprintTier === 'walk') {
        nextTier = 'run';
        nextPressTime = now;
      } else if (state.sprintTier === 'run') {
        if (now - state.lastSprintPressTime < 320) {
          nextTier = 'fast';
          nextPressTime = 0;
        } else {
          nextTier = 'walk';
          nextPressTime = 0;
        }
      } else {
        nextTier = 'walk';
        nextPressTime = 0;
      }

      const nextActive = nextTier !== 'walk';
      return {
        sprintTier: nextTier,
        sprintToggled: nextActive,
        lastSprintPressTime: nextPressTime,
        crouchToggled: nextActive && !flying ? false : state.crouchToggled,
        proneToggled: nextActive && !flying ? false : state.proneToggled,
      };
    }),

  actionJump: false,
  actionJumpAt: 0,
  triggerJump: () => {
    if (get().proneToggled || useStealthStore.getState().isProne) return;
    creativeDoubleTapFlightCallback(Date.now());
    set({ actionJump: true, actionJumpAt: performance.now() });
  },
  consumeJump: () => set({ actionJump: false, actionJumpAt: 0 }),

  actionBreak: false,
  triggerBreak: () => set({ actionBreak: true }),
  consumeBreak: () => set({ actionBreak: false }),

  actionPlace: false,
  triggerPlace: () => set({ actionPlace: true }),
  consumePlace: () => set({ actionPlace: false }),

  actionDismountHorse: false,
  consumeDismountHorse: () => set({ actionDismountHorse: false }),
  actionTameHorse: false,
  consumeTameHorse: () => set({ actionTameHorse: false }),
  actionMountHorse: false,
  consumeMountHorse: () => set({ actionMountHorse: false }),
  actionAttackAnimal: false,
  consumeAttackAnimal: () => set({ actionAttackAnimal: false }),

  actionTameOrMountHorse: false,
  triggerTameOrMountHorse: () => set({ actionTameOrMountHorse: true, actionMountHorse: true }),
  consumeTameOrMountHorse: () => set({ actionTameOrMountHorse: false }),

  actionDodge: false,
  triggerDodge: () => set({ actionDodge: true }),
  consumeDodge: () => set({ actionDodge: false }),

  actionRoll: false,
  triggerRoll: () => set({ actionRoll: true }),
  consumeRoll: () => set({ actionRoll: false }),

  actionKick: false,
  triggerKick: () => {
    if (get().proneToggled || useStealthStore.getState().isProne) return;
    set({ actionKick: true });
  },
  consumeKick: () => set({ actionKick: false }),

  actionDive: false,
  triggerDive: () => set({ actionDive: true }),
  consumeDive: () => set({ actionDive: false }),

  actionWallKnock: false,
  triggerWallKnock: () => set({ actionWallKnock: true }),
  consumeWallKnock: () => set({ actionWallKnock: false }),

  actionThrowDecoy: false,
  triggerThrowDecoy: () => set({ actionThrowDecoy: true }),
  consumeThrowDecoy: () => set({ actionThrowDecoy: false }),

  actionHoldUp: false,
  triggerHoldUp: () => set({ actionHoldUp: true }),
  consumeHoldUp: () => set({ actionHoldUp: false }),

  triggerAttackAnimal: (animalId) => {
    if (get().proneToggled || useStealthStore.getState().isProne) return;
    animalHitTargetProvider(animalId);
    set({ actionAttackAnimal: true });
  },
  triggerTameHorse: (_horseId) =>
    set({
      actionTameOrMountHorse: true,
      actionTameHorse: true,
    }),
  triggerMountHorse: (_horseId) =>
    set({
      actionTameOrMountHorse: true,
      actionMountHorse: true,
    }),
  triggerDismountHorse: () => {
    dismountHorseCallback();
    set({ actionDismountHorse: true });
  },

  clearGameplayInputs: () =>
    set({
      keys: {},
      holdingJump: false,
      holdingCrouch: false,
      holdingSprint: false,
      holdingSprintTier: 'walk',
      holdingBlock: false,
      holdingBowDraw: false,
      joystickMove: { x: 0, y: 0 },
      actionJump: false,
      actionJumpAt: 0,
      actionBreak: false,
      actionPlace: false,
      actionDodge: false,
      actionRoll: false,
      actionKick: false,
      actionDive: false,
      actionWallKnock: false,
      actionThrowDecoy: false,
      actionHoldUp: false,
    }),
}));
