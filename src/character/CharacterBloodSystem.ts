import * as THREE from 'three';

/**
 * 6 Anatomical Blood Stain Zones:
 * 0 = Torso & Pelvis (Chest, Back, Abdomen, Skirt/Shirt/Coat/Chestplate)
 * 1 = Head & Face (Face plane, Head skin, Ears, Helmet)
 * 2 = Left Arm (Shoulder, Sleeve, Forearm, Bracer)
 * 3 = Right Arm (Shoulder, Sleeve, Forearm, Bracer)
 * 4 = Left Leg (Thigh, Calf, Greave, Boot)
 * 5 = Right Leg (Thigh, Calf, Greave, Boot)
 */
export type BloodZoneId = 0 | 1 | 2 | 3 | 4 | 5;

export const MAX_BLOOD_ZONES = 6;
export const MAX_SPOTS_PER_ZONE = 6;

export interface BloodHitEvent {
  zone: BloodZoneId;
  /** Position in that zone root's unscaled local space */
  lx: number;
  ly: number;
  lz: number;
  radius: number;
  intensity: number;
  isThrustThrough?: boolean;
  seed?: number;
}

export interface ZoneBloodUniforms {
  uBloodSpots: { value: THREE.Vector4[] };
  uBloodParams: { value: THREE.Vector4[] };
}

export interface CharacterZoneRefs {
  torsoRoot: THREE.Object3D | null;
  headRoot: THREE.Object3D | null;
  leftArmRoot: THREE.Object3D | null;
  rightArmRoot: THREE.Object3D | null;
  leftLegRoot: THREE.Object3D | null;
  rightLegRoot: THREE.Object3D | null;
}

export interface CharacterBloodPatchHandle {
  dispose: () => void;
}

/**
 * Per-character blood stain controller.
 * Stores wound rings per anatomical zone and slowly advances soak/drip progress (0 -> 1 over ~3.8s).
 */
export class CharacterBloodController {
  public readonly zoneUniforms: ZoneBloodUniforms[];
  private readonly cursors: Uint8Array;
  private hasActiveGrowth = false;

  constructor() {
    this.zoneUniforms = [];
    this.cursors = new Uint8Array(MAX_BLOOD_ZONES);
    for (let z = 0; z < MAX_BLOOD_ZONES; z++) {
      const spots: THREE.Vector4[] = [];
      const params: THREE.Vector4[] = [];
      for (let i = 0; i < MAX_SPOTS_PER_ZONE; i++) {
        spots.push(new THREE.Vector4(0, 0, 0, 0));
        params.push(new THREE.Vector4(0, 0, 0, 0));
      }
      this.zoneUniforms.push({
        uBloodSpots: { value: spots },
        uBloodParams: { value: params },
      });
    }
  }

  public addBloodHit(event: BloodHitEvent): void {
    const z = Math.max(0, Math.min(MAX_BLOOD_ZONES - 1, event.zone | 0));
    const idx = this.cursors[z] % MAX_SPOTS_PER_ZONE;
    this.cursors[z] = (idx + 1) % MAX_SPOTS_PER_ZONE;

    const u = this.zoneUniforms[z];
    u.uBloodSpots.value[idx].set(event.lx, event.ly, event.lz, Math.max(0.05, event.radius));
    // Starts at 0.05 (fresh thin blade cut) and slowly blooms & drips to 1.0 over ~3.8 seconds
    u.uBloodParams.value[idx].set(
      0.05,
      THREE.MathUtils.clamp(event.intensity, 0.35, 1.45),
      event.seed ?? Math.random() * 97.31,
      event.isThrustThrough ? 1.0 : 0.0
    );
    this.hasActiveGrowth = true;
  }

  public step(delta: number): void {
    if (!this.hasActiveGrowth || delta <= 0) return;
    const dt = Math.min(delta, 0.05);
    let anyGrowing = false;

    for (let z = 0; z < MAX_BLOOD_ZONES; z++) {
      const params = this.zoneUniforms[z].uBloodParams.value;
      for (let i = 0; i < MAX_SPOTS_PER_ZONE; i++) {
        const p = params[i];
        if (p.y <= 0.001) continue;
        if (p.x < 1.0) {
          const prog = p.x;
          // Initial incision absorbs fairly steadily, then continues soaking & dripping slowly
          const rate = prog < 0.42 ? 0.34 : 0.21;
          p.x = Math.min(1.0, prog + dt * rate);
          if (p.x < 1.0) anyGrowing = true;
        }
      }
    }
    this.hasActiveGrowth = anyGrowing;
  }

  public reset(): void {
    this.cursors.fill(0);
    this.hasActiveGrowth = false;
    for (let z = 0; z < MAX_BLOOD_ZONES; z++) {
      const u = this.zoneUniforms[z];
      for (let i = 0; i < MAX_SPOTS_PER_ZONE; i++) {
        u.uBloodSpots.value[i].set(0, 0, 0, 0);
        u.uBloodParams.value[i].set(0, 0, 0, 0);
      }
    }
  }
}

/**
 * Computes anatomical zone + local impact point from a world hit coordinate on a character.
 */
export function computeAnatomicalBloodHit(params: {
  victimX: number;
  victimY: number;
  victimZ: number;
  victimYaw: number;
  charScale?: number;
  hitX?: number;
  hitY?: number;
  hitZ?: number;
  attackerX: number;
  attackerZ: number;
  isFinisherImpale?: boolean;
  isCounterAttack?: boolean;
}): BloodHitEvent {
  const scale = Math.max(0.5, params.charScale ?? 1.0);
  const cosY = Math.cos(params.victimYaw);
  const sinY = Math.sin(params.victimYaw);

  // Direction from victim to attacker in victim's local XZ frame (+Z is victim's front!)
  const toAtkWX = params.attackerX - params.victimX;
  const toAtkWZ = params.attackerZ - params.victimZ;
  const toAtkLen = Math.hypot(toAtkWX, toAtkWZ) || 1;
  const atkDirX = toAtkWX / toAtkLen;
  const atkDirZ = toAtkWZ / toAtkLen;
  const atkLocX = atkDirX * cosY - atkDirZ * sinY;
  const atkLocZ = atkDirX * sinY + atkDirZ * cosY;

  if (params.isFinisherImpale) {
    // Deep sword impale dead-center upper/mid chest piercing straight through to back
    return {
      zone: 0,
      lx: 0.015,
      ly: 0.08,
      lz: atkLocZ >= -0.1 ? 0.132 : -0.132,
      radius: 0.23,
      intensity: 1.25,
      isThrustThrough: true,
    };
  }

  let locX = atkLocX * 0.14;
  let locZ = atkLocZ >= 0 ? 0.13 : -0.13;
  let relY = 1.15;

  if (
    params.hitX !== undefined &&
    params.hitY !== undefined &&
    params.hitZ !== undefined
  ) {
    const dx = (params.hitX - params.victimX) / scale;
    const dz = (params.hitZ - params.victimZ) / scale;
    relY = (params.hitY - params.victimY) / scale;
    locX = dx * cosY - dz * sinY;
    locZ = dx * sinY + dz * cosY;
    // Clamp Z onto surface face along attack side if ray passed near edge
    if (Math.abs(locZ) < 0.05) {
      locZ = atkLocZ >= 0 ? 0.13 : -0.13;
    }
  } else {
    // Fallback weighted random along chest / torso facing attacker
    relY = 0.88 + Math.random() * 0.56;
    locX = THREE.MathUtils.clamp(atkLocX * 0.22 + (Math.random() - 0.5) * 0.18, -0.28, 0.28);
    locZ = atkLocZ >= 0 ? 0.135 : -0.135;
  }

  const baseRadius = params.isCounterAttack ? 0.19 : 0.155;
  const baseIntensity = params.isCounterAttack ? 1.12 : 0.96;

  // 1. Head / Neck / Face (y >= 1.46)
  if (relY >= 1.46) {
    return {
      zone: 1,
      lx: THREE.MathUtils.clamp(locX, -0.22, 0.22),
      ly: THREE.MathUtils.clamp(relY - 1.72, -0.21, 0.18),
      lz: THREE.MathUtils.clamp(locZ, -0.24, 0.245),
      radius: baseRadius * 0.84,
      intensity: baseIntensity * 0.88,
    };
  }

  // 2. Left or Right Arm if strike grazed outer shoulder/arm silhouette (|locX| >= 0.245 & torso height)
  if (relY >= 0.82 && Math.abs(locX) >= 0.245) {
    const isLeftArm = locX > 0;
    return {
      zone: isLeftArm ? 2 : 3,
      lx: THREE.MathUtils.clamp(isLeftArm ? locX - 0.338 : locX + 0.338, -0.11, 0.11),
      ly: THREE.MathUtils.clamp(relY - 1.47, -0.62, -0.05),
      lz: THREE.MathUtils.clamp(locZ, -0.12, 0.12),
      radius: baseRadius * 0.92,
      intensity: baseIntensity,
    };
  }

  // 3. Left or Right Leg (relY < 0.78)
  if (relY < 0.78) {
    const isLeftLeg = locX >= 0;
    return {
      zone: isLeftLeg ? 4 : 5,
      lx: THREE.MathUtils.clamp(isLeftLeg ? locX - 0.125 : locX + 0.125, -0.11, 0.11),
      ly: THREE.MathUtils.clamp(relY - 0.75, -0.64, -0.06),
      lz: THREE.MathUtils.clamp(locZ, -0.12, 0.12),
      radius: baseRadius,
      intensity: baseIntensity,
    };
  }

  // 4. Torso / Chest / Abdomen / Back (bodyGroupRef is at y = 1.125)
  return {
    zone: 0,
    lx: THREE.MathUtils.clamp(locX, -0.24, 0.24),
    ly: THREE.MathUtils.clamp(relY - 1.125, -0.34, 0.35),
    lz: THREE.MathUtils.clamp(locZ, -0.145, 0.145),
    radius: baseRadius,
    intensity: baseIntensity,
  };
}

const BLOOD_PATCH_VERT_COMMON = `
#include <common>
uniform mat4 uLimbFromMesh;
varying vec3 vBloodLimbPos;
`;

const BLOOD_PATCH_VERT_PROJ = `
#include <project_vertex>
vBloodLimbPos = (uLimbFromMesh * vec4(position, 1.0)).xyz;
`;

const BLOOD_PATCH_FRAG_COMMON = `
#include <common>
uniform vec4 uBloodSpots[${MAX_SPOTS_PER_ZONE}];
uniform vec4 uBloodParams[${MAX_SPOTS_PER_ZONE}];
varying vec3 vBloodLimbPos;

float bloodHash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float bloodNoise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n00 = bloodHash21(i.xy + i.z * 17.13);
  float n10 = bloodHash21(i.xy + vec2(1.0, 0.0) + i.z * 17.13);
  float n01 = bloodHash21(i.xy + vec2(0.0, 1.0) + i.z * 17.13);
  float n11 = bloodHash21(i.xy + vec2(1.0, 1.0) + i.z * 17.13);
  float nx0 = mix(n00, n10, f.x);
  float nx1 = mix(n01, n11, f.x);
  float nz0 = mix(nx0, nx1, f.y);

  float m00 = bloodHash21(i.xy + (i.z + 1.0) * 17.13);
  float m10 = bloodHash21(i.xy + vec2(1.0, 0.0) + (i.z + 1.0) * 17.13);
  float m01 = bloodHash21(i.xy + vec2(0.0, 1.0) + (i.z + 1.0) * 17.13);
  float m11 = bloodHash21(i.xy + vec2(1.0, 1.0) + (i.z + 1.0) * 17.13);
  float mx0 = mix(m00, m10, f.x);
  float mx1 = mix(m01, m11, f.x);
  float nz1 = mix(mx0, mx1, f.y);
  return mix(nz0, nz1, f.z);
}
`;

const BLOOD_PATCH_FRAG_COLOR = `
#include <color_fragment>
float scBloodMask = 0.0;
float scBloodCore = 0.0;
float scBloodWet = 0.0;
for (int i = 0; i < ${MAX_SPOTS_PER_ZONE}; i++) {
  vec4 spot = uBloodSpots[i];
  vec4 prm = uBloodParams[i];
  float prog = prm.x;
  float inten = prm.y;
  if (inten > 0.001 && spot.w > 0.001 && prog > 0.001) {
    float seed = prm.z;
    float throughFlag = prm.w;
    vec3 rel = vBloodLimbPos - spot.xyz;
    // Thrust-through finisher pierces straight through chest front & exit back along Z
    if (throughFlag > 0.5) {
      rel.z *= 0.22;
    }
    // Anisotropic organic fabric & skin soak + slow gravity downward bleed (-Y)
    float soakGrow = mix(0.22, 1.0, smoothstep(0.0, 1.0, prog));
    float radNow = spot.w * soakGrow;
    float n1 = bloodNoise3D(vBloodLimbPos * 26.0 + vec3(seed, seed * 0.7, seed * 1.3));
    float n2 = bloodNoise3D(vBloodLimbPos * 62.0 + vec3(seed * 1.9, 3.1, seed * 0.4));
    float organic = (n1 - 0.5) * 0.48 + (n2 - 0.5) * 0.22;

    float dMain = length(rel * vec3(1.05, 0.92, 0.95));
    float edgeMain = 1.0 - smoothstep(radNow * 0.46, radNow * 1.15, dMain + organic * radNow);

    // Secondary gravity blood trickle stretching slowly downward (-Y) as progress rises
    float dripProg = smoothstep(0.20, 1.0, prog);
    vec3 dripRel = rel;
    float dripLen = spot.w * 2.15 * dripProg * (0.65 + 0.5 * bloodHash21(vec2(seed, 9.2)));
    float dripDown = clamp(-dripRel.y, 0.0, max(0.001, dripLen));
    vec3 dripClosest = vec3(dripRel.x + sin(dripDown * 28.0 + seed) * 0.012, rel.y + dripDown, dripRel.z);
    float dripWidth = spot.w * mix(0.32, 0.14, dripDown / max(0.01, dripLen));
    float dDrip = length(vec3(dripClosest.x, max(0.0, rel.y), dripClosest.z));
    float dripValid = step(0.0, -rel.y) * step(-rel.y, dripLen);
    float edgeDrip = (1.0 - smoothstep(dripWidth * 0.42, dripWidth, dDrip + (n2 - 0.5) * dripWidth * 0.55)) * dripValid * dripProg;

    float stain = clamp(max(edgeMain, edgeDrip) * inten * (0.72 + 0.28 * prog), 0.0, 1.0);
    float core = clamp((1.0 - smoothstep(radNow * 0.18, radNow * 0.58, dMain + organic * radNow * 0.4)) * inten, 0.0, 1.0);
    scBloodMask = max(scBloodMask, stain);
    scBloodCore = max(scBloodCore, core);
    scBloodWet = max(scBloodWet, stain * (1.0 - prog * 0.32));
  }
}
if (scBloodMask > 0.005) {
  // Deep crimson arterial core -> dark coagulating claret edge (linear space)
  vec3 freshCrimson = vec3(0.29, 0.008, 0.008);
  vec3 soakedClaret = vec3(0.075, 0.002, 0.003);
  vec3 bloodCol = mix(soakedClaret, freshCrimson, clamp(scBloodCore * 1.15, 0.0, 1.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, bloodCol, clamp(scBloodMask * 0.94, 0.0, 0.96));
}
`;

const BLOOD_PATCH_FRAG_ROUGH = `
#include <roughnessmap_fragment>
if (scBloodWet > 0.01) {
  roughnessFactor = mix(roughnessFactor, 0.16, clamp(scBloodWet * 0.85, 0.0, 0.85));
}
`;

const _matAcc = new THREE.Matrix4();
const _matStep = new THREE.Matrix4();
const _matZoneInv = new THREE.Matrix4();
const _matWorldCopy = new THREE.Matrix4();
const _quatStep = new THREE.Quaternion();
const _posStep = new THREE.Vector3();
const _scaleStep = new THREE.Vector3();
const _identQuat = new THREE.Quaternion();
const _unitScale = new THREE.Vector3(1, 1, 1);

function isDescendantOf(obj: THREE.Object3D, ancestor: THREE.Object3D | null): boolean {
  if (!ancestor) return false;
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (cur === ancestor) return true;
    cur = cur.parent;
  }
  return false;
}

function shouldExcludeBloodMesh(mesh: THREE.Mesh, excludeSet: Set<THREE.Object3D>): boolean {
  let cur: THREE.Object3D | null = mesh;
  while (cur) {
    if (excludeSet.has(cur)) return true;
    if (cur.name === 'character-hair-group' || cur.name === 'equipped-round-shield-left-arm') {
      return true;
    }
    cur = cur.parent;
  }
  return false;
}

function resolveZoneAndBindMatrix(
  mesh: THREE.Mesh,
  zoneRoots: [
    THREE.Object3D | null,
    THREE.Object3D | null,
    THREE.Object3D | null,
    THREE.Object3D | null,
    THREE.Object3D | null,
    THREE.Object3D | null,
  ],
  dynamicJointObjects: Set<THREE.Object3D>,
  outMatrix: THREE.Matrix4
): BloodZoneId | null {
  // Identify closest anatomical zone root from child up to root
  let zoneRoot: THREE.Object3D | null = null;
  let zoneId: BloodZoneId | null = null;

  // Check limbs and head first (more specific than bodyGroupRef torso root)
  for (let z = 1 as BloodZoneId; z <= 5; z = (z + 1) as BloodZoneId) {
    const candidate = zoneRoots[z];
    if (candidate && isDescendantOf(mesh, candidate)) {
      zoneRoot = candidate;
      zoneId = z;
      break;
    }
  }
  if (!zoneRoot && zoneRoots[0] && isDescendantOf(mesh, zoneRoots[0])) {
    zoneRoot = zoneRoots[0];
    zoneId = 0;
  }
  if (!zoneRoot || zoneId === null) return null;

  // Accumulate clean rest-pose matrix from mesh up to zoneRoot,
  // stripping dynamic joint rotations/breathing scales so stains always land symmetrically on rest body coords.
  _matAcc.identity();
  let cur: THREE.Object3D | null = mesh;
  while (cur && cur !== zoneRoot) {
    if (dynamicJointObjects.has(cur)) {
      _posStep.copy(cur.position);
      _matStep.compose(_posStep, _identQuat, _unitScale);
    } else {
      _posStep.copy(cur.position);
      _quatStep.copy(cur.quaternion);
      _scaleStep.copy(cur.scale);
      _matStep.compose(_posStep, _quatStep, _scaleStep);
    }
    _matAcc.premultiply(_matStep);
    cur = cur.parent;
  }
  outMatrix.copy(_matAcc);
  return zoneId;
}

function createBloodPatchedCloneMaterial(
  srcMat: THREE.Material,
  zoneUniform: ZoneBloodUniforms,
  limbMatrix: THREE.Matrix4
): THREE.Material {
  const cloned = srcMat.clone();
  const matrixUniform = limbMatrix.clone();
  const prevCompile = srcMat.onBeforeCompile;
  const prevCacheKey = srcMat.customProgramCacheKey?.() ?? '';

  cloned.customProgramCacheKey = () =>
    prevCacheKey ? `${prevCacheKey}|sc-char-blood-v1` : 'sc-char-blood-v1';

  cloned.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) {
      prevCompile.call(cloned, shader, renderer);
    }
    shader.uniforms.uLimbFromMesh = { value: matrixUniform };
    shader.uniforms.uBloodSpots = zoneUniform.uBloodSpots;
    shader.uniforms.uBloodParams = zoneUniform.uBloodParams;

    if (!shader.vertexShader.includes('vBloodLimbPos')) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', BLOOD_PATCH_VERT_COMMON)
        .replace('#include <project_vertex>', BLOOD_PATCH_VERT_PROJ);
    }
    if (!shader.fragmentShader.includes('uBloodSpots')) {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', BLOOD_PATCH_FRAG_COMMON)
        .replace('#include <color_fragment>', BLOOD_PATCH_FRAG_COLOR)
        .replace('#include <roughnessmap_fragment>', BLOOD_PATCH_FRAG_ROUGH);
    }
  };
  cloned.userData.__scBloodCloned = true;
  cloned.userData.__scLimbMatrix = matrixUniform;
  cloned.needsUpdate = true;
  return cloned;
}

/**
 * Clones materials per-character on meshes within bodyScaleGroup and attaches
 * the shared-program progressive blood stain shader without mutating cached textures or materials.
 */
export function patchCharacterBloodMaterials(
  rootGroup: THREE.Object3D,
  zones: CharacterZoneRefs,
  dynamicJointObjects: THREE.Object3D[],
  excludeObjects: THREE.Object3D[],
  controller: CharacterBloodController
): CharacterBloodPatchHandle {
  const excludeSet = new Set<THREE.Object3D>(excludeObjects.filter(Boolean));
  const dynamicSet = new Set<THREE.Object3D>(dynamicJointObjects.filter(Boolean));
  const zoneRoots: [
    THREE.Object3D | null,
    THREE.Object3D | null,
    THREE.Object3D | null,
    THREE.Object3D | null,
    THREE.Object3D | null,
    THREE.Object3D | null,
  ] = [
    zones.torsoRoot,
    zones.headRoot,
    zones.leftArmRoot,
    zones.rightArmRoot,
    zones.leftLegRoot,
    zones.rightLegRoot,
  ];

  // Keep _matZoneInv / _matWorldCopy referenced cleanly (no unused warnings)
  void _matZoneInv;
  void _matWorldCopy;

  const createdClones: THREE.Material[] = [];
  const restoredEntries: Array<{ mesh: THREE.Mesh; origMaterial: THREE.Material | THREE.Material[] }> = [];

  rootGroup.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    if (shouldExcludeBloodMesh(mesh, excludeSet)) return;

    const bindMat = new THREE.Matrix4();
    const zoneId = resolveZoneAndBindMatrix(mesh, zoneRoots, dynamicSet, bindMat);
    if (zoneId === null) return;

    const zoneUniform = controller.zoneUniforms[zoneId];
    const origOrCur = mesh.material;

    if (Array.isArray(origOrCur)) {
      const nextArr: THREE.Material[] = [];
      let changed = false;
      for (let i = 0; i < origOrCur.length; i++) {
        const m = origOrCur[i];
        if (!m || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
          nextArr.push(m);
          continue;
        }
        if (m.userData?.__scBloodCloned) {
          const matU = m.userData.__scLimbMatrix as THREE.Matrix4 | undefined;
          if (matU) matU.copy(bindMat);
          nextArr.push(m);
        } else {
          const cloned = createBloodPatchedCloneMaterial(m, zoneUniform, bindMat);
          createdClones.push(cloned);
          nextArr.push(cloned);
          changed = true;
        }
      }
      if (changed) {
        restoredEntries.push({ mesh, origMaterial: origOrCur });
        mesh.userData.__scBloodOwnedArr = nextArr;
        mesh.material = nextArr;
      }
    } else if (origOrCur && (origOrCur as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
      if (origOrCur.userData?.__scBloodCloned) {
        const matU = origOrCur.userData.__scLimbMatrix as THREE.Matrix4 | undefined;
        if (matU) matU.copy(bindMat);
      } else {
        restoredEntries.push({ mesh, origMaterial: origOrCur });
        const cloned = createBloodPatchedCloneMaterial(origOrCur, zoneUniform, bindMat);
        createdClones.push(cloned);
        mesh.userData.__scBloodOwned = cloned;
        mesh.material = cloned;
      }
    }
  });

  return {
    dispose: () => {
      for (let i = 0; i < restoredEntries.length; i++) {
        const entry = restoredEntries[i];
        entry.mesh.material = entry.origMaterial;
      }
      for (let i = 0; i < createdClones.length; i++) {
        createdClones[i].dispose();
      }
    },
  };
}
