# STORM CORE — PERFORMANCE OPTIMIZATION PHASE 12

**MEMORY MANAGEMENT, RESOURCE LIFECYCLE & LEAK PREVENTION**

---

## 1. Resumo Executivo

A Fase 12 concluiu a auditoria e o fechamento arquitetural completo do ciclo de vida de memória do **Storm Core** em RAM, `TypedArray`/`ArrayBuffer`, cache de estruturas de mundo/personagem/cabelo, workers e objetos GPU do Three.js (`BufferGeometry`, `Material`, `Texture`, `WebGLRenderTarget`), prevenindo crescimento progressivo durante sessões longas e eliminações prematuras ou vazamentos entre desmontagens de cena, recargas e trocas de mundo/seed.

**Garantia estrita de paridade visual e funcional:** Nenhuma configuração de qualidade gráfica, resolução de sombras/texturas, alcance de visão (*render distance*), densidade de vegetação/cabelo/partículas, física ou fidelidade de simulação de fluidos foi reduzida. Toda redução de consumo e prevenção de vazamento decorre exclusivamente de contagem de referência em ativos compartilhados, isolamento de posse em ativos individuais, limites LRU com descarte explícito e limpeza determinística em *unmount*, troca de seed/mundo e `dispose()`.

---

## 2. Auditoria Completa do Ciclo de Vida de Recursos

A inspeção sistemática do código-fonte identificou cinco classes reais de risco de ciclo de vida, retenção e vazamento:

1. **Recursos compartilhados sem contagem de referência (*use-after-dispose* ou vazamento na desmontagem)**:
   - `TextureAtlas` (`getAtlasTexture`): múltiplos consumidores (`ChunkManager`, `BlockBreakParticles`, `FirstPersonHand`, `MainMenuScene`) compartilhavam o singleton sem contagem de concessões e sem proteção no descarte.
   - `realSmokeShader` (`getSharedSmokeNoiseTexture`, `getSharedSmokePlaneGeometry`): compartilhados entre `PlacedTorchLights`, `LavaVolcanicEffects` e `CampfireMesh3D` sem *refcounting*.
   - `cloudNoise` (`getCloudNoise3D` e grades incrementais `IncrementalCloudGrid`): criados e descartados sem acompanhamento de múltiplos assinantes no ciclo `StrictMode` / troca de cena.
   - `WeatherSystem` (`roofTexture` + `roofCache`): mantidos no singleton sem liberação automática quando nenhum consumidor de precipitação permanecia montado.
   - `CampfireMesh3D` / `TentMesh3D` + `Environment/Materials` + `Environment/AssetFactory`: pacotes compartilhados entre `MainMenuScene`, `PlacedCampStructures` e `EnvironmentInstancedRenderer` sem contagem de referência e sem limitação de descarte seguro ao encerrar todas as instâncias.
2. **Descarte prematuro / dupla posse sobre recurso em cache compartilhado**:
   - `FirstPersonHand.tsx` obtinha geometrias em `getCulledBoxShellGeometry(...)` (do cache global `CharacterProceduralTextures`) e executava `.dispose()` direto no `useEffect` de desmontagem, invalidando instâncias ainda referenciadas em cache ou por personagens ativos.
3. **Caches globais e estruturas de histórico sem teto ou invalidação por seed/mundo**:
   - `CharacterProceduralTextures.ts`: `geometryCache` e `textureCache` acumulavam variantes infinitamente sem política LRU nem `.dispose()` de evicção.
   - `VoxelHairCommons.tsx`: `hairCardTextureCache`, `voxelFiberTextureCache`, `normalScaleCache`, `hairLambertMaterialCache`, `shavedScalpTextureCache` cresciam indefinidamente.
   - `ProceduralHairSystem.ts`: 12 mapas globais (5 de texturas + 7 de geometrias) cresciam sem teto ou evicção controlada.
   - `PlacedTorchLights.tsx`: `_infernoChunkFireCache` crescia indefinidamente por chunks visitados e não invalidava ao trocar `worldId`, `seed` ou configuração de geração.
   - `ModifiedBlocksIndex.ts`: `worldCache` retinha mundos antigos indefinidamente na troca de mundos e `lastChangePrevBlock` crescia sem teto após milhares de edições.
   - `WaterSimulator.ts`: `fluidProcBlockCache` não invalidava em mudanças de seed.
   - `chunkWorker.ts`: `cancelledReqs` crescia monotonicamente ao longo da sessão quando muitas requisições eram canceladas.
4. **Retenção pós-`dispose` em workers, chunks, filas e UI**:
   - `ChunkManager.ts`: `disposeChunkMeshes` não zerava referências `waterData`, `lavaData`, `activeTask`, `queuedTask`, `activeReqId`, `boundingBox`, `boundingSphere`; `finalizeChunk` mantinha temporariamente referências `resolved.data`; buffers scratch de fluidos (`fluidPosBuffer`, `fluidNormBuffer`, `fluidUvBuffer`, `fluidColorBuffer`, `fluidLightBuffer`, `fluidIndexBuffer`) nunca encolhiam após picos; `waterMaterial.map` e materiais internos não tinham descarte/rastreamento completo; `worker.onmessage`/`worker.onerror` não eram destacados antes de `terminate()`.
   - `PlayerController.tsx`: `frameMods`, `blockCache`, `heightCache` e `PlayerEnvironmentScanner` retinham mapas de blocos modificados do mundo anterior após desmontagem.
   - `VolumetricClouds.tsx`: quad mesh e refs de `WebGLRenderTarget` não zeravam/descartavam completamente em `unmount`.
   - `MainMenuScene.tsx`: listeners `webglcontextlost`/`webglcontextrestored` adicionados no canvas não possuíam limpeza garantida via ref ao desmontar.
5. **Diagnóstico de vazamento cego para materiais, workers e tendência contínua**:
   - `WebGLDiagnostics.ts` e `PerformanceProfiler.ts` não rastreavam ciclos de criação/descarte de `materials` nem `workers`, e não forneciam avaliação automática de tendência monotônica ou inconsistência entre tarefas pendentes e pool encerrado.

---

## 3. Gerenciamento de Geometrias e Buffers (`BufferGeometry`, `BufferAttribute`, `TypedArray`)

- **Separação estrita entre posse isolada e compartilhamento**:
  - `src/character/CharacterProceduralTextures.ts`: adicionada `createOwnedCulledBoxShellGeometry(...)` para consumidores que assumem descarte próprio no unmount (aplicada a `fpArmGeos` em `src/components/FirstPersonHand.tsx`), impedindo que `dispose()` da mão em 1ª pessoa corrompa entradas do cache compartilhado `getCulledBoxShellGeometry(...)`.
  - Mantido reaproveitamento *in-place* de buffers de malha de água/lava em `ChunkManager.ts` com encolhimento controlado dos scratch buffers (`shrinkFluidScratchBuffers()`) durante `dispose()` e evicção completa de chunks (`disposeChunkMeshes()` zera `waterData`, `lavaData`, `activeTask`, `queuedTask`, `activeReqId`, `boundingBox`, `boundingSphere`).
- **Prevenção de retenção pós-transferência**:
  - Em `ChunkManager.ts`, após `finalizeChunk` concluir a construção da malha a partir dos `Transferable` recebidos do worker, `resolved.data = null as any` libera imediatamente a referência ao payload concluído na fila de finalização.
- **Limites LRU em geometrias procedurais de personagem e cabelo**:
  - `CharacterProceduralTextures.ts`: `geometryCache` limitado a `MAX_GEOMETRY_CACHE = 96`, chamando `.dispose()` na entrada mais antiga ao atingir o limite.
  - `ProceduralHairSystem.ts`: 7 caches geométricos (`boxGeometryCache`, `planeGeometryCache`, `curvedRibbonCache`, `polygonalBraidCache`, `hairCardCluster10Cache`, `blockHairCardWrapCache`, `fullHeadMantleCache`) limitados por mapa a `MAX_PROCEDURAL_HAIR_GEOMS = 96` com `.dispose()` automático na evicção e helper `disposeProceduralHairCaches()`.

---

## 4. Materiais, Texturas e Shader Resources

Todas as fontes compartilhadas de textura, geometria auxiliar e material passam a operar por contrato `acquire*()` / `release*()`, descartando o recurso GPU apenas quando o último consumidor ativo libera sua concessão (`refCount === 0`):

| Módulo / Recurso | API de Ciclo de Vida | Consumidores Pareados em Unmount |
| --- | --- | --- |
| `src/world/TextureAtlas.ts` | `acquireTerrainAtlasTexture` / `releaseTerrainAtlasTexture` / `getTerrainAtlasRefCount` | `ChunkManager`, `BlockBreakParticles`, `FirstPersonHand`, `MainMenuScene` |
| `src/utils/realSmokeShader.ts` | `acquireSharedSmokeNoiseTexture` / `releaseSharedSmokeNoiseTexture`, `acquireSharedSmokePlaneGeometry` / `releaseSharedSmokePlaneGeometry` | `PlacedTorchLights`, `LavaVolcanicEffects`, `CampfireMesh3D` |
| `src/utils/cloudNoise.ts` | `acquireCloudNoise3D` / `releaseCloudNoise3D` (limpa grids incrementais em refCount 0) | `VolumetricClouds` |
| `src/world/WeatherSystem.ts` | `acquireRoofHeightTexture` / `releaseRoofHeightTexture` (descarta RT/DataTexture e `roofCache` em refCount 0) | `WeatherPrecipitation` |
| `src/components/world/CampfireMesh3D.tsx` | `acquireSharedCampfireAssets` / `releaseSharedCampfireAssets` | `PlacedCampStructures`, `CampfireMesh3D` isolado |
| `src/components/world/TentMesh3D.tsx` | `acquireSharedTentAssets` / `releaseSharedTentAssets` | `PlacedCampStructures`, `TentMesh3D` isolado |
| `src/environment/core/Materials.ts` | `acquireEnvironmentMaterials` / `releaseEnvironmentMaterials` | `EnvironmentInstancedRenderer` |
| `src/environment/core/AssetFactory.ts` | `acquireCompiledEnvironmentAssets` / `releaseCompiledEnvironmentAssets` (limpa caches de blueprint compilado em refCount 0) | `EnvironmentInstancedRenderer` |

Além disso:
- `ChunkManager.ts` agora descarta explicitamente `this.waterMaterial.map` (`waterTex.dispose()`, `this.waterMaterial.map = null`) e contabiliza os 7 materiais próprios (`chunk`, `terrain`, `foliage`, `water`, `lava`, `portal`, `lodChunk`) no ciclo criação -> `dispose()`.
- `EnvironmentInstancedRenderer.tsx` limpa `descriptorCache` local e libera `Materials` + `AssetFactory` no cleanup de `unmount`.

---

## 5. Render Targets, Shaders e Recursos WebGL Auxiliares

- `VolumetricClouds.tsx`: descarta geometria e shader material da malha fullscreen e zera explicitamente as referências de render targets no cleanup de desmontagem, além de parear `acquireCloudNoise3D` / `releaseCloudNoise3D` de forma segura sob `React.StrictMode`.
- `MainMenuScene.tsx`: armazena `canvasCleanupRef` para desacoplar `webglcontextlost` / `webglcontextrestored` na desmontagem do componente e libera sua concessão do `TextureAtlas`.
- `WebGLDiagnostics.ts`: contabiliza `renderTargets`, `geometries`, `textures`, `materials` e `workers` com histórico ativo/descartado e detector específico `excessive_active_render_targets`.

---

## 6. Ciclo de Vida de Chunks, Iluminação, Vegetação, Água e Lava

- **`ChunkManager.ts`**:
  - `disposeChunkMeshes()` anula `waterData`, `lavaData`, `activeTask`, `queuedTask`, `activeReqId`, `boundingBox` e `boundingSphere`.
  - `dispose()` esvazia filas de geração, pendentes, finalização e chunks em cache, encolhe buffers scratch de fluidos, redefine `waterSimulator` e `lavaSimulator`, descarta `waterMaterial.map`, libera concessão do `TextureAtlas` e zera telemetria de workers no `PerformanceProfiler`.
- **`WaterSimulator.ts`**:
  - Registra listener de troca de seed (`registerSeedChangeListener`) limpando `fluidProcBlockCache`.
- **`PlacedTorchLights.tsx`**:
  - `_infernoChunkFireCache` recebe limite LRU `MAX_INFERNO_CHUNK_FIRE_CACHE = 256` e é limpo em mudanças de `seed`, `worldGenConfig` e `worldId` / cleanup; também limpa `fireAges` e `naturalFires` ao desmontar e libera concessões de `realSmokeShader`.

---

## 7. Workers, Mensagens e Memória Transferível

- **`ChunkManager.ts`**:
  - Desanexa `worker.onmessage = null` e `worker.onerror = null` antes de `worker.terminate()` para evitar retenção de closures durante desmontagem.
  - Registra criação e término real de cada worker (`PerformanceProfiler.recordResourceCreated('workers')` / `recordResourceDisposed('workers')`) e redefine o estado do pool (`workerCount: 0, queuedTasks: 0, resolvingTasks: 0`) em `dispose()`.
  - Remove a referência `resolved.data` imediatamente após `finalizeChunk()` concluir, liberando `ArrayBuffer`s já carregados nos VBOs da GPU.
- **`chunkWorker.ts`**:
  - Substitui crescimento ilimitado de `cancelledReqs` por `markReqCancelled(reqId)` com janela limitada (`MAX_CANCELLED_REQS = 2048`), impedindo acúmulo indefinido em sessões com muitos cancelamentos de chunks.

---

## 8. Política de Caches, Retenção e Invalidação

| Cache | Política Implementada | Limite / Gatilho de Limpeza | Descarte Explícito |
| --- | --- | --- | --- |
| `CharacterProceduralTextures.geometryCache` | LRU | `96` entradas | `.dispose()` |
| `CharacterProceduralTextures.textureCache` | LRU | `96` entradas | `.dispose()` |
| `VoxelHairCommons` (5 caches) | LRU | `48` texturas / `32` normalScale / `96` lambertMat | `.dispose()` |
| `ProceduralHairSystem` (12 mapas) | LRU por mapa | `48` por mapa de textura / `96` por mapa geométrico | `.dispose()` |
| `PlacedTorchLights._infernoChunkFireCache` | LRU + Invalidação | `256` chunks + `seed` / `worldGenConfig` / `worldId` | `clear()` |
| `ModifiedBlocksIndex.worldCache` | LRU por mundo | `MAX_CACHED_WORLDS = 2` | Evicção de mundo antigo |
| `ModifiedBlocksIndex.lastChangePrevBlock` | Limite circular | `MAX_PREV_BLOCK_HISTORY = 2048` | Remoção FIFO |
| `chunkWorker.cancelledReqs` | Limite FIFO | `MAX_CANCELLED_REQS = 2048` | Remoção da chave mais antiga |
| `PlayerController` caches & `frameMods` | Invalidação + Unmount | `seed` / `worldGenConfig` / `onColumnModified(null)` / `unmount` | `clearPlayerControllerCaches()` |

*(Nota técnica encontrada e corrigida durante os testes: em `PlayerController.tsx`, os registros `registerWorldGenConfigListener` e `registerSeedChangeListener`, cujo registro invoca o callback sincronamente, foram posicionados logo após a inicialização de `export const PlayerEnvironmentScanner = new IncrementalPlayerEnvironmentScannerImpl()`, eliminando erro TDZ em importação direta de módulo.)*

---

## 9. Preservação de Qualidade Visual, Conteúdo e Funcionalidades

- **Distância de renderização e LOD**: intactos (`ChunkManager` preserva exatamente os raios de carregamento e geração de LOD).
- **Resolução e detalhe de shaders/texturas**: intactos (`TextureAtlas`, mapas normais/rugosidade/AO de cabelo `256x256`, fumaça `128x128`, ruído 3D de nuvens e cobertura de teto da chuva inalterados).
- **Simulação e física**: `WaterSimulator`, `LavaSimulator`, `PlayerEnvironmentScanner` e colisão mantêm exatamente os mesmos passos, fórmulas e limites; nenhuma amostragem foi degradada.
- **Compatibilidade retroativa de diagnósticos**: a adição de `materials` e `workers` manteve `activeGraphicsResources` compatível com as expectativas dos testes de diagnóstico anteriores (`geometries + textures + renderTargets + bufferPools`).

---

## 10. Ferramentas e Indicadores de Monitoramento de Vazamentos

- **`src/utils/WebGLDiagnostics.ts` & `src/utils/PerformanceProfiler.ts`**:
  - `MemorySnapshot.resourcesByType` expandido com `materials` e `workers` (`created`, `disposed`, `active`).
  - Novos métodos `PerformanceProfiler.recordMemoryTrendSample()` e `PerformanceProfiler.getMemoryLeakDiagnostics()` (tipo exportado `MemoryLeakDiagnostics`) avaliam sem bloqueio:
    - `undisposedResources`: contagem ativa por tipo + total;
    - `rendererMismatch`: divergência entre contagem rastreada e `renderer.info.memory` (quando contexto WebGL está ativo);
    - `workerConsistency`: detecção de tarefas pendentes órfãs (`queuedTasks > 0 || resolvingTasks > 0` com `workerCount === 0` -> `orphaned_pending_worker_tasks`);
    - `excessiveActiveRenderTargets`: alerta quando `renderTargets.active > 8` (`excessive_active_render_targets`);
    - `growthTrend`: rastreamento de crescimento monotônico sustentado em amostras (`sustained_monotonic_buffer_growth`).

---

## 11. Resultados Reais Obtidos na Verificação Automatizada (Node.js)

**Transparência estrita sobre origem das métricas:** Os testes abaixo foram executados em **ambiente Node.js headless** (com mock leve de canvas 2D e fábrica controlada de workers para validar ciclos reais de API, refcounting, evicção LRU, descarte `dispose()` e detecção de anomalias). Métricas de browser real (consumo efetivo de VRAM no driver WebGL2, heap V8 após GC do navegador, tempo real de quadro no hardware do usuário) permanecem **`UNAVAILABLE`** / **`GPU_TIMING_UNAVAILABLE`** até execução interativa em navegador com WebGL2 habilitado.

| Suíte de Verificação | Comando / Escopo | Status Real | Métricas / Evidências Observadas |
| --- | --- | --- | --- |
| Compilação Produção (`vite build`) | `compile_applet` | **PASS** | `Build succeeded - the applet is compiled` (`MEASURED` local build) |
| Checagem de Tipos (`tsc --noEmit`) | `lint_applet` | **PASS** | `0` erros TypeScript |
| Diagnóstico Base (`performance_diagnostics.test.ts`) | 10 testes de profiler/WebGL2/memória | **PASS (10/10)** | Self-overhead médio `0.0030 ms/frame` em 1.500 frames (`MEASURED` CPU Node) |
| Fase 1 (`phase1_optimizations.test.ts`) | Clima, worker halo, scanner, invalidação | **PASS (4/4 blocos)** | Todas as validações funcionais e invalidação seletiva (`1 / 2 / 4` chunks) aprovadas |
| Fase 9 (`phase9_optimizations.test.ts`) | Zero-alloc, determinismo worker, buckets, ring buffer | **PASS (6/6)** | Equidade exata e microbenchmarks CPU aprovados (`MEASURED` CPU Node) |
| Fase 10 (`phase10_optimizations.test.ts`) | Simulação incremental água/lava e reuse VBO | **PASS (6/6)** | Conservação de fluido, reuse in-place e bordas de chunk aprovados |
| Fase 11 (`phase11_optimizations.test.ts`) | Batching, instancing, compactação, índice portal | **PASS (6/6)** | Draw-call objects estruturas `2700 -> 14`, swap-remove partículas e portal index aprovados |
| Fase 12 (`phase12_optimizations.test.ts`) | Refcounting, posse isolada, LRU, 12x ChunkManager dispose, leak diag | **PASS (5/5 grupos)** | Verificações reais de execução detalhadas abaixo |

### Detalhamento dos 5 Grupos da Suíte Fase 12 (`tests/phase12_optimizations.test.ts`):
1. **Shared Resource Refcounting**: validado em `TextureAtlas`, `realSmokeShader` (ruído + plano), `cloudNoise3D`, `WeatherSystem.roofTexture`, `CampfireMesh3D`, `TentMesh3D`, `Environment/Materials` e `Environment/AssetFactory` — descarte só ocorre em `refCount === 0` (`MEASURED` em Node).
2. **FirstPersonHand Ownership & Character/Hair LRU**: `createOwnedCulledBoxShellGeometry(...).dispose()` descarta a cópia isolada sem afetar o cache compartilhado; caches de `CharacterProceduralTextures` estabilizam em `96/96`, `VoxelHairCommons` em `48/48` e `ProceduralHairSystem` com descarte real via listener `dispose` nas entradas evictadas (`MEASURED` em Node).
3. **World Switch Bounds & Seed Invalidation**: `ModifiedBlocksIndex` mantém `<= 2` mundos em cache após 6 mundos e `<= 2048` entradas em `lastChangePrevBlock` após 2.600 edições; `clearPlayerControllerCaches()` libera `frameMods` e zera caches de bloco/altura (`MEASURED` em Node).
4. **12 Ciclos Completos `ChunkManager` Create -> Populate -> `dispose()`**: após todos os 12 ciclos, `measuredEngineBuffersBytes === 0`, `active === 0` para `geometries`, `textures`, `renderTargets`, `materials` e `workers`, `waterMaterial.map === null`, `getTerrainAtlasRefCount() === 0`, todos os workers encerrados com `onmessage === null && onerror === null` e `PerformanceProfiler.getMemoryLeakDiagnostics().status === 'CLEAN'` (`MEASURED` ciclo API em Node).
5. **Detecção de Anomalias (`PerformanceProfiler.getMemoryLeakDiagnostics`)**: detectou corretamente `orphaned_pending_worker_tasks`, `excessive_active_render_targets` e `sustained_monotonic_buffer_growth` quando simulados propositalmente (`MEASURED` em Node).

- **Telemetria de VRAM real do driver WebGL / Heap Chrome pós-sessão longa**: `UNAVAILABLE` (fora de navegador com GPU ativa).
- **Timers de passagens GPU (`EXT_disjoint_timer_query_webgl2`)**: `GPU_TIMING_UNAVAILABLE` em ambiente Node headless.

---

## 12. Riscos Remanescentes e Limitações Conhecidas

1. **Validação em Sessão Prolongada no Navegador**: a retenção real de objetos WebGL internos de drivers específicos (Chrome/ANGLE/Metal/Vulkan) e o perfil exato do Garbage Collector do V8 sob alternância repetida menu <-> mundo precisam ser confirmados em execução real com o overlay/API de diagnóstico (`PerformanceProfiler.getMemoryLeakDiagnostics()`).
2. **Limpeza Condicional à Execução do `useEffect` Unmount**: todo o pareamento `acquire*` / `release*` dos componentes React Three Fiber presume montagem e desmontagem padrão no ciclo React (incluindo montagem dupla do `StrictMode`).

---

## 13. Conclusão e Prontidão Final

Todas as 12 fases da arquitetura de diagnóstico e otimização de performance do **Storm Core** estão implementadas, integradas, compilando sem erros (`vite build` e `tsc --noEmit` limpos) e validadas nas 6 suítes automatizadas de regressão e ciclo de vida (`performance_diagnostics`, `phase1`, `phase9`, `phase10`, `phase11`, `phase12`). O pacote final entregue (`storm-core-phase12-optimized.zip`) encontra-se pronto para implantação e testes de campo em hardware/navegador alvo.
