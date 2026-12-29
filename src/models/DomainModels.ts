import { DndRulesHelper, DamageApplicationResult } from '../shared/DndRulesHelper';
import {
  AbilityKey,
  AudioChannel,
  AudioSourceType,
  CampaignAudioTrackDTO,
  CampaignDTO,
  CampaignStatus,
  CharacterAttackEntry,
  CharacterClassEntry,
  CharacterCoins,
  CharacterCustomTabEntry,
  CharacterDTO,
  CharacterDamageResistanceEntry,
  CharacterGlobalDamageModEntry,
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
  EntityType,
  InventoryItemDTO,
  MonsterNpcDTO,
  PlayerDTO,
  RollMode,
  RollVisibility,
  SessionDTO,
  SessionStatus,
  SystemAttributeDef,
  SystemFormulaDef,
  SystemResourceDef,
  SystemSavingThrowDef,
  SystemSchemaDTO,
  SystemSchemaSource,
  SystemSkillDef,
  UserDTO,
  UserRole,
  VttGridType,
  VttSceneDTO,
  VttTokenDTO,
  VttTokenType
} from '../shared/types';

export type AbilityAttribute =
  | 'strength'
  | 'dexterity'
  | 'constitution'
  | 'intelligence'
  | 'wisdom'
  | 'charisma';

export interface AbilityScoreSet {
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
}

/**
 * Classe base abstrata para entidades que possuem os 6 atributos clássicos de D&D 5e.
 */
export abstract class CreatureStatsModel {
  private readonly _strength: number;
  private readonly _dexterity: number;
  private readonly _constitution: number;
  private readonly _intelligence: number;
  private readonly _wisdom: number;
  private readonly _charisma: number;

  protected constructor(scores: AbilityScoreSet) {
    this._strength = scores.strength;
    this._dexterity = scores.dexterity;
    this._constitution = scores.constitution;
    this._intelligence = scores.intelligence;
    this._wisdom = scores.wisdom;
    this._charisma = scores.charisma;
  }

  public get strength(): number {
    return this._strength;
  }

  public get dexterity(): number {
    return this._dexterity;
  }

  public get constitution(): number {
    return this._constitution;
  }

  public get intelligence(): number {
    return this._intelligence;
  }

  public get wisdom(): number {
    return this._wisdom;
  }

  public get charisma(): number {
    return this._charisma;
  }

  protected getAbilityScore(attr: AbilityAttribute): number {
    switch (attr) {
      case 'strength':
        return this._strength;
      case 'dexterity':
        return this._dexterity;
      case 'constitution':
        return this._constitution;
      case 'intelligence':
        return this._intelligence;
      case 'wisdom':
        return this._wisdom;
      case 'charisma':
        return this._charisma;
    }
  }

  public getModifier(attr: AbilityAttribute): number {
    return DndRulesHelper.getAbilityModifier(this.getAbilityScore(attr));
  }
}

/**
 * Modelo de domínio para Usuário autenticado (sem exposição de hash de senha).
 */
export class UserModel {
  private readonly _id: number;
  private readonly _username: string;
  private readonly _email: string;
  private readonly _role: UserRole;
  private readonly _createdAt: string;

  public constructor(data: UserDTO) {
    this._id = data.id;
    this._username = data.username;
    this._email = data.email;
    this._role = data.role;
    this._createdAt = data.createdAt;
  }

  public get id(): number {
    return this._id;
  }

  public get username(): string {
    return this._username;
  }

  public get email(): string {
    return this._email;
  }

  public get role(): UserRole {
    return this._role;
  }

  public get createdAt(): string {
    return this._createdAt;
  }

  public isDungeonMaster(): boolean {
    return this._role === 'DM';
  }

  public toDTO(): UserDTO {
    return {
      id: this._id,
      username: this._username,
      email: this._email,
      role: this._role,
      createdAt: this._createdAt
    };
  }
}

/**
 * Modelo de domínio para Campanha de D&D.
 */
export class CampaignModel {
  private readonly _id: number;
  private readonly _userId: number;
  private readonly _name: string;
  private readonly _description: string;
  private readonly _systemId: string | null;
  private readonly _systemVersion: string;
  private readonly _status: CampaignStatus;
  private readonly _nextSessionAt: string | null;
  private readonly _playerCount?: number;
  private readonly _createdAt: string;
  private readonly _updatedAt?: string;

  public constructor(data: CampaignDTO) {
    this._id = data.id;
    this._userId = data.userId;
    this._name = data.name;
    this._description = data.description;
    this._systemId = data.systemId ?? null;
    this._systemVersion = data.systemVersion;
    this._status = data.status;
    this._nextSessionAt = data.nextSessionAt;
    this._playerCount = data.playerCount;
    this._createdAt = data.createdAt;
    this._updatedAt = data.updatedAt;
  }

  public get id(): number {
    return this._id;
  }

  public get userId(): number {
    return this._userId;
  }

  public get name(): string {
    return this._name;
  }

  public get description(): string {
    return this._description;
  }

  public get systemId(): string | null {
    return this._systemId;
  }

  public get systemVersion(): string {
    return this._systemVersion;
  }

  public get status(): CampaignStatus {
    return this._status;
  }

  public get nextSessionAt(): string | null {
    return this._nextSessionAt;
  }

  public get playerCount(): number | undefined {
    return this._playerCount;
  }

  public get createdAt(): string {
    return this._createdAt;
  }

  /**
   * Indica se a campanha possui próxima sessão agendada no futuro e não está concluída.
   */
  public isUpcoming(referenceDate: Date = new Date()): boolean {
    if (!this._nextSessionAt || this._status === 'CONCLUIDA') {
      return false;
    }
    const timestamp = Date.parse(this._nextSessionAt);
    if (Number.isNaN(timestamp)) {
      return false;
    }
    return timestamp > referenceDate.getTime();
  }

  public toDTO(): CampaignDTO {
    const dto: CampaignDTO = {
      id: this._id,
      userId: this._userId,
      name: this._name,
      description: this._description,
      systemId: this._systemId,
      systemVersion: this._systemVersion,
      status: this._status,
      nextSessionAt: this._nextSessionAt,
      createdAt: this._createdAt
    };

    if (this._playerCount !== undefined) {
      dto.playerCount = this._playerCount;
    }
    if (this._updatedAt !== undefined) {
      dto.updatedAt = this._updatedAt;
    }

    return dto;
  }
}

/**
 * Modelo de domínio para Jogador da mesa.
 */
export class PlayerModel {
  private readonly _id: number;
  private readonly _userId: number | null;
  private readonly _name: string;
  private readonly _whatsappPhone: string;
  private readonly _callmebotApiKey: string | null;
  private readonly _email: string;
  private readonly _notes: string;
  private readonly _createdAt: string;

  public constructor(data: PlayerDTO) {
    this._id = data.id;
    this._userId = data.userId;
    this._name = data.name;
    this._whatsappPhone = data.whatsappPhone;
    this._callmebotApiKey = data.callmebotApiKey?.trim() || null;
    this._email = data.email;
    this._notes = data.notes;
    this._createdAt = data.createdAt;
  }

  public get id(): number {
    return this._id;
  }

  public get userId(): number | null {
    return this._userId;
  }

  public get name(): string {
    return this._name;
  }

  public get whatsappPhone(): string {
    return this._whatsappPhone;
  }

  public get callmebotApiKey(): string | null {
    return this._callmebotApiKey;
  }

  public get email(): string {
    return this._email;
  }

  public get notes(): string {
    return this._notes;
  }

  public get createdAt(): string {
    return this._createdAt;
  }

  /**
   * Normaliza o telefone para dígitos no formato internacional (adiciona DDI 55 para números BR de 10-11 dígitos).
   */
  public getNormalizedPhone(): string {
    const digitsOnly = this._whatsappPhone.replace(/\D/g, '');
    if (!digitsOnly) {
      return '';
    }

    const withoutIdd = digitsOnly.startsWith('00') ? digitsOnly.slice(2) : digitsOnly;
    const normalized =
      withoutIdd.length >= 11 && withoutIdd.startsWith('0')
        ? withoutIdd.slice(1)
        : withoutIdd;

    if (normalized.length === 10 || normalized.length === 11) {
      return `55${normalized}`;
    }

    return normalized;
  }

  /**
   * Indica se o jogador possui telefone válido (com DDI/DDD) e API Key do CallMeBot configurada.
   */
  public hasCallMeBotReady(): boolean {
    const normalized = this.getNormalizedPhone();
    return /^\d{10,15}$/.test(normalized) && Boolean(this._callmebotApiKey);
  }

  public toDTO(): PlayerDTO {
    return {
      id: this._id,
      userId: this._userId,
      name: this._name,
      whatsappPhone: this._whatsappPhone,
      callmebotApiKey: this._callmebotApiKey,
      email: this._email,
      notes: this._notes,
      createdAt: this._createdAt
    };
  }
}

/**
 * Modelo de domínio para Personagem Jogador (ficha D&D 5e).
 */
export class CharacterModel extends CreatureStatsModel {
  private readonly _id: number;
  private readonly _campaignId: number;
  private readonly _playerId: number;
  private readonly _playerName?: string;
  private readonly _campaignName?: string;
  private readonly _name: string;
  private readonly _race: string;
  private readonly _characterClass: string;
  private readonly _level: number;
  private readonly _hpCurrent: number;
  private readonly _hpMax: number;
  private readonly _armorClass: number;
  private readonly _xp: number;
  private readonly _notes: string;
  private readonly _items?: readonly InventoryItemDTO[];
  private readonly _createdAt: string;
  private readonly _characterType: CharacterType;
  private readonly _raceSpecies: string;
  private readonly _subrace: string;
  private readonly _creatureType: string;
  private readonly _classes: readonly CharacterClassEntry[];
  private readonly _backgroundAscendant: string;
  private readonly _alignment: string;
  private readonly _inspiration: boolean;
  private readonly _hpTemp: number;
  private readonly _hitDiceTotal: number;
  private readonly _hitDiceCurrent: number;
  private readonly _hitDieType: string;
  private readonly _deathSavesSuccess: number;
  private readonly _deathSavesFail: number;
  private readonly _damageResistances: readonly CharacterDamageResistanceEntry[];
  private readonly _initiativeBonus: number;
  private readonly _speed: string;
  private readonly _passivePerceptionOverride: number | null;
  private readonly _rollVisibility: RollVisibility;
  private readonly _rollMode: RollMode;
  private readonly _attributes: Record<string, number>;
  private readonly _savingThrows: readonly CharacterSaveEntry[];
  private readonly _skills: readonly CharacterSkillEntry[];
  private readonly _proficienciesLanguages: readonly string[];
  private readonly _attacksSpells: readonly CharacterAttackEntry[];
  private readonly _globalDamageModifiers: readonly CharacterGlobalDamageModEntry[];
  private readonly _featuresResources: readonly CharacterResourceEntry[];
  private readonly _personalityTraits: string;
  private readonly _ideals: string;
  private readonly _bonds: string;
  private readonly _flaws: string;
  private readonly _questsTasks: readonly CharacterQuestEntry[];
  private readonly _customTabs: readonly CharacterCustomTabEntry[];
  private readonly _lore: string;
  private readonly _titles: readonly CharacterTitleEntry[];
  private readonly _gallery: readonly string[];
  private readonly _relationships: readonly CharacterRelationshipEntry[];
  private readonly _visibility: CharacterVisibility;
  private readonly _coins: CharacterCoins;
  private readonly _carryMultiplier: number;
  private readonly _spells: readonly CharacterSpellEntry[];
  private readonly _spellSlots: readonly CharacterSpellSlotEntry[];
  private readonly _spellcastingAbility: AbilityKey | '';

  public constructor(data: CharacterDTO) {
    super({
      strength: data.strength,
      dexterity: data.dexterity,
      constitution: data.constitution,
      intelligence: data.intelligence,
      wisdom: data.wisdom,
      charisma: data.charisma
    });

    this._id = data.id;
    this._campaignId = data.campaignId;
    this._playerId = data.playerId;
    this._playerName = data.playerName;
    this._campaignName = data.campaignName;
    this._name = data.name;
    this._race = data.race;
    this._characterClass = data.characterClass;
    this._level = data.level;
    this._hpCurrent = data.hpCurrent;
    this._hpMax = data.hpMax;
    this._armorClass = data.armorClass;
    this._xp = data.xp;
    this._notes = data.notes;
    this._items = data.items ? data.items.map((item) => ({ ...item })) : undefined;
    this._createdAt = data.createdAt;
    this._characterType = data.characterType ?? 'pc';
    this._raceSpecies = data.raceSpecies ?? data.race;
    this._subrace = data.subrace ?? '';
    this._creatureType = data.creatureType ?? 'Humanoide';
    this._classes =
      data.classes && data.classes.length > 0
        ? data.classes.map((c) => ({ ...c }))
        : [{ name: data.characterClass, level: data.level }];
    this._backgroundAscendant = data.backgroundAscendant ?? '';
    this._alignment = data.alignment ?? '';
    this._inspiration = Boolean(data.inspiration);
    this._hpTemp = Math.max(0, Math.floor(data.hpTemp ?? 0));
    this._hitDiceTotal = Math.max(1, Math.floor(data.hitDiceTotal ?? data.level));
    this._hitDiceCurrent = Math.max(
      0,
      Math.min(this._hitDiceTotal, Math.floor(data.hitDiceCurrent ?? this._hitDiceTotal))
    );
    this._hitDieType = data.hitDieType || 'd8';
    this._deathSavesSuccess = Math.max(0, Math.min(3, Math.floor(data.deathSavesSuccess ?? 0)));
    this._deathSavesFail = Math.max(0, Math.min(3, Math.floor(data.deathSavesFail ?? 0)));
    this._damageResistances = (data.damageResistances ?? []).map((r) => ({ ...r }));
    this._initiativeBonus = Math.trunc(data.initiativeBonus ?? 0);
    this._speed = data.speed || '9 m (30 ft)';
    this._passivePerceptionOverride =
      typeof data.passivePerception === 'number' && Number.isFinite(data.passivePerception)
        ? Math.trunc(data.passivePerception)
        : null;
    this._rollVisibility = data.rollVisibility ?? 'public';
    this._rollMode = data.rollMode ?? 'normal';
    this._attributes = { ...(data.attributes ?? {}) };
    this._savingThrows =
      data.savingThrows && data.savingThrows.length > 0
        ? data.savingThrows.map((s) => ({ ...s }))
        : DndRulesHelper.createDefaultSavingThrows();
    this._skills =
      data.skills && data.skills.length > 0
        ? data.skills.map((s) => ({ ...s }))
        : DndRulesHelper.createDefaultSkills();
    this._proficienciesLanguages = [...(data.proficienciesLanguages ?? [])];
    this._attacksSpells = (data.attacksSpells ?? []).map((a) => ({ ...a }));
    this._globalDamageModifiers = (data.globalDamageModifiers ?? []).map((m) => ({ ...m }));
    this._featuresResources = (data.featuresResources ?? []).map((r) => ({ ...r }));
    this._personalityTraits = data.personalityTraits ?? '';
    this._ideals = data.ideals ?? '';
    this._bonds = data.bonds ?? '';
    this._flaws = data.flaws ?? '';
    this._questsTasks = (data.questsTasks ?? []).map((q) => ({ ...q }));
    this._customTabs = (data.customTabs ?? []).map((t) => ({ ...t }));
    this._lore = data.lore ?? '';
    this._titles = (data.titles ?? []).map((t) => ({ ...t }));
    this._gallery = [...(data.gallery ?? [])];
    this._relationships = (data.relationships ?? []).map((r) => ({ ...r }));
    this._visibility = data.visibility ?? 'shared_players';
    this._coins = {
      pp: Math.max(0, Math.floor(data.coins?.pp ?? 0)),
      gp: Math.max(0, Math.floor(data.coins?.gp ?? 0)),
      ep: Math.max(0, Math.floor(data.coins?.ep ?? 0)),
      sp: Math.max(0, Math.floor(data.coins?.sp ?? 0)),
      cp: Math.max(0, Math.floor(data.coins?.cp ?? 0))
    };
    this._carryMultiplier =
      typeof data.carryMultiplier === 'number' && data.carryMultiplier > 0
        ? data.carryMultiplier
        : 1;
    this._spells = (data.spells ?? []).map((s) => ({ ...s }));
    this._spellSlots = (data.spellSlots ?? []).map((s) => ({ ...s }));
    this._spellcastingAbility = data.spellcastingAbility ?? '';
  }

  public get id(): number {
    return this._id;
  }

  public get campaignId(): number {
    return this._campaignId;
  }

  public get playerId(): number {
    return this._playerId;
  }

  public get playerName(): string | undefined {
    return this._playerName;
  }

  public get campaignName(): string | undefined {
    return this._campaignName;
  }

  public get name(): string {
    return this._name;
  }

  public get race(): string {
    return this._race;
  }

  public get characterClass(): string {
    return this._characterClass;
  }

  public get level(): number {
    return this._level;
  }

  public get hpCurrent(): number {
    return this._hpCurrent;
  }

  public get hpMax(): number {
    return this._hpMax;
  }

  public get armorClass(): number {
    return this._armorClass;
  }

  public get xp(): number {
    return this._xp;
  }

  public get notes(): string {
    return this._notes;
  }

  public get items(): readonly InventoryItemDTO[] {
    return this._items ? this._items.map((item) => ({ ...item })) : [];
  }

  public get createdAt(): string {
    return this._createdAt;
  }

  public getProficiencyBonus(): number {
    return DndRulesHelper.getProficiencyBonus(this._level);
  }

  public getExpectedLevelFromXp(): number {
    return DndRulesHelper.getLevelFromXp(this._xp);
  }

  public get hpTemp(): number {
    return this._hpTemp;
  }

  public getInitiativeBonus(): number {
    return DndRulesHelper.getInitiativeBonus(this.dexterity, this._initiativeBonus);
  }

  public getSavingThrowBonus(ability: AbilityKey): number {
    const entry = this._savingThrows.find((s) => s.ability === ability);
    return DndRulesHelper.getSavingThrowBonus(
      this.getAbilityScore(ability),
      this._level,
      Boolean(entry?.proficient),
      entry?.bonus ?? 0
    );
  }

  public getSkillBonus(skillId: string): number {
    const entry = this._skills.find((s) => s.id === skillId);
    if (!entry) {
      return 0;
    }
    return DndRulesHelper.getSkillBonus(
      this.getAbilityScore(entry.ability),
      this._level,
      entry.proficiency,
      entry.bonus ?? 0
    );
  }

  public getPassivePerception(): number {
    if (this._passivePerceptionOverride !== null) {
      return this._passivePerceptionOverride;
    }
    const perception = this._skills.find((s) => s.id === 'perception');
    return DndRulesHelper.getPassivePerception(
      this.wisdom,
      this._level,
      perception?.proficiency ?? 'none',
      perception?.bonus ?? 0
    );
  }

  public applyDamage(amount: number): DamageApplicationResult {
    return DndRulesHelper.applyDamage(this._hpCurrent, this._hpTemp, amount);
  }

  public applyHealing(amount: number): number {
    return DndRulesHelper.applyHealing(this._hpCurrent, this._hpMax, amount);
  }

  public getTotalInventoryWeight(): number {
    if (!this._items || this._items.length === 0) {
      return 0;
    }

    const total = this._items.reduce((acc, item) => {
      const qty = Number.isFinite(item.quantity) ? Math.max(0, item.quantity) : 0;
      const weight = Number.isFinite(item.weight) ? Math.max(0, item.weight) : 0;
      return acc + qty * weight;
    }, 0);

    return Number(total.toFixed(2));
  }

  public toDTO(): CharacterDTO {
    const dto: CharacterDTO = {
      id: this._id,
      campaignId: this._campaignId,
      playerId: this._playerId,
      name: this._name,
      race: this._race,
      characterClass: this._characterClass,
      level: this._level,
      hpCurrent: this._hpCurrent,
      hpMax: this._hpMax,
      armorClass: this._armorClass,
      strength: this.strength,
      dexterity: this.dexterity,
      constitution: this.constitution,
      intelligence: this.intelligence,
      wisdom: this.wisdom,
      charisma: this.charisma,
      xp: this._xp,
      notes: this._notes,
      createdAt: this._createdAt,
      characterType: this._characterType,
      raceSpecies: this._raceSpecies,
      subrace: this._subrace,
      creatureType: this._creatureType,
      classes: this._classes.map((c) => ({ ...c })),
      backgroundAscendant: this._backgroundAscendant,
      alignment: this._alignment,
      inspiration: this._inspiration,
      hpTemp: this._hpTemp,
      hitDiceTotal: this._hitDiceTotal,
      hitDiceCurrent: this._hitDiceCurrent,
      hitDieType: this._hitDieType,
      deathSavesSuccess: this._deathSavesSuccess,
      deathSavesFail: this._deathSavesFail,
      damageResistances: this._damageResistances.map((r) => ({ ...r })),
      initiativeBonus: this._initiativeBonus,
      speed: this._speed,
      passivePerception: this.getPassivePerception(),
      rollVisibility: this._rollVisibility,
      rollMode: this._rollMode,
      attributes: { ...this._attributes },
      savingThrows: this._savingThrows.map((s) => ({ ...s })),
      skills: this._skills.map((s) => ({ ...s })),
      proficienciesLanguages: [...this._proficienciesLanguages],
      attacksSpells: this._attacksSpells.map((a) => ({ ...a })),
      globalDamageModifiers: this._globalDamageModifiers.map((m) => ({ ...m })),
      featuresResources: this._featuresResources.map((r) => ({ ...r })),
      personalityTraits: this._personalityTraits,
      ideals: this._ideals,
      bonds: this._bonds,
      flaws: this._flaws,
      questsTasks: this._questsTasks.map((q) => ({ ...q })),
      customTabs: this._customTabs.map((t) => ({ ...t })),
      lore: this._lore,
      titles: this._titles.map((t) => ({ ...t })),
      gallery: [...this._gallery],
      relationships: this._relationships.map((r) => ({ ...r })),
      visibility: this._visibility,
      coins: { ...this._coins },
      carryMultiplier: this._carryMultiplier,
      spells: this._spells.map((s) => ({ ...s })),
      spellSlots: this._spellSlots.map((s) => ({ ...s })),
      spellcastingAbility: this._spellcastingAbility
    };

    if (this._playerName !== undefined) {
      dto.playerName = this._playerName;
    }
    if (this._campaignName !== undefined) {
      dto.campaignName = this._campaignName;
    }
    if (this._items !== undefined) {
      dto.items = this._items.map((item) => ({ ...item }));
    }

    return dto;
  }
}

/**
 * Modelo de domínio para Sessão de Campanha.
 */
export class SessionModel {
  private readonly _id: number;
  private readonly _campaignId: number;
  private readonly _sessionNumber: number;
  private readonly _status: SessionStatus;
  private readonly _sessionDate: string;
  private readonly _summary: string;
  private readonly _xpDistributed: number;
  private readonly _nextSessionDate: string | null;
  private readonly _reminderSent: boolean;
  private readonly _createdAt: string;

  public constructor(data: SessionDTO) {
    this._id = data.id;
    this._campaignId = data.campaignId;
    this._sessionNumber = data.sessionNumber;
    this._status = data.status;
    this._sessionDate = data.sessionDate;
    this._summary = data.summary;
    this._xpDistributed = data.xpDistributed;
    this._nextSessionDate = data.nextSessionDate;
    this._reminderSent = data.reminderSent;
    this._createdAt = data.createdAt;
  }

  public get id(): number {
    return this._id;
  }

  public get campaignId(): number {
    return this._campaignId;
  }

  public get sessionNumber(): number {
    return this._sessionNumber;
  }

  public get status(): SessionStatus {
    return this._status;
  }

  public get sessionDate(): string {
    return this._sessionDate;
  }

  public get summary(): string {
    return this._summary;
  }

  public get xpDistributed(): number {
    return this._xpDistributed;
  }

  public get nextSessionDate(): string | null {
    return this._nextSessionDate;
  }

  public get reminderSent(): boolean {
    return this._reminderSent;
  }

  public get createdAt(): string {
    return this._createdAt;
  }

  public isScheduled(): boolean {
    return this._status === 'AGENDADA';
  }

  public toDTO(): SessionDTO {
    return {
      id: this._id,
      campaignId: this._campaignId,
      sessionNumber: this._sessionNumber,
      status: this._status,
      sessionDate: this._sessionDate,
      summary: this._summary,
      xpDistributed: this._xpDistributed,
      nextSessionDate: this._nextSessionDate,
      reminderSent: this._reminderSent,
      createdAt: this._createdAt
    };
  }
}

/**
 * Modelo de domínio para Monstros e NPCs vinculados a uma campanha.
 */
export class MonsterNpcModel extends CreatureStatsModel {
  private readonly _id: number;
  private readonly _campaignId: number;
  private readonly _name: string;
  private readonly _entityType: EntityType;
  private readonly _size: string;
  private readonly _creatureType: string;
  private readonly _alignment: string;
  private readonly _armorClass: number;
  private readonly _hitPoints: number;
  private readonly _hitDice: string;
  private readonly _speed: string;
  private readonly _challengeRating: string;
  private readonly _actionsSummary: string;
  private readonly _notes: string;
  private readonly _createdAt: string;

  public constructor(data: MonsterNpcDTO) {
    super({
      strength: data.strength,
      dexterity: data.dexterity,
      constitution: data.constitution,
      intelligence: data.intelligence,
      wisdom: data.wisdom,
      charisma: data.charisma
    });

    this._id = data.id;
    this._campaignId = data.campaignId;
    this._name = data.name;
    this._entityType = data.entityType;
    this._size = data.size;
    this._creatureType = data.creatureType;
    this._alignment = data.alignment;
    this._armorClass = data.armorClass;
    this._hitPoints = data.hitPoints;
    this._hitDice = data.hitDice;
    this._speed = data.speed;
    this._challengeRating = data.challengeRating;
    this._actionsSummary = data.actionsSummary;
    this._notes = data.notes;
    this._createdAt = data.createdAt;
  }

  public get id(): number {
    return this._id;
  }

  public get campaignId(): number {
    return this._campaignId;
  }

  public get name(): string {
    return this._name;
  }

  public get entityType(): EntityType {
    return this._entityType;
  }

  public get size(): string {
    return this._size;
  }

  public get creatureType(): string {
    return this._creatureType;
  }

  public get alignment(): string {
    return this._alignment;
  }

  public get armorClass(): number {
    return this._armorClass;
  }

  public get hitPoints(): number {
    return this._hitPoints;
  }

  public get hitDice(): string {
    return this._hitDice;
  }

  public get speed(): string {
    return this._speed;
  }

  public get challengeRating(): string {
    return this._challengeRating;
  }

  public get actionsSummary(): string {
    return this._actionsSummary;
  }

  public get notes(): string {
    return this._notes;
  }

  public get createdAt(): string {
    return this._createdAt;
  }

  public toDTO(): MonsterNpcDTO {
    return {
      id: this._id,
      campaignId: this._campaignId,
      name: this._name,
      entityType: this._entityType,
      size: this._size,
      creatureType: this._creatureType,
      alignment: this._alignment,
      armorClass: this._armorClass,
      hitPoints: this._hitPoints,
      hitDice: this._hitDice,
      speed: this._speed,
      challengeRating: this._challengeRating,
      strength: this.strength,
      dexterity: this.dexterity,
      constitution: this.constitution,
      intelligence: this.intelligence,
      wisdom: this.wisdom,
      charisma: this.charisma,
      actionsSummary: this._actionsSummary,
      notes: this._notes,
      createdAt: this._createdAt
    };
  }
}

/**
 * Modelo de domínio para faixas de áudio e efeitos sonoros do Soundboard da campanha.
 */
export class CampaignAudioTrackModel {
  private readonly _id: number;
  private readonly _campaignId: number;
  private readonly _title: string;
  private readonly _channel: AudioChannel;
  private readonly _sourceType: AudioSourceType;
  private readonly _sourceUrl: string;
  private readonly _defaultVolume: number;
  private readonly _authorName: string | null;
  private readonly _license: string | null;
  private readonly _createdAt: string;

  public constructor(data: CampaignAudioTrackDTO) {
    this._id = data.id;
    this._campaignId = data.campaignId;
    this._title = data.title;
    this._channel = data.channel;
    this._sourceType = data.sourceType;
    this._sourceUrl = data.sourceUrl;
    this._defaultVolume = data.defaultVolume;
    this._authorName = data.authorName ?? null;
    this._license = data.license ?? null;
    this._createdAt = data.createdAt;
  }

  public get id(): number {
    return this._id;
  }

  public get campaignId(): number {
    return this._campaignId;
  }

  public get title(): string {
    return this._title;
  }

  public get channel(): AudioChannel {
    return this._channel;
  }

  public get sourceType(): AudioSourceType {
    return this._sourceType;
  }

  public get sourceUrl(): string {
    return this._sourceUrl;
  }

  public get defaultVolume(): number {
    return this._defaultVolume;
  }

  public get authorName(): string | null {
    return this._authorName;
  }

  public get license(): string | null {
    return this._license;
  }

  public get createdAt(): string {
    return this._createdAt;
  }

  public isLoopingChannel(): boolean {
    return this._channel === 'bgm' || this._channel === 'ambience';
  }

  public toDTO(): CampaignAudioTrackDTO {
    return {
      id: this._id,
      campaignId: this._campaignId,
      title: this._title,
      channel: this._channel,
      sourceType: this._sourceType,
      sourceUrl: this._sourceUrl,
      defaultVolume: this._defaultVolume,
      authorName: this._authorName,
      license: this._license,
      createdAt: this._createdAt
    };
  }
}

/**
 * Modelo de domínio para Cena / Mapa do Tabletop VTT.
 */
export class VttSceneModel {
  private readonly _id: number;
  private readonly _campaignId: number;
  private readonly _name: string;
  private readonly _mapImagePath: string | null;
  private readonly _mapWidth: number;
  private readonly _mapHeight: number;
  private readonly _gridType: VttGridType;
  private readonly _gridSizePx: number;
  private readonly _gridColor: string;
  private readonly _gridOpacity: number;
  private readonly _snapToGrid: boolean;
  private readonly _cellDistanceFt: number;
  private readonly _fogEnabled: boolean;
  private readonly _fogDataJson: string | null;
  private readonly _drawingsJson: string | null;
  private readonly _isActive: boolean;
  private readonly _createdAt?: string;
  private readonly _updatedAt?: string;

  public constructor(data: VttSceneDTO) {
    this._id = data.id;
    this._campaignId = data.campaignId;
    this._name = data.name;
    this._mapImagePath = data.mapImagePath ?? null;
    this._mapWidth = data.mapWidth;
    this._mapHeight = data.mapHeight;
    this._gridType = data.gridType;
    this._gridSizePx = data.gridSizePx;
    this._gridColor = data.gridColor;
    this._gridOpacity = data.gridOpacity;
    this._snapToGrid = data.snapToGrid;
    this._cellDistanceFt = data.cellDistanceFt;
    this._fogEnabled = data.fogEnabled;
    this._fogDataJson = data.fogDataJson ?? null;
    this._drawingsJson = data.drawingsJson ?? null;
    this._isActive = data.isActive;
    this._createdAt = data.createdAt;
    this._updatedAt = data.updatedAt;
  }

  public get id(): number {
    return this._id;
  }

  public get campaignId(): number {
    return this._campaignId;
  }

  public get name(): string {
    return this._name;
  }

  public get mapImagePath(): string | null {
    return this._mapImagePath;
  }

  public get mapWidth(): number {
    return this._mapWidth;
  }

  public get mapHeight(): number {
    return this._mapHeight;
  }

  public get gridType(): VttGridType {
    return this._gridType;
  }

  public get gridSizePx(): number {
    return this._gridSizePx;
  }

  public get gridColor(): string {
    return this._gridColor;
  }

  public get gridOpacity(): number {
    return this._gridOpacity;
  }

  public get snapToGrid(): boolean {
    return this._snapToGrid;
  }

  public get cellDistanceFt(): number {
    return this._cellDistanceFt;
  }

  public get fogEnabled(): boolean {
    return this._fogEnabled;
  }

  public get fogDataJson(): string | null {
    return this._fogDataJson;
  }

  public get drawingsJson(): string | null {
    return this._drawingsJson;
  }

  public get isActive(): boolean {
    return this._isActive;
  }

  public hasGrid(): boolean {
    return this._gridType !== 'NONE';
  }

  public toDTO(): VttSceneDTO {
    const dto: VttSceneDTO = {
      id: this._id,
      campaignId: this._campaignId,
      name: this._name,
      mapImagePath: this._mapImagePath,
      mapWidth: this._mapWidth,
      mapHeight: this._mapHeight,
      gridType: this._gridType,
      gridSizePx: this._gridSizePx,
      gridColor: this._gridColor,
      gridOpacity: this._gridOpacity,
      snapToGrid: this._snapToGrid,
      cellDistanceFt: this._cellDistanceFt,
      fogEnabled: this._fogEnabled,
      fogDataJson: this._fogDataJson,
      drawingsJson: this._drawingsJson,
      isActive: this._isActive
    };

    if (this._createdAt !== undefined) {
      dto.createdAt = this._createdAt;
    }
    if (this._updatedAt !== undefined) {
      dto.updatedAt = this._updatedAt;
    }

    return dto;
  }
}

/**
 * Modelo de domínio para Token posicionado em uma cena do Tabletop VTT.
 */
export class VttTokenModel {
  private readonly _id: number;
  private readonly _sceneId: number;
  private readonly _name: string;
  private readonly _tokenType: VttTokenType;
  private readonly _referenceId: number | null;
  private readonly _imagePath: string | null;
  private readonly _x: number;
  private readonly _y: number;
  private readonly _sizeCells: number;
  private readonly _rotation: number;
  private readonly _ringColor: string;
  private readonly _isHidden: boolean;
  private readonly _hpCurrent: number | null;
  private readonly _hpMax: number | null;
  private readonly _createdAt?: string;
  private readonly _updatedAt?: string;

  public constructor(data: VttTokenDTO) {
    this._id = data.id;
    this._sceneId = data.sceneId;
    this._name = data.name;
    this._tokenType = data.tokenType;
    this._referenceId = data.referenceId ?? null;
    this._imagePath = data.imagePath ?? null;
    this._x = data.x;
    this._y = data.y;
    this._sizeCells = data.sizeCells;
    this._rotation = data.rotation;
    this._ringColor = data.ringColor;
    this._isHidden = data.isHidden;
    this._hpCurrent = data.hpCurrent ?? null;
    this._hpMax = data.hpMax ?? null;
    this._createdAt = data.createdAt;
    this._updatedAt = data.updatedAt;
  }

  public get id(): number {
    return this._id;
  }

  public get sceneId(): number {
    return this._sceneId;
  }

  public get name(): string {
    return this._name;
  }

  public get tokenType(): VttTokenType {
    return this._tokenType;
  }

  public get referenceId(): number | null {
    return this._referenceId;
  }

  public get imagePath(): string | null {
    return this._imagePath;
  }

  public get x(): number {
    return this._x;
  }

  public get y(): number {
    return this._y;
  }

  public get sizeCells(): number {
    return this._sizeCells;
  }

  public get rotation(): number {
    return this._rotation;
  }

  public get ringColor(): string {
    return this._ringColor;
  }

  public get isHidden(): boolean {
    return this._isHidden;
  }

  public get hpCurrent(): number | null {
    return this._hpCurrent;
  }

  public get hpMax(): number | null {
    return this._hpMax;
  }

  public isCharacterToken(): boolean {
    return this._tokenType === 'CHARACTER';
  }

  public toDTO(): VttTokenDTO {
    const dto: VttTokenDTO = {
      id: this._id,
      sceneId: this._sceneId,
      name: this._name,
      tokenType: this._tokenType,
      referenceId: this._referenceId,
      imagePath: this._imagePath,
      x: this._x,
      y: this._y,
      sizeCells: this._sizeCells,
      rotation: this._rotation,
      ringColor: this._ringColor,
      isHidden: this._isHidden,
      hpCurrent: this._hpCurrent,
      hpMax: this._hpMax
    };

    if (this._createdAt !== undefined) {
      dto.createdAt = this._createdAt;
    }
    if (this._updatedAt !== undefined) {
      dto.updatedAt = this._updatedAt;
    }

    return dto;
  }
}

/**
 * Modelo de domínio para um sistema de RPG declarativo (SystemSchema).
 */
export class SystemSchemaModel {
  private readonly _id: string;
  private readonly _userId: number | null;
  private readonly _name: string;
  private readonly _version: string;
  private readonly _attributes: SystemAttributeDef[];
  private readonly _savingThrows: SystemSavingThrowDef[];
  private readonly _skills: SystemSkillDef[];
  private readonly _resources: SystemResourceDef[];
  private readonly _formulas: SystemFormulaDef[];
  private readonly _isBuiltIn: boolean;
  private readonly _source: SystemSchemaSource;
  private readonly _createdAt?: string;
  private readonly _updatedAt?: string;

  public constructor(data: SystemSchemaDTO) {
    this._id = data.id;
    this._userId = data.userId ?? null;
    this._name = data.name;
    this._version = data.version;
    this._attributes = data.attributes.map((a) => ({ ...a }));
    this._savingThrows = data.savingThrows.map((s) => ({ ...s }));
    this._skills = data.skills.map((k) => ({ ...k }));
    this._resources = data.resources.map((r) => ({ ...r }));
    this._formulas = data.formulas.map((f) => ({ ...f }));
    this._isBuiltIn = Boolean(data.isBuiltIn);
    this._source = data.source;
    this._createdAt = data.createdAt;
    this._updatedAt = data.updatedAt;
  }

  public get id(): string {
    return this._id;
  }

  public get name(): string {
    return this._name;
  }

  public get version(): string {
    return this._version;
  }

  public get isBuiltIn(): boolean {
    return this._isBuiltIn;
  }

  public get source(): SystemSchemaSource {
    return this._source;
  }

  public get attributeCount(): number {
    return this._attributes.length;
  }

  public get skillCount(): number {
    return this._skills.length;
  }

  public toDTO(): SystemSchemaDTO {
    return {
      id: this._id,
      userId: this._userId,
      name: this._name,
      version: this._version,
      attributes: this._attributes.map((a) => ({ ...a })),
      savingThrows: this._savingThrows.map((s) => ({ ...s })),
      skills: this._skills.map((k) => ({ ...k })),
      resources: this._resources.map((r) => ({ ...r })),
      formulas: this._formulas.map((f) => ({ ...f })),
      isBuiltIn: this._isBuiltIn,
      source: this._source,
      ...(this._createdAt !== undefined ? { createdAt: this._createdAt } : {}),
      ...(this._updatedAt !== undefined ? { updatedAt: this._updatedAt } : {})
    };
  }
}
