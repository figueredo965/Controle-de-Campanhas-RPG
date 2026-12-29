import fs from 'fs';
import path from 'path';
import {
  LoadedPluginDTO,
  PluginCatalogDTO,
  PluginLoadErrorDTO,
  PluginManifestType,
  SystemSchemaDTO
} from '../shared/types';
import { ValidationService } from './ValidationService';

export interface LoadedPluginRecord {
  metadata: LoadedPluginDTO;
  systemSchema?: SystemSchemaDTO;
  items: Record<string, unknown>[];
}

export interface PluginLoaderOptions {
  pluginsDir: string;
  validationService?: ValidationService;
  maxFileBytes?: number;
}

const DEFAULT_MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB por plugin JSON

/**
 * Carregador seguro de pacotes/plugins homebrew em formato `.json` (sem eval/execução de código).
 * Suporta pacotes de sistemas (`system_schema`), bestiários (`bestiary`), templates de handouts
 * (`handout_template`), modelos de mapas (`map_template`) e tabelas aleatórias (`random_table`).
 */
export class PluginLoaderService {
  private readonly pluginsDir: string;
  private readonly validationService: ValidationService;
  private readonly maxFileBytes: number;
  private records: LoadedPluginRecord[] = [];
  private errors: PluginLoadErrorDTO[] = [];

  constructor(options: PluginLoaderOptions) {
    this.pluginsDir = path.resolve(options.pluginsDir);
    this.validationService = options.validationService ?? new ValidationService();
    this.maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
  }

  public getPluginsDir(): string {
    return this.pluginsDir;
  }

  public ensurePluginsDir(): void {
    fs.mkdirSync(this.pluginsDir, { recursive: true });
  }

  /**
   * Varre o diretório `userData/plugins/` carregando apenas arquivos `.json` válidos
   * dentro da pasta autorizada (proteção contra path traversal / symlinks).
   */
  public reload(): PluginCatalogDTO {
    this.ensurePluginsDir();
    const loaded: LoadedPluginRecord[] = [];
    const errors: PluginLoadErrorDTO[] = [];

    let realRoot = this.pluginsDir;
    try {
      realRoot = fs.realpathSync(this.pluginsDir);
    } catch {
      this.records = [];
      this.errors = [{ fileName: '(pasta)', error: 'Não foi possível acessar o diretório de plugins.' }];
      return this.getCatalog();
    }

    const normRoot =
      process.platform === 'win32'
        ? `${realRoot.toLowerCase()}${path.sep}`
        : `${realRoot}${path.sep}`;

    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(this.pluginsDir, { withFileTypes: true });
    } catch (error) {
      errors.push({
        fileName: '(pasta)',
        error: error instanceof Error ? error.message : 'Falha ao ler diretório de plugins.'
      });
      this.records = [];
      this.errors = errors;
      return this.getCatalog();
    }

    const seenIds = new Set<string>();
    for (const entry of entries) {
      if (!entry.isFile() && !entry.isSymbolicLink()) {
        continue;
      }
      if (!entry.name.toLowerCase().endsWith('.json')) {
        continue;
      }

      const candidatePath = path.resolve(this.pluginsDir, entry.name);
      try {
        const realPath = fs.realpathSync(candidatePath);
        const normTarget = process.platform === 'win32' ? realPath.toLowerCase() : realPath;
        if (!normTarget.startsWith(normRoot)) {
          errors.push({
            fileName: entry.name,
            error: 'Arquivo ignorado por apontar para fora da pasta autorizada de plugins.'
          });
          continue;
        }

        const stats = fs.statSync(realPath);
        if (!stats.isFile()) {
          continue;
        }
        if (stats.size > this.maxFileBytes) {
          errors.push({
            fileName: entry.name,
            error: `Arquivo excede o limite de ${(this.maxFileBytes / (1024 * 1024)).toFixed(1)} MB.`
          });
          continue;
        }

        const rawContent = fs.readFileSync(realPath, 'utf8');
        const parsed = this.parseAndValidateJson(rawContent, entry.name);
        if (seenIds.has(parsed.metadata.id)) {
          errors.push({
            fileName: entry.name,
            error: `ID de plugin duplicado: "${parsed.metadata.id}".`
          });
          continue;
        }

        seenIds.add(parsed.metadata.id);
        loaded.push(parsed);
      } catch (error) {
        errors.push({
          fileName: entry.name,
          error: error instanceof Error ? error.message : 'Erro inválido ao carregar plugin JSON.'
        });
      }
    }

    this.records = loaded;
    this.errors = errors;
    return this.getCatalog();
  }

  public getCatalog(): PluginCatalogDTO {
    return {
      pluginsDir: this.pluginsDir,
      plugins: this.records.map((r) => ({ ...r.metadata })),
      errors: this.errors.map((e) => ({ ...e }))
    };
  }

  public getSystemSchemas(): SystemSchemaDTO[] {
    return this.records
      .filter((r) => r.systemSchema !== undefined)
      .map((r) => ({
        ...r.systemSchema!,
        attributes: r.systemSchema!.attributes.map((a) => ({ ...a })),
        savingThrows: r.systemSchema!.savingThrows.map((s) => ({ ...s })),
        skills: r.systemSchema!.skills.map((k) => ({ ...k })),
        resources: r.systemSchema!.resources.map((res) => ({ ...res })),
        formulas: r.systemSchema!.formulas.map((f) => ({ ...f }))
      }));
  }

  public getItemsByType(type: Exclude<PluginManifestType, 'system_schema'>): Record<string, unknown>[] {
    const out: Record<string, unknown>[] = [];
    for (const record of this.records) {
      if (record.metadata.type === type) {
        for (const item of record.items) {
          out.push({ ...item, _pluginId: record.metadata.id });
        }
      }
    }
    return out;
  }

  /**
   * Valida e copia um arquivo `.json` externo selecionado pelo usuário para `userData/plugins/`,
   * recarregando o catálogo imediatamente.
   */
  public importPluginFile(sourceFilePath: string): PluginCatalogDTO {
    const resolvedSource = path.resolve(sourceFilePath);
    if (!resolvedSource.toLowerCase().endsWith('.json')) {
      throw new Error('Apenas pacotes com extensão .json são permitidos.');
    }

    const stats = fs.statSync(resolvedSource);
    if (!stats.isFile()) {
      throw new Error('O arquivo selecionado não é válido.');
    }
    if (stats.size > this.maxFileBytes) {
      throw new Error(
        `O plugin selecionado excede o limite de ${(this.maxFileBytes / (1024 * 1024)).toFixed(1)} MB.`
      );
    }

    const content = fs.readFileSync(resolvedSource, 'utf8');
    const validated = this.parseAndValidateJson(content, path.basename(resolvedSource));

    this.ensurePluginsDir();
    const safeFileName = `${validated.metadata.id}.json`;
    const destPath = path.resolve(this.pluginsDir, safeFileName);
    const normRoot =
      process.platform === 'win32'
        ? `${this.pluginsDir.toLowerCase()}${path.sep}`
        : `${this.pluginsDir}${path.sep}`;
    const normDest = process.platform === 'win32' ? destPath.toLowerCase() : destPath;
    if (!normDest.startsWith(normRoot)) {
      throw new Error('Nome de arquivo de destino inválido para plugin.');
    }

    fs.writeFileSync(destPath, content, 'utf8');
    return this.reload();
  }

  private parseAndValidateJson(rawContent: string, fileName: string): LoadedPluginRecord {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawContent);
    } catch {
      throw new Error(`JSON malformado em "${fileName}".`);
    }

    const manifest = this.validationService.validatePluginManifest(parsed);
    const metadata: LoadedPluginDTO = {
      id: manifest.id,
      name: manifest.name,
      version: manifest.version,
      author: manifest.author,
      description: manifest.description,
      type: manifest.type,
      fileName,
      systemSchemaId: manifest.systemSchema?.id,
      itemCount: manifest.type === 'system_schema' ? 1 : manifest.items.length
    };

    const systemSchema: SystemSchemaDTO | undefined = manifest.systemSchema
      ? {
          ...manifest.systemSchema,
          isBuiltIn: false,
          source: 'plugin',
          userId: null
        }
      : undefined;

    return {
      metadata,
      systemSchema,
      items: manifest.items
    };
  }
}
