import { RowDataPacket } from 'mysql2/promise';
import { CampaignDTO, CampaignInput, CampaignStatus } from '../shared/types';
import { BaseRepository } from './BaseRepository';

interface CampaignRow extends RowDataPacket {
  id: number;
  user_id: number;
  name: string;
  description: string;
  system_version: string;
  status: CampaignStatus;
  next_session_at: Date | string | null;
  player_count: number | string;
  created_at: Date | string;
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
      systemVersion: row.system_version,
      status: row.status,
      nextSessionAt: this.toNullableIsoString(row.next_session_at),
      playerCount: this.toNumber(row.player_count, 0),
      createdAt: this.toIsoString(row.created_at),
    };
  }

  public async findAllByUserId(userId: number): Promise<CampaignDTO[]> {
    const rows = await this.db.query<CampaignRow>(
      `SELECT
         c.id,
         c.user_id,
         c.name,
         c.description,
         c.system_version,
         c.status,
         c.next_session_at,
         c.created_at,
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
         c.system_version,
         c.status,
         c.next_session_at,
         c.created_at
       ORDER BY c.created_at DESC, c.id DESC`,
      [userId]
    );

    return rows.map((row) => this.mapRow(row));
  }

  public async findById(id: number): Promise<CampaignDTO | null> {
    const rows = await this.db.query<CampaignRow>(
      `SELECT
         c.id,
         c.user_id,
         c.name,
         c.description,
         c.system_version,
         c.status,
         c.next_session_at,
         c.created_at,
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
         c.system_version,
         c.status,
         c.next_session_at,
         c.created_at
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
      `INSERT INTO campaigns (user_id, name, description, system_version, status, next_session_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        userId,
        input.name.trim(),
        input.description ?? '',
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
           system_version = ?,
           status = ?,
           next_session_at = ?
       WHERE id = ?`,
      [
        input.name.trim(),
        input.description ?? '',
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
