import {
  AdventureAtmosphereDTO,
  ApiIntegrationsConfigDTO,
  ApiIntegrationsUpdateInput,
  ApiResetScope,
  AuthSession,
  CampaignAudioTrackDTO,
  CampaignAudioTrackInput,
  CampaignDTO,
  CampaignInput,
  CampaignPlayerDTO,
  CharacterDTO,
  CharacterInput,
  CurrencyConversionDTO,
  DndApiSearchResult,
  DndSearchCategory,
  FreesoundResultDTO,
  InventoryItemDTO,
  InventoryItemInput,
  IpcResult,
  LocalAudioFileSelection,
  LoginInput,
  MonsterNpcDTO,
  MonsterNpcInput,
  NotificationLogDTO,
  PlayerDTO,
  PlayerInput,
  PluginCatalogDTO,
  RegisterInput,
  RollHistoryEntry,
  SessionDTO,
  SessionInput,
  SystemSchemaDTO,
  SystemSchemaInput,
  TranslationResult,
  UserDTO,
  VttAssetCategory,
  VttAssetImportResult,
  VttSceneDTO,
  VttSceneInput,
  VttSceneUpdateInput,
  VttTokenDTO,
  VttTokenInput,
  VttTokenUpdateInput,
  WhatsAppConfig,
  WhatsAppSendResult
} from './types';

export const IPC_CHANNELS = {
  AUTH_LOGIN: 'auth:login',
  AUTH_REGISTER: 'auth:register',
  AUTH_LOGOUT: 'auth:logout',
  AUTH_CURRENT_USER: 'auth:current-user',

  CAMPAIGN_LIST: 'campaign:list',
  CAMPAIGN_CREATE: 'campaign:create',
  CAMPAIGN_UPDATE: 'campaign:update',
  CAMPAIGN_DELETE: 'campaign:delete',
  CAMPAIGN_PLAYERS_LIST: 'campaign:players-list',
  CAMPAIGN_PLAYER_LINK: 'campaign:player-link',
  CAMPAIGN_PLAYER_UNLINK: 'campaign:player-unlink',

  PLAYER_LIST: 'player:list',
  PLAYER_CREATE: 'player:create',
  PLAYER_UPDATE: 'player:update',
  PLAYER_DELETE: 'player:delete',

  CHARACTER_LIST_BY_CAMPAIGN: 'character:list-by-campaign',
  CHARACTER_GET: 'character:get',
  CHARACTER_CREATE: 'character:create',
  CHARACTER_UPDATE: 'character:update',
  CHARACTER_DELETE: 'character:delete',
  CHARACTER_ADD_ITEM: 'character:add-item',
  CHARACTER_UPDATE_ITEM: 'character:update-item',
  CHARACTER_DELETE_ITEM: 'character:delete-item',

  SESSION_LIST_BY_CAMPAIGN: 'session:list-by-campaign',
  SESSION_CREATE: 'session:create',
  SESSION_UPDATE: 'session:update',
  SESSION_DELETE: 'session:delete',
  SESSION_APPEND_ROLL: 'session:append-roll',

  MONSTER_LIST_BY_CAMPAIGN: 'monster:list-by-campaign',
  MONSTER_CREATE: 'monster:create',
  MONSTER_UPDATE: 'monster:update',
  MONSTER_DELETE: 'monster:delete',

  API_DND_SEARCH: 'api:dnd-search',
  API_DND_DETAIL: 'api:dnd-detail',
  API_TRANSLATE_EN_PT: 'api:translate-en-pt',
  API_WHATSAPP_GET_CONFIG: 'api:whatsapp-get-config',
  API_WHATSAPP_SET_CONFIG: 'api:whatsapp-set-config',
  API_WHATSAPP_SEND_REMINDER: 'api:whatsapp-send-reminder',
  API_WHATSAPP_LOGS: 'api:whatsapp-logs',
  API_UTILITY_ATMOSPHERE: 'api:utility-atmosphere',
  API_UTILITY_COINS: 'api:utility-coins',
  API_CONFIG_GET: 'api:config-get',
  API_CONFIG_SAVE: 'api:config-save',
  API_CONFIG_RESET: 'api:config-reset',

  AUDIO_SEARCH_FREESOUND: 'audio:search-freesound',
  AUDIO_FREESOUND_STATUS: 'audio:freesound-status',
  AUDIO_SELECT_LOCAL_FILES: 'audio:select-local-files',
  AUDIO_LIST_BY_CAMPAIGN: 'audio:list-by-campaign',
  AUDIO_CREATE_TRACK: 'audio:create-track',
  AUDIO_DELETE_TRACK: 'audio:delete-track',

  VTT_LIST_SCENES: 'vtt:list-scenes',
  VTT_CREATE_SCENE: 'vtt:create-scene',
  VTT_UPDATE_SCENE: 'vtt:update-scene',
  VTT_DELETE_SCENE: 'vtt:delete-scene',
  VTT_SET_ACTIVE_SCENE: 'vtt:set-active-scene',
  VTT_LIST_TOKENS: 'vtt:list-tokens',
  VTT_CREATE_TOKEN: 'vtt:create-token',
  VTT_UPDATE_TOKEN: 'vtt:update-token',
  VTT_DELETE_TOKEN: 'vtt:delete-token',
  VTT_IMPORT_IMAGE_ASSET: 'vtt:import-image-asset',

  SYSTEM_SCHEMA_LIST: 'system-schema:list',
  SYSTEM_SCHEMA_GET: 'system-schema:get',
  SYSTEM_SCHEMA_CREATE: 'system-schema:create',
  SYSTEM_SCHEMA_UPDATE: 'system-schema:update',
  SYSTEM_SCHEMA_DELETE: 'system-schema:delete',
  SYSTEM_SCHEMA_DUPLICATE: 'system-schema:duplicate',

  PLUGIN_LIST: 'plugin:list',
  PLUGIN_RELOAD: 'plugin:reload',
  PLUGIN_IMPORT_JSON: 'plugin:import-json',
  PLUGIN_OPEN_FOLDER: 'plugin:open-folder',

  SYSTEM_OPEN_EXTERNAL: 'system:open-external'
} as const;

export interface SendWhatsAppReminderPayload {
  campaignId: number;
  sessionId?: number | null;
  customMessage?: string;
}

export interface DndDesktopBridge {
  auth: {
    login(input: LoginInput): Promise<IpcResult<AuthSession>>;
    register(input: RegisterInput): Promise<IpcResult<AuthSession>>;
    logout(): Promise<IpcResult>;
    getCurrentUser(): Promise<IpcResult<UserDTO | null>>;
  };
  campaigns: {
    list(): Promise<IpcResult<CampaignDTO[]>>;
    create(input: CampaignInput): Promise<IpcResult<CampaignDTO>>;
    update(id: number, input: CampaignInput): Promise<IpcResult<CampaignDTO>>;
    remove(id: number): Promise<IpcResult>;
    listPlayers(campaignId: number): Promise<IpcResult<CampaignPlayerDTO[]>>;
    linkPlayer(campaignId: number, playerId: number): Promise<IpcResult>;
    unlinkPlayer(campaignId: number, playerId: number): Promise<IpcResult>;
  };
  players: {
    list(): Promise<IpcResult<PlayerDTO[]>>;
    create(input: PlayerInput): Promise<IpcResult<PlayerDTO>>;
    update(id: number, input: PlayerInput): Promise<IpcResult<PlayerDTO>>;
    remove(id: number): Promise<IpcResult>;
  };
  characters: {
    listByCampaign(campaignId: number): Promise<IpcResult<CharacterDTO[]>>;
    get(id: number): Promise<IpcResult<CharacterDTO>>;
    create(input: CharacterInput): Promise<IpcResult<CharacterDTO>>;
    update(id: number, input: CharacterInput): Promise<IpcResult<CharacterDTO>>;
    remove(id: number): Promise<IpcResult>;
    addItem(input: InventoryItemInput): Promise<IpcResult<InventoryItemDTO>>;
    updateItem(itemId: number, input: InventoryItemInput): Promise<IpcResult<InventoryItemDTO>>;
    deleteItem(itemId: number): Promise<IpcResult>;
  };
  sessions: {
    listByCampaign(campaignId: number): Promise<IpcResult<SessionDTO[]>>;
    create(input: SessionInput): Promise<IpcResult<SessionDTO>>;
    update(id: number, input: SessionInput): Promise<IpcResult<SessionDTO>>;
    remove(id: number): Promise<IpcResult>;
    appendRoll(sessionId: number, entry: Omit<RollHistoryEntry, 'id' | 'userId' | 'username'>): Promise<IpcResult<RollHistoryEntry>>;
  };
  monsters: {
    listByCampaign(campaignId: number): Promise<IpcResult<MonsterNpcDTO[]>>;
    create(input: MonsterNpcInput): Promise<IpcResult<MonsterNpcDTO>>;
    update(id: number, input: MonsterNpcInput): Promise<IpcResult<MonsterNpcDTO>>;
    remove(id: number): Promise<IpcResult>;
  };
  apis: {
    searchDnd(category: DndSearchCategory, query: string): Promise<IpcResult<DndApiSearchResult[]>>;
    getDndDetail(category: DndSearchCategory, index: string): Promise<IpcResult<DndApiSearchResult>>;
    translateEnToPt(text: string): Promise<IpcResult<TranslationResult>>;
    getWhatsAppConfig(): Promise<IpcResult<WhatsAppConfig>>;
    setWhatsAppConfig(config: Partial<WhatsAppConfig>): Promise<IpcResult<WhatsAppConfig>>;
    sendWhatsAppReminder(payload: SendWhatsAppReminderPayload): Promise<IpcResult<WhatsAppSendResult[]>>;
    listWhatsAppLogs(campaignId: number): Promise<IpcResult<NotificationLogDTO[]>>;
    getAtmosphere(cityName: string): Promise<IpcResult<AdventureAtmosphereDTO>>;
    convertCoins(pp: number, gp: number, ep: number, sp: number, cp: number): Promise<IpcResult<CurrencyConversionDTO>>;
    getIntegrationsConfig(): Promise<IpcResult<ApiIntegrationsConfigDTO>>;
    saveIntegrationsConfig(input: ApiIntegrationsUpdateInput): Promise<IpcResult<ApiIntegrationsConfigDTO>>;
    resetIntegrationsConfig(scope?: ApiResetScope): Promise<IpcResult<ApiIntegrationsConfigDTO>>;
  };
  audio: {
    getFreesoundStatus(): Promise<IpcResult<{ configured: boolean }>>;
    searchFreesound(
      query: string,
      maxDurationSec?: number,
      pageSize?: number
    ): Promise<IpcResult<FreesoundResultDTO[]>>;
    selectLocalFiles(): Promise<IpcResult<LocalAudioFileSelection[]>>;
    listByCampaign(campaignId: number): Promise<IpcResult<CampaignAudioTrackDTO[]>>;
    createTrack(input: CampaignAudioTrackInput): Promise<IpcResult<CampaignAudioTrackDTO>>;
    deleteTrack(id: number): Promise<IpcResult>;
  };
  vtt: {
    listScenes(campaignId: number): Promise<IpcResult<VttSceneDTO[]>>;
    createScene(input: VttSceneInput): Promise<IpcResult<VttSceneDTO>>;
    updateScene(id: number, input: VttSceneUpdateInput): Promise<IpcResult<VttSceneDTO>>;
    deleteScene(id: number): Promise<IpcResult>;
    setActiveScene(campaignId: number, sceneId: number): Promise<IpcResult<VttSceneDTO>>;
    listTokens(sceneId: number): Promise<IpcResult<VttTokenDTO[]>>;
    createToken(input: VttTokenInput): Promise<IpcResult<VttTokenDTO>>;
    updateToken(id: number, input: VttTokenUpdateInput): Promise<IpcResult<VttTokenDTO>>;
    deleteToken(id: number): Promise<IpcResult>;
    importImageAsset(category: VttAssetCategory): Promise<IpcResult<VttAssetImportResult | null>>;
  };
  systems: {
    list(): Promise<IpcResult<SystemSchemaDTO[]>>;
    get(id: string): Promise<IpcResult<SystemSchemaDTO>>;
    create(input: SystemSchemaInput): Promise<IpcResult<SystemSchemaDTO>>;
    update(id: string, input: SystemSchemaInput): Promise<IpcResult<SystemSchemaDTO>>;
    remove(id: string): Promise<IpcResult>;
    duplicate(sourceId: string, newId: string, newName: string): Promise<IpcResult<SystemSchemaDTO>>;
  };
  plugins: {
    list(): Promise<IpcResult<PluginCatalogDTO>>;
    reload(): Promise<IpcResult<PluginCatalogDTO>>;
    importJson(): Promise<IpcResult<PluginCatalogDTO | null>>;
    openFolder(): Promise<IpcResult>;
  };
  system: {
    openExternalWhatsApp(url: string): Promise<IpcResult>;
  };
}
