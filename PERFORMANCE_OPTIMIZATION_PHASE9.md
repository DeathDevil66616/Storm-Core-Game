# STORM CORE — PERFORMANCE OPTIMIZATION PHASE 9

**CPU, MEMORY & PROCESSING EFFICIENCY**

---

## 1. Problemas Identificados

1. **Alocações temporárias por coluna em geração procedural e workers (`terrainGeography.ts`, `climate.ts`, `caves.ts`, `chunkWorker.ts`)**:
   - Cada coluna do grid `66 × 66` (`4.356` amostras por chunk LOD 1) alocava objetos `GlobalGeography`, `ClimateState`, `ColumnSubterraneanProfile` (com 4 arrays internos) e `{ warpX, warpZ, roughness }` ao avaliar terreno, clima de borda e cavernas.
   - Em `chunkWorker.ts`, o passo de amostragem (`Step 1` e `Step 2`) consultava `getWorldGenerationConfig()`, resolvia IDs de superplano e executava `resolveSubmergedStratigraphy` repetidamente dentro do loop de `4.096` colunas, além de alocar arrays temporários (`vxArr`/`vyArr`/`vzArr`) em `emitCrystalQuad`, arrays de coordenadas (`proceduralFireCoords`, `proceduralCorpseCoords`, `crystalVoxelCoords`, `portalVoxelCoords`), objetos de luz de tocha/fogo por chunk e varrer `MAX_BLOCK_ID` (`8192` itens) em `setBlockTiles` mesmo quando não havia tiles customizados.
   - Além disso, o cache `heightCacheValues` em `terrainGeography.ts` usava `Float32Array(8192)` e `computeContinentalElevationAndSlope` em `climate.ts` passava `geo` do ponto central `(x, z)` para `calculatePhysicalTerrainHeight(x + 1, z, geo)` e `(x, z + 1, geo)`, causando divergência de arredondamento `Math.round(surfH)` (drift de `0.5`) entre cache hit/eviction.
2. **Varreduras lineares `O(M)` e ordenações com recálculo repetido na Main Thread (`ChunkManager.ts`, `ModifiedBlocksIndex.ts`)**:
   - `ChunkManager.processQueue()` varria tabelas completas de `modifiedBlocks`, `climateModifiedBlocks` e `floraClusters` (`for..in`) para cada tarefa na fila ao extrair o halo do chunk.
   - O comparador de `this.requestQueue.sort(...)` recalculava distância/LOD repetidamente por par de comparação `O(N log N)` em vez de usar chave `sortPriority` pré-computada `O(N)`.
   - `syncWorkerAndMemoryMetrics()` alocava payload a cada sincronização e percorria a fila mesmo vazia.
3. **Consultas repetidas de coluna no posicionamento ambiental (`TerrainSurfaceSampler.ts`)**:
   - `sampleEnvironmentCell()` chamava `getTerrainHeight()` repetidamente para a mesma coordenada durante avaliação central, Stage 1, checagem de planura em 4 vizinhos (`isColumnValidForPlacement`), Stage 1B e Stage 2 (carpete de grama).
4. **Custo de instrumentação e estruturas `O(N)` no profiler (`WebGLDiagnostics.ts`, `PerformanceProfiler.ts`, `VolumetricFog.tsx`, `DebugMetrics.tsx`)**:
   - `Array.prototype.shift()` e cópias `[...arr]` em janelas deslizantes de métricas e percentis geravam realocações e pressão de GC a cada frame.
   - `PerformanceProfiler.inspectSceneCounts(scene)` percorria o grafo de cena completo mesmo com o overlay F3 fechado, e `DebugMetrics.tsx` consultava snapshots completos com F3 colapsado.
5. **Reconstrução redundante em `useFrame` (`Character.tsx`, `LavaVolcanicEffects.tsx`)**:
   - `Character.tsx` concatenava strings de configuração facial estática e consultava `getCharacterFaceCanvasTexture` em todo frame mesmo quando expressão, piscar, olhar e textura vinculada permaneciam inalterados.
   - `LavaVolcanicEffects.tsx` alocava objetos temporários `{ topY, type }` em `getFluidSurfaceInfoAt` e recalculava raiz/distância de `nearSkullFortress` dentro do loop.

---

## 2. Arquivos Modificados e Adicionados

| Arquivo | Escopo da Alteração |
| :--- | :--- |
| `src/world/terrainGeography.ts` | `fillExactGlobalGeography`, `getGlobalGeographyInto`, correção de `heightCacheValues` para `Float64Array(8192)` |
| `src/world/climate.ts` | `computeContinentalElevationAndSlope` com `_scratchElevSlope`, `getGlobalClimateInto`, remoção de `geo` incorreto em vizinhos `(x+1, z)` / `(x, z+1)`, re-export `getGlobalGeographyInto` |
| `src/world/caves.ts` | `buildColumnSubterraneanProfileInto` e `sampleColumnCaveNoiseInto` com reutilização segura de arrays |
| `src/world/chunkWorker.ts` | Uso dos samplers `*Into`, pooling de pools de geometria/coordenadas/luzes, unroll em `emitCrystalQuad`, hoisting de config no Step 2, guarda `hasCustomBlockTiles`, `export generateAndMeshChunk` e shim ESM `default` |
| `src/world/WorldSettings.ts` | Inicialização segura contra TDZ em ciclos ESM (`var` + inicialização sob demanda) |
| `src/world/ModifiedBlocksIndex.ts` | Índices espaciais em buckets 64x64 para `floraClusters` (`rebuildFloraBuckets`, `collectChunkFloraClusters`) junto a `collectChunkHaloModifications` |
| `src/world/ChunkManager.ts` | Extração espacial `O(1)` por buckets no `processQueue`, `task.sortPriority` pré-calculado, tracking `climateModifiedCount`, reuso de `workerStatsPayload`, `workerFactory` opcional para testes |
| `src/environment/placement/TerrainSurfaceSampler.ts` | Cache de colunas `colCache` por célula `32x32` em `sampleEnvironmentCell` |
| `src/utils/WebGLDiagnostics.ts` | `NumericRingBuffer` (`Float64Array` circular `O(1)`) e `computePercentilesFromRing` com buffer scratch reutilizável |
| `src/utils/PerformanceProfiler.ts` | Adoção de `NumericRingBuffer`, fila com ponteiro `head`, `FRAME_ACCUMULATED_STAGE_SET`, mutação in-place de `lastCommittedRender`, gate `overlayOpen` e `getFpsSummary()` leve |
| `src/utils/AdaptivePerformanceManager.ts` | Adição de `resolveEntityUpdateStride` determinístico sem alocação de snapshot completo (`getFpsSummary().frameCount`) |
| `src/components/VolumetricFog.tsx` | Guarda `PerformanceProfiler.isOverlayOpen()` antes de chamar `inspectSceneCounts(scene)` |
| `src/components/DebugMetrics.tsx` | Sincronização de `PerformanceProfiler.setOverlayOpen(showDebug)` e polling leve via `getFpsSummary()` quando F3 está fechado |
| `src/components/Character.tsx` | Memoização de assinatura facial estática `staticFaceSig` e short-circuit de atualização facial quando não há mudança |
| `src/components/LavaVolcanicEffects.tsx` | `fillFluidSurfaceInfoAt` com objetos scratch reutilizáveis e `nearSkullFortress` pré-computado fora do loop |
| `tests/phase9_optimizations.test.ts` | Suíte automatizada de equivalência, determinismo, isolamento de `Transferable`, concorrência de workers, descarte e microbenchmarks CPU isolados |

---

## 3. Otimizações Implementadas

- **Pipelines `*Into` Zero-Allocation**: `getGlobalGeographyInto`, `getGlobalClimateInto`, `buildColumnSubterraneanProfileInto` e `sampleColumnCaveNoiseInto` gravam diretamente em estruturas scratch pré-alocadas por grid no `chunkWorker.ts`.
- **Correção Estrutural de Determinismo em Caches Geográficos**: Mudança de `heightCacheValues` para `Float64Array(8192)` e correção de `computeContinentalElevationAndSlope` para não reutilizar `geo` de `(x, z)` nos vizinhos `(x + 1, z)` e `(x, z + 1)`, eliminando drift `±1` bloco em bordas `Math.round(0.5)`.
- **Reuso Controlado no `chunkWorker.ts`**: Pré-alocação completa dos `4.356` slots de `reusableCaveGrid`, arrays planos reutilizáveis de coordenadas (`workerPortalVoxelCoords` stride-3, fogo, cadáveres, cristais), pool `workerTorchLightPool`, cache `WeakMap` de config de vegetação (`workerVegConfigSlotCache`), unrolling de 4 vértices em `emitCrystalQuad`, eliminação de chamada duplicada a `resolveSubmergedStratigraphy`, hoisting de config superflat no Step 2 e proteção `hasCustomBlockTiles`.
- **Indexação Espacial para Edições e Flora (`ModifiedBlocksIndex` + `ChunkManager`)**: Substituição das varreduras completas `for..in` no `processQueue` pela coleta em buckets de chunk 64×64 (`collectChunkHaloModifications` e `collectChunkFloraClusters`), ordenação com chave pré-calculada `sortPriority`, contador `climateModifiedCount` e reuso de `workerStatsPayload`.
- **Cache Local por Célula no Sampler Ambiental (`TerrainSurfaceSampler.ts`)**: Mapa `colCache` local ao escopo de cada célula em `sampleEnvironmentCell` para reutilizar resultados idênticos de `getTerrainHeight` entre estágios e verificações de inclinação.
- **Estruturas `O(1)` e Gate de Overlay na Instrumentação**: Substituição de `Array.shift()` + cópias de ordenação por `NumericRingBuffer` (`Float64Array`), `FRAME_ACCUMULATED_STAGE_SET` (`Set`), reuso de `_percentileSortScratch`, `getFpsSummary()` leve para o badge de FPS minimizado e gate `PerformanceProfiler.isOverlayOpen()` protegendo `inspectSceneCounts(scene)`.
- **Short-Circuit em Loops `useFrame`**: Assinatura estática facial em `useMemo` + comparação direta de estado facial em `Character.tsx` e scratch `_fluidInfoOut`/`_aboveInfoOut` em `LavaVolcanicEffects.tsx`.

---

## 4. Complexidade Algorítmica Antes e Depois

| Operação | Antes | Depois |
| :--- | :--- | :--- |
| Extração de modificações e flora para halo de chunk no `processQueue` (`M` = mods globais, `F` = clusters de flora, `K` = itens nos 4–9 buckets vizinhos) | `O(M + F)` por tarefa enfileirada | `O(1)` rebuild incremental + `O(K)` lookup local |
| `push` / remoção expirada em janelas de métricas (`PerformanceProfiler` / `WebGLDiagnostics`, janela `W`) | `O(W)` por `Array.shift()` + cópia | `O(1)` amortizado com `NumericRingBuffer` circular |
| Cálculo de distância/prioridade durante ordenação da `requestQueue` (`N` tarefas) | `O(N log N)` avaliações de distância | `O(N)` pré-cálculo de `sortPriority` + `O(N log N)` comparações escalares |
| Varredura de `TILE_TOP`/`BOTTOM`/`SIDE` em `setBlockTiles` sem overrides customizados | `O(8192)` por reset | `O(1)` com flag `hasCustomBlockTiles` |
| Inspeção de grafo de cena em `VolumetricFog.tsx` com F3 fechado (`V` nós de cena) | `O(V)` por frame | `O(1)` (ignorado quando `!isOverlayOpen()`) |

---

## 5. Alocações Eliminadas ou Reduzidas

- **Por chunk LOD 1 (`chunkWorker.ts`)**: Eliminadas milhares de alocações por geração envolvendo objetos `GlobalGeography`, `ClimateState`, `ColumnSubterraneanProfile` + 4 sub-arrays por coluna, objetos `{ warpX, warpZ, roughness }`, 3 arrays temporários por face de cristal (`emitCrystalQuad`), objetos de iluminação de tocha/fogo quando reaproveitados no pool e entradas no `borderBiomeCache` não utilizado.
- **Por frame de diagnóstico (`PerformanceProfiler.ts`, `WebGLDiagnostics.ts`)**: Eliminadas recriações de arrays para ordenação de percentis (`computePercentilesFromRing` usa scratch `Float64Array`), realocações de `Array.shift()` em janelas deslizantes e alocação de objeto `lastCommittedRender` a cada quadro (mutado in-place).
- **Por frame de entidade / ambiente (`LavaVolcanicEffects.tsx`, `Character.tsx`, `AdaptivePerformanceManager.ts`)**: Eliminados objetos `{ topY, type }` por iteração de fluido, template strings faciais por frame quando o rosto não muda e snapshot completo de profiler em `resolveEntityUpdateStride`.

---

## 6. Estruturas Reutilizadas

- `reusableGeoGrid`, `reusableCaveGrid`, `reusableInfernoGrid`, `reusableHeightGrid`, `reusableWarpXGrid`, `reusableWarpZGrid`, `reusableRoughnessGrid`, `reusableBorderIce`, `workerScratchClimate`, `workerScratchCaveNoise` (`chunkWorker.ts`).
- `workerProceduralFireCoords`, `workerProceduralCorpseCoords`, `workerCrystalVoxelCoords`, `workerPortalVoxelCoords` (flat stride-3), `workerTorchLightPool` / `workerTorchLightSources` e `workerVegConfigSlotCache` (`WeakMap`) (`chunkWorker.ts`).
- `_scratchElevSlope` (`climate.ts`), `_fluidInfoOut` / `_aboveInfoOut` (`LavaVolcanicEffects.tsx`).
- `chunkBuckets` + `floraChunkBuckets` (`ModifiedBlocksIndex.ts`) e `workerStatsPayload` (`ChunkManager.ts`).
- `colCache` por chamada de célula (`TerrainSurfaceSampler.ts`).
- `NumericRingBuffer` + `_percentileSortScratch` (`WebGLDiagnostics.ts` / `PerformanceProfiler.ts`).

---

## 7. Testes Executados e Resultados

Todos os comandos abaixo foram executados integralmente após a edição final:

1. **Verificação de Tipos (`npm run lint` / `tsc --noEmit`)**:
   - Resultado: **PASS** (saída `0`, zero erros de TypeScript).
2. **Build de Produção (`npm run build` / `vite build`)**:
   - Resultado: **PASS** (`Build succeeded - the applet is compiled`).
3. **Suíte de Diagnóstico (`npx tsx tests/performance_diagnostics.test.ts`)**:
   - Resultado: **10/10 PASS** (`ALL_PERFORMANCE_DIAGNOSTICS_UNIT_TESTS_COMPLETED`).
   - Overhead do profiler medido em 1.500 frames: `total=10.68ms, mean=0.0071ms/frame, selfOverheadAvg=0.0040ms`.
4. **Suíte da Fase 9 (`npx tsx tests/phase9_optimizations.test.ts`)**:
   - `PASS: 1. Zero-alloc geography/climate/caves equivalence + safe reuse` (inclui modo normal, Superplano e overwrite de perfil com caverna -> sem caverna).
   - `PASS: 2. Chunk determinism, zero cross-call leakage & Transferable buffer isolation` (paridade bit-a-bit entre Overworld LOD 1, LOD 2 intercalado e Inferno, com `ArrayBuffer` distintos por payload).
   - `PASS: 3. ModifiedBlocksIndex spatial halo & flora buckets exact equivalence` (paridade exata com varredura de referência e rebuild por referência imutável).
   - `PASS: 4. ChunkManager worker lifecycle, priority sort, edit rebuild & leak-free dispose` (`chunkGeometry = 0`, `renderTargets.active = 0`, `activeChunks = 0` após `dispose()`).
   - `PASS: 5. TerrainSurfaceSampler deterministic placement with cell column cache`.
   - `PASS: 6. NumericRingBuffer percentiles, overlay gate & MemoryAccountant leak-free`.
   - **Microbenchmarks Determinísticos Isolados de CPU** *(medições de operações CPU isoladas em Node.js/`tsx` — NÃO representam FPS real do jogo em WebGL)*:
     - `Geo+Climate+Cave (10k samples)`: `Alloc=32.87ms` vs `Zero-Alloc Into=11.52ms` (~2,85x mais rápido na operação isolada).
     - `Percentiles Window 120 x 5k iters`: `Legacy Array.shift+spread=38.67ms` vs `NumericRingBuffer=33.64ms`.
     - `Chunk Halo Extraction (2k mods + 1k flora x 64 chunks)`: `Full Scan=49.75ms` vs `Bucket Index=0.82ms` (~60,7x mais rápido na operação isolada).
     - `TerrainSurfaceSampler (16 cells, 0 placements)`: `0.91ms`.
     - `generateAndMeshChunk (6 Overworld LOD1 chunks, 93474 triangles)`: `5106.51ms total (851.08ms/chunk)` em thread única Node.js.
5. **Suíte de Regressão Fase 1 (`npx tsx tests/phase1_optimizations.test.ts`)**:
   - Resultado: **PASS** (`ALL PHASE A, B, C, D VALIDATION TESTS PASSED`).

*Nota sobre suíte legada `tests/phase2_optimizations.test.ts`*: essa suíte antiga referencia símbolos removidos em fases anteriores (`CHUNK_COLOR_HDR_SCALE` e `metrics.activeGeometryCount`) e não foi alterada.

---

## 8. Limitações Ainda Existentes

- **Sem execução interativa de WebGL/GPU real neste ambiente**: todas as validações automatizadas de Fase 9 foram estruturais e headless (`Node.js` + `tsx`), não havendo medição de hardware real de navegador/GPU nesta entrega.
- **Persistência em `WorldSettings.ts` via `JSON.stringify`**: `setWorldGenerationConfig` compara assinaturas usando `JSON.stringify`; aceitável por ser chamada raramente em troca de mundo/configuração, não em hot loops por frame.
- **Desenho em `Chunk.tsx`**: Componente legado ainda importa `chunkWorker?worker` separadamente caso instanciado fora do fluxo principal de `ChunkManager`.

---

## 9. Gargalos que Exigirão Fases Futuras

1. **Custo intrínseco do pipeline `generateAndMeshChunk` em CPU (~851 ms/chunk em single-thread Node)**: a avaliação procedural 3D de cavernas + geologia + greedy meshing por chunk continua dominando o tempo absoluto de geração; otimizações futuras exigirão paralelização maior de trabalhadores, cache multi-nível de densidade ou geração incremental por sub-chunk sem alterar fórmulas.
2. **Transferência e upload síncrono de `BufferGeometry` / shaders na GPU no `finalizeChunk`**: o upload para a GPU e a compilação de materiais na Main Thread só poderão ser profilados com hardware WebGL2 real (medição `EXT_disjoint_timer_query_webgl2` e `gpuBufferUpload`).
3. **Simulações reativas em React/R3F (`GameWorldScene.tsx`, `WeatherPrecipitation.tsx`, `PlacedTorchLights.tsx`) e instancing dinâmico em grande escala**: ajustes adaptativos reais no `AdaptivePerformanceManager` continuam desativados por design e dependem de telemetria real em dispositivo alvo para orientar fases futuras de escalonamento.
