export {
  EXPLOSIVE_HELLSTONE_ALL_IDS,
  pickExplosiveHellstoneVariant,
  INFERNO_CONFIG,
  INFERNO_BIOME_IDS,
  INFERNO_BIOMES,
  type InfernoBiomeId,
  type InfernoBiomeInfo,
  type InfernoIslandDescriptor,
  type InfernoColumnSample,
  type InfernoIslandFogSample,
  type CentralIslandStructureArchetype,
  type SafeInfernoDestination,
  type InfernoValidationTestResult,
  type InfernoValidationSuiteReport,
} from './inferno/InfernoConstantsAndBiomes';

export {
  clearInfernoColumnCache,
  getCentralIslandDescriptor,
  getIslandForCell,
  getMiniIslandForCell,
  getMiniVolcanoCellCandidate,
} from './inferno/InfernoNoiseAndIslands';

export { evaluateSkullFortressVoxel } from './inferno/SkullFortressBuilder';

export {
  getGreatBloodLakeCenterForIsland,
  getGiantVolcanoCenterForIsland,
} from './inferno/InfernoLakesAndEnvelope';

export {
  getInfernoIslandAt,
  getInfernoBiomeAt,
  sampleInfernoIslandFogAt,
  sampleInfernoColumn,
  evaluateInfernoVoxel,
  getProceduralInfernoFireDisplayY,
} from './inferno/InfernoSampler';

import { runInfernoValidationSuite } from './inferno/InfernoValidationSuite';
export {
  findSafeInfernoCentralIslandDestination,
  runInfernoValidationSuite,
} from './inferno/InfernoValidationSuite';

if (typeof window !== 'undefined') {
  (window as any).runInfernoValidationSuite = runInfernoValidationSuite;
}
