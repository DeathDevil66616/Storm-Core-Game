import React, { useEffect, useRef, useState } from 'react';
import { useNavigationStore } from '../store/navigationStore';
import { MainMenuScene } from './menu/MainMenuScene';
import { StormCoreLogo } from './menu/StormCoreLogo';
import { MedievalMenuButton } from './menu/MedievalMenuButton';
import { MenuWorldListPanel } from './menu/MenuWorldListPanel';

type MenuPanelPhase =
  | 'buttons_visible'
  | 'buttons_fading_out'
  | 'worlds_visible'
  | 'worlds_fading_out'
  | 'exiting_to_blockbench';

const FADE_OUT_DURATION_MS = 250;
const SCREEN_EXIT_FADE_MS = 320;

export function MainMenu() {
  const setGameState = useNavigationStore((s) => s.setGameState);
  const setSettingsOpen = useNavigationStore((s) => s.setSettingsOpen);

  const [phase, setPhase] = useState<MenuPanelPhase>('buttons_visible');
  const [buttonsOpacityVisible, setButtonsOpacityVisible] = useState(true);
  const [worldsOpacityVisible, setWorldsOpacityVisible] = useState(false);
  const [isScreenFadingOut, setIsScreenFadingOut] = useState(false);

  const timerRef = useRef<number | null>(null);
  const rafOuterRef = useRef<number | null>(null);
  const rafInnerRef = useRef<number | null>(null);

  const clearScheduledTransitions = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (rafOuterRef.current !== null) {
      window.cancelAnimationFrame(rafOuterRef.current);
      rafOuterRef.current = null;
    }
    if (rafInnerRef.current !== null) {
      window.cancelAnimationFrame(rafInnerRef.current);
      rafInnerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearScheduledTransitions();
  }, []);

  const handleOpenWorlds = () => {
    if (phase !== 'buttons_visible') return;
    clearScheduledTransitions();
    setPhase('buttons_fading_out');
    setButtonsOpacityVisible(false);

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setWorldsOpacityVisible(false);
      setPhase('worlds_visible');
      rafOuterRef.current = window.requestAnimationFrame(() => {
        rafOuterRef.current = null;
        rafInnerRef.current = window.requestAnimationFrame(() => {
          rafInnerRef.current = null;
          setWorldsOpacityVisible(true);
        });
      });
    }, FADE_OUT_DURATION_MS);
  };

  const handleBackToButtons = () => {
    if (phase !== 'worlds_visible') return;
    clearScheduledTransitions();
    setPhase('worlds_fading_out');
    setWorldsOpacityVisible(false);

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setButtonsOpacityVisible(false);
      setPhase('buttons_visible');
      rafOuterRef.current = window.requestAnimationFrame(() => {
        rafOuterRef.current = null;
        rafInnerRef.current = window.requestAnimationFrame(() => {
          rafInnerRef.current = null;
          setButtonsOpacityVisible(true);
        });
      });
    }, FADE_OUT_DURATION_MS);
  };

  const handleOpenBlockbench = () => {
    if (phase !== 'buttons_visible') return;
    clearScheduledTransitions();
    setPhase('exiting_to_blockbench');
    setButtonsOpacityVisible(false);
    setIsScreenFadingOut(true);

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setGameState('storm_core_creator');
    }, SCREEN_EXIT_FADE_MS);
  };

  const showButtonsGroup =
    phase === 'buttons_visible' ||
    phase === 'buttons_fading_out' ||
    phase === 'exiting_to_blockbench';
  const showWorldsPanel = phase === 'worlds_visible' || phase === 'worlds_fading_out';

  return (
    <div className="absolute inset-0 z-20 overflow-hidden bg-stone-950">
      {/* Live Dynamic 3D World Backdrop (Built-in Camp World + Tent + Campfire + Player Character) */}
      <MainMenuScene />

      {/* Left-Aligned Compact Medieval UI Overlay */}
      <div className="relative z-10 h-full w-full flex flex-col justify-start items-start px-3.5 sm:px-7 py-3.5 sm:py-5 pointer-events-none">
        <div
          className={`flex flex-col items-start gap-3 sm:gap-4 pointer-events-auto max-w-full transition-opacity duration-300 ease-out ${
            isScreenFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <StormCoreLogo />

          {showButtonsGroup && (
            <nav
              className={`flex flex-col gap-2 sm:gap-2.5 pl-0.5 sm:pl-1 transition-all duration-250 ease-out ${
                buttonsOpacityVisible
                  ? 'opacity-100 translate-y-0 pointer-events-auto'
                  : 'opacity-0 -translate-y-1 pointer-events-none'
              }`}
              aria-label="Menu Principal"
            >
              <MedievalMenuButton
                label="Jogar"
                icon="play"
                onClick={handleOpenWorlds}
              />
              <MedievalMenuButton
                label="Criar Personagem"
                icon="character"
                onClick={() => setGameState('character_creator')}
              />
              <MedievalMenuButton
                label="Blockbench"
                icon="blockbench"
                onClick={handleOpenBlockbench}
              />
              <MedievalMenuButton
                label="Configurações"
                icon="settings"
                onClick={() => setSettingsOpen(true)}
              />
            </nav>
          )}

          {showWorldsPanel && (
            <div
              className={`pl-0.5 sm:pl-1 transition-all duration-250 ease-out ${
                worldsOpacityVisible
                  ? 'opacity-100 translate-y-0 pointer-events-auto'
                  : 'opacity-0 translate-y-2 pointer-events-none'
              }`}
            >
              <MenuWorldListPanel onBack={handleBackToButtons} />
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Fade-Out Curtain when transitioning to Blockbench */}
      <div
        className={`absolute inset-0 z-30 bg-black pointer-events-none transition-opacity duration-300 ease-out ${
          isScreenFadingOut ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
