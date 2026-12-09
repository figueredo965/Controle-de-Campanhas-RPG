import {
  AudioChannel,
  AudioSourceType,
  CampaignAudioTrackInput,
  CampaignInput,
  CampaignStatus,
  CharacterInput,
  EntityType,
  InventoryItemInput,
  LoginInput,
  MonsterNpcInput,
  PlayerInput,
  RegisterInput,
  SessionInput,
  SessionStatus,
  UserRole
} from '../shared/types';
import { AbilityScoreSet } from '../models/DomainModels';

const VALID_AUDIO_CHANNELS: readonly AudioChannel[] = ['bgm', 'ambience', 'sfx'];
const VALID_AUDIO_SOURCE_TYPES: readonly AudioSourceType[] = ['local', 'freesound'];

const VALID_CAMPAIGN_STATUSES: readonly CampaignStatus[] = [
  'PLANEJAMENTO',
  'ATIVA',
  'PAUSADA',
  'CONCLUIDA'
];

const VALID_SESSION_STATUSES: readonly SessionStatus[] = ['AGENDADA', 'CONCLUIDA'];

const VALID_ENTITY_TYPES: readonly EntityType[] = ['MONSTER', 'NPC'];
const VALID_USER_ROLES: readonly UserRole[] = ['DM', 'PLAYER'];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_ALLOWED_CHARS_REGEX = /^[+\d\s()-]+$/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * Erro específico para falhas de validação e sanitização de entrada (RNF04).
 */
export class ValidationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
    Object.setPrototypeOf(this, ValidationError.prototype);
  }
}

/**
 * Serviço POO centralizado para validação e sanitização estrita de entradas (RNF04).
 * Suporta uso tanto via instância quanto via métodos estáticos sem duplicação de regras.
 */
export class ValidationService {
  private static readonly sharedInstance = new ValidationService();

  public static sanitizeText(
    value: unknown,
    maxLength: number,
    fieldName: string,
    allowEmpty = false
  ): string {
    return ValidationService.sharedInstance.sanitizeText(value, maxLength, fieldName, allowEmpty);
  }

  public static validateEmail(email: unknown): string {
    return ValidationService.sharedInstance.validateEmail(email);
  }

  public static validatePassword(password: unknown): string {
    return ValidationService.sharedInstance.validatePassword(password);
  }

  public static validatePhone(phone: unknown): string {
    return ValidationService.sharedInstance.validatePhone(phone);
  }

  public static validateIntRange(
    value: unknown,
    min: number,
    max: number,
    fieldName: string
  ): number {
    return ValidationService.sharedInstance.validateIntRange(value, min, max, fieldName);
  }

  public static validateCampaignInput(input: CampaignInput): CampaignInput {
    return ValidationService.sharedInstance.validateCampaignInput(input);
  }

  public static validatePlayerInput(input: PlayerInput): PlayerInput {
    return ValidationService.sharedInstance.validatePlayerInput(input);
  }

  public static validateCharacterInput(input: CharacterInput): CharacterInput {
    return ValidationService.sharedInstance.validateCharacterInput(input);
  }

  public static validateInventoryItemInput(input: InventoryItemInput): InventoryItemInput {
    return ValidationService.sharedInstance.validateInventoryItemInput(input);
  }

  public static validateSessionInput(input: SessionInput): SessionInput {
    return ValidationService.sharedInstance.validateSessionInput(input);
  }

  public static validateMonsterNpcInput(input: MonsterNpcInput): MonsterNpcInput {
    return ValidationService.sharedInstance.validateMonsterNpcInput(input);
  }

  public static validateRegisterInput(input: RegisterInput): RegisterInput {
    return ValidationService.sharedInstance.validateRegisterInput(input);
  }

  public static validateLoginInput(input: LoginInput): LoginInput {
    return ValidationService.sharedInstance.validateLoginInput(input);
  }

  public static validateCampaignAudioTrackInput(
    input: CampaignAudioTrackInput
  ): CampaignAudioTrackInput {
    return ValidationService.sharedInstance.validateCampaignAudioTrackInput(input);
  }

  public sanitizeText(
    value: unknown,
    maxLength: number,
    fieldName: string,
    allowEmpty = false
  ): string {
    if (value === null || value === undefined) {
      if (allowEmpty) {
        return '';
      }
      throw new ValidationError(`${fieldName} é obrigatório.`);
    }

    if (typeof value !== 'string') {
      throw new ValidationError(`${fieldName} deve ser um texto válido.`);
    }

    const sanitized = value.replace(CONTROL_CHARS_REGEX, '').trim();

    if (!allowEmpty && sanitized.length === 0) {
      throw new ValidationError(`${fieldName} é obrigatório.`);
    }

    if (sanitized.length > maxLength) {
      throw new ValidationError(`${fieldName} deve ter no máximo ${maxLength} caracteres.`);
    }

    return sanitized;
  }

  public validateEmail(email: unknown): string {
    const sanitized = this.sanitizeText(email, 180, 'E-mail', false).toLowerCase();
    if (!EMAIL_REGEX.test(sanitized) || sanitized.includes('..')) {
      throw new ValidationError('E-mail inválido.');
    }
    return sanitized;
  }

  public validatePassword(password: unknown): string {
    if (typeof password !== 'string') {
      throw new ValidationError('A senha deve ser um texto válido.');
    }
    if (password.trim().length === 0 || password.length < 6) {
      throw new ValidationError('A senha deve ter pelo menos 6 caracteres.');
    }
    if (password.length > 128) {
      throw new ValidationError('A senha deve ter no máximo 128 caracteres.');
    }
    return password;
  }

  public validatePhone(phone: unknown): string {
    const sanitized = this.sanitizeText(phone, 30, 'Telefone WhatsApp', false);
    if (!PHONE_ALLOWED_CHARS_REGEX.test(sanitized)) {
      throw new ValidationError(
        'Telefone WhatsApp contém caracteres inválidos. Use apenas dígitos, +, -, parênteses e espaços.'
      );
    }

    const digits = sanitized.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) {
      throw new ValidationError(
        'Telefone WhatsApp inválido. Informe DDD e número (entre 10 e 15 dígitos).'
      );
    }

    return sanitized;
  }

  public validateIntRange(
    value: unknown,
    min: number,
    max: number,
    fieldName: string
  ): number {
    if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value)) {
      throw new ValidationError(`${fieldName} deve ser um número inteiro válido.`);
    }
    if (value < min || value > max) {
      throw new ValidationError(`${fieldName} deve estar entre ${min} e ${max}.`);
    }
    return value;
  }

  public validateCampaignInput(input: CampaignInput): CampaignInput {
    this.assertObject(input, 'Dados da campanha');

    return {
      name: this.sanitizeText(input.name, 120, 'Nome da campanha', false),
      description: this.sanitizeText(input.description, 2000, 'Descrição da campanha', true),
      systemVersion: this.sanitizeText(input.systemVersion, 60, 'Versão do sistema', false),
      status: this.validateEnum(input.status, VALID_CAMPAIGN_STATUSES, 'Status da campanha'),
      nextSessionAt: this.validateDateString(input.nextSessionAt, 'Data da próxima sessão', true)
    };
  }

  public validatePlayerInput(input: PlayerInput): PlayerInput {
    this.assertObject(input, 'Dados do jogador');

    const rawEmail = this.sanitizeText(input.email, 180, 'E-mail', true);
    const email = rawEmail.length > 0 ? this.validateEmail(rawEmail) : '';

    return {
      name: this.sanitizeText(input.name, 120, 'Nome do jogador', false),
      whatsappPhone: this.validatePhone(input.whatsappPhone),
      email,
      notes: this.sanitizeText(input.notes, 2000, 'Observações do jogador', true)
    };
  }

  public validateCharacterInput(input: CharacterInput): CharacterInput {
    this.assertObject(input, 'Dados do personagem');

    const abilities = this.validateAbilityScores(input);

    return {
      campaignId: this.validateIntRange(
        input.campaignId,
        1,
        Number.MAX_SAFE_INTEGER,
        'ID da campanha'
      ),
      playerId: this.validateIntRange(input.playerId, 1, Number.MAX_SAFE_INTEGER, 'ID do jogador'),
      name: this.sanitizeText(input.name, 120, 'Nome do personagem', false),
      race: this.sanitizeText(input.race, 80, 'Raça', false),
      characterClass: this.sanitizeText(input.characterClass, 80, 'Classe', false),
      level: this.validateIntRange(input.level, 1, 20, 'Nível'),
      hpCurrent: this.validateIntRange(input.hpCurrent, 0, 99999, 'PV Atual'),
      hpMax: this.validateIntRange(input.hpMax, 1, 99999, 'PV Máximo'),
      armorClass: this.validateIntRange(input.armorClass, 1, 99, 'Classe de Armadura (CA)'),
      ...abilities,
      xp: this.validateIntRange(input.xp, 0, 10000000, 'XP'),
      notes: this.sanitizeText(input.notes, 3000, 'Observações do personagem', true)
    };
  }

  public validateInventoryItemInput(input: InventoryItemInput): InventoryItemInput {
    this.assertObject(input, 'Dados do item de inventário');

    return {
      characterId: this.validateIntRange(
        input.characterId,
        1,
        Number.MAX_SAFE_INTEGER,
        'ID do personagem'
      ),
      name: this.sanitizeText(input.name, 120, 'Nome do item', false),
      quantity: this.validateIntRange(input.quantity, 1, 99999, 'Quantidade'),
      weight: this.validateFloatRange(input.weight, 0, 99999, 'Peso'),
      category: this.sanitizeText(input.category, 60, 'Categoria', true),
      description: this.sanitizeText(input.description, 1000, 'Descrição do item', true)
    };
  }

  public validateSessionInput(input: SessionInput): SessionInput {
    this.assertObject(input, 'Dados da sessão');

    const status: SessionStatus =
      input.status === undefined
        ? 'CONCLUIDA'
        : this.validateEnum(input.status, VALID_SESSION_STATUSES, 'Status da sessão');
    const isScheduled = status === 'AGENDADA';

    const validated: SessionInput = {
      campaignId: this.validateIntRange(
        input.campaignId,
        1,
        Number.MAX_SAFE_INTEGER,
        'ID da campanha'
      ),
      sessionNumber: this.validateIntRange(input.sessionNumber, 1, 9999, 'Número da sessão'),
      status,
      sessionDate: this.validateDateString(input.sessionDate, 'Data da sessão', false) as string,
      summary: this.sanitizeText(
        input.summary,
        5000,
        isScheduled ? 'Pauta ou notas da sessão' : 'Resumo da sessão',
        isScheduled
      ),
      xpDistributed: this.validateIntRange(input.xpDistributed, 0, 1000000, 'XP distribuído'),
      nextSessionDate: this.validateDateString(
        input.nextSessionDate,
        'Data da próxima sessão',
        true
      )
    };

    if (input.applyXpToCharacters !== undefined) {
      if (typeof input.applyXpToCharacters !== 'boolean') {
        throw new ValidationError('applyXpToCharacters deve ser um valor booleano.');
      }
      validated.applyXpToCharacters = isScheduled ? false : input.applyXpToCharacters;
    }

    return validated;
  }

  public validateMonsterNpcInput(input: MonsterNpcInput): MonsterNpcInput {
    this.assertObject(input, 'Dados de monstro/NPC');

    const abilities = this.validateAbilityScores(input);

    return {
      campaignId: this.validateIntRange(
        input.campaignId,
        1,
        Number.MAX_SAFE_INTEGER,
        'ID da campanha'
      ),
      name: this.sanitizeText(input.name, 120, 'Nome da criatura/NPC', false),
      entityType: this.validateEnum(input.entityType, VALID_ENTITY_TYPES, 'Tipo de entidade'),
      size: this.sanitizeText(input.size, 40, 'Tamanho', false),
      creatureType: this.sanitizeText(input.creatureType, 80, 'Tipo de criatura', false),
      alignment: this.sanitizeText(input.alignment, 80, 'Tendência', true),
      armorClass: this.validateIntRange(input.armorClass, 1, 99, 'Classe de Armadura (CA)'),
      hitPoints: this.validateIntRange(input.hitPoints, 1, 99999, 'Pontos de Vida (PV)'),
      hitDice: this.sanitizeText(input.hitDice, 40, 'Dados de Vida', true),
      speed: this.sanitizeText(input.speed, 80, 'Deslocamento', true),
      challengeRating: this.sanitizeText(input.challengeRating, 20, 'Nível de Desafio (ND)', true),
      ...abilities,
      actionsSummary: this.sanitizeText(input.actionsSummary, 4000, 'Ações e habilidades', true),
      notes: this.sanitizeText(input.notes, 3000, 'Observações', true)
    };
  }

  public validateRegisterInput(input: RegisterInput): RegisterInput {
    this.assertObject(input, 'Dados de cadastro');

    const username = this.sanitizeText(input.username, 60, 'Nome de usuário', false);
    if (username.length < 3) {
      throw new ValidationError('Nome de usuário deve ter pelo menos 3 caracteres.');
    }

    return {
      username,
      email: this.validateEmail(input.email),
      password: this.validatePassword(input.password),
      role: this.validateEnum(input.role, VALID_USER_ROLES, 'Perfil de usuário')
    };
  }

  public validateLoginInput(input: LoginInput): LoginInput {
    this.assertObject(input, 'Dados de login');

    const identifier = this.sanitizeText(input.identifier, 180, 'Usuário ou e-mail', false);
    if (typeof input.password !== 'string' || input.password.length === 0) {
      throw new ValidationError('Senha é obrigatória.');
    }

    return {
      identifier,
      password: input.password
    };
  }

  public validateCampaignAudioTrackInput(
    input: CampaignAudioTrackInput
  ): CampaignAudioTrackInput {
    this.assertObject(input, 'Dados da faixa de áudio');

    const campaignId = this.validateIntRange(
      input.campaignId,
      1,
      Number.MAX_SAFE_INTEGER,
      'ID da campanha'
    );
    const title = this.sanitizeText(input.title, 150, 'Título da faixa', false);
    if (title.length < 2) {
      throw new ValidationError('Título da faixa deve ter pelo menos 2 caracteres.');
    }

    const channel = this.validateEnum(input.channel, VALID_AUDIO_CHANNELS, 'Canal de áudio');
    const sourceType = this.validateEnum(
      input.sourceType,
      VALID_AUDIO_SOURCE_TYPES,
      'Origem do áudio'
    );
    const sourceUrl = this.sanitizeText(input.sourceUrl, 2000, 'URL/Caminho do áudio', false);

    if (sourceType === 'freesound') {
      let parsed: URL;
      try {
        parsed = new URL(sourceUrl);
      } catch {
        throw new ValidationError('URL do Freesound inválida.');
      }
      if (parsed.protocol !== 'https:') {
        throw new ValidationError('URL do Freesound deve utilizar o protocolo seguro https://.');
      }
    } else {
      const lower = sourceUrl.toLowerCase();
      if (
        lower.startsWith('javascript:') ||
        lower.startsWith('data:') ||
        lower.startsWith('vbscript:') ||
        lower.startsWith('http://') ||
        lower.startsWith('https://')
      ) {
        throw new ValidationError('Caminho de áudio local inválido.');
      }
    }

    const defaultVolume =
      input.defaultVolume === undefined || input.defaultVolume === null
        ? 0.7
        : this.validateFloatRange(input.defaultVolume, 0, 1, 'Volume padrão');

    const rawAuthor = this.sanitizeText(input.authorName ?? '', 120, 'Autor do áudio', true);
    const rawLicense = this.sanitizeText(input.license ?? '', 255, 'Licença do áudio', true);

    return {
      campaignId,
      title,
      channel,
      sourceType,
      sourceUrl,
      defaultVolume,
      authorName: rawAuthor ? rawAuthor : null,
      license: rawLicense ? rawLicense : null
    };
  }

  private assertObject(value: unknown, label: string): void {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new ValidationError(`${label} deve ser um objeto válido.`);
    }
  }

  private validateAbilityScores(scores: AbilityScoreSet): AbilityScoreSet {
    return {
      strength: this.validateIntRange(scores.strength, 1, 30, 'Força (STR)'),
      dexterity: this.validateIntRange(scores.dexterity, 1, 30, 'Destreza (DEX)'),
      constitution: this.validateIntRange(scores.constitution, 1, 30, 'Constituição (CON)'),
      intelligence: this.validateIntRange(scores.intelligence, 1, 30, 'Inteligência (INT)'),
      wisdom: this.validateIntRange(scores.wisdom, 1, 30, 'Sabedoria (WIS)'),
      charisma: this.validateIntRange(scores.charisma, 1, 30, 'Carisma (CHA)')
    };
  }

  private validateFloatRange(
    value: unknown,
    min: number,
    max: number,
    fieldName: string
  ): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new ValidationError(`${fieldName} deve ser um número válido.`);
    }
    if (value < min || value > max) {
      throw new ValidationError(`${fieldName} deve estar entre ${min} e ${max}.`);
    }
    return Number(value.toFixed(2));
  }

  private validateEnum<T extends string>(
    value: unknown,
    allowedValues: readonly T[],
    fieldName: string
  ): T {
    if (typeof value !== 'string' || !allowedValues.includes(value as T)) {
      throw new ValidationError(
        `${fieldName} inválido. Valores permitidos: ${allowedValues.join(', ')}.`
      );
    }
    return value as T;
  }

  private validateDateString(
    value: unknown,
    fieldName: string,
    allowNull: boolean
  ): string | null {
    if (value === null || value === undefined || value === '') {
      if (allowNull) {
        return null;
      }
      throw new ValidationError(`${fieldName} é obrigatória.`);
    }

    if (typeof value !== 'string') {
      throw new ValidationError(`${fieldName} deve ser uma data válida.`);
    }

    const trimmed = value.trim();
    if (trimmed.length === 0) {
      if (allowNull) {
        return null;
      }
      throw new ValidationError(`${fieldName} é obrigatória.`);
    }

    if (Number.isNaN(Date.parse(trimmed))) {
      throw new ValidationError(`${fieldName} não possui um formato de data válido.`);
    }

    return trimmed;
  }
}
