import { RowDataPacket } from 'mysql2/promise';
import { CampaignPlayerDTO, PlayerDTO, PlayerInput } from '../shared/types';
import { BaseRepository } from './BaseRepository';

interface PlayerRow extends RowDataPacket {
  id: number;
  user_id: number | null;
  name: string;
  whatsapp_phone: string;
  callmebot_apikey: string | null;
  email: string;
  notes: string;
  created_at: Date | string;
}

interface CampaignPlayerRow extends RowDataPacket {
  id: number;
  campaign_id: number;
  player_id: number;
  player_name: string;
  whatsapp_phone: string;
  callmebot_apikey: string | null;
  email: string;
  is_active: number | boolean;
  joined_at: Date | string;
}

/**
 * Repository for managing players and their N:N associations with campaigns.
 */
export class PlayerRepository extends BaseRepository {
  private mapPlayerRow(row: PlayerRow): PlayerDTO {
    return {
      id: this.toNumber(row.id),
      userId: row.user_id === null ? null : this.toNumber(row.user_id),
      name: row.name,
      whatsappPhone: row.whatsapp_phone,
      callmebotApiKey: row.callmebot_apikey ?? null,
      email: row.email,
      notes: row.notes,
      createdAt: this.toIsoString(row.created_at),
    };
  }

  private mapCampaignPlayerRow(row: CampaignPlayerRow): CampaignPlayerDTO {
    return {
      id: this.toNumber(row.id),
      campaignId: this.toNumber(row.campaign_id),
      playerId: this.toNumber(row.player_id),
      playerName: row.player_name,
      whatsappPhone: row.whatsapp_phone,
      callmebotApiKey: row.callmebot_apikey ?? null,
      email: row.email,
      isActive: this.toBoolean(row.is_active),
      joinedAt: this.toIsoString(row.joined_at),
    };
  }

  public async findAll(userId?: number): Promise<PlayerDTO[]> {
    if (userId !== undefined) {
      const rows = await this.db.query<PlayerRow>(
        `SELECT id, user_id, name, whatsapp_phone, callmebot_apikey, email, notes, created_at
         FROM players
         WHERE user_id = ? OR user_id IS NULL
         ORDER BY name ASC, id ASC`,
        [userId]
      );
      return rows.map((row) => this.mapPlayerRow(row));
    }

    const rows = await this.db.query<PlayerRow>(
      `SELECT id, user_id, name, whatsapp_phone, callmebot_apikey, email, notes, created_at
       FROM players
       ORDER BY name ASC, id ASC`
    );
    return rows.map((row) => this.mapPlayerRow(row));
  }

  /**
   * Lists players associated with a PLAYER user (own player profile by user_id or email)
   * and teammates in campaigns the player belongs to.
   */
  public async findAllForPlayerUser(
    userId: number,
    userEmail = ''
  ): Promise<PlayerDTO[]> {
    const normalizedEmail = userEmail.trim().toLowerCase();
    const rows = await this.db.query<PlayerRow>(
      `SELECT DISTINCT
         p.id,
         p.user_id,
         p.name,
         p.whatsapp_phone,
         p.callmebot_apikey,
         p.email,
         p.notes,
         p.created_at
       FROM players p
       LEFT JOIN campaign_players cp ON cp.player_id = p.id AND cp.is_active = TRUE
       WHERE p.user_id = ?
          OR (? <> '' AND LOWER(p.email) = ?)
          OR cp.campaign_id IN (
            SELECT cp_me.campaign_id
            FROM campaign_players cp_me
            INNER JOIN players p_me ON p_me.id = cp_me.player_id
            WHERE cp_me.is_active = TRUE
              AND (
                p_me.user_id = ?
                OR (? <> '' AND LOWER(p_me.email) = ?)
              )
          )
       ORDER BY p.name ASC, p.id ASC`,
      [userId, normalizedEmail, normalizedEmail, userId, normalizedEmail, normalizedEmail]
    );

    return rows.map((row) => this.mapPlayerRow(row));
  }

  /**
   * Verifies whether a player record belongs to the authenticated user (owner or matching email).
   */
  public async isOwnedByUser(
    playerId: number,
    userId: number,
    userEmail = ''
  ): Promise<boolean> {
    const normalizedEmail = userEmail.trim().toLowerCase();
    const rows = await this.db.query<RowDataPacket>(
      `SELECT id
       FROM players
       WHERE id = ?
         AND (
           user_id = ?
           OR (? <> '' AND LOWER(email) = ?)
         )
       LIMIT 1`,
      [playerId, userId, normalizedEmail, normalizedEmail]
    );
    return rows.length > 0;
  }

  public async findById(id: number): Promise<PlayerDTO | null> {
    const rows = await this.db.query<PlayerRow>(
      `SELECT id, user_id, name, whatsapp_phone, callmebot_apikey, email, notes, created_at
       FROM players
       WHERE id = ?
       LIMIT 1`,
      [id]
    );

    if (rows.length === 0) {
      return null;
    }
    return this.mapPlayerRow(rows[0]);
  }

  public async create(input: PlayerInput, userId: number | null = null): Promise<PlayerDTO> {
    const callmebotKey = input.callmebotApiKey?.trim() || null;
    const result = await this.db.execute(
      `INSERT INTO players (user_id, name, whatsapp_phone, callmebot_apikey, email, notes)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        userId,
        input.name.trim(),
        input.whatsappPhone.trim(),
        callmebotKey,
        input.email.trim(),
        input.notes ?? '',
      ]
    );

    const created = await this.findById(result.insertId);
    if (!created) {
      throw new Error('Falha ao recuperar jogador recém-criado.');
    }
    return created;
  }

  public async update(id: number, input: PlayerInput): Promise<PlayerDTO | null> {
    const callmebotKey = input.callmebotApiKey?.trim() || null;
    const result = await this.db.execute(
      `UPDATE players
       SET name = ?,
           whatsapp_phone = ?,
           callmebot_apikey = ?,
           email = ?,
           notes = ?
       WHERE id = ?`,
      [
        input.name.trim(),
        input.whatsappPhone.trim(),
        callmebotKey,
        input.email.trim(),
        input.notes ?? '',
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
      `DELETE FROM players WHERE id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  }

  public async listByCampaign(campaignId: number): Promise<CampaignPlayerDTO[]> {
    const rows = await this.db.query<CampaignPlayerRow>(
      `SELECT
         cp.id,
         cp.campaign_id,
         cp.player_id,
         p.name AS player_name,
         p.whatsapp_phone,
         p.callmebot_apikey,
         p.email,
         cp.is_active,
         cp.joined_at
       FROM campaign_players cp
       INNER JOIN players p ON p.id = cp.player_id
       WHERE cp.campaign_id = ?
       ORDER BY p.name ASC, cp.id ASC`,
      [campaignId]
    );

    return rows.map((row) => this.mapCampaignPlayerRow(row));
  }

  public async linkToCampaign(
    campaignId: number,
    playerId: number,
    isActive = true
  ): Promise<CampaignPlayerDTO> {
    await this.db.execute(
      `INSERT INTO campaign_players (campaign_id, player_id, is_active)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE is_active = VALUES(is_active)`,
      [campaignId, playerId, isActive]
    );

    const rows = await this.db.query<CampaignPlayerRow>(
      `SELECT
         cp.id,
         cp.campaign_id,
         cp.player_id,
         p.name AS player_name,
         p.whatsapp_phone,
         p.callmebot_apikey,
         p.email,
         cp.is_active,
         cp.joined_at
       FROM campaign_players cp
       INNER JOIN players p ON p.id = cp.player_id
       WHERE cp.campaign_id = ? AND cp.player_id = ?
       LIMIT 1`,
      [campaignId, playerId]
    );

    if (rows.length === 0) {
      throw new Error('Falha ao vincular jogador à campanha.');
    }
    return this.mapCampaignPlayerRow(rows[0]);
  }

  public async unlinkFromCampaign(campaignId: number, playerId: number): Promise<boolean> {
    const result = await this.db.execute(
      `DELETE FROM campaign_players
       WHERE campaign_id = ? AND player_id = ?`,
      [campaignId, playerId]
    );
    return result.affectedRows > 0;
  }
}
