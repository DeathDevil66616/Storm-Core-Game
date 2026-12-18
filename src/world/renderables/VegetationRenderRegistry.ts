/**
 * STORM CORE ENGINE — VEGETATION RENDER REGISTRY
 *
 * Central catalog mapping every botanical block ID & logical target (both ExtendedBlocks
 * and MinecraftBlocks) to its real-world 3D procedural geometry specification.
 */

import {
  VegetationRenderDefinition,
  SerializableVegetationDefinition,
} from './types';
import { TargetResolver } from '../content/TargetResolver';
import { TexturePipeline } from '../BlockMaterialArchitecture';
import { TILE, BLOCK_LIST, getBlock, getBlockId, isFloraBlock } from '../BlockRegistry';
import type { Procedural3DKind } from './Procedural3DFlora';

export class VegetationRenderRegistry {
  private static definitionsById = new Map<string, VegetationRenderDefinition>();
  private static definitionsByTarget = new Map<string, VegetationRenderDefinition>();
  private static definitionsByBlockId = new Map<number, VegetationRenderDefinition>();
  private static initialized = false;

  public static ensureInitialized(): void {
    if (this.initialized) return;
    this.initialized = true;

    this.registerStandardVegetationDefinitions();
  }

  public static registerDefinition(def: VegetationRenderDefinition): void {
    this.definitionsById.set(def.id, def);
    this.definitionsByTarget.set(def.target.toLowerCase(), def);

    if (def.blockId !== undefined) {
      this.definitionsByBlockId.set(def.blockId, def);
    }
  }

  public static getDefinition(id: string): VegetationRenderDefinition | undefined {
    this.ensureInitialized();
    return this.definitionsById.get(id);
  }

  public static getDefinitionByTarget(target: string): VegetationRenderDefinition | undefined {
    this.ensureInitialized();
    const cleanTarget = target.toLowerCase().trim();
    if (this.definitionsByTarget.has(cleanTarget)) {
      return this.definitionsByTarget.get(cleanTarget);
    }

    const resolved = TargetResolver.resolveTarget(cleanTarget, 'VEGETATION');
    if (resolved.canonicalTarget && this.definitionsByTarget.has(resolved.canonicalTarget.toLowerCase())) {
      return this.definitionsByTarget.get(resolved.canonicalTarget.toLowerCase());
    }

    return undefined;
  }

  public static getDefinitionByBlockId(blockId: number): VegetationRenderDefinition | undefined {
    this.ensureInitialized();
    return this.definitionsByBlockId.get(blockId);
  }

  public static resolveVegetationRender(
    targetOrBlockId: string | number
  ): VegetationRenderDefinition | null {
    this.ensureInitialized();

    if (typeof targetOrBlockId === 'number') {
      const def = this.getDefinitionByBlockId(targetOrBlockId);
      if (def && def.enabled) return def;
      return null;
    }

    const def = this.getDefinitionByTarget(targetOrBlockId);
    if (def && def.enabled) return def;

    return null;
  }

  public static getAllDefinitions(): VegetationRenderDefinition[] {
    this.ensureInitialized();
    return Array.from(this.definitionsById.values());
  }

  public static getWorkerSerializableDefinitions(): Record<number, SerializableVegetationDefinition> {
    this.ensureInitialized();
    const map: Record<number, SerializableVegetationDefinition> = {};

    for (const [blockId, def] of this.definitionsByBlockId.entries()) {
      if (!def.enabled) continue;

      const blkDef = getBlock(blockId) || (def.target ? getBlock(def.target) : undefined);
      let resolvedTile = def.textureReference.atlasTile ?? (blkDef ? blkDef.tileSide : 44);

      if (def.textureReference.target) {
        const resolved = TexturePipeline.resolveBlockFaceTexture(def.textureReference.target, 'side');
        if (resolved && resolved.atlasSlot !== undefined && resolved.asset) {
          resolvedTile = resolved.atlasSlot;
        }
      }

      map[blockId] = {
        id: def.id,
        target: def.target,
        blockId: def.blockId,
        geometryStrategy: def.geometryStrategy,
        geometryConfig: def.geometryConfig,
        tileId: resolvedTile,
        uvStrategy: def.uvStrategy.strategy,
        alphaMode: def.alphaMode,
        tintMultiplier: def.materialReference.tintMultiplier,
        transform: def.transform ? {
          offset: def.transform.offset,
          scale: def.transform.scale,
          rotationY: def.transform.rotationY,
        } : undefined,
      };
    }

    return map;
  }

  private static registerStandardVegetationDefinitions(): void {
    const fernTile = TILE.FERN ?? 44;
    const shortGrassTile = TILE.SHORT_GRASS ?? 42;
    const tallGrassTile = TILE.TALL_GRASS ?? 43;
    const deadBushTile = TILE.DEAD_BUSH ?? 46;
    const cactusTile = TILE.CACTUS_SIDE ?? 47;
    const sugarCaneTile = TILE.SUGAR_CANE ?? 49;
    const poppyTile = getBlock(184)?.tileSide ?? 193;
    const dandelionTile = getBlock(185)?.tileSide ?? 194;
    const orchidTile = getBlock(186)?.tileSide ?? 195;
    const alliumTile = getBlock(187)?.tileSide ?? 196;
    const azureTile = getBlock(188)?.tileSide ?? 197;
    const redTulipTile = getBlock(189)?.tileSide ?? 198;
    const orangeTulipTile = getBlock(190)?.tileSide ?? 199;
    const whiteTulipTile = getBlock(191)?.tileSide ?? 200;
    const pinkTulipTile = getBlock(192)?.tileSide ?? 201;
    const daisyTile = getBlock(193)?.tileSide ?? 202;
    const cornflowerTile = getBlock(194)?.tileSide ?? 203;
    const lilyValleyTile = getBlock(195)?.tileSide ?? 204;
    const brownMushroomTile = getBlock(169)?.tileSide ?? 205;
    const redMushroomTile = getBlock(170)?.tileSide ?? 206;
    const mossTile = getBlock(46)?.tileSide ?? 78;
    const lilyPadTile = getBlock(355)?.tileSide ?? 402;
    const pebbleTile = getBlock(112)?.tileSide ?? 146;
    const stumpTile = getBlock(282)?.tileSide ?? 234;

    const register3D = (
      id: string,
      target: string,
      blockId: number,
      pType: Procedural3DKind,
      _tileId: number,
      tintMultiplier: [number, number, number] = [1.0, 1.0, 1.0],
      species?: string,
      height?: number,
      isDry?: boolean
    ) => {
      if (!blockId || blockId <= 0) return;
      const tileId = 610;
      this.registerDefinition({
        id,
        target,
        blockId,
        geometryStrategy: 'PROCEDURAL_3D',
        geometryConfig: {
          procedural3DType: pType,
          flowerSpecies: species,
          height,
          isDry,
        },
        textureReference: {
          type: 'target',
          target,
          atlasTile: tileId,
        },
        uvStrategy: {
          strategy: 'ATLAS_TILE_UV',
          atlasTileId: tileId,
        },
        materialReference: {
          id: `mat_${id}`,
          alphaMode: 'CUTOUT',
          alphaCutoff: 0.45,
          doubleSided: true,
          roughness: 0.8,
          tintMultiplier,
          windSway: { enabled: true, intensity: pType === 'flower' || pType === 'grass' ? 0.3 : 0.15 },
        },
        alphaMode: 'CUTOUT',
        renderPipelineHint: 'TERRAIN_BATCH',
        fallbackHierarchy: {
          preferred: 'PROCEDURAL_3D',
          ultimate: 'VOXEL_FALLBACK',
        },
        enabled: true,
      });
    };

    // 1. FERNS
    register3D('veg_render_fern', 'vegetation:sc:fern', 38, 'fern', fernTile, [1.0, 1.0, 1.0], undefined, 0.48);
    register3D('veg_render_large_fern', 'vegetation:sc:large_fern', 39, 'fern', fernTile, [1.0, 1.0, 1.0], undefined, 0.70);
    register3D('veg_render_ground_fern', 'vegetation:sc:ground_fern', 196, 'fern', fernTile, [1.0, 1.02, 0.96], undefined, 0.42);
    register3D('veg_render_fern_patch', 'vegetation:sc:fern_patch', 200, 'fern', fernTile, [0.98, 1.02, 0.94], undefined, 0.52);
    register3D('veg_render_tropical_fern', 'vegetation:sc:tropical_fern', 296, 'fern', fernTile, [1.02, 1.06, 0.94], undefined, 0.64);

    // 2. GRASSES (ALL BIOMES — realistic non-neon tones)
    register3D('veg_render_short_grass', 'vegetation:sc:short_grass', 36, 'grass', shortGrassTile, [1.0, 1.0, 1.0], undefined, 0.36);
    register3D('veg_render_tall_grass', 'vegetation:sc:tall_grass', 37, 'grass', tallGrassTile, [1.0, 1.0, 1.0], undefined, 0.88);
    register3D('veg_render_wet_grass', 'vegetation:sc:wet_grass', 142, 'grass', shortGrassTile, [0.92, 1.04, 0.96], undefined, 0.44);
    register3D('veg_render_marsh_grass', 'vegetation:sc:marsh_grass', 143, 'grass', tallGrassTile, [0.94, 1.02, 0.92], undefined, 0.64);
    register3D('veg_render_swamp_grass', 'vegetation:sc:swamp_grass', 144, 'grass', shortGrassTile, [0.88, 0.98, 0.86], undefined, 0.46);
    register3D('veg_render_meadow_grass', 'vegetation:sc:meadow_grass', 173, 'grass', shortGrassTile, [1.02, 1.04, 0.95], undefined, 0.40);
    register3D('veg_render_prairie_grass', 'vegetation:sc:prairie_grass', 174, 'grass', tallGrassTile, [1.08, 1.02, 0.86], undefined, 0.58);
    register3D('veg_render_savanna_grass', 'vegetation:sc:savanna_grass', 175, 'grass', tallGrassTile, [1.14, 1.04, 0.78], undefined, 0.64, true);
    register3D('veg_render_dry_grass', 'vegetation:sc:dry_grass', 176, 'grass', shortGrassTile, [1.16, 1.04, 0.78], undefined, 0.38, true);
    register3D('veg_render_yellow_grass', 'vegetation:sc:yellow_grass', 177, 'grass', shortGrassTile, [1.18, 1.08, 0.76], undefined, 0.40, true);
    register3D('veg_render_coarse_grass', 'vegetation:sc:coarse_grass', 178, 'grass', tallGrassTile, [0.96, 1.02, 0.90], undefined, 0.52);
    register3D('veg_render_dense_grass', 'vegetation:sc:dense_grass', 179, 'grass', tallGrassTile, [0.94, 1.04, 0.92], undefined, 0.60);
    register3D('veg_render_fine_grass', 'vegetation:sc:fine_grass', 180, 'grass', shortGrassTile, [1.0, 1.04, 0.95], undefined, 0.34);
    register3D('veg_render_steppe_grass', 'vegetation:sc:steppe_grass', 181, 'grass', shortGrassTile, [1.10, 1.02, 0.82], undefined, 0.38, true);
    register3D('veg_render_alpine_grass', 'vegetation:sc:alpine_grass', 182, 'grass', shortGrassTile, [0.90, 1.04, 0.98], undefined, 0.30);
    register3D('veg_render_tundra_grass', 'vegetation:sc:tundra_grass', 183, 'grass', shortGrassTile, [0.92, 1.00, 0.92], undefined, 0.28, true);
    register3D('veg_render_tall_savanna_grass', 'vegetation:sc:tall_savanna_grass', 302, 'grass', tallGrassTile, [1.15, 1.05, 0.78], undefined, 0.74, true);
    register3D('veg_render_sparse_grass', 'vegetation:sc:sparse_grass', 303, 'grass', shortGrassTile, [1.04, 1.00, 0.88], undefined, 0.32);
    register3D('veg_render_dead_boreal_grass', 'vegetation:sc:dead_boreal_grass', 320, 'grass', shortGrassTile, [1.02, 0.96, 0.82], undefined, 0.35, true);
    register3D('veg_render_beach_grass', 'vegetation:sc:beach_grass', 333, 'grass', shortGrassTile, [1.12, 1.06, 0.84], undefined, 0.44);
    register3D('veg_render_dune_grass', 'vegetation:sc:dune_grass', 334, 'grass', shortGrassTile, [1.14, 1.06, 0.82], undefined, 0.48, true);
    register3D('veg_render_coastal_grass', 'vegetation:sc:coastal_grass', 337, 'grass', shortGrassTile, [1.04, 1.04, 0.88], undefined, 0.40);
    register3D('veg_render_salt_tolerant_grass', 'vegetation:sc:salt_tolerant_grass', 338, 'grass', shortGrassTile, [0.98, 1.02, 0.90], undefined, 0.38);
    register3D('veg_render_salt_marsh_grass', 'vegetation:sc:salt_marsh_grass', 339, 'grass', shortGrassTile, [0.96, 1.02, 0.86], undefined, 0.45);
    register3D('veg_render_seagrass', 'vegetation:sc:seagrass', 350, 'grass', shortGrassTile, [0.80, 1.12, 0.92], undefined, 0.56);
    register3D('veg_render_tall_seagrass', 'vegetation:sc:tall_seagrass', 351, 'grass', tallGrassTile, [0.78, 1.14, 0.92], undefined, 0.86);
    register3D('veg_render_water_grass', 'vegetation:sc:water_grass', 356, 'grass', shortGrassTile, [0.82, 1.10, 0.88], undefined, 0.48);

    // Alien / Dimensional Grasses
    register3D('veg_render_abyssal_short_grass', 'vegetation:sc:abyssal_short_grass', 1588, 'grass', shortGrassTile, [0.45, 0.95, 1.25], undefined, 0.44);
    register3D('veg_render_abyssal_medium_grass', 'vegetation:sc:abyssal_medium_grass', 1589, 'grass', shortGrassTile, [0.40, 1.05, 1.30], undefined, 0.72);
    register3D('veg_render_abyssal_tall_grass', 'vegetation:sc:abyssal_tall_grass', 1590, 'grass', tallGrassTile, [0.35, 1.15, 1.35], undefined, 1.08);
    register3D('veg_render_crimson_short_grass', 'vegetation:sc:crimson_short_grass', 1595, 'grass', shortGrassTile, [1.35, 0.45, 0.55], undefined, 0.44);
    register3D('veg_render_crimson_medium_grass', 'vegetation:sc:crimson_medium_grass', 1596, 'grass', shortGrassTile, [1.40, 0.40, 0.50], undefined, 0.72);
    register3D('veg_render_crimson_tall_grass', 'vegetation:sc:crimson_tall_grass', 1597, 'grass', tallGrassTile, [1.45, 0.35, 0.45], undefined, 1.08);

    // 3. EXTENDED FLOWERS & HERBS
    register3D('veg_render_wildflower', 'vegetation:sc:wildflower', 184, 'flower', poppyTile, [1.0, 1.0, 1.0], 'wildflower', 0.32);
    register3D('veg_render_meadow_flower', 'vegetation:sc:meadow_flower', 185, 'flower', dandelionTile, [1.0, 1.0, 1.0], 'meadow_flower', 0.28);
    register3D('veg_render_forest_flower', 'vegetation:sc:forest_flower', 186, 'flower', orchidTile, [1.0, 1.0, 1.0], 'forest_flower', 0.40);
    register3D('veg_render_tropical_flower', 'vegetation:sc:tropical_flower', 187, 'flower', alliumTile, [1.0, 1.0, 1.0], 'tropical_flower', 0.36);
    register3D('veg_render_alpine_flower', 'vegetation:sc:alpine_flower', 188, 'flower', azureTile, [1.0, 1.0, 1.0], 'alpine_flower', 0.26);
    register3D('veg_render_tundra_flower', 'vegetation:sc:tundra_flower', 189, 'flower', redTulipTile, [1.0, 1.0, 1.0], 'tundra_flower', 0.25);
    register3D('veg_render_desert_flower', 'vegetation:sc:desert_flower', 190, 'flower', orangeTulipTile, [1.0, 1.0, 1.0], 'desert_flower', 0.28);
    register3D('veg_render_prairie_flower', 'vegetation:sc:prairie_flower', 191, 'flower', whiteTulipTile, [1.0, 1.0, 1.0], 'prairie_flower', 0.38);
    register3D('veg_render_small_flower', 'vegetation:sc:small_flower', 192, 'flower', pinkTulipTile, [1.0, 1.0, 1.0], 'small_flower', 0.24);
    register3D('veg_render_flower_patch', 'vegetation:sc:flower_patch', 193, 'flower', daisyTile, [1.0, 1.0, 1.0], 'flower_patch', 0.28);
    register3D('veg_render_dense_flower_patch', 'vegetation:sc:dense_flower_patch', 194, 'flower', cornflowerTile, [1.0, 1.0, 1.0], 'dense_flower_patch', 0.32);
    register3D('veg_render_clover', 'vegetation:sc:clover', 195, 'flower', lilyValleyTile, [1.0, 1.0, 1.0], 'clover', 0.14);
    register3D('veg_render_wild_herb', 'vegetation:sc:wild_herb', 198, 'flower', daisyTile, [1.0, 1.0, 1.0], 'wild_herb', 0.25);
    register3D('veg_render_flower_meadow', 'vegetation:sc:flower_meadow', 199, 'flower', daisyTile, [1.0, 1.0, 1.0], 'flower_meadow', 0.30);
    register3D('veg_render_herb_patch', 'vegetation:sc:herb_patch', 201, 'fern', fernTile, [0.98, 1.04, 0.92], 'herb_patch', 0.38);
    register3D('veg_render_forest_understory', 'vegetation:sc:forest_understory', 202, 'fern', fernTile, [0.95, 1.02, 0.90], 'forest_understory', 0.46);
    register3D('veg_render_heath_flower', 'vegetation:sc:heath_flower', 216, 'flower', azureTile, [1.0, 1.0, 1.0], 'heath_flower', 0.30);
    register3D('veg_render_bromeliad', 'vegetation:sc:bromeliad', 299, 'flower', alliumTile, [1.0, 1.0, 1.0], 'bromeliad', 0.34);
    register3D('veg_render_low_herb', 'vegetation:sc:low_herb', 327, 'flower', daisyTile, [1.0, 1.0, 1.0], 'wild_herb', 0.22);
    register3D('veg_render_bioluminescent_flora', 'vegetation:sc:bioluminescent_flora', 1581, 'flower', poppyTile, [1.35, 0.72, 0.55], 'torchflower', 0.42);
    register3D('veg_render_alpine_herb', 'vegetation:sc:alpine_herb', 328, 'flower', azureTile, [1.0, 1.0, 1.0], 'alpine_flower', 0.24);

    // 4. CANES, CATTAILS, REEDS & CACTUS
    register3D('veg_render_dead_bush', 'vegetation:sc:dead_bush', 40, 'shrub', deadBushTile, [1.02, 0.96, 0.86], undefined, 0.54);
    register3D('veg_render_cactus', 'vegetation:sc:cactus', 41, 'cactus', cactusTile, [1.0, 1.0, 1.0], undefined, 0.96);
    register3D('veg_render_sugar_cane', 'vegetation:sc:sugar_cane', 42, 'cane', sugarCaneTile, [1.0, 1.0, 1.0], 'sugar_cane', 0.88);
    register3D('veg_render_reeds', 'vegetation:sc:reeds', 145, 'cane', sugarCaneTile, [1.0, 1.02, 0.96], 'sugar_cane', 0.92);
    register3D('veg_render_cattails', 'vegetation:sc:cattails', 146, 'cane', sugarCaneTile, [0.98, 1.04, 0.94], 'cattails', 0.96);
    register3D('veg_render_horsetail', 'vegetation:sc:horsetail', 197, 'cane', sugarCaneTile, [0.95, 1.04, 0.90], 'sugar_cane', 0.54);
    register3D('veg_render_marsh_plant', 'vegetation:sc:marsh_plant', 359, 'cane', sugarCaneTile, [0.96, 1.04, 0.92], 'cattails', 0.82);

    // Shrubs, bushes & young saplings
    const DRY_SHRUB_IDS = new Set([205, 206, 207]);
    for (let b = 203; b <= 217; b++) {
      if (b === 216) continue;
      const blkName = getBlock(b)?.name?.toLowerCase().replace(/\s+/g, '_') || `shrub_${b}`;
      if (b === 211) {
        register3D('veg_render_berry_shrub', 'vegetation:sc:berry_shrub', b, 'bush', deadBushTile, [1.0, 1.0, 1.0], 'sweet_berry_bush', 0.56);
      } else if (b === 215) {
        register3D('veg_render_heath', 'vegetation:sc:heath', b, 'bush', deadBushTile, [0.96, 1.0, 0.94], 'heath_bush', 0.46);
      } else if (DRY_SHRUB_IDS.has(b)) {
        register3D(`veg_render_dry_shrub_${b}`, `vegetation:sc:${blkName}`, b, 'shrub', deadBushTile, [1.0, 0.96, 0.88], blkName, 0.50, true);
      } else {
        register3D(`veg_render_dense_shrub_${b}`, `vegetation:sc:${blkName}`, b, 'bush', deadBushTile, [1.0, 1.0, 1.0], blkName, 0.54);
      }
    }
    register3D('veg_render_tropical_shrub', 'vegetation:sc:tropical_shrub', 297, 'bush', deadBushTile, [1.0, 1.04, 0.95], 'tropical_shrub', 0.58);
    register3D('veg_render_sapling_313', 'vegetation:sc:pine_sapling', 313, 'sapling', fernTile, [1.0, 1.0, 1.0], 'spruce_sapling', 0.68);
    register3D('veg_render_sapling_316', 'vegetation:sc:dwarf_conifer', 316, 'sapling', fernTile, [1.0, 1.0, 1.0], 'spruce_sapling', 0.62);
    register3D('veg_render_sapling_321', 'vegetation:sc:young_conifer', 321, 'sapling', fernTile, [1.0, 1.0, 1.0], 'spruce_sapling', 0.72);
    register3D('veg_render_sapling_331', 'vegetation:sc:dwarf_pine', 331, 'sapling', fernTile, [1.0, 1.0, 1.0], 'spruce_sapling', 0.58);
    register3D('veg_render_shrub_315', 'vegetation:sc:boreal_shrub', 315, 'bush', deadBushTile, [0.95, 1.02, 0.92], 'boreal_shrub', 0.52);
    const DRY_SCRUB_IDS = new Set([306, 308]);
    for (const b of [305, 306, 307, 308, 311, 322, 335, 336]) {
      const blkName = getBlock(b)?.name?.toLowerCase().replace(/\s+/g, '_') || `shrub_${b}`;
      const isDryScrub = DRY_SCRUB_IDS.has(b);
      register3D(
        `veg_render_shrub_${b}`,
        `vegetation:sc:${blkName}`,
        b,
        isDryScrub ? 'shrub' : 'bush',
        deadBushTile,
        [0.98, 1.0, 0.92],
        blkName,
        isDryScrub ? 0.48 : 0.52,
        isDryScrub
      );
    }
    for (const b of [279, 280, 281, 362]) {
      register3D(`veg_render_branch_${b}`, `vegetation:sc:branch_${b}`, b, 'shrub', deadBushTile, [0.96, 0.92, 0.85], undefined, 0.42);
    }

    // 5. MUSHROOMS & FUNGI
    register3D('veg_render_brown_mushroom', 'vegetation:sc:brown_mushroom', 169, 'mushroom', brownMushroomTile, [1.0, 1.0, 1.0], 'brown', 0.28);
    register3D('veg_render_red_mushroom', 'vegetation:sc:red_mushroom', 170, 'mushroom', redMushroomTile, [1.0, 1.0, 1.0], 'red', 0.30);
    register3D('veg_render_large_fungus', 'vegetation:sc:large_fungus', 171, 'mushroom', redMushroomTile, [1.0, 1.0, 1.0], 'brown', 0.42);
    register3D('veg_render_mushroom_cluster', 'vegetation:sc:mushroom_cluster', 172, 'mushroom', brownMushroomTile, [1.02, 1.0, 0.96], 'brown', 0.30);

    // 6. GROUND ORNAMENTS, MOSS, AQUATIC & STUMPS
    register3D('veg_render_moss_carpet', 'vegetation:sc:moss_carpet', 46, 'moss', mossTile, [0.95, 1.05, 0.88]);
    register3D('veg_render_peat_moss', 'vegetation:sc:peat_moss', 140, 'moss', mossTile, [0.90, 1.00, 0.82]);
    const mossIds = [57, 58, 59, 60, 62, 63, 64, 65, 158, 159, 160, 163, 164, 165, 166, 167, 168, 300, 317, 318, 323, 324, 329, 330];
    for (const b of mossIds) {
      register3D(`veg_render_moss_${b}`, `vegetation:sc:moss_${b}`, b, 'moss', mossTile, [0.96, 1.04, 0.88]);
    }

    register3D('veg_render_lily_pad', 'vegetation:sc:lily_pad', 355, 'lily_pad', lilyPadTile, [1.0, 1.0, 1.0]);
    register3D('veg_render_lily_pad_353', 'vegetation:sc:lily_pad_353', 353, 'lily_pad', lilyPadTile, [1.0, 1.0, 1.0]);
    register3D('veg_render_lily_pad_354', 'vegetation:sc:lily_pad_354', 354, 'lily_pad', lilyPadTile, [1.0, 1.0, 1.0]);
    for (const b of [348, 349, 352, 357, 358]) {
      register3D(`veg_render_aquatic_${b}`, `vegetation:sc:aquatic_${b}`, b, 'grass', shortGrassTile, [0.80, 1.10, 0.90], undefined, 0.62);
    }

    register3D('veg_render_pebbles', 'vegetation:sc:pebbles', 112, 'rock', pebbleTile, [1.0, 1.0, 1.0]);
    for (const b of [102, 103, 104, 105]) {
      register3D(`veg_render_rock_debris_${b}`, `vegetation:sc:rock_debris_${b}`, b, 'rock', pebbleTile, [1.0, 1.0, 1.0]);
    }
    for (let b = 1717; b <= 1732; b++) {
      register3D(`veg_render_ext_pebble_${b}`, `vegetation:sc:ext_pebble_${b}`, b, 'rock', pebbleTile, [1.0, 1.0, 1.0]);
    }
    for (let b = 1733; b <= 1744; b++) {
      register3D(`veg_render_ext_branch_${b}`, `vegetation:sc:ext_branch_${b}`, b, 'shrub', deadBushTile, [0.96, 0.90, 0.82], undefined, 0.38);
    }

    for (const b of [282, 283, 284, 285, 286, 287, 288, 363, 364]) {
      register3D(`veg_render_stump_${b}`, `vegetation:sc:stump_${b}`, b, 'stump', stumpTile, [1.0, 1.0, 1.0]);
    }

    // 7. MINECRAFT & REMAINING EXTENDED FLORA BLOCKS (Scan ALL BLOCK_LIST IDs including duplicate sc:* IDs!)
    const mcFlowerSpecs: Record<string, [string, number]> = {
      'poppy': ['poppy', 0.30],
      'dandelion': ['dandelion', 0.25],
      'golden_dandelion': ['golden_dandelion', 0.28],
      'blue_orchid': ['blue_orchid', 0.38],
      'allium': ['allium', 0.40],
      'azure_bluet': ['azure_bluet', 0.22],
      'red_tulip': ['red_tulip', 0.32],
      'orange_tulip': ['orange_tulip', 0.32],
      'white_tulip': ['white_tulip', 0.32],
      'pink_tulip': ['pink_tulip', 0.32],
      'oxeye_daisy': ['oxeye_daisy', 0.32],
      'cornflower': ['cornflower', 0.34],
      'lily_of_the_valley': ['lily_of_the_valley', 0.26],
      'wither_rose': ['wither_rose', 0.34],
      'torchflower': ['torchflower', 0.38],
      'torchflower_crop': ['torchflower', 0.28],
      'open_eyeblossom': ['open_eyeblossom', 0.32],
      'closed_eyeblossom': ['closed_eyeblossom', 0.28],
      'cactus_flower': ['cactus_flower', 0.24],
      'pink_petals': ['pink_petals', 0.14],
      'wildflowers': ['wildflowers', 0.16],
      'sunflower': ['sunflower', 1.08],
      'lilac': ['lilac', 0.88],
      'rose_bush': ['rose_bush', 0.80],
      'peony': ['peony', 0.72],
      'pitcher_plant': ['pitcher_plant', 0.62],
      'pitcher_crop': ['pitcher_plant', 0.44],
      'spore_blossom': ['spore_blossom', 0.42],
      'chorus_flower': ['allium', 0.48],
    };

    const mcExtraByName: Record<string, [Procedural3DKind, string | undefined, number, boolean?]> = {
      'short_grass': ['grass', undefined, 0.36, false],
      'tall_grass': ['grass', undefined, 0.88, false],
      'short_dry_grass': ['grass', undefined, 0.34, true],
      'tall_dry_grass': ['grass', undefined, 0.62, true],
      'seagrass': ['grass', undefined, 0.56, false],
      'tall_seagrass': ['grass', undefined, 0.86, false],
      'kelp': ['grass', undefined, 0.88, false],
      'wheat': ['grass', 'wheat', 0.50, true],
      'melon_stem': ['grass', 'melon_stem', 0.34, false],
      'pumpkin_stem': ['grass', 'pumpkin_stem', 0.34, false],
      'carrots': ['fern', 'carrots', 0.32, false],
      'potatoes': ['fern', 'potatoes', 0.36, false],
      'beetroot': ['fern', 'beetroot', 0.30, false],
      'fern': ['fern', undefined, 0.48, false],
      'large_fern': ['fern', undefined, 0.70, false],
      'broadleaf_vegetation': ['fern', 'broadleaf', 0.56, false],
      'banana_leaf': ['fern', 'banana_leaf', 0.68, false],
      'giant_leaf': ['fern', 'giant_leaf', 0.66, false],
      'dense_understory': ['fern', 'understory', 0.54, false],
      'spruce_understory': ['fern', 'understory', 0.46, false],
      'deadbush': ['shrub', 'dead_bush', 0.54, true],
      'dead_bush': ['shrub', 'dead_bush', 0.54, true],
      'hanging_root': ['shrub', 'hanging_root', 0.42, true],
      'scree_vegetation': ['shrub', 'scree', 0.36, true],
      'epiphyte': ['bush', 'epiphyte', 0.40, false],
      'sugar_cane': ['cane', 'sugar_cane', 0.88, false],
      'bamboo': ['cane', 'bamboo', 1.04, false],
      'bamboo_sapling': ['cane', 'bamboo', 0.56, false],
      'brown_mushroom': ['mushroom', 'brown', 0.28, false],
      'red_mushroom': ['mushroom', 'red', 0.30, false],
      'crimson_fungus': ['mushroom', 'red', 0.32, false],
      'waterlily': ['lily_pad', undefined, 0.05, false],
      'lily_pad': ['lily_pad', undefined, 0.05, false],
      'moss_carpet': ['moss', undefined, 0.04, false],
      'pale_moss_carpet': ['moss', undefined, 0.04, false],
      'leaf_litter': ['leaf_litter', undefined, 0.04, false],
      'big_dripleaf': ['dripleaf', 'big_dripleaf', 0.78, false],
      'small_dripleaf_block': ['dripleaf', 'small_dripleaf', 0.44, false],
      'azalea': ['bush', 'azalea', 0.56, false],
      'flowering_azalea': ['bush', 'flowering_azalea', 0.58, false],
      'bush': ['bush', 'bush', 0.48, false],
      'firefly_bush': ['bush', 'firefly_bush', 0.54, false],
      'sweet_berry_bush': ['bush', 'sweet_berry_bush', 0.54, false],
      'oak_sapling': ['sapling', 'oak_sapling', 0.62, false],
      'birch_sapling': ['sapling', 'birch_sapling', 0.64, false],
      'spruce_sapling': ['sapling', 'spruce_sapling', 0.66, false],
      'jungle_sapling': ['sapling', 'jungle_sapling', 0.68, false],
      'acacia_sapling': ['sapling', 'acacia_sapling', 0.62, false],
      'dark_oak_sapling': ['sapling', 'dark_oak_sapling', 0.60, false],
      'cherry_sapling': ['sapling', 'cherry_sapling', 0.64, false],
      'pale_oak_sapling': ['sapling', 'pale_oak_sapling', 0.62, false],
      'mangrove_propagule': ['sapling', 'mangrove_propagule', 0.58, false],
    };

    for (const b of BLOCK_LIST) {
      if (b.id <= 0 || b.id >= 2000) continue;
      if (this.definitionsByBlockId.has(b.id)) continue;
      if (!isFloraBlock(b.id)) continue;

      const n = b.name.toLowerCase().trim().replace(/\s+/g, '_');
      if (n.includes('spawn_') || b.id === 1586 || b.id === 1599) continue;

      const flSpec = mcFlowerSpecs[n];
      if (flSpec) {
        register3D(`veg_mc_${n}_${b.id}`, `vegetation:${b.identifier}#${b.id}`, b.id, 'flower', poppyTile, [1.0, 1.0, 1.0], flSpec[0], flSpec[1]);
        continue;
      }

      const exSpec = mcExtraByName[n];
      if (exSpec) {
        register3D(`veg_mc_${n}_${b.id}`, `vegetation:${b.identifier}#${b.id}`, b.id, exSpec[0], fernTile, [1.0, 1.0, 1.0], exSpec[1], exSpec[2], exSpec[3]);
        continue;
      }

      if (n.includes('sapling') || n.includes('propagule')) {
        register3D(`veg_auto_${n}_${b.id}`, `vegetation:${b.identifier}#${b.id}`, b.id, 'sapling', fernTile, [1.0, 1.0, 1.0], n, 0.62);
      } else if (n.includes('fern')) {
        register3D(`veg_auto_${n}_${b.id}`, `vegetation:${b.identifier}#${b.id}`, b.id, 'fern', fernTile, [1.0, 1.0, 1.0], n, n.includes('large') ? 0.70 : 0.48);
      } else if (n.includes('grass') || n.includes('vine') || n.includes('sprout') || n.includes('roots') || n.includes('seaweed') || n.includes('kelp')) {
        register3D(`veg_auto_${n}_${b.id}`, `vegetation:${b.identifier}#${b.id}`, b.id, 'grass', shortGrassTile, [1.0, 1.0, 1.0], n, 0.44, n.includes('dry'));
      } else if (n.includes('mushroom') || n.includes('fungus') || n.includes('wart') || n.includes('pickle')) {
        register3D(`veg_auto_${n}_${b.id}`, `vegetation:${b.identifier}#${b.id}`, b.id, 'mushroom', brownMushroomTile, [1.0, 1.0, 1.0], n.includes('red') || n.includes('crimson') ? 'red' : 'brown', 0.30);
      } else if (n.includes('bush') || n.includes('azalea') || n.includes('shrub') || n.includes('coral')) {
        const isDeadOrDry = n.includes('dead') || n.includes('dry') || n.includes('desert') || n.includes('thorn') || n.includes('scrub');
        const kind: Procedural3DKind = isDeadOrDry ? 'shrub' : 'bush';
        register3D(`veg_auto_${n}_${b.id}`, `vegetation:${b.identifier}#${b.id}`, b.id, kind, deadBushTile, [1.0, 1.0, 1.0], n, 0.50, isDeadOrDry);
      } else if (n.includes('moss') || n.includes('lichen')) {
        register3D(`veg_auto_${n}_${b.id}`, `vegetation:${b.identifier}#${b.id}`, b.id, 'moss', mossTile, [1.0, 1.0, 1.0], n);
      }
    }
  }
}
