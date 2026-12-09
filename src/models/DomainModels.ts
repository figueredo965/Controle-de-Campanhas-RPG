import { DndRulesHelper } from '../shared/DndRulesHelper';
import {
  AudioChannel,
  AudioSourceType,
  CampaignAudioTrackDTO,
  CampaignDTO,
  CampaignStatus,
  CharacterDTO,
  EntityType,
  InventoryItemDTO,
  MonsterNpcDTO,
  PlayerDTO,
  SessionDTO,
  SessionStatus,
  UserDTO,
  UserRole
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
  private readonly _systemVersion: string;
  private readonly _status: CampaignStatus;
  private readonly _nextSessionAt: string | null;
  private readonly _playerCount?: number;
  private readonly _createdAt: string;

  public constructor(data: CampaignDTO) {
    this._id = data.id;
    this._userId = data.userId;
    this._name = data.name;
    this._description = data.description;
    this._systemVersion = data.systemVersion;
    this._status = data.status;
    this._nextSessionAt = data.nextSessionAt;
    this._playerCount = data.playerCount;
    this._createdAt = data.createdAt;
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
      systemVersion: this._systemVersion,
      status: this._status,
      nextSessionAt: this._nextSessionAt,
      createdAt: this._createdAt
    };

    if (this._playerCount !== undefined) {
      dto.playerCount = this._playerCount;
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
  private readonly _email: string;
  private readonly _notes: string;
  private readonly _createdAt: string;

  public constructor(data: PlayerDTO) {
    this._id = data.id;
    this._userId = data.userId;
    this._name = data.name;
    this._whatsappPhone = data.whatsappPhone;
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

  public toDTO(): PlayerDTO {
    return {
      id: this._id,
      userId: this._userId,
      name: this._name,
      whatsappPhone: this._whatsappPhone,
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
      createdAt: this._createdAt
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
