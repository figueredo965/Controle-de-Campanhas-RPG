import { RowDataPacket } from 'mysql2/promise';
import { SessionDTO, SessionInput, SessionStatus } from '../shared/types';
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
  created_at: Date | string;
}

/**
 * Repository for managing campaign game sessions and reminder dispatch status.
 */
export class SessionRepository extends BaseRepository {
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
    const status: SessionStatus = input.status ?? 'CONCLUIDA';
    const result = await this.db.execute(
      `UPDATE sessions
       SET campaign_id = ?,
           session_number = ?,
           status = ?,
           session_date = ?,
           summary = ?,
           xp_distributed = ?,
           next_session_date = ?
       WHERE id = ?`,
      [
        input.campaignId,
        input.sessionNumber,
        status,
        this.toRequiredDateParam(input.sessionDate),
        input.summary ?? '',
        input.xpDistributed,
        this.toNullableDateParam(input.nextSessionDate),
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
}
