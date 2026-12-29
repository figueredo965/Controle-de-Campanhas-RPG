import { RowDataPacket } from 'mysql2/promise';
import { NotificationLogDTO } from '../shared/types';
import { BaseRepository } from './BaseRepository';

interface NotificationLogRow extends RowDataPacket {
  id: number;
  campaign_id: number;
  player_id: number | null;
  player_name: string | null;
  session_id: number | null;
  channel: string;
  recipient_phone: string;
  message: string;
  status: string;
  response_info: string;
  sent_at: Date | string;
}

export interface NotificationLogInput {
  campaignId: number;
  playerId: number | null;
  sessionId: number | null;
  channel: string;
  recipientPhone: string;
  message: string;
  status: string;
  responseInfo: string;
}

/**
 * Repository for recording and querying WhatsApp/notification dispatch logs.
 */
export class NotificationLogRepository extends BaseRepository {
  private mapRow(row: NotificationLogRow): NotificationLogDTO {
    return {
      id: this.toNumber(row.id),
      campaignId: this.toNumber(row.campaign_id),
      playerId: row.player_id === null ? null : this.toNumber(row.player_id),
      playerName: row.player_name ?? undefined,
      sessionId: row.session_id === null ? null : this.toNumber(row.session_id),
      channel: row.channel,
      recipientPhone: row.recipient_phone,
      message: row.message,
      status: row.status,
      responseInfo: row.response_info,
      sentAt: this.toIsoString(row.sent_at),
    };
  }

  public async create(input: NotificationLogInput): Promise<NotificationLogDTO> {
    const result = await this.db.execute(
      `INSERT INTO notification_logs (
         campaign_id,
         player_id,
         session_id,
         channel,
         recipient_phone,
         message,
         status,
         response_info
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.campaignId,
        input.playerId,
        input.sessionId,
        input.channel.trim() || 'WHATSAPP',
        input.recipientPhone.trim(),
        input.message,
        input.status.trim(),
        input.responseInfo ?? '',
      ]
    );

    const rows = await this.db.query<NotificationLogRow>(
      `SELECT
         nl.id,
         nl.campaign_id,
         nl.player_id,
         p.name AS player_name,
         nl.session_id,
         nl.channel,
         nl.recipient_phone,
         nl.message,
         nl.status,
         nl.response_info,
         nl.sent_at
       FROM notification_logs nl
       LEFT JOIN players p ON p.id = nl.player_id
       WHERE nl.id = ?
       LIMIT 1`,
      [result.insertId]
    );

    if (rows.length === 0) {
      throw new Error('Falha ao recuperar log de notificação recém-criado.');
    }
    return this.mapRow(rows[0]);
  }

  public async findByCampaign(campaignId: number): Promise<NotificationLogDTO[]> {
    const rows = await this.db.query<NotificationLogRow>(
      `SELECT
         nl.id,
         nl.campaign_id,
         nl.player_id,
         p.name AS player_name,
         nl.session_id,
         nl.channel,
         nl.recipient_phone,
         nl.message,
         nl.status,
         nl.response_info,
         nl.sent_at
       FROM notification_logs nl
       LEFT JOIN players p ON p.id = nl.player_id
       WHERE nl.campaign_id = ?
       ORDER BY nl.sent_at DESC, nl.id DESC`,
      [campaignId]
    );

    return rows.map((row) => this.mapRow(row));
  }

  /**
   * Lists only notification logs belonging to the authenticated PLAYER user
   * within a campaign (avoids exposing phone numbers/messages of other players).
   */
  public async findByCampaignForPlayerUser(
    campaignId: number,
    userId: number
  ): Promise<NotificationLogDTO[]> {
    const rows = await this.db.query<NotificationLogRow>(
      `SELECT
         nl.id,
         nl.campaign_id,
         nl.player_id,
         p.name AS player_name,
         nl.session_id,
         nl.channel,
         nl.recipient_phone,
         nl.message,
         nl.status,
         nl.response_info,
         nl.sent_at
       FROM notification_logs nl
       INNER JOIN players p ON p.id = nl.player_id
       WHERE nl.campaign_id = ?
         AND p.user_id = ?
       ORDER BY nl.sent_at DESC, nl.id DESC`,
      [campaignId, userId]
    );

    return rows.map((row) => this.mapRow(row));
  }
}
