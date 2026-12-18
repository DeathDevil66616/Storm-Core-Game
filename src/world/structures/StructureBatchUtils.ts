import * as THREE from 'three';

export interface MergeGeometryPart {
  geometry: THREE.BufferGeometry;
  matrix?: THREE.Matrix4;
  color?: THREE.Color | [number, number, number];
  scalarAttributes?: Record<string, number>;
  vec3Attributes?: Record<string, [number, number, number]>;
  vec2Attributes?: Record<string, [number, number]>;
}

const _tempVec3 = new THREE.Vector3();
const _tempNormal = new THREE.Vector3();
const _normalMatrix = new THREE.Matrix3();

/**
 * Merges multiple static transformed BufferGeometries into a single indexed BufferGeometry
 * (supporting optional baked vertex colors and per-part vertex attributes for single-draw-call rendering).
 */
export function mergeTransformedGeometries(
  parts: readonly MergeGeometryPart[],
  options?: {
    includeColors?: boolean;
    scalarAttrNames?: readonly string[];
    vec3AttrNames?: readonly string[];
    vec2AttrNames?: readonly string[];
  }
): THREE.BufferGeometry {
  const includeColors = Boolean(options?.includeColors);
  const scalarNames = options?.scalarAttrNames ?? [];
  const vec3Names = options?.vec3AttrNames ?? [];
  const vec2Names = options?.vec2AttrNames ?? [];

  let totalVertices = 0;
  let totalIndices = 0;

  for (let p = 0; p < parts.length; p++) {
    const geo = parts[p].geometry;
    const pos = geo.getAttribute('position');
    if (!pos) continue;
    totalVertices += pos.count;
    const idx = geo.getIndex();
    totalIndices += idx ? idx.count : pos.count;
  }

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  const uvs = new Float32Array(totalVertices * 2);
  const colors = includeColors ? new Float32Array(totalVertices * 3) : null;
  const indices = new Uint32Array(totalIndices);

  const scalarArrays: Record<string, Float32Array> = {};
  for (let k = 0; k < scalarNames.length; k++) {
    scalarArrays[scalarNames[k]] = new Float32Array(totalVertices);
  }
  const vec3Arrays: Record<string, Float32Array> = {};
  for (let k = 0; k < vec3Names.length; k++) {
    vec3Arrays[vec3Names[k]] = new Float32Array(totalVertices * 3);
  }
  const vec2Arrays: Record<string, Float32Array> = {};
  for (let k = 0; k < vec2Names.length; k++) {
    vec2Arrays[vec2Names[k]] = new Float32Array(totalVertices * 2);
  }

  let vOffset = 0;
  let iOffset = 0;

  for (let p = 0; p < parts.length; p++) {
    const part = parts[p];
    const geo = part.geometry;
    const posAttr = geo.getAttribute('position');
    if (!posAttr) continue;

    const normAttr = geo.getAttribute('normal');
    const uvAttr = geo.getAttribute('uv');
    const colAttr = geo.getAttribute('color');
    const idxAttr = geo.getIndex();

    const mat = part.matrix;
    if (mat) {
      _normalMatrix.getNormalMatrix(mat);
    }

    let cR = 1;
    let cG = 1;
    let cB = 1;
    if (part.color) {
      if (Array.isArray(part.color)) {
        cR = part.color[0];
        cG = part.color[1];
        cB = part.color[2];
      } else {
        cR = part.color.r;
        cG = part.color.g;
        cB = part.color.b;
      }
    }

    const vCount = posAttr.count;
    for (let i = 0; i < vCount; i++) {
      const dstV = vOffset + i;
      const dst3 = dstV * 3;
      const dst2 = dstV * 2;

      _tempVec3.fromBufferAttribute(posAttr, i);
      if (mat) _tempVec3.applyMatrix4(mat);
      positions[dst3] = _tempVec3.x;
      positions[dst3 + 1] = _tempVec3.y;
      positions[dst3 + 2] = _tempVec3.z;

      if (normAttr) {
        _tempNormal.fromBufferAttribute(normAttr, i);
        if (mat) _tempNormal.applyMatrix3(_normalMatrix).normalize();
        normals[dst3] = _tempNormal.x;
        normals[dst3 + 1] = _tempNormal.y;
        normals[dst3 + 2] = _tempNormal.z;
      } else {
        normals[dst3] = 0;
        normals[dst3 + 1] = 1;
        normals[dst3 + 2] = 0;
      }

      if (uvAttr) {
        uvs[dst2] = uvAttr.getX(i);
        uvs[dst2 + 1] = uvAttr.getY(i);
      }

      if (colors) {
        if (colAttr) {
          colors[dst3] = colAttr.getX(i) * cR;
          colors[dst3 + 1] = colAttr.getY(i) * cG;
          colors[dst3 + 2] = colAttr.getZ(i) * cB;
        } else {
          colors[dst3] = cR;
          colors[dst3 + 1] = cG;
          colors[dst3 + 2] = cB;
        }
      }

      for (let k = 0; k < scalarNames.length; k++) {
        const name = scalarNames[k];
        scalarArrays[name][dstV] = part.scalarAttributes?.[name] ?? 0;
      }
      for (let k = 0; k < vec3Names.length; k++) {
        const name = vec3Names[k];
        const v3 = part.vec3Attributes?.[name];
        const arr = vec3Arrays[name];
        arr[dst3] = v3 ? v3[0] : 0;
        arr[dst3 + 1] = v3 ? v3[1] : 0;
        arr[dst3 + 2] = v3 ? v3[2] : 0;
      }
      for (let k = 0; k < vec2Names.length; k++) {
        const name = vec2Names[k];
        const v2 = part.vec2Attributes?.[name];
        const arr = vec2Arrays[name];
        arr[dst2] = v2 ? v2[0] : 0;
        arr[dst2 + 1] = v2 ? v2[1] : 0;
      }
    }

    if (idxAttr) {
      for (let i = 0; i < idxAttr.count; i++) {
        indices[iOffset++] = vOffset + idxAttr.getX(i);
      }
    } else {
      for (let i = 0; i < vCount; i++) {
        indices[iOffset++] = vOffset + i;
      }
    }

    vOffset += vCount;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (colors) {
    merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  for (let k = 0; k < scalarNames.length; k++) {
    const name = scalarNames[k];
    merged.setAttribute(name, new THREE.BufferAttribute(scalarArrays[name], 1));
  }
  for (let k = 0; k < vec3Names.length; k++) {
    const name = vec3Names[k];
    merged.setAttribute(name, new THREE.BufferAttribute(vec3Arrays[name], 3));
  }
  for (let k = 0; k < vec2Names.length; k++) {
    const name = vec2Names[k];
    merged.setAttribute(name, new THREE.BufferAttribute(vec2Arrays[name], 2));
  }
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/** Helper to compose an Euler XYZ + position + scale Matrix4 cleanly. */
export function composePartMatrix(
  pos: readonly [number, number, number],
  rot: readonly [number, number, number] = [0, 0, 0],
  scale: readonly [number, number, number] = [1, 1, 1]
): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'XYZ'));
  m.compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    q,
    new THREE.Vector3(scale[0], scale[1], scale[2])
  );
  return m;
}
