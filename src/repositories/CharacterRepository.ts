import { RowDataPacket } from 'mysql2/promise';
import {
  CharacterDTO,
  CharacterInput,
  InventoryItemDTO,
  InventoryItemInput,
} from '../shared/types';
import { BaseRepository } from './BaseRepository';

interface CharacterRow extends RowDataPacket {
  id: number;
  campaign_id: number;
  player_id: number;
  player_name: string;
  campaign_name: string;
  name: string;
  race: string;
  character_class: string;
  level: number;
  hp_current: number;
  hp_max: number;
  armor_class: number;
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
  xp: number;
  notes: string;
  created_at: Date | string;
}

interface CharacterItemRow extends RowDataPacket {
  id: number;
  character_id: number;
  name: string;
  quantity: number;
  weight: number | string;
  category: string;
  description: string;
}

export interface InventoryItemContext {
  id: number;
  characterId: number;
  campaignId: number;
  playerId: number;
}

interface InventoryItemContextRow extends RowDataPacket {
  id: number;
  character_id: number;
  campaign_id: number;
  player_id: number;
}

/**
 * Repository for managing D&D player characters and their inventory items.
 */
export class CharacterRepository extends BaseRepository {
  private mapCharacterRow(row: CharacterRow): CharacterDTO {
    return {
      id: this.toNumber(row.id),
      campaignId: this.toNumber(row.campaign_id),
      playerId: this.toNumber(row.player_id),
      playerName: row.player_name,
      campaignName: row.campaign_name,
      name: row.name,
      race: row.race,
      characterClass: row.character_class,
      level: this.toNumber(row.level, 1),
      hpCurrent: this.toNumber(row.hp_current, 10),
      hpMax: this.toNumber(row.hp_max, 10),
      armorClass: this.toNumber(row.armor_class, 10),
      strength: this.toNumber(row.strength, 10),
      dexterity: this.toNumber(row.dexterity, 10),
      constitution: this.toNumber(row.constitution, 10),
      intelligence: this.toNumber(row.intelligence, 10),
      wisdom: this.toNumber(row.wisdom, 10),
      charisma: this.toNumber(row.charisma, 10),
      xp: this.toNumber(row.xp, 0),
      notes: row.notes,
      createdAt: this.toIsoString(row.created_at),
    };
  }

  private mapItemRow(row: CharacterItemRow): InventoryItemDTO {
    return {
      id: this.toNumber(row.id),
      characterId: this.toNumber(row.character_id),
      name: row.name,
      quantity: this.toNumber(row.quantity, 1),
      weight: this.toNumber(row.weight, 0),
      category: row.category,
      description: row.description,
    };
  }

  public async findByCampaign(campaignId: number): Promise<CharacterDTO[]> {
    const rows = await this.db.query<CharacterRow>(
      `SELECT
         ch.*,
         p.name AS player_name,
         c.name AS campaign_name
       FROM characters ch
       INNER JOIN players p ON p.id = ch.player_id
       INNER JOIN campaigns c ON c.id = ch.campaign_id
       WHERE ch.campaign_id = ?
       ORDER BY ch.name ASC, ch.id ASC`,
      [campaignId]
    );

    return rows.map((row) => this.mapCharacterRow(row));
  }

  public async findByIdWithItems(id: number): Promise<CharacterDTO | null> {
    const rows = await this.db.query<CharacterRow>(
      `SELECT
         ch.*,
         p.name AS player_name,
         c.name AS campaign_name
       FROM characters ch
       INNER JOIN players p ON p.id = ch.player_id
       INNER JOIN campaigns c ON c.id = ch.campaign_id
       WHERE ch.id = ?
       LIMIT 1`,
      [id]
    );

    if (rows.length === 0) {
      return null;
    }

    const itemRows = await this.db.query<CharacterItemRow>(
      `SELECT id, character_id, name, quantity, weight, category, description
       FROM character_items
       WHERE character_id = ?
       ORDER BY id ASC`,
      [id]
    );

    return {
      ...this.mapCharacterRow(rows[0]),
      items: itemRows.map((item) => this.mapItemRow(item)),
    };
  }

  public async create(input: CharacterInput): Promise<CharacterDTO> {
    const result = await this.db.execute(
      `INSERT INTO characters (
         campaign_id, player_id, name, race, character_class, level,
         hp_current, hp_max, armor_class,
         strength, dexterity, constitution, intelligence, wisdom, charisma,
         xp, notes
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.campaignId,
        input.playerId,
        input.name.trim(),
        input.race.trim(),
        input.characterClass.trim(),
        input.level,
        input.hpCurrent,
        input.hpMax,
        input.armorClass,
        input.strength,
        input.dexterity,
        input.constitution,
        input.intelligence,
        input.wisdom,
        input.charisma,
        input.xp,
        input.notes ?? '',
      ]
    );

    const created = await this.findByIdWithItems(result.insertId);
    if (!created) {
      throw new Error('Falha ao recuperar personagem recém-criado.');
    }
    return created;
  }

  public async update(id: number, input: CharacterInput): Promise<CharacterDTO | null> {
    const result = await this.db.execute(
      `UPDATE characters
       SET campaign_id = ?,
           player_id = ?,
           name = ?,
           race = ?,
           character_class = ?,
           level = ?,
           hp_current = ?,
           hp_max = ?,
           armor_class = ?,
           strength = ?,
           dexterity = ?,
           constitution = ?,
           intelligence = ?,
           wisdom = ?,
           charisma = ?,
           xp = ?,
           notes = ?
       WHERE id = ?`,
      [
        input.campaignId,
        input.playerId,
        input.name.trim(),
        input.race.trim(),
        input.characterClass.trim(),
        input.level,
        input.hpCurrent,
        input.hpMax,
        input.armorClass,
        input.strength,
        input.dexterity,
        input.constitution,
        input.intelligence,
        input.wisdom,
        input.charisma,
        input.xp,
        input.notes ?? '',
        id,
      ]
    );

    if (result.affectedRows === 0) {
      return null;
    }
    return this.findByIdWithItems(id);
  }

  public async delete(id: number): Promise<boolean> {
    const result = await this.db.execute(
      `DELETE FROM characters WHERE id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  }

  public async addXpToCampaignCharacters(campaignId: number, xpAmount: number): Promise<number> {
    if (xpAmount <= 0) {
      return 0;
    }

    const result = await this.db.execute(
      `UPDATE characters
       SET xp = xp + ?
       WHERE campaign_id = ?`,
      [xpAmount, campaignId]
    );
    return result.affectedRows;
  }

  public async addItem(input: InventoryItemInput): Promise<InventoryItemDTO> {
    const result = await this.db.execute(
      `INSERT INTO character_items (character_id, name, quantity, weight, category, description)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        input.characterId,
        input.name.trim(),
        input.quantity,
        input.weight,
        input.category.trim() || 'Equipamento',
        input.description ?? '',
      ]
    );

    const rows = await this.db.query<CharacterItemRow>(
      `SELECT id, character_id, name, quantity, weight, category, description
       FROM character_items
       WHERE id = ?
       LIMIT 1`,
      [result.insertId]
    );

    if (rows.length === 0) {
      throw new Error('Falha ao recuperar item de inventário recém-criado.');
    }
    return this.mapItemRow(rows[0]);
  }

  public async findItemContext(itemId: number): Promise<InventoryItemContext | null> {
    const rows = await this.db.query<InventoryItemContextRow>(
      `SELECT
         ci.id,
         ci.character_id,
         ch.campaign_id,
         ch.player_id
       FROM character_items ci
       INNER JOIN characters ch ON ch.id = ci.character_id
       WHERE ci.id = ?
       LIMIT 1`,
      [itemId]
    );

    if (rows.length === 0) {
      return null;
    }

    return {
      id: this.toNumber(rows[0].id),
      characterId: this.toNumber(rows[0].character_id),
      campaignId: this.toNumber(rows[0].campaign_id),
      playerId: this.toNumber(rows[0].player_id),
    };
  }

  public async deleteItem(itemId: number): Promise<boolean> {
    const result = await this.db.execute(
      `DELETE FROM character_items WHERE id = ?`,
      [itemId]
    );
    return result.affectedRows > 0;
  }
}
