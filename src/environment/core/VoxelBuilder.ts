import * as THREE from 'three';
import type { VoxelBoxSpec } from './types';

/** Base voxel unit: 1/16 of a game block (coherent 16x16x16 texel grid per block). */
export const VOXEL_UNIT = 1 / 16;

const _tmpColor = new THREE.Color();
const _rotEuler = new THREE.Euler(0, 0, 0, 'YZX');
const _rotQuat = new THREE.Quaternion();
const _rotVec = new THREE.Vector3();
const _normVec = new THREE.Vector3();
const _pivotVec = new THREE.Vector3();

interface FaceDef {
  dir: [number, number, number];
  shade: number;
  corners: [
    [number, number, number],
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ];
}

// Crisp directional voxel lighting shades (+Y sun crown, +Z front key, +X side, -X/-Z cool bounce)
const FACES: FaceDef[] = [
  // +Y (Top)
  {
    dir: [0, 1, 0],
    shade: 1.04,
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
  },
  // -Y (Bottom)
  {
    dir: [0, -1, 0],
    shade: 0.56,
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
  },
  // +X (East)
  {
    dir: [1, 0, 0],
    shade: 0.87,
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
  },
  // -X (West)
  {
    dir: [-1, 0, 0],
    shade: 0.77,
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
  },
  // +Z (South)
  {
    dir: [0, 0, 1],
    shade: 0.94,
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
  },
  // -Z (North)
  {
    dir: [0, 0, -1],
    shade: 0.75,
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
  },
];

/** Deterministic integer hash in [0, 1) */
export function vHash(a: number, b: number, c: number = 0): number {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function expandSubdividedBoxes(rawBoxes: VoxelBoxSpec[]): VoxelBoxSpec[] {
  const expanded: VoxelBoxSpec[] = [];

  for (let i = 0; i < rawBoxes.length; i++) {
    const b = rawBoxes[i];
    const x0 = Math.min(b.x0, b.x1);
    const x1 = Math.max(b.x0, b.x1);
    const y0 = Math.min(b.y0, b.y1);
    const y1 = Math.max(b.y0, b.y1);
    const z0 = Math.min(b.z0, b.z1);
    const z1 = Math.max(b.z0, b.z1);

    const sx = x1 - x0;
    const sy = y1 - y0;
    const sz = z1 - z0;
    if (sx <= 0.001 || sy <= 0.001 || sz <= 0.001) continue;

    // Subdivide only when requested and axis-aligned (rotated/thin petals are already sculpted contours)
    const shouldSub = Boolean(b.subdivide) && !b.rot && (sx > 2.4 || sy > 2.4 || sz > 2.4);
    if (!shouldSub) {
      expanded.push({ ...b, x0, x1, y0, y1, z0, z1 });
      continue;
    }

    const stepX = sx > 8 ? 2.0 : sx > 3 ? 1.5 : sx;
    const stepY = sy > 8 ? 2.0 : sy > 3 ? 1.5 : sy;
    const stepZ = sz > 8 ? 2.0 : sz > 3 ? 1.5 : sz;

    const nx = Math.max(1, Math.round(sx / stepX));
    const ny = Math.max(1, Math.round(sy / stepY));
    const nz = Math.max(1, Math.round(sz / stepZ));
    const dx = sx / nx;
    const dy = sy / ny;
    const dz = sz / nz;

    const pal = b.palette && b.palette.length > 0 ? b.palette : [b.color];
    const grain = b.grain ?? 0.06;

    for (let ix = 0; ix < nx; ix++) {
      for (let iy = 0; iy < ny; iy++) {
        for (let iz = 0; iz < nz; iz++) {
          // Skip strictly interior solid cells that are hidden inside large volumes
          const isShell =
            ix === 0 ||
            ix === nx - 1 ||
            iy === 0 ||
            iy === ny - 1 ||
            iz === 0 ||
            iz === nz - 1;
          if (!isShell) continue;

          // Directional grain streaking along wood logs ('x'), bark ('y'), or sand ripples ('z')
          let h: number;
          if (b.grainAxis === 'x') {
            h = vHash(Math.floor(ix * 0.45), iy * 7 + iz * 11, i);
          } else if (b.grainAxis === 'y') {
            h = vHash(ix * 7 + iz * 11, Math.floor(iy * 0.45), i);
          } else if (b.grainAxis === 'z') {
            h = vHash(ix * 7 + iy * 11, Math.floor(iz * 0.45), i);
          } else {
            h = vHash(ix * 13 + iy * 31, iz * 19 + i, 77);
          }

          const col = pal[Math.floor(h * pal.length) % pal.length];
          const localGrain = 1.0 + (h - 0.5) * 2.0 * grain;

          expanded.push({
            x0: x0 + ix * dx,
            x1: x0 + (ix + 1) * dx,
            y0: y0 + iy * dy,
            y1: y0 + (iy + 1) * dy,
            z0: z0 + iz * dz,
            z1: z0 + (iz + 1) * dz,
            color: col,
            grain: localGrain, // carry multiplicative tint factor
            sway: b.sway,
            emissive: b.emissive,
            lod1: b.lod1,
            omitBottom: iy === 0 ? b.omitBottom : false,
          });
        }
      }
    }
  }

  return expanded;
}

/**
 * Compiles strictly axis-aligned cubic/rectangular-prism boxes into an optimized BufferGeometry:
 * - Centered on XZ (0, 0) with bottom pivot strictly at y = 0
 * - Directional face shading + 3D spatial contact AO + crevice darkening
 * - Automatic surface brick grain on subdivided volumes in LOD0 (fast simplified prisms in LOD1)
 */
export function compileVoxelBoxes(
  rawBoxes: VoxelBoxSpec[],
  options: { isLod1?: boolean } = {}
): { geometry: THREE.BufferGeometry; boundingBox: THREE.Box3 } {
  const isLod1 = Boolean(options.isLod1);

  const sourceBoxes = isLod1 ? rawBoxes : expandSubdividedBoxes(rawBoxes);

  // Filter & normalize boxes
  const boxes: VoxelBoxSpec[] = [];
  let minYTex = Infinity;
  let maxYTex = -Infinity;

  for (let i = 0; i < sourceBoxes.length; i++) {
    const b = sourceBoxes[i];
    if (isLod1 && b.lod1 === false) continue;
    const x0 = Math.min(b.x0, b.x1);
    const x1 = Math.max(b.x0, b.x1);
    const y0 = Math.min(b.y0, b.y1);
    const y1 = Math.max(b.y0, b.y1);
    const z0 = Math.min(b.z0, b.z1);
    const z1 = Math.max(b.z0, b.z1);
    if (x1 - x0 <= 0.001 || y1 - y0 <= 0.001 || z1 - z0 <= 0.001) continue;

    if (
      isLod1 &&
      b.lod1 !== true &&
      x1 - x0 <= 1.1 &&
      y1 - y0 <= 1.1 &&
      z1 - z0 <= 1.1 &&
      sourceBoxes.length > 10
    ) {
      continue;
    }

    if (y0 < minYTex) minYTex = y0;
    if (y1 > maxYTex) maxYTex = y1;
    boxes.push({ ...b, x0, x1, y0, y1, z0, z1 });
  }

  if (boxes.length === 0 && rawBoxes.length > 0) {
    for (let i = 0; i < rawBoxes.length; i++) {
      const b = rawBoxes[i];
      const x0 = Math.min(b.x0, b.x1);
      const x1 = Math.max(b.x0, b.x1);
      const y0 = Math.min(b.y0, b.y1);
      const y1 = Math.max(b.y0, b.y1);
      const z0 = Math.min(b.z0, b.z1);
      const z1 = Math.max(b.z0, b.z1);
      if (y0 < minYTex) minYTex = y0;
      if (y1 > maxYTex) maxYTex = y1;
      boxes.push({ ...b, x0, x1, y0, y1, z0, z1 });
    }
  }

  const yAnchorTex = Number.isFinite(minYTex) ? minYTex : 0;
  const totalHeightTex = Math.max(1, maxYTex - yAnchorTex);

  // Build coarse 3D spatial occupancy hash set for fast vertex Ambient Occlusion in LOD0
  const occupancy = new Set<number>();
  if (!isLod1 && boxes.length <= 1600) {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.rot) continue;
      const minDim = Math.min(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0);
      if (minDim < 0.42) continue;
      const gx0 = Math.floor(b.x0 + 0.15);
      const gx1 = Math.ceil(b.x1 - 0.15) - 1;
      const gy0 = Math.floor(b.y0 - yAnchorTex + 0.15);
      const gy1 = Math.ceil(b.y1 - yAnchorTex - 0.15) - 1;
      const gz0 = Math.floor(b.z0 + 0.15);
      const gz1 = Math.ceil(b.z1 - 0.15) - 1;
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gy = gy0; gy <= gy1; gy++) {
          for (let gz = gz0; gz <= gz1; gz++) {
            const key =
              (((gx + 64) & 0x7f) << 14) | (((gy + 32) & 0x7f) << 7) | ((gz + 64) & 0x7f);
            occupancy.add(key);
          }
        }
      }
    }
  }

  const hasOcc = (gx: number, gy: number, gz: number): number => {
    const key = (((gx + 64) & 0x7f) << 14) | (((gy + 32) & 0x7f) << 7) | ((gz + 64) & 0x7f);
    return occupancy.has(key) ? 1 : 0;
  };

  let maxVerts = 0;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const isThin = Math.min(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0) < 0.42;
    const skipBottom =
      b.omitBottom === true ||
      (!b.rot && !isThin && b.omitBottom !== false && b.y0 - yAnchorTex <= 0.01);
    maxVerts += (skipBottom ? 5 : 6) * 4;
  }

  const positions = new Float32Array(maxVerts * 3);
  const normals = new Float32Array(maxVerts * 3);
  const colors = new Float32Array(maxVerts * 3);
  const sways = new Float32Array(maxVerts);
  const emissives = new Float32Array(maxVerts);
  const indices = new Uint32Array((maxVerts / 4) * 6);

  let vCursor = 0;
  let iCursor = 0;
  const bbox = new THREE.Box3();

  for (let bi = 0; bi < boxes.length; bi++) {
    const b = boxes[bi];
    const wx0 = b.x0 * VOXEL_UNIT;
    const wx1 = b.x1 * VOXEL_UNIT;
    const wy0 = (b.y0 - yAnchorTex) * VOXEL_UNIT;
    const wy1 = (b.y1 - yAnchorTex) * VOXEL_UNIT;
    const wz0 = b.z0 * VOXEL_UNIT;
    const wz1 = b.z1 * VOXEL_UNIT;

    const dx = wx1 - wx0;
    const dy = wy1 - wy0;
    const dz = wz1 - wz0;

    const hasRot = Boolean(b.rot);
    if (hasRot && b.rot) {
      _rotEuler.set(b.rot[0], b.rot[1], b.rot[2], b.rotOrder ?? 'YZX');
      _rotQuat.setFromEuler(_rotEuler);
      if (b.pivot) {
        _pivotVec.set(
          b.pivot[0] * VOXEL_UNIT,
          (b.pivot[1] - yAnchorTex) * VOXEL_UNIT,
          b.pivot[2] * VOXEL_UNIT
        );
      } else {
        _pivotVec.set((wx0 + wx1) * 0.5, (wy0 + wy1) * 0.5, (wz0 + wz1) * 0.5);
      }
    }

    _tmpColor.set(b.color).convertSRGBToLinear();
    const grainMult =
      b.grain !== undefined && b.grain > 0.5 ? b.grain : 1.0 + (vHash(bi, 9, 3) - 0.5) * 0.05;
    const baseR = _tmpColor.r * grainMult;
    const baseG = _tmpColor.g * grainMult;
    const baseB = _tmpColor.b * grainMult;

    const boxSway = b.sway ?? 0;
    const boxEmissive = b.emissive ?? 0;
    const isThin = Math.min(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0) < 0.42;
    const skipBottom =
      b.omitBottom === true ||
      (!hasRot && !isThin && b.omitBottom !== false && wy0 <= 0.0005);

    for (let fi = 0; fi < 6; fi++) {
      if (fi === 1 && skipBottom) continue;
      const face = FACES[fi];
      const baseVertex = vCursor;

      let nx = face.dir[0];
      let ny = face.dir[1];
      let nz = face.dir[2];
      let faceShade = face.shade;
      if (hasRot) {
        _normVec.set(nx, ny, nz).applyQuaternion(_rotQuat);
        nx = _normVec.x;
        ny = _normVec.y;
        nz = _normVec.z;
        // Soft directional voxel shade interpolated from rotated normal so thin petals stay bright
        faceShade = 0.88 + ny * 0.14 + Math.abs(nz) * 0.04;
      }

      for (let ci = 0; ci < 4; ci++) {
        const corner = face.corners[ci];
        let px = wx0 + corner[0] * dx;
        let py = wy0 + corner[1] * dy;
        let pz = wz0 + corner[2] * dz;

        if (hasRot) {
          _rotVec.set(px - _pivotVec.x, py - _pivotVec.y, pz - _pivotVec.z).applyQuaternion(_rotQuat);
          px = _pivotVec.x + _rotVec.x;
          py = _pivotVec.y + _rotVec.y;
          pz = _pivotVec.z + _rotVec.z;
        }

        const v3 = vCursor * 3;
        positions[v3] = px;
        positions[v3 + 1] = py;
        positions[v3 + 2] = pz;

        normals[v3] = nx;
        normals[v3 + 1] = ny;
        normals[v3 + 2] = nz;

        const hNorm = Math.min(1, Math.max(0, py / VOXEL_UNIT / totalHeightTex));
        const contactAo = isThin ? 0.96 + 0.04 * Math.min(1, py / (3.0 * VOXEL_UNIT)) : 0.85 + 0.15 * Math.min(1, py / (3.5 * VOXEL_UNIT));

        // 3D crevice ambient occlusion on LOD0 solid surfaces (bypassed for thin petals & leaves)
        let cornerAo = 1.0;
        if (!isLod1 && !hasRot && !isThin && occupancy.size > 0 && boxEmissive <= 0.05) {
          const vx = Math.round(b.x0 + corner[0] * (b.x1 - b.x0) + face.dir[0] * 0.6);
          const vy = Math.round(b.y0 - yAnchorTex + corner[1] * (b.y1 - b.y0) + face.dir[1] * 0.6);
          const vz = Math.round(b.z0 + corner[2] * (b.z1 - b.z0) + face.dir[2] * 0.6);
          let occCount = 0;
          if (face.dir[1] !== 0) {
            occCount =
              hasOcc(vx - 1, vy, vz) +
              hasOcc(vx + 1, vy, vz) +
              hasOcc(vx, vy, vz - 1) +
              hasOcc(vx, vy, vz + 1);
          } else if (face.dir[0] !== 0) {
            occCount =
              hasOcc(vx, vy + 1, vz) +
              hasOcc(vx, vy - 1, vz) +
              hasOcc(vx, vy, vz - 1) +
              hasOcc(vx, vy, vz + 1);
          } else {
            occCount =
              hasOcc(vx, vy + 1, vz) +
              hasOcc(vx, vy - 1, vz) +
              hasOcc(vx - 1, vy, vz) +
              hasOcc(vx + 1, vy, vz);
          }
          cornerAo = 1.0 - Math.min(3, occCount) * 0.075;
        }

        const shade = (boxEmissive > 0.4 ? Math.max(0.88, faceShade) : faceShade) * contactAo * cornerAo;

        colors[v3] = baseR * shade;
        colors[v3 + 1] = baseG * shade;
        colors[v3 + 2] = baseB * shade;

        sways[vCursor] = boxSway > 0 ? boxSway * Math.pow(hNorm, 1.35) : 0;
        emissives[vCursor] = boxEmissive;

        if (px < bbox.min.x) bbox.min.x = px;
        if (py < bbox.min.y) bbox.min.y = py;
        if (pz < bbox.min.z) bbox.min.z = pz;
        if (px > bbox.max.x) bbox.max.x = px;
        if (py > bbox.max.y) bbox.max.y = py;
        if (pz > bbox.max.z) bbox.max.z = pz;

        vCursor++;
      }

      indices[iCursor++] = baseVertex;
      indices[iCursor++] = baseVertex + 1;
      indices[iCursor++] = baseVertex + 2;
      indices[iCursor++] = baseVertex;
      indices[iCursor++] = baseVertex + 2;
      indices[iCursor++] = baseVertex + 3;
    }
  }

  if (vCursor === 0) {
    bbox.makeEmpty();
    bbox.expandByPoint(new THREE.Vector3(0, 0, 0));
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions.subarray(0, vCursor * 3), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals.subarray(0, vCursor * 3), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors.subarray(0, vCursor * 3), 3));
  geo.setAttribute('aSway', new THREE.BufferAttribute(sways.subarray(0, vCursor), 1));
  geo.setAttribute('aEmissive', new THREE.BufferAttribute(emissives.subarray(0, vCursor), 1));
  geo.setIndex(new THREE.BufferAttribute(indices.subarray(0, iCursor), 1));
  geo.boundingBox = bbox.clone();
  geo.boundingSphere = new THREE.Sphere();
  bbox.getBoundingSphere(geo.boundingSphere);

  return { geometry: geo, boundingBox: bbox };
}

/**
 * Stepped tapering 3D grass blade built from 3-4 stacked cubic tiers (wide dark base -> bright sunlit tip).
 */
export function pushGrassBlade(
  out: VoxelBoxSpec[],
  cx: number,
  cz: number,
  width: number,
  heightTex: number,
  palette: [string, string, string],
  tipColor?: string
): void {
  const half = width * 0.5;
  const hBase = Math.max(1.2, Math.round(heightTex * 0.32));
  const hMid = Math.max(hBase + 1.2, Math.round(heightTex * 0.68));

  // Thicker dark lower stalk
  out.push({
    x0: cx - half * 1.15,
    y0: 0,
    z0: cz - half * 1.15,
    x1: cx + half * 1.15,
    y1: hBase,
    z1: cz + half * 1.15,
    color: palette[0],
    sway: 0.65,
    lod1: true,
  });
  // Mid shaft slightly shifted for stepped organic silhouette
  out.push({
    x0: cx - half,
    y0: hBase,
    z0: cz - half,
    x1: cx + half,
    y1: hMid,
    z1: cz + half,
    color: palette[1],
    sway: 0.9,
    lod1: true,
  });

  if (tipColor && heightTex >= 6) {
    const hNeck = Math.max(hMid + 1, heightTex - 3.2);
    if (hNeck > hMid) {
      out.push({
        x0: cx - half * 0.85,
        y0: hMid,
        z0: cz - half * 0.85,
        x1: cx + half * 0.85,
        y1: hNeck,
        z1: cz + half * 0.85,
        color: palette[2],
        sway: 1.0,
        lod1: true,
      });
    }
    // Layered golden yellow reed / flower plume tip
    out.push(
      {
        x0: cx - half * 1.3,
        y0: hNeck,
        z0: cz - half * 1.3,
        x1: cx + half * 1.3,
        y1: heightTex - 1.0,
        z1: cz + half * 1.3,
        color: tipColor,
        sway: 1.05,
        lod1: true,
      },
      {
        x0: cx - half * 0.8,
        y0: heightTex - 1.0,
        z0: cz - half * 0.8,
        x1: cx + half * 0.8,
        y1: heightTex,
        z1: cz + half * 0.8,
        color: '#FFF27A',
        sway: 1.1,
        lod1: false,
      }
    );
  } else {
    // Tapered bright tip
    out.push({
      x0: cx - half * 0.78,
      y0: hMid,
      z0: cz - half * 0.78,
      x1: cx + half * 0.78,
      y1: heightTex,
      z1: cz + half * 0.78,
      color: palette[2],
      sway: 1.0,
      lod1: true,
    });
  }
}

/**
 * Full-block 3D voxel grass carpet covering the entire 16x16 surface of a block ([-7.8, +7.8] in XZ).
 * Distributes volumetric rectangular-prism blades across a full block grid (never flat X-crossed planes).
 */
export function pushFullBlockGrassCarpet(
  out: VoxelBoxSpec[],
  seed: number,
  gridSize: number,
  minH: number,
  maxH: number,
  palette: [string, string, string],
  options: {
    extraUnderstory?: number;
    tipColor?: string;
    tipChance?: number;
    bladeWidth?: number;
  } = {}
): void {
  const halfSpan = 7.35; // Covers full 16x16 texel block top edge-to-edge once blades lean slightly
  const step = (halfSpan * 2) / Math.max(1, gridSize - 1);
  const baseWidth = options.bladeWidth ?? 1.05;
  const tipColor = options.tipColor;
  const tipChance = options.tipChance ?? 0;

  let idx = 0;
  for (let gx = 0; gx < gridSize; gx++) {
    for (let gz = 0; gz < gridSize; gz++) {
      const h1 = vHash(seed + gx * 17, gz * 31, 11);
      const h2 = vHash(seed + gz * 23, gx * 19, 23);
      const h3 = vHash(seed + gx * 13, gz * 29, 37);
      const h4 = vHash(seed + gx * 41, gz * 7, 53);
      const h5 = vHash(seed + gz * 37, gx * 11, 71);

      const jitterX = (h1 - 0.5) * step * 0.72;
      const jitterZ = (h2 - 0.5) * step * 0.72;
      const cx = Math.max(-7.5, Math.min(7.5, -halfSpan + gx * step + jitterX));
      const cz = Math.max(-7.5, Math.min(7.5, -halfSpan + gz * step + jitterZ));

      const bladeH = minH + h3 * (maxH - minH);
      const w = baseWidth * (0.86 + h4 * 0.34);
      const thick = w * 0.42;
      const yaw = h4 * Math.PI * 2;
      const lean = 0.06 + h5 * 0.14;
      const pivot: [number, number, number] = [cx, 0, cz];

      const hMid = Math.max(1.1, bladeH * 0.56);
      const isLod1Blade = (gx + gz) % 2 === 0 && (idx % 3 !== 2);

      // Lower volumetric blade rooted flush on block top
      out.push({
        x0: cx - w * 0.5,
        y0: 0,
        z0: cz - thick * 0.5,
        x1: cx + w * 0.5,
        y1: hMid,
        z1: cz + thick * 0.5,
        color: h3 < 0.35 ? palette[0] : palette[1],
        sway: 0.48,
        rot: [0, yaw, lean],
        pivot,
        omitBottom: true,
        lod1: isLod1Blade,
      });

      // Stepped arching tip segment
      const tipShift = Math.sin(lean) * hMid * 0.28;
      const hasYellowPlume = Boolean(tipColor) && h5 < tipChance && bladeH >= 7.5;
      const tipPivot: [number, number, number] = [cx, hMid * 0.88, cz];

      out.push({
        x0: cx - w * 0.32 + tipShift,
        y0: hMid * 0.9,
        z0: cz - thick * 0.38,
        x1: cx + w * 0.32 + tipShift,
        y1: bladeH,
        z1: cz + thick * 0.38,
        color: hasYellowPlume && tipColor ? tipColor : h3 > 0.55 ? palette[2] : palette[1],
        sway: 0.98,
        rot: [0, yaw, lean + 0.14],
        pivot: tipPivot,
        omitBottom: true,
        lod1: isLod1Blade && bladeH >= 6.0,
      });

      idx++;
    }
  }

  // Additional low lush under-blades between grid cells so dense/tall grass fills 100% of the block base
  const extra = options.extraUnderstory ?? 0;
  for (let i = 0; i < extra; i++) {
    const rx = vHash(seed + 901, i * 13, 3) * 2 - 1;
    const rz = vHash(seed + 907, i * 17, 5) * 2 - 1;
    const rh = vHash(seed + 911, i * 23, 7);
    const ry = vHash(seed + 919, i * 29, 9);
    const cx = rx * 7.25;
    const cz = rz * 7.25;
    const h = 2.4 + rh * Math.max(2.2, minH * 0.72);
    const w = baseWidth * 0.92;
    const thick = w * 0.42;
    const yaw = ry * Math.PI * 2;
    const lean = 0.14 + rh * 0.16;

    out.push({
      x0: cx - w * 0.5,
      y0: 0,
      z0: cz - thick * 0.5,
      x1: cx + w * 0.5,
      y1: h,
      z1: cz + thick * 0.5,
      color: rh > 0.5 ? palette[1] : palette[0],
      sway: 0.52,
      rot: [0, yaw, lean],
      pivot: [cx, 0, cz],
      omitBottom: true,
      lod1: false,
    });
  }
}

/**
 * Thin, seamlessly connected botanical fern/palm frond with tapered outer leaflets.
 */
export function pushSteppedFrond(
  out: VoxelBoxSpec[],
  dirX: number,
  dirZ: number,
  steps: number,
  baseY: number,
  stepLen: number,
  palette: [string, string, string]
): void {
  const angleY = Math.atan2(-dirZ, dirX);
  const totalLen = Math.max(2.6, steps * stepLen);
  const pivot: [number, number, number] = [0, baseY, 0];

  for (let s = 0; s < steps; s++) {
    const t0 = s / steps;
    const t1 = (s + 1.08) / steps;
    const r0 = t0 * totalLen;
    const r1 = t1 * totalLen;
    const arcY = Math.sin(t0 * Math.PI * 0.72) * (steps * 0.78) - t0 * 0.85;
    const col = t0 < 0.34 ? palette[0] : t0 < 0.72 ? palette[1] : palette[2];

    // Continuous central leaf midrib connected directly from crown center (0, baseY, 0)
    out.push({
      x0: r0,
      y0: baseY + arcY - 0.14,
      z0: -0.26,
      x1: r1,
      y1: baseY + arcY + 0.14,
      z1: 0.26,
      color: palette[0],
      sway: 0.65 + t0 * 0.35,
      rot: [0, angleY, 0],
      pivot,
      omitBottom: false,
      lod1: s % 2 === 0,
    });

    // Thin connected lateral leaflet pinnae tapering from wide mid-frond to pointed tip
    if (s >= 1) {
      const profile = s === steps - 1 ? 0.55 : s === 1 ? 1.25 : 1.85 * Math.sin(t0 * Math.PI * 0.88 + 0.25);
      const yThick = 0.11;
      out.push({
        x0: r0 + 0.08,
        y0: baseY + arcY - yThick,
        z0: -profile,
        x1: r1 - 0.12,
        y1: baseY + arcY + yThick,
        z1: profile,
        color: col,
        sway: 0.72 + t0 * 0.35,
        rot: [0, angleY, 0],
        pivot,
        omitBottom: false,
        lod1: s % 2 === 1,
      });
      // Finer outer leaflet tips protruding cleanly from the main blade
      if (s < steps - 1) {
        for (const side of [-1, 1]) {
          out.push({
            x0: r0 + (r1 - r0) * 0.22,
            y0: baseY + arcY - yThick,
            z0: side > 0 ? profile * 0.92 : -profile * 1.32,
            x1: r1 - (r1 - r0) * 0.22,
            y1: baseY + arcY + yThick,
            z1: side > 0 ? profile * 1.32 : -profile * 0.92,
            color: palette[2],
            sway: 0.8 + t0 * 0.35,
            rot: [0, angleY, 0],
            pivot,
            omitBottom: false,
            lod1: false,
          });
        }
      }
    }
  }
}

export type PetalContourStyle = 'notched' | 'pointed';

/**
 * Emits a paper-thin (~0.14 texel), organically contoured voxel petal attached directly inside
 * the flower center (miolo) at (cx, y, cz), extending outward with true notched or pointed outer tips.
 */
export function pushBotanicalPetal(
  out: VoxelBoxSpec[],
  cx: number,
  y: number,
  cz: number,
  rStart: number,
  petalLen: number,
  petalWidth: number,
  angleY: number,
  cupTilt: number,
  petalCol: string,
  petalHighlight: string,
  style: PetalContourStyle = 'notched',
  sway: number = 0.95,
  includeInLod1: boolean = false
): void {
  const pivot: [number, number, number] = [cx, y, cz];
  const rot: [number, number, number] = [0, angleY, cupTilt];
  const tHalf = 0.075; // 0.15 texels thin (PNG/petal-thin)
  const L = petalLen;
  const W = petalWidth;

  // 1. Slender claw anchored INSIDE the miolo (zero gap!)
  out.push({
    x0: cx + rStart,
    y0: y - tHalf,
    z0: cz - W * 0.16,
    x1: cx + rStart + L * 0.28,
    y1: y + tHalf,
    z1: cz + W * 0.16,
    color: petalCol,
    sway,
    rot,
    pivot,
    omitBottom: false,
    lod1: includeInLod1,
  });

  // 2. Widening lower blade
  out.push({
    x0: cx + rStart + L * 0.24,
    y0: y - tHalf,
    z0: cz - W * 0.36,
    x1: cx + rStart + L * 0.60,
    y1: y + tHalf,
    z1: cz + W * 0.36,
    color: petalCol,
    sway,
    rot,
    pivot,
    omitBottom: false,
    lod1: includeInLod1,
  });

  if (style === 'notched') {
    // 3. Full rounded outer belly
    out.push({
      x0: cx + rStart + L * 0.56,
      y0: y - tHalf,
      z0: cz - W * 0.48,
      x1: cx + rStart + L * 0.86,
      y1: y + tHalf,
      z1: cz + W * 0.48,
      color: petalHighlight,
      sway,
      rot,
      pivot,
      omitBottom: false,
      lod1: false,
    });
    // 4. Notched twin outer petal lobes (true heart/daisy outer edge, never square!)
    out.push(
      {
        x0: cx + rStart + L * 0.84,
        y0: y - tHalf,
        z0: cz - W * 0.40,
        x1: cx + rStart + L * 1.00,
        y1: y + tHalf,
        z1: cz - W * 0.08,
        color: petalHighlight,
        sway,
        rot,
        pivot,
        omitBottom: false,
        lod1: false,
      },
      {
        x0: cx + rStart + L * 0.84,
        y0: y - tHalf,
        z0: cz + W * 0.08,
        x1: cx + rStart + L * 1.00,
        y1: y + tHalf,
        z1: cz + W * 0.40,
        color: petalHighlight,
        sway,
        rot,
        pivot,
        omitBottom: false,
        lod1: false,
      },
      {
        x0: cx + rStart + L * 0.96,
        y0: y - tHalf,
        z0: cz - W * 0.31,
        x1: cx + rStart + L * 1.06,
        y1: y + tHalf,
        z1: cz - W * 0.14,
        color: petalHighlight,
        sway,
        rot,
        pivot,
        omitBottom: false,
        lod1: false,
      },
      {
        x0: cx + rStart + L * 0.96,
        y0: y - tHalf,
        z0: cz + W * 0.14,
        x1: cx + rStart + L * 1.06,
        y1: y + tHalf,
        z1: cz + W * 0.31,
        color: petalHighlight,
        sway,
        rot,
        pivot,
        omitBottom: false,
        lod1: false,
      }
    );
  } else {
    // 'pointed': delicate tapering shoulder -> lanceolate petal tip
    out.push(
      {
        x0: cx + rStart + L * 0.56,
        y0: y - tHalf,
        z0: cz - W * 0.44,
        x1: cx + rStart + L * 0.78,
        y1: y + tHalf,
        z1: cz + W * 0.44,
        color: petalHighlight,
        sway,
        rot,
        pivot,
        omitBottom: false,
        lod1: false,
      },
      {
        x0: cx + rStart + L * 0.76,
        y0: y - tHalf,
        z0: cz - W * 0.27,
        x1: cx + rStart + L * 0.94,
        y1: y + tHalf,
        z1: cz + W * 0.27,
        color: petalHighlight,
        sway,
        rot,
        pivot,
        omitBottom: false,
        lod1: false,
      },
      {
        x0: cx + rStart + L * 0.92,
        y0: y - tHalf,
        z0: cz - W * 0.11,
        x1: cx + rStart + L * 1.06,
        y1: y + tHalf,
        z1: cz + W * 0.11,
        color: petalHighlight,
        sway,
        rot,
        pivot,
        omitBottom: false,
        lod1: false,
      }
    );
  }
}

/**
 * Emits a paper-thin contoured petal in the vertical XY plane (for Sunflowers),
 * attached inside the seed disk and radiating outward at `angleZ`.
 */
export function pushVerticalRadialPetal(
  out: VoxelBoxSpec[],
  cx: number,
  cy: number,
  cz: number,
  rStart: number,
  petalLen: number,
  petalWidth: number,
  angleZ: number,
  forwardCup: number,
  petalCol: string,
  petalHighlight: string,
  sway: number = 0.95,
  includeInLod1: boolean = false
): void {
  const pivot: [number, number, number] = [cx, cy, cz];
  // R_z(angleZ) * R_y(-forwardCup) spins around Z face while cupping slightly toward +Z
  const rot: [number, number, number] = [0, -forwardCup, angleZ];
  const tHalf = 0.075;
  const L = petalLen;
  const W = petalWidth;

  out.push(
    {
      x0: cx + rStart,
      y0: cy - W * 0.18,
      z0: cz - tHalf,
      x1: cx + rStart + L * 0.28,
      y1: cy + W * 0.18,
      z1: cz + tHalf,
      color: petalCol,
      sway,
      rot,
      rotOrder: 'ZYX',
      pivot,
      omitBottom: false,
      lod1: includeInLod1,
    },
    {
      x0: cx + rStart + L * 0.24,
      y0: cy - W * 0.42,
      z0: cz - tHalf,
      x1: cx + rStart + L * 0.62,
      y1: cy + W * 0.42,
      z1: cz + tHalf,
      color: petalCol,
      sway,
      rot,
      rotOrder: 'ZYX',
      pivot,
      omitBottom: false,
      lod1: includeInLod1,
    },
    {
      x0: cx + rStart + L * 0.58,
      y0: cy - W * 0.30,
      z0: cz - tHalf,
      x1: cx + rStart + L * 0.85,
      y1: cy + W * 0.30,
      z1: cz + tHalf,
      color: petalHighlight,
      sway,
      rot,
      rotOrder: 'ZYX',
      pivot,
      omitBottom: false,
      lod1: false,
    },
    {
      x0: cx + rStart + L * 0.82,
      y0: cy - W * 0.13,
      z0: cz - tHalf,
      x1: cx + rStart + L * 1.04,
      y1: cy + W * 0.13,
      z1: cz + tHalf,
      color: petalHighlight,
      sway,
      rot,
      rotOrder: 'ZYX',
      pivot,
      omitBottom: false,
      lod1: false,
    }
  );
}

/**
 * Adds a full botanical blossom head:
 * - Green calyx cup gripping the top of the stem
 * - 2-tier rounded stamen center (miolo) sitting cleanly inside the calyx
 * - 8 paper-thin, notched or pointed contoured petals anchored directly inside the miolo
 */
export function pushVoxelCrossBlossom(
  out: VoxelBoxSpec[],
  cx: number,
  y: number,
  cz: number,
  petalRadius: number,
  petalCol: string,
  petalHighlight: string,
  centerCol: string,
  sway: number = 0.95,
  style: PetalContourStyle = 'notched',
  petalCount: number = 8
): void {
  const c = Math.max(0.32, petalRadius * 0.30);

  // Green calyx receptacle connecting stem (y) seamlessly to the flower miolo
  out.push({
    x0: cx - c * 0.92,
    y0: y - 0.38,
    z0: cz - c * 0.92,
    x1: cx + c * 0.92,
    y1: y + 0.18,
    z1: cz + c * 0.92,
    color: '#347019',
    sway,
    omitBottom: false,
    lod1: true,
  });

  // Two-tier stamen dome (miolo) connected directly on top of the calyx
  out.push(
    {
      x0: cx - c,
      y0: y + 0.04,
      z0: cz - c,
      x1: cx + c,
      y1: y + 0.52,
      z1: cz + c,
      color: centerCol,
      sway,
      omitBottom: false,
      lod1: true,
    },
    {
      x0: cx - c * 0.65,
      y0: y + 0.52,
      z0: cz - c * 0.65,
      x1: cx + c * 0.65,
      y1: y + 0.80,
      z1: cz + c * 0.65,
      color: centerCol,
      sway,
      omitBottom: false,
      lod1: false,
    }
  );

  // Thin contoured petals radiating out from inside the miolo (zero floating gaps!)
  const rStart = c * 0.45;
  const petalLen = petalRadius * 0.98;
  const petalWidth = petalRadius * (petalCount >= 8 ? 0.58 : 0.72);
  for (let i = 0; i < petalCount; i++) {
    const ang = (i / petalCount) * Math.PI * 2;
    const isAlt = i % 2 === 1;
    const cupTilt = isAlt ? 0.24 : 0.13;
    const pY = y + (isAlt ? 0.26 : 0.18);
    pushBotanicalPetal(
      out,
      cx,
      pY,
      cz,
      rStart,
      petalLen * (isAlt ? 0.94 : 1.04),
      petalWidth,
      ang,
      cupTilt,
      isAlt ? petalHighlight : petalCol,
      petalHighlight,
      style,
      sway,
      i % 2 === 0 && i < 4
    );
  }
}

/**
 * Compiles a dense full-block Hytale-style PNG grass lattice covering the entire 1x1 block top face:
 * - LOD0: 4 E-W + 4 N-S strips + 2 full diagonal strips (10 quads, or 12 for dense variants) so zero empty pockets remain
 * - LOD1: 2 full diagonal + 2 central orthogonal strips (4 quads) for cohesive distant meadow carpets
 */
export function compilePngGrassLattice(options: {
  height: number;
  tileIndex: number;
  tintHex?: string;
  dense?: boolean;
  isLod1?: boolean;
}): { geometry: THREE.BufferGeometry; boundingBox: THREE.Box3 } {
  const isLod1 = Boolean(options.isLod1);
  const height = options.height;
  const halfSpan = 0.496;
  const tileU0 = options.tileIndex * 0.25 + 0.5 / 256;
  const tileU1 = (options.tileIndex + 1) * 0.25 - 0.5 / 256;
  const tileV0 = 0.5 / 64;
  const tileV1 = 1.0 - 0.5 / 64;

  const tint = new THREE.Color(options.tintHex ?? '#ffffff').convertSRGBToLinear();

  const offsets = isLod1
    ? [0.0]
    : options.dense
    ? [-0.42, -0.21, 0.0, 0.21, 0.42]
    : [-0.39, -0.13, 0.13, 0.39];

  // Orthogonal E-W & N-S strips + 2 full-span diagonal strips for total 360-degree fill
  const quadCount = offsets.length * 2 + 2;
  const positions = new Float32Array(quadCount * 4 * 3);
  const normals = new Float32Array(quadCount * 4 * 3);
  const colors = new Float32Array(quadCount * 4 * 3);
  const uvs = new Float32Array(quadCount * 4 * 2);
  const sways = new Float32Array(quadCount * 4);
  const emissives = new Float32Array(quadCount * 4);
  const indices = new Uint32Array(quadCount * 6);

  const bbox = new THREE.Box3();
  let vCursor = 0;
  let iCursor = 0;

  const pushStrip = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    topDx: number,
    topDz: number,
    hScale: number,
    flipU: boolean,
    nx: number,
    ny: number,
    nz: number
  ) => {
    const baseV = vCursor;
    const h = height * hScale;
    const uA = flipU ? tileU1 : tileU0;
    const uB = flipU ? tileU0 : tileU1;

    const verts: Array<[number, number, number, number, number, number, number]> = [
      // [px, py, pz, u, v, shade, sway]
      [x0, 0, z0, uA, tileV0, 0.89, 0.0],
      [x1, 0, z1, uB, tileV0, 0.89, 0.0],
      [x1 + topDx, h, z1 + topDz, uB, tileV1, 1.05, 1.0],
      [x0 + topDx, h, z0 + topDz, uA, tileV1, 1.05, 1.0],
    ];

    for (let k = 0; k < 4; k++) {
      const [px, py, pz, u, v, shade, swayVal] = verts[k];
      const v3 = vCursor * 3;
      const v2 = vCursor * 2;

      positions[v3] = px;
      positions[v3 + 1] = py;
      positions[v3 + 2] = pz;

      normals[v3] = nx;
      normals[v3 + 1] = ny;
      normals[v3 + 2] = nz;

      colors[v3] = tint.r * shade;
      colors[v3 + 1] = tint.g * shade;
      colors[v3 + 2] = tint.b * shade;

      uvs[v2] = u;
      uvs[v2 + 1] = v;

      sways[vCursor] = swayVal;
      emissives[vCursor] = 0;

      bbox.expandByPoint(_rotVec.set(px, py, pz));
      vCursor++;
    }

    indices[iCursor++] = baseV;
    indices[iCursor++] = baseV + 1;
    indices[iCursor++] = baseV + 2;
    indices[iCursor++] = baseV;
    indices[iCursor++] = baseV + 2;
    indices[iCursor++] = baseV + 3;
  };

  for (let i = 0; i < offsets.length; i++) {
    const off = offsets[i];
    const dir = i % 2 === 0 ? 1 : -1;
    const tilt = Math.min(0.09, height * 0.12) * dir;
    const hScale = 0.93 + ((i * 37) % 10) * 0.014;

    // East-West strip spanning full block width [-0.496..+0.496]
    pushStrip(
      -halfSpan,
      off,
      halfSpan,
      off,
      0,
      tilt,
      hScale,
      i % 2 === 1,
      0,
      0.95,
      0.31 * dir
    );

    // North-South strip spanning full block depth [-0.496..+0.496]
    pushStrip(
      off,
      -halfSpan,
      off,
      halfSpan,
      -tilt,
      0,
      hScale * 0.97,
      i % 2 === 0,
      -0.31 * dir,
      0.95,
      0
    );
  }

  // Two crossed diagonal strips filling corner-to-corner and top-down views
  const diagHalf = 0.475;
  const diagTilt = Math.min(0.07, height * 0.09);
  pushStrip(
    -diagHalf,
    -diagHalf,
    diagHalf,
    diagHalf,
    diagTilt,
    -diagTilt,
    0.98,
    false,
    0.22,
    0.95,
    -0.22
  );
  pushStrip(
    -diagHalf,
    diagHalf,
    diagHalf,
    -diagHalf,
    -diagTilt,
    -diagTilt,
    0.95,
    true,
    -0.22,
    0.95,
    -0.22
  );

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aSway', new THREE.BufferAttribute(sways, 1));
  geo.setAttribute('aEmissive', new THREE.BufferAttribute(emissives, 1));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.boundingBox = bbox.clone();
  geo.boundingSphere = new THREE.Sphere();
  bbox.getBoundingSphere(geo.boundingSphere);

  return { geometry: geo, boundingBox: bbox };
}
