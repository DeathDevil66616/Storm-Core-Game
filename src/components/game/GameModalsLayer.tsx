import React from 'react';
import { TouchOverlay } from '../TouchOverlay';
import { DebugMetrics } from '../DebugMetrics';
import { CoordinatesHUD } from '../CoordinatesHUD';
import { WailaHUD } from '../WailaHUD';
import { ChatModal } from '../ChatModal';
import { UnderwaterVision } from '../UnderwaterVision';
import { InventoryModal } from '../InventoryModal';
import { CharacterStatusModal } from '../CharacterStatusModal';
import { NPCInteractionModal } from '../NPCInteractionModal';
import { MedievalFurnitureStorageModal } from '../MedievalFurnitureStorageModal';
import { WorldSettingsModal } from '../WorldSettingsModal';
import { RealtimeShaderHUD } from '../Shaders/RealtimeShaderHUD';
import { TopControlsBar } from './TopControlsBar';
import { useViewportHudMode } from './useViewportHudMode';
import { useWorldStore } from '../../store/worldStore';
import { useNavigationStore } from '../../store/navigationStore';
import { StealthHUD } from '../StealthHUD';

export interface GameModalsLayerProps {
  isRealtimeShaderOpen: boolean;
  onToggleRealtimeShader: () => void;
  onCloseRealtimeShader: () => void;
}

function HudTopContainer({
  isRealtimeShaderOpen,
  onToggleRealtimeShader,
}: {
  isRealtimeShaderOpen: boolean;
  onToggleRealtimeShader: () => void;
}) {
  const { isPortrait, isCompactHud } = useViewportHudMode();

  if (isPortrait) {
    return (
      <div className="pointer-events-none fixed inset-x-0 top-0 z-40 p-2 flex flex-col gap-1.5">
        <div className="flex justify-end w-full">
          <TopControlsBar
            isRealtimeShaderOpen={isRealtimeShaderOpen}
            onToggleRealtimeShader={onToggleRealtimeShader}
            embedded
          />
        </div>
        <div className="flex flex-wrap items-start justify-between gap-1.5 w-full">
          <CoordinatesHUD embedded />
          <DebugMetrics embedded />
        </div>
        <div className="flex justify-center w-full">
          <WailaHUD embedded />
        </div>
      </div>
    );
  }

  if (isCompactHud) {
    return (
      <div className="pointer-events-none fixed inset-x-0 top-0 z-40 p-2 flex flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2 w-full">
          <div className="shrink-0">
            <CoordinatesHUD embedded />
          </div>
          <div className="flex flex-col items-end gap-1 min-w-0 flex-1">
            <TopControlsBar
              isRealtimeShaderOpen={isRealtimeShaderOpen}
              onToggleRealtimeShader={onToggleRealtimeShader}
              embedded
            />
            <DebugMetrics embedded />
          </div>
        </div>
        <div className="flex justify-center w-full">
          <WailaHUD embedded />
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-40 p-3 flex items-start justify-between gap-3">
      <div className="shrink-0">
        <CoordinatesHUD embedded />
      </div>
      <div className="flex-1 min-w-0 flex flex-col items-end gap-2">
        <TopControlsBar
          isRealtimeShaderOpen={isRealtimeShaderOpen}
          onToggleRealtimeShader={onToggleRealtimeShader}
          embedded
        />
        <div className="flex items-start justify-between gap-3 w-full">
          <div className="flex-1 min-w-0 flex justify-center">
            <WailaHUD embedded />
          </div>
          <div className="shrink-0">
            <DebugMetrics embedded />
          </div>
        </div>
      </div>
    </div>
  );
}

const WorldSettingsModalContainer = React.memo(function WorldSettingsModalContainer() {
  const isWorldSettingsOpen = useNavigationStore((s) => s.isWorldSettingsOpen);
  const setWorldSettingsOpen = useNavigationStore((s) => s.setWorldSettingsOpen);
  if (!isWorldSettingsOpen) return null;
  return (
    <WorldSettingsModalLoader
      onClose={() => setWorldSettingsOpen(false)}
    />
  );
});

function WorldSettingsModalLoader({ onClose }: { onClose: () => void }) {
  const currentWorld = useWorldStore((s) => s.currentWorld);
  return <WorldSettingsModal world={currentWorld} isOpen onClose={onClose} />;
}

export function GameModalsLayer({
  isRealtimeShaderOpen,
  onToggleRealtimeShader,
  onCloseRealtimeShader,
}: GameModalsLayerProps) {
  return (
    <>
      <HudTopContainer
        isRealtimeShaderOpen={isRealtimeShaderOpen}
        onToggleRealtimeShader={onToggleRealtimeShader}
      />
      <ChatModal />
      <UnderwaterVision />
      <RealtimeShaderHUD
        isOpen={isRealtimeShaderOpen}
        onClose={onCloseRealtimeShader}
      />
      <TouchOverlay />
      <StealthHUD />
      <InventoryModal />
      <CharacterStatusModal />
      <NPCInteractionModal />
      <MedievalFurnitureStorageModal />
      <WorldSettingsModalContainer />
    </>
  );
}
