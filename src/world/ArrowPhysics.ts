import { getBlockLocalBounds } from './BlockBounds';
import { isSolidCollidableBlock, isWaterBlock } from './BlockRegistry';

export const ARROW_GRAVITY = 22.0; // m/s^2 realistic ballistic drop
export const ARROW_AIR_DRAG = 0.012; // quadratic air drag coefficient
export const ARROW_WATER_DRAG = 2.85; // strong hydrodynamic drag underwater
export const ARROW_MIN_LAUNCH_SPEED = 12.0;
export const ARROW_MAX_LAUNCH_SPEED = 54.0;
export const ARROW_DESPAWN_AGE_S = 60.0;
export const ARROW_MAX_ACTIVE = 128;

export interface ArrowEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  charge: number;
  age: number;
  stuck: boolean;
  hitBlockX: number;
  hitBlockY: number;
  hitBlockZ: number;
  hitBlockId: number;
  hitNormalX: number;
  hitNormalY: number;
  hitNormalZ: number;
  wobbleTimer: number;
  inWater: boolean;
  canPickup: boolean;
  shooterId: 'player' | string;
}

export interface ArrowBlockHitCallbackInfo {
  arrow: ArrowEntity;
  blockX: number;
  blockY: number;
  blockZ: number;
  blockId: number;
  impactSpeed: number;
}

export interface ArrowEntityTarget {
  kind: 'npc' | 'horse' | 'cattle' | 'poultry' | 'bird';
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  headMinYRatio?: number;
  isDead?: boolean;
}

export interface ArrowEntityHitInfo {
  arrow: ArrowEntity;
  target: ArrowEntityTarget;
  hitX: number;
  hitY: number;
  hitZ: number;
  isHeadshot: boolean;
  damage: number;
  impactSpeed: number;
}

export interface ArrowStepCallbacks {
  getBlock: (x: number, y: number, z: number) => number;
  collectTargets?: () => ArrowEntityTarget[];
  onHitBlock?: (info: ArrowBlockHitCallbackInfo) => void;
  onHitEntity?: (info: ArrowEntityHitInfo) => boolean; // returns true if hit absorbed/deflected/consumed arrow
}

/**
 * Computes arrow muzzle speed (m/s) from draw charge (0..1) using a smooth power curve.
 */
export function computeArrowLaunchSpeed(rawCharge: number): number {
  const c = Math.max(0.05, Math.min(1.0, rawCharge));
  const curved = Math.pow(c, 0.85);
  return ARROW_MIN_LAUNCH_SPEED + (ARROW_MAX_LAUNCH_SPEED - ARROW_MIN_LAUNCH_SPEED) * curved;
}

/**
 * Computes velocity-scaled damage for an arrow strike, with 2.0x multiplier on clean headshots.
 */
export function computeArrowBaseDamage(impactSpeed: number, isHeadshot: boolean): number {
  const speedNorm = Math.max(0.15, Math.min(1.0, impactSpeed / ARROW_MAX_LAUNCH_SPEED));
  const baseDamage = 2.5 + 11.5 * Math.pow(speedNorm, 1.15);
  return Math.round(baseDamage * (isHeadshot ? 2.0 : 1.0) * 10) / 10;
}

/**
 * Computes yaw & pitch (radians) aligned with a velocity vector so the arrow noses down along its arc.
 * Arrow forward in world space: (+sin(yaw)*cos(pitch), +sin(pitch), +cos(yaw)*cos(pitch)).
 */
export function computeArrowAnglesFromVelocity(vx: number, vy: number, vz: number): {
  yaw: number;
  pitch: number;
} {
  const horiz = Math.hypot(vx, vz);
  const yaw = Math.atan2(vx, vz);
  const pitch = Math.atan2(vy, Math.max(1e-5, horiz));
  return { yaw, pitch };
}

/**
 * Swept segment-vs-AABB intersection returning earliest t in [0, 1] and hit normal.
 */
export function intersectSegmentAABB(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number
): { t: number; nx: number; ny: number; nz: number } | null {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;

  let tMin = 0;
  let tMax = 1;
  let nx = 0;
  let ny = 0;
  let nz = 0;

  // X slab
  if (Math.abs(dx) < 1e-8) {
    if (x0 < minX || x0 > maxX) return null;
  } else {
    const invD = 1 / dx;
    let t1 = (minX - x0) * invD;
    let t2 = (maxX - x0) * invD;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = sign;
      ny = 0;
      nz = 0;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  // Y slab
  if (Math.abs(dy) < 1e-8) {
    if (y0 < minY || y0 > maxY) return null;
  } else {
    const invD = 1 / dy;
    let t1 = (minY - y0) * invD;
    let t2 = (maxY - y0) * invD;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = 0;
      ny = sign;
      nz = 0;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  // Z slab
  if (Math.abs(dz) < 1e-8) {
    if (z0 < minZ || z0 > maxZ) return null;
  } else {
    const invD = 1 / dz;
    let t1 = (minZ - z0) * invD;
    let t2 = (maxZ - z0) * invD;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = 0;
      ny = 0;
      nz = sign;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  if (tMin < 0 || tMin > 1) return null;
  return { t: tMin, nx, ny, nz };
}

/**
 * Swept segment-vs-vertical-cylinder intersection (for NPCs & animals).
 */
export function intersectSegmentCylinder(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  cx: number,
  baseY: number,
  cz: number,
  radius: number,
  height: number
): { t: number; hitX: number; hitY: number; hitZ: number } | null {
  const hit = intersectSegmentAABB(
    x0,
    y0,
    z0,
    x1,
    y1,
    z1,
    cx - radius,
    baseY,
    cz - radius,
    cx + radius,
    baseY + height,
    cz + radius
  );
  if (!hit) return null;

  const hitX = x0 + (x1 - x0) * hit.t;
  const hitY = y0 + (y1 - y0) * hit.t;
  const hitZ = z0 + (z1 - z0) * hit.t;
  const radialDist = Math.hypot(hitX - cx, hitZ - cz);
  if (radialDist > radius * 1.15) return null;
  return { t: hit.t, hitX, hitY, hitZ };
}

export class ArrowManager {
  private static instance: ArrowManager;
  private arrows: ArrowEntity[] = [];
  private nextId = 1;

  public static getInstance(): ArrowManager {
    if (!ArrowManager.instance) {
      ArrowManager.instance = new ArrowManager();
    }
    return ArrowManager.instance;
  }

  public clearAll(): void {
    this.arrows.length = 0;
  }

  public getArrows(): readonly ArrowEntity[] {
    return this.arrows;
  }

  public spawnArrow(params: {
    x: number;
    y: number;
    z: number;
    dirX: number;
    dirY: number;
    dirZ: number;
    charge: number;
    shooterId?: 'player' | string;
    canPickup?: boolean;
  }): ArrowEntity {
    const len = Math.hypot(params.dirX, params.dirY, params.dirZ) || 1;
    const nx = params.dirX / len;
    const ny = params.dirY / len;
    const nz = params.dirZ / len;
    const charge = Math.max(0.05, Math.min(1.0, params.charge));
    const speed = computeArrowLaunchSpeed(charge);
    const vx = nx * speed;
    const vy = ny * speed;
    const vz = nz * speed;
    const { yaw, pitch } = computeArrowAnglesFromVelocity(vx, vy, vz);

    if (this.arrows.length >= ARROW_MAX_ACTIVE) {
      this.arrows.shift();
    }

    const arrow: ArrowEntity = {
      id: this.nextId++,
      x: params.x,
      y: params.y,
      z: params.z,
      vx,
      vy,
      vz,
      yaw,
      pitch,
      charge,
      age: 0,
      stuck: false,
      hitBlockX: 0,
      hitBlockY: 0,
      hitBlockZ: 0,
      hitBlockId: 0,
      hitNormalX: 0,
      hitNormalY: 0,
      hitNormalZ: 0,
      wobbleTimer: 0,
      inWater: false,
      canPickup: params.canPickup ?? true,
      shooterId: params.shooterId ?? 'player',
    };
    this.arrows.push(arrow);
    return arrow;
  }

  public removeArrowById(id: number): boolean {
    const idx = this.arrows.findIndex((a) => a.id === id);
    if (idx < 0) return false;
    this.arrows.splice(idx, 1);
    return true;
  }

  public collectNearbyPickup(
    px: number,
    py: number,
    pz: number,
    radius: number = 1.45
  ): ArrowEntity | null {
    for (let i = 0; i < this.arrows.length; i++) {
      const a = this.arrows[i];
      if (!a.stuck || !a.canPickup || a.age < 0.45) continue;
      const dist = Math.hypot(a.x - px, a.y - (py + 0.8), a.z - pz);
      if (dist <= radius) {
        this.arrows.splice(i, 1);
        return a;
      }
    }
    return null;
  }

  public stepFrame(rawDt: number, callbacks: ArrowStepCallbacks): void {
    const dt = Math.min(Math.max(0, rawDt), 0.05);
    if (dt <= 0 || this.arrows.length === 0) return;

    const targets = callbacks.collectTargets ? callbacks.collectTargets() : [];
    const substeps = 4;
    const subDt = dt / substeps;

    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      a.age += dt;
      if (a.age >= ARROW_DESPAWN_AGE_S) {
        this.arrows.splice(i, 1);
        continue;
      }

      if (a.wobbleTimer > 0) {
        a.wobbleTimer = Math.max(0, a.wobbleTimer - dt);
      }

      if (a.stuck) {
        // Release stuck arrow into free fall if the supporting block was mined away!
        const supportBlk = callbacks.getBlock(a.hitBlockX, a.hitBlockY, a.hitBlockZ);
        if (!isSolidCollidableBlock(supportBlk)) {
          a.stuck = false;
          a.vx = 0;
          a.vy = -0.6;
          a.vz = 0;
        }
        continue;
      }

      let removeArrow = false;

      for (let step = 0; step < substeps; step++) {
        if (a.stuck || removeArrow) break;

        const curBlock = callbacks.getBlock(
          Math.floor(a.x),
          Math.floor(a.y),
          Math.floor(a.z)
        );
        a.inWater = isWaterBlock(curBlock);

        // Quadratic drag + gravity integration
        const speed = Math.hypot(a.vx, a.vy, a.vz);
        const dragCoeff = a.inWater ? ARROW_WATER_DRAG : ARROW_AIR_DRAG;
        const dragFactor = Math.max(0, 1 - dragCoeff * speed * subDt);
        a.vx *= dragFactor;
        a.vy = a.vy * dragFactor - ARROW_GRAVITY * (a.inWater ? 0.38 : 1.0) * subDt;
        a.vz *= dragFactor;

        const nextX = a.x + a.vx * subDt;
        const nextY = a.y + a.vy * subDt;
        const nextZ = a.z + a.vz * subDt;

        // 1. Check earliest voxel solid block hit along swept segment
        const minBx = Math.floor(Math.min(a.x, nextX)) - 1;
        const maxBx = Math.floor(Math.max(a.x, nextX)) + 1;
        const minBy = Math.floor(Math.min(a.y, nextY)) - 1;
        const maxBy = Math.floor(Math.max(a.y, nextY)) + 1;
        const minBz = Math.floor(Math.min(a.z, nextZ)) - 1;
        const maxBz = Math.floor(Math.max(a.z, nextZ)) + 1;

        let bestBlockHit: {
          t: number;
          bx: number;
          by: number;
          bz: number;
          blockId: number;
          nx: number;
          ny: number;
          nz: number;
        } | null = null;

        for (let bx = minBx; bx <= maxBx; bx++) {
          for (let by = minBy; by <= maxBy; by++) {
            for (let bz = minBz; bz <= maxBz; bz++) {
              const blk = callbacks.getBlock(bx, by, bz);
              if (!isSolidCollidableBlock(blk)) continue;
              const bounds = getBlockLocalBounds(blk);
              const hit = intersectSegmentAABB(
                a.x,
                a.y,
                a.z,
                nextX,
                nextY,
                nextZ,
                bx + bounds.minX,
                by + bounds.minY,
                bz + bounds.minZ,
                bx + bounds.maxX,
                by + bounds.maxY,
                bz + bounds.maxZ
              );
              if (hit && (!bestBlockHit || hit.t < bestBlockHit.t)) {
                bestBlockHit = {
                  t: hit.t,
                  bx,
                  by,
                  bz,
                  blockId: blk,
                  nx: hit.nx,
                  ny: hit.ny,
                  nz: hit.nz,
                };
              }
            }
          }
        }

        // 2. Check earliest live entity hit along swept segment (capped at block hit t)
        let bestEntityHit: {
          t: number;
          target: ArrowEntityTarget;
          hitX: number;
          hitY: number;
          hitZ: number;
        } | null = null;
        const maxT = bestBlockHit ? bestBlockHit.t : 1.0;

        for (let j = 0; j < targets.length; j++) {
          const tgt = targets[j];
          if (tgt.isDead) continue;
          const segHit = intersectSegmentCylinder(
            a.x,
            a.y,
            a.z,
            nextX,
            nextY,
            nextZ,
            tgt.x,
            tgt.y,
            tgt.z,
            tgt.radius,
            tgt.height
          );
          if (segHit && segHit.t <= maxT && (!bestEntityHit || segHit.t < bestEntityHit.t)) {
            bestEntityHit = {
              t: segHit.t,
              target: tgt,
              hitX: segHit.hitX,
              hitY: segHit.hitY,
              hitZ: segHit.hitZ,
            };
          }
        }

        if (bestEntityHit) {
          const impactSpeed = Math.hypot(a.vx, a.vy, a.vz);
          const headRatio = bestEntityHit.target.headMinYRatio ?? 0.74;
          const headCutoffY =
            bestEntityHit.target.y + bestEntityHit.target.height * headRatio;
          const isHeadshot =
            bestEntityHit.target.kind === 'npc' && bestEntityHit.hitY >= headCutoffY;
          const damage = computeArrowBaseDamage(impactSpeed, isHeadshot);
          a.x = bestEntityHit.hitX;
          a.y = bestEntityHit.hitY;
          a.z = bestEntityHit.hitZ;

          const consumed = callbacks.onHitEntity
            ? callbacks.onHitEntity({
                arrow: a,
                target: bestEntityHit.target,
                hitX: bestEntityHit.hitX,
                hitY: bestEntityHit.hitY,
                hitZ: bestEntityHit.hitZ,
                isHeadshot,
                damage,
                impactSpeed,
              })
            : true;

          if (consumed) {
            removeArrow = true;
          } else {
            // Ricocheted off shield: step arrow clear of target cylinder & bounce away
            const outX = a.x - bestEntityHit.target.x;
            const outZ = a.z - bestEntityHit.target.z;
            const outLen = Math.hypot(outX, outZ) || 1;
            const safeDist = bestEntityHit.target.radius + 0.20;
            a.x = bestEntityHit.target.x + (outX / outLen) * safeDist;
            a.z = bestEntityHit.target.z + (outZ / outLen) * safeDist;
            a.vx = -a.vx * 0.25 + (Math.random() - 0.5) * 1.5;
            a.vy = Math.max(1.5, Math.abs(a.vy) * 0.25);
            a.vz = -a.vz * 0.25 + (Math.random() - 0.5) * 1.5;
            a.canPickup = true;
          }
          break;
        }

        if (bestBlockHit) {
          const impactSpeed = Math.hypot(a.vx, a.vy, a.vz);
          const { yaw, pitch } = computeArrowAnglesFromVelocity(a.vx, a.vy, a.vz);
          a.yaw = yaw;
          a.pitch = pitch;
          a.x = a.x + (nextX - a.x) * bestBlockHit.t + bestBlockHit.nx * 0.015;
          a.y = a.y + (nextY - a.y) * bestBlockHit.t + bestBlockHit.ny * 0.015;
          a.z = a.z + (nextZ - a.z) * bestBlockHit.t + bestBlockHit.nz * 0.015;
          a.vx = 0;
          a.vy = 0;
          a.vz = 0;
          a.stuck = true;
          a.hitBlockX = bestBlockHit.bx;
          a.hitBlockY = bestBlockHit.by;
          a.hitBlockZ = bestBlockHit.bz;
          a.hitBlockId = bestBlockHit.blockId;
          a.hitNormalX = bestBlockHit.nx;
          a.hitNormalY = bestBlockHit.ny;
          a.hitNormalZ = bestBlockHit.nz;
          a.wobbleTimer = 0.45;
          a.age = 0; // Fresh despawn timer once embedded

          callbacks.onHitBlock?.({
            arrow: a,
            blockX: bestBlockHit.bx,
            blockY: bestBlockHit.by,
            blockZ: bestBlockHit.bz,
            blockId: bestBlockHit.blockId,
            impactSpeed,
          });
          break;
        }

        // Advance cleanly and align nose along instantaneous velocity vector
        a.x = nextX;
        a.y = nextY;
        a.z = nextZ;
        const postSpeed = Math.hypot(a.vx, a.vy, a.vz);
        if (postSpeed > 0.25) {
          const ang = computeArrowAnglesFromVelocity(a.vx, a.vy, a.vz);
          a.yaw = ang.yaw;
          a.pitch = ang.pitch;
        }
      }

      if (removeArrow) {
        this.arrows.splice(i, 1);
      }
    }
  }
}
