import { useCallback, useRef, useSyncExternalStore } from 'react';
import { bindEngineAndCrossDomainStores } from './store/bindEngineBridge';
import { useNavigationStore } from './store/navigationStore';
import { useChatStore } from './store/chatStore';
import { useInputStore } from './store/inputStore';
import { useSettingsStore } from './store/settingsStore';
import { useInventoryStore } from './store/inventoryStore';
import { usePlayerStore } from './store/playerStore';
import { useWorldStore } from './store/worldStore';
import type { Store } from './store/types';

// Initialize EngineRuntimeBridge and decoupled cross-domain adapters once at startup
bindEngineAndCrossDomainStores();

export {
  useNavigationStore,
  useChatStore,
  useInputStore,
  useSettingsStore,
  useInventoryStore,
  usePlayerStore,
  useWorldStore,
};

export type {
  World,
  DroppedItemEntity,
  ChatMessage,
  LookedAtBlockInfo,
  LookedAtAnimalInfo,
  SeatedFurnitureState,
  WardrobeModalTarget,
  GameScreenState,
  Store,
} from './store/types';

const domainStores = [
  useNavigationStore,
  useChatStore,
  useInputStore,
  useSettingsStore,
  useInventoryStore,
  usePlayerStore,
  useWorldStore,
] as const;

// Track per-key ownership so useStore.setState() dispatches updates straight to the owning domain store
const NAV_KEYS = new Set(Object.keys(useNavigationStore.getState()));
const CHAT_KEYS = new Set(Object.keys(useChatStore.getState()));
const INPUT_KEYS = new Set(Object.keys(useInputStore.getState()));
const SETTINGS_KEYS = new Set(Object.keys(useSettingsStore.getState()));
const INVENTORY_KEYS = new Set(Object.keys(useInventoryStore.getState()));
const PLAYER_KEYS = new Set(Object.keys(usePlayerStore.getState()));
const WORLD_KEYS = new Set(Object.keys(useWorldStore.getState()));

let cachedSnapshot: Store | null = null;

function rebuildMergedSnapshot(): Store {
  cachedSnapshot = {
    ...useNavigationStore.getState(),
    ...useChatStore.getState(),
    ...useInputStore.getState(),
    ...useSettingsStore.getState(),
    ...useInventoryStore.getState(),
    ...usePlayerStore.getState(),
    ...useWorldStore.getState(),
  };
  return cachedSnapshot;
}

export function getMergedStoreState(): Store {
  if (!bridgeSubscribed || !cachedSnapshot) {
    return rebuildMergedSnapshot();
  }
  return cachedSnapshot;
}

const mergedListeners = new Set<() => void>();
let bridgeSubscribed = false;

function ensureDomainListenersBound(): void {
  if (bridgeSubscribed) return;
  bridgeSubscribed = true;
  const notifyAll = () => {
    rebuildMergedSnapshot();
    mergedListeners.forEach((cb) => cb());
  };
  for (const ds of domainStores) {
    ds.subscribe(notifyAll);
  }
}

function subscribeMergedStore(listener: () => void): () => void {
  ensureDomainListenersBound();
  mergedListeners.add(listener);
  return () => {
    mergedListeners.delete(listener);
  };
}

function setMergedStoreState(
  partial: Partial<Store> | ((state: Store) => Partial<Store>)
): void {
  const cur = getMergedStoreState();
  const patch = typeof partial === 'function' ? partial(cur) : partial;
  if (!patch) return;

  const navPatch: Record<string, any> = {};
  const chatPatch: Record<string, any> = {};
  const inputPatch: Record<string, any> = {};
  const settingsPatch: Record<string, any> = {};
  const invPatch: Record<string, any> = {};
  const playerPatch: Record<string, any> = {};
  const worldPatch: Record<string, any> = {};

  for (const [k, v] of Object.entries(patch)) {
    if (NAV_KEYS.has(k)) navPatch[k] = v;
    else if (CHAT_KEYS.has(k)) chatPatch[k] = v;
    else if (INPUT_KEYS.has(k)) inputPatch[k] = v;
    else if (SETTINGS_KEYS.has(k)) settingsPatch[k] = v;
    else if (INVENTORY_KEYS.has(k)) invPatch[k] = v;
    else if (PLAYER_KEYS.has(k)) playerPatch[k] = v;
    else if (WORLD_KEYS.has(k)) worldPatch[k] = v;
  }

  if (Object.keys(navPatch).length > 0) useNavigationStore.setState(navPatch);
  if (Object.keys(chatPatch).length > 0) useChatStore.setState(chatPatch);
  if (Object.keys(inputPatch).length > 0) useInputStore.setState(inputPatch);
  if (Object.keys(settingsPatch).length > 0) useSettingsStore.setState(settingsPatch);
  if (Object.keys(invPatch).length > 0) useInventoryStore.setState(invPatch);
  if (Object.keys(playerPatch).length > 0) usePlayerStore.setState(playerPatch);
  if (Object.keys(worldPatch).length > 0) useWorldStore.setState(worldPatch);
}

/**
 * Compatibility facade over the 7 independent domain stores.
 * New/decoupled modules should import their exact domain store (`useInventoryStore`, `useSettingsStore`, etc.) directly.
 */
export function useStore<T = Store>(selector?: (state: Store) => T): T {
  const selRef = useRef(selector);
  selRef.current = selector;
  const cacheRef = useRef<{ state: Store; slice: T } | null>(null);

  const getSlice = useCallback(() => {
    const curState = getMergedStoreState();
    if (cacheRef.current && cacheRef.current.state === curState) {
      return cacheRef.current.slice;
    }
    const nextSlice = selRef.current
      ? selRef.current(curState)
      : (curState as unknown as T);
    cacheRef.current = { state: curState, slice: nextSlice };
    return nextSlice;
  }, []);

  return useSyncExternalStore(subscribeMergedStore, getSlice, getSlice);
}

useStore.getState = getMergedStoreState;
useStore.setState = setMergedStoreState;
useStore.subscribe = (listener: (state: Store, prevState: Store) => void) => {
  ensureDomainListenersBound();
  let prev = getMergedStoreState();
  const wrapper = () => {
    const next = getMergedStoreState();
    listener(next, prev);
    prev = next;
  };
  mergedListeners.add(wrapper);
  return () => {
    mergedListeners.delete(wrapper);
  };
};
