import { RowDataPacket } from 'mysql2/promise';
import {
  AudioChannel,
  AudioSourceType,
  CampaignAudioTrackDTO,
  CampaignAudioTrackInput
} from '../shared/types';
import { BaseRepository } from './BaseRepository';

interface CampaignAudioTrackRow extends RowDataPacket {
  id: number;
  campaign_id: number;
  title: string;
  channel: AudioChannel;
  source_type: AudioSourceType;
  source_url: string;
  default_volume: number | string;
  author_name: string | null;
  license: string | null;
  created_at: Date | string;
}

/**
 * Repositório para persistência das trilhas musicais, ambientes e SFX do Soundboard da campanha.
 */
export class CampaignAudioRepository extends BaseRepository {
  private mapRow(row: CampaignAudioTrackRow): CampaignAudioTrackDTO {
    return {
      id: this.toNumber(row.id),
      campaignId: this.toNumber(row.campaign_id),
      title: row.title,
      channel: this.normalizeChannel(row.channel),
      sourceType: row.source_type === 'freesound' ? 'freesound' : 'local',
      sourceUrl: row.source_url,
      defaultVolume: this.toNumber(row.default_volume, 0.7),
      authorName: row.author_name ?? null,
      license: row.license ?? null,
      createdAt: this.toIsoString(row.created_at)
    };
  }

  private normalizeChannel(channel: string): AudioChannel {
    if (channel === 'ambience' || channel === 'sfx') {
      return channel;
    }
    return 'bgm';
  }

  public async findByCampaignId(campaignId: number): Promise<CampaignAudioTrackDTO[]> {
    const rows = await this.db.query<CampaignAudioTrackRow>(
      `SELECT
         id,
         campaign_id,
         title,
         channel,
         source_type,
         source_url,
         default_volume,
         author_name,
         license,
         created_at
       FROM campaign_audio_tracks
       WHERE campaign_id = ?
       ORDER BY FIELD(channel, 'bgm', 'ambience', 'sfx'), title ASC, id DESC`,
      [campaignId]
    );

    return rows.map((row) => this.mapRow(row));
  }

  public async findById(id: number): Promise<CampaignAudioTrackDTO | null> {
    const rows = await this.db.query<CampaignAudioTrackRow>(
      `SELECT
         id,
         campaign_id,
         title,
         channel,
         source_type,
         source_url,
         default_volume,
         author_name,
         license,
         created_at
       FROM campaign_audio_tracks
       WHERE id = ?
       LIMIT 1`,
      [id]
    );

    if (rows.length === 0) {
      return null;
    }
    return this.mapRow(rows[0]);
  }

  public async create(input: CampaignAudioTrackInput): Promise<CampaignAudioTrackDTO> {
    const defaultVolume =
      typeof input.defaultVolume === 'number' && Number.isFinite(input.defaultVolume)
        ? Number(input.defaultVolume.toFixed(2))
        : 0.7;

    const result = await this.db.execute(
      `INSERT INTO campaign_audio_tracks (
         campaign_id,
         title,
         channel,
         source_type,
         source_url,
         default_volume,
         author_name,
         license
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.campaignId,
        input.title,
        input.channel,
        input.sourceType,
        input.sourceUrl,
        defaultVolume,
        input.authorName ?? null,
        input.license ?? null
      ]
    );

    const created = await this.findById(result.insertId);
    if (!created) {
      throw new Error('Falha ao recuperar faixa de áudio recém-criada.');
    }
    return created;
  }

  public async delete(id: number): Promise<boolean> {
    const result = await this.db.execute(
      `DELETE FROM campaign_audio_tracks WHERE id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  }
}
