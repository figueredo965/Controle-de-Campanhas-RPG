import { RowDataPacket } from 'mysql2/promise';
import { CampaignDTO, CampaignInput, CampaignStatus, UserRole } from '../shared/types';
import { BaseRepository } from './BaseRepository';

interface CampaignRow extends RowDataPacket {
  id: number;
  user_id: number;
  name: string;
  description: string;
  system_id?: string | null;
  system_version: string;
  status: CampaignStatus;
  next_session_at: Date | string | null;
  player_count: number | string;
  created_at: Date | string;
  updated_at?: Date | string | null;
}

/**
 * Repository for CRUD operations and player count aggregation on D&D campaigns.
 */
export class CampaignRepository extends BaseRepository {
  private mapRow(row: CampaignRow): CampaignDTO {
    return {
      id: this.toNumber(row.id),
      userId: this.toNumber(row.user_id),
      name: row.name,
      description: row.description,
      systemId: row.system_id ?? null,
      systemVersion: row.system_version,
      status: row.status,
      nextSessionAt: this.toNullableIsoString(row.next_session_at),
      playerCount: this.toNumber(row.player_count, 0),
      createdAt: this.toIsoString(row.created_at),
      updatedAt: this.toNullableIsoString(row.updated_at ?? null) ?? undefined,
    };
  }

  public async findAllByUserId(userId: number): Promise<CampaignDTO[]> {
    const rows = await this.db.query<CampaignRow>(
      `SELECT
         c.id,
         c.user_id,
         c.name,
         c.description,
         c.system_id,
         c.system_version,
         c.status,
         c.next_session_at,
         c.created_at,
         c.updated_at,
         COUNT(DISTINCT cp.player_id) AS player_count
       FROM campaigns c
       LEFT JOIN campaign_players cp
         ON cp.campaign_id = c.id AND cp.is_active = TRUE
       WHERE c.user_id = ?
       GROUP BY
         c.id,
         c.user_id,
         c.name,
         c.description,
         c.system_id,
         c.system_version,
         c.status,
         c.next_session_at,
         c.created_at,
         c.updated_at
       ORDER BY c.created_at DESC, c.id DESC`,
      [userId]
    );

    return rows.map((row) => this.mapRow(row));
  }

  /**
   * Lists campaigns visible to an authenticated user according to their role:
   * - DM: campaigns created/owned by the user.
   * - PLAYER: campaigns owned by the user OR where a player linked by user_id is active.
   */
  public async findAllForUser(
    userId: number,
    role: UserRole,
    _userEmail = ''
  ): Promise<CampaignDTO[]> {
    if (role === 'DM') {
      return this.findAllByUserId(userId);
    }

    const rows = await this.db.query<CampaignRow>(
      `SELECT
         c.id,
         c.user_id,
         c.name,
         c.description,
         c.system_id,
         c.system_version,
         c.status,
         c.next_session_at,
         c.created_at,
         c.updated_at,
         COUNT(DISTINCT cp_all.player_id) AS player_count
       FROM campaigns c
       LEFT JOIN campaign_players cp_all
         ON cp_all.campaign_id = c.id AND cp_all.is_active = TRUE
       WHERE c.user_id = ?
          OR EXISTS (
            SELECT 1
            FROM campaign_players cp_me
            INNER JOIN players p_me ON p_me.id = cp_me.player_id
            WHERE cp_me.campaign_id = c.id
              AND cp_me.is_active = TRUE
              AND p_me.user_id = ?
          )
       GROUP BY
         c.id,
         c.user_id,
         c.name,
         c.description,
         c.system_id,
         c.system_version,
         c.status,
         c.next_session_at,
         c.created_at,
         c.updated_at
       ORDER BY c.created_at DESC, c.id DESC`,
      [userId, userId]
    );

    return rows.map((row) => this.mapRow(row));
  }

  /**
   * Checks whether a user can read a campaign (DM owner or active PLAYER linked by user_id).
   */
  public async userHasAccess(
    campaignId: number,
    userId: number,
    role: UserRole,
    _userEmail = ''
  ): Promise<boolean> {
    if (role === 'DM') {
      const rows = await this.db.query<RowDataPacket>(
        `SELECT id FROM campaigns WHERE id = ? AND user_id = ? LIMIT 1`,
        [campaignId, userId]
      );
      return rows.length > 0;
    }

    const rows = await this.db.query<RowDataPacket>(
      `SELECT c.id
       FROM campaigns c
       WHERE c.id = ?
         AND (
           c.user_id = ?
           OR EXISTS (
             SELECT 1
             FROM campaign_players cp
             INNER JOIN players p ON p.id = cp.player_id
             WHERE cp.campaign_id = c.id
               AND cp.is_active = TRUE
               AND p.user_id = ?
           )
         )
       LIMIT 1`,
      [campaignId, userId, userId]
    );

    return rows.length > 0;
  }

  public async findById(id: number): Promise<CampaignDTO | null> {
    const rows = await this.db.query<CampaignRow>(
      `SELECT
         c.id,
         c.user_id,
         c.name,
         c.description,
         c.system_id,
         c.system_version,
         c.status,
         c.next_session_at,
         c.created_at,
         c.updated_at,
         COUNT(DISTINCT cp.player_id) AS player_count
       FROM campaigns c
       LEFT JOIN campaign_players cp
         ON cp.campaign_id = c.id AND cp.is_active = TRUE
       WHERE c.id = ?
       GROUP BY
         c.id,
         c.user_id,
         c.name,
         c.description,
         c.system_id,
         c.system_version,
         c.status,
         c.next_session_at,
         c.created_at,
         c.updated_at
       LIMIT 1`,
      [id]
    );

    if (rows.length === 0) {
      return null;
    }
    return this.mapRow(rows[0]);
  }

  public async create(userId: number, input: CampaignInput): Promise<CampaignDTO> {
    const result = await this.db.execute(
      `INSERT INTO campaigns (user_id, name, description, system_id, system_version, status, next_session_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        input.name.trim(),
        input.description ?? '',
        input.systemId?.trim() || null,
        input.systemVersion.trim() || 'D&D 5e',
        input.status,
        this.toNullableDateParam(input.nextSessionAt),
      ]
    );

    const created = await this.findById(result.insertId);
    if (!created) {
      throw new Error('Falha ao recuperar campanha recém-criada.');
    }
    return created;
  }

  public async update(id: number, input: CampaignInput): Promise<CampaignDTO | null> {
    const result = await this.db.execute(
      `UPDATE campaigns
       SET name = ?,
           description = ?,
           system_id = ?,
           system_version = ?,
           status = ?,
           next_session_at = ?
       WHERE id = ?`,
      [
        input.name.trim(),
        input.description ?? '',
        input.systemId?.trim() || null,
        input.systemVersion.trim() || 'D&D 5e',
        input.status,
        this.toNullableDateParam(input.nextSessionAt),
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
      `DELETE FROM campaigns WHERE id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  }

  public async updateNextSession(campaignId: number, nextSessionAt: string | null): Promise<boolean> {
    const result = await this.db.execute(
      `UPDATE campaigns
       SET next_session_at = ?
       WHERE id = ?`,
      [this.toNullableDateParam(nextSessionAt), campaignId]
    );
    return result.affectedRows > 0;
  }
}
