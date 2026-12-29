import { contextBridge, ipcRenderer } from 'electron';
import type {
  DndDesktopBridge,
  IPC_CHANNELS,
  SendWhatsAppReminderPayload
} from '../shared/ipcChannels';
import type {
  ApiIntegrationsUpdateInput,
  ApiResetScope,
  CampaignAudioTrackInput,
  CampaignInput,
  CharacterInput,
  DndSearchCategory,
  InventoryItemInput,
  IpcResult,
  LoginInput,
  MonsterNpcInput,
  PlayerInput,
  RegisterInput,
  RollHistoryEntry,
  SessionInput,
  SystemSchemaInput,
  VttAssetCategory,
  VttSceneInput,
  VttSceneUpdateInput,
  VttTokenInput,
  VttTokenUpdateInput,
  WhatsAppConfig
} from '../shared/types';

/**
 * Mapa local de canais validado em tempo de compilação contra IPC_CHANNELS.
 * Mantido localmente (com `import type` acima) para compatibilidade estrita com `sandbox: true` no Electron.
 */
const CHANNELS: typeof IPC_CHANNELS = {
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
};

function invoke<T = void>(channel: string, ...args: unknown[]): Promise<IpcResult<T>> {
  return ipcRenderer.invoke(channel, ...args) as Promise<IpcResult<T>>;
}

const dndDesktopBridge: DndDesktopBridge = {
  auth: {
    login: (input: LoginInput) => invoke(CHANNELS.AUTH_LOGIN, input),
    register: (input: RegisterInput) => invoke(CHANNELS.AUTH_REGISTER, input),
    logout: () => invoke(CHANNELS.AUTH_LOGOUT),
    getCurrentUser: () => invoke(CHANNELS.AUTH_CURRENT_USER)
  },
  campaigns: {
    list: () => invoke(CHANNELS.CAMPAIGN_LIST),
    create: (input: CampaignInput) => invoke(CHANNELS.CAMPAIGN_CREATE, input),
    update: (id: number, input: CampaignInput) => invoke(CHANNELS.CAMPAIGN_UPDATE, id, input),
    remove: (id: number) => invoke(CHANNELS.CAMPAIGN_DELETE, id),
    listPlayers: (campaignId: number) => invoke(CHANNELS.CAMPAIGN_PLAYERS_LIST, campaignId),
    linkPlayer: (campaignId: number, playerId: number) =>
      invoke(CHANNELS.CAMPAIGN_PLAYER_LINK, campaignId, playerId),
    unlinkPlayer: (campaignId: number, playerId: number) =>
      invoke(CHANNELS.CAMPAIGN_PLAYER_UNLINK, campaignId, playerId)
  },
  players: {
    list: () => invoke(CHANNELS.PLAYER_LIST),
    create: (input: PlayerInput) => invoke(CHANNELS.PLAYER_CREATE, input),
    update: (id: number, input: PlayerInput) => invoke(CHANNELS.PLAYER_UPDATE, id, input),
    remove: (id: number) => invoke(CHANNELS.PLAYER_DELETE, id)
  },
  characters: {
    listByCampaign: (campaignId: number) =>
      invoke(CHANNELS.CHARACTER_LIST_BY_CAMPAIGN, campaignId),
    get: (id: number) => invoke(CHANNELS.CHARACTER_GET, id),
    create: (input: CharacterInput) => invoke(CHANNELS.CHARACTER_CREATE, input),
    update: (id: number, input: CharacterInput) => invoke(CHANNELS.CHARACTER_UPDATE, id, input),
    remove: (id: number) => invoke(CHANNELS.CHARACTER_DELETE, id),
    addItem: (input: InventoryItemInput) => invoke(CHANNELS.CHARACTER_ADD_ITEM, input),
    updateItem: (itemId: number, input: InventoryItemInput) =>
      invoke(CHANNELS.CHARACTER_UPDATE_ITEM, itemId, input),
    deleteItem: (itemId: number) => invoke(CHANNELS.CHARACTER_DELETE_ITEM, itemId)
  },
  sessions: {
    listByCampaign: (campaignId: number) => invoke(CHANNELS.SESSION_LIST_BY_CAMPAIGN, campaignId),
    create: (input: SessionInput) => invoke(CHANNELS.SESSION_CREATE, input),
    update: (id: number, input: SessionInput) => invoke(CHANNELS.SESSION_UPDATE, id, input),
    remove: (id: number) => invoke(CHANNELS.SESSION_DELETE, id),
    appendRoll: (
      sessionId: number,
      entry: Omit<RollHistoryEntry, 'id' | 'userId' | 'username'>
    ) => invoke(CHANNELS.SESSION_APPEND_ROLL, sessionId, entry)
  },
  monsters: {
    listByCampaign: (campaignId: number) => invoke(CHANNELS.MONSTER_LIST_BY_CAMPAIGN, campaignId),
    create: (input: MonsterNpcInput) => invoke(CHANNELS.MONSTER_CREATE, input),
    update: (id: number, input: MonsterNpcInput) => invoke(CHANNELS.MONSTER_UPDATE, id, input),
    remove: (id: number) => invoke(CHANNELS.MONSTER_DELETE, id)
  },
  apis: {
    searchDnd: (category: DndSearchCategory, query: string) =>
      invoke(CHANNELS.API_DND_SEARCH, category, query),
    getDndDetail: (category: DndSearchCategory, index: string) =>
      invoke(CHANNELS.API_DND_DETAIL, category, index),
    translateEnToPt: (text: string) => invoke(CHANNELS.API_TRANSLATE_EN_PT, text),
    getWhatsAppConfig: () => invoke(CHANNELS.API_WHATSAPP_GET_CONFIG),
    setWhatsAppConfig: (config: Partial<WhatsAppConfig>) =>
      invoke(CHANNELS.API_WHATSAPP_SET_CONFIG, config),
    sendWhatsAppReminder: (payload: SendWhatsAppReminderPayload) =>
      invoke(CHANNELS.API_WHATSAPP_SEND_REMINDER, payload),
    listWhatsAppLogs: (campaignId: number) => invoke(CHANNELS.API_WHATSAPP_LOGS, campaignId),
    getAtmosphere: (cityName: string) => invoke(CHANNELS.API_UTILITY_ATMOSPHERE, cityName),
    convertCoins: (pp: number, gp: number, ep: number, sp: number, cp: number) =>
      invoke(CHANNELS.API_UTILITY_COINS, pp, gp, ep, sp, cp),
    getIntegrationsConfig: () => invoke(CHANNELS.API_CONFIG_GET),
    saveIntegrationsConfig: (input: ApiIntegrationsUpdateInput) =>
      invoke(CHANNELS.API_CONFIG_SAVE, input),
    resetIntegrationsConfig: (scope?: ApiResetScope) =>
      invoke(CHANNELS.API_CONFIG_RESET, scope)
  },
  audio: {
    getFreesoundStatus: () => invoke(CHANNELS.AUDIO_FREESOUND_STATUS),
    searchFreesound: (query: string, maxDurationSec?: number, pageSize?: number) =>
      invoke(CHANNELS.AUDIO_SEARCH_FREESOUND, query, maxDurationSec, pageSize),
    selectLocalFiles: () => invoke(CHANNELS.AUDIO_SELECT_LOCAL_FILES),
    listByCampaign: (campaignId: number) => invoke(CHANNELS.AUDIO_LIST_BY_CAMPAIGN, campaignId),
    createTrack: (input: CampaignAudioTrackInput) =>
      invoke(CHANNELS.AUDIO_CREATE_TRACK, input),
    deleteTrack: (id: number) => invoke(CHANNELS.AUDIO_DELETE_TRACK, id)
  },
  vtt: {
    listScenes: (campaignId: number) => invoke(CHANNELS.VTT_LIST_SCENES, campaignId),
    createScene: (input: VttSceneInput) => invoke(CHANNELS.VTT_CREATE_SCENE, input),
    updateScene: (id: number, input: VttSceneUpdateInput) =>
      invoke(CHANNELS.VTT_UPDATE_SCENE, id, input),
    deleteScene: (id: number) => invoke(CHANNELS.VTT_DELETE_SCENE, id),
    setActiveScene: (campaignId: number, sceneId: number) =>
      invoke(CHANNELS.VTT_SET_ACTIVE_SCENE, campaignId, sceneId),
    listTokens: (sceneId: number) => invoke(CHANNELS.VTT_LIST_TOKENS, sceneId),
    createToken: (input: VttTokenInput) => invoke(CHANNELS.VTT_CREATE_TOKEN, input),
    updateToken: (id: number, input: VttTokenUpdateInput) =>
      invoke(CHANNELS.VTT_UPDATE_TOKEN, id, input),
    deleteToken: (id: number) => invoke(CHANNELS.VTT_DELETE_TOKEN, id),
    importImageAsset: (category: VttAssetCategory) =>
      invoke(CHANNELS.VTT_IMPORT_IMAGE_ASSET, category)
  },
  systems: {
    list: () => invoke(CHANNELS.SYSTEM_SCHEMA_LIST),
    get: (id: string) => invoke(CHANNELS.SYSTEM_SCHEMA_GET, id),
    create: (input: SystemSchemaInput) => invoke(CHANNELS.SYSTEM_SCHEMA_CREATE, input),
    update: (id: string, input: SystemSchemaInput) =>
      invoke(CHANNELS.SYSTEM_SCHEMA_UPDATE, id, input),
    remove: (id: string) => invoke(CHANNELS.SYSTEM_SCHEMA_DELETE, id),
    duplicate: (sourceId: string, newId: string, newName: string) =>
      invoke(CHANNELS.SYSTEM_SCHEMA_DUPLICATE, sourceId, newId, newName)
  },
  plugins: {
    list: () => invoke(CHANNELS.PLUGIN_LIST),
    reload: () => invoke(CHANNELS.PLUGIN_RELOAD),
    importJson: () => invoke(CHANNELS.PLUGIN_IMPORT_JSON),
    openFolder: () => invoke(CHANNELS.PLUGIN_OPEN_FOLDER)
  },
  system: {
    openExternalWhatsApp: (url: string) => invoke(CHANNELS.SYSTEM_OPEN_EXTERNAL, url)
  }
};

contextBridge.exposeInMainWorld('dndApi', dndDesktopBridge);
