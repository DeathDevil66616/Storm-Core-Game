/**
 * STORM CORE MULTI-FORMAT ANIMATION RUNTIME — SAMPLE PRESETS
 * 
 * Presets nativos que exemplificam a coexistência sem conversão
 * de múltiplos formatos externos dentro do mesmo projeto.
 */

import { BedrockRawAnimation } from './providers/BedrockAnimationProvider';
import { GltfRawAnimation } from './providers/GltfAnimationProvider';
import { BlockbenchRawAnimation } from './providers/BlockbenchAnimationProvider';
import { StormCoreRawAnimation } from './providers/StormCoreAnimationProvider';

export const SAMPLE_BEDROCK_WALK: BedrockRawAnimation = {
  format_version: '1.8.0',
  animations: {
    'animation.humanoid.walk': {
      loop: true,
      animation_length: 1.0,
      bones: {
        leg_left: {
          rotation: {
            '0.0': [32, 0, 0],
            '0.25': [0, 0, 0],
            '0.5': [-32, 0, 0],
            '0.75': [0, 0, 0],
            '1.0': [32, 0, 0]
          }
        },
        leg_right: {
          rotation: {
            '0.0': [-32, 0, 0],
            '0.25': [0, 0, 0],
            '0.5': [32, 0, 0],
            '0.75': [0, 0, 0],
            '1.0': [-32, 0, 0]
          }
        },
        arm_left: {
          rotation: {
            '0.0': [-25, 0, 5],
            '0.5': [25, 0, 5],
            '1.0': [-25, 0, 5]
          }
        },
        arm_right: {
          rotation: {
            '0.0': [25, 0, -5],
            '0.5': [-25, 0, -5],
            '1.0': [25, 0, -5]
          }
        }
      },
      sound_effects: {
        '0.25': { effect: 'step.stone' },
        '0.75': { effect: 'step.stone' }
      }
    }
  }
};

export const SAMPLE_GLTF_BREATHING: GltfRawAnimation = {
  name: 'breathing_gltf_clip',
  duration: 2.4,
  channels: [
    {
      sampler: 0,
      target: {
        nodeName: 'body',
        path: 'translation'
      }
    },
    {
      sampler: 1,
      target: {
        nodeName: 'head',
        path: 'translation'
      }
    }
  ],
  samplers: [
    {
      input: [0.0, 1.2, 2.4],
      output: [
        0, 0, 0,
        0, 0.045, 0,
        0, 0, 0
      ],
      interpolation: 'LINEAR'
    },
    {
      input: [0.0, 1.2, 2.4],
      output: [
        0, 0, 0,
        0, 0.025, 0,
        0, 0, 0
      ],
      interpolation: 'LINEAR'
    }
  ]
};

export const SAMPLE_BLOCKBENCH_SLASH: BlockbenchRawAnimation = {
  name: 'sword_slash_action',
  length: 0.9,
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
          time: 0.25,
          data_points: [{ x: 45, y: -20, z: 15 }],
          interpolation: 'smooth'
        },
        {
          channel: 'rotation',
          time: 0.55,
          data_points: [{ x: -95, y: 35, z: -10 }],
          interpolation: 'smooth'
        },
        {
          channel: 'rotation',
          time: 0.9,
          data_points: [{ x: 0, y: 0, z: 0 }],
          interpolation: 'linear'
        }
      ]
    },
    waist: {
      name: 'waist',
      keyframes: [
        {
          channel: 'rotation',
          time: 0.0,
          data_points: [{ x: 0, y: 0, z: 0 }],
          interpolation: 'linear'
        },
        {
          channel: 'rotation',
          time: 0.25,
          data_points: [{ x: 0, y: -15, z: 0 }],
          interpolation: 'smooth'
        },
        {
          channel: 'rotation',
          time: 0.55,
          data_points: [{ x: 0, y: 25, z: 0 }],
          interpolation: 'smooth'
        },
        {
          channel: 'rotation',
          time: 0.9,
          data_points: [{ x: 0, y: 0, z: 0 }],
          interpolation: 'linear'
        }
      ]
    }
  }
};

export const SAMPLE_STORM_IMPACT: StormCoreRawAnimation = {
  format: 'stormanim',
  version: 1,
  name: 'damage_flinch_spring',
  duration: 0.65,
  loop: false,
  proceduralChannels: [
    {
      bone: 'head',
      type: 'spring',
      property: 'rotation',
      axis: 'x',
      frequency: 14.0,
      amplitude: 0.4,
      damping: 4.5
    },
    {
      bone: 'body',
      type: 'spring',
      property: 'rotation',
      axis: 'z',
      frequency: 11.0,
      amplitude: 0.2,
      damping: 3.8
    }
  ],
  events: [
    {
      time: 0.05,
      eventName: 'sfx:flesh_hit',
      parameters: { damage: 4.0, critical: false }
    },
    {
      time: 0.1,
      eventName: 'particle:blood_spark',
      parameters: { count: 8 }
    }
  ]
};

export const SAMPLE_BEDROCK_SNEAK: BedrockRawAnimation = {
  format_version: '1.8.0',
  animations: {
    'animation.humanoid.sneak': {
      loop: true,
      animation_length: 1.0,
      bones: {
        body: {
          position: [0, -3.2, 0],
          rotation: [22, 0, 0]
        },
        head: {
          position: [0, -1.5, 0],
          rotation: [-18, 0, 0]
        },
        leg_left: {
          position: [0, 0, 0],
          rotation: [-22, 0, 0]
        },
        leg_right: {
          position: [0, 0, 0],
          rotation: [-22, 0, 0]
        }
      }
    }
  }
};
