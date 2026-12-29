import type { DndDesktopBridge, SendWhatsAppReminderPayload } from '../../shared/ipcChannels';
import type {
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
} from '../../shared/types';

declare global {
  interface Window {
    dndApi: DndDesktopBridge;
  }
}

/**
 * Cliente tipado para comunicação segura com o processo principal via window.dndApi.
 */
export class ApiClient {
  private get bridge(): DndDesktopBridge {
    if (!window.dndApi) {
      throw new Error('Ponte IPC window.dndApi indisponível.');
    }
    return window.dndApi;
  }

  private unwrap<T>(result: IpcResult<T>, fallbackMessage: string): T {
    if (!result.success) {
      throw new Error(result.error || fallbackMessage);
    }
    return result.data as T;
  }

  // Auth
  public async login(input: LoginInput): Promise<AuthSession> {
    return this.unwrap(await this.bridge.auth.login(input), 'Falha ao realizar login.');
  }

  public async register(input: RegisterInput): Promise<AuthSession> {
    return this.unwrap(await this.bridge.auth.register(input), 'Falha ao cadastrar usuário.');
  }

  public async logout(): Promise<void> {
    this.unwrap(await this.bridge.auth.logout(), 'Falha ao encerrar sessão.');
  }

  public async getCurrentUser(): Promise<UserDTO | null> {
    return this.unwrap(await this.bridge.auth.getCurrentUser(), 'Falha ao verificar sessão.');
  }

  // Campaigns
  public async listCampaigns(): Promise<CampaignDTO[]> {
    return this.unwrap(await this.bridge.campaigns.list(), 'Falha ao listar campanhas.');
  }

  public async createCampaign(input: CampaignInput): Promise<CampaignDTO> {
    return this.unwrap(await this.bridge.campaigns.create(input), 'Falha ao criar campanha.');
  }

  public async updateCampaign(id: number, input: CampaignInput): Promise<CampaignDTO> {
    return this.unwrap(await this.bridge.campaigns.update(id, input), 'Falha ao atualizar campanha.');
  }

  public async deleteCampaign(id: number): Promise<void> {
    this.unwrap(await this.bridge.campaigns.remove(id), 'Falha ao excluir campanha.');
  }

  public async listCampaignPlayers(campaignId: number): Promise<CampaignPlayerDTO[]> {
    return this.unwrap(
      await this.bridge.campaigns.listPlayers(campaignId),
      'Falha ao listar jogadores da campanha.'
    );
  }

  public async linkPlayerToCampaign(campaignId: number, playerId: number): Promise<void> {
    this.unwrap(
      await this.bridge.campaigns.linkPlayer(campaignId, playerId),
      'Falha ao vincular jogador.'
    );
  }

  public async unlinkPlayerFromCampaign(campaignId: number, playerId: number): Promise<void> {
    this.unwrap(
      await this.bridge.campaigns.unlinkPlayer(campaignId, playerId),
      'Falha ao desvincular jogador.'
    );
  }

  // Players
  public async listPlayers(): Promise<PlayerDTO[]> {
    return this.unwrap(await this.bridge.players.list(), 'Falha ao listar jogadores.');
  }

  public async createPlayer(input: PlayerInput): Promise<PlayerDTO> {
    return this.unwrap(await this.bridge.players.create(input), 'Falha ao criar jogador.');
  }

  public async updatePlayer(id: number, input: PlayerInput): Promise<PlayerDTO> {
    return this.unwrap(await this.bridge.players.update(id, input), 'Falha ao atualizar jogador.');
  }

  public async deletePlayer(id: number): Promise<void> {
    this.unwrap(await this.bridge.players.remove(id), 'Falha ao excluir jogador.');
  }

  // Characters & Inventory
  public async listCharactersByCampaign(campaignId: number): Promise<CharacterDTO[]> {
    return this.unwrap(
      await this.bridge.characters.listByCampaign(campaignId),
      'Falha ao listar personagens.'
    );
  }

  public async getCharacter(id: number): Promise<CharacterDTO> {
    return this.unwrap(await this.bridge.characters.get(id), 'Falha ao carregar ficha.');
  }

  public async createCharacter(input: CharacterInput): Promise<CharacterDTO> {
    return this.unwrap(await this.bridge.characters.create(input), 'Falha ao criar personagem.');
  }

  public async updateCharacter(id: number, input: CharacterInput): Promise<CharacterDTO> {
    return this.unwrap(
      await this.bridge.characters.update(id, input),
      'Falha ao atualizar personagem.'
    );
  }

  public async deleteCharacter(id: number): Promise<void> {
    this.unwrap(await this.bridge.characters.remove(id), 'Falha ao excluir personagem.');
  }

  public async addInventoryItem(input: InventoryItemInput): Promise<InventoryItemDTO> {
    return this.unwrap(await this.bridge.characters.addItem(input), 'Falha ao adicionar item.');
  }

  public async updateInventoryItem(
    itemId: number,
    input: InventoryItemInput
  ): Promise<InventoryItemDTO> {
    return this.unwrap(
      await this.bridge.characters.updateItem(itemId, input),
      'Falha ao atualizar item.'
    );
  }

  public async deleteInventoryItem(itemId: number): Promise<void> {
    this.unwrap(await this.bridge.characters.deleteItem(itemId), 'Falha ao remover item.');
  }

  // Sessions
  public async listSessionsByCampaign(campaignId: number): Promise<SessionDTO[]> {
    return this.unwrap(
      await this.bridge.sessions.listByCampaign(campaignId),
      'Falha ao listar sessões.'
    );
  }

  public async createSession(input: SessionInput): Promise<SessionDTO> {
    return this.unwrap(await this.bridge.sessions.create(input), 'Falha ao registrar sessão.');
  }

  public async updateSession(id: number, input: SessionInput): Promise<SessionDTO> {
    return this.unwrap(await this.bridge.sessions.update(id, input), 'Falha ao atualizar sessão.');
  }

  public async deleteSession(id: number): Promise<void> {
    this.unwrap(await this.bridge.sessions.remove(id), 'Falha ao excluir sessão.');
  }

  public async appendSessionRoll(
    sessionId: number,
    entry: Omit<RollHistoryEntry, 'id' | 'userId' | 'username'>
  ): Promise<RollHistoryEntry> {
    return this.unwrap(
      await this.bridge.sessions.appendRoll(sessionId, entry),
      'Falha ao registrar rolagem na sessão.'
    );
  }

  // Monsters & NPCs
  public async listMonstersByCampaign(campaignId: number): Promise<MonsterNpcDTO[]> {
    return this.unwrap(
      await this.bridge.monsters.listByCampaign(campaignId),
      'Falha ao listar monstros/NPCs.'
    );
  }

  public async createMonster(input: MonsterNpcInput): Promise<MonsterNpcDTO> {
    return this.unwrap(await this.bridge.monsters.create(input), 'Falha ao cadastrar monstro/NPC.');
  }

  public async updateMonster(id: number, input: MonsterNpcInput): Promise<MonsterNpcDTO> {
    return this.unwrap(
      await this.bridge.monsters.update(id, input),
      'Falha ao atualizar monstro/NPC.'
    );
  }

  public async deleteMonster(id: number): Promise<void> {
    this.unwrap(await this.bridge.monsters.remove(id), 'Falha ao excluir monstro/NPC.');
  }

  // External APIs & System
  public async searchDnd(category: DndSearchCategory, query: string): Promise<DndApiSearchResult[]> {
    return this.unwrap(await this.bridge.apis.searchDnd(category, query), 'Falha na busca D&D 5e.');
  }

  public async getDndDetail(category: DndSearchCategory, index: string): Promise<DndApiSearchResult> {
    return this.unwrap(
      await this.bridge.apis.getDndDetail(category, index),
      'Falha ao obter detalhes D&D 5e.'
    );
  }

  public async translateEnToPt(text: string): Promise<TranslationResult> {
    return this.unwrap(await this.bridge.apis.translateEnToPt(text), 'Falha na tradução.');
  }

  public async getWhatsAppConfig(): Promise<WhatsAppConfig> {
    return this.unwrap(
      await this.bridge.apis.getWhatsAppConfig(),
      'Falha ao carregar configuração WhatsApp.'
    );
  }

  public async setWhatsAppConfig(config: Partial<WhatsAppConfig>): Promise<WhatsAppConfig> {
    return this.unwrap(
      await this.bridge.apis.setWhatsAppConfig(config),
      'Falha ao salvar configuração WhatsApp.'
    );
  }

  public async sendWhatsAppReminder(
    payload: SendWhatsAppReminderPayload
  ): Promise<WhatsAppSendResult[]> {
    return this.unwrap(
      await this.bridge.apis.sendWhatsAppReminder(payload),
      'Falha ao enviar lembretes WhatsApp.'
    );
  }

  public async listWhatsAppLogs(campaignId: number): Promise<NotificationLogDTO[]> {
    return this.unwrap(
      await this.bridge.apis.listWhatsAppLogs(campaignId),
      'Falha ao listar logs de notificação.'
    );
  }

  public async getAtmosphere(cityName: string): Promise<AdventureAtmosphereDTO> {
    return this.unwrap(
      await this.bridge.apis.getAtmosphere(cityName),
      'Falha ao consultar clima da aventura.'
    );
  }

  public async convertCoins(
    pp: number,
    gp: number,
    ep: number,
    sp: number,
    cp: number
  ): Promise<CurrencyConversionDTO> {
    return this.unwrap(
      await this.bridge.apis.convertCoins(pp, gp, ep, sp, cp),
      'Falha ao converter moedas.'
    );
  }

  public async getIntegrationsConfig(): Promise<ApiIntegrationsConfigDTO> {
    return this.unwrap(
      await this.bridge.apis.getIntegrationsConfig(),
      'Falha ao carregar configurações de APIs.'
    );
  }

  public async saveIntegrationsConfig(
    input: ApiIntegrationsUpdateInput
  ): Promise<ApiIntegrationsConfigDTO> {
    return this.unwrap(
      await this.bridge.apis.saveIntegrationsConfig(input),
      'Falha ao salvar configurações de APIs.'
    );
  }

  public async resetIntegrationsConfig(
    scope: ApiResetScope = 'all'
  ): Promise<ApiIntegrationsConfigDTO> {
    return this.unwrap(
      await this.bridge.apis.resetIntegrationsConfig(scope),
      'Falha ao restaurar configurações de APIs.'
    );
  }

  public async openExternalWhatsApp(url: string): Promise<void> {
    this.unwrap(await this.bridge.system.openExternalWhatsApp(url), 'Falha ao abrir link wa.me.');
  }

  // Audio & Soundboard
  public async getFreesoundStatus(): Promise<{ configured: boolean }> {
    return this.unwrap(
      await this.bridge.audio.getFreesoundStatus(),
      'Falha ao verificar status da Freesound API.'
    );
  }

  public async searchFreesound(
    query: string,
    maxDurationSec?: number,
    pageSize?: number
  ): Promise<FreesoundResultDTO[]> {
    return this.unwrap(
      await this.bridge.audio.searchFreesound(query, maxDurationSec, pageSize),
      'Falha ao buscar efeitos sonoros no Freesound.'
    );
  }

  public async selectLocalAudioFiles(): Promise<LocalAudioFileSelection[]> {
    return this.unwrap(
      await this.bridge.audio.selectLocalFiles(),
      'Falha ao selecionar arquivos de áudio locais.'
    );
  }

  public async listAudioTracksByCampaign(campaignId: number): Promise<CampaignAudioTrackDTO[]> {
    return this.unwrap(
      await this.bridge.audio.listByCampaign(campaignId),
      'Falha ao listar faixas de áudio da campanha.'
    );
  }

  public async createAudioTrack(input: CampaignAudioTrackInput): Promise<CampaignAudioTrackDTO> {
    return this.unwrap(
      await this.bridge.audio.createTrack(input),
      'Falha ao salvar faixa de áudio na campanha.'
    );
  }

  public async deleteAudioTrack(id: number): Promise<void> {
    this.unwrap(
      await this.bridge.audio.deleteTrack(id),
      'Falha ao remover faixa de áudio da campanha.'
    );
  }

  // Tabletop VTT
  public async listVttScenes(campaignId: number): Promise<VttSceneDTO[]> {
    return this.unwrap(
      await this.bridge.vtt.listScenes(campaignId),
      'Falha ao listar cenas do Tabletop.'
    );
  }

  public async createVttScene(input: VttSceneInput): Promise<VttSceneDTO> {
    return this.unwrap(
      await this.bridge.vtt.createScene(input),
      'Falha ao criar cena do Tabletop.'
    );
  }

  public async updateVttScene(id: number, input: VttSceneUpdateInput): Promise<VttSceneDTO> {
    return this.unwrap(
      await this.bridge.vtt.updateScene(id, input),
      'Falha ao atualizar cena do Tabletop.'
    );
  }

  public async deleteVttScene(id: number): Promise<void> {
    this.unwrap(
      await this.bridge.vtt.deleteScene(id),
      'Falha ao excluir cena do Tabletop.'
    );
  }

  public async setActiveVttScene(campaignId: number, sceneId: number): Promise<VttSceneDTO> {
    return this.unwrap(
      await this.bridge.vtt.setActiveScene(campaignId, sceneId),
      'Falha ao definir cena ativa do Tabletop.'
    );
  }

  public async listVttTokens(sceneId: number): Promise<VttTokenDTO[]> {
    return this.unwrap(
      await this.bridge.vtt.listTokens(sceneId),
      'Falha ao listar tokens da cena.'
    );
  }

  public async createVttToken(input: VttTokenInput): Promise<VttTokenDTO> {
    return this.unwrap(
      await this.bridge.vtt.createToken(input),
      'Falha ao adicionar token à cena.'
    );
  }

  public async updateVttToken(id: number, input: VttTokenUpdateInput): Promise<VttTokenDTO> {
    return this.unwrap(
      await this.bridge.vtt.updateToken(id, input),
      'Falha ao atualizar token da cena.'
    );
  }

  public async deleteVttToken(id: number): Promise<void> {
    this.unwrap(
      await this.bridge.vtt.deleteToken(id),
      'Falha ao excluir token da cena.'
    );
  }

  public async importVttImageAsset(
    category: VttAssetCategory
  ): Promise<VttAssetImportResult | null> {
    return this.unwrap(
      await this.bridge.vtt.importImageAsset(category),
      'Falha ao importar imagem para o Tabletop.'
    );
  }

  // Multi-Sistema (SystemSchema) & Plugins JSON
  public async listSystemSchemas(): Promise<SystemSchemaDTO[]> {
    return this.unwrap(
      await this.bridge.systems.list(),
      'Falha ao listar sistemas de RPG.'
    );
  }

  public async getSystemSchema(id: string): Promise<SystemSchemaDTO> {
    return this.unwrap(
      await this.bridge.systems.get(id),
      'Falha ao carregar esquema do sistema.'
    );
  }

  public async createSystemSchema(input: SystemSchemaInput): Promise<SystemSchemaDTO> {
    return this.unwrap(
      await this.bridge.systems.create(input),
      'Falha ao criar sistema personalizado.'
    );
  }

  public async updateSystemSchema(id: string, input: SystemSchemaInput): Promise<SystemSchemaDTO> {
    return this.unwrap(
      await this.bridge.systems.update(id, input),
      'Falha ao atualizar sistema personalizado.'
    );
  }

  public async deleteSystemSchema(id: string): Promise<void> {
    this.unwrap(
      await this.bridge.systems.remove(id),
      'Falha ao excluir sistema personalizado.'
    );
  }

  public async duplicateSystemSchema(
    sourceId: string,
    newId: string,
    newName: string
  ): Promise<SystemSchemaDTO> {
    return this.unwrap(
      await this.bridge.systems.duplicate(sourceId, newId, newName),
      'Falha ao duplicar sistema.'
    );
  }

  public async listPlugins(): Promise<PluginCatalogDTO> {
    return this.unwrap(
      await this.bridge.plugins.list(),
      'Falha ao listar plugins carregados.'
    );
  }

  public async reloadPlugins(): Promise<PluginCatalogDTO> {
    return this.unwrap(
      await this.bridge.plugins.reload(),
      'Falha ao recarregar plugins.'
    );
  }

  public async importPluginJson(): Promise<PluginCatalogDTO | null> {
    return this.unwrap(
      await this.bridge.plugins.importJson(),
      'Falha ao importar plugin JSON.'
    );
  }

  public async openPluginsFolder(): Promise<void> {
    this.unwrap(
      await this.bridge.plugins.openFolder(),
      'Falha ao abrir pasta de plugins.'
    );
  }
}
