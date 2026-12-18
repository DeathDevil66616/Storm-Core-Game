import * as THREE from 'three';

// Zero-allocation Bounded Freestyle Swimming Arm Articulation
export const FREESTYLE_ARM_KEYS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-2.96, -0.35, 0.16, -0.30],
  [-2.05, -0.52, 0.28, -0.66],
  [-1.30, -0.64, 0.34, -1.04],
  [-1.12, -0.54, 0.44, -1.28],
  [-2.35, -0.52, 0.50, -1.88],
  [-3.82, -0.42, 0.46, -2.18],
  [-3.95, -0.34, 0.36, -1.65],
  [-3.32, -0.32, 0.18, -0.34],
];

const _swimFreeEuler = new THREE.Euler(0, 0, 0, 'XZY');
export const _swimBaseEuler = new THREE.Euler(0, 0, 0, 'XYZ');
export const _swimBaseQuatL = new THREE.Quaternion();
export const _swimBaseQuatR = new THREE.Quaternion();
export const _swimFreeQuatL = new THREE.Quaternion();
export const _swimFreeQuatR = new THREE.Quaternion();

// Zero-allocation Analytical 2-Bone Arm IK & Scabbard Tracking Scratch Objects
const _ikToTarget = new THREE.Vector3();
const _ikDir = new THREE.Vector3();
const _ikPolePerp = new THREE.Vector3();
const _ikElbow = new THREE.Vector3();
const _ikUY = new THREE.Vector3();
const _ikUZ = new THREE.Vector3();
const _ikUX = new THREE.Vector3();
const _ikToHand = new THREE.Vector3();
const _ikMat = new THREE.Matrix4();
export const _ikScabbardEuler = new THREE.Euler(0, 0, 0, 'XYZ');
export const _ikScabbardQuat = new THREE.Quaternion();
export const _ikScabbardPos = new THREE.Vector3();
export const _ikHiltLocal = new THREE.Vector3();
export const _ikHiltTarget = new THREE.Vector3();
export const _ikScabbardHoldTarget = new THREE.Vector3();
export const _ikShoulderL = new THREE.Vector3();
export const _eyeWorldPosScratch = new THREE.Vector3();
export const _ikShoulderR = new THREE.Vector3();
export const _ikPoleL = new THREE.Vector3(0.86, 0.10, -0.50);
export const _ikPoleR = new THREE.Vector3(-0.96, 0.14, -0.24);
export const _ikEulerOut = new THREE.Euler(0, 0, 0, 'XYZ');

// Zero-allocation Pickaxe / Axe / Shovel Draw, Holster & 2-Handed IK Scratch Objects
export const _pkAxisX = new THREE.Vector3(1, 0, 0);
export const _pkArmQuatR = new THREE.Quaternion();
export const _pkForearmQuatR = new THREE.Quaternion();
export const _pkToolQuat = new THREE.Quaternion();
export const _pkHolsterQuat = new THREE.Quaternion();
export const _pkTiltQuat = new THREE.Quaternion();
export const _pkLocalToolQuat = new THREE.Quaternion();
export const _pkEuler = new THREE.Euler(0, 0, 0, 'XYZ');
export const _pkElbowPos = new THREE.Vector3();
export const _pkHandPos = new THREE.Vector3();
export const _pkLeftGripTarget = new THREE.Vector3();
export const _pkHolsterPos = new THREE.Vector3();
export const _pkGripOffset = new THREE.Vector3();

export const _axPoleR = new THREE.Vector3(-0.78, 0.68, -0.45);
export const _shPoleL = new THREE.Vector3(0.78, 0.68, -0.45);
export const _axChestQuat = new THREE.Quaternion();
export const _axHolsterPos = new THREE.Vector3();
export const _axHolsterQuat = new THREE.Quaternion();
export const _axFlipQuat = new THREE.Quaternion();
export const _axArmQuat = new THREE.Quaternion();
export const _axForearmQuat = new THREE.Quaternion();
export const _axToolQuat = new THREE.Quaternion();
export const _axLocalToolQuat = new THREE.Quaternion();
export const _axGripOffset = new THREE.Vector3();
export const _axElbowPos = new THREE.Vector3();
export const _axHandPos = new THREE.Vector3();
export const _axSecondGripTarget = new THREE.Vector3();
export const _axEuler = new THREE.Euler(0, 0, 0, 'XYZ');
export const _axAxisY = new THREE.Vector3(0, 1, 0);
export const _axAxisZ = new THREE.Vector3(0, 0, 1);

export const _legBodyQuat = new THREE.Quaternion();
export const _legInvBodyQuat = new THREE.Quaternion();
export const _legHipOffL = new THREE.Vector3();
export const _legHipOffR = new THREE.Vector3();
export const _legToFoot = new THREE.Vector3();
export const _legEuler = new THREE.Euler(0, 0, 0, 'XYZ');

// Zero-allocation Analytical 2-Bone Leg Foot-Lock IK Scratch Objects
export const _flBodyEuler = new THREE.Euler(0, 0, 0, 'XYZ');
export const _flBodyQuat = new THREE.Quaternion();
export const _flInvBodyQuat = new THREE.Quaternion();
export const _flLegEuler = new THREE.Euler(0, 0, 0, 'XYZ');
export const _flLegQuat = new THREE.Quaternion();
export const _flCalfQuat = new THREE.Quaternion();
export const _flKneeQuat = new THREE.Quaternion();
export const _flHipLocal = new THREE.Vector3();
export const _flAnkleLocal = new THREE.Vector3();
export const _flTmpVec = new THREE.Vector3();
export const _flToTarget = new THREE.Vector3();

// Zero-allocation Head Horizon-Leveling Scratch Objects
export const _headBodyEuler = new THREE.Euler(0, 0, 0, 'XYZ');
export const _headBodyQuat = new THREE.Quaternion();
export const _headBodyInvQuat = new THREE.Quaternion();
export const _headLocalEuler = new THREE.Euler(0, 0, 0, 'YXZ');
export const _headLocalQuat = new THREE.Quaternion();
export const _headWorldQuat = new THREE.Quaternion();
export const _headWorldEuler = new THREE.Euler(0, 0, 0, 'YXZ');

// Zero-allocation Archery IK, Quaternion Handoff & Dynamic 2-Segment Bowstring Scratch Objects
export const _bowPoleL = new THREE.Vector3(0.45, -0.35, 0.25);
export const _bowAimPoleL = new THREE.Vector3(0.55, -0.45, 0.40);
export const _bowAimPoleR = new THREE.Vector3(-0.84, -0.22, -0.49).normalize();
export const _bowClipPoleR = new THREE.Vector3(-0.35, -0.90, -0.26).normalize();
export const _bowMidCarryPoleR = new THREE.Vector3(-0.18, -0.86, -0.48).normalize();
export const _bowHandoffPoleR = new THREE.Vector3(-0.56, -0.62, -0.55).normalize();
export const _bowSideUpPoleR = new THREE.Vector3(-0.14, -0.96, 0.24).normalize();
export const _bowQuiverPoleR = new THREE.Vector3(-0.54, 0.22, 0.81).normalize();
export const _bowNockArcPoleR = new THREE.Vector3(-0.20, -0.78, 0.59).normalize();
export const _bowScratchPoleR = new THREE.Vector3();
export const _ikQuatOutL = new THREE.Quaternion();
export const _ikQuatOutR = new THREE.Quaternion();
export const _armBaseQuatL = new THREE.Quaternion();
export const _armBaseQuatR = new THREE.Quaternion();
export const _bowArmTargetQuatL = new THREE.Quaternion();
export const _bowArmTargetQuatR = new THREE.Quaternion();
export const _bowArmSyncEuler = new THREE.Euler(0, 0, 0, 'XYZ');
export const _bowChestQuat = new THREE.Quaternion();
export const _bowEuler = new THREE.Euler(0, 0, 0, 'XYZ');
export const _bowAimDir = new THREE.Vector3();
export const _bowArrowAimDir = new THREE.Vector3();
export const _bowArrowCurDir = new THREE.Vector3();
export const _bowHandTargetL = new THREE.Vector3();
export const _bowHandTargetR = new THREE.Vector3();
export const _bowWp0 = new THREE.Vector3();
export const _bowWp1 = new THREE.Vector3();
export const _bowWp2 = new THREE.Vector3();
export const _bowWp3 = new THREE.Vector3();
const _bowP0Ext = new THREE.Vector3();
const _bowP3Ext = new THREE.Vector3();
export const _bowQuiverMouth = new THREE.Vector3();
export const _bowQuiverApex = new THREE.Vector3();
export const _bowQuiverMountPos = new THREE.Vector3();
export const _bowQuiverMountQuat = new THREE.Quaternion();
export const _bowQuiverLocalQuat = new THREE.Quaternion().setFromEuler(
  new THREE.Euler(0.1, -0.06, 0.25, 'XYZ')
);
export const _bowMountedLocalQuat = new THREE.Quaternion().setFromEuler(
  new THREE.Euler(0.04, -Math.PI * 0.5, 0, 'XYZ')
);
export const _bowQuiverLocalDir = new THREE.Vector3(0, -1, 0)
  .applyQuaternion(_bowQuiverLocalQuat)
  .normalize();
export const _bowUpperTipLocal = new THREE.Vector3();
export const _bowLowerTipLocal = new THREE.Vector3();
export const _bowPullVertexLocal = new THREE.Vector3();
export const _bowMidPosLocal = new THREE.Vector3();
export const _bowSegDir = new THREE.Vector3();
export const _bowUpAxis = new THREE.Vector3(0, 1, 0);
export const _bowWorldUp = new THREE.Vector3(0, 1, 0);
const _bowBasisX = new THREE.Vector3();
const _bowBasisY = new THREE.Vector3();
const _bowBasisZ = new THREE.Vector3();
const _bowBasisMat = new THREE.Matrix4();
export const _bowStrQuat = new THREE.Quaternion();
export const _bowHandArmQuat = new THREE.Quaternion();
export const _bowHandForeQuat = new THREE.Quaternion();
export const _bowTargetBodyQuat = new THREE.Quaternion();
export const _bowTargetReadyQuat = new THREE.Quaternion();
export const _bowUnclipQ1 = new THREE.Quaternion();
export const _bowUnclipQ2 = new THREE.Quaternion();
export const _bowTangent = new THREE.Vector3();
export const _bowTangentQuat = new THREE.Quaternion();
export const _bowLocalQuatOut = new THREE.Quaternion();
export const _bowArrowTargetQuat = new THREE.Quaternion();
export const _bowArrowLocalQuatOut = new THREE.Quaternion();
const _bowArrowFlipMidDir = new THREE.Vector3();
const _bowArrowFlipUpDir = new THREE.Vector3();
const _bowArrowQuiverDir = new THREE.Vector3();
export const _bowArrowAimQuat = new THREE.Quaternion();
export const _bowArrowFlipUpQuat = new THREE.Quaternion();
export const _bowArrowFlipMidQuat = new THREE.Quaternion();
export const _bowArrowQuiverQuat = new THREE.Quaternion();
export const _bowArrowTmpQuat = new THREE.Quaternion();
const _bowQLerpA = new THREE.Quaternion();
const _bowQLerpB = new THREE.Quaternion();
const _bowQLerpC = new THREE.Quaternion();
const _bowQLerpAB = new THREE.Quaternion();
const _bowQLerpBC = new THREE.Quaternion();
const _bowQH0 = new THREE.Quaternion();
const _bowQH1 = new THREE.Quaternion();
const _bowQH2 = new THREE.Quaternion();
const _bowQH3 = new THREE.Quaternion();
export const _bowTmpQuat = new THREE.Quaternion();
const _bowCantQuat = new THREE.Quaternion();
export const _bowForeAxisX = new THREE.Vector3(1, 0, 0);
export const _bowShoulderOffsetTmp = new THREE.Vector3();
export const _bowReleaseAnchorOffset = new THREE.Vector3();

export function solveBowBodyQuaternion(
  aimDir: THREE.Vector3,
  cantRollRad: number,
  outQuat: THREE.Quaternion
): THREE.Quaternion {
  _bowBasisZ.copy(aimDir);
  if (_bowBasisZ.lengthSq() < 1e-6) {
    _bowBasisZ.set(0, 0, 1);
  } else {
    _bowBasisZ.normalize();
  }
  _bowBasisX.crossVectors(_bowWorldUp, _bowBasisZ);
  if (_bowBasisX.lengthSq() < 1e-5) {
    _bowBasisX.set(1, 0, 0);
  } else {
    _bowBasisX.normalize();
  }
  _bowBasisY.crossVectors(_bowBasisZ, _bowBasisX).normalize();
  _bowBasisMat.makeBasis(_bowBasisX, _bowBasisY, _bowBasisZ);
  outQuat.setFromRotationMatrix(_bowBasisMat);
  if (Math.abs(cantRollRad) > 1e-4) {
    _bowCantQuat.setFromAxisAngle(_bowBasisZ, cantRollRad);
    outQuat.premultiply(_bowCantQuat);
  }
  return outQuat;
}

export function solveForearmLocalQuatFromArmQuat(
  armQuat: THREE.Quaternion,
  forearmX: number,
  targetBodyQuat: THREE.Quaternion,
  outLocalQuat: THREE.Quaternion
): THREE.Quaternion {
  _bowHandForeQuat
    .copy(armQuat)
    .multiply(_bowTmpQuat.setFromAxisAngle(_bowForeAxisX, forearmX));
  outLocalQuat.copy(_bowHandForeQuat).invert().multiply(targetBodyQuat);
  return outLocalQuat;
}

export function ease5(v: number): number {
  const c = THREE.MathUtils.clamp(v, 0, 1);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

export function sampleCatmullRomVec3(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  p3: THREE.Vector3,
  u: number,
  out: THREE.Vector3
): THREE.Vector3 {
  const scaled = THREE.MathUtils.clamp(u, 0, 1) * 3;
  let a: THREE.Vector3;
  let b: THREE.Vector3;
  let c: THREE.Vector3;
  let d: THREE.Vector3;
  let s: number;
  if (scaled < 1) {
    _bowP0Ext.copy(p0).multiplyScalar(2).sub(p1);
    a = _bowP0Ext;
    b = p0;
    c = p1;
    d = p2;
    s = scaled;
  } else if (scaled < 2) {
    a = p0;
    b = p1;
    c = p2;
    d = p3;
    s = scaled - 1;
  } else {
    _bowP3Ext.copy(p3).multiplyScalar(2).sub(p2);
    a = p1;
    b = p2;
    c = p3;
    d = _bowP3Ext;
    s = scaled - 2;
  }
  const s2 = s * s;
  const s3 = s2 * s;
  return out.set(
    0.5 * (2 * b.x + (-a.x + c.x) * s + (2 * a.x - 5 * b.x + 4 * c.x - d.x) * s2 + (-a.x + 3 * b.x - 3 * c.x + d.x) * s3),
    0.5 * (2 * b.y + (-a.y + c.y) * s + (2 * a.y - 5 * b.y + 4 * c.y - d.y) * s2 + (-a.y + 3 * b.y - 3 * c.y + d.y) * s3),
    0.5 * (2 * b.z + (-a.z + c.z) * s + (2 * a.z - 5 * b.z + 4 * c.z - d.z) * s2 + (-a.z + 3 * b.z - 3 * c.z + d.z) * s3)
  );
}

export function slerpChain4Quat(
  q0: THREE.Quaternion,
  q1: THREE.Quaternion,
  q2: THREE.Quaternion,
  q3: THREE.Quaternion,
  u: number,
  out: THREE.Quaternion
): THREE.Quaternion {
  const c = THREE.MathUtils.clamp(u, 0, 1);
  _bowQH0.copy(q0);
  _bowQH1.copy(q1);
  if (_bowQH1.dot(_bowQH0) < 0) _bowQH1.set(-_bowQH1.x, -_bowQH1.y, -_bowQH1.z, -_bowQH1.w);
  _bowQH2.copy(q2);
  if (_bowQH2.dot(_bowQH1) < 0) _bowQH2.set(-_bowQH2.x, -_bowQH2.y, -_bowQH2.z, -_bowQH2.w);
  _bowQH3.copy(q3);
  if (_bowQH3.dot(_bowQH2) < 0) _bowQH3.set(-_bowQH3.x, -_bowQH3.y, -_bowQH3.z, -_bowQH3.w);

  _bowQLerpA.copy(_bowQH0).slerp(_bowQH1, c);
  _bowQLerpB.copy(_bowQH1).slerp(_bowQH2, c);
  _bowQLerpC.copy(_bowQH2).slerp(_bowQH3, c);
  _bowQLerpAB.copy(_bowQLerpA).slerp(_bowQLerpB, c);
  _bowQLerpBC.copy(_bowQLerpB).slerp(_bowQLerpC, c);
  return out.copy(_bowQLerpAB).slerp(_bowQLerpBC, c);
}

export function buildArrowFlipQuats(
  aimDir: THREE.Vector3,
  aimQuat: THREE.Quaternion,
  chestQuat: THREE.Quaternion
): void {
  _bowArrowQuiverDir.copy(_bowQuiverLocalDir).applyQuaternion(chestQuat).normalize();
  _bowArrowFlipMidDir.set(-0.88, -0.16, 0.45).applyQuaternion(chestQuat).normalize();
  _bowArrowFlipUpDir.set(-0.22, 0.48, 0.85).applyQuaternion(chestQuat).normalize();

  _bowArrowFlipUpQuat.setFromUnitVectors(aimDir, _bowArrowFlipUpDir).multiply(aimQuat);
  _bowArrowFlipMidQuat.setFromUnitVectors(_bowArrowFlipUpDir, _bowArrowFlipMidDir).multiply(_bowArrowFlipUpQuat);
  _bowArrowQuiverQuat.setFromUnitVectors(_bowArrowFlipMidDir, _bowArrowQuiverDir).multiply(_bowArrowFlipMidQuat);
}

export function unwrapAngleNear(angle: number, reference: number): number {
  let a = angle;
  while (a - reference > Math.PI) a -= Math.PI * 2;
  while (a - reference < -Math.PI) a += Math.PI * 2;
  return a;
}

export function pickNearestArmEuler(
  rawX: number,
  rawY: number,
  rawZ: number,
  refX: number,
  refY: number,
  refZ: number,
  outEuler: THREE.Euler
): THREE.Euler {
  const ax = unwrapAngleNear(rawX, refX);
  const ay = unwrapAngleNear(rawY, refY);
  const az = unwrapAngleNear(rawZ, refZ);
  const dxA = ax - refX;
  const dyA = ay - refY;
  const dzA = az - refZ;
  const distA = dxA * dxA + dyA * dyA + dzA * dzA;

  const bx = unwrapAngleNear(rawX + Math.PI, refX);
  const by = unwrapAngleNear(Math.PI - rawY, refY);
  const bz = unwrapAngleNear(rawZ + Math.PI, refZ);
  const dxB = bx - refX;
  const dyB = by - refY;
  const dzB = bz - refZ;
  const distB = dxB * dxB + dyB * dyB + dzB * dzB;

  if (distB < distA) {
    outEuler.set(bx, by, bz, 'XYZ');
  } else {
    outEuler.set(ax, ay, az, 'XYZ');
  }
  return outEuler;
}

export function solveTwoBoneArmIK(
  shoulderPos: THREE.Vector3,
  targetHandPos: THREE.Vector3,
  poleDir: THREE.Vector3,
  L1: number,
  L2: number,
  outArmEuler: THREE.Euler
): number {
  _ikToTarget.subVectors(targetHandPos, shoulderPos);
  const rawDist = _ikToTarget.length();
  if (rawDist < 1e-4) {
    outArmEuler.set(0, 0, 0);
    return -0.5;
  }
  const maxReach = L1 + L2 - 0.004;
  const minReach = Math.abs(L1 - L2) + 0.02;
  const d = THREE.MathUtils.clamp(rawDist, minReach, maxReach);
  _ikDir.copy(_ikToTarget).divideScalar(rawDist);

  const cosAlpha = THREE.MathUtils.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
  const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));
  const cosElbow = THREE.MathUtils.clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1);
  const forearmFlexX = -(Math.PI - Math.acos(cosElbow));

  _ikPolePerp.copy(poleDir).addScaledVector(_ikDir, -poleDir.dot(_ikDir));
  if (_ikPolePerp.lengthSq() < 1e-6) {
    _ikPolePerp.set(0, 0, -1).addScaledVector(_ikDir, _ikDir.z);
  }
  _ikPolePerp.normalize();

  _ikElbow
    .copy(shoulderPos)
    .addScaledVector(_ikDir, L1 * cosAlpha)
    .addScaledVector(_ikPolePerp, L1 * sinAlpha);

  _ikUY.subVectors(shoulderPos, _ikElbow).normalize();
  _ikToHand.copy(shoulderPos).addScaledVector(_ikDir, d).sub(_ikElbow);
  _ikUZ.copy(_ikToHand).addScaledVector(_ikUY, -_ikToHand.dot(_ikUY));
  if (_ikUZ.lengthSq() < 1e-6) {
    _ikUZ.copy(_ikPolePerp).negate();
  } else {
    _ikUZ.normalize();
  }
  _ikUX.crossVectors(_ikUY, _ikUZ).normalize();
  _ikUZ.crossVectors(_ikUX, _ikUY).normalize();

  _ikMat.makeBasis(_ikUX, _ikUY, _ikUZ);
  outArmEuler.setFromRotationMatrix(_ikMat, 'XYZ');
  return forearmFlexX;
}

export function solveFreestyleArmIK(
  phase01: number,
  isLeft: boolean,
  outQuat: THREE.Quaternion
): number {
  const n = FREESTYLE_ARM_KEYS.length;
  const s = ((((phase01 % 1) + 1) % 1) * n);
  const i = Math.floor(s);
  const t = s - i;
  const k0 = FREESTYLE_ARM_KEYS[(i - 1 + n) % n];
  const k1 = FREESTYLE_ARM_KEYS[i % n];
  const k2 = FREESTYLE_ARM_KEYS[(i + 1) % n];
  const k3 = FREESTYLE_ARM_KEYS[(i + 2) % n];
  const t2 = t * t;
  const t3 = t2 * t;

  const ax = 0.5 * (2 * k1[0] + (-k0[0] + k2[0]) * t + (2 * k0[0] - 5 * k1[0] + 4 * k2[0] - k3[0]) * t2 + (-k0[0] + 3 * k1[0] - 3 * k2[0] + k3[0]) * t3);
  const ay = 0.5 * (2 * k1[1] + (-k0[1] + k2[1]) * t + (2 * k0[1] - 5 * k1[1] + 4 * k2[1] - k3[1]) * t2 + (-k0[1] + 3 * k1[1] - 3 * k2[1] + k3[1]) * t3);
  const az = 0.5 * (2 * k1[2] + (-k0[2] + k2[2]) * t + (2 * k0[2] - 5 * k1[2] + 4 * k2[2] - k3[2]) * t2 + (-k0[2] + 3 * k1[2] - 3 * k2[2] + k3[2]) * t3);
  const fx = 0.5 * (2 * k1[3] + (-k0[3] + k2[3]) * t + (2 * k0[3] - 5 * k1[3] + 4 * k2[3] - k3[3]) * t2 + (-k0[3] + 3 * k1[3] - 3 * k2[3] + k3[3]) * t3);

  const mirror = isLeft ? 1 : -1;
  _swimFreeEuler.set(ax, ay * mirror, az * mirror, 'XZY');
  outQuat.setFromEuler(_swimFreeEuler);
  return fx;
}
