import React from 'react';

export interface FallingBlockEntity {
  id: string;
  blockId: number;
  x: number;
  y: number;
  z: number;
  vy: number;
}

export const spawnFallingBlockEntity = (
  xOrBlockId: number,
  yOrX?: number,
  zOrY?: number,
  blkOrZ?: number,
  velY?: number
): void => {
  // Dispatches a falling sand/gravel/block physics entity if needed
};

export const triggerWorldGravityCollapse = (
  x: number,
  y: number,
  z: number,
  getBlockFn?: (bx: number, by: number, bz: number) => number,
  onBlockChanged?: (bx: number, by: number, bz: number) => void
): void => {
  // Evaluates sand/gravel unsupported column collapse
};

export const FallingBlocksRenderer: React.FC = () => null;
