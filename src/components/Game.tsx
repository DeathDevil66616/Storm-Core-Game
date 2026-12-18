import React, { useCallback, useState } from 'react';
import { useGameLifecycle } from './game/useGameHotkeys';
import { GameWorldScene } from './game/GameWorldScene';
import { GameModalsLayer } from './game/GameModalsLayer';

export function Game() {
  const [isRealtimeShaderOpen, setRealtimeShaderOpen] = useState(false);

  const toggleRealtimeShader = useCallback(() => {
    setRealtimeShaderOpen((prev) => !prev);
  }, []);

  useGameLifecycle(toggleRealtimeShader);

  return (
    <div className="absolute inset-0 bg-black" onContextMenu={(e) => e.preventDefault()}>
      <GameWorldScene />
      <GameModalsLayer
        isRealtimeShaderOpen={isRealtimeShaderOpen}
        onToggleRealtimeShader={toggleRealtimeShader}
        onCloseRealtimeShader={() => setRealtimeShaderOpen(false)}
      />
    </div>
  );
}
