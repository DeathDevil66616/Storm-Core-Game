import React, { useEffect, useRef } from 'react';
import { useWorldStore } from '../store/worldStore';
import { useNavigationStore } from '../store/navigationStore';
import { useInventoryStore } from '../store/inventoryStore';
import { useInputStore } from '../store/inputStore';
import { useSettingsStore } from '../store/settingsStore';
import { usePlayerStore } from '../store/playerStore';
import { useStealthStore } from '../store/stealthStore';
import { DedicatedToolSlot } from '../world/ToolRegistry';
import { isToolItem } from '../world/ToolRegistry';
import { isArcheryItem, hasQuiverEquipped } from '../world/ArcheryRegistry';
import { useViewportHudMode } from './game/useViewportHudMode';
import { TouchDeathAndDamageOverlay } from './hud/TouchDeathAndDamageOverlay';
import { TouchCrosshairOverlay } from './hud/TouchCrosshairOverlay';
import { TouchActionButtonsCluster } from './hud/TouchActionButtonsCluster';
import { TouchHotbarPanel } from './hud/TouchHotbarPanel';

const TAP_MAX_DURATION_MS = 280;
const LOOK_MOVE_CANCEL_THRESHOLD_PX = 10;

export const TouchOverlay = React.memo(function TouchOverlay() {
  const worldLoaded = useWorldStore((s) => s.worldLoaded);
  const isInventoryOpen = useNavigationStore((s) => s.isInventoryOpen);
  const isCharacterStatusOpen = useNavigationStore((s) => s.isCharacterStatusOpen);
  const isWardrobeModalOpen = useNavigationStore((s) => s.activeWardrobeModal !== null);

  if (!worldLoaded || isInventoryOpen || isCharacterStatusOpen || isWardrobeModalOpen) return null;
  return <TouchOverlayInner />;
});

const TouchOverlayInner = React.memo(function TouchOverlayInner() {
  const showHotbar = useSettingsStore((s) => s.showHotbar);
  const showTouchControls = useSettingsStore((s) => s.showTouchControls);
  const gameMode = useSettingsStore((s) => s.gameMode);
  const { isPortrait, isShortLandscape, isCompactHud } = useViewportHudMode();

  const hasToolSlots = useInventoryStore((s) =>
    (['sword', 'pickaxe', 'axe', 'shovel', 'bow'] as DedicatedToolSlot[]).some((type) =>
      type === 'bow'
        ? hasQuiverEquipped(s.equippedArmor) && (s.equippedTools.bow || 0) > 0
        : (s.equippedHolsters[type] || 0) > 0 && (s.equippedTools[type] || 0) > 0
    )
  );
  const hasAirBubbles = usePlayerStore(
    (s) => gameMode === 'survival' && showHotbar && (s.isUnderwater || s.playerAir < 19.9)
  );
  const hasBanner = usePlayerStore(
    (s) =>
      showHotbar &&
      !showTouchControls &&
      Boolean(s.seatedFurniture || s.mountedHorseId)
  );

  const hasSurvivalBar = showHotbar && gameMode === 'survival';
  const bottomStackClearance = showHotbar
    ? (isShortLandscape
        ? (hasSurvivalBar ? 88 : 64) + (hasToolSlots && showHotbar ? 40 : 0)
        : isPortrait
        ? (hasSurvivalBar ? 92 : 66) + (hasToolSlots && showHotbar ? 42 : 0)
        : (hasSurvivalBar ? 102 : 76) + (hasToolSlots && showHotbar ? 44 : 0)) +
      (hasAirBubbles ? 18 : 0) +
      (hasBanner ? 38 : 0)
    : 16;

  // Left side Joystick (direct DOM transform avoids React re-render on every touchmove)
  const joyBaseRef = useRef<HTMLDivElement>(null);
  const joyKnobRef = useRef<HTMLDivElement>(null);
  const joyMetricsRef = useRef<{ cx: number; cy: number; visibleRadius: number; maxKnobOffset: number } | null>(null);
  const touchId = useRef<number | null>(null);

  const setJoyKnobTransform = (kx: number, ky: number) => {
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;
    }
  };

  // Touch Gesture State (Drag = Rotate Camera Only; Quick Tap = Attack Animal or Place Block)
  const lastLook = useRef({ x: 0, y: 0 });
  const lookStartPos = useRef({ x: 0, y: 0 });
  const lookStartTime = useRef(0);
  const lookMovedDist = useRef(0);
  const lookTouchId = useRef<number | null>(null);

  const updateJoy = (touch: React.Touch | Touch) => {
    let metrics = joyMetricsRef.current;
    if (!metrics) {
      if (!joyBaseRef.current) return;
      const rect = joyBaseRef.current.getBoundingClientRect();
      const visibleRadius = Math.max(1, rect.width / 2);
      const knobRadius = joyKnobRef.current
        ? joyKnobRef.current.getBoundingClientRect().width / 2
        : 0;
      metrics = {
        cx: rect.left + rect.width / 2,
        cy: rect.top + rect.height / 2,
        visibleRadius,
        maxKnobOffset: Math.max(1, visibleRadius - knobRadius),
      };
      joyMetricsRef.current = metrics;
    }
    const { cx, cy, visibleRadius, maxKnobOffset } = metrics;

    const dx = touch.clientX - cx;
    const dy = touch.clientY - cy;
    const dist = Math.hypot(dx, dy);

    const clampedTouchDist = Math.min(dist, visibleRadius);
    const normMag = clampedTouchDist / visibleRadius;
    const normX = dist > 0 ? (dx / dist) * normMag : 0;
    const normY = dist > 0 ? (dy / dist) * normMag : 0;

    setJoyKnobTransform(normX * maxKnobOffset, normY * maxKnobOffset);
    useInputStore.getState().setJoystickMove({ x: normX, y: normY });
  };

  useEffect(() => {
    const handleGlobalEnd = (e: TouchEvent) => {
      if (touchId.current !== null) {
        let active = false;
        for (let i = 0; i < e.touches.length; i++) {
          if (e.touches[i].identifier === touchId.current) {
            active = true;
            break;
          }
        }
        if (!active) {
          touchId.current = null;
          joyMetricsRef.current = null;
          setJoyKnobTransform(0, 0);
          useInputStore.getState().setJoystickMove({ x: 0, y: 0 });
        }
      }
      if (lookTouchId.current !== null) {
        let active = false;
        for (let i = 0; i < e.touches.length; i++) {
          if (e.touches[i].identifier === lookTouchId.current) {
            active = true;
            break;
          }
        }
        if (!active) {
          lookTouchId.current = null;
        }
      }
    };

    const handleReset = () => {
      touchId.current = null;
      lookTouchId.current = null;
      joyMetricsRef.current = null;
      setJoyKnobTransform(0, 0);
      useInputStore.getState().setJoystickMove({ x: 0, y: 0 });
    };

    const handleGlobalMove = (e: TouchEvent) => {
      if (touchId.current !== null) {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === touchId.current) {
            updateJoy(e.changedTouches[i]);
          }
        }
      }
    };

    window.addEventListener('touchmove', handleGlobalMove, { passive: true });
    window.addEventListener('touchend', handleGlobalEnd);
    window.addEventListener('touchcancel', handleGlobalEnd);
    window.addEventListener('blur', handleReset);
    document.addEventListener('visibilitychange', handleReset);

    return () => {
      window.removeEventListener('touchmove', handleGlobalMove);
      window.removeEventListener('touchend', handleGlobalEnd);
      window.removeEventListener('touchcancel', handleGlobalEnd);
      window.removeEventListener('blur', handleReset);
      document.removeEventListener('visibilitychange', handleReset);
    };
  }, []);

  const handleJoyStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (!joyBaseRef.current) return;
    const rect = joyBaseRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const visibleRadius = Math.max(1, rect.width / 2);
    const knobRadius = joyKnobRef.current
      ? joyKnobRef.current.getBoundingClientRect().width / 2
      : 0;
    const maxKnobOffset = Math.max(1, visibleRadius - knobRadius);
    joyMetricsRef.current = { cx, cy, visibleRadius, maxKnobOffset };

    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      const dist = Math.hypot(touch.clientX - cx, touch.clientY - cy);
      if (dist <= visibleRadius) {
        touchId.current = touch.identifier;
        updateJoy(touch);
        break;
      }
    }
  };

  const handleJoyMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === touchId.current) {
        updateJoy(e.changedTouches[i]);
      }
    }
  };

  const handleJoyEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (e.touches.length === 0) {
      touchId.current = null;
      joyMetricsRef.current = null;
      setJoyKnobTransform(0, 0);
      useInputStore.getState().setJoystickMove({ x: 0, y: 0 });
      return;
    }
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === touchId.current) {
        touchId.current = null;
        joyMetricsRef.current = null;
        setJoyKnobTransform(0, 0);
        useInputStore.getState().setJoystickMove({ x: 0, y: 0 });
        return;
      }
    }
  };

  const handleLookStart = (e: React.TouchEvent) => {
    if (
      e.target instanceof HTMLButtonElement ||
      (e.target as HTMLElement).closest('button')
    ) {
      return;
    }
    let chosenTouch: React.Touch | null = null;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier !== touchId.current) {
        chosenTouch = e.changedTouches[i];
        break;
      }
    }
    if (!chosenTouch) return;

    lookTouchId.current = chosenTouch.identifier;
    lastLook.current = { x: chosenTouch.clientX, y: chosenTouch.clientY };
    lookStartPos.current = { x: chosenTouch.clientX, y: chosenTouch.clientY };
    lookStartTime.current = performance.now();
    lookMovedDist.current = 0;
  };

  const handleLookMove = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchId.current) {
        const touch = e.changedTouches[i];
        const dx = touch.clientX - lastLook.current.x;
        const dy = touch.clientY - lastLook.current.y;
        useInputStore.getState().addLookDelta({ x: dx, y: dy });
        lastLook.current = { x: touch.clientX, y: touch.clientY };

        const totalMoved = Math.hypot(
          touch.clientX - lookStartPos.current.x,
          touch.clientY - lookStartPos.current.y
        );
        if (totalMoved > lookMovedDist.current) {
          lookMovedDist.current = totalMoved;
        }
      }
    }
  };

  const handleLookEnd = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchId.current) {
        const elapsed = performance.now() - lookStartTime.current;
        const totalMoved = lookMovedDist.current;
        const isCancel = e.type === 'touchcancel';

        lookTouchId.current = null;

        if (
          !isCancel &&
          totalMoved <= LOOK_MOVE_CANCEL_THRESHOLD_PX &&
          elapsed <= TAP_MAX_DURATION_MS
        ) {
          const isProneNow = useStealthStore.getState().isProne || useInputStore.getState().proneToggled;
          const currentHeld = useInventoryStore.getState().selectedBlock;
          if (usePlayerStore.getState().lookedAtAnimal) {
            if (!isProneNow) {
              useInputStore.getState().triggerAttackAnimal();
            }
          } else if (!isToolItem(currentHeld) && !isArcheryItem(currentHeld)) {
            useInputStore.getState().triggerPlace();
          }
        }
      }
    }
  };

  return (
    <div className="absolute inset-0 z-10 touch-none flex pointer-events-none select-none">
      <TouchDeathAndDamageOverlay />
      <TouchCrosshairOverlay />

      <div
        className="absolute inset-0 pointer-events-auto touch-none"
        onTouchStart={handleLookStart}
        onTouchMove={handleLookMove}
        onTouchEnd={handleLookEnd}
        onTouchCancel={handleLookEnd}
      >
        {showTouchControls && (
          <div
            ref={joyBaseRef}
            onTouchStart={handleJoyStart}
            onTouchMove={handleJoyMove}
            onTouchEnd={handleJoyEnd}
            onTouchCancel={handleJoyEnd}
            style={{ bottom: `${bottomStackClearance}px` }}
            className={`absolute left-3 sm:left-6 bg-white/15 rounded-full border border-white/20 flex items-center justify-center pointer-events-auto touch-none z-20 ${
              isCompactHud ? 'w-24 h-24' : 'w-28 h-28 md:w-32 md:h-32'
            }`}
          >
            <div
              ref={joyKnobRef}
              className={`bg-white/40 rounded-full border border-white/50 shadow-md pointer-events-none ${
                isCompactHud ? 'w-10 h-10' : 'w-12 h-12 md:w-14 md:h-14'
              }`}
              style={{ transform: 'translate3d(0px, 0px, 0)', willChange: 'transform' }}
            />
          </div>
        )}

        <TouchActionButtonsCluster
          bottomStackClearance={bottomStackClearance}
          isShortLandscape={isShortLandscape}
          isPortrait={isPortrait}
          isCompactHud={isCompactHud}
        />
      </div>

      <TouchHotbarPanel
        isShortLandscape={isShortLandscape}
        isCompactHud={isCompactHud}
      />
    </div>
  );
});
