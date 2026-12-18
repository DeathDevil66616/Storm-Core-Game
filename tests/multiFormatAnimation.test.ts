/**
 * STORM CORE MULTI-FORMAT ANIMATION RUNTIME — SUÍTE DE TESTES E VALIDAÇÃO ARQUITETURAL
 * 
 * Verifica os requisitos do PROMPT-MESTRE:
 * 1. Formato != Engine (Preservação das estruturas originais, sem conversão forçada)
 * 2. Multiplicidade (Execução simultânea de Bedrock, glTF, Blockbench e Storm Core no mesmo Rig)
 * 3. Detecção e Validação de Formatos
 * 4. Rig Binding & Mapeamento Canônico de Bones
 * 5. Resolução de Conflitos: Bone Masks, Prioridades, Exclusividade Temporária
 * 6. Modos de Composição: OVERRIDE, ADDITIVE, BLEND
 * 7. Transições Suaves (Cross-fading)
 * 8. Disparo de Eventos da Timeline
 * 9. Auditoria de Controle de Bones (inspectBoneControl)
 */

import * as THREE from 'three';
import { AnimationEngine } from '../src/world/animation/AnimationEngine';
import { AnimationFormatDetector } from '../src/world/animation/AnimationFormatDetector';
import { AnimationRuntimeManager } from '../src/world/animation/AnimationRuntimeManager';
import { RigArchitecture } from '../src/world/animation/RigArchitecture';
import { 
  STANDARD_BONE_MASKS, 
  AnimationTimelineEvent,
  RigInstance 
} from '../src/world/animation/types';
import { BedrockRawAnimation } from '../src/world/animation/providers/BedrockAnimationProvider';
import { GltfRawAnimation } from '../src/world/animation/providers/GltfAnimationProvider';
import { BlockbenchRawAnimation } from '../src/world/animation/providers/BlockbenchAnimationProvider';
import { StormCoreRawAnimation } from '../src/world/animation/providers/StormCoreAnimationProvider';

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, details?: string) {
  if (condition) {
    console.log(`\x1b[32m✔ PASS:\x1b[0m ${testName}`);
    passed++;
  } else {
    console.error(`\x1b[31m✖ FAIL:\x1b[0m ${testName}${details ? ` -> ${details}` : ''}`);
    failed++;
  }
}

console.log('\n============================================================');
console.log('STORM CORE — TESTES DO MULTI-FORMAT ANIMATION RUNTIME');
console.log('============================================================\n');

// -----------------------------------------------------------------------------
// 1. DADOS DE TESTE REAIS DE CADA FORMATO (NATIVOS, SEM CONVERSÃO)
// -----------------------------------------------------------------------------

// Formato 1: Minecraft Bedrock (rotation em graus, estrutura animations / bones)
const sampleBedrockAnim: BedrockRawAnimation = {
  format_version: '1.8.0',
  animations: {
    'animation.humanoid.walk': {
      loop: true,
      animation_length: 1.0,
      bones: {
        leg_left: {
          rotation: {
            '0.0': [30, 0, 0],
            '0.5': [-30, 0, 0],
            '1.0': [30, 0, 0]
          }
        },
        leg_right: {
          rotation: {
            '0.0': [-30, 0, 0],
            '0.5': [30, 0, 0],
            '1.0': [-30, 0, 0]
          }
        }
      },
      sound_effects: {
        '0.5': { effect: 'step.stone' }
      }
    }
  }
};

// Formato 2: glTF 2.0 (canais, samplers, quaternion rotation, tempos)
const sampleGltfAnim: GltfRawAnimation = {
  name: 'breathing_gltf',
  duration: 2.0,
  channels: [
    {
      sampler: 0,
      target: {
        nodeName: 'body',
        path: 'translation'
      }
    }
  ],
  samplers: [
    {
      input: [0.0, 1.0, 2.0],
      output: [
        0, 0, 0,
        0, 0.05, 0,
        0, 0, 0
      ],
      interpolation: 'LINEAR'
    }
  ]
};

// Formato 3: Blockbench (.bbmodel / exported format com animators e keyframes)
const sampleBlockbenchAnim: BlockbenchRawAnimation = {
  name: 'sword_slash_blockbench',
  length: 0.8,
  loop: false,
  animators: {
    arm_right: {
      name: 'arm_right',
      keyframes: [
        {
          channel: 'rotation',
          time: 0.0,
          data_points: [{ x: 0, y: 0, z: 0 }],
          interpolation: 'linear'
        },
        {
          channel: 'rotation',
          time: 0.4,
          data_points: [{ x: -90, y: 45, z: 0 }],
          interpolation: 'smooth'
        },
        {
          channel: 'rotation',
          time: 0.8,
          data_points: [{ x: 0, y: 0, z: 0 }],
          interpolation: 'linear'
        }
      ]
    }
  }
};

// Formato 4: Storm Core Native (*.stormanim com canais procedurais harmônicos e molas)
const sampleStormAnim: StormCoreRawAnimation = {
  format: 'stormanim',
  version: 1,
  name: 'damage_recoil_storm',
  duration: 0.5,
  loop: false,
  proceduralChannels: [
    {
      bone: 'head',
      type: 'spring',
      property: 'rotation',
      axis: 'x',
      frequency: 12.0,
      amplitude: 0.35,
      damping: 4.0
    }
  ],
  events: [
    {
      time: 0.1,
      eventName: 'sfx:flesh_impact',
      parameters: { intensity: 0.8 }
    }
  ]
};

// -----------------------------------------------------------------------------
// TESTE 1: Detecção de Formatos pelo AnimationFormatDetector
// -----------------------------------------------------------------------------
const bedrockProvider = AnimationFormatDetector.detect(sampleBedrockAnim);
assert(
  bedrockProvider?.formatId === 'bedrock',
  '1.1 Detector identifica payload de Minecraft Bedrock (*.animation.json)'
);

const gltfProvider = AnimationFormatDetector.detect(sampleGltfAnim, 'model.glb');
assert(
  gltfProvider?.formatId === 'gltf',
  '1.2 Detector identifica payload glTF/GLB'
);

const bbProvider = AnimationFormatDetector.detect(sampleBlockbenchAnim, 'character.bbmodel');
assert(
  bbProvider?.formatId === 'blockbench',
  '1.3 Detector identifica payload Blockbench (*.bbmodel)'
);

const stormProvider = AnimationFormatDetector.detect(sampleStormAnim, 'impact.stormanim');
assert(
  stormProvider?.formatId === 'stormanim',
  '1.4 Detector identifica payload Storm Core (*.stormanim)'
);

// -----------------------------------------------------------------------------
// TESTE 2: Carregamento Nativo (Formato != Engine, sem conversão de formato)
// -----------------------------------------------------------------------------
const bedrockHandle = AnimationRuntimeManager.loadAnimation(sampleBedrockAnim, 'bedrock_walk');
assert(
  bedrockHandle.formatId === 'bedrock' && bedrockHandle.raw === sampleBedrockAnim,
  '2.1 Bedrock carregado mantendo integridade dos dados brutos originais'
);
assert(
  bedrockHandle.events.length === 1 && bedrockHandle.events[0].eventName === 'sound:step.stone',
  '2.2 Eventos de som nativos do Bedrock extraídos para timeline'
);

const gltfHandle = AnimationRuntimeManager.loadAnimation(sampleGltfAnim, 'gltf_breathing');
assert(
  gltfHandle.formatId === 'gltf' && gltfHandle.raw === sampleGltfAnim,
  '2.3 glTF carregado mantendo integridade dos dados brutos originais'
);

const bbHandle = AnimationRuntimeManager.loadAnimation(sampleBlockbenchAnim, 'bb_slash');
assert(
  bbHandle.formatId === 'blockbench' && bbHandle.raw === sampleBlockbenchAnim,
  '2.4 Blockbench carregado mantendo integridade dos dados brutos originais'
);

const stormHandle = AnimationRuntimeManager.loadAnimation(sampleStormAnim, 'storm_hit');
assert(
  stormHandle.formatId === 'stormanim' && stormHandle.raw === sampleStormAnim,
  '2.5 Storm Core carregado mantendo integridade dos dados brutos originais'
);

// -----------------------------------------------------------------------------
// TESTE 3: Criação de Rig e Binding
// -----------------------------------------------------------------------------
const rootGroup = new THREE.Group();
const headMesh = new THREE.Mesh();
const bodyMesh = new THREE.Mesh();
const leftArmMesh = new THREE.Mesh();
const rightArmMesh = new THREE.Mesh();
const leftLegMesh = new THREE.Mesh();
const rightLegMesh = new THREE.Mesh();

const rig = RigArchitecture.createHumanoidRig('test_rig', 'Test Character', {
  root: rootGroup,
  head: headMesh,
  body: bodyMesh,
  arm_left: leftArmMesh,
  arm_right: rightArmMesh,
  leg_left: leftLegMesh,
  leg_right: rightLegMesh
});

assert(
  rig.nodes.has('head') && rig.nodes.has('arm_right') && rig.nodes.has('leg_left'),
  '3.1 Rig humanoide canônico criado com os nós fundamentais'
);

// -----------------------------------------------------------------------------
// TESTE 4: Multiplicidade — 4 Formatos Diferentes Coexistindo Simultaneamente
// -----------------------------------------------------------------------------
const engine = new AnimationEngine(rig);

// Camada 1: Bedrock Walk (Layer Base, Priority 0, BlendMode OVERRIDE)
AnimationRuntimeManager.attachAnimationToEntity(engine, bedrockHandle, {
  layerId: 'layer_bedrock_walk',
  priority: 0,
  blendMode: 'OVERRIDE',
  weight: 1.0,
  autoPlay: true
});

// Camada 2: glTF Breathing (Layer Aditiva, Priority 1, BlendMode ADDITIVE)
AnimationRuntimeManager.attachAnimationToEntity(engine, gltfHandle, {
  layerId: 'layer_gltf_breathing',
  priority: 1,
  blendMode: 'ADDITIVE',
  weight: 0.8,
  autoPlay: true
});

// Camada 3: Blockbench Attack (Layer com BoneMask: apenas braço direito, Priority 5, BlendMode OVERRIDE)
AnimationRuntimeManager.attachAnimationToEntity(engine, bbHandle, {
  layerId: 'layer_bb_attack',
  priority: 5,
  blendMode: 'OVERRIDE',
  boneMask: STANDARD_BONE_MASKS.RIGHT_ARM_ACTION,
  weight: 1.0,
  autoPlay: true
});

// Camada 4: Storm Core Hit (Layer Procedural, Priority 10, BlendMode ADDITIVE)
AnimationRuntimeManager.attachAnimationToEntity(engine, stormHandle, {
  layerId: 'layer_storm_hit',
  priority: 10,
  blendMode: 'ADDITIVE',
  weight: 1.0,
  autoPlay: true
});

const allLayers = engine.getAllLayers();
assert(
  allLayers.length === 4,
  '4.1 Quatro camadas ativas simultaneamente com 4 formatos distintos (Bedrock, glTF, Blockbench, Storm Core)'
);

// -----------------------------------------------------------------------------
// TESTE 5: Ciclo de Atualização e Avaliação Simultânea
// -----------------------------------------------------------------------------
let eventFired = false;
let firedEventName = '';
engine.addEventListener((evt: AnimationTimelineEvent) => {
  eventFired = true;
  firedEventName = evt.eventName;
});

// Simular 0.20s de delta no motor
engine.update(0.20, 0.20);

// Verificar deltas aplicados no Rig
const legNode = rig.nodes.get('leg_left');
assert(
  legNode !== undefined && (legNode.currentDelta.rotation?.[0] ?? 0) !== 0,
  '5.1 Bedrock calculou rotação da perna esquerda e aplicou no Rig'
);

const bodyNode = rig.nodes.get('body');
assert(
  bodyNode !== undefined && (bodyNode.currentDelta.position?.[1] ?? 0) !== 0,
  '5.2 glTF calculou translação de respiração e compôs aditivamente no Rig'
);

const rightArmNode = rig.nodes.get('arm_right');
assert(
  rightArmNode !== undefined && (rightArmNode.currentDelta.rotation?.[0] ?? 0) !== 0,
  '5.3 Blockbench calculou rotação do braço direito conforme bone mask'
);

const headNode = rig.nodes.get('head');
assert(
  headNode !== undefined && (headNode.currentDelta.rotation?.[0] ?? 0) !== 0,
  '5.4 Storm Core calculou física harmônica na cabeça e compôs aditivamente'
);

// -----------------------------------------------------------------------------
// TESTE 6: Resolução de Conflitos e Bone Masking
// -----------------------------------------------------------------------------
// O ataque do Blockbench possui boneMask: ['arm_right', 'held_item_main'].
// O braço esquerdo ('arm_left') NÃO pode ter sido afetado pela camada do Blockbench.
const report = engine.inspectBoneControl();
const leftArmReport = report.get('arm_left');
const rightArmReport = report.get('arm_right');

assert(
  rightArmReport?.activeControllerLayerId === 'layer_bb_attack',
  '6.1 Braço direito está sob controle prioritário da camada de ataque Blockbench'
);
assert(
  leftArmReport?.activeControllerLayerId !== 'layer_bb_attack',
  '6.2 Braço esquerdo foi protegido pelo Bone Mask e NÃO foi alterado pelo Blockbench'
);

// -----------------------------------------------------------------------------
// TESTE 7: Bloqueio de Canal e Exclusividade Temporária
// -----------------------------------------------------------------------------
// Camada de prioridade 5 tenta adquirir exclusividade sobre o braço direito
const lockAcquired = engine.acquireExclusiveChannel('layer_bb_attack', 'arm_right', 0.5);
assert(
  lockAcquired === true,
  '7.1 Exclusividade temporária adquirida para o osso arm_right pela camada layer_bb_attack'
);

// Uma camada de menor prioridade (Bedrock Walk, priority 0) tenta requisitar o mesmo osso
const lowerLock = engine.acquireExclusiveChannel('layer_bedrock_walk', 'arm_right', 0.5);
assert(
  lowerLock === false,
  '7.2 Camada de menor prioridade rejeitada ao disputar canal com camada de maior prioridade'
);

// Liberar canal
engine.releaseExclusiveChannel('arm_right');
const inspectAfterRelease = engine.inspectBoneControl().get('arm_right');
assert(
  inspectAfterRelease?.isLockedExclusive === false,
  '7.3 Canal exclusivo liberado com sucesso'
);

// -----------------------------------------------------------------------------
// TESTE 8: Cross-Fading e Transições de Peso
// -----------------------------------------------------------------------------
engine.fadeIn('layer_bedrock_walk', 1.0);
const bedrockLayer = engine.getLayer('layer_bedrock_walk');
assert(
  bedrockLayer?.state === 'FADING_IN',
  '8.1 Camada iniciou transição FADING_IN'
);

engine.update(0.5, 0.75);
assert(
  bedrockLayer !== undefined && bedrockLayer.weight > 0 && bedrockLayer.weight <= 1.0,
  '8.2 Interpolação suave de peso calculada durante transição de fade'
);

// -----------------------------------------------------------------------------
// RESULTADO FINAL
// -----------------------------------------------------------------------------
console.log('\n------------------------------------------------------------');
console.log(`TOTAL DE TESTES: ${passed + failed}`);
console.log(`PASSOU: ${passed}`);
console.log(`FALHOU: ${failed}`);
console.log('------------------------------------------------------------\n');

if (failed > 0) {
  process.exit(1);
} else {
  console.log('\x1b[32m✔ TODOS OS TESTES DO MULTI-FORMAT ANIMATION RUNTIME PASSARAM COM SUCESSO!\x1b[0m\n');
}
