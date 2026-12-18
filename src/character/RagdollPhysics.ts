import * as THREE from 'three';

export interface RagdollPoseSnapshot {
  bodyY: number;
  bodyZ: number;
  bodyRotX: number;
  bodyRotY: number;
  bodyRotZ: number;
  chestRotX: number;
  chestRotY: number;
  headRotX: number;
  headRotY: number;
  headRotZ: number;
  armLX: number;
  armLY: number;
  armLZ: number;
  forearmLX: number;
  armRX: number;
  armRY: number;
  armRZ: number;
  forearmRX: number;
  thighLX: number;
  legLY: number;
  legLZ: number;
  kneeLX: number;
  footLX: number;
  thighRX: number;
  legRY: number;
  legRZ: number;
  kneeRX: number;
  footRX: number;
}

// Particle indices for zero-allocation 13-node Verlet skeleton
const P_PELVIS = 0;
const P_CHEST = 1;
const P_HEAD = 2;
const P_HIP_L = 3;
const P_HIP_R = 4;
const P_KNEE_L = 5;
const P_FOOT_L = 6;
const P_KNEE_R = 7;
const P_FOOT_R = 8;
const P_ELBOW_L = 9;
const P_HAND_L = 10;
const P_ELBOW_R = 11;
const P_HAND_R = 12;
const PARTICLE_COUNT = 13;

const PARTICLE_RADII = [
  0.145, // pelvis
  0.155, // chest
  0.225, // head
  0.115, // hip L
  0.115, // hip R
  0.095, // knee L
  0.085, // foot L
  0.095, // knee R
  0.085, // foot R
  0.082, // elbow L
  0.072, // hand L
  0.082, // elbow R
  0.072, // hand R
] as const;

export interface RagdollState {
  active: boolean;
  elapsed: number;
  sleepTimer: number;
  sleeping: boolean;
  // Verlet particle buffers (in unscaled Character root-local space, 3 floats per particle)
  pos: Float64Array;
  prev: Float64Array;
  // Extracted joint angles consumed directly by Character.tsx refs
  pelvisX: number;
  pelvisY: number;
  pelvisZ: number;
  bodyRotX: number;
  bodyRotY: number;
  bodyRotZ: number;
  chestRotX: number;
  chestRotY: number;
  headRotX: number;
  headRotY: number;
  headRotZ: number;
  armLX: number;
  armLY: number;
  armLZ: number;
  forearmLX: number;
  armRX: number;
  armRY: number;
  armRZ: number;
  forearmRX: number;
  thighLX: number;
  legLY: number;
  legLZ: number;
  kneeLX: number;
  footLX: number;
  thighRX: number;
  legRY: number;
  legRZ: number;
  kneeRX: number;
  footRX: number;
  // Anatomical character proportions captured on init
  hipX: number;
  shoulderX: number;
  chestOffsetY: number;
  headOffsetY: number;
  legLenScale: number;
  armLenScale: number;
  fallBackwards: boolean;
}

export function createRagdollState(): RagdollState {
  return {
    active: false,
    elapsed: 0,
    sleepTimer: 0,
    sleeping: false,
    pos: new Float64Array(PARTICLE_COUNT * 3),
    prev: new Float64Array(PARTICLE_COUNT * 3),
    pelvisX: 0,
    pelvisY: 1.125,
    pelvisZ: 0,
    bodyRotX: 0,
    bodyRotY: 0,
    bodyRotZ: 0,
    chestRotX: 0,
    chestRotY: 0,
    headRotX: 0,
    headRotY: 0,
    headRotZ: 0,
    armLX: 0,
    armLY: 0,
    armLZ: 0,
    forearmLX: 0,
    armRX: 0,
    armRY: 0,
    armRZ: 0,
    forearmRX: 0,
    thighLX: 0,
    legLY: 0,
    legLZ: 0,
    kneeLX: 0,
    footLX: 0,
    thighRX: 0,
    legRY: 0,
    legRZ: 0,
    kneeRX: 0,
    footRX: 0,
    hipX: 0.13,
    shoulderX: 0.34,
    chestOffsetY: 0.375,
    headOffsetY: 0.625,
    legLenScale: 1.0,
    armLenScale: 1.0,
    fallBackwards: true,
  };
}

export function resetRagdollState(state: RagdollState): void {
  state.active = false;
  state.elapsed = 0;
  state.sleepTimer = 0;
  state.sleeping = false;
  state.pelvisX = 0;
  state.pelvisY = 1.125;
  state.pelvisZ = 0;
  state.bodyRotX = 0;
  state.bodyRotY = 0;
  state.bodyRotZ = 0;
  state.pos.fill(0);
  state.prev.fill(0);
}

function wrapNearZero(a: number): number {
  let v = a;
  while (v > Math.PI) v -= Math.PI * 2;
  while (v < -Math.PI) v += Math.PI * 2;
  return v;
}

// Pre-allocated scratch helpers (strictly zero heap allocations per frame)
const _eBody = new THREE.Euler(0, 0, 0, 'XYZ');
const _qBody = new THREE.Quaternion();
const _eChest = new THREE.Euler(0, 0, 0, 'XYZ');
const _qChest = new THREE.Quaternion();
const _qChestWorld = new THREE.Quaternion();
const _eHead = new THREE.Euler(0, 0, 0, 'XYZ');
const _qHead = new THREE.Quaternion();
const _eLimb = new THREE.Euler(0, 0, 0, 'XYZ');
const _qLimb = new THREE.Quaternion();
const _qLimb2 = new THREE.Quaternion();

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vFwd = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _vUp = new THREE.Vector3();
const _vShoulderL = new THREE.Vector3();
const _vShoulderR = new THREE.Vector3();
const _vLocalDir = new THREE.Vector3();
const _vLocalDistal = new THREE.Vector3();
const _mBasis = new THREE.Matrix4();
const _qParentInv = new THREE.Quaternion();
const _qTarget = new THREE.Quaternion();
const _eOut = new THREE.Euler(0, 0, 0, 'XYZ');

function setP(arr: Float64Array, idx: number, x: number, y: number, z: number): void {
  const o = idx * 3;
  arr[o] = x;
  arr[o + 1] = y;
  arr[o + 2] = z;
}

function addVelP(
  state: RagdollState,
  idx: number,
  vx: number,
  vy: number,
  vz: number,
  refDt: number
): void {
  const o = idx * 3;
  state.prev[o] = state.pos[o] - vx * refDt;
  state.prev[o + 1] = state.pos[o + 1] - vy * refDt;
  state.prev[o + 2] = state.pos[o + 2] - vz * refDt;
}

function solveDist(
  pos: Float64Array,
  iA: number,
  iB: number,
  targetLen: number,
  wA: number,
  wB: number,
  stiffness: number = 1.0
): void {
  const oA = iA * 3;
  const oB = iB * 3;
  const dx = pos[oB] - pos[oA];
  const dy = pos[oB + 1] - pos[oA + 1];
  const dz = pos[oB + 2] - pos[oA + 2];
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (dist < 1e-6) return;
  const wSum = wA + wB;
  if (wSum <= 0) return;
  const diff = ((dist - targetLen) / dist) * stiffness;
  const sA = (wA / wSum) * diff;
  const sB = (wB / wSum) * diff;
  pos[oA] += dx * sA;
  pos[oA + 1] += dy * sA;
  pos[oA + 2] += dz * sA;
  pos[oB] -= dx * sB;
  pos[oB + 1] -= dy * sB;
  pos[oB + 2] -= dz * sB;
}

function solveMinDist(
  pos: Float64Array,
  iA: number,
  iB: number,
  minLen: number,
  wA: number,
  wB: number,
  stiffness: number = 0.85
): void {
  const oA = iA * 3;
  const oB = iB * 3;
  const dx = pos[oB] - pos[oA];
  const dy = pos[oB + 1] - pos[oA + 1];
  const dz = pos[oB + 2] - pos[oA + 2];
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (dist >= minLen || dist < 1e-6) return;
  const wSum = wA + wB;
  if (wSum <= 0) return;
  const diff = ((dist - minLen) / dist) * stiffness;
  const sA = (wA / wSum) * diff;
  const sB = (wB / wSum) * diff;
  pos[oA] += dx * sA;
  pos[oA + 1] += dy * sA;
  pos[oA + 2] += dz * sA;
  pos[oB] -= dx * sB;
  pos[oB + 1] -= dy * sB;
  pos[oB + 2] -= dz * sB;
}

function localToWorldXZ(
  lx: number,
  lz: number,
  rootX: number,
  rootZ: number,
  cosY: number,
  sinY: number,
  scale: number
): [number, number] {
  return [
    rootX + (lx * cosY + lz * sinY) * scale,
    rootZ + (-lx * sinY + lz * cosY) * scale,
  ];
}

export function initRagdollFromPose(
  state: RagdollState,
  pose: RagdollPoseSnapshot,
  rootYaw: number,
  impulseWorldX: number,
  impulseWorldZ: number,
  charScale: number,
  options?: {
    hipX?: number;
    shoulderX?: number;
    legLenScale?: number;
    armLenScale?: number;
    velWorldY?: number;
  }
): void {
  const safeScale = Math.max(0.45, charScale);
  const legScale = Math.max(0.55, options?.legLenScale ?? 1.0);
  const armScale = Math.max(0.55, options?.armLenScale ?? 1.0);
  const hipX = options?.hipX ?? 0.13;
  const shoulderX = options?.shoulderX ?? 0.34;
  const hipOffY = -0.375;
  const thighLen = 0.375 * legScale;
  const calfLen = 0.36 * legScale;
  const upperArmLen = 0.345 * armScale;
  const forearmLen = 0.315 * armScale;
  const chestOffY = 0.375;
  const headOffY = 0.595;

  state.active = true;
  state.elapsed = 0;
  state.sleepTimer = 0;
  state.sleeping = false;
  state.hipX = hipX;
  state.shoulderX = shoulderX;
  state.chestOffsetY = chestOffY;
  state.headOffsetY = headOffY;
  state.legLenScale = legScale;
  state.armLenScale = armScale;

  const bx = 0;
  const by = pose.bodyY;
  const bz = pose.bodyZ;
  const bRx = wrapNearZero(pose.bodyRotX);
  const bRy = wrapNearZero(pose.bodyRotY);
  const bRz = wrapNearZero(pose.bodyRotZ);
  const cRx = wrapNearZero(pose.chestRotX);
  const cRy = wrapNearZero(pose.chestRotY);
  const hRx = wrapNearZero(pose.headRotX);
  const hRy = wrapNearZero(pose.headRotY);
  const hRz = wrapNearZero(pose.headRotZ);

  state.pelvisX = bx;
  state.pelvisY = by;
  state.pelvisZ = bz;
  state.bodyRotX = bRx;
  state.bodyRotY = bRy;
  state.bodyRotZ = bRz;
  state.chestRotX = cRx;
  state.chestRotY = cRy;
  state.headRotX = hRx;
  state.headRotY = hRy;
  state.headRotZ = hRz;

  // Forward kinematics snapshot of every anatomical particle so transition has ZERO pop
  _eBody.set(bRx, bRy, bRz, 'XYZ');
  _qBody.setFromEuler(_eBody);

  _eChest.set(cRx, cRy, 0, 'XYZ');
  _qChest.setFromEuler(_eChest);
  _qChestWorld.copy(_qBody).multiply(_qChest);

  _eHead.set(hRx, hRy, hRz, 'XYZ');
  _qLimb.setFromEuler(_eHead);
  _qTarget.copy(_qBody).multiply(_qLimb);

  // Pelvis
  setP(state.pos, P_PELVIS, bx, by, bz);

  // Chest center (mid-upper spine)
  _vA.set(0, chestOffY, 0).applyQuaternion(_qChestWorld);
  const cx = bx + _vA.x;
  const cy = by + _vA.y;
  const cz = bz + _vA.z;
  setP(state.pos, P_CHEST, cx, cy, cz);

  // Head center
  _vA.set(0, headOffY, 0).applyQuaternion(_qBody);
  _vB.set(0, 0.22, 0).applyQuaternion(_qTarget);
  setP(state.pos, P_HEAD, bx + _vA.x + _vB.x, by + _vA.y + _vB.y, bz + _vA.z + _vB.z);

  // Hip Left / Right (in Character.tsx: leftLegRef is at [±hipX, -0.375, 0] inside bodyGroupRef)
  _vA.set(hipX, hipOffY, 0).applyQuaternion(_qBody);
  const hipLX = bx + _vA.x;
  const hipLY = by + _vA.y;
  const hipLZ = bz + _vA.z;
  _vB.set(-hipX, hipOffY, 0).applyQuaternion(_qBody);
  const hipRX = bx + _vB.x;
  const hipRY = by + _vB.y;
  const hipRZ = bz + _vB.z;
  setP(state.pos, P_HIP_L, hipLX, hipLY, hipLZ);
  setP(state.pos, P_HIP_R, hipRX, hipRY, hipRZ);

  // Left Leg FK -> Knee L, Foot L
  _eLimb.set(pose.thighLX, pose.legLY, pose.legLZ, 'XYZ');
  _qLimb.setFromEuler(_eLimb);
  _qTarget.copy(_qBody).multiply(_qLimb);
  _vA.set(0, -thighLen, 0).applyQuaternion(_qTarget);
  const kneeLX = hipLX + _vA.x;
  const kneeLY = hipLY + _vA.y;
  const kneeLZ = hipLZ + _vA.z;
  setP(state.pos, P_KNEE_L, kneeLX, kneeLY, kneeLZ);

  _eLimb.set(pose.kneeLX, 0, 0, 'XYZ');
  _qLimb2.setFromEuler(_eLimb);
  _qTarget.multiply(_qLimb2);
  _vA.set(0, -calfLen, 0).applyQuaternion(_qTarget);
  setP(state.pos, P_FOOT_L, kneeLX + _vA.x, kneeLY + _vA.y, kneeLZ + _vA.z);

  // Right Leg FK -> Knee R, Foot R
  _eLimb.set(pose.thighRX, pose.legRY, pose.legRZ, 'XYZ');
  _qLimb.setFromEuler(_eLimb);
  _qTarget.copy(_qBody).multiply(_qLimb);
  _vA.set(0, -thighLen, 0).applyQuaternion(_qTarget);
  const kneeRX = hipRX + _vA.x;
  const kneeRY = hipRY + _vA.y;
  const kneeRZ = hipRZ + _vA.z;
  setP(state.pos, P_KNEE_R, kneeRX, kneeRY, kneeRZ);

  _eLimb.set(pose.kneeRX, 0, 0, 'XYZ');
  _qLimb2.setFromEuler(_eLimb);
  _qTarget.multiply(_qLimb2);
  _vA.set(0, -calfLen, 0).applyQuaternion(_qTarget);
  setP(state.pos, P_FOOT_R, kneeRX + _vA.x, kneeRY + _vA.y, kneeRZ + _vA.z);

  // Left Arm FK -> Elbow L, Hand L
  _vA.set(shoulderX, 0.345, 0).applyQuaternion(_qChestWorld);
  const shLX = bx + _vA.x;
  const shLY = by + _vA.y;
  const shLZ = bz + _vA.z;
  _eLimb.set(pose.armLX, pose.armLY, pose.armLZ, 'XYZ');
  _qLimb.setFromEuler(_eLimb);
  _qTarget.copy(_qChestWorld).multiply(_qLimb);
  _vA.set(0, -upperArmLen, 0).applyQuaternion(_qTarget);
  const elbLX = shLX + _vA.x;
  const elbLY = shLY + _vA.y;
  const elbLZ = shLZ + _vA.z;
  setP(state.pos, P_ELBOW_L, elbLX, elbLY, elbLZ);

  _eLimb.set(pose.forearmLX, 0, 0, 'XYZ');
  _qLimb2.setFromEuler(_eLimb);
  _qTarget.multiply(_qLimb2);
  _vA.set(0, -forearmLen, 0).applyQuaternion(_qTarget);
  setP(state.pos, P_HAND_L, elbLX + _vA.x, elbLY + _vA.y, elbLZ + _vA.z);

  // Right Arm FK -> Elbow R, Hand R
  _vA.set(-shoulderX, 0.345, 0).applyQuaternion(_qChestWorld);
  const shRX = bx + _vA.x;
  const shRY = by + _vA.y;
  const shRZ = bz + _vA.z;
  _eLimb.set(pose.armRX, pose.armRY, pose.armRZ, 'XYZ');
  _qLimb.setFromEuler(_eLimb);
  _qTarget.copy(_qChestWorld).multiply(_qLimb);
  _vA.set(0, -upperArmLen, 0).applyQuaternion(_qTarget);
  const elbRX = shRX + _vA.x;
  const elbRY = shRY + _vA.y;
  const elbRZ = shRZ + _vA.z;
  setP(state.pos, P_ELBOW_R, elbRX, elbRY, elbRZ);

  _eLimb.set(pose.forearmRX, 0, 0, 'XYZ');
  _qLimb2.setFromEuler(_eLimb);
  _qTarget.multiply(_qLimb2);
  _vA.set(0, -forearmLen, 0).applyQuaternion(_qTarget);
  setP(state.pos, P_HAND_R, elbRX + _vA.x, elbRY + _vA.y, elbRZ + _vA.z);

  // Project world knockback impulse into character-local XZ frame
  const cosY = Math.cos(rootYaw);
  const sinY = Math.sin(rootYaw);
  const impLen = Math.hypot(impulseWorldX, impulseWorldZ);
  const baseSpeed = THREE.MathUtils.clamp(impLen, 0.9, 6.2) / safeScale;
  const dirWX = impLen > 0.001 ? impulseWorldX / impLen : -sinY;
  const dirWZ = impLen > 0.001 ? impulseWorldZ / impLen : -cosY;
  const locImpX = dirWX * cosY - dirWZ * sinY;
  const locImpZ = dirWX * sinY + dirWZ * cosY;
  state.fallBackwards = locImpZ <= 0.25;

  const refDt = 0.016;
  const vxBase = locImpX * baseSpeed;
  const vzBase = locImpZ * baseSpeed;
  const vyBase = (options?.velWorldY ?? 0.55) / safeScale;
  const spinBias = (Math.random() - 0.5) * 0.9;

  // Apply realistic multi-body linear & angular knockback momenta across particles
  addVelP(state, P_PELVIS, vxBase * 0.72, vyBase * 0.5, vzBase * 0.72, refDt);
  addVelP(
    state,
    P_CHEST,
    vxBase * 1.25 + spinBias * 0.35,
    vyBase + 0.35,
    vzBase * 1.25,
    refDt
  );
  addVelP(
    state,
    P_HEAD,
    vxBase * 1.55 + spinBias * 0.65,
    vyBase + 0.55,
    vzBase * 1.55,
    refDt
  );
  addVelP(state, P_HIP_L, vxBase * 0.72, vyBase * 0.5, vzBase * 0.72, refDt);
  addVelP(state, P_HIP_R, vxBase * 0.72, vyBase * 0.5, vzBase * 0.72, refDt);
  addVelP(state, P_KNEE_L, vxBase * 0.45 + 0.15, 0.35, vzBase * 0.45 + 0.45, refDt);
  addVelP(state, P_KNEE_R, vxBase * 0.35 - 0.12, 0.22, vzBase * 0.35 + 0.28, refDt);
  addVelP(state, P_FOOT_L, vxBase * 0.12, 0.0, vzBase * 0.12, refDt);
  addVelP(state, P_FOOT_R, vxBase * 0.10, 0.0, vzBase * 0.10, refDt);

  // Arms fling dynamically with impact asymmetry
  const flingL = 0.9 + Math.random() * 0.9;
  const flingR = 0.9 + Math.random() * 0.9;
  addVelP(state, P_ELBOW_L, vxBase + flingL * 0.75, 0.85, vzBase * 0.9, refDt);
  addVelP(state, P_HAND_L, vxBase + flingL * 1.45, 1.35, vzBase * 0.8, refDt);
  addVelP(state, P_ELBOW_R, vxBase - flingR * 0.75, 0.85, vzBase * 0.9, refDt);
  addVelP(state, P_HAND_R, vxBase - flingR * 1.45, 1.35, vzBase * 0.8, refDt);

  state.armLX = pose.armLX;
  state.armLY = pose.armLY;
  state.armLZ = pose.armLZ;
  state.forearmLX = pose.forearmLX;
  state.armRX = pose.armRX;
  state.armRY = pose.armRY;
  state.armRZ = pose.armRZ;
  state.forearmRX = pose.forearmRX;
  state.thighLX = pose.thighLX;
  state.legLY = pose.legLY;
  state.legLZ = pose.legLZ;
  state.kneeLX = pose.kneeLX;
  state.footLX = pose.footLX;
  state.thighRX = pose.thighRX;
  state.legRY = pose.legRY;
  state.legRZ = pose.legRZ;
  state.kneeRX = pose.kneeRX;
  state.footRX = pose.footRX;
}

function extractTwoBoneAngles(
  qParent: THREE.Quaternion,
  jointX: number,
  jointY: number,
  jointZ: number,
  midX: number,
  midY: number,
  midZ: number,
  endX: number,
  endY: number,
  endZ: number,
  bendPositiveX: boolean,
  restYaw: number
): [number, number, number, number] {
  // Returns [proxRotX, proxRotY, proxRotZ, distalBendX]
  _qParentInv.copy(qParent).invert();

  _vLocalDir.set(midX - jointX, midY - jointY, midZ - jointZ).applyQuaternion(_qParentInv);
  const proxLen = _vLocalDir.length();
  if (proxLen < 1e-5) return [0, restYaw, 0, 0];
  _vLocalDir.multiplyScalar(1 / proxLen);

  _vLocalDistal.set(endX - midX, endY - midY, endZ - midZ).applyQuaternion(_qParentInv);
  const distLen = _vLocalDistal.length();
  if (distLen > 1e-5) _vLocalDistal.multiplyScalar(1 / distLen);

  // Align -Y down axis to _vLocalDir (since all character limbs hang down -Y at 0 rotation)
  const dot = THREE.MathUtils.clamp(_vLocalDir.dot(_vUp.set(0, -1, 0)), -1, 1);
  if (dot < -0.999) {
    _qTarget.setFromAxisAngle(_vRight.set(1, 0, 0), Math.PI);
  } else {
    _qTarget.setFromUnitVectors(_vUp, _vLocalDir);
  }
  _eOut.setFromQuaternion(_qTarget, 'XYZ');

  // Compute hinge bend angle in the local plane of the proximal bone
  const cosBend = THREE.MathUtils.clamp(_vLocalDir.dot(_vLocalDistal), -1, 1);
  let bendAngle = Math.acos(cosBend);
  // Enforce anatomical hinge direction (knees >= 0 backward, elbows <= 0 forward)
  _vFwd.set(0, 0, 1).applyQuaternion(_qTarget);
  const signedCheck = _vLocalDistal.dot(_vFwd);
  if (bendPositiveX) {
    // Knee bends toward -Z in bone frame (+X rotation bends shin toward -Z!)
    if (signedCheck > 0.05) bendAngle *= 0.25;
    bendAngle = THREE.MathUtils.clamp(bendAngle, 0.04, 2.22);
  } else {
    // Elbow bends toward +Z in bone frame (-X rotation bends forearm toward +Z!)
    if (signedCheck < -0.05) bendAngle *= 0.25;
    bendAngle = -THREE.MathUtils.clamp(bendAngle, 0.04, 2.22);
  }

  return [_eOut.x, THREE.MathUtils.clamp(_eOut.y + restYaw * 0.25, -1.35, 1.35), _eOut.z, bendAngle];
}

export function stepRagdollPhysics(
  state: RagdollState,
  rawDelta: number,
  rootX: number,
  rootY: number,
  rootZ: number,
  rootYaw: number,
  charScale: number,
  sampleGroundY?: (wx: number, wz: number, curY: number) => number
): void {
  if (!state.active) return;

  const dt = Math.min(rawDelta, 0.045);
  if (dt <= 0) return;

  state.elapsed += dt;
  if (state.sleeping) return;

  const safeScale = Math.max(0.45, charScale);
  const cosY = Math.cos(rootYaw);
  const sinY = Math.sin(rootYaw);
  const gravityLocal = 24.5 / safeScale;

  const hipOffY = -0.375;
  const thighLen = 0.375 * state.legLenScale;
  const calfLen = 0.36 * state.legLenScale;
  const upperArmLen = 0.345 * state.armLenScale;
  const forearmLen = 0.315 * state.armLenScale;
  const spineLen = state.chestOffsetY;
  const neckLen = 0.44;
  const hipHalf = state.hipX;
  const hipWidth = hipHalf * 2;
  const distPelvisHip = Math.hypot(hipHalf, -hipOffY);
  const diagChestHip = Math.hypot(hipHalf, spineLen - hipOffY);
  const shoulderX = state.shoulderX;

  const substeps = 4;
  const subDt = dt / substeps;
  const gravStep = gravityLocal * subDt * subDt;
  const pos = state.pos;
  const prev = state.prev;

  const resolveLocalGround = (lx: number, lz: number, hintLocalY: number): number => {
    if (!sampleGroundY) return 0;
    const [wx, wz] = localToWorldXZ(lx, lz, rootX, rootZ, cosY, sinY, safeScale);
    const gyWorld = sampleGroundY(wx, wz, rootY + hintLocalY * safeScale);
    return (gyWorld - rootY) / safeScale;
  };

  let totalEnergy = 0;

  for (let s = 0; s < substeps; s++) {
    // 1. Verlet ballistic integration with air drag
    const airDrag = 0.996;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const o = i * 3;
      const px = pos[o];
      const py = pos[o + 1];
      const pz = pos[o + 2];
      const vx = (px - prev[o]) * airDrag;
      const vy = (py - prev[o + 1]) * airDrag;
      const vz = (pz - prev[o + 2]) * airDrag;
      prev[o] = px;
      prev[o + 1] = py;
      prev[o + 2] = pz;
      pos[o] = px + vx;
      pos[o + 1] = py + vy - gravStep;
      pos[o + 2] = pz + vz;
    }

    // 2. Iterative Constraint Solver (Bone lengths + Anatomical Anti-Collapse + Ground Collisions)
    for (let iter = 0; iter < 8; iter++) {
      // Spine & Pelvis rigid frame
      solveDist(pos, P_PELVIS, P_CHEST, spineLen, 0.45, 0.55, 0.96);
      solveDist(pos, P_CHEST, P_HEAD, neckLen, 0.42, 0.58, 0.92);
      solveMinDist(pos, P_PELVIS, P_HEAD, spineLen + neckLen - 0.14, 0.45, 0.55, 0.85);

      // Hip lateral frame rigidly attached at [±hipHalf, -0.375, 0] below pelvis & braced to chest
      solveDist(pos, P_PELVIS, P_HIP_L, distPelvisHip, 0.25, 0.75, 0.98);
      solveDist(pos, P_PELVIS, P_HIP_R, distPelvisHip, 0.25, 0.75, 0.98);
      solveDist(pos, P_HIP_L, P_HIP_R, hipWidth, 0.5, 0.5, 0.98);
      solveDist(pos, P_CHEST, P_HIP_L, diagChestHip, 0.32, 0.68, 0.92);
      solveDist(pos, P_CHEST, P_HIP_R, diagChestHip, 0.32, 0.68, 0.92);

      // Legs
      solveDist(pos, P_HIP_L, P_KNEE_L, thighLen, 0.35, 0.65, 0.96);
      solveDist(pos, P_KNEE_L, P_FOOT_L, calfLen, 0.45, 0.55, 0.96);
      solveDist(pos, P_HIP_R, P_KNEE_R, thighLen, 0.35, 0.65, 0.96);
      solveDist(pos, P_KNEE_R, P_FOOT_R, calfLen, 0.45, 0.55, 0.96);
      // Prevent legs passing straight through each other or folding totally backward
      solveMinDist(pos, P_KNEE_L, P_KNEE_R, 0.21, 0.5, 0.5, 0.75);
      solveMinDist(pos, P_FOOT_L, P_FOOT_R, 0.18, 0.5, 0.5, 0.70);
      solveMinDist(pos, P_HIP_L, P_FOOT_L, (thighLen + calfLen) * 0.42, 0.3, 0.7, 0.6);
      solveMinDist(pos, P_HIP_R, P_FOOT_R, (thighLen + calfLen) * 0.42, 0.3, 0.7, 0.6);

      // Compute approximate chest shoulder sockets in world frame for arm attachment
      const pOx = pos[P_PELVIS * 3], pOy = pos[P_PELVIS * 3 + 1], pOz = pos[P_PELVIS * 3 + 2];
      const cOx = pos[P_CHEST * 3], cOy = pos[P_CHEST * 3 + 1], cOz = pos[P_CHEST * 3 + 2];
      const hLx = pos[P_HIP_L * 3], hLy = pos[P_HIP_L * 3 + 1], hLz = pos[P_HIP_L * 3 + 2];
      const hRx = pos[P_HIP_R * 3], hRy = pos[P_HIP_R * 3 + 1], hRz = pos[P_HIP_R * 3 + 2];
      _vUp.set(cOx - pOx, cOy - pOy, cOz - pOz);
      if (_vUp.lengthSq() > 1e-6) _vUp.normalize();
      else _vUp.set(0, 1, 0);
      // Left axis = HipL - HipR (+X in character local space)
      _vRight.set(hLx - hRx, hLy - hRy, hLz - hRz);
      // Orthogonalize against spine up
      _vRight.addScaledVector(_vUp, -_vRight.dot(_vUp));
      if (_vRight.lengthSq() > 1e-6) _vRight.normalize();
      else _vRight.set(1, 0, 0);

      // Shoulder L = pelvis + spine * 0.92 + leftAxis * shoulderX
      _vShoulderL.set(pOx, pOy, pOz).addScaledVector(_vUp, spineLen * 0.92).addScaledVector(_vRight, shoulderX);
      _vShoulderR.set(pOx, pOy, pOz).addScaledVector(_vUp, spineLen * 0.92).addScaledVector(_vRight, -shoulderX);

      // Constrain Elbows to Shoulder sockets
      const elL = P_ELBOW_L * 3;
      let dxL = pos[elL] - _vShoulderL.x;
      let dyL = pos[elL + 1] - _vShoulderL.y;
      let dzL = pos[elL + 2] - _vShoulderL.z;
      let dL = Math.sqrt(dxL * dxL + dyL * dyL + dzL * dzL);
      if (dL > 1e-5) {
        const corr = ((dL - upperArmLen) / dL) * 0.92;
        pos[elL] -= dxL * corr;
        pos[elL + 1] -= dyL * corr;
        pos[elL + 2] -= dzL * corr;
      }
      const elR = P_ELBOW_R * 3;
      let dxR = pos[elR] - _vShoulderR.x;
      let dyR = pos[elR + 1] - _vShoulderR.y;
      let dzR = pos[elR + 2] - _vShoulderR.z;
      let dR = Math.sqrt(dxR * dxR + dyR * dyR + dzR * dzR);
      if (dR > 1e-5) {
        const corr = ((dR - upperArmLen) / dR) * 0.92;
        pos[elR] -= dxR * corr;
        pos[elR + 1] -= dyR * corr;
        pos[elR + 2] -= dzR * corr;
      }

      // Forearms + prevent arms clipping inside chest
      solveDist(pos, P_ELBOW_L, P_HAND_L, forearmLen, 0.45, 0.55, 0.95);
      solveDist(pos, P_ELBOW_R, P_HAND_R, forearmLen, 0.45, 0.55, 0.95);
      solveMinDist(pos, P_CHEST, P_ELBOW_L, 0.28, 0.25, 0.75, 0.75);
      solveMinDist(pos, P_CHEST, P_ELBOW_R, 0.28, 0.25, 0.75, 0.75);
      solveMinDist(pos, P_CHEST, P_HAND_L, 0.26, 0.2, 0.8, 0.7);
      solveMinDist(pos, P_CHEST, P_HAND_R, 0.26, 0.2, 0.8, 0.7);

      // Terrain & Voxel Floor Collision on final iterations (or every iter)
      if (iter >= 5) {
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const o = i * 3;
          const r = PARTICLE_RADII[i];
          const gy = resolveLocalGround(pos[o], pos[o + 2], pos[o + 1]);
          const minY = gy + r;
          if (pos[o + 1] < minY) {
            const pen = minY - pos[o + 1];
            pos[o + 1] = minY;
            // Coulomb floor friction + subtle inelastic damping on floor contact
            const vx = pos[o] - prev[o];
            const vz = pos[o + 2] - prev[o + 2];
            const friction = Math.exp(-16.0 * subDt);
            prev[o] = pos[o] - vx * friction;
            prev[o + 2] = pos[o + 2] - vz * friction;
            if (pos[o + 1] - prev[o + 1] < -0.02 && iter === 7) {
              prev[o + 1] = pos[o + 1] + Math.min(0.015, pen * 0.14);
            }
          }
        }
      }
    }

    // Track kinetic energy for sleep stabilization
    if (s === substeps - 1) {
      totalEnergy = 0;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const o = i * 3;
        const vx = (pos[o] - prev[o]) / subDt;
        const vy = (pos[o + 1] - prev[o + 1]) / subDt;
        const vz = (pos[o + 2] - prev[o + 2]) / subDt;
        totalEnergy += vx * vx + vy * vy + vz * vz;
      }
    }
  }

  // Sleep damping when corpse has naturally settled on terrain
  if (state.elapsed > 0.65 && totalEnergy < 0.16) {
    state.sleepTimer += dt;
    const settleDamp = Math.exp(-12.0 * dt);
    for (let i = 0; i < PARTICLE_COUNT * 3; i++) {
      const v = (pos[i] - prev[i]) * settleDamp;
      prev[i] = pos[i] - v;
    }
    if (state.sleepTimer > 0.85 && totalEnergy < 0.03) {
      state.sleeping = true;
    }
  } else {
    state.sleepTimer = 0;
  }

  // 3. Reconstruct Exact Hierarchic Bone Rotations from Simulated Verlet Particles
  const pOx = pos[P_PELVIS * 3], pOy = pos[P_PELVIS * 3 + 1], pOz = pos[P_PELVIS * 3 + 2];
  const cOx = pos[P_CHEST * 3], cOy = pos[P_CHEST * 3 + 1], cOz = pos[P_CHEST * 3 + 2];
  const hOx = pos[P_HEAD * 3], hOy = pos[P_HEAD * 3 + 1], hOz = pos[P_HEAD * 3 + 2];
  const hLx = pos[P_HIP_L * 3], hLy = pos[P_HIP_L * 3 + 1], hLz = pos[P_HIP_L * 3 + 2];
  const hRx = pos[P_HIP_R * 3], hRy = pos[P_HIP_R * 3 + 1], hRz = pos[P_HIP_R * 3 + 2];

  state.pelvisX = pOx;
  state.pelvisY = pOy;
  state.pelvisZ = pOz;

  // Pelvis/Body orthonormal basis: +X = left (HipL - HipR), +Y = spine up (Chest - Pelvis), +Z = X cross Y (front!)
  _vUp.set(cOx - pOx, cOy - pOy, cOz - pOz);
  if (_vUp.lengthSq() > 1e-6) _vUp.normalize();
  else _vUp.set(0, 1, 0);

  _vRight.set(hLx - hRx, hLy - hRy, hLz - hRz);
  _vRight.addScaledVector(_vUp, -_vRight.dot(_vUp));
  if (_vRight.lengthSq() > 1e-6) _vRight.normalize();
  else _vRight.set(1, 0, 0);

  _vFwd.crossVectors(_vRight, _vUp).normalize();
  _mBasis.makeBasis(_vRight, _vUp, _vFwd);
  _qBody.setFromRotationMatrix(_mBasis);
  _eBody.setFromQuaternion(_qBody, 'XYZ');
  state.bodyRotX = _eBody.x;
  state.bodyRotY = _eBody.y;
  state.bodyRotZ = _eBody.z;

  // Spine subtle bend toward head direction
  _qParentInv.copy(_qBody).invert();
  _vLocalDir.set(hOx - cOx, hOy - cOy, hOz - cOz).applyQuaternion(_qParentInv);
  if (_vLocalDir.lengthSq() > 1e-6) {
    _vLocalDir.normalize();
    _qTarget.setFromUnitVectors(_vA.set(0, 1, 0), _vLocalDir);
    _eOut.setFromQuaternion(_qTarget, 'XYZ');
    state.chestRotX = THREE.MathUtils.clamp(_eOut.x * 0.45, -0.45, 0.50);
    state.chestRotY = THREE.MathUtils.clamp(_eOut.y * 0.45, -0.40, 0.40);
    state.headRotX = THREE.MathUtils.clamp(_eOut.x * 0.55, -0.60, 0.60);
    state.headRotY = THREE.MathUtils.clamp(_eOut.y * 0.55, -0.65, 0.65);
    state.headRotZ = THREE.MathUtils.clamp(_eOut.z * 0.65, -0.50, 0.50);
  }

  _eChest.set(state.chestRotX, state.chestRotY, 0, 'XYZ');
  _qChest.setFromEuler(_eChest);
  _qChestWorld.copy(_qBody).multiply(_qChest);

  // Left & Right Legs
  const [tLX, lLY, lLZ, kLX] = extractTwoBoneAngles(
    _qBody,
    hLx, hLy, hLz,
    pos[P_KNEE_L * 3], pos[P_KNEE_L * 3 + 1], pos[P_KNEE_L * 3 + 2],
    pos[P_FOOT_L * 3], pos[P_FOOT_L * 3 + 1], pos[P_FOOT_L * 3 + 2],
    true,
    0.12
  );
  state.thighLX = tLX;
  state.legLY = lLY;
  state.legLZ = lLZ;
  state.kneeLX = kLX;
  state.footLX = state.fallBackwards ? 0.34 : -0.22;

  const [tRX, lRY, lRZ, kRX] = extractTwoBoneAngles(
    _qBody,
    hRx, hRy, hRz,
    pos[P_KNEE_R * 3], pos[P_KNEE_R * 3 + 1], pos[P_KNEE_R * 3 + 2],
    pos[P_FOOT_R * 3], pos[P_FOOT_R * 3 + 1], pos[P_FOOT_R * 3 + 2],
    true,
    -0.12
  );
  state.thighRX = tRX;
  state.legRY = lRY;
  state.legRZ = lRZ;
  state.kneeRX = kRX;
  state.footRX = state.fallBackwards ? 0.28 : -0.22;

  // Shoulder sockets in world space for Left & Right Arms
  _vShoulderL.set(0, spineLen * 0.92, 0).add(_vB.set(shoulderX, 0, 0)).applyQuaternion(_qChestWorld);
  _vShoulderL.x += pOx; _vShoulderL.y += pOy; _vShoulderL.z += pOz;
  _vShoulderR.set(0, spineLen * 0.92, 0).add(_vB.set(-shoulderX, 0, 0)).applyQuaternion(_qChestWorld);
  _vShoulderR.x += pOx; _vShoulderR.y += pOy; _vShoulderR.z += pOz;

  const [aLX, aLY, aLZ, faLX] = extractTwoBoneAngles(
    _qChestWorld,
    _vShoulderL.x, _vShoulderL.y, _vShoulderL.z,
    pos[P_ELBOW_L * 3], pos[P_ELBOW_L * 3 + 1], pos[P_ELBOW_L * 3 + 2],
    pos[P_HAND_L * 3], pos[P_HAND_L * 3 + 1], pos[P_HAND_L * 3 + 2],
    false,
    -0.14
  );
  state.armLX = aLX;
  state.armLY = aLY;
  state.armLZ = aLZ;
  state.forearmLX = faLX;

  const [aRX, aRY, aRZ, faRX] = extractTwoBoneAngles(
    _qChestWorld,
    _vShoulderR.x, _vShoulderR.y, _vShoulderR.z,
    pos[P_ELBOW_R * 3], pos[P_ELBOW_R * 3 + 1], pos[P_ELBOW_R * 3 + 2],
    pos[P_HAND_R * 3], pos[P_HAND_R * 3 + 1], pos[P_HAND_R * 3 + 2],
    false,
    0.14
  );
  state.armRX = aRX;
  state.armRY = aRY;
  state.armRZ = aRZ;
  state.forearmRX = faRX;
}
