import fs from 'fs';
import path from 'path';
import { DndApiSearchResult, DndSearchCategory } from '../shared/types';

interface ApiListItem {
  index: string;
  name: string;
  url: string;
}

interface ApiListResponse {
  count?: number;
  results?: ApiListItem[];
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

interface PersistedSrdCacheFile {
  version: number;
  lists: Partial<Record<DndSearchCategory, CacheEntry<ApiListItem[]>>>;
  details: Record<string, CacheEntry<DndApiSearchResult>>;
}

export interface DndRulesApiOptions {
  baseUrls?: string[];
  timeoutMs?: number;
  cacheTtlMs?: number;
  maxSearchResults?: number;
  cacheFilePath?: string;
}

const VALID_CATEGORIES: readonly DndSearchCategory[] = [
  'monsters',
  'spells',
  'equipment',
  'races',
  'classes',
  'features'
];

const DEFAULT_BASE_URLS: readonly string[] = [
  'https://www.dnd5eapi.co/api/2014',
  'https://www.dnd5eapi.co/api'
];

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_CACHE_TTL_MS = 15 * 60 * 1000;
const DEFAULT_MAX_SEARCH_RESULTS = 15;

/**
 * Serviço POO para consulta de regras oficiais de D&D 5e
 * (monstros, magias, equipamentos, raças, classes e características)
 * utilizando a API pública dnd5eapi.co com fallback de endpoint, timeout,
 * cache em memória e cache persistente offline em disco (`userData`).
 */
export class DndRulesApiService {
  private readonly baseUrls: string[];
  private readonly timeoutMs: number;
  private readonly cacheTtlMs: number;
  private readonly maxSearchResults: number;
  private readonly cacheFilePath?: string;
  private readonly listCache = new Map<DndSearchCategory, CacheEntry<ApiListItem[]>>();
  private readonly detailCache = new Map<string, CacheEntry<DndApiSearchResult>>();

  constructor(options: DndRulesApiOptions = {}) {
    this.baseUrls =
      options.baseUrls && options.baseUrls.length > 0
        ? options.baseUrls.map((url) => url.replace(/\/+$/, ''))
        : [...DEFAULT_BASE_URLS];
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
    this.maxSearchResults = options.maxSearchResults ?? DEFAULT_MAX_SEARCH_RESULTS;
    this.cacheFilePath = options.cacheFilePath;
    this.loadPersistedCache();
  }

  /**
   * Busca monstros, magias ou equipamentos pelo nome/índice, retornando até 15 resultados resumidos.
   */
  public async search(
    category: DndSearchCategory,
    query: string
  ): Promise<DndApiSearchResult[]> {
    this.assertValidCategory(category);

    const list = await this.getCategoryList(category);
    const normalizedQuery = query.trim().toLowerCase();

    const filtered = normalizedQuery
      ? list
          .filter(
            (item) =>
              item.name.toLowerCase().includes(normalizedQuery) ||
              item.index.toLowerCase().includes(normalizedQuery)
          )
          .sort((a, b) => {
            const aStarts = a.name.toLowerCase().startsWith(normalizedQuery) ? 0 : 1;
            const bStarts = b.name.toLowerCase().startsWith(normalizedQuery) ? 0 : 1;
            if (aStarts !== bStarts) {
              return aStarts - bStarts;
            }
            return a.name.localeCompare(b.name);
          })
      : list;

    const limited = filtered.slice(0, this.maxSearchResults);
    if (limited.length === 0) {
      return [];
    }

    const settled = await Promise.allSettled(
      limited.map((item) => this.getDetail(category, item.index))
    );

    return settled.map((outcome, idx) => {
      const item = limited[idx];
      if (outcome.status === 'fulfilled') {
        return outcome.value;
      }

      return {
        category,
        index: item.index,
        name: item.name,
        summary: `${this.translateCategoryLabel(category)} (${item.index})`,
        rawDetails: {
          index: item.index,
          name: item.name,
          url: item.url
        }
      };
    });
  }

  /**
   * Obtém os detalhes completos de um item específico da API D&D 5e,
   * pronto para importação como Monstro/NPC ou Item de Inventário.
   */
  public async getDetail(
    category: DndSearchCategory,
    index: string
  ): Promise<DndApiSearchResult> {
    this.assertValidCategory(category);

    const cleanIndex = index.trim().toLowerCase();
    if (!cleanIndex) {
      throw new Error('O índice do item na API D&D 5e não pode ser vazio.');
    }

    const cacheKey = `${category}:${cleanIndex}`;
    const cached = this.getCachedValue(this.detailCache, cacheKey);
    if (cached) {
      return cached;
    }

    let rawDetails: Record<string, unknown>;
    try {
      rawDetails = await this.fetchWithFallback<Record<string, unknown>>(
        `/${category}/${encodeURIComponent(cleanIndex)}`
      );
    } catch (error) {
      const stale = this.detailCache.get(cacheKey)?.value;
      if (stale) {
        return stale;
      }
      throw error;
    }

    const name = this.readString(rawDetails.name) || cleanIndex;
    const resolvedIndex = this.readString(rawDetails.index) || cleanIndex;
    const summary = this.buildSummary(category, rawDetails);

    const result: DndApiSearchResult = {
      category,
      index: resolvedIndex,
      name,
      summary,
      rawDetails
    };

    this.setCachedValue(this.detailCache, cacheKey, result);
    this.savePersistedCache();
    return result;
  }

  /**
   * Limpa o cache em memória (e em disco, se configurado) de listagens e detalhes.
   */
  public clearCache(): void {
    this.listCache.clear();
    this.detailCache.clear();
    if (this.cacheFilePath) {
      try {
        if (fs.existsSync(this.cacheFilePath)) {
          fs.unlinkSync(this.cacheFilePath);
        }
      } catch {
        // Ignora erro de remoção do arquivo de cache
      }
    }
  }

  private async getCategoryList(category: DndSearchCategory): Promise<ApiListItem[]> {
    const cached = this.getCachedValue(this.listCache, category);
    if (cached) {
      return cached;
    }

    try {
      const data = await this.fetchWithFallback<ApiListResponse>(`/${category}`);
      const items = Array.isArray(data.results) ? data.results : [];
      this.setCachedValue(this.listCache, category, items);
      this.savePersistedCache();
      return items;
    } catch (error) {
      const stale = this.listCache.get(category)?.value;
      if (stale && stale.length > 0) {
        return stale;
      }
      throw error;
    }
  }

  private async fetchWithFallback<T>(path: string): Promise<T> {
    let lastError: unknown = null;

    for (const baseUrl of this.baseUrls) {
      const url = `${baseUrl}${path}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

      try {
        const response = await fetch(url, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal
        });

        if (response.status === 404) {
          throw new Error(`Recurso não encontrado na API D&D 5e (${path}).`);
        }

        if (!response.ok) {
          throw new Error(
            `API D&D 5e respondeu com status ${response.status} em ${url}.`
          );
        }

        const json = (await response.json()) as T;
        return json;
      } catch (error) {
        lastError = error;
        if (error instanceof Error && error.message.includes('não encontrado')) {
          throw error;
        }
      } finally {
        clearTimeout(timeoutId);
      }
    }

    if (lastError instanceof Error && lastError.name === 'AbortError') {
      throw new Error(
        `Tempo limite (${this.timeoutMs / 1000}s) excedido ao consultar a API D&D 5e.`
      );
    }

    const detail = lastError instanceof Error ? lastError.message : 'Erro desconhecido';
    throw new Error(`Falha ao consultar a API D&D 5e: ${detail}`);
  }

  private buildSummary(
    category: DndSearchCategory,
    raw: Record<string, unknown>
  ): string {
    if (category === 'monsters') {
      const size = this.readString(raw.size);
      const type = this.readString(raw.type);
      const cr = raw.challenge_rating !== undefined ? String(raw.challenge_rating) : '?';
      const hp = raw.hit_points !== undefined ? String(raw.hit_points) : '?';
      const ac = this.extractArmorClass(raw.armor_class);
      return `${[size, type].filter(Boolean).join(' ') || 'Criatura'} | ND ${cr} | CA ${ac} | PV ${hp}`;
    }

    if (category === 'spells') {
      const levelNum = typeof raw.level === 'number' ? raw.level : null;
      const levelText = levelNum === 0 ? 'Truque' : levelNum !== null ? `${levelNum}º círculo` : 'Magia';
      const school = this.readNestedName(raw.school);
      const castingTime = this.readString(raw.casting_time);
      const range = this.readString(raw.range);
      return [levelText, school, castingTime, range].filter(Boolean).join(' | ');
    }

    if (category === 'races') {
      const speed = typeof raw.speed === 'number' ? `${raw.speed} ft.` : '';
      const size = this.readString(raw.size);
      return ['Raça', size, speed].filter(Boolean).join(' | ');
    }

    if (category === 'classes') {
      const hitDie = typeof raw.hit_die === 'number' ? `d${raw.hit_die}` : '';
      return ['Classe', hitDie ? `Dado de Vida ${hitDie}` : ''].filter(Boolean).join(' | ');
    }

    if (category === 'features') {
      const className = this.readNestedName(raw.class);
      const level = typeof raw.level === 'number' ? `Nível ${raw.level}` : '';
      return ['Característica', className, level].filter(Boolean).join(' | ');
    }

    const equipCategory = this.readNestedName(raw.equipment_category);
    const cost = this.extractCost(raw.cost);
    const weight = typeof raw.weight === 'number' ? `${raw.weight} lb` : '';
    return [equipCategory || 'Equipamento', cost, weight].filter(Boolean).join(' | ');
  }

  private extractArmorClass(acField: unknown): string {
    if (typeof acField === 'number') {
      return String(acField);
    }
    if (Array.isArray(acField) && acField.length > 0) {
      const first = acField[0] as Record<string, unknown>;
      if (first && typeof first.value === 'number') {
        return String(first.value);
      }
    }
    return '?';
  }

  private extractCost(costField: unknown): string {
    if (!costField || typeof costField !== 'object') {
      return '';
    }
    const cost = costField as Record<string, unknown>;
    if (typeof cost.quantity === 'number' && typeof cost.unit === 'string') {
      return `${cost.quantity} ${cost.unit}`;
    }
    return '';
  }

  private readNestedName(field: unknown): string {
    if (!field || typeof field !== 'object') {
      return '';
    }
    return this.readString((field as Record<string, unknown>).name);
  }

  private readString(value: unknown): string {
    return typeof value === 'string' ? value.trim() : '';
  }

  private assertValidCategory(category: DndSearchCategory): void {
    if (!VALID_CATEGORIES.includes(category)) {
      throw new Error(`Categoria de busca D&D inválida: ${String(category)}`);
    }
  }

  private translateCategoryLabel(category: DndSearchCategory): string {
    switch (category) {
      case 'monsters':
        return 'Monstro';
      case 'spells':
        return 'Magia';
      case 'equipment':
        return 'Equipamento';
      case 'races':
        return 'Raça';
      case 'classes':
        return 'Classe';
      case 'features':
        return 'Característica';
    }
  }

  private getCachedValue<K, V>(cache: Map<K, CacheEntry<V>>, key: K): V | null {
    const entry = cache.get(key);
    if (!entry) {
      return null;
    }
    if (Date.now() > entry.expiresAt) {
      // Mantém a entrada no Map para fallback offline caso a API esteja inacessível
      return null;
    }
    return entry.value;
  }

  private setCachedValue<K, V>(
    cache: Map<K, CacheEntry<V>>,
    key: K,
    value: V
  ): void {
    cache.set(key, {
      value,
      expiresAt: Date.now() + this.cacheTtlMs
    });
  }

  private loadPersistedCache(): void {
    if (!this.cacheFilePath) {
      return;
    }
    try {
      if (!fs.existsSync(this.cacheFilePath)) {
        return;
      }
      const raw = fs.readFileSync(this.cacheFilePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedSrdCacheFile>;
      if (!parsed || typeof parsed !== 'object') {
        return;
      }

      if (parsed.lists && typeof parsed.lists === 'object') {
        for (const cat of VALID_CATEGORIES) {
          const entry = parsed.lists[cat];
          if (entry && Array.isArray(entry.value) && typeof entry.expiresAt === 'number') {
            this.listCache.set(cat, entry);
          }
        }
      }

      if (parsed.details && typeof parsed.details === 'object') {
        for (const [key, entry] of Object.entries(parsed.details)) {
          if (entry && entry.value && typeof entry.expiresAt === 'number') {
            this.detailCache.set(key, entry);
          }
        }
      }
    } catch {
      // Cache corrompido é ignorado com segurança
    }
  }

  private savePersistedCache(): void {
    if (!this.cacheFilePath) {
      return;
    }
    try {
      const lists: Partial<Record<DndSearchCategory, CacheEntry<ApiListItem[]>>> = {};
      for (const [k, v] of this.listCache.entries()) {
        lists[k] = v;
      }

      const details: Record<string, CacheEntry<DndApiSearchResult>> = {};
      for (const [k, v] of this.detailCache.entries()) {
        details[k] = v;
      }

      const payload: PersistedSrdCacheFile = {
        version: 1,
        lists,
        details
      };

      const dir = path.dirname(this.cacheFilePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmpPath = `${this.cacheFilePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(payload), 'utf8');
      fs.renameSync(tmpPath, this.cacheFilePath);
    } catch {
      // Falha ao gravar cache não interrompe consulta online
    }
  }
}
