import React from 'react';
import * as THREE from 'three';
import { Character } from '../Character';
import type { FirstPersonTelemetry } from '../FirstPersonHand';
import { useInputStore } from '../../store/inputStore';
import { usePlayerStore } from '../../store/playerStore';
import { useInventoryStore } from '../../store/inventoryStore';
import { getBlockLightEmission } from '../../world/BlockRegistry';

interface PlayerCharacterMountProps {
  characterGroupRef: React.RefObject<THREE.Group | null>;
  telemetryRef: React.MutableRefObject<FirstPersonTelemetry>;
}

/**
 * Isolated memoized mount for the player Character rig so hot HUD/input/equipment
 * store selectors (crouch, flight, selectedBlock, armor, holsters) never cause
 * the 7k-line PlayerController physics component to re-render.
 */
export const PlayerCharacterMount: React.FC<PlayerCharacterMountProps> = React.memo(
  ({ characterGroupRef, telemetryRef }) => {
    const holdingCrouch = useInputStore((s) => s.holdingCrouch);
    const crouchToggled = useInputStore((s) => s.crouchToggled);
    const isFlying = usePlayerStore((s) => s.isFlying);
    const selectedBlock = useInventoryStore((s) => s.selectedBlock);
    const equippedTools = useInventoryStore((s) => s.equippedTools);
    const equippedHolsters = useInventoryStore((s) => s.equippedHolsters);
    const equippedArmor = useInventoryStore((s) => s.equippedArmor);
    const swordUnsheatheTrigger = useInventoryStore((s) => s.swordUnsheatheTrigger);

    return (
      <Character
        ref={characterGroupRef}
        isMoving={false}
        isCrouching={(holdingCrouch || crouchToggled) && !isFlying}
        selectedBlock={selectedBlock}
        equippedTools={equippedTools}
        equippedHolsters={equippedHolsters}
        equippedArmor={equippedArmor}
        swordUnsheatheTrigger={swordUnsheatheTrigger}
        telemetryRef={telemetryRef}
      />
    );
  }
);

interface HeldTorchLightProps {
  lightRef: React.RefObject<THREE.PointLight | null>;
}

/**
 * Isolated memoized mount for the player held dynamic light source.
 */
export const HeldTorchLight: React.FC<HeldTorchLightProps> = React.memo(({ lightRef }) => {
  const selectedBlock = useInventoryStore((s) => s.selectedBlock);
  const heldLightEmission = getBlockLightEmission(selectedBlock);
  if (!heldLightEmission) return null;

  return (
    <pointLight
      ref={lightRef}
      distance={heldLightEmission.distance ?? 45}
      intensity={heldLightEmission.intensity ?? 12}
      color={heldLightEmission.colorHex ?? 0xffa834}
      decay={heldLightEmission.decay ?? 1.25}
    />
  );
});
