import { RowDataPacket } from 'mysql2/promise';
import { UserDTO, UserRole } from '../shared/types';
import { BaseRepository } from './BaseRepository';

interface UserPublicRow extends RowDataPacket {
  id: number;
  username: string;
  email: string;
  role: UserRole;
  created_at: Date | string;
}

interface UserAuthRow extends UserPublicRow {
  password_hash: string;
}

export interface CreateUserInput {
  username: string;
  email: string;
  passwordHash: string;
  role: UserRole;
}

/**
 * Internal authentication record containing passwordHash for AuthService verification only.
 */
export interface UserAuthRecord extends UserDTO {
  passwordHash: string;
}

/**
 * Repository for persistence and lookup of application users (DMs and Players).
 */
export class UserRepository extends BaseRepository {
  private mapPublicRow(row: UserPublicRow): UserDTO {
    return {
      id: this.toNumber(row.id),
      username: row.username,
      email: row.email,
      role: row.role,
      createdAt: this.toIsoString(row.created_at),
    };
  }

  private mapAuthRow(row: UserAuthRow): UserAuthRecord {
    return {
      ...this.mapPublicRow(row),
      passwordHash: row.password_hash,
    };
  }

  public async create(input: CreateUserInput): Promise<UserDTO> {
    const result = await this.db.execute(
      `INSERT INTO users (username, email, password_hash, role)
       VALUES (?, ?, ?, ?)`,
      [input.username.trim(), input.email.trim().toLowerCase(), input.passwordHash, input.role]
    );

    const created = await this.findById(result.insertId);
    if (!created) {
      throw new Error('Falha ao recuperar usuário recém-criado.');
    }
    return created;
  }

  public async findById(id: number): Promise<UserDTO | null> {
    const rows = await this.db.query<UserPublicRow>(
      `SELECT id, username, email, role, created_at
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [id]
    );

    if (rows.length === 0) {
      return null;
    }
    return this.mapPublicRow(rows[0]);
  }

  /**
   * Returns user record including passwordHash exclusively for AuthService credential checks.
   */
  public async findByUsernameOrEmail(identifier: string): Promise<UserAuthRecord | null> {
    const normalized = identifier.trim();
    const rows = await this.db.query<UserAuthRow>(
      `SELECT id, username, email, password_hash, role, created_at
       FROM users
       WHERE username = ? OR email = ?
       LIMIT 1`,
      [normalized, normalized.toLowerCase()]
    );

    if (rows.length === 0) {
      return null;
    }
    return this.mapAuthRow(rows[0]);
  }

  /**
   * Checks whether a username or email is already registered without exposing password hashes.
   */
  public async existsByUsernameOrEmail(username: string, email: string): Promise<boolean> {
    const rows = await this.db.query<RowDataPacket>(
      `SELECT id
       FROM users
       WHERE username = ? OR email = ?
       LIMIT 1`,
      [username.trim(), email.trim().toLowerCase()]
    );
    return rows.length > 0;
  }
}
