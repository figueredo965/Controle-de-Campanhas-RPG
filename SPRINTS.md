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

## 🗺️ Parte 3 — Bestiário, Inventário, Ferramentas, APIs, Configurações e Integração Final (Pendente de Autorização)

> **Pedir autorização explícita ao usuário antes de editar ou remover qualquer arquivo abaixo.**

### Tabela de Arquivos da Parte 3

| Ação | Arquivo | O que deve ser feito |
|---|---|---|
| **Modificar** | `src/renderer/views/MonsterView.ts` | Reformular **Monstros/NPCs** com visual de statblock D&D 5e (divisores sutis, ND, CA, PV, dados de vida, deslocamento, modificadores de atributos e ações), filtro (`Todos`/`Monstros`/`NPCs`) + busca textual, formulário sob demanda, importação via API D&D 5e e tradução EN→PT-BR para `DM`; modo consulta limpo (somente leitura) para `PLAYER`. |
| **Criar** | `src/renderer/views/InventoryView.ts` | Criar módulo dedicado de **Inventário**: seletor de personagem da campanha ativa, resumo de carga total vs capacidade (`15 × FOR`) com barra visual, busca rápida de equipamentos na API D&D 5e (`api.searchDnd('equipment', ...)`), listagem categorizada e adição/remoção de itens respeitando permissões (`DM` ou dono do personagem). |
| **Criar** | `src/renderer/views/ToolsView.ts` | Criar módulo dedicado de **Ferramentas**: rolador de dados avançado com suporte a fórmulas (`NdX+M`, vantagem/desvantagem, histórico detalhado), calculadora interativa de modificadores, bônus de proficiência e progressão de XP/nível (1–20), além do conversor oficial de moedas D&D 5e (`PP`, `GP`, `EP`, `SP`, `CP`) via `api.convertCoins`. |
| **Criar** | `src/renderer/views/ApisView.ts` | Criar módulo dedicado de **APIs**: consulta completa na API D&D 5e (`monsters`, `spells`, `equipment`) com visualização detalhada, tradutor em tempo real EN→PT-BR (`MyMemory`) com botão de envio rápido dos resultados D&D, gerador de clima/ambientação RPG (`Open-Meteo`) e visualização de histórico de logs de notificação WhatsApp da campanha ativa. |
| **Criar** | `src/renderer/views/SettingsView.ts` | Criar módulo de **Configurações**: para `DM`, CRUD completo de campanhas (criar, editar nome/sistema/status/próxima sessão/descrição, selecionar e excluir mesa) e configuração em sessão do provedor WhatsApp (`link_only`, `cloud_api`, `evolution`, `callmebot`); para ambos os perfis (`DM` e `PLAYER`), informações da conta autenticada e preferências locais de layout (estado padrão dos painéis laterais). |
| **Modificar** | `src/renderer/app.ts` | Atualizar `AppController` para os 10 módulos (`overview`, `players`, `characters`, `journal`, `sessions`, `monsters`, `inventory`, `tools`, `apis`, `settings`), carregar dados consolidados da campanha ativa (campanha, jogadores vinculados, personagens, sessões, logs), gerenciar recolhimento dos painéis esquerdo e direito (com persistência local e adaptação responsiva), atualizar a topbar/identidade da campanha na sidebar, sincronizar o `QuickInfoPanel` e aplicar visibilidade/permissões por perfil (`DM` vs `PLAYER`). |
| **Modificar** | `src/renderer/index.html` | Remover a âncora temporária `#view-campaigns` após `app.ts` migrar para os 10 módulos definitivos. |
| **Remover** | `src/renderer/views/CampaignView.ts` | Remover view legada após transferência completa de suas responsabilidades para `OverviewView.ts`, `PlayersView.ts` e `SettingsView.ts`. |
| **Remover** | `src/renderer/views/ToolsApiView.ts` | Remover view legada após transferência completa de suas responsabilidades para `ToolsView.ts`, `ApisView.ts` e `SettingsView.ts`. |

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
