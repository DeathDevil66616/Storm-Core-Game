import React, { useEffect, useState } from 'react';
import * as THREE from 'three';
import {
  getTentBedrollTexture,
  getTentCanvasTexture,
  getTentInnerCanvasTexture,
  getTentRopeTexture,
  getTentWoodPoleTexture,
} from '../../world/structures/TentStructure';
import { composePartMatrix, mergeTransformedGeometries } from '../../world/structures/StructureBatchUtils';

export interface TentMesh3DProps {
  position?: [number, number, number];
  rotationY?: number;
  scale?: number;
}

export interface SharedTentAssets {
  canvasWallsGeo: THREE.BufferGeometry;
  canvasWallsMat: THREE.MeshStandardMaterial;
  backTriangleGeo: THREE.BufferGeometry;
  backTriangleMat: THREE.MeshStandardMaterial;
  groundAndPillowGeo: THREE.BufferGeometry;
  groundAndPillowMat: THREE.MeshStandardMaterial;
  bedrollGeo: THREE.BufferGeometry;
  bedrollMat: THREE.MeshStandardMaterial;
  woodFrameGeo: THREE.BufferGeometry;
  woodFrameMat: THREE.MeshStandardMaterial;
  ropeCoilsGeo: THREE.BufferGeometry;
  ropeCoilsMat: THREE.MeshStandardMaterial;
}

let _sharedTentAssets: SharedTentAssets | null = null;
let _sharedTentRefCount = 0;

export function getSharedTentAssets(): SharedTentAssets {
  if (_sharedTentAssets) return _sharedTentAssets;

  const canvasTex = getTentCanvasTexture();
  const innerTex = getTentInnerCanvasTexture();
  const woodTex = getTentWoodPoleTexture();
  const ropeTex = getTentRopeTexture();
  const bedrollTex = getTentBedrollTexture();

  // Dimensions of the A-frame tent (local origin y=0 is ground bottom)
  const halfW = 0.88;
  const halfD = 1.04;
  const ridgeH = 1.48;
  const slopeLen = Math.hypot(halfW, ridgeH);
  const slopeAngle = Math.atan2(halfW, ridgeH);
  const poleLen = Math.hypot(halfW * 0.42, ridgeH + 0.24) + 0.14;

  // 1. Merged left & right sloped canvas roof walls (2 boxes -> 1 draw call)
  const wallBox = new THREE.BoxGeometry(0.045, slopeLen, halfD * 2.02);
  const canvasWallsGeo = mergeTransformedGeometries([
    { geometry: wallBox, matrix: composePartMatrix([-halfW * 0.5, ridgeH * 0.5, 0], [0, 0, -slopeAngle]) },
    { geometry: wallBox, matrix: composePartMatrix([halfW * 0.5, ridgeH * 0.5, 0], [0, 0, slopeAngle]) },
  ]);
  wallBox.dispose();
  const canvasWallsMat = new THREE.MeshStandardMaterial({
    map: canvasTex,
    roughness: 0.94,
    metalness: 0.02,
  });

  // 2. Triangular rear canvas panel (1 draw call)
  const backTriangleGeo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    -halfW, 0.01, -halfD,
    halfW, 0.01, -halfD,
    0, ridgeH, -halfD,
  ]);
  const uvs = new Float32Array([
    0, 1,
    1, 1,
    0.5, 0,
  ]);
  backTriangleGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  backTriangleGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  backTriangleGeo.computeVertexNormals();
  backTriangleGeo.computeBoundingBox();
  backTriangleGeo.computeBoundingSphere();
  const backTriangleMat = new THREE.MeshStandardMaterial({
    map: innerTex,
    color: '#b9a385',
    side: THREE.DoubleSide,
    roughness: 0.95,
  });

  // 3. Merged untextured interior ground mat + pillow with baked vertex colors (2 boxes -> 1 draw call)
  const groundBox = new THREE.BoxGeometry(halfW * 1.56, 0.03, halfD * 1.72);
  const pillowBox = new THREE.BoxGeometry(0.46, 0.09, 0.24);
  const groundAndPillowGeo = mergeTransformedGeometries(
    [
      {
        geometry: groundBox,
        matrix: composePartMatrix([0, 0.018, -0.06]),
        color: new THREE.Color('#3c2f25'),
      },
      {
        geometry: pillowBox,
        matrix: composePartMatrix([-0.14, 0.11, -0.66], [0, 0.06, 0]),
        color: new THREE.Color('#d8cbb5'),
      },
    ],
    { includeColors: true }
  );
  groundBox.dispose();
  pillowBox.dispose();
  const groundAndPillowMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
  });

  // 4. Explorer bedroll (1 draw call)
  const rawBedroll = new THREE.BoxGeometry(0.58, 0.08, 1.32);
  const bedrollGeo = mergeTransformedGeometries([
    { geometry: rawBedroll, matrix: composePartMatrix([-0.14, 0.06, -0.14], [0, 0.06, 0]) },
  ]);
  rawBedroll.dispose();
  const bedrollMat = new THREE.MeshStandardMaterial({
    map: bedrollTex,
    roughness: 0.93,
  });

  // 5. Merged wooden poles, ridge beam, corner legs, and stakes (12 boxes -> 1 draw call)
  const ridgeGeo = new THREE.BoxGeometry(0.09, 0.09, halfD * 2.18);
  const frontPostGeo = new THREE.BoxGeometry(0.09, ridgeH + 0.02, 0.09);
  const frontXGeo = new THREE.BoxGeometry(0.08, 0.52, 0.08);
  const legGeo = new THREE.BoxGeometry(0.065, poleLen * 0.86, 0.065);
  const rearXGeo = new THREE.BoxGeometry(0.075, 0.46, 0.075);
  const stakeGeo = new THREE.BoxGeometry(0.045, 0.18, 0.045);

  const woodFrameGeo = mergeTransformedGeometries([
    { geometry: ridgeGeo, matrix: composePartMatrix([0, ridgeH + 0.02, 0]) },
    { geometry: frontPostGeo, matrix: composePartMatrix([0.14, ridgeH * 0.5, halfD + 0.03]) },
    { geometry: frontXGeo, matrix: composePartMatrix([0.02, ridgeH + 0.05, halfD + 0.04], [0, 0, -0.56]) },
    { geometry: frontXGeo, matrix: composePartMatrix([-0.02, ridgeH + 0.05, halfD + 0.04], [0, 0, 0.56]) },
    { geometry: legGeo, matrix: composePartMatrix([-halfW * 0.46, ridgeH * 0.5, halfD + 0.01], [0, 0, -slopeAngle]) },
    { geometry: legGeo, matrix: composePartMatrix([halfW * 0.46, ridgeH * 0.5, halfD + 0.01], [0, 0, slopeAngle]) },
    { geometry: rearXGeo, matrix: composePartMatrix([0.02, ridgeH + 0.04, -halfD - 0.03], [0, 0, -0.56]) },
    { geometry: rearXGeo, matrix: composePartMatrix([-0.02, ridgeH + 0.04, -halfD - 0.03], [0, 0, 0.56]) },
    { geometry: stakeGeo, matrix: composePartMatrix([-halfW - 0.08, 0.08, halfD - 0.05], [0, 0, 0.35]) },
    { geometry: stakeGeo, matrix: composePartMatrix([halfW + 0.08, 0.08, halfD - 0.05], [0, 0, -0.35]) },
    { geometry: stakeGeo, matrix: composePartMatrix([-halfW - 0.08, 0.08, -halfD + 0.05], [0, 0, 0.35]) },
    { geometry: stakeGeo, matrix: composePartMatrix([halfW + 0.08, 0.08, -halfD + 0.05], [0, 0, -0.35]) },
  ]);
  ridgeGeo.dispose();
  frontPostGeo.dispose();
  frontXGeo.dispose();
  legGeo.dispose();
  rearXGeo.dispose();
  stakeGeo.dispose();
  const woodFrameMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.9,
  });

  // 6. Merged hemp rope coils (2 boxes -> 1 draw call)
  const frontRopeGeo = new THREE.BoxGeometry(0.15, 0.13, 0.14);
  const rearRopeGeo = new THREE.BoxGeometry(0.14, 0.12, 0.13);
  const ropeCoilsGeo = mergeTransformedGeometries([
    { geometry: frontRopeGeo, matrix: composePartMatrix([0, ridgeH + 0.02, halfD + 0.04], [0.12, 0, 0.08]) },
    { geometry: rearRopeGeo, matrix: composePartMatrix([0, ridgeH + 0.01, -halfD - 0.03], [-0.1, 0, -0.08]) },
  ]);
  frontRopeGeo.dispose();
  rearRopeGeo.dispose();
  const ropeCoilsMat = new THREE.MeshStandardMaterial({
    map: ropeTex,
    roughness: 0.95,
  });

  const assets: SharedTentAssets = {
    canvasWallsGeo,
    canvasWallsMat,
    backTriangleGeo,
    backTriangleMat,
    groundAndPillowGeo,
    groundAndPillowMat,
    bedrollGeo,
    bedrollMat,
    woodFrameGeo,
    woodFrameMat,
    ropeCoilsGeo,
    ropeCoilsMat,
  };
  _sharedTentAssets = assets;
  return assets;
}

export function acquireSharedTentAssets(): SharedTentAssets {
  const assets = getSharedTentAssets();
  _sharedTentRefCount++;
  return assets;
}

export function releaseSharedTentAssets(): void {
  if (_sharedTentRefCount > 0) {
    _sharedTentRefCount--;
  }
  if (_sharedTentRefCount === 0) {
    disposeSharedTentAssets();
  }
}

export function getSharedTentAssetRefCount(): number {
  return _sharedTentRefCount;
}

export function disposeSharedTentAssets(): void {
  if (!_sharedTentAssets) return;
  const a = _sharedTentAssets;
  a.canvasWallsGeo.dispose();
  a.canvasWallsMat.dispose();
  a.backTriangleGeo.dispose();
  a.backTriangleMat.dispose();
  a.groundAndPillowGeo.dispose();
  a.groundAndPillowMat.dispose();
  a.bedrollGeo.dispose();
  a.bedrollMat.dispose();
  a.woodFrameGeo.dispose();
  a.woodFrameMat.dispose();
  a.ropeCoilsGeo.dispose();
  a.ropeCoilsMat.dispose();
  _sharedTentAssets = null;
  _sharedTentRefCount = 0;
}

/**
 * Reusable 3D Medieval Explorer A-Frame Canvas Tent (batched into 6 shared meshes):
 * - Sloped stitched linen canvas roof panels with weathered mud trim & cloth patches
 * - Shaded interior & explorer bedroll inside
 * - Crossed wooden ridge poles at front and rear lashed with hemp rope
 * - Wooden front support post and ground corner stakes
 */
export function TentMesh3D({
  position = [0, 0, 0],
  rotationY = 0,
  scale = 1,
}: TentMesh3DProps) {
  const [assets, setAssets] = useState<SharedTentAssets | null>(null);

  useEffect(() => {
    const acquired = acquireSharedTentAssets();
    setAssets(acquired);
    return () => {
      setAssets(null);
      releaseSharedTentAssets();
    };
  }, []);

  if (!assets) return null;

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={[scale, scale, scale]}>
      <mesh geometry={assets.canvasWallsGeo} material={assets.canvasWallsMat} castShadow receiveShadow />
      <mesh geometry={assets.backTriangleGeo} material={assets.backTriangleMat} castShadow receiveShadow />
      <mesh geometry={assets.groundAndPillowGeo} material={assets.groundAndPillowMat} castShadow receiveShadow />
      <mesh geometry={assets.bedrollGeo} material={assets.bedrollMat} castShadow receiveShadow />
      <mesh geometry={assets.woodFrameGeo} material={assets.woodFrameMat} castShadow receiveShadow />
      <mesh geometry={assets.ropeCoilsGeo} material={assets.ropeCoilsMat} castShadow />
    </group>
  );
}
