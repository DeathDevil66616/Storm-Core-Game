/**
 * STORM CORE ENGINE — BEDROCK TEXTURE INTERPRETER
 * 
 * Interpretador dedicado para Minecraft Bedrock Edition Resource Packs.
 * Trata nativamente:
 * - manifest.json (header, modules, dependencies, capabilities, subpacks)
 * - textures/terrain_texture.json (texture_data, paths, variants, weights, overlay_color)
 * - blocks.json (definição por bloco de faces: all, up, down, side, north, south, east, west, isotropic, sound)
 * - textures/flipbook_textures.json (flipbook_texture, atlas_tile, ticks_per_frame, frames, blend_frames)
 * - sons e definições adicionais do Bedrock
 */

import type { 
  DetectedResource, 
  BedrockTerrainTextureFile, 
  BedrockBlocksFile, 
  BedrockFlipbookEntry,
  BedrockBlockFaceTextures,
  BedrockTerrainTextureVariant
} from '../types';

export interface BedrockParsedFlipbook {
  flipbookTexturePath: string;
  atlasTile?: string;
  ticksPerFrame: number;
  frames?: number[];
  blendFrames: boolean;
  frameCount: number;
}

export interface BedrockParsedBlockFaceMap {
  all?: string;
  up?: string;
  down?: string;
  side?: string;
  north?: string;
  south?: string;
  east?: string;
  west?: string;
}

export interface BedrockParsedBlockMapping {
  bedrockBlockId: string;
  faces: BedrockParsedBlockFaceMap;
  sound?: string;
  isotropic?: boolean;
}

export class BedrockTextureInterpreter {
  /**
   * Constrói mapa de referências do terrain_texture.json.
   */
  public static parseTerrainTexture(
    terrainDef: BedrockTerrainTextureFile | undefined
  ): {
    keyToPaths: Map<string, string[]>;
    keyToVariants: Map<string, BedrockTerrainTextureVariant[]>;
  } {
    const keyToPaths = new Map<string, string[]>();
    const keyToVariants = new Map<string, BedrockTerrainTextureVariant[]>();

    if (!terrainDef || !terrainDef.texture_data) {
      return { keyToPaths, keyToVariants };
    }

    for (const [key, val] of Object.entries(terrainDef.texture_data)) {
      const lowerKey = key.toLowerCase().trim();
      const paths: string[] = [];
      const variants: BedrockTerrainTextureVariant[] = [];

      if (typeof val.textures === 'string') {
        paths.push(val.textures);
        variants.push({ path: val.textures, weight: 1 });
      } else if (Array.isArray(val.textures)) {
        for (const item of val.textures) {
          if (typeof item === 'string') {
            paths.push(item);
            variants.push({ path: item, weight: 1 });
          } else if (item && typeof item === 'object') {
            const p = (item as any).path || '';
            if (p) {
              paths.push(p);
              variants.push({
                path: p,
                weight: typeof (item as any).weight === 'number' ? (item as any).weight : 1,
                overlay_color: (item as any).overlay_color,
              });
            }
          }
        }
      } else if (typeof val.textures === 'object' && val.textures !== null) {
        const item = val.textures as any;
        const p = item.path || '';
        if (p) {
          paths.push(p);
          variants.push({
            path: p,
            weight: typeof item.weight === 'number' ? item.weight : 1,
            overlay_color: item.overlay_color,
          });
        }
      }

      keyToPaths.set(lowerKey, paths.filter(Boolean));
      keyToVariants.set(lowerKey, variants);
    }

    return { keyToPaths, keyToVariants };
  }

  /**
   * Constrói mapa de blocos a partir de blocks.json preservando todas as 6 faces cardinais.
   */
  public static parseBlocksJson(
    blocksDef: BedrockBlocksFile | undefined
  ): Map<string, BedrockParsedBlockMapping> {
    const result = new Map<string, BedrockParsedBlockMapping>();
    if (!blocksDef || typeof blocksDef !== 'object') return result;

    for (const [blockId, entry] of Object.entries(blocksDef)) {
      if (!entry || !entry.textures) continue;

      const faces: BedrockParsedBlockFaceMap = {};
      const texturesVal = entry.textures;

      if (typeof texturesVal === 'string') {
        faces.all = texturesVal;
        faces.side = texturesVal;
        faces.up = texturesVal;
        faces.down = texturesVal;
        faces.north = texturesVal;
        faces.south = texturesVal;
        faces.east = texturesVal;
        faces.west = texturesVal;
      } else if (typeof texturesVal === 'object') {
        const tObj = texturesVal as BedrockBlockFaceTextures;
        if (tObj.all) faces.all = tObj.all;
        if (tObj.up) faces.up = tObj.up;
        if (tObj.down) faces.down = tObj.down;
        if (tObj.side) faces.side = tObj.side;
        if (tObj.north) faces.north = tObj.north;
        if (tObj.south) faces.south = tObj.south;
        if (tObj.east) faces.east = tObj.east;
        if (tObj.west) faces.west = tObj.west;

        // Fallbacks de aliases Bedrock
        if (!faces.up && (tObj as any).top) faces.up = (tObj as any).top;
        if (!faces.down && (tObj as any).bottom) faces.down = (tObj as any).bottom;
        if (!faces.north && (tObj as any).front) faces.north = (tObj as any).front;
        if (!faces.south && (tObj as any).back) faces.south = (tObj as any).back;
        if (!faces.east && (tObj as any).right) faces.east = (tObj as any).right;
        if (!faces.west && (tObj as any).left) faces.west = (tObj as any).left;
      }

      result.set(blockId.toLowerCase().trim(), {
        bedrockBlockId: blockId,
        faces,
        sound: entry.sound,
        isotropic: typeof entry.isotropic === 'boolean' ? entry.isotropic : undefined,
      });
    }

    return result;
  }

  /**
   * Constrói mapa de flipbooks a partir de flipbook_textures.json.
   */
  public static parseFlipbooks(
    flipbookDefs: BedrockFlipbookEntry[] | undefined
  ): Map<string, BedrockParsedFlipbook> {
    const result = new Map<string, BedrockParsedFlipbook>();
    if (!flipbookDefs || !Array.isArray(flipbookDefs)) return result;

    for (const fb of flipbookDefs) {
      if (!fb.flipbook_texture) continue;
      const cleanPath = fb.flipbook_texture.toLowerCase().replace(/\\/g, '/');
      const stem = cleanPath.split('/').pop()?.replace(/\.png$/i, '');

      const parsed: BedrockParsedFlipbook = {
        flipbookTexturePath: cleanPath,
        atlasTile: fb.atlas_tile,
        ticksPerFrame: fb.ticks_per_frame || 2,
        frames: fb.frames,
        blendFrames: fb.blend_frames || false,
        frameCount: fb.frames?.length || 1,
      };

      result.set(cleanPath, parsed);
      result.set(cleanPath.replace(/\.png$/i, ''), parsed);
      if (stem) result.set(stem, parsed);
      if (fb.atlas_tile) result.set(fb.atlas_tile.toLowerCase(), parsed);
    }

    return result;
  }
}
