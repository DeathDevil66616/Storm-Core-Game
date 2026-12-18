import { AdaptivePerformanceManager } from '../utils/AdaptivePerformanceManager';
import { EngineRuntimeBridge } from '../engine/EngineRuntimeBridge';
import { AnimalTerrainCache } from './AnimalTerrainCache';

export interface CattleEntity {
  id: string;
  name: string;
  label?: string;
  kind: 'cattle';
  role: 'bull' | 'cow';
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  health: number;
  maxHealth: number;
  state: 'idle' | 'walking' | 'grazing' | 'fleeing' | 'dead';
  distance?: number;
}

export class CattleHerdManager {
  private static instance: CattleHerdManager;
  public entities: Map<string, CattleEntity> = new Map();
  private activeWorldId: string | null = null;
  private seq = 0;

  public static getInstance(): CattleHerdManager {
    if (!CattleHerdManager.instance) {
      CattleHerdManager.instance = new CattleHerdManager();
    }
    return CattleHerdManager.instance;
  }

  public resetForWorld(worldId?: string): void {
    this.activeWorldId = worldId ?? null;
    this.entities.clear();
  }

  public setPlayerKnockbackHandler(_handler: ((kx: number, ky: number, kz: number) => void) | null): void {}

  public raycastCattle(
    px: number,
    py: number,
    pz: number,
    dx: number,
    dy: number,
    dz: number,
    reach: number,
    checkBehind?: boolean
  ): { entity: CattleEntity; distance: number } | null {
    let closest: { entity: CattleEntity; distance: number } | null = null;
    let minDist = reach;
    for (const entity of this.entities.values()) {
      if (entity.state === 'dead') continue;
      const ex = entity.x - px;
      const ey = entity.y + 0.6 - py;
      const ez = entity.z - pz;
      const dist = Math.hypot(ex, ey, ez);
      if (dist > reach) continue;
      const dot = (ex * dx + ey * dy + ez * dz) / (dist || 1);
      if (dot > 0.65 || (checkBehind && dist < 2.5)) {
        if (dist < minDist) {
          minDist = dist;
          closest = { entity, distance: dist };
        }
      }
    }
    return closest;
  }

  public attackCattle(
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

  public spawnBullAt(x: number, y: number, z: number): CattleEntity {
    const id = `cattle_bull_${this.seq++}_${Math.random().toString(36).slice(2, 6)}`;
    const entity: CattleEntity = {
      id,
      name: 'Touro Selvagem',
      label: 'Touro',
      kind: 'cattle',
      role: 'bull',
      x,
      y,
      z,
      yaw: Math.random() * Math.PI * 2,
      pitch: 0,
      health: 24,
      maxHealth: 24,
      state: 'walking',
    };
    this.entities.set(id, entity);
    return entity;
  }

  public spawnCowAt(x: number, y: number, z: number): CattleEntity {
    const id = `cattle_cow_${this.seq++}_${Math.random().toString(36).slice(2, 6)}`;
    const entity: CattleEntity = {
      id,
      name: 'Vaca Pastora',
      label: 'Vaca',
      kind: 'cattle',
      role: 'cow',
      x,
      y,
      z,
      yaw: Math.random() * Math.PI * 2,
      pitch: 0,
      health: 18,
      maxHealth: 18,
      state: 'walking',
    };
    this.entities.set(id, entity);
    return entity;
  }

  public spawnHerdAt(x: number, y: number, z: number): void {
    this.spawnBullAt(x, y, z);
    this.spawnCowAt(x + 2, y, z + 1);
    this.spawnCowAt(x - 2, y, z - 1);
    this.spawnCowAt(x + 1.5, y, z - 2);
    this.spawnCowAt(x - 1.5, y, z + 2);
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
    if (this.entities.size === 0 || dt <= 0) return;
    const playerX = typeof pxOrPos === 'number' ? pxOrPos : (pxOrPos?.x ?? 0);
    const playerZ = typeof pxOrPos === 'number' ? (pz ?? 0) : (pxOrPos?.z ?? 0);
    const terrain = AnimalTerrainCache.getInstance();
    let slot = 0;
    for (const entity of this.entities.values()) {
      if (entity.state === 'dead') continue;
      const dx = entity.x - playerX;
      const dz = entity.z - playerZ;
      const distSq = dx * dx + dz * dz;
      const stride = AdaptivePerformanceManager.resolveEntityUpdateStride(slot++, distSq, distSq < 6400, true);
      if (stride <= 0) continue;
      const stepDt = Math.min(0.1, dt * stride);
      const speed = entity.state === 'fleeing' ? 2.6 : 0.7;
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
      if (res.blocked) entity.yaw += 1.5;
      entity.distance = Math.sqrt(distSq);
    }
  }
}
