import { RowDataPacket } from 'mysql2/promise';
import {
  SystemAttributeDef,
  SystemFormulaDef,
  SystemResourceDef,
  SystemSavingThrowDef,
  SystemSchemaDTO,
  SystemSchemaInput,
  SystemSkillDef
} from '../shared/types';
import { BaseRepository } from './BaseRepository';

interface SystemSchemaRow extends RowDataPacket {
  id: string;
  user_id: number | null;
  name: string;
  version: string;
  attributes_json: string;
  saving_throws_json: string;
  skills_json: string;
  resources_json: string;
  formulas_json: string;
  is_built_in: number | boolean;
  created_at: Date | string;
  updated_at: Date | string;
}

/**
 * Repositório parametrizado para persistência de sistemas de RPG customizados (`system_schemas`).
 */
export class SystemSchemaRepository extends BaseRepository {
  private mapRow(row: SystemSchemaRow): SystemSchemaDTO {
    return {
      id: row.id,
      userId: row.user_id === null ? null : this.toNumber(row.user_id),
      name: row.name,
      version: row.version,
      attributes: this.parseArray<SystemAttributeDef>(row.attributes_json),
      savingThrows: this.parseArray<SystemSavingThrowDef>(row.saving_throws_json),
      skills: this.parseArray<SystemSkillDef>(row.skills_json),
      resources: this.parseArray<SystemResourceDef>(row.resources_json),
      formulas: this.parseArray<SystemFormulaDef>(row.formulas_json),
      isBuiltIn: this.toBoolean(row.is_built_in),
      source: this.toBoolean(row.is_built_in) ? 'builtin' : 'custom',
      createdAt: this.toIsoString(row.created_at),
      updatedAt: this.toIsoString(row.updated_at)
    };
  }

  private parseArray<T>(raw: string): T[] {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }

  public async findAll(): Promise<SystemSchemaDTO[]> {
    const rows = await this.db.query<SystemSchemaRow>(
      `SELECT
         id,
         user_id,
         name,
         version,
         attributes_json,
         saving_throws_json,
         skills_json,
         resources_json,
         formulas_json,
         is_built_in,
         created_at,
         updated_at
       FROM system_schemas
       ORDER BY is_built_in DESC, name ASC, id ASC`
    );
    return rows.map((row) => this.mapRow(row));
  }

  public async findById(id: string): Promise<SystemSchemaDTO | null> {
    const rows = await this.db.query<SystemSchemaRow>(
      `SELECT
         id,
         user_id,
         name,
         version,
         attributes_json,
         saving_throws_json,
         skills_json,
         resources_json,
         formulas_json,
         is_built_in,
         created_at,
         updated_at
       FROM system_schemas
       WHERE id = ?
       LIMIT 1`,
      [id]
    );
    if (rows.length === 0) {
      return null;
    }
    return this.mapRow(rows[0]);
  }

  public async create(userId: number | null, input: SystemSchemaInput): Promise<SystemSchemaDTO> {
    await this.db.execute(
      `INSERT INTO system_schemas (
         id,
         user_id,
         name,
         version,
         attributes_json,
         saving_throws_json,
         skills_json,
         resources_json,
         formulas_json,
         is_built_in
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.id,
        userId,
        input.name,
        input.version,
        JSON.stringify(input.attributes),
        JSON.stringify(input.savingThrows),
        JSON.stringify(input.skills),
        JSON.stringify(input.resources),
        JSON.stringify(input.formulas),
        false
      ]
    );

    const created = await this.findById(input.id);
    if (!created) {
      throw new Error('Falha ao recuperar sistema recém-criado.');
    }
    return created;
  }

  public async update(id: string, input: SystemSchemaInput): Promise<SystemSchemaDTO | null> {
    const result = await this.db.execute(
      `UPDATE system_schemas
       SET name = ?,
           version = ?,
           attributes_json = ?,
           saving_throws_json = ?,
           skills_json = ?,
           resources_json = ?,
           formulas_json = ?
       WHERE id = ?
         AND is_built_in = 0`,
      [
        input.name,
        input.version,
        JSON.stringify(input.attributes),
        JSON.stringify(input.savingThrows),
        JSON.stringify(input.skills),
        JSON.stringify(input.resources),
        JSON.stringify(input.formulas),
        id
      ]
    );

    if (result.affectedRows === 0) {
      return null;
    }
    return this.findById(id);
  }

  public async delete(id: string): Promise<boolean> {
    const result = await this.db.execute(
      `DELETE FROM system_schemas
       WHERE id = ?
         AND is_built_in = 0`,
      [id]
    );
    return result.affectedRows > 0;
  }
}
