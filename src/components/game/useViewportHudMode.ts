import { useEffect, useState } from 'react';

export interface ViewportHudMode {
  width: number;
  height: number;
  isPortrait: boolean;
  isNarrowPortrait: boolean;
  isShortLandscape: boolean;
  isCompactHud: boolean;
}

function readViewportHudMode(): ViewportHudMode {
  if (typeof window === 'undefined') {
    return {
      width: 1280,
      height: 720,
      isPortrait: false,
      isNarrowPortrait: false,
      isShortLandscape: false,
      isCompactHud: false,
    };
  }
  const width = window.innerWidth;
  const height = window.innerHeight;
  const isPortrait = height > width;
  const isNarrowPortrait = isPortrait && width < 480;
  const isShortLandscape = !isPortrait && height < 540;
  const isCompactHud = width < 768 || height < 540;
  return {
    width,
    height,
    isPortrait,
    isNarrowPortrait,
    isShortLandscape,
    isCompactHud,
  };
}

export function useViewportHudMode(): ViewportHudMode {
  const [mode, setMode] = useState<ViewportHudMode>(readViewportHudMode);

  useEffect(() => {
    const update = () => {
      const next = readViewportHudMode();
      setMode((prev) =>
        prev.width === next.width &&
        prev.height === next.height &&
        prev.isPortrait === next.isPortrait &&
        prev.isShortLandscape === next.isShortLandscape &&
        prev.isCompactHud === next.isCompactHud
          ? prev
          : next
      );
    };

    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return mode;
}
