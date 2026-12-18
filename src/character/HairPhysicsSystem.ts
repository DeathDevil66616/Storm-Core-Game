import * as THREE from 'three';
import {
  WEATHER_WIND_DIR_X,
  WEATHER_WIND_DIR_Z,
  WeatherSystem,
} from '../world/WeatherSystem';

export interface HairPhysicsUniforms {
  id: number;
  uHeadMatrix: { value: THREE.Matrix4 };
  uHeadInvMatrix: { value: THREE.Matrix4 };
  uHairBend: { value: THREE.Vector3 };
  uHairWind: { value: THREE.Vector3 };
  /** x: wavePhase, y: flutterAmp, z: fallFlare, w: enabled (1.0 when active) */
  uHairParams: { value: THREE.Vector4 };
}

let nextHairUniformScopeId = 1;

export function createHairPhysicsUniforms(): HairPhysicsUniforms {
  return {
    id: nextHairUniformScopeId++,
    uHeadMatrix: { value: new THREE.Matrix4() },
    uHeadInvMatrix: { value: new THREE.Matrix4() },
    uHairBend: { value: new THREE.Vector3(0, 0, 0) },
    uHairWind: { value: new THREE.Vector3(0, 0, 0) },
    uHairParams: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
}

/**
 * Fallback GPU uniforms when hair meshes render outside an explicit solver context.
 */
export const HAIR_PHYSICS_UNIFORMS: HairPhysicsUniforms = createHairPhysicsUniforms();

const HAIR_PHYSICS_SHADER_VERSION = 'hair_phys_v3';

const HAIR_VERTEX_PARS = /* glsl */ `
uniform mat4 uHeadMatrix;
uniform mat4 uHeadInvMatrix;
uniform vec3 uHairBend;
uniform vec3 uHairWind;
uniform vec4 uHairParams;
`;

const HAIR_BEGIN_VERTEX_PATCH = /* glsl */ `
#include <begin_vertex>
vec4 hairDeformedWorld = modelMatrix * vec4(transformed, 1.0);
if (uHairParams.w > 0.5) {
  vec3 hp0 = (uHeadInvMatrix * hairDeformedWorld).xyz;

  // Anchored scalp shell (crown, sides, and upper nape move rigidly with the head so block faces never split apart)
  vec3 coreMin = vec3(-0.292, -0.195, -0.292);
  vec3 coreMax = vec3( 0.292,  0.312,  0.286);
  vec3 coreClamped = clamp(hp0, coreMin, coreMax);
  float outDist = length(hp0 - coreClamped);

  // Subtle flexibility at lower forehead fringe tips while hairline roots stay locked
  float isBangTip = smoothstep(0.24, 0.28, hp0.z)
                  * smoothstep(0.21, 0.08, hp0.y)
                  * (1.0 - smoothstep(0.20, 0.28, abs(hp0.x)));
  float bangArc = isBangTip * 0.065;

  float effDist = max(outDist, bangArc);
  float normDist = clamp((effDist - 0.026) / 0.44, 0.0, 1.0);
  float flex = pow(normDist, 1.55);

  if (flex > 0.001) {
    // Symmetric root-to-tip traveling wave (no asymmetrical XZ twist or tangential corkscrew vortex)
    float phase = uHairParams.x;
    float wave1 = sin(phase - normDist * 2.8 + abs(hp0.x) * 0.45);
    float wave2 = cos(phase * 1.25 - normDist * 4.1 + abs(hp0.x) * 0.35);

    // Primary spring-damper inertia + coherent environmental wind gusts
    vec3 disp = uHairBend * flex;
    disp += uHairWind * (flex * (0.85 + 0.14 * wave1));

    // Radial outward direction in XZ plane (strictly outward/backward, zero tangential twist)
    vec2 xzSafe = length(hp0.xz) > 0.001 ? hp0.xz : vec2(0.0, -1.0);
    vec2 radialXZ = normalize(xzSafe);
    vec3 radialOut = vec3(radialXZ.x, 0.0, radialXZ.y);

    // Subtle tip flutter outward & trailing backward
    float flutter = uHairParams.y * flex * (0.65 * wave1 + 0.35 * wave2);
    disp += radialOut * (flutter * 0.55);
    disp.z -= abs(flutter) * 0.35;

    // Free-fall upward float and gentle outward flare
    disp += radialOut * (uHairParams.z * flex * 0.10);
    disp.y += uHairParams.z * flex * 0.12;

    // Pendulum arc-length preservation: horizontal swing lifts tips gently instead of stretching
    float horizSq = disp.x * disp.x + disp.z * disp.z;
    float pendLen = max(0.32, effDist);
    float arcLift = min(pendLen * 0.22, horizSq / (2.0 * pendLen));
    disp.y += arcLift * 0.60;

    vec3 hp1 = hp0 + disp;

    // Smooth continuous collision bounds around skull shell (no discontinuous 45-deg crease)
    float backCascadeMask = smoothstep(-0.10, -0.24, hp0.z)
                          * smoothstep(-0.16, -0.26, hp1.y)
                          * (1.0 - smoothstep(0.24, 0.34, abs(hp1.x)));
    hp1.z = mix(hp1.z, min(hp1.z, -0.256), backCascadeMask);

    float sideCascadeMask = smoothstep(0.18, 0.26, abs(hp0.x))
                          * smoothstep(-0.17, -0.27, hp1.y)
                          * (1.0 - smoothstep(0.16, 0.24, abs(hp1.z)));
    float sx = hp0.x >= 0.0 ? 1.0 : -1.0;
    hp1.x = mix(hp1.x, sx * max(abs(hp1.x), 0.256), sideCascadeMask);

    float frontBangMask = smoothstep(0.20, 0.26, hp0.z) * smoothstep(-0.18, 0.10, hp1.y);
    hp1.z = mix(hp1.z, max(hp1.z, 0.256), frontBangMask);

    float inSkullY = smoothstep(-0.26, -0.21, hp1.y) * (1.0 - smoothstep(0.23, 0.28, hp1.y));
    float horizRad = length(hp1.xz);
    if (inSkullY > 0.001 && horizRad < 0.258 && horizRad > 0.001) {
      float pushRatio = 0.258 / horizRad;
      hp1.xz = mix(hp1.xz, hp1.xz * pushRatio, inSkullY);
    }

    hairDeformedWorld = uHeadMatrix * vec4(hp1, 1.0);
  }
}
`;

const HAIR_PROJECT_VERTEX_PATCH = /* glsl */ `
vec4 mvPosition = viewMatrix * hairDeformedWorld;
gl_Position = projectionMatrix * mvPosition;
`;

const HAIR_WORLDPOS_VERTEX_PATCH = /* glsl */ `
#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
  vec4 worldPosition = hairDeformedWorld;
#endif
`;

/**
 * Injects GPU cantilever hair physics into any Three.js MeshLambertMaterial,
 * MeshStandardMaterial, or MeshDepthMaterial while binding that character's own uniforms.
 */
export function injectHairPhysicsShader(
  material: THREE.Material,
  uniforms: HairPhysicsUniforms = HAIR_PHYSICS_UNIFORMS
): void {
  const prevCacheKey = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => {
    const base = prevCacheKey ? prevCacheKey() : '';
    return base ? `${base}|${HAIR_PHYSICS_SHADER_VERSION}` : HAIR_PHYSICS_SHADER_VERSION;
  };

  const prevOnBeforeCompile = material.onBeforeCompile?.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    if (prevOnBeforeCompile) {
      prevOnBeforeCompile(shader, renderer);
    }

    shader.uniforms.uHeadMatrix = uniforms.uHeadMatrix;
    shader.uniforms.uHeadInvMatrix = uniforms.uHeadInvMatrix;
    shader.uniforms.uHairBend = uniforms.uHairBend;
    shader.uniforms.uHairWind = uniforms.uHairWind;
    shader.uniforms.uHairParams = uniforms.uHairParams;

    if (!shader.vertexShader.includes('uHeadInvMatrix')) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${HAIR_VERTEX_PARS}`)
        .replace('#include <begin_vertex>', HAIR_BEGIN_VERTEX_PATCH)
        .replace('#include <project_vertex>', HAIR_PROJECT_VERTEX_PATCH);

      if (shader.vertexShader.includes('#include <worldpos_vertex>')) {
        shader.vertexShader = shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          HAIR_WORLDPOS_VERTEX_PATCH
        );
      }
    }
  };
}

export function createHairPhysicsDepthMaterial(
  uniforms: HairPhysicsUniforms = HAIR_PHYSICS_UNIFORMS
): THREE.MeshDepthMaterial {
  const depthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
  });
  injectHairPhysicsShader(depthMat, uniforms);
  return depthMat;
}

let cachedHairDepthMaterial: THREE.MeshDepthMaterial | null = null;

/**
 * Shared fallback depth material for opaque castShadow hair meshes outside a solver context.
 */
export function getHairPhysicsDepthMaterial(): THREE.MeshDepthMaterial {
  if (!cachedHairDepthMaterial) {
    cachedHairDepthMaterial = createHairPhysicsDepthMaterial(HAIR_PHYSICS_UNIFORMS);
  }
  return cachedHairDepthMaterial;
}

export interface HairPhysicsFrameInput {
  delta: number;
  elapsed: number;
  headObject: THREE.Object3D;
  bodyObject?: THREE.Object3D | null;
  hairBackFlowGroup?: THREE.Object3D | null;
  worldVelocityHint?: THREE.Vector3 | null;
  onGround: boolean;
  isMoving: boolean;
  isSprinting: boolean;
  isMounted: boolean;
  horseGallop: number;
  horseWalkPhase: number;
  landingLerp: number;
  walkTime: number;
  moveLerp: number;
  sprintLerp: number;
  previewPose?: string;
}

// Pre-allocated scratch math objects (zero allocations inside useFrame)
const _headWorldPos = new THREE.Vector3();
const _headWorldQuat = new THREE.Quaternion();
const _invHeadQuat = new THREE.Quaternion();
const _measuredVel = new THREE.Vector3();
const _effWorldVel = new THREE.Vector3();
const _rawWorldAcc = new THREE.Vector3();
const _localVel = new THREE.Vector3();
const _localAcc = new THREE.Vector3();
const _localWind = new THREE.Vector3();
const _worldWind = new THREE.Vector3();
const _localGrav = new THREE.Vector3();
const _restGrav = new THREE.Vector3(0, -1, 0);
const _forceVec = new THREE.Vector3();
const _fwdDir = new THREE.Vector3();
const _prevFwdDir = new THREE.Vector3();
const _headUpDir = new THREE.Vector3();
const _prevHeadUpDir = new THREE.Vector3();
const _ponyTarget = new THREE.Vector3();
const _ponyForce = new THREE.Vector3();

const syncedHairScenes = new WeakSet<THREE.Scene>();
const sceneHairSolversMap = new WeakMap<THREE.Scene, Set<HairPhysicsSolver>>();

function findRootScene(obj: THREE.Object3D): THREE.Scene | null {
  let root: THREE.Object3D = obj;
  while (root.parent) {
    root = root.parent;
  }
  return (root as THREE.Scene).isScene ? (root as THREE.Scene) : null;
}

function registerSolverSceneRenderSync(solver: HairPhysicsSolver, headObject: THREE.Object3D): void {
  const scene = findRootScene(headObject);
  if (!scene) return;

  let solvers = sceneHairSolversMap.get(scene);
  if (!solvers) {
    solvers = new Set<HairPhysicsSolver>();
    sceneHairSolversMap.set(scene, solvers);
  }
  solvers.add(solver);

  if (!syncedHairScenes.has(scene)) {
    syncedHairScenes.add(scene);
    const prevOnBeforeRender = scene.onBeforeRender;
    scene.onBeforeRender = function (renderer, s, camera, renderTarget) {
      if (prevOnBeforeRender) {
        prevOnBeforeRender.call(this, renderer, s, camera, renderTarget);
      }
      const registered = sceneHairSolversMap.get(s);
      if (registered) {
        for (const item of registered) {
          if (!item.syncRenderUniformsIfAttached(s)) {
            registered.delete(item);
          }
        }
      }
    };
  }
}

/**
 * Second-order damped spring-damper solver for realistic hair dynamics:
 * - World-to-head-local linear inertia & aerodynamic drag
 * - Angular head-turn centrifugal & tangential whip
 * - Head-tilt gravity drape redistribution
 * - WeatherSystem wind + multi-frequency gust turbulence
 * - Free-fall upward float, jump takeoff lag, and landing shock rebound
 * - Articulated ponytail tie-pivot spring with skull collision clamping
 */
export class HairPhysicsSolver {
  public readonly uniforms: HairPhysicsUniforms = createHairPhysicsUniforms();
  public readonly depthMaterial: THREE.MeshDepthMaterial = createHairPhysicsDepthMaterial(this.uniforms);

  private activeHeadObject: THREE.Object3D | null = null;
  private hasHistory = false;
  private prevHeadPos = new THREE.Vector3();
  private prevHeadQuat = new THREE.Quaternion();
  private prevWorldVel = new THREE.Vector3();
  private smoothWorldVel = new THREE.Vector3();
  private smoothWorldAcc = new THREE.Vector3();

  private headYawRate = 0;
  private headPitchRate = 0;

  // Primary cantilever spring displacement (at unit flex = 1.0 in head-local coords)
  private bendPos = new THREE.Vector3();
  private bendVel = new THREE.Vector3();

  // Articulated ponytail / back-cascade pivot spring [pitchX, yawY, rollZ]
  private ponyRot = new THREE.Vector3(0.06, 0, 0);
  private ponyVel = new THREE.Vector3();

  private wavePhase = 0;
  private flutterSmooth = 0;
  private fallFlareSmooth = 0;
  private wasOnGround = true;
  private prevPreviewJumpCycle = 0;

  public reset(): void {
    this.hasHistory = false;
    this.smoothWorldVel.set(0, 0, 0);
    this.smoothWorldAcc.set(0, 0, 0);
    this.prevWorldVel.set(0, 0, 0);
    this.headYawRate = 0;
    this.headPitchRate = 0;
    this.bendPos.set(0, 0, 0);
    this.bendVel.set(0, 0, 0);
    this.ponyRot.set(0.06, 0, 0);
    this.ponyVel.set(0, 0, 0);
    this.flutterSmooth = 0;
    this.fallFlareSmooth = 0;
    this.wasOnGround = true;
  }

  public dispose(): void {
    this.activeHeadObject = null;
    this.depthMaterial.dispose();
  }

  public syncRenderUniformsIfAttached(scene: THREE.Scene): boolean {
    const head = this.activeHeadObject;
    if (!head || findRootScene(head) !== scene) {
      return false;
    }
    head.updateWorldMatrix(true, false);
    this.uniforms.uHeadMatrix.value.copy(head.matrixWorld);
    this.uniforms.uHeadInvMatrix.value.copy(head.matrixWorld).invert();
    return true;
  }

  public step(input: HairPhysicsFrameInput): void {
    const dt = Math.min(Math.max(input.delta, 0.0005), 0.05);
    const {
      elapsed,
      headObject,
      hairBackFlowGroup,
      worldVelocityHint,
      onGround,
      isMounted,
      horseGallop,
      horseWalkPhase,
      landingLerp,
      walkTime,
      moveLerp,
      sprintLerp,
      previewPose,
    } = input;

    // Ensure matrixWorld reflects all parent & head rotations already computed this frame
    headObject.updateWorldMatrix(true, false);
    _headWorldPos.setFromMatrixPosition(headObject.matrixWorld);
    headObject.getWorldQuaternion(_headWorldQuat);
    _invHeadQuat.copy(_headWorldQuat).invert();

    if (!this.hasHistory) {
      this.hasHistory = true;
      this.prevHeadPos.copy(_headWorldPos);
      this.prevHeadQuat.copy(_headWorldQuat);
      this.wasOnGround = onGround;
    }

    // Detect teleports / visibility transitions to avoid single-frame velocity spikes
    const distSq = _headWorldPos.distanceToSquared(this.prevHeadPos);
    if (distSq > 2.25) {
      this.prevHeadPos.copy(_headWorldPos);
      this.prevHeadQuat.copy(_headWorldQuat);
      this.smoothWorldVel.set(0, 0, 0);
      this.smoothWorldAcc.set(0, 0, 0);
      this.prevWorldVel.set(0, 0, 0);
      this.bendVel.set(0, 0, 0);
    }

    // 1. Measured world velocity of the head (captures bobbing, crouch drop, turns)
    _measuredVel.subVectors(_headWorldPos, this.prevHeadPos).divideScalar(dt);

    // 2. Angular velocity of head (yaw around world Y & pitch tilt)
    _fwdDir.set(0, 0, 1).applyQuaternion(_headWorldQuat);
    _prevFwdDir.set(0, 0, 1).applyQuaternion(this.prevHeadQuat);
    // Cross product Y gives sin(deltaYaw) around world up
    const rawYawRate = THREE.MathUtils.clamp(
      (_prevFwdDir.z * _fwdDir.x - _prevFwdDir.x * _fwdDir.z) / dt,
      -10,
      10
    );
    _headUpDir.set(0, 1, 0).applyQuaternion(_headWorldQuat);
    _prevHeadUpDir.set(0, 1, 0).applyQuaternion(this.prevHeadQuat);
    const rawPitchRate = THREE.MathUtils.clamp(
      (_fwdDir.y - _prevFwdDir.y) / dt,
      -9,
      9
    );

    const angAlpha = 1 - Math.exp(-dt * 18);
    this.headYawRate = THREE.MathUtils.lerp(this.headYawRate, rawYawRate, angAlpha);
    this.headPitchRate = THREE.MathUtils.lerp(this.headPitchRate, rawPitchRate, angAlpha);

    // 3. Combine live telemetry velocity or Studio preview synthetic locomotion
    const isPreviewJump =
      previewPose === 'jump_standing' ||
      previewPose === 'jump_walk' ||
      previewPose === 'jump_run';

    let landingShock = 0;

    if (worldVelocityHint) {
      // Gameplay mode: exact player velocity + head vertical bobbing delta
      _effWorldVel.copy(worldVelocityHint);
      _effWorldVel.y += (_measuredVel.y - worldVelocityHint.y) * 0.45;
      if (!this.wasOnGround && onGround) {
        landingShock = Math.min(1.8, Math.max(0.35, -this.smoothWorldVel.y * 0.14));
      }
    } else {
      // Studio / preview mode: synthesize realistic forward run, gallop, and jump/fall arcs
      _effWorldVel.set(0, _measuredVel.y, 0);
      let virtualForwardSpeed = 0;
      if (isMounted) {
        virtualForwardSpeed = 4.6 + horseGallop * 4.8;
      } else if (previewPose === 'run' || previewPose === 'jump_run') {
        virtualForwardSpeed = 6.2;
      } else if (previewPose === 'walk' || previewPose === 'jump_walk') {
        virtualForwardSpeed = 2.2;
      } else if (moveLerp > 0.05) {
        virtualForwardSpeed = THREE.MathUtils.lerp(2.2, 6.2, sprintLerp) * moveLerp;
      }

      if (virtualForwardSpeed > 0.01) {
        // Horizontal forward in XZ plane of head/body
        const hx = _fwdDir.x;
        const hz = _fwdDir.z;
        const hLen = Math.hypot(hx, hz) || 1;
        _effWorldVel.x += (hx / hLen) * virtualForwardSpeed;
        _effWorldVel.z += (hz / hLen) * virtualForwardSpeed;
      }

      if (isPreviewJump) {
        const cycle = (elapsed * 1.08) % 1.0;
        // Parabolic jump velocity: sharp launch (0..0.42), float apex, fast fall (0.45..0.90), land cushion
        let jumpVelY = 0;
        if (cycle < 0.88) {
          const u = cycle / 0.88; // 0..1
          jumpVelY = (0.5 - u) * 11.2; // +5.6 m/s launch -> -5.6 m/s descent
        } else {
          jumpVelY = 0;
        }
        if (this.prevPreviewJumpCycle < 0.88 && cycle >= 0.88) {
          landingShock = 1.15;
        }
        this.prevPreviewJumpCycle = cycle;
        _effWorldVel.y += jumpVelY;
      }
    }

    this.wasOnGround = onGround;

    // Smooth velocity & extract inertial acceleration
    const velAlpha = 1 - Math.exp(-dt * 16);
    this.smoothWorldVel.lerp(_effWorldVel, velAlpha);
    _rawWorldAcc.subVectors(this.smoothWorldVel, this.prevWorldVel).divideScalar(dt);
    _rawWorldAcc.clampLength(0, 28);
    const accAlpha = 1 - Math.exp(-dt * 12);
    this.smoothWorldAcc.lerp(_rawWorldAcc, accAlpha);

    this.prevHeadPos.copy(_headWorldPos);
    this.prevHeadQuat.copy(_headWorldQuat);
    this.prevWorldVel.copy(this.smoothWorldVel);

    // 4. Transform velocity & acceleration into head-local coordinate space
    _localVel.copy(this.smoothWorldVel).applyQuaternion(_invHeadQuat);
    _localAcc.copy(this.smoothWorldAcc).applyQuaternion(_invHeadQuat);

    // 5. WeatherSystem wind + multi-octave organic gusts
    const weather = WeatherSystem.getInstance();
    const rainFactor = weather?.rainIntensity ?? 0;
    const cloudFactor = weather?.overheadCoverage ?? 0.25;
    const stormBoost = weather?.isThundering ? 1.45 : 0;

    const baseWindSpeed = 1.35 + cloudFactor * 1.4 + rainFactor * 3.8 + stormBoost;
    const gust =
      0.66 +
      0.32 * Math.sin(elapsed * 0.92) +
      0.20 * Math.sin(elapsed * 2.27 + 1.4) +
      0.11 * Math.cos(elapsed * 4.45 + 0.7);
    const crossGust =
      0.28 * Math.sin(elapsed * 1.35 + 2.1) +
      0.14 * Math.cos(elapsed * 3.10 + 0.5);

    const windMag = baseWindSpeed * gust;
    // Perpendicular vector to wind dir for realistic directional swirl
    _worldWind.set(
      WEATHER_WIND_DIR_X * windMag - WEATHER_WIND_DIR_Z * baseWindSpeed * crossGust,
      Math.sin(elapsed * 1.9) * (0.28 + rainFactor * 0.65),
      WEATHER_WIND_DIR_Z * windMag + WEATHER_WIND_DIR_X * baseWindSpeed * crossGust
    );
    _localWind.copy(_worldWind).applyQuaternion(_invHeadQuat);

    // 6. Head-tilt gravity drape delta (hair shifts downward relative to ground when looking up/down/tilting)
    _localGrav.set(0, -1, 0).applyQuaternion(_invHeadQuat).sub(_restGrav);

    // 7. Stride / Gallop rhythmic vertical impulse + landing rebound
    const strideImpulseY = isMounted
      ? Math.sin(horseWalkPhase * 2.0) * (0.45 + horseGallop * 0.85)
      : Math.cos(walkTime * 2.0) * moveLerp * (0.28 + sprintLerp * 0.42);
    const landingImpulseY = -landingLerp * 0.85 - landingShock * 1.6;

    // 8. Compute target forces acting on cantilever tips in head-local space
    const speed = this.smoothWorldVel.length();
    const dragScale = 0.024 + 0.0020 * Math.min(speed, 14);

    // Aerodynamic air drag opposes velocity
    _forceVec.set(
      -_localVel.x * dragScale,
      -_localVel.y * (dragScale * 0.72),
      -_localVel.z * dragScale
    );

    // Inertial lag opposes acceleration
    _forceVec.x += -_localAcc.x * 0.008;
    _forceVec.y += -_localAcc.y * 0.007 + strideImpulseY * 0.036 + landingImpulseY * 0.075;
    _forceVec.z += -_localAcc.z * 0.008;

    // Angular whip (head turn throws trailing hair laterally + slight centrifugal outward lift)
    _forceVec.x += this.headYawRate * 0.022;
    _forceVec.z += -Math.abs(this.headYawRate) * 0.009 - this.headPitchRate * 0.016;
    _forceVec.y += Math.abs(this.headYawRate) * 0.005;

    // Gravity tilt drape
    _forceVec.addScaledVector(_localGrav, 0.075);

    // Subtle breathing micro-motion when idle
    _forceVec.y += Math.sin(elapsed * 2.2) * 0.004 * (1 - moveLerp * 0.6);

    // 9. Sub-stepped 2nd-order damped spring-damper integration (stable across all framerates)
    const subSteps = dt > 0.02 ? 3 : 2;
    const h = dt / subSteps;

    // Primary cantilever spring constants (mass-normalized stiffness & damping)
    const kx = 58.0;
    const cx = 8.6;
    const ky = 90.0;
    const cy = 10.6;
    const kz = 64.0;
    const cz = 9.0;

    // Target displacement scaled so fast sprinting billows cleanly without twisting or stretching geometry
    const targetBendX = THREE.MathUtils.clamp(_forceVec.x, -0.16, 0.16);
    const targetBendY = THREE.MathUtils.clamp(_forceVec.y, -0.14, 0.16);
    const targetBendZ = THREE.MathUtils.clamp(_forceVec.z, -0.22, 0.14);

    // Articulated ponytail spring targets (rotation in radians around tie pivot; zero Y-torsion)
    const ponyTargetX = THREE.MathUtils.clamp(
      0.05 +
        Math.max(-0.06, -targetBendZ * 1.55) +
        Math.max(0, -_localVel.y * 0.025) +
        Math.abs(this.headYawRate) * 0.020 +
        (isMounted ? 0.12 + horseGallop * 0.14 : 0) +
        -_localWind.z * 0.020,
      -0.04,
      0.68
    );
    const ponyTargetZ = THREE.MathUtils.clamp(
      targetBendX * 0.85 + _localWind.x * 0.015 + Math.cos(walkTime) * 0.018 * moveLerp,
      -0.20,
      0.20
    );
    const ponyTargetY = 0;
    _ponyTarget.set(ponyTargetX, ponyTargetY, ponyTargetZ);

    for (let s = 0; s < subSteps; s++) {
      // Primary 3D cantilever spring
      const ax = (targetBendX - this.bendPos.x) * kx - this.bendVel.x * cx;
      const ay = (targetBendY - this.bendPos.y) * ky - this.bendVel.y * cy;
      const az = (targetBendZ - this.bendPos.z) * kz - this.bendVel.z * cz;

      this.bendVel.x += ax * h;
      this.bendVel.y += ay * h;
      this.bendVel.z += az * h;

      if (s === 0 && landingShock > 0.01) {
        this.bendVel.y -= landingShock * 0.95;
        this.ponyVel.x += landingShock * 1.15;
      }

      this.bendPos.x += this.bendVel.x * h;
      this.bendPos.y += this.bendVel.y * h;
      this.bendPos.z += this.bendVel.z * h;

      // Secondary ponytail pivot spring (no Y-axis torsion)
      _ponyForce.set(
        (_ponyTarget.x - this.ponyRot.x) * 72.0 - this.ponyVel.x * 9.0,
        0,
        (_ponyTarget.z - this.ponyRot.z) * 54.0 - this.ponyVel.z * 8.4
      );
      this.ponyVel.addScaledVector(_ponyForce, h);
      this.ponyRot.addScaledVector(this.ponyVel, h);
    }

    // Hard physical safety clamps
    this.bendPos.clampLength(0, 0.22);
    this.ponyRot.x = THREE.MathUtils.clamp(this.ponyRot.x, -0.04, 0.68);
    this.ponyRot.y = 0;
    this.ponyRot.z = THREE.MathUtils.clamp(this.ponyRot.z, -0.20, 0.20);

    // 10. Traveling wave phase, aerodynamic flutter, and free-fall radial flare
    const effectiveAirSpeed = speed + windMag * 0.65;
    this.wavePhase = (this.wavePhase + dt * (3.4 + Math.min(effectiveAirSpeed * 1.1, 11.0))) % (Math.PI * 200);

    const targetFlutter = THREE.MathUtils.clamp(
      0.005 + effectiveAirSpeed * 0.0014 + rainFactor * 0.005,
      0.005,
      0.020
    );
    this.flutterSmooth = THREE.MathUtils.lerp(this.flutterSmooth, targetFlutter, Math.min(1, dt * 8));

    const descentSpeed = Math.max(0, -this.smoothWorldVel.y - 1.6);
    const targetFallFlare = THREE.MathUtils.clamp(descentSpeed / 10.5, 0, 1.0);
    this.fallFlareSmooth = THREE.MathUtils.lerp(this.fallFlareSmooth, targetFallFlare, Math.min(1, dt * 10));

    // 11. Apply articulated spring transforms ONLY to tie-pivoted back groups (ponytails)
    if (hairBackFlowGroup) {
      const hasTiePivot =
        Math.abs(hairBackFlowGroup.position.y) > 0.1 ||
        Math.abs(hairBackFlowGroup.position.z) > 0.1;

      if (hasTiePivot) {
        hairBackFlowGroup.rotation.x = this.ponyRot.x;
        hairBackFlowGroup.rotation.y = 0;
        hairBackFlowGroup.rotation.z = this.ponyRot.z;
      } else {
        hairBackFlowGroup.rotation.set(0, 0, 0);
      }
    }

    // 12. Update THIS solver's own GPU uniforms AND register scene.onBeforeRender sync
    this.activeHeadObject = headObject;
    this.uniforms.uHeadMatrix.value.copy(headObject.matrixWorld);
    this.uniforms.uHeadInvMatrix.value.copy(headObject.matrixWorld).invert();
    this.uniforms.uHairBend.value.copy(this.bendPos);
    this.uniforms.uHairWind.value.set(
      THREE.MathUtils.clamp(_localWind.x * 0.014, -0.075, 0.075),
      THREE.MathUtils.clamp(_localWind.y * 0.008, -0.035, 0.045),
      THREE.MathUtils.clamp(_localWind.z * 0.014, -0.075, 0.075)
    );
    this.uniforms.uHairParams.value.set(
      this.wavePhase,
      this.flutterSmooth,
      this.fallFlareSmooth,
      1.0
    );

    registerSolverSceneRenderSync(this, headObject);
  }
}
