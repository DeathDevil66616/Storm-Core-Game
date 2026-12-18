# STORM CORE — PERFORMANCE OPTIMIZATION PHASE 10

**INCREMENTAL SIMULATION & LOCALIZED GEOMETRY REBUILD**

---

## 1. Resumo Executivo

A Fase 10 implementou simulação incremental baseada em fronteira ativa para água e lava, eliminação de chaves de string por voxel no hot path de fluidos, reutilização *in-place* de buffers WebGL (`BufferGeometry`/`BufferAttribute` com `setDrawRange` e bounding volumes exatos) na reconstrução de malhas de fluidos, e correção de super-invalidação de borda e rastreamento localizado por subchunk em `ChunkManager` e `ModifiedBlocksIndex`.

Todos os cálculos de física de fluidos, regras de propagação, velocidades de fluxo, geração procedural, iluminação por vértices, sombras, transparências e colisões foram integralmente preservados e validados por testes determinísticos.

---

## 2. Gargalos Confirmados na Auditoria de Código-Fonte

1. **Varredura global a cada tick em `WaterSimulator.tick` e `LavaSimulator.tick` (`src/world/WaterSimulator.ts`)**:
   - Mesmo quando corpos d'água ou plumas de lava já estavam estabilizados, cada `tick()` iterava todas as entradas de `waterLevels`/`lavaLevels`, alocando e ordenando arrays por quadro e consultando `world.modifiedBlocks[`${x},${y},${z}`]` via concatenação de string por célula e por vizinho.
   - `addSponge()` e `removeSponge()` percorriam todas as células globais de água/lava em vez dos buckets espaciais por chunk.
2. **Realocação contínua de `BufferGeometry` e lookups por string na malha de fluidos (`src/world/ChunkManager.ts`)**:
   - `rebuildWaterMesh()` e `rebuildLavaMesh()` descartavam e recriavam `new THREE.BufferGeometry()` + `Float32Array.slice(...)` a cada passo de propagação, além de gerar strings `${wx},${wy},${wz}` para os 6 vizinhos de cada voxel fluido em `generateWaterGeometry()` / `generateLavaGeometry()`.
   - `ChunkManager` dependia exclusivamente de `activeChunks` com chaves string (`${cx},${cz}`) para lookups frequentes de simulação e fila.
3. **Super-invalidação de chunks adjacentes ao quebrar blocos sólidos comuns (`src/world/ChunkManager.ts`)**:
   - `ChunkManager.notifyBlockChanged(x, y, z)` tratava `mod === 0 || mod === undefined` sempre como `isLightChange = true` (`borderMargin = 13`), fazendo com que quebras comuns de pedra/terra a até 13 blocos da borda invalidassem até 4 chunks (ou 9 perto de cantos) em vez de aplicar a margem de costura de 2 blocos reservando 7–13 blocos apenas para emissores de luz (`Torches`, `Crystals`, `Fire`, `Lava`, `Portal`) — inclusive quando removidos, consultando `ModifiedBlocksIndex.lastChangePrevBlock`.
4. **Reconstrução por subchunk isolado em terreno (`src/world/chunkWorker.ts`) — decisão arquitetural confirmada**:
   - A auditoria confirmou que `chunkWorker.ts` gera todos os `ChunkSectionMesh` de um chunk compartilhando um único conjunto de VBOs (`posAttr`, `normAttr`, `uvAttr`, `colAttr`, `tileAttr`, `idxAttr`) com `setDrawRange`, mesclando planos no greedy mesher (`64×64` horizontal e bandas `qy` de 64 blocos) e coalescendo micro-buckets `< 48` quads.
   - Fatias `16×16×16` parciais dentro do mesmo VBO corromperiam costuras greedy e AO/luz; portanto a geração unificada no worker foi preservada integralmente, adicionando rastreamento localizado (`dirtySubChunks`, `dirtyMinY`, `dirtyMaxY`) e coalescência por lote (`notifyBlocksChangedBatch`) em `ChunkManager` + `ModifiedBlocksIndex`.

---

## 3. Otimizações Implementadas

### 3.1 `src/world/ModifiedBlocksIndex.ts`
- Adicionado `packSubChunkKey(sx, sy, sz)` para chave inteira compactada de subchunks `16×16×16`.
- Adicionado `ModifiedBlocksIndex.getBlockValueFast(worldId, mods, x, y, z, precomputedVoxelKey?)` para consulta O(1) via `blockValueMaps` sem alocação de strings `${x},${y},${z}`.
- Otimizado `hasAnyModifications()` e `getVersions()` para ler `blockValueMaps.get(activeId).size` diretamente quando `lastModsRef` coincide, evitando `Object.keys(mods).length`.
- Adicionado `clear(worldId?: string)` para limpeza seletiva por mundo ou global.
- Adicionado `markDirtySubChunksForBlockChangeInto(...)` para preencher conjuntos/bounds locais sem alocar arrays nem strings intermediárias.

### 3.2 `src/world/WaterSimulator.ts`
- **Fronteira ativa incremental em `WaterSimulator`**: adicionados `activeCells`, `wokenThisTick` e `deactivatedScratch`, `wakeWaterKey()` e `wakeWaterNeighborhood()` (cobrindo vizinhos cardinais, coluna `y+1..y+5`, `y-1` e bordas `y+1` adjacentes para quedas). Células estabilizadas deixam `activeCells`; células adiadas por `maxDist` permanecem em `activeCells` (`hadDistDeferred`); quando `waterLevels` esvazia, `activeCells` é limpo deterministicamente.
- **Fronteira ativa incremental em `LavaSimulator`**: double-buffering `activeCandidates` / `nextActiveCandidates` com `wakeLavaDependents()` (10 dependentes inversos) e limpeza automática ao esvaziar `lavaLevels`.
- **Esponjas espaciais por chunk bucket**: `addSponge()` e `removeSponge()` em ambas as classes agora consultam apenas os buckets espaciais (`chunkWaterBuckets` / `chunkLavaBuckets`) na janela `[sx±15..17, sz±15..17]`.
- **Zero-string voxel keys**: assinaturas estendidas com `precomputedKey?: number` opcional (`getWater`, `getLava`, `notifyBlockChanged`, `getModifiedBlock`).

### 3.3 `src/world/ChunkManager.ts`
- **Mapa inteiro `chunksByKey = new Map<number, ChunkState>()`**: sincronizado em todas as inserções, remoções, trocas de dimensão (`instantSwitchRealm`) e `dispose()`, eliminando formatação `${cx},${cz}` em callbacks de simulação, `processQueue`, `markTerrainDirty`, `markAreaDirty` e `applyClimateBlockMutations`.
- **Chaves inteiras nas malhas de água e lava**: `chunk.waterData` / `chunk.lavaData` usam chaves inteiras `packVoxelKey`, e os lookups dos 6 vizinhos em `fillWaterGeometryBuffers` / `fillLavaGeometryBuffers` usam aritmética `VOXEL_STEP_X/Y/Z` (0 strings por voxel).
- **Reutilização *in-place* de buffers WebGL (`rebuildWaterMesh` / `rebuildLavaMesh`)**: geometrias com capacidade suficiente copiam apenas `.subarray(0, activeLen)` para os `BufferAttribute`s existentes (`needsUpdate = true`), atualizam `geom.setDrawRange(0, vertexCount)` e gravam `boundingBox`/`boundingSphere` exatos calculados no loop de quads (evitando `computeBoundingBox()` sobre a cauda não utilizada do pool e evitando que `applyChunkFrustumVisibility` reexiba malhas com `drawRange.count === 0`). O crescimento de capacidade dobra com piso mínimo de 128 vértices e contabiliza corretamente `totalChunkBufferBytes` e `PerformanceProfiler`.
- **Invalidação precisa e em lote**: `notifyBlockChanged` consulta `ModifiedBlocksIndex.getBlockValueFast` e `ModifiedBlocksIndex.lastChangePrevBlock` via `resolveBlockChangeBorderMargin`, aplicando margem de 2 blocos para quebras comuns (em vez de 13), margem 7 para tochas/cristais e 13 para fogo/lava/portal; registra subchunks sujos e limites Y (`chunk.dirtySubChunks`, `dirtyMinY`, `dirtyMaxY`); adicionado `notifyBlocksChangedBatch(positions)` e otimizado `applyClimateBlockMutations` com cobertura de costura em `lx/lz ∈ {0, 63}`.

---

## 4. Integridade Funcional & Invariantes Preservados

| Sistema | Invariante Verificado |
| --- | --- |
| Física da Água | Queda vertical em cascata, conservação finita de 25 camadas, limite horizontal `5×5` (`|dx|<=2, |dz|<=2`), drop-off em degraus, adiamento por distância e restauração ao remover esponja |
| Física da Lava | Decaimento `15 -> 11 -> 7 -> 3`, queda vertical em `14`, retenção da fonte, drenagem ao quebrar fonte e absorção por esponja |
| Fronteiras entre Chunks | Propagação contínua nas bordas `x = 63 <-> 64`, `z = 63 <-> 64` e quadrantes negativos `-1 <-> 0`, com atualização de `waterData`/`lavaData` e `waterMesh`/`lavaMesh` adjacentes |
| Renderização / Geometria de Fluido | Paridade exata de vértices (`position`, `normal`, `uv`), `drawRange` e `boundingBox` entre buffer reutilizado *in-place* e reconstrução limpa de referência |
| Iluminação & Costura entre Chunks | Margem `2` blocos para blocos sólidos comuns, `7` para tochas/cristais e `13` para fogo/lava/portal, inclusive após quebra via histórico `lastChangePrevBlock` |
| Worker / Transparência / Memória | Saída determinística de `generateAndMeshChunk` (opaco, água natural, portal, tochas, cores de luz) e descarte sem vazamentos (`chunkGeometry === 0` após `dispose()`) |

---

## 5. Validação Automatizada Executada

Todos os conjuntos de testes foram executados via `npx tsx`:

- `tests/performance_diagnostics.test.ts`: **PASS (10/10)** — `ALL_PERFORMANCE_DIAGNOSTICS_UNIT_TESTS_COMPLETED`
- `tests/phase1_optimizations.test.ts`: **PASS (Phases A–D)** — `ALL PHASE A, B, C, D VALIDATION TESTS PASSED`
- `tests/phase9_optimizations.test.ts`: **PASS (6/6 + microbenchmarks)** — `ALL_PHASE9_OPTIMIZATION_TESTS_PASSED`
- `tests/phase10_optimizations.test.ts`: **PASS (6/6 + microbenchmarks)** — `ALL_PHASE10_OPTIMIZATION_TESTS_PASSED`
- TypeScript check & production build (`compile_applet` + `lint_applet` / `tsc --noEmit` + `vite build`): **PASS (0 erros)**

---

## 6. Microbenchmarks Isolados de CPU (NÃO Equivalem a FPS do Jogo)

> **Aviso metodológico**: Os números abaixo foram medidos em Node.js sob carga sintética isolada de CPU (sem renderizador WebGL ativo) e **não representam FPS real em hardware gráfico**.

| Microbenchmark Isolado | Resultado Medido |
| --- | --- |
| Simulação de Água (200 ticks com 1.000+ camadas / 800+ células estabilizadas + 50 novos drops ativos) | Scan string legado completo: `137.59 ms` vs Fronteira ativa compactada: `36.44 ms` |
| Reconstrução de Malha de Água (corpo de 40 voxels × 60 atualizações) | Novo `BufferGeometry + slice`: `15.28 ms` vs Reuso *in-place* + `drawRange`: `8.13 ms` |
| Invalidações de Borda em Quebra/Colocação de Pedra em `(10, 300, 10)` (200 edições) | `200` chunks invalidados (`1.00 chunk/edição`, redução frente a `4.00 chunks/edição` anteriores) em `5.53 ms` |

---

## 7. Arquivos Modificados e Criados

- `src/world/ModifiedBlocksIndex.ts`
- `src/world/WaterSimulator.ts`
- `src/world/ChunkManager.ts`
- `tests/phase10_optimizations.test.ts` (novo)
- `PERFORMANCE_OPTIMIZATION_PHASE10.md` (novo)

---

## 8. Artefato Final

- Pacote ZIP verificado: `storm-core-phase10-optimized.zip` (gerado sem `node_modules`, `dist`, `.git`, `.aistudio` ou arquivos `.zip`, verificado com `unzip -t -q`).
