# 📋 Plano de Sprints e Orquestração — Controle de Campanhas de D&D

> **Documento de handoff para a próxima sessão de IA.**  
> Leia este arquivo junto com [Agentes.txt](./Agentes.txt), [requisitos_do_projeto_d&d.txt](./requisitos_do_projeto_d&d.txt), [README.md](./README.md), [docs/integracao-audio-spec.md](./docs/integracao-audio-spec.md) e [docs/integracao-vtt-owlbear-spec.md](./docs/integracao-vtt-owlbear-spec.md) antes de iniciar qualquer tarefa.

---

## ⚠️ Regras Obrigatórias do Usuário (NUNCA QUEBRAR)

1. **Autorização com Tabelas:** Sempre que for fazer alterações no projeto (editar/criar arquivos, rodar instalações ou commits), **peça autorização antes apresentando tabelas mostrando exatamente o que vai mudar**.
2. **Sigilo do `.env`:** O arquivo `.env` contém credenciais reais do MySQL remoto (e chaves de API). **Nunca** faça commit do `.env`, **nunca** o remova do `.gitignore` e **nunca** exiba senhas ou tokens em respostas/logs.
3. **Sem arquivos `.js` manuais (RNF01):** Todo código fonte deve ser escrito em TypeScript (`.ts`) dentro de `src/` e compilado para `dist/`.

---

## ✅ Decisões Confirmadas pelo Usuário

| Tema | Definição Confirmada |
|---|---|
| **Banco de Dados** | **MySQL remoto** usando as credenciais configuradas no `.env` (prevalece sobre a menção de SQLite no RNF03) |
| **Autenticação** | **Haverá tela de Login e Cadastro** (`users` com hash `bcryptjs`, nunca texto puro) |
| **API de Notificações (RF10)** | **WhatsApp** (`WhatsAppNotificationService` exclusivo com **CallMeBot API** por jogador e fallback de link oficial `wa.me`) |
| **Sistema de Áudio e Sonoplastia** | **Howler.js** no Renderer (trilhas locais/próprias em loop, camadas e *crossfade*) + **Freesound API** no Main via IPC (efeitos sonoros SFX sob demanda) |
| **Tabletop / VTT Integrado** | **Konva.js** no Renderer em 5 camadas estilo **Owlbear Rodeo** (`map`, `grid`, `drawings`, `tokens`, `fog`), persistência no MySQL (`vtt_scenes`, `vtt_tokens`) e assets locais em `userData/vtt-assets` |
| **Repositório GitHub** | `https://github.com/figueredo965/Controle-de-Campanhas-RPG.git` (branch `main`) |
| **Identidade Visual VTT** | Estética medieval fantástica discreta inspirada no Roll20: fundo `#141414`, painéis `#202020`, bordas `#363636`, destaque `#C5A15A`, perigo `#A83232`, texto principal `#E8E4DC`, texto secundário `#A0A0A0` |

---

## 🛠️ Ambiente Local Verificado

- **Node.js:** `v18.20.8` | **npm:** `10.8.2`
- **Dependências (`node_modules/`):** já instaladas (`electron`, `typescript`, `mysql2`, `dotenv`, `bcryptjs`, `bootstrap`, `bootstrap-icons`, `@types/*`).
- **Git portátil (`MinGit` 2.56.1):** instalado em  
  `C:\Users\bsant\AppData\Local\Microsoft\WinGet\Packages\Git.MinGit_Microsoft.Winget.Source_8wekyb3d8bbwe\cmd\git.exe`
- **Atenção ao `&` no caminho da pasta:** o diretório `Projeto de controle de campanhas de D&D` contém `&`, o que faz o `cmd.exe` quebrar chamadas via `npx` / `node_modules\.bin\*.cmd`. Para compilar via PowerShell ou scripts do `package.json`, use `node .\node_modules\typescript\bin\tsc ...` diretamente.
- **Atenção ao build do Renderer (`package.json`):** `build:renderer` copia apenas `src/renderer/index.html` e `src/renderer/styles/theme.css` para `dist/renderer/`, e `build:main` compila `src/shared/*.ts` como CommonJS depois. Por isso, manter todo CSS em `src/renderer/styles/theme.css` e usar apenas `import type` de `src/shared/` no Renderer.

---

## 👥 Equipe de Agentes (`Agentes.txt`)

1. **Orquestrador:** divide tarefas por sprints, define contratos e coordena os demais agentes.
2. **Engenheiro Back-end (Electron + TypeScript):** implementa `src/main/`, `AuthService`, integrações IPC e verificação/correção de bugs.
3. **Engenheiro Front-end (Bootstrap):** implementa toda a interface visual em Bootstrap 5 + TypeScript (`src/renderer/`).
4. **Especialista em Segurança:** audita toda a aplicação buscando cada brecha (Electron, IPC, SQL, XSS, autenticação, `.env`) e corrige diretamente.
5. **Especialista em Banco de Dados MySQL:** mantém conexão `.env`, schema relacional (`InnoDB` com FKs) e repositórios parametrizados.
6. **Especialista em APIs:** mantém e valida em rede real as APIs externas (D&D 5e, Tradução EN→PT, WhatsApp, Utilidade/Clima e Freesound API).
7. **Especialista em Regras de D&D:** valida os processos de **Mestre (DM)** e **Jogadores (Players)** e verifica o funcionamento do sistema como um todo.

---

## 📦 Estado Atual do Projeto

### Sprints 1–4 (Base Back-end, Banco, APIs e Segurança) — Concluídas
- **Contratos Compartilhados (`src/shared/`):** `types.ts`, `DndRulesHelper.ts`, `ipcChannels.ts`.
- **Modelos POO (`src/models/`):** `DomainModels.ts`.
- **Banco e Repositórios (`src/database/`, `src/repositories/`):** `DatabaseConnection.ts`, `SchemaManager.ts` (9 tabelas MySQL) e todos os repositórios parametrizados.
- **Serviços (`src/services/`):** `ValidationService.ts`, `AuthService.ts`, `DndRulesApiService.ts`, `TranslationApiService.ts`, `WhatsAppNotificationService.ts`, `UtilityApiService.ts`.
- **Camada Electron (`src/main/`):** `main.ts`, `MainApplication.ts`, `preload.ts`, `IpcController.ts`.
- **Testes (`src/tests/`):** `apiSmokeTest.ts`, `dbCheck.ts`, `runAllTests.ts`.

### Reformulação VTT (Inspirada no Roll20) — Concluída (Partes 1, 2 e 3)
- Shell de 3 regiões (`src/renderer/index.html`), tema medieval discreto (`src/renderer/styles/theme.css`), helpers XSS-safe (`DomHelper.ts`), painel direito compacto (`QuickInfoPanel.ts`) e os 10 módulos VTT integrados (`OverviewView`, `PlayersView`, `CharacterView`, `JournalView`, `SessionView`, `MonsterView`, `InventoryView`, `ToolsView`, `ApisView`, `SettingsView`).

### Melhorias de Campanhas e Sessões Futuras (`AGENDADA` vs `CONCLUIDA`) — Concluída (Partes 1, 2 e 3)
- Suporte completo a sessões `AGENDADA` e `CONCLUIDA` no MySQL, modelos, validação, IPC e interfaces (`SessionView`, `JournalView`, `QuickInfoPanel`, `OverviewView`), além do fluxo rápido `+ Nova Campanha` para `DM`.

---

## 🎵 Ciclo 1 — Sistema de Áudio e Sonoplastia (3 Sprints para Execução da IA)

> **Especificação Técnica Completa:** Consulte [docs/integracao-audio-spec.md](./docs/integracao-audio-spec.md) para detalhes de contratos, payload IPC, DDL MySQL e regras de segurança.  
> **Regra Obrigatória antes de cada Sprint:** Antes de iniciar cada sprint abaixo, apresente uma **tabela de autorização** listando arquivos a criar/editar, dependências a instalar e alterações de banco, aguardando o "ok" explícito do usuário.

---

### ✅ Sprint Áudio 1 — Infraestrutura Back-end, Banco MySQL, Freesound API e IPC (Concluída)

**Objetivo:** Preparar a camada segura no processo *Main*, persistência no MySQL remoto e contratos IPC para busca de SFX na Freesound API e seleção/gerenciamento de faixas da campanha.

#### Escopo de Tarefas
1. **Configuração de Ambiente (`.env.example`):**
   - Documentar `FREESOUND_API_KEY=` no `.env.example` (nunca expor valor real e nunca commitar `.env`).
2. **Contratos e Modelos (`src/shared/types.ts`, `src/shared/ipcChannels.ts`, `src/models/DomainModels.ts`):**
   - Criar tipos `AudioChannel = 'bgm' | 'ambience' | 'sfx'`, `AudioSourceType = 'local' | 'freesound'`, `CampaignAudioTrackDTO`, `CampaignAudioTrackInput` e `FreesoundResultDTO`.
   - Adicionar canais IPC em `src/shared/ipcChannels.ts`:
     - `AUDIO_SEARCH_FREESOUND`
     - `AUDIO_SELECT_LOCAL_FILES`
     - `AUDIO_LIST_BY_CAMPAIGN`
     - `AUDIO_CREATE_TRACK`
     - `AUDIO_DELETE_TRACK`
3. **Banco de Dados MySQL (`src/database/SchemaManager.ts`, `src/repositories/CampaignAudioRepository.ts`):**
   - Adicionar criação idempotente da tabela `campaign_audio_tracks` (`InnoDB`, FK para `campaigns(id) ON DELETE CASCADE`) no `SchemaManager.ts`.
   - Implementar `CampaignAudioRepository.ts` com queries parametrizadas (`findByCampaignId`, `create`, `delete`).
4. **Serviço Externo e IPC (`src/services/FreesoundApiService.ts`, `src/services/ValidationService.ts`, `src/main/IpcController.ts`, `src/main/preload.ts`):**
   - Criar `FreesoundApiService.ts` usando `fetch` nativo do Node 18, normalizando resultados (`id`, `name`, `duration`, `tags`, `previewMp3`, `previewOgg`, `license`, `username`) e tratando erros/chave ausente sem derrubar o *Main*.
   - Adicionar validação de faixas em `ValidationService.ts`.
   - Registrar handlers no `IpcController.ts` (incluindo `dialog.showOpenDialog` filtrado para `.mp3`, `.ogg`, `.wav`, `.m4a` restrito a `DM`) e expor métodos tipados no `preload.ts`.

#### Critérios de Aceitação da Sprint Áudio 1
- `FREESOUND_API_KEY` nunca é enviada nem acessível no processo *Renderer*.
- Tabela `campaign_audio_tracks` criada automaticamente no MySQL remoto sem quebrar tabelas existentes.
- Compilação TypeScript (`tsconfig.json` e `tsconfig.renderer.json`) passando sem erros.

---

### ✅ Sprint Áudio 2 — Motor de Reprodução Howler.js (`AudioManager`) e Ponte Renderer (Concluída)

**Objetivo:** Implementar o motor de áudio multi-canal no *Renderer* com suporte a música de fundo em loop com *crossfade*, camada de ambiente simultânea e efeitos sonoros pontuais.

#### Escopo de Tarefas
1. **Dependências (`package.json`):**
   - Instalar `howler` e `@types/howler` (verificar compatibilidade com `build:renderer` para que o bundle ou importação funcione corretamente no Electron).
2. **Motor Singleton (`src/renderer/services/AudioManager.ts`):**
   - Implementar `AudioManager` com gerenciamento independente de 3 canais:
     - `bgm`: música principal em `loop: true` com transição suave (`fade` out na anterior + `fade` in na nova).
     - `ambience`: som contínuo paralelo em `loop: true` (ex.: chuva, lareira, taverna) sobreposto à `bgm`.
     - `sfx`: disparo pontual (`loop: false`) com `unload()` automático no evento `onend` para evitar vazamento de memória.
   - Controles globais: volume individual por canal (`bgm`, `ambience`, `sfx`), `setMasterVolume`, `muteAll` e `stopAll`.
   - Tratamento seguro de caminhos locais no Electron (conversão de caminho Windows para URL `file:///` válida e tratamento de falhas de carregamento `onloaderror`).
3. **Cliente Renderer (`src/renderer/services/ApiClient.ts`):**
   - Adicionar wrappers tipados chamando `window.dndApi` para listar/salvar/excluir faixas da campanha, abrir seletor de arquivos locais e buscar efeitos na Freesound API.

#### Critérios de Aceitação da Sprint Áudio 2
- `AudioManager` funciona como Singleton em `src/renderer/app.ts`, mantendo a música tocando mesmo quando o usuário troca de aba (`SessionView`, `MonsterView`, `JournalView`, etc.).
- É possível tocar simultaneamente 1 `bgm` + 1 `ambience` + múltiplos `sfx` sem cortes abruptos.
- Nenhum arquivo `.js` manual criado em `src/` e build completo (`npm run build`) executado com sucesso.

---

### ✅ Sprint Áudio 3 — Interface VTT (Soundboard na Sessão, Hub de APIs e Testes) (Concluída)

**Objetivo:** Integrar os controles visuais de sonoplastia na interface VTT respeitando permissões `DM` vs `PLAYER` e validar tudo com testes automatizados.

#### Escopo de Tarefas
1. **Player Global Persistente (`src/renderer/index.html`, `src/renderer/styles/theme.css`, `src/renderer/app.ts`):**
   - Adicionar barra compacta de controle de áudio (Faixa Atual, Play/Pause, Stop All, Mute e sliders de volume Master / BGM / Ambiente / SFX) seguindo a paleta VTT (`#141414`, `#202020`, `#363636`, `#C5A15A`).
2. **Soundboard e Busca SFX na Sessão (`src/renderer/views/SessionView.ts`):**
   - Para `DM`:
     - Seção **Soundboard da Campanha** com botões rápidos categorizados por canal (`BGM`, `Ambiente`, `SFX`), botão `+ Adicionar Áudio Local` e opção de remover faixa.
     - Modal ou painel integrado de **Busca Freesound SFX** com campo de pesquisa, filtro de duração, botão de pré-escuta (`▶`) e botão `+ Fixar no Soundboard` exibindo autor e licença CC.
   - Para `PLAYER`: visualização somente leitura da faixa/clima atual (sem botões de edição/exclusão de faixas da campanha).
3. **Card de Diagnóstico no Hub de APIs (`src/renderer/views/ApisView.ts`):**
   - Adicionar card da **Freesound API** mostrando status de configuração e teste rápido de busca, seguindo o padrão visual das demais APIs.
4. **Testes e Validação Final (`src/tests/runAllTests.ts`, `src/tests/apiSmokeTest.ts`):**
   - Adicionar testes de validação de faixas (`ValidationService`), verificação da tabela `campaign_audio_tracks` no MySQL e smoke test opcional da `FreesoundApiService` (quando `FREESOUND_API_KEY` estiver presente no `.env`).
   - Executar suíte completa de verificação:
     ```powershell
     node ".\node_modules\typescript\bin\tsc" --noEmit -p tsconfig.json
     node ".\node_modules\typescript\bin\tsc" --noEmit -p tsconfig.renderer.json
     npm run build
     npm test
     ```

#### Critérios de Aceitação da Sprint Áudio 3
- `DM` consegue importar áudios locais, buscar SFX no Freesound, pré-ouvir, salvar no Soundboard da campanha e operar camadas de som durante a sessão.
- `PLAYER` não possui controles administrativos de alteração do Soundboard.
- Atribuição de autor e licença Creative Commons exibida nos resultados do Freesound.
- Todos os testes (`npm test`) e builds (`npm run build`) aprovados sem regressões.

---

## 🗺️ Ciclo 2 — Tabletop Integrado Estilo Owlbear Rodeo (3 Sprints para Execução da IA)

> **Especificação Técnica Completa:** Consulte [docs/integracao-vtt-owlbear-spec.md](./docs/integracao-vtt-owlbear-spec.md) para detalhes de camadas Konva, DDL MySQL (`vtt_scenes`, `vtt_tokens`), contratos IPC e regras de permissão `DM` vs `PLAYER`.  
> **Regra Obrigatória antes de cada Sprint:** Antes de iniciar cada sprint abaixo, apresente uma **tabela de autorização** listando arquivos a criar/editar, dependências a instalar e alterações de banco, aguardando o "ok" explícito do usuário.

---

### ✅ Sprint VTT 1 — Banco MySQL, Modelos, Repositório, Upload Seguro e IPC (Concluída)

**Objetivo:** Estruturar toda a persistência de cenas e tokens no MySQL remoto, validação de entradas, gerenciamento seguro de arquivos de imagem no `userData` e contratos IPC com controle de permissão (`DM` vs `PLAYER`).

#### Escopo de Tarefas
1. **Contratos e Modelos (`src/shared/types.ts`, `src/shared/ipcChannels.ts`, `src/models/DomainModels.ts`):**
   - Adicionar os tipos `VttGridType`, `VttTokenType`, `VttToolMode`, `VttSceneDTO`, `VttSceneInput`, `VttTokenDTO` e `VttTokenInput`.
   - Registrar os canais IPC em `src/shared/ipcChannels.ts`:
     - `VTT_LIST_SCENES`, `VTT_CREATE_SCENE`, `VTT_UPDATE_SCENE`, `VTT_DELETE_SCENE`, `VTT_SET_ACTIVE_SCENE`
     - `VTT_LIST_TOKENS`, `VTT_CREATE_TOKEN`, `VTT_UPDATE_TOKEN`, `VTT_DELETE_TOKEN`
     - `VTT_IMPORT_IMAGE_ASSET`
   - Criar `VttSceneModel` e `VttTokenModel` em `src/models/DomainModels.ts`.
2. **Banco de Dados MySQL (`src/database/SchemaManager.ts`, `src/repositories/VttRepository.ts`):**
   - Adicionar criação idempotente das tabelas `vtt_scenes` e `vtt_tokens` (`InnoDB`, FKs com `ON DELETE CASCADE`) no `SchemaManager.ts`.
   - Implementar `VttRepository.ts` com queries parametrizadas para CRUD de cenas, alternância de cena ativa (`setActiveScene` garantindo apenas 1 ativa por campanha) e CRUD de tokens.
3. **Validação e IPC (`src/services/ValidationService.ts`, `src/main/IpcController.ts`, `src/main/preload.ts`):**
   - Adicionar validadores de cena e token em `ValidationService.ts` (sanitização de nome, limites de grade, cores hexadecimais válidas e prevenção de *path traversal* em `mapImagePath`/`imagePath`).
   - Implementar `VTT_IMPORT_IMAGE_ASSET` no `IpcController.ts` usando `dialog.showOpenDialog` (filtrado para `.png`, `.jpg`, `.jpeg`, `.webp`), copiando o arquivo para `path.join(app.getPath('userData'), 'vtt-assets', 'maps' | 'tokens')` com nome seguro.
   - Aplicar regras de ownership nos handlers (`DM` tem acesso irrestrito; `PLAYER` só lista cenas/tokens da campanha vinculada e só pode atualizar `x`, `y`, `rotation` de tokens `CHARACTER` pertencentes ao seu `userId`).
   - Expor todos os métodos tipados em `src/main/preload.ts`.

#### Critérios de Aceitação da Sprint VTT 1
- Tabelas `vtt_scenes` e `vtt_tokens` criadas automaticamente no MySQL remoto sem afetar dados existentes.
- Upload de mapa/token copia a imagem para `userData/vtt-assets` e bloqueia extensões inválidas ou caminhos fora do diretório autorizado.
- Usuário `PLAYER` recebe erro de autorização ao tentar criar/excluir cenas, alterar névoa ou mover tokens de monstros/outros jogadores.
- Compilação TypeScript (`tsconfig.json` e `tsconfig.renderer.json`) passando sem erros.

---

### ✅ Sprint VTT 2 — Motor de Canvas Konva.js (`VttCanvasBoard.ts`) e Cliente Renderer (Concluída)

**Objetivo:** Instalar o `konva` e construir o motor gráfico interativo do tabuleiro em 5 camadas com câmera suave (zoom/pan), *snap-to-grid*, régua tática, áreas de magia, névoa de guerra e manipulação de tokens.

#### Escopo de Tarefas
1. **Dependência (`package.json`):**
   - Instalar `konva` (`npm install konva`) e validar compatibilidade com o build do Renderer (`tsconfig.renderer.json`).
2. **Motor de Tabuleiro (`src/renderer/components/VttCanvasBoard.ts`):**
   - Instanciar `Konva.Stage` responsivo ao container com `ResizeObserver`.
   - Implementar as **5 camadas (`Konva.Layer`) em ordem fixa**:
     1. `mapLayer`: Carrega imagem do mapa (`file:///` seguro) e ajusta enquadramento inicial.
     2. `gridLayer`: Renderiza grade quadrada (`SQUARE`) ou hexagonal (`HEX`) conforme `gridSizePx`, `gridColor` e `gridOpacity` (`listening: false`).
     3. `drawingsLayer`: Renderiza traços livres, formas de área de magia (círculo, cone, linha, cubo proporcionais ao `gridSizePx` e `cellDistanceFt`), **Régua de Medição** dinâmica com badge de distância em ft/m e **Ping** animado ao clicar.
     4. `tokensLayer`: Renderiza tokens como `Konva.Group` (imagem circular ou iniciais, aro colorido `ringColor`, barra de PV discreta, rótulo de nome, escala por `sizeCells` `1x1`–`4x4`, opacidade `0.45` para `DM` quando `isHidden = true`, oculto para `PLAYER`), suporte a drag-and-drop com *snap-to-grid* e `Konva.Transformer` para rotação/redimensionamento.
     5. `fogLayer`: Máscara escura (`#0A0A0A`) com opacidade `0.95` para `PLAYER` e `0.55` para `DM`, suportando ferramentas de pincel/retângulo para revelar (`destination-out`) ou cobrir áreas e serializar o estado para `fogDataJson`.
   - Implementar controles de câmera: zoom centrado no ponteiro do mouse, *pan* via botão direito/meio ou `Espaço + arrastar`, e método `resetCamera()`.
3. **Cliente Renderer (`src/renderer/services/ApiClient.ts`):**
   - Adicionar métodos tipados chamando `window.dndApi` para todas as operações `VTT_*`.

#### Critérios de Aceitação da Sprint VTT 2
- Tabuleiro renderiza mapa, grade, tokens e névoa sem quedas de FPS ou vazamento de memória ao trocar de cena (`destroy()` limpo nos nós Konva).
- Régua calcula distância exata baseada na escala da grade (ex.: `1 célula = 5 ft`).
- *Snap-to-grid* alinha perfeitamente tokens `1x1`, `2x2` e `3x3` às interseções/células da grade.
- Build completo (`npm run build`) passando sem erros e sem arquivos `.js` manuais em `src/`.

---

### ✅ Sprint VTT 3 — Interface VTT (`TabletopView.ts`), Integração com Campanha e Testes (Concluída)

**Objetivo:** Construir a interface completa do Tabletop inspirada no Owlbear Rodeo, integrá-la à navegação principal do aplicativo, conectar com Personagens/Bestiário existentes e validar tudo com testes automatizados.

#### Escopo de Tarefas
1. **Navegação e Estilos (`src/renderer/index.html`, `src/renderer/styles/theme.css`, `src/renderer/app.ts`):**
   - Adicionar o módulo **Mesa / VTT** (`data-view="tabletop"`) na barra lateral esquerda com ícone `bi-map`.
   - Adicionar estilos do canvas full-height, barra superior da mesa, dock flutuante de ferramentas e gaveta lateral retrátil de tokens em `src/renderer/styles/theme.css` respeitando a paleta VTT (`#141414`, `#202020`, `#363636`, `#C5A15A`).
2. **View Principal do Tabletop (`src/renderer/views/TabletopView.ts`):**
   - **Barra Superior Compacta:** Seletor de Cena Ativa, botão `+ Nova Cena` (`DM`), configurações rápidas da grade (`Tipo`, `Tamanho px`, `Snap`, `Névoa On/Off`) e controles de zoom (`-`, `100%`, `+`, `Enquadrar`).
   - **Dock Flutuante Estilo Owlbear (Esquerda):** Atalhos de teclado e clique para `Selecionar (V)`, `Pan (H)`, `Régua (R)`, `Área de Magia (A)`, `Desenho (D)`, `Névoa Revelar/Ocultar (F - DM)` e `Ping (P)`.
   - **Gaveta Lateral de Tokens (Direita / Recolhível):**
     - Aba **Personagens & Bestiário:** Lista automática dos personagens e monstros/NPCs da campanha ativa para inserção em 1 clique no mapa (já herdando nome, imagem/iniciais e PV).
     - Aba **Marcadores & Customizados:** Upload de imagem de token ou criação rápida de marcador colorido.
     - **Inspetor do Token Selecionado:** Editar nome, tamanho (`1x1` a `4x4`), cor do aro, PV rápido (`-1`/`+1`), alternar `Oculto dos Jogadores` e excluir token.
3. **Testes e Validação Final (`src/tests/runAllTests.ts`):**
   - Adicionar testes unitários de validação de cenas e tokens (`ValidationService`), verificação das tabelas `vtt_scenes` e `vtt_tokens` no MySQL e regras de permissão `DM` vs `PLAYER`.
   - Executar suíte obrigatória de verificação:
     ```powershell
     node ".\node_modules\typescript\bin\tsc" --noEmit -p tsconfig.json
     node ".\node_modules\typescript\bin\tsc" --noEmit -p tsconfig.renderer.json
     npm run build
     npm test
     ```

#### Critérios de Aceitação da Sprint VTT 3
- `DM` cria cenas com mapas locais, ajusta grade, posiciona tokens de personagens e monstros do bestiário, controla névoa de guerra e usa régua/áreas de magia.
- `PLAYER` acessa a cena ativa da campanha, visualiza apenas tokens visíveis, move exclusivamente seus próprios tokens e utiliza régua/ping.
- Interface responsiva sem rolagem horizontal em `1024×700`, `1280×800` e `1360×860+`.
- Todos os builds (`npm run build`) e testes (`npm test`) aprovados sem regressões.

---

## 🔐 Ciclo 3 — Configuração Dinâmica de Chaves e Provedores de APIs pela Interface

> **Objetivo:** Permitir que o Mestre (`DM`) cadastre, atualize, teste e remova chaves e provedores de APIs diretamente pela interface do aplicativo, sem editar código ou `.env`, com armazenamento local criptografado (`safeStorage` em `userData`) e sigilo total no *Renderer*.

---

### ✅ Parte 1 (Sprint APIs 1) — Cofre Seguro (`ApiConfigService`), Contratos e Serviços Back-end (Concluída)

**Objetivo:** Estruturar os contratos compartilhados, validação de entrada, cofre local criptografado no *Main* e atualização dinâmica em tempo real dos serviços de API sem necessidade de reiniciar o aplicativo.

#### Escopo de Tarefas
1. **Contratos de Tipos (`src/shared/types.ts`):**
   - Criar `ApiConfigSource`, `ApiResetScope`, `FreesoundIntegrationConfigDTO`, `WhatsAppIntegrationConfigDTO`, `TranslationIntegrationConfigDTO`, `ApiIntegrationsConfigDTO` e `ApiIntegrationsUpdateInput`.
2. **Validação e Cofre Seguro (`src/services/ValidationService.ts`, `src/services/ApiConfigService.ts`):**
   - Implementar validadores `validateApiIntegrationsUpdateInput` e `validateApiResetScope`.
   - Criar `ApiConfigService` com persistência em `userData/api-credentials.json`, criptografia via Electron `safeStorage` (com adaptador injetável para testes), mascaramento de segredos, precedência `App > .env > Não configurado` e reset seletivo/total.
3. **Serviços Dinâmicos (`src/services/FreesoundApiService.ts`, `src/services/WhatsAppNotificationService.ts`, `src/services/TranslationApiService.ts`):**
   - Adicionar `setApiKey(...)` em `FreesoundApiService`, `setPersistentConfig(...)` em `WhatsAppNotificationService` e `setContactEmail(...)` em `TranslationApiService`.

#### Critérios de Aceitação da Parte 1
- Segredos nunca são retornados em texto puro pelo `ApiConfigService.getMaskedConfig()`.
- `npm run build` compila sem erros após a conclusão da Parte 1.

---

### ✅ Parte 2 (Sprint APIs 2) — Ponte Electron (`MainApplication`, `IpcController`, `preload`) e `ApiClient` (Concluída)

**Objetivo:** Integrar o `ApiConfigService` ao ciclo de vida do Electron, expor os handlers IPC restritos ao perfil `DM`, sincronizar os serviços em tempo real ao salvar/resetar e adicionar wrappers tipados no `ApiClient`.

#### Escopo de Tarefas
1. **Inicialização no Main (`src/main/MainApplication.ts`):**
   - Instanciar `ApiConfigService` com `app.getPath('userData')` e `safeStorage`, carregar segredos salvos na inicialização e aplicar em `FreesoundApiService`, `WhatsAppNotificationService` e `TranslationApiService`.
2. **IPC e Preload (`src/main/IpcController.ts`, `src/main/preload.ts`, `src/shared/ipcChannels.ts`):**
   - Registrar `API_CONFIG_GET`, `API_CONFIG_SAVE` e `API_CONFIG_RESET` (restritos a `DM`) e expor métodos tipados em `DndDesktopBridge` / `window.dndApi.apis`.
3. **Cliente Renderer (`src/renderer/services/ApiClient.ts`):**
   - Adicionar `getIntegrationsConfig()`, `saveIntegrationsConfig(...)` e `resetIntegrationsConfig(...)`.

#### Critérios de Aceitação da Parte 2
- Usuário `PLAYER` recebe erro de autorização ao tentar consultar ou alterar chaves de API.
- `npm run build` compila sem erros após a conclusão da Parte 2.

---

### ✅ Parte 3 (Sprint APIs 3) — Interface VTT (`SettingsView` e `ApisView`), Testes Automatizados e Validação Final (Concluída)

**Objetivo:** Disponibilizar formulários intuitivos e seguros na interface para cadastro/remoção de chaves sem abrir o código, validar com testes automatizados e executar verificação completa.

#### Escopo de Tarefas
1. **Helpers e Configurações Persistentes (`src/renderer/utils/DomHelper.ts`, `src/renderer/views/SettingsView.ts`):**
   - Criar helpers compartilhados de campo secreto com alternância de visibilidade e rótulo de origem (`createSecretInputGroup`, `formatApiSourceLabel`) e o card **"Chaves & Provedores de APIs"** (exclusivo `DM`) para gerenciar Freesound API Key, WhatsApp API persistente e e-mail opcional do MyMemory, além de botão **"Restaurar Padrões (.env)"**.
2. **Configuração Rápida no Hub de APIs (`src/renderer/views/ApisView.ts`):**
   - Adicionar painel inline **"Configurar Chave"** no card da Freesound API para colar/salvar a chave e testar imediatamente, além de badges claros nas APIs públicas sem chave.
3. **Testes e Validação (`src/tests/runAllTests.ts`):**
   - Adicionar testes unitários de criptografia/persistência, precedência `App > .env`, mascaramento, reset, validação de entradas e troca dinâmica da chave no `FreesoundApiService`.
   - Validar com `npm run build` e `npm test`.

#### Critérios de Aceitação da Parte 3
- Mestre (`DM`) configura Freesound e WhatsApp pela interface, testa imediatamente e mantém tudo salvo após reiniciar o aplicativo.
- `npm run build` e `npm test` aprovados sem regressões.

---

## 📲 Ciclo 4 — Notificações WhatsApp via CallMeBot API (por Jogador) e Fallback `wa.me`

> **Objetivo:** Substituir o fluxo legado de notificações (`cloud_api`, `evolution` e chave global) pela nova arquitetura baseada na **CallMeBot API** com `callmebot_apikey` individual por jogador e fallback automático de link oficial `wa.me` (conforme `Documentação_Notificações_API.md`).

---

### ✅ Sprint Notificações 1 — Banco de Dados, Contratos, Domínio, Repositório e Validação (Concluída)

**Objetivo:** Preparar a persistência de `callmebot_apikey` no MySQL remoto, atualizar os contratos TypeScript compartilhados, o modelo de domínio `PlayerModel`, o repositório de jogadores e a validação de entradas.

#### Escopo de Alterações
| Alvo | Alteração |
| :--- | :--- |
| `src/database/SchemaManager.ts` | Adicionar `callmebot_apikey VARCHAR(64) NULL AFTER whatsapp_phone` na tabela `players` + migração idempotente `ensurePlayerCallMeBotColumn()` via `INFORMATION_SCHEMA.COLUMNS`. |
| `src/shared/types.ts` | Incluir `callmebotApiKey?: string \| null` em `PlayerDTO`, `PlayerInput` e `CampaignPlayerDTO`; incluir `'FALLBACK'` e campos `providerUsed` / `fallbackUrl` em `WhatsAppSendResult`. |
| `src/models/DomainModels.ts` | Adicionar `callmebotApiKey: string \| null` em `PlayerModel`, atualizar `toDTO()` e implementar `hasCallMeBotReady(): boolean`. |
| `src/repositories/PlayerRepository.ts` | Ler e gravar `callmebot_apikey` em `findAll`, `findAllForPlayerUser`, `findById`, `listByCampaign`, `linkToCampaign`, `create` e `update`. |
| `src/services/ValidationService.ts` | Implementar `validateCallMeBotApiKey(...)` (opcional, formato seguro sem espaços/caracteres de controle) e integrar em `validatePlayerInput`. |
| `src/tests/runAllTests.ts` | Adicionar testes unitários de `PlayerModel.hasCallMeBotReady()`, `ValidationService` para `callmebotApiKey` e verificação da coluna `players.callmebot_apikey` no MySQL. |

#### Critérios de Aceitação da Sprint Notificações 1
- Coluna `callmebot_apikey` criada de forma idempotente no MySQL remoto sem perda de dados.
- `ValidationService` valida `callmebotApiKey` e rejeita formatos inválidos.
- `tsc --noEmit` (Main/Renderer), `npm run build` e `npm test` aprovados sem regressões.

---

### ✅ Sprint Notificações 2 — Serviço CallMeBot por Jogador, Remoção de Provedores Legados, IPC e Configurações (Concluída)

**Objetivo:** Substituir os provedores antigos (`cloud_api`, `evolution` e token global) deixando exclusivamente **`callmebot`** (por jogador) e **`link_only` (`wa.me`)**, implementar o disparo HTTP no *Main* com cadência e sigilo de `apikey`, atualizar os handlers IPC e adaptar `SettingsView`.

#### Escopo de Alterações
| Alvo | Alteração |
| :--- | :--- |
| `src/shared/types.ts` | Restringir `WhatsAppProvider = 'callmebot' \| 'link_only'` e simplificar `WhatsAppConfig` / `WhatsAppIntegrationConfigDTO` para `provider` e `apiUrl`. |
| `src/services/ApiConfigService.ts` | Remover `cloud_api`, `evolution`, `phoneNumberId`, `instanceName` e `apiToken` global; manter apenas `callmebot` (padrão) e `link_only`. |
| `src/services/ValidationService.ts` | Restringir `VALID_WHATSAPP_PROVIDERS` a `['callmebot', 'link_only']` e remover validações dos campos legados. |
| `src/services/WhatsAppNotificationService.ts` | Reescrever fluxo usando `callmebotApiKey` individual por `WhatsAppRecipient`: normalização BR com prefixo `55` (apenas dígitos, sem `+`), montagem com `URL`/`URLSearchParams`, timeout `12000ms` (`AbortSignal.timeout`), validação de resposta (`"Message queued"` / `"ERROR"` / `"APIKey is invalid"` / `"Phone number not found"`), cadência `1200ms` entre disparos em lote, fallback automático `'FALLBACK'` para `wa.me` e sanitização estrita de `apikey`. |
| `src/main/IpcController.ts` | Atualizar `API_WHATSAPP_SET_CONFIG` e `API_WHATSAPP_SEND_REMINDER` para passar `callmebotApiKey` dos jogadores ativos, registrar `notification_logs` com `CALLMEBOT` / `WA_ME_FALLBACK` (sem expor `apikey`) e marcar `reminder_sent`. |
| `src/renderer/views/SettingsView.ts` | Exibir exclusivamente **`CallMeBot (WhatsApp Automático)`** e **`Link Manual (wa.me)`**, removendo campos de `cloud_api` e `evolution`. |
| `.env.example` | Atualizar comentários de `WHATSAPP_PROVIDER=callmebot\|link_only` removendo variáveis antigas de Cloud API e Evolution API. |
| `src/tests/apiSmokeTest.ts` e `src/tests/runAllTests.ts` | Atualizar testes de `ApiConfigService` / `WhatsAppNotificationService` e validar normalização `(19) 99999-8888` → `5519999998888`, fallback `wa.me`, disparo CallMeBot mockado e não exposição de `apikey`. |

#### Critérios de Aceitação da Sprint Notificações 2
- Nenhum código ou UI referencia `cloud_api` ou `evolution`.
- Jogador com `callmebotApiKey` recebe via CallMeBot; jogador sem chave gera `FALLBACK` `wa.me` sem abortar o lote.
- Nenhuma `callmebotApiKey` aparece em logs ou mensagens de erro.
- `tsc --noEmit` (Main/Renderer), `npm run build` e `npm test` aprovados.

---

### ✅ Sprint Notificações 3 — Interface VTT (`PlayersView`, `SessionView`, `DomHelper`) e Validação Final (Concluída)

**Objetivo:** Atualizar a interface de Jogadores e Sessões para cadastro seguro da `callmebotApiKey` (com guia de ativação e badges) e resumo claro de disparos automáticos vs links manuais, finalizando documentação e testes.

#### Escopo de Alterações
| Alvo | Alteração |
| :--- | :--- |
| `src/renderer/utils/DomHelper.ts` | Mapear status `'FALLBACK'` em `getStatusBadgeClass` para exibição padronizada em resultados e logs. |
| `src/renderer/views/PlayersView.ts` | Adicionar campo **"CallMeBot API Key (WhatsApp)"** (`type="password"` com alternância mostrar/ocultar), ajuda colapsável com os 3 passos de ativação no WhatsApp, permissão de edição para `DM` (todos) e `PLAYER` (próprio perfil), e badge `WhatsApp Auto` vs `Link Manual` nos cards. |
| `src/renderer/views/SessionView.ts` | Exibir resumo consolidado após disparo (ex.: *"3 enviados automaticamente via CallMeBot, 1 link manual gerado"*) e oferecer botão de abrir `wa.me` apenas para quem não ativou a `callmebotApiKey` / caiu em fallback. |
| `README.md` e `Sprints.md` | Atualizar tabela RF10 no `README.md` (somente CallMeBot + `wa.me`) e marcar as Sprints do Ciclo 4 como concluídas (`✅`). |
| `src/tests/runAllTests.ts` | Verificação final de todos os cenários do checklist da Seção 7 de `Documentação_Notificações_API.md`. |

#### Critérios de Aceitação da Sprint Notificações 3
- `DM` e `PLAYER` (no próprio perfil) conseguem cadastrar/editar `callmebotApiKey` com segurança e visualizar o badge correto.
- `SessionView` exibe resumo objetivo do envio misto (automático + fallback manual) e abre `wa.me` somente para pendentes.
- Checklist completo aprovado (`tsc --noEmit` Main e Renderer, `npm run build`, `npm test`).