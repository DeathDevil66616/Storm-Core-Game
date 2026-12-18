/**
 * STORM CORE ENGINE — PADRONIZAÇÃO TÉCNICA DO SISTEMA DE BLOCOS
 * 
 * Especificação formal de dimensões físicas, espaço de referência voxel,
 * convenções de UV e resoluções de textura.
 */

// ============================================================================
// 1. DIMENSÃO FÍSICA NO MUNDO
// ============================================================================

/**
 * Dimensão física exata de um bloco cúbico no espaço tridimensional de mundo.
 * Cada bloco sólido ocupa estritamente o cubo unitário [0.0, 1.0] em X, Y e Z.
 */
export const BLOCK_PHYSICAL_SIZE = 1.0;
export const BLOCK_PHYSICAL_X = 1.0;
export const BLOCK_PHYSICAL_Y = 1.0;
export const BLOCK_PHYSICAL_Z = 1.0;

/**
 * Limites normalizados de colisão e malha de uma face sólida cúbica [0, 1].
 */
export const BLOCK_BOUNDS_MIN = 0.0;
export const BLOCK_BOUNDS_MAX = 1.0;

// ============================================================================
// 2. ESPAÇO TÉCNICO DE REFERÊNCIA (VOXEL / MODELAGEM)
// ============================================================================

/**
 * Unidades de referência por eixo por bloco (padrão equivalente ao ecossistema Minecraft).
 * 16 unidades de referência = 1 bloco físico completo (1.0 unidade de mundo).
 * 1 unidade de referência = 1/16 = 0.0625 unidades de mundo.
 */
export const VOXEL_REFERENCE_UNITS = 16;

/** Fator de conversão: unidades de referência (0..16) -> coordenadas de mundo (0.0..1.0) */
export const VOXEL_UNIT_TO_WORLD = 1.0 / VOXEL_REFERENCE_UNITS; // 0.0625

/** Fator de conversão inverso: coordenadas de mundo (0.0..1.0) -> unidades de referência (0..16) */
export const WORLD_TO_VOXEL_UNIT = 16.0;

// ============================================================================
// 3. RESOLUÇÃO PADRÃO DE TEXTURAS & ASSETS
// ============================================================================

/**
 * Resolução padrão dos assets de textura oficiais dos blocos Storm Core (16x16 pixels, adaptativo para 32x32 e 64x64).
 */
export const DEFAULT_TEXTURE_RESOLUTION = 16;

/**
 * Resoluções suportadas pelo pipeline gráfico (a resolução da textura NÃO altera a dimensão física).
 */
export const SUPPORTED_TEXTURE_RESOLUTIONS = [16, 32, 64, 128, 256, 512] as const;
export type SupportedTextureResolution = typeof SUPPORTED_TEXTURE_RESOLUTIONS[number];

// ============================================================================
// 4. CONVENÇÃO DE UV (MAPEAMENTO DE FACES)
// ============================================================================

/**
 * Cada face de um bloco utiliza o espaço normalizado integral [0.0, 1.0] da sua textura.
 */
export const FACE_UV_MIN = 0.0;
export const FACE_UV_MAX = 1.0;

export type BlockFace = 'top' | 'bottom' | 'north' | 'south' | 'east' | 'west' | 'side';

export const ALL_BLOCK_FACES: readonly BlockFace[] = [
  'top',
  'bottom',
  'north',
  'south',
  'east',
  'west',
] as const;

// ============================================================================
// 5. NAMESPACES OFICIAIS & INTEROPERABILIDADE
// ============================================================================

export const OFFICIAL_NAMESPACE = 'sc';
export const MINECRAFT_NAMESPACE = 'minecraft';

// ============================================================================
// 6. FUNÇÕES AUXILIARES DE CONVERSÃO & NORMALIZAÇÃO
// ============================================================================

/**
 * Converte valor na grade de modelagem (0..16) para dimensão métrica de mundo (0.0..1.0).
 */
export function voxelUnitsToWorld(units: number): number {
  return units * VOXEL_UNIT_TO_WORLD;
}

/**
 * Converte dimensão métrica de mundo (0.0..1.0) para unidade de referência voxel (0..16).
 */
export function worldToVoxelUnits(world: number): number {
  return world * WORLD_TO_VOXEL_UNIT;
}

/**
 * Normaliza coordenadas de uma caixa [from, to] definidas em escala 0..16 para [0..1] no mundo.
 */
export function normalizeVoxelBox(
  from: [number, number, number],
  to: [number, number, number]
): {
  minX: number; maxX: number;
  minY: number; maxY: number;
  minZ: number; maxZ: number;
} {
  const minX = Math.max(0.0, Math.min(1.0, Math.min(from[0], to[0]) * VOXEL_UNIT_TO_WORLD));
  const maxX = Math.max(0.0, Math.min(1.0, Math.max(from[0], to[0]) * VOXEL_UNIT_TO_WORLD));
  const minY = Math.max(0.0, Math.min(1.0, Math.min(from[1], to[1]) * VOXEL_UNIT_TO_WORLD));
  const maxY = Math.max(0.0, Math.min(1.0, Math.max(from[1], to[1]) * VOXEL_UNIT_TO_WORLD));
  const minZ = Math.max(0.0, Math.min(1.0, Math.min(from[2], to[2]) * VOXEL_UNIT_TO_WORLD));
  const maxZ = Math.max(0.0, Math.min(1.0, Math.max(from[2], to[2]) * VOXEL_UNIT_TO_WORLD));
  return { minX, maxX, minY, maxY, minZ, maxZ };
}
