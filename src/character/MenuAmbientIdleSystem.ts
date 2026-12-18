/**
 * Modular, zero-allocation ambient idle choreographer for the Main Menu character.
 * Drives subtle head turns, torso shifts, eye gaze, and relaxed breathing posture
 * so the character feels alive and subtly observant of the camp environment
 * (campfire, tent, canopy/sky, pond, and viewer) without affecting gameplay kinematics.
 */

export interface MenuAmbientIdleSample {
  bodyYaw: number;
  bodyRollZ: number;
  chestYaw: number;
  chestPitch: number;
  headYaw: number;
  headPitch: number;
  headTiltZ: number;
  gazeX: number;
  gazeY: number;
  leftArmPitch: number;
  rightArmPitch: number;
  leftForearmFlex: number;
  rightForearmFlex: number;
}

interface IdleKeyframe {
  duration: number;
  bodyYaw: number;
  bodyRollZ: number;
  chestYaw: number;
  chestPitch: number;
  headYaw: number;
  headPitch: number;
  headTiltZ: number;
  gazeX: number;
  gazeY: number;
  leftArmPitch: number;
  rightArmPitch: number;
}

// Each pose represents a subtle natural reaction to the camp environment.
// Local character coordinates: +Y rotation = character's left (screen-left), -Y = character's right (screen-right)
// Since base characterRotationY = -0.44 rad (~25° turned toward campfire/left),
// negative headYaw looks further toward campfire/tent; positive headYaw turns back toward camera/right pond.
const MENU_IDLE_SEQUENCE: readonly IdleKeyframe[] = [
  {
    // 1. Calm relaxed stance, looking slightly toward viewer / horizon
    duration: 3.6,
    bodyYaw: 0.03,
    bodyRollZ: 0.01,
    chestYaw: 0.05,
    chestPitch: 0.0,
    headYaw: 0.14,
    headPitch: 0.01,
    headTiltZ: 0.015,
    gazeX: 0.12,
    gazeY: 0.02,
    leftArmPitch: -0.02,
    rightArmPitch: 0.02,
  },
  {
    // 2. Glance down-left toward the crackling campfire & embers
    duration: 4.2,
    bodyYaw: -0.05,
    bodyRollZ: -0.012,
    chestYaw: -0.09,
    chestPitch: 0.03,
    headYaw: -0.32,
    headPitch: 0.24,
    headTiltZ: -0.025,
    gazeX: -0.38,
    gazeY: 0.36,
    leftArmPitch: 0.03,
    rightArmPitch: -0.04,
  },
  {
    // 3. Look across past the fire at the explorer tent ('barraca')
    duration: 3.4,
    bodyYaw: -0.07,
    bodyRollZ: -0.01,
    chestYaw: -0.14,
    chestPitch: 0.01,
    headYaw: -0.44,
    headPitch: 0.04,
    headTiltZ: 0.02,
    gazeX: -0.46,
    gazeY: 0.04,
    leftArmPitch: 0.02,
    rightArmPitch: -0.02,
  },
  {
    // 4. Calm quiet pause back toward center
    duration: 3.0,
    bodyYaw: 0.0,
    bodyRollZ: 0.0,
    chestYaw: 0.0,
    chestPitch: 0.0,
    headYaw: 0.04,
    headPitch: 0.02,
    headTiltZ: 0.0,
    gazeX: 0.0,
    gazeY: 0.0,
    leftArmPitch: 0.0,
    rightArmPitch: 0.0,
  },
  {
    // 5. Look gently upward toward the oak canopy & rising sun sky
    duration: 3.8,
    bodyYaw: 0.04,
    bodyRollZ: 0.012,
    chestYaw: 0.08,
    chestPitch: -0.045,
    headYaw: 0.18,
    headPitch: -0.26,
    headTiltZ: 0.045,
    gazeX: 0.22,
    gazeY: -0.48,
    leftArmPitch: -0.03,
    rightArmPitch: -0.01,
  },
  {
    // 6. Glance right toward the forest clearing & pond
    duration: 3.9,
    bodyYaw: 0.07,
    bodyRollZ: 0.016,
    chestYaw: 0.15,
    chestPitch: 0.01,
    headYaw: 0.44,
    headPitch: 0.04,
    headTiltZ: -0.025,
    gazeX: 0.48,
    gazeY: 0.08,
    leftArmPitch: -0.03,
    rightArmPitch: 0.03,
  },
  {
    // 7. Subtle warm look back toward the camera / campfire glow
    duration: 3.4,
    bodyYaw: 0.02,
    bodyRollZ: -0.006,
    chestYaw: 0.02,
    chestPitch: 0.01,
    headYaw: -0.10,
    headPitch: 0.06,
    headTiltZ: -0.035,
    gazeX: -0.10,
    gazeY: 0.10,
    leftArmPitch: 0.01,
    rightArmPitch: -0.01,
  },
];

const TOTAL_CYCLE_DURATION = MENU_IDLE_SEQUENCE.reduce((acc, k) => acc + k.duration, 0);

function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function createMenuAmbientIdleSample(): MenuAmbientIdleSample {
  return {
    bodyYaw: 0,
    bodyRollZ: 0,
    chestYaw: 0,
    chestPitch: 0,
    headYaw: 0,
    headPitch: 0,
    headTiltZ: 0,
    gazeX: 0,
    gazeY: 0,
    leftArmPitch: 0,
    rightArmPitch: 0,
    leftForearmFlex: 0,
    rightForearmFlex: 0,
  };
}

export function sampleMenuAmbientIdle(elapsed: number, out: MenuAmbientIdleSample): MenuAmbientIdleSample {
  const tCycle = ((elapsed % TOTAL_CYCLE_DURATION) + TOTAL_CYCLE_DURATION) % TOTAL_CYCLE_DURATION;

  let acc = 0;
  let idx = 0;
  for (let i = 0; i < MENU_IDLE_SEQUENCE.length; i++) {
    const dur = MENU_IDLE_SEQUENCE[i].duration;
    if (tCycle < acc + dur) {
      idx = i;
      break;
    }
    acc += dur;
  }

  const cur = MENU_IDLE_SEQUENCE[idx];
  const next = MENU_IDLE_SEQUENCE[(idx + 1) % MENU_IDLE_SEQUENCE.length];
  const localT = tCycle - acc;
  // Hold peacefully on each pose for ~52% of its window, then transition smoothly over the remaining 48%
  const blend = smootherstep(cur.duration * 0.52, cur.duration, localT);

  // Micro organic breathing & weight shift harmonics
  const slowWeight = Math.sin(elapsed * 0.62) * 0.014;
  const breathHeadPitch = Math.sin(elapsed * 2.2 - 0.5) * 0.016;
  const microArmWaveL = Math.sin(elapsed * 1.15) * 0.018;
  const microArmWaveR = Math.cos(elapsed * 1.05 + 0.6) * 0.018;

  out.bodyYaw = lerp(cur.bodyYaw, next.bodyYaw, blend) + slowWeight * 0.65;
  out.bodyRollZ = lerp(cur.bodyRollZ, next.bodyRollZ, blend) + slowWeight * 0.55;
  out.chestYaw = lerp(cur.chestYaw, next.chestYaw, blend);
  out.chestPitch = lerp(cur.chestPitch, next.chestPitch, blend);
  out.headYaw = lerp(cur.headYaw, next.headYaw, blend);
  out.headPitch = lerp(cur.headPitch, next.headPitch, blend) + breathHeadPitch;
  out.headTiltZ = lerp(cur.headTiltZ, next.headTiltZ, blend);
  out.gazeX = lerp(cur.gazeX, next.gazeX, blend);
  out.gazeY = lerp(cur.gazeY, next.gazeY, blend);
  out.leftArmPitch = lerp(cur.leftArmPitch, next.leftArmPitch, blend) + microArmWaveL;
  out.rightArmPitch = lerp(cur.rightArmPitch, next.rightArmPitch, blend) + microArmWaveR;
  out.leftForearmFlex = Math.sin(elapsed * 0.9) * 0.035;
  out.rightForearmFlex = Math.cos(elapsed * 0.85 + 0.4) * 0.035;

  return out;
}
