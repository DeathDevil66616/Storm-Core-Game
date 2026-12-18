import { AdaptivePerformanceManager } from '../utils/AdaptivePerformanceManager';
import { EngineRuntimeBridge } from '../engine/EngineRuntimeBridge';
import { AnimalTerrainCache } from './AnimalTerrainCache';

export interface HorseEntity {
  id: string;
  name: string;
  label?: string;
  kind: 'horse';
  role: 'stallion' | 'mare';
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  health: number;
  maxHealth: number;
  isTamed: boolean;
  trust: number;
  maxTrust: number;
  state: 'idle' | 'walking' | 'trotting' | 'galloping' | 'fleeing' | 'dead';
  mountAnimProgress?: number;
  walkPhase?: number;
  gallopFactor?: number;
  rearProgress?: number;
  rearTimer?: number;
  petAnimTimer?: number;
  distance?: number;
}

export class HorseManager {
  private static instance: HorseManager;
  public entities: Map<string, HorseEntity> = new Map();
  public mountedHorseId: string | null = null;
  private activeWorldId: string | null = null;
  private seq = 0;

  public static getInstance(): HorseManager {
    if (!HorseManager.instance) {
      HorseManager.instance = new HorseManager();
    }
    return HorseManager.instance;
  }

  public resetForWorld(worldId?: string): void {
    this.activeWorldId = worldId ?? null;
    this.mountedHorseId = null;
    this.entities.clear();
  }

  public setPlayerKnockbackHandler(_handler: ((kx: number, ky: number, kz: number) => void) | null): void {}

  public dismountCurrentHorse(): void {
    if (this.mountedHorseId) {
      const h = this.entities.get(this.mountedHorseId);
      if (h) {
        h.state = 'idle';
      }
      this.mountedHorseId = null;
    }
  }

  public syncMountedHorseFromPlayer(
    idOrPx: string | number,
    hx: number,
    hy: number,
    hz: number,
    hYaw?: number,
    _hVx?: number,
    _hVy?: number,
    _hVz?: number,
    _moving?: boolean,
    _sprinting?: boolean,
    _onGround?: boolean,
    _delta?: number
  ): void {
    let entity: HorseEntity | undefined;
    let targetX = hx;
    let targetY = hy;
    let targetZ = hz;
    let targetYaw = hYaw ?? 0;

    if (typeof idOrPx === 'string') {
      entity = this.entities.get(idOrPx) || (this.mountedHorseId ? this.entities.get(this.mountedHorseId) : undefined);
    } else {
      entity = this.mountedHorseId ? this.entities.get(this.mountedHorseId) : undefined;
      targetX = idOrPx;
      targetY = hx;
      targetZ = hy;
      targetYaw = hz;
    }

    if (!entity) return;
    entity.x = targetX;
    entity.y = targetY;
    entity.z = targetZ;
    entity.yaw = targetYaw;
  }

  public getHorseById(id: string): HorseEntity | undefined {
    return this.entities.get(id);
  }

  public raycastHorse(
    px: number,
    py: number,
    pz: number,
    dx: number,
    dy: number,
    dz: number,
    reach: number,
    checkBehind?: boolean
  ): { entity: HorseEntity; distance: number } | null {
    let closest: { entity: HorseEntity; distance: number } | null = null;
    let minDist = reach;
    for (const entity of this.entities.values()) {
      if (entity.state === 'dead') continue;
      const ex = entity.x - px;
      const ey = entity.y + 1.0 - py;
      const ez = entity.z - pz;
      const dist = Math.hypot(ex, ey, ez);
      if (dist > reach) continue;
      const dot = (ex * dx + ey * dy + ez * dz) / (dist || 1);
      if (dot > 0.65 || (checkBehind && dist < 3.2)) {
        if (dist < minDist) {
          minDist = dist;
          closest = { entity, distance: dist };
        }
      }
    }
    return closest;
  }

  public petHorse(
    id: string,
    _fromX: number,
    _fromY: number,
    _fromZ: number
  ): void {
    const horse = this.entities.get(id);
    if (!horse || horse.state === 'dead') return;
    horse.trust = Math.min(horse.maxTrust, horse.trust + 25);
    if (horse.trust >= horse.maxTrust) {
      horse.isTamed = true;
    }
  }

  public mountHorse(id: string): HorseEntity | null {
    const horse = this.entities.get(id);
    if (!horse || horse.state === 'dead') return null;
    this.mountedHorseId = id;
    horse.isTamed = true;
    return horse;
  }

  public dismountHorse(): void {
    this.mountedHorseId = null;
  }

  public attackHorse(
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
      if (this.mountedHorseId === id) {
        this.mountedHorseId = null;
      }
    } else {
      entity.state = 'fleeing';
    }
  }

  public spawnSingleHorseAt(x: number, y: number, z: number): HorseEntity {
    const id = `horse_${this.seq++}_${Math.random().toString(36).slice(2, 6)}`;
    const isStallion = Math.random() > 0.5;
    const entity: HorseEntity = {
      id,
      name: isStallion ? 'Garanhão Puro-Sangue' : 'Égua Selvagem',
      label: isStallion ? 'Cavalo' : 'Égua',
      kind: 'horse',
      role: isStallion ? 'stallion' : 'mare',
      x,
      y,
      z,
      yaw: Math.random() * Math.PI * 2,
      pitch: 0,
      health: 30,
      maxHealth: 30,
      isTamed: false,
      trust: 20,
      maxTrust: 100,
      state: 'walking',
    };
    this.entities.set(id, entity);
    return entity;
  }

  public spawnHorseCoupleAt(x: number, y: number, z: number): void {
    this.spawnSingleHorseAt(x, y, z);
    this.spawnSingleHorseAt(x + 2.5, y, z + 2.0);
  }

  public update(
    dt: number,
    pxOrPos?: number | { x: number; y: number; z: number },
    py?: number,
    pz?: number
  ): void {
    const maxEntities = EngineRuntimeBridge.getRenderSettings().maxEntities;
    if (maxEntities <= 0) {
      if (this.mountedHorseId) this.dismountCurrentHorse();
      if (this.entities.size > 0) this.entities.clear();
      return;
    }

    const playerX = typeof pxOrPos === 'number' ? pxOrPos : (pxOrPos?.x ?? 0);
    const playerY = typeof pxOrPos === 'number' ? (py ?? 65) : (pxOrPos?.y ?? 65);
    const playerZ = typeof pxOrPos === 'number' ? (pz ?? 0) : (pxOrPos?.z ?? 0);
    const terrain = AnimalTerrainCache.getInstance();

    if (this.entities.size === 0 && pxOrPos !== undefined) {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const hx = playerX + Math.cos(a) * 24;
        const hz = playerZ + Math.sin(a) * 24;
        const hy = terrain.resolveSafeGroundY(hx, hz) ?? playerY;
        this.spawnHorseCoupleAt(hx, hy, hz);
      }
    }

    if (dt <= 0 || this.entities.size === 0) return;
    let slot = 0;
    for (const entity of this.entities.values()) {
      if (entity.state === 'dead' || entity.id === this.mountedHorseId) continue;
      const dx = entity.x - playerX;
      const dz = entity.z - playerZ;
      const distSq = dx * dx + dz * dz;
      const stride = AdaptivePerformanceManager.resolveEntityUpdateStride(slot++, distSq, distSq < 6400, true);
      if (stride <= 0) continue;
      const stepDt = Math.min(0.1, dt * stride);
      const speed = entity.state === 'fleeing' ? 4.2 : 1.1;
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
      if (res.blocked) entity.yaw += 1.3;
      entity.distance = Math.sqrt(distSq);
    }
  }
}
