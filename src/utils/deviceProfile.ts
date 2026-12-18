const hasWindow = typeof window !== 'undefined';
const hasNavigator = typeof navigator !== 'undefined';

const isCoarsePointer =
  hasWindow && Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);

const isMobileUserAgent =
  hasNavigator &&
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
    navigator.userAgent || ''
  );

export const IS_MOBILE_DEVICE: boolean = isCoarsePointer || isMobileUserAgent;

export const DEVICE_HARDWARE_CORES =
  hasNavigator && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 6;

export const DEVICE_MEMORY_GB =
  hasNavigator && (navigator as { deviceMemory?: number }).deviceMemory
    ? Number((navigator as { deviceMemory?: number }).deviceMemory)
    : 8;

export const DEVICE_PERF_PROFILE = {
  isMobile: IS_MOBILE_DEVICE,
  maxDpr: IS_MOBILE_DEVICE ? 1.15 : 1.75,
  allowHardwareMsaa: !IS_MOBILE_DEVICE,
  defaultRenderDistance: IS_MOBILE_DEVICE ? 5 : 7,
  defaultLodDistanceFactor: IS_MOBILE_DEVICE ? 0.65 : 0.5,
  defaultCloudsQuality: (IS_MOBILE_DEVICE ? 'fast' : 'realistic') as
    | 'fast'
    | 'realistic'
    | 'ultra',
  defaultGrassDensity: IS_MOBILE_DEVICE ? 0.55 : 0.9,
  defaultMaxEntities: IS_MOBILE_DEVICE ? 24 : 36,
  volumetricFogShells: IS_MOBILE_DEVICE ? 2 : 3,
  maxPointLights: IS_MOBILE_DEVICE ? 3 : 6,
  maxGrassDistance: IS_MOBILE_DEVICE ? 56 : 76,
  grassLod0Distance: IS_MOBILE_DEVICE ? 20 : 26,
  maxEnvRadius: IS_MOBILE_DEVICE ? 80 : 112,
  envCellBuildsPerFrame: IS_MOBILE_DEVICE ? 4 : 6,
  envFrameBudgetMs: IS_MOBILE_DEVICE ? 6.0 : 8.0,
  portalMaxHeight: IS_MOBILE_DEVICE ? 240 : 448,
  portalMinIntervalMs: IS_MOBILE_DEVICE ? 48 : 0,
  npcMaxRenderDistance: IS_MOBILE_DEVICE ? 68 : 96,
} as const;
