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
5. **Especialista em Banco de Dados MySQL:** mantém conexão `.env`, schema relacional (9 tabelas `InnoDB` com FKs) e repositórios parametrizados.
6. **Especialista em APIs:** mantém e valida em rede real as 4 APIs externas (D&D 5e, Tradução EN→PT, WhatsApp e Utilidade/Clima).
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

### Reformulação VTT (Inspirada no Roll20) — Progresso

#### ✅ Parte 1 — Identidade Visual, Shell de 3 Regiões, Utilitários e Painel Direito (Concluída)
- `src/renderer/index.html` — Topbar contextual, barra lateral esquerda com 10 módulos (`overview`, `players`, `characters`, `journal`, `sessions`, `monsters`, `inventory`, `tools`, `apis`, `settings`), área central e painel direito compacto.
- `src/renderer/styles/theme.css` — Paleta oficial (`#141414`, `#202020`, `#363636`, `#C5A15A`, `#A83232`, `#E8E4DC`, `#A0A0A0`), painéis recolhíveis, statblocks, barras de PV/XP, rolador de dados e responsividade sem rolagem horizontal.
- `src/renderer/utils/DomHelper.ts` — Helpers XSS-safe (`getXpProgress`, `getNextLevelXp`, `rollDice`, `getInitials`, `getClassIcon`, `createSectionHeader`, `createEmptyState`, `createStatTile`, `createProgressBar`, `createAbilityGrid`).
- `src/renderer/views/AuthView.ts` — Ajustes visuais e acessibilidade das abas de Login/Cadastro.
- `src/renderer/components/QuickInfoPanel.ts` — Painel direito compacto (Próxima Sessão, Participantes, Últimos Acontecimentos, Anotações do Mestre exclusivas de `DM` em `localStorage`, Rolador Rápido `d4`–`d100` e Atalhos).

#### ✅ Parte 2 — Núcleo da Campanha (Concluída)
- `src/renderer/views/OverviewView.ts` — Visão Geral da campanha (capa, descrição, ambientação climática via Open-Meteo, Mestre, nível médio, quantidade de jogadores, próxima sessão, cards de personagens e atividades recentes).
- `src/renderer/views/PlayersView.ts` — Módulo de Jogadores (participantes vinculados, personagens associados, vínculo/desvínculo para `DM` e diretório/perfil respeitando `DM`/`PLAYER`).
- `src/renderer/views/CharacterView.ts` — Fichas estilo VTT (filtro, formulário sob demanda, retrato, barras de PV/XP, ajuste rápido de PV `-1`/`+1`, proficiência, modificadores e atalho para inventário).
- `src/renderer/views/JournalView.ts` — Diário da campanha (crônica cronológica das sessões com busca/ordenação, ambientação, notas de enredo locais do `DM` e antecedentes dos personagens).
- `src/renderer/views/SessionView.ts` — Sessões (agenda/próxima sessão em destaque, registro sob demanda com distribuição de XP, histórico e disparo/logs WhatsApp para `DM`).

---

#### ✅ Parte 3 — Bestiário, Inventário, Ferramentas, APIs, Configurações e Integração Final (Concluída)
- `src/renderer/views/MonsterView.ts` — Bestiário com visual de statblock D&D 5e (`vtt-statblock`), filtro (`Todos`/`Monstros`/`NPCs`) + busca textual, formulário sob demanda, importação via API D&D 5e e tradução EN→PT-BR para `DM`; modo consulta somente leitura para `PLAYER`.
- `src/renderer/views/InventoryView.ts` — Inventário por personagem com carga total vs capacidade (`15 × FOR`), busca de equipamentos D&D 5e, listagem categorizada e CRUD respeitando permissões (`DM` ou dono do personagem).
- `src/renderer/views/ToolsView.ts` — Ferramentas de mesa com rolador avançado (`NdX±M`, vantagem/desvantagem, histórico), calculadora de modificadores/proficiência/XP e conversor de moedas D&D 5e.
- `src/renderer/views/ApisView.ts` — Hub das APIs externas (consulta detalhada D&D 5e, tradutor EN→PT-BR, ambientação climática Open-Meteo e histórico de logs WhatsApp da campanha).
- `src/renderer/views/SettingsView.ts` — CRUD completo de campanhas e provedor WhatsApp em sessão para `DM`; dados da conta autenticada e preferências locais de layout VTT para `DM` e `PLAYER`.
- `src/renderer/app.ts` & `src/renderer/index.html` — Integração completa dos 10 módulos VTT, sincronização de topbar/sidebar/`QuickInfoPanel`, recolhimento responsivo dos painéis laterais e remoção das views legadas (`CampaignView.ts`, `ToolsApiView.ts` e `#view-campaigns`).

### Critérios de Aceitação e Validação da Parte 3
1. **Preservação arquitetural:** nenhuma alteração de contratos IPC (`src/shared/ipcChannels.ts`, `src/main/preload.ts`, `src/main/IpcController.ts`), regras de negócio no backend ou schema MySQL; nenhum arquivo `.js` manual em `src/`.
2. **Perfis e permissões:**
   - **DM:** acesso total a gestão de campanhas, vínculo de jogadores, fichas, sessões/XP, bestiário, anotações do Mestre, disparo/configuração WhatsApp, ferramentas e APIs.
   - **PLAYER:** acesso somente às campanhas vinculadas, edição apenas do próprio perfil de jogador e próprios personagens/inventário, leitura de Diário/Sessões/Bestiário, ferramentas e APIs permitidas (sem controles administrativos de `DM`).
3. **Responsividade:** funcionamento sem conteúdo cortado nem rolagem horizontal em diferentes resoluções desktop (ex.: `1024×700`, `1280×800`, `1360×860+`) com painéis laterais recolhíveis.
4. **Compilação e testes obrigatórios após finalizar a Parte 3:**
   ```powershell
   node ".\node_modules\typescript\bin\tsc" --noEmit -p tsconfig.json
   node ".\node_modules\typescript\bin\tsc" --noEmit -p tsconfig.renderer.json
   npm run build
   npm test
   ```
   *(Incluindo revisão final de fluxos `DM` e `PLAYER` e apresentação do resumo dos arquivos alterados e melhorias realizadas.)*

---

## 🔧 Melhorias de Campanhas e Sessões Futuras (Plano em 3 Partes)

> **Contexto para a próxima sessão de IA:**  
> O usuário solicitou melhorias para facilitar o cadastro de múltiplas campanhas (já que na reformulação VTT o formulário de campanhas ficou restrito a Configurações) e permitir o cadastro de **sessões futuras agendadas** (além do registro de sessões já ocorridas).  
> **Regra obrigatória:** Pedir autorização explícita com tabelas antes de executar a **Parte 2** e a **Parte 3**.

### ✅ Parte 1 — Banco MySQL, Modelos, Validação e IPC para Sessões Futuras (`AGENDADA` vs `CONCLUIDA`) (Concluída)
- `src/shared/types.ts` — Criado `SessionStatus = 'AGENDADA' | 'CONCLUIDA'` e adicionado `status` em `SessionDTO` e `SessionInput`.
- `src/models/DomainModels.ts` — Atualizado `SessionModel` com `status` e `isScheduled()`.
- `src/database/SchemaManager.ts` — Adicionada coluna `status ENUM('AGENDADA', 'CONCLUIDA') NOT NULL DEFAULT 'CONCLUIDA'` na tabela `sessions` com migração idempotente (`ensureSessionStatusColumn`).
- `src/repositories/SessionRepository.ts` — Leitura e persistência de `status` no CRUD de sessões.
- `src/services/ValidationService.ts` — Validação de `status`: permite resumo/pauta opcional quando `status = 'AGENDADA'` e exige resumo quando `status = 'CONCLUIDA'`.
- `src/main/IpcController.ts` — Distribuição de XP restrita a sessões `CONCLUIDA` (inclusive na transição `AGENDADA` → `CONCLUIDA`), sincronização automática de `campaigns.next_session_at` com sessões agendadas e uso da data da sessão agendada nos lembretes WhatsApp.

### 🗺️ Parte 2 — Fluxo Rápido para Cadastrar Mais Campanhas (Pendente de Autorização)

| Ação | Arquivo | O que deve ser feito |
|---|---|---|
| **Modificar** | `src/renderer/index.html` | Adicionar botão `+ Nova Campanha` (`#sidebar-new-campaign-btn`) no cabeçalho da barra lateral (visível apenas para `DM`). |
| **Modificar** | `src/renderer/app.ts` | Conectar `#sidebar-new-campaign-btn` e o atalho da Visão Geral para abrir `SettingsView` já no formulário de criação (`openNewCampaignForm()`), respeitando visibilidade `DM` vs `PLAYER`. |
| **Modificar** | `src/renderer/views/OverviewView.ts` | Exibir botão `+ Nova Campanha` no banner da Visão Geral para `DM` mesmo quando já existem campanhas cadastradas. |
| **Modificar** | `src/renderer/views/SettingsView.ts` | Adicionar método `openNewCampaignForm()` e garantir abertura limpa do formulário para cadastrar múltiplas campanhas sem conflito com modo de edição. |

### 🗺️ Parte 3 — Interface de Sessões Futuras, Diário, Painel Rápido e Testes (Pendente de Autorização)

| Ação | Arquivo | O que deve ser feito |
|---|---|---|
| **Modificar** | `src/renderer/views/SessionView.ts` | Separar **Sessões Agendadas (Futuras)** e **Histórico de Sessões Realizadas**, adicionar botões **Agendar Sessão Futura** (`AGENDADA`) e **Registrar Sessão Realizada** (`CONCLUIDA`), além do botão **Concluir Sessão** nos agendamentos (preenchendo resumo e aplicando XP). |
| **Modificar** | `src/renderer/views/JournalView.ts` | Manter a crônica focada nas sessões `CONCLUIDA` e exibir aviso discreto quando houver sessões `AGENDADA` futuras. |
| **Modificar** | `src/renderer/components/QuickInfoPanel.ts` | Destacar a próxima sessão `AGENDADA` em **Próxima Sessão** e a última sessão `CONCLUIDA` em **Últimos Acontecimentos**. |
| **Modificar** | `src/renderer/views/OverviewView.ts` | Contabilizar sessões concluídas vs agendadas nas métricas e atividades recentes. |
| **Modificar** | `src/tests/runAllTests.ts` | Adicionar testes unitários para validação de sessão `AGENDADA` (resumo opcional) e `CONCLUIDA` (resumo obrigatório) e validar a coluna `status` na tabela `sessions`. |

### Critérios de Aceitação das Partes 2 e 3
1. Usuário `DM` consegue criar quantas campanhas desejar a partir da barra lateral, da Visão Geral ou de Configurações.
2. Usuário `DM` consegue agendar múltiplas sessões futuras sem precisar preencher resumo de acontecimentos nem distribuir XP antecipadamente, e posteriormente concluir a sessão agendada.
3. Usuário `PLAYER` continua com acesso somente leitura às sessões (agendadas e concluídas) e sem controles administrativos de `DM`.
4. Rodar e aprovar:
   ```powershell
   node ".\node_modules\typescript\bin\tsc" --noEmit -p tsconfig.json
   node ".\node_modules\typescript\bin\tsc" --noEmit -p tsconfig.renderer.json
   npm run build
   npm test
   ```
