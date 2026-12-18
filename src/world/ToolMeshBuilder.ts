import * as THREE from 'three';
import type { ToolDef } from './ToolRegistry';

/**
 * Builds a hardware-accelerated 3D voxel mesh group for a tool.
 * Used when held in first-person and third-person Steve hands.
 * Decoupled from ToolRegistry.ts so Web Workers never pull Three.js.
 */
export function create3DVoxelToolGroup(tool: ToolDef): THREE.Group {
  const root = new THREE.Group();
  const { type, primaryColor, accentColor, handleColor, glowColor } = tool;

  const matPrimary = new THREE.MeshStandardMaterial({
    color: primaryColor,
    metalness: tool.tier === 'iron' ? 0.8 : tool.tier === 'gold' ? 0.85 : tool.tier === 'diamond' ? 0.5 : 0.2,
    roughness: tool.tier === 'diamond' ? 0.2 : 0.45,
    emissive: glowColor ? glowColor : '#000000',
    emissiveIntensity: glowColor ? 0.35 : 0,
  });

  const matAccent = new THREE.MeshStandardMaterial({
    color: accentColor,
    metalness: 0.6,
    roughness: 0.3,
  });

  const matHandle = new THREE.MeshStandardMaterial({
    color: handleColor,
    roughness: 0.85,
  });

  const matMetal = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.75,
    roughness: 0.35,
  });

  if (type === 'sword') {
    const bladeGeom = new THREE.BoxGeometry(0.045, 0.46, 0.015);
    const bladeMesh = new THREE.Mesh(bladeGeom, matPrimary);
    bladeMesh.position.set(0, 0.28, 0);
    bladeMesh.castShadow = true;
    root.add(bladeMesh);

    const tipGeom = new THREE.BoxGeometry(0.03, 0.08, 0.015);
    const tipMesh = new THREE.Mesh(tipGeom, matAccent);
    tipMesh.position.set(0, 0.53, 0);
    tipMesh.castShadow = true;
    root.add(tipMesh);

    const ridgeGeom = new THREE.BoxGeometry(0.012, 0.44, 0.022);
    const ridgeMesh = new THREE.Mesh(ridgeGeom, matAccent);
    ridgeMesh.position.set(0, 0.28, 0);
    root.add(ridgeMesh);

    const guardGeom = new THREE.BoxGeometry(0.18, 0.035, 0.04);
    const guardMesh = new THREE.Mesh(guardGeom, matMetal);
    guardMesh.position.set(0, 0.04, 0);
    guardMesh.castShadow = true;
    root.add(guardMesh);

    const gripGeom = new THREE.BoxGeometry(0.035, 0.14, 0.035);
    const gripMesh = new THREE.Mesh(gripGeom, matHandle);
    gripMesh.position.set(0, -0.05, 0);
    gripMesh.castShadow = true;
    root.add(gripMesh);

    const pommelGeom = new THREE.BoxGeometry(0.06, 0.04, 0.05);
    const pommelMesh = new THREE.Mesh(pommelGeom, matMetal);
    pommelMesh.position.set(0, -0.13, 0);
    pommelMesh.castShadow = true;
    root.add(pommelMesh);
  } else if (type === 'pickaxe') {
    const handleGeom = new THREE.BoxGeometry(0.035, 0.52, 0.035);
    const handleMesh = new THREE.Mesh(handleGeom, matHandle);
    handleMesh.position.set(0, 0.08, 0);
    handleMesh.castShadow = true;
    root.add(handleMesh);

    const collarGeom = new THREE.BoxGeometry(0.065, 0.07, 0.065);
    const collarMesh = new THREE.Mesh(collarGeom, matMetal);
    collarMesh.position.set(0, 0.32, 0);
    collarMesh.castShadow = true;
    root.add(collarMesh);

    const armLGeom = new THREE.BoxGeometry(0.16, 0.045, 0.045);
    const armL = new THREE.Mesh(armLGeom, matPrimary);
    armL.position.set(-0.11, 0.31, 0);
    armL.rotation.z = 0.18;
    armL.castShadow = true;
    root.add(armL);

    const armR = new THREE.Mesh(armLGeom, matPrimary);
    armR.position.set(0.11, 0.31, 0);
    armR.rotation.z = -0.18;
    armR.castShadow = true;
    root.add(armR);

    const tipGeom = new THREE.BoxGeometry(0.05, 0.03, 0.035);
    const tipL = new THREE.Mesh(tipGeom, matAccent);
    tipL.position.set(-0.20, 0.28, 0);
    root.add(tipL);

    const tipR = new THREE.Mesh(tipGeom, matAccent);
    tipR.position.set(0.20, 0.28, 0);
    root.add(tipR);
  } else if (type === 'axe') {
    const handleGeom = new THREE.BoxGeometry(0.036, 0.52, 0.036);
    const handleMesh = new THREE.Mesh(handleGeom, matHandle);
    handleMesh.position.set(0, 0.08, 0);
    handleMesh.castShadow = true;
    root.add(handleMesh);

    const collarGeom = new THREE.BoxGeometry(0.06, 0.08, 0.06);
    const collarMesh = new THREE.Mesh(collarGeom, matMetal);
    collarMesh.position.set(0, 0.30, 0);
    collarMesh.castShadow = true;
    root.add(collarMesh);

    const bladeGeom = new THREE.BoxGeometry(0.16, 0.15, 0.04);
    const bladeMesh = new THREE.Mesh(bladeGeom, matPrimary);
    bladeMesh.position.set(-0.09, 0.29, 0);
    bladeMesh.castShadow = true;
    root.add(bladeMesh);

    const edgeGeom = new THREE.BoxGeometry(0.03, 0.17, 0.02);
    const edgeMesh = new THREE.Mesh(edgeGeom, matAccent);
    edgeMesh.position.set(-0.17, 0.29, 0);
    edgeMesh.castShadow = true;
    root.add(edgeMesh);

    const pollGeom = new THREE.BoxGeometry(0.06, 0.05, 0.05);
    const pollMesh = new THREE.Mesh(pollGeom, matMetal);
    pollMesh.position.set(0.05, 0.30, 0);
    pollMesh.castShadow = true;
    root.add(pollMesh);
  } else if (type === 'shovel') {
    const handleGeom = new THREE.BoxGeometry(0.032, 0.54, 0.032);
    const handleMesh = new THREE.Mesh(handleGeom, matHandle);
    handleMesh.position.set(0, 0.08, 0);
    handleMesh.castShadow = true;
    root.add(handleMesh);

    const dGripGeom = new THREE.BoxGeometry(0.09, 0.035, 0.035);
    const dGripMesh = new THREE.Mesh(dGripGeom, matMetal);
    dGripMesh.position.set(0, -0.19, 0);
    root.add(dGripMesh);

    const collarGeom = new THREE.BoxGeometry(0.05, 0.06, 0.05);
    const collarMesh = new THREE.Mesh(collarGeom, matMetal);
    collarMesh.position.set(0, 0.31, 0);
    root.add(collarMesh);

    const spadeGeom = new THREE.BoxGeometry(0.13, 0.18, 0.02);
    const spadeMesh = new THREE.Mesh(spadeGeom, matPrimary);
    spadeMesh.position.set(0, 0.42, 0);
    spadeMesh.castShadow = true;
    root.add(spadeMesh);

    const lipGeom = new THREE.BoxGeometry(0.11, 0.035, 0.015);
    const lipMesh = new THREE.Mesh(lipGeom, matAccent);
    lipMesh.position.set(0, 0.52, 0);
    root.add(lipMesh);
  }

  return root;
}
