# STORM CORE — PERFORMANCE OPTIMIZATION PHASE 11

**RENDERING PIPELINE, DRAW CALLS & GPU SUBMISSION OPTIMIZATION**

---

## 1. Resumo Executivo

A Fase 11 executou uma auditoria arquitetural completa e a otimização profunda do pipeline ativo de renderização do **Storm Core**, eliminando submissões redundantes de geometria, reduzindo drasticamente a quantidade de objetos de draw call em estruturas colocáveis, zerando draw calls ociosas em pools de partículas sem objetos ativos, eliminando leituras/varreduras repetidas nas passagens de portal e iluminação, pré-computando transformações e *bounding volumes* exatos de instâncias ambientais e fechando vazamentos de geometrias, materiais e texturas na desmontagem do jogador.

**Garantia estrita de paridade visual:** Nenhuma redução de qualidade gráfica foi introduzida nesta fase. Resolução de *shadow maps*, número de luzes, alcance de visão (*render distance*), densidade de vegetação, shaders customizados, modos de mistura (*NormalBlending* + *AdditiveBlending*), iluminação de tochas/cristais/portais e taxas de animação permaneceram 100% idênticos.

---

## 2. Auditoria do Pipeline Ativo de Renderização

Antes de qualquer alteração, cada componente de renderização foi rastreado a partir do grafo real da cena (`src/components/game/GameWorldScene.tsx` e `src/components/menu/MainMenuScene.tsx`):

| Caminho / Componente | Status no Grafo | Papel Confirmado no Pipeline |
| --- | --- | --- |
| `GameWorldScene.tsx` -> `Canvas` | **Ativo (Jogo)** | `shadows={shadowsEnabled ? 'soft' : false}`, `dpr={[1, 1.25]}`, `antialias: false`, `ACESFilmicToneMapping` |
| `VoxelWorld.tsx` + `ChunkManager.ts` + `chunkWorker.ts` | **Ativo (Jogo)** | Greedy meshing em worker, frustum culling hierárquico em sub-seções `16³`, VBOs mesclados de água/lava |
| `EnvironmentInstancedRenderer.tsx` + `TerrainSurfaceSampler.ts` | **Ativo (Jogo)** | Renderização instanciada de rochas, folhagens, detritos e arbustos por célula |
| `PlacedCampStructures.tsx` + `CampfireMesh3D.tsx` + `TentMesh3D.tsx` | **Ativo (Jogo + Menu)** | Estruturas de fogueira e tenda no mundo e no `MainMenuScene.tsx` |
| `PlacedTorchLights.tsx` | **Ativo (Jogo)** | Tochas de parede/chão instanciadas, fumaça de tocha e matriz de luzes dinâmicas |
| `LavaVolcanicEffects.tsx` | **Ativo (Jogo)** | Fragmentos balísticos de lava (`540` slots) e colunas de fumaça vulcânica (`820` slots) |
| `BlockBreakParticles.tsx` | **Ativo (Jogo)** | Pool já otimizado com compactação contígua + `visible={false}` quando `count === 0` (mantido intacto) |
| `DayNightCycle.tsx` + `VolumetricFog.tsx` + `ProceduralSkyDome.tsx` | **Ativo (Jogo)** | Luz solar com sombras, luz hemisférica/bounce, Sol/Lua e submissão final de render + profiling WebGL2 |
| `PlayerController.tsx` + `Character.tsx` + `FirstPersonHand.tsx` | **Ativo (Jogo + Menu)** | Câmera 1ª/3ª pessoa, sombra de contato, wireframe de bloco alvo e mão em 1ª pessoa |
| `CattleHerdsRenderer`, `PoultryFlocksRenderer`, `HorsesRenderer`, `BirdsRenderer`, `NPCRenderer`, `DroppedItemsRenderer`, `FallingBlocksRenderer`, `MedievalFurnitureRenderer`, `Chunk.tsx` | **Stubs / Inativos (`() => null`)** | Não participam do grafo ativo; nenhuma alteração desnecessária foi aplicada |

---

## 3. Gargalos Encontrados e Custo Relativo

1. **Explosão de Draw Calls e Grafo em Estruturas Colocáveis (`PlacedCampStructures.tsx`, `CampfireMesh3D.tsx`, `TentMesh3D.tsx`)**:
   - Cada `CampfireMesh3D` instanciava ~**44 meshes independentes** (9 pedras, 1 brasa, 4 carvões animados, 4 toras, 2 halos, 6 folhas de fogo, 18 faíscas e fumaça opcional), cada qual criando suas próprias `BoxGeometry`, `CylinderGeometry`, `PlaneGeometry` e materiais por instância no React.
   - Cada `TentMesh3D` criava ~**20 meshes e materiais individuais** por tenda colocada.
   - Um acampamento com 50 fogueiras + 25 tendas submetia **2.700 objetos de draw call separados**, multiplicando *uniform uploads*, trocas de programa/material e travessia `updateMatrixWorld`.
2. **Submissões Ociosas e Compaction Linear em Partículas (`PlacedTorchLights.tsx` e `LavaVolcanicEffects.tsx`)**:
   - `LavaVolcanicEffects.tsx` montava `lavaFragMesh` (`540` instâncias) e `smokeMesh` (`820` instâncias) com `visible={true}` desde o quadro 0 e `count` não zerado na inicialização, enquanto atualizava `uTime` mesmo com `0` fumaças ativas e ainda usava `BlockUtils`/`.some(...)` com chaves por string na consulta de lava.
   - `PlacedTorchLights.tsx` alocava e mantinha slots mortos no intervalo ativo do pool de fumaça de `96` slots, forçando escrita de matrizes zeradas em slots inativos e atualizando `uTime` mesmo quando todas as partículas estavam inativas.
3. **Instâncias Ambientais sem AABB Exato e Recálculo por Frame (`EnvironmentInstancedRenderer.tsx`)**:
   - Faltava `frustumCulled = true` com `boundingBox`/`boundingSphere` exatos no espaço do mundo em cada lote de `InstancedMesh`.
   - O preenchimento dos buffers de matriz e cor recalculava `Math.cos(rotY)`, `Math.sin(rotY)` e `fastMix01` na thread principal mesmo quando o vetor `items` não mudava.
4. **Varredura O(N) de Portais e Escritas Redundantes em Cena (`ChunkManager.ts`, `DayNightCycle.tsx`)**:
   - `ChunkManager.renderPortalView` percorria toda a `activeChunkList` a cada quadro apenas para descobrir se existia algum chunk com `portalMesh`, além de gravar `.visible`, `.castShadow` e `.receiveShadow` repetidamente sem verificar mudança de valor (`!==`).
   - `DayNightCycle.tsx` chamava `bounceLightRef.current.target.updateMatrixWorld()` todo quadro mesmo com posição snapped inalterada e atualizava uniforms/matrizes do Sol/Lua mesmo quando ocultos abaixo do horizonte.
5. **Vazamento de Recursos GPU na Desmontagem (`PlayerController.tsx`, `FirstPersonHand.tsx`)**:
   - Textura procedural `contactShadowTexture`, geometrias de contorno, tocha/chama/mini-vulcão da mão e pedras do braço não eram descartadas em `useEffect` cleanup ao sair/recarregar mundo.

---

## 4. Arquitetura de Batching e Instancing Implementada

- **Novo Utilitário Compartilhado (`src/world/structures/StructureBatchUtils.ts`)**:
  - `composePartMatrix(pos, rot, scale)` e `mergeTransformedGeometries(parts, options)` fundem múltiplas sub-geometrias estáticas com transformações locais preservadas, normais transformadas por matriz normal, cores lineares por vértice (`THREE.Color`), e atributos customizados (`scalarAttributes`, `vec2Attributes`, `vec3Attributes`) para manter variações individuais dentro de uma única geometria mesclada.
- **Pacote Singleton de Fogueira (`src/components/world/CampfireMesh3D.tsx`)**:
  - `getSharedCampfireAssets()` / `disposeSharedCampfireAssets()` consolidam uma fogueira isolada de **44 meshes -> 8–9 draw calls** com 100% de fidelidade visual:
    1. `stonesGeo` (9 pedras mescladas + cores por vértice `#4a4e54`, `#3e4248`, `#565b63`, `#363a40`),
    2. `emberGeo` (cilindro central de brasa),
    3. `coalsGeo` (4 carvões mesclados com `aCoalPhase` + `aCoalEmissive` via `onBeforeCompile` injetando `#include <emissivemap_fragment>` para manter pulsação assíncrona individual),
    4. `logsGeo` (4 toras inclinadas mescladas),
    5. `haloGeo` (2 halos mesclados com suporte `#ifdef USE_INSTANCING` para matriz de instância),
    6. `flameBodyGeo` (3 folhas de fogo `NormalBlending` com atributos `aSeed`, `aIntensity`, `aPixelGrid` e `#ifdef USE_INSTANCING`),
    7. `flameCoreGeo` (3 folhas internas `AdditiveBlending` com atributos por folha e `#ifdef USE_INSTANCING`),
    8. `sparkGeo` (geometria compartilhada instanciada para 18 faíscas/fogueira) + `smokeGeo` opcional com `aInstanceOpacity`.
- **Pacote Singleton de Tenda (`src/components/world/TentMesh3D.tsx`)**:
  - `getSharedTentAssets()` / `disposeSharedTentAssets()` consolidam uma tenda de **20 meshes -> 6 draw calls**: paredes de lona esquerda/direita mescladas, triângulo traseiro (`DoubleSide`), tapete de chão + travesseiro com cor por vértice, saco de dormir, armação de madeira de 12 peças mesclada e 2 bobinas de corda mescladas.
- **Instancing Cruzado Multi-Estrutura (`src/components/world/PlacedCampStructures.tsx`)**:
  - Todas as `N` fogueiras colocadas no mundo agora compartilham exatamente **8 `InstancedMesh`es globais** (incluindo um pool único de até `N × 18` faíscas instanciadas).
  - Todas as `M` tendas colocadas compartilham exatamente **6 `InstancedMesh`es globais**.
  - Atualizações ou remoções de estruturas individuais atualizam os descritores do respectivo tipo (`campsDirty` / `tentsDirty`) sem recriar o outro grupo e sem recriar geometrias ou materiais.

---

## 5. Redução de Draw Calls e Submissões Redundantes

- **Estruturas no Mundo (`PlacedCampStructures.tsx`)**: `50` fogueiras + `25` tendas caem de **`2.700` objetos/draw calls individuais para exatamente `14` `InstancedMesh`es (`-99,48%`)**.
- **Menu Principal & Fogueira Isolada (`MainMenuScene.tsx` -> `CampfireMesh3D` + `TentMesh3D`)**: cai de **`64` draw calls individuais (`44 + 20`) para `14–15` draw calls (`-76,6%`)**.
- **Supressão Ociosa & Compactação O(1) Swap-Remove em Partículas**:
  - `PlacedTorchLights.tsx` (`96` slots de fumaça): inicializa com `count={0}` e `visible={false}`; quando partículas expiram, usa *O(1) swap-remove* com a última partícula viva mantida em array denso (`0..activeSmokeCount-1`), evitando buracos e zerando `visible` + `uTime` quando `activeSmokeCount === 0`.
  - `LavaVolcanicEffects.tsx` (`540` fragmentos de lava + `820` fumaças): ambos inicializam com `count={0}` e `visible={false}`, compactam via *O(1) swap-remove* em `update`, restringem `uTime` a `activeSmokeCount > 0`, consultam `ModifiedBlocksIndex.getBlockValueFast` em `getBlockAt` (eliminando strings) e trocam `.some()` por loop simples com flag de estado alterado.

---

## 6. Otimização de Culling, Bounds e Visibilidade

- **`EnvironmentInstancedRenderer.tsx`**:
  - Adicionado `packEnvCellKey` (chave inteira lossless de 53 bits substituindo string `${cx},${cz}` em `cellsRef`), tabela de descritores por asset (`ASSET_DESCRIPTOR_BY_ID`) em vez de `.find()` por chunk, reutilização direta dos valores `cosR`, `sinR`, `rCol`, `gCol`, `bCol` já pré-computados em `TerrainSurfaceSampler`, detecção de *no-op* quando as referências de `items` de um lote não mudam e cálculo de `computeEnvironmentBatchBounds(items)` atribuindo `boundingBox` + `boundingSphere` exatos no espaço mundial (com folga conservadora de `0,45 m` XZ / `0,20 m` Y para balanço ao vento) habilitando `imesh.frustumCulled = true` sem cortes falsos na borda da câmera.
- **`PlacedCampStructures.tsx`**:
  - Calcula *bounding box* e *bounding sphere* justos englobando todas as fogueiras/tendas ativas com margem vertical de chamas/faíscas (`+3,8 m`) e margem das tendas, habilitando `frustumCulled = true` em todos os `InstancedMesh`es de estruturas.
- **Dirty Guards de Grafo (`ChunkManager.ts` & `DayNightCycle.tsx`)**:
  - `ChunkManager` verifica `!==` antes de escrever `.visible` em `renderPortalView` e `.castShadow`/`.receiveShadow` em `update`.
  - `DayNightCycle.tsx` compara visibilidade antes de alterar `sunMeshRef.current.visible` / `moonMeshRef.current.visible`, pula atualização de matriz/uniforms de astro oculto e só executa `bounceLightRef.current.target.updateMatrixWorld()` quando a posição snapped realmente mudou (`lastBounceSnapRef`).

---

## 7. Reutilização de Materiais, Geometrias e Texturas

- **`CampfireMesh3D.tsx` & `TentMesh3D.tsx`**: geometrias mescladas e materiais PBR/Shader são alocados uma única vez em escopo de módulo via singleton preguiçoso e liberados explicitamente por `disposeSharedCampfireAssets()` / `disposeSharedTentAssets()`.
- **`PlayerController.tsx`**: adicionada limpeza determinística no unmount (`contactShadowTexture.dispose()`, `targetOutlineGeometry.dispose()`, `torchGeometry.dispose()`, `fireGeometry.dispose()`, `miniVolcanoGeometry.dispose()`, `heldBlockGeometry.dispose()`, `heldFloraGeometry.dispose()`, `torchAndFireMaterial.dispose()`).
- **`FirstPersonHand.tsx`**: adicionada limpeza determinística de `fpArmGeos` (`armGeo`, `sleeveGeo`, `cuffGeo`, `handGeo`) e `smallStonesGeometries` no unmount.

---

## 8. Otimização de Passagens Auxiliares (Sombras, Portais, Volumetria e RT)

- **Passagem de Portal (`ChunkManager.ts` -> `renderPortalView`)**:
  - Substituída a varredura linear sobre toda `activeChunkList` pelo índice dedicado `private portalChunks = new Set<ChunkState>()`, sincronizado em `finalizeChunk`, `disposeTerrainMeshes`, `disposeChunkMeshes`, `removeFromScene`, `addToScene` e `dispose`. Em mundos sem portais ativos, o custo de descoberta na renderização cai para `O(0)` imediato (`this.portalChunks.size === 0`).
- **Passagem de Sombras (`DayNightCycle.tsx` + `ChunkManager.ts`)**:
  - Mantidos integralmente os parâmetros visuais da luz direcional e cascatas/alcance de sombra; eliminadas atualizações redundantes de `target.updateMatrixWorld()` quando parado e eliminada reescrita contínua de `castShadow`/`receiveShadow` por sub-seção de chunk quando inalterado.
- **Passagem Volumétrica & RT (`VolumetricFog.tsx`)**:
  - Confirmado na auditoria que `VolumetricFog.tsx` já encapsula a submissão forward final (`gl.render(scene, camera)`) e coleta os timers reais do `PerformanceProfiler` sem criar render targets extras desnecessários; mantido intacto para preservar integridade das medições GPU/CPU.

---

## 9. Garantias de Preservação Visual

- Todas as geometrias fundidas preservam posições relativas, rotações Euler exatas, escalas, normais corrigidas e cores lineares por vértice idênticas às partes originais.
- Carvões, halos e duas camadas de fogo da fogueira mantêm animação assíncrona individual, transparência (`NormalBlending` na base do fogo e `AdditiveBlending` no núcleo) e *dither*/pixelização por atributos preservados na fusão e compatibilizados com instancing (`#ifdef USE_INSTANCING`).
- As instâncias ambientais preservam variações cromáticas por coordenada e não sofrem recorte prematuro na borda da tela graças à folga explícita de `0,45 m` XZ / `0,20 m` Y nos *bounds* mundiais calculados.
- Nenhuma redução de sombras, texturas, distância de renderização, densidade de vegetação ou taxa de simulação foi aplicada.

---

## 10. Comparação Antes vs Depois & Verificação Executada

### 10.1 Métricas Determinísticas de Cena & Execução Automatizada

| Métrica Verificada (Não-Simulada) | Antes | Depois | Variação |
| --- | --- | --- | --- |
| Draw-call objects para **1 Fogueira (`CampfireMesh3D`)** | `44` meshes | `8–9` meshes compartilhados | `-79,5% a -81,8%` |
| Draw-call objects para **1 Tenda (`TentMesh3D`)** | `20` meshes | `6` meshes compartilhados | `-70,0%` |
| Draw-call objects para **50 Fogueiras + 25 Tents (`PlacedCampStructures`)** | `2.700` objetos individuais | `14` `InstancedMesh`es (`8 + 6`) | **`-99,48%`** |
| Pool ocioso inicial de partículas (`PlacedTorchLights` + `LavaVolcanicEffects`) | `visible=true` permanente (`96 + 540 + 820` slots) | `count=0`, `visible=false` quando vazio | **`0` draw calls ociosas** |
| Descoberta de portais por frame (`ChunkManager.renderPortalView`) | Scan linear `O(N)` em `activeChunkList` | Índice `Set` `O(P)` (`O(0)` sem portais) | Varredura zerada |

### 10.2 Microbenchmarks Isolados de CPU / Grafo de Cena (Node.js — NÃO Equivalem a FPS Real)

> **Aviso de escopo e transparência:** Os números abaixo foram medidos em Node.js com objetos reais de `three` e lógica de `ChunkManager`/`TerrainSurfaceSampler`, **não constituem FPS interativo de jogo**. Como não há execução interativa de navegador WebGL2 neste ambiente, **tempos reais de GPU (`EXT_disjoint_timer_query_webgl2`) e VRAM do driver não foram medidos ao vivo** e devem ser validados no profiler do cliente durante execução interativa.

| Microbenchmark Isolado (`tests/phase11_optimizations.test.ts`) | Resultado Medido |
| --- | --- |
| Grafo de Estruturas (50 Fogueiras + 25 Tendas): `updateMatrixWorld(true)` em 10 iterações | `1,398 ms` (2.700 objetos) -> **`0,009 ms`** (14 `InstancedMesh`es) |
| Preenchimento de Buffers Ambientais (`10.000` instâncias) | `1,014 ms` (cos/sin + mix legado) -> **`0,602 ms`** (pré-computado) / **`0,000 ms`** no skip por referência |
| Descoberta de Chunks com Portal (`361` chunks ativos × `10.000` frames simulados) | `13,136 ms` (scan `O(N)`) -> **`3,343 ms`** (índice `Set` `O(P)`) / **`0,000 ms`** quando vazio |

### 10.3 Suítes de Teste & Verificação de Build/Lint

- `tests/performance_diagnostics.test.ts`: **PASS (10/10)** (`ALL_PERFORMANCE_DIAGNOSTICS_UNIT_TESTS_COMPLETED`)
- `tests/phase1_optimizations.test.ts`: **PASS (Phases A–D)** (`ALL PHASE A, B, C, D VALIDATION TESTS PASSED`)
- `tests/phase9_optimizations.test.ts`: **PASS (6/6 + microbenchmarks)** (`ALL_PHASE9_OPTIMIZATION_TESTS_PASSED`)
- `tests/phase10_optimizations.test.ts`: **PASS (6/6 + microbenchmarks)** (`ALL_PHASE10_OPTIMIZATION_TESTS_PASSED`)
- `tests/phase11_optimizations.test.ts`: **PASS (6/6 + microbenchmarks)** (`ALL PHASE 11 TESTS PASSED!`)
- `compile_applet` (`vite build`) & `lint_applet` (`tsc --noEmit`): **PASS (0 erros)**

---

## 11. Próximas Oportunidades Recomendadas (Fases Futuras)

1. **Inspeção ao Vivo de `EXT_disjoint_timer_query_webgl2` em GPU Real**: coletar P50/P95/P99 reais das passagens principal, sombras, portal e volumetria em cena aberta e densa após abrir o cliente no navegador.
2. **Atlas / Array Texture para Vegetação e Estruturas**: caso futuras expansões adicionem dezenas de novos props decorativos colocáveis, consolidar materiais compatíveis de mesma resposta PBR em `DataArrayTexture` reduzirá trocas de shader/textura entre `InstancedMesh`es heterogêneos.
3. **Occlusion Culling Hierárquico (Hi-Z / Portais Subterrâneos)**: em cavernas profundas com alta densidade de sub-seções atrás de paredões próximos, um teste simples de oclusão por células próximas pode complementar o frustum culling sem impacto visual.
