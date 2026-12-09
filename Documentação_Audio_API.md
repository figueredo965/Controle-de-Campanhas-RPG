# Especificação Técnica de Integração de Áudio (Howler.js + Freesound API)

> **Documento de referência técnica para implementação por IA (Antigravity).**  
> Este guia define os contratos, modelos, queries MySQL, canais IPC e regras de arquitetura para integrar o sistema de trilhas e efeitos sonoros ao **Controle de Campanhas de D&D**.

---

## 1. Objetivo e Visão Arquitetural

Adicionar suporte a **trilhas musicais de cena, camadas de ambiente e efeitos sonoros (SFX)** mantendo total conformidade com a arquitetura Electron + TypeScript do projeto:

1. **Reprodução Multi-Canal no Renderer (`Howler.js`):**
   - Gerenciada por um serviço singleton (`src/renderer/services/AudioManager.ts`).
   - Suporta 3 canais simultâneos e independentes:
     - `bgm`: música de fundo da cena (ex.: combate, taverna, masmorra) com `loop: true` e *crossfade* automático na troca de faixa.
     - `ambience`: som contínuo de atmosfera (ex.: chuva, vento, lareira) com `loop: true` sobreposto à `bgm`.
     - `sfx`: efeitos sonoros pontuais (ex.: espada, magia, rugido) com `loop: false` e descarte automático de memória ao finalizar.
2. **Busca de Efeitos Sonoros sob Demanda (`Freesound API v2`):**
   - Encapsulada no processo *Main* (`src/services/FreesoundApiService.ts`) para proteger `FREESOUND_API_KEY`.
   - Exposta ao *Renderer* exclusivamente via canais IPC tipados (`ipcChannels.ts` → `preload.ts` → `IpcController.ts` → `ApiClient.ts`).
3. **Persistência por Campanha (`MySQL Remoto`):**
   - Armazena atalhos do *Soundboard* da campanha na tabela `campaign_audio_tracks` via `SchemaManager.ts` e `CampaignAudioRepository.ts`.

---

## 2. Regras Obrigatórias de Execução (Guardrails)

* **Autorização Prévia:** Antes de criar/alterar arquivos, instalar pacotes ou rodar alterações de banco, apresente uma **tabela resumindo exatamente o que será alterado** e aguarde autorização do usuário.
* **Proibição de `.js` Manual (RNF01):** Todo código fonte deve ser TypeScript (`.ts`) dentro de `src/`.
* **Build do Renderer:** O script `build:renderer` compila `src/renderer/` e copia apenas `index.html` e `styles/theme.css`. No código do Renderer, use apenas `import type` ao referenciar `src/shared/` e mantenha estilos exclusivamente em `src/renderer/styles/theme.css`.
* **Sigilo de Credenciais:** Nunca leia, imprima ou commite o arquivo `.env`. Documente apenas o nome da chave (`FREESOUND_API_KEY=`) no `.env.example`.
* **XSS-Safe DOM:** Construa elementos de interface usando `DomHelper.ts` / `document.createElement` / `textContent`. Nunca use `innerHTML` com strings vindas da Freesound API ou nomes de arquivos do usuário.

---

## 3. Dependências e Configuração de Ambiente

### 3.1. Pacotes NPM

```powershell
npm install howler
npm install --save-dev @types/howler
```

> **Nota sobre bundling no Renderer:** Verifique no `tsconfig.renderer.json` e `src/renderer/index.html` como bibliotecas externas (como `bootstrap`) são carregadas. Caso o `tsconfig.renderer.json` compile módulos ES nativos sem bundler (ex.: Webpack/Vite), carregue o script UMD `node_modules/howler/dist/howler.min.js` no `index.html` (ou copie-o no `build:renderer` para `dist/renderer/vendor/`) e utilize tipagem TypeScript adequada para evitar erros de resolução de módulo no navegador Electron.

### 3.2. Variável de Ambiente (`.env.example`)

```env
FREESOUND_API_KEY=
```

---

## 4. Contratos Compartilhados (`src/shared/`)

### 4.1. Novos Tipos (`src/shared/types.ts`)

```typescript
export type AudioChannel = 'bgm' | 'ambience' | 'sfx';
export type AudioSourceType = 'local' | 'freesound';

export interface CampaignAudioTrackDTO {
  id: number;
  campaignId: number;
  title: string;
  channel: AudioChannel;
  sourceType: AudioSourceType;
  sourceUrl: string;
  defaultVolume: number;
  authorName?: string | null;
  license?: string | null;
  createdAt: string;
}

export interface CampaignAudioTrackInput {
  campaignId: number;
  title: string;
  channel: AudioChannel;
  sourceType: AudioSourceType;
  sourceUrl: string;
  defaultVolume?: number;
  authorName?: string | null;
  license?: string | null;
}

export interface FreesoundResultDTO {
  id: number;
  name: string;
  duration: number;
  tags: string[];
  previewMp3: string;
  previewOgg: string;
  license: string;
  username: string;
}
```

### 4.2. Canais IPC (`src/shared/ipcChannels.ts`)

Adicionar ao objeto `IPC_CHANNELS`:

```typescript
AUDIO_SEARCH_FREESOUND: 'audio:search-freesound',
AUDIO_SELECT_LOCAL_FILES: 'audio:select-local-files',
AUDIO_LIST_BY_CAMPAIGN: 'audio:list-by-campaign',
AUDIO_CREATE_TRACK: 'audio:create-track',
AUDIO_DELETE_TRACK: 'audio:delete-track',
```

---

## 5. Persistência MySQL (`src/database/` e `src/repositories/`)

### 5.1. Tabela `campaign_audio_tracks` (`src/database/SchemaManager.ts`)

Adicionar criação idempotente no fluxo de inicialização do schema MySQL (`InnoDB`, `utf8mb4`):

```sql
CREATE TABLE IF NOT EXISTS campaign_audio_tracks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  campaign_id INT NOT NULL,
  title VARCHAR(150) NOT NULL,
  channel ENUM('bgm', 'ambience', 'sfx') NOT NULL DEFAULT 'bgm',
  source_type ENUM('local', 'freesound') NOT NULL DEFAULT 'local',
  source_url TEXT NOT NULL,
  default_volume DECIMAL(3,2) NOT NULL DEFAULT 0.70,
  author_name VARCHAR(120) NULL,
  license VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_audio_tracks_campaign
    FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### 5.2. Repositório (`src/repositories/CampaignAudioRepository.ts`)

Seguir o padrão de `BaseRepository.ts` com consultas SQL parametrizadas (`?`):
- `findByCampaignId(campaignId: number): Promise<CampaignAudioTrackDTO[]>`
- `create(input: CampaignAudioTrackInput): Promise<CampaignAudioTrackDTO>`
- `delete(id: number): Promise<boolean>`

---

## 6. Serviços de Back-end (`src/services/` e `src/main/`)

### 6.1. `src/services/FreesoundApiService.ts`

```typescript
import { FreesoundResultDTO } from '../shared/types';

export class FreesoundApiService {
  private readonly baseUrl = 'https://freesound.org/apiv2';

  constructor(private readonly apiKey: string | undefined) {}

  public isConfigured(): boolean {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0);
  }

  public async searchSounds(
    query: string,
    maxDurationSec = 30,
    pageSize = 15
  ): Promise<FreesoundResultDTO[]> {
    if (!this.isConfigured()) {
      throw new Error('FREESOUND_API_KEY não configurada no arquivo .env.');
    }

    const cleanQuery = query.trim();
    if (!cleanQuery) {
      return [];
    }

    const params = new URLSearchParams({
      query: cleanQuery,
      token: this.apiKey!.trim(),
      fields: 'id,name,duration,tags,previews,license,username',
      filter: `duration:[0 TO ${Math.max(1, Math.min(300, maxDurationSec))}]`,
      page_size: Math.max(1, Math.min(30, pageSize)).toString(),
    });

    const response = await fetch(`${this.baseUrl}/search/text/?${params.toString()}`);

    if (!response.ok) {
      throw new Error(`Falha na Freesound API (HTTP ${response.status}).`);
    }

    const payload = (await response.json()) as { results?: Array<Record<string, any>> };

    return (payload.results ?? []).map((item) => ({
      id: Number(item.id),
      name: String(item.name ?? 'Sem título'),
      duration: Number(item.duration ?? 0),
      tags: Array.isArray(item.tags) ? item.tags.map(String) : [],
      previewMp3: String(item.previews?.['preview-hq-mp3'] ?? item.previews?.['preview-lq-mp3'] ?? ''),
      previewOgg: String(item.previews?.['preview-hq-ogg'] ?? item.previews?.['preview-lq-ogg'] ?? ''),
      license: String(item.license ?? ''),
      username: String(item.username ?? 'Desconhecido'),
    }));
  }
}
```

### 6.2. Validação (`src/services/ValidationService.ts`)

Validar `CampaignAudioTrackInput`:
- `title`: obrigatório, entre 2 e 150 caracteres.
- `channel`: deve ser `'bgm' | 'ambience' | 'sfx'`.
- `sourceType`: deve ser `'local' | 'freesound'`.
- `sourceUrl`: obrigatório; se `sourceType === 'freesound'`, exigir protocolo `https://`.
- `defaultVolume`: número entre `0` e `1`.

### 6.3. Handlers IPC e Permissões (`src/main/IpcController.ts` e `src/main/preload.ts`)

* **Permissões:**
  - `AUDIO_LIST_BY_CAMPAIGN`: permitido para `DM` e `PLAYER` vinculados à campanha.
  - `AUDIO_CREATE_TRACK`, `AUDIO_DELETE_TRACK` e `AUDIO_SELECT_LOCAL_FILES`: restritos ao perfil `DM`.
  - `AUDIO_SEARCH_FREESOUND`: permitido para usuário autenticado (ou restrito a `DM` na criação de atalhos).
* **Seleção de Arquivos Locais (`AUDIO_SELECT_LOCAL_FILES`):**
  - Usar `dialog.showOpenDialog` com filtros `{ name: 'Áudio', extensions: ['mp3', 'ogg', 'wav', 'm4a'] }` e `properties: ['openFile', 'multiSelections']`.
  - Retornar array `{ title, filePath }` derivado do nome base do arquivo.

---

## 7. Motor de Reprodução no Renderer (`src/renderer/services/AudioManager.ts`)

### 7.1. Requisitos Funcionais do `AudioManager`

1. **Padrão Singleton:** Instanciado uma única vez no `Renderer` para que a reprodução persista durante a navegação entre views (`SessionView`, `MonsterView`, `JournalView`, etc.).
2. **Normalização de Caminho Local:** Converter caminhos absolutos do Windows (ex.: `C:\Musicas\taverna.mp3`) para URL válida `file:///C:/Musicas/taverna.mp3` usando `encodeURI`, mantendo URLs `http://` e `https://` intactas.
3. **Canais Independentes:**
   - `playBgm(id, src, volume?, fadeMs = 1500)`: aplica *crossfade* entre a faixa anterior e a nova, mantendo `loop: true` e `html5: true`.
   - `playAmbience(id, src, volume?)`: toca camada contínua em `loop: true` sem interromper a `bgm`.
   - `playSfx(src, volume?)`: toca efeito pontual (`loop: false`) e chama `howl.unload()` no evento `onend`.
   - `setChannelVolume(channel, volume)`: ajusta o volume das faixas ativas daquele canal em tempo real.
   - `setMasterVolume(volume)` e `toggleMute()`: controle global via `Howler.volume(...)` e `Howler.mute(...)`.
   - `stopChannel(channel)` e `stopAll()`: encerra e libera recursos (`unload()`).
4. **Eventos de Estado:** Disponibilizar callback/listener simples (`onStateChange`) para atualizar o mini-player global sempre que uma faixa iniciar, pausar ou encerrar.

---

## 8. Integração na Interface VTT (`src/renderer/`)

1. **Mini-Player Global (`index.html`, `theme.css`, `app.ts`):**
   - Barra compacta persistente com: indicador da faixa BGM/Ambiente ativa, botões `Play/Pause`, `Stop All`, `Mute` e sliders individuais de volume (`Master`, `BGM`, `Ambiente`, `SFX`).
2. **Painel de Sonoplastia na Sessão (`src/renderer/views/SessionView.ts`):**
   - **Soundboard da Campanha:** grade de botões organizados por canal (`BGM`, `Ambiente`, `SFX`). Ao clicar, aciona imediatamente o `AudioManager`.
   - **Controles de `DM`:** botões `+ Importar Áudio Local` e `🔍 Buscar SFX (Freesound)`.
   - **Modal/Painel Freesound:** input de busca, filtro de duração máxima, botão `▶ Ouvir Prévia` (toca direto o `previewMp3` via `playSfx`), botão `+ Salvar no Soundboard` e exibição obrigatória do autor (`username`) e licença Creative Commons (`license`).
3. **Hub de APIs (`src/renderer/views/ApisView.ts`):**
   - Card de status da **Freesound API** indicando se `FREESOUND_API_KEY` está configurada e permitindo realizar uma busca de teste.

---

## 9. Checklist de Verificação Obrigatória

Ao finalizar cada sprint, validar:

1. Compilação sem erros:
   ```powershell
   node ".\node_modules\typescript\bin\tsc" --noEmit -p tsconfig.json
   node ".\node_modules\typescript\bin\tsc" --noEmit -p tsconfig.renderer.json
   npm run build
   ```
2. Suíte de testes automatizados:
   ```powershell
   npm test
   ```
3. Auditoria de segurança:
   - Confirmar que `.env` não está rastreado pelo Git (`git status`).
   - Confirmar que nenhuma API Key aparece em `dist/renderer/`.
   - Confirmar que inputs de texto do Freesound são renderizados de forma segura contra XSS.