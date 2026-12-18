/**
 * STORM CORE ENGINE — IMMUTABLE WORLD PERSISTENCE MANAGER
 *
 * Garante que qualquer mundo criado persista exatamente como foi gerado,
 * independentemente de futuras atualizações do jogo, ajustes de ruído ou mudanças de presets:
 *
 * 1. Blueprint Imutável de Criação (`ImmutableWorldBlueprint`):
 *    Congela permanentemente a seed, o preset geográfico, todos os parâmetros geográficos
 *    abstratos e as camadas do Superplano no instante da criação do mundo.
 *
 * 2. Persistência de Chunks Explorados em IndexedDB (`PersistedChunkData`):
 *    Assim que um chunk (cx, cz) é gerado pela primeira vez em um mundo, sua topografia
 *    e estratigrafia natural exata (surfaceY, blocos superficiais, subsolo, rocha matriz e flora)
 *    são salvas no banco IndexedDB do mundo. Carregamentos futuros usam os dados persistidos,
 *    impedindo que atualizações do gerador procedural alterem áreas já criadas.
 *
 * 3. Persistência Redundante de Blocos Modificados pelo Jogador (`localStorage` + `IndexedDB`):
 *    Todas as alterações feitas pelo próprio jogador (quebrar/colocar blocos, inventário,
 *    posição) são salvas em dupla camada (`localStorage` e `IndexedDB`), suportando
 *    construções massivas sem limite de 5MB do localStorage.
 */

import {
  AbstractGeographicParams,
  SuperflatConfig,
  WorldGenerationConfig,
  WorldGenerationPresetId,
  WorldSettings,
  buildWorldGenerationConfig,
  ensureWorldSettings,
} from './WorldSettings';

export const CURRENT_WORLD_GENERATOR_VERSION = 'storm-core-gen-1.0.0';
const DB_NAME = 'storm_core_world_persistence_v1';
const DB_VERSION = 1;
const STORE_WORLDS = 'worlds';
const STORE_CHUNKS = 'chunks';

export interface ImmutableWorldBlueprint {
  schemaVersion: number;
  generatorVersion: string;
  frozenAt: number;
  seed: number;
  presetId: WorldGenerationPresetId;
  isFlatMode: boolean;
  geographicParams: AbstractGeographicParams;
  superflatConfig: SuperflatConfig;
  seaLevelY: number;
  bedrockLevelY: number;
  initialSpawnPos?: { x: number; y: number; z: number };
}

/**
 * Dados naturais imutáveis de um chunk 64x64 (4096 colunas) persistidos após a 1ª geração.
 */
export interface PersistedChunkData {
  worldId: string;
  cx: number;
  cz: number;
  createdAt: number;
  generatorVersion: string;
  /** Alturas exatas da superfície para as 64x64 colunas (lz * 64 + lx) */
  surfaceY: Int16Array;
  /** ID do bloco superficial natural de cada coluna (64x64) */
  surfaceBlock: Uint16Array;
  /** ID do bloco subsuperficial natural de cada coluna (64x64) */
  subsurfaceBlock: Uint16Array;
  /** ID do bloco de subsolo natural de cada coluna (64x64) */
  subsoilBlock: Uint16Array;
  /** ID da rocha geológica profunda de cada coluna (64x64) */
  rockBlock: Uint16Array;
  /** ID da flora rasteira natural de cada coluna (64x64) */
  floraBlock: Uint16Array;
}

/**
 * Clona profundamente e congela um blueprint imutável de geração no momento da criação do mundo.
 */
export function createImmutableWorldBlueprint(
  seed: number,
  settings: WorldSettings,
  initialSpawnPos?: { x: number; y: number; z: number }
): ImmutableWorldBlueprint {
  const genConfig = buildWorldGenerationConfig(
    settings.worldPreset,
    settings.geographicParams,
    settings.superflatConfig
  );

  return {
    schemaVersion: 1,
    generatorVersion: CURRENT_WORLD_GENERATOR_VERSION,
    frozenAt: Date.now(),
    seed,
    presetId: genConfig.presetId,
    isFlatMode: genConfig.isFlatMode,
    geographicParams: JSON.parse(JSON.stringify(genConfig.geographicParams)),
    superflatConfig: JSON.parse(JSON.stringify(genConfig.superflatConfig)),
    seaLevelY: 0,
    bedrockLevelY: -64,
    initialSpawnPos: initialSpawnPos ? { ...initialSpawnPos } : undefined,
  };
}

/**
 * Extrai a configuração de geração do mundo priorizando SEMPRE o `immutableBlueprint`
 * gravado na criação do mundo, garantindo que nenhuma atualização futura do jogo
 * altere os parâmetros geográficos de um mundo existente.
 */
export function extractLockedWorldGenerationConfig(
  world?: {
    immutableBlueprint?: ImmutableWorldBlueprint;
    settings?: Partial<WorldSettings>;
  } | null
): WorldGenerationConfig {
  if (world?.immutableBlueprint) {
    const bp = world.immutableBlueprint;
    return {
      presetId: bp.presetId,
      isFlatMode: bp.isFlatMode,
      geographicParams: { ...bp.geographicParams },
      superflatConfig: { ...bp.superflatConfig },
    };
  }
  const ensured = ensureWorldSettings(world?.settings);
  return buildWorldGenerationConfig(
    ensured.worldPreset,
    ensured.geographicParams,
    ensured.superflatConfig
  );
}

/**
 * Impede que qualquer atualização de configurações (como salvar opções visuais ou restaurar padrões)
 * altere o preset geográfico, os parâmetros de terreno ou as camadas de um mundo já criado.
 */
export function lockWorldGenerationSettings(
  currentSettings: WorldSettings,
  blueprint?: ImmutableWorldBlueprint
): WorldSettings {
  if (!blueprint) return currentSettings;
  return {
    ...currentSettings,
    worldPreset: blueprint.presetId,
    geographicParams: JSON.parse(JSON.stringify(blueprint.geographicParams)),
    superflatConfig: JSON.parse(JSON.stringify(blueprint.superflatConfig)),
  };
}

const MAX_IN_MEMORY_PERSISTED_CHUNKS = 512;

class WorldPersistenceManagerImpl {
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private activeWorldId: string | null = null;
  private activeWorldChunks: Map<string, PersistedChunkData> = new Map();
  private pendingChunkWrites: Map<string, PersistedChunkData> = new Map();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private hydrationListeners: Set<() => void> = new Set();

  private enforceInMemoryChunkLimit(): void {
    if (this.activeWorldChunks.size <= MAX_IN_MEMORY_PERSISTED_CHUNKS) return;
    const worldPrefix = this.activeWorldId ? `${this.activeWorldId}:` : '';
    for (const key of this.activeWorldChunks.keys()) {
      if (this.activeWorldChunks.size <= MAX_IN_MEMORY_PERSISTED_CHUNKS) break;
      if (!this.pendingChunkWrites.has(`${worldPrefix}${key}`)) {
        this.activeWorldChunks.delete(key);
      }
    }
  }

  public getPersistedChunkCacheStats(): { count: number; pendingWrites: number; bytes: number } {
    return {
      count: this.activeWorldChunks.size,
      pendingWrites: this.pendingChunkWrites.size,
      bytes: this.activeWorldChunks.size * 49152,
    };
  }

  private openDatabase(): Promise<IDBDatabase | null> {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      return Promise.resolve(null);
    }
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve) => {
      try {
        const req = window.indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_WORLDS)) {
            db.createObjectStore(STORE_WORLDS, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(STORE_CHUNKS)) {
            const chunkStore = db.createObjectStore(STORE_CHUNKS, { keyPath: 'key' });
            chunkStore.createIndex('by_world', 'worldId', { unique: false });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => {
          console.warn('[WorldPersistenceManager] Falha ao abrir IndexedDB:', req.error);
          resolve(null);
        };
      } catch (e) {
        console.warn('[WorldPersistenceManager] Erro ao inicializar IndexedDB:', e);
        resolve(null);
      }
    });

    return this.dbPromise;
  }

  public onHydrated(listener: () => void): () => void {
    this.hydrationListeners.add(listener);
    return () => this.hydrationListeners.delete(listener);
  }

  private notifyHydrated(): void {
    for (const l of this.hydrationListeners) {
      try {
        l();
      } catch {}
    }
  }

  /**
   * Salva a lista completa de mundos no IndexedDB (além do localStorage) para garantir
   * que mesmo mundos com dezenas de milhares de blocos modificados pelo jogador nunca sejam truncados.
   */
  public async saveWorldsToIndexedDB(worlds: any[]): Promise<void> {
    const db = await this.openDatabase();
    if (!db) return;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_WORLDS, 'readwrite');
        const store = tx.objectStore(STORE_WORLDS);
        for (const w of worlds) {
          store.put(w);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  /**
   * Sincroniza e recupera mundos salvos no IndexedDB caso tenham mais modificações do jogador
   * ou caso o localStorage tenha atingido limite de cota.
   */
  public async loadWorldsFromIndexedDB(): Promise<any[]> {
    const db = await this.openDatabase();
    if (!db) return [];

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_WORLDS, 'readonly');
        const store = tx.objectStore(STORE_WORLDS);
        const req = store.getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  /**
   * Carrega em memória todos os chunks já gerados e persistidos para o mundo ativo.
   */
  public async activateWorld(worldId: string): Promise<number> {
    if (this.activeWorldId === worldId && this.activeWorldChunks.size > 0) {
      return this.activeWorldChunks.size;
    }

    await this.flushPendingChunks();
    this.activeWorldId = worldId;
    this.activeWorldChunks.clear();

    const db = await this.openDatabase();
    if (!db) return 0;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_CHUNKS, 'readonly');
        const store = tx.objectStore(STORE_CHUNKS);
        const index = store.index('by_world');
        const req = index.getAll(IDBKeyRange.only(worldId));

        req.onsuccess = () => {
          const rows = Array.isArray(req.result) ? req.result : [];
          for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            if (row && typeof row.cx === 'number' && typeof row.cz === 'number' && row.surfaceY) {
              const cKey = `${row.cx},${row.cz}`;
              this.activeWorldChunks.set(cKey, {
                worldId: row.worldId,
                cx: row.cx,
                cz: row.cz,
                createdAt: row.createdAt || Date.now(),
                generatorVersion: row.generatorVersion || CURRENT_WORLD_GENERATOR_VERSION,
                surfaceY:
                  row.surfaceY instanceof Int16Array
                    ? row.surfaceY
                    : new Int16Array(row.surfaceY),
                surfaceBlock:
                  row.surfaceBlock instanceof Uint16Array
                    ? row.surfaceBlock
                    : new Uint16Array(row.surfaceBlock),
                subsurfaceBlock:
                  row.subsurfaceBlock instanceof Uint16Array
                    ? row.subsurfaceBlock
                    : new Uint16Array(row.subsurfaceBlock),
                subsoilBlock:
                  row.subsoilBlock instanceof Uint16Array
                    ? row.subsoilBlock
                    : new Uint16Array(row.subsoilBlock),
                rockBlock:
                  row.rockBlock instanceof Uint16Array
                    ? row.rockBlock
                    : new Uint16Array(row.rockBlock),
                floraBlock:
                  row.floraBlock instanceof Uint16Array
                    ? row.floraBlock
                    : new Uint16Array(row.floraBlock),
              });
            }
          }
          this.notifyHydrated();
          resolve(this.activeWorldChunks.size);
        };
        req.onerror = () => resolve(0);
      } catch {
        resolve(0);
      }
    });
  }

  public getActiveWorldId(): string | null {
    return this.activeWorldId;
  }

  public getPersistedChunkCount(): number {
    return this.activeWorldChunks.size;
  }

  /**
   * Obtém o snapshot persistido de um chunk (cx, cz) do mundo ativo, se já tiver sido gerado antes.
   */
  public getPersistedChunk(cx: number, cz: number): PersistedChunkData | undefined {
    const key = `${cx},${cz}`;
    const existing = this.activeWorldChunks.get(key);
    if (existing) {
      this.activeWorldChunks.delete(key);
      this.activeWorldChunks.set(key, existing);
    }
    return existing;
  }

  /**
   * Consulta rápida O(1) para uma coluna global (wx, wz) caso o chunk correspondente já esteja persistido.
   * Usada pelo `procedural.ts` e `PlayerController.tsx` para garantir que a física e colisão na thread
   * principal respeitem 100% o terreno persistido.
   */
  public getPersistedColumnAt(
    wx: number,
    wz: number
  ): {
    surfaceY: number;
    surfaceBlock: number;
    subsurfaceBlock: number;
    subsoilBlock: number;
    rockBlock: number;
    floraBlock: number;
  } | null {
    const bx = Math.floor(wx);
    const bz = Math.floor(wz);
    const cx = Math.floor(bx / 64);
    const cz = Math.floor(bz / 64);
    const chunk = this.activeWorldChunks.get(`${cx},${cz}`);
    if (!chunk) return null;

    const lx = ((bx % 64) + 64) % 64;
    const lz = ((bz % 64) + 64) % 64;
    const colIdx = lz * 64 + lx;

    return {
      surfaceY: chunk.surfaceY[colIdx],
      surfaceBlock: chunk.surfaceBlock[colIdx],
      subsurfaceBlock: chunk.subsurfaceBlock[colIdx],
      subsoilBlock: chunk.subsoilBlock[colIdx],
      rockBlock: chunk.rockBlock[colIdx],
      floraBlock: chunk.floraBlock[colIdx],
    };
  }

  /**
   * Registra e agenda a gravação assíncrona em lote de um chunk recém-gerado no IndexedDB.
   * Nunca sobrescreve um chunk já existente no mundo (imutabilidade estrita pós-geração).
   */
  public recordGeneratedChunk(
    worldId: string,
    cx: number,
    cz: number,
    data: Omit<PersistedChunkData, 'worldId' | 'cx' | 'cz' | 'createdAt' | 'generatorVersion'>
  ): void {
    if (!worldId) return;
    if (this.activeWorldId !== worldId) {
      this.activeWorldId = worldId;
    }

    const cKey = `${cx},${cz}`;
    // Se o chunk já foi persistido anteriormente, jamais o sobrescreva
    if (this.activeWorldChunks.has(cKey)) {
      return;
    }

    const record: PersistedChunkData = {
      worldId,
      cx,
      cz,
      createdAt: Date.now(),
      generatorVersion: CURRENT_WORLD_GENERATOR_VERSION,
      surfaceY: data.surfaceY,
      surfaceBlock: data.surfaceBlock,
      subsurfaceBlock: data.subsurfaceBlock,
      subsoilBlock: data.subsoilBlock,
      rockBlock: data.rockBlock,
      floraBlock: data.floraBlock,
    };

    this.activeWorldChunks.set(cKey, record);
    this.pendingChunkWrites.set(`${worldId}:${cKey}`, record);
    this.enforceInMemoryChunkLimit();

    if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => {
        this.flushTimer = null;
        this.flushPendingChunks();
      }, 600);
    }
  }

  public async flushPendingChunks(): Promise<void> {
    if (this.pendingChunkWrites.size === 0) return;
    const batch = Array.from(this.pendingChunkWrites.entries());
    this.pendingChunkWrites.clear();

    const db = await this.openDatabase();
    if (!db) return;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_CHUNKS, 'readwrite');
        const store = tx.objectStore(STORE_CHUNKS);
        for (let i = 0; i < batch.length; i++) {
          const [key, rec] = batch[i];
          store.put({
            key,
            ...rec,
          });
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  /**
   * Remove permanentemente o mundo e seus chunks do IndexedDB apenas quando o próprio jogador
   * exclui o mundo na tela de seleção de mundos.
   */
  public async deleteWorldFromIndexedDB(worldId: string): Promise<void> {
    if (this.activeWorldId === worldId) {
      this.activeWorldChunks.clear();
      this.activeWorldId = null;
    }
    for (const k of Array.from(this.pendingChunkWrites.keys())) {
      if (k.startsWith(`${worldId}:`)) {
        this.pendingChunkWrites.delete(k);
      }
    }

    const db = await this.openDatabase();
    if (!db) return;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction([STORE_WORLDS, STORE_CHUNKS], 'readwrite');
        tx.objectStore(STORE_WORLDS).delete(worldId);

        const chunkStore = tx.objectStore(STORE_CHUNKS);
        const index = chunkStore.index('by_world');
        const keyReq = index.getAllKeys(IDBKeyRange.only(worldId));
        keyReq.onsuccess = () => {
          const keys = Array.isArray(keyReq.result) ? keyReq.result : [];
          for (let i = 0; i < keys.length; i++) {
            chunkStore.delete(keys[i]);
          }
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

export const WorldPersistenceManager = new WorldPersistenceManagerImpl();
