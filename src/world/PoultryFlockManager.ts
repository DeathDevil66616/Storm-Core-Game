import { AdaptivePerformanceManager } from '../utils/AdaptivePerformanceManager';
import { EngineRuntimeBridge } from '../engine/EngineRuntimeBridge';
import { AnimalTerrainCache } from './AnimalTerrainCache';

export interface PoultryEntity {
  id: string;
  name: string;
  label?: string;
  kind: 'poultry';
  role: 'rooster' | 'hen';
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  health: number;
  maxHealth: number;
  state: 'idle' | 'walking' | 'pecking' | 'fleeing' | 'dead';
  distance?: number;
}

export class PoultryFlockManager {
  private static instance: PoultryFlockManager;
  public entities: Map<string, PoultryEntity> = new Map();
  private activeWorldId: string | null = null;
  private seq = 0;

  public static getInstance(): PoultryFlockManager {
    if (!PoultryFlockManager.instance) {
      PoultryFlockManager.instance = new PoultryFlockManager();
    }
    return PoultryFlockManager.instance;
  }

  public resetForWorld(worldId?: string): void {
    this.activeWorldId = worldId ?? null;
    this.entities.clear();
  }

  public setPlayerKnockbackHandler(_handler: ((kx: number, ky: number, kz: number) => void) | null): void {}

  public raycastPoultry(
    px: number,
    py: number,
    pz: number,
    dx: number,
    dy: number,
    dz: number,
    reach: number,
    checkBehind?: boolean
  ): { entity: PoultryEntity; distance: number } | null {
    let closest: { entity: PoultryEntity; distance: number } | null = null;
    let minDist = reach;
    for (const entity of this.entities.values()) {
      if (entity.state === 'dead') continue;
      const ex = entity.x - px;
      const ey = entity.y + 0.35 - py;
      const ez = entity.z - pz;
      const dist = Math.hypot(ex, ey, ez);
      if (dist > reach) continue;
      const dot = (ex * dx + ey * dy + ez * dz) / (dist || 1);
      if (dot > 0.65 || (checkBehind && dist < 2.0)) {
        if (dist < minDist) {
          minDist = dist;
          closest = { entity, distance: dist };
        }
      }
    }
    return closest;
  }

  public attackPoultry(
    id: string,
    damage: number,
    _fromX: number,
    _fromY: number,
    _fromZ: number
  ): void {
    const entity = this.entities.get(id);
    if (!entity || entity.state === 'dead') return;
    entity.health = Math.max(0, entity.health - damage);
    if (entity.health <= 0) {
      entity.state = 'dead';
    } else {
      entity.state = 'fleeing';
    }
  }

  public spawnRoosterAt(x: number, y: number, z: number): PoultryEntity {
    const id = `poultry_rooster_${this.seq++}_${Math.random().toString(36).slice(2, 6)}`;
    const entity: PoultryEntity = {
      id,
      name: 'Galo Real',
      label: 'Galo',
      kind: 'poultry',
      role: 'rooster',
      x,
      y,
      z,
      yaw: Math.random() * Math.PI * 2,
      pitch: 0,
      health: 8,
      maxHealth: 8,
      state: 'walking',
    };
    this.entities.set(id, entity);
    return entity;
  }

  public spawnHenAt(x: number, y: number, z: number): PoultryEntity {
    const id = `poultry_hen_${this.seq++}_${Math.random().toString(36).slice(2, 6)}`;
    const entity: PoultryEntity = {
      id,
      name: 'Galinha Caipira',
      label: 'Galinha',
      kind: 'poultry',
      role: 'hen',
      x,
      y,
      z,
      yaw: Math.random() * Math.PI * 2,
      pitch: 0,
      health: 6,
      maxHealth: 6,
      state: 'walking',
    };
    this.entities.set(id, entity);
    return entity;
  }

  public spawnFlockAt(x: number, y: number, z: number): void {
    this.spawnRoosterAt(x, y, z);
    this.spawnHenAt(x + 1.2, y, z + 0.8);
    this.spawnHenAt(x - 1.2, y, z - 0.8);
    this.spawnHenAt(x + 0.5, y, z - 1.2);
    this.spawnHenAt(x - 0.8, y, z + 1.4);
    this.spawnHenAt(x + 1.6, y, z - 0.4);
  }

  public update(
    dt: number,
    pxOrPos?: number | { x: number; y: number; z: number },
    py?: number,
    pz?: number
  ): void {
    if (EngineRuntimeBridge.getRenderSettings().maxEntities <= 0) {
      if (this.entities.size > 0) this.entities.clear();
      return;
    }
    const playerX = typeof pxOrPos === 'number' ? pxOrPos : (pxOrPos?.x ?? 0);
    const playerY = typeof pxOrPos === 'number' ? (py ?? 65) : (pxOrPos?.y ?? 65);
    const playerZ = typeof pxOrPos === 'number' ? (pz ?? 0) : (pxOrPos?.z ?? 0);
    if (this.entities.size === 0 && pxOrPos !== undefined) {
      this.spawnFlockAt(playerX + 10, playerY, playerZ - 8);
    }
    if (dt <= 0 || this.entities.size === 0) return;
    const terrain = AnimalTerrainCache.getInstance();
    let slot = 0;
    for (const entity of this.entities.values()) {
      if (entity.state === 'dead') continue;
      const dx = entity.x - playerX;
      const dz = entity.z - playerZ;
      const distSq = dx * dx + dz * dz;
      const stride = AdaptivePerformanceManager.resolveEntityUpdateStride(slot++, distSq, distSq < 4900, true);
      if (stride <= 0) continue;
      const stepDt = Math.min(0.1, dt * stride);
      const speed = entity.state === 'fleeing' ? 2.2 : 0.65;
      const res = terrain.stepGroundEntity(
        entity.x,
        entity.y,
        entity.z,
        Math.cos(entity.yaw) * speed,
        Math.sin(entity.yaw) * speed,
        stepDt
      );
      entity.x = res.x;
      entity.y = res.y;
      entity.z = res.z;
      if (res.blocked) entity.yaw += 1.6;
      entity.distance = Math.sqrt(distSq);
    }
  }
}
