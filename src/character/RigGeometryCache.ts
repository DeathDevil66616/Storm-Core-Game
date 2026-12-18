import * as THREE from 'three';
import {
  getCulledBoxShellGeometry,
  getHeadShellBoxGeometry,
} from './CharacterProceduralTextures';

export interface CharacterRigGeometries {
  headBox: THREE.BufferGeometry;
  torsoSkinCore: THREE.BufferGeometry;
  armSkinLimb: THREE.BufferGeometry;
  legSkinLimb: THREE.BufferGeometry;
  armUpperSkin: THREE.BufferGeometry;
  armLowerSkin: THREE.BufferGeometry;
  legUpperSkin: THREE.BufferGeometry;
  legLowerSkin: THREE.BufferGeometry;
  shirtSleeveUpper: THREE.BufferGeometry;
  shirtSleeveLower: THREE.BufferGeometry;
  coatSleeveUpper: THREE.BufferGeometry;
  coatSleeveLower: THREE.BufferGeometry;
  pantLegUpper: THREE.BufferGeometry;
  pantLegLower: THREE.BufferGeometry;
  jointElbowCylinder: THREE.CylinderGeometry;
  jointKneeCylinder: THREE.CylinderGeometry;
  jointHipCylinder: THREE.CylinderGeometry;
  jointAnkleCylinder: THREE.CylinderGeometry;
  shirtTorsoWithCoat: THREE.BufferGeometry;
  shirtTorsoStandalone: THREE.BufferGeometry;
  shirtSleeveShort: THREE.BufferGeometry;
  shirtSleeveLong: THREE.BufferGeometry;
  coatBackAndSides: THREE.BufferGeometry;
  coatFrontPanel: THREE.BufferGeometry;
  coatLapel: THREE.BufferGeometry;
  coatSleeve: THREE.BufferGeometry;
  coatTailFlap: THREE.BufferGeometry;
  pelvisHipBlock: THREE.BufferGeometry;
  pelvisWaistband: THREE.BufferGeometry;
  pantLegLong: THREE.BufferGeometry;
  pantLegShort: THREE.BufferGeometry;
  cargoPocket3D: THREE.BufferGeometry;
  shoeUpper: THREE.BufferGeometry;
  shoeSole: THREE.BufferGeometry;
  bootShaftHigh: THREE.BufferGeometry;
}

let cachedRigGeometries: CharacterRigGeometries | null = null;

/**
 * Shared singleton cache for humanoid rig geometries across Player & all NPC Characters.
 * Eliminates duplicate per-NPC CylinderGeometry & BufferGeometry allocations.
 */
export function getSharedCharacterRigGeometries(): CharacterRigGeometries {
  if (cachedRigGeometries) {
    return cachedRigGeometries;
  }

  cachedRigGeometries = {
    headBox: getHeadShellBoxGeometry(0.5, 0.5, 0.5),
    torsoSkinCore: getCulledBoxShellGeometry(0.495, 0.745, 0.245, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: true,
      bottom: false,
    }),
    armSkinLimb: getCulledBoxShellGeometry(0.246, 0.746, 0.246, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: false,
      bottom: true,
    }),
    legSkinLimb: getCulledBoxShellGeometry(0.236, 0.742, 0.236, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: false,
      bottom: false,
    }),

    armUpperSkin: getCulledBoxShellGeometry(0.238, 0.375, 0.238, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: true,
      bottom: true,
    }),
    armLowerSkin: getCulledBoxShellGeometry(0.236, 0.375, 0.236, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: true,
      bottom: true,
    }),
    legUpperSkin: getCulledBoxShellGeometry(0.236, 0.375, 0.236, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: false,
      bottom: true,
    }),
    legLowerSkin: getCulledBoxShellGeometry(0.232, 0.375, 0.232, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: true,
      bottom: false,
    }),
    shirtSleeveUpper: getCulledBoxShellGeometry(0.248, 0.375, 0.248, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: true,
      bottom: false,
    }),
    shirtSleeveLower: getCulledBoxShellGeometry(0.246, 0.375, 0.246, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: false,
      bottom: false,
    }),
    coatSleeveUpper: getCulledBoxShellGeometry(0.258, 0.375, 0.258, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: true,
      bottom: false,
    }),
    coatSleeveLower: getCulledBoxShellGeometry(0.256, 0.375, 0.256, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: false,
      bottom: false,
    }),
    pantLegUpper: getCulledBoxShellGeometry(0.244, 0.375, 0.248, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: false,
      bottom: false,
    }),
    pantLegLower: getCulledBoxShellGeometry(0.240, 0.375, 0.244, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: false,
      bottom: false,
    }),

    jointElbowCylinder: new THREE.CylinderGeometry(0.118, 0.118, 0.238, 16),
    jointKneeCylinder: new THREE.CylinderGeometry(0.114, 0.114, 0.228, 16),
    jointHipCylinder: new THREE.CylinderGeometry(0.116, 0.116, 0.232, 16),
    jointAnkleCylinder: new THREE.CylinderGeometry(0.112, 0.112, 0.220, 16),

    shirtTorsoWithCoat: getCulledBoxShellGeometry(0.496, 0.66, 0.254, {
      front: true,
      back: false,
      left: false,
      right: false,
      top: true,
      bottom: false,
    }),
    shirtTorsoStandalone: getCulledBoxShellGeometry(0.496, 0.66, 0.254, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: true,
      bottom: false,
    }),
    shirtSleeveShort: getCulledBoxShellGeometry(0.262, 0.30, 0.262, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: true,
      bottom: false,
    }),
    shirtSleeveLong: getCulledBoxShellGeometry(0.262, 0.54, 0.262, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: true,
      bottom: false,
    }),

    coatBackAndSides: getCulledBoxShellGeometry(0.544, 0.76, 0.292, {
      front: false,
      back: true,
      left: true,
      right: true,
      top: true,
      bottom: false,
    }),
    coatFrontPanel: getCulledBoxShellGeometry(0.165, 0.76, 0.032, {
      front: true,
      back: false,
      left: true,
      right: true,
      top: true,
      bottom: true,
    }),
    coatLapel: getCulledBoxShellGeometry(0.085, 0.38, 0.024, {
      front: true,
      back: false,
      left: true,
      right: true,
      top: true,
      bottom: true,
    }),
    coatSleeve: getCulledBoxShellGeometry(0.278, 0.58, 0.278, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: true,
      bottom: false,
    }),
    coatTailFlap: getCulledBoxShellGeometry(0.535, 0.34, 0.035, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: false,
      bottom: true,
    }),

    pelvisHipBlock: getCulledBoxShellGeometry(0.498, 0.095, 0.250, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: false,
      bottom: false,
    }),
    pelvisWaistband: getCulledBoxShellGeometry(0.520, 0.068, 0.270, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: true,
      bottom: true,
    }),
    pantLegLong: getCulledBoxShellGeometry(0.244, 0.54, 0.248, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: false,
      bottom: false,
    }),
    pantLegShort: getCulledBoxShellGeometry(0.246, 0.33, 0.250, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: false,
      bottom: false,
    }),
    cargoPocket3D: getCulledBoxShellGeometry(0.036, 0.18, 0.14, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: true,
      bottom: true,
    }),

    shoeUpper: getCulledBoxShellGeometry(0.272, 0.20, 0.31, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: true,
      bottom: false,
    }),
    shoeSole: getCulledBoxShellGeometry(0.284, 0.055, 0.326, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: false,
      bottom: true,
    }),
    bootShaftHigh: getCulledBoxShellGeometry(0.274, 0.32, 0.274, {
      front: true,
      back: true,
      left: true,
      right: true,
      top: false,
      bottom: false,
    }),
  };

  return cachedRigGeometries;
}
