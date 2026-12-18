/**
 * STORM CORE ENGINE — RIG & SKELETON ARCHITECTURE
 * 
 * Fornece a representação canônica de esqueletos/rigs, o dicionário universal
 * de aliases para diferentes padrões de nomenclatura (Bedrock, glTF, Blockbench)
 * e a aplicação direta de transformações em hierarquias Three.js.
 */

import * as THREE from 'three';
import { 
  RigInstance, 
  RigNode, 
  StandardRigBoneId, 
  BoneTransformDelta, 
  RigBindingMap 
} from './types';

// ============================================================================
// 1. DEFAULT ALIAS MAP (CROSS-FORMAT COMPATIBILITY)
// ============================================================================

export const DEFAULT_CROSS_FORMAT_ALIASES: Record<string, StandardRigBoneId> = {
  // Bedrock Naming Conventions
  'head': 'head',
  'body': 'body',
  'waist': 'waist',
  'root': 'root',
  'torso': 'body',
  'leftarm': 'arm_left',
  'left_arm': 'arm_left',
  'leftArm': 'arm_left',
  'armleft': 'arm_left',
  'arm_left': 'arm_left',
  'rightarm': 'arm_right',
  'right_arm': 'arm_right',
  'rightArm': 'arm_right',
  'armright': 'arm_right',
  'arm_right': 'arm_right',
  'leftleg': 'leg_left',
  'left_leg': 'leg_left',
  'leftLeg': 'leg_left',
  'legleft': 'leg_left',
  'leg_left': 'leg_left',
  'rightleg': 'leg_right',
  'right_leg': 'leg_right',
  'rightLeg': 'leg_right',
  'legright': 'leg_right',
  'leg_right': 'leg_right',
  'cape': 'cape',
  'helditemmain': 'held_item_main',
  'item_r': 'held_item_main',
  'right_hand_item': 'held_item_main',
  'helditemoff': 'held_item_off',
  'item_l': 'held_item_off',
  'left_hand_item': 'held_item_off',

  // glTF / Mixamo Naming Conventions
  'mixamorig:Hips': 'waist',
  'mixamorig:Spine': 'body',
  'mixamorig:Spine1': 'body',
  'mixamorig:Spine2': 'body',
  'mixamorig:Head': 'head',
  'mixamorig:LeftArm': 'arm_left',
  'mixamorig:LeftForeArm': 'arm_left',
  'mixamorig:RightArm': 'arm_right',
  'mixamorig:RightForeArm': 'arm_right',
  'mixamorig:LeftUpLeg': 'leg_left',
  'mixamorig:LeftLeg': 'leg_left',
  'mixamorig:RightUpLeg': 'leg_right',
  'mixamorig:RightLeg': 'leg_right',
  'Arm.L': 'arm_left',
  'Arm.R': 'arm_right',
  'Leg.L': 'leg_left',
  'Leg.R': 'leg_right',
  'Head': 'head',
  'Spine': 'body',
  'Hips': 'waist',
  'Root': 'root',

  // Blockbench Naming Conventions
  'bone_head': 'head',
  'bone_body': 'body',
  'bone_arm_left': 'arm_left',
  'bone_arm_right': 'arm_right',
  'bone_leg_left': 'leg_left',
  'bone_leg_right': 'leg_right',
};

// ============================================================================
// 2. RIG FACTORY FOR THREE.JS OBJECTS
// ============================================================================

export interface RigHumanoidThreeRefs {
  root?: THREE.Object3D | null;
  body?: THREE.Object3D | null;
  waist?: THREE.Object3D | null;
  head?: THREE.Object3D | null;
  leftArm?: THREE.Object3D | null;
  arm_left?: THREE.Object3D | null;
  rightArm?: THREE.Object3D | null;
  arm_right?: THREE.Object3D | null;
  leftLeg?: THREE.Object3D | null;
  leg_left?: THREE.Object3D | null;
  rightLeg?: THREE.Object3D | null;
  leg_right?: THREE.Object3D | null;
  heldItemMain?: THREE.Object3D | null;
  heldItemOff?: THREE.Object3D | null;
  cape?: THREE.Object3D | null;
}

export class RigArchitecture {
  /**
   * Constrói uma instância de Rig vinculada à hierarquia Three.js do humanoide padrão do Storm Core.
   */
  public static createHumanoidRig(
    id: string,
    name: string,
    refs: RigHumanoidThreeRefs,
    customAliases?: Record<string, string>
  ): RigInstance {
    const root = refs.root || new THREE.Group();
    const nodes = new Map<string, RigNode>();

    const leftArmObj = refs.leftArm || refs.arm_left;
    const rightArmObj = refs.rightArm || refs.arm_right;
    const leftLegObj = refs.leftLeg || refs.leg_left;
    const rightLegObj = refs.rightLeg || refs.leg_right;

    const registerNode = (
      boneId: StandardRigBoneId,
      obj?: THREE.Object3D | null,
      parent?: string,
      children: string[] = []
    ) => {
      const nodeObj = obj || undefined;
      const initialPos: [number, number, number] = nodeObj 
        ? [nodeObj.position.x, nodeObj.position.y, nodeObj.position.z] 
        : [0, 0, 0];
      const initialRot: [number, number, number] = nodeObj 
        ? [nodeObj.rotation.x, nodeObj.rotation.y, nodeObj.rotation.z] 
        : [0, 0, 0];
      const initialScale: [number, number, number] = nodeObj 
        ? [nodeObj.scale.x, nodeObj.scale.y, nodeObj.scale.z] 
        : [1, 1, 1];

      const node: RigNode = {
        id: boneId,
        name: boneId,
        parent,
        children,
        object3D: nodeObj,
        initialTransform: {
          position: initialPos,
          rotation: initialRot,
          scale: initialScale
        },
        currentDelta: {}
      };
      nodes.set(boneId, node);
    };

    // Registrar hierarquia
    registerNode('root', refs.root, undefined, ['waist', 'leg_left', 'leg_right']);
    registerNode('waist', refs.waist || refs.body, 'root', ['body']);
    registerNode('body', refs.body, 'waist', ['head', 'arm_left', 'arm_right', 'cape']);
    registerNode('head', refs.head, 'body', []);
    registerNode('arm_left', leftArmObj, 'body', ['held_item_off']);
    registerNode('arm_right', rightArmObj, 'body', ['held_item_main']);
    registerNode('leg_left', leftLegObj, 'root', []);
    registerNode('leg_right', rightLegObj, 'root', []);
    registerNode('held_item_main', refs.heldItemMain, 'arm_right', []);
    registerNode('held_item_off', refs.heldItemOff, 'arm_left', []);
    if (refs.cape) registerNode('cape', refs.cape, 'body', []);

    // Construir mapa de aliases
    const boneAliases = new Map<string, string>();
    for (const [key, val] of Object.entries(DEFAULT_CROSS_FORMAT_ALIASES)) {
      boneAliases.set(key.toLowerCase(), val);
      boneAliases.set(key, val);
    }
    if (customAliases) {
      for (const [key, val] of Object.entries(customAliases)) {
        boneAliases.set(key.toLowerCase(), val);
        boneAliases.set(key, val);
      }
    }

    return {
      id,
      name,
      rootObject: root,
      nodes,
      boneAliases
    };
  }

  /**
   * Resolve o identificador canônico de osso no rig para qualquer nome de osso externo.
   */
  public static resolveBone(
    rig: RigInstance, 
    externalBoneName: string, 
    customMapping?: RigBindingMap
  ): string | null {
    if (customMapping && customMapping[externalBoneName]) {
      const mapped = customMapping[externalBoneName];
      if (rig.nodes.has(mapped)) return mapped;
    }

    // Direct match
    if (rig.nodes.has(externalBoneName)) return externalBoneName;

    // Direct match lower case
    const lower = externalBoneName.toLowerCase();
    if (rig.nodes.has(lower)) return lower;

    // Check alias registry
    const alias = rig.boneAliases.get(externalBoneName) || rig.boneAliases.get(lower);
    if (alias && rig.nodes.has(alias)) return alias;

    // Fuzzy matching for prefixes / suffixes (e.g. "b_arm_left" or "left_arm_mesh")
    for (const [k, v] of rig.boneAliases.entries()) {
      if (lower.includes(k) && rig.nodes.has(v)) {
        return v;
      }
    }

    return null;
  }

  /**
   * Reseta todas as posições dos ossos para a pose de repouso (initialTransform).
   */
  public static resetToRestPose(rig: RigInstance): void {
    for (const node of rig.nodes.values()) {
      node.currentDelta = {};
      if (node.object3D) {
        node.object3D.position.set(
          node.initialTransform.position[0],
          node.initialTransform.position[1],
          node.initialTransform.position[2]
        );
        node.object3D.rotation.set(
          node.initialTransform.rotation[0],
          node.initialTransform.rotation[1],
          node.initialTransform.rotation[2]
        );
        node.object3D.scale.set(
          node.initialTransform.scale[0],
          node.initialTransform.scale[1],
          node.initialTransform.scale[2]
        );
      }
    }
  }

  /**
   * Aplica um delta de transformação em um nó de rig, atualizando o THREE.Object3D se presente.
   */
  public static applyDelta(
    rig: RigInstance,
    boneId: string,
    delta: BoneTransformDelta
  ): void {
    const node = rig.nodes.get(boneId);
    if (!node) return;

    node.currentDelta = delta;

    if (node.object3D) {
      if (delta.position) {
        node.object3D.position.set(
          node.initialTransform.position[0] + delta.position[0],
          node.initialTransform.position[1] + delta.position[1],
          node.initialTransform.position[2] + delta.position[2]
        );
      }
      if (delta.rotation) {
        const order = delta.rotationOrder || 'XYZ';
        node.object3D.rotation.order = order;
        node.object3D.rotation.set(
          node.initialTransform.rotation[0] + delta.rotation[0],
          node.initialTransform.rotation[1] + delta.rotation[1],
          node.initialTransform.rotation[2] + delta.rotation[2]
        );
      }
      if (delta.scale) {
        node.object3D.scale.set(
          node.initialTransform.scale[0] * delta.scale[0],
          node.initialTransform.scale[1] * delta.scale[1],
          node.initialTransform.scale[2] * delta.scale[2]
        );
      }
      if (delta.visible !== undefined) {
        node.object3D.visible = delta.visible;
      }
    }
  }
}
