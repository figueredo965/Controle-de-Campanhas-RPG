export type UserRole = 'DM' | 'PLAYER';
export type CampaignStatus = 'PLANEJAMENTO' | 'ATIVA' | 'PAUSADA' | 'CONCLUIDA';
export type SessionStatus = 'AGENDADA' | 'CONCLUIDA';
export type EntityType = 'MONSTER' | 'NPC';
export type DndSearchCategory =
  | 'monsters'
  | 'spells'
  | 'equipment'
  | 'races'
  | 'classes'
  | 'features';
export type WhatsAppProvider = 'callmebot' | 'link_only';

export interface IpcResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface UserDTO {
  id: number;
  username: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface LoginInput {
  identifier: string;
  password: string;
}

export interface RegisterInput {
  username: string;
  email: string;
  password: string;
  role: UserRole;
}

export interface AuthSession {
  user: UserDTO;
  token: string;
}

export interface CampaignDTO {
  id: number;
  userId: number;
  name: string;
  description: string;
  systemId?: string | null;
  systemVersion: string;
  status: CampaignStatus;
  nextSessionAt: string | null;
  playerCount?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface CampaignInput {
  name: string;
  description: string;
  systemId?: string | null;
  systemVersion: string;
  status: CampaignStatus;
  nextSessionAt: string | null;
}

export interface PlayerDTO {
  id: number;
  userId: number | null;
  name: string;
  whatsappPhone: string;
  callmebotApiKey?: string | null;
  hasCallMeBotKey?: boolean;
  email: string;
  notes: string;
  createdAt: string;
}

export interface PlayerInput {
  name: string;
  whatsappPhone: string;
  callmebotApiKey?: string | null;
  email: string;
  notes: string;
}

export interface CampaignPlayerDTO {
  id: number;
  campaignId: number;
  playerId: number;
  playerName: string;
  whatsappPhone: string;
  callmebotApiKey?: string | null;
  hasCallMeBotKey?: boolean;
  email: string;
  isActive: boolean;
  joinedAt: string;
}

export interface CharacterCoins {
  pp: number;
  gp: number;
  ep: number;
  sp: number;
  cp: number;
}

export interface CharacterSpellEntry {
  id: string;
  name: string;
  level: number;
  school?: string;
  castingTime?: string;
  range?: string;
  duration?: string;
  concentration?: boolean;
  ritual?: boolean;
  prepared?: boolean;
  description?: string;
}

export interface CharacterSpellSlotEntry {
  level: number;
  current: number;
  max: number;
}

export interface RollHistoryEntry {
  id: string;
  label: string;
  formula: string;
  total: number;
  rolls: number[];
  chosenRoll?: number;
  visibility: RollVisibility;
  rollMode?: RollMode;
  isCritical?: boolean;
  isFumble?: boolean;
  userId?: number;
  username?: string;
  characterName?: string;
  timestamp: string;
}

export interface InventoryItemDTO {
  id: number;
  characterId: number;
  name: string;
  quantity: number;
  weight: number;
  category: string;
  description: string;
  equipped?: boolean;
  armorAc?: number | null;
}

export interface InventoryItemInput {
  characterId: number;
  name: string;
  quantity: number;
  weight: number;
  category: string;
  description: string;
  equipped?: boolean;
  armorAc?: number | null;
}

export type CharacterType = 'pc' | 'npc';
export type RollVisibility = 'public' | 'gm';
export type RollMode = 'advantage' | 'normal' | 'disadvantage';
export type CharacterVisibility = 'private_gm' | 'shared_players';
export type AbilityKey =
  | 'strength'
  | 'dexterity'
  | 'constitution'
  | 'intelligence'
  | 'wisdom'
  | 'charisma';
export type SkillProficiencyLevel = 'none' | 'proficient' | 'expertise';

export interface CharacterClassEntry {
  name: string;
  subclass?: string;
  level: number;
  hitDie?: string;
}

export interface CharacterSaveEntry {
  ability: AbilityKey;
  proficient: boolean;
  bonus?: number;
}

export interface CharacterSkillEntry {
  id: string;
  label: string;
  ability: AbilityKey;
  proficiency: SkillProficiencyLevel;
  bonus?: number;
}

export interface CharacterAttackEntry {
  id: string;
  name: string;
  ability: AbilityKey;
  proficient: boolean;
  range?: string;
  magicBonus?: number;
  critRange?: number;
  damageDice: string;
  damageType: string;
  critDamage?: string;
  saveAbility?: AbilityKey | '';
  saveDc?: number | null;
  saveEffect?: string;
  weaponMastery?: string;
  description?: string;
}

export interface CharacterGlobalDamageModEntry {
  id: string;
  name: string;
  formula: string;
  damageType?: string;
  active: boolean;
}

export interface CharacterResourceEntry {
  id: string;
  name: string;
  current: number;
  max: number;
  recharge: 'short_rest' | 'long_rest' | 'session' | 'manual';
  notes?: string;
}

export interface CharacterDamageResistanceEntry {
  id: string;
  damageType: string;
  kind: 'resistance' | 'immunity' | 'vulnerability' | 'reduction';
  value?: number;
  active: boolean;
}

export interface CharacterQuestEntry {
  id: string;
  title: string;
  status: 'active' | 'done' | 'failed';
  notes?: string;
}

export interface CharacterTitleEntry {
  id: string;
  title: string;
  source?: string;
}

export interface CharacterRelationshipEntry {
  id: string;
  targetName: string;
  relation: string;
  notes?: string;
}

export interface CharacterCustomTabEntry {
  id: string;
  title: string;
  content: string;
}

export interface CharacterExtendedFields {
  characterType?: CharacterType;
  raceSpecies?: string;
  subrace?: string;
  creatureType?: string;
  classes?: CharacterClassEntry[];
  backgroundAscendant?: string;
  alignment?: string;
  inspiration?: boolean;
  hpTemp?: number;
  hitDiceTotal?: number;
  hitDiceCurrent?: number;
  hitDieType?: string;
  deathSavesSuccess?: number;
  deathSavesFail?: number;
  damageResistances?: CharacterDamageResistanceEntry[];
  initiativeBonus?: number;
  speed?: string;
  passivePerception?: number;
  rollVisibility?: RollVisibility;
  rollMode?: RollMode;
  attributes?: Record<string, number>;
  savingThrows?: CharacterSaveEntry[];
  skills?: CharacterSkillEntry[];
  proficienciesLanguages?: string[];
  attacksSpells?: CharacterAttackEntry[];
  globalDamageModifiers?: CharacterGlobalDamageModEntry[];
  featuresResources?: CharacterResourceEntry[];
  personalityTraits?: string;
  ideals?: string;
  bonds?: string;
  flaws?: string;
  questsTasks?: CharacterQuestEntry[];
  customTabs?: CharacterCustomTabEntry[];
  lore?: string;
  titles?: CharacterTitleEntry[];
  gallery?: string[];
  relationships?: CharacterRelationshipEntry[];
  visibility?: CharacterVisibility;
  coins?: CharacterCoins;
  carryMultiplier?: number;
  spells?: CharacterSpellEntry[];
  spellSlots?: CharacterSpellSlotEntry[];
  spellcastingAbility?: AbilityKey | '';
}

export interface CharacterDTO extends CharacterExtendedFields {
  id: number;
  campaignId: number;
  playerId: number;
  playerName?: string;
  campaignName?: string;
  name: string;
  race: string;
  characterClass: string;
  level: number;
  hpCurrent: number;
  hpMax: number;
  armorClass: number;
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
  xp: number;
  notes: string;
  items?: InventoryItemDTO[];
  createdAt: string;
}

export interface CharacterInput extends CharacterExtendedFields {
  campaignId: number;
  playerId: number;
  name: string;
  race: string;
  characterClass: string;
  level: number;
  hpCurrent: number;
  hpMax: number;
  armorClass: number;
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
  xp: number;
  notes: string;
}

export interface SessionDTO {
  id: number;
  campaignId: number;
  sessionNumber: number;
  status: SessionStatus;
  sessionDate: string;
  summary: string;
  xpDistributed: number;
  nextSessionDate: string | null;
  reminderSent: boolean;
  rollHistory?: RollHistoryEntry[];
  createdAt: string;
}

export interface SessionInput {
  campaignId: number;
  sessionNumber: number;
  status?: SessionStatus;
  sessionDate: string;
  summary: string;
  xpDistributed: number;
  nextSessionDate: string | null;
  applyXpToCharacters?: boolean;
}

export interface MonsterNpcDTO {
  id: number;
  campaignId: number;
  name: string;
  entityType: EntityType;
  size: string;
  creatureType: string;
  alignment: string;
  armorClass: number;
  hitPoints: number;
  hitDice: string;
  speed: string;
  challengeRating: string;
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
  actionsSummary: string;
  notes: string;
  createdAt: string;
}

export interface MonsterNpcInput {
  campaignId: number;
  name: string;
  entityType: EntityType;
  size: string;
  creatureType: string;
  alignment: string;
  armorClass: number;
  hitPoints: number;
  hitDice: string;
  speed: string;
  challengeRating: string;
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
  actionsSummary: string;
  notes: string;
}

export interface DndApiSearchResult {
  category: DndSearchCategory;
  index: string;
  name: string;
  summary: string;
  rawDetails: Record<string, unknown>;
}

export interface TranslationResult {
  originalText: string;
  translatedText: string;
  sourceLang: string;
  targetLang: string;
  provider: string;
}

export interface WhatsAppConfig {
  provider: WhatsAppProvider;
  apiUrl: string;
}

export interface WhatsAppSendResult {
  playerId: number;
  playerName: string;
  phone: string;
  status: 'SENT' | 'FALLBACK' | 'LINK_GENERATED' | 'FAILED';
  provider: WhatsAppProvider;
  providerUsed?: 'CALLMEBOT' | 'WA_ME_FALLBACK';
  detail: string;
  waMeUrl: string;
  fallbackUrl?: string;
}

export interface NotificationLogDTO {
  id: number;
  campaignId: number;
  playerId: number | null;
  playerName?: string;
  sessionId: number | null;
  channel: string;
  recipientPhone: string;
  message: string;
  status: string;
  responseInfo: string;
  sentAt: string;
}

export interface AdventureAtmosphereDTO {
  locationName: string;
  temperatureC: number;
  windSpeedKmh: number;
  weatherCode: number;
  weatherDescriptionPt: string;
  rpgHook: string;
  fetchedAt: string;
}

export interface CurrencyConversionDTO {
  pp: number;
  gp: number;
  ep: number;
  sp: number;
  cp: number;
  totalCopper: number;
  totalGold: number;
}

export type AudioChannel = 'bgm' | 'ambience' | 'sfx';
export type AudioSourceType = 'local' | 'freesound';

export interface CampaignAudioTrackDTO {
  id: number;
  campaignId: number;
  title: string;
  channel: AudioChannel;
  sourceType: AudioSourceType;
  sourceUrl: string;
  defaultVolume: number;
  authorName?: string | null;
  license?: string | null;
  createdAt: string;
}

export interface CampaignAudioTrackInput {
  campaignId: number;
  title: string;
  channel: AudioChannel;
  sourceType: AudioSourceType;
  sourceUrl: string;
  defaultVolume?: number;
  authorName?: string | null;
  license?: string | null;
}

export interface FreesoundResultDTO {
  id: number;
  name: string;
  duration: number;
  tags: string[];
  previewMp3: string;
  previewOgg: string;
  license: string;
  username: string;
}

export interface LocalAudioFileSelection {
  title: string;
  filePath: string;
}

export type VttGridType = 'SQUARE' | 'HEX' | 'NONE';
export type VttTokenType = 'CHARACTER' | 'MONSTER' | 'NPC' | 'PROP';
export type VttToolMode =
  | 'SELECT'
  | 'PAN'
  | 'RULER'
  | 'DRAW'
  | 'AREA'
  | 'FOG_REVEAL'
  | 'FOG_HIDE'
  | 'PING';
export type VttAssetCategory = 'maps' | 'tokens';

export interface VttSceneDTO {
  id: number;
  campaignId: number;
  name: string;
  mapImagePath: string | null;
  mapWidth: number;
  mapHeight: number;
  gridType: VttGridType;
  gridSizePx: number;
  gridColor: string;
  gridOpacity: number;
  snapToGrid: boolean;
  cellDistanceFt: number;
  fogEnabled: boolean;
  fogDataJson: string | null;
  drawingsJson: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface VttSceneInput {
  campaignId: number;
  name: string;
  mapImagePath?: string | null;
  mapWidth?: number;
  mapHeight?: number;
  gridType?: VttGridType;
  gridSizePx?: number;
  gridColor?: string;
  gridOpacity?: number;
  snapToGrid?: boolean;
  cellDistanceFt?: number;
  fogEnabled?: boolean;
  fogDataJson?: string | null;
  drawingsJson?: string | null;
  isActive?: boolean;
}

export type VttSceneUpdateInput = Partial<Omit<VttSceneInput, 'campaignId'>>;

export interface VttTokenDTO {
  id: number;
  sceneId: number;
  name: string;
  tokenType: VttTokenType;
  referenceId: number | null;
  imagePath: string | null;
  x: number;
  y: number;
  sizeCells: number;
  rotation: number;
  ringColor: string;
  isHidden: boolean;
  hpCurrent: number | null;
  hpMax: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface VttTokenInput {
  sceneId: number;
  name: string;
  tokenType?: VttTokenType;
  referenceId?: number | null;
  imagePath?: string | null;
  x?: number;
  y?: number;
  sizeCells?: number;
  rotation?: number;
  ringColor?: string;
  isHidden?: boolean;
  hpCurrent?: number | null;
  hpMax?: number | null;
}

export type VttTokenUpdateInput = Partial<Omit<VttTokenInput, 'sceneId'>>;

export interface VttAssetImportResult {
  category: VttAssetCategory;
  fileName: string;
  storedPath: string;
}

export type ApiConfigSource = 'app' | 'env' | 'none';
export type ApiResetScope = 'all' | 'freesound' | 'whatsapp' | 'translation';

export interface FreesoundIntegrationConfigDTO {
  configured: boolean;
  maskedApiKey: string;
  source: ApiConfigSource;
}

export interface WhatsAppIntegrationConfigDTO {
  provider: WhatsAppProvider;
  apiUrl: string;
  source: ApiConfigSource;
}

export interface TranslationIntegrationConfigDTO {
  contactEmail: string;
  source: ApiConfigSource;
}

export interface ApiIntegrationsConfigDTO {
  encryptionProtected: boolean;
  freesound: FreesoundIntegrationConfigDTO;
  whatsapp: WhatsAppIntegrationConfigDTO;
  translation: TranslationIntegrationConfigDTO;
}

export interface ApiIntegrationsUpdateInput {
  freesoundApiKey?: string;
  whatsapp?: Partial<WhatsAppConfig>;
  translationContactEmail?: string;
}

// ============================================================
// Sprint 2 — Motor Multi-Sistema (SystemSchema) & Plugins JSON
// ============================================================

export type SystemSchemaSource = 'builtin' | 'custom' | 'plugin';

export interface SystemAttributeDef {
  id: string;
  label: string;
  shortLabel: string;
  min: number;
  max: number;
  defaultValue: number;
  modifierFormula?: string;
}

export interface SystemSavingThrowDef {
  id: string;
  label: string;
  attributeId: string;
}

export interface SystemSkillDef {
  id: string;
  label: string;
  attributeId: string;
}

export interface SystemResourceDef {
  id: string;
  label: string;
  shortLabel: string;
  defaultMax: number;
  min: number;
  max: number;
  recharge?: 'short_rest' | 'long_rest' | 'session' | 'manual';
}

export interface SystemFormulaDef {
  key: string;
  label: string;
  expression: string;
}

export interface SystemSchemaInput {
  id: string;
  name: string;
  version: string;
  attributes: SystemAttributeDef[];
  savingThrows: SystemSavingThrowDef[];
  skills: SystemSkillDef[];
  resources: SystemResourceDef[];
  formulas: SystemFormulaDef[];
}

export interface SystemSchemaDTO extends SystemSchemaInput {
  userId?: number | null;
  isBuiltIn: boolean;
  source: SystemSchemaSource;
  createdAt?: string;
  updatedAt?: string;
}

export type PluginManifestType =
  | 'system_schema'
  | 'bestiary'
  | 'handout_template'
  | 'map_template'
  | 'random_table';

export interface LoadedPluginDTO {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  type: PluginManifestType;
  fileName: string;
  systemSchemaId?: string;
  itemCount: number;
}

export interface PluginLoadErrorDTO {
  fileName: string;
  error: string;
}

export interface PluginCatalogDTO {
  pluginsDir: string;
  plugins: LoadedPluginDTO[];
  errors: PluginLoadErrorDTO[];
}
