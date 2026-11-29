import { DatabaseConnection } from '../database/DatabaseConnection';

/**
 * Abstract base class providing shared database access and type conversion helpers
 * for all concrete MySQL repositories.
 */
export abstract class BaseRepository {
  protected readonly db: DatabaseConnection;

  constructor(db: DatabaseConnection = DatabaseConnection.getInstance()) {
    this.db = db;
  }

  /**
   * Normalizes a MySQL DATETIME or string value into an ISO-8601 UTC string.
   */
  protected toIsoString(value: Date | string): string {
    if (value instanceof Date) {
      return value.toISOString();
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      return String(value);
    }
    return parsed.toISOString();
  }

  /**
   * Normalizes a nullable MySQL DATETIME or string value into an ISO-8601 string or null.
   */
  protected toNullableIsoString(value: Date | string | null | undefined): string | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    return this.toIsoString(value);
  }

  /**
   * Converts an optional ISO/date string or Date into a valid Date instance for mysql2
   * prepared statements, or null when empty.
   */
  protected toNullableDateParam(value: string | Date | null | undefined): Date | null {
    if (value === null || value === undefined) {
      return null;
    }
    if (typeof value === 'string' && value.trim() === '') {
      return null;
    }
    const parsed = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error('Formato de data/hora inválido.');
    }
    return parsed;
  }

  /**
   * Converts a required ISO/date string or Date into a valid Date instance for mysql2.
   */
  protected toRequiredDateParam(value: string | Date): Date {
    const parsed = this.toNullableDateParam(value);
    if (!parsed) {
      throw new Error('Data/hora obrigatória não informada.');
    }
    return parsed;
  }

  protected toBoolean(value: number | boolean | null | undefined): boolean {
    return Boolean(value);
  }

  protected toNumber(value: number | string | null | undefined, fallback = 0): number {
    if (value === null || value === undefined || value === '') {
      return fallback;
    }
    const parsed = Number(value);
    return Number.isNaN(parsed) ? fallback : parsed;
  }
}
