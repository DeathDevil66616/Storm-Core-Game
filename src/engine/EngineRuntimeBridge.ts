/**
 * STORM CORE ENGINE — DECOUPLED RUNTIME BRIDGE
 *
 * Provides pure, dependency-free runtime read/subscription adapters between
 * the world/rendering engine (`src/world/*`) and higher-level application state
 * (`src/store/*`), eliminating circular dependencies and UI-store coupling.
 */

export interface EngineWorldContext {
  id: string;
  seed: number;
  modifiedBlocks: Record<string, number>;
  floraClusters?: Record<string, [number, number, number, number]>;
  settings?: any;
  immutableBlueprint?: any;
}

export interface EngineRenderSettings {
  renderDistance: number;
  horizonDistance: number;
  greedyMeshingEnabled: boolean;
  lodDistanceFactor: number;
  distanceFogEnabled: boolean;
  distanceFogIntensity: number;
  textureResolution: 16 | 32 | 64;
  foliageMovementEnabled: boolean;
  waterMovementEnabled: boolean;
  antiAliasingEnabled: boolean;
  antiAliasingLevel: number;
  vegetationEnabled: boolean;
  grassDensity: number;
  distantVegetationDensity: number;
  maxEntities: number;
}

export interface EngineRuntimeProviders {
  getCurrentWorld: () => EngineWorldContext | null;
  getPlayerPosition: () => { x: number; y: number; z: number };
  getTimeOfDay: () => number;
  isWorldLoaded?: () => boolean;
  getRenderSettings: () => EngineRenderSettings;
  subscribeRenderSettings: (listener: () => void) => () => void;
}

const DEFAULT_RENDER_SETTINGS: EngineRenderSettings = {
  renderDistance: 8,
  horizonDistance: 44,
  greedyMeshingEnabled: true,
  lodDistanceFactor: 0.5,
  distanceFogEnabled: false,
  distanceFogIntensity: 0.0,
  textureResolution: 16,
  foliageMovementEnabled: false,
  waterMovementEnabled: true,
  antiAliasingEnabled: true,
  antiAliasingLevel: 2,
  vegetationEnabled: true,
  grassDensity: 1.0,
  distantVegetationDensity: 1.0,
  maxEntities: 80,
};

let providers: EngineRuntimeProviders = {
  getCurrentWorld: () => null,
  getPlayerPosition: () => ({ x: 0, y: 72, z: 0 }),
  getTimeOfDay: () => 0.35,
  isWorldLoaded: () => true,
  getRenderSettings: () => DEFAULT_RENDER_SETTINGS,
  subscribeRenderSettings: () => () => {},
};

const pendingRenderListeners = new Set<() => void>();
let boundRenderUnsubscribe: (() => void) | null = null;

export const EngineRuntimeBridge = {
  registerProviders(next: EngineRuntimeProviders): void {
    if (boundRenderUnsubscribe) {
      boundRenderUnsubscribe();
      boundRenderUnsubscribe = null;
    }
    providers = next;
    boundRenderUnsubscribe = providers.subscribeRenderSettings(() => {
      pendingRenderListeners.forEach((cb) => {
        try {
          cb();
        } catch {}
      });
    });
  },

  getCurrentWorld(): EngineWorldContext | null {
    try {
      return providers.getCurrentWorld();
    } catch {
      return null;
    }
  },

  getPlayerPosition(): { x: number; y: number; z: number } {
    try {
      return providers.getPlayerPosition();
    } catch {
      return { x: 0, y: 72, z: 0 };
    }
  },

  getTimeOfDay(): number {
    try {
      const t = providers.getTimeOfDay();
      return typeof t === 'number' && Number.isFinite(t) ? t : 0.35;
    } catch {
      return 0.35;
    }
  },

  isWorldLoaded(): boolean {
    try {
      return providers.isWorldLoaded ? providers.isWorldLoaded() : true;
    } catch {
      return true;
    }
  },

  getRenderSettings(): EngineRenderSettings {
    try {
      return providers.getRenderSettings();
    } catch {
      return DEFAULT_RENDER_SETTINGS;
    }
  },

  subscribeRenderSettings(listener: () => void): () => void {
    pendingRenderListeners.add(listener);
    return () => {
      pendingRenderListeners.delete(listener);
    };
  },
};
