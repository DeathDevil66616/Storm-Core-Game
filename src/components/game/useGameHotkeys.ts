import { useEffect } from 'react';
import { NPCManager } from '../../world/NPCManager';
import { useNavigationStore } from '../../store/navigationStore';
import { useInputStore } from '../../store/inputStore';
import { usePlayerStore } from '../../store/playerStore';
import { useInventoryStore } from '../../store/inventoryStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useWorldStore } from '../../store/worldStore';
import { useStealthStore } from '../../store/stealthStore';
import { SoundEngine } from '../../audio/SoundEngine';
import { isToolItem, isHolsterItem } from '../../world/ToolRegistry';
import { isArmorItem, isShieldItem } from '../../world/ArmorRegistry';
import { isBowItem, hasQuiverEquipped } from '../../world/ArcheryRegistry';

export function useGameLifecycle(onToggleRealtimeShader: () => void) {
  const setKey = useInputStore((s) => s.setKey);
  const triggerJump = useInputStore((s) => s.triggerJump);

  // Auto-save every 30 seconds of gameplay and on session unload
  useEffect(() => {
    const interval = setInterval(() => {
      useWorldStore.getState().autoSaveWorld();
    }, 30000);

    const handleBeforeUnload = () => {
      useWorldStore.getState().autoSaveWorld();
    };

    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      clearInterval(interval);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      useWorldStore.getState().autoSaveWorld();
    };
  }, []);

  useEffect(() => {
    const safeRequestPointerLock = () => {
      try {
        const p = document.body.requestPointerLock?.();
        if (p && typeof (p as any).catch === 'function') {
          (p as any).catch(() => {});
        }
      } catch {
        // Suppress browser pointer lock rejection
      }
    };

    const safeExitPointerLock = () => {
      try {
        if (document.pointerLockElement) {
          document.exitPointerLock?.();
        }
      } catch {}
    };

    let lastCtrlTapTime = 0;

    const handleKeyDown = (e: KeyboardEvent) => {
      const nav = useNavigationStore.getState();
      const player = usePlayerStore.getState();
      const input = useInputStore.getState();
      const inv = useInventoryStore.getState();
      const settings = useSettingsStore.getState();

      if (e.code === 'KeyO' && !nav.isChatOpen && !nav.isInventoryOpen && !nav.isCharacterStatusOpen && !nav.isCharacterCreatorOpen && nav.activeWardrobeModal === null && nav.activeNpcModalId === null) {
        e.preventDefault();
        if (nav.isSettingsOpen) {
          nav.setSettingsOpen(false);
        } else {
          safeExitPointerLock();
          nav.setSettingsOpen(true);
        }
        return;
      }

      if (e.code === 'Escape') {
        if (nav.isSettingsOpen) {
          e.preventDefault();
          nav.setSettingsOpen(false);
          return;
        }
        if (
          !document.pointerLockElement &&
          !nav.isChatOpen &&
          !nav.isInventoryOpen &&
          !nav.isCharacterStatusOpen &&
          !nav.isCharacterCreatorOpen &&
          nav.activeWardrobeModal === null &&
          nav.activeNpcModalId === null
        ) {
          e.preventDefault();
          nav.setSettingsOpen(true);
          return;
        }
      }

      if (
        nav.isChatOpen ||
        nav.isInventoryOpen ||
        nav.isCharacterStatusOpen ||
        nav.isSettingsOpen ||
        nav.isCharacterCreatorOpen ||
        nav.activeWardrobeModal !== null ||
        nav.activeNpcModalId !== null
      ) {
        return;
      }

      if (e.code === 'KeyN') {
        e.preventDefault();
        safeExitPointerLock();
        const mgr = NPCManager.getInstance();
        const all = mgr.getAllNPCs();
        nav.setActiveNpcModalId(all.length > 0 ? all[0].id : '__roster__');
        return;
      }

      if (e.code === 'KeyU') {
        e.preventDefault();
        safeExitPointerLock();
        nav.setCharacterCreatorOpen(true);
        return;
      }

      if (e.code === 'KeyT' || e.code === 'Slash' || e.code === 'Enter') {
        e.preventDefault();
        safeExitPointerLock();
        nav.setChatOpen(true);
        return;
      }

      if (e.code === 'F3') {
        e.preventDefault();
        settings.toggleCoordinatesHud();
        return;
      }

      if (e.code === 'F4') {
        e.preventDefault();
        settings.toggleWailaHud();
        return;
      }

      if (e.code === 'F5') {
        e.preventDefault();
        player.cycleCameraMode();
        return;
      }

      if (e.code === 'KeyB') {
        e.preventDefault();
        player.toggleShoulderSide();
        return;
      }

      if (e.code === 'F7') {
        e.preventDefault();
        safeExitPointerLock();
        onToggleRealtimeShader();
        return;
      }

      if (e.code === 'F11') {
        e.preventDefault();
        nav.toggleFullscreen();
        return;
      }

      if (e.repeat) return;
      setKey(e.code, true);

      if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
        const nowCtrl = Date.now();
        const isFastDoubleCtrl = nowCtrl - lastCtrlTapTime < 320;
        lastCtrlTapTime = nowCtrl;
        input.setHoldingSprint(true, isFastDoubleCtrl ? 'fast' : 'run');
        if (!player.isFlying && input.crouchToggled) {
          input.setCrouchToggled(false);
        }
      }
      if (e.code === 'KeyR') {
        input.toggleSprint();
      }

      if (e.code === 'Space') {
        if (input.proneToggled || useStealthStore.getState().isProne) {
          e.preventDefault();
          return;
        }
        input.setHoldingJump(true);
        triggerJump();
        e.preventDefault();
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        input.setHoldingCrouch(true);
        if (input.crouchToggled) {
          input.setCrouchToggled(false);
        }
      }
      if (e.code === 'KeyC') {
        const isCurrentlySprinting =
          !player.isFlying &&
          !player.mountedHorseId &&
          (input.sprintToggled || input.holdingSprint);
        if (isCurrentlySprinting) {
          input.triggerDive();
        } else {
          input.toggleCrouch();
        }
      }
      if (e.code === 'KeyP') {
        e.preventDefault();
        input.toggleProne();
      }
      if (e.code === 'KeyY') {
        e.preventDefault();
        const st = useStealthStore.getState();
        if (st.isWallCover) {
          input.triggerWallKnock();
        } else {
          input.triggerThrowDecoy();
        }
      }

      const digitMatch = e.code.match(/^Digit([1-9])$/);
      if (digitMatch) {
        const slotIdx = parseInt(digitMatch[1], 10) - 1;
        if (input.holdingBowDraw) {
          input.triggerCancelBowDraw();
        }
        inv.setSelectedSlotIndex(slotIdx);
      }

      if (e.code === 'KeyQ') {
        e.preventDefault();
        inv.dropActiveHotbarItem(e.ctrlKey || e.shiftKey);
      }

      if (e.code === 'AltLeft' || e.code === 'AltRight') {
        e.preventDefault();
        input.triggerDodge();
      }

      if (e.code === 'KeyK') {
        e.preventDefault();
        input.triggerRoll();
      }

      if (e.code === 'KeyF') {
        e.preventDefault();
        if (!(input.proneToggled || useStealthStore.getState().isProne)) {
          input.triggerAttackAnimal();
        }
      }

      if (e.code === 'KeyL') {
        e.preventDefault();
        if (!(input.proneToggled || useStealthStore.getState().isProne)) {
          input.triggerKick();
        }
      }

      if (e.code === 'KeyJ') {
        if (isBowItem(inv.selectedBlock)) {
          e.preventDefault();
          if (!(input.proneToggled || useStealthStore.getState().isProne)) {
            input.setHoldingBowDraw(true);
          }
        } else if (isShieldItem(inv.equippedArmor.shield) || isShieldItem(inv.selectedBlock)) {
          e.preventDefault();
          input.setHoldingBlock(true);
        }
      }

      if (e.code === 'KeyG') {
        e.preventDefault();
        const stealthState = useStealthStore.getState();
        if (stealthState.cqcPrompt?.action === 'holdup') {
          input.triggerHoldUp();
        } else if (player.lookedAtAnimal?.kind === 'npc') {
          safeExitPointerLock();
          NPCManager.getInstance().interactWithNPC(player.lookedAtAnimal.id, 'greet');
          nav.setActiveNpcModalId(player.lookedAtAnimal.id);
        } else if (player.mountedHorseId) {
          input.triggerDismountHorse();
        } else if (player.lookedAtAnimal?.kind === 'horse') {
          if (player.lookedAtAnimal.isTamed) {
            input.triggerMountHorse();
          } else {
            input.triggerTameHorse();
          }
        } else {
          input.triggerMountHorse();
        }
      }

      if (e.code === 'KeyZ') {
        e.preventDefault();
        if (input.holdingBowDraw) input.triggerCancelBowDraw();
        if (inv.activeToolSlot === 'sword') {
          inv.setActiveToolSlot('hotbar');
        } else if (inv.equippedHolsters.sword > 0 && inv.equippedTools.sword > 0) {
          inv.setActiveToolSlot('sword');
        }
      }

      if (e.code === 'KeyX') {
        if (player.mountedHorseId || player.seatedFurniture) {
          e.preventDefault();
          input.triggerDismountHorse();
        } else {
          e.preventDefault();
          if (input.holdingBowDraw) input.triggerCancelBowDraw();
          if (inv.activeToolSlot === 'pickaxe') {
            inv.setActiveToolSlot('hotbar');
          } else if (inv.equippedHolsters.pickaxe > 0 && inv.equippedTools.pickaxe > 0) {
            inv.setActiveToolSlot('pickaxe');
          }
        }
      }

      if (e.code === 'KeyH') {
        e.preventDefault();
        if (input.holdingBowDraw) input.triggerCancelBowDraw();
        if (inv.activeToolSlot === 'axe') {
          inv.setActiveToolSlot('hotbar');
        } else if (inv.equippedHolsters.axe > 0 && inv.equippedTools.axe > 0) {
          inv.setActiveToolSlot('axe');
        }
      }

      if (e.code === 'KeyV') {
        e.preventDefault();
        if (input.holdingBowDraw) input.triggerCancelBowDraw();
        if (inv.activeToolSlot === 'shovel') {
          inv.setActiveToolSlot('hotbar');
        } else if (inv.equippedHolsters.shovel > 0 && inv.equippedTools.shovel > 0) {
          inv.setActiveToolSlot('shovel');
        }
      }

      if (e.code === 'KeyM') {
        e.preventDefault();
        if (inv.activeToolSlot === 'bow') {
          if (input.holdingBowDraw) input.triggerCancelBowDraw();
          inv.setActiveToolSlot('hotbar');
        } else if (hasQuiverEquipped(inv.equippedArmor) && (inv.equippedTools.bow || 0) > 0) {
          inv.setActiveToolSlot('bow');
        }
      }

      if (e.code === 'KeyE') {
        if (nav.isInventoryOpen) {
          nav.setInventoryOpen(false);
          safeRequestPointerLock();
        } else {
          safeExitPointerLock();
          nav.setInventoryOpen(true);
        }
      }

      if (e.code === 'KeyI' || e.code === 'Tab') {
        e.preventDefault();
        if (nav.isCharacterStatusOpen) {
          nav.setCharacterStatusOpen(false);
          safeRequestPointerLock();
        } else {
          safeExitPointerLock();
          nav.setCharacterStatusOpen(true);
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const input = useInputStore.getState();
      setKey(e.code, false);
      if (e.code === 'Space') {
        input.setHoldingJump(false);
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyC') {
        input.setHoldingCrouch(false);
      }
      if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
        input.setHoldingSprint(false);
      }
      if (e.code === 'KeyJ') {
        input.setHoldingBlock(false);
        if (input.holdingBowDraw) {
          input.setHoldingBowDraw(false);
        }
      }
    };

    let mouseBreakHeld = false;
    let mouseBlockHeld = false;
    let mouseBowHeld = false;

    const releaseMouseBreak = (cancelBow = true) => {
      if (mouseBreakHeld) {
        mouseBreakHeld = false;
        useInputStore.getState().consumeBreak();
      }
      if (mouseBlockHeld) {
        mouseBlockHeld = false;
        useInputStore.getState().setHoldingBlock(false);
      }
      if (mouseBowHeld) {
        mouseBowHeld = false;
        if (cancelBow) {
          useInputStore.getState().triggerCancelBowDraw();
        } else {
          useInputStore.getState().setHoldingBowDraw(false);
        }
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (mouseBreakHeld && (e.buttons & 1) === 0) {
        mouseBreakHeld = false;
        useInputStore.getState().consumeBreak();
      }
      if (mouseBlockHeld && (e.buttons & 2) === 0) {
        mouseBlockHeld = false;
        useInputStore.getState().setHoldingBlock(false);
      }
      if (mouseBowHeld && (e.buttons & 1) === 0 && (e.buttons & 2) === 0) {
        mouseBowHeld = false;
        useInputStore.getState().setHoldingBowDraw(false);
      }
      if (document.pointerLockElement) {
        useInputStore.getState().addLookDelta({ x: e.movementX, y: e.movementY });
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      const nav = useNavigationStore.getState();
      const player = usePlayerStore.getState();
      if (
        nav.isChatOpen ||
        nav.isInventoryOpen ||
        nav.isCharacterStatusOpen ||
        nav.isSettingsOpen ||
        nav.isWorldSettingsOpen ||
        nav.isCharacterCreatorOpen ||
        nav.activeWardrobeModal !== null ||
        nav.activeNpcModalId !== null ||
        player.isPlayerDead
      ) {
        releaseMouseBreak();
        return;
      }

      if ((e as any).sourceCapabilities?.firesTouchEvents) {
        return;
      }

      const targetEl = e.target as HTMLElement | null;
      const isUiButton = Boolean(
        targetEl &&
          (targetEl.tagName === 'BUTTON' ||
            targetEl.tagName === 'INPUT' ||
            targetEl.tagName === 'SELECT' ||
            targetEl.tagName === 'TEXTAREA' ||
            targetEl.closest('button, input, select, textarea'))
      );
      if (isUiButton) {
        return;
      }

      const input = useInputStore.getState();
      const invCurrent = useInventoryStore.getState();
      const isHoldingBow = isBowItem(invCurrent.selectedBlock);
      const isProneNow = input.proneToggled || useStealthStore.getState().isProne;
      if (!document.pointerLockElement) {
        releaseMouseBreak(false);
        safeRequestPointerLock();
        if (isHoldingBow && (e.button === 0 || e.button === 2) && !isProneNow) {
          mouseBowHeld = true;
          input.setHoldingBowDraw(true);
        } else if (e.button === 0 && player.lookedAtAnimal && !isProneNow) {
          input.triggerAttackAnimal();
        }
      } else {
        if (e.button === 0 && (e.buttons & 1) === 1) {
          if (isHoldingBow) {
            if (!isProneNow) {
              mouseBowHeld = true;
              input.setHoldingBowDraw(true);
            }
          } else if (player.lookedAtAnimal) {
            if (!isProneNow) {
              input.triggerAttackAnimal();
            }
          } else {
            mouseBreakHeld = true;
            input.triggerBreak();
          }
        }
        if (e.button === 1) {
          e.preventDefault();
          const looked = player.lookedAtBlock;
          if (looked && looked.blockId > 0) {
            const { hotbarSlots, setSelectedSlotIndex, assignBlockToActiveSlot } =
              useInventoryStore.getState();
            const existingIdx = hotbarSlots.indexOf(looked.blockId);
            if (existingIdx !== -1) {
              setSelectedSlotIndex(existingIdx);
            } else {
              assignBlockToActiveSlot(looked.blockId);
            }
          }
        }
        if (e.button === 2) {
          if (isHoldingBow) {
            if (mouseBowHeld || input.holdingBowDraw) {
              mouseBowHeld = false;
              input.triggerCancelBowDraw();
            } else if (player.lookedAtAnimal?.kind === 'horse' && !player.mountedHorseId) {
              if (player.lookedAtAnimal.isTamed) {
                input.triggerMountHorse();
              } else {
                input.triggerTameHorse();
              }
            } else if (!isProneNow) {
              mouseBowHeld = true;
              input.setHoldingBowDraw(true);
            }
          } else {
            const hasShield =
              isShieldItem(invCurrent.equippedArmor.shield) || isShieldItem(invCurrent.selectedBlock);
            const selBlk = invCurrent.selectedBlock;
            const canShieldBlockRmb =
              hasShield &&
              player.lookedAtAnimal?.kind !== 'horse' &&
              player.lookedAtAnimal?.kind !== 'npc' &&
              (isShieldItem(selBlk) ||
                selBlk <= 0 ||
                isToolItem(selBlk) ||
                isArmorItem(selBlk) ||
                isHolsterItem(selBlk) ||
                !player.lookedAtBlock);

            if (player.lookedAtAnimal?.kind === 'horse' && !player.mountedHorseId) {
              if (player.lookedAtAnimal.isTamed) {
                input.triggerMountHorse();
              } else {
                input.triggerTameHorse();
              }
            } else if (canShieldBlockRmb) {
              mouseBlockHeld = true;
              input.setHoldingBlock(true);
            } else {
              input.triggerPlace();
            }
          }
        }
      }
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (e.button === 0 || (e.buttons & 1) === 0) {
        if (mouseBreakHeld) {
          mouseBreakHeld = false;
          useInputStore.getState().consumeBreak();
        }
      }
      if (e.button === 2 || (e.buttons & 2) === 0) {
        if (mouseBlockHeld) {
          mouseBlockHeld = false;
          useInputStore.getState().setHoldingBlock(false);
        }
      }
      if (mouseBowHeld && (e.buttons & 1) === 0 && (e.buttons & 2) === 0) {
        mouseBowHeld = false;
        useInputStore.getState().setHoldingBowDraw(false);
      }
    };

    const handlePointerLockChange = () => {
      if (!document.pointerLockElement) {
        releaseMouseBreak(false);
      }
    };

    const handleWindowBlur = () => {
      releaseMouseBreak();
      useInputStore.getState().clearGameplayInputs();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        releaseMouseBreak();
        useInputStore.getState().clearGameplayInputs();
      }
    };

    const handleWheel = (e: WheelEvent) => {
      const player = usePlayerStore.getState();
      if ((player.cameraMode === '3rd' || player.cameraMode === '2nd') && (e.altKey || e.ctrlKey)) {
        e.preventDefault();
        const curDist = player.shoulderDistance ?? 2.5;
        const nextDist = e.deltaY > 0 ? curDist + 0.35 : curDist - 0.35;
        player.setShoulderDistance(nextDist);
        return;
      }
      const { hotbarSlots, selectedSlotIndex, setSelectedSlotIndex } =
        useInventoryStore.getState();
      if (useInputStore.getState().holdingBowDraw) {
        useInputStore.getState().triggerCancelBowDraw();
      }
      const count = hotbarSlots.length;
      if (e.deltaY > 0) {
        setSelectedSlotIndex((selectedSlotIndex + 1) % count);
      } else if (e.deltaY < 0) {
        setSelectedSlotIndex((selectedSlotIndex - 1 + count) % count);
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      const nav = useNavigationStore.getState();
      const player = usePlayerStore.getState();
      const inGameplay =
        !nav.isChatOpen &&
        !nav.isInventoryOpen &&
        !nav.isCharacterStatusOpen &&
        !nav.isSettingsOpen &&
        !nav.isWorldSettingsOpen &&
        !nav.isCharacterCreatorOpen &&
        nav.activeWardrobeModal === null &&
        nav.activeNpcModalId === null &&
        !player.isPlayerDead;
      if (inGameplay) {
        e.preventDefault();
        return;
      }
      releaseMouseBreak(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('pointerlockchange', handlePointerLockChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('wheel', handleWheel);
    return () => {
      releaseMouseBreak(true);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('pointerlockchange', handlePointerLockChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('wheel', handleWheel);
    };
  }, [setKey, triggerJump, onToggleRealtimeShader]);
}
