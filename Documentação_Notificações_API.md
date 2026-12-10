# 📲 Especificação Técnica — Notificações WhatsApp via CallMeBot API

> **Documento de referência técnica e handoff para a IA Antigravity.**  
> **Público-alvo:** Agente de desenvolvimento operando no repositório **Controle de Campanhas de D&D** (Electron + TypeScript + MySQL remoto).

---

## ⚠️ Regras Arquiteturais e de Segurança Obrigatórias

1. **Autorização com Tabelas:** Antes de criar ou editar arquivos, alterar o schema MySQL ou modificar variáveis de ambiente, **apresente tabelas detalhadas listando exatamente o que será alterado** e aguarde a autorização explícita do usuário.
2. **Sigilo de Credenciais (`.env` e `callmebot_apikey`):** Nunca faça commit do `.env`, nunca remova `.env` do `.gitignore` e nunca exiba chaves `apikey` completas em logs, mensagens de erro ou respostas.
3. **Sem arquivos `.js` manuais (RNF01):** Todo código fonte deve ser escrito em TypeScript (`.ts`) dentro de `src/` e compilado para `dist/`.
4. **Isolamento IPC e Segurança:** Todas as requisições HTTP para `api.callmebot.com` devem ocorrer exclusivamente no processo *Main* (`src/services/WhatsAppNotificationService.ts`), nunca diretamente no *Renderer*.
5. **Atenção ao `&` no caminho da pasta:** Para compilar via PowerShell/terminal, utilize `node ".\node_modules\typescript\bin\tsc" ...` diretamente em vez de `npx`.

---

## 1. Contexto e Funcionamento da CallMeBot API

A **CallMeBot WhatsApp API** permite enviar notificações gratuitas diretamente para o WhatsApp dos jogadores através de uma requisição `GET` HTTP simples.

### 1.1. Como cada Jogador ativa o recebimento (Pré-requisito)
Como medida anti-spam da plataforma, cada jogador (`Player`) precisa realizar uma ativação única de 30 segundos:
1. Adicionar o número oficial do bot da CallMeBot aos contatos do celular (`+34 644 71 98 39` ou o número ativo exibido em `callmebot.com/blog/free-api-whatsapp-messages/`).
2. Enviar a mensagem exata: `I allow callmebot to send me messages` via WhatsApp para esse contato.
3. O bot responderá automaticamente com uma **API Key pessoal** (ex.: `1234567`).
4. O Mestre (`DM`) ou o próprio Jogador (`PLAYER`) cadastra essa `callmebot_apikey` no perfil do jogador dentro do sistema.

### 1.2. Endpoint Oficial de Disparo
```http
GET https://api.callmebot.com/whatsapp.php?phone={telefone_com_ddi}&text={mensagem_url_encoded}&apikey={apikey_do_jogador}
```

- **`phone`:** Número completo com código do país (`55`) + DDD + número, contendo apenas dígitos (ex.: `5519999998888`).
- **`text`:** Texto da notificação codificado com `encodeURIComponent(...)` (suporta quebras de linha `\n` e negrito `*texto*`).
- **`apikey`:** Chave individual gerada pelo bot para aquele número de telefone.

---

## 2. Integração com a Arquitetura Existente

O projeto já possui:
- `src/services/WhatsAppNotificationService.ts` (serviço de notificações com provedores configuráveis e fallback `wa.me`).
- `src/repositories/PlayerRepository.ts` e tabela `players` no MySQL remoto.
- `src/repositories/NotificationLogRepository.ts` e tabela `notification_logs` para auditoria dos disparos.
- `src/renderer/views/PlayersView.ts`, `src/renderer/views/SessionView.ts` e `src/renderer/views/SettingsView.ts`.

A integração do **CallMeBot** deve se encaixar como um provedor nativo (`CALLMEBOT`) dentro do `WhatsAppNotificationService.ts`, mantendo compatibilidade total com os demais modos e com o fallback `wa.me` caso algum jogador ainda não tenha cadastrado sua `callmebot_apikey`.

---

## 3. Modelagem de Banco de Dados (MySQL Remoto)

### 3.1. Alteração na Tabela `players` (`src/database/SchemaManager.ts`)
Adicionar coluna opcional `callmebot_apikey` na tabela `players` de forma idempotente (verificando `INFORMATION_SCHEMA.COLUMNS` antes de executar `ALTER TABLE`, seguindo o padrão de `ensureSessionStatusColumn`):

```sql
ALTER TABLE players
ADD COLUMN callmebot_apikey VARCHAR(64) NULL AFTER phone;
```

### 3.2. Tabela `notification_logs`
Garantir que os logs registrem:
- `provider`: `'CALLMEBOT'` (ou `'WA_ME_FALLBACK'` quando o jogador não possuir chave cadastrada).
- `status`: `'SENT'` | `'FAILED'` | `'FALLBACK'`.
- `error_message`: Mensagem sanitizada em caso de falha (nunca incluir a `apikey` na URL salva em log).

---

## 4. Contratos Compartilhados e Modelos

### 4.1. `src/shared/types.ts`
Atualizar os tipos de provedor e DTOs de jogador:

```typescript
export type WhatsAppProviderType = 'CALLMEBOT' | 'WEBHOOK_CUSTOM' | 'WA_ME_LINK';

export interface PlayerDTO {
  // ... campos existentes ...
  phone: string | null;
  callmebotApiKey?: string | null;
}

export interface PlayerInput {
  // ... campos existentes ...
  phone?: string | null;
  callmebotApiKey?: string | null;
}

export interface WhatsAppDispatchResult {
  playerId: number;
  playerName: string;
  phone: string;
  providerUsed: WhatsAppProviderType;
  success: boolean;
  fallbackUrl?: string;
  error?: string;
}
```

### 4.2. `src/models/DomainModels.ts`
Atualizar `PlayerModel` para incluir:
- Propriedade `callmebotApiKey: string | null`.
- Método auxiliar `hasCallMeBotReady(): boolean` que valida se `phone` (com DDI/DDD) e `callmebotApiKey` estão preenchidos.

---

## 5. Implementação no Back-end (`src/services/WhatsAppNotificationService.ts`)

### 5.1. Sanitização de Telefone e URL
- Normalizar telefone removendo espaços, parênteses e hífens (`phone.replace(/\D/g, '')`). Se tiver 10 ou 11 dígitos (padrão brasileiro sem DDI), prefixar automaticamente com `55`.
- Montar a URL usando `URL` / `URLSearchParams`:
  ```typescript
  const url = new URL('https://api.callmebot.com/whatsapp.php');
  url.searchParams.set('phone', normalizedPhone);
  url.searchParams.set('text', message);
  url.searchParams.set('apikey', apiKey.trim());
  ```

### 5.2. Fluxo de Envio e Tratamento de Erros
1. Verificar se o jogador possui `phone` válido e `callmebotApiKey` preenchida.
   - **Se não possuir `callmebotApiKey`:** Não falhar o lote inteiro; retornar status `'FALLBACK'` gerando o link oficial `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}` para disparo manual.
2. **Se possuir `callmebotApiKey`:** Executar `fetch(url.toString(), { method: 'GET', signal: AbortSignal.timeout(12000) })`.
3. Validar resposta da CallMeBot:
   - A CallMeBot retorna HTML/texto simples. Considerar sucesso quando `response.ok` for verdadeiro e o corpo da resposta contiver `"Message queued"` ou não contiver `"ERROR"`.
   - Caso retorne `"APIKey is invalid"` ou `"Phone number not found"`, capturar o erro de forma amigável (`"API Key do CallMeBot inválida ou número não ativado"`) sem expor a chave nos logs.
4. **Controle de cadência (Rate Limit):** Entre disparos consecutivos para múltiplos jogadores da campanha, aguardar um intervalo curto (`await new Promise(r => setTimeout(r, 1200))`) para evitar bloqueio por rajada na API gratuita.

---

## 6. Ajustes na Interface VTT (`src/renderer/`)

### 6.1. Cadastro/Edição de Jogador (`src/renderer/views/PlayersView.ts`)
- Adicionar campo **"CallMeBot API Key (WhatsApp)"** (`type="password"` com botão opcional de mostrar/ocultar) no formulário de criação/edição do jogador:
  - **DM** pode editar para qualquer jogador da campanha.
  - **PLAYER** pode editar apenas no seu próprio perfil vinculado.
- Incluir um pequeno texto de ajuda colapsável explicando os 3 passos de ativação no WhatsApp.
- Exibir um badge discreto no card do jogador:
  - `WhatsApp Auto` (quando `phone` + `callmebotApiKey` estão configurados).
  - `Link Manual` (quando apenas `phone` está configurado).

### 6.2. Disparo de Lembretes de Sessão (`src/renderer/views/SessionView.ts` e `SettingsView.ts`)
- Em `SettingsView.ts`, permitir selecionar **`CallMeBot (WhatsApp Automático)`** como provedor padrão de notificações da sessão.
- Em `SessionView.ts`, ao clicar em **"Notificar Jogadores via WhatsApp"** (na próxima sessão agendada):
  - Disparar automaticamente via CallMeBot para todos os jogadores vinculados que tenham `callmebotApiKey`.
  - Exibir resumo claro do envio (ex.: *"3 enviados automaticamente via CallMeBot, 1 link manual gerado"*), oferecendo botão de abrir `wa.me` apenas para quem não ativou a API Key.

---

## 7. Checklist de Verificação para a IA Antigravity

Antes de concluir a tarefa, a IA deve:
1. Solicitar autorização com tabela listando alterações em `SchemaManager.ts`, `types.ts`, `DomainModels.ts`, `PlayerRepository.ts`, `ValidationService.ts`, `WhatsAppNotificationService.ts`, `IpcController.ts`, `PlayersView.ts`, `SessionView.ts`, `SettingsView.ts` e `runAllTests.ts`.
2. Garantir que nenhuma `callmebotApiKey` seja gravada em texto claro nos logs de erro (`notification_logs` ou `console.error`).
3. Adicionar testes unitários em `src/tests/runAllTests.ts` validando:
   - Normalização de telefone brasileiro (`(19) 99999-8888` -> `5519999998888`).
   - Fallback para `wa.me` quando `callmebotApiKey` estiver vazia.
   - Validação de formato da `callmebotApiKey` no `ValidationService.ts`.
4. Rodar e comprovar aprovação em:
   ```powershell
   node ".\node_modules\typescript\bin\tsc" --noEmit -p tsconfig.json
   node ".\node_modules\typescript\bin\tsc" --noEmit -p tsconfig.renderer.json
   npm run build
   npm test
   ```