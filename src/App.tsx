/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, useEffect } from 'react';
import { useNavigationStore } from './store/navigationStore';
import { MainMenu } from './components/MainMenu';
import { TextureNotificationToast } from './components/TexturePack/TextureNotificationToast';
import { LoadingScreen } from './components/LoadingScreen';
import { ErrorBoundary } from './components/ErrorBoundary';

function lazyWithRetry<T extends React.ComponentType<any>>(
  loader: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    try {
      return await loader();
    } catch (firstErr) {
      await new Promise((r) => setTimeout(r, 250));
      return loader().catch(() => {
        throw firstErr;
      });
    }
  });
}

const WorldSelect = lazyWithRetry(() =>
  import('./components/WorldSelect').then((m) => ({ default: m.WorldSelect }))
);
const Game = lazyWithRetry(() =>
  import('./components/Game').then((m) => ({ default: m.Game }))
);
const BlockbenchStudio = lazyWithRetry(() =>
  import('./components/Blockbench/BlockbenchStudio').then((m) => ({ default: m.BlockbenchStudio }))
);
const StormCoreAnimationStudio = lazyWithRetry(() =>
  import('./components/StormCoreAnimationStudio/StormCoreAnimationStudio').then((m) => ({
    default: m.StormCoreAnimationStudio,
  }))
);
const CharacterCreatorStudio = lazyWithRetry(() =>
  import('./components/CharacterCreator/CharacterCreatorStudio').then((m) => ({
    default: m.CharacterCreatorStudio,
  }))
);
const SettingsMenu = lazyWithRetry(() =>
  import('./components/SettingsMenu').then((m) => ({ default: m.SettingsMenu }))
);

function RouteSuspenseFallback() {
  return (
    <div className="fixed inset-0 bg-[#090705] flex items-center justify-center">
      <div className="w-10 h-10 border-4 border-[#e5a846] border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

export default function App() {
  const gameState = useNavigationStore((s) => s.gameState);
  const isFullscreen = useNavigationStore((s) => s.isFullscreen);
  const isCharacterCreatorOpen = useNavigationStore((s) => s.isCharacterCreatorOpen);
  const isSettingsOpen = useNavigationStore((s) => s.isSettingsOpen);

  useEffect(() => {
    const syncFullscreenState = () => {
      const doc = document as any;
      const nativeFs = Boolean(
        doc.fullscreenElement || doc.webkitFullscreenElement || doc.msFullscreenElement
      );
      useNavigationStore.getState().setFullscreen(nativeFs);
    };

    document.addEventListener('fullscreenchange', syncFullscreenState);
    document.addEventListener('webkitfullscreenchange', syncFullscreenState);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreenState);
      document.removeEventListener('webkitfullscreenchange', syncFullscreenState);
    };
  }, []);

  return (
    <div
      className={`fixed inset-0 w-screen h-screen !w-[100dvw] !h-[100dvh] m-0 p-0 overflow-hidden select-none bg-[#090705] ${
        isFullscreen ? 'z-[9999]' : ''
      }`}
    >
      <ErrorBoundary
        onReset={() => {
          useNavigationStore.getState().setGameState('menu');
        }}
      >
        <Suspense fallback={<RouteSuspenseFallback />}>
          {gameState === 'menu' && <MainMenu />}
          {gameState === 'world_select' && <WorldSelect />}
          {gameState === 'playing' && <Game />}
          {gameState === 'storm_core_creator' && <BlockbenchStudio />}
          {gameState === 'storm_animation_studio' && <StormCoreAnimationStudio />}
          {gameState === 'character_creator' && (
            <CharacterCreatorStudio onClose={() => useNavigationStore.getState().setGameState('menu')} />
          )}
          {isCharacterCreatorOpen && gameState === 'playing' && (
            <CharacterCreatorStudio
              isModal
              onClose={() => useNavigationStore.getState().setCharacterCreatorOpen(false)}
            />
          )}
          {isSettingsOpen && <SettingsMenu />}
        </Suspense>
      </ErrorBoundary>
      <TextureNotificationToast />
      <LoadingScreen />
    </div>
  );
}
