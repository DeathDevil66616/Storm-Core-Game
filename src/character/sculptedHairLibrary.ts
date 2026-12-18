import * as THREE from 'three';

export interface SculptedHairDefinition {
  id: string;
  name: string;
  description: string;
  category: 'curto' | 'medio' | 'longo' | 'espetado' | 'repartido' | 'careca';
}

export const SCULPTED_HAIR_LIBRARY: SculptedHairDefinition[] = [
  {
    id: 'sculpted_short_quiff',
    name: 'Curto com Topete Texturizado',
    description: 'Calota anatômica rente com topete volumoso esculpido em facetas angulares e costeletas afiladas.',
    category: 'curto',
  },
  {
    id: 'sculpted_curtain_bangs',
    name: 'Franja Cortina Repartida ao Meio',
    description: 'Volume central dividido com duas grandes massas capilares em arco curvadas emoldurando a testa.',
    category: 'repartido',
  },
  {
    id: 'sculpted_spiky_blades',
    name: 'Espetado Anime em Lâminas 3D',
    description: 'Lâminas prismáticas geométricas de volume tridimensional no topo e franja afilada de herói.',
    category: 'espetado',
  },
  {
    id: 'sculpted_bob_chanel',
    name: 'Chanel / Bob Esculpido com Franja',
    description: 'Laterais volumosas em planos chanfrados emoldurando a mandíbula com franja reta frontal.',
    category: 'medio',
  },
  {
    id: 'sculpted_long_flowing',
    name: 'Longo em Camadas Majestoso',
    description: 'Grandes massas capilares em planos facetados descendo pelas costas e mechas frontais sobre o peito.',
    category: 'longo',
  },
  {
    id: 'bald',
    name: 'Sem Cabelo / Careca',
    description: 'Crânio limpo sem cobertura capilar.',
    category: 'careca',
  },
];

/**
 * Normaliza qualquer ID de cabelo antigo para uma das 5 variações da biblioteca esculpida.
 */
export function resolveSculptedHairId(id?: string): string {
  if (!id || id === 'bald' || id === 'none') return 'bald';

  if (id.includes('curtain') || id.includes('part') || id.includes('slicked')) {
    return 'sculpted_curtain_bangs';
  }
  if (id.includes('spik') || id.includes('anime') || id.includes('mohawk') || id.includes('cyber') || id.includes('berserk')) {
    return 'sculpted_spiky_blades';
  }
  if (id.includes('bob') || id.includes('pixie') || id.includes('shag') || id.includes('crop') || id.includes('french')) {
    return 'sculpted_bob_chanel';
  }
  if (id.includes('long') || id.includes('braid') || id.includes('ponytail') || id.includes('tail') || id.includes('wave') || id.includes('siren') || id.includes('mane') || id.includes('dread') || id.includes('afro') || id.includes('bun')) {
    return 'sculpted_long_flowing';
  }
  if (id.includes('quiff') || id.includes('fade') || id.includes('short') || id.includes('buzz') || id.includes('crew') || id.includes('caesar') || id.includes('undercut')) {
    return 'sculpted_short_quiff';
  }

  // Exact matching or fallback
  const found = SCULPTED_HAIR_LIBRARY.find(h => h.id === id);
  return found ? found.id : 'sculpted_short_quiff';
}

// ---------------------------------------------------------------------------
// Helpers para Construção de Geometrias Poligonais Esculpidas
// ---------------------------------------------------------------------------

interface VertexData {
  pos: number[];
  indices: number[];
}

function createMeshBuilder(): {
  addQuad: (p0: number[], p1: number[], p2: number[], p3: number[]) => void;
  addTri: (p0: number[], p1: number[], p2: number[]) => void;
  build: () => THREE.BufferGeometry;
} {
  const positions: number[] = [];
  const indices: number[] = [];

  function addQuad(p0: number[], p1: number[], p2: number[], p3: number[]) {
    const start = positions.length / 3;
    positions.push(...p0, ...p1, ...p2, ...p3);
    indices.push(start, start + 1, start + 2);
    indices.push(start, start + 2, start + 3);
  }

  function addTri(p0: number[], p1: number[], p2: number[]) {
    const start = positions.length / 3;
    positions.push(...p0, ...p1, ...p2);
    indices.push(start, start + 1, start + 2);
  }

  function build(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  return { addQuad, addTri, build };
}

/**
 * Constrói a Calota Anatômica Base (Massa Principal)
 * Ajusta-se perfeitamente ao crânio [0.5, 0.5, 0.5] de Y=-0.25 a +0.25.
 */
export function buildAnatomicCranium(
  hairlineY = 0.18,
  napeY = 0.04,
  sideY = 0.12,
  topY = 0.28,
  width = 0.53,
  depth = 0.53
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const builder = createMeshBuilder();

  // Top Plateau
  builder.addQuad(
    [-hw + 0.04, topY, hd - 0.05],
    [hw - 0.04, topY, hd - 0.05],
    [hw - 0.04, topY, -hd + 0.04],
    [-hw + 0.04, topY, -hd + 0.04]
  );

  // Front Chamfer (Forehead hairline)
  builder.addQuad(
    [-hw + 0.04, topY, hd - 0.05],
    [-hw, hairlineY, hd],
    [hw, hairlineY, hd],
    [hw - 0.04, topY, hd - 0.05]
  );

  // Back Chamfer (Nape)
  builder.addQuad(
    [hw - 0.04, topY, -hd + 0.04],
    [hw, napeY, -hd],
    [-hw, napeY, -hd],
    [-hw + 0.04, topY, -hd + 0.04]
  );

  // Left Side Chamfer
  builder.addQuad(
    [-hw + 0.04, topY, -hd + 0.04],
    [-hw, napeY, -hd],
    [-hw, sideY, hd],
    [-hw + 0.04, topY, hd - 0.05]
  );

  // Right Side Chamfer
  builder.addQuad(
    [hw - 0.04, topY, hd - 0.05],
    [hw, sideY, hd],
    [hw, napeY, -hd],
    [hw - 0.04, topY, -hd + 0.04]
  );

  return builder.build();
}

/**
 * Constrói uma Mecha Esculpida em Cunha / Lâmina Prismática
 * com seção transversal em losango/diamante e ponta afunilada em cinzel.
 */
export function buildSculptedBlade(
  root: [number, number, number],
  mid: [number, number, number],
  tip: [number, number, number],
  rootWidth: number,
  rootThick: number,
  midWidth: number,
  midThick: number,
  tipWidth = 0.02
): THREE.BufferGeometry {
  const builder = createMeshBuilder();

  // Segment 1: Root to Mid
  // Quad Top
  builder.addQuad(
    [root[0] - rootWidth * 0.5, root[1], root[2] - rootThick * 0.5],
    [root[0] + rootWidth * 0.5, root[1], root[2] - rootThick * 0.5],
    [mid[0] + midWidth * 0.5, mid[1], mid[2] - midThick * 0.5],
    [mid[0] - midWidth * 0.5, mid[1], mid[2] - midThick * 0.5]
  );
  // Quad Bottom/Front
  builder.addQuad(
    [root[0] + rootWidth * 0.5, root[1], root[2] + rootThick * 0.5],
    [root[0] - rootWidth * 0.5, root[1], root[2] + rootThick * 0.5],
    [mid[0] - midWidth * 0.5, mid[1], mid[2] + midThick * 0.5],
    [mid[0] + midWidth * 0.5, mid[1], mid[2] + midThick * 0.5]
  );
  // Flank Left
  builder.addQuad(
    [root[0] - rootWidth * 0.5, root[1], root[2] + rootThick * 0.5],
    [root[0] - rootWidth * 0.5, root[1], root[2] - rootThick * 0.5],
    [mid[0] - midWidth * 0.5, mid[1], mid[2] - midThick * 0.5],
    [mid[0] - midWidth * 0.5, mid[1], mid[2] + midThick * 0.5]
  );
  // Flank Right
  builder.addQuad(
    [root[0] + rootWidth * 0.5, root[1], root[2] - rootThick * 0.5],
    [root[0] + rootWidth * 0.5, root[1], root[2] + rootThick * 0.5],
    [mid[0] + midWidth * 0.5, mid[1], mid[2] + midThick * 0.5],
    [mid[0] + midWidth * 0.5, mid[1], mid[2] - midThick * 0.5]
  );

  // Segment 2: Mid to Tip (Chisel apex)
  const tw = tipWidth * 0.5;
  builder.addQuad(
    [mid[0] - midWidth * 0.5, mid[1], mid[2] - midThick * 0.5],
    [mid[0] + midWidth * 0.5, mid[1], mid[2] - midThick * 0.5],
    [tip[0] + tw, tip[1], tip[2]],
    [tip[0] - tw, tip[1], tip[2]]
  );
  builder.addQuad(
    [mid[0] + midWidth * 0.5, mid[1], mid[2] + midThick * 0.5],
    [mid[0] - midWidth * 0.5, mid[1], mid[2] + midThick * 0.5],
    [tip[0] - tw, tip[1], tip[2]],
    [tip[0] + tw, tip[1], tip[2]]
  );
  builder.addTri(
    [mid[0] - midWidth * 0.5, mid[1], mid[2] + midThick * 0.5],
    [mid[0] - midWidth * 0.5, mid[1], mid[2] - midThick * 0.5],
    [tip[0] - tw, tip[1], tip[2]]
  );
  builder.addTri(
    [mid[0] + midWidth * 0.5, mid[1], mid[2] - midThick * 0.5],
    [mid[0] + midWidth * 0.5, mid[1], mid[2] + midThick * 0.5],
    [tip[0] + tw, tip[1], tip[2]]
  );

  return builder.build();
}
