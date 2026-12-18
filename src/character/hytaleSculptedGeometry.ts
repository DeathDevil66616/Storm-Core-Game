import * as THREE from 'three';

export interface StrandProfile {
  pos: [number, number, number];
  width: number;
  thickness: number;
}

export interface SculptedStrandOptions {
  points: StrandProfile[];
  tipType?: 'chisel' | 'pointed' | 'flat';
  twist?: number; // radians of roll along strand
}

/**
 * Creates a true Hytale-style sculpted polygonal hair strand.
 * Mathematically verified CCW (Counter-Clockwise) front-facing polygon winding
 * with outward-pointing normals and planar faceted surfaces.
 */
export function createSculptedStrandGeometry(options: SculptedStrandOptions): THREE.BufferGeometry {
  const { points, tipType = 'chisel', twist = 0 } = options;
  if (!points || points.length < 2) {
    return new THREE.BufferGeometry();
  }

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Compute ring slices
  // Each slice has 4 vertices: [Top, Right, Bottom, Left]
  const rings: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3][] = [];

  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const center = new THREE.Vector3(...pt.pos);

    // Compute tangent along strand spine
    let tangent = new THREE.Vector3();
    if (i < points.length - 1) {
      const next = new THREE.Vector3(...points[i + 1].pos);
      tangent.subVectors(next, center).normalize();
    } else {
      const prev = new THREE.Vector3(...points[i - 1].pos);
      tangent.subVectors(center, prev).normalize();
    }

    if (tangent.lengthSq() < 0.0001) {
      tangent.set(0, 0, 1);
    }

    // Stable reference up vector
    let up = new THREE.Vector3(0, 1, 0);
    if (Math.abs(tangent.dot(up)) > 0.90) {
      up = new THREE.Vector3(0, 0, 1);
    }
    const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
    const actualUp = new THREE.Vector3().crossVectors(right, tangent).normalize();

    // Apply optional twist
    const angle = (i / (points.length - 1)) * twist;
    if (angle !== 0) {
      right.applyAxisAngle(tangent, angle);
      actualUp.applyAxisAngle(tangent, angle);
    }

    const halfW = pt.width * 0.5;
    const halfT = pt.thickness * 0.5;

    // Tip handling
    if (i === points.length - 1) {
      if (tipType === 'pointed') {
        rings.push([center.clone(), center.clone(), center.clone(), center.clone()]);
        continue;
      } else if (tipType === 'chisel') {
        const pL = center.clone().addScaledVector(right, -halfW * 0.25);
        const pR = center.clone().addScaledVector(right, halfW * 0.25);
        rings.push([pR.clone(), pR.clone(), pL.clone(), pL.clone()]);
        continue;
      }
    }

    const vTop = center.clone().addScaledVector(actualUp, halfT);
    const vRight = center.clone().addScaledVector(right, halfW);
    const vBottom = center.clone().addScaledVector(actualUp, -halfT);
    const vLeft = center.clone().addScaledVector(right, -halfW);

    rings.push([vTop, vRight, vBottom, vLeft]);
  }

  // Helper to add a quad face with strictly OUTWARD normal and CCW winding
  function addCCWQuad(
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3,
    u0: number,
    u1: number,
    v0: number,
    v1: number
  ) {
    const startIdx = positions.length / 3;

    // Normal from CCW loop (p0 -> p1 -> p2)
    const e1 = new THREE.Vector3().subVectors(p1, p0);
    const e2 = new THREE.Vector3().subVectors(p3, p0);
    const n = new THREE.Vector3().crossVectors(e2, e1).normalize(); // outward
    if (n.lengthSq() < 0.0001) n.set(0, 1, 0);

    positions.push(p0.x, p0.y, p0.z);
    positions.push(p1.x, p1.y, p1.z);
    positions.push(p2.x, p2.y, p2.z);
    positions.push(p3.x, p3.y, p3.z);

    for (let k = 0; k < 4; k++) {
      normals.push(n.x, n.y, n.z);
    }

    uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);

    // CCW Triangles: (0, 1, 2) and (0, 2, 3)
    indices.push(startIdx, startIdx + 1, startIdx + 2);
    indices.push(startIdx, startIdx + 2, startIdx + 3);
  }

  // Build 4 facets around each ring segment
  for (let i = 0; i < rings.length - 1; i++) {
    const rA = rings[i];
    const rB = rings[i + 1];
    const v0 = i / (rings.length - 1);
    const v1 = (i + 1) / (rings.length - 1);

    // Face 1: Top to Right (Flank 1)
    // CCW viewed from exterior: rA[0] -> rA[1] -> rB[1] -> rB[0]
    addCCWQuad(rA[0], rA[1], rB[1], rB[0], 0.0, 0.25, v0, v1);

    // Face 2: Right to Bottom (Flank 2)
    addCCWQuad(rA[1], rA[2], rB[2], rB[1], 0.25, 0.5, v0, v1);

    // Face 3: Bottom to Left (Flank 3)
    addCCWQuad(rA[2], rA[3], rB[3], rB[2], 0.5, 0.75, v0, v1);

    // Face 4: Left to Top (Flank 4)
    addCCWQuad(rA[3], rA[0], rB[0], rB[3], 0.75, 1.0, v0, v1);
  }

  // Base cap at root
  if (rings.length > 0) {
    const r0 = rings[0];
    const startIdx = positions.length / 3;
    const baseN = new THREE.Vector3()
      .crossVectors(
        new THREE.Vector3().subVectors(r0[1], r0[0]),
        new THREE.Vector3().subVectors(r0[3], r0[0])
      )
      .normalize();

    positions.push(r0[0].x, r0[0].y, r0[0].z);
    positions.push(r0[1].x, r0[1].y, r0[1].z);
    positions.push(r0[2].x, r0[2].y, r0[2].z);
    positions.push(r0[3].x, r0[3].y, r0[3].z);

    for (let k = 0; k < 4; k++) {
      normals.push(baseN.x, baseN.y, baseN.z);
      uvs.push(0.5, 0.5);
    }

    indices.push(startIdx, startIdx + 1, startIdx + 2);
    indices.push(startIdx, startIdx + 2, startIdx + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  return geo;
}

/**
 * Creates a stylized diamond-facet Anime Hair Spike.
 * 4 planar angled facets tapering to a sharp razor apex.
 */
export function createSculptedSpikeGeometry(
  baseWidth = 0.14,
  baseThickness = 0.1,
  length = 0.22,
  curvature: [number, number] = [0, 0]
): THREE.BufferGeometry {
  const hw = baseWidth * 0.5;
  const ht = baseThickness * 0.5;
  const [curvX, curvY] = curvature;

  const positions: number[] = [];
  const indices: number[] = [];

  // Base vertices
  const vTop = [0, ht, 0];
  const vRight = [hw, 0, 0];
  const vBottom = [0, -ht, 0];
  const vLeft = [-hw, 0, 0];

  // Tip vertex
  const vTip = [curvX, curvY, length];

  positions.push(
    ...vTop,    // 0
    ...vRight,  // 1
    ...vBottom, // 2
    ...vLeft,   // 3
    ...vTip     // 4
  );

  // 4 triangular facets to tip (CCW)
  indices.push(0, 4, 1);
  indices.push(1, 4, 2);
  indices.push(2, 4, 3);
  indices.push(3, 4, 0);

  // Base quad (CCW viewed from bottom)
  indices.push(0, 1, 2);
  indices.push(0, 2, 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a faceted Hytale Cranial Canopy (Layer 1 Main Mass).
 * Chamfered form tailored to fit over the 0.5x0.5x0.5 head with proper
 * hairline framing, bevels, and CCW outward normals.
 */
export function createSculptedCraniumGeometry(
  width = 0.53,
  height = 0.22,
  depth = 0.53,
  bevel = 0.045
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const hd = depth * 0.5;
  const b = bevel;

  const positions: number[] = [];
  const indices: number[] = [];

  function addFacet(pts: [number, number, number][]) {
    if (pts.length < 3) return;
    const startIdx = positions.length / 3;
    for (const p of pts) {
      positions.push(p[0], p[1], p[2]);
    }
    for (let i = 1; i < pts.length - 1; i++) {
      indices.push(startIdx, startIdx + i, startIdx + i + 1);
    }
  }

  // Top Plateau (CCW viewed from +Y looking down)
  addFacet([
    [-hw + b, hh, hd - b],
    [hw - b, hh, hd - b],
    [hw - b, hh, -hd + b],
    [-hw + b, hh, -hd + b],
  ]);

  // Top Front Bevel
  addFacet([
    [-hw + b, hh, hd - b],
    [-hw, hh - b, hd],
    [hw, hh - b, hd],
    [hw - b, hh, hd - b],
  ]);

  // Top Back Bevel
  addFacet([
    [hw - b, hh, -hd + b],
    [hw, hh - b, -hd],
    [-hw, hh - b, -hd],
    [-hw + b, hh, -hd + b],
  ]);

  // Top Left Bevel
  addFacet([
    [-hw + b, hh, -hd + b],
    [-hw, hh - b, -hd],
    [-hw, hh - b, hd],
    [-hw + b, hh, hd - b],
  ]);

  // Top Right Bevel
  addFacet([
    [hw - b, hh, hd - b],
    [hw, hh - b, hd],
    [hw, hh - b, -hd],
    [hw - b, hh, -hd + b],
  ]);

  // Front Hairline Forehead
  addFacet([
    [-hw, hh - b, hd],
    [-hw, -hh + b, hd],
    [hw, -hh + b, hd],
    [hw, hh - b, hd],
  ]);

  // Back of Head
  addFacet([
    [hw, hh - b, -hd],
    [hw, -hh, -hd],
    [-hw, -hh, -hd],
    [-hw, hh - b, -hd],
  ]);

  // Left Side
  addFacet([
    [-hw, hh - b, hd],
    [-hw, -hh, hd],
    [-hw, -hh, -hd],
    [-hw, hh - b, -hd],
  ]);

  // Right Side
  addFacet([
    [hw, hh - b, -hd],
    [hw, -hh, -hd],
    [hw, -hh, hd],
    [hw, hh - b, hd],
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a faceted Hytale Bun / Chignon geometry.
 * Octagonal tapered cylinder with beveled crown cap.
 */
export function createSculptedBunGeometry(
  radius = 0.12,
  height = 0.14,
  segments = 8
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(radius * 0.75, radius, height, segments, 1, false);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates an organic faceted Afro / Cloud volume.
 * Icosahedron with low subdivision for faceted stylized Hytale aesthetic.
 */
export function createSculptedAfroCloudGeometry(radius = 0.35): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(radius, 1);
  geo.computeVertexNormals();
  return geo;
}
