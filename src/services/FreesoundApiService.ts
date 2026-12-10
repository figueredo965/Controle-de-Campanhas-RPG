import { FreesoundResultDTO } from '../shared/types';

interface FreesoundRawPreviews {
  'preview-hq-mp3'?: unknown;
  'preview-lq-mp3'?: unknown;
  'preview-hq-ogg'?: unknown;
  'preview-lq-ogg'?: unknown;
}

interface FreesoundRawItem {
  id?: unknown;
  name?: unknown;
  duration?: unknown;
  tags?: unknown;
  previews?: FreesoundRawPreviews;
  license?: unknown;
  username?: unknown;
}

interface FreesoundSearchResponse {
  results?: FreesoundRawItem[];
}

const DEFAULT_FREESOUND_TIMEOUT_MS = 10_000;

/**
 * Serviço POO no processo Main para busca de efeitos sonoros (SFX) na Freesound API v2.
 * Mantém a FREESOUND_API_KEY isolada do Renderer.
 */
export class FreesoundApiService {
  private readonly baseUrl = 'https://freesound.org/apiv2';
  private apiKey: string | undefined;
  private readonly timeoutMs: number;

  constructor(
    apiKey: string | undefined = process.env.FREESOUND_API_KEY,
    timeoutMs = DEFAULT_FREESOUND_TIMEOUT_MS
  ) {
    this.apiKey = apiKey;
    this.timeoutMs = timeoutMs;
  }

  public setApiKey(apiKey: string | undefined): void {
    const clean = apiKey?.trim();
    this.apiKey = clean ? clean : undefined;
  }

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

    const token = this.apiKey!.trim();
    const clampedDuration = Math.max(1, Math.min(300, Math.round(maxDurationSec)));
    const clampedPageSize = Math.max(1, Math.min(30, Math.round(pageSize)));

    const params = new URLSearchParams({
      query: cleanQuery,
      token,
      fields: 'id,name,duration,tags,previews,license,username',
      filter: `duration:[0 TO ${clampedDuration}]`,
      page_size: clampedPageSize.toString()
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(`${this.baseUrl}/search/text/?${params.toString()}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal
      });

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new Error('FREESOUND_API_KEY inválida ou sem permissão na Freesound API.');
        }
        throw new Error(`Falha na Freesound API (HTTP ${response.status}).`);
      }

      const payload = (await response.json()) as FreesoundSearchResponse;
      const results = Array.isArray(payload.results) ? payload.results : [];

      return results.map((item) => ({
        id: Number(item.id ?? 0),
        name: String(item.name ?? 'Sem título'),
        duration: Number(item.duration ?? 0),
        tags: Array.isArray(item.tags) ? item.tags.map((tag) => String(tag)) : [],
        previewMp3: this.pickSafeHttpsUrl(
          item.previews?.['preview-hq-mp3'],
          item.previews?.['preview-lq-mp3']
        ),
        previewOgg: this.pickSafeHttpsUrl(
          item.previews?.['preview-hq-ogg'],
          item.previews?.['preview-lq-ogg']
        ),
        license: String(item.license ?? ''),
        username: String(item.username ?? 'Desconhecido')
      }));
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error(
          `Tempo limite (${this.timeoutMs / 1000}s) excedido ao consultar a Freesound API.`
        );
      }
      if (error instanceof Error) {
        const safeMessage = token ? error.message.split(token).join('***') : error.message;
        throw new Error(safeMessage);
      }
      throw new Error('Erro inesperado ao consultar a Freesound API.');
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private pickSafeHttpsUrl(...candidates: unknown[]): string {
    for (const candidate of candidates) {
      if (typeof candidate !== 'string') {
        continue;
      }
      const trimmed = candidate.trim();
      if (!trimmed) {
        continue;
      }
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'https:') {
          return parsed.toString();
        }
      } catch {
        continue;
      }
    }
    return '';
  }
}
