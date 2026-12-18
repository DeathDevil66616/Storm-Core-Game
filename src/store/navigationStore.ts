import { create } from 'zustand';
import { useInputStore } from './inputStore';
import type { NavigationState } from './types';

export const useNavigationStore = create<NavigationState>((set, get) => ({
  gameState: 'menu',
  setGameState: (gameState) => set({ gameState }),

  isFullscreen: false,
  setFullscreen: (val) => {
    set({ isFullscreen: val });
    if (typeof window !== 'undefined') {
      setTimeout(() => window.dispatchEvent(new Event('resize')), 40);
      setTimeout(() => window.dispatchEvent(new Event('resize')), 180);
    }
  },
  toggleFullscreen: () => {
    const currentlyInStore = get().isFullscreen;
    const doc = typeof document !== 'undefined' ? (document as any) : null;
    const elem = doc ? (doc.documentElement as any) : null;
    const currentlyNativeFs = Boolean(
      doc && (doc.fullscreenElement || doc.webkitFullscreenElement || doc.msFullscreenElement)
    );
    const targetFs = !(currentlyInStore || currentlyNativeFs);

    if (targetFs) {
      try {
        if (elem?.requestFullscreen) {
          const p = elem.requestFullscreen({ navigationUI: 'hide' });
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } else if (elem?.webkitRequestFullscreen) {
          elem.webkitRequestFullscreen();
        } else if (elem?.msRequestFullscreen) {
          elem.msRequestFullscreen();
        }
      } catch {}
      set({ isFullscreen: true });
    } else {
      try {
        if (doc?.exitFullscreen && doc.fullscreenElement) {
          const p = doc.exitFullscreen();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } else if (doc?.webkitExitFullscreen && doc.webkitFullscreenElement) {
          doc.webkitExitFullscreen();
        } else if (doc?.msExitFullscreen && doc.msFullscreenElement) {
          doc.msExitFullscreen();
        }
      } catch {}
      set({ isFullscreen: false });
    }

    if (typeof window !== 'undefined') {
      setTimeout(() => window.dispatchEvent(new Event('resize')), 40);
      setTimeout(() => window.dispatchEvent(new Event('resize')), 180);
    }
  },

  isInventoryOpen: false,
  setInventoryOpen: (open) => {
    if (open) {
      useInputStore.getState().clearGameplayInputs();
    }
    set({ isInventoryOpen: open, ...(open ? { isCharacterStatusOpen: false } : {}) });
  },

  isCharacterStatusOpen: false,
  setCharacterStatusOpen: (open) => {
    if (open) {
      useInputStore.getState().clearGameplayInputs();
    }
    set({ isCharacterStatusOpen: open, ...(open ? { isInventoryOpen: false } : {}) });
  },
  toggleCharacterStatus: () => {
    const next = !get().isCharacterStatusOpen;
    if (next) {
      useInputStore.getState().clearGameplayInputs();
    }
    set({ isCharacterStatusOpen: next, ...(next ? { isInventoryOpen: false } : {}) });
  },

  isSettingsOpen: false,
  setSettingsOpen: (open) => {
    if (open) {
      useInputStore.getState().clearGameplayInputs();
    }
    set({ isSettingsOpen: open });
  },

  isChatOpen: false,
  setChatOpen: (open) => {
    if (open) {
      useInputStore.getState().clearGameplayInputs();
    }
    set({ isChatOpen: open });
  },

  isWorldSettingsOpen: false,
  setWorldSettingsOpen: (open) => set({ isWorldSettingsOpen: open }),

  isCharacterCreatorOpen: false,
  setCharacterCreatorOpen: (open) => set({ isCharacterCreatorOpen: open }),

  activeWardrobeModal: null,
  setActiveWardrobeModal: (modal) => set({ activeWardrobeModal: modal }),
  openWardrobeModal: (x, y, z, blockId) => set({ activeWardrobeModal: { x, y, z, blockId } }),
  closeWardrobeModal: () => set({ activeWardrobeModal: null }),

  activeNpcModalId: null,
  setActiveNpcModalId: (id) => set({ activeNpcModalId: id }),
}));
