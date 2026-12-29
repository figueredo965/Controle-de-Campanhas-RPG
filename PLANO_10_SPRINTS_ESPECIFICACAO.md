# 📋 Auditoria Completa + Plano em 10 Sprints — Especificação Técnica (Plataforma RPG Desktop)

> **Projeto:** Controle de Campanhas de D&D (`C:\Users\bsant\Downloads\Projeto de controle de campanhas de D&D`)  
> **Documento de referência:** [especificacao_tecnica_plataforma_rpg_desktop.md](./especificacao_tecnica_plataforma_rpg_desktop.md)  
> **Repositório GitHub:** `https://github.com/figueredo965/Controle-de-Campanhas-RPG.git` (branch `main`)  
> **Objetivo:** Documento de *handoff* consolidado para que a IA **AntiGravity** execute cada uma das **10 sprints** em sessões futuras, utilizando a equipe de agentes especializados e realizando **commit + push obrigatório ao final de cada sprint** no repositório GitHub oficial.

---

## ⚠️ Regras Globais Obrigatórias (Para a IA AntiGravity em TODAS as Sprints)

1. **Autorização com Tabelas:** Antes de criar/editar arquivos, instalar pacotes, alterar schema do banco ou rodar commits/pushes, apresente uma tabela listando exatamente o que será alterado e aguarde aprovação do usuário.
2. **Sigilo de Credenciais:** **Nunca** leia, exiba, logue ou commite `.env`. Mantenha `.env`, `node_modules/` e `dist/` fora do Git (`.gitignore`). Nunca grave chaves de API (`FREESOUND_API_KEY`, `callmebot_apikey`, webhooks do Discord) em texto puro em logs ou erros.
3. **TypeScript Estrito (RNF01):** Todo código-fonte em `src/` deve ser `.ts` (sem `.js` manuais). No Renderer, use apenas `import type` ao importar de `src/shared/` e mantenha estilos em `src/renderer/styles/theme.css`.
4. **Caminho com `&` no Windows:** Nunca use `npx` via `cmd.exe`; use sempre:
   ```powershell
   node ".\node_modules\typescript\bin\tsc" --noEmit -p tsconfig.json
   node ".\node_modules\typescript\bin\tsc" --noEmit -p tsconfig.renderer.json
   npm run build
   npm test
   ```
5. **Preservação do que já funciona:** Não reescreva código classificado como `[CONCLUÍDO]`; evolua apenas itens `[PARCIAL]`, `[PENDENTE]` e os bugs/brechas documentados nesta auditoria.
6. **Commit e Push Obrigatório a cada Sprint (GitHub):**
   - Ao final de **cada sprint** (somente após `tsc --noEmit` Main/Renderer, `npm run build` e `npm test` passarem), execute commit seguindo *Conventional Commits* e `git push origin main` para o repositório oficial: **`https://github.com/figueredo965/Controle-de-Campanhas-RPG.git`** (branch `main`).
   - Antes do primeiro push da sessão, confirme o remote com `git remote -v`.
   - Antes de cada commit, rode obrigatoriamente `git status` e `git diff --staged --stat` para confirmar que `.env` e arquivos sensíveis **não** estão staged.

---

## 👥 Equipe de Agentes Especializados (Recuperada de `Agentes.txt`, commit `be334e0`)

O arquivo `Agentes.txt` foi removido do working tree no commit `f474ea2`, mas continua preservado no histórico do Git e resumido em [Sprints.md](./Sprints.md). Estes são os **7 agentes** utilizados nesta auditoria e que devem conduzir as 10 sprints:

| # | Agente | Responsabilidade Principal |
|---|---|---|
| **1** | **Orquestrador** | Divide tarefas por sprints, define contratos, coordena os agentes e valida critérios de aceitação + commits. |
| **2** | **Engenheiro Back-end (Electron + TypeScript)** | Mantém `src/main/`, `src/shared/`, `src/models/`, IPC, ciclo de vida desktop e correção de bugs. |
| **3** | **Engenheiro Front-end (Bootstrap 5 + TypeScript)** | Desenvolve toda a interface em `src/renderer/` (HTML, CSS tema dark RPG, views, componentes Konva/Canvas). |
| **4** | **Especialista em Segurança** | Audita IPC, SQL, XSS, path traversal, SSRF, criptografia, autenticação e `.env`, corrigindo brechas diretamente. |
| **5** | **Especialista em Banco de Dados** | Mantém conexão, migrações versionadas, schema relacional (`InnoDB`/FKs ou adapter SQLite) e repositórios parametrizados. |
| **6** | **Especialista em APIs** | Mantém e valida APIs externas (SRD D&D 5e, MyMemory, CallMeBot, Open-Meteo, Freesound), Discord Webhooks, plugins `.json` e LAN/WebSocket. |
| **7** | **Especialista em Regras de D&D (e Multi-Sistema)** | Valida matemática de RPG, fluxos de **Mestre (DM)** e **Jogadores (PLAYER)** e aderência multi-sistema. |

---

## 0. Protocolo Obrigatório de Auditoria Prévia (Seção 0 — Concluído)

### 0.1. Inventário Atual do Projeto (Resumo)
- **Stack atual:** Electron `31.7.7`, TypeScript `5.6.3`, Bootstrap `5.3.3`, Bootstrap Icons `1.11.3`, `mysql2` `3.11.3`, `bcryptjs` `2.4.3`, `howler` `2.2.4`, `konva` `10.14.0`, `dotenv` `16.4.5`.
- **Banco atual:** **MySQL remoto** com **12 tabelas `InnoDB`** (`users`, `campaigns`, `players`, `campaign_players`, `characters`, `character_items`, `sessions`, `monsters_npcs`, `notification_logs`, `campaign_audio_tracks`, `vtt_scenes`, `vtt_tokens`), queries 100% parametrizadas (`?`).
- **Back-end:** 10 repositórios, 8 serviços (`ValidationService`, `AuthService`, `ApiConfigService` com `safeStorage`, `DndRulesApiService`, `TranslationApiService`, `WhatsAppNotificationService`, `UtilityApiService`, `FreesoundApiService`), **59 canais IPC** em 10 namespaces (`auth`, `campaigns`, `players`, `characters`, `sessions`, `monsters`, `apis`, `audio`, `vtt`, `system`).
- **Front-end:** Shell dark RPG em 3 regiões, 11 views (`Auth`, `Overview`, `Players`, `Character`, `Journal`, `Session`, `Tabletop`, `Monster`, `Inventory`, `Tools`, `Apis`, `Settings`), `QuickInfoPanel`, `AudioManager` (Howler.js) e `VttCanvasBoard` (Konva.js em 5 camadas).
- **Testes:** `runAllTests.ts`, `dbCheck.ts` e `apiSmokeTest.ts` (faltam testes de `IpcController` e repositórios).

### 0.2. Checklist Consolidado vs. Especificação Técnica

#### Módulos Funcionais (Seção 2)
| Módulo | Requisito | Status | Diagnóstico Resumido |
|---|---|---|---|
| **2.1 `character-engine`** | CRUD básico de personagem e inventário | `[PARCIAL]` | Funciona para D&D 5e (`name`, `race`, `characterClass`, `level`, `hpCurrent/Max`, `armorClass`, `xp`, 6 atributos, `notes`, itens). Falta `updateItem()`. |
| **2.1 `character-engine`** | Templates multi-sistema (5e, 5.5, T20, Ordem, V5, Daggerheart) & Construtor próprio | `[PENDENTE]` | 100% acoplado a D&D 5e. `campaigns.system_version` é string livre; sem `SystemSchema`. |
| **2.1 `character-engine`** | Folha visual clássica **3 colunas estilo Roll20** + cabeçalho completo | `[PENDENTE]` | Hoje são cards empilhados + painel lateral simples. Faltam subclasse, multiclasse, sub-raça, tipo de criatura, antecedente, alinhamento, logo. |
| **2.1 `character-engine`** | Barra `PÚBLICO \| MESTRE` e `VANTAGEM \| NORMAL \| DESVANTAGEM` + abas completas | `[PENDENTE]` | Ausentes na ficha (vantagem/desvantagem só isolado em `ToolsView`). Sem abas `BASE \| BIO \| MAGIAS`, Missões, História, Relacionamentos, Galeria, Títulos, Tokens, Documentos. |
| **2.1 `character-engine`** | Salvaguardas, Perícias, Inspiração, Percepção Passiva, Proficiências/Idiomas | `[PENDENTE]` | Apenas `Prof +X` calculado; nenhum desses blocos existe. |
| **2.1 `character-engine`** | CA derivada, Iniciativa, Deslocamento, PV Temp, Dano/Cura, Dados de Vida, Testes contra a Morte | `[PARCIAL]` | Apenas `armorClass` simples e `hpCurrent/Max` com `-1/+1`. |
| **2.1 `character-engine`** | Ataques/Conjuração configuráveis (engrenagem), Mod. Global de Dano, RD, Descanso Curto/Longo | `[PENDENTE]` | Inexistentes. |
| **2.1 `character-engine`** | Integração API SRD com a ficha | `[PARCIAL]` | Busca apenas `equipment` em `CharacterView`/`InventoryView`; sem importação de magias/raças/classes/armas e sem cache offline. |
| **2.2 `handout-studio`** | Criador nativo completo (categorias, templates, papel/envelhecimento/bordas queimadas, manchas/carimbos, PNG, impressão, 3D, envio à campanha) | `[PENDENTE]` | Módulo totalmente ausente (sem DB, IPC ou UI). |
| **2.3 `map-creator`** | Criador nativo de mapas (modelos base, prompt opcional, modal de configuração, editor livre, biblioteca "Meus Mapas Desenhados") | `[PENDENTE]` | Módulo totalmente ausente (sem DB, IPC ou UI). |
| **2.4 `campaign-manager`** | CRUD de campanhas, jogadores, sessões (`AGENDADA`/`CONCLUIDA`) e XP | `[CONCLUÍDO]` | Implementado (falta distribuição seletiva de XP por jogador presente). |
| **2.4 `campaign-manager`** | Árvore de pastas/entidades (`LoreEntry`), visibilidade `private_gm \| shared_players`, `@menções`, linha do tempo com pendências | `[PENDENTE]` | Hoje há apenas lista de sessões concluídas, descrição da campanha e notas do DM presas em `localStorage`. |
| **2.5 `vtt-engine`** | Cenas, 5 camadas base (`map`, `grid`, `drawings`, `tokens`, `fog`), zoom/pan, snap, régua, áreas, desenho, ping | `[PARCIAL]` | Base Konva funcional, mas há bugs (recriação do canvas, fog após "Revelar Tudo", rotação de label/PV, largura `LINE` 2,5ft, diagonal régua) e faltam Camada de Objetos, Camada do Mestre e grade livre calibrável. |
| **2.5 `vtt-engine`** | Linha de Visão dinâmica (LoS), bloqueadores de luz, clima/partículas | `[PENDENTE]` | Totalmente ausentes. |
| **2.5 `vtt-engine`** | Tokens (recorte circular/quadrado, presets, condições, sync bidirecional PV↔ficha) | `[PARCIAL]` | Apenas recorte circular; sem condições; PV copiado apenas na criação (não sincroniza). |
| **2.5 `vtt-engine`** | Fila de iniciativa/turnos integrada aos tokens + duração de efeitos | `[PENDENTE]` | Totalmente ausente. |
| **2.5 `vtt-engine`** | Integração com `map-creator` e visualização 3D de handouts | `[PENDENTE]` | Depende das Sprints 8 e 9. |
| **2.6 `gm-tools`** | Bestiário básico com statblock D&D 5e, importação API e tradução EN→PT-BR | `[CONCLUÍDO]` | Funciona para D&D 5e, mas trunca em 5 ações, não esconde de `PLAYER` (spoiler) e falta filtro ND/tamanho/tipo/origem `official \| homebrew` + `system_id` + botão enviar ao VTT. |
| **2.6 `gm-tools`** | Forja de Nomes e Tabelas aleatórias editáveis | `[PENDENTE]` | Ausentes em `ToolsView`. |
| **2.6 `gm-tools`** | Áudio / Soundboard (`bgm`, `ambience`, `sfx`, arquivos locais + Freesound CC) | `[PARCIAL]` | Funcional, mas acoplado à `SessionView`, sem sliders por canal no próprio painel, sem cópia de áudios locais para `userData`, bugs menores em `AudioManager.ts`. |
| **2.7 `companion-view`** | Visão mobile / segunda tela servida via rede | `[PENDENTE]` | Totalmente ausente. |

#### Entidades do Modelo de Dados (Seção 3)
| Entidade (Spec) | Atual no MySQL | Status | Resumo |
|---|---|---|---|
| `Campaign` | `campaigns` | `[PARCIAL]` | Falta `updated_at` e FK `system_id` (hoje `system_version` texto livre). |
| `SystemSchema` | *(inexistente)* | `[PENDENTE]` | 8/8 campos pendentes. |
| `Character` | `characters` + `character_items` | `[PARCIAL]` | 7 `[CONCLUÍDO]`, 5 `[PARCIAL]`, 36 `[PENDENTE]`. |
| `Handout` | *(inexistente)* | `[PENDENTE]` | 19/19 campos pendentes. |
| `CustomMap` | *(inexistente)* | `[PENDENTE]` | 13/13 campos pendentes. |
| `LoreEntry` | *(inexistente)* | `[PENDENTE]` | 7/7 campos pendentes. |
| `MapScene` | `vtt_scenes` | `[PARCIAL]` | Falta `custom_map_id` e `weather_effect`. |
| `Token` | `vtt_tokens` | `[PARCIAL]` | Falta `conditions` e escala fracionária; `reference_id` polimórfico sem limpeza de órfãos. |
| `Creature` | `monsters_npcs` | `[PARCIAL]` | Falta `system_id`, `is_homebrew`, `stat_block_json` extensível e `visibility`. |
| `SessionLog` | `sessions` | `[PARCIAL]` | Falta `roll_history_json` e notas privadas do DM vs resumo público. |

#### APIs, Integrações e Padrões (Seção 4)
| Item | Status | Situação Atual |
|---|---|---|
| **1. API Sistemas / SRD (D&D 5e) + cache offline** | `[PARCIAL]` | Online via `dnd5eapi.co` (`monsters`, `spells`, `equipment`), mas cache apenas em RAM (15 min), sem `races`/`classes` e preso em `api/2014`. |
| **2. API Interna de Plugins / Homebrew (`.json`)** | `[PENDENTE]` | Inexistente. |
| **3. Importação `.uvtt` / `.dd2vtt`** | `[PENDENTE]` | Aceita apenas `.png/.jpg/.jpeg/.webp`. |
| **4. Webhooks (Discord)** | `[PENDENTE]` | Inexistente (hoje apenas WhatsApp CallMeBot/`wa.me`). |
| **5. Servidor Local (LAN / WebSocket)** | `[PENDENTE]` | Inexistente. |
| **6. Backup e Portabilidade (`.zip` / JSON / MD / PDF)** | `[PENDENTE]` | Inexistente. |

#### Principais Bugs e Vulnerabilidades Encontrados na Auditoria (Para Corrigir nas Sprints)
- **[SEGURANÇA — ALTA]** `ApiConfigService.ts`: fallback silencioso para Base64 em texto claro se `safeStorage` indisponível.
- **[SEGURANÇA — ALTA]** `IpcController.ts` (`api:whatsapp-set-config`) / `ValidationService.ts`: não valida `provider` nem exige `https://` / host seguro em `whatsapp.apiUrl` (risco de SSRF e exfiltração de `callmebotApiKey`).
- **[SEGURANÇA — ALTA]** `PlayerRepository.ts` / `IpcController.ts`: `callmebot_apikey` em texto puro no MySQL e retornada em DTOs para outros `PLAYER`s da mesma mesa; `api:whatsapp-logs` expõe telefones/mensagens a todos os jogadores; `findAll(userId)` inclui `OR user_id IS NULL`.
- **[SEGURANÇA — ALTA]** `CampaignRepository.ts` / `PlayerRepository.ts` / `AuthService.ts`: autorização concedida por `LOWER(p.email)` sem verificação de e-mail + auto-cadastro livre como `DM`.
- **[SEGURANÇA — MÉDIA]** `AuthService.ts` (sem rate limit/lockout, sem dummy compare, token de sessão não validado em `IpcController`), `IpcController.ts` (sem checagem de `event.senderFrame`, `formatSafeError` não mascara segredos dinâmicos nem `callmebotApiKey`, `startsWith` case-sensitive no Windows sem `realpath`, `api:utility-coins` sem validação de tipos), `ValidationService.ts` (áudio local sem bloqueio de `..`/extensão).
- **[BUG — CSP / VTT]** `src/renderer/index.html`: `img-src 'self' data:;` bloqueia URLs `file:///` e `https://` usadas por `VttCanvasBoard.toSafeImageUrl()`.
- **[BUG — REGRAS]** `ToolsView.ts`: `isCrit`/`isFumble` olha para os dois dados em Vantagem/Desvantagem em vez de apenas o dado escolhido; `DndRulesHelper.getNextLevelXp()` sem `Math.floor`; matemática duplicada entre `DndRulesHelper.ts` e `DomHelper.ts`; `MonsterView.ts` trunca importação em 5 ações e vaza statblocks/notas para `PLAYER`.
- **[BUG — VTT / UX]** `TabletopView.ts` recria todo o `VttCanvasBoard` ao abrir/fechar gaveta ou modal; `VttCanvasBoard.ts` não reativa `fogLayer` após `revealAllFog()`, névoa do jogador com `opacity: 0.95`, label/barra PV giram junto com token, `LINE` com largura `gridSize/2`, listener `keydown` sem `destroy()`; `QuickInfoPanel.ts` recria DOM e perde foco das notas do DM ao rolar dado; `AudioManager.ts` não salva `timeoutId` em `retireSlotWithFade()` e reporta buffering como `paused`.
- **[ARQUITETURA]** **Divergência MySQL remoto vs. Offline-First (SQLite):** `MainApplication.ts` encerra o app (`app.quit()`) se o MySQL remoto estiver offline. Definir na Sprint 1 se o banco principal migrará para SQLite local (com sync opcional), manterá MySQL endurecido (`ssl`, `timezone: 'Z'`) + cache offline local, ou usará Adapter híbrido.

---

## 🗺️ Divisão Executiva das 10 Sprints

```mermaid
flowchart LR
  S1["S1: Segurança, Bugs & Fundação"] --> S2["S2: Multi-Sistema & Plugins"]
  S2 --> S3["S3: Ficha 3 Colunas (Parte 1)"]
  S3 --> S4["S4: Combate Ficha, Abas & Dados"]
  S4 --> S5["S5: Lore, Sigilo & Bestiário"]
  S5 --> S6["S6: VTT Combate & Iniciativa"]
  S6 --> S7["S7: LoS Dinâmico, Clima & .uvtt"]
  S7 --> S8["S8: Map Creator"]
  S8 --> S9["S9: Handout Studio & Mixer"]
  S9 --> S10["S10: LAN/WS, Mobile, Discord & .zip"]
```

---

## 📅 Detalhamento Completo das 10 Sprints (Para Execução da IA AntiGravity)

---

### Sprint 1 — Hardening de Segurança, Correção de Bugs Críticos, Fundação Offline-First e Cache SRD

- **Agentes envolvidos:** `1-Orquestrador`, `4-Segurança`, `5-Banco de Dados`, `2-Back-end`, `6-APIs`, `7-Regras D&D`
- **Objetivo:** Sanar as vulnerabilidades altas/médias, corrigir bugs estruturais existentes, unificar regras base e preparar a camada de persistência + cache offline do SRD antes de criar novos módulos.
- **Escopo de Tarefas:**
  1. **Segurança Crítica:**
     - Remover fallback Base64 silencioso em `ApiConfigService.ts` (recusar gravação em claro se `safeStorage` indisponível).
     - Validar `provider` e `apiUrl` em `api:whatsapp-set-config` (exigir `https://` + bloqueio de IPs privados/loopback/allowlist `api.callmebot.com`).
     - Proteger `callmebot_apikey` (não expor em DTOs retornados a `PLAYER`; criptografar ou isolar no Main) e restringir `api:whatsapp-logs` (DM ou próprios logs).
     - Revisar `PlayerRepository.findAll` (remover `OR user_id IS NULL`), vínculo automático por e-mail não verificado, `requireVerifiedSenderFrame(event)` no `IpcController.handle()`, `formatSafeError` (incluir segredos dinâmicos + `callmebotApiKey`), `fs.realpath()` + comparação case-insensitive no Windows para assets VTT, validação de `sourceType === 'local'` em áudio e validação numérica em `api:utility-coins`.
     - Ajustar `AuthService` (rate limiting básico, dummy compare, expiração/validação de sessão).
  2. **CSP e Correções Rápidas de Bugs Existentes:**
     - Ajustar política de imagens (`index.html` / protocolo seguro `app-asset://` ou regra controlada para `userData`) para carregar mapas e tokens sem bloqueio.
     - Corrigir `isCrit`/`isFumble` em Vantagem/Desvantagem (`ToolsView.ts`), `getNextLevelXp()` com `Math.floor` (`DndRulesHelper.ts`), remover duplicação matemática em `DomHelper.ts`.
     - Corrigir `QuickInfoPanel.ts` (não destruir `<textarea>` de notas do DM ao rolar dado) e `AudioManager.ts` (rastrear `fadeTimerId`, corrigir estado `paused` no load).
     - Corrigir `CHARACTER_CREATE`/`UPDATE` validando vínculo de `playerId` para o DM e `SessionRepository.update()` resetando `reminder_sent` ao reagendar.
  3. **Fundação de Banco e SRD Offline:**
     - Executar a decisão arquitetural definida pelo usuário (**Adapter SQLite offline-first**, **MySQL com `ssl`, `timezone: 'Z'` + cache offline local**, ou **Adapter híbrido**).
     - Adicionar tabela `schema_migrations`, `campaigns.updated_at`, `UNIQUE(campaign_id, session_number)` e padronizar `DATETIME`.
     - Expandir `DndRulesApiService` para suportar `races`, `classes`, `features` e persistir **cache local offline** (com fallback automático quando sem internet e suporte a base JSON local).
  4. **Testes:** Atualizar `runAllTests.ts` com testes das correções de segurança, `IpcController` (permissões `DM`/`PLAYER`) e cache offline SRD.
- **Critérios de Aceitação:**
  - Zero brechas ALTAS pendentes.
  - `isCrit`/`isFumble` corretos em Vantagem/Desvantagem.
  - Imagens de mapa/token carregam normalmente respeitando a CSP.
  - SRD funciona em cache local offline após consulta.
  - `tsc --noEmit` (Main/Renderer), `npm run build` e `npm test` aprovados.
- **Commit e Push Obrigatório (GitHub):**
  ```powershell
  git status
  git add -A
  git commit -m "fix(core): endurece seguranca, corrige bugs criticos e adiciona cache offline SRD (Sprint 1)"
  git push origin main
  ```
  *(Confirmar que `.env` não está staged e que o remote `origin` aponta para `https://github.com/figueredo965/Controle-de-Campanhas-RPG.git`.)*
- **Status atual:** `[PARCIALMENTE VALIDADO — COMMIT c41af9f]` — Código entregue, `tsc --noEmit` (Main/Renderer) e `npm run build` aprovados, **9/10 suítes** do `npm test` aprovadas. Pendências bloqueadas pelo `ETIMEDOUT` do MySQL remoto consolidadas na seção **Pendências e Bloqueios das Sprints 1 e 2** abaixo.

---

### Sprint 2 — Motor Multi-Sistema (`SystemSchema`), Construtor Próprio e API de Plugins `.json`

- **Agentes envolvidos:** `1-Orquestrador`, `5-Banco de Dados`, `2-Back-end`, `7-Regras D&D`, `3-Front-end`, `6-APIs`
- **Objetivo:** Desacoplar o sistema do *hardcode* exclusivo de D&D 5e criando o motor declarativo de sistemas (`SystemSchema`), o construtor de sistema próprio e o loader de pacotes/plugins `.json`.
- **Escopo de Tarefas:**
  1. **Banco & Contratos (`SystemSchema`):**
     - Criar tabela/coleção `system_schemas` (`id`, `name`, `version`, `attributes`, `saving_throws`, `skills`, `resources`, `formulas`) + `campaigns.system_id` (mantendo compatibilidade retroativa com `system_version`).
     - Criar DTOs, `SystemSchemaModel`, `SystemSchemaRepository`, validação de schema JSON (`ValidationService`) e canais IPC (`SYSTEM_SCHEMA_*`).
  2. **Templates Nativos Pré-instalados (`.json` declarativos):**
     - **D&D 5e (2014)** e **D&D 5.5 (2024)** (incluindo diferenças de descanso longo e antecedente).
     - **Tormenta20** (atributos diretos, PM, Defesa, RD numérica, Tibar).
     - **Ordem Paranormal** (AGI/FOR/INT/PRE/VIG, pool d20, PV/PE/SAN, NEX).
     - **Vampiro: A Máscara (V5)** (9 atributos, pool d10 + Dados de Fome, Vitalidade/Força de Vontade).
     - **Daggerheart** (2d12 Hope & Fear, Evasion, Armor Thresholds, HP/Stress/Hope).
     - Suporte extensível a sistemas comunitários brasileiros (ex.: **Tagmar**).
  3. **Construtor de Sistema Próprio (UI):**
     - Nova tela/aba em Configurações ou menu para criar, duplicar, editar (editor visual + editor JSON validado) e excluir sistemas próprios dentro do app.
     - Seletor de `system_id` na criação/edição de campanhas (`SettingsView.ts`).
  4. **API Interna de Plugins / Homebrew (`.json`):**
     - Diretório seguro em `userData/plugins/` + loader dinâmico com validação estrita de schema (sem `eval`/execução de código arbitrário) suportando pacotes de sistemas, bestiários, templates de handouts, modelos de mapas e tabelas aleatórias.
- **Critérios de Aceitação:**
  - Usuário consegue criar um sistema próprio (visual ou JSON), salvá-lo e vinculá-lo a uma campanha.
  - Todos os 6 templates oficiais carregam sem erros e passam na validação de schema.
  - Pacote `.json` inválido é rejeitado com mensagem amigável sem derrubar o app.
  - Builds e testes aprovados.
- **Commit e Push Obrigatório (GitHub):**
  ```powershell
  git add -A
  git commit -m "feat(systems): implementa SystemSchema multi-sistema, construtor proprio e loader JSON (Sprint 2)"
  git push origin main
  ```
- **Status atual:** `[PARCIALMENTE VALIDADO — COMMIT 570331a]` — Código entregue, `tsc --noEmit` (Main/Renderer) e `npm run build` aprovados, **10/10 suítes unitárias/segurança/plugins/IPC/build** aprovadas com `SKIP_DB_TEST=1`. Pendências bloqueadas pelo `ETIMEDOUT` do MySQL remoto consolidadas na seção **Pendências e Bloqueios das Sprints 1 e 2** abaixo.

---

### Sprint 3 — `character-engine` (Parte 1): Modelo Completo e Folha Visual Clássica em 3 Colunas

- **Agentes envolvidos:** `1-Orquestrador`, `5-Banco de Dados`, `2-Back-end`, `3-Front-end`, `7-Regras D&D`
- **Objetivo:** Expandir integralmente a entidade `Character` conforme a Seção 3 e redesenhar `CharacterView.ts` como uma **folha clássica de RPG em 3 colunas estilo Roll20** (sem aspecto de planilha genérica).
- **Escopo de Tarefas:**
  1. **Banco, Domínio, Repositório e IPC (`Character`):**
     - Adicionar/migrar os 36 campos pendentes da Seção 3 preservando colunas base existentes: `type (pc|npc)`, `race_species`, `subrace`, `creature_type`, `classes_json` (multiclasse/subclasse), `background_ascendant`, `alignment`, `inspiration`, `hp_temp`, `hit_dice_total`, `hit_dice_current`, `hit_die_type`, `death_saves_success`, `death_saves_fail`, `damage_resistances_json`, `initiative_bonus`, `speed`, `passive_perception`, `roll_visibility (public|gm)`, `roll_mode (advantage|normal|disadvantage)`, `attributes_json`, `saving_throws_json`, `skills_json`, `proficiencies_languages_json`, `attacks_spells_json`, `global_damage_modifiers_json`, `features_resources_json`, `personality_traits`, `ideals`, `bonds`, `flaws`, `quests_tasks_json`, `custom_tabs_json`, `lore`, `titles_json`, `gallery`, `relationships`, `visibility`.
     - Atualizar `CharacterModel`, `CharacterRepository`, `ValidationService`, `IpcController` e `ApiClient`.
  2. **Cabeçalho & Barra de Rolagem Rápida (`CharacterView.ts`):**
     - Logo do sistema, Nome, Classe/Subclasse (multiclasse), Nível, Raça/Espécie/Sub-raça, Tipo de Criatura, Antecedente/Ascendente, Alinhamento e XP.
     - Barra de rolagem rápida: alternadores **`PÚBLICO | MESTRE`** e **`VANTAGEM | NORMAL | DESVANTAGEM`**.
     - Sub-abas **`BASE | BIO | MAGIAS`** + barra de acesso rápido (`Inventário`, `Missões / Afazeres`, `Visão geral`, `História`, `Relacionamentos`, `Galeria`, `Ficha técnica`, `Títulos`, `Tokens`, `Anotações`, `Documentos`).
  3. **Layout Visual 3 Colunas (Aba `BASE` — Estilo Roll20):**
     - **Coluna Esquerda:** Cards verticais de atributos (`FOR`, `DES`, `CON`, `INT`, `SAB`, `CAR`) com modificador em destaque e valor base em selo oval/circular (clicáveis para rolar), **Inspiração**, **Bônus de Proficiência**, **Salvaguardas** (checkbox + valor + rolagem), **Perícias** (checkbox/expertise + bônus + atributo + rolagem), **Sabedoria Passiva (Percepção)** e bloco de **Proficiências & Idiomas**.
     - **Coluna Central (Topo):** Badges visuais de **CA** (suporte a armadura/escudo/RD), **Iniciativa** e **Deslocamento**; **Pontos de Vida** (Máx, Atual em destaque, **PV Temp**), controles rápidos de **Dano / Cura** com seletor de alvo/recurso (PV/Temp/RD), **Dados de Vida** (atual/total e tipo, ex.: `D10`) e **Testes contra a Morte** (3 Sucessos / 3 Falhas com regra de 1 nat / 20 nat).
     - Molduras, badges e botões de rolagem integrados em `src/renderer/styles/theme.css` respeitando a paleta VTT.
- **Critérios de Aceitação:**
  - Ficha visualmente estruturada em 3 colunas estilo Roll20 (responsiva sem scroll horizontal em `1280×800` e `1360×860+`).
  - Clicar em atributo, salvaguarda ou perícia dispara rolagem real respeitando `PÚBLICO | MESTRE` e `VANTAGEM | NORMAL | DESVANTAGEM`.
  - PV Temp absorve dano antes do PV atual; Testes contra a Morte e CA/Percepção Passiva recalculam corretamente.
  - Builds e testes aprovados.
- **Commit e Push Obrigatório (GitHub):**
  ```powershell
  git add -A
  git commit -m "feat(character): expande modelo Character e implementa folha classica 3 colunas (Sprint 3)"
  git push origin main
  ```
- **Status atual:** `[PARCIALMENTE VALIDADO — SPRINT 3]` — Código entregue, `tsc --noEmit` (Main/Renderer) e `npm run build` aprovados, **11/11 suítes** do `npm test` aprovadas com `SKIP_DB_TEST=1`. Migração `004_character_extended_sheet` e *smoke test* visual no Electron pendentes até reativação do MySQL remoto.

---

### Sprint 4 — `character-engine` (Parte 2): Ataques/Conjuração, Descansos, Inventário Real, Abas e Rolador Persistente

- **Agentes envolvidos:** `1-Orquestrador`, `3-Front-end`, `2-Back-end`, `5-Banco de Dados`, `7-Regras D&D`, `6-APIs`
- **Objetivo:** Completar a funcionalidade de mesa da ficha (combate, recursos, descansos, todas as abas complementares, inventário real com moedas e rolador avançado persistente).
- **Escopo de Tarefas:**
  1. **Ataques, Conjuração e Modificadores (Coluna Central Inferior):**
     - Lista compacta `NOME | ATQ | DANO/TIPO` com rolagem direta ao clicar.
     - Botão de engrenagem expandindo edição completa: nome, atributo de ataque, proficiência, alcance, bônus mágico, alcance de crítico, dados/tipo de dano, crítico, salvaguarda (atributo + CD), efeito do teste, *Weapon Mastery* (5.5) e descrição.
     - Bloco **Modificador Global de Dano** com toggles (ex.: *Smite*, *Fúria*, buffs).
  2. **Personalidade, RD, Recursos e Descansos (Coluna Direita):**
     - Blocos de **Traços de Personalidade**, **Ideais**, **Vínculos**, **Defeitos** e **Redução/Resistência a Dano** (com toggle ativar/desativar).
     - **Recursos da Classe/Raça** com contadores de uso, filtro rápido e botões **Descanso Curto** e **Descanso Longo** (restaurando PV, dados de vida e recursos conforme regra 5e vs 5.5).
  3. **Abas Complementares da Ficha + Inventário Real + *Level Up*:**
     - Implementar abas `MAGIAS` (espaços, preparação, ritual, concentração), `Inventário` (integrado à ficha + `updateItem()`, moedas `PP/GP/EP/SP/CP` com peso, carga considerando tamanho/*Powerful Build*/sobrecarga e alerta visual, armadura/escudo recalculando CA), `Missões / Afazeres`, `Visão geral`, `História`, `Relacionamentos`, `Galeria`, `Ficha técnica`, `Títulos`, `Tokens` (vinculados ao VTT), `Anotações` e `Documentos`.
     - Importação direta da API do sistema (itens, magias, armas, raças e habilidades) para os blocos da ficha usando o cache offline.
     - Fluxo guiado de **Avanço de Nível (*Level Up*)**.
  4. **Rolador Avançado e `SessionLog.roll_history_json`:**
     - Parser avançado (`NdXkhY`, `4d6kh3`, `1d8+1d6+4`, crítico dobrando apenas os dados) com `crypto.getRandomValues()` no lugar de `Math.random()`.
     - Persistir histórico de rolagens da sessão no banco (`sessions.roll_history_json`), respeitando `PÚBLICO | MESTRE` (sussurro oculto para outros jogadores).
     - Adaptar motor da ficha para ler os `SystemSchema` criados na Sprint 2 (garantindo que D&D 5e/5.5, T20, Ordem, V5 e Daggerheart renderizem atributos/barras/rolagens coerentes).
- **Critérios de Aceitação:**
  - Ataques com engrenagem, modificador global de dano e descansos curto/longo funcionando e persistindo no banco.
  - Todas as abas complementares da ficha acessíveis e salvando dados.
  - Rolagens gravadas em `roll_history_json` e visibilidade `MESTRE` respeitada.
  - Builds e testes aprovados.
- **Commit e Push Obrigatório (GitHub):**
  ```powershell
  git add -A
  git commit -m "feat(character): adiciona ataques configuraveis, descansos, abas e rolador persistente (Sprint 4)"
  git push origin main
  ```
- **Status atual:** `[PARCIALMENTE VALIDADO — SPRINT 4]` — Código entregue, `tsc --noEmit` (Main/Renderer) e `npm run build` aprovados, **12/12 suítes** do `npm test` aprovadas com `SKIP_DB_TEST=1`. Migração `005_character_coins_spells_and_session_rolls` e *smoke test* visual no Electron pendentes até reativação do MySQL remoto.

---

### Sprint 5 — `campaign-manager` (`LoreEntry`, Sigilo Anti-Spoiler, `@Menções`) e `gm-tools` (Bestiário & Geradores)

- **Agentes envolvidos:** `1-Orquestrador`, `5-Banco de Dados`, `2-Back-end`, `3-Front-end`, `7-Regras D&D`, `4-Segurança`
- **Objetivo:** Transformar o gerenciamento de campanha em um hub estruturado de *lore* com controle de spoilers, completar o bestiário multi-sistema e construir a Forja de Nomes e tabelas aleatórias.
- **Escopo de Tarefas:**
  1. **`campaign-manager` e `LoreEntry`:**
     - Criar tabela/repositório/IPC `lore_entries` (`id`, `campaign_id`, `category`: `location|faction|item|note|handout`, `parent_id`, `title`, `content_md`, `tags`, `visibility`: `private_gm|shared_players`).
     - Migrar notas privadas do Mestre (`QuickInfoPanel` e `JournalView`) de `localStorage` para o banco.
     - Implementar **árvore de pastas/entidades** centralizada (sessões, cenas, NPCs, facções, locais, itens, documentos/handouts, mapas, segredos).
     - Parser seguro (XSS-safe!) de Markdown + **menções cruzadas clicáveis** (`@NPC`, `@Local`, `@Handout`).
     - **Diário e linha do tempo** com pendências pós-jogo, notas privadas do DM vs resumo público em `SessionView`, e **distribuição seletiva de XP** (escolher jogadores presentes).
     - Renomear botão `"Notificar Jogadores"` para `"Enviar Resumo"` em sessões concluídas.
  2. **Blindagem Anti-Spoiler e Bestiário Completo (`MonsterView.ts`):**
     - Adicionar `system_id`, `is_homebrew`, `stat_block_json` completo e `visibility` (`private_gm | shared_players`) em `monsters_npcs` (jogadores não veem PV/CA/ND/ações/notas de monstros privados!).
     - Corrigir truncamento na importação da API D&D 5e (remover `.slice(0, 5)`, importar ações especiais, reações, ações lendárias, salvaguardas, perícias, sentidos, resistências/imunidades, idiomas, origem da CA e XP).
     - Filtros por **sistema**, **ND/Nível**, **tipo**, **tamanho** e **origem (`official | homebrew`)**.
     - Permitir biblioteca global entre campanhas e botão **"Adicionar ao Combate / VTT"**.
  3. **Forja de Nomes, Tabelas Aleatórias e Utilitários (`ToolsView.ts`):**
     - **Forja de Nomes** por cultura/tema (NPCs, cidades, tavernas, itens).
     - **Tabelas Aleatórias Editáveis** (ganchos, tesouros, encontros) persistidas e extensíveis via plugins `.json`.
     - Balanceador de encontros (XP threshold 5e / orçamento 5.5) e tabela *offline* de clima (fallback quando Open-Meteo estiver indisponível).
- **Critérios de Aceitação:**
  - `PLAYER` não consegue ler notas privadas do DM, entradas `private_gm` nem statblocks ocultos via UI ou IPC.
  - `@NPC`, `@Local` e `@Handout` viram links navegáveis sem risco XSS.
  - Bestiário importa statblocks completos sem truncar ações e envia criaturas ao VTT.
  - Forja de Nomes e tabelas aleatórias editáveis funcionam 100% offline.
  - Builds e testes aprovados.
- **Commit e Push Obrigatório (GitHub):**
  ```powershell
  git add -A
  git commit -m "feat(lore,gm-tools): implementa LoreEntry, anti-spoiler, bestiario completo e geradores (Sprint 5)"
  git push origin main
  ```

---

### Sprint 6 — `vtt-engine` (Parte 1): Camadas Completas, Tokens Avançados, Iniciativa e Correções Konva

- **Agentes envolvidos:** `1-Orquestrador`, `3-Front-end`, `2-Back-end`, `5-Banco de Dados`, `7-Regras D&D`
- **Objetivo:** Corrigir todas as dívidas técnicas do VTT atual e evoluir `VttCanvasBoard.ts` / `TabletopView.ts` para um verdadeiro tabuleiro de combate com camadas completas, tokens sincronizados e fila de iniciativa.
- **Escopo de Tarefas:**
  1. **Correções Konva/UX Existentes:**
     - Eliminar recriação destrutiva do `VttCanvasBoard` ao alternar gaveta de tokens ou modal de cena (manter zoom/pan).
     - Corrigir `fogLayer` após `revealAllFog()`, ajustar opacidade da névoa para `PLAYER` (`1.0`), separar `labelGroup`/barra de PV da rotação do token.
     - Corrigir largura de `LINE` (5 ft = `gridSize`), cálculo diagonal 5-10-5 na régua + snap opcional, separar arrays de desenho livre vs áreas de magia (com exclusão individual e borracha/undo para `PLAYER`), adicionar cor/opacidade da grade no modal de cena, confirmação antes de excluir cena e `destroy()` para listener global `keydown`.
     - Limpar arquivos órfãos em `userData/vtt-assets` ao excluir cenas/tokens e tokens órfãos ao excluir personagem/criatura.
  2. **Camadas Novas e Grade Calibrável:**
     - Adicionar **Camada de Objetos (`objectsLayer`)** e **Camada do Mestre (`gmLayer`)** dedicada para armadilhas, gatilhos e notas ocultas (visíveis apenas ao `DM`).
     - Adicionar **grade livre calibrável** (offset X/Y e escala) para alinhar mapas com grade pré-desenhada.
  3. **Tokens Avançados e Sincronização Bidirecional:**
     - Adicionar `conditions` (array JSON com ícone + duração em rodadas) e `scale` fracionária em `vtt_tokens`.
     - Suporte a recorte nativo **circular ou quadrado** (com zoom/enquadramento da imagem) e presets rápidos de borda (`aliado | inimigo | neutro`).
     - **Sincronização bidirecional** de PV/recurso entre `Token` e `Character` vinculada (com input numérico de dano/cura no inspetor, sem perder foco ao atualizar).
     - Integrar `TabletopView` ao `refreshAll` em `app.ts`.
  4. **Iniciativa e Combate Integrados ao VTT:**
     - Rastreador de **Iniciativa / Fila de Turnos** integrado aos tokens (rolar iniciativa, ordenar, destacar token ativo no mapa, avançar turno/rodada, decrementar duração de condições automaticamente).
- **Critérios de Aceitação:**
  - Abrir/fechar gaveta e modais no VTT não reseta zoom/pan.
  - Névoa de guerra 100% opaca para `PLAYER` e pincel visível imediatamente após "Revelar Tudo".
  - Alterar PV no token atualiza a ficha vinculada (e vice-versa).
  - Combate completo rodável com iniciativa, destaque de turno e contagem de condições.
  - Builds e testes aprovados.
- **Commit e Push Obrigatório (GitHub):**
  ```powershell
  git add -A
  git commit -m "feat(vtt): adiciona camadas, tokens com condicoes/sync, iniciativa e correcoes Konva (Sprint 6)"
  git push origin main
  ```

---

### Sprint 7 — `vtt-engine` (Parte 2): Linha de Visão Dinâmica (LoS), Clima e Importação `.uvtt` / `.dd2vtt`

- **Agentes envolvidos:** `1-Orquestrador`, `3-Front-end`, `2-Back-end`, `6-APIs`, `4-Segurança`
- **Objetivo:** Elevar o VTT com paredes/bloqueadores de luz, Linha de Visão dinâmica, clima/partículas sincronizadas e suporte ao padrão aberto de mapas `.uvtt` / `.dd2vtt`.
- **Escopo de Tarefas:**
  1. **Paredes, Luzes e Linha de Visão Dinâmica (*Line of Sight*):**
     - Ferramenta de `DM` para desenhar/editar paredes, portas (abrir/fechar com 1 clique) e fontes de luz no mapa (`walls_json`, `lights_json` na cena).
     - Motor de *raycasting* 2D no `VttCanvasBoard` calculando polígono de visão dinâmica por token selecionado/jogador, combinando com *Fog of War* manual existente.
     - Otimização de performance (throttling durante drag para manter 60fps).
  2. **Clima e Efeitos Visuais (`weather_effect`):**
     - Adicionar `weather_effect` em `vtt_scenes` (`none | rain | heavy_rain | fog | snow | embers | storm`).
     - Overlays animados de partículas no canvas (com controle de intensidade e integração opcional ao clima obtido pelo `UtilityApiService`/Open-Meteo na `OverviewView`).
  3. **Importação de Mapas `.uvtt` / `.dd2vtt`:**
     - Parser seguro no processo *Main* (`IpcController` + `ValidationService`) com limite de tamanho/memória e validação estrita de JSON e imagem base64 embutida (magic bytes).
     - Importa automaticamente imagem do mapa (salva em `userData/vtt-assets/maps`), grade (`pixels_per_grid`), paredes (`line_of_sight`), portas (`portals`) e fontes de luz (`lights`) criando a `VttScene` pronta para jogar.
- **Critérios de Aceitação:**
  - Paredes bloqueiam visão dinâmica e portas alternam entre abertas/fechadas atualizando a luz em tempo real.
  - Efeitos de chuva, neblina e neve renderizam suavemente sobre o mapa sem bloquear cliques nos tokens.
  - Arquivo `.uvtt`/`.dd2vtt` válido importa imagem, grade, paredes e luzes corretamente; arquivo malformado é rejeitado com segurança.
  - Builds e testes aprovados.
- **Commit e Push Obrigatório (GitHub):**
  ```powershell
  git add -A
  git commit -m "feat(vtt): implementa LoS dinamico, clima/particulas e importacao uvtt/dd2vtt (Sprint 7)"
  git push origin main
  ```

---

### Sprint 8 — `map-creator`: Criador Nativo de Mapas e Biblioteca Integrada ao VTT

- **Agentes envolvidos:** `1-Orquestrador`, `3-Front-end`, `2-Back-end`, `5-Banco de Dados`, `4-Segurança`
- **Objetivo:** Permitir criar, editar, salvar e gerenciar mapas 100% dentro do aplicativo, conectando-os diretamente às cenas do VTT (`custom_map_id`).
- **Escopo de Tarefas:**
  1. **Persistência & IPC (`CustomMap`):**
     - Criar tabela/repositório/modelo/IPC `custom_maps` (`id`, `campaign_id`, `name`, `template_type`, `grid_width`, `grid_height`, `base_style`, `prompt_text`, `layers_json`, `thumbnail_path`, `rendered_image_path`, `created_at`, `updated_at`).
     - Adicionar `vtt_scenes.custom_map_id` (FK opcional) e menu lateral `Criador de Mapas` (`map-creator`).
  2. **Galeria de Modelos Base + Prompt Opcional:**
     - Opção **Em branco** (seleção de estilo/textura base: *pergaminho*, *floresta/terreno*, *pedra*).
     - Os **10 modelos pré-prontos** da especificação: *Mapa-múndi, Região, Ilha, Masmorra, Caverna, Vila, Cidade, Castelo, Taverna, Floresta*.
     - Campo opcional de **criação assistida por texto** no topo (ex.: *"reino com três cidades, um vulcão e uma floresta amaldiçoada"*), gerando uma composição procedural inicial editável (100% offline, determinística e extensível).
  3. **Modal de Configuração Inicial:**
     - Nome do mapa, **tamanho em quadrados** (`largura × altura`, ex.: `48 x 36`), estilo/textura base e pré-visualização antes de abrir o editor.
  4. **Editor Livre por Cima da Base + Biblioteca:**
     - Ferramentas em canvas (`Konva` / `Canvas2D`): desenhar, apagar, pintar terrenos/biomas, adicionar estruturas/paredes/portas (reutilizáveis como bloqueadores de LoS ao enviar para o VTT!), desfazer/refazer, exportar `PNG`.
     - Biblioteca **"Meus Mapas Desenhados"** com miniatura, nome e tipo — ações: **Reabrir para Editar**, **Duplicar**, **Excluir** e **Enviar para Campanha / Cena no VTT**.
- **Critérios de Aceitação:**
  - Usuário cria mapa em branco, a partir de qualquer um dos 10 modelos ou por prompt textual.
  - Edição livre salva camadas em `layers_json` e gera miniatura + imagem renderizada em `userData`.
  - Enviar mapa para o VTT cria/atualiza cena com `custom_map_id` e preserva grade (e paredes/portas quando desenhadas).
  - Builds e testes aprovados.
- **Commit e Push Obrigatório (GitHub):**
  ```powershell
  git add -A
  git commit -m "feat(map-creator): implementa criador nativo de mapas e integracao com VTT (Sprint 8)"
  git push origin main
  ```

---

### Sprint 9 — `handout-studio` (Criador de Documentos + 3D) e Evolução do Mixer Global de Áudio

- **Agentes envolvidos:** `1-Orquestrador`, `3-Front-end`, `2-Back-end`, `5-Banco de Dados`, `6-APIs`, `4-Segurança`
- **Objetivo:** Entregar o estúdio completo de criação nativa de handouts/documentos (com preview 3D e envio para campanha) e promover o Soundboard para um mixer global persistente acessível durante o VTT.
- **Escopo de Tarefas:**
  1. **Persistência & IPC (`Handout`):**
     - Criar tabela/repositório/modelo/IPC `handouts` (`id`, `campaign_id`, `category`, `template_id`, `title`, `fields_json`, `paper_type`, `texture_id`, `aging_percent`, `burned_edges`, `backside_json`, `font_family`, `ink_color`, `font_size`, `overlays_json`, `rendered_png_path`, `preview_3d_enabled`, `visibility`, `created_at`).
     - Adicionar item `Handouts` (`handout-studio`) na navegação lateral e integrar com `LoreEntry` e `Character` (aba Documentos).
  2. **Galeria de Categorias & Upload ("Sua imagem"):**
     - Filtro por categoria com contagem de modelos + opção **Sua imagem** (upload validado).
     - **Documentos pessoais e impressos (12):** Cartas, Bilhetes e notas, Jornais, Revistas, Livros, Relatórios e fichas, Envelopes, Cartões-postais, Telegramas, Pastas e dossiês, Cheques e dinheiro, Cartões de visita.
     - **Mídia, pistas e investigação (13):** Mapas, Fotos, Fitas e gravações, Murais de cortiça, Lousas e quadros, Escrita na parede, Ingressos e passagens, Câmeras (CCTV), Rolos de filme, Cartazes, Convites, Etiquetas e Outros.
     - Modelos prontos por categoria (ex.: *Capa de revista moderna*, *Páginas de revista*), extensíveis via plugins `.json`.
  3. **Editor Visual, Papel, Envelhecimento & Overlays:**
     - Campos dinâmicos de texto/capa conforme modelo + controles de tipografia (fonte, cor da tinta, tamanho).
     - **Papel:** *Branco moderno, Amarelado, Pergaminho, Branco antigo, Cinza amassado, Kraft, Manchado de sangue*; seletor de **textura**; slider **envelhecimento (0–100%)**; toggle **bordas queimadas**; edição opcional do **verso do papel**.
     - **Biblioteca de camadas arrastáveis:** *Sangue* (respingos), *Café e manchas* (tinta, xícara), *Carimbos e marcas* (`CONFIDENCIAL`, símbolos ocultistas), *Objetos*.
     - **Controles do elemento selecionado:** mover, redimensionar, girar, transparência, cor, espelhar, duplicar, trazer para frente/enviar para trás e excluir.
  4. **Exportação, Prévia 3D no Mapa & Envio:**
     - **Baixar `PNG`** e **Imprimir** (`window.print` / PDF Electron).
     - **Visualização 3D no mapa:** modal/overlay CSS 3D interativo (inclinação/rotação frente e verso) integrado ao `TabletopView`.
     - **Enviar para uma campanha** com `visibility` (`private_gm | shared_players`).
  5. **Evolução do Mixer Global de Áudio:**
     - Tornar o Soundboard acessível em popover/gaveta global a partir de **qualquer view** (especialmente `TabletopView`).
     - Corrigir mini-player (`Play/Pause` independente para BGM e Ambiente), trocar `html5: true` para Web Audio em SFX (menor latência), persistir volumes/mute, adicionar presets de cena e copiar áudios locais importados para `userData/audio-assets` (evitando links quebrados).
- **Critérios de Aceitação:**
  - Criação completa de handout (categoria, template, texto, papel envelhecido, bordas queimadas, manchas/carimbos manipuláveis) exportando PNG fiel.
  - Prévia 3D frente/verso e envio à campanha respeitando `private_gm | shared_players`.
  - Áudio operável sem sair do VTT e sem quebrar ao mover arquivos originais no disco.
  - Builds e testes aprovados.
- **Commit e Push Obrigatório (GitHub):**
  ```powershell
  git add -A
  git commit -m "feat(handouts,audio): implementa Handout Studio completo com preview 3D e mixer global (Sprint 9)"
  git push origin main
  ```

---

### Sprint 10 — Servidor Local (LAN / WebSocket), `companion-view` Mobile, Webhooks Discord e Backup `.zip`

- **Agentes envolvidos:** `1-Orquestrador`, `6-APIs`, `2-Back-end`, `3-Front-end`, `4-Segurança`, `5-Banco de Dados`, `7-Regras D&D`
- **Objetivo:** Entregar conectividade em tempo real na rede local para jogadores/celulares (`companion-view`), integração com Discord Webhooks, portabilidade total em `.zip`/JSON/MD/PDF e validação final ponta a ponta.
- **Escopo de Tarefas:**
  1. **Servidor Local (LAN / WebSocket):**
     - Adicionar dependência leve de servidor HTTP + WebSocket (iniciado/parado pelo `DM` em `SettingsView`, bind configurável `127.0.0.1` ou LAN, token de sessão/PIN obrigatório para evitar acesso não autorizado na rede).
     - Sincronização em tempo real de `MapScene`, `Token`, `Fog`, `Weather`, `Initiative`, `Handout`, `DiceLog` e estado de `Audio` (respeitando `private_gm` — nunca enviar segredos/tokens ocultos/notas DM para clientes jogadores!).
  2. **`companion-view` (Mobile / Segunda Tela):**
     - Interface web leve e responsiva servida pelo servidor local (com QR Code/URL exibida ao `DM`) para jogadores acompanharem **ficha rápida, rolagens, handouts liberados, mapa/fog e alerta de "Seu Turno!"** pelo celular durante a sessão presencial ou online.
     - Corrigir sobreposição das sidebars sobre `.vtt-audio-bar` em `<= 991px`.
  3. **Webhooks do Discord:**
     - Configuração segura em `SettingsView` (salva via `safeStorage` no `ApiConfigService`, validação estrita de URL `https://discord.com/api/webhooks/...` ou `discordapp.com` contra SSRF).
     - Envio opcional de **rolagens de dados**, **turnos de iniciativa** e **resumos de sessão** (respeitando sigilo `PÚBLICO | MESTRE`).
  4. **Backup e Portabilidade (`.zip`, `JSON`, `Markdown`, `PDF`):**
     - Exportar pacote `.zip` completo da campanha contendo todos os JSONs das entidades + assets de imagens/mapas/tokens/handouts/áudio.
     - Importar `.zip` com proteção contra ***zip slip*** (validação de caminhos extraídos), limite de tamanho/arquivos e validação de schemas.
     - Exportações individuais em `JSON`, `Markdown` (diário/lore) e `PDF` (ficha de personagem e handouts).
  5. **Validação Final e Release:**
     - Auditoria final de segurança (XSS, SSRF, IPC, WebSocket auth, zip slip, `.env`).
     - Revisão completa de E2E (sessão jogável simulada de `DM` + `PLAYER` + celular).
     - Atualizar `README.md` e `Sprints.md` com o novo estado do projeto.
     - Criar tag de versão (ex.: `v2.0.0`).
- **Critérios de Aceitação:**
  - Jogador no celular (mesma rede LAN) conecta via URL/token, visualiza ficha/handouts/mapa sincronizados e não recebe dados `private_gm`.
  - Webhooks do Discord disparam rolagens públicas, turnos e resumos (sem enviar rolagens `MESTRE`).
  - Exportar e reimportar `.zip` restaura a campanha inteira e seus assets sem corrupção.
  - `tsc --noEmit` (Main/Renderer), `npm run build` e `npm test` 100% aprovados.
- **Commit e Push Obrigatório (GitHub):**
  ```powershell
  git add -A
  git commit -m "feat(sync,export): implementa LAN/WebSocket, companion view, Discord webhooks e backup zip (Sprint 10)"
  git push origin main
  ```

---

## 📊 Resumo de Rastreabilidade dos Requisitos da Especificação

| Sprint | Foco Principal | Módulos / Seções Cobertas | Entidades / APIs |
|---|---|---|---|
| **S1** | Segurança, Bugs Críticos & Cache SRD | Seção 0, 1, 4.1 + Hardening | `schema_migrations`, Cache Offline SRD, `DndRulesHelper` |
| **S2** | Multi-Sistema & Plugins | Seção 1, 2.1, 4.2 | `SystemSchema`, Templates (6 sistemas), Plugins `.json` |
| **S3** | Ficha Visual 3 Colunas (Parte 1) | Seção 2.1 | `Character` (48 campos), Cabeçalho, Barra Rolagem, Col. Esq/Cen |
| **S4** | Combate Ficha, Abas & Rolador (Parte 2) | Seção 2.1, 3 | Ataques/Magias, Descansos, Inventário/Moedas, `roll_history_json` |
| **S5** | Lore, Sigilo & Bestiário/Geradores | Seção 2.4, 2.6 | `LoreEntry`, `Creature`, Anti-Spoiler, Forja de Nomes, Tabelas |
| **S6** | VTT Combate, Tokens & Iniciativa | Seção 2.5 | `MapScene`, `Token`, Camadas Objetos/DM, Condições, Iniciativa |
| **S7** | VTT LoS Dinâmico, Clima & `.uvtt` | Seção 2.5, 4.3 | Paredes/Portas/Luzes, `weather_effect`, Importador `.uvtt`/`.dd2vtt` |
| **S8** | Criador Nativo de Mapas | Seção 2.3 | `CustomMap`, 10 Modelos, Prompt, Editor Livre, Biblioteca |
| **S9** | Handout Studio & Mixer Global | Seção 2.2, 2.6 | `Handout`, 25 Categorias, Papel/Envelhecimento, Overlays, 3D, Áudio |
| **S10** | LAN/WS, Mobile, Discord & Backup | Seção 1, 2.7, 4.4, 4.5, 4.6 | WebSocket, `companion-view`, Discord, `.zip` / `JSON` / `MD` / `PDF` |

---

## ✅ Definições Confirmadas e Pendências Registradas

- **Repositório GitHub (CONFIRMADO):** `https://github.com/figueredo965/Controle-de-Campanhas-RPG.git` (branch `main`). Commit + push obrigatório ao final de cada uma das 10 sprints.
- **Decisão de Banco de Dados (CONFIRMADA TEMPORARIAMENTE):** **Opção 1 — Manter MySQL remoto** (endurecido com `timezone: 'Z'` e `DB_SSL` opcional + cache local offline SRD). Alternativa **Firebase** discutida como possível migração futura caso o MySQL remoto não seja reativado.
- **Progresso Atual:**
  - **Sprint 1:** commit `c41af9f` enviado para `origin/main` *(código concluído; validação real de MySQL e UI Electron pendentes)*.
  - **Sprint 2:** commit `570331a` enviado para `origin/main` *(código concluído; validação real de MySQL e UI Electron pendentes)*.

---

## ⚠️ Verificação de Pendências e Itens Não Executados (Sprints 1 e 2)

> *Registrado em 29/12/2026 após execução das Sprints 1 (`c41af9f`) e 2 (`570331a`).*

### 1. Bloqueio Principal — MySQL Remoto Inacessível (`ETIMEDOUT`)
O servidor MySQL configurado no `.env` retornou `ERR CODE: ETIMEDOUT FATAL: true` ao tentar abrir conexão TCP. Como `MainApplication.ts` encerra o app (`app.quit()`) quando o MySQL está indisponível, os itens abaixo **não puderam ser executados ou validados em ambiente real**:

| Sprint | Item não executado / não validado | Motivo | Ação necessária ao reativar o MySQL |
|---|---|---|---|
| **S1** | `testDatabaseConnectivity()` em `runAllTests.ts` | `ETIMEDOUT` no servidor MySQL remoto | Rodar `npm test` (sem `SKIP_DB_TEST`) e confirmar 100% verde. |
| **S1** | Criação real de `schema_migrations`, migração `001_campaigns_updated_at` e índice `002_sessions_unique_campaign_number` | Banco inacessível | Inicializar o app/`SchemaManager.initializeSchema()` e conferir se existem sessões duplicadas legadas que impeçam o índice `UNIQUE(campaign_id, session_number)`. |
| **S1** | Queries alteradas em `CampaignRepository`, `PlayerRepository`, `SessionRepository` e `NotificationLogRepository` | Banco inacessível | Validar CRUD real, reset de `reminder_sent` ao reagendar sessão e `findByCampaignForPlayerUser()`. |
| **S1** | Conferência de registros legados com `players.user_id IS NULL` ou vínculo apenas por e-mail | Banco inacessível | Como `OR user_id IS NULL` e o fallback por `LOWER(p.email)` foram removidos por segurança, verificar e vincular `user_id` nos registros antigos para que jogadores não percam acesso às mesas. |
| **S1** | Teste real de TLS (`DB_SSL=true`) e `timezone: 'Z'` em `DatabaseConnection.ts` | Banco inacessível | Validar conexão real (ativar `DB_SSL=true` se o provedor suportar TLS). |
| **S2** | Migração `003_system_schemas_and_campaign_system_id` (tabela `system_schemas` e coluna `campaigns.system_id`) | Testes rodados com `SKIP_DB_TEST=1` | Executar `SchemaManager.initializeSchema()` e confirmar tabela e coluna no MySQL. |
| **S2** | CRUD real de `SystemSchemaRepository` e persistência de `campaigns.system_id` em `CampaignRepository` | Testes usaram fallback JSON local (`custom-systems-cache.json`) | Criar, editar, duplicar, vincular a campanha e excluir um sistema próprio gravando no MySQL real. |
| **S3** | Migração `004_character_extended_sheet` (38 colunas novas em `characters`) e CRUD real em `CharacterRepository` | MySQL remoto ainda não reativado (`SKIP_DB_TEST=1`) | Executar `SchemaManager.initializeSchema()`, validar leitura/escrita de salvaguardas, perícias, PV Temp, testes contra a morte e visibilidade `private_gm` no MySQL real. |
| **S4** | Migração `005_character_coins_spells_and_session_rolls` (`characters.coins_json`/`spells_json`/`spell_slots_json`, `character_items.equipped`/`armor_ac`, `sessions.roll_history_json`) | MySQL remoto ainda não reativado (`SKIP_DB_TEST=1`) | Validar `updateItem()`, persistência de moedas/magias/ataques e `SESSION_APPEND_ROLL` (confirmando filtro `gm` para outros jogadores). |

### 2. Testes Manuais / Visuais no Electron Não Executados (`npm start`)
Como o aplicativo fecha no boot sem MySQL ativo, os fluxos de interface e integração nativa abaixo ainda precisam de *smoke test* manual:

| Sprint | Fluxo pendente de teste manual | Detalhe |
|---|---|---|
| **S1** | Protocolo `vtt-asset://` + CSP (`img-src 'self' data: vtt-asset:;`) | Importar e renderizar mapa e token no `VttCanvasBoard` sem bloqueio de CSP no DevTools. |
| **S1** | `QuickInfoPanel.ts` (notas do DM) | Rolar dados rápidos enquanto digita no `<textarea>` de notas do Mestre e confirmar que o foco não é perdido. |
| **S1** | `ToolsView.ts` (`isCrit` / `isFumble`) | Testar visualmente Vantagem/Desvantagem confirmando destaque apenas quando o dado **escolhido** for 20 ou 1. |
| **S1** | `AudioManager.ts` (Howler.js) | Testar buffering inicial (não exibir como `paused`) e troca rápida de BGM + `stopAll()` sem timers órfãos. |
| **S1** | `ApiConfigService.ts` + `safeStorage` | Salvar/ler/resetar chave real usando criptografia nativa do Windows (DPAPI). |
| **S1** | Consulta online real `dnd5eapi.co` (`races`, `classes`, `features`) | Teste automatizado usou mock de `fetch`; validar uma busca online real seguida de consulta offline pelo `srd-cache.json`. |
| **S2** | Seletor `systemId` em `SettingsView.ts` | Criar/editar campanha escolhendo cada um dos 6 sistemas oficiais e verificar preenchimento do rótulo. |
| **S2** | Construtor de Sistema Próprio (Visual e JSON) | Criar, duplicar, editar (nas duas abas) e excluir um sistema próprio na UI real. |
| **S2** | Plugins `.json` (`userData/plugins/`) | Testar diálogo nativo **Importar .json**, botão **Recarregar** e **Abrir Pasta** (`shell.openPath`), além da exibição de erro para JSON inválido. |
| **S3** | Folha visual 3 colunas (`CharacterView.ts`) | Validar responsividade sem scroll horizontal em `1280×800`/`1360×860+`, cliques em atributos/salvaguardas/perícias/iniciativa com `PÚBLICO \| MESTRE` e `VANTAGEM \| NORMAL \| DESVANTAGEM`, absorção de PV Temp e Testes contra a Morte. |
| **S4** | Ataques configuráveis, Descansos 5e/5.5, Grimório & Inventário com moedas | Testar engrenagem de ataque, modificadores globais de dano, crítico dobrando apenas dados, Descanso Curto/Longo, aba `MAGIAS`, `updateItem()` e sobrecarga com moedas no Electron. |

### 3. Itens Técnicos / Melhorias Residuais Observados (Não Bloqueantes)
- **Sprint 1 — `players.callmebot_apikey` em repouso no MySQL:** a chave já é omitida/redigida dos DTOs para `PLAYER`/terceiros e mascarada em logs/erros, porém a coluna `callmebot_apikey` no MySQL ainda guarda texto em claro (avaliar criptografia em repouso ou migração para cofre local em sprint futura).
- **Sprint 1 — Auto-cadastro livre como `DM`:** mantido como opção na tela de cadastro (`AuthView`) por enquanto; revisar se o app for publicado para uso multi-usuário externo (recomendado restringir criação de `DM` ou vincular a verificação de e-mail via Firebase Auth/servidor).
- **Sprint 2 — Editor Visual de `savingThrows` e `formulas`:** em `SettingsView.ts`, o modo **Visual** edita atributos, recursos e perícias por linha; salvaguardas e fórmulas são preservadas e editáveis integralmente no modo **JSON Validado** (adicionar controles visuais dedicados se desejado).
- **Sprint 2 — Limpeza de aviso de CRLF/LF:** alguns arquivos mostraram aviso Git `LF will be replaced by CRLF` (inofensivo no Windows, mas pode ser padronizado via `.gitattributes` se desejado).
- **Observação:** Nenhuma das alterações de código das Sprints 1 ou 2 foi bloqueada por erro de compilação; `tsc --noEmit` (Main/Renderer) e `npm run build` estão 100% verdes.
