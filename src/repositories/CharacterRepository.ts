import { RowDataPacket } from 'mysql2/promise';
import { DndRulesHelper } from '../shared/DndRulesHelper';
import {
  AbilityKey,
  CharacterAttackEntry,
  CharacterClassEntry,
  CharacterCoins,
  CharacterCustomTabEntry,
  CharacterDTO,
  CharacterDamageResistanceEntry,
  CharacterGlobalDamageModEntry,
  CharacterInput,
  CharacterQuestEntry,
  CharacterRelationshipEntry,
  CharacterResourceEntry,
  CharacterSaveEntry,
  CharacterSkillEntry,
  CharacterSpellEntry,
  CharacterSpellSlotEntry,
  CharacterTitleEntry,
  CharacterType,
  CharacterVisibility,
  InventoryItemDTO,
  InventoryItemInput,
  RollMode,
  RollVisibility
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
  character_type?: CharacterType;
  race_species?: string | null;
  subrace?: string | null;
  creature_type?: string | null;
  classes_json?: string | null;
  background_ascendant?: string | null;
  alignment?: string | null;
  inspiration?: number | boolean;
  hp_temp?: number;
  hit_dice_total?: number;
  hit_dice_current?: number;
  hit_die_type?: string | null;
  death_saves_success?: number;
  death_saves_fail?: number;
  damage_resistances_json?: string | null;
  initiative_bonus?: number;
  speed?: string | null;
  passive_perception?: number | null;
  roll_visibility?: RollVisibility;
  roll_mode?: RollMode;
  attributes_json?: string | null;
  saving_throws_json?: string | null;
  skills_json?: string | null;
  proficiencies_languages_json?: string | null;
  attacks_spells_json?: string | null;
  global_damage_modifiers_json?: string | null;
  features_resources_json?: string | null;
  personality_traits?: string | null;
  ideals?: string | null;
  bonds?: string | null;
  flaws?: string | null;
  quests_tasks_json?: string | null;
  custom_tabs_json?: string | null;
  lore?: string | null;
  titles_json?: string | null;
  gallery?: string | null;
  relationships?: string | null;
  visibility?: CharacterVisibility;
  coins_json?: string | null;
  carry_multiplier?: number | string;
  spells_json?: string | null;
  spell_slots_json?: string | null;
  spellcasting_ability?: string | null;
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
  equipped?: number | boolean;
  armor_ac?: number | null;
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
  private parseJsonArray<T>(raw: string | null | undefined, fallback: T[]): T[] {
    if (!raw || typeof raw !== 'string') {
      return fallback;
    }
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as T[]) : fallback;
    } catch {
      return fallback;
    }
  }

  private parseJsonRecord(raw: string | null | undefined): Record<string, number> {
    if (!raw || typeof raw !== 'string') {
      return {};
    }
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return {};
      }
      const out: Record<string, number> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          out[k] = v;
        }
      }
      return out;
    } catch {
      return {};
    }
  }

  private mapCharacterRow(row: CharacterRow): CharacterDTO {
    const level = this.toNumber(row.level, 1);
    const hitDiceTotal = this.toNumber(row.hit_dice_total, level);
    const wisdom = this.toNumber(row.wisdom, 10);
    const savingThrows = this.parseJsonArray<CharacterSaveEntry>(
      row.saving_throws_json,
      DndRulesHelper.createDefaultSavingThrows()
    );
    const skills = this.parseJsonArray<CharacterSkillEntry>(
      row.skills_json,
      DndRulesHelper.createDefaultSkills()
    );
    const perceptionEntry = skills.find((s) => s.id === 'perception');
    const computedPassive = DndRulesHelper.getPassivePerception(
      wisdom,
      level,
      perceptionEntry?.proficiency ?? 'none',
      perceptionEntry?.bonus ?? 0
    );
    const classes = this.parseJsonArray<CharacterClassEntry>(row.classes_json, [
      { name: row.character_class, level }
    ]);

    return {
      id: this.toNumber(row.id),
      campaignId: this.toNumber(row.campaign_id),
      playerId: this.toNumber(row.player_id),
      playerName: row.player_name,
      campaignName: row.campaign_name,
      name: row.name,
      race: row.race,
      characterClass: row.character_class,
      level,
      hpCurrent: this.toNumber(row.hp_current, 10),
      hpMax: this.toNumber(row.hp_max, 10),
      armorClass: this.toNumber(row.armor_class, 10),
      strength: this.toNumber(row.strength, 10),
      dexterity: this.toNumber(row.dexterity, 10),
      constitution: this.toNumber(row.constitution, 10),
      intelligence: this.toNumber(row.intelligence, 10),
      wisdom,
      charisma: this.toNumber(row.charisma, 10),
      xp: this.toNumber(row.xp, 0),
      notes: row.notes,
      characterType: row.character_type === 'npc' ? 'npc' : 'pc',
      raceSpecies: row.race_species ?? row.race,
      subrace: row.subrace ?? '',
      creatureType: row.creature_type ?? 'Humanoide',
      classes,
      backgroundAscendant: row.background_ascendant ?? '',
      alignment: row.alignment ?? '',
      inspiration: Boolean(row.inspiration),
      hpTemp: Math.max(0, this.toNumber(row.hp_temp, 0)),
      hitDiceTotal: Math.max(1, hitDiceTotal),
      hitDiceCurrent: Math.max(0, Math.min(Math.max(1, hitDiceTotal), this.toNumber(row.hit_dice_current, hitDiceTotal))),
      hitDieType: row.hit_die_type || 'd8',
      deathSavesSuccess: Math.max(0, Math.min(3, this.toNumber(row.death_saves_success, 0))),
      deathSavesFail: Math.max(0, Math.min(3, this.toNumber(row.death_saves_fail, 0))),
      damageResistances: this.parseJsonArray<CharacterDamageResistanceEntry>(row.damage_resistances_json, []),
      initiativeBonus: this.toNumber(row.initiative_bonus, 0),
      speed: row.speed || '9 m (30 ft)',
      passivePerception:
        row.passive_perception !== null && row.passive_perception !== undefined
          ? this.toNumber(row.passive_perception, computedPassive)
          : computedPassive,
      rollVisibility: row.roll_visibility === 'gm' ? 'gm' : 'public',
      rollMode:
        row.roll_mode === 'advantage' || row.roll_mode === 'disadvantage'
          ? row.roll_mode
          : 'normal',
      attributes: this.parseJsonRecord(row.attributes_json),
      savingThrows,
      skills,
      proficienciesLanguages: this.parseJsonArray<string>(row.proficiencies_languages_json, []),
      attacksSpells: this.parseJsonArray<CharacterAttackEntry>(row.attacks_spells_json, []),
      globalDamageModifiers: this.parseJsonArray<CharacterGlobalDamageModEntry>(
        row.global_damage_modifiers_json,
        []
      ),
      featuresResources: this.parseJsonArray<CharacterResourceEntry>(row.features_resources_json, []),
      personalityTraits: row.personality_traits ?? '',
      ideals: row.ideals ?? '',
      bonds: row.bonds ?? '',
      flaws: row.flaws ?? '',
      questsTasks: this.parseJsonArray<CharacterQuestEntry>(row.quests_tasks_json, []),
      customTabs: this.parseJsonArray<CharacterCustomTabEntry>(row.custom_tabs_json, []),
      lore: row.lore ?? '',
      titles: this.parseJsonArray<CharacterTitleEntry>(row.titles_json, []),
      gallery: this.parseJsonArray<string>(row.gallery, []),
      relationships: this.parseJsonArray<CharacterRelationshipEntry>(row.relationships, []),
      visibility: row.visibility === 'private_gm' ? 'private_gm' : 'shared_players',
      coins: this.parseCoins(row.coins_json),
      carryMultiplier: Math.max(0.5, this.toNumber(row.carry_multiplier, 1)),
      spells: this.parseJsonArray<CharacterSpellEntry>(row.spells_json, []),
      spellSlots: this.parseJsonArray<CharacterSpellSlotEntry>(row.spell_slots_json, []),
      spellcastingAbility: (row.spellcasting_ability || '') as AbilityKey | '',
      createdAt: this.toIsoString(row.created_at),
    };
  }

  private parseCoins(raw: string | null | undefined): CharacterCoins {
    const empty: CharacterCoins = { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 };
    if (!raw || typeof raw !== 'string') {
      return empty;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<CharacterCoins>;
      return {
        pp: Math.max(0, Math.floor(Number(parsed.pp) || 0)),
        gp: Math.max(0, Math.floor(Number(parsed.gp) || 0)),
        ep: Math.max(0, Math.floor(Number(parsed.ep) || 0)),
        sp: Math.max(0, Math.floor(Number(parsed.sp) || 0)),
        cp: Math.max(0, Math.floor(Number(parsed.cp) || 0)),
      };
    } catch {
      return empty;
    }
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
      equipped: Boolean(row.equipped),
      armorAc: row.armor_ac === null || row.armor_ac === undefined ? null : this.toNumber(row.armor_ac, 0),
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
      `SELECT id, character_id, name, quantity, weight, category, description, equipped, armor_ac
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

  private buildExtendedPersistenceValues(input: CharacterInput): Array<string | number | boolean | null> {
    const raceSpecies = (input.raceSpecies ?? input.race).trim();
    const classes =
      input.classes && input.classes.length > 0
        ? input.classes
        : [{ name: input.characterClass.trim(), level: input.level }];
    const hitDiceTotal = Math.max(1, Math.floor(input.hitDiceTotal ?? input.level));
    const hitDiceCurrent = Math.max(
      0,
      Math.min(hitDiceTotal, Math.floor(input.hitDiceCurrent ?? hitDiceTotal))
    );
    const savingThrows =
      input.savingThrows && input.savingThrows.length > 0
        ? input.savingThrows
        : DndRulesHelper.createDefaultSavingThrows();
    const skills =
      input.skills && input.skills.length > 0
        ? input.skills
        : DndRulesHelper.createDefaultSkills();

    return [
      input.characterType ?? 'pc',
      raceSpecies,
      input.subrace?.trim() ?? '',
      input.creatureType?.trim() || 'Humanoide',
      JSON.stringify(classes),
      input.backgroundAscendant?.trim() ?? '',
      input.alignment?.trim() ?? '',
      input.inspiration ? 1 : 0,
      Math.max(0, Math.floor(input.hpTemp ?? 0)),
      hitDiceTotal,
      hitDiceCurrent,
      input.hitDieType?.trim() || 'd8',
      Math.max(0, Math.min(3, Math.floor(input.deathSavesSuccess ?? 0))),
      Math.max(0, Math.min(3, Math.floor(input.deathSavesFail ?? 0))),
      JSON.stringify(input.damageResistances ?? []),
      Math.trunc(input.initiativeBonus ?? 0),
      input.speed?.trim() || '9 m (30 ft)',
      input.passivePerception ?? null,
      input.rollVisibility ?? 'public',
      input.rollMode ?? 'normal',
      JSON.stringify(input.attributes ?? {}),
      JSON.stringify(savingThrows),
      JSON.stringify(skills),
      JSON.stringify(input.proficienciesLanguages ?? []),
      JSON.stringify(input.attacksSpells ?? []),
      JSON.stringify(input.globalDamageModifiers ?? []),
      JSON.stringify(input.featuresResources ?? []),
      input.personalityTraits ?? '',
      input.ideals ?? '',
      input.bonds ?? '',
      input.flaws ?? '',
      JSON.stringify(input.questsTasks ?? []),
      JSON.stringify(input.customTabs ?? []),
      input.lore ?? '',
      JSON.stringify(input.titles ?? []),
      JSON.stringify(input.gallery ?? []),
      JSON.stringify(input.relationships ?? []),
      input.visibility ?? 'shared_players',
      JSON.stringify(input.coins ?? { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 }),
      Number.isFinite(input.carryMultiplier) && (input.carryMultiplier ?? 0) > 0
        ? input.carryMultiplier ?? 1
        : 1,
      JSON.stringify(input.spells ?? []),
      JSON.stringify(input.spellSlots ?? []),
      input.spellcastingAbility || null,
    ];
  }

  public async create(input: CharacterInput): Promise<CharacterDTO> {
    const result = await this.db.execute(
      `INSERT INTO characters (
         campaign_id, player_id, name, race, character_class, level,
         hp_current, hp_max, armor_class,
         strength, dexterity, constitution, intelligence, wisdom, charisma,
         xp, notes,
         character_type, race_species, subrace, creature_type, classes_json,
         background_ascendant, alignment, inspiration, hp_temp,
         hit_dice_total, hit_dice_current, hit_die_type,
         death_saves_success, death_saves_fail, damage_resistances_json,
         initiative_bonus, speed, passive_perception,
         roll_visibility, roll_mode, attributes_json, saving_throws_json,
         skills_json, proficiencies_languages_json, attacks_spells_json,
         global_damage_modifiers_json, features_resources_json,
         personality_traits, ideals, bonds, flaws,
         quests_tasks_json, custom_tabs_json, lore, titles_json,
         gallery, relationships, visibility,
         coins_json, carry_multiplier, spells_json, spell_slots_json, spellcasting_ability
       ) VALUES (
         ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
         ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
         ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
         ?, ?, ?, ?, ?
       )`,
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
        ...this.buildExtendedPersistenceValues(input),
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
           notes = ?,
           character_type = ?,
           race_species = ?,
           subrace = ?,
           creature_type = ?,
           classes_json = ?,
           background_ascendant = ?,
           alignment = ?,
           inspiration = ?,
           hp_temp = ?,
           hit_dice_total = ?,
           hit_dice_current = ?,
           hit_die_type = ?,
           death_saves_success = ?,
           death_saves_fail = ?,
           damage_resistances_json = ?,
           initiative_bonus = ?,
           speed = ?,
           passive_perception = ?,
           roll_visibility = ?,
           roll_mode = ?,
           attributes_json = ?,
           saving_throws_json = ?,
           skills_json = ?,
           proficiencies_languages_json = ?,
           attacks_spells_json = ?,
           global_damage_modifiers_json = ?,
           features_resources_json = ?,
           personality_traits = ?,
           ideals = ?,
           bonds = ?,
           flaws = ?,
           quests_tasks_json = ?,
           custom_tabs_json = ?,
           lore = ?,
           titles_json = ?,
           gallery = ?,
           relationships = ?,
           visibility = ?,
           coins_json = ?,
           carry_multiplier = ?,
           spells_json = ?,
           spell_slots_json = ?,
           spellcasting_ability = ?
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
        ...this.buildExtendedPersistenceValues(input),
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
      `INSERT INTO character_items (character_id, name, quantity, weight, category, description, equipped, armor_ac)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.characterId,
        input.name.trim(),
        input.quantity,
        input.weight,
        input.category.trim() || 'Equipamento',
        input.description ?? '',
        input.equipped ? 1 : 0,
        input.armorAc ?? null,
      ]
    );

    const rows = await this.db.query<CharacterItemRow>(
      `SELECT id, character_id, name, quantity, weight, category, description, equipped, armor_ac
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

  public async updateItem(itemId: number, input: InventoryItemInput): Promise<InventoryItemDTO | null> {
    const result = await this.db.execute(
      `UPDATE character_items
       SET name = ?,
           quantity = ?,
           weight = ?,
           category = ?,
           description = ?,
           equipped = ?,
           armor_ac = ?
       WHERE id = ?`,
      [
        input.name.trim(),
        input.quantity,
        input.weight,
        input.category.trim() || 'Equipamento',
        input.description ?? '',
        input.equipped ? 1 : 0,
        input.armorAc ?? null,
        itemId,
      ]
    );

    if (result.affectedRows === 0) {
      return null;
    }

    const rows = await this.db.query<CharacterItemRow>(
      `SELECT id, character_id, name, quantity, weight, category, description, equipped, armor_ac
       FROM character_items
       WHERE id = ?
       LIMIT 1`,
      [itemId]
    );
    return rows.length > 0 ? this.mapItemRow(rows[0]) : null;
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
