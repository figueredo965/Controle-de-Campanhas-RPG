# 📋 Plano de Sprints e Orquestração — Controle de Campanhas de D&D

> **Documento de handoff para a próxima sessão de IA.**  
> Leia este arquivo junto com [Agentes.txt](./Agentes.txt), [requisitos_do_projeto_d&d.txt](./requisitos_do_projeto_d&d.txt) e [README.md](./README.md) antes de iniciar qualquer tarefa.

---

## ⚠️ Regras Obrigatórias do Usuário (NUNCA QUEBRAR)

1. **Autorização com Tabelas:** Sempre que for fazer alterações no projeto (editar/criar arquivos, rodar instalações ou commits), **peça autorização antes apresentando tabelas mostrando exatamente o que vai mudar**.
2. **Sigilo do `.env`:** O arquivo `.env` contém credenciais reais do MySQL remoto. **Nunca** faça commit do `.env`, **nunca** o remova do `.gitignore` e **nunca** exiba senhas ou tokens em respostas/logs.
3. **Sem arquivos `.js` manuais (RNF01):** Todo código fonte deve ser escrito em TypeScript (`.ts`) dentro de `src/` e compilado para `dist/`.

---

## ✅ Decisões Confirmadas pelo Usuário

| Tema | Definição Confirmada |
|---|---|
| **Banco de Dados** | **MySQL remoto** usando as credenciais configuradas no `.env` (prevalece sobre a menção de SQLite no RNF03) |
| **Autenticação** | **Haverá tela de Login e Cadastro** (`users` com hash `bcryptjs`, nunca texto puro) |
| **API de Notificações (RF10)** | **WhatsApp** (`WhatsAppNotificationService` com provedores configuráveis e fallback de link oficial `wa.me`) |
| **Repositório GitHub** | `https://github.com/figueredo965/Controle-de-Campanhas-RPG.git` (branch `main`, último commit `91a91b0`) |

---

## 🛠️ Ambiente Local Verificado

- **Node.js:** `v18.20.8` | **npm:** `10.8.2`
- **Dependências (`node_modules/`):** já instaladas (`electron`, `typescript`, `mysql2`, `dotenv`, `bcryptjs`, `bootstrap`, `bootstrap-icons`, `@types/*`).
- **Git portátil (`MinGit` 2.56.1):** instalado em  
  `C:\Users\bsant\AppData\Local\Microsoft\WinGet\Packages\Git.MinGit_Microsoft.Winget.Source_8wekyb3d8bbwe\cmd\git.exe`
- **Atenção ao `&` no caminho da pasta:** o diretório `Projeto de controle de campanhas de D&D` contém `&`, o que faz o `cmd.exe` quebrar chamadas via `npx` / `node_modules\.bin\*.cmd`. Para compilar via PowerShell ou scripts do `package.json`, use `node .\node_modules\typescript\bin\tsc ...` diretamente.

---

## 👥 Equipe de Agentes (`Agentes.txt`)

1. **Orquestrador:** divide tarefas por sprints, define contratos e coordena os demais agentes.
2. **Engenheiro Back-end (Electron + TypeScript):** implementa `src/main/`, `AuthService`, integrações IPC e verificação/correção de bugs.
3. **Engenheiro Front-end (Bootstrap):** implementa toda a interface visual em Bootstrap 5 + TypeScript (`src/renderer/`).
4. **Especialista em Segurança:** audita toda a aplicação buscando cada brecha (Electron, IPC, SQL, XSS, autenticação, `.env`) e corrige diretamente.
5. **Especialista em Banco de Dados MySQL:** mantém conexão `.env`, schema relacional (9 tabelas `InnoDB` com FKs) e repositórios parametrizados.
6. **Especialista em APIs:** mantém e valida em rede real as 4 APIs externas (D&D 5e, Tradução EN→PT, WhatsApp e Utilidade/Clima).
7. **Especialista em Regras de D&D:** valida os processos de **Mestre (DM)** e **Jogadores (Players)** e verifica o funcionamento do sistema como um todo.

---

## 📦 Estado Atual dos Arquivos

### Já Criado (Sprint 1 — Base)
- **Configuração:** `.gitignore`, `.env.example`, `package.json`, `tsconfig.json`, `tsconfig.renderer.json`, `README.md`
- **Contratos Compartilhados (`src/shared/`):**
  - `types.ts` (DTOs e inputs de todos os módulos)
  - `DndRulesHelper.ts` (modificadores, proficiência, tabela XP/nível 1–20, conversor de moedas)
  - `ipcChannels.ts` (`IPC_CHANNELS` e interface `DndDesktopBridge`)
- **Modelos POO (`src/models/`):**
  - `DomainModels.ts` (`CreatureStatsModel`, `UserModel`, `CampaignModel`, `PlayerModel`, `CharacterModel`, `SessionModel`, `MonsterNpcModel`)
- **Banco e Repositórios (`src/database/`, `src/repositories/`):**
  - `DatabaseConnection.ts`, `SchemaManager.ts` (9 tabelas: `users`, `campaigns`, `players`, `campaign_players`, `characters`, `character_items`, `sessions`, `monsters_npcs`, `notification_logs`)
  - `BaseRepository.ts`, `UserRepository.ts`, `CampaignRepository.ts`, `PlayerRepository.ts`, `CharacterRepository.ts`, `SessionRepository.ts`, `MonsterNpcRepository.ts`, `NotificationLogRepository.ts`
- **Serviços (`src/services/`):**
  - `ValidationService.ts`, `AuthService.ts`
  - `DndRulesApiService.ts` (RF08), `TranslationApiService.ts` (RF09), `WhatsAppNotificationService.ts` (RF10), `UtilityApiService.ts` (RF11)

### Diagnóstico de Bugs / Pendências Encontrados (Antes de Continuar)
1. `src/database/DatabaseConnection.ts`: possui 3 erros `TS2304` (`mysql.createPool` na linha 33 deve ser `createPool`; `dotenv.config` nas linhas 57 e 61 deve ser `loadDotenv`).
2. `src/services/AuthService.ts` vs `src/repositories/UserRepository.ts`: `AuthService` chama `userRepository.create(username, email, passwordHash, role)` (4 argumentos), mas `UserRepository.create(input: CreateUserInput)` espera objeto `{ username, email, passwordHash, role }`.
3. `package.json`: trocar scripts para usar `node node_modules/typescript/bin/tsc` e `node node_modules/electron/cli.js` (evita erro do `&` no caminho).
4. `src/repositories/CampaignRepository.ts` / fluxo `PLAYER`: atualmente `findAllByUserId` filtra apenas `WHERE c.user_id = ?`; é necessário permitir também que usuários com perfil `PLAYER` visualizem campanhas/personagens aos quais estejam vinculados.
5. Ainda não existem: `src/main/` (Electron), `src/renderer/` (Bootstrap UI) e `src/tests/`.

---

## 🗺️ Roadmap das Próximas Sprints (Pedir Autorização Antes de Executar!)

### Sprint 2 — Correções de Banco, Camada Electron (`src/main/`) e Teste das APIs
| Agente Responsável | Arquivos Alvo | Ação | Descrição |
|---|---|---|---|
| **Especialista MySQL** | `src/database/DatabaseConnection.ts` | Editar | Corrigir `createPool` e `loadDotenv`; testar conexão real com o MySQL remoto e executar `SchemaManager.initializeSchema()` |
| **Especialista MySQL** | `src/repositories/CampaignRepository.ts`, `PlayerRepository.ts` | Editar | Suportar consultas para `DM` (dono) e `PLAYER` (vinculado) |
| **Eng. Back-end** | `package.json` | Editar | Corrigir scripts para rodar `tsc` e `electron` via `node` |
| **Eng. Back-end** | `src/services/AuthService.ts` | Editar | Alinhar `IUserAuthRepository.create` com `CreateUserInput` |
| **Eng. Back-end** | `src/main/preload.ts`, `IpcController.ts`, `MainApplication.ts`, `main.ts` | Criar | `contextBridge` tipado (`DndDesktopBridge`), todos os handlers IPC autenticados, distribuição de XP em sessões, logs WhatsApp e janela segura (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`) |
| **Especialista em APIs** | `src/tests/apiSmokeTest.ts` | Criar / Rodar | Validar chamadas reais às APIs D&D 5e, MyMemory, Open-Meteo e geração/disparo WhatsApp |

### Sprint 3 — Interface Visual Desktop em Bootstrap 5 (`src/renderer/`)
| Agente Responsável | Arquivos Alvo | Ação | Descrição |
|---|---|---|---|
| **Eng. Front-end (Bootstrap)** | `src/renderer/index.html`, `styles/theme.css` | Criar | Layout Bootstrap 5 local (`node_modules/`), tema RPG escuro e CSP estrita (sem scripts inline) |
| **Eng. Front-end (Bootstrap)** | `src/renderer/utils/DomHelper.ts`, `services/ApiClient.ts` | Criar | Helpers DOM seguros contra XSS (`textContent`, `replaceChildren`) e cliente tipado `window.dndApi` |
| **Eng. Front-end (Bootstrap)** | `src/renderer/views/AuthView.ts`, `CampaignView.ts`, `CharacterView.ts`, `SessionView.ts`, `MonsterView.ts`, `ToolsApiView.ts`, `app.ts` | Criar | Telas completas para Mestre e Jogador: Login/Cadastro, Campanhas & Grupos, Personagens & Inventário, Sessões & XP, Monstros & NPCs, e painel das 4 APIs |

### Sprint 4 — Auditoria de Segurança, Regras de D&D e Entrega Final
| Agente Responsável | Arquivos Alvo | Ação | Descrição |
|---|---|---|---|
| **Especialista em Segurança** | `src/main/`, `src/renderer/`, `src/repositories/`, `src/services/` | Auditar / Corrigir | Verificar e corrigir brechas: autorização por dono/perfil no IPC (anti-IDOR), sanitização/XSS no DOM, CSP, bloqueio de navegação externa e `shell.openExternal` restrito a `https://wa.me/` |
| **Especialista em Regras de D&D** | `src/tests/runAllTests.ts` + aplicação completa | Validar / Testar | Conferir cálculos D&D 5e (modificadores, proficiência, XP/nível, moedas, combate), fluxos completos de DM e Player, rodar `npm run build` e `npm test` |

---

## ▶️ Primeiro Passo para a Próxima IA

1. Ler este `SPRINTS.md` e `Agentes.txt`.
2. Apresentar ao usuário a **tabela de autorização da Sprint 2** (ou Sprint 2 + 3 + 4) antes de editar qualquer arquivo.
3. Após autorização, executar os agentes em paralelo por sprint e validar tudo com:
   ```powershell
   node ".\node_modules\typescript\bin\tsc" --noEmit -p tsconfig.json
   node ".\node_modules\typescript\bin\tsc" --noEmit -p tsconfig.renderer.json
   ```
