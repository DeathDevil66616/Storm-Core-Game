import { BlockDef, BLOCK_DEFS, BLOCK_LIST, getBlockPrimaryColor, getBlockLightEmission, registerCustomBlocks } from './BlockRegistry';
import { extractTileDataUrl, restoreOriginalTileTexture, setAtlasTileCustomTexture, allocateDedicatedBlockTile, setBlockCustomIcon } from './TextureAtlas';
import { VOXEL_REFERENCE_UNITS, normalizeVoxelBox } from './BlockStandards';
import { RenderableRegistry } from './renderables/RenderableRegistry';
import { TexturePackCustomModelRegistry } from './texturePacks/TexturePackCustomModelRegistry';
import { MEDIEVAL_FURNITURE_BLOCKS } from './MedievalFurniture';
import JSZip from 'jszip';

export interface CustomBoxElement {
  id: string;
  name: string;
  // Coordinates in Blockbench grid scale (0 to 16, where 16 is 1.0 block unit)
  from: [number, number, number]; // [x, y, z] min
  to: [number, number, number];   // [x, y, z] max
  tileId: number;                // Atlas tile index
  colorHex: string;              // Hex tint (e.g. #ffffff)
  rMult: number;                 // Color multiplier Red (0.1 - 3.0)
  gMult: number;                 // Color multiplier Green
  bMult: number;                 // Color multiplier Blue
  visible: boolean;
  omitBottom?: boolean;
}

export interface CustomBlockRecord {
  id: number;
  identifier: string;            // e.g. "sc:storm_crystal"
  name: string;                  // e.g. "Cristal da Tempestade"
  category: 'Terrain' | 'Stone' | 'Wood' | 'Foliage' | 'Nature' | 'Utility' | 'Custom';
  isSolidCollision: boolean;     // Whether player collides
  isFlora: boolean;              // True for plants, flowers, non-cube decor
  lightLevel: number;            // 0 - 15
  primaryColor: string;          // Hex for inventory & handheld item
  tileTop: number;
  tileBottom: number;
  tileSide: number;
  customTextureUrl?: string;     // 64x64 PNG / Data URL for custom painted texture (Side / Main)
  customTopTextureUrl?: string;  // Optional top texture
  customBottomTextureUrl?: string; // Optional bottom texture
  customIconUrl?: string;        // Dedicated custom icon for inventory/HUD
  fileExtension?: string;        // e.g. ".bbmodel", ".zip", ".json", ".geo.json"
  boxes: CustomBoxElement[];
  createdAt: number;
  updatedAt: number;
  isModifiedOriginal?: boolean;  // Overrides an original game block
  originalDefBackup?: {
    name: string;
    tileTop: number;
    tileBottom: number;
    tileSide: number;
    category: string;
    isSolidCollision: boolean;
    isFlora: boolean;
    primaryColor: string;
  };
}

export interface SerializedBox {
  rx0: number;
  rx1: number;
  ry0: number;
  ry1: number;
  rz0: number;
  rz1: number;
  tileId: number;
  rMult: number;
  gMult: number;
  bMult: number;
  omitBottom?: boolean;
}

const STORAGE_KEY = 'storm_core_creator_blocks_v1';

/**
 * Loads all saved custom or edited blocks from localStorage.
 */
export function loadAllCustomBlocks(): CustomBlockRecord[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch (err) {
    console.warn('[StormCoreCreator] Failed to load custom blocks from storage:', err);
    return [];
  }
}

let cachedSerializedModels: Record<number, SerializedBox[]> | null = null;

/**
 * Saves or updates a custom block record in localStorage.
 */
export function saveCustomBlockRecord(block: CustomBlockRecord): void {
  cachedSerializedModels = null;
  const all = loadAllCustomBlocks();
  const existingIdx = all.findIndex(b => b.id === block.id);
  const toSave: CustomBlockRecord = {
    ...block,
    updatedAt: Date.now(),
  };

  if (existingIdx >= 0) {
    all[existingIdx] = toSave;
  } else {
    all.push(toSave);
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch (err) {
    console.error('[StormCoreCreator] Failed to save custom block:', err);
  }
}

/**
 * Deletes a custom block by ID from localStorage.
 */
export function deleteCustomBlockRecord(id: number): void {
  cachedSerializedModels = null;
  const all = loadAllCustomBlocks();
  const filtered = all.filter(b => b.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
  } catch (err) {
    console.error('[StormCoreCreator] Failed to delete custom block:', err);
  }
}

/**
 * Generates the next available custom block ID (>= 3000).
 */
export function getNextAvailableCustomId(): number {
  const all = loadAllCustomBlocks();
  const existingCustomIds = new Set(all.map(b => b.id));
  let candidate = 3000;
  while (BLOCK_DEFS[candidate] !== undefined || existingCustomIds.has(candidate)) {
    candidate++;
  }
  return candidate;
}

/**
 * Converts 0..16 grid box coordinates into 0..1 normalized box coordinates for rendering.
 */
export function boxElementToSerializedBox(box: CustomBoxElement): SerializedBox {
  const norm = normalizeVoxelBox(box.from, box.to);
  const rx0 = norm.minX;
  const rx1 = norm.maxX;
  const ry0 = norm.minY;
  const ry1 = norm.maxY;
  const rz0 = norm.minZ;
  const rz1 = norm.maxZ;

  return {
    rx0,
    rx1,
    ry0,
    ry1,
    rz0,
    rz1,
    tileId: box.tileId ?? 3,
    rMult: box.rMult ?? 1.0,
    gMult: box.gMult ?? 1.0,
    bMult: box.bMult ?? 1.0,
    omitBottom: box.omitBottom ?? (ry0 === 0),
  };
}

/**
 * Converts all boxes of custom blocks into a lightweight dictionary for chunk meshing.
 */
export function getSerializedCustomModelsMap(): Record<number, SerializedBox[]> {
  const records = loadAllCustomBlocks();
  const result: Record<number, SerializedBox[]> = {};

  for (const rec of records) {
    if (!rec.boxes || rec.boxes.length === 0) continue;
    const activeBoxes = rec.boxes
      .filter(b => b.visible)
      .map(boxElementToSerializedBox);
    if (activeBoxes.length > 0) {
      result[rec.id] = activeBoxes;

      // Sincronizar com RenderableRegistry oficial do Storm Core
      const customModel = RenderableRegistry.convertBoxesToCustomModel(
        `custom_model_${rec.id}`,
        rec.name,
        activeBoxes
      );
      RenderableRegistry.registerCustomModel(customModel);
      RenderableRegistry.registerVegetation({
        id: rec.identifier,
        blockId: rec.id,
        name: rec.name,
        renderType: 'CUSTOM_MODEL',
        modelId: customModel.id,
        customModel,
        enabled: true,
        collision: rec.isSolidCollision,
        proceduralFallbackId: 'flower',
      });
    }
  }

  // Mesclar modelos 3D customizados ativos provenientes de pacotes de textura
  const packModels = TexturePackCustomModelRegistry.getActiveWorkerModels();
  for (const [blkIdStr, boxes] of Object.entries(packModels)) {
    const blkId = Number(blkIdStr);
    if (!result[blkId]) {
      result[blkId] = boxes;
    }
  }

  // Mesclar modelos 3D dos Moveis Medievais Esculpidos
  for (const [blkIdStr, furn] of Object.entries(MEDIEVAL_FURNITURE_BLOCKS)) {
    const blkId = Number(blkIdStr);
    if (!result[blkId] && furn.archetype.boxes.length > 0) {
      result[blkId] = furn.archetype.boxes;
    }
  }

  cachedSerializedModels = result;
  return result;
}

/**
 * Fast O(1) lookup for a block's active custom 3D model boxes (from Storm Core Creator or Texture Packs).
 */
export function getCustomBlockModel(blockId: number): SerializedBox[] | undefined {
  if (!cachedSerializedModels) {
    getSerializedCustomModelsMap();
  }
  if (cachedSerializedModels && cachedSerializedModels[blockId]) {
    return cachedSerializedModels[blockId];
  }
  const packModels = TexturePackCustomModelRegistry.getActiveWorkerModels();
  return packModels[blockId];
}

/**
 * Creates default 3D boxes for an existing game block ID if not already saved.
 * Replicates the actual 3D geometries used in the chunk renderer or active Texture Pack 3D model.
 */
export function getDefaultBoxesForBlock(blockId: number): CustomBoxElement[] {
  const def = BLOCK_DEFS[blockId];
  const tileSide = def ? def.tileSide : 3;
  const tileTop = def ? def.tileTop : 3;
  const tileBottom = def ? def.tileBottom : 3;
  const color = getBlockPrimaryColor(blockId);

  // 0. If an active Texture Pack provides a 3D model for this block, load its boxes directly
  const packModels = TexturePackCustomModelRegistry.getActiveWorkerModels();
  const packBoxes = packModels[blockId];
  if (packBoxes && packBoxes.length > 0) {
    return packBoxes.map((b, idx) => ({
      id: `pack_box_${idx + 1}`,
      name: `Elemento Pack #${idx + 1}`,
      from: [
        Math.round(b.rx0 * 16 * 10) / 10,
        Math.round(b.ry0 * 16 * 10) / 10,
        Math.round(b.rz0 * 16 * 10) / 10,
      ],
      to: [
        Math.round(b.rx1 * 16 * 10) / 10,
        Math.round(b.ry1 * 16 * 10) / 10,
        Math.round(b.rz1 * 16 * 10) / 10,
      ],
      tileId: b.tileId || tileSide,
      colorHex: color,
      rMult: b.rMult ?? 1.0,
      gMult: b.gMult ?? 1.0,
      bMult: b.bMult ?? 1.0,
      visible: true,
      omitBottom: b.omitBottom,
    }));
  }

  // 1. Torch (sc:torch, ID 5)
  if (blockId === 5) {
    return [
      {
        id: 'box_shaft',
        name: 'Haste de Madeira',
        from: [7, 0, 7],
        to: [9, 9, 9],
        tileId: 6, // WOOD_STICK
        colorHex: '#854a23',
        rMult: 0.9,
        gMult: 0.6,
        bMult: 0.4,
        visible: true,
      },
      {
        id: 'box_sconce',
        name: 'Suporte de Ferro',
        from: [6.5, 9, 6.5],
        to: [9.5, 10.5, 9.5],
        tileId: 4, // BEDROCK / IRON
        colorHex: '#383b40',
        rMult: 0.7,
        gMult: 0.7,
        bMult: 0.8,
        visible: true,
      },
      {
        id: 'box_coal',
        name: 'Carvão / Brasa',
        from: [6, 10.5, 6],
        to: [10, 13, 10],
        tileId: 7, // COAL_EMBER
        colorHex: '#1f1c19',
        rMult: 0.6,
        gMult: 0.4,
        bMult: 0.3,
        visible: true,
      },
      {
        id: 'box_fire_core',
        name: 'Chama / Fogo Núcleo',
        from: [6.5, 13, 6.5],
        to: [9.5, 15, 9.5],
        tileId: 7,
        colorHex: '#ea580c',
        rMult: 2.5,
        gMult: 1.8,
        bMult: 0.6,
        visible: true,
      },
      {
        id: 'box_fire_tip',
        name: 'Chama Ponta Superior',
        from: [7, 15, 7],
        to: [9, 16, 9],
        tileId: 7,
        colorHex: '#facc15',
        rMult: 2.2,
        gMult: 1.5,
        bMult: 0.4,
        visible: true,
      },
    ];
  }

  // 2. Cactus (ID 41) - Clean 3D Column (14x16x14) without yellow blocks
  if (blockId === 41) {
    return [
      {
        id: 'box_cactus_trunk',
        name: 'Tronco Principal',
        from: [1.0, 0, 1.0],
        to: [15.0, 16, 15.0],
        tileId: tileSide,
        colorHex: color,
        rMult: 1.0,
        gMult: 1.0,
        bMult: 1.0,
        visible: true,
        omitBottom: true,
      },
    ];
  }

  // 3. Sugar Cane (ID 42) - 4 Segmented Vertical Stalks
  if (blockId === 42) {
    return [
      {
        id: 'box_stalk_1',
        name: 'Haste Noroeste',
        from: [3.2, 0, 3.2],
        to: [5.4, 13.6, 5.4],
        tileId: tileSide,
        colorHex: color,
        rMult: 1.05,
        gMult: 1.15,
        bMult: 0.95,
        visible: true,
      },
      {
        id: 'box_stalk_2',
        name: 'Haste Nordeste',
        from: [10.5, 0, 3.8],
        to: [12.8, 16.0, 6.1],
        tileId: tileSide,
        colorHex: color,
        rMult: 1.0,
        gMult: 1.2,
        bMult: 0.9,
        visible: true,
      },
      {
        id: 'box_stalk_3',
        name: 'Haste Sudoeste',
        from: [3.8, 0, 10.5],
        to: [6.1, 14.7, 12.8],
        tileId: tileSide,
        colorHex: color,
        rMult: 0.95,
        gMult: 1.1,
        bMult: 0.9,
        visible: true,
      },
      {
        id: 'box_stalk_4',
        name: 'Haste Sudeste',
        from: [10.8, 0, 10.8],
        to: [13.1, 12.5, 13.1],
        tileId: tileSide,
        colorHex: color,
        rMult: 1.0,
        gMult: 1.15,
        bMult: 0.95,
        visible: true,
      },
    ];
  }

  // 4. Mushrooms & Fungi (169..172)
  if (blockId >= 169 && blockId <= 172) {
    if (blockId === 171) {
      // Large Red Amanita Toadstool
      return [
        {
          id: 'box_shroom_stipe',
          name: 'Haste / Estípite Marfim',
          from: [6.5, 0, 6.5],
          to: [9.5, 7.4, 9.5],
          tileId: 16, // Snow / ivory
          colorHex: '#f8fafc',
          rMult: 1.0,
          gMult: 1.0,
          bMult: 1.0,
          visible: true,
        },
        {
          id: 'box_shroom_gills',
          name: 'Lamelas Inferiores',
          from: [4.8, 6.9, 4.8],
          to: [11.2, 7.7, 11.2],
          tileId: 16,
          colorHex: '#f1f5f9',
          rMult: 0.95,
          gMult: 0.95,
          bMult: 0.9,
          visible: true,
        },
        {
          id: 'box_shroom_cap_base',
          name: 'Chapéu Vermelho Base',
          from: [2.9, 7.7, 2.9],
          to: [13.1, 10.0, 13.1],
          tileId: tileSide,
          colorHex: color || '#dc2626',
          rMult: 1.2,
          gMult: 0.9,
          bMult: 0.9,
          visible: true,
        },
        {
          id: 'box_shroom_cap_mid',
          name: 'Chapéu Nível Médio',
          from: [4.3, 10.0, 4.3],
          to: [11.7, 11.8, 11.7],
          tileId: tileSide,
          colorHex: color || '#dc2626',
          rMult: 1.25,
          gMult: 0.95,
          bMult: 0.95,
          visible: true,
        },
        {
          id: 'box_shroom_cap_top',
          name: 'Cúpula Superior',
          from: [5.9, 11.8, 5.9],
          to: [10.1, 13.4, 10.1],
          tileId: tileSide,
          colorHex: color || '#dc2626',
          rMult: 1.3,
          gMult: 1.0,
          bMult: 1.0,
          visible: true,
        },
        {
          id: 'box_shroom_dot_top',
          name: 'Pinta Branca Superior',
          from: [7.2, 13.4, 7.2],
          to: [8.8, 13.9, 8.8],
          tileId: 16,
          colorHex: '#ffffff',
          rMult: 1.5,
          gMult: 1.5,
          bMult: 1.5,
          visible: true,
        },
      ];
    } else {
      // Mushroom Cluster (Brown / Forest)
      return [
        {
          id: 'box_shroom_1_stipe',
          name: 'Cogumelo Maior - Tronco',
          from: [8.8, 0, 8.3],
          to: [10.4, 8.3, 9.9],
          tileId: 16,
          colorHex: '#f1f5f9',
          rMult: 0.9,
          gMult: 0.9,
          bMult: 0.9,
          visible: true,
        },
        {
          id: 'box_shroom_1_cap',
          name: 'Cogumelo Maior - Chapéu',
          from: [6.7, 8.3, 6.2],
          to: [12.5, 10.9, 12.0],
          tileId: tileSide,
          colorHex: color || '#b45309',
          rMult: 1.1,
          gMult: 1.0,
          bMult: 0.9,
          visible: true,
        },
        {
          id: 'box_shroom_2_stipe',
          name: 'Cogumelo Médio - Tronco',
          from: [4.2, 0, 4.5],
          to: [5.4, 5.8, 5.8],
          tileId: 16,
          colorHex: '#f1f5f9',
          rMult: 0.9,
          gMult: 0.9,
          bMult: 0.9,
          visible: true,
        },
        {
          id: 'box_shroom_2_cap',
          name: 'Cogumelo Médio - Chapéu',
          from: [2.9, 5.8, 3.2],
          to: [6.7, 7.7, 7.0],
          tileId: tileSide,
          colorHex: color || '#b45309',
          rMult: 1.05,
          gMult: 0.95,
          bMult: 0.85,
          visible: true,
        },
        {
          id: 'box_shroom_3_stipe',
          name: 'Broto Pequeno',
          from: [6.4, 0, 10.9],
          to: [7.4, 3.5, 11.8],
          tileId: 16,
          colorHex: '#e2e8f0',
          rMult: 0.85,
          gMult: 0.85,
          bMult: 0.85,
          visible: true,
        },
        {
          id: 'box_shroom_3_cap',
          name: 'Broto Pequeno - Chapéu',
          from: [5.4, 3.5, 9.9],
          to: [8.3, 5.1, 12.8],
          tileId: tileSide,
          colorHex: color || '#b45309',
          rMult: 1.0,
          gMult: 0.9,
          bMult: 0.8,
          visible: true,
        },
      ];
    }
  }

  // 5. Ferns (38, 39, 196, 200, 296)
  if (blockId === 38 || blockId === 39 || blockId === 196 || blockId === 200 || blockId === 296) {
    const height = blockId === 39 ? 15.2 : 12.0;
    return [
      {
        id: 'box_fern_stalk',
        name: 'Haste Central',
        from: [7.4, 0, 7.4],
        to: [8.6, height, 8.6],
        tileId: tileSide,
        colorHex: color,
        rMult: 0.9,
        gMult: 1.2,
        bMult: 0.85,
        visible: true,
      },
      {
        id: 'box_frond_lower_w',
        name: 'Fronde Inferior Oeste',
        from: [1.6, 2.6, 6.9],
        to: [7.4, 3.8, 9.1],
        tileId: tileSide,
        colorHex: color,
        rMult: 0.95,
        gMult: 1.3,
        bMult: 0.9,
        visible: true,
      },
      {
        id: 'box_frond_lower_e',
        name: 'Fronde Inferior Leste',
        from: [8.6, 2.6, 6.9],
        to: [14.4, 3.8, 9.1],
        tileId: tileSide,
        colorHex: color,
        rMult: 0.95,
        gMult: 1.3,
        bMult: 0.9,
        visible: true,
      },
      {
        id: 'box_frond_mid_n',
        name: 'Fronde Média Norte',
        from: [3.2, 5.8, 3.2],
        to: [7.7, 7.0, 7.7],
        tileId: tileSide,
        colorHex: color,
        rMult: 1.05,
        gMult: 1.35,
        bMult: 0.95,
        visible: true,
      },
      {
        id: 'box_frond_mid_s',
        name: 'Fronde Média Sul',
        from: [8.3, 5.8, 8.3],
        to: [12.8, 7.0, 12.8],
        tileId: tileSide,
        colorHex: color,
        rMult: 1.05,
        gMult: 1.35,
        bMult: 0.95,
        visible: true,
      },
      {
        id: 'box_frond_crown',
        name: 'Coroa Ápice',
        from: [5.1, height * 0.7, 5.1],
        to: [10.9, height * 0.9, 10.9],
        tileId: tileSide,
        colorHex: color,
        rMult: 1.15,
        gMult: 1.45,
        bMult: 1.0,
        visible: true,
      },
    ];
  }

  // 6. Ground Rocks & Pebbles (102..105, 112, 362)
  if ((blockId >= 102 && blockId <= 105) || blockId === 112 || blockId === 362) {
    return [
      {
        id: 'box_rock_large',
        name: 'Rocha Principal',
        from: [2.9, 0, 3.5],
        to: [7.4, 3.5, 8.0],
        tileId: tileSide,
        colorHex: color,
        rMult: 1.05,
        gMult: 1.05,
        bMult: 1.05,
        visible: true,
        omitBottom: true,
      },
      {
        id: 'box_rock_med',
        name: 'Pedra Média',
        from: [8.3, 0, 5.8],
        to: [13.4, 4.5, 11.5],
        tileId: tileSide,
        colorHex: color,
        rMult: 0.95,
        gMult: 0.95,
        bMult: 0.95,
        visible: true,
        omitBottom: true,
      },
      {
        id: 'box_pebble_small',
        name: 'Cascalho / Seixo',
        from: [5.1, 0, 9.9],
        to: [9.0, 2.6, 13.8],
        tileId: tileSide,
        colorHex: color,
        rMult: 1.1,
        gMult: 1.1,
        bMult: 1.1,
        visible: true,
        omitBottom: true,
      },
    ];
  }

  // 7. Reeds & Cattails (145, 146, 359)
  if (blockId === 145 || blockId === 146 || blockId === 359) {
    return [
      {
        id: 'box_reed_stem_1',
        name: 'Caniço Verde 1',
        from: [4.5, 0, 5.1],
        to: [5.4, 14.1, 6.1],
        tileId: tileSide,
        colorHex: color,
        rMult: 0.9,
        gMult: 1.3,
        bMult: 0.8,
        visible: true,
      },
      {
        id: 'box_reed_head_1',
        name: 'Espiga Aveludada 1',
        from: [4.0, 8.3, 4.6],
        to: [5.9, 13.4, 6.6],
        tileId: 2,
        colorHex: '#78350f',
        rMult: 0.6,
        gMult: 0.4,
        bMult: 0.3,
        visible: true,
      },
      {
        id: 'box_reed_stem_2',
        name: 'Caniço Verde 2',
        from: [10.6, 0, 9.9],
        to: [11.5, 15.7, 10.9],
        tileId: tileSide,
        colorHex: color,
        rMult: 0.9,
        gMult: 1.3,
        bMult: 0.8,
        visible: true,
      },
      {
        id: 'box_reed_head_2',
        name: 'Espiga Aveludada 2',
        from: [10.1, 9.6, 9.4],
        to: [12.0, 14.7, 11.4],
        tileId: 2,
        colorHex: '#78350f',
        rMult: 0.6,
        gMult: 0.4,
        bMult: 0.3,
        visible: true,
      },
    ];
  }

  // 8. General Flora / Flowers (354, 355, 36, 37, 43..45, 356..358, 360..361, or def.isFlora)
  if (def?.isFlora) {
    return [
      {
        id: 'box_flora_stem',
        name: 'Caule 3D',
        from: [7.2, 0, 7.2],
        to: [8.8, 9.5, 8.8],
        tileId: tileSide,
        colorHex: '#16a34a',
        rMult: 0.9,
        gMult: 1.3,
        bMult: 0.85,
        visible: true,
      },
      {
        id: 'box_flora_leaf_a',
        name: 'Folha Base Esquerda',
        from: [2.5, 2.5, 6.0],
        to: [7.2, 4.0, 10.0],
        tileId: tileSide,
        colorHex: '#15803d',
        rMult: 1.0,
        gMult: 1.35,
        bMult: 0.9,
        visible: true,
      },
      {
        id: 'box_flora_leaf_b',
        name: 'Folha Base Direita',
        from: [8.8, 2.5, 6.0],
        to: [13.5, 4.0, 10.0],
        tileId: tileSide,
        colorHex: '#15803d',
        rMult: 1.0,
        gMult: 1.35,
        bMult: 0.9,
        visible: true,
      },
      {
        id: 'box_flora_petals_outer',
        name: 'Corola de Pétalas',
        from: [3.5, 9.0, 3.5],
        to: [12.5, 12.5, 12.5],
        tileId: tileSide,
        colorHex: color,
        rMult: 1.25,
        gMult: 1.15,
        bMult: 1.25,
        visible: true,
      },
      {
        id: 'box_flora_bud_center',
        name: 'Estame / Núcleo Floral',
        from: [6.0, 11.5, 6.0],
        to: [10.0, 14.0, 10.0],
        tileId: tileTop,
        colorHex: '#fbbf24',
        rMult: 1.6,
        gMult: 1.5,
        bMult: 0.7,
        visible: true,
      },
    ];
  }

  // 9. Default Solid Voxel Cube (16x16x16)
  return [
    {
      id: 'box_full_cube',
      name: 'Cubo Completo (16x16)',
      from: [0, 0, 0],
      to: [16, 16, 16],
      tileId: tileSide,
      colorHex: color,
      rMult: 1.0,
      gMult: 1.0,
      bMult: 1.0,
      visible: true,
      omitBottom: true,
    },
  ];
}

/**
 * Imports ANY block from the game into a CustomBlockRecord ready for the Creator studio.
 * Extracts its real 3D model geometry and its exact 64x64 textures from the atlas!
 */
export function importGameBlockRecord(blockId: number): CustomBlockRecord {
  // Check if we already have a saved custom version in localStorage
  const savedAll = loadAllCustomBlocks();
  const existing = savedAll.find(b => b.id === blockId);
  if (existing) {
    return existing;
  }

  const def = BLOCK_DEFS[blockId];
  if (!def) {
    throw new Error(`Bloco com ID #${blockId} não encontrado no catálogo do jogo.`);
  }

  const boxes = getDefaultBoxesForBlock(blockId);
  const color = getBlockPrimaryColor(blockId);

  // Extract the game's actual 64x64 textures directly from the atlas canvas
  const sideUrl = extractTileDataUrl(def.tileSide) || undefined;
  const topUrl = def.tileTop !== def.tileSide ? (extractTileDataUrl(def.tileTop) || sideUrl) : sideUrl;
  const bottomUrl = def.tileBottom !== def.tileSide ? (extractTileDataUrl(def.tileBottom) || sideUrl) : sideUrl;

  const isBuiltIn = blockId < 3000;

  return {
    id: def.id,
    identifier: def.identifier,
    name: def.name,
    category: (def.category as any) || 'Terrain',
    isSolidCollision: def.isSolidCollision ?? true,
    isFlora: def.isFlora ?? false,
    lightLevel: getBlockLightEmission(def.id)?.lightLevel ?? (def.id === 5 ? 14 : 0),
    primaryColor: color,
    tileTop: def.tileTop ?? 3,
    tileBottom: def.tileBottom ?? 3,
    tileSide: def.tileSide ?? 3,
    customTextureUrl: sideUrl,
    customTopTextureUrl: topUrl,
    customBottomTextureUrl: bottomUrl,
    boxes,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    isModifiedOriginal: isBuiltIn,
    originalDefBackup: isBuiltIn ? {
      name: def.name,
      tileTop: def.tileTop,
      tileBottom: def.tileBottom,
      tileSide: def.tileSide,
      category: def.category,
      isSolidCollision: def.isSolidCollision ?? true,
      isFlora: def.isFlora ?? false,
      primaryColor: color,
    } : undefined,
  };
}

/**
 * Reverts a modified block back to its default game settings and original texture.
 */
export function revertGameBlockRecord(blockId: number): boolean {
  const all = loadAllCustomBlocks();
  const target = all.find(b => b.id === blockId);
  if (!target) return false;

  // Restore textures in atlas if they were customized
  if (target.tileSide !== undefined) {
    restoreOriginalTileTexture(target.tileSide);
  }
  if (target.tileTop !== undefined && target.tileTop !== target.tileSide) {
    restoreOriginalTileTexture(target.tileTop);
  }
  if (target.tileBottom !== undefined && target.tileBottom !== target.tileSide) {
    restoreOriginalTileTexture(target.tileBottom);
  }

  // Restore original def in BLOCK_DEFS if backup exists
  if (target.originalDefBackup) {
    const b = target.originalDefBackup;
    BLOCK_DEFS[blockId] = {
      id: blockId,
      identifier: target.identifier,
      name: b.name,
      category: b.category as any,
      tileTop: b.tileTop,
      tileBottom: b.tileBottom,
      tileSide: b.tileSide,
      isSolidCollision: b.isSolidCollision,
      isFlora: b.isFlora,
    };
  }

  // Delete from saved records
  deleteCustomBlockRecord(blockId);
  return true;
}

/**
 * Ready-to-use Blockbench templates for Storm Core Creator.
 */
export const CREATOR_TEMPLATES = [
  {
    id: 'full_cube',
    name: 'Cubo Padrão (16x16)',
    desc: 'Bloco cúbico clássico completo',
    createBoxes: (tileId: number, color: string): CustomBoxElement[] => [
      {
        id: 'box_cube',
        name: 'Cubo 16x16',
        from: [0, 0, 0],
        to: [16, 16, 16],
        tileId,
        colorHex: color,
        rMult: 1.0,
        gMult: 1.0,
        bMult: 1.0,
        visible: true,
        omitBottom: true,
      },
    ],
  },
  {
    id: 'slab_half',
    name: 'Laje / Degrau (Meio Bloco)',
    desc: 'Laje horizontal de meia altura (8px)',
    createBoxes: (tileId: number, color: string): CustomBoxElement[] => [
      {
        id: 'box_slab',
        name: 'Laje 8px',
        from: [0, 0, 0],
        to: [16, 8, 16],
        tileId,
        colorHex: color,
        rMult: 1.0,
        gMult: 1.0,
        bMult: 1.0,
        visible: true,
        omitBottom: true,
      },
    ],
  },
  {
    id: 'staircase',
    name: 'Escada Esculpida',
    desc: 'Degrau duplo em estilo escadaria',
    createBoxes: (tileId: number, color: string): CustomBoxElement[] => [
      {
        id: 'box_step_lower',
        name: 'Degrau Inferior',
        from: [0, 0, 0],
        to: [16, 8, 16],
        tileId,
        colorHex: color,
        rMult: 1.0,
        gMult: 1.0,
        bMult: 1.0,
        visible: true,
        omitBottom: true,
      },
      {
        id: 'box_step_upper',
        name: 'Degrau Superior',
        from: [0, 8, 8],
        to: [16, 16, 16],
        tileId,
        colorHex: color,
        rMult: 1.05,
        gMult: 1.05,
        bMult: 1.05,
        visible: true,
      },
    ],
  },
  {
    id: 'magic_crystal',
    name: 'Cristal Rúnico Flutuante',
    desc: 'Cristal central multifacetado com fragmentos flutuantes',
    createBoxes: (tileId: number, color: string): CustomBoxElement[] => [
      {
        id: 'box_crystal_core',
        name: 'Núcleo Central Rúnico',
        from: [5, 4, 5],
        to: [11, 13, 11],
        tileId,
        colorHex: color || '#38bdf8',
        rMult: 1.4,
        gMult: 1.6,
        bMult: 2.0,
        visible: true,
      },
      {
        id: 'box_crystal_tip_top',
        name: 'Ponta Superior',
        from: [6, 13, 6],
        to: [10, 15.5, 10],
        tileId,
        colorHex: color || '#7dd3fc',
        rMult: 1.8,
        gMult: 2.0,
        bMult: 2.4,
        visible: true,
      },
      {
        id: 'box_crystal_tip_bottom',
        name: 'Ponta Inferior',
        from: [6, 1.5, 6],
        to: [10, 4, 10],
        tileId,
        colorHex: color || '#0284c7',
        rMult: 1.2,
        gMult: 1.4,
        bMult: 1.8,
        visible: true,
      },
      {
        id: 'box_shard_north',
        name: 'Fragmento Norte',
        from: [7, 6, 1.5],
        to: [9, 10, 3.5],
        tileId,
        colorHex: color || '#38bdf8',
        rMult: 1.3,
        gMult: 1.5,
        bMult: 1.9,
        visible: true,
      },
      {
        id: 'box_shard_south',
        name: 'Fragmento Sul',
        from: [7, 7, 12.5],
        to: [9, 11, 14.5],
        tileId,
        colorHex: color || '#38bdf8',
        rMult: 1.3,
        gMult: 1.5,
        bMult: 1.9,
        visible: true,
      },
      {
        id: 'box_shard_west',
        name: 'Fragmento Oeste',
        from: [1.5, 5, 7],
        to: [3.5, 9, 9],
        tileId,
        colorHex: color || '#38bdf8',
        rMult: 1.3,
        gMult: 1.5,
        bMult: 1.9,
        visible: true,
      },
      {
        id: 'box_shard_east',
        name: 'Fragmento Leste',
        from: [12.5, 8, 7],
        to: [14.5, 12, 9],
        tileId,
        colorHex: color || '#38bdf8',
        rMult: 1.3,
        gMult: 1.5,
        bMult: 1.9,
        visible: true,
      },
    ],
  },
  {
    id: 'storm_lantern',
    name: 'Lanterna da Tempestade',
    desc: 'Luminária mágica de ferro e vidro com núcleo de plasma',
    createBoxes: (tileId: number, color: string): CustomBoxElement[] => [
      {
        id: 'box_lantern_base',
        name: 'Base de Ferro',
        from: [4, 0, 4],
        to: [12, 2, 12],
        tileId: 4,
        colorHex: '#334155',
        rMult: 0.8,
        gMult: 0.8,
        bMult: 0.9,
        visible: true,
        omitBottom: true,
      },
      {
        id: 'box_lantern_pillars',
        name: 'Colunas de Ferro',
        from: [4.5, 2, 4.5],
        to: [11.5, 10, 11.5],
        tileId: 4,
        colorHex: '#1e293b',
        rMult: 0.7,
        gMult: 0.7,
        bMult: 0.8,
        visible: true,
      },
      {
        id: 'box_lantern_core',
        name: 'Núcleo de Luz Tempestade',
        from: [5.5, 3, 5.5],
        to: [10.5, 9, 10.5],
        tileId,
        colorHex: color || '#00f0ff',
        rMult: 2.2,
        gMult: 2.5,
        bMult: 3.0,
        visible: true,
      },
      {
        id: 'box_lantern_cap',
        name: 'Tampa Superior',
        from: [3.5, 10, 3.5],
        to: [12.5, 12.5, 12.5],
        tileId: 4,
        colorHex: '#334155',
        rMult: 0.85,
        gMult: 0.85,
        bMult: 0.95,
        visible: true,
      },
      {
        id: 'box_lantern_ring',
        name: 'Argola / Gancho',
        from: [6.5, 12.5, 6.5],
        to: [9.5, 15, 9.5],
        tileId: 4,
        colorHex: '#64748b',
        rMult: 1.0,
        gMult: 1.0,
        bMult: 1.1,
        visible: true,
      },
    ],
  },
  {
    id: 'flower_detailed',
    name: 'Flor / Planta Encantada',
    desc: 'Caule elegante, cálices, pétalas em roseta e pólen central',
    createBoxes: (tileId: number, color: string): CustomBoxElement[] => [
      {
        id: 'box_fl_stem',
        name: 'Caule Curvado',
        from: [7, 0, 7],
        to: [9, 10, 9],
        tileId: 42, // SHORT_GRASS
        colorHex: '#16a34a',
        rMult: 0.9,
        gMult: 1.3,
        bMult: 0.8,
        visible: true,
      },
      {
        id: 'box_fl_leaf1',
        name: 'Folha Leste',
        from: [9, 3, 6],
        to: [14, 4.5, 10],
        tileId: 42,
        colorHex: '#22c55e',
        rMult: 1.0,
        gMult: 1.4,
        bMult: 0.9,
        visible: true,
      },
      {
        id: 'box_fl_leaf2',
        name: 'Folha Oeste',
        from: [2, 4, 6],
        to: [7, 5.5, 10],
        tileId: 42,
        colorHex: '#22c55e',
        rMult: 1.0,
        gMult: 1.4,
        bMult: 0.9,
        visible: true,
      },
      {
        id: 'box_fl_petals',
        name: 'Pétalas da Corola',
        from: [4, 9.5, 4],
        to: [12, 13, 12],
        tileId,
        colorHex: color || '#f43f5e',
        rMult: 1.3,
        gMult: 1.1,
        bMult: 1.3,
        visible: true,
      },
      {
        id: 'box_fl_center',
        name: 'Estame Dourado',
        from: [6, 12, 6],
        to: [10, 14.5, 10],
        tileId,
        colorHex: '#fbbf24',
        rMult: 1.6,
        gMult: 1.5,
        bMult: 0.7,
        visible: true,
      },
    ],
  },
  {
    id: 'column_pedestal',
    name: 'Pilar / Pedestal de Altar',
    desc: 'Base larga, fuste cilíndrico e capitel trabalhado',
    createBoxes: (tileId: number, color: string): CustomBoxElement[] => [
      {
        id: 'box_col_base',
        name: 'Plinto / Base Larga',
        from: [2, 0, 2],
        to: [14, 3, 14],
        tileId,
        colorHex: color,
        rMult: 0.95,
        gMult: 0.95,
        bMult: 0.95,
        visible: true,
        omitBottom: true,
      },
      {
        id: 'box_col_shaft',
        name: 'Fuste Central',
        from: [4, 3, 4],
        to: [12, 13, 12],
        tileId,
        colorHex: color,
        rMult: 1.0,
        gMult: 1.0,
        bMult: 1.0,
        visible: true,
      },
      {
        id: 'box_col_capital',
        name: 'Capitel Superior',
        from: [2, 13, 2],
        to: [14, 16, 14],
        tileId,
        colorHex: color,
        rMult: 1.08,
        gMult: 1.08,
        bMult: 1.08,
        visible: true,
      },
    ],
  },
  {
    id: 'medieval_chair',
    name: 'Trono / Cadeira Medieval',
    desc: 'Assento confortável, 4 pés esculpidos e encosto alto',
    createBoxes: (tileId: number, color: string): CustomBoxElement[] => [
      {
        id: 'box_leg_nw',
        name: 'Pé Noroeste',
        from: [2, 0, 2],
        to: [5, 7, 5],
        tileId,
        colorHex: color,
        rMult: 0.9,
        gMult: 0.9,
        bMult: 0.9,
        visible: true,
      },
      {
        id: 'box_leg_ne',
        name: 'Pé Nordeste',
        from: [11, 0, 2],
        to: [14, 7, 5],
        tileId,
        colorHex: color,
        rMult: 0.9,
        gMult: 0.9,
        bMult: 0.9,
        visible: true,
      },
      {
        id: 'box_leg_sw',
        name: 'Pé Sudoeste',
        from: [2, 0, 11],
        to: [5, 7, 14],
        tileId,
        colorHex: color,
        rMult: 0.9,
        gMult: 0.9,
        bMult: 0.9,
        visible: true,
      },
      {
        id: 'box_leg_se',
        name: 'Pé Sudeste',
        from: [11, 0, 11],
        to: [14, 7, 14],
        tileId,
        colorHex: color,
        rMult: 0.9,
        gMult: 0.9,
        bMult: 0.9,
        visible: true,
      },
      {
        id: 'box_seat',
        name: 'Assento Almofadado',
        from: [1, 7, 1],
        to: [15, 9.5, 15],
        tileId,
        colorHex: color,
        rMult: 1.1,
        gMult: 1.1,
        bMult: 1.1,
        visible: true,
      },
      {
        id: 'box_backrest',
        name: 'Espaldar / Encosto',
        from: [1, 9.5, 12],
        to: [15, 16, 15],
        tileId,
        colorHex: color,
        rMult: 1.05,
        gMult: 1.05,
        bMult: 1.05,
        visible: true,
      },
    ],
  },
];

/**
 * Imports any Blockbench JSON (.json / .geo.json / .bbmodel) file into a CustomBlockRecord,
 * saving it to storage and registering it in the game engine.
 */
export function importBlockbenchModelFile(
  fileContent: string,
  fileName?: string,
  targetBlockId?: number
): CustomBlockRecord {
  let parsedObj: any = null;
  try {
    parsedObj = JSON.parse(fileContent.replace(/\/\/.*$/gm, ''));
  } catch {}

  const finalTargetId = (targetBlockId !== undefined && targetBlockId > 0)
    ? targetBlockId
    : getNextAvailableCustomId();

  const isReplacingExisting = targetBlockId !== undefined && targetBlockId > 0 && BLOCK_DEFS[targetBlockId] !== undefined;
  const existingDef = isReplacingExisting ? BLOCK_DEFS[targetBlockId] : undefined;

  // Allocate dedicated atlas tiles so this custom block has its own texture slot
  const sideTile = isReplacingExisting ? existingDef!.tileSide : allocateDedicatedBlockTile(finalTargetId, 'side');
  const topTile = isReplacingExisting ? existingDef!.tileTop : allocateDedicatedBlockTile(finalTargetId, 'top');
  const bottomTile = isReplacingExisting ? existingDef!.tileBottom : allocateDedicatedBlockTile(finalTargetId, 'bottom');

  let parsedBoxes = TexturePackCustomModelRegistry.parseModelJsonForBlock(fileContent, finalTargetId);
  if ((!parsedBoxes || parsedBoxes.length === 0) && parsedObj && Array.isArray(parsedObj.elements)) {
    parsedBoxes = TexturePackCustomModelRegistry.parseModelJsonForBlock(JSON.stringify(parsedObj), finalTargetId);
  }

  const fallbackTile = sideTile;

  const boxes: CustomBoxElement[] = (parsedBoxes && parsedBoxes.length > 0)
    ? parsedBoxes.map((b, idx) => ({
        id: `box_${Date.now()}_${idx}`,
        name: `Elemento #${idx + 1}`,
        from: [
          Math.max(-16, Math.min(32, Math.round(b.rx0 * 16))),
          Math.max(-16, Math.min(32, Math.round(b.ry0 * 16))),
          Math.max(-16, Math.min(32, Math.round(b.rz0 * 16)))
        ],
        to: [
          Math.max(-16, Math.min(32, Math.round(b.rx1 * 16))),
          Math.max(-16, Math.min(32, Math.round(b.ry1 * 16))),
          Math.max(-16, Math.min(32, Math.round(b.rz1 * 16)))
        ],
        tileId: (b.tileId && b.tileId !== 3) ? b.tileId : fallbackTile,
        colorHex: '#38bdf8',
        rMult: b.rMult ?? 1.0,
        gMult: b.gMult ?? 1.0,
        bMult: b.bMult ?? 1.0,
        visible: true,
        omitBottom: !!b.omitBottom,
      }))
    : getDefaultBoxesForBlock(fallbackTile);

  // Extract base64 embedded textures from .bbmodel if available
  let customTextureUrl: string | undefined = undefined;
  if (parsedObj && Array.isArray(parsedObj.textures)) {
    for (const tex of parsedObj.textures) {
      if (typeof tex.source === 'string' && tex.source.startsWith('data:image/')) {
        customTextureUrl = tex.source;
        break;
      }
    }
  }

  const cleanName = fileName ? fileName.replace(/\.(json|geo\.json|bbmodel|gltf|glb)$/i, '').replace(/[_-]/g, ' ') : `Blockbench #${finalTargetId}`;
  const formattedName = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);

  const newBlock: CustomBlockRecord = {
    id: finalTargetId,
    identifier: existingDef ? existingDef.identifier : `sc:custom_block_${finalTargetId}`,
    name: isReplacingExisting ? `${existingDef!.name} (Blockbench)` : (formattedName || `Bloco Blockbench #${finalTargetId}`),
    category: existingDef ? (existingDef.category as any) : 'Custom',
    isSolidCollision: existingDef ? (existingDef.isSolidCollision ?? true) : true,
    isFlora: false,
    lightLevel: existingDef ? (getBlockLightEmission(existingDef.id)?.lightLevel ?? 0) : 0,
    primaryColor: existingDef ? getBlockPrimaryColor(existingDef.id) : '#38bdf8',
    tileTop: topTile,
    tileBottom: bottomTile,
    tileSide: sideTile,
    customTextureUrl,
    boxes,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    isModifiedOriginal: isReplacingExisting,
  };

  saveCustomBlockRecord(newBlock);
  registerCustomBlocks([newBlock]);

  // Synchronize texture if extracted
  if (customTextureUrl) {
    setAtlasTileCustomTexture(newBlock.tileSide, customTextureUrl);
  }

  // Live notify chunk manager for instant re-mesh
  if (typeof window !== 'undefined' && (window as any).chunkManager) {
    (window as any).chunkManager.syncCustomModels();
  }

  return newBlock;
}

export interface BlockbenchImportResult {
  success: boolean;
  importedBlocks: CustomBlockRecord[];
  modelCount: number;
  textureCount: number;
  message: string;
}

function arrayBufferToDataUrl(buffer: ArrayBuffer, mimeType: string = 'image/png'): string {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  const chunkSize = 8192;
  for (let i = 0; i < len; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, len));
    binary += String.fromCharCode.apply(null, chunk as unknown as number[]);
  }
  return `data:${mimeType};base64,${btoa(binary)}`;
}

/**
 * Intelligently imports any Blockbench ZIP archive containing 3D models and textures.
 * Extracts all models (.bbmodel, .json, .geo.json), all textures (.png),
 * automatically matches them, allocates dedicated atlas slots, compiles 3D boxes,
 * registers custom blocks and syncs the chunk renderer.
 */
export async function importBlockbenchZipFile(
  zipFile: File | Blob,
  targetBlockId?: number
): Promise<BlockbenchImportResult> {
  try {
    const zip = await JSZip.loadAsync(zipFile);

    // 1. Extract all PNG textures
    const pngMap = new Map<string, string>();
    const allTextures: Array<{ name: string; path: string; dataUrl: string }> = [];

    for (const [path, entry] of Object.entries(zip.files)) {
      if (entry.dir || path.includes('__MACOSX') || path.endsWith('.DS_Store')) continue;
      const lower = path.toLowerCase();
      if (lower.endsWith('.png')) {
        const buffer = await entry.async('arraybuffer');
        const dataUrl = arrayBufferToDataUrl(buffer, 'image/png');
        const filename = path.split('/').pop()?.toLowerCase() || '';
        const stem = filename.replace(/\.png$/i, '');

        pngMap.set(lower, dataUrl);
        pngMap.set(filename, dataUrl);
        pngMap.set(stem, dataUrl);
        allTextures.push({ name: filename, path, dataUrl });
      }
    }

    // 2. Extract all 3D model files (.bbmodel, .json, .geo.json)
    const modelEntries: Array<{ name: string; path: string; content: string }> = [];
    for (const [path, entry] of Object.entries(zip.files)) {
      if (entry.dir || path.includes('__MACOSX') || path.endsWith('.DS_Store')) continue;
      const lower = path.toLowerCase();
      if (
        lower.endsWith('.json') ||
        lower.endsWith('.geo.json') ||
        lower.endsWith('.bbmodel')
      ) {
        if (
          lower.endsWith('manifest.json') ||
          lower.endsWith('pack.mcmeta') ||
          lower.endsWith('terrain_texture.json') ||
          lower.endsWith('sound_definitions.json') ||
          lower.endsWith('biomes_client.json') ||
          lower.endsWith('flipbook_textures.json')
        ) {
          continue;
        }

        const content = await entry.async('text');
        if (
          content.includes('"elements"') ||
          content.includes('"minecraft:geometry"') ||
          content.includes('"bones"') ||
          content.includes('"boxes"') ||
          lower.endsWith('.bbmodel')
        ) {
          const filename = path.split('/').pop() || '';
          modelEntries.push({ name: filename, path, content });
        }
      }
    }

    const importedBlocks: CustomBlockRecord[] = [];

    // 3. Process Models with auto-matched textures
    if (modelEntries.length > 0) {
      for (let i = 0; i < modelEntries.length; i++) {
        const entry = modelEntries[i];
        const assignedId = (modelEntries.length === 1 && targetBlockId !== undefined && targetBlockId > 0)
          ? targetBlockId
          : getNextAvailableCustomId();

        let customTextureUrl: string | undefined = undefined;
        let customTopTextureUrl: string | undefined = undefined;
        let customBottomTextureUrl: string | undefined = undefined;

        let parsedJson: any = null;
        try {
          parsedJson = JSON.parse(entry.content.replace(/\/\/.*$/gm, ''));
        } catch {}

        // Check embedded textures in .bbmodel
        if (parsedJson && Array.isArray(parsedJson.textures)) {
          for (const tex of parsedJson.textures) {
            if (typeof tex.source === 'string' && tex.source.startsWith('data:image/')) {
              customTextureUrl = tex.source;
              break;
            }
          }
        }

        // Match textures from the zip
        if (!customTextureUrl && allTextures.length > 0) {
          const stem = entry.name.replace(/\.(json|geo\.json|bbmodel)$/i, '').toLowerCase();

          // Filename match: chair.json -> chair.png
          if (pngMap.has(stem)) {
            customTextureUrl = pngMap.get(stem);
          } else if (pngMap.has(`${stem}.png`)) {
            customTextureUrl = pngMap.get(`${stem}.png`);
          }

          // References inside model textures object
          if (!customTextureUrl && parsedJson && typeof parsedJson.textures === 'object') {
            for (const [texKey, texVal] of Object.entries(parsedJson.textures)) {
              if (typeof texVal === 'string') {
                const texStem = texVal.split('/').pop()?.toLowerCase().replace(/\.png$/i, '') || '';
                if (pngMap.has(texStem)) {
                  customTextureUrl = pngMap.get(texStem);
                  break;
                }
              }
            }
          }

          // Top/bottom/side variations
          if (pngMap.has(`${stem}_top`) || pngMap.has('top') || pngMap.has('top.png')) {
            customTopTextureUrl = pngMap.get(`${stem}_top`) || pngMap.get('top') || pngMap.get('top.png');
          }
          if (pngMap.has(`${stem}_bottom`) || pngMap.has('bottom') || pngMap.has('bottom.png')) {
            customBottomTextureUrl = pngMap.get(`${stem}_bottom`) || pngMap.get('bottom') || pngMap.get('bottom.png');
          }
          if (pngMap.has(`${stem}_side`) || pngMap.has('side') || pngMap.has('side.png')) {
            customTextureUrl = pngMap.get(`${stem}_side`) || pngMap.get('side') || pngMap.get('side.png');
          }

          // Single texture in zip fallback
          if (!customTextureUrl && allTextures.length === 1) {
            customTextureUrl = allTextures[0].dataUrl;
          }
        }

        const isReplacingExisting = targetBlockId !== undefined && targetBlockId > 0 && BLOCK_DEFS[targetBlockId] !== undefined;
        const existingDef = isReplacingExisting ? BLOCK_DEFS[targetBlockId] : undefined;

        // Allocate dedicated atlas tiles
        const sideTile = isReplacingExisting ? existingDef!.tileSide : allocateDedicatedBlockTile(assignedId, 'side');
        const topTile = isReplacingExisting ? existingDef!.tileTop : allocateDedicatedBlockTile(assignedId, 'top');
        const bottomTile = isReplacingExisting ? existingDef!.tileBottom : allocateDedicatedBlockTile(assignedId, 'bottom');

        if (customTextureUrl) {
          await setAtlasTileCustomTexture(sideTile, customTextureUrl);
        }
        if (customTopTextureUrl) {
          await setAtlasTileCustomTexture(topTile, customTopTextureUrl);
        } else if (customTextureUrl) {
          await setAtlasTileCustomTexture(topTile, customTextureUrl);
        }
        if (customBottomTextureUrl) {
          await setAtlasTileCustomTexture(bottomTile, customBottomTextureUrl);
        } else if (customTextureUrl) {
          await setAtlasTileCustomTexture(bottomTile, customTextureUrl);
        }

        let parsedBoxes = TexturePackCustomModelRegistry.parseModelJsonForBlock(entry.content, assignedId);
        if ((!parsedBoxes || parsedBoxes.length === 0) && parsedJson && Array.isArray(parsedJson.elements)) {
          parsedBoxes = TexturePackCustomModelRegistry.parseModelJsonForBlock(JSON.stringify(parsedJson), assignedId);
        }

        const boxes: CustomBoxElement[] = (parsedBoxes && parsedBoxes.length > 0)
          ? parsedBoxes.map((b, idx) => ({
              id: `box_${Date.now()}_${idx}`,
              name: `Elemento #${idx + 1}`,
              from: [
                Math.max(-16, Math.min(32, Math.round(b.rx0 * 16))),
                Math.max(-16, Math.min(32, Math.round(b.ry0 * 16))),
                Math.max(-16, Math.min(32, Math.round(b.rz0 * 16)))
              ],
              to: [
                Math.max(-16, Math.min(32, Math.round(b.rx1 * 16))),
                Math.max(-16, Math.min(32, Math.round(b.ry1 * 16))),
                Math.max(-16, Math.min(32, Math.round(b.rz1 * 16)))
              ],
              tileId: sideTile,
              colorHex: '#38bdf8',
              rMult: b.rMult ?? 1.0,
              gMult: b.gMult ?? 1.0,
              bMult: b.bMult ?? 1.0,
              visible: true,
              omitBottom: !!b.omitBottom,
            }))
          : getDefaultBoxesForBlock(sideTile);

        const cleanName = entry.name.replace(/\.(json|geo\.json|bbmodel)$/i, '').replace(/[_-]/g, ' ');
        const formattedName = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);

        const newBlock: CustomBlockRecord = {
          id: assignedId,
          identifier: existingDef ? existingDef.identifier : `sc:custom_${assignedId}`,
          name: isReplacingExisting ? `${existingDef!.name} (Blockbench)` : (formattedName || `Bloco Blockbench #${assignedId}`),
          category: existingDef ? (existingDef.category as any) : 'Custom',
          isSolidCollision: existingDef ? (existingDef.isSolidCollision ?? true) : true,
          isFlora: false,
          lightLevel: existingDef ? (getBlockLightEmission(existingDef.id)?.lightLevel ?? 0) : 0,
          primaryColor: existingDef ? getBlockPrimaryColor(existingDef.id) : '#38bdf8',
          tileTop: topTile,
          tileBottom: bottomTile,
          tileSide: sideTile,
          customTextureUrl,
          customTopTextureUrl,
          customBottomTextureUrl,
          boxes,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          isModifiedOriginal: isReplacingExisting,
        };

        saveCustomBlockRecord(newBlock);
        registerCustomBlocks([newBlock]);
        importedBlocks.push(newBlock);
      }
    } else if (allTextures.length > 0) {
      // ZIP only contained textures (.png) without separate model JSON
      for (const tex of allTextures) {
        const assignedId = getNextAvailableCustomId();
        const sideTile = allocateDedicatedBlockTile(assignedId, 'side');
        await setAtlasTileCustomTexture(sideTile, tex.dataUrl);

        const cleanName = tex.name.replace(/\.png$/i, '').replace(/[_-]/g, ' ');
        const formattedName = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);

        const newBlock: CustomBlockRecord = {
          id: assignedId,
          identifier: `sc:custom_tex_${assignedId}`,
          name: formattedName || `Bloco Texturizado #${assignedId}`,
          category: 'Custom',
          isSolidCollision: true,
          isFlora: false,
          lightLevel: 0,
          primaryColor: '#38bdf8',
          tileTop: sideTile,
          tileBottom: sideTile,
          tileSide: sideTile,
          customTextureUrl: tex.dataUrl,
          boxes: getDefaultBoxesForBlock(sideTile),
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };

        saveCustomBlockRecord(newBlock);
        registerCustomBlocks([newBlock]);
        importedBlocks.push(newBlock);
      }
    }

    if (typeof window !== 'undefined' && (window as any).chunkManager) {
      (window as any).chunkManager.syncCustomModels();
    }

    return {
      success: importedBlocks.length > 0,
      importedBlocks,
      modelCount: modelEntries.length,
      textureCount: allTextures.length,
      message: importedBlocks.length > 0
        ? `✓ ${importedBlocks.length} modelo(s) Blockbench importado(s) com sucesso com geometria 3D e texturas!`
        : 'Nenhum modelo 3D (.bbmodel, .json, .geo.json) ou textura (.png) foi encontrado no arquivo ZIP.',
    };
  } catch (err: any) {
    console.error('[Blockbench ZIP Importer] Failed to parse zip archive:', err);
    return {
      success: false,
      importedBlocks: [],
      modelCount: 0,
      textureCount: 0,
      message: `Erro ao descompactar arquivo ZIP: ${err?.message || 'Arquivo corrompido ou formato inválido'}`,
    };
  }
}

/**
 * Handles multiple dropped/selected files at once (e.g. .zip, or .json model + .png texture).
 */
export async function importBlockbenchFiles(
  files: FileList | File[],
  targetBlockId?: number
): Promise<BlockbenchImportResult> {
  const fileArray = Array.from(files);
  if (fileArray.length === 0) {
    return { success: false, importedBlocks: [], modelCount: 0, textureCount: 0, message: 'Nenhum arquivo recebido.' };
  }

  // 1. If any file is a ZIP or MCPack, route through ZIP extraction
  const zipFile = fileArray.find(f => f.name.toLowerCase().endsWith('.zip') || f.name.toLowerCase().endsWith('.mcpack'));
  if (zipFile) {
    return importBlockbenchZipFile(zipFile, targetBlockId);
  }

  // 2. Separate into PNG textures and 3D models
  const pngFiles = fileArray.filter(f => f.name.toLowerCase().endsWith('.png'));
  const modelFiles = fileArray.filter(f => {
    const l = f.name.toLowerCase();
    return l.endsWith('.bbmodel') || l.endsWith('.json') || l.endsWith('.geo.json');
  });

  if (modelFiles.length === 0 && pngFiles.length === 0) {
    return {
      success: false,
      importedBlocks: [],
      modelCount: 0,
      textureCount: 0,
      message: 'Nenhum modelo 3D (.bbmodel, .json, .zip) ou textura (.png) detectado nos arquivos enviados.',
    };
  }

  // Read PNGs as Data URLs
  const pngDataUrls = new Map<string, string>();
  for (const png of pngFiles) {
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve((e.target?.result as string) || '');
      reader.readAsDataURL(png);
    });
    const filename = png.name.toLowerCase();
    const stem = filename.replace(/\.png$/i, '');
    pngDataUrls.set(filename, dataUrl);
    pngDataUrls.set(stem, dataUrl);
  }

  const importedBlocks: CustomBlockRecord[] = [];

  if (modelFiles.length > 0) {
    for (const mf of modelFiles) {
      const content = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve((e.target?.result as string) || '');
        reader.readAsText(mf);
      });

      const stem = mf.name.replace(/\.(json|geo\.json|bbmodel)$/i, '').toLowerCase();
      let customTex = pngDataUrls.get(stem) || pngDataUrls.get(`${stem}.png`);
      if (!customTex && pngFiles.length === 1) {
        customTex = pngDataUrls.values().next().value;
      }

      const assignedId = (modelFiles.length === 1 && targetBlockId !== undefined && targetBlockId > 0)
        ? targetBlockId
        : getNextAvailableCustomId();

      const imported = importBlockbenchModelFile(content, mf.name, assignedId);
      if (customTex) {
        imported.customTextureUrl = customTex;
        saveCustomBlockRecord(imported);
        await setAtlasTileCustomTexture(imported.tileSide, customTex);
      }
      importedBlocks.push(imported);
    }
  } else if (pngFiles.length > 0) {
    for (const pf of pngFiles) {
      const stem = pf.name.replace(/\.png$/i, '').toLowerCase();
      const customTex = pngDataUrls.get(stem);
      if (customTex) {
        const assignedId = (pngFiles.length === 1 && targetBlockId !== undefined && targetBlockId > 0)
          ? targetBlockId
          : getNextAvailableCustomId();
        const sideTile = allocateDedicatedBlockTile(assignedId, 'side');
        await setAtlasTileCustomTexture(sideTile, customTex);

        const cleanName = pf.name.replace(/\.png$/i, '').replace(/[_-]/g, ' ');
        const newBlock: CustomBlockRecord = {
          id: assignedId,
          identifier: `sc:custom_${assignedId}`,
          name: cleanName.charAt(0).toUpperCase() + cleanName.slice(1),
          category: 'Custom',
          isSolidCollision: true,
          isFlora: false,
          lightLevel: 0,
          primaryColor: '#38bdf8',
          tileTop: sideTile,
          tileBottom: sideTile,
          tileSide: sideTile,
          customTextureUrl: customTex,
          boxes: getDefaultBoxesForBlock(sideTile),
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        saveCustomBlockRecord(newBlock);
        registerCustomBlocks([newBlock]);
        importedBlocks.push(newBlock);
      }
    }
  }

  if (typeof window !== 'undefined' && (window as any).chunkManager) {
    (window as any).chunkManager.syncCustomModels();
  }

  return {
    success: importedBlocks.length > 0,
    importedBlocks,
    modelCount: modelFiles.length,
    textureCount: pngFiles.length,
    message: `✓ ${importedBlocks.length} bloco(s) importado(s) com sucesso com geometria 3D e texturas!`,
  };
}

/**
 * Updates metadata (name, icon, identifier, file extension, category) of a custom block.
 */
export function updateCustomBlockMeta(
  id: number,
  updates: {
    name?: string;
    customIconUrl?: string;
    fileExtension?: string;
    identifier?: string;
    category?: 'Terrain' | 'Stone' | 'Wood' | 'Foliage' | 'Nature' | 'Utility' | 'Custom';
  }
): CustomBlockRecord | null {
  const all = loadAllCustomBlocks();
  const existingIdx = all.findIndex(b => b.id === id);
  if (existingIdx === -1) return null;

  const current = all[existingIdx];
  const updated: CustomBlockRecord = {
    ...current,
    name: updates.name !== undefined && updates.name.trim() !== '' ? updates.name.trim() : current.name,
    identifier: updates.identifier !== undefined && updates.identifier.trim() !== '' ? updates.identifier.trim() : current.identifier,
    customIconUrl: updates.customIconUrl !== undefined ? updates.customIconUrl : current.customIconUrl,
    fileExtension: updates.fileExtension !== undefined ? updates.fileExtension : current.fileExtension,
    category: updates.category || current.category,
    updatedAt: Date.now(),
  };

  all[existingIdx] = updated;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch (err) {
    console.error('Failed to save updated block record:', err);
  }

  // Update in BLOCK_DEFS and BLOCK_LIST
  if (BLOCK_DEFS[id]) {
    BLOCK_DEFS[id].name = updated.name;
    BLOCK_DEFS[id].identifier = updated.identifier;
    BLOCK_DEFS[id].category = updated.category;
  }
  const inList = BLOCK_LIST.find(b => b.id === id);
  if (inList) {
    inList.name = updated.name;
    inList.identifier = updated.identifier;
    inList.category = updated.category;
  }

  // If custom icon provided, set in TextureAtlas cache
  if (updated.customIconUrl) {
    setBlockCustomIcon(id, updated.customIconUrl);
  }

  // Re-mesh / sync models
  if (typeof window !== 'undefined' && (window as any).chunkManager) {
    (window as any).chunkManager.syncCustomModels();
  }

  return updated;
}

/**
 * Exports a custom block into the requested format (.bbmodel, .zip, or .json)
 * with the exact chosen file extension and bundled textures.
 */
export async function exportBlockbenchFile(
  block: CustomBlockRecord,
  format: '.bbmodel' | '.zip' | '.json' = '.bbmodel'
): Promise<{ blob: Blob; filename: string }> {
  const cleanStem = (block.name || `bloco_${block.id}`).toLowerCase().replace(/[^a-z0-9_-]/g, '_');

  if (format === '.bbmodel') {
    const elements = (block.boxes || []).map((b, idx) => ({
      name: b.name || `Elemento #${idx + 1}`,
      from: b.from,
      to: b.to,
      faces: {
        north: { uv: [0, 0, 16, 16], texture: 0 },
        east:  { uv: [0, 0, 16, 16], texture: 0 },
        south: { uv: [0, 0, 16, 16], texture: 0 },
        west:  { uv: [0, 0, 16, 16], texture: 0 },
        up:    { uv: [0, 0, 16, 16], texture: 0 },
        down:  { uv: [0, 0, 16, 16], texture: 0 }
      }
    }));

    const textures: any[] = [];
    if (block.customTextureUrl) {
      textures.push({
        name: `${cleanStem}_texture.png`,
        folder: 'block',
        namespace: '',
        id: '0',
        source: block.customTextureUrl
      });
    }

    const bbmodelObj = {
      meta: {
        format_version: '4.10',
        model_format: 'free',
        box_uv: false
      },
      name: cleanStem,
      elements,
      textures
    };

    const blob = new Blob([JSON.stringify(bbmodelObj, null, 2)], { type: 'application/json' });
    return { blob, filename: `${cleanStem}.bbmodel` };
  }

  if (format === '.zip') {
    const zip = new JSZip();

    // 1. Model JSON
    const modelObj = {
      credit: "Storm Core Blockbench Exporter",
      textures: {
        "0": `block/${cleanStem}`,
        "particle": `block/${cleanStem}`
      },
      elements: (block.boxes || []).map((b, idx) => ({
        name: b.name || `Elemento #${idx + 1}`,
        from: b.from,
        to: b.to,
        faces: {
          north: { uv: [0, 0, 16, 16], texture: "#0" },
          east:  { uv: [0, 0, 16, 16], texture: "#0" },
          south: { uv: [0, 0, 16, 16], texture: "#0" },
          west:  { uv: [0, 0, 16, 16], texture: "#0" },
          up:    { uv: [0, 0, 16, 16], texture: "#0" },
          down:  { uv: [0, 0, 16, 16], texture: "#0" }
        }
      }))
    };
    zip.file(`${cleanStem}.json`, JSON.stringify(modelObj, null, 2));

    // 2. Textures
    if (block.customTextureUrl && block.customTextureUrl.startsWith('data:image/')) {
      const base64Data = block.customTextureUrl.split(',')[1];
      if (base64Data) {
        zip.file(`${cleanStem}.png`, base64Data, { base64: true });
      }
    }
    if (block.customTopTextureUrl && block.customTopTextureUrl.startsWith('data:image/')) {
      const base64Data = block.customTopTextureUrl.split(',')[1];
      if (base64Data) {
        zip.file(`${cleanStem}_top.png`, base64Data, { base64: true });
      }
    }

    // 3. Metadata
    zip.file('manifest.json', JSON.stringify({
      id: block.id,
      identifier: block.identifier,
      name: block.name,
      category: block.category,
      file_extension: '.zip',
      exported_at: new Date().toISOString()
    }, null, 2));

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    return { blob: zipBlob, filename: `${cleanStem}.zip` };
  }

  // Format .json
  const modelObj = {
    credit: "Storm Core Blockbench Exporter",
    textures: {
      "0": `block/${cleanStem}`,
      "particle": `block/${cleanStem}`
    },
    elements: (block.boxes || []).map((b, idx) => ({
      name: b.name || `Elemento #${idx + 1}`,
      from: b.from,
      to: b.to,
      faces: {
        north: { uv: [0, 0, 16, 16], texture: "#0" },
        east:  { uv: [0, 0, 16, 16], texture: "#0" },
        south: { uv: [0, 0, 16, 16], texture: "#0" },
        west:  { uv: [0, 0, 16, 16], texture: "#0" },
        up:    { uv: [0, 0, 16, 16], texture: "#0" },
        down:  { uv: [0, 0, 16, 16], texture: "#0" }
      }
    }))
  };
  const blob = new Blob([JSON.stringify(modelObj, null, 2)], { type: 'application/json' });
  return { blob, filename: `${cleanStem}.json` };
}

/**
 * Exports any existing block or item from the game into a Blockbench project (.bbmodel),
 * complete ZIP archive (.zip), or Minecraft JSON model (.json), extracting the real
 * 64x64 in-game textures from the terrain atlas and 3D geometry boxes.
 */
export async function exportGameBlockToBlockbench(
  blockId: number,
  format: '.bbmodel' | '.zip' | '.json' = '.bbmodel'
): Promise<{ blob: Blob; filename: string; blockName: string }> {
  const def = BLOCK_DEFS[blockId] || BLOCK_DEFS[1];
  const cleanStem = (def.name || `bloco_${blockId}`).toLowerCase().replace(/[^a-z0-9_-]/g, '_');

  // 1. Get 3D boxes for this block
  let boxes = getDefaultBoxesForBlock(blockId);
  if (!boxes || boxes.length === 0) {
    const tileSide = def.tileSide || 3;
    boxes = [
      {
        id: `box_base_cube`,
        name: def.name || 'Cubo Principal',
        from: [0, 0, 0],
        to: [16, 16, 16],
        tileId: tileSide,
        colorHex: '#ffffff',
        rMult: 1.0,
        gMult: 1.0,
        bMult: 1.0,
        visible: true,
        omitBottom: false,
      }
    ];
  }

  // 2. Extract real textures from TextureAtlas
  const sideTex = extractTileDataUrl(def.tileSide) || extractTileDataUrl(3) || '';
  const topTex = (def.tileTop && def.tileTop !== def.tileSide)
    ? (extractTileDataUrl(def.tileTop) || sideTex)
    : sideTex;
  const bottomTex = (def.tileBottom && def.tileBottom !== def.tileSide && def.tileBottom !== def.tileTop)
    ? (extractTileDataUrl(def.tileBottom) || sideTex)
    : sideTex;

  if (format === '.bbmodel') {
    const textures: any[] = [];
    if (sideTex) {
      textures.push({
        name: `${cleanStem}_side.png`,
        folder: 'block',
        namespace: '',
        id: '0',
        source: sideTex
      });
    }
    if (topTex && topTex !== sideTex) {
      textures.push({
        name: `${cleanStem}_top.png`,
        folder: 'block',
        namespace: '',
        id: '1',
        source: topTex
      });
    }
    if (bottomTex && bottomTex !== sideTex && bottomTex !== topTex) {
      textures.push({
        name: `${cleanStem}_bottom.png`,
        folder: 'block',
        namespace: '',
        id: '2',
        source: bottomTex
      });
    }

    const hasTop = topTex && topTex !== sideTex;
    const hasBottom = bottomTex && bottomTex !== sideTex && bottomTex !== topTex;

    const elements = boxes.map((box, idx) => ({
      name: box.name || `Elemento #${idx + 1}`,
      from: box.from,
      to: box.to,
      faces: {
        north: { uv: [0, 0, 16, 16], texture: 0 },
        east:  { uv: [0, 0, 16, 16], texture: 0 },
        south: { uv: [0, 0, 16, 16], texture: 0 },
        west:  { uv: [0, 0, 16, 16], texture: 0 },
        up:    { uv: [0, 0, 16, 16], texture: hasTop ? 1 : 0 },
        down:  { uv: [0, 0, 16, 16], texture: hasBottom ? 2 : 0 }
      }
    }));

    const bbmodelObj = {
      meta: {
        format_version: '4.10',
        model_format: 'free',
        box_uv: false
      },
      name: cleanStem,
      elements,
      textures
    };

    const blob = new Blob([JSON.stringify(bbmodelObj, null, 2)], { type: 'application/json' });
    return { blob, filename: `${cleanStem}.bbmodel`, blockName: def.name };
  }

  if (format === '.zip') {
    const zip = new JSZip();

    // Model JSON
    const modelObj = {
      credit: "Storm Core Blockbench Exporter",
      textures: {
        "0": `block/${cleanStem}_side`,
        "top": `block/${cleanStem}_top`,
        "bottom": `block/${cleanStem}_bottom`,
        "particle": `block/${cleanStem}_side`
      },
      elements: boxes.map((b, idx) => ({
        name: b.name || `Elemento #${idx + 1}`,
        from: b.from,
        to: b.to,
        faces: {
          north: { uv: [0, 0, 16, 16], texture: "#0" },
          east:  { uv: [0, 0, 16, 16], texture: "#0" },
          south: { uv: [0, 0, 16, 16], texture: "#0" },
          west:  { uv: [0, 0, 16, 16], texture: "#0" },
          up:    { uv: [0, 0, 16, 16], texture: (topTex && topTex !== sideTex) ? "#top" : "#0" },
          down:  { uv: [0, 0, 16, 16], texture: (bottomTex && bottomTex !== sideTex) ? "#bottom" : "#0" }
        }
      }))
    };
    zip.file(`${cleanStem}.json`, JSON.stringify(modelObj, null, 2));

    // Textures PNG
    if (sideTex && sideTex.startsWith('data:image/')) {
      const base64Data = sideTex.split(',')[1];
      if (base64Data) {
        zip.file(`${cleanStem}_side.png`, base64Data, { base64: true });
      }
    }
    if (topTex && topTex !== sideTex && topTex.startsWith('data:image/')) {
      const base64Data = topTex.split(',')[1];
      if (base64Data) {
        zip.file(`${cleanStem}_top.png`, base64Data, { base64: true });
      }
    }
    if (bottomTex && bottomTex !== sideTex && bottomTex !== topTex && bottomTex.startsWith('data:image/')) {
      const base64Data = bottomTex.split(',')[1];
      if (base64Data) {
        zip.file(`${cleanStem}_bottom.png`, base64Data, { base64: true });
      }
    }

    // Manifest
    zip.file('manifest.json', JSON.stringify({
      id: def.id,
      identifier: def.identifier,
      name: def.name,
      category: def.category,
      tileSide: def.tileSide,
      tileTop: def.tileTop,
      tileBottom: def.tileBottom,
      source: "Storm Core Game Engine",
      exported_for: "Blockbench 3D Editor"
    }, null, 2));

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    return { blob: zipBlob, filename: `${cleanStem}.zip`, blockName: def.name };
  }

  // Format .json
  const modelObj = {
    credit: "Storm Core Blockbench Exporter",
    textures: {
      "0": `block/${cleanStem}`,
      "particle": `block/${cleanStem}`
    },
    elements: boxes.map((b, idx) => ({
      name: b.name || `Elemento #${idx + 1}`,
      from: b.from,
      to: b.to,
      faces: {
        north: { uv: [0, 0, 16, 16], texture: "#0" },
        east:  { uv: [0, 0, 16, 16], texture: "#0" },
        south: { uv: [0, 0, 16, 16], texture: "#0" },
        west:  { uv: [0, 0, 16, 16], texture: "#0" },
        up:    { uv: [0, 0, 16, 16], texture: "#0" },
        down:  { uv: [0, 0, 16, 16], texture: "#0" }
      }
    }))
  };
  const blob = new Blob([JSON.stringify(modelObj, null, 2)], { type: 'application/json' });
  return { blob, filename: `${cleanStem}.json`, blockName: def.name };
}

