import { MaterialSoundArchetype } from './SoundEngine';

export type BlockSoundAction = 'break' | 'step' | 'place' | 'hit';

export type GameSoundEventCategory =
  | 'ambience'
  | 'liquids'
  | 'player'
  | 'items'
  | 'portals_explosions'
  | 'ui';

export type GameSoundEventId =
  | 'wind_overworld'
  | 'inferno_pressure_wind'
  | 'inferno_gust_pulse'
  | 'rain_ambient'
  | 'thunder_crack'
  | 'water_ambient'
  | 'underwater_ambient'
  | 'water_splash'
  | 'lava_ambient'
  | 'lava_pop'
  | 'blood_puddle_ambient'
  | 'blood_puddle_squelch'
  | 'fire_crackle'
  | 'fire_ignite'
  | 'portal_vortex'
  | 'portal_activate'
  | 'portal_teleport'
  | 'explosion'
  | 'item_pickup'
  | 'item_toss'
  | 'item_bounce'
  | 'player_jump'
  | 'player_land_heavy'
  | 'player_eat'
  | 'player_damage_hit'
  | 'player_damage_fall'
  | 'player_damage_fire'
  | 'player_damage_drown'
  | 'ui_click';

export interface GameSoundEventDef {
  id: GameSoundEventId;
  labelPt: string;
  descriptionPt: string;
  category: GameSoundEventCategory;
  isLoop: boolean;
}

export const GAME_SOUND_EVENTS: GameSoundEventDef[] = [
  // Ambience & Weather
  {
    id: 'inferno_pressure_wind',
    labelPt: 'Vento com Pressão Barométrica do Inferno',
    descriptionPt: 'Loop abissal de pressão térmica, vento sulfuroso e ressonância subterrânea do Inferno.',
    category: 'ambience',
    isLoop: true,
  },
  {
    id: 'inferno_gust_pulse',
    labelPt: 'Rajada Sísmica de Pressão do Inferno',
    descriptionPt: 'Pulso barométrico profundo disparado periodicamente nas cavernas do Inferno.',
    category: 'ambience',
    isLoop: false,
  },
  {
    id: 'wind_overworld',
    labelPt: 'Vento Atmosférico da Superfície',
    descriptionPt: 'Loop contínuo de vento nas planícies, vales e picos de montanha.',
    category: 'ambience',
    isLoop: true,
  },
  {
    id: 'rain_ambient',
    labelPt: 'Chuva Realista & Tempestade',
    descriptionPt: 'Loop acústico de gotas de chuva colidindo no solo, folhagens e água.',
    category: 'ambience',
    isLoop: true,
  },
  {
    id: 'thunder_crack',
    labelPt: 'Trovão & Descarga Atmosférica',
    descriptionPt: 'Estalo elétrico de raio seguido de estrondo acústico reverberante nas nuvens.',
    category: 'portals_explosions',
    isLoop: false,
  },

  // Liquids, Blood & Fire
  {
    id: 'lava_ambient',
    labelPt: 'Convecção de Lava & Magma (Ambiente)',
    descriptionPt: 'Loop denso de magma viscoso incandescente borbulhando e irradiando calor.',
    category: 'liquids',
    isLoop: true,
  },
  {
    id: 'lava_pop',
    labelPt: 'Estouro de Bolha de Magma / Lava',
    descriptionPt: 'Ruptura viscoelástica de bolha de gás vulcânico na crosta de magma.',
    category: 'liquids',
    isLoop: false,
  },
  {
    id: 'water_ambient',
    labelPt: 'Correnteza de Água & Rios (Ambiente)',
    descriptionPt: 'Loop hidrodinâmico de água corrente, cachoeiras e marés costeiras.',
    category: 'liquids',
    isLoop: true,
  },
  {
    id: 'underwater_ambient',
    labelPt: 'Submersão Subaquática Profunda',
    descriptionPt: 'Pressão hidrostática abafada quando a câmera está debaixo d’água.',
    category: 'liquids',
    isLoop: true,
  },
  {
    id: 'water_splash',
    labelPt: 'Mergulho & Respingo de Água',
    descriptionPt: 'Impacto hidrodinâmico, cavitação de bolhas de Minnaert e gotas ao entrar ou andar na água.',
    category: 'liquids',
    isLoop: false,
  },
  {
    id: 'blood_puddle_ambient',
    labelPt: 'Poça / Lago de Sangue (Ambiente)',
    descriptionPt: 'Loop viscoso e pulsante de poças e lagos de sangue.',
    category: 'liquids',
    isLoop: true,
  },
  {
    id: 'blood_puddle_squelch',
    labelPt: 'Pisar / Espirrar Poça de Sangue',
    descriptionPt: 'Sucção viscosa não-newtoniana ao pisar, quebrar ou tocar sangue e restos.',
    category: 'liquids',
    isLoop: false,
  },
  {
    id: 'fire_crackle',
    labelPt: 'Fogo & Tochas Crepitando (Ambiente)',
    descriptionPt: 'Loop de brasas estalando, chamas dançando e madeira queimando.',
    category: 'liquids',
    isLoop: true,
  },
  {
    id: 'fire_ignite',
    labelPt: 'Acender Fogo / Pederneira',
    descriptionPt: 'Faísca de sílex seguida de combustão súbita de ar quente.',
    category: 'liquids',
    isLoop: false,
  },

  // Portals & Explosions
  {
    id: 'portal_vortex',
    labelPt: 'Vórtice do Portal do Inferno (Ambiente)',
    descriptionPt: 'Loop harmônico dimensional emanado por portais ativos.',
    category: 'portals_explosions',
    isLoop: true,
  },
  {
    id: 'portal_activate',
    labelPt: 'Ativação de Portal Dimensional',
    descriptionPt: 'Ressonância monolítica ao despertar um portal para o Inferno.',
    category: 'portals_explosions',
    isLoop: false,
  },
  {
    id: 'portal_teleport',
    labelPt: 'Teletransporte entre Dimensões',
    descriptionPt: 'Dobra espacial ao atravessar o portal entre Superfície e Inferno.',
    category: 'portals_explosions',
    isLoop: false,
  },
  {
    id: 'explosion',
    labelPt: 'Explosão & Onda de Choque Sísmica',
    descriptionPt: 'Onda de choque supersônica seguida de estrondo sub-grave e queda de detritos.',
    category: 'portals_explosions',
    isLoop: false,
  },

  // 3D Dropped Items & Physics
  {
    id: 'item_pickup',
    labelPt: 'Coletar Bloco / Item 3D do Chão',
    descriptionPt: 'Toque tátil de mochila e micro-impacto físico ao recolher um bloco 3D.',
    category: 'items',
    isLoop: false,
  },
  {
    id: 'item_toss',
    labelPt: 'Jogar / Dropar Item 3D [Q]',
    descriptionPt: 'Impulso aerodinâmico ao arremessar um bloco ou item no mundo.',
    category: 'items',
    isLoop: false,
  },
  {
    id: 'item_bounce',
    labelPt: 'Quique Físico de Item 3D no Chão',
    descriptionPt: 'Colisão física elástica quando um bloco quebrado quica e assenta no solo.',
    category: 'items',
    isLoop: false,
  },

  // Player & Survival
  {
    id: 'player_jump',
    labelPt: 'Impulso de Pulo do Jogador',
    descriptionPt: 'Impulso plantar das botas contra o material do bloco sob os pés.',
    category: 'player',
    isLoop: false,
  },
  {
    id: 'player_land_heavy',
    labelPt: 'Pouso & Impacto no Chão',
    descriptionPt: 'Aterrissagem com transferência de peso proporcional à altura da queda.',
    category: 'player',
    isLoop: false,
  },
  {
    id: 'player_eat',
    labelPt: 'Comer / Mastigar Alimento',
    descriptionPt: 'Mastigação orgânica ao consumir alimentos no modo Sobrevivência.',
    category: 'player',
    isLoop: false,
  },
  {
    id: 'player_damage_hit',
    labelPt: 'Dano Físico / Impacto no Jogador',
    descriptionPt: 'Impacto corpóreo seco ao sofrer dano físico.',
    category: 'player',
    isLoop: false,
  },
  {
    id: 'player_damage_fall',
    labelPt: 'Dano de Queda Alta',
    descriptionPt: 'Impacto ósseo pesado ao cair de grande altitude.',
    category: 'player',
    isLoop: false,
  },
  {
    id: 'player_damage_fire',
    labelPt: 'Dano de Queimadura (Fogo / Lava)',
    descriptionPt: 'Chamuscar térmico imediato em contato com fogo ou magma.',
    category: 'player',
    isLoop: false,
  },
  {
    id: 'player_damage_drown',
    labelPt: 'Dano de Afogamento Subaquático',
    descriptionPt: 'Espasmo hidrostático e perda de ar debaixo d’água.',
    category: 'player',
    isLoop: false,
  },

  // UI
  {
    id: 'ui_click',
    labelPt: 'Clique Tátil de Interface / Inventário',
    descriptionPt: 'Micro-clique mecânico nítido ao interagir com botões e slots.',
    category: 'ui',
    isLoop: false,
  },
];

export interface CustomAudioEntry {
  key: string;
  fileName: string;
  mimeType: string;
  dataBase64: string;
  updatedAt: number;
}

export interface BlockAcousticOverride {
  blockId: number;
  archetypeOverride?: MaterialSoundArchetype;
  volumeMultiplier: number; // 0.2 .. 2.0 (default 1.0)
  pitchMultiplier: number; // 0.5 .. 1.8 (default 1.0)
  subBassMultiplier: number; // 0.3 .. 1.8 (default 1.0)
  gritMultiplier: number; // 0.3 .. 1.8 (default 1.0)
  resonanceMultiplier: number; // 0.3 .. 2.0 (default 1.0)
  pitchOffsetSemitones?: number;
}

export interface EventSoundOverride {
  eventId: GameSoundEventId;
  enabled: boolean;
  volumeMultiplier: number;
  pitchMultiplier: number;
}

const META_STORAGE_KEY = 'storm_core_custom_sound_studio_v2';
const IDB_NAME = 'storm_core_sound_studio_idb_v2';
const IDB_STORE = 'custom_audio_entries';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const clean = base64.includes(',') ? base64.split(',')[1] : base64;
  const binary = atob(clean);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

class CustomSoundManagerService {
  private blockOverrides = new Map<number, BlockAcousticOverride>();
  private eventOverrides = new Map<GameSoundEventId, EventSoundOverride>();
  private audioEntries = new Map<string, CustomAudioEntry>();
  private decodedCache = new Map<string, AudioBuffer>();
  private decodingInFlight = new Set<string>();
  private listeners = new Set<() => void>();
  private version = 1;
  private dbPromise: Promise<IDBDatabase | null> | null = null;

  constructor() {
    this.loadFromStorage();
    this.hydrateEntriesFromIdb();
  }

  public getVersion(): number {
    return this.version;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public clearAll(): void {
    this.blockOverrides.clear();
    this.eventOverrides.clear();
    this.audioEntries.clear();
    this.decodedCache.clear();
    this.decodingInFlight.clear();
    this.bumpVersionAndNotify();
  }

  private bumpVersionAndNotify(): void {
    this.version++;
    for (const fn of this.listeners) {
      try {
        fn();
      } catch {}
    }
  }

  private openIdb(): Promise<IDBDatabase | null> {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      return Promise.resolve(null);
    }
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve) => {
      try {
        const req = window.indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  private async hydrateEntriesFromIdb(): Promise<void> {
    const db = await this.openIdb();
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = req.result as CustomAudioEntry[];
        if (Array.isArray(list) && list.length > 0) {
          for (const item of list) {
            if (item && item.key && item.dataBase64) {
              this.audioEntries.set(item.key, item);
            }
          }
          this.bumpVersionAndNotify();
        }
      };
    } catch {}
  }

  private async putEntryToIdb(entry: CustomAudioEntry): Promise<void> {
    const db = await this.openIdb();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  private async deleteEntryFromIdb(key: string): Promise<void> {
    const db = await this.openIdb();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  private async clearAllIdb(): Promise<void> {
    const db = await this.openIdb();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  private loadFromStorage(): void {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(META_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.blockOverrides)) {
        for (const b of parsed.blockOverrides) {
          if (b && typeof b.blockId === 'number') {
            this.blockOverrides.set(b.blockId, b);
          }
        }
      }
      if (Array.isArray(parsed.eventOverrides)) {
        for (const e of parsed.eventOverrides) {
          if (e && typeof e.eventId === 'string') {
            this.eventOverrides.set(e.eventId as GameSoundEventId, e);
          }
        }
      }
    } catch {}
  }

  private saveToStorage(): void {
    if (typeof window === 'undefined') return;
    try {
      const data = {
        blockOverrides: Array.from(this.blockOverrides.values()),
        eventOverrides: Array.from(this.eventOverrides.values()),
      };
      localStorage.setItem(META_STORAGE_KEY, JSON.stringify(data));
    } catch {}
    this.bumpVersionAndNotify();
  }

  private ensureDecodedBuffer(ctx: AudioContext, key: string): AudioBuffer | null {
    const cached = this.decodedCache.get(key);
    if (cached) return cached;

    const entry = this.audioEntries.get(key);
    if (!entry || !entry.dataBase64) return null;

    if (!this.decodingInFlight.has(key)) {
      this.decodingInFlight.add(key);
      try {
        const ab = base64ToArrayBuffer(entry.dataBase64);
        ctx
          .decodeAudioData(ab.slice(0))
          .then((decoded) => {
            this.decodedCache.set(key, decoded);
            this.decodingInFlight.delete(key);
            this.bumpVersionAndNotify();
          })
          .catch(() => {
            this.decodingInFlight.delete(key);
          });
      } catch {
        this.decodingInFlight.delete(key);
      }
    }
    return null;
  }

  // ==========================================================================
  // BLOCK CUSTOM SOUNDS & ACOUSTIC OVERRIDES
  // ==========================================================================

  private makeBlockAudioKey(blockId: number, action: BlockSoundAction): string {
    return `block:${blockId}:${action}`;
  }

  public getBlockAcousticOverride(blockId: number): BlockAcousticOverride | undefined {
    return this.blockOverrides.get(blockId);
  }

  public setBlockAcousticOverride(
    blockId: number,
    partial: Partial<Omit<BlockAcousticOverride, 'blockId'>>
  ): void {
    const prev = this.blockOverrides.get(blockId) || {
      blockId,
      volumeMultiplier: 1.0,
      pitchMultiplier: 1.0,
      subBassMultiplier: 1.0,
      gritMultiplier: 1.0,
      resonanceMultiplier: 1.0,
    };
    const next: BlockAcousticOverride = {
      ...prev,
      ...partial,
    };
    this.blockOverrides.set(blockId, next);
    this.saveToStorage();
  }

  public getBlockCustomEntry(blockId: number, action: BlockSoundAction): CustomAudioEntry | undefined {
    return this.audioEntries.get(this.makeBlockAudioKey(blockId, action));
  }

  public getBlockCustomBuffer(
    ctx: AudioContext,
    blockId: number,
    action: BlockSoundAction
  ): AudioBuffer | null {
    return this.ensureDecodedBuffer(ctx, this.makeBlockAudioKey(blockId, action));
  }

  public async setBlockCustomSoundFromFile(
    blockId: number,
    action: BlockSoundAction,
    file: File
  ): Promise<void> {
    const ab = await file.arrayBuffer();
    await this.storeCustomAudioBuffer(
      this.makeBlockAudioKey(blockId, action),
      ab,
      file.name,
      file.type || 'audio/wav'
    );
  }

  public async setBlockCustomSoundFromBlob(
    blockId: number,
    action: BlockSoundAction,
    blob: Blob,
    label: string
  ): Promise<void> {
    const ab = await blob.arrayBuffer();
    await this.storeCustomAudioBuffer(
      this.makeBlockAudioKey(blockId, action),
      ab,
      label,
      blob.type || 'audio/webm'
    );
  }

  public async setBlockCustomSoundFromUrl(
    blockId: number,
    action: BlockSoundAction,
    url: string
  ): Promise<void> {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Falha ao baixar áudio da URL');
    const ab = await res.arrayBuffer();
    const shortName = url.split('/').pop()?.slice(0, 36) || 'Audio URL';
    await this.storeCustomAudioBuffer(
      this.makeBlockAudioKey(blockId, action),
      ab,
      shortName,
      res.headers.get('content-type') || 'audio/wav'
    );
  }

  public async removeBlockCustomSound(blockId: number, action: BlockSoundAction): Promise<void> {
    const key = this.makeBlockAudioKey(blockId, action);
    this.audioEntries.delete(key);
    this.decodedCache.delete(key);
    await this.deleteEntryFromIdb(key);
    this.bumpVersionAndNotify();
  }

  public async resetBlockAll(blockId: number): Promise<void> {
    this.blockOverrides.delete(blockId);
    for (const act of ['break', 'step', 'place', 'hit'] as BlockSoundAction[]) {
      const key = this.makeBlockAudioKey(blockId, act);
      this.audioEntries.delete(key);
      this.decodedCache.delete(key);
      await this.deleteEntryFromIdb(key);
    }
    this.saveToStorage();
  }

  public hasCustomBlockConfig(blockId: number): boolean {
    if (this.blockOverrides.has(blockId)) return true;
    for (const act of ['break', 'step', 'place', 'hit'] as BlockSoundAction[]) {
      if (this.audioEntries.has(this.makeBlockAudioKey(blockId, act))) return true;
    }
    return false;
  }

  public getCustomizedBlockIds(): number[] {
    const set = new Set<number>();
    for (const id of this.blockOverrides.keys()) set.add(id);
    for (const key of this.audioEntries.keys()) {
      if (key.startsWith('block:')) {
        const parts = key.split(':');
        const id = Number(parts[1]);
        if (Number.isFinite(id)) set.add(id);
      }
    }
    return Array.from(set).sort((a, b) => a - b);
  }

  // ==========================================================================
  // GAME & AMBIENT EVENT CUSTOM SOUNDS & OVERRIDES
  // ==========================================================================

  private makeEventAudioKey(eventId: GameSoundEventId): string {
    return `event:${eventId}`;
  }

  public getEventOverride(eventId: GameSoundEventId): EventSoundOverride | undefined {
    return this.eventOverrides.get(eventId);
  }

  public setEventOverride(
    eventId: GameSoundEventId,
    partial: Partial<Omit<EventSoundOverride, 'eventId'>>
  ): void {
    const prev = this.eventOverrides.get(eventId) || {
      eventId,
      enabled: true,
      volumeMultiplier: 1.0,
      pitchMultiplier: 1.0,
    };
    const next: EventSoundOverride = {
      ...prev,
      ...partial,
    };
    this.eventOverrides.set(eventId, next);
    this.saveToStorage();
  }

  public getEventCustomEntry(eventId: GameSoundEventId): CustomAudioEntry | undefined {
    return this.audioEntries.get(this.makeEventAudioKey(eventId));
  }

  public getEventCustomBuffer(ctx: AudioContext, eventId: GameSoundEventId): AudioBuffer | null {
    return this.ensureDecodedBuffer(ctx, this.makeEventAudioKey(eventId));
  }

  public async setEventCustomSoundFromFile(eventId: GameSoundEventId, file: File): Promise<void> {
    const ab = await file.arrayBuffer();
    await this.storeCustomAudioBuffer(
      this.makeEventAudioKey(eventId),
      ab,
      file.name,
      file.type || 'audio/wav'
    );
  }

  public async setEventCustomSoundFromBlob(
    eventId: GameSoundEventId,
    blob: Blob,
    label: string
  ): Promise<void> {
    const ab = await blob.arrayBuffer();
    await this.storeCustomAudioBuffer(
      this.makeEventAudioKey(eventId),
      ab,
      label,
      blob.type || 'audio/webm'
    );
  }

  public async setEventCustomSoundFromUrl(eventId: GameSoundEventId, url: string): Promise<void> {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Falha ao baixar áudio da URL');
    const ab = await res.arrayBuffer();
    const shortName = url.split('/').pop()?.slice(0, 36) || 'Audio URL';
    await this.storeCustomAudioBuffer(
      this.makeEventAudioKey(eventId),
      ab,
      shortName,
      res.headers.get('content-type') || 'audio/wav'
    );
  }

  public async removeEventCustomSound(eventId: GameSoundEventId): Promise<void> {
    const key = this.makeEventAudioKey(eventId);
    this.audioEntries.delete(key);
    this.decodedCache.delete(key);
    await this.deleteEntryFromIdb(key);
    this.bumpVersionAndNotify();
  }

  public async resetEvent(eventId: GameSoundEventId): Promise<void> {
    this.eventOverrides.delete(eventId);
    const key = this.makeEventAudioKey(eventId);
    this.audioEntries.delete(key);
    this.decodedCache.delete(key);
    await this.deleteEntryFromIdb(key);
    this.saveToStorage();
  }

  public hasCustomEventConfig(eventId: GameSoundEventId): boolean {
    return (
      this.eventOverrides.has(eventId) || this.audioEntries.has(this.makeEventAudioKey(eventId))
    );
  }

  public getCustomizedEventIds(): GameSoundEventId[] {
    const set = new Set<GameSoundEventId>();
    for (const id of this.eventOverrides.keys()) set.add(id);
    for (const key of this.audioEntries.keys()) {
      if (key.startsWith('event:')) {
        set.add(key.slice(6) as GameSoundEventId);
      }
    }
    return Array.from(set);
  }

  // ==========================================================================
  // STORAGE, DECODING, EXPORT & IMPORT
  // ==========================================================================

  private async storeCustomAudioBuffer(
    key: string,
    arrayBuffer: ArrayBuffer,
    fileName: string,
    mimeType: string
  ): Promise<void> {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const tempCtx = new AudioCtx();
    try {
      const decoded = await tempCtx.decodeAudioData(arrayBuffer.slice(0));
      this.decodedCache.set(key, decoded);
    } finally {
      try {
        await tempCtx.close();
      } catch {}
    }

    const entry: CustomAudioEntry = {
      key,
      fileName,
      mimeType,
      dataBase64: arrayBufferToBase64(arrayBuffer),
      updatedAt: Date.now(),
    };
    this.audioEntries.set(key, entry);
    await this.putEntryToIdb(entry);
    this.bumpVersionAndNotify();
  }

  public async resetAll(): Promise<void> {
    this.blockOverrides.clear();
    this.eventOverrides.clear();
    this.audioEntries.clear();
    this.decodedCache.clear();
    await this.clearAllIdb();
    this.saveToStorage();
  }

  public exportSoundPackJson(): string {
    const payload = {
      format: 'storm_core_sound_pack_v2',
      exportedAt: new Date().toISOString(),
      blockOverrides: Array.from(this.blockOverrides.values()),
      eventOverrides: Array.from(this.eventOverrides.values()),
      audioEntries: Array.from(this.audioEntries.values()),
    };
    return JSON.stringify(payload, null, 2);
  }

  public async importSoundPackJson(jsonText: string): Promise<{ importedCount: number }> {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Pacote inválido');
    }

    let importedCount = 0;

    if (Array.isArray(parsed.blockOverrides)) {
      for (const b of parsed.blockOverrides) {
        if (b && typeof b.blockId === 'number') {
          this.blockOverrides.set(b.blockId, b);
          importedCount++;
        }
      }
    }

    if (Array.isArray(parsed.eventOverrides)) {
      for (const e of parsed.eventOverrides) {
        if (e && typeof e.eventId === 'string') {
          this.eventOverrides.set(e.eventId as GameSoundEventId, e);
          importedCount++;
        }
      }
    }

    if (Array.isArray(parsed.audioEntries)) {
      for (const entry of parsed.audioEntries as CustomAudioEntry[]) {
        if (entry && entry.key && entry.dataBase64) {
          this.audioEntries.set(entry.key, entry);
          this.decodedCache.delete(entry.key);
          await this.putEntryToIdb(entry);
          importedCount++;
        }
      }
    }

    this.saveToStorage();
    return { importedCount };
  }
}

export const customSoundManager = new CustomSoundManagerService();
export const CustomSoundManager = customSoundManager;
