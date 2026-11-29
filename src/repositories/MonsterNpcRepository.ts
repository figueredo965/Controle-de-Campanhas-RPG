import { RowDataPacket } from 'mysql2/promise';
import { EntityType, MonsterNpcDTO, MonsterNpcInput } from '../shared/types';
import { BaseRepository } from './BaseRepository';

interface MonsterNpcRow extends RowDataPacket {
  id: number;
  campaign_id: number;
  name: string;
  entity_type: EntityType;
  size: string;
  creature_type: string;
  alignment: string;
  armor_class: number;
  hit_points: number;
  hit_dice: string;
  speed: string;
  challenge_rating: string;
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
  actions_summary: string;
  notes: string;
  created_at: Date | string;
}

/**
 * Repository for managing campaign monsters and NPCs (bestiary and cast).
 */
export class MonsterNpcRepository extends BaseRepository {
  private mapRow(row: MonsterNpcRow): MonsterNpcDTO {
    return {
      id: this.toNumber(row.id),
      campaignId: this.toNumber(row.campaign_id),
      name: row.name,
      entityType: row.entity_type,
      size: row.size,
      creatureType: row.creature_type,
      alignment: row.alignment,
      armorClass: this.toNumber(row.armor_class, 10),
      hitPoints: this.toNumber(row.hit_points, 10),
      hitDice: row.hit_dice,
      speed: row.speed,
      challengeRating: row.challenge_rating,
      strength: this.toNumber(row.strength, 10),
      dexterity: this.toNumber(row.dexterity, 10),
      constitution: this.toNumber(row.constitution, 10),
      intelligence: this.toNumber(row.intelligence, 10),
      wisdom: this.toNumber(row.wisdom, 10),
      charisma: this.toNumber(row.charisma, 10),
      actionsSummary: row.actions_summary,
      notes: row.notes,
      createdAt: this.toIsoString(row.created_at),
    };
  }

  public async findByCampaign(campaignId: number, entityType?: EntityType): Promise<MonsterNpcDTO[]> {
    if (entityType) {
      const rows = await this.db.query<MonsterNpcRow>(
        `SELECT *
         FROM monsters_npcs
         WHERE campaign_id = ? AND entity_type = ?
         ORDER BY name ASC, id ASC`,
        [campaignId, entityType]
      );
      return rows.map((row) => this.mapRow(row));
    }

    const rows = await this.db.query<MonsterNpcRow>(
      `SELECT *
       FROM monsters_npcs
       WHERE campaign_id = ?
       ORDER BY entity_type ASC, name ASC, id ASC`,
      [campaignId]
    );
    return rows.map((row) => this.mapRow(row));
  }

  public async findById(id: number): Promise<MonsterNpcDTO | null> {
    const rows = await this.db.query<MonsterNpcRow>(
      `SELECT *
       FROM monsters_npcs
       WHERE id = ?
       LIMIT 1`,
      [id]
    );

    if (rows.length === 0) {
      return null;
    }
    return this.mapRow(rows[0]);
  }

  public async create(input: MonsterNpcInput): Promise<MonsterNpcDTO> {
    const result = await this.db.execute(
      `INSERT INTO monsters_npcs (
         campaign_id, name, entity_type, size, creature_type, alignment,
         armor_class, hit_points, hit_dice, speed, challenge_rating,
         strength, dexterity, constitution, intelligence, wisdom, charisma,
         actions_summary, notes
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.campaignId,
        input.name.trim(),
        input.entityType,
        input.size.trim() || 'Medium',
        input.creatureType.trim() || 'Humanoid',
        input.alignment.trim() || 'Neutral',
        input.armorClass,
        input.hitPoints,
        input.hitDice.trim() || '2d8',
        input.speed.trim() || '30 ft.',
        input.challengeRating.trim() || '1',
        input.strength,
        input.dexterity,
        input.constitution,
        input.intelligence,
        input.wisdom,
        input.charisma,
        input.actionsSummary ?? '',
        input.notes ?? '',
      ]
    );

    const created = await this.findById(result.insertId);
    if (!created) {
      throw new Error('Falha ao recuperar monstro/NPC recém-criado.');
    }
    return created;
  }

  public async update(id: number, input: MonsterNpcInput): Promise<MonsterNpcDTO | null> {
    const result = await this.db.execute(
      `UPDATE monsters_npcs
       SET campaign_id = ?,
           name = ?,
           entity_type = ?,
           size = ?,
           creature_type = ?,
           alignment = ?,
           armor_class = ?,
           hit_points = ?,
           hit_dice = ?,
           speed = ?,
           challenge_rating = ?,
           strength = ?,
           dexterity = ?,
           constitution = ?,
           intelligence = ?,
           wisdom = ?,
           charisma = ?,
           actions_summary = ?,
           notes = ?
       WHERE id = ?`,
      [
        input.campaignId,
        input.name.trim(),
        input.entityType,
        input.size.trim() || 'Medium',
        input.creatureType.trim() || 'Humanoid',
        input.alignment.trim() || 'Neutral',
        input.armorClass,
        input.hitPoints,
        input.hitDice.trim() || '2d8',
        input.speed.trim() || '30 ft.',
        input.challengeRating.trim() || '1',
        input.strength,
        input.dexterity,
        input.constitution,
        input.intelligence,
        input.wisdom,
        input.charisma,
        input.actionsSummary ?? '',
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
      `DELETE FROM monsters_npcs WHERE id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  }
}
