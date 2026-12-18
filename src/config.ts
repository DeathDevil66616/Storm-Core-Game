import {
  DEVICE_HARDWARE_CORES,
  DEVICE_MEMORY_GB,
  IS_MOBILE_DEVICE,
} from './utils/deviceProfile';

const logicalCores = DEVICE_HARDWARE_CORES;
const deviceMemoryGb = DEVICE_MEMORY_GB;

// Balance multi-core worker pool so main thread, physics, and mobile WebGL driver never starve
const desktopWorkers = Math.min(
  6,
  Math.max(2, logicalCores >= 6 ? logicalCores - 2 : Math.max(2, logicalCores - 1))
);
const optimalWorkers = IS_MOBILE_DEVICE ? Math.min(3, desktopWorkers) : desktopWorkers;

const baseCacheLimit =
  deviceMemoryGb >= 8 ? 96 : deviceMemoryGb >= 4 ? 64 : 36;
const optimalCacheLimit = IS_MOBILE_DEVICE
  ? Math.min(48, baseCacheLimit)
  : baseCacheLimit;

export const CONFIG = {
  CHUNK_SIZE: 64,
  DEFAULT_RENDER_DISTANCE: IS_MOBILE_DEVICE ? 5 : 6,
  MAX_RENDER_DISTANCE: 32,

  // Increased default block interaction reach distance (in blocks)
  REACH_DISTANCE: 8.5,

  // Hardware-adaptive worker pool to extract multi-core CPU performance without starving main thread
  MAX_WORKERS: optimalWorkers,
  HARDWARE_CORES: logicalCores,
  DEVICE_MEMORY_GB: deviceMemoryGb,

  // Adaptive Processing Budgets (scaled to worker pool & frame-time budget)
  MAX_TASKS_STARTED_PER_CYCLE: IS_MOBILE_DEVICE
    ? Math.max(3, optimalWorkers)
    : Math.max(4, optimalWorkers),
  MAX_MESHES_CREATED_PER_CYCLE: IS_MOBILE_DEVICE ? 2 : 3,
  FRAME_UPLOAD_BUDGET_MS: IS_MOBILE_DEVICE ? 1.8 : 2.5,

  // Hardware-scaled LRU cache limit for out-of-bounds chunks to avoid redundant worker regeneration
  CACHE_LIMIT: optimalCacheLimit,
};


