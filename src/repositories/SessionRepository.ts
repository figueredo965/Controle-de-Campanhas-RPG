import { RowDataPacket } from 'mysql2/promise';
import { RollHistoryEntry, SessionDTO, SessionInput, SessionStatus } from '../shared/types';
import { BaseRepository } from './BaseRepository';

interface SessionRow extends RowDataPacket {
  id: number;
  campaign_id: number;
  session_number: number;
  status: SessionStatus;
  session_date: Date | string;
  summary: string;
  xp_distributed: number;
  next_session_date: Date | string | null;
  reminder_sent: number | boolean;
  roll_history_json?: string | null;
  created_at: Date | string;
}

const MAX_ROLL_HISTORY_PER_SESSION = 150;

/**
 * Repository for managing campaign game sessions and reminder dispatch status.
 */
export class SessionRepository extends BaseRepository {
  private parseRollHistory(raw: string | null | undefined): RollHistoryEntry[] {
    if (!raw || typeof raw !== 'string') {
      return [];
    }
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as RollHistoryEntry[]) : [];
    } catch {
      return [];
    }
  }

  private mapRow(row: SessionRow): SessionDTO {
    return {
      id: this.toNumber(row.id),
      campaignId: this.toNumber(row.campaign_id),
      sessionNumber: this.toNumber(row.session_number),
      status: row.status === 'AGENDADA' ? 'AGENDADA' : 'CONCLUIDA',
      sessionDate: this.toIsoString(row.session_date),
      summary: row.summary,
      xpDistributed: this.toNumber(row.xp_distributed, 0),
      nextSessionDate: this.toNullableIsoString(row.next_session_date),
      reminderSent: this.toBoolean(row.reminder_sent),
      rollHistory: this.parseRollHistory(row.roll_history_json),
      createdAt: this.toIsoString(row.created_at),
    };
  }

  public async findByCampaign(campaignId: number): Promise<SessionDTO[]> {
    const rows = await this.db.query<SessionRow>(
      `SELECT
         id,
         campaign_id,
         session_number,
         status,
         session_date,
         summary,
         xp_distributed,
         next_session_date,
         reminder_sent,
         roll_history_json,
         created_at
       FROM sessions
       WHERE campaign_id = ?
       ORDER BY session_number DESC, session_date DESC, id DESC`,
      [campaignId]
    );

    return rows.map((row) => this.mapRow(row));
  }

  public async findById(id: number): Promise<SessionDTO | null> {
    const rows = await this.db.query<SessionRow>(
      `SELECT
         id,
         campaign_id,
         session_number,
         status,
         session_date,
         summary,
         xp_distributed,
         next_session_date,
         reminder_sent,
         roll_history_json,
         created_at
       FROM sessions
       WHERE id = ?
       LIMIT 1`,
      [id]
    );

    if (rows.length === 0) {
      return null;
    }
    return this.mapRow(rows[0]);
  }

  public async create(input: SessionInput): Promise<SessionDTO> {
    const status: SessionStatus = input.status ?? 'CONCLUIDA';
    const result = await this.db.execute(
      `INSERT INTO sessions (
         campaign_id,
         session_number,
         status,
         session_date,
         summary,
         xp_distributed,
         next_session_date,
         reminder_sent
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.campaignId,
        input.sessionNumber,
        status,
        this.toRequiredDateParam(input.sessionDate),
        input.summary ?? '',
        input.xpDistributed,
        this.toNullableDateParam(input.nextSessionDate),
        false,
      ]
    );

    const created = await this.findById(result.insertId);
    if (!created) {
      throw new Error('Falha ao recuperar sessão recém-criada.');
    }
    return created;
  }

  public async update(id: number, input: SessionInput): Promise<SessionDTO | null> {
    const existing = await this.findById(id);
    if (!existing) {
      return null;
    }

    const status: SessionStatus = input.status ?? 'CONCLUIDA';
    const nextDateParam = this.toRequiredDateParam(input.sessionDate);
    const existingTime = Date.parse(existing.sessionDate);
    const nextTime = nextDateParam.getTime();
    const shouldResetReminder =
      status === 'AGENDADA' &&
      (existing.status !== 'AGENDADA' ||
        Number.isNaN(existingTime) ||
        existingTime !== nextTime);

    const result = await this.db.execute(
      `UPDATE sessions
       SET campaign_id = ?,
           session_number = ?,
           status = ?,
           session_date = ?,
           summary = ?,
           xp_distributed = ?,
           next_session_date = ?,
           reminder_sent = CASE WHEN ? THEN FALSE ELSE reminder_sent END
       WHERE id = ?`,
      [
        input.campaignId,
        input.sessionNumber,
        status,
        nextDateParam,
        input.summary ?? '',
        input.xpDistributed,
        this.toNullableDateParam(input.nextSessionDate),
        shouldResetReminder,
        id,
      ]
    );

    if (result.affectedRows === 0) {
      return null;
    }
    return this.findById(id);
  }

  public async delete(id: number): Promise<boolean> {
    const result = await this.db.execute(
      `DELETE FROM sessions WHERE id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  }

  public async markReminderSent(id: number, sent = true): Promise<boolean> {
    const result = await this.db.execute(
      `UPDATE sessions
       SET reminder_sent = ?
       WHERE id = ?`,
      [sent, id]
    );
    return result.affectedRows > 0;
  }

  public async appendRollHistory(
    sessionId: number,
    entry: RollHistoryEntry
  ): Promise<RollHistoryEntry | null> {
    const session = await this.findById(sessionId);
    if (!session) {
      return null;
    }
    const current = session.rollHistory ?? [];
    const next = [entry, ...current].slice(0, MAX_ROLL_HISTORY_PER_SESSION);
    await this.db.execute(
      `UPDATE sessions
       SET roll_history_json = ?
       WHERE id = ?`,
      [JSON.stringify(next), sessionId]
    );
    return entry;
  }
}
