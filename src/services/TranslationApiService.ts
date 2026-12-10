import { TranslationResult } from '../shared/types';

interface MyMemoryApiResponse {
  responseStatus?: number | string;
  responseDetails?: string;
  responseData?: {
    translatedText?: string;
    match?: number;
  };
}

interface CacheEntry {
  result: TranslationResult;
  expiresAt: number;
}

export interface TranslationApiOptions {
  baseUrl?: string;
  timeoutMs?: number;
  maxChunkLength?: number;
  cacheTtlMs?: number;
  contactEmail?: string;
}

const DEFAULT_BASE_URL = 'https://api.mymemory.translated.net/get';
const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_CHUNK_LENGTH = 450;
const DEFAULT_CACHE_TTL_MS = 30 * 60 * 1000;

/**
 * Serviço POO para tradução em tempo de execução (EN -> PT-BR) utilizando a API pública MyMemory,
 * com suporte a quebra inteligente de textos longos, cache em memória, timeout e fallback seguro.
 */
export class TranslationApiService {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly maxChunkLength: number;
  private readonly cacheTtlMs: number;
  private contactEmail?: string;
  private readonly fullTextCache = new Map<string, CacheEntry>();
  private readonly chunkCache = new Map<string, string>();

  constructor(options: TranslationApiOptions = {}) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxChunkLength = Math.max(50, options.maxChunkLength ?? DEFAULT_MAX_CHUNK_LENGTH);
    this.cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
    this.contactEmail = options.contactEmail;
  }

  public setContactEmail(email: string | undefined): void {
    const clean = email?.trim();
    this.contactEmail = clean ? clean : undefined;
  }

  /**
   * Traduz um texto em inglês para português brasileiro (en -> pt-BR).
   * Em caso de falha na API externa, trata o erro graciosamente preservando o texto original.
   */
  public async translateEnToPt(text: string): Promise<TranslationResult> {
    if (!text || !text.trim()) {
      return {
        originalText: text,
        translatedText: text,
        sourceLang: 'en',
        targetLang: 'pt-BR',
        provider: 'none'
      };
    }

    const cached = this.getCachedTranslation(text);
    if (cached) {
      return cached;
    }

    const paragraphs = text.split(/\r?\n/);
    const translatedParagraphs: string[] = [];
    let successChunks = 0;
    let failedChunks = 0;

    for (const paragraph of paragraphs) {
      if (!paragraph.trim()) {
        translatedParagraphs.push(paragraph);
        continue;
      }

      const chunks = this.splitTextIntoChunks(paragraph, this.maxChunkLength);
      const translatedChunks: string[] = [];

      for (const chunk of chunks) {
        const outcome = await this.translateChunkSafe(chunk);
        translatedChunks.push(outcome.text);
        if (outcome.ok) {
          successChunks += 1;
        } else {
          failedChunks += 1;
        }
      }

      translatedParagraphs.push(translatedChunks.join(' '));
    }

    const translatedText = translatedParagraphs.join('\n');
    let provider = 'MyMemory';
    if (failedChunks > 0 && successChunks > 0) {
      provider = 'MyMemory (parcial)';
    } else if (failedChunks > 0 && successChunks === 0) {
      provider = 'fallback-original';
    }

    const result: TranslationResult = {
      originalText: text,
      translatedText,
      sourceLang: 'en',
      targetLang: 'pt-BR',
      provider
    };

    if (failedChunks === 0) {
      this.setCachedTranslation(text, result);
    }

    return result;
  }

  /**
   * Divide um texto longo em blocos de até `maxLength` caracteres respeitando limites de sentenças.
   */
  public splitTextIntoChunks(
    text: string,
    maxLength: number = this.maxChunkLength
  ): string[] {
    const normalized = text.trim();
    if (!normalized) {
      return [];
    }
    if (normalized.length <= maxLength) {
      return [normalized];
    }

    const sentences = normalized
      .split(/(?<=[.!?;])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const chunks: string[] = [];
    let current = '';

    for (const sentence of sentences) {
      if (sentence.length > maxLength) {
        if (current) {
          chunks.push(current);
          current = '';
        }
        chunks.push(...this.splitLongSentence(sentence, maxLength));
        continue;
      }

      const candidate = current ? `${current} ${sentence}` : sentence;
      if (candidate.length <= maxLength) {
        current = candidate;
      } else {
        if (current) {
          chunks.push(current);
        }
        current = sentence;
      }
    }

    if (current) {
      chunks.push(current);
    }

    return chunks;
  }

  /**
   * Limpa o cache em memória de traduções.
   */
  public clearCache(): void {
    this.fullTextCache.clear();
    this.chunkCache.clear();
  }

  private splitLongSentence(sentence: string, maxLength: number): string[] {
    const words = sentence.split(/\s+/).filter(Boolean);
    const parts: string[] = [];
    let current = '';

    for (const word of words) {
      if (word.length > maxLength) {
        if (current) {
          parts.push(current);
          current = '';
        }
        for (let i = 0; i < word.length; i += maxLength) {
          parts.push(word.slice(i, i + maxLength));
        }
        continue;
      }

      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length <= maxLength) {
        current = candidate;
      } else {
        if (current) {
          parts.push(current);
        }
        current = word;
      }
    }

    if (current) {
      parts.push(current);
    }

    return parts;
  }

  private async translateChunkSafe(
    chunk: string
  ): Promise<{ text: string; ok: boolean }> {
    const cachedChunk = this.chunkCache.get(chunk);
    if (cachedChunk !== undefined) {
      return { text: cachedChunk, ok: true };
    }

    const params = new URLSearchParams({
      q: chunk,
      langpair: 'en|pt-BR'
    });
    if (this.contactEmail) {
      params.set('de', this.contactEmail);
    }

    const url = `${this.baseUrl}?${params.toString()}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal
      });

      if (!response.ok) {
        console.warn(
          `[TranslationApiService] HTTP ${response.status} ao consultar MyMemory; aplicando fallback.`
        );
        return { text: chunk, ok: false };
      }

      const data = (await response.json()) as MyMemoryApiResponse;
      const numericStatus = Number(data.responseStatus ?? 200);
      const rawTranslated = data.responseData?.translatedText;

      if (
        numericStatus !== 200 ||
        !rawTranslated ||
        rawTranslated.toUpperCase().startsWith('MYMEMORY WARNING')
      ) {
        console.warn(
          `[TranslationApiService] Resposta inválida ou limite excedido na MyMemory (${numericStatus}); aplicando fallback.`
        );
        return { text: chunk, ok: false };
      }

      const cleanTranslated = this.decodeHtmlEntities(rawTranslated).trim();
      if (!cleanTranslated) {
        return { text: chunk, ok: false };
      }

      this.chunkCache.set(chunk, cleanTranslated);
      return { text: cleanTranslated, ok: true };
    } catch (error) {
      const reason =
        error instanceof Error && error.name === 'AbortError'
          ? `timeout após ${this.timeoutMs / 1000}s`
          : error instanceof Error
            ? error.message
            : 'erro de rede';
      console.warn(
        `[TranslationApiService] Falha na tradução (${reason}); mantendo texto original.`
      );
      return { text: chunk, ok: false };
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private decodeHtmlEntities(input: string): string {
    return input
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
  }

  private getCachedTranslation(text: string): TranslationResult | null {
    const entry = this.fullTextCache.get(text);
    if (!entry) {
      return null;
    }
    if (Date.now() > entry.expiresAt) {
      this.fullTextCache.delete(text);
      return null;
    }
    return entry.result;
  }

  private setCachedTranslation(text: string, result: TranslationResult): void {
    this.fullTextCache.set(text, {
      result,
      expiresAt: Date.now() + this.cacheTtlMs
    });
  }
}
