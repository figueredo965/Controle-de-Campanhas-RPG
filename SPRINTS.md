# 📋 Plano de Sprints e Orquestração — Controle de Campanhas de D&D

> **Documento de handoff para a próxima sessão de IA.**  
> Leia este arquivo junto com [Agentes.txt](./Agentes.txt), [requisitos_do_projeto_d&d.txt](./requisitos_do_projeto_d&d.txt), [README.md](./README.md) e [docs/integracao-audio-spec.md](./docs/integracao-audio-spec.md) antes de iniciar qualquer tarefa.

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
| **API de Notificações (RF10)** | **WhatsApp** (`WhatsAppNotificationService` com provedores configuráveis e fallback de link oficial `wa.me`) |
| **Sistema de Áudio e Sonoplastia** | **Howler.js** no Renderer (trilhas locais/próprias em loop, camadas e *crossfade*) + **Freesound API** no Main via IPC (efeitos sonoros SFX sob demanda) |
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

## 🎵 Novo Ciclo — Sistema de Áudio e Sonoplastia (3 Sprints para Execução da IA)

> **Especificação Técnica Completa:** Consulte [docs/integracao-audio-spec.md](./docs/integracao-audio-spec.md) para detalhes de contratos, payload IPC, DDL MySQL e regras de segurança.  
> **Regra Obrigatória antes de cada Sprint:** Antes de iniciar cada sprint abaixo, apresente uma **tabela de autorização** listando arquivos a criar/editar, dependências a instalar e alterações de banco, aguardando o "ok" explícito do usuário.

---

### ⏳ Sprint Áudio 1 — Infraestrutura Back-end, Banco MySQL, Freesound API e IPC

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

### ⏳ Sprint Áudio 2 — Motor de Reprodução Howler.js (`AudioManager`) e Ponte Renderer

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

### ⏳ Sprint Áudio 3 — Interface VTT (Soundboard na Sessão, Hub de APIs e Testes)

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