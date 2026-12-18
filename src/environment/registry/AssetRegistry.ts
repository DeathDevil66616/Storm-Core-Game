import {
  registerEnvironmentBlueprints,
  prewarmAllEnvironmentAssets,
  getAllRegisteredBlueprints,
  getCompiledEnvironmentAsset,
} from '../core/AssetFactory';
import type { CompiledEnvironmentAsset, EnvironmentAssetBlueprint, EnvironmentAssetCategory } from '../core/types';
import { GRASS_ASSETS } from '../Vegetation/Grass/grassAssets';
import { SHRUB_ASSETS } from '../Vegetation/Shrubs/shrubAssets';
import { FLOWER_ASSETS } from '../Vegetation/Flowers/flowerAssets';
import { MUSHROOM_ASSETS } from '../Vegetation/Mushrooms/mushroomAssets';
import { FERN_ASSETS } from '../Vegetation/Ferns/fernAssets';
import { CLOVER_ASSETS } from '../Vegetation/Clover/cloverAssets';
import { VINE_AND_MOSS_ASSETS } from '../Vegetation/Vines/vineAssets';
import { HOLLOW_LOG_ASSETS } from '../Forest/HollowLogs/hollowLogAssets';
import { FALLEN_TRUNK_ASSETS } from '../Forest/FallenTrunks/fallenTrunkAssets';
import { STUMP_ASSETS } from '../Forest/Stumps/stumpAssets';
import { BRANCH_ASSETS } from '../Forest/Branches/branchAssets';
import { FALLEN_LEAF_ASSETS } from '../Forest/FallenLeaves/fallenLeafAssets';
import { BIOME_GROUND_COVER_ASSETS } from '../GroundCover/biomeGroundCoverAssets';
import { DECORATION_ASSETS } from '../Decorations/decorationAssets';
import { SPECIAL_ASSETS } from '../Special/specialAssets';

export const ALL_ENVIRONMENT_BLUEPRINTS: EnvironmentAssetBlueprint[] = [
  ...GRASS_ASSETS,
  ...SHRUB_ASSETS,
  ...FLOWER_ASSETS,
  ...MUSHROOM_ASSETS,
  ...FERN_ASSETS,
  ...CLOVER_ASSETS,
  ...VINE_AND_MOSS_ASSETS,
  ...HOLLOW_LOG_ASSETS,
  ...FALLEN_TRUNK_ASSETS,
  ...STUMP_ASSETS,
  ...BRANCH_ASSETS,
  ...FALLEN_LEAF_ASSETS,
  ...BIOME_GROUND_COVER_ASSETS,
  ...DECORATION_ASSETS,
  ...SPECIAL_ASSETS,
];

let registryInitialized = false;

export function ensureEnvironmentRegistryInitialized(): void {
  if (registryInitialized) return;
  registerEnvironmentBlueprints(ALL_ENVIRONMENT_BLUEPRINTS);
  prewarmAllEnvironmentAssets();
  registryInitialized = true;
}

export function getRegisteredAssetIds(): string[] {
  ensureEnvironmentRegistryInitialized();
  return getAllRegisteredBlueprints().map((bp) => bp.id);
}

export function getAssetsByCategory(category: EnvironmentAssetCategory): CompiledEnvironmentAsset[] {
  ensureEnvironmentRegistryInitialized();
  const out: CompiledEnvironmentAsset[] = [];
  for (const bp of getAllRegisteredBlueprints()) {
    if (bp.category === category) {
      const compiled = getCompiledEnvironmentAsset(bp.id);
      if (compiled) out.push(compiled);
    }
  }
  return out;
}

export function getAssetsByBiome(biomeId: string): CompiledEnvironmentAsset[] {
  ensureEnvironmentRegistryInitialized();
  const out: CompiledEnvironmentAsset[] = [];
  for (const bp of getAllRegisteredBlueprints()) {
    if (bp.biomes.includes(biomeId)) {
      const compiled = getCompiledEnvironmentAsset(bp.id);
      if (compiled) out.push(compiled);
    }
  }
  return out;
}
