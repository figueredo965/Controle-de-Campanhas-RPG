# 🗺️ Especificação Técnica — Tabletop Integrado (Estilo Owlbear Rodeo)

> **Documento de referência técnica e handoff para a IA Antigravity.**  
> **Público-alvo:** Agente de desenvolvimento operando no repositório **Controle de Campanhas de D&D** (Electron + TypeScript + MySQL remoto).

---

## ⚠️ Regras Arquiteturais e de Segurança Obrigatórias

1. **Autorização com Tabelas:** Antes de criar/editar arquivos, instalar pacotes ou alterar o schema MySQL, **apresente tabelas detalhadas listando todas as modificações** e aguarde autorização explícita do usuário.
2. **Sem arquivos `.js` manuais (RNF01):** Todo código fonte deve ser escrito em TypeScript (`.ts`) dentro de `src/` e compilado para `dist/`.
3. **Atenção ao Build do Renderer (`package.json`):**
   - `build:renderer` copia apenas `src/renderer/index.html` e `src/renderer/styles/theme.css`.
   - Use **apenas `import type`** ao importar contratos de `src/shared/` no Renderer.
   - Todo CSS do tabuleiro, toolbar flutuante e tokens deve residir em `src/renderer/styles/theme.css` seguindo a paleta VTT oficial (`#141414`, `#202020`, `#363636`, `#C5A15A`, `#A83232`, `#E8E4DC`, `#A0A0A0`).
4. **Atenção ao `&` no caminho da pasta:** Ao compilar via terminal, utilize `node ".\node_modules\typescript\bin\tsc" ...` diretamente em vez de `npx`.
5. **Isolamento IPC e Segurança:** Nunca acessar `fs`, `path` ou banco de dados diretamente no Renderer. Toda leitura/cópia de imagens de mapas e tokens para a pasta de dados do aplicativo (`app.getPath('userData')`) deve ocorrer via `IpcController.ts` e `preload.ts`.

---

## 1. Filosofia e Escopo Funcional (Inspirado no Owlbear Rodeo)

O **Owlbear Rodeo** se destaca por ser leve, rápido e focado no essencial da mesa sem burocracia excessiva. O tabletop integrado dentro do seu sistema (acessível diretamente como uma nova aba/módulo `tabletop` ou integrado à `SessionView`) deve oferecer:

1. **Cenas (Scenes):** Cada campanha pode ter múltiplas cenas/mapas (ex.: *Taverna do Javali*, *Caverna dos Goblins*, *Mapa Regional*).
2. **Camadas Organizadas (Layers):**
   - **Camada 0 — Mapa Base (`map`):** Imagem de fundo do cenário (PNG, JPG, WEBP) com suporte a escala e deslocamento.
   - **Camada 1 — Grade Tática (`grid`):** Sobreposição configurável (Quadrada ou Hexagonal, tamanho da célula em pixels, cor, opacidade, *snap-to-grid* opcional e escala em pés/metros — ex.: `1 quadrado = 5 ft / 1,5 m`).
   - **Camada 2 — Tokens e Miniaturas (`tokens`):** Peças arrastáveis vinculadas a **Personagens**, **Monstros/NPCs** do Bestiário ou **Marcadores Genéricos**, com aro colorido, rótulo de nome, barra discreta de PV, tamanho (`1x1`, `2x2`, `3x3`), rotação e estado de visibilidade (oculto para jogadores).
   - **Camada 3 — Desenho e Medição (`drawings` & `ruler`):** Ferramentas rápidas de régua de distância (calculando distância em ft/m conforme a grade), pincel livre, formas geométricas (cones/círculos para área de magia) e *pings* temporários no mapa.
   - **Camada 4 — Névoa de Guerra (`fog`):** Máscara escura controlada pelo `DM` com pincel/retângulo para revelar ou ocultar áreas do mapa.
3. **Controles de Câmera Estilo VTT:**
   - **Zoom suave no cursor** (roda do mouse).
   - **Pan (arrastar câmera)** com botão direito, botão do meio ou tecla `Espaço + arrastar`.
   - **Centralizar / Resetar Zoom** com um clique.

---

## 2. Escolha Tecnológica Recomendada

Para manter o build do Renderer leve, tipado e sem problemas de empacotamento no Electron:

* **Biblioteca Principal:** **`konva`** (`npm install konva` — já possui definições TypeScript nativas).
  * **Por que `konva`?** Trabalha com árvore de cena declarativa (`Stage` → `Layer` → `Group` / `Image` / `Line` / `Rect` / `Circle`), possui drag-and-drop nativo, `Transformer` para redimensionar/rotacionar tokens com facilidade, suporte a eventos de ponteiro e serialização simples.
* **Armazenamento de Arquivos de Imagem:**
  * Ao selecionar um mapa ou token local via `dialog.showOpenDialog`, o processo *Main* copia a imagem para `path.join(app.getPath('userData'), 'vtt-assets', 'maps' | 'tokens')` e salva o caminho relativo/URL segura no MySQL. Isso evita que o mapa quebre caso o usuário mova ou apague o arquivo original no computador.

---

## 3. Modelagem de Banco de Dados (MySQL Remoto)

Adicionar 2 tabelas relacionais (`InnoDB`) no `src/database/SchemaManager.ts`:

### 3.1. Tabela `vtt_scenes` (Cenas / Mapas da Campanha)

```sql
CREATE TABLE IF NOT EXISTS vtt_scenes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  campaign_id INT NOT NULL,
  name VARCHAR(120) NOT NULL,
  map_image_path VARCHAR(500) NULL,
  map_width INT NOT NULL DEFAULT 1920,
  map_height INT NOT NULL DEFAULT 1080,
  grid_type ENUM('SQUARE', 'HEX', 'NONE') NOT NULL DEFAULT 'SQUARE',
  grid_size_px INT NOT NULL DEFAULT 64,
  grid_color VARCHAR(20) NOT NULL DEFAULT '#C5A15A',
  grid_opacity DECIMAL(3,2) NOT NULL DEFAULT 0.35,
  snap_to_grid TINYINT(1) NOT NULL DEFAULT 1,
  cell_distance_ft INT NOT NULL DEFAULT 5,
  fog_enabled TINYINT(1) NOT NULL DEFAULT 0,
  fog_data_json LONGTEXT NULL,
  drawings_json LONGTEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_vtt_scenes_campaign
    FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### 3.2. Tabela `vtt_tokens` (Tokens Posicionados na Cena)

```sql
CREATE TABLE IF NOT EXISTS vtt_tokens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  scene_id INT NOT NULL,
  name VARCHAR(120) NOT NULL,
  token_type ENUM('CHARACTER', 'MONSTER', 'NPC', 'PROP') NOT NULL DEFAULT 'PROP',
  reference_id INT NULL,
  image_path VARCHAR(500) NULL,
  x DOUBLE NOT NULL DEFAULT 128,
  y DOUBLE NOT NULL DEFAULT 128,
  size_cells INT NOT NULL DEFAULT 1,
  rotation DOUBLE NOT NULL DEFAULT 0,
  ring_color VARCHAR(20) NOT NULL DEFAULT '#C5A15A',
  is_hidden TINYINT(1) NOT NULL DEFAULT 0,
  hp_current INT NULL,
  hp_max INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_vtt_tokens_scene
    FOREIGN KEY (scene_id) REFERENCES vtt_scenes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

---

## 4. Contratos Compartilhados (`src/shared/types.ts` e `ipcChannels.ts`)

### 4.1. Tipos em `src/shared/types.ts`

```typescript
export type VttGridType = 'SQUARE' | 'HEX' | 'NONE';
export type VttTokenType = 'CHARACTER' | 'MONSTER' | 'NPC' | 'PROP';
export type VttToolMode = 'SELECT' | 'PAN' | 'RULER' | 'DRAW' | 'AREA' | 'FOG_REVEAL' | 'FOG_HIDE' | 'PING';

export interface VttSceneDTO {
  id: number;
  campaignId: number;
  name: string;
  mapImagePath: string | null;
  mapWidth: number;
  mapHeight: number;
  gridType: VttGridType;
  gridSizePx: number;
  gridColor: string;
  gridOpacity: number;
  snapToGrid: boolean;
  cellDistanceFt: number;
  fogEnabled: boolean;
  fogDataJson: string | null;
  drawingsJson: string | null;
  isActive: boolean;
}

export interface VttTokenDTO {
  id: number;
  sceneId: number;
  name: string;
  tokenType: VttTokenType;
  referenceId: number | null;
  imagePath: string | null;
  x: number;
  y: number;
  sizeCells: number;
  rotation: number;
  ringColor: string;
  isHidden: boolean;
  hpCurrent: number | null;
  hpMax: number | null;
}
```

### 4.2. Canais IPC em `src/shared/ipcChannels.ts`

```typescript
VTT_LIST_SCENES: 'vtt:list-scenes',
VTT_CREATE_SCENE: 'vtt:create-scene',
VTT_UPDATE_SCENE: 'vtt:update-scene',
VTT_DELETE_SCENE: 'vtt:delete-scene',
VTT_SET_ACTIVE_SCENE: 'vtt:set-active-scene',
VTT_LIST_TOKENS: 'vtt:list-tokens',
VTT_CREATE_TOKEN: 'vtt:create-token',
VTT_UPDATE_TOKEN: 'vtt:update-token',
VTT_DELETE_TOKEN: 'vtt:delete-token',
VTT_IMPORT_IMAGE_ASSET: 'vtt:import-image-asset',
```

---

## 5. Arquitetura dos Componentes no Renderer (`src/renderer/`)

### 5.1. Motor de Canvas (`src/renderer/components/VttCanvasBoard.ts`)
Encapsula toda a lógica do **Konva.js**, mantendo o estado visual sincronizado e desacoplado do DOM:

* **`Stage`:** Ocupa 100% do container central do VTT com `ResizeObserver` automático.
* **5 `Konva.Layer` em ordem fixa:**
  1. `mapLayer`: Renderiza a imagem do mapa e ajusta a câmera inicial para enquadrar a cena.
  2. `gridLayer`: Desenha linhas de grade quadrada (`SQUARE`) ou hexagonal (`HEX`) com base em `gridSizePx`, `gridColor` e `gridOpacity` (`listening: false` para não bloquear cliques).
  3. `drawingsLayer`: Renderiza traços livres, formas de área de magia (círculo de 20 ft para *Bola de Fogo*, cone de 15 ft para *Mãos Flamejantes*) e a **Régua de Medição** em tempo real (`Math.round(distPx / gridSizePx) * cellDistanceFt`).
  4. `tokensLayer`: Renderiza cada token como um `Konva.Group` contendo:
     - Círculo de recorte com a imagem do token (ou iniciais + cor caso não tenha imagem).
     - Aro externo colorido (`ringColor`) e indicador de seleção.
     - Barra discreta de PV (quando `hpMax > 0`).
     - Rótulo de nome abaixo do token.
     - Evento `dragend`: calcula posição final (aplicando *snap-to-grid* se `snapToGrid === true`) e dispara callback `onTokenMoved(tokenId, newX, newY)`.
  5. `fogLayer`: Máscara escura (`#0A0A0A` com opacidade `0.95` para `PLAYER` e `0.55` semi-transparente para `DM`, permitindo ao Mestre enxergar por baixo da névoa).

### 5.2. View Principal (`src/renderer/views/TabletopView.ts`)
Interface inspirada na estética limpa do Owlbear Rodeo:

* **Barra Superior Compacta da Mesa:**
  - Seletor de **Cena Ativa** + botão `+ Nova Cena` (`DM`).
  - Configurações rápidas da grade (`Tipo`, `Tamanho px`, `Snap`, `Névoa On/Off`).
  - Controles de Zoom (`-`, `100%`, `+`, `Enquadrar Mapa`).
* **Dock Flutuante de Ferramentas (Esquerda, estilo Owlbear):**
  - `Selecionar / Mover` (`V`)
  - `Mover Câmera / Pan` (`H`)
  - `Régua de Distância` (`R`)
  - `Área de Magia` (`A` — Círculo, Cone, Linha, Cubo)
  - `Desenho Livre` (`D`)
  - `Névoa de Guerra` (`F` — Revelar / Ocultar, exclusivo `DM`)
  - `Ping no Mapa` (`P` — Pulso visual temporário para apontar algo)
* **Gaveta Lateral de Tokens (Direita / Recolhível):**
  - **Tokens da Campanha:** Lista automática dos **Personagens** e **Monstros/NPCs** já cadastrados no banco — basta clicar em `+ Colocar no Mapa` para instanciar o token na cena.
  - **Tokens Customizados / Marcadores:** Upload rápido de imagem PNG/JPG ou criação de marcador colorido.
  - **Inspetor Rápido do Token Selecionado:** Editar nome, tamanho (`1x1` a `4x4`), cor do aro, PV rápido (`-1`/`+1`), visibilidade (`Oculto dos Jogadores`) e remover da cena.

---

## 6. Regras de Permissão (`DM` vs `PLAYER`)

| Funcionalidade | Mestre (`DM`) | Jogador (`PLAYER`) |
|---|---|---|
| Criar, editar, excluir e alternar Cenas/Mapas | Sim | Não (visualiza a cena ativa) |
| Configurar grade e Névoa de Guerra | Sim (vê sob a névoa com opacidade 55%) | Não (névoa 100% opaca) |
| Adicionar ou excluir qualquer Token | Sim | Não (apenas move tokens dos seus personagens) |
| Mover Tokens | Todos os tokens (incluindo ocultos) | Apenas tokens vinculados aos seus personagens |
| Ver Tokens marcados como `isHidden = true` | Sim (com opacidade reduzida) | Não (não são renderizados) |
| Usar Régua, Área de Magia e Ping | Sim | Sim |

---

## 7. Roteiro de Implementação Sugerido (Para Orquestração em Sprints)

1. **Fase 1 (Banco, Modelos e IPC):**
   - Criar `vtt_scenes` e `vtt_tokens` no `SchemaManager.ts`.
   - Criar `VttRepository.ts` com queries parametrizadas e ownership validation (`DM` vs `PLAYER`).
   - Adicionar canais `VTT_*` em `ipcChannels.ts`, handlers em `IpcController.ts` (incluindo cópia segura de imagens para `userData/vtt-assets`) e ponte em `preload.ts`.
2. **Fase 2 (Motor Konva.js e `VttCanvasBoard.ts`):**
   - Instalar `konva` (`npm install konva`).
   - Implementar `VttCanvasBoard.ts` com as 5 camadas, zoom/pan suave, régua em pés/metros, formas de área de magia e névoa de guerra.
3. **Fase 3 (`TabletopView.ts`, Dock Flutuante e Integração no Menu):**
   - Adicionar item `Mesa / VTT` (`tabletop`) na navegação lateral (`index.html` e `app.ts`).
   - Implementar `TabletopView.ts` com dock flutuante estilo Owlbear, gaveta de tokens sincronizada com Personagens/Bestiário e testes unitários em `runAllTests.ts`.