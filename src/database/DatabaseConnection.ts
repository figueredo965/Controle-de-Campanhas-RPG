import path from 'path';
import { config as loadDotenv } from 'dotenv';
import {
  createPool,
  Pool,
  PoolConnection,
  ResultSetHeader,
  RowDataPacket,
} from 'mysql2/promise';

export type SqlParam = string | number | bigint | boolean | Date | Buffer | null;

interface DatabaseConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  ssl?: { rejectUnauthorized: boolean };
}

/**
 * Singleton responsible for managing the MySQL connection pool using mysql2/promise.
 * Credentials are loaded exclusively from environment variables via dotenv.
 */
export class DatabaseConnection {
  private static instance: DatabaseConnection | null = null;
  private readonly pool: Pool;

  private constructor() {
    DatabaseConnection.loadEnvironment();
    const config = DatabaseConnection.readConfig();

    this.pool = createPool({
      host: config.host,
      port: config.port,
      user: config.user,
      password: config.password,
      database: config.database,
      timezone: 'Z',
      ...(config.ssl ? { ssl: config.ssl } : {}),
      connectionLimit: 10,
      waitForConnections: true,
      namedPlaceholders: false,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000,
      connectTimeout: 10000,
    });
  }

  public static getInstance(): DatabaseConnection {
    if (!DatabaseConnection.instance) {
      DatabaseConnection.instance = new DatabaseConnection();
    }
    return DatabaseConnection.instance;
  }

  private static loadEnvironment(): void {
    loadDotenv();

    if (!process.env.DB_HOST) {
      const fallbackEnvPath = path.resolve(__dirname, '../../.env');
      loadDotenv({ path: fallbackEnvPath });
    }
  }

  private static readConfig(): DatabaseConfig {
    const requiredKeys = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'] as const;
    const missing = requiredKeys.filter((key) => process.env[key] === undefined || process.env[key] === '');

    if (missing.length > 0) {
      throw new Error(
        `Variáveis de ambiente obrigatórias do banco não definidas: ${missing.join(', ')}`
      );
    }

    const rawPort = process.env.DB_PORT ?? '3306';
    const port = Number(rawPort);
    if (!Number.isInteger(port) || port <= 0) {
      throw new Error('Variável de ambiente DB_PORT inválida.');
    }

    const sslEnabled = ['true', '1', 'yes', 'require'].includes(
      (process.env.DB_SSL ?? '').trim().toLowerCase()
    );
    const rejectUnauthorized =
      (process.env.DB_SSL_REJECT_UNAUTHORIZED ?? 'true').trim().toLowerCase() !== 'false';

    return {
      host: process.env.DB_HOST as string,
      port,
      user: process.env.DB_USER as string,
      password: process.env.DB_PASSWORD as string,
      database: process.env.DB_NAME as string,
      ...(sslEnabled ? { ssl: { rejectUnauthorized } } : {}),
    };
  }

  /**
   * Executes a parameterized SELECT query using prepared statements.
   */
  public async query<T = RowDataPacket>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const [rows] = await this.pool.execute<RowDataPacket[]>(sql, params);
    return rows as unknown as T[];
  }

  /**
   * Executes a parameterized INSERT, UPDATE, or DELETE statement using prepared statements.
   */
  public async execute(sql: string, params: SqlParam[] = []): Promise<ResultSetHeader> {
    const [result] = await this.pool.execute<ResultSetHeader>(sql, params);
    return result;
  }

  /**
   * Executes DDL statements (e.g., CREATE TABLE IF NOT EXISTS) that MySQL does not support
   * via the prepared statement protocol.
   */
  public async executeDDL(sql: string): Promise<void> {
    await this.pool.query(sql);
  }

  /**
   * Acquires a connection from the pool for manual transaction management.
   */
  public async getConnection(): Promise<PoolConnection> {
    return this.pool.getConnection();
  }

  /**
   * Runs a callback inside a database transaction with automatic commit/rollback.
   */
  public async withTransaction<T>(callback: (connection: PoolConnection) => Promise<T>): Promise<T> {
    const connection = await this.pool.getConnection();
    try {
      await connection.beginTransaction();
      const result = await callback(connection);
      await connection.commit();
      return result;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Validates connectivity with the configured MySQL server without exposing credentials.
   */
  public async testConnection(): Promise<boolean> {
    let connection: PoolConnection | null = null;
    try {
      connection = await this.pool.getConnection();
      await connection.ping();
      await connection.execute('SELECT 1 AS ok');
      return true;
    } catch {
      return false;
    } finally {
      if (connection) {
        connection.release();
      }
    }
  }

  /**
   * Gracefully closes the connection pool and resets the singleton instance.
   */
  public async close(): Promise<void> {
    await this.pool.end();
    DatabaseConnection.instance = null;
  }
}
