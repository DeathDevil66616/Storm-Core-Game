# STORM CORE ENGINE — ESPECIFICAÇÃO TÉCNICA DO SISTEMA DE BLOCOS

Este documento estabelece formalmente os padrões de engenharia, arquitetura de materiais, dimensões físicas e pipeline de texturas do engine voxel **Storm Core**.

---

## 1. DIMENSÕES FÍSICAS NO MUNDO

- **Dimensão Lógica e Física**: Cada bloco Storm Core possui dimensão exata de **1×1×1 unidade métrica de mundo**.
- **Limites da Geometria (Bounding Box)**: Todas as faces de um bloco sólido padrão ocupam estritamente o intervalo normalizado `[0.0, 1.0]` nos eixos X, Y e Z.
- **Estrutura de Chunks**: O mundo voxel é particionado em chunks indexados por coordenadas inteiras de blocos (`chunkX * CHUNK_SIZE`, `chunkZ * CHUNK_SIZE`).
- **Garantia Geométrica**: A escala do mundo, a física do jogador e o mesher cúbico são preservados sem gaps, sem overlaps e com alinhamento perfeito de vértices.

---

## 2. ESPAÇO TÉCNICO DE REFERÊNCIA (VOXEL / MODELAGEM)

- **Espaço de Referência**: O Storm Core adota um espaço de modelagem e UV de **16 unidades por eixo por bloco** (convenção universal compatível com Blockbench e ecossistemas voxel como Minecraft).
- **Escala de Conversão**:
  - $16\text{ unidades de referência} = 1.0\text{ unidade de mundo (1 bloco completo)}$.
  - $1\text{ unidade de referência} = 1/16 = 0.0625\text{ unidades de mundo}$.
- **Constantes Centralizadas** (`src/world/BlockStandards.ts`):
  - `BLOCK_PHYSICAL_SIZE = 1.0`
  - `VOXEL_REFERENCE_UNITS = 16`
  - `VOXEL_UNIT_TO_WORLD = 1.0 / 16.0` (0.0625)
  - `WORLD_TO_VOXEL_UNIT = 16.0`

---

## 3. PADRONIZAÇÃO DE UV (MAPEAMENTO DE FACES)

- **Mapeamento por Face**: Cada uma das 6 faces cúbicas (`+Y Top`, `-Y Bottom`, `+X East`, `-X West`, `+Z South`, `-Z North`) mapeia o espaço unitário integral `[0.0, 1.0]` da sua respectiva textura.
- **Greedy Meshing Tiling**: Quando múltiplos blocos coplanares idênticos são mesclados em um quad de dimensão $W \times H$, as coordenadas UV recebem $[0, W]$ e $[0, H]$. No shader, `fract(uv)` repete o intervalo $[0.0, 1.0]$ em cada célula de $1\times 1$.
- **Anti-Bleeding**: Amostragem de atlas com clamping seguro de meio-texel (`clamp(fract(uv), 0.0005, 0.9995)`) impede artefatos visuais ou vazamento de cores de tiles vizinhos.

---

## 4. TEXTURAS STORM CORE & ATLAS

- **Resolução Padrão**: **64×64 pixels** por tile (`DEFAULT_TEXTURE_RESOLUTION = 64`).
- **Dimensões do Atlas**: Grade de $32 \times 16 = 512$ tiles, totalizando $2048 \times 1024$ pixels.
- **Suporte Multi-Resolução**: O pipeline suporta nativamente texturas em $16\times 16$, $32\times 32$, $64\times 64$, $128\times 128$, $256\times 256$ e $512\times 512$.
- **Independência Dimensional**: A resolução da textura nunca altera a geometria ou dimensão física $1\times 1\times 1$ do bloco.
- **Filtro Pixel Art**: Configurado com `THREE.NearestFilter`, sem interpolação bilinear indesejada (`generateMipmaps = false`, `imageSmoothingEnabled = false`).

---

## 5. NAMESPACE & SISTEMA DE IDENTIFIERS

- **Namespace Oficial**: `"sc:"` (ex: `sc:grass`, `sc:dirt`, `sc:stone`, `sc:oak_log`).
- **Camada de Resolução (`BlockIdentifierResolver.ts`)**:
  - Aceita identifiers oficiais: `sc:stone` $\rightarrow$ `sc:stone`.
  - Mapeia aliases do Minecraft: `minecraft:grass_block` $\rightarrow$ `sc:grass`, `minecraft:dirt` $\rightarrow$ `sc:dirt`, etc.
  - Aceita nomes sem prefixo: `stone` $\rightarrow$ `sc:stone`.
  - O namespace oficial do Storm Core permanece `"sc:"`, garantindo identidade própria e total interoperabilidade.

---

## 6. ARQUITETURA DE MATERIAIS & SEPARAÇÃO CONCEITUAL

O engine desacopla formalmente a identidade do bloco do armazenamento físico no atlas:

```
Block Identifier (ex: "sc:stone" ou "minecraft:stone")
       ↓
Block Definition (Propriedades físicas, colisão, categoria)
       ↓
Material / Texture Definition (Chaves abstratas de faces: top, bottom, side)
       ↓
Active Texture Source (Base Texture → Texture Pack → User Override)
       ↓
Texture Asset (ImageData / Data URL em 16x16, 32x32, 64x64, 128x128)
       ↓
Atlas Region (Slot dinâmico / Coordenadas UV da GPU)
       ↓
Renderer (Shader Standard PBR com Fog Atmosférico)
```

---

## 7. FUTURA COMPATIBILIDADE COM TEXTURE PACKS

- **Injeção Dinâmica (`applyTexturePack`)**:
  Um pacote de texturas pode fornecer `minecraft:stone.png` ou `assets/minecraft/textures/block/dirt.png`.
- O resolver identifica o bloco correspondente (`sc:stone`), atualiza a textura no atlas com filtragem nearest-neighbor e registra o asset com prioridade `'pack'`.
- **Invariância Garantida**:
  A aplicação de um Texture Pack **NÃO altera**:
  - A geometria do bloco;
  - As dimensões físicas ($1\times 1\times 1$);
  - O collider e sistema de colisão;
  - As coordenadas espaciais do mundo;
  - O identificador interno canônico.
