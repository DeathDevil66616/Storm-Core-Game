import { AdaptivePerformanceManager } from '../utils/AdaptivePerformanceManager';
import { EngineRuntimeBridge } from '../engine/EngineRuntimeBridge';
import { AnimalTerrainCache } from './AnimalTerrainCache';

export interface BirdEntity {
  id: string;
  name: string;
  label?: string;
  kind: 'bird';
  role: 'songbird' | 'raptor';
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  health: number;
  maxHealth: number;
  state: 'perched' | 'flying' | 'circling' | 'dead';
  category?: string;
  namePt?: string;
  scientificName?: string;
  distance?: number;
}

export class BirdFlockManager {
  private static instance: BirdFlockManager;
  public entities: Map<string, BirdEntity> = new Map();
  private activeWorldId: string | null = null;
  private seq = 0;

  public static getInstance(): BirdFlockManager {
    if (!BirdFlockManager.instance) {
      BirdFlockManager.instance = new BirdFlockManager();
    }
    return BirdFlockManager.instance;
  }

  public resetForWorld(worldId?: string): void {
    this.activeWorldId = worldId ?? null;
    this.entities.clear();
  }

  public raycastBird(
    px: number,
    py: number,
    pz: number,
    dx: number,
    dy: number,
    dz: number,
    reach: number
  ): { entity: BirdEntity; distance: number } | null {
    let closest: { entity: BirdEntity; distance: number } | null = null;
    let minDist = reach;
    for (const entity of this.entities.values()) {
      if (entity.state === 'dead') continue;
      const ex = entity.x - px;
      const ey = entity.y - py;
      const ez = entity.z - pz;
      const dist = Math.hypot(ex, ey, ez);
      if (dist > reach) continue;
      const dot = (ex * dx + ey * dy + ez * dz) / (dist || 1);
      if (dot > 0.70) {
        if (dist < minDist) {
          minDist = dist;
          closest = { entity, distance: dist };
        }
      }
    }
    return closest;
  }

  public attackBird(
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
      entity.state = 'flying';
    }
  }

  public spawnSongbirdAt(x: number, y: number, z: number): BirdEntity {
    const id = `bird_${this.seq++}_${Math.random().toString(36).slice(2, 6)}`;
    const entity: BirdEntity = {
      id,
      name: 'Pássaro Silvestre',
      label: 'Pássaro',
      kind: 'bird',
      role: 'songbird',
      x,
      y,
      z,
      yaw: Math.random() * Math.PI * 2,
      pitch: 0,
      health: 4,
      maxHealth: 4,
      state: 'flying',
    };
    this.entities.set(id, entity);
    return entity;
  }

  public update(
    dt: number,
    pxOrPos?: number | { x: number; y: number; z: number },
    _py?: number,
    pz?: number
  ): void {
    if (EngineRuntimeBridge.getRenderSettings().maxEntities <= 0) {
      if (this.entities.size > 0) this.entities.clear();
      return;
    }
    const playerX = typeof pxOrPos === 'number' ? pxOrPos : (pxOrPos?.x ?? 0);
    const playerZ = typeof pxOrPos === 'number' ? (pz ?? 0) : (pxOrPos?.z ?? 0);
    const terrain = AnimalTerrainCache.getInstance();

    if (this.entities.size === 0 && pxOrPos !== undefined) {
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const r = 12 + (i % 3) * 10;
        const bx = playerX + Math.cos(a) * r;
        const bz = playerZ + Math.sin(a) * r;
        const { perchY } = terrain.getFastGroundAndCanopyY(bx, bz, i % 3 === 0);
        this.spawnSongbirdAt(bx, perchY + 4 + (i % 4), bz);
      }
    }

    if (dt <= 0 || this.entities.size === 0) return;
    let slot = 0;
    for (const entity of this.entities.values()) {
      if (entity.state === 'dead') continue;
      const dx = entity.x - playerX;
      const dz = entity.z - playerZ;
      const distSq = dx * dx + dz * dz;
      const stride = AdaptivePerformanceManager.resolveEntityUpdateStride(slot++, distSq, distSq < 6400, true);
      if (stride <= 0) continue;
      const stepDt = Math.min(0.1, dt * stride);
      entity.yaw += 0.45 * stepDt;
      entity.x += Math.cos(entity.yaw) * 3.2 * stepDt;
      entity.z += Math.sin(entity.yaw) * 3.2 * stepDt;
      entity.distance = Math.sqrt(distSq);
    }
  }
}
