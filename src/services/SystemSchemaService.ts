import fs from 'fs';
import path from 'path';
import { SystemSchemaDTO, SystemSchemaInput } from '../shared/types';
import { BUILT_IN_SYSTEM_SCHEMAS, cloneBuiltInSystemSchemas } from '../systems/builtInSystems';
import { PluginLoaderService } from './PluginLoaderService';
import { ValidationError, ValidationService } from './ValidationService';

export interface ISystemSchemaRepository {
  findAll(): Promise<SystemSchemaDTO[]>;
  findById(id: string): Promise<SystemSchemaDTO | null>;
  create(userId: number | null, input: SystemSchemaInput): Promise<SystemSchemaDTO>;
  update(id: string, input: SystemSchemaInput): Promise<SystemSchemaDTO | null>;
  delete(id: string): Promise<boolean>;
}

export interface SystemSchemaServiceOptions {
  repository?: ISystemSchemaRepository;
  pluginLoader?: PluginLoaderService;
  validationService?: ValidationService;
  localFallbackFilePath?: string;
}

/**
 * Orquestrador multi-sistema que combina:
 * 1) 6 templates oficiais pré-instalados (read-only)
 * 2) Sistemas customizados salvos no MySQL (com fallback local JSON quando DB estiver offline)
 * 3) Sistemas carregados via plugins `.json` em `userData/plugins/`
 */
export class SystemSchemaService {
  private readonly repository?: ISystemSchemaRepository;
  private readonly pluginLoader?: PluginLoaderService;
  private readonly validationService: ValidationService;
  private readonly localFallbackFilePath?: string;

  constructor(options: SystemSchemaServiceOptions = {}) {
    this.repository = options.repository;
    this.pluginLoader = options.pluginLoader;
    this.validationService = options.validationService ?? new ValidationService();
    this.localFallbackFilePath = options.localFallbackFilePath;
  }

  public async listAll(): Promise<SystemSchemaDTO[]> {
    const byId = new Map<string, SystemSchemaDTO>();

    for (const builtin of cloneBuiltInSystemSchemas()) {
      byId.set(builtin.id, builtin);
    }

    const customList = await this.loadCustomSchemas();
    for (const custom of customList) {
      if (!this.isBuiltInId(custom.id)) {
        byId.set(custom.id, { ...custom, source: 'custom', isBuiltIn: false });
      }
    }

    if (this.pluginLoader) {
      for (const pluginSchema of this.pluginLoader.getSystemSchemas()) {
        if (!byId.has(pluginSchema.id)) {
          byId.set(pluginSchema.id, { ...pluginSchema, source: 'plugin', isBuiltIn: false });
        }
      }
    }

    return Array.from(byId.values());
  }

  public async getById(id: string): Promise<SystemSchemaDTO | null> {
    const safeId = this.validationService.validateSystemSchemaId(id);
    const all = await this.listAll();
    return all.find((s) => s.id === safeId) ?? null;
  }

  public async create(userId: number | null, input: SystemSchemaInput): Promise<SystemSchemaDTO> {
    const validated = this.validationService.validateSystemSchemaInput(input);
    if (this.isBuiltInId(validated.id)) {
      throw new ValidationError(
        `O ID "${validated.id}" é reservado para um sistema oficial. Escolha outro ID ou use Duplicar.`
      );
    }

    const existing = await this.getById(validated.id);
    if (existing) {
      throw new ValidationError(`Já existe um sistema cadastrado com o ID "${validated.id}".`);
    }

    if (this.repository) {
      try {
        const created = await this.repository.create(userId, validated);
        this.upsertLocalFallback(created);
        return created;
      } catch (error) {
        if (!this.localFallbackFilePath || !this.isDatabaseUnavailableError(error)) {
          throw error;
        }
      }
    }

    const now = new Date().toISOString();
    const record: SystemSchemaDTO = {
      ...validated,
      userId,
      isBuiltIn: false,
      source: 'custom',
      createdAt: now,
      updatedAt: now
    };
    this.upsertLocalFallback(record);
    return record;
  }

  public async update(id: string, input: SystemSchemaInput): Promise<SystemSchemaDTO> {
    const safeId = this.validationService.validateSystemSchemaId(id);
    if (this.isBuiltInId(safeId)) {
      throw new ValidationError('Sistemas oficiais não podem ser editados diretamente. Use Duplicar.');
    }

    const existing = await this.getById(safeId);
    if (!existing) {
      throw new Error(`Sistema "${safeId}" não encontrado.`);
    }
    if (existing.source === 'plugin') {
      throw new ValidationError(
        'Sistemas carregados via plugin .json são somente leitura. Use Duplicar para personalizá-lo.'
      );
    }

    const validated = this.validationService.validateSystemSchemaInput({ ...input, id: safeId });

    if (this.repository) {
      try {
        const updated = await this.repository.update(safeId, validated);
        if (updated) {
          this.upsertLocalFallback(updated);
          return updated;
        }
      } catch (error) {
        if (!this.localFallbackFilePath || !this.isDatabaseUnavailableError(error)) {
          throw error;
        }
      }
    }

    const record: SystemSchemaDTO = {
      ...existing,
      ...validated,
      isBuiltIn: false,
      source: 'custom',
      updatedAt: new Date().toISOString()
    };
    this.upsertLocalFallback(record);
    return record;
  }

  public async delete(id: string): Promise<boolean> {
    const safeId = this.validationService.validateSystemSchemaId(id);
    if (this.isBuiltInId(safeId)) {
      throw new ValidationError('Sistemas oficiais não podem ser excluídos.');
    }

    const existing = await this.getById(safeId);
    if (!existing) {
      throw new Error(`Sistema "${safeId}" não encontrado para exclusão.`);
    }
    if (existing.source === 'plugin') {
      throw new ValidationError(
        'Sistemas de plugin devem ser removidos excluindo o arquivo .json na pasta plugins/.'
      );
    }

    let deletedRemote = false;
    if (this.repository) {
      try {
        deletedRemote = await this.repository.delete(safeId);
      } catch (error) {
        if (!this.localFallbackFilePath || !this.isDatabaseUnavailableError(error)) {
          throw error;
        }
      }
    }

    const deletedLocal = this.deleteFromLocalFallback(safeId);
    return deletedRemote || deletedLocal;
  }

  public async duplicate(
    userId: number | null,
    sourceId: string,
    newId: string,
    newName: string
  ): Promise<SystemSchemaDTO> {
    const source = await this.getById(sourceId);
    if (!source) {
      throw new Error(`Sistema de origem "${sourceId}" não encontrado.`);
    }

    const safeNewId = this.validationService.validateSystemSchemaId(newId, 'Novo ID do sistema');
    const safeNewName = this.validationService.sanitizeText(newName, 120, 'Novo nome do sistema', false);

    return this.create(userId, {
      id: safeNewId,
      name: safeNewName,
      version: source.version,
      attributes: source.attributes.map((a) => ({ ...a })),
      savingThrows: source.savingThrows.map((s) => ({ ...s })),
      skills: source.skills.map((k) => ({ ...k })),
      resources: source.resources.map((r) => ({ ...r })),
      formulas: source.formulas.map((f) => ({ ...f }))
    });
  }

  private isBuiltInId(id: string): boolean {
    return BUILT_IN_SYSTEM_SCHEMAS.some((s) => s.id === id);
  }

  private async loadCustomSchemas(): Promise<SystemSchemaDTO[]> {
    if (this.repository) {
      try {
        const remote = await this.repository.findAll();
        if (remote.length > 0 && this.localFallbackFilePath) {
          this.saveLocalFallbackList(remote.filter((s) => !s.isBuiltIn));
        }
        return remote;
      } catch (error) {
        if (!this.localFallbackFilePath || !this.isDatabaseUnavailableError(error)) {
          // Quando MySQL estiver inacessível, recorre ao cache local se disponível
          if (!this.localFallbackFilePath) {
            return [];
          }
        }
      }
    }
    return this.readLocalFallbackList();
  }

  private isDatabaseUnavailableError(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }
    const code = String((error as { code?: string }).code ?? '');
    return ['ETIMEDOUT', 'ECONNREFUSED', 'ENOTFOUND', 'PROTOCOL_CONNECTION_LOST'].includes(code);
  }

  private readLocalFallbackList(): SystemSchemaDTO[] {
    if (!this.localFallbackFilePath || !fs.existsSync(this.localFallbackFilePath)) {
      return [];
    }
    try {
      const raw = fs.readFileSync(this.localFallbackFilePath, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as SystemSchemaDTO[]) : [];
    } catch {
      return [];
    }
  }

  private saveLocalFallbackList(list: SystemSchemaDTO[]): void {
    if (!this.localFallbackFilePath) {
      return;
    }
    try {
      fs.mkdirSync(path.dirname(this.localFallbackFilePath), { recursive: true });
      const tmp = `${this.localFallbackFilePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(list, null, 2), 'utf8');
      fs.renameSync(tmp, this.localFallbackFilePath);
    } catch {
      // Falha ao gravar cache local não bloqueia o fluxo
    }
  }

  private upsertLocalFallback(record: SystemSchemaDTO): void {
    if (!this.localFallbackFilePath) {
      return;
    }
    const list = this.readLocalFallbackList().filter((item) => item.id !== record.id);
    list.push(record);
    this.saveLocalFallbackList(list);
  }

  private deleteFromLocalFallback(id: string): boolean {
    if (!this.localFallbackFilePath) {
      return false;
    }
    const current = this.readLocalFallbackList();
    const filtered = current.filter((item) => item.id !== id);
    if (filtered.length === current.length) {
      return false;
    }
    this.saveLocalFallbackList(filtered);
    return true;
  }
}
