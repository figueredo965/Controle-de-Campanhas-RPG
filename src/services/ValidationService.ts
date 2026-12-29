import {
  AbilityKey,
  ApiIntegrationsUpdateInput,
  ApiResetScope,
  AudioChannel,
  AudioSourceType,
  CampaignAudioTrackInput,
  CampaignInput,
  CampaignStatus,
  CharacterClassEntry,
  CharacterCoins,
  CharacterInput,
  CharacterSaveEntry,
  CharacterSkillEntry,
  CharacterSpellEntry,
  CharacterSpellSlotEntry,
  CharacterType,
  CharacterVisibility,
  EntityType,
  InventoryItemInput,
  LoginInput,
  MonsterNpcInput,
  PlayerInput,
  PluginManifestType,
  RegisterInput,
  RollHistoryEntry,
  RollMode,
  RollVisibility,
  SessionInput,
  SessionStatus,
  SkillProficiencyLevel,
  SystemAttributeDef,
  SystemFormulaDef,
  SystemResourceDef,
  SystemSavingThrowDef,
  SystemSchemaInput,
  SystemSkillDef,
  UserRole,
  VttAssetCategory,
  VttGridType,
  VttSceneInput,
  VttSceneUpdateInput,
  VttTokenInput,
  VttTokenType,
  VttTokenUpdateInput,
  WhatsAppConfig,
  WhatsAppProvider
} from '../shared/types';
import { AbilityScoreSet } from '../models/DomainModels';

const VALID_API_RESET_SCOPES: readonly ApiResetScope[] = [
  'all',
  'freesound',
  'whatsapp',
  'translation'
];
const VALID_WHATSAPP_PROVIDERS: readonly WhatsAppProvider[] = [
  'callmebot',
  'link_only'
];

const VALID_AUDIO_CHANNELS: readonly AudioChannel[] = ['bgm', 'ambience', 'sfx'];
const VALID_AUDIO_SOURCE_TYPES: readonly AudioSourceType[] = ['local', 'freesound'];
const ALLOWED_LOCAL_AUDIO_EXTENSIONS = ['.mp3', '.ogg', '.wav', '.m4a'] as const;
const ALLOWED_WHATSAPP_API_HOSTS = ['api.callmebot.com'] as const;
const VALID_VTT_GRID_TYPES: readonly VttGridType[] = ['SQUARE', 'HEX', 'NONE'];
const VALID_VTT_TOKEN_TYPES: readonly VttTokenType[] = ['CHARACTER', 'MONSTER', 'NPC', 'PROP'];
const VALID_VTT_ASSET_CATEGORIES: readonly VttAssetCategory[] = ['maps', 'tokens'];
const HEX_COLOR_REGEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const ALLOWED_VTT_IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'] as const;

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
const CALLMEBOT_API_KEY_REGEX = /^[A-Za-z0-9_-]{4,64}$/;
const SYSTEM_SLUG_REGEX = /^[a-z0-9][a-z0-9_-]{1,78}$/;
const SAFE_FORMULA_REGEX = /^[a-zA-Z0-9_+\-*/().,\s]+$/;
const VALID_PLUGIN_TYPES: readonly PluginManifestType[] = [
  'system_schema',
  'bestiary',
  'handout_template',
  'map_template',
  'random_table'
];
const VALID_RESOURCE_RECHARGES = ['short_rest', 'long_rest', 'session', 'manual'] as const;
const VALID_CHARACTER_TYPES: readonly CharacterType[] = ['pc', 'npc'];
const VALID_ROLL_VISIBILITIES: readonly RollVisibility[] = ['public', 'gm'];
const VALID_ROLL_MODES: readonly RollMode[] = ['advantage', 'normal', 'disadvantage'];
const VALID_CHARACTER_VISIBILITIES: readonly CharacterVisibility[] = [
  'private_gm',
  'shared_players'
];
const VALID_ABILITY_KEYS: readonly AbilityKey[] = [
  'strength',
  'dexterity',
  'constitution',
  'intelligence',
  'wisdom',
  'charisma'
];
const VALID_SKILL_PROFS: readonly SkillProficiencyLevel[] = ['none', 'proficient', 'expertise'];
const VALID_HIT_DICE = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20'] as const;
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

  public static validateVttSceneInput(input: VttSceneInput): VttSceneInput {
    return ValidationService.sharedInstance.validateVttSceneInput(input);
  }

  public static validateVttSceneUpdateInput(input: VttSceneUpdateInput): VttSceneUpdateInput {
    return ValidationService.sharedInstance.validateVttSceneUpdateInput(input);
  }

  public static validateVttTokenInput(input: VttTokenInput): VttTokenInput {
    return ValidationService.sharedInstance.validateVttTokenInput(input);
  }

  public static validateVttTokenUpdateInput(input: VttTokenUpdateInput): VttTokenUpdateInput {
    return ValidationService.sharedInstance.validateVttTokenUpdateInput(input);
  }

  public static validateVttAssetCategory(category: unknown): VttAssetCategory {
    return ValidationService.sharedInstance.validateVttAssetCategory(category);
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

  /**
   * Valida a API Key opcional do CallMeBot para disparo individual via WhatsApp.
   */
  public validateCallMeBotApiKey(apiKey: unknown): string | null {
    if (apiKey === undefined || apiKey === null) {
      return null;
    }

    const sanitized = this.sanitizeText(apiKey, 64, 'CallMeBot API Key', true);
    if (sanitized.length === 0) {
      return null;
    }

    if (!CALLMEBOT_API_KEY_REGEX.test(sanitized)) {
      throw new ValidationError(
        'CallMeBot API Key inválida. Informe entre 4 e 64 caracteres alfanuméricos (sem espaços).'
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

    let systemId: string | null | undefined;
    if (input.systemId !== undefined) {
      if (input.systemId === null || String(input.systemId).trim() === '') {
        systemId = null;
      } else {
        systemId = this.validateSystemSchemaId(input.systemId);
      }
    }

    return {
      name: this.sanitizeText(input.name, 120, 'Nome da campanha', false),
      description: this.sanitizeText(input.description, 2000, 'Descrição da campanha', true),
      ...(systemId !== undefined ? { systemId } : {}),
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
      callmebotApiKey: this.validateCallMeBotApiKey(input.callmebotApiKey),
      email,
      notes: this.sanitizeText(input.notes, 2000, 'Observações do jogador', true)
    };
  }

  public validateCharacterInput(input: CharacterInput): CharacterInput {
    this.assertObject(input, 'Dados do personagem');

    const abilities = this.validateAbilityScores(input);
    const level = this.validateIntRange(input.level, 1, 20, 'Nível');
    const race = this.sanitizeText(input.race, 80, 'Raça', false);
    const characterClass = this.sanitizeText(input.characterClass, 80, 'Classe', false);

    const result: CharacterInput = {
      campaignId: this.validateIntRange(
        input.campaignId,
        1,
        Number.MAX_SAFE_INTEGER,
        'ID da campanha'
      ),
      playerId: this.validateIntRange(input.playerId, 1, Number.MAX_SAFE_INTEGER, 'ID do jogador'),
      name: this.sanitizeText(input.name, 120, 'Nome do personagem', false),
      race,
      characterClass,
      level,
      hpCurrent: this.validateIntRange(input.hpCurrent, 0, 99999, 'PV Atual'),
      hpMax: this.validateIntRange(input.hpMax, 1, 99999, 'PV Máximo'),
      armorClass: this.validateIntRange(input.armorClass, 1, 99, 'Classe de Armadura (CA)'),
      ...abilities,
      xp: this.validateIntRange(input.xp, 0, 10000000, 'XP'),
      notes: this.sanitizeText(input.notes, 3000, 'Observações do personagem', true)
    };

    if (input.characterType !== undefined) {
      result.characterType = this.validateEnum(
        input.characterType,
        VALID_CHARACTER_TYPES,
        'Tipo de personagem'
      );
    }
    if (input.raceSpecies !== undefined) {
      result.raceSpecies = this.sanitizeText(input.raceSpecies, 100, 'Raça/Espécie', true) || race;
    }
    if (input.subrace !== undefined) {
      result.subrace = this.sanitizeText(input.subrace, 100, 'Sub-raça', true);
    }
    if (input.creatureType !== undefined) {
      result.creatureType =
        this.sanitizeText(input.creatureType, 80, 'Tipo de criatura', true) || 'Humanoide';
    }
    if (input.backgroundAscendant !== undefined) {
      result.backgroundAscendant = this.sanitizeText(
        input.backgroundAscendant,
        120,
        'Antecedente/Ascendente',
        true
      );
    }
    if (input.alignment !== undefined) {
      result.alignment = this.sanitizeText(input.alignment, 80, 'Alinhamento', true);
    }
    if (input.inspiration !== undefined) {
      result.inspiration = this.validateBoolean(input.inspiration, 'Inspiração');
    }
    if (input.hpTemp !== undefined) {
      result.hpTemp = this.validateIntRange(input.hpTemp, 0, 9999, 'PV Temporário');
    }
    if (input.hitDiceTotal !== undefined) {
      result.hitDiceTotal = this.validateIntRange(input.hitDiceTotal, 1, 40, 'Total de Dados de Vida');
    }
    if (input.hitDiceCurrent !== undefined) {
      result.hitDiceCurrent = this.validateIntRange(input.hitDiceCurrent, 0, 40, 'Dados de Vida Atuais');
    }
    if (input.hitDieType !== undefined) {
      const die = this.sanitizeText(input.hitDieType, 10, 'Tipo de Dado de Vida', false).toLowerCase();
      if (!(VALID_HIT_DICE as readonly string[]).includes(die)) {
        throw new ValidationError('Tipo de Dado de Vida inválido. Use d4, d6, d8, d10, d12 ou d20.');
      }
      result.hitDieType = die;
    }
    if (input.deathSavesSuccess !== undefined) {
      result.deathSavesSuccess = this.validateIntRange(
        input.deathSavesSuccess,
        0,
        3,
        'Sucessos em Testes contra a Morte'
      );
    }
    if (input.deathSavesFail !== undefined) {
      result.deathSavesFail = this.validateIntRange(
        input.deathSavesFail,
        0,
        3,
        'Falhas em Testes contra a Morte'
      );
    }
    if (input.initiativeBonus !== undefined) {
      result.initiativeBonus = this.validateIntRange(
        input.initiativeBonus,
        -20,
        30,
        'Bônus de Iniciativa'
      );
    }
    if (input.speed !== undefined) {
      result.speed = this.sanitizeText(input.speed, 60, 'Deslocamento', true) || '9 m (30 ft)';
    }
    if (input.passivePerception !== undefined) {
      result.passivePerception = this.validateIntRange(
        input.passivePerception,
        0,
        99,
        'Percepção Passiva'
      );
    }
    if (input.rollVisibility !== undefined) {
      result.rollVisibility = this.validateEnum(
        input.rollVisibility,
        VALID_ROLL_VISIBILITIES,
        'Visibilidade da rolagem'
      );
    }
    if (input.rollMode !== undefined) {
      result.rollMode = this.validateEnum(input.rollMode, VALID_ROLL_MODES, 'Modo de rolagem');
    }
    if (input.visibility !== undefined) {
      result.visibility = this.validateEnum(
        input.visibility,
        VALID_CHARACTER_VISIBILITIES,
        'Visibilidade da ficha'
      );
    }
    if (input.classes !== undefined) {
      if (!Array.isArray(input.classes) || input.classes.length > 10) {
        throw new ValidationError('Lista de classes/multiclasse inválida (máximo 10).');
      }
      result.classes = input.classes.map((entry): CharacterClassEntry => {
        this.assertObject(entry, 'Classe do personagem');
        return {
          name: this.sanitizeText(entry.name, 80, 'Nome da classe', false),
          subclass: this.sanitizeText(entry.subclass ?? '', 80, 'Subclasse', true),
          level: this.validateIntRange(entry.level, 1, 20, 'Nível da classe'),
          hitDie: entry.hitDie
            ? this.sanitizeText(entry.hitDie, 10, 'Dado de vida da classe', true).toLowerCase()
            : undefined
        };
      });
    }
    if (input.savingThrows !== undefined) {
      if (!Array.isArray(input.savingThrows) || input.savingThrows.length > 12) {
        throw new ValidationError('Lista de salvaguardas inválida.');
      }
      result.savingThrows = input.savingThrows.map((entry): CharacterSaveEntry => {
        this.assertObject(entry, 'Salvaguarda');
        return {
          ability: this.validateEnum(entry.ability, VALID_ABILITY_KEYS, 'Atributo da salvaguarda'),
          proficient: this.validateBoolean(entry.proficient, 'Proficiência em salvaguarda'),
          bonus:
            entry.bonus === undefined
              ? 0
              : this.validateIntRange(entry.bonus, -20, 30, 'Bônus extra de salvaguarda')
        };
      });
    }
    if (input.skills !== undefined) {
      if (!Array.isArray(input.skills) || input.skills.length > 40) {
        throw new ValidationError('Lista de perícias inválida.');
      }
      result.skills = input.skills.map((entry): CharacterSkillEntry => {
        this.assertObject(entry, 'Perícia');
        return {
          id: this.sanitizeText(entry.id, 60, 'ID da perícia', false),
          label: this.sanitizeText(entry.label, 80, 'Nome da perícia', false),
          ability: this.validateEnum(entry.ability, VALID_ABILITY_KEYS, 'Atributo da perícia'),
          proficiency: this.validateEnum(entry.proficiency, VALID_SKILL_PROFS, 'Nível de proficiência'),
          bonus:
            entry.bonus === undefined
              ? 0
              : this.validateIntRange(entry.bonus, -20, 30, 'Bônus extra de perícia')
        };
      });
    }
    if (input.proficienciesLanguages !== undefined) {
      if (!Array.isArray(input.proficienciesLanguages) || input.proficienciesLanguages.length > 80) {
        throw new ValidationError('Lista de proficiências e idiomas inválida.');
      }
      result.proficienciesLanguages = input.proficienciesLanguages
        .map((item) => this.sanitizeText(item, 120, 'Proficiência/Idioma', true))
        .filter((item) => item.length > 0);
    }
    if (input.damageResistances !== undefined) {
      if (!Array.isArray(input.damageResistances) || input.damageResistances.length > 40) {
        throw new ValidationError('Lista de resistências/RD inválida.');
      }
      result.damageResistances = input.damageResistances.map((entry) => {
        this.assertObject(entry, 'Resistência a dano');
        return {
          id: this.sanitizeText(entry.id, 60, 'ID da resistência', false),
          damageType: this.sanitizeText(entry.damageType, 60, 'Tipo de dano', false),
          kind: this.validateEnum(
            entry.kind,
            ['resistance', 'immunity', 'vulnerability', 'reduction'] as const,
            'Tipo de mitigação'
          ),
          value:
            entry.value === undefined
              ? undefined
              : this.validateIntRange(entry.value, 0, 999, 'Valor de RD'),
          active: this.validateBoolean(entry.active, 'Ativo')
        };
      });
    }
    if (input.personalityTraits !== undefined) {
      result.personalityTraits = this.sanitizeText(
        input.personalityTraits,
        2000,
        'Traços de personalidade',
        true
      );
    }
    if (input.ideals !== undefined) {
      result.ideals = this.sanitizeText(input.ideals, 2000, 'Ideais', true);
    }
    if (input.bonds !== undefined) {
      result.bonds = this.sanitizeText(input.bonds, 2000, 'Vínculos', true);
    }
    if (input.flaws !== undefined) {
      result.flaws = this.sanitizeText(input.flaws, 2000, 'Defeitos', true);
    }
    if (input.lore !== undefined) {
      result.lore = this.sanitizeText(input.lore, 10000, 'História do personagem', true);
    }
    if (input.attributes !== undefined) {
      if (!input.attributes || typeof input.attributes !== 'object' || Array.isArray(input.attributes)) {
        throw new ValidationError('Mapa de atributos estendidos inválido.');
      }
      const cleanAttrs: Record<string, number> = {};
      for (const [k, v] of Object.entries(input.attributes).slice(0, 30)) {
        const key = this.sanitizeText(k, 40, 'Chave de atributo', false);
        cleanAttrs[key] = this.validateIntRange(v, -100, 1000, `Atributo ${key}`);
      }
      result.attributes = cleanAttrs;
    }
    if (input.attacksSpells !== undefined) {
      if (!Array.isArray(input.attacksSpells) || input.attacksSpells.length > 60) {
        throw new ValidationError('Lista de ataques/conjurações inválida.');
      }
      result.attacksSpells = input.attacksSpells;
    }
    if (input.globalDamageModifiers !== undefined) {
      if (!Array.isArray(input.globalDamageModifiers) || input.globalDamageModifiers.length > 30) {
        throw new ValidationError('Lista de modificadores globais de dano inválida.');
      }
      result.globalDamageModifiers = input.globalDamageModifiers;
    }
    if (input.featuresResources !== undefined) {
      if (!Array.isArray(input.featuresResources) || input.featuresResources.length > 60) {
        throw new ValidationError('Lista de recursos/habilidades inválida.');
      }
      result.featuresResources = input.featuresResources;
    }
    if (input.questsTasks !== undefined) {
      if (!Array.isArray(input.questsTasks) || input.questsTasks.length > 100) {
        throw new ValidationError('Lista de missões inválida.');
      }
      result.questsTasks = input.questsTasks;
    }
    if (input.customTabs !== undefined) {
      if (!Array.isArray(input.customTabs) || input.customTabs.length > 20) {
        throw new ValidationError('Lista de abas personalizadas inválida.');
      }
      result.customTabs = input.customTabs;
    }
    if (input.titles !== undefined) {
      if (!Array.isArray(input.titles) || input.titles.length > 50) {
        throw new ValidationError('Lista de títulos inválida.');
      }
      result.titles = input.titles;
    }
    if (input.gallery !== undefined) {
      if (!Array.isArray(input.gallery) || input.gallery.length > 40) {
        throw new ValidationError('Galeria inválida.');
      }
      result.gallery = input.gallery
        .map((g) => this.sanitizeText(g, 500, 'Item de galeria', true))
        .filter((g) => g.length > 0);
    }
    if (input.relationships !== undefined) {
      if (!Array.isArray(input.relationships) || input.relationships.length > 60) {
        throw new ValidationError('Lista de relacionamentos inválida.');
      }
      result.relationships = input.relationships;
    }
    if (input.coins !== undefined) {
      this.assertObject(input.coins, 'Moedas do personagem');
      const coins: CharacterCoins = {
        pp: this.validateIntRange(input.coins.pp ?? 0, 0, 9999999, 'Platina (PP)'),
        gp: this.validateIntRange(input.coins.gp ?? 0, 0, 9999999, 'Ouro (GP)'),
        ep: this.validateIntRange(input.coins.ep ?? 0, 0, 9999999, 'Electro (EP)'),
        sp: this.validateIntRange(input.coins.sp ?? 0, 0, 9999999, 'Prata (SP)'),
        cp: this.validateIntRange(input.coins.cp ?? 0, 0, 9999999, 'Cobre (CP)')
      };
      result.coins = coins;
    }
    if (input.carryMultiplier !== undefined) {
      result.carryMultiplier = this.validateFloatRange(
        input.carryMultiplier,
        0.5,
        8,
        'Multiplicador de carga'
      );
    }
    if (input.spells !== undefined) {
      if (!Array.isArray(input.spells) || input.spells.length > 150) {
        throw new ValidationError('Lista de magias inválida (máximo 150).');
      }
      result.spells = input.spells.map((s): CharacterSpellEntry => {
        this.assertObject(s, 'Magia');
        return {
          id: this.sanitizeText(s.id, 60, 'ID da magia', false),
          name: this.sanitizeText(s.name, 120, 'Nome da magia', false),
          level: this.validateIntRange(s.level, 0, 9, 'Círculo da magia'),
          school: this.sanitizeText(s.school ?? '', 60, 'Escola', true),
          castingTime: this.sanitizeText(s.castingTime ?? '', 60, 'Tempo de conjuração', true),
          range: this.sanitizeText(s.range ?? '', 60, 'Alcance', true),
          duration: this.sanitizeText(s.duration ?? '', 60, 'Duração', true),
          concentration: Boolean(s.concentration),
          ritual: Boolean(s.ritual),
          prepared: Boolean(s.prepared),
          description: this.sanitizeText(s.description ?? '', 2000, 'Descrição da magia', true)
        };
      });
    }
    if (input.spellSlots !== undefined) {
      if (!Array.isArray(input.spellSlots) || input.spellSlots.length > 9) {
        throw new ValidationError('Lista de espaços de magia inválida.');
      }
      result.spellSlots = input.spellSlots.map((slot): CharacterSpellSlotEntry => {
        this.assertObject(slot, 'Espaço de magia');
        const max = this.validateIntRange(slot.max, 0, 20, 'Máximo de espaços');
        const current = this.validateIntRange(slot.current, 0, max, 'Espaços atuais');
        return {
          level: this.validateIntRange(slot.level, 1, 9, 'Círculo'),
          current,
          max
        };
      });
    }
    if (input.spellcastingAbility !== undefined) {
      if (input.spellcastingAbility === '') {
        result.spellcastingAbility = '';
      } else {
        result.spellcastingAbility = this.validateEnum(
          input.spellcastingAbility,
          VALID_ABILITY_KEYS,
          'Atributo de conjuração'
        );
      }
    }

    return result;
  }

  public validateRollHistoryInput(
    entry: Omit<RollHistoryEntry, 'id' | 'userId' | 'username'>
  ): Omit<RollHistoryEntry, 'id' | 'userId' | 'username'> {
    this.assertObject(entry, 'Registro de rolagem');
    if (!Array.isArray(entry.rolls) || entry.rolls.length === 0 || entry.rolls.length > 100) {
      throw new ValidationError('Dados da rolagem inválidos.');
    }
    return {
      label: this.sanitizeText(entry.label, 120, 'Rótulo da rolagem', false),
      formula: this.sanitizeText(entry.formula, 160, 'Fórmula', false),
      total: this.validateIntRange(entry.total, -10000, 100000, 'Total'),
      rolls: entry.rolls.map((r) => this.validateIntRange(r, 1, 1000, 'Face do dado')),
      chosenRoll:
        entry.chosenRoll === undefined
          ? undefined
          : this.validateIntRange(entry.chosenRoll, 1, 1000, 'Dado escolhido'),
      visibility: this.validateEnum(entry.visibility, VALID_ROLL_VISIBILITIES, 'Visibilidade'),
      rollMode:
        entry.rollMode === undefined
          ? undefined
          : this.validateEnum(entry.rollMode, VALID_ROLL_MODES, 'Modo de rolagem'),
      isCritical: Boolean(entry.isCritical),
      isFumble: Boolean(entry.isFumble),
      characterName: this.sanitizeText(entry.characterName ?? '', 120, 'Personagem', true),
      timestamp: this.sanitizeText(entry.timestamp || new Date().toISOString(), 40, 'Horário', false)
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
      description: this.sanitizeText(input.description, 1000, 'Descrição do item', true),
      equipped: Boolean(input.equipped),
      armorAc:
        input.armorAc === undefined || input.armorAc === null
          ? null
          : this.validateIntRange(input.armorAc, 0, 30, 'CA da armadura/escudo')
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
        lower.startsWith('https://') ||
        lower.startsWith('file://')
      ) {
        throw new ValidationError('Caminho de áudio local inválido.');
      }
      if (/(?:^|[\\/])\.\.(?:[\\/]|$)/.test(sourceUrl)) {
        throw new ValidationError(
          'Caminho de áudio local não pode conter travessia de diretório (..).'
        );
      }
      const hasAllowedAudioExt = ALLOWED_LOCAL_AUDIO_EXTENSIONS.some((ext) => lower.endsWith(ext));
      if (!hasAllowedAudioExt) {
        throw new ValidationError(
          'Formato de áudio local inválido. Use .mp3, .ogg, .wav ou .m4a.'
        );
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

  public validateVttAssetCategory(category: unknown): VttAssetCategory {
    return this.validateEnum(category, VALID_VTT_ASSET_CATEGORIES, 'Categoria de asset VTT');
  }

  public validateVttSceneInput(input: VttSceneInput): VttSceneInput {
    this.assertObject(input, 'Dados da cena VTT');

    const campaignId = this.validateIntRange(
      input.campaignId,
      1,
      Number.MAX_SAFE_INTEGER,
      'ID da campanha'
    );
    const name = this.sanitizeText(input.name, 120, 'Nome da cena', false);
    if (name.length < 2) {
      throw new ValidationError('Nome da cena deve ter pelo menos 2 caracteres.');
    }

    const validated: VttSceneInput = {
      campaignId,
      name,
      mapImagePath: this.validateOptionalVttAssetPath(input.mapImagePath, 'Caminho do mapa'),
      mapWidth:
        input.mapWidth === undefined
          ? 1920
          : this.validateIntRange(input.mapWidth, 100, 16384, 'Largura do mapa'),
      mapHeight:
        input.mapHeight === undefined
          ? 1080
          : this.validateIntRange(input.mapHeight, 100, 16384, 'Altura do mapa'),
      gridType:
        input.gridType === undefined
          ? 'SQUARE'
          : this.validateEnum(input.gridType, VALID_VTT_GRID_TYPES, 'Tipo de grade'),
      gridSizePx:
        input.gridSizePx === undefined
          ? 64
          : this.validateIntRange(input.gridSizePx, 16, 512, 'Tamanho da célula da grade (px)'),
      gridColor:
        input.gridColor === undefined
          ? '#C5A15A'
          : this.validateHexColor(input.gridColor, 'Cor da grade'),
      gridOpacity:
        input.gridOpacity === undefined
          ? 0.35
          : this.validateFloatRange(input.gridOpacity, 0, 1, 'Opacidade da grade'),
      snapToGrid:
        input.snapToGrid === undefined
          ? true
          : this.validateBoolean(input.snapToGrid, 'Alinhar à grade'),
      cellDistanceFt:
        input.cellDistanceFt === undefined
          ? 5
          : this.validateIntRange(input.cellDistanceFt, 1, 1000, 'Distância por célula (ft)'),
      fogEnabled:
        input.fogEnabled === undefined
          ? false
          : this.validateBoolean(input.fogEnabled, 'Névoa de guerra'),
      fogDataJson: this.validateOptionalJsonString(input.fogDataJson, 'Dados da névoa de guerra'),
      drawingsJson: this.validateOptionalJsonString(input.drawingsJson, 'Dados de desenho'),
      isActive:
        input.isActive === undefined
          ? false
          : this.validateBoolean(input.isActive, 'Cena ativa')
    };

    return validated;
  }

  public validateVttSceneUpdateInput(input: VttSceneUpdateInput): VttSceneUpdateInput {
    this.assertObject(input, 'Atualização da cena VTT');
    const validated: VttSceneUpdateInput = {};

    if (input.name !== undefined) {
      const name = this.sanitizeText(input.name, 120, 'Nome da cena', false);
      if (name.length < 2) {
        throw new ValidationError('Nome da cena deve ter pelo menos 2 caracteres.');
      }
      validated.name = name;
    }
    if (input.mapImagePath !== undefined) {
      validated.mapImagePath = this.validateOptionalVttAssetPath(
        input.mapImagePath,
        'Caminho do mapa'
      );
    }
    if (input.mapWidth !== undefined) {
      validated.mapWidth = this.validateIntRange(input.mapWidth, 100, 16384, 'Largura do mapa');
    }
    if (input.mapHeight !== undefined) {
      validated.mapHeight = this.validateIntRange(input.mapHeight, 100, 16384, 'Altura do mapa');
    }
    if (input.gridType !== undefined) {
      validated.gridType = this.validateEnum(input.gridType, VALID_VTT_GRID_TYPES, 'Tipo de grade');
    }
    if (input.gridSizePx !== undefined) {
      validated.gridSizePx = this.validateIntRange(
        input.gridSizePx,
        16,
        512,
        'Tamanho da célula da grade (px)'
      );
    }
    if (input.gridColor !== undefined) {
      validated.gridColor = this.validateHexColor(input.gridColor, 'Cor da grade');
    }
    if (input.gridOpacity !== undefined) {
      validated.gridOpacity = this.validateFloatRange(input.gridOpacity, 0, 1, 'Opacidade da grade');
    }
    if (input.snapToGrid !== undefined) {
      validated.snapToGrid = this.validateBoolean(input.snapToGrid, 'Alinhar à grade');
    }
    if (input.cellDistanceFt !== undefined) {
      validated.cellDistanceFt = this.validateIntRange(
        input.cellDistanceFt,
        1,
        1000,
        'Distância por célula (ft)'
      );
    }
    if (input.fogEnabled !== undefined) {
      validated.fogEnabled = this.validateBoolean(input.fogEnabled, 'Névoa de guerra');
    }
    if (input.fogDataJson !== undefined) {
      validated.fogDataJson = this.validateOptionalJsonString(
        input.fogDataJson,
        'Dados da névoa de guerra'
      );
    }
    if (input.drawingsJson !== undefined) {
      validated.drawingsJson = this.validateOptionalJsonString(
        input.drawingsJson,
        'Dados de desenho'
      );
    }
    if (input.isActive !== undefined) {
      validated.isActive = this.validateBoolean(input.isActive, 'Cena ativa');
    }

    if (Object.keys(validated).length === 0) {
      throw new ValidationError('Nenhum campo válido informado para atualizar a cena.');
    }

    return validated;
  }

  public validateVttTokenInput(input: VttTokenInput): VttTokenInput {
    this.assertObject(input, 'Dados do token VTT');

    const sceneId = this.validateIntRange(input.sceneId, 1, Number.MAX_SAFE_INTEGER, 'ID da cena');
    const name = this.sanitizeText(input.name, 120, 'Nome do token', false);
    const tokenType =
      input.tokenType === undefined
        ? 'PROP'
        : this.validateEnum(input.tokenType, VALID_VTT_TOKEN_TYPES, 'Tipo de token');

    const referenceId =
      input.referenceId === undefined || input.referenceId === null
        ? null
        : this.validateIntRange(
            input.referenceId,
            1,
            Number.MAX_SAFE_INTEGER,
            'ID de referência do token'
          );

    const hpMax =
      input.hpMax === undefined || input.hpMax === null
        ? null
        : this.validateIntRange(input.hpMax, 1, 99999, 'PV Máximo do token');

    const hpCurrent =
      input.hpCurrent === undefined || input.hpCurrent === null
        ? null
        : this.validateIntRange(input.hpCurrent, 0, 99999, 'PV Atual do token');

    return {
      sceneId,
      name,
      tokenType,
      referenceId,
      imagePath: this.validateOptionalVttAssetPath(input.imagePath, 'Imagem do token'),
      x:
        input.x === undefined
          ? 128
          : this.validateFiniteFloatRange(input.x, -50000, 50000, 'Posição X do token'),
      y:
        input.y === undefined
          ? 128
          : this.validateFiniteFloatRange(input.y, -50000, 50000, 'Posição Y do token'),
      sizeCells:
        input.sizeCells === undefined
          ? 1
          : this.validateIntRange(input.sizeCells, 1, 8, 'Tamanho do token (células)'),
      rotation:
        input.rotation === undefined
          ? 0
          : this.validateFiniteFloatRange(input.rotation, -360, 360, 'Rotação do token'),
      ringColor:
        input.ringColor === undefined
          ? '#C5A15A'
          : this.validateHexColor(input.ringColor, 'Cor do aro do token'),
      isHidden:
        input.isHidden === undefined
          ? false
          : this.validateBoolean(input.isHidden, 'Token oculto'),
      hpCurrent,
      hpMax
    };
  }

  public validateVttTokenUpdateInput(input: VttTokenUpdateInput): VttTokenUpdateInput {
    this.assertObject(input, 'Atualização do token VTT');
    const validated: VttTokenUpdateInput = {};

    if (input.name !== undefined) {
      validated.name = this.sanitizeText(input.name, 120, 'Nome do token', false);
    }
    if (input.tokenType !== undefined) {
      validated.tokenType = this.validateEnum(
        input.tokenType,
        VALID_VTT_TOKEN_TYPES,
        'Tipo de token'
      );
    }
    if (input.referenceId !== undefined) {
      validated.referenceId =
        input.referenceId === null
          ? null
          : this.validateIntRange(
              input.referenceId,
              1,
              Number.MAX_SAFE_INTEGER,
              'ID de referência do token'
            );
    }
    if (input.imagePath !== undefined) {
      validated.imagePath = this.validateOptionalVttAssetPath(input.imagePath, 'Imagem do token');
    }
    if (input.x !== undefined) {
      validated.x = this.validateFiniteFloatRange(input.x, -50000, 50000, 'Posição X do token');
    }
    if (input.y !== undefined) {
      validated.y = this.validateFiniteFloatRange(input.y, -50000, 50000, 'Posição Y do token');
    }
    if (input.sizeCells !== undefined) {
      validated.sizeCells = this.validateIntRange(
        input.sizeCells,
        1,
        8,
        'Tamanho do token (células)'
      );
    }
    if (input.rotation !== undefined) {
      validated.rotation = this.validateFiniteFloatRange(
        input.rotation,
        -360,
        360,
        'Rotação do token'
      );
    }
    if (input.ringColor !== undefined) {
      validated.ringColor = this.validateHexColor(input.ringColor, 'Cor do aro do token');
    }
    if (input.isHidden !== undefined) {
      validated.isHidden = this.validateBoolean(input.isHidden, 'Token oculto');
    }
    if (input.hpCurrent !== undefined) {
      validated.hpCurrent =
        input.hpCurrent === null
          ? null
          : this.validateIntRange(input.hpCurrent, 0, 99999, 'PV Atual do token');
    }
    if (input.hpMax !== undefined) {
      validated.hpMax =
        input.hpMax === null
          ? null
          : this.validateIntRange(input.hpMax, 1, 99999, 'PV Máximo do token');
    }

    if (Object.keys(validated).length === 0) {
      throw new ValidationError('Nenhum campo válido informado para atualizar o token.');
    }

    return validated;
  }

  public validateApiResetScope(scope: unknown): ApiResetScope {
    return this.validateEnum(scope, VALID_API_RESET_SCOPES, 'Escopo de limpeza da API');
  }

  public validateWhatsAppProvider(provider: unknown): WhatsAppProvider {
    return this.validateEnum(provider, VALID_WHATSAPP_PROVIDERS, 'Provedor WhatsApp');
  }

  public validateWhatsAppApiUrl(rawUrl: unknown): string {
    const cleanUrl = this.sanitizeText(rawUrl, 300, 'URL da API WhatsApp', true);
    if (!cleanUrl) {
      return '';
    }

    let parsed: URL;
    try {
      parsed = new URL(cleanUrl);
    } catch {
      throw new ValidationError('URL da API WhatsApp inválida.');
    }

    if (parsed.protocol !== 'https:') {
      throw new ValidationError(
        'URL da API WhatsApp deve utilizar exclusivamente o protocolo seguro https://.'
      );
    }

    const hostname = parsed.hostname.toLowerCase();
    if (this.isPrivateOrLoopbackHost(hostname)) {
      throw new ValidationError(
        'URL da API WhatsApp não pode apontar para endereços locais ou redes privadas.'
      );
    }

    const isAllowedHost = (ALLOWED_WHATSAPP_API_HOSTS as readonly string[]).includes(hostname);
    if (!isAllowedHost) {
      throw new ValidationError(
        `Host não autorizado para API WhatsApp (${hostname}). Permitido: ${ALLOWED_WHATSAPP_API_HOSTS.join(', ')}.`
      );
    }

    return parsed.toString().replace(/\/+$/, '');
  }

  public validateCoinAmount(value: unknown, fieldName: string): number {
    return this.validateIntRange(value, 0, 1_000_000_000, fieldName);
  }

  public validateSystemSchemaId(value: unknown, fieldName = 'ID do sistema'): string {
    const raw = this.sanitizeText(value, 80, fieldName, false).toLowerCase();
    if (!SYSTEM_SLUG_REGEX.test(raw)) {
      throw new ValidationError(
        `${fieldName} inválido. Use entre 2 e 79 caracteres (letras minúsculas, números, "-" ou "_").`
      );
    }
    return raw;
  }

  public validateSafeFormulaExpression(value: unknown, fieldName = 'Expressão de fórmula'): string {
    const clean = this.sanitizeText(value, 160, fieldName, false);
    if (!SAFE_FORMULA_REGEX.test(clean)) {
      throw new ValidationError(
        `${fieldName} contém caracteres não permitidos. Use apenas identificadores, números e operadores (+ - * / ( ) , .).`
      );
    }
    const lower = clean.toLowerCase();
    for (const forbidden of ['eval', 'function', 'process', 'require', 'import', 'global', 'window', 'constructor', 'prototype', '__proto__']) {
      if (new RegExp(`\\b${forbidden}\\b`).test(lower)) {
        throw new ValidationError(`${fieldName} contém termo reservado proibido (${forbidden}).`);
      }
    }
    return clean;
  }

  public validateSystemSchemaInput(input: unknown): SystemSchemaInput {
    this.assertObject(input, 'Esquema de sistema (SystemSchema)');
    const raw = input as Record<string, unknown>;

    const id = this.validateSystemSchemaId(raw.id, 'ID do sistema');
    const name = this.sanitizeText(raw.name, 120, 'Nome do sistema', false);
    const version = this.sanitizeText(raw.version ?? '1.0', 40, 'Versão do sistema', false);

    if (!Array.isArray(raw.attributes) || raw.attributes.length === 0 || raw.attributes.length > 32) {
      throw new ValidationError('attributes deve ser uma lista com 1 a 32 atributos.');
    }

    const attrIds = new Set<string>();
    const attributes: SystemAttributeDef[] = raw.attributes.map((item, idx) => {
      this.assertObject(item, `Atributo #${idx + 1}`);
      const a = item as Record<string, unknown>;
      const attrId = this.validateSystemSchemaId(a.id, `ID do atributo #${idx + 1}`);
      if (attrIds.has(attrId)) {
        throw new ValidationError(`ID de atributo duplicado: ${attrId}.`);
      }
      attrIds.add(attrId);
      const min = this.validateIntRange(a.min ?? 0, -100, 1000, `Valor mínimo de ${attrId}`);
      const max = this.validateIntRange(a.max ?? 20, min, 10000, `Valor máximo de ${attrId}`);
      const defaultValue = this.validateIntRange(
        a.defaultValue ?? min,
        min,
        max,
        `Valor padrão de ${attrId}`
      );
      const def: SystemAttributeDef = {
        id: attrId,
        label: this.sanitizeText(a.label, 60, `Nome do atributo ${attrId}`, false),
        shortLabel: this.sanitizeText(a.shortLabel, 12, `Sigla do atributo ${attrId}`, false),
        min,
        max,
        defaultValue
      };
      if (a.modifierFormula !== undefined && String(a.modifierFormula).trim() !== '') {
        def.modifierFormula = this.validateSafeFormulaExpression(
          a.modifierFormula,
          `Fórmula de modificador de ${attrId}`
        );
      }
      return def;
    });

    const savingThrows: SystemSavingThrowDef[] = this.validateAttrLinkedList(
      raw.savingThrows ?? [],
      attrIds,
      'Salvaguarda',
      32
    );
    const skills: SystemSkillDef[] = this.validateAttrLinkedList(
      raw.skills ?? [],
      attrIds,
      'Perícia',
      80
    );

    if (!Array.isArray(raw.resources) || raw.resources.length > 32) {
      throw new ValidationError('resources deve ser uma lista com até 32 recursos.');
    }
    const resourceIds = new Set<string>();
    const resources: SystemResourceDef[] = raw.resources.map((item, idx) => {
      this.assertObject(item, `Recurso #${idx + 1}`);
      const r = item as Record<string, unknown>;
      const resId = this.validateSystemSchemaId(r.id, `ID do recurso #${idx + 1}`);
      if (resourceIds.has(resId)) {
        throw new ValidationError(`ID de recurso duplicado: ${resId}.`);
      }
      resourceIds.add(resId);
      const min = this.validateIntRange(r.min ?? 0, -1000, 999999, `Mínimo de ${resId}`);
      const max = this.validateIntRange(r.max ?? 999, min, 99999999, `Máximo de ${resId}`);
      const defaultMax = this.validateIntRange(
        r.defaultMax ?? Math.min(max, Math.max(min, 10)),
        min,
        max,
        `Máximo padrão de ${resId}`
      );
      const res: SystemResourceDef = {
        id: resId,
        label: this.sanitizeText(r.label, 60, `Nome do recurso ${resId}`, false),
        shortLabel: this.sanitizeText(r.shortLabel, 12, `Sigla do recurso ${resId}`, false),
        defaultMax,
        min,
        max
      };
      if (r.recharge !== undefined && r.recharge !== null && String(r.recharge).trim() !== '') {
        res.recharge = this.validateEnum(
          r.recharge,
          VALID_RESOURCE_RECHARGES,
          `Recarga do recurso ${resId}`
        );
      }
      return res;
    });

    if (!Array.isArray(raw.formulas) || raw.formulas.length > 40) {
      throw new ValidationError('formulas deve ser uma lista com até 40 fórmulas.');
    }
    const formulaKeys = new Set<string>();
    const formulas: SystemFormulaDef[] = raw.formulas.map((item, idx) => {
      this.assertObject(item, `Fórmula #${idx + 1}`);
      const f = item as Record<string, unknown>;
      const key = this.validateSystemSchemaId(f.key, `Chave da fórmula #${idx + 1}`);
      if (formulaKeys.has(key)) {
        throw new ValidationError(`Chave de fórmula duplicada: ${key}.`);
      }
      formulaKeys.add(key);
      return {
        key,
        label: this.sanitizeText(f.label, 80, `Rótulo da fórmula ${key}`, false),
        expression: this.validateSafeFormulaExpression(f.expression, `Expressão de ${key}`)
      };
    });

    return {
      id,
      name,
      version,
      attributes,
      savingThrows,
      skills,
      resources,
      formulas
    };
  }

  public validatePluginManifest(input: unknown): {
    id: string;
    name: string;
    version: string;
    author: string;
    description: string;
    type: PluginManifestType;
    systemSchema?: SystemSchemaInput;
    items: Record<string, unknown>[];
  } {
    this.assertObject(input, 'Manifesto do plugin');
    const raw = input as Record<string, unknown>;
    const id = this.validateSystemSchemaId(raw.id, 'ID do plugin');
    const name = this.sanitizeText(raw.name, 120, 'Nome do plugin', false);
    const version = this.sanitizeText(raw.version ?? '1.0.0', 40, 'Versão do plugin', false);
    const author = this.sanitizeText(raw.author ?? 'Comunidade', 80, 'Autor do plugin', true) || 'Comunidade';
    const description = this.sanitizeText(raw.description ?? '', 500, 'Descrição do plugin', true);
    const type = this.validateEnum(raw.type, VALID_PLUGIN_TYPES, 'Tipo do plugin');

    if (type === 'system_schema') {
      const schemaPayload = raw.system ?? raw.data ?? raw.schema;
      const systemSchema = this.validateSystemSchemaInput(schemaPayload);
      return {
        id,
        name,
        version,
        author,
        description,
        type,
        systemSchema,
        items: []
      };
    }

    if (!Array.isArray(raw.items) || raw.items.length === 0 || raw.items.length > 500) {
      throw new ValidationError(`Plugin do tipo "${type}" deve conter entre 1 e 500 itens em "items".`);
    }

    const items = raw.items.map((entry, idx) => {
      this.assertObject(entry, `Item #${idx + 1} do plugin ${id}`);
      return entry as Record<string, unknown>;
    });

    return {
      id,
      name,
      version,
      author,
      description,
      type,
      items
    };
  }

  private validateAttrLinkedList(
    rawList: unknown,
    validAttrIds: Set<string>,
    label: string,
    maxCount: number
  ): Array<{ id: string; label: string; attributeId: string }> {
    if (!Array.isArray(rawList) || rawList.length > maxCount) {
      throw new ValidationError(`${label}s deve ser uma lista com até ${maxCount} itens.`);
    }
    const seen = new Set<string>();
    return rawList.map((item, idx) => {
      this.assertObject(item, `${label} #${idx + 1}`);
      const obj = item as Record<string, unknown>;
      const id = this.validateSystemSchemaId(obj.id, `ID de ${label} #${idx + 1}`);
      if (seen.has(id)) {
        throw new ValidationError(`ID duplicado em ${label}: ${id}.`);
      }
      seen.add(id);
      const attrId = this.validateSystemSchemaId(obj.attributeId, `attributeId de ${label} ${id}`);
      if (!validAttrIds.has(attrId)) {
        throw new ValidationError(
          `${label} "${id}" referencia atributo inexistente: "${attrId}".`
        );
      }
      return {
        id,
        label: this.sanitizeText(obj.label, 60, `Nome de ${label} ${id}`, false),
        attributeId: attrId
      };
    });
  }

  public validateApiIntegrationsUpdateInput(input: unknown): ApiIntegrationsUpdateInput {
    this.assertObject(input, 'Configuração de integrações de API');
    const raw = input as Record<string, unknown>;
    const validated: ApiIntegrationsUpdateInput = {};

    if (raw.freesoundApiKey !== undefined) {
      const cleanKey = this.sanitizeText(
        raw.freesoundApiKey,
        300,
        'Chave da Freesound API',
        true
      );
      if (cleanKey && !cleanKey.includes('****')) {
        validated.freesoundApiKey = cleanKey;
      }
    }

    if (raw.translationContactEmail !== undefined) {
      const cleanEmail = this.sanitizeText(
        raw.translationContactEmail,
        160,
        'E-mail de contato MyMemory',
        true
      );
      validated.translationContactEmail = cleanEmail ? this.validateEmail(cleanEmail) : '';
    }

    if (raw.whatsapp !== undefined) {
      this.assertObject(raw.whatsapp, 'Configuração WhatsApp');
      const rawWa = raw.whatsapp as Record<string, unknown>;
      const waValidated: Partial<WhatsAppConfig> = {};

      if (rawWa.provider !== undefined) {
        waValidated.provider = this.validateWhatsAppProvider(rawWa.provider);
      }

      if (rawWa.apiUrl !== undefined) {
        waValidated.apiUrl = this.validateWhatsAppApiUrl(rawWa.apiUrl);
      }

      if (Object.keys(waValidated).length > 0) {
        validated.whatsapp = waValidated;
      }
    }

    return validated;
  }

  private isPrivateOrLoopbackHost(hostname: string): boolean {
    const clean = hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (
      clean === 'localhost' ||
      clean === '::1' ||
      clean === '0.0.0.0' ||
      clean.endsWith('.local') ||
      clean.startsWith('fc') ||
      clean.startsWith('fd') ||
      clean.startsWith('fe80:')
    ) {
      return true;
    }

    const ipv4Match = clean.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4Match) {
      const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
      if (a === 10 || a === 127 || a === 0) {
        return true;
      }
      if (a === 172 && b >= 16 && b <= 31) {
        return true;
      }
      if (a === 192 && b === 168) {
        return true;
      }
      if (a === 169 && b === 254) {
        return true;
      }
    }

    return false;
  }

  private validateOptionalVttAssetPath(value: unknown, fieldName: string): string | null {
    if (value === undefined || value === null) {
      return null;
    }

    const sanitized = this.sanitizeText(value, 500, fieldName, true);
    if (sanitized.length === 0) {
      return null;
    }

    const lower = sanitized.toLowerCase();
    if (
      lower.startsWith('javascript:') ||
      lower.startsWith('data:') ||
      lower.startsWith('vbscript:') ||
      lower.startsWith('http://') ||
      lower.startsWith('https://') ||
      lower.startsWith('file://')
    ) {
      throw new ValidationError(`${fieldName} deve ser um caminho de arquivo local autorizado.`);
    }

    if (/(?:^|[\\/])\.\.(?:[\\/]|$)/.test(sanitized)) {
      throw new ValidationError(`${fieldName} não pode conter sequências de travessia de diretório (..).`);
    }

    const hasAllowedExt = ALLOWED_VTT_IMAGE_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!hasAllowedExt) {
      throw new ValidationError(
        `${fieldName} deve apontar para uma imagem válida (.png, .jpg, .jpeg ou .webp).`
      );
    }

    return sanitized;
  }

  private validateHexColor(value: unknown, fieldName: string): string {
    const sanitized = this.sanitizeText(value, 20, fieldName, false);
    if (!HEX_COLOR_REGEX.test(sanitized)) {
      throw new ValidationError(`${fieldName} deve ser uma cor hexadecimal válida (ex.: #C5A15A).`);
    }
    return sanitized.toUpperCase();
  }

  private validateOptionalJsonString(value: unknown, fieldName: string): string | null {
    if (value === undefined || value === null) {
      return null;
    }
    if (typeof value !== 'string') {
      throw new ValidationError(`${fieldName} deve ser uma string JSON válida.`);
    }
    const cleaned = value.replace(CONTROL_CHARS_REGEX, '').trim();
    if (cleaned.length === 0) {
      return null;
    }
    if (cleaned.length > 500000) {
      throw new ValidationError(`${fieldName} excede o tamanho máximo permitido.`);
    }
    try {
      JSON.parse(cleaned);
    } catch {
      throw new ValidationError(`${fieldName} não contém JSON válido.`);
    }
    return cleaned;
  }

  private validateBoolean(value: unknown, fieldName: string): boolean {
    if (typeof value !== 'boolean') {
      throw new ValidationError(`${fieldName} deve ser um valor booleano.`);
    }
    return value;
  }

  private validateFiniteFloatRange(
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
