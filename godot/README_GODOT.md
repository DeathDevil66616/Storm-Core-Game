# Voxel Craft 3D - Conversão para Godot 4

Este diretório contém a conversão completa da arquitetura do projeto para a engine **Godot 4 (GDScript)**.

---

## 📁 Estrutura de Arquivos

- `project.godot`: Configuração do projeto Godot 4.3 (configurações de janela, renderizador Forward+, mapeamento de ações de teclado e mouse).
- `scenes/Main.tscn`: Cena principal com iluminação dinâmica (`DirectionalLight3D`), céu procedural (`WorldEnvironment`), gerenciador de chunks (`ChunkManager`), HUD CanvasLayer e jogador (`CharacterBody3D`).
- `scenes/HUD.tscn`: Interface gráfica com mira central, Hotbar com 9 slots, indicador numérico e moldura de seleção, painel de debug (FPS, posição e bloco mirado) e modal de Inventário Criativo completo.
- `scripts/BlockRegistry.gd`: Registro central de blocos com identificadores canônicos (`sc:grass`, `sc:dirt`, `sc:stone`, `sc:bedrock`, minérios, madeiras, folhagens), índices de textura, solidez e transparência.
- `scripts/TextureAtlas.gd`: Gerador procedural em tempo de execução de atlas de texturas em pixel art 16x16 com filtragem Nearest, materiais com rugosidade realista e mapeamento de cores de blocos.
- `scripts/WorldGenerator.gd`: Geração de terreno procedural com relevo ondulado natural, veios subterrâneos de minérios (carvão, ferro, ouro, diamante), árvores de carvalho procedurais (troncos e copas de folhas) e praias/água.
- `scripts/Chunk.gd`: Geração de malha 3D (`SurfaceTool`) com culling de faces ocultas (apenas faces expostas ao ar são renderizadas), texturização UV mapeada no atlas e geração automática de colisões trimesh (`ConcavePolygonShape3D`).
- `scripts/ChunkManager.gd`: Gestor de raio de chunks em volta do jogador, atualização de blocos destruídos/colocados e recálculo dinâmico de chunks vizinhos na fronteira.
- `scripts/PlayerController.gd`: Movimentação completa em primeira pessoa (WASD, pulo, corrida com Shift, gravidade, captura de mouse, raycast de mira com identificação do bloco mirado, quebra e colocação de blocos com verificação de colisão AABB).
- `scripts/HUD.gd`: Controlador da interface gráfica, seleção de hotbar (teclas 1-9 ou scroll do mouse) e modal de inventário criativo acessado pela tecla `E`.

---

## 🎮 Controles

| Ação | Tecla / Botão |
| :--- | :--- |
| **Mover** | W, A, S, D |
| **Pular** | Barra de Espaço |
| **Correr** | Shift Esquerdo |
| **Quebrar Bloco** | Botão Esquerdo do Mouse |
| **Colocar Bloco** | Botão Direito do Mouse |
| **Selecionar Slot da Barra** | Teclas 1 a 9 ou Roda do Mouse (Scroll) |
| **Abrir/Fechar Inventário** | Tecla E |
| **Liberar/Capturar Cursor**| Esc (Escape) |

---

## 🚀 Como Executar no Godot 4

1. Abra o **Godot 4.x**.
2. Clique em **Import** (Importar).
3. Selecione a pasta `godot/` deste projeto (onde está o arquivo `project.godot`).
4. Clique em **Import & Edit**.
5. Pressione **F5** (ou o botão Play no canto superior direito) para rodar o jogo!
